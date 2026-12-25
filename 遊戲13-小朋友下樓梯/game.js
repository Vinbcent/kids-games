// 小朋友下樓梯：樓板一直往上捲，左右走、往下跳，別被天花板追到。測試勾子在最下面（__start／__step／__state）
import * as THREE from 'three';
import { M, texReady, reseed, rnd, makeSky, makePlatform, makeBlock, makeWedge, makeBunting, makeBalloons, makeTower, makeBelt, beltT, makeSpring, makeFlip, makeSpikes, makeCracker, makeCeiling, makeShaft, makeHeart, DZ } from './world.js?v=2';
import { makeMouse } from './mouse.js?v=2';
import { makeKid } from './kid.js?v=1';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const KI = window.KidInput, IN = KI.state;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (dt, r) => 1 - Math.exp(-dt * r), R = Math.random, rr = (a, b) => a + rnd() * (b - a);

/* ===================== 規格 ===================== */
const W = 11, HALF = W / 2, GAP = 2.7;                        // 場地寬、每層樓高
const CEIL = 5.0, BOTTOM = -7.6;                              // 天花板與掉出畫面的位置（相對鏡頭中心）
const TALL = 1.62, GRAV = 15, VMAX = 9.5, HP = 5;
// mix：各種樓板出現的比重；extra：同一層多一塊的機率（尖刺只會出現在「多的那塊」，主要路線一定走得通）
const LEVELS = [
  { n: 18, v: 1.05, w: [3.8, 4.4], mix: { wood: 8, spring: 2 }, extra: 0.25, sun: [-0.40, 0.80, 0.50] },
  { n: 22, v: 1.25, w: [3.4, 4.2], mix: { wood: 5, spring: 2, belt: 4 }, extra: 0.35, sun: [0.45, 0.80, 0.45] },
  { n: 26, v: 1.4, w: [3.2, 4.0], mix: { wood: 5, spring: 1, belt: 2, flip: 3 }, extra: 0.5, spike: 0.6, crack: 7, sun: [-0.55, 0.72, 0.40] },
  { n: 30, v: 1.55, w: [3.0, 3.8], mix: { wood: 3, spring: 2, belt: 2, flip: 2, move: 4 }, extra: 0.5, spike: 0.7, crack: 9, sun: [0.30, 0.80, 0.55] },
  { n: 36, v: 1.8, w: [2.6, 3.4], mix: { wood: 3, spring: 2, belt: 3, flip: 3, move: 3 }, extra: 0.6, spike: 0.8, crack: 8, sun: [-0.30, 0.76, 0.58] },
  { n: Infinity, v: 1.15, w: [2.8, 4.0], mix: { wood: 4, spring: 2, belt: 3, flip: 2, move: 2 }, extra: 0.5, spike: 0.7, crack: 11, sun: [0.42, 0.78, 0.48] },
], ENDLESS = LEVELS.length - 1;

/* ===================== 畫面 ===================== */
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, alpha: Q.has('icon'), preserveDrawingBuffer: Q.has('demo') });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900); scene.fog = new THREE.Fog(0xd0c9bf, 40, 210);
const sky = makeSky(scene);
{ const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(sky.sky.clone()); const fl = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9a8478 })); fl.position.y = -20; es.add(fl); scene.environment = pm.fromScene(es, 0, 0.1, 1000).texture; }
scene.add(new THREE.HemisphereLight(0xe6d8d0, 0xa88468, 0.55));
const sun = new THREE.DirectionalLight(0xffd2a0, 3.1), sunDir = new THREE.Vector3(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 5;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); scene.add(sun, sun.target);
let pr = Math.min(devicePixelRatio || 1, 1.75), camD = 18;
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; const t = Math.tan(camera.fov * Math.PI / 360); camD = Math.max(6.1 / t, (HALF + 1.2) / t / camera.aspect) + DZ / 2; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ===================== 固定物件 ===================== */
const kid = makeKid(), hero = new THREE.Group(), spinG = new THREE.Group(); spinG.position.y = 0.8; kid.root.position.y = -0.8; spinG.add(kid.root); hero.add(spinG); scene.add(hero);
reseed(3); const lift = makeBalloons(5); lift.position.y = 0.35; lift.visible = false; hero.add(lift);       // 掉下去時載小朋友回來的氣球
const ceil = makeCeiling(W + 0.4); scene.add(ceil);
const SH = 4.6, shafts = Array.from({ length: 9 }, () => { const s = makeShaft(SH, HALF); scene.add(s); return s; });
const friends = [0x1f6db0, 0xe8a90c, 0x5a9a58, 0xe07a2c].map(c => { const m = makeMouse(c); m.root.scale.setScalar(0.95); return m; });
// 碎屑
const BITS = 130, bitM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), BITS), bits = Array.from({ length: BITS }, () => ({ t: 9, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })), mtx = new THREE.Matrix4(), col = new THREE.Color(); bitM.frustumCulled = false; scene.add(bitM); let bitI = 0;
function burst(x, y, z, n, c, sp = 1.6, s = 0.035, life = 0.7) { for (let i = 0; i < n; i++) { const b = bits[bitI]; b.t = 0; b.life = life * (0.7 + R() * 0.6); b.p.set(x + (R() - 0.5) * 0.5, y, z + (R() - 0.5) * 0.5); const a = R() * 6.28; b.v.set(Math.cos(a) * sp * R(), sp * (0.5 + R()), Math.sin(a) * sp * R()); b.s = s * (0.6 + R() * 0.8); bitM.setColorAt(bitI, col.set(Array.isArray(c) ? c[R() * c.length | 0] : c)); bitI = (bitI + 1) % BITS; } bitM.instanceColor.needsUpdate = true; }
const CONF = [0xe8b84a, 0x5b93c0, 0xc85a5a, 0x8dbb86, 0xf0e8de];

