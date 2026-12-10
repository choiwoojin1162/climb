#!/usr/bin/env bash
# Re-encode generated loop clips for the web. Usage: bash scripts/loops.sh 1 2 ...
set -e
cd "$(dirname "$0")/.."
mkdir -p public/loops
for n in "$@"; do
  src="gen/clips/l$n-veo-1.mp4"
  [ -f "gen/clips/l$n-pick.mp4" ] && src="gen/clips/l$n-pick.mp4"
  ffmpeg -v error -y -i "$src" -an -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -profile:v high -g 48 -movflags +faststart "public/loops/l$n.mp4"
  echo "l$n: $(du -h public/loops/l$n.mp4 | cut -f1)"
done
