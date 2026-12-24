"""Card pictures for wedding cards, cut from each card's own Motion Invite
art (images/motion/<slug>/, never modified) into images/wedding-art/<slug>/:

  venue.webp        the card's default venue photo (4:3, from scene-blessings-l)
  foot.webp         the scenic foot of the card (from scene-path-l)
  bouquet.webp      the corner bouquet (env-flowers cut-out, transparent)
  bg-a.webp         the soft host-page background behind every other section

Small WebP copies keep the card, the host page and the published invite light.
Usage: python scripts/build-wedding-art.py <slug> [<slug> ...]   (or --all)
"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'images', 'motion')
OUT = os.path.join(ROOT, 'images', 'wedding-art')
# The host-page background (the pavilion), behind every other section.
BG = {'a': 'scene-hero-l.webp'}


def cover(im, w, h):
    """Centre-crop to w:h, then resize."""
    r = w / h
    if im.width / im.height > r:
        nw = round(im.height * r); x = (im.width - nw) // 2
        im = im.crop((x, 0, x + nw, im.height))
    else:
        nh = round(im.width / r); y = (im.height - nh) // 2
        im = im.crop((0, y, im.width, y + nh))
    return im.resize((w, h), Image.LANCZOS)


# Tamil Thirumanam keeps its Motion art with its card assets, as motion-<name>.
OWN = {'tamil-thirumanam': (os.path.join(ROOT, 'images', 'invitation-assets', 'tamil-thirumanam'), 'motion-')}


def build(slug):
    src, out = os.path.join(SRC, slug), os.path.join(OUT, slug)
    pre = ''
    if slug in OWN:
        src, pre = OWN[slug]
    if not os.path.isdir(src):
        print('skip (no motion art):', slug); return False
    os.makedirs(out, exist_ok=True)
    made = []
    _join = os.path.join
    def j(d, name):
        return _join(d, pre + name) if d == src else _join(d, name)
    venue = j(src, 'scene-blessings-l.webp')
    if os.path.exists(venue):
        cover(Image.open(venue).convert('RGB'), 640, 480).save(os.path.join(out, 'venue.webp'), 'WEBP', quality=80, method=6)
        made.append('venue')
    path = j(src, 'scene-path-l.webp')
    if os.path.exists(path):
        cover(Image.open(path).convert('RGB'), 900, 420).save(os.path.join(out, 'foot.webp'), 'WEBP', quality=78, method=6)
        made.append('foot')
    for sec, scene in BG.items():
        f = j(src, scene)
        if os.path.exists(f):
            cover(Image.open(f).convert('RGB'), 1440, 810).save(os.path.join(out, 'bg-' + sec + '.webp'), 'WEBP', quality=68, method=6)
            made.append('bg-' + sec)
    # Phones: the tall scene the motion invite shows on mobile.
    fp = j(src, 'scene-hero-p.webp')
    if os.path.exists(fp):
        cover(Image.open(fp).convert('RGB'), 720, 1260).save(os.path.join(out, 'bg-a-p.webp'), 'WEBP', quality=70, method=6)
        made.append('bg-a-p')
    fl = j(src, 'env-flowers.webp')
    if os.path.exists(fl):
        im = Image.open(fl).convert('RGBA')
        box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        if box: im = im.crop(box)
        im.thumbnail((420, 420), Image.LANCZOS)
        im.save(os.path.join(out, 'bouquet.webp'), 'WEBP', quality=82, method=6)
        made.append('bouquet')
    print(slug, ' '.join(made))
    return True


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--all']:
        args = sorted(d for d in os.listdir(SRC) if os.path.isdir(os.path.join(SRC, d)))
    for s in args:
        build(s)
