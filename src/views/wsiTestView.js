import { mountWsiViewer } from '../components/wsiViewer.js';
import { WSI_TEST_SLIDES, wsiTileSourceUrl, WSI_BASE } from '../config/wsi.js';

export function createWsiTestController() {
  let handle = null;
  // Optional deep-link params: #/wsi-test?slide=salad2&x=50&y=50&zoom=1  (x/y in %, zoom = image-pixel ratio)
  const params = new URLSearchParams((window.location.hash.split('?')[1] || ''));
  let slideId = WSI_TEST_SLIDES.find((x) => x.id === params.get('slide'))?.id || WSI_TEST_SLIDES[0].id;

  function render() {
    if (import.meta.env.PROD && !WSI_BASE) {
      return `<div class="card" style="padding:16px"><h2>Whole-slide test</h2>
        <p class="muted">No tile host is configured for this deployment (<code>VITE_WSI_BASE</code> is not set), so whole-slide images are unavailable.</p></div>`;
    }
    return `
      <div class="card" style="padding:12px">
        <h2>Whole-slide test (OpenSeadragon)</h2>
        <div style="display:flex;gap:8px;margin:8px 0">
          ${WSI_TEST_SLIDES.map(
            (s) => `<button type="button" class="btn sm ${s.id === slideId ? 'primary' : ''}" data-wsi="${s.id}">${s.label}</button>`
          ).join('')}
          <span id="wsi-readout" class="muted" style="margin-left:auto"></span>
        </div>
        <div id="wsi-host" style="width:100%;height:70vh;background:#111;border-radius:8px"></div>
      </div>`;
  }

  function mount(root) {
    handle?.destroy();
    const host = root.querySelector('#wsi-host');
    const readout = root.querySelector('#wsi-readout');
    handle = mountWsiViewer(host, wsiTileSourceUrl(slideId));
    const upd = () => {
      readout.textContent = `${handle.getMagnification().toFixed(2)}× image zoom`;
    };
    handle.viewer.addHandler('zoom', upd);
    handle.viewer.addHandler('open', upd);
    handle.viewer.addHandler('open', () => {
      if (!params.has('zoom')) return;
      const c = handle.pctToViewport(Number(params.get('x') ?? 50), Number(params.get('y') ?? 50));
      const vp = handle.viewer.viewport;
      vp.zoomTo(vp.imageToViewportZoom(Number(params.get('zoom'))), null, true);
      vp.panTo(c, true);
    });
    handle.viewer.addHandler('open-failed', (e) => {
      readout.textContent = `Failed to load: ${e.message}`;
    });
  }

  function bindEvents(root) {
    root.querySelectorAll('[data-wsi]').forEach((b) =>
      b.addEventListener('click', () => {
        slideId = b.dataset.wsi;
        root.innerHTML = render();
        bindEvents(root);
      })
    );
    if (root.querySelector('#wsi-host')) mount(root);
  }

  return {
    render,
    bindEvents,
    destroy() {
      handle?.destroy();
      handle = null;
    },
  };
}
