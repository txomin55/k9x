import * as THREE from 'three';

/*
 * How a change travels through K9X. Everything that moves in the chain is a function of the time, with no state between
 * frames, so any moment can be frozen. There is no text here: the page puts the names, from data.json.
 */

const { PI, sin, cos, min, max, floor } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LOOP = 15.2;
/** When each moment of the loop starts. Their sentences are in data.json, with the same names. */
const MOMENTS = [['request', 0], ['share', 1.9], ['mould', 4.6], ['work', 7.25], ['ask', 9.5], ['answer', 11.4], ['show', 13], ['request', 14.2]];
const STILL = 14.15;
const TOKENS = [0xef8a78, 0xf0b94a, 0xa792d6, 0x74b98f, 0xe58bb0].map((c) => new THREE.Color(c));
const tokenColor = (k) => TOKENS[((k % TOKENS.length) + TOKENS.length) % TOKENS.length];
const C = { cream: 0xfbf3e4, blue: 0x7ba6cf, line: 0xf4f8fb, press: 0xe3c39a, pressDark: 0xcda577, body: 0xa9cdbd, bodyDark: 0x86b3a1, gear: 0xfbf0dc,
  night: 0x566078, screen: 0xf7f3ea, disc: 0xd3dade, discDark: 0xb7c2c9, pipe: 0x9fb0bd, data: 0x527294, track: 0xf8f8f1, chosen: 0x46659a, steel: 0xeee6d8, plate: 0xe9eee8 };

/* ---------- Easing ---------- */

const clamp = (x) => min(1, max(0, x));
const smooth = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
/** Leans back a little before leaving, and goes a little too far before it settles. */
const travel = (x) => { x = clamp(x); const s = 0.9; return x < 0.5 ? (4 * x * x * ((s + 1) * 2 * x - s)) / 2 : ((2 * x - 2) ** 2 * ((s + 1) * (2 * x - 2) + s) + 2) / 2; };
const pop = (x) => { x = clamp(x); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; };
/** Goes up and comes back, and dies away: what a piece does when something reaches it. */
const bump = (x) => (x <= 0 || x >= 1 ? 0 : sin(x * PI * 3) * (1 - x) ** 2);

/* ---------- Shapes ---------- */

function rounded(w, h, d, r = 0.12, s = 4) {
  r = min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const n = 2 * s + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, half = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.count; i++) {
    const core = [], out = V();
    for (let a = 0; a < 3; a++) {
      const at = Math.round((p.getComponent(i, a) + 0.5) * n), low = at <= s;
      core[a] = (low ? -1 : 1) * (half[a] - r);
      out.setComponent(a, Math.tan((low ? at / s - 1 : (at - s - 1) / s) * PI / 4));
    }
    out.normalize(); g.attributes.normal.setXYZ(i, out.x, out.y, out.z);
    p.setXYZ(i, core[0] + out.x * r, core[1] + out.y * r, core[2] + out.z * r);
  }
  return g;
}
const round = (radius, h, bevel = 0.1) => {
  const at = [[0, -h / 2]];
  for (const [y, from] of [[-1, -PI / 2], [1, 0]]) for (let i = 0; i <= 5; i++) { const a = from + (i / 5) * PI / 2; at.push([radius - bevel + cos(a) * bevel, y * (h / 2 - bevel) + sin(a) * bevel]); }
  at.push([0, h / 2]);
  return new THREE.LatheGeometry(at.map(([x, y]) => new THREE.Vector2(x, y)), 40);
};
function gear(radius, teeth, depth) {
  const parts = [[round(radius, depth, 0.07).rotateX(PI / 2), C.gear]];
  for (let i = 0; i < teeth; i++) parts.push([rounded(radius * 0.34, radius * 0.42, depth * 0.9, 0.05, 2).translate(0, radius * 1.08, 0).rotateZ((i / teeth) * 2 * PI), C.gear]);
  return join(parts);
}
/** Several shapes in one, each with its colour, so that they are drawn in one go. */
function join(parts) {
  const position = [], normal = [], color = [];
  for (const [shape, tint] of parts) {
    const g = shape.index ? shape.toNonIndexed() : shape, c = new THREE.Color(tint);
    for (const n of g.attributes.position.array) position.push(n);
    for (const n of g.attributes.normal.array) normal.push(n);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries({ position, normal, color })) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return g;
}
const box = (w, h, d, x, y, z, r) => rounded(w, h, d, r).translate(x, y + h / 2, z);

/* ---------- Scene ---------- */

export function createScene({ canvas, reducedMotion, onFrame, onPick }) {

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(16, 1, 10, 200);
scene.add(new THREE.HemisphereLight(0xf2f6f6, 0xf0e2d0, 2.35));
const sun = new THREE.DirectionalLight(0xffe6c4, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 5; sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const painted = new THREE.MeshLambertMaterial({ vertexColors: true });
const plain = (color) => new THREE.MeshLambertMaterial({ color });
function mesh(geometry, material = painted, parent = scene) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true; parent.add(m);
  return m;
}

const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-PI / 2), new THREE.ShadowMaterial({ color: 0x51647a, opacity: 0.2 }));
floorShadow.receiveShadow = true; floorShadow.position.y = 0.012; floorShadow.renderOrder = 2;
scene.add(floorShadow);

const pieces = {
  request: { size: [1.9, 0.9, 1.9], front: 1.05 },
  contract: { size: [2.2, 2.7, 1.8], front: 1.15 },
  archetype: { size: [2.1, 3.2, 1.9], front: 1.05 },
  backend: { size: [2.7, 2.5, 2], front: 1.15 },
  frontend: { size: [1.8, 3.1, 0.9], front: 0.5 },
  database: { size: [2.2, 1.9, 2.2], front: 1.1 },
  etl: { size: [1.4, 4.2, 1.4], front: 0.7 },
};
const touchable = [];
for (const [id, piece] of Object.entries(pieces)) {
  piece.group = new THREE.Group(); scene.add(piece.group);
  const [w, h, d] = piece.size;
  const area = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshBasicMaterial());
  area.visible = false; area.userData.id = id; piece.group.add(area); touchable.push(area);
}
const into = (id, geometry, material) => mesh(geometry, material, pieces[id].group);

// Request: only a tray, where the token waits
into('request', join([[round(0.98, 0.16, 0.07).translate(0, 0.08, 0), C.cream]]));

