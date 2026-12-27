import {texture} from './art.js';
/*
 * Notes and coins with the values, colours and sizes of the real ones, but with artwork of our own. Central banks forbid copying
 * their designs without permission, and the Saudi one forbids it on 3D objects altogether: sama.gov.sa, News20071024.
 */
const KINDS = {
  // Colours and sizes in mm: sama.gov.sa, SixthIssue.
  SAR: {notes: [[500, 166, 74, '#1f4f8f', '#5b8f9c', 'arches'], [200, 163, 73, '#4d5560', '#8a7a66', 'peaks'], [100, 160, 72, '#a3262f', '#b8713a', 'city'], [50, 155, 70, '#1f6b45', '#7c8a35', 'palms'], [10, 150, 68, '#74492a', '#a9803c', 'dunes'], [5, 145, 66, '#5e3a86', '#a2577e', 'dhow']], coins: [2, 1], arabic: true},
  // Colours and sizes: Reserve Bank of India, Mahatma Gandhi (New) Series.
  INR: {notes: [[500, 150, 66, '#5d6468', '#7f8a78', 'city'], [200, 146, 66, '#b9801a', '#c9552b', 'arches'], [100, 142, 66, '#6f5f9a', '#8f86b8', 'peaks'], [50, 135, 66, '#0f7fa8', '#3aa79c', 'dhow'], [20, 129, 63, '#7d8a1e', '#b58a2a', 'palms'], [10, 123, 63, '#6b3d22', '#9a6a3a', 'dunes']], coins: [5, 2, 1]},
};
const INKS = ['#1f6b45', '#5e3a86', '#a34a22', '#1f4f8f', '#7d6412', '#17696a', '#a3262f'], SCENES = ['palms', 'dhow', 'dunes', 'peaks', 'city', 'arches'];
function kind(value, code) {
  const k = KINDS[code], real = k && k.notes.find(n => n[0] === value); if (real) return real;
  const i = Math.round(Math.log10(value) * 3); return [value, 156, 70, INKS[i % 7], INKS[(i + 4) % 7], SCENES[i % 6]];
}
export const sizeOf = (value, code) => kind(value, code).slice(1, 3);
/** The notes and coins that make an amount, largest first. */
export function split(amount, code, most) {
  let n = Math.floor(amount / 1000); const known = KINDS[code], notes = [], coins = []; let sizes = known ? known.notes.map(k => k[0]) : [];
  if (!known) { for (let d = 1; d <= n; d *= 10) sizes.push(d, d * 2, d * 5); sizes.reverse(); }
  for (const v of sizes) while (n >= v && notes.length < most) { notes.push(v); n -= v; }
  if (known) for (const v of known.coins) while (n >= v && coins.length < 4) { coins.push(v); n -= v; }
  return {notes, coins};
}
const sheet = (w, h, fill) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (fill) { g.fillStyle = fill; g.fillRect(0, 0, w, h); } return g; };
/** A picture that is drawn in w by h units but is only wide dots across. */
const small = (w, h, fill, wide) => { const g = sheet(wide, Math.round(h * wide / w)); g.scale(wide / w, wide / w); g.fillStyle = fill; g.fillRect(0, 0, w, h); return g; };
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

