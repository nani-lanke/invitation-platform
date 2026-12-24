/* Which reveal styles each wedding card's Motion Invite uses, so the cards
   don't all open the same way. Three choices per card, nine styles each:
     intro    after the envelope: walk (the couple walks into the arch),
              drapes (the card's silk parts), doors (carved doors swing in;
              needs doors-p/l.webp), strands (flower strings part), lotus
              (petals open from the centre), portal (the camera moves through
              the carved doorway), petals (a petal shower), glow (an arch of
              light grows), shutters (jharokha shutters swing out; needs
              shutters-p/l.webp)
     date     Save the Date: scroll, calendar, seal (wax-sealed gatefold),
              scratch (gold foil circles), flip (flip-clock tiles), ring
              (ring box, date in the lid), diya (lighting the lamp), stamp
              (a stamp presses the date), tag (a tag swings down on a ribbon)
     moments  photo gallery: carousel (3D ring), stack, film, arches, lights
              (photos clipped to a string of fairy lights), swing (hanging
              frames), album (pages turn), coverflow, spotlight (one at a time)
   Picked by the card's place in scripts/motion-wedding-cards.js, so cards
   next to each other (same family) never share a style. Used by
   build-motion-themes.js (into js/motion-themes.js) and by
   generate-motion-wedding.js (door / shutter art only for those cards). */
const CARDS = require('./motion-wedding-cards');

const INTRO = ['walk', 'drapes', 'doors', 'strands', 'lotus', 'portal', 'petals', 'glow', 'shutters'];
const DATE = ['scroll', 'calendar', 'seal', 'scratch', 'flip', 'ring', 'diya', 'stamp', 'tag'];
const MOMENTS = ['carousel', 'stack', 'film', 'arches', 'lights', 'swing', 'album', 'coverflow', 'spotlight'];
/* The reference reel's card keeps the reel's own styles. */
const PINNED = { 'royal-wedding': { intro: 'walk', date: 'scroll', moments: 'carousel' },
  // Telugu Pelli: temple-arch photo frames, tall and narrow (user, 2026-12-12; was the film strip)
  'telugu-pelli': { intro: 'strands', date: 'seal', moments: 'arches' } };

function fxFor(slug) {
  if (PINNED[slug]) return Object.assign({}, PINNED[slug]);
  const i = Math.max(0, CARDS.findIndex(c => c.slug === slug));
  const n = INTRO.length, g = Math.floor(i / n);
  const fx = {
    intro: INTRO[i % n],
    date: DATE[(i + 4 * g) % n],
    moments: MOMENTS[(i + 7 * g + 3) % n]
  };
  /* Birthdays: no wedding ring box or carved jharokha shutters. */
  if (CARDS[i] && /^(birthday|baby-shower|naming-ceremony|festival|house-warming|anniversary|graduation|retirement|farewell|corporate|school-events|college-events|party|community-events)$/.test(CARDS[i].family)) { // no wedding ring or palace shutters
    if (fx.date === 'ring') fx.date = 'stamp';
    if (fx.intro === 'shutters') fx.intro = 'petals';
  }
  return fx;
}

module.exports = { fxFor, INTRO, DATE, MOMENTS };
