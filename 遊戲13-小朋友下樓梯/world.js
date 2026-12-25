// 場景：材質、天空雲海、木平台、道具。座標：前進方向是 -Z（程式裡用 d 表示前進距離，z = -d）
import * as THREE from 'three';
import { GEO } from './models.js?v=2';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const COL = { yellow: 0xe8a90c, blue: 0x1f6db0, red: 0xb0141c };
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const reseed = s => { seed = s; };

const loader = new THREE.TextureLoader();
export const texReady = [];
function tex(id, srgb = true) {
  let t; texReady.push(new Promise(ok => { t = loader.load(`pic/opt/${id}.jpg?v=1`, ok, undefined, () => ok()); }));
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const T = { wood: tex('TX001'), cheese: tex('TX002'), cloud: tex('TX003', false), sign: tex('TX004'), block: tex('TX005') };

const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.75 }, o));
export const M = {
  plank: std({ map: T.wood, bumpMap: T.wood, bumpScale: 0.6, vertexColors: true, roughness: 0.66 }),
  skirt: std({ map: T.wood, color: 0x8c5a46, roughness: 0.8 }),
  dark: std({ color: 0x2a160d, roughness: 1 }),
  nail: std({ color: 0x3a2214, roughness: 0.6 }),
  post: std({ color: 0x40241a, roughness: 0.7 }),
  brass: std({ color: 0x8a5a20, roughness: 0.4, metalness: 0.5 }),
  chain: std({ color: 0x4a3a34, roughness: 0.6 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffe9a0, toneMapped: false }),
  sign: std({ map: T.sign }), block: std({ map: T.block, roughness: 0.55 }),
  white: std({ color: 0xf0e8de, roughness: 0.5 }), redp: std({ color: 0xc0202a, roughness: 0.5 }), bluep: std({ color: 0x2b78b4, roughness: 0.5 }),
  cheeseY: std({ color: 0xf5b61e, roughness: 0.45 }), hole: std({ color: 0xc27c10, roughness: 0.7 }),
};
for (const k in COL) M['bar_' + k] = std({ color: COL[k], roughness: 0.46, bumpMap: T.wood, bumpScale: 0.9 });

