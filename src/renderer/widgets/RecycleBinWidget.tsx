import React, { useState, useEffect, useCallback } from 'react';
import { useRefreshMultiplier } from '../hooks/usePerformance';
import { IconTrash } from '../components/Icons';

/**
 * macOS-style trash can: frosted-glass mesh bin that shows crumpled paper
 * when there is something inside. Right-click for Open / Empty.
 */
const TrashGlyph: React.FC<{ full: boolean }> = ({ full }) => (
  <svg className="trash-glyph" viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <defs>
      <linearGradient id="trashBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgba(255,255,255,0.55)" />
        <stop offset="0.5" stopColor="rgba(205,215,230,0.32)" />
        <stop offset="1" stopColor="rgba(150,165,190,0.42)" />
      </linearGradient>
      <linearGradient id="trashRim" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgba(255,255,255,0.85)" />
        <stop offset="1" stopColor="rgba(190,200,215,0.55)" />
      </linearGradient>
    </defs>
    {full && (
      <g>
        <path d="M17 17 L22 9 L29 14 L35 7 L41 13 L48 9 L47 18 Z" fill="rgba(255,255,255,0.9)" />
        <path d="M22 9 L24 17 M35 7 L33 17 M41 13 L40 18" stroke="rgba(150,160,180,0.6)" strokeWidth="0.8" fill="none" />
      </g>
    )}
    {/* body */}
    <path
      d="M12 16 H52 L48.5 55 Q48.2 58 45 58 H19 Q15.8 58 15.5 55 Z"
      fill="url(#trashBody)"
      stroke="rgba(255,255,255,0.55)"
      strokeWidth="1"
    />
    {/* mesh */}
    <g stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" fill="none">
      <path d="M20 20 L22 55 M28 20 L28.6 55 M36 20 L35.4 55 M44 20 L42 55" />
      <path d="M13.5 28 H50.5 M14.2 37 H49.8 M14.9 46 H49.1" />
    </g>
    {/* rim */}
    <rect x="9" y="12" width="46" height="6" rx="3" fill="url(#trashRim)" stroke="rgba(255,255,255,0.6)" strokeWidth="0.8" />
  </svg>
);

export const RecycleBinWidget: React.FC = () => {
  const [count, setCount] = useState<number>(0);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const fetchCount = useCallback(async () => {
    try {
      if (window.electronAPI?.getRecycleBinCount) {
        setCount(await window.electronAPI.getRecycleBinCount());
      }
    } catch {}
  }, []);

  const refreshMult = useRefreshMultiplier();

  useEffect(() => {
    fetchCount();
    const interval = setInterval(fetchCount, 45000 * refreshMult);
    return () => clearInterval(interval);
  }, [refreshMult, fetchCount]);

  const open = () => {
    try {
      window.electronAPI?.openRecycleBin();
      setTimeout(fetchCount, 1500);
    } catch {}
  };

  const empty = async () => {
    setMenu(null);
    try {
      await window.electronAPI?.emptyRecycleBin();
    } catch {}
    setTimeout(fetchCount, 800);
  };

  return (
    <>
      <div
        className={`recycle-bin-widget${count > 0 ? ' is-full' : ''}`}
        onClick={open}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        title="Recycle Bin"
      >
        <div className="recycle-bin-icon">
          <TrashGlyph full={count > 0} />
        </div>
      </div>

      {menu && (
        <div
          className="widget-library-overlay"
          style={{ background: 'transparent', zIndex: 10010 }}
          onClick={() => setMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu(null);
          }}
        >
          <div
            className="dock-app-context-menu"
            style={{
              left: Math.max(110, Math.min(window.innerWidth - 110, menu.x)),
              bottom: window.innerHeight - menu.y + 12,
              transform: 'translateX(-50%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="context-menu-item" onClick={() => { setMenu(null); open(); }}>
              <IconTrash size={12} />
              <span>Open Recycle Bin</span>
            </button>
            <div className="context-menu-divider" />
            <button
              className="context-menu-item danger"
              disabled={count === 0}
              onClick={empty}
              style={count === 0 ? { opacity: 0.4, pointerEvents: 'none' } : undefined}
            >
              <IconTrash size={12} />
              <span>Empty Recycle Bin{count > 0 ? ` (${count})` : ''}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default RecycleBinWidget;
