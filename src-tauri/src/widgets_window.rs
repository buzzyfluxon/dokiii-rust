use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::state::AppState;

const LABEL: &str = "widgets";

static RECTS: Mutex<Vec<[f64; 4]>> = Mutex::new(Vec::new());
static CAPTURE_ALL: AtomicBool = AtomicBool::new(false);
static FOCUSABLE: AtomicBool = AtomicBool::new(false);
static BUILDING: AtomicBool = AtomicBool::new(false);
static GENERATION: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
mod sys {
    use std::ffi::c_void;

    use tauri::WebviewWindow;
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowExW, FindWindowW, GetCursorPos, GetForegroundWindow, GetWindow, GetWindowLongW,
        SetWindowLongW, SetWindowPos, GWL_EXSTYLE, GW_HWNDPREV, HWND_BOTTOM, HWND_NOTOPMOST,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };
    use windows::Win32::Foundation::POINT;

    const WS_EX_TOOLWINDOW: i32 = 0x0000_0080;
    const WS_EX_NOACTIVATE: i32 = 0x0800_0000;
    const WS_EX_TOPMOST: u32 = 0x0000_0008;

    pub fn hwnd_of(window: &WebviewWindow) -> Option<HWND> {
        let raw = window.hwnd().ok()?;
        Some(HWND(raw.0 as isize as *mut c_void))
    }

    pub fn set_no_activate(hwnd: HWND, no_activate: bool) {
        unsafe {
            let mut style = GetWindowLongW(hwnd, GWL_EXSTYLE);
            style |= WS_EX_TOOLWINDOW;
            if no_activate {
                style |= WS_EX_NOACTIVATE;
            } else {
                style &= !WS_EX_NOACTIVATE;
            }
            SetWindowLongW(hwnd, GWL_EXSTYLE, style);
        }
    }

    unsafe fn has_icon_view(parent: HWND) -> bool {
        FindWindowExW(parent, HWND::default(), w!("SHELLDLL_DefView"), PCWSTR::null()).is_ok()
    }

    unsafe fn desktop_host() -> Option<HWND> {
        let progman = FindWindowW(w!("Progman"), PCWSTR::null()).ok();
        if let Some(found) = progman {
            if has_icon_view(found) {
                return Some(found);
            }
        }
        let mut after = HWND::default();
        for _ in 0..16 {
            match FindWindowExW(HWND::default(), after, w!("WorkerW"), PCWSTR::null()) {
                Ok(found) => {
                    if has_icon_view(found) {
                        return Some(found);
                    }
                    after = found;
                }
                Err(_) => break,
            }
        }
        progman
    }

    pub fn place_on_desktop(hwnd: HWND) {
        unsafe {
            let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
            let host = match desktop_host() {
                Some(host) => host,
                None => {
                    let _ = SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, flags);
                    return;
                }
            };
            if let Ok(above) = GetWindow(host, GW_HWNDPREV) {
                if !above.0.is_null() {
                    if above == hwnd {
                        return;
                    }
                    let style = GetWindowLongW(above, GWL_EXSTYLE) as u32;
                    if style & WS_EX_TOPMOST == 0 {
                        let _ = SetWindowPos(hwnd, above, 0, 0, 0, 0, flags);
                        return;
                    }
                }
            }
            let _ = SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
        }
    }

    pub fn foreground() -> isize {
        unsafe { GetForegroundWindow().0 as isize }
    }

    pub fn cursor() -> Option<(i32, i32)> {
        let mut point = POINT::default();
        unsafe { GetCursorPos(&mut point).ok().map(|_| (point.x, point.y)) }
    }

    pub fn primary_down() -> bool {
        unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 }
    }
}

#[cfg(not(windows))]
mod sys {
    use tauri::WebviewWindow;

    pub fn prepare(_window: &WebviewWindow) {}
    pub fn place(_window: &WebviewWindow) {}
    pub fn set_focusable(_window: &WebviewWindow, _on: bool) {}
    pub fn foreground() -> isize {
        0
    }
    pub fn cursor() -> Option<(i32, i32)> {
        None
    }
    pub fn primary_down() -> bool {
        false
    }
}

#[cfg(windows)]
fn prepare(window: &WebviewWindow) {
    if let Some(hwnd) = sys::hwnd_of(window) {
        sys::set_no_activate(hwnd, true);
    }
}

#[cfg(not(windows))]
fn prepare(window: &WebviewWindow) {
    sys::prepare(window);
}

#[cfg(windows)]
fn place(window: &WebviewWindow) {
    if let Some(hwnd) = sys::hwnd_of(window) {
        sys::place_on_desktop(hwnd);
    }
}

#[cfg(not(windows))]
fn place(window: &WebviewWindow) {
    sys::place(window);
}

#[cfg(windows)]
fn apply_focusable(window: &WebviewWindow, on: bool) {
    if let Some(hwnd) = sys::hwnd_of(window) {
        sys::set_no_activate(hwnd, !on);
    }
    if on {
        let _ = window.set_focus();
    } else {
        place(window);
    }
}

#[cfg(not(windows))]
fn apply_focusable(window: &WebviewWindow, on: bool) {
    sys::set_focusable(window, on);
}

fn wanted(app: &AppHandle) -> bool {
    let state = app.state::<AppState>();
    let cfg = match state.config.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    let dock = match cfg.get("dock") {
        Some(dock) => dock,
        None => return false,
    };
    let visible = dock
        .get("desktopWidgetsVisible")
        .and_then(|value| value.as_bool())
        .unwrap_or(true);
    let count = dock
        .get("desktopWidgets")
        .and_then(|value| value.as_array())
        .map(|list| list.len())
        .unwrap_or(0);
    visible && count > 0
}