/* ===================== 聲音（running 才排音、切背景靜音、發聲上限） ===================== */
let AC = null, MASTER = null; const VO = {}, recent = []; let voSrc = null, voUntil = 0, voPrio = 0;
const LINES = { start: 'Down, down, down we go!', spring: 'Boing! So bouncy!', belt: 'Whoa! The floor is moving!', flip: 'Oops! Trick floor!', spike: 'Ouch! Pointy, pointy!', ceil: 'Eek! Watch your head!', crack: 'Squat down! Smash the cracker!', smash: 'Crunch! Yummy!', fall1: 'Aaaah! Into the clouds!', lift: 'Balloons to the rescue!', heart: 'Yum! One more heart!', half: 'Halfway there! Keep going!', retry: "Oopsie! Let's try again!", next: 'More stairs! Ready? Go!', win: 'You did it! Cheese party!', close: 'Too close! Take a big step back!' };
function initAudio() {
  if (AC) { AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  MASTER = AC.createGain(); MASTER.gain.value = 0.6; MASTER.connect(AC.destination); AC.resume();
  for (const id in LINES) fetch(`snd/${id}.mp3?v=1`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => AC.decodeAudioData(a)).then(a => VO[id] = a).catch(() => {});
}
document.addEventListener('visibilitychange', () => { const h = document.visibilityState === 'hidden'; if (MASTER) MASTER.gain.value = h ? 0 : 0.6; if (h) { stopVo(); try { speechSynthesis.cancel(); } catch (e) {} } else if (AC) AC.resume(); });
addEventListener('pointerdown', () => { if (AC) AC.resume(); });
function tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) {
  if (!AC || AC.state !== 'running') return; const n = AC.currentTime; while (recent.length && n - recent[0] > 1) recent.shift(); if (recent.length > 12) return; recent.push(n);
  const t = n + delay, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = { land: () => { tone(150, 60, 0.14, 'triangle', 0.35); }, hop: () => tone(260, 620, 0.18, 'triangle', 0.2), boing: () => { tone(150, 560, 0.28, 'sine', 0.3); tone(310, 960, 0.22, 'triangle', 0.1, 0.03); }, flip: () => { tone(500, 180, 0.2, 'triangle', 0.25); tone(240, 420, 0.16, 'sine', 0.16, 0.16); }, eat: () => { tone(660, 990, 0.08, 'triangle', 0.2); tone(990, 1320, 0.1, 'triangle', 0.15, 0.07); },
  ouch: () => { tone(700, 1250, 0.12, 'triangle', 0.25); tone(1200, 260, 0.4, 'sine', 0.2, 0.12); }, smash: () => { for (let i = 0; i < 4; i++) tone(260 - i * 40, 70, 0.09, 'square', 0.12, i * 0.045); }, heart: () => [784, 988, 1319].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.2, i * 0.08)), fall: () => tone(900, 130, 1.1, 'sine', 0.18), up: () => tone(300, 760, 0.6, 'sine', 0.16), win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.22, i * 0.12)), alarm: () => { tone(880, 880, 0.2, 'square', 0.12); tone(660, 660, 0.2, 'square', 0.12, 0.25); } };
function stopVo() { if (voSrc) { try { voSrc.stop(); } catch (e) {} voSrc = null; } }
function say(id, prio = 1) {
  const n = performance.now(); if (n < voUntil && prio <= voPrio) return; voPrio = prio; stopVo();
  if (AC && AC.state === 'running' && VO[id]) { voSrc = AC.createBufferSource(); voSrc.buffer = VO[id]; voSrc.connect(MASTER); voSrc.start(); voUntil = n + VO[id].duration * 1000 + 150; }
  else if (AC && 'speechSynthesis' in window) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(LINES[id]); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 1.2 + R() * 0.3; speechSynthesis.speak(u); } catch (e) {} voUntil = n + LINES[id].length * 75 + 300; }
}
let capT = 0; function caption(s, sec = 1.6) { $('cap').textContent = s; $('cap').style.opacity = 1; capT = sec; }

/* ===================== 狀態 ===================== */
const SAVE = 'g13-stairs-v1'; let save = { level: 0, cheese: 0, best: 0, open: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (e) {}
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} };
const G = { phase: 'title', mode: 'touch', level: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, on: null, skip: null, airT: 0, st: 'go', stT: 0, hp: HP, inv: 0, camY: 0, hold: 0, floor: 0, oops: 0, face: 0, step: 0, crouch: 0, air: 0, flail: 0, spin: 0, spinV: 0, squash: 0, hopWas: false, pauseUntil: 0, close: 0, lost: 0, touchStick: 0, touchA: false, said: {}, bank: 0, fade: 0, stall: 0 };
const LV = { root: null, plats: [], items: [], decor: [], next: 0, prev: null, y0: 0, cfg: LEVELS[0], party: null, sinceCrack: 0, dDecor: 0 };

