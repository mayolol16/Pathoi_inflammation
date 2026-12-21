# Whole-Slide Imaging (`.svs`) + OpenSeadragon Integration Plan
**Project:** UB Jacobs School of Medicine — IMC 530 Active Learning (`Pathoi_inflammation`)  
**Repository:** `https://github.com/mayolol16/Pathoi_inflammation`  
**Live Site:** `https://mayolol16.github.io/Pathoi_inflammation/`  
**Source UB Box Folder:** `https://buffalo.app.box.com/folder/408601588652`  
**Purpose:** Implementation blueprint for testing Aperio `.svs` Whole-Slide Images (WSI) in the existing web app (no code changes made yet — ready to hand off to an implementing LLM).

---

## 1. Clarification of Tools ("OpenSeed" → OpenSeadragon + OpenSlide / libvips)

There is no standard WSI viewer called "OpenSeed" — in digital pathology this almost always refers to two complementary open-source tools:

| Tool | Role | Runs Where |
|---|---|---|
| **OpenSeadragon** (`openseadragon` npm package) | High-performance JavaScript deep-zoom viewer for gigapixel pathology slides (smooth pan/zoom, overlays, pins, live pointers). | Browser (frontend) |
| **OpenSlide** (`openslide` / `openslide-python`) or **libvips** (`vips dzsave`) | Reads proprietary Aperio `.svs` files and converts them into web-streamable tile pyramids (**DZI** or **Cloud-Optimized Pyramidal TIFF**). | Local Mac / build machine (offline preprocessing) |

> **Critical Browser Fact:** Browsers **cannot** directly open or stream a raw `.svs` file in an `<img>` tag or vanilla `<canvas>`. An `.svs` file is a multi-gigapixel pyramidal TIFF with proprietary Aperio compression/metadata. You must either:
> 1. **Pre-tile it into DZI** (Deep Zoom Image: `.dzi` manifest + `_files/` pyramid of 256×256 JPEGs) using `vips dzsave`, **OR**
> 2. **Serve a single pyramidal TIFF / GeoTIFF** using `openseadragon` + `geotiff-tilesource` over HTTP `Range` requests (1 file instead of tens of thousands of small tiles, requires a host supporting HTTP `Range` + CORS).

---

## 2. Git, GitHub, Git LFS & GitHub Pages Limitations (Why `.svs` Cannot Go in Git)

Aperio `.svs` pathology slides are typically **200 MB to 3+ GB per slide**. Standard Git/GitHub will reject or break on them:

| Platform / Feature | Hard Limit | Soft Limit / Warning | Impact on `.svs` / WSI Tiles |
|---|---|---|---|
| **GitHub Single File** | **100 MB** (push rejected) | **50 MB** warning | Raw `.svs` files **cannot** be committed to GitHub. |
| **GitHub Repository Size** | ~100 GB (enforced review) | **1 GB** recommended; **5 GB** warning | Storing raw slides or tens of thousands of DZI tiles bloats `.git` history permanently and slows clones/CI. |
| **GitHub Pages Site Size** | **1 GB** published `dist/` | Soft **100 GB/month** bandwidth; **10 builds/hour** | Even a few full-resolution WSI tile pyramids can exceed 1 GB or fail `actions/upload-pages-artifact` due to file count (20,000–60,000 tiny `.jpg` tiles per slide). |
| **Git LFS (Free Tier)** | **1 GB storage / 1 GB/mo bandwidth** | Paid data packs after 1 GB | **Do not use for GitHub Pages:** GitHub Pages serves the tiny text LFS pointer file instead of the actual binary image, and 1 GB/mo bandwidth is exhausted after ~2 students open one slide. |
| **File Count in Git / Actions** | Practical slowdown > 10k files | Slow `git status` & CI artifact zip | A single 40× `.svs` converted to DZI can produce **15,000–50,000+ JPEG tiles**. Committing those to Git is an anti-pattern. |

### Recommended Storage & Hosting Architecture for WSI

| Option | Best For | Limits / Cost | Pros & Cons |
|---|---|---|---|
| **Option A (Recommended): Cloudflare R2** | Production & class-wide testing (you already have a Cloudflare account from the AI Worker!) | **10 GB free storage**, **unlimited free egress (bandwidth)**, S3-compatible, supports HTTP `Range` + CORS | **Best fit.** Zero egress charges even if 180 students zoom a 40× slide simultaneously. Works with both DZI folders and single-file `GeoTIFFTileSource`. |
| **Option B: Local-Only Test First** | Testing `.svs` quality & UX before cloud upload | Unlimited local disk | Put raw `.svs` in `wsi-raw/` and generated tiles in `wsi-local/` (both **gitignored**). Test via `npm run dev` immediately. |
| **Option C: UB Static Server / Box Direct** | Official UB institutional hosting | Managed by UB IT | Note: **UB Box links (`buffalo.app.box.com`) cannot be streamed directly by OpenSeadragon** because Box requires SSO cookies and blocks cross-origin tile/Range requests. Tiles must be hosted on a CORS-enabled static server (UB web server or Cloudflare R2). |
| **Option D: Tiny Downsampled DZI in GitHub Pages** | Quick 1-slide proof-of-concept ONLY | Must stay **< 25 MB** and **< 1,500 tiles** | Only viable if cropped/capped at 10×–20× magnification; not recommended for full 40× `.svs` slides. |

