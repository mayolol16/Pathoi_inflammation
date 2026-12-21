import { mountWsiViewer } from '../components/wsiViewer.js';
import { WSI_TEST_SLIDES, wsiTileSourceUrl, WSI_BASE } from '../config/wsi.js';

export function createWsiTestController() {
  let handle = null;
  let slideId = WSI_TEST_SLIDES[0].id;

  function render() {
    return `
      <div class="card" style="padding:12px">
        <h2>Whole-slide test (OpenSeadragon)</h2>
        <p class="muted">Source: ${WSI_BASE ? WSI_BASE : 'local /wsi-test/'}</p>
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
    mount(root);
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
