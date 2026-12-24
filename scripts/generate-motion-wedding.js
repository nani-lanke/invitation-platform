/* Motion Invite — per-card FLUX art for the wedding cards (Tamil Thirumanam
   has its own script). Every card gets its own scenes, envelope, seal,
   couple and function pictures, written from the card's design (never its
   name: FLUX would paint the words). Local FLUX.2 Klein 4B via ComfyUI
   (redesign-100/work/flux.js); cut-outs are keyed with scripts/key-free.js.

   Output: images/motion/<slug>/
     scene-<name>-p.webp / -l.webp   9 screens, portrait (phones) + landscape
     env-paper.webp  env-flowers.webp  env-seal.webp  couple.webp
     fn-haldi.webp  fn-mehndi.webp  fn-wedding.webp  fn-reception.webp
     doors-p.webp / doors-l.webp       door cards only (scripts/motion-fx.js)
     shutters-p.webp / shutters-l.webp shutter cards only

   Usage: node scripts/generate-motion-wedding.js [slug ...] [--only=scene-hero-p,env-seal] [--force]
   Existing files are skipped, so a stopped run picks up where it left off. */
const fs = require('fs');
const path = require('path');
const { saveWebp, saveWebpPhoto } = require('./save-webp');
const { chromium } = require('playwright');
const { generate } = require('../redesign-100/work/flux');
const { keyFree } = require('./key-free');
const CARDS = require('./motion-wedding-cards');
const { fxFor } = require('./motion-fx');

const ROOT = path.join(__dirname, '..', 'images', 'motion');
const WHITE = ', the whole object fully visible with a wide empty white margin on every side, not touching the edges of the image, no text, no letters, no watermark, no cast shadow, isolated on a plain pure white background';
/* Couples on grey, not white: white gowns and veils were keyed out with a white background (user 2026-12-12). */
const GREY = ', the whole couple fully visible with a wide empty margin on every side, not touching the edges of the image, no text, no letters, no watermark, no cast shadow, isolated on a plain flat solid medium grey background';
const NOTEXT = ', no text, no letters, no writing, no watermark';
const EMPTY = ', the whole centre of the picture is a calm softly lit empty space with no objects';

const ROYAL_LIGHT = {};
'jewel-of-jaipur udaipur-romance imperial-gold palace-colonnade champagne-palace royal-garden-court royal-shehnai awadhi-nawab pearl-and-champagne'.split(' ').forEach(s => { ROYAL_LIGHT[s] = true; });
function mood(c) {
  /* Kids' birthdays: bright and playful rather than candle-lit. */
  if (c.kids) return ', bright cheerful ' + c.palette + ' colour palette, playful whimsical party atmosphere, soft even lighting, painterly photorealistic';
  /* A card drawn in its own art style (e.g. Blush Watercolour Wedding: a true watercolour painting). */
  if (c.style) return ', ' + c.palette + ' colour palette, ' + c.style;
  /* Light Royal & Palace cards (user 2026-12-19 "look like a Royal type"): regal and crisp, not hazy pastel. */
  if (c.light && ROYAL_LIGHT[c.slug]) return ', regal royal palace grandeur, ' + c.palette + ' colour palette, warm golden sunlight with crisp clear detail, rich ornate carved gold ornament, polished marble, luxurious and majestic, painterly photorealistic';
  return c.light
    ? ', bright airy luminous light, soft pastel ' + c.palette + ' colour palette, dreamy haze, light pale background tones, painterly photorealistic'
    : ', rich deep ' + c.palette + ' colour palette, warm glowing golden light, soft dark vignette, cinematic depth of field, painterly photorealistic';
}

/* The nine screens, in the reel's order: envelope backdrop, the couple
   walking into the arch, hero, date reveal, venue, functions path, memories,
   blessings, closing. */
/* The couple as the card shows them; most cards are an Indian bride and groom. */
function who(c) { return c.couple || 'an Indian bride and groom'; }
/* FLUX dresses both alike ("two brides", a groom in a lehenga) unless told who is who. */
function pair(c) {
  return c.couple ? '' : ', clearly one woman and one man: the bride on the left with a long veil or flowers in her hair and bridal jewellery, the groom on the right is a man with short dark hair and no veil, broad shoulders, in traditional menswear, never a skirt or lehenga';
}

/* Birthday cards: party scenes with no people, built from the card's own
   decorations (c.decor) and party venue (c.place) in scripts/birthday-briefs.js. */
function bdayScenes(c) {
  const m = mood(c), D = c.decor, P = c.place;
  return [
    ['envelope', 'Close view of soft folds of party fabric in ' + c.palette + ' tones with a few scattered ' + D + ', gentle vignette edges' + m + ', no people' + NOTEXT],
    ['intro', 'A glowing festive entrance leading into ' + P + ', decorated with ' + D + ', soft light rays, floating confetti, a welcoming path in the lower middle of the picture' + m + ', no people' + NOTEXT],
    ['hero', 'Wide view of ' + P + ', decorated with ' + D + ' along the top and in the lower corners' + EMPTY + m + ', no people' + NOTEXT],
    ['date', 'A decorated party alcove in ' + c.palette + ' tones with ' + D + ' on both sides, a soft glow in the centre' + EMPTY + m + ', no people' + NOTEXT],
    ['venue', 'Golden hour view of ' + P + ', ' + D + ', warm glowing lights' + EMPTY + m + ', no people' + NOTEXT],
    ['path', 'A dreamy party garden at dusk seen from slightly above, a glowing pathway winding past ' + D + ', lanterns and string lights, golden bokeh' + EMPTY + m + ', no people' + NOTEXT],
    ['gallery', 'A party hall in ' + c.palette + ' tones with string lights glowing above, a round glowing platform at the bottom centre, ' + D + ' at the sides' + EMPTY + m + ', no people' + NOTEXT],
    ['blessings', 'A cosy celebration corner with wrapped gift boxes and ' + D + ' on both sides, soft candle glow' + EMPTY + m + ', no people' + NOTEXT],
    ['closing', 'Festive ' + D + ' framing both sides and the top of the picture, floating confetti and golden bokeh light particles' + EMPTY + m + ', no people' + NOTEXT]
  ];
}
/* Birthday programme pictures follow the card's party slots: Welcome & Games
   (fn-haldi), Cake Cutting (fn-mehndi), Lunch / Dinner (fn-wedding) and
   Music & Dance (fn-reception); couple.png is the card's own centrepiece. */
