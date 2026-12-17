'use strict';
/* DynamCore – solid figure (v2.9.0, own work, owned by DynamVic). Guided mode draws the exercises in X below with it; all other
   exercises, the library and the exercise sheet keep the figure of anim.js.
   It takes the approved 2D poses and tempo of anim.js unchanged (ANIMV.jointsAt / frameAt) and lifts them to 3D:
   - side view: near / far side get a real distance from the middle; a shortened limb (len) = the rest of its length goes outwards
   - front view: a shortened limb goes towards the viewer (or away, see X[id].back)
   Drawing: plain WebGL, no library, one shared context; every figure is copied to its own 2D canvas. Units: 1 = about 1 cm.
   No WebGL, an error, a lost context or a phone that is too slow: the figure of anim.js is shown instead (see "guided mode"). */
const FIG3 = (() => {
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  };
  const { add, sub, mul, dot, cross, norm, mix } = V, RAD = Math.PI / 180, G = 152;
  const smax = (a, b, k = 3) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k / 4; };   // soft maximum: no jump when a joint touches the floor
  const X = {};   // per exercise: yaw, pitch (camera), post (joints the 2D pose cannot give), props, skip, grip, over (check line), cue

  /* ---------- 2D joints → 3D joints ---------- */
  function lift(id, f) {
    const a = ANIM[id], x = X[id] || {}, s = ANIMV.jointsAt(id, f.k0, f.k1, f.e), front = a.v === 'front', J = {};
    for (const k in s) if (k !== '_tw') J[k] = [s[k][0], G - s[k][1], 0];
    const L = { ua: a.arm === 2 ? 30 : SEG.ua, fa: a.arm === 2 ? 26 : SEG.fa, th: SEG.th, sh: SEG.sh };
    const deep = (p, q, len) => { const d2 = len * len - (p[0] - q[0]) ** 2 - (p[1] - q[1]) ** 2; return d2 > .5 ? Math.sqrt(d2) : 0; };
    const dz = { ne: deep(J.ns, J.ne, L.ua), nh: deep(J.ne, J.nh, L.fa), nk: deep(J.nhp, J.nk, L.th), nf: deep(J.nk, J.nf, L.sh),
      fe: deep(J.fs, J.fe, L.ua), fh: deep(J.fe, J.fh, L.fa), fk: deep(J.fhp, J.fk, L.th), ff: deep(J.fk, J.ff, L.sh) };
    if (!front) {
      [['ns', 'ne', 'nh', 16, 1], ['fs', 'fe', 'fh', 16, -1]].forEach(([p, q, r, w, g]) => { J[p] = [J[p][0], J[p][1], w * g]; J[q][2] = J[p][2] + g * (dz[q] + 1.5); J[r][2] = J[q][2] + g * dz[r]; });
      [['nhp', 'nk', 'nf', 'nt', 8.5, 1], ['fhp', 'fk', 'ff', 'ft', 8.5, -1]].forEach(([p, q, r, t, w, g]) => { J[p] = [J[p][0], J[p][1], w * g]; J[q][2] = J[p][2] + g * (dz[q] + 1); J[r][2] = J[q][2] + g * dz[r]; J[t][2] = J[r][2] + g * 1.5; });
      J.lat = [0, 0, 1]; J.hlat = [0, 0, 1];
    } else {
      // wider shoulders and hips than in the 2D front view (12 / 7), limbs move along
      const wide = (p, c, w, list) => { const d = norm(sub(J[p], J[c])), m = mul(d, w - V.len(sub(J[p], J[c]))); list.forEach(k => { J[k] = add(J[k], m); }); };
      if (!x.keep) { wide('ns', 'sh', 16, ['ns']); wide('fs', 'sh', 16, ['fs']); wide('nhp', 'hip', 8.5, ['nhp']); wide('fhp', 'hip', 8.5, ['fhp']); }
      const b = x.back || [], g = k => b.includes(k) ? -1 : 1;
      [['ne', 'nh'], ['fe', 'fh'], ['nk', 'nf'], ['fk', 'ff']].forEach(([q, r]) => { J[q][2] = g(q) * dz[q]; J[r][2] = J[q][2] + g(r) * dz[r]; });
      ['n', 'f'].forEach(k => { const sh = sub(J[k + 'f'], J[k + 'k']); J[k + 't'] = Math.abs(sh[1]) > 30 ? add(J[k + 'f'], [(J[k + 'f'][0] - J.hip[0]) * .12, 0, 10]) : add(J[k + 'f'], mul(norm([sh[0] * .2, 0, 10]), 10)); });
      J.lat = norm(sub(J.ns, J.fs)); J.hlat = norm(sub(J.nhp, J.fhp));
    }
    J.front = front; J.tw = s._tw;
    if (x.post) x.post(J, f, V);
    // neck a little longer than in the stick figure (a real head is bigger)
    J.head = add(J.sh, mul(sub(J.head, J.sh), 1.42));
    // the solid body is thicker than the stick figure: lift what would sink into the floor (soft, so nothing jumps)
    const fl = x.floor || 0, up = (k, r) => { J[k][1] = smax(J[k][1], r + fl); };
    if (!a.noground) {
      const h0 = J.hip[1], s0 = J.sh[1];
      up('hip', 10); up('mid', 9.5); up('mid2', 9.5); up('sh', 9.5); up('head', 10.5);
      const dh = J.hip[1] - h0, ds = J.sh[1] - s0;
      J.nhp[1] += dh; J.fhp[1] += dh; J.ns[1] += ds; J.fs[1] += ds;
      ['ne', 'fe'].forEach(k => up(k, 4)); ['nk', 'fk'].forEach(k => up(k, 6));
      ['n', 'f'].forEach(k => {
        // toes that would go through the floor: lying or kneeling (knee low) = instep on the floor, plank (knee up) = on the toes, heel up; blended, so no jump
        const ft = J[k + 'f'], d = sub(J[k + 't'], ft), deepT = Math.min(1, Math.max(0, (1.5 + fl - ft[1] - d[1]) / 6)); if (!deepT) return;
        const w = Math.min(1, Math.max(0, (J[k + 'k'][1] - fl - 7) / 4)), e = mul(norm(mix(d, mul(norm(sub(ft, J[k + 'k'])), 10), (1 - w) * deepT)), 10);
        ft[1] = smax(ft[1], 2 + fl - Math.min(-3, e[1])); J[k + 't'] = add(ft, e);
      });
    }
    return J;
  }

  /* ---------- mesh: positions, normals, colours, indices (rebuilt per frame, ± 4 000 points) ---------- */
  let P, N, C, I, n;
  const reset = () => { P = []; N = []; C = []; I = []; n = 0; };
  const pt = (p, q, c) => { P.push(p[0], p[1], p[2]); N.push(q[0], q[1], q[2]); C.push(c[0], c[1], c[2]); return n++; };
  function grid(rows, cols, at, color) {   // closed tube: at(i, j) = point; normals from the neighbours
    const pts = []; for (let i = 0; i < rows; i++) { const r = []; for (let j = 0; j < cols; j++) r.push(at(i, j)); pts.push(r); }
    const b = n, cen = pts.map(r => mul(r.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / cols));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const du = sub(pts[Math.min(rows - 1, i + 1)][j], pts[Math.max(0, i - 1)][j]), dv = sub(pts[i][(j + 1) % cols], pts[i][(j + cols - 1) % cols]);
      let q = cross(dv, du); const out = sub(pts[i][j], cen[i]);
      if (V.len(q) < 1e-5) q = i < rows / 2 ? sub(cen[0], cen[1]) : sub(cen[rows - 1], cen[rows - 2]); else if (dot(q, out) < 0) q = mul(q, -1);
      pt(pts[i][j], norm(q), color(i / (rows - 1), j / cols, pts[i][j]));
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const k = (j + 1) % cols, A = b + i * cols + j, B = b + i * cols + k; I.push(A, B, A + cols, B, B + cols, A + cols); }
  }
  // value table: [[s, v1, v2, …], …] with smooth steps in between
  const table = (T, s) => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; let t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))); t = t * t * (3 - 2 * t); return a.map((v, k) => v + (b[k] - v) * t); };
  /* limb through three joints with a rounded bend; T = [s, half width sideways, half depth, shift to the front], s = 0 … 1 (middle joint) … 2 */
  function limb(A, B, D, lat, T, color, rows = 26, cols = 14, r = .16) {
    const pos = s => { const u = s - 1;   // bend rounded over ± r of the limb
      if (Math.abs(u) >= r) return u < 0 ? mix(A, B, s) : mix(B, D, u);
      const t = (u + r) / (2 * r), p = mix(A, B, 1 - r), q = mix(B, D, r); return mix(mix(p, B, t), mix(B, q, t), t); };
    const ring = []; let prev = null;
    for (let i = 0; i < rows; i++) {
      const s = 2 * i / (rows - 1), tg = norm(sub(pos(Math.min(2, s + .04)), pos(Math.max(0, s - .04))));
      let u = sub(lat, mul(tg, dot(lat, tg))); if (V.len(u) < .25) u = prev ? sub(prev, mul(tg, dot(prev, tg))) : cross(tg, Math.abs(tg[1]) < .8 ? [0, 1, 0] : [1, 0, 0]);
      u = norm(u); prev = u; ring.push([pos(s), u, cross(tg, u), table(T, s)]);
    }
    grid(rows, cols, (i, j) => { const [c, u, w, v] = ring[i], e = j / cols * 2 * Math.PI; return add(c, add(mul(u, Math.cos(e) * v[1]), mul(w, Math.sin(e) * v[2] + (v[3] || 0)))); }, (t, e, p) => color(t * 2, p));
  }
  function ellipsoid(c, u, v, w, ru, rv, rw, color, rows = 14, cols = 18) {   // v = the long axis
    grid(rows, cols, (i, j) => { const t = i / (rows - 1) * Math.PI, e = j / cols * 2 * Math.PI, k = Math.max(.002, Math.sin(t)); return add(c, add(mul(v, -Math.cos(t) * rv), add(mul(u, k * Math.cos(e) * ru), mul(w, k * Math.sin(e) * rw)))); }, (t, e, p) => color(p));
  }
  const ball = (c, r, col) => ellipsoid(c, [1, 0, 0], [0, 1, 0], [0, 0, 1], r, r, r, () => col, 18, 24);
  function rod(a, b, r, col, r2 = r) {   // cylinder with caps
    const t = norm(sub(b, a)), u = norm(cross(t, Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w = cross(t, u), m = 18;
    const st = n; for (let j = 0; j <= m; j++) { const e = j / m * 2 * Math.PI, d = add(mul(u, Math.cos(e)), mul(w, Math.sin(e))); pt(add(a, mul(d, r)), d, col); pt(add(b, mul(d, r2)), d, col); }
    for (let j = 0; j < m; j++) { const A = st + 2 * j; I.push(A, A + 1, A + 2, A + 1, A + 3, A + 2); }
    [[a, -1, r], [b, 1, r2]].forEach(([c, g, q]) => { if (q < .2) return; const o = pt(c, mul(t, g), col); for (let j = 0; j <= m; j++) { const e = j / m * 2 * Math.PI; pt(add(c, mul(add(mul(u, Math.cos(e)), mul(w, Math.sin(e))), q)), mul(t, g), col); } for (let j = 1; j <= m; j++) I.push(o, o + j, o + j + 1); });
  }
  function box(x0, x1, y0, y1, z0, z1, col) {
    const q = (a, b, c, d, m) => { const o = pt(a, m, col); pt(b, m, col); pt(c, m, col); pt(d, m, col); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); q([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
    q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  }
  const LEG = [[0, 8.2, 9.6, 0], [.3, 8.3, 9.4, 0], [.8, 6, 6.6, 0], [1, 5.5, 6, 0], [1.3, 5.3, 6.2, 1], [1.75, 3.5, 3.9, .3], [2, 3.3, 3.8, 0]];
  const ARM = [[0, 5.9, 6.2, 0], [.35, 4.8, 5.3, 0], [.85, 3.6, 3.9, 0], [1, 3.6, 3.8, 0], [1.25, 3.9, 3.8, 0], [1.8, 2.5, 2.5, 0], [2, 2.5, 2.4, 0]];
  const TRUNK = [[0, 7, 6, 0], [.06, 14.5, 10, -.8], [.17, 17.4, 11.6, -1.2], [.3, 15.6, 10.4, -.5], [.48, 13.2, 9, 0], [.68, 15.6, 10.8, .5], [.84, 18.6, 11.2, .7], [.925, 17.4, 9.4, .2], [.97, 11.5, 7.6, 0], [1, 6.6, 6.2, 0]];

  function person(J, K, opt = {}) {
    const sg = J.front ? -1 : 1;
    // trunk: one smooth body from pelvis to neck
    const d0 = norm(sub(J.mid, J.hip)), d1 = norm(sub(J.sh, J.mid)), pts = [add(J.hip, mul(d0, -9)), J.hip, J.mid, J.sh, add(J.sh, mul(d1, 5))], S = [0, 9, 39, 69, 74];
    const spine = d => { let i = 0; while (i < 3 && d > S[i + 1]) i++; const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(4, i + 2)], t = (d - S[i]) / (S[i + 1] - S[i]);
      const h = S[i + 1] - S[i], m1 = i ? mul(sub(p2, p0), h / (S[i + 1] - S[i - 1])) : sub(p2, p1), m2 = i < 3 ? mul(sub(p3, p1), h / (S[i + 2] - S[i])) : sub(p2, p1), t2 = t * t, t3 = t2 * t;
      return add(add(mul(p1, 2 * t3 - 3 * t2 + 1), mul(m1, t3 - 2 * t2 + t)), add(mul(p2, -2 * t3 + 3 * t2), mul(m2, t3 - t2))); };
    const R = 30, rings = []; for (let i = 0; i < R; i++) { const t = i / (R - 1), d = t * 74, tg = norm(sub(spine(Math.min(74, d + 1)), spine(Math.max(0, d - 1)))), lt = norm(mix(J.hlat, J.lat, Math.min(1, Math.max(0, (t - .2) / .6)))), u = norm(sub(lt, mul(tg, dot(lt, tg)))); rings.push([spine(d), u, mul(cross(tg, u), sg), table(TRUNK, t)]); }
    const sup = v => Math.sign(v) * Math.pow(Math.abs(v), .86);
    grid(R, 26, (i, j) => { const [c, u, w, v] = rings[i], e = j / 26 * 2 * Math.PI; return add(c, add(mul(u, sup(Math.cos(e)) * v[1]), mul(w, sup(Math.sin(e)) * v[2] + v[3]))); }, t => t < .4 ? K.shorts : t > .965 ? K.skin : K.shirt);
    const front = mul(cross(d1, J.lat), sg);
    // neck and head (the darker hair shows which way the person looks)
    const hu = norm(sub(J.head, J.sh)), hf = norm(sub(front, mul(hu, dot(front, hu)))), hl = cross(hu, hf), hc = J.head;
    rod(add(J.sh, mul(d1, 1)), mix(J.sh, hc, .75), 5, K.skin, 4.6);
    ellipsoid(hc, hl, hu, hf, 7.8, 10.8, 9.2, p => { const q = sub(p, hc), y = dot(q, hu) / 10.8, z = dot(q, hf) / 9.2; return y * .9 - z * .75 > .12 ? K.hair : K.skin; }, 26, 30);
    ellipsoid(add(hc, add(mul(hf, 8.9), mul(hu, -1.2))), hl, hu, hf, 1.5, 2.4, 1.9, () => K.skin, 8, 8);
    // limbs
    ['n', 'f'].forEach(s => {
      const hp = J[s + 'hp'], kn = J[s + 'k'], an = J[s + 'f'], to = J[s + 't'], sh = J[s + 's'], el = J[s + 'e'], ha = J[s + 'h'];
      limb(hp, kn, an, mul(J.hlat, -sg), LEG, t => t < .62 ? K.shorts : t > 1.72 ? K.sock : K.skin);
      const fd = norm(sub(to, an)), sd = norm(sub(an, kn)), dn = norm(sub(sd, mul(fd, dot(sd, fd)))), fl = cross(fd, dn), foot = [[0, 2.2, 2.2], [.12, 3.6, 3.6], [.45, 3.7, 3.3], [.72, 4.5, 2.6], [.9, 3.8, 2], [1, 1.6, 1]];
      const flat = Math.abs(dot(fd, sd)) > .85 ? cross(J.hlat, fd) : dn;   // pointed foot: no clear sole
      grid(14, 14, (i, j) => { const t = i / 13, v = table(foot, t), e = j / 14 * 2 * Math.PI, c = add(an, add(mul(fd, -5.5 + t * 22), mul(flat, 4 - v[2]))); return add(c, add(mul(norm(cross(fd, flat)), Math.cos(e) * v[1]), mul(flat, Math.sin(e) * v[2]))); }, () => K.shoe);
      ellipsoid(add(mix(sh, J.sh, .12), mul(d1, -1.5)), J.lat, d1, front, 7.4, 7.2, 7, () => K.shirt, 10, 12);
      limb(sh, el, ha, J.lat, ARM, t => t < .55 ? K.shirt : K.skin);
      const fa = norm(sub(ha, el)), low = ha[1] < 7 + (opt.floor || 0) && fa[1] < -.45;   // hand flat on the floor
      const hd = low ? norm([d1[0] + front[0] * .3, 0, d1[2] + front[2] * .3]) : fa, hw = low ? [0, 1, 0] : norm(cross(hd, J.lat)[0] || cross(hd, J.lat)[1] || cross(hd, J.lat)[2] ? cross(hd, J.lat) : [0, 1, 0]), hs = cross(hd, hw);
      ellipsoid(low ? add([ha[0], Math.max(2, ha[1] - 2), ha[2]], mul(hd, 4)) : add(ha, mul(hd, 2)), hs, hd, hw, opt.grip ? 3.6 : 3.8, low ? 7 : opt.grip ? 4.2 : 6, opt.grip ? 3.6 : 2.2, () => K.skin, 9, 12);
    });
  }

  /* ---------- equipment ---------- */
  function dumbbell(c, ax, K, k = 1) { rod(add(c, mul(ax, -8 * k)), add(c, mul(ax, 8 * k)), 1.6, K.ac2); [-1, 1].forEach(g => rod(add(c, mul(ax, g * 6.5 * k)), add(c, mul(ax, g * 14 * k)), 6.2 * k, K.ac)); }
  function floor(id, J, K) {
    const a = ANIM[id], J0 = lift(id, { k0: 0, k1: 0, e: 0 }), c0 = J0.hip[0];
    if (!a.noground && !(a.props || []).some(p => p.t === 'mat')) { const q = ['hip', 'sh', 'nf', 'ff', 'nh', 'fh'].map(k => J0[k][0]), lo = Math.min(...q), hi = Math.max(...q); floorDisc([(lo + hi) / 2, -.3, 0], Math.max(44, (hi - lo) / 2 + 24), K.floor); }
    (a.props || []).forEach(p => {
      if (p.t === 'mat') box(c0 + (p.dx || 0) - p.w / 2 - 4, c0 + (p.dx || 0) + p.w / 2 + 4, 0, .8, J.front ? -24 : -32, J.front ? 36 : 32, K.mat);
    });
  }
  function props(id, J, K) {
    const a = ANIM[id], x = X[id] || {}, J0 = lift(id, { k0: 0, k1: 0, e: 0 }), c0 = J0.hip[0];
    if (x.props) x.props({ J, J0, K, rod, ball, box, dumbbell, ellipsoid, V, loop });
    (a.props || []).forEach(p => {
      if (x.skip && x.skip.includes(p.t)) return;
      const src = p.fixed !== undefined && p.fixed !== false ? lift(id, { k0: p.fixed === true ? 0 : p.fixed, k1: p.fixed === true ? 0 : p.fixed, e: 0 }) : J, at = p.at ? src[p.at] : null, zc = at ? at[2] : 0;
      const both = k => k && k[0] === 'n' && J['f' + k.slice(1)] && V.len(sub([J[k][0], J[k][1], 0], [J['f' + k.slice(1)][0], J['f' + k.slice(1)][1], 0])) < 3;
      if (p.t === 'wall') box(at[0] + p.dx - 7, at[0] + p.dx - 4, 0, p.h || 125, -48, 48, K.wall);
      if (p.t === 'box') { const w = p.side === 'left' ? [at[0] + (p.dx || 0) - p.w + 4, at[0] + (p.dx || 0) + 4] : [at[0] + (p.dx || 0) - p.w / 2, at[0] + (p.dx || 0) + p.w / 2], cl = /hip|sh|mid|head/.test(p.at) ? 10 : 5, one = /^[nf]/.test(p.at) && !both(p.at) && !J.front; box(w[0], w[1], 0, Math.max(3, at[1] - cl), one ? zc - 22 : -26, one ? zc + 22 : 26, K.box); }
      if (p.t === 'db') { const h = [p.at]; if (both(p.at)) h.push('f' + p.at.slice(1)); h.forEach(k => dumbbell(J[k], J.front || k === 'hip' ? [0, 0, 1] : x.dbAxis || [1, 0, 0], K)); }
      if (p.t === 'kb') { const c = mix(J.nh, J.fh, .5), d = norm(sub(c, mix(J.ne, J.fe, .5))); loop(add(c, mul(d, 1)), d, [0, 0, 1], 5, 5, 1.5, K.ac2); ball(add(c, mul(d, 12)), 9, K.ac); }
      if (p.t === 'bar') { const c = mix(at, at[2] ? J['f' + p.at.slice(1)] : at, at[2] ? .5 : 0), o = p.at === 'sh' ? add(c, mul(norm(sub(J.sh, J.head)), -4)) : p.at === 'hip' ? add(c, mul(cross(norm(sub(J.mid, J.hip)), J.hlat), 13)) : c;
        rod(add(o, [0, 0, -58]), add(o, [0, 0, 58]), 1.5, K.ac2); if (!p.plain || id === 'H18') [-1, 1].forEach(g => rod(add(o, [0, 0, g * 46]), add(o, [0, 0, g * 51]), 17, K.ac)); }
      if (p.t === 'band' || p.t === 'cable') { const s0 = J0[p.from === 'sh' ? 'sh' : p.from], an = [s0[0] + p.dx * (J.front ? 1.25 : 1.1), s0[1] - p.dy, 0]; box(an[0] - 3, an[0] + 3, 0, an[1] + 10, -4, 4, K.box); const t = mix(J.nh, J.fh, .5), hit = V.len(sub(J.nh, J.fh)) < 14 || J.front ? [t] : [J.nh, J.fh]; hit.forEach(h => rod(an, h, 1.5, K.ac)); }
      if (p.t === 'band2') rod(src[p.a], src[p.b], 1.6, K.ac);
      if (p.t === 'miniband') loop(mix(J.nk, J.fk, .5), norm(sub(J.nk, J.nhp)), J.hlat, 17, 9, 1.8, K.ac);
      if (p.t === 'circ') { const o = add(at, [p.dx || 0, -(p.dy || 0), -(at[2] || 0)]); ball([o[0], Math.max(p.r, o[1]), 0], p.r, K.ac); }
      if (p.t === 'ball') ball(p.side ? add(at, [10, -4, 0]) : [at[0], at[1] - 5 - p.r, zc], p.r, K.ac);
      if (p.t === 'floorball') { const c = mix(src[p.a], src[p.b], .5), r = p.r === 'auto' ? Math.max(10, (J0[p.a][1] + J0[p.b][1]) / 4 - 1.5) : p.r - 1; ball([c[0], r, 0], r, K.ac); }
      if (p.t === 'ballmid') { const c = mix(src[p.a], src[p.b], .5); ball([c[0], c[1], (src[p.a][2] + src[p.b][2]) / 2], Math.max(8, V.len(sub(src[p.a], src[p.b])) / 2 - 4), K.ac); }
      if (p.t === 'roller') rod([at[0], at[1] - 5 - p.r, -28], [at[0], at[1] - 5 - p.r, 28], p.r, K.ac);
      if (p.t === 'disc') [-1, 1].forEach(g => rod([at[0], at[1], g * 46], [at[0], at[1], g * 51], 20, K.ac));
      if (p.t === 'pad') ['n', 'f'].forEach(s => box(J[s + 'f'][0] - 12, J[s + 'f'][0] + 14, 0, 1.4, J[s + 'f'][2] - 6, J[s + 'f'][2] + 6, K.ac));
      if (p.t === 'table') { box(at[0] - 36, at[0] + 36, at[1] + 3, at[1] + 6, -40, 40, K.box); [[-32, -36], [32, -36], [-32, 36], [32, 36]].forEach(([u, v]) => rod([at[0] + u, 0, v], [at[0] + u, at[1] + 3, v], 2, K.box)); }
      if (p.t === 'stick') { const d = norm(sub(J.sh, J.hip)), b = mul(cross(d, J.lat), -11); rod(add(add(J.hip, mul(d, -12)), b), add(add(J.sh, mul(d, 34)), b), 1.5, K.ac); }
      if (p.t === 'pulley') [J.nh, J.fh].forEach(h => rod(h, [h[0], 190, 0], 1, K.ac));
      if (p.t === 'rest' || p.t === 'bench45') { const A = src[p.a], B = src[p.b], d = norm(sub(B, A)), q = mul(cross(d, [0, 0, 1]), p.t === 'rest' ? -12 : -12); [-12, -4, 4, 12].forEach(z => rod(add(add(A, q), [0, 0, z - A[2]]), add(add(B, q), [0, 0, z - B[2]]), 3, K.box)); }
      if (p.t === 'sled') { const d = norm(sub(J.nf, J.hip)), c = [J.nf[0] + d[0] * 7, J.nf[1] + d[1] * 7, 0], q = [-d[1], d[0], 0]; [-18, -9, 0, 9, 18].forEach(z => rod(add(add(c, mul(q, -18)), [0, 0, z]), add(add(c, mul(q, 18)), [0, 0, z]), 3, K.box)); }
      if (p.t === 'hook') box(at[0] - 12, at[0] + 12, at[1] + 5, at[1] + 11, -24, 24, K.box);
      if (p.t === 'kpad') rod(add(at, [p.side * 9, -9, 0]), add(at, [p.side * 9, 9, 0]), 3.5, K.box);
    });
  }
  function floorDisc(c, R, col) { const o = pt(c, [0, 1, 0], col), m = 48; for (let j = 0; j <= m; j++) { const e = j / m * 2 * Math.PI; pt(add(c, [Math.cos(e) * R, 0, Math.sin(e) * Math.min(R, 52)]), [0, 1, 0], col); } for (let j = 1; j <= m; j++) I.push(o, o + j, o + j + 1); }
  function loop(c, ax, u, ru, rw, r, col) { const w = norm(cross(ax, u)), m = 22, q = []; for (let i = 0; i <= m; i++) { const e = i / m * 2 * Math.PI; q.push(add(c, add(mul(u, Math.cos(e) * ru), mul(w, Math.sin(e) * rw)))); } for (let i = 0; i < m; i++) rod(q[i], q[i + 1], r, col); }

  /* ---------- WebGL (one context for all figures) ---------- */
  let cv, gl, pr, buf, U, ok = null, lost = false;
  const VS = 'attribute vec3 p,n,c;uniform mat4 m;uniform vec4 s;uniform float far0;varying vec3 vn,vc;varying float vz;void main(){vec3 q=p;if(s.w>.5){q=vec3(p.x+s.x*p.y,s.z,p.z+s.y*p.y);}vn=n;vc=c;gl_Position=m*vec4(q,1.);vz=gl_Position.w-far0;}';
  const FS = 'precision highp float;varying vec3 vn,vc;varying float vz;uniform vec4 s;uniform vec4 k;uniform vec3 e,bg;void main(){if(s.w>.5){gl_FragColor=k;return;}vec3 n=normalize(vn);float d=dot(n,normalize(vec3(-.35,.8,.55)));float l=.62+.46*(d*.5+.5)*(d*.5+.5)+.12*max(0.,n.y);float r=pow(1.-max(0.,dot(n,e)),3.);vec3 c=vc*l+r*.10;gl_FragColor=vec4(mix(c,bg,clamp(vz*.0065,0.,.34)),1.);}';
  function init() {
    if (lost) return false;
    if (ok === null) { try { ok = setup(); } catch (e) { ok = false; } }
    return ok;
  }
  function setup() {
    if (!cv) { cv = document.createElement('canvas');   // iPhone may take the context away in the background: old figure now, new one again as soon as it is back
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; ok = null; toOld(); }); cv.addEventListener('webglcontextrestored', () => { lost = false; }); }
    gl = cv.getContext('webgl', { antialias: true, alpha: true, stencil: true, premultipliedAlpha: true });
    if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
    buf = ['p', 'n', 'c'].map(k => { const l = gl.getAttribLocation(pr, k); gl.enableVertexAttribArray(l); return [gl.createBuffer(), l]; }); buf.i = gl.createBuffer();
    U = {}; ['m', 's', 'k', 'e', 'bg', 'far0'].forEach(k => { U[k] = gl.getUniformLocation(pr, k); });
    return true;
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const THEME = {
    dark: { bg: '#202226', skin: '#C9CFDA', shirt: '#FBFCFE', shorts: '#566074', hair: '#566074', sock: '#FBFCFE', shoe: '#9AA3B5', ac: '#7D98FF', ac2: '#B9C6FF', mat: '#34406B', floor: '#2A2D33', box: '#666D7B', wall: '#4A4F5B', on: '#0B0D14', arrow: '#7D98FF', sh: .55 },
    light: { bg: '#EEEFF1', skin: '#B4BBC8', shirt: '#FFFFFF', shorts: '#2B303B', hair: '#2B303B', sock: '#FFFFFF', shoe: '#5D6576', ac: '#2448C8', ac2: '#5C78DA', mat: '#BCC8EC', floor: '#E2E4E8', box: '#A9B0BD', wall: '#CDD1D8', on: '#FFFFFF', arrow: '#2448C8', sh: .26 }
  };
  const kit = {}; const K = t => kit[t] || (kit[t] = Object.fromEntries(Object.entries(THEME[t]).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])));

  /* camera: yaw (0 = the old side / front view), pitch, light perspective */
  const DIST = 620;
  const cam = (yaw, pitch, c) => { const cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD), cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD);
    const r = [cy, 0, -sy], u = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp]; return { r, u, f, c, p: q => { const d = sub(q, c), w = DIST - dot(d, f); return [dot(d, r) * DIST / w, dot(d, u) * DIST / w]; } }; };
  const frames = {};
  function bounds(id, yaw, pitch) {   // frame around every pose of the loop
    const key = `${id}|${yaw}|${pitch}`; if (frames[key]) return frames[key];
    const a = ANIM[id], st = ANIMV.timeline(id).steps, Cm = cam(yaw, pitch, [0, 0, 0]); let b = [1e9, -1e9, 1e9, -1e9]; const pts = [];
    const take = (q, r) => { const p = Cm.p(q); b = [Math.min(b[0], p[0] - r), Math.max(b[1], p[0] + r), Math.min(b[2], p[1] - r), Math.max(b[3], p[1] + r)]; pts.push([p[0], p[1], r]); };
    const BONES = ['head-sh', 'sh-mid', 'mid-hip', 'ns-ne', 'ne-nh', 'fs-fe', 'fe-fh', 'nhp-nk', 'nk-nf', 'fhp-fk', 'fk-ff'].map(q => q.split('-'));
    st.forEach(s => [0, .25, .5, .75, 1].forEach(e => { const J = lift(id, { k0: s.from, k1: s.to, e }); Object.keys(J).forEach(k => { if (Array.isArray(J[k]) && k !== 'lat' && k !== 'hlat') take(J[k], k === 'head' ? 13 : /h$/.test(k) && k !== 'sh' ? 12 : /^(hip|sh|mid)/.test(k) ? 12 : 8); });
      BONES.forEach(([p, q]) => [.33, .67].forEach(x => take(mix(J[p], J[q], x), 7)));
      reset(); floor(id, J, K('dark')); props(id, J, K('dark')); for (let i = 0; i < P.length; i += 3) { take([P[i], Math.min(P[i + 1], 150), P[i + 2]], 0); if (P[i + 1] > 150) pts.push([...Cm.p([P[i], P[i + 1], P[i + 2]]), 0]); } }));
    b.pts = pts; return (frames[key] = b);
  }
  /* scale and room at the top: the caption (top left, CAPW x TOP px) may never cover the body or the equipment; only as much room as needed */
  const TOP = 40, CAPW = 142, PAD = 8, fits = {};
  function fit(id, b, w, h, cap, dpr) {
    const key = `${id}|${w}|${h}|${cap}`; if (fits[key]) return fits[key];
    for (let top = 0; ; top += 2) { const t = top * dpr, sc = Math.min((w - 2 * PAD * dpr) / (b[1] - b[0]), (h - 2 * PAD * dpr - t) / (b[3] - b[2])), cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2 + t / 2 / sc;
      if (!cap || top >= TOP || !b.pts.some(([x, y, r]) => (x - r - cx) * sc + w / 2 < CAPW * dpr && h / 2 - (y + r - cy) * sc < TOP * dpr)) return (fits[key] = { sc, ox: cx, oy: cy }); }
  }
  const ez = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const view = id => { const x = X[id] || {}; return [x.yaw ?? (ANIM[id].v === 'front' ? 22 : 32), x.pitch ?? 13]; };
  /* draw one figure on a 2D canvas. o = { theme, arrow, cap (room for the caption), txt (caption) } */
  function draw(el, id, f, o = {}) {
    if (!init()) return false;
    const x = X[id] || {}, [yaw, pitch] = view(id), th = o.theme || 'dark', k = K(th);
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(el.clientWidth * dpr) || 300, h = Math.round(el.clientHeight * dpr) || 200;
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    const b = bounds(id, yaw, pitch), { sc, ox, oy } = fit(id, b, w, h, !!o.cap, dpr);
    const Cm = cam(yaw, pitch, [0, 0, 0]);
    const J = lift(id, f); reset(); floor(id, J, k); const cast = I.length; person(J, k, { grip: x.grip ?? (ANIM[id].props || []).some(p => /^(db|bar|kb|band|cable)$/.test(p.t)) });
    props(id, J, k);
    const solid = I.length;
    if (o.arrow && f.gk != null && !(f.af === f.gk || (f.st && f.st.hold !== undefined))) (x.cue || ANIM[id].cue || []).forEach(j => {   // path of the key joint
      const q = []; for (let i = 0; i <= 22; i++) q.push(lift(id, { k0: f.af, k1: f.gk, e: ez(i / 22) })[j]); let L = 0; for (let i = 1; i < q.length; i++) L += V.len(sub(q[i], q[i - 1])); if (L < 8) return;
      const off = mul(Cm.f, 14), pos = d => { let s = 0; for (let i = 1; i < q.length; i++) { const l = V.len(sub(q[i], q[i - 1])); if (s + l >= d) return add(mix(q[i - 1], q[i], (d - s) / (l || 1)), off); s += l; } return add(q[q.length - 1], off); };
      const e = add(q[q.length - 1], off), bk = pos(Math.max(0, L - 10)); for (let d = 0; d < L - 11; d += 7) ellipsoid(pos(d), [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.7, 1.7, 1.7, () => k.arrow, 6, 8); rod(bk, e, 5, k.arrow, .1); });
    // matrix
    const sx = 2 * sc / w, sy = 2 * sc / h, { r, u, f: fw } = Cm, zn = DIST - 400, zf = DIST + 400, A = -(zf + zn) / (zf - zn), B = -2 * zf * zn / (zf - zn);
    const row = (v, s, o2) => [v[0] * s * DIST + fw[0] * o2 * s, v[1] * s * DIST + fw[1] * o2 * s, v[2] * s * DIST + fw[2] * o2 * s, -o2 * s * DIST];
    const X0 = row(r, sx, ox), Y0 = row(u, sy, oy), Z0 = [fw[0] * A, fw[1] * A, fw[2] * A, -DIST * A + B].map(v => v), W0 = [-fw[0], -fw[1], -fw[2], DIST];
    const M = new Float32Array([X0[0], Y0[0], Z0[0], W0[0], X0[1], Y0[1], Z0[1], W0[1], X0[2], Y0[2], Z0[2], W0[2], X0[3], Y0[3], Z0[3], W0[3]]);
    gl.viewport(0, cv.height - h, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - h, w, h);
    gl.clearColor(...k.bg, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    [P, N, C].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[i][0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(buf[i][1], 3, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.DYNAMIC_DRAW);
    gl.uniformMatrix4fv(U.m, false, M); gl.uniform3fv(U.e, fw); gl.uniform3fv(U.bg, k.bg); gl.uniform1f(U.far0, DIST);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.uniform4f(U.s, 0, 0, 0, 0); gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0);
    if (!ANIM[id].noground) {   // soft shadow on the floor: a few shifted copies, each darkens a point only once
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.depthMask(false);
      const S = [[.08, -.06], [.15, -.06], [.08, -.13], [.15, -.13], [.115, -.095]];
      S.forEach(([a1, a2], i) => { gl.stencilFunc(gl.NOTEQUAL, i + 1, 255); gl.uniform4f(U.s, a1, a2, 1, 1); gl.uniform4f(U.k, 0, 0, 0, k.sh / S.length * 1.5); gl.drawElements(gl.TRIANGLES, solid - cast, gl.UNSIGNED_SHORT, cast * 2); });
      gl.depthMask(true); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND);
    }
    const g = el.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(cv, 0, 0, w, h, 0, 0, w, h);
    const at2 = q => { const d = Cm.p(q); return [(d[0] - ox) * sc + w / 2, h / 2 - (d[1] - oy) * sc]; };
    if (x.over && o.arrow && J.tw > .5) {   // dashed check line (straight body / flat back), only in the end position
      g.save(); g.lineCap = 'round'; g.setLineDash([2 * dpr, 7 * dpr]); g.lineWidth = 3 * dpr; g.strokeStyle = THEME[th].ac; g.beginPath(); x.over(J).map(at2).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore(); }
    if (o.txt) {   // caption: what to do now (+ seconds left for reps)
      const fs = 15 * dpr, H = 28 * dpr, x0 = 12 * dpr, y0 = 10 * dpr; g.font = `700 ${fs}px Poppins,system-ui,sans-serif`; const W = g.measureText(o.txt).width + 26 * dpr, r = H / 2;
      g.fillStyle = THEME[th].ac; g.beginPath(); g.arc(x0 + r, y0 + r, r, Math.PI / 2, Math.PI * 1.5); g.arc(x0 + W - r, y0 + r, r, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
      g.fillStyle = THEME[th].on; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.txt, x0 + W / 2, y0 + r + dpr); }
    return true;
  }

  /* ---------- batch 1 (Vic 17-12-2026): camera and what the 2D pose cannot give ---------- */
  const ext = (a, b, k) => add(b, mul(sub(b, a), k)), two = fn => ['n', 'f'].forEach((s, i) => fn(s, i ? -1 : 1));
  X.L02 = { skip: ['db'], yaw: 52, pitch: 10, grip: true,   // feet a little apart, knees over the toes, dumbbell upright at the chest
    post: J => two((s, g) => { const bend = Math.min(1, Math.max(0, (80 - J.hip[1]) / 40)); J[s + 'f'][2] = g * 15; J[s + 'k'][2] = g * (13 + bend * 8); J[s + 't'] = add(J[s + 'f'], [9, 0, g * 4]);
      J[s + 'e'][2] = g * 15; J[s + 'h'] = [J[s + 'h'][0] + 2, J[s + 'h'][1] - 11, g * 4.5]; J[s + 'e'][1] -= 2; }),
    props: ({ J, K }) => dumbbell(add(mix(J.nh, J.fh, .5), [2, 0, 0]), [0, 1, 0], K, .95) };
  X.C03 = { yaw: 26, over: J => [J.nf, J.nhp, J.ns] };
  X.H15 = { yaw: 30,   // cue "Gewicht dicht langs de benen": the weights stay just in front of the legs
    post: J => two((s, g) => { const k = J[s + 'k'], o = J[s + 'h'], S = J[s + 's'], leg = o[1] > k[1] ? mix(k, J[s + 'hp'], Math.min(1, (o[1] - k[1]) / Math.max(1, J[s + 'hp'][1] - k[1]))) : mix(k, J[s + 'f'], (k[1] - o[1]) / 44);
      const hx = Math.min(o[0], leg[0] + 13), dx = hx - S[0]; J[s + 'h'] = [hx, S[1] - Math.sqrt(Math.max(1, 55 * 55 - dx * dx)), g * 17]; const m = mix(S, J[s + 'h'], .54); J[s + 'e'] = [m[0] + 1, m[1], g * 18]; }),
    over: J => [J.hip, J.sh, ext(J.hip, J.sh, .35)].map(p => add(p, mul(cross(norm(sub(J.sh, J.hip)), [0, 0, 1]), -16))) };
  X.C04 = { yaw: -24, pitch: 12, over: J => [mix(J.nf, J.ff, .5), J.hip, J.sh].map(p => add(p, [0, 0, 14])) };
  X.C01 = { yaw: 34, pitch: 20 };
  X.C02 = { yaw: 34, pitch: 14 };
  X.H09 = { yaw: 34, pitch: 14, grip: true,   // hands on the bar, outside the hips
    post: J => { const o = add(J.hip, mul(cross(norm(sub(J.mid, J.hip)), [0, 0, 1]), 13)); two((s, g) => { J[s + 'h'] = [o[0], o[1] + 1, g * 27]; const m = mix(J[s + 's'], J[s + 'h'], .5); J[s + 'e'] = [m[0], m[1] - 2, g * 29]; }); } };
  X.P04 = { yaw: 34, post: J => two((s, g) => { J[s + 'h'][2] = g * 3; J[s + 'e'][2] = g * 10; J[s + 'f'][2] = g * 16; J[s + 't'][2] = g * 19; J[s + 'k'][2] = g * 14; }) };
  X.C05 = { yaw: 34, pitch: 12, grip: true, post: J => { const m = mix(J.nh, J.fh, .5); J.nh = add(m, [3, 0, 0]); J.fh = add(m, [-3, 0, 0]); } };
  /* windshield wipers: the side view of anim.js cannot show the turn. Same start pose, the bent legs turn. Guided mode plans 8 per side,
     so a left step shows only left and a right step only right; without a side (timed, in a routine) both sides in turn.
     Own timelines under their own (not listed) names, so anim.js and its poses stay as they are. */
  const W0 = ANIM.C31.keys[0], ANG = [0, 62, -62], TO = { R: [{ to: 1, s: 2, lab: 'right' }, { to: 0, s: 1, lab: 'mid' }], L: [{ to: 2, s: 2, lab: 'left' }, { to: 0, s: 1, lab: 'mid' }] };
  const WIPE = { C31_3: [...TO.R, ...TO.L], C31_R: TO.R, C31_L: TO.L };
  Object.keys(WIPE).forEach(k => Object.defineProperty(ANIM, k, { enumerable: false, value: { ...ANIM.C31, keys: [W0, W0, W0], cue: ['nk'], tempo: WIPE[k] } }));
  X.C31_3 = X.C31_L = X.C31_R = { yaw: 34, pitch: 42, post: (J, f) => { const a = (ANG[f.k0] + (ANG[f.k1] - ANG[f.k0]) * f.e) * RAD, h = J.hip;
    const rot = (k, w) => { const d = sub(J[k], h), c = Math.cos(a * w), s = Math.sin(a * w); J[k] = add(h, [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c]); };
    ['nk', 'nf', 'nt', 'fk', 'ff', 'ft'].forEach(k => { J[k][2] *= .75; rot(k, 1); }); ['nhp', 'fhp'].forEach(k => rot(k, .45)); J.hlat = norm(sub(J.nhp, J.fhp));
    two((q, z) => { J[q + 'e'] = [J[q + 's'][0] + 4, 4, z * 45]; J[q + 'h'] = [J[q + 's'][0] + 6, 4, z * 70]; }); } };

  /* ---------- guided mode: canvas instead of the svg of anim.js, same classes, same loop position ---------- */
  const key = (id, side) => id !== 'C31' ? id : side === 'L' ? 'C31_L' : side === 'R' ? 'C31_R' : 'C31_3', has = id => !!X[key(id)], FRAME = 1000 / 30, SLOW = 33;
  const mq = q => { try { return matchMedia(q); } catch (e) { return { matches: false }; } }, mDark = mq('(prefers-color-scheme: dark)'), mStill = mq('(prefers-reduced-motion: reduce)');
  let slow = false, running = false, last = -1e9, cnt = 0, late = 0;
  const box0 = () => document.getElementById('guided');
  /* same call as ANIMV.svg, plus the side of the step; '' = not in this batch or no 3D here, then app.js takes the svg */
  function fig(id, cls = '', o = {}) {
    if (!has(id) || slow || !init()) return '';
    const k = key(id, o.side); let b; try { b = bounds(k, ...view(k)); } catch (e) { return ''; }
    const cap = /\bcap\b/.test(cls), ar = Math.min(2.4, Math.max(.8, (b[1] - b[0] + 8) / (b[3] - b[2] + 8 + (cap ? 20 : 0))));
    return `<canvas class="fig3 ${cls}" data-f3="${id}"${o.side ? ` data-side="${o.side}"` : ''}${o.secs === false ? ' data-secs="0"' : ''} style="aspect-ratio:${ar.toFixed(3)}" aria-hidden="true"></canvas>`;
  }
  function toOld() {   // put the svg figure back for every canvas on the screen
    const g = box0(); if (!g) return;
    g.querySelectorAll('canvas.fig3').forEach(el => { const still = el.classList.contains('still'); el.outerHTML = ANIMV.svg(el.dataset.f3, [...el.classList].filter(c => c !== 'fig3').join(' '), { tight: true, secs: el.dataset.secs !== '0', ...(still ? { pose: 0 } : {}) }); });
  }
  function paint(el, ts) {
    const id = key(el.dataset.f3, el.dataset.side), still = el.classList.contains('still'), theme = mDark.matches ? 'dark' : 'light', size = `${theme}|${el.clientWidth}x${el.clientHeight}`; let f, sig = size, txt = '';
    if (!el.clientWidth) return;
    if (still) f = { k0: 0, k1: 0, e: 0 };
    else if (mStill.matches) f = { k0: 0, k1: 0, e: 0, gk: ANIM[id].tempo[0].to || 1, af: 0 };   // reduced motion: start position + path
    else { f = ANIMV.frameAt(id, ts / 1000 / ANIMV.timeline(id).period); const s = Math.max(1, Math.ceil(f.left - 1e-6)); if (f.st.lab) txt = t('al_' + f.st.lab) + (el.dataset.secs !== '0' && f.st.d >= 1.5 ? ` · ${s} s` : ''); sig += `|${f.i}|${f.e.toFixed(4)}|${txt}`; }
    if (el._k === sig) return; el._k = sig;   // nothing changes during a hold
    const t0 = performance.now(); let good = false;
    try { good = draw(el, id, f, { theme, arrow: !still, cap: !still, txt }); } catch (e) { ok = false; }
    if (!good) return toOld();
    if (!still && ++cnt > 15) { if (performance.now() - t0 > SLOW) late++; if (cnt === 75) { if (late > 30) { slow = true; toOld(); } cnt = 15; late = 0; } }   // most pictures too slow for 30 a second: old figure until the app restarts (one hiccup does not count)
  }
  function loop(ts) {
    running = false; const g = box0(); if (!g || g.hidden || document.hidden) return;
    const c = g.querySelectorAll('canvas.fig3'); if (!c.length) return;
    if (ts - last >= FRAME - 2) { last = ts; c.forEach(el => paint(el, ts)); }
    if (!mStill.matches && g.querySelector('canvas.fig3:not(.still)')) kick();
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }
  if (box0()) {   // a new step: draw before the browser shows it, then keep moving
    new MutationObserver(() => { const g = box0(); if (g.hidden) return; const c = [...g.querySelectorAll('canvas.fig3')]; if (c.some(el => !el._k)) { last = performance.now(); c.forEach(el => { if (!el._k) paint(el, last); }); } if (c.length) kick(); }).observe(box0(), { childList: true, subtree: true });
    document.addEventListener('visibilitychange', kick); window.addEventListener('resize', kick);
    [mDark, mStill].forEach(m => m.addEventListener && m.addEventListener('change', kick));
  }
  return { has, fig, ids: () => [...new Set(Object.keys(X).map(k => k.split('_')[0]))], state: () => ({ ok, lost, slow }),
    lift: (id, f) => lift(key(id), f), draw: (el, id, f, o) => draw(el, key(id), f, o), timeline: (id, side) => ANIMV.timeline(key(id, side)), frameAt: (id, c, side) => ANIMV.frameAt(key(id, side), c) };   // tools and tests
})();