// Contract: a blueprint. What is drawn on it is what it does: one thing that becomes two
const sheet = into('contract', join([
  [box(2.2, 2.45, 0.14, 0, 0.14, 0, 0.07), C.blue],
  [box(0.5, 0.14, 0.7, -0.75, 0, 0, 0.06), C.cream], [box(0.5, 0.14, 0.7, 0.75, 0, 0, 0.06), C.cream],
  [box(2.34, 0.15, 0.22, 0, 2.5, 0, 0.07), C.cream],
]));
const drawing = new THREE.MeshBasicMaterial({ color: C.line });
into('contract', join([
  [box(0.46, 0.46, 0.05, 0, 1.78, 0.08, 0.02), 0xffffff],
  [box(0.05, 0.3, 0.04, 0, 1.45, 0.08, 0.015), 0xffffff], [box(1.1, 0.05, 0.04, 0, 1.43, 0.08, 0.015), 0xffffff],
  ...[-0.525, 0.525].flatMap((x) => [[box(0.05, 0.25, 0.04, x, 1.2, 0.08, 0.015), 0xffffff], [box(0.46, 0.46, 0.05, x, 0.78, 0.08, 0.02), 0xffffff]]),
]), drawing);

// Archetype: a screw press. Its posts are behind what passes, one at each side, so that the whole of it is seen from the front
into('archetype', join([
  [box(2.1, 0.2, 1.9, 0, 0, -0.1, 0.09), C.pressDark],
  ...[-0.86, 0.86].flatMap((x) => [[round(0.13, 2.2, 0.03).translate(x, 1.2, -0.72), C.steel], [round(0.22, 0.14, 0.05).translate(x, 0.26, -0.72), C.pressDark]]),
  [box(2.16, 0.42, 1.16, 0, 2.02, -0.42, 0.16), C.press], [round(0.3, 0.14, 0.05).translate(0, 2.48, 0), C.pressDark],
]));
const head = into('archetype', join([
  [box(1.24, 0.3, 1.14, 0, 0.16, 0, 0.1), C.pressDark], [box(1.04, 0.2, 0.98, 0, 0, 0, 0.05), C.steel],
  [round(0.13, 1.62, 0.03).translate(0, 1.25, 0), C.steel],
]));
const handle = mesh(join([
  [round(0.19, 0.24, 0.06), C.pressDark], [round(0.07, 1.5, 0.03).rotateZ(PI / 2), C.steel],
  ...[-0.76, 0.76].map((x) => [new THREE.SphereGeometry(0.17, 20, 14).translate(x, 0, 0), C.pressDark]),
]), painted, head);
handle.position.y = 2;

// Backend: a machine with an entrance on top, and gears
into('backend', join([
  [box(2.6, 1.95, 1.6, 0, 0.1, 0, 0.24), C.body], [box(2.7, 0.24, 1.72, 0, 0, 0, 0.1), C.bodyDark],
  [box(1.4, 0.24, 1.2, 0, 1.95, 0, 0.1), C.bodyDark], [box(1.08, 0.05, 0.9, 0, 2.16, 0, 0.02), 0x5f8a7b],
]));
const gears = [[-0.46, 0.98, 0.52, 10, 1], [0.6, 1.36, 0.34, 7, -10 / 7], [0.62, 0.62, 0.28, 6, 10 / 6]].map(([x, y, r, teeth, ratio]) => {
  const g = into('backend', gear(r, teeth, 0.2)); g.position.set(x, y, 0.9); g.userData.ratio = ratio;
  return g;
});
const hub = into('backend', round(0.22, 0.14, 0.05).rotateX(PI / 2), plain(C.bodyDark)); hub.position.set(-0.46, 0.98, 1.02);

// Frontend: a phone. Each feature stays on it as a card
const phone = new THREE.Group(); phone.rotation.x = -0.13; pieces.frontend.group.add(phone);
into('frontend', join([[box(1.3, 0.14, 0.8, 0, 0, -0.05, 0.06), C.cream]]));
mesh(join([[box(1.62, 2.9, 0.24, 0, 0.1, 0, 0.11), C.night], [box(1.38, 2.6, 0.06, 0, 0.25, 0.11, 0.02), C.screen]]), painted, phone);
const cardShape = rounded(1.14, 0.66, 0.12, 0.05);
const cards = [0, 1, 2, 3].map(() => mesh(cardShape, plain(0xffffff), phone));
const slot = (n) => 2.42 - n * 0.76;

// Database: not one of the repositories, so it has no colour. Its top is open
into('database', join([
  ...[0, 1, 2].map((i) => [round(1, 0.46, 0.1).translate(0, 0.26 + i * 0.5, 0), C.disc]),
  [round(0.94, 1.3, 0.05).translate(0, 0.7, 0), C.discDark],
  [new THREE.TorusGeometry(0.72, 0.09, 12, 40).rotateX(PI / 2).translate(0, 1.5, 0), C.disc], [round(0.7, 0.04, 0.01).translate(0, 1.5, 0), 0x8d9ba6],
]));