function bdayAssets(c) {
  const m = mood(c), D = c.decor;
  return [
    { name: 'env-paper', w: 1024, h: 1024, type: 'jpg', text: 'Flat top-down texture of ' + c.paper + ', evenly lit, uniform all over, seamless, no objects, no folds' + NOTEXT },
    { name: 'env-flowers', w: 1024, h: 1024, type: 'cut', text: 'A small compact bunch of ' + D + ', floating in the middle of the image, small in the frame' + WHITE },
    { name: 'env-seal', w: 768, h: 768, type: 'cut', text: 'A single round ' + c.seal + ' wax seal stamp seen straight from the top, a raised decorative ring around the edge and a smooth flat blank empty centre, soft highlights' + WHITE },
    { name: 'couple', w: 768, h: 1024, type: 'cut', text: 'Painterly illustration of ' + c.hero + ', centred, the whole object in view' + WHITE },
    { name: 'fn-haldi', w: 768, h: 768, type: 'jpg', text: 'A fun party games corner in ' + c.palette + ' tones: ' + (c.kids ? 'colourful party game props, a ring toss, building blocks and wrapped prizes' : 'a stylish photo booth with props, a games table and wrapped prizes') + ', decorated with ' + D + m + ', no people' + NOTEXT },
    { name: 'fn-mehndi', w: 768, h: 768, type: 'jpg', text: 'A birthday cake table: a beautiful tiered cake with lit candles in the centre, ' + D + ' around it, a festive backdrop in ' + c.palette + ' tones' + m + ', no people' + NOTEXT },
    { name: 'fn-wedding', w: 768, h: 768, type: 'jpg', text: 'A party buffet table with plates of food, desserts and drinks, decorated with ' + D + ', in ' + c.palette + ' tones' + m + ', no people' + NOTEXT },
    { name: 'fn-reception', w: 768, h: 768, type: 'jpg', text: 'A party dance floor with colourful disco lights and a small DJ booth with speakers, ' + D + ' at the sides, in ' + c.palette + ' tones' + m + ', no people' + NOTEXT }
  ];
}

/* Baby Shower and Naming Ceremony cards: gentle scenes with no people, built from
   the card's own decorations (c.decor) and venue (c.place) in
   scripts/baby-shower-briefs.js / naming-ceremony-briefs.js. Festival cards use the same
   scenes from scripts/festival-briefs.js (sacred figures only as symbols). */
const BABY = { 'baby-shower': 1, 'naming-ceremony': 1, 'festival': 1, 'house-warming': 1, 'anniversary': 1, graduation: 1, retirement: 1, farewell: 1, corporate: 1, 'school-events': 1, 'college-events': 1, party: 1, 'community-events': 1 };
function babyScenes(c) {
  const m = mood(c), D = c.decor, P = c.place, naming = c.family === 'naming-ceremony', fest = c.family === 'festival',
    home = c.family === 'house-warming', anniv = c.family === 'anniversary', grad = c.family === 'graduation', retire = c.family === 'retirement',
    bye = c.family === 'farewell', corp = c.family === 'corporate', school = c.family === 'school-events',
    college = c.family === 'college-events', party = c.family === 'party', commun = c.family === 'community-events';
  return [
    ['envelope', 'Close view of soft folds of silk fabric in ' + c.palette + ' tones with a few scattered ' + D + ', gentle vignette edges' + m + ', no people' + NOTEXT],
    ['intro', 'A softly glowing decorated entrance leading into ' + P + ', decorated with ' + D + ', soft light rays, floating petals, a welcoming path in the lower middle of the picture' + m + ', no people' + NOTEXT],
    ['hero', 'Wide view of ' + P + ', decorated with ' + D + ' along the top and in the lower corners' + EMPTY + m + ', no people' + NOTEXT],
    ['date', 'A softly decorated alcove in ' + c.palette + ' tones with ' + D + ' on both sides, a gentle glow in the centre' + EMPTY + m + ', no people' + NOTEXT],
    ['venue', 'Golden hour view of ' + P + ', ' + D + ', warm glowing lights' + EMPTY + m + ', no people' + NOTEXT],
    ['path', 'A dreamy flower garden at dusk seen from slightly above, a glowing pathway winding past ' + D + ', lanterns and fairy lights, golden bokeh' + EMPTY + m + ', no people' + NOTEXT],
    ['gallery', 'A softly lit hall in ' + c.palette + ' tones with fairy lights glowing above, a round glowing platform at the bottom centre, ' + D + ' at the sides' + EMPTY + m + ', no people' + NOTEXT],
    ['blessings', 'A cosy corner with ' + (fest ? 'glowing brass lamps, candles, a tray of sweets and wrapped gift boxes' : grad ? 'a stack of leather bound books, a graduation cap and a rolled diploma tied with a ribbon on a small table' : retire ? 'a comfortable armchair, a small side table with a cup of tea, reading glasses and a potted plant' : bye ? 'a vintage suitcase with a travel map, a small bouquet and a stack of handwritten cards on a small table' : corp ? 'a sleek lounge armchair, a small table with a coffee cup, a notebook with a pen and a potted plant' : school ? 'a wooden school desk with colourful books, a globe, crayons in a cup and a small trophy' : college ? 'a campus bench with a backpack, a stack of notebooks, a guitar and a small gold trophy' : party ? 'a low lounge table with glasses of juice, a bowl of snacks, party hats and wrapped gifts' : commun ? 'a long shared table with baskets of fruit, steaming tea cups, potted plants and glowing paper lanterns' : home ? 'a glowing brass lamp, a brass kalash with mango leaves and a coconut, potted plants' : anniv ? 'two elegant chairs side by side, glowing candles and a small table with two crystal glasses' : naming ? 'a glowing brass lamp, a decorated wooden baby cradle' : 'a decorated baby cradle, soft toys') + ' and ' + D + ' on both sides, soft warm glow' + EMPTY + m + ', no people' + NOTEXT],
    ['closing', D + ' framing both sides and the top of the picture, floating petals and golden bokeh light particles' + EMPTY + m + ', no people' + NOTEXT]
  ];
}
/* Programme pictures follow the card's slots (preview.js OCCASION_DETAILS):
   Baby Shower = Welcome & Games, Godh Bharai & Blessings, Lunch / Dinner, Gifts & Wishes;
   Naming Ceremony = Puja & Rituals, Naming Ceremony, Blessings & Photos, Lunch. */
