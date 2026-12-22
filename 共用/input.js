/* 共用輸入層（2026-12 起的新遊戲使用）
 * 把「骨架偵測／藍牙手把／另一支手機當遙控器／鍵盤／畫面按鈕」統一成同一包狀態，遊戲只讀 KidInput.state：
 *   bodyX      0~1 身體左右位置（已濾波、已鏡像）；沒看到人是 null
 *   stick      -1~1 搖桿／方向鍵／傾斜（左右）
 *   stickY     -1~1 搖桿／方向鍵（上下，往上是 +1）
 *   handY      0~1 手舉多高（0＝垂在腰邊、0.5＝胸口、1＝舉過頭；取比較高的那隻手）；看不到手是 null
 *   squat      正在蹲（遲滯防抖；追蹤丟失會變 false，要分辨「站起來」和「丟失」請一起看 poseSeen）
 *   held.A/B   目前按著
 *   pressed.A/B 這一幀剛按下（遊戲讀完呼叫 consume() 清掉）
 *   shoulderW  肩寬佔畫面比例（護眼用）
 *   btnDevice  有沒有接上實體按鈕來源（手把或遙控手機）
 * 影像只在本機處理，不上傳。遙控手機走 PeerJS，只傳按鍵訊號。
 */
(function () {
  'use strict';
  const PEER_PREFIX = 'inputlab-7f3k-';

  class OneEuro {
    constructor(minCut, beta) { this.minCut = minCut; this.beta = beta; this.x = null; this.dx = 0; this.t = 0; }
    static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
    reset() { this.x = null; }
    f(v, tMs) {
      if (this.x == null) { this.x = v; this.t = tMs; return v; }
      const dt = Math.max(1e-3, (tMs - this.t) / 1000); this.t = tMs;
      const dx = (v - this.x) / dt;
      this.dx += (dx - this.dx) * OneEuro.a(1, dt);
      this.x += (v - this.x) * OneEuro.a(this.minCut + this.beta * Math.abs(this.dx) * 100, dt);
      return this.x;
    }
  }

  const st = {
    bodyX: null, handY: null, squat: false, stick: 0, stickY: 0, held: { A: false, B: false }, pressed: { A: false, B: false },
    shoulderW: 0, poseSeen: false, pad: '', remote: false, room: '', camMsg: '', btnDevice: false, cameraOn: false,
  };
  const opts = { swingA: true, handsUpB: true };   // 沒有實體按鈕時的身體替代：甩手＝A、雙手高舉＝B
  const raw = {
    key: { A: false, B: false, L: false, R: false, U: false, D: false }, rem: { A: false, B: false, L: false, R: false, U: false, D: false },
    virt: { A: false, B: false, L: false, R: false, U: false, D: false }, pad: { A: false, B: false, x: 0, y: 0 },
    tilt: 0, tiltT: 0, pulse: { A: false, B: false },
  };
  let prev = { A: false, B: false };

  const keyMap = c => ({ Space: 'A', KeyZ: 'A', KeyX: 'B', ShiftLeft: 'B', ShiftRight: 'B', ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', KeyW: 'U', KeyS: 'D', KeyA: 'L', KeyD: 'R' }[c]);
  addEventListener('keydown', e => { const k = keyMap(e.code); if (k) { raw.key[k] = true; e.preventDefault(); } });
  addEventListener('keyup', e => { const k = keyMap(e.code); if (k) raw.key[k] = false; });

  function pollGamepad() {
    raw.pad.A = raw.pad.B = false; raw.pad.x = 0; raw.pad.y = 0; st.pad = '';
    const pads = (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      st.pad = p.id.slice(0, 28);
      const b = i => p.buttons[i] && p.buttons[i].pressed;
      // 標準配置 0=下 1=右 2=左 3=上；肩鍵也算，小手怎麼抓都按得到
      if (b(0) || b(3) || b(5) || b(7)) raw.pad.A = true;
      if (b(1) || b(2) || b(4) || b(6)) raw.pad.B = true;
      let x = Math.abs(p.axes[0] || 0) > 0.25 ? p.axes[0] : 0;
      if (b(14)) x = -1; if (b(15)) x = 1;
      if (x) raw.pad.x = x;
      let y = Math.abs(p.axes[1] || 0) > 0.25 ? -p.axes[1] : 0;
      if (b(12)) y = 1; if (b(13)) y = -1;
      if (y) raw.pad.y = y;
    }
  }

  /* ---- 遙控手機接收端 ---- */
  function startRemote() {
    if (typeof Peer === 'undefined' || st.room) return;
    st.room = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
    let peer;
    try { peer = new Peer(PEER_PREFIX + st.room); } catch (e) { st.room = ''; return; }
    peer.on('connection', conn => {
      st.remote = true;
      conn.on('data', m => {
        if (!m) return;
        if (m.t === 'd') raw.rem[m.b] = true;
        else if (m.t === 'u') raw.rem[m.b] = false;
        else if (m.t === 'shake') raw.pulse.A = true;
        else if (m.t === 'tilt') { raw.tilt = m.v; raw.tiltT = performance.now(); }
        else if (m.t === 'ping') conn.send({ t: 'pong', id: m.id });
      });
      conn.on('close', () => { st.remote = false; raw.rem = { A: false, B: false, L: false, R: false, U: false, D: false }; });
    });
    peer.on('error', () => {});
  }

  /* ---- 骨架偵測：full 模型、0.3 閾值、智慧變焦、丟失重置（與遊戲10 同一套）---- */
  let video = null, landmarker = null, lastVideoTime = -1, lastSeen = 0, zoomBox = null;
  let zoomCanvas = null, zoomCtx = null;
  const fX = new OneEuro(1.0, 0.03), fH = new OneEuro(1.2, 0.03);
  const wristHist = []; let swingLock = 0, upSince = 0, upArmed = true, lastPollT = 0;
  const SWING_SPEED = 2.4, SWING_COOL = 0.45;

  // 蹲下判定（與遊戲3／6 同一套門檻）：看得到腿用「大腿長÷軀幹長」，看不到腿改看肩膀掉多少
  let standBaseY = 0;
  function squatStep(lm) {
    const v = i => lm[i].visibility ?? 1, sY = (lm[11].y + lm[12].y) / 2, sw = Math.abs(lm[11].x - lm[12].x);
    const hipY = (lm[23].y + lm[24].y) / 2, kneeY = (lm[25].y + lm[26].y) / 2;
    // 基準線：往上立刻跟、往下慢慢跟；蹲著的時候幾乎不動，否則蹲久了會被誤判成站起來
    if (!standBaseY) standBaseY = sY; else standBaseY += (sY - standBaseY) * (sY < standBaseY ? 0.5 : st.squat ? 0.0015 : 0.02);
    if (Math.min(v(23), v(24), v(25), v(26)) > 0.55) {
      const ratio = (kneeY - hipY) / Math.max(0.02, hipY - sY);
      st.squat = st.squat ? ratio <= 0.72 : ratio < 0.48;
    } else {
      const drop = sY - standBaseY, band = sw * 0.6;
      st.squat = st.squat ? drop >= band * 0.55 : drop > band;
    }
  }

  async function startCamera(videoEl) {
    video = videoEl;
    st.camMsg = '正在啟動鏡頭…';
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream; await new Promise(r => video.onloadedmetadata = r); await video.play();
    st.camMsg = '正在載入 AI 模型…（第一次會久一點）';
    const { PoseLandmarker, FilesetResolver } = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14');
    const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task', delegate: 'GPU' },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3, minTrackingConfidence: 0.3,
    });
    zoomCanvas = document.createElement('canvas'); zoomCtx = zoomCanvas.getContext('2d');
    st.camMsg = ''; st.cameraOn = true;
  }

  function track(nowT) {
    if (!landmarker) return;
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
      if (zoomBox && nowT - lastSeen > 1200) zoomBox = null;
      const zb = zoomBox; let result = null;
      try {
        if (zb) { zoomCanvas.width = vw; zoomCanvas.height = vh; zoomCtx.drawImage(video, zb.x * vw, zb.y * vh, zb.w * vw, zb.h * vh, 0, 0, vw, vh); result = landmarker.detectForVideo(zoomCanvas, nowT); }
        else result = landmarker.detectForVideo(video, nowT);
      } catch (e) {}
      const lm = result && result.landmarks && result.landmarks[0];
      if (lm) {
        lastSeen = nowT;
        if (zb) for (const p of lm) { p.x = zb.x + p.x * zb.w; p.y = zb.y + p.y * zb.h; }
        let minX = 1, minY = 1, maxX = 0, maxY = 0;
        for (const p of lm) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
        const s = Math.min(1, Math.max(0.45, Math.max(maxX - minX, maxY - minY) * 2.4));
        const bx = Math.min(1 - s, Math.max(0, (minX + maxX) / 2 - s / 2)), by = Math.min(1 - s, Math.max(0, (minY + maxY) / 2 - s / 2));
        if (!zoomBox) zoomBox = { x: bx, y: by, w: s, h: s };
        else { zoomBox.x += (bx - zoomBox.x) * 0.12; zoomBox.y += (by - zoomBox.y) * 0.12; zoomBox.w += (s - zoomBox.w) * 0.12; zoomBox.h += (s - zoomBox.h) * 0.12; }

        const vis = i => (lm[i].visibility ?? 1) >= 0.5;
        const cx = 1 - (lm[11].x + lm[12].x) / 2;
        st.shoulderW = Math.abs(lm[11].x - lm[12].x);
        st.bodyX = fX.f(Math.max(0, Math.min(1, (cx - 0.2) / 0.6)), nowT);   // 站在畫面中間六成就能走完全場
        const sy = (lm[11].y + lm[12].y) / 2, sw = st.shoulderW;

        squatStep(lm);

        // 手的高度：比較高的那隻手腕相對肩線的位置（以肩寬為單位），腰邊 0 → 舉過頭 1
        let hv = null;
        if (sw > 0.02) for (const i of [15, 16]) if (vis(i)) { const v = (sy - lm[i].y) / sw; if (hv == null || v > hv) hv = v; }
        if (hv != null) st.handY = fH.f(Math.max(0, Math.min(1, (hv + 1.2) / 2.2)), nowT); else { st.handY = null; fH.reset(); }

        // 雙手高舉（兩腕都高過肩線）維持 0.25 秒＝B；放下才能再觸發
        const up = vis(15) && vis(16) && sw > 0.02 && (sy - lm[15].y) / sw > 0.45 && (sy - lm[16].y) / sw > 0.45;
        if (up) { if (!upSince) upSince = nowT; if (upArmed && nowT - upSince > 250) { upArmed = false; if (opts.handsUpB && !st.btnDevice) raw.pulse.B = true; } }
        else { upSince = 0; if (!vis(15) || !vis(16) || ((sy - lm[15].y) / sw < 0.1 && (sy - lm[16].y) / sw < 0.1)) upArmed = true; }

        // 甩手：單手手腕上升速度尖峰（時間性偵測）＝A
        wristHist.push({ t: nowT, l: vis(15) ? lm[15].y : null, r: vis(16) ? lm[16].y : null, sy });
        while (wristHist.length > 8) wristHist.shift();
        const o = wristHist[0], n = wristHist[wristHist.length - 1];
        if (wristHist.length >= 3 && sw > 0.02 && swingLock <= 0 && !up) {
          const dt = (n.t - o.t) / 1000; let best = 0;
          if (dt > 0.03) for (const k of ['l', 'r']) {
            if (o[k] == null || n[k] == null) continue;
            const sp = (o[k] - n[k]) / sw / dt;
            if ((n.sy - n[k]) / sw > -0.35 && sp > best) best = sp;
          }
          if (best > SWING_SPEED) { swingLock = SWING_COOL; wristHist.length = 0; if (opts.swingA) raw.pulse.A = true; }
        }
      }
    }
    if (nowT - lastSeen > 700) { st.bodyX = null; st.handY = null; st.squat = false; fX.reset(); fH.reset(); wristHist.length = 0; upSince = 0; upArmed = true; }
    if (nowT - lastSeen > 2000) standBaseY = 0;
    st.poseSeen = st.bodyX != null;
  }

  function poll(nowT) {
    const dt = lastPollT ? (nowT - lastPollT) / 1000 : 0; lastPollT = nowT;
    if (swingLock > 0) swingLock -= dt;
    track(nowT); pollGamepad();
    st.btnDevice = !!st.pad || st.remote;
    const A = raw.key.A || raw.rem.A || raw.pad.A || raw.virt.A, B = raw.key.B || raw.rem.B || raw.pad.B || raw.virt.B;
    if ((A && !prev.A) || raw.pulse.A) st.pressed.A = true;
    if ((B && !prev.B) || raw.pulse.B) st.pressed.B = true;
    raw.pulse.A = raw.pulse.B = false;
    st.held.A = A; st.held.B = B; prev = { A, B };
    let s = raw.pad.x;
    if (!s) s = ((raw.key.R || raw.rem.R || raw.virt.R) ? 1 : 0) - ((raw.key.L || raw.rem.L || raw.virt.L) ? 1 : 0);
    if (!s && nowT - raw.tiltT < 300 && Math.abs(raw.tilt) > 0.25) s = raw.tilt;
    st.stick = s;
    st.stickY = raw.pad.y || (((raw.key.U || raw.rem.U || raw.virt.U) ? 1 : 0) - ((raw.key.D || raw.rem.D || raw.virt.D) ? 1 : 0));
  }

  window.KidInput = {
    state: st, opts, startCamera, startRemote, poll,
    consume() { st.pressed.A = st.pressed.B = false; },
    virt(name, on) { raw.virt[name] = !!on; },      // 畫面按鈕與自動測試用
    squatStep,                                       // 測試用：餵假骨架
    pulse(name) { raw.pulse[name] = true; },
  };
})();
