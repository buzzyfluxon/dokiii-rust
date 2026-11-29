use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::state::AppState;

const MAX_ITEMS: usize = 25;
const MAX_CHARS: usize = 5000;
const PREVIEW_CHARS: usize = 220;

static ENABLED: AtomicBool = AtomicBool::new(false);
static GENERATION: AtomicU64 = AtomicU64::new(0);
static NEXT_ID: AtomicU64 = AtomicU64::new(1);
static SELF_SEQ: AtomicU32 = AtomicU32::new(0);
static HISTORY: Mutex<Vec<Item>> = Mutex::new(Vec::new());

struct Item {
    id: u64,
    text: String,
    ts: u64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    id: u64,
    preview: String,
    length: usize,
    ts: u64,
}

enum Read {
    Text(String),
    Skip,
    Busy,
}

#[cfg(windows)]
mod sys {
    use super::Read;
    use windows::core::w;
    use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber, OpenClipboard,
        RegisterClipboardFormatW, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

    const CF_UNICODETEXT: u32 = 13;
    const MAX_UNITS: usize = 200_000;

    pub fn sequence() -> u32 {
        unsafe { GetClipboardSequenceNumber() }
    }

    pub fn read_text() -> Read {
        unsafe {
            if OpenClipboard(HWND::default()).is_err() {
                return Read::Busy;
            }
            let excluded_format = RegisterClipboardFormatW(w!("ExcludeClipboardContentFromMonitorProcessing"));
            let mut result = Read::Skip;
            let excluded = excluded_format != 0 && GetClipboardData(excluded_format).is_ok();
            if !excluded {
                if let Ok(handle) = GetClipboardData(CF_UNICODETEXT) {
                    let hglobal = HGLOBAL(handle.0);
                    let ptr = GlobalLock(hglobal) as *const u16;
                    if !ptr.is_null() {
                        let mut len = 0usize;
                        while len < MAX_UNITS && *ptr.add(len) != 0 {
                            len += 1;
                        }
                        let text = String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len));
                        let _ = GlobalUnlock(hglobal);
                        result = Read::Text(text);
                    }
                }
            }
            let _ = CloseClipboard();
            result
        }
    }

    pub fn write_text(text: &str) -> bool {
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let bytes = wide.len() * 2;
        unsafe {
            if OpenClipboard(HWND::default()).is_err() {
                return false;
            }
            let mut done = false;
            if EmptyClipboard().is_ok() {
                if let Ok(hmem) = GlobalAlloc(GMEM_MOVEABLE, bytes) {
                    let ptr = GlobalLock(hmem) as *mut u16;
                    if !ptr.is_null() {
                        std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
                        let _ = GlobalUnlock(hmem);
                        if SetClipboardData(CF_UNICODETEXT, HANDLE(hmem.0)).is_ok() {
                            done = true;
                        }
                    }
                }
            }
            let _ = CloseClipboard();
            done
        }
    }
}

#[cfg(not(windows))]
mod sys {
    use super::Read;

    pub fn sequence() -> u32 {
        0
    }

    pub fn read_text() -> Read {
        Read::Skip
    }

    pub fn write_text(_text: &str) -> bool {
        false
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn previews() -> Vec<Preview> {
    let history = match HISTORY.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    history
        .iter()
        .map(|item| Preview {
            id: item.id,
            preview: item.text.chars().take(PREVIEW_CHARS).collect(),
            length: item.text.chars().count(),
            ts: item.ts,
        })
        .collect()
}

fn push(text: String) {
    if text.trim().is_empty() {
        return;
    }
    let text: String = text.chars().take(MAX_CHARS).collect();
    let mut history = match HISTORY.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    history.retain(|item| item.text != text);
    history.insert(
        0,
        Item {
            id: NEXT_ID.fetch_add(1, Ordering::Relaxed),
            text,
            ts: now_ms(),
        },
    );
    history.truncate(MAX_ITEMS);
}

fn clear_history() {
    let mut history = match HISTORY.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    history.clear();
}

fn run(app: AppHandle, generation: u64) {
    let mut last = sys::sequence();
    while ENABLED.load(Ordering::Relaxed) && GENERATION.load(Ordering::Relaxed) == generation {
        std::thread::sleep(Duration::from_millis(500));
        let seq = sys::sequence();
        if seq == last {
            continue;
        }
        if seq == SELF_SEQ.load(Ordering::Relaxed) {
            last = seq;
            continue;
        }
        match sys::read_text() {
            Read::Busy => {}
            Read::Skip => last = seq,
            Read::Text(text) => {
                last = seq;
                push(text);
                let _ = app.emit_to("main", "clipboard:changed", previews());
            }
        }
    }
}

pub fn set_enabled(app: &AppHandle, enabled: bool) {
    if enabled == ENABLED.load(Ordering::Relaxed) {
        return;
    }
    ENABLED.store(enabled, Ordering::Relaxed);
    let generation = GENERATION.fetch_add(1, Ordering::Relaxed) + 1;
    if !enabled {
        clear_history();
        let _ = app.emit_to("main", "clipboard:changed", Vec::<Preview>::new());
        return;
    }
    let worker = app.clone();
    let _ = std::thread::Builder::new()
        .name("dokiii-clipboard".into())
        .spawn(move || run(worker, generation));
}

pub fn start_from_config(app: &AppHandle) {
    let wanted = {
        let state = app.state::<AppState>();
        let cfg = match state.config.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        cfg.get("dock")
            .and_then(|dock| dock.get("clipboardHistory"))
            .and_then(|value| value.as_bool())
            .unwrap_or(false)
    };
    if wanted {
        set_enabled(app, true);
    }
}

#[tauri::command]
pub fn set_clipboard_history(app: AppHandle, enabled: bool) {
    set_enabled(&app, enabled);
}

#[tauri::command]
pub fn get_clipboard_history() -> Vec<Preview> {
    previews()
}

#[tauri::command]
pub fn copy_clipboard_item(id: u64) -> bool {
    let text = {
        let history = match HISTORY.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        history.iter().find(|item| item.id == id).map(|item| item.text.clone())
    };
    match text {
        Some(text) => {
            let done = sys::write_text(&text);
            SELF_SEQ.store(sys::sequence(), Ordering::Relaxed);
            done
        }
        None => false,
    }
}

#[tauri::command]
pub fn clear_clipboard_history(app: AppHandle) {
    clear_history();
    let _ = app.emit_to("main", "clipboard:changed", Vec::<Preview>::new());
}
