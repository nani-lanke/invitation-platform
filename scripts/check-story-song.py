"""Cross-check story music (user 2026-12-20): is each track what its card
needs, and does it sit with today's wedding reels?

  python scripts/check-story-song.py <audio-or-video> [...] [--style=chinese --tonic=D]
        [--ref="C:/Users/<you>/Downloads/wedding videos"]

Per file: tempo (onset autocorrelation), key + major/minor (Krumhansl
profiles on pitch classes above 150 Hz; low STFT bins mislabel bass),
scale fit (share of pitch energy inside the style's scale), sub-bass share,
spectral centroid (brightness), loudness (ffmpeg ebur128). With --ref it
also measures the reference reels so the numbers can be compared.
"""
import sys, os, json, glob, subprocess, tempfile, re, importlib.util
import numpy as np
from scipy.signal import stft

SR = 22050
args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
MAJP = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINP = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def load(path):
    tmp = tempfile.mktemp(suffix='.f32')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', tmp], check=True)
    x = np.fromfile(tmp, dtype='<f4'); os.remove(tmp)
    return x


def lufs(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-vn', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='ignore')
    m = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    return float(m[-1]) if m else None


def analyse(path, scale_pcs=None, tonic_pc=None):
    x = load(path)
    f, t, Z = stft(x, SR, nperseg=4096, noverlap=3072)
    M = np.abs(Z)
    # tempo from spectral flux
    flux = np.maximum(0, np.diff(M, axis=1)).sum(0)
    flux = (flux - flux.mean()) / (flux.std() + 1e-9)
    hop = (4096 - 3072) / SR
    ac = np.correlate(flux, flux, 'full')[len(flux) - 1:]
    lags = np.arange(len(ac)) * hop
    ok = (lags > 60 / 180) & (lags < 60 / 60)
    bpm = 60 / lags[ok][np.argmax(ac[ok])]
    # chroma above 150 Hz
    sel = (f > 150) & (f < 5000)
    pc = np.round(12 * np.log2(f[sel] / 261.63)).astype(int) % 12
    chroma = np.zeros(12)
    np.add.at(chroma, pc, (M[sel] ** 2).sum(1))
    chroma /= chroma.sum()
    best = max(((np.corrcoef(np.roll(P, k), chroma)[0, 1], k, mode) for P, mode in ((MAJP, 'major'), (MINP, 'minor')) for k in range(12)))
    r, k, mode = best
    out = dict(file=os.path.basename(path), bpm=round(float(bpm), 1), key=NAMES[k] + ' ' + mode, key_conf=round(float(r), 2))
    if scale_pcs is not None:
        tp = k if tonic_pc is None else tonic_pc
        inside = sum(chroma[(tp + s) % 12] for s in scale_pcs)
        out['scale_fit'] = round(float(inside), 2)
    spec = (M ** 2).sum(1)
    out['sub_bass_%'] = round(float(100 * spec[f < 100].sum() / spec.sum()), 1)
    out['centroid_hz'] = int((f * spec).sum() / spec.sum())
    out['lufs'] = lufs(path)
    return out


if __name__ == '__main__':
    scale = None
    if opts.get('style'):
        spec = importlib.util.spec_from_file_location('song', os.path.join(os.path.dirname(__file__), 'make-story-song.py'))
        src = open(spec.origin, encoding='utf-8').read()
        ns = {}
        exec(src.split('STYLE = args.get')[0].replace('argv = sys.argv[1:]', 'argv = []'), ns)
        scale = ns['STYLES'][opts['style']]['scale']
    tonic = NAMES.index(opts['tonic']) if opts.get('tonic') in NAMES else None
    for p in args:
        print(json.dumps(analyse(p, scale, tonic)))
    if opts.get('ref'):
        for p in sorted(glob.glob(os.path.join(opts['ref'], '*.mp4'))):
            o = analyse(p); o['file'] = 'REF ' + o['file'][:40]; print(json.dumps(o, ensure_ascii=False))