/* ===================== 產生樓層 ===================== */
const cache = {}, BARS = ['yellow', 'blue', 'red'];
function part(key, make) { return (cache[key] || (cache[key] = make())).clone(); }
function build(kind, w, dir, bar) {
  if (kind === 'spring') return part('s' + w, () => makeSpring(w));
  if (kind === 'belt') return part('b' + w + dir, () => makeBelt(w, dir));
  if (kind === 'flip') return part('f' + w, () => makeFlip(w));
  if (kind === 'spike') return part('k' + w, () => makeSpikes(w));
  if (kind === 'crack') return part('c', () => makeCracker(W));
  return part('w' + w + bar, () => makePlatform({ w, l: DZ, bar }));
}
const qw = w => Math.round(w * 5) / 5;                        // 寬度取整，同尺寸的樓板共用模型
function addPlat(kind, x, y, w, row, main, o = {}) {
  const dir = o.dir || (rnd() < 0.5 ? -1 : 1), p = Object.assign({ kind, x, x0: x, y, w, row, main, dir, t: 0, ph: rnd() * 6.28, o: build(kind, w, dir, kind === 'move' ? 'blue' : BARS[row % 3]) }, o);
  p.o.position.set(x, y, 0); LV.root.add(p.o); LV.plats.push(p); return p;
}
function addItem(kind, x, y) { const o = kind === 'heart' ? makeHeart() : makeWedge(1.05); o.position.set(x, y + 0.7, 0.25); LV.root.add(o); LV.items.push({ kind, o, x, y: y + 0.7, t: rnd() * 6 }); }
function pickKind(c) { let s = 0; for (const k in c.mix) s += c.mix[k]; let r = rnd() * s; for (const k in c.mix) if ((r -= c.mix[k]) <= 0) return k; return 'wood'; }
function addRow() {
  const c = LV.cfg, i = LV.next++, y = LV.y0 - i * GAP, a = LV.prev; LV.sinceCrack++;
  if (i === 0) { LV.prev = addPlat('wood', 0, y, 5, 0, true); return; }
  const easy = Math.min(0.8, G.oops * 0.2), hard = c.n === Infinity ? clamp(i / 90, 0, 1) : 0;
  let w = qw(clamp(rr(c.w[0], c.w[1]) + easy - hard * 0.8, 2.4, 4.6));
  if (c.crack && LV.sinceCrack >= c.crack && a.kind !== 'flip' && i < c.n - 2) { LV.sinceCrack = 0; LV.prev = addPlat('crack', 0, y, W, i, true); return; }
  if (a.kind === 'crack') {                                   // 踩破餅乾會直直掉下去 → 下一層左右都接得到
    addPlat('wood', -HALF + 2.4, y, 4.8, i, true); LV.prev = addPlat('wood', HALF - 2.4, y, 4.8, i, true); addItem('cheese', -HALF + 1.6, y); addItem('cheese', HALF - 1.6, y); return;
  }
  let k = i < 3 || i === c.n - 1 ? 'wood' : pickKind(c); if (k !== 'wood' && k === a.kind) k = 'wood'; if (k === 'spring') w = Math.max(w, 3.2);
  const lim = HALF - w / 2 - (k === 'move' ? 1.1 : 0); let x;
  if (a.kind === 'flip') x = clamp(a.x + rr(-0.6, 0.6), -lim, lim);                       // 翻板底下一定有東西接
  else { let d = rnd() < 0.5 ? -1 : 1; const f = s => a.x0 + s * (a.w / 2 + w / 2 - rr(0.3, 1.3)); x = f(d); if (Math.abs(x) > lim) x = f(-d); x = clamp(x, -lim, lim); }
  const p = LV.prev = addPlat(k, x, y, w, i, true);
  if (rnd() < 0.5) addItem('cheese', clamp(x + rr(-1, 1) * (w / 2 - 0.5), -HALF + 0.4, HALF - 0.4), y);
  if (rnd() < c.extra) {                                      // 另一邊空得下就多放一塊
    const s = x > 0 ? -1 : 1, room = HALF + s * x - (0), free = HALF - (s * x) - w / 2 - 1.3 - (k === 'move' ? 1.2 : 0), w2 = qw(Math.min(3, free)); if (room > 0 && w2 >= 2) {
      const x2 = s * (HALF - w2 / 2), sp = rnd() < (c.spike || 0); addPlat(sp ? 'spike' : 'wood', x2, y, w2, i, false); if (!sp) { addItem('cheese', x2 - 0.5, y); addItem('cheese', x2 + 0.5, y); } }
  }
  if (i % 13 === 9) addItem('heart', p.x, y + 0.2);
}
function addDecor() {                                         // 遠方飄著的平台，讓畫面有深度、看得出在往下
  const i = LV.dDecor++, s = i % 2 ? 1 : -1, y = LV.y0 + 1 - i * 8.5, z = -9 - rnd() * 8, x = s * (14 + rnd() * 4), g = new THREE.Group(); g.add(part('d' + i % 3, () => makePlatform({ w: 7, l: 6, bar: BARS[i % 3] })));
  for (let j = 0; j < 1 + i % 3; j++) { const b = part('blk', () => makeBlock(1.15)); b.position.set(-1.6 + j * 1.4, 0.575, 1); g.add(b); } g.rotation.y = rr(-0.3, 0.3); g.position.set(x, y, z); LV.root.add(g); LV.decor.push({ o: g, y });
}
function buildParty() {
  const g = new THREE.Group(), P = LV.party = { g, pals: [], bl: [], t: 0 }; LV.root.add(g);
  const dk = makePlatform({ w: 19, l: 13, bar: 'red' }); dk.position.z = -4; g.add(dk);
  const tw = makeTower(); tw.position.set(0, 0, -5.6); g.add(tw);
  friends.forEach((m, i) => { const s = i % 2 ? 1 : -1; m.root.position.set(s * (i < 2 ? 3.0 : 4.7), 0, i < 2 ? -1.7 : -2.4); m.root.rotation.y = Math.PI - s * 0.35; g.add(m.root); P.pals.push({ m, t: i * 1.7 }); });
  for (const s of [-1, 1]) { for (const z of [-2.6, -7.5]) { const b = makeBalloons(5); b.position.set(s * 8.1, 0, z); g.add(b); P.bl.push(b); } const w = makeWedge(4); w.position.set(s * 4.9, 1.05, -7); w.rotation.y = s * 0.6; g.add(w); }
  g.add(makeBunting(-8.4, 4.6, -8, 0, 5.6, -7.6, 0.8), makeBunting(0, 5.6, -7.6, 8.4, 4.6, -8, 0.8));
}
function startLevel(n) {
  if (LV.root) scene.remove(LV.root); const c = LEVELS[n]; LV.root = new THREE.Group(); scene.add(LV.root);
  Object.assign(LV, { plats: [], items: [], decor: [], next: 0, prev: null, cfg: c, party: null, sinceCrack: 0, dDecor: 0, y0: c.n === Infinity ? 0 : c.n * GAP }); reseed(c.n === Infinity || G.oops ? 1 + (R() * 1e6 | 0) : 17 + n * 131);
  if (c.n !== Infinity) buildParty();
  Object.assign(G, { level: n, phase: 'play', x: 0, y: LV.y0 + 3.2, vx: 0, vy: 0, on: null, skip: null, airT: 0, st: 'go', stT: 0, hp: HP, inv: 0, camY: LV.y0 - 1.4, hold: 1.6, floor: 0, face: 0, crouch: 0, air: 1, flail: 0, spin: 0, spinV: 0, squash: 0, bank: 0, scroll: 0, ceilUp: 4, half: false });
  lift.visible = false; sunDir.set(...c.sun).normalize(); fill(); hud(); caption(n === ENDLESS ? '無限樓梯' : '第 ' + (n + 1) + ' 關');
}
function fill() {
  while (LV.next < LV.cfg.n && LV.y0 - LV.next * GAP > G.camY - 24) addRow();
  while (LV.y0 - LV.dDecor * 8.5 > G.camY - 26 && (LV.cfg.n === Infinity || LV.y0 - LV.dDecor * 8.5 > 6)) addDecor();
  const top = G.camY + 13, cut = (a, f) => { for (let i = a.length - 1; i >= 0; i--) if (f(a[i])) { LV.root.remove(a[i].o); a.splice(i, 1); } };
  cut(LV.plats, p => p.y > top || p.dead); cut(LV.items, p => p.y > top || p.dead); cut(LV.decor, p => p.y > G.camY + 26);
}

