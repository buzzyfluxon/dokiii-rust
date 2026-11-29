import { useRef, useEffect, useCallback, useState } from 'react';
import { PROFILE, rc } from '../profile';

interface UseDockMagnificationOptions {
  dockRef: React.RefObject<HTMLDivElement>;
  enabled: boolean;
  maxScale: number;
  radius?: number;
  position?: 'bottom' | 'left' | 'right';
  isDragging?: boolean;
}

interface HoveredItemInfo {
  id: string;
  title: string;
  rect: DOMRect;
}

export const useDockMagnification = ({
  dockRef,
  enabled,
  maxScale,
  radius = 165,
  position = 'bottom',
  isDragging = false,
}: UseDockMagnificationOptions) => {
  const isVertical = position === 'left' || position === 'right';

  const isHoveredRef = useRef(false);
  const pointerCoordRef = useRef<number | null>(null);
  const scalesRef = useRef<Map<HTMLElement, number>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const updateRef = useRef<() => void>(() => undefined);
  const tick = useCallback(() => updateRef.current(), []);

  // Item list is cached for the length of one animation run instead of being queried every frame.
  const itemsRef = useRef<HTMLElement[]>([]);
  const rectsRef = useRef<DOMRect[]>([]);
  const shownRef = useRef<{ id: string; x: number; top: number; at: number } | null>(null);

  const [hoveredItem, setHoveredItem] = useState<HoveredItemInfo | null>(null);

  const publishHovered = useCallback((el: HTMLElement | null, force: boolean) => {
    if (!el) {
      if (shownRef.current) {
        shownRef.current = null;
        setHoveredItem(null);
      }
      return;
    }
    const title = el.getAttribute('data-dock-title') || '';
    const id = el.getAttribute('data-dock-item') || '';
    if (!title) {
      publishHovered(null, true);
      return;
    }
    const rect = el.getBoundingClientRect();
    const prev = shownRef.current;
    const now = performance.now();
    const moved = !prev || Math.abs(prev.x - rect.x) >= 1.5 || Math.abs(prev.top - rect.top) >= 1.5;
    // Re-render the dock for the tooltip only when it matters: another item, a visible move, at most every 80ms.
    if (!force && prev && prev.id === id && (!moved || now - prev.at < 80)) return;
    shownRef.current = { id, x: rect.x, top: rect.top, at: now };
    setHoveredItem({ id, title, rect });
  }, []);

  const updateItems = useCallback(() => {
    rafIdRef.current = null;

    if (!dockRef.current) {
      isHoveredRef.current = false;
      pointerCoordRef.current = null;
      return;
    }

    let items = itemsRef.current;
    if (items.length === 0 || !items[0].isConnected) {
      items = Array.from(dockRef.current.querySelectorAll<HTMLElement>('[data-dock-item]'));
      itemsRef.current = items;
    }
    if (items.length === 0) return;

    const pointerCoord = pointerCoordRef.current;
    const isHovered = isHoveredRef.current && !isDragging && enabled && pointerCoord !== null;

    // Phase 1: read every position in one go, so the browser lays out once per frame.
    const rects = rectsRef.current;
    rects.length = items.length;
    for (let i = 0; i < items.length; i++) rects[i] = items[i].getBoundingClientRect();
    if (PROFILE) {
      rc('magnify.frames');
      rc('magnify.rectReads', items.length);
    }

    // Phase 2: work out the scales and write the styles, touching only items that changed.
    let maxCurrentScale = 1;
    let closestItem: HTMLElement | null = null;
    let anyNeedsUpdate = false;

    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      const rect = rects[i];

      let targetScale = 1;

      if (isHovered && pointerCoord !== null) {
        const itemCenter = isVertical
          ? rect.top + rect.height / 2
          : rect.left + rect.width / 2;

        const dist = Math.abs(pointerCoord - itemCenter);

        if (dist < radius) {
          const factor = Math.cos((dist / radius) * (Math.PI / 2)) ** 2;
          targetScale = 1 + (maxScale - 1) * factor;
        }
      }

      const currentScale = scalesRef.current.get(el) ?? 1;
      const diff = targetScale - currentScale;

      let newScale = currentScale;
      if (Math.abs(diff) > 0.001) {
        newScale = currentScale + diff * 0.22;
        anyNeedsUpdate = true;
      } else {
        newScale = targetScale;
      }

      if (newScale > maxCurrentScale) {
        maxCurrentScale = newScale;
        closestItem = el;
      }

      if (newScale === currentScale && scalesRef.current.has(el)) continue;
      scalesRef.current.set(el, newScale);

      const marginDelta = (newScale - 1) * (isVertical ? 8 : 10);
      const style = el.style;
      style.transform = newScale === 1 ? '' : `scale(${newScale.toFixed(4)})`;

      if (isVertical) {
        style.transformOrigin = position === 'left' ? '0% 50%' : '100% 50%';
        style.marginTop = `${marginDelta.toFixed(2)}px`;
        style.marginBottom = `${marginDelta.toFixed(2)}px`;
        style.marginLeft = '0px';
        style.marginRight = '0px';
      } else {
        style.transformOrigin = '50% 100%';
        style.marginLeft = `${marginDelta.toFixed(2)}px`;
        style.marginRight = `${marginDelta.toFixed(2)}px`;
        style.marginTop = '0px';
        style.marginBottom = '0px';
      }
    }

    if (isHovered && closestItem && maxCurrentScale > 1.15) {
      // Final position once the animation has settled, otherwise throttled.
      publishHovered(closestItem, !anyNeedsUpdate);
    } else {
      publishHovered(null, true);
    }

    // Keep going only while something is still moving. A resting pointer costs nothing:
    // the next pointer move starts the loop again.
    if (anyNeedsUpdate) {
      rafIdRef.current = requestAnimationFrame(tick);
    }
  }, [dockRef, enabled, maxScale, radius, position, isVertical, isDragging, tick, publishHovered]);

  updateRef.current = updateItems;

  const startLoop = useCallback(() => {
    if (rafIdRef.current === null) {
      itemsRef.current = []; // re-read the item list once per animation run
      rafIdRef.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  const onPointerEnter = useCallback(() => {
    isHoveredRef.current = true;
    startLoop();
  }, [startLoop]);

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      isHoveredRef.current = true;
      pointerCoordRef.current = isVertical ? e.clientY : e.clientX;
      startLoop();
    },
    [isVertical, startLoop]
  );

  const onPointerLeave = useCallback(() => {
    isHoveredRef.current = false;
    pointerCoordRef.current = null;
    startLoop();
  }, [startLoop]);

  useEffect(() => {
    if (!enabled || isDragging) {
      isHoveredRef.current = false;
      pointerCoordRef.current = null;
      startLoop();
    }
  }, [enabled, isDragging, startLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  return {
    onPointerEnter,
    onPointerMove,
    onPointerLeave,
    hoveredItem,
  };
};

export default useDockMagnification;
