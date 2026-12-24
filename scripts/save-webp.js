/* Save a finished cut-out as WebP (user 2026-12-13: every picture is WebP). Node has no
   WebP encoder here, so the PNG bytes are written next to the target,
   scripts/png-to-webp.py --file turns them into a lossless .webp (removing the PNG), then
   scripts/webp-lossless-to-q90.py --file re-encodes it lossy q90 with exact transparency
   (user 2026-12-19); its quality guard keeps it lossless when q90/q95 would show.

     const { saveWebp } = require('./save-webp');
     saveWebp('images/x/y.webp', pngBuffer);   // or a 'data:image/png;base64,...' string */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function saveWebp(dest, png) {
  if (typeof png === 'string') png = Buffer.from(png.split(',').pop(), 'base64');
  const webp = dest.replace(/\.(png|webp)$/i, '') + '.webp';
  const tmp = webp.replace(/\.webp$/, '.png');
  fs.mkdirSync(path.dirname(webp), { recursive: true });
  fs.writeFileSync(tmp, png);
  const out = execFileSync('python', [path.join(__dirname, 'png-to-webp.py'), '--file', tmp], { encoding: 'utf8' });
  if (!/ (ok|same)\s*$/.test(out.trim())) throw new Error('WebP conversion failed for ' + tmp + ': ' + out.trim());
  const q = execFileSync('python', [path.join(__dirname, 'webp-lossless-to-q90.py'), '--file', webp], { encoding: 'utf8' });
  if (!/ ok\s*$/.test(q.trim())) throw new Error('WebP q90 step failed for ' + webp + ': ' + q.trim());
  return webp;
}

/* Painted scenes, papers, venues and thumbnails (were JPG until 2026-12-16): WebP quality 85.
   Takes JPEG bytes or a 'data:image/jpeg;base64,...' string, writes dest as .webp via
   scripts/jpg-to-webp.py --file, which removes the temporary JPG. */
function saveWebpPhoto(dest, jpg) {
  if (typeof jpg === 'string') jpg = Buffer.from(jpg.split(',').pop(), 'base64');
  const webp = dest.replace(/\.(jpe?g|webp)$/i, '') + '.webp';
  const tmp = webp.replace(/\.webp$/, '.jpg');
  fs.mkdirSync(path.dirname(webp), { recursive: true });
  fs.writeFileSync(tmp, jpg);
  const out = execFileSync('python', [path.join(__dirname, 'jpg-to-webp.py'), '--file', tmp], { encoding: 'utf8' });
  if (!/ ok\s*$/.test(out.trim())) throw new Error('WebP conversion failed for ' + tmp + ': ' + out.trim());
  return webp;
}

module.exports = { saveWebp, saveWebpPhoto };
