// The 3D scene. It has no text of its own: what it says comes from data.json, through app.js.
//
// Units: a dog is about 3 long. Every character is modelled looking at +x, with y up.
// All that moves is a function of the time, so any moment can be drawn: paused, or still.

import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const { sin, cos, PI, min, max, abs, floor, hypot, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => min(max(v, a), b);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** How far t is between a and b, eased, from 0 to 1. */
const during = (t, a, b) => smooth((t - a) / (b - a));
/** Goes up and comes back down between a and b. */
const bump = (t, a, b) => sin(clamp((t - a) / (b - a)) * PI);
const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * cos(t * 13));
const random = (i) => { const v = sin(i * 127.1 + 3.7) * 43758.5453; return v - floor(v); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

const C = {
  ink: 0x17120f, white: 0xfffdf6, black: 0x35323c, blackShade: 0x18161c,
  tan: 0xc77a3c, tanDark: 0x8e4d22, saddle: 0x4d3026, pink: 0xff8d8d, red: 0xe8382d, yellow: 0xffd43a,
  grass: 0x97d653, grassDark: 0x62ab3b, meadow: 0xb4e36a, earth: 0xa9683a, earthDark: 0x6f3f22,
  bone: 0xfff3d6, wood: 0xd59a5b, wool: 0xfffaf0, woolShade: 0xcfc9dc, face: 0x4a4350, grey: 0xc3c0bb,
};

// ---------------------------------------------------------------- Comic look

const shared = {
  uInk: { value: 0.04 },
  uDots: { value: 6 },
  uLight: { value: v3(-0.45, 0.8, 0.55).normalize() },
};

const paints = new Map();

/** Flat colour in the light, flat colour in the shade, and printed dots between both. */
function paint(color, shade) {
  const key = `${color}/${shade}`;
  if (!paints.has(key)) {
    const base = new THREE.Color(color);
    const dark = shade === undefined ? base.clone().multiply(new THREE.Color(0xb58fa8)) : new THREE.Color(shade);
    paints.set(key, new THREE.ShaderMaterial({
      uniforms: { ...shared, uBase: { value: base }, uShade: { value: dark } },
      vertexShader: `
        varying vec3 vN;
        void main() {
          vN = mat3(modelMatrix) * normal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uBase, uShade, uLight;
        uniform float uDots;
        varying vec3 vN;
        void main() {
          float light = dot(normalize(vN), uLight);
          float s = clamp((0.22 - light) / 0.5, 0.0, 1.0);
          vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDots;
          float d = length(fract(cell) - 0.5);
          float r = s * 0.76;
          float dot_ = s <= 0.0 ? 0.0 : 1.0 - smoothstep(r - 0.1, r + 0.1, d);
          gl_FragColor = vec4(mix(uBase, uShade, dot_), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
  }
  return paints.get(key);
}

const inks = new Map();

/**
 * The black line: the same shape, a bit fatter and inside out. `merge` pushes it away from the camera, so
 * that parts that overlap look like a single body instead of having a line between them.
 */
function ink(weight, merge) {
  const key = `${weight}/${merge}`;
  if (!inks.has(key)) {
    inks.set(key, new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uInk: shared.uInk, uWeight: { value: weight }, uMerge: { value: merge }, uColor: { value: new THREE.Color(C.ink) } },
      vertexShader: `
        attribute vec3 aOut;
        uniform float uInk, uWeight, uMerge;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          world.xyz += normalize(mat3(modelMatrix) * aOut) * uInk * uWeight;
          vec4 seen = viewMatrix * world;
          seen.xyz *= 1.0 + uMerge / length(seen.xyz);
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
  }
  return inks.get(key);
}

/** Normals shared by the vertices in the same place, so that the line does not break at the corners. */
function addOutward(geometry) {
  if (geometry.attributes.aOut) return;
  const { position, normal } = geometry.attributes;
  const sums = new Map();
  const keyOf = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round(n * 1000)).join();
  for (let i = 0; i < position.count; i++) {
    const key = keyOf(i);
    if (!sums.has(key)) sums.set(key, v3(0, 0, 0));
    sums.get(key).add(v3(normal.getX(i), normal.getY(i), normal.getZ(i)));
  }
  const out = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) sums.get(keyOf(i)).clone().normalize().toArray(out, i * 3);
  geometry.setAttribute('aOut', new THREE.BufferAttribute(out, 3));
}

/** A painted shape with its line. Options: at, turn, shade, line (0 for none), merge. */
function part(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], shade, line = 1, merge = 0.16 } = {}) {
  const mesh = new THREE.Mesh(geometry, paint(color, shade));
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  if (line) {
    addOutward(geometry);
    mesh.add(new THREE.Mesh(geometry, ink(line, merge)));
  }
  return mesh;
}

const group = (at, ...children) => {
  const g = new THREE.Group();
  g.position.set(...at);
  if (children.length) g.add(...children);
  return g;
};

// ---------------------------------------------------------------- Shapes

/** An ellipsoid. The size is baked into the shape, so that the light and the line stay right. */
const ball = (x, y = x, z = x, detail = 24) => new THREE.SphereGeometry(1, detail, floor(detail * 0.7)).scale(x, y, z);

/** A soft body along a curve: points are [x, y, z, radius]. `flat` squashes it in x, y and z. */
function loft(points, { flat, sides = 16, steps = 22 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => v3(p[0], p[1], p[2])), false, 'centripetal');
  const radii = new THREE.CatmullRomCurve3(points.map((p, i) => v3(i, p[3], 0)));
  const frames = curve.computeFrenetFrames(steps);
  const rings = [];
  const cap = 6;
  const at = (i, along, scale) => {
    const t = i / steps;
    const r = max(radii.getPoint(t).y, 0.001);
    return { center: curve.getPoint(t).addScaledVector(frames.tangents[i], along * r), r: r * scale, i };
  };
  for (let k = 0; k < cap; k++) { const a = (k / cap) * PI / 2; rings.push(at(0, -cos(a), sin(a) + 0.001)); }
  for (let i = 0; i <= steps; i++) rings.push(at(i, 0, 1));
  for (let k = cap - 1; k >= 0; k--) { const a = (k / cap) * PI / 2; rings.push(at(steps, cos(a), sin(a) + 0.001)); }
  const position = [];
  const index = [];
  rings.forEach(({ center, r, i }, ring) => {
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * PI * 2;
      const p = center.clone().addScaledVector(frames.normals[i], cos(a) * r).addScaledVector(frames.binormals[i], sin(a) * r);
      position.push(p.x, p.y, p.z);
      if (ring < rings.length - 1) {
        const [a0, b0] = [ring * sides + s, ring * sides + ((s + 1) % sides)];
        index.push(a0, b0, a0 + sides, b0, b0 + sides, a0 + sides);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  if (flat) geometry.scale(...flat);
  geometry.computeVertexNormals();
  return geometry;
}

const cylinder = (top, bottom, height, sides = 18) => new THREE.CylinderGeometry(top, bottom, height, sides);

/** A flat shape on the ground. */
const flatShape = (geometry, color, y, opacity = 1) => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));
  mesh.rotation.x = -PI / 2;
  mesh.position.y = y;
  return mesh;
};
const shadow = (x, z, at = [0, 0]) => {
  const mesh = flatShape(new THREE.CircleGeometry(1, 28), 0x1c3a10, 0.035, 0.32);
  mesh.scale.set(x, z, 1);
  mesh.position.x = at[0];
  mesh.position.z = at[1];
  return mesh;
};

/** An uneven patch of ground. */
function patch(radius, color, y, seed, wobble = 0.09) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * PI * 2;
    const r = radius * (1 + wobble * (sin(a * 3 + seed) * 0.6 + sin(a * 5 + seed * 2) * 0.4));
    shape[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
  }
  return flatShape(new THREE.ShapeGeometry(shape), color, y);
}

const lidTurn = (open) => mix(-1.45, 1.0, open);

