/* Instagram Story plan: one Motion Invite video a day.

   2026-12-20: 120 days, Wedding / Engagement / Reception / Anniversary.
   2026-12-23 (user): old videos deleted; ~300 videos of the best, most distinct
   cards in every category except Wishes, without the 27 cards that are not
   ready yet (NOT_READY); each with its own song matched to the card's name;
   9:16 1080x1920 for Stories / Reels. File name = the invitation card's name.

   node scripts/batch-motion-stories.js plan [--fresh]  write the schedule (--fresh re-picks the cards)
   node scripts/batch-motion-stories.js run [--only=Wedding,Birthday] [--limit=N] [--jobs=2]
                                                        record every missing video
   node scripts/batch-motion-stories.js music [--watch] [--force]
                                                        put each video's own song in

   - QUOTA videos per category (300). Inside a category select-story-cards.py
     picks by popularity and by how different each card's thumbnail looks from
     the ones already picked; repeated names are skipped.
   - Days: smooth weighted round-robin over the categories, never the same
     category two days running. Day 1 = Telugu Pelli. PINNED festival cards
     are posted on their own date.
   - The pick is saved in <OUT>/_plan.json so later runs keep the same days.
   - Output: <OUT>/<Category>/<Card Name>.mp4, <OUT>/posting-schedule.csv.
   - Music (user 2026-12-20/21: a song that matches the card, never the same
     music twice): make-story-song.py picks the style from the card name; each
     repeat of a style gets the next --variant (lead, kit, chords, chord order,
     tempo, key) and every video's fingerprint is checked to be unique. The
     music pass swaps it into finished videos (video stream copied) and logs
     it in <OUT>/_music.json; --watch keeps going until all have it.
   - Resumable: an existing video is skipped. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
/* --host (user 2026-12-25): the same 336 cards and days, but the host page (host.html) in its own folder;
   every host song differs from every motion song too. */
const HOST = process.argv.includes('--host');
const MOTION_OUT = path.resolve(process.env.STORY_DIR || 'D:/backup/instagram-schedule/motion-story-videos');   /* user 2026-12-20 */
const OUT = HOST ? path.resolve('D:/backup/instagram-schedule/host-story-videos') : MOTION_OUT;
const PHOTOS = path.join(MOTION_OUT, '_photos');
const NO_PHOTOS = path.join(MOTION_OUT, '_photos-none');   /* empty: no photo */
const COUPLE = new Set(['wedding', 'engagement', 'reception', 'anniversary']);
const START = '2026-12-24';
const QUOTA = { wedding: 60, festival: 35, birthday: 28, engagement: 18, reception: 18, anniversary: 18, party: 16,
  'baby-shower': 12, 'naming-ceremony': 12, 'house-warming': 12, corporate: 15, 'college-events': 15,
  graduation: 14, farewell: 14, 'school-events': 12, retirement: 11, 'community-events': 11, wishes: 15 };
/* User 2026-12-24: + the 27 new cards and every Wishes card (336). Before: corporate/college 12, graduation/farewell 11,
   school 9, retirement/community 8, no wishes (300). */
const LABEL = { wedding: 'Wedding', engagement: 'Engagement', reception: 'Reception', anniversary: 'Anniversary', birthday: 'Birthday',
  'baby-shower': 'Baby Shower', 'naming-ceremony': 'Naming Ceremony', 'house-warming': 'Housewarming', festival: 'Festival', party: 'Party',
  corporate: 'Corporate', graduation: 'Graduation', farewell: 'Farewell', 'college-events': 'College Events', 'school-events': 'School Events',
  retirement: 'Retirement', 'community-events': 'Community Events', wishes: 'Wishes' };
/* User 2026-12-23: new cards, not ready, no videos. 2026-12-24: ready, all added (list kept for reference). */
const NOT_READY = [];
const WAS_NOT_READY = ['Bhai Dooj', "Daughters' Day", "Sisters' Day", "Brothers' Day", "Doctors' Day", 'Guru Purnima',
  'Gone Fishing', 'Garden Days Ahead', 'Retirement Tribute', 'Blood Donation Camp', 'Free Health Camp', 'Residents Association Meet',
  'School Book Fair', 'School Yoga Day', 'School Investiture Ceremony', 'Kindergarten Graduation', 'Masters Graduation', 'Doctoral Graduation',
  'Town Hall Meeting', 'Sales Kick-Off', 'Office Festive Celebration', 'Moving Abroad', 'Farewell Neighbours', 'Happy Trails',
  'College Fashion Show', 'Ethnic Day', 'Startup Pitch Day'];
