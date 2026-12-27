import {CanvasTexture, CapsuleGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, Vector3} from 'three';
import {texture} from './art.js';
import {coinFace, note, sizeOf, split} from './money.js';
export const PW = 3.78, PH = 1.75;
const MM = .0187, NOTES = 6;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };

/** Leather grain: the creases are where two of the nearest scattered points are equally far. */
function grain() {
  const S = 384, N = 26, g = canvas(S, S), img = g.createImageData(S, S); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pts = Array.from({length: N * N}, () => [rnd(), rnd()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * N, v = y / S * N, cx = u | 0, cy = v | 0; let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[(cy + j + N) % N * N + (cx + i + N) % N], d = Math.hypot(cx + i + p[0] - u, cy + j + p[1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const k = Math.min(1, (b - a) * 3.2), c = 90 + 150 * k * k * (3 - 2 * k) - a * 30, o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = c; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = texture(g); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(4.6, 2.2); return t;
}
/** A soft, padded piece of leather with round corners. Dip lowers the middle of the top edge. */
function pad(w, h, r, puff, dip, fold = .025) {
  const g = new PlaneGeometry(1, 1, 96, 56), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) * 2, sv = Math.sign(v) * (1 - (1 - Math.abs(v)) ** 1.5), su = Math.sign(u) * (1 - (1 - Math.abs(u)) ** 1.5), y0 = sv * h / 2, over = Math.max(0, Math.abs(y0) - (h / 2 - r));
    const x = su * (w / 2 - r + Math.sqrt(Math.max(0, r * r - over * over))), y = y0 - (sv > 0 ? sv * sv * dip * Math.exp(-((x / .55) ** 2)) : 0);
    const e = Math.min(w / 2 - Math.abs(su * w / 2), h / 2 - Math.abs(y0)), roll = Math.sqrt(Math.min(1, e / .1) * (2 - Math.min(1, e / .1)));
    p.setXYZ(i, x, y, roll * .07 + puff * (1 - su ** 4) * (1 - sv ** 4) - fold * Math.exp(-((x / .06) ** 2))); uv.setXY(i, x / w + .5, y / h + .5);
  }
  g.computeVertexNormals(); return g;
}
/** Thread along the edge of a piece of leather. */
function stitches(w, h, inset, puff, top) {
  const pts = [], x = w / 2 - inset, y = h / 2 - inset, step = .105;
  for (let t = -x + .12; t < x - .1; t += step) { pts.push([t, -y, 0]); if (top) pts.push([t, y, 0]); }
  for (let t = -y + .12; t < y - .06; t += step) pts.push([-x, t, 1], [x, t, 1]);
  const m = new InstancedMesh(new CapsuleGeometry(.0125, .058, 3, 8), new MeshStandardMaterial({color: 0xd9b27c, roughness: .7}), pts.length), a = new Matrix4(), q = new Quaternion(), z = new Vector3(0, 0, 1), one = new Vector3(1, 1, 1);
  pts.forEach(([px, py, up], i) => m.setMatrixAt(i, a.compose(new Vector3(px, py, .075 + puff * (1 - (2 * px / w) ** 4) * (1 - (2 * py / h) ** 4) * 1.1), q.setFromAxisAngle(z, up ? .12 : Math.PI / 2 + .12), one))); return m;
}

export function makeWallet(code, calm) {
  const looks = {}, lookOf = value => looks[value] || (looks[value] = note(value, code));
  const g = new Group(), bump = grain(), leather = (color, more) => new MeshPhysicalMaterial({color, roughness: .52, bumpMap: bump, bumpScale: 1.5, envMapIntensity: .5, clearcoat: .18, clearcoatRoughness: .45, side: DoubleSide, ...more});
  const back = new Mesh(pad(PW, 2.2, .2, .02, 0), leather(0x32180c)); back.position.set(0, .225, -.8);
  const pocket = pad(PW, PH, .2, .1, .09), front = new Mesh(pocket, leather(0x5e2d15)); for (const m of [back, front]) { m.castShadow = m.receiveShadow = true; }
  const thread = stitches(PW, PH, .1, .1, false), rear = stitches(PW, 2.2, .1, .02, true); rear.position.copy(back.position);
  const ink = canvas(1024, 474), print = new CanvasTexture(ink.canvas); ink.scale(.64, .64); print.colorSpace = SRGBColorSpace; const stamp = new Mesh(pocket, new MeshPhysicalMaterial({map: print, transparent: true, metalness: .55, roughness: .3, emissive: 0xffffff, emissiveMap: print, emissiveIntensity: .42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2})); stamp.position.z = .003;
  g.add(back, front, thread, rear, stamp);
  const paper = value => ({...lookOf(value), color: 0xe6e2da, roughness: 1, metalness: 1, bumpScale: .9, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [200, 600], envMapIntensity: .42, side: DoubleSide});
  const sheets = {}, sheetOf = value => { const [w, h] = sizeOf(value, code), id = w + 'x' + h; if (sheets[id]) return sheets[id]; const g = new PlaneGeometry(w * MM, h * MM, 48, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 2.1 + .6) * .035 + Math.max(0, y) ** 2 * -.09 + .01 * Math.exp(-((x / .05) ** 2)) + .005 * Math.sin(x * 9 + y * 4)); } g.computeVertexNormals(); return sheets[id] = g; };
  // A small pocket for coins on the right side.
  const pouch = new Group(), flap = new Mesh(pad(1.34, .78, .12, .05, .05, 0), leather(0x673318)); flap.castShadow = flap.receiveShadow = true; pouch.add(flap, stitches(1.34, .78, .075, .05, true)); pouch.position.set(1.02, -.4, .2); g.add(pouch);
  const disc = new CylinderGeometry(.27, .27, .05, 56); disc.rotateY(Math.PI / 2).rotateX(Math.PI / 2); let coins = [];
  let notes = [], open = 0, queue = [], clock = -.7;
  const arrange = () => notes.filter(n => !n.gone).sort((a, b) => b.value - a.value).forEach((n, i, all) => { n.i = i; n.of = all.length; });
  return {g, solid: () => [back, front, flap, ...notes.map(n => n.m)],
    /** Puts in the notes for an amount, or none when it is hidden. Those that no longer fit fly out. */
    fill(amount) {
      const parts = split(amount || 0, code, NOTES), want = parts.notes; ink.clearRect(0, 0, 1600, 741); ink.fillStyle = '#f6d79a'; ink.textBaseline = 'alphabetic'; ink.font = '700 74px Figtree, sans-serif'; ink.fillText('Cash', 110, 170);
      ink.font = '500 50px Figtree, sans-serif'; ink.fillText('In your wallet', 110, 480); ink.font = '600 74px Figtree, sans-serif'; ink.fillText(code, 110, 625); const w = ink.measureText(code).width; ink.font = '700 144px Figtree, sans-serif';
      ink.fillText(amount === null ? '••••' : new Intl.NumberFormat('en-US', {minimumFractionDigits: amount % 1000 ? 2 : 0, maximumFractionDigits: 2}).format(amount / 1000), 110 + w + 26, 625, 800 - w); print.needsUpdate = true;
      for (const n of notes) { const i = n.gone ? -1 : want.indexOf(n.value); if (i >= 0) want.splice(i, 1); else n.gone = true; n.wanted = false; }
      queue = want; arrange();
      for (const m of coins) pouch.remove(m); coins = parts.coins.map((v, i) => { const f = coinFace(v), skin = new MeshStandardMaterial({...f, metalness: 1, roughness: .3, bumpScale: 2.5}), side = new MeshStandardMaterial({color: 0xd9c48a, metalness: 1, roughness: .35}), m = new Mesh(disc, [side, skin, skin]); m.position.set((i - (parts.coins.length - 1) / 2) * Math.min(.4, .9 / parts.coins.length), .42 + (i % 2) * .06, -.005 - i * .004); m.rotation.z = (i % 2 ? -.2 : .15); m.castShadow = true; pouch.add(m); return m; });
    },
    /** Brings one note to the front so that it can be seen whole, or puts it back. */
    look(n) { for (const o of notes) o.wanted = o === n && !o.wanted; },
    /** Moves the notes. Returns true while they are still moving. */
    step(dt, want) {
      // Drawing a note takes a phone a moment, so they are made one at a time.
      if (queue.length && (clock += dt) > .1) { clock = 0; const value = queue.shift(), m = new Mesh(sheetOf(value), new MeshPhysicalMaterial(paper(value))); m.castShadow = m.receiveShadow = true; g.add(m); const n = {m, value, up: calm ? 0 : 2.6, show: 0, wanted: false, gone: false}; m.userData.note = n; notes.push(n); arrange(); }
      const k = 1 - Math.exp(-6.500 * dt); let moving = queue.length > 0 || Math.abs(want - open) > .002; open += (want - open) * k;
      notes = notes.filter(n => {
        n.up += ((n.gone ? 3.4 : 0) - n.up) * (n.gone ? k * .7 : k); if (Math.abs(n.up - (n.gone ? 3.4 : 0)) > .01) moving = true;
        if (n.gone && n.up > 2.9) { g.remove(n.m); n.m.material.dispose(); return false; }
        const s = n.of > 1 ? n.i / (n.of - 1) * 2 - 1 : 0, high = (n.of - 1 - n.i) / Math.max(1, n.of - 1);
        const to = n.wanted && open > .5 ? 1 : 0; n.show += (to - n.show) * k; if (Math.abs(to - n.show) > .003) moving = true;
        const step = n.of > 4 ? .245 : .33, y = .52 + n.up + open * (1.36 + (6 - n.of) * .07 + (n.of - 1 - n.i) * step) + (high - .5) * .08, w = n.show, over = Math.sin(Math.min(1, w) * Math.PI) * .9;
        n.m.position.set(s * (.06 + open * .2) * (1 - w), y + (.75 - y) * w + over * (to ? 1 : .6), -.765 + n.i * .072 + 1.75 * w); n.m.rotation.z = -s * (.012 + open * .1) * (1 - w); n.m.rotation.x = -.05 * w; n.m.scale.setScalar(1 + w * .02); return true;
      });
      return moving;
    }};
}
