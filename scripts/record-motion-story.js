/* Record a card's Motion Invite as a 1080x1920 Instagram Story video.

   node scripts/record-motion-story.js telugu-pelli [--out=<folder>] [--slow=4] [--tag=v2]

   - Serves the site locally, opens motion.html at 360x640 CSS px (DPR 3 =
     1080x1920) with sample data for the card (window.MI_DATA).
   - Slows page time by --slow (timers, rAF, Date, CSS/Web animations), records
     full-resolution CDP screenshots, then speeds the result back up with ffmpeg, so the
     video stays smooth even when the laptop captures only ~10 fps.
   - Drives it like a guest: tap the envelope, watch the hero, then each screen
     (tap the Save the Date reveal), slowly scrolling through tall screens.
   - <out>/photos: main.* = main photo, the rest (up to 8) = Moments; music is original,
     made by scripts/make-story-music.py (--music=off to skip).
   - Any card without a DATA entry: its own wording is read from the editor
     (create.html?template=<slug>, IH.editorDraft) and storyData() applies the
     story rules (Groom/Bride, Home / Village address, full programme).
   - --name="Card Name" writes "<Card Name>.mp4"; --music-args="--key=2 --bpm=108"
     varies the music (see make-story-music.py); --photos=<dir> shares photos.
   - Writes <slug>-story.mp4 and, when over 59 s, <slug>-story-part-N.mp4
     clips of at most 59 s for Stories. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const slug = args.find(a => !a.startsWith('--')) || 'telugu-pelli';
const opt = k => { const a = args.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : null; };
const SLOW = +(opt('slow') || 6);   /* page runs SLOW x slower; it is paused during each shot */
/* Quality (user 2026-12-17 "HD"): DPR 3 = native 1080x1920 screenshots
   (JPEG q98), x264 CRF 12. --dpr=4 renders 1440x2560 and downscales. */
/* --viewport=768x1365 (user 2026-12-25 "tab view"): a tablet-width page, still rendered to 1080 px wide. */
const [VW, VH] = (opt('viewport') || '360x640').split('x').map(Number);
/* --viewport=1440x810 (user 2026-12-25 "laptop"): a landscape page renders to 1920x1080 (or --size=WxH). */
const [OW, OH] = (opt('size') || (VW > VH ? '1920x1080' : '1080x1920')).split('x').map(Number);
const DPR = +(opt('dpr') || OW / VW);
const CRF = opt('crf') || '12';
/* Videos live on D: (user 2026-12-20: move to D:\backup\instagram-schedule). */
const STORIES = process.env.STORY_DIR || 'D:/backup/instagram-schedule/motion-story-videos';
const OUT = path.resolve(opt('out') || path.join(STORIES, slug));
const FPS = 30;
/* --page=host (user 2026-12-25): the host page (host.html, the invite's website) instead of the Motion Invite. */
const HOST = opt('page') === 'host';
/* --page=card (user 2026-12-25): the invitation card alone (card.html). */
const CARD = opt('page') === 'card';
const FFMPEG = opt('ffmpeg') || 'ffmpeg';
/* Moments photos: --photos=<dir> or <out>/photos (served at /__photos/). */
const PHOTOS = path.resolve(opt('photos') || path.join(OUT, 'photos'));
const MUSIC = opt('music') !== 'off';
const HQ = opt('hq-assets') !== 'off';
const HQ_ASSETS = path.resolve(path.join(OUT, '..', '_hq-assets'));
const hqServed = new Set();