function babyAssets(c) {
  const m = mood(c), D = c.decor, naming = c.family === 'naming-ceremony';
  /* Festival = Puja & Prayers, Cultural Programme, Lunch / Dinner, Fireworks & Fun. */
  /* Housewarming = Griha Pravesh Puja, Home Tour, Lunch / Dinner, Get-together;
     Anniversary = Welcome Drinks, Cake Cutting, Dinner, Music & Dance (preview.js OCCASION_DETAILS). */
  /* Graduation = Graduation Ceremony, Photo Session, Lunch / Dinner, Celebration Party;
     Retirement = Welcome, Speeches & Tributes, Lunch / Dinner, Memories & Photos (2026-12-13). */
  const fn = c.family === 'graduation' ? [
    'A grand graduation ceremony stage with a wooden podium, rows of chairs and a backdrop decorated with ' + D,
    'A graduation photo corner: a floral backdrop of ' + D + ' with a decorated frame, a camera on a tripod and a graduation cap on a stool',
    'A celebration lunch table with fine plates and glasses and a cake topped with a small graduation cap, ' + D + ' along the table',
    'A graduation party at night: balloons, string lights, a small dance floor and a music speaker, ' + D + ' around it'
  ] : c.family === 'retirement' ? [
    'An elegant welcome table with a large flower bouquet, a guest book with a pen and rows of glasses, ' + D + ' around it',
    'A small stage with a wooden podium and a microphone beside a framed tribute stand, ' + D + ' along the stage',
    'A dinner table for guests with fine plates, crystal glasses and centrepieces of ' + D + ', warm lights above',
    'A memory wall of framed vintage photographs strung with fairy lights, a small table with an open photo album, ' + D + ' around it'
  ] : c.family === 'farewell' ? [
    /* Farewell = Welcome, Speeches & Memories, Lunch / Dinner, Send-off & Gifts (2026-12-15). */
    'An elegant welcome table with a large flower bouquet, a farewell guest book with a pen and rows of glasses, ' + D + ' around it',
    'A small stage with a microphone on a stand beside a board of pinned photographs and handwritten notes, ' + D + ' along the stage',
    'A farewell dinner table for guests with fine plates, crystal glasses and centrepieces of ' + D + ', warm lights above',
    'A send-off table piled with wrapped gift boxes, a vintage suitcase and a bouquet, paper planes hanging above on strings, ' + D + ' around it'
  ] : c.family === 'corporate' ? [
    /* Corporate = Registration, Keynote & Sessions, Networking, Lunch / Dinner (2026-12-15). */
    'A smart registration desk with neatly laid name badges, lanyards and welcome folders, a tall flower arrangement, ' + D + ' around it',
    'A modern conference stage with a sleek podium and microphone, a large blank presentation screen and rows of chairs, ' + D + ' along the stage',
    'A stylish networking lounge with tall cocktail tables, glasses of juice and soft lounge lights, ' + D + ' around the room',
    'An elegant banquet table for guests with fine plates, crystal glasses and centrepieces of ' + D + ', warm lights above'
  ] : c.family === 'school-events' ? [
    /* School Events = Inauguration, Cultural Programme, Prize Distribution, Vote of Thanks (2026-12-15). */
    'An inauguration lamp ceremony on a school stage: a tall brass oil lamp with glowing wicks, a ribbon and a flower garland, ' + D + ' around it',
    'A school auditorium stage set for a cultural programme with stage lights, velvet curtains and musical instruments, ' + D + ' along the stage',
    'A prize table on a school stage with shining gold trophies, medals on ribbons and rolled certificates, ' + D + ' around it',
    'A school stage with a wooden podium and a microphone, a vase of flowers and a thank you bouquet, ' + D + ' along the stage'
  ] : c.family === 'college-events' ? [
    /* College Events = Inauguration, Events & Competitions, Prize Distribution, DJ Night (2026-12-17). */
    'An inauguration lamp ceremony on a college stage: a tall brass oil lamp with glowing wicks, a ribbon and a flower garland, ' + D + ' around it',
    'A college fest arena set for events and competitions with a stage, coloured spotlights and hanging banners, ' + D + ' along the stage',
    'A prize table on a college stage with shining gold trophies, medals on ribbons and rolled certificates, ' + D + ' around it',
    'A college DJ night: a glowing DJ console on a stage with laser lights, a smoky dance floor and big speakers, ' + D + ' along the edges'
  ] : c.family === 'party' ? [
    /* Party = Welcome Drinks, Games & Fun, Dinner, Music & Dance (2026-12-17). */
    'A stylish welcome drinks bar with rows of colourful mocktail glasses, a glass pitcher and party lights, ' + D + ' around it',
    'A party games corner with a board game table, giant dice, a dartboard and balloons, ' + D + ' around it',
    'A party dinner table for guests with fine plates, glasses and centrepieces of ' + D + ', warm string lights above',
    'A glowing party dance floor with a disco ball, coloured lights and a small DJ booth, ' + D + ' along the edges'
  ] : c.family === 'community-events' ? [
    /* Community Events = Welcome, Meeting & Discussion, Cultural Programme, Lunch / Dinner (2026-12-17). */
    'A friendly welcome table at a community hall entrance with a flower bouquet, a guest register with a pen and rows of glasses, ' + D + ' around it',
    'A community hall set for a meeting: rows of chairs facing a small stage with a podium and microphone, ' + D + ' along the stage',
    'A community stage set for a cultural programme with a tabla, a harmonium and a microphone under warm stage lights, ' + D + ' along the edges',
    'A long community lunch table with traditional dishes on steel plates and bowls, jugs of water and ' + D + ' along the table'
  ] : c.family === 'house-warming' ? [
    'A griha pravesh puja at the doorway of a new home: a brass kalash with mango leaves and a coconut, glowing brass oil lamps, a colourful rangoli on the threshold and a flower toran above the door, ' + D + ' around it',
    'A bright welcoming new home living room seen through open doors, a cosy sofa, plants and soft lamps, ' + D + ' arranged on the tables',
    'A festive home dining table with traditional dishes on brass plates and bowls, ' + D + ' along the table, warm lights',
    'A cosy evening get-together corner of a new home: floor cushions, fairy lights, a small music speaker and a low table of snacks, ' + D + ' around it'
  ] : c.family === 'anniversary' ? [
    'An elegant welcome drinks counter with rows of sparkling glasses and a glass pitcher of juice, candles and ' + D,
    'A beautiful tiered anniversary cake on a cake stand with a cake knife, candles and ' + D + ' around it, a soft glowing backdrop',
    'A candlelit dinner table for guests with fine plates, crystal glasses and centrepieces of ' + D + ', warm fairy lights above',
    'A glowing dance floor with soft disco lights, a small music stage and ' + D + ' along the edges'
  ] : c.family === 'festival' ? [
    'A decorated prayer corner: glowing brass oil lamps and candles, fresh flowers, incense smoke and a decorated low table, ' + D + ' around it',
    'A decorated stage for a cultural programme with a tabla, a harmonium and a flute under warm stage lights, ' + D + ' along the edges',
    'A festive feast table with traditional sweets and dishes on brass plates and bowls, ' + D + ' along the table',
    'Colourful fireworks bursting in the night sky above a decorated rooftop with glowing lanterns and sparklers, ' + D
  ] : naming ? [
    'A traditional puja setup: a brass kalash with mango leaves and a coconut, glowing brass oil lamps, flowers and a colourful rangoli on the floor, ' + D + ' around it',
    'A beautifully decorated wooden baby cradle hung with flower garlands and ' + D + ', soft glowing light around it',
    'A photo corner: a floral backdrop of ' + D + ' with a decorated chair, soft studio lights and a vintage camera on a stand',
    'A festive lunch table with traditional dishes served on banana leaves and brass plates, ' + D + ' along the table'
  ] : [
    'A baby shower games corner: a guessing jar of sweets, stacked wooden baby blocks, ribbons and wrapped prizes on a table, decorated with ' + D,
    'A decorated godh bharai seat: an ornate cushioned chair before a floral backdrop, a brass plate of fruits, glass bangles, flowers and a small lit diya in front, ' + D + ' around it',
    'A baby shower buffet table with plates of food, desserts and drinks, decorated with ' + D,
    'A gift table piled with beautifully wrapped presents tied with ribbons, a small decorated wishing tree beside it, ' + D + ' around it'
  ];
  return [
    { name: 'env-paper', w: 1024, h: 1024, type: 'jpg', text: 'Flat top-down texture of ' + c.paper + ', evenly lit, uniform all over, seamless, no objects, no folds' + NOTEXT },
    { name: 'env-flowers', w: 1024, h: 1024, type: 'cut', text: 'A small compact bunch of ' + D + ', floating in the middle of the image, small in the frame' + WHITE },
    { name: 'env-seal', w: 768, h: 768, type: 'cut', text: 'A single round ' + c.seal + ' wax seal stamp seen straight from the top, a raised decorative ring around the edge and a smooth flat blank empty centre, soft highlights' + WHITE },
    { name: 'couple', w: 768, h: 1024, type: 'cut', text: 'Painterly illustration of ' + c.hero + ', centred, the whole object in view' + WHITE },
    { name: 'fn-haldi', w: 768, h: 768, type: 'jpg', text: fn[0] + ', in ' + c.palette + ' tones' + m + ', no people' + NOTEXT },
    { name: 'fn-mehndi', w: 768, h: 768, type: 'jpg', text: fn[1] + ', in ' + c.palette + ' tones' + m + ', no people' + NOTEXT },
    { name: 'fn-wedding', w: 768, h: 768, type: 'jpg', text: fn[2] + ', in ' + c.palette + ' tones' + m + ', no people' + NOTEXT },
    { name: 'fn-reception', w: 768, h: 768, type: 'jpg', text: fn[3] + ', in ' + c.palette + ' tones' + m + ', no people' + NOTEXT }
  ];
}

