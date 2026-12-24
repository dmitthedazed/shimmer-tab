#!/usr/bin/env bash
# Records the README's clips in a background Helium (needs a GPU and Pillow) and turns each into an animated
# previews/clips/<name>.webp. Usage: scripts/record-clips.sh [clip... | hero | settings]
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DIST=${DIST:-$ROOT/helium-newtab/dist}
export PORT=${PORT:-9333}
WORK=${KEEP:-$(mktemp -d)} # KEEP=<dir> leaves the raw frames there
OUT=$ROOT/previews/clips
mkdir -p "$OUT"

/opt/helium-browser-bin/helium --headless=new --user-data-dir="$WORK/profile" --no-first-run \
    --load-extension="$DIST" --disable-extensions-except="$DIST" \
    --remote-debugging-port="$PORT" --window-size=1120,800 --hide-scrollbars --lang=en-US \
    --use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist --force-dark-mode \
    --blink-settings=preferredColorScheme=0,primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2 \
    about:blank >/dev/null 2>&1 &
BROWSER=$!
trap 'kill $BROWSER 2>/dev/null; [ -n "${KEEP:-}" ] || rm -rf "$WORK"' EXIT
sleep 4

case "${1:-}" in hero | settings) # the striped banner on top, the picture of the settings
    node "$ROOT/scripts/$1.mjs" "$WORK/$1"
    python3 "$ROOT/scripts/$1.py" "$WORK/$1" "$ROOT/previews/$1.webp"
    exit ;;
esac
node "$ROOT/scripts/record-clips.mjs" "$WORK/clips" "$@"

for dir in "$WORK"/clips/*/; do
    name=$(basename "$dir")
    python3 "$ROOT/scripts/clip-to-webp.py" "$dir" "$OUT/$name.webp" &
done
wait $(jobs -p | grep -v "^$BROWSER$")
du -h "$OUT"/*.webp
