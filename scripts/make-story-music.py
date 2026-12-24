"""Original HAPPY wedding music for Motion Invite story videos. It keeps the
user's reference reels' shape (Downloads/wedding videos: soft plucked intro,
then the beat drops, a sliding flute melody, warm bass), but the user found
the minor-key version sad (2026-12-17), so this one is bright and festive.
No samples, no existing tunes.

  python scripts/make-story-music.py <out.wav> --dur=40 [--open=1.8] [--seed=7]
      [--key=0] [--bpm=104] [--rot=0] [--prog=0]   (daily variety: key shift in
      semitones from D, tempo, melody phrase order, chord order; still major/happy)

  0 .. drop    piano plucks (D major) + pad, chime at the envelope tap
               (--open), a riser into the drop
  drop         (open + 1.9 s, when the names appear) 104 bpm: dholak-style
               drums, kick, claps, tambourine, bouncing bass, off-beat piano
               chords, a lively flute over D - A - Bm - G
  last bar     drums out, flute lands on D, chime, fade
Older styles: scripts/make-story-music-mangala.py (temple).
"""
import sys, wave
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
args = dict(a.lstrip('-').split('=', 1) for a in sys.argv[2:] if '=' in a)
OUT = sys.argv[1]
DUR = float(args.get('dur', 40))
OPEN = float(args.get('open', 1.8))
rng = np.random.default_rng(int(args.get('seed', 7)))
N = int(DUR * SR) + 2 * SR
L = np.zeros(N); R = np.zeros(N)

BPM = float(args.get('bpm', 104))
BEAT = 60.0 / BPM
BAR = 4 * BEAT
K = 2 ** (int(args.get('key', 0)) / 12)          # transpose everything tonal
D4 = 293.66 * K
def hz(semi, base=D4): return base * 2 ** (semi / 12)

# D  A  Bm  G  (bass root semitones from D4, chord tones)
CHORDS = [(0, [0, 4, 7]), (-5, [-5, -1, 2]), (-3, [-3, 0, 4]), (-7, [-7, -3, 0])]
# --prog=1: I-vi-IV-V, --prog=2: I-IV-vi-V (all major-key, happy)
PROGS = [[0, 1, 2, 3], [0, 2, 3, 1], [0, 3, 2, 1]]
CHORDS = [CHORDS[i] for i in PROGS[int(args.get('prog', 0)) % 3]]


