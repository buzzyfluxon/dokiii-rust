import React, { useEffect, createContext, useContext, useState, useCallback } from 'react';
import { useWidgetStore } from './store/widgetStore';
import { useConfigStore } from './store/configStore';
import { useLiquidGlassStore } from './store/liquidGlassStore';
import { useUpdaterStore } from './store/updaterStore';
import Dock from './components/Dock';
import WidgetLibrary from './components/WidgetLibrary';
import Settings from './components/Settings';
import { DokiiiApp } from './components/DokiiiApp';
import Halo from './components/halo/Halo';
import SpotlightSearch, { SPOTLIGHT_ID } from './components/SpotlightSearch';
import MusicAmbient from './components/ambient/MusicAmbient';
import SnowLayer from './components/snow/SnowLayer';
import WidgetSnowAnchors from './components/snow/WidgetSnowAnchors';
import UpdateNotification from './components/updater/UpdateNotification';
import { useApplyPerformance } from './hooks/usePerformance';
import Notice from './components/Notice';
import './styles/global.css';
import './styles/dock.css';
import './styles/widgets.css';
import './styles/widget-library.css';

interface PopoverContextType {
  activePopover: string | null;
  openPopover: (id: string) => void;
  closePopover: () => void;
}

const PopoverContext = createContext<PopoverContextType>({
  activePopover: null,
  openPopover: () => {},
  closePopover: () => {},
});

export const usePopover = () => useContext(PopoverContext);

