"""Лампа на манипуляторе: свет ролика продолжается за край кропа.

Ролик MiniMax занимает на карте кусок 680×510. Лампа светит и за его пределы, поэтому на краю кропа свет обрывался
по прямой. Здесь каждый кадр вписывается в полотно 1000×830: вокруг кропа лежит сама карта, подсвеченная тем же светом,
что у края ролика, и этот свет плавно гаснет. У края кропа ролик на 44 px переходит в карту с тем же светом.

Запуск: manip_extend.py <карта.webp> <папка кадров 680×510> <выход.webm> [--check папка]
"""
import sys, subprocess, glob, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi

X, Y, W, H = 2805, 154, 680, 510                 # место кропа на карте
ML, MT, MR, MB = 160, 150, 160, 170              # поля вокруг кропа
BW, BH = W + ML + MR, H + MT + MB                # полотно 1000×830
SIG, EPS = 18, 6.0                               # свет = размытый кадр / размытая карта
FALL, CUT0, CUT1 = 85.0, 105.0, 148.0            # как гаснет свет за краем
FEATHER = 44                                     # переход ролика в карту у края кропа
FPS, LOOPS = 24, 6

def main():
    mp, frames_dir, out = sys.argv[1:4]
    check = sys.argv[sys.argv.index("--check") + 1] if "--check" in sys.argv else None
    big = np.asarray(Image.open(mp).convert("RGB").crop((X - ML, Y - MT, X - ML + BW, Y - MT + BH)), dtype=np.float32)
    ref = big[MT:MT + H, ML:ML + W]
    blur3 = lambda a, s: np.stack([ndi.gaussian_filter(a[..., c], s, mode="nearest") for c in range(3)], -1)
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    ref_b, big_soft = blur3(ref, SIG) + EPS, blur3(big, 5)
    yy, xx = np.mgrid[0:BH, 0:BW].astype(np.float32)
    dx = np.maximum(np.maximum(ML - xx, xx - (ML + W - 1)), 0); dy = np.maximum(np.maximum(MT - yy, yy - (MT + H - 1)), 0)
    D = np.hypot(dx, dy)
    fall = (np.exp(-(D / FALL) ** 2) * (1 - ss(CUT0, CUT1, D)))[..., None]
    din = np.minimum(np.minimum(xx - ML, ML + W - 1 - xx), np.minimum(yy - MT, MT + H - 1 - yy))
    A = ss(0, FEATHER, din)[..., None]
    lum = np.array([.299, .587, .114], dtype=np.float32)
    files = sorted(glob.glob(os.path.join(frames_dir, "*.png")))
    def frame(p):
        f = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
        G = np.clip((blur3(f, SIG) + EPS) / ref_b, 0.6, 4.0)
        Gx = blur3(1 + (np.pad(G, ((MT, MB), (ML, MR), (0, 0)), mode="edge") - 1) * fall, 8)
        h = np.clip((Gx @ lum - 1.3) / 2.2, 0, 0.6)[..., None]                     # сильный свет слегка смывает фактуру, как в ролике
        synth = (big * (1 - h) + big_soft * h) * Gx
        o = synth * (1 - A) + np.pad(f, ((MT, MB), (ML, MR), (0, 0)), mode="edge") * A
        return np.clip(o + 0.5, 0, 255).astype(np.uint8)
    if check:
        os.makedirs(check, exist_ok=True)
        for i in (0, 60, 144, 184, 220):
            Image.fromarray(frame(files[i])).save(os.path.join(check, f"{i:04d}.png"))
        return
    one = out + ".one.webm"
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{BW}x{BH}", "-r", str(FPS), "-i", "-",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
        "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "24", "-g", "48", "-row-mt", "1", "-cpu-used", "3", "-an", one], stdin=subprocess.PIPE)
    for p in files: ff.stdin.write(frame(p).tobytes())
    ff.stdin.close(); assert ff.wait() == 0
    lst = out + ".txt"; open(lst, "w").write("".join(f"file '{os.path.abspath(one)}'\n" for _ in range(LOOPS)))
    tmp = out + ".tmp.webm"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", tmp], check=True)
    os.replace(tmp, out); os.remove(lst); os.remove(one)
    # рамка: кольцо чёткой карты по внешнему краю полотна, прячет мягкость кодека
    edge = np.minimum(np.minimum(xx, BW - 1 - xx), np.minimum(yy, BH - 1 - yy))
    a = (1 - ss(6, 46, edge)) * 255
    Image.fromarray(np.dstack([big.astype(np.uint8), a.astype(np.uint8)]), "RGBA").save(os.path.splitext(out)[0].replace("_loop", "_frame") + ".webp", quality=92, method=6)
    print("полотно", BW, BH, "место на карте", X - ML, Y - MT)
main()