// ETL: a pipe that is seen through, from the floor to above the database
into('etl', join([[box(1.3, 0.4, 1.3, 0, 0, 0, 0.14), C.pipe], [round(0.58, 0.2, 0.06).translate(0, 0.46, 0), C.cream]]));
const glass = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false });
const pipe = new THREE.Group(); pieces.etl.group.add(pipe);
// What the ETL gives is always one of the same three things, like the pieces of a board game: a dog, a competition or a judge
const BEAT = 1.1, KINDS = [
  join([
    [box(0.62, 0.3, 0.3, -0.04, -0.12, 0, 0.12), C.data], ...[-0.27, 0.19].map((x) => [box(0.14, 0.44, 0.28, x, -0.5, 0, 0.05), C.data]),
    [rounded(0.22, 0.46, 0.28, 0.1).rotateZ(-0.35).translate(0.24, 0.17, 0), C.data], [box(0.34, 0.27, 0.3, 0.31, 0.22, 0, 0.11), C.data], [box(0.26, 0.15, 0.22, 0.48, 0.22, 0, 0.06), C.data],
    [rounded(0.13, 0.28, 0.3, 0.05).rotateZ(0.3).translate(0.19, 0.49, 0), C.data], [rounded(0.11, 0.38, 0.12, 0.05).rotateZ(0.6).translate(-0.43, 0.26, 0), C.data],
  ]),
  join([
    [round(0.27, 0.16, 0.05).translate(0, -0.42, 0), C.data], [round(0.08, 0.36, 0.03).translate(0, -0.2, 0), C.data],
    [new THREE.LatheGeometry([[0.05, -0.12], [0.24, -0.02], [0.34, 0.2], [0.37, 0.48], [0.3, 0.48], [0.2, 0.3], [0, 0.26]].map(([x, y]) => new THREE.Vector2(x, y)), 28), C.data],
    ...[-0.38, 0.38].map((x) => [new THREE.TorusGeometry(0.15, 0.05, 10, 24).translate(x, 0.22, 0), C.data]),
  ]),
  join([
    [new THREE.SphereGeometry(0.24, 24, 16).translate(0, 0.27, 0), C.data], [rounded(0.86, 0.48, 0.4, 0.19).translate(0, -0.26, 0), C.data], [round(0.1, 0.2, 0.03).translate(0, 0.02, 0), C.data],
    ...[-1, 1].map((x) => [new THREE.ConeGeometry(0.13, 0.22, 4).rotateY(PI / 4).rotateZ(x * PI / 2).translate(x * 0.1, -0.1, 0.23), C.cream]),
  ]),
].map((shape) => {
  const m = new THREE.InstancedMesh(shape, painted, 30);
  m.frustumCulled = false; scene.add(m); // no shadow: it would fall far from the pipe, and look like something else
  return m;
});

// The lanes of the ETL: each source sends its own shape through its own transformer, and what comes out is always the same
// three kinds of piece. They are in the order of the federations in data.json. A transformer is a body, a part that moves, and how it moves:
// `to` is where that part goes and comes back from, `spin` what it turns around each axis, and `times` how often it does it.
const ball = (r, x, y, z) => new THREE.SphereGeometry(r, 18, 12).translate(x, y, z);
const wheel = (r, h, x, y, z) => round(r, h, 0.05).rotateZ(PI / 2).translate(x, y, z);
const ngon = (r, h, n) => new THREE.CylinderGeometry(r, r, h, n);
const ENTERS = {
  ball: () => ball(0.36, 0, 0, 0), cone: () => new THREE.ConeGeometry(0.38, 0.72, 24), can: () => round(0.3, 0.7, 0.06), gem: () => new THREE.OctahedronGeometry(0.44),
  hexagon: () => ngon(0.4, 0.4, 6), ring: () => new THREE.TorusGeometry(0.28, 0.13, 12, 24).rotateX(PI / 2.6), bar: () => rounded(0.86, 0.28, 0.28, 0.1, 2), wedge: () => ngon(0.44, 0.44, 3),
  cross: () => join([[rounded(0.8, 0.28, 0.28, 0.08, 2), 0xffffff], [rounded(0.28, 0.28, 0.8, 0.08, 2), 0xffffff]]), coin: () => round(0.42, 0.2, 0.08),
  pyramid: () => new THREE.ConeGeometry(0.46, 0.66, 4), dome: () => new THREE.SphereGeometry(0.42, 20, 10, 0, 2 * PI, 0, PI / 2).translate(0, -0.15, 0),
};
const BODIES = {
  gate: () => [box(0.14, 1.3, 0.3, -0.42, 0, 0, 0.05), box(0.14, 1.3, 0.3, 0.42, 0, 0, 0.05), box(1, 0.2, 0.36, 0, 1.2, 0, 0.06)],
  cheeks: () => [box(0.14, 0.9, 0.6, -0.43, 0, 0, 0.06), box(0.14, 0.9, 0.6, 0.43, 0, 0, 0.06)],
  tower: () => [box(0.9, 0.85, 0.8, 0, 0, 0, 0.1)],
  drum: () => [round(0.46, 0.7, 0.08).translate(0, 0.35, 0)],
  tray: () => [box(1, 0.3, 0.9, 0, 0, 0, 0.1)],
  hill: () => [new THREE.SphereGeometry(0.5, 24, 12, 0, 2 * PI, 0, PI / 2).scale(1, 1.3, 1)],
};
const LANES = [
  { enters: 'ball', body: 'gate', part: () => [box(0.66, 0.36, 0.6, 0, 0.75, 0, 0.08)], to: { y: -0.5 }, times: 1 }, // presses
  { enters: 'cone', body: 'cheeks', part: () => [wheel(0.4, 0.66, 0, 0, 0), ...[0, 1, 2, 3].map((i) => box(0.6, 0.14, 0.14, 0, 0.33, 0, 0.03).rotateX(i * PI / 2))], at: 0.62, spin: { x: 2 } }, // rolls
  { enters: 'can', body: 'tray', part: () => [new THREE.CylinderGeometry(0.52, 0.52, 0.1, 28, 1, false, 0, PI).rotateZ(PI / 2).rotateX(PI / 2).translate(0, 1.15, 0)], to: { y: -0.5 }, times: 3 }, // cuts
  { enters: 'gem', body: 'tower', part: () => [box(0.42, 0.1, 0.7, -0.24, 0, 0, 0.03).rotateZ(0.5).translate(-0.08, 1.02, 0), box(0.42, 0.1, 0.7, 0.24, 0, 0, 0.03).rotateZ(-0.5).translate(0.08, 1.02, 0)], to: { y: -0.22, sx: -0.45 }, times: 2 }, // folds
  { enters: 'hexagon', body: 'drum', part: () => [gear(0.36, 7, 0.2).rotateX(PI / 2).translate(0, 0.84, 0)], spin: { y: 1 } }, // turns
  { enters: 'ring', body: 'tray', part: () => [box(0.2, 0.62, 0.62, -0.2, 0.28, 0, 0.06), box(0.2, 0.62, 0.62, 0.2, 0.28, 0, 0.06), wheel(0.1, 0.5, 0, 0.6, 0)], to: { sx: 0.7 }, times: 1 }, // stretches
  { enters: 'bar', body: 'cheeks', part: () => [box(0.8, 0.12, 0.8, 0, 0.72, 0, 0.04), ...[-0.24, 0, 0.24].map((x) => box(0.06, 0.24, 0.7, x, 0.82, 0, 0.02))], to: { x: 0.16 }, times: 4 }, // sieves
  { enters: 'wedge', body: 'hill', part: () => [round(0.07, 0.6, 0.02).translate(0, 0.9, 0), ball(0.2, 0, 1.25, 0)], to: { y: -0.34 }, times: 3 }, // pumps
  { enters: 'cross', body: 'gate', part: () => [new THREE.ConeGeometry(0.3, 0.8, 6).rotateX(PI).translate(0, 0.72, 0)], to: { y: -0.3 }, spin: { y: 2 }, times: 1 }, // drills
  { enters: 'coin', body: 'drum', part: () => [0, 1, 2].map((i) => round(0.4 - i * 0.05, 0.2, 0.08).translate(0, 0.1 + i * 0.2, 0)), at: 0.7, to: { sy: -0.65 }, times: 2 }, // squeezes
  { enters: 'pyramid', body: 'tower', part: () => [box(0.16, 0.9, 0.16, 0, 0, 0, 0.05), box(0.56, 0.3, 0.32, 0, 0.8, 0, 0.08)], at: 0.62, to: { rz: 0.9 }, times: 2 }, // hammers
  { enters: 'dome', body: 'hill', part: () => [new THREE.TorusGeometry(0.42, 0.08, 10, 28).rotateX(PI / 2).translate(0, 0.75, 0), new THREE.TorusGeometry(0.42, 0.08, 10, 28).translate(0, 0.75, 0)], spin: { y: 1 } }, // whirls
].map((lane, i) => {
  const hue = (i / 12 + 0.02) % 1, tint = (sat, light) => new THREE.Color().setHSL(hue, sat, light, THREE.SRGBColorSpace);
  const group = new THREE.Group(); scene.add(group);
  mesh(join(BODIES[lane.body]().map((g) => [g, tint(0.2, 0.74)])), painted, group);
  const part = mesh(join(lane.part().map((g) => [g, tint(0.26, 0.6)])), painted, group);
  return { ...lane, group, part, item: mesh(ENTERS[lane.enters](), plain(tint(0.42, 0.64))) };
});
const plate = new THREE.Group(); scene.add(plate);
const combArea = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
combArea.visible = false; combArea.userData.id = 'etl'; scene.add(combArea); touchable.push(combArea);