/** Pictures in greys. They are engraved into lines afterwards. */
const paint = {
  sky(g, w, h, top, low) { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, top); s.addColorStop(1, low); g.fillStyle = s; g.fillRect(0, 0, w, h); },
  sun(g, x, y, r) { const s = g.createRadialGradient(x, y, r, x, y, r * 3.4); s.addColorStop(0, 'rgba(255,255,255,.95)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 9999, 9999); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
  hill(g, w, h, f, light, dark) { const s = g.createLinearGradient(0, h * .3, 0, h); s.addColorStop(0, light); s.addColorStop(1, dark); g.fillStyle = s; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, f(x / w) * h); g.lineTo(w, h); g.fill(); },
  /** A mountain range that is lit from the left. */
  range(g, w, h, base, amp, seed, light, dark) {
    const r = dice(seed); let a = 1; const pts = [0, .55, .2, 1, .3, .7, 0].map((v, i) => v + (i % 6 ? r() * .25 : 0));
    let line = pts; for (let k = 0; k < 5; k++) { a *= .42; line = line.flatMap((v, i) => i < line.length - 1 ? [v, (v + line[i + 1]) / 2 + (r() - .5) * a] : [v]); }
    const n = line.length - 1, top = i => h * (base - amp * line[i]); let lean = 0;
    for (let i = 0; i < n; i++) { lean += (Math.sign(line[i + 1] - line[i]) - lean) * .22; const t = (lean + 1) / 2, v = Math.round(dark + (light - dark) * t), x = i / n * w, s = g.createLinearGradient(0, top(i), 0, h * (base + .1)); s.addColorStop(0, `rgb(${v},${v},${v})`); s.addColorStop(1, `rgb(${v * .45 + 125 | 0},${v * .45 + 125 | 0},${v * .45 + 125 | 0})`); g.fillStyle = s; g.beginPath(); g.moveTo(x, top(i)); g.lineTo(x + w / n + 1, top(i + 1)); g.lineTo(x + w / n + 1 - w * .05, h); g.lineTo(x - w * .05, h); g.fill(); }
  },
  palm(g, x, y, s, lean) {
    const tx = x + lean * s * .35, ty = y - s; g.strokeStyle = '#2a2a2a'; g.lineCap = 'round';
    for (let i = 0; i < 24; i++) { const t = i / 24, u = (i + 1) / 24, px = a => x + (tx - x) * a * a, py = a => y + (ty - y) * a; g.lineWidth = s * (.075 - .035 * t); g.strokeStyle = i % 2 ? '#2a2a2a' : '#666'; g.beginPath(); g.moveTo(px(t), py(t)); g.lineTo(px(u), py(u)); g.stroke(); }
    for (let k = 0; k < 13; k++) { const a = -Math.PI * (k / 12 * 1.3 - .15), l = s * (.52 + .1 * Math.sin(k * 5)), ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l * .62 + l * .34, cx = tx + Math.cos(a) * l * .55, cy = ty + Math.sin(a) * l * .8 - l * .12;
      for (let j = 0; j <= 26; j++) { const t = j / 26, m = 1 - t, qx = m * m * tx + 2 * m * t * cx + t * t * ex, qy = m * m * ty + 2 * m * t * cy + t * t * ey, q = s * .17 * Math.sin(Math.PI * Math.min(1, t * .85 + .12)); g.lineWidth = s * .012 + .8; g.strokeStyle = k % 2 ? '#1c1c1c' : '#4a4a4a'; g.beginPath(); g.moveTo(qx - q * .3, qy + q); g.lineTo(qx, qy); g.lineTo(qx + q * .3, qy + q * .9); g.stroke(); } }
  },
};
const scenes = {
  palms(g, w, h) { paint.sky(g, w, h, '#a8a8a8', '#f4f4f4'); paint.sun(g, w * .7, h * .44, h * .1); paint.hill(g, w, h, x => .66 - .1 * Math.sin(x * 5 + 1), '#bbb', '#777'); paint.hill(g, w, h, x => .8 + .05 * Math.sin(x * 7), '#8a8a8a', '#444'); paint.palm(g, w * .3, h * .93, h * .66, .3); paint.palm(g, w * .5, h * .95, h * .5, -.4); paint.palm(g, w * .15, h * .93, h * .44, -.5); paint.palm(g, w * .82, h * .9, h * .32, .4); },
  dunes(g, w, h) { paint.sky(g, w, h, '#9f9f9f', '#fafafa'); paint.sun(g, w * .32, h * .36, h * .11); paint.hill(g, w, h, x => .56 - .13 * Math.sin(x * 3.6 + .4), '#d8d8d8', '#8c8c8c'); paint.hill(g, w, h, x => .7 - .16 * Math.sin(x * 4.4 - 1.5), '#8f8f8f', '#5a5a5a'); paint.hill(g, w, h, x => .86 - .1 * Math.sin(x * 5.2 + 2.6), '#d2d2d2', '#6a6a6a'); paint.palm(g, w * .78, h * .8, h * .42, .3); paint.palm(g, w * .88, h * .83, h * .32, -.3); },
  peaks(g, w, h) { paint.sky(g, w, h, '#8f8f8f', '#fafafa'); paint.sun(g, w * .3, h * .24, h * .08); paint.range(g, w, h, .7, .42, 17, 235, 120); paint.range(g, w, h, .92, .36, 71, 215, 45); paint.hill(g, w, h, x => .9 + .04 * Math.sin(x * 6), '#9a9a9a', '#3a3a3a'); paint.palm(g, w * .16, h * .98, h * .36, .3); paint.palm(g, w * .84, h * .98, h * .3, -.3); },
  dhow(g, w, h) { paint.sky(g, w, h, '#a4a4a4', '#fbfbfb'); paint.sun(g, w * .25, h * .5, h * .1); paint.hill(g, w, h, () => .7, '#9c9c9c', '#4c4c4c'); const boat = (x, y, s) => { g.fillStyle = '#1d1d1d'; g.beginPath(); g.moveTo(x - s * .5, y - s * .16); g.quadraticCurveTo(x, y + s * .02, x + s * .58, y - s * .24); g.quadraticCurveTo(x + s * .42, y + s * .12, x, y + s * .13); g.quadraticCurveTo(x - s * .38, y + s * .12, x - s * .5, y - s * .16); g.fill(); const sail = g.createLinearGradient(x - s * .4, 0, x + s * .5, 0); sail.addColorStop(0, '#efefef'); sail.addColorStop(1, '#5c5c5c'); g.fillStyle = sail; g.beginPath(); g.moveTo(x - s * .42, y - s * .2); g.lineTo(x + s * .22, y - s * 1.12); g.quadraticCurveTo(x + s * .52, y - s * .55, x + s * .34, y - s * .22); g.fill(); g.strokeStyle = '#111'; g.lineWidth = s * .022; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * .02, y - s * .95); g.stroke(); }; boat(w * .58, h * .8, h * .62); boat(w * .2, h * .71, h * .2); },
  city(g, w, h) { paint.sky(g, w, h, '#9a9a9a', '#f8f8f8'); paint.sun(g, w * .5, h * .55, h * .14); const r = dice(31); for (let row = 0; row < 2; row++) for (let i = 0; i < 15; i++) { const bw = w * (.04 + r() * .035), x = w * (i / 15) + r() * 20, bh = h * (row ? .16 + r() * .2 : .26 + r() * .36 * (1 - Math.abs(i / 14 - .5))); const s = g.createLinearGradient(x, 0, x + bw, 0); s.addColorStop(0, row ? '#777' : '#c4c4c4'); s.addColorStop(1, row ? '#222' : '#808080'); g.fillStyle = s; g.fillRect(x, h * .88 - bh, bw, bh); if (i % 3 === 1) { g.beginPath(); g.moveTo(x, h * .88 - bh); g.lineTo(x + bw / 2, h * .8 - bh); g.lineTo(x + bw, h * .88 - bh); g.fill(); } } paint.hill(g, w, h, () => .87, '#8a8a8a', '#444'); },
  arches(g, w, h) { paint.sky(g, w, h, '#6e6e6e', '#9a9a9a'); for (let i = -1; i < 5; i++) { const x = w * (i * .235 + .06), aw = w * .19, top = h * .36, s = g.createLinearGradient(x, 0, x + aw, 0); s.addColorStop(0, '#9a9a9a'); s.addColorStop(.4, '#fff'); s.addColorStop(1, '#fff'); g.fillStyle = s; g.beginPath(); g.moveTo(x, h); g.lineTo(x, top); g.bezierCurveTo(x - aw * .06, h * .2, x + aw * .38, h * .2, x + aw / 2, h * .08); g.bezierCurveTo(x + aw * .62, h * .2, x + aw * 1.06, h * .2, x + aw, top); g.lineTo(x + aw, h); g.fill(); g.fillStyle = '#2c2c2c'; g.fillRect(x + aw, h * .3, w * .045, h); g.fillStyle = '#c0c0c0'; g.fillRect(x + aw + w * .008, h * .34, w * .009, h); } paint.palm(g, w * .4, h * .98, h * .42, .3); },
};
/** Turns a grey picture into engraved lines: the darker it is, the thicker the line. */
function engrave(put, scene, x0, y0, w, h, ink) {
  const pic = sheet(w, h), out = sheet(w, h); scenes[scene](pic, w, h); const px = pic.getImageData(0, 0, w, h).data, dark = (x, y) => { const v = 1 - px[((Math.min(h - 1, Math.max(0, y | 0))) * w + Math.min(w - 1, Math.max(0, x | 0))) * 4] / 255; return v * 1.25 + v * v * .35; };
  const edge = (x, y) => { const d = (Math.abs(x / w - .5) / .5) ** 5 + (Math.abs(y / h - .5) / .5) ** 5; return Math.min(1, Math.max(0, (1 - d) * 2.2)); };
  out.strokeStyle = ink; out.lineCap = 'butt';
  const pass = (gap, slope, from, gain) => { for (let r = -h; r < h * 2; r += gap) for (let x = 0; x < w; x += 5) { const y = r + slope * x + Math.sin(x / 47 + r / 90) * 2.6, y2 = r + slope * (x + 5.5) + Math.sin((x + 5.5) / 47 + r / 90) * 2.6; if (y < 0 || y > h) continue; const d = (dark(x, y) - from) * gain * edge(x, y); if (d < .05) continue; out.lineWidth = Math.min(gap * .7, .5 + d * gap * .85); out.beginPath(); out.moveTo(x, y); out.lineTo(x + 5.5, y2); out.stroke(); } };
  pass(6.5, .02, .05, 1.05); pass(8.5, .85, .72, .8); pass(9, -.85, 1.05, .8);
  for (const g of put) g.drawImage(out.canvas, x0, y0);
}
const ONES = {1: 'One', 2: 'Two', 5: 'Five', 10: 'Ten', 20: 'Twenty', 50: 'Fifty'};
const words = v => ONES[v] || (v >= 1e6 && ONES[v / 1e6] ? ONES[v / 1e6] + ' million' : v >= 1e3 && ONES[v / 1e3] ? ONES[v / 1e3] + ' thousand' : v >= 1e5 && v < 1e6 ? ONES[v / 1e5] + ' hundred thousand' : ONES[v / 100] ? ONES[v / 100] + ' hundred' : String(v));
const nameOf = (v, code) => { try { return new Intl.NumberFormat('en-US', {style: 'currency', currency: code, currencyDisplay: 'name'}).formatToParts(v).find(p => p.type === 'currency').value; } catch (old) { return code; } };

