import React, { useState, useEffect } from 'react';
import PerformanceTab from './performance/PerformanceTab';
import { useConfigStore, DokiiiAppTab } from '../store/configStore';
import { useWidgetStore } from '../store/widgetStore';
import { useLiquidGlassStore } from '../store/liquidGlassStore';
import { useUpdaterStore } from '../store/updaterStore';
import {
  DesktopWidgetType,
  DesktopWidgetSize,
  DEFAULT_SNOW_CONFIG,
} from '../../shared/constants';
import { IconClose, IconMinus, IconMaximize, IconRestore, IconRefresh } from './Icons';
import { WidgetLibraryView } from './library/WidgetLibraryView';
import appIcon from '../assets/icon.png';
import { isControlCenterWindow } from '../platform/windowKind';
import { WidgetColorStudio } from './WidgetColorStudio';
import AddAppModal from './AddAppModal';
import MacIcon from './MacIcon';
import './dokiii-app.css';

export const DokiiiApp: React.FC<{ onClosed?: () => void }> = ({ onClosed }) => {
  const {
    dock,
    profiles,
    activeProfileId,
    activeAppTab,
    closeDokiiiApp,
    setActiveAppTab,
    updateConfig,
    switchProfile,
    createProfile,
    renameProfile,
    duplicateProfile,
    deleteProfile,
    addDesktopWidget,
    removeDesktopWidget,
    setDesktopWidgetSize,
    resetDesktopWidgetPositions,
    toggleDesktopWidgetsVisible,
    removePinnedApp,
    launchOnStartup,
    setLaunchOnStartup,
  } = useConfigStore();

  const { enabledWidgets } = useWidgetStore();
  const isLiquidGlass = Boolean(dock.liquidGlassEnabled);
  const modalSample = useLiquidGlassStore((s) => s.getModalSample());
  const updater = useUpdaterStore((s) => s.updater);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const startUpdateDownload = useUpdaterStore((s) => s.startDownload);
  const installUpdate = useUpdaterStore((s) => s.installUpdate);

  const [newProfileName, setNewProfileName] = useState('');
  const [isAddAppOpen, setIsAddAppOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editNameInput, setEditNameInput] = useState('');
  const standalone = isControlCenterWindow();
  const [isMaximized, setIsMaximized] = useState(!standalone);
  const [closing, setClosing] = useState(false);
  const [navQuery, setNavQuery] = useState('');

  const handleClose = () => {
    if (!standalone) {
      closeDokiiiApp();
      return;
    }
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      void window.electronAPI.closeControlCenter();
      onClosed?.();
      setClosing(false);
    }, 210);
  };

  useEffect(() => {
    if (!standalone) return;
    const onRequestClose = () => handleClose();
    window.addEventListener('cc:request-close', onRequestClose);
    return () => window.removeEventListener('cc:request-close', onRequestClose);
  });
  const handleMinimize = () => {
    if (standalone) void window.electronAPI.minimizeControlCenter();
    else closeDokiiiApp();
  };
  const handleMaximize = () => {
    if (standalone) void window.electronAPI.toggleMaximizeControlCenter();
    setIsMaximized((v) => !v);
  };
  const handleDrag = (e: React.MouseEvent) => {
    if (!standalone || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
    void window.electronAPI.dragControlCenter();
  };
  const [sysMetrics, setSysMetrics] = useState<{ cpu: number | null; ram: number | null; ssd: number | null }>({
    cpu: null,
    ram: null,
    ssd: null,
  });
  const [batteryInfo, setBatteryInfo] = useState<{ percent: number; isCharging: boolean }>({
    percent: 100,
    isCharging: true,
  });

  useEffect(() => {
    let mounted = true;
    const loadTelemetry = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        if (window.electronAPI?.getSystemMetrics) {
          const m = await window.electronAPI.getSystemMetrics();
          if (mounted && m) setSysMetrics(m);
        }
        if (window.electronAPI?.getBatteryStatus) {
          const b = await window.electronAPI.getBatteryStatus();
          if (mounted && b) setBatteryInfo(b);
        }
      } catch (_) {}
    };
    loadTelemetry();
    const interval = setInterval(loadTelemetry, 4000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleCreateProfile = () => {
    if (!newProfileName.trim()) return;
    createProfile(newProfileName.trim());
    setNewProfileName('');
  };

  const handleSaveRename = (id: string) => {
    if (editNameInput.trim()) {
      renameProfile(id, editNameInput.trim());
    }
    setEditingProfileId(null);
  };

  const desktopWidgetsList = dock.desktopWidgets || [];

  const renderHomeTab = () => (
    <div className="dokiii-content-body">
      <div className="dokiii-grid">
        <div className="dokiii-stat-box">
          <span className="dokiii-stat-label">Active Profile</span>
          <span className="dokiii-stat-val" style={{ color: '#0a84ff' }}>
            {profiles.find((p) => p.id === activeProfileId)?.name || 'Default'}
          </span>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
            {profiles.length} total profiles configured
          </span>
        </div>

        <div className="dokiii-stat-box">
          <span className="dokiii-stat-label">System Performance</span>
          <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
            <div>
              <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)' }}>CPU </span>
              <span style={{ fontSize: '16px', fontWeight: 700 }}>{sysMetrics.cpu === null ? '--' : `${sysMetrics.cpu}%`}</span>
            </div>
            <div>
              <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)' }}>RAM </span>
              <span style={{ fontSize: '16px', fontWeight: 700 }}>{sysMetrics.ram === null ? '--' : `${sysMetrics.ram}%`}</span>
            </div>
            <div>
              <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)' }}>SSD </span>
              <span style={{ fontSize: '16px', fontWeight: 700 }}>{sysMetrics.ssd === null ? '--' : `${sysMetrics.ssd}%`}</span>
            </div>
          </div>
        </div>

        <div className="dokiii-stat-box">
          <span className="dokiii-stat-label">Desktop Widgets</span>
          <span className="dokiii-stat-val">
            {dock.desktopWidgetsVisible !== false ? desktopWidgetsList.length : 0}
          </span>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
            {dock.desktopWidgetsVisible !== false ? 'Visible on desktop' : 'Hidden'}
          </span>
        </div>

        <div className="dokiii-stat-box">
          <span className="dokiii-stat-label">Dock Apps & Widgets</span>
          <span className="dokiii-stat-val">
            {(dock.pinnedApps?.length || 0) + enabledWidgets.length}
          </span>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
            Position: {dock.position}
          </span>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Quick Controls</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Desktop Widgets</span>
            <span className="dokiii-row-desc">Show or hide widget layer on the desktop</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.desktopWidgetsVisible !== false ? 'active' : ''}`}
            onClick={toggleDesktopWidgetsVisible}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Dock Magnification</span>
            <span className="dokiii-row-desc">Smooth continuous wave magnification on hover</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.magnification ? 'active' : ''}`}
            onClick={() => updateConfig({ magnification: !dock.magnification })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Quick Profile Switch</span>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {profiles.map((p) => (
            <button
              key={p.id}
              className={`dokiii-btn ${p.id === activeProfileId ? 'primary' : 'secondary'}`}
              onClick={() => switchProfile(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderLibraryTab = () => <WidgetLibraryView />;

  const renderProfilesTab = () => (
    <div className="dokiii-content-body">
      <div className="dokiii-card">
        <span className="dokiii-card-title">Create Profile</span>
        <div style={{ display: 'flex', gap: '10px' }}>
          <input
            type="text"
            placeholder="Profile Name (e.g., Gaming, Writing)"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateProfile();
            }}
            style={{
              flex: 1,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: '8px',
              padding: '8px 12px',
              color: '#ffffff',
              fontSize: '13px',
              outline: 'none',
            }}
          />
          <button className="dokiii-btn primary" onClick={handleCreateProfile}>
            Create
          </button>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Available Profiles</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {profiles.map((p) => {
            const isActive = p.id === activeProfileId;
            const isEditing = editingProfileId === p.id;

            return (
              <div key={p.id} className="dokiii-row">
                <div className="dokiii-row-label">
                  {isEditing ? (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        value={editNameInput}
                        onChange={(e) => setEditNameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(p.id);
                        }}
                        style={{
                          background: 'rgba(255,255,255,0.12)',
                          border: '1px solid #0a84ff',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          color: '#ffffff',
                          fontSize: '13px',
                        }}
                      />
                      <button className="dokiii-btn primary" onClick={() => handleSaveRename(p.id)}>
                        Save
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="dokiii-row-name" style={{ fontSize: '14px', fontWeight: isActive ? 700 : 500 }}>
                        {p.name}
                      </span>
                      {isActive && (
                        <span style={{ fontSize: '10px', background: '#30d158', color: '#000000', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          ACTIVE
                        </span>
                      )}
                    </div>
                  )}
                  <span className="dokiii-row-desc">
                    {p.dockWidgets.length} dock widgets · {p.desktopWidgets?.length || 0} desktop widgets · {p.pinnedApps?.length || 0} apps
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  {!isActive && (
                    <button className="dokiii-btn primary" onClick={() => switchProfile(p.id)}>
                      Switch
                    </button>
                  )}
                  <button
                    className="dokiii-btn secondary"
                    onClick={() => {
                      setEditingProfileId(p.id);
                      setEditNameInput(p.name);
                    }}
                  >
                    Rename
                  </button>
                  <button className="dokiii-btn secondary" onClick={() => duplicateProfile(p.id)}>
                    Duplicate
                  </button>
                  {profiles.length > 1 && (
                    <button className="dokiii-btn danger" onClick={() => deleteProfile(p.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderDesktopTab = () => (
    <div className="dokiii-content-body">
      <div className="dokiii-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="dokiii-card-title">Desktop Widgets Layer</span>
            <span className="dokiii-row-desc" style={{ display: 'block', marginTop: '2px' }}>
              Freely positionable, transparent macOS widgets pinned to your desktop.
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="dokiii-btn secondary" onClick={resetDesktopWidgetPositions}>
              Reset Positions
            </button>
            <button
              className={`dokiii-btn ${dock.desktopWidgetsVisible !== false ? 'primary' : 'secondary'}`}
              onClick={toggleDesktopWidgetsVisible}
            >
              {dock.desktopWidgetsVisible !== false ? 'Hide Layer' : 'Show Layer'}
            </button>
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Widget Color</span>
        <WidgetColorStudio />
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Add Widget to Desktop</span>
        <div className="dokiii-grid">
          {[
            { type: 'world-clock' as const, name: 'World Clock', desc: 'World silhouette map & digital clock' },
            { type: 'date-day' as const, name: 'Date & Day', desc: 'Large date numeral with day label' },
            { type: 'system-controls' as const, name: 'System Controls', desc: 'Pill volume slider & audio toggles' },
            { type: 'quick-controls' as const, name: 'Quick Controls', desc: 'Glass brightness slider, Wi-Fi & Bluetooth' },
            { type: 'focus-controls' as const, name: 'Focus Controls', desc: 'Focus, Airplane mode & screenshot' },
            { type: 'focus-timer' as const, name: 'Focus Timer', desc: 'Ring timer with presets' },
            { type: 'system-monitor' as const, name: 'System Monitor', desc: 'Concentric 3-ring CPU, RAM, SSD' },
            { type: 'battery' as const, name: 'Battery', desc: 'Charge ring & laptop percentage' },
            { type: 'analog-clock' as const, name: 'Analog Clock', desc: 'Classic dark analog clock dial' },
            { type: 'calendar' as const, name: 'Calendar Month', desc: 'Monthly calendar grid with today highlight' },
            { type: 'moon-phase' as const, name: 'Moon Phase', desc: 'Live astronomical lunar shading' },
          ].map((item) => (
            <div key={item.type} className="dokiii-tile">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>{item.name}</span>
                <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)' }}>{item.desc}</span>
              </div>
              <button
                className="dokiii-btn primary"
                onClick={() => addDesktopWidget(item.type, 'small')}
              >
                + Add
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Active Desktop Widgets ({desktopWidgetsList.length})</span>
        {desktopWidgetsList.length === 0 ? (
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
            No desktop widgets currently added. Click "+ Add" above to add any widget.
          </span>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {desktopWidgetsList.map((w) => (
              <div key={w.id} className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name" style={{ textTransform: 'capitalize' }}>
                    {w.type.replace('-', ' ')}
                  </span>
                  <span className="dokiii-row-desc">
                    Size: {w.size} · Position: {Math.round(w.x)}, {Math.round(w.y)}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <select
                    className="dokiii-select"
                    value={w.size}
                    onChange={(e) => setDesktopWidgetSize(w.id, e.target.value as DesktopWidgetSize)}
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                  <button className="dokiii-btn danger" onClick={() => removeDesktopWidget(w.id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderDockTab = () => (
    <div className="dokiii-content-body">
      <div className="dokiii-card">
        <span className="dokiii-card-title">Dock Apps</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Add Application</span>
            <span className="dokiii-row-desc">Pin an app or a website to the dock</span>
          </div>
          <button className="dokiii-btn primary" onClick={() => setIsAddAppOpen(true)}>
            Add
          </button>
        </div>

        {(dock.pinnedApps || []).length > 0 && (
          <div className="dokiii-app-list">
            {(dock.pinnedApps || []).map((app) => (
              <div key={app.id} className="dokiii-app-item">
                <div className="dokiii-app-icon">
                  <MacIcon app={app} size={26} live={false} />
                </div>
                <span className="dokiii-app-name">{app.name}</span>
                <button className="dokiii-btn danger dokiii-app-remove" onClick={() => removePinnedApp(app.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <AddAppModal isOpen={isAddAppOpen} onClose={() => setIsAddAppOpen(false)} />

      <div className="dokiii-card">
        <span className="dokiii-card-title">Dock Position & Sizing</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Screen Position</span>
            <span className="dokiii-row-desc">Placement on your primary display</span>
          </div>
          <select
            className="dokiii-select"
            value={dock.position}
            onChange={(e) => updateConfig({ position: e.target.value as any })}
          >
            <option value="bottom">Bottom</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Icon Base Size</span>
            <span className="dokiii-row-desc">{dock.size}px</span>
          </div>
          <div className="dokiii-slider-group">
            <input
              type="range"
              min="36"
              max="96"
              className="dokiii-slider"
              value={dock.size}
              onChange={(e) => updateConfig({ size: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Item Spacing</span>
            <span className="dokiii-row-desc">{dock.widgetSpacing}px</span>
          </div>
          <div className="dokiii-slider-group">
            <input
              type="range"
              min="2"
              max="16"
              className="dokiii-slider"
              value={dock.widgetSpacing}
              onChange={(e) => updateConfig({ widgetSpacing: Number(e.target.value) })}
            />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Auto Hide</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Automatically Hide Dock</span>
            <span className="dokiii-row-desc">Reveal dock only when cursor touches the screen edge it sits on</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.autoHide ? 'active' : ''}`}
            onClick={() => {
              updateConfig({ autoHide: !dock.autoHide, desktopOnly: false });
              window.electronAPI?.setDesktopDockMode(false);
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Show Dock on Hover</span>
            <span className="dokiii-row-desc">Reveal the dock whenever the cursor is near it</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.showOnHover ? 'active' : ''}`}
            onClick={() => {
              updateConfig({ showOnHover: !dock.showOnHover, desktopOnly: false });
              window.electronAPI?.setDesktopDockMode(false);
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Hide Only Over Windows</span>
            <span className="dokiii-row-desc">
              Dock stays visible on the desktop and slides away when a window covers it. Move to the screen edge to bring it back.
            </span>
          </div>
          <div
            className={`dokiii-toggle ${dock.desktopOnly ? 'active' : ''}`}
            onClick={() => {
              const next = !dock.desktopOnly;
              updateConfig(next ? { desktopOnly: true, autoHide: false, showOnHover: false } : { desktopOnly: false });
              window.electronAPI?.setDesktopDockMode(next);
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Windows Taskbar</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Replace Windows Taskbar</span>
            <span className="dokiii-row-desc">
              Hides the taskbar and keeps the dock above your windows, except over full-screen apps. Works best with Automatically Hide Dock. Quitting DOKIII brings the taskbar back.
            </span>
          </div>
          <div
            className={`dokiii-toggle ${dock.replaceTaskbar ? 'active' : ''}`}
            onClick={() => {
              const next = !dock.replaceTaskbar;
              updateConfig({ replaceTaskbar: next });
              window.electronAPI?.setReplaceTaskbar(next);
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Status</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Show Battery</span>
            <span className="dokiii-row-desc">Small battery level at the end of the dock. Only shown on laptops.</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.showBattery !== false ? 'active' : ''}`}
            onClick={() => updateConfig({ showBattery: dock.showBattery === false })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Search</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Alt + Space shortcut</span>
            <span className="dokiii-row-desc">Open the search from anywhere. Turn off if another app already uses this shortcut.</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.searchHotkey !== false ? 'active' : ''}`}
            onClick={() => updateConfig({ searchHotkey: dock.searchHotkey === false })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Magnification Wave</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Enable Magnification</span>
            <span className="dokiii-row-desc">Icons scale up in a smooth wave following the cursor</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.magnification ? 'active' : ''}`}
            onClick={() => updateConfig({ magnification: !dock.magnification })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Magnification Scale</span>
            <span className="dokiii-row-desc">{dock.magnificationScale.toFixed(2)}x</span>
          </div>
          <div className="dokiii-slider-group">
            <input
              type="range"
              min="1.2"
              max="2.2"
              step="0.05"
              className="dokiii-slider"
              value={dock.magnificationScale}
              onChange={(e) => updateConfig({ magnificationScale: Number(e.target.value) })}
            />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Glassmorphism & Appearance</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Liquid Glass</span>
            <span className="dokiii-row-desc">Adaptive translucent glass that subtly refracts the desktop wallpaper</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.liquidGlassEnabled ? 'active' : ''}`}
            onClick={() => updateConfig({ liquidGlassEnabled: !dock.liquidGlassEnabled })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Corner Radius</span>
            <span className="dokiii-row-desc">{dock.cornerRadius}px</span>
          </div>
          <div className="dokiii-slider-group">
            <input
              type="range"
              min="12"
              max="32"
              className="dokiii-slider"
              value={dock.cornerRadius}
              onChange={(e) => updateConfig({ cornerRadius: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Blur Intensity</span>
            <span className="dokiii-row-desc">{dock.blur}px</span>
          </div>
          <div className="dokiii-slider-group">
            <input
              type="range"
              min="10"
              max="80"
              className="dokiii-slider"
              value={dock.blur}
              onChange={(e) => updateConfig({ blur: Number(e.target.value) })}
            />
          </div>
        </div>
      </div>
    </div>
  );

  const renderHaloTab = () => {
    const halo = dock.halo || {
      enabled: true,
      displayMode: 'always',
      overWindows: false,
      showInFullscreen: false,
      size: 100,
      reducedMotion: false,
      showMusic: true,
      showSystemEvents: true,
      showDownloads: true,
      showScreenshots: true,
    };

    return (
      <div className="dokiii-content-body">
        <div className="dokiii-card">
          <span className="dokiii-card-title">DOKIII Halo Controls</span>

          <div className="dokiii-row">
            <div className="dokiii-row-label">
              <span className="dokiii-row-name">Enable Halo</span>
              <span className="dokiii-row-desc">Top-center dynamic desktop overlay pill</span>
            </div>
            <div
              className={`dokiii-toggle ${halo.enabled ? 'active' : ''}`}
              onClick={() => updateConfig({ halo: { ...halo, enabled: !halo.enabled } })}
            >
              <div className="dokiii-toggle-handle" />
            </div>
          </div>

          {halo.enabled && (
            <>
              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Display Mode</span>
                  <span className="dokiii-row-desc">Always visible on desktop or only reveal during active events</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    className={`dokiii-btn ${halo.displayMode !== 'active' ? 'primary' : 'secondary'}`}
                    onClick={() => updateConfig({ halo: { ...halo, displayMode: 'always' } })}
                    style={{ fontSize: '11px', padding: '6px 12px' }}
                  >
                    Always On Desktop
                  </button>
                  <button
                    className={`dokiii-btn ${halo.displayMode === 'active' ? 'primary' : 'secondary'}`}
                    onClick={() => updateConfig({ halo: { ...halo, displayMode: 'active' } })}
                    style={{ fontSize: '11px', padding: '6px 12px' }}
                  >
                    Show When Active
                  </button>
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Halo Size</span>
                  <span className="dokiii-row-desc">{halo.size ?? 100}%</span>
                </div>
                <div className="dokiii-slider-group">
                  <input
                    type="range"
                    min="70"
                    max="150"
                    step="5"
                    className="dokiii-slider"
                    value={halo.size ?? 100}
                    onChange={(e) => updateConfig({ halo: { ...halo, size: Number(e.target.value) } })}
                  />
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Show Over Windows</span>
                  <span className="dokiii-row-desc">
                    Keep Halo above your open apps. When off, Halo hides whenever a window covers the desktop. While on, the dock also stays above windows.
                  </span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.overWindows ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, overWindows: !halo.overWindows } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>

              {halo.overWindows && (
                <div className="dokiii-row">
                  <div className="dokiii-row-label">
                    <span className="dokiii-row-name">Show In Full Screen</span>
                    <span className="dokiii-row-desc">
                      Also keep Halo above full-screen apps, such as F11 in a browser or full-screen video. The dock stays hidden there.
                    </span>
                  </div>
                  <div
                    className={`dokiii-toggle ${halo.showInFullscreen ? 'active' : ''}`}
                    onClick={() => updateConfig({ halo: { ...halo, showInFullscreen: !halo.showInFullscreen } })}
                  >
                    <div className="dokiii-toggle-handle" />
                  </div>
                </div>
              )}

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Reduced Motion</span>
                  <span className="dokiii-row-desc">Disable spring morphing animations</span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.reducedMotion ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, reducedMotion: !halo.reducedMotion } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Music</span>
                  <span className="dokiii-row-desc">Display active track, artwork, and playback controls</span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.showMusic ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, showMusic: !halo.showMusic } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">System Events</span>
                  <span className="dokiii-row-desc">Display volume adjustments, mute toggles, and battery updates</span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.showSystemEvents ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, showSystemEvents: !halo.showSystemEvents } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Downloads</span>
                  <span className="dokiii-row-desc">Display download progress and completion notifications</span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.showDownloads ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, showDownloads: !halo.showDownloads } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>

              <div className="dokiii-row">
                <div className="dokiii-row-label">
                  <span className="dokiii-row-name">Screenshots</span>
                  <span className="dokiii-row-desc">Display confirmation alert when screenshot is taken</span>
                </div>
                <div
                  className={`dokiii-toggle ${halo.showScreenshots ? 'active' : ''}`}
                  onClick={() => updateConfig({ halo: { ...halo, showScreenshots: !halo.showScreenshots } })}
                >
                  <div className="dokiii-toggle-handle" />
                </div>
              </div>
            </>
          )}
        </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Halo Clipboard</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Clipboard History</span>
            <span className="dokiii-row-desc">
              Keeps the last 25 things you copy, as text only, in memory. Hover Halo and open its clipboard tab. Nothing is saved to disk or sent anywhere. It is cleared when you quit DOKIII or turn this off, and copies from password managers are skipped.
            </span>
          </div>
          <div
            className={`dokiii-toggle ${dock.clipboardHistory ? 'active' : ''}`}
            onClick={() => {
              const next = !dock.clipboardHistory;
              updateConfig({ clipboardHistory: next });
              window.electronAPI?.setClipboardHistory(next);
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>
      </div>
    );
  };

  const updateStatusLabel = (() => {
    switch (updater.status) {
      case 'checking':
        return 'Checking for updates…';
      case 'not-available':
        return "You're up to date";
      case 'available':
        return `DOKIII ${updater.version} is available`;
      case 'downloading':
        return `Downloading update… ${updater.percent}%`;
      case 'downloaded':
        return `DOKIII ${updater.version} is ready to install`;
      case 'error':
        return updater.phase === 'download'
          ? `Couldn't download the update: ${updater.message}`
          : `Couldn't check for updates: ${updater.message}`;
      default:
        return 'Check for the latest version of DOKIII';
    }
  })();

  const updateAction = (() => {
    switch (updater.status) {
      case 'checking':
        return { label: 'Checking…', onClick: undefined, disabled: true, variant: 'secondary', icon: false };
      case 'available':
        return { label: 'Update Now', onClick: startUpdateDownload, disabled: false, variant: 'primary', icon: false };
      case 'downloading':
        return null;
      case 'downloaded':
        return { label: 'Restart & Install', onClick: installUpdate, disabled: false, variant: 'primary', icon: false };
      case 'error':
        return {
          label: 'Retry',
          onClick: updater.phase === 'download' ? startUpdateDownload : checkForUpdates,
          disabled: false,
          variant: 'secondary',
          icon: true,
        };
      default:
        return { label: 'Check for Updates', onClick: checkForUpdates, disabled: false, variant: 'secondary', icon: true };
    }
  })();

  const renderSettingsTab = () => (
    <div className="dokiii-content-body">
      <div className="dokiii-card">
        <span className="dokiii-card-title">General Settings</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Launch at Startup</span>
            <span className="dokiii-row-desc">Automatically start DOKIII when you sign in to Windows</span>
          </div>
          <div
            className={`dokiii-toggle ${launchOnStartup ? 'active' : ''}`}
            onClick={() => setLaunchOnStartup(!launchOnStartup)}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Running App Indicators</span>
            <span className="dokiii-row-desc">Display glowing dot beneath currently open applications</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.showIndicators ? 'active' : ''}`}
            onClick={() => updateConfig({ showIndicators: !dock.showIndicators })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Appearance</span>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Liquid Glass</span>
            <span className="dokiii-row-desc">Adaptive translucent glass that subtly refracts the desktop wallpaper</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.liquidGlassEnabled ? 'active' : ''}`}
            onClick={() => updateConfig({ liquidGlassEnabled: !dock.liquidGlassEnabled })}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Music Ambient</span>
            <span className="dokiii-row-desc">Soft, drifting gradients around the Dock, tinted by the current album artwork</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.musicAmbient?.enabled ? 'active' : ''}`}
            onClick={() => {
              const musicAmbient = dock.musicAmbient || { enabled: false, intensity: 'medium' as const };
              updateConfig({ musicAmbient: { ...musicAmbient, enabled: !musicAmbient.enabled } });
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        {dock.musicAmbient?.enabled && (
          <div className="dokiii-row">
            <div className="dokiii-row-label">
              <span className="dokiii-row-name">Ambient Intensity</span>
              <span className="dokiii-row-desc">How strong the glow and drift feel</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(['low', 'medium', 'high'] as const).map((level) => (
                <button
                  key={level}
                  className={`dokiii-btn ${(dock.musicAmbient?.intensity || 'medium') === level ? 'primary' : 'secondary'}`}
                  onClick={() => {
                    const musicAmbient = dock.musicAmbient || { enabled: true, intensity: 'medium' as const };
                    updateConfig({ musicAmbient: { ...musicAmbient, intensity: level } });
                  }}
                  style={{ fontSize: '11px', padding: '6px 12px', textTransform: 'capitalize' }}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Snowfall</span>
        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Snowfall</span>
            <span className="dokiii-row-desc">Christmas snow that settles on the Dock, widgets and open windows</span>
          </div>
          <div
            className={`dokiii-toggle ${dock.snow?.enabled !== false ? 'active' : ''}`}
            onClick={() => {
              const snow = { ...DEFAULT_SNOW_CONFIG, ...(dock.snow || {}) };
              updateConfig({ snow: { ...snow, enabled: !snow.enabled } });
            }}
          >
            <div className="dokiii-toggle-handle" />
          </div>
        </div>

        {dock.snow?.enabled !== false && (
          <>
            <div className="dokiii-row">
              <div className="dokiii-row-label">
                <span className="dokiii-row-name">Snow Amount</span>
                <span className="dokiii-row-desc">How many flakes fall at once</span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {(['low', 'medium', 'high'] as const).map((level) => (
                  <button
                    key={level}
                    className={`dokiii-btn ${(dock.snow?.intensity || 'medium') === level ? 'primary' : 'secondary'}`}
                    onClick={() => {
                      const snow = { ...DEFAULT_SNOW_CONFIG, ...(dock.snow || {}) };
                      updateConfig({ snow: { ...snow, intensity: level } });
                    }}
                    style={{ fontSize: '11px', padding: '6px 12px', textTransform: 'capitalize' }}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div className="dokiii-row">
              <div className="dokiii-row-label">
                <span className="dokiii-row-name">Snowballs</span>
                <span className="dokiii-row-desc">Move your cursor through a snow pile to roll a snowball that grows as it rolls. Stack three to build a snowman</span>
              </div>
              <div
                className={`dokiii-toggle ${dock.snow?.snowballs !== false ? 'active' : ''}`}
                onClick={() => {
                  const snow = { ...DEFAULT_SNOW_CONFIG, ...(dock.snow || {}) };
                  updateConfig({ snow: { ...snow, snowballs: !snow.snowballs } });
                }}
              >
                <div className="dokiii-toggle-handle" />
              </div>
            </div>

            <div className="dokiii-row">
              <div className="dokiii-row-label">
                <span className="dokiii-row-name">Snow on Windows</span>
                <span className="dokiii-row-desc">Let snow settle on the top edge of windows sitting on the desktop</span>
              </div>
              <div
                className={`dokiii-toggle ${dock.snow?.onWindows !== false ? 'active' : ''}`}
                onClick={() => {
                  const snow = { ...DEFAULT_SNOW_CONFIG, ...(dock.snow || {}) };
                  updateConfig({ snow: { ...snow, onWindows: !snow.onWindows } });
                }}
              >
                <div className="dokiii-toggle-handle" />
              </div>
            </div>

            <div className="dokiii-row">
              <div className="dokiii-row-label">
                <span className="dokiii-row-name">Snow in Front of Windows</span>
                <span className="dokiii-row-desc">Off keeps snow behind your windows. On lets it fall over them and lifts DOKIII above other windows</span>
              </div>
              <div
                className={`dokiii-toggle ${dock.snow?.inFront ? 'active' : ''}`}
                onClick={() => {
                  const snow = { ...DEFAULT_SNOW_CONFIG, ...(dock.snow || {}) };
                  updateConfig({ snow: { ...snow, inFront: !snow.inFront } });
                }}
              >
                <div className="dokiii-toggle-handle" />
              </div>
            </div>

            <div className="dokiii-row">
              <div className="dokiii-row-label">
                <span className="dokiii-row-name">Clear Snow</span>
                <span className="dokiii-row-desc">Sweep away all the snow and snowballs with a soft wipe</span>
              </div>
              <button className="dokiii-btn secondary" onClick={() => void window.electronAPI?.clearSnow?.()}>
                Clear
              </button>
            </div>
          </>
        )}
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Updates</span>
        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Installed Version</span>
            <span className="dokiii-row-desc">DOKIII {__APP_VERSION__}</span>
          </div>
        </div>
        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Automatic Updates</span>
            <span className="dokiii-row-desc">{updateStatusLabel}</span>
          </div>
          {updateAction && (
            <button
              className={`dokiii-btn ${updateAction.variant}`}
              disabled={updateAction.disabled}
              onClick={updateAction.onClick}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              {updateAction.icon && <IconRefresh size={12} />}
              {updateAction.label}
            </button>
          )}
        </div>
        {updater.status === 'downloading' && (
          <div
            style={{
              width: '100%',
              height: '4px',
              borderRadius: '2px',
              background: 'rgba(255,255,255,0.1)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${updater.percent}%`,
                height: '100%',
                background: '#0a84ff',
                borderRadius: '2px',
                transition: 'width 220ms ease',
              }}
            />
          </div>
        )}
      </div>

      <div className="dokiii-card">
        <span className="dokiii-card-title">Maintenance & Uninstall</span>
        <div className="dokiii-row">
          <div className="dokiii-row-label">
            <span className="dokiii-row-name">Uninstall DOKIII</span>
            <span className="dokiii-row-desc">Launch the easy uninstaller wizard to remove shortcuts and files</span>
          </div>
          <button
            className="dokiii-btn danger"
            onClick={() => {
              try {
                window.electronAPI?.showUninstall();
              } catch (_) {}
            }}
          >
            Uninstall...
          </button>
        </div>
      </div>
    </div>
  );

  const renderAboutTab = () => (
    <div className="dokiii-content-body" style={{ alignItems: 'center', textAlign: 'center' }}>
      <div style={{ margin: '20px 0 10px 0' }}>
        <div
          style={{
            width: '80px',
            height: '80px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, #2b2b30 0%, #5c5c64 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
            margin: '0 auto',
            overflow: 'hidden',
          }}
        >
          <img src={appIcon} alt="DOKIII" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      </div>
      <span style={{ fontSize: '24px', fontWeight: 700 }}>DOKIII</span>
      <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)' }}>Version {__APP_VERSION__}</span>
      <p style={{ maxWidth: '420px', fontSize: '13px', color: 'rgba(255,255,255,0.7)', lineHeight: 1.6, marginTop: '8px' }}>
        A refined macOS-style Desktop Dock and interactive Desktop Widgets system designed exclusively for Windows.
      </p>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', marginTop: '4px', display: 'block' }}>
        Developer: buzzyfluxon
      </span>

      <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
        <button
          className="dokiii-btn secondary"
          onClick={() => {
            try {
              window.electronAPI?.openUrl('https://github.com/buzzyfluxon/dokiii-rust');
            } catch (_) {}
          }}
        >
          GitHub
        </button>
        <button
          className="dokiii-btn secondary"
          disabled={updateAction?.disabled}
          onClick={() => checkForUpdates()}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <IconRefresh size={12} />
          Check for Updates
        </button>
        <button
          className="dokiii-btn danger"
          onClick={() => {
            try {
              window.electronAPI?.showUninstall();
            } catch (_) {}
          }}
        >
          Uninstall DOKIII
        </button>
      </div>
      {updater.status !== 'idle' && (
        <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.45)', marginTop: '10px', display: 'block' }}>
          {updateStatusLabel}
        </span>
      )}
    </div>
  );

  const renderActiveTabContent = () => {
    switch (activeAppTab) {
      case 'home':
        return renderHomeTab();
      case 'library':
        return renderLibraryTab();
      case 'profiles':
        return renderProfilesTab();
      case 'desktop':
        return renderDesktopTab();
      case 'dock':
        return renderDockTab();
      case 'halo':
        return renderHaloTab();
      case 'performance':
        return <PerformanceTab />;
      case 'settings':
        return renderSettingsTab();
      case 'about':
        return renderAboutTab();
      default:
        return renderHomeTab();
    }
  };

  const navItems: { id: DokiiiAppTab; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'library', label: 'Widget Library' },
    { id: 'profiles', label: 'Widget Profiles' },
    { id: 'desktop', label: 'Desktop Widgets' },
    { id: 'dock', label: 'Dock' },
    { id: 'halo', label: 'Halo' },
    { id: 'performance', label: 'Performance' },
    { id: 'settings', label: 'Settings' },
    { id: 'about', label: 'About' },
  ];
  const visibleNav = navItems.filter((item) => item.label.toLowerCase().includes(navQuery.trim().toLowerCase()));

  return (
    <div
      className={`dokiii-app-backdrop${standalone ? ' dokiii-app-standalone' : ''}${closing ? ' is-closing' : ''}`}
      onClick={standalone ? undefined : closeDokiiiApp}
    >
      <div
        className={`dokiii-window${isMaximized ? ' is-maximized' : ''}${isLiquidGlass ? ' liquid-glass-active' : ''}`}
        onClick={(e) => e.stopPropagation()}
        style={
          isLiquidGlass && modalSample
            ? {
                background: modalSample.bgRgba,
                borderColor: modalSample.borderColor,
                boxShadow: modalSample.boxShadow,
              }
            : undefined
        }
      >
        <div className="dokiii-sidebar" onMouseDown={handleDrag}>
          <label className="dokiii-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              value={navQuery}
              onChange={(e) => setNavQuery(e.target.value)}
              placeholder="Search"
              spellCheck={false}
            />
          </label>

          <div className="dokiii-nav-list">
            {visibleNav.length === 0 && <div className="dokiii-nav-empty">No results</div>}
            {visibleNav.map((item, index) => (
              <button
                key={item.id}
                style={{ ['--i' as string]: index }}
                className={`dokiii-nav-item ${activeAppTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveAppTab(item.id)}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="dokiii-main-content">
          <div className="dokiii-content-header" onMouseDown={handleDrag}>
            <div>
              <span className="dokiii-content-title">
                {navItems.find((i) => i.id === activeAppTab)?.label}
              </span>
              <span className="dokiii-content-subtitle" style={{ display: 'block' }}>
                {activeAppTab === 'home' && 'Main Overview & Control Center'}
                {activeAppTab === 'library' && 'Browse and add widgets to Dock or Desktop'}
                {activeAppTab === 'profiles' && 'Custom workspaces for study, coding, and focus'}
                {activeAppTab === 'desktop' && 'Desktop widget positioning and sizing'}
                {activeAppTab === 'dock' && 'Customize dock magnification, style, and behavior'}
                {activeAppTab === 'halo' && 'Configure the DOKIII Halo top-center dynamic desktop overlay'}
                {activeAppTab === 'performance' && 'Presets and fine control over effects, animation and background work'}
                {activeAppTab === 'settings' && 'System options'}
                {activeAppTab === 'about' && 'DOKIII Information and Build Details'}
              </span>
            </div>
            <div className="dokiii-header-actions">
              <button className="dokiii-action-btn" onClick={handleMinimize} title="Minimize">
                <IconMinus size={13} />
              </button>
              <button
                className="dokiii-action-btn"
                onClick={handleMaximize}
                title={isMaximized ? 'Restore' : 'Maximize'}
              >
                {isMaximized ? <IconRestore size={12} /> : <IconMaximize size={12} />}
              </button>
              <button className="dokiii-action-btn close" onClick={handleClose} title="Close">
                <IconClose size={13} />
              </button>
            </div>
          </div>

          <React.Fragment key={activeAppTab}>{renderActiveTabContent()}</React.Fragment>
        </div>
      </div>
    </div>
  );
};
