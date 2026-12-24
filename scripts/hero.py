"""The README's hero: one page in wide slanted stripes, each in another look, sliding across the page
a stripe at a time. Usage: hero.py <dir with hero.mjs pictures> <out.webp>"""
import sys
from PIL import Image, ImageDraw

src, out = sys.argv[1:]
WIDE, SLANT = 392, 260  # a stripe is four shortcuts wide; how far a stripe leans over the page's height
NAMES = ["default", "latte", "picture", "gruvbox", "white", "solarized"]
SIZE = W, H = 1200, 560
FPS, MOVE, HOLD, SMOOTH = 20, 1.1, 1.6, 4
looks = [Image.open(f"{src}/{n}.png").convert("RGB").resize(SIZE, Image.LANCZOS) for n in NAMES]
corners = Image.new("L", (W * 4, H * 4))
ImageDraw.Draw(corners).rounded_rectangle((0, 0, W * 4 - 1, H * 4 - 1), 96, fill=255)
corners = corners.resize(SIZE, Image.LANCZOS)
ease = lambda t: 4 * t**3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def frame(at):
    """The page with the stripes moved `at` stripes to the left."""
    im = looks[0].copy()
    # the middle stripe is centered on the page when at rest
    first = (W - WIDE) / 2 - at * WIDE
    k = int(-(first + SLANT) // WIDE) - 1
    while (x := first + k * WIDE) < W + SLANT:
        mask = Image.new("L", (W * SMOOTH, H))
        lean = SLANT / 2
        ImageDraw.Draw(mask).polygon([(p * SMOOTH, y) for p, y in ((x + lean, 0), (x + WIDE + lean, 0), (x + WIDE - lean, H), (x - lean, H))], fill=255)
        im.paste(looks[k % len(looks)], (0, 0), mask.resize(SIZE, Image.BOX))
        k += 1
    im.putalpha(corners)
    return im


if __name__ == "__main__":
    frames, durations = [], []
    for step in range(len(looks)):
        for n in range(int(MOVE * FPS)):
            frames.append(frame(step + ease(n / (MOVE * FPS))))
            durations.append(int(HOLD * 1000) if n == 0 else 1000 // FPS)
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=durations, loop=0, quality=76, method=4, kmin=0, kmax=1)
