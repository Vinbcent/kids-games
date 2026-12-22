// 場景：材質、天空雲海、木平台、道具。座標：前進方向是 -Z（程式裡用 d 表示前進距離，z = -d）
import * as THREE from 'three';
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
for (const k in COL) M['bar_' + k] = std({ color: COL[k], roughness: 0.5 });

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
  return { update(cam, time) { sky.position.copy(cam.position); cloud.position.x = cam.position.x; cloud.position.z = cam.position.z; u.t.value = time; u.cam.value.copy(cam.position); }, sky };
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
const wG = wedgeGeo(0.42, 0.2), hG = new THREE.SphereGeometry(0.055, 8, 6);
export function makeWedge(k = 1) { const G = new THREE.Group(); G.add(mesh(wG, M.cheeseY)); for (const [x, y] of [[0.02, 0.03], [0.1, -0.09], [-0.1, 0]]) for (const s of [-1, 1]) G.add(at(mesh(hG, M.hole, false), x, y, s * 0.1)); G.scale.setScalar(k); return G; }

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
export function makeTower() {                          // 三層起司蛋糕塔，頂面高 TOWER_H
  const G = new THREE.Group(); let y = 0;
  for (const [r, h, hole] of [[3.1, 0.95, 13], [2.25, 0.85, 10], [1.45, 0.8, 7]]) {
    G.add(at(mesh(new THREE.CylinderGeometry(r, r, h, 56), M.cheeseY), 0, y + h / 2, 0)); G.add(at(mesh(new THREE.TorusGeometry(r, 0.09, 8, 56).rotateX(Math.PI / 2), M.white), 0, y + h, 0)); G.add(at(mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.2, 56, 1, true), M.redp), 0, y + 0.16, 0));
    const hs = []; for (let i = 0; i < hole; i++) { const a = (i + rnd() * 0.6) / hole * 6.283; hs.push(new THREE.SphereGeometry(0.1 + rnd() * 0.13, 12, 8).scale(1, 1, 0.3).translate(0, 0, r).rotateY(a).translate(0, y + 0.42 + rnd() * (h - 0.62), 0)); } G.add(mesh(mergeGeometries(hs), M.hole, false));
    const bs = []; for (let i = 0; i < hole + 3; i++) { const a = i / (hole + 3) * 6.283; bs.push(new THREE.SphereGeometry(0.085, 10, 8).translate(Math.sin(a) * r, y + h + 0.11, Math.cos(a) * r)); } G.add(mesh(mergeGeometries(bs), M.flame, false)); y += h;
  } return G;
}
export const TOWER_H = 2.6;
export function makeCarpet(w, l) { const G = new THREE.Group(); G.add(at(mesh(new THREE.BoxGeometry(w, 0.03, l), M.redp, false), 0, 0.015, 0)); for (const s of [-1, 1]) G.add(at(mesh(new THREE.BoxGeometry(0.14, 0.04, l), M.cheeseY, false), s * (w / 2 - 0.14), 0.02, 0)); return G; }
export function makeArch(w, h) {                       // 終點大拱門：紅白柱、旗子、起司招牌
  const G = makeGate(w, h); for (const s of [-1, 1]) { G.add(at(mesh(new THREE.SphereGeometry(0.3, 16, 12), M.cheeseY), s * w / 2, h + 0.4, 0)); G.add(at(mesh(new RoundedBoxGeometry(0.7, 0.4, 0.7, 2, 0.06), M.bluep), s * w / 2, 0.2, 0)); }
  const sg = makeSign(2.6); sg.position.set(0, h + 0.75, 0); G.add(sg); G.add(makeBunting(-w / 2, h - 0.1, 0.1, w / 2, h - 0.1, 0.1, 0.55)); return G;
}

/* ---------- 起司輪：半徑 0.8、寬 0.72，軸是 X ---------- */
export const WR = 0.8, WW = 0.72;
function bandTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#673620'; g.fillRect(0, 0, 2048, 192);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '30,10,4' : '130,70,40'},.10)`; g.fillRect(Math.random() * 2048, Math.random() * 192, 20 + Math.random() * 90, 2); }
  g.strokeStyle = '#a56a3c'; g.lineWidth = 5; for (const y of [9, 183]) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); }
  g.strokeStyle = g.fillStyle = '#cfa67c'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 20;
  const P = { C: 'M46 12A28 40 0 1 0 46 68', H: 'M0 0V80M44 0V80M0 40H44', E: 'M38 0H0V80H38M0 40H32', S: 'M42 10C32 -4 2 -4 2 20C2 44 44 36 44 60C44 84 10 84 0 68' };
  for (let k = 0; k < 3; k++) {
    const x0 = k * 2048 / 3 + 50; let x = x0;
    for (const [ch, w] of [['C', 70], ['H', 72], ['E', 64], ['E', 64], ['S', 70], ['E', 60]]) { g.save(); g.translate(x, 56); g.stroke(new Path2D(P[ch])); g.restore(); x += w; }
    const cx = x0 + 510, cy = 98; g.lineWidth = 9;                       // 小老鼠徽章
    for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 27, cy - 24, 17, 0, 7); g.stroke(); }
    g.beginPath(); g.ellipse(cx, cy + 8, 32, 27, 0, 0, 7); g.fillStyle = '#673620'; g.fill(); g.stroke(); g.fillStyle = '#cfa67c';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 11, cy + 4, 4.5, 0, 7); g.fill(); } g.beginPath(); g.arc(cx, cy + 18, 5, 0, 7); g.fill(); g.lineWidth = 20;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export function makeWheel() {
  const G = new THREE.Group(), pts = [], r = 0.13, hw = WW / 2, bw = 0.175;
  pts.push([0, hw]); pts.push([WR * 0.45, hw + 0.012]); pts.push([WR - r, hw]);
  for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2; pts.push([WR - r + Math.sin(a) * r, hw - r + Math.cos(a) * r]); }
  pts.push([WR, bw + 0.03]); pts.push([WR - 0.02, bw + 0.008]); pts.push([WR - 0.06, bw]);
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 56), N = pts.length;
  const arc = [0]; for (let i = 1; i < N; i++) arc[i] = arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const j = i % N, a = Math.atan2(p.getZ(i), p.getX(i)), q = j ? arc[j] / arc[N - 1] * 0.485 : 0; uv.setXY(i, 0.5 + Math.sin(a) * q, 0.5 + Math.cos(a) * q); }
  const mat = new THREE.MeshStandardMaterial({ color: 0xe6d2c0, map: T.cheese, bumpMap: T.cheese, bumpScale: 2.2, roughness: 0.42, side: THREE.DoubleSide });
  const rim = new THREE.LatheGeometry(pts.slice(3).map(q => new THREE.Vector2(q[0] + 0.002, q[1] + 0.002)), 72);
  { const ru = rim.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * 9, ru.getY(i) * 0.6); }
  const rimM = new THREE.MeshStandardMaterial({ color: 0xd39632, roughness: 0.36, bumpMap: T.cloud, bumpScale: 1.6, side: THREE.DoubleSide });
  for (const s of [1, -1]) { const m = new THREE.Group(); m.add(mesh(g, mat), mesh(rim, rimM)); m.rotation.z = -s * Math.PI / 2; G.add(m); }
  const b = new THREE.CylinderGeometry(WR - 0.012, WR - 0.012, bw * 2, 64, 1, true); b.rotateZ(Math.PI / 2);
  G.add(mesh(b, new THREE.MeshStandardMaterial({ map: bandTexture(), roughness: 0.5 }))); return G;
}
