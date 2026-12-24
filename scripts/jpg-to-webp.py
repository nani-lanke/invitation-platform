"""Convert JPG pictures under images/ to WebP quality 85 (user 2026-12-16: "convert all
to WebP q85"). Tested on copies first: ~36-39% smaller, PSNR 40-43 dB, no visible change
at 2x zoom. images/hero/og-image.jpg stays JPG (link previews).

  python scripts/jpg-to-webp.py              convert every images/**/*.jpg, keep originals
  python scripts/jpg-to-webp.py --move       ...and move each original JPG to
                                             ..\\invitation-platform-main__removed-2026-12-16\\jpg-originals\\
  python scripts/jpg-to-webp.py --file x.jpg convert one file (fresh render) and delete the JPG

Prints a summary: files, MB before/after, worst PSNR.
"""
import io, os, sys, math, shutil
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES = os.path.join(ROOT, 'images')
BACKUP = os.path.join(os.path.dirname(ROOT), 'invitation-platform-main__removed-2026-12-16', 'jpg-originals')
KEEP = {os.path.normcase(os.path.join(IMAGES, 'hero', 'og-image.jpg'))}
QUALITY = 85


def convert(src):
    """Write src (.jpg) as .webp next to it; return (src, bytes_before, bytes_after, psnr)."""
    im = ImageOps.exif_transpose(Image.open(src))
    icc = im.info.get('icc_profile')
    if im.mode not in ('RGB', 'L'):
        im = im.convert('RGB')
    buf = io.BytesIO()
    kw = {'quality': QUALITY, 'method': 6}
    if icc:
        kw['icc_profile'] = icc
    im.save(buf, 'WEBP', **kw)
    buf.seek(0)
    a = np.asarray(im.convert('RGB'), dtype=np.float64)
    b = np.asarray(Image.open(buf).convert('RGB'), dtype=np.float64)
    if a.shape != b.shape:
        raise RuntimeError('size changed: ' + src)
    mse = np.mean((a - b) ** 2)
    psnr = 99.0 if mse == 0 else 10 * math.log10(255 ** 2 / mse)
    dest = os.path.splitext(src)[0] + '.webp'
    tmp = dest + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(buf.getvalue())
    os.replace(tmp, dest)
    return src, os.path.getsize(src), len(buf.getvalue()), psnr


def all_jpgs():
    out = []
    for d, _, fs in os.walk(IMAGES):
        for f in fs:
            p = os.path.join(d, f)
            if f.lower().endswith(('.jpg', '.jpeg')) and os.path.normcase(p) not in KEEP:
                out.append(p)
    return sorted(out)


def main():
    args = sys.argv[1:]
    if '--file' in args:
        src = os.path.abspath(args[args.index('--file') + 1])
        s, a, b, p = convert(src)
        os.remove(src)
        print('%s -> .webp %d -> %d bytes, PSNR %.1f ok' % (os.path.basename(s), a, b, p))
        return
    move = '--move' in args
    files = all_jpgs()
    print('converting', len(files), 'JPGs', flush=True)
    before = after = 0
    worst = (99.0, '')
    log = []
    with Pool(max(1, (os.cpu_count() or 2) - 2)) as pool:
        for i, (s, a, b, p) in enumerate(pool.imap_unordered(convert, files, chunksize=8), 1):
            before += a; after += b
            if p < worst[0]:
                worst = (p, s)
            rel = os.path.relpath(s, ROOT)
            log.append('%s\t%d\t%d\t%.2f' % (rel, a, b, p))
            if move:
                dst = os.path.join(BACKUP, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.move(s, dst)
            if i % 500 == 0:
                print('%d/%d  %.0f MB -> %.0f MB' % (i, len(files), before / 2**20, after / 2**20), flush=True)
    if move:
        os.makedirs(BACKUP, exist_ok=True)
        with open(os.path.join(os.path.dirname(BACKUP), 'MOVED-FILES.txt'), 'a', encoding='utf-8') as f:
            f.write('2026-12-16 jpg-to-webp.py: original JPGs converted to WebP q85, moved here (path, bytes jpg, bytes webp, PSNR dB)\n')
            f.write('\n'.join(sorted(log)) + '\n')
    print('done %d files: %.0f MB -> %.0f MB (saved %.1f%%), worst PSNR %.1f dB (%s)' % (
        len(files), before / 2**20, after / 2**20, 100 * (1 - after / max(before, 1)), worst[0], os.path.relpath(worst[1], ROOT) if worst[1] else '-'))


if __name__ == '__main__':
    main()