/** A comic eye that looks at +x. `lid` is the colour of the eyelid, and `open` how much it shows. */
function eye(size, { iris, lid, open = 1, sad = 0 } = {}) {
  const g = new THREE.Group();
  g.add(part(ball(size, size * 1.12, size, 18), 0xffffff, { shade: 0xe6e0ee, line: 0.7, merge: 0.03 }));
  const look = new THREE.Group();
  if (iris) look.add(part(ball(size * 0.7, size * 0.74, size * 0.74, 16), iris, { shade: iris, line: 0, at: [size * 0.36, 0, 0] }));
  const pupil = iris ? 0.46 : 0.6;
  look.add(part(ball(size * pupil, size * pupil * 1.15, size * pupil, 14), C.ink, { shade: C.ink, line: 0, at: [size * (iris ? 0.64 : 0.5), 0, 0] }));
  look.add(part(ball(size * 0.18, size * 0.18, size * 0.18, 8), 0xffffff, { shade: 0xffffff, line: 0, at: [size * 1.02, size * 0.24, size * 0.12] }));
  g.add(look);
  g.look = look;
  if (lid !== undefined) {
    // Half a shell, a bit bigger than the eye, that turns to open and close
    const shell = new THREE.SphereGeometry(size * 1.2, 20, 10, 0, PI * 2, 0, PI / 2);
    const top = part(shell, lid, { line: 0.7, merge: 0.03 });
    top.rotation.set(sad, 0, lidTurn(open));
    g.add(top);
    g.lid = top;
  }
  return g;
}

/** A leg that hangs from its hip, with its paw. */
function leg(points, color, { paw = color, sock, pawSize = 0.2, at }) {
  const g = group(at);
  g.add(part(loft(points, { sides: 14, steps: 14 }), color, {}));
  const [x, y, z, r] = points[points.length - 1];
  if (sock) {
    const [px, py, pz, pr] = points[points.length - 2];
    g.add(part(loft([[mix(px, x, 0.2), mix(py, y, 0.2), pz, mix(pr, r, 0.2) + 0.02], [x, y, z, r + 0.02]], { sides: 14, steps: 6 }), sock, { merge: 0.05 }));
  }
  g.add(part(ball(pawSize * 1.35, pawSize * 0.8, pawSize * 1.05, 18), paw, { at: [x + pawSize * 0.45, y, z], merge: 0.08 }));
  for (const side of [-1, 1]) {
    g.add(part(ball(0.03, pawSize * 0.32, 0.018, 8), C.ink, { shade: C.ink, line: 0, at: [x + pawSize * 1.72, y + 0.01, z + side * pawSize * 0.34] }));
  }
  return g;
}

function boneShape(length = 0.8, thick = 0.1) {
  const g = new THREE.Group();
  const end = length / 2;
  const options = { shade: 0xe0bd8d };
  g.add(part(loft([[-end, 0, 0, thick], [0, 0, 0, thick * 0.8], [end, 0, 0, thick]], { sides: 12, steps: 8 }), C.bone, options));
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    g.add(part(ball(thick * 1.45, thick * 1.35, thick * 1.3, 14), C.bone, { ...options, at: [x * (end + thick * 0.4), y * thick * 1.05, 0] }));
  }
  return g;
}

// ---------------------------------------------------------------- The sheepdog: a border collie, and its sheep

function collie() {
  const black = { shade: C.blackShade };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(shadow(1.75, 0.8), body);

  // Low in front and high behind: the way a border collie stalks its sheep
  body.add(part(loft([[-1.15, 1.28, 0, 0.46], [-0.5, 1.22, 0, 0.5], [0.2, 1.04, 0, 0.56], [0.72, 0.98, 0, 0.5]]), C.black, black));
  body.add(part(loft([[0.42, 0.72, 0, 0.42], [0.78, 0.9, 0, 0.5], [1.0, 1.12, 0, 0.43]], { steps: 12 }), C.white, { merge: 0.06 }));
  // The ruff: locks of white hair
  for (let i = 0; i < 7; i++) {
    const a = mix(-1.9, 1.9, i / 6);
    body.add(part(loft([[0.95, 1.02, 0, 0.17], [0.98 + cos(a) * 0.16, 0.86 - cos(a) * 0.34, sin(a) * 0.52, 0.15], [0.86, 0.66 - cos(a) * 0.36, sin(a) * 0.6, 0.02]], { sides: 10, steps: 8 }), C.white, { merge: 0.09 }));
  }

  const legs = {
    frontNear: leg([[0, 0, 0, 0.24], [-0.18, -0.36, 0.02, 0.17], [0.02, -0.76, 0.02, 0.14]], C.black, { at: [0.62, 0.92, 0.36], sock: C.white, paw: C.white }),
    frontFar: leg([[0, 0, 0, 0.24], [-0.12, -0.36, 0, 0.17], [0.2, -0.76, 0, 0.14]], C.black, { at: [0.62, 0.92, -0.36], sock: C.white, paw: C.white }),
    backNear: leg([[0, 0, 0, 0.36], [0.2, -0.46, 0.05, 0.22], [-0.22, -0.8, 0.05, 0.14], [-0.1, -1.05, 0.05, 0.13]], C.black, { at: [-1.05, 1.2, 0.3], sock: C.white, paw: C.white }),
    backFar: leg([[0, 0, 0, 0.36], [0.2, -0.46, -0.05, 0.22], [-0.22, -0.8, -0.05, 0.14], [-0.1, -1.05, -0.05, 0.13]], C.black, { at: [-1.05, 1.2, -0.3], sock: C.white, paw: C.white }),
  };
  body.add(...Object.values(legs));

  const tail = group([-1.5, 1.42, 0],
    part(loft([[0, 0, 0, 0.13], [-0.36, -0.2, 0, 0.25], [-0.72, -0.5, 0, 0.27], [-1.0, -0.54, 0, 0.2]]), C.black, black),
    part(loft([[-0.93, -0.55, 0, 0.225], [-1.16, -0.5, 0, 0.17], [-1.42, -0.36, 0, 0.02]], { steps: 10 }), C.white, { merge: 0.05 }));
  body.add(tail);

  const head = group([1.2, 1.5, 0]);
  head.scale.setScalar(1.12);
  body.add(head);
  head.add(part(ball(0.56, 0.54, 0.56), C.black, black));
  for (const z of [-1, 1]) {
    head.add(part(loft([[0.02, -0.1, z * 0.42, 0.24], [-0.14, -0.38, z * 0.5, 0.16], [-0.26, -0.58, z * 0.46, 0.02]], { sides: 10, steps: 8 }), C.black, black));
  }
  // White muzzle, and the white line between the eyes
  head.add(part(loft([[0.26, -0.16, 0, 0.36], [0.56, -0.2, 0, 0.28], [0.92, -0.2, 0, 0.2]]), C.white, { merge: 0.05 }));
  head.add(part(loft([[0.6, 0.02, 0, 0.13], [0.5, 0.24, 0, 0.1], [0.24, 0.5, 0, 0.09], [-0.12, 0.56, 0, 0.05]], { sides: 12 }), C.white, { line: 0 }));
  head.add(part(ball(0.12, 0.1, 0.14, 16), C.ink, { shade: C.ink, at: [1.1, -0.1, 0], merge: 0.02 }));
  head.add(part(ball(0.03, 0.025, 0.04, 8), 0xffffff, { shade: 0xffffff, line: 0, at: [1.19, -0.04, 0.03] }));
  // The mouth, open and happy, with its tongue
  const jaw = group([0.42, -0.36, 0],
    part(loft([[0, 0, 0, 0.18], [0.42, -0.06, 0, 0.11]], { sides: 12, steps: 8 }), C.white, { merge: 0.03 }),
    part(loft([[0.12, 0.09, 0, 0.12], [0.44, 0.06, 0, 0.12], [0.6, -0.12, 0, 0.1]], { sides: 12, steps: 10 }), C.pink, { merge: 0.02, line: 0.7 }));
  jaw.rotation.z = -0.22;
  head.add(jaw);
  const eyes = [-1, 1].map((z) => {
    const e = eye(0.2, { iris: z > 0 ? 0x4fb4ee : 0xb4692b, lid: C.black, open: 0.9, sad: z * -0.16 });
    e.position.set(0.4, 0.17, z * 0.29);
    e.rotation.y = z * -0.3;
    head.add(e);
    head.add(part(ball(0.05, 0.045, 0.085, 10), C.tan, { line: 0, at: [0.4, 0.44, z * 0.25] }));
    return e;
  });
  // Ears up, with the tip folded forward
  const ears = [-1, 1].map((z) => {
    const ear = group([-0.12, 0.38, z * 0.34],
      part(loft([[0, 0, 0, 0.22], [-0.05, 0.32, z * 0.08, 0.19], [0.02, 0.52, z * 0.13, 0.13]], { flat: [0.62, 1, 1], sides: 12, steps: 10 }), C.black, { ...black, merge: 0.06 }),
      part(loft([[0.02, 0.52, z * 0.13, 0.13], [0.2, 0.52, z * 0.18, 0.1], [0.32, 0.36, z * 0.2, 0.02]], { sides: 10, steps: 8 }), C.black, { ...black, merge: 0.06 }),
      part(loft([[0.12, 0.04, z * -0.01, 0.1], [0.08, 0.34, z * 0.07, 0.09]], { flat: [0.7, 1, 1], sides: 10, steps: 6 }), C.pink, { line: 0 }));
    ear.rotation.x = z * 0.22;
    head.add(ear);
    return ear;
  });

  return {
    root, body, head, legs, tail, eyes, ears, jaw,
    /** look: how much it turns its head to its right. pounce: how much it jumps to the sheep. */
    pose(t, { look = 0, pounce = 0, glad = 0 } = {}) {
      const breath = sin(t * 2.4);
      body.position.set(pounce * 0.35, breath * 0.018 + pounce * 0.38, 0);
      body.rotation.z = pounce * 0.2;
      head.rotation.set(sin(t * 0.7) * 0.05, look * -0.55, -0.1 + breath * 0.02 + pounce * 0.12 + glad * 0.25);
      jaw.rotation.z = -0.22 - pounce * 0.32 - abs(sin(t * 7)) * 0.05;
      tail.rotation.y = sin(t * (glad ? 13 : 2.2)) * (glad ? 0.5 : 0.18);
      tail.rotation.z = -0.1 - glad * 0.7 - pounce * 0.3;
      const step = max(0, sin(t * 0.9));
      legs.frontNear.rotation.z = step * 0.5 + pounce * 0.8;
      legs.frontFar.rotation.z = pounce * 0.65;
      legs.backNear.rotation.z = -pounce * 0.35;
      legs.backFar.rotation.z = -pounce * 0.3;
      const blink = (t % 4.1) < 0.13 ? 0 : 0.9;
      eyes.forEach((e) => { e.lid.rotation.z = lidTurn(blink); e.look.rotation.y = look * -0.25; });
      ears.forEach((ear, i) => { ear.rotation.z = -pounce * 0.4 + ((t + i) % 5.3 < 0.2 ? 0.2 : 0); });
    },
  };
}