/* ===================== 介面 ===================== */
$('hearts').innerHTML = '<svg viewBox="0 0 40 40"><path d="M20 35 C-6 18 6 1 20 11 C34 1 46 18 20 35Z" fill="#d8323c" stroke="#4a1210" stroke-width="2.6" stroke-linejoin="round"/></svg>'.repeat(HP);
function hud() {
  [...$('hearts').children].forEach((e, i) => e.classList.toggle('off', i >= G.hp)); $('cnt').textContent = save.cheese;
  $('floor').textContent = G.phase === 'title' ? '' : LV.cfg.n === Infinity ? `${G.floor} 樓　最佳 ${Math.max(save.best, G.floor)}` : G.floor >= LV.cfg.n ? '到了！' : `還有 ${LV.cfg.n - G.floor} 樓`;
}

/* ===================== 遊戲邏輯 ===================== */
const once = (id, prio = 2) => { if (!G.said[id]) { G.said[id] = 1; say(id, prio); return true; } };
const bodyMode = () => G.mode === 'body' && IN.bodyX != null && !IN.stick;
function hurt(id) {                                           // 被刺到：彈起來翻一圈，扣一顆心
  if (G.inv > 0 || G.st !== 'go') return false; G.hp--; G.inv = 2; G.spinV = 1; G.spin = 0; SFX.ouch(); say(id, 3); burst(G.x, G.y + 1, 0.6, 9, [0xf5b61e, 0xf0e8de, 0xc85a5a], 2.6, 0.06); hud();
  if (G.hp <= 0) { G.st = 'out'; G.stT = 0; G.on = null; G.vy = 6; G.spinV = 0; SFX.fall(); caption('再來一次！', 2); say('retry', 5); } return true;
}
function smash(p) {
  p.dead = 0; p.broken = 0.001; p.o.children.forEach((c, i) => { const d = c.position.x - G.x; c.userData.v = [d * 0.7 + (R() - 0.5), 3.2 + R() * 2 - Math.abs(d) * 0.25, (R() - 0.3) * 3, (R() - 0.5) * 8]; });
  if (G.on === p) { G.on = null; G.vy = -1; } SFX.smash(); say('smash', 2); for (let i = 0; i < 5; i++) burst(lerp(-HALF, HALF, (i + 0.5) / 5), p.y, 0.8, 5, [0xdf9a45, 0x8d5420], 2.4, 0.07);
}
function land(p) {
  const hit = -G.vy; G.y = p.y; G.on = p; G.skip = null; G.squash = Math.min(1, hit / 7); G.vy = 0; const long = G.airT > 0.75; G.airT = 0; p.t = 0;
  burst(G.x, G.y + 0.05, 0.3, 5, 0x6a4628, 1.4, 0.028);
  if (p.kind === 'spring') { G.on = null; G.vy = 7.4; G.spinV = long ? 1 : 0; G.spin = 0; SFX.boing(); once('spring'); p.boing = 0.001; }
  else if (p.kind === 'spike') { if (hurt('spike') && G.st === 'go') { G.on = null; G.vy = 5.6; } }
  else { SFX.land(); if (p.kind === 'belt') once('belt'); if (p.kind === 'crack' && G.inv <= 0) { once('crack', 3); } }
  if (p.row > G.floor) { G.floor = p.row; hud(); if (LV.cfg.n !== Infinity && !G.half && G.floor >= LV.cfg.n / 2) { G.half = true; say('half', 1); } }
}
function rescue() {                                           // 掉到雲裡 → 氣球把小朋友載回畫面上的一塊好樓板
  let best = null; for (const p of LV.plats) { if (p.kind !== 'wood' && p.kind !== 'belt') continue; const s = Math.abs(p.y - (G.camY - 1.2)) + (p.main ? 0 : 3); if (!best || s < best.s) best = { s, p }; }
  G.st = 'lift'; G.stT = 0; G.to = best ? best.p : null; G.x = best ? best.p.x : 0; G.on = null; G.spin = G.spinV = G.vx = G.vy = 0; lift.visible = true; SFX.up(); say('lift', 3); caption('氣球來救你！', 1.6);
}
function update(dt) {
  G.t += dt; const now = G.t; if (capT > 0 && (capT -= dt) <= 0) $('cap').style.opacity = 0;
  beltT.offset.x = -(now * 1.5) % 1;
  if (G.phase === 'title') { G.crouch = G.air = 0; KI.consume(); return; }
  // 護眼：太靠近就暫停 5 秒
  if (G.pauseUntil) { if (now >= G.pauseUntil) { G.pauseUntil = 0; G.close = 0; } else { caption('退後一點！' + Math.ceil(G.pauseUntil - now), 0.3); KI.consume(); return; } }
  if (IN.poseSeen && IN.shoulderW > 0.28) { G.close += dt; if (G.close > 0.4) { G.pauseUntil = now + 5; SFX.alarm(); say('close', 9); KI.consume(); return; } } else G.close = 0;
  if (G.fade > 0) { G.fade = Math.max(0, G.fade - dt * 2.2); $('fade').style.opacity = G.fade; }

  /* --- 輸入 --- */
  const sq = G.mode === 'body' && IN.squat, btn = IN.held.A || IN.held.B || G.touchA, press = IN.pressed.A || IN.pressed.B || (btn && !G.btnWas); G.btnWas = btn; KI.consume();
  G.lost = G.mode === 'body' && !IN.poseSeen && !IN.stick && !btn && !manual ? G.lost + dt : 0; if (G.lost > 1.2 && G.phase === 'play') { caption('站到鏡頭前面', 0.3); return; }
  let want;                                                   // 想要的左右速度：身體在哪裡，小朋友就走去哪裡
  if (bodyMode()) { const tx = clamp((IN.bodyX - 0.5) * 2 * HALF * 1.05, -HALF + 0.35, HALF - 0.35), d = tx - G.x; want = Math.abs(d) < 0.12 ? 0 : clamp(d * 5, -5.4, 5.4); } else want = clamp(IN.stick || G.touchStick, -1, 1) * 4.7;
  G.stT += dt; if (G.inv > 0) G.inv -= dt;

  /* --- 樓板與道具 --- */
  for (const p of LV.plats) {
    if (p.kind === 'move') { const nx = p.x0 + Math.sin(now * 1.1 + p.ph) * 1.1; if (G.on === p) G.x += nx - p.x; p.x = nx; p.o.position.x = nx; }
    if (p.kind === 'spring' && p.boing) { p.boing += dt; const q = Math.exp(-p.boing * 5) * Math.cos(p.boing * 24) * 0.42; p.o.getObjectByName('top').position.y = -q * 0.6; p.o.getObjectByName('coil').scale.y = 1 - q; if (p.boing > 1.2) p.boing = 0; }
    if (p.kind === 'flip') { if (G.on === p && !p.turn && (p.t += dt) > 0.42) { p.turn = 0.001; G.on = null; G.vy = -0.5; SFX.flip(); once('flip'); } if (p.turn) { p.turn += dt; const k = Math.min(1, p.turn / 0.6); p.o.getObjectByName('turn').rotation.x = THREE.MathUtils.smoothstep(k, 0, 1) * Math.PI * 2; if (k >= 1) { p.turn = 0; p.t = 0; } } else if (G.on === p) p.o.getObjectByName('turn').rotation.x = Math.sin(now * 40) * 0.05; }
    if (p.broken) { p.broken += dt; for (const c of p.o.children) { const v = c.userData.v; v[1] -= 14 * dt; c.position.x += v[0] * dt; c.position.y += v[1] * dt; c.position.z += v[2] * dt; c.rotation.z += v[3] * dt; c.rotation.x += v[3] * 0.6 * dt; } if (p.broken > 1.6) p.dead = 1; }
  }
  for (const c of LV.items) {
    c.o.rotation.y = c.kind === 'heart' ? Math.sin(now * 2 + c.t) * 0.6 : now * 1.6 + c.t; c.o.position.y = c.y + Math.sin(now * 2 + c.t) * 0.07;
    if (c.got) { c.got += dt * 5; c.o.scale.setScalar(Math.max(0.01, 1 - c.got)); if (c.got > 1) c.dead = 1; continue; }
    if (G.st === 'go' && Math.abs(c.x - G.x) < 0.85 && c.y - G.y < 1.9 && c.y - G.y > -0.4) { c.got = 0.001; if (c.kind === 'cheese') { save.cheese++; SFX.eat(); burst(c.x, c.y, 0.4, 4, 0xf5b61e, 1.5, 0.04); if (++G.bank >= 10) { G.bank = 0; heal(); } } else heal(); hud(); }
  }
  updateParty(dt); if (G.phase === 'win') return updateWin(dt);

  /* --- 小朋友 --- */
  if (G.st === 'lift') {                                      // 掛在氣球下慢慢降落
    const p = G.to, ty = p ? p.y : G.camY; if (p) G.x += (p.x - G.x) * ease(dt, 6); const k = clamp(G.stT / 1.5, 0, 1); G.y = lerp(ty + 4.6, ty, THREE.MathUtils.smoothstep(k, 0, 1)); G.air = 0.6; G.flail = 0.35; G.crouch = 0; G.face *= 1 - ease(dt, 6);
    if (k >= 1) { G.st = 'go'; lift.visible = false; G.inv = 2; G.vy = -0.1; G.hold = 0.7; G.flail = 0; if (p) { G.y = p.y; G.on = p; G.squash = 0.4; } } return camera_(dt, true);
  }
  if (G.st === 'out') { G.vy -= GRAV * dt; G.y += G.vy * dt; G.spin += dt * 1.3; G.flail = 1; G.air = 1; $('fade').style.opacity = clamp((G.stT - 1.3) / 0.4, 0, 1); if (G.stT > 1.9) { G.oops++; if (LV.cfg.n === Infinity) { save.best = Math.max(save.best, G.floor); store(); } startLevel(G.level); G.fade = 1; } return; }
  if (G.st === 'fall') { G.vy = Math.max(-VMAX, G.vy - GRAV * dt); G.y += G.vy * dt; G.flail = 1; if (G.stT > 0.8) { if (G.hp <= 0) { G.st = 'out'; G.stT = 1.2; caption('再來一次！', 2); say('retry', 5); } else rescue(); } return; }

  const p0 = G.on, belt = p0 && p0.kind === 'belt' ? p0.dir * 2.1 : 0;
  G.vx += (want - G.vx) * ease(dt, p0 ? 14 : 9); G.x = clamp(G.x + (G.vx + belt) * dt, -HALF + 0.35, HALF - 0.35); G.walk = clamp(Math.abs(G.vx) / 3.5, 0, 1); G.step += Math.abs(G.vx) * dt * 3.4;
  if (p0) {
    const crack = p0.kind === 'crack'; if (crack) { if (sq || press) { smash(p0); G.squash = 1; } else if ((p0.t += dt) > 0.7 && !p0.told) { p0.told = 1; caption(bodyMode() ? '蹲下！踩破餅乾！' : '按「踩」！踩破餅乾！', 1.8); } }
    else if (press) { G.on = null; G.vy = 5.4; SFX.hop(); }
    if (G.on === p0 && Math.abs(G.x - p0.x) > p0.w / 2 + 0.12) { G.on = null; G.vy = -0.6; }
    if (G.on && G.on.kind === 'spike' && G.inv <= 0 && hurt('spike')) { G.on = null; if (G.st === 'go') G.vy = 5.6; }
  }
  if (!G.on) {
    G.airT += dt; const y0 = G.y; G.vy = Math.max(-VMAX, G.vy - GRAV * dt); G.y += G.vy * dt;
    if (G.vy <= 0) { let hit = null; for (const p of LV.plats) if (p !== G.skip && !p.broken && !p.turn && y0 >= p.y - 0.02 && G.y <= p.y && Math.abs(G.x - p.x) < p.w / 2 + 0.12 && (!hit || p.y > hit.y)) hit = p; if (hit) land(hit); else if (LV.party && y0 >= 0 && G.y <= 0) return win(); }
  }
  // 天花板：頂到就被壓扁、往下掉一層
  const cy = G.camY + CEIL + G.ceilUp; if (G.st === 'go' && G.y + TALL > cy) {
    const p = G.on; if (p && p.kind === 'crack') smash(p); G.skip = p || G.skip; G.on = null; G.y = Math.min(G.y, cy - TALL); G.vy = Math.min(G.vy, -3); hurt('ceil'); G.squash = 1; if (G.st === 'out') G.vy = -2;
  }
  if (G.st === 'go' && G.y < G.camY + BOTTOM) { G.st = 'fall'; G.stT = 0; G.hp--; G.on = null; hud(); SFX.fall(); say('fall1', 3); }
  camera_(dt, false);
  const low = G.on && (sq || (G.on.kind === 'crack' && btn)); G.crouch += ((low ? 1 : 0) - G.crouch) * ease(dt, 14); G.air += ((G.on ? 0 : 1) - G.air) * ease(dt, G.on ? 10 : 9); G.squash *= 1 - ease(dt, 8); G.flail += ((G.airT > 0.8 || G.inv > 1.2 || (G.on && G.y + TALL > cy - 1.1) ? 1 : 0) - G.flail) * ease(dt, 9);
  G.face += (clamp(G.vx / 2.6, -1, 1) * 1.15 - G.face) * ease(dt, 10); if (G.spinV) { G.spin += dt * 1.5; if (G.spin >= 1) G.spin = G.spinV = 0; }
}
function heal() { if (G.hp < HP) { G.hp++; SFX.heart(); say('heart', 2); hud(); } else SFX.eat(); }
function camera_(dt, still) {                                 // 鏡頭一直往下；小朋友跑得快就跟快一點
  const c = LV.cfg; if (G.hold > 0) { G.hold -= dt; still = true; }
  const v = still ? 0 : (c.v + (c.n === Infinity ? Math.min(1.1, G.floor * 0.012) : 0)) * (1 - 0.1 * Math.min(4, G.oops)); G.scroll += (v - G.scroll) * ease(dt, 3);
  const chase = G.st === 'go' ? Math.max(0, G.camY - 1.6 - G.y) * 1.5 : 0; G.camY -= (G.scroll + Math.min(5.5, chase)) * dt; if (LV.party) G.camY = Math.max(G.camY, 3.1);
  if (G.phase === 'play') G.ceilUp += ((G.hold > 0 && !G.floor || (LV.party && G.camY < 3.2) ? 4 : 0) - G.ceilUp) * ease(dt, 1.5); fill();   // 開場與到底時天花板收上去
}
function win() {
  G.y = 0; G.vy = 0; G.on = null; G.phase = 'win'; G.stT = 0; G.squash = 1; G.spin = G.spinV = 0; G.floor = LV.cfg.n; G.inv = 0; hud(); SFX.land(); SFX.win(); say('win', 5); caption('起司派對！', 3); G.oops = 0;
  save.level = (G.level + 1) % LEVELS.length; store(); for (const s of [-1, 1]) burst(s * 4, 1, 0, 24, CONF, 5.2, 0.075, 2.6);
}
function updateParty(dt) {
  const P = LV.party; if (!P) return; const on = G.phase === 'win'; P.g.visible = G.camY < 26; if (!P.g.visible) return;
  for (const f of P.pals) { const h = Math.max(0, Math.sin(G.t * (on ? 6.5 : 3) + f.t)) * (on ? 0.55 : 0.12); f.m.root.position.y = h; f.m.pose({ crouch: 0, air: on ? h : 0, step: 0, moving: 0, lean: Math.sin(G.t * 2 + f.t) * 0.12, flail: 0, t: G.t + f.t, dance: on || Math.sin(G.t * 0.9 + f.t) > 0 }); }
  for (const g of P.bl) for (const b of g.userData.bl) if (on && G.stT > 1.3) b.position.y += b.userData.v * dt; else b.rotation.z = Math.sin(G.t * 1.4 + b.position.x * 9) * 0.06;
}
function updateWin(dt) {
  const s = G.stT; camera_(dt, true); G.camY += (3.1 - G.camY) * ease(dt, 2); G.ceilUp += (6 - G.ceilUp) * ease(dt, 1.2); G.squash *= 1 - ease(dt, 8); G.crouch *= 1 - ease(dt, 8); G.flail *= 1 - ease(dt, 8); G.vx = 0; G.walk = 0; G.x += (0 - G.x) * ease(dt, 1.6); G.face = Math.sin(s * 3) * 0.35; G.y = Math.max(0, Math.sin(s * 6)) * 0.5; G.air = G.y;
  if (R() < dt * 9) burst((R() - 0.5) * 11, 6.4, -1 + (R() - 0.5) * 3, 1, CONF, 0.6, 0.065, 2.6); if (s > 2.6 && !LV.party.again) { LV.party.again = 1; for (const q of [-1, 1]) burst(q * 4, 1, 0, 18, CONF, 5, 0.075, 2.4); }
  { const k = clamp(1 - s * 2.2, 0, 1); for (const q of [...LV.plats, ...LV.items]) { q.o.visible = k > 0; q.o.scale.setScalar(Math.max(0.01, k)); } }   // 樓板收掉，才看得到派對
  $('fade').style.opacity = clamp((s - 5.4) / 0.5, 0, 1); if (s > 6) { startLevel(save.level); G.fade = 1; say('next', 3); }
}

