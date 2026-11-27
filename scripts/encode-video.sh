#!/bin/sh
# Resample screencast frames to 30fps CFR (frame duplication only — no tblend/minterpolate), then mux the synth bed.
set -e
cd "$(dirname "$0")/../video"
ffmpeg -y -loglevel error -f concat -safe 0 -i work/list.txt \
  -vf "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p" -r 30 -fps_mode cfr \
  -c:v libx264 -preset slow -crf 16 -an work/silent.mp4
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 work/silent.mp4)
python3 ../scripts/soundtrack.py "$DUR" work/music.wav
ffmpeg -y -loglevel error -i work/silent.mp4 -i work/music.wav -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-20:TP=-2:LRA=11" -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart demo.mp4
echo "wrote video/demo.mp4 ($DUR s)"
