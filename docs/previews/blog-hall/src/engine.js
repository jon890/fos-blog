// 전산실 그림. 상자를 비스듬히 내려다본 모습으로 그리고, 멈춘 것은 한 번만 그려 아래 캔버스에 둔다. 움직이는 것만 위 캔버스에 다시 그린다.
const TOPICS = {
  database: { n: '데이터베이스', f: '#1c47b0', v: 'tree' }, AI: { n: 'AI', f: '#8f2a2c', v: 'agents' }, task: { n: '실무 기록', f: '#0e665f', v: 'desk' }, java: { n: 'Java', f: '#bf4b28', v: 'heap' },
  devops: { n: '배포와 운영', f: '#3b5268', v: 'ship' }, mlops: { n: '모델 서빙', f: '#562f5c', v: 'chips' }, architecture: { n: '아키텍처', f: '#a87420', v: 'layers' }, javascript: { n: 'JavaScript', f: '#66722c', v: 'queue' },
  python: { n: 'Python', f: '#2a6d8f', v: 'pool' }, kafka: { n: 'Kafka', f: '#2c323b', v: 'log' }, etc: { n: '그 밖의 글', f: '#75624f', v: 'desk' } };
const topicOf = (c) => (TOPICS[c] ? c : 'etc');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ease = (t) => 1 - (1 - t) ** 3, mid = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const MAT = {
  ivory: ['#fbf8ee', '#e3decf', '#b9b29f'], steel: ['#8694a8', '#5d6b80', '#414d60'], ink: ['#39434f', '#262e38', '#191f27'], red: ['#f26b53', '#da4632', '#a22e1f'], amber: ['#ffd664', '#f5b52d', '#c08312'] };
const C = 0.866, S = 0.47;

class Iso {
  constructor(g, s, ox, oy) { Object.assign(this, { g, s, ox, oy }); this.items = []; }
  p(x, y, z = 0) { return [this.ox + (x - y) * C * this.s, this.oy + (x + y) * S * this.s - z * this.s]; }
  poly(pts, fill, stroke, lw) { const g = this.g; g.beginPath(); pts.forEach((a, i) => { const [X, Y] = this.p(...a); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); g.strokeStyle = stroke || fill; g.lineWidth = lw || 0.6; g.stroke(); } else { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
  line(pts, col, lw = 1) { const g = this.g; g.beginPath(); pts.forEach((a, i) => { const [X, Y] = this.p(...a); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
  front(x0, x1, y, z0, z1, col) { this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], col); }
  side(x, y0, y1, z0, z1, col) { this.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], col); }
  flat(x, y, w, d, z, col) { this.poly([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], col); }
  box(x, y, z, w, d, h, m) { const c = MAT[m] || m; this.front(x, x + w, y + d, z, z + h, c[1]); this.side(x + w, y, y + d, z, z + h, c[2]); this.flat(x, y, w, d, z + h, c[0]); this.line([[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y, z + h]], 'rgba(255,255,255,.5)', Math.max(0.5, this.s / 60)); }
  shade(x, y, w, d, h) { const k = h * 0.55; this.poly([[x + w, y, 0], [x + w + k, y - k * 0.35, 0], [x + w + k, y + d - k * 0.35, 0], [x + w, y + d, 0]], 'rgba(4,10,30,.24)'); }
  disk(x, y, z, r, h, m) { const c = MAT[m] || m, g = this.g, [X, Y] = this.p(x, y, z), a = r * 1.4142 * C * this.s, b = r * 1.4142 * S * this.s, H = h * this.s; g.beginPath(); g.ellipse(X, Y, a, b, 0, 0, Math.PI); g.lineTo(X - a, Y - H); g.ellipse(X, Y - H, a, b, 0, Math.PI, 0, true); g.closePath(); const q = g.createLinearGradient(X - a, 0, X + a, 0); q.addColorStop(0, c[1]); q.addColorStop(0.45, c[1]); q.addColorStop(1, c[2]); g.fillStyle = q; g.fill(); g.beginPath(); g.ellipse(X, Y - H, a, b, 0, 0, 7); g.fillStyle = c[0]; g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(0.5, this.s / 60); g.stroke(); }
  add(x, y, w, d, f) { this.items.push([x + w / 2 + y + d / 2, f]); }
  flush() { this.items.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f()); this.items = []; }
  // 서버 랙 하나. 서랍 한 칸이 글 한 편이다.
  rack(x, y, w, d, h, tags, m = 'ivory', up = 1) {
    const H = h * up; if (H < 0.05) return; this.box(x, y, 0, w, d, H, m); if (up < 1) return;
    const n = tags.length, z0 = 0.16, z1 = h - 0.14, k = (z1 - z0) / n, a = x + w * 0.09, b = x + w * 0.91, Y = y + d;
    this.front(a - 0.02, b + 0.02, Y, z0 - 0.03, z1 + 0.02, '#1a212b');
    for (let i = 0; i < n; i++) { const z = z0 + i * k; if (tags[i] === null) continue; this.front(a, b, Y, z + k * 0.12, z + k * 0.94, m === 'ivory' ? '#cfc9b8' : '#333d49'); this.front(a, b, Y, z + k * 0.74, z + k * 0.94, m === 'ivory' ? '#efeadc' : '#475363'); if (tags[i]) this.front(b - w * 0.2, b - w * 0.07, Y, z + k * 0.34, z + k * 0.6, tags[i]); this.front(a + w * 0.07, a + w * 0.34, Y, z + k * 0.38, z + k * 0.52, m === 'ivory' ? '#857f6e' : '#7c899a'); }
    for (let i = 1; i < 5; i++) this.line([[x + w * 0.2, y + (d * i) / 5, H], [x + w * 0.8, y + (d * i) / 5, H]], 'rgba(0,0,0,.16)', Math.max(0.5, this.s / 45));
  }
  tile(x0, x1, y0, y1, col) { for (let x = x0; x <= x1; x++) this.line([[x, y0], [x, y1]], col, 0.7); for (let y = y0; y <= y1; y++) this.line([[x0, y], [x1, y]], col, 0.7); }
  tray(pts, z, col = 'rgba(255,255,255,.62)') { const q = pts.map(([x, y]) => [x, y, z]); this.line(q, 'rgba(6,14,40,.35)', this.s * 0.16); this.line(q, col, this.s * 0.085); }
}
const LAMP = { database: '#4f86ff', AI: '#e8553f', task: '#1fa08f', java: '#ef8a34', devops: '#6f8ba6', mlops: '#a866b8', architecture: '#e0a62b', javascript: '#a3b23c', python: '#3fa3cf', kafka: '#39434f', etc: '#a58d74' };

