use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

static ENABLED: AtomicBool = AtomicBool::new(false);
static OVER: AtomicBool = AtomicBool::new(false);
static FULLSCREEN_OK: AtomicBool = AtomicBool::new(false);
static FULLSCREEN_NOW: AtomicBool = AtomicBool::new(false);
static RUNNING: AtomicBool = AtomicBool::new(false);

#[derive(Serialize, Clone)]
struct HaloState {
    fullscreen: bool,
}

pub fn wants_top() -> bool {
    ENABLED.load(Ordering::Relaxed)
        && OVER.load(Ordering::Relaxed)
        && (!FULLSCREEN_NOW.load(Ordering::Relaxed) || FULLSCREEN_OK.load(Ordering::Relaxed))
}

fn active() -> bool {
    ENABLED.load(Ordering::Relaxed) && OVER.load(Ordering::Relaxed)
}

fn start(app: AppHandle) {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    let _ = std::thread::Builder::new()
        .name("dokiii-halo-layer".into())
        .spawn(move || {
            let mut streak = 0u32;
            loop {
                while active() {
                    let seen = crate::taskbar::foreground_is_fullscreen();
                    if seen != FULLSCREEN_NOW.load(Ordering::Relaxed) {
                        streak += 1;
                        if streak >= 2 {
                            FULLSCREEN_NOW.store(seen, Ordering::Relaxed);
                            streak = 0;
                            crate::taskbar::refresh_top(&app);
                            let _ = app.emit("halo:state", HaloState { fullscreen: seen });
                        }
                    } else {
                        streak = 0;
                    }
                    std::thread::sleep(Duration::from_millis(400));
                }
                RUNNING.store(false, Ordering::SeqCst);
                if !(active() && !RUNNING.swap(true, Ordering::SeqCst)) {
                    break;
                }
            }
        });
}

#[tauri::command]
pub fn set_halo_layer(app: AppHandle, enabled: bool, over: bool, fullscreen: bool) {
    ENABLED.store(enabled, Ordering::Relaxed);
    OVER.store(over, Ordering::Relaxed);
    FULLSCREEN_OK.store(fullscreen, Ordering::Relaxed);
    if active() {
        start(app.clone());
    } else if FULLSCREEN_NOW.swap(false, Ordering::Relaxed) {
        let _ = app.emit("halo:state", HaloState { fullscreen: false });
    }
    crate::taskbar::refresh_top(&app);
}
