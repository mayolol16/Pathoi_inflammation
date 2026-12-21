# Instructions for an LLM agent: host the WSI tiles on Cloudflare R2

You are finishing the whole-slide-imaging (WSI) work for this repo (Vite + vanilla JS, deployed to GitHub Pages at
https://mayolol16.github.io/Pathoi_inflammation/). Local conversion and the `#/wsi-test` viewer already exist.
Your job: get the tiles into a public Cloudflare R2 bucket and point the app at it.
Read `WSI_SVS_OPENSEADRAGON_PLAN.md` for background.

## Hard rules
- **Never commit** `.svs`, tiles, `wsi-raw/`, `wsi-local/`, API tokens, R2 keys, or `.env.local`. Run `git status` before every commit and confirm none appear.
- Do not put credentials in any tracked file, command history you echo back, or logs. Use `rclone config` / environment variables only.
- Ask the user before: creating billable resources, enabling a public bucket URL, attaching a custom domain, or pushing to `main`.
- Test with the small slide (`appendicitis`, ~4,800 files, 193 MB) before uploading `salad2` (~49,500 files, 1.4 GB).

## What already exists
| Item | Path |
|---|---|
| Local DZI tiles (gitignored) | `wsi-local/appendicitis.dzi` + `appendicitis_files/`, `wsi-local/salad2.dzi` + `salad2_files/` |
| Raw slides (gitignored) | `wsi-raw/*.svs` |
| Converter (pure Python) | `scripts/svs_to_dzi.py` (venv with `tiffslide pillow imagecodecs` needed) |
| Upload script (rclone) | `scripts/upload_wsi_to_r2.sh <slide-id> [bucket]` |
| CORS policy | `scripts/r2-cors.json` |
| Viewer + route | `src/components/wsiViewer.js`, `src/views/wsiTestView.js`, route `#/wsi-test` |
| Base URL config | `src/config/wsi.js` reads `VITE_WSI_BASE`; tile URL = `${VITE_WSI_BASE}/slides/<id>/<id>.dzi` |

If `wsi-local/` is missing, regenerate: `python scripts/svs_to_dzi.py wsi-raw/<id>.svs wsi-local <id> --workers 8`.

## Steps

### 1. Check tooling
- `rclone version` (installed at /usr/local/bin/rclone). `npx wrangler --version` works (v4).
- Ask the user to run `npx wrangler login` if you need wrangler to act on their Cloudflare account (interactive browser login).

### 2. Create the bucket
Bucket name: `imc530-wsi-tiles`.
```bash
npx wrangler r2 bucket create imc530-wsi-tiles
```
(Needs R2 enabled on the account; if it errors, tell the user to enable R2 in the Cloudflare dashboard.)

### 3. Apply CORS
```bash
npx wrangler r2 bucket cors set imc530-wsi-tiles --file scripts/r2-cors.json
npx wrangler r2 bucket cors list imc530-wsi-tiles
```
If the wrangler CORS format is rejected, use the dashboard: R2 > bucket > Settings > CORS policy, and paste the equivalent rules
(origins `https://mayolol16.github.io`, `http://localhost:5173`; methods GET, HEAD; headers `*`).

### 4. Enable public read access
- **Testing:** `npx wrangler r2 bucket dev-url enable imc530-wsi-tiles` (gives `https://pub-<hash>.r2.dev`). Rate-limited, uncached. Fine for testing only. **Confirm with the user first.**
- **Class use (~180 students):** attach a custom domain on a Cloudflare-managed zone (dashboard: bucket > Settings > Custom Domains, e.g. `wsi.<their-domain>`). This enables Cloudflare edge caching. Ask the user whether they have a domain.
- Also confirm with the user that these slides are OK to be publicly readable by URL.

### 5. Create S3 API credentials and the rclone remote
The user must create an R2 API token (dashboard: R2 > Manage API tokens > Object Read & Write, scoped to this bucket). You cannot do this for them. Then configure rclone **without echoing secrets**:
```bash
rclone config create r2 s3 provider=Cloudflare \
  access_key_id="$R2_ACCESS_KEY_ID" secret_access_key="$R2_SECRET_ACCESS_KEY" \
  endpoint="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" acl=private no_check_bucket=true
rclone lsd r2:
```
Have the user export the three env vars in their shell first; never write them into the repo.

### 6. Upload and verify the small slide
```bash
scripts/upload_wsi_to_r2.sh appendicitis
```
Verify (replace `$BASE` with the public URL):
```bash
curl -sI "$BASE/slides/appendicitis/appendicitis.dzi"                      # 200, Cache-Control immutable
curl -sI -H "Origin: https://mayolol16.github.io" "$BASE/slides/appendicitis/appendicitis_files/12/1_1.jpg" \
  | grep -i -E "HTTP/|access-control-allow-origin|cache-control"           # 200 + ACAO header
curl -sI -H "Origin: https://evil.example" "$BASE/slides/appendicitis/appendicitis.dzi" | grep -i access-control   # should NOT echo evil origin
```

### 7. Test in the app locally
```bash
echo "VITE_WSI_BASE=$BASE" >> .env.local      # gitignored
npm run dev                                   # open http://localhost:5173/#/wsi-test
```
Check in the browser network tab: tiles load from the R2 URL, no CORS errors, pan/zoom works.

### 8. Upload the large slide
```bash
scripts/upload_wsi_to_r2.sh salad2     # ~49,500 files; takes a while. Resumable: re-run to continue.
rclone size r2:imc530-wsi-tiles/slides/salad2     # expect ~49,5xx objects, ~1.4 GiB
```
R2 free tier: 10 GB storage, 1M Class A (write) ops/month. Two slides use ~54k writes; avoid repeatedly re-uploading.
If a count mismatch appears, re-run the script (rclone copies only missing files).

### 9. Wire production
- Add `VITE_WSI_BASE` to the deploy build env in `.github/workflows/deploy.yml` (next to the other `VITE_*` entries), sourced from a GitHub repo **variable** or secret named `VITE_WSI_BASE` (`${{ vars.VITE_WSI_BASE }}`). Ask the user to create it in GitHub > Settings > Secrets and variables > Actions.
- Run `npm run build` and confirm `du -sh dist` stays small (< 15 MB).
- Open a PR (don't push straight to `main` without the user's OK), then verify `https://mayolol16.github.io/Pathoi_inflammation/#/wsi-test` after deploy.

### 10. Report back
Tell the user: public base URL used, objects uploaded per slide, CORS test results, build size, and anything skipped.

## Known gotchas
- DZI uses `TileSize=512`, `Overlap=0`, JPEG. Do not "optimize" tile format or rename folders; `<id>_files/<level>/<col>_<row>.jpg` must match the `.dzi`.
- Box links (`buffalo.app.box.com`) cannot serve tiles; they need SSO and block cross-origin requests.
- Git LFS does not work with GitHub Pages. Do not use it for these files.
- Changing a slide's tiles later: upload under a new folder (e.g. `slides/appendicitis_v2/`) instead of overwriting, because tiles are cached as immutable for a year.
