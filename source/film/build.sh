#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
site_root="$here/../.."
if [ -f "$site_root/public/index.html" ]; then site_root="$site_root/public"; fi
media="$site_root/media"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
if [ "$(uname)" = Darwin ] && [ -d /Applications/Xcode.app ]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
  xcrun clang++ -std=c++17 -O3 -ffast-math -isysroot "$DEVELOPER_DIR/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk" "$here/render.cpp" -o "$work/render"
else
  "${CXX:-c++}" -std=c++17 -O3 -ffast-math "$here/render.cpp" -o "$work/render"
fi
mkfifo "$work/frames"
"$work/render" movie > "$work/frames" &
renderer=$!
ffmpeg -hide_banner -loglevel error -y -f rawvideo -pixel_format rgb24 -video_size 1920x1080 -framerate 30 -i "$work/frames" -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709' -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart "$work/assembly.mp4"
wait "$renderer"
ffmpeg -hide_banner -loglevel error -y -i "$work/assembly.mp4" -frames:v 1 -q:v 2 "$work/poster.jpg"
mv "$work/assembly.mp4" "$media/takt-assembly.mp4"
mv "$work/poster.jpg" "$media/takt-assembly.jpg"
