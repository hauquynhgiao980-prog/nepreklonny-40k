"""Временные портрет и токен надзирателя Осия Градда: силуэт в аварийном капюшоне. Заменить, когда будет рисунок."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
import token_frame as TF

OUT = os.path.join(os.path.dirname(__file__), "..", "icons", "gen", "act1")
S = 1024
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
# фон: тёмная сталь, красный аварийный свет слева
bg = np.zeros((S, S, 3), np.float32)
bg[...] = (26, 28, 32)
glow = np.exp(-(((xx - 120) / 520) ** 2 + ((yy - 300) / 620) ** 2))
bg += glow[..., None] * np.array([70, 14, 10])
bg += rng.normal(0, 3.2, (S, S, 1))
im = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8), "RGB")
d = ImageDraw.Draw(im, "RGBA")
# плечи и ворот шинели
d.polygon([(150, S), (250, 760), (430, 690), (594, 690), (774, 760), (874, S)], fill=(44, 46, 50, 255))
d.polygon([(430, 690), (512, 800), (594, 690)], fill=(30, 31, 34, 255))
# аварийный капюшон: мягкий мешок с жёстким стеклом
d.ellipse([318, 210, 706, 720], fill=(92, 88, 78, 255))
d.ellipse([340, 232, 684, 700], fill=(108, 103, 90, 255))
d.rounded_rectangle([382, 360, 642, 560], radius=58, fill=(18, 22, 26, 255), outline=(150, 140, 112, 255), width=10)
# лицо за стеклом: едва видно
d.ellipse([436, 386, 588, 548], fill=(120, 96, 80, 150))
d.ellipse([462, 438, 492, 456], fill=(16, 14, 14, 220)); d.ellipse([532, 438, 562, 456], fill=(16, 14, 14, 220))
d.line([(478, 504), (546, 504)], fill=(40, 26, 22, 200), width=6)
# иней и блик на стекле
d.arc([392, 370, 632, 550], 200, 260, fill=(210, 225, 235, 190), width=8)
for _ in range(60):
    x, y = rng.integers(388, 636), rng.integers(366, 554)
    if (x - 512) ** 2 / 130 ** 2 + (y - 460) ** 2 / 100 ** 2 > 0.55: d.point((x, y), fill=(220, 232, 240, 200))
# шланг к баллону
d.line([(612, 600), (700, 690), (720, 800)], fill=(34, 34, 36, 255), width=22)
im = im.filter(ImageFilter.GaussianBlur(1.2))
portrait = os.path.join(OUT, "osiy.webp")
im.resize((512, 512), Image.LANCZOS).save(portrait, "WEBP", quality=88)
tmp = "/tmp/osiy_src.png"; im.save(tmp)
TF.token(tmp, 512, 470, 700, "naval", os.path.join(OUT, "token_osiy.webp"))
print("ok")
