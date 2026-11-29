import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FitBox } from './FitBox';

interface FocusControlsWidgetProps {
  width: number;
  height: number;
}

type Toggle = 'focus' | 'airplane';

const MoonIcon: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 26 26" fill="currentColor">
    <path d="M20.5 15.6A8.6 8.6 0 0 1 10.4 5.5a.7.7 0 0 0-.9-.8 9.4 9.4 0 1 0 11.8 11.8.7.7 0 0 0-.8-.9z" />
  </svg>
);

const AirplaneIcon: React.FC = () => (
  <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor">
    <path d="M26.2 13.6 17 12.2l-5-8.6a1 1 0 0 0-.9-.5h-1.3a.6.6 0 0 0-.6.8l2.3 8.2-5.4-.5-2-2.7a1 1 0 0 0-.8-.4H3.4a.5.5 0 0 0-.5.6L4.3 15 2.9 18.1a.5.5 0 0 0 .5.6h1.1a1 1 0 0 0 .8-.4l2-2.7 5.4-.5-2.3 8.2a.6.6 0 0 0 .6.8h1.3a1 1 0 0 0 .9-.5l5-8.6 9.2-1.4c1.4-.2 1.4-2.1 0-2.3z" />
  </svg>
);

const ScreenshotIcon: React.FC = () => (
  <svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 10V6.5a2 2 0 0 1 2-2H10M20 4.5h3.5a2 2 0 0 1 2 2V10M25.5 20v3.5a2 2 0 0 1-2 2H20M10 25.5H6.5a2 2 0 0 1-2-2V20" />
    <circle cx="15" cy="15" r="3.6" fill="currentColor" stroke="none" />
  </svg>
);

const stopDrag = (e: React.PointerEvent) => e.stopPropagation();

const Round: React.FC<{
  active: boolean;
  available: boolean;
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}> = ({ active, available, label, onPress, children }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={active}
    title={available ? label : `${label} not available`}
    disabled={!available}
    onPointerDown={stopDrag}
    onClick={(e) => {
      e.stopPropagation();
      onPress();
    }}
    style={{
      width: '70px',
      height: '70px',
      borderRadius: '50%',
      border: 'none',
      background: active ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.14)',
      color: active ? '#1c1c1e' : 'rgba(255,255,255,0.7)',
      cursor: available ? 'pointer' : 'not-allowed',
      opacity: available ? 1 : 0.4,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 0,
      outline: 'none',
      transition: 'background 0.2s ease, color 0.2s ease, transform 0.12s ease',
    }}
  >
    {children}
  </button>
);

/**
 * Control Center style tiles: Focus (pauses notifications), Airplane mode and a screenshot button.
 */
export const FocusControlsWidget: React.FC<FocusControlsWidgetProps> = ({ width, height }) => {
  const [focus, setFocus] = useState<boolean | null>(null);
  const [airplane, setAirplane] = useState<boolean | null>(null);
  const [snapped, setSnapped] = useState(false);
  const busy = useRef<Set<Toggle>>(new Set());
  const lastRead = useRef(0);

  const refresh = useCallback(async () => {
    lastRead.current = Date.now();
    try {
      const state = await window.electronAPI?.getFocusControls?.();
      if (!state) return;
      if (!busy.current.has('focus')) setFocus(state.focus);
      if (!busy.current.has('airplane')) setAirplane(state.airplane);
    } catch (_) {}
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleEnter = useCallback(() => {
    if (Date.now() - lastRead.current < 2000) return;
    void refresh();
  }, [refresh]);

  const toggle = async (kind: Toggle) => {
    const current = kind === 'focus' ? focus : airplane;
    if (current === null || busy.current.has(kind)) return;
    const setter = kind === 'focus' ? setFocus : setAirplane;
    busy.current.add(kind);
    setter(!current);
    try {
      const result =
        kind === 'focus'
          ? await window.electronAPI?.setFocusMode?.(!current)
          : await window.electronAPI?.setAirplaneMode?.(!current);
      setter(result === null || result === undefined ? current : result);
    } catch (_) {
      setter(current);
    }
    busy.current.delete(kind);
  };

  const snap = () => {
    setSnapped(true);
    window.electronAPI?.captureScreenshot?.('region')?.catch?.(() => {});
    setTimeout(() => setSnapped(false), 350);
  };

  const focusOn = focus === true;

  return (
    <FitBox width={width} height={height} designWidth={190} designHeight={190}>
      <div
        onPointerEnter={handleEnter}
        style={{
          width: '190px',
          height: '190px',
          boxSizing: 'border-box',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <button
          type="button"
          aria-pressed={focusOn}
          disabled={focus === null}
          title={focus === null ? 'Focus not available' : `Focus ${focusOn ? 'on' : 'off'}. Pauses notification banners.`}
          onPointerDown={stopDrag}
          onClick={(e) => {
            e.stopPropagation();
            void toggle('focus');
          }}
          style={{
            width: '150px',
            height: '70px',
            borderRadius: '35px',
            border: 'none',
            padding: '0 12px 0 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: focusOn ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.14)',
            color: focusOn ? '#1c1c1e' : 'rgba(255,255,255,0.85)',
            cursor: focus === null ? 'not-allowed' : 'pointer',
            opacity: focus === null ? 0.4 : 1,
            outline: 'none',
            transition: 'background 0.2s ease, color 0.2s ease',
            textAlign: 'left',
          }}
        >
          <span
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: focusOn ? '#5e5ce6' : 'rgba(255,255,255,0.18)',
              color: focusOn ? '#fff' : 'rgba(255,255,255,0.85)',
              transition: 'background 0.2s ease',
            }}
          >
            <MoonIcon />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
            <span style={{ fontSize: '15px', fontWeight: 600 }}>Focus</span>
            <span style={{ fontSize: '11px', opacity: 0.6 }}>{focusOn ? 'On' : 'Off'}</span>
          </span>
        </button>

        <div style={{ display: 'flex', justifyContent: 'space-between', width: '150px' }}>
          <Round
            label={`Airplane mode ${airplane ? 'on' : 'off'}`}
            active={airplane === true}
            available={airplane !== null}
            onPress={() => void toggle('airplane')}
          >
            <AirplaneIcon />
          </Round>
          <Round label="Screenshot" active={snapped} available onPress={snap}>
            <ScreenshotIcon />
          </Round>
        </div>
      </div>
    </FitBox>
  );
};
