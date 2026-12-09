use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    title: String,
    artist: String,
    album_title: Option<String>,
    album_art: Option<String>,
    art_id: u64,
    is_playing: bool,
    position: u64,
    duration: u64,
    app_name: String,
}

impl MediaInfo {
    fn view(&self, base: Option<Instant>, with_art: bool) -> MediaInfo {
        let mut position = self.position;
        if self.is_playing {
            if let Some(at) = base {
                position += at.elapsed().as_secs();
            }
            if self.duration > 0 && position > self.duration {
                position = self.duration;
            }
        }
        MediaInfo {
            title: self.title.clone(),
            artist: self.artist.clone(),
            album_title: self.album_title.clone(),
            album_art: if with_art { self.album_art.clone() } else { None },
            art_id: self.art_id,
            is_playing: self.is_playing,
            position,
            duration: self.duration,
            app_name: self.app_name.clone(),
        }
    }

    fn same_state(&self, other: &MediaInfo) -> bool {
        self.title == other.title
            && self.artist == other.artist
            && self.album_title == other.album_title
            && self.art_id == other.art_id
            && self.is_playing == other.is_playing
            && self.duration == other.duration
            && self.app_name == other.app_name
    }
}

struct Shared {
    info: Option<MediaInfo>,
    base: Option<Instant>,
}

static SHARED: Mutex<Shared> = Mutex::new(Shared { info: None, base: None });
static STARTED: AtomicBool = AtomicBool::new(false);
static NEXT_ART: AtomicU64 = AtomicU64::new(1);

fn lock_shared() -> std::sync::MutexGuard<'static, Shared> {
    match SHARED.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

fn app_name_for(source: &str) -> &'static str {
    let lower = source.to_lowercase();
    if lower.contains("spotify") {
        "spotify"
    } else if lower.contains("apple") || lower.contains("itunes") {
        "applemusic"
    } else if lower.contains("chrome") || lower.contains("brave") || lower.contains("edge") {
        "browser"
    } else {
        "media"
    }
}

fn publish(app: &AppHandle, next: Option<MediaInfo>, force: bool) {
    let (payload, art_changed) = {
        let mut shared = lock_shared();
        let previous = shared.info.take();
        let current_view = previous.as_ref().map(|p| p.view(shared.base, false));
        let changed = match (&current_view, &next) {
            (None, None) => false,
            (Some(a), Some(b)) => !a.same_state(b) || a.position.abs_diff(b.position) >= 2,
            _ => true,
        };
        let art_changed = match (&previous, &next) {
            (Some(a), Some(b)) => a.art_id != b.art_id,
            _ => true,
        };
        shared.base = Some(Instant::now());
        shared.info = next.clone();
        if !changed && !force {
            return;
        }
        (next, art_changed)
    };
    let body = payload.map(|mut info| {
        if !art_changed {
            info.album_art = None;
        }
        info
    });
    let _ = app.emit("media:changed", body);
}

#[cfg(windows)]
mod winrt {
    use super::*;
    use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
    use std::time::Duration;
    use windows::core::Interface;
    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as Props,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::{DataReader, IInputStream};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    enum Msg {
        Rebind,
        Refresh,
        Timeline,
    }

    struct Bound {
        session: Session,
        tokens: [Option<i64>; 3],
    }

    fn init() {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
    }

    fn manager() -> Option<Manager> {
        init();
        Manager::RequestAsync().ok()?.get().ok()
    }

    fn is_playing(session: &Session) -> bool {
        session
            .GetPlaybackInfo()
            .ok()
            .and_then(|info| info.PlaybackStatus().ok())
            .map(|status| status == Status::Playing)
            .unwrap_or(false)
    }

    fn is_music(source: &str) -> bool {
        source.contains("spotify") || source.contains("applemusic") || source.contains("music")
    }

    fn pick(manager: &Manager) -> Option<Session> {
        if let Ok(current) = manager.GetCurrentSession() {
            if is_playing(&current) {
                return Some(current);
            }
        }
        let sessions = manager.GetSessions().ok()?;
        let mut music: Option<Session> = None;
        let mut any_playing: Option<Session> = None;
        let mut first: Option<Session> = None;
        for session in sessions {
            let source = session
                .SourceAppUserModelId()
                .map(|id| id.to_string().to_lowercase())
                .unwrap_or_default();
            let playing = is_playing(&session);
            if playing && is_music(&source) {
                return Some(session);
            }
            if playing && any_playing.is_none() {
                any_playing = Some(session.clone());
            }
            if is_music(&source) && music.is_none() {
                music = Some(session.clone());
            }
            if first.is_none() {
                first = Some(session);
            }
        }
        any_playing
            .or(music)
            .or_else(|| manager.GetCurrentSession().ok())
            .or(first)
    }

