# Green-screen key -> trimmed RGBA WebP sprite. usage: key.py in.png out.webp maxside
import sys, numpy as np
from PIL import Image, ImageFilter
src, dst, maxside = sys.argv[1], sys.argv[2], int(sys.argv[3])
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# greenness: how much green exceeds the larger of red/blue
gx = g - np.maximum(r, b)
alpha = np.clip(1.0 - (gx - 30.0) / 70.0, 0, 1)        # gx<=30 opaque, gx>=100 transparent
# despill: clamp green to max(r,b) on semi/edge pixels
spill = gx > 0
a[..., 1] = np.where(spill, np.maximum(r, b) + np.minimum(gx, 0) , g)
al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
im = Image.fromarray(a.clip(0, 255).astype(np.uint8)).convert('RGBA'); im.putalpha(al)
bbox = al.point(lambda v: 255 if v > 24 else 0).getbbox(); im = im.crop(bbox)
s = maxside / max(im.size)
if s < 1: im = im.resize((round(im.size[0] * s), round(im.size[1] * s)), Image.LANCZOS)
im.save(dst, 'WEBP', quality=88, method=6)
print(dst, im.size)
