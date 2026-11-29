import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePopover } from '../App';
import { useConfigStore } from '../store/configStore';
import './clipboard.css';

interface ClipboardPreview {
  id: number;
  preview: string;
  length: number;
  ts: number;
}

const timeAgo = (ts: number, now: number) => {
  const secs = Math.max(0, Math.round((now - ts) / 1000));
  if (secs < 5) return 'just now';
  if (secs < 60) return `${secs} sec ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
};

export const ClipboardStrip: React.FC = () => {
  const enabled = useConfigStore((s) => Boolean(s.dock.clipboardHistory));
  const { activePopover, openPopover, closePopover } = usePopover();
  const [items, setItems] = useState<ClipboardPreview[]>([]);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const open = enabled && activePopover === 'clipboard';

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return undefined;
    }
    let cancelled = false;
    window.electronAPI
      ?.getClipboardHistory?.()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch(() => undefined);
    const remove = window.electronAPI?.onClipboardChanged?.((list) => setItems(list));
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    let observed: Element | null = null;
    let observer: ResizeObserver | null = null;

    const place = () => {
      const button = buttonRef.current;
      if (!button) return;
      const root = document.querySelector('.halo-root');
      if (root) {
        button.style.left = `${Math.round(root.getBoundingClientRect().right + 8)}px`;
      } else {
        button.style.left = `calc(50% - 11px)`;
      }
    };

    const attach = () => {
      const root = document.querySelector('.halo-root');
      if (root === observed) return;
      observer?.disconnect();
      observed = root;
      if (root) {
        observer = new ResizeObserver(place);
        observer.observe(root);
      }
      place();
    };

    attach();
    const timer = setInterval(attach, 1000);
    window.addEventListener('resize', place);
    return () => {
      clearInterval(timer);
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [enabled]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return undefined;
    }
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 15000);
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      closePopover();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopover();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearInterval(tick);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closePopover]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => item.preview.toLowerCase().includes(needle));
  }, [items, query]);

  if (!enabled) return null;

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      closePopover();
    } else {
      openPopover('clipboard');
    }
  };

  const copy = (e: React.MouseEvent, item: ClipboardPreview) => {
    e.stopPropagation();
    window.electronAPI?.copyClipboardItem?.(item.id);
    setCopiedId(item.id);
    setTimeout(() => {
      setCopiedId(null);
      closePopover();
    }, 450);
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.clearClipboardHistory?.();
  };

  return (
    <>
      <button
        ref={buttonRef}
        className={`clip-trigger${open ? ' active' : ''}`}
        onClick={toggle}
        title="Clipboard"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="4" width="12" height="17" rx="2.5" />
          <path d="M9.5 4V3.5A1.5 1.5 0 0 1 11 2h2a1.5 1.5 0 0 1 1.5 1.5V4" />
        </svg>
      </button>

      {open && (
        <div ref={panelRef} className="clip-panel" onClick={(e) => e.stopPropagation()}>
          <div className="clip-header">
            <input
              className="clip-search"
              type="text"
              placeholder="Search clipboard"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            <button className="clip-clear" onClick={clear} disabled={items.length === 0}>
              Clear
            </button>
          </div>
          {visible.length === 0 ? (
            <div className="clip-empty">{items.length === 0 ? 'Text you copy will appear here' : 'No matches'}</div>
          ) : (
            <div className="clip-row">
              {visible.map((item) => (
                <button key={item.id} className="clip-card" onClick={(e) => copy(e, item)}>
                  <span className="clip-text">{item.preview}</span>
                  <span className="clip-meta">
                    {copiedId === item.id ? 'Copied' : timeAgo(item.ts, now)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default ClipboardStrip;