/* ===================== 擺姿勢與鏡頭 ===================== */
let camX = 0;
function present(dt) {
  const title = G.phase === 'title', win_ = G.phase === 'win'; 
  { const q = G.st === 'go' && G.on ? null : LV.plats.find(p => !p.broken && Math.abs(G.x - p.x) < p.w / 2 + 0.45 && G.y < p.y - 0.12 && G.y + TALL + (G.st === 'lift' ? 1.9 : 0.1) > p.y - 0.7); G.z += ((q || G.st === 'out' ? DZ / 2 + 0.75 : 0) - G.z) * ease(dt, 16); }   // 穿過樓板時從前面繞過去，不要穿模
  hero.position.set(G.x, G.y, G.z); hero.visible = !(G.inv > 0 && G.st === 'go' && G.inv < 1.3 && Math.sin(G.t * 32) > 0.55);
  spinG.rotation.set(0, 0, -G.spin * Math.PI * 2); spinG.position.y = 0.8 - G.squash * 0.16; spinG.scale.set(1 + G.squash * 0.28, 1 - G.squash * 0.3, 1 + G.squash * 0.2); kid.root.rotation.y = Math.PI + G.face;
  kid.pose({ crouch: G.crouch, air: G.air, step: G.step, moving: G.on ? G.walk || 0 : 0, lean: 0, flail: G.flail, t: G.t, dance: win_ || (title && Math.sin(G.t * 0.8) > 0.2) || G.st === 'lift' });
  for (let i = 0; i < BITS; i++) { const b = bits[i]; b.t += dt; if (b.t < b.life) { b.v.y -= (b.life > 1.2 ? 1.6 : 7) * dt; b.p.addScaledVector(b.v, dt); const s = b.s * Math.min(1, (b.life - b.t) * 5); mtx.makeScale(s, s, s); mtx.setPosition(b.p); } else mtx.makeScale(0, 0, 0); bitM.setMatrixAt(i, mtx); } bitM.instanceMatrix.needsUpdate = true;
  const wob = G.st === 'go' && G.on && G.y + TALL > G.camY + CEIL - 1.5 ? Math.sin(G.t * 30) * 0.03 : 0; ceil.position.set(wob, G.camY + CEIL + (G.ceilUp || 0), 0); ceil.visible = !title;
  const b0 = Math.floor((G.camY - 24) / SH); shafts.forEach((s, i) => { const y = (b0 + i + 1) * SH; s.position.y = y; s.visible = !LV.party || y > -0.5; });
  const cy = G.camY; let D = camD, tx = 0, ty = cy - Math.max(0, (camD - DZ / 2) * Math.tan(camera.fov * Math.PI / 360) - 6.1) * (win_ ? 0.3 : 0.85), up = 2.4; if (title) { D = camD * 0.62; tx = camera.aspect > 1 ? -2.7 : 0; ty = LV.y0 + 1.1; up = 0.5; }
  camera.position.set(tx, ty + up, D); camera.lookAt(tx, ty - 0.1, 0);
  sun.target.position.set(0, cy, 0); sun.position.copy(sun.target.position).addScaledVector(sunDir, 30); sky.cloud.position.y = LV.cfg.n === Infinity ? cy - 42 : -9; sky.update(camera, G.t);
}

