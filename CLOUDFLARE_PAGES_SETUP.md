# Trial: host the WSI tiles on Cloudflare Pages (free, no R2)

Goal: put the pre-tiled slides (Appendicitis 20x and Salad Slide 2 40x) at a public URL so the live GitHub Pages site can load it at
`https://mayolol16.github.io/Pathoi_inflammation/#/wsi-test`. This is a **trial** host for two slides.
Everything the GitHub side needs is already in the repo (see "What is already done").

Facts checked against Cloudflare docs: Pages free plan allows 20,000 files per site and 25 MiB per file; static requests and
bandwidth are advertised as unlimited (fair-use for websites); Pages already sends `Access-Control-Allow-Origin: *` on static
assets. Not confirmed: that sign-up never asks for a card (marketing says no card for Pages/Workers; R2 does ask).
Appendicitis (512 px tiles) is 4,820 files / 193 MB. Salad at 512 px tiles is 49,493 files and does NOT fit the 20,000-file limit,
so Salad is re-tiled with **1024 px tiles** (12,407 files / 1.3 GB). Both together are 17,228 files, under the limit (about 2,800 spare).
Re-tile Salad with: `python scripts/svs_to_dzi.py wsi-raw/salad2.svs wsi-local/t1024 salad2 --tile 1024 --q 75 --workers 8` (about 7 minutes).
Stage it next to Appendicitis: `mkdir -p wsi-local/pages-site/slides/salad2 && cp wsi-local/t1024/salad2.dzi wsi-local/pages-site/slides/salad2/ && cp -R wsi-local/t1024/salad2_files wsi-local/pages-site/slides/salad2/`.

## Rules (for a human or an LLM agent doing this)
- Never commit slides, tiles, `wsi-local/`, `wsi-raw/`, API tokens, or `.env.local`.
- Deploying makes the tiles **publicly readable by URL**. Confirm that is acceptable for these slides first.
- Do not paste tokens into chat or files. Use the interactive `wrangler login`.

## Step 1 - Check the deploy folder exists
From the repo root:
```bash
ls wsi-local/pages-site/_headers wsi-local/pages-site/slides/appendicitis/appendicitis.dzi
find wsi-local/pages-site -type f | wc -l        # expect 4821
```
If it is missing, rebuild it (needs `wsi-local/appendicitis.dzi` + `appendicitis_files/`; if those are missing too, run
`python scripts/svs_to_dzi.py wsi-raw/appendicitis.svs wsi-local appendicitis --workers 8`):
```bash
S=wsi-local/pages-site; rm -rf $S; mkdir -p $S/slides/appendicitis
cp wsi-local/appendicitis.dzi $S/slides/appendicitis/ && cp -R wsi-local/appendicitis_files $S/slides/appendicitis/
printf '/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=31536000, immutable\n' > $S/_headers
```

## Step 2 - Log in and deploy (interactive; the account owner must do the login)
```bash
npx wrangler login
npx wrangler pages deploy wsi-local/pages-site --project-name imc530-wsi-trial --branch main
```
- If it asks to create the project, answer yes; production branch `main`.
- Uploading ~4,800 files takes a few minutes. It prints a URL like `https://imc530-wsi-trial.pages.dev`
  (the exact host can differ, for example with a suffix, if the name is taken). Use whatever it prints.

## Step 3 - Verify the tile host before touching GitHub
Replace `$BASE` with the printed URL (no trailing slash):
```bash
BASE=https://imc530-wsi-trial.pages.dev
curl -sI "$BASE/slides/appendicitis/appendicitis.dzi" | head -1                         # HTTP/2 200
curl -s  "$BASE/slides/appendicitis/appendicitis.dzi"                                  # DZI XML, Width="30623" Height="30667"
curl -sI -H "Origin: https://mayolol16.github.io" "$BASE/slides/appendicitis/appendicitis_files/12/1_1.jpg" \
  | grep -i -E "^HTTP|access-control-allow-origin|content-type"                         # 200, ACAO present, image/jpeg
```
Optional local check: `echo "VITE_WSI_BASE=$BASE" >> .env.local && npm run dev`, open `http://localhost:5173/#/wsi-test`.

## Step 4 - Point the live site at it (GitHub side)
The deploy workflow already reads a repo **variable** named `VITE_WSI_BASE` (`.github/workflows/deploy.yml`).
```bash
gh variable set VITE_WSI_BASE --body "$BASE" --repo mayolol16/Pathoi_inflammation
```
Then merge the PR for branch `feature/wsi-openseadragon` into `main` (the push to `main` triggers the deploy), or re-run the
workflow: `gh workflow run "Deploy to GitHub Pages" --repo mayolol16/Pathoi_inflammation`.
Without the variable, the deployed `#/wsi-test` page shows "No tile host is configured" instead of a broken viewer.

## Step 5 - Verify on the live site
Open `https://mayolol16.github.io/Pathoi_inflammation/#/wsi-test`. Expected:
- Appendicitis slide appears, pans and zooms smoothly; the minimap shows; readout reaches 2.00x.
- Browser dev tools > Network: tiles load from the `pages.dev` host with status 200, no CORS errors.
- The **Salad Slide 2** button loads the 40x slide (it has the same host and CORS rules).
Do not mark this done until you have seen tiles load on the live `github.io` URL, not just on localhost.

## Troubleshooting
- Blank viewer, CORS error in console: re-run the Step 3 `curl` with the Origin header; confirm `_headers` was in the uploaded folder.
- 404 on tiles: the base must be the site root; files must be at `$BASE/slides/appendicitis/...`.
- Page still says "No tile host is configured": the variable is unset or the deploy ran before it was set; re-run the workflow.
- Deploy rejected for file count: the whole site must stay under 20,000 files. Use 1024 px tiles for large slides; a third slide of Salad's size would not fit in the same project.
- Right after a deploy, some URLs can return 404 for up to a few minutes (propagation). Wait and retry before assuming files are missing. Do not hammer the host with dozens of parallel requests when checking.

## What is already done in the repo
- Viewer and `#/wsi-test` route, `VITE_WSI_BASE` config (`src/config/wsi.js`), workflow wiring, and a friendly message when unset.
- `.gitignore` excludes raw slides and all tiles.

## Later, for the full class
This trial host is not meant for 180 students or the 40x slide. See `WSI_SVS_OPENSEADRAGON_PLAN.md` and
`R2_UPLOAD_INSTRUCTIONS.md` for the production options (R2 with a custom domain, or a school-hosted server).