function sheep({ old = false, seed = 1 } = {}) {
  const wool = old ? 0xc9c4d2 : C.wool;
  const shade = old ? 0x8d86a0 : C.woolShade;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(shadow(0.85, 0.62), body);
  body.add(part(ball(0.68, 0.52, 0.54), wool, { shade, at: [0, 0.98, 0], merge: 0.4 }));
  for (let i = 0; i < 26; i++) {
    // Evenly spread over the body
    const y = 1 - (i / 25) * 1.75;
    const r = Math.sqrt(max(0, 1 - y * y));
    const a = i * 2.39996 + seed;
    const size = mix(0.24, 0.31, random(i + seed * 9));
    body.add(part(ball(size, size, size, 14), wool, { shade, at: [cos(a) * r * 0.66, 0.98 + y * 0.46, sin(a) * r * 0.5], merge: 0.17 }));
  }
  const legs = [[0.36, 0.24], [0.36, -0.24], [-0.36, 0.24], [-0.36, -0.24]].map(([x, z]) => {
    const l = group([x, 0.6, z],
      part(cylinder(0.09, 0.075, 0.5, 12), C.face, { at: [0, -0.24, 0] }),
      part(cylinder(0.095, 0.11, 0.12, 12), C.ink, { shade: C.ink, at: [0.01, -0.52, 0] }));
    body.add(l);
    return l;
  });
  const head = group([0.72, 1.22, 0]);
  body.add(head);
  head.add(part(loft([[-0.04, 0.06, 0, 0.27], [0.2, -0.04, 0, 0.24], [0.4, -0.16, 0, 0.17]], { sides: 16, steps: 12 }), C.face, { merge: 0.05 }));
  for (const [x, y, z, s] of [[-0.02, 0.3, 0, 0.2], [-0.12, 0.28, 0.17, 0.17], [-0.12, 0.28, -0.17, 0.17], [0.12, 0.25, 0.08, 0.13]]) {
    head.add(part(ball(s, s, s, 14), wool, { shade, at: [x, y, z] }));
  }
  const ears = [-1, 1].map((z) => {
    const ear = group([-0.02, 0.1, z * 0.24], part(loft([[0, 0, 0, 0.07], [0, -0.03, z * 0.18, 0.1], [0, -0.1, z * 0.34, 0.03]], { sides: 10, steps: 8 }), C.face, { merge: 0.04 }));
    // The tag that farmers put on them: each one is a record
    ear.add(part(new THREE.BoxGeometry(0.04, 0.16, 0.14), C.yellow, { at: [0.09, -0.12, z * 0.24], merge: 0.02, line: 0.7 }));
    head.add(ear);
    const e = eye(0.095);
    e.position.set(0.24, 0.1, z * 0.155);
    e.rotation.y = z * -0.45;
    head.add(e);
    head.add(part(ball(0.012, 0.018, 0.02, 6), C.ink, { shade: C.ink, line: 0, at: [0.565, -0.14, z * 0.06] }));
    return ear;
  });
  body.add(part(ball(0.13, 0.13, 0.13, 12), wool, { shade, at: [-0.82, 1.1, 0] }));
  if (old) {
    // It comes from long ago: beard and glasses
    head.add(part(loft([[0.3, -0.3, 0, 0.14], [0.32, -0.52, 0, 0.12], [0.24, -0.78, 0, 0.02]], { sides: 12, steps: 10 }), 0xffffff, { merge: 0.04 }));
    for (const z of [-1, 1]) {
      head.add(part(new THREE.TorusGeometry(0.125, 0.02, 8, 24), C.yellow, { at: [0.34, 0.1, z * 0.17], turn: [0, PI / 2 - z * 0.45, 0], line: 0.5, merge: 0.01 }));
    }
  }
  return {
    root,
    pose(t, { walk = 0, hop = 0, graze = 0 } = {}) {
      body.position.y = abs(sin(t * 9)) * 0.07 * walk + hop * 0.45;
      body.rotation.z = sin(t * 9) * 0.04 * walk;
      head.rotation.z = -graze * 0.95 + sin(t * 1.7 + seed) * 0.05;
      head.position.y = 1.22 - graze * 0.24 + (graze ? sin(t * 8) * 0.015 * graze : 0);
      legs.forEach((l, i) => { l.rotation.z = sin(t * 12 + (i % 3 ? PI : 0)) * 0.45 * walk; });
      ears.forEach((ear, i) => { ear.rotation.x = (i ? 1 : -1) * (sin(t * 1.3 + seed * 2) * 0.08 - hop * 0.5); });
    },
  };
}

function hurdle(length) {
  const g = new THREE.Group();
  const wood = { shade: 0x9a6233 };
  for (const x of [-length / 2, length / 2]) g.add(part(cylinder(0.09, 0.1, 1.15, 10), C.wood, { ...wood, at: [x, 0.57, 0] }));
  for (const y of [0.4, 0.82]) g.add(part(new THREE.BoxGeometry(length + 0.2, 0.15, 0.08), C.wood, { ...wood, at: [0, y, 0.06], merge: 0.05 }));
  return g;
}

/** Where the history lands, from the centre of the backend. */
const FLOCK = [-0.15, 2.3];