    fn thumbnail(props: &Props) -> Option<String> {
        use base64::Engine;
        let reference = props.Thumbnail().ok()?;
        let stream = reference.OpenReadAsync().ok()?.get().ok()?;
        let size = stream.Size().ok()? as u32;
        if size == 0 || size > 8_000_000 {
            return None;
        }
        let input: IInputStream = stream.cast().ok()?;
        let reader = DataReader::CreateDataReader(&input).ok()?;
        reader.LoadAsync(size).ok()?.get().ok()?;
        let mut bytes = vec![0u8; size as usize];
        reader.ReadBytes(&mut bytes).ok()?;
        let mime = stream
            .ContentType()
            .map(|value| value.to_string())
            .unwrap_or_else(|_| "image/jpeg".to_string());
        let mime = if mime.starts_with("image/") { mime } else { "image/jpeg".to_string() };
        Some(format!(
            "data:{};base64,{}",
            mime,
            base64::engine::general_purpose::STANDARD.encode(bytes)
        ))
    }

    fn timeline(session: &Session) -> (u64, u64) {
        match session.GetTimelineProperties() {
            Ok(timeline) => {
                let pos = timeline.Position().map(|t| t.Duration).unwrap_or(0);
                let end = timeline.EndTime().map(|t| t.Duration).unwrap_or(0);
                ((pos.max(0) / 10_000_000) as u64, (end.max(0) / 10_000_000) as u64)
            }
            Err(_) => (0, 0),
        }
    }

    fn read(session: &Session, previous: Option<&MediaInfo>) -> Option<MediaInfo> {
        let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let title = props.Title().map(|v| v.to_string()).unwrap_or_default();
        let artist = props.Artist().map(|v| v.to_string()).unwrap_or_default();
        let album = props.AlbumTitle().map(|v| v.to_string()).unwrap_or_default();
        let source = session
            .SourceAppUserModelId()
            .map(|v| v.to_string())
            .unwrap_or_default();
        let playing = is_playing(session);
        let (position, duration) = timeline(session);

        let same_track = previous
            .map(|p| {
                p.title == title && p.artist == artist && p.album_title.as_deref().unwrap_or("") == album
            })
            .unwrap_or(false);
        let reused = if same_track {
            previous.and_then(|p| p.album_art.clone().map(|art| (art, p.art_id)))
        } else {
            None
        };
        let (album_art, art_id) = match reused {
            Some((art, id)) => (Some(art), id),
            None => match thumbnail(&props) {
                Some(art) => (Some(art), NEXT_ART.fetch_add(1, Ordering::Relaxed)),
                None => (None, 0),
            },
        };

        Some(MediaInfo {
            title,
            artist,
            album_title: if album.is_empty() { None } else { Some(album) },
            album_art,
            art_id,
            is_playing: playing,
            position,
            duration,
            app_name: app_name_for(&source).to_string(),
        })
    }