// What travels
const tile = rounded(0.96, 0.3, 0.96, 0.12).translate(0, 0.15, 0);
const stub = join([[box(0.92, 0.42, 0.92, 0, 0, 0, 0.09), 0xffffff], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [round(0.17, 0.26, 0.05).translate(x * 0.23, 0.5, z * 0.23), 0xffffff])]);
const token = mesh(tile, plain(0xffffff)), copyBack = mesh(tile, plain(0xffffff)), copyFront = mesh(tile, plain(0xffffff));
const stubs = mesh(stub, new THREE.MeshLambertMaterial({ vertexColors: true }));
// The question of the frontend and the answer of the backend stand up, so that they are read from far away
const bubble = join([[rounded(1.16, 0.94, 0.24, 0.12), 0xffffff], [rounded(0.3, 0.3, 0.2, 0.05).rotateZ(PI / 4).translate(-0.26, -0.44, 0), 0xffffff]]);
const said = (parts) => {
  const g = new THREE.Group(); scene.add(g); mesh(bubble, plain(C.night), g);
  mesh(join(parts), painted, g).position.set(0, 0.02, 0.13);
  return g;
};
const question = said([
  [new THREE.TorusGeometry(0.15, 0.052, 10, 24, PI * 1.5).rotateZ(-PI / 2).translate(0, 0.13, 0), C.cream],
  [new THREE.SphereGeometry(0.052, 12, 10).translate(-0.15, 0.13, 0), C.cream],
  [rounded(0.104, 0.16, 0.1, 0.04, 2).translate(0, -0.08, 0), C.cream], [new THREE.SphereGeometry(0.068, 14, 10).translate(0, -0.27, 0), C.cream],
]);
const answer = said([
  [rounded(0.13, 0.32, 0.1, 0.05, 2).rotateZ(PI / 4).translate(-0.17, -0.07, 0), C.cream],
  [rounded(0.13, 0.62, 0.1, 0.05, 2).rotateZ(-PI / 4).translate(0.12, 0.035, 0), C.cream],
]);
const pulse = mesh(new THREE.SphereGeometry(0.25, 24, 16), plain(0xffffff));

// Around the piece that is chosen
const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: C.chosen }));
ring.position.y = 0.03; ring.visible = false; scene.add(ring);

/* ---------- Layout ---------- */

const LAYOUTS = {
  wide: {
    at: { request: [-9.1, 0], contract: [-5.7, 0], archetype: [-1.3, -3.4], backend: [2.6, -3.4], frontend: [0.3, 4], database: [6.7, -3.4], etl: [9.5, -3.4] },
    turn: { contract: 0.8, archetype: 0, frontend: 0.12 }, forward: V(1, 0, 0),
    label: { backend: [0.75, 0], etl: [-1.85, 7.65] }, pipe: { top: 3.95, mouth: 2.95, bend: 0.75 },
    comb: { lanes: 12, x: 4.95, pitch: 0.49, front: 3.5, back: 0.1, size: 0.44 },
    piece: 0.68, inPipe: 6, pitch: 0.6, look: [0.45, 0.7, -0.1], half: [11.5, 5],
  },
  tall: {
    at: { request: [0, -9.6], contract: [0, -5.4], archetype: [-2.8, -0.4], backend: [-2.8, 4.4], frontend: [2.8, 4.4], database: [-0.7, 9.8], etl: [3.1, 9.8] },
    turn: { contract: 0, archetype: 0, frontend: 0 }, forward: V(0, 0, 1),
    label: { request: [2, -1.2], contract: [2.2, -1.3], archetype: [2.45, -1.2], backend: [0.75, 0], database: [-2.3, -0.2], etl: [-5.7, 2.4] }, pipe: { top: 3.3, mouth: 2.4, bend: 0.75 },
    comb: { lanes: 4, x: -1.1, pitch: 1.3, front: 14, back: 11.75, size: 0.72 },
    piece: 0.8, inPipe: 5, pitch: 0.82, look: [0, 0.4, 3.7], half: [4.7, 10.1],
  },
};
let layout, paths, tracks, routes;