function scenes(c) {
  if (c.family === 'birthday') return bdayScenes(c);
  if (BABY[c.family]) return babyScenes(c);
  const m = mood(c);
  return [
    ['envelope', 'Close view of flowing ' + c.drapes + ' in soft elegant folds, a few scattered petals of ' + c.flowers + ', fine gold thread glints, gentle vignette edges' + m + ', no people' + NOTEXT],
    ['intro', 'Back view of ' + who(c) + ' in ' + c.attire + pair(c) + ', walking hand in hand far away toward ' + c.arch + ', soft glowing mist, light rays, petals floating in the air, the couple small in the lower middle of the picture' + m + NOTEXT],
    ['hero', 'Interior of ' + c.place + ': ' + c.arch + ' frames the top of the picture, ' + c.drapes + ' tied back on both sides, lush clusters of ' + c.flowers + ' in the lower corners' + EMPTY + m + ', no people' + NOTEXT],
    ['date', 'An ornate alcove with ' + c.arch + ' as a tall arched niche, garlands of ' + c.flowers + ' at both sides, soft glow inside the arch' + EMPTY + m + ', no people' + NOTEXT],
    ['venue', c.place + ' seen at golden hour, pillars on both sides receding into the distance, garlands of ' + c.flowers + ', glowing lamps along the floor, warm haze' + EMPTY + m + ', no people' + NOTEXT],
    ['path', 'A dreamy palace garden at dusk seen from slightly above, a glowing golden pathway winding gently through flower beds of ' + c.flowers + ', glowing lanterns along the way, golden bokeh lights, ' + c.arch + ' far away on the horizon' + EMPTY + m + ', no people' + NOTEXT],
    ['gallery', 'A grand hall of ' + c.place + ' with ' + c.drapes + ', crystal chandeliers glowing above, a round glowing platform at the bottom centre, flower clusters of ' + c.flowers + ' at the sides' + EMPTY + m + ', no people' + NOTEXT],
    ['blessings', 'A tall carved doorway of ' + c.arch + ' in the far background, tall glowing lamps on both sides, garlands of ' + c.flowers + ' and leaves, petals on the floor' + EMPTY + m + ', no people' + NOTEXT],
    ['closing', c.drapes + ' softly framing both sides, ' + c.arch + ' at the top, cascading garlands of ' + c.flowers + ', floating golden bokeh light particles, flower clusters at the bottom corners' + EMPTY + m + ', no people' + NOTEXT]
  ];
}