/* Festival-day posts (fixed calendar dates inside the plan). */
const PINNED = [['christmas-joy', '2026-12-25'], ['new-year-sparkle', '2027-01-01'], ['makar-sankranti', '2027-01-14'],
  ['school-republic-day', '2027-01-26'], ['earth-day', '2027-04-22'], ['environment-day', '2027-06-05'],
  ['world-music-day', '2027-06-21'], ['independence-day', '2027-08-15'], ['school-teachers-day', '2027-09-05'],
  /* Wishes on their 2027 days (lunar ones from the 2027 full/new moons). */
  ['valentine-roses', '2027-02-07'], ['valentine-love', '2027-02-14'], ['womens-day', '2027-03-08'], ['mothers-day', '2027-05-09'],
  ['brothers-day', '2027-05-24'], ['fathers-day', '2027-06-20'], ['doctors-day', '2027-07-01'], ['guru-purnima', '2027-07-18'],
  ['sisters-day', '2027-08-01'], ['teej-festival', '2027-08-05'], ['rakhi-festoon', '2027-08-13'], ['raksha-bandhan', '2027-08-17'],
  ['daughters-day', '2027-09-26'], ['karwa-chauth', '2027-10-18'], ['bhai-dooj', '2027-10-31']];
const KEEP_DAYS = 7;   /* when the plan grows, the first week stays as posted */
const DAYS = Object.values(QUOTA).reduce((a, b) => a + b, 0);
const args = process.argv.slice(2);
const opt = k => { const a = args.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : null; };
const norm = s => s.toLowerCase().replace(/[’']/g, "'");

function cards() {
  const s = fs.readFileSync(path.join(ROOT, 'js', 'templates.js'), 'utf8');
  const retired = Object.keys(eval('(' + (s.match(/var RETIRED = (\{[^}]*\})/) || [, '{}'])[1] + ')'));
  const notReady = new Set(NOT_READY.map(norm));
  const rows = [...s.matchAll(/^\s*\["([^"]+)", "([a-z0-9-]+)", "([a-z-]+)", "\w+",(?:\s*"[^"]*",){6}\s*(\d+),/gm)]
    .map((m, i) => ({ name: m[1], slug: m[2], cat: m[3], pop: +m[4], i }))
    .filter(r => LABEL[r.cat] && !retired.includes(r.slug) && !notReady.has(norm(r.name)));
  const mt = fs.readFileSync(path.join(ROOT, 'js', 'motion-themes.js'), 'utf8');
  const fam = {};
  for (const m of mt.matchAll(/^    "([a-z0-9-]+)": \{\s*"family": "([a-z-]+)"/gm)) fam[m[1]] = m[2];
  return rows.filter(r => fam[r.slug]).map(r => Object.assign(r, { family: fam[r.slug] }));
}

function stylesOf(rows) {
  const py = `
import json, sys
src = open(sys.argv[1], encoding='utf-8').read().split("STYLE = args.get")[0].replace('argv = sys.argv[1:]', 'argv = []')
ns = {}; exec(src, ns)
print(json.dumps([ns['style_for'](n, c) for n, c in json.load(sys.stdin)]))`;
  const r = require('child_process').spawnSync('python', ['-I', '-c', py, path.join(__dirname, 'make-story-song.py')], { input: JSON.stringify(rows), encoding: 'utf8' });
  if (r.status) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

function pick(all) {
  const file = path.join(OUT, '_plan.json');
  if (HOST && !fs.existsSync(file)) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync(path.join(MOTION_OUT, '_plan.json'), file); }
  if (!args.includes('--fresh') && fs.existsSync(file)) {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    return old.length >= DAYS ? old : grow(old, all, file);
  }
  const force = ['telugu-pelli'].concat(PINNED.map(p => p[0]));
  for (const f of force) if (!all.find(r => r.slug === f)) throw new Error('forced card missing: ' + f);
  const r = require('child_process').spawnSync('python', ['-I', path.join(__dirname, 'select-story-cards.py')],
    { input: JSON.stringify({ rows: all.map(({ slug, cat, name, pop }) => ({ slug, cat, name, pop })), quota: QUOTA, force }), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status) throw new Error(r.stderr);
  return arrange(JSON.parse(r.stdout), new Array(DAYS).fill(null), 0, all, file);
}

/* The plan grew (user 2026-12-24: + 27 new cards + all Wishes): keep the first week, keep every
   card already planned, spread the new cards through their categories and re-deal the days. */
function grow(old, all, file) {
  const inPlan = new Set(old), was = new Set(WAS_NOT_READY.map(norm));
  const extra = all.filter(r => !inPlan.has(r.slug) && (r.cat === 'wishes' || was.has(norm(r.name))));
  if (old.length + extra.length !== DAYS) throw new Error('plan ' + old.length + ' + new ' + extra.length + ' != ' + DAYS);
  const catOf = s => all.find(r => r.slug === s).cat, chosen = {};
  for (const s of old.slice(KEEP_DAYS)) (chosen[catOf(s)] = chosen[catOf(s)] || []).push(s);
  for (const c of new Set(extra.map(r => r.cat))) {
    const A = chosen[c] || [], B = extra.filter(r => r.cat === c).map(r => r.slug), m = [];
    let i = 0, j = 0;   /* even spread: take from whichever list is further behind */
    while (i < A.length || j < B.length)
      m.push(j >= B.length || (i < A.length && (i + 1) / (A.length + 1) <= (j + 1) / (B.length + 1)) ? A[i++] : B[j++]);
    chosen[c] = m;
  }
  const slots = new Array(DAYS).fill(null);
  old.slice(0, KEEP_DAYS).forEach((s, d) => slots[d] = s);
  return arrange(chosen, slots, KEEP_DAYS, all, file);
}

function arrange(chosen, slots, kept, all, file) {
  /* Days: pinned dates first, then smooth weighted round-robin. */
  const day0 = Date.parse(START + 'T00:00:00Z');
  const pinnedSet = new Set(slots.filter(Boolean));
  for (const [slug, date] of PINNED) {
    const d = Math.round((Date.parse(date + 'T00:00:00Z') - day0) / 864e5);
    if (d >= kept && d < DAYS && !slots[d] && !pinnedSet.has(slug)) { slots[d] = slug; pinnedSet.add(slug); }
  }
  const queue = {}, left = {};
  for (const c in chosen) { queue[c] = chosen[c].filter(s => !pinnedSet.has(s)); left[c] = queue[c].length; }
  const total = Object.values(left).reduce((a, b) => a + b, 0), cur = {};
  const catOf = s => all.find(r => r.slug === s).cat;
  for (const c in left) cur[c] = 0;
  for (let d = 0; d < DAYS; d++) {
    if (slots[d]) continue;
    const prev = d ? catOf(slots[d - 1]) : null, next = d + 1 < DAYS && slots[d + 1] ? catOf(slots[d + 1]) : null;
    for (const c in left) cur[c] += left[c];
    const order = Object.keys(left).filter(c => queue[c].length).sort((a, b) => cur[b] - cur[a]);
    const c = order.find(x => x !== prev && x !== next) || order[0];
    slots[d] = queue[c].shift(); cur[c] -= total;
  }
  const plan = slots.filter(Boolean);
  /* No music style two days running: swap with a later card of the same category. */
  const pinnedDay = new Set(plan.map((s, d) => pinnedSet.has(s) || d < Math.max(kept, 1) ? d : -1));
  const st = stylesOf(plan.map(s => { const c = all.find(r => r.slug === s); return [c.name, c.cat]; }));
  const clash = (d, s) => (d > 0 && st[d - 1] === s) || (d + 1 < plan.length && st[d + 1] === s);
  for (let d = 1; d < plan.length; d++) {
    if (st[d] !== st[d - 1] || pinnedDay.has(d)) continue;
    const cat = catOf(plan[d]);
    for (let e = d + 1; e < plan.length; e++) {
      if (pinnedDay.has(e) || catOf(plan[e]) !== cat || st[e] === st[d]) continue;
      const a = st[d], b = st[e];
      st[d] = b; st[e] = a;
      if (!clash(d, b) && !clash(e, a)) { [plan[d], plan[e]] = [plan[e], plan[d]]; break; }
      st[d] = a; st[e] = b;
    }
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(plan, null, 1));
  return plan;
}

function plan() {
  const all = cards();
  return pick(all).map((slug, d) => {
    const card = all.find(r => r.slug === slug);
    if (!card) throw new Error('planned card no longer available: ' + slug);
    const date = new Date(START + 'T00:00:00Z'); date.setUTCDate(date.getUTCDate() + d);
    return { day: d + 1, date: date.toISOString().slice(0, 10), weekday: date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      category: LABEL[card.cat], cat: card.cat, name: card.name, slug: card.slug, file: LABEL[card.cat] + '/' + card.name.replace(/[<>:"/\\|?*]/g, '') + '.mp4' };
  });
}

function writeSchedule(list) {
  fs.mkdirSync(OUT, { recursive: true });
  const q = v => /[",]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const csv = ['Day,Date,Weekday,Category,Card,File,Music,Done'].concat(list.map(e =>
    [e.day, e.date, e.weekday, e.category, e.name, e.file, e.style ? e.style + (e.variant ? ' v' + e.variant : '') : '',
     fs.existsSync(path.join(OUT, e.file)) ? 'yes' : ''].map(q).join(',')));
  fs.writeFileSync(path.join(OUT, 'posting-schedule.csv'), '\ufeff' + csv.join('\r\n') + '\r\n');
}

/* Style + unique variant for every day, in one Python process. */
const SONG = path.join(__dirname, 'make-story-song.py');
const ENGINE = 'song-v3';
function musicPlan(list) {
  /* Variant of every song already put in a video (tag = engine|sig(6 parts)|vN|mtime|size). */
  const logFile = path.join(OUT, '_music.json'), fixed = {};
  const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
  for (const f in log) { const p = String(log[f]).split('|'); if (p[0] === ENGINE && /^v\d+$/.test(p[7])) fixed[f] = +p[7].slice(1); }
  /* Host videos: the motion videos' songs are taken. */
  const mLog = path.join(MOTION_OUT, '_music.json');
  const reserved = HOST && fs.existsSync(mLog) ? Object.values(JSON.parse(fs.readFileSync(mLog, 'utf8'))).map(v => String(v).split('|').slice(1, 7).join('|')) : [];
  const py = `
import json, sys
src = open(sys.argv[1], encoding='utf-8').read().split("STYLE = args.get")[0].replace('argv = sys.argv[1:]', 'argv = []')
ns = {}; exec(src, ns)
rows, reserved = json.load(sys.stdin); used = set(reserved); nxt = {}; out = []
for name, cat, fx in rows:   # songs already in a video keep their variant
    if fx is not None: used.add(ns['signature'](ns['style_for'](name, cat), ns['variant'](ns['style_for'](name, cat), fx)))
for name, cat, fx in rows:
    st = ns['style_for'](name, cat)
    if fx is not None: out.append([st, fx, ns['signature'](st, ns['variant'](st, fx))]); continue
    v = nxt.get(st, 0)
    while True:
        sig = ns['signature'](st, ns['variant'](st, v))
        if sig not in used or v > 5000: break
        v += 1
    used.add(sig); nxt[st] = v + 1; out.append([st, v, sig])
print(json.dumps(out))`;
  const r = require('child_process').spawnSync('python', ['-I', '-c', py, SONG], { input: JSON.stringify([list.map(e => [e.name, e.cat, fixed[e.file] === undefined ? null : fixed[e.file]]), reserved]), encoding: 'utf8' });
  if (r.status) throw new Error(r.stderr);
  JSON.parse(r.stdout).forEach(([style, variant, sig], i) => Object.assign(list[i], { style, variant, sig }));
  const dup = list.length - new Set(list.map(e => e.sig)).size;
  return dup;
}

function run(cmd, a) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => code === 0 ? res(out) : rej(new Error(out.slice(-600))));
  });
}

