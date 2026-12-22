// 滾滾起司鼠：關卡、物理、鏡頭、聲音。測試勾子在最下面（__start／__step／__state）
import * as THREE from 'three';
import { T, M, COL, texReady, reseed, rnd, makeSky, makePlatform, makeFence, makeLamp, makeBlock, makeSign, makeGate, makeHurdle, makeWedge, makeWheel, wedgeGeo, at, WR, WW } from './world.js?v=1';
import { makeMouse } from './mouse.js?v=1';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const KI = window.KidInput, IN = KI.state;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (dt, r) => 1 - Math.exp(-dt * r), R = Math.random;

/* ===================== 畫面 ===================== */
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, preserveDrawingBuffer: Q.has('demo') });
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
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.9 ? 62 : 50; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ===================== 主角 ===================== */
const mouse = makeMouse(), wheel = makeWheel();
const hero = new THREE.Group(), yawG = new THREE.Group(), leanG = new THREE.Group(); hero.add(yawG); yawG.add(leanG); leanG.add(wheel); yawG.add(mouse.root); scene.add(hero); mouse.root.scale.setScalar(1.05);
// 蓄力表：起司圓餅，蹲越久越大塊
const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d'), gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
const gauge = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, depthTest: false, toneMapped: false, fog: false })); gauge.scale.setScalar(0.62); gauge.visible = false; scene.add(gauge);
function drawGauge(k) {
  gx.clearRect(0, 0, 128, 128); gx.fillStyle = 'rgba(70,60,60,.42)'; gx.beginPath(); gx.arc(64, 64, 56, 0, 7); gx.fill(); if (k <= 0.02) { gt.needsUpdate = true; return; }
  const a = -Math.PI / 2; gx.save(); gx.beginPath(); gx.moveTo(64, 64); gx.arc(64, 64, 53, a, a + k * 6.283); gx.closePath(); gx.fillStyle = '#f8cf4a'; gx.fill(); gx.lineWidth = 6; gx.strokeStyle = '#d8940f'; gx.lineJoin = 'round'; gx.stroke(); gx.clip();
  gx.fillStyle = '#dd9f1c'; for (const [x, y, r] of [[86, 44, 8], [74, 84, 9], [98, 72, 6], [42, 80, 8], [38, 48, 7], [58, 28, 5]]) { gx.beginPath(); gx.arc(x, y, r, 0, 7); gx.fill(); } gx.restore(); gt.needsUpdate = true;
}
// 碎屑
const BITS = 48, bitM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), BITS), bits = Array.from({ length: BITS }, () => ({ t: 9, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })), mtx = new THREE.Matrix4(), col = new THREE.Color();
bitM.frustumCulled = false; scene.add(bitM); let bitI = 0;
function burst(x, y, z, n, c, sp = 1.6, s = 0.035, life = 0.7) { for (let i = 0; i < n; i++) { const b = bits[bitI]; b.t = 0; b.life = life * (0.7 + R() * 0.6); b.p.set(x + (R() - 0.5) * 0.5, y, z + (R() - 0.5) * 0.5); const a = R() * 6.28; b.v.set(Math.cos(a) * sp * R(), sp * (0.5 + R()), Math.sin(a) * sp * R()); b.s = s * (0.6 + R() * 0.8); bitM.setColorAt(bitI, col.set(Array.isArray(c) ? c[R() * c.length | 0] : c)); bitI = (bitI + 1) % BITS; } bitM.instanceColor.needsUpdate = true; }

/* ===================== 聲音（running 才排音、切背景靜音、發聲上限） ===================== */
let AC = null, MASTER = null, roll = null; const VO = {}, recent = []; let voSrc = null, voUntil = 0, voPrio = 0;
const LINES = { start: "Hop on the cheese! Let's roll!", jump: 'Squat down low... and jump up!', nice1: 'Nice jump!', nice2: 'Wheee!', nice3: 'Super hop!', tip1: 'Whoa, whoa, whoa... Splat!', tip2: 'Oopsie! Up we go!', fall1: 'Aaaah! Into the clouds!', fall2: 'Bye bye, cheese! Try again!', narrow: 'Careful... skinny bridge!', blocks: 'Watch out for the blocks!', win: 'You did it! Cheese party!', next: 'Next course! Ready? Roll!', close: 'Too close! Take a big step back!' };
function initAudio() {
  if (AC) { AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  MASTER = AC.createGain(); MASTER.gain.value = 0.6; MASTER.connect(AC.destination); AC.resume();
  const b = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.96 + (R() * 2 - 1) * 0.04; d[i] = l * 6; }
  const s = AC.createBufferSource(); s.buffer = b; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 240; const g = AC.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(MASTER); s.start(); roll = { g, f, s };
  for (const id in LINES) fetch(`snd/${id}.mp3?v=2`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => AC.decodeAudioData(a)).then(a => VO[id] = a).catch(() => {});
}
document.addEventListener('visibilitychange', () => { const h = document.visibilityState === 'hidden'; if (MASTER) MASTER.gain.value = h ? 0 : 0.6; if (h) { stopVo(); try { speechSynthesis.cancel(); } catch (e) {} } else if (AC) AC.resume(); });
addEventListener('pointerdown', () => { if (AC) AC.resume(); });
function tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) {
  if (!AC || AC.state !== 'running') return; const n = AC.currentTime; while (recent.length && n - recent[0] > 1) recent.shift(); if (recent.length > 12) return; recent.push(n);
  const t = n + delay, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = { jump: () => tone(260, 720, 0.22, 'triangle', 0.25), land: () => { tone(130, 55, 0.16, 'triangle', 0.4); tone(420, 160, 0.05, 'square', 0.05); }, eat: () => { tone(660, 990, 0.08, 'triangle', 0.2); tone(990, 1320, 0.1, 'triangle', 0.15, 0.07); },
  tip: () => { for (let i = 0; i < 4; i++) tone(300 + i * 70, 240, 0.1, 'sine', 0.16, i * 0.09); tone(110, 45, 0.25, 'triangle', 0.45, 0.42); }, up: () => tone(220, 560, 0.3, 'sine', 0.2), fall: () => tone(900, 130, 1.1, 'sine', 0.18), bonk: () => { tone(190, 80, 0.14, 'square', 0.14); tone(700, 500, 0.06, 'triangle', 0.15); }, win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.22, i * 0.12)), alarm: () => { tone(880, 880, 0.2, 'square', 0.12); tone(660, 660, 0.2, 'square', 0.12, 0.25); } };