function backend() {
  const root = new THREE.Group();
  root.add(patch(3.0, C.meadow, 0.02, 1.4));
  const dog = collie();
  dog.root.position.set(-1.1, 0, -0.1);
  dog.root.rotation.y = -0.5;
  root.add(dog.root);

  const places = [[2.15, -0.95, -2.3], [0.95, -1.75, -0.8], [2.3, 1.05, -2.5]];
  const flock = places.map(([x, z, turn], i) => {
    const s = sheep({ seed: i + 1 });
    s.root.position.set(x, 0, z);
    s.root.rotation.y = turn;
    s.root.scale.setScalar(0.95);
    root.add(s.root);
    return s;
  });
  const old = sheep({ old: true, seed: 5 });
  old.root.position.set(FLOCK[0], 0, FLOCK[1]);
  old.root.rotation.y = -1.0;
  root.add(old.root);
  for (const [x, z, turn, length] of [[0.35, -2.55, 0.1, 1.7], [2.2, -2.15, -0.55, 1.7], [3.1, -0.6, -1.4, 1.7]]) {
    const f = hurdle(length);
    f.position.set(x, 0, z);
    f.rotation.y = turn;
    root.add(f);
  }

  return {
    root,
    voice: v3(0.1, 2.95, 0.6), flock: v3(FLOCK[0] - 0.5, 2.1, FLOCK[1]), foot: v3(0, 0, 2.9), center: v3(0.15, 0.9, 0), radius: 2.95, view: [0.12, 0.42],
    /** One sheep tries to leave every now and then, and the dog brings it back. That is its whole job. */
    pose(t, { arrival = -1, attention = 0 } = {}) {
      const T = 8.5;
      const k = t % T;
      const away = arrival >= 0 ? 0 : during(k, 2.2, 4.6) - during(k, 5.1, 5.8);
      const caught = arrival >= 0 ? 0 : bump(k, 4.75, 5.3);
      const back = k > 5 && k < 6;
      const glad = during(arrival, 0.1, 0.3);
      dog.pose(t, { look: mix(mix(-0.35, 0.6, max(away, during(arrival, -0.5, 0))), 1.35, attention), pounce: max(caught, bump(arrival, 0.12, 0.35)), glad });
      flock.forEach((s, i) => {
        const [x, z, turn] = places[i];
        const runs = i === 2;
        s.root.position.set(x + (runs ? away * 0.35 : 0), 0, z + (runs ? away * 1.5 : 0));
        s.root.rotation.y = runs ? mix(turn, back ? 1.9 : -1.35, away > 0.02 ? 1 : 0) : turn;
        s.pose(t + i * 1.7, {
          walk: runs && away > 0.02 && away < 0.98 ? 1 : 0,
          hop: (runs ? caught : 0) + bump(arrival, 0.14 + i * 0.05, 0.34 + i * 0.05) * 0.6,
          graze: runs ? 0 : smooth(sin(t * 0.55 + i * 2.6) * 2.4) * (arrival > 0 ? 0 : 1),
        });
      });
      const born = clamp(arrival / 0.35);
      old.root.visible = arrival > 0;
      old.root.scale.setScalar(max(0.001, spring(born) * 1.08));
      old.pose(t, { hop: bump(arrival, 0.42, 0.6) * 0.4 });
    },
  };
}

// ---------------------------------------------------------------- The bloodhound, and its bones

function hound() {
  const tan = { shade: C.tanDark };
  const dark = { shade: 0x2b1914 };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(shadow(1.7, 0.75), body);

  body.add(part(loft([[-1.1, 1.42, 0, 0.45], [-0.45, 1.36, 0, 0.47], [0.3, 1.3, 0, 0.58], [0.8, 1.38, 0, 0.5]]), C.tan, tan));
  // The dark saddle over the back
  body.add(part(loft([[-1.0, 1.56, 0, 0.39], [-0.4, 1.52, 0, 0.43], [0.32, 1.5, 0, 0.5], [0.66, 1.6, 0, 0.36]]), C.saddle, { ...dark, line: 0.8, merge: 0.3 }));

  const front = [[0, 0, 0, 0.27], [0.02, -0.5, 0, 0.19], [0, -1.02, 0, 0.17]];
  const back = [[0, 0, 0, 0.38], [0.2, -0.5, 0, 0.24], [-0.18, -0.86, 0, 0.155], [-0.06, -1.14, 0, 0.15]];
  const legs = {
    frontNear: leg(front, C.tan, { at: [0.56, 1.18, 0.36], pawSize: 0.23 }),
    frontFar: leg(front, C.tan, { at: [0.56, 1.18, -0.36], pawSize: 0.23 }),
    backNear: leg(back, C.tan, { at: [-1.02, 1.3, 0.3], pawSize: 0.23 }),
    backFar: leg(back, C.tan, { at: [-1.02, 1.3, -0.3], pawSize: 0.23 }),
  };
  body.add(...Object.values(legs));

  const tail = group([-1.42, 1.62, 0],
    part(loft([[0, 0, 0, 0.17], [-0.38, 0.26, 0, 0.13], [-0.55, 0.72, 0, 0.09], [-0.42, 1.12, 0, 0.03]]), C.tan, tan));
  body.add(tail);

  const neck = group([0.85, 1.5, 0]);
  body.add(neck);
  neck.add(part(loft([[-0.1, -0.06, 0, 0.44], [0.3, 0.12, 0, 0.4], [0.62, 0.3, 0, 0.37]], { steps: 12 }), C.tan, tan));
  // Loose skin under the neck, and a red collar
  neck.add(part(loft([[0.12, -0.26, 0, 0.2], [0.4, -0.2, 0, 0.24], [0.68, -0.02, 0, 0.16]], { steps: 10 }), C.tan, tan));
  neck.add(part(new THREE.TorusGeometry(0.44, 0.075, 12, 32), C.red, { at: [0.22, 0.05, 0], turn: [0, PI / 2, 0.42], merge: 0.04 }));

  const head = group([0.78, 0.46, 0]);
  neck.add(head);
  head.add(part(loft([[-0.12, 0.1, 0, 0.46], [0.16, 0.08, 0, 0.47], [0.4, 0.0, 0, 0.36]], { steps: 12 }), C.tan, tan));
  // Dark cap, and the long muzzle with its hanging lips
  head.add(part(loft([[-0.34, 0.26, 0, 0.26], [-0.02, 0.3, 0, 0.3], [0.2, 0.32, 0, 0.17]], { steps: 10 }), C.saddle, { ...dark, line: 0 }));
  head.add(part(loft([[0.3, -0.04, 0, 0.33], [0.7, -0.08, 0, 0.29], [1.06, -0.08, 0, 0.25]]), 0xe0a064, { shade: 0xa8622c, merge: 0.06 }));
  for (const z of [-1, 1]) {
    head.add(part(loft([[0.42, -0.2, z * 0.2, 0.2], [0.72, -0.34, z * 0.23, 0.22], [1.02, -0.24, z * 0.17, 0.18]], { steps: 12 }), 0xe0a064, { shade: 0xa8622c, merge: 0.05 }));
    for (let i = 0; i < 3; i++) head.add(part(ball(0.022, 0.022, 0.022, 6), C.tanDark, { shade: C.tanDark, line: 0, at: [0.78 + i * 0.1, -0.22 - (i % 2) * 0.08, z * 0.435 - z * i * 0.02] }));
  }
  head.add(part(ball(0.15, 0.14, 0.19, 18), C.ink, { shade: C.ink, at: [1.28, 0.02, 0], merge: 0.02 }));
  head.add(part(ball(0.035, 0.03, 0.05, 8), 0xffffff, { shade: 0xffffff, line: 0, at: [1.38, 0.1, 0.04] }));
  // The wrinkles of the forehead
  for (const [x, y, r] of [[0.46, 0.3, 0.2], [0.36, 0.4, 0.23], [0.25, 0.49, 0.25]]) {
    head.add(part(loft([[x, y - 0.05, -r, 0.02], [x + 0.05, y + 0.02, -r * 0.5, 0.05], [x + 0.03, y - 0.03, 0, 0.045], [x + 0.05, y + 0.02, r * 0.5, 0.05], [x, y - 0.05, r, 0.02]], { sides: 8, steps: 16 }), C.tan, { ...tan, line: 0.7, merge: 0.015 }));
  }
  const eyes = [-1, 1].map((z) => {
    const e = eye(0.18, { iris: 0x7a4a20, lid: C.tan, open: 0.7, sad: z * 0.42 });
    e.position.set(0.44, 0.14, z * 0.29);
    e.rotation.y = z * -0.42;
    // The red lower eyelid that hangs
    e.add(part(loft([[0.02, -0.08, -0.18, 0.03], [0.15, -0.16, -0.07, 0.05], [0.15, -0.16, 0.07, 0.05], [0.02, -0.08, 0.18, 0.03]], { sides: 8, steps: 10 }), 0xd8584c, { line: 0.6, merge: 0.02 }));
    head.add(e);
    return e;
  });
  // The ears: what makes it a bloodhound
  const ears = [-1, 1].map((z) => {
    const ear = group([-0.02, 0.24, z * 0.42],
      part(loft([[0, 0, 0, 0.17], [0.02, -0.3, z * 0.34, 0.27], [0.06, -0.78, z * 0.42, 0.35], [0.1, -1.18, z * 0.4, 0.27], [0.14, -1.36, z * 0.36, 0.1]].map(([x, y, zz, r]) => [x, y, zz / 0.34, r]), { flat: [1, 1, 0.34], sides: 18, steps: 18 }), C.saddle, { ...dark, merge: 0.03 }));
    head.add(ear);
    return ear;
  });

  const mouth = group([0.98, -0.36, 0]);
  head.add(mouth);

  return {
    root, body, neck, head, mouth,
    /** down: how low the nose is. walk: how much it walks. dig: how much it digs. */
    pose(t, { down = 1, walk = 0, dig = 0, glad = 0, sniff = 1, attention = 0 } = {}) {
      const pace = t * 8.5;
      body.position.y = abs(sin(pace)) * 0.07 * walk + abs(sin(t * 16)) * 0.05 * dig + glad * abs(sin(t * 7)) * 0.16;
      body.rotation.z = -dig * 0.2 - down * 0.05;
      const sweep = sin(t * 1.15) * 0.32 * sniff * down - attention * 0.42;
      neck.rotation.set(0, sweep, mix(0.12, -1.22, down) + abs(attention) * 0.28 + sin(pace * 2) * 0.03 * walk);
      head.rotation.set(attention * sin(t * 1.3) * 0.12, sweep * mix(0.5, 1, abs(attention)), mix(-0.12, 0.52, down) + sin(t * 9) * 0.035 * sniff * down);
      const lean = -(body.rotation.z + neck.rotation.z + head.rotation.z);
      ears.forEach((ear, i) => {
        const z = i ? 1 : -1;
        ear.rotation.z = lean + sin(pace + i * 0.4) * 0.16 * walk + sin(t * 16 + i) * 0.1 * dig;
        ear.rotation.x = -z * (0.05 + abs(sin(pace)) * 0.18 * walk + abs(sin(t * 16)) * 0.22 * dig + glad * abs(sin(t * 7)) * 0.4);
      });
      const swing = (phase) => sin(pace + phase) * 0.5 * walk;
      const scratch = (phase) => (0.35 + sin(t * 16 + phase) * 0.6) * dig;
      legs.frontNear.rotation.z = swing(0) + scratch(0);
      legs.frontFar.rotation.z = swing(PI) + scratch(PI);
      legs.backNear.rotation.z = swing(PI) + dig * 0.18;
      legs.backFar.rotation.z = swing(0) + dig * 0.18;
      tail.rotation.x = sin(t * (glad || dig ? 14 : 4)) * (glad || dig ? 0.5 : 0.22);
      tail.rotation.z = -0.08 + sin(t * 1.4) * 0.05;
      const blink = (t % 5.2) < 0.18 ? 0 : 0.7 + glad * 0.15;
      eyes.forEach((e) => { e.lid.rotation.z = lidTurn(blink); });
    },
  };
}