// 첫 화면의 그림 셋이 같이 쓰는 틀
class Stage {
  constructor(host, posts, on) { this.host = host; this.posts = [...posts].sort((a, b) => a.d.localeCompare(b.d)); this.on = on; this.base = host.querySelector('.base'); this.live = host.querySelector('.live'); this.raf = 0; this.vis = true; this.io = new IntersectionObserver(([e]) => { this.vis = e.isIntersecting; if (this.vis) this.run(); }); this.io.observe(host); this.tree(); }
  // 날짜를 키로 한 진짜 B+Tree 다. 한 페이지에 여덟 칸이 들어간다.
  tree() { const L = []; for (let i = 0; i < this.posts.length; i += 8) L.push(this.posts.slice(i, i + 8)); this.mids = []; for (let i = 0; i < L.length; i += 8) this.mids.push({ kids: L.slice(i, i + 8), key: L[i][0].d }); this.root = this.mids.map((m) => m.key); this.leaves = L.length; }
  find(post) { const r = this.mids.findIndex((m) => m.kids.some((k) => k.includes(post))), c = this.mids[r].kids.findIndex((k) => k.includes(post)); return { r, c, i: this.mids[r].kids[c].indexOf(post) }; }
  size() { const r = this.host.getBoundingClientRect(); this.W = r.width; this.H = r.height; const q = Math.min(2, devicePixelRatio || 1); for (const c of [this.base, this.live]) { c.width = Math.round(this.W * q); c.height = Math.round(this.H * q); c.getContext('2d').setTransform(q, 0, 0, q, 0, 0); } }
  set(name) { this.scene = SCENES[name](this); this.name = name; this.size(); this.t0 = performance.now(); this.up = REDUCED ? 1 : 0; this.scene.reset?.(); this.fit(); this.run(); }
  fit() { const narrow = this.W < 900, b = this.scene.box, w = (b[1] - b[0] + b[3] - b[2]) * C, h = (b[1] - b[0] + b[3] - b[2]) * S + b[4], aw = narrow ? this.W * 1.04 : this.W * 0.66, ah = this.H - (narrow ? 20 : 96), s = Math.min(aw / w, ah / h) * (this.scene.zoom || 1); const cx = narrow ? this.W / 2 : this.W * 0.655, cy = narrow ? this.H * 0.47 : this.H * 0.53; const mx = ((b[0] + b[1]) / 2 - (b[2] + b[3]) / 2) * C * s, my = ((b[0] + b[1]) / 2 + (b[2] + b[3]) / 2) * S * s - (b[4] / 2) * s; const o = [s, cx - mx, cy - my]; this.a = new Iso(this.base.getContext('2d'), ...o); this.b = new Iso(this.live.getContext('2d'), ...o); this.narrow = narrow; }
  paint(up) { const g = this.a.g; g.clearRect(0, 0, this.W, this.H); this.a.tile(-26, 42, -26, 42, 'rgba(255,255,255,.075)'); this.scene.still(this.a, up); }
  run() { if (this.raf || !this.vis || !this.scene) return; let last = performance.now(); const f = (t) => { this.raf = 0; if (!this.host.isConnected || !this.vis) return; const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (this.up < 1 || !this.drawn) { this.up = REDUCED ? 1 : clamp((t - this.t0) / 1100); this.paint(this.up); this.drawn = this.up >= 1; }
      this.b.g.clearRect(0, 0, this.W, this.H); if (this.up >= 1) this.scene.tick(this.b, REDUCED ? 99 : dt); if (REDUCED && this.drawn) return; this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
  redo() { if (!this.scene) return; this.size(); this.fit(); this.drawn = false; this.run(); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.io.disconnect(); }
  pick(x, y) { return this.scene.pick?.(this.b, x, y); }
}
const inside = (P, x, y) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
const hull = (o, x, y, w, d, h) => [o.p(x, y + d, 0), o.p(x + w, y + d, 0), o.p(x + w, y, 0), o.p(x + w, y, h), o.p(x, y, h), o.p(x, y + d, h)];

const SCENES = {
  // 하나. 글 찾기: 뿌리, 중간, 리프 페이지를 차례로 읽는다.
  find(st) {
    const RY = 3.3, W = 1.16, D = 1.3, H = 2.5, Z = 3.35, lx = (c) => 2.3 + c * W, ry = (r) => r * RY, R = [-3.9, ry(2) - 0.15];
    let q = null, t = 0, hot = null; const order = [...st.posts].sort((a, b) => b.v - a.v).slice(0, 40); let k = 0;
    const path = (g) => { const y = ry(g.r) + D / 2, x = lx(g.c) + W / 2, m = R[1] + 0.8; return [[R[0] + 0.8, m, Z], [-1, m, Z], [-1, y, Z], [0.75, y, Z], [x, y, Z], [x, y, H]]; };
    const go = (p) => { q = { p, ...st.find(p) }; q.path = path(q); q.len = q.path.map((a, i) => (i ? Math.hypot(...a.map((v, j) => v - q.path[i - 1][j])) : 0)); q.sum = q.len.reduce((a, b) => a + b); t = 0; st.on({ kind: 'find', post: p, step: 0, q }); };
    const at = (d) => { for (let i = 1; i < q.path.length; i++) { if (d <= q.len[i]) { const f = d / q.len[i]; return [i, q.path[i - 1].map((v, j) => v + (q.path[i][j] - v) * f)]; } d -= q.len[i]; } return [q.path.length - 1, q.path.at(-1)]; };
    return {
      box: [-4.2, 11.8, 0, 14.6, 2.6], zoom: 1.12, go, next: () => go(order[(k = (k + 7) % order.length)]), reset: () => { if (!q) go(order[0]); else t = 0; },
      still(o, up) {
        const rise = (i) => ease(clamp((up * 1.7 - i * 0.055) / 0.7)); const all = [];
        st.mids.forEach((m, r) => { o.shade(lx(0), ry(r), W * m.kids.length, D, H); o.shade(0, ry(r) - 0.1, 1.5, 1.5, 2.9); }); o.shade(R[0], R[1], 1.7, 1.7, 3);
        o.add(R[0], R[1], 1.7, 1.7, () => o.rack(R[0], R[1], 1.7, 1.7, 3, ['#ffd664', '#ffd664', '#ffd664', '#ffd664', '#ffd664'], 'red', rise(0)));
        st.mids.forEach((m, r) => { const y = ry(r); o.add(0, y - 0.1, 1.5, 1.5, () => o.rack(0, y - 0.1, 1.5, 1.5, 2.9, Array.from({ length: 8 }, (_, i) => (m.kids[i] ? '#ffd664' : null)), 'ink', rise(2 + r))); m.kids.forEach((l, c) => o.add(lx(c), y, W, D, () => o.rack(lx(c), y, W - 0.04, D, H, l.map((p) => LAMP[topicOf(p.c)]), 'ivory', rise(4 + r + c)))); }); o.flush();
        if (up >= 1) { const m = R[1] + 0.8; o.tray([[R[0] + 0.8, m], [-1, m]], Z); o.tray([[-1, D / 2], [-1, ry(st.mids.length - 1) + D / 2]], Z); st.mids.forEach((x, r) => o.tray([[-1, ry(r) + D / 2], [lx(x.kids.length - 1) + W / 2, ry(r) + D / 2]], Z)); }
      },
      tick(o, dt) {
        t += dt; const v = 9.5, d = t * v, [seg, pt] = at(Math.min(d, q.sum)), done = d >= q.sum, line = []; let left = d;
        for (let i = 0; i < q.path.length; i++) { if (i && left < q.len[i]) { line.push(pt); break; } if (i) left -= q.len[i]; line.push(q.path[i]); } o.line(line, '#ffc93c', o.s * 0.11); if (!done) { const [X, Y] = o.p(...pt); o.g.fillStyle = '#fff3c4'; o.g.beginPath(); o.g.arc(X, Y, o.s * 0.17, 0, 7); o.g.fill(); }
        const step = done ? 3 : seg >= 4 ? 2 : seg >= 2 ? 1 : 0; if (step !== q.step) { q.step = step; st.on({ kind: 'find', post: q.p, step, q }); }
        if (hot) { const y = ry(hot.r), x = lx(hot.c); o.line([[x, y + D, H], [x + W - 0.04, y + D, H], [x + W - 0.04, y + D, 0], [x, y + D, 0], [x, y + D, H], [x, y, H], [x + W - 0.04, y, H], [x + W - 0.04, y + D, H]], '#ffc93c', Math.max(1.6, o.s / 16)); }
        if (done) { const e = ease(clamp((d - q.sum) / v / 0.45)), z0 = 0.16, kk = (H - 0.3) / 8, z = z0 + q.i * kk, x = lx(q.c), y = ry(q.r) + D; o.box(x + W * 0.07, y, z + kk * 0.06, W * 0.8, 1.05 * e, kk * 0.86, 'amber'); const [X, Y] = o.p(x + W * 0.5, y + 1.05 * e, z); st.tag(X, Y, e); if (t > q.sum / v + 5.2 && !hot && !REDUCED && !st.hold) this.next(); } else st.tag(0, 0, 0);
      },
      pick(o, x, y) { for (let r = st.mids.length - 1; r >= 0; r--) for (let c = st.mids[r].kids.length - 1; c >= 0; c--) if (inside(hull(o, lx(c), ry(r), W, D, H), x, y)) { hot = { r, c }; const a = o.p(lx(c), ry(r) + D, 0), b = o.p(lx(c), ry(r) + D, H), i = clamp(Math.floor(((a[1] - y + ((x - a[0]) / C) * S) / (a[1] - b[1])) * 8), 0, 7), leaf = st.mids[r].kids[c]; return { post: leaf[Math.min(i, leaf.length - 1)], leaf }; } hot = null; return null; }, leave() { hot = null; } };
  },
  // 둘. 쌓인 기록: 줄은 주제, 칸은 달, 한 장이 글 한 편이다.
  pile(st) {
    const ms = [...new Set(st.posts.map((p) => p.d.slice(0, 7)))].sort(), ks = Object.keys(TOPICS).filter((k) => st.posts.some((p) => topicOf(p.c) === k)), n = {}; st.posts.forEach((p) => { const a = `${topicOf(p.c)}|${p.d.slice(0, 7)}`; (n[a] ||= []).push(p); });
    ks.sort((a, b) => st.posts.filter((p) => topicOf(p.c) === b).length - st.posts.filter((p) => topicOf(p.c) === a).length); const X = (m) => m * 1.5, Y = (r) => r * 1.36, h = 0.27, w = 1.12, d = 0.98; let t = 0, cur = -1, hot = null;
    const col = (o, r, m, mat, grow = 9e9) => { const l = n[`${ks[r]}|${ms[m]}`]; if (!l) return; const c = Math.min(l.length, Math.floor(grow)); for (let i = 0; i < c; i++) o.box(X(m), Y(r), i * h, w, d, h * 0.84, mat); };
    return { box: [-0.4, 17.8, -0.4, 15, 3.4], zoom: 1, reset: () => { t = 0; cur = -1; },
      still(o, up) { ks.forEach((k, r) => { o.flat(-0.35, Y(r) - 0.08, X(ms.length) + 0.1, d + 0.16, 0, 'rgba(255,255,255,.07)'); o.flat(-0.95, Y(r), 0.42, d, 0, LAMP[k]); }); ks.forEach((k, r) => ms.forEach((_, m) => { const l = n[`${k}|${ms[m]}`]; if (l) { o.shade(X(m), Y(r), w, d, l.length * h * up); o.add(X(m), Y(r), w, d, () => col(o, r, m, 'ivory', up * 26)); } })); o.flush(); },
      tick(o, dt) { t += dt; const m = REDUCED ? 8 : Math.floor(t / 1.7) % ms.length; if (m !== cur) { cur = m; const l = st.posts.filter((p) => p.d.startsWith(ms[m])).sort((a, b) => b.v - a.v); if (!hot) st.on({ kind: 'pile', month: ms[m], count: l.length, post: l[0] }); } if (hot) ks.forEach((_, r) => { if (r === hot.r) ms.forEach((__, j) => { for (let q = 0; q < 1; q++) o.add(X(j), Y(r), w, d, () => col(o, r, j, 'amber')); }); else if (r > hot.r) ms.forEach((__, j) => o.add(X(j), Y(r), w, d, () => col(o, r, j, 'ivory'))); });
        else ks.forEach((_, r) => { o.add(X(m), Y(r), w, d, () => col(o, r, m, 'amber')); for (let j = m + 1; j < Math.min(ms.length, m + 4); j++) o.add(X(j), Y(r), w, d, () => col(o, r, j, 'ivory')); }); o.flush(); },
      pick(o, x, y) { for (let s = ks.length + ms.length; s >= 0; s--) for (let r = ks.length - 1; r >= 0; r--) { const m = s - r; if (m < 0 || m >= ms.length) continue; const l = n[`${ks[r]}|${ms[m]}`]; if (l && inside(hull(o, X(m), Y(r), w, d, l.length * h), x, y)) { hot = { r, m }; return { topic: ks[r], month: ms[m], count: l.length }; } } hot = null; return null; }, leave() { hot = null; } };
  },
  // 셋. 밀린 요청: 스레드 여섯 개와 대기열 열두 칸을 실제로 계산한다.
  queue(st) {
    const N = 6, Q = 12, wy = (i) => -3.6 + i * 2.9, WX = 9.2, Z = 3.5, qx = (i) => 6.9 - i * 0.78, QY = 3.9, DB = [16, 4.4]; let slow = false, wait, work, fly, next, served, drop, lat, t, rep;
    const reset = () => { wait = []; work = Array(N).fill(null); fly = []; next = 0; served = 0; drop = 0; lat = []; t = 0; rep = 0; }; reset();
    return { box: [-4.2, 17.6, -3.4, 11.6, 2.6], zoom: 1.12, reset, slow: (v) => { slow = v; drop = 0; },
      still(o, up) { const e = ease(up); o.flat(-3, QY - 0.18, 11, 1.02, 0, 'rgba(255,255,255,.1)'); for (let i = 0; i < Q; i++) o.poly([[qx(i), QY], [qx(i) + 0.64, QY, 0], [qx(i) + 0.64, QY + 0.64, 0], [qx(i), QY + 0.64, 0]], null, 'rgba(255,255,255,.5)', 1); o.shade(-4.2, QY - 0.9, 1.5, 2.4, 2.2); for (let i = 0; i < N; i++) { o.shade(WX, wy(i), 1.7, 1.5, 2.5); o.line([[7.9, QY + 0.32], [8.5, QY + 0.32], [8.5, wy(i) + 0.75], [WX, wy(i) + 0.75]], 'rgba(255,255,255,.28)', o.s * 0.07); }
        o.add(-4.2, QY - 0.9, 1.5, 2.4, () => { o.rack(-4.2, QY - 0.9, 1.5, 2.4, 2.2, ['#ffd664', '#ffd664', null, null, '#4f86ff'], 'red', e); }); for (let i = 0; i < N; i++) o.add(WX, wy(i), 1.7, 1.5, () => o.rack(WX, wy(i), 1.7, 1.5, 2.5, Array(6).fill(''), 'ivory', e)); o.add(DB[0] - 1, DB[1] - 1, 2, 2, () => { for (let i = 0; i < 4; i++) o.disk(DB[0], DB[1], i * 0.72 * e, 1.75, 0.6 * e, 'steel'); }); o.flush();
        if (up >= 1) { o.tray([[12.6, wy(0) + 0.75], [12.6, wy(N - 1) + 0.75]], Z); for (let i = 0; i < N; i++) o.tray([[WX + 0.85, wy(i) + 0.75], [12.6, wy(i) + 0.75]], Z); o.tray([[12.6, DB[1]], [DB[0], DB[1]]], Z); } },
      tick(o, dt) { if (dt > 1) dt = 0.016; t += dt; next -= dt; const take = slow ? 3.4 : 0.85;
        if (next <= 0) { next = 0.12 + Math.random() * 0.2; if (wait.length < Q) wait.push({ x: -2.6, b: t }); else { drop++; fly.push({ x: -2.6, y: QY, t: 0 }); } }
        work.forEach((w, i) => { if (w) { w.t += dt; if (w.t > w.d) { lat.push(t - w.b); if (lat.length > 14) lat.shift(); served++; work[i] = null; } } if (!work[i] && wait[0] && wait[0].x > 6.2) { const a = wait.shift(); work[i] = { b: a.b, t: 0, d: take * (0.75 + Math.random() * 0.5) }; } });
        wait.forEach((a, i) => (a.x = Math.min(qx(i), a.x + dt * 9.5))); [...wait].reverse().forEach((a) => o.box(a.x, QY, 0, 0.62, 0.62, 0.55, 'amber'));
        fly = fly.filter((f) => (f.t += dt) < 0.9); fly.forEach((f) => { const e = f.t / 0.9; o.g.globalAlpha = 1 - e * e; o.box(-2.5 + e * 0.8, QY + 0.9 + e * 5.2, Math.sin(e * 3.1) * 0.9, 0.62, 0.62, 0.55, 'red'); o.g.globalAlpha = 1; });
        const back = [...work.keys()]; back.forEach((i) => { const w = work[i], y = wy(i); if (!w && !work.some((v, j) => v && j < i)) return; const f = w ? clamp(w.t / w.d) : 0; o.box(WX, y, 0, 1.7, 1.5, 2.5, w ? 'amber' : 'ivory'); o.front(WX + 0.13, WX + 1.57, y + 1.5, 0.13, 2.38, '#1a212b'); for (let j = 0; j < 6; j++) { const kk = 2.2 / 6, z = 0.16 + j * kk; o.front(WX + 0.15, WX + 1.55, y + 1.5, z + kk * 0.12, z + kk * 0.94, w && j / 6 < f ? '#f5b52d' : w ? '#3a4552' : '#cfc9b8'); } });
        work.forEach((w, i) => { if (!w) return; const f = clamp(w.t / w.d), y = wy(i), a = [WX + 0.85, y + 0.75, Z], P = [a, [12.6, y + 0.75, Z], [12.6, DB[1], Z], [DB[0], DB[1], Z]], g = f < 0.22 ? f / 0.22 : f > 0.78 ? (1 - f) / 0.22 : 1, L = P.map((p, j) => (j ? Math.hypot(...p.map((v, z) => v - P[j - 1][z])) : 0)); let left = g * L.reduce((m, v) => m + v); const pts = [a]; for (let j = 1; j < 4; j++) { if (left <= L[j]) { pts.push(P[j - 1].map((v, z) => v + ((P[j][z] - v) * left) / (L[j] || 1))); break; } left -= L[j]; pts.push(P[j]); } o.line(pts, '#ffc93c', o.s * 0.1); });
        rep -= dt; if (rep <= 0) { rep = 0.2; st.on({ kind: 'queue', wait: wait.length, busy: work.filter(Boolean).length, drop, lat: lat.length ? lat.reduce((a, b) => a + b) / lat.length : 0, slow }); } } };
  } };

// 글마다 다른 작은 그림. 제목의 개념에서 장면을 고르고, 제목으로 배치를 정한다.
const CONCEPT = [[/에이전트|agent|스킬|비서|MCP|하네스|harness/i, 'agents'], [/인덱스|index|B\+|실행 계획|옵티마이저|쿼리|SQL|JPA/i, 'tree'], [/kafka|파티션|오프셋|로그|이벤트|outbox|CDC|binlog/i, 'log'], [/풀|pool|스레드|thread|커넥션|동시성|락|lock/i, 'pool'], [/GPU|CUDA|vLLM|배칭|모델|LLM|추론|임베딩|토큰/i, 'chips'], [/쿠버네티스|kubernetes|k8s|컨테이너|docker|pod|배포|helm|gateway/i, 'ship'], [/큐|queue|rabbit|비동기|async|스케줄|요청|신호|종료|시그널|재시도|HTTP|gRPC/i, 'queue'], [/메모리|heap|GC|JVM|캐시|cache|redis/i, 'heap'], [/아키텍처|설계|계층|도메인|DDD|MSA|패턴/i, 'layers'], [/트랜잭션|스토리지|디스크|백업|MySQL|Postgre|InnoDB|DB/i, 'disk']];
const V = {
  tree(o, r) { const n = 3 + (r() * 2 | 0), hot = r() * n | 0, k = 1 + (r() * 5 | 0); o.add(-3.4, 1, 1.4, 1.4, () => o.rack(-3.4, 1, 1.4, 1.4, 2.7, Array(5).fill('#ffd664'), 'red')); for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const x = -0.8 + i * 1.25, y = q * 3.1 - 0.6; o.shade(x, y, 1.2, 1.3, 2.2); o.add(x, y, 1.2, 1.3, () => { o.rack(x, y, 1.2, 1.3, 2.2, Array.from({ length: 7 }, () => Object.values(LAMP)[(r() * 10) | 0])); if (q && i === hot) o.box(x + 0.08, y + 1.3, 0.16 + k * 0.27, 1, 1, 0.24, 'amber'); }); } return [-3.4, 4, -0.6, 4.6, 2.4]; },
  log(o, r) { for (let q = 0; q < 3; q++) { const n = 4 + (r() * 4 | 0), y = q * 1.9; o.flat(-3.6, y - 0.15, 9.4, 1.5, 0, 'rgba(255,255,255,.12)'); for (let i = 0; i < n; i++) { const x = -3.4 + i * 1.15; o.shade(x, y, 1, 1.2, 0.9); o.add(x, y, 1, 1.2, () => o.box(x, y, 0, 1, 1.2, 0.95, i === n - 1 ? 'amber' : i < 1 + q ? 'steel' : 'ivory')); } } return [-3.6, 5.6, 0, 5, 1]; },
  pool(o, r) { for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { const on = r() < 0.45, x = b * 1.9 - 3, y = a * 2.1, h = 1.7; o.shade(x, y, 1.3, 1.3, h); o.add(x, y, 1.3, 1.3, () => { o.rack(x, y, 1.3, 1.3, h, Array(5).fill(on ? '#e8553f' : ''), on ? 'amber' : 'ivory'); }); } return [-3, 4, 0, 5.5, 1.7]; },
  chips(o, r) { o.shade(-3, -0.4, 7, 5.4, 0.4); o.box(-3, -0.4, 0, 7, 5.4, 0.35, 'ink'); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { const x = -2.6 + b * 1.6, y = a * 1.6, big = r() < 0.34; o.add(x, y, 1.2, 1.2, () => { o.box(x, y, 0.35, 1.2, 1.2, big ? 0.75 : 0.35, big ? 'amber' : 'ivory'); const z = 0.35 + (big ? 0.75 : 0.35); for (let i = 1; i < 5; i++) o.line([[x + i * 0.24, y + 0.12, z], [x + i * 0.24, y + 1.08, z]], 'rgba(0,0,0,.22)', o.s / 28); }); } return [-3, 4, -0.4, 5, 1]; },
  ship(o, r) { const m = ['ivory', 'red', 'steel', 'amber', 'ivory']; for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const n = 1 + (r() * 3 | 0), x = b * 3.5 - 3, y = a * 1.75; o.shade(x, y, 3.2, 1.4, n); o.add(x, y, 3.2, 1.4, () => { for (let i = 0; i < n; i++) { const c = m[(r() * 5) | 0], z = i * 1.12; o.box(x, y, z, 3.2, 1.4, 1.08, c); for (let k = 1; k < 13; k++) o.line([[x + k * 0.246, y + 1.4, z + 0.12], [x + k * 0.246, y + 1.4, z + 0.96]], 'rgba(0,0,0,.17)', o.s / 26); } }); } return [-3, 4.4, 0, 5, 3.3]; },
  queue(o, r) { const n = 3 + (r() * 4 | 0); o.box(-3.8, 1.4, 0, 7.6, 1.5, 0.35, 'steel'); for (let i = 0; i < 15; i++) o.line([[-3.6 + i * 0.5, 1.45, 0.35], [-3.6 + i * 0.5, 2.85, 0.35]], 'rgba(0,0,0,.2)', o.s / 24); for (let i = 0; i < n; i++) o.add(-3.4 + i * 1.05, 1.7, 0.8, 0.9, () => o.box(-3.4 + i * 1.05, 1.7, 0.35, 0.8, 0.9, 0.7, i === n - 1 ? 'red' : 'amber')); o.shade(3.8, 0.6, 1.7, 3, 2.4); o.add(3.9, 0.8, 1.7, 3, () => o.rack(3.9, 0.6, 1.7, 3, 2.5, Array(6).fill('#4f86ff'))); return [-3.8, 5.9, 0.6, 3.6, 1.4]; },
  heap(o, r) { o.flat(-3.4, -0.4, 7.4, 6.4, 0, 'rgba(255,255,255,.12)'); for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) { const v = r(); if (v < 0.22) continue; const x = -3.2 + b * 1.2, y = a * 1.2 - 0.2, h = 0.35 + r() * 1.5, m = v > 0.88 ? 'red' : v > 0.7 ? 'amber' : v > 0.55 ? 'steel' : 'ivory'; o.shade(x, y, 1.05, 1.05, h); o.add(x, y, 1.05, 1.05, () => o.box(x, y, 0, 1.05, 1.05, h, m)); } return [-3.4, 4, -0.4, 6, 1.2]; },
  layers(o, r) { const n = 3 + (r() * 2 | 0), hot = r() * n | 0; o.shade(-2.4, 0, 5.6, 4.4, 2); for (let i = 0; i < n; i++) { const z = i * 1.05; o.add(0, i * 99, 0, 0, () => { o.box(-2.4, 0, z, 5.6, 4.4, 0.42, i === hot ? 'amber' : 'ivory'); if (i < n - 1) for (const [x, y] of [[-2.1, 3.7], [2.5, 3.7], [2.5, 0.3], [0.2, 2]]) o.box(x, y, z + 0.42, 0.4, 0.4, 0.63, 'steel'); }); } return [-2.4, 3.2, 0, 4.4, n * 1.05]; },
  disk(o, r) { for (let i = 0; i < 3; i++) { const x = -2.2 + i * 3, y = 1.6 + (i % 2) * 1.4, n = 2 + (r() * 3 | 0); o.add(x - 1, y - 1, 2, 2, () => { for (let k = 0; k < n; k++) o.disk(x, y, k * 0.74, 1.3, 0.6, k === n - 1 && i === 1 ? 'amber' : i === 1 ? 'ivory' : 'steel'); }); } return [-3.6, 5.2, 0.2, 4.4, 3]; },
  agents(o, r) { const P = [[-3.2, -0.2], [-3.2, 4.4], [2.8, -0.2], [2.8, 4.4], [-0.2, 5.4], [-0.2, -1.4]].slice(0, 4 + (r() * 3 | 0)); P.forEach(([x, y]) => { o.line([[0.4, 2.6], [0.4, y + 0.6], [x + 0.6, y + 0.6]], 'rgba(255,255,255,.55)', o.s * 0.09); }); o.shade(-0.6, 1.6, 2, 2, 2.8); o.add(-0.6, 1.6, 2, 2, () => o.rack(-0.6, 1.6, 2, 2, 2.8, Array(5).fill('#ffd664'), 'red')); const h = r() * P.length | 0; P.forEach(([x, y], i) => { o.shade(x, y, 1.3, 1.3, 1.4); o.add(x, y, 1.3, 1.3, () => o.rack(x, y, 1.3, 1.3, 1.45, Array(4).fill('#4f86ff'), i === h ? 'amber' : 'ivory')); }); return [-3.2, 4.4, -1.4, 6, 2]; },
  desk(o, r) { for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) { const x = -3 + b * 1.45, y = a * 2, n = 1 + (r() * 6 | 0); o.shade(x, y, 1.2, 1.4, n * 0.3); o.add(x, y, 1.2, 1.4, () => { for (let i = 0; i < n; i++) o.box(x, y, i * 0.32, 1.2, 1.4, 0.26, i === n - 1 && r() < 0.35 ? 'amber' : (a + b) % 4 === 0 ? 'steel' : 'ivory'); }); } return [-3, 4.4, 0, 5.4, 1.9]; } };
