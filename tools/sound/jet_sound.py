"""Звук залпа агрегата: гул из ролика + рёв пламени в средних частотах + немного шипения пара.
Дорожка ролика почти вся ниже 500 Гц, на обычных колонках её не слышно. Форма громкости берётся с неё же, чтобы звук шёл вместе с огнём."""
import subprocess, sys, numpy as np
from scipy import signal
SR = 48000
def load(path, ch=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x)
def lp(x, hz, order=2):
    return signal.sosfiltfilt(signal.butter(order, hz, btype="low", fs=SR, output="sos"), x)
def rms(x): return float(np.sqrt((x ** 2).mean()))
video, steam, out = sys.argv[1], sys.argv[2], sys.argv[3]
rumble = load(video); N = len(rumble); t = np.arange(N) / SR
env = lp(np.abs(rumble), 12); env = np.clip(env / env.max(), 0, 1)
on = int(np.argmax(env > 0.12))                       # миг, когда огонь вырвался
rng = np.random.default_rng(40)
def roar():
    w = rng.standard_normal(N)
    f = np.fft.rfft(w); k = np.fft.rfftfreq(N, 1 / SR); k[0] = 1; pink = np.fft.irfft(f / np.sqrt(k), N)   # розовый шум: плотнее внизу
    body = bp(pink, 140, 900) * 1.0 + bp(pink, 900, 2600) * 0.95
    flut = 1 + 0.38 * (lambda z: z / np.abs(z).max())(lp(rng.standard_normal(N), 16))
    return body * flut * env ** 0.85
L, R = roar(), roar(); mid = (L + R) / 2
roarL, roarR = 0.7 * L + 0.3 * mid, 0.7 * R + 0.3 * mid
# хлопок воспламенения: короткий широкий удар и низкий «вумп»
whoomp = np.zeros(N); n1 = int(0.40 * SR); tt = np.arange(n1) / SR
sweep = np.sin(2 * np.pi * (110 * tt - 75 * tt ** 2)) * np.exp(-tt / 0.13)
crack = bp(rng.standard_normal(n1), 200, 3200) * np.exp(-tt / 0.045)
whoomp[on:on + n1] = (sweep * 0.9 + crack / max(1e-9, np.abs(crack).max()) * 0.6)[: N - on]
# шипение пара: кусок прежнего звука труб, только как воздух поверх рёва
st = load(steam); i0 = int(0.55 * SR); hiss = np.resize(st[i0:i0 + int(1.4 * SR)], N); hiss = bp(hiss, 1800, 7000) * env
k_roar = rms(rumble) / max(1e-9, rms((roarL + roarR) / 2)) * 1.7
k_hiss = rms(rumble) / max(1e-9, rms(hiss)) * 0.22
k_wh = 0.55 * np.abs(rumble).max()
mixL = rumble + roarL * k_roar + hiss * k_hiss + whoomp * k_wh
mixR = rumble + roarR * k_roar + hiss * k_hiss + whoomp * k_wh
fade = np.ones(N); nf = int(0.25 * SR); fade[-nf:] = np.linspace(1, 0, nf) ** 2; fade[: int(0.01 * SR)] = np.linspace(0, 1, int(0.01 * SR))
st2 = np.stack([mixL, mixR], 1) * fade[:, None]
st2 = np.tanh(st2 / np.abs(st2).max() * 2.3) / np.tanh(2.3) * 0.89          # мягкий ограничитель: плотнее и без клиппинга
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libvorbis", "-q:a", "6", out], input=st2.astype(np.float32).tobytes(), check=True)
m = st2.mean(1); sp = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR); tot = sp.sum()
print("огонь с", round(on / SR, 2), "с; пик", round(float(np.abs(st2).max()), 2), "; средняя", round(20 * np.log10(rms(m)), 1), "дБ")
print("по четвертям секунды:", [round(20 * np.log10(rms(m[i:i + 12000]) + 1e-9), 1) for i in range(0, len(m) - 11999, 12000)])
print("доли 20-120, 120-500, 500-2к, 2к-8к, 8к+:", [round(float(sp[(f >= lo) & (f < hi)].sum() / tot), 3) for lo, hi in [(20, 120), (120, 500), (500, 2000), (2000, 8000), (8000, 24000)]])