function etl() {
  const facing = -0.5;
  const root = new THREE.Group();
  root.add(patch(2.2, 0xc98a52, 0.02, 4.2, 0.13), patch(1.75, C.earth, 0.025, 2.2, 0.12));
  const hole = [1.6, 0.85];
  const pit = patch(0.62, 0x3f2415, 0.04, 3, 0.1);
  pit.position.x = hole[0];
  pit.position.z = hole[1];
  root.add(pit);
  // The earth it has taken out, and the bones it has already found
  for (let i = 0; i < 9; i++) {
    const a = mix(-2.2, 0.7, i / 8);
    const s = mix(0.16, 0.3, random(i + 2));
    root.add(part(ball(s * 1.3, s, s * 1.2, 12), i % 3 ? C.earth : 0x8a522c, { shade: C.earthDark, merge: 0.04, at: [hole[0] + cos(a) * 0.78, s * 0.3, hole[1] + sin(a) * 0.72] }));
  }
  const pile = [[-1.15, 0.12, 1.3, 0.3, 0], [-0.8, 0.12, 1.55, -0.6, 0], [-0.98, 0.33, 1.42, 1.0, 0.05]];
  for (const [x, y, z, turn, tilt] of pile) {
    const b = boneShape(0.62, 0.095);
    b.position.set(x, y, z);
    b.rotation.set(0, turn, tilt);
    root.add(b);
  }
  const dog = hound();
  const home = v3(-0.5, 0, -0.35);
  root.add(dog.root);
  const buried = v3(hole[0] + 0.12, 0.24, hole[1] - 0.1);
  const bone = boneShape(0.85, 0.115);
  root.add(bone);
  const clods = Array.from({ length: 14 }, (_, i) => {
    const s = mix(0.07, 0.15, random(i));
    const clod = part(ball(s, s, s, 8), i % 2 ? C.earth : 0x7d4826, { shade: C.earthDark });
    root.add(clod);
    return clod;
  });

  const placeDog = (position, turn) => { dog.root.position.copy(position); dog.root.rotation.y = turn; };

  return {
    root, dog, bone,
    voice: v3(0.75, 3.0, 0.3), foot: v3(0, 0, 2.1), center: v3(0.1, 0.95, 0.1), radius: 2.35, view: [0.2, 0.42],
    pose(t, { attention = 0 } = {}) {
      placeDog(home, facing);
      dog.pose(t, { down: mix(0.92, 0, attention), attention });
      clods.forEach((clod) => { clod.visible = false; });
      bone.visible = true;
      bone.position.copy(buried);
      bone.rotation.set(0.2, 0.5, 1.05);
    },
    /** Digs up the bone, takes it along the trail and throws it to the flock. k goes from 0 to 1. */
    deliver(t, k, trail, target) {
      const digging = during(k, 0.0, 0.03) - during(k, 0.2, 0.23);
      const found = during(k, 0.21, 0.26);
      const walked = during(k, 0.36, 0.66);
      const walking = clamp(min((k - 0.36) / 0.03, (0.66 - k) / 0.03));
      const thrown = clamp((k - 0.7) / 0.09);
      const local = (world) => root.worldToLocal(world.clone());

      // From its hole to the trail, and along it
      const along = max(0, walked);
      const point = local(trail.getPointAt(along * 0.8));
      const joined = during(k, 0.34, 0.42);
      const position = home.clone().lerp(point, joined);
      const ahead = local(trail.getPointAt(min(1, along * 0.8 + 0.05)));
      const heading = atan2(-(ahead.z - point.z), ahead.x - point.x);
      placeDog(position, mix(facing, heading, during(k, 0.32, 0.4)));
      dog.pose(t, {
        down: mix(1, 0, found) + bump(k, 0.67, 0.71) * 0.35,
        dig: digging, walk: walking, sniff: k < 0.03 ? 1 : 0, glad: during(k, 0.82, 0.86) + bump(k, 0.25, 0.33), attention: -0.8 * during(k, 0.84, 0.9),
      });

      clods.forEach((clod, i) => {
        const life = (t * 1.5 + i / clods.length) % 1;
        clod.visible = digging > 0.5;
        const side = (random(i + 7) - 0.5) * 1.5;
        const far = 0.35 + life * mix(1.8, 3.2, random(i + 3));
        clod.position.set(hole[0] - cos(facing) * far, 0.1 + life * (1 - life) * mix(4.5, 8, random(i)), hole[1] + sin(facing) * far + side * (0.3 + life));
      });

      // The bone: in the hole, in the mouth, and through the air
      dog.root.updateWorldMatrix(true, true);
      const inMouth = local(dog.mouth.getWorldPosition(v3(0, 0, 0)));
      const landed = local(target);
      const popped = clamp((k - 0.21) / 0.06);
      const air = buried.clone().lerp(inMouth, smooth(popped));
      air.y += sin(popped * PI) * 1.1;
      if (thrown > 0) {
        air.copy(inMouth).lerp(landed, thrown);
        air.y += sin(thrown * PI) * 1.7;
      }
      bone.position.copy(air);
      bone.rotation.set(0, mix(0.5, dog.root.rotation.y + PI / 2, popped), mix(1.05, 0, popped) + popped * (1 - popped) * 24 + thrown * PI * 4);
      bone.visible = thrown < 1;
    },
  };
}