    fn bind(session: Session, tx: &Sender<Msg>) -> Bound {
        let on_props = tx.clone();
        let props_token = session
            .MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
                let _ = on_props.send(Msg::Refresh);
                Ok(())
            }))
            .ok();
        let on_playback = tx.clone();
        let playback_token = session
            .PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
                let _ = on_playback.send(Msg::Refresh);
                Ok(())
            }))
            .ok();
        let on_timeline = tx.clone();
        let timeline_token = session
            .TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| {
                let _ = on_timeline.send(Msg::Timeline);
                Ok(())
            }))
            .ok();
        Bound {
            session,
            tokens: [props_token, playback_token, timeline_token],
        }
    }

    fn unbind(bound: Bound) {
        if let Some(token) = bound.tokens[0] {
            let _ = bound.session.RemoveMediaPropertiesChanged(token);
        }
        if let Some(token) = bound.tokens[1] {
            let _ = bound.session.RemovePlaybackInfoChanged(token);
        }
        if let Some(token) = bound.tokens[2] {
            let _ = bound.session.RemoveTimelinePropertiesChanged(token);
        }
    }

    fn snapshot() -> Option<MediaInfo> {
        lock_shared().info.clone()
    }

    pub fn run(app: AppHandle) {
        init();
        let manager = loop {
            match manager() {
                Some(found) => break found,
                None => std::thread::sleep(Duration::from_secs(5)),
            }
        };
        let (tx, rx) = channel::<Msg>();

        let on_current = tx.clone();
        let _ = manager.CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
            let _ = on_current.send(Msg::Rebind);
            Ok(())
        }));
        let on_sessions = tx.clone();
        let _ = manager.SessionsChanged(&TypedEventHandler::new(move |_, _| {
            let _ = on_sessions.send(Msg::Rebind);
            Ok(())
        }));

        let mut bound: Option<Bound> = None;
        let mut last_timeline: Option<Instant> = None;
        let _ = tx.send(Msg::Rebind);

        loop {
            let first = match rx.recv() {
                Ok(msg) => msg,
                Err(_) => return,
            };
            let mut rebind = matches!(first, Msg::Rebind);
            let mut refresh = matches!(first, Msg::Refresh);
            let mut timeline_only = matches!(first, Msg::Timeline);

            let deadline = Instant::now() + Duration::from_millis(300);
            loop {
                let left = deadline.saturating_duration_since(Instant::now());
                if left.is_zero() {
                    break;
                }
                match rx.recv_timeout(left) {
                    Ok(Msg::Rebind) => rebind = true,
                    Ok(Msg::Refresh) => refresh = true,
                    Ok(Msg::Timeline) => {}
                    Err(RecvTimeoutError::Timeout) => break,
                    Err(RecvTimeoutError::Disconnected) => return,
                }
            }
            if rebind || refresh {
                timeline_only = false;
            }

            if bound.is_none() {
                rebind = true;
            }

            if rebind {
                if let Some(old) = bound.take() {
                    unbind(old);
                }
                bound = pick(&manager).map(|session| bind(session, &tx));
            }

            let Some(current) = bound.as_ref() else {
                publish(&app, None, false);
                continue;
            };

            if timeline_only {
                if let Some(at) = last_timeline {
                    if at.elapsed() < Duration::from_secs(2) {
                        continue;
                    }
                }
                last_timeline = Some(Instant::now());
                let mut next = match snapshot() {
                    Some(info) => info,
                    None => continue,
                };
                let (position, duration) = timeline(&current.session);
                next.position = position;
                next.duration = duration;
                publish(&app, Some(next), false);
                continue;
            }

            let previous = snapshot();
            let next = read(&current.session, previous.as_ref());
            publish(&app, next, false);
        }
    }

    pub fn seek(seconds: u64) {
        if let Some(manager) = manager() {
            if let Some(session) = pick(&manager) {
                if let Ok(op) = session.TryChangePlaybackPositionAsync((seconds as i64) * 10_000_000) {
                    let _ = op.get();
                }
            }
        }
    }
}

pub fn start(app: AppHandle) {
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    #[cfg(windows)]
    {
        let _ = std::thread::Builder::new()
            .name("media-watch".into())
            .spawn(move || winrt::run(app));
    }
    #[cfg(not(windows))]
    {
        let _ = app;
    }
}

#[tauri::command]
pub async fn get_media_info(known_art: Option<u64>) -> Option<MediaInfo> {
    let shared = lock_shared();
    let info = shared.info.as_ref()?;
    let with_art = known_art.map(|id| id != info.art_id).unwrap_or(true);
    Some(info.view(shared.base, with_art))
}

#[tauri::command]
pub async fn media_control(action: String) {
    let vk: u8 = match action.as_str() {
        "play-pause" => 179,
        "next" => 176,
        "previous" => 177,
        _ => return,
    };
    let _ = tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        unsafe {
            use windows::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP};
            keybd_event(vk, 0, KEYBD_EVENT_FLAGS(0), 0);
            keybd_event(vk, 0, KEYEVENTF_KEYUP, 0);
        }
        #[cfg(not(windows))]
        {
            let _ = vk;
        }
    })
    .await;
}

#[tauri::command]
pub async fn media_seek(seconds: f64) {
    let target = seconds.max(0.0).floor() as u64;
    let _ = tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        winrt::seek(target);
        #[cfg(not(windows))]
        {
            let _ = target;
        }
    })
    .await;
}