async function musicPass(list) {
  const logFile = path.join(OUT, '_music.json');
  const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
  const ffprobe = (f) => run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).then(s => +s.trim());
  let done = 0;
  for (const e of list) {
    const file = path.join(OUT, e.file);
    const tag = ENGINE + '|' + e.sig + '|v' + e.variant;
    /* Done = same song AND the very file it was put in (a re-recorded video is silent again). */
    const stamp = f => fs.existsSync(f) ? '|' + Math.round(fs.statSync(f).mtimeMs) + '|' + fs.statSync(f).size : '|none';
    if (!args.includes('--force') && log[e.file] === tag + stamp(file)) { done++; continue; }
    /* Only videos the recorder has finished: settled for 2 min, no frames left. */
    if (!fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs < 120000 ||
        fs.existsSync(path.join(OUT, e.category, '_frames-' + e.slug))) continue;
    const t = Date.now(), wav = file.replace(/\.mp4$/, '.song.wav'), tmp = file.replace(/\.mp4$/, '.song.tmp.mp4');
    try {
      const dur = await ffprobe(file);
      await run('python', ['-I', SONG, wav, '--dur=' + dur.toFixed(2), '--open=1.8', '--card=' + e.name, '--cat=' + e.cat, '--variant=' + e.variant]);
      await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
        '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', tmp]);
      fs.renameSync(tmp, file);
      log[e.file] = tag + stamp(file); fs.writeFileSync(logFile, JSON.stringify(log, null, 1));
      done++;
      console.log(new Date().toISOString().slice(11, 19), 'music day', e.day, e.file, '→', e.style + (e.variant ? ' v' + e.variant : ''), ((Date.now() - t) / 1000).toFixed(0) + ' s');
    } catch (err) { console.log('MUSIC FAILED day', e.day, e.file, err.message); }
    finally { for (const f of [wav, tmp]) if (fs.existsSync(f)) fs.unlinkSync(f); }
  }
  return done;
}

