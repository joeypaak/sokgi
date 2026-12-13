use crate::{catalog::ModelInfo, models::DownloadProgressEvent, CancelToken, CoreResult, Error};
use sha2::{Digest, Sha256};
use std::{path::Path, time::Duration};
use tokio::io::AsyncWriteExt;

pub(crate) async fn download(
    dir: &Path,
    model: &ModelInfo,
    cancel: &CancelToken,
    report: &mut impl FnMut(DownloadProgressEvent),
) -> CoreResult<()> {
    let dest = dir.join(&model.filename);
    let part = dir.join(format!("{}.part", model.filename));
    let mut written = 0;
    let checksum = model.checksum();
    let mut total = checksum.map(|(size, _)| size);
    let emit = |report: &mut dyn FnMut(DownloadProgressEvent),
                downloaded,
                total: Option<u64>,
                status: &str| {
        report(DownloadProgressEvent {
            model_id: model.id.clone(),
            downloaded_bytes: downloaded,
            total_bytes: total,
            percent: total
                .filter(|&size| size > 0)
                .map_or(0.0, |size| downloaded as f64 * 100.0 / size as f64),
            status: status.into(),
        });
    };
    let result = tokio::select! {
        _ = async {
            while !cancel.is_cancelled() {
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        } => Err(Error::Cancelled),
        result = async {
            let client = reqwest::Client::builder()
                .https_only(true)
                .user_agent("Sokgi/0.1")
                .read_timeout(Duration::from_secs(60))
                .build()?;
            let mut response = client.get(&model.download_url).send().await?.error_for_status()?;
            total = total.or_else(|| response.content_length());
            emit(report, 0, total, "downloading");
            let mut file = tokio::fs::File::create(&part).await?;
            let mut digest = Sha256::new();
            let mut last = 0;
            while let Some(chunk) = response.chunk().await? {
                written += chunk.len() as u64;
                if total.is_some_and(|size| written > size) {
                    return Err(Error::Model("Unexpected model size".into()));
                }
                if checksum.is_some() {
                    digest.update(&chunk);
                }
                file.write_all(&chunk).await?;
                if written - last >= 256 * 1024 {
                    emit(report, written, total, "downloading");
                    last = written;
                }
            }
            if written == 0 || total.is_some_and(|size| written != size)
                || checksum.is_some_and(|(_, hash)| format!("{:x}", digest.finalize()) != hash)
            {
                return Err(Error::Model("Model verification failed. Please retry.".into()));
            }
            file.flush().await?;
            file.sync_all().await?;
            Ok(())
        } => result,
    };
    let result = match result {
        Ok(()) if !cancel.is_cancelled() => {
            tokio::fs::rename(&part, &dest).await.map_err(Error::from)
        }
        Ok(()) => Err(Error::Cancelled),
        Err(e) => Err(e),
    };
    if result.is_err() {
        let _ = tokio::fs::remove_file(part).await;
        if matches!(result, Err(Error::Cancelled)) {
            emit(report, written, total, "cancelled");
        }
    } else {
        emit(report, written, Some(written), "completed");
    }
    result
}
