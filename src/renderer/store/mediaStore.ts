import { create } from 'zustand';
import type { MediaInfo } from '../types/widget';

interface MediaStoreState {
  mediaInfo: MediaInfo | null;
  position: number;
  duration: number;
  fetchMedia: () => Promise<void>;
  controlMedia: (action: 'play-pause' | 'next' | 'previous') => Promise<void>;
  seekMedia: (position: number) => void;
}

export const useMediaStore = create<MediaStoreState>((set, get) => {
  let secondTimer: ReturnType<typeof setInterval> | null = null;
  let started = false;

  const tickSecond = () => {
    const { mediaInfo, position, duration } = get();
    if (!mediaInfo?.isPlaying) return;
    if (duration > 0 && position >= duration) return;
    set({ position: position + 1 });
  };

  const syncTimer = (playing: boolean) => {
    if (playing && !secondTimer) {
      secondTimer = setInterval(tickSecond, 1000);
    } else if (!playing && secondTimer) {
      clearInterval(secondTimer);
      secondTimer = null;
    }
  };

  const apply = (info: MediaInfo | null) => {
    set((state) => {
      let next = info;
      if (info && !info.albumArt && state.mediaInfo?.albumArt && state.mediaInfo.artId === info.artId) {
        next = { ...info, albumArt: state.mediaInfo.albumArt };
      }
      return {
        mediaInfo: next,
        position: info?.position !== undefined ? info.position : state.position,
        duration: info?.duration !== undefined ? info.duration : state.duration,
      };
    });
    syncTimer(Boolean(info?.isPlaying));
  };

  const fetchOnce = async () => {
    const api = window.electronAPI;
    if (!api?.getMediaInfo) return;
    try {
      apply(await api.getMediaInfo(get().mediaInfo?.artId));
    } catch {}
  };

  const start = () => {
    if (started) return;
    const api = window.electronAPI;
    if (!api?.getMediaInfo || !api.onMediaChanged) {
      setTimeout(start, 400);
      return;
    }
    started = true;
    api.onMediaChanged(apply);
    void fetchOnce();
  };

  start();

  return {
    mediaInfo: null,
    position: 0,
    duration: 0,
    fetchMedia: fetchOnce,
    controlMedia: async (action) => {
      try {
        if (window.electronAPI?.mediaControl) {
          await window.electronAPI.mediaControl(action);
        }
      } catch {}
    },
    seekMedia: (pos) => {
      set({ position: pos });
      try {
        if (window.electronAPI?.mediaSeek) {
          window.electronAPI.mediaSeek(pos);
        }
      } catch {}
    },
  };
});