/* Sample wording per card (keep it regional). */
const DATA = {
  'telugu-pelli': {
    eventType: 'wedding',
    template: 'telugu-pelli',
    additionalTitle: 'SHUBHAMASTU\nWith the divine blessings of Lord Venkateswara',
    additionalSubtitle: 'A SACRED BEGINNING\nWe request your gracious presence at the wedding of',
    /* No real names in marketing videos (user 2026-12-17): site sample wording. */
    groomName: 'Groom',
    brideName: 'Bride',
    groomParents: 'Groom’s Parents',
    brideParents: 'Bride’s Parents',
    date: '2027-02-18', time: '10:30',
    /* No real address either (user 2026-12-17). */
    venue: 'Home',
    address: 'Village, Mandal, District, State',
    message: 'Please join us with your family and bless the couple on this auspicious day.\nYour presence will make the celebration complete.',
    haldiEnabled: true, haldiTime: '09:00',
    mehndiEnabled: true, mehndiTime: '17:00',
    ceremonyEnabled: true, ceremonyTime: '10:30',
    receptionEnabled: true, receptionTime: '19:00',
    showCountdown: true, showMaps: true, showGallery: true, showBlessings: true,
    gallery: ['fn-wedding', 'fn-haldi', 'fn-mehndi', 'fn-reception', 'scene-venue-p', 'scene-hero-p']
      .map(f => 'images/motion/telugu-pelli/' + f + '.webp')
  }
};

/* Story rules for any card (user 2026-12-17/20): no real names or address,
   the card's own wording from the editor, every function of its category. */