function assets(c) {
  if (c.family === 'birthday') return bdayAssets(c);
  if (BABY[c.family]) return babyAssets(c);
  const m = mood(c);
  const list = [
    { name: 'env-paper', w: 1024, h: 1024, type: 'jpg',
      text: 'Flat top-down texture of ' + c.paper + ', evenly lit, uniform all over, seamless, no objects, no folds' + NOTEXT },
    { name: 'env-flowers', w: 1024, h: 1024, type: 'cut',
      text: 'A lush round bridal flower cluster seen from the front: ' + c.flowers + ', glossy leaves, small gold leaves, pearls and a single small butterfly' + WHITE },
    { name: 'env-seal', w: 768, h: 768, type: 'cut',
      text: 'A single round ' + c.seal + ' wax seal stamp seen straight from the top, a raised decorative ring around the edge and a smooth flat blank empty centre, soft highlights' + WHITE },
    { name: 'couple', w: 768, h: 1024, type: 'cut',
      text: 'Painterly illustration of ' + who(c) + ' in ' + c.attire + pair(c) + ', seen from behind, standing close together hand in hand, full length from head to feet, all clothing made of opaque fabric, elegant flowing drapery' + GREY },
    { name: 'fn-haldi', w: 768, h: 768, type: 'jpg',
      text: 'An Indian haldi ceremony setting styled as ' + c.place + ': brass bowls of bright turmeric paste on a low decorated seat, yellow silk drapes, orange marigold garlands, glowing lamps' + m + ', no people' + NOTEXT },
    { name: 'fn-mehndi', w: 768, h: 768, type: 'jpg',
      text: 'An Indian mehndi ceremony lounge styled as ' + c.place + ': low floor cushions, henna cones on a brass tray, garlands of ' + c.flowers + ' hanging from above, glowing lanterns' + m + ', no people' + NOTEXT },
    { name: 'fn-wedding', w: 768, h: 768, type: 'jpg',
      text: 'A grand Indian wedding mandap stage inside ' + c.place + ': ' + c.arch + ', ' + c.drapes + ', thick garlands of ' + c.flowers + ', a small sacred fire in the centre, glowing lamps' + m + ', no people' + NOTEXT },
    { name: 'fn-reception', w: 768, h: 768, type: 'jpg',
      text: 'An Indian wedding reception stage at night inside ' + c.place + ': a royal sofa, a backdrop wall of ' + c.flowers + ' with warm fairy lights, crystal chandeliers, an aisle lined with candles' + m + ', no people' + NOTEXT }
  ];
  /* Engagement cards show only the ring ceremony and the engagement dinner
     (motion-invite.js eventsOf), so they get no haldi / mehndi pictures. */
  if (c.family === 'engagement') {
    list.splice(4, 2);
    list[4].text = 'An engagement ring ceremony stage inside ' + c.place + ': two elegant chairs under ' + c.arch + ', a velvet ring cushion with two gold rings on a small table, ' + c.drapes + ', garlands of ' + c.flowers + ', glowing lamps' + m + ', no people' + NOTEXT;
    list[5].text = 'An engagement dinner setting inside ' + c.place + ': a long elegant table with candles, crystal glasses and centrepieces of ' + c.flowers + ', warm fairy lights above' + m + ', no people' + NOTEXT;
  }
  /* Reception cards show Welcome & Cocktails (fn-wedding) and Dinner & Dance
     (fn-reception), like the card (wedding-designs.js OCCASIONS.reception). */
  if (c.family === 'reception') {
    list.splice(4, 2);
    list[4].text = 'An elegant evening welcome cocktail lounge inside ' + c.place + ': a glowing bar counter with rows of sparkling glasses and champagne flutes, tall arrangements of ' + c.flowers + ', ' + c.drapes + ', soft lounge seating, warm string lights' + m + ', no people' + NOTEXT;
    list[5].text = 'A wedding reception dinner and dance floor at night inside ' + c.place + ': round dinner tables with candles and centrepieces of ' + c.flowers + ' around a polished dance floor glowing under chandeliers and fairy lights, ' + c.arch + ' behind a stage' + m + ', no people' + NOTEXT;
  }
  return list;
}

