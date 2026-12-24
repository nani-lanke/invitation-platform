"""Original wedding music for Motion Invite story videos (no samples, no
copyrighted tunes): a South Indian "mangala vadyam" feel for Telugu Pelli.

  python scripts/make-story-music.py <out.wav> --dur=40 [--open=1.8] [--seed=7]

- Raga Mohanam (S R G P D) on D, 92 bpm, 8-beat Adi talam cycles.
- Nadaswaram-like reed: additive harmonics with reed formants, vibrato,
  gamaka glides between notes, breath noise.
- Tanpura drone (Pa-Sa-Sa-Sa plucks with jawari buzz) + soft shruti box.
- Thavil-like drum: low pitched stroke + stick clicks; ghungroo shimmer.
- Temple bell at the start, at the envelope tap (--open) and at the end.
- Melody enters after the envelope opens; the last 2.5 s fade out.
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
N = int(DUR * SR) + SR
L = np.zeros(N); R = np.zeros(N)
t_all = np.arange(N) / SR

TONIC = 146.83          # D3
BPM = 92.0
BEAT = 60.0 / BPM
DEG = {'S': 0, 'R': 2, 'G': 4, 'P': 7, 'D': 9}


def hz(note):
    """'G' = middle octave, "S'" upper, 'D.' lower."""
    up = note.count("'"); dn = note.count('.')
    return TONIC * 2 * 2 ** ((DEG[note[0]] + 12 * (up - dn)) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    L[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)


# ---------- temple bell ----------
def bell(f0=520.0, dur=4.5, amp=0.5):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros_like(t)
    for ratio, a, dec in [(1, 1, 1.6), (2.0, .55, 1.1), (2.76, .45, .9), (5.4, .25, .5), (8.93, .12, .3), (0.5, .3, 2.2)]:
        beat = 1 + 0.004 * np.sin(2 * np.pi * 1.3 * t)
        out += a * np.sin(2 * np.pi * f0 * ratio * t * beat) * np.exp(-t / dec)
    out *= np.minimum(1, t / 0.003)
    return amp * out / np.max(np.abs(out))


# ---------- tanpura (Pa Sa Sa Sa, low octave) ----------
def tanpura_pluck(f, dur=2.6, amp=0.16):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros_like(t)
    for k in range(1, 28):
        if f * k > 9000:
            break
        # jawari: upper partials bloom a little after the pluck
        bloom = 1 - np.exp(-t / (0.05 + 0.012 * k))
        a = (1.0 / k ** 0.8) * (0.4 + 0.6 * bloom) * np.exp(-t / (2.2 - 0.04 * k))
        out += a * np.sin(2 * np.pi * f * k * t * (1 + 0.0007 * rng.standard_normal()))
    out *= np.minimum(1, t / 0.006)
    return amp * out / np.max(np.abs(out))


# ---------- reed (nadaswaram-like) ----------
def reed_line(notes, start, amp=0.42):
    """notes = [(note or '-', beats)]; continuous phase, glides, vibrato."""
    total = sum(b for _, b in notes) * BEAT + 0.4
    n = int(total * SR)
    f = np.zeros(n); env = np.zeros(n)
    pos = 0.0; prev = None
    for note, beats in notes:
        d = beats * BEAT
        i0, i1 = int(pos * SR), int((pos + d) * SR)
        if note == '-':
            prev = None
            pos += d
            continue
        target = hz(note)
        seg = np.full(i1 - i0, target)
        glide = int(min(0.09, d * 0.35) * SR)
        if prev is not None and glide > 0:   # gamaka: slide in from the last note
            k = np.linspace(0, 1, glide)
            seg[:glide] = prev * (target / prev) ** (0.5 - 0.5 * np.cos(np.pi * k))
        elif glide > 0:                      # attack: scoop up from below
            k = np.linspace(0, 1, glide)
            seg[:glide] = target * 2 ** ((-0.6 * (1 - k)) / 12)
        f[i0:i1] = seg
        e = np.ones(i1 - i0)
        a = int(0.035 * SR); r = int(0.05 * SR)
        if prev is None:
            e[:a] = np.linspace(0, 1, a)
        nxt_rest = False
        e[-r:] *= np.linspace(1, 0.82, r)  # small dip between tongued notes
        env[i0:i1] = e
        # end-of-phrase release handled by the following rest
        prev = target
        pos += d
    # fill zero f (rests) with last value to keep phase continuous
    last = TONIC * 2
    for i in range(n):
        if f[i] == 0:
            f[i] = last
        else:
            last = f[i]
    # release before rests
    env = np.convolve(env, np.ones(int(0.04 * SR)) / int(0.04 * SR), mode='same')
    t = np.arange(n) / SR
    vib_depth = 0.006 * np.clip((t % 9) / 0.6, 0, 1)
    vib = 1 + vib_depth * np.sin(2 * np.pi * 5.6 * t + 0.4 * np.sin(2 * np.pi * 0.3 * t))
    phase = 2 * np.pi * np.cumsum(f * vib) / SR
    out = np.zeros(n)
    for k in range(1, 30):
        fk = f * k
        # reed spectrum: bright, formants near 1.1 kHz and 2.7 kHz
        form = 1 + 1.6 * np.exp(-((fk - 1100) / 450) ** 2) + 0.9 * np.exp(-((fk - 2700) / 700) ** 2)
        a = form / k ** 0.75 * (fk < 11000)
        out += a * np.sin(k * phase + 0.3 * k)
    breath = bp(rng.standard_normal(n), 1500, 6000) * 0.05
    out = (out / np.max(np.abs(out)) + breath) * env
    out = np.tanh(out * 1.15) / np.tanh(1.15)
    return amp * out, start


# ---------- thavil-like drum ----------
def thavil_low(amp=0.5):
    t = np.arange(int(0.5 * SR)) / SR
    f = 62 + 70 * np.exp(-t / 0.03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.17)
    slap = bp(rng.standard_normal(len(t)), 200, 1800) * np.exp(-t / 0.012) * 0.5
    return amp * (body + slap)


def thavil_click(amp=0.22):
    t = np.arange(int(0.12 * SR)) / SR
    x = bp(rng.standard_normal(len(t)), 2200, 7000) * np.exp(-t / 0.018)
    x += 0.5 * np.sin(2 * np.pi * 1450 * t) * np.exp(-t / 0.03)
    return amp * x / np.max(np.abs(x))


def ghungroo(amp=0.05):
    t = np.arange(int(0.25 * SR)) / SR
    x = bp(rng.standard_normal(len(t)), 6000, 12000) * np.exp(-t / 0.06)
    return amp * x / np.max(np.abs(x))


# ================= arrangement =================
MEL_START = OPEN + 1.9          # hero appears ~1.75 s after the tap
END = DUR - 0.2

# bells: soft at 0, bright at the tap, final at the end
add(bell(700, 4, 0.20), 0.05, -0.3)
add(bell(520, 5, 0.42), OPEN, 0.2)
add(bell(1040, 3, 0.18), OPEN + 0.12, -0.2)

# tanpura drone through the whole piece (Pa Sa' Sa' Sa)
pl = ['P', "S'", "S'", 'S']
tt = 0.3; k = 0
while tt < END:
    note = pl[k % 4]
    f = hz(note.replace("'", '') if "'" in note else note + '.') if note != 'S' else TONIC
    add(tanpura_pluck(f), tt, 0.35 if k % 2 else -0.35)
    tt += BEAT * 0.75; k += 1

# shruti box pad (S P S') swelling in
pad_t = np.arange(N) / SR
pad = sum(np.sin(2 * np.pi * fr * pad_t + ph) * a
          for fr, a, ph in [(TONIC, .5, 0), (TONIC * 1.5, .35, 1), (TONIC * 2, .3, 2), (TONIC * 3, .08, .5)])
pad *= 0.07 * np.clip(pad_t / 3.5, 0, 1) * (1 + 0.15 * np.sin(2 * np.pi * 0.2 * pad_t))
L += pad; R += pad

# melody: Mohanam phrases, 8 beats each
A1 = [('G', 1), ('P', 1), ('D', 1), ("S'", 1), ('D', .5), ('P', .5), ('G', 1), ('R', 1.5), ('-', .5)]
A2 = [('G', 1), ('P', 1), ('D', 1), ('P', .5), ('G', .5), ('R', 1), ('S', 1), ('R', .5), ('G', 1), ('-', .5)]
B1 = [('P', 1), ('D', 1), ("S'", 1), ("R'", 1), ("G'", 1), ("R'", .5), ("S'", .5), ('D', 1.5), ('-', .5)]
B2 = [("S'", .5), ('D', .5), ('P', 1), ('G', 1), ('P', 1), ('G', .5), ('R', .5), ('S', 2.5), ('-', .5)]
C1 = [('S', .5), ('R', .5), ('G', .5), ('P', .5), ('D', .5), ("S'", .5), ('D', .5), ('P', .5), ('G', 1), ('P', 1), ('D', 2)]
C2 = [("S'", .5), ("R'", .5), ("S'", .5), ('D', .5), ('P', .5), ('D', .5), ('P', .5), ('G', .5), ('R', 1), ('G', 1), ('S', 1.5), ('-', .5)]
FIN = [('G', 1), ('R', 1), ('S', 6)]
cycle = 8 * BEAT
order = [A1, A2, B1, B2, C1, C2, A1, B2, B1, C2]
n_cyc = int((END - 8 * BEAT - 0.8 - MEL_START) // cycle)
phrases = order[:max(1, n_cyc)] + [FIN]
line = [x for p in phrases for x in p]
sig, st = reed_line(line, MEL_START)
add(sig, st, 0.05)
# a softer second reed an octave below on the strong phrases (ottu feel)
low = [(n.replace("'", '') if "'" in n else (n + '.' if n != '-' else n), b) for n, b in line]
sig2, _ = reed_line(low, MEL_START, amp=0.13)
add(sig2, MEL_START, -0.15)
mel_end = MEL_START + sum(b for _, b in line) * BEAT

# thavil: adi talam groove from the melody start
LOW = [0, 1.5, 3, 4, 5.5, 6]          # beats of the 8-beat cycle
CLK = [x * .5 for x in range(16)]
bt = MEL_START - BEAT                  # one pickup beat
c = 0
while bt < mel_end - 6 * BEAT:
    for b in LOW:
        add(thavil_low(0.42 if b in (0, 4) else 0.28), bt + b * BEAT, -0.1)
    for b in CLK:
        acc = 0.26 if b % 2 == 0 else 0.14
        add(thavil_click(acc), bt + b * BEAT + 0.004, 0.25)
        add(ghungroo(0.045), bt + b * BEAT, 0.5 if b % 1 else -0.5)
    bt += cycle; c += 1
# closing roll + bell on the final Sa
for i in range(12):
    add(thavil_click(0.12 + 0.02 * i), mel_end - 6 * BEAT + i * BEAT / 4, 0.25)
add(thavil_low(0.5), mel_end - 6 * BEAT + 3 * BEAT)
add(bell(520, 5, 0.32), mel_end - 6 * BEAT + 3 * BEAT, 0)

# ---------- room reverb ----------
ir_t = np.arange(int(1.8 * SR)) / SR
def ir():
    x = rng.standard_normal(len(ir_t)) * np.exp(-ir_t / 0.45)
    x = sosfilt(butter(1, 5000, fs=SR, output='sos'), x)
    x[:int(0.02 * SR)] = 0
    return x / np.sqrt(np.sum(x ** 2))
wetL = fftconvolve(L, ir())[:N]; wetR = fftconvolve(R, ir())[:N]
L = L + 0.28 * wetL; R = R + 0.28 * wetR

# ---------- master ----------
n = int(DUR * SR)
L, R = L[:n], R[:n]
fade = np.ones(n)
fo = int(2.5 * SR)
fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
fade[:int(0.02 * SR)] = np.linspace(0, 1, int(0.02 * SR))
L *= fade; R *= fade
hp = butter(2, 40, btype='high', fs=SR, output='sos')
L = sosfilt(hp, L); R = sosfilt(hp, R)
lp = butter(4, 12500, btype='low', fs=SR, output='sos')   # tame reed/drum fizz
L = sosfilt(lp, L); R = sosfilt(lp, R)
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L = np.tanh(L / peak * 1.2) * 0.89 / np.tanh(1.2); R = np.tanh(R / peak * 1.2) * 0.89 / np.tanh(1.2)
pcm = (np.stack([L, R], 1) * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote', OUT, round(DUR, 1), 's; melody from', round(MEL_START, 2), 's to', round(mel_end, 2), 's')
