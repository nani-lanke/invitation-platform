/* Instagram Reels in posting order (user 2026-12-25): one folder per post,
   "<NNN> - <date> - <Card>", holding the video and caption.txt.

   node scripts/make-reel-folders.js [--dir=D:/backup/instagram-schedule/motion-story-videos]

   - Order, dates and files come from <dir>/posting-schedule.csv.
   - The video is a hard link to <Category>/<Card>.mp4 (same file, no extra
     space; deleting one copy leaves the other). Falls back to a copy.
   - caption.txt: hook from the card's own description (js/templates.js),
     what the buyer gets, a link to the template, and hashtags.
   - Re-running rewrites captions and adds missing videos. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const opt = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : null; };
const DIR = path.resolve(opt('dir') || 'D:/backup/instagram-schedule/motion-story-videos');
const REELS = path.join(DIR, 'Reels');
const SITE = 'inviteaura.in';

/* Cards: name, slug, category, description, keywords. */
const src = fs.readFileSync(path.join(ROOT, 'js', 'templates.js'), 'utf8');
const card = {};
for (const m of src.matchAll(/^\s*\["([^"]+)", "([a-z0-9-]+)", "([a-z-]+)", "\w+",(?:\s*"[^"]*",){6}\s*\d+,\s*"[^"]*"(?:,\s*"((?:[^"\\]|\\.)*)")?(?:,\s*"((?:[^"\\]|\\.)*)")?/gm))
  card[m[1]] = { slug: m[2], cat: m[3], desc: m[4] || '', keys: m[5] || '' };

const CAT = {
  wedding: ['💍', 'wedding invitation', ['WeddingInvitation', 'WeddingInvite', 'IndianWedding', 'DigitalInvitation']],
  engagement: ['💍', 'engagement invitation', ['EngagementInvitation', 'Engagement', 'RingCeremony', 'DigitalInvitation']],
  reception: ['🥂', 'reception invitation', ['ReceptionInvitation', 'WeddingReception', 'DigitalInvitation']],
  anniversary: ['❤️', 'anniversary invitation', ['AnniversaryInvitation', 'HappyAnniversary', 'DigitalInvitation']],
  birthday: ['🎂', 'birthday invitation', ['BirthdayInvitation', 'BirthdayParty', 'DigitalInvitation']],
  'baby-shower': ['🍼', 'baby shower invitation', ['BabyShowerInvitation', 'BabyShower', 'GodhBharai', 'DigitalInvitation']],
  'naming-ceremony': ['👶', 'naming ceremony invitation', ['NamingCeremony', 'Namakaranam', 'BabyNaming', 'DigitalInvitation']],
  'house-warming': ['🏡', 'housewarming invitation', ['HousewarmingInvitation', 'GrihaPravesh', 'NewHome', 'DigitalInvitation']],
  festival: ['🎊', 'festival invitation', ['FestivalInvitation', 'FestiveVibes', 'DigitalInvitation']],
  party: ['🎉', 'party invitation', ['PartyInvitation', 'PartyTime', 'DigitalInvitation']],
  corporate: ['💼', 'corporate event invitation', ['CorporateEvent', 'EventInvitation', 'DigitalInvitation']],
  graduation: ['🎓', 'graduation invitation', ['GraduationInvitation', 'Graduation', 'DigitalInvitation']],
  farewell: ['👋', 'farewell invitation', ['FarewellParty', 'FarewellInvitation', 'DigitalInvitation']],
  'college-events': ['🎓', 'college event invitation', ['CollegeEvents', 'CollegeFest', 'EventInvitation']],
  'school-events': ['🏫', 'school event invitation', ['SchoolEvents', 'SchoolFunction', 'EventInvitation']],
  retirement: ['🌅', 'retirement invitation', ['RetirementParty', 'HappyRetirement', 'DigitalInvitation']],
  'community-events': ['🤝', 'community event invitation', ['CommunityEvent', 'EventInvitation', 'DigitalInvitation']],
  wishes: ['💌', 'greeting', ['Wishes', 'Greetings', 'DigitalGreetingCard']]
};
const SLUG_CAT = { Wedding: 'wedding', Engagement: 'engagement', Reception: 'reception', Anniversary: 'anniversary', Birthday: 'birthday',
  'Baby Shower': 'baby-shower', 'Naming Ceremony': 'naming-ceremony', Housewarming: 'house-warming', Festival: 'festival', Party: 'party',
  Corporate: 'corporate', Graduation: 'graduation', Farewell: 'farewell', 'College Events': 'college-events', 'School Events': 'school-events',
  Retirement: 'retirement', 'Community Events': 'community-events', Wishes: 'wishes' };
const GENERIC = new Set('wedding invitation invite card design elegant modern classic traditional festival celebration party event floral gold golden india indian theme style premium free beautiful'.split(' '));

const tag = s => s.normalize('NFKD').replace(/[’'&]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('');

function caption(name, cat) {
  const c = card[name] || {}, [emoji, what, base] = CAT[cat];
  const wish = cat === 'wishes';
  const desc = (c.desc || ('A ' + what + ' design, ready to make your own.')).replace(/\\(.)/g, '$1');
  const keys = c.keys.split(/\s+/).filter(w => w.length >= 5 && !GENERIC.has(w) && !name.toLowerCase().includes(w)).slice(0, 2).map(tag);
  const tags = [tag(name)].concat(keys, base, ['InviteAura']).filter((t, i, a) => t && a.indexOf(t) === i).slice(0, 9);
  return [
    emoji + ' ' + name + ' | ' + what[0].toUpperCase() + what.slice(1),
    '',
    desc,
    '',
    wish ? '✨ An animated greeting with music, shared with one link.'
      : '✨ Animated invite with music, a matching card and its own invitation website, all in one link.',
    wish ? '✏️ Add your names and message in minutes. No app needed.'
      : '✏️ Add your names, date and venue in minutes. No app needed.',
    '🔗 Try this design: ' + SITE + '/templates/' + c.slug,
    '👉 Link in bio',
    '',
    tags.map(t => '#' + t).join(' ')
  ].join('\n') + '\n';
}

/* Schedule rows (CSV with quotes). */
const csv = fs.readFileSync(path.join(DIR, 'posting-schedule.csv'), 'utf8').replace(/^\ufeff/, '').trim().split(/\r?\n/);
const cols = l => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"')).slice(0, 8);
const rows = csv.slice(1).map(cols);
fs.mkdirSync(REELS, { recursive: true });
let linked = 0, copied = 0, missing = [];
for (const [day, date, , category, name, file] of rows) {
  const cat = SLUG_CAT[category];
  if (!card[name]) missing.push(name + ' (no template row)');
  const safe = name.replace(/[<>:"/\\|?*]/g, '');
  const folder = path.join(REELS, String(day).padStart(3, '0') + ' - ' + date + ' - ' + safe);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'caption.txt'), caption(name, cat));
  const from = path.join(DIR, file), to = path.join(folder, safe + '.mp4');
  if (!fs.existsSync(from)) { missing.push(file); continue; }
  if (fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size) continue;
  if (fs.existsSync(to)) fs.unlinkSync(to);
  try { fs.linkSync(from, to); linked++; } catch (e) { fs.copyFileSync(from, to); copied++; }
}
console.log(JSON.stringify({ folders: rows.length, linked, copied, missing, out: REELS }));