function stopVo() { if (voSrc) { try { voSrc.stop(); } catch (e) {} voSrc = null; } }
function say(id, prio = 1) {
  const n = performance.now(); if (n < voUntil && prio <= voPrio) return; voPrio = prio; stopVo();
  if (AC && AC.state === 'running' && VO[id]) { voSrc = AC.createBufferSource(); voSrc.buffer = VO[id]; voSrc.connect(MASTER); voSrc.start(); voUntil = n + VO[id].duration * 1000 + 150; }
  else if (AC && 'speechSynthesis' in window) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(LINES[id]); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 1.2 + R() * 0.3; speechSynthesis.speak(u); } catch (e) {} voUntil = n + LINES[id].length * 75 + 300; }
}
const pick = a => a[R() * a.length | 0];
let capT = 0; function caption(s, sec = 1.6) { $('cap').textContent = s; $('cap').style.opacity = 1; capT = sec; }

/* ===================== 關卡 ===================== */
// 每塊平台：x 中心、d0~d1 前後範圍、w 寬、y 高度；span＝身體左右走動對應的寬度；cx＝身體站中間時的位置
const LV = { plats: [], obs: [], cheese: [], root: null, len: 0, goal: null, n: 0 };
function buildLevel(n) {
  if (LV.root) { scene.remove(LV.root); LV.root.traverse(o => { if (o.geometry && o.isMesh && o.userData.own) o.geometry.dispose(); }); }
  const root = LV.root = new THREE.Group(); scene.add(root); LV.plats = []; LV.obs = []; LV.cheese = []; LV.n = n; reseed(11 + n * 97);
  let d = -4;
  const put = (o, x, y, dd) => { root.add(at(o, x, y, -dd)); return o; };
  const plat = (gap, w, l, o = {}) => {
    d += gap; const p = Object.assign({ x: 0, y: 0, w, l, bar: 'yellow', span: 8, cx: null, pitch: 0 }, o, { d0: d, d1: d + l }); d += l; if (p.cx == null) p.cx = 0;
    p.o = makePlatform({ w, l, bar: p.bar, narrow: p.narrow }); p.o.traverse(m => m.userData.own = true); p.x0 = p.x; put(p.o, p.x, p.y, (p.d0 + p.d1) / 2); LV.plats.push(p); return p;
  };
  const wedge = (x, y, dd) => { const o = makeWedge(1.15); put(o, x, y + 0.95, dd); LV.cheese.push({ o, x, y: y + 0.95, d: dd, t: rnd() * 6 }); };
  const arc = (x0, x1, y0, y1, a, b) => { for (let i = 0; i < 3; i++) { const k = i / 2; wedge(lerp(x0, x1, k), lerp(y0, y1, k) + 0.5 + Math.sin(k * Math.PI) * 0.5, lerp(a, b, k)); } };
  const block = (x, y, dd, solid = true, rot = 0) => { const o = makeBlock(); o.rotation.y = rot; put(o, x, y + 0.575, dd); if (solid) LV.obs.push({ kind: 'block', o, x, y, d: dd, hw: 0.6, hd: 0.6, h: 1.15 }); return o; };
  const hurdle = (p, dd, w) => { put(makeHurdle(w), p.x, p.y, dd); LV.obs.push({ kind: 'hurdle', o: root.children[root.children.length - 1], x: p.x, y: p.y, d: dd, hw: w / 2, hd: 0.12, h: 0.72 }); };
  const lampAt = (x, y, dd) => put(makeLamp(), x, y, dd);
  const fence = (x0, d0, x1, d1, y, solid = true) => { const f = makeFence(x0, -d0, x1, -d1); root.add(f); f.position.y = y; if (solid && d0 === d1) LV.obs.push({ kind: 'fence', x: (x0 + x1) / 2, y, d: d0, hw: Math.abs(x1 - x0) / 2, hd: 0.1, h: 1 }); };
  const goal = p => { const g = new THREE.Group(), w = new THREE.Mesh(wedgeGeo(2.6, 1.3), M.cheeseY); w.castShadow = w.receiveShadow = true; w.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 0.5); w.position.y = 0.72; g.add(w);
    for (const [x, z, r] of [[-0.7, 0.5, 0.2], [0.5, 0.9, 0.26], [0, -0.4, 0.17], [-0.2, 1.3, 0.14]]) { const h = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10).scale(1, 0.35, 1), M.hole); h.position.set(x, 1.45, z); g.add(h); }
    const dd = p.d1 - 3; put(g, p.x, p.y, dd); const gate = makeGate(p.w - 3, 3.4); put(gate, p.x, p.y, p.d1 - 6.5); LV.goal = { d: dd - 2.7, x: p.x, y: p.y }; lampAt(p.x - p.w / 2 + 0.5, p.y, p.d1 - 0.5); lampAt(p.x + p.w / 2 - 0.5, p.y, p.d1 - 0.5); };
  const signUnder = (x, y, dd) => put(makeSign(2), x, y - 1.35, dd);
  // 側面高台：影片右側那種掛告示板、排積木的木台
  const deck = (x, y, dd, w, l, bar) => { const o = makePlatform({ w, l, bar }); o.traverse(m => m.userData.own = true); put(o, x, y, dd); return o; };

  if (n === 0) {                                             // 影片第一段：黃→藍→紅→大廣場→右轉
    sun.userData = { dir: [-0.80, 0.62, -0.52] };
    plat(0, 10, 14, { bar: 'yellow' });
    let p = plat(3, 9.4, 8.5, { bar: 'yellow' }); arc(0, 0, 0, 0, p.d0 - 2.6, p.d0 - 0.2);
    p = plat(3, 8.6, 8.5, { bar: 'blue' }); wedge(-2, 0, p.d0 + 3); wedge(2, 0, p.d0 + 5.5);
    p = plat(3, 8.6, 8.5, { bar: 'red' }); arc(0, 0, 0, 0, p.d0 - 2.6, p.d0 - 0.2); wedge(2, 0, p.d0 + 5);
    p = plat(3, 19, 21, { bar: 'blue', cx: 1.5, span: 9 }); const a = p.d0, b = p.d1;
    fence(-9.3, b - 0.2, 1.7, b - 0.2, 0); fence(-9.3, a + 0.3, -9.3, b - 0.2, 0, false); lampAt(-9.2, 0, b - 0.3); lampAt(2.1, 0, b - 0.3); lampAt(9.1, 0, b - 0.3);
    for (let i = 0; i < 4; i++) wedge(-1 + i * 1.8, 0, a + 5 + i * 3.6);
    p = plat(2.6, 8.4, 12, { bar: 'blue', x: 6, cx: 6, y: 0.35, span: 7 }); arc(6, 6, 0, 0.35, p.d0 - 2.3, p.d0 - 0.1); block(3.4, 0.35, p.d0 + 6.5); block(8.7, 0.35, p.d0 + 8.6); wedge(6, 0.35, p.d0 + 7);
    const w = deck(17, 1.3, p.d0 - 2, 12, 9, 'blue'); signUnder(12.3, 1.3, p.d0 - 6.6); for (let i = 0; i < 4; i++) block(12.4 + i * 1.35, 1.3, p.d0 - 5.6, false); deck(25, 3.1, p.d0 + 9, 14, 8, 'red'); for (let i = 0; i < 4; i++) block(19.5 + i * 1.3, 3.1, p.d0 + 5.8, false); signUnder(19.6, 3.1, p.d0 + 4.9);
    p = plat(3, 12, 17, { bar: 'red', x: 6, cx: 6, y: 0.35 }); arc(6, 6, 0.35, 0.35, p.d0 - 2.6, p.d0 - 0.2); goal(p);
  } else if (n === 1) {                                      // 影片第二段：窄橋→燈柱平台→左右交錯
    sun.userData = { dir: [0.92, 0.60, 0.34] };
    plat(0, 13, 14, { bar: 'yellow', pitch: 0.6 });
    let p = plat(0, 2.5, 10, { narrow: true, span: 2.6, pitch: 1, say: 'narrow' }); for (let i = 0; i < 3; i++) wedge(0, 0, p.d0 + 2.5 + i * 2.6);
    p = plat(2.3, 2.5, 9, { narrow: true, span: 2.6, pitch: 1 }); wedge(0, 0.5, p.d0 - 1.1); wedge(0, 0, p.d0 + 5);
    p = plat(0, 10, 9, { bar: 'yellow', pitch: 0.7 }); lampAt(-4.6, 0, p.d0 + 0.5); lampAt(4.6, 0, p.d0 + 0.5); wedge(2, 0, p.d0 + 6);
    const yd = p.d0 + 8;
    p = plat(2.7, 7, 8, { bar: 'yellow', x: 3, pitch: 0.55 }); arc(2, 2.2, 0, 0, p.d0 - 2.3, p.d0 - 0.1); wedge(1.5, 0, p.d0 + 5.5);
    p = plat(2.7, 7, 8, { bar: 'yellow', x: -3, pitch: 0.5 }); arc(-0.2, -1, 0, 0, p.d0 - 2.3, p.d0 - 0.1); wedge(-1.5, 0, p.d0 + 5.5);
    p = plat(2.7, 7, 8, { bar: 'yellow', x: 3, pitch: 0.45 }); arc(0.2, 1, 0, 0, p.d0 - 2.3, p.d0 - 0.1);
    p = plat(2.6, 7, 6, { bar: 'yellow', x: 0, y: 0.4, pitch: 0.4 }); p = plat(2.4, 7, 6, { bar: 'yellow', x: 0, y: 0.8, pitch: 0.4 }); wedge(0, 0.8, p.d0 + 3);
    p = plat(2.8, 12, 17, { bar: 'yellow', x: 0, y: 0.8 }); goal(p);
    const s = deck(17, -1.2, yd + 6, 13, 26, 'yellow'); s.rotation.y = 0.06; for (let i = 0; i < 3; i++) { put(makeGate(2.6, 2.4), 15, -1.2, yd + 2 + i * 5); } block(12.6, -1.2, yd - 3, false); block(14, -1.2, yd - 3, false); block(13.3, -0.05, yd - 3, false); const fx = makeFence(11, -(yd - 6), 11, -(yd + 18)); fx.position.y = -1.2; root.add(fx);
  } else {                                                    // 綜合關：積木、矮欄、會漂的平台、高低差
    sun.userData = { dir: [-0.85, 0.62, 0.20] };
    plat(0, 10, 13, { bar: 'red' });
    let p = plat(2.8, 10, 15, { bar: 'blue', say: 'blocks' }); block(-1.6, 0, p.d0 + 5, true, 0.2); block(2.4, 0, p.d0 + 8.5, true, -0.15); block(-2.6, 0, p.d0 + 12); wedge(1.4, 0, p.d0 + 5); wedge(-0.8, 0, p.d0 + 8.5); wedge(1, 0, p.d0 + 12);
    p = plat(2.8, 8, 15, { bar: 'red' }); hurdle(p, p.d0 + 7, 6.6); arc(0, 0, 0, 0, p.d0 + 5.8, p.d0 + 8.2);
    p = plat(2.6, 6, 8, { bar: 'yellow', move: 1.9 }); wedge(0, 0, p.d0 + 4);
    p = plat(2.6, 9, 8, { bar: 'blue' }); lampAt(-4.1, 0, p.d0 + 0.5); lampAt(4.1, 0, p.d0 + 0.5);
    p = plat(0, 2.5, 9, { narrow: true, span: 2.6, pitch: 1, say: 'narrow' }); for (let i = 0; i < 3; i++) wedge(0, 0, p.d0 + 2 + i * 2.4);
    p = plat(2.4, 7, 7, { bar: 'yellow', x: -2.6, y: 0.4, pitch: 0.4 }); p = plat(2.6, 7, 7, { bar: 'red', x: 2.6, y: 0.8, pitch: 0.4 }); wedge(2, 0.8, p.d0 + 4);
    p = plat(2.7, 7, 8, { bar: 'blue', x: -1, y: 0.4, pitch: 0.3 }); block(-3, 0.4, p.d0 + 5);
    p = plat(2.8, 12, 18, { bar: 'red', y: 0.4 }); hurdle(p, p.d0 + 5.5, 8); goal(p);
    deck(-17, 1, 34, 11, 12, 'blue'); for (let i = 0; i < 4; i++) block(-13 - i * 1.4, 1, 29.5, false); signUnder(-12.4, 1, 27.9); deck(18, 0.6, 62, 12, 14, 'red'); put(makeGate(3, 2.6), 15, 0.6, 58); put(makeGate(3, 2.6), 15, 0.6, 64);
  }
  sunDir.set(...sun.userData.dir).normalize();
}