/* ===================== 操作 ===================== */
const touches = new Map();
addEventListener('pointerdown', e => { if (G.phase === 'title' || e.target.tagName === 'BUTTON') return; const b = $('jump').getBoundingClientRect(), a = b.width > 0 && Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2) < b.width * 0.75; touches.set(e.pointerId, { x0: e.clientX, x: e.clientX, a }); sync(); });
addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (t) { t.x = e.clientX; sync(); } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { touches.delete(e.pointerId); sync(); });
function sync() { G.touchStick = 0; G.touchA = false; for (const t of touches.values()) if (t.a) G.touchA = true; else G.touchStick = clamp((t.x - t.x0) / (Math.min(innerWidth, innerHeight) * 0.12), -1, 1); $('jump').classList.toggle('on', G.touchA); }
function begin(mode) {
  G.mode = mode; KI.opts.swingA = KI.opts.handsUpB = false; $('title').style.display = 'none'; $('hud').style.display = $('hearts').style.display = 'flex'; $('jump').style.display = mode === 'touch' && matchMedia('(pointer:coarse)').matches ? 'flex' : 'none'; G.said = {}; G.oops = 0; startLevel(save.level); say('start', 4);
  try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
}
function toTitle(n) { startLevel(n); Object.assign(G, { phase: 'title', y: LV.y0, on: LV.plats[0], air: 0 }); capT = 0; $('cap').style.opacity = 0; hud(); }
LEVELS.forEach((_, i) => { const b = document.createElement('button'); b.textContent = i === ENDLESS ? '∞' : i + 1; b.setAttribute('aria-label', i === ENDLESS ? '無限樓梯' : '第 ' + (i + 1) + ' 關'); b.onclick = () => { save.level = i; store(); toTitle(i); [...$('lv').children].forEach((e, j) => e.classList.toggle('on', j === i)); }; b.classList.toggle('on', i === save.level); $('lv').append(b); });
$('btnTouch').onclick = () => { initAudio(); begin('touch'); };
$('btnBody').onclick = async () => { initAudio(); $('btnBody').disabled = true; const iv = setInterval(() => $('loading').textContent = IN.camMsg, 200); try { await KI.startCamera($('cam')); $('cam').style.display = 'block'; begin('body'); } catch (e) { $('loading').textContent = '鏡頭打不開，請允許使用鏡頭，或改用手指玩'; } clearInterval(iv); $('btnBody').disabled = false; };
if (!Q.has('demo')) { KI.startRemote(); setInterval(() => { if (IN.room) $('roomCode').textContent = IN.room; }, 500); }