function record(e) {
  return new Promise((res, rej) => {
    /* The shared photos are of a bride and groom: only couple occasions get them;
       other cards show their crest and no Moments section (2026-12-23). */
    const photos = COUPLE.has(e.cat) ? PHOTOS : NO_PHOTOS;
    fs.mkdirSync(NO_PHOTOS, { recursive: true });
    const a = [path.join(__dirname, 'record-motion-story.js'), e.slug, '--out=' + path.join(OUT, e.category), '--name=' + e.name,
      '--photos=' + photos, '--crf=' + (opt('crf') || '16'), '--hq-assets=off'];
    a.push('--music=off');   /* the music pass adds the card's own song */
    if (HOST) a.push('--page=host');
    const p = spawn(process.execPath, a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => code === 0 ? res(out.trim().split('\n').pop()) : rej(new Error(e.name + ': ' + out.slice(-800))));
  });
}

(async () => {
  const list = plan();
  const dup = musicPlan(list);
  writeSchedule(list);
  if (args[0] === 'music') {
    console.log('music fingerprints:', list.length - dup, 'unique of', list.length);
    if (dup) throw new Error('duplicate music fingerprints');
    for (;;) {
      const done = await musicPass(list);
      writeSchedule(list);
      if (!args.includes('--watch') || done >= list.length) { console.log('music done', done, 'of', list.length); return; }
      await new Promise(r => setTimeout(r, 60000));
    }
  }
  if (args[0] !== 'run') { console.log(list.map(e => e.day + ' ' + e.date + ' ' + e.category + ' ' + e.name + ' | ' + e.style + (e.variant ? ' v' + e.variant : '')).join('\n')); console.log('unique music', list.length - dup, 'of', list.length); return; }
  const only = opt('only') ? opt('only').split(',') : null;
  /* Finished = the video exists and its frames folder is gone (a stopped recorder leaves both). */
  const finished = e => fs.existsSync(path.join(OUT, e.file)) && !fs.existsSync(path.join(OUT, e.category, '_frames-' + e.slug));
  let todo = list.filter(e => !finished(e) && (!only || only.includes(e.category)));
  if (opt('limit')) todo = todo.slice(0, +opt('limit'));
  const jobs = +(opt('jobs') || 1);
  let next = 0, fails = 0;
  const worker = async () => {
    while (next < todo.length) {
      const e = todo[next++], t = Date.now();
      try {
        const r = await record(e);
        console.log(new Date().toISOString().slice(11, 19), 'day', e.day, e.file, ((Date.now() - t) / 60000).toFixed(1) + ' min', r);
      } catch (err) { fails++; console.log('FAILED day', e.day, err.message); }
      writeSchedule(list);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  /* Retry failures (busy-PC timeouts) up to twice more. */
  for (let round = 1; round <= 2; round++) {
    const again = todo.filter(e => !finished(e));
    if (!again.length) break;
    console.log('retry round', round, again.length, 'videos');
    todo = again; next = 0; fails = 0;
    await Promise.all(Array.from({ length: jobs }, worker));
  }
  console.log('done', todo.length - fails, 'of', todo.length, fails ? fails + ' failed' : '');
})();
