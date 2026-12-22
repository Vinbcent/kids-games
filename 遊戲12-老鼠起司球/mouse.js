// 白老鼠：全部程式建模，原點在腳底、面向 -Z。姿勢由 pose() 每格更新
import * as THREE from 'three';
const V = THREE.Vector3, lerp = THREE.MathUtils.lerp;
function noiseTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = 150 + Math.random() * 105; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); return t; }
export function makeMouse(scarfColor = 0xbb0f18) {
  const nt = noiseTex();
  const S = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
  const fur = new THREE.MeshPhysicalMaterial({ color: 0xe0d5ca, roughness: 0.85, bumpMap: nt, bumpScale: 0.5, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 0xffffff });
  const pink = S(0xd98a80, 0.6), inner = S(0xe3a79d, 0.75), red = S(scarfColor, 0.8, { bumpMap: nt, bumpScale: 0.8, side: THREE.DoubleSide }), white = S(0xeee6df, 0.8, { side: THREE.DoubleSide }), black = S(0x0b0808, 0.12);
  const mk = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); return o; };
  const sph = (a, b, c, seg = 24) => new THREE.SphereGeometry(1, seg, seg * 0.75 | 0).scale(a, b, c);
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body);

  // 身體：梨形
  const prof = [[0, 0.02], [0.17, 0.03], [0.27, 0.09], [0.325, 0.19], [0.33, 0.29], [0.3, 0.41], [0.255, 0.52], [0.215, 0.61], [0.17, 0.67], [0, 0.69]];
  const smooth = new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))).getPoints(28); smooth.forEach(p => p.x = Math.max(0, p.x));
  const torso = mk(new THREE.LatheGeometry(smooth, 32).scale(1, 1, 0.88), fur); body.add(torso);
  // 頭：略方的圓球
  const hg = new THREE.SphereGeometry(1, 40, 30), hp = hg.attributes.position, e = 2.75;
  for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const k = Math.pow(Math.abs(x) ** e + Math.abs(y) ** e + Math.abs(z) ** e, -1 / e); x *= k; y *= k; z *= k; const w = 1 - 0.09 * y; hp.setXYZ(i, x * 0.352 * w, y * 0.315, z * 0.31 * w); }
  hg.computeVertexNormals(); head.add(mk(hg, fur, 0, 0.3, 0)); body.add(head);
  head.add(mk(sph(0.17, 0.125, 0.17), fur, 0, 0.2, -0.29), mk(sph(0.05, 0.04, 0.04, 14), pink, 0, 0.245, -0.455));
  for (const s of [-1, 1]) {
    head.add(mk(sph(0.052, 0.066, 0.035, 16), black, s * 0.155, 0.34, -0.292));
    head.add(mk(sph(0.015, 0.018, 0.012, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.155 + 0.015, 0.365, -0.322));
    head.add(mk(sph(0.06, 0.035, 0.02, 12), inner, s * 0.23, 0.22, -0.272));
  }
  const smile = mk(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI), S(0x7a3a34), 0, 0.165, -0.45); smile.rotation.z = Math.PI; head.add(smile);
  const ears = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.27, 0.52, 0.02);
    g.add(mk(sph(0.205, 0.215, 0.062, 28), fur, s * 0.11, 0.12, 0), mk(sph(0.165, 0.175, 0.03, 24), inner, s * 0.11, 0.115, -0.044)); head.add(g); return g; });
  // 圍巾
  const scarf = new THREE.Group(); body.add(scarf);
  for (const [r, t, y, tilt] of [[0.235, 0.062, 0.655, 0.05], [0.25, 0.056, 0.70, -0.07]]) { const m = mk(new THREE.TorusGeometry(r, t, 10, 30).rotateX(Math.PI / 2).scale(1, 1.05, 0.95), red, 0, y, 0); m.rotation.z = tilt; scarf.add(m); }
  scarf.add(mk(sph(0.085, 0.08, 0.06, 14), red, -0.09, 0.665, 0.245));
  const segs = []; let par = new THREE.Group(); par.position.set(-0.1, 0.64, 0.275); par.rotation.z = -0.22; scarf.add(par);
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); if (i) g.position.y = -0.072; par.add(g); g.add(mk(new THREE.BoxGeometry(0.13 + i * 0.006, 0.076, 0.034), i === 3 || i === 5 ? white : red, 0, -0.036, 0)); segs.push(g); par = g; }
  // 手腳
  const armG = new THREE.CapsuleGeometry(0.08, 0.2, 6, 12).translate(0, -0.12, 0), legG = new THREE.CapsuleGeometry(0.095, 0.06, 6, 12);
  const arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.22, 0.55, 0); g.add(mk(armG, fur));
    const h = new THREE.Group(); h.position.y = -0.3; h.add(mk(sph(0.055, 0.065, 0.045, 12), pink)); for (const k of [-1, 0, 1]) h.add(mk(sph(0.018, 0.045, 0.018, 8), pink, k * 0.035, -0.06, 0)); g.add(h); body.add(g); return g; });
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.17, 0.12, 0); g.add(mk(legG, fur, 0, 0, 0), mk(sph(0.085, 0.045, 0.14, 14), pink, 0, -0.085, -0.05)); root.add(g); return g; });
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
    torso.scale.set(1.07 + c * 0.32, (0.95 - c * 0.38) * (1 + br), 1 + c * 0.32);
    const drop = c * 0.29; scarf.position.y = -drop; scarf.position.z = -c * 0.03; head.position.set(0, 0.665 - drop - c * 0.10 + br, -0.02 - c * 0.17);
    head.rotation.set(lerp(0.02, -0.12, c) + Math.sin(t * 1.7) * 0.02, Math.sin(t * 0.9) * 0.05 * (1 - p.moving) - p.lean * 0.5, -p.lean * 0.55 - sw * 0.03 * p.moving + p.flail * Math.sin(t * 11) * 0.12);
    ears.forEach((g, i) => { const s = i ? 1 : -1; g.rotation.set(p.air * 0.3 + Math.sin(t * 7 + i) * 0.04 * p.moving, 0, s * (-c * 0.12) + p.flail * Math.sin(t * 14 + i) * 0.2); });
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