/* ===================== 狀態 ===================== */
const SAVE = 'g12-cheese-v1'; let save = { level: 0, cheese: 0, round: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (e) {}
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} };
const G = { phase: 'title', mode: 'touch', t: 0, x: 0, y: 0, d: 0, v: 0, vy: 0, yaw: 0, lean: 0, leanV: 0, spin: 0, ground: true, crouch: 0, squash: 0, charge: -1, auto: 0, coyote: 0, air: 0, airT: 0, st: 'roll', stT: 0, side: 1, hard: 0, flail: 0, cp: null, plat: null, level: 0, step: 0, waitT: 0, pauseUntil: 0, close: 0, lost: 0, touchStick: 0, touchJump: false, inv: 0, got: 0, gaugeT: 0, turn: 0, said: {}, bodyTx: null, falls: 0 };
const NARROW_IN = 0.24;
function groundAt(x, d) { let best = null; for (const p of LV.plats) { const m = p.narrow ? NARROW_IN : 0.12; if (Math.abs(x - p.x) < p.w / 2 + m && d > p.d0 - 0.25 && d < p.d1 + 0.25 && (!best || p.y > best.y)) best = p; } return best; }
function placeAt(p) { Object.assign(G, { x: p.x, y: p.y, d: Math.min(p.d0 + 2.2, (p.d0 + p.d1) / 2), v: 0, vy: 0, yaw: 0, lean: 0, leanV: 0, ground: true, crouch: 0, charge: -1, air: 0, airT: 0, st: 'roll', stT: 0, flail: 0, plat: p, hard: 0, inv: 1.2, waitT: 0, turn: 0, bodyTx: null }); if (p === LV.plats[0]) G.d = 0; camInit = true; }
function startLevel(n) { G.level = n; buildLevel(n % 3); G.cp = LV.plats[0]; G.said = {}; G.falls = 0; placeAt(G.cp); G.phase = 'play'; G.stT = 0; caption('第 ' + (n + 1) + ' 關'); }
const baseV = () => 4.3 + Math.min(1.4, (G.level % 3) * 0.35 + save.round * 0.3);
const bodyMode = () => G.mode === 'body' && IN.bodyX != null && !IN.stick;

