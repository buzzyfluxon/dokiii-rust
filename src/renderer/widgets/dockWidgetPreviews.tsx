import React from 'react';
import { WIDGET_IDS } from '../../shared/constants';

const progress = (type: 'day' | 'month' | 'year') =>
  React.lazy(() =>
    import('./ProgressWidget').then((module) => {
      const Progress = module.default;
      return { default: () => <Progress type={type} /> };
    })
  );

export const LAZY_DOCK_WIDGETS: Record<string, React.LazyExoticComponent<React.ComponentType>> = {
  [WIDGET_IDS.STORAGE]: React.lazy(() => import('./StorageWidget')),
  [WIDGET_IDS.CURRENCY]: React.lazy(() => import('./CurrencyWidget')),
  [WIDGET_IDS.NOTES]: React.lazy(() => import('./NotesWidget')),
  [WIDGET_IDS.WORLD_CLOCK]: React.lazy(() => import('./WorldClockWidget')),
  [WIDGET_IDS.MEDIA_PLAYER]: React.lazy(() => import('./MediaPlayerWidget')),
  [WIDGET_IDS.CLOCK]: React.lazy(() => import('./ClockWidget')),
  [WIDGET_IDS.DAY_PROGRESS]: progress('day'),
  [WIDGET_IDS.MONTH_PROGRESS]: progress('month'),
  [WIDGET_IDS.YEAR_PROGRESS]: progress('year'),
  [WIDGET_IDS.APP_LAUNCHER]: React.lazy(() => import('./AppLauncherWidget')),
  [WIDGET_IDS.RECENTLY_OPENED]: React.lazy(() => import('./RecentlyOpenedWidget')),
  [WIDGET_IDS.RECYCLE_BIN]: React.lazy(() => import('./RecycleBinWidget')),
  [WIDGET_IDS.FILE_SEARCH]: React.lazy(() => import('./FileSearchWidget')),
  [WIDGET_IDS.COMMANDS]: React.lazy(() => import('./CommandsWidget')),
  [WIDGET_IDS.DOWNLOADS]: React.lazy(() => import('./DownloadsWidget')),
  [WIDGET_IDS.RECENT_SCREENSHOTS]: React.lazy(() => import('./RecentScreenshotsWidget')),
  [WIDGET_IDS.SCREENSHOT_CAPTURE]: React.lazy(() => import('./ScreenshotCaptureWidget')),
};
