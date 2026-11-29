//! Global Alt+Space shortcut that toggles the Spotlight-style search.
//!
//! A dedicated thread owns the hotkey, because RegisterHotKey and
//! UnregisterHotKey have to be called from the thread that receives the
//! WM_HOTKEY messages. Turning the shortcut on or off posts a message to it.

use tauri::AppHandle;

#[cfg(windows)]
mod imp {
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use tauri::{AppHandle, Emitter, Manager};
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_NOREPEAT, VK_SPACE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetMessageW, PeekMessageW, PostThreadMessageW, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY, WM_USER,
    };

    const HOTKEY_ID: i32 = 0xD0C1;
    const MSG_ENABLE: u32 = WM_APP + 1;
    const MSG_DISABLE: u32 = WM_APP + 2;

    static THREAD_ID: AtomicU32 = AtomicU32::new(0);
    static WANTED: AtomicBool = AtomicBool::new(true);

    fn register() {
        unsafe {
            let _ = RegisterHotKey(HWND::default(), HOTKEY_ID, MOD_ALT | MOD_NOREPEAT, VK_SPACE.0 as u32);
        }
    }

    fn unregister() {
        unsafe {
            let _ = UnregisterHotKey(HWND::default(), HOTKEY_ID);
        }
    }

    pub fn start(app: AppHandle, enabled: bool) {
        WANTED.store(enabled, Ordering::Relaxed);
        std::thread::spawn(move || unsafe {
            // Touch the queue so PostThreadMessageW works from other threads.
            let mut msg = MSG::default();
            let _ = PeekMessageW(&mut msg, HWND::default(), WM_USER, WM_USER, PM_NOREMOVE);
            THREAD_ID.store(GetCurrentThreadId(), Ordering::Relaxed);

            if WANTED.load(Ordering::Relaxed) {
                register();
            }

            while GetMessageW(&mut msg, HWND::default(), 0, 0).0 > 0 {
                match msg.message {
                    WM_HOTKEY => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                        let _ = app.emit_to("main", "search:toggle", ());
                    }
                    MSG_ENABLE => register(),
                    MSG_DISABLE => unregister(),
                    _ => {}
                }
            }
        });
    }

    pub fn set_enabled(enabled: bool) {
        WANTED.store(enabled, Ordering::Relaxed);
        let id = THREAD_ID.load(Ordering::Relaxed);
        if id == 0 {
            // The thread has not started yet; it reads WANTED when it does.
            return;
        }
        let message = if enabled { MSG_ENABLE } else { MSG_DISABLE };
        unsafe {
            let _ = PostThreadMessageW(id, message, WPARAM(0), LPARAM(0));
        }
    }
}

#[cfg(windows)]
pub fn start(app: AppHandle, enabled: bool) {
    imp::start(app, enabled);
}

#[cfg(not(windows))]
pub fn start(_app: AppHandle, _enabled: bool) {}

#[tauri::command]
pub fn set_search_hotkey(enabled: bool) {
    #[cfg(windows)]
    imp::set_enabled(enabled);
    #[cfg(not(windows))]
    let _ = enabled;
}
