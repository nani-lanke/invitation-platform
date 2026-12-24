/* Gives every Birthday, Baby Shower and Naming Ceremony card whose Motion art is finished the wedding-art host page:
   builds images/wedding-art/<slug>/ (scripts/build-wedding-art.py) when missing and
   rewrites the BIRTHDAY_HOST_ART list in js/wedding-designs.js.
   Usage: node scripts/sync-birthday-host-art.js        (safe to run any time) */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CARDS = require('./motion-wedding-cards.js');
const list = (CARDS.CARDS || CARDS).filter(c => /^(birthday|baby-shower|naming-ceremony|festival|house-warming|anniversary|graduation|retirement|farewell|corporate|school-events|college-events|party|community-events)$/.test(c.family)).map(c => c.slug);
const themes = fs.readFileSync(path.join(ROOT, 'js/motion-themes.js'), 'utf8');
const ready = list.filter(s => themes.includes('"' + s + '"') || themes.includes("'" + s + "'"));

const art = s => path.join(ROOT, 'images/wedding-art', s);
const need = ready.filter(s => !['bg-a', 'bg-a-p', 'bouquet', 'foot'].every(f => fs.existsSync(path.join(art(s), f + '.webp'))));
if (need.length) execFileSync('python', [path.join(ROOT, 'scripts/build-wedding-art.py')].concat(need), { stdio: 'inherit' });
const done = ready.filter(s => fs.existsSync(path.join(art(s), 'bouquet.webp')));

const file = path.join(ROOT, 'js/wedding-designs.js');
const src = fs.readFileSync(file, 'utf8');
const re = /(var BIRTHDAY_HOST_ART = \{\};\n  \[\n)[\s\S]*?(\n  \]\.forEach\(function \(s\) \{ BIRTHDAY_HOST_ART\[s\] = 1; \}\);)/;
if (!re.test(src)) throw new Error('BIRTHDAY_HOST_ART list not found');
const rows = [];
for (let i = 0; i < done.length; i += 6) rows.push('    ' + done.slice(i, i + 6).map(s => "'" + s + "'").join(', '));
const out = src.replace(re, (m, a, b) => a + rows.join(',\n') + b);
if (out !== src) fs.writeFileSync(file, out);
console.log('birthday / baby shower / naming host art:', done.length, 'of', list.length, out !== src ? '(list updated)' : '(no change)');
