#!/usr/bin/env bash
# Videodan kaydırma dizisi üretir: eşit aralıklı N kare, iki boy, sabit ad düzeni.
#   bash kareler.sh video.mp4 <ad> <çıktı-klasörü> [mobil-kare=60] [masaüstü-kare=90]
# Çıktı: <klasör>/dizi-<ad>-mobil/001.webp … ve dizi-<ad>-masaustu/001.webp …
set -euo pipefail
[ $# -ge 3 ] || { sed -n 2,4p "$0"; exit 2; }
video=$1 ad=$2 cikti=$3 mobil=${4:-60} masa=${5:-90}
[ -f "$video" ] || { echo "Video yok: $video" >&2; exit 2; }
sure=$(ffprobe -v error -select_streams v:0 -show_entries format=duration -of csv=p=0 "$video")

uret() { # <klasör> <kare> <en büyük genişlik> <kalite>
  local d="$cikti/dizi-$ad-$1"
  if [ -d "$d" ] && [ -n "$(ls -A "$d")" ]; then echo "Dolu klasör, üzerine yazılmadı: $d" >&2; exit 1; fi
  mkdir -p "$d"
  local hiz; hiz=$(awk -v n="$2" -v s="$sure" 'BEGIN{printf "%.6f", n/s}')
  # -f image2 şart: %03d.webp adı tek başına, ayrı kareler yerine TEK hareketli WebP üretir
  ffmpeg -v error -i "$video" -an -vf "fps=$hiz,scale='min($3,iw)':-2:flags=lanczos" -frames:v "$2" \
    -f image2 -c:v libwebp -preset picture -quality "$4" -compression_level 6 "$d/%03d.webp"
  local n; n=$(find "$d" -name '*.webp' | wc -l)
  echo "$d: $n kare, $(du -sb "$d" | awk '{printf "%.0f KB", $1/1024}')"
  [ "$n" -eq "$2" ] || { echo "Beklenen $2, çıkan $n kare: kaynak video kısa ya da kare hızı düşük" >&2; exit 1; }
}
uret mobil "$mobil" 720 62 & a=$!
uret masaustu "$masa" 1280 68 & b=$!
wait $a; wait $b