const App: React.FC = () => {
  useApplyPerformance();
  const initWidget = useWidgetStore((s) => s.init);
  const initConfig = useConfigStore((s) => s.init);
  const initLiquidGlass = useLiquidGlassStore((s) => s.init);
  const updateConfig = useConfigStore((s) => s.updateConfig);
  const isWidgetLibraryOpen = useConfigStore((s) => s.isWidgetLibraryOpen);
  const isSettingsOpen = useConfigStore((s) => s.isSettingsOpen);
  const isDokiiiAppOpen = useConfigStore((s) => s.isDokiiiAppOpen);
  const toggleWidgetLibrary = useConfigStore((s) => s.toggleWidgetLibrary);
  const toggleSettings = useConfigStore((s) => s.toggleSettings);
  const openDokiiiApp = useConfigStore((s) => s.openDokiiiApp);
  const closeDokiiiApp = useConfigStore((s) => s.closeDokiiiApp);
  const closeOverlays = useConfigStore((s) => s.closeOverlays);
  const toggleDockHidden = useConfigStore((s) => s.toggleDockHidden);
  const haloEnabled = useConfigStore((s) => Boolean(s.dock.halo?.enabled));
  const haloOver = useConfigStore((s) => Boolean(s.dock.halo?.enabled && s.dock.halo?.overWindows));
  const haloFullscreenOk = useConfigStore((s) => Boolean(s.dock.halo?.showInFullscreen));
  const haloFullscreenTop = useConfigStore(
    (s) => Boolean(s.haloFullscreen && s.dock.halo?.enabled && s.dock.halo?.overWindows && s.dock.halo?.showInFullscreen)
  );
  const hideOverlays = useConfigStore(
    (s) =>
      (Boolean(s.dock.replaceTaskbar) && !s.taskbarDesktopVisible) ||
      Boolean(s.haloFullscreen && s.dock.halo?.enabled && s.dock.halo?.overWindows && s.dock.halo?.showInFullscreen)
  );
  const setUpdaterStatus = useUpdaterStore((s) => s.setUpdaterStatus);
  const hydrateUpdater = useUpdaterStore((s) => s.hydrate);

  const searchHotkey = useConfigStore((s) => s.dock.searchHotkey !== false);

  useEffect(() => {
    void window.electronAPI?.setHaloLayer?.(haloEnabled, haloOver, haloFullscreenOk);
  }, [haloEnabled, haloOver, haloFullscreenOk]);

  const [activePopover, setActivePopover] = useState<string | null>(null);
  const activePopoverRef = React.useRef<string | null>(null);
  activePopoverRef.current = activePopover;

  const openPopover = useCallback((id: string) => {
    setActivePopover(id);
    activePopoverRef.current = id;
    window.electronAPI?.setPopoverOpen(true);
  }, []);

  const closePopover = useCallback(() => {
    setActivePopover(null);
    activePopoverRef.current = null;
    window.electronAPI?.setPopoverOpen(false);
  }, []);

  useEffect(() => {
    initWidget();
    initConfig();
    initLiquidGlass();
  }, [initWidget, initConfig, initLiquidGlass]);

  useEffect(() => {
    window.electronAPI?.setSearchHotkey?.(searchHotkey);
  }, [searchHotkey]);

  useEffect(() => {
    const off = window.electronAPI?.onSearchToggle?.(() => {
      if (activePopoverRef.current === SPOTLIGHT_ID) closePopover();
      else openPopover(SPOTLIGHT_ID);
    });
    return () => off?.();
  }, [openPopover, closePopover]);

  useEffect(() => {
    const isModal = isWidgetLibraryOpen || isSettingsOpen || isDokiiiAppOpen;
    window.electronAPI?.setModalOpen(isModal);
  }, [isWidgetLibraryOpen, isSettingsOpen, isDokiiiAppOpen]);

  useEffect(() => {
    const removeShowLibrary = window.electronAPI?.onShowWidgetLibrary(() => {
      toggleWidgetLibrary();
    });
    const removeShowSettings = window.electronAPI?.onShowSettings(() => {
      toggleSettings();
    });
    const removeShowApp = window.electronAPI?.onShowApp?.(() => {
      openDokiiiApp('home');
    });
    const removeCloseApp = window.electronAPI?.onCloseApp?.(() => {
      closeDokiiiApp();
    });
    const removeConfigChanged = window.electronAPI?.onDockConfigChanged((cfg) => {
      updateConfig(cfg);
    });
    const removeConfigSynced = window.electronAPI?.onConfigSynced?.(() => {
      void useConfigStore.getState().reload();
      void useWidgetStore.getState().init();
    });
    const removeToggleDock = window.electronAPI?.onToggleDock?.(() => {
      const willHide = !useConfigStore.getState().dockHidden;
      toggleDockHidden();
      if (willHide) {
        closePopover();
        window.electronAPI?.setIgnoreMouseEvents(true, true);
      }
    });

    const removeTaskbarState = window.electronAPI?.onTaskbarState?.((state) => {
      useConfigStore.getState().setTaskbarState(state.fullscreen, state.desktopVisible);
    });

    const removeDesktopState = window.electronAPI?.onDesktopState?.((state) => {
      useConfigStore.getState().setDesktopVisible(state.desktopVisible);
    });

    const removeHaloState = window.electronAPI?.onHaloState?.((state) => {
      useConfigStore.setState({ haloFullscreen: state.fullscreen });
    });

    hydrateUpdater();
    const removeUpdaterStatus = window.electronAPI?.onUpdaterStatus?.((status) => {
      setUpdaterStatus(status);
    });

    window.electronAPI?.appReady?.();

    return () => {
      removeShowLibrary?.();
      removeShowSettings?.();
      removeShowApp?.();
      removeCloseApp?.();
      removeConfigChanged?.();
      removeConfigSynced?.();
      removeToggleDock?.();
      removeTaskbarState?.();
      removeHaloState?.();
      removeDesktopState?.();
      removeUpdaterStatus?.();
    };
  }, [toggleWidgetLibrary, toggleSettings, openDokiiiApp, closeDokiiiApp, updateConfig, toggleDockHidden, closePopover, hydrateUpdater, setUpdaterStatus]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlays();
        closePopover();
      }
    };
    const handleDragStart = (e: DragEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'IMG') {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('dragstart', handleDragStart);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('dragstart', handleDragStart);
    };
  }, [closeOverlays, closePopover]);

  const handleContainerClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      closePopover();
    }
  };

  return (
    <PopoverContext.Provider value={{ activePopover, openPopover, closePopover }}>
      <div 
        style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}
        onClick={handleContainerClick}
      >
        {!isDokiiiAppOpen && (haloOver || !hideOverlays) && <Halo />}
        {!isDokiiiAppOpen && <WidgetSnowAnchors />}
        {!isDokiiiAppOpen && !hideOverlays && <MusicAmbient />}
        {!isDokiiiAppOpen && <Dock />}
        {!isDokiiiAppOpen && !haloFullscreenTop && <SnowLayer />}
        {!isDokiiiAppOpen && <SpotlightSearch />}
        {isWidgetLibraryOpen && <WidgetLibrary />}
        {isSettingsOpen && <Settings />}
        {isDokiiiAppOpen && <DokiiiApp />}
        <UpdateNotification />
        <Notice />
      </div>
    </PopoverContext.Provider>
  );
};

export default App;
