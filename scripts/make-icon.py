"""Draws the app icon (the canvas logo: four nodes on a ring) into resources/icon.png and resources/icon.ico."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(sys.argv[1] if len(sys.argv) > 1 else 'resources')
S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=220, fill=(20, 20, 20, 255))
c = S // 2
r = 300
d.ellipse([c - r, c - r, c + r, c + r], outline=(255, 255, 255, 255), width=64)
for dx, dy in ((0, -r * 0.48), (-r * 0.48, 0), (r * 0.48, 0), (0, r * 0.48)):
    x, y, rr = c + dx, c + dy, 64
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(93, 220, 255, 255) if dx == 0 and dy < 0 else (255, 255, 255, 255))
out.mkdir(parents=True, exist_ok=True)
img.resize((512, 512), Image.LANCZOS).save(out / 'icon.png')
img.save(out / 'icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
