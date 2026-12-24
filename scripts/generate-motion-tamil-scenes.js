/* Motion Invite — Tamil Thirumanam scene backgrounds (third pass, from the
   reels in Downloads/wedding videos: every screen sits on its own painted
   scene — carved arch, silk drapes, flower clusters, warm glow — and red
   velvet curtains part after the envelope). Maroon + gold, kept to the
   Tamil palette. Each scene has a portrait (phones) and a landscape (wide
   screens) version. Local FLUX.2 Klein 4B via ComfyUI (redesign-100/work/flux.js).
   Usage: node scripts/generate-motion-tamil-scenes.js [name ...]   (name = e.g. scene-hero-p) */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { saveWebpPhoto } = require('./save-webp');
const { generate } = require('../redesign-100/work/flux');

const OUT = path.join(__dirname, '..', 'images', 'invitation-assets', 'tamil-thirumanam');
const LOOK = ', rich deep maroon and antique gold colour palette, warm glowing golden light, soft dreamy cinematic depth of field, luxurious South Indian Tamil wedding decor, painterly photorealistic, no people, no text, no letters, no watermark';
const EMPTY = ', the whole centre of the picture is a calm, dark, softly lit empty space with no objects';

const SCENES = [
  { name: 'scene-envelope', seed: 4201,
    text: 'Close view of flowing deep maroon silk satin drapery in soft elegant folds, thin gold zari border glints, a few scattered red rose petals and jasmine buds, dark vignette edges' },
  { name: 'curtain', seed: 4202,
    text: 'Front view of a pair of closed heavy rich maroon velvet stage curtains filling the entire frame, deep vertical folds, ornate gold zari embroidered trim along the bottom hem, gold tassels, a warm golden spotlight glow, the two curtains meet exactly in the middle, flat front-on' },
  { name: 'scene-hero', seed: 4203,
    text: 'Interior of a grand South Indian temple palace: an ornate carved gold arch frames the top of the picture, maroon silk drapes tied back on both sides, lush clusters of red roses, orange marigolds and white jasmine in the lower corners, small glowing brass oil lamps' + EMPTY },
  { name: 'scene-date', seed: 4204,
    text: 'An ornate palace alcove with a tall carved gold arched niche in maroon walls, strings of white jasmine hanging at the sides, clusters of red roses and marigolds at both lower corners, soft golden glow inside the arch' + EMPTY },
  { name: 'scene-venue', seed: 4205,
    text: 'A Tamil temple mandapam hall at dusk with carved stone pillars on both sides receding into the distance, rows of glowing brass oil lamps on the floor, marigold garlands hanging between pillars, warm haze' + EMPTY },
  { name: 'scene-path', seed: 4206,
    text: 'A dreamy palace garden at dusk seen from slightly above, a glowing golden pathway winding gently through flower beds of red roses and marigolds, glowing lanterns along the way, warm golden bokeh lights, a faint temple silhouette far away on the horizon' + EMPTY },
  { name: 'scene-gallery', seed: 4207,
    text: 'A grand palace hall with gold pillars and maroon velvet drapes, crystal chandeliers glowing above, a round glowing polished gold stage platform at the bottom centre, flower clusters of red roses and jasmine at the sides' + EMPTY },
  { name: 'scene-blessings', seed: 4208,
    text: 'A temple sanctum entrance with a tall carved gold doorway in the far background, tall brass kuthuvilakku lamps glowing on both sides, banana leaves and mango leaf garlands, a white kolam pattern on the floor' + EMPTY },
  { name: 'scene-closing', seed: 4209,
    text: 'Maroon silk drapes softly framing both sides, a carved gold arch at the top, cascading garlands of jasmine and marigold, floating golden bokeh light particles, flower clusters of red roses at the bottom corners' + EMPTY }
];
/* Runs in the page: FLUX sometimes paints black "cinematic" letterbox bars;
   crop any near-black rows/columns at the edges, then save as JPEG. */
async function trimToJpeg(src) {
  const img = new Image(); img.src = src; await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;
  const dark = (x0, y0, dx, dy, n) => { let s = 0; for (let i = 0; i < n; i++) { const k = ((y0 + dy * i) * w + (x0 + dx * i)) * 4; s += px[k] + px[k + 1] + px[k + 2]; } return s / (3 * n) < 14; };
  let t = 0, b = h - 1, l = 0, r = w - 1;
  while (t < h / 8 && dark(0, t, 1, 0, w)) t++;
  while (b > h * 7 / 8 && dark(0, b, 1, 0, w)) b--;
  while (l < w / 8 && dark(l, 0, 0, 1, h)) l++;
  while (r > w * 7 / 8 && dark(r, 0, 0, 1, h)) r--;
  if (t || l || b < h - 1 || r < w - 1) { t += 2; l += l ? 2 : 0; b -= b < h - 1 ? 2 : 0; r -= r < w - 1 ? 2 : 0; }
  const o = document.createElement('canvas'); o.width = r - l + 1; o.height = b - t + 1;
  o.getContext('2d').drawImage(c, l, t, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL('image/jpeg', 0.8);
}
const ORIENT = [{ suffix: '-p', w: 768, h: 1344 }, { suffix: '-l', w: 1344, h: 768 }];

(async () => {
  const args = process.argv.slice(2);
  const trimOnly = args.includes('--trim');   // re-trim files already on disk, no generation
  const only = args.filter(a => a !== '--trim');
  const todo = [];
  SCENES.forEach(s => ORIENT.forEach((o, i) => todo.push({ name: 'motion-' + s.name + o.suffix, w: o.w, h: o.h, seed: s.seed + i * 50, text: s.text + LOOK })));
  const list = todo.filter(a => !only.length || only.some(n => a.name.endsWith(n)));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  if (trimOnly) {
    for (const a of list) {
      const f = path.join(OUT, a.name + '.webp');
      if (!fs.existsSync(f)) continue;
      const jpg = await page.evaluate(trimToJpeg, 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64'));
      saveWebpPhoto(f, jpg);
      console.log('trimmed', a.name);
    }
    await browser.close();
    return;
  }
  for (const a of list) {
    const t0 = Date.now();
    const raw = await generate({ prefix: 'MOTION_TA_' + a.name, w: a.w, h: a.h, seed: a.seed, text: a.text });
    const jpg = await page.evaluate(trimToJpeg, 'data:image/png;base64,' + fs.readFileSync(raw).toString('base64'));
    saveWebpPhoto(path.join(OUT, a.name + '.webp'), jpg); // WebP q85 (2026-12-16)
    console.log(a.name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