function tip(side, bonk) { if (G.st !== 'roll' || G.inv > 0) return; G.st = 'tip'; G.stT = 0; G.side = side || (R() < 0.5 ? -1 : 1); G.charge = -1; G.auto = 0; SFX.tip(); say(bonk ? 'tip2' : 'tip1', 2); }
function jump(k) { G.vy = 6.1 + 1.7 * k; G.v = Math.max(G.v, 4.7 + k * 0.5); G.ground = false; G.airT = 0; G.charge = -1; G.auto = 0; G.coyote = 9; G.gaugeT = 0.35; SFX.jump(); burst(G.x, G.y + 0.06, -G.d, 5, 0x5a3a22, 1.3, 0.025); }

function update(dt) {
  G.t += dt; const now = G.t; if (capT > 0 && (capT -= dt) <= 0) $('cap').style.opacity = 0;
  for (const p of LV.plats) if (p.move) { const nx = p.x0 + Math.sin(now * 0.75) * p.move; if (G.plat === p && G.ground && G.st !== 'fall') G.x += nx - p.x; p.x = nx; p.o.position.x = nx; }
  for (const c of LV.cheese) if (!c.gone) { c.o.rotation.y = now * 1.6 + c.t; c.o.position.y = c.y + Math.sin(now * 2 + c.t) * 0.07; } else if (c.o.visible) { c.g += dt * 5; c.o.scale.setScalar(Math.max(0.01, 1.15 * (1 - c.g))); c.o.position.lerp(hero.position, 0.2); if (c.g >= 1) c.o.visible = false; }
  for (const o of LV.obs) if (o.fly) { o.fly += dt; const m = o.o; m.position.x += o.vx * dt; m.position.y += (o.vy -= 14 * dt) * dt; m.position.z -= o.vd * dt; m.rotation.x -= dt * 5; m.rotation.z += dt * 3 * o.vx; if (o.fly > 3) { m.visible = false; } }
  if (G.phase === 'title') { G.crouch = 0; KI.consume(); return; }

  // 護眼：太靠近就暫停 5 秒
  if (G.pauseUntil) { if (now >= G.pauseUntil) { G.pauseUntil = 0; G.close = 0; } else { caption('退後一點！' + Math.ceil(G.pauseUntil - now), 0.3); KI.consume(); return; } }
  if (IN.poseSeen && IN.shoulderW > 0.28) { G.close += dt; if (G.close > 0.4) { G.pauseUntil = now + 5; SFX.alarm(); say('close', 9); KI.consume(); return; } } else G.close = 0;
  if (G.phase === 'win') return updateWin(dt);

  /* --- 輸入 --- */
  const p = G.plat || LV.plats[0]; let steer = 0;
  if (bodyMode()) {                                          // 人站哪裡，起司輪就滾去哪裡
    let nx = p, k = clamp((G.d - (p.d1 - 5)) / 5, 0, 1); const i = LV.plats.indexOf(p); if (LV.plats[i + 1]) nx = LV.plats[i + 1];
    const cx = lerp(p.cx, nx.cx, p.w > 15 ? clamp((G.d - p.d0) / (p.l * 0.6), 0, 1) : k), span = p.narrow ? p.span : lerp(p.span, nx.narrow ? 4 : nx.span, k);
    G.bodyTx = cx + (IN.bodyX - 0.5) * span; steer = clamp((G.bodyTx - G.x) * 0.85, -0.85, 0.85);
  } else steer = IN.stick || G.touchStick;
  const sq = G.mode === 'body' && IN.squat, btn = IN.held.A || IN.held.B || G.touchJump || sq, pressed = IN.pressed.A || IN.pressed.B; KI.consume();
  G.lost = G.mode === 'body' && !IN.poseSeen && !IN.stick && !btn && !G.manual ? G.lost + dt : 0; if (G.lost > 1.5) { caption('站到鏡頭前面', 0.3); steer = 0; }
  if (G.inv > 0) G.inv -= dt; G.stT += dt;

  if (G.st === 'fall') {                                     // 掉進雲海 → 黑幕 → 回到這塊平台
    G.vy -= 14 * dt; G.y += G.vy * dt; G.d += G.v * dt; G.x += Math.sin(G.yaw) * G.v * dt; G.v *= 1 - dt * 0.6; G.lean += (G.side * 1.1 - G.lean) * dt * 1.6; G.flail = 1; G.spin += G.v * dt / WR;
    $('fade').style.opacity = clamp((G.stT - 1.25) / 0.35, 0, 1);
    if (G.stT > 1.8) { G.falls++; placeAt(G.cp); G.fadeIn = 0.5; } return;
  }
  if (G.fadeIn > 0) { G.fadeIn -= dt; $('fade').style.opacity = clamp(G.fadeIn / 0.5, 0, 1); }

  if (G.st === 'tip') {                                      // 側翻：躺平 → 掛在旁邊掙扎 → 爬起來
    const s = G.stT; G.v *= 1 - Math.min(1, dt * 3.5); const T0 = 0.5, T1 = 1.75, T2 = 2.35, H = Math.PI / 2;
    if (s < T0) G.lean = lerp(G.lean, G.side * H, Math.pow(s / T0, 2)); else if (s < T1) G.lean = G.side * (H + Math.sin((s - T0) * 16) * 0.05 * Math.exp(-(s - T0) * 5)); else G.lean = G.side * H * (1 - THREE.MathUtils.smoothstep(s, T1, T2));
    if (s >= T0 && !G.splat) { G.splat = true; burst(G.x, G.y + 0.1, -G.d, 10, [0x7a5232, 0xe8a51e], 2, 0.03); }
    if (s >= T1 && !G.upS) { G.upS = true; SFX.up(); }
    G.flail = s < T1 ? 1 : Math.max(0, 1 - (s - T1) * 3); const nd = G.d + G.v * dt, g = groundAt(G.x, nd + 0.4 * Math.sign(G.v)); if (g) G.d = nd; else G.v = 0; G.spin += G.v * dt / WR; G.yaw *= 1 - dt * 2; G.crouch += (0 - G.crouch) * ease(dt, 10);
    const q = G.plat; if (q && !q.narrow) G.x = clamp(G.x, q.x - q.w / 2 + 0.9, q.x + q.w / 2 - 0.9); else if (q) G.x += (clamp(G.x, q.x - 0.45, q.x + 0.45) - G.x) * dt * 4;
    if (s > T2) { G.st = 'roll'; G.lean = 0; G.flail = 0; G.inv = 1; G.splat = G.upS = false; G.v = 0; } return;
  }

  /* --- 滾動 --- */
  const want = G.lost > 1.5 ? 0 : baseV() * (IN.stickY > 0.3 ? 1.25 : IN.stickY < -0.3 && !bodyMode() ? 0 : 1); let tv = want;
  const ahead = groundAt(G.x, G.d + 1.0) , near = G.ground && !groundAt(G.x, G.d + 2.2), assist = G.level === 0 || G.falls >= 2;   // 第一關（或連掉兩次後）會自己停在邊邊等
  // 蹲著＝煞車慢慢滾，到邊緣會停下來等他站起來；身體操控的邊緣減速區也比較長
  if (sq && G.ground) tv *= 0.5;
  if (G.ground && (near || (G.mode === 'body' && !groundAt(G.x, G.d + 3.6)))) tv *= G.mode === 'body' ? 0.6 : 0.7; if (G.ground && !ahead && (sq || (assist && G.charge < 0))) { tv = 0; G.v = Math.min(G.v, 1.2); if (!groundAt(G.x, G.d + 0.35)) G.v = 0; }
  G.waitT = G.ground && tv === 0 && G.lost <= 1.5 && G.inv <= 0 && G.charge < 0 ? G.waitT + dt : 0; if (G.waitT > 1.2) { G.waitT = -4; say('jump', 1); caption(G.mode === 'body' && !IN.btnDevice ? '蹲下去…站起來跳！' : '跳！', 1.8); }
  if (G.ground) G.v += clamp(tv - G.v, -7 * dt, 3.4 * dt);
  const yt = steer * (G.ground ? 0.72 : 0.5) * (G.v < 2 ? 1.2 : 1); G.yaw += (yt - G.yaw) * ease(dt, 4.5);
  const lt = steer * 0.36 + Math.sin(now * 2.3) * 0.035 * (1 + (G.v < 0.8 ? 1.4 : 0)); G.leanV += ((lt - G.lean) * 55 - G.leanV * 8) * dt; G.lean += G.leanV * dt;
  const px = G.x; G.x += Math.sin(G.yaw) * Math.max(G.v, 1.2 * Math.abs(steer)) * dt; let nd = G.d + Math.cos(G.yaw) * G.v * dt; G.spin += G.v * dt / WR; G.step += G.v * dt * 2.6;
  // 搖桿打到底太久＝失去平衡（影片裡那一摔）；身體操控不會這樣，只有撞到東西才翻
  G.hard = Math.abs(IN.stick || G.touchStick) > 0.92 && G.ground && G.v > 3 ? G.hard + dt : 0; if (G.hard > 1.5) { G.hard = 0; tip(Math.sign(steer)); return; }

  for (const o of LV.obs) {
    if (o.fly || G.y - o.y > o.h * 0.8 || G.y < o.y - 0.5) continue;
    if (Math.abs(G.x - o.x) < o.hw + 0.3 && Math.abs(nd - o.d) < o.hd + 0.62) {
      if (o.kind === 'fence') { if (nd < o.d) { nd = Math.min(nd, o.d - 0.72); G.v = Math.min(G.v, 2.2); } }
      else { SFX.bonk(); o.fly = 0.001; o.vx = (o.x - G.x) * 2 + (R() - 0.5); o.vy = 4.5; o.vd = 5; if (o.kind === 'hurdle') o.vx *= 0.2; burst(o.x, o.y + 0.6, -o.d, 6, [0xc0202a, 0xf0e8de], 2); G.v = -1.6; nd = G.d; G.inv = 0; if (!G.ground) { G.vy = 0; } tip(o.x > G.x ? -1 : 1, true); }
    }
  }
  G.d = nd;

  /* --- 跳 --- */
  if (btn && G.charge < 0 && G.ground && !G.auto) { if (!G.btnWas || sq) { G.charge = 0; G.bySquat = sq; } } else if (pressed && !btn && !G.auto) G.auto = 0.6;
  G.btnWas = btn;
  if (G.charge >= 0 && G.ground) { G.charge = Math.min(1, G.charge + dt / 0.65); 
    if (G.bySquat) {                                         // 蹲＝蓄力，站起來＝跳；蹲太短（落地屈膝）或人不見了就取消
      if (G.charge >= 1 && sq) caption('站起來，跳！', 0.3);
      if (!btn) { if (IN.poseSeen && G.charge > 0.22) jump(G.charge); else G.charge = -1; G.bySquat = false; }
    } else if (!btn && G.charge > 0.12) jump(G.charge); }
  if (G.auto > 0) { G.auto -= dt; if (G.ground && G.auto < 0.5) jump(0.45); }

  const g = groundAt(G.x, G.d);
  if (G.ground) {
    if (g && Math.abs(g.y - G.y) < 0.12) { G.y = g.y; G.coyote = 0; setPlat(g); }
    else if (G.charge >= 0) jump(Math.max(0.3, G.charge)); else if ((G.coyote += dt) > 0.13) { G.ground = false; G.vy = -0.5; G.side = Math.sign(G.yaw) || 1; }
  } else {
    G.airT += dt; const y0 = G.y; G.vy -= 14 * dt; G.y += G.vy * dt;
    if (g && G.vy < 0 && G.y <= g.y && y0 > g.y - 0.55) { G.y = g.y; G.ground = true; G.squash = Math.min(1, -G.vy / 7); G.coyote = 0; SFX.land(); burst(G.x, G.y + 0.05, -G.d, 8, 0x6a4628, 1.7, 0.028); G.leanV += (R() - 0.5) * 2.4; if (G.vy < -4 && R() < 0.4 && G.airT > 0.6) say(pick(['nice1', 'nice2', 'nice3']), 1); G.vy = 0; G.landT = 0.38; setPlat(g); }
    else if (G.y < -1.1 + (G.plat ? G.plat.y : 0)) { G.st = 'fall'; G.stT = 0; G.side = Math.sign(G.lean) || 1; SFX.fall(); say(pick(['fall1', 'fall2']), 3); return; }
  }
  if (G.landT > 0) G.landT -= dt;
  const low = !G.ground || G.charge >= 0 || G.auto > 0 || G.landT > 0; G.crouch += ((low ? 1 : 0) - G.crouch) * ease(dt, low ? 18 : 9); G.air += ((G.ground ? 0 : 1) - G.air) * ease(dt, G.ground ? 7 : 11); G.squash *= 1 - ease(dt, 9);

  for (const c of LV.cheese) if (!c.gone && Math.abs(c.x - G.x) < 1.15 && Math.abs(c.d - G.d) < 0.95 && c.y - G.y < 3.3 && c.y - G.y > -0.6) { c.gone = true; c.g = 0; save.cheese++; G.got++; $('cnt').textContent = save.cheese; SFX.eat(); burst(c.x, c.y, -c.d, 5, 0xf5b61e, 1.5, 0.04); }
  if (G.d > LV.goal.d && G.ground) { G.phase = 'win'; G.stT = 0; SFX.win(); say('win', 5); caption('起司派對！', 3); save.level = (G.level + 1) % 3; if (save.level === 0) save.round++; store(); }
}
function setPlat(p) { if (G.plat !== p) { G.plat = p; if (p.say && !G.said[p.say]) { G.said[p.say] = 1; say(p.say, 2); } } if (!p.narrow && !p.move) G.cp = p; }
function updateWin(dt) {                                     // 過關：轉過來面對鏡頭跳舞，看得到臉
  G.stT += dt; KI.consume(); G.v *= 1 - ease(dt, 5); G.lean *= 1 - ease(dt, 4); G.yaw *= 1 - ease(dt, 4); G.crouch *= 1 - ease(dt, 8); G.air *= 1 - ease(dt, 8); G.flail = 0; G.d += G.v * dt * 0.4; G.spin += G.v * dt / WR;
  G.turn += (Math.PI - G.turn) * ease(dt, 4); if (R() < dt * 9) burst(G.x + (R() - 0.5) * 5, G.y + 4.2, -G.d + (R() - 0.5) * 3, 1, [COL.yellow, COL.blue, COL.red, 0xffffff], 0.6, 0.06, 1.8);
  $('fade').style.opacity = clamp((G.stT - 5) / 0.5, 0, 1); if (G.stT > 5.6) { startLevel(save.level + 0); G.fadeIn = 0.5; say('next', 3); }
}