// ---------------------------------------------------------------- Not drawn yet: a plain grey board

function board() {
  const root = new THREE.Group();
  const s = new THREE.Shape();
  const outline = [[-1.2, 0], [-1.2, 1.2], [-1.55, 1.75], [-1.35, 1.85], [-1.0, 1.55], [0.45, 1.55], [0.6, 2.15], [0.75, 2.5], [1.0, 2.2], [1.6, 1.95], [1.6, 1.65], [1.1, 1.5], [0.95, 0.9], [0.95, 0], [0.55, 0], [0.5, 0.75], [-0.7, 0.75], [-0.8, 0]];
  outline.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
  const geometry = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false });
  root.add(shadow(1.6, 0.6), part(geometry, C.grey, { at: [0, 0.12, -0.08] }), part(new THREE.BoxGeometry(2.9, 0.14, 0.7), 0xa9a5a0, { at: [-0.05, 0.07, 0] }));
  return {
    root, voice: v3(0.6, 2.9, 0), foot: v3(0, 0, 1.0), center: v3(0, 1, 0), radius: 2.3, view: [0, 0.4],
    pose(t, { hop = 0 } = {}) { root.children[1].position.y = 0.12 + hop * 0.5; },
  };
}

// ---------------------------------------------------------------- The world

/** Where each repository stands, and how it is drawn. The ones that are missing get a grey board. */
const STATIONS = {
  'k9x-oas-definition': { at: [0, -6.3], turn: 0 },
  'k9x-oas-generator-archetype': { at: [-6.1, -2.3], turn: 0 },
  'k9x-backend': { at: [0, 0.2], turn: 0, draw: backend },
  'k9x-frontend': { at: [6.1, -2.3], turn: PI },
  'k9x-etl': { at: [-2.9, 5.6], turn: 0, draw: etl },
};

/** The trails between them: the points of each curve on the ground. */
const TRAILS = {
  'contract-archetype': [[-1.9, -6.3], [-4.4, -5.9], [-5.9, -3.9]],
  'archetype-backend': [[-5.6, 0.1], [-4.7, 1.7], [-2.9, 1.7]],
  'contract-frontend': [[1.9, -6.3], [4.4, -5.9], [5.9, -3.9]],
  'frontend-backend': [[5.6, 0.1], [4.9, 1.8], [3.2, 1.9]],
  'etl-backend': [[-0.4, 6.5], [2.0, 6.5], [4.5, 5.5], [4.3, 4.0], [1.5, 3.3]],
};

const trailCurve = (points) => new THREE.CatmullRomCurve3(points.map(([x, z]) => v3(x, 0, z)));

function pawPrint() {
  const shape = (r, x, y, sx = 1) => {
    const g = new THREE.CircleGeometry(r, 14);
    g.scale(sx, 1, 1);
    g.translate(x, y, 0);
    return g.toNonIndexed().attributes.position.array;
  };
  const toes = [[-0.02, 0.17], [0.1, 0.08], [0.1, -0.08], [-0.02, -0.17]];
  const flat = [...shape(0.115, -0.12, 0, 0.9), ...toes.flatMap(([x, y]) => [...shape(0.052, x + 0.04, y, 1.3)])];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  return g;
}

function trail(points, twoWay) {
  const curve = trailCurve(points);
  const length = curve.getLength();
  const root = new THREE.Group();
  const geometry = pawPrint();
  const prints = [];
  const lanes = twoWay ? [[0.32, 1], [-0.32, -1]] : [[0, 1]];
  for (const [offset, way] of lanes) {
    const count = max(3, Math.round(length / 0.52));
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const p = curve.getPointAt(u);
      const d = curve.getTangentAt(u);
      const side = offset + (i % 2 ? 0.13 : -0.13);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: C.white }));
      const holder = new THREE.Group();
      holder.position.set(p.x - d.z * side, 0.05, p.z + d.x * side);
      holder.rotation.y = atan2(-d.z * way, d.x * way);
      mesh.rotation.x = -PI / 2;
      mesh.scale.setScalar(1.45);
      holder.add(mesh);
      root.add(holder);
      prints.push({ mesh, order: way > 0 ? u : 1 - u });
    }
  }
  const pale = new THREE.Color(0x4c8a2c);
  const lit = new THREE.Color(0xfffdf0);
  return {
    curve, root, middle: curve.getPointAt(0.5).setY(0.1),
    /** The prints light up one after the other, in the direction of what travels. */
    pose(t, { on = false, still = false } = {}) {
      for (const { mesh, order } of prints) {
        const wave = still ? 1 : max(0, 1 - ((((t * 0.55 - order) % 1) + 1) % 1) * 1.7);
        mesh.material.color.copy(pale).lerp(lit, on ? max(0.55, wave) : wave);
        mesh.scale.setScalar(1.45 * (on ? 1.2 : 1) * (1 + (still ? 0 : wave * 0.15)));
      }
    },
  };
}

