import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useConfigStore } from '../../store/configStore';
import { useMediaStore } from '../../store/mediaStore';
import { useRenderProfile } from '../../profile';
import { useRefreshMultiplier } from '../../hooks/usePerformance';
import dokiiiLogo from '../../assets/dokiii-logo.png';
import {
  IconMusic,
  IconPlay,
  IconPause,
  IconPrevious,
  IconNext,
} from '../Icons';
import HaloClipboard, { ClipboardGlyph } from './HaloClipboard';
import './halo.css';

interface EphemeralEvent {
  type: 'volume' | 'mute' | 'battery' | 'screenshot' | 'download';
  title: string;
  subtitle?: string;
  value?: number;
}

const formatHaloTime = (secs: number) => {
  if (isNaN(secs) || secs < 0) secs = 0;
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

const HaloTimeLabel: React.FC = () => {
  const position = useMediaStore((s) => s.position);
  const duration = useMediaStore((s) => s.duration);
  return <>{duration > 0 ? `${formatHaloTime(position)} / ${formatHaloTime(duration)}` : ''}</>;
};

const HaloSeekBar: React.FC<{ seekMedia: (position: number) => void }> = ({ seekMedia }) => {
  const position = useMediaStore((s) => s.position);
  const duration = useMediaStore((s) => s.duration);
  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0;

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.floor(ratio * duration);
    seekMedia(targetSec);
  };

  return (
    <div className="halo-exp-seekbar" onClick={handleSeek}>
      <div className="halo-exp-seekfill" style={{ width: `${progressPercent}%` }} />
    </div>
  );
};

