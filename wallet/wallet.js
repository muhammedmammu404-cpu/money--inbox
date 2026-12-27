import {ACESFilmicToneMapping, BackSide, BoxGeometry, Color, DirectionalLight, Euler, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Shape, ShapeGeometry, Vector2, Vector3, WebGLRenderer} from 'three';
import {face} from './art.js';
import {makeWallet} from './cash.js';
const CW = 3.2, CH = 2.018, R = .15, THICK = .035, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A dark photo studio: long strip lights that slide over the metal when a card turns. */
function studio(gl) {
  const s = new Scene(), box = new BoxGeometry(), add = (w, h, d, x, y, z, c, power, roll = 0) => { const m = new Mesh(box, new MeshBasicMaterial({color: new Color(c).multiplyScalar(power)})); m.scale.set(w, h, d); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(roll); s.add(m); };
  s.add(new Mesh(new BoxGeometry(30, 30, 30), new MeshBasicMaterial({color: 0x262d40, side: BackSide})));
  add(1.6, 13, .1, -7, 3, 8, 0xffffff, 13); add(.5, 13, .1, -3.6, 4, 10, 0xffffff, 9); add(14, 2.6, .1, 0, 11, 5, 0xeaf0ff, 7);
  add(1.6, 11, .1, 9, 0, 6, 0xc4d8ff, 11); add(2, 12, .1, 11, 0, -1, 0xffffff, 6); add(2, 12, .1, -11, 0, 0, 0xffffff, 6); add(12, 1, .1, 2, -9, 7, 0xffd9a8, 3.500); add(.6, 16, .1, -2.300, 1, 12, 0xffffff, 5, -.42); add(.18, 16, .1, -1.1, 1, 12, 0xffffff, 4, -.42); add(5, 9, .1, 5.500, 3, 12, 0x8fa3d8, .8);
  const p = new PMREMGenerator(gl), t = p.fromScene(s, .012).texture; p.dispose(); return t;
}
function outline(inset = 0) {
  const w = CW / 2 - inset, h = CH / 2 - inset, r = R - inset, s = new Shape();
  s.moveTo(-w + r, -h).lineTo(w - r, -h).absarc(w - r, -h + r, r, -Math.PI / 2, 0).lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2).lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI).lineTo(-w, -h + r).absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const SLOTS = [[0, -.62, .35], [0, .1, -.35], [0, .74, -1.05], [0, 1.3, -1.8]];

/**
 * Metal cards in a stack, with a leather wallet behind them. The front card turns with a finger or the mouse, and flips over.
 * When the wallet is chosen, the cards slide into it and its banknotes come out.
 * Changed is told which card is in front. Failed is called when this phone can't show it well.
 */