function island() {
  const root = new THREE.Group();
  const R = 9.2;
  const lathe = (points, color, options) => part(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 72), color, options);
  root.add(lathe([[0.001, -4.2], [1.3, -3.9], [2.6, -3.2], [4.4, -2.5], [6.2, -1.9], [7.9, -1.2], [9.0, -0.5]], C.earth, { shade: C.earthDark }));
  root.add(lathe([[R - 0.3, -0.62], [R + 0.04, -0.5], [R + 0.12, -0.25], [R, -0.05], [R - 0.2, 0], [R - 0.5, -0.02]], C.grass, { shade: C.grassDark }));
  root.add(flatShape(new THREE.CircleGeometry(R - 0.2, 72), C.grass, 0));
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * PI * 2;
    const size = mix(0.5, 0.75, random(i + 20));
    root.add(part(ball(size, size * 0.62, size, 16), C.grass, { shade: C.grassDark, at: [cos(a) * R * 0.965, -0.4, sin(a) * R * 0.965] }));
  }
  // Old bones in the cliff: there is history down there
  for (const [a, y, r, turn] of [[1.95, -1.45, 7.35, 0.5], [1.2, -1.6, 7.0, -0.4], [2.6, -1.5, 7.22, 0.2], [0.55, -1.5, 7.22, 0.7]]) {
    const b = boneShape(0.8, 0.13);
    b.position.set(cos(a) * r, y, sin(a) * r);
    b.rotation.set(0, PI / 2 - a, turn);
    root.add(b);
  }
  // Grass, flowers, and what a dog cannot do without: a hydrant and a ball
  for (let i = 0; i < 40; i++) {
    const a = random(i + 50) * PI * 2;
    const r = Math.sqrt(random(i + 90)) * 8;
    const [x, z] = [cos(a) * r, sin(a) * r];
    const taken = [...Object.values(STATIONS).map((s) => [...s.at, 3.3]), ...Object.values(TRAILS).flatMap((points) => trailCurve(points).getPoints(12)).map((p) => [p.x, p.z, 0.8])];
    if (taken.some(([sx, sz, sr]) => hypot(x - sx, z - sz) < sr)) continue;
    if (i % 4 === 0) {
      const color = [C.red, C.yellow, 0xffffff][i % 3];
      for (let k = 0; k < 5; k++) root.add(part(ball(0.09, 0.05, 0.09, 8), color, { at: [x + cos(k * 1.257) * 0.11, 0.2, z + sin(k * 1.257) * 0.11], line: 0.6 }));
      root.add(part(ball(0.07, 0.07, 0.07, 8), i % 3 === 1 ? 0xffffff : C.yellow, { at: [x, 0.23, z], line: 0 }));
    } else {
      for (const lean of [-1, 0, 1]) root.add(part(loft([[x + lean * 0.06, 0, z, 0.05], [x + lean * 0.17, 0.3 - abs(lean) * 0.08, z, 0.008]], { sides: 6, steps: 4 }), C.grassDark, { line: 0.5 }));
    }
  }
  const red = { shade: 0xa01c1c, merge: 0.04 };
  root.add(group([7.2, 0, 2.7], shadow(0.6, 0.5),
    part(cylinder(0.44, 0.48, 0.18), C.red, { ...red, at: [0, 0.09, 0] }),
    part(cylinder(0.33, 0.36, 0.95), C.red, { ...red, at: [0, 0.6, 0] }),
    part(cylinder(0.42, 0.42, 0.13), C.red, { ...red, at: [0, 1.08, 0], merge: 0.03 }),
    part(ball(0.34, 0.3, 0.34), C.red, { ...red, at: [0, 1.15, 0] }),
    part(cylinder(0.09, 0.11, 0.18, 8), C.yellow, { at: [0, 1.5, 0] }),
    part(cylinder(0.16, 0.16, 0.95, 14), C.yellow, { at: [0, 0.74, 0], turn: [0, 0, PI / 2] }),
    part(cylinder(0.19, 0.19, 0.24, 14), C.yellow, { at: [0, 0.7, 0.36], turn: [PI / 2, 0, 0], merge: 0.05 })));
  const ballToy = group([5.7, 0.27, 6.0], part(ball(0.27), 0xd8ef3e, { shade: 0x9fbb1f }),
    part(new THREE.TorusGeometry(0.262, 0.022, 8, 30), 0xffffff, { shade: 0xffffff, line: 0, turn: [0.6, 0.5, 0] }));
  root.add(ballToy, shadow(0.32, 0.26, [5.7, 6.02]));
  return root;
}

function clouds() {
  const root = new THREE.Group();
  for (const [x, y, z, s] of [[-13, -3.5, -9, 1.5], [12, -2, -13, 1.9], [13.5, -5, 3, 1.3], [-12, -7, 5, 1.2], [1, -1, -19, 1.7]]) {
    const cloud = new THREE.Group();
    for (const [cx, cy, r] of [[-1.1, 0, 0.7], [-0.3, 0.35, 0.95], [0.65, 0.2, 0.8], [1.35, -0.05, 0.55]]) {
      cloud.add(part(ball(r, r * 0.8, r * 0.7), 0xffffff, { shade: 0xcdeaf6, at: [cx, cy, 0], merge: 0.6 }));
    }
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(s);
    root.add(cloud);
  }
  return root;
}

/** Lines that shoot out of a point, as in a comic, when the bone becomes a sheep. */
function burst() {
  const root = new THREE.Group();
  const star = new THREE.Shape();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * PI * 2;
    const r = i % 2 ? 0.95 : 1.5 + random(i % 24) * 0.45;
    star[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
  }
  const layer = (color, scale, z) => {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    mesh.renderOrder = 10 + z;
    mesh.scale.setScalar(scale);
    mesh.position.z = z;
    return mesh;
  };
  root.add(layer(C.ink, 1.1, -0.02), layer(C.red, 1, 0), layer(C.yellow, 0.68, 0.02), layer(0xffffff, 0.36, 0.04));
  root.visible = false;
  return root;
}

// ---------------------------------------------------------------- Scene

const STEP_SECONDS = 7;
const DELIVERY_SECONDS = 13;

