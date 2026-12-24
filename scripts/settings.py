"""The README's settings picture: three panels on a card in the icon's blue, with the icon's striped disc.
Usage: settings.py <dir with settings.mjs pictures> <out.webp>"""
import sys
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1:]
W, H, K = 1680, 900, 2  # drawn at twice the size
card = Image.new("RGB", (W * K, H * K), "#3450d1")

# the icon's disc: five stripes from white to the card's own blue
R = 520 * K
disc = Image.new("RGB", (2 * R, 2 * R))
d = ImageDraw.Draw(disc)
for i, color in enumerate(["#ffffff", "#d6dcf6", "#aeb9ed", "#8596e3", "#677cdd"]):
    d.rectangle((i * 2 * R // 5, 0, (i + 1) * 2 * R // 5, 2 * R), fill=color)
round_ = Image.new("L", disc.size)
ImageDraw.Draw(round_).ellipse((0, 0, 2 * R - 1, 2 * R - 1), fill=255)
card.paste(disc, (W * K // 2 - R, 120 * K), round_)

PANEL, GAP = 488 * K, 36 * K
left = (W * K - 3 * PANEL - 2 * GAP) // 2
for i, name in enumerate(["shortcuts", "home", "layout"]):
    im = Image.open(f"{src}/{name}.png").convert("RGB")
    scale = PANEL / im.width
    im = im.resize((PANEL, round(im.height * scale)), Image.LANCZOS)
    mask = Image.new("L", im.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), round(60 * scale), fill=255)
    x = left + i * (PANEL + GAP)
    y = (H * K - im.height) // 2
    for blur, dy, alpha in ((6, 4, 60), (40, 24, 110)):
        shadow = Image.new("L", card.size)
        shadow.paste(mask.point(lambda v: v * alpha // 255), (x, y + dy * K))
        card.paste((8, 14, 50), (0, 0), shadow.filter(ImageFilter.GaussianBlur(blur * K)))
    card.paste(im, (x, y), mask)

corners = Image.new("L", card.size)
ImageDraw.Draw(corners).rounded_rectangle((0, 0, card.width - 1, card.height - 1), 34 * K, fill=255)
card.putalpha(corners)
card.resize((W, H), Image.LANCZOS).save(out, quality=90, method=6)