/* ===================== 擺姿勢與鏡頭 ===================== */
let camInit = true; const cp = new THREE.Vector3(), look = { yaw: 0, pitch: 0.262, h: 3.15, b: 4.75 };
function present(dt) {
  const L = G.lean, al = Math.abs(L), si = Math.sin(L), hw = WW / 2 - 0.05;
  hero.position.set(G.x, G.y, -G.d); yawG.rotation.y = -G.yaw;
  leanG.position.set(si * WR * (al > 1 ? 0.6 : 0.9), Math.cos(L) * WR + Math.abs(si) * hw * THREE.MathUtils.smoothstep(al, 0.1, 1.2), 0); leanG.rotation.z = -L; wheel.rotation.x = -G.spin;
  leanG.scale.set(1 + G.squash * 0.06, 1 - G.squash * 0.07, 1 + G.squash * 0.03);
  // 老鼠踩在輪子最高點；側翻時掛在輪子邊緣
  const top = WR - G.crouch * 0.05, k = THREE.MathUtils.smoothstep(al, 0.7, 1.5); mouse.root.position.set(leanG.position.x + si * (top + k * 0.10), leanG.position.y + Math.cos(L) * top - k * 0.16 - G.squash * 0.06, k * 0.12);
  mouse.root.rotation.set(0, G.turn, -L * lerp(0.30, 0.25, k));
  mouse.pose({ crouch: G.crouch, air: G.air, step: G.step, moving: clamp(G.v / 3, 0, 1) * (G.st === 'roll' ? 1 : 0), lean: G.st === 'tip' ? G.side * 0.05 : clamp(L, -0.5, 0.5), flail: G.flail, t: G.t, dance: G.phase === 'win' && G.stT > 0.5 });
  // 蓄力表
  if (G.gaugeT > 0) G.gaugeT -= dt; const show = G.charge >= 0 || G.gaugeT > 0; gauge.visible = show; if (show) { if (G.charge >= 0) G.gk = G.charge; drawGauge(G.charge >= 0 ? 0.12 + G.charge * 0.88 : G.gk * G.gaugeT / 0.35); gauge.position.set(G.x + 1.05, G.y + 2.35, -G.d); }
  for (let i = 0; i < BITS; i++) { const b = bits[i]; b.t += dt; if (b.t < b.life) { b.v.y -= (b.life > 1.2 ? 1.6 : 7) * dt; b.p.addScaledVector(b.v, dt); const s = b.s * Math.min(1, (b.life - b.t) * 5); mtx.makeScale(s, s, s); mtx.setPosition(b.p); } else mtx.makeScale(0, 0, 0); bitM.setMatrixAt(i, mtx); } bitM.instanceMatrix.needsUpdate = true;

  const P = G.plat || LV.plats[0], pit = P ? P.pitch : 0; let tyaw = -G.yaw * 0.32, tp = lerp(0.262, 0.47, pit), th = lerp(3.15, 4.35, pit), tb = lerp(4.9, 4.6, pit) + clamp(G.v / 5, 0, 1) * 0.35, off = 0;
  if (G.phase === 'title') { tyaw = Math.PI + 0.55; tp = 0.10; th = 2.45; tb = 4.4; off = 1.15; }
  if (G.phase === 'win') { tyaw = 0.32; tp = 0.12; th = 2.5; tb = 5.2; }
  const e = camInit ? 1 : ease(dt, 3.2); look.yaw += (tyaw - look.yaw) * e; look.pitch += (tp - look.pitch) * e; look.h += (th - look.h) * e; look.b += (tb - look.b) * e;
  const fx = -Math.sin(look.yaw), fz = -Math.cos(look.yaw), rx = -fz, rz = fx, ty = G.st === 'fall' ? cp.y : (G.ground ? G.y : Math.max(P ? P.y : 0, G.y * 0.45 + (P ? P.y : 0) * 0.55)) + look.h;
  const tx = G.x - fx * look.b - rx * off, tz = -G.d - fz * look.b - rz * off; cp.x += (tx - cp.x) * (camInit ? 1 : ease(dt, 7)); cp.z = camInit ? tz : cp.z + (tz - cp.z) * ease(dt, 14); cp.y += (ty - cp.y) * (camInit ? 1 : ease(dt, 6)); camInit = false;
  if (G.st === 'fall') look.pitch += (0.62 - look.pitch) * ease(dt, 2.5);
  camera.position.copy(cp); camera.rotation.set(-look.pitch, look.yaw, 0, 'YXZ');
  sun.target.position.set(G.x, 0, -G.d - 4); sun.position.copy(sun.target.position).addScaledVector(sunDir, 32); sky.update(camera, G.t);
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
$('btnTouch').onclick = () => { initAudio(); begin('touch'); };
$('btnBody').onclick = async () => { initAudio(); $('btnBody').disabled = true; const iv = setInterval(() => $('loading').textContent = IN.camMsg, 200); try { await KI.startCamera($('cam')); $('cam').style.display = 'block'; begin('body'); } catch (e) { $('loading').textContent = '鏡頭打不開，請允許使用鏡頭，或改用手指玩'; } clearInterval(iv); $('btnBody').disabled = false; };
if (!Q.has('demo')) { KI.startRemote(); setInterval(() => { if (IN.room) $('roomCode').textContent = IN.room; }, 500); }

/* ===================== 主迴圈與測試勾子 ===================== */
buildLevel(save.level % 3); placeAt(LV.plats[0]);
let last = 0, slow = 0, manual = Q.has('demo');
function frame(ts) { requestAnimationFrame(frame); if (manual) return; const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; KI.poll(ts); tick(dt); renderer.render(scene, camera);
  slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 2); if (slow > 90 && pr > 0.8) { pr *= 0.8; slow = 0; resize(); if (pr < 1.1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map.dispose(); sun.shadow.map = null; } } }   // 手機跑不動就自動降解析度
