# 離線雕塑：用距離場（SDF）做平滑融合、挖洞，再轉成網格並烘焙接縫陰影 → pic/opt/models.bin
# 用法：在遊戲資料夾執行 python tools/sculpt.py
import numpy as np, json, struct
from scipy.ndimage import map_coordinates, gaussian_filter
def surface_nets(vol, step):      # 等值面 → 網格（每個跨面格子一個頂點，每條跨面邊一個四邊形）
    ins = vol < 0; X, Y, Z = np.array(vol.shape) - 1; acc = np.zeros((X, Y, Z, 3)); cnt = np.zeros((X, Y, Z)); cor = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    at = lambda c, A: A[c[0]:X + c[0], c[1]:Y + c[1], c[2]:Z + c[2]]
    for c in cor:
        for ax in range(3):
            if c[ax]: continue
            e = list(c); e[ax] = 1; va, vb = at(c, vol), at(e, vol); m = at(c, ins) != at(e, ins); t = np.where(m, va / np.where(m, va - vb, 1), 0)
            for k in range(3): acc[..., k] += m * (c[k] + (t if k == ax else 0))
            cnt += m
    act = cnt > 0; idx = -np.ones(act.shape, int); idx[act] = np.arange(act.sum()); v = (np.argwhere(act) + acc[act] / cnt[act][:, None]) * step; T = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3; lo = [slice(None)] * 3; hi = [slice(None)] * 3; lo[ax] = slice(0, -1); hi[ax] = slice(1, None); g = np.argwhere(ins[tuple(lo)] != ins[tuple(hi)]); g = g[(g[:, u] > 0) & (g[:, w] > 0) & (g[:, u] < act.shape[u]) & (g[:, w] < act.shape[w])]
        fl = ins[tuple(g.T)]; q = []
        for du, dw in ((1, 1), (0, 1), (0, 0), (1, 0)): h = g.copy(); h[:, u] -= du; h[:, w] -= dw; q.append(idx[tuple(h.T)])
        q = np.stack(q, 1); q[~fl] = q[~fl][:, ::-1]; T += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return v, np.concatenate(T)
rng = np.random.default_rng(12)
N3 = [gaussian_filter(rng.standard_normal((64,)*3), 1.6, mode='wrap') for _ in range(3)]
N3 = [n / np.abs(n).max() for n in N3]
def noise(p, f, i=0): return map_coordinates(N3[i], [(p[..., k] * f * 6 + 31.7 * (k + 1)) % 64 for k in range(3)], order=1, mode='wrap')
def V(*a): return np.array(a, float)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(p, c, r, e=2.):
    q = np.abs((p - V(*c)) / V(*r)) + 1e-9; return ((q ** e).sum(-1) ** (1 / e) - 1) * min(r)
