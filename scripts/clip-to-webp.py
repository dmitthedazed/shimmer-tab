"""One recorded clip (numbered JPEGs and timestamps.json) → an animated WebP, 820 px wide with round corners.
Every frame is stored whole: libwebp's differences between lossy frames pile up into visible dirt on
flat colors. Usage: clip-to-webp.py <frames dir> <out.webp>"""
import json
import sys
from PIL import Image, ImageDraw

src, out = sys.argv[1:]
FPS, SIZE = 15, (820, 512)
times = json.load(open(f"{src}/timestamps.json"))
mask = Image.new("L", (SIZE[0] * 4, SIZE[1] * 4))
ImageDraw.Draw(mask).rounded_rectangle((0, 0, mask.width - 1, mask.height - 1), 72, fill=255)
mask = mask.resize(SIZE, Image.LANCZOS)

picks, i = [], 0
for n in range(int((times[-1] - times[0]) * FPS) + 1):
    while i + 1 < len(times) and times[i + 1] - times[0] <= n / FPS:
        i += 1
    if picks and picks[-1][0] == i:
        picks[-1][1] += 1000 // FPS
    else:
        picks.append([i, 1000 // FPS])


def frame(i):
    im = Image.open(f"{src}/{i:05d}.jpg").convert("RGB").resize(SIZE, Image.LANCZOS)
    im.putalpha(mask)
    return im


first, *rest = [frame(i) for i, _ in picks]
first.save(out, save_all=True, append_images=rest, duration=[d for _, d in picks], loop=0,
           quality=68, method=4, kmin=0, kmax=1)
