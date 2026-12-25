// 白老鼠：身體部位由 tools/sculpt.py 雕塑，原點在腳底、面向 -Z。姿勢由 pose() 每格更新
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GEO } from './models.js?v=2';
const V = THREE.Vector3, lerp = THREE.MathUtils.lerp;
export function makeMouse(scarfColor = 0xbb0f18) {
  const S = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
  const fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.72, sheen: 0.35, sheenRoughness: 0.5, sheenColor: 0xfff4ea });
  const pink = S(0xd98a80, 0.6), red = S(scarfColor, 0.75), knit = S(scarfColor, 0.75, { vertexColors: true }), white = S(0xeee6df, 0.8), black = S(0x0b0808, 0.12);
  const mk = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); return o; };
  const sph = (a, b, c, seg = 24) => new THREE.SphereGeometry(1, seg, seg * 0.75 | 0).scale(a, b, c);
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body);

  const torso = mk(GEO.torso, fur); body.add(torso, head); head.add(mk(GEO.head, fur));
  head.add(mk(sph(0.05, 0.04, 0.04, 14), pink, 0, 0.245, -0.455));
  for (const s of [-1, 1]) {
    head.add(mk(sph(0.052, 0.066, 0.035, 16), black, s * 0.155, 0.34, -0.292));
    head.add(mk(sph(0.015, 0.018, 0.012, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.155 + 0.015, 0.365, -0.322));
  }
  const smile = mk(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI), S(0x7a3a34), 0, 0.165, -0.45); smile.rotation.z = Math.PI; head.add(smile);
  // 圍巾
  const scarf = new THREE.Group(); body.add(scarf);
  scarf.add(mk(GEO.scarf, knit));
  const segs = []; let par = new THREE.Group(); par.position.set(-0.1, 0.64, 0.275); par.rotation.z = -0.22; scarf.add(par);
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); if (i) g.position.y = -0.072; par.add(g); g.add(mk(new RoundedBoxGeometry(0.135 + i * 0.006, 0.09, 0.05, 3, 0.022), i === 3 || i === 5 ? white : red, 0, -0.036, 0)); segs.push(g); par = g; }
  // 手腳
  const arms = [-1, 1].map(s => { const g = new THREE.Group(), m = mk(GEO.arm, fur); m.scale.x = s; g.position.set(s * 0.22, 0.55, 0); g.add(m); body.add(g); return g; });
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.17, 0.12, 0); g.add(mk(GEO.leg, fur)); root.add(g); return g; });
  // 尾巴：每格重算的管子
  const TN = 18, TR = 7, tg = new THREE.BufferGeometry(), tp = new Float32Array((TN + 1) * TR * 3), ti = [];
  for (let i = 0; i < TN; i++) for (let j = 0; j < TR; j++) { const a = i * TR + j, b = i * TR + (j + 1) % TR; ti.push(a, b, a + TR, b, b + TR, a + TR); }
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setIndex(ti); const tail = mk(tg, pink); tail.frustumCulled = false; body.add(tail);
  const pt = new V(), pv = new V(), dir = new V(), n1 = new V(), n2 = new V(), UP = new V(0.3, 0.2, 1);
  function tailAt(k, air, t, sway, o) {
    const a = k * 3.6;                                                       // 平常：在屁股後面彎成 S
    const rx = Math.sin(a * 0.9) * 0.3 * (0.4 + k) + sway * k * 0.4, ry = 0.16 - Math.sin(k * 3.1) * 0.10 + k * k * 0.16, rz = 0.27 + Math.sin(k * 3.1) * 0.24;
    const wv = Math.sin(t * 9 - k * 4) * 0.12 * k;                         // 跳起來：往上飄
    o.set(lerp(rx, wv + 0.05 * k + sway * k * 0.3, air), lerp(ry, 0.16 + k * 0.95, air), lerp(rz, 0.27 + Math.sin(k * 2.6) * 0.22, air)); return o;
  }
  // p: crouch 0~1、air 0~1、step 走路相位、moving 0~1、lean、flail 0~1、t、dance
  function pose(p) {
    const c = p.crouch, sw = Math.sin(p.step), t = p.t, bob = Math.abs(Math.cos(p.step)) * 0.035 * p.moving * (1 - c), br = Math.sin(t * 2.4) * 0.008;
    body.position.y = lerp(0.13, 0.0, c) + bob; body.rotation.z = sw * 0.045 * p.moving - p.lean * 0.35; body.rotation.x = lerp(-0.03, -0.34, c);
    torso.scale.set(1 + c * 0.32, (1 - c * 0.38) * (1 + br), 1 + c * 0.32);
    const drop = c * 0.29; scarf.position.y = -drop; scarf.position.z = -c * 0.03; head.position.set(0, 0.665 - drop - c * 0.10 + br, -0.02 - c * 0.17);
    head.rotation.set(lerp(0.02, -0.12, c) + Math.sin(t * 1.7) * 0.02, Math.sin(t * 0.9) * 0.05 * (1 - p.moving) - p.lean * 0.5, -p.lean * 0.55 - sw * 0.03 * p.moving + p.flail * Math.sin(t * 11) * 0.12);
    arms.forEach((g, i) => { const s = i ? 1 : -1; const o = 0.5 + p.lean * s * -0.9 + p.moving * 0.12; g.position.y = 0.55 - drop;
      g.rotation.set(lerp(sw * s * 0.4 * p.moving, 0.15, c), 0, s * lerp(lerp(Math.max(0.15, o), 0.55, c), 1.6 + Math.sin(t * 17 + i * 2) * 0.8, p.flail)); if (p.dance) g.rotation.set(0, 0, s * (2.5 + Math.sin(t * 9) * 0.35)); });
    legs.forEach((g, i) => { const s = i ? 1 : -1, q = Math.sin(p.step + (i ? Math.PI : 0)); g.position.set(s * lerp(0.16, 0.36, c), 0.13 + Math.max(0, q) * 0.08 * p.moving * (1 - c) - c * 0.1, -Math.cos(p.step + (i ? Math.PI : 0)) * 0.1 * p.moving * (1 - c)); g.rotation.set(p.flail * Math.sin(t * 15 + i * 3) * 0.7, 0, s * c * 0.45); });
    segs.forEach((g, i) => { g.rotation.x = i ? lerp(0.03 + Math.sin(t * 5 - i * 0.8) * (0.05 + 0.07 * p.moving), -0.06 + Math.sin(t * 13 - i) * 0.10, p.air) : lerp(-0.22, -2.55, p.air); g.rotation.z = Math.sin(t * 3 - i * 0.5) * 0.04 + p.lean * 0.12; });
    for (let i = 0; i <= TN; i++) { const k = i / TN; tailAt(k, p.air, t, p.lean + sw * 0.2, pt); tailAt(k + 0.03, p.air, t, p.lean + sw * 0.2, pv); dir.subVectors(pv, pt).normalize(); n1.crossVectors(dir, UP).normalize(); n2.crossVectors(dir, n1); const r = 0.036 * (1 - k * 0.62);
      for (let j = 0; j < TR; j++) { const a = j / TR * 6.2832, q = (i * TR + j) * 3; for (const [m, ax] of [[0, 'x'], [1, 'y'], [2, 'z']]) tp[q + m] = pt[ax] + (n1[ax] * Math.cos(a) + n2[ax] * Math.sin(a)) * r; } }
    tg.attributes.position.needsUpdate = true; tg.computeVertexNormals();
  }
  return { root, pose };
}
