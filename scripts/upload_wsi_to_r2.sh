#!/usr/bin/env bash
# Upload a generated DZI (from wsi-local/) to Cloudflare R2 with rclone.
# One-time setup:
#   rclone config  -> new remote named "r2", type s3, provider Cloudflare,
#   access key/secret from R2 > Manage API tokens, endpoint https://<ACCOUNT_ID>.r2.cloudflarestorage.com
# Usage: scripts/upload_wsi_to_r2.sh <slide-id> [bucket]
set -euo pipefail
ID="${1:?slide id, e.g. appendicitis}"
BUCKET="${2:-imc530-wsi-tiles}"
SRC="$(dirname "$0")/../wsi-local"
DEST="r2:${BUCKET}/slides/${ID}"
[ -f "$SRC/$ID.dzi" ] || { echo "missing $SRC/$ID.dzi"; exit 1; }
HDR="Cache-Control: public, max-age=31536000, immutable"
rclone copyto "$SRC/$ID.dzi" "$DEST/$ID.dzi" --header-upload "$HDR" --s3-no-check-bucket
rclone copy "$SRC/${ID}_files" "$DEST/${ID}_files" \
  --header-upload "$HDR" --transfers 32 --checkers 32 --s3-no-check-bucket --progress
echo "Done: \$VITE_WSI_BASE/slides/$ID/$ID.dzi"
