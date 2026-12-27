import {CanvasTexture, SRGBColorSpace} from 'three';
// Everything is drawn in these units, whatever size the picture itself has.
const W = 1600, H = 1009;
/** Gives the memory of a picture back once the graphics chip has its own copy. Phones have little of it. */
export function texture(g, color) {
  const t = new CanvasTexture(g.canvas); t.anisotropy = 8; if (color) t.colorSpace = SRGBColorSpace;
  t.onUpdate = () => { g.canvas.width = g.canvas.height = 1; t.onUpdate = null; }; return t;
}
const layer = (fill, wide = 1024) => { const c = document.createElement('canvas'); c.width = wide; c.height = Math.round(wide * H / W); const g = c.getContext('2d'); g.scale(c.width / W, c.height / H); g.fillStyle = fill; g.fillRect(0, 0, W, H); return g; };
const font = (g, size, weight) => { g.font = `${weight} ${size}px Figtree, system-ui, sans-serif`; };
const noise = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

/** The foil lines of each card, as paths. */
const PATTERNS = {
  rose(line) { for (let k = 0; k < 62; k++) line(i => { const a = i / 220 * Math.PI * 2, r = 150 + k * 17 + Math.sin(a * 9 + k * .22) * (14 + k * 1.3); return [1230 + Math.cos(a) * r, 470 + Math.sin(a) * r]; }, 220); },
  hills(line) { for (let k = 0; k < 46; k++) line(i => { const x = i / 120 * (W + 40) - 20; return [x, 150 + k * 25 - Math.exp(-(((x - 1120) / 330) ** 2)) * (230 - k * 3.5) - Math.sin(x / 210 + k * .09) * 26]; }, 120); },
  fan(line) { for (let k = 0; k < 120; k++) line(i => { const a = -Math.PI * (.4 + k / 120 * .72), r = 20 + i / 60 * 1800; return [1480 + Math.cos(a + Math.sin(i / 11) * .035) * r, 1060 + Math.sin(a + Math.sin(i / 11) * .035) * r]; }, 60); },
};

/** Everything that a face of a card needs: its colour, how it shines, what is raised and what glows enough to read. */
export function face(style, draw) {
  const base = layer('#000'), shine = layer('#000'), text = layer('#000'), bump = layer('#808080', draw.pattern ? 800 : 8), rnd = noise(style.seed);
  const sky = base.createLinearGradient(0, 0, W, H); style.colors.forEach((c, i) => sky.addColorStop(i / (style.colors.length - 1), c)); base.fillStyle = sky; base.fillRect(0, 0, W, H);
  // Red is foil that changes colour, green is roughness and blue is metalness. The faint streaks are the brushed metal.
  shine.fillStyle = 'rgb(0,88,255)'; shine.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 1) { const v = 72 + rnd() * 40 | 0; shine.fillStyle = `rgb(0,${v},255)`; shine.globalAlpha = .75; shine.fillRect(0, y, W, 1); }
  shine.globalAlpha = 1;
  const each = (points, n) => { for (const [g, color, width] of [[base, style.foil, 3.500], [shine, '#ff2aff', 4.300], [bump, '#9a9a9a', 3]]) { // The lines fade out towards the left, where the words are.
    const fade = g.createLinearGradient(260, 0, 1000, 0); fade.addColorStop(0, color + '10'); fade.addColorStop(1, color + 'ff');
    g.strokeStyle = fade; g.lineWidth = width; g.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = points(i); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } };
  if (draw.pattern) PATTERNS[style.pattern](each);
  const edge = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(w / 2, w / 2, W - w, H - w); }; edge(base, style.edge, 5);
  const write = (s, x, y, size, weight, align = 'left', soft = 1) => { for (const [g, c] of [[base, '#fff'], [text, `rgba(255,255,255,${soft})`], [shine, 'rgb(0,120,0)'], [bump, '#808080']]) { font(g, size, weight); g.textAlign = align; g.fillStyle = c; g.fillText(s, x, y); } font(base, size, weight); return base.measureText(s).width; };
  const chip = (x, y) => {
    const g = base.createLinearGradient(x, y, x + 190, y + 145); g.addColorStop(0, '#fbe3a4'); g.addColorStop(.5, '#d9a441'); g.addColorStop(1, '#f6d88c');
    for (const [c, f] of [[base, g], [shine, 'rgb(0,60,255)'], [bump, '#c8c8c8']]) { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, 190, 145, 26); c.fill(); }
    for (const [c, f] of [[base, '#8a6420'], [bump, '#707070']]) { c.strokeStyle = f; c.lineWidth = 4; c.beginPath(); c.roundRect(x + 62, y + 38, 66, 69, 14); for (const dy of [48, 97]) { c.moveTo(x, y + dy); c.lineTo(x + 62, y + dy); c.moveTo(x + 128, y + dy); c.lineTo(x + 190, y + dy); } c.moveTo(x + 95, y); c.lineTo(x + 95, y + 38); c.moveTo(x + 95, y + 107); c.lineTo(x + 95, y + 145); c.stroke(); }
  };
  const bar = (x, y, w, h, on) => { for (const [g, c] of [[base, on ? style.bar : 'rgba(255,255,255,.14)'], [shine, on ? 'rgb(0,60,120)' : 'rgb(0,110,255)'], [text, on ? style.bar : '#000']]) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); } };
  draw({write, chip, bar});
  const metal = texture(shine); return {map: texture(base, true), roughnessMap: metal, metalnessMap: metal, iridescenceMap: metal, emissiveMap: texture(text, true), bumpMap: texture(bump)};
}