export function createScene({ canvas, data, reducedMotion, onPick, onFrame, onStepEnd }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.35, maxPolarAngle: 1.32 });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };

  scene.add(island(), clouds());
  const pop = burst();
  scene.add(pop);
  const ring = flatShape(new THREE.RingGeometry(0.93, 1, 64), C.yellow, 0.06);
  scene.add(ring);

  // Invisible and generous shapes, so that a finger does not have to be precise
  const targets = [];
  const target = (geometry, position, kind, id) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ visible: false }));
    mesh.position.copy(position);
    mesh.userData = { kind, id };
    scene.add(mesh);
    targets.push(mesh);
  };

  const characters = new Map();
  for (const { id } of data.repositories) {
    const station = STATIONS[id];
    const drawn = Boolean(station.draw);
    const c = drawn ? station.draw() : board();
    c.root.position.set(station.at[0], 0, station.at[1]);
    c.root.rotation.y = station.turn;
    if (!drawn) c.root.scale.setScalar(0.95);
    scene.add(c.root);
    c.root.updateMatrixWorld(true);
    const at = c.root.position;
    // The points are given without the turn of the station: they are where things are seen
    characters.set(id, { ...c, id, drawn, world: { voice: c.voice.clone().add(at), foot: c.foot.clone().add(at), center: c.center.clone().add(at) } });
    target(new THREE.SphereGeometry(c.radius * 0.82, 12, 8).scale(1, 0.7, 0.85), characters.get(id).world.center, 'repository', id);
  }
  const trails = new Map();
  for (const { id, twoWay } of data.connections) {
    const t = trail(TRAILS[id], twoWay);
    scene.add(t.root);
    trails.set(id, t);
    target(new THREE.TubeGeometry(t.curve, 12, 0.5, 6), v3(0, 0, 0), 'connection', id);
  }
  const flockSpot = characters.get('k9x-backend').root.localToWorld(v3(FLOCK[0], 0.5, FLOCK[1]));
  const flockVoice = characters.get('k9x-backend').flock.clone().add(characters.get('k9x-backend').root.position);

  // ---- Camera

  const goal = { from: null, to: null, start: 0 };
  let clock = 0;
  let size = { width: 1, height: 1 };

  /** A place for the camera from which a ball of this radius is seen whole. */
  function shot(center, radius, [side, up] = [0, 0.62]) {
    const v = THREE.MathUtils.degToRad(camera.fov / 2);
    const across = Math.atan(Math.tan(v) * camera.aspect);
    const distance = radius / sin(min(v, across));
    return { target: center.clone(), position: center.clone().add(v3(sin(side) * cos(up), sin(up), cos(side) * cos(up)).multiplyScalar(distance)) };
  }
  // The island is wide and seen from above, so its width is what has to fit
  const whole = () => {
    const across = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = max(9.4 / (across * camera.aspect), 7.1 / across) + 3;
    const up = 0.76;
    const center = v3(0, -0.2, 0.45);
    return { target: center, position: center.clone().add(v3(0, sin(up), cos(up)).multiplyScalar(distance)) };
  };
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
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(goal.from.position, goal.to.position, e);
    controls.target.lerpVectors(goal.from.target, goal.to.target, e);
    if (k === 1) goal.to = null;
  }

  // ---- What is happening: nothing, a selection, or a step of the animation

  const state = { kind: null, id: null, step: -1, time: 0, paused: false, ended: false, beat: '' };
  let asleep = false;

  function frameSelection(seconds) {
    if (state.step >= 0) { state.beat = ''; return; }
    if (state.kind === 'repository') {
      const c = characters.get(state.id);
      return move(shot(c.world.center.clone().add(v3(0, 0.35, 0)), c.radius * 1.12, c.view), seconds);
    }
    if (state.kind === 'connection') {
      const { from, to } = data.connections.find((c) => c.id === state.id);
      return move(between(from, to), seconds);
    }
    move(whole(), seconds);
  }
  function between(from, to) {
    const [a, b] = [characters.get(from), characters.get(to)];
    const center = a.world.center.clone().lerp(b.world.center, 0.5);
    return shot(center, a.world.center.distanceTo(b.world.center) / 2 + 2.3, [0.05, 0.6]);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas.parentElement;
    if (!width || !height) return;
    size = { width, height };
    const ratio = min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    shared.uDots.value = (width < 500 ? 3.6 : 5) * ratio;
    controls.minDistance = 6;
    controls.maxDistance = whole().position.length() * 1.35;
    frameSelection(0);
  }

  // ---- The steps

  const stepSeconds = () => (data.animation[state.step].connections.includes('etl-backend') ? DELIVERY_SECONDS : STEP_SECONDS);

  /** Moves the camera once, when the animation gets to that moment. */
  function beat(name, to, seconds) {
    if (state.beat === name) return;
    state.beat = name;
    move(to(), seconds);
  }

  function playDelivery(k, t) {
    const hound = characters.get('k9x-etl');
    const flock = characters.get('k9x-backend');
    if (k < 0.33) beat('dig', () => shot(hound.world.center.clone().add(v3(0.3, 0.3, 0)), 2.7, [0.35, 0.36]), 1.1);
    else if (k < 0.62) beat('walk', () => shot(v3(2.3, 0.8, 3.9), 5.7, [0.1, 0.62]), 1.6);
    else beat('flock', () => shot(v3(1.2, 1.0, 1.9), 3.7, [0.05, 0.42]), 1.6);
    hound.deliver(t, k, trails.get('etl-backend').curve, flockSpot);
    const arrival = (k - 0.79) / 0.21;
    flock.pose(t, { arrival: max(arrival, -0.5) });
    const flash = clamp((k - 0.775) / 0.055);
    pop.visible = flash > 0 && flash < 1;
    pop.position.copy(flockSpot).add(v3(0, 0.5, 0));
    pop.scale.setScalar(0.25 + spring(flash) * 1.0);
    pop.quaternion.copy(camera.quaternion);
    pop.rotateZ(flash * 0.5);
    pop.position.add(camera.getWorldDirection(v3(0, 0, 0)).multiplyScalar(-1.6));
  }

  /** The steps whose dogs are not drawn yet: the camera goes there and they hop. */
  function playPlain(step, k, t) {
    beat('plain', () => {
      const [a, b] = step.connections.length === 1 ? step.characters : [];
      if (b) return between(a, b);
      if (step.characters.length === 1) { const c = characters.get(step.characters[0]); return shot(c.world.center, c.radius * 1.2, c.view); }
      return whole();
    }, 1.1);
    for (const id of step.characters) {
      const c = characters.get(id);
      if (!c.drawn) c.pose(t, { hop: abs(sin(t * 5)) * (k < 0.5 ? 1 : 0) });
    }
  }

  // ---- Every frame

  const onScreen = v3(0, 0, 0);
  const frame = {
    width: 0, height: 0, speaker: null, sounds: [],
    /** Where something is on the screen, in pixels. */
    point(kind, id) {
      const spot = kind === 'connection' ? trails.get(id).middle
        : kind === 'voice' ? (id === 'flock' ? flockVoice : characters.get(id).world.voice)
          : characters.get(id).world.foot;
      onScreen.copy(spot).project(camera);
      const [x, y] = [onScreen.x, onScreen.y];
      return { x: (x + 1) / 2 * size.width, y: (1 - y) / 2 * size.height, visible: onScreen.z < 1 && abs(x) < 1.02 && abs(y) < 1.02 };
    },
    /** Where a connection goes on the screen, as an angle. */
    angle(id) {
      const { curve } = trails.get(id);
      const [a, b] = [curve.getPointAt(0.35).project(camera), curve.getPointAt(0.65).project(camera)];
      return atan2((a.y - b.y) * size.height, (b.x - a.x) * size.width);
    },
    /** In the animation only its own names are seen; close to a dog, no names get in the way. */
    shows(kind, id) {
      if (state.step >= 0) return kind === 'repository' && !data.animation[state.step].connections.includes('etl-backend') && data.animation[state.step].characters.includes(id);
      if (state.kind === 'repository') return false;
      if (state.kind === 'connection') return kind === 'repository' || id === state.id;
      return true;
    },
  };

  function draw() {
    const still = reducedMotion.matches;
    // A still that already says something: the dog looks at a sheep, and the hound sniffs
    const t = still ? 0.9 : clock;
    pop.visible = false;
    for (const c of characters.values()) {
      // The one that is selected looks at the reader
      const attention = state.kind === 'repository' && state.id === c.id ? (still ? 1 : during(state.time, 0.3, 1.1)) : 0;
      c.pose(t, { attention });
    }
    const step = data.animation[state.step];
    let k = 0;
    if (step) {
      k = still ? 0.93 : clamp(state.time / stepSeconds());
      if (step.connections.includes('etl-backend')) playDelivery(k, still ? 0.9 : state.time);
      else playPlain(step, still ? 1 : k, still ? 0 : state.time);
    }
    for (const [id, tr] of trails) tr.pose(t, { still, on: step ? step.connections.includes(id) : state.kind === 'connection' && state.id === id });

    ring.visible = state.kind === 'repository' && !step;
    if (ring.visible) {
      const c = characters.get(state.id);
      const r = c.radius * (still ? 1.02 : 1.02 + sin(t * 4) * 0.02);
      ring.position.set(c.root.position.x, 0.06, c.root.position.z);
      ring.scale.set(r, r, 1);
    }

    moveCamera();
    controls.update();
    // The line keeps its width on the screen, whatever the distance
    const unitsPerPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target) / size.height;
    shared.uInk.value = unitsPerPixel * (size.width < 500 ? 1.5 : 2.4);
    renderer.render(scene, camera);

    frame.width = size.width;
    frame.height = size.height;
    frame.speaker = !step && state.kind === 'repository' ? state.id : null;
    frame.sounds = step ? step.sounds.filter((s) => k >= s.from && k <= s.to) : [];
    onFrame(frame);

    if (step && !still && !state.ended && state.time >= stepSeconds()) {
      state.ended = true;
      onStepEnd();
    }
  }

  let last = 0;
  function tick(now) {
    // A tab that comes back after a while goes on from where it was
    const delta = min((now - last) / 1000, 0.05);
    last = now;
    if (!state.paused) { clock += delta; state.time += delta; }
    draw();
  }

  // ---- Fingers and mouse

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function hit(event) {
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(targets)[0]?.object.userData;
  }
  let pressed = null;
  let fingers = 0;
  canvas.addEventListener('pointerdown', (event) => {
    fingers += 1;
    pressed = fingers === 1 ? { x: event.clientX, y: event.clientY } : null;
    goal.to = null;
  });
  canvas.addEventListener('pointerup', (event) => {
    fingers = max(0, fingers - 1);
    const tapped = pressed && hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 8;
    pressed = null;
    const found = tapped && state.step < 0 && hit(event);
    if (found) onPick(found.kind, found.id);
  });
  canvas.addEventListener('pointercancel', () => { fingers = max(0, fingers - 1); pressed = null; });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' && !event.buttons) canvas.style.cursor = state.step < 0 && hit(event) ? 'pointer' : 'grab';
  });

  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();
  renderer.setAnimationLoop(tick);

  const begin = (changes, seconds) => {
    Object.assign(state, { kind: null, id: null, step: -1, time: 0, paused: false, ended: false, beat: '' }, changes);
    if (state.step < 0) frameSelection(seconds);
  };
  return {
    isDrawn: (id) => characters.get(id).drawn,
    select: (kind, id) => begin({ kind, id }, 1.1),
    play: (step) => begin({ step }),
    stop: () => begin({}, 1.1),
    pause: (paused) => { state.paused = paused; },
    sleep(value) {
      if (asleep === value) return;
      asleep = value;
      renderer.setAnimationLoop(value ? null : tick);
      if (!value) resize();
    },
    /** For the checks: goes to a moment of the step that is playing. */
    seek(k) { state.time = k * stepSeconds(); },
  };
}
