import type { StorageInfo, AppInfo, RecentItem, FileSearchResult, MediaInfo, NoteData, ScreenshotFile, DownloadFile } from './widget';
import type { DockConfig, WidgetId, WidgetProfile } from '../../shared/constants';

export interface ElectronAPI {
  getStorageInfo(): Promise<StorageInfo[]>;
  getRecycleBinCount(): Promise<number>;
  emptyRecycleBin(): Promise<void>;
  openRecycleBin(): Promise<void>;
  getInstalledApps(): Promise<AppInfo[]>;
  getSystemMetrics(): Promise<{ cpu: number; ram: number; ssd: number }>;
  getBatteryStatus(): Promise<{ percent: number; isCharging: boolean; hasBattery: boolean }>;
  getAudioVolume(): Promise<{ volume: number; isMuted: boolean }>;
  setAudioVolume(volume: number): Promise<{ volume: number; isMuted: boolean }>;
  toggleAudioMute(): Promise<boolean>;
  getFocusControls(): Promise<{ focus: boolean | null; airplane: boolean | null }>;
  setFocusMode(on: boolean): Promise<boolean | null>;
  setAirplaneMode(on: boolean): Promise<boolean | null>;
  getQuickControls(withBrightness?: boolean): Promise<{ brightness: number; wifi: boolean | null; bluetooth: boolean | null }>;
  setBrightness(value: number): Promise<number>;
  setRadio(kind: 'wifi' | 'bluetooth', on: boolean): Promise<boolean | null>;
  selectAppFile(): Promise<{ name: string; path: string; icon?: string } | null>;
  getAppIcon(filePath: string): Promise<string | null>;
  selectImageFile(): Promise<string | null>;
  savePhoto(data: string, ext: string): Promise<string | null>;
  cacheImage(url: string): Promise<string | null>;
  fetchFavicon(url: string): Promise<string | null>;
  pickIconImage(): Promise<string | null>;
  getRecentItems(): Promise<RecentItem[]>;
  getDownloads(): Promise<DownloadFile[]>;
  getRecentScreenshots(): Promise<ScreenshotFile[]>;
  searchFiles(query: string): Promise<FileSearchResult[]>;
  searchApps(query: string): Promise<AppInfo[]>;
  setDesktopDockMode(enabled: boolean): Promise<void>;
  onDesktopState(callback: (state: { desktopVisible: boolean }) => void): () => void;
  setWidgetsHit(rects: number[][], all: boolean): Promise<void>;
  setWidgetsFocusable(on: boolean): Promise<void>;
  setClipboardHistory(enabled: boolean): Promise<void>;
  getClipboardHistory(): Promise<{ id: number; preview: string; length: number; ts: number }[]>;
  copyClipboardItem(id: number): Promise<boolean>;
  clearClipboardHistory(): Promise<void>;
  onClipboardChanged(callback: (items: { id: number; preview: string; length: number; ts: number }[]) => void): () => void;
  launchApp(appPath: string): Promise<void>;
  openPath(filePath: string): Promise<void>;
  openUrl(url: string): Promise<void>;
  runCommand(command: string): Promise<string>;
  getMediaInfo(knownArt?: number): Promise<MediaInfo | null>;
  onMediaChanged(callback: (info: MediaInfo | null) => void): () => void;
  mediaControl(action: 'play-pause' | 'next' | 'previous'): Promise<void>;
  mediaSeek(seconds: number): Promise<void>;
  captureScreenshot(mode: 'full' | 'region' | 'window'): Promise<string | null>;
  getConfig(): Promise<{
    dock: DockConfig;
    enabledWidgets: WidgetId[];
    widgetOrder: WidgetId[];
    notes: NoteData[];
    profiles?: WidgetProfile[];
    activeProfileId?: string;
  }>;
  saveConfig(
    config: Partial<{
      dock: DockConfig;
      enabledWidgets: WidgetId[];
      widgetOrder: WidgetId[];
      notes: NoteData[];
      profiles: WidgetProfile[];
      activeProfileId: string;
    }>
  ): Promise<void>;
  setAutoHide(value: boolean): Promise<void>;
  setReplaceTaskbar(enabled: boolean): Promise<void>;
  onTaskbarState(callback: (state: { enabled: boolean; fullscreen: boolean; desktopVisible: boolean }) => void): () => void;
  getDesktopSize(): Promise<{ width: number; height: number } | null>;
  trimMemory(): Promise<void>;
  getDisplays(): Promise<{ index: number; id: number; isPrimary: boolean; width: number; height: number }[]>;
  showWidgetLibrary(): Promise<void>;
  showSettings(): Promise<void>;
  setModalOpen(isOpen: boolean): Promise<void>;
  setPopoverOpen(isOpen: boolean): Promise<void>;
  setIgnoreMouseEvents(ignore: boolean, forward?: boolean): Promise<void>;
  hideWindow(): Promise<void>;
  quitApp(): Promise<void>;
  getLaunchOnStartup(): Promise<boolean>;
  setLaunchOnStartup(enabled: boolean): Promise<boolean>;
  onDockConfigChanged(callback: (config: DockConfig) => void): () => void;
  onShowWidgetLibrary(callback: () => void): () => void;
  onShowSettings(callback: () => void): () => void;
  onShowApp(callback: () => void): () => void;
  onCloseApp(callback: () => void): () => void;
  onToggleDock(callback: () => void): () => void;
  setSearchHotkey(enabled: boolean): Promise<void>;
  onSearchToggle(callback: () => void): () => void;
  showUninstall(): Promise<void>;
  getScreenshotsDir(): Promise<string>;
  getWallpaperColors(): Promise<WallpaperPalette>;
  onWallpaperColorsUpdated(callback: (palette: WallpaperPalette) => void): () => void;
  setSnowActive(active: boolean): Promise<void>;
  setSnowFront(front: boolean): Promise<void>;
  setHaloLayer(enabled: boolean, over: boolean, fullscreen: boolean): Promise<void>;
  onHaloState(callback: (state: { fullscreen: boolean }) => void): () => void;
  onDockEdge(callback: (side: string) => void): () => void;
  clearSnow(): Promise<void>;
  onSnowClear(callback: () => void): () => void;
  openControlCenter(tab?: string): Promise<void>;
  controlCenterReady(): Promise<{ tab: string; open: boolean }>;
  showControlCenter(): Promise<void>;
  closeControlCenter(): Promise<void>;
  minimizeControlCenter(): Promise<void>;
  toggleMaximizeControlCenter(): Promise<void>;
  dragControlCenter(): Promise<void>;
  onControlCenterOpen(callback: (tab: string) => void): () => void;
  onConfigSynced(callback: () => void): () => void;
  onAudioChanged(callback: (state: { volume: number; isMuted: boolean }) => void): () => void;
  onSnowDesktopState(callback: (state: SnowDesktopState) => void): () => void;
  appReady?(): void;
  checkForUpdates(manual?: boolean): Promise<void>;
  startUpdateDownload(): Promise<void>;
  installUpdate(): Promise<void>;
  dismissUpdate(version: string): Promise<void>;
  getUpdaterStatus(): Promise<UpdaterStatus>;
  onUpdaterStatus(callback: (status: UpdaterStatus) => void): () => void;
}

export type UpdaterStatus =
  | { status: 'idle' }
  | { status: 'checking'; isManual: boolean }
  | { status: 'available'; version: string; isManual: boolean }
  | { status: 'not-available'; isManual: boolean }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'downloaded'; version: string }
  | { status: 'error'; message: string; phase: 'check' | 'download'; isManual: boolean };

export interface SnowWindowEdge {
  id: string;
  x: number;
  y: number;
  w: number;
  spans: [number, number][];
}

export interface SnowDesktopState {
  visible: boolean;
  windows: SnowWindowEdge[];
}

export interface RegionSample {
  r: number;
  g: number;
  b: number;
  luminance: number;
  isLight: boolean;
  tintR: number;
  tintG: number;
  tintB: number;
  alpha: number;
  bgRgba: string;
  borderColor: string;
  boxShadow: string;
  highlightColor: string;
}

export interface WallpaperPalette {
  dominant: RegionSample;
  dockBottom: RegionSample;
  dockLeft: RegionSample;
  dockRight: RegionSample;
  halo: RegionSample;
  desktopWidgets: RegionSample;
  modal: RegionSample;
  timestamp: number;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
