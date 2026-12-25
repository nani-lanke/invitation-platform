// Renders the live preview of the layered-PNG templates and saves a 3:4
// gallery thumbnail, so the template card matches what Preview shows.
// Usage: node scripts/generate-card-thumbs.js [slug ...]
const { chromium } = require('playwright');
const path = require('path');
const { saveWebpPhoto } = require('./save-webp');
const { pathToFileURL } = require('url');

/* --wedding renders every wedding template (regional + design-engine cards). */
const WEDDING = process.argv.includes('--wedding');
/* --as-preview keeps every section, so the thumbnail is the top 3:4 of the card exactly as Preview shows it. */
const AS_PREVIEW = process.argv.includes('--as-preview');
/* --other draws the card as an "Other" event (user 2026-12-25) into images/templates/other/<slug>.webp:
   the template's design with "Our Special Event" wording, for the Create page's Other picker. */
const OTHER = process.argv.includes('--other');
const ARGS = process.argv.slice(2).filter(a => a !== '--wedding' && a !== '--as-preview' && a !== '--other');
const SLUGS = ARGS.length ? ARGS : ['telugu-pelli', 'tamil-thirumanam'];
const ROOT = path.resolve(__dirname, '..');
const W = 420, H = 560; // 3:4, captured at 2x -> 840x1120

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 }, deviceScaleFactor: 2 });
  if (WEDDING) {
    await page.goto(pathToFileURL(path.join(ROOT, 'preview.html')).href);
    await page.waitForLoadState('networkidle');
    SLUGS.length = 0;
    (await page.evaluate(() => IH.data.templates.filter(t => t.category === 'wedding').map(t => t.slug)))
      .forEach(s => { if (SLUGS.indexOf(s) < 0) SLUGS.push(s); });
  }
  for (const slug of SLUGS) {
    await page.goto(pathToFileURL(path.join(ROOT, 'preview.html')).href + '?template=' + slug);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    // A design entry with no template (e.g. bride-and-bride) is skipped instead of stopping the run.
    if (!(await page.evaluate(s => !!(window.IH && IH.data && IH.data.getTemplate(s)), slug).catch(() => false))) { console.log('skip ' + slug + ' (no such template)'); continue; }
    if (OTHER) {
      await page.evaluate(slug => {
        const inv = [...document.querySelectorAll('.invitation')]
          .sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
        const data = { template: slug, eventType: 'other', title: 'Our Special Event', date: '2027-03-25', time: '18:30',
          venue: 'Venue name', additionalTitle: 'YOU ARE INVITED', additionalSubtitle: 'JOIN US\nPlease join us for',
          message: 'We would be delighted to have you join us.', animation: 'none' };
        IH.invitation.applyTemplate(data, slug);
        const box = document.createElement('div');
        box.innerHTML = IH.invitation.render(data);
        inv.replaceWith(box.firstElementChild);
      }, slug);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1200);
    }
    await page.evaluate(({ W, H, AS_PREVIEW }) => {
      const inv = [...document.querySelectorAll('.invitation')]
        .sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
      inv.id = 'thumb-target';
      if (AS_PREVIEW) {
        Object.assign(inv.style, { width: W + 'px', maxWidth: 'none', margin: '0' });
        inv.parentElement.style.cssText += ';width:' + W + 'px;height:' + H + 'px;overflow:hidden;max-width:none';
        inv.parentElement.id = 'thumb-target'; inv.removeAttribute('id');
        inv.parentElement.scrollIntoView();
        return;
      }
      // Keep only the cover content; the long body sections are dropped so
      // the top canopy and the bottom lake/elephant art both fit in 3:4.
      const keep = ['invitation__backdrop', 'invitation__additional-subtitle',
        'invitation__couple', 'invitation__when-unified',
        // wedding design engine cards (js/wedding-designs.js)
        'wd-frame', 'wd-crest', 'wd-monogram', 'invitation__additional-title', 'wd-lead', 'wd-bday-title',
        'wd-wish-for'];   // Wishes: "My dear …" under the greeting (2026-12-24)
      [...inv.children].forEach(c => {
        if (!keep.some(k => c.classList.contains(k))) c.style.display = 'none';
      });
      Object.assign(inv.style, { width: W + 'px', height: H + 'px', minHeight: '0', maxWidth: 'none', margin: '0', overflow: 'hidden' });
      // Design-engine cards: keep the first section heading and centre the cover vertically.
      if (inv.classList.contains('invitation--wd')) {
        const h = inv.querySelector('.wd-heading'); if (h) h.style.display = '';
        // A bottom floral/balloon cluster would sit on the date: leave the date out of the thumbnail.
        const when = inv.querySelector(':scope > .invitation__when-unified');
        if (when && inv.querySelector('.wd-la--cluster')) when.style.display = 'none';
        // Art cards with a centred crest keep the Preview's small top room (css/style.css) and,
        // like Preview, go on to "Save the Date" and the message, as far as the garden foot allows.
        const artCrest = inv.querySelector(':scope > .wd-frame--art') && inv.querySelector(':scope > .wd-crest, :scope > .wd-monogram');
        if (artCrest) {
          const foot = inv.querySelector('.wd-art-foot');
          const limit = foot ? foot.getBoundingClientRect().top + foot.getBoundingClientRect().height * 0.2 - 6 : inv.getBoundingClientRect().bottom - 12;
          const extra = [...inv.querySelectorAll(':scope > .wd-heading, :scope > .invitation__message')];
          const msg = inv.querySelector(':scope > .invitation__message');
          extra.filter(e => !msg || (e.compareDocumentPosition(msg) & Node.DOCUMENT_POSITION_FOLLOWING) || e === msg).forEach(e => { e.style.display = ''; });
          // Drop from the end anything that would run into the garden.
          const shown = () => [...inv.children].filter(c => c.style.display !== 'none' && getComputedStyle(c).display !== 'none' && !c.classList.contains('wd-frame'));
          let k = shown();
          const droppable = e => extra.indexOf(e) >= 0 || e.classList.contains('invitation__when-unified');
          while (k.length && k[k.length - 1].getBoundingClientRect().bottom > limit && droppable(k[k.length - 1])) { k[k.length - 1].style.display = 'none'; k = shown(); }
          const last = k[k.length - 1];
          if (last && last.classList.contains('wd-heading')) last.style.display = 'none'; // never end on a lone heading
        }
        // Royal & Palace (2026-12-19): the foot is a whole palace (its domes start ~30% down the foot);
        // on cards with stacked names lower it until it clears the last line, trimming the pool instead.
        const palFoot = inv.classList.contains('wd-palace') && inv.querySelector('.wd-art-foot');
        if (palFoot) {
          const overBy = () => {
            const vis = [...inv.children].filter(c => c.style.display !== 'none' && getComputedStyle(c).display !== 'none' && !c.classList.contains('wd-frame'));
            const fr = palFoot.getBoundingClientRect();
            return vis[vis.length - 1].getBoundingClientRect().bottom + 10 - (fr.top + fr.height * 0.3);
          };
          // Stacked names still running into the palace: the thumbnail leaves out the parents' lines first.
          if (overBy() > palFoot.getBoundingClientRect().height * 0.12) inv.querySelectorAll('.wd-couple--stack .wd-parents').forEach(p => { p.style.display = 'none'; });
          const over = overBy();
          if (over > 0) palFoot.style.bottom = -Math.min(over, palFoot.getBoundingClientRect().height * 0.24) + 'px';
        }
        const kids = [...inv.children].filter(c => c.style.display !== 'none' && !c.classList.contains('wd-frame'));
        const top = kids[0].getBoundingClientRect().top, bottom = kids[kids.length - 1].getBoundingClientRect().bottom;
        const pad = parseFloat(getComputedStyle(inv).paddingTop), spare = H - (bottom - top) - pad * 2;
        if (spare > 0 && !artCrest) inv.style.paddingTop = (pad + spare / 2) + 'px';
      }
      inv.scrollIntoView();
    }, { W, H, AS_PREVIEW });
    await page.waitForTimeout(800);
    // Redesign-collection cards (rd-<base>) keep their thumbnail beside their own art.
    const out = slug.startsWith('rd-')
      ? path.join(ROOT, 'images', 'redesign-100', slug.slice(3), 'thumb.webp')
      : OTHER ? path.join(ROOT, 'images', 'templates', 'other', slug + '.webp')
      : path.join(ROOT, 'images', 'templates', slug + '.webp');
    saveWebpPhoto(out, await page.locator('#thumb-target').screenshot({ type: 'jpeg', quality: 95 }));
    console.log('saved', path.relative(ROOT, out));
  }
  await browser.close();
})();