/* Runs in the page: crop FLUX's occasional black letterbox bars, save JPEG. */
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

function seedOf(slug, i) {
  let h = 7;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 100000;
  /* --reroll=N repaints a card with a fresh seed when a picture came out wrong. */
  const rr = +((process.argv.find(a => a.startsWith('--reroll=')) || '').split('=')[1] || 0);
  return 50000 + h + i * 7 + rr * 1009;
}

(async () => {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const onlyArg = args.find(a => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice(7).split(',') : null;
  const slugs = args.filter(a => !a.startsWith('--'));
  const cards = CARDS.filter(c => !slugs.length || slugs.includes(c.slug));
  if (!cards.length) throw new Error('No matching cards: ' + slugs.join(' '));

  const browser = await chromium.launch();
  const page = await browser.newPage();
  let made = 0;
  for (const c of cards) {
    const dir = path.join(ROOT, c.slug);
    fs.mkdirSync(dir, { recursive: true });
    const todo = [];
    scenes(c).forEach(([name, text]) => {
      todo.push({ name: 'scene-' + name + '-p', w: 768, h: 1344, type: 'scene', text });
      todo.push({ name: 'scene-' + name + '-l', w: 1344, h: 768, type: 'scene', text });
    });
    assets(c).forEach(a => todo.push(a));
    /* Door cards (scripts/motion-fx.js) open on a pair of carved doors, split
       down the centre seam in the page. Added last so every other picture keeps its seed. */
    if (fxFor(c.slug).intro === 'doors' && !/^(house-warming|anniversary|graduation|retirement|farewell|corporate|school-events|college-events|party|community-events)$/.test(c.family)) { // those open on their own house / album
      const door = 'Front view of a grand pair of closed double doors carved and painted in the style of ' + c.arch +
        ', the two doors meet in one straight vertical line exactly in the centre of the picture, perfectly symmetrical, ornamental carved panels, brass handles at the centre, garlands of ' + c.flowers + ' and gold details';
      todo.push({ name: 'doors-p', w: 768, h: 1344, type: 'jpg', text: door + ', the doors fill almost the whole picture, evenly lit, straight-on view' + mood(c) + ', no people' + NOTEXT });
      todo.push({ name: 'doors-l', w: 1344, h: 768, type: 'jpg', text: door + ', set in the centre of a richly decorated wall with ' + c.drapes + ' on both sides, evenly lit, straight-on view' + mood(c) + ', no people' + NOTEXT });
    }
    /* Shutter cards open on a pair of carved window shutters (a jharokha). */
    if (fxFor(c.slug).intro === 'shutters' && !/^(house-warming|anniversary|graduation|retirement|farewell|corporate|school-events|college-events|party|community-events)$/.test(c.family)) {
      const win = 'Front view of a pair of closed carved window shutters with fine pierced lattice jaali panels, in the style of ' + c.arch +
        ', the two shutters meet in one straight vertical line exactly in the centre of the picture, perfectly symmetrical, small brass latches at the centre, garlands of ' + c.flowers;
      todo.push({ name: 'shutters-p', w: 768, h: 1344, type: 'jpg', text: win + ', the shutters fill almost the whole picture, evenly lit, straight-on view' + mood(c) + ', no people' + NOTEXT });
      todo.push({ name: 'shutters-l', w: 1344, h: 768, type: 'jpg', text: win + ', set in the centre of an ornate carved stone wall with ' + c.drapes + ' on both sides, evenly lit, straight-on view' + mood(c) + ', no people' + NOTEXT });
    }
    /* Housewarming opens on the house itself: its front splits at the front
       door and swings open; Anniversary on a keepsake album whose cover turns
       (js/motion-invite.js houseHtml / albumHtml; user 2026-12-13). */
    if (c.family === 'house-warming') {
      const house = 'Straight-on front view of a beautiful welcoming family home, the house front perfectly symmetrical, a closed wooden front double door exactly in the centre of the picture, the two doors meeting in one straight vertical line in the middle, ' +
        c.flowers + ' decorating the doorway, a festive garland toran hung above the door, warmly lit windows on both sides, potted plants and a decorated doorstep';
      todo.push({ name: 'house-p', w: 768, h: 1344, type: 'jpg', text: house + ', a tall two-storey house, the house front fills the whole picture' + mood(c) + ', no people' + NOTEXT });
      todo.push({ name: 'house-l', w: 1344, h: 768, type: 'jpg', text: house + ', a wide house with garden plants on both sides, the house front fills the whole picture' + mood(c) + ', no people' + NOTEXT });
    }
    if (c.family === 'anniversary') {
      todo.push({ name: 'album', w: 832, h: 1088, type: 'jpg', text: 'Straight-on top-down view of the closed front cover of a luxurious keepsake memory album, the cover fills the whole picture edge to edge, ' +
        c.paper.replace('textured card paper', 'a soft velvet and fine linen cover') + ', ornate embossed ' + c.seal + ' corner ornaments and a thin ' + c.seal + ' border, a plain smooth blank panel in the centre of the cover, ' +
        c.flowers + ' tucked into one corner' + mood(c) + NOTEXT });
    }
    /* Engagement opens on a painted ring box, not CSS shapes (user 2026-12-13:
       "compare to wedding its not good ... match with correct gen motion"):
       the box shut, the same box open, then two linked rings rise out of it. */
    if (c.family === 'engagement') {
      /* A near-white box would be keyed away with the white background: take the
         palette's first real colour, then a metal, before a pale one. */
      const tones = String(c.palette).split(/,| and /).map(s => s.trim()).filter(Boolean);
      const pale = s => /ivory|cream|white|pearl|champagne|beige|sand|mist/i.test(s), metal = s => /gold|silver|brass|bronze|copper/i.test(s);
      const tone = tones.find(s => !pale(s) && !metal(s)) || tones.find(s => !pale(s)) || tones[0];
      const look = c.style ? ', ' + c.style : ', luxury jewellery product photography, soft studio light, rich detail, photorealistic';
      const box = 'a small square luxurious ' + tone + ' velvet engagement ring box with softly rounded corners and a thin ' + c.seal + ' metal trim along the edge of the lid, seen from the front and slightly above, standing upright, ' +
        'a tiny sprig of ' + c.flowers + ' resting beside its base';
      const shutAt = todo.length; /* the open box reuses the shut box's seed so both read as one box */
      todo.push({ name: 'ringbox', w: 1024, h: 1024, type: 'cut', text: 'A single closed ' + box + ', the hinged lid shut flat on top, centred and small in the frame' + look + WHITE });
      todo.push({ name: 'ringbox-open', w: 1024, h: 1024, type: 'cut', seedAt: shutAt, text: 'A single open ' + box + ', the lid raised upright at the back, a sparkling diamond solitaire ring standing in the soft cushion slot inside, centred and small in the frame' + look + WHITE });
      todo.push({ name: 'rings', w: 1024, h: 1024, type: 'cut', text: 'A pair of exactly two rings side by side, interlinked through each other like two links of a chain: one ' + c.seal + ' engagement ring with a sparkling diamond solitaire and one plain polished wedding band of the same size, both standing upright, both rings fully visible, ' +
        'bright sparkles, centred and small in the frame' + look + WHITE });
    }
    /* Graduation and Retirement open on their own painted objects too (user 2026-12-13, same as
       wedding): a diploma scroll + mortarboard caps that are tossed / a pocket watch whose lid opens. */
    if (c.family === 'graduation' || c.family === 'retirement') {
      const tones = String(c.palette).split(/,| and /).map(s => s.trim()).filter(Boolean);
      const pale = s => /ivory|cream|white|pearl|champagne|beige|sand|mist/i.test(s), metal = s => /gold|silver|brass|bronze|copper/i.test(s);
      const tone = tones.find(s => !pale(s) && !metal(s)) || tones.find(s => !pale(s)) || tones[0];
      const look = c.style ? ', ' + c.style : ', luxury product photography, soft studio light, rich detail, photorealistic';
      if (c.family === 'graduation') {
        todo.push({ name: 'cap', w: 1024, h: 1024, type: 'cut', text: 'A single ' + tone + ' graduation mortarboard cap with a ' + c.seal + ' tassel, seen from the front and slightly above, tilted a little, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'diploma', w: 1024, h: 1024, type: 'cut', text: 'A single rolled ivory diploma scroll lying horizontally, tied in the middle with a ' + tone + ' satin ribbon bow and a small ' + c.seal + ' wax seal, a tiny sprig of ' + c.flowers + ' beside it, centred and small in the frame' + look + WHITE });
      } else {
        const watch = 'antique ' + c.seal + ' pocket watch with a finely engraved case and its chain curling up from the top ring, hanging upright, a tiny sprig of ' + c.flowers + ' beside it';
        const at = todo.length; /* the open watch reuses the shut watch's seed so both read as one watch */
        todo.push({ name: 'watch', w: 1024, h: 1024, type: 'cut', text: 'A single closed ' + watch + ', the engraved lid shut, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'watch-open', w: 1024, h: 1024, type: 'cut', seedAt: at, text: 'A single open ' + watch + ', the hinged lid open, showing a plain white enamel clock face with simple tick marks and elegant hands and no numerals, centred and small in the frame' + look + WHITE });
      }
    }
    /* Farewell, Corporate, School Events open on their own painted objects (2026-12-15, same as
       wedding): a suitcase that opens + paper planes / a ribbon cut by gold scissors / a school bell
       on a stack of books. */
    if (/^(farewell|corporate|school-events|college-events|party|community-events)$/.test(c.family)) {
      const tones = String(c.palette).split(/,| and /).map(s => s.trim()).filter(Boolean);
      const pale = s => /ivory|cream|white|pearl|champagne|beige|sand|mist/i.test(s), metal = s => /gold|silver|brass|bronze|copper/i.test(s);
      const tone = tones.find(s => !pale(s) && !metal(s)) || tones.find(s => !pale(s)) || tones[0];
      const look = c.style ? ', ' + c.style : ', luxury product photography, soft studio light, rich detail, photorealistic';
      if (c.family === 'farewell') {
        const bag = 'vintage ' + tone + ' leather travel suitcase with ' + c.seal + ' corner fittings, a leather handle and a small luggage tag, a tiny sprig of ' + c.flowers + ' tucked under the handle, standing upright, seen from the front';
        const at = todo.length; /* the open case reuses the shut case's seed so both read as one suitcase */
        todo.push({ name: 'suitcase', w: 1024, h: 1024, type: 'cut', text: 'A single closed ' + bag + ', centred and small in the frame' + look + WHITE });
        todo.push({ name: 'suitcase-open', w: 1024, h: 1024, type: 'cut', seedAt: at, text: 'A single open ' + bag + ', the lid raised upright at the back, filled with ' + c.flowers + ' and folded letters, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'plane', w: 1024, h: 1024, type: 'cut', text: 'A single folded paper airplane made of ' + tone + ' paper with a thin ' + c.seal + ' edge, flying to the right, seen from the side and slightly above, centred and small in the frame' + look + WHITE });
      } else if (c.family === 'corporate') {
        todo.push({ name: 'ribbon', w: 1536, h: 512, type: 'cut', text: 'A single long ' + tone + ' satin ribbon stretched perfectly straight and level from the far left edge to the far right edge of the picture, with a large neat bow tied in the exact centre, seen from the front' + look + WHITE });
        todo.push({ name: 'scissors', w: 1024, h: 1024, type: 'cut', text: 'A single pair of large ceremonial ' + c.seal + ' scissors, slightly open, pointing to the left, with ornate handles and a small ' + tone + ' ribbon on the handle, centred and small in the frame' + look + WHITE });
      } else if (c.family === 'college-events') {
        /* College Events (2026-12-17): an event pass whose stub tears off (js/motion-invite.js splits it). */
        todo.push({ name: 'ticket', w: 1536, h: 768, type: 'cut', text: 'A single blank event entry pass ticket made of thick ' + tone + ' card with ' + c.seal + ' foil edges and a small decorative star pattern, a dotted perforated line near its right end marking a tear-off stub, lying flat and level, seen straight from the front, filling most of the width of the picture, completely blank with no printing' + look + WHITE });
      } else if (c.family === 'party') {
        /* Party (2026-12-17): a disco ball over a party popper. */
        todo.push({ name: 'discoball', w: 1024, h: 1024, type: 'cut', text: 'A single round shining mirror disco ball covered in small square mirror tiles reflecting ' + tone + ' and ' + c.seal + ' light, a tiny metal ring on top, seen from the front, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'popper', w: 1024, h: 1024, type: 'cut', text: 'A single party popper cone in shiny ' + tone + ' foil with ' + c.seal + ' stripes, a little curled confetti and paper streamers spilling from its open top, pointing up to the upper right, seen from the side, centred and small in the frame' + look + WHITE });
      } else if (c.family === 'community-events') {
        /* Community Events (2026-12-17): bunting across the top and glowing paper lanterns that rise. */
        todo.push({ name: 'lantern', w: 768, h: 1024, type: 'cut', text: 'A single glowing paper sky lantern made of thin ' + tone + ' paper, softly lit from inside by a warm flame, a small ' + c.seal + ' rim at its open bottom, upright, seen from the front, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'bunting', w: 1536, h: 512, type: 'cut', text: 'A single string of small triangular fabric bunting flags in ' + c.palette + ' colours hanging in a gentle shallow curve from the far left edge to the far right edge of the picture, seen from the front' + look + WHITE });
      } else {
        todo.push({ name: 'bell', w: 1024, h: 1024, type: 'cut', text: 'A single polished brass school hand bell with a turned wooden handle on top and a small ' + tone + ' ribbon bow on the handle, standing upright, seen from the front, centred and small in the frame' + look + WHITE });
        todo.push({ name: 'books', w: 1024, h: 1024, type: 'cut', text: 'A small neat stack of three closed hardcover school books lying flat, ' + tone + ' and colourful covers, a red apple and two crayons beside them, seen from the front at eye level, centred and small in the frame' + look + WHITE });
      }
    }
    for (let i = 0; i < todo.length; i++) {
      const a = todo[i];
      if (only && !only.includes(a.name)) continue;
      const file = path.join(dir, a.name + '.webp'); // cut-outs lossless WebP (2026-12-13); scenes WebP q85 (2026-12-16)
      if (!force && fs.existsSync(file)) continue;
      const t0 = Date.now();
      /* ComfyUI now and then drops a connection on a long run: retry, then move on. */
      let raw = null;
      for (let attempt = 1; attempt <= 4 && !raw; attempt++) {
        try {
          raw = await generate({ prefix: 'MOTION_WD_' + c.slug + '_' + a.name, w: a.w, h: a.h, seed: seedOf(c.slug, a.seedAt != null ? a.seedAt : i), text: a.text });
        } catch (err) {
          console.log('  retry ' + attempt + ' ' + c.slug + '/' + a.name + ': ' + (err.cause && err.cause.code || err.message));
          await new Promise(r => setTimeout(r, 15000 * attempt));
        }
      }
      if (!raw) { console.log('  ! skipped ' + c.slug + '/' + a.name); continue; }
      const src = 'data:image/png;base64,' + fs.readFileSync(raw).toString('base64');
      if (a.type === 'cut') {
        const k = await page.evaluate(keyFree, [src, 0.03]);
        if (!k.png) { console.log('  ! ' + c.slug + '/' + a.name + ': keying found no subject'); continue; }
        saveWebp(file, k.png);
        if (!k.ok) console.log('  note ' + a.name + ' key check', JSON.stringify({ coverage: k.coverage, touch: k.touch, bgOk: k.bgOk }));
      } else {
        const jpg = await page.evaluate(trimToJpeg, src);
        saveWebpPhoto(file, jpg);
      }
      made++;
      console.log(c.slug + '/' + a.name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
    }
    console.log('done ' + c.slug);
    /* Refresh js/motion-themes.js so a finished card goes live straight away. */
    try { console.log(require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'build-motion-themes.js')], { encoding: 'utf8' }).split('\n')[0]); }
    catch (err) { console.log('  ! theme list not rebuilt: ' + err.message); }
  }
  await browser.close();
  console.log('made', made);
})().catch(e => { console.error(e); process.exit(1); });
