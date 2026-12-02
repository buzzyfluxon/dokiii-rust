import { create } from 'zustand';
import { isControlCenterWindow } from '../platform/windowKind';
import {
  DockConfig,
  DEFAULT_DOCK_CONFIG,
  DockAppItem,
  DesktopWidgetItem,
  DesktopWidgetType,
  DesktopWidgetSize,
  WidgetProfile,
  DEFAULT_PROFILES,
  DEFAULT_DESKTOP_WIDGETS,
  DESKTOP_WIDGET_DEFAULT_DIMS,
  REMOVED_WIDGET_TYPES,
  REMOVED_PROFILE_ID,
} from '../../shared/constants';
import { useWidgetStore } from './widgetStore';
import { findFreeSpot, fitWidgetResize, getDockReservedRect } from '../utils/widgetPlacement';

export type DokiiiAppTab =
  | 'home'
  | 'library'
  | 'profiles'
  | 'desktop'
  | 'dock'
  | 'halo'
  | 'performance'
  | 'settings'
  | 'about';

interface ConfigState {
  dock: DockConfig;
  profiles: WidgetProfile[];
  activeProfileId: string;
  isWidgetLibraryOpen: boolean;
  isSettingsOpen: boolean;
  isDokiiiAppOpen: boolean;
  activeAppTab: DokiiiAppTab;
  notice: string | null;
  dockHidden: boolean;
  taskbarFullscreen: boolean;
  taskbarDesktopVisible: boolean;
  haloFullscreen: boolean;
  setTaskbarState: (fullscreen: boolean, desktopVisible: boolean) => void;
  setDesktopVisible: (desktopVisible: boolean) => void;
  initialized: boolean;
  launchOnStartup: boolean;
  setLaunchOnStartup: (enabled: boolean) => void;
  updateConfig: (partial: Partial<DockConfig>) => void;
  toggleWidgetLibrary: () => void;
  toggleSettings: () => void;
  openDokiiiApp: (tab?: DokiiiAppTab) => void;
  closeDokiiiApp: () => void;
  reload: () => Promise<void>;
  toggleDokiiiApp: (tab?: DokiiiAppTab) => void;
  setActiveAppTab: (tab: DokiiiAppTab) => void;
  closeOverlays: () => void;
  showNotice: (message: string) => void;
  toggleDockHidden: () => void;
  addPinnedApp: (app: DockAppItem) => void;
  removePinnedApp: (id: string) => void;
  reorderPinnedApps: (apps: DockAppItem[]) => void;
  addDesktopWidget: (type: DesktopWidgetType, size?: DesktopWidgetSize) => boolean;
  removeDesktopWidget: (id: string) => void;
  resetDesktopWidgetPosition: (id: string) => boolean;
  updateDesktopWidgetPos: (id: string, x: number, y: number) => void;
  setDesktopWidgetSize: (id: string, size: DesktopWidgetSize) => boolean;
  updateDesktopWidgetData: (id: string, data: Partial<DesktopWidgetItem>) => void;
  resetDesktopWidgetPositions: () => void;
  toggleDesktopWidgetsVisible: () => void;
  switchProfile: (profileId: string) => void;
  createProfile: (name: string) => void;
  renameProfile: (id: string, name: string) => void;
  duplicateProfile: (id: string) => void;
  deleteProfile: (id: string) => void;
  init: () => Promise<void>;
}

let noticeTimer: ReturnType<typeof setTimeout> | null = null;

let cachedDesktop: { width: number; height: number } | null = null;

const desktopSize = (): { width: number; height: number } => {
  if (!isControlCenterWindow()) {
    return { width: window.innerWidth || 1920, height: window.innerHeight || 1080 };
  }
  if (cachedDesktop) return cachedDesktop;
  const s = window.screen;
  return { width: s?.availWidth || 1920, height: s?.availHeight || 1040 };
};

const loadDesktopSize = () => {
  if (!isControlCenterWindow()) return;
  try {
    window.electronAPI
      .getDesktopSize()
      .then((size) => {
        if (size && size.width > 0 && size.height > 0) cachedDesktop = size;
      })
      .catch(() => {});
  } catch (_) {}
};

