/* Motion Invite — Tamil Thirumanam, second style (reel: envelope opening,
   scroll date reveal, functions path). Local FLUX.2 Klein 4B via ComfyUI
   (redesign-100/work/flux.js). Cut-outs are rendered on white and keyed to
   alpha with scripts/key-free.js, like the event icons.
   Usage: node scripts/generate-motion-tamil-assets.js [name ...] */
const fs = require('fs');
const path = require('path');
const { saveWebp, saveWebpPhoto } = require('./save-webp');
const { chromium } = require('playwright');
const { generate } = require('../redesign-100/work/flux');
const { keyFree } = require('./key-free');

const OUT = path.join(__dirname, '..', 'images', 'invitation-assets', 'tamil-thirumanam');
const WHITE = ', the whole object fully visible with a wide empty white margin on every side, not touching the edges of the image, no text, no letters, no watermark, no people, no hands, no cast shadow, isolated on a plain pure white background';
const SCENE = ', photorealistic, rich warm colours, soft cinematic light, no people, no text, no letters, no watermark';

const ASSETS = [
  { name: 'motion-env-paper', w: 1024, h: 1024, seed: 4101, type: 'jpg',
    text: 'Flat top-down texture of rich deep maroon Kanchipuram silk paper with a subtle woven gold zari brocade pattern of tiny paisleys and temple motifs, evenly lit, uniform all over, seamless, no objects, no folds, no text' },
  { name: 'motion-env-flowers', w: 1024, h: 1024, seed: 4102, type: 'cut',
    text: 'A lush round bridal flower cluster seen from the front: deep red roses, bright orange marigolds, white jasmine buds, a pink lotus, glossy dark green leaves, small gold leaves, pearls and gold beads' + WHITE },
  { name: 'motion-env-seal', w: 768, h: 768, seed: 4103, type: 'cut',
    text: 'A single round antique gold wax seal stamp seen straight from the top, a raised ring of lotus petals around the edge and a smooth flat blank empty centre, polished gold with soft highlights' + WHITE },
  { name: 'motion-scroll-paper', w: 768, h: 1024, seed: 4104, type: 'jpg',
    text: 'Flat top-down texture of smooth aged ivory parchment paper with faint warm golden fibres and soft vignette, evenly lit, uniform, no objects, no text, no writing' },
  { name: 'motion-scroll-rod', w: 1344, h: 512, seed: 4105, type: 'cut',
    text: 'A single ornate antique gold scroll roller rod lying perfectly horizontal, a long polished gold cylinder with decorative carved gold finials and small red gemstones at both ends' + WHITE },
  { name: 'motion-fn-haldi', w: 768, h: 768, seed: 4106, type: 'jpg',
    text: 'A Tamil wedding manjal haldi ceremony setting: brass bowls of bright turmeric paste on a low wooden seat, yellow silk drapes, thick orange marigold garlands, banana leaves and brass oil lamps' + SCENE },
  { name: 'motion-fn-mehndi', w: 768, h: 768, seed: 4107, type: 'jpg',
    text: 'An Indian mehndi ceremony lounge: low floor cushions in pink, green and gold, henna cones on a brass tray, strings of marigold and jasmine hanging from above, glowing brass lanterns, evening light' + SCENE },
  { name: 'motion-fn-wedding', w: 768, h: 768, seed: 4108, type: 'jpg',
    text: 'A traditional South Indian Tamil wedding mandapam stage: carved gold pillars, banana trees at the entrance, jasmine and marigold garlands, tall brass kuthuvilakku lamps, a small sacred fire, red and gold silk drapes' + SCENE },
  { name: 'motion-fn-reception', w: 768, h: 768, seed: 4109, type: 'jpg',
    text: 'An Indian wedding reception stage at night: a royal gold and red velvet sofa, a backdrop wall of white and red roses with warm fairy lights, crystal chandeliers, a glowing aisle lined with candles' + SCENE }
];

(async () => {
  const only = process.argv.slice(2);
  const todo = ASSETS.filter(a => !only.length || only.includes(a.name));
  let browser = null, page = null;
  for (const a of todo) {
    const t0 = Date.now();
    const raw = await generate({ prefix: 'MOTION_TA_' + a.name, w: a.w, h: a.h, seed: a.seed, text: a.text });
    if (a.type === 'jpg') {
      if (!page) { browser = await chromium.launch(); page = await browser.newPage(); }
      const jpg = await page.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/jpeg', 0.86);
      }, 'data:image/png;base64,' + fs.readFileSync(raw).toString('base64'));
      saveWebpPhoto(path.join(OUT, a.name + '.webp'), jpg); // WebP q85 (2026-12-16)
    } else {
      if (!page) { browser = await chromium.launch(); page = await browser.newPage(); }
      const k = await page.evaluate(keyFree, ['data:image/png;base64,' + fs.readFileSync(raw).toString('base64'), 0.03]);
      if (!k.png) throw new Error(a.name + ': keying found no subject');
      saveWebp(path.join(OUT, a.name + '.webp'), k.png); // lossless WebP (2026-12-13)
      if (!k.ok) console.log('  note: key check', JSON.stringify({ coverage: k.coverage, touch: k.touch, bgOk: k.bgOk }));
    }
    console.log(a.name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  if (browser) await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