/** One side of a note: colour, raised ink, and where it is metal. */
export function note(value, code) {
  const [, mw, mh, ink, second, scene] = kind(value, code), W = 1660, H = Math.round(W * mh / mw), r = dice(value * 13 + 7), label = value.toLocaleString('en-US').replace(/,/g, value < 1e4 ? '' : ',');
  const c = small(W, H, '#ece5d0', 1200), b = small(W, H, '#808080', 800), shine = small(W, H, 'rgb(0,214,0)', 512), dark = '#1d1f24';
  const wash = (x, y, rad, color, a) => { const s = c.createRadialGradient(x, y, 0, x, y, rad); s.addColorStop(0, color + a); s.addColorStop(1, color + '00'); c.fillStyle = s; c.fillRect(0, 0, W, H); };
  c.fillStyle = ink + '4a'; c.fillRect(0, 0, W, H); wash(W * .56, H * .5, W * .42, second, '88'); wash(W * .95, H * .3, W * .36, ink, 'a0'); wash(W * .3, H * .9, W * .34, second, '66'); wash(0, 0, W * .36, ink, '88');
  // Cotton paper: soft blotches, and a few coloured fibres.
  for (let i = 0; i < 900; i++) { const v = r() > .5; c.fillStyle = v ? 'rgba(255,255,255,.05)' : 'rgba(80,60,30,.035)'; b.fillStyle = v ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'; const x = r() * W, y = r() * H, s = 6 + r() * 44; for (const g of [c, b]) { g.beginPath(); g.ellipse(x, y, s, s * .5, r() * 3, 0, 7); g.fill(); } }
  for (let i = 0; i < 70; i++) { c.strokeStyle = ['#b33a3a88', '#2f55a088', '#3d7a4a88'][i % 3]; c.lineWidth = 1.2; const x = r() * W, y = r() * H; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + r() * 20 - 10, y + r() * 20 - 10, x + r() * 28 - 14, y + r() * 28 - 14); c.stroke(); }
  // Fine background lines that change colour across the note.
  const blend = c.createLinearGradient(0, 0, W, 0); blend.addColorStop(0, ink); blend.addColorStop(.45, second); blend.addColorStop(1, ink); c.strokeStyle = blend; c.lineWidth = 1.6;
  c.globalAlpha = .5; for (let k = 0; k < 64; k++) { c.beginPath(); for (let i = 0; i <= 150; i++) { const x = i / 150 * W, y = k / 63 * H * 1.2 - H * .1 + Math.sin(i / 150 * Math.PI * 5 + k * .24) * 20 + Math.sin(i / 150 * Math.PI * 13 - k * .11) * 6; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  const rosette = (x, y, size, lobes, n, a, color) => { c.globalAlpha = a; c.strokeStyle = color; for (let k = 0; k < n; k++) { c.beginPath(); for (let i = 0; i <= 200; i++) { const t = i / 200 * Math.PI * 2, q = size * (.24 + .76 * k / n) * (1 + .13 * Math.sin(t * lobes + k * .4)); i ? c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q) : c.moveTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } c.stroke(); } };
  c.lineWidth = 2; rosette(W * .4, H * .54, H * .44, 12, 26, .7, second); rosette(W * .9, H * .66, H * .3, 9, 20, .75, ink); c.globalAlpha = 1;
  // The clear area where a real note has its watermark.
  c.save(); c.beginPath(); c.ellipse(W * .125, H * .56, W * .088, H * .33, 0, 0, 7); c.clip(); c.fillStyle = '#f1ead6a8'; c.fillRect(0, 0, W, H); c.globalAlpha = .13; c.fillStyle = '#3a3426'; c.font = `900 ${Math.min(150, 420 / label.length)}px "Playfair Display", Georgia, serif`; c.textAlign = 'center'; for (const y of [.46, .66, .86]) c.fillText(label, W * .125, H * y); c.restore();
  engrave([c, b], scene, Math.round(W * .43), Math.round(H * .13), Math.round(W * .39), Math.round(H * .76), ink);
  const serif = (g, size, weight = 700) => { g.font = `${weight} ${size}px "Playfair Display", Georgia, serif`; };
  const print = (s, x, y, size, color, align = 'left', weight, room) => { for (const [g, f] of [[c, color], [b, '#d0d0d0']]) { serif(g, size, weight); g.textAlign = align; g.fillStyle = f; g.fillText(s, x, y, room); } };
  /** A large number with engraved lines inside and a light outline. */
  const number = (s, x, y, size, align) => { serif(c, size, 900); c.textAlign = align; c.lineJoin = 'round'; c.strokeStyle = '#f7f3e8'; c.lineWidth = size * .09; c.strokeText(s, x, y); const t = sheet(W, H); serif(t, size, 900); t.textAlign = align; const f = t.createLinearGradient(0, y - size, 0, y); f.addColorStop(0, ink); f.addColorStop(1, dark); t.fillStyle = f; t.fillText(s, x, y); t.globalCompositeOperation = 'source-atop'; t.strokeStyle = 'rgba(255,255,255,.35)'; t.lineWidth = 1.6; for (let q = y - size * 1.1; q < y + size * .2; q += 6) { t.beginPath(); t.moveTo(0, q); t.lineTo(W, q); t.stroke(); } c.drawImage(t.canvas, 0, 0); serif(b, size, 900); b.textAlign = align; b.fillStyle = '#e6e6e6'; b.fillText(s, x, y); };
  const big = Math.min(168, 560 / label.length); number(label, 58, 50 + big * .76, big, 'left'); number(label, W - 56, H - 56, Math.min(190, label.length > 4 ? 560 / label.length : 860 / label.length), 'right');
  if ((KINDS[code] || {}).arabic) { const s = label.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); c.font = b.font = '700 128px "Noto Naskh Arabic", "Segoe UI", "Noto Sans Arabic", serif'; for (const [g, f] of [[c, ink], [b, '#d8d8d8']]) { g.textAlign = 'right'; g.fillStyle = f; g.fillText(s, W - 62, 142); } }
  print('MONEY INBOX', W * .43, 66, 38, dark); print(words(value) + ' ' + nameOf(value, code), W * .43, H - 44, 43, dark, 'left', 700, W * (label.length > 2 ? .335 : .42)); print(code, W * .245, H - 50, 50, ink);
  const serial = 'MI ' + String(100000 + (value * 7919) % 899999) + ' ' + String(value % 97).padStart(2, '0'); for (const [x, y, col] of [[W * .236, label.length > 4 ? 172 : 92, '#a3202a'], [W * .8, H * .5, dark]]) { c.save(); if (col === dark) { c.translate(W * .974, H * .56); c.rotate(-Math.PI / 2); c.font = '600 30px "Courier New", monospace'; c.textAlign = 'center'; c.fillStyle = col; c.fillText(serial, 0, 0); } else { c.font = '700 25px "Courier New", monospace'; c.textAlign = 'left'; c.fillStyle = col; c.fillText(serial, x, y); } c.restore(); }
  c.font = '600 9px Figtree, sans-serif'; c.textAlign = 'left'; c.fillStyle = ink; for (const y of [21, H - 13]) c.fillText('MONEY INBOX  NOT REAL MONEY  '.repeat(16), 16, y);
  // The metal thread goes in and out of the paper, and a foil patch changes colour as it turns.
  const metal = (x, y, w, h, round) => { const s = c.createLinearGradient(x, y, x + w * .4, y + h); ['#dfe6ee', '#9fb4cf', '#e9d9ef', '#a8cdbd', '#dfe3ea'].forEach((q, i) => s.addColorStop(i / 4, q)); for (const [g, f] of [[c, s], [shine, 'rgb(255,58,255)'], [b, '#9a9a9a']]) { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, round); g.fill(); } };
  c.fillStyle = 'rgba(40,46,60,.2)'; c.fillRect(W * .365, 0, 22, H); for (let y = -20; y < H; y += 104) metal(W * .365, y, 22, 60, 2);
  metal(W * .846, H * .275, 118, 150, 59); c.save(); c.globalAlpha = .55; serif(c, 58, 900); c.textAlign = 'center'; c.fillStyle = ink; c.fillText(label.length > 4 ? code : label, W * .846 + 59, H * .275 + 95); c.restore();
  // Money that has been in a wallet has been folded.
  for (const [x, a] of [[W * .5, 1], [W * .25, .45], [W * .75, .45]]) { for (const [g, l, d] of [[c, `rgba(255,255,255,${.34 * a})`, `rgba(50,40,20,${.2 * a})`], [b, `rgba(255,255,255,${.55 * a})`, `rgba(0,0,0,${.6 * a})`]]) for (const [f, dx] of [[l, 0], [d, 4]]) { g.strokeStyle = f; g.lineWidth = 3; g.beginPath(); for (let y = 0; y <= H; y += 12) g.lineTo(x + dx + Math.sin(y / 37) * 1.6 + r() * 1.4, y); g.stroke(); } }
  const worn = c.createLinearGradient(0, 0, 0, H); worn.addColorStop(0, 'rgba(90,70,40,.22)'); worn.addColorStop(.06, 'rgba(90,70,40,0)'); worn.addColorStop(.94, 'rgba(90,70,40,0)'); worn.addColorStop(1, 'rgba(90,70,40,.22)'); c.fillStyle = worn; c.fillRect(0, 0, W, H);
  const metal_ = texture(shine); return {map: texture(c, true), bumpMap: texture(b), roughnessMap: metal_, metalnessMap: metal_, iridescenceMap: metal_};
}
/** The face of a two-colour coin, with a design of our own. */
export function coinFace(value) {
  const S = 256, c = sheet(S, S, '#d8b25a'), b = sheet(S, S, '#606060'), m = S, two = value !== 1 ? ['#d6d8dc', '#d9ad4e'] : ['#d9ad4e', '#d6d8dc'];
  c.scale(.5, .5); b.scale(.5, .5);
  const disc = (g, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(m, m, r, 0, 7); g.fill(); };
  disc(c, m, two[0]); disc(c, m * .66, two[1]); disc(b, m, '#d0d0d0'); disc(b, m * .93, '#606060'); disc(b, m * .68, '#a0a0a0'); disc(b, m * .65, '#606060');
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; for (const [g, f] of [[b, '#c8c8c8'], [c, 'rgba(60,40,10,.35)']]) { g.fillStyle = f; g.beginPath(); g.arc(m + Math.cos(a) * m * .8, m + Math.sin(a) * m * .8, 7, 0, 7); g.fill(); } }
  for (const [g, f] of [[b, '#fff'], [c, 'rgba(60,40,10,.5)']]) { g.font = '900 230px "Playfair Display", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = f; g.fillText(value, m, m - 6); }
  return {map: texture(c, true), bumpMap: texture(b)};
}
