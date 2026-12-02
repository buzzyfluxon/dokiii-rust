import React, { useEffect, useMemo, useState } from 'react';
import '../clipboard.css';

interface ClipboardPreview {
  id: number;
  preview: string;
  length: number;
  ts: number;
}

interface HaloClipboardProps {
  onSearchFocus: (focused: boolean) => void;
  onDone: () => void;
}

export const ClipboardGlyph: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="6" y="4" width="12" height="17" rx="2.5" />
    <path d="M9.5 4V3.5A1.5 1.5 0 0 1 11 2h2a1.5 1.5 0 0 1 1.5 1.5V4" />
  </svg>
);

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

const HaloClipboard: React.FC<HaloClipboardProps> = ({ onSearchFocus, onDone }) => {
  const [items, setItems] = useState<ClipboardPreview[]>([]);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    window.electronAPI
      ?.getClipboardHistory?.()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch(() => undefined);
    const remove = window.electronAPI?.onClipboardChanged?.((list) => setItems(list));
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => {
      cancelled = true;
      remove?.();
      clearInterval(tick);
      onSearchFocus(false);
    };
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => item.preview.toLowerCase().includes(needle));
  }, [items, query]);

  const copy = (e: React.MouseEvent, item: ClipboardPreview) => {
    e.stopPropagation();
    window.electronAPI?.copyClipboardItem?.(item.id);
    setCopiedId(item.id);
    setTimeout(() => {
      setCopiedId(null);
      onDone();
    }, 450);
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.clearClipboardHistory?.();
  };

  return (
    <div className="halo-clip" onClick={(e) => e.stopPropagation()}>
      <div className="clip-header">
        <input
          className="clip-search"
          type="text"
          placeholder="Search clipboard"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => onSearchFocus(true)}
          onBlur={() => onSearchFocus(false)}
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
              <span className="clip-meta">{copiedId === item.id ? 'Copied' : timeAgo(item.ts, now)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default HaloClipboard;
