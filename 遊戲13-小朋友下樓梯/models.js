// 讀取 tools/sculpt.py 雕好的模型（位置 int16、法線 int8、顏色 sqrt 編碼 uint8）
import * as THREE from 'three';
export const GEO = {};
for (const file of ['pic/opt/models.bin?v=2', 'pic/opt/kid.bin?v=1']) {
const buf = await (await fetch(file)).arrayBuffer(), hl = new DataView(buf).getUint32(0, true), base = 4 + hl;
for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)))) {
  let o = base + m.o; const take = (T, n) => { const a = new T(buf, o, n); o += Math.ceil(n * T.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const p = Float32Array.from(take(Int16Array, m.v * 3), x => x / 32767 * m.s), n = take(Int8Array, m.v * 3), c = Float32Array.from(take(Uint8Array, m.v * 3), x => (x / 255) ** 2), t = take(Uint16Array, m.t * 3), g = new THREE.BufferGeometry();
  const uv = new Float32Array(m.v * 2); for (let i = 0; i < m.v; i++) { uv[i * 2] = p[i * 3] * 1.7; uv[i * 2 + 1] = p[i * 3 + 2] * 1.7 + p[i * 3 + 1]; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, x => x / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(t, 1)); GEO[m.n] = g;
}
}
