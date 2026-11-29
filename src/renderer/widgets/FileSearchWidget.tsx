import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePopover } from '../App';
import { IconFile, IconSearch, IconSettings } from '../components/Icons';

type ResultKind = 'app' | 'setting' | 'file' | 'folder';

interface SearchItem {
  id: string;
  kind: ResultKind;
  name: string;
  subtitle: string;
  target: string;
  icon?: string;
}

const SETTINGS_PAGES: { name: string; uri: string; words: string }[] = [
  { name: 'Wi-Fi', uri: 'ms-settings:network-wifi', words: 'wifi wireless internet network' },
  { name: 'Bluetooth & devices', uri: 'ms-settings:bluetooth', words: 'bluetooth devices pair' },
  { name: 'Network & internet', uri: 'ms-settings:network', words: 'network internet ethernet vpn' },
  { name: 'Display', uri: 'ms-settings:display', words: 'display screen resolution brightness scale' },
  { name: 'Sound', uri: 'ms-settings:sound', words: 'sound audio volume speaker microphone' },
  { name: 'Notifications', uri: 'ms-settings:notifications', words: 'notifications alerts focus' },
  { name: 'Power & battery', uri: 'ms-settings:batterysaver', words: 'power battery sleep saver' },
  { name: 'Storage', uri: 'ms-settings:storagesense', words: 'storage disk space cleanup' },
  { name: 'Personalization', uri: 'ms-settings:personalization', words: 'personalization theme wallpaper background colors' },
  { name: 'Installed apps', uri: 'ms-settings:appsfeatures', words: 'apps programs uninstall features' },
  { name: 'Default apps', uri: 'ms-settings:defaultapps', words: 'default apps browser' },
  { name: 'Taskbar', uri: 'ms-settings:taskbar', words: 'taskbar' },
  { name: 'Night light', uri: 'ms-settings:nightlight', words: 'night light blue warm' },
  { name: 'Mouse', uri: 'ms-settings:mousetouchpad', words: 'mouse touchpad cursor pointer' },
  { name: 'Date & time', uri: 'ms-settings:dateandtime', words: 'date time clock timezone' },
  { name: 'Language & region', uri: 'ms-settings:regionlanguage', words: 'language region keyboard' },
  { name: 'Privacy & security', uri: 'ms-settings:privacy', words: 'privacy security permissions' },
  { name: 'Windows Update', uri: 'ms-settings:windowsupdate', words: 'windows update upgrade' },
  { name: 'Accounts', uri: 'ms-settings:yourinfo', words: 'account user profile sign in' },
];

const GROUP_LABELS: Record<ResultKind, string> = {
  app: 'Applications',
  setting: 'Settings',
  file: 'Files',
  folder: 'Folders',
};

const matchRank = (text: string, needle: string): number => {
  const lower = text.toLowerCase();
  if (lower.startsWith(needle)) return 0;
  if (lower.split(/\s+/).some((word) => word.startsWith(needle))) return 1;
  if (lower.includes(needle)) return 2;
  return -1;
};

const iconCache = new Map<string, string | null>();