def add(sig, start, pan=0.0, gain=1.0, bus=None):
    i = int(start * SR)
    if i >= N or i + len(sig) <= 0:
        return
    if i < 0:
        sig = sig[-i:]; i = 0
    sig = sig[: N - i] * gain
    tl, tr = (L, R) if bus is None else bus
    tl[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    tr[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)


def tt(d): return np.arange(int(d * SR)) / SR


# ---------- instruments ----------
def piano(f, dur=3.0, amp=0.2):
    t = tt(dur); out = np.zeros_like(t)
    B = 0.0004
    for k in range(1, 14):
        fk = f * k * np.sqrt(1 + B * k * k)
        if fk > 7000: break
        out += (1 / k ** 1.1) * np.sin(2 * np.pi * fk * t) * np.exp(-t * (0.9 + 0.35 * k))
    out += filt(rng.standard_normal(len(t)), 'band', [800, 3000]) * np.exp(-t / 0.01) * 0.15
    out *= np.minimum(1, t / 0.004)
    return amp * out / np.max(np.abs(out))


def pad(freqs, dur, amp=0.06):
    t = tt(dur); out = np.zeros_like(t)
    for f in freqs:
        for det in (-0.006, 0, 0.0055):
            ph = rng.uniform(0, 6.28)
            for k in range(1, 12):
                if f * k > 3200: break
                out += np.sin(2 * np.pi * f * (1 + det) * k * t + ph * k) / k
    a = int(min(0.9, dur / 3) * SR); r = int(min(1.0, dur / 3) * SR)
    env = np.ones(len(t)); env[:a] = np.linspace(0, 1, a) ** 2; env[-r:] *= np.linspace(1, 0, r)
    out = filt(out, 'low', 1600, 2) * env
    return amp * out / (np.max(np.abs(out)) + 1e-9)


def kick(amp=0.9):
    t = tt(0.45)
    f = 45 + 110 * np.exp(-t / 0.035)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    click = filt(rng.standard_normal(len(t)), 'band', [1500, 5000]) * np.exp(-t / 0.004) * 0.25
    return amp * (body + click)


def bass808(f, dur, amp=0.40):
    t = tt(dur)
    fr = f * (1 + 0.5 * np.exp(-t / 0.02))      # small pitch drop on the hit
    x = np.sin(2 * np.pi * np.cumsum(fr) / SR)
    x = np.tanh(2.2 * x) / np.tanh(2.2)          # harmonics so phones hear it
    env = np.exp(-t / 1.1) * np.minimum(1, t / 0.005)
    env[-int(0.06 * SR):] *= np.linspace(1, 0, int(0.06 * SR))
    return amp * x * env


def clap(amp=0.28):
    t = tt(0.35)
    n = filt(rng.standard_normal(len(t)), 'band', [900, 4500])
    env = np.zeros_like(t)
    for d in (0, 0.011, 0.022):
        env += np.exp(-np.maximum(0, t - d) / 0.012) * (t >= d)
    env += 0.5 * np.exp(-t / 0.12)
    return amp * n * env / np.max(np.abs(n * env))


def hat(amp=0.06, open_=False):
    t = tt(0.3 if open_ else 0.07)
    x = filt(rng.standard_normal(len(t)), 'band', [6000, 10000]) * np.exp(-t / (0.09 if open_ else 0.018))
    return amp * x / np.max(np.abs(x))


def chime(f=880, amp=0.25, dur=3.5):
    t = tt(dur); out = np.zeros_like(t)
    for r_, a, d in [(1, 1, 1.4), (2.0, .4, .8), (3.0, .2, .5), (4.2, .12, .3)]:
        out += a * np.sin(2 * np.pi * f * r_ * t) * np.exp(-t / d)
    return amp * out * np.minimum(1, t / 0.002) / np.max(np.abs(out))


def riser(dur, amp=0.12):
    t = tt(dur)
    x = rng.standard_normal(len(t))
    # sweep a band upwards
    out = np.zeros_like(t); seg = int(0.05 * SR)
    for i in range(0, len(t), seg):
        p = i / len(t); c = 400 * (12 ** p)
        out[i:i + seg] = filt(x[i:i + seg + 2000], 'band', [c * 0.7, min(c * 1.4, 15000)])[:len(out[i:i + seg])]
    return amp * out * (t / dur) ** 2


def flute(notes, amp=0.32):
    """Bansuri-like: soft harmonics, breath, delayed vibrato, meend glides."""
    total = sum(b for _, b in notes) * BEAT + 0.6
    n = int(total * SR)
    f = np.zeros(n); env = np.zeros(n); vib_on = np.zeros(n)
    pos = 0.0; prev = None
    for semi, beats in notes:
        d = beats * BEAT; i0, i1 = int(pos * SR), int((pos + d) * SR)
        if semi is None:
            prev = None; pos += d; continue
        tgt = hz(semi + 12)                     # flute octave around D5
        seg = np.full(i1 - i0, tgt)
        g = int(min(0.045, d * 0.2) * SR)
        if prev is not None and g > 0:
            k = np.linspace(0, 1, g)
            seg[:g] = prev * (tgt / prev) ** (0.5 - 0.5 * np.cos(np.pi * k))
        f[i0:i1] = seg
        e = np.ones(i1 - i0)
        if prev is None:
            a = int(0.04 * SR); e[:a] = np.linspace(0, 1, a) ** 1.5
        else:                                   # tongued: a quick dip
            a = int(0.03 * SR); e[:a] = np.linspace(0.5, 1, a)
        env[i0:i1] = e
        # vibrato only on notes longer than a beat, after 0.25 s
        if d > BEAT * 0.9:
            ramp = np.clip((np.arange(i1 - i0) / SR - 0.25) / 0.4, 0, 1)
            vib_on[i0:i1] = ramp
        prev = tgt; pos += d
    last = hz(12)
    for i in range(n):
        if f[i] == 0: f[i] = last
        else: last = f[i]
    w = int(0.015 * SR)
    env = np.convolve(env, np.ones(w) / w, mode='same')
    t = np.arange(n) / SR
    fv = f * (1 + 0.007 * vib_on * np.sin(2 * np.pi * 5.2 * t))
    ph = 2 * np.pi * np.cumsum(fv) / SR
    tone = np.sin(ph) + 0.32 * np.sin(2 * ph + 0.3) + 0.11 * np.sin(3 * ph + 1) + 0.04 * np.sin(4 * ph)
    breath = filt(rng.standard_normal(n), 'band', [1800, 5500]) * 0.07
    swell = 1 + 0.12 * vib_on * np.sin(2 * np.pi * 5.2 * t + 0.5)
    out = (tone / 1.4 + breath * (0.6 + 0.4 * env)) * env * swell
    return amp * out


def dholak_low(amp=0.5):
    """Bayan 'dha/ge': round low stroke with the typical upward bend."""
    t = tt(0.4)
    f = (110 + 36.8 * (1 - np.exp(-t / 0.08))) * K      # A2 bending up to D3
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16)
    x += filt(rng.standard_normal(len(t)), 'band', [150, 900]) * np.exp(-t / 0.01) * 0.3
    return amp * x / np.max(np.abs(x))


