import OpenSeadragon from 'openseadragon';

const ICONS = 'https://cdn.jsdelivr.net/npm/openseadragon@6/build/openseadragon/images/';

/**
 * Mounts an OpenSeadragon viewer into `container`. Returns a handle with destroy().
 * Callers re-rendering via innerHTML MUST call destroy() first.
 */
export function mountWsiViewer(container, tileSource, opts = {}) {
  const viewer = OpenSeadragon({
    element: container,
    tileSources: tileSource,
    prefixUrl: ICONS,
    showNavigator: true,
    navigatorPosition: 'BOTTOM_RIGHT',
    maxZoomPixelRatio: 2,
    visibilityRatio: 0.5,
    crossOriginPolicy: 'Anonymous',
    gestureSettingsMouse: { clickToZoom: false },
    ...opts,
  });

  const pctToViewport = (xPct, yPct) => {
    const item = viewer.world.getItemAt(0);
    if (!item) return null;
    const size = item.getContentSize();
    return viewer.viewport.imageToViewportCoordinates(
      new OpenSeadragon.Point((xPct / 100) * size.x, (yPct / 100) * size.y)
    );
  };

  const eventToPct = (position) => {
    const item = viewer.world.getItemAt(0);
    const size = item.getContentSize();
    const pt = viewer.viewport.windowToImageCoordinates(position);
    return { x: (pt.x / size.x) * 100, y: (pt.y / size.y) * 100 };
  };

  /** Add a DOM overlay at percentage coordinates (same schema as JPG mode). */
  const addOverlayPct = (element, xPct, yPct) => {
    const loc = pctToViewport(xPct, yPct);
    if (!loc) return;
    viewer.addOverlay({ element, location: loc, placement: OpenSeadragon.Placement.CENTER });
  };

  return {
    viewer,
    pctToViewport,
    eventToPct,
    addOverlayPct,
    getMagnification: () => {
      const item = viewer.world.getItemAt(0);
      return item ? viewer.viewport.viewportToImageZoom(viewer.viewport.getZoom(true)) : 1;
    },
    destroy: () => viewer.destroy(),
  };
}
