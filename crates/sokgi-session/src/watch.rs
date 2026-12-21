//! Notice when another app writes to the shared store.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;

use crate::db::Database;

/// Polls the store in the background; stops when dropped.
pub struct ExternalChanges {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

/// Call `on_change` whenever another connection commits to `db`, checking
/// every `interval`. Writes made through `db` itself are not reported.
pub fn watch_external_changes(
    db: Arc<Mutex<Database>>,
    interval: Duration,
    on_change: impl Fn() + Send + 'static,
) -> ExternalChanges {
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop);
    let thread = std::thread::spawn(move || {
        let version = || db.lock().ok().and_then(|db| db.data_version().ok());
        let mut last = version();
        while !thread_stop.load(Ordering::SeqCst) {
            std::thread::sleep(interval);
            let current = version();
            if current.is_some() && current != last {
                last = current;
                on_change();
            }
        }
    });
    ExternalChanges {
        stop,
        thread: Some(thread),
    }
}

impl Drop for ExternalChanges {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::TranscriptSegment;
    use std::path::PathBuf;
    use std::sync::atomic::AtomicUsize;
    use std::time::Instant;

    fn temp_db_path() -> PathBuf {
        std::env::temp_dir().join(format!("sokgi-watch-{}.db", uuid::Uuid::new_v4()))
    }

    #[test]
    fn data_version_changes_only_for_other_connections() {
        let path = temp_db_path();
        let a = Database::open(&path).unwrap();
        let b = Database::open(&path).unwrap();
        let before = a.data_version().unwrap();

        a.create_session("Mine", "live", "English", "m", "clean", "mic")
            .unwrap();
        assert_eq!(a.data_version().unwrap(), before);

        b.create_session("Theirs", "live", "English", "m", "clean", "mic")
            .unwrap();
        assert_ne!(a.data_version().unwrap(), before);
    }

    #[test]
    fn watcher_reports_writes_from_another_app_only() {
        let path = temp_db_path();
        let mine = Arc::new(Mutex::new(Database::open(&path).unwrap()));
        let other = Database::open(&path).unwrap();
        let seen = Arc::new(AtomicUsize::new(0));
        let counter = Arc::clone(&seen);
        let _watch =
            watch_external_changes(Arc::clone(&mine), Duration::from_millis(20), move || {
                counter.fetch_add(1, Ordering::SeqCst);
            });

        mine.lock()
            .unwrap()
            .create_session("Mine", "live", "English", "m", "clean", "mic")
            .unwrap();
        std::thread::sleep(Duration::from_millis(150));
        assert_eq!(
            seen.load(Ordering::SeqCst),
            0,
            "own writes are not reported"
        );

        other
            .create_session("Theirs", "import", "English", "m", "clean", "mic")
            .unwrap();
        let deadline = Instant::now() + Duration::from_secs(2);
        while seen.load(Ordering::SeqCst) == 0 && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(seen.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn two_apps_can_write_at_the_same_time() {
        let path = temp_db_path();
        Database::open(&path).unwrap();
        let writers: Vec<_> = (0..2)
            .map(|app| {
                let path = path.clone();
                std::thread::spawn(move || {
                    let db = Database::open(&path).unwrap();
                    for i in 0..100 {
                        let s = db
                            .create_session(
                                &format!("app {app} #{i}"),
                                "live",
                                "English",
                                "m",
                                "clean",
                                "mic",
                            )
                            .unwrap();
                        let seg = TranscriptSegment {
                            id: uuid::Uuid::new_v4().to_string(),
                            timestamp_sec: 0.0,
                            end_sec: Some(1.0),
                            speaker: None,
                            text: format!("segment from app {app}"),
                        };
                        db.append_segments(&s.id, &[seg], 1.0).unwrap();
                    }
                })
            })
            .collect();
        for writer in writers {
            writer.join().expect("a writer hit a database error");
        }
        let db = Database::open(&path).unwrap();
        let sessions = db.list_sessions().unwrap();
        assert_eq!(sessions.len(), 200);
        assert!(sessions.iter().all(|s| s.segments.len() == 1));
        // Search caps results at 30, so look up one session from each app.
        assert_eq!(db.search_sessions("app 0 #99").unwrap().len(), 1);
        assert_eq!(db.search_sessions("app 1 #99").unwrap().len(), 1);
    }
}
