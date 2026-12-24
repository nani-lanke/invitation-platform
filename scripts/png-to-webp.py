"""Convert the site's PNG pictures to lossless WebP (user 2026-12-13: smaller files,
no quality loss; every new picture is WebP too).

Each PNG is saved as <same name>.webp (lossless, exact: transparent pixels keep their
colour), decoded again and compared pixel by pixel with the PNG; only an identical
result counts. images/logo/ stays PNG (favicons and link previews need PNG).

  python scripts/png-to-webp.py                 convert every PNG under images/ (skips done ones)
  python scripts/png-to-webp.py <file|dir> ...  only these
  python scripts/png-to-webp.py --move          then move each PNG that has a verified WebP
                                                to the backup folder (never deleted)
  python scripts/png-to-webp.py --file a.png    one file, used by the generators after a render
"""
import os, sys, shutil
from multiprocessing import Pool
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
BACKUP = os.path.normpath(os.path.join(ROOT, '..', 'invitation-platform-main__removed-2026-12-09', 'png-originals-2026-12-13'))
SKIP = ('images/logo/',)


def rel(p):
    return os.path.relpath(p, ROOT).replace('\\', '/')


def rgba(im):
    return im.convert('RGBA') if im.mode != 'RGBA' else im


def convert(png):
    """-> (png, status). status: ok | same (already done) | DIFF | ERR ..."""
    webp = png[:-4] + '.webp'
    try:
        if os.path.exists(webp) and os.path.getmtime(webp) >= os.path.getmtime(png):
            return png, 'same'
        src = Image.open(png)
        src.load()
        keep_alpha = src.mode in ('RGBA', 'LA', 'PA') or (src.mode == 'P' and 'transparency' in src.info)
        im = rgba(src) if keep_alpha else src.convert('RGB')
        tmp = webp + '.part'
        im.save(tmp, 'WEBP', lossless=True, exact=True, method=4, quality=100)
        back = Image.open(tmp)
        back.load()
        a, b = (rgba(im), rgba(back))
        if a.size != b.size or a.tobytes() != b.tobytes():
            os.remove(tmp)
            return png, 'DIFF'
        os.replace(tmp, webp)
        return png, 'ok'
    except Exception as e:  # noqa: BLE001
        return png, 'ERR ' + str(e)[:120]


def targets(args):
    out = []
    for a in args or [os.path.join(ROOT, 'images')]:
        a = os.path.abspath(a)
        if os.path.isfile(a):
            out.append(a)
            continue
        for d, _, files in os.walk(a):
            for f in files:
                if f.lower().endswith('.png'):
                    out.append(os.path.join(d, f))
    return [p for p in out if not rel(p).startswith(SKIP)]


def move(pngs):
    moved = 0
    for p in pngs:
        w = p[:-4] + '.webp'
        if not os.path.exists(w):
            continue
        dst = os.path.join(BACKUP, rel(p))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.move(p, dst)
        moved += 1
    print('moved', moved, 'PNG originals to', BACKUP)


def main():
    argv = sys.argv[1:]
    if argv[:1] == ['--file']:
        for p in argv[1:]:
            png, st = convert(os.path.abspath(p))
            if st in ('ok', 'same'):
                os.remove(png)  # a fresh render's temporary PNG, not an original
            print(rel(png), st)
        return
    do_move = '--move' in argv
    paths = targets([a for a in argv if not a.startswith('--')])
    print('PNG files:', len(paths))
    before = sum(os.path.getsize(p) for p in paths)
    bad = []
    with Pool(2) as pool:
        for i, (png, st) in enumerate(pool.imap_unordered(convert, paths, chunksize=8), 1):
            if st not in ('ok', 'same'):
                bad.append((rel(png), st))
            if i % 250 == 0:
                print('  ', i, 'of', len(paths), flush=True)
    after = sum(os.path.getsize(p[:-4] + '.webp') for p in paths if os.path.exists(p[:-4] + '.webp'))
    print('converted, verified pixel-identical: %d of %d' % (len(paths) - len(bad), len(paths)))
    print('size: %.0f MB PNG -> %.0f MB WebP' % (before / 1048576, after / 1048576))
    for b in bad[:20]:
        print('  not converted:', *b)
    if do_move:
        move([p for p in paths if (rel(p), ) not in [(b[0],) for b in bad]])


if __name__ == '__main__':
    main()
