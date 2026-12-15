#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sha256sum -c SHA256SUMS
D=$(mktemp -d)
export D
trap 'rm -r -- "$D"' EXIT
python3 score.py
cmp mix.raw "$D/mix.raw"
encode() {
    ffmpeg -nostdin -loglevel error -f f32le -ar 48000 -ac 2 -i "$D/mix.raw" "$@" \
        -c:a libmp3lame -b:a 128k -metadata title="星环漫步" -metadata album="要爆啦" "$D/orbit.mp3"
}
encode
cmp orbit-initial.mp3 "$D/orbit.mp3"
mv "$D/orbit.mp3" "$D/orbit-initial.mp3"
encode -af 'volume=-6dB'
cmp ../../drop7-chain/assets/orbit.mp3 "$D/orbit.mp3"
echo '原始混音、初版 MP3、游戏正式版 MP3 均逐字节一致。'