def dholak_high(amp=0.3):
    """Dayan 'na/tin': bright ringing slap."""
    t = tt(0.25)
    x = np.sin(2 * np.pi * 440 * K * t) * np.exp(-t / 0.07) + 0.5 * np.sin(2 * np.pi * 1174.7 * K * t) * np.exp(-t / 0.03)
    x += filt(rng.standard_normal(len(t)), 'band', [1500, 6000]) * np.exp(-t / 0.006) * 0.6
    return amp * x / np.max(np.abs(x))


def tamb(amp=0.05):
    t = tt(0.12)
    x = filt(rng.standard_normal(len(t)), 'band', [5000, 11000]) * np.exp(-t / 0.035)
    x *= 1 + 0.6 * np.sin(2 * np.pi * 7400 * t)
    return amp * x / np.max(np.abs(x))


def pluck_bass(f, dur, amp=0.4):
    t = tt(dur)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    env = np.exp(-t / 0.22) * np.minimum(1, t / 0.004)
    env[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return amp * x * env


# ================= arrangement =================
DROP = OPEN + 1.9
END = DUR
bars = max(2, int((END - DROP - 1.4) // BAR))      # bars after the drop, last = outro
groove_bars = bars - 1
music_end = DROP + bars * BAR

# intro: bright pad + rising piano arpeggio into the drop
add(pad([hz(c, 146.83 * K) for c in [0, 4, 7, 12]], DROP + 0.3, 0.045), 0.0, 0)
arp = [0, 4, 7, 12, 16, 12, 7, 4]
k = 0; t0 = 0.15
while t0 < DROP - 0.1:
    add(piano(hz(arp[k % len(arp)] + 12), 1.8, 0.14), t0, 0.25 if k % 2 else -0.25)
    t0 += BEAT / 2; k += 1
add(chime(1174.7 * K, 0.22), OPEN, 0.2)
add(chime(1760 * K, 0.12), OPEN + 0.09, -0.2)
add(riser(1.4, 0.09), DROP - 1.4, 0)
for i in range(4):                                  # dholak pickup into the drop
    add(dholak_high(0.18 + 0.05 * i), DROP - BEAT + i * BEAT / 4, 0.15)

for b in range(bars):
    st = DROP + b * BAR
    root, tones = CHORDS[b % 4]
    last = b == bars - 1
    if last:
        root, tones = 0, [0, 4, 7]
    add(pad([hz(c, 146.83 * K) for c in tones + [tones[0] + 12]], BAR + 0.5, 0.06), st, 0)
    if last:
        for j, c in enumerate([0, 4, 7, 12, 16]):
            add(piano(hz(c + 12), 3, 0.12), st + j * 0.06, 0.2 if j % 2 else -0.2)
        add(piano(hz(-12), 3.5, 0.18), st, 0)
        add(chime(1174.7 * K, 0.2), st, 0); add(chime(1480 * K, 0.1), st + 0.08, 0.2)
        add(dholak_low(0.5), st, 0); add(kick(0.7), st, 0)
        continue
    # off-beat staccato piano chords (the happy "skank")
    for h in range(4):
        for j, c in enumerate(tones):
            add(piano(hz(c + 12), 0.35, 0.07), st + (h + 0.5) * BEAT + j * 0.004, 0.3)
    # bouncing octave bass on eighths
    bf = hz(root - 12, 146.83 * K / 2 * 2)               # around D2..A2
    for e in range(8):
        f = bf * (2 if e % 2 else 1)
        add(pluck_bass(f, BEAT * 0.48, 0.30 if e % 2 else 0.40), st + e * BEAT / 2, 0)
    # kick on every beat (light), claps on 2 and 4
    for q in range(4):
        add(kick(0.55 if q % 2 else 0.7), st + q * BEAT, 0)
    add(clap(0.26), st + BEAT, 0.05); add(clap(0.26), st + 3 * BEAT, -0.05)
    # dholak: dha . na ti | na ge dhin na  (kaherva-like, bouncy)
    for pos, kind, a in [(0, 'L', .45), (1, 'H', .26), (1.5, 'H', .16), (1.75, 'L', .3),
                         (2, 'H', .26), (2.5, 'L', .35), (3, 'L', .4), (3.5, 'H', .22)]:
        add((dholak_low if kind == 'L' else dholak_high)(a), st + pos * BEAT, -0.2 if kind == 'L' else 0.2)
    for x in range(16):
        add(tamb(0.06 if x % 4 == 2 else 0.035), st + x * BEAT / 4, 0.45)

# flute melody: two-bar phrases (semitones from D, flute plays an octave up)
PH = [
    [(4, .5), (7, .5), (12, 1), (11, .5), (9, .5), (7, 1),   (2, .5), (4, .5), (7, 1), (5, .5), (4, .5), (2, 1)],
    [(4, .5), (9, .5), (12, 1), (11, .5), (12, .5), (14, 1), (12, .5), (9, .5), (7, 1), (9, 1.5), (None, .5)],
    [(7, .5), (7, .5), (9, .5), (7, .5), (12, 1), (16, 1),   (14, 1), (11, .5), (9, .5), (14, 1.5), (None, .5)],
    [(12, .5), (11, .5), (9, 1), (4, .5), (9, .5), (12, 1),  (9, .5), (7, .5), (5, .5), (2, .5), (0, 1.5), (None, .5)],
]
mel = []
for p in range(groove_bars // 2):
    mel += PH[(p + int(args.get('rot', 0))) % 4]
if groove_bars % 2:
    mel += [(7, 1), (4, 1), (0, 1.5), (None, .5)]
mel += [(12, 4)]
add(flute(mel, 0.34), DROP, -0.05)
add(filt(flute(mel, 0.08), 'low', 5000), DROP + BEAT * 0.75, 0.4)   # echo

# ---------- reverb ----------
def ir(dec=0.8, d=2.6):
    t = tt(d)
    x = rng.standard_normal(len(t)) * np.exp(-t / dec)
    x = filt(x, 'low', 4500, 1); x[:int(0.025 * SR)] = 0
    return x / np.sqrt(np.sum(x ** 2))
L = L + 0.22 * fftconvolve(L, ir())[:N]
R = R + 0.22 * fftconvolve(R, ir())[:N]

# ---------- master: warm and dark like the references ----------
n = int(DUR * SR)
L, R = L[:n], R[:n]
for fn in (lambda x: filt(x, 'high', 28), lambda x: filt(x, 'low', 12500, 4)):
    L, R = fn(L), fn(R)
fade = np.ones(n)
fo = int(min(2.5, max(1.0, DUR - music_end + 2.0)) * SR)
fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
L *= fade; R *= fade
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L = np.tanh(L / peak * 1.5) * 0.89 / np.tanh(1.5); R = np.tanh(R / peak * 1.5) * 0.89 / np.tanh(1.5)
pcm = (np.stack([L, R], 1) * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote', OUT, round(DUR, 1), 's; drop at', round(DROP, 2), 's;', bars, 'bars; music ends', round(music_end, 2), 's')
