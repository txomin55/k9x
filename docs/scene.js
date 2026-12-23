// The 3D scene. It has no text of its own: what it says comes from data.json, through app.js.
//
// One town of blocks, seen from a corner. Each repository is a building, k9x-etl is a plane, and what goes from
// one to another is carried along the streets by dogs. Everything is a box, and everything is drawn here.
//
// Units: a dog is about 2.5 high and the town is 30 wide. y is up, the camera looks from +x +z, and so the faces
// that are seen are the ones that look at +x and +z. Dogs, vehicles and bitmaps are drawn looking at +z.

import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const { sin, cos, PI, min, max, abs, floor, hypot } = Math;
const clamp = (v, a = 0, b = 1) => min(max(v, a), b);
const smooth = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const random = (i) => { const v = sin(i * 127.1 + 3.7) * 43758.5453; return v - floor(v); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

const C = {
  ink: 0x17120f, white: 0xfffaf0, black: 0x34313d, grey: 0xb9b6bd, steel: 0x7d8796,
  red: 0xe8382d, blue: 0x2f74e8, navy: 0x2b4a9b, yellow: 0xffd43a, pink: 0xff8fa3, mint: 0x6fdcae, glass: 0x9fe6f7,
  gold: 0xf2a93b, cream: 0xffe2ae, brown: 0x7a4524, dark: 0x3b241b, brick: 0xee8152,
  grass: 0x8fd14f, earth: 0xa8683b, stone: 0x8d8a94, street: 0xe9d8b4, curb: 0xfff3d6,
};

// ---------------------------------------------------------------- Comic look

const LIGHT = v3(0.06, 0.8, 0.58).normalize();
const shared = { uInk: { value: 0.04 }, uLight: { value: LIGHT } };
/** Half of the side of the town. */
const HALF = 15;

/** How the faces are painted: size of the blocks, how much their shade changes, the line between them, and their layout. */
const PLAIN = 0, BRICKS = 1, BOARDS = 2, SCREEN = 3;
const flat = { cell: 1, vary: 0 };
const fur = { cell: 0.13, vary: 0.045 };
const cloth = { cell: 0.2, vary: 0.025 };
const blocks = { cell: 0.5, vary: 0.06 };
const tiles = { cell: 1, vary: 0.05, seam: 0.16 };
const bricks = { cell: 0.3, vary: 0.1, seam: 0.2, layout: BRICKS };
const boards = { cell: 0.42, vary: 0.05, seam: 0.2, layout: BOARDS };
const lit = { layout: SCREEN };

/** Flat colours: each face has one tone, and its blocks are a bit lighter or darker. */
const paint = new THREE.ShaderMaterial({
  uniforms: shared,
  vertexShader: `
    attribute vec3 aColor, aLocal, aFace;
    attribute vec4 aTexture;
    varying vec3 vColor, vLocal, vFace;
    varying vec4 vTexture;
    varying float vLight;
    uniform vec3 uLight;
    void main() {
      vColor = aColor; vLocal = aLocal; vFace = aFace; vTexture = aTexture;
      vLight = dot(normalize(mat3(modelMatrix) * normal), uLight);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vColor, vLocal, vFace;
    varying vec4 vTexture;
    varying float vLight;
    float hash(vec3 p) {
      p = fract(p * vec3(0.1031, 0.1130, 0.0973) + 0.17);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    void main() {
      vec3 color = vColor;
      float layout_ = floor(vTexture.w + 0.5);
      if (layout_ < 2.5) {
        vec3 size = vec3(vTexture.x);
        vec3 p = vLocal;
        if (layout_ > 1.5) size.xz = vec3(60.0).xz;
        else if (layout_ > 0.5) {
          size.xz *= 2.0;
          p.xz += mod(floor(p.y / size.y), 2.0) * vTexture.x;
        }
        vec3 q = p / size + 40.0;
        float pixel = max(length(fwidth(vLocal)), 0.0001);
        float seen = smoothstep(1.5, 5.0, vTexture.x / pixel);
        float tone = (hash(floor(q)) - 0.5) * 2.0 * vTexture.y;
        color *= 1.0 + tone * mix(0.5, 1.0, seen);
        vec3 edge = (0.5 - abs(fract(q) - 0.5)) * size + step(0.5, vFace) * 9.0;
        float near = min(edge.x, min(edge.y, edge.z));
        color *= 1.0 - vTexture.z * seen * (1.0 - smoothstep(0.018, 0.018 + pixel, near));
        // The shade goes to violet, not to grey
        float shade = clamp((0.86 - vLight) / 1.15, 0.0, 1.0);
        color *= mix(vec3(1.0), vec3(0.48, 0.36, 0.58), shade);
      }
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }`,
});

/**
 * The black line: the same boxes, a bit fatter and inside out. `aLine.y` pushes it away from the camera, so that
 * boxes that touch look like one body instead of having a line between them.
 */
const ink = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ...shared, uColor: { value: new THREE.Color(C.ink) } },
  vertexShader: `
    attribute vec3 aOut;
    attribute vec2 aLine;
    uniform float uInk;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      world.xyz += mat3(modelMatrix) * aOut * uInk * aLine.x;
      vec4 seen = viewMatrix * world;
      seen.xyz *= 1.0 + aLine.y / length(seen.xyz);
      gl_Position = projectionMatrix * seen;
      if (aLine.x == 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 uColor;
    void main() {
      gl_FragColor = vec4(uColor, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** The shadow: the same boxes, flattened on the ground. The stencil keeps it even where several overlap. */
const shadow = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  uniforms: shared,
  vertexShader: `
    uniform vec3 uLight;
    varying vec2 vGround;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      world.xz -= uLight.xz / uLight.y * max(world.y, 0.0);
      world.y = 0.09;
      vGround = world.xz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    varying vec2 vGround;
    void main() {
      if (max(abs(vGround.x), abs(vGround.y)) > ${HALF.toFixed(1)}) discard;
      gl_FragColor = vec4(0.10, 0.05, 0.20, 0.30);
    }`,
});

// ---------------------------------------------------------------- Boxes

const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];

/** A drawing made of boxes, which ends up as a single geometry. */
class Drawing {
  constructor() {
    this.data = { position: [], normal: [], aOut: [], aColor: [], aLocal: [], aFace: [], aTexture: [], aLine: [] };
    this.index = [];
    this.matrix = new THREE.Matrix4();
    this.scale = 1;
  }

  /** Draws inside a place of its own: moved, turned and scaled. */
  in(at, turn, draw, scale = 1) {
    const [matrix, before] = [this.matrix, this.scale];
    const place = new THREE.Matrix4().compose(v3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), v3(scale, scale, scale));
    this.matrix = matrix.clone().multiply(place);
    this.scale = before * scale;
    draw(this);
    Object.assign(this, { matrix, scale: before });
    return this;
  }

  /** A box. x and z are its centre, and y is its base. `line` 0 leaves it without outline. */
  box(w, h, d, color, x = 0, y = 0, z = 0, { cell = 1, vary = 0, seam = 0, layout = PLAIN, line = 1, merge = 0.16, turn } = {}) {
    if (turn) return this.in([x, y + h / 2, z], turn, () => this.box(w, h, d, color, 0, -h / 2, 0, { cell, vary, seam, layout, line, merge }));
    const half = [w / 2, h / 2, d / 2];
    const middle = [x, y + h / 2, z];
    const paintColor = new THREE.Color(color).toArray();
    const straight = new THREE.Matrix3().setFromMatrix4(this.matrix);
    const { data } = this;
    for (const [axis, side] of FACES) {
      const first = data.position.length / 3;
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const normal = [0, 0, 0];
      normal[axis] = side;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const corner = [0, 0, 0];
        corner[axis] = side; corner[u] = a; corner[v] = b;
        const p = corner.map((s, i) => middle[i] + s * half[i]);
        data.aLocal.push(...p.map((n, i) => (n - normal[i] * 0.02)));
        data.position.push(...v3(...p).applyMatrix4(this.matrix).toArray());
        data.normal.push(...v3(...normal).applyMatrix3(straight).normalize().toArray());
        data.aOut.push(...v3(...corner).applyMatrix3(straight).normalize().multiplyScalar(1.73).toArray());
        data.aFace.push(...normal.map(abs));
        data.aColor.push(...paintColor);
        data.aTexture.push(cell, vary, seam, layout);
        data.aLine.push(line, merge * this.scale);
      }
      const f = first;
      this.index.push(...(side > 0 ? [f, f + 1, f + 2, f, f + 2, f + 3] : [f, f + 2, f + 1, f, f + 3, f + 2]));
    }
    return this;
  }

  /** A thin bar between two points. */
  bar(a, b, thick, color, options) {
    const [from, to] = [v3(...a), v3(...b)];
    const way = to.clone().sub(from);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), way.clone().normalize()), 'YXZ');
    return this.in(a, [turn.x, turn.y, turn.z], () => this.box(thick, way.length(), thick, color, 0, 0, 0, options));
  }

  /** A drawing of square pixels that looks at +z, with its base in the middle at x, y. */
  bitmap(rows, palette, pixel, x, y, z, deep = 0.05, options = { line: 0 }) {
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const color = palette[row[c]];
        if (color === undefined) continue;
        // Pixels of the same colour that go together are a single box
        let n = 1;
        while (row[c + n] === row[c]) n++;
        this.box(pixel * n, pixel, deep, color, x + (c + n / 2 - row.length / 2) * pixel, y + (rows.length - 1 - r) * pixel, z, options);
        c += n - 1;
      }
    });
    return this;
  }

  build({ casts = true, outline = true } = {}) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(this.data)) {
      const size = name === 'aTexture' ? 4 : name === 'aLine' ? 2 : 3;
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    }
    geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(geometry, paint);
    if (outline) mesh.add(new THREE.Mesh(geometry, ink));
    if (casts) {
      const dark = new THREE.Mesh(geometry, shadow);
      // It falls away from the boxes, so their own size does not say whether it is seen
      dark.frustumCulled = false;
      dark.renderOrder = 2;
      mesh.add(dark);
    }
    return mesh;
  }
}

const draw = (paintIt, options) => { const d = new Drawing(); paintIt(d); return d.build(options); };

// ---------------------------------------------------------------- DNA

const RUNGS = [C.yellow, C.white, C.mint, C.pink];

/** Two strands of cubes that turn around each other, going up. */
function dna(d, { steps = 14, rise = 0.32, radius = 0.85, cube = 0.42, turn = 0.45, rung = 2 } = {}) {
  for (let i = 0; i < steps; i++) {
    const a = i * turn;
    const [x, z] = [cos(a) * radius, sin(a) * radius];
    if (i % rung === 1) {
      d.box(radius * 2, cube * 0.42, cube * 0.42, RUNGS[floor(i / rung) % 4], 0, i * rise + cube * 0.3, 0, { turn: [0, -a, 0] });
    }
    d.box(cube, cube, cube, C.red, x, i * rise, z, { turn: [0, -a, 0], merge: 0.1 });
    d.box(cube, cube, cube, C.blue, -x, i * rise, -z, { turn: [0, -a, 0], merge: 0.1 });
  }
}

/** The mark of the ones that are born with the DNA. */
const MARK = ['r...b', '.r.b.', '..y..', '.b.r.', 'b...r', '.b.r.', '..y..', '.r.b.', 'r...b'];
const MARK_COLORS = { r: C.red, b: C.blue, y: C.gold };

// ---------------------------------------------------------------- Dogs

/**
 * A dog of blocks, on two legs and looking at +z. All of them come from here, so what changes is only this:
 *   size, coat, belly, muzzle, ear (colours), ears (flop, up, half), tail (up, curl, bushy)
 *   head, body, arm, leg: its proportions; build 'strong' for the wide chest
 *   blaze, patch, spots, beard, mark: what is painted on it
 *   brow, brows, look, tongue: its expression
 *   wear: coat, glasses, cap, whistle, backpack, helmet, scarf, jacket, bow, board, band
 *   pose: how much each part is turned
 * With `whole`, it is a single piece that cannot be moved by parts, for the ones that are only seen from far away.
 */
function dog({
  size = 1.1, coat = C.gold, belly = C.white, muzzle = belly, ear = coat, paw = coat, ears = 'flop', tail = 'up', tailTip,
  head = [1.3, 1.12, 1.08], body = [0.96, 0.96, 0.66], arm = [0.32, 0.86], leg = [0.4, 0.56], strong = false,
  blaze, patch, spots, beard, mark, brow = 0, brows = C.dark, eye = 0.3, look = 0, tongue = true, wear = [], pose = {}, whole = false,
}) {
  const has = (thing) => wear.includes(thing);
  const [hw, hh, hd] = head;
  const [bw, bh, bd] = body;
  const [aw, al] = arm;
  const [lw, lh] = leg;
  const top = lh + bh;
  const sleeve = has('coat') ? C.white : has('jacket') ? C.navy : null;
  const root = new THREE.Group();
  const parts = {};
  const all = whole && new Drawing();

  function part(name, at, paintIt) {
    const turn = pose[name] ?? [0, 0, 0];
    if (all) return all.in(at.map((n) => n * size), turn, paintIt, size);
    const joint = new THREE.Group();
    joint.position.set(...at).multiplyScalar(size);
    joint.rotation.set(...turn, 'YXZ');
    joint.add(new Drawing().in([0, 0, 0], [0, 0, 0], paintIt, size).build());
    root.add(joint);
    parts[name] = joint;
  }

  for (const [name, side] of [['legL', 1], ['legR', -1]]) {
    part(name, [side * (bw / 2 - lw / 2 - (strong ? 0.02 : 0)), lh, 0], (d) => {
      d.box(lw, lh, lw * 1.05, coat, 0, -lh, 0, fur);
      d.box(lw * 1.06, 0.17, lw * 1.45, paw, 0, -lh, lw * 0.18, fur);
    });
  }

  const wide = strong ? bw * 1.95 : bw;
  part('body', [0, lh, 0], (d) => {
    const front = (strong ? bd * 1.35 : bd) / 2;
    if (strong) {
      d.box(bw, bh * 0.45, bd, coat, 0, 0, 0, fur);
      d.box(bw * 0.72, bh * 0.45, 0.05, belly, 0, 0, bd / 2, { ...fur, line: 0 });
      for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) d.box(0.27, 0.15, 0.06, belly, x * 0.17, 0.05 + y * 0.19, bd / 2 + 0.04, { ...fur, line: 0.6, merge: 0.01 });
      d.box(wide, bh * 0.62, bd * 1.35, coat, 0, bh * 0.38, 0, fur);
      for (const s of [-1, 1]) d.box(wide * 0.4, bh * 0.46, 0.14, belly, s * wide * 0.205, bh * 0.46, front + 0.05, { ...fur, merge: 0.03, line: 0.8 });
      d.box(hw * 0.62, 0.2, bd, coat, 0, bh, 0, fur);
    } else {
      d.box(bw, bh, bd, coat, 0, 0, 0, fur);
      d.box(bw * 0.66, bh * 0.92, 0.06, belly, 0, 0.02, front, { ...fur, line: 0 });
    }
    if (mark) d.bitmap(MARK, MARK_COLORS, mark, 0, strong ? bh * 0.5 : bh * 0.12, front + (strong ? 0.14 : 0.05));
    if (sleeve) {
      const long = has('coat') ? 0.24 : 0.06;
      for (const s of [-1, 1]) d.box(bw / 2 - 0.09, bh + long, bd + 0.16, sleeve, s * (bw / 4 + 0.085), -long, 0, { ...cloth, merge: 0.03 });
      d.box(bw + 0.14, bh + long, 0.1, sleeve, 0, -long, -bd / 2 - 0.04, cloth);
      d.box(0.22, bh, 0.05, has('coat') ? 0x8fd3ee : C.white, 0, 0, bd / 2 + 0.04, { line: 0 });
      if (has('coat')) {
        d.box(0.24, 0.2, 0.05, 0xdfe6ee, 0.29, 0.24, bd / 2 + 0.1, { line: 0.7, merge: 0.01 });
        d.box(0.06, 0.16, 0.05, C.red, 0.25, 0.38, bd / 2 + 0.1, { line: 0 });
        d.box(0.06, 0.13, 0.05, C.blue, 0.34, 0.38, bd / 2 + 0.1, { line: 0 });
      }
    }
    if (has('bow')) {
      for (const s of [-1, 1]) d.box(0.24, 0.24, 0.12, C.red, s * 0.19, bh - 0.26, bd / 2 + 0.16, { merge: 0.02 });
      d.box(0.15, 0.15, 0.15, 0xb3211b, 0, bh - 0.215, bd / 2 + 0.17, { line: 0 });
    }
    if (has('whistle')) {
      for (const s of [-1, 1]) d.bar([s * 0.3, bh, bd / 2 + 0.08], [0, bh - 0.42, bd / 2 + 0.08], 0.07, C.red, { line: 0 });
      d.box(0.3, 0.2, 0.18, C.yellow, 0.02, bh - 0.62, bd / 2 + 0.12, { merge: 0.02 });
      d.box(0.12, 0.09, 0.19, C.ink, 0.06, bh - 0.52, bd / 2 + 0.125, { line: 0 });
    }
    if (has('backpack')) {
      d.box(bw * 1.12, bh * 1.02, 0.5, C.red, 0, 0.04, -bd / 2 - 0.27, cloth);
      d.box(bw * 0.8, bh * 0.42, 0.18, C.yellow, 0, 0.1, -bd / 2 - 0.58, cloth);
      d.box(bw * 1.16, 0.16, 0.54, 0xb3211b, 0, bh * 0.72, -bd / 2 - 0.27, { line: 0 });
      // Straps, and a ruler that sticks out
      for (const s of [-1, 1]) d.box(0.15, bh * 0.98, bd + 0.16, C.red, s * (bw / 2 - 0.09), 0.03, 0, { line: 0.6, merge: 0.03 });
      d.box(0.17, 0.95, 0.08, C.yellow, bw * 0.46, bh * 0.75, -bd / 2 - 0.3, { turn: [0, 0, -0.28] });
    }
    if (has('scarf')) {
      d.box(bw + 0.12, 0.24, bd + 0.16, C.red, 0, bh - 0.16, 0, cloth);
      d.box(0.26, 0.2, 0.85, C.red, 0.18, bh - 0.1, -bd / 2 - 0.45, { ...cloth, turn: [0.3, 0.2, 0] });
      d.box(0.24, 0.18, 0.6, 0xb3211b, -0.1, bh - 0.2, -bd / 2 - 0.35, { ...cloth, turn: [0.05, -0.15, 0] });
    }
  });

  part('tail', [0, lh + 0.18, -bd / 2], (d) => {
    const tip = tailTip ?? coat;
    if (tail === 'curl') {
      d.box(0.24, 0.24, 0.3, coat, 0, 0.1, -0.12, fur).box(0.24, 0.42, 0.24, coat, 0, 0.16, -0.32, fur).box(0.24, 0.22, 0.26, tip, 0, 0.5, -0.16, fur);
    } else if (tail === 'bushy') {
      d.box(0.3, 0.3, 0.45, coat, 0, -0.05, -0.2, fur).box(0.4, 0.42, 0.45, coat, 0, 0.02, -0.55, fur).box(0.3, 0.3, 0.26, tip, 0, 0.16, -0.86, fur);
    } else d.box(0.2, 0.22, 0.3, coat, 0, 0, -0.12, fur).box(0.2, 0.5, 0.2, coat, 0, 0.06, -0.3, fur).box(0.2, 0.18, 0.2, tip, 0, 0.55, -0.3, fur);
  });

  for (const [name, side] of [['armL', 1], ['armR', -1]]) {
    part(name, [side * (wide / 2 + aw / 2 - 0.03), top - (strong ? 0.1 : 0.06), 0], (d) => {
      const color = sleeve ?? coat;
      if (strong) {
        d.box(aw * 1.45, aw * 1.3, aw * 1.5, coat, side * 0.08, -aw * 0.95, 0, fur);
        d.box(aw * 1.1, al * 0.4, aw * 1.15, coat, side * 0.08, -al * 0.72, 0, fur);
        d.box(aw * 1.35, al * 0.42, aw * 1.4, coat, side * 0.04, -al * 1.05, 0.04, fur);
        d.box(aw * 1.42, 0.14, aw * 1.47, C.blue, side * 0.04, -al * 1.02, 0.04, { merge: 0.02, line: 0.7 });
        d.box(aw * 1.3, 0.36, aw * 1.35, paw, side * 0.04, -al * 1.05 - 0.34, 0.06, fur);
      } else {
        d.box(aw, al, aw * 1.1, color, 0, -al, 0, sleeve ? cloth : fur);
        d.box(aw * 1.02, 0.22, aw * 1.16, sleeve ? coat : paw, 0, -al - 0.12, 0, fur);
      }
      if (has('board') && side > 0) {
        d.in([0.02, -al - 0.1, aw * 0.9], [1.25, 0, 0], () => {
          d.box(0.66, 0.84, 0.08, C.brown, 0, 0, 0).box(0.54, 0.66, 0.05, C.white, 0, 0.06, 0.05, { line: 0 }).box(0.24, 0.1, 0.12, C.grey, 0, 0.74, 0.04, { line: 0.6 });
          for (const y of [0.2, 0.35, 0.5]) d.box(0.36, 0.05, 0.05, C.steel, 0, y, 0.07, { line: 0 });
        });
      }
    });
  }

  part('head', [0, top + (strong ? 0.12 : -0.04), 0.04], (d) => {
    const f = hd / 2;
    const thin = { ...fur, line: 0 };
    d.box(hw, hh, hd, coat, 0, 0, 0, fur);
    // The face is painted: thin boxes over the head
    d.box(hw * 0.74, hh * 0.36, 0.04, muzzle, 0, 0.02, f, thin);
    if (blaze) {
      d.box(hw * 0.2, hh * 0.68, 0.05, blaze, 0, hh * 0.33, f, thin);
      d.box(hw * 0.2, 0.04, hd * 0.62, blaze, 0, hh - 0.01, f - hd * 0.31, thin);
    }
    if (patch) {
      d.box(hw * 0.4, hh * 0.52, 0.045, patch, hw * 0.3, hh * 0.38, f, thin);
      d.box(0.045, hh * 0.52, hd * 0.4, patch, hw / 2, hh * 0.38, f - hd * 0.2, thin);
      d.box(hw * 0.4, 0.04, hd * 0.4, patch, hw * 0.3, hh * 0.98, f - hd * 0.2, thin);
    }
    for (const [x, y, w] of spots ?? []) d.box(w, w, 0.05, C.black, x, y, f, thin);

    const [sw, sh, sd] = [hw * 0.52, hh * 0.36, 0.36];
    d.box(sw, sh, sd, muzzle, 0, 0.06, f + sd / 2 - 0.02, { ...fur, merge: 0.05 });
    d.box(sw * 0.46, sh * 0.42, 0.14, C.ink, 0, 0.06 + sh * 0.66, f + sd - 0.02, { line: 0.6, merge: 0.02 });
    d.box(0.055, sh * 0.26, 0.03, C.ink, 0, 0.06 + sh * 0.36, f + sd - 0.01, { line: 0 });
    d.box(sw * 0.66, 0.055, 0.03, C.ink, 0, 0.06 + sh * 0.26, f + sd - 0.01, { line: 0 });
    if (tongue) d.box(sw * 0.36, 0.25, 0.09, 0xff6f86, sw * 0.12, -0.05, f + sd - 0.02, { line: 0.7, merge: 0.02 });
    if (beard) {
      d.box(sw * 1.35, 0.3, sd * 0.95, beard, 0, -0.14, f + sd / 2 - 0.05, { ...fur, merge: 0.04 });
      for (const s of [-1, 1]) d.box(0.2, 0.2, sd * 0.9, beard, s * sw * 0.55, 0.1, f + sd / 2, { ...fur, merge: 0.04 });
    }

    const ex = hw * 0.275;
    const ey = hh * 0.47;
    for (const s of [-1, 1]) {
      d.box(eye, eye * 1.06, 0.05, 0xffffff, s * ex, ey, f + 0.03, { line: 0.55, merge: 0.01 });
      d.box(eye * 0.62, eye * 0.76, 0.05, C.ink, s * ex - s * eye * 0.1 + look * 0.05, ey + 0.02, f + 0.055, { line: 0 });
      d.box(eye * 0.25, eye * 0.25, 0.05, 0xffffff, s * ex - s * eye * 0.1 + look * 0.05 + eye * 0.13, ey + eye * 0.48, f + 0.07, { line: 0 });
      d.box(eye * 1.2, 0.1, 0.1, beard ?? brows, s * ex, ey + eye * 1.16 + max(0, -brow) * 0.08, f + 0.04, { line: 0, turn: [0, 0, s * brow * 0.4] });
      if (has('glasses')) {
        const [g, z] = [eye * 1.72, f + 0.13];
        for (const [w, h, x, y] of [[g, 0.08, 0, 1], [g, 0.08, 0, -1], [0.08, g, 1, 0], [0.08, g, -1, 0]]) {
          d.box(w, h, 0.09, C.ink, s * ex * 1.08 + x * (g / 2 - 0.04), ey + eye * 0.53 - h / 2 + y * (g / 2 - 0.04), z, { line: 0.35, merge: 0.01 });
        }
        d.box(0.07, 0.08, hd * 0.6, C.ink, s * (hw / 2 + 0.03), ey + eye * 0.5, f - hd * 0.25, { line: 0 });
      }
    }
    if (has('glasses')) d.box(0.16, 0.08, 0.09, C.ink, 0, ey + eye * 0.55, f + 0.13, { line: 0 });

    for (const s of [-1, 1]) {
      if (ears === 'flop') {
        d.in([s * (hw / 2 + 0.02), hh * 0.98, -0.02], [0, 0, s * 0.14], () => {
          d.box(0.22, hh * 0.68, hd * 0.44, ear, s * 0.09, -hh * 0.68, 0, fur);
        });
      } else if (ears === 'half') {
        d.box(0.38, 0.3, 0.22, ear, s * (hw / 2 - 0.2), hh - 0.02, -0.08, fur);
        d.box(0.36, 0.24, 0.3, ear, s * (hw / 2 - 0.14), hh + 0.16, 0.12, { ...fur, turn: [0.45, 0, 0] });
      } else {
        const high = ears === 'tall' ? 0.62 : 0.42;
        d.in([s * (hw / 2 - 0.22), hh - 0.03, -0.06], [0, 0, -s * 0.16], () => {
          d.box(0.42, high, 0.2, ear, 0, 0, 0, fur);
          d.box(0.24, high * 0.7, 0.05, C.pink, 0, 0.03, 0.1, { line: 0 });
          d.box(0.22, 0.14, 0.18, ear, 0, high, 0, fur);
        });
      }
    }

    if (has('cap')) {
      d.box(hw * 0.94, 0.3, hd * 0.94, C.red, 0, hh - 0.04, 0.02, cloth);
      d.box(hw * 0.72, 0.16, hd * 0.7, C.red, 0, hh + 0.25, 0, cloth);
      d.box(hw * 0.8, 0.1, 0.42, 0xb3211b, 0, hh + 0.02, f + 0.2, { ...cloth, merge: 0.04 });
      d.box(0.34, 0.2, 0.05, C.white, 0, hh + 0.07, f - 0.01, { line: 0 });
      d.box(0.16, 0.1, 0.16, C.yellow, 0, hh + 0.4, 0, { line: 0.6 });
    }
    if (has('helmet')) {
      d.box(hw * 1.05, 0.34, hd * 1.06, C.yellow, 0, hh - 0.14, -0.02, cloth);
      d.box(hw * 0.56, 0.2, hd * 0.86, C.yellow, 0, hh + 0.18, -0.02, cloth);
      d.box(0.2, 0.03, hd * 0.88, C.red, 0, hh + 0.375, -0.02, { line: 0 });
      d.box(hw * 0.92, 0.27, 0.12, C.ink, 0, hh - 0.1, f + 0.05, { line: 0 });
      for (const s of [-1, 1]) d.box(hw * 0.35, 0.18, 0.05, C.glass, s * hw * 0.21, hh - 0.055, f + 0.11, { line: 0 });
    }
    if (has('band')) {
      d.box(hw * 1.04, 0.15, hd * 1.05, C.blue, 0, hh * 0.79, 0, { ...cloth, merge: 0.03 });
      d.box(0.18, 0.5, 0.1, C.blue, 0.2, hh * 0.5, -hd / 2 - 0.08, { ...cloth, turn: [0.2, 0, 0.3] });
    }
  });

  if (all) root.add(all.build());
  return { root, parts, high: (top + hh + 0.4) * size, pose };
}

/** The puppy and the one that comes out of the school are the same dog. */
const HERO = { coat: C.gold, belly: C.white, ear: C.brown, patch: C.brown, paw: C.white, tailTip: C.white };

const CAST = {
  scientist: () => dog({
    size: 1.12,     coat: 0x9a9ba8, belly: 0xd9d9e2, ear: 0x6f7080, beard: 0xf0eef2, ears: 'half', tail: 'up', head: [1.2, 1.1, 1.0], arm: [0.3, 1.42], brow: -0.5,
    tongue: false, wear: ['coat', 'glasses'], pose: { armL: [PI, 0, 0.1], armR: [PI, 0, -0.1], legL: [-0.45, 0, 0], legR: [0.45, 0, 0], head: [-0.12, 0.25, 0] },
  }),
  assistant: () => dog({
    size: 1.05, coat: 0xf0c794, belly: C.white, ear: 0xa55a2a, ears: 'flop', tail: 'curl', head: [1.2, 1.06, 1.0], arm: [0.3, 1.5], brow: 0.5, look: 1,
    wear: ['coat', 'glasses'], pose: { armL: [PI, 0, 0.1], armR: [PI, 0, -0.1], legL: [0.45, 0, 0], legR: [-0.45, 0, 0], head: [-0.12, 0.3, 0.08] },
  }),
  puppy: () => dog({
    ...HERO, size: 0.82, head: [1.42, 1.14, 1.06], body: [0.94, 0.84, 0.64], arm: [0.28, 0.56], leg: [0.36, 0.42], eye: 0.4, brow: -0.7, mark: 0.085,
    wear: ['backpack'], pose: { armL: [-0.7, 0, 0.15], armR: [0.7, 0, -0.15], legL: [0.55, 0, 0], legR: [-0.55, 0, 0], head: [-0.24, 0.15, 0.1] },
  }),
  champion: () => dog({
    ...HERO, size: 1.16, strong: true, head: [1.12, 1.0, 0.98], body: [1.06, 1.5, 0.86], arm: [0.46, 1.15], leg: [0.46, 0.5], eye: 0.25, brow: 0.8, mark: 0.085, tongue: false,
    wear: ['band'], pose: { armL: [-0.3, 0, 0.3], armR: [0.3, 0, -0.3], legL: [0.35, 0, 0], legR: [-0.35, 0, 0], head: [-0.14, 0.1, 0] },
  }),
  trainer: () => dog({
    size: 1.18, coat: C.black, belly: C.white, blaze: C.white, paw: C.white, ears: 'half', tail: 'bushy', tailTip: C.white, brow: 0.9, brows: 0x8a8794, tongue: false,
    body: [1.0, 1.05, 0.68], wear: ['cap', 'whistle'], pose: { armL: [0, 0, 0.5], armR: [-1.5, -0.35, 0], head: [-0.2, 0, 0] },
  }),
  messenger: () => dog({
    size: 0.96, coat: 0xf28a34, belly: C.white, blaze: C.white, paw: C.white, ears: 'tall', tail: 'curl', brow: -0.4, wear: ['helmet', 'scarf'],
    pose: { armL: [-1.25, 0.12, 0], armR: [-1.25, -0.12, 0], legL: [-1.35, 0, 0], legR: [-1.35, 0, 0], head: [-0.16, 0.12, 0] },
  }),
  jumper: () => dog({ coat: 0xe9b872, ear: 0xc98a3e, brow: -0.9, eye: 0.36, whole: true, pose: { armL: [0, 0, 2.5], armR: [0, 0, -2.5], legL: [-0.5, 0, 0.2], legR: [0.3, 0, -0.2] } }),
  judge: () => dog({
    coat: C.white, belly: C.white, ear: C.black, ears: 'flop', brow: 0.6, brows: C.ink, tongue: false, spots: [[-0.42, 0.88, 0.2], [0.5, 0.3, 0.16], [-0.52, 0.42, 0.14]],
    whole: true, wear: ['jacket', 'bow', 'board'], pose: { armL: [-1.0, -0.3, 0], armR: [0, 0, -1.9] },
  }),
};

function scooter(d) {
  const [color, darker] = [0x22b8a6, 0x14897d];
  for (const z of [-0.92, 0.98]) d.box(0.26, 0.6, 0.6, C.black, 0, 0, z, blocks).box(0.3, 0.24, 0.24, C.grey, 0, 0.18, z, { line: 0 });
  d.box(0.62, 0.2, 1.7, color, 0, 0.3, 0.05, cloth);
  d.box(0.66, 0.5, 0.95, color, 0, 0.42, -0.72, cloth);
  d.box(0.56, 0.15, 0.8, C.dark, 0, 0.92, -0.66, cloth);
  d.box(0.4, 0.2, 0.7, darker, 0, 0.56, 0.98, cloth);
  d.box(0.8, 0.86, 0.16, color, 0, 0.42, 0.72, { ...cloth, turn: [-0.12, 0, 0] });
  d.box(0.18, 0.55, 0.18, C.grey, 0, 1.15, 0.64);
  d.box(1.2, 0.13, 0.14, C.ink, 0, 1.62, 0.6);
  d.box(0.34, 0.3, 0.2, C.yellow, 0, 1.22, 0.82, { merge: 0.04 });
  // The box of the messages, with a letter that sticks out
  d.box(0.98, 0.8, 0.72, C.blue, 0, 1.0, -1.38, cloth);
  d.box(1.02, 0.14, 0.76, C.navy, 0, 1.8, -1.38, cloth);
  d.in([0.5, 1.2, -1.38], [0, PI / 2, 0], () => d.bitmap(['wwwwwww', 'wrwwwrw', 'wwrwrww', 'wwwrwww', 'wwwwwww'], { w: C.white, r: C.red }, 0.075, 0, 0, 0));
  d.box(0.6, 0.44, 0.07, C.white, 0.05, 1.86, -1.4, { turn: [0, 0, 0.18] });
}

// ---------------------------------------------------------------- Buildings. Each one around its own centre

/** A window that looks at +z. */
function pane(d, x, y, z, w = 1.3, h = 1.3, frame = C.white) {
  d.box(w + 0.26, h + 0.26, 0.12, frame, x, y - 0.13, z, { merge: 0.02 });
  d.box(w, h, 0.06, 0x58bfe0, x, y, z + 0.05, { line: 0 });
  d.box(w * 0.4, h * 0.4, 0.05, 0xc9f4ff, x - w * 0.2, y + h * 0.5, z + 0.08, { line: 0 });
  d.box(0.09, h, 0.07, frame, x, y, z + 0.08, { line: 0 }).box(w, 0.09, 0.07, frame, x, y + h * 0.45, z + 0.08, { line: 0 });
}

/** Draws on the wall that looks at +x as if it looked at +z. */
const right = (d, x, paintIt) => d.in([x, 0, 0], [0, PI / 2, 0], paintIt);

function laboratory() {
  const mesh = draw((d) => {
    d.box(8.5, 0.35, 7.4, C.stone, 0, 0, 0, tiles);
    d.box(8, 3.5, 6.9, 0xf7f8fb, 0, 0.35, 0, { cell: 0.7, vary: 0.025, seam: 0.12 });
    d.box(8.1, 0.6, 7.0, C.blue, 0, 0.35, 0, { cell: 0.7, vary: 0.05, merge: 0.05 });
    d.box(8.7, 0.5, 7.6, C.blue, 0, 3.85, 0, { ...blocks, cell: 0.7 });
    d.box(7.9, 0.14, 6.8, 0xcfe0f7, 0, 4.3, 0, { ...tiles, cell: 0.7, line: 0 });
    for (const x of [-2.6, -0.2, 2.2]) pane(d, x, 1.5, 3.48, 1.6, 1.5, C.navy);
    // The dome of the helix
    d.box(3.4, 0.5, 3.4, C.white, 0, 4.4, 0, blocks).box(2.6, 0.45, 2.6, C.white, 0, 4.9, 0, blocks).box(1.5, 0.25, 1.5, C.yellow, 0, 5.35, 0, blocks);
    // Tanks of colours
    for (const [x, z, color, full] of [[2.9, 2.2, C.mint, 1.1], [2.9, 0.7, C.pink, 0.75], [-2.9, 2.2, C.yellow, 0.9]]) {
      d.box(1, 0.25, 1, C.steel, x, 4.4, z).box(0.8, 1.6, 0.8, 0xe4fbff, x, 4.65, z, { merge: 0.04 }).box(0.84, full, 0.84, color, x, 4.65, z, { ...blocks, cell: 0.28, line: 0 }).box(1, 0.25, 1, C.steel, x, 6.25, z);
    }
    right(d, 4, () => {
      d.box(2.5, 2.8, 0.3, C.navy, 0, 0.35, 0.02).box(1.9, 2.4, 0.1, C.glass, 0, 0.35, 0.16, { line: 0 }).box(0.12, 2.4, 0.12, C.navy, 0, 0.35, 0.18, { line: 0 });
      d.box(3, 0.3, 1.1, C.yellow, 0, 3.15, 0.5, blocks).box(2.6, 0.2, 1, C.curb, 0, 0, 0.7, blocks);
      pane(d, -2.35, 1.5, -0.02, 1, 1.5, C.navy);
      pane(d, 2.35, 1.5, -0.02, 1, 1.5, C.navy);
      d.bitmap(['.kkkk.', '..kk..', '..wk..', '.wwwk.', '.gggk.', 'ggwggk', 'gggggk'], { k: C.ink, w: C.white, g: C.mint }, 0.2, 0, 3.5, 0.75, 0.16, { line: 0.8, merge: 0.05 });
    });
  });
  const helix = draw((d) => dna(d, { steps: 21, radius: 0.95, cube: 0.4, rise: 0.23, turn: 0.42, rung: 3 }));
  helix.position.set(0, 5.65, 0);
  mesh.add(helix);
  return { mesh, high: 10.4, pose(t) { helix.rotation.y = t * 0.5; } };
}

const HEART = ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];

function breedingHouse() {
  const mesh = draw((d) => {
    d.box(7.8, 0.35, 6.6, C.stone, 0, 0, 0, tiles);
    d.box(7.3, 3, 6.1, C.cream, 0, 0.35, 0, boards);
    for (const [x, z] of [[3.6, 3], [-3.6, 3], [3.6, -3]]) d.box(0.45, 3, 0.45, C.brown, x, 0.35, z, blocks);
    // A roof in steps, with the wall in sight at its ends
    for (let i = 0; i < 7; i++) {
      const deep = 7.4 - i * 1.08;
      d.box(8.3, 0.46, deep, C.red, 0, 3.3 + i * 0.46, 0, { ...blocks, cell: 0.46, vary: 0.08, seam: 0.1, merge: 1 });
      if (deep > 2.2) d.box(8.36, 0.47, deep - 1.7, C.cream, 0, 3.3 + i * 0.46, 0, { ...boards, line: 0 });
    }
    d.box(1.1, 2.6, 1.1, C.brick, -2.4, 5, -1.3, bricks).box(1.4, 0.35, 1.4, C.stone, -2.4, 7.6, -1.3, blocks);
    d.in([0.7, 6.3, 0], [0, 0.45, 0], () => d.bitmap(HEART, { r: 0xff7d9a, w: 0xffffff }, 0.44, 0, 0, 0, 0.7, { ...blocks, merge: 0.1 }));
    // The door for the DNA
    d.box(2.3, 2.7, 0.3, C.brown, 1.7, 0.35, 3.05, blocks).box(1.7, 2.3, 0.1, C.dark, 1.7, 0.35, 3.2, { line: 0 });
    d.box(2.5, 0.2, 0.9, C.curb, 1.7, 0, 3.6, blocks);
    pane(d, -1.7, 1.35, 3.08, 1.7, 1.3);
    d.box(2.2, 0.4, 0.5, C.brown, -1.7, 0.7, 3.3, blocks);
    for (let i = 0; i < 4; i++) d.box(0.34, 0.34, 0.34, [C.pink, C.yellow][i % 2], -2.45 + i * 0.5, 1.05, 3.3, { line: 0.7 });
    // The little door of the puppies, with its bone
    right(d, 3.65, () => {
      d.box(1.6, 1.7, 0.24, C.red, 0, 0.1, 0.02, blocks).box(1.1, 1.35, 0.1, C.dark, 0, 0.1, 0.14, { line: 0 });
      d.bitmap(['w......w', 'wwwwwwww', 'wwwwwwww', 'w......w'], { w: C.white }, 0.22, 0, 2.1, 0.06, 0.14, { line: 0.8, merge: 0.03 });
      pane(d, 0, 3.75, 0.6, 0.8, 0.8, C.brown);
    });
    // Fence
    for (let i = 0; i < 6; i++) d.box(0.3, 0.95, 0.16, C.white, -4.6 + i * 0.62, 0, 4.7);
    d.box(3.6, 0.16, 0.1, C.white, -3.05, 0.45, 4.68);
  });
  return { mesh, high: 9.4, pose() {} };
}

const CLOCK = ['.wwwww.', 'wwwkwww', 'wwwkwww', 'wwwkkkw', 'wwwwwww', 'wwwwwww', '.wwwww.'];

function school() {
  const mesh = draw((d) => {
    d.box(10, 0.35, 6.8, C.stone, 0, 0, -0.3, tiles);
    d.box(9.5, 3.4, 6.2, C.brick, 0, 0.35, -0.3, bricks);
    d.box(9.6, 0.3, 6.3, C.cream, 0, 3.5, -0.3, { ...blocks, merge: 0.05 });
    for (let i = 0; i < 4; i++) d.box(10.2 - i * 1.3, 0.48, 7 - i * 1.3, C.navy, 0, 3.75 + i * 0.48, -0.3, { ...blocks, cell: 0.48, vary: 0.1, seam: 0.12, merge: 1 });
    d.box(2.9, 6.6, 2.4, C.brick, 0, 0.35, 2, bricks);
    d.box(3.3, 0.35, 2.8, C.cream, 0, 6.6, 2, blocks);
    for (let i = 0; i < 3; i++) d.box(3 - i * 0.9, 0.48, 2.5 - i * 0.75, C.navy, 0, 6.95 + i * 0.48, 2, { ...blocks, cell: 0.48, vary: 0.1 });
    d.box(0.14, 1.7, 0.14, C.grey, 0, 8.4, 2).box(1.1, 0.65, 0.1, C.yellow, 0.6, 9.4, 2, blocks);
    d.box(1.9, 1.9, 0.12, C.navy, 0, 4.4, 3.22).bitmap(CLOCK, { w: C.white, k: C.ink }, 0.23, 0, 4.54, 3.3);
    right(d, 1.45, () => d.box(1.9, 1.9, 0.12, C.navy, -2, 4.4, 0.02).bitmap(CLOCK, { w: C.white, k: C.ink }, 0.23, -2, 4.54, 0.1));
    // The door is open: they go in small
    d.box(2.2, 2.9, 0.3, C.cream, 0, 0.35, 3.16, blocks).box(1.6, 2.5, 0.12, C.dark, 0, 0.35, 3.28, { line: 0 });
    for (const s of [-1, 1]) d.box(0.8, 2.4, 0.12, C.navy, s * 1.1, 0.35, 3.65, { ...boards, turn: [0, s * 1.1, 0] });
    d.box(2.8, 0.22, 1, C.curb, 0, 0, 3.7, blocks);
    for (const x of [-3.7, -2.3, 2.3, 3.7]) pane(d, x, 1.4, 2.82, 0.9, 1.5);
    right(d, 4.76, () => { for (const x of [-1.6, 0.3, 2.2]) pane(d, x, 1.4, 0, 1.1, 1.5); });
  });
  return { mesh, high: 8.6, pose() {} };
}

const SEAT = { rows: 3, high: 0.78, deep: 1.05 };

function stadium() {
  const mesh = draw((d) => {
    d.box(10.9, 0.1, 10.9, C.curb, 0, 0, 0, tiles);
    d.box(7.2, 0.1, 7.2, 0xf26b55, 1.75, 0.06, 1.75, { cell: 0.9, vary: 0.05, seam: 0.06, line: 0 });
    // The lines of the ring, and its jump
    for (const s of [-1, 1]) d.box(6.2, 0.03, 0.14, C.white, 1.75, 0.15, 1.75 + s * 3.03, { line: 0 }).box(0.14, 0.03, 6.2, C.white, 1.75 + s * 3.03, 0.15, 1.75, { line: 0 });
    for (const s of [-1, 1]) d.box(0.35, 1.5, 0.35, C.white, 1.6 + s * 1.2, 0.1, 2.2).box(0.4, 0.3, 0.4, C.blue, 1.6 + s * 1.2, 1.6, 2.2);
    d.box(2.1, 0.2, 0.2, C.yellow, 1.6, 0.95, 2.2).box(2.1, 0.2, 0.2, C.red, 1.6, 0.5, 2.2);
    // Stands on the two sides of the back
    for (let i = 0; i < SEAT.rows; i++) {
      const h = SEAT.high * (SEAT.rows - i);
      const off = -4.95 + i * SEAT.deep;
      const color = [C.blue, C.white, C.blue][i];
      d.box(SEAT.deep, h, 10.4 - i * SEAT.deep, color, off, 0.1, 0.25 + i * SEAT.deep / 2, { cell: 0.78, vary: 0.06, seam: 0.12 });
      d.box(7.6 - i * SEAT.deep, h, SEAT.deep, color, -1.15 + i * SEAT.deep / 2 - 0.5, 0.1, off, { cell: 0.78, vary: 0.06, seam: 0.12 });
    }
    // Boards around the ring
    for (let i = 0; i < 8; i++) {
      d.box(0.92, 0.55, 0.26, i % 2 ? C.white : C.red, -1.45 + i * 0.92, 0.1, 5.4, blocks);
      d.box(0.26, 0.55, 0.92, i % 2 ? C.white : C.red, 5.4, 0.1, 5.05 - i * 0.92, blocks);
    }
    // The gate
    for (const x of [2.95, 5.15]) d.box(0.6, 2.9, 0.7, C.cream, x, 0.1, -4.9, blocks);
    d.box(3.2, 0.7, 0.9, C.red, 4.05, 2.95, -4.9, blocks);
    d.bitmap(['.w.w.', 'w.w.w', '.www.', '.www.'], { w: C.white }, 0.13, 4.05, 3.05, -4.42, 0.05);
    d.box(0.14, 2.3, 0.14, C.grey, -5.2, 2.4, 5.1).box(0.9, 0.55, 0.1, C.yellow, -4.7, 4.1, 5.1, blocks);
    // The big screen, with the same DNA
    d.in([-4.35, 2.3, -4.35], [0, PI / 4, 0], () => {
      for (const s of [-1, 1]) d.box(0.4, 1, 0.4, C.steel, s * 2, 0, -0.1);
      d.box(6.6, 3.7, 0.55, C.black, 0, 0.7, 0, blocks);
      d.box(6, 3.1, 0.06, 0x14264f, 0, 1, 0.27, { ...lit, line: 0 });
      const n = 25;
      for (let i = 0; i < n; i++) {
        const y = sin(i * 0.42 + 0.3) * 1.05;
        const x = (i - (n - 1) / 2) * 0.225;
        if (i % 3 === 1 && abs(y) > 0.3) d.box(0.11, abs(y) * 2, 0.05, RUNGS[floor(i / 3) % 4], x, 2.55 - abs(y), 0.29, { ...lit, line: 0 });
        for (const [side, color] of [[1, 0xff5a4e], [-1, 0x55a4ff]]) d.box(0.225, 0.3, 0.05, color, x, 2.4 + side * y, 0.31 + side * 0.01, { ...lit, line: 0 });
      }
    });
  });

  // The public: two halves, so that they can take turns to jump
  const COATS = [C.gold, C.white, 0x8a5230, 0x55525f, 0xe9b872, 0xb9b6bd, 0xf28a34];
  const halves = [new Drawing(), new Drawing()];
  let n = 0;
  const seat = (x, y, z, turn) => {
    n += 1;
    if (random(n) < 0.13) return;
    const d = halves[n % 2];
    const coat = COATS[floor(random(n + 50) * COATS.length)];
    const ear = random(n + 90) > 0.5 ? coat : 0x6b3b1f;
    d.in([x, y, z], [0, turn + (random(n + 20) - 0.5) * 0.5, 0], () => {
      d.box(0.42, 0.34, 0.34, [coat, C.red, C.yellow, C.mint][n % 4], 0, 0, 0);
      d.box(0.58, 0.5, 0.5, coat, 0, 0.32, 0.02);
      d.box(0.3, 0.2, 0.16, coat === C.white ? 0xe6dccb : C.white, 0, 0.36, 0.32, { line: 0 });
      d.box(0.14, 0.09, 0.06, C.ink, 0, 0.49, 0.4, { line: 0 });
      for (const s of [-1, 1]) {
        d.box(0.09, 0.12, 0.04, C.ink, s * 0.15, 0.6, 0.27, { line: 0 });
        if (n % 3) d.box(0.1, 0.34, 0.22, ear, s * 0.33, 0.46, 0);
        else d.box(0.16, 0.2, 0.12, ear, s * 0.2, 0.8, 0);
      }
    });
  };
  for (let i = 0; i < SEAT.rows; i++) {
    const y = 0.1 + SEAT.high * (SEAT.rows - i);
    const off = -4.95 + i * SEAT.deep;
    for (let j = 0; j < 7; j++) {
      const along = -1.6 + j * 0.98;
      seat(off, y, along + (i % 2) * 0.3 + 0.3, PI / 2);
      if (j < 4 && along < 1.6 - 0.3) seat(-1.75 + j * 0.98 + (i % 2) * 0.3, y, off, 0);
    }
  }
  const crowd = halves.map((d) => d.build({ casts: false }));
  mesh.add(...crowd);
  return { mesh, high: 7, pose(t) { crowd.forEach((half, i) => { half.position.y = max(0, sin(t * 4 + i * PI)) * 0.08; }); } };
}

// ---------------------------------------------------------------- The plane and its load

function plane() {
  const [olive, light, darker] = [0x9aa564, 0xc3c98a, 0x6f7a45];
  const skin = { cell: 0.45, vary: 0.06, seam: 0.14 };
  const mesh = draw((d) => {
    d.box(1.9, 1.8, 4.2, olive, 0, 0, 0.2, skin);
    d.box(1.94, 0.5, 4.1, light, 0, 0, 0.2, { ...skin, line: 0 });
    d.box(1.5, 1.4, 0.8, olive, 0, 0.2, 2.6, skin).box(1.2, 1.1, 0.4, C.red, 0, 0.35, 3.15, blocks).box(0.4, 0.4, 0.4, C.yellow, 0, 0.7, 3.5);
    d.box(1.4, 0.75, 1.1, olive, 0, 1.75, 1.3, skin);
    d.box(1.2, 0.45, 0.08, C.glass, 0, 1.95, 1.87, { line: 0.6, merge: 0.02 });
    for (const s of [-1, 1]) {
      d.box(0.08, 0.45, 0.7, C.glass, s * 0.71, 1.95, 1.35, { line: 0.6, merge: 0.02 });
      for (const z of [-1.1, -0.2]) d.box(0.08, 0.42, 0.42, C.glass, s * 0.96, 0.95, z, { line: 0.6, merge: 0.02 });
      // An old patch, sewn on
      d.box(0.06, 0.6, 0.55, C.brown, s * 0.96, 0.35, 0.75, { line: 0.5, merge: 0.02 });
    }
    // The tail, and the door of the load, open
    d.box(1.5, 1.3, 1, olive, 0, 0.5, -2.3, skin).box(1.1, 0.9, 1.1, olive, 0, 0.9, -3.2, skin);
    d.box(1.5, 0.12, 1.5, darker, 0, -0.35, -2.3, { ...boards, turn: [-0.42, 0, 0] });
    d.box(0.24, 1.7, 1.1, C.red, 0, 1.7, -3.3, blocks).box(3.8, 0.22, 1.1, C.red, 0, 1.4, -3.3, blocks);
    // Two pairs of wings
    for (const y of [0.35, 2.75]) {
      d.box(9, 0.26, 1.6, olive, 0, y, 0.9, skin);
      for (const s of [-1, 1]) d.box(1.3, 0.28, 1.62, C.red, s * 3.9, y - 0.01, 0.9, blocks).box(0.5, 0.29, 1.63, C.white, s * 2.95, y - 0.015, 0.9, { line: 0 });
    }
    for (const s of [-1, 1]) for (const [x, z] of [[2.2, 0.4], [2.2, 1.4], [3.8, 0.9]]) d.box(0.13, 2.3, 0.13, C.brown, s * x, 0.6, z);
    for (const s of [-1, 1]) d.box(0.18, 0.6, 0.18, C.steel, s * 0.75, -0.5, 1.4).box(0.3, 0.62, 0.62, C.black, s * 0.8, -1, 1.4, blocks);
  });
  const propeller = draw((d) => d.box(2.9, 0.26, 0.1, C.brown, 0, -0.13, 0).box(0.26, 2.9, 0.1, C.brown, 0, -1.45, 0));
  propeller.position.set(0, 0.9, 3.6);
  mesh.add(propeller);
  return { mesh, pose(t) { propeller.rotation.z = 0.5 + t * 9; } };
}

function trophy(d) {
  d.box(1.1, 0.4, 1.1, C.dark, 0, 0, 0, blocks).box(0.6, 0.16, 0.05, C.white, 0, 0.12, 0.56, { line: 0 });
  d.box(0.6, 0.2, 0.6, C.yellow, 0, 0.4).box(0.3, 0.35, 0.3, C.gold, 0, 0.6);
  d.box(0.8, 0.25, 0.8, C.yellow, 0, 0.92, 0, blocks).box(1.25, 0.8, 1.1, C.yellow, 0, 1.15, 0, blocks).box(1.4, 0.2, 1.25, 0xffe680, 0, 1.92, 0, blocks);
  for (const s of [-1, 1]) d.box(0.35, 0.16, 0.2, C.gold, s * 0.78, 1.7).box(0.16, 0.55, 0.2, C.gold, s * 0.92, 1.25).box(0.35, 0.16, 0.2, C.gold, s * 0.78, 1.18);
  d.bitmap(['..w..', '.www.', 'wwwww', '.w.w.'], { w: C.white }, 0.13, 0, 1.3, 0.56);
}

function resultSheet(d) {
  d.box(1.7, 2.2, 0.14, C.white, 0, 0, 0);
  d.box(1.7, 0.42, 0.16, C.mint, 0, 1.78, 0, { line: 0 });
  [1.0, 0.72, 0.86, 0.5].forEach((w, i) => d.box(0.2, 0.2, 0.05, [C.yellow, C.grey, 0xd08a4e, C.pink][i], -0.6, 1.42 - i * 0.32, 0.08, { line: 0 }).box(w, 0.13, 0.05, C.steel, -0.38 + w / 2, 1.45 - i * 0.32, 0.08, { line: 0 }));
  d.box(0.42, 0.42, 0.1, C.red, 0.5, 0.12, 0.1, { line: 0.7, merge: 0.02 });
}

/** A parachute of blocks. What hangs from it has its feet at 0. */
function parachute(color, high, load) {
  const mesh = draw((d) => {
    const y = high + 1.3;
    for (let i = 0; i < 5; i++) {
      const tone = i % 2 ? C.white : color;
      const x = (i - 2) * 0.62;
      const side = abs(i - 2) === 2;
      d.box(0.62, 0.42, side ? 1.9 : 3.1, tone, x, y - (side ? 0.2 : 0), 0, blocks);
      if (!side) d.box(0.62, 0.38, 2.1, tone, x, y + 0.4, 0, blocks);
      if (i === 2) d.box(0.9, 0.24, 1.2, tone, x, y + 0.76, 0, blocks);
    }
    for (const [x, z] of [[-1.4, 0.85], [1.4, 0.85], [-1.4, -0.85], [1.4, -0.85]]) d.bar([x * 0.2, high - 0.15, z * 0.2], [x, y - 0.1, z], 0.06, C.ink, { line: 0 });
    if (typeof load === 'function') load(d);
  });
  if (load.root) mesh.add(load.root);
  return mesh;
}

// ---------------------------------------------------------------- The ground, its streets and its trees

const STREET = 1.75;

function ground() {
  return draw((d) => {
    const bed = { line: 1, merge: 0.4 };
    d.box(HALF * 2, 0.5, HALF * 2, C.grass, 0, -0.5, 0, { ...bed, cell: 1, vary: 0.05 });
    d.box(HALF * 2 - 0.1, 2.9, HALF * 2 - 0.1, C.earth, 0, -3.4, 0, { ...bed, ...blocks });
    // The cut: columns of grass, earth and stone, each one of its own depth
    const n = 30;
    const step = (HALF * 2) / n;
    for (let side = 0; side < 4; side++) {
      d.in([0, 0, 0], [0, side * PI / 2, 0], () => {
        for (let i = 0; i < n; i++) {
          const x = -HALF + (i + 0.5) * step;
          const [a, b, c] = [random(i + side * 40), random(i * 3 + side * 70), random(i * 7 + side * 90)];
          const green = 0.5 + floor(a * 3) * 0.25;
          const soil = 1.9 + floor(b * 3) * 0.25;
          const deep = 3.5 + floor(c * 4) * 0.25;
          d.box(step, green, 0.5, C.grass, x, -green, HALF - 0.2, { ...bed, cell: 0.5, vary: 0.07 });
          d.box(step, soil - green, 0.5, C.earth, x, -soil, HALF - 0.23, { ...bed, cell: 0.5, vary: 0.13 });
          d.box(step, deep - soil, 0.5, C.stone, x, -deep, HALF - 0.23, { ...bed, cell: 0.5, vary: 0.14 });
        }
      });
    }

    const way = { cell: 0.875, vary: 0.05, seam: 0.1, line: 0 };
    const long = HALF - 0.1;
    d.box(long * 2, 0.05, STREET * 2, C.street, 0, 0, 0, way);
    for (const s of [-1, 1]) d.box(STREET * 2, 0.05, long - STREET, C.street, 0, 0, s * (long + STREET) / 2, way);
    // From each door to its street
    const path = (x1, x2, z1, z2) => d.box(x2 - x1, 0.045, z2 - z1, C.street, (x1 + x2) / 2, 0, (z1 + z2) / 2, way);
    path(-4.6, -STREET, 7.7, 10.3);
    path(-8.4, -6.2, -5.6, -STREET);
    path(-5.2, -STREET, -9.7, -8.3);
    path(7.7, 10.3, -5.4, -STREET);
    path(12.15, 14.35, STREET, 4);
    path(-13.6, -11.8, STREET, 5.4);
    // A lighter edge along the streets, open where a path comes in
    const edge = (x, z, w, h) => d.box(w, 0.08, h, C.curb, x, 0, z, { ...way, line: 0 });
    const alongX = (z, gaps) => split(gaps).forEach(([a, b]) => edge((a + b) / 2, z, b - a, 0.2));
    const alongZ = (x, gaps) => split(gaps).forEach(([a, b]) => edge(x, (a + b) / 2, 0.2, b - a));
    const cross = [-STREET - 0.1, STREET + 0.1];
    alongX(-STREET - 0.1, [[-8.4, -6.2], cross, [7.7, 10.3]]);
    alongX(STREET + 0.1, [[-13.6, -11.8], cross, [12.15, 14.35]]);
    alongZ(-STREET - 0.1, [[-9.7, -8.3], cross, [7.7, 10.3]]);
    alongZ(STREET + 0.1, [cross]);
  }, { casts: false });
}

/** What is left of a side of the town without its gaps. */
function split(gaps) {
  const cuts = [-HALF + 0.1, ...gaps.flat(), HALF - 0.1];
  return cuts.flatMap((a, i) => (i % 2 ? [] : [[a, cuts[i + 1]]]));
}

function trees() {
  const leaf = { cell: 0.45, vary: 0.13 };
  return draw((d) => {
    [[-13.6, -3.4, 1], [-3.7, -13.4, 1.1], [4, -13.6, 0.9], [-13.7, -13.6, 1.15], [-3.6, 4.1, 0.85]].forEach(([x, z, s], i) => {
      d.in([x, 0, z], [0, 0, 0], () => {
        d.box(0.55, 1.4, 0.55, C.brown, 0, 0, 0, { ...blocks, cell: 0.27 });
        const color = [0x4fa83c, 0x5fb944, 0x3f9a45][i % 3];
        d.box(2.2, 1.3, 2.2, color, 0, 1.2, 0, leaf).box(1.4, 0.8, 1.4, color, 0, 2.45, 0, leaf);
        d.box(0.7, 0.6, 0.7, color, 1.1, 1.4, 0.5, leaf);
      }, s);
    });
  });
}

// ---------------------------------------------------------------- Scene

const [LAB, BREEDING, SCHOOL, STADIUM, PLANE] = ['k9x-oas-definition', 'k9x-oas-generator-archetype', 'k9x-backend', 'k9x-frontend', 'k9x-etl'];

/** Where each place is, where its name goes, and what has to be seen in its portrait. */
const PLACES = {
  [LAB]: { draw: laboratory, at: [-9, 9], name: [-10.5, -0.6, 15], voice: [-9, 10.8, 9], size: [4.4, 4] },
  [BREEDING]: { draw: breedingHouse, at: [-9, -9], name: [-8.3, 10, -9], above: true, voice: [-8.3, 9.4, -9], size: [4.3, 4.2] },
  [SCHOOL]: { draw: school, at: [9, -9], name: [15, -0.6, -8.5], voice: [12.7, 3.6, -4], size: [5, 4.8] },
  [STADIUM]: { draw: stadium, at: [9.4, 9.4], name: [14.2, -1.2, 14.2], voice: [6, 6.8, 6], size: [5.2, 5.2] },
};
const PLANE_AT = [10.8, 13.2, -7.8];

/** Who is where, as in a photo of the story. Turn 0 looks at +z, and a quarter looks at +x. */
const STANDING = {
  scientist: { at: [-6.9, 0], turn: 1.2 },
  assistant: { at: [-11.2, 0], turn: 1.35 },
  puppy: { at: [0.2, -5.6], turn: 0.45 },
  trainer: { at: [12.7, -4], turn: 0.6 },
  champion: { at: [12.2, -0.3], turn: 0.95 },
  messenger: { at: [7.3, 0], turn: 1.7 },
};

/** What the camera looks at in each scene and in each connection: a box, from one corner to the other. */
const SHOTS = {
  steps: [
    [[-13.4, 0, -1], [-4, 10, 13.2]],
    [[-13, 0, -11], [-4, 8, 1.5]],
    [[-2.5, 0, -10], [14, 8, 1]],
    [[4, 0, -4], [14.6, 6, 14.6]],
    [[3, 0, -6], [14.6, 6, 6]],
  ],
  'contract-archetype': [[-13.4, 0, -12], [-4, 8, 12]],
  'archetype-backend': [[-12, 0, -12], [13, 8, 0]],
  'contract-frontend': [[-13, 0, 4], [14, 8, 14]],
  'frontend-backend': [[4, 0, -12], [14.5, 7, 14]],
  'etl-backend': [[4, 0, -12], [15, 16, -3]],
};
const STEP_SECONDS = 7;

export function createScene({ canvas, data, reducedMotion, onPick, onFrame, onStepEnd }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 5, 400);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.3, maxPolarAngle: 1.42 });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };

  scene.add(ground(), trees());

  const targets = [];
  /** Invisible and generous, so that a finger does not have to be precise. */
  function target(id, [w, h, d], [x, y, z]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.position.set(x, y, z);
    mesh.userData = { id };
    scene.add(mesh);
    targets.push(mesh);
    return mesh;
  }
  const places = Object.entries(PLACES).map(([id, { draw: build, at: [x, z], size: [w, d] }]) => {
    const place = build();
    place.mesh.position.set(x, 0, z);
    scene.add(place.mesh);
    target(id, [w * 2, place.high * 0.8, d * 2], [x, place.high * 0.4, z]);
    return place;
  });

  // ---- The dogs

  const cast = {};
  for (const [name, { at: [x, z], turn }] of Object.entries(STANDING)) {
    const one = CAST[name]();
    one.root.position.set(x, 0.05, z);
    one.root.rotation.y = turn;
    scene.add(one.root);
    cast[name] = one;
  }
  // The messenger goes sitting on the scooter
  const ride = draw(scooter);
  cast.messenger.root.add(ride);
  for (const part of Object.values(cast.messenger.parts)) part.position.add(v3(0, 0.52, -0.56));
  cast.messenger.high += 0.52;
  // The scientists carry the DNA over their heads
  const load = draw((d) => d.in([0, 0, 0], [0, 0, -PI / 2], () => dna(d, { steps: 24, radius: 0.46, cube: 0.26, rise: 0.225, turn: 0.4, rung: 3 })));
  load.position.set(-11.7, 3.75, 0);
  scene.add(load);

  // ---- The plane

  const cargo = plane();
  cargo.mesh.position.set(...PLANE_AT);
  cargo.mesh.rotation.set(-0.06, 1.25, 0.05);
  scene.add(cargo.mesh);
  const planeTarget = target(PLANE, [8, 5, 8], PLANE_AT);
  const loads = [
    [parachute(C.red, 2, trophy), [3.4, 9, -8.4], 0.85],
    [parachute(C.yellow, 2.4, CAST.jumper()), [6.2, 6.6, -6.6], 0.72],
    [parachute(C.blue, 2.4, CAST.judge()), [12.2, 6.2, -7.6], 0.72],
    [parachute(C.mint, 2.1, resultSheet), [12.6, 7.4, -10.9], 0.8],
  ].map(([mesh, at, scale], i) => {
    mesh.position.set(...at);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(0, PI / 4 + (i - 1.5) * 0.12, 0);
    scene.add(mesh);
    return mesh;
  });

  // ---- Camera

  const goal = { from: null, to: null, start: 0 };
  let clock = 0;
  let size = { width: 1, height: 1 };
  /** From the corner: the town from higher, and what is close from lower, so that the dogs are seen whole. */
  const corner = (height) => v3(1, height, 1).normalize();
  const [HIGH, LOW] = [corner(0.96), corner(0.66)];

  /**
   * A place for the camera, from the corner, from which all these points are seen and nothing is wasted.
   * `room` is how much of the screen they take.
   */
  function fit(points, room = 0.92, looking = LOW) {
    const side = v3(0, 1, 0).cross(looking).normalize();
    const up = looking.clone().cross(side);
    const middle = new THREE.Box3().setFromPoints(points).getCenter(v3(0, 0, 0));
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * room;
    const seen = points.map((p) => p.clone().sub(middle)).map((p) => [p.dot(side), p.dot(up), p.dot(looking)]);
    const axis = (i, tan) => {
      const high = max(...seen.map((p) => p[i] + p[2] * tan));
      const low = min(...seen.map((p) => p[i] - p[2] * tan));
      return { distance: (high - low) / (2 * tan), centre: (high + low) / 2 };
    };
    const [x, y] = [axis(0, tall * camera.aspect), axis(1, tall)];
    const at = middle.addScaledVector(side, x.centre).addScaledVector(up, y.centre);
    return { target: at, position: at.clone().addScaledVector(looking, max(x.distance, y.distance)) };
  }
  const corners = ([a, b]) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => v3((i & 1 ? b : a)[0], (i & 2 ? b : a)[1], (i & 4 ? b : a)[2]));
  const whole = () => {
    const small = size.width < 500;
    const edge = small ? HALF - 1 : HALF;
    return fit([...corners([[-edge, -3.4, -edge], [edge, 0, edge]]), v3(-9, 11, -9), v3(...PLANE_AT).add(v3(1, small ? 6 : 5, -1))], small ? 0.99 : 0.95, HIGH);
  };
  function portrait(id) {
    if (id === PLANE) return fit(corners([[6, 7, -11], [13, 16.5, -6]]));
    const { at: [x, z], size: [w, d], voice } = PLACES[id];
    const high = places[Object.keys(PLACES).indexOf(id)].high;
    return fit([...corners([[x - w, 0, z - d], [x + w, high * 0.72, z + d]]), v3(x, high, z), v3(...voice).add(v3(0, size.width < 500 ? 3.8 : 2.6, 0))], 0.94);
  }

  function move(to, seconds = 1) {
    if (reducedMotion.matches || !seconds) {
      goal.to = null;
      camera.position.copy(to.position);
      controls.target.copy(to.target);
      return;
    }
    Object.assign(goal, { from: { position: camera.position.clone(), target: controls.target.clone() }, to, start: clock, seconds });
  }
  function moveCamera() {
    if (!goal.to) return;
    const k = clamp((clock - goal.start) / goal.seconds);
    camera.position.lerpVectors(goal.from.position, goal.to.position, smooth(k));
    controls.target.lerpVectors(goal.from.target, goal.to.target, smooth(k));
    if (k === 1) goal.to = null;
  }

  // ---- What is happening: nothing, a selection, or a scene of the story

  const state = { kind: null, id: null, step: -1, time: 0, paused: false, ended: false };
  let asleep = false;

  function frameSelection(seconds) {
    if (state.step >= 0) move(fit(corners(SHOTS.steps[state.step])), seconds);
    else if (state.kind === 'repository') move(portrait(state.id), seconds);
    else if (state.kind === 'connection') move(fit(corners(SHOTS[state.id])), seconds);
    else move(whole(), seconds);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas.parentElement;
    if (!width || !height) return;
    size = { width, height };
    renderer.setPixelRatio(min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    controls.minDistance = 14;
    controls.maxDistance = whole().position.length() * 1.3;
    frameSelection(0);
  }

  // ---- Every frame

  const onScreen = v3(0, 0, 0);
  const frame = {
    width: 0, height: 0, speaker: null, sounds: [], passing: false, delivering: false,
    /** Where something is on the screen, in pixels. `above` is for the names that go over their place. */
    point(kind, id) {
      if (cast[id]) onScreen.copy(cast[id].root.position).add(v3(0, cast[id].high, 0));
      else if (id === PLANE) onScreen.copy(cargo.mesh.position).add(v3(0, 4.2, 0));
      else onScreen.set(...PLACES[id][kind === 'voice' ? 'voice' : 'name']);
      onScreen.project(camera);
      const { x, y, z } = onScreen;
      return {
        x: (x + 1) / 2 * size.width, y: (1 - y) / 2 * size.height, above: id === PLANE || Boolean(PLACES[id]?.above),
        visible: z < 1 && abs(x) < 1.05 && abs(y) < 1.05,
      };
    },
    /** Whose name is seen: all at rest, and otherwise the ones that matter. */
    shows(id) {
      if (state.kind === 'repository') return false;
      const c = state.kind === 'connection' && data.connections.find((one) => one.id === state.id);
      if (c) return id === c.from || id === c.to;
      return state.step < 0 || data.animation[state.step].places.includes(id);
    },
  };

  /** Small movements, almost free: the town is a photo that breathes. */
  function breathe(t) {
    places.forEach((place) => place.pose(t));
    cargo.pose(t);
    cargo.mesh.position.y = PLANE_AT[1] + sin(t * 1.6) * 0.14;
    loads.forEach((one, i) => { one.rotation.z = sin(t * 1.5 + i * 2) * 0.07; });
    load.rotation.x = t * 0.7;
    Object.values(cast).forEach(({ parts, pose }, i) => {
      parts.tail.rotation.y = sin(t * 9 + i) * 0.35;
      parts.head.rotation.z = (pose.head?.[2] ?? 0) + sin(t * 1.8 + i * 1.7) * 0.035;
    });
  }

  function render(delta) {
    const still = reducedMotion.matches;
    breathe(still ? 0.4 : clock);
    moveCamera();
    controls.update();
    camera.updateMatrixWorld();

    // The line keeps its width on the screen, whatever the distance
    const unitsPerPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target) / size.height;
    shared.uInk.value = min(unitsPerPixel * (size.width < 500 ? 1.1 : 1.7), 0.09);
    renderer.render(scene, camera);

    const step = data.animation[state.step];
    const k = still ? 0.5 : clamp(state.time / STEP_SECONDS);
    frame.width = size.width;
    frame.height = size.height;
    frame.speaker = !step && state.kind === 'repository' ? state.id : null;
    frame.sounds = step ? step.sounds.filter((s) => k >= s.from && k <= s.to) : [];
    frame.passing = Boolean(step) && frame.point('label', PLANE).visible;
    frame.delivering = frame.passing && !goal.to && step.places.includes(SCHOOL);
    onFrame(frame);

    if (step && !still && !state.ended && k === 1) {
      state.ended = true;
      onStepEnd();
    }
  }

  let last = 0;
  function tick(now) {
    // A tab that comes back after a while goes on from where it was
    const delta = state.paused ? 0 : min((now - last) / 1000, 0.05);
    last = now;
    clock += delta;
    state.time += delta;
    render(delta);
  }

  // ---- Fingers and mouse

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  /** What is under the finger. During the story only the plane can be tapped, or any tap would end it. */
  function hit(event) {
    const area = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(state.step < 0 ? targets : [planeTarget])[0]?.object.userData.id;
  }
  let pressed = null;
  let fingers = 0;
  canvas.addEventListener('pointerdown', (event) => {
    fingers += 1;
    pressed = fingers === 1 ? { x: event.clientX, y: event.clientY, id: hit(event) } : null;
  });
  canvas.addEventListener('pointerup', (event) => {
    fingers = max(0, fingers - 1);
    const tapped = pressed && hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 8;
    if (tapped && pressed.id) onPick(pressed.id);
    pressed = null;
  });
  canvas.addEventListener('pointercancel', () => { fingers = max(0, fingers - 1); pressed = null; });
  canvas.addEventListener('pointermove', (event) => {
    if (pressed && hypot(event.clientX - pressed.x, event.clientY - pressed.y) >= 8) goal.to = null;
    if (event.pointerType === 'mouse' && !event.buttons) canvas.style.cursor = hit(event) ? 'pointer' : 'grab';
  });
  canvas.addEventListener('wheel', () => { goal.to = null; }, { passive: true });

  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();
  renderer.setAnimationLoop(tick);

  const begin = (changes, seconds) => {
    Object.assign(state, { kind: null, id: null, step: -1, time: 0, paused: false, ended: false }, changes);
    frameSelection(seconds);
  };
  return {
    select: (kind, id) => begin({ kind, id }, 1.1),
    play: (step) => begin({ step }, 1.4),
    stop: () => begin({}, 1.1),
    pause: (paused) => { state.paused = paused; },
    sleep(value) {
      if (asleep === value) return;
      asleep = value;
      renderer.setAnimationLoop(value ? null : tick);
      if (!value) resize();
    },
    /** For the checks: looks at some dogs from close and from a side, or says how much is drawn. */
    closeUp(names, side) {
      const points = names.flatMap((name) => {
        const { root, high } = cast[name];
        const p = root.position;
        return corners([[p.x - 0.7, 0, p.z - 0.7], [p.x + 0.7, high, p.z + 0.7]]);
      });
      move(fit(points, 0.86, v3(...side).normalize()), 0);
    },
    info: () => ({ ...renderer.info.render }),
  };
}
