// 滾滾起司鼠：關卡、物理、鏡頭、聲音。測試勾子在最下面（__start／__step／__state）
import * as THREE from 'three';
import { T, M, COL, texReady, reseed, rnd, makeSky, makePlatform, makeFence, makeLamp, makeBlock, makeSign, makeGate, makeHurdle, makeWedge, makeWheel, wedgeGeo, makeArrow, makePad, makeWalk, makeBoost, makeTramp, sagTramp, makeBunting, makeBalloons, makeTower, TOWER_H, makeCarpet, makeArch, at, WR, WW } from './world.js?v=7';
import { makeMouse } from './mouse.js?v=4';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const KI = window.KidInput, IN = KI.state;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (dt, r) => 1 - Math.exp(-dt * r), R = Math.random;

/* ===================== 畫面 ===================== */
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, alpha: Q.has('icon'), preserveDrawingBuffer: Q.has('demo') });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
scene.fog = new THREE.Fog(0xd0c9bf, 40, 210);
const sky = makeSky(scene);
{ // 用天空當環境光，起司皮才有反光
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(sky.sky.clone()); const fl = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9a8478 })); fl.position.y = -20; es.add(fl);
  scene.environment = pm.fromScene(es, 0, 0.1, 1000).texture;
}
scene.add(new THREE.HemisphereLight(0xe6d8d0, 0xa88468, 0.42));
const sun = new THREE.DirectionalLight(0xffd2a0, 3.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.07; sun.shadow.radius = 5;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 70 }); scene.add(sun, sun.target);
let sunDir = new THREE.Vector3();
let pr = Math.min(devicePixelRatio || 1, 1.75);
let baseFov = 50; function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = baseFov = camera.aspect < 0.9 ? 62 : 50; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ===================== 主角 ===================== */
const mouse = makeMouse(), wheel = makeWheel();
const hero = new THREE.Group(), yawG = new THREE.Group(), leanG = new THREE.Group(); const flipG = new THREE.Group(); flipG.position.y = 1.5; yawG.position.y = -1.5; hero.add(flipG); flipG.add(yawG); yawG.add(leanG); leanG.add(wheel); yawG.add(mouse.root); scene.add(hero); mouse.root.scale.setScalar(1.05);
// 蓄力表：起司圓餅，蹲越久越大塊
const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d'), gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
const gauge = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, depthTest: false, toneMapped: false, fog: false })); gauge.scale.setScalar(0.62); gauge.visible = false; scene.add(gauge);
function drawGauge(k) {
  gx.clearRect(0, 0, 128, 128); gx.fillStyle = 'rgba(70,60,60,.42)'; gx.beginPath(); gx.arc(64, 64, 56, 0, 7); gx.fill(); if (k <= 0.02) { gt.needsUpdate = true; return; }
  const a = -Math.PI / 2; gx.save(); gx.beginPath(); gx.moveTo(64, 64); gx.arc(64, 64, 53, a, a + k * 6.283); gx.closePath(); gx.fillStyle = '#f8cf4a'; gx.fill(); gx.lineWidth = 6; gx.strokeStyle = '#d8940f'; gx.lineJoin = 'round'; gx.stroke(); gx.clip();
  gx.fillStyle = '#dd9f1c'; for (const [x, y, r] of [[86, 44, 8], [74, 84, 9], [98, 72, 6], [42, 80, 8], [38, 48, 7], [58, 28, 5]]) { gx.beginPath(); gx.arc(x, y, r, 0, 7); gx.fill(); } gx.restore(); gt.needsUpdate = true;
}
// 路線分成好幾段，每段有自己的方向；遊戲邏輯只看「這一段的 x／前進距離 d」，畫面再轉成世界座標
const tmpV = new THREE.Vector3();
// 段落可以有弧度：segs 每筆＝從 d0 開始的直線（k=0）或圓弧（k=每單位轉幾弧度，正右負左）；x／d 永遠是「沿著路」的座標
const NOSEC = { x: 0, z: 0, h: 0, segs: [{ d0: 0, k: 0, X: 0, D: 0, th: 0 }] }, bo = { X: 0, D: 0, th: 0, k: 0 };
function bend(S, x, d) {
  let q = S.segs[0]; for (const e of S.segs) if (e.d0 <= d) q = e; const s = d - q.d0, th = bo.th = q.th + q.k * s, c = Math.cos(th), n = Math.sin(th); bo.k = q.k;
  if (q.k) { bo.X = q.X + (Math.cos(q.th) - c) / q.k + x * c; bo.D = q.D + (n - Math.sin(q.th)) / q.k - x * n; } else { bo.X = q.X + s * n + x * c; bo.D = q.D + s * c - x * n; } return bo;
}
const headAt = d => { const S = LV.secs[G.sec] || NOSEC; return S.h - bend(S, 0, d).th; };
function toWorld(x, y, d, o) { const S = LV.secs[G.sec] || NOSEC, b = bend(S, x, d), c = Math.cos(S.h), n = Math.sin(S.h); return o.set(S.x + b.X * c - b.D * n, y, S.z - b.X * n - b.D * c); }
// 碎屑
const BITS = 130, bitM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), BITS), bits = Array.from({ length: BITS }, () => ({ t: 9, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })), mtx = new THREE.Matrix4(), col = new THREE.Color();
bitM.frustumCulled = false; scene.add(bitM); let bitI = 0;
function burst(x, y, z, n, c, sp = 1.6, s = 0.035, life = 0.7) { toWorld(x, y, -z, tmpV); x = tmpV.x; z = tmpV.z; for (let i = 0; i < n; i++) { const b = bits[bitI]; b.t = 0; b.life = life * (0.7 + R() * 0.6); b.p.set(x + (R() - 0.5) * 0.5, y, z + (R() - 0.5) * 0.5); const a = R() * 6.28; b.v.set(Math.cos(a) * sp * R(), sp * (0.5 + R()), Math.sin(a) * sp * R()); b.s = s * (0.6 + R() * 0.8); bitM.setColorAt(bitI, col.set(Array.isArray(c) ? c[R() * c.length | 0] : c)); bitI = (bitI + 1) % BITS; } bitM.instanceColor.needsUpdate = true; }

