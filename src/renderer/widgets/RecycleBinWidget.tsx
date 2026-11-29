import React, { useState, useEffect, useCallback } from 'react';
import { useRefreshMultiplier } from '../hooks/usePerformance';
import { IconTrash } from '../components/Icons';
import trashEmptyIcon from '../assets/icons/trash-empty.png';
import trashFullIcon from '../assets/icons/trash-full.png';

/** macOS-style trash can artwork: a clear bin, and the same bin filled with papers and app icons. */
const TrashGlyph: React.FC<{ full: boolean }> = ({ full }) => (
  <img
    className="trash-glyph"
    src={full ? trashFullIcon : trashEmptyIcon}
    alt=""
    draggable={false}
    style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
  />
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