/** A path on the floor that leaves and arrives in the given directions. */
const path = (from, leave, to, arrive, pull = 0.45) => {
  const reach = from.distanceTo(to) * pull;
  return new THREE.CubicBezierCurve3(from, from.clone().addScaledVector(leave, reach), to.clone().addScaledVector(arrive, -reach), to);
};
function ribbon(curve, width = 0.17) {
  const points = curve.getSpacedPoints(48), position = [], index = [];
  points.forEach((p, i) => {
    const q = curve.getTangentAt(i / 48);
    position.push(p.x - q.z * width, 0.006, p.z + q.x * width, p.x + q.z * width, 0.006, p.z - q.x * width);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

function arrange(next) {
  layout = next;
  const at = (id) => V(layout.at[id][0], 0, layout.at[id][1]);
  for (const [id, { group }] of Object.entries(pieces)) { group.position.copy(at(id)); group.rotation.y = layout.turn[id] ?? 0; }
  const f = layout.forward, wide = layout === LAYOUTS.wide, side = V(f.z, 0, -f.x); // side: towards the backend's branch when wide
  const aside = side.clone().multiplyScalar(wide ? 0.62 : -0.62);
  const out = at('contract').addScaledVector(f, 0.1), right = V(1, 0, 0), down = V(0, 0, 1);
  paths = {
    in: path(at('request'), f, at('contract').addScaledVector(f, -0.05), f),
    back: path(out.clone().add(aside), f, at('archetype'), f),
    front: path(out.clone().sub(aside), f, wide ? at('frontend').add(V(-1.5, 0, 0.1)) : at('frontend').add(V(0, 0, -2.7)), f),
    stubs: path(at('archetype'), f, at('backend').addScaledVector(f, wide ? -2 : -1.9), f),
    data: wide ? path(at('backend').add(V(1.2, 0, 0)), right, at('database').add(V(-1.15, 0, 0)), right) : path(at('backend').add(V(-0.95, 0, 0.6)), down, at('database').add(V(-1.05, 0, 0)), right, 0.6),
    ask: wide ? path(at('frontend').add(V(0.7, 0, 0.1)), right, at('backend').add(V(-0.55, 0, 0.8)), V(0, 0, -1), 0.6) : path(at('frontend'), V(-1, 0, 0), at('backend'), V(-1, 0, 0)),
  };
  tracks?.traverse((o) => o.geometry?.dispose()); tracks?.removeFromParent();
  tracks = new THREE.Group(); scene.add(tracks);
  // The tracks also cover what is not travelled on the floor: the fork under the contract, and the last step of each branch
  const fork = at('contract').addScaledVector(f, -1.3), end = (p, to) => new THREE.LineCurve3(p.getPointAt(1), to);
  const joints = {
    back: path(fork, f, paths.back.v0, f), front: path(fork, f, paths.front.v0, f), stubs: end(paths.stubs, at('backend')), data: end(paths.data, at('database')),
    screen: end(paths.front, at('frontend').setZ(paths.front.v3.z + (wide ? 0 : 2.5))),
  };
  // What lights up with each connection of data.json. The one of the ETL is its pipe
  routes = {
    'contract-archetype': [paths.back, joints.back], 'archetype-backend': [paths.stubs, joints.stubs], 'contract-frontend': [paths.front, joints.front, joints.screen],
    'frontend-backend': [paths.ask], 'backend-database': [paths.data, joints.data], 'etl-database': [],
  };
  for (const p of [...Object.values(paths), ...Object.values(joints)]) tracks.add(new THREE.Mesh(ribbon(p), new THREE.MeshBasicMaterial({ color: C.track, side: THREE.DoubleSide })));

  // The lanes of the ETL, on one plate: they are one thing. They join in a belt that goes to the pipe
  const { lanes, x: x0, pitch, front, back, size } = layout.comb, last = x0 + pitch * (lanes - 1), base = at('etl'), pad = pitch * 0.35 + 0.25;
  const strip = (x1, z1, x2, z2, w) => tracks.add(new THREE.Mesh(ribbon(new THREE.LineCurve3(V(x1, 0, z1), V(x2, 0, z2)), w).translate(0, 0.004, 0), new THREE.MeshBasicMaterial({ color: C.track, side: THREE.DoubleSide })));
  for (let i = 0; i < lanes; i++) strip(x0 + i * pitch, front, x0 + i * pitch, back, 0.05 + size * 0.06);
  strip(x0 - 0.12, back, max(last, base.x) + 0.12, back, 0.15); strip(base.x, back, base.x, base.z, 0.15);
  plate.traverse((o) => o.geometry?.dispose()); plate.clear();
  const outline = (grow) => {
    const [l, r, t, b, q] = [x0 - pad - grow, max(last, base.x) + pad + grow, back - 0.45 - grow, front + 0.5 + grow, 0.4 + grow], shape = new THREE.Shape();
    shape.moveTo(l + q, -t); shape.lineTo(r - q, -t); shape.quadraticCurveTo(r, -t, r, -t - q); shape.lineTo(r, -b + q); shape.quadraticCurveTo(r, -b, r - q, -b);
    shape.lineTo(l + q, -b); shape.quadraticCurveTo(l, -b, l, -b + q); shape.lineTo(l, -t - q); shape.quadraticCurveTo(l, -t, l + q, -t);
    return new THREE.ShapeGeometry(shape).rotateX(-PI / 2);
  };
  plate.add(new THREE.Mesh(outline(0.08), new THREE.MeshBasicMaterial({ color: C.chosen })), new THREE.Mesh(outline(0), new THREE.MeshBasicMaterial({ color: C.plate })));
  plate.children[0].position.y = 0.002; plate.children[1].position.y = 0.004;
  combArea.scale.set(last - x0 + 2 * pad, 0.9, front - back + 1); combArea.position.set((x0 + last) / 2, 0.45, (front + back) / 2);
  for (const { group } of LANES) group.scale.setScalar(size);

  // The pipe, seen from the ETL
  pipe.children.forEach((o) => o.geometry.dispose()); pipe.clear();
  const far = layout.at.database[0] - layout.at.etl[0], { top, mouth, bend } = layout.pipe;
  const line = new THREE.CurvePath();
  line.add(new THREE.LineCurve3(V(0, 0.5, 0), V(0, top - bend, 0)));
  line.add(new THREE.QuadraticBezierCurve3(V(0, top - bend, 0), V(0, top, 0), V(-bend, top, 0)));
  line.add(new THREE.LineCurve3(V(-bend, top, 0), V(far + bend, top, 0)));
  line.add(new THREE.QuadraticBezierCurve3(V(far + bend, top, 0), V(far, top, 0), V(far, top - bend, 0)));
  line.add(new THREE.LineCurve3(V(far, top - bend, 0), V(far, mouth, 0)));
  paths.pipe = line;
  mesh(new THREE.TubeGeometry(line, 90, 0.47, 24), glass, pipe).castShadow = false;
  mesh(join([[round(0.58, 0.2, 0.06).translate(far, mouth, 0), C.cream]]), painted, pipe);
}

/* ---------- What is seen ---------- */

// The page says which part of the canvas is free, and the chain, or what is chosen, is fitted into it
let width = 1, height = 1, inset = [0, 0, 0, 0], seen = null, target = null;
function whole() { return [...layout.look, ...layout.half]; }
function around(ids) {
  const s = sin(layout.pitch), c = cos(layout.pitch), xs = [], us = [];
  const areas = ids.map((id) => [pieces[id].size, pieces[id].group.position]);
  if (ids.length === 1 && ids[0] === 'etl') areas.push([combArea.scale.toArray(), combArea.position]);
  for (const [[w, h, d], { x, z }] of areas) {
    xs.push(x - w / 2, x + w / 2); us.push(h * c - (z - d / 2) * s, -(z + d / 2 + 1.7) * s);
  }
  const [left, right, low, high] = [min(...xs), max(...xs), min(...us), max(...us)];
  return [(left + right) / 2, 0, -(low + high) / 2 / s, max(3.2, (right - left) / 2 + 0.5), max(2.4, (high - low) / 2 + 0.35)];
}
function look(at) {
  const [x, y, z, halfW, halfH, top, right, bottom, left] = at, w = max(40, width - left - right), h = max(40, height - top - bottom);
  const lens = Math.tan(camera.fov * PI / 360), to = V(x, y, z), far = max(halfW / lens / (w / h), halfH / lens);
  camera.aspect = w / h; camera.near = max(1, far - 30); camera.far = far + 40;
  camera.position.copy(to).add(V(0, sin(layout.pitch) * far, cos(layout.pitch) * far)); camera.lookAt(to);
  camera.setViewOffset(w, h, -left, -top, width, height); camera.updateMatrixWorld();
}
/** Where the view has to go. It goes there little by little, unless the page has changed its size or nothing may move. */
function aim(now) {
  const ids = !chosen ? null : chosen.piece ? [chosen.piece] : chosen.ends;
  target = [...(ids && layout === LAYOUTS.tall ? around(ids) : whole()), ...inset];
  if (now || !seen || reducedMotion.matches) seen = target;
  dirty = true;
}
function resize() {
  const next = tall ? LAYOUTS.tall : LAYOUTS.wide;
  width = innerWidth; height = innerHeight;
  if (next !== layout) {
    arrange(next); light();
    const [x, y, z] = layout.look, reach = 16;
    sun.target.position.set(x, y, z); sun.position.set(x - 9, y + 19, z + 17);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 }); sun.shadow.camera.updateProjectionMatrix();
  }
  renderer.setPixelRatio(min(devicePixelRatio, 2)); renderer.setSize(width, height);
}

/* ---------- The flow ---------- */

const flat = new THREE.Color(C.line), asked = new THREE.Color(C.night), dim = new THREE.Color(0xe4e2dc), hubRest = new THREE.Color(C.bodyDark);
function place(object, curve, s, { y = 0.03, size = 1 } = {}) {
  const at = clamp(s), way = curve.getTangentAt(at);
  object.position.copy(curve.getPointAt(at)).addScaledVector(way, (s - at) * curve.getLength()); object.position.y = y;
  object.rotation.set(0, Math.atan2(-way.z, way.x), 0);
  object.scale.setScalar(max(size, 1e-3)); object.visible = size > 0.01;
}
/** Jumps from one point to another, and may shrink on the way. */
function jump(object, from, to, x, height, size = 1) {
  const e = smooth(x);
  object.position.lerpVectors(from, to, e); object.position.y += sin(e * PI) * height; object.scale.setScalar(size); object.visible = true;
}

/** Each lane works in its turn, so only two or three do at the same time. With fewer lanes than sources, the sources take turns in them. */
const IN = 0.75, WORK = 0.7, OUT = 0.65, BELT = 2;
let names = []; // which source is in each lane, for the page
function poseLanes(time, still, block, base) {
  const { lanes, x: x0, pitch, front, back, size } = layout.comb, cycle = lanes * BEAT, middle = front - (front - back) * 0.48;
  for (const { group, item } of LANES) group.visible = item.visible = false;
  names = [];
  for (let i = 0; i < lanes; i++) {
    const x = x0 + i * pitch, along = base.x - x, length = Math.abs(along) + back - base.z;
    const slot = (i * (lanes === 12 ? 5 : 3)) % lanes, local = time - slot * BEAT + length / BELT + IN + WORK + OUT + 20 * cycle;
    const turn = floor(local / cycle), t = local - turn * cycle;
    const groups = LANES.length / lanes, source = still ? i : (turn % groups) * lanes + i;
    const lane = LANES[source], { group, part, item, to = {}, spin = {} } = lane;
    // When they take turns, a source grows at the start of its own and leaves at the end
    const swaps = groups > 1 && !still, here = swaps ? min(smooth(t / 0.3), 1 - smooth((t - cycle + 0.3) / 0.3)) : 1;
    names.push({ source, here, x, z: front + 0.64 });
    group.visible = true; group.position.set(x, 0.02, middle); group.scale.setScalar(size * max(here, 1e-3));
    const work = clamp((t - IN) / WORK), push = work > 0 && work < 1 ? (1 - cos(work * 2 * PI * (lane.times ?? 1))) / 2 : 0;
    part.position.set((to.x ?? 0) * push, (lane.at ?? 0) + (to.y ?? 0) * push, 0);
    part.rotation.set((spin.x ?? 0) * smooth(work) * 2 * PI, (spin.y ?? 0) * smooth(work) * 2 * PI, (to.rz ?? 0) * push);
    part.scale.set(1 + (to.sx ?? 0) * push, 1 + (to.sy ?? 0) * push, 1);
    // Its shape goes in, and the next one is already waiting
    const next = t > IN + WORK && !swaps, size1 = next ? pop((t - IN - WORK) / 0.4) : (swaps ? pop(t / 0.3) : 1) * (1 - smooth((t - IN) / WORK * 2));
    item.visible = size1 > 0.01; item.scale.setScalar(size * 1.05 * max(1e-3, size1));
    item.position.set(x, 0.05 + size * 0.46, front - 0.1 + (middle - front + 0.1) * (next ? 0 : smooth(t / IN)));
    // What comes out, and the one before if it is still on the belt
    for (const before of [0, 1, 2]) {
      const age = t + before * cycle, beat = slot + (turn - before - 20) * lanes;
      const out = age - IN - WORK * 0.6, gone = age - IN - WORK - OUT;
      if (out < 0 || gone > length / BELT) continue;
      const way = max(0, gone) * BELT, side = min(way, Math.abs(along));
      const grown = smooth(gone / 0.4 + 1);
      block(V(x + Math.sign(along) * side, 0.12 + 0.36 * layout.piece * (0.6 + 0.4 * grown), gone < 0 ? middle + (back - middle) * smooth(out / (WORK * 0.4 + OUT)) : back - (way - side)), min(1, out * 5, (length - way) * 2) * (0.6 + 0.4 * grown), beat);
    }
  }
}

function pose(time, still) {
  const k = floor(time / LOOP), t = time - k * LOOP, on = (a, b) => (t - a) / (b - a);
  const color = tokenColor(k);
  const { group: g } = pieces.frontend;
  for (const m of [copyBack, copyFront, stubs]) { m.material.color.copy(color); m.visible = false; }

  // The request. The next one is already waiting when a loop ends
  const waiting = t > 14.2;
  token.material.color.copy(waiting ? tokenColor(k + 1) : color);
  if (waiting) place(token, paths.in, 0, { y: 0.17 + (1 - smooth(on(14.2, 14.7))) * 0.9, size: pop(on(14.2, 14.7)) });
  else place(token, paths.in, travel(on(0.4, 2.1)), { y: 0.17 - 0.12 * smooth(on(0.7, 1.2)), size: 1 - smooth(on(1.85, 2.15)) });

  // The contract reads it, and two come out at the same time
  const read = smooth(on(1.8, 2.15)) * (1 - smooth(on(2.9, 3.6)));
  drawing.color.copy(flat).lerp(color, read);
  sheet.parent.userData.bump = bump(on(1.95, 2.9)) * 0.05;
  if (t > 2.35 && t < 5.4) for (const [m, curve] of [[copyBack, paths.back], [copyFront, paths.front]]) {
    const first = 1.45 / curve.getLength();
    place(m, curve, first * pop(on(2.35, 2.85)) + (1 - first) * travel(on(3.15, 4.6)), { size: pop(on(2.35, 2.8)) });
  }

  // The copy of the frontend: the phone keeps the place of the feature
  const place0 = g.localToWorld(phone.position.clone().add(V(0, slot(0), 0.35)));
  if (t > 4.6) { jump(copyFront, paths.front.getPointAt(1), place0, on(4.6, 5.15), layout === LAYOUTS.wide ? 0.7 : 2.2, 1 - 0.55 * smooth(on(4.7, 5.15))); copyFront.rotation.x = smooth(on(4.6, 5.1)) * PI / 2; copyFront.visible = t < 5.15; }
  const push = smooth(on(4.85, 5.15)), fill = clamp(on(13, 13.25));
  cards.forEach((card, n) => {
    const at = n === 0 ? 0 : n - 1 + push;
    card.position.set(0, slot(at), 0.17);
    const size = n === 0 ? pop(on(5.05, 5.4)) * (t > 5.05) * (1 + bump(on(13, 13.8)) * 0.16) : n === 3 ? 1 - push : 1;
    card.scale.setScalar(max(size, 1e-3)); card.visible = size > 0.01;
    card.material.color.copy(n === 0 ? dim : tokenColor(k - n)); if (n === 0) card.material.color.lerp(color, 0.16 + 0.84 * fill);
  });
  g.userData.bump = bump(on(13, 13.8)) * 0.05;

  // The mould: flat goes in, and it comes out with a shape
  const press = smooth(on(4.7, 5.05)) * (1 - smooth(on(5.4, 5.85)));
  head.position.y = 1.36 - press * 0.72 + bump(on(5.85, 6.3)) * 0.05;
  handle.rotation.y = 0.35 - press * PI * 1.5;
  pieces.archetype.group.userData.bump = -bump(on(5.03, 5.5)) * 0.05;
  if (t > 4.6) { copyBack.position.y = 0.17; copyBack.visible = t < 5.1; copyBack.scale.set(1 + press * 0.1, 1 - press * 0.25, 1 + press * 0.1); }
  if (t >= 5.1 && t < 7.35) {
    place(stubs, paths.stubs, travel(on(6, 6.85)), { y: 0.17 - 0.14 * smooth(on(6.2, 6.5)) });
    stubs.scale.y = 0.35 + 0.65 * pop(on(5.4, 5.85));
    if (t > 6.85) { const top = pieces.backend.group.position.clone().setY(1.5); jump(stubs, paths.stubs.getPointAt(1), top, on(6.85, 7.3), 1.9, 1 - 0.15 * smooth(on(6.9, 7.3))); }
  }

  // The backend works, and talks with the database
  const busy = smooth(on(7.25, 7.6)) * (1 - smooth(on(9, 9.6)));
  const turn = time * 0.25 + (k + smooth(on(7.2, 9.6))) * PI * 2.4;
  gears.forEach((m, i) => { m.rotation.z = -turn * m.userData.ratio + [0, 0.2, 0.32][i]; });
  hub.material.color.copy(hubRest).lerp(color, smooth(on(7.25, 7.5)) * (1 - smooth(on(14.2, 14.8))));
  pieces.backend.group.userData.bump = bump(on(7.25, 7.9)) * 0.06 + busy * sin(time * 26) * 0.004 + bump(on(11.05, 11.6)) * 0.04;
  pieces.database.group.userData.bump = bump(on(8.35, 8.85)) * 0.06;

  // What goes and comes back: with the database first, and then between the phone and the backend
  pulse.visible = question.visible = answer.visible = false;
  for (const [a, b, back] of [[7.7, 8.4, 0], [8.5, 9.2, 1]]) if (t > a && t < b) {
    const s = smooth(on(a, b)); place(pulse, paths.data, back ? 1 - s : s, { y: 0.3 }); pulse.material.color.copy(color);
  }
  answer.children[0].material.color.copy(color).multiplyScalar(0.82); // darker, so that its mark is seen
  const talk = (object, s) => { place(object, paths.ask, s, { y: 0.72, size: min(1, pop(s * 6), pop((1 - s) * 6)) }); object.rotation.set(-0.3, 0, 0); };
  if (t > 9.6 && t < 11.2) talk(question, smooth(on(9.6, 11.2)));
  if (t > 11.5 && t < 13.1) talk(answer, 1 - smooth(on(11.5, 13.1)));

  if (still) { // The whole chain in one frame
    place(token, paths.in, 0, { y: 0.17 });
    place(copyBack, paths.back, 0.42); place(copyFront, paths.front, 0.36);
    place(stubs, paths.stubs, 0.62);
    place(pulse, paths.data, 0.5, { y: 0.27 }); pulse.material.color.copy(color);
    talk(question, 0.3); talk(answer, 0.58);
  }

  // The ETL does not know about any of this: it only depends on the clock
  const m = new THREE.Matrix4(), from = pieces.etl.group.position, count = [0, 0, 0], towardsUs = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75 * layout.pitch, 0, 0));
  // The beat in which a piece goes into the pipe says which of the three it is, also while it is still in its lane
  const block = (p, size, beat) => {
    const kind = (((beat + floor(beat / layout.comb.lanes)) % 3) + 3) % 3;
    KINDS[kind].setMatrixAt(count[kind]++, m.compose(p, towardsUs, V(1, 1, 1).multiplyScalar(max(1e-3, size * layout.piece))));
  };
  for (let i = 0; i < layout.inPipe; i++) {
    const beat = floor(time / BEAT) - i, u = (time - beat * BEAT) / (BEAT * layout.inPipe), inside = min(1, u / 0.9), fall = max(0, (u - 0.9) / 0.1);
    const p = paths.pipe.getPointAt(inside).add(from); p.y -= fall * (0.35 + 0.65 * fall) * 1.6;
    block(p, min(1, u * 9), beat);
  }
  poseLanes(time, still, block, from);
  KINDS.forEach((kind, i) => { kind.count = count[i]; kind.instanceMatrix.needsUpdate = true; });
}