/* ===================== 聲音（running 才排音、切背景靜音、發聲上限） ===================== */
let AC = null, MASTER = null, roll = null; const VO = {}, recent = []; let voSrc = null, voUntil = 0, voPrio = 0;
const LINES = { tramp: 'Boing, boing! Aim for the next one!', sup: 'Red trampoline! Squat for a super bounce!', sup2: 'Super bounce!', walk: 'Follow the curvy boardwalk!', boost: 'Zoom! Super speed!', start: "Hop on the cheese! Let's roll!", jump: 'Squat down low... and jump up!', nice1: 'Nice jump!', nice2: 'Wheee!', nice3: 'Super hop!', tip1: 'Whoa, whoa, whoa... Splat!', tip2: 'Oopsie! Up we go!', fall1: 'Aaaah! Into the clouds!', fall2: 'Bye bye, cheese! Try again!', narrow: 'Careful... skinny bridge!', blocks: 'Watch out for the blocks!', win: 'You did it! Cheese party!', next: 'Next course! Ready? Roll!', close: 'Too close! Take a big step back!' };
function initAudio() {
  if (AC) { AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  MASTER = AC.createGain(); MASTER.gain.value = 0.6; MASTER.connect(AC.destination); AC.resume();
  const b = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.96 + (R() * 2 - 1) * 0.04; d[i] = l * 6; }
  const s = AC.createBufferSource(); s.buffer = b; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 240; const g = AC.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(MASTER); s.start(); roll = { g, f, s };
  for (const id in LINES) fetch(`snd/${id}.mp3?v=3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => AC.decodeAudioData(a)).then(a => VO[id] = a).catch(() => {});
}
document.addEventListener('visibilitychange', () => { const h = document.visibilityState === 'hidden'; if (MASTER) MASTER.gain.value = h ? 0 : 0.6; if (h) { stopVo(); try { speechSynthesis.cancel(); } catch (e) {} } else if (AC) AC.resume(); });
addEventListener('pointerdown', () => { if (AC) AC.resume(); });
function tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) {
  if (!AC || AC.state !== 'running') return; const n = AC.currentTime; while (recent.length && n - recent[0] > 1) recent.shift(); if (recent.length > 12) return; recent.push(n);
  const t = n + delay, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = { boing: () => { tone(150, 520, 0.26, 'sine', 0.3); tone(310, 900, 0.2, 'triangle', 0.1, 0.03); }, boost: () => { tone(160, 1100, 0.5, 'sawtooth', 0.07); tone(300, 1700, 0.45, 'triangle', 0.18, 0.04); tone(880, 1760, 0.18, 'triangle', 0.14, 0.4); }, pad: () => { tone(180, 900, 0.35, 'sine', 0.3); tone(360, 1500, 0.3, 'triangle', 0.12, 0.05); }, jump: () => tone(260, 720, 0.22, 'triangle', 0.25), land: () => { tone(130, 55, 0.16, 'triangle', 0.4); tone(420, 160, 0.05, 'square', 0.05); }, eat: () => { tone(660, 990, 0.08, 'triangle', 0.2); tone(990, 1320, 0.1, 'triangle', 0.15, 0.07); },
  tip: () => { for (let i = 0; i < 4; i++) tone(300 + i * 70, 240, 0.1, 'sine', 0.16, i * 0.09); tone(110, 45, 0.25, 'triangle', 0.45, 0.42); }, up: () => tone(220, 560, 0.3, 'sine', 0.2), fall: () => tone(900, 130, 1.1, 'sine', 0.18), bonk: () => { tone(190, 80, 0.14, 'square', 0.14); tone(700, 500, 0.06, 'triangle', 0.15); }, win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.22, i * 0.12)), alarm: () => { tone(880, 880, 0.2, 'square', 0.12); tone(660, 660, 0.2, 'square', 0.12, 0.25); } };
function stopVo() { if (voSrc) { try { voSrc.stop(); } catch (e) {} voSrc = null; } }
function say(id, prio = 1) {
  const n = performance.now(); if (n < voUntil && prio <= voPrio) return; voPrio = prio; stopVo();
  if (AC && AC.state === 'running' && VO[id]) { voSrc = AC.createBufferSource(); voSrc.buffer = VO[id]; voSrc.connect(MASTER); voSrc.start(); voUntil = n + VO[id].duration * 1000 + 150; }
  else if (AC && 'speechSynthesis' in window) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(LINES[id]); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 1.2 + R() * 0.3; speechSynthesis.speak(u); } catch (e) {} voUntil = n + LINES[id].length * 75 + 300; }
}
// 落點圈：黃＝踩得到、紅＝會掉下去
const aim = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false })); aim.visible = false; aim.renderOrder = 3; scene.add(aim);
const pick = a => a[R() * a.length | 0];
let capT = 0; function caption(s, sec = 1.6) { $('cap').textContent = s; $('cap').style.opacity = 1; capT = sec; }

/* ===================== 關卡 ===================== */
// 每塊平台：x 中心、d0~d1 前後範圍、w 寬、y 高度；span＝身體左右走動對應的寬度；cx＝身體站中間時的位置
const LV = { plats: [], obs: [], cheese: [], pads: [], boosts: [], secs: [], root: null, goal: null, party: null, n: 0 };
const friends = [0x1f6db0, 0xe8a90c, 0x5a9a58, 0xe07a2c].map(c => { const m = makeMouse(c); m.root.scale.setScalar(0.95); return m; });
const NL = 5;
function buildLevel(n) {
  if (LV.root) { scene.remove(LV.root); LV.root.traverse(o => { if (o.geometry && o.isMesh && o.userData.own) o.geometry.dispose(); }); }
  const root = LV.root = new THREE.Group(); scene.add(root); Object.assign(LV, { plats: [], obs: [], cheese: [], pads: [], boosts: [], secs: [], n }); reseed(11 + n * 97); G.sec = 0;
  let d = -4, sec = null, si = -1;
  const section = (x, z, h) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = h; root.add(g); sec = { g, x, z, h, segs: [{ d0: 0, k: 0, X: 0, D: 0, th: 0 }], fr: {} }; LV.secs.push(sec); si++; };
  section(0, 0, 0);
  // 路上某一點的座標框：直路就是整段本身，彎道則跟著切線轉
  const frame = dd => { const S = sec, b = bend(S, 0, dd), th = b.th; if (S.segs.length === 1) return S.g; const key = b.k ? 'c' + dd.toFixed(2) : 's' + th.toFixed(3) + S.segs.findLastIndex(e => e.d0 <= dd); if (S.fr[key]) return S.fr[key];
    const g = S.fr[key] = new THREE.Group(); g.rotation.y = -th; g.position.set(b.X - dd * Math.sin(th), 0, -(b.D - dd * Math.cos(th))); S.g.add(g); return g; };
  const put = (o, x, y, dd) => { frame(dd).add(at(o, x, y, -dd)); return o; };
  const plat = (gap, w, l, o = {}) => {
    d += gap; const p = Object.assign({ x: 0, y: 0, w, l, bar: 'yellow', span: Math.min(8, w), cx: 0, pitch: 0, sec: si }, o, { d0: d, d1: d + l }); d += l;
    p.o = makePlatform({ w, l, bar: p.bar, narrow: p.narrow }); p.o.traverse(m => m.userData.own = true); p.x0 = p.x; put(p.o, p.x, p.y, (p.d0 + p.d1) / 2); LV.plats.push(p); return p;
  };
  const wedge = (x, y, dd) => { const o = makeWedge(1.15); put(o, x, y + 0.95, dd); LV.cheese.push({ o, x, y: y + 0.95, d: dd, t: rnd() * 6, sec: si }); };
  const arc = (x0, x1, y0, y1, a, b, up = 0.5) => { for (let i = 0; i < 3; i++) { const k = i / 2; wedge(lerp(x0, x1, k), lerp(y0, y1, k) + 0.5 + Math.sin(k * Math.PI) * up, lerp(a, b, k)); } };
  const block = (x, y, dd, solid = true, rot = 0) => { const o = makeBlock(); o.rotation.y = rot; put(o, x, y + 0.575, dd); if (solid) LV.obs.push({ kind: 'block', o, x, y, d: dd, hw: 0.6, hd: 0.6, h: 1.15, sec: si }); return o; };
  const hurdle = (p, dd, w) => { const o = put(makeHurdle(w), p.x, p.y, dd); LV.obs.push({ kind: 'hurdle', o, x: p.x, y: p.y, d: dd, hw: w / 2, hd: 0.12, h: 0.72, sec: si }); };
  const lampAt = (x, y, dd) => put(makeLamp(), x, y, dd);
  const fence = (x0, d0, x1, d1, y) => { const f = makeFence(x0, -d0, x1, -d1); frame(d0).add(f); f.position.y = y; };
  const signUnder = (x, y, dd) => put(makeSign(2), x, y - 1.35, dd);
  const deck = (x, y, dd, w, l, bar) => { const o = makePlatform({ w, l, bar }); o.traverse(m => m.userData.own = true); put(o, x, y, dd); return o; };
  // 彈跳床：滾上去就空翻彈到高處
  const pad = p => { const w = p.w - 0.5, o = put(makePad(w), p.x, p.y, p.d1 - 1.35); LV.pads.push({ o, x: p.x, y: p.y, d: p.d1 - 1.35, hw: w / 2, sec: si, t: 9 }); };
  // 弧形木棧道：parts＝[長度, 轉幾度(正右負左), 哪邊有繩欄 'L''R''LR'或'']…；擦到繩欄會跌倒，沒繩欄的地方會掉下去
  const walk = (gap, w, parts, o = {}) => {
    d += gap; const d0 = d, S = sec, rails = [], cps = []; for (const [len, deg, side = ''] of parts) { rails.push({ d0: d, d1: d + len, side }); if (!deg) cps.push(d + 0.8); const b = bend(S, 0, d), k = deg * Math.PI / 180 / len; S.segs.push({ d0: d, k, X: b.X, D: b.D, th: b.th }); d += len; } { const b = bend(S, 0, d - 1e-6); S.segs.push({ d0: d, k: 0, X: b.X, D: b.D, th: b.th }); }
    const p = Object.assign({ x: 0, x0: 0, y: 0, w, l: d - d0, bar: 'yellow', span: w - 1.4, cx: 0, pitch: 0.3, sec: si, rails, cps }, o, { d0, d1: d }); p.o = makeWalk(w, d0, d, (x, q) => bend(S, x, q), rails); p.o.traverse(m => m.userData.own = true); p.o.position.y = p.y; S.g.add(p.o); LV.plats.push(p);
    parts.reduce((q, [len, deg]) => { if (deg) { const t = Math.sign(deg), o = put(makeArrow(t), -t * (w / 2 + 5.5), p.y - 1.6, q + len * 0.55); o.rotation.y = t * 0.35; } return q + len; }, d0); return p;
  };
  // 彈簧床：踩到就往下一塊彈（sup＝要蹲下去才彈得到下一塊，不蹲就原地彈）
  const tramp = (gap, x, rr, o = {}) => { d += gap; const p = Object.assign({ x, x0: x, y: 0, w: rr * 2, l: rr * 2, r: rr, tramp: true, span: 7, cx: 0, pitch: 0.5, sec: si, sag: 0, sagT: 9, sagA: 0 }, o, { d0: d, d1: d + rr * 2 }); d += rr * 2; p.o = makeTramp(rr, !!p.sup, p.y); p.o.traverse(m => m.userData.own = true); put(p.o, x, p.y, d - rr); LV.plats.push(p); return p; };
  // 只彎路線、不鋪地板（給彈簧床排成弧形用）
  const bendPath = (len, deg) => { const S = sec, b = bend(S, 0, d), q = { d0: d, k: deg * Math.PI / 180 / len, X: b.X, D: b.D, th: b.th }; S.segs.push(q); const e = bend(S, 0, d + len - 1e-6); S.segs.push({ d0: d + len, k: 0, X: e.X, D: e.D, th: e.th }); };
  const ring = (x, y, dd, n = 7, R0 = 1.5) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; wedge(x + Math.cos(a) * R0, y + Math.sin(a) * R0 - 0.95, dd); } };
  // 加速帶：踩上去就衝
  const boost = (p, dd, l = 5) => { const o = put(makeBoost(p.w - 1.6, l), p.x, p.y, dd); LV.boosts.push({ o, x: p.x, d: dd, hw: (p.w - 1.6) / 2, hd: l / 2, sec: si, t: 9 }); };
  // 轉角廣場：走到中央整段路轉 90 度（turn 1 右、-1 左）
  const corner = (gap, w, turn, o = {}) => {
    const p = plat(gap, w, w, Object.assign({ corner: turn }, o)), dc = (p.d0 + p.d1) / 2, e = w / 2 - 0.25;
    fence(-e, p.d1 - 0.25, e, p.d1 - 0.25, p.y); fence(-turn * e, p.d0 + 0.3, -turn * e, p.d1 - 0.25, p.y); lampAt(-e, p.y, p.d1 - 0.3); lampAt(e, p.y, p.d1 - 0.3); put(makeArrow(turn), 0, p.y, p.d1 - 0.9);
    wedge(0, p.y, dc - 2.6); wedge(turn * 0.8, p.y, dc + 0.4); wedge(turn * 3, p.y, dc + 1.2);
    const S = sec, c = Math.cos(S.h), s = Math.sin(S.h), { X, D, th } = bend(S, p.x, dc); section(S.x + X * c - D * s, S.z - X * s - D * c, S.h - th - turn * Math.PI / 2);
    LV.plats.push({ x: 0, y: p.y, w, l: w, span: 8, cx: 0, pitch: 0, sec: si, d0: -w / 2, d1: w / 2, bar: p.bar, twin: true, o: p.o, x0: 0 }); d = w / 2; return p;
  };
  // 終點：起司派對廣場
  const finale = (gap, o = {}) => {
    const p = plat(gap, 17, 25, Object.assign({ span: 9 }, o)), td = p.d1 - 7.5, y = p.y, e = p.w / 2 - 0.3, P = LV.party = { sec: si, td, y, bl: [], pals: [], cannons: [] };
    put(makeArch(7.4, 4), 0, y, p.d0 + 4.5); put(makeCarpet(3.2, td - 3 - p.d0 - 0.6), 0, y, (p.d0 + 0.6 + td - 3) / 2); put(makeTower(), 0, y, td);
    fence(-e, p.d1 - 0.25, e, p.d1 - 0.25, y); for (const s of [-1, 1]) {
      fence(s * e, p.d0 + 0.4, s * e, p.d1 - 0.25, y); const L = [p.d0 + 0.6, p.d0 + 9, td, p.d1 - 0.4]; for (const q of L) lampAt(s * (e - 0.05), y, q);
      for (let i = 0; i < 3; i++) { const f = makeBunting(s * e, y + 2.6, -L[i], s * e, y + 2.6, -L[i + 1], 0.6); frame(td).add(f); }
      frame(td).add(makeBunting(s * e, y + 2.7, -td, s * 1.6, y + 4.4, -(td + 2.2), 0.5));
      for (const q of [p.d0 + 2.4, td - 5, td + 4.5]) { const b = put(makeBalloons(5), s * (e - 1.3), y, q); P.bl.push(b); }
      put(makeWedge(4.2), s * 5.9, y + 1.15, td + 3.4).rotation.y = s * 0.7; block(s * 6.6, y, td - 2.6, false, s * 0.3); block(s * 5.2, y, td - 1.2, false, -s * 0.2);
      const cn = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 1.1, 16), M.bluep); cn.castShadow = true; cn.rotation.z = -s * 0.35; put(cn, s * 4, y + 0.55, td - 4.4); P.cannons.push([s * 4, td - 4.4]); for (let i = 0; i < 3; i++) wedge(s * 0.0 + s * 2.6, y, p.d0 + 7 + i * 2);
    }
    friends.forEach((m, i) => { const s = i % 2 ? 1 : -1, x = i < 2 ? s * 5.2 : s * 6.6, q = i < 2 ? td - 1.2 : td - 2.6; frame(td).add(m.root); m.root.position.set(x, y + 1.15, -q); m.root.rotation.y = Math.PI - s * 0.45; P.pals.push({ m, y: y + 1.15, t: i * 1.7 }); });
    LV.goal = { d: td - 5.4, x: 0, y, sec: si, td };
  };

  let p, y;
  if (n === 0) {                                             // 黃→藍→紅一路往上，大廣場右轉，彈跳床上二樓，再左轉
    sun.userData = { dir: [-0.80, 0.62, -0.52] };
    plat(0, 10, 14, { bar: 'yellow' });
    p = plat(3, 9.4, 8.5, { bar: 'yellow' }); arc(0, 0, 0, 0, p.d0 - 2.6, p.d0 - 0.2);
    p = plat(2.7, 8.6, 8.5, { bar: 'blue', y: 0.5 }); arc(0, 0, 0, 0.5, p.d0 - 2.4, p.d0 - 0.2, 0.7); wedge(-2, 0.5, p.d0 + 4);
    p = plat(2.7, 8.6, 8.5, { bar: 'red', y: 1 }); arc(0, 0, 0.5, 1, p.d0 - 2.4, p.d0 - 0.2, 0.7); wedge(2, 1, p.d0 + 4);
    deck(-15, 1.6, d - 4, 10, 9, 'red'); for (let i = 0; i < 4; i++) block(-10.8 - i * 1.35, 1.6, d - 8, false); signUnder(-10.4, 1.6, d - 8.6);
    corner(2.8, 15, 1, { bar: 'blue', y: 1 });
    p = plat(2.4, 8.4, 8, { bar: 'blue', y: 1.7 }); arc(0, 0, 1, 1.7, p.d0 - 2.2, p.d0 - 0.1, 0.8);
    p = plat(2.4, 6, 8, { bar: 'yellow', y: 2.4 }); arc(0, 0, 1.7, 2.4, p.d0 - 2.2, p.d0 - 0.1, 0.8); pad(p); y = 5; arc(0, 0, 3.8, 5, p.d1 - 0.4, p.d1 + 2.8, 1.4);
    p = plat(2.8, 9, 11, { bar: 'red', y }); block(-2.6, y, p.d0 + 6); block(2.7, y, p.d0 + 8); wedge(0, y, p.d0 + 7);
    deck(15, 3.4, p.d0 - 6, 11, 9, 'blue'); for (let i = 0; i < 4; i++) block(10.8 + i * 1.35, 3.4, p.d0 - 10, false); signUnder(10.6, 3.4, p.d0 - 10.6);
    corner(2.6, 12, -1, { bar: 'yellow', y });
    p = plat(2.6, 8, 8, { bar: 'blue', y: y + 0.5 }); arc(0, 0, y, y + 0.5, p.d0 - 2.3, p.d0 - 0.1, 0.7);
    finale(2.7, { bar: 'red', y: y + 0.5 });
  } else if (n === 1) {                                      // 窄橋→左轉→左右交錯往上爬→右轉→彈跳床→高空窄橋→左轉
    sun.userData = { dir: [0.92, 0.60, 0.34] };
    plat(0, 13, 14, { bar: 'yellow', pitch: 0.6 });
    p = plat(0, 2.5, 10, { narrow: true, span: 2.6, pitch: 1, say: 'narrow' }); for (let i = 0; i < 3; i++) wedge(0, 0, p.d0 + 2.5 + i * 2.6);
    p = plat(2.3, 2.5, 9, { narrow: true, span: 2.6, pitch: 1 }); wedge(0, 0.5, p.d0 - 1.1); wedge(0, 0, p.d0 + 5);
    const yd = d - 8, dk = deck(16, -1.2, yd, 11, 20, 'yellow'); dk.rotation.y = 0.06; for (let i = 0; i < 3; i++) put(makeGate(2.6, 2.4), 14.5, -1.2, yd - 5 + i * 5); block(12.2, -1.2, yd - 8, false); block(13.6, -1.2, yd - 8, false); block(12.9, -0.05, yd - 8, false);
    corner(0, 12, -1, { bar: 'yellow', pitch: 0.4 });
    p = plat(2.5, 7, 8, { bar: 'yellow', x: 2.6, y: 0.5, pitch: 0.4 }); arc(1.6, 2, 0, 0.5, p.d0 - 2.2, p.d0 - 0.1, 0.7);
    p = plat(2.5, 7, 8, { bar: 'blue', x: -2.6, y: 1, pitch: 0.4 }); arc(0, -0.8, 0.5, 1, p.d0 - 2.2, p.d0 - 0.1, 0.7);
    p = plat(2.5, 7, 8, { bar: 'red', x: 2.6, y: 1.5, pitch: 0.4 }); arc(0, 0.8, 1, 1.5, p.d0 - 2.2, p.d0 - 0.1, 0.7);
    corner(2.5, 12, 1, { bar: 'yellow', y: 2 });
    p = plat(2.3, 6, 8, { bar: 'blue', y: 2.7 }); pad(p); y = 5.3; arc(0, 0, 4.1, y, p.d1 - 0.4, p.d1 + 2.8, 1.4);
    p = plat(2.8, 9, 7, { bar: 'yellow', y }); lampAt(-4.1, y, p.d0 + 0.5); lampAt(4.1, y, p.d0 + 0.5);
    p = plat(0, 2.5, 10, { narrow: true, span: 2.6, pitch: 1, y, say: 'narrow' }); for (let i = 0; i < 3; i++) wedge(0, y, p.d0 + 2.5 + i * 2.6);
    corner(0, 12, -1, { bar: 'yellow', y });
    p = plat(2.4, 8, 7, { bar: 'red', y: y + 0.6 }); arc(0, 0, y, y + 0.6, p.d0 - 2.2, p.d0 - 0.1, 0.7);
    finale(2.6, { bar: 'yellow', y: y + 0.6 });
  } else if (n === 3) {                                      // 弧形木棧道：右彎→直線中央加速帶→左大彎→跳→迴旋彎→派對
    sun.userData = { dir: [-0.62, 0.66, 0.42] };
    plat(0, 10, 11, { bar: 'yellow' });
    p = walk(0, 6, [[4, 0, 'LR'], [22, 90, 'LR'], [18, 0, ''], [27, -100, ''], [6, 0, 'LR']], { say: 'walk' }); const a = p.d0;
    for (let i = 0; i < 6; i++) wedge(0.5, 0, a + 6 + i * 3.6); block(-1.7, 0, a + 29.5); boost(p, a + 37); for (let i = 0; i < 8; i++) wedge(-0.6, 0, a + 45 + i * 3.2);
    deck(-13, -1.5, a + 36, 10, 10, 'red'); for (let i = 0; i < 3; i++) block(-10 - i * 1.4, -1.5, a + 33, false);
    p = plat(2.6, 9, 13, { bar: 'blue', y: 0.5 }); arc(0, 0, 0, 0.5, p.d0 - 2.3, p.d0 - 0.1, 0.7); lampAt(-4.1, 0.5, p.d0 + 0.5); lampAt(4.1, 0.5, p.d0 + 0.5); hurdle(p, p.d0 + 8.6, 6.6);
    p = walk(0, 4.8, [[3, 0, ''], [15, 70, ''], [4, 0, ''], [15, -70, ''], [4, 0, ''], [27, 110, 'L'], [6, 0, 'LR']], { y: 0.5 }); const b = p.d0;
    for (let i = 0; i < 4; i++) { wedge(0.5, 0.5, b + 5 + i * 3.6); wedge(-0.5, 0.5, b + 24 + i * 3.6); } for (let i = 0; i < 6; i++) wedge(0.5, 0.5, b + 44 + i * 4);
    finale(2.6, { bar: 'blue', y: 1 });
  } else if (n === 4) {                                      // 彈簧床：直線連彈→超級彈上高台→右轉→弧形左右交錯→三連超級彈→派對
    sun.userData = { dir: [-0.70, 0.66, -0.30] };
    plat(0, 10, 10, { bar: 'yellow' });
    let q = tramp(0.4, 0, 2.5, { y: -0.6, say: 'tramp' }); for (const x of [2.45, 0.2, -2.45]) { const f = q; q = tramp(1.3, x, 2.1, { y: -0.6 }); wedge((f.x + x) / 2, 1.1, (f.d1 + q.d0) / 2); wedge(x, -0.2, q.d0 + 2.1); }
    p = plat(1.5, 9, 8, { bar: 'blue', y: -0.3 }); lampAt(-4.1, -0.3, p.d0 + 0.5); lampAt(4.1, -0.3, p.d0 + 0.5);
    q = tramp(0.4, 0, 2.7, { y: -0.9, sup: true, say: 'sup' }); for (let i = 0; i < 3; i++) wedge(0, 0.9 + i * 0.95, q.d0 + 3.4 + i * 0.7); ring(0, 4.4, q.d1 + 0.2);
    y = 2.6; deck(-14, 0.4, d - 8, 10, 10, 'red'); for (let i = 0; i < 3; i++) block(-11 - i * 1.4, 0.4, d - 11, false);
    corner(1.5, 12, 1, { bar: 'yellow', y });
    q = tramp(0.4, 0, 2.3, { y: y - 0.6 }); bendPath(31, -95); [2.3, 0, -2.3, -0.2, 2.3].forEach((x, i) => { const f = q; q = tramp(1.3, x, 1.8, { y: y - 0.6 + i * 0.2 }); wedge((f.x + x) / 2, q.y + 1.7, (f.d1 + q.d0) / 2); wedge(x, q.y + 0.3, q.d0 + 1.8); });
    q = tramp(1.3, 0, 1.9, { y: y + 0.4, move: 1.5 }); wedge(0, q.y + 1.4, q.d0 + 1.9);
    y = 3.2; p = plat(1.5, 9, 10, { bar: 'red', y }); block(-2.4, y, p.d0 + 5.5); block(2.6, y, p.d0 + 7); lampAt(-4.1, y, p.d0 + 0.5); lampAt(4.1, y, p.d0 + 0.5);
    q = tramp(0.4, 0, 2.5, { y: y - 0.6, sup: true }); wedge(0, y + 1.8, q.d1 - 0.6); q = tramp(1.4, -2.7, 2.3, { y: y + 2.6, sup: true }); wedge(-2.7, q.y + 2.4, q.d1 - 0.6); q = tramp(1.4, 0.8, 3, { y: y + 5.6, sup: true }); ring(0.4, q.y + 4.7, q.d1 + 0.2, 8, 1.7);
    finale(1.6, { bar: 'blue', y: y + 8.6 });
  } else {                                                    // 積木＋矮欄→右轉→漂浮平台＋兩段彈跳→再右轉→高空交錯→左轉
    sun.userData = { dir: [-0.85, 0.62, 0.20] };
    plat(0, 10, 13, { bar: 'red' });
    p = plat(2.8, 10, 15, { bar: 'blue', say: 'blocks' }); block(-1.6, 0, p.d0 + 5, true, 0.2); block(2.4, 0, p.d0 + 8.5, true, -0.15); block(-2.6, 0, p.d0 + 12); wedge(1.4, 0, p.d0 + 5); wedge(-0.8, 0, p.d0 + 8.5); wedge(1, 0, p.d0 + 12);
    p = plat(2.6, 8, 15, { bar: 'red', y: 0.5 }); hurdle(p, p.d0 + 8, 6.6); arc(0, 0, 0.5, 0.5, p.d0 + 6.8, p.d0 + 9.2);
    deck(-16, 1, 30, 11, 12, 'blue'); for (let i = 0; i < 4; i++) block(-11.8 - i * 1.4, 1, 25.5, false); signUnder(-11.4, 1, 23.9);
    corner(2.6, 12, 1, { bar: 'yellow', y: 0.5 });
    p = plat(2.5, 6, 8, { bar: 'yellow', y: 0.5, move: 1.7 }); wedge(0, 0.5, p.d0 + 4);
    p = plat(2.5, 6, 8, { bar: 'blue', y: 0.9 }); pad(p); y = 3.4; arc(0, 0, 2.3, y, p.d1 - 0.4, p.d1 + 2.8, 1.4);
    p = plat(2.8, 6.5, 9, { bar: 'red', y }); pad(p); y = 5.9; arc(0, 0, 4.8, y, p.d1 - 0.4, p.d1 + 2.8, 1.4);
    p = plat(2.8, 9, 8, { bar: 'yellow', y }); lampAt(-4.1, y, p.d0 + 0.5); lampAt(4.1, y, p.d0 + 0.5);
    corner(2.6, 12, 1, { bar: 'blue', y });
    p = plat(2.5, 7, 7, { bar: 'yellow', x: -2.6, y: y + 0.4, pitch: 0.4 }); wedge(-2, y + 0.4, p.d0 + 4); p = plat(2.5, 7, 7, { bar: 'red', x: 2.6, y: y + 0.8, pitch: 0.4 }); wedge(2, y + 0.8, p.d0 + 4);
    p = plat(0, 2.5, 9, { narrow: true, span: 2.6, cx: 2.6, x: 2.6, pitch: 1, y: y + 0.8, say: 'narrow' }); for (let i = 0; i < 3; i++) wedge(2.6, y + 0.8, p.d0 + 2 + i * 2.4);
    corner(0, 13, -1, { bar: 'red', y: y + 0.8 });
    p = plat(2.5, 8, 10, { bar: 'blue', y: y + 0.8 }); hurdle(p, p.d0 + 5.5, 6.6);
    finale(2.6, { bar: 'red', y: y + 0.8 });
  }
  sunDir.set(...sun.userData.dir).normalize();
}

/* ===================== 狀態 ===================== */
const SAVE = 'g12-cheese-v1'; let save = { level: 0, cheese: 0, round: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (e) {}
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} };
const G = { sec: 0, flip: 0, phase: 'title', mode: 'touch', t: 0, x: 0, y: 0, d: 0, v: 0, vy: 0, yaw: 0, lean: 0, leanV: 0, spin: 0, ground: true, crouch: 0, squash: 0, charge: -1, auto: 0, coyote: 0, air: 0, airT: 0, st: 'roll', stT: 0, side: 1, hard: 0, flail: 0, cp: null, plat: null, level: 0, step: 0, waitT: 0, pauseUntil: 0, close: 0, lost: 0, touchStick: 0, touchJump: false, inv: 0, got: 0, gaugeT: 0, turn: 0, said: {}, bodyTx: null, falls: 0 };
const NARROW_IN = 0.24;
function groundAt(x, d) { let best = null; for (const p of LV.plats) { if (p.sec !== G.sec) continue; if (p.tramp) { const c = (p.d0 + p.d1) / 2; if (Math.hypot(x - p.x, d - c) < p.r + 0.12 + (G.oops >= 3 ? 0.35 : 0) && (!best || p.y > best.y)) best = p; continue; } const m = p.narrow ? NARROW_IN : 0.12; if (Math.abs(x - p.x) < p.w / 2 + m && d > p.d0 - 0.25 && d < p.d1 + 0.25 && (!best || p.y > best.y)) best = p; } return best; }
function placeAt(p) { G.boost = 0; G.tr = G.fly = null; G.supT = 9; G.vx = 0; G.same = 0; G.sec = p.sec; Object.assign(G, { flip: 0, x: p.x, y: p.y, d: p.cps ? p.cps.filter(q => q <= G.fallD).pop() || p.cps[0] : Math.min(p.d0 + 2.2, (p.d0 + p.d1) / 2), v: 0, vy: 0, yaw: 0, lean: 0, leanV: 0, ground: true, crouch: 0, charge: -1, air: 0, airT: 0, st: 'roll', stT: 0, flail: 0, plat: p, hard: 0, inv: 1.2, waitT: 0, turn: 0, bodyTx: null }); if (p === LV.plats[0]) G.d = 0; camInit = true; }
function startLevel(n, drop) { G.level = n; buildLevel(n % NL); G.cp = LV.plats[0]; G.said = {}; G.falls = G.oops = 0; G.kS = 0; placeAt(G.cp); G.phase = 'play'; G.stT = 0; hopT = -1; if (drop) { G.y = 7; G.vy = -2; G.ground = false; G.air = G.crouch = 1; } caption('第 ' + (n + 1) + ' 關'); }
const baseV = () => 4.3 + Math.min(1.4, [0, 1, 2, 2, 2][G.level % NL] * 0.35 + save.round * 0.3);
const bodyMode = () => G.mode === 'body' && IN.bodyX != null && !IN.stick;

function tip(side, bonk) { if (G.st !== 'roll' || G.inv > 0) return; G.st = 'tip'; G.stT = 0; G.side = side || (R() < 0.5 ? -1 : 1); G.charge = -1; G.auto = 0; SFX.tip(); say(bonk ? 'tip2' : 'tip1', 2); }
function jump(k) { G.vy = 6.1 + 1.7 * k; G.v = Math.max(G.v, 4.7 + k * 0.5); G.ground = false; G.airT = 0; G.charge = -1; G.auto = 0; G.coyote = 9; G.gaugeT = 0.35; SFX.jump(); burst(G.x, G.y + 0.06, -G.d, 5, 0x5a3a22, 1.3, 0.025); }

// 彈簧床：陷下去（tr）→ 彈出去（fly，前進距離自動算好，玩家只管左右對準）
function landTramp(q) { const sup = G.supT < 0.45; G.tr = { t: 0, sup }; G.fly = null; G.y = q.y; G.ground = true; G.v = 0; G.vy = 0; G.coyote = 0; G.charge = -1; G.auto = 0; G.squash = 0.8; G.flip = 0; setPlat(q); burst(G.x, G.y + 0.1, -G.d, 5, [0xf5b61e, 0xf0e8de], 1.5, 0.04); }
function stepTramp(dt, hit) {
  const q = G.plat, r = G.tr; if (hit) r.sup = true; r.t += dt; const T = r.sup ? 0.34 : 0.24, k = Math.min(1, r.t / T); q.sag = Math.sin(k * Math.PI * 0.94) * (r.sup ? 0.8 : 0.48); q.sagT = 0; G.y = q.y - q.sag; G.crouch += (1 - G.crouch) * ease(dt, 20); G.air *= 1 - ease(dt, 12); G.lean *= 1 - ease(dt, 6); G.squash *= 1 - ease(dt, 9); if (k < 1) return;
  const i = LV.plats.indexOf(q), nx = LV.plats[i + 1], up = r.sup, to = q.sup && !up ? q : nx, vy = up ? 11.4 : 7.6, dd = to.tramp ? (to.d0 + to.d1) / 2 : to.d0 + 1.7, air = (vy + Math.sqrt(Math.max(0.1, vy * vy - 28 * (to.y - q.y)))) / 14;
  q.sagA = q.sag = up ? 0.5 : 0.3; q.sagT = 0; G.tr = null; G.y = q.y; G.fly = { to, d: dd }; G.ground = false; G.vy = vy; G.v = (dd - G.d) / air; G.vx = 0; G.airT = 0; G.coyote = 9; G.supT = 9; if (up) { G.flip = 0.001; SFX.pad(); say('sup2', 2); } else SFX.boing();
  if (to === q) { if (++G.same % 3 === 1) { caption(G.mode === 'body' && !IN.btnDevice ? '蹲下去，再站起來！' : '按住「跳」彈更高！', 2); if (G.same > 1) say('jump', 1); } } else G.same = 0;
}
function update(dt) {
  G.t += dt; const now = G.t; if (capT > 0 && (capT -= dt) <= 0) $('cap').style.opacity = 0;
  for (const p of LV.plats) if (p.move) { const nx = p.x0 + Math.sin(now * 0.75) * p.move; if (G.plat === p && G.ground && G.st !== 'fall') G.x += nx - p.x; p.x = nx; p.o.position.x = nx; }
  for (const c of LV.cheese) if (!c.gone) { c.o.rotation.y = now * 1.6 + c.t; c.o.position.y = c.y + Math.sin(now * 2 + c.t) * 0.07; } else if (c.o.visible) { c.g += dt * 5; c.o.scale.setScalar(Math.max(0.01, 1.15 * (1 - c.g))); c.o.position.lerp(tmpV.set(G.x, G.y + 1.5, -G.d), 0.2); if (c.g >= 1) c.o.visible = false; }
  for (const q of LV.pads) { q.t += dt; q.o.userData.top.position.y = Math.sin(Math.min(q.t, 1) * 26) * 0.16 * Math.exp(-q.t * 5); }
  for (const q of LV.boosts) { q.t += dt; q.o.userData.m.emissiveIntensity = 0.32 + 0.14 * Math.sin(now * 4) + 0.7 * Math.exp(-q.t * 2); q.o.userData.tex.offset.y = -(now * 0.55) % 1; }
  for (const p of LV.plats) if (p.tramp && p.sagT < 1.6) { if (!(G.tr && G.plat === p)) { p.sagT += dt; p.sag = p.sagA * Math.exp(-p.sagT * 4) * Math.cos(p.sagT * 26); } sagTramp(p.o, p.sag); }
  { const f = G.fly, on = !!f && G.st === 'roll'; aim.visible = on; if (on) { const ok = f.to.tramp ? Math.abs(G.x - f.to.x) < f.to.r : Math.abs(G.x - f.to.x) < f.to.w / 2; toWorld(G.x, f.to.y + 0.1, f.d, aim.position); aim.material.color.setHex(ok ? 0xffd23a : 0xff5a4a); aim.scale.setScalar(1 + Math.sin(now * 9) * 0.07); } }
  updateParty(dt);
  for (const o of LV.obs) if (o.fly) { o.fly += dt; const m = o.o; m.position.x += o.vx * dt; m.position.y += (o.vy -= 14 * dt) * dt; m.position.z -= o.vd * dt; m.rotation.x -= dt * 5; m.rotation.z += dt * 3 * o.vx; if (o.fly > 3) { m.visible = false; } }
  if (G.phase === 'title') { G.crouch = 0; KI.consume(); return; }

  // 護眼：太靠近就暫停 5 秒
  if (G.pauseUntil) { if (now >= G.pauseUntil) { G.pauseUntil = 0; G.close = 0; } else { caption('退後一點！' + Math.ceil(G.pauseUntil - now), 0.3); KI.consume(); return; } }
  if (IN.poseSeen && IN.shoulderW > 0.28) { G.close += dt; if (G.close > 0.4) { G.pauseUntil = now + 5; SFX.alarm(); say('close', 9); KI.consume(); return; } } else G.close = 0;
  if (G.phase === 'win') return updateWin(dt);

  /* --- 輸入 --- */
  const p = G.plat || LV.plats[0]; let steer = 0;
  // 彎道離心力：越快甩越外面，要往內側站（轉）才過得去；失敗三次後放輕一點
  G.kS += ((p.cps && G.ground ? curveK() * G.v * G.v * (G.oops >= 8 ? 0.2 : G.oops >= 5 ? 0.4 : G.oops >= 3 ? 0.65 : 1) : 0) - G.kS) * ease(dt, 2.6);
  if (bodyMode()) {                                          // 人站哪裡，起司輪就滾去哪裡
    let nx = p, k = clamp((G.d - (p.d1 - 5)) / 5, 0, 1); const i = LV.plats.indexOf(p); if (LV.plats[i + 1] && LV.plats[i + 1].sec === p.sec) nx = LV.plats[i + 1];
    const cx = lerp(p.cx, nx.cx, k), span = p.narrow ? p.span : lerp(p.span, nx.narrow ? 4 : nx.span, k);
    G.bodyTx = cx + (IN.bodyX - 0.5) * span - clamp(G.kS * 1.4, -3.4, 3.4); steer = clamp((G.bodyTx - G.x) * 0.85, -0.85, 0.85);
  } else steer = IN.stick || G.touchStick;
  const sq = G.mode === 'body' && IN.squat, btn = IN.held.A || IN.held.B || G.touchJump || sq, pressed = IN.pressed.A || IN.pressed.B; KI.consume(); G.supT = btn || pressed ? 0 : G.supT + dt;
  if (G.tr) { if (G.plat.move) G.x += 0; stepTramp(dt, btn || pressed); return; }
  G.lost = G.mode === 'body' && !IN.poseSeen && !IN.stick && !btn && !G.manual ? G.lost + dt : 0; if (G.lost > 1.5) { caption('站到鏡頭前面', 0.3); steer = 0; }
  if (G.inv > 0) G.inv -= dt; G.stT += dt;

  if (G.st === 'fall') {                                     // 掉進雲海 → 黑幕 → 回到這塊平台
    G.vy -= 14 * dt; G.y += G.vy * dt; G.d += G.v * dt; G.x += Math.sin(G.yaw) * G.v * dt; G.v *= 1 - dt * 0.6; G.lean += (G.side * 1.1 - G.lean) * dt * 1.6; G.flail = 1; G.spin += G.v * dt / WR;
    $('fade').style.opacity = clamp((G.stT - 1.25) / 0.35, 0, 1);
    if (G.stT > 1.8) { G.falls++; G.oops++; placeAt(G.cp); G.fadeIn = 0.5; } return;
  }
  if (G.fadeIn > 0) { G.fadeIn -= dt; $('fade').style.opacity = clamp(G.fadeIn / 0.5, 0, 1); }

  if (G.st === 'tip') {                                      // 側翻：躺平 → 掛在旁邊掙扎 → 爬起來
    const s = G.stT; G.v *= 1 - Math.min(1, dt * 3.5); const T0 = 0.5, T1 = 1.75, T2 = 2.35, H = Math.PI / 2;
    if (s < T0) G.lean = lerp(G.lean, G.side * H, Math.pow(s / T0, 2)); else if (s < T1) G.lean = G.side * (H + Math.sin((s - T0) * 16) * 0.05 * Math.exp(-(s - T0) * 5)); else G.lean = G.side * H * (1 - THREE.MathUtils.smoothstep(s, T1, T2));
    if (s >= T0 && !G.splat) { G.splat = true; burst(G.x, G.y + 0.1, -G.d, 10, [0x7a5232, 0xe8a51e], 2, 0.03); }
    if (s >= T1 && !G.upS) { G.upS = true; SFX.up(); }
    G.flail = s < T1 ? 1 : Math.max(0, 1 - (s - T1) * 3); const nd = G.d + G.v * dt, g = groundAt(G.x, nd + 0.4 * Math.sign(G.v)); if (g) G.d = nd; else G.v = 0; G.spin += G.v * dt / WR; G.yaw *= 1 - dt * 2; G.crouch += (0 - G.crouch) * ease(dt, 10);
    const q = G.plat; if (q && !q.narrow) G.x = clamp(G.x, q.x - q.w / 2 + 0.9, q.x + q.w / 2 - 0.9); else if (q) G.x += (clamp(G.x, q.x - 0.45, q.x + 0.45) - G.x) * dt * 4;
    if (q && q.cps) G.x += (clamp(G.x, q.x - q.w / 2 + 1.9, q.x + q.w / 2 - 1.9) - G.x) * ease(dt, 1.6);
    if (s > T2) { G.st = 'roll'; G.lean = 0; G.flail = 0; G.inv = 1; G.splat = G.upS = false; G.v = 0; } return;
  }

  /* --- 滾動 --- */
  const want = G.lost > 1.5 ? 0 : baseV() * (IN.stickY > 0.3 ? 1.25 : IN.stickY < -0.3 && !bodyMode() ? 0 : 1); let tv = want;
  const ahead = groundAt(G.x, G.d + 1.0) , near = G.ground && !groundAt(G.x, G.d + 2.2), assist = G.level === 0 || G.falls >= 2;   // 第一關（或連掉兩次後）會自己停在邊邊等
  // 蹲著＝煞車慢慢滾，到邊緣會停下來等他站起來；身體操控的邊緣減速區也比較長
  if (G.boost > 0) { G.boost -= dt; if (G.ground && G.lost <= 1.5) { tv = Math.max(tv, 8.4 * clamp(G.boost / 0.5, 0.55, 1)); G.v += (tv - G.v) * ease(dt, 5); } if (R() < dt * 26) burst(G.x + (R() - 0.5) * 0.7, G.y + 0.12, -(G.d - 0.6), 1, [0xf5b61e, 0xf0e8de, 0xe07a2c], 1.5, 0.05, 0.6); }
  if (sq && G.ground) tv *= 0.5;
  if (G.ground && (near || (G.mode === 'body' && !groundAt(G.x, G.d + 3.6)))) tv *= G.mode === 'body' ? 0.6 : 0.7; if (G.ground && !ahead && (sq || (assist && G.charge < 0))) { tv = 0; G.v = Math.min(G.v, 1.2); if (!groundAt(G.x, G.d + 0.35)) G.v = 0; }
  G.waitT = G.ground && tv === 0 && G.lost <= 1.5 && G.inv <= 0 && G.charge < 0 ? G.waitT + dt : 0; if (G.waitT > 1.2) { G.waitT = -4; say('jump', 1); caption(G.mode === 'body' && !IN.btnDevice ? '蹲下去…站起來跳！' : '跳！', 1.8); }
  if (G.ground) G.v += clamp(tv - G.v, -7 * dt, 3.4 * dt);
  // 轉角：滾到廣場中央就換到下一段，身體方向慢慢轉正、鏡頭跟著整個轉過去
  const cpz = G.plat; if (cpz && cpz.corner && cpz.sec === G.sec && G.d >= (cpz.d0 + cpz.d1) / 2) {
    const t = cpz.corner, dc = (cpz.d0 + cpz.d1) / 2, ox = G.x - cpz.x, od = G.d - dc; G.sec++; G.x = -t * od; G.d = t * ox; G.yaw -= t * Math.PI / 2; setPlat(LV.plats[LV.plats.indexOf(cpz) + 1]); if (IN.bodyX == null) G.leanV += t * 2;
  }
  const turning = Math.abs(G.yaw) > 0.8; if (turning) G.v = Math.min(G.v, 3.6);
  const yt = steer * (G.ground ? 0.72 : 0.5) * (G.v < 2 ? 1.2 : 1); G.yaw += (yt - G.yaw) * ease(dt, turning ? 2.6 : 4.5);
  const lt = steer * 0.36 + (turning ? -Math.sign(G.yaw) * 0.3 : 0) + clamp(curveK() * G.v * G.v * 0.13, -0.3, 0.3) + Math.sin(now * 2.3) * 0.035 * (1 + (G.v < 0.8 ? 1.4 : 0)); G.leanV += ((lt - G.lean) * 55 - G.leanV * 8) * dt; G.lean += G.leanV * dt;
  if (G.fly) { G.vx += (steer * 3.3 - G.vx) * ease(dt, 7); if (G.oops >= 3) G.x += clamp(G.fly.to.x - G.x, -1, 1) * dt * (G.oops >= 6 ? 1.6 : 0.8); }
  const px = G.x; G.x += G.fly ? G.vx * dt : Math.sin(G.yaw) * Math.max(G.v, 1.2 * Math.abs(steer)) * dt;
  if (G.ground && p.cps) {
    if (!bodyMode()) G.x -= G.kS * 0.62 * dt; const dx = G.x - p.x, sd = Math.sign(dx), out = Math.abs(dx), z = p.rails.find(q => G.d < q.d1) || p.rails[p.rails.length - 1], fenced = z.side.includes(sd > 0 ? 'R' : 'L');
    G.flail += ((out > p.w / 2 - (fenced ? 1.35 : 0.8) ? 0.55 : 0) - G.flail) * ease(dt, 9);          // 快到邊邊：手忙腳亂提醒
    if (fenced && out > p.w / 2 - 0.62) { G.x = p.x + sd * (p.w / 2 - 0.62); if (G.inv <= 0) { SFX.bonk(); G.oops++; G.v *= 0.6; G.boost = 0; burst(G.x + sd * 0.4, G.y + 0.7, -G.d, 8, [0xcdb48c, 0xf5b61e], 2); tip(-sd); return; } }
    if (!G.said.curve && curveK()) { G.said.curve = 1; caption(G.mode === 'body' ? '彎道！往內側站' : '彎道！往內側轉', 2); }
  } else if (G.flail) G.flail *= 1 - ease(dt, 9);
  let nd = G.d + (G.fly ? 1 : Math.cos(G.yaw)) * G.v * dt; G.spin += G.v * dt / WR; G.step += G.v * dt * 2.6;
  // 搖桿打到底太久＝失去平衡（影片裡那一摔）；身體操控不會這樣，只有撞到東西才翻
  G.hard = Math.abs(IN.stick || G.touchStick) > 0.92 && G.ground && G.v > 3 ? G.hard + dt : 0; if (G.hard > 1.5) { G.hard = 0; tip(Math.sign(steer)); return; }

  for (const q of LV.boosts) if (q.sec === G.sec && G.ground && Math.abs(G.x - q.x) < q.hw + 0.3 && Math.abs(nd - q.d) < q.hd) { if (q.t > 2) { SFX.boost(); say('boost', 3); caption('衝啊！', 1.2); burst(G.x, G.y + 0.2, -G.d, 16, CONF, 3, 0.06, 0.9); q.t = 0; } G.boost = 2.6; }
  for (const q of LV.pads) if (q.sec === G.sec && G.ground && Math.abs(G.x - q.x) < q.hw && Math.abs(nd - q.d) < 0.7) {
    q.t = 0; jump(0.5); G.vy = 10.3; G.v = 5.2; G.flip = 0.001; SFX.pad(); say('nice2', 2); break;
  }
  for (const o of LV.obs) {
    if (o.sec !== G.sec || o.fly || G.y - o.y > o.h * 0.8 || G.y < o.y - 0.5) continue;
    if (Math.abs(G.x - o.x) < o.hw + 0.3 && Math.abs(nd - o.d) < o.hd + 0.62) {
      if (o.kind === 'fence') { if (nd < o.d) { nd = Math.min(nd, o.d - 0.72); G.v = Math.min(G.v, 2.2); } }
      else { SFX.bonk(); o.fly = 0.001; o.vx = (o.x - G.x) * 2 + (R() - 0.5); o.vy = 4.5; o.vd = 5; if (o.kind === 'hurdle') o.vx *= 0.2; burst(o.x, o.y + 0.6, -o.d, 6, [0xc0202a, 0xf0e8de], 2); G.v = -1.6; nd = G.d; G.inv = 0; if (!G.ground) { G.vy = 0; } tip(o.x > G.x ? -1 : 1, true); }
    }
  }
  G.d = nd;

  /* --- 跳 --- */
  if (btn && G.charge < 0 && G.ground && !G.auto) { if (!G.btnWas || sq) { G.charge = 0; G.bySquat = sq; } } else if (pressed && !btn && !G.auto && !G.fly) G.auto = 0.6;
  G.btnWas = btn;
  if (G.charge >= 0 && G.ground) { G.charge = Math.min(1, G.charge + dt / 0.65); 
    if (G.bySquat) {                                         // 蹲＝蓄力，站起來＝跳；蹲太短（落地屈膝）或人不見了就取消
      if (G.charge >= 1 && sq) caption('站起來，跳！', 0.3);
      if (!btn) { if (IN.poseSeen && G.charge > 0.22) jump(G.charge); else G.charge = -1; G.bySquat = false; }
    } else if (!btn && G.charge > 0.12) jump(G.charge); }
  if (G.auto > 0) { G.auto -= dt; if (G.ground && G.auto < 0.5) jump(0.45); }

  const g = groundAt(G.x, G.d);
  if (G.ground) {
    if (g && g.tramp && Math.abs(g.y - G.y) < 0.12) { landTramp(g); return; }
    if (g && Math.abs(g.y - G.y) < 0.12) { G.y = g.y; G.coyote = 0; setPlat(g); }
    else if (G.charge >= 0) jump(Math.max(0.3, G.charge)); else if ((G.coyote += dt) > 0.13) { G.ground = false; G.vy = -0.5; G.side = Math.sign(G.yaw) || 1; }
  } else {
    G.airT += dt; if (G.flip) G.flip = Math.min(1, G.flip + dt / 0.95); const y0 = G.y; G.vy -= 14 * dt; G.y += G.vy * dt;
    if (g && G.vy < 0 && G.y <= g.y && y0 > g.y - 0.55) { if (g.tramp) { landTramp(g); return; } if (G.fly) { G.fly = null; G.v = Math.min(G.v, 4.6); } G.y = g.y; G.ground = true; G.squash = Math.min(1, -G.vy / 7); G.coyote = 0; SFX.land(); burst(G.x, G.y + 0.05, -G.d, 8, 0x6a4628, 1.7, 0.028); G.leanV += (R() - 0.5) * 2.4; if (G.vy < -4 && R() < 0.4 && G.airT > 0.6) say(pick(['nice1', 'nice2', 'nice3']), 1); G.vy = 0; G.flip = 0; G.landT = 0.38; setPlat(g); }
    else if (G.y < -1.1 + (G.plat ? G.plat.y : 0)) { G.fly = null; G.st = 'fall'; G.stT = 0; G.fallD = G.d; G.side = G.plat && G.plat.cps && Math.abs(G.x) > G.plat.w / 2 ? Math.sign(G.x) : Math.sign(G.lean) || 1; SFX.fall(); say(pick(['fall1', 'fall2']), 3); return; }
  }
  if (G.landT > 0) G.landT -= dt;
  const low = !G.ground || G.charge >= 0 || G.auto > 0 || G.landT > 0; G.crouch += ((low ? 1 : 0) - G.crouch) * ease(dt, low ? 18 : 9); G.air += ((G.ground ? 0 : 1) - G.air) * ease(dt, G.ground ? 7 : 11); G.squash *= 1 - ease(dt, 9);

  for (const c of LV.cheese) if (c.sec === G.sec && !c.gone && Math.abs(c.x - G.x) < 1.15 && Math.abs(c.d - G.d) < 0.95 && c.y - G.y < 3.3 && c.y - G.y > -0.6) { c.gone = true; c.g = 0; save.cheese++; G.got++; $('cnt').textContent = save.cheese; SFX.eat(); burst(c.x, c.y, -c.d, 5, 0xf5b61e, 1.5, 0.04); }
  if (G.sec === LV.goal.sec && G.d > LV.goal.d && G.ground) { hopT = 0; hop0 = { x: G.x, d: G.d }; G.phase = 'win'; G.stT = 0; SFX.jump(); save.level = (G.level + 1) % NL; if (save.level === 0) save.round++; store(); }
}
const curveK = () => bend(LV.secs[G.sec] || NOSEC, 0, G.d).k;
function setPlat(p) { if (G.plat !== p) { G.plat = p; if (p.say && !G.said[p.say]) { G.said[p.say] = 1; say(p.say, 2); } } if (!p.narrow && !p.move && !p.tramp) G.cp = p; }
let hopT = -1, hop0 = null;
const CONF = [0xe8b84a, 0x5b93c0, 0xc85a5a, 0x8dbb86, 0xf0e8de];
function updateParty(dt) {                                   // 朋友們：遠遠看到你就揮手，到了一起跳
  const P = LV.party; if (!P) return; const on = G.phase === 'win', near = G.sec === P.sec; P.vis = near;
  for (const f of P.pals) { f.m.root.visible = near; if (!near) continue; const h = Math.max(0, Math.sin(G.t * (on ? 6.5 : 3) + f.t)) * (on ? 0.55 : 0.12); f.m.root.position.y = f.y + h; f.m.pose({ crouch: 0, air: on ? h : 0, step: 0, moving: 0, lean: Math.sin(G.t * 2 + f.t) * 0.12, flail: 0, t: G.t + f.t, dance: on || Math.sin(G.t * 0.9 + f.t) > 0 }); }
  if (near) for (const g of P.bl) for (const b of g.userData.bl) { if (on && G.stT > 1.3) b.position.y += b.userData.v * dt; else b.rotation.z = Math.sin(G.t * 1.4 + b.position.x * 9) * 0.06; }
}
function updateWin(dt) {                                     // 過關：空翻跳上起司塔 → 轉身跟朋友一起跳舞 → 彈上天飛去下一關
  G.stT += dt; KI.consume(); const P = LV.party, T = 1.15, top = P.y + TOWER_H; G.lean *= 1 - ease(dt, 6); G.yaw *= 1 - ease(dt, 6); G.flail = 0;
  if (hopT >= 0 && hopT < 1) {
    hopT = Math.min(1, hopT + dt / T); G.x = lerp(hop0.x, 0, hopT); G.d = lerp(hop0.d, P.td, hopT); G.y = lerp(P.y, top, hopT) + Math.sin(hopT * Math.PI) * 2.1; G.flip = hopT; G.air = G.crouch = 1; G.ground = false; G.spin += dt * 5;
    if (hopT >= 1) { G.y = top; G.flip = 0; G.ground = true; G.v = 0; G.squash = 1; SFX.land(); SFX.win(); say('win', 5); caption('起司派對！', 3); for (const [x, q] of P.cannons) burst(x, P.y + 1.2, -q, 26, CONF, 5.2, 0.075, 2.6); }
  } else {
    G.squash *= 1 - ease(dt, 9); const s = G.stT; if (s < 6.2) { G.crouch *= 1 - ease(dt, 8); G.air *= 1 - ease(dt, 8); G.turn += (Math.PI + look.yaw - headAt(G.d) + Math.sin(s * 3) * 0.3 - G.turn) * ease(dt, 4); if (R() < dt * 9) burst((R() - 0.5) * 9, top + 3.2, -P.td + (R() - 0.5) * 5, 1, CONF, 0.6, 0.065, 2.4); if (s > 3.4 && !P.again) { P.again = true; for (const [x, q] of P.cannons) burst(x, P.y + 1.2, -q, 18, CONF, 5, 0.075, 2.4); SFX.eat(); } }
    else { if (!P.up) { P.up = true; SFX.pad(); G.vy = 9; } G.crouch = G.air = 1; G.vy += 6 * dt; G.y += G.vy * dt; G.turn += dt * 9; G.ground = false; }
    $('fade').style.opacity = clamp((s - 6.9) / 0.5, 0, 1); if (s > 7.5) { startLevel(save.level, true); G.fadeIn = 0.5; say('next', 3); }
  }
}

/* ===================== 擺姿勢與鏡頭 ===================== */
let camInit = true; const cp = new THREE.Vector3(), look = { yaw: 0, pitch: 0.262, h: 3.15, b: 4.75 };
function present(dt) {
  const L = G.lean, al = Math.abs(L), si = Math.sin(L), hw = WW / 2 - 0.05;
  const H = headAt(G.d); toWorld(G.x, G.y, G.d, hero.position); hero.rotation.y = H; flipG.rotation.x = -Math.PI * 2 * THREE.MathUtils.smoothstep(G.flip, 0, 1); yawG.rotation.y = -G.yaw;
  leanG.position.set(si * WR * (al > 1 ? 0.6 : 0.9), Math.cos(L) * WR + Math.abs(si) * hw * THREE.MathUtils.smoothstep(al, 0.1, 1.2), 0); leanG.rotation.z = -L; wheel.rotation.x = -G.spin;
  leanG.scale.set(1 + G.squash * 0.06, 1 - G.squash * 0.07, 1 + G.squash * 0.03);
  // 老鼠踩在輪子最高點；側翻時掛在輪子邊緣
  const top = WR - G.crouch * 0.05, k = THREE.MathUtils.smoothstep(al, 0.7, 1.5); mouse.root.position.set(leanG.position.x + si * (top + k * 0.10), leanG.position.y + Math.cos(L) * top - k * 0.16 - G.squash * 0.06, k * 0.12);
  mouse.root.rotation.set(0, G.turn, -L * lerp(0.30, 0.25, k));
  mouse.pose({ crouch: G.crouch, air: Math.max(G.air, clamp((G.v - 5.8) / 3, 0, 0.6)), step: G.step, moving: clamp(G.v / 3, 0, 1) * (G.st === 'roll' ? 1 : 0), lean: G.st === 'tip' ? G.side * 0.05 : clamp(L, -0.5, 0.5), flail: G.flail, t: G.t, dance: G.phase === 'win' && G.stT > 0.5 });
  // 蓄力表
  if (G.gaugeT > 0) G.gaugeT -= dt; const show = G.charge >= 0 || G.gaugeT > 0; gauge.visible = show; if (show) { if (G.charge >= 0) G.gk = G.charge; drawGauge(G.charge >= 0 ? 0.12 + G.charge * 0.88 : G.gk * G.gaugeT / 0.35); gauge.position.copy(toWorld(G.x + 1.05, G.y + 2.35, G.d, tmpV)); }
  for (let i = 0; i < BITS; i++) { const b = bits[i]; b.t += dt; if (b.t < b.life) { b.v.y -= (b.life > 1.2 ? 1.6 : 7) * dt; b.p.addScaledVector(b.v, dt); const s = b.s * Math.min(1, (b.life - b.t) * 5); mtx.makeScale(s, s, s); mtx.setPosition(b.p); } else mtx.makeScale(0, 0, 0); bitM.setMatrixAt(i, mtx); } bitM.instanceMatrix.needsUpdate = true;

  const P = G.plat || LV.plats[0], pit = P ? P.pitch : 0; let tyaw = -G.yaw * 0.32, tp = lerp(0.262, 0.47, pit), th = lerp(3.15, 4.35, pit), tb = lerp(4.9, 4.6, pit) + clamp(G.v / 5, 0, 1) * 0.35, off = 0;
  if (G.phase === 'title') { tyaw = Math.PI + 0.55; tp = 0.10; th = 2.45; tb = 4.4; off = 1.15; }
  if (G.phase === 'win') { tyaw = Math.sin(Math.max(0, G.stT - 1.2) * 0.8) * 0.42; tp = 0.2; th = 3.2; tb = 11.5; }
  tyaw += G.phase === 'play' ? headAt(G.d + 2.6) : H; const fv = baseFov + 9 * (G.fovK = (G.fovK || 0) + ((G.boost > 0 ? 1 : 0) - (G.fovK || 0)) * ease(dt, 3)); if (Math.abs(camera.fov - fv) > 0.02) { camera.fov = fv; camera.updateProjectionMatrix(); }
  const e = camInit ? 1 : ease(dt, 3.2); look.yaw += (tyaw - look.yaw) * e; look.pitch += (tp - look.pitch) * e; look.h += (th - look.h) * e; look.b += (tb - look.b) * e;
  const fx = -Math.sin(look.yaw), fz = -Math.cos(look.yaw), rx = -fz, rz = fx, ty = G.phase === 'win' && LV.party ? LV.party.y + TOWER_H * 0.75 + look.h : G.st === 'fall' ? cp.y : (G.ground ? G.y : Math.max(P ? P.y : 0, lerp(P ? P.y : 0, G.y, G.flip || G.fly ? 0.88 : 0.45))) + look.h;
  const hx = hero.position.x, hz = hero.position.z, ex = hx - fx * look.b - rx * off - cp.x, ez = hz - fz * look.b - rz * off - cp.z, kf = camInit ? 1 : ease(dt, 14), kr = camInit ? 1 : ease(dt, 7);
  const ef = (ex * fx + ez * fz) * kf, er = (ex * rx + ez * rz) * kr; cp.x += fx * ef + rx * er; cp.z += fz * ef + rz * er; cp.y += (ty - cp.y) * (camInit ? 1 : ease(dt, 6)); camInit = false;
  if (G.st === 'fall') look.pitch += (0.62 - look.pitch) * ease(dt, 2.5);
  camera.position.copy(cp); camera.rotation.set(-look.pitch, look.yaw, 0, 'YXZ');
  toWorld(G.x, G.y - 0.5, G.d + 4, sun.target.position); sun.position.copy(sun.target.position).addScaledVector(sunDir, 32); sky.update(camera, G.t);
  if (roll && AC.state === 'running') { const on = G.phase === 'play' && G.ground && !G.pauseUntil ? clamp(Math.abs(G.v) / 5, 0, 1) : 0; roll.g.gain.setTargetAtTime(on * 0.16, AC.currentTime, 0.05); roll.f.frequency.setTargetAtTime(150 + on * 170, AC.currentTime, 0.08); }
}

/* ===================== 操作 ===================== */
const touches = new Map();
addEventListener('pointerdown', e => { if (G.phase === 'title' || e.target.tagName === 'BUTTON') return; touches.set(e.pointerId, { x0: e.clientX, x: e.clientX, jump: e.clientX > innerWidth * 0.6 }); sync(); });
addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (t) { t.x = e.clientX; sync(); } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { touches.delete(e.pointerId); sync(); });
function sync() { G.touchStick = 0; G.touchJump = false; for (const t of touches.values()) if (t.jump) G.touchJump = true; else G.touchStick = clamp((t.x - t.x0) / (Math.min(innerWidth, innerHeight) * 0.16), -0.9, 0.9); $('jump').classList.toggle('on', G.touchJump); }
function begin(mode) { G.mode = mode; KI.opts.swingA = KI.opts.handsUpB = false;   // 站起來時手會亂揮，揮手與舉手不再當成跳
  $('title').style.display = 'none'; $('hud').style.display = 'flex'; $('cnt').textContent = save.cheese; $('jump').style.display = mode === 'touch' && matchMedia('(pointer:coarse)').matches ? 'flex' : 'none'; startLevel(save.level); say('start', 4); try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} }
function pickLevel(n) { save.level = n; store(); buildLevel(n); placeAt(LV.plats[0]); [...$('lv').children].forEach((b, i) => b.classList.toggle('on', i === n)); }
for (let i = 0; i < NL; i++) { const b = document.createElement('button'); b.textContent = i + 1; b.setAttribute('aria-label', '第 ' + (i + 1) + ' 關'); b.onclick = () => pickLevel(i); b.classList.toggle('on', i === save.level % NL); $('lv').append(b); }
$('btnTouch').onclick = () => { initAudio(); begin('touch'); };
$('btnBody').onclick = async () => { initAudio(); $('btnBody').disabled = true; const iv = setInterval(() => $('loading').textContent = IN.camMsg, 200); try { await KI.startCamera($('cam')); $('cam').style.display = 'block'; begin('body'); } catch (e) { $('loading').textContent = '鏡頭打不開，請允許使用鏡頭，或改用手指玩'; } clearInterval(iv); $('btnBody').disabled = false; };
if (!Q.has('demo')) { KI.startRemote(); setInterval(() => { if (IN.room) $('roomCode').textContent = IN.room; }, 500); }

/* ===================== 主迴圈與測試勾子 ===================== */
buildLevel(save.level % NL); placeAt(LV.plats[0]);
let last = 0, slow = 0, manual = Q.has('demo');
function frame(ts) { requestAnimationFrame(frame); if (manual) return; const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; KI.poll(ts); tick(dt); renderer.render(scene, camera);
  slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 2); if (slow > 90 && pr > 0.8) { pr *= 0.8; slow = 0; resize(); if (pr < 1.1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map.dispose(); sun.shadow.map = null; } } }   // 手機跑不動就自動降解析度
function tick(dt) { let r = dt; while (r > 1e-4) { const s = Math.min(1 / 60, r); update(s); r -= s; } present(dt); }
const ENV = 0.6; hero.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = ENV + 0.1; }); for (const k in M) if ('envMapIntensity' in M[k]) M[k].envMapIntensity = ENV;
requestAnimationFrame(frame);
function autoplay() {                                         // 自動玩家：對準下一塊平台、邊緣起跳、閃積木、跳矮欄
  const i = LV.plats.indexOf(G.plat), p = LV.plats[i], n = LV.plats[i + 1] && LV.plats[i + 1].sec === p.sec ? LV.plats[i + 1] : p; if (!p) return; let tx = clamp(G.x, n.x - n.w / 2 + 1.1, n.x + n.w / 2 - 1.1); if (n.narrow || n.move) tx = n.x; if (G.d < p.d0 + 1 || p.narrow) tx = clamp(tx, p.x - p.w / 2 + 0.9, p.x + p.w / 2 - 0.9);
  for (const o of LV.obs) if (o.sec === G.sec && o.kind === 'block' && !o.fly && o.d > G.d - 0.5 && o.d - G.d < 5.5 && Math.abs(o.x - tx) < 1.35) tx = o.x + (G.x >= o.x ? 1.5 : -1.5);
  G.touchStick = clamp((tx - G.x) * 0.7 + (p.cps && !window.__noob ? G.kS * 0.62 / Math.max(3, G.v) / 0.72 : 0), -0.85, 0.85); const hz = LV.obs.some(o => o.sec === G.sec && o.kind === 'hurdle' && !o.fly && o.d - G.d < 2.3 && o.d > G.d);
  if (G.fly || p.tramp) { const t = G.fly ? G.fly.to : p; G.touchStick = window.__noob ? 0 : clamp((t.x - G.x) * 0.9, -0.85, 0.85); G.touchJump = !!t.sup && !window.__nosup && (G.vy < -2 || !!G.tr); return; }
  G.touchJump = false; if (G.ground && G.st === 'roll' && G.auto <= 0 && ((n !== p && n.d0 - p.d1 > 0.5 && !n.tramp && p.d1 - G.d < 0.8) || hz)) G.auto = 0.6;
}
window.__start = n => { $('title').style.display = 'none'; $('hud').style.display = 'flex'; startLevel(n); };
window.__step = (ms, auto, fn) => { manual = true; for (let i = 0; i < ms / (1000 / 60); i++) { if (auto) autoplay(); if (fn) fn(G); update(1 / 60); present(1 / 60); } };
window.__state = () => ({ phase: G.phase, st: G.st, level: G.level, x: +G.x.toFixed(2), y: +G.y.toFixed(2), d: +G.d.toFixed(2), v: +G.v.toFixed(2), sec: G.sec, plat: LV.plats.indexOf(G.plat), falls: G.falls, got: G.got, total: LV.cheese.length });
let iconP = null;
window.__iconFrame = k => {                                    // 選單動態圖示：左轉→跳→右轉，透明背景一格
  manual = true; const w = 2 * Math.PI, j = clamp((k - 0.3) / 0.4, 0, 1), up = Math.sin(j * Math.PI), jumping = up > 0.01; scene.children.forEach(o => { if (!o.isLight && o !== hero && o !== sun.target && o !== iconP) o.visible = false; });
  if (!iconP) { reseed(5); iconP = makePlatform({ w: 5, l: 2.5, bar: 'yellow' }); iconP.rotation.y = Math.PI; scene.add(iconP); }
  G.phase = 'title'; G.sec = 0; G.d = 0; G.x = -Math.cos(k * w) * 0.95; G.y = up * 0.95; G.yaw = Math.sin(k * w) * 0.75; G.lean = -Math.sin(k * w) * 0.26; G.spin = k * w; G.v = 4; G.step = k * w * 3; G.crouch = 0; G.air = up * 0.7; G.flip = 0; G.st = 'roll'; G.turn = 0; G.t = 5 + Math.sin(k * w) * 0.15; G.squash = Math.max(0, 1 - Math.abs(k - 0.74) * 14) + Math.max(0, 1 - Math.abs(k - 0.27) * 16) * 0.7; present(0.001);
  mouse.pose({ crouch: 0, air: G.air, step: G.step, moving: jumping ? 0.2 : 1, lean: G.lean, flail: 0, t: G.t, dance: up > 0.25 });
  camera.position.set(-1.5, 3.1, -7.2); camera.lookAt(0, 1.6, 0); camera.fov = 45; renderer.toneMappingExposure = 1.35; camera.updateProjectionMatrix(); sun.position.set(-9, 13, -12); sun.target.position.set(0, 1, 0); renderer.setClearColor(0, 0); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png');
};
window.__G = G; window.__LV = LV; window.__tip = tip; window.__render = () => renderer.render(scene, camera);
// ?demo=關卡&t=毫秒&pose=tipR|tipL|jump|hold|title|win&d=位置 → 直接渲染那一格（截圖用）
if (manual) Promise.all(texReady).then(() => {
  const n = +Q.get('demo'), pose = Q.get('pose'); if (pose !== 'title') { __start(n); capT = 0.01; }
  if (Q.has('d')) { G.sec = +(Q.get('sec') || 0); G.d = +Q.get('d'); G.x = +(Q.get('x') || 0); G.plat = groundAt(G.x, G.d) || G.plat; G.y = G.plat.y; camInit = true; G.v = 4.3; }
  __step(+(Q.get('t') || 100), Q.has('auto'));
  if (pose === 'tipR' || pose === 'tipL') { G.inv = 0; tip(pose === 'tipR' ? 1 : -1); __step(+(Q.get('pt') || 1000)); }
  if (pose === 'jump') { G.inv = 0; G.auto = 0.6; __step(+(Q.get('pt') || 400)); }
  if (pose === 'hold') __step(450, false, () => { G.touchJump = true; });
  if (pose === 'goal' || pose === 'win') { const g = LV.goal; G.sec = g.sec; G.plat = LV.plats[LV.plats.length - 1]; G.x = 0; G.y = g.y; G.d = pose === 'win' ? g.d + 0.1 : G.plat.d0 + 1; camInit = true; __step(+(Q.get('pt') || 3000)); }
  __render(); document.title = 'ready ' + JSON.stringify(__state());
});