const ANNIV_YEARS = [[/golden/i, 50], [/silver/i, 25], [/ruby/i, 40], [/pearl/i, 30], [/diamond/i, 60], [/emerald/i, 55], [/sapphire/i, 45]];
function storyData(d, name) {
  ['previewMode', 'plan', 'hostingPayment', 'hostedAt', 'emailStatus', 'step', 'updatedAt', 'publishedAt', 'music', 'musicFile'].forEach(k => delete d[k]);
  /* Generic venue only (no real place); "Home" unless the occasion is held elsewhere. */
  d.venue = { corporate: 'Conference Hall', 'school-events': 'School Auditorium', 'college-events': 'College Auditorium',
    'community-events': 'Community Hall', graduation: 'Convocation Hall' }[d.eventType] || 'Home';
  d.address = 'Village, Mandal, District, State';
  d.date = '2027-05-20';
  /* Four programme slots per occasion (motion-invite.js eventsOf names them per category). */
  const T = {
    wedding: { haldi: '09:00', mehndi: '17:00', ceremony: '10:30', reception: '19:00' },
    engagement: { ceremony: '11:00', reception: '13:00' },
    reception: { ceremony: '18:30', reception: '20:00' },
    anniversary: { haldi: '18:30', mehndi: '19:30', ceremony: '20:00', reception: '21:00' },
    birthday: { haldi: '17:00', mehndi: '17:45', ceremony: '19:00', reception: '20:00' },
    'baby-shower': { haldi: '10:00', mehndi: '11:00', ceremony: '13:00', reception: '14:00' },
    'naming-ceremony': { haldi: '09:00', mehndi: '10:30', ceremony: '11:30', reception: '12:30' },
    'house-warming': { haldi: '07:00', mehndi: '10:00', ceremony: '12:30', reception: '18:00' },
    festival: { haldi: '18:00', mehndi: '19:00', ceremony: '20:00', reception: '21:00' },
    graduation: { haldi: '10:00', mehndi: '12:00', ceremony: '13:00', reception: '19:00' },
    retirement: { haldi: '17:30', mehndi: '18:00', ceremony: '19:30', reception: '20:30' },
    farewell: { haldi: '17:30', mehndi: '18:00', ceremony: '19:30', reception: '20:30' },
    corporate: { haldi: '09:00', mehndi: '10:00', ceremony: '12:30', reception: '13:30' },
    'school-events': { haldi: '09:30', mehndi: '10:00', ceremony: '11:30', reception: '12:30' },
    'college-events': { haldi: '10:00', mehndi: '11:00', ceremony: '15:00', reception: '19:00' },
    party: { haldi: '19:00', mehndi: '19:30', ceremony: '21:00', reception: '22:00' },
    'community-events': { haldi: '09:00', mehndi: '09:30', ceremony: '11:00', reception: '13:00' }
  }[d.eventType] || {};
  d.time = (/^(wedding|engagement|reception|anniversary)$/.test(d.eventType) ? T.ceremony : T.haldi) || '18:30';   /* start time */
  for (const k of ['haldi', 'mehndi', 'ceremony', 'reception']) {
    d[k + 'Enabled'] = !!T[k];
    if (T[k]) d[k + 'Time'] = T[k];
  }
  if (d.eventType === 'anniversary') {
    const y = ANNIV_YEARS.find(([re]) => re.test(name || ''));
    if (y) d.years = String(y[1]);
  } else if (d.eventType === 'birthday') {
    /* Milestone cards show their own age ("60th Birthday" → Turning 60). */
    const n = /first birthday/i.test(name || '') ? 1 : +(((name || '').match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/) || [])[1] || 0);
    if (n) d.years = String(n);
  } else if (/^(wedding|engagement|reception)$/.test(d.eventType)) {
    d.groomName = 'Groom'; d.brideName = 'Bride';
    d.groomParents = d.groomParents || 'Groom’s Parents'; d.brideParents = d.brideParents || 'Bride’s Parents';
  }
  d.showCountdown = d.showMaps = d.showGallery = d.showBlessings = true;
  return d;
}
async function editorData(slug) {
  const srv = await serve();
  const b = await chromium.launch();
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:' + srv.address().port + '/create.html?template=' + slug, { waitUntil: 'load' });
  await p.waitForFunction(() => window.IH && IH.editorDraft && IH.editorDraft() && IH.editorDraft().template, null, { timeout: 120000 });
  const d = await p.evaluate(() => JSON.parse(JSON.stringify(IH.editorDraft())));
  const name = await p.evaluate(s => (IH.data.getTemplate(s) || {}).name || '', slug);
  await b.close(); srv.close();
  if (d.template !== slug) throw new Error('Editor did not open ' + slug + ' (got ' + d.template + ')');
  return storyData(d, name);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const u = decodeURIComponent(req.url.split(/[?#]/)[0]);
      const base = u.startsWith('/__photos/') ? PHOTOS : ROOT;
      const rel = u.replace(/^\/__photos\//, '/');
      let p = path.join(base, rel);
      /* Sharper AI-upscaled copies (scripts/upscale-story-assets.py), recording only. */
      if (HQ) {
        const hq = base === PHOTOS ? path.join(PHOTOS + '-hq', rel) : path.join(HQ_ASSETS, rel);
        if (fs.existsSync(hq) && !fs.statSync(hq).isDirectory()) { p = hq; hqServed.add(rel); }
      }
      if (!p.startsWith(base) && !p.startsWith(HQ_ASSETS) && !p.startsWith(PHOTOS + '-hq') || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

/* Runs before the page: page time runs SLOW times slower than real time. */
function slowTime(S) {
  /* Virtual page clock (2026-12-23, "some videos are stuck"): runs S times
     slower than real time and STOPS while a frame is captured
     (__pauseClock / __resumeClock, with CSS animations paused through CDP),
     so frames are evenly spaced however long a screenshot takes on a busy PC.
     Timers fire on this clock too. */
  const rNow = performance.now.bind(performance), t0 = rNow();
  let vBase = t0, rBase = t0, paused = false;
  const vnow = () => paused ? vBase : vBase + (rNow() - rBase) / S;
  window.__pauseClock = () => { if (!paused) { vBase = vnow(); paused = true; } return vBase; };
  window.__resumeClock = () => { if (paused) { rBase = rNow(); paused = false; } };
  performance.now = vnow;
  const OD = Date, d0 = OD.now();
  function D(...a) {
    if (!(this instanceof D)) return new OD(D.now()).toString();
    return a.length ? new OD(...a) : new OD(D.now());
  }
  D.prototype = OD.prototype; D.now = () => d0 + (vnow() - t0); D.UTC = OD.UTC; D.parse = OD.parse;
  window.Date = D;
  const si = window.setInterval.bind(window), raf = window.requestAnimationFrame.bind(window);
  const timers = new Map();
  let tid = 1;
  si(() => {
    const now = vnow();
    for (const [id, t] of timers) {
      if (t.due > now) continue;
      if (t.every) t.due = Math.max(t.due + t.every, now); else timers.delete(id);
      try { t.f(...t.a); } catch (e) { console.error(e); }
    }
  }, 4);
  const fn = f => typeof f === 'function' ? f : () => (0, eval)(String(f));
  window.setTimeout = (f, ms, ...a) => { const id = tid++; timers.set(id, { f: fn(f), due: vnow() + (+ms || 0), a }); return id; };
  window.setInterval = (f, ms, ...a) => { const id = tid++, every = Math.max(4, +ms || 0); timers.set(id, { f: fn(f), due: vnow() + every, every, a }); return id; };
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
  window.requestAnimationFrame = cb => raf(() => cb(vnow()));
  /* Recording only: no snap, no pager/dots chrome. */
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = 'html,body{scroll-snap-type:none!important;scroll-behavior:auto!important}' +
      '.mi-pager,.mi-dots,[data-mi-replay],[data-mi-auto]{display:none!important}::-webkit-scrollbar{display:none}';
    document.head.appendChild(s);
  });
  /* Eased scroll on page time (so it is slowed too). */
  window.__storyScroll = (y, ms) => new Promise(done => {
    const y0 = scrollY, t = performance.now();
    const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    (function step() {
      const p = Math.min(1, (performance.now() - t) / ms);
      /* __hold: a frame is being captured; moving now would offset it. */
      if (!window.__hold) scrollTo(0, y0 + (y - y0) * ease(p));
      if (p < 1 || window.__hold) requestAnimationFrame(step); else done();
    })();
  });
}

(async () => {
  const data = DATA[slug] || await editorData(slug);
  fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(PHOTOS)) {
    /* main.* = the main (hero) photo; the rest (up to 8) = Moments. */
    const all = fs.readdirSync(PHOTOS).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    const main = all.find(f => /^main\./i.test(f));
    if (main) data.photo = '/__photos/' + encodeURIComponent(main);
    const pics = all.filter(f => f !== main).slice(0, 8);
    if (pics.length) data.gallery = pics.map(f => '/__photos/' + encodeURIComponent(f));
  }
  const frameDir = path.join(OUT, '_frames-' + slug);
  fs.rmSync(frameDir, { recursive: true, force: true });
  fs.mkdirSync(frameDir);

  const srv = await serve();
  const url = 'http://127.0.0.1:' + srv.address().port + (HOST ? '/host.html' : CARD ? '/card.html' : '/motion.html#noauto');   // the recorder scrolls by itself
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, isMobile: VW < 1024, hasTouch: VW < 1024 });
  await ctx.addInitScript(d => { window.MI_DATA = d; }, data);
  /* host.html reads the editor's draft from its opener (see host.html). */
  if (HOST || CARD) await ctx.addInitScript(d => { try { window.opener = { IH: { editorDraft: () => d } }; } catch (e) {} }, data);
  await ctx.addInitScript(slowTime, SLOW);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);   /* busy PC: a slow page is not a failure */
  const cdp = await ctx.newCDPSession(page);
  await page.goto(url, { waitUntil: 'networkidle' });
  if (HOST || CARD) {
    /* host.html / card.html build the page themselves: wait for it, its fonts and every image. */
    const dbg = m => args.includes('--debug') && console.error(new Date().toISOString().slice(11, 19), m);
    dbg('goto done');
    await page.waitForSelector(CARD ? '#card-root .invitation' : '.site-hero');
    dbg('hero');
    await page.addStyleTag({ content: 'html,body{scroll-behavior:auto!important}::-webkit-scrollbar{display:none}' });
    /* Lazy images would only load when scrolled to (and pop in on camera): load them all now. */
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager'; }));
    await page.waitForFunction(() => [].every.call(document.images, i => i.complete), null, { timeout: 60000 }).catch(() => dbg('images timeout'));
    dbg('images ' + await page.evaluate(() => document.images.length));
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });

  /* Video time helpers (ms of finished video). */
  /* Waits run on the page's virtual clock, so captures don't shorten them. */
  const wait = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
  const scrollTo = (y, ms) => page.evaluate(([y, ms]) => window.__storyScroll(y, ms), [y, ms]);

  const frames = [];
  let n = 0;
  /* Full-resolution frames. CDP screencast always sends 360x640 (it ignores
     DPR), which made every earlier video a 3x upscale; so does raw CDP
     Page.captureScreenshot. Playwright's page.screenshot returns the real
     1080x1920 (DPR 3) render. One shot every SLOW/FPS s. */
  let capturing = true;
  const capLoop = (async () => {
    const gap = SLOW / FPS * 1000;   /* real ms the page runs between frames = 1/FPS s of page time */
    const target = 1000 / FPS;
    let gapNow = gap, prevVt = null;
    while (capturing) {
      let r, vt;
      try {
        /* Freeze the page (JS clock + CSS/Web animations), shoot, run again. */
        /* Each pair is sent together so the JS clock and CSS stay in step. */
        [vt] = await Promise.all([page.evaluate(() => { window.__hold = true; return window.__pauseClock(); }),
          cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })]);
        r = await page.screenshot({ type: 'jpeg', quality: 98, animations: 'allow', caret: 'initial', scale: 'device' });
        await Promise.all([cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }),
          page.evaluate(() => { window.__hold = false; window.__resumeClock(); })]);
      } catch (e) { if (!capturing) break; throw e; }
      const file = path.join(frameDir, String(n++).padStart(5, '0') + '.jpg');
      fs.writeFileSync(file, r);
      frames.push({ file, t: vt / 1000 });   /* page seconds */
      /* Calls made while the page runs add a little page time: trim the wait so
         every frame is 1/FPS s apart. */
      if (prevVt !== null) gapNow = Math.min(gap * 1.5, Math.max(gap * 0.25, gapNow - (vt - prevVt - target) * SLOW * 0.5));
      prevVt = vt;
      await new Promise(res => setTimeout(res, gapNow));
    }
  })();
  const tStart = Date.now() / 1000;

  if (HOST) {
    /* Host page: the hero, then every section top to bottom, gliding through tall ones. */
    const secs = await page.evaluate(() => [].slice.call(document.querySelectorAll('section.site-section, footer'))
      .filter(s => s.offsetHeight > 40).map(s => ({ top: s.getBoundingClientRect().top + scrollY, h: s.offsetHeight })));
    const vh = VH, maxY = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const steps = secs.map(s => { const y = Math.min(maxY, Math.max(0, s.top - 8)); return { y, extra: Math.min(maxY, s.top + s.h - vh) - y }; });
    /* One Story clip: the whole page fits in BUDGET ms (every pause and glide scaled alike). */
    const BUDGET = 56000;
    const plan = 3500 + 1500 + steps.reduce((t, s) => t + 1300 + 2400 + (s.extra > 40 ? Math.min(6000, 1400 + s.extra * 4) + 1600 : 0), 0);
    const k = Math.min(1, BUDGET / plan);
    await wait(3500 * k);
    for (const s of steps) {
      await scrollTo(s.y, 1300 * k);
      await wait(2400 * k);
      if (s.extra > 40) { await scrollTo(s.y + s.extra, Math.min(6000, 1400 + s.extra * 4) * k); await wait(1600 * k); }
    }
    await wait(1500 * k);
  } else if (CARD) {
    /* Card: hold on its top, then glide down one screen at a time to the end (one Story clip). */
    const maxY = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const step = Math.round(VH * 0.72), ys = [];
    for (let y = step; y < maxY + step * 0.4; y += step) ys.push(Math.min(maxY, y));
    const plan = 3500 + 2000 + ys.length * (1500 + 2200);
    const k = Math.min(1, 56000 / plan);
    await wait(3500 * k);
    for (const y of ys) { await scrollTo(y, 1500 * k); await wait(2200 * k); }
    await wait(2000 * k);
  } else {
  /* 1. Envelope, then open it. */
  await wait(1800);
  /* Occasion openers (ring box, marquee...) hold their reveal longer. */
  const hold = await page.evaluate(() => { const e = document.querySelector('[data-mi-hold]'); return e ? +e.getAttribute('data-mi-hold') || 0 : 0; });
  await page.click('[data-mi-open]');
  await wait(6500 + hold);

  /* 2. Every screen in order. */
  const screens = await page.evaluate(() => [].slice.call(document.querySelectorAll('.mi-s:not(.mi-info):not(.mi-words)'))
    .map(s => ({ top: s.getBoundingClientRect().top + scrollY, h: s.offsetHeight, cls: s.className })));
  const vh = 640;
  let revealed = false;
  for (let i = 1; i < screens.length; i++) {
    const s = screens[i];
    await scrollTo(s.top, 1300);
    await wait(900);
    /* Save the Date: tap the reveal. */
    const tap = !revealed && await page.evaluate(() => {
      const el = [].slice.call(document.querySelectorAll('[data-mi-scroll], [data-mi-datebox], [data-mi-reveal-btn]'))
        .find(e => { const r = e.getBoundingClientRect(); return !e.hidden && r.height > 0 && r.top > -60 && r.top < innerHeight; });
      if (!el) return false;
      el.click();
      return true;
    });
    if (tap) revealed = true;
    if (tap) await wait(3800);
    else await wait(2600);
    /* Tall screen: glide through the rest of it. */
    const extra = s.h - vh;
    if (extra > 40) {
      await scrollTo(s.top + extra, Math.min(6000, 1400 + extra * 4));
      await wait(1800);
    }
  }
  await wait(1500);
  }
  capturing = false;
  await capLoop;
  await page.waitForTimeout(300);
  await browser.close();
  srv.close();

  /* Frames -> constant 30 fps H.264, sped back up by SLOW. */
  const list = path.join(frameDir, 'list.txt');
  let txt = '';
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : f.t + 0.1;
    txt += "file '" + f.file.replace(/\\/g, '/') + "'\nduration " + Math.max(0.001, next - f.t).toFixed(5) + '\n';   /* page time = video time */
  });
  txt += "file '" + frames[frames.length - 1].file.replace(/\\/g, '/') + "'\n";
  fs.writeFileSync(list, txt);
  const full = path.join(OUT, opt('name') ? opt('name').replace(/[<>:"/\\|?*]/g, '') + '.mp4' : slug + '-story' + (opt('tag') ? '-' + opt('tag') : '') + '.mp4');
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', 'scale=' + OW + ':' + OH + ':flags=lanczos,fps=' + FPS + ',format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slower', '-crf', CRF, '-profile:v', 'high', '-movflags', '+faststart', full]);

  let dur = +execFileSync(FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', full]).toString().trim();
  /* Original music (scripts/make-story-music.py) cut to the video, -14 LUFS. */
  if (MUSIC) {
    const wav = path.join(frameDir, 'music.wav'), tmp = full.replace(/\.mp4$/, '.tmp.mp4');
    execFileSync(opt('python') || 'python', ['-I', path.join(__dirname, 'make-story-music.py'), wav, '--dur=' + dur.toFixed(2), '--open=1.8']
      .concat((opt('music-args') || '').split(/\s+/).filter(Boolean)));
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', full, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', tmp]);
    fs.renameSync(tmp, full);
  }
  const parts = [];
  if (dur > 59) {
    const k = Math.ceil(dur / 59), len = dur / k;
    for (let i = 0; i < k; i++) {
      const out = full.replace(/\.mp4$/, '-part-' + (i + 1) + '.mp4');
      execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', (i * len).toFixed(3), '-i', full, '-t', len.toFixed(3),
        '-c:v', 'libx264', '-preset', 'slower', '-crf', CRF, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
      parts.push(path.basename(out));
    }
  }
  fs.rmSync(frameDir, { recursive: true, force: true });
  const steps = frames.slice(1).map((f, i) => (f.t - frames[i].t) * 1000);
  const stepMs = { mean: +(steps.reduce((x, y) => x + y, 0) / steps.length).toFixed(1), max: +Math.max(...steps).toFixed(1), over50: steps.filter(x => x > 50).length };
  console.log(JSON.stringify({ slug, frames: frames.length, stepMs, captureSec: +(Date.now() / 1000 - tStart).toFixed(1),
    videoSec: +dur.toFixed(1), hqImages: hqServed.size, out: OUT, files: [path.basename(full)].concat(parts) }));
})().catch(e => { console.error(e); process.exit(1); });