def cap(p, a, b, ra, rb):
    a, b = V(*a), V(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def mirror(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def lin(c): c = np.array(c) / 255.; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mix(a, b, t): return a + (b - a) * np.clip(t, 0, 1)[..., None]
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------- 老鼠 ----------
def head(p):
    m = mirror(p); y = (p[..., 1] - .30) / .315; q = p.copy(); w = 1 - .10 * y - .03 * y * y; q[..., 0] /= w; q[..., 2] /= w
    d = ell(q, (0, .30, 0), (.342, .312, .305), 2.7)
    ear = ell(m, (.375, .635, .02), (.212, .222, .080), 2.35); ear = smax(ear, -ell(m, (.385, .635, -.088), (.165, .175, .085)), .035)
    d = smin(d, ear, .055); d = smin(d, ell(p, (0, .195, -.285), (.165, .118, .165)), .085); d = smin(d, ell(m, (.17, .17, -.2), (.13, .11, .12)), .08)   # 口鼻、臉頰
    return smax(d, -ell(m, (.155, .345, -.335), (.072, .085, .05)), .03)                                                                          # 眼窩
def torso(p):
    y = (p[..., 1] - .335) / .34; q = p.copy(); w = 1 - .20 * y; q[..., 0] /= w; q[..., 2] /= w; m = mirror(p)
    d = ell(q, (0, .335, 0), (.318, .335, .272), 2.55); d = smin(d, ell(m, (.235, .52, 0), (.095, .085, .10)), .11); d = smin(d, ell(m, (.15, .10, .02), (.15, .12, .17)), .10)
    return d + noise(p, 1.1) * .006
def scarf(p):
    a = np.arctan2(p[..., 2], p[..., 0]); r = np.hypot(p[..., 0], p[..., 2] * 1.06); d = None
    for R, y0, rad, ph in ((.238, .640, .058, 0.), (.250, .702, .052, 2.1)):
        yy = p[..., 1] - y0 - .014 * np.sin(a * 2 + ph); rr = r - R - .008 * np.sin(a * 5 + ph)
        t = np.hypot(rr / 1.12, yy) - rad * (1 + .10 * np.sin(a * 7 + yy * 45 + ph)); d = t if d is None else smin(d, t, .012)
    d = smin(d, ell(p, (-.075, .655, .262), (.082, .078, .058), 2.3), .02)
    return d + .0035 * np.sin(a * 34 + p[..., 1] * 90)
def arm(p):       # 肩膀在原點、往下垂；末端是手
    d = cap(p, (0, 0, 0), (0, -.22, -.01), .082, .066); h = smin(cap(p, (0, -.255, -.01), (0, -.315, -.02), .044, .046), cap(p, (.03, -.29, -.02), (.062, -.325, -.05), .020, .017), .02)
    for x in (-.032, 0, .032): h = smin(h, cap(p, (x * .8, -.32, -.02), (x * 1.25, -.385, -.03), .019, .015), .014)
    return smin(d, h, .012)
def leg(p):
    d = cap(p, (0, .05, 0), (0, -.045, 0), .105, .088); f = ell(p, (0, -.088, -.05), (.080, .042, .135), 2.3)
    for x in (-.045, 0, .045): f = smin(f, cap(p, (x, -.092, -.14), (x * 1.2, -.095, -.195), .026, .021), .016)
    return smin(d, f, .02)
def rest(p):      # 組合姿勢：只給陰影烘焙用
    d = np.minimum(head(p - V(0, .665, -.02)), np.minimum(torso(p), scarf(p))); m = mirror(p); return np.minimum(d, arm(m - V(.25, .53, 0)))

FUR, PINK, EAR, RED = lin((236, 229, 220)), lin((226, 146, 134)), lin((236, 172, 160)), lin((196, 14, 24))
def c_head(p, n):
    m = mirror(p); c = np.tile(FUR, (len(p), 1)); e = ell(m, (.385, .635, -.06), (.158, .168, .09)); c = mix(c, EAR, ss(-e, -.004, .022) * (n[:, 2] < .25)); return mix(c, lin((240, 170, 160)), .75 * ss(-np.linalg.norm((m - V(.235, .205, -.25)) / V(1.15, .8, 1), axis=1), -.075, -.03))
def c_arm(p, n): return mix(np.tile(FUR, (len(p), 1)), PINK, ss(-p[:, 1], .238, .252))
def c_leg(p, n): return mix(np.tile(FUR, (len(p), 1)), PINK, np.maximum(ss(-p[:, 1], .062, .075), ss(-p[:, 2], .085, .10)))

# ---------- 起司輪的一半（軸＝Y，外側面朝 +Y）----------
R0, HW, BW = .80, .36, .175
holes = [(.40, .3, .105), (.52, 1.15, .07), (.36, 1.9, .06), (.56, 2.35, .115), (.43, 3.1, .075), (.60, 3.6, .06), (.40, 4.0, .10), (.58, 4.65, .085), (.36, 5.1, .055), (.55, 5.55, .10), (.66, .75, .05), (.67, 2.9, .05), (.66, 5.1, .045), (.30, 2.65, .04), (.31, 4.55, .04), (.68, 1.7, .055)]
hp = [(r * np.cos(a), HW + .028, r * np.sin(a), s) for r, a, s in holes] + [(.835 * np.cos(a), y, .835 * np.sin(a), s) for a, y, s in ((.9, .27, .055), (2.2, .29, .045), (3.5, .26, .06), (4.6, .28, .045), (5.7, .27, .055))]
def cheese_h(p): return np.min([np.sqrt(((p - V(x, y, z)) ** 2 * V(1, 1.25, 1)).sum(-1)) - s for x, y, z, s in hp], 0)
def cheese(p):
    r = np.hypot(p[..., 0], p[..., 2]); top = HW + .022 * (1 - (r / R0) ** 2); rd = .125; qx = r - (R0 - rd); mid = (top + BW) / 2; qy = np.abs(p[..., 1] - mid) - ((top - BW) / 2 - np.where(p[..., 1] > mid, rd, .035)); 
    rr = np.where(p[..., 1] > mid, rd, .035); qx = r - (R0 - rr); d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rr
    d = d + noise(p, .85) * .013 + noise(p, 2.4, 1) * .0055 + noise(p, 5.5, 2) * .0018
    return smax(d, -cheese_h(p), .026)
def c_cheese(p, n):
    r = np.hypot(p[:, 0], p[:, 2]); c = np.tile(lin((233, 172, 54)), (len(p), 1)); c = mix(c, lin((247, 200, 92)), .6 * ss(noise(p, 1.3, 1), .0, .5)); t = noise(p, 1.0, 2) + .45 * noise(p, 3.2)
    c = mix(c, lin((176, 92, 24)), .92 * ss(t, .02, .50)); c = mix(c, lin((190, 104, 28)), .75 * ss(r, .69, .79) * ss(p[:, 1], .24, .33)); h = cheese_h(p)
    c = mix(c, lin((190, 100, 26)), ss(-h, -.030, .0)); return mix(c, lin((128, 44, 20)), ss(-h, .004, .035) * .92)
# ---------- 三角起司 ----------
wh = [(-.02, .02, .11, .055), (.09, -.09, .11, .07), (-.12, -.01, .11, .038), (.10, .07, .11, .04), (.0, -.02, -.11, .06), (.1, .06, -.11, .055), (-.1, .02, -.11, .035), (.185, .02, .03, .06), (.17, -.09, -.05, .045)]
def wedge_h(p): return np.min([np.linalg.norm(p - V(x, y, z), axis=-1) - s for x, y, z, s in wh], 0)
def wedge(p):
    q = p + V(.25, 0, 0); a = .43; r = np.hypot(q[..., 0], q[..., 1]); y = np.abs(q[..., 1]); d = smax(smax(r - .44, y * np.cos(a) - q[..., 0] * np.sin(a), .03), np.abs(p[..., 2]) - .115, .03); return smax(d + noise(p, 2) * .004, -wedge_h(p), .016)
def c_wedge(p, n):
    c = mix(np.tile(lin((247, 196, 62)), (len(p), 1)), lin((222, 150, 34)), ss(np.hypot(p[:, 0] + .25, p[:, 1]), .395, .425)); return mix(c, lin((190, 104, 22)), ss(-wedge_h(p), -.006, .02))

# ---------- 終點起司塔（三層，鮮奶油往下滴）----------
TIER = [(3.1, 0., .95, 13), (2.25, .95, .85, 10), (1.45, 1.80, .80, 7)]
tr = np.random.default_rng(5)
TH = [((i + tr.random() * .6) / n * 6.283, y + .46 + tr.random() * (h - .72), R, .10 + tr.random() * .13) for R, y, h, n in TIER for i in range(n)]
def tower_h(p): return np.min([np.sqrt((p[..., 0] - R * np.sin(a)) ** 2 + (p[..., 1] - y) ** 2 + (p[..., 2] - R * np.cos(a)) ** 2) - s for a, y, R, s in TH], 0)
def cyl(p, R, y0, y1, k): d = np.hypot(p[..., 0], p[..., 2]) - R + k; q = np.abs(p[..., 1] - (y0 + y1) / 2) - (y1 - y0) / 2 + k; return np.hypot(np.maximum(d, 0), np.maximum(q, 0)) + np.minimum(np.maximum(d, q), 0) - k
def tcheese(p): return smax(np.min([cyl(p, R, y - .1, y + h, .1) for R, y, h, n in TIER], 0) + noise(p, .28) * .02 + noise(p, .9, 1) * .008, -tower_h(p), .04)
def cream(p):
    a = np.arctan2(p[..., 0], p[..., 2]); r = np.hypot(p[..., 0], p[..., 2]); o = None
    for i, (R, y, h, n) in enumerate(TIER):
        w = .5 + .5 * np.sin(a * (n + 4) + i); w = w ** 2 * (.55 + .45 * np.sin(a * 3 + i * 2)); lo = .06 + .24 * w; yy = p[..., 1] - (y + h) + .02
        t = np.hypot(r - R, np.where(yy > 0, yy, np.maximum(-yy - lo, 0))) - (.085 + .012 * np.sin(a * (n + 4) * 3)); o = t if o is None else np.minimum(o, t)
    return o
def tower(p): return smin(tcheese(p), cream(p), .02)
def c_tower(p, n):
    c = mix(np.tile(lin((238, 178, 56)), (len(p), 1)), lin((186, 104, 30)), .8 * ss(noise(p, .3, 2) + .4 * noise(p, .9), .05, .6)); h = tower_h(p); c = mix(c, lin((150, 66, 24)), ss(-h, -.01, .08)); return mix(c, lin((248, 240, 226)), ss(tcheese(p) - cream(p), -.004, .012))
def build(name, f, cf, lo, hi, step, ao=None, off=(0, 0, 0), aos=1.):
    lo, hi = V(*lo), V(*hi); ax = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1); vol = f(g)
    v, t = surface_nets(vol, step); v = v + lo; e = 1e-3
    grad = lambda q: np.stack([f(q + V(*(e if i == k else 0 for i in range(3)))) - f(q - V(*(e if i == k else 0 for i in range(3)))) for k in range(3)], -1)
    for _ in range(2): n = grad(v); L = np.linalg.norm(n, axis=1, keepdims=True); v = v - np.clip(f(v)[:, None] / np.maximum(L / (2 * e), .3), -step, step) * n / np.maximum(L, 1e-9)
    n = grad(v); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (np.einsum('ij,ij->i', fn, n[t[:, 0]]) > 0).mean() < .5: t = t[:, ::-1]
    A = ao or f; o = V(*off); k = np.zeros(len(v)); W = 0
    for h, w in ((.025, 1), (.055, 1), (.11, .9), (.2, .7)): k += w * np.clip(A(v + o + n * h) / h, 0, 1); W += w
    k = k / W; k = 1 - aos * (1 - np.clip(k * 1.06, 0, 1)); c = cf(v, n) if callable(cf) else np.tile(cf, (len(v), 1)); tint = 1 - (1 - k)[:, None] * V(.80, .92, 1.)      # 陰影偏暖
    c = np.clip(c * tint, 0, 1); print(name, len(v), 'v', len(t), 't'); assert len(v) < 65536; return name, v, n, c, t
parts = [
  build('head', head, c_head, (-.66, -.06, -.52), (.66, .92, .36), .021, rest, (0, .665, -.02)), build('torso', torso, FUR, (-.42, -.04, -.36), (.42, .74, .36), .022, rest),
  build('scarf', scarf, V(1, 1, 1), (-.36, .54, -.36), (.36, .80, .40), .0165, rest, aos=.8), build('arm', arm, c_arm, (-.12, -.43, -.12), (.12, .11, .12), .013), build('leg', leg, c_leg, (-.13, -.16, -.25), (.13, .18, .13), .014),
  build('cheese', cheese, c_cheese, (-.86, .13, -.86), (.86, .43, .86), .0185, aos=.75), build('wedge', wedge, c_wedge, (-.3, -.24, -.16), (.25, .24, .16), .024),
  build('tower', tower, c_tower, (-3.35, -.02, -3.35), (3.35, 2.78, 3.35), .062, aos=.8)]
head_, blob = [], b''
for name, v, n, c, t in parts:
    s = np.abs(v).max(); d = dict(n=name, v=len(v), t=len(t), s=float(s), o=len(blob)); a = [np.round(v / s * 32767).astype('<i2').tobytes(), np.round(n * 127).astype('i1').tobytes(), np.round(np.sqrt(c) * 255).astype('u1').tobytes(), t.astype('<u2').tobytes()]
    for x in a: blob += x + b'\0' * (-len(x) % 4)
    head_.append(d)
h = json.dumps(head_).encode(); h += b' ' * (-len(h) % 4); open('pic/opt/models.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print(len(blob) // 1024, 'KB')