---

## 3. Importing the `.svs` File(s) from UB Box

Because `https://buffalo.app.box.com/folder/408601588652` is behind UB institutional Box authentication, automated unauthenticated downloads will be redirected to UB SSO.

### Manual Download & Local Staging Steps
1. Sign in to UB Box in your browser and open:  
   `https://buffalo.app.box.com/folder/408601588652`
2. Download the test `.svs` file(s) into a **gitignored** folder inside the project:
   ```text
   /Users/markyoussef_1/.gemini/antigravity/scratch/pathology-active-learning/wsi-raw/
   ```
3. **Immediately add to `.gitignore`** (before doing anything else!):
   ```gitignore
   wsi-raw/
   wsi-local/
   *.svs
   *.ndpi
   *.scn
   *.tif
   *.tiff
   ```
4. Inspect the downloaded `.svs` file locally (after installing `libvips` via `brew install vips` or `openslide` via `brew install openslide`):
   - Check pixel dimensions (`width x height`), objective power (`20x` vs `40x`), and file size using `vipsheader -a wsi-raw/<slide>.svs`.

---

## 4. Two Tiling Pipelines (Choose One for the Implementing LLM)

### Pipeline 1 (Simplest & Most Universal): `.svs` → DZI via `libvips`
- **Install:** `brew install vips`
- **Convert command:**
  ```bash
  vips dzsave wsi-raw/<slide>.svs wsi-local/test_slide \
    --tile-size 256 \
    --overlap 1 \
    --suffix .jpg[Q=80]
  ```
- **Output:**
  - `wsi-local/test_slide.dzi` (tiny XML manifest)
  - `wsi-local/test_slide_files/<level>/<col>_<row>.jpg`
- **OpenSeadragon config:** `tileSources: './wsi-test/test_slide.dzi'` (or `https://<r2-public-url>/slides/test_slide.dzi`).
- **Pros:** Native OpenSeadragon support, zero extra plugins, works on any static host.
- **Cons:** Generates thousands of small files (use `rclone` or `wrangler r2 object put` / S3 sync to upload to Cloudflare R2; never commit to Git).

### Pipeline 2 (Single-File Alternative): `.svs` → Pyramidal TIFF + `geotiff-tilesource`
- **Convert command (if `.svs` needs standard JPEG-tiled pyramidal TIFF):**
  ```bash
  vips tiffsave wsi-raw/<slide>.svs wsi-local/test_slide.tif \
    --tile --pyramid --compression jpeg --Q 80 --tile-width 256 --tile-height 256 --bigtiff
  ```
- **Frontend packages:** `openseadragon` + `geotiff-tilesource` (or `openseadragon-geotiff-tilesource`).
- **Pros:** **1 single file** to upload to Cloudflare R2 (fast upload, clean storage).
- **Cons:** Host **must** support HTTP `Range` requests and `Access-Control-Allow-Headers: Range` (Cloudflare R2 supports this natively; Vite dev server also supports Range locally).

---

## 5. Architecture & Code Integration Plan (For the Implementing LLM)

### Existing App Context (Read Before Editing)
- **Project Root:** `/Users/markyoussef_1/.gemini/antigravity/scratch/pathology-active-learning`
- **Stack:** Vite 6 + Vanilla ES Modules (no React/Vue), Firebase RTDB (`src/services/realtime.js`), Cloudflare Worker AI proxy (`worker/src/index.js`).
- **Key Files to Touch:**
  - `package.json`: Add `openseadragon` (and optionally `geotiff-tilesource` if using Pipeline 2).
  - `src/data/mediaCatalog.js`: Support optional WSI fields on any catalog entry:
    ```js
    wsiTileSource: 'https://<r2-domain>/slides/test_slide.dzi', // or './wsi-test/test_slide.dzi'
    wsiEnabled: true,
    ```
  - `src/components/slideViewer.js`: Currently renders standard `<img>` / `<svg>` with CSS `transform` zoom/pan (`100%–400%`) and percentage-based (`0–100%`) overlays for:
    - `zone-pin` diagnostic pins
    - Instructor `livePointer` (synced via Firebase RTDB)
    - Instructor `annotations` (persistent text labels synced via Firebase RTDB)
  - **New Module to Create:** `src/components/wsiViewer.js`
    - Initializes `OpenSeadragon({ id, tileSources, prefixUrl, showNavigator: true, maxZoomPixelRatio: 2, gestureSettingsMouse: { clickToZoom: false } })`.
    - Adds a clean **"Whole Slide (40× WSI)"** toggle option alongside existing **Real Specimen** and **Representative Model** modes (so existing JPGs and SVG models remain untouched and work offline!).
    - **Critical Lifecycle Rule:** Because `studentView.js` and `instructorView.js` re-render `innerHTML` on state changes, `wsiViewer.js` MUST properly destroy previous OpenSeadragon instances (`viewer.destroy()`) before re-mounting — or preserve/reuse the mounted OSD container DOM node so zooming does not reset when a live poll vote ticks!