const viewFor = (p) => (CONCEPT.find(([re]) => re.test(p.t)) || [0, TOPICS[topicOf(p.c)].v])[1];
function cover(cv, post, wide = 0) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, f = TOPICS[topicOf(post.c)].f; g.setTransform(1, 0, 0, 1, 0, 0); if (wide) g.clearRect(0, 0, w, h); else { g.fillStyle = f; g.fillRect(0, 0, w, h); }
  const draw = (s, ox, oy) => { const o = new Iso(g, s, ox, oy); o.tile(-24, 24, -24, 24, 'rgba(255,255,255,.09)'); const b = V[viewFor(post)](o, rng(hash(post.t))); return [o, b]; };
  const [, b] = draw(1, -9e4, 0), ww = (b[1] - b[0] + b[3] - b[2]) * C, hh = (b[1] - b[0] + b[3] - b[2]) * S + b[4], tall = wide && w < h * 1.3, s = tall ? Math.min((w * 0.94) / ww, (h * 0.5) / hh) : wide ? Math.min((w * 0.5) / ww, (h * 0.9) / hh) : Math.min((w * 0.86) / ww, (h * 0.84) / hh), mx = ((b[0] + b[1] - b[2] - b[3]) / 2) * C * s, my = ((b[0] + b[1] + b[2] + b[3]) / 2) * S * s - (b[4] / 2) * s;
  g.clearRect(0, 0, wide ? w : 0, wide ? h : 0); draw(s, w * (wide && !tall ? 0.72 : 0.5) - mx, h * (tall ? 0.36 : 0.52) - my)[0].flush();
}
