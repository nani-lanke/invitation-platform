/* ==========================================================================
   Motion Invite: a scroll-in, animated version of the invitation.
   First design: Tamil Thirumanam (temple doors open, sections reveal as
   the guest scrolls, scratch to reveal the date, countdown, programme).

   Reads the editor's live draft (IH.editorDraft via parent/opener) first,
   then the saved draft, then a sample, the same order as card.html.

   URL hash flags (set by create.js for the editor preview):
     #still        no doors, every section already visible (re-render after an edit)
     #still&y=420  ... and restore that scroll position
   ========================================================================== */
(function () {
  'use strict';

  /* --mi-vw = visible window width (no scrollbar), so full-width screens
     (Venue on desktop) can put their edge lines at the true screen ends. */
  (function () {
    var root = document.documentElement;
    function setVw() { root.style.setProperty('--mi-vw', root.clientWidth + 'px'); }
    setVw();
    if (window.ResizeObserver) new ResizeObserver(setVw).observe(root);
    else window.addEventListener('resize', setVw);
  })();

  /* A published page (export.js buildMotionHtml) sets MI_BASE to the site
     root (e.g. '../../') and MI_DATA to the invite's own data. */
  var BASE = typeof window.MI_BASE === 'string' ? window.MI_BASE : '';
  var ASSET = BASE + 'images/invitation-assets/tamil-thirumanam/';
  /* The card being shown (set in render): Tamil Thirumanam keeps its own
     art above; every other card has its own FLUX set in images/motion/<slug>/
     (scripts/generate-motion-wedding.js) and its palette from js/motion-themes.js.
     The gold divider and the scroll rods/parchment are shared props. */
  var FX0 = { intro: 'walk', date: 'scroll', moments: 'carousel' };
  var T = { slug: 'tamil-thirumanam', tamil: true, dir: ASSET, light: false, fx: FX0 };
  var WISH = false;   // the card being built is a Wishes greeting (set in build)
  var WISH_FOR = '';  // Wishes: "My dear Lovely" (set in build)
  var CORP = false;      // Corporate: business wording, no "love" lines (user 2026-12-23; set in build)
  var COLLEGE = false;   // College Events: campus wording, no "love" lines (user 2026-12-22; set in build)
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function themeFor(template) {
    var MT = window.IH && IH.motionThemes;
    var slug = MT ? MT.slugFor(template) : (template === 'tamil-thirumanam' ? template : '');
    if (!slug) return null;
    if (slug === 'tamil-thirumanam') return { slug: slug, tamil: true, dir: ASSET, light: false, fx: FX0 };
    var c = MT.cards[slug];
    /* fx: how this card opens, reveals its date and shows its photos
       (scripts/motion-fx.js), so the cards don't all move the same way. */
    return { slug: slug, tamil: false, family: c.family || '', dir: BASE + 'images/motion/' + slug + '/', light: !!c.light, palace: !!c.palace, colors: c.colors, crest: c.crest || '', title: c.title || '',
      fx: { intro: (c.fx && c.fx.intro) || FX0.intro, date: (c.fx && c.fx.date) || FX0.date, moments: weddingMoments(c) } };
  }
  /* Wedding, engagement and reception cards show photos as framed prints, not the film
     strip (user 2026-12-19: "film type not for wedding"; the collage mosaic tried next left
     empty tinted space round odd-shaped photos, "not good"). */
  function weddingMoments(c) {
    var m = (c.fx && c.fx.moments) || FX0.moments;
    /* No film strip (or spotlight) on any card (user 2026-12-20: "why film Moments is again this type
       design, remove entire project"): every occasion takes the circular frames instead. */
    return /^(film|spotlight)$/.test(m) ? 'frames' : m;   // spotlight too (user 2026-12-19: "this type also not good")
  }
  /* A per-card picture: Tamil's files carry a "motion-" prefix. */
  function art(file) { return T.dir + (T.tamil ? 'motion-' : '') + file; }

  var SAMPLE = {
    eventType: 'wedding',
    template: 'tamil-thirumanam',
    additionalTitle: 'SUBHA MUHURTHAM\nWith the divine blessings of our family deity',
    additionalSubtitle: 'A SACRED BEGINNING\nWe request your gracious presence at the marriage of',
    groomName: 'Karthik',
    brideName: 'Meenakshi',
    groomParents: 'Mr. & Mrs. Ramasamy',
    brideParents: 'Mr. & Mrs. Sundaram',
    date: '', time: '07:30',
    venue: 'Sri Meenakshi Kalyana Mandapam',
    address: 'North Veli Street, Madurai, Tamil Nadu',
    message: 'Please join us with your family and bless the couple on this auspicious day.\nYour presence will make the celebration complete.',
    haldiEnabled: true, haldiTime: '10:00',
    mehndiEnabled: true, mehndiTime: '17:00',
    ceremonyEnabled: true, ceremonyTime: '07:30',
    receptionEnabled: true, receptionTime: '19:00',
    showCountdown: true, showMaps: true, showGallery: true, showBlessings: true,
    gallery: []
  };

  /* ---------- helpers ---------- */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lines(v) { return String(v || '').split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function parseDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function fmtDate(value) {
    var d = parseDate(value);
    if (!d) return null;
    return { day: d.getDate(), month: MONTHS[d.getMonth()], year: d.getFullYear(), weekday: WEEKDAYS[d.getDay()], m: d.getMonth() };
  }
  function fmtTime(value) {
    var m = /^(\d{1,2}):(\d{2})/.exec(value || '');
    if (!m) return value || '';
    var h = +m[1];
    return ((h % 12) || 12) + ':' + m[2] + ' ' + (h >= 12 ? 'PM' : 'AM');
  }
  function target(date, time) {
    var d = parseDate(date);
    if (!d) return null;
    var t = /^(\d{1,2}):(\d{2})/.exec(time || '');
    if (t) d.setHours(+t[1], +t[2], 0, 0);
    return d;
  }
  function mapsUrl(data) {
    if (data.mapsUrl) return data.mapsUrl;
    return data.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(data.address) : '';
  }
  function img(file, cls, extra) {
    return '<img src="' + ASSET + file + '" class="' + cls + '" alt="" aria-hidden="true" ' + (extra || '') +
      ' onerror="this.style.display=\'none\'">';
  }
  /* Programme picture, chosen exactly as the Card and Host Page do (preview.js):
     titles the regional set has no picture for (wedding ceremony, reception, ring
     ceremony, meals) use the photo cut-outs in images/event-icons; the rest keep
     the design's own icon. */
  function eventPicture(e, data) {
    var WD = window.IH && IH.weddingDesigns;
    var art = WD && WD.eventArt ? WD.eventArt(e.title, e.kind || '', data.template) : '';
    if (!art) return img(e.icon, 'mi-event__img');
    return '<img src="' + esc(WD.eventIconSrc(art, BASE)) + '" class="mi-event__img" alt="" aria-hidden="true" onerror="this.style.display=\'none\'">';
  }
  function initial(name) { return esc(String(name || '').trim().charAt(0).toUpperCase()); }
  /* Two initials for a couple, one for a birthday. */
  function initials(a, b) { return b ? initial(a) + '<em>&amp;</em>' + initial(b) : initial(a); }
  /* 1st, 2nd, 3rd, 11th ... (as the Birthday card's title). */
  function ordinal(v) {
    var n = parseInt(v, 10); if (!n || n < 1) return '';
    var t = n % 100;
    return n + ((t >= 11 && t <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
  }

  var hashFlags = (function () {
    var out = {};
    String(location.hash || '').replace(/^#/, '').split('&').forEach(function (p) {
      if (!p) return;
      var kv = p.split('=');
      out[kv[0]] = kv.length > 1 ? decodeURIComponent(kv[1]) : true;
    });
    return out;
  })();
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- data ---------- */
  function loadData() {
    var data = window.MI_DATA && typeof window.MI_DATA === 'object' ? Object.assign({}, window.MI_DATA) : null;
    if (!data) try {
      var editor = window.parent !== window ? window.parent : window.opener;
      if (editor && editor.IH && editor.IH.editorDraft) data = editor.IH.editorDraft();
    } catch (e) {}
    try { if (!data && window.IH && IH.store) data = IH.store.get('draft', null); } catch (e) {}
    if (!data) data = Object.assign({}, SAMPLE);
    if (!data.date) {
      var d = new Date(); d.setMonth(d.getMonth() + 3);
      data.date = d.toISOString().slice(0, 10);
      data.time = data.time || '07:30';
    }
    return data;
  }

  /* FLUX scene shown on the functions path for each programme slot. */
  var FN_SCENE = { haldi: 'haldi', mehndi: 'mehndi', ceremony: 'wedding', reception: 'reception' };

  /* One-name family occasions with a Motion Invite: their wording, as the Card's. */
  var OCC_MI = {
    'baby-shower': { label: 'Baby Shower', title: 'Oh Baby|Baby Shower', kicker: 'A LITTLE ONE IS ON THE WAY', intro: 'Please join us for a baby shower in honour of', fallback: 'Mom-to-be',
      tag: 'With love and blessings', countdown: 'Counting Down to the Shower', venue: 'Baby Shower', programme: 'Shower Programme',
      note: 'Join us for games, blessings, good food and warm wishes.', join: 'Shower the Little One with Love', gift: 'Your blessings are the best gift.',
      items: { haldi: ['Welcome & Games', 'games'], mehndi: ['Godh Bharai & Blessings', 'diya'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Gifts & Wishes', 'gift'] } },
    'naming-ceremony': { label: 'Naming Ceremony', title: 'Namakarana|Naming Ceremony', kicker: 'WITH THE BLESSINGS OF GOD', intro: 'Please join us for the naming ceremony of', fallback: 'Our Little One',
      tag: 'Bless our little one', countdown: 'Counting Down to the Ceremony', venue: 'Naming Ceremony', programme: 'Ceremony Programme',
      note: 'Join us for the puja, the naming and blessings for our little one.', join: 'Bless Our Little One', gift: 'Your blessings mean the world to us.',
      items: { haldi: ['Puja & Rituals', 'diya'], mehndi: ['Naming Ceremony', 'cradle'], ceremony: ['Blessings & Photos', 'camera'], reception: ['Lunch', 'meal'] } },
    /* Festival: the festival title ("Diwali Celebration") is the name, as the Card. */
    'festival': { label: 'Festival', title: 'Festive|Celebration', kicker: 'FESTIVE GREETINGS', greet: 'From our family to yours', intro: 'YOU ARE INVITED\nPlease join us for', fallback: 'Festival Celebration',
      tag: 'Wishing you joy and light', countdown: 'Counting Down to the Festival', venue: 'Festival Celebration', programme: 'Festival Programme',
      note: 'Join us for prayers, music, good food and festive fun.', join: 'Celebrate With Us', gift: 'Your presence makes our festival brighter.',
      items: { haldi: ['Puja & Prayers', 'diya'], mehndi: ['Cultural Programme', 'music'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Fireworks & Fun', 'crackers'] } },
    /* Wishes (user 2026-12-21): Raksha Bandhan, Karwa Chauth, Valentine's, Mother's/Father's/Women's Day are
       greetings for one person, not gatherings: the greeting is the name, no date, countdown, venue or programme. */
    'wishes': { label: 'Wishes', title: 'Warm Wishes|With Love', kicker: 'WARM WISHES', greet: '', intro: 'Wishing you a very', fallback: 'Warm Wishes', useTitle: true,
      tag: 'From my heart', countdown: '', venue: '', programme: '', note: '', join: 'A Wish For You', gift: 'Wishing you joy today and always.',
      items: { haldi: ['', ''], mehndi: ['', ''], ceremony: ['', ''], reception: ['', ''] } },
    /* Housewarming + Anniversary (2026-12-13): the card's programme (preview.js OCCASION_DETAILS). */
    'house-warming': { label: 'Housewarming', title: 'Griha Pravesh|Housewarming', kicker: 'A NEW BEGINNING', intro: 'Please join us as we step into our new home', fallback: 'Our New Home',
      tag: 'Bless our new home', countdown: 'Counting Down to the Housewarming', venue: 'Our New Home', programme: 'Housewarming Programme',
      note: 'Join us for the puja, a home tour, good food and a warm get-together.', join: 'Bless Our New Home', gift: 'Your blessings make our house a home.',
      items: { haldi: ['Griha Pravesh Puja', 'diya'], mehndi: ['Home Tour', 'home'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Get-together', 'music'] } },
    'anniversary': { label: 'Anniversary', title: 'Happy Anniversary|Anniversary', kicker: 'CELEBRATING LOVE', intro: 'Please join us to celebrate the anniversary of', fallback: 'The Happy Couple',
      tag: 'A journey of love', countdown: 'Counting Down to the Celebration', venue: 'Anniversary Celebration', programme: 'Anniversary Programme',
      note: 'Join us for drinks, cake, dinner and dancing as we celebrate our love.', join: 'Celebrate Our Love', gift: 'Your presence is the best gift.',
      items: { haldi: ['Welcome Drinks', 'reception'], mehndi: ['Cake Cutting', 'cake'], ceremony: ['Dinner', 'meal'], reception: ['Music & Dance', 'music'] } },
    /* Graduation + Retirement (2026-12-13): the card's programme (preview.js OCCASION_DETAILS). */
    'graduation': { label: 'Graduation', title: 'Graduation Day|Celebration', kicker: 'A PROUD MILESTONE', intro: 'Please join us to celebrate the graduation of', fallback: 'The Graduate',
      tag: 'Hard work, rewarded', countdown: 'Counting Down to Graduation', venue: 'Ceremony Venue', programme: 'Graduation Programme',
      note: 'Join us for the ceremony, photos, good food and a celebration party.', join: 'Celebrate With Us', gift: 'Your presence makes this milestone complete.',
      items: { haldi: ['Graduation Ceremony', 'gradcap'], mehndi: ['Photo Session', 'camera'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Celebration Party', 'music'] } },
    'retirement': { label: 'Retirement', title: 'Happy Retirement|Celebration', kicker: 'A LIFE WELL SERVED', intro: 'Please join us to honour the retirement of', fallback: 'Our Retiree',
      tag: 'With gratitude', countdown: 'Counting Down to the Celebration', venue: 'Party Venue', programme: 'Retirement Programme',
      note: 'Join us for a warm welcome, heartfelt tributes, good food and cherished memories.', join: 'Celebrate With Us', gift: 'Your presence is the best farewell gift.',
      items: { haldi: ['Welcome', 'bouquet'], mehndi: ['Speeches & Tributes', 'mic'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Memories & Photos', 'camera'] } },
    /* Farewell, Corporate, School Events (2026-12-15, user: same as wedding). Corporate and School
       name the event (data.title), as the Card does; useTitle marks that. */
    'farewell': { label: 'Farewell', title: 'A Fond Farewell|Farewell', kicker: 'WITH BEST WISHES', intro: 'Please join us to bid farewell to', fallback: 'Our Colleague',
      tag: 'Thank you for the memories', countdown: 'Counting Down to the Farewell', venue: 'Farewell Venue', programme: 'Farewell Programme',
      note: 'Join us for a warm welcome, heartfelt words, good food and a fond send-off.', join: 'Say Goodbye With Us', gift: 'Your presence makes this send-off special.',
      items: { haldi: ['Welcome', 'bouquet'], mehndi: ['Speeches & Memories', 'mic'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Send-off & Gifts', 'gift'] } },
    'corporate': { label: 'Corporate Event', title: 'You Are Invited|Corporate Event', kicker: 'YOU ARE INVITED', intro: 'We are pleased to invite you to', fallback: 'Corporate Event', useTitle: true,
      tag: 'Ideas, people and progress', countdown: 'Counting Down to the Event', venue: 'Event Venue', programme: 'Event Programme',
      note: 'Join us for the keynote, sessions, networking and a fine meal.', join: 'Join Us', gift: 'We look forward to welcoming you.',
      items: { haldi: ['Registration', 'badge'], mehndi: ['Keynote & Sessions', 'mic'], ceremony: ['Networking', 'reception'], reception: ['Lunch / Dinner', 'meal'] } },
    'school-events': { label: 'School Event', title: 'You Are Invited|School Event', kicker: 'SCHOOL EVENT', intro: 'We cordially invite you to', fallback: 'School Event', useTitle: true,
      tag: 'Learning, talent and joy', countdown: 'Counting Down to the Event', venue: 'School / Event Venue', programme: 'Event Programme',
      note: 'Join us for the inauguration, performances, prizes and a vote of thanks.', join: 'Join Us', gift: 'Your presence encourages our students.',
      items: { haldi: ['Inauguration', 'diya'], mehndi: ['Cultural Programme', 'music'], ceremony: ['Prize Distribution', 'award'], reception: ['Vote of Thanks', 'mic'] } },
    /* College Events, Party, Community Events (2026-12-17, user: same as wedding). All three name the
       event (data.title), as the Card does; programme = preview.js OCCASION_DETAILS. */
    'college-events': { label: 'College Event', title: 'You Are Invited|College Event', kicker: 'COLLEGE EVENT', intro: 'We cordially invite you to', fallback: 'Campus Event', useTitle: true,
      tag: 'Be there, be part of it', countdown: 'Counting Down to the Event', venue: 'Event Venue', programme: 'Event Programme',
      note: 'Join us for the inauguration, events and competitions, prizes and a DJ night.', join: 'Join Us', gift: 'See you on campus.',
      items: { haldi: ['Inauguration', 'diya'], mehndi: ['Events & Competitions', 'medal'], ceremony: ['Prize Distribution', 'award'], reception: ['DJ Night', 'dj'] } },
    'party': { label: 'Party', title: 'Let’s Party|Celebration', kicker: 'COME CELEBRATE', intro: 'Please join us for', fallback: 'The Party', useTitle: true,
      tag: 'Good times ahead', countdown: 'Counting Down to the Party', venue: 'Party Venue', programme: 'Party Programme',
      note: 'Join us for welcome drinks, games, dinner and music and dance.', join: 'Join the Fun', gift: 'Come ready for good times and great fun.',
      items: { haldi: ['Welcome Drinks', 'reception'], mehndi: ['Games & Fun', 'games'], ceremony: ['Dinner', 'meal'], reception: ['Music & Dance', 'music'] } },
    'community-events': { label: 'Community Event', title: 'Gathering|Community', kicker: 'ALL ARE WELCOME', intro: 'We warmly invite you to', fallback: 'Community Gathering', useTitle: true,
      tag: 'Together we make it special', countdown: 'Counting Down to the Gathering', venue: 'Event Venue', programme: 'Event Programme',
      note: 'Join us for a warm welcome, the meeting, a cultural programme and a shared meal.', join: 'Join Us', gift: 'Everyone is welcome, bring a neighbour.',
      items: { haldi: ['Welcome', 'bouquet'], mehndi: ['Meeting & Discussion', 'mic'], ceremony: ['Cultural Programme', 'music'], reception: ['Lunch / Dinner', 'meal'] } },
    /* Other (user 2026-12-25): any template, one event name, the template's own scenes and opener. */
    'other': { label: 'Special Event', title: 'You’re Invited|Special Event', kicker: 'YOU ARE INVITED', intro: 'Please join us for', fallback: 'Our Special Event', useTitle: true,
      tag: 'We look forward to seeing you', countdown: 'Counting Down to the Event', venue: 'Event Venue', programme: 'Event Programme',
      note: 'Join us for the welcome, the main event, a shared meal and celebrations.', join: 'Join Us', gift: 'Your presence will make it special.',
      items: { haldi: ['Welcome', 'bouquet'], mehndi: ['Main Event', 'star'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Celebrations', 'music'] } }
  };

  function eventsOf(data) {
    var engaged = data.eventType === 'engagement';
    var list = [
      { on: data.haldiEnabled, key: 'haldi', title: 'Haldi', date: data.haldiDate, time: data.haldiTime, icon: 'tp-icon-haldi.webp' },
      { on: data.mehndiEnabled, key: 'mehndi', title: 'Mehndi', date: data.mehndiDate, time: data.mehndiTime, icon: 'tp-icon-gorintaku.webp' },
      { on: data.ceremonyEnabled, key: 'ceremony', title: 'Wedding Ceremony', date: data.ceremonyDate, time: data.ceremonyTime, icon: 'tp-icon-mangalsutra.webp' },
      { on: data.receptionEnabled, key: 'reception', title: 'Reception', date: data.receptionDate, time: data.receptionTime, icon: 'tp-icon-kalasam.webp' }
    ].filter(function (e) { return e.on; });
    /* Birthday cards: the card's party programme (wedding-designs.js BIRTHDAY_EVENTS). */
    if (data.eventType === 'birthday') {
      var BDAY = { haldi: ['Welcome & Games', 'games'], mehndi: ['Cake Cutting', 'cake'], ceremony: ['Lunch / Dinner', 'meal'], reception: ['Music & Dance', 'music'] };
      list.forEach(function (e) { e.title = BDAY[e.key][0]; e.kind = BDAY[e.key][1]; });
    }
    /* Baby Shower / Naming Ceremony: the card's programme (preview.js OCCASION_DETAILS). */
    if (OCC_MI[data.eventType]) list.forEach(function (e) { var it = OCC_MI[data.eventType].items[e.key]; e.title = it[0]; e.kind = it[1]; });
    /* Reception cards: the same two slots and titles as the card (wedding-designs.js OCCASIONS.reception). */
    if (data.eventType === 'reception') {
      list = list.filter(function (e) { return e.key === 'ceremony' || e.key === 'reception'; });
      list.forEach(function (e) { e.title = e.key === 'ceremony' ? 'Welcome & Cocktails' : 'Dinner & Dance'; });
    }
    if (engaged) {
      list = list.filter(function (e) { return e.key === 'ceremony' || e.key === 'reception'; });
      list.forEach(function (e) {
        e.title = e.key === 'ceremony' ? 'Ring Ceremony' : (/^(0\d|1[0-5]):/.test(e.time || '') ? 'Engagement Lunch' : 'Engagement Dinner');
      });
    }
    list.forEach(function (e) { if (!e.date) e.date = data.date; });
    return list;
  }

  /* ---------- markup ---------- */
  function petals(n, cls) {
    var out = '';
    for (var i = 0; i < n; i++) {
      /* Non-uniform drift: every petal has its own lane, size, speed and start. */
      var left = (i * 37 + 11) % 100;
      var dur = 9 + ((i * 7) % 6);
      var delay = -((i * 13) % 11);
      var size = 8 + ((i * 5) % 7);
      var kind = i % 3 === 0 ? 'mi-petal--marigold' : (i % 3 === 1 ? 'mi-petal--jasmine' : 'mi-petal--rose');
      out += '<i class="mi-petal ' + kind + ' ' + (cls || '') + '" style="left:' + left + '%;--dur:' + dur + 's;--delay:' + delay + 's;--size:' + size + 'px"></i>';
    }
    return '<div class="mi-petals" aria-hidden="true">' + out + '</div>';
  }

  function divider() {
    return '<div class="mi-divider mi-r mi-r--fade" aria-hidden="true">' + img('tp-divider.webp', 'mi-divider__img') + '</div>';
  }

  function heading(text, delay) {
    return '<h2 class="mi-heading mi-r" style="--d:' + (delay || 0) + 'ms"><span class="mi-heading__line"></span><span>' + esc(text) +
      '</span><span class="mi-heading__line"></span></h2>';
  }

  /* Opening: a maroon silk envelope (FLUX paper) sealed with a gold lotus seal
     carrying the couple's initials. Tapping it lifts the flap, the invitation
     card rises out and a warm flash hands over to the hero. The pocket flaps
     are the same paper cut with clip-path; the gold seams are one SVG. */
  /* Every occasion opens its own way; only Wedding keeps the envelope (user
     2026-12-13: "its not look like a wedding, use the each categories one
     different design"). Engagement: a ring box | Reception: a marquee sign of
     lights | Birthday: a gift box | Baby Shower: balloons carry the card away |
     Naming Ceremony: a silk cloth unveils the name | Festival: fireworks |
     Housewarming: the house front opens | Anniversary: the album cover turns.
     All reuse setupDoors' timeline; data-mi-hold adds time before the hand-over
     so the reveal can be seen. Built from the card's own colours and painted
     scene, so they need no new pictures (house + album excepted). */
  /* Reception (user 2026-12-20): the marquee sign of lights opens first, then the card's own
     wedding reveal plays (drapes, doors, strands, lotus, portal, petals, glow, shutters, walk):
     "previous one like box type, after light change animation like in wedding". */
  var OPENER_FAMILIES = { engagement: 1, reception: 1, birthday: 1, 'baby-shower': 1, 'naming-ceremony': 1, festival: 1, 'house-warming': 1, anniversary: 1, graduation: 1, retirement: 1, farewell: 1, corporate: 1, 'school-events': 1, 'college-events': 1, party: 1, 'community-events': 1 };
  /* Anniversary too (user 2026-12-20): the album opens, then its own reveal plays (the album stays);
     then every occasion ("same way update the remaining all"): each keeps its own opener (ring box,
     gift, balloons, silk, fireworks, house, diploma, watch, suitcase, ribbon, bell, pass, popper,
     lanterns) and the card's reveal follows it, as on a wedding. */
  var REVEAL_AFTER_OPENER = OPENER_FAMILIES;
  function plate(kicker, name, line, button) {
    var open = button ? '<button class="mi-plate" type="button" data-mi-open aria-label="Open the invitation">' : '<div class="mi-plate" aria-hidden="true">';
    return open + '<span class="mi-plate__kicker">' + kicker + '</span><span class="mi-plate__name">' + name + '</span>' +
      '<span class="mi-plate__line">' + line + '</span>' + (button ? '</button>' : '</div>');
  }
  function opener(kind, stage, hint, hold, extra) {
    return '<div class="mi-env mi-op mi-op--' + kind + '" data-mi-doors data-mi-hold="' + (hold || 0) + '" style="--hold:' + (hold || 0) + 'ms">' + scene('envelope') + (extra || '') +
      '<div class="mi-env__wrap"><div class="mi-env__body mi-op__stage">' + stage + '</div>' +
      '<p class="mi-env__hint" aria-hidden="true"><span>' + hint[0] + '</span>' + hint[1] + '</p></div>' +
      '<div class="mi-env__flash" aria-hidden="true"></div></div>';
  }
  function pair(a, b) { return b ? esc(a) + ' <em>&amp;</em> ' + esc(b) : esc(a); }
  /* Two rings for the engagement box (user 2026-12-13: "add two ring moving"):
     tilted metal bands that rise out of the light and interlock. Each ring is
     split into its far (top) and near (bottom) arc, drawn A-far, B-far,
     B-near, A-near, so B passes over A at the top crossing and A over B at
     the bottom one: a true link. */
  function ringsSvg() {
    function arc(cx, top) { return top ? 'M' + (cx - 34) + ' 60 A34 15 0 0 1 ' + (cx + 34) + ' 60' : 'M' + (cx + 34) + ' 60 A34 15 0 0 1 ' + (cx - 34) + ' 60'; }
    function band(cls, cx, top, grad) {
      return '<g class="mi-rings__' + cls + '"><path d="' + arc(cx, top) + '" stroke="url(#' + grad + ')" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<path d="' + arc(cx, top) + '" stroke="rgba(255,255,255,.55)" stroke-width="1.4" fill="none" transform="translate(0 ' + (top ? -2.2 : -2.4) + ')"/></g>';
    }
    return '<svg class="mi-rings" viewBox="0 0 200 110" aria-hidden="true"><defs>' +
      '<linearGradient id="mi-rg-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4C8"/><stop offset=".45" stop-color="#E2B44A"/><stop offset="1" stop-color="#8A611C"/></linearGradient>' +
      '<linearGradient id="mi-rg-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#CBD1DA"/><stop offset="1" stop-color="#727B88"/></linearGradient></defs>' +
      band('a', 82, true, 'mi-rg-a') +
      '<g class="mi-rings__a"><path class="mi-rings__gem" d="M74 42 L79 35 H85 L90 42 L82 51 Z" fill="#F4FBFF" stroke="#A9D4F0" stroke-width="1"/><path d="M74 42 H90 M79 35 L80.5 42 L82 51 L83.5 42 L85 35" fill="none" stroke="#A9D4F0" stroke-width=".8"/></g>' +
      band('b', 118, true, 'mi-rg-b') + band('b', 118, false, 'mi-rg-b') + band('a', 82, false, 'mi-rg-a') +
    '</svg>';
  }
  function occasionOpener(first, second) {
    var k, html = '', fam = T.family;
    if (fam === 'house-warming') return houseHtml(first);
    if (fam === 'anniversary') return albumHtml(first);
    if (fam === 'engagement') {
      /* The box opens on light, not a drawn ring (user 2026-12-13): rays and a
         glow rise out of it, gold sparkles float up, the camera dives in. */
      for (k = 0; k < 16; k++) html += '<i class="mi-ring__spark" style="--x:' + ((k * 37) % 120 - 60) + 'px;--h:' + (-90 - (k * 53) % 110) + 'px;--dl:' + (320 + (k * 41) % 260) + 'ms;--sz:' + (4 + k % 4) + 'px"></i>';
      return opener('ring', '<div class="mi-ring" aria-hidden="true"><i class="mi-ring__rays"></i><div class="mi-ring__base"><i class="mi-ring__cushion"></i></div>' +
        '<i class="mi-ring__glow"></i>' + html + '<div class="mi-ring__lid"></div>' + ringsSvg() +
        /* Painted ring box + linked rings (FLUX, the card's colours; user 2026-12-13
           "match with correct gen motion"). Until a card has them it keeps the
           drawn box: has-art / has-rings switch over only once each picture loads. */
        '<img class="mi-ring__art mi-ring__art--shut" src="' + art('ringbox.webp') + '" alt="" onload="this.parentNode.classList.add(\'has-art\')" onerror="this.remove()">' +
        '<img class="mi-ring__art mi-ring__art--open" src="' + art('ringbox-open.webp') + '" alt="" onerror="this.remove()">' +
        '<img class="mi-ring__pair" src="' + art('rings.webp') + '" alt="" onload="this.parentNode.classList.add(\'has-rings\')" onerror="this.remove()">' +
        '<i class="mi-ring__glint"></i></div>' +
        plate('Engagement Invitation', pair(first, second), 'A promise of forever', true), ['With love', 'Tap the ring box to open'], 1000);
    }
    /* Graduation (2026-12-13): a painted diploma scroll with a mortarboard resting on it; on tap the
       cap is tossed, more caps fly up with confetti, and the camera moves into the scroll. */
    if (fam === 'graduation') {
      var caps = [[-34, -8, 150, .8], [30, 12, 230, .95], [-12, -14, 300, .7], [42, 8, 360, .62], [-44, 16, 410, .55]];
      caps.forEach(function (c) { html += '<img class="mi-grad__fly" src="' + art('cap.webp') + '" alt="" style="--x:' + c[0] + 'vw;--r:' + c[1] + 'deg;--dl:' + c[2] + 'ms;--k:' + c[3] + '" onerror="this.remove()">'; });
      for (k = 0; k < 26; k++) html += '<i class="mi-grad__bit" style="--x:' + ((k * 47) % 160 - 80) + 'px;--h:' + (-60 - (k * 61) % 170) + 'px;--dl:' + (220 + (k * 37) % 240) + 'ms;--c:' + ['var(--mi-gold)', 'var(--mi-ivory)', 'var(--mi-maroon-mid)'][k % 3] + '"></i>';
      return opener('grad', '<div class="mi-grad" aria-hidden="true"><i class="mi-grad__glow"></i>' + html +
        '<img class="mi-grad__scroll" src="' + art('diploma.webp') + '" alt="" onerror="this.remove()">' +
        '<img class="mi-grad__hat" src="' + art('cap.webp') + '" alt="" onerror="this.remove()"></div>' +
        plate('Graduation Invitation', esc(first), 'A proud milestone', true), ['Congratulations', 'Tap to open your invitation'], 700);
    }
    /* Retirement (2026-12-13): a painted gold pocket watch swings on its chain; on tap it settles,
       the lid opens on the clock face, a sweep of light circles it, and the camera moves in. */
    if (fam === 'retirement') {
      return opener('watch', '<div class="mi-watch" aria-hidden="true"><i class="mi-watch__rays"></i><i class="mi-watch__glow"></i>' +
        '<div class="mi-watch__swing"><img class="mi-watch__art mi-watch__art--shut" src="' + art('watch.webp') + '" alt="" onerror="this.remove()">' +
        '<img class="mi-watch__art mi-watch__art--open" src="' + art('watch-open.webp') + '" alt="" onerror="this.remove()"><i class="mi-watch__sweep"></i></div></div>' +
        plate('Retirement Invitation', esc(first), 'A life well served', true), ['With gratitude', 'Tap to open your invitation'], 900);
    }
    /* Farewell (2026-12-15): a painted vintage suitcase; on tap the lid opens and paper planes fly
       out across the screen, then the camera moves into the case. */
    if (fam === 'farewell') {
      var planes = [[-30, -40, 260, .9, -8], [26, -52, 340, .75, 10], [-8, -64, 420, .6, -4], [38, -30, 480, .55, 14]];
      planes.forEach(function (c) { html += '<img class="mi-bye__plane" src="' + art('plane.webp') + '" alt="" style="--x:' + c[0] + 'vw;--y:' + c[1] + 'vh;--dl:' + c[2] + 'ms;--k:' + c[3] + ';--r:' + c[4] + 'deg" onerror="this.remove()">'; });
      return opener('bye', '<div class="mi-bye" aria-hidden="true"><i class="mi-bye__glow"></i>' +
        '<div class="mi-bye__case"><img class="mi-bye__art mi-bye__art--shut" src="' + art('suitcase.webp') + '" alt="" onerror="this.remove()">' +
        '<img class="mi-bye__art mi-bye__art--open" src="' + art('suitcase-open.webp') + '" alt="" onerror="this.remove()"></div>' + html + '</div>' +
        plate('Farewell Invitation', esc(first), 'With best wishes', true), ['Thank you for the memories', 'Tap to open your invitation'], 800);
    }
    /* Corporate (2026-12-15): a painted ribbon across the screen and gold ceremonial scissors; on tap
       the scissors cut the ribbon, the two halves fall away and the camera moves through. */
    if (fam === 'corporate') {
      return opener('snip', '<div class="mi-snip" aria-hidden="true"><i class="mi-snip__glow"></i>' +
        '<div class="mi-snip__half mi-snip__half--l"><img src="' + art('ribbon.webp') + '" alt="" onerror="this.remove()"></div>' +
        '<div class="mi-snip__half mi-snip__half--r"><img src="' + art('ribbon.webp') + '" alt="" onerror="this.remove()"></div>' +
        '<img class="mi-snip__scissors" src="' + art('scissors.webp') + '" alt="" onerror="this.remove()"><i class="mi-snip__spark"></i></div>' +
        plate('You Are Invited', esc(first), 'We look forward to welcoming you', true), ['Welcome', 'Tap to cut the ribbon'], 700);
    }
    /* School Events (2026-12-15): a painted brass school bell beside a stack of books; on tap the bell
       rings (sound rings + crayon-coloured confetti) and the camera moves in. */
    if (fam === 'school-events') {
      for (k = 0; k < 24; k++) html += '<i class="mi-bell__bit" style="--x:' + ((k * 53) % 180 - 90) + 'px;--h:' + (-50 - (k * 67) % 180) + 'px;--dl:' + (300 + (k * 41) % 260) + 'ms;--c:' + ['#E8473C', '#F2B33D', '#3F8FD8', '#4BAE5B', '#9B5BD0'][k % 5] + '"></i>';
      return opener('bell', '<div class="mi-bell" aria-hidden="true"><i class="mi-bell__glow"></i><i class="mi-bell__ring"></i><i class="mi-bell__ring mi-bell__ring--2"></i>' +
        '<img class="mi-bell__books" src="' + art('books.webp') + '" alt="" onerror="this.remove()">' +
        '<img class="mi-bell__art" src="' + art('bell.webp') + '" alt="" onerror="this.remove()">' + html + '</div>' +
        plate('School Event Invitation', esc(first), 'Learning, talent and joy', true), ['Welcome', 'Tap to ring the bell'], 700);
    }
    /* College Events (2026-12-17): a painted event pass; on tap its stub tears off along a ragged
       edge (one picture, two clip-paths, so the halves always line up), confetti flies and the
       camera moves into the pass. */
    if (fam === 'college-events') {
      var tearL = [];
      for (k = 0; k <= 16; k++) { var tx = (k % 2 ? 85.5 : 82.5) + '% ' + (k * 6.25) + '%'; tearL.push(tx); }
      for (k = 0; k < 22; k++) html += '<i class="mi-pass__bit" style="--x:' + ((k * 59) % 200 - 100) + 'px;--h:' + (-40 - (k * 71) % 170) + 'px;--dl:' + (260 + (k * 43) % 240) + 'ms;--c:' + ['var(--mi-gold)', 'var(--mi-ivory)', 'var(--mi-maroon-mid)', '#3F8FD8'][k % 4] + '"></i>';
      return opener('pass', '<div class="mi-pass" aria-hidden="true"><i class="mi-pass__glow"></i>' +
        '<div class="mi-pass__card"><img class="mi-pass__main" src="' + art('ticket.webp') + '" alt="" style="clip-path:polygon(0 0,' + tearL.join(',') + ',0 100%)" onerror="this.remove()">' +
        '<img class="mi-pass__stub" src="' + art('ticket.webp') + '" alt="" style="clip-path:polygon(' + tearL.join(',') + ',100% 100%,100% 0)" onerror="this.remove()"></div>' + html + '</div>' +
        plate('College Event Invitation', esc(first), 'Be there, be part of it', true), ['Your pass is ready', 'Tap to tear your pass'], 700);
    }
    /* Party (2026-12-17): a painted disco ball hangs over a party popper; on tap the popper fires
       confetti and streamers at the ball, the ball flashes and the camera moves in. */
    if (fam === 'party') {
      for (k = 0; k < 28; k++) html += '<i class="mi-pop__bit' + (k % 4 === 0 ? ' mi-pop__bit--long' : '') + '" style="--x:' + (30 + (k * 37) % 150) + 'px;--h:' + (-80 - (k * 61) % 190) + 'px;--dl:' + (120 + (k * 29) % 220) + 'ms;--r:' + ((k * 83) % 360) + 'deg;--c:' + ['#F2B33D', '#E8473C', '#3F8FD8', '#4BAE5B', '#C2407A', '#FFFFFF'][k % 6] + '"></i>';
      return opener('pop', '<div class="mi-pop" aria-hidden="true"><i class="mi-pop__rays"></i><i class="mi-pop__glow"></i>' +
        '<div class="mi-pop__hang"><i class="mi-pop__string"></i><img class="mi-pop__ball" src="' + art('discoball.webp') + '" alt="" onerror="this.remove()"></div>' +
        '<img class="mi-pop__popper" src="' + art('popper.webp') + '" alt="" onerror="this.remove()">' + html + '</div>' +
        plate('Party Invitation', esc(first), 'The more, the merrier', true), ['Let’s celebrate', 'Tap to pop the party popper'], 700);
    }
    /* Community Events (2026-12-17): painted bunting across the top and a cluster of glowing paper
       lanterns; on tap the lanterns rise and drift apart, then the camera moves in. */
    if (fam === 'community-events') {
      var lamps = [[-36, 14, 0, .78, -5], [-12, 0, 90, 1, 3], [14, 8, 40, .9, -3], [36, 20, 150, .72, 6], [0, 30, 200, .62, -2]];
      lamps.forEach(function (c) { html += '<img class="mi-lamp__one" src="' + art('lantern.webp') + '" alt="" style="--x:' + c[0] + '%;--y:' + c[1] + '%;--dl:' + c[2] + 'ms;--k:' + c[3] + ';--r:' + c[4] + 'deg" onerror="this.remove()">'; });
      return opener('lamp', '<div class="mi-lamp" aria-hidden="true"><i class="mi-lamp__glow"></i>' + html + '</div>' +
        plate('Community Invitation', esc(first), 'Everyone is welcome', true), ['All are welcome', 'Tap to release the lanterns'], 800,
        '<img class="mi-lamp__bunting" src="' + art('bunting.webp') + '" alt="" aria-hidden="true" onerror="this.remove()">');
    }
    if (fam === 'reception') {
      /* Bulbs round the sign's edge, in order, so the idle chase runs round it. */
      for (k = 0; k < 32; k++) {
        var p = k / 32 * 4, side = Math.floor(p), f = p - side;
        var x = side === 0 ? f : side === 1 ? 1 : side === 2 ? 1 - f : 0, y = side === 0 ? 0 : side === 1 ? f : side === 2 ? 1 : 1 - f;
        html += '<i class="mi-bulb" style="left:' + (x * 100).toFixed(1) + '%;top:' + (y * 100).toFixed(1) + '%;--dl:' + (k * 50) + 'ms"></i>';
      }
      return opener('marquee', '<div class="mi-marquee">' + plate('Reception Invitation', pair(first, second), 'An evening of celebration', true) +
        '<div class="mi-marquee__bulbs" aria-hidden="true">' + html + '</div></div>', ['Welcome', 'Tap the sign to begin'], 200);
    }
    if (fam === 'birthday') {
      for (k = 0; k < 36; k++) {
        var a = (k / 36) * Math.PI - Math.PI, dist = 120 + (k * 37) % 140;
        html += '<i class="mi-confetti mi-confetti--' + (k % 4) + '" style="--x:' + Math.round(Math.cos(a) * dist * 1.3) + 'px;--y:' + Math.round(Math.sin(a) * dist) +
          'px;--r:' + ((k * 97) % 720 - 360) + 'deg;--dl:' + (220 + (k * 13) % 120) + 'ms"></i>';
      }
      return opener('gift', '<div class="mi-gift" aria-hidden="true"><div class="mi-gift__body"></div><div class="mi-gift__lid"><i class="mi-gift__bow mi-gift__bow--l"></i><i class="mi-gift__bow mi-gift__bow--r"></i><i class="mi-gift__knot"></i></div>' +
        '<div class="mi-gift__burst">' + html + '</div></div>' + plate('Birthday Invitation', esc(first), 'Let’s celebrate', true), ['Surprise!', 'Tap the gift to open'], 300);
    }
    if (fam === 'baby-shower') {
      var spots = [[14, 30], [34, 8], [52, 22], [70, 4], [84, 28]];
      spots.forEach(function (s, i) {
        html += '<i class="mi-balloon mi-balloon--' + i + '" style="left:' + s[0] + '%;top:' + s[1] + '%;--dl:' + (i * 260) + 'ms"></i>';
      });
      var strings = spots.map(function (s) { return '<path d="M' + s[0] + ' ' + (s[1] + 34) + ' Q' + ((s[0] + 50) / 2) + ' 80 50 100"/>'; }).join('');
      return opener('balloons', '<div class="mi-float"><div class="mi-balloons" aria-hidden="true">' + html +
        '<svg class="mi-balloons__strings" viewBox="0 0 100 100" preserveAspectRatio="none">' + strings + '</svg></div>' +
        plate('Baby Shower Invitation', esc(first), 'A little one is on the way', true) + '</div>', ['Hello, little one', 'Tap to let the balloons fly'], 250);
    }
    if (fam === 'naming-ceremony') {
      return opener('unveil', '<div class="mi-unveil">' + plate('Naming Ceremony', esc(first), 'A name to cherish', false) +
        '<button class="mi-unveil__cloth" type="button" data-mi-open aria-label="Unveil the name"><span class="mi-unveil__tassel"></span><span class="mi-unveil__ask">Tap to unveil</span></button></div>',
        ['A new name', 'Tap the silk to unveil'], 600);
    }
    if (fam === 'festival') {
      [[24, 26, '--mi-gold'], [76, 22, '--mi-gold-hi'], [50, 12, '--mi-ivory-hi']].forEach(function (b, bi) {
        var parts = '';
        for (k = 0; k < 20; k++) parts += '<i style="--a:' + (k * 18) + 'deg;--d:' + (70 + (k * 29) % 50) + 'px"></i>';
        html += '<div class="mi-fw__burst" style="left:' + b[0] + '%;top:' + b[1] + '%;--c:var(' + b[2] + ');--dl:' + (bi * 190) + 'ms">' + parts + '</div>';
      });
      return opener('fireworks', WISH ? plate('Warm Wishes', esc(first), WISH_FOR ? esc(WISH_FOR) : 'With love', true) : plate((OCC_MI.festival ? OCC_MI.festival.label : 'Festival') + ' Invitation', esc(first), 'Celebrate with us', true),
        [WISH ? 'A wish for you' : 'Happy celebrations', 'Tap to light up the sky'], 400, '<div class="mi-fw" aria-hidden="true">' + html + '</div>');
    }
    return '';
  }

  /* Housewarming and Anniversary don't open like a wedding (user 2026-12-13):
     the house front swings open at its door, the anniversary album's cover
     turns. Both reuse setupDoors' timeline (data-mi-doors / data-mi-open). */
  function houseHtml(name) {
    var abs = function (f) { return new URL(art(f), location.href).href; };
    return '<div class="mi-env mi-env--house" data-mi-doors style="--house-p:url(' + abs('house-p.webp') + ');--house-l:url(' + abs('house-l.webp') + ')">' +
      '<div class="mi-house__light" aria-hidden="true"></div>' +
      '<div class="mi-house__half mi-house__half--l" aria-hidden="true"></div><div class="mi-house__half mi-house__half--r" aria-hidden="true"></div>' +
      '<div class="mi-env__body mi-house__front">' +
        '<button class="mi-house__sign" type="button" data-mi-open aria-label="Open the door">' +
          '<span class="mi-house__kicker">Housewarming Invitation</span>' +
          '<span class="mi-house__name">' + esc(name) + '</span>' +
          '<span class="mi-house__line">Welcome to our new home</span>' +
        '</button>' +
      '</div>' +
      '<p class="mi-env__hint mi-house__hint" aria-hidden="true"><span>Welcome home</span>Tap the door to open</p>' +
      '<div class="mi-env__flash" aria-hidden="true"></div>' +
    '</div>';
  }
  function albumHtml(names) {
    var abs = function (f) { return new URL(art(f), location.href).href; };
    var two = String(names || '').split(/\s*&\s*/);
    /* Two names: their initials; one name (or the default wording): the name itself. */
    var ini = two.length > 1 ? initials(two[0], two[1]) : '<span class="mi-album__full">' + esc(names) + '</span>';
    return '<div class="mi-env mi-env--album" data-mi-doors style="--paper:url(' + abs('env-paper.webp') + ');--cover:url(' + abs('album.webp') + ')">' +
      scene('envelope') +
      '<div class="mi-env__wrap">' +
        '<div class="mi-env__body mi-album">' +
          '<div class="mi-album__page" aria-hidden="true">' +
            '<span class="mi-env__letter-kicker">Anniversary Invitation</span>' +
            '<span class="mi-env__letter-ini">' + ini + '</span>' +
            '<span class="mi-env__letter-line">You are invited</span>' +
          '</div>' +
          '<div class="mi-album__cover">' +
            '<div class="mi-album__front">' +
              '<button class="mi-album__label" type="button" data-mi-open aria-label="Open the album">' +
                '<span class="mi-album__kicker">Our Story</span>' +
                '<span class="mi-album__ini">' + ini + '</span>' +
                '<span class="mi-album__line">Celebrating love</span>' +
              '</button>' +
            '</div>' +
            '<div class="mi-album__back"></div>' +
          '</div>' +
        '</div>' +
        '<p class="mi-env__hint" aria-hidden="true"><span>Celebrating love</span>Tap the album to open</p>' +
      '</div>' +
      '<div class="mi-env__flash" aria-hidden="true"></div>' +
    '</div>';
  }

  function envelopeHtml(first, second, engaged) {
    if (!T.tamil && OPENER_FAMILIES[T.family]) return occasionOpener(first, second);
    var abs = function (f) { return new URL(f, location.href).href; };
    var ini = initials(first, second);
    var kick = T.tamil ? '<span class="mi-env__letter-kicker" lang="ta">திருமண அழைப்பு</span>'
      : '<span class="mi-env__letter-kicker">' + (engaged === 'birthday' ? 'Birthday Invitation' : engaged === 'wishes' ? 'Warm Wishes' : OCC_MI[engaged] ? OCC_MI[engaged].label + ' Invitation' : engaged === 'reception' ? 'Reception Invitation' : engaged ? 'Engagement Invitation' : 'Wedding Invitation') + '</span>';
    return '<div class="mi-env" data-mi-doors style="--paper:url(' + abs(art('env-paper.webp')) + ')">' +
      scene('envelope') +
      '<div class="mi-env__wrap">' +
        '<div class="mi-env__body">' +
          '<div class="mi-env__inside"></div>' +
          '<div class="mi-env__letter" aria-hidden="true">' +
            kick +
            '<span class="mi-env__letter-ini">' + ini + '</span>' +
            '<span class="mi-env__letter-line">' + (T.tamil ? 'Thirumana Azhaippu' : 'You are invited') + '</span>' +
          '</div>' +
          '<div class="mi-env__pocket mi-env__pocket--l"></div>' +
          '<div class="mi-env__pocket mi-env__pocket--r"></div>' +
          '<div class="mi-env__pocket mi-env__pocket--b"></div>' +
          '<svg class="mi-env__seams" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
            '<path d="M0 100 L50 52 L100 100 M0 0 L50 52 M100 0 L50 52"/></svg>' +
          '<div class="mi-env__flap"><div class="mi-env__flap-face"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 L50 58 L100 0"/></svg></div><div class="mi-env__flap-back"></div></div>' +
          artImg('env-flowers.webp', 'mi-env__flowers') +
          '<button class="mi-env__seal" type="button" data-mi-open aria-label="Open the invitation">' +
            artImg('env-seal.webp', 'mi-env__seal-img') +
            '<span class="mi-env__ini">' + ini + '</span>' +
          '</button>' +
        '</div>' +
        '<p class="mi-env__hint" aria-hidden="true">' + (T.tamil ? '<span lang="ta">நல்வரவு</span>' : '<span>Welcome</span>') + 'Tap the seal to open</p>' +
      '</div>' +
      '<div class="mi-env__flash" aria-hidden="true"></div>' +
    '</div>';
  }

  /* Painted scene behind a screen (FLUX, maroon + gold): portrait art on
     phones, landscape art on wide screens; picked in CSS by aspect ratio. */
  function scene(name) {
    var abs = function (f) { return new URL(art(f), location.href).href; };
    return '<div class="mi-bg mi-bg--' + name + '" aria-hidden="true" style="--bg-p:url(' + abs('scene-' + name + '-p.webp') +
      ');--bg-l:url(' + abs('scene-' + name + '-l.webp') + ')"></div>';
  }
  function artImg(file, cls, extra) {
    /* ?v on the seal: 32 seals were re-centred 2026-12-19 and 90 more 2026-12-20, so cached old copies must refresh */
    return '<img src="' + art(file) + (file === 'env-seal.webp' ? '?v=3' : '') + '" class="' + cls + '" alt="" aria-hidden="true" ' + (extra || '') +
      ' onerror="this.style.display=\'none\'">';
  }

  /* Velvet curtains between the envelope and the hero (both reels part
     curtains after the envelope). One painting, split down the middle. */
  function curtainHtml() {
    /* An occasion's own opener is the whole opening: no second reveal (Reception excepted). */
    if (!T.tamil && OPENER_FAMILIES[T.family] && !REVEAL_AFTER_OPENER[T.family]) return '';
    var abs = function (f) { return new URL(T.dir + f, location.href).href; };
    /* Other cards: one of four openings (T.fx.intro). drapes: the card's own
       silk (the envelope's backdrop) parts down the middle; doors: its carved
       double doors swing open into the hall; strands: strings of flowers and
       pearls part from the centre; walk (the royal reel): the couple walks
       into a glowing arch and the camera moves through it. */
    var cur = function (cls, f, inner) {
      return '<div class="mi-curtain mi-curtain--' + cls + '" data-mi-curtain aria-hidden="true" style="--cur-p:url(' + abs(f + '-p.webp') +
        ');--cur-l:url(' + abs(f + '-l.webp') + ')">' + inner + '</div>';
    };
    var back = '<div class="mi-curtain__back"></div>';
    var k, html = '';
    /* lotus: two rings of petals around a glowing heart open outward. */
    if (!T.tamil && T.fx.intro === 'lotus') {
      for (k = 0; k < 20; k++) {
        var outer = k < 10;
        html += '<i class="mi-lotus__petal' + (outer ? '' : ' mi-lotus__petal--in') + '" style="--a:' + ((k % 10) * 36 + (outer ? 0 : 18)) + 'deg;--dl:' + (outer ? 120 + (k % 2) * 40 : (k % 2) * 40) + 'ms"></i>';
      }
      return cur('lotus', 'scene-envelope', back + html + '<i class="mi-lotus__core"></i>');
    }
    /* portal: the camera moves through the carved doorway into the hall. */
    if (!T.tamil && T.fx.intro === 'portal') return cur('arch mi-curtain--portal', 'scene-blessings', '<div class="mi-curtain__arch"></div><div class="mi-curtain__light"></div>');
    /* petals: a shower of petals sweeps down as the silk fades away. */
    if (!T.tamil && T.fx.intro === 'petals') {
      for (k = 0; k < 110; k++) {
        html += '<i class="mi-fall mi-fall--' + (k % 3) + '" style="--x:' + ((k * 37) % 100) + '%;--y0:' + (((k * 53) % 110) - 25) + 'vh;--s:' + (22 + (k * 13) % 30) +
          'px;--r:' + ((k * 71) % 540 - 270) + 'deg;--dx:' + ((k * 29) % 80 - 40) + 'px;--dl:' + ((k * 23) % 300) + 'ms"></i>';
      }
      return cur('petals', 'scene-envelope', back + html);
    }
    /* glow: an arch of warm light opens out until it fills the screen. */
    if (!T.tamil && T.fx.intro === 'glow') return cur('glow', 'scene-envelope', back + '<i class="mi-glowarch"></i>');
    if (!T.tamil && (T.fx.intro === 'drapes' || T.fx.intro === 'doors' || T.fx.intro === 'shutters')) {
      var f = T.fx.intro === 'drapes' ? 'scene-envelope' : T.fx.intro;
      return '<div class="mi-curtain mi-curtain--' + T.fx.intro + '" data-mi-curtain aria-hidden="true" style="--cur-p:url(' + abs(f + '-p.webp') +
        ');--cur-l:url(' + abs(f + '-l.webp') + ')">' + (T.fx.intro !== 'drapes' ? '<div class="mi-curtain__light"></div>' : '') +
        '<div class="mi-curtain__half mi-curtain__half--l"></div><div class="mi-curtain__half mi-curtain__half--r"></div></div>';
    }
    if (!T.tamil && T.fx.intro === 'strands') {
      /* Each string gathers toward its own side; the centre ones go first. */
      var N = 30, str = '';
      for (var k = 0; k < N; k++) {
        var x = (k + .5) / N * 100, side = x < 50 ? -1 : 1, edge = side < 0 ? x : 100 - x;
        str += '<i class="mi-strand mi-strand--' + (k % 3) + '" style="--x:' + x.toFixed(2) + ';--move:' + (edge * .86 * side).toFixed(2) +
          ';--dl:' + Math.round((50 - edge) / 50 * 260) + ';--o:' + ((k * 7) % 24) + 'px;--sw:' + (side * (2 + k % 4)) + '"></i>';
      }
      return '<div class="mi-curtain mi-curtain--strands" data-mi-curtain aria-hidden="true" style="--cur-p:url(' + abs('scene-envelope-p.webp') +
        ');--cur-l:url(' + abs('scene-envelope-l.webp') + ')"><div class="mi-strands__back"></div>' + str + '<div class="mi-strands__top"></div></div>';
    }
    if (!T.tamil) {
      return '<div class="mi-curtain mi-curtain--arch" data-mi-curtain aria-hidden="true" style="--cur-p:url(' + abs('scene-intro-p.webp') +
        ');--cur-l:url(' + abs('scene-intro-l.webp') + ')"><div class="mi-curtain__arch"></div></div>';
    }
    return '<div class="mi-curtain" data-mi-curtain aria-hidden="true" style="--cur-p:url(' + abs('motion-curtain-p.webp') +
      ');--cur-l:url(' + abs('motion-curtain-l.webp') + ')">' +
      '<div class="mi-curtain__half mi-curtain__half--l"></div><div class="mi-curtain__half mi-curtain__half--r"></div></div>';
  }

  /* Hero crest for engine cards: the card's own FLUX line-art crest (the one
     its Card and Host Page show), resolved by scripts/build-motion-themes.js
     (motion.html does not load the template list the engine needs). */
  /* Every card (not Tamil Thirumanam) shows the uploaded main photo in place of the crest
     on its first screen (Kasavu Gold Border was the prototype). No photo: the crest stays. */
  function crestHtml() {
    var src = T.crest || '';
    return src ? '<img src="' + esc(BASE + src) + '" class="mi-crest mi-crest--card mi-h mi-h--fade" style="--d:0ms" alt="" aria-hidden="true" onerror="this.style.display=\'none\'">' : '';
  }

  /* Colours for a card from its palette (bg1, bg2, ink, primary, secondary).
     Dark cards: deep surfaces from bg1, the accent as the "gold". Light cards:
     pale surfaces, dark text, and the accent with the best contrast. The
     variable names keep Tamil Thirumanam's (maroon = surface, gold = accent). */
  function applyTheme(t) {
    var html = document.documentElement;
    html.classList.toggle('mi-theme-light', !!t.light);
    html.classList.toggle('mi-theme-card', !t.tamil);
    /* The card's slug, for the few per-card looks in css/motion-invite.css (Royal Wedding's rose-gold). */
    html.setAttribute('data-mi-card', t.slug || '');
    html.classList.toggle('mi-palace', !!t.palace);
    if (t.tamil || !t.colors) return;
    /* The date arch's corner flowers: the card's own cluster. */
    html.style.setProperty('--mi-arch-flowers', 'url("' + new URL(t.dir + 'env-flowers.webp', location.href).href + '")');
    var c = t.colors;
    function rgb(h) { h = String(h).replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
    function hex(a) { return '#' + a.map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(''); }
    function mix(a, b, k) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * k; })); }
    function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (s, v, i) { return s + v * [.2126, .7152, .0722][i]; }, 0); }
    function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    function best(bg, list, min) { for (var i = 0; i < list.length; i++) if (contrast(bg, list[i]) >= min) return list[i]; return list.slice().sort(function (a, b) { return contrast(bg, b) - contrast(bg, a); })[0]; }
    var v = {};
    if (!t.light) {
      var gold = best(c.bg1, [c.secondary, c.primary, c.ink], 3);
      v = {
        maroon: c.bg1, 'maroon-mid': mix(c.bg1, '#000000', .1), 'maroon-mid2': mix(c.bg1, '#000000', .13), 'maroon-deep': mix(c.bg1, '#000000', .4),
        night: mix(c.bg1, '#000000', .72), deep: mix(c.bg1, '#000000', .52), shade: mix(c.bg1, '#000000', .66), 'env-glow': mix(c.bg1, '#000000', .25),
        shade2: mix(c.bg1, '#000000', .65), shade3: mix(c.bg1, '#000000', .52), flap: mix(c.bg1, '#000000', .25), 'sheet-end': mix(c.bg1, '#000000', .48),
        gold: gold, 'gold-deep': mix(gold, '#000000', .22), 'gold-lt': mix(gold, '#FFFFFF', .25), 'gold-hi': mix(gold, '#FFFFFF', .6), bronze: mix(gold, '#000000', .45),
        'on-gold': mix(c.bg1, '#000000', .5), ink: c.ink, ivory: lum(c.primary) > .5 ? c.primary : mix(c.ink, '#FFFFFF', .3)
      };
    } else {
      var acc = best(c.bg1, [c.primary, c.secondary, c.ink], 3.5);
      v = {
        maroon: c.bg1, 'maroon-mid': mix(c.bg1, c.bg2, .4), 'maroon-mid2': mix(c.bg1, c.bg2, .5), 'maroon-deep': c.bg2,
        night: mix(c.bg1, '#FFFFFF', .35), deep: c.bg2, shade: mix(c.ink, c.bg2, .3), 'env-glow': c.bg2,
        shade2: mix(c.bg2, '#000000', .15), shade3: mix(c.bg2, '#000000', .1), flap: mix(c.bg2, '#000000', .05), 'sheet-end': c.bg2,
        gold: acc, 'gold-deep': mix(acc, '#000000', .2), 'gold-lt': acc, 'gold-hi': mix(c.secondary, '#FFFFFF', .55), bronze: mix(acc, '#000000', .3),
        'on-gold': c.bg1, ink: c.ink, ivory: c.ink
      };
    }
    v['ivory-hi'] = mix(t.light ? c.bg1 : v.ivory, '#FFFFFF', .5);
    /* Ink for the cream labels of the occasion openers (light cards: their ink). */
    v.label = t.light ? c.ink : v['maroon-mid'];
    v['night-rgb'] = rgb(v.night).join(', ');
    v['deep-rgb'] = rgb(v.deep).join(', ');
    v['maroon-rgb'] = rgb(v.maroon).join(', ');
    v['gold-rgb'] = rgb(v.gold).join(', ');
    v['gold-lt-rgb'] = rgb(v['gold-lt']).join(', ');
    Object.keys(v).forEach(function (k) { html.style.setProperty('--mi-' + k, v[k]); });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', v.night);
  }

  /* Save the Date: each card reveals its date its own way (T.fx.date).
     scroll: a gold arch holding a rolled parchment scroll; tapping it (or
     the button) unrolls the scroll downward to show the muhurtham.
     calendar: the month on a paper calendar; the day gets ringed by hand.
     seal: a gatefold card closed with the card's wax seal opens.
     scratch: three gold foil circles the guest scratches off. */
  function dateHtml(d, time, first, second) {
    var kind = T.fx.date;
    var when = time ? esc(time) + ' onwards' : '';
    var btn = '<button class="mi-btn mi-arch__btn" type="button" data-mi-reveal-btn>Reveal the date</button>';
    var parch = '--parch:url(' + new URL(ASSET + 'motion-scroll-paper.webp', location.href).href + ')';
    var line = '<p class="mi-dbox__line">' + esc(d.weekday) + ', ' + esc(d.day) + ' ' + esc(d.month) + ' ' + esc(d.year) + (when ? '<br>' + when : '') + '</p>';
    if (kind === 'calendar') {
      var lead = new Date(d.year, d.m, 1).getDay(), days = new Date(d.year, d.m + 1, 0).getDate(), cells = [];
      'SMTWTFS'.split('').forEach(function (w) { cells.push('<span class="mi-cal__wd" aria-hidden="true">' + w + '</span>'); });
      for (var b = 0; b < lead; b++) cells.push('<span></span>');
      for (var n = 1; n <= days; n++) {
        cells.push(n === d.day
          ? '<span class="mi-cal__day mi-cal__day--on">' + n +
            '<svg class="mi-cal__ring" viewBox="0 0 60 60" aria-hidden="true"><path pathLength="1" d="M44 11 C33 3 11 7 7 23 C3 38 17 51 32 50 C48 49 57 35 52 21 C49 13 41 9 29 10"/></svg>' +
            '<i class="mi-burst" data-mi-burst aria-hidden="true"></i></span>'
          : '<span class="mi-cal__day">' + n + '</span>');
      }
      return '<div class="mi-dbox mi-cal mi-r" style="--d:120ms;' + parch + '">' +
          '<p class="mi-arch__title">Mark Your Calendar</p>' +
          '<p class="mi-arch__note">Tap the calendar to find our day</p>' +
          '<div class="mi-cal__card" data-mi-datebox role="button" tabindex="0" aria-label="Reveal the date" aria-expanded="false">' +
            '<div class="mi-cal__head">' + esc(d.month) + ' <span>' + esc(d.year) + '</span></div>' +
            '<div class="mi-cal__grid">' + cells.join('') + '</div>' +
          '</div>' + line + btn +
        '</div>';
    }
    if (kind === 'seal') {
      var ini = initials(first, second);
      return '<div class="mi-dbox mi-gate mi-r" style="--d:120ms;' + parch + ';--gpaper:url(' + new URL(art('env-paper.webp'), location.href).href + ')">' +
          '<p class="mi-arch__title">Reveal Our Date</p>' +
          '<p class="mi-arch__note">Tap the seal to open the card</p>' +
          '<div class="mi-gate__card" data-mi-datebox role="button" tabindex="0" aria-label="Open the card to reveal the date" aria-expanded="false">' +
            '<div class="mi-gate__inside">' +
              '<span class="mi-face__weekday">' + esc(d.weekday) + '</span>' +
              '<span class="mi-face__day">' + esc(d.day) + '</span>' +
              '<span class="mi-face__month">' + esc(d.month) + ' ' + esc(d.year) + '</span>' +
              (when ? '<span class="mi-face__time">' + when + '</span>' : '') +
            '</div>' +
            '<div class="mi-gate__door mi-gate__door--l"></div><div class="mi-gate__door mi-gate__door--r"></div>' +
            '<span class="mi-gate__seal">' + artImg('env-seal.webp', 'mi-gate__seal-img') + '<span class="mi-gate__ini">' + ini + '</span></span>' +
            '<i class="mi-burst" data-mi-burst aria-hidden="true"></i>' +
          '</div>' + btn +
        '</div>';
    }
    if (kind === 'scratch') {
      var spot = function (val, label) {
        return '<div class="mi-scratch__spot"><span class="mi-scratch__val">' + val + '</span><span class="mi-scratch__lbl">' + label + '</span>' +
          '<canvas class="mi-scratch__foil" aria-hidden="true"></canvas></div>';
      };
      return '<div class="mi-dbox mi-scratch mi-r" style="--d:120ms;' + parch + '">' +
          '<p class="mi-arch__title">Scratch to Reveal</p>' +
          '<p class="mi-arch__note">Scratch the three circles to see our date</p>' +
          '<div class="mi-scratch__row">' + spot(esc(d.day), 'Day') + spot(esc(d.month.slice(0, 3)), 'Month') + spot(esc(d.year), 'Year') +
            '<i class="mi-burst" data-mi-burst aria-hidden="true"></i></div>' +
          line + btn +
        '</div>';
    }
    /* The other five share the box: a heading, the thing to tap, the line
       with the weekday and time, the button. */
    var box = function (cls, title, note, tapLabel, inner, after) {
      return '<div class="mi-dbox mi-' + cls + ' mi-r" style="--d:120ms;' + parch + '">' +
          '<p class="mi-arch__title">' + title + '</p>' +
          '<p class="mi-arch__note">' + note + '</p>' +
          '<div class="mi-' + cls + '__tap" data-mi-datebox role="button" tabindex="0" aria-label="' + tapLabel + '" aria-expanded="false">' + inner +
            '<i class="mi-burst" data-mi-burst aria-hidden="true"></i></div>' +
          (after || '') + btn +
        '</div>';
    };
    var face = '<span class="mi-face__weekday">' + esc(d.weekday) + '</span>' +
      '<span class="mi-face__day">' + esc(d.day) + '</span>' +
      '<span class="mi-face__month">' + esc(d.month) + ' ' + esc(d.year) + '</span>' +
      (when ? '<span class="mi-face__time">' + when + '</span>' : '');
    var mon = esc(d.month.slice(0, 3));
    if (kind === 'flip') {
      var tile = function (val, label, i) {
        return '<span class="mi-flipd__tile" style="--i:' + i + '"><span class="mi-flipd__card">' +
          '<span class="mi-flipd__side mi-flipd__side--front" aria-hidden="true">&#10070;</span>' +
          '<span class="mi-flipd__side mi-flipd__side--back">' + val + '</span></span>' +
          '<span class="mi-flipd__lbl">' + label + '</span></span>';
      };
      return box('flipd', 'Our Big Day', 'Tap the tiles to turn them over', 'Reveal the date',
        tile(esc(d.day), 'Day', 0) + tile(mon, 'Month', 1) + tile(esc(d.year), 'Year', 2), line);
    }
    if (kind === 'ring') {
      return box('ringd', 'Reveal Our Date', 'Tap the ring box to open it', 'Open the ring box to reveal the date',
        '<span class="mi-ringd__lid"><span class="mi-ringd__out"></span><span class="mi-ringd__in">' +
          '<span class="mi-face__weekday">' + esc(d.weekday) + '</span><span class="mi-ringd__date">' + esc(d.day) + ' &middot; ' + mon + ' &middot; ' + esc(d.year) + '</span></span></span>' +
        '<span class="mi-ringd__base"><span class="mi-ringd__slot"><i class="mi-ringd__band"></i><i class="mi-ringd__gem"></i></span></span>',
        when ? '<p class="mi-dbox__line">' + when + '</p>' : '');
    }
    if (kind === 'diya') {
      return box('diya', 'Light the Lamp', 'Tap the lamp to reveal our date', 'Light the lamp to reveal the date',
        '<i class="mi-diya__glow"></i><i class="mi-diya__flame"></i><i class="mi-diya__wick"></i><i class="mi-diya__bowl"></i>',
        '<div class="mi-diya__date">' + face + '</div>');
    }
    if (kind === 'stamp') {
      return box('stamp', COLLEGE || CORP ? 'Mark Your Calendar' : 'Sealed with Love', 'Tap the paper to stamp our date', 'Stamp the date',
        '<span class="mi-stamp__ink"><span class="mi-stamp__top">Save the Date</span><span class="mi-stamp__day">' + esc(d.day) + '</span>' +
          '<span class="mi-stamp__my">' + mon + ' ' + esc(d.year) + '</span></span>' +
        '<i class="mi-stamp__tool"><i class="mi-stamp__knob"></i><i class="mi-stamp__neck"></i><i class="mi-stamp__foot"></i></i>', line);
    }
    if (kind === 'tag') {
      return box('tagd', 'A Little Note for You', 'Tap the bow to untie it', 'Untie the bow to reveal the date',
        '<i class="mi-tagd__string"></i><span class="mi-tagd__tag"><i class="mi-tagd__hole"></i>' + face + '</span>' +
        '<i class="mi-tagd__loop mi-tagd__loop--l"></i><i class="mi-tagd__loop mi-tagd__loop--r"></i><i class="mi-tagd__tail mi-tagd__tail--l"></i><i class="mi-tagd__tail mi-tagd__tail--r"></i><i class="mi-tagd__knot"></i>');
    }
    return '' +
          '<div class="mi-arch mi-r" style="--d:120ms">' +
            '<p class="mi-arch__title">Reveal Our Date</p>' +
            '<p class="mi-arch__note">' + (T.tamil ? 'Tap the scroll to reveal the muhurtham' : 'Tap the scroll to reveal our date') + '</p>' +
            '<div class="mi-scroll" data-mi-scroll role="button" tabindex="0" aria-label="Reveal the date" aria-expanded="false">' +
              img('motion-scroll-rod.webp', 'mi-scroll__rod mi-scroll__rod--top') +
              '<div class="mi-scroll__paper" style="--parch:url(' + new URL(ASSET + 'motion-scroll-paper.webp', location.href).href + ')">' +
                '<span class="mi-scroll__weekday">' + esc(d.weekday) + '</span>' +
                '<span class="mi-scroll__day">' + esc(d.day) + '</span>' +
                '<span class="mi-scroll__month">' + esc(d.month) + ' ' + esc(d.year) + '</span>' +
                (time ? '<span class="mi-scroll__time">' + esc(time) + ' onwards</span>' : '') +
              '</div>' +
              img('motion-scroll-rod.webp', 'mi-scroll__rod mi-scroll__rod--bottom') +
              '<div class="mi-burst" data-mi-burst aria-hidden="true"></div>' +
            '</div>' +
            '<button class="mi-btn mi-arch__btn" type="button" data-mi-reveal-btn>Reveal the date</button>' +
          '</div>';
  }

  /* Moments, other than the 3D ring (T.fx.moments). stack: a pile of framed
     prints, the top one dealt to the back every few seconds; film: a tilted
     film strip that drifts sideways; arches: arched gold frames that rise in
     one after another. Every photo opens the full-size viewer. */
  function momentsHtml(gallery) {
    var kind = T.fx.moments, n = gallery.length;
    var photo = function (i, cls, extra, copy) {
      return '<button class="' + cls + '" type="button" data-photo="' + i + '"' + (extra || '') +
        (copy ? ' tabindex="-1" aria-hidden="true"' : ' aria-label="View photo ' + (i + 1) + ' of ' + n + '"') + '>' +
        '<img src="' + esc(gallery[i]) + '" alt="" loading="' + (i < 3 && !copy ? 'eager' : 'lazy') + '" draggable="false"></button>';
    };
    var hint = function (text, d) { return '<p class="mi-moments__hint mi-r" style="--d:' + d + 'ms">' + text + '</p>'; };
    var gbtn = function (k, label, path) {
      return '<button class="mi-gbtn" type="button" data-mi-gal="' + k + '" aria-label="' + label + '">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    };
    var controls = function (arrows) {
      return '<div class="mi-gallery__controls mi-r" style="--d:200ms" role="group" aria-label="Photo controls">' +
        (arrows ? gbtn('prev', 'Previous photo', 'M15 5 L8 12 L15 19') : '') +
        '<button class="mi-gbtn mi-gbtn--toggle" type="button" data-mi-gal="toggle" aria-label="Pause photos" aria-pressed="false">' +
          '<svg class="mi-gbtn__pause" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 V19 M16 5 V19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
          '<svg class="mi-gbtn__play" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/></svg></button>' +
        (arrows ? gbtn('next', 'Next photo', 'M9 5 L16 12 L9 19') : '') +
      '</div>';
    };
    var i, out = '';
    if (kind === 'stack') {
      for (i = 0; i < n; i++) out += photo(i, 'mi-stack__card', ' style="--k:' + i + ';--tilt:' + [-5, 4, -2, 6, -4, 3, -6, 2][i % 8] + '"');
      return '<div class="mi-stack mi-r" style="--d:120ms" data-mi-stack>' + out + '</div>' +
        hint(n > 1 ? 'Tap to view, swipe for more' : 'Tap the photo to view', 160) + (n > 1 ? controls(true) : '');
    }
    if (kind === 'frames') {
      /* Framed prints going round in an endless row inside the screen (user 2026-12-19:
         "side by side ... like scroll type", then "circular scroll type within screen"):
         each photo whole in its own shape, an ivory mat in a double gold frame. The print in
         the middle is full size, its neighbours a little smaller; the row moves one print every
         few seconds and after the last comes the first again. Three copies of the set make the
         loop seamless (only the middle one is read out and reachable by keyboard). */
      var set = function (copy) { var o = ''; for (var k = 0; k < n; k++) o += photo(k, 'mi-frame', '', copy); return o; };
      var row = n > 1 ? set(true) + set(false) + set(true) : set(false);
      var nb = function (d, label, path) { return '<button class="mi-gbtn" type="button" data-mi-fr="' + d + '" aria-label="' + label + '"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'; };
      return '<div class="mi-frames mi-r" style="--d:120ms" data-mi-frames><div class="mi-frames__track">' + row + '</div></div>' +
        hint(n > 1 ? 'Tap to view, swipe for more' : 'Tap the photo to view', 200) +
        (n > 1 ? '<div class="mi-frames__nav mi-r" style="--d:240ms" role="group" aria-label="Photo controls">' +
          nb(-1, 'Previous photo', 'M15 5 L8 12 L15 19') +
          '<button class="mi-gbtn mi-gbtn--toggle" type="button" data-mi-fr="toggle" aria-label="Pause photos" aria-pressed="false">' +
            '<svg class="mi-gbtn__pause" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 V19 M16 5 V19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
            '<svg class="mi-gbtn__play" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/></svg></button>' +
          nb(1, 'Next photo', 'M9 5 L16 12 L9 19') +
        '</div>' : '');
    }
    if (kind === 'film') {
      /* Two identical runs side by side: the strip moves one run's width and
         starts over without a seam. Short galleries repeat to fill a run. */
      var run = [], reps = Math.max(1, Math.ceil(5 / n));
      for (var r = 0; r < reps; r++) for (i = 0; i < n; i++) run.push([i, r > 0]);
      var strip = run.map(function (p) { return photo(p[0], 'mi-film__frame', '', p[1]); }).join('') +
        run.map(function (p) { return photo(p[0], 'mi-film__frame', '', true); }).join('');
      return '<div class="mi-film mi-r" style="--d:120ms;--frames:' + run.length + '" data-mi-film><div class="mi-film__track">' + strip + '</div></div>' +
        hint('Tap a photo to view', 160) + controls(false);
    }
    if (kind === 'lights') {
      /* Rows of up to three prints clipped to a sagging string of fairy
         lights; each print hangs from the wire where it is pinned. */
      var rows = [];
      for (i = 0; i < n; i += 3) rows.push(gallery.slice(i, i + 3).map(function (src, j) { return i + j; }));
      var sag = function (x) { return (2 + 40 * x * (1 - x)) / 20; };   // 0..1 of the wire's height
      return '<div class="mi-lights">' + rows.map(function (row, ri) {
        var m = row.length, bulbs = '', pics = '';
        for (var b = 0; b < 9; b++) {
          var bx = (b + .5) / 9;
          bulbs += '<i class="mi-lights__bulb" style="left:' + (bx * 100).toFixed(1) + '%;--sy:' + sag(bx).toFixed(3) + ';--dl:' + ((b * 470 + ri * 230) % 2400) + 'ms"></i>';
        }
        row.forEach(function (pi, j) {
          var x = m === 1 ? .5 : (j + .5) / m;
          pics += photo(pi, 'mi-lights__print mi-r', ' style="left:' + (x * 100).toFixed(1) + '%;--sy:' + sag(x).toFixed(3) + ';--rot:' + [-4, 3, -2][j] +
            'deg;--d:' + (160 + ri * 140 + j * 70) + 'ms;--du:' + (4.6 + j * .7).toFixed(1) + 's"');
        });
        return '<div class="mi-lights__row"><svg class="mi-lights__wire" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 2 Q50 42 100 2"/></svg>' + bulbs + pics + '</div>';
      }).join('') + '</div>' + hint('Tap a photo to view', 420);
    }
    if (kind === 'swing') {
      /* Framed photos hung on the wall from a nail, each swaying at its own pace. */
      for (i = 0; i < n; i++) {
        out += photo(i, 'mi-swing__frame mi-r', ' style="--d:' + [120, 200, 260, 310, 350, 380, 400, 415][i] + 'ms;--du:' + (3.4 + (i * .53) % 1.6).toFixed(2) + 's;--dl:-' + ((i * .9) % 3).toFixed(1) + 's"')
          .replace('<img', '<span class="mi-swing__body"><svg class="mi-swing__wire" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="M12 30 L50 2 L88 30"/></svg><i class="mi-swing__nail"></i><img')
          .replace('</button>', '</span></button>');
      }
      return '<div class="mi-swing mi-swing--' + n + '">' + out + '</div>' + hint('Tap a photo to view', 440);
    }
    if (kind === 'album' || kind === 'coverflow' || kind === 'spotlight') {
      var more = n > 1;
      if (kind === 'album') {
        out = '<div class="mi-album mi-r" style="--d:120ms" data-mi-slides><div class="mi-album__cover"></div>' +
          photo(0, 'mi-album__page', '') + '</div>';
      } else if (kind === 'coverflow') {
        for (i = 0; i < n; i++) out += photo(i, 'mi-cflow__item', '');
        out = '<div class="mi-cflow mi-r" style="--d:120ms" data-mi-slides>' + out + '</div>';
      } else {
        var dots = '';
        for (i = 0; i < n; i++) dots += '<i class="mi-spot__dot' + (i ? '' : ' is-on') + '"></i>';
        for (i = 0; i < n; i++) out += '<img class="mi-spot__img' + (i ? '' : ' is-on') + '" src="' + esc(gallery[i]) + '" alt="" loading="' + (i < 2 ? 'eager' : 'lazy') + '" draggable="false">';
        out = '<div class="mi-spot mi-r" style="--d:120ms" data-mi-slides><i class="mi-spot__beam" aria-hidden="true"></i>' +
          '<button class="mi-spot__frame" type="button" data-photo="0" aria-label="View photo 1 of ' + n + '">' + out + '</button>' +
          (more ? '<span class="mi-spot__dots" aria-hidden="true">' + dots + '</span>' : '') + '</div>';
      }
      return out + hint(more ? 'Tap to view, swipe for more' : 'Tap the photo to view', 160) + (more ? controls(true) : '');
    }
    /* arches: one entrance per frame, the gaps shrinking down the set. */
    var delays = [120, 210, 280, 335, 380, 415, 440, 460];
    /* Rows of three: the middle frame of a full row sits a little higher. */
    var threes = n === 3 || n > 4;
    for (i = 0; i < n; i++) {
      var mid = threes && i % 3 === 1 && i + 1 < n;
      out += photo(i, 'mi-archph mi-r' + (mid ? ' is-mid' : ''), ' style="--d:' + delays[i] + 'ms"');
    }
    /* Telugu Pelli: taller, narrower arches that fill the screen (2026-12-12). */
    return '<div class="mi-arches mi-arches--' + n + (T.slug === 'telugu-pelli' ? ' mi-arches--tall' : '') + '" data-mi-arches>' + out + '</div>' + hint('Tap a photo to view', 480);
  }

  /* Party: the name already is the design's title ("House Party"), so its title block would repeat it. */
  function partyNamed(data) {
    if (data.eventType !== 'party' && data.eventType !== 'college-events') return false;   // + College (2026-12-22)
    var script = String(T.title || '').split('|')[0].toLowerCase().replace(/[’']/g, '').trim();
    return !!script && String(data.title || '').toLowerCase().replace(/[’']/g, '').indexOf(script) >= 0;
  }

  /* Birthday title under the name: the card's theme word, a "Turning N" badge and "6th Birthday Party". */
  function bdayTitle(data) {
    var t = String(T.title || (OCC_MI[data.eventType] || {}).title || 'Happy Birthday|Birthday Celebration').split('|');
    var n = parseInt(data.years, 10);
    return '<div class="mi-bday mi-h" style="--d:520ms">' +
      '<span class="mi-bday__script">' + esc(t[0]) + '</span>' +
      (n > 0 ? '<span class="mi-bday__age"><small>' + (data.eventType === 'anniversary' ? 'Celebrating' : 'Turning') + '</small><b>' + esc(String(n)) + '</b></span>' : '') +
      '<span class="mi-bday__caps">' + esc(data.eventType === 'birthday' && window.IH && IH.weddingDesigns && IH.weddingDesigns.bdayCaps
        ? (n > 0 ? ordinal(n) + ' ' + IH.weddingDesigns.bdayCaps(t[1]) : IH.weddingDesigns.bdayCaps(t[1], true))
        : n > 0 ? ordinal(n) + ' ' + (t[1] || 'Birthday') : (t[1] || '')) + '</span>' +
    '</div>';
  }

  function build(data) {
    if (window.IH && IH.weddingDesigns && IH.weddingDesigns.ownData) data = IH.weddingDesigns.ownData(data);   // own fields only
    /* Festival heading: an empty or generic title becomes the card's own festival name (user 2026-12-20). */
    if ((data.eventType === 'festival' || data.eventType === 'wishes') && window.IH && IH.weddingDesigns && IH.weddingDesigns.festTitle) data = Object.assign({}, data, { title: IH.weddingDesigns.festTitle(data.title, data.template) || data.title });
    WISH = data.eventType === 'wishes';
    WISH_FOR = WISH && data.personName && IH.weddingDesigns && IH.weddingDesigns.wishFor ? IH.weddingDesigns.wishFor(data.personName) : '';
    COLLEGE = data.eventType === 'college-events';
    CORP = data.eventType === 'corporate';
    if (data.eventType === 'college-events' && window.IH && IH.weddingDesigns && IH.weddingDesigns.collegeTitle) data = Object.assign({}, data, { title: IH.weddingDesigns.collegeTitle(data.title, data.template),
      additionalTitle: IH.weddingDesigns.collegeHeader(data.additionalTitle, data.organization || data.hostName) });
    if (/^(corporate|school-events|community-events)$/.test(data.eventType) && window.IH && IH.weddingDesigns && IH.weddingDesigns.collegeHeader) data = Object.assign({}, data, { additionalTitle: IH.weddingDesigns.collegeHeader(data.additionalTitle, data.organization || data.hostName) });   // typed organization, not the sample
    if (data.eventType === 'party' && window.IH && IH.weddingDesigns && IH.weddingDesigns.partyTitle) data = Object.assign({}, data, { title: IH.weddingDesigns.partyTitle(data.title, data.template),
      additionalTitle: IH.weddingDesigns.partyHeader(data.additionalTitle, data.hostName) });
    if (data.eventType === 'birthday' && window.IH && IH.weddingDesigns && IH.weddingDesigns.bdayTitleText) data = Object.assign({}, data, { title: IH.weddingDesigns.bdayTitleText(data.title) });
    /* Wishes: a greeting, so no date, countdown, venue or programme screens. */
    if (WISH) data = Object.assign({}, data, { date: '', time: '', venue: '', address: '', showCountdown: false, showMaps: false, haldi: false, mehndi: false, ceremony: false, reception: false });
    var engaged = data.eventType === 'engagement';
    var first = data.groomName || 'Groom';
    var second = data.brideName || 'Bride';
    var firstParents = data.groomParents, secondParents = data.brideParents;
    var firstRel = 'Son of', secondRel = 'Daughter of';
    if (data.namesSwapped) {
      var t = first; first = second; second = t;
      t = firstParents; firstParents = secondParents; secondParents = t;
      t = firstRel; firstRel = secondRel; secondRel = t;
    }
    /* Birthday cards: one name and the age, no couple or families (as the Card). */
    var bday = data.eventType === 'birthday';
    if (bday) { first = data.personName || 'The Birthday Star'; second = ''; firstParents = secondParents = ''; }
    /* Baby Shower / Naming Ceremony: one name (the mom-to-be or parents-to-be, or the baby),
       with "Son of ..." or "Awaiting ..." under it, as the Card. */
    var OCC = OCC_MI[data.eventType] || null, solo = bday || !!OCC, nameLabel = '', soloRel = '', soloAfter = '';
    if (OCC) {
      var naming = data.eventType === 'naming-ceremony', fest = data.eventType === 'festival', shower = data.eventType === 'baby-shower';
      /* Anniversary: the couple in one line ("Ravi & Priya"), as the Card. */
      var annivNames = data.eventType === 'anniversary' && !data.personName && data.groomName && data.brideName
        ? (data.namesSwapped ? data.brideName + ' & ' + data.groomName : data.groomName + ' & ' + data.brideName) : '';
      first = String((fest || OCC.useTitle ? data.title : naming ? data.babyName || data.personName : annivNames || data.personName || (shower ? data.babyName : '')) || OCC.fallback); second = ''; firstParents = secondParents = '';
      var daughter = /daughter/i.test(String(data.babyRelation || ''));
      if (!fest && naming && (data.babyName || data.personName)) nameLabel = 'Our ' + (daughter ? 'Daughter' : 'Son');
      if (shower && data.personName && /&/.test(data.personName)) nameLabel = 'Parents-to-be';
      if (naming && data.parentsName) { soloRel = (daughter ? 'Daughter' : 'Son') + ' of'; soloAfter = data.parentsName; }
      if (shower && data.babyName && data.personName) { soloRel = 'Awaiting'; soloAfter = data.babyName; }
      /* Party: the guest of honour and theme under the name, as the Card ("In honour of Nava Deep · Theme: gold"). */
      /* College: event type, department and course under the name, as the Card ("Annual day · Mechanical · B Session"). */
      if (data.eventType === 'college-events' && IH.weddingDesigns && IH.weddingDesigns.occasionDetail) { soloRel = ''; soloAfter = IH.weddingDesigns.occasionDetail(data, { occasion: 'college-events' }); }
      if (data.eventType === 'party' && data.personName) { soloRel = 'In honour of'; soloAfter = data.personName + (String(data.theme || '').trim() ? ' · Theme: ' + String(data.theme).trim() : ''); }
    }
    /* Empty lines fall back to the editor's own wording (create.js); the Tamil
       greeting stays with the Tamil card. */
    var kicker = lines(data.additionalTitle || (T.tamil ? SAMPLE.additionalTitle : bday ? (data.hostName || 'YOU ARE INVITED') : OCC ? OCC.kicker + (OCC.greet ? '\n' + OCC.greet : data.hostName ? '\n' + data.hostName : '') : 'A BLESSED BEGINNING\nWith the blessings of our parents'));
    if (WISH) kicker = ['WARM WISHES'];   // the person the wish is for sits under the greeting (user 2026-12-24)
    var intro = lines(data.additionalSubtitle || (T.tamil ? SAMPLE.additionalSubtitle : bday ? 'Please join us to celebrate the birthday of' : OCC ? OCC.intro : 'WITH JOY IN OUR HEARTS\nWe joyfully invite you to celebrate the wedding of'));
    if (solo && intro.length === 1) intro = ['', intro[0]];
    if (engaged) intro = intro.map(function (l) { return l.replace(/(marriage|wedding) of/i, 'engagement of'); });
    var reception = data.eventType === 'reception';
    if (reception) intro = intro.map(function (l) { return /reception/i.test(l) ? l : l.replace(/(marriage|wedding) of/i, 'wedding reception of'); });
    var d = fmtDate(data.date);
    var time = fmtTime(data.time);
    var events = WISH ? [] : eventsOf(data);
    var gallery = (data.showGallery !== false && data.gallery) ? data.gallery.filter(Boolean).slice(0, 8) : [];
    var venuePhoto = data.venueImage || (T.tamil ? ASSET + 'tp-venue-default.webp' : BASE + 'images/templates/venue-default.webp');
    var map = data.showMaps !== false ? mapsUrl(data) : '';
    var html = [];

    /* Every wedding card (Tamil Thirumanam, Telugu Pelli and the rest):
       mi--compact = wide envelope on every device, venue photo above the
       details on phones, steady Save the Date with no reveal button;
       mi--wed = the engine cards' fitted first screen; mi--tt = Tamil's. */
    /* (2026-12-17: every category, not only weddings; each category's own
       opener keeps its look, the envelope rules only touch .mi-env cards.) */
    html.push('<div class="mi mi--compact' + (T.tamil ? ' mi--tt' : ' mi--wed') + '" data-mi>');
    html.push(envelopeHtml(first, second, bday ? 'birthday' : OCC ? data.eventType : reception ? 'reception' : engaged));
    html.push(curtainHtml());
    html.push('<main class="mi-page" data-mi-page>');

    /* 1. Hero: the same words as the Card / Host Page hero (greeting, title,
       subtitle, names with parents, tagline). Plays when the doors open. */
    var person = function (name, rel, parents, dName, dRel) {
      return '<span class="mi-person">' +
        '<span class="mi-name mi-h mi-h--lead" style="--d:' + dName + 'ms;--len:' + Math.max(4, String(name).trim().length) + '">' + esc(name) + '</span>' +
        (parents ? '<span class="mi-parents mi-h" style="--d:' + dRel + 'ms"><em>' + rel + '</em>' + esc(parents) + '</span>' : '') +
      '</span>';
    };
    var pk = '<span class="mi-pk' + (T.tamil ? '' : ' mi-pk--gold') + '" aria-hidden="true"><i class="mi-pk__pasupu"></i><i class="mi-pk__kumkuma"></i></span>';
    html.push('<section class="mi-s mi-hero' + (!T.tamil && data.photo ? ' mi-hero--photo' : '') + '" data-mi-hero>' + scene('hero') +
      petals(12) +
      (T.tamil ? img('tp-toran.webp', 'mi-hero__toran') +
        '<div class="mi-hero__bells">' + img('bells-left.webp', 'mi-bell mi-bell--left') + img('bells-right.webp', 'mi-bell mi-bell--right') + '</div>' : '') +
      '<div class="mi-hero__inner">' +
        (T.tamil ? img('tp-ganesha.webp', 'mi-crest mi-h mi-h--fade', 'style="--d:0ms"') +
          '<p class="mi-greeting mi-h" lang="ta" style="--d:100ms"><span>ஸ்ரீரஸ்து</span><span>சுபமஸ்து</span><span>அவிக்னமஸ்து</span></p>'
          : (data.photo ? '<img src="' + esc(data.photo) + '" class="mi-hero-photo mi-h mi-h--fade" style="--d:0ms" alt="" onerror="this.style.display=\'none\'">' : crestHtml())) +
        (kicker[0] ? '<p class="mi-kicker mi-h" style="--d:170ms">' + esc(kicker[0]) + '</p>' : '') +
        (kicker[1] ? '<p class="mi-kicker-sub mi-h" style="--d:210ms">' + esc(kicker.slice(1).join(' ')) + '</p>' : '') +
        (intro[0] ? '<p class="mi-eyebrow mi-h" style="--d:250ms">' + esc(intro[0]) + '</p>' : '') +
        (intro.length > 1 ? '<p class="mi-lead mi-h" style="--d:280ms">' + esc(intro.slice(1).join(' ')) + '</p>' : '') +
        (OCC ? (nameLabel ? '<p class="mi-kicker-sub mi-h" style="--d:300ms">' + esc(nameLabel) + '</p>' : '') +
          '<h1 class="mi-names mi-names--solo' + (first.length > 11 ? ' mi-names--long' : '') + '">' + person(first, soloRel, soloAfter, 340, 520) + '</h1>' + (data.eventType === 'festival' || data.eventType === 'other' || WISH || partyNamed(data) ? '' : bdayTitle(data)) +
          (WISH && data.personName ? '<p class="mi-wish-for mi-h" style="--d:600ms">' + esc(IH.weddingDesigns.wishFor(data.personName)) + '</p>' : '') +
          (function (tg) {   // a tagline that only repeats the caps above ("Naming Ceremony") is not printed twice
            var caps = data.eventType === 'festival' || data.eventType === 'other' || WISH || partyNamed(data) ? '' : String(T.title || OCC.title || '').split('|').pop().trim().toLowerCase();
            return tg && String(tg).trim().toLowerCase() === caps ? '' : '<p class="mi-tagline mi-h" style="--d:680ms">' + esc(tg) + '</p>';
          })(data.eventType === 'festival' || OCC.useTitle ? OCC.tag : data.title || OCC.tag) :
        bday ? '<h1 class="mi-names mi-names--solo' + (String(first).length > 11 ? ' mi-names--long' : '') + '">' + person(first, '', '', 340, 0) + '</h1>' + bdayTitle(data) +
          '<p class="mi-tagline mi-h" style="--d:680ms">' + esc(data.title || 'Let us make it a day to remember') + '</p>' :
        '<h1 class="mi-names' + (Math.max(String(first).length, String(second).length) > 11 ? ' mi-names--long' : '') + '">' +
          person(first, firstRel, firstParents, 340, 520) +
          '<span class="mi-amp mi-h mi-h--fade" style="--d:560ms">&amp;</span>' +
          person(second, secondRel, secondParents, 440, 600) +
        '</h1>' +
        '<p class="mi-tagline mi-h" style="--d:680ms">Two souls ' + pk + ' One beautiful journey</p>') +
      '</div>' +
      (T.tamil ? img('kuthuvilakku-left.webp', 'mi-lamp mi-lamp--left') + img('kuthuvilakku-right.webp', 'mi-lamp mi-lamp--right')
        : data.eventType === 'other' && (!OPENER_FAMILIES[T.family] || /^(engagement|reception|anniversary)$/.test(T.family)) ? ''   // Other: no couple figure (user 2026-12-25)
        : artImg('couple.webp', 'mi-couple mi-h mi-h--fade', 'style="--d:760ms"')) +
      '<span class="mi-glow mi-glow--left" aria-hidden="true"></span><span class="mi-glow mi-glow--right" aria-hidden="true"></span>' +
    '</section>');

    /* 1b. Wishes (user 2026-12-24): a second screen like the host page's "A Wish For You" -
       a framed wish with the uploaded photo, the greeting, "My dear …", the message and the sender. */
    if (WISH) {
      var wishImg = data.photo ? '<img class="mi-wishcard__photo" src="' + esc(data.photo) + '" alt="" onerror="this.style.display=\'none\'">'
        : (T.crest ? '<img class="mi-wishcard__crest" src="' + esc(BASE + T.crest) + '" alt="" aria-hidden="true" onerror="this.style.display=\'none\'">' : '');
      html.push('<section class="mi-s mi-wishcard" data-mi-reveal>' + scene('date') +
        '<p class="mi-kicker mi-r" style="--d:0ms">WARM WISHES</p>' +
        heading('A Wish For You', 60) +
        '<div class="mi-wishcard__panel mi-r" style="--d:180ms"><span class="mi-wishcard__corner mi-wishcard__corner--tl"></span><span class="mi-wishcard__corner mi-wishcard__corner--tr"></span>' +
          '<span class="mi-wishcard__corner mi-wishcard__corner--bl"></span><span class="mi-wishcard__corner mi-wishcard__corner--br"></span>' +
          wishImg +
          '<p class="mi-wishcard__intro">Wishing you a very</p>' +
          '<p class="mi-wishcard__title">' + esc(first) + '</p>' +
          (WISH_FOR ? '<p class="mi-wishcard__for">' + esc(WISH_FOR) + '</p>' : '') +
          (data.message ? '<p class="mi-wishcard__msg">' + lines(data.message).map(esc).join('<br>') + '</p>' : '') +
          '<span class="mi-wishcard__rule" aria-hidden="true"><i></i></span>' +
          (data.hostName ? '<p class="mi-wishcard__from">With love from<b>' + esc(data.hostName) + '</b></p>' : '') +
        '</div>' +
      '</section>');
    }

    /* 2. Save the Date + countdown, on ONE screen: the date scroll first,
       then the shared countdown (js/countdown.js, same numbers as the Card and
       Host Page). After the date the countdown counts up and its heading
       swaps to "Happily married for". */
    var cd = window.IH && IH.countdown;
    var countHtml = '';
    if (data.showCountdown !== false && data.date && cd) {
      var iso = data.time ? data.date + 'T' + data.time : data.date;
      countHtml =
        '<div class="mi-countblock">' +
          '<h2 class="mi-heading mi-heading--sub mi-r" style="--d:' + (d ? 380 : 0) + 'ms"><span class="mi-heading__line"></span>' +
            '<span data-cd-since="' + esc(cd.sinceTitle(data.eventType)) + '">' + (bday ? 'Counting Down to the Party' : OCC ? OCC.countdown : 'Counting Down to Forever') + '</span>' +
            '<span class="mi-heading__line"></span></h2>' +
          '<p class="mi-note mi-r" style="--d:' + (d ? 440 : 80) + 'ms" data-cd-since="Thank you for being part of our celebration.">We cannot wait to celebrate this beautiful moment with you.</p>' +
          '<div class="mi-count">' + cd.markup(iso, 'mi-cd', data.eventType) + '</div>' +
        '</div>';
    }
    if (d || countHtml) {
      html.push('<section class="mi-s mi-reveal-date' + (countHtml ? ' mi-countdown site-count-section' : '') + (d ? '' : ' mi-countdown--solo') + '" data-mi-reveal>' + scene('date') +
        (d ?
          heading('Save the Date', 0) +
          dateHtml(d, time, first, second)
        : '') +
        countHtml +
      '</section>');
    }

    /* 3. Venue (Card order: venue, then the programme). */
    if (data.venue || data.address) {
      var venueTitle = window.IH && IH.weddingDesigns && IH.weddingDesigns.venueTitle ? IH.weddingDesigns.venueTitle(data.eventType) : '';
      var dateLine = d ? esc(d.weekday) + ' &middot; ' + esc(d.day + ' ' + d.month + ' ' + d.year) + (time ? ' &middot; ' + esc(time) : '') : '';
      html.push('<section class="mi-s mi-venue" data-mi-reveal>' + scene('venue') +
        heading(COLLEGE ? 'Event Venue & Details' : venueTitle || 'Venue & Details', 0) +
        '<figure class="mi-venue__photo mi-r mi-r--clip" style="--d:100ms"><img src="' + esc(venuePhoto) + '" alt="' + esc(data.venue || 'Wedding venue') +
          '" loading="lazy" onerror="this.closest(\'figure\').style.display=\'none\'"></figure>' +
        '<div class="mi-venue__body">' +
        (venueTitle && OCC && /venue$/i.test(String(OCC.venue).trim()) ? '' :   // the heading already says the venue (no "Farewell Venue" twice, no "School / Event Venue")
        '<p class="mi-venue__label mi-r" style="--d:220ms">' + (bday ? 'Birthday Party' : OCC ? OCC.venue : reception ? 'Wedding Reception' : engaged ? 'Engagement Ceremony' : 'Wedding Ceremony') + '</p>') +
        (data.venue ? '<p class="mi-venue__name mi-r" style="--d:260ms">' + esc(data.venue) + '</p>' : '') +
        (dateLine ? '<p class="mi-venue__when mi-r" style="--d:300ms">' + dateLine + '</p>' : '') +
        (data.address ? '<p class="mi-venue__address mi-r" style="--d:330ms">' + esc(data.address) + '</p>' : '') +
        (map ? '<a class="mi-btn mi-r" style="--d:380ms" href="' + esc(map) + '" target="_blank" rel="noopener noreferrer">View location</a>' : '') +
        '</div>' +
      '</section>');
    }

    /* With the blessings block hidden, the message closes the venue part (as on the Card). */
    if (!solo && data.message && data.showBlessings === false) {
      html.push('<section class="mi-s mi-words" data-mi-reveal>' +
        '<p class="mi-message mi-r">' + lines(data.message).map(esc).join('<br>') + '</p>' +
      '</section>');
    }

    /* 4. Programme as a path: a glowing gold road winds past an arched picture
       of each function (FLUX scenes); tapping one opens its details. The road
       draws itself and each stop arrives as the road reaches it. */
    if (events.length) {
      var pin = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 22s7-6.6 7-12a7 7 0 1 0-14 0c0 5.4 7 12 7 12z" style="fill:var(--mi-maroon);stroke:var(--mi-gold-lt)" stroke-width="1.6"/><circle cx="12" cy="10" r="2.6" style="fill:var(--mi-gold-lt)"/></svg>';
      html.push('<section class="mi-s mi-programme mi-fns" data-mi-reveal>' + scene('path') +
        heading(bday ? 'Party Programme' : OCC ? OCC.programme : reception ? 'Reception Celebrations' : engaged ? 'Engagement Celebrations' : 'Wedding Celebrations', 0) +
        '<p class="mi-note mi-r" style="--d:80ms">' + (bday ? 'Join us for games, cake, good food and dancing.' : OCC ? OCC.note : reception ? 'Please join us for an evening of dinner, music and dance as we celebrate our marriage.' : engaged ? 'Please join us as our two families celebrate the engagement.'
          : 'Please join us across all ceremonial rituals as we celebrate our auspicious union.') + '</p>' +
        '<div class="mi-path mi-path--' + events.length + '" data-mi-path>' +
          '<svg class="mi-path__svg" aria-hidden="true"><path class="mi-path__glow"/><path class="mi-path__line"/></svg>' +
          '<ol class="mi-path__stops">' +
          events.map(function (e, i) {
            var ed = fmtDate(e.date);
            return '<li class="mi-stop">' +
              '<button class="mi-stop__btn" type="button" data-mi-fn="' + i + '" aria-haspopup="dialog">' +
                '<span class="mi-stop__arch"><img src="' + art('fn-' + FN_SCENE[e.key] + '.webp') + '" alt="" loading="lazy"></span>' +
                '<span class="mi-stop__pin">' + pin + '</span>' +
                '<span class="mi-stop__label">' + esc(e.title) + '</span>' +
                '<span class="mi-stop__when">' + (ed ? esc(ed.weekday.slice(0, 3) + ', ' + ed.day + ' ' + ed.month.slice(0, 3)) : '') +
                  (e.time ? ' &middot; ' + esc(fmtTime(e.time)) : '') + '</span>' +
              '</button>' +
            '</li>';
          }).join('') +
          '</ol>' +
        '</div>' +
        '<p class="mi-path__hint mi-r" style="--d:200ms">' + (solo ? 'Tap an event for its details' : 'Tap a function for its details') + '</p>' +
      '</section>');
    }

    /* 5. Additional information (Card and Host show it after the programme). */
    /* Additional information is no longer shown on any card, host page or Motion invite (user 2026-12-21); the code stays for an easy return. */
    if (false && data.additionalInformation) {
      html.push('<section class="mi-s mi-info" data-mi-reveal>' +
        heading('Additional Information', 0) +
        /* One line per line typed, a small gold diamond between lines (user 2026-12-20). */
        '<div class="mi-info__card mi-r" style="--d:100ms">' + lines(data.additionalInformation).map(function (l) { return '<p>' + esc(l) + '</p>'; })
          .join('<i class="mi-info__sep" aria-hidden="true"></i>') + '</div>' +
      '</section>');
    }

    /* 6. Moments: gold-framed photos standing in a ring on a gold stage (3D carousel).
       One entrance for the whole stage; the frames ride with it. Short galleries are
       repeated round the ring so it always looks full; the repeats are hidden from
       screen readers and the keyboard. */
    if (gallery.length && T.fx.moments !== 'carousel') {
      html.push('<section class="mi-s mi-gallery mi-gallery--' + T.fx.moments + (data.eventType === 'wedding' || T.family === 'engagement' ? ' mi-gallery--wed' : '') + '" data-mi-reveal data-srcs="' + esc(gallery.join('\n')) + '">' + scene('gallery') +
        heading(COLLEGE ? 'Campus Moments' : 'Moments', 0) + momentsHtml(gallery) + '</section>');
    } else if (gallery.length) {
      var ringCount = gallery.length < 2 ? 1 : gallery.length * Math.ceil(8 / gallery.length);
      var ringCards = [];
      for (var gi = 0; gi < ringCount; gi++) {
        var pi = gi % gallery.length, copy = gi >= gallery.length;
        ringCards.push('<button class="mi-carousel__card" type="button" data-i="' + gi + '" data-photo="' + pi + '"' +
          (copy ? ' tabindex="-1" aria-hidden="true"' : ' aria-label="View photo ' + (pi + 1) + ' of ' + gallery.length + '"') + '>' +
          '<img src="' + esc(gallery[pi]) + '" alt="" loading="' + (gi < 3 ? 'eager' : 'lazy') + '" draggable="false">' +
          '<i class="mi-carousel__shade" aria-hidden="true"></i></button>');
      }
      html.push('<section class="mi-s mi-gallery' + (data.eventType === 'wedding' || T.family === 'engagement' ? ' mi-gallery--wed' : '') + '" data-mi-reveal>' + scene('gallery') +
        heading(COLLEGE ? 'Campus Moments' : 'Moments', 0) +
        '<div class="mi-carousel mi-r' + (ringCount === 1 ? ' mi-carousel--single' : '') + '" style="--d:120ms" data-mi-carousel>' +
          '<div class="mi-carousel__base" aria-hidden="true"></div>' +
          '<div class="mi-carousel__stage"><div class="mi-carousel__ring">' + ringCards.join('') + '</div></div>' +
          '<p class="mi-carousel__hint">Tap a photo to view</p>' +
        '</div>' +
        (gallery.length > 1 ?
          '<div class="mi-gallery__controls mi-r" style="--d:200ms" role="group" aria-label="Photo controls">' +
            '<button class="mi-gbtn" type="button" data-mi-gal="prev" aria-label="Previous photo">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
            '<button class="mi-gbtn mi-gbtn--toggle" type="button" data-mi-gal="toggle" aria-label="Pause photos" aria-pressed="false">' +
              '<svg class="mi-gbtn__pause" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 V19 M16 5 V19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
              '<svg class="mi-gbtn__play" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/></svg></button>' +
            '<button class="mi-gbtn" type="button" data-mi-gal="next" aria-label="Next photo">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
          '</div>' : '') +
      '</section>');
    }

    /* 7. Birthday: the message under "Join the celebration" (Card wording), on the blessings scene. */
    if (solo && data.message && !WISH) {   // Wishes: the message is on the wish card screen (1b)
      html.push('<section class="mi-s mi-blessings" data-mi-reveal>' + scene('blessings') +
        heading(OCC ? OCC.join : 'Join the Celebration', 0) +
        '<p class="mi-message mi-r" style="--d:120ms">' + lines(data.message).map(esc).join('<br>') + '</p>' +
        divider() +
        '<p class="mi-note mi-r" style="--d:240ms">' + (WISH && data.hostName ? 'With love from ' + esc(data.hostName) : OCC ? OCC.gift : 'Your presence is the best gift.') + '</p>' +
      '</section>');
    }
    /* 7. With the blessings of: the families, then the message (Card wording). */
    var leftTitle = data.namesSwapped ? "Bride's Family" : "Groom's Family";
    var rightTitle = data.namesSwapped ? "Groom's Family" : "Bride's Family";
    if (data.showBlessings !== false && (firstParents || secondParents)) {
      var side = function (title, parents, delay) {
        return parents ? '<div class="mi-family mi-r" style="--d:' + delay + 'ms"><span class="mi-family__name">' + title + '</span>' +
          '<span class="mi-family__parents">' + esc(parents) + ' and Family</span></div>' : '';
      };
      html.push('<section class="mi-s mi-blessings" data-mi-reveal>' + scene('blessings') +
        heading('With the Blessings of', 0) +
        '<div class="mi-families' + (firstParents && secondParents ? '' : ' mi-families--one') + '">' +
          side(leftTitle, firstParents, 120) + side(rightTitle, secondParents, 200) +
        '</div>' +
        divider() +
        '<p class="mi-message mi-r" style="--d:300ms">' +
          lines(data.message || 'Your presence and blessings will make our celebration even more special.').map(esc).join('<br>') + '</p>' +
      '</section>');
    }

    /* 8. Closing: Host "Stay Connected" words, Card actions (Call Host, Share). */
    var phone = String(data.phone || '').replace(/[^\d+]/g, '');
    /* Telugu Pelli + Tamil Thirumanam: ONE background on the closing screen, the card's bottom
       picture (temple lake, banana plants, lotus, elephants), as their Host Pages (2026-12-12). */
    var landDir = T.tamil ? ASSET : T.slug === 'telugu-pelli' ? BASE + 'images/invitation-assets/telugu-pelli/' : '';
    var landImg = function (file, cls) { return '<img src="' + landDir + file + '" class="' + cls + '" alt="" aria-hidden="true" onerror="this.style.display=\'none\'">'; };
    html.push('<section class="mi-s mi-closing' + (landDir ? ' mi-closing--land' + (T.tamil ? ' mi-closing--land-dark' : '') : '') + '" data-mi-reveal>' + (landDir ? '' : scene('closing')) +
      divider() +
      '<p class="mi-closing__script mi-r" style="--d:80ms">' + (WISH ? 'With All My Love' : COLLEGE ? 'We Would Be Happy to See You' : CORP ? 'We Would Be Delighted to Have You' : 'We Would Love to See You') + '</p>' +
      '<p class="mi-closing__sub mi-r" style="--d:140ms">' + (WISH ? 'Wishing you joy today and always.' : 'Thank you for being part of our celebration.') + '</p>' +
      '<p class="mi-closing__names mi-r" style="--d:200ms">' + esc(WISH ? data.hostName || first : first) + (second ? ' &amp; ' + esc(second) : '') + '</p>' +
      '<div class="mi-contact mi-r" style="--d:260ms">' +
        (phone && !WISH ? '<a class="mi-btn mi-btn--ghost" href="tel:' + esc(phone) + '">Call Host</a>' : '') +
        '<button class="mi-btn mi-btn--ghost" type="button" data-mi-share>Share</button>' +
      '</div>' +
      (landDir ? '<div class="mi-landscape" aria-hidden="true">' +
        landImg('tp-lake-temple.webp', 'mi-landscape__lake') +
        landImg('tp-banana-plant.webp', 'mi-land__banana mi-land__banana--left') +
        landImg('tp-banana-plant.webp', 'mi-land__banana mi-land__banana--right') +
        landImg('tp-foliage-bottom.webp', 'mi-land__lotus') +
        landImg('tp-elephant.webp', 'mi-elephant mi-elephant--left') +
        landImg('tp-elephant.webp', 'mi-elephant mi-elephant--right') +
      '</div>' : '') +
      '<p class="mi-credit mi-credit--clear">Created with <a href="' + BASE + 'index.html" target="_blank" rel="noopener">InviteAura</a>' +
        /* Guests who liked this design can make their own (GA4: utm_source=invite). */
        '<br><a class="mi-make" href="https://www.inviteaura.in/' +
          (/^[a-z0-9-]{1,100}$/.test(data.template || '') ? 'templates/' + data.template : 'templates.html') +
          '?utm_source=invite&amp;utm_medium=motion&amp;utm_campaign=' +
          (/^[a-z0-9-]{1,60}$/.test(data.eventType || '') ? data.eventType : 'invite') +
          '" target="_blank" rel="noopener">\u2728 Make your own invite free \u2192</a></p>' +
    '</section>');

    html.push('</main>');
    if (data.musicFile) {
      html.push('<button class="mi-music" type="button" data-mi-music aria-label="Play music" aria-pressed="false">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' +
      '</button><audio data-mi-audio loop preload="none" src="' + esc(data.musicFile) + '"></audio>');
    }
    /* Auto-play (user 2026-12-21: Tamil Thirumanam first, then every Motion card): the screens move
       on by themselves every 5 s (was 7 s) once the seal is opened; this button, above the music button,
       pauses and resumes it. */
    {
      html.push('<button class="mi-auto' + (data.musicFile ? '' : ' mi-auto--solo') + '" type="button" data-mi-auto aria-pressed="true" aria-label="Pause auto-play" title="Pause auto-play">' +
        '<svg class="mi-auto__pause" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>' +
        '<svg class="mi-auto__play" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>' +
      '</button>');
    }
    html.push('<button class="mi-replay" type="button" data-mi-replay aria-label="Replay the opening">&#8635; Replay</button>');
    /* Up / down arrows: previous and next screen. */
    var chevron = function (d) { return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; };
    html.push('<div class="mi-pager" data-mi-pager>' +
      '<button class="mi-pager__btn" type="button" data-mi-prev aria-label="Previous screen" title="Previous">' + chevron('M6 15 L12 9 L18 15') + '</button>' +
      '<button class="mi-pager__btn mi-pager__btn--next" type="button" data-mi-next aria-label="Next screen" title="Next">' + chevron('M6 9 L12 15 L18 9') + '</button>' +
    '</div>');
    html.push('</div>');
    return html.join('');
  }

  function unsupported(data) {
    return '<div class="mi-unsupported">' +
      '<p class="mi-unsupported__title">Motion Invite</p>' +
      '<p>The animated version is ready for selected wedding designs, with more on the way.</p>' +
      '<p>More designs are coming soon. Your Card and Host Page previews work for every design.</p>' +
    '</div>';
  }

  /* ---------- behaviour ---------- */
  function setupReveal(root, still) {
    var sections = root.querySelectorAll('[data-mi-reveal]');
    if (still || !('IntersectionObserver' in window)) {
      sections.forEach(function (s) { s.classList.add('is-in'); });
      return;
    }
    /* Fire once per section: re-animating on every scroll-by fights the reader. */
    var html = document.documentElement;
    var io = new IntersectionObserver(function (entries) {
      /* A dot or arrow jump (html.mi-paging) flies past several screens: starting each one's
         entrance on the way made the first jump judder (user 2026-12-20, phones: "stuck film
         wise 4-5 times", smooth from then on). Screens flown past wait until they are scrolled
         to; the one landed on plays its entrance once the page stops (mi-paged below). */
      if (html.classList.contains('mi-paging')) return;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
    sections.forEach(function (s) { io.observe(s); });
    /* Observing again reports what is in view now. */
    if (revealRecheck) document.removeEventListener('mi-paged', revealRecheck);
    revealRecheck = function () {
      sections.forEach(function (s) { if (!s.classList.contains('is-in')) { io.unobserve(s); io.observe(s); } });
    };
    document.addEventListener('mi-paged', revealRecheck);
  }
  var revealRecheck = null;

  function setupHeroLoops(root) {
    /* Petals, bells and lamp flicker only run while the hero is on screen. */
    var hero = root.querySelector('[data-mi-hero]');
    if (!hero || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      hero.classList.toggle('is-offscreen', !entries[0].isIntersecting);
    }).observe(hero);
  }

  function playHero(root) {
    var hero = root.querySelector('[data-mi-hero]');
    if (hero) hero.classList.add('is-in');
  }

  function setupDoors(root, still, music) {
    var doors = root.querySelector('[data-mi-doors]');
    var mi = root.querySelector('[data-mi]');
    if (!doors) return;
    var curtain = root.querySelector('[data-mi-curtain]');
    if (still) {
      doors.remove();
      if (curtain) curtain.remove();
      mi.classList.add('is-open');
      return;
    }
    document.documentElement.classList.add('mi-locked');
    var btn = doors.querySelector('[data-mi-open]');
    btn.focus({ preventScroll: true });
    /* Opening timeline (one tap, read as one gesture):
       0 seal + flowers fade | 120 flap lifts (650) | 560 card rises (700)
       | 900 warm flash | 1250 envelope fades out under the flash, the closed
       curtains are behind it | 1400 curtains part (1600, on-screen move)
       | 1750 hero starts as the gap opens | 2600 page unlocked | 3100 curtains gone.
       Reduced motion: no curtains; the envelope fades and the hero is there. */
    function open() {
      if (doors.classList.contains('is-opening')) return;
      doors.classList.add('is-opening');
      if (music) music(true);
      var cur = curtain && !reduceMotion;
      /* Occasion openers may hold their reveal a moment longer (data-mi-hold). */
      var hold = reduceMotion ? 0 : (+doors.getAttribute('data-mi-hold') || 0);
      if (curtain && !cur) curtain.style.display = 'none';
      /* With a reveal after an occasion opener (Reception's marquee), the reveal waits for the hold too. */
      setTimeout(function () { playHero(root); }, reduceMotion ? 0 : (cur ? 1750 + hold : 1150 + hold));
      setTimeout(function () { doors.classList.add('is-gone'); }, reduceMotion ? 250 : 1250 + hold);
      if (cur) setTimeout(function () { curtain.classList.add('is-parting'); }, 1400 + hold);
      setTimeout(function () {
        document.documentElement.classList.remove('mi-locked');
        mi.classList.add('is-open');
      }, reduceMotion ? 250 : (cur ? 2600 + hold : 1250 + hold));
      setTimeout(function () { doors.style.display = 'none'; }, reduceMotion ? 600 : 1800 + hold);
      if (cur) setTimeout(function () { curtain.style.display = 'none'; }, 3100 + hold);
    }
    btn.addEventListener('click', open);
    /* The whole envelope is a tap target, not only the seal. */
    var body = doors.querySelector('.mi-env__body');
    if (body) body.addEventListener('click', function (e) { if (!btn.contains(e.target)) open(); });
  }

  function burst(host) {
    if (reduceMotion || !host) return;
    var html = '';
    for (var i = 0; i < 14; i++) {
      var a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
      var dist = 90 + (i * 23) % 60;
      var kind = i % 3 === 0 ? 'mi-petal--marigold' : (i % 3 === 1 ? 'mi-petal--jasmine' : 'mi-petal--rose');
      html += '<i class="mi-burst__petal ' + kind + '" style="--x:' + Math.round(Math.cos(a) * dist) + 'px;--y:' + Math.round(Math.sin(a) * dist) +
        'px;--r:' + ((i * 47) % 300 - 150) + 'deg;--d:' + ((i * 17) % 90) + 'ms"></i>';
    }
    host.innerHTML = html;
    setTimeout(function () { host.innerHTML = ''; }, 1400);
  }

  /* Save the Date scroll: rolled up until the guest taps it (or the button),
     then the lower rod rolls down and the parchment opens behind it
     (900ms ease-in-out, on-screen movement); the date fades in as the paper
     passes it and a few petals burst. Reduced motion: it simply appears. */
  function setupScrollDate(root, still) {
    var scroll = root.querySelector('[data-mi-scroll]');
    if (!scroll) return;
    var btn = root.querySelector('[data-mi-reveal-btn]');
    var done = false;
    function reveal() {
      if (done) return;
      done = true;
      scroll.classList.add('is-unrolled');
      scroll.setAttribute('aria-expanded', 'true');
      scroll.removeAttribute('role');
      scroll.removeAttribute('tabindex');
      if (btn) btn.hidden = true;
      setTimeout(function () { burst(scroll.querySelector('[data-mi-burst]')); }, reduceMotion ? 0 : 700);
    }
    if (still) { done = true; scroll.classList.add('is-unrolled', 'is-instant'); scroll.removeAttribute('role'); scroll.removeAttribute('tabindex'); if (btn) btn.hidden = true; return; }
    scroll.addEventListener('click', reveal);
    scroll.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });
    if (btn) btn.addEventListener('click', reveal);
  }

  /* Save the Date, the other reveals (calendar, seal, scratch): a tap on the
     calendar or the sealed card (or the button) plays it once. Scratch: each
     gold circle clears once about half of it is scratched; the button clears
     all three. Still mode shows the date already revealed. */
  function setupDateBox(root, still) {
    var host = root.querySelector('.mi-dbox');
    if (!host) return;
    var btn = host.querySelector('[data-mi-reveal-btn]');
    var tap = host.querySelector('[data-mi-datebox]');
    var foils = [].slice.call(host.querySelectorAll('.mi-scratch__foil'));
    var done = false;
    function clearFoil(cv) {
      if (cv.classList.contains('is-clear')) return;
      cv.classList.add('is-clear');
      if (foils.every(function (f) { return f.classList.contains('is-clear'); })) reveal(false);
    }
    function reveal(instant) {
      if (done) return;
      done = true;
      host.classList.add('is-revealed');
      if (instant) host.classList.add('is-instant');
      if (tap) { tap.setAttribute('aria-expanded', 'true'); tap.removeAttribute('role'); tap.removeAttribute('tabindex'); }
      if (btn) btn.hidden = true;
      foils.forEach(clearFoil);
      if (!instant) setTimeout(function () { burst(host.querySelector('[data-mi-burst]')); }, reduceMotion || foils.length ? 0 : 650);
    }
    if (still) { reveal(true); return; }
    if (tap) {
      tap.addEventListener('click', function () { reveal(false); });
      tap.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(false); } });
    }
    if (btn) btn.addEventListener('click', function () { reveal(false); });
    foils.forEach(function (cv) {
      var w = Math.round((cv.offsetWidth || 84) * Math.min(2, window.devicePixelRatio || 1)), h = w;
      cv.width = w; cv.height = h;
      var g = cv.getContext('2d');
      var css = getComputedStyle(document.documentElement);
      var col = function (k, f) { return css.getPropertyValue('--mi-' + k).trim() || f; };
      var lg = g.createLinearGradient(0, 0, w, h);
      lg.addColorStop(0, col('gold-deep', '#B8862F')); lg.addColorStop(.42, col('gold-hi', '#FFF0B8'));
      lg.addColorStop(.58, col('gold', '#E6BE62')); lg.addColorStop(1, col('gold-deep', '#B8862F'));
      g.fillStyle = lg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255, 255, 255, .35)';
      for (var i = 0; i < 90; i++) g.fillRect((i * 37) % w, (i * 53 + (i * i) % 17) % h, w / 90, w / 90);
      g.font = Math.round(w * .3) + 'px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255, 255, 255, .6)'; g.fillText('♥', w / 2, h / 2);
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = w * .26; g.lineCap = 'round'; g.lineJoin = 'round';
      var last = null, moves = 0;
      function at(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height]; }
      function check() {
        var px = g.getImageData(0, 0, w, h).data, open = 0, all = 0;
        for (var k = 3; k < px.length; k += 64) { all++; if (px[k] < 40) open++; }
        if (open / all > .4) clearFoil(cv);
      }
      cv.addEventListener('pointerdown', function (e) { e.preventDefault(); last = at(e); if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); g.beginPath(); g.arc(last[0], last[1], g.lineWidth / 2, 0, 7); g.fill(); });
      cv.addEventListener('pointermove', function (e) {
        if (!last) return;
        var p = at(e);
        g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke();
        last = p;
        if (++moves % 8 === 0) check();
      });
      var end = function () { if (last) { last = null; check(); } };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
    });
  }

  /* Moments, the other styles. stack deals its top print to the back;
     album, coverflow and spotlight step one photo at a time; film drifts;
     arches, lights and swing just open the viewer. The timer, the arrows and
     a sideways swipe all step; the pause button, the viewer, scrolling away
     or a hidden tab stop the timer. */
  /* Wedding Moments (2026-12-12): every frame takes the uploaded photo's own shape, and the
     photos are made as large as the screen allows (columns and photo height chosen to fill
     the space between "Moments" and the hint, no scrolling). Sets --ar on each photo button
     and --ph / --gar / width on the style's container; CSS under .mi-gallery--wed uses them. */
  var stopFit = null;
  function fitMoments(root) {
    if (stopFit) { stopFit(); stopFit = null; }
    /* Framed prints are always fitted (reception invites carry no --wed class). */
    var sec = root.querySelector('.mi-gallery--wed, .mi-gallery--frames');
    if (!sec) return;
    var box = sec.querySelector('.mi-swing, .mi-arches, .mi-frames, .mi-lights, .mi-stack, .mi-album, .mi-cflow, .mi-spot, .mi-film, .mi-carousel');
    if (!box) return;
    var btns = [].slice.call(sec.querySelectorAll('[data-photo]'));
    var srcs = [];
    btns.forEach(function (b) { var im = b.querySelector('img'); if (im) srcs[+b.getAttribute('data-photo')] = im.getAttribute('src'); });
    var ars = srcs.map(function () { return .8; });
    var kind = /mi-(swing|arches|frames|lights|stack|album|cflow|spot|film|carousel)/.exec(box.className)[1];
    var busy = false;
    function fit() {
      if (busy) return;
      var cs = getComputedStyle(sec);
      var W = sec.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var used = 0;
      [].slice.call(sec.children).forEach(function (k) {
        if (k === box || k.classList.contains('mi-bg') || getComputedStyle(k).position === 'absolute') return;
        var m = getComputedStyle(k);
        used += k.offsetHeight + parseFloat(m.marginTop) + parseFloat(m.marginBottom);
      });
      var bm = getComputedStyle(box);
      var H = Math.max(220, window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - used - parseFloat(bm.marginTop) - parseFloat(bm.marginBottom) - 44);
      btns.forEach(function (b) { b.style.setProperty('--ar', ars[+b.getAttribute('data-photo')].toFixed(3)); });
      var sorted = ars.slice().sort(function (a, b) { return a - b; });
      var gar = sorted[Math.floor(sorted.length / 2)], arMax = sorted[sorted.length - 1];
      box.style.setProperty('--gar', gar.toFixed(3));
      var n = srcs.length;
      if (kind === 'frames') {
        /* One row: every print as tall as the space allows; a print wider than the window
           (a landscape photo on a phone) is trimmed to the window by --maxw. */
        box.style.setProperty('--ph', Math.max(140, Math.floor(Math.min(H - 64, 640))) + 'px');
        var bw = box.clientWidth || W;   // neighbours peek in on both sides of the middle print
        box.style.setProperty('--maxw', Math.max(150, Math.min(bw * (bw < 600 ? .68 : .6), bw - 80)) + 'px');
        box.dispatchEvent(new Event('mi-refit'));
      } else if (kind === 'swing' || kind === 'arches' || kind === 'lights') {
        var P = { swing: [20, 20, 36, 16], arches: [8, 8, 26, 14], frames: [18, 18, 22, 20], lights: [12, 28, 46, 10] }[kind];   // padX, padY, row extra, column gap
        var best = { h: 0, cols: 1 };
        for (var cols = 1; cols <= Math.min(n, kind === 'lights' ? 3 : 6); cols++) {
          if (kind === 'lights' && cols !== Math.min(n, 3)) continue;   // lights hang three to a wire
          var rows = Math.ceil(n / cols), h = (H - rows * (P[1] + P[2])) / rows;
          for (var r0 = 0; r0 < n; r0 += cols) {
            var row = ars.slice(r0, r0 + cols);
            if (kind === 'lights') h = Math.min(h, (W - 2 * (W < 600 ? 14 : 56) - (row.length - 1) * (W < 600 ? 18 : 40) - row.length * 12) / row.reduce(function (x, y) { return x + y; }, 0));
            else h = Math.min(h, (W - (row.length - 1) * P[3] - row.length * P[0]) / row.reduce(function (x, y) { return x + y; }, 0));
          }
          if (h > best.h * (cols > 3 ? 1.15 : 1.01)) best = { h: h, cols: cols };   // more than three across only when clearly bigger
        }
        /* 5% smaller than the exact fit (user 2026-12-19, laptop): an exact fit left no room, so rounding wrapped the last photo onto a second row and the screen needed two arrow presses. */
        var ph = Math.max(70, Math.floor(best.h * .95));
        box.style.setProperty('--ph', ph + 'px');
        box.style.setProperty('--cols', best.cols);
        if (kind !== 'lights') {
          /* Row breaks after every "cols" photos, so each row holds exactly what was measured. */
          [].slice.call(box.querySelectorAll('.mi-rowbreak')).forEach(function (x) { x.parentNode.removeChild(x); });
          var items = [].slice.call(box.children).filter(function (x) { return x.hasAttribute('data-photo'); });
          items.forEach(function (it, j) { if (j % best.cols === best.cols - 1 && j < items.length - 1) it.insertAdjacentHTML('afterend', '<i class="mi-rowbreak" aria-hidden="true"></i>'); });
          box.style.width = '100%';
        } else {
          /* Lights, all wedding cards (user 2026-12-12, first on Bandhani Bloom): the wire is only as wide as the prints need, so the photos hang close together. */
          var GAP = W < 600 ? 18 : 40, EDGE = W < 600 ? 14 : 56, rowEls = [].slice.call(box.querySelectorAll('.mi-lights__row')), rowW = 0, packs = [];
          rowEls.forEach(function (rw) {
            var ps = [].slice.call(rw.querySelectorAll('[data-photo]')), ws = ps.map(function (p) { return ph * ars[+p.getAttribute('data-photo')] + 12; });
            var tot = ws.reduce(function (x, y) { return x + y; }, 0) + GAP * (ws.length - 1);
            packs.push({ ps: ps, ws: ws, tot: tot }); rowW = Math.max(rowW, tot + 2 * EDGE);
          });
          rowW = Math.min(W, rowW);
          box.style.width = rowW + 'px';
          box.style.marginLeft = box.style.marginRight = 'auto';
          packs.forEach(function (pk) {
            var x0 = (rowW - pk.tot) / 2;
            pk.ps.forEach(function (p, j) {
              var cx = x0 + pk.ws[j] / 2, fx = Math.max(0, Math.min(1, cx / rowW));
              p.style.left = cx.toFixed(1) + 'px';
              p.style.setProperty('--sy', ((2 + 40 * fx * (1 - fx)) / 20).toFixed(3));
              x0 += pk.ws[j] + GAP;
            });
          });
        }
      } else {
        /* Album: never squarer than a 3:4 page, so square photos still make a tall,
           rectangular book (user 2026-12-19, European Escape: "square book type ... only
           increase the height"); the pages fill with the photo (cover). */
        if (kind === 'album' && gar > .68) { gar = .68; box.style.setProperty('--gar', gar.toFixed(3)); }   // a little taller still (user: "height little increase it")
        var share = kind === 'carousel' ? .62 : kind === 'film' ? .78 : kind === 'cflow' ? .8 : kind === 'album' ? 1 : .86;
        var h1 = Math.floor(Math.min(H * share + (kind === 'album' && window.innerHeight > 700 ? 30 : 0), (W * (kind === 'film' || kind === 'carousel' ? .62 : .86)) / gar, kind === 'album' ? 660 : 620));
        box.style.setProperty('--ph', Math.max(120, h1) + 'px');
      }
      if (kind === 'carousel') { busy = true; window.dispatchEvent(new Event('resize')); busy = false; }
    }
    var left = srcs.length;
    srcs.forEach(function (src, i) {
      var im = new Image();
      im.onload = function () { if (im.naturalWidth && im.naturalHeight) ars[i] = Math.max(.56, Math.min(1.78, im.naturalWidth / im.naturalHeight)); if (!--left) fit(); };
      im.onerror = function () { if (!--left) fit(); };
      im.src = src;
    });
    fit();
    var onR = function () { fit(); };
    window.addEventListener('resize', onR);
    stopFit = function () { window.removeEventListener('resize', onR); };
  }

  /* Framed prints loop: the row (three copies of the set) is moved with a transform so the
     current print sits in the middle; after a move that leaves the middle copy it jumps, with
     no animation, to the same print in the middle copy, so the loop never ends. Auto-advance
     every 3.2 s while on screen, not paused, no photo open and motion allowed; swipe, previous
     / next and pause / play; a print reached by keyboard comes to the middle. */
  var stopFrames = null;
  function setupFrames(root) {
    if (stopFrames) { stopFrames(); stopFrames = null; }
    var box = root.querySelector('[data-mi-frames]');
    if (!box) return;
    var track = box.querySelector('.mi-frames__track'), items = [].slice.call(track.children);
    var n = items.length / 3, loop = n >= 1 && items.length > 1 && n === Math.floor(n);
    var nav = box.parentNode.querySelector('.mi-frames__nav');
    var btn = function (k) { return nav && nav.querySelector('[data-mi-fr="' + k + '"]'); };
    var idx = loop ? n : 0, paused = reduceMotion, visible = false, timer = 0, dead = false, swiped = false;
    function place(animate) {
      var it = items[idx];
      if (!it) return;
      track.classList.toggle('is-jump', !animate || reduceMotion);
      var x = box.clientWidth / 2 - (it.offsetLeft + it.offsetWidth / 2);
      track.style.transform = 'translate3d(' + Math.round(x) + 'px,0,0)';
      /* The prints either side shrink towards the middle one, so a slice of each stays in
         view (user 2026-12-19, Minimal Wedding on phones: one photo alone looked like the only one). */
      items.forEach(function (c, k) { c.classList.toggle('is-current', k === idx); c.classList.toggle('is-prev', k === idx - 1); c.classList.toggle('is-next', k === idx + 1); });
    }
    function settle() {
      if (!loop) return;
      if (idx < n || idx >= 2 * n) { idx = n + ((idx - n) % n + n) % n; place(false); void track.offsetWidth; }
    }
    function go(dir) {
      if (!loop) return;
      settle();
      idx += dir;
      place(true);
      sync();
    }
    track.addEventListener('transitionend', function (e) { if (e.target === track) settle(); });
    function sync() {
      clearTimeout(timer);
      var viewing = !!document.querySelector('.mi-lightbox.is-open');
      if (loop && !paused && visible && !viewing && !document.hidden && !dead) timer = setTimeout(function () { go(1); }, 3200);
    }
    if (btn(-1)) btn(-1).addEventListener('click', function () { go(-1); });
    if (btn(1)) btn(1).addEventListener('click', function () { go(1); });
    var tg = btn('toggle');
    if (tg) {
      if (reduceMotion) nav.classList.add('is-static-play');
      tg.addEventListener('click', function () {
        paused = !paused;
        tg.setAttribute('aria-pressed', paused ? 'true' : 'false');
        tg.setAttribute('aria-label', paused ? 'Play photos' : 'Pause photos');
        nav.classList.toggle('is-paused', paused);
        sync();
      });
      if (paused) { tg.setAttribute('aria-pressed', 'true'); tg.setAttribute('aria-label', 'Play photos'); nav.classList.add('is-paused'); }
    }
    /* Swipe: a sideways drag of 40 px moves one print; the tap that ends a swipe opens nothing. */
    var x0 = null, y0 = 0;
    box.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; swiped = false; });
    box.addEventListener('pointerup', function (e) {
      if (x0 == null) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; go(dx < 0 ? 1 : -1); }
    });
    box.addEventListener('pointercancel', function () { x0 = null; });
    box.addEventListener('click', function (e) { if (swiped) { e.preventDefault(); e.stopPropagation(); swiped = false; } }, true);
    /* A print reached by keyboard comes to the middle (its twin in the middle copy). */
    track.addEventListener('focusin', function (e) {
      var k = items.indexOf(e.target.closest('.mi-frame'));
      if (k >= 0 && k !== idx) { idx = k; place(true); sync(); }
    });
    /* Opening and closing the photo viewer pauses and resumes the loop. */
    var onDoc = function () { setTimeout(sync, 0); };
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onDoc);
    var io = null;
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); }, { threshold: .35 }); io.observe(box); }
    else visible = true;
    var onVis = function () { sync(); }, onFit = function () { place(false); };
    document.addEventListener('visibilitychange', onVis);
    box.addEventListener('mi-refit', onFit);
    window.addEventListener('resize', onFit);
    box.addEventListener('mouseenter', function () { clearTimeout(timer); });
    box.addEventListener('mouseleave', sync);
    place(false);
    sync();
    stopFrames = function () { dead = true; clearTimeout(timer); if (io) io.disconnect(); document.removeEventListener('visibilitychange', onVis); document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onDoc); window.removeEventListener('resize', onFit); };
  }

  function setupMoments(root, still) {
    if (stopGallery) { stopGallery(); stopGallery = null; }
    var sec = root.querySelector('.mi-gallery');
    if (!sec) return;
    var lightbox = makeLightbox();
    var bar = sec.querySelector('.mi-gallery__controls');
    var toggle = bar && bar.querySelector('[data-mi-gal="toggle"]');
    var paused = reduceMotion, visible = false, timer = 0, viewing = false, busy = false;
    var stack = sec.querySelector('[data-mi-stack]'), film = sec.querySelector('[data-mi-film]'), slides = sec.querySelector('[data-mi-slides]');
    var step = null, count = 0, idx = 0;
    if (reduceMotion && bar) bar.classList.add('is-static');
    function setPaused(on) {
      paused = on;
      if (toggle) {
        toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
        toggle.setAttribute('aria-label', on ? 'Play photos' : 'Pause photos');
        bar.classList.toggle('is-paused', on);
      }
      sync();
    }
    if (toggle) toggle.addEventListener('click', function () { setPaused(!paused); });
    function keepFocus(had, el) { if (had && el) el.focus({ preventScroll: true }); }

    /* stack: order[0] is the print on top. */
    var cards = stack ? [].slice.call(stack.children) : [], order = cards.map(function (c, i) { return i; });
    function lay() {
      order.forEach(function (ci, k) {
        var c = cards[ci];
        c.style.setProperty('--k', k);
        c.style.zIndex = cards.length - k;
        if (k) { c.setAttribute('tabindex', '-1'); c.setAttribute('aria-hidden', 'true'); }
        else { c.removeAttribute('tabindex'); c.removeAttribute('aria-hidden'); }
      });
    }
    function deal(dir) {
      if (busy) return;
      var had = stack.contains(document.activeElement);
      if (dir > 0) {
        /* The top print slides off to the right, then tucks in at the back. */
        busy = true;
        var top = cards[order[0]];
        top.classList.add('is-out');
        setTimeout(function () {
          order.push(order.shift());
          top.classList.remove('is-out');
          lay();
          busy = false;
          keepFocus(had, cards[order[0]]);
        }, reduceMotion ? 0 : 380);
      } else {
        /* The bottom print comes back from the right onto the top. */
        order.unshift(order.pop());
        var back = cards[order[0]];
        back.classList.add('is-out', 'is-jump');
        lay();
        void back.offsetWidth;
        back.classList.remove('is-out', 'is-jump');
        keepFocus(had, back);
      }
    }
    if (stack) { lay(); count = cards.length; step = deal; }

    if (slides) {
      var kind = T.fx.moments;
      var page = slides.querySelector('.mi-album__page'), items = [].slice.call(slides.querySelectorAll('.mi-cflow__item'));
      var frame = slides.querySelector('.mi-spot__frame'), imgs = [].slice.call(slides.querySelectorAll('.mi-spot__img'));
      var dots = [].slice.call(slides.querySelectorAll('.mi-spot__dot'));
      var srcs = (sec.getAttribute('data-srcs') || '').split('\n').filter(Boolean);
      count = srcs.length;
      var label = function (el, i) { el.setAttribute('data-photo', i); el.setAttribute('aria-label', 'View photo ' + (i + 1) + ' of ' + count); };
      var flow = function () {
        items.forEach(function (it, i) {
          var o = ((i - idx) % count + count) % count;
          if (o > count / 2) o -= count;
          it.style.setProperty('--o', o);
          it.style.setProperty('--ao', Math.abs(o));
          it.style.zIndex = 20 - Math.abs(o);
          it.classList.toggle('is-on', o === 0);
          if (o) { it.setAttribute('tabindex', '-1'); it.setAttribute('aria-hidden', 'true'); }
          else { it.removeAttribute('tabindex'); it.removeAttribute('aria-hidden'); }
        });
      };
      if (kind === 'coverflow') flow();
      step = function (dir, to) {
        if (busy || count < 2) return;
        var from = idx;
        idx = to != null ? to : (idx + dir + count) % count;
        if (idx === from) return;
        var had = slides.contains(document.activeElement);
        if (kind === 'coverflow') { flow(); keepFocus(had, items[idx]); return; }
        if (kind === 'spotlight') {
          imgs.forEach(function (im, i) { im.classList.toggle('is-on', i === idx); });
          dots.forEach(function (d, i) { d.classList.toggle('is-on', i === idx); });
          label(frame, idx);
          return;
        }
        /* album: a leaf turns over the spine. Forward, the current photo turns
           away and the next is already beneath; back, the previous one turns
           down over the page. */
        var leaf = document.createElement('div');
        leaf.className = 'mi-album__leaf' + (dir > 0 ? '' : ' is-back');
        leaf.innerHTML = '<span class="mi-album__front"><img alt="" src="' + esc(srcs[dir > 0 ? from : idx]) + '"></span><span class="mi-album__rear"></span>';
        if (dir > 0) { page.querySelector('img').src = srcs[idx]; label(page, idx); }
        slides.appendChild(leaf);
        busy = true;
        void leaf.offsetWidth;
        leaf.classList.add('is-turning');
        setTimeout(function () {
          if (dir < 0) { page.querySelector('img').src = srcs[idx]; label(page, idx); }
          leaf.remove();
          busy = false;
        }, reduceMotion ? 0 : 780);
      };
    }

    function sync() {
      clearTimeout(timer);
      var playing = !paused && visible && !viewing && !document.hidden;
      if (film) film.classList.toggle('is-paused', !playing);
      if (step && playing && count > 1) timer = setTimeout(function () { step(1); sync(); }, 3600);
    }
    var swipe = stack || slides, x0 = null, moved = false;
    if (swipe) {
      swipe.addEventListener('pointerdown', function (e) { x0 = e.clientX; moved = false; });
      swipe.addEventListener('pointerup', function (e) {
        if (x0 == null) return;
        var dx = e.clientX - x0;
        x0 = null;
        if (Math.abs(dx) > 36 && step) { moved = true; step(dx < 0 ? 1 : -1); sync(); }
      });
    }
    sec.addEventListener('click', function (e) {
      var b = e.target.closest('[data-photo]');
      if (!b || !sec.contains(b)) {
        var k = e.target.closest('[data-mi-gal]');
        if (k && step && k.getAttribute('data-mi-gal') !== 'toggle') { step(k.getAttribute('data-mi-gal') === 'next' ? 1 : -1); sync(); }
        return;
      }
      if (moved) { moved = false; return; }
      if (stack && b !== cards[order[0]]) return;
      /* coverflow: a side photo comes to the middle first. */
      if (b.classList.contains('mi-cflow__item') && !b.classList.contains('is-on')) { step(0, items.indexOf(b)); sync(); return; }
      viewing = true; sync();
      lightbox.open((b.querySelector('img.is-on') || b.querySelector('img')).src, b);
    });
    lightbox.onClose = function () { viewing = false; sync(); };
    var io = null;
    if (!still && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); });
      io.observe(sec);
    } else { visible = !still; sync(); }
    var onVis = function () { sync(); };
    document.addEventListener('visibilitychange', onVis);
    stopGallery = function () {
      clearTimeout(timer);
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      lightbox.destroy();
    };
  }

  /* Functions path: the road is drawn through the centre of every arch, so it
     follows whatever layout the CSS gives (a zigzag column on phones, a wave
     row on wide screens). Each stop's entrance waits for the road to reach it. */
  var stopPath = null;
  function setupPath(root, data, still) {
    if (stopPath) { stopPath(); stopPath = null; }
    var box = root.querySelector('[data-mi-path]');
    if (!box) return;
    var svg = box.querySelector('.mi-path__svg');
    var line = box.querySelector('.mi-path__line'), glow = box.querySelector('.mi-path__glow');
    var stops = [].slice.call(box.querySelectorAll('.mi-stop'));
    var DRAW_MS = 1500;
    function draw() {
      var b = box.getBoundingClientRect();
      if (!b.width) return;
      var c = stops.map(function (s) {
        var a = s.querySelector('.mi-stop__arch').getBoundingClientRect();
        return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2];
      });
      // A row (wide screens) enters from the left edge; a column from the top.
      var row = c.length > 1 && Math.abs(c[1][1] - c[0][1]) < Math.abs(c[1][0] - c[0][0]);
      var pts;
      if (c.length > 1 && getComputedStyle(box).getPropertyValue('--mi-path-mode').trim() === 'corridor') {
        // Phone timeline: the road winds down the gap between the two columns,
        // leaning towards each stop at its height so it touches every arch.
        var cx = b.width / 2;
        pts = [[cx, 0]].concat(c.map(function (p) { return [cx + (p[0] < cx ? -12 : 12), p[1]]; }), [[cx, b.height]]);
      } else {
        pts = [row ? [0, c[0][1]] : [b.width / 2, 0]].concat(c, [row ? [b.width, c[c.length - 1][1]] : [b.width / 2, b.height]]);
      }
      // Catmull-Rom through the points, written as cubic Béziers.
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var i = 0; i < pts.length - 1; i++) {
        var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
          (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' +
          p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
      }
      svg.setAttribute('viewBox', '0 0 ' + Math.round(b.width) + ' ' + Math.round(b.height));
      line.setAttribute('d', d);
      glow.setAttribute('d', d);
      var len = line.getTotalLength();
      box.style.setProperty('--len', Math.ceil(len));
      // When does the road reach each arch? Walk the path and find the nearest point.
      var N = 120, samples = [];
      for (var k = 0; k <= N; k++) { var p = line.getPointAtLength(len * k / N); samples.push([p.x, p.y]); }
      c.forEach(function (pt, si) {
        var best = 0, bd = Infinity;
        samples.forEach(function (s, k) { var dd = (s[0] - pt[0]) * (s[0] - pt[0]) + (s[1] - pt[1]) * (s[1] - pt[1]); if (dd < bd) { bd = dd; best = k; } });
        stops[si].style.setProperty('--sd', Math.round(best / N * DRAW_MS) + 'ms');
      });
    }
    draw();
    window.addEventListener('resize', draw);
    stopPath = function () { window.removeEventListener('resize', draw); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    box.querySelectorAll('img').forEach(function (im) { if (!im.complete) im.addEventListener('load', draw, { once: true }); });

    // Details sheet.
    var events = eventsOf(data);
    var sheet = makeSheet();
    box.querySelectorAll('[data-mi-fn]').forEach(function (b) {
      b.addEventListener('click', function () {
        var e = events[+b.getAttribute('data-mi-fn')];
        if (!e) return;
        var ed = fmtDate(e.date);
        sheet.open(
          '<figure class="mi-sheet__art"><img src="' + art('fn-' + FN_SCENE[e.key] + '.webp') + '" alt=""></figure>' +
          '<div class="mi-sheet__body">' +
            '<span class="mi-sheet__icon">' + eventPicture(e, data) + '</span>' +
            '<h3 class="mi-sheet__title" id="mi-sheet-title">' + esc(e.title) + '</h3>' +
            (ed ? '<p class="mi-sheet__when">' + esc(ed.weekday + ', ' + ed.day + ' ' + ed.month + ' ' + ed.year) + '</p>' : '') +
            (e.time ? '<p class="mi-sheet__time">' + esc(fmtTime(e.time)) + ' onwards</p>' : '') +
          '</div>', b);
      });
    });
  }

  /* A modal panel (bottom sheet on phones, centred card on wide screens).
     Esc, the close button or a tap on the backdrop closes it; Tab stays inside;
     focus returns to the stop that opened it. */
  function makeSheet() {
    var el = document.querySelector('.mi-sheet');
    if (el) el.parentNode.removeChild(el);
    el = document.createElement('div');
    el.className = 'mi-sheet';
    el.hidden = true;
    el.innerHTML = '<div class="mi-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="mi-sheet-title">' +
      '<div class="mi-sheet__content"></div>' +
      '<button class="mi-gbtn mi-sheet__close" type="button" aria-label="Close details">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>';
    document.body.appendChild(el);
    var content = el.querySelector('.mi-sheet__content'), close = el.querySelector('.mi-sheet__close');
    var opener = null, timer = 0;
    function focusables() { return [].slice.call(el.querySelectorAll('a[href], button')); }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); api.close(); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    var api = {
      open: function (html, from) {
        opener = from;
        content.innerHTML = html;
        clearTimeout(timer);
        el.hidden = false;
        requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-open'); }); });
        document.addEventListener('keydown', onKey);
        close.focus({ preventScroll: true });
      },
      close: function () {
        if (el.hidden) return;
        el.classList.remove('is-open');
        document.removeEventListener('keydown', onKey);
        timer = setTimeout(function () { el.hidden = true; content.innerHTML = ''; }, reduceMotion ? 0 : 260);
        if (opener) opener.focus({ preventScroll: true });
      }
    };
    close.addEventListener('click', api.close);
    el.addEventListener('click', function (e) { if (e.target === el) api.close(); });
    return api;
  }

  /* Share: the phone's share sheet, or copy the link (same as the Card's Share). */
  function setupShare(root, data) {
    var btn = root.querySelector('[data-mi-share]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var url = location.href.split('#')[0].replace(/[?&]r=\d+/, '');
      var occ = OCC_MI[data.eventType];
      var names = data.eventType === 'birthday' ? (data.personName || 'Birthday') : occ ? (data.eventType === 'festival' || occ.useTitle ? data.title : data.eventType === 'naming-ceremony' ? data.babyName || data.personName : data.personName || data.babyName) || occ.label : (data.groomName || 'Groom') + ' & ' + (data.brideName || 'Bride');
      if (data.eventType === 'wishes' && window.IH && IH.weddingDesigns && IH.weddingDesigns.festTitle) names = IH.weddingDesigns.festTitle(data.title, data.template) || names;
      var text = data.eventType === 'wishes' ? names + ' — a wish for you' : names + ' — ' + (data.eventType === 'birthday' ? 'Birthday' : occ ? occ.label : data.eventType === 'engagement' ? 'Engagement' : data.eventType === 'reception' ? 'Reception' : 'Wedding') + ' Invitation';
      function copied(ok) {
        btn.textContent = ok ? 'Link copied' : 'Copy failed';
        setTimeout(function () { btn.textContent = 'Share'; }, 2200);
      }
      if (navigator.share) {
        navigator.share({ title: text, text: text, url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { copied(true); }, function () { copied(false); });
      } else {
        copied(false);
      }
    });
  }

  /* Auto-play (every Motion card): once the seal is opened, the next screen comes up every
     5 s, the same move as the down arrow. The button pauses it on the screen in view and
     resumes from that screen (never back to the first). The 5 s count again from wherever
     the guest stops scrolling, so a screen they moved to by hand still gets its full 5 s.
     It stops by itself on the last screen. Off in #still and #noauto (story recording). */
  var autoT = 0, autoOff = null;
  function setupAutoplay(root, still) {
    clearTimeout(autoT);
    if (autoOff) { autoOff(); autoOff = null; }
    var btn = root.querySelector('[data-mi-auto]'), mi = root.querySelector('[data-mi]');
    if (!btn) return;
    if (still || hashFlags.noauto || !pagerNext) { btn.remove(); return; }
    var STEP = 5000, on = true, idleT = 0;
    function show() {
      btn.classList.toggle('is-paused', !on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var label = on ? 'Pause auto-play' : 'Play auto-play';
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
    function schedule() {
      clearTimeout(autoT);
      if (!on || !mi.classList.contains('is-open')) return;
      autoT = setTimeout(function () {
        if (!on) return;
        // A photo or event opened full screen holds the page where it is.
        if (document.querySelector('.mi-lightbox.is-open, .mi-sheet.is-open')) { schedule(); return; }
        if (pagerAtEnd && pagerAtEnd()) { on = false; show(); return; }
        pagerNext();
      }, STEP);
    }
    btn.addEventListener('click', function () { on = !on; show(); schedule(); });
    // Every scroll (the auto move, an arrow, a dot or the guest's finger) restarts the 5 s once it stops.
    function onScroll() { clearTimeout(idleT); clearTimeout(autoT); idleT = setTimeout(schedule, 180); }
    window.addEventListener('scroll', onScroll, { passive: true });
    // Starts when the opening finishes and the page unlocks (setupDoors adds is-open).
    var mo = new MutationObserver(function () { if (mi.classList.contains('is-open')) { mo.disconnect(); schedule(); } });
    if (mi.classList.contains('is-open')) schedule(); else mo.observe(mi, { attributes: true, attributeFilter: ['class'] });
    show();
    autoOff = function () { clearTimeout(idleT); window.removeEventListener('scroll', onScroll); mo.disconnect(); };
  }

  /* Screen dots: one per full-screen section, the current one highlighted;
     tapping a dot scrolls to that screen. */
  function setupScreens(root) {
    var mi = root.querySelector('[data-mi]');
    var screens = [].slice.call(root.querySelectorAll('.mi-s:not(.mi-info):not(.mi-words)'));
    if (!mi || screens.length < 2) return;
    var nav = document.createElement('nav');
    nav.className = 'mi-dots';
    nav.setAttribute('aria-label', 'Invitation screens');
    screens.forEach(function (s, i) {
      var h = s.querySelector('.mi-heading, .mi-closing__script');
      var label = i === 0 ? 'Welcome' : (h ? h.textContent.trim() : 'Screen ' + (i + 1));
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mi-dots__dot';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.addEventListener('click', function () {
        for (var k = 0; k < nav.children.length; k++) nav.children[k].classList.toggle('is-current', k === i);
        if (pagerGoTo) pagerGoTo(s);
        else s.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      });
      nav.appendChild(b);
    });
    mi.appendChild(nav);
    if (!('IntersectionObserver' in window)) return;
    var dots = nav.children;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var i = screens.indexOf(en.target);
        for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('is-current', k === i);
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    screens.forEach(function (s) { io.observe(s); });
  }

  /* Up / down arrows (bottom centre): jump to the previous or next screen.
     "Next" is the first screen whose top is below the top of the window;
     "previous" is the nearest one above (or the start of the current one when
     the guest is part-way down a tall screen). Up is off at the very top,
     down is off at the very end. Re-render (Replay) swaps the listener. */
  var pagerScroll = null, pagerSettle = null, pagerSettleT = 0, pagerGoTo = null, pagerNext = null, pagerAtEnd = null;
  function setupPager(root) {
    pagerNext = pagerAtEnd = null;
    if (pagerScroll) { window.removeEventListener('scroll', pagerScroll); pagerScroll = null; }
    if (pagerSettle) { window.removeEventListener('scrollend', pagerSettle); window.removeEventListener('resize', pagerSettle); pagerSettle = null; }
    var pager = root.querySelector('[data-mi-pager]');
    if (!pager) return;
    var screens = [].slice.call(root.querySelectorAll('.mi-s:not(.mi-info):not(.mi-words)'));
    var prev = pager.querySelector('[data-mi-prev]'), next = pager.querySelector('[data-mi-next]');
    var EDGE = 8;
    function atEnd() { return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - EDGE; }
    /* Bottom (viewport px) of the last visible thing from screen i down to the next screen,
       leaving out the screen's full-size backdrop (.mi-bg). */
    function contentEnd(i) {
      var bottom = 0, stop = screens[i + 1] || null;
      for (var n = screens[i]; n && n !== stop; n = n.nextElementSibling) {
        [].forEach.call(n.querySelectorAll('*'), function (d) {
          if (d.closest('.mi-bg')) return;
          /* Floating decoration (falling petals, glows: aria-hidden and absolutely placed) is
             not content: a petal drifting past the window's foot made the first press only nudge
             the page 24-45px (user 2026-12-19, Golden Name / Little One Big Blessings). */
          var ah = d.closest('[aria-hidden="true"]');
          if (ah && /absolute|fixed/.test(getComputedStyle(d).position + getComputedStyle(ah).position)) return;
          var q = d.getBoundingClientRect();
          if (q.height > 1 && q.width > 1) bottom = Math.max(bottom, q.bottom);
        });
      }
      return bottom;
    }
    /* An arrow press scrolls with page snapping switched off (html.mi-paging) and
       switches it back on once the page has landed (user 2026-12-19: a press
       sometimes shook and stayed on the same page, the second press moved on;
       the browser's snapping pulled the smooth scroll back to where it began).
       A press while one is still moving counts from where that one is going. */
    var paging = false, pendY = 0, pagingT = 0, pendEl = null, anim = null;
    function pagingDone() {
      if (!paging) return;
      paging = false;
      anim = null;
      clearTimeout(pagingT);
      document.documentElement.classList.remove('mi-paging');
      ['wheel', 'touchstart', 'keydown'].forEach(function (t) { window.removeEventListener(t, pagingDone); });
      document.dispatchEvent(new Event('mi-paged'));
    }
    function clampY(y) { return Math.round(Math.max(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight))); }
    function easeInOut(p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
    function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
    /* The page is moved frame by frame here, not by the browser's smooth scroll (user
       2026-12-20, phones: the first move to the 2nd screen stuck for a moment, then went on).
       When the screen being jumped to moves on the way (the phone's address bar sliding
       away on the first scroll, a picture above it finishing loading), the browser can only
       start a new smooth scroll from a standstill: that was the stop. Here every frame aims
       at where the screen is now, so the page glides on and still lands flush on it. */
    function pageTo(y, el) {
      var html = document.documentElement, moving = paging;
      y = clampY(y);
      if (Math.abs(y - window.scrollY) < 2 && !paging) return;
      pendY = y;
      pendEl = el || null;
      if (!paging) {
        paging = true;
        html.classList.add('mi-paging');
        /* The guest taking over (wheel, finger, keys) hands scrolling back at once. */
        ['wheel', 'touchstart', 'keydown'].forEach(function (t) { window.addEventListener(t, pagingDone, { passive: true }); });
      }
      var from = window.scrollY, dist = Math.abs(y - from);
      var ms = reduceMotion ? 0 : Math.round(Math.min(900, 380 + Math.sqrt(dist) * 6));
      /* Frames can stop (a phone tab in the background): snapping comes back by timer too. */
      clearTimeout(pagingT); pagingT = setTimeout(pagingDone, ms + 1500);
      /* A press while the page is already moving carries on at speed (no second start-up). */
      var a = anim = { t0: performance.now(), from: from, ms: ms, ease: moving ? easeOut : easeInOut, rest: 0 };
      (function step() {
        if (!paging || anim !== a) return;
        if (pendEl) pendY = clampY(window.scrollY + pendEl.getBoundingClientRect().top);
        var p = a.ms ? Math.min(1, (performance.now() - a.t0) / a.ms) : 1;
        var want = Math.round(a.from + (pendY - a.from) * a.ease(p));
        if (Math.abs(window.scrollY - want) >= 1) window.scrollTo({ top: want, behavior: 'instant' });
        /* Landed: rest a few frames on the screen (it can still move as a picture loads). */
        if (p >= 1) {
          a.rest = Math.abs(window.scrollY - pendY) <= 1 ? a.rest + 1 : 0;
          if (a.rest >= 4) { pagingDone(); return; }
        }
        requestAnimationFrame(step);
      })();
    }
    /* The side dots jump the same way (user 2026-12-19, phones and tablets: a dot tap left
       part of the screen above in view and the old dot lit). */
    pagerGoTo = function (el) { pageTo(window.scrollY + el.getBoundingClientRect().top, el); };
    /* Auto-play moves on exactly as the down arrow does (setupAutoplay). */
    pagerNext = function () { go(1); };
    pagerAtEnd = atEnd;
    function go(dir) {
      var target = null, i;
      /* A screen sitting just below the top (a swipe that stopped short, or
         the phone's address bar resizing the window) is the current screen,
         not the next one: one press of the arrow always moves on. */
      var near = Math.max(EDGE, window.innerHeight * .12), vh = window.innerHeight;
      /* Positions are measured from where the page is (or is already heading). */
      var shift = paging ? window.scrollY - pendY : 0;
      function rel(el) { return el.getBoundingClientRect().top + shift; }
      var base = paging ? pendY : window.scrollY;
      /* A screen taller than the window (a short laptop window, a phone with
         its address bar; Jewel of Jaipur's calendar, 2026-12-18): "next" first
         shows the rest of it, so its lower part (the countdown) is never
         skipped; the press after moves on. A screen runs down to the next
         one, so a short note riding below it (.mi-info, .mi-words) counts as
         its rest too. "Previous" already returns to the top of the screen being read. */
      if (dir > 0) {
        for (i = 0; i < screens.length; i++) {
          var top = rel(screens[i]);
          var end = i + 1 < screens.length ? rel(screens[i + 1]) : document.documentElement.scrollHeight - base;
          /* Only real content counts (user 2026-12-19: on phones Save the Date needed two
             presses): a screen a little taller than the window because of its padding moves on at once. */
          if (top <= near && end > vh + 24) {
            var hidden = contentEnd(i) + shift - vh;
            if (hidden > 8) { pageTo(base + Math.min(hidden + 24, end - vh, vh * .85)); return; }
          }
        }
      }
      if (dir > 0) { for (i = 0; i < screens.length; i++) if (rel(screens[i]) > near) { target = screens[i]; break; } }
      else { for (i = screens.length - 1; i >= 0; i--) if (rel(screens[i]) < -EDGE) { target = screens[i]; break; } }
      if (target) pageTo(base + rel(target), target);
      else pageTo(dir > 0 ? document.documentElement.scrollHeight : 0);
    }
    function update() {
      var top = window.scrollY < EDGE;
      prev.disabled = top;
      next.disabled = atEnd();
      pager.classList.toggle('is-top', top);
    }
    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });
    var queued = false, lastScrollT = 0;
    pagerScroll = function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; update(); });
      lastScrollT = performance.now();
    };
    window.addEventListener('scroll', pagerScroll, { passive: true });
    /* Keep a whole screen in view (user 2026-12-19, Tamil Thirumanam on phones: page 1's foot
       showed above Save the Date on the first open). A swipe that stops a little short, or the
       window changing height (the phone's address bar sliding away, late fonts or pictures),
       leaves a screen a few px off the top: settle it flush. Left alone while reading a tall
       screen, or when a note riding below a screen (.mi-info, .mi-words) is in view. */
    function settle() {
      /* Never while an arrow press is moving the page, nor while a swipe is still gliding
         (a resize from the phone's address bar can land mid-move): try again once it stops. */
      if (paging || performance.now() - lastScrollT < 140) { pagerSettle(); return; }
      var vh = window.innerHeight, best = -1, off = 0, k, d;
      for (k = 0; k < screens.length; k++) {
        d = screens[k].getBoundingClientRect().top;
        if (Math.abs(d) > 2 && Math.abs(d) < vh * .2 && (best < 0 || Math.abs(d) < Math.abs(off))) { best = k; off = d; }
      }
      if (best < 0) return;
      var s = screens[best], above = screens[best - 1];
      if (off < 0 && s.getBoundingClientRect().height > vh + 24) return;
      if (off > 0 && above && (above.getBoundingClientRect().height > vh + 24 || s.previousElementSibling !== above)) return;
      window.scrollTo({ top: window.scrollY + off, behavior: 'auto' });
    }
    pagerSettle = function () { clearTimeout(pagerSettleT); pagerSettleT = setTimeout(settle, 160); };
    window.addEventListener('scrollend', pagerSettle);
    window.addEventListener('resize', pagerSettle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(pagerSettle);
    if (document.readyState !== 'complete') window.addEventListener('load', pagerSettle, { once: true });
    update();
  }

  /* Moments: a 3D ring of gold-framed photos on a gold stage.
     The ring turns one photo at a time and rests so each photo can be seen
     (step 1100ms ease-in-out, rest 2600ms). The guest is in charge:
     - previous / pause-play / next buttons (pause stays until play is pressed),
     - drag or swipe sideways to turn it, it settles on the nearest photo,
     - tap a side photo to bring it to the front, tap the front photo to view it full size,
     - the arrow keys turn it while a photo has focus.
     It rests while off screen, while the tab is hidden and while the mouse is over it.
     With reduced motion it never turns by itself and every move is instant. */
  var stopGallery = null;
  function setupGallery(root) {
    if (stopGallery) { stopGallery(); stopGallery = null; }
    var box = root.querySelector('[data-mi-carousel]');
    if (!box) return;
    var stage = box.querySelector('.mi-carousel__stage');
    var ring = box.querySelector('.mi-carousel__ring');
    var cards = [].slice.call(ring.children);
    var shades = cards.map(function (c) { return c.querySelector('.mi-carousel__shade'); });
    var count = cards.length;
    var bar = root.querySelector('.mi-gallery__controls');
    var btn = function (k) { return bar && bar.querySelector('[data-mi-gal="' + k + '"]'); };
    var lightbox = makeLightbox();

    var step = 360 / count, r = 0, rot = 0;
    var dead = false, visible = false, raf = 0, paused = reduceMotion, holdUntil = 0, nextAt = 0;
    var tween = null;   // { from, to, t0, ms }
    var STEP_MS = 1100, REST_MS = 2600;
    if (reduceMotion && bar) bar.classList.add('is-static');

    function norm(a) { a = ((a % 360) + 540) % 360 - 180; return a; }   // -180..180
    function ease(p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
    function layout() {
      var cw = cards[0].offsetWidth;
      r = count < 2 ? 0 : (cw / 2) / Math.tan(Math.PI / count) + cw * .08;
      box.style.setProperty('--r', Math.round(r) + 'px');
      cards.forEach(function (c, i) { c.style.transform = 'rotateY(' + (i * step) + 'deg) translateZ(' + r + 'px)'; });
      apply();
    }
    var front = -1;
    function apply() {
      ring.style.transform = 'translateZ(' + (-r) + 'px) rotateY(' + rot + 'deg)';
      var best = 0, bestA = 999;
      cards.forEach(function (c, i) {
        var a = norm(i * step + rot);
        if (Math.abs(a) < bestA) { bestA = Math.abs(a); best = i; }
        // Photos turned away from the guest sink into shadow.
        shades[i].style.opacity = Math.min(.72, (1 - Math.cos(a * Math.PI / 180)) * .62).toFixed(3);
      });
      if (best !== front) {
        if (front >= 0) cards[front].classList.remove('is-front');
        cards[best].classList.add('is-front');
        front = best;
      }
    }
    function snap(a) { return Math.round(a / step) * step; }
    function turnTo(target, ms) {
      if (reduceMotion || !ms) { tween = null; rot = target; apply(); return; }
      tween = { from: rot, to: target, t0: performance.now(), ms: ms };
      run();
    }
    function hold(ms) { holdUntil = Math.max(holdUntil, performance.now() + ms); nextAt = 0; }

    function frame(t) {
      raf = 0;
      if (dead) return;
      if (tween) {
        var p = Math.min(1, (t - tween.t0) / tween.ms);
        rot = tween.from + (tween.to - tween.from) * ease(p);
        apply();
        if (p >= 1) { tween = null; nextAt = t + REST_MS; }
      } else if (!paused && !dragging && visible && !document.hidden && t >= holdUntil && count > 1) {
        if (!nextAt) nextAt = t + REST_MS;
        if (t >= nextAt) turnTo(snap(rot) - step, STEP_MS);
      }
      if (tween || (visible && !document.hidden && !paused && count > 1)) raf = requestAnimationFrame(frame);
    }
    function run() { if (!raf && !dead) raf = requestAnimationFrame(frame); }

    // Drag / swipe to turn. A short press is a tap and goes to the photo button.
    var dragging = false, downX = 0, downRot = 0, pid = null, moved = false;
    function onDown(e) {
      if (count < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      pid = e.pointerId; downX = e.clientX; downRot = rot; moved = false; tween = null;
      hold(4000);
    }
    function onMove(e) {
      if (pid !== e.pointerId) return;
      var dx = e.clientX - downX;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) { moved = true; dragging = true; box.classList.add('is-dragging'); try { stage.setPointerCapture(pid); } catch (err) {} }
      rot = downRot + dx * (step / (cards[0].offsetWidth * .9));
      apply();
    }
    function onUp(e) {
      if (pid !== e.pointerId) return;
      pid = null;
      if (moved) { dragging = false; box.classList.remove('is-dragging'); turnTo(snap(rot), 520); hold(3500); }
    }
    // A drag that ends over a photo must not count as a tap on it.
    function onClickCapture(e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('click', onClickCapture, true);

    // Tap: a side photo comes to the front, the front photo opens full size.
    cards.forEach(function (c, i) {
      c.addEventListener('click', function () {
        var a = norm(i * step + rot);
        if (Math.abs(a) < step / 2 || count < 2) { hold(1e9); lightbox.open(c.querySelector('img').src, c); }
        else { turnTo(rot - a, 700); hold(4000); }
      });
      c.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      });
    });
    lightbox.onClose = function () { holdUntil = 0; hold(1500); run(); };

    // Mouse resting on the stage: hold the turn.
    var onEnter = function (e) { if (e.pointerType === 'mouse') holdUntil = 1e15; };
    var onLeave = function (e) { if (e.pointerType === 'mouse') { holdUntil = 0; hold(1200); run(); } };
    stage.addEventListener('pointerenter', onEnter);
    stage.addEventListener('pointerleave', onLeave);

    // Control bar.
    function go(dir) {
      var target = snap(tween ? tween.to : rot) - dir * step;
      turnTo(target, 700);
      if (!paused) hold(3500);
      // Keep keyboard focus on the photo that is now in front.
      var idx = ((Math.round(-target / step) % count) + count) % count;
      var real = box.querySelector('.mi-carousel__card:not([tabindex])[data-photo="' + cards[idx].getAttribute('data-photo') + '"]');
      if (box.contains(document.activeElement) && real) real.focus({ preventScroll: true });
    }
    var toggle = btn('toggle');
    function setPaused(on) {
      paused = on;
      if (toggle) {
        toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
        toggle.setAttribute('aria-label', on ? 'Play photos' : 'Pause photos');
        bar.classList.toggle('is-paused', on);
      }
      if (!on) { holdUntil = 0; nextAt = performance.now() + 600; run(); }
    }
    if (toggle) toggle.addEventListener('click', function () { setPaused(!paused); });
    if (btn('prev')) btn('prev').addEventListener('click', function () { go(-1); });
    if (btn('next')) btn('next').addEventListener('click', function () { go(1); });

    var onResize = function () { layout(); };
    window.addEventListener('resize', onResize);
    var onVis = function () { run(); };
    document.addEventListener('visibilitychange', onVis);
    // Images change the frame size only through CSS, but fonts/layout can settle late.
    layout();
    // First turn once the stage's own entrance has settled.
    hold(1600);
    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) { layout(); run(); }
      });
      io.observe(box);
    } else { visible = true; run(); }

    stopGallery = function () {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      if (io) io.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      lightbox.destroy();
    };
  }

  /* Full-size photo viewer: Esc, the close button or a tap outside the photo
     closes it, and focus goes back to the photo that opened it. */
  function makeLightbox() {
    var el = document.createElement('div');
    el.className = 'mi-lightbox';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Photo');
    el.innerHTML = '<img class="mi-lightbox__img" alt="">' +
      '<button class="mi-gbtn mi-lightbox__close" type="button" aria-label="Close photo">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>';
    document.body.appendChild(el);
    var img = el.querySelector('img'), close = el.querySelector('button'), opener = null, timer = 0;
    var api = { onClose: null };
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); api.close(); } else if (e.key === 'Tab') { e.preventDefault(); close.focus(); } }
    api.open = function (src, from) {
      opener = from;
      img.src = src;
      clearTimeout(timer);
      el.hidden = false;
      requestAnimationFrame(function () { el.classList.add('is-open'); });
      document.addEventListener('keydown', onKey);
      close.focus({ preventScroll: true });
    };
    api.close = function () {
      if (el.hidden) return;
      el.classList.remove('is-open');
      document.removeEventListener('keydown', onKey);
      timer = setTimeout(function () { el.hidden = true; img.removeAttribute('src'); }, reduceMotion ? 0 : 220);
      if (opener) opener.focus({ preventScroll: true });
      if (api.onClose) api.onClose();
    };
    api.destroy = function () { document.removeEventListener('keydown', onKey); clearTimeout(timer); if (el.parentNode) el.parentNode.removeChild(el); };
    close.addEventListener('click', function () { api.close(); });
    el.addEventListener('click', function (e) { if (e.target === el) api.close(); });
    return api;
  }

  function setupMusic(root) {
    var btn = root.querySelector('[data-mi-music]');
    var audio = root.querySelector('[data-mi-audio]');
    if (!btn || !audio) return null;
    function set(on) {
      if (on) { var p = audio.play(); if (p && p.catch) p.catch(function () { set(false); }); }
      else audio.pause();
      btn.classList.toggle('is-playing', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', on ? 'Pause music' : 'Play music');
    }
    btn.addEventListener('click', function () { set(audio.paused); });
    return set;
  }

  /* Tab icon = the invitation's main photo, the same rule as the Card and Host
     Page (faviconTags/applyPageIcon in export.js). No photo: the InviteAura mark stays. */
  function setPageIcon(photo) {
    var src = typeof photo === 'string' ? photo.trim() : '';
    if (!src || !document.head) return;
    var old = document.head.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]');
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    var mime = src.slice(0, 5) === 'data:' ? (/^data:(image\/[\w.+-]+)/.exec(src) || ['', ''])[1]
      : ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' })[
          String((/\.([a-z0-9]+)(?:[?#]|$)/i.exec(src) || ['', ''])[1]).toLowerCase()] || '';
    ['icon', 'apple-touch-icon'].forEach(function (rel) {
      var l = document.createElement('link');
      l.rel = rel;
      l.href = src;
      if (rel === 'icon' && mime) l.type = mime;
      document.head.appendChild(l);
    });
  }

  function render() {
    var root = document.getElementById('motion-root');
    if (!root) return;
    var data = loadData();
    setPageIcon(data.photo);
    var theme = themeFor(data.template);
    if (!theme) {
      root.innerHTML = unsupported(data);
      return;
    }
    T = theme;
    /* Preview another style set: motion.html#fx=lotus.flip.album (any part
       may be empty). Only for the engine cards; Tamil keeps its own reel. */
    if (hashFlags.fx && !T.tamil) {
      var pick = String(hashFlags.fx).split('.');
      T.fx = { intro: pick[0] || T.fx.intro, date: pick[1] || T.fx.date, moments: pick[2] || T.fx.moments };
    }
    applyTheme(T);
    var still = !!hashFlags.still;
    root.innerHTML = build(data);
    var mi = root.querySelector('[data-mi]');
    if (still) mi.classList.add('mi--still');
    if (reduceMotion) mi.classList.add('mi--reduced');

    var music = setupMusic(root);
    setupShare(root, data);
    setupScreens(root);
    setupPager(root);
    setupDoors(root, still, music);
    setupAutoplay(root, still);
    setupReveal(root, still);
    setupHeroLoops(root);
    if (window.IH && IH.countdown) IH.countdown.mount(root);
    setupScrollDate(root, still);
    setupDateBox(root, still);
    setupPath(root, data, still);
    if (T.fx.moments === 'carousel') setupGallery(root); else setupMoments(root, still);
    fitMoments(root);
    setupFrames(root);
    if (still) {
      playHero(root);
      if (hashFlags.y) window.scrollTo(0, +hashFlags.y || 0);
    }

    root.querySelector('[data-mi-replay]').addEventListener('click', function () {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      window.scrollTo(0, 0);
      hashFlags = {};
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', function () { setTimeout(render, 30); });
})();