### Preserving Existing Classroom Features on Top of OpenSeadragon
1. **Coordinate Mapping (Percentage ↔ Image Space):**
   - Existing pins, live pointers, and instructor labels store `{ x: 0..100, y: 0..100 }` percentages of image width/height.
   - Inside OpenSeadragon, convert percentage `(xPct, yPct)` to OSD viewport coordinates using:
     ```js
     const imgSize = viewer.world.getItemAt(0).getContentSize();
     const imgPt = new OpenSeadragon.Point((xPct / 100) * imgSize.x, (yPct / 100) * imgSize.y);
     const vpPt = viewer.viewport.imageToViewportCoordinates(imgPt);
     ```
   - And on instructor click/drag in Pointer/Label mode, convert back via `viewer.viewport.windowToImageCoordinates(event.position)` → percentage `{ x, y }` so the **exact same Firebase RTDB schema** works seamlessly across JPG and WSI modes!
2. **Overlays (`viewer.addOverlay`):**
   - Mount `zone-pin`, `livePointer`, and `annotations` DOM nodes via OpenSeadragon's native `addOverlay({ element, location: vpPt, placement: OpenSeadragon.Placement.CENTER })` so pins track smoothly at 60 FPS with zero drift from 1× to 40×!
3. **Syncing Instructor Viewport (Optional Enhancement):**
   - Optionally broadcast `{ center: { x, y }, zoom }` in Firebase RTDB (`state.wsiViewport`) when "Sync students to my screen" is checked so students follow the instructor's exact microscope field of view.
4. **Dedicated Test Route (`#/wsi-test`) First:**
   - Before modifying Case 1–3 production slides, add a standalone test route `#/wsi-test` in `src/main.js` to benchmark load speed, mobile touch pinch-zoom, pin placement, and Cloudflare R2 CORS behavior.

---

## 6. Phased Execution Checklist for the Coding LLM

- [ ] **Phase 1 — Local Ingestion & Conversion (No Git Bloat)**
  - Add `wsi-raw/`, `wsi-local/`, and `*.svs` to `.gitignore`.
  - User downloads `.svs` from `https://buffalo.app.box.com/folder/408601588652` into `wsi-raw/`.
  - Run `vipsheader` to inspect dimensions/objective power, then convert via `vips dzsave` into `wsi-local/`.
- [ ] **Phase 2 — OpenSeadragon Sandbox (`#/wsi-test`)**
  - Install `openseadragon`.
  - Create `src/components/wsiViewer.js` with minimap navigator, zoom controls, scale/magnification readout, and clean `destroy()` lifecycle.
  - Wire `#/wsi-test` route in `src/main.js` and verify smooth 1×–40× pan/zoom on desktop and mobile viewport.
- [ ] **Phase 3 — Overlay & Live Sync Parity**
  - Implement percentage ↔ OpenSeadragon coordinate conversion for `zone-pin`, instructor `livePointer`, and `annotations`.
  - Ensure Firebase poll updates do **not** destroy/reset the OpenSeadragon viewport.
- [ ] **Phase 4 — Cloud Hosting (Cloudflare R2)**
  - Create a Cloudflare R2 bucket (e.g., `imc530-wsi-tiles`) with public read access and CORS allowed for `https://mayolol16.github.io` and `http://localhost:5173`.
  - Upload DZI tiles (or pyramidal TIFF) to R2 and point `wsiTileSource` in `src/data/mediaCatalog.js` to the R2 URL.
  - Verify `git status` contains **zero** `.svs` files or tile directories before pushing to GitHub Pages.
- [ ] **Phase 5 — Verification**
  - Test `npm run build` succeeds cleanly and `dist/` stays small (< 15 MB).
  - Verify CORS headers, mobile pinch-zoom, pin accuracy at 40×, and fallback to bundled JPG/SVG if offline.
