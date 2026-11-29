import React, { useEffect, useRef, useState } from 'react';
import { FitBox } from './FitBox';

interface FocusTimerWidgetProps {
  width: number;
  height: number;
  data?: Record<string, any>;
  onUpdateData: (patch: Record<string, any>) => void;
}

const PRESETS = [15, 25, 45, 60];
const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const stopDrag = (e: React.PointerEvent) => e.stopPropagation();

const pad = (n: number) => String(n).padStart(2, '0');

const RoundButton: React.FC<{
  size: number;
  filled?: boolean;
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}> = ({ size, filled, label, onPress, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onPointerDown={stopDrag}
    onClick={(e) => {
      e.stopPropagation();
      onPress();
    }}
    style={{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: '50%',
      border: 'none',
      padding: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      outline: 'none',
      background: filled ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.14)',
      color: filled ? '#1c1c1e' : 'rgba(255,255,255,0.8)',
      transition: 'background 0.2s ease, transform 0.12s ease',
    }}
  >
    {children}
  </button>
);

const PlayIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
    <path d="M5 3.2v11.6a.6.6 0 0 0 .9.5l9-5.8a.6.6 0 0 0 0-1l-9-5.8a.6.6 0 0 0-.9.5z" />
  </svg>
);

const PauseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
    <rect x="4" y="3" width="3.6" height="12" rx="1.2" />
    <rect x="10.4" y="3" width="3.6" height="12" rx="1.2" />
  </svg>
);

const ResetIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 8a5.5 5.5 0 1 0 1.8-4.1" />
    <path d="M2.5 2.5v3h3" />
  </svg>
);

/**
 * A simple focus timer. It keeps an end time instead of counting ticks, so it stays correct
 * after a restart, and it only wakes up once a second while it is actually running.
 */
export const FocusTimerWidget: React.FC<FocusTimerWidgetProps> = ({ width, height, data, onUpdateData }) => {
  const minutes: number = PRESETS.includes(data?.minutes) ? data!.minutes : 25;
  const running = Boolean(data?.running);
  const endsAt: number | null = typeof data?.endsAt === 'number' ? data.endsAt : null;
  const remaining: number | null = typeof data?.remaining === 'number' ? data.remaining : null;
  const done = Boolean(data?.done);
  const total = minutes * 60000;

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const left = running && endsAt ? Math.max(0, endsAt - now) : done ? 0 : remaining ?? total;

  // Finish once, even if the saved state takes a moment to come back.
  const finishing = useRef(false);
  useEffect(() => {
    if (!running) {
      finishing.current = false;
      return;
    }
    if (endsAt && now >= endsAt && !finishing.current) {
      finishing.current = true;
      onUpdateData({ running: false, endsAt: null, remaining: 0, done: true });
    }
  }, [running, endsAt, now, onUpdateData]);

  const paused = !running && !done && remaining !== null && remaining < total;
  const idle = !running && !done && !paused;

  const start = () => {
    const base = done || remaining === null || remaining <= 0 ? total : remaining;
    onUpdateData({ running: true, endsAt: Date.now() + base, remaining: null, done: false });
  };
  const pause = () => onUpdateData({ running: false, endsAt: null, remaining: Math.max(0, (endsAt ?? Date.now()) - Date.now()) });
  const reset = () => onUpdateData({ running: false, endsAt: null, remaining: null, done: false });
  const cycle = () => {
    const next = PRESETS[(PRESETS.indexOf(minutes) + 1) % PRESETS.length];
    onUpdateData({ minutes: next, remaining: null, done: false });
  };

  const totalSeconds = Math.ceil(left / 1000);
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  const fraction = done ? 1 : Math.max(0, Math.min(1, left / total));
  const accent = done ? '#30d158' : running ? '#ff9f0a' : 'rgba(255,255,255,0.88)';
  const caption = done ? 'Done' : running ? 'Focus' : paused ? 'Paused' : 'Ready';

  return (
    <FitBox width={width} height={height} designWidth={190} designHeight={190}>
      <div
        style={{
          width: '190px',
          height: '190px',
          boxSizing: 'border-box',
          padding: '12px 0 12px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ position: 'relative', width: '124px', height: '124px' }}>
          <svg width="124" height="124" viewBox="0 0 124 124" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="62" cy="62" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
            <circle
              cx="62"
              cy="62"
              r={RADIUS}
              fill="none"
              stroke={accent}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              pointerEvents: 'none',
            }}
          >
            <span style={{ fontSize: '28px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.5px' }}>
              {pad(mm)}:{pad(ss)}
            </span>
            <span style={{ fontSize: '11px', opacity: 0.6, marginTop: '1px' }}>{caption}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <RoundButton size={34} label="Reset" onPress={reset}>
            <ResetIcon />
          </RoundButton>
          <RoundButton size={44} filled label={running ? 'Pause' : 'Start'} onPress={running ? pause : start}>
            {running ? <PauseIcon /> : <PlayIcon />}
          </RoundButton>
          <button
            type="button"
            title={idle || done ? 'Change length' : 'Reset to change the length'}
            disabled={!(idle || done)}
            onPointerDown={stopDrag}
            onClick={(e) => {
              e.stopPropagation();
              cycle();
            }}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: 'none',
              padding: 0,
              background: 'rgba(255,255,255,0.14)',
              color: 'rgba(255,255,255,0.8)',
              fontSize: '11px',
              fontWeight: 600,
              cursor: idle || done ? 'pointer' : 'default',
              opacity: idle || done ? 1 : 0.4,
              outline: 'none',
            }}
          >
            {minutes}m
          </button>
        </div>
      </div>
    </FitBox>
  );
};
