/* ====================================================================
   export.js — the invitation as a single downloadable file

   The site is deployed to GitHub Pages, which is static hosting: nothing
   can write a file when a host finishes their invitation. Sharing is
   therefore done with a link that carries its own contents (js/link.js).

   This module covers the other route — building one self-contained .html
   the host can download and send as an attachment, or commit into
   invitation_card/ to publish it at its own URL. Photos stay embedded as
   data URLs so the file works anywhere on its own.

   Public surface:
     IH.exportPage.personName(state)  -> 'John Doe'
     IH.exportPage.fileName(state)    -> 'Rahul_Priya_15-08-2026_1830.html'
     IH.exportPage.baseName(state)    -> 'Rahul_Priya_15-08-2026_1830'
     IH.exportPage.buildInvitationFilename(state) -> 'Rahul_Priya_15-08-2026_1830.html'
     IH.exportPage.buildHtml(state, opts) -> full document as a string
     IH.exportPage.download(state)    -> triggers a browser download

   fileName() is the one canonical filename generator. js/publish.js and
   api/_validate.js both ask for the same name here, so the hosted page,
   the .zip and the GitHub commit all use the exact same filename.

   opts.up is how far the page sits below the site root, as a path prefix
   ('../' for invitation_card/Name.html, '../../../' for a page nested in
   invitation_card/Names/Date/). js/publish.js uses it for the second form.
   ==================================================================== */

