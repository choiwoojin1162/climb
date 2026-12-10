#!/usr/bin/env bash
# Turn generated clips into scroll frames. Usage: bash scripts/extract.sh c1 c2 ...
# Every 2nd frame at native 1280x720, WebP. Mobile set: centre crop 720x720 -> 540w.
set -e
cd "$(dirname "$0")/.."
for c in "$@"; do
  src="gen/clips/$c-veo-1.mp4"
  [ -f "gen/clips/$c-pick.mp4" ] && src="gen/clips/$c-pick.mp4"
  rm -rf "public/frames/$c" "public/frames-m/$c"; mkdir -p "public/frames/$c" "public/frames-m/$c"
  ffmpeg -v error -y -i "$src" -vf "select='not(mod(n\,2))',setpts=N/TB" -fps_mode passthrough -c:v libwebp -quality 74 -compression_level 5 "public/frames/$c/%03d.webp"
  ffmpeg -v error -y -i "$src" -vf "select='not(mod(n\,2))',setpts=N/TB,crop=720:720,scale=640:640:flags=lanczos" -fps_mode passthrough -c:v libwebp -quality 70 -compression_level 5 "public/frames-m/$c/%03d.webp"
  echo "$c: $(ls public/frames/$c | wc -l) frames, $(du -sh public/frames/$c | cut -f1) desktop, $(du -sh public/frames-m/$c | cut -f1) mobile (from $src)"
done