export default function FileSearchWidget() {
  const { activePopover, openPopover, closePopover } = usePopover();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [icons, setIcons] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  const isOpen = activePopover === 'file-search' && query.trim().length > 0;

  useEffect(() => {
    const handler = setTimeout(() => {
      const trimmed = query.trim();
      if (!trimmed) {
        requestIdRef.current++;
        setItems([]);
        setIcons({});
        closePopover();
        return;
      }
      const needle = trimmed.toLowerCase();
      const requestId = ++requestIdRef.current;

      const settings: SearchItem[] = SETTINGS_PAGES.filter(
        (page) => matchRank(page.name, needle) >= 0 || page.words.includes(needle)
      )
        .sort((a, b) => matchRank(a.name, needle) - matchRank(b.name, needle))
        .slice(0, 3)
        .map((page) => ({
          id: `setting:${page.uri}`,
          kind: 'setting' as const,
          name: page.name,
          subtitle: 'Windows Settings',
          target: page.uri,
        }));

      Promise.all([
        window.electronAPI.searchApps(trimmed).catch(() => []),
        window.electronAPI.searchFiles(trimmed).catch(() => []),
      ]).then(([apps, files]) => {
        if (requestIdRef.current !== requestId) return;
        const appItems: SearchItem[] = apps.map((app) => ({
          id: `app:${app.path}`,
          kind: 'app' as const,
          name: app.name,
          subtitle: 'Application',
          target: app.path,
          icon: app.icon,
        }));
        const seen = new Set(appItems.map((item) => item.name.toLowerCase()));
        const fileItems: SearchItem[] = files
          .filter((file) => file.type !== 'app' && !seen.has(file.name.toLowerCase()))
          .slice(0, 6)
          .map((file) => ({
            id: `file:${file.path}`,
            kind: file.type === 'folder' ? ('folder' as const) : ('file' as const),
            name: file.name,
            subtitle: file.path,
            target: file.path,
          }));
        setItems([...appItems.slice(0, 6), ...settings, ...fileItems]);
        setSelectedIndex(0);
        openPopover('file-search');
      });
    }, 120);

    return () => clearTimeout(handler);
  }, [query, openPopover, closePopover]);

  useEffect(() => {
    let cancelled = false;
    items
      .filter((item) => (item.kind === 'file' || item.kind === 'folder') && !item.icon)
      .forEach((item) => {
        if (iconCache.has(item.target)) {
          const cached = iconCache.get(item.target);
          if (cached) setIcons((prev) => ({ ...prev, [item.id]: cached }));
          return;
        }
        window.electronAPI
          .getAppIcon(item.target)
          .then((icon) => {
            iconCache.set(item.target, icon);
            if (!cancelled && icon) setIcons((prev) => ({ ...prev, [item.id]: icon }));
          })
          .catch(() => {});
      });
    return () => {
      cancelled = true;
    };
  }, [items]);

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>('.search-result-item.selected');
    row?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, items]);

  const rows = useMemo(() => {
    const out: ({ header: string } | { item: SearchItem; index: number })[] = [];
    let lastGroup = '';
    items.forEach((item, index) => {
      const group = index === 0 ? 'Top Hit' : GROUP_LABELS[item.kind];
      if (group !== lastGroup) {
        out.push({ header: group });
        lastGroup = group;
      }
      out.push({ item, index });
    });
    return out;
  }, [items]);

  const launch = (item: SearchItem) => {
    window.electronAPI.openPath(item.target);
    closePopover();
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setQuery('');
      closePopover();
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) launch(items[selectedIndex]);
    }
  };

  const renderIcon = (item: SearchItem) => {
    const src = item.icon || icons[item.id];
    if (src) return <img className="search-result-img" src={src} alt="" draggable={false} />;
    if (item.kind === 'setting') {
      return (
        <span className="search-result-glyph">
          <IconSettings size={16} />
        </span>
      );
    }
    return (
      <span className="search-result-glyph">
        <IconFile size={16} />
      </span>
    );
  };

  return (
    <div className="search-widget" onClick={(e) => e.stopPropagation()}>
      <input
        ref={inputRef}
        type="text"
        className="search-input"
        placeholder="Search apps, files, settings"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (query.trim()) openPopover('file-search');
        }}
      />
      {isOpen && (
        <div className="search-results" ref={listRef}>
          {items.length === 0 ? (
            <div className="search-empty">
              <IconSearch size={14} style={{ marginRight: '6px' }} />
              <span>No results found</span>
            </div>
          ) : (
            rows.map((row) =>
              'header' in row ? (
                <div key={`h:${row.header}`} className="search-group-label">
                  {row.header}
                </div>
              ) : (
                <div
                  key={row.item.id}
                  className={`search-result-item${row.index === selectedIndex ? ' selected' : ''}`}
                  onMouseMove={() => setSelectedIndex(row.index)}
                  onClick={() => launch(row.item)}
                >
                  <span className="search-result-icon">{renderIcon(row.item)}</span>
                  <div className="search-result-text">
                    <div className="search-result-name">{row.item.name}</div>
                    <div className="search-result-path">{row.item.subtitle}</div>
                  </div>
                </div>
              )
            )
          )}
        </div>
      )}
    </div>
  );
}