pub fn sync(app: &AppHandle) {
    let want = wanted(app);
    let exists = app.get_webview_window(LABEL).is_some();
    if want && !exists {
        if BUILDING.swap(true, Ordering::SeqCst) {
            return;
        }
        let handle = app.clone();
        let _ = std::thread::Builder::new()
            .name("dokiii-widgets-build".into())
            .spawn(move || {
                create(&handle);
                BUILDING.store(false, Ordering::SeqCst);
                sync(&handle);
            });
    } else if !want && exists {
        let handle = app.clone();
        let _ = std::thread::Builder::new()
            .name("dokiii-widgets-close".into())
            .spawn(move || destroy(&handle));
    }
}

fn create(app: &AppHandle) {
    let window = match WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html".into()))
        .title("DOKIII Widgets")
        .initialization_script("window.__DOKIII_WINDOW__ = 'widgets';")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(false)
        .focused(false)
        .disable_drag_drop_handler()
        .additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,Translate --disable-background-networking --disable-component-update --disable-default-apps --disable-sync")
        .visible(false)
        .build()
    {
        Ok(window) => window,
        Err(_) => return,
    };
    crate::display::fit_window_to_work_area(app, &window);
    let _ = window.set_ignore_cursor_events(true);
    prepare(&window);
    place(&window);
    let _ = window.show();
    place(&window);
    start_loop(app.clone());
}

fn destroy(app: &AppHandle) {
    GENERATION.fetch_add(1, Ordering::SeqCst);
    CAPTURE_ALL.store(false, Ordering::Relaxed);
    FOCUSABLE.store(false, Ordering::Relaxed);
    if let Ok(mut rects) = RECTS.lock() {
        rects.clear();
    }
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.close();
    }
    crate::system::trim_soon(1500);
}

fn start_loop(app: AppHandle) {
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    let _ = std::thread::Builder::new()
        .name("dokiii-widgets".into())
        .spawn(move || run(app, generation));
}

struct Geometry {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    scale: f64,
    read_at: Instant,
}

fn read_geometry(window: &WebviewWindow) -> Option<Geometry> {
    let position = window.outer_position().ok()?;
    let size = window.inner_size().ok()?;
    let scale = window.scale_factor().ok()?.max(0.1);
    Some(Geometry {
        x: position.x,
        y: position.y,
        width: size.width as i32,
        height: size.height as i32,
        scale,
        read_at: Instant::now(),
    })
}

fn over_widget(geometry: &Geometry, cx: i32, cy: i32) -> bool {
    if cx < geometry.x
        || cy < geometry.y
        || cx >= geometry.x + geometry.width
        || cy >= geometry.y + geometry.height
    {
        return false;
    }
    let lx = (cx - geometry.x) as f64 / geometry.scale;
    let ly = (cy - geometry.y) as f64 / geometry.scale;
    let rects = match RECTS.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    rects
        .iter()
        .any(|r| lx >= r[0] && ly >= r[1] && lx < r[0] + r[2] && ly < r[1] + r[3])
}

fn run(app: AppHandle, generation: u64) {
    let mut capturing: Option<bool> = None;
    let mut last = (i32::MIN, i32::MIN);
    let mut last_move = Instant::now();
    let mut geometry: Option<Geometry> = None;
    let mut last_foreground = 0isize;
    let mut last_place = Instant::now();

    while GENERATION.load(Ordering::SeqCst) == generation {
        let idle = last_move.elapsed() > Duration::from_millis(1500);
        std::thread::sleep(Duration::from_millis(if idle { 60 } else { 16 }));

        let window = match app.get_webview_window(LABEL) {
            Some(window) => window,
            None => break,
        };

        let foreground = sys::foreground();
        if !FOCUSABLE.load(Ordering::Relaxed)
            && (foreground != last_foreground || last_place.elapsed() > Duration::from_secs(3))
        {
            last_foreground = foreground;
            last_place = Instant::now();
            place(&window);
        }

        let stale = geometry
            .as_ref()
            .map(|g| g.read_at.elapsed() > Duration::from_millis(1000))
            .unwrap_or(true);
        if stale {
            geometry = read_geometry(&window);
        }
        let current = match geometry.as_ref() {
            Some(current) => current,
            None => continue,
        };
        let (cx, cy) = match sys::cursor() {
            Some(point) => point,
            None => continue,
        };
        if (cx, cy) != last {
            last = (cx, cy);
            last_move = Instant::now();
        }

        let all = CAPTURE_ALL.load(Ordering::Relaxed);
        let holding = capturing == Some(true) && sys::primary_down();
        let next = all || holding || over_widget(current, cx, cy);
        if capturing != Some(next) {
            capturing = Some(next);
            let _ = window.set_ignore_cursor_events(!next);
        }
    }
}

#[tauri::command]
pub fn widgets_set_hit(rects: Vec<[f64; 4]>, all: bool) {
    if let Ok(mut current) = RECTS.lock() {
        *current = rects;
    }
    CAPTURE_ALL.store(all, Ordering::Relaxed);
}

#[tauri::command]
pub fn widgets_set_focusable(app: AppHandle, on: bool) {
    FOCUSABLE.store(on, Ordering::Relaxed);
    if let Some(window) = app.get_webview_window(LABEL) {
        apply_focusable(&window, on);
    }
}