export const useConfigStore = create<ConfigState>((set, get) => ({
  dock: { ...DEFAULT_DOCK_CONFIG },
  profiles: [...DEFAULT_PROFILES],
  activeProfileId: 'default',
  isWidgetLibraryOpen: false,
  isSettingsOpen: false,
  isDokiiiAppOpen: false,
  activeAppTab: 'home',
  notice: null,
  dockHidden: false,
  taskbarFullscreen: false,
  taskbarDesktopVisible: true,
  haloFullscreen: false,
  setTaskbarState: (fullscreen, desktopVisible) =>
    set({ taskbarFullscreen: fullscreen, taskbarDesktopVisible: desktopVisible }),
  setDesktopVisible: (desktopVisible) => set({ taskbarDesktopVisible: desktopVisible }),
  initialized: false,
  launchOnStartup: false,
  setLaunchOnStartup: (enabled) => {
    set({ launchOnStartup: enabled });
    try {
      window.electronAPI.setLaunchOnStartup(enabled).then((confirmed) => {
        set({ launchOnStartup: confirmed });
      });
    } catch (_) {}
  },
  updateConfig: (partial) => {
    const newDock = { ...get().dock, ...partial };
    set({ dock: newDock });
    const currentProfileId = get().activeProfileId;
    const currentProfiles = get().profiles;
    const updatedProfiles = currentProfiles.map((p) => {
      if (p.id === currentProfileId) {
        return {
          ...p,
          pinnedApps: newDock.pinnedApps,
          desktopWidgets: newDock.desktopWidgets,
        };
      }
      return p;
    });
    set({ profiles: updatedProfiles });
    try {
      window.electronAPI.saveConfig({ dock: newDock, profiles: updatedProfiles });
    } catch (_) {}
  },
  toggleWidgetLibrary: () =>
    set((s) => ({ isWidgetLibraryOpen: !s.isWidgetLibraryOpen, isSettingsOpen: false })),
  toggleSettings: () =>
    set((s) => ({ isSettingsOpen: !s.isSettingsOpen, isWidgetLibraryOpen: false })),
  openDokiiiApp: (tab = 'home') => {
    if (!isControlCenterWindow()) {
      set({ isWidgetLibraryOpen: false, isSettingsOpen: false });
      try {
        window.electronAPI.openControlCenter(tab).catch((err: unknown) => {
          console.error('Control Center failed to open', err);
        });
      } catch (err) {
        console.error('Control Center failed to open', err);
      }
      return;
    }
    set({ isDokiiiAppOpen: true, activeAppTab: tab });
  },
  closeDokiiiApp: () => {
    if (isControlCenterWindow()) {
      window.dispatchEvent(new Event('cc:request-close'));
      return;
    }
    set({ isDokiiiAppOpen: false });
    try {
      window.electronAPI.setModalOpen(false);
    } catch (_) {}
  },
  toggleDokiiiApp: (tab = 'home') => {
    get().openDokiiiApp(tab);
  },
  reload: async () => {
    try {
      const config = await window.electronAPI.getConfig();
      if (!config) return;
      const next: Partial<ConfigState> = {};
      if (config.dock) {
        next.dock = {
          ...DEFAULT_DOCK_CONFIG,
          ...config.dock,
          pinnedApps: config.dock.pinnedApps || DEFAULT_DOCK_CONFIG.pinnedApps,
          desktopWidgets: (config.dock.desktopWidgets || DEFAULT_DESKTOP_WIDGETS).filter(
            (w: { type: string }) => !REMOVED_WIDGET_TYPES.includes(w.type)
          ),
        };
      }
      if (config.profiles && config.profiles.length > 0) {
        next.profiles = config.profiles.map((p) => ({
          ...p,
          desktopWidgets: (p.desktopWidgets || []).filter((w) => !REMOVED_WIDGET_TYPES.includes(w.type)),
        }));
      }
      if (config.activeProfileId) next.activeProfileId = config.activeProfileId;
      set(next as ConfigState);
    } catch (_) {}
  },
  setActiveAppTab: (tab) => set({ activeAppTab: tab }),
  closeOverlays: () =>
    set({ isWidgetLibraryOpen: false, isSettingsOpen: false, isDokiiiAppOpen: false }),
  toggleDockHidden: () => set((s) => ({ dockHidden: !s.dockHidden })),
  showNotice: (message) => {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ notice: message });
    noticeTimer = setTimeout(() => {
      set({ notice: null });
      noticeTimer = null;
    }, 3500);
  },
  addPinnedApp: (newApp) => {
    const current = get().dock.pinnedApps || [];
    if (current.some((a) => a.id === newApp.id || (a.path === newApp.path && newApp.path !== ''))) {
      return;
    }
    const updated = [...current, newApp];
    get().updateConfig({ pinnedApps: updated });
  },
  removePinnedApp: (id) => {
    const current = get().dock.pinnedApps || [];
    const updated = current.filter((a) => a.id !== id);
    get().updateConfig({ pinnedApps: updated });
  },
  reorderPinnedApps: (apps) => {
    get().updateConfig({ pinnedApps: apps });
  },
  addDesktopWidget: (type, size = 'small') => {
    const { dock } = get();
    const current = dock.desktopWidgets || [];
    const { width: winW } = desktopSize();
    const { height: winH } = desktopSize();
    const reserved = dock.autoHide
      ? null
      : getDockReservedRect(dock.position || 'bottom', dock.size || 64, winW, winH);
    const customDims = DESKTOP_WIDGET_DEFAULT_DIMS[type];
    const spot = findFreeSpot(current, size, winW, winH, reserved, customDims);
    if (!spot) {
      get().showNotice("No space left on the desktop. This widget can't be added.");
      return false;
    }
    const newItem: DesktopWidgetItem = {
      id: `desk-${type}-${Date.now()}`,
      type,
      x: spot.x,
      y: spot.y,
      size,
      ...(customDims ? { width: customDims.width, height: customDims.height } : {}),
    };
    get().updateConfig({ desktopWidgets: [...current, newItem] });
    return true;
  },
  removeDesktopWidget: (id) => {
    const current = get().dock.desktopWidgets || [];
    const updated = current.filter((w) => w.id !== id);
    get().updateConfig({ desktopWidgets: updated });
    try {
      window.electronAPI?.trimMemory?.();
    } catch (_) {}
  },
  resetDesktopWidgetPosition: (id) => {
    const { dock } = get();
    const current = dock.desktopWidgets || [];
    const target = current.find((w) => w.id === id);
    if (!target) return false;
    const { width: winW } = desktopSize();
    const { height: winH } = desktopSize();
    const reserved = dock.autoHide
      ? null
      : getDockReservedRect(dock.position || 'bottom', dock.size || 64, winW, winH);
    const customDims = target.width && target.height ? { width: target.width, height: target.height } : undefined;
    const others = current.filter((w) => w.id !== id);
    const spot = findFreeSpot(others, target.size, winW, winH, reserved, customDims);
    if (!spot) {
      get().showNotice("No free space on the desktop. Move or remove a widget first.");
      return false;
    }
    get().updateConfig({
      desktopWidgets: current.map((w) => (w.id === id ? { ...w, x: spot.x, y: spot.y } : w)),
    });
    return true;
  },
  updateDesktopWidgetPos: (id, x, y) => {
    const current = get().dock.desktopWidgets || [];
    const updated = current.map((w) => (w.id === id ? { ...w, x, y } : w));
    get().updateConfig({ desktopWidgets: updated });
  },
  setDesktopWidgetSize: (id, size) => {
    const current = get().dock.desktopWidgets || [];
    const { width: winW } = desktopSize();
    const { height: winH } = desktopSize();
    const spot = fitWidgetResize(current, id, size, winW, winH);
    if (!spot) {
      get().showNotice("No space for this size. Move or remove a widget first.");
      return false;
    }
    const updated = current.map((w) =>
      w.id === id ? { ...w, size, x: spot.x, y: spot.y, width: undefined, height: undefined } : w
    );
    get().updateConfig({ desktopWidgets: updated });
    return true;
  },
  updateDesktopWidgetData: (id, data) => {
    const current = get().dock.desktopWidgets || [];
    const updated = current.map((w) => (w.id === id ? { ...w, ...data } : w));
    get().updateConfig({ desktopWidgets: updated });
  },
  resetDesktopWidgetPositions: () => {
    const current = get().dock.desktopWidgets || [];
    const reset = current.map((w, i) => ({
      ...w,
      x: i % 2 === 0 ? -340 : -180,
      y: 40 + Math.floor(i / 2) * 160,
    }));
    get().updateConfig({ desktopWidgets: reset });
  },
  toggleDesktopWidgetsVisible: () => {
    get().updateConfig({ desktopWidgetsVisible: !get().dock.desktopWidgetsVisible });
  },
  switchProfile: (profileId) => {
    const { profiles, dock } = get();
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;

    const currentProfileId = get().activeProfileId;
    const currentDockWidgets = useWidgetStore.getState().enabledWidgets;
    const updatedProfiles = profiles.map((p) => {
      if (p.id === currentProfileId) {
        return {
          ...p,
          dockWidgets: currentDockWidgets,
          pinnedApps: dock.pinnedApps || [],
          desktopWidgets: dock.desktopWidgets || [],
        };
      }
      return p;
    });

    const newDock: DockConfig = {
      ...dock,
      ...(target.dockConfig || {}),
      pinnedApps: target.pinnedApps,
      desktopWidgets: target.desktopWidgets,
      activeProfileId: profileId,
    };

    set({
      profiles: updatedProfiles,
      activeProfileId: profileId,
      dock: newDock,
    });

    useWidgetStore.getState().setEnabledWidgets(target.dockWidgets);

    try {
      window.electronAPI.saveConfig({
        dock: newDock,
        profiles: updatedProfiles,
        activeProfileId: profileId,
      });
    } catch (_) {}
  },
  createProfile: (name) => {
    const { profiles, dock } = get();
    const newProfile: WidgetProfile = {
      id: `profile-${Date.now()}`,
      name,
      dockWidgets: [...useWidgetStore.getState().enabledWidgets],
      pinnedApps: [...(dock.pinnedApps || [])],
      desktopWidgets: [...(dock.desktopWidgets || [])],
    };
    const updated = [...profiles, newProfile];
    set({ profiles: updated });
    try {
      window.electronAPI.saveConfig({ profiles: updated });
    } catch (_) {}
  },
  renameProfile: (id, name) => {
    const { profiles } = get();
    const updated = profiles.map((p) => (p.id === id ? { ...p, name } : p));
    set({ profiles: updated });
    try {
      window.electronAPI.saveConfig({ profiles: updated });
    } catch (_) {}
  },
  duplicateProfile: (id) => {
    const { profiles } = get();
    const source = profiles.find((p) => p.id === id);
    if (!source) return;
    const newProfile: WidgetProfile = {
      ...source,
      id: `profile-${Date.now()}`,
      name: `${source.name} Copy`,
    };
    const updated = [...profiles, newProfile];
    set({ profiles: updated });
    try {
      window.electronAPI.saveConfig({ profiles: updated });
    } catch (_) {}
  },
  deleteProfile: (id) => {
    const { profiles, activeProfileId } = get();
    if (profiles.length <= 1) return;
    const updated = profiles.filter((p) => p.id !== id);
    set({ profiles: updated });
    if (activeProfileId === id) {
      get().switchProfile(updated[0].id);
    } else {
      try {
        window.electronAPI.saveConfig({ profiles: updated });
      } catch (_) {}
    }
  },
  init: async () => {
    loadDesktopSize();
    try {
      window.electronAPI
        .getLaunchOnStartup()
        .then((enabled) => set({ launchOnStartup: Boolean(enabled) }))
        .catch(() => {});
    } catch (_) {}
    try {
      const config = await window.electronAPI.getConfig();
      const savedProfiles =
        config?.profiles && config.profiles.length > 0 ? config.profiles : DEFAULT_PROFILES;
      const withoutIpad = savedProfiles.filter((p) => p.id !== REMOVED_PROFILE_ID);
      const baseProfiles = withoutIpad.length > 0 ? withoutIpad : DEFAULT_PROFILES;
      const loadedProfiles = baseProfiles.map((p) => ({
        ...p,
        desktopWidgets: (p.desktopWidgets || []).filter((w) => !REMOVED_WIDGET_TYPES.includes(w.type)),
      }));
      if (withoutIpad.length !== savedProfiles.length) {
        try {
          window.electronAPI.saveConfig({ profiles: loadedProfiles } as any);
        } catch (_) {}
      }
      const requestedActiveId =
        config?.activeProfileId || (config?.dock as any)?.activeProfileId || 'default';
      const loadedActiveId = loadedProfiles.some((p) => p.id === requestedActiveId)
        ? requestedActiveId
        : loadedProfiles[0].id;
      const fallbackProfile =
        requestedActiveId === REMOVED_PROFILE_ID
          ? loadedProfiles.find((p) => p.id === loadedActiveId)
          : undefined;
      if (config?.dock) {
        const dockConfig = {
          ...DEFAULT_DOCK_CONFIG,
          ...config.dock,
          pinnedApps: config.dock.pinnedApps || DEFAULT_DOCK_CONFIG.pinnedApps,
          desktopWidgets: (config.dock.desktopWidgets || DEFAULT_DESKTOP_WIDGETS).filter(
            (w: { type: string }) => !REMOVED_WIDGET_TYPES.includes(w.type)
          ),
        };
        if (fallbackProfile) {
          dockConfig.pinnedApps = fallbackProfile.pinnedApps;
          dockConfig.desktopWidgets = fallbackProfile.desktopWidgets;
        }
        set({
          dock: dockConfig,
          profiles: loadedProfiles,
          activeProfileId: loadedActiveId,
          initialized: true,
        });
        if (fallbackProfile) {
          useWidgetStore.getState().setEnabledWidgets(fallbackProfile.dockWidgets);
          try {
            window.electronAPI.saveConfig({
              dock: dockConfig,
              profiles: loadedProfiles,
              activeProfileId: loadedActiveId,
            });
          } catch (_) {}
        }
      } else {
        set({
          profiles: loadedProfiles,
          activeProfileId: loadedActiveId,
          initialized: true,
        });
      }
    } catch (_) {
      set({
        profiles: [...DEFAULT_PROFILES],
        activeProfileId: 'default',
        initialized: true,
      });
    }
  },
}));
