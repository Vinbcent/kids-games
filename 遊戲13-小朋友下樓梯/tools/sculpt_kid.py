# 離線雕塑小朋友（雕塑引擎與遊戲12 tools/sculpt.py 相同）→ pic/opt/kid.bin
# 用法：在遊戲資料夾執行 python tools/sculpt_kid.py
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
# ---------- 小朋友（原創角色；原點與骨架跟老鼠相同，面向 -Z）----------
SKIN, HAIR, DENIM, RED, WHITE, BOOT = [lin(x) for x in ((246, 196, 160), (44, 30, 26), (52, 100, 168), (222, 84, 52), (248, 242, 230), (246, 182, 28))]
HC = (0, .325, 0)
def skull(p): 
    y = (p[..., 1] - .325) / .31; q = p.copy(); w = 1 - .03 * y; q[..., 0] /= w; d = ell(q, HC, (.338, .312, .305), 2.35)
    return smin(d, ell(mirror(p), (.15, .19, -.16), (.135, .115, .135)), .08)
def head(p):
    m = mirror(p); ear = ell(m, (.345, .285, .02), (.055, .078, .05)); ear = smax(ear, -ell(m, (.375, .285, -.035), (.028, .046, .03)), .018)
    return smin(smin(skull(p), ear, .02), ell(p, (0, .235, -.312), (.036, .030, .032)), .022)
def c_head(p, n):
    m = mirror(p); c = np.tile(SKIN, (len(p), 1)); c = mix(c, lin((240, 128, 108)), .62 * (1 - ss(np.linalg.norm((m - V(.205, .195, -.24)) / V(1, .8, 1), axis=1), .03, .095)))
    return mix(c, lin((240, 150, 120)), .35 * (1 - ss(np.linalg.norm(p - V(0, .235, -.34), axis=1), .015, .05)))
LOCK = [((-.04, .58, -.20), (-.225, .425, -.275)), ((.02, .61, -.23), (-.125, .430, -.325)), ((.05, .61, -.23), (-.02, .425, -.340)), ((.08, .61, -.22), (.095, .432, -.332)), ((.12, .59, -.2), (.20, .430, -.29))]
def hair(p):
    a = np.arctan2(p[..., 0], p[..., 2]); d = ell(p, (0, .345, .015), (.378, .352, .345), 2.3) + .005 * np.sin(a * 22 + p[..., 1] * 9)
    d = smax(d, -ell(p, (0, .20, -.40), (.300, .262, .36), 2.6), .025)                       # 露出臉
    side = np.where(p[..., 2] < .02, .33, .12); k = ss(p[..., 2], -.06, .14); d = smax(d, (.33 * (1 - k) + .13 * k) - p[..., 1] , .03)   # 耳朵上面剪齊、後面長一點
    for q0, q1 in LOCK: d = smin(d, cap(p, q0, q1, .075, .022), .028)
    for q0, q1, r in (((0, .66, .05), (.05, .80, .04), .035), ((.05, .80, .04), (.13, .83, .03), .024), ((-.02, .66, .07), (-.06, .765, .10), .030)): d = smin(d, cap(p, q0, q1, r, r * .45), .03)   # 翹起來的呆毛
    return d
def shirt(p):
    y = (p[..., 1] - .335) / .34; q = p.copy(); w = 1 - .07 * y; q[..., 0] /= w; q[..., 2] /= w; m = mirror(p)
    d = ell(q, (0, .335, 0), (.240, .335, .195), 2.6); return smin(d, ell(m, (.20, .54, 0), (.09, .08, .09)), .10)
def overall(p):       # 吊帶褲：衣服外面再包一層
    m = mirror(p); x, y, z = m[..., 0], p[..., 1], p[..., 2]; bib = np.maximum(x - .145, y - .52); bib = np.where(z < 0, bib, np.maximum(x - .12, y - .44))
    strap = np.abs(x - .125 - .02 * ss(y, .5, .66)) - .030; reg = np.minimum(np.minimum(y - .33, bib), np.maximum(strap, .3 - y))
    d = smax(shirt(p) - .020, reg, .014)
    leg = cap(m, (.120, .10, 0), (.130, -.015, 0), .122, .114); leg = smax(leg, -.035 - y, .02); d = smin(d, leg, .045)
    cuff = np.maximum(np.hypot(m[..., 0] - .130, z) - .126, np.abs(y + .015) - .022); d = smin(d, cuff, .012)
    pk = np.maximum(np.maximum(x - .080, np.abs(y - .415) - .055), z); return smax(d, d, .01) - .010 * (1 - ss(pk, -.006, .006))
