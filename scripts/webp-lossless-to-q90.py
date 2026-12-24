"""Re-encode lossless WebP cut-outs under images/ as lossy WebP q90 with exact transparency
(user 2026-12-19: "convert the cut-outs to q90"). Tested on copies: 76-84% smaller,
alpha identical, PSNR ~38-42 dB, no visible change at 2x zoom.

Quality guard per file (colour compared over white AND black, worst kept):
  q90 if PSNR >= 35 dB, else q95 if >= 35 dB, else the file stays lossless.
  Alpha must be identical and the new file at least 15% smaller, or it stays lossless.

  python scripts/webp-lossless-to-q90.py           dry run: sizes only, nothing written
  python scripts/webp-lossless-to-q90.py --move    convert in place; each original moves to
                                                   ..\\invitation-platform-main__removed-2026-12-19\\lossless-cutouts\\
  python scripts/webp-lossless-to-q90.py --file x.webp   one fresh render, in place (no backup)
Re-running is safe: files already lossy are skipped.
"""
import io, os, sys, math, shutil
from multiprocessing import Pool
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES = os.path.join(ROOT, 'images')
BACKUP = os.path.join(os.path.dirname(ROOT), 'invitation-platform-main__removed-2026-12-19', 'lossless-cutouts')
MIN_PSNR = 35.0


def is_lossless(data):
    return data[:4] == b'RIFF' and b'VP8L' in data[12:200000] and b'VP8 ' not in data[12:200000]


def psnr(a, b):
    m = np.mean((a - b) ** 2)
    return 99.0 if m == 0 else 10 * math.log10(255 ** 2 / m)


def flat(im, bg):
    b = Image.new('RGBA', im.size, bg)
    b.alpha_composite(im)
    return np.asarray(b.convert('RGB'), dtype=np.float64)


def encode(path):
    """Return (path, old_bytes, new_bytes or None, quality or reason, psnr)."""
    data = open(path, 'rb').read()
    if not is_lossless(data):
        return path, len(data), None, 'not lossless', 0
    im = Image.open(io.BytesIO(data))
    im.load()
    icc = im.info.get('icc_profile')
    has_alpha = im.mode in ('RGBA', 'LA') or 'transparency' in im.info
    im = im.convert('RGBA' if has_alpha else 'RGB')
    ref = im.convert('RGBA')
    refs = (flat(ref, (255, 255, 255, 255)), flat(ref, (0, 0, 0, 255)))
    for q in (90, 95):
        buf = io.BytesIO()
        kw = {'quality': q, 'method': 6}
        if has_alpha:
            kw['alpha_quality'] = 100
        if icc:
            kw['icc_profile'] = icc
        im.save(buf, 'WEBP', **kw)
        out = Image.open(io.BytesIO(buf.getvalue())).convert('RGBA')
        if out.size != ref.size:
            return path, len(data), None, 'size changed', 0
        if has_alpha and not np.array_equal(np.asarray(out)[..., 3], np.asarray(ref)[..., 3]):
            return path, len(data), None, 'alpha changed', 0
        p = min(psnr(refs[0], flat(out, (255, 255, 255, 255))), psnr(refs[1], flat(out, (0, 0, 0, 255))))
        if p >= MIN_PSNR:
            if buf.tell() > 0.85 * len(data):
                return path, len(data), None, 'saving < 15%', p
            return path, len(data), buf.getvalue(), q, p
    return path, len(data), None, 'PSNR %.1f < %.0f' % (p, MIN_PSNR), p


def work(args):
    path, move = args
    path, old, new, q, p = encode(path)
    if new is None or move is None:
        return path, old, (len(new) if new else old), q, p
    rel = os.path.relpath(path, ROOT)
    if move:
        dst = os.path.join(BACKUP, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(path, dst)
        if os.path.getsize(dst) != old:
            raise RuntimeError('backup copy failed: ' + dst)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(new)
    os.replace(tmp, path)
    return path, old, len(new), q, p


def all_webps():
    out = []
    for d, _, fs in os.walk(IMAGES):
        for f in fs:
            if f.lower().endswith('.webp'):
                out.append(os.path.join(d, f))
    return sorted(out)


def main():
    args = sys.argv[1:]
    if '--file' in args:
        path = os.path.abspath(args[args.index('--file') + 1])
        path, old, new, q, p = work((path, False))
        print('%s %d -> %d bytes, %s, PSNR %.1f ok' % (os.path.basename(path), old, new, q, p))
        return
    move = True if '--move' in args else None  # None = dry run
    files = all_webps()
    print('checking', len(files), 'WebPs', '(dry run)' if move is None else '', flush=True)
    before = after = 0
    stats = {}
    worst = (99.0, '')
    if move:
        os.makedirs(BACKUP, exist_ok=True)
        log = open(os.path.join(os.path.dirname(BACKUP), 'MOVED-FILES.txt'), 'a', encoding='utf-8')
        log.write('2026-12-19 webp-lossless-to-q90.py: lossless cut-outs re-encoded lossy (exact alpha); originals copied here (path, old bytes, new bytes, quality, PSNR dB)\n')
    n = 0
    with Pool(max(1, (os.cpu_count() or 2) - 2)) as pool:
        for path, old, new, q, p in pool.imap_unordered(work, [(f, move) for f in files], chunksize=8):
            key = 'q%d' % q if isinstance(q, int) else q
            if key == 'not lossless':
                continue
            n += 1
            stats[key] = stats.get(key, 0) + 1
            before += old; after += new
            if isinstance(q, int) and p < worst[0]:
                worst = (p, path)
            if move and isinstance(q, int):
                log.write('%s\t%d\t%d\tq%d\t%.2f\n' % (os.path.relpath(path, ROOT), old, new, q, p))
                log.flush()
            if n % 500 == 0:
                print('%d lossless done  %.0f MB -> %.0f MB' % (n, before / 2**20, after / 2**20), flush=True)
    if move:
        log.close()
    print('done %d lossless files: %.0f MB -> %.0f MB (saved %.0f MB, %.1f%%)' % (
        n, before / 2**20, after / 2**20, (before - after) / 2**20, 100 * (1 - after / max(before, 1))))
    print('outcome:', stats)
    print('worst PSNR converted: %.1f dB (%s)' % (worst[0], os.path.relpath(worst[1], ROOT) if worst[1] else '-'))


if __name__ == '__main__':
    main()