/* ---------- What is chosen ---------- */

let chosen = null, lit = null, tall = false, dirty = true;
function light() {
  lit?.traverse((o) => o.geometry?.dispose()); lit?.removeFromParent();
  lit = new THREE.Group(); scene.add(lit);
  for (const p of routes[chosen?.connection] ?? []) {
    const m = new THREE.Mesh(ribbon(p, 0.2), new THREE.MeshBasicMaterial({ color: C.chosen, side: THREE.DoubleSide }));
    m.position.y = 0.014; lit.add(m);
  }
  const pipeLit = chosen?.connection === 'etl-database';
  glass.color.set(pipeLit ? C.chosen : 0xffffff); glass.opacity = 0.4;
  ring.visible = Boolean(chosen?.piece) && chosen.piece !== 'etl';
  plate.children[0].visible = chosen?.piece === 'etl';
  if (ring.visible) {
    const { group, size } = pieces[chosen.piece];
    ring.position.x = group.position.x; ring.position.z = group.position.z; ring.scale.setScalar(max(size[0], size[2]) * 0.74);
  }
}
const onScreen = (p) => { p.project(camera); return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height }; };
/** Where the page puts the name of a piece, under it. */
function labelAt(id) {
  const [dx, dz] = layout.label[id] ?? [0, 0], { group, front } = pieces[id];
  return onScreen(V(group.position.x + dx, 0, group.position.z + front + dz));
}
/** Where the page says what travels along a connection. */
function middleOf(id) {
  const below = id === 'frontend-backend' && layout === LAYOUTS.tall; // between two pieces that are close: it goes under the track
  return onScreen(id === 'etl-database' ? paths.pipe.getPointAt(0.55).add(pieces.etl.group.position).add(V(0, 1.1, 0)) : routes[id][0].getPointAt(below ? 0.47 : 0.6).setY(0.3).add(V(0, 0, below ? 1.3 : 0)));
}
const ray = new THREE.Raycaster();
const under = (e) => { ray.setFromCamera(new THREE.Vector2(e.clientX / width * 2 - 1, 1 - e.clientY / height * 2), camera); return ray.intersectObjects(touchable)[0]?.object.userData.id ?? null; };
canvas.addEventListener('click', (e) => onPick(under(e)));
canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = under(e) ? 'pointer' : ''; });

