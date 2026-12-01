import React from 'react';
import { useConfigStore } from '../../store/configStore';
import { DEFAULT_SNOW_CONFIG } from '../../../shared/constants';
import { BASE_SIZE, BARE_TYPES } from '../../utils/widgetSurface';

const WidgetSnowAnchors: React.FC = () => {
  const widgets = useConfigStore((s) => s.dock.desktopWidgets);
  const visible = useConfigStore((s) => s.dock.desktopWidgetsVisible !== false);
  const enabled = useConfigStore((s) => s.dock.snow?.enabled ?? DEFAULT_SNOW_CONFIG.enabled);

  if (!enabled || !visible || !widgets || widgets.length === 0) return null;

  const winW = window.innerWidth || 1920;
  const winH = window.innerHeight || 1080;

  return (
    <div className="snow-anchors" aria-hidden="true">
      {widgets
        .filter((w) => !BARE_TYPES.has(w.type))
        .map((w) => {
          const base = BASE_SIZE[w.size] || BASE_SIZE.small;
          return (
            <div
              key={w.id}
              className="snow-anchor"
              style={{
                left: `${w.x < 0 ? winW + w.x : w.x}px`,
                top: `${w.y < 0 ? winH + w.y : w.y}px`,
                width: `${w.width ?? base.width}px`,
                height: `${w.height ?? base.height}px`,
              }}
            />
          );
        })}
    </div>
  );
};

export default WidgetSnowAnchors;
