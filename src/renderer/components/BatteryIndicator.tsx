import React, { useState, useEffect } from 'react';
import { useRefreshMultiplier } from '../hooks/usePerformance';

interface BatteryState {
  percent: number | null;
  isCharging: boolean;
  hasBattery: boolean;
}

export const BatteryIndicator: React.FC = () => {
  const [battery, setBattery] = useState<BatteryState | null>(null);
  const refreshMult = useRefreshMultiplier();

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const load = async () => {
      let next: BatteryState | null = null;
      try {
        next = (await window.electronAPI?.getBatteryStatus?.()) ?? null;
      } catch {
        next = null;
      }
      if (!mounted) return;
      if (next) setBattery(next);
      if (next && !next.hasBattery) return;
      timer = setTimeout(load, 60000 * refreshMult);
    };

    load();
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, [refreshMult]);

  if (!battery || !battery.hasBattery || battery.percent === null) return null;

  const percent = Math.max(0, Math.min(100, Math.round(battery.percent)));
  const low = percent <= 15 && !battery.isCharging;

  return (
    <>
      <div className="widget-separator" />
      <div
        className={`dock-battery${low ? ' low' : ''}`}
        title={`${percent}%${battery.isCharging ? ' charging' : ''}`}
      >
        <svg width="22" height="11" viewBox="0 0 22 11" aria-hidden="true">
          <rect x="0.5" y="0.5" width="18" height="10" rx="3" fill="none" stroke="currentColor" opacity="0.5" />
          <rect x="2" y="2" width={(percent / 100) * 15} height="7" rx="1.6" fill="currentColor" />
          <rect x="19.5" y="3.5" width="1.6" height="4" rx="0.8" fill="currentColor" opacity="0.5" />
          {battery.isCharging && (
            <path
              d="M10.6 1.6 7.2 6.1h2.3L8.7 9.4l3.5-4.7H9.9z"
              fill="#1c1c1e"
              stroke="#ffffff"
              strokeWidth="0.5"
              strokeLinejoin="round"
            />
          )}
        </svg>
        <span>{percent}%</span>
      </div>
    </>
  );
};

export default BatteryIndicator;