/* ---------- 天空與雲海 ---------- */
export function makeSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){ float h = normalize(p).y;
      vec3 a = vec3(.835,.810,.765), b = vec3(.630,.665,.685), c = vec3(.330,.395,.455);
      vec3 col = mix(a, b, smoothstep(.0,.13,h)); col = mix(col, c, smoothstep(.10,.36,h)); gl_FragColor = vec4(col,1.); }`,
  }));
  sky.renderOrder = -2; scene.add(sky);
  const u = { map: { value: T.cloud }, t: { value: 0 }, cam: { value: new THREE.Vector3() } };
  const cloud = new THREE.Mesh(new THREE.PlaneGeometry(760, 760).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position,1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `uniform sampler2D map; uniform float t; uniform vec3 cam; varying vec3 w;
      void main(){ vec2 q = w.xz; float d = length(q - cam.xz); q = mat2(.829,-.559,.559,.829) * q + vec2(37.,61.);
        float a = dot(texture2D(map, q*.0068 + vec2(t*.0011, .1)).rgb, vec3(.333));
        float b = dot(texture2D(map, q.yx*.0027 + vec2(.3, t*.0006)).rgb, vec3(.333));
        float h = clamp(((a*.6 + b*.4) - .76) / .17, 0., 1.);
        vec3 col = mix(vec3(.520,.565,.690), vec3(.695,.695,.765), smoothstep(.0,.45,h));
        col = mix(col, vec3(.835,.812,.832), smoothstep(.40,1.,h));
        col = mix(col, vec3(.785,.775,.805), smoothstep(60.,220.,d)*.5);
        col = mix(col, vec3(.830,.808,.775), smoothstep(190.,375.,d));
        gl_FragColor = vec4(col,1.); }`,
  }));
  cloud.position.y = -10; cloud.renderOrder = -1; scene.add(cloud);
  return { cloud, update(cam, time) { sky.position.copy(cam.position); cloud.position.x = cam.position.x; cloud.position.z = cam.position.z; u.t.value = time; u.cam.value.copy(cam.position); }, sky };
}

/* ---------- 木平台 ---------- */
const WOODS = [0xf0d8c6, 0xe6ccb8, 0xd8bca8, 0xfae4d2, 0xceb29e, 0xecd3c0];
const C = new THREE.Color();
function plankGeo(w, l, tint) {
  const g = new RoundedBoxGeometry(w, 0.14, l, 1, 0.022), p = g.attributes.position, uv = g.attributes.uv;
  const ou = rnd() * 3, ov = rnd() * 3, k = 0.46, col = new Float32Array(p.count * 3); C.set(tint).multiplyScalar(0.92 + rnd() * 0.12);
  for (let i = 0; i < p.count; i++) { uv.setXY(i, ou + p.getX(i) * k, ov + p.getZ(i) * k * 0.62); col.set([C.r, C.g, C.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
function box(w, h, l, x, y, z) { const g = new THREE.BoxGeometry(w, h, l), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) Math.abs(n.getX(i)) > 0.5 ? uv.setXY(i, p.getY(i) * 0.4, p.getZ(i) * 0.3) : uv.setXY(i, p.getY(i) * 0.4 + 0.4, p.getX(i) * 0.3);
  g.translate(x, y, z); return g; }

// 以平台中心為原點、頂面 y=0；narrow＝三片板的窄橋、兩端黃色
export function makePlatform({ w, l, bar = 'yellow', narrow = false }) {
  const G = new THREE.Group(), planks = [], nails = [], skirts = [];
  const nail = (x, z) => nails.push(new THREE.CircleGeometry(0.024, 7).rotateX(-Math.PI / 2).translate(x, 0.004, z));
  const n = narrow ? 3 : Math.max(3, Math.round(w / 1.25)), pw = w / n, gap = 0.022;
  const cap = narrow ? 0.62 : 0, L = l - cap * 2;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + pw * (i + 0.5); let z = -L / 2, first = !narrow;
    while (z < L / 2 - 0.05) {
      let len = first ? 1.6 + rnd() * 3.6 : 3.6 + rnd() * 2.4; first = false;
      if (narrow) len = L; if (L / 2 - (z + len) < 1.3) len = L / 2 - z;
      const g = plankGeo(pw - gap, len - gap, WOODS[rnd() * WOODS.length | 0]); g.translate(x, -0.07, z + len / 2); planks.push(g);
      for (const e of [z + 0.17, z + len - 0.17]) { nail(x - pw * 0.28, e); nail(x + pw * 0.28, e + (rnd() - 0.5) * 0.05); }
      z += len;
    }
  }
  G.add(mesh(mergeGeometries(planks), M.plank)); G.add(mesh(mergeGeometries(nails), M.nail, false));
  const top = -0.14, sh = narrow ? 0.2 : 0.62, ins = narrow ? 0.05 : 0.1;
  G.add(mesh(box(w - ins * 2 - 0.1, 0.05, l - ins * 2 - 0.1, 0, top + 0.02, 0), M.dark, false));
  skirts.push(box(w - ins * 2, sh, l - ins * 2, 0, top - sh / 2, 0));
  if (!narrow) for (const sx of [-1, 1]) for (const sz of [-1, 1]) skirts.push(box(0.26, sh + 0.06, 0.26, sx * (w / 2 - 0.16), top - sh / 2 - 0.02, sz * (l / 2 - 0.16)));
  G.add(mesh(mergeGeometries(skirts), M.skirt));
  if (narrow) for (const s of [-1, 1]) G.add(at(mesh(new RoundedBoxGeometry(w + 0.02, 0.3, cap - 0.02, 2, 0.03), M['bar_' + bar]), 0, -0.147, s * (l / 2 - cap / 2)));
  else for (const s of [-1, 1]) G.add(at(mesh(new RoundedBoxGeometry(w - 1, 0.2, 0.1, 2, 0.03), M['bar_' + bar]), 0, top - 0.14, s * (l / 2 - 0.08)));
  return G;
}
export const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/* ---------- 道具 ---------- */
const postG = new THREE.CylinderGeometry(0.075, 0.09, 0.95, 10).translate(0, 0.475, 0), capG = new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10).translate(0, 0.98, 0);
export function makeFence(x0, z0, x1, z1) {          // 鐵鍊圍欄
  const G = new THREE.Group(), len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.4)), tubes = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k; G.add(at(mesh(postG, M.post), x, 0, z), at(mesh(capG, M.post), x, 0, z));
    if (i < n) { const pts = []; for (let j = 0; j <= 8; j++) { const s = j / 8, q = k + s / n; pts.push(new THREE.Vector3(x0 + (x1 - x0) * q, 0.86 - 0.2 * 4 * s * (1 - s), z0 + (z1 - z0) * q)); }
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.026, 5)); }
  }
  G.add(mesh(mergeGeometries(tubes), M.chain)); return G;
}
export function makeLamp() {
  const G = new THREE.Group();
  G.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.5, 10).translate(0, 1.25, 0), M.post));
  for (const y of [1.75, 2.45]) G.add(at(mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.16, 10), M.brass), 0, y, 0));
  G.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10).scale(1, 1.45, 1), M.flame), 0, 2.7, 0));
  G.add(at(mesh(new THREE.ConeGeometry(0.15, 0.13, 10), M.brass), 0, 2.96, 0)); return G;
}
export const makeBlock = (s = 1.15) => mesh(new RoundedBoxGeometry(s, s, s, 3, 0.07), M.block);
export function makeSign(s = 1.7) { const m = mesh(new RoundedBoxGeometry(s, s * 0.72, 0.12, 2, 0.04), M.sign); return m; }
function stripes(h, r = 0.12) { const G = new THREE.Group(), n = Math.round(h / 0.32); for (let i = 0; i < n; i++) G.add(at(mesh(new THREE.CylinderGeometry(r, r, h / n, 12), i % 2 ? M.white : M.redp), 0, h / n * (i + 0.5), 0)); return G; }
export function makeGate(w = 3, h = 2.6) { const G = new THREE.Group(); G.add(at(stripes(h), -w / 2, 0, 0), at(stripes(h), w / 2, 0, 0), at(mesh(new RoundedBoxGeometry(w + 0.5, 0.26, 0.26, 2, 0.06), M.bluep), 0, h, 0)); return G; }
export function makeHurdle(w) {                       // 要跳過去的紅白矮欄
  const G = new THREE.Group(), b = stripes(w, 0.1); b.rotation.z = Math.PI / 2; b.position.set(w / 2, 0.62, 0); G.add(b);
  for (const s of [-1, 1]) G.add(at(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.8, 10).translate(0, 0.4, 0), M.bluep), s * w / 2, 0, 0)); return G;
}
export function wedgeGeo(r = 1, h = 0.5, ang = 0.85) { const s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 0, r, -ang / 2, ang / 2); s.lineTo(0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: r * 0.05, bevelThickness: r * 0.05, bevelSegments: 2, curveSegments: 10 }).translate(-r * 0.6, 0, -h / 2); }
const towerM = std({ vertexColors: true, roughness: 0.42 });
const wedgeM = std({ vertexColors: true, roughness: 0.4 });
export function makeWedge(k = 1) { const G = new THREE.Group(); G.add(mesh(GEO.wedge, wedgeM)); G.scale.setScalar(k); return G; }

/* ---------- 轉角箭頭、彈跳床、終點派對 ---------- */
let arrowT = null;
export function makeArrow(turn) {                     // turn=1 右轉、-1 左轉
  if (!arrowT) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f1e6d2'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#1f6db0'; g.lineWidth = 16; g.strokeRect(8, 8, 240, 112);
    g.strokeStyle = '#c0202a'; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; for (const x of [70, 118, 166]) { g.beginPath(); g.moveTo(x, 36); g.lineTo(x + 28, 64); g.lineTo(x, 92); g.stroke(); } arrowT = new THREE.CanvasTexture(c); arrowT.colorSpace = THREE.SRGBColorSpace; }
  const G = new THREE.Group(), b = mesh(new RoundedBoxGeometry(3, 1.5, 0.14, 2, 0.05), M.bluep); G.add(b); const f = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.42), new THREE.MeshStandardMaterial({ map: arrowT, roughness: 0.6 })); f.position.z = 0.08; if (turn < 0) f.rotation.z = Math.PI; G.add(f); G.position.y = 3.5; G.scale.setScalar(1.25);
  const W = new THREE.Group(); W.add(G); for (const s of [-1, 1]) W.add(at(mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.2, 10).translate(0, 1.6, 0), M.post), s * 1.1, 0, 0)); return W;
}
export function makePad(w) {                           // 整條寬的彈跳床，滾上去就彈高
  const G = new THREE.Group(), n = Math.round(w / 0.62); G.add(at(mesh(new RoundedBoxGeometry(w, 0.16, 1.5, 2, 0.05), M.bluep), 0, 0.06, 0)); const T = new THREE.Group(); G.add(T); G.userData.top = T;
  for (let i = 0; i < n; i++) T.add(at(mesh(new RoundedBoxGeometry(w / n * 0.96, 0.12, 1.26, 2, 0.05), i % 2 ? M.white : M.redp), -w / 2 + w / n * (i + 0.5), 0.18, 0)); return G;
}
const pal = [0xe8a90c, 0x2b78b4, 0xc0202a, 0x6fae6a, 0xf0e8de].map(c => std({ color: c, roughness: 0.55, side: THREE.DoubleSide }));
export function makeBunting(x0, y0, z0, x1, y1, z1, sag = 0.7) {      // 三角旗串
  const G = new THREE.Group(), len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.round(len / 0.62), P = q => new THREE.Vector3(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - sag * 4 * q * (1 - q), z0 + (z1 - z0) * q), sets = pal.map(() => []);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, 0, -0.44, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); tri.computeVertexNormals(); const ang = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) { const p = P((i + 0.5) / n); sets[i % pal.length].push(tri.clone().rotateY(ang).translate(p.x, p.y, p.z)); }
  sets.forEach((s, i) => s.length && G.add(mesh(mergeGeometries(s), pal[i]))); G.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, .125, .25, .375, .5, .625, .75, .875, 1].map(P)), 24, 0.018, 4), M.white, false)); return G;
}
export function makeBalloons(n = 5) {
  const G = new THREE.Group(), bg = new THREE.SphereGeometry(0.36, 16, 12).scale(1, 1.18, 1); G.userData.bl = [];
  for (let i = 0; i < n; i++) { const b = new THREE.Group(), a = i / n * 6.283, x = Math.cos(a) * 0.42, z = Math.sin(a) * 0.42, y = 2.5 + rnd() * 0.8; b.add(mesh(bg, pal[i % 4]), at(mesh(new THREE.ConeGeometry(0.07, 0.1, 8), pal[i % 4], false), 0, -0.45, 0)); b.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.45, 0), new THREE.Vector3(-x * 0.3, -1.2, -z * 0.3), new THREE.Vector3(-x, -y, -z)]), 8, 0.01, 4), M.white, false)); b.position.set(x, y, z); b.userData.v = 1.4 + rnd() * 1.4; G.add(b); G.userData.bl.push(b); } return G;
}
export function makeTower() {                          // 三層起司蛋糕塔（tools/sculpt.py 雕的），頂面高 TOWER_H
  const G = new THREE.Group(), bs = [], rs = []; let y = 0; G.add(mesh(GEO.tower, towerM));
  for (const [r, h, n] of [[3.1, 0.95, 16], [2.25, 0.85, 13], [1.45, 0.8, 10]]) {
    rs.push(new THREE.CylinderGeometry(r + 0.035, r + 0.035, 0.2, 64, 1, true).translate(0, y + 0.16, 0));
    for (let i = 0; i < n; i++) { const a = i / n * 6.283; bs.push(new THREE.SphereGeometry(0.075, 12, 9).translate(Math.sin(a) * r, y + h + 0.12, Math.cos(a) * r)); } y += h;
  } G.add(mesh(mergeGeometries(rs), M.redp), mesh(mergeGeometries(bs), M.flame, false)); return G;
}
export const TOWER_H = 2.6;
export function makeCarpet(w, l) { const G = new THREE.Group(); G.add(at(mesh(new THREE.BoxGeometry(w, 0.03, l), M.redp, false), 0, 0.015, 0)); for (const s of [-1, 1]) G.add(at(mesh(new THREE.BoxGeometry(0.14, 0.04, l), M.cheeseY, false), s * (w / 2 - 0.14), 0.02, 0)); return G; }
export function makeArch(w, h) {                       // 終點大拱門：紅白柱、旗子、起司招牌
  const G = makeGate(w, h); for (const s of [-1, 1]) { G.add(at(mesh(new THREE.SphereGeometry(0.3, 16, 12), M.cheeseY), s * w / 2, h + 0.4, 0)); G.add(at(mesh(new RoundedBoxGeometry(0.7, 0.4, 0.7, 2, 0.06), M.bluep), s * w / 2, 0.2, 0)); }
  const sg = makeSign(2.6); sg.position.set(0, h + 0.75, 0); G.add(sg); G.add(makeBunting(-w / 2, h - 0.1, 0.1, w / 2, h - 0.1, 0.1, 0.55)); return G;
}

/* ---------- 下樓梯的各種樓板：頂面 y=0、深度 DZ，做好一次之後都用 clone ---------- */
export const DZ = 2.4;
const steel = std({ color: 0xc9ced6, roughness: 0.3, metalness: 0.7 }), biscuit = std({ color: 0xdf9a45, roughness: 0.8 }), biscuitD = std({ color: 0x8d5420, roughness: 0.9 });
const spikeG = new THREE.ConeGeometry(0.17, 0.5, 14).translate(0, 0.25, 0);
function beltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#1c5f9e'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#ffc928'; g.lineWidth = 22; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(42, 26); g.lineTo(84, 64); g.lineTo(42, 102); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export const beltT = beltTexture();
const beltM = std({ map: beltT, emissiveMap: beltT, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.45 });
export function makeBelt(w, dir) {                     // 輸送帶：箭頭往哪邊流，人就被帶去哪邊
  const G = new THREE.Group(), I = new THREE.Group(); G.add(I); if (dir < 0) I.rotation.y = Math.PI;
  I.add(at(mesh(new RoundedBoxGeometry(w - 0.3, 0.36, DZ, 2, 0.06), M.bluep), 0, -0.2, 0));
  const face = (gw, gh) => { const g = new THREE.PlaneGeometry(gw, gh), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.round(w / 0.9), u.getY(i) * (gh > 1 ? 2 : 0.999)); return g; };
  const top = new THREE.Mesh(face(w - 0.3, DZ - 0.1).rotateX(-Math.PI / 2), beltM); top.position.y = 0.001; top.receiveShadow = true; I.add(top);
  for (const s of [-1, 1]) G.add(at(mesh(new THREE.CylinderGeometry(0.21, 0.21, DZ + 0.1, 18).rotateX(Math.PI / 2), M.bar_yellow), s * (w / 2 - 0.2), -0.2, 0), at(mesh(new THREE.CylinderGeometry(0.09, 0.09, DZ + 0.2, 12).rotateX(Math.PI / 2), M.redp), s * (w / 2 - 0.2), -0.2, 0));
  const f = new THREE.Mesh(face(w - 0.9, 0.34), beltM); f.position.set(0, -0.2, (DZ / 2 + 0.012)); if (dir < 0) { f.rotation.z = Math.PI; } G.add(f); return G;
}
export function makeSpring(w) {                        // 紅白彈簧墊：name=top 的部分會被踩扁
  const G = new THREE.Group(), t = new THREE.Group(); t.name = 'top'; G.add(t); const n = Math.round(w / 0.55);
  for (let i = 0; i < n; i++) t.add(at(mesh(new RoundedBoxGeometry(w / n * 0.97, 0.17, DZ, 2, 0.06), i % 2 ? M.white : M.redp), -w / 2 + w / n * (i + 0.5), -0.085, 0));
  const coil = []; for (const x of [-w / 2 + 0.5, 0, w / 2 - 0.5]) for (const z of [-0.6, 0.75]) { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283 * 3.5; p.push(new THREE.Vector3(x + Math.cos(a) * 0.2, -0.62 + i / 40 * 0.46, z + Math.sin(a) * 0.2)); } coil.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 48, 0.036, 6)); }
  const cm = mesh(mergeGeometries(coil), steel); cm.geometry.translate(0, 0.66, 0); cm.position.y = -0.66; cm.name = 'coil'; G.add(cm);
  G.add(at(mesh(new RoundedBoxGeometry(w, 0.18, DZ, 2, 0.05), M.bluep), 0, -0.74, 0)); return G;
}
export function makeFlip(w) {                          // 翻板：name=turn 會繞中間的軸轉一圈
  const G = new THREE.Group(), t = new THREE.Group(); t.name = 'turn'; t.position.y = -0.1; G.add(t); const n = Math.max(4, Math.round(w / 0.62));
  for (let i = 0; i < n; i++) t.add(mesh(new RoundedBoxGeometry(w / n * 0.94, 0.2, DZ, 2, 0.04), i % 2 ? M.white : M.bar_yellow).translateX(-w / 2 + w / n * (i + 0.5)));
  for (const s of [-1, 1]) G.add(at(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16).rotateZ(Math.PI / 2), M.brass), s * (w / 2 + 0.08), -0.1, 0)); return G;
}
export function makeSpikes(w) {                        // 尖刺板
  const G = new THREE.Group(), s = [], n = Math.round(w / 0.46); for (let i = 0; i < n; i++) for (const z of [-0.75, 0, 0.75]) s.push(spikeG.clone().translate(-w / 2 + w / n * (i + 0.5), -0.1, z));
  G.add(mesh(mergeGeometries(s), steel), at(mesh(new RoundedBoxGeometry(w, 0.34, DZ, 2, 0.05), M.redp), 0, -0.24, 0)); return G;
}
export function makeCracker(w) {                       // 整排餅乾：踩破才過得去，每片都是獨立的小孩（會飛散）
  const G = new THREE.Group(), n = 8, s = w / n, hs = []; for (const x of [-0.28, 0, 0.28]) for (const z of [-0.75, -0.25, 0.25, 0.75]) hs.push(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10).translate(x * s / 1.2, 0.002, z)); for (const x of [-0.28, 0, 0.28]) hs.push(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10).rotateX(Math.PI / 2).translate(x * s / 1.2, -0.17, DZ / 2));
  const hg = mergeGeometries(hs), bg = new RoundedBoxGeometry(s * 0.97, 0.34, DZ, 3, 0.1).translate(0, -0.17, 0);
  for (let i = 0; i < n; i++) { const p = new THREE.Group(); p.add(mesh(bg, biscuit), mesh(hg, biscuitD, false)); p.position.x = -w / 2 + s * (i + 0.5); G.add(p); } return G;
}
export function makeCeiling(w) {                       // 一直往下壓的尖刺天花板；底部 y=0
  const G = new THREE.Group(), s = [], n = Math.round(w / 0.62), k = spikeG.clone().rotateX(Math.PI).scale(1.45, 1.35, 1.45); for (let i = 0; i < n; i++) for (const z of [-0.8, 0, 0.8]) s.push(k.clone().translate(-w / 2 + w / n * (i + 0.5), 0.68, z));
  G.add(mesh(mergeGeometries(s), steel)); const m = Math.round(w / 1.2); for (let i = 0; i < m; i++) G.add(at(mesh(new RoundedBoxGeometry(w / m, 0.6, DZ + 0.2, 2, 0.06), i % 2 ? M.white : M.redp), -w / 2 + w / m * (i + 0.5), 0.95, 0)); return G;
}
export function makeShaft(h, half) {                   // 兩側木柱的一節（上下重複）
  const G = new THREE.Group(); for (const s of [-1, 1]) { G.add(mesh(box(0.7, h, 0.7, s * (half + 0.62), h / 2, -0.4), M.skirt), at(mesh(new RoundedBoxGeometry(0.92, 0.34, 0.92, 2, 0.05), M.bar_yellow), s * (half + 0.62), 0, -0.4)); const l = makeLamp(); l.scale.setScalar(0.5); at(l, s * (half + 1.35), h * 0.5, -0.1); G.add(l, at(mesh(new RoundedBoxGeometry(0.9, 0.12, 0.4, 2, 0.03), M.post), s * (half + 1.2), h * 0.5, -0.1)); } return G;
}
export function makeHeart() { const s = new THREE.Shape(); s.moveTo(0, -0.42); s.bezierCurveTo(-0.75, 0.1, -0.42, 0.55, 0, 0.24); s.bezierCurveTo(0.42, 0.55, 0.75, 0.1, 0, -0.42); return mesh(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -0.08), M.redp); }