export const Halo: React.FC = () => {
  useRenderProfile('Halo');
  const dock = useConfigStore((s) => s.dock);
  const overWindows = Boolean(dock.halo?.enabled && dock.halo?.overWindows);

  useEffect(() => {
    void window.electronAPI?.setHaloFront?.(overWindows);
    return () => {
      void window.electronAPI?.setHaloFront?.(false);
    };
  }, [overWindows]);
  const halo = dock.halo;

  const [isExpanded, setIsExpanded] = useState(false);
  const [renderExpanded, setRenderExpanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [tab, setTab] = useState<'music' | 'clipboard'>('music');
  const clipboardOn = useConfigStore((s) => Boolean(s.dock.clipboardHistory));
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchFocused = useRef(false);
  const isExpandedRef = useRef(false);
  const expandRef = useRef<() => void>(() => {});
  const lastCursorAt = useRef(0);
  isExpandedRef.current = isExpanded;
  const mediaInfo = useMediaStore((s) => s.mediaInfo);
  const controlMedia = useMediaStore((s) => s.controlMedia);
  const seekMedia = useMediaStore((s) => s.seekMedia);
  const [ephemeralEvent, setEphemeralEvent] = useState<EphemeralEvent | null>(null);
  const prevVolumeRef = useRef<number | null>(null);
  const prevMuteRef = useRef<boolean | null>(null);
  const prevNewestScreenshotRef = useRef<{ name: string; modified: number } | null>(null);
  const prevNewestDownloadRef = useRef<{ name: string; modified: number } | null>(null);
  const prevBatteryRef = useRef<{ percent: number; isCharging: boolean } | null>(null);

  const haloRef = useRef<HTMLDivElement>(null);
  const eventTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerEphemeral = useCallback((event: EphemeralEvent, durationMs: number = 2800) => {
    if (eventTimeoutRef.current) clearTimeout(eventTimeoutRef.current);
    setEphemeralEvent(event);
    eventTimeoutRef.current = setTimeout(() => {
      setEphemeralEvent(null);
    }, durationMs);
  }, []);

  const refreshMult = useRefreshMultiplier();

  useEffect(() => {
    if (!halo?.enabled) return;

    let mounted = true;
    let tick = 0;

    const poll = async () => {
      if (!mounted) return;
      tick++;

      if (halo.showSystemEvents) {
        try {
          if (window.electronAPI?.getBatteryStatus) {
            const b = await window.electronAPI.getBatteryStatus();
            if (mounted && b && b.hasBattery) {
              const prev = prevBatteryRef.current;
              if (prev && (b.isCharging !== prev.isCharging || Math.abs(b.percent - prev.percent) >= 5)) {
                triggerEphemeral({
                  type: 'battery',
                  title: b.isCharging ? 'Battery Charging' : 'Battery',
                  subtitle: `${b.percent}%`,
                  value: b.percent,
                });
              }
              prevBatteryRef.current = b;
            }
          }
        } catch (_) {}
      }

      if (tick % 2 === 0) return;

      try {
        if (halo.showScreenshots && window.electronAPI?.getRecentScreenshots) {
          const sc = await window.electronAPI.getRecentScreenshots();
          if (mounted && sc && sc.length > 0) {
            const newest = sc[0];
            const prev = prevNewestScreenshotRef.current;
            if (
              prev &&
              (newest.name !== prev.name || newest.modified !== prev.modified) &&
              newest.modified > prev.modified
            ) {
              triggerEphemeral({
                type: 'screenshot',
                title: 'Screenshot Captured',
                subtitle: newest.name || 'Saved to Pictures',
              });
            }
            prevNewestScreenshotRef.current = { name: newest.name, modified: newest.modified };
          }
        }

        if (halo.showDownloads && window.electronAPI?.getDownloads) {
          const dl = await window.electronAPI.getDownloads();
          if (mounted && dl && dl.length > 0) {
            const newest = dl[0];
            const prev = prevNewestDownloadRef.current;
            if (
              prev &&
              (newest.name !== prev.name || newest.modified !== prev.modified) &&
              newest.modified > prev.modified
            ) {
              triggerEphemeral({
                type: 'download',
                title: 'Download Finished',
                subtitle: newest.name || 'Saved to Downloads',
              });
            }
            prevNewestDownloadRef.current = { name: newest.name, modified: newest.modified };
          }
        }
      } catch (_) {}
    };

    poll();
    const interval = setInterval(poll, 2500 * refreshMult);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [
    halo?.enabled,
    halo?.showSystemEvents,
    halo?.showScreenshots,
    halo?.showDownloads,
    triggerEphemeral,
    refreshMult,
  ]);

  useEffect(() => {
    if (!halo?.enabled || !halo.showSystemEvents) return;
    let mounted = true;
    window.electronAPI
      ?.getAudioVolume?.()
      .then((res) => {
        if (!mounted || !res) return;
        prevVolumeRef.current = res.volume;
        prevMuteRef.current = res.isMuted;
      })
      .catch(() => {});
    const off = window.electronAPI?.onAudioChanged?.((res) => {
      if (!mounted) return;
      if (prevVolumeRef.current !== null && res.volume !== prevVolumeRef.current) {
        triggerEphemeral({ type: 'volume', title: `Volume ${res.volume}%`, value: res.volume }, 2200);
      }
      if (prevMuteRef.current !== null && res.isMuted !== prevMuteRef.current) {
        triggerEphemeral({ type: 'mute', title: res.isMuted ? 'Muted' : 'Unmuted' }, 2200);
      }
      prevVolumeRef.current = res.volume;
      prevMuteRef.current = res.isMuted;
    });
    return () => {
      mounted = false;
      off?.();
    };
  }, [halo?.enabled, halo?.showSystemEvents, triggerEphemeral]);

  useEffect(() => {
    if (isExpanded) {
      setRenderExpanded(true);
      setLeaving(false);
      return;
    }
    if (!renderExpanded) return;
    setLeaving(true);
    const t = setTimeout(() => {
      setRenderExpanded(false);
      setLeaving(false);
    }, 170);
    return () => clearTimeout(t);
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) return;
    const handleOutside = (e: MouseEvent) => {
      if (haloRef.current && !haloRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    const timer = setTimeout(() => {
      window.addEventListener('pointerdown', handleOutside);
    }, 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', handleOutside);
    };
  }, [isExpanded]);

  useEffect(() => {
    const onCursor = (e: Event) => {
      lastCursorAt.current = performance.now();
      const el = haloRef.current;
      if (!el || el.classList.contains('hidden')) return;
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
      const open = isExpandedRef.current;
      if (!open && y > 320) return;
      const r = el.getBoundingClientRect();
      const padX = open ? 14 : 10;
      const inside = x >= r.left - padX && x <= r.right + padX && y >= 0 && y <= r.bottom + (open ? 14 : 4);
      if (inside) {
        if (collapseTimer.current) {
          clearTimeout(collapseTimer.current);
          collapseTimer.current = null;
        }
        if (!open && !hoverTimer.current) {
          hoverTimer.current = setTimeout(() => {
            hoverTimer.current = null;
            expandRef.current();
          }, 70);
        }
      } else {
        if (hoverTimer.current) {
          clearTimeout(hoverTimer.current);
          hoverTimer.current = null;
        }
        if (open && !collapseTimer.current) {
          collapseTimer.current = setTimeout(() => {
            collapseTimer.current = null;
            if (!searchFocused.current) setIsExpanded(false);
          }, 260);
        }
      }
    };
    window.addEventListener('dokiii:cursor', onCursor);
    return () => {
      window.removeEventListener('dokiii:cursor', onCursor);
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
      if (collapseTimer.current) clearTimeout(collapseTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!isExpanded) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  const musicEnabled = Boolean(halo?.enabled);
  if (!musicEnabled && !clipboardOn) return null;

  const hasMedia = Boolean(musicEnabled && halo.showMusic && mediaInfo && (mediaInfo.title || mediaInfo.isPlaying));
  const hasActiveEvent = Boolean(ephemeralEvent || hasMedia);

  const shouldHide =
    musicEnabled && !clipboardOn && halo.displayMode === 'active' && !hasActiveEvent && !isExpanded;
  const activeTab: 'music' | 'clipboard' = !clipboardOn ? 'music' : !musicEnabled ? 'clipboard' : tab;

  const expand = () => {
    setTab(!clipboardOn || hasMedia ? 'music' : 'clipboard');
    setIsExpanded(true);
  };
  expandRef.current = expand;

  const handlePointerEnter = () => {
    window.electronAPI?.setIgnoreMouseEvents(false);
  };

  const handlePointerLeave = () => {
    if (!isExpanded) {
      window.electronAPI?.setIgnoreMouseEvents(true, true);
      return;
    }
    setTimeout(() => {
      const stale = performance.now() - lastCursorAt.current > 400;
      if (stale && isExpandedRef.current && !searchFocused.current) setIsExpanded(false);
    }, 500);
  };

  const handlePillClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isExpanded) expand();
  };

  const handleMediaControl = async (e: React.MouseEvent, action: 'play-pause' | 'next' | 'previous') => {
    e.stopPropagation();
    await controlMedia(action);
  };

  const getPillStateClass = () => {
    if (isExpanded) return `state-expanded tab-${activeTab}`;
    if (ephemeralEvent) {
      if (ephemeralEvent.type === 'volume' || ephemeralEvent.type === 'mute' || ephemeralEvent.type === 'battery') {
        return 'state-system';
      }
      return 'state-notification';
    }
    if (hasMedia) return 'state-music';
    return 'state-idle';
  };

  const renderCompactContent = () => {
    if (ephemeralEvent) {
      return (
        <>
          <div className="halo-compact-text">
            <span className="halo-compact-title">{ephemeralEvent.title}</span>
            {ephemeralEvent.subtitle && (
              <span className="halo-compact-subtitle">{ephemeralEvent.subtitle}</span>
            )}
          </div>
          {ephemeralEvent.type === 'volume' && ephemeralEvent.value !== undefined && (
            <div className="halo-system-bar">
              <div className="halo-system-bar-fill" style={{ width: `${ephemeralEvent.value}%` }} />
            </div>
          )}
          {ephemeralEvent.type === 'battery' && ephemeralEvent.value !== undefined && (
            <div className="halo-system-bar">
              <div
                className="halo-system-bar-fill"
                style={{
                  width: `${ephemeralEvent.value}%`,
                  background: ephemeralEvent.value < 20 ? '#ff453a' : '#30d158',
                }}
              />
            </div>
          )}
        </>
      );
    }

    if (hasMedia && mediaInfo) {
      return (
        <>
          {mediaInfo.albumArt ? (
            <div className="halo-compact-art">
              <img src={mediaInfo.albumArt} alt="" draggable={false} />
            </div>
          ) : (
            <div className="halo-compact-art">
              <IconMusic size={12} color="rgba(255, 255, 255, 0.7)" />
            </div>
          )}
          <div className="halo-compact-text">
            <span className="halo-compact-title">{mediaInfo.title || 'Playing'}</span>
            <span className="halo-compact-subtitle">{mediaInfo.artist || 'Media'}</span>
          </div>
          {mediaInfo.isPlaying && (
            <div className="halo-wave">
              <span className="halo-wave-bar b1" />
              <span className="halo-wave-bar b2" />
              <span className="halo-wave-bar b3" />
            </div>
          )}
        </>
      );
    }

    return null;
  };

  const renderExpandedContent = () => {
    const title = mediaInfo?.title || 'No Media Playing';
    const artist = mediaInfo?.artist || 'Ready to play';
    const isPlaying = Boolean(mediaInfo?.isPlaying);

    const showTabs = musicEnabled && clipboardOn;

    return (
      <>
        <div className="halo-exp-header">
          <div className="halo-exp-header-left">
            <div className="halo-logo">
              <img src={dokiiiLogo} alt="DOKIII" draggable={false} />
            </div>
            {showTabs ? (
              <div className="halo-tabs">
                <button
                  className={`halo-tab${activeTab === 'music' ? ' on' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTab('music');
                  }}
                  title="Now Playing"
                >
                  <IconMusic size={13} />
                </button>
                <button
                  className={`halo-tab${activeTab === 'clipboard' ? ' on' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTab('clipboard');
                  }}
                  title="Clipboard"
                >
                  <ClipboardGlyph size={13} />
                </button>
              </div>
            ) : (
              <span className="halo-exp-header-title">
                {activeTab === 'clipboard' ? 'Clipboard' : ephemeralEvent ? ephemeralEvent.title : 'Now Playing'}
              </span>
            )}
          </div>
          <span className="halo-exp-header-time">{activeTab === 'music' ? <HaloTimeLabel /> : null}</span>
        </div>

        {activeTab === 'clipboard' ? (
          <HaloClipboard
            onSearchFocus={(focused) => {
              searchFocused.current = focused;
            }}
            onDone={() => setIsExpanded(false)}
          />
        ) : (
        <div className="halo-exp-body">
          <div className="halo-exp-art">
            {mediaInfo?.albumArt ? (
              <img src={mediaInfo.albumArt} alt="" draggable={false} />
            ) : (
              <IconMusic size={24} color="rgba(255, 255, 255, 0.75)" />
            )}
          </div>

          <div className="halo-exp-info">
            <span className="halo-exp-title">{title}</span>
            <span className="halo-exp-artist">{artist}</span>
            <HaloSeekBar seekMedia={seekMedia} />
          </div>

          <div className="halo-exp-controls">
            <button
              className="halo-exp-btn"
              onClick={(e) => handleMediaControl(e, 'previous')}
              title="Previous"
            >
              <IconPrevious size={12} />
            </button>
            <button
              className="halo-exp-btn play"
              onClick={(e) => handleMediaControl(e, 'play-pause')}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <IconPause size={13} color="white" /> : <IconPlay size={13} color="white" />}
            </button>
            <button
              className="halo-exp-btn"
              onClick={(e) => handleMediaControl(e, 'next')}
              title="Next"
            >
              <IconNext size={12} />
            </button>
          </div>
        </div>
        )}
      </>
    );
  };

  return (
    <div
      ref={haloRef}
      className={`halo-root halo-notch${shouldHide ? ' hidden' : ''}${halo.reducedMotion ? ' reduced-motion' : ''}`}
      style={{ ['--halo-scale' as string]: (halo.size ?? 100) / 100 }}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <div
        className={`halo-pill ${getPillStateClass()}`}
        onClick={handlePillClick}
      >
        {renderExpanded ? (
          <div className={`halo-exp-wrap${leaving ? ' leaving' : ''}`}>{renderExpandedContent()}</div>
        ) : (
          <div className="halo-compact-wrap" key={getPillStateClass()}>
            {renderCompactContent()}
          </div>
        )}
      </div>
    </div>
  );
};

export default Halo;
