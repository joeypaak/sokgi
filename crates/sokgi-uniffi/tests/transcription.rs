use sokgi_mobile::{models_ready, Progress, Transcriber};
use url::Url;

struct Log;
impl Progress for Log {
    fn update(&self, message: String) {
        eprintln!("{message}");
    }
}

#[test]
fn cancel_before_native_worker_starts() {
    let job = Transcriber::new();
    assert!(job.prepare());
    assert!(!job.prepare());
    job.cancel();
    let dir = Url::from_directory_path(std::env::temp_dir())
        .unwrap()
        .to_string();
    let error = job.run(dir.clone(), dir, 1.0, Box::new(Log)).unwrap_err();
    assert_eq!(error.to_string(), "Cancelled");
    assert!(job.prepare());
}

#[test]
#[ignore = "requires SOKGI_MODELS and SOKGI_SPEECH pointing at installed models and a speech fixture"]
fn offline_speech() {
    let dir = Url::from_directory_path(std::env::var("SOKGI_MODELS").unwrap())
        .unwrap()
        .to_string();
    let audio = Url::from_file_path(std::env::var("SOKGI_SPEECH").unwrap())
        .unwrap()
        .to_string();
    assert!(models_ready(dir.clone()));
    let job = Transcriber::new();
    assert!(job.prepare());
    let result = job.run(dir, audio, 4.0, Box::new(Log)).unwrap();
    let segments: Vec<serde_json::Value> = serde_json::from_str(&result).unwrap();
    assert!(!segments.is_empty());
    for segment in segments {
        assert!(!segment["text"].as_str().unwrap().trim().is_empty());
        assert!(segment["endSec"].as_f64().unwrap() >= segment["timestampSec"].as_f64().unwrap());
    }
}
