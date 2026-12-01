import React, { useEffect } from 'react';
import { useConfigStore } from './store/configStore';
import { useLiquidGlassStore } from './store/liquidGlassStore';
import { DesktopWidgetsLayer } from './components/desktop-widgets/DesktopWidgetsLayer';
import Notice from './components/Notice';
import { useApplyPerformance } from './hooks/usePerformance';
import './styles/global.css';
import './styles/widgets.css';

const WidgetsApp: React.FC = () => {
  useApplyPerformance();
  const initConfig = useConfigStore((s) => s.init);
  const initLiquidGlass = useLiquidGlassStore((s) => s.init);

  useEffect(() => {
    initConfig();
    initLiquidGlass();
    const removeSynced = window.electronAPI?.onConfigSynced?.(() => {
      void useConfigStore.getState().reload();
    });
    const handleDragStart = (e: DragEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'IMG') {
        e.preventDefault();
      }
    };
    window.addEventListener('dragstart', handleDragStart);
    return () => {
      removeSynced?.();
      window.removeEventListener('dragstart', handleDragStart);
    };
  }, [initConfig, initLiquidGlass]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      <DesktopWidgetsLayer />
      <Notice />
    </div>
  );
};

export default WidgetsApp;