function tick(dt) { let r = dt; while (r > 1e-4) { const s = Math.min(1 / 60, r); update(s); r -= s; } present(dt); }
const ENV = 0.6; hero.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = ENV + 0.1; }); for (const k in M) if ('envMapIntensity' in M[k]) M[k].envMapIntensity = ENV;
requestAnimationFrame(frame);
function autoplay() {                                         // 自動玩家：對準下一塊平台、邊緣起跳、閃積木、跳矮欄
  const i = LV.plats.indexOf(G.plat), p = LV.plats[i], n = LV.plats[i + 1] || p; if (!p) return; let tx = clamp(G.x, n.x - n.w / 2 + 1.1, n.x + n.w / 2 - 1.1); if (n.narrow || n.move) tx = n.x; if (G.d < p.d0 + 1 || p.narrow) tx = clamp(tx, p.x - p.w / 2 + 0.9, p.x + p.w / 2 - 0.9);
  for (const o of LV.obs) if (o.kind === 'block' && !o.fly && o.d > G.d - 0.5 && o.d - G.d < 5.5 && Math.abs(o.x - tx) < 1.35) tx = o.x + (G.x >= o.x ? 1.5 : -1.5);
  G.touchStick = clamp((tx - G.x) * 0.7, -0.85, 0.85); const hz = LV.obs.some(o => o.kind === 'hurdle' && !o.fly && o.d - G.d < 2.3 && o.d > G.d);
  G.touchJump = false; if (G.ground && G.st === 'roll' && G.auto <= 0 && ((n !== p && n.d0 - p.d1 > 0.5 && p.d1 - G.d < 0.8) || hz)) G.auto = 0.6;
}
window.__start = n => { $('title').style.display = 'none'; $('hud').style.display = 'flex'; startLevel(n); };
window.__step = (ms, auto, fn) => { manual = true; for (let i = 0; i < ms / (1000 / 60); i++) { if (auto) autoplay(); if (fn) fn(G); update(1 / 60); present(1 / 60); } };
window.__state = () => ({ phase: G.phase, st: G.st, level: G.level, x: +G.x.toFixed(2), y: +G.y.toFixed(2), d: +G.d.toFixed(2), v: +G.v.toFixed(2), plat: LV.plats.indexOf(G.plat), falls: G.falls, got: G.got, total: LV.cheese.length });
window.__G = G; window.__LV = LV; window.__tip = tip; window.__render = () => renderer.render(scene, camera);
// ?demo=關卡&t=毫秒&pose=tipR|tipL|jump|hold|title|win&d=位置 → 直接渲染那一格（截圖用）
if (manual) Promise.all(texReady).then(() => {
  const n = +Q.get('demo'), pose = Q.get('pose'); if (pose !== 'title') { __start(n); capT = 0.01; }
  if (Q.has('d')) { G.d = +Q.get('d'); G.x = +(Q.get('x') || 0); G.plat = groundAt(G.x, G.d) || G.plat; G.y = G.plat.y; camInit = true; G.v = 4.3; }
  __step(+(Q.get('t') || 100), Q.has('auto'));
  if (pose === 'tipR' || pose === 'tipL') { G.inv = 0; tip(pose === 'tipR' ? 1 : -1); __step(+(Q.get('pt') || 1000)); }
  if (pose === 'jump') { G.inv = 0; G.auto = 0.6; __step(+(Q.get('pt') || 400)); }
  if (pose === 'hold') __step(450, false, () => { G.touchJump = true; });
  if (pose === 'win') { G.d = LV.goal.d + 0.1; G.x = LV.goal.x; G.y = LV.goal.y; G.plat = LV.plats[LV.plats.length - 1]; __step(+(Q.get('pt') || 2500)); }
  __render(); document.title = 'ready ' + JSON.stringify(__state());
});