/* ===================== 主迴圈與測試勾子 ===================== */
let last = 0, slow = 0, manual = Q.has('demo');
toTitle(save.level % LEVELS.length);
function tick(dt) { let r = dt; while (r > 1e-4) { const s = Math.min(1 / 60, r); update(s); r -= s; } present(dt); }
function frame(ts) { requestAnimationFrame(frame); if (manual) return; const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; KI.poll(ts); tick(dt); renderer.render(scene, camera);
  slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 2); if (slow > 90 && pr > 0.8) { pr *= 0.8; slow = 0; resize(); if (pr < 1.1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map.dispose(); sun.shadow.map = null; } } }
hero.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = 0.7; }); for (const k in M) if ('envMapIntensity' in M[k]) M[k].envMapIntensity = 0.6;
requestAnimationFrame(frame);
// 自動玩家：lag＝反應慢幾秒、spd＝走多快、err＝瞄歪多少（用來估小朋友的難度）
const bot = { lag: 0, spd: 1, err: 0, on: null, t: 0, e: 0 };
function autoplay(dt) {
  const p = G.on; if (p !== bot.on) { bot.on = p; bot.t = 0; bot.e = (R() - 0.5) * 2 * bot.err; } bot.t += dt; G.touchA = false; G.touchStick = 0; if (bot.t < (p ? bot.lag : 0)) return; let tx;
  if (p) { if (p.kind === 'crack') { G.touchA = Math.floor(G.t * 4) % 2 === 0; return; } const ns = LV.plats.filter(q => q.row === p.row + 1 && q.main).sort((a, b) => Math.abs(a.x - G.x) - Math.abs(b.x - G.x)), n = ns[0]; let s = n ? Math.sign(n.x - p.x) || 1 : 1; if (!n && Math.abs(p.x + s * p.w / 2) > HALF - 0.6) s = -s; if (Math.abs(p.x + s * (p.w / 2 + 0.3)) > HALF - 0.35) s = -s; tx = p.kind === 'flip' ? G.x : p.x + s * (p.w / 2 + 0.7); }
  else { const n = LV.plats.filter(q => q.main && q.y < G.y - 0.1 && q !== G.skip).sort((a, b) => b.y - a.y)[0]; tx = n ? clamp(G.x, n.x - n.w / 2 + 0.6, n.x + n.w / 2 - 0.6) + bot.e : 0; if (n && n.kind === 'spring' && G.vy > -3 && G.airT > 0.05) { const m = LV.plats.find(q => q.main && q.row === n.row + 1); if (m) tx = n.x + (Math.sign(m.x - n.x) || 1) * (n.w / 2 + 0.7); } }
  G.touchStick = clamp((tx - G.x) * 2, -1, 1) * bot.spd;
}
window.__start = (n, o = 0) => { $('title').style.display = 'none'; $('hud').style.display = $('hearts').style.display = 'flex'; G.oops = o; G.said = {}; startLevel(n); };
window.__step = (ms, auto, fn) => { manual = true; for (let i = 0; i < ms / (1000 / 60); i++) { if (auto) autoplay(1 / 60); if (fn) fn(G); update(1 / 60); } present(1 / 60); };
window.__state = () => ({ phase: G.phase, st: G.st, level: G.level, x: +G.x.toFixed(2), y: +G.y.toFixed(2), cam: +G.camY.toFixed(2), hp: G.hp, floor: G.floor, on: G.on && G.on.kind, oops: G.oops, plats: LV.plats.length, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
Object.assign(window, { __G: G, __LV: LV, __bot: bot, __render: () => { present(0.001); renderer.render(scene, camera); }, __hurt: hurt, __ready: Promise.all(texReady) });
let iconP = null;
window.__iconFrame = k => {                                    // 選單動態圖示：小朋友在彈簧墊上彈，透明背景一格
  manual = true; scene.children.forEach(o => { if (!o.isLight && o !== hero && o !== sun.target && o !== iconP) o.visible = false; });
  if (!iconP) { iconP = new THREE.Group(); const a = makeSpring(2.8), b = makePlatform({ w: 2.8, l: DZ, bar: 'yellow' }); a.position.set(0, 0, 0); b.position.set(1.5, -1.75, -0.2); b.name = 'b'; iconP.add(a, b); scene.add(iconP); }
  const u = Math.sin(k * Math.PI), q = Math.max(0, 1 - Math.min(k, 1 - k) * 9) * 0.42; iconP.children[0].getObjectByName('top').position.y = -q * 0.6; iconP.children[0].getObjectByName('coil').scale.y = 1 - q;
  hero.visible = true; lift.visible = false; hero.position.set(0, u * 1.35 - q * 0.6, 0.1); spinG.rotation.set(0, 0, 0); spinG.position.y = 0.8 - q * 0.3; spinG.scale.set(1 + q * 0.4, 1 - q * 0.45, 1 + q * 0.3); kid.root.rotation.y = Math.PI + Math.sin(k * 6.2832) * 0.5;
  kid.pose({ crouch: q, air: u * 0.6, step: 0, moving: 0, lean: 0, flail: 0, t: 5 + Math.sin(k * 6.2832) * 0.12, dance: u > 0.35 });
  camera.fov = 30; camera.position.set(0.5, 2.4, 11.5); camera.lookAt(0.5, 0.72, 0); camera.updateProjectionMatrix(); renderer.toneMappingExposure = 1.3; sun.position.set(-8, 16, 12); sun.target.position.set(0, 0, 0); renderer.setClearColor(0, 0); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png');
};