/* ---------- Run ---------- */

let time = 0, last = null, paused = false;
function frame(now) {
  const step = last === null ? 0 : min(0.1, (now - last) / 1000), still = reducedMotion.matches, moving = seen !== target;
  last = now;
  if (!paused && !still) time += step;
  else if (!dirty && !moving) return;
  dirty = false;
  if (moving) {
    const near = 1 - Math.exp(-step * 7);
    seen = seen.map((v, i) => v + (target[i] - v) * near);
    if (seen.every((v, i) => Math.abs(v - target[i]) < 0.004 * (i < 5 ? 1 : 50))) seen = target;
  }
  look(seen);
  pose(still ? STILL : time, still);
  for (const [id, { group }] of Object.entries(pieces)) {
    const b = group.userData.bump ?? 0, size = id === chosen?.piece ? 1.06 : 1;
    group.scale.set(size * (1 - b * 0.6), size * (1 + b), size * (1 - b * 0.6));
  }
  renderer.render(scene, camera);
  const t = time % LOOP;
  onFrame({ moment: still ? null : MOMENTS.findLast(([, from]) => t >= from)[0], labelAt, middleOf, names: names.map(({ source, here, x, z }) => ({ source, here, ...onScreen(V(x, 0, z)) })) });
}
reducedMotion.addEventListener('change', () => aim(true));

return {
  /** The size of the window, the form of the chain, and what the page covers of it: top, right, bottom and left. */
  fit(isTall, covered, now) {
    const changed = innerWidth !== width || innerHeight !== height || isTall !== tall || !layout;
    tall = isTall; inset = covered;
    if (changed) resize();
    aim(changed || now);
  },
  /** { piece }, or { connection, ends }, or null. */
  choose(what) { chosen = what; light(); aim(); },
  pause(value) { paused = value; },
  seek(seconds) { time = seconds; dirty = true; },
  sleep(value) { last = null; dirty = true; renderer.setAnimationLoop(value ? null : frame); },
};
}