(function () {
  'use strict';

  var IH = window.IH || (window.IH = {});
  var dom = IH.dom;

  var FOLDER = 'invitation_card';
  /* Hosting writes the host page to invitation_card/ and the card
     page, under the same name, to invitation_card/invitations/. */
  var SAVE_DIR = 'invitations';
  var MAX_BASE = 60;
  var s = function (v) { return String(v == null ? '' : v).trim(); };

  /* Footer "Make your own invite free" link: always the live site (a
     downloaded or published page has no site beside it), opening the same
     design, tagged so GA4 counts guests who came from an invitation. */
  function makeOwnUrl(template, eventType) {
    var slug = /^[a-z0-9-]{1,100}$/.test(s(template)) ? s(template) : '';
    var camp = /^[a-z0-9-]{1,60}$/.test(s(eventType)) ? s(eventType) : 'invite';
    return 'https://www.inviteaura.in/' + (slug ? 'templates/' + slug : 'templates.html') +
      '?utm_source=invite&utm_medium=footer&utm_campaign=' + camp;
  }

  /* "Download image" button shared by the host page and the card page:
     saves the invitation (data-target) as a JPG with html2canvas. */
  /* html2canvas-pro: same API, but reads modern CSS colours (color-mix,
     color()) that the designs use and html2canvas 1.4.1 rejects. */
  var HTML2CANVAS = 'https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js';
  var DL_BTN_CSS = [
    '.site-dl-btn{position:fixed;right:20px;bottom:20px;z-index:900;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(22,18,28,.86);color:#fff;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:0 0 0 1px rgba(0,0,0,.35),0 12px 30px rgba(0,0,0,.35);cursor:pointer;transition:transform .2s ease,opacity .2s ease}',
    '.site-dl-btn--stack{bottom:84px}',
    '.site-dl-btn:hover{transform:scale(1.08)}',
    '.site-dl-btn svg{width:22px;height:22px}',
    '.site-dl-btn.is-busy{opacity:.6;pointer-events:none}',
    /* Phones: smaller corner buttons (music + download) so they do not cover the card. */
    '@media (max-width:600px){.site-music-btn,.site-dl-btn{right:calc(10px + env(safe-area-inset-right));bottom:calc(10px + env(safe-area-inset-bottom));width:40px;height:40px;border-width:1.5px}.site-dl-btn--stack{bottom:calc(58px + env(safe-area-inset-bottom))}.site-music-btn svg,.site-dl-btn svg{width:18px;height:18px}}'
  ].join('\n');
  var DL_SCRIPT = [
    '  // --- Download image ---',
    '  (function () {',
    '    var btn = document.getElementById("site-dl-btn");',
    '    if (!btn) return;',
    '    /* Google Fonts CSS is cross-origin, so it is fetched and its Latin,',
    '       Telugu and Tamil files inlined, as the editor\'s JPG does. */',
    '    var fontCssPromise = null;',
    '    function fontCss() {',
    '      var link = document.querySelector("link[href*=\\"fonts.googleapis.com/css\\"]");',
    '      if (!link || !window.fetch) return Promise.resolve("");',
    '      var toDataUrl = function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); }); };',
    '      return fontCssPromise || (fontCssPromise = fetch(link.href).then(function (res) { return res.text(); }).then(function (css) {',
    '        var faces = (css.match(/@font-face\\s*\\{[^}]*\\}/g) || []).filter(function (f) { return !/unicode-range/.test(f) || /U\\+0000-00FF|U\\+0C00|U\\+0B8/i.test(f); });',
    '        return Promise.all(faces.map(function (f) {',
    '          var m = f.match(/url\\((https:[^)]+)\\)/);',
    '          if (!m) return f;',
    '          return fetch(m[1]).then(function (res) { return res.blob(); }).then(toDataUrl).then(function (d) { return f.replace(m[1], d); }).catch(function () { return ""; });',
    '        }));',
    '      }).then(function (list) { return list.join("\\n"); }).catch(function () { fontCssPromise = null; return ""; }));',
    '    }',
    '    btn.addEventListener("click", function () {',
    '      var target = document.querySelector(btn.getAttribute("data-target"));',
    '      if (!target || (!window.htmlToImage && !window.html2canvas)) return;',
    '      btn.classList.add("is-busy");',
    '      var skip = function (el) { return el.id === "site-dl-btn" || el.id === "site-music-btn"; };',
    '      /* A whole host page is tall; phones (Safari) refuse a canvas over ~16M',
    '         pixels, so the scale drops from 2 only as far as the page needs. */',
    '      var area = Math.max(1, target.scrollWidth * target.scrollHeight);',
    '      var ratio = Math.max(0.5, Math.min(2, Math.sqrt(16e6 / area)));',
    '      var viaH2C = function () { return html2canvas(target, { scale: ratio, useCORS: true, backgroundColor: "#ffffff", ignoreElements: skip })',
    '        .then(function (canvas) { return canvas.toDataURL("image/jpeg", 0.92); }); };',
    '      /* html-to-image lets the browser paint the page itself, as the editor\'s',
    '         JPG does, so veils, fades and blend modes match the preview. */',
    '      var shot = window.htmlToImage',
    '        ? (document.fonts ? document.fonts.ready : Promise.resolve()).then(fontCss).then(function (css) {',
    '            return htmlToImage.toJpeg(target, { pixelRatio: ratio, quality: 0.92, backgroundColor: "#ffffff", style: { margin: "0" }, fontEmbedCSS: css,',
    '              filter: function (el) { return !(el.id && skip(el)); } });',
    '          }).catch(function (err) { console.warn("Native capture failed, using html2canvas", err); return viaH2C(); })',
    '        : viaH2C();',
    '      shot',
    '        .then(function (url) {',
    '          var a = document.createElement("a");',
    '          a.href = url;',
    '          a.download = btn.getAttribute("data-file") || "invitation.jpg";',
    '          document.body.appendChild(a); a.click(); a.remove();',
    '        })',
    '        .catch(function (err) { console.error("Download image failed", err); })',
    '        .then(function () { btn.classList.remove("is-busy"); });',
    '    });',
    '  })();'
  ].join('\n');

  function dlButton(state, target, stacked) {
    return '<button id="site-dl-btn" class="site-dl-btn' + (stacked ? ' site-dl-btn--stack' : '') + '" type="button"' +
      ' aria-label="Download invitation image" title="Download image"' +
      ' data-target="' + target + '" data-file="' + fileName(state).replace(/\.html$/, '.jpg') + '">' +
      '<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>' +
      '</button>';
  }

  /* ------------------------------------------------------------------
     1. Naming
     ------------------------------------------------------------------ */

  /* The human name the file is named after, in priority order. */
  function personName(state) {
    if (!state) return '';
    var s = function (v) { return String(v == null ? '' : v).trim(); };

    /* Couple occasions name the file after the couple, even if a leftover
       personName from another occasion is still in the draft. */
    var coupleType = state.eventType === 'wedding' || state.eventType === 'engagement' || state.eventType === 'reception';
    if (s(state.personName) && !(coupleType && s(state.groomName) && s(state.brideName))) return s(state.personName);

    /* A naming ceremony names the baby, so the file follows the baby when
       personName is empty (or already moved aside for the baby). */
    if (s(state.babyName)) return s(state.babyName);

    /* Groom first, matching the order the card itself prints the names. */
    var bride = s(state.brideName), groom = s(state.groomName);
    if (state.namesSwapped) {
      if (bride && groom) return bride + ' and ' + groom;
    } else {
      if (bride && groom) return groom + ' and ' + bride;
    }
    if (bride || groom) return bride || groom;

    if (s(state.hostName)) return s(state.hostName);
    if (s(state.title)) return s(state.title);
    return '';
  }

  /* 'John Doe' -> 'John_Doe'. Anything a filesystem could choke on goes. */
  function safeBase(name) {
    var raw = String(name || '');
    if (raw.normalize) raw = raw.normalize('NFKD');

    var base = raw
      .replace(/[̀-ͯ]/g, '')  // drop accents left behind by NFKD
      .replace(/&/g, ' ')
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^A-Za-z0-9_-]/g, '')
      .replace(/_{2,}/g, '_')
      .replace(/^[_-]+|[_-]+$/g, '')
      .slice(0, MAX_BASE);

    return base || 'Invitation';
  }

  /* ------------------------------------------------------------------
     The one canonical filename generator.

     Every route out of the editor — the .zip and the
     server commit — asks these functions for the name, so an invitation
     has exactly one name everywhere it goes. The occasion's eventType
     picks the field the name comes from (a wedding names the couple, a
     birthday the birthday person, a school event the school, a festival
     its title); the date always reads DD-MM-YYYY and the time, when
     present, HHMM in 24-hour form. No other file in the site builds a
     filename of its own.
     ------------------------------------------------------------------ */

  function categoryName(state) {
    var type = String((state && state.eventType) || '').toLowerCase();
    var couple = (state && state.namesSwapped ? [s(state.brideName), s(state.groomName)] : [s(state.groomName), s(state.brideName)]).filter(Boolean).join(' ');

    switch (type) {
      case 'wedding':
      case 'engagement':
      case 'reception':
        return couple;
      case 'birthday':
      case 'baby-shower':
      case 'house-warming':
      case 'anniversary':
      case 'graduation':
      case 'retirement':
      case 'farewell':
      case 'party':
        return s(state.personName);
      case 'naming-ceremony':
        return s(state.parentsName);
      case 'corporate':
      case 'school-events':
      case 'college-events':
      case 'community-events':
        return s(state.organization);
      default:                // festival, other, or a category not listed
        return s(state.title);
    }
  }

  /* Required fields are checked before a host reaches Done, so a category
     component is normally always present. If one is missing anyway (an old
     draft, a direct API call), fall back through the other name fields in
     the same order the card prints them, then to 'Invitation'. */
  function fallbackName(state) {
    return s(state.personName) || s(state.babyName) || s(state.parentsName) ||
      ((state && state.namesSwapped) ? [s(state.brideName), s(state.groomName)] : [s(s(state.groomName)), s(state.brideName)]).filter(Boolean).join(' ') ||
      s(state.organization) || s(state.hostName) || s(state.title);
  }

  /* 'YYYY-MM-DD' -> 'DD-MM-YYYY'. The form stores an ISO date; filenames
     read the day first. */
  function datePart(state) {
    var d = String((state && state.date) || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
    return d.slice(8, 10) + '-' + d.slice(5, 7) + '-' + d.slice(0, 4);
  }

  /* '18:30' -> '1830'. The form stores 24-hour HH:MM, so 6:30 PM comes
     out as 1830, and an all-day invitation simply leaves the time off. */
  function timePart(state) {
    var t = String((state && state.time) || '');
    return /^\d{2}:\d{2}$/.test(t) ? t.replace(':', '') : '';
  }

  /* The stem the page and every one of its assets share, e.g.
     'Rahul_Priya_15-08-2026_1830'. */
  function baseName(state) {
    var parts = [safeBase(categoryName(state) || fallbackName(state) || 'Invitation')];
    var date = datePart(state);
    if (date) parts.push(date);
    // Only couple occasions add the time; the others are named after the name and the date.
    var withTime = state && (state.eventType === 'wedding' || state.eventType === 'engagement' || state.eventType === 'reception');
    var time = withTime ? timePart(state) : '';
    if (time) parts.push(time);
    return parts.join('_');
  }

  /* The complete canonical filename, extension included. */
  function buildInvitationFilename(state) {
    return baseName(state) + '.html';
  }

  function fileName(state) {
    return buildInvitationFilename(state);
  }

  /* ------------------------------------------------------------------
     2. Document builder
     ------------------------------------------------------------------ */

  function esc(v) {
    return dom.escapeHtml(String(v == null ? '' : v));
  }

  /* Text placed inside <script> must not be able to close the tag. */
  function escScript(v) {
    return String(v).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  }

  function eventLabel(state) {
    var meta = IH.invitation && IH.invitation.EVENT_TYPES[state.eventType];
    return meta && state.eventType !== 'other' ? meta.label : 'Event';
  }

  function metaDescription(state) {
    var who = personName(state);
    var when = state.date ? IH.invitation.formatDate(state.date).full : '';
    return [
      who ? 'You are invited to ' + who + '’s ' + eventLabel(state).toLowerCase() : 'You are invited',
      when ? ' on ' + when : '',
      state.venue ? ' at ' + state.venue : '',
      '.'
    ].join('');
  }

  /* The page carries its own settings so it can be re-opened or migrated
     later. Images are already embedded in the markup above, so they are
     left out here rather than stored twice. */
  function leanState(state) {
    var lean = {};
    Object.keys(state).forEach(function (key) {
      if (key === 'photo' || key === 'background' || key === 'gallery' || key === 'venueImage') return;
      /* Private to the host: the email is only for the payment confirmation
         and the receipt only for re-publishing. Guests can read this JSON in
         the page source, and nothing on the page uses either. */
      if (key === 'email' || key === 'hostingPayment' || key === 'hostingPaymentId' || key === 'emailStatus') return;
      lean[key] = state[key];
    });
    lean.photoCount = (state.gallery ? state.gallery.length : 0) +
      (state.photo ? 1 : 0) + (state.background ? 1 : 0) + (state.venueImage ? 1 : 0);
    lean.generatedAt = new Date().toISOString();
    return lean;
  }

  /* ------------------------------------------------------------------
     2b. Photos → real files in invitation_card/images/
     ------------------------------------------------------------------ */

  /* One folder per kind of asset, beside the page rather than under it,
     so every invitation's photos land together. */
  var MAIN_DIR = 'main_image';
  var BG_DIR = 'background_image';
  var GALLERY_DIR = 'photos';
  var MUSIC_DIR = 'background_music';
  var ASSET_DIRS = [MAIN_DIR, BG_DIR, GALLERY_DIR, MUSIC_DIR];

  var MIME_EXT = {
    'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
    'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif'
  };

  function isDataUrl(v) {
    return typeof v === 'string' && v.slice(0, 11) === 'data:image/';
  }

  function extFor(dataUrl) {
    var m = /^data:([^;,]+)[;,]/.exec(dataUrl);
    return MIME_EXT[(m && m[1] || '').toLowerCase()] || 'png';
  }

  /* Returns a state whose image fields point at relative file paths, plus
     the list of files that belong beside the page. Every name is built from
     the same stem as the page, so an invitation's assets stay recognisably
     its own however many share the folder. */
  function extractAssets(state, stem) {
    var base = stem === undefined ? baseName(state) : String(stem);
    var assets = [];
    var out = {};
    Object.keys(state).forEach(function (k) { out[k] = state[k]; });

    function take(dataUrl, dir, suffix) {
      if (!isDataUrl(dataUrl)) return dataUrl;
      var path = dir + '/' + base + '_' + suffix + '.' + extFor(dataUrl);
      assets.push({ path: path, data: dataUrl });
      return path;
    }

    out.photo = take(state.photo, MAIN_DIR, 'image');
    out.background = take(state.background, BG_DIR, 'background');
    out.venueImage = take(state.venueImage, MAIN_DIR, 'venue');
    out.gallery = (state.gallery || []).map(function (src, i) {
      return take(src, GALLERY_DIR, 'image' + (i + 1));
    });

    return { state: out, assets: assets };
  }

  /* ------------------------------------------------------------------
     2b-i. The page icon
     ------------------------------------------------------------------ */

  /* Every published invitation — wedding, birthday, baby shower, any
     category — wears its own main photo (the Media step's main image) as
     the tab icon, so a guest recognises the card in a crowded tab bar or
     on a home-screen shortcut. Only an invitation with no photo falls
     back to the InviteAura mark.

     A data: photo is inlined only while it stays small: a downloaded file
     already carries the photo in its body and must not carry a second
     multi-megabyte copy in its head. */
  var ICON_MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
    avif: 'image/avif'
  };
  var MAX_INLINE_ICON = 150 * 1024;
  var NL = String.fromCharCode(10);

  /* noLimit: the page is being rendered live in a browser (the card and
     host previews), where a big data: photo costs nothing — the size cap
     only protects a file that gets written to disk or committed. */
  function faviconTags(photo, up, noLimit) {
    var src = typeof photo === 'string' ? photo.trim() : '';
    var mime = '';

    if (src.slice(0, 5) === 'data:') {
      if (!noLimit && src.length > MAX_INLINE_ICON) src = '';
      else mime = (/^data:(image\/[\w.+-]+)/.exec(src) || ['', ''])[1];
    } else if (src) {
      mime = ICON_MIME[String((/\.([a-z0-9]+)(?:[?#]|$)/i.exec(src) || ['', ''])[1]).toLowerCase()] || '';
    }

    if (!src) {
      return [
        '<link rel="icon" href="' + up + 'images/logo/favicon.svg?v=2" type="image/svg+xml">',
        '<link rel="icon" href="' + up + 'images/logo/favicon-32.png?v=2" type="image/png" sizes="32x32">'
      ].join(NL);
    }

    return [
      '<link rel="icon" href="' + esc(src) + '"' + (mime ? ' type="' + mime + '"' : '') + '>',
      '<link rel="apple-touch-icon" href="' + esc(src) + '">'
    ].join(NL);
  }

  /* The same rule applied to a page that is already open. card.html mounts
     the card into itself rather than building a document, so its tab icon
     is swapped here once the draft is known. Safe to call with no photo:
     the InviteAura mark goes back in its place. */
  function applyPageIcon(photo, up) {
    if (typeof document === 'undefined' || !document.head) return;

    var head = document.head;
    var old = head.querySelectorAll(
      'link[rel="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]'
    );
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);

    var holder = document.createElement('div');
    holder.innerHTML = faviconTags(photo, typeof up === 'string' ? up : '', true);
    while (holder.firstChild) {
      var node = holder.firstChild;
      holder.removeChild(node);
      if (node.nodeType === 1) head.appendChild(node);
    }
  }

  /* An image the host picked out of the repository is written as a path
     from the site root ('images/hero/card-baby.svg'), which is wrong once
     the page is sitting inside invitation_card/. Everything else already
     resolves: data: URLs and absolute URLs carry no context, and the
     asset folders are deliberately relative — they sit beside the page. */
  function resolvePaths(state, up) {
    if (IH.weddingDesigns && IH.weddingDesigns.ownData) state = IH.weddingDesigns.ownData(state);   // own fields only
    function fix(src) {
      if (typeof src !== 'string' || !src) return src;
      if (/^(data:|https?:|\/\/|\/|\.\.?\/)/.test(src)) return src;
      for (var i = 0; i < ASSET_DIRS.length; i++) {
        if (src.slice(0, ASSET_DIRS[i].length + 1) === ASSET_DIRS[i] + '/') return src;
      }
      return up + src;
    }

    var out = {};
    Object.keys(state).forEach(function (k) { out[k] = state[k]; });
    /* Festival heading: an empty or generic title becomes the card's own festival name (user 2026-12-20). */
    if ((out.eventType === 'festival' || out.eventType === 'wishes') && IH.weddingDesigns && IH.weddingDesigns.festTitle) out.title = IH.weddingDesigns.festTitle(out.title, out.template) || out.title;
    if (out.eventType === 'wishes') out.showCountdown = false;
    if (out.eventType === 'party' && IH.weddingDesigns && IH.weddingDesigns.partyTitle) {
      out.title = IH.weddingDesigns.partyTitle(out.title, out.template);
      out.additionalTitle = IH.weddingDesigns.partyHeader(out.additionalTitle, state.hostName);
    }
    if (out.eventType === 'birthday' && IH.weddingDesigns && IH.weddingDesigns.bdayTitleText) out.title = IH.weddingDesigns.bdayTitleText(out.title);   // no "Birthday Celebration" line   // Wishes: a greeting has no countdown (user 2026-12-21)
    out.photo = fix(state.photo);
    out.background = fix(state.background);
    out.venueImage = fix(state.venueImage);
    out.musicFile = fix(state.musicFile);
    if (state.gallery) out.gallery = state.gallery.map(fix);

    return out;
  }

  /* ------------------------------------------------------------------
     2c. Palette resolution — same as the card renderer uses
     ------------------------------------------------------------------ */

  /* '#RRGGBB' (or '#RGB') -> 'rgba(r,g,b,a)' so gradients can be built
     from a template's palette without a canvas. */
  function rgba(hex, alpha) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    if (isNaN(n)) return 'rgba(40,20,40,' + alpha + ')';
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  /* The same palette resolution the card renderer uses: the template the
     host chose, or their custom colours, then the default wedding palette. */
  function paletteFor(state) {
    var tpl = IH.data && IH.data.getTemplate ? IH.data.getTemplate(state.template) : null;
    var c = state.colors || (tpl && tpl.colors) ||
      (state.template === 'telugu-pelli'
        ? { primary: '#7A1C28', secondary: '#B8860B', bg1: '#FAF5EC', bg2: '#F5EADB', ink: '#3D2E1E' }
        : (state.template === 'tamil-thirumanam'
          ? { primary: '#762D3A', secondary: '#C49A45', bg1: '#F8F2E4', bg2: '#FFF9ED', ink: '#59473B' }
          : { primary: '#8B2F58', secondary: '#C9871F', bg1: '#FDF0F4', bg2: '#F6D9E4', ink: '#3A1B2B' }));
    var fontKey = state.font || (state.template === 'telugu-pelli' ? 'telugu' : (state.template === 'tamil-thirumanam' ? 'tamil' : 'playfair'));
    var fonts = (IH.invitation && IH.invitation.GOOGLE_FONTS &&
      IH.invitation.GOOGLE_FONTS[fontKey]) ||
      (state.template === 'telugu-pelli'
        ? { display: "InvLower, 'Cinzel', 'Noto Serif Telugu', Georgia, serif", body: "'Cormorant Garamond', 'Noto Serif Telugu', 'DM Sans', serif" }
        : (state.template === 'tamil-thirumanam'
          ? { display: "InvLower, 'Cinzel', 'Noto Serif Tamil', Georgia, serif", body: "'Cormorant Garamond', 'Noto Serif Tamil', 'DM Sans', serif" }
          : { display: "'Playfair Display', Georgia, serif", body: "'DM Sans', system-ui, sans-serif" }));
    return {
      primary: c.primary, secondary: c.secondary, bg1: c.bg1, bg2: c.bg2, ink: c.ink,
      display: fonts.display, body: fonts.body
    };
  }

  function eventMeta(state) {
    var type = String(state.eventType || 'other');
    return (IH.invitation && IH.invitation.EVENT_TYPES &&
      IH.invitation.EVENT_TYPES[type]) ||
      { label: 'Event', kicker: 'You are invited' };
  }

  function brandText(state) {
    var type = String(state.eventType || '');
    if (type === 'wedding' || type === 'engagement' || type === 'reception' || type === 'anniversary') {
      var g = String(state.groomName || '').trim(), b = String(state.brideName || '').trim();
      if (state.namesSwapped) {
        var tmp = g; g = b; b = tmp;
      }
      if (g && b) return g + ' & ' + b;
      if (g || b) return g || b;
    }
    /* Wishes: the greeting ("Happy Raksha Bandhan") is the page's name, not the person it is for. */
    if (type === 'wishes') {
      var WDb = window.IH && IH.weddingDesigns;
      return String((WDb && WDb.festTitle ? WDb.festTitle(state.title, state.template) : state.title) || state.title || 'Warm Wishes').trim();
    }
    if (type === 'birthday') return String(state.personName || state.title || 'Happy Birthday').trim();
    return String(state.personName || state.babyName || state.title || state.hostName || '').trim();
  }

  /* ------------------------------------------------------------------
     Complete Host Page stylesheet (matches lovely-and-nani reference)
     ------------------------------------------------------------------ */

  function siteHostPageCss(p) {
    return [
      ':root{',
      '  --site-p:' + p.primary + ';',
      '  --site-s:' + p.secondary + ';',
      '  --site-b1:' + p.bg1 + ';',
      '  --site-b2:' + p.bg2 + ';',
      '  --site-ink:' + p.ink + ';',
      '  --site-fd:' + p.display + ';',
      '  --site-fb:' + p.body + ';',
      '}',
      'html{scroll-behavior:smooth}',
      '[id]{scroll-margin-top:72px}',
      'body{margin:0;font-family:InvDigits, var(--site-fb);color:var(--site-ink);background:var(--site-b1);line-height:1.6;overflow-x:hidden}',
      'img{max-width:100%;display:block}',
      'a{text-decoration:none;color:inherit}',
      'button{font:inherit;cursor:pointer}',
      'h1,h2,h3{margin:0}',
      '.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
      '.site-container{width:min(100% - 48px,1200px);margin-inline:auto}',
      '',
      '/* Nav */',
      '.site-nav{position:sticky;top:0;z-index:100;background:color-mix(in srgb,var(--site-b1) 88%,transparent);-webkit-backdrop-filter:blur(14px) saturate(160%);backdrop-filter:blur(14px) saturate(160%);border-bottom:1px solid color-mix(in srgb,var(--site-ink) 10%,transparent);transition:box-shadow .3s ease}',
      '.site-nav.is-scrolled{box-shadow:0 10px 28px rgba(20,10,25,.08)}',
      '.site-nav__inner{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px;width:min(100% - 48px,1200px);margin-inline:auto}',
      '.site-nav__brand{font-family:InvDigits, var(--site-fd);font-size:1.22rem;font-weight:700;color:var(--site-p);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:60%}',
      '.site-nav__menu{display:flex;align-items:center;gap:4px}',
      '.site-nav__link{padding:8px 14px;border-radius:999px;font-size:.9rem;font-weight:600;color:var(--site-ink);opacity:.8;transition:all .2s ease}',
      '.site-nav__link:hover{opacity:1;background:color-mix(in srgb,var(--site-p) 12%,transparent);color:var(--site-p)}',
      '.site-nav__burger{display:none;align-items:center;justify-content:center;width:42px;height:42px;border-radius:12px;border:1px solid color-mix(in srgb,var(--site-ink) 14%,transparent);background:transparent;color:var(--site-ink)}',
      '.site-nav__burger svg{width:22px;height:22px}',
      '',
      '/* Hero */',
      '.site-hero{position:relative;min-height:100svh;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;background-size:cover;background-position:center;isolation:isolate}',
      '.site-hero__shade{position:absolute;inset:0;z-index:0;background:linear-gradient(180deg,rgba(20,10,25,.32),rgba(20,10,25,.62));pointer-events:none}',
      '.site-hero__inner{position:relative;z-index:1;max-width:900px;width:100%;padding:96px 24px;display:grid;justify-items:center}',
      '.site-hero__photo{width:132px;height:132px;object-fit:cover;border-radius:50%;border:4px solid rgba(255,255,255,.75);box-shadow:0 18px 50px rgba(0,0,0,.35);margin-bottom:26px}',
      '.site-hero__kicker{text-transform:uppercase;letter-spacing:.24em;font-size:.78rem;font-weight:700;color:rgba(255,255,255,.92)}',
      '.site-hero__additional-title{font-family:InvDigits, var(--site-fd);letter-spacing:.28em;font-size:clamp(.8rem,1.8vw,1.1rem);font-weight:700;color:var(--site-s);margin-top:12px;margin-bottom:4px;text-wrap:balance;white-space:pre-line}',
      '.site-hero__additional-subtitle{font-family:InvDigits, var(--site-fb);font-style:italic;letter-spacing:.06em;font-size:clamp(.75rem,1.5vw,.95rem);font-weight:500;color:rgba(255,255,255,.88);margin-bottom:12px;text-wrap:balance;white-space:pre-line}',
      '.site-hero__names{font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(2.6rem,9vw,6.2rem);line-height:1.02;margin:18px 0 6px;text-wrap:balance}',
      '.site-hero__names .amp{display:block;font-size:.6em;font-weight:600;line-height:1.7;color:var(--site-s)}',
      '.site-hero__couple{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:start;justify-content:center;gap:0 clamp(8px,2vw,18px);margin:18px 0 6px;width:100%}',
      '.site-hero__person{display:contents}',
      '.site-hero__person--left .site-hero__person-name,.site-hero__person:first-child .site-hero__person-name{grid-column:1;grid-row:1;text-align:right}',
      '.site-hero__person--right .site-hero__person-name,.site-hero__person:last-child .site-hero__person-name{grid-column:3;grid-row:1;text-align:left}',
      '.site-hero__person--left .site-hero__person-parents,.site-hero__person:first-child .site-hero__person-parents{grid-column:1;grid-row:2;text-align:right}',
      '.site-hero__person--right .site-hero__person-parents,.site-hero__person:last-child .site-hero__person-parents{grid-column:3;grid-row:2;text-align:left}',
      '.site-hero__couple:not(.site-hero__couple--swapped) .site-hero__person--groom .site-hero__person-name{grid-column:1;grid-row:1;text-align:right}',
      '.site-hero__couple:not(.site-hero__couple--swapped) .site-hero__person--bride .site-hero__person-name{grid-column:3;grid-row:1;text-align:left}',
      '.site-hero__couple:not(.site-hero__couple--swapped) .site-hero__person--groom .site-hero__person-parents{grid-column:1;grid-row:2;text-align:right}',
      '.site-hero__couple:not(.site-hero__couple--swapped) .site-hero__person--bride .site-hero__person-parents{grid-column:3;grid-row:2;text-align:left}',
      '.site-hero__couple--swapped .site-hero__person--bride .site-hero__person-name{grid-column:1;grid-row:1;text-align:right}',
      '.site-hero__couple--swapped .site-hero__person--groom .site-hero__person-name{grid-column:3;grid-row:1;text-align:left}',
      '.site-hero__couple--swapped .site-hero__person--bride .site-hero__person-parents{grid-column:1;grid-row:2;text-align:right}',
      '.site-hero__couple--swapped .site-hero__person--groom .site-hero__person-parents{grid-column:3;grid-row:2;text-align:left}',
      '.site-hero__person-name{font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(2rem,6.5vw,4.5rem);line-height:1.08;margin:0;overflow-wrap:break-word;hyphens:auto;text-wrap:balance}',
      '.site-hero__couple-sep{grid-column:2;grid-row:1;flex:none;display:flex;align-items:center;justify-content:center;align-self:flex-start;padding-top:clamp(0.2rem,1vw,0.6rem);font-size:clamp(1.6rem,4vw,3rem);font-weight:400;color:var(--site-s);line-height:1.2}',
      '.site-hero__person-parents{margin-top:8px;font-size:clamp(.78rem,1.4vw,.92rem);line-height:1.35;color:rgba(255,255,255,.9)}',
      '.site-hero__person-parents span{display:block;font-size:.74em;text-transform:uppercase;letter-spacing:.12em;opacity:.8;margin-bottom:2px;font-weight:600}',
      '.site-hero__person-parents strong{display:block;font-weight:600;color:#fff}',
      '.site-hero__sub{font-family:InvDigits, var(--site-fd);font-size:clamp(1.1rem,2.6vw,1.7rem);color:rgba(255,255,255,.94)}',
      /* Wishes: the person the wish is for, a clear script line under the greeting (user 2026-12-24). */
      'p.site-hero__wish-for,p.site-invite__wish-for,p.site-wish-from{font-family:InvDigits, var(--site-fd)!important;font-size:clamp(1.9rem,7vw,2.6rem)!important;line-height:1.2!important;margin:6px 0 14px!important;text-wrap:balance;text-transform:none!important;font-style:normal!important;font-weight:400!important;letter-spacing:0!important}',
      'p.site-invite__wish-for{color:var(--site-p)!important;margin:-6px 0 16px!important}',
      'p.site-wish-from{margin:0 0 6px!important}',
      '.site-hero__when{margin-top:16px;letter-spacing:.14em;font-size:.92rem;text-transform:uppercase;opacity:.92}',
      '.site-hero__cta{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:34px}',
      '.site-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:13px 24px;border-radius:999px;font-weight:700;font-size:.95rem;border:1px solid transparent;transition:transform .2s ease,box-shadow .2s ease;color:#fff}',
      '.site-btn svg{width:17px;height:17px}',
      '.site-btn:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(0,0,0,.22)}',
      '.site-btn--light{background:#fff;color:var(--site-p)}',
      '.site-btn--ghost{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.4)}',
      '.site-btn--solid{background:var(--site-p);color:#fff}',
      '.site-btn--soft{background:color-mix(in srgb,var(--site-p) 11%,transparent);color:var(--site-p)}',
      '',
      '/* Sections */',
      '.site-section{padding:88px 0;scroll-margin-top:72px}',
      '.site-section--alt{background:color-mix(in srgb,var(--site-b2) 40%,var(--site-b1))}',
      '.site-title{text-align:center;margin-bottom:52px}',
      '.site-title__eyebrow{text-transform:uppercase;letter-spacing:.2em;font-size:.74rem;font-weight:700;color:var(--site-p)}',
      '.site-title h2{font-family:InvDigits, var(--site-fd);font-size:clamp(2rem,5vw,3.1rem);margin:12px 0 14px;color:var(--site-ink)}',
      '.site-title p{max-width:640px;margin:0 auto;color:color-mix(in srgb,var(--site-ink) 72%,transparent);font-size:1.02rem}',
      '',
      '/* Story */',
      '.site-story{max-width:820px;margin:0 auto;text-align:center}',
      '.site-story p{font-family:InvDigits, var(--site-fd);font-size:clamp(1.25rem,2.8vw,1.75rem);line-height:1.85;color:var(--site-ink);white-space:pre-line}',
      '.site-story.site-info{box-sizing:border-box;max-width:820px;padding:clamp(22px,4vw,34px) clamp(18px,4vw,32px);border:1px solid rgba(255,255,255,.22);border-radius:18px;background:rgba(255,255,255,.08);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',   /* = countdown box (user 2026-12-20) */
      '.site-story.site-info p.site-info__line{font-family:InvDigits, var(--site-fb);font-size:clamp(1.02rem,2.2vw,1.18rem);line-height:1.6;font-weight:500;font-style:normal;white-space:normal;margin:0;overflow-wrap:anywhere}',
      '.site-info__sep{display:block;width:7px;height:7px;margin:12px auto;background:currentColor;transform:rotate(45deg);opacity:.45}',
      'body.site-host--wd .site-info__sep{background:var(--wd-accent);opacity:.8}',
      '',
      '/* Details */',
      '.site-details{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px}',
      '.site-detail{background:rgba(255,255,255,.72);border:1px solid color-mix(in srgb,var(--site-ink) 10%,transparent);border-radius:20px;padding:30px 22px;text-align:center}',
      '.site-detail svg{width:26px;height:26px;color:var(--site-p)}',
      '.site-detail small{display:block;text-transform:uppercase;letter-spacing:.16em;font-size:.7rem;font-weight:700;color:color-mix(in srgb,var(--site-p) 85%,#000);margin:12px 0 6px}',
      '.site-detail strong{font-family:InvDigits, var(--site-fd);font-size:1.18rem;line-height:1.45}',
      '',
      '/* Gallery */',
      '.site-gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;grid-auto-flow:dense}',
      '.site-gallery__item{position:relative;margin:0;overflow:hidden;border-radius:18px;aspect-ratio:1;cursor:zoom-in;background:color-mix(in srgb,var(--site-p) 14%,var(--site-b1))}',
      /* Out of flow so the grid, not the photo's own height, sizes each tile
         (a tall photo in the 3-photo layout's two-row tile stretched it). */
      '.site-gallery__item img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:transform .6s ease}',
      '.site-gallery__item:hover img,.site-gallery__item:focus-visible img{transform:scale(1.07)}',
      '.site-gallery__item:focus-visible{outline:3px solid var(--site-p);outline-offset:2px}',
      '.site-gallery__zoom{position:absolute;inset:0;display:grid;place-items:center;background:linear-gradient(180deg,transparent,rgba(20,10,25,.45));opacity:0;transition:opacity .3s ease;color:#fff}',
      '.site-gallery__zoom span{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;background:rgba(255,255,255,.25);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-size:1.4rem;line-height:1}',
      '.site-gallery__item:hover .site-gallery__zoom,.site-gallery__item:focus-visible .site-gallery__zoom{opacity:1}',
      /* Gallery pattern per photo count; 6 photos keep the original wide-first mosaic. */
      '.site-gallery.site-gallery--n1{grid-template-columns:1fr;max-width:860px;margin-inline:auto}',
      '.site-gallery.site-gallery--n1 .site-gallery__item{grid-column:auto;grid-row:auto;aspect-ratio:16/9}',
      '.site-gallery.site-gallery--n2{grid-template-columns:repeat(2,1fr);max-width:980px;margin-inline:auto}',
      '.site-gallery.site-gallery--n2 .site-gallery__item{grid-column:auto;grid-row:auto;aspect-ratio:1}',
      '.site-gallery.site-gallery--n3{grid-template-columns:2fr 1fr;grid-template-rows:repeat(2,1fr)}',
      '.site-gallery.site-gallery--n3 .site-gallery__item{grid-column:auto;grid-row:auto}',
      '.site-gallery.site-gallery--n3 .site-gallery__item:first-child{grid-row:span 2;aspect-ratio:auto}',
      '.site-gallery.site-gallery--n4{grid-template-columns:repeat(3,1fr)}',
      '.site-gallery.site-gallery--n4 .site-gallery__item{grid-column:auto;grid-row:auto}',
      '.site-gallery.site-gallery--n4 .site-gallery__item:first-child{grid-column:1/-1;aspect-ratio:21/9}',
      '.site-gallery.site-gallery--n5{grid-template-columns:repeat(6,1fr)}',
      '.site-gallery.site-gallery--n5 .site-gallery__item{grid-column:span 2;grid-row:auto}',
      '.site-gallery.site-gallery--n5 .site-gallery__item:nth-child(-n+2){grid-column:span 3;aspect-ratio:4/3}',
      '@media(max-width:920px){',
      '  .site-gallery.site-gallery--n1{grid-template-columns:1fr}',
      '  .site-gallery.site-gallery--n1 .site-gallery__item{aspect-ratio:4/3}',
      '  .site-gallery.site-gallery--n3{grid-template-columns:repeat(2,1fr);grid-template-rows:none}',
      '  .site-gallery.site-gallery--n3 .site-gallery__item:first-child{grid-column:1/-1;grid-row:auto;aspect-ratio:16/10}',
      '  .site-gallery.site-gallery--n4{grid-template-columns:repeat(2,1fr)}',
      '  .site-gallery.site-gallery--n4 .site-gallery__item:first-child{grid-column:auto;aspect-ratio:1}',
      '  .site-gallery.site-gallery--n5{grid-template-columns:repeat(2,1fr)}',
      '  .site-gallery.site-gallery--n5 .site-gallery__item,.site-gallery.site-gallery--n5 .site-gallery__item:nth-child(-n+2){grid-column:auto;aspect-ratio:1}',
      '  .site-gallery.site-gallery--n5 .site-gallery__item:first-child{grid-column:1/-1;aspect-ratio:16/10}',
      '}',
      '',
      '/* Countdown */',
      '.site-count-section{background:linear-gradient(135deg,var(--site-p),color-mix(in srgb,var(--site-p) 58%,var(--site-b2)));color:#fff}',
      '.site-count-section .site-title h2{color:#fff}',
      '.site-count-section .site-title p{color:rgba(255,255,255,.86)}',
      '.site-count .invitation__countdown{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;max-width:820px;margin:0 auto}',
      '.site-count .cd-unit{display:grid;gap:6px;justify-items:center;padding:26px 14px;border:1px solid rgba(255,255,255,.22);border-radius:18px;background:rgba(255,255,255,.08);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
      '.site-count .cd-value{font-family:InvDigits, var(--site-fd);font-size:clamp(2rem,5vw,3.4rem);font-weight:700;line-height:1;transition:transform .3s ease}',
      /* Counting up after the event: pink digits; the default design's
         translucent boxes turn white so pink stays readable on its band. */
      '.site-count .invitation__countdown.is-since .cd-unit{background:#fff}',
      '.site-count .invitation__countdown.is-since .cd-value{color:#E0407B!important}',
      '.site-count .invitation__countdown.is-since .cd-label{color:#5A3D4A}',
      '.site-count .cd-value.is-ticking{transform:scale(1.08)}',
      '.site-count .cd-label{text-transform:uppercase;letter-spacing:.16em;font-size:.66rem;opacity:.9}',
      '',
      '/* Venue */',
      '.site-venue{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:stretch}',
      '.site-venue__card{background:rgba(255,255,255,.75);border:1px solid color-mix(in srgb,var(--site-ink) 10%,transparent);border-radius:24px;padding:42px;display:flex;flex-direction:column;gap:14px;justify-content:center}',
      '.site-venue__card h3{font-family:InvDigits, var(--site-fd);font-size:2rem}',
      '.site-venue__card p{margin:0;color:color-mix(in srgb,var(--site-ink) 78%,transparent);line-height:1.8}',
      '.site-venue__when{margin-top:6px}',
      '.site-venue__media{min-height:360px;border-radius:24px;background-size:cover;background-position:center;position:relative;display:grid;place-items:center;overflow:hidden;background:linear-gradient(160deg,var(--site-p),var(--site-b2))}',
      '.site-venue__media[style*="background-image"]{background-size:cover;background-position:center;background-repeat:no-repeat}',
      '.site-venue__media::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,10,25,.2),rgba(20,10,25,.55))}',
      '.site-venue__media-link{position:relative;z-index:1;display:inline-flex;align-items:center;gap:8px;padding:13px 22px;border-radius:999px;background:#fff;color:var(--site-p);font-weight:700}',
      '.site-venue__media-link svg{width:17px;height:17px}',
      '',
      '/* Actions */',
      '.site-actions{text-align:center}',
      '.site-actions .site-title{margin-bottom:36px}',
      '.site-actions__row{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}',
      '',
      '/* Footer */',
      '.site-footer{background:color-mix(in srgb,var(--site-ink) 90%,#000);color:rgba(255,255,255,.86);text-align:center;padding:56px 24px}',
      '.site-footer__names{font-family:InvDigits, var(--site-fd);font-size:2rem;color:#fff;margin-bottom:8px}',
      '.site-footer p{margin:0;font-size:.86rem;color:rgba(255,255,255,.62)}',
      '.site-footer a{color:rgba(255,255,255,.9);text-decoration:none;border-bottom:1px solid currentColor;padding-bottom:1px}',   /* a border, not an underline: the footer text-shadow glow doubled the underline (2026-12-23) */
      /* "Make your own invite free" pill: takes each theme's footer link colour. */
      '.site-footer .site-footer__make{margin-top:16px}',
      '.site-footer a.site-make{display:inline-block;padding:9px 20px;border:1px solid currentColor;border-radius:999px;font-size:.86rem;font-weight:600;letter-spacing:.02em;line-height:1.2;transition:background-color .2s ease}',
      '.site-footer a.site-make:hover,.site-footer a.site-make:focus-visible{background:color-mix(in srgb,currentColor 14%,transparent)}',
      '',
      '/* Music */',
      '.site-music-btn{position:fixed;right:20px;bottom:20px;z-index:900;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(22,18,28,.86);color:#fff;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:0 0 0 1px rgba(0,0,0,.35),0 12px 30px rgba(0,0,0,.35);transition:transform .2s ease}',
      '.site-music-btn:hover{transform:scale(1.08)}',
      '.site-music-btn svg{width:22px;height:22px}',
      '.site-music-btn.is-playing svg{animation:site-spin 3s linear infinite}',
      DL_BTN_CSS,
      '@keyframes site-spin{to{transform:rotate(360deg)}}',
      '',
      '/* Lightbox */',
      '.site-lightbox{position:fixed;inset:0;z-index:1500;display:none;align-items:center;justify-content:center;background:rgba(10,6,12,.92);padding:24px}',
      '.site-lightbox.is-open{display:flex}',
      '.site-lightbox__img{max-width:min(92vw,1080px);max-height:82vh;border-radius:14px;box-shadow:0 30px 80px rgba(0,0,0,.5)}',
      '.site-lightbox__btn{position:absolute;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;font-size:1.6rem;line-height:1}',
      '.site-lightbox__close{top:20px;right:20px}',
      '.site-lightbox__prev{left:16px;top:50%;transform:translateY(-50%)}',
      '.site-lightbox__next{right:16px;top:50%;transform:translateY(-50%)}',
      '.site-lightbox__count{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);color:rgba(255,255,255,.75);font-size:.85rem}',
      '',
      '/* Toasts (rendered by IH.toast) */',
      '.toast-region{position:fixed;z-index:2000;left:50%;bottom:24px;transform:translateX(-50%);display:grid;gap:10px;width:min(92vw,420px);pointer-events:none}',
      '.toast{pointer-events:auto;display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:14px;background:#1c1220;color:#fff;font-size:.9rem;box-shadow:0 14px 34px rgba(0,0,0,.3);border-left:4px solid var(--site-s);transition:opacity .2s ease,transform .2s ease}',
      '.toast--error{border-left-color:#e05252}',
      '.toast__icon{flex:none;margin-top:2px}',
      '.toast__icon svg{width:16px;height:16px}',
      '.toast__title{font-weight:700;margin-bottom:2px}',
      '.toast__msg{opacity:.9;line-height:1.5}',
      '.toast__close{margin-left:auto;background:none;border:0;color:inherit;opacity:.7;padding:2px;flex:none}',
      '.toast__close svg{width:15px;height:15px}',
      '.toast.is-leaving{opacity:0;transform:translateY(6px)}',
      '',
      '@media(min-width:900px){',
      '  .site-gallery__item--wide{grid-column:span 2;grid-row:span 2}',
      '}',
      '@media(max-width:920px){',
      '  .site-nav__menu{position:absolute;top:100%;left:0;right:0;display:none;flex-direction:column;align-items:stretch;gap:2px;padding:10px;background:var(--site-b1);border-bottom:1px solid color-mix(in srgb,var(--site-ink) 10%,transparent);box-shadow:0 18px 34px rgba(0,0,0,.08)}',
      '  .site-nav__menu.is-open{display:flex}',
      '  .site-nav__link{padding:14px 16px;border-radius:12px}',
      '  .site-nav__burger{display:inline-flex}',
      '  .site-gallery{grid-template-columns:repeat(2,1fr);gap:12px}',
      '  .site-count .invitation__countdown{grid-template-columns:repeat(2,1fr);gap:12px}',
      '  .site-venue{grid-template-columns:1fr;gap:24px}',
      '  .site-venue__media{min-height:260px}',
      '}',
      '@media(max-width:560px){',
      '  .site-container{width:min(100% - 32px,1200px)}',
      '  .site-section{padding:64px 0}',
      '  .site-hero__inner{padding:72px 20px}',
      '  .site-gallery{grid-template-columns:repeat(2,1fr)}',
      '  .site-venue__card{padding:28px 22px}',
      '}',
      '@media(prefers-reduced-motion:reduce){',
      '  html{scroll-behavior:auto}',
      '  *,*::before,*::after{transition:none!important;animation:none!important}',
      '}',
      '',
      '/* ==================================================================',
      '   TELUGU PELLI BESPOKE HOST PAGE STYLING',
      '   Authentic traditional South Indian wedding theme matching the card:',
      '   Warm antique ivory parchment, deep royal maroon, temple gold,',
      '   Cinzel & Cormorant Garamond typography, 14-layer decorative motifs,',
      '   Auspicious Celebrations grid, Family Blessings & Ceremonial Landscape.',
      '   ================================================================== */',
      'body.site-host--regional{',
      '  --site-p:#7A1C28;',
      '  --site-s:#B8860B;',
      '  --site-b1:#FAF5EC;',
      '  --site-b2:#F5EADB;',
      '  --site-ink:#3D2E1E;',
      '  --site-fd:InvLower, \'Cinzel\',\'Playfair Display\',\'Noto Serif Telugu\',Georgia,serif;',
      '  --site-fb:\'Cormorant Garamond\',\'Noto Serif Telugu\',\'DM Sans\',serif;',
      '  background:var(--site-b1);',
      '  color:var(--site-ink);',
      '  font-family:InvDigits, var(--site-fb);',
      '}',
      '.site-host--regional .site-container{width:min(100% - 48px,1180px);margin-inline:auto}',
      '',
      '/* Telugu Pelli Nav */',
      '.site-host--regional .site-nav{background:rgba(250,245,236,.94);border-bottom:1.5px solid rgba(184,134,11,.35);box-shadow:0 4px 18px rgba(184,134,11,.08)}',
      '.site-host--regional .site-nav__brand{font-family:InvDigits, var(--site-fd);font-weight:700;color:#7A1C28;letter-spacing:.06em}',
      '.site-host--regional .site-nav__link{color:#3D2E1E;font-weight:700;letter-spacing:.04em}',
      '.site-host--regional .site-nav__link:hover{background:rgba(184,134,11,.14);color:#7A1C28}',
      '.site-host--regional .site-nav__burger{border-color:#B8860B;color:#7A1C28}',
      '',
      '/* Telugu Pelli Hero */',
      '.site-host--regional .site-hero{position:relative;min-height:100svh;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--site-ink);background:radial-gradient(ellipse at 50% 25%,#FFFFFF 0%,#FAF5EC 55%,#F5EADB 100%);border-bottom:2px solid #B8860B;overflow:hidden}',
      '.site-host--regional .site-hero__shade{display:none!important}',
      '.site-host--regional .site-hero__inner{position:relative;z-index:10;max-width:960px;width:100%;padding:clamp(70px,10vw,120px) 24px clamp(50px,7vw,90px);display:grid;justify-items:center}',
      '',
      '/* Telugu Pelli Hero Decorative Layers */',
      '.site-host--regional .site-hero__backdrop{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1}',
      '.site-host--regional .site-hero-layer{position:absolute;pointer-events:none;user-select:none;-webkit-user-drag:none}',
      '',
      '/* Telugu Pelli Hero Apex Emblem */',
      '.site-host--regional .site-hero__apex{margin-bottom:clamp(10px,1.8vw,16px);display:inline-flex;justify-content:center;align-items:center;z-index:11}',
      '.site-host--regional .site-hero__apex-img{width:clamp(54px,7.5vw,80px);height:auto;filter:drop-shadow(0 4px 12px rgba(184,134,11,.35))}',
      '',
      '/* Telugu Pelli Hero Typography */',
      '.site-host--regional .site-hero__additional-title{font-family:InvDigits, var(--site-fd);letter-spacing:.18em;font-size:clamp(.95rem,2vw,1.3rem);font-weight:700;color:#7A1C28;text-transform:uppercase;margin-top:4px;margin-bottom:6px}',
      '.site-host--regional .site-hero__additional-subtitle{font-family:InvDigits, var(--site-fb);font-style:italic;letter-spacing:.04em;font-size:clamp(1.05rem,2.1vw,1.4rem);font-weight:600;color:#3D2E1E;opacity:.95;margin-bottom:14px;line-height:1.4}',
      '.site-host--regional .site-hero__person-name{font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(2.3rem,6.5vw,4.6rem);line-height:1.06;color:#7A1C28;letter-spacing:.02em;text-shadow:0 1px 2px rgba(122,28,40,.06)}',
      '.site-host--regional .site-hero__couple-sep{font-size:clamp(1.8rem,4.5vw,3.4rem);color:#B8860B;line-height:1.1}',
      '.site-host--regional .site-hero__couple-sep .amp{font-family:InvDigits, var(--site-fd);font-size:clamp(1.8rem,4.5vw,3.4rem);color:#B8860B;text-shadow:0 0 14px rgba(212,175,55,.45);font-weight:700}',
      '.site-host--regional .site-hero__person-parents{font-family:InvDigits, var(--site-fb);font-size:clamp(.95rem,1.8vw,1.22rem);color:#3D2E1E;margin-top:6px;font-weight:600}',
      '.site-host--regional .site-hero__person-parents span{color:#B8860B;font-weight:700;font-size:.78em;letter-spacing:.16em;text-transform:uppercase;opacity:1}',
      '.site-host--regional .site-hero__person-parents strong{color:#241A10;font-weight:700;font-size:1.08em}',
      '.site-host--regional .site-hero__sub{font-family:InvDigits, var(--site-fd);font-size:clamp(1.1rem,2.4vw,1.55rem);font-weight:700;color:#7A1C28;letter-spacing:.1em;margin-top:14px}',
      '.site-host--regional .site-hero__when{background:#FFFDF9;border:1.5px solid #B8860B;border-radius:999px;padding:9px 24px;color:#7A1C28;font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(.82rem,1.7vw,1rem);letter-spacing:.12em;text-transform:uppercase;box-shadow:inset 0 0 0 1.5px rgba(212,175,55,.35),0 4px 14px rgba(184,134,11,.14);margin-top:20px;display:inline-block}',
      '.site-host--regional .site-btn--ghost{background:#FFFDF9;border:1.5px solid #B8860B;color:#7A1C28;font-weight:700;box-shadow:0 4px 14px rgba(184,134,11,.12)}',
      '.site-host--regional .site-btn--ghost:hover{background:#7A1C28;color:#FFF3DE;border-color:#B8860B}',
      '.site-host--regional .site-btn--soft{background:#7A1C28;color:#FFF3DE;border:1.5px solid #B8860B;font-weight:700;box-shadow:0 4px 14px rgba(122,28,40,.25)}',
      '.site-host--regional .site-btn--soft:hover{background:#5E141D;color:#FFF3DE}',
      '',
      '/* Sections Styling */',
      '.site-host--regional .site-section{padding:84px 0}',
      '.site-host--regional .site-section--alt{background:color-mix(in srgb,var(--site-b2) 32%,var(--site-b1))}',
      '.site-host--regional .site-title__eyebrow{color:#B8860B;font-weight:700;letter-spacing:.22em;font-size:.78rem}',
      '.site-host--regional .site-title h2{font-family:InvDigits, var(--site-fd);color:#7A1C28;font-size:clamp(2rem,4.5vw,3rem)}',
      '.site-host--regional .site-title p{font-family:InvDigits, var(--site-fb);font-size:1.15rem;color:#3D2E1E;opacity:.9}',
      '',
      '/* Story */',
      '.site-host--regional .site-story{background:#FFFDF9;border:1.5px solid #B8860B;border-radius:24px;padding:clamp(28px,5vw,48px);box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.32),0 8px 24px rgba(184,134,11,.1);max-width:860px;margin:0 auto}',
      '.site-host--regional .site-story p{font-family:InvDigits, var(--site-fb);font-size:clamp(1.2rem,2.4vw,1.55rem);line-height:1.85;color:#3D2E1E;font-weight:600}',
      '',
      '/* Celebrations Grid */',
      '/* A centred wrapping row (not a grid) so 1, 2, 3 or 4 functions - and a lone card on the last row - always sit in the middle. --cel-cols = cards per row. */',
      '.site-celebrations-grid{--cel-cols:4;--cel-gap:20px;display:flex;flex-wrap:wrap;justify-content:center;gap:var(--cel-gap);max-width:1040px;margin:0 auto}',
      '.site-celebrations-grid>.site-celebration-card{flex:0 0 calc((100% - (var(--cel-cols) - 1) * var(--cel-gap)) / var(--cel-cols));min-width:0;box-sizing:border-box}',
      '@media(max-width:900px){.site-celebrations-grid{--cel-cols:3}}',
      '.site-celebration-card{background:#FFFDF9;border:1.5px solid #B8860B;border-radius:20px;padding:28px 18px;text-align:center;box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.3),0 6px 20px rgba(184,134,11,.1);display:flex;flex-direction:column;align-items:center;transition:transform .25s ease,box-shadow .25s ease}',
      '.site-celebration-card:hover{transform:translateY(-4px);box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.45),0 12px 28px rgba(184,134,11,.18)}',
      '.site-celebration-card__img{width:68px;height:68px;object-fit:contain;margin-bottom:12px}',
      '.site-celebration-card__title{font-family:InvDigits, var(--site-fd);font-size:1.2rem;font-weight:700;color:var(--site-p);letter-spacing:.1em;margin-bottom:4px}',
      '.site-celebration-card__weekday{font-family:InvDigits, var(--site-fb);font-size:1.02rem;color:var(--site-ink);font-weight:600}',
      '.site-celebration-card__date{font-family:InvDigits, var(--site-fb);font-size:.96rem;color:var(--site-p);font-weight:700;margin-top:2px}',
      '.site-celebration-card__time{font-family:InvDigits, var(--site-fb);font-size:.96rem;color:var(--site-s);font-weight:700;margin-top:2px}',
      '',
      '/* Event Details */',
      '.site-host--regional .site-detail{background:#FFFDF9;border:1.5px solid #B8860B;box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.3),0 6px 20px rgba(184,134,11,.08);border-radius:20px}',
      '.site-host--regional .site-detail svg{color:#B8860B}',
      '.site-host--regional .site-detail small{color:#7A1C28;font-weight:700;letter-spacing:.18em}',
      '.site-host--regional .site-detail strong{color:#241A10;font-family:InvDigits, var(--site-fb);font-size:1.22rem;font-weight:700}',
      '',
      '/* Countdown */',
      '.site-host--regional .site-count-section{background:var(--site-b1);border-top:1.5px solid rgba(184,134,11,.35);border-bottom:1.5px solid rgba(184,134,11,.35);color:var(--site-ink)}',
      '.site-host--regional .site-count-section .site-title h2{color:#7A1C28}',
      '.site-host--regional .site-count-section .site-title p{color:var(--site-ink);opacity:.85}',
      '.site-host--regional .site-count .cd-unit{background:#FFFDF9;border:1.5px solid #B8860B;box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.3),0 8px 22px rgba(184,134,11,.12);border-radius:18px}',
      '.site-host--regional .site-count .cd-value{color:#7A1C28}',
      '.site-host--regional .site-count .cd-label{color:#B8860B;font-weight:700;letter-spacing:.16em}',
      '',
      '/* Venue */',
      '.site-host--regional .site-venue__card{background:#FFFDF9;border:1.5px solid #B8860B;box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.3),0 8px 24px rgba(184,134,11,.1)}',
      '.site-host--regional .site-venue__card h3{color:#7A1C28;font-family:InvDigits, var(--site-fd)}',
      '.site-host--regional .site-venue__media-link{background:#7A1C28;color:#FFF3DE;border:1.5px solid #B8860B;box-shadow:0 4px 14px rgba(122,28,40,.25)}',
      '.site-host--regional .site-venue__media{border:2px solid #B8860B;box-shadow:0 8px 24px rgba(184,134,11,.12)}',
      '',
      '/* Family Blessings */',
      '.site-blessings-card{background:#FFFDF9;border:1.5px solid #B8860B;border-radius:24px;padding:clamp(32px,5vw,52px) clamp(20px,4vw,40px);max-width:820px;margin:0 auto;text-align:center;box-shadow:inset 0 0 0 2px #FAF5EC,inset 0 0 0 3.5px rgba(212,175,55,.3),0 8px 26px rgba(184,134,11,.12)}',
      '.site-blessings-grid{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:clamp(16px,3vw,36px);margin-bottom:20px}',
      '.site-blessings-card .site-blessings-grid.site-blessings-grid--one{grid-template-columns:1fr;justify-items:center;text-align:center}',   /* one "Hosted by" column sits in the centre (user 2026-12-20) */
      '.site-blessings-side strong{display:block;font-family:InvDigits, var(--site-fd);font-size:1.22rem;color:var(--site-p);margin-bottom:6px;letter-spacing:.05em}',
      '.site-blessings-side p{margin:0;font-family:InvDigits, var(--site-fb);font-size:1.15rem;color:var(--site-ink);font-weight:600}',
      '.site-blessings-divider{width:1px;height:56px;background:linear-gradient(to bottom,transparent,#B8860B,transparent)}',
      '.site-blessings-ornament{color:#B8860B;display:flex;justify-content:center;margin-bottom:10px}',
      '.site-blessings-subheading{font-family:InvDigits, var(--site-fd);font-size:1.15rem;font-weight:700;color:var(--site-p);letter-spacing:.08em;margin:0 0 4px}',
      '.site-blessings-msg{font-family:InvDigits, var(--site-fb);font-size:1.02rem;color:var(--site-ink);opacity:.88;margin:0}',
      '',
      '/* Grand Ceremonial Landscape */',
      '',
      '/* Footer */',
      '.site-host--regional .site-footer{background:#23120E;border-top:2px solid #B8860B;color:#FAF5EC;padding:56px 24px}',
      '.site-host--regional .site-footer__names{font-family:InvDigits, var(--site-fd);color:#D4AF37;font-size:clamp(2rem,4vw,2.8rem);letter-spacing:.04em;margin-bottom:10px}',
      '.site-host--regional .site-footer p{color:rgba(250,245,236,.72);font-size:.95rem}',
      '.site-host--regional .site-footer a{color:#D4AF37}',
      '',
      /* BEGIN Telugu Pelli host page (lake palace) */
      '/* Telugu Pelli host page: same layers as the card (pillars, mamidi thoranam, marigold/jasmine, bells, gold Ganesha, temple lake). */',
      '.site-host--regional .site-hero{background:radial-gradient(ellipse at 50% 30%,#FFFDF8 0%,#F8F0E2 60%,#EFE3CD 100%)!important;overflow:hidden}',
      '.site-host--regional .site-hero__inner{padding:clamp(118px,13vw,190px) clamp(58px,10vw,150px) clamp(56px,7vw,96px)}',
      '.site-host--regional .tp-host-pillar{top:clamp(84px,10vw,150px);bottom:0;width:clamp(46px,6.6vw,104px);z-index:1;background-repeat:no-repeat,no-repeat,repeat-y;background-position:center top,center bottom,center top;background-size:100% auto;filter:drop-shadow(2px 4px 6px rgba(92,62,24,.3))}',
      '.site-host--regional .tp-host-pillar--left{left:clamp(-6px,-.2vw,0px)}',
      '.site-host--regional .tp-host-pillar--right{right:clamp(-6px,-.2vw,0px);transform:scaleX(-1)}',
      '.site-host--regional .tp-host-toran{top:0;left:50%;transform:translateX(-50%);width:min(74%,980px);height:auto;z-index:3}',
      '.site-host--regional .tp-host-canopy{top:0;width:clamp(96px,15vw,240px);height:auto;z-index:5}',
      '.site-host--regional .tp-host-canopy--left{left:-1.5%}',
      '.site-host--regional .tp-host-canopy--right{right:-1.5%;transform:scaleX(-1)}',
      '.site-host--regional .tp-host-jasmine{top:clamp(150px,20vw,330px);width:clamp(26px,3.4vw,54px);height:auto;z-index:4}',
      '.site-host--regional .tp-host-jasmine--left{left:clamp(10px,1.8vw,30px)}',
      '.site-host--regional .tp-host-jasmine--right{right:clamp(10px,1.8vw,30px);transform:scaleX(-1)}',
      '.site-host--regional .tp-host-bells{top:clamp(34px,4.4vw,66px);width:clamp(28px,3.6vw,54px);height:auto;z-index:6}',
      '.site-host--regional .tp-host-bells--left{left:clamp(92px,14.5vw,232px)}',
      '.site-host--regional .tp-host-bells--right{right:clamp(92px,14.5vw,232px)}',
      '.site-host--regional .site-hero__apex-img{width:clamp(64px,7.5vw,104px);height:auto;filter:drop-shadow(0 6px 14px rgba(160,116,46,.35))}',
      '.site-host--regional .tp-host-greeting{font-family:InvDigits, \'Noto Serif Telugu\',serif;font-size:clamp(1.15rem,2.1vw,1.55rem);font-weight:600;color:#7A1C28;letter-spacing:.04em;margin:0 0 10px}',
      '.site-host--regional .tp-host-greeting{display:flex;justify-content:center;align-items:baseline;gap:clamp(16px,4vw,56px);white-space:nowrap}',
      '.site-host--regional .tp-host-greeting span{font-size:clamp(.95rem,1.8vw,1.3rem)}',
      '.site-host--regional .tp-host-greeting span:nth-child(2){font-size:clamp(1.15rem,2.1vw,1.55rem)}',
      '.site-host--regional .site-hero__additional-title{font-size:clamp(.72rem,1.3vw,.95rem);letter-spacing:.24em;color:#8A6A2F;white-space:pre-line}',
      '.site-host--regional .site-hero__additional-subtitle{white-space:pre-line}',
      '.site-host--regional .site-hero__person-name{font-family:InvDigits, \'Great Vibes\',\'Playfair Display\',cursive;font-weight:400;font-size:clamp(3rem,7.4vw,6.2rem);line-height:1.08;letter-spacing:0;text-shadow:none}',
      '.site-host--regional .site-hero__person{display:flex;flex-direction:column;grid-row:1}',
      '.site-host--regional .site-hero__person--left{grid-column:1;align-items:flex-end;text-align:right}',
      '.site-host--regional .site-hero__person--right{grid-column:3;align-items:flex-start;text-align:left}',
      '.site-host--regional .site-hero__couple-sep{grid-column:2;grid-row:1;align-self:start;padding-top:clamp(.6rem,1.6vw,1.4rem)}',
      '.site-host--regional .tp-host-name-te{font-family:InvDigits, \'Noto Serif Telugu\',serif;font-size:clamp(.95rem,1.7vw,1.25rem);font-weight:500;color:#8A6A2F;margin:0 0 4px}',
      '.site-host--regional .site-hero__couple-sep{display:flex;align-items:center;justify-content:center;gap:clamp(4px,1vw,12px)}',
      '.site-host--regional .site-hero__couple-sep .amp{font-family:InvDigits, \'Great Vibes\',cursive;font-weight:400;color:#7A1C28;text-shadow:none;font-size:clamp(2.2rem,4.6vw,3.6rem)}',
      '.site-host--regional .tp-host-sprig{width:clamp(28px,3.6vw,54px);height:auto;transform:rotate(48deg)}',
      '.site-host--regional .tp-host-sprig--left{transform:scaleX(-1) rotate(48deg)}',
      '.site-host--regional .tp-host-tagline{font-family:InvDigits, InvLower, \'Cinzel\',Georgia,serif;font-size:clamp(.62rem,1.15vw,.86rem);letter-spacing:.26em;text-transform:uppercase;color:#8A6A2F;margin:18px 0 14px}',
      '.site-host--regional .tp-host-pk{display:inline-flex;gap:.3em;margin:0 .5em;vertical-align:.05em}',
      '.site-host--regional .tp-host-pk i{display:block;width:.66em;height:.66em;border-radius:50%}',
      '.site-host--regional .tp-host-pk__pasupu{background:radial-gradient(circle at 35% 35%,#F7D25A,#D99A0B)}',
      '.site-host--regional .tp-host-pk__kumkuma{background:radial-gradient(circle at 35% 35%,#E2475E,#A30F2B)}',
      '.site-host--regional .site-blessings-ornament .tp-host-pk{font-size:1.3rem}',
      '.site-host--regional .tp-host-date{position:relative;z-index:0;margin:4px auto 22px;padding:8px 0;font-family:InvDigits, InvLower, \'Cinzel\',Georgia,serif;color:#3D2E1E;text-transform:uppercase}',
      '.site-host--regional .tp-host-date .tp-muggu{position:absolute;left:50%;top:50%;width:clamp(170px,22vw,300px);height:auto;transform:translate(-50%,-50%);opacity:.16;z-index:-1;pointer-events:none}',
      '.site-host--regional .tp-host-date__weekday{display:flex;align-items:center;justify-content:center;gap:clamp(10px,1.6vw,20px);font-size:clamp(.82rem,1.5vw,1.12rem);letter-spacing:.24em;font-weight:600}',
      '.site-host--regional .tp-host-date__rule{width:clamp(40px,8vw,120px);height:1px;background:linear-gradient(90deg,transparent,#B8913F)}',
      '.site-host--regional .tp-host-date__rule:last-child{background:linear-gradient(90deg,#B8913F,transparent)}',
      '.site-host--regional .tp-host-date__row{display:flex;align-items:center;justify-content:center;margin:6px 0}',
      '.site-host--regional .tp-host-date__side{font-size:clamp(1.05rem,2.1vw,1.6rem);letter-spacing:.14em;font-weight:600;padding:0 clamp(14px,2.4vw,30px)}',
      '.site-host--regional .tp-host-date__day{font-size:clamp(2.6rem,5.2vw,4rem);font-weight:600;color:#7A1C28;line-height:1;padding:0 clamp(14px,2.4vw,30px);border-left:1.5px solid #7A1C28;border-right:1.5px solid #7A1C28}',
      '.site-host--regional .tp-host-date__time{font-size:clamp(.8rem,1.4vw,1.05rem);letter-spacing:.18em;font-weight:600}',
      '.site-host--regional .site-title h2::after{content:"";display:block;width:clamp(170px,22vw,290px);height:clamp(12px,1.5vw,18px);margin:12px auto 0;background:var(--tp-divider) center/contain no-repeat}',
      '.site-host--regional .site-celebrations-grid{--cel-cols:4}',
      '.site-host--regional .site-celebration-card__img{width:clamp(64px,7vw,84px);height:clamp(64px,7vw,84px)}',
      '.site-landscape--regional{position:relative;width:100%;height:clamp(230px,32vw,470px);overflow:hidden;background:var(--site-b1);pointer-events:none;user-select:none}',
      '.site-landscape--regional img{position:absolute;pointer-events:none;user-select:none;-webkit-user-drag:none}',
      '.site-landscape--regional .tp-host-land__lake{left:0;bottom:0;width:100%;height:100%;object-fit:cover;object-position:center 68%;z-index:1;-webkit-mask-image:linear-gradient(to top,#000 0%,#000 55%,transparent 100%);mask-image:linear-gradient(to top,#000 0%,#000 55%,transparent 100%)}',
      '.site-landscape--regional .tp-host-land__banana{bottom:3%;width:clamp(88px,13vw,210px);height:auto;z-index:2}',
      '.site-landscape--regional .tp-host-land__banana--left{left:-1.5%}',
      '.site-landscape--regional .tp-host-land__banana--right{right:-1.5%;transform:scaleX(-1)}',
      '.site-landscape--regional .tp-host-land__lotus{bottom:-2px;left:14%;width:72%;height:auto;z-index:3}',
      '.site-landscape--regional .tp-host-land__elephant{bottom:2%;width:clamp(112px,18vw,300px);height:auto;z-index:4}',
      '.site-landscape--regional .tp-host-land__elephant--left{left:1%}',
      '.site-landscape--regional .tp-host-land__elephant--right{right:1%;transform:scaleX(-1)}',
      '@media(max-width:900px){',
      '  .site-host--regional .site-celebrations-grid{--cel-cols:2;max-width:620px}',
      '}',
      '@media(max-width:640px){',
      '  .site-host--regional .site-hero__inner{padding:clamp(104px,30vw,130px) 52px 44px}',
      '  .site-host--regional .tp-host-jasmine{top:clamp(120px,34vw,150px)}',
      '  .site-host--regional .site-hero__couple{display:flex;flex-direction:column;align-items:center;gap:0}',
      '  .site-host--regional .site-hero__person{align-items:center;text-align:center}',
      '  .site-host--regional .site-hero__person-name,.site-host--regional .site-hero__person-parents{text-align:center!important}',
      '  .site-host--regional .site-hero__couple-sep{padding-top:0;margin:2px 0;align-self:center}',
      '  .site-host--regional .site-hero__additional-title{letter-spacing:.14em}',
      '}',
      '/* Tamil Thirumanam host: its own maroon Kanchipuram-silk look with light gold/ivory text (no marble pillars). */',
      'body.site-host--regional-tamil-thirumanam{--site-b1:#6E1224;--site-b2:#4E0B19;--site-ink:#FBEFD9;--site-p:#F3D58A;--site-s:#E4B45C;background:#5C0F1F;color:#FBEFD9}',
      '.site-host--regional-tamil-thirumanam .tp-host-pillar{display:none}',
      '.site-host--regional-tamil-thirumanam .site-hero{background:radial-gradient(ellipse at 50% 30%,rgba(255,214,140,.16) 0%,transparent 55%),repeating-linear-gradient(115deg,rgba(255,255,255,.025) 0 2px,transparent 2px 7px),linear-gradient(180deg,#7A1428 0%,#5C0F1F 100%)!important}',
      '.site-host--regional-tamil-thirumanam .site-hero::before{content:"";position:absolute;inset:10px;border:2px solid #D9B45F;border-radius:18px;box-shadow:inset 0 0 0 4px rgba(58,8,18,.9),inset 0 0 0 5.5px rgba(228,180,92,.75);pointer-events:none;z-index:2}',
      '.site-host--regional-tamil-thirumanam .site-nav{background:rgba(74,10,24,.95);border-bottom-color:rgba(228,180,92,.5)}',
      '.site-host--regional-tamil-thirumanam .site-nav__brand{color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-nav__link{color:#FBEFD9}',
      '.site-host--regional-tamil-thirumanam .site-nav__link:hover{color:#F3D58A;background:rgba(228,180,92,.16)}',
      '.site-host--regional-tamil-thirumanam .site-nav__burger{color:#F3D58A;border-color:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .site-hero__person-name{font-family:InvDigits, InvLower, \'Cinzel\',Georgia,serif;font-weight:700;text-transform:uppercase;letter-spacing:.08em;font-size:clamp(2.1rem,5.6vw,4.4rem);color:#F3D58A;text-shadow:0 2px 0 rgba(58,8,18,.6),0 0 22px rgba(228,180,92,.25)}',
      '.site-host--regional-tamil-thirumanam .site-hero__couple-sep .amp{font-family:InvDigits, InvLower, \'Cinzel\',Georgia,serif;font-weight:700;color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .tp-host-greeting,.site-host--regional-tamil-thirumanam .tp-host-date__day{color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-hero__additional-title,.site-host--regional-tamil-thirumanam .tp-host-tagline,.site-host--regional-tamil-thirumanam .tp-host-name-te,.site-host--regional-tamil-thirumanam .site-hero__person-parents span{color:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .site-hero__additional-subtitle,.site-host--regional-tamil-thirumanam .site-hero__person-parents strong,.site-host--regional-tamil-thirumanam .tp-host-date{color:#FBEFD9}',
      '.site-host--regional-tamil-thirumanam .tp-host-date__day{display:inline-flex;align-items:center;justify-content:center;width:clamp(76px,9vw,116px);height:clamp(76px,9vw,116px);margin:0 clamp(12px,2vw,24px);padding:0;border:1.5px solid #D9B45F;border-radius:50%;box-shadow:0 0 0 4px rgba(58,8,18,.6),0 0 0 5.5px rgba(228,180,92,.6)}',
      '.site-host--regional-tamil-thirumanam .tp-host-date__side{padding:0}',
      '.site-host--regional-tamil-thirumanam .tp-host-date .tp-muggu{opacity:.22}',
      '.site-host--regional-tamil-thirumanam .tp-host-date .tp-muggu g[stroke]{stroke:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .tp-host-date .tp-muggu g[fill]:not([fill="none"]){fill:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .site-section{background:#5C0F1F}',
      '.site-host--regional-tamil-thirumanam .site-section--alt,.site-host--regional-tamil-thirumanam .site-count-section{background:linear-gradient(180deg,#6E1224 0%,#4E0B19 100%)}',
      '.site-host--regional-tamil-thirumanam .site-title__eyebrow{color:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .site-title h2{color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-title p{color:#FBEFD9}',
      '.site-host--regional-tamil-thirumanam .site-story,.site-host--regional-tamil-thirumanam .site-celebration-card,.site-host--regional-tamil-thirumanam .site-detail,.site-host--regional-tamil-thirumanam .site-count .cd-unit,.site-host--regional-tamil-thirumanam .site-venue__card,.site-host--regional-tamil-thirumanam .site-blessings-card{background:linear-gradient(145deg,rgba(74,10,24,.9),rgba(45,6,14,.96));border-color:#D9B45F;box-shadow:inset 0 0 0 2px rgba(58,8,18,.9),inset 0 0 0 3.5px rgba(228,180,92,.45),0 8px 22px rgba(0,0,0,.3)}',
      '.site-host--regional-tamil-thirumanam .site-story p,.site-host--regional-tamil-thirumanam .site-detail strong,.site-host--regional-tamil-thirumanam .site-venue__card p,.site-host--regional-tamil-thirumanam .site-blessings-side p,.site-host--regional-tamil-thirumanam .site-blessings-msg,.site-host--regional-tamil-thirumanam .site-celebration-card__weekday,.site-host--regional-tamil-thirumanam .site-celebration-card__time{color:#FBEFD9}',
      '.site-host--regional-tamil-thirumanam .site-celebration-card__title,.site-host--regional-tamil-thirumanam .site-celebration-card__date,.site-host--regional-tamil-thirumanam .site-detail small,.site-host--regional-tamil-thirumanam .site-venue__card h3,.site-host--regional-tamil-thirumanam .site-blessings-side strong,.site-host--regional-tamil-thirumanam .site-blessings-subheading,.site-host--regional-tamil-thirumanam .site-count .cd-value{color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-count .cd-label,.site-host--regional-tamil-thirumanam .site-detail svg{color:#E4B45C}',
      '.site-host--regional-tamil-thirumanam .site-venue__media{border-radius:50% 50% 18px 18px / 26% 26% 18px 18px;border-color:#D9B45F}',
      '.site-host--regional-tamil-thirumanam .site-btn--soft,.site-host--regional-tamil-thirumanam .site-venue__media-link{background:#E4B45C;color:#4E0B19;border-color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-btn--ghost{background:transparent;color:#F3D58A;border-color:#E4B45C}',
      '.site-landscape--regional{background:var(--site-b1)}',
      '.site-host--regional-tamil-thirumanam .site-count-section .site-title h2{color:#F3D58A}',
      '.site-host--regional-tamil-thirumanam .site-count-section .site-title p{color:#FBEFD9}',
      '/* Tamil: the jasmine strings start under the corner bouquets with their gold rope clipped off; bigger temple bells. */',
      '.site-host--regional-tamil-thirumanam .tp-host-jasmine{top:clamp(110px,11vw,200px);clip-path:inset(4% 0 0 0)}',
      '.site-host--regional-tamil-thirumanam .tp-host-bells{--tw:min(74vw,980px);width:max(34px,calc(var(--tw)*.1));top:calc(var(--tw)*.16);z-index:2}',
      '.site-host--regional-tamil-thirumanam .tp-host-bells--left{left:calc(50% - var(--tw)*.4)}',
      '.site-host--regional-tamil-thirumanam .tp-host-bells--right{right:calc(50% - var(--tw)*.4)}',
      '@media(max-width:640px){.site-host--regional-tamil-thirumanam .tp-host-bells--left{left:calc(50% - var(--tw)*.32)}.site-host--regional-tamil-thirumanam .tp-host-bells--right{right:calc(50% - var(--tw)*.32)}}',
      '@media(max-width:640px){',
      '  .site-host--regional-tamil-thirumanam .tp-host-jasmine{top:clamp(58px,15vw,80px)}',
      '}',
      '/* Wedding-art look (2026-12-10): the card\'s Motion scene, veiled in the page colour, behind Invitation, Blessings, Countdown and the closing section; Celebrations, Details and Venue stay plain. Phones use the tall scene. */',
      '.site-host--regional{--rg-bg:#FAF5EC}',
      '.site-host--regional-tamil-thirumanam{--rg-bg:#5C0F1F}',
      'body.site-rg-art #story.site-section,body.site-rg-art #blessings.site-section,body.site-rg-art #countdown.site-section,body.site-rg-art .site-actions.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--rg-bg) 84%,transparent),color-mix(in srgb,var(--rg-bg) 70%,transparent) 50%,color-mix(in srgb,var(--rg-bg) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--rg-bg)}',
      '@media (max-width:700px){body.site-rg-art{--wa-a:var(--wa-a-p)!important}}',
      '/* Phones: the three Tamil greeting words are long; keep them clear of the jasmine strings and inside the Invitation box. */',
      '@media (max-width:640px){.site-host--regional-tamil-thirumanam .tp-host-greeting,.site-host--regional-tamil-thirumanam .site-invite__blessing{gap:8px;flex-wrap:wrap;row-gap:2px;padding:0 6px}.site-host--regional-tamil-thirumanam .tp-host-greeting span,.site-host--regional-tamil-thirumanam .tp-host-greeting span:nth-child(2),.site-host--regional-tamil-thirumanam .site-invite__blessing span{font-size:.8rem}.site-host--regional-tamil-thirumanam .site-invite__blessing{font-size:.8rem}}',
      '@media (max-width:640px){body.site-host--regional .site-hero__inner{padding-left:44px;padding-right:44px}}',
      '/* Kasavu Gold Border backgrounds (2026-12-12): hero = the card scene, The Invitation = the Motion Save the Date scene, Stay Connected + footer = the garden foot. The regional layers stay as they are. */',
      'body.site-rg-art .site-hero{background:linear-gradient(180deg,color-mix(in srgb,var(--rg-bg) 84%,transparent),color-mix(in srgb,var(--rg-bg) 70%,transparent) 50%,color-mix(in srgb,var(--rg-bg) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--rg-bg)!important}',
      'body.site-rg-art #story.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--rg-bg) 84%,transparent),color-mix(in srgb,var(--rg-bg) 70%,transparent) 50%,color-mix(in srgb,var(--rg-bg) 84%,transparent)),var(--wa-st) center/cover no-repeat,var(--rg-bg)}',
      '@media (max-width:700px){body.site-rg-art{--wa-st:var(--wa-st-p)!important}}',
      'body.site-rg-art .site-actions.site-section{background:linear-gradient(180deg,var(--rg-bg) 0%,color-mix(in srgb,var(--rg-bg) 70%,transparent) 35%,color-mix(in srgb,var(--rg-bg) 40%,transparent)),var(--wa-ft) center bottom/cover no-repeat,var(--rg-bg)}',
      'body.site-rg-art .site-actions .site-title,body.site-rg-art .site-actions p{text-shadow:0 1px 3px var(--rg-bg),0 0 14px var(--rg-bg)}',
      'body.site-rg-art .site-footer{background:linear-gradient(180deg,rgba(35,18,14,.78),rgba(35,18,14,.55)),var(--wa-ft) center bottom/cover no-repeat,#23120E}',
      'body.site-rg-art .site-footer__names,body.site-rg-art .site-footer p{text-shadow:0 1px 3px #23120E,0 0 14px #23120E}',
      '/* Telugu Pelli: one background for Stay Connected + footer, the card\'s bottom picture (ivory sky, temple lake, elephants, lotus) along the foot. */',
      'body.site-rg-art .site-rg-end{position:relative;background:linear-gradient(180deg,var(--rg-bg) 0%,#FFFDF8 40%,#F8F0E2 100%);padding-bottom:clamp(150px,21vw,320px)}',
      'body.site-rg-art .site-rg-end>.site-landscape--regional{position:absolute;left:0;right:0;bottom:0;height:clamp(250px,33vw,490px);background:none;z-index:0}',
      'body.site-rg-art .site-rg-end .site-actions.site-section,body.site-rg-art .site-rg-end .site-footer{position:relative;z-index:1;background:none!important;border-top:0}',
      'body.site-rg-art .site-rg-end .site-actions.site-section{padding-bottom:clamp(16px,2vw,28px)}',
      'body.site-rg-art .site-rg-end .site-footer{padding:clamp(12px,2vw,24px) 24px 0}',
      'body.site-rg-art .site-rg-end .site-footer__names{color:#7A1C28;text-shadow:0 1px 3px #FFFDF8,0 0 14px #FFFDF8,0 0 24px #FFFDF8}',
      'body.site-rg-art .site-rg-end .site-footer p{color:#3D2E1E;text-shadow:0 1px 3px #FFFDF8,0 0 12px #FFFDF8}',
      'body.site-rg-art .site-rg-end .site-footer a{color:#7A1C28}',
      '/* …one picture only: the temple-lake picture fills the whole closing section (no separate sky band). */',
      'body.site-rg-art .site-rg-end{background:#F8F0E2}',
      'body.site-rg-art .site-rg-end>.site-landscape--regional{top:0;height:auto}',
      'body.site-rg-art .site-rg-end .tp-host-land__lake{object-position:center bottom;-webkit-mask-image:none;mask-image:none}',
      '/* Tamil Thirumanam (dark maroon): the same one picture, with light text. */',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end{background:#5C0F1F}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .site-title,body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .site-title p{text-shadow:0 1px 3px #3A0A14,0 0 14px #3A0A14,0 0 24px #3A0A14}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .site-footer__names{color:#F3D58A;text-shadow:0 1px 3px #3A0A14,0 0 14px #3A0A14,0 0 24px #3A0A14}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .site-footer p{color:#FBEFD9;text-shadow:0 1px 3px #3A0A14,0 0 12px #3A0A14}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .site-footer a{color:#F3D58A}',
      'body.site-rg-art .site-rg-end .tp-host-land__lake{z-index:0}',
      'body.site-rg-art .site-rg-end>.site-landscape--regional::after{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(250,245,236,.92) 0%,rgba(250,245,236,.8) 40%,rgba(250,245,236,.3) 68%,rgba(250,245,236,0) 85%)}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end .tp-host-land__lake{z-index:0}',
      'body.site-host--regional-tamil-thirumanam.site-rg-art .site-rg-end>.site-landscape--regional::after{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(92,15,31,.9) 0%,rgba(92,15,31,.78) 45%,rgba(92,15,31,.35) 75%,rgba(92,15,31,0) 100%)}',
      /* END Telugu Pelli host page */
      /* BEGIN wedding design engine host (generated from css/wedding-host.css) */
      'body.site-host--wd{--site-p:var(--wd-title);--site-s:var(--wd-accent);--site-b1:var(--wd-bg1);--site-b2:var(--wd-bg2);--site-ink:var(--wd-ink);--site-fd:var(--wd-display,\'Playfair Display\',Georgia,serif);--site-fb:var(--wd-body,\'DM Sans\',system-ui,sans-serif);background:var(--wd-bg1);color:var(--wd-ink);font-family:InvDigits, var(--site-fb)}',
      'body.site-host--wd .site-nav{background:color-mix(in srgb,var(--wd-bg1) 92%,transparent);border-bottom:1px solid var(--wd-line);box-shadow:none}',
      'body.site-host--wd .site-nav__brand{font-family:InvDigits, var(--wd-caps,var(--site-fd));color:var(--wd-title)}',
      'body.site-host--wd .site-nav__link{color:var(--wd-ink)}',
      'body.site-host--wd .site-nav__link:hover{color:var(--wd-title);background:var(--wd-soft)}',
      'body.site-host--wd .site-nav__burger{color:var(--wd-title);border-color:var(--wd-line)}',
      'body.site-host--wd .site-hero{position:relative;color:var(--wd-ink);background:radial-gradient(900px 600px at 50% 0,color-mix(in srgb,var(--wd-bg1) 80%,#fff 20%) 0%,transparent 100%),linear-gradient(170deg,var(--wd-bg1),var(--wd-bg2))!important;overflow:hidden}',
      'body.site-host--wd .site-wd-frame{position:absolute;inset:0;pointer-events:none;z-index:1;color:var(--wd-accent)}',
      'body.site-host--wd .site-wd-frame::before{content:"";position:absolute;inset:clamp(10px,1.6vw,22px);border:1px solid var(--wd-line);border-radius:18px}',
      'body.site-wd-fr-double .site-wd-frame::before{border-width:1.5px;box-shadow:inset 0 0 0 5px transparent,inset 0 0 0 6px var(--wd-line)}',
      'body.site-wd-fr-band .site-wd-frame::before{inset:0;border:clamp(8px,1vw,14px) solid var(--wd-soft);border-radius:0;box-shadow:inset 0 0 0 10px transparent,inset 0 0 0 11px var(--wd-line)}',
      'body.site-wd-fr-hairline .site-wd-frame::before{border-radius:0}',
      'body.site-wd-fr-arch .site-wd-frame::before{border-radius:46% 46% 18px 18px / 22% 22% 18px 18px;border-width:1.5px}',
      'body.site-wd-fr-beads .site-wd-frame::before{border:0;padding:6px;background:radial-gradient(circle,var(--wd-accent) 1.6px,transparent 2.1px) 0 0/11px 11px;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}',
      'body.site-wd-fr-kolam .site-wd-frame::before{border-style:dashed}',
      'body.site-wd-fr-deco .site-wd-frame::before{border-radius:4px;box-shadow:inset 0 0 0 4px transparent,inset 0 0 0 5px var(--wd-line)}',
      'body.site-host--wd .site-wd-frame .wd-corner{position:absolute;width:clamp(70px,11vw,170px);height:auto;opacity:.85}',
      'body.site-wd-fr-hairline .site-wd-frame .wd-corner{width:clamp(34px,4vw,56px)}',
      'body.site-host--wd .wd-corner--tl{top:clamp(4px,1vw,14px);left:clamp(4px,1vw,14px)}',
      'body.site-host--wd .wd-corner--tr{top:clamp(4px,1vw,14px);right:clamp(4px,1vw,14px);transform:scaleX(-1)}',
      'body.site-host--wd .wd-corner--bl{bottom:clamp(4px,1vw,14px);left:clamp(4px,1vw,14px);transform:scaleY(-1)}',
      'body.site-host--wd .wd-corner--br{bottom:clamp(4px,1vw,14px);right:clamp(4px,1vw,14px);transform:scale(-1,-1)}',
      'body.site-host--wd .site-hero__inner{position:relative;z-index:2;padding:clamp(80px,10vw,130px) clamp(28px,8vw,120px) clamp(56px,7vw,90px)}',
      'body.site-host--wd .site-wd-crest{display:flex;justify-content:center;margin-bottom:10px}',
      'body.site-host--wd .site-wd-crest img{width:clamp(72px,9vw,120px);height:clamp(72px,9vw,120px);object-fit:contain}',
      'body.site-host--wd .site-hero__photo{border:2px solid var(--wd-accent)}',
      'body.site-host--wd .site-hero__additional-title{font-family:InvDigits, var(--wd-caps,var(--site-fb));letter-spacing:.24em;text-transform:uppercase;font-size:clamp(.72rem,1.2vw,.92rem);color:var(--wd-accent);white-space:pre-line}',
      'body.site-host--wd .site-hero__additional-subtitle{font-family:InvDigits, var(--site-fb);color:var(--wd-ink);font-size:clamp(1rem,1.7vw,1.3rem);white-space:pre-line;font-style:normal}',
      'body.site-host--wd .site-hero__person-name{font-family:InvDigits, var(--site-fd);color:var(--wd-title);font-weight:400;font-size:calc(clamp(2.4rem,6vw,5rem) * var(--wd-name-size,1));text-shadow:none}',
      'body.wd-italic .site-hero__person-name{font-style:italic}',
      'body.site-host--wd .site-hero__couple-sep,body.site-host--wd .site-hero__couple-sep .amp{color:var(--wd-accent);font-family:InvDigits, var(--site-fd);text-shadow:none}',
      'body.site-host--wd .site-hero__person-parents{color:var(--wd-ink)}',
      'body.site-host--wd .site-hero__person-parents span{color:var(--wd-accent);opacity:1}',
      'body.site-host--wd .site-hero__person-parents strong{color:var(--wd-ink)}',
      'body.site-wd-l-editorial .site-hero__inner{text-align:left;justify-items:start}',
      'body.site-wd-l-editorial .site-wd-crest{justify-content:flex-start}',
      'body.site-host--wd .wd-date{margin:18px auto 22px;color:var(--wd-ink);font-family:InvDigits, var(--wd-caps,var(--site-fb))}',
      'body.site-host--wd .wd-date small{display:block;font-size:clamp(.62rem,1vw,.8rem);letter-spacing:.2em;color:var(--wd-accent)}',
      'body.site-host--wd .wd-date b{color:var(--wd-title);font-weight:600}',
      'body.site-host--wd .wd-date--pill{display:flex;border:1px solid var(--wd-line);border-radius:999px;padding:12px 10px;background:var(--wd-card);width:min(520px,100%)}',
      'body.site-host--wd .wd-cell{flex:1;text-align:center;padding:0 10px}',
      'body.site-host--wd .wd-cell+.wd-cell{border-left:1px solid var(--wd-line)}',
      'body.site-host--wd .wd-cell b{display:block;font-size:clamp(1.4rem,3vw,2.2rem);line-height:1.15}',
      'body.site-host--wd .wd-cell b.wd-cell__time{font-size:clamp(1.1rem,2vw,1.5rem)}',
      'body.site-host--wd .wd-date--medallion{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:22px}',
      /* Hero date panel (user 2026-12-19, all host pages) */
      '.site-hdate{position:relative;z-index:1;display:inline-flex;flex-direction:column;align-items:center;gap:10px;margin:clamp(14px,2.2vw,24px) auto 0;padding:14px clamp(18px,3vw,36px);background:var(--wd-bg1);border:1px solid color-mix(in srgb,var(--wd-accent) 70%,transparent);border-radius:18px;outline:1px solid color-mix(in srgb,var(--wd-accent) 34%,transparent);outline-offset:-7px;box-shadow:0 10px 30px rgba(0,0,0,.16)}',
      '.site-hdate__rule{display:flex;align-items:center;gap:9px;width:min(240px,56vw);color:var(--wd-accent)}',
      '.site-hdate__rule::before,.site-hdate__rule::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,currentColor)}',
      '.site-hdate__rule::after{background:linear-gradient(270deg,transparent,currentColor)}',
      '.site-hdate__rule i{width:6px;height:6px;transform:rotate(45deg);background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,var(--wd-accent) 18%,transparent)}',
      '.site-hdate__row{display:flex;align-items:center;justify-content:center}',
      '.site-hdate__side{min-width:clamp(78px,11vw,124px);padding:0 clamp(10px,1.6vw,18px);text-align:center;font-family:InvDigits,var(--site-fb);font-size:clamp(.7rem,1.25vw,.88rem);letter-spacing:.22em;text-transform:uppercase;color:var(--wd-ink);font-weight:600}',
      '.site-hdate__mid{display:flex;flex-direction:column;align-items:center;padding:0 clamp(14px,2.6vw,30px);border-left:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent);border-right:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent);line-height:1}',
      '.site-hdate__mid:last-child{border-right:0}',
      '.site-hdate__mid small{font-family:InvDigits,var(--site-fb);font-size:clamp(.62rem,1.05vw,.74rem);letter-spacing:.3em;text-transform:uppercase;color:var(--wd-accent);font-weight:600}',
      '.site-hdate__mid b{font-family:InvDigits,var(--site-fd);font-size:clamp(2.3rem,5vw,3.4rem);font-weight:600;color:var(--wd-title);margin:5px 0 4px;line-height:1}',
      '@media (max-width:480px){.site-hdate{padding:12px 14px;gap:8px}.site-hdate__side{min-width:72px;letter-spacing:.14em;font-size:.68rem}.site-hdate__mid{padding:0 12px}}',
      'body.site-host--wd .wd-medal{width:clamp(84px,9vw,120px);height:clamp(84px,9vw,120px);display:grid;place-items:center;border:1.5px solid var(--wd-accent);border-radius:50%;box-shadow:0 0 0 5px var(--wd-soft)}',
      'body.site-host--wd .wd-medal b{font-size:clamp(2rem,4vw,3rem)}',
      'body.site-host--wd .wd-date__meta{flex-basis:100%;margin:6px 0 0;letter-spacing:.2em;font-size:clamp(.72rem,1.1vw,.9rem);color:var(--wd-ink)}',
      'body.site-host--wd .wd-date__big{display:block;font-family:InvDigits, var(--site-fd);font-size:clamp(3.4rem,8vw,6rem);line-height:1}',
      'body.site-host--wd .wd-date__month{margin:4px 0;letter-spacing:.28em;color:var(--wd-title)}',
      'body.site-host--wd .wd-date--ribbon{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:14px;padding:12px 28px;background:var(--wd-soft);border-top:1px solid var(--wd-line);border-bottom:1px solid var(--wd-line);letter-spacing:.18em;text-transform:uppercase;font-size:clamp(.72rem,1.2vw,.95rem)}',
      'body.site-host--wd .wd-date--ribbon i{width:5px;height:5px;background:var(--wd-accent);transform:rotate(45deg)}',
      'body.site-host--wd .wd-date__row{display:flex;align-items:center;justify-content:center}',
      'body.site-host--wd .wd-date__row span{font-size:clamp(1rem,2vw,1.5rem);letter-spacing:.16em;padding:0 clamp(14px,2.4vw,30px)}',
      'body.site-host--wd .wd-date__row b{font-size:clamp(2.4rem,5vw,3.8rem);padding:0 clamp(14px,2.4vw,30px);border-left:1px solid var(--wd-line);border-right:1px solid var(--wd-line)}',
      'body.site-host--wd .site-btn--ghost{background:transparent;color:var(--wd-title);border:1px solid var(--wd-line);box-shadow:none}',
      'body.site-host--wd .site-btn--soft,body.site-host--wd .site-venue__media-link{background:var(--wd-accent);color:var(--wd-bg1);border:1px solid var(--wd-accent);box-shadow:none}',
      'body.site-host--wd .site-section{background:var(--wd-bg1);color:var(--wd-ink)}',
      'body.site-host--wd .site-section--alt,body.site-host--wd .site-count-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 55%,var(--wd-bg2)),var(--wd-bg2));color:var(--wd-ink)}',
      'body.site-host--wd .site-title__eyebrow{color:var(--wd-accent);font-family:InvDigits, var(--wd-caps,var(--site-fb));letter-spacing:.24em}',
      'body.site-host--wd .site-title h2,body.site-host--wd .site-count-section .site-title h2{color:var(--wd-title);font-family:InvDigits, var(--site-fd);font-weight:400}',
      'body.site-host--wd .site-title p,body.site-host--wd .site-count-section .site-title p{color:var(--wd-ink);opacity:.9}',
      'body.site-host--wd .site-title h2::after{content:"";display:block;width:clamp(120px,14vw,200px);height:1px;margin:14px auto 0;background:linear-gradient(90deg,transparent,var(--wd-accent),transparent)}',
      'body.site-host--wd .site-story,body.site-host--wd .site-celebration-card,body.site-host--wd .site-detail,body.site-host--wd .site-count .cd-unit,body.site-host--wd .site-venue__card,body.site-host--wd .site-blessings-card{background:var(--wd-card);border:1px solid var(--wd-card-line);box-shadow:none;color:var(--wd-ink)}',
      'body.site-host--wd .site-story p,body.site-host--wd .site-detail strong,body.site-host--wd .site-venue__card p,body.site-host--wd .site-blessings-side p,body.site-host--wd .site-blessings-msg,body.site-host--wd .site-celebration-card__weekday,body.site-host--wd .site-celebration-card__time{color:var(--wd-ink)}',
      'body.site-host--wd .site-celebration-card__title,body.site-host--wd .site-celebration-card__date,body.site-host--wd .site-venue__card h3,body.site-host--wd .site-blessings-side strong,body.site-host--wd .site-blessings-subheading,body.site-host--wd .site-count .cd-value{color:var(--wd-title)}',
      'body.site-host--wd .site-detail small,body.site-host--wd .site-count .cd-label,body.site-host--wd .site-detail svg,body.site-host--wd .site-blessings-ornament{color:var(--wd-accent)}',
      'body.site-host--wd .site-blessings-divider{background:var(--wd-line)}',
      'body.site-host--wd .site-venue__media{border:1px solid var(--wd-card-line)}',
      'body.site-wd-l-arch .site-venue__media{border-radius:50% 50% 18px 18px / 26% 26% 18px 18px}',
      'body.site-host--wd .site-footer{background:var(--wd-bg2);border-top:1px solid var(--wd-line);color:var(--wd-ink)}',
      'body.site-host--wd .site-footer__names{font-family:InvDigits, var(--site-fd);color:var(--wd-title)}',
      'body.site-host--wd .site-footer p{color:var(--wd-ink);opacity:.75}',
      'body.site-host--wd .site-footer a{color:var(--wd-accent)}',
      '@media(max-width:640px){',
      '  body.site-host--wd .site-hero__inner{padding:96px 30px 48px}',
      '  body.site-host--wd .site-wd-frame .wd-corner{width:64px}',
      '  body.site-host--wd .wd-cell{padding:0 6px}',
      '}',
      'body.site-host--wd .site-wd-frame .wd-la{position:absolute;height:auto;pointer-events:none;opacity:.95}',
      'body.site-host--wd .site-wd-frame .wd-la--tl,body.site-host--wd .site-wd-frame .wd-la--tr{top:clamp(6px,1vw,16px);width:clamp(120px,22vw,320px)}',
      'body.site-host--wd .site-wd-frame .wd-la--tl{left:clamp(6px,1vw,16px)}',
      'body.site-host--wd .site-wd-frame .wd-la--tr{right:clamp(6px,1vw,16px);transform:scaleX(-1)}',
      'body.site-host--wd .site-wd-frame .wd-la--bl,body.site-host--wd .site-wd-frame .wd-la--br{bottom:clamp(6px,1vw,16px);width:clamp(120px,20vw,300px)}',
      'body.site-host--wd .site-wd-frame .wd-la--bl{left:clamp(6px,1vw,16px)}',
      'body.site-host--wd .site-wd-frame .wd-la--br{right:clamp(6px,1vw,16px);transform:scaleX(-1)}',
      'body.site-host--wd .site-wd-frame .wd-la--l,body.site-host--wd .site-wd-frame .wd-la--r{display:none}',
      '',
      '.site-invite{position:relative;max-width:760px;margin:0 auto;text-align:center;padding:clamp(36px,6vw,64px) clamp(24px,6vw,72px)!important;overflow:hidden}',
      '.site-invite__corners{position:absolute;inset:0;pointer-events:none;color:var(--site-s)}',
      '.site-invite__corners .wd-corner{position:absolute;width:clamp(54px,9vw,96px);height:auto;opacity:.8}',
      '.site-invite__corners .wd-corner--tl{top:8px;left:8px}',
      '.site-invite__corners .wd-corner--tr{top:8px;right:8px;transform:scaleX(-1)}',
      '.site-invite__corners .wd-corner--bl{bottom:8px;left:8px;transform:scaleY(-1)}',
      '.site-invite__corners .wd-corner--br{bottom:8px;right:8px;transform:scale(-1,-1)}',
      '.site-invite__crest{display:block;width:clamp(58px,8vw,92px);height:clamp(58px,8vw,92px);object-fit:contain;margin:0 auto 10px}',
      '.site-invite__blessing{display:flex;justify-content:center;gap:clamp(12px,3vw,32px);margin:0 0 12px;font-family:InvDigits, \'Noto Serif Telugu\',\'Noto Serif Tamil\',serif;font-weight:600;color:var(--site-p);font-size:clamp(.95rem,1.6vw,1.2rem)}',
      '.site-invite__lead{margin:0 0 6px!important;font-family:InvDigits, var(--wd-caps,var(--site-fb))!important;font-size:clamp(.72rem,1.2vw,.9rem)!important;letter-spacing:.24em;text-transform:uppercase;color:var(--site-s)!important;font-weight:600!important;line-height:1.6!important}',
      '.site-invite__names{margin:4px 0 18px!important;font-family:InvDigits, var(--site-fd)!important;color:var(--site-p)!important;font-size:clamp(2rem,5vw,3.4rem)!important;line-height:1.1!important;font-weight:400!important;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:.3em}',
      '.site-invite__names i{font-style:normal;color:var(--site-s);font-size:.7em}',
      '.site-invite__msg{margin:0 auto!important;max-width:560px;font-family:InvDigits, var(--wd-body,var(--site-fb))!important;font-size:clamp(1.08rem,2vw,1.35rem)!important;line-height:1.75!important;color:var(--site-ink)!important;font-style:italic}',
      '.site-invite__rule{display:flex;align-items:center;justify-content:center;gap:12px;margin:22px auto 16px;width:min(320px,70%)}',
      '.site-invite__rule::before,.site-invite__rule::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--site-s))}',
      '.site-invite__rule::after{background:linear-gradient(90deg,var(--site-s),transparent)}',
      '.site-invite__rule i{width:7px;height:7px;background:var(--site-s);transform:rotate(45deg)}',
      '.site-invite__when{margin:0 0 4px!important;font-family:InvDigits, var(--wd-caps,var(--site-fb))!important;letter-spacing:.18em;text-transform:uppercase;font-size:clamp(.74rem,1.3vw,.95rem)!important;color:var(--site-p)!important;font-weight:700!important;line-height:1.6!important}',
      '.site-invite__where{margin:0!important;font-family:InvDigits, var(--wd-body,var(--site-fb))!important;font-size:clamp(.9rem,1.5vw,1.05rem)!important;color:var(--site-ink)!important;opacity:.9;line-height:1.5!important}',
      'body.site-host--regional .site-invite__names{font-family:InvDigits, \'Great Vibes\',cursive!important}',
      'body.site-host--regional-tamil-thirumanam .site-invite__names{font-family:InvDigits, InvLower, \'Cinzel\',Georgia,serif!important;text-transform:uppercase;letter-spacing:.06em;font-size:clamp(1.6rem,4vw,2.6rem)!important}',
      'body.site-host--wd .site-hero__kicker{color:var(--wd-accent);text-shadow:none}',
      'body.site-host--wd .site-invite__photo{display:block;width:clamp(120px,18vw,170px);height:clamp(120px,18vw,170px);object-fit:cover;border-radius:50%;margin:0 auto 16px;border:3px solid var(--wd-card,#fff);box-shadow:0 0 0 1.5px var(--wd-accent),0 8px 22px rgba(0,0,0,.16)}',
      'body.site-host--wd .site-invite__crest{width:clamp(80px,11vw,130px);height:clamp(80px,11vw,130px)}',
      'body.site-host--wd .site-wd-frame .wd-la--garland{top:0;left:50%;width:min(1180px,98%);transform:translateX(-50%)}',
      'body.site-host--wd .site-wd-frame .wd-la--cluster{top:auto;bottom:0;left:50%;width:clamp(260px,38vw,560px);transform:translateX(-50%)}',
      'body.site-host--wd .site-wd-frame .wd-la--vl,body.site-host--wd .site-wd-frame .wd-la--vr{display:block;top:4%;width:clamp(90px,11vw,180px)}',
      'body.site-host--wd .site-wd-frame .wd-la--vl{left:0}',
      'body.site-host--wd .site-wd-frame .wd-la--vr{right:0;transform:scaleX(-1)}',
      'body.site-host--wd .site-wd-frame .wd-la--br.wd-la--flip{transform:rotate(180deg)}',
      'body.site-host--wd .site-wd-frame .wd-la--cl-sm{width:clamp(140px,20vw,300px)}',
      'body.site-host--wd .wd-bday-title{display:flex;flex-direction:column;align-items:center;margin:.2rem auto 1rem;line-height:1}',
      'body.site-host--wd .wd-bday-title .wd-eng-title__script{font-family:InvDigits, var(--wd-display,inherit);color:var(--wd-accent);font-size:clamp(1.8rem,5vw,3rem)}',
      'body.site-host--wd .wd-bday-title .wd-eng-title__caps{margin-top:.5rem;padding:.4rem 1.2rem;font-family:InvDigits, var(--wd-caps,inherit);font-size:clamp(.62rem,1.4vw,.85rem);letter-spacing:.32em;text-transform:uppercase;color:var(--wd-title);border-top:1px solid var(--wd-line);border-bottom:1px solid var(--wd-line)}',
      'body.site-host--wd .wd-bday-age{display:flex;flex-direction:column;align-items:center;justify-content:center;width:110px;height:110px;margin:.7rem auto .2rem;border-radius:50%;border:1.5px solid var(--wd-line);box-shadow:inset 0 0 0 5px var(--wd-soft);background:var(--wd-card)}',
      'body.site-host--wd .wd-bday-age small{font-family:InvDigits, var(--wd-caps,inherit);font-size:.62rem;letter-spacing:.26em;text-transform:uppercase;color:var(--wd-ink)}',
      'body.site-host--wd .wd-bday-age b{font-family:InvDigits, var(--wd-display,inherit);font-size:2.8rem;line-height:1;color:var(--wd-title);font-weight:600}',
      'body.site-host--wd.wd-script .wd-bday-age b{font-family:InvDigits, var(--wd-caps,inherit)}',
      'body.site-host--wd .wd-bday-tagline{font-style:italic;color:var(--wd-ink)}',
      'body.site-host--wd .wd-occ-title .wd-bday-age small{margin-top:.2rem}',
      'body.site-host--wd .site-hero__names .amp{color:var(--wd-accent)}',
      'body.site-host--wd .site-hero__occ-label{margin:14px 0 -6px;font-family:InvDigits, var(--wd-caps,inherit);font-size:clamp(.7rem,1.3vw,.85rem);letter-spacing:.28em;text-transform:uppercase;color:var(--wd-accent)}',
      'body.site-host--wd .site-hero__names .wd-occ-n{display:inline-block;white-space:nowrap}',
      'body.site-host--wd .site-hero__names .wd-occ-amp{display:inline-block;margin:0 .2em;font-size:.6em;color:var(--wd-accent);vertical-align:.12em}',
      'body.site-host--wd .wd-occ-parents{margin:.2rem auto .4rem;text-align:center;color:var(--wd-ink)}',
      'body.site-host--wd .wd-occ-parents>span{display:block;font-style:italic;font-size:clamp(.85rem,1.5vw,1rem);letter-spacing:.06em;color:var(--wd-accent)}',
      'body.site-host--wd .wd-occ-parents b{display:block;font-family:InvDigits, var(--wd-display,inherit);font-weight:600;font-size:clamp(1.3rem,3vw,2rem);color:var(--wd-title);line-height:1.25}',
      'body.site-host--wd .wd-occ-parents .wd-occ-n{display:inline-block;white-space:nowrap}',
      'body.site-host--wd .wd-occ-parents .wd-occ-amp{display:inline-block;margin:0 .2em;color:var(--wd-accent);font-size:.85em}',
      'body.site-host--wd .wd-occ-awaiting{font-style:italic}',
      'body.site-host--wd.wd-fam-baby-shower .wd-occ-title,body.site-host--wd.wd-fam-naming-ceremony .wd-occ-title{margin-top:1.4rem}',
      'body.site-host--wd .site-hero:has(.wd-la--cluster) .site-hero__inner{padding-bottom:calc(clamp(260px,38vw,560px)*.78)}',
      'body.site-host--wd .site-hero:has(.wd-la--garland) .site-hero__inner{padding-top:max(96px,calc(min(1180px,98vw)*.2))}',
      'body.site-host--wd .site-wd-frame .wd-bd{position:absolute;inset:0;background-size:cover;background-position:center;pointer-events:none}',
      'body.site-host--wd .site-wd-frame .wd-la--foot{display:none}',
      'body.site-host--wd .site-wd-frame--art .wd-la--tl,body.site-host--wd .site-wd-frame--art .wd-la--tr,body.site-host--wd .site-wd-frame--art .wd-la--bl,body.site-host--wd .site-wd-frame--art .wd-la--br{display:none}',
      'body.site-host--wd .site-wd-frame--art .wd-art-bq{position:absolute;z-index:1;top:clamp(-40px,-3vw,-10px);width:clamp(104px,21vw,320px);height:auto;filter:drop-shadow(0 4px 8px rgba(0,0,0,.22))}',
      'body.site-host--wd .site-wd-frame--art .wd-art-bq--tl{left:clamp(-50px,-3.5vw,-16px);transform:rotate(-12deg)}',
      'body.site-host--wd .site-wd-frame--art .wd-art-bq--tr{right:clamp(-50px,-3.5vw,-16px);transform:scaleX(-1) rotate(-12deg)}',
      'body.site-host--wd .site-wd-frame--art .wd-art-foot{position:absolute;z-index:1;left:0;right:0;bottom:0;width:100%;height:clamp(140px,24vw,340px);object-fit:cover;object-position:center 70%;-webkit-mask-image:linear-gradient(to top,#000 40%,transparent);mask-image:linear-gradient(to top,#000 40%,transparent)}',
      'body.site-host--wd .site-wd-frame--art::before{inset:0;border:0;border-radius:0;box-shadow:none}',
      'body.site-host--wd .site-wd-frame--art::after{content:"";position:absolute;inset:0;background:var(--wd-accent);opacity:.9;pointer-events:none;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") left 8px top 0/18px auto repeat-y,url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg transform=\'translate%2818 0%29 scale%28-1 1%29\'%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") right 8px top 0/18px auto repeat-y;mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") left 8px top 0/18px auto repeat-y,url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg transform=\'translate%2818 0%29 scale%28-1 1%29\'%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") right 8px top 0/18px auto repeat-y}',
      'body.site-host--wd .site-wd-frame--art .wd-la--l,body.site-host--wd .site-wd-frame--art .wd-la--r{display:none}',
      'body.site-wd-art #story.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--wd-bg1)}',
      'body.site-wd-art #blessings.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--wd-bg1)}',
      'body.site-wd-art #countdown.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--wd-bg1)}',
      'body.site-wd-art .site-actions.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--wd-bg1)}',
      'body.site-wd-hero-scene .site-hero{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-a) center/cover no-repeat,var(--wd-bg1)!important}',
      'body.site-wd-hero-scene #story.site-section{background:linear-gradient(180deg,color-mix(in srgb,var(--wd-bg1) 84%,transparent),color-mix(in srgb,var(--wd-bg1) 70%,transparent) 50%,color-mix(in srgb,var(--wd-bg1) 84%,transparent)),var(--wa-st) center/cover no-repeat,var(--wd-bg1)}',
      '@media (max-width:700px){body.site-wd-hero-scene{--wa-st:var(--wa-st-p)!important}}',
      'body.site-wd-hero-scene .site-footer__names,body.site-wd-hero-scene .site-footer p{opacity:1;text-shadow:0 1px 3px var(--wd-bg1),0 0 14px var(--wd-bg1),0 0 24px var(--wd-bg1)}',
      'body.site-wd-hero-scene .site-hero__inner>.site-wd-crest{position:absolute;left:50%;bottom:calc(clamp(56px,7vw,90px) - 46px);transform:translateX(-50%);margin:0;width:clamp(170px,22vw,250px);opacity:.28;z-index:0;pointer-events:none}',
      'body.site-wd-hero-scene .site-hero__inner>.site-wd-crest img{width:100%;height:auto}',
      'body.site-wd-hero-scene .site-hero__inner>:not(.site-wd-crest){position:relative;z-index:1}',
      'body.site-wd-hero-scene .site-hero__photo{margin-top:0;width:clamp(176px,17vw,224px);height:clamp(176px,17vw,224px);border-width:3px;box-shadow:0 14px 40px rgba(0,0,0,.4)}',
      'body.site-wd-hero-scene .site-hero .site-hero__inner{padding-top:clamp(24px,2.5vw,32px)}',
      'body.site-wd-hero-scene .site-hero .wd-date{background:color-mix(in srgb,var(--wd-bg1) 88%,transparent);border-color:var(--wd-accent);box-shadow:0 6px 18px rgba(0,0,0,.28)}',
      'body.site-wd-hero-scene .site-hero .site-btn--ghost{background:color-mix(in srgb,var(--wd-bg1) 88%,transparent);border-color:var(--wd-accent);box-shadow:0 6px 18px rgba(0,0,0,.28)}',
      'body.site-wd-hero-scene .site-hero .site-btn--soft{box-shadow:0 6px 18px rgba(0,0,0,.28)}',
      'body.site-wd-hero-scene .site-hero__person-parents,body.site-wd-hero-scene .site-hero__couple{text-shadow:0 1px 3px var(--wd-bg1),0 0 12px var(--wd-bg1)}',
      'body.site-wd-hero-scene .site-wd-end{background:linear-gradient(180deg,var(--wd-bg1) 0%,color-mix(in srgb,var(--wd-bg1) 70%,transparent) 30%,color-mix(in srgb,var(--wd-bg1) 35%,transparent) 70%,color-mix(in srgb,var(--wd-bg1) 25%,transparent)),var(--wa-ft) center bottom/cover no-repeat,var(--wd-bg2)}',
      'body.site-wd-hero-scene .site-wd-end .site-actions.site-section,body.site-wd-hero-scene .site-wd-end .site-footer{background:none;border-top:0}',
      'body.site-wd-hero-scene .site-wd-end .site-footer{padding-top:clamp(28px,4vw,48px);padding-bottom:clamp(40px,6vw,64px)}',
      'body.site-wd-hero-scene .site-wd-end .site-title,body.site-wd-hero-scene .site-wd-end .site-title p{text-shadow:0 1px 3px var(--wd-bg1),0 0 14px var(--wd-bg1)}',
      'body.site-host--wd .site-wd-frame--art{overflow:hidden}',
      '@media (max-width:400px){body.site-host--wd .site-hero__person-name{font-size:clamp(26px,10vw,40px);line-height:1.15}}',
      'body.site-host--wd .site-celebration-card__title,body.site-host--wd .site-blessings-subheading{font-family:InvDigits,var(--wd-caps,var(--site-fd));font-style:normal;letter-spacing:.14em;font-size:clamp(.74rem,2.6vw,.9rem);line-height:1.4}',
      'body.site-host--wd .site-detail strong{font-family:InvDigits,var(--wd-body,var(--site-fb,inherit));font-style:normal}',
      '@media (max-width:700px){',
      'body.site-wd-art{--wa-a:var(--wa-a-p)!important}',
      'body.site-host--wd .site-wd-frame--art::after{-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") left 3px top 0/12px auto repeat-y,url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg transform=\'translate%2818 0%29 scale%28-1 1%29\'%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") right 3px top 0/12px auto repeat-y;mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") left 3px top 0/12px auto repeat-y,url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'18\' height=\'28\' viewBox=\'0 0 18 28\'%3E%3Cg transform=\'translate%2818 0%29 scale%28-1 1%29\'%3E%3Crect x=\'0\' y=\'0\' width=\'3.2\' height=\'28\'/%3E%3Crect x=\'5\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Crect x=\'17.2\' y=\'0\' width=\'0.8\' height=\'28\'/%3E%3Cpath d=\'M11.5 6.5 L15.2 14 L11.5 21.5 L7.8 14 Z\' fill=\'none\' stroke=\'%23000\' stroke-width=\'1\'/%3E%3Ccircle cx=\'11.5\' cy=\'14\' r=\'1.3\'/%3E%3Ccircle cx=\'11.5\' cy=\'1\' r=\'0.9\'/%3E%3Ccircle cx=\'11.5\' cy=\'27\' r=\'0.9\'/%3E%3C/g%3E%3C/svg%3E") right 3px top 0/12px auto repeat-y}',
      'body.site-wd-art .site-hero__inner{padding-left:26px;padding-right:26px}',
      '}',
      '',
      /* Royal Wedding host page (user 2026-12-18): same look as its card: wine, rose-gold lotus line art, rose-gold borders, lotus crest. */
      'body.site-host--wd.site-host--palace{--pal-gold:var(--wd-accent)}',
      'body.site-host--wd.site-tpl-royal-wedding{--pal-gold:#E2A88C;--wd-line:rgba(226,168,140,.62)!important;--wd-soft:rgba(226,168,140,.16)!important;--wd-card-line:rgba(226,168,140,.55)!important;--wd-bg1:#4A1430!important;--wd-bg2:#5E1C3A!important}',
      'body.site-host--wd.site-tpl-royal-wedding .site-section--alt{background:linear-gradient(176deg,#5A1A38 0%,#4C1531 48%,#3F1029 100%)}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art .wd-art-bq{display:none}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--tl,body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--tr{display:block;width:clamp(120px,22vw,320px)}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--l,body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--r{display:block;top:30%;width:clamp(30px,3.4vw,54px);opacity:.8}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--l{left:clamp(6px,1vw,16px)}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art .wd-la--r{right:clamp(6px,1vw,16px);transform:scaleX(-1)}',
      'body.site-host--wd.site-tpl-royal-wedding .site-wd-frame .wd-la,body.site-host--wd.site-tpl-royal-wedding .site-wd-crest img,body.site-host--wd.site-tpl-royal-wedding .site-invite__crest{filter:sepia(.55) saturate(1.5) hue-rotate(-14deg) brightness(.96)}',
      'body.site-host--wd.site-host--palace .site-invite__crest{width:clamp(120px,16vw,190px)}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art::after{content:none}',
      'body.site-host--wd.site-host--palace .site-wd-frame--art::before{inset:clamp(10px,1.4vw,20px);border-radius:18px;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--pal-gold) 72%,transparent);-webkit-mask:radial-gradient(ellipse calc(clamp(120px,22vw,320px) * .9) calc(clamp(120px,22vw,320px) * 1.2) at 0 0,transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(120px,22vw,320px) * .9) calc(clamp(120px,22vw,320px) * 1.2) at 100% 0,transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(30px,3.4vw,54px) + 6px) calc(clamp(30px,3.4vw,54px) * 2.7 + 8px) at 0 calc(30% + clamp(30px,3.4vw,54px) * 2.7),transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(30px,3.4vw,54px) + 6px) calc(clamp(30px,3.4vw,54px) * 2.7 + 8px) at 100% calc(30% + clamp(30px,3.4vw,54px) * 2.7),transparent 99%,#000 100%);-webkit-mask-composite:source-in;mask:radial-gradient(ellipse calc(clamp(120px,22vw,320px) * .9) calc(clamp(120px,22vw,320px) * 1.2) at 0 0,transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(120px,22vw,320px) * .9) calc(clamp(120px,22vw,320px) * 1.2) at 100% 0,transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(30px,3.4vw,54px) + 6px) calc(clamp(30px,3.4vw,54px) * 2.7 + 8px) at 0 calc(30% + clamp(30px,3.4vw,54px) * 2.7),transparent 99%,#000 100%),radial-gradient(ellipse calc(clamp(30px,3.4vw,54px) + 6px) calc(clamp(30px,3.4vw,54px) * 2.7 + 8px) at 100% calc(30% + clamp(30px,3.4vw,54px) * 2.7),transparent 99%,#000 100%);mask-composite:intersect}',
      'body.site-host--wd.site-host--palace .site-invite__corners{color:var(--pal-gold)}',
      'body.site-host--palace .site-invite__corners--lotus .site-inv-c{position:absolute;width:clamp(44px,10vw,124px);height:auto;opacity:.9}',
      'body.site-host--palace .site-invite__corners--lotus .site-inv-c--tl{top:6px;left:6px}',
      'body.site-host--palace .site-invite__corners--lotus .site-inv-c--tr{top:6px;right:6px;transform:scaleX(-1)}',
      'body.site-host--palace .site-invite__corners--lotus .site-inv-c--bl{bottom:6px;left:6px}',
      'body.site-host--palace .site-invite__corners--lotus .site-inv-c--br{bottom:6px;right:6px;transform:scaleX(-1)}',
      'body.site-host--wd.site-tpl-royal-wedding .site-invite__corners--lotus .site-inv-c{filter:sepia(.55) saturate(1.5) hue-rotate(-14deg) brightness(.96)}',
      /* Flower corners in the invitation box (cards that had leaf sprigs, user 2026-12-19). */
      '.site-invite__corners--flower .site-inv-c{position:absolute;width:clamp(46px,9vw,112px);height:auto;opacity:.92}',
      '.site-invite__corners--flower .site-inv-c--tl{top:6px;left:6px}',
      '.site-invite__corners--flower .site-inv-c--tr{top:6px;right:6px;transform:scaleX(-1)}',
      '.site-invite__corners--flower .site-inv-c--bl{bottom:6px;left:6px}',
      '.site-invite__corners--flower .site-inv-c--br{bottom:6px;right:6px;transform:scaleX(-1)}',
      /* Royal & Palace host hero (user 2026-12-19): the date box is solid, so the crest in the hero background
         no longer shows through it, with the card's fine inner gold rule. */
      'body.site-host--palace.site-wd-hero-scene .site-hero .site-hdate{background:var(--wd-bg1)}',
      /* Royal & Palace host hero, all 15 (user 2026-12-19): the crest sits in the background of the hero picture,
         large and faint in the arch behind the names, instead of the small watermark over the date and buttons. */
      'body.site-host--palace.site-wd-hero-scene .site-hero__inner>.site-wd-crest{top:50%;bottom:auto;transform:translate(-50%,-56%);width:clamp(240px,34vw,460px);opacity:.14}',
      /* Royal & Palace upgrade (user 2026-12-19): gold damask and fine gold rules on the plain sections (Event Details, Venue) */
      'body.site-host--wd.site-host--palace .site-section--alt{position:relative;isolation:isolate;box-shadow:inset 0 1px 0 color-mix(in srgb,var(--pal-gold) 42%,transparent),inset 0 -1px 0 color-mix(in srgb,var(--pal-gold) 42%,transparent)}',
      'body.site-host--wd.site-host--palace .site-section--alt::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:var(--pal-gold);opacity:.1;-webkit-mask:url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 120 160\'><g fill=\'none\' stroke=\'%23000\' stroke-width=\'.9\'><path d=\'M60 0C88 18 92 58 120 80M60 0C32 18 28 58 0 80M120 80C92 102 88 142 60 160M0 80C28 102 32 142 60 160\'/><path d=\'M60 10C80 26 82 60 104 80C82 100 80 134 60 150C40 134 38 100 16 80C38 60 40 26 60 10z\' stroke-width=\'.5\' stroke-dasharray=\'1.5 2.5\'/></g><g fill=\'%23000\'><path d=\'M60 54C69 67 70 88 60 104C50 88 51 67 60 54z\' fill-opacity=\'.85\'/><path d=\'M58 100C45 96 36 82 38 66C47 73 55 86 58 100z\' fill-opacity=\'.6\'/><path d=\'M62 100C75 96 84 82 82 66C73 73 65 86 62 100z\' fill-opacity=\'.6\'/><path d=\'M56 104C42 108 30 102 25 92C36 92 48 96 56 104z\' fill-opacity=\'.45\'/><path d=\'M64 104C78 108 90 102 95 92C84 92 72 96 64 104z\' fill-opacity=\'.45\'/><circle cx=\'60\' cy=\'47\' r=\'2.6\'/><circle cx=\'60\' cy=\'111\' r=\'1.8\'/><path d=\'M54 116Q60 110 66 116Q60 122 54 116z\' fill-opacity=\'.7\'/><g transform=\'translate%2860 0%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%2860 160%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%280 80%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%28120 80%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><path transform=\'translate%280 0%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%28120 0%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%280 160%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%28120 160%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/></g></svg>") 0 0/150px auto repeat;mask:url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 120 160\'><g fill=\'none\' stroke=\'%23000\' stroke-width=\'.9\'><path d=\'M60 0C88 18 92 58 120 80M60 0C32 18 28 58 0 80M120 80C92 102 88 142 60 160M0 80C28 102 32 142 60 160\'/><path d=\'M60 10C80 26 82 60 104 80C82 100 80 134 60 150C40 134 38 100 16 80C38 60 40 26 60 10z\' stroke-width=\'.5\' stroke-dasharray=\'1.5 2.5\'/></g><g fill=\'%23000\'><path d=\'M60 54C69 67 70 88 60 104C50 88 51 67 60 54z\' fill-opacity=\'.85\'/><path d=\'M58 100C45 96 36 82 38 66C47 73 55 86 58 100z\' fill-opacity=\'.6\'/><path d=\'M62 100C75 96 84 82 82 66C73 73 65 86 62 100z\' fill-opacity=\'.6\'/><path d=\'M56 104C42 108 30 102 25 92C36 92 48 96 56 104z\' fill-opacity=\'.45\'/><path d=\'M64 104C78 108 90 102 95 92C84 92 72 96 64 104z\' fill-opacity=\'.45\'/><circle cx=\'60\' cy=\'47\' r=\'2.6\'/><circle cx=\'60\' cy=\'111\' r=\'1.8\'/><path d=\'M54 116Q60 110 66 116Q60 122 54 116z\' fill-opacity=\'.7\'/><g transform=\'translate%2860 0%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%2860 160%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%280 80%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><g transform=\'translate%28120 80%29\'><circle r=\'2.4\'/><path d=\'M0-8C2.5-4 2.5-3 0-2.6C-2.5-3-2.5-4 0-8zM0 8C2.5 4 2.5 3 0 2.6C-2.5 3-2.5 4 0 8zM-8 0C-4 2.5-3 2.5-2.6 0C-3-2.5-4-2.5-8 0zM8 0C4 2.5 3 2.5 2.6 0C3-2.5 4-2.5 8 0z\' fill-opacity=\'.75\'/></g><path transform=\'translate%280 0%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%28120 0%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%280 160%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/><path transform=\'translate%28120 160%29\' d=\'M0-9L4 0L0 9L-4 0z\' fill-opacity=\'.55\'/></g></svg>") 0 0/150px auto repeat}',
      'body.site-host--wd.site-host--palace.wd-light .site-section--alt::before{opacity:.14}',
      'body:is(.site-tpl-mysore-madhuve,.site-tpl-bengali-alpona,.site-tpl-shankha-pola,.site-tpl-marathi-paithani,.site-tpl-mundavalya-pearls,.site-tpl-rajasthani-jharokha,.site-tpl-kashmiri-chinar,.site-tpl-nepali-bihe,.site-tpl-kanchipuram-silk,.site-tpl-telangana-bathukamma,.site-tpl-coorg-kodava,.site-tpl-banarasi-royale,.site-tpl-sangeet-night,.site-tpl-mehendi-morning,.site-tpl-sangeet-evening,.site-tpl-nikah-ceremony,.site-tpl-buddhist-union,.site-tpl-filipino-sampaguita,.site-tpl-vietnamese-lotus,.site-tpl-bangladeshi-jamdani,.site-tpl-french-fleur-de-lis,.site-tpl-baraat-procession,.site-tpl-groom-and-groom,.site-tpl-my-sisters-wedding,.site-tpl-palace-colonnade,.site-tpl-deco-gatsby,.site-tpl-champagne-palace,.site-tpl-botanical-press,.site-tpl-garden-party,.site-tpl-rosewater-romance,.site-tpl-moonlit-florals,.site-tpl-quiet-minimal,.site-tpl-gen-z-bold,.site-tpl-monogram-seal) .site-hero .wd-date.wd-date--stack{display:flex;width:fit-content;max-width:calc(100% - 32px);box-sizing:border-box;flex-direction:column;align-items:center;gap:2px;min-width:236px;margin-left:auto;margin-right:auto;padding:16px 34px 14px;border:1.5px solid var(--wd-accent);border-radius:16px;outline:1px solid color-mix(in srgb,var(--wd-accent) 45%,transparent);outline-offset:-8px;background:color-mix(in srgb,var(--wd-bg1) 94%,transparent);box-shadow:0 12px 30px rgba(0,0,0,.22)}',
      'body:is(.site-tpl-mysore-madhuve,.site-tpl-bengali-alpona,.site-tpl-shankha-pola,.site-tpl-marathi-paithani,.site-tpl-mundavalya-pearls,.site-tpl-rajasthani-jharokha,.site-tpl-kashmiri-chinar,.site-tpl-nepali-bihe,.site-tpl-kanchipuram-silk,.site-tpl-telangana-bathukamma,.site-tpl-coorg-kodava,.site-tpl-banarasi-royale,.site-tpl-sangeet-night,.site-tpl-mehendi-morning,.site-tpl-sangeet-evening,.site-tpl-nikah-ceremony,.site-tpl-buddhist-union,.site-tpl-filipino-sampaguita,.site-tpl-vietnamese-lotus,.site-tpl-bangladeshi-jamdani,.site-tpl-french-fleur-de-lis,.site-tpl-baraat-procession,.site-tpl-groom-and-groom,.site-tpl-my-sisters-wedding,.site-tpl-palace-colonnade,.site-tpl-deco-gatsby,.site-tpl-champagne-palace,.site-tpl-botanical-press,.site-tpl-garden-party,.site-tpl-rosewater-romance,.site-tpl-moonlit-florals,.site-tpl-quiet-minimal,.site-tpl-gen-z-bold,.site-tpl-monogram-seal) .site-hero .wd-date--stack .wd-date__meta{margin:0;letter-spacing:.24em}',
      'body:is(.site-tpl-mysore-madhuve,.site-tpl-bengali-alpona,.site-tpl-shankha-pola,.site-tpl-marathi-paithani,.site-tpl-mundavalya-pearls,.site-tpl-rajasthani-jharokha,.site-tpl-kashmiri-chinar,.site-tpl-nepali-bihe,.site-tpl-kanchipuram-silk,.site-tpl-telangana-bathukamma,.site-tpl-coorg-kodava,.site-tpl-banarasi-royale,.site-tpl-sangeet-night,.site-tpl-mehendi-morning,.site-tpl-sangeet-evening,.site-tpl-nikah-ceremony,.site-tpl-buddhist-union,.site-tpl-filipino-sampaguita,.site-tpl-vietnamese-lotus,.site-tpl-bangladeshi-jamdani,.site-tpl-french-fleur-de-lis,.site-tpl-baraat-procession,.site-tpl-groom-and-groom,.site-tpl-my-sisters-wedding,.site-tpl-palace-colonnade,.site-tpl-deco-gatsby,.site-tpl-champagne-palace,.site-tpl-botanical-press,.site-tpl-garden-party,.site-tpl-rosewater-romance,.site-tpl-moonlit-florals,.site-tpl-quiet-minimal,.site-tpl-gen-z-bold,.site-tpl-monogram-seal) .site-hero .wd-date--stack .wd-date__big{margin:10px 0 6px;font-size:clamp(3rem,6vw,4.2rem);line-height:1}',
      'body:is(.site-tpl-mysore-madhuve,.site-tpl-bengali-alpona,.site-tpl-shankha-pola,.site-tpl-marathi-paithani,.site-tpl-mundavalya-pearls,.site-tpl-rajasthani-jharokha,.site-tpl-kashmiri-chinar,.site-tpl-nepali-bihe,.site-tpl-kanchipuram-silk,.site-tpl-telangana-bathukamma,.site-tpl-coorg-kodava,.site-tpl-banarasi-royale,.site-tpl-sangeet-night,.site-tpl-mehendi-morning,.site-tpl-sangeet-evening,.site-tpl-nikah-ceremony,.site-tpl-buddhist-union,.site-tpl-filipino-sampaguita,.site-tpl-vietnamese-lotus,.site-tpl-bangladeshi-jamdani,.site-tpl-french-fleur-de-lis,.site-tpl-baraat-procession,.site-tpl-groom-and-groom,.site-tpl-my-sisters-wedding,.site-tpl-palace-colonnade,.site-tpl-deco-gatsby,.site-tpl-champagne-palace,.site-tpl-botanical-press,.site-tpl-garden-party,.site-tpl-rosewater-romance,.site-tpl-moonlit-florals,.site-tpl-quiet-minimal,.site-tpl-gen-z-bold,.site-tpl-monogram-seal) .site-hero .wd-date--stack .wd-date__month{margin:0 0 4px;padding:6px 2px 5px;border-top:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent);border-bottom:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent);letter-spacing:.2em;white-space:nowrap}',
      'body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date.wd-date--line{display:flex;flex-direction:column;align-items:center;gap:4px;width:fit-content;max-width:calc(100% - 32px);box-sizing:border-box;margin-left:auto;margin-right:auto;padding:14px 30px 12px;border:1.5px solid var(--wd-accent);border-radius:16px;outline:1px solid color-mix(in srgb,var(--wd-accent) 45%,transparent);outline-offset:-8px;background:color-mix(in srgb,var(--wd-bg1) 94%,transparent);box-shadow:0 12px 30px rgba(0,0,0,.28)}',
      'body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__meta{margin:0;letter-spacing:.24em}',
      'body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__row{width:auto;gap:0;margin:2px 0;padding:6px 0;border-top:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent);border-bottom:1px solid color-mix(in srgb,var(--wd-accent) 55%,transparent)}',
      'body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__row>span{padding:0 18px;letter-spacing:.2em;white-space:nowrap}',
      'body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__row>b{padding:0 18px;font-size:clamp(2.6rem,5vw,3.6rem);line-height:1}',
      '@media (max-width:480px){body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date.wd-date--line{padding:12px 20px 10px}body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__row>span,body:is(.site-tpl-punjabi-phulkari,.site-tpl-kerala-mangalyam,.site-tpl-bandhani-bloom,.site-tpl-haveli-jaali,.site-tpl-pattachitra-vows,.site-tpl-konkan-coast,.site-tpl-tanjore-grandeur,.site-tpl-chettinad-heritage,.site-tpl-awadhi-nawab,.site-tpl-hindu-vivah,.site-tpl-jain-vivah,.site-tpl-japanese-mizuhiki,.site-tpl-korean-dancheong,.site-tpl-brazilian-tropical,.site-tpl-ethiopian-habesha,.site-tpl-black-tie-romance,.site-tpl-mountain-vows,.site-tpl-story-card,.site-tpl-midnight-gold-wedding,.site-tpl-jasmine-temple-wedding) .site-hero .wd-date--line .wd-date__row>b{padding:0 12px}}',
      '@media (max-width:600px){body.site-tpl-midnight-gold-wedding .site-hero__inner{padding-left:clamp(24px,calc((100% - 216px) / 2),76px);padding-right:clamp(24px,calc((100% - 216px) / 2),76px)}body.site-tpl-midnight-gold-wedding .site-hero .site-hero__additional-title,body.site-tpl-midnight-gold-wedding .site-hero .site-hero__additional-subtitle{letter-spacing:.08em}body.site-tpl-midnight-gold-wedding .site-hero__couple{column-gap:10px}body.site-tpl-midnight-gold-wedding .site-hero__person-name{font-size:clamp(24px,8vw,32px)}body.site-tpl-midnight-gold-wedding .site-hero .wd-date.wd-date--line{max-width:100%}body.site-tpl-midnight-gold-wedding .site-hero__cta{gap:8px;flex-wrap:nowrap}body.site-tpl-midnight-gold-wedding .site-hero__cta .site-btn{padding-left:16px;padding-right:16px}}',
      '@media (max-width:400px){body.site-tpl-midnight-gold-wedding .site-hero .wd-date.wd-date--line{padding:12px 14px 10px}body.site-tpl-midnight-gold-wedding .site-hero .wd-date--line .wd-date__row>span,body.site-tpl-midnight-gold-wedding .site-hero .wd-date--line .wd-date__row>b{padding:0 9px}body.site-tpl-midnight-gold-wedding .site-hero .site-hero__additional-subtitle{font-size:.94em}body.site-tpl-midnight-gold-wedding .site-hero .site-hero__additional-title,body.site-tpl-midnight-gold-wedding .site-hero .site-hero__additional-title *{letter-spacing:.03em}body.site-tpl-midnight-gold-wedding .site-hero__cta .site-btn{padding-left:12px;padding-right:12px;white-space:nowrap}}',
      'body:is(.site-tpl-gujarati-toran,.site-tpl-gamosa-weave,.site-tpl-goan-azulejo,.site-tpl-mithila-vivah,.site-tpl-luxury-editorial,.site-tpl-andhra-kalamkari,.site-tpl-kutch-mirrorwork,.site-tpl-kashmir-garden,.site-tpl-royal-shehnai,.site-tpl-udaipur-romance,.site-tpl-traditional-wedding,.site-tpl-golden-celebration,.site-tpl-haldi-sunshine,.site-tpl-haldi-ceremony,.site-tpl-anand-karaj,.site-tpl-chinese-double-joy,.site-tpl-indonesian-batik,.site-tpl-british-regency,.site-tpl-nigerian-adire,.site-tpl-ghanaian-kente,.site-tpl-caribbean-hibiscus,.site-tpl-bride-and-groom,.site-tpl-the-two-of-us,.site-tpl-our-sons-wedding,.site-tpl-our-daughters-wedding,.site-tpl-cinematic-love-story,.site-tpl-royal-garden-court,.site-tpl-elegant-floral,.site-tpl-pastel-garden,.site-tpl-destination-voyage,.site-tpl-goa-sunset-vows,.site-tpl-desert-romance,.site-tpl-european-escape,.site-tpl-contemporary-arch,.site-tpl-saffron-sunrise-wedding) .site-hero .wd-date.wd-date--medallion{border:1.5px solid var(--wd-accent);border-radius:16px;outline:1px solid color-mix(in srgb,var(--wd-accent) 45%,transparent);outline-offset:-8px;box-sizing:border-box;padding:16px 20px 14px}',
      'body:is(.site-tpl-mundavalya-pearls,.site-tpl-gamosa-weave,.site-tpl-gilded-branch,.site-tpl-black-tie-romance,.site-tpl-beachside-bliss,.site-tpl-editorial-ivory,.site-tpl-gen-z-bold,.site-tpl-digital-wedding,.site-tpl-type-only,.site-tpl-monogram-seal,.site-tpl-modern-monogram) .site-hero .site-hero__couple{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);justify-content:center;width:fit-content;max-width:100%;margin-left:auto;margin-right:auto;justify-self:center}body:is(.site-tpl-mundavalya-pearls,.site-tpl-gamosa-weave,.site-tpl-gilded-branch,.site-tpl-black-tie-romance,.site-tpl-beachside-bliss,.site-tpl-editorial-ivory,.site-tpl-gen-z-bold,.site-tpl-digital-wedding,.site-tpl-type-only,.site-tpl-monogram-seal,.site-tpl-modern-monogram) .site-hero .site-hero__couple .site-hero__person .site-hero__person-name,body:is(.site-tpl-mundavalya-pearls,.site-tpl-gamosa-weave,.site-tpl-gilded-branch,.site-tpl-black-tie-romance,.site-tpl-beachside-bliss,.site-tpl-editorial-ivory,.site-tpl-gen-z-bold,.site-tpl-digital-wedding,.site-tpl-type-only,.site-tpl-monogram-seal,.site-tpl-modern-monogram) .site-hero .site-hero__couple .site-hero__person .site-hero__person-parents,body:is(.site-tpl-mundavalya-pearls,.site-tpl-gamosa-weave,.site-tpl-gilded-branch,.site-tpl-black-tie-romance,.site-tpl-beachside-bliss,.site-tpl-editorial-ivory) .site-hero__couple .site-hero__person-parents *{text-align:center}',
      'body:is(.site-tpl-mundavalya-pearls,.site-tpl-civil-ceremony,.site-tpl-gilded-branch,.site-tpl-black-tie-romance,.site-tpl-beachside-bliss,.site-tpl-minimal-wedding,.site-tpl-modern-love,.site-tpl-editorial-ivory,.site-tpl-gen-z-bold,.site-tpl-digital-wedding,.site-tpl-type-only,.site-tpl-monogram-seal,.site-tpl-modern-monogram,.site-tpl-editorial-grid) .site-hero .site-hero__cta{justify-self:center;justify-content:center;margin-left:auto;margin-right:auto}',
      'body:is(.site-tpl-gilded-branch,.site-tpl-editorial-ivory,.site-tpl-modern-monogram,.site-tpl-watercolor-blush-wedding) .site-hero .wd-date.wd-date--pill{justify-self:center;margin-left:auto;margin-right:auto;box-sizing:border-box;max-width:100%}',
      '@media (max-width:480px){body:is(.site-tpl-digital-wedding,.site-tpl-type-only) .site-hero .wd-date.wd-date--ribbon > i:nth-of-type(2){display:none}body:is(.site-tpl-digital-wedding,.site-tpl-type-only) .site-hero .wd-date.wd-date--ribbon > span:last-child{flex-basis:100%;text-align:center}}',
      'body:is(.wd-fam-engagement,.site-tpl-blush-engagement).site-wd-hero-scene .site-hero .wd-date{border:1.5px solid var(--wd-accent);border-radius:6px;box-shadow:inset 0 0 0 4px color-mix(in srgb,var(--wd-bg1) 88%,transparent),inset 0 0 0 5px color-mix(in srgb,var(--wd-accent) 45%,transparent),0 6px 18px rgba(0,0,0,.28)}',
      'body:is(.wd-fam-engagement,.site-tpl-blush-engagement).site-wd-hero-scene .site-hero .wd-date.wd-date--stack{padding:12px 22px 10px}',
      /* END wedding design engine host */
      '/* Media Queries */',
      '@media(max-width:640px){',
      '  .site-blessings-grid{grid-template-columns:1fr;gap:16px}',
      '  .site-blessings-divider{width:56px;height:1px;margin:0 auto;background:linear-gradient(to right,transparent,#B8860B,transparent)}',
      '  .site-celebrations-grid{--cel-cols:2;--cel-gap:12px}',
      '  .site-celebration-card{padding:20px 12px}',
      '  .site-celebration-card__img{width:52px;height:52px}',
      '  .site-host--regional .site-hero__inner{padding:60px 16px 40px}',
      '}',
      '',
      '/* ==================================================================',
      '   TAMIL THIRUMANAM BESPOKE HOST PAGE STYLING',
      '   ================================================================== */',
      'html.site-host--tamil-thirumanam, body.site-host--tamil-thirumanam{',
      '  --site-p:#FFF3DE;',
      '  --site-s:#E4B45C;',
      '  --site-b1:#5C0F1F;',
      '  --site-b2:#8C1E30;',
      '  --site-ink:#FBE6C4;',
      '  --site-fd:InvLower, \'Cinzel\',\'Noto Serif Tamil\',\'Playfair Display\',Georgia,serif;',
      '  --site-fb:\'Cormorant Garamond\',\'Noto Serif Tamil\',\'DM Sans\',serif;',
      '  background:#7A1428;',
      '  background:linear-gradient(180deg, #7A1428 0%, #5C0F1F 100%);',
      '  background-attachment:fixed;',
      '  color:#FFFFFF;',
      '  font-family:InvDigits, var(--site-fb);',
      '}',
      '.site-host--tamil-thirumanam .site-container{width:min(100% - 48px,1180px);margin-inline:auto}',
      '.site-host--tamil-thirumanam .site-nav{background:rgba(92,15,31,.92);border-bottom:1.5px solid rgba(228,180,92,.35);box-shadow:0 4px 18px rgba(0,0,0,.3)}',
      '.site-host--tamil-thirumanam .site-nav__brand{font-family:InvDigits, var(--site-fd);font-weight:700;color:#FFF3DE;letter-spacing:.06em}',
      '.site-host--tamil-thirumanam .site-nav__link{color:#FFFFFF;font-weight:700;letter-spacing:.04em}',
      '.site-host--tamil-thirumanam .site-nav__link:hover{background:rgba(228,180,92,.2);color:#E4B45C}',
      '.site-host--tamil-thirumanam .site-nav__burger{border-color:#E4B45C;color:#FFF3DE}',
      '.site-host--tamil-thirumanam .site-hero{position:relative;min-height:100svh;display:flex;align-items:center;justify-content:center;text-align:center;color:#FFFFFF;background:linear-gradient(180deg, #7A1428 0%, #5C0F1F 100%);border-bottom:2px solid #E4B45C;overflow:hidden}',
      '.site-host--tamil-thirumanam .site-hero__shade{display:none!important}',
      '.site-host--tamil-thirumanam .site-hero__inner{position:relative;z-index:10;max-width:960px;width:100%;padding:clamp(80px,12vw,130px) 24px clamp(60px,8vw,100px);display:grid;justify-items:center}',
      '.site-host--tamil-thirumanam .site-hero__backdrop{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1}',
      '.site-host--tamil-thirumanam .site-hero-layer{position:absolute;pointer-events:none;user-select:none;-webkit-user-drag:none;object-fit:contain}',
      '.site-host--tamil-thirumanam .site-hero-layer--toran-top{width:92%;height:auto;left:4%;top:0%;z-index:3;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--gopuram-arch{width:62%;height:auto;left:19%;top:1%;z-index:3;opacity:0.94}',
      '.site-host--tamil-thirumanam .site-hero-layer--pillar-left{width:18%;height:auto;left:0%;bottom:0%;z-index:4;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--pillar-right{width:18%;height:auto;right:0%;bottom:0%;z-index:4;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--flower-top-left{width:28%;height:auto;left:0%;top:0%;z-index:5;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--flower-top-right{width:28%;height:auto;right:0%;top:0%;z-index:5;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--garland-left{width:8%;height:auto;left:1%;top:0%;z-index:5;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero-layer--garland-right{width:8%;height:auto;right:1%;top:0%;z-index:5;opacity:0.95}',
      '.site-host--tamil-thirumanam .site-hero__apex{margin-bottom:clamp(10px,1.8vw,16px);display:inline-flex;justify-content:center;align-items:center;z-index:11}',
      '.site-host--tamil-thirumanam .site-hero__apex-img{width:clamp(54px,7.5vw,80px);height:auto;filter:drop-shadow(0 4px 12px rgba(228,180,92,.4))}',
      '.site-host--tamil-thirumanam .site-hero__additional-title{font-family:InvDigits, var(--site-fd);letter-spacing:.18em;font-size:clamp(.95rem,2vw,1.3rem);font-weight:700;color:#E4B45C;text-transform:uppercase;margin-top:4px;margin-bottom:6px}',
      '.site-host--tamil-thirumanam .site-hero__additional-subtitle{font-family:InvDigits, var(--site-fb);font-style:italic;letter-spacing:.04em;font-size:clamp(1.05rem,2.1vw,1.4rem);font-weight:600;color:#FFFFFF;opacity:.95;margin-bottom:14px;line-height:1.4}',
      '.site-host--tamil-thirumanam .site-hero__person-name{font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(2.3rem,6.5vw,4.6rem);line-height:1.06;color:#FFFFFF;letter-spacing:.02em;text-shadow:0 2px 4px rgba(0,0,0,0.85)}',
      '.site-host--tamil-thirumanam .site-hero__couple-sep{font-size:clamp(1.8rem,4.5vw,3.4rem);color:#E4B45C;line-height:1.1}',
      '.site-host--tamil-thirumanam .site-hero__couple-sep .amp{font-family:InvDigits, var(--site-fd);font-size:clamp(1.8rem,4.5vw,3.4rem);color:#E4B45C;text-shadow:0 0 14px rgba(228,180,92,.5);font-weight:700}',
      '.site-host--tamil-thirumanam .site-hero__person-parents{font-family:InvDigits, var(--site-fb);font-size:clamp(.95rem,1.8vw,1.22rem);color:#FFFFFF;margin-top:6px;font-weight:600}',
      '.site-host--tamil-thirumanam .site-hero__person-parents span{color:#E4B45C;font-weight:700;font-size:.78em;letter-spacing:.16em;text-transform:uppercase;opacity:1}',
      '.site-host--tamil-thirumanam .site-hero__person-parents strong{color:#FFFFFF;font-weight:700;font-size:1.08em}',
      '.site-host--tamil-thirumanam .site-hero__sub{font-family:InvDigits, var(--site-fd);font-size:clamp(1.1rem,2.4vw,1.55rem);font-weight:700;color:#FFF3DE;letter-spacing:.1em;margin-top:14px}',
      '.site-host--tamil-thirumanam .site-hero__when{background:linear-gradient(145deg, rgba(74,10,24,0.88), rgba(45,6,14,0.96));border:1.5px solid rgba(255,255,255,0.45);border-radius:999px;padding:9px 24px;color:#FFFFFF;font-family:InvDigits, var(--site-fd);font-weight:700;font-size:clamp(.82rem,1.7vw,1rem);letter-spacing:.12em;text-transform:uppercase;box-shadow:0 4px 14px rgba(0,0,0,0.4);margin-top:20px;display:inline-block}',
      '.site-host--tamil-thirumanam .site-btn--ghost{background:linear-gradient(135deg, rgba(255,255,255,0.25), rgba(255,255,255,0.12));border:1.5px solid #FFFFFF;color:#FFFFFF;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,0.4)}',
      '.site-host--tamil-thirumanam .site-btn--ghost:hover{background:#FFFFFF;color:#5C0F1F;border-color:#FFFFFF}',
      '.site-host--tamil-thirumanam .site-btn--soft{background:#E4B45C;color:#5C0F1F;border:1.5px solid #E4B45C;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,0.4)}',
      '.site-host--tamil-thirumanam .site-btn--soft:hover{background:#C49A45;color:#5C0F1F}',
      '.site-host--tamil-thirumanam .site-section{padding:84px 0}',
      '.site-host--tamil-thirumanam .site-section--alt{background:linear-gradient(180deg, #5C0F1F 0%, #7A1428 100%)}',
      '.site-host--tamil-thirumanam .site-title__eyebrow{color:#E4B45C;font-weight:700;letter-spacing:.22em;font-size:.78rem}',
      '.site-host--tamil-thirumanam .site-title h2{font-family:InvDigits, var(--site-fd);color:#FFFFFF;font-size:clamp(2rem,4.5vw,3rem)}',
      '.site-host--tamil-thirumanam .site-title p{font-family:InvDigits, var(--site-fb);font-size:1.15rem;color:#FFFFFF;opacity:.9}',
      '.site-host--tamil-thirumanam .site-story{background:linear-gradient(145deg, rgba(74,10,24,0.88), rgba(45,6,14,0.96));border:1.5px solid rgba(255,255,255,0.45);border-radius:24px;padding:clamp(28px,5vw,48px);box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:860px;margin:0 auto}',
      '.site-host--tamil-thirumanam .site-story p{font-family:InvDigits, var(--site-fb);font-size:clamp(1.2rem,2.4vw,1.55rem);line-height:1.85;color:#FFFFFF;font-weight:600}',
      '.site-host--tamil-thirumanam .site-celebration-card{background:linear-gradient(145deg, rgba(74,10,24,0.88), rgba(45,6,14,0.96));border:1.5px solid rgba(255,255,255,0.45);border-radius:20px;padding:28px 18px;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,0.4);display:flex;flex-direction:column;align-items:center}',
      '.site-host--tamil-thirumanam .site-celebration-card__title{font-family:InvDigits, var(--site-fd);font-size:1.2rem;font-weight:700;color:#FFFFFF;letter-spacing:.1em;margin-bottom:4px}',
      '.site-host--tamil-thirumanam .site-celebration-card__weekday{color:#FFFFFF;font-weight:600}',
      '.site-host--tamil-thirumanam .site-celebration-card__date{color:#E4B45C;font-weight:700}',
      '.site-host--tamil-thirumanam .site-celebration-card__time{color:#FFFFFF;font-weight:700}',
      '.site-host--tamil-thirumanam .site-detail{background:linear-gradient(145deg, rgba(74,10,24,0.88), rgba(45,6,14,0.96));border:1.5px solid rgba(255,255,255,0.45);box-shadow:0 6px 20px rgba(0,0,0,0.4);border-radius:20px}',
      '.site-host--tamil-thirumanam .site-detail svg{color:#E4B45C}',
      '.site-host--tamil-thirumanam .site-detail small{color:#E4B45C;font-weight:700;letter-spacing:.18em}',
      '.site-host--tamil-thirumanam .site-detail strong{color:#FFFFFF;font-family:InvDigits, var(--site-fb);font-size:1.22rem;font-weight:700}',
      '.site-host--tamil-thirumanam .site-count-section{background:linear-gradient(180deg, #5C0F1F 0%, #7A1428 100%);border-top:1.5px solid rgba(228,180,92,.35);border-bottom:1.5px solid rgba(228,180,92,.35);color:#FFFFFF}',
      '.site-host--tamil-thirumanam .site-count-section .site-title h2{color:#FFFFFF}',
      '.site-host--tamil-thirumanam .site-count .cd-unit{background:linear-gradient(145deg, rgba(80,12,26,0.88), rgba(45,6,14,0.96));border:1.2px solid rgba(255,255,255,0.45);box-shadow:0 4px 12px rgba(0,0,0,0.4);border-radius:18px}',
      '.site-host--tamil-thirumanam .site-count .cd-value{color:#FFFFFF}',
      '.site-host--tamil-thirumanam .site-count .cd-label{color:#E4B45C;font-weight:700;letter-spacing:.16em}',
      '.site-host--tamil-thirumanam .site-venue__card{background:linear-gradient(145deg, rgba(74,10,24,0.88), rgba(45,6,14,0.96));border:1.5px solid rgba(255,255,255,0.45);box-shadow:0 8px 24px rgba(0,0,0,0.45)}',
      '.site-host--tamil-thirumanam .site-venue__card h3{color:#FFFFFF;font-family:InvDigits, var(--site-fd)}',
      '.site-host--tamil-thirumanam .site-venue__media-link{background:linear-gradient(135deg, rgba(255,255,255,0.25), rgba(255,255,255,0.12));border:1.5px solid #FFFFFF;color:#FFFFFF;font-weight:700}',
      '.site-host--tamil-thirumanam .site-venue__media{border:1.5px solid rgba(255,255,255,0.4);box-shadow:0 6px 18px rgba(0,0,0,0.5)}',
      '.site-landscape--tamil-thirumanam{position:relative;width:100%;height:clamp(220px,28vw,380px);overflow:hidden;background:linear-gradient(to bottom,#5C0F1F 0%,#3A0812 100%);pointer-events:none;user-select:none}',
      '.site-landscape--tamil-thirumanam img{position:absolute;pointer-events:none;user-select:none;-webkit-user-drag:none;object-fit:contain}',
      '.site-landscape__uruli{bottom:0;left:50%;transform:translateX(-50%);width:clamp(120px,22vw,220px);height:auto;z-index:6}',
      '.site-landscape__lamp-left{bottom:0;left:2%;width:clamp(90px,16vw,170px);height:auto;z-index:5}',
      '.site-landscape__lamp-right{bottom:0;right:2%;width:clamp(90px,16vw,170px);height:auto;z-index:5}',
      '.site-landscape__peacock-left{bottom:2%;left:8%;width:clamp(130px,22vw,240px);height:auto;z-index:4}',
      '.site-landscape__peacock-right{bottom:2%;right:8%;width:clamp(130px,22vw,240px);height:auto;z-index:4}',
      '.site-host--tamil-thirumanam .site-footer{background:#3A0812;border-top:2px solid #E4B45C;color:#FFFFFF;padding:56px 24px}',
      '.site-host--tamil-thirumanam .site-footer__names{font-family:InvDigits, var(--site-fd);color:#E4B45C;font-size:clamp(2rem,4vw,2.8rem);letter-spacing:.04em;margin-bottom:10px}',
      '.site-host--tamil-thirumanam .site-footer p{color:rgba(255,255,255,.75);font-size:.95rem}',
      '.site-host--tamil-thirumanam .site-footer a{color:#E4B45C}',
      '@media(max-width:640px){',
      '  .site-host--tamil-thirumanam .site-hero__inner{padding:60px 16px 40px}',
      '}',
      /* Typed text shows exactly as typed: names, host, titles, programme. */
      '.site-hero__person-name,.site-hero__person-parents strong,.site-hero__kicker,.site-hero__additional-title,.site-invite__lead,.site-invite__names,.site-invite__names span,.wd-eng-title__caps,.wd-parents,.site-celebration-card__title{text-transform:none!important}',
      '.wd-parents span{text-transform:uppercase!important}'
    ].join('\n');
  }

  /* Inline JS for countdown, share, music, lightbox, nav on the hosted page */
  var INLINE_JS = [
    '  // --- Countdown ---',
    '  (function initCountdown() {',
    '    if (window.IH && IH.countdown) IH.countdown.mount(document.body);',
    '    else setTimeout(initCountdown, 100);',
    '  })();',
    '',
    '  // Share: handled by js/share.js (the [data-share-invitation] button).',
    '',
    '  // --- Navigation & Smooth In-Page Scrolling ---',
    '  (function () {',
    '    var burger = document.querySelector(".site-nav__burger");',
    '    var menu = document.querySelector(".site-nav__menu");',
    '    var closeMenu = function () {',
    '      if (menu) menu.classList.remove("is-open");',
    '      if (burger) burger.setAttribute("aria-expanded", "false");',
    '    };',
    '    if (burger && menu) {',
    '      burger.addEventListener("click", function () {',
    '        var open = menu.classList.toggle("is-open");',
    '        burger.setAttribute("aria-expanded", open ? "true" : "false");',
    '      });',
    '    }',
    '    document.addEventListener("click", function (e) {',
    '      var link = e.target.closest("a[href^=\'#\']");',
    '      if (!link) return;',
    '      var href = link.getAttribute("href");',
    '      if (!href || href === "#") return;',
    '      var targetId = href.slice(1);',
    '      e.preventDefault();',
    '      closeMenu();',
    '      if (targetId === "top") {',
    '        window.scrollTo({ top: 0, behavior: "smooth" });',
    '      } else {',
    '        var el = document.getElementById(targetId);',
    '        if (el) {',
    '          el.scrollIntoView({ behavior: "smooth", block: "start" });',
    '        }',
    '      }',
    '      try {',
    '        if (window.history && window.history.replaceState) {',
    '          window.history.replaceState(null, "", "#" + targetId);',
    '        }',
    '      } catch (err) {}',
    '    });',
    '    if (window.location.hash) {',
    '      setTimeout(function () {',
    '        var initEl = document.getElementById(window.location.hash.slice(1));',
    '        if (initEl) initEl.scrollIntoView({ behavior: "smooth", block: "start" });',
    '      }, 200);',
    '    }',
    '  })();',
    '',
    '  // --- Nav scroll shadow ---',
    '  (function () {',
    '    var nav = document.querySelector(".site-nav");',
    '    if (!nav) return;',
    '    var onScroll = function () {',
    '      nav.classList.toggle("is-scrolled", window.scrollY > 8);',
    '    };',
    '    window.addEventListener("scroll", onScroll, { passive: true });',
    '    onScroll();',
    '  })();',
    '',
    '  // --- Gallery Lightbox ---',
    '  (function () {',
    '    var box = null;',
    '    var current = 0;',
    '    var srcs = [];',
    '    function syncSrcs() {',
    '      srcs = Array.prototype.slice.call(document.querySelectorAll("[data-site-lightbox]")).map(function (it) {',
    '        var img = it.querySelector("img");',
    '        return img ? img.src : "";',
    '      });',
    '    }',
    '    function show() {',
    '      var img = box.querySelector(".site-lightbox__img");',
    '      img.src = srcs[current];',
    '      box.querySelector(".site-lightbox__count").textContent = (current + 1) + " / " + srcs.length;',
    '    }',
    '    function step(d) { syncSrcs(); current = (current + d + srcs.length) % srcs.length; show(); }',
    '    function closeBox() { if (box) { box.classList.remove("is-open"); document.body.style.overflow = ""; } }',
    '    function buildBox() {',
    '      box = document.createElement("div");',
    '      box.className = "site-lightbox";',
    '      box.setAttribute("role", "dialog");',
    '      box.setAttribute("aria-modal", "true");',
    '      box.innerHTML = \'<button class="site-lightbox__btn site-lightbox__close" type="button" aria-label="Close">&times;</button>\' +',
    '        \'<button class="site-lightbox__btn site-lightbox__prev" type="button" aria-label="Previous">‹</button>\' +',
    '        \'<button class="site-lightbox__btn site-lightbox__next" type="button" aria-label="Next">›</button>\' +',
    '        \'<img class="site-lightbox__img" alt="" />\' +',
    '        \'<span class="site-lightbox__count"></span>\';',
    '      box.addEventListener("click", function (e) { if (e.target === box) closeBox(); });',
    '      box.querySelector(".site-lightbox__close").addEventListener("click", closeBox);',
    '      box.querySelector(".site-lightbox__prev").addEventListener("click", function (e) { e.stopPropagation(); step(-1); });',
    '      box.querySelector(".site-lightbox__next").addEventListener("click", function (e) { e.stopPropagation(); step(1); });',
    '      document.body.appendChild(box);',
    '      document.addEventListener("keydown", function (e) {',
    '        if (!box.classList.contains("is-open")) return;',
    '        if (e.key === "Escape") closeBox();',
    '        if (e.key === "ArrowLeft") step(-1);',
    '        if (e.key === "ArrowRight") step(1);',
    '      });',
    '    }',
    '    function openFig(fig) {',
    '      if (!fig) return;',
    '      syncSrcs();',
    '      var i = Array.prototype.indexOf.call(document.querySelectorAll("[data-site-lightbox]"), fig);',
    '      if (i < 0 || !srcs[i]) return;',
    '      current = i;',
    '      if (!box) buildBox();',
    '      show();',
    '      box.classList.add("is-open");',
    '      document.body.style.overflow = "hidden";',
    '    }',
    '    document.addEventListener("click", function (e) {',
    '      var fig = e.target.closest ? e.target.closest("[data-site-lightbox]") : null;',
    '      if (fig) { e.preventDefault(); openFig(fig); }',
    '    });',
    '    document.addEventListener("keydown", function (e) {',
    '      if (e.key !== "Enter" && e.key !== " ") return;',
    '      var t = e.target, fig = (t && t.closest) ? t.closest("[data-site-lightbox]") : null;',
    '      if (fig) { e.preventDefault(); openFig(fig); }',
    '    });',
    '  })();',
    '',
    '  // --- Music Toggle ---',
    '  (function () {',
    '    var audio = document.getElementById("site-music");',
    '    var mbtn = document.getElementById("site-music-btn");',
    '    if (!audio || !mbtn) return;',
    '    mbtn.addEventListener("click", function () {',
    '      if (audio.paused) {',
    '        audio.play().catch(function () {});',
    '        mbtn.classList.add("is-playing");',
    '        mbtn.setAttribute("aria-pressed", "true");',
    '        mbtn.setAttribute("aria-label", "Pause music");',
    '      } else {',
    '        audio.pause();',
    '        mbtn.classList.remove("is-playing");',
    '        mbtn.setAttribute("aria-pressed", "false");',
    '        mbtn.setAttribute("aria-label", "Play music");',
    '      }',
    '    });',
    '  })();'
  ].join('\n');

  /* ------------------------------------------------------------------
     2e. Build the hosted page — complete Host Page matching lovely-and-nani reference
     ------------------------------------------------------------------ */

  function buildHtml(state, opts) {
    /* How many folders up the shared js/ and images/ live. One level by
       default; a page that owns a folder of its own passes more. */
    var up = (opts && typeof opts.up === 'string') ? opts.up : '../';
    /* Own fields only: a name typed for another category never shows here (WD.ownData). */
    if (IH.weddingDesigns && IH.weddingDesigns.ownData) state = IH.weddingDesigns.ownData(state);
    /* Birthday: the default "Birthday Celebration" title is never printed, not even as the page
       name in the top bar, footer or browser tab (user 2026-12-21). */
    if (state && state.eventType === 'birthday' && IH.weddingDesigns && IH.weddingDesigns.bdayTitleText && state.title && !IH.weddingDesigns.bdayTitleText(state.title)) state = Object.assign({}, state, { title: '' });
    /* Party: the default "Party Celebration" is the card's own name everywhere (top bar, tab, footer too). */
    if (state && state.eventType === 'college-events' && IH.weddingDesigns && IH.weddingDesigns.collegeTitle) state = Object.assign({}, state, { title: IH.weddingDesigns.collegeTitle(state.title, state.template),
      additionalTitle: IH.weddingDesigns.collegeHeader(state.additionalTitle, state.organization || state.hostName) });
    if (state && /^(corporate|school-events|community-events)$/.test(state.eventType) && IH.weddingDesigns && IH.weddingDesigns.collegeHeader) state = Object.assign({}, state, { additionalTitle: IH.weddingDesigns.collegeHeader(state.additionalTitle, state.organization || state.hostName) });   // typed organization, not the sample
    if (state && state.eventType === 'party' && IH.weddingDesigns && IH.weddingDesigns.partyTitle) state = Object.assign({}, state, { title: IH.weddingDesigns.partyTitle(state.title, state.template) });
    var data = resolvePaths(state, up);

    var who = personName(state) || 'Our Celebration';
    var meta = eventMeta(data);
    /* "Other" is a picker choice, not a name to print: guests read "Event". */
    var typeLabel = data.eventType === 'other' ? 'Event' : meta.label;
    var title = who + ' — ' + typeLabel + ' Invitation';

    var inv = IH.invitation;
    var p = paletteFor(data);
    /* Regional designs (Telugu Pelli, Tamil Thirumanam) share one host page
       built from the card's own layers in images/invitation-assets/<dir>/.
       isTeluguPelli means "uses that shared regional design". */
    var regionalCfg = ((inv && inv.REGIONAL_DESIGNS) || {})[state.template] || null;
    var isTeluguPelli = !!regionalCfg;
    function tpAsset(file) { return up + 'images/invitation-assets/' + (regionalCfg ? regionalCfg.dir : 'telugu-pelli') + '/' + file; }
    function tpImg(file, cls) { return '<img class="' + cls + '" src="' + tpAsset(file) + '" alt="" loading="eager">'; }
    var isTamilSlug = (state.template === 'tamil-thirumanam');
    var isTamilThirumanam = false; // the old maroon Tamil host design is replaced by the regional one
    /* Every other wedding template: the wedding design engine's look (palette
       with text that follows the background, fonts, motif, frame, date). */
    var WD = IH.weddingDesigns;
    var wdOneName = /^(baby-shower|naming-ceremony|house-warming|anniversary|graduation|retirement|farewell|corporate|festival|wishes|school-events|college-events|party|community-events|other)$/.test(data.eventType);
    var wdSpec = (!isTeluguPelli && WD && (data.eventType === 'wedding' || data.eventType === 'engagement' || data.eventType === 'reception' || data.eventType === 'birthday' || wdOneName)) ? (WD.specAs ? WD.specAs(state.template, data.eventType) : WD.spec(state.template)) : null;
    if (wdSpec && (data.eventType === 'reception' || data.eventType === 'birthday' || wdOneName) && wdSpec.occasion !== data.eventType) wdSpec = null;
    var wdBody = '';
    if (wdSpec) {
      var wdTplData = IH.data && IH.data.getTemplate ? IH.data.getTemplate(state.template) : null;
      var wdAttrs = WD.articleAttrs(data, data.colors || (wdTplData && wdTplData.colors) || {});
      /* Cards with their own Motion art: one soft scene behind every other section
         (images/wedding-art/<slug>/bg-a.webp, scripts/build-wedding-art.py). */
      var wdArtDir = wdSpec.art || wdSpec.hostArt; // hostArt: Engagement/Reception (host page only)
      var wdArtBg = wdArtDir ? ['a', 'a-p'].map(function (k) {
        return ';--wa-' + k + ':url(' + up + wdArtDir + 'bg-' + k + '.webp)';
      }).join('') : '';
      /* Hero takes the same scene as "The Invitation" section (every art card; Kasavu Gold Border was the prototype). */
      /* …and "The Invitation" section then takes the Motion invite's Save the Date scene. */
      var wdHeroScene = !!wdArtBg;
      /* …and the footer (names + "Created with InviteAura") takes the hero's bottom garden (foot.webp). */
      if (wdHeroScene) wdArtBg += ['l', 'p'].map(function (k) {
        var s = k === 'p' ? '-p' : '';
        return ';--wa-st' + s + ':url(' + up + 'images/motion/' + state.template + '/scene-date-' + k + '.webp)';
      }).join('') + ';--wa-ft:url(' + up + wdArtDir + 'foot.webp)';
      wdBody = ' class="site-host--wd site-tpl-' + esc(state.template) + (WD.isPalace && WD.isPalace(state.template) ? ' site-host--palace' : '') + ' site-wd-l-' + wdSpec.layout + ' site-wd-fr-' + wdSpec.frame + (wdArtBg ? ' site-wd-art' : '') + (wdHeroScene ? ' site-wd-hero-scene' : '') + wdAttrs.cls.replace(/ (invitation--wd|wd-l-\S+|wd-fr-\S+)/g, '') + '"' +
        ' style="' + wdAttrs.vars + ';--wd-bg1:' + p.bg1 + ';--wd-bg2:' + p.bg2 + wdArtBg + '"';
    }

    /* Format date and time for display */
    var d = inv.formatDate(data.date);
    var time = inv.formatTime(data.time);
    var weekday = d.weekday || '';
    var dateFull = d.full || 'Date to be announced';
    var heroWhen = [weekday, dateFull, time].filter(Boolean).join(' · ');

    /* Hero subtitle: event type + title (e.g., "Wedding · Wedding") - always shows both if title exists */
    var heroSub = typeLabel;
    if (data.eventType === 'other') {
      // The headline already is the title, so name the person instead of repeating it.
      heroSub = data.personName || typeLabel;
    } else if (data.title) {
      heroSub = meta.label + ' · ' + data.title;
    }

    /* Maps URL */
    var mapsUrl = inv.getMapsUrl ? inv.getMapsUrl(data) : (data.mapsUrl || (data.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(data.address) : ''));

    /* Celebrations events list */
    var celebrations = [
      { enabled: !!data.haldiEnabled, title: 'HALDI', date: data.haldiDate, time: data.haldiTime, image: isTeluguPelli ? tpAsset('tp-icon-haldi.webp') : up + 'images/ceremony-icons/haldi.webp', fallback: up + 'images/templates/haldi-ceremony.svg' },
      { enabled: !!data.mehndiEnabled, title: 'MEHNDI', date: data.mehndiDate, time: data.mehndiTime, image: isTeluguPelli ? tpAsset('tp-icon-gorintaku.webp') : up + 'images/ceremony-icons/mehndi.webp', fallback: up + 'images/templates/mehendi-ceremony.svg' },
      { enabled: !!data.ceremonyEnabled, title: 'WEDDING', date: data.ceremonyDate || data.date, time: data.ceremonyTime || data.time, image: isTeluguPelli ? tpAsset('tp-icon-mangalsutra.webp') : up + 'images/ceremony-icons/wedding.webp', fallback: up + 'images/templates/wedding-day-mandap.svg' },
      { enabled: !!data.receptionEnabled, title: 'RECEPTION', date: data.receptionDate, time: data.receptionTime, image: isTeluguPelli ? tpAsset('tp-icon-kalasam.webp') : up + 'images/ceremony-icons/reception.webp', fallback: up + 'images/templates/reception-evening.svg' }
    ].filter(function (e) { return e.enabled; });
    /* Cards on the design engine draw their programme with images/event-icons;
       the host page must show the very same pictures as the card. */
    if (!isTeluguPelli && WD && WD.eventIconSrc && WD.applies(state.template) &&
        (data.eventType === 'wedding' || data.eventType === 'engagement' || data.eventType === 'reception')) {
      celebrations.forEach(function (e) {
        var src = WD.eventIconSrc(e.title.toLowerCase(), up);
        e.image = src; e.fallback = src;
      });
    }
    /* Engagement cards on the design engine: engagement ceremony names. */
    var wdEngaged = data.eventType === 'engagement' || !!(wdSpec && wdSpec.occasion === 'engagement');
    var wdBirthday = !!(wdSpec && wdSpec.occasion === 'birthday');
    // The other occasions: programme and header wording from Additional Details (OCCASION_DETAILS).
    var occCfg = (inv.OCCASION_DETAILS && inv.OCCASION_DETAILS[data.eventType]) || null;
    var occHost = wdBirthday || !!occCfg;
    if (occCfg) {
      celebrations = inv.occasionEvents(data).map(function (e) {
        var src = WD.eventIconSrc(WD.eventArt(e.title, e.icon, state.template), up);
        return { enabled: true, title: e.title, date: e.date, time: e.time, image: src, fallback: src };
      });
    } else if (wdBirthday) {
      // Birthday: the party programme from Additional Details, drawn with the card's own icons.
      celebrations = WD.birthdayEvents(data).map(function (e) {
        var src = WD.eventIconSrc(WD.eventArt(e.title, e.icon, state.template), up);
        return { enabled: true, title: e.title, date: e.date, time: e.time, image: src, fallback: src };
      });
    } else if (wdSpec && wdSpec.occasion === 'reception') {
      celebrations = celebrations.filter(function (e) { return e.title === 'WEDDING' || e.title === 'RECEPTION'; });
      celebrations.forEach(function (e) { e.title = (e.title === 'WEDDING' ? 'Welcome & Cocktails' : 'Dinner & Dance').toUpperCase(); });
    } else if (wdEngaged) {
      // Ring ceremony and the lunch/dinner only.
      celebrations = celebrations.filter(function (e) { return e.title === 'WEDDING' || e.title === 'RECEPTION'; });
      celebrations.forEach(function (e) { e.title = (e.title === 'WEDDING' ? ((wdSpec && wdSpec.mainEvent) || 'Ring Ceremony') :(/^(0\d|1[0-5]):/.test(e.time || '') ? 'Engagement Lunch' : 'Engagement Dinner')).toUpperCase(); });
    }

    /* The picture follows the title (WD.eventArt): renamed slots (ring ceremony,
       engagement lunch, cocktails, dinner) and the regional reception. */
    if (WD && WD.eventArt) {
      celebrations.forEach(function (e) {
        var art = WD.eventArt(e.title, '', state.template);
        if (art) { e.image = WD.eventIconSrc(art, up); e.fallback = e.image; }
      });
    }

    /* Family blessings check */
    var bGroomParents = data.groomParents || (isTamilSlug ? 'Groom’s Parents' : (isTeluguPelli ? 'Groom’s Parents' : ''));
    var bBrideParents = data.brideParents || (isTamilSlug ? 'Bride’s Parents' : (isTeluguPelli ? 'Bride’s Parents' : ''));
    /* Groom's/Bride's families belong to couple events only; parents left over from a wedding draft must not leak into other categories. */
    var coupleEvent = data.eventType === 'wedding' || data.eventType === 'engagement' || data.eventType === 'reception';
    var showBlessings = coupleEvent && (data.showBlessings !== false) && (bGroomParents || bBrideParents);
    /* Every other occasion names its hosts (family, parents, organisation) the way a wedding names its
       families (user 2026-12-20): WD.hostBlock picks the name and the wording. */
    var hostB = (!coupleEvent && wdSpec && WD && WD.hostBlock) ? WD.hostBlock(data, wdSpec.occasion || data.eventType) : null;

    /* Build navigation links (no RSVP) */
    var navLinks = [
      { href: '#story', label: data.eventType === 'wishes' ? 'My Wish' : 'Our Story' }
    ];
    if (celebrations.length > 0) {
      navLinks.push({ href: '#celebrations', label: 'Celebrations' });
    }
    var isWish = data.eventType === 'wishes';
    var isCollege = data.eventType === 'college-events';   // College host page wording (user 2026-12-22)
    if (showBlessings || hostB) {
      navLinks.push({ href: '#blessings', label: isWish ? 'With Love' : isCollege ? 'Hosts' : 'Blessings' });
    }
    if (!isWish) navLinks.push({ href: '#details', label: 'Details' });
    if (data.showGallery !== false && data.gallery && data.gallery.length) {
      navLinks.push({ href: '#gallery', label: 'Gallery' });
    }
    if (data.showCountdown !== false && data.date) {
      navLinks.push({ href: '#countdown', label: 'Countdown' });
    }
    if (data.venue || data.address) {
      navLinks.push({ href: '#venue', label: 'Venue' });
    }

    var head = [
      '<!DOCTYPE html>',
      '<html lang="en"' + (isTeluguPelli ? ' class="site-host--regional site-host--regional-' + state.template + '"' : (isTamilThirumanam ? ' class="site-host--tamil-thirumanam"' : '')) + '>',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '<title>' + esc(title) + '</title>',
      '<meta name="description" content="' + esc(metaDescription(state)) + '">',
      '<meta name="generator" content="InviteAura">',
      '<meta name="robots" content="noindex">',
      '<meta property="og:type" content="website">',
      '<meta property="og:title" content="' + esc(title) + '">',
      '<meta property="og:description" content="' + esc(metaDescription(state)) + '">',
      opts && opts.canonical ? '<meta property="og:url" content="' + esc(opts.canonical) + '">' : '',
      opts && opts.image ? '<meta property="og:image" content="' + esc(opts.image) + '">' : '',
      opts && opts.image ? '<meta name="twitter:card" content="summary_large_image">' : '',
      '',
      faviconTags(data.photo, up, opts && opts.liveIcon),
      '<link rel="preconnect" href="https://fonts.googleapis.com">',
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Playfair+Display:wght@600;700&family=Great+Vibes&family=Cormorant+Garamond:wght@600;700&family=Cinzel:wght@600;700;800&family=Noto+Serif+Telugu:wght@500;600;700&family=Noto+Serif+Tamil:wght@500;600;700&family=Marcellus&family=Parisienne&family=Bodoni+Moda:ital,wght@0,500;0,600;1,500&family=Josefin+Sans:wght@400;600&family=Allura&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Fredoka:wght@500;600&family=Pacifico&family=Nunito:wght@500;700&display=swap">',
      '',
      '<style>',
      "@font-face{font-family:InvDigits;src:url('" + up + "fonts/dm-sans-digits.woff2') format('woff2');font-weight:100 1000;font-style:normal;font-display:swap;unicode-range:U+30-39}",
      /* Cinzel has no lowercase: typed lowercase letters fall to Marcellus so "Ravi" never reads "RAVI". */
      "@font-face{font-family:InvLower;src:url('" + up + "fonts/marcellus-latin.woff2') format('woff2');font-weight:100 1000;font-style:normal;font-display:swap;unicode-range:U+61-7A,U+DF-F6,U+F8-FF}",
      siteHostPageCss(p),
      '</style>',
      '</head>',
      // Regional cards: their Motion scene behind Invitation, Blessings, Countdown and the closing section (images/wedding-art/<slug>/).
      '<body' + (isTeluguPelli ? ' class="site-host--regional site-host--regional-' + state.template + ' site-rg-art" style="--tp-divider:url(\'' + tpAsset('tp-divider.webp') + '\')' +
        ';--wa-a:url(' + up + 'images/wedding-art/' + state.template + '/bg-a.webp);--wa-a-p:url(' + up + 'images/wedding-art/' + state.template + '/bg-a-p.webp)' +
        ['l', 'p'].map(function (k) { return ';--wa-st' + (k === 'p' ? '-p' : '') + ':url(' + up + (state.template === 'tamil-thirumanam' ? 'images/invitation-assets/tamil-thirumanam/motion-' : 'images/motion/' + state.template + '/') + 'scene-date-' + k + '.webp)'; }).join('') +
        ';--wa-ft:url(' + up + 'images/wedding-art/' + state.template + '/foot.webp)"' : (isTamilThirumanam ? ' class="site-host--tamil-thirumanam"' : wdBody)) + '>'
    ];

    var body = [];

    /* Navigation */
    body.push('<nav class="site-nav" aria-label="Invitation">');
    body.push('<div class="site-nav__inner">');
    body.push('<a class="site-nav__brand" href="#top">' + esc(brandText(state)) + '</a>');
    body.push('<button class="site-nav__burger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="site-menu">');
    body.push('<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18M3 12h18M3 18h18"/></svg>');
    body.push('</button>');
    body.push('<div class="site-nav__menu" id="site-menu">');
    navLinks.forEach(function (link) {
      body.push('<a class="site-nav__link" href="' + link.href + '">' + esc(link.label) + '</a>');
    });
    body.push('</div>');
    body.push('</div>');
    body.push('</nav>');

    /* Hero section */
    var heroBgStyle = '';
    if (isTeluguPelli) {
      heroBgStyle = 'background:radial-gradient(ellipse at 50% 25%,#FFFFFF 0%,#FAF5EC 55%,#F5EADB 100%);';
    } else if (isTamilThirumanam) {
      heroBgStyle = 'background:linear-gradient(180deg, #7A1428 0%, #5C0F1F 100%);';
    } else if (data.background) {
      /* Use palette primary for top gradient, dark bg for bottom */
      var primaryRgba = rgba(p.primary, 0.92);
      var darkRgba = rgba(p.bg1, 0.85);
      heroBgStyle = 'background-image:linear-gradient(160deg,' + primaryRgba + ',' + darkRgba + '),url(' + esc(data.background) + ');background-size:cover;background-position:center;';
    } else {
      heroBgStyle = 'background:linear-gradient(160deg,var(--site-b1),var(--site-b2));';
    }

    body.push('<section class="site-hero" id="top" style="' + heroBgStyle + '">');
    if (isTeluguPelli) {
      var pillarBg = 'background-image:url(\'' + tpAsset('tp-pillar-cap.webp') + '\'),url(\'' + tpAsset('tp-pillar-base.webp') + '\'),url(\'' + tpAsset('tp-pillar-shaft.webp') + '\')';
      body.push('<div class="site-hero__backdrop" aria-hidden="true">');
      body.push('  <div class="site-hero-layer tp-host-pillar tp-host-pillar--left" style="' + pillarBg + '"></div>');
      body.push('  <div class="site-hero-layer tp-host-pillar tp-host-pillar--right" style="' + pillarBg + '"></div>');
      body.push('  ' + tpImg('tp-toran.webp', 'site-hero-layer tp-host-toran'));
      body.push('  ' + tpImg('tp-jasmine-string.webp', 'site-hero-layer tp-host-jasmine tp-host-jasmine--left'));
      body.push('  ' + tpImg('tp-jasmine-string.webp', 'site-hero-layer tp-host-jasmine tp-host-jasmine--right'));
      body.push('  ' + tpImg('tp-canopy-corner.webp', 'site-hero-layer tp-host-canopy tp-host-canopy--left'));
      body.push('  ' + tpImg('tp-canopy-corner.webp', 'site-hero-layer tp-host-canopy tp-host-canopy--right'));
      body.push('  ' + tpImg('bells-left.webp', 'site-hero-layer tp-host-bells tp-host-bells--left'));
      body.push('  ' + tpImg('bells-right.webp', 'site-hero-layer tp-host-bells tp-host-bells--right'));
      body.push('</div>');
    } else if (isTamilThirumanam) {
      body.push('<div class="site-hero__backdrop" aria-hidden="true">');
      body.push('  <img class="site-hero-layer site-hero-layer--toran-top" src="' + up + 'images/invitation-assets/tamil-thirumanam/toran-top.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--gopuram-arch" src="' + up + 'images/invitation-assets/tamil-thirumanam/gopuram-arch.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--pillar-left" src="' + up + 'images/invitation-assets/tamil-thirumanam/pillar-left.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--pillar-right" src="' + up + 'images/invitation-assets/tamil-thirumanam/pillar-right.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--flower-top-left" src="' + up + 'images/invitation-assets/tamil-thirumanam/flower-top-left.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--flower-top-right" src="' + up + 'images/invitation-assets/tamil-thirumanam/flower-top-right.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--garland-left" src="' + up + 'images/invitation-assets/tamil-thirumanam/garland-left.webp" alt="" loading="eager">');
      body.push('  <img class="site-hero-layer site-hero-layer--garland-right" src="' + up + 'images/invitation-assets/tamil-thirumanam/garland-right.webp" alt="" loading="eager">');
      body.push('</div>');
    } else if (wdSpec) {
      // Floral line art (same pieces as the card) in place of the thin corner lines.
      var wdLa = WD.lineArt ? WD.lineArt(data, wdSpec, up) : null;
      // Cards with their own Motion art: the same corner bouquets and scenic foot as the card.
      var wdArt = (wdSpec.art || wdSpec.hostArt) && WD.artBouquets ? WD.artBouquets(up + (wdSpec.art || wdSpec.hostArt)) : '';
      body.push('<div class="site-hero__backdrop site-wd-frame' + (wdArt ? ' site-wd-frame--art' : '') + '" aria-hidden="true">' +
        // Engagement/Reception art hosts: the bouquets and zari replace the card's own floral pieces.
        (wdSpec.hostArt && wdArt ? '' : wdLa ? WD.lineArtFrame(wdLa) : (/vine|deco|kolam|hairline/.test(wdSpec.frame) ? WD.corners(wdSpec.frame) : '')) + wdArt + '</div>');
    } else {
      body.push('<div class="site-hero__shade" aria-hidden="true"></div>');
    }
    body.push('<div class="site-hero__inner">');

    if (isTeluguPelli) {
      body.push('<div class="site-hero__apex">');
      body.push('  <img class="site-hero__apex-img" src="' + tpAsset('tp-ganesha.webp') + '" alt="Lord Vinayaka" width="80" height="80">');
      body.push('</div>');
      body.push('<p class="tp-host-greeting" lang="' + regionalCfg.lang + '">' +
        regionalCfg.greeting.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</p>');
    } else if (isTamilThirumanam) {
      body.push('<div class="site-hero__apex">');
      body.push('  <img class="site-hero__apex-img" src="' + up + 'images/invitation-assets/tamil-thirumanam/apex-murugan.webp" alt="Murugan Vel" width="70" height="70">');
      body.push('</div>');
    } else if (wdSpec && !(wdLa && wdLa.style === 'backdrop')) {
      // Backdrop cards have no crest (the painted border is the decoration), as on the card.
      var wdMotif = up + 'images/wedding-motifs/' + wdSpec.slug + '.svg';
      // Birthday and the one-name occasions have no SVG motif: a missing crest is hidden.
      var wdNoMotif = wdSpec.occasion === 'birthday' || WD.isOneName(wdSpec) || !!(wdLa && wdLa.style === 'backdrop');
      body.push('<div class="site-wd-crest"><img src="' + esc(wdLa ? (IH.weddingDesigns.cardCrest ? IH.weddingDesigns.cardCrest(wdSpec.slug, wdLa) : wdLa.crest) : wdMotif) + '" alt="" aria-hidden="true"' +
        (wdLa ? (wdNoMotif ? ' onerror="this.style.display=\'none\'"' : ' onerror="this.onerror=null;this.src=\'' + esc(wdMotif) + '\'"') : '') + '></div>');
    }

    /* Hero photo */
    if (data.photo) {
      body.push('<img class="site-hero__photo" src="' + esc(data.photo) + '" alt="' + esc(brandText(state)) + '" width="132" height="132">');
    }

    /* Kicker */
    var kicker = data.eventType === 'wishes' ? (data.personName ? 'For ' + data.personName : 'Warm Wishes') : data.hostName || meta.kicker;
    // A birthday's header wording (Additional Details) takes the kicker's place.
    if (data.eventType !== 'wedding' && !(occHost && data.additionalTitle)) {
      body.push('<p class="site-hero__kicker">' + esc(kicker) + '</p>');
    }

    if (data.eventType === 'wedding' || data.eventType === 'engagement' || occHost) {
      if (data.additionalTitle) {
        body.push('<p class="site-hero__additional-title">' + esc(data.additionalTitle) + '</p>');
      }
      if (data.additionalSubtitle) {
        body.push('<p class="site-hero__additional-subtitle">' + esc(wdEngaged ? WD.engagementText(data.additionalSubtitle) : data.additionalSubtitle) + '</p>');
      }
    }

    /* Names (Reception too, user 2026-12-20: its host page showed less than a wedding's -
       the couple's parents under the names, and the full invitation panel below). */
    if (data.eventType === 'wedding' || data.eventType === 'engagement' || data.eventType === 'reception') {
      var groom = esc(data.groomName || 'Groom');
      var bride = esc(data.brideName || 'Bride');
      var groomParents = data.groomParents || 'Groom’s Parents';
      var brideParents = data.brideParents || 'Bride’s Parents';
      var leftName = groom, leftParents = groomParents, leftRelationText = 'Son of', leftClass = 'groom';
      var rightName = bride, rightParents = brideParents, rightRelationText = 'Daughter of', rightClass = 'bride';

      if (data.namesSwapped) {
        leftName = bride; leftParents = brideParents; leftRelationText = 'Daughter of', leftClass = 'bride';
        rightName = groom; rightParents = groomParents; rightRelationText = 'Son of', rightClass = 'groom';
      }

      var teOf = function (v) { return (isTeluguPelli && v) ? '<p class="tp-host-name-te" lang="' + regionalCfg.lang + '">' + esc(v) + '</p>' : ''; };
      var groomNative = '';
      var brideNative = '';
      var leftTe = teOf(data.namesSwapped ? brideNative : groomNative);
      var rightTe = teOf(data.namesSwapped ? groomNative : brideNative);
      var swappedHeroClass = data.namesSwapped ? ' site-hero__couple--swapped' : '';
      body.push('<div class="site-hero__couple' + swappedHeroClass + '">');
      body.push('  <div class="site-hero__person site-hero__person--left site-hero__person--' + leftClass + '">');
      body.push('    <h1 class="site-hero__person-name">' + leftName + '</h1>' + leftTe);
      if (leftParents) {
        body.push('    <p class="site-hero__person-parents"><span>' + leftRelationText + '</span><strong>' + esc(leftParents) + '</strong></p>');
      }
      body.push('  </div>');
      body.push('  <div class="site-hero__couple-sep">' + (isTeluguPelli ? tpImg('tp-sprig.webp', 'tp-host-sprig tp-host-sprig--left') : '') +
        '<span class="amp">&amp;</span>' + (isTeluguPelli ? tpImg('tp-sprig.webp', 'tp-host-sprig tp-host-sprig--right') : '') + '</div>');
      body.push('  <div class="site-hero__person site-hero__person--right site-hero__person--' + rightClass + '">');
      body.push('    <h1 class="site-hero__person-name">' + rightName + '</h1>' + rightTe);
      if (rightParents) {
        body.push('    <p class="site-hero__person-parents"><span>' + rightRelationText + '</span><strong>' + esc(rightParents) + '</strong></p>');
      }
      body.push('  </div>');
      body.push('</div>');
    } else if (wdSpec && /^(baby-shower|naming-ceremony)$/.test(wdSpec.occasion)) {
      // Baby shower / naming ceremony: "Parents-to-be" or "Our Son" over the name, the parents under it.
      var wdLabel = WD.occasionNameLabel(data, wdSpec);
      body.push((wdLabel ? '<p class="site-hero__occ-label">' + esc(wdLabel) + '</p>' : '') +
        '<h1 class="site-hero__names">' + (wdSpec.occasion === 'baby-shower' && data.personName ? WD.coupleInner(data.personName, esc) : inv.headline(data)) + '</h1>' +
        WD.occasionNameAfter(data, wdSpec, esc));
    } else {
      var headline = inv.headline(data);
      body.push('<h1 class="site-hero__names">' + headline + '</h1>');
    }

    if (isTeluguPelli && (data.eventType === 'wedding' || data.eventType === 'engagement')) {
      /* Card-style tagline and DEC | 12 | 2026 date block over a faint muggu. */
      var tpD = inv.formatDate(data.date);
      var tpT = inv.formatTime(data.time);
      body.push('<p class="tp-host-tagline">Two souls <span class="tp-host-pk" aria-hidden="true"><i class="tp-host-pk__pasupu"></i><i class="tp-host-pk__kumkuma"></i></span> One beautiful journey</p>');
      if (tpD.full || tpT) {
        body.push('<div class="tp-host-date">' + (inv.TELUGU_MUGGU || '') +
          '<div class="tp-host-date__weekday"><span class="tp-host-date__rule"></span>' + esc((tpD.weekday || '').toUpperCase()) + '<span class="tp-host-date__rule"></span></div>' +
          '<div class="tp-host-date__row"><span class="tp-host-date__side">' + esc((tpD.month || '').slice(0, 3).toUpperCase()) + '</span>' +
          '<span class="tp-host-date__day">' + esc(tpD.day || '') + '</span><span class="tp-host-date__side">' + esc(tpD.year || '') + '</span></div>' +
          (tpT ? '<div class="tp-host-date__time">' + esc(tpT) + ' onwards</div>' : '') +
        '</div>');
      }
    } else if (wdSpec) {
      var wdD = inv.formatDate(data.date), wdT = inv.formatTime(data.time);
      // Birthday: the theme word, "Turning N" and the party title under the name.
      if (wdSpec.occasion === 'birthday') body.push(WD.birthdayTitle(wdSpec, data.years, esc) + (data.title ? '<p class="site-hero__sub wd-bday-tagline">' + esc(data.title) + '</p>' : ''));
      // Baby shower, naming ceremony, housewarming, anniversary: the card's own title (and years).
      else if (WD.isOneName(wdSpec)) {
        var wdDetail = WD.occasionDetail(data, wdSpec);
        var wdByTitle = WD.OCCASIONS[wdSpec.occasion].nameFrom === 'title';
        body.push((wdDetail ? '<p class="site-hero__sub wd-occ-note">' + esc(wdDetail) + '</p>' : '') + (WD.titleInName(data, wdSpec) ? '' : WD.occasionTitle(wdSpec, data, esc)) +
          (data.title && !wdByTitle && (WD.titleInName(data, wdSpec) || String(data.title).trim().toLowerCase() !== String(wdSpec.title || '').split('|').pop().trim().toLowerCase()) ? '<p class="site-hero__sub wd-bday-tagline">' + esc(data.title) + '</p>' : ''));
      }
      // Wishes: who the wish is for, under the greeting (user 2026-12-24).
      if (isWish && data.personName) body.push('<p class="site-hero__wish-for">' + esc(WD.wishFor(data.personName)) + '</p>');
      /* Hero date (user 2026-12-19, all host pages): a royal date panel - day | month, large date, year | time -
         between fine gold rules with a centre diamond, in place of the card's date box. */
      if (!isWish && (wdD.full || wdT)) body.push('<div class="site-hdate"><span class="site-hdate__rule"><i></i></span><div class="site-hdate__row">' +
        (wdD.full ? '<span class="site-hdate__side">' + esc(wdD.weekday || '') + '</span><span class="site-hdate__mid"><small>' + esc(wdD.month || '') + '</small><b>' + esc(wdD.day) + '</b><small>' + esc(wdD.year) + '</small></span>' : '') +
        (wdT ? '<span class="site-hdate__side">' + esc(wdT) + '</span>' : '') +
        '</div><span class="site-hdate__rule"><i></i></span></div>');
    } else {
      /* Subtitle */
      body.push('<p class="site-hero__sub">' + esc(heroSub) + '</p>');

      /* Date/time */
      body.push('<p class="site-hero__when">' + esc(heroWhen) + '</p>');
    }

    /* CTA buttons (no RSVP) */
    body.push('<div class="site-hero__cta">');
    body.push('<a class="site-btn site-btn--ghost" href="#story"><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg><span>' + (isWish ? 'Read My Wish' : 'Our Story') + '</span></a>');
    body.push('<button class="site-btn site-btn--soft" type="button" data-share-invitation><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Share</span></button>');
    body.push('</div>');

    body.push('</div>');
    body.push('</section>');

    /* Story section */
    body.push('<section class="site-section" id="story">');
    body.push('<div class="site-container">');
    body.push('<div class="site-title"><p class="site-title__eyebrow">' + ((isTeluguPelli || isTamilThirumanam) ? 'Auspicious Union' : isWish ? 'Warm Wishes' : isCollege ? 'About the Event' : 'You are invited') + '</p><h2>' + (isWish ? 'A Wish For You' : 'The Invitation') + '</h2></div>');
    var message = data.message || '';
    if (data.eventType === 'naming-ceremony') {
      message = inv.genderize(message, data.babyRelation);
    }
    var annInv = !!wdSpec && data.eventType === 'anniversary';
    /* Every occasion on the design engine gets the invitation panel (user 2026-12-20). */
    var occInv = !!wdSpec && !coupleEvent;
    var occNameHtml = occInv && !annInv ? inv.headline(data) : '';
    if ((isTeluguPelli || wdSpec) && (data.eventType === 'wedding' || data.eventType === 'engagement' || data.eventType === 'reception' || occInv)) {
      /* Wedding invitation panel in the template's own style: ornament,
         couple, message, rule, then date and venue. Anniversary uses it too (user 2026-12-20),
         its couple from the one names field ("Ravi & Lakshmi"). */
      var annNames = annInv ? String(data.personName || '').split(/\s*(?:&|\band\b)\s*/i) : null;
      var invFirst = annInv ? annNames[0] : data.namesSwapped ? (data.brideName || 'Bride') : (data.groomName || 'Groom');
      var invSecond = annInv ? annNames.slice(1).join(' & ') : data.namesSwapped ? (data.groomName || 'Groom') : (data.brideName || 'Bride');
      var invOrn = isTeluguPelli
        ? tpImg('tp-ganesha.webp', 'site-invite__crest') + '<p class="site-invite__blessing" lang="' + regionalCfg.lang + '">' +
          regionalCfg.greeting.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</p>'
        : (data.photo
          // The host's main photo, framed, in place of the crest.
          ? '<img class="site-invite__photo" src="' + esc(data.photo) + '" alt="' + esc(brandText(state)) + '">'
          : (wdLa && wdLa.style === 'backdrop') ? ''
          : '<img class="site-invite__crest" src="' + esc(wdLa ? (IH.weddingDesigns.cardCrest ? IH.weddingDesigns.cardCrest(wdSpec.slug, wdLa) : wdLa.crest) : up + 'images/wedding-motifs/' + wdSpec.slug + '.svg') + '" alt="" aria-hidden="true"' +
            (wdLa && wdLa.style === 'backdrop' ? ' onerror="this.style.display=\'none\'"'
              : wdLa ? ' onerror="this.onerror=null;this.src=\'' + esc(up + 'images/wedding-motifs/' + wdSpec.slug + '.svg') + '\'"' : '') + '>');
      /* Royal & Palace (user 2026-12-19): the invitation box takes small lotus corners from the card's
         line art in place of the leaf sprigs. */
      var palCorners = wdSpec && WD.isPalace && WD.isPalace(wdSpec.slug) && wdLa && !wdLa.photo;
      var invCorners = palCorners
        ? '<div class="site-invite__corners site-invite__corners--lotus" aria-hidden="true">' +
          ['tl', 'tr', 'bl', 'br'].map(function (c) { return '<img class="site-inv-c site-inv-c--' + c + '" src="' + esc(wdLa.piece(c.charAt(0) === 't' ? 'corner-top' : 'corner-bottom')) + '" alt="">'; }).join('') + '</div>'
        /* No leaf-sprig (vine) corners in the invitation box (user 2026-12-19): those cards take flower
           corners instead, a different flower across cards (rose, lotus, jasmine, marigold, blossom line art);
           the card's own flower when its line art is one of them. Pale ink on dark cards. */
        : (wdSpec && wdSpec.frame === 'vine')
        ? (function () {
            var FLW = ['rose', 'lotus', 'jasmine', 'marigold', 'blossom'], h = 0, k;
            for (k = 0; k < wdSpec.slug.length; k++) h = (h * 31 + wdSpec.slug.charCodeAt(k)) >>> 0;
            var flw = FLW.indexOf(wdSpec.lineArt) >= 0 ? wdSpec.lineArt : FLW[h % FLW.length];
            var ink = /\bwd-dark\b/.test((wdAttrs && wdAttrs.cls) || '') ? 'dark' : 'light';
            return '<div class="site-invite__corners site-invite__corners--flower site-invite__corners--' + flw + '" aria-hidden="true">' +
              ['tl', 'tr', 'bl', 'br'].map(function (c) { return '<img class="site-inv-c site-inv-c--' + c + '" src="' + esc(up + 'images/wedding-lineart/' + flw + '/' + (c.charAt(0) === 't' ? 'corner-top' : 'corner-bottom') + '-' + ink + '.webp') + '" alt="">'; }).join('') + '</div>';
          })()
        : (wdSpec && /deco|kolam|hairline/.test(wdSpec.frame))
        ? '<div class="site-invite__corners" aria-hidden="true">' + WD.corners(wdSpec.frame) + '</div>' : '';
      body.push('<div class="site-story site-invite">' + invCorners + invOrn +
        '<p class="site-invite__lead">' + esc(isWish ? 'Wishing you a very' : annInv ? (data.years ? 'Celebrating ' + data.years + ' years together' : 'Celebrating love') : occInv ? ((meta && meta.kicker && String(meta.kicker).toLowerCase() !== String(data.title || '').trim().toLowerCase() && meta.kicker) || 'You are invited') : (data.hostName || 'Together with their families')) + '</p>' +
        (occNameHtml ? '<p class="site-invite__names"><span>' + occNameHtml + '</span></p>'
          : '<p class="site-invite__names"><span>' + esc(invFirst) + '</span>' + (invSecond ? '<i>&amp;</i><span>' + esc(invSecond) + '</span>' : '') + '</p>') +
        (isWish && data.personName ? '<p class="site-invite__wish-for">' + esc(WD.wishFor(data.personName)) + '</p>' : '') +
        (message ? '<p class="site-invite__msg">' + esc(message) + '</p>' : '') +
        '<span class="site-invite__rule" aria-hidden="true"><i></i></span>' +
        (heroWhen && !isWish ? '<p class="site-invite__when">' + esc(heroWhen) + '</p>' : '') +
        ((data.venue || data.address) ? '<p class="site-invite__where">' + esc([data.venue, isCollege ? String(data.address || '').replace(/\s*,?\s*\n\s*/g, ', ') : data.address].filter(Boolean).join(', ')) + '</p>' : '') +
        '</div>');
    } else {
      body.push('<div class="site-story">');
      body.push('<p>' + esc(message) + '</p>');
      body.push('</div>');
    }
    body.push('</div>');
    body.push('</section>');

    /* Additional information */
    /* Additional information is no longer shown on any card, host page or Motion invite (user 2026-12-21); the code stays for an easy return. */
    if (false && data.additionalInformation) {
      body.push('<section class="site-section" id="additional-info">');
      body.push('<div class="site-container">');
      body.push('<div class="site-title"><p class="site-title__eyebrow">Details</p><h2>Additional Information</h2></div>');
      /* One line per line typed, in the easy-to-read body font, a small diamond between lines (user 2026-12-20). */
      var aiLines = String(data.additionalInformation).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      body.push('<div class="site-story site-info">' + aiLines.map(function (l) { return '<p class="site-info__line">' + esc(l) + '</p>'; })
        .join('<i class="site-info__sep" aria-hidden="true"></i>') + '</div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Celebrations section */
    if (celebrations.length > 0) {
      body.push('<section class="site-section site-section--alt" id="celebrations">');
      body.push('<div class="site-container">');
      body.push('<div class="site-title"><p class="site-title__eyebrow">' + ((isTeluguPelli || isTamilThirumanam) ? 'Auspicious Rituals' : wdBirthday ? 'Let’s Celebrate' : occCfg ? 'Programme' : 'Auspicious Occasions') + '</p><h2>' + (wdBirthday ? 'The Party Programme' : occCfg ? occCfg.programme : wdSpec && wdSpec.occasion === 'reception' ? 'The Reception Programme' : wdEngaged ? 'The Engagement Programme' : 'Wedding Celebrations') + '</h2><p>' +
        (wdBirthday ? 'Here is how the party will unfold.' : occCfg ? 'Here is how the day will unfold.' : wdEngaged ? 'Please join us as our two families celebrate the engagement.' : 'Please join us across all ceremonial rituals as we celebrate our auspicious union.') + '</p></div>');
      body.push('<div class="site-celebrations-grid">');
      celebrations.forEach(function (e) {
        var ed = inv.formatDate(e.date);
        var et = inv.formatTime(e.time);
        body.push('<div class="site-celebration-card">');
        body.push('  <img class="site-celebration-card__img" src="' + esc(e.image) + '" onerror="this.onerror=null;this.src=\'' + esc(e.fallback) + '\';" alt="' + esc(e.title) + '">');
        body.push('  <strong class="site-celebration-card__title">' + esc(e.title) + '</strong>');
        if (ed.weekday) {
          body.push('  <span class="site-celebration-card__weekday">' + esc(ed.weekday) + '</span>');
        }
        if (ed.full) {
          body.push('  <span class="site-celebration-card__date">' + esc(ed.full) + '</span>');
        }
        if (et) {
          body.push('  <span class="site-celebration-card__time">' + esc(et) + '</span>');
        }
        body.push('</div>');
      });
      body.push('</div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Blessings section */
    if (showBlessings) {
      var leftBlessingTitle = data.namesSwapped ? "Bride's Family" : "Groom's Family";
      var leftBlessingParents = data.namesSwapped ? (data.brideParents || bBrideParents) : (data.groomParents || bGroomParents);
      var rightBlessingTitle = data.namesSwapped ? "Groom's Family" : "Bride's Family";
      var rightBlessingParents = data.namesSwapped ? (data.groomParents || bGroomParents) : (data.brideParents || bBrideParents);

      body.push('<section class="site-section" id="blessings">');
      body.push('<div class="site-container">');
      body.push('<div class="site-title"><p class="site-title__eyebrow">Sacred Heritage</p><h2>With the Blessings of</h2></div>');
      body.push('<div class="site-blessings-card">');
      body.push('  <div class="site-blessings-grid">');
      if (leftBlessingParents) {
        body.push('    <div class="site-blessings-side">');
        body.push('      <strong>' + esc(leftBlessingTitle) + '</strong>');
        body.push('      <p>' + esc(leftBlessingParents) + ' and Family</p>');
        body.push('    </div>');
      }
      if (leftBlessingParents && rightBlessingParents) {
        body.push('    <div class="site-blessings-divider" aria-hidden="true"></div>');
      }
      if (rightBlessingParents) {
        body.push('    <div class="site-blessings-side">');
        body.push('      <strong>' + esc(rightBlessingTitle) + '</strong>');
        body.push('      <p>' + esc(rightBlessingParents) + ' and Family</p>');
        body.push('    </div>');
      }
      body.push('  </div>');
      body.push('  <div class="site-blessings-ornament" aria-hidden="true">');
      if (isTeluguPelli) body.push('    <span class="tp-host-pk"><i class="tp-host-pk__pasupu"></i><i class="tp-host-pk__kumkuma"></i></span>');
      else body.push('    <svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>');
      body.push('  </div>');
      body.push('  <h3 class="site-blessings-subheading">YOUR BLESSINGS MEAN THE WORLD</h3>');
      body.push('  <p class="site-blessings-msg">We look forward to celebrating this special day with you and seeking your divine blessings.</p>');
      body.push('</div>');
      body.push('</div>');
      body.push('</section>');
    } else if (hostB) {
      var annClose = hostB.close;
      body.push('<section class="site-section" id="blessings">');
      body.push('<div class="site-container">');
      body.push('<div class="site-title"><p class="site-title__eyebrow">' + esc(hostB.eyebrow) + '</p><h2>' + esc(hostB.title) + '</h2></div>');
      body.push('<div class="site-blessings-card">');
      body.push('  <div class="site-blessings-grid site-blessings-grid--one"><div class="site-blessings-side">' + (hostB.label === '' ? '' : '<strong>' + esc(hostB.label || 'Hosted by') + '</strong>') + '<p' + (isWish ? ' class="site-wish-from"' : '') + '>' + esc(hostB.name) + '</p></div></div>');
      body.push('  <div class="site-blessings-ornament" aria-hidden="true"><svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></div>');
      body.push('  <h3 class="site-blessings-subheading">' + esc(annClose[0]) + '</h3>');
      body.push('  <p class="site-blessings-msg">' + esc(annClose[1]) + '</p>');
      body.push('</div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Details section (a wish has no date, time or venue to list) */
    if (!isWish) {
    body.push('<section class="site-section site-section--alt" id="details">');
    body.push('<div class="site-container">');
    body.push('<div class="site-title"><p class="site-title__eyebrow">When & Where</p><h2>Event Details</h2></div>');
    body.push('<div class="site-details">');
    body.push('<div class="site-detail">');
    body.push('<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>');
    body.push('<small>Date</small>');
    body.push('<strong>' + esc(dateFull) + (weekday ? '<br>' + esc(weekday) : '') + '</strong>');
    body.push('</div>');
    body.push('<div class="site-detail">');
    body.push('<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>');
    body.push('<small>Time</small>');
    body.push('<strong>' + esc(time || '—') + '</strong>');
    body.push('</div>');
    body.push('<div class="site-detail">');
    body.push('<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>');
    body.push('<small>Venue</small>');
    body.push('<strong>' + esc(data.venue || '—') + '</strong>');
    body.push('</div>');
    body.push('</div>');
    body.push('</div>');
    body.push('</section>');
    }

    /* Gallery section */
    if (data.showGallery !== false && data.gallery && data.gallery.length) {
      body.push('<section class="site-section" id="gallery">');
      body.push('<div class="site-container">');
      body.push(isCollege ? '<div class="site-title"><p class="site-title__eyebrow">Memories</p><h2>Campus Moments</h2><p>A few highlights from campus we are glad to share with you.</p></div>'
        : '<div class="site-title"><p class="site-title__eyebrow">Memories</p><h2>Our Moments</h2><p>A few special moments we would love to share with you.</p></div>');
      body.push('<div class="site-gallery site-gallery--n' + Math.min(6, data.gallery.length) + '">');
      var galleryItems = data.gallery.slice(0, 6);
      galleryItems.forEach(function (src, i) {
        var isWide = (i === 0);
        body.push('<figure class="site-gallery__item' + (isWide ? ' site-gallery__item--wide' : '') + '" data-site-lightbox tabindex="0" role="button" aria-label="View photo ' + (i + 1) + ' enlarged">');
        body.push('<img src="' + esc(src) + '" alt="Event photo ' + (i + 1) + '" loading="lazy">');
        body.push('<span class="site-gallery__zoom"><span>+</span></span>');
        body.push('</figure>');
      });
      body.push('</div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Countdown section */
    if (data.showCountdown !== false && data.date) {
      var countdownTarget = inv.toDateTime(data.date, data.time);
      body.push('<section class="site-section site-count-section" id="countdown">');
      body.push('<div class="site-container">');
      /* data-cd-since: the wording countdown.js switches to once the date passes. */
      var sinceTitle = IH.countdown && IH.countdown.sinceTitle ? IH.countdown.sinceTitle(data.eventType) : 'Time since the celebration';
      /* Title case, leaving short joining words lower case: "Time Since the Celebration". */
      sinceTitle = sinceTitle.replace(/\b\w+/g, function (w, i) {
        return i && /^(the|for|of|and|a)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1);
      });
      body.push('<div class="site-title"><p class="site-title__eyebrow" data-cd-since="Since the Big Day">The Big Day</p>' +
        '<h2 data-cd-since="' + esc(sinceTitle) + '">Counting Down</h2>' +
        '<p data-cd-since="Thank you for being part of our celebration.">' + (isCollege ? 'Mark your calendar, the countdown is on. See you there!' : 'We cannot wait to celebrate this beautiful moment with you.') + '</p></div>');
      body.push('<div class="site-count"><div class="invitation__countdown" data-countdown="' + esc(countdownTarget) + '" role="timer" aria-label="Time remaining until the event">');
      body.push('<div class="cd-unit"><span class="cd-value" data-cd="days">0</span><span class="cd-label">Days</span></div>');
      body.push('<div class="cd-unit"><span class="cd-value" data-cd="hours">00</span><span class="cd-label">Hours</span></div>');
      body.push('<div class="cd-unit"><span class="cd-value" data-cd="minutes">00</span><span class="cd-label">Minutes</span></div>');
      body.push('<div class="cd-unit"><span class="cd-value" data-cd="seconds">00</span><span class="cd-label">Seconds</span></div>');
      body.push('<span class="sr-only" data-cd-live aria-live="polite"></span>');
      body.push('</div></div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Venue section */
    if (data.venue || data.address) {
      body.push('<section class="site-section site-section--alt" id="venue">');
      body.push('<div class="site-container">');
      body.push('<div class="site-title"><p class="site-title__eyebrow">Join Us</p><h2>' + (isCollege ? 'Event Venue & Details' : (WD && WD.venueTitle && WD.venueTitle(data.eventType)) || 'Venue & Details') + '</h2></div>');
      body.push('<div class="site-venue">');
      body.push('<div class="site-venue__card">');
      body.push('<h3>' + esc(data.venue || 'Venue') + '</h3>');
      body.push('<p class="site-venue__when"><strong>' + esc(heroWhen) + '</strong></p>');
      if (data.address) {
        body.push('<p>' + esc(data.address) + '</p>');
      }
      if (mapsUrl) {
        body.push('<a class="site-venue__media-link" href="' + esc(mapsUrl) + '" target="_blank" rel="noopener noreferrer">');
        body.push('<svg class="icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>');
        body.push('<span>View Location</span>');
        body.push('</a>');
      }
      body.push('</div>');
      /* The venue panel always shows a venue picture: the host's uploaded
         venue photo, else the same default venue image the card uses. The
         general background image is never used here. */
      var venueSrc = data.venueImage ||
        (isTeluguPelli ? tpAsset('tp-venue-default.webp') : up + ((wdSpec && wdSpec.venueDefault) || 'images/templates/venue-default.webp'));
      body.push('<div class="site-venue__media" style="background-image:url(' + esc(venueSrc) + ')" role="img" aria-label="' + esc(data.venue || 'Venue') + '"></div>');
      body.push('</div>');
      body.push('</div>');
      body.push('</section>');
    }

    /* Actions section (Share only, no RSVP). Hero-scene cards: Stay Connected and the
       footer share ONE garden background (wrapper closes after the footer). */
    if (wdHeroScene) body.push('<div class="site-wd-end">');
    /* Telugu Pelli + Tamil Thirumanam: Stay Connected + the temple-lake strip + the footer share
       ONE background, the card's bottom picture (2026-12-12). */
    var rgEnd = isTeluguPelli;
    if (rgEnd) body.push('<div class="site-rg-end">');
    body.push('<section class="site-section site-actions">');
    body.push('<div class="site-container">');
    body.push(isWish ? '<div class="site-title"><p class="site-title__eyebrow">Share the Love</p><h2>Pass This Wish On</h2><p>Send this greeting to everyone who shares the day with you.</p></div>'
      : '<div class="site-title"><p class="site-title__eyebrow">Stay Connected</p><h2>' + (isCollege ? 'We Would Be Happy to See You' : data.eventType === 'corporate' ? 'We Would Be Delighted to Have You' : 'We Would Love to See You') + '</h2><p>Thank you for being part of our celebration.</p></div>');
    body.push('<div class="site-actions__row">');
    body.push('<button class="site-btn site-btn--soft" type="button" data-share-invitation>');
    body.push('<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Share</span></button>');
    body.push('</div>');
    body.push('</div>');
    body.push('</section>');

    /* Music player (hidden audio element + toggle button) */
    if (data.musicFile) {
      body.push('<audio id="site-music" preload="none" src="' + esc(data.musicFile) + '">Your browser cannot play this audio.</audio>');
      body.push('<button id="site-music-btn" class="site-music-btn" type="button" aria-label="Play music" aria-pressed="false">');
      body.push('<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>');
      body.push('</button>');
    }

    /* Download the whole host page as a JPG — every section the preview
       shows, not just the hero; sits above the music button.
       Only on a paid invitation's pages (opts.download). */
    if (opts && opts.download) body.push(dlButton(state, 'body', !!data.musicFile));

    /* Grand Ceremonial Landscape for Telugu Pelli & Tamil Thirumanam */
    if (isTeluguPelli) {
      body.push('<div class="site-landscape--regional" aria-hidden="true">');
      body.push('  ' + tpImg('tp-lake-temple.webp', 'tp-host-land__lake'));
      body.push('  ' + tpImg('tp-banana-plant.webp', 'tp-host-land__banana tp-host-land__banana--left'));
      body.push('  ' + tpImg('tp-banana-plant.webp', 'tp-host-land__banana tp-host-land__banana--right'));
      body.push('  ' + tpImg('tp-foliage-bottom.webp', 'tp-host-land__lotus'));
      body.push('  ' + tpImg('tp-elephant.webp', 'tp-host-land__elephant tp-host-land__elephant--left'));
      body.push('  ' + tpImg('tp-elephant.webp', 'tp-host-land__elephant tp-host-land__elephant--right'));
      body.push('</div>');
    } else if (isTamilThirumanam) {
      body.push('<div class="site-landscape site-landscape--tamil-thirumanam" aria-hidden="true">');
      body.push('  <img class="site-landscape__lamp-left" src="' + up + 'images/invitation-assets/tamil-thirumanam/kuthuvilakku-left.webp" alt="" loading="eager">');
      body.push('  <img class="site-landscape__lamp-right" src="' + up + 'images/invitation-assets/tamil-thirumanam/kuthuvilakku-right.webp" alt="" loading="eager">');
      body.push('  <img class="site-landscape__peacock-left" src="' + up + 'images/invitation-assets/tamil-thirumanam/peacock-left.webp" alt="" loading="eager">');
      body.push('  <img class="site-landscape__peacock-right" src="' + up + 'images/invitation-assets/tamil-thirumanam/peacock-right.webp" alt="" loading="eager">');
      body.push('  <img class="site-landscape__uruli" src="' + up + 'images/invitation-assets/tamil-thirumanam/uruli-bottom.webp" alt="" loading="eager">');
      body.push('</div>');
    }

    /* Footer */
    body.push('<footer class="site-footer">');
    body.push('<div class="site-footer__names">' + esc(brandText(state)) + '</div>');
    body.push('<p>Created with <a href="' + up + 'index.html" target="_blank" rel="noopener">InviteAura</a></p>');
    /* Guests who liked this design can make their own (tracked in GA4 as utm_source=invite). */
    body.push('<p class="site-footer__make"><a class="site-make" href="' + esc(makeOwnUrl(state.template, state.eventType)) + '" target="_blank" rel="noopener">\u2728 Make your own invite free \u2192</a></p>');
    body.push('</footer>');
    if (wdHeroScene || rgEnd) body.push('</div>');

    /* Invitation data JSON */
    body.push('<script id="invitation-data" type="application/json">');
    body.push(escScript(JSON.stringify(leanState(state))));
    body.push('<\/script>');

    var tail = [
      '',
      (opts && opts.skipMainJs ? '' : '<script src="' + up + 'js/main.js" defer><\/script>'),
      '<script src="' + up + 'js/countdown.js" defer><\/script>',
      '<script src="' + up + 'js/share.js" defer><\/script>',
      (opts && opts.download ? '<script src="' + up + 'js/html-to-image.js" defer></script><script src="' + HTML2CANVAS + '" defer></script>' : ''),
      '<script>',
      '  /* Starts the live countdown, share, mobile nav, lightbox, music toggle. */',
      escScript(INLINE_JS),
      (opts && opts.download ? escScript(DL_SCRIPT) : ''),
      '<\/script>',
      '</body>',
      '</html>',
      ''
    ];

    return head.concat(body, tail).join('\n');
  }

  function buildCardHtml(state, opts) {
    var assetPrefix = 'https://www.inviteaura.in/';
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null' && window.location.protocol !== 'file:') {
      assetPrefix = window.location.origin + '/';
    }
    /* A downloaded file has no css/ or js/ folder beside it, so without an
       `up` the stylesheet and scripts come from the site itself. */
    var up = (opts && typeof opts.up === 'string') ? opts.up : assetPrefix;
    var data = resolvePaths(state, up);
    data.assetPrefix = assetPrefix;
    var who = personName(state) || 'Our Invitation';
    var title = who + ' — Invitation';
    var p = paletteFor(data);

    var head = [
      '<!DOCTYPE html>',
      '<html lang="en" data-theme="light">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '<title>' + esc(title) + '</title>',
      '<meta name="generator" content="InviteAura">',
      '<meta name="robots" content="noindex">',
      /* Shared into WhatsApp or a message, the card link should unfurl
         with the couple's (or host's) own photo, not a blank box. */
      '<meta property="og:type" content="website">',
      '<meta property="og:title" content="' + esc(title) + '">',
      opts && opts.canonical ? '<meta property="og:url" content="' + esc(opts.canonical) + '">' : '',
      opts && opts.image ? '<meta property="og:image" content="' + esc(opts.image) + '">' : '',
      opts && opts.image ? '<meta name="twitter:card" content="summary_large_image">' : '',
      faviconTags(data.photo, up, opts && opts.liveIcon),
      '<link rel="preconnect" href="https://fonts.googleapis.com">',
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Playfair+Display:wght@600;700&family=Great+Vibes&family=Cormorant+Garamond:wght@600;700&family=Cinzel:wght@600;700;800&family=Noto+Serif+Telugu:wght@500;600;700&family=Noto+Serif+Tamil:wght@500;600;700&family=Marcellus&family=Parisienne&family=Bodoni+Moda:ital,wght@0,500;0,600;1,500&family=Josefin+Sans:wght@400;600&family=Allura&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Fredoka:wght@500;600&family=Pacifico&family=Nunito:wght@500;700&display=swap">',
      /* The site's own stylesheet, as card.html uses, so every design
         (the wedding design engine included) renders exactly the same. */
      '<link rel="stylesheet" href="' + up + 'css/style.css">',
      '<style>',
      /* Same page layout as card.html: the card centred, page scrolls. */
      'body{margin:0;min-height:100vh;display:flex;justify-content:center;align-items:flex-start;padding:24px 16px;box-sizing:border-box;background:#EDEAE6}',
      '#card-fit{width:min(100%,704px)}',
      '#card-root{width:100%}',
      '#card-root .invitation{max-width:none}',
      /* Corner buttons, in the card's main colour. */
      ':root{--site-p:' + p.primary + '}',
      '.site-music-btn{position:fixed;right:20px;bottom:20px;z-index:900;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(22,18,28,.86);color:#fff;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:0 0 0 1px rgba(0,0,0,.35),0 12px 30px rgba(0,0,0,.35);cursor:pointer;transition:transform .2s ease}',
      '.site-music-btn:hover{transform:scale(1.08)}',
      '.site-music-btn svg{width:22px;height:22px}',
      '.site-music-btn.is-playing svg{animation:site-spin 3s linear infinite}',
      '@keyframes site-spin{to{transform:rotate(360deg)}}',
      DL_BTN_CSS,
      '</style>',
      '</head>',
      '<body>'
    ];

    /* Music plays from a corner button (as on card.html), not inside the card. */
    var music = data.musicFile;
    var body = [
      /* js/share.js reads this when the Share button is pressed, so a copy
         saved to a phone still shares the hosted card, not a file:// path. */
      (opts && opts.canonical
        ? '<span data-share-link hidden>' + esc(opts.canonical) + '</span>'
        : ''),
      '<div id="card-fit"><div class="invitation-container" id="card-root">',
      IH.invitation.render(Object.assign({}, data, { musicFile: '' })),
      '</div></div>'
    ];
    if (music) {
      body.push('<audio id="site-music" preload="none" src="' + esc(music) + '"></audio>');
      body.push('<button id="site-music-btn" class="site-music-btn" type="button" aria-label="Play music" aria-pressed="false">' +
        '<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></button>');
    }
    if (opts && opts.download) body.push(dlButton(state, '.invitation', !!music));

    var tail = [
      (opts && opts.download ? '<script src="' + up + 'js/html-to-image.js" defer></script><script src="' + HTML2CANVAS + '" defer></script>' : ''),
      '<script src="' + up + 'js/main.js" defer></script>',
      '<script src="' + up + 'js/countdown.js" defer></script>',
      /* The card's own Share button is [data-share-invitation]; without
         this script nothing listens for it and the button does nothing. */
      '<script src="' + up + 'js/share.js" defer></script>',
      '<script>',
      '  /* Deferred scripts have run by DOMContentLoaded. */',
      '  document.addEventListener("DOMContentLoaded", function () { if (window.IH && IH.countdown) IH.countdown.mount(document.body); });',
      '  (function () {',
      '    var audio = document.getElementById("site-music"), mbtn = document.getElementById("site-music-btn");',
      '    if (!audio || !mbtn) return;',
      '    function set(on) { mbtn.classList.toggle("is-playing", on); mbtn.setAttribute("aria-pressed", on ? "true" : "false"); mbtn.setAttribute("aria-label", on ? "Pause music" : "Play music"); }',
      '    mbtn.addEventListener("click", function () { if (audio.paused) audio.play().then(function () { set(true); }).catch(function () {}); else { audio.pause(); set(false); } });',
      '    audio.addEventListener("ended", function () { set(false); });',
      '  })();',
      (opts && opts.download ? escScript(DL_SCRIPT) : ''),
      '</script>',
      '</body>',
      '</html>'
    ];

    return head.concat(body, tail).join('\n');
  }

  /* ------------------------------------------------------------------
     3. Writing it out
     ------------------------------------------------------------------ */

  /* The downloaded file travels on its own, with no images folder beside
     it, so photos stay embedded here rather than pointing at missing files. */
  function downloadBlob(name, html) {
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function download(state) {
    var name = fileName(state);
    /* The page the editor was previewing; through IH.exportPage so the
       redesign collection's wrapped builders are used. */
    var origin = (window.location && window.location.origin && window.location.origin !== 'null' &&
      window.location.protocol !== 'file:') ? window.location.origin + '/' : 'https://www.inviteaura.in/';
    downloadBlob(name, state && state.previewMode === 'host'
      ? IH.exportPage.buildHtml(state, { up: origin })
      : IH.exportPage.buildCardHtml(state));
    return { mode: 'download', file: name, path: FOLDER + '/' + name };
  }

  /* Both pages of one invitation, under one name: the host page (the same
     builder host.html uses) for invitation_card/, and the card page (the
     same card card.html shows) for invitation_card/invitations/. Called
     through IH.exportPage so the redesign collection's wrapped builders are
     used. `up` matches each page's depth below the site root. */
  function pageFiles(state) {
    var name = fileName(state);
    // The download button is part of what the ₹99 hosting payment buys.
    var paid = !!(state && state.hostingPaid);
    return [
      { name: name, sub: '', html: IH.exportPage.buildHtml(state, { up: '../', download: paid }) },
      { name: name, sub: SAVE_DIR, html: IH.exportPage.buildCardHtml(state, { up: '../../', download: paid }) }
    ];
  }

  /* The card page of a published invitation sits one folder below the host
     page (invitation_card/invitations/), so the asset folders that sit
     beside the host page are one level up from it. */
  function cardAssetState(state) {
    var out = {};
    Object.keys(state).forEach(function (k) { out[k] = state[k]; });
    function nest(src) {
      if (typeof src !== 'string') return src;
      for (var i = 0; i < ASSET_DIRS.length; i++) {
        if (src.slice(0, ASSET_DIRS[i].length + 1) === ASSET_DIRS[i] + '/') return '../' + src;
      }
      return src;
    }
    out.photo = nest(state.photo);
    out.background = nest(state.background);
    out.venueImage = nest(state.venueImage);
    out.musicFile = nest(state.musicFile);
    if (state.gallery) out.gallery = state.gallery.map(nest);
    return out;
  }

  /* Motion Invite (motion.html) as a stand-alone page, published at the top
     of invite/ by api/publish (asset paths as extractAssets gives them, up '../').
     The invite's data is written into the page (window.MI_DATA) and MI_BASE
     points motion-invite.js at the site's css/js/images. */
  /* Cards with a Motion Invite: js/motion-themes.js (Tamil Thirumanam plus
     every wedding card whose FLUX set is complete; rd-* copies follow their
     original). */
  function motionSupported(state) {
    if (!state) return false;
    var MT = typeof IH !== 'undefined' && IH.motionThemes;
    return MT ? MT.supported(state.template) : state.template === 'tamil-thirumanam';
  }
  function buildMotionHtml(state, opts) {
    var up = (opts && typeof opts.up === 'string') ? opts.up : 'https://www.inviteaura.in/';
    var data = resolvePaths(state, up);
    /* Guests can read MI_DATA in the page source: keep the host's private
       fields out, as leanState does for the host page. */
    ['email', 'hostingPayment', 'hostingPaymentId', 'emailStatus'].forEach(function (k) { delete data[k]; });
    var title = (personName(state) || 'Our Invitation') + ' — Motion Invite';
    var json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '<title>' + esc(title) + '</title>',
      '<meta name="generator" content="InviteAura">',
      '<meta name="robots" content="noindex">',
      '<meta name="theme-color" content="#3F0712">',
      '<meta property="og:type" content="website">',
      '<meta property="og:title" content="' + esc(title) + '">',
      opts && opts.canonical ? '<meta property="og:url" content="' + esc(opts.canonical) + '">' : '',
      opts && opts.image ? '<meta property="og:image" content="' + esc(opts.image) + '">' : '',
      opts && opts.image ? '<meta name="twitter:card" content="summary_large_image">' : '',
      faviconTags(data.photo, up, opts && opts.liveIcon),
      '<link rel="preconnect" href="https://fonts.googleapis.com">',
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Great+Vibes&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Cinzel:wght@600;700;800&family=Noto+Serif+Tamil:wght@500;600;700&display=swap">',
      '<link rel="stylesheet" href="' + up + 'css/motion-invite.css?v=4.90">',
      '<script>window.MI_BASE=' + JSON.stringify(up) + ';window.MI_DATA=' + json + ';</script>',
      '<script src="' + up + 'js/main.js?v=1.6" defer></script>',
      '<script src="' + up + 'js/countdown.js?v=1.2" defer></script>',
      '<script src="' + up + 'js/wedding-designs.js?v=2.65" defer></script>',
      '<script src="' + up + 'js/motion-themes.js?v=1.8" defer></script>',
      '<script src="' + up + 'js/motion-invite.js?v=5.03" defer></script>',
      '</head>',
      '<body class="mi-body">',
      '<div id="motion-root"><p class="mi-loading">Loading invitation…</p></div>',
      '</body>',
      '</html>'
    ].filter(Boolean).join(NL) + NL;
  }

  /* The chosen folder is remembered (IndexedDB) so it is asked for once. */
  function handleStore(mode, fn) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open('inviteaura-save', 1);
      open.onupgradeneeded = function () { open.result.createObjectStore('handles'); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        try {
          var tx = open.result.transaction('handles', mode);
          var req = fn(tx.objectStore('handles'));
          tx.oncomplete = function () { resolve(req.result); };
          tx.onerror = function () { reject(tx.error); };
        } catch (err) { reject(err); }
      };
    });
  }

  function pickFolder() {
    return window.showDirectoryPicker({ id: 'inviteaura-invitations', mode: 'readwrite' }).then(function (dir) {
      return handleStore('readwrite', function (st) { return st.put(dir, SAVE_DIR); })
        .catch(function () {}).then(function () { return dir; });
    });
  }

  function savedFolder() {
    return handleStore('readonly', function (st) { return st.get(SAVE_DIR); })
      .catch(function () { return null; })
      .then(function (dir) {
        if (!dir) return pickFolder();
        return dir.requestPermission({ mode: 'readwrite' })
          .then(function (perm) { return perm === 'granted' ? dir : pickFolder(); });
      });
  }

  /* Accept invitation_card/ itself or the project root. Any other folder is
     forgotten and an error explains which one to pick. */
  function cardFolder(dir) {
    if (dir.name === FOLDER) return Promise.resolve(dir);
    return dir.getDirectoryHandle(FOLDER).catch(function () {
      return handleStore('readwrite', function (st) { return st.delete(SAVE_DIR); }).catch(function () {})
        .then(function () { throw new Error('Pick the ' + FOLDER + ' folder (you picked "' + dir.name + '").'); });
    });
  }

  function writeFile(dir, file) {
    return dir.getFileHandle(file.name, { create: true })
      .then(function (fh) { return fh.createWritable(); })
      .then(function (w) {
        return w.write(new Blob([file.html], { type: 'text/html;charset=utf-8' })).then(function () { return w.close(); });
      });
  }

  /* Writes both pages where the browser allows writing to a folder (Chrome,
     Edge); elsewhere both download, the card page with a _card suffix so
     the two do not collide in Downloads. */
  function saveFiles(state) {
    var files = pageFiles(state);
    var paths = files.map(function (f) { return FOLDER + '/' + (f.sub ? f.sub + '/' : '') + f.name; });
    if (!window.showDirectoryPicker || !window.indexedDB) {
      files.forEach(function (f) { downloadBlob(f.sub ? f.name.replace(/\.html$/, '_card.html') : f.name, f.html); });
      return Promise.resolve({ mode: 'download', paths: paths });
    }
    return savedFolder().then(cardFolder).then(function (cards) {
      return Promise.all(files.map(function (f) {
        var dir = f.sub ? cards.getDirectoryHandle(f.sub, { create: true }) : Promise.resolve(cards);
        return dir.then(function (d) { return writeFile(d, f); });
      })).then(function () { return { mode: 'folder', paths: paths }; });
    });
  }

  IH.exportPage = {
    FOLDER: FOLDER,
    ASSET_DIRS: ASSET_DIRS,
    personName: personName,
    safeBase: safeBase,
    baseName: baseName,
    buildInvitationFilename: buildInvitationFilename,
    fileName: fileName,
    extractAssets: extractAssets,
    buildHtml: buildHtml,
    buildCardHtml: buildCardHtml,
    buildMotionHtml: buildMotionHtml,
    motionSupported: motionSupported,
    cardAssetState: cardAssetState,
    applyPageIcon: applyPageIcon,
    CARD_DIR: SAVE_DIR,
    download: download,
    saveFiles: saveFiles
  };
})();