window.Wallet3D = function (canvas, {cards: list, cash, code, changed, failed}) {
  const gl = new WebGLRenderer({canvas, alpha: true, antialias: true});
  gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(28, 1, 1, 30); scene.environment = studio(gl); camera.position.set(0, .4, 9.3); camera.lookAt(0, .3, 0);
  const key = new DirectionalLight(0xffffff, 1.1); key.position.set(-2, 5, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 7; key.shadow.bias = -.002; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, {left: -3.2, right: 3.2, top: 3.6, bottom: -3.2, near: 1, far: 14}); scene.add(key);
  const body = new ExtrudeGeometry(outline(.012), {depth: THICK, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 4, curveSegments: 20}); body.translate(0, 0, -THICK / 2);
  const flat = new ShapeGeometry(outline(.01), 20), uv = flat.attributes.uv, pos = flat.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / CW + .5, pos.getY(i) / CH + .5);
  const clear = m => { for (const k of ['map', 'roughnessMap', 'emissiveMap', 'bumpMap']) m[k].dispose(); m.dispose(); };
  let level = 0; const plain = m => { if (level > 1) { m.clearcoat = 0; m.iridescence = 0; m.needsUpdate = true; } };
  const cards = list.map((c, id) => {
    const g = new Group(), rim = new Mesh(body, new MeshStandardMaterial({color: c.style.rim, metalness: 1, roughness: .2})); rim.castShadow = true;
    const skin = draw => new MeshPhysicalMaterial({...face(c.style, draw), metalness: 1, roughness: 1, bumpScale: 1.1, emissive: 0xffffff, emissiveIntensity: .8, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 520], clearcoat: .55, clearcoatRoughness: .12, envMapIntensity: 1.25});
    const front = new Mesh(flat, skin(c.front)), back = new Mesh(flat); back.visible = false; for (const f of [front, back]) f.receiveShadow = true; front.position.z = THICK / 2 + .0135; back.position.z = -THICK / 2 - .0135; back.rotation.y = Math.PI;
    g.add(rim, front, back); g.userData.id = id; scene.add(g);
    return {g, p: new Vector3(0, -4 - id, 0), v: new Vector3(), ry: calm ? 0 : -1.3, back, turnable() { if (!back.visible) { back.material = skin(c.back); back.visible = true; plain(back.material); wake(); } }, vy: 0, rx: -.5, flipped: false, via: null, delay: calm ? 0 : .12 * (list.length - 1 - id)};
  });
  const W = cards.length, purse = makeWallet(code, calm); purse.fill(cash); scene.add(purse.g); purse.g.traverse(o => { o.userData.id = W; });
  const bag = {g: purse.g, p: new Vector3(0, 2.6, -2.4), v: new Vector3(), ry: 0, vy: 0, rx: -.1, open: true, via: null, delay: 0}, room = new Vector3(), pose = new Euler();
  let order = [...cards.map((_, i) => i), W], dead = false, steady = 0, spent = 0, frame = 0, last = 0, held = null, look = new Vector2(), aim = new Vector2(), rest = performance.now() + 9000;
  const hit = new Raycaster(), target = new Vector3();
  function draw(now) {
    frame = 0; if (dead || !canvas.isConnected) { last = 0; return; }
    const took = last ? now - last : 0, dt = Math.min(.034, took / 1000 || .016); last = now;
    // Look at how long a frame takes. A slow phone gets fewer dots first, then plainer metal, and at last the flat view.
    if (took && took < 900 && ++steady > 10) { spent += took; if (steady === 50 || spent > 1500 && steady > 16) { const each = spent / (steady - 10); steady = spent = 0; if (!window.Wallet3D.patient && each > (level > 1 ? 70 : 30)) { if (++level > 2) { dead = true; failed(); return; } if (level === 2) { gl.shadowMap.enabled = false; scene.traverse(o => { for (const m of [].concat(o.material || [])) { if (m.isMeshPhysicalMaterial) { m.clearcoat = 0; m.iridescence = 0; } m.needsUpdate = true; } }); } size(); } } }
    let moving = held || now < rest; look.lerp(aim, 1 - Math.pow(.002, dt));
    if (look.distanceTo(aim) > .002) moving = true;
    const inside = order[0] === W, calmDown = Math.min(1, Math.max(0, (rest - now) / 1500)), breathe = calm ? 0 : Math.sin(now / 1500) * .11 * calmDown;
    // The wallet: in front when it is chosen, or behind all the cards.
    const spring = (c, pull, damp) => { c.v.addScaledVector(target.clone().sub(c.p), pull * dt).multiplyScalar(Math.exp(-damp * dt)); c.p.addScaledVector(c.v, dt); if (c.v.length() > .004) moving = true; };
    if (inside) target.set(0, -1.12, .1); else target.set(0, .56 + W * .3, -2.1);
    spring(bag, 60, 12); if (!held || !inside) bag.ry += (0 - bag.ry) * (1 - Math.exp(-7 * dt)); if (Math.abs(bag.ry) > .002) moving = true;
    const amountB = inside ? 1 : .28; bag.rx += (-.1 - bag.rx) * (1 - Math.exp(-6 * dt)); bag.g.position.copy(bag.p); bag.g.rotation.set(bag.rx - look.y * .22 * amountB, bag.ry + look.x * .36 * amountB + (inside ? breathe : 0), 0);
    if (purse.step(dt, inside && bag.open ? 1 : 0)) moving = true;
    order.filter(id => id !== W).forEach((id, k) => {
      const c = cards[id], front = !inside && k === 0;
      if ((c.delay -= dt) > 0) { moving = true; return; }
      if (inside) target.copy(room.set(0, .24 + k * .32, -.1 - k * .1).applyEuler(bag.g.rotation)).add(bag.p); else target.fromArray(SLOTS[Math.min(k, 3)]);
      if (c.via) { target.copy(c.via); if (c.p.distanceTo(c.via) < .4) c.via = null; moving = true; }
      if (front && !calm) target.y += Math.sin(now / 1100) * .02 * calmDown;
      // A card that is turned sideways needs room, so it comes forward and the others step back.
      const wide = inside ? 0 : Math.abs(Math.sin(cards[order[0]].ry)); if (!inside) target.z += front ? wide * 1.35 : -wide * .55;
      spring(c, c.via ? 90 : inside ? 95 : 75, c.via ? 14 : 13);
      if (!(front && held)) { const goal = c.flipped ? Math.PI : 0, off = angle(goal - c.ry); c.vy += off * 48 * dt; c.vy *= Math.exp(-7.500 * dt); c.ry += c.vy * dt; if (Math.abs(off) > .002 || Math.abs(c.vy) > .01) moving = true; }
      const amount = front ? 1 : .28; c.rx += ((front ? -.1 : -.16) - c.rx) * (1 - Math.exp(-6 * dt)); c.g.position.copy(c.p);
      if (inside && !c.via) { pose.copy(bag.g.rotation); c.g.rotation.set(pose.x, pose.y + c.ry, 0); return; }
      if (front) c.g.position.z = Math.max(c.p.z, SLOTS[0][2] + Math.abs(Math.sin(c.ry)) * 1.3);
      c.g.rotation.set(c.rx - look.y * .3 * amount - (c.via ? .25 : 0), c.ry + look.x * .42 * amount + (front ? breathe : 0), -look.x * .03 * amount);
    });
    gl.render(scene, camera); if (moving) wake(); else last = 0;
  }
  function wake() { if (!frame && !dead) frame = requestAnimationFrame(draw); }
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; gl.setPixelRatio(Math.min([2, 1.4, 1][Math.min(2, level)], devicePixelRatio)); gl.setSize(w, h, false); camera.aspect = w / h; const wide = 4.1; camera.fov = 2 * Math.atan(Math.max(W > 3 ? 6.3 : 5.6, wide / camera.aspect) / 2 / 9.3) * 180 / Math.PI; camera.updateProjectionMatrix(); wake(); }
  const watch = new ResizeObserver(size); watch.observe(canvas); size(); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) { dead = true; failed(true); } });
  const point = e => { const b = canvas.getBoundingClientRect(); return new Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
  const top = () => order[0] === W ? bag : cards[order[0]];
  function pick(id) {
    if (id === order[0]) return;
    const was = order[0] === W; top().flipped = false;
    if (id === W) { bag.open = true; order = [W, ...order.filter(i => i !== W)]; if (!calm) order.slice(1).forEach((i, k) => { cards[i].flipped = false; cards[i].via = new Vector3(0, 1.9 + k * .25, -.05 - k * .12); cards[i].delay = k * .07; }); }
    else {
      order = [id, ...order.filter(i => i !== id && i !== W), W];
      if (!calm) { if (was) order.slice(1, -1).forEach((i, k) => { cards[i].via = new Vector3(0, 2, -.4 - k * .4); }); cards[id].via = new Vector3(0, 2.7, .5); cards[id].vy += 2; }
    }
    rest = performance.now() + 5000; changed(id, false); wake();
  }
  function flip() { const c = top(); if (c === bag) { bag.open = !bag.open; wake(); return; } c.turnable(); c.flipped = !c.flipped; c.vy += c.flipped ? 4 : -4; rest = performance.now() + 5000; changed(order[0], c.flipped); wake(); }
  canvas.addEventListener('pointerdown', e => { held = {x: e.clientX, from: e.clientX, y: e.clientY, far: 0, speed: 0, t: performance.now()}; canvas.setPointerCapture(e.pointerId); if (top().turnable) top().turnable(); wake(); });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || held) aim.copy(point(e)).multiplyScalar(held ? .5 : 1);
    if (held) { const dx = e.clientX - held.x, t = performance.now(); held.far = Math.max(held.far, Math.hypot(e.clientX - held.from, e.clientY - held.y)); held.speed = dx * .011 / Math.max(.008, (t - held.t) / 1000); held.t = t; held.x = e.clientX; top().ry += dx * .011; if (top() === bag) bag.ry = Math.max(-.75, Math.min(.75, bag.ry)); }
    wake();
  });
  const drop = e => {
    if (!held) return; const h = held; held = null; if (e.pointerType !== 'mouse') aim.set(0, 0);
    if (h.far < 7 && e.type === 'pointerup') { hit.setFromCamera(point(e), camera); const got = hit.intersectObjects([...cards.map(c => c.g), ...purse.solid()])[0]; if (got) { const o = got.object; if (o.userData.note && order[0] === W) { purse.look(o.userData.note); rest = performance.now() + 4000; wake(); return; } const id = o.userData.id === undefined ? o.parent.userData.id : o.userData.id; id === order[0] ? flip() : pick(id); } }
    else if (top() !== bag) { const c = top(); c.vy = Math.max(-9, Math.min(9, h.speed)); const end = angle(c.ry + c.vy * .16); c.flipped = Math.abs(end) > Math.PI / 2; changed(order[0], c.flipped); }
    rest = performance.now() + 4000; wake();
  };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop); canvas.addEventListener('pointerleave', () => { aim.set(0, 0); wake(); });
  // On a phone, tilting it moves the light over the cards.
  let flat0 = null; const tilted = e => { if (e.gamma === null || held) return; if (!flat0) flat0 = [e.gamma, e.beta]; flat0[0] += (e.gamma - flat0[0]) * .01; flat0[1] += (e.beta - flat0[1]) * .01; const x = Math.max(-1, Math.min(1, (e.gamma - flat0[0]) / 22)), y = Math.max(-1, Math.min(1, (flat0[1] - e.beta) / 22)); if (Math.hypot(x - aim.x, y - aim.y) > .02) { aim.set(x, y); wake(); } };
  addEventListener('deviceorientation', tilted);
  return {pick, flip,
    fill(amount) { purse.fill(amount); rest = performance.now() + 4000; wake(); },
    /** Draws a card again after its numbers change. */
    redraw(id, front, back) { list[id].front = front; list[id].back = back; const c = cards[id], sides = [[c.g.children[1], front], [c.back, back]]; for (const [m, draw] of sides) if (m.visible) { const next = face(list[id].style, draw); for (const k of ['map', 'roughnessMap', 'emissiveMap', 'bumpMap']) m.material[k].dispose(); Object.assign(m.material, next); } wake(); },
    stop() { dead = true; watch.disconnect(); removeEventListener('deviceorientation', tilted); for (const c of cards) { clear(c.g.children[1].material); if (c.back.visible) clear(c.back.material); } gl.dispose(); gl.forceContextLoss(); }};
};
