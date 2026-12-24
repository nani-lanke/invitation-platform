"""Sharper pictures for Motion Invite story videos ONLY (the website keeps its
small files). Upscales a card's motion art and the video photos with the
local ComfyUI 4x-AnimeSharp model, then saves them at --scale (default 2x)
into a recording-only folder that scripts/record-motion-story.js serves in
place of the site files.

  python scripts/upscale-story-assets.py telugu-pelli [--scale=2]

Writes  D:/backup/instagram-schedule/motion-story-videos/_hq-assets/images/motion/<slug>/
        D:/backup/instagram-schedule/motion-story-videos/<slug>/photos-hq/
Alpha (cut-outs such as couple.webp) is kept: RGB is AI-upscaled, alpha is
resized with Lanczos. Files already done are skipped.
"""
import io, os, sys, time, json, uuid
import requests
from PIL import Image

COMFY = 'http://127.0.0.1:8188'
MODEL = '4x-AnimeSharp.safetensors'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
STORY = os.environ.get('STORY_DIR', 'D:/backup/instagram-schedule/motion-story-videos')   # user 2026-12-20
args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
SLUG = args[0] if args else 'telugu-pelli'
SCALE = float(opts.get('scale', 2))
MAX_SIDE = 2880                     # nothing needs more than a 1440x2560 screen


def upscale_rgb(img):
    buf = io.BytesIO(); img.convert('RGB').save(buf, 'PNG')
    name = 'story-up-' + uuid.uuid4().hex[:8] + '.png'
    r = requests.post(COMFY + '/upload/image', files={'image': (name, buf.getvalue(), 'image/png')},
                      data={'overwrite': 'true'})
    r.raise_for_status()
    up_name = r.json()['name']
    wf = {
        '1': {'class_type': 'LoadImage', 'inputs': {'image': up_name}},
        '2': {'class_type': 'UpscaleModelLoader', 'inputs': {'model_name': MODEL}},
        '3': {'class_type': 'ImageUpscaleWithModel', 'inputs': {'upscale_model': ['2', 0], 'image': ['1', 0]}},
        '4': {'class_type': 'SaveImage', 'inputs': {'images': ['3', 0], 'filename_prefix': 'story-up'}},
    }
    pid = requests.post(COMFY + '/prompt', json={'prompt': wf}).json()['prompt_id']
    for _ in range(600):
        time.sleep(1)
        h = requests.get(COMFY + '/history/' + pid).json().get(pid)
        if h and h.get('outputs'):
            im = h['outputs']['4']['images'][0]
            data = requests.get(COMFY + '/view', params={'filename': im['filename'], 'subfolder': im['subfolder'], 'type': im['type']}).content
            return Image.open(io.BytesIO(data)).convert('RGB')
        if h and h.get('status', {}).get('status_str') == 'error':
            raise RuntimeError(json.dumps(h['status'])[:400])
    raise TimeoutError(pid)


def process(src, dst):
    if os.path.exists(dst):
        return 'skip'
    img = Image.open(src)
    w, h = img.size
    s = min(SCALE, MAX_SIDE / max(w, h))
    if s <= 1.01:
        return 'big enough'
    tw, th = round(w * s), round(h * s)
    big = upscale_rgb(img).resize((tw, th), Image.LANCZOS)
    if img.mode in ('RGBA', 'LA', 'P') and 'A' in img.convert('RGBA').getbands():
        a = img.convert('RGBA').split()[3].resize((tw, th), Image.LANCZOS)
        big = big.convert('RGBA'); big.putalpha(a)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    ext = os.path.splitext(dst)[1].lower()
    if ext == '.webp':
        big.save(dst, 'WEBP', quality=95, method=6)
    elif ext in ('.jpg', '.jpeg'):
        big.convert('RGB').save(dst, 'JPEG', quality=96, subsampling=0)
    else:
        big.save(dst)
    return '%dx%d -> %dx%d' % (w, h, tw, th)


jobs = []
art = os.path.join(ROOT, 'images', 'motion', SLUG)
for f in sorted(os.listdir(art)):
    jobs.append((os.path.join(art, f), os.path.join(STORY, '_hq-assets', 'images', 'motion', SLUG, f)))
photos = os.path.join(STORY, SLUG, 'photos')
if os.path.isdir(photos):
    for f in sorted(os.listdir(photos)):
        jobs.append((os.path.join(photos, f), os.path.join(STORY, SLUG, 'photos-hq', f)))
for i, (src, dst) in enumerate(jobs, 1):
    t = time.time()
    print('[%d/%d] %s: %s (%.0fs)' % (i, len(jobs), os.path.basename(src), process(src, dst), time.time() - t), flush=True)