BT = (.125, .485)
def button(p): m = mirror(p); r = np.hypot(m[..., 0] - BT[0], p[..., 1] - BT[1]); return np.maximum(np.maximum(r - .026, shirt(p) - .040), p[..., 2])
def torso(p): return np.minimum(np.minimum(shirt(p), overall(p)), button(p))
def c_torso(p, n):
    st = ss(np.sin(p[:, 1] * 62), -.18, .18); c = mix(np.tile(WHITE, (len(p), 1)), RED, st); o = ss(shirt(p) - overall(p), -.001, .006); d = np.tile(DENIM, (len(p), 1)) * (1 + .10 * noise(p, 3))[:, None]
    m = mirror(p); d = mix(d, lin((120, 160, 208)), 1. * (np.abs(p[:, 1] + .015) < .026) * (np.hypot(m[:, 0] - .130, p[:, 2]) > .10)); c = mix(c, d, o); return mix(c, BOOT, (button(p) < .004) * 1.)
def arm(p):
    sl = cap(p, (0, .0, 0), (0, -.165, -.006), .088, .080); sl = smax(sl, -.185 - p[..., 1], .018); fa = cap(p, (0, -.12, -.005), (0, -.27, -.015), .056, .050)
    h = smin(ell(p, (0, -.325, -.02), (.056, .066, .046)), cap(p, (.03, -.30, -.035), (.066, -.335, -.062), .022, .019), .02)
    for x in (-.034, -.011, .012, .034): h = smin(h, cap(p, (x * .9, -.345, -.022), (x * 1.1, -.395, -.034), .017, .0145), .008)
    return smin(sl, smin(fa, h, .02), .006)
def c_arm(p, n):
    c = mix(np.tile(WHITE, (len(p), 1)), RED, ss(np.sin((p[:, 1] + .02) * 62), -.18, .18)); return mix(c, SKIN, ss(-p[:, 1], .180, .190) * 1.)
def leg(p):           # 原點在大腿根，雨鞋鞋底在 y=-.22
    sk = cap(p, (0, .09, 0), (0, -.10, 0), .082, .072); b = cap(p, (0, -.065, 0), (0, -.13, -.005), .100, .098); b = smax(b, p[..., 1] + .055, .012)
    b = smin(b, ell(p, (0, -.158, -.055), (.105, .075, .165), 2.3), .04); b = smin(b, np.maximum(np.hypot(p[..., 0], p[..., 2]) - .112, np.abs(p[..., 1] + .068) - .018) , .014); b = smax(b, -.218 - p[..., 1], .01)
    sole = np.maximum(ell(p, (0, -.205, -.052), (.116, .2, .178), 2.4), np.abs(p[..., 1] + .203) - .016); return np.minimum(sk, smin(b, sole, .006))
def c_leg(p, n):
    c = np.tile(BOOT, (len(p), 1)); c = mix(c, lin((226, 120, 30)), ss(-p[:, 1], .182, .190)); return mix(c, SKIN, ss(.092 - np.hypot(p[:, 0], p[:, 2]), 0, .006) * ss(p[:, 1], -.062, -.052))
def rest(p):          # 整個人站好時的樣子，拿來烘焙接縫陰影
    m = mirror(p); d = np.minimum(torso(p), np.minimum(skull(p - V(0, .665, -.02)), hair(p - V(0, .665, -.02)))); q = m - V(.24, .55, 0); return np.minimum(d, arm(q))
parts = [
  build('khead', head, c_head, (-.46, -.06, -.42), (.46, .72, .36), .0145, rest, (0, .665, -.02), .8), build('khair', hair, HAIR, (-.46, .02, -.46), (.46, .90, .44), .0145, aos=.7),
  build('ktorso', torso, c_torso, (-.36, -.09, -.32), (.36, .72, .32), .0115, rest, aos=.8), build('karm', arm, c_arm, (-.12, -.44, -.12), (.12, .12, .12), .0105, aos=.8), build('kleg', leg, c_leg, (-.15, -.25, -.27), (.15, .20, .15), .0115, aos=.8)]
head_, blob = [], b''
for name, v, n, c, t in parts:
    s = np.abs(v).max(); d = dict(n=name, v=len(v), t=len(t), s=float(s), o=len(blob)); a = [np.round(v / s * 32767).astype('<i2').tobytes(), np.round(n * 127).astype('i1').tobytes(), np.round(np.sqrt(c) * 255).astype('u1').tobytes(), t.astype('<u2').tobytes()]
    for x in a: blob += x + b'\0' * (-len(x) % 4)
    head_.append(d)
h = json.dumps(head_).encode(); h += b' ' * (-len(h) % 4); open('pic/opt/kid.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print(len(blob) // 1024, 'KB')
