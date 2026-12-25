// 小朋友（主角）：身體部位由 tools/sculpt_kid.py 雕塑，原點在腳底、面向 -Z。姿勢參數跟 mouse.js 一樣
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GEO } from './models.js?v=2';
const lerp = THREE.MathUtils.lerp, HIP = 0.22;
export function makeKid(scarfColor = 0xbb0f18) {
  const S = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.3, sheenRoughness: 0.5, sheenColor: 0xffd8c0 }), cloth = S(0xffffff, 0.85, { vertexColors: true }), hairM = S(0xffffff, 0.5, { vertexColors: true }), bootM = S(0xffffff, 0.42, { vertexColors: true });
  const red = S(scarfColor, 0.75), knit = S(scarfColor, 0.75, { vertexColors: true }), white = S(0xeee6df, 0.8), black = S(0x0b0808, 0.12), brow = S(0x2a1c18, 0.7), lip = S(0x8c3a30, 0.6);
  const mk = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); return o; };
  const sph = (a, b, c, seg = 20) => new THREE.SphereGeometry(1, seg, seg * 0.75 | 0).scale(a, b, c);
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body);
  const torso = mk(GEO.ktorso, cloth); body.add(torso, head); head.add(mk(GEO.khead, skin), mk(GEO.khair, hairM));
  // 臉：平常微笑，嚇到時眼睛變大、嘴巴變成 O
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * 0.128, 0.300, -0.290); e.rotation.y = -s * 0.28; e.add(mk(sph(0.047, 0.064, 0.028), black), mk(sph(0.014, 0.017, 0.01, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.015, 0.024, -0.024)); head.add(e); eyes.push(e);
    const b = mk(new THREE.CapsuleGeometry(0.0105, 0.055, 4, 8).rotateZ(Math.PI / 2), brow, s * 0.132, 0.392, -0.300); b.rotation.set(0, -s * 0.35, s * -0.02); head.add(b); brows.push(b);
  }
  const smile = mk(new THREE.TorusGeometry(0.066, 0.0115, 8, 18, Math.PI), lip, 0, 0.178, -0.318); smile.rotation.z = Math.PI; smile.rotation.x = 0.12; head.add(smile);
  const oh = mk(sph(0.044, 0.056, 0.02), S(0x6a1f1c, 0.7), 0, 0.142, -0.306); head.add(oh);
  // 圍巾（跟起司鼠是好朋友，戴一樣的）
  const scarf = new THREE.Group(); body.add(scarf); scarf.add(mk(GEO.scarf, knit));
  const segs = []; let par = new THREE.Group(); par.position.set(-0.1, 0.64, 0.275); par.rotation.z = -0.22; scarf.add(par);
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); if (i) g.position.y = -0.072; par.add(g); g.add(mk(new RoundedBoxGeometry(0.135 + i * 0.006, 0.09, 0.05, 3, 0.022), i === 3 || i === 5 ? white : red, 0, -0.036, 0)); segs.push(g); par = g; }
  const arms = [-1, 1].map(s => { const g = new THREE.Group(), m = mk(GEO.karm, skin); m.scale.x = -s; g.add(m); body.add(g); return g; });
  const legs = [-1, 1].map(() => { const g = new THREE.Group(); g.add(mk(GEO.kleg, bootM)); root.add(g); return g; });
  function pose(p) {
    const c = p.crouch, sw = Math.sin(p.step), t = p.t, bob = Math.abs(Math.cos(p.step)) * 0.04 * p.moving * (1 - c), br = Math.sin(t * 2.4) * 0.006, f = p.flail;
    body.position.y = lerp(HIP, 0.09, c) + bob; body.rotation.set(lerp(-0.02, -0.28, c), 0, sw * 0.04 * p.moving - p.lean * 0.35);
    torso.scale.set(1 + c * 0.16, (1 - c * 0.24) * (1 + br), 1 + c * 0.16);
    const drop = c * 0.17; scarf.position.set(0, -drop, -c * 0.02); head.position.set(0, 0.665 - drop - c * 0.05 + br, -0.02 - c * 0.08);
    head.rotation.set(lerp(0.02, 0.05, c) + Math.sin(t * 1.7) * 0.02, Math.sin(t * 0.9) * 0.05 * (1 - p.moving) - p.lean * 0.5, -p.lean * 0.55 - sw * 0.03 * p.moving + f * Math.sin(t * 11) * 0.12 + (p.dance ? Math.sin(t * 4.5) * 0.1 : 0));
    const bl = ((t + 1.5) % 3.7) < 0.12 && f < 0.3 ? 0.12 : 1; eyes.forEach(e => e.scale.set(1 + f * 0.22, (1 + f * 0.3) * bl, 1)); brows.forEach(b => b.position.y = 0.392 + f * 0.022 + (p.dance ? 0.012 : 0));
    smile.visible = f < 0.45; oh.visible = !smile.visible;
    arms.forEach((g, i) => { const s = i ? 1 : -1, o = 0.32 - p.lean * s * 0.9 + p.moving * 0.1; g.position.set(s * 0.222, 0.545 - drop, 0);
      g.rotation.set(lerp(sw * s * 0.75 * p.moving, 0.5, c), 0, s * lerp(lerp(Math.max(0.15, o) + p.air * 0.7, 0.6, c), 1.75 + Math.sin(t * 17 + i * 2) * 0.75, f)); if (p.dance) g.rotation.set(0, 0, s * (2.35 + Math.sin(t * 9) * 0.3)); });
    legs.forEach((g, i) => { const s = i ? 1 : -1, a = p.step + (i ? Math.PI : 0), q = Math.sin(a), k = p.moving * (1 - c); g.position.set(s * lerp(0.126, 0.22, c), HIP + Math.max(0, q) * 0.09 * k, -Math.cos(a) * 0.09 * k); g.rotation.set(Math.cos(a) * 0.35 * k + f * Math.sin(t * 15 + i * 3) * 0.7 + p.air * (1 - f) * (i ? -0.35 : 0.3), -s * c * 0.45, 0); });
    segs.forEach((g, i) => { g.rotation.x = i ? lerp(0.03 + Math.sin(t * 5 - i * 0.8) * (0.05 + 0.07 * p.moving), -0.06 + Math.sin(t * 13 - i) * 0.10, p.air) : lerp(-0.22, -2.55, p.air); g.rotation.z = Math.sin(t * 3 - i * 0.5) * 0.04 + p.lean * 0.12; });
  }
  return { root, pose };
}
