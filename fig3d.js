'use strict';
/* DynamCore – solid figure (v2.9.0: 10 exercises, v2.10.0: 30, v2.11.0: 50, v2.12.0: 70, v2.13.0: 90, v2.14.0: all 133; own work, owned by DynamVic). Guided mode draws the
   exercises in X below with it; all other exercises keep the figure of anim.js, and so do the library and the exercise sheet, except the 16 in WRONG.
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
    const R = 30, rings = []; for (let i = 0; i < R; i++) { const t = i / (R - 1), d = t * 74, tg = norm(sub(spine(Math.min(74, d + 1)), spine(Math.max(0, d - 1)))), lt = norm(mix(J.hlat, J.lat, Math.min(1, Math.max(0, (t - .2) / .6)))), u = norm(sub(lt, mul(tg, dot(lt, tg)))), v = table(TRUNK, t);
      if (J.air) { const q = Math.max(0, 1 - ((t - .4) / .3) ** 2) * J.air * 3; v[2] += q; v[3] += q; }   // breathing in: the belly comes forward, the back stays
      rings.push([spine(d), u, mul(cross(tg, u), sg), v]); }
    const sup = v => Math.sign(v) * Math.pow(Math.abs(v), .86);
    grid(R, 26, (i, j) => { const [c, u, w, v] = rings[i], e = j / 26 * 2 * Math.PI; return add(c, add(mul(u, sup(Math.cos(e)) * v[1]), mul(w, sup(Math.sin(e)) * v[2] + v[3]))); }, t => t < .4 ? K.shorts : t > .965 ? K.skin : K.shirt);
    const front = mul(cross(d1, J.lat), sg);
    // neck and head (the darker hair shows which way the person looks)
    const hu = norm(sub(J.head, J.sh)), lk = J.look || front, hf = norm(sub(lk, mul(hu, dot(lk, hu)))), hl = cross(hu, hf), hc = J.head;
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
      const gv = J[s + 'hd'], hd = gv ? gv[0] : low ? norm([d1[0] + front[0] * .3, 0, d1[2] + front[2] * .3]) : fa, hw = gv ? gv[1] : low ? [0, 1, 0] : norm(cross(hd, J.lat)[0] || cross(hd, J.lat)[1] || cross(hd, J.lat)[2] ? cross(hd, J.lat) : [0, 1, 0]), hs = cross(hd, hw);
      ellipsoid(low ? add([ha[0], Math.max(2, ha[1] - 2), ha[2]], mul(hd, 4)) : add(ha, mul(hd, 2)), hs, hd, hw, opt.grip ? 3.6 : 3.8, low ? 7 : opt.grip ? 4.2 : 6, opt.grip ? 3.6 : 2.2, () => K.skin, 9, 12);
    });
  }

  /* ---------- equipment ---------- */
  function strap(A, B, r, ax, col) {   // flat band around two limbs: half a circle around A, half a circle around B
    const u = norm(sub(B, A)), w = norm(cross(ax, u)), m = 28, q = []; for (let i = 0; i <= m; i++) { const e = (i / m * 2 + .5) * Math.PI, d = add(mul(u, Math.cos(e)), mul(w, Math.sin(e))); q.push([add(i % m && i <= m / 2 ? A : i % m ? B : A, mul(d, r)), d]); }
    q.splice(m / 2 + 1, 0, [add(B, mul(q[m / 2][1], r)), q[m / 2][1]]); q[q.length - 1] = [add(B, mul(q[0][1], r)), q[0][1]]; q.push(q[0]);
    grid(q.length, 8, (i, j) => { const e = j / 8 * 2 * Math.PI; return add(q[i][0], add(mul(q[i][1], Math.cos(e) * 1), mul(ax, Math.sin(e) * 3.2))); }, () => col);
  }
  function dumbbell(c, ax, K, k = 1) { rod(add(c, mul(ax, -8 * k)), add(c, mul(ax, 8 * k)), 1.6, K.ac2); [-1, 1].forEach(g => rod(add(c, mul(ax, g * 6.5 * k)), add(c, mul(ax, g * 14 * k)), 6.2 * k, K.ac)); }
  function floor(id, J, K) {
    const a = ANIM[id], x = X[id] || {}, J0 = lift(id, { k0: 0, k1: 0, e: 0 }), c0 = J0.hip[0];
    if (x.mat) return box(x.mat[0], x.mat[1], 0, .8, x.mat[2], x.mat[3], K.mat);   // own place for the mat [x0, x1, z0, z1] or floor [centre, radius]
    if (x.disc) return floorDisc([x.disc[0], -.3, 0], x.disc[1], K.floor);
    if (!a.noground && !(a.props || []).some(p => p.t === 'mat')) { const q = ['hip', 'sh', 'nf', 'ff', 'nh', 'fh'].map(k => J0[k][0]), lo = Math.min(...q), hi = Math.max(...q); floorDisc([(lo + hi) / 2, -.3, 0], Math.max(44, (hi - lo) / 2 + 24), K.floor); }
    (a.props || []).forEach(p => {
      if (p.t === 'mat') box(c0 + (p.dx || 0) - p.w / 2 - 4, c0 + (p.dx || 0) + p.w / 2 + 4, 0, .8, J.front ? -24 : -32, J.front ? 36 : 32, K.mat);
    });
  }
  function props(id, J, K) {
    const a = ANIM[id], x = X[id] || {}, J0 = lift(id, { k0: 0, k1: 0, e: 0 }), c0 = J0.hip[0];
    if (x.props) x.props({ J, J0, K, rod, ball, box, dumbbell, ellipsoid, V, loop, strap });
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
    st.forEach(s => [0, .25, .5, .75, 1].forEach(e => { const J = lift(id, { k0: s.from, k1: s.to, e }); Object.keys(J).forEach(k => { if (Array.isArray(J[k]) && !/lat$|hd$|look/.test(k)) take(J[k], k === 'head' ? 13 : /h$/.test(k) && k !== 'sh' ? 12 : /^(hip|sh|mid)/.test(k) ? 12 : 8); });
      BONES.forEach(([p, q]) => [.33, .67].forEach(x => take(mix(J[p], J[q], x), 7)));
      reset(); floor(id, J, K('dark')); props(id, J, K('dark')); for (let i = 0; i < P.length; i += 3) { take([P[i], Math.min(P[i + 1], 150), P[i + 2]], 0); if (P[i + 1] > 150) pts.push([...Cm.p([P[i], P[i + 1], P[i + 2]]), 0]); } }));
    b.pts = pts; return (frames[key] = b);
  }
  /* scale and place: the caption (top left, cap x TOP px) may never cover the body or the equipment. First the figure moves aside, then it gets
     room at the top, only as much as needed: so it stays as large as possible */
  const TOP = 40, PAD = 8, fits = {};
  function fit(id, b, w, h, cap, dpr) {
    const key = `${id}|${w}|${h}|${cap}`; if (fits[key]) return fits[key];
    const pd = (h < 80 * dpr ? 3 : PAD) * dpr;   // library thumbnail: small margin
    for (let top = 0; ; top += 2) { const t = top * dpr, sc = Math.min((w - 2 * pd) / (b[1] - b[0]), (h - 2 * pd - t) / (b[3] - b[2])), cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2 + t / 2 / sc, free = Math.max(0, w / 2 - pd - (b[1] - b[0]) / 2 * sc);
      for (let i = 0; i <= 10; i++) { const mv = free * i / 10; if (!cap || top >= TOP || !b.pts.some(([x, y, r]) => (x - r - 2 - cx) * sc + w / 2 + mv < cap * dpr && h / 2 - (y + r + 2 - cy) * sc < TOP * dpr)) return (fits[key] = { sc, ox: cx - mv / sc, oy: cy }); } }
  }
  const ez = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const view = id => { const x = X[id] || {}; return [x.yaw ?? (ANIM[id].v === 'front' ? 22 : 32), x.pitch ?? 13]; };
  /* draw one figure on a 2D canvas. o = { theme, arrow, cap (width to keep free for the caption, in px; 0 = no caption), txt (caption) } */
  function draw(el, id, f, o = {}) {
    if (!init()) return false;
    const x = X[id] || {}, [yaw, pitch] = view(id), th = o.theme || 'dark', k = K(th);
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(el.clientWidth * dpr) || 300, h = Math.round(el.clientHeight * dpr) || 200;
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    const b = bounds(id, yaw, pitch), { sc, ox, oy } = fit(id, b, w, h, o.cap || 0, dpr);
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

  /* ---------- batch 2 (Vic 17-12-2026): the 20 most planned other exercises ----------
     w = J.tw (0 = start, 1 = end position). Where the side view of anim.js cannot give the pose, it is built here from the cues:
     torso() sets trunk and head by angles, arm() and leg() bend elbow and knee so that hand and foot reach their fixed place. */
  const dr = (el, az = 0) => [Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(az * RAD)], lr = (a, b, w) => a + (b - a) * w;
  const bend = (A, T, l1, l2, pole) => { const d = sub(T, A), u = norm(d), D = Math.min(V.len(d), l1 + l2 - .3), a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), q = norm(sub(pole, mul(u, dot(pole, u)))); return [add(A, add(mul(u, a), mul(q, h))), add(A, mul(u, D))]; };
  const arm = (J, s, T, pole) => { [J[s + 'e'], J[s + 'h']] = bend(J[s + 's'], T, 30, 26, pole); };
  const leg = (J, s, T, pole, toe = [1, 0, 0]) => { [J[s + 'k'], J[s + 'f']] = bend(J[s + 'hp'], T, 46, 44, pole); J[s + 't'] = add(J[s + 'f'], mul(norm(toe), 10)); };
  const torso = (J, hip, e1, e2, o = {}) => { const z1 = o.z1 || 0, z2 = o.z2 ?? z1, d1 = dr(e2, z2), r = (o.roll || 0) * RAD, la = [-Math.sin(z2 * RAD), 0, Math.cos(z2 * RAD)];
    J.front = false; J.hip = hip; J.mid = add(hip, mul(dr(e1, z1), 30)); J.sh = add(J.mid, mul(d1, 30)); J.mid2 = mix(J.mid, J.sh, .45); J.head = add(J.sh, mul(dr(o.head ?? e2, o.z3 ?? z2), 15));
    J.hlat = [-Math.sin(z1 * RAD), 0, Math.cos(z1 * RAD)]; J.lat = add(mul(la, Math.cos(r)), mul(cross(la, d1), Math.sin(r)));
    two((s, g) => { J[s + 's'] = add(J.sh, mul(J.lat, 16 * g)); J[s + 'hp'] = add(J.hip, mul(J.hlat, 8.5 * g)); }); };
  // bridge: shoulders, arms and whole foot stay on the floor, the pelvis goes up to a straight line knee – hip – shoulder
  const bridge = (J, z = 9.5, zk = z) => { const a = lr(0, 21, J.tw), S = [-58, 10, 0]; torso(J, add(S, mul(dr(a), 60)), 180 + a, 180 + a, { head: 178 }); two((s, g) => { arm(J, s, [-4, 4, g * 22], [0, -1, g]); leg(J, s, [46, 4, g * z], [0, 1, 0], [1, 0, g * .15]); J[s + 'k'][2] = g * zk; }); };
  const wall = (x0, h, K, box, z = 46) => box(x0, x0 + 3, 0, h, -z, z, K.wall);
  X.H01 = { yaw: 38, pitch: 14, post: J => bridge(J), over: J => [J.nk, J.nhp, J.ns] };
  X.H02 = { yaw: 38, pitch: 14, post: J => { bridge(J); const d = dr(lr(45, 20, J.tw)); J.fk = add(J.fhp, mul(d, 46)); J.ff = add(J.fhp, mul(d, 90)); J.ft = add(J.ff, mul([-d[1], d[0], -.15], 10)); } };
  X.H11 = { yaw: 44, pitch: 16, skip: ['miniband'],   // band above the knees, knees push out
    post: J => bridge(J, 13, lr(12.5, 17, J.tw)),
    props: ({ J, K, strap }) => { const A = mix(J.nhp, J.nk, .76), B = mix(J.fhp, J.fk, .76); strap(A, B, 7.6, norm(sub(mix(J.nk, J.fk, .5), J.hip)), K.ac); } };
  // lying on the side, seen from the front (n = top, f = bottom): the head rests on the bottom arm
  const side = J => { J.hip = [0, 17.5, 0]; J.mid = [-30, 17, 0]; J.mid2 = [-43, 17.5, 0]; J.sh = [-60, 18, 0]; J.head = [-75, 18.6, 0]; J.ns = [-60, 33, 0]; J.fs = [-60, 6, 0]; J.nhp = [0, 26, 0]; J.fhp = [0, 9, 0]; J.lat = J.hlat = [0, 1, 0]; J.fe = [-89, 5, 4]; J.fh = [-114, 5, 8]; };
  X.H03 = { yaw: 16, pitch: 24,   // hips and knees bent, feet stay together, only the top knee turns open; the hand feels that the pelvis stays still
    post: J => { side(J); const a = lr(-6, 52, J.tw), pole = [0, Math.sin(a * RAD), Math.cos(a * RAD)], toe = (s, q) => { const d = norm(sub(J[s + 'f'], J[s + 'k'])); return sub(q, mul(d, dot(q, d))); };
      leg(J, 'f', [63, 5, 2], [0, 0, 1]); J.fk[1] = 7; J.ft = add(J.ff, mul(norm(toe('f', [0, 0, 1])), 10)); leg(J, 'n', [63, 13.5, 2], pole); J.nt = add(J.nf, mul(norm(toe('n', pole)), 10)); arm(J, 'n', [-11, 36, 3], [0, 1, -.5]); } };
  X.H07 = { yaw: 16, pitch: 16,   // top leg a little back, toes a little down; top hand on the floor for balance
    post: J => { side(J); J.fk = [46, 8, 0]; J.ff = [90, 5, 0]; J.ft = [91, 4, 10]; const a = lr(-8, 30, J.tw), d = dr(a, -9); J.nk = add(J.nhp, mul(d, 46)); J.nf = add(J.nhp, mul(d, 90)); const q = [0, -.35, .94]; J.nt = add(J.nf, mul(norm(sub(q, mul(d, dot(q, d)))), 10)); arm(J, 'n', [-44, 4, 30], [0, 1, .3]); } };
  X.H22 = { yaw: 46, pitch: 18 };
  X.C24 = { yaw: -24, pitch: 13, over: J => [mix(J.nk, J.fk, .5), J.hip, J.sh].map(p => add(p, [0, 0, 14])),   // lower legs to the back, top hand on the hip
    post: J => { [['sh', 5], ['ns', 5], ['fs', 5], ['mid', 2.5], ['mid2', 3.5], ['head', 6]].forEach(([k, v]) => { J[k][1] += v; J[k][0] += 4.5; }); const up = J.hlat, d = dr(lr(178, 165, J.tw)); J.fe = [-53, 4.5, 2]; J.fh = [-56, 4, 27];
      J.fk = [46.5, 7, 0]; J.nk = [52, 17.5, 0]; J.ff = [45, 5, -44]; J.nf = [50.5, 14, -44]; two(s => { J[s + 't'] = add(J[s + 'f'], [5, 0, -8.6]); });
      J.fhp = add(J.fk, mul(d, 46)); J.hip = add(J.fhp, mul(up, 8.5)); J.nhp = add(J.fhp, mul(up, 17)); J.mid = mix(J.hip, J.sh, .5); arm(J, 'n', add(J.hip, add(mul(up, 17), [-6, 0, 4])), add(up, [0, 0, -.3])); } };
  X.L15 = { yaw: 34, pitch: 11, skip: ['wall'],   // on the ball of the foot, heel up
    post: J => two((s, g) => { const a = 42 * J.tw; J[s + 'f'][0] += 4 * J.tw; J[s + 't'] = add(J[s + 'f'], [10 * Math.cos(a * RAD), -10 * Math.sin(a * RAD), g * 1.5]); }), props: ({ K, box }) => wall(-15, 150, K, box) };
  // rowing under a table: head outside, hands on the edge stay put, body turns like a plank around the heels
  X.R19 = { yaw: -32, pitch: 9, skip: ['table'], over: J => [J.nf, J.nhp, J.ns],
    post: J => { const a = lr(8, 22.7, J.tw), F = [89, 4, 0], at = k => add(F, mul([-Math.cos(a * RAD), Math.sin(a * RAD), 0], k)); torso(J, at(90), 180 - a, 180 - a);
      two((s, g) => { J[s + 'f'] = add(at(0), [0, 0, g * 8]); J[s + 'k'] = add(at(44), [0, 0, g * 8.5]); J[s + 't'] = add(J[s + 'f'], [10 * Math.sin(a * RAD), 10 * Math.cos(a * RAD), g * 2]); arm(J, s, [-58, 80, g * 22], [1, -.4, g * .8]); J[s + 'hd'] = [[1, 0, 0], [0, 1, 0]]; }); },
    props: ({ K, box, rod }) => { box(-55, 34, 74, 78, -46, 46, K.box); [[-50, 41], [29, 41], [-50, -41], [29, -41]].forEach(([x, z]) => rod([x, 0, z], [x, 74, z], 2, K.box)); } };
  // on hands and knees: knees, feet and hands stay where they are
  const KN = [0, 6, 0], kneel = (J, s, g, z = 8.5) => { J[s + 'k'] = [0, 6, g * z]; J[s + 'f'] = [-44, 5, g * z]; J[s + 't'] = [-54, 4.5, g * z]; };
  X.M01 = { yaw: 32, pitch: 12, post: J => { const w = J.tw; torso(J, [0, 52, 0], lr(32, -8, w), lr(-18, 24, w), { head: lr(-82, 48, w) }); two((s, g) => { kneel(J, s, g); arm(J, s, [57, 3.5, g * 17], [-1, 0, g * .2]); }); } };
  X.M08 = { yaw: 40, pitch: 24,   // hips to the heels, both hands walk to one side
    post: J => { const w = J.tw, a = lr(90, 160, w), q = lr(0, 24, w); torso(J, [46 * Math.cos(a * RAD), 6 + 46 * Math.sin(a * RAD), 0], lr(7.6, 6, w), lr(7.6, -13, w), { z1: q * .45, z2: q, head: lr(0, -16, w) });
      two((s, g) => { kneel(J, s, g, 12); const e = add(J[s + 's'], mul(dr(0, 38), 53)); arm(J, s, mix([60, 3.5, g * 17], [e[0], 3.5, e[2]], w), [0, .6, g]); }); } };
  X.M14 = { yaw: 42, pitch: 22,   // one leg straight to the side, its foot stays flat; hips move back
    post: J => { const a = lr(90, 128, J.tw); torso(J, [46 * Math.cos(a * RAD), 6 + 46 * Math.sin(a * RAD), 0], lr(7.6, 5, J.tw), lr(7.6, 5, J.tw)); two((s, g) => arm(J, s, [59, 3.5, g * 17], [-.3, 0, g])); kneel(J, 'f', -1);
      const h = J.nhp, y = h[1] - 4; J.nf = [0, 4, h[2] + Math.sqrt(89.6 * 89.6 - y * y - h[0] * h[0])]; J.nk = mix(h, J.nf, 46 / 90); J.nt = add(J.nf, [10, 0, 1]); } };
  // half kneeling: knee and both feet stay put, the hip moves FORWARD (anim.js moves it back)
  X.M05 = { yaw: 32, pitch: 11, post: J => { const x = lr(0, 17, J.tw); torso(J, [x, 6 + Math.sqrt(46 * 46 - x * x), 0], lr(90, 94, J.tw), lr(88, 91, J.tw)); J.nhp[2] = 8.5; J.nk = [0, 6, 8.5]; J.nf = [-44, 5, 8.5]; J.nt = [-54, 4.5, 8.5]; leg(J, 'f', [54, 4, -10], [1, 1, 0]); two((s, g) => arm(J, s, add(J.hip, [1, 14, g * 16]), [-1, -.2, g * .9])); } };
  X.M13 = { yaw: 32, pitch: 11, skip: ['box'],   // rear foot on the couch, knee on the floor
    post: J => { const x = lr(3, 14, J.tw); torso(J, [8 + x, 7 + Math.sqrt(46 * 46 - x * x), 0], lr(80, 93, J.tw), lr(76, 91, J.tw)); J.nk = [8, 7, 8.5]; J.nf = [-13, 45.6, 8.5]; J.nt = [-23, 46, 8.5]; leg(J, 'f', [62, 4, -10], [1, 1, 0]); two((s, g) => arm(J, s, add(mix(J.fhp, J.fk, .55), [0, 9, g * 5 + 2]), [-1, 0, g])); },
    props: ({ K, box }) => box(-52, -17, 0, 41.5, -18, 34, K.box) };
  X.M16 = { yaw: -34, pitch: 11, skip: ['wall'],   // seen from behind, so the wall hides nothing; heel of the rear foot on the floor
    post: J => { const w = J.tw; torso(J, [lr(0, 4, w), lr(87, 80, w), 0], lr(75, 73, w), lr(77, 75, w)); leg(J, 'n', [-33.4, 4, 9], [1, 0, 0]); leg(J, 'f', [20, 4, -10], [1, 0, 0]); two((s, g) => { arm(J, s, [67, 148, g * 17], [0, -1, g * .5]); J[s + 'hd'] = [[0, 1, 0], [1, 0, 0]]; }); },
    props: ({ K, box }) => wall(69.5, 176, K, box) };
  X.M07 = { yaw: 34, pitch: 15, skip: ['band2'],   // towel around the foot, one end in each hand
    props: ({ J, K, rod }) => { const fd = norm(sub(J.nt, J.nf)), sd = norm(sub(J.nf, J.nk)), c = add(J.nf, add(mul(fd, 9), mul(sd, 6))), a = add(c, [0, 0, 5]), b = add(c, [0, 0, -5]); [[J.nh, a], [a, b], [b, J.fh]].forEach(([p, q]) => [0, 1, 2].forEach(i => rod(mix(p, q, i / 3), mix(p, q, (i + 1) / 3), 1.5, K.ac))); [J.nh, J.fh].forEach(h => rod(h, add(h, [-3, -11, 0]), 1.5, K.ac)); } };
  X.M04 = { yaw: 30, pitch: 15,   // long lunge, rear leg straight; the chest turns open towards the front leg and the arm goes up to the ceiling
    post: J => { const w = J.tw; torso(J, [-2, 50, 0], lr(6, 10, w), lr(8, 14, w), { roll: 62 * w, head: lr(0, 24, w) }); J.hlat = [0, 0, 1]; leg(J, 'n', [44, 4, 24], [1, 1, .2]); leg(J, 'f', [-83.6, 13.5, -10], [0, -1, 0], [6, -8, 0]); arm(J, 'f', [57, 3.5, -17], [-1, 0, -.4]);
      const p = lr(-90, 90, w) * RAD; arm(J, 'n', add(J.ns, mul([.03, Math.sin(p), Math.cos(p) - .11 * Math.max(0, 1 - 4 * w)], 54.5)), [-1, 0, 0]); } };
  X.M18 = { yaw: 40, pitch: 20,   // front shin diagonal in front of the pelvis, rear leg long to the back
    post: J => { const w = J.tw; torso(J, [0, 14, 0], lr(46, 14, w), lr(56, 3, w), { head: lr(66, -12, w) }); leg(J, 'n', [23, 5, -14], [.8, -.1, 1], [.5, 0, -1]); J.nk[1] = 7; leg(J, 'f', [-89, 5, -11], [0, -1, 0], [-1, 0, 0]); two((s, g) => arm(J, s, mix([50, 3.5, g * 21], [110, 4, g * 15], w), [-.2, lr(.2, -.6, w), g])); } };
  X.M09 = { yaw: -28, pitch: 28, cue: ['fk'],   // ankle on the other knee, hands hold that thigh and pull it closer
    post: J => { const w = J.tw; torso(J, [0, 10, 0], 180, 180, { head: 178 }); const a = lr(108, 125, w), b = lr(2, 16, w), T = dr(a), F = [-Math.sin(a * RAD), Math.cos(a * RAD), 0]; J.fk = add(J.fhp, mul(T, 46)); J.ff = add(J.fk, mul(dr(b), 44)); J.ft = add(J.ff, mul(dr(b + 90), 10));
      const an = add(J.fk, add(mul(T, -7), add(mul(F, 10.5), [0, 0, -9]))); leg(J, 'n', an, [.5, .25, 1], [.35, .9, .2]); two((s, g) => { J[s + 's'][0] += 3; J[s + 's'][1] += 2; arm(J, s, add(J.fhp, add(mul(T, 30), [0, 0, g * 10])), [0, .3, g]); }); } };
  X.M12 = { yaw: 50, pitch: 9, skip: ['wall'],   // forearm on the door frame stays put, the body steps through
    post: J => { const w = J.tw, x = lr(0, 13, w); torso(J, [x, lr(88, 86, w), lr(0, -3, w)], lr(90, 88, w), lr(90, 88, w)); leg(J, 'n', [26, 4, 10], [1, 0, 0]); leg(J, 'f', [-14, 4, -10], [1, 0, 0]);
      const y = J.fs[1] - 2; J.fe = [0, y, J.fs[2] - Math.sqrt(Math.max(1, 900 - J.fs[0] ** 2 - 4))]; J.fh = add(J.fe, [0, 26, 0]); J.fhd = [[0, 1, 0], [1, 0, 0]]; J.ne = add(J.ns, [-3, -29.7, 3]); J.nh = add(J.ne, [5, -25.5, 1]); },
    props: ({ K, box }) => { box(5, 15, 0, 186, -58, -45, K.box); box(8, 12, 0, 186, -86, -58, K.wall); } };

  /* ---------- batch 3 (Vic 17-12-2026): the next 20, built from the cues in the same way ---------- */
  const onHips = J => two((s, g) => arm(J, s, add(J.hip, [3, 13, g * 17.5]), [-.35, -.1, g])), hang = (J, out = 3) => two((s, g) => arm(J, s, add(J[s + 's'], [1, -55, g * out]), [-1, 0, g * .2]));
  const thumbUp = (J, s, d) => { J[s + 'hd'] = [d, norm(cross(d, [0, 1, 0]))]; };   // thumb to the ceiling
  const prone = (J, e1, e2, head) => { torso(J, [0, 10, 0], e1, e2, { head }); two((s, g) => { J[s + 'k'] = [-45.9, 7, g * 10]; J[s + 'f'] = [-89.8, 5.5, g * 11.5]; J[s + 't'] = [-99.5, 4, g * 12.5]; }); };
  const seat = (x0, x1, z0, z1, h, K, box, rod) => { box(x0, x1, h - 4, h, z0, z1, K.box); [[x0 + 3, z0 + 3], [x1 - 3, z0 + 3], [x0 + 3, z1 - 3], [x1 - 3, z1 - 3]].forEach(([x, z]) => rod([x, 0, z], [x, h - 4, z], 2, K.box)); };   // chair without a back
  const clone = (id, name, keys, tempo, cue) => Object.defineProperty(ANIM, name, { enumerable: false, value: { ...ANIM[id], keys: keys.map(k => ANIM[id].keys[k]), len: ANIM[id].len && keys.map(k => ANIM[id].len[k]), tempo, cue } });
  // hands and toes stay in place, one heel goes to the floor while the other knee bends
  X.M11 = { yaw: 30, pitch: 11, cue: [], post: J => { torso(J, [0, 81, 0], -41.9, -41.9, { head: -48 });
    two((s, g) => { arm(J, s, [86.3, 3.5, g * 18], [0, 1, g]); const a = 50 * (s === 'n' ? 1 - J.tw : J.tw) * RAD, t = [-35.6, 4, g * 9]; leg(J, s, add(t, [-10 * Math.cos(a), 10 * Math.sin(a), 0]), [1, .2, 0], [Math.cos(a), -Math.sin(a), 0]); }); } };
  // 90/90: feet wide and in place, both knees drop to one side, pelvis and trunk turn along; only the fingertips touch the floor. Seen from the front like in a mirror: right = right in the picture.
  // A left step shows only left (like the wipers)
  const SW = { M06_3: ANIM.M06.tempo, M06_R: ANIM.M06.tempo.slice(0, 2), M06_L: ANIM.M06.tempo.slice(2) };
  Object.keys(SW).forEach(k => clone('M06', k, [0, 0, 0], SW[k], ['km']));
  X.M06_3 = X.M06_L = X.M06_R = { yaw: 90, pitch: 28, mat: [-34, 70, -84, 84], post: (J, f) => { const v = [0, -1, 1], q = lr(v[f.k0], v[f.k1], f.e), p = q * 62; torso(J, [0, 11, 0], 120, 110, { z1: p, z2: p * .6, head: 97, z3: p * .45 });
    two((s, g) => { const pole = [0, Math.cos(q * Math.PI / 2), Math.sin(q * Math.PI / 2)]; leg(J, s, [50, 4.5, g * 42], pole); const kd = sub(J[s + 'k'], mix(J[s + 'hp'], J[s + 'f'], .5)), sd = norm(sub(J[s + 'f'], J[s + 'k']));
      J[s + 't'] = add(J[s + 'f'], mul(norm(mix([1, 0, 0], norm(sub(kd, mul(sd, dot(kd, sd)))), Math.abs(q))), 10)); arm(J, s, add(J[s + 's'], [-3, -55.4, g * 5]), [-1, 0, 0]); J[s + 'hd'] = [norm([-.15, -1, g * .1]), [1, 0, 0]]; }); J.km = mix(J.nk, J.fk, .5); } };
  // standing knee soft, pelvis level above the standing foot, hands feel the pelvis
  X.S01 = { yaw: 42, pitch: 10, post: J => { const w = J.tw; torso(J, [0, 92.4, 6 * w], 90, 90); leg(J, 'n', [1, 4, 8.5], [1, 0, 0]); const k = add(J.fhp, mul(dr(-32), 46)); leg(J, 'f', mix([1, 4, -8.5], add(k, mul(dr(-98), 44)), w), [1, .3, 0], dr(-8 * w)); onHips(J); } };
  // sitting: one hand under the seat, the ear goes to the other shoulder, nobody pulls at the head (anim.js stands)
  X.M15 = { yaw: 60, pitch: 9, cue: ['top'], post: J => { const a = 34 * J.tw * RAD, up = k => add(J.sh, [.6, k * Math.cos(a), -k * Math.sin(a)]); torso(J, [0, 52, 0], 90, 90); J.head = up(15); J.top = up(39); two((s, g) => leg(J, s, [43, 4, g * 12], [1, 1, 0], [1, 0, g * .12]));
      J.ns[1] -= 1.5; arm(J, 'n', [2, 55.5, 19.5], [-1, 0, .3]); J.nhd = [norm([.1, -.75, -.66]), norm([0, .66, -.75])]; arm(J, 'f', [30, 61, -13], [-.6, 0, -1]); },
    props: ({ K, box, rod }) => seat(-19, 19, -21, 21, 43, K, box, rod) };
  // forearms stay in place, the whole body slides back like a plank, feet on one towel
  X.C12 = { yaw: 26, pitch: 13, skip: ['pad'], over: J => [J.nf, J.nhp, J.ns], post: J => { const q = 28 * J.tw * RAD, S = [60 - 30 * Math.sin(q), 4.5 + 30 * Math.cos(q), 0], a = Math.asin((S[1] - 12) / 150) / RAD, d = dr(a); torso(J, sub(S, mul(d, 60)), a, a, { head: a - 8 });
      two((s, g) => { J[s + 'e'] = [60, 4.5, g * 16]; J[s + 'h'] = [85.5, 4, g * 11]; J[s + 'k'] = sub(J[s + 'hp'], mul(d, 46)); J[s + 'f'] = sub(J[s + 'hp'], mul(d, 90)); J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); }); },
    props: ({ J, K, box }) => box(J.nf[0] - 12, J.nf[0] + 16, 0, 1.6, -20, 20, K.ac) };
  // rear foot stays on the chair, front foot on the floor, the body goes straight down (anim.js: the rear foot leaves the chair)
  X.L07 = { yaw: 36, pitch: 11, skip: ['box'], post: J => { const w = J.tw; torso(J, [lr(5, 2, w), lr(83.5, 53, w), 0], 88, 88); leg(J, 'n', [42, 4, 9], [1, 1, 0]); leg(J, 'f', [-50, 48, -9], [.2, -1, 0], [-1, -.1, 0]); hang(J); },
    props: ({ K, box, rod }) => seat(-76, -42, -30, 12, 43, K, box, rod) };
  // on the side, forearm on the floor, inside of the top knee on the chair, lower leg free under it; hips up to one line
  X.H25 = { yaw: -22, pitch: 12, skip: ['box'], over: J => { const d = norm(sub(J.hip, J.sh)); return [add(J.hip, mul(d, 44)), J.hip, J.sh].map(p => add(p, [0, 0, 14])); },
    post: J => { const q = 45 * (1 - J.tw) * RAD, E = [-61, 4.5, 1], N = [45.5, 50, 0], Q = [45.5, 41.6, 0], D = Math.sqrt(5716 + 5520 * Math.cos(q));   // q = how far the hip hangs under the line shoulder - knee
      J.sh = bend([-61, 20.5, 0], Q, 30, D, [0, 1, 0])[0]; const u = norm(sub(Q, J.sh)); J.hip = add(J.sh, add(mul(u, (1484 + D * D) / (2 * D)), mul([u[1], -u[0], 0], 2760 * Math.sin(q) / D)));
      const d = norm(sub(J.sh, J.hip)), up = [d[1], -d[0], 0]; J.mid = mix(J.hip, J.sh, .5); J.mid2 = mix(J.mid, J.sh, .45); J.head = add(J.sh, mul(norm(add(d, [0, .08, 0])), 15)); J.lat = J.hlat = up; two((s, g) => { J[s + 's'] = add(J.sh, mul(up, 16 * g)); J[s + 'hp'] = add(J.hip, mul(up, 8.5 * g)); });
      J.fe = E; J.fh = [-64, 4, 26.5]; J.nk = N; J.nf = [49, 49, -43.8]; J.fk = add(J.fhp, mul(dr(lr(-9, -13, J.tw)), 46)); J.ff = add(J.fk, [2, -2, -43.8]); two(s => { J[s + 't'] = add(J[s + 'f'], [5, 0, -8.6]); }); arm(J, 'n', add(J.hip, add(mul(up, 17), [-6, 0, 4])), add(up, [0, 0, -.3])); },
    props: ({ K, box, rod }) => seat(35, 73, -54, 12, 44, K, box, rod) };
  // bear plank: knees 3 cm off the floor, trunk and pelvis still, the far hand taps the near shoulder
  X.C23 = { yaw: 62, pitch: 12, cue: ['fh'], post: J => { const w = J.tw; torso(J, [0, 55.5, 0], 2, 2, { head: -8 }); two((s, g) => { J[s + 'k'] = [3, 9.7, g * 10]; J[s + 'f'] = [-40.8, 13.2, g * 10]; J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); });
    arm(J, 'n', [60, 3.5, 16], [-1, 0, .3]); arm(J, 'f', add(mix([60, 3.5, -17], [64, 49, 11], w), [9 * Math.sin(Math.PI * w), 0, 0]), [-.2, -.6, -1]); } };
  // single-leg hinge: trunk and free leg turn around the hip like one beam, standing knee soft, pelvis level
  const hinge = J => { const w = J.tw, a = lr(90, 5, w), b = lr(-90, -175, w), d = dr(b); torso(J, [-9 * w, lr(93.2, 92, w), -5 * w], a, a, { head: a - 8 * w }); leg(J, 'f', [0, 4, -8.5], [1, 0, 0]); J.nk = add(J.nhp, mul(d, 46)); J.nf = add(J.nhp, mul(d, 89.5)); J.nt = add(J.nf, mul(dr(b + 90), 10)); hang(J, lr(4, 0, w)); };
  const beam = J => [J.nf, J.hip, J.sh, ext(J.hip, J.sh, .3)].map(p => add(p, [0, 17, 0]));
  X.H06 = { yaw: 34, pitch: 11, cue: ['sh'], over: beam, post: hinge };
  X.H14 = { yaw: 34, pitch: 11, cue: ['sh'], over: beam, skip: ['db'], grip: true, post: J => { hinge(J); arm(J, 'f', add(J.hip, add(mul(norm(sub(J.sh, J.hip)), 13), [0, 0, -17.5])), [-.3, .2, -1]); }, props: ({ J, K }) => dumbbell(J.nh, [1, 0, 0], K, .9) };
  // shoulder blades on the edge of the couch, the trunk turns around that edge; hands feel that the pelvis stays level
  X.H08 = { yaw: 34, pitch: 14, skip: ['box'], over: J => [J.nk, J.nhp, J.ns], post: J => { const w = J.tw, a = lr(35, 0, w), d = [Math.cos(a * RAD), -Math.sin(a * RAD), 0], m = [-d[1], d[0], 0], S = add([-50, 36, 0], add(mul(m, 10.8), mul(d, -10))); torso(J, add(S, mul(d, 60)), 180 - a, 180 - a, { head: lr(140, 168, w) });
      leg(J, 'n', [46.5, 4, 9], [0, 1, 0]); const e = dr(lr(38, 6, w)); J.fk = add(J.fhp, mul(e, 46)); J.ff = add(J.fhp, mul(e, 90)); J.ft = add(J.ff, mul([-e[1], e[0], -.1], 10)); two((s, g) => arm(J, s, add(J.hip, add(mul(d, -10), add(mul(m, 9), [0, 0, g * 14]))), [0, -.2, g])); },
    props: ({ K, box }) => box(-92, -50, 0, 36, -34, 34, K.box) };
  // sideways walking: one foot steps out, the other one follows; one step to each side, so the loop closes (anim.js moves only one leg)
  clone('H04', 'H04_2', [0, 0, 0, 0], [{ to: 1, s: 2, lab: 'step' }, { to: 2, s: 1, lab: 'close' }, { to: 3, s: 2, lab: 'step' }, { to: 0, s: 1, lab: 'close' }], ['nf', 'ff']);
  const WALK = [[-13, -1, -25], [0, 25, -25], [13, 25, 1], [0, 25, -25]];   // pelvis, right foot, left foot
  X.H04_2 = { yaw: 64, pitch: 11, skip: ['band2'], disc: [0, 60], post: (J, f) => { const A = WALK[f.k0], B = WALK[f.k1], q = A.map((v, i) => lr(v, B[i], f.e)); torso(J, [-8, 87, q[0]], 74, 78, { head: 88 });
      two((s, g) => { const i = g > 0 ? 1 : 2; leg(J, s, [0, 4 + (Math.abs(B[i] - A[i]) > 1 ? 6 * Math.sin(Math.PI * f.e) : 0), q[i]], [1, 0, g * .4], [1, 0, g * .12]); }); onHips(J); },
    props: ({ J, K, strap }) => strap(mix(J.nhp, J.nk, .76), mix(J.fhp, J.fk, .76), 7.6, norm(sub(mix(J.nk, J.fk, .5), J.hip)), K.ac) };
  // side plank on the knee (pose of C24), hips stay up, feet together, only the top knee opens
  X.H12 = { yaw: -24, pitch: 13, skip: ['band2'], post: J => { const w = J.tw, A = ANIMV.jointsAt('C24', 1, 1, 0).sh, B = ANIMV.jointsAt('H12', 0, 0, 0).sh; for (const k in J) if (Array.isArray(J[k]) && !/lat$/.test(k)) J[k] = add(J[k], [A[0] - B[0], B[1] - A[1], 0]); J.tw = 1; X.C24.post(J); J.tw = w; const F = J.nf, u = norm(sub(F, J.nhp)), k = sub(J.nk, J.nhp), p0 = norm(sub(k, mul(u, dot(k, u)))), a = 52 * w * RAD; leg(J, 'n', F, add(mul(p0, Math.cos(a)), mul(cross(p0, u), Math.sin(a)))); J.nt = add(J.nf, [5, 0, -8.6]); },
    props: ({ J, K, strap }) => strap(mix(J.nhp, J.nk, .76), mix(J.fhp, J.fk, .76), 7.6, norm(sub(mix(J.nk, J.fk, .5), J.hip)), K.ac) };
  // on the belly: chest and hands just off the floor, chin in, thumbs up
  X.H21 = { yaw: 44, pitch: 17, cue: ['ch'], post: J => { const w = J.tw; prone(J, lr(1, 5, w), lr(2, 19, w), lr(-4, 6, w)); J.ch = add(J.sh, [-4, 3, 30]);   // arrow beside the chest, not over the head
    two((s, g) => { const d = dr(lr(-6.3, -9.5, w), 180 - g * 14); J[s + 'e'] = add(J[s + 's'], mul(d, 30)); J[s + 'h'] = add(J[s + 's'], mul(d, 56)); thumbUp(J, s, d); }); } };
  // feet on a chair, hips and knees 90 degrees; the belly comes up with the breath, hands on it, shoulders still
  X.S03 = { yaw: -30, pitch: 18, skip: ['box'], post: J => { const w = J.tw; torso(J, [0, 10, 0], 180, 180, { head: 178 }); J.air = w; two((s, g) => { J[s + 'k'] = [3, 55.9, g * 8.5]; J[s + 'f'] = [46.6, 50.5, g * 8.5]; J[s + 't'] = add(J[s + 'f'], [1.5, 9.9, 0]); arm(J, s, [-25, 22.5 + 6 * w, g * 8], [0, -.3, g]); J[s + 'hd'] = [norm([.25, 0, -g]), [0, 1, 0]]; }); },
    props: ({ K, box, rod }) => seat(26, 66, -22, 22, 45, K, box, rod) };
  // ball between the knees: squeeze, so it gets narrower
  X.H24 = { yaw: 54, pitch: 20, skip: ['circ'], post: J => { torso(J, [0, 10, 0], 180, 180, { head: 178 }); two((s, g) => { arm(J, s, [-6, 4, g * 24], [0, -1, g]); leg(J, s, [44, 4, g * 11], [0, 1, 0], [1, 0, g * .1]); J[s + 'k'][2] = g * lr(15, 11.4, J.tw); }); },
    props: ({ J, K, ellipsoid }) => { const w = J.tw; ellipsoid(add(mix(J.nk, J.fk, .5), [1, 0, 0]), [0, 0, 1], [0, 1, 0], [1, 0, 0], lr(9.4, 5.8, w), lr(9.4, 11, w), lr(9.4, 11, w), () => K.ac, 18, 24); } };
  // lower back flat on the floor, shoulder blades off, arms beside the ears, legs long
  X.C06 = { yaw: 36, pitch: 16, post: J => { const w = J.tw, a = 17 * w; torso(J, [0, 10, 0], 180, 180 - a, { head: 180 - a * 1.4 }); two((s, g) => { const d = dr(lr(-3, 22, w)), u = norm(add(dr(lr(185, 156, w)), [0, 0, -g * .06])); J[s + 'k'] = add(J[s + 'hp'], mul(d, 46)); J[s + 'f'] = add(J[s + 'hp'], mul(d, 90)); J[s + 't'] = add(J[s + 'f'], mul(norm(add(d, [-d[1], d[0], 0])), 10));
    J[s + 'e'] = add(J[s + 's'], mul(u, 30)); J[s + 'h'] = add(J[s + 's'], mul(u, 56)); }); } };
  // star reach: standing knee bends above its foot, the free foot taps in front, to the side and behind (lines on the floor)
  const TAP = [[[4, 8, 9], [1, -.2, 0], [0, 91, 90]], [[44, 7.5, 2], [1, -.35, 0], [-7, 81, 84]], [[2, 7.5, 46], [1, -.35, .1], [-6, 81, 80]], [[-47, 11.5, 5], [.6, -.8, 0], [-2, 82, 70]]];   // foot, toe, [hip x, hip y, trunk angle]
  X.S02 = { yaw: 52, pitch: 22, cue: ['nf'], disc: [0, 66], post: (J, f) => { const A = TAP[f.k0], B = TAP[f.k1], q = A.map((v, i) => mix(v, B[i], f.e)); torso(J, [q[2][0], q[2][1], lr(0, -6, f.k0 || f.k1 ? (f.k1 ? f.e : 1 - f.e) : 0)], q[2][2], q[2][2], { head: 88 }); leg(J, 'f', [0, 4, -9], [1, 0, 0]); leg(J, 'n', add(q[0], [0, f.k0 === f.k1 ? 0 : 4 * Math.sin(Math.PI * f.e), 0]), [1, .2, .1], q[1]); onHips(J); },
    props: ({ K, rod }) => { const c = [3, .6, -7]; TAP.slice(1).forEach(([p]) => { const d = norm([p[0] - c[0], 0, p[2] - c[2]]); rod(add(c, mul(d, 18)), add(c, mul(d, 66)), .9, K.ac); }); } };
  // split stance, feet stay in place, rear heel up; the rear knee stops just above the floor (anim.js puts it on the floor)
  X.L11 = { yaw: 36, pitch: 11, post: J => { torso(J, [0, lr(79, 56, J.tw), 0], 90, 90); leg(J, 'n', [45, 4, 9], [1, 1, 0]); leg(J, 'f', [-51, 13, -9], [.3, -1, 0], [.35, -.94, 0]); hang(J); } };
  // Y, T and W seen from above, feet in front, so the letters stand upright: forehead on a towel, trunk still, only the arms come up, thumbs to the ceiling
  const YTW = [[62, -7, 62, -7], [34, 13, 34, 13], [92, 11, 92, 11], [126, 9, 40, 11]];   // upper arm: outwards, up; forearm: outwards, up
  X.R01 = { yaw: -76, pitch: 52, cue: ['nh', 'fh'], post: (J, f) => { prone(J, 2, 2, -3); const q = YTW[f.k0].map((v, i) => lr(v, YTW[f.k1][i], f.e)); two((s, g) => { const u = dr(q[1], g * q[0]), v = dr(q[3], g * q[2]); J[s + 'e'] = add(J[s + 's'], mul(u, 30)); J[s + 'h'] = add(J[s + 'e'], mul(v, 26)); thumbUp(J, s, v); }); },
    props: ({ J, K, box }) => box(J.head[0] - 9, J.head[0] + 12, .8, 2.6, -11, 11, K.ac) };

  /* ---------- batch 4 (Vic 17-12-2026): the next 20, built from the cues in the same way ---------- */
  const at3 = (f, v) => lr(v[f.k0], v[f.k1], f.e), fwd = J => cross(norm(sub(J.sh, J.mid)), [0, 0, 1]), beside = (J, k, z, x = 0, y = 0) => { J.ar = [J[k][0] + x, J[k][1] + y, z]; };
  // at3 = value per pose (more than two poses); fwd = where the chest looks (person seen from the side); beside = arrow next to the body, not hidden inside it
  // squat, d = depth (0 = standing, 1 = thighs level): feet a little apart and turned out, knees in line with the toes, heels on the floor, chest high
  const squat = (J, d) => { torso(J, [lr(0, -26, d), lr(93, 46, d), 0], lr(90, 61, d), lr(90, 64, d), { head: lr(90, 78, d) }); two((s, g) => leg(J, s, [0, 4, g * 15], [1, 0, g * .36], [9, 0, g * 3.6])); };
  X.L18 = { yaw: 52, pitch: 10, cue: ['ar'], post: J => { squat(J, J.tw); beside(J, 'hip', 25); two((s, g) => arm(J, s, add(J[s + 's'], [55, 1, -g * 3]), [0, -1, g * .3])); } };
  X.L19 = { yaw: 52, pitch: 10, cue: ['ar'], post: (J, f) => { squat(J, at3(f, [0, 1, .48])); beside(J, 'hip', 25); const d = norm(sub(J.sh, J.mid)), u = fwd(J); two((s, g) => arm(J, s, add(J.sh, add(mul(d, -11), add(mul(u, 21), [0, 0, g * 3]))), [0, -1, g * .7])); } };
  // heels on one towel: shoulder, hip and knee stay one line while the heels slide out, so the hips stay as high as they can
  const heels = (J, x, y, t) => { const S = [-58, 10, 0], k = sub(bend(S, [x, y, 0], 106, 44, [0, 1, 0])[0], S), a = Math.atan2(k[1], k[0]) / RAD; torso(J, add(S, mul(dr(a), 60)), 180 + a, 180 + a, { head: 178 }); two((s, g) => { arm(J, s, [-4, 4, g * 22], [0, -1, g]); leg(J, s, [x, y, g * 9], [0, 1, 0], dr(t)); }); };
  X.H27 = { yaw: 38, pitch: 14, skip: ['pad'], disc: [12, 92], cue: ['ar'], over: J => [J.nk, J.nhp, J.ns], post: (J, f) => { const w = at3(f, [0, .5, 1]); heels(J, lr(46, 84, w), 7, lr(30, 62, w)); beside(J, 'nf', 44, 0, -5); }, props: ({ J, K, box }) => box(J.nf[0] - 13, J.nf[0] + 9, 0, 1.6, -22, 22, K.ac) };
  // one heel far away, knee a little bent; the free leg moves along with the pelvis, which stays level
  X.H28 = { yaw: 40, pitch: 14, cue: ['ar'], over: J => [J.nk, J.nhp, J.ns], post: J => { const w = J.tw, H = [84, 6.2, 9], S = [-58, 10, 0], k = sub(bend(S, [H[0], H[1], 0], 106, 44, [0, 1, 0])[0], S), a = Math.atan2(k[1], k[0]) / RAD * w; torso(J, add(S, mul(dr(a), 60)), 180 + a, 180 + a, { head: 178 });
      two((s, g) => arm(J, s, [-4, 4, g * 22], [0, -1, g])); leg(J, 'n', H, [0, 1, 0], dr(60)); J.fk = add(J.fhp, mul(dr(lr(84, 80, w)), 46)); J.ff = add(J.fk, mul(dr(2), 44)); J.ft = add(J.ff, mul(dr(88), 10)); beside(J, 'hip', 24, 4, 8); } };
  // hinge, back flat, both weights hang under the shoulders and go up beside the waist, elbows along the body
  X.R10 = { yaw: 36, pitch: 11, over: J => [J.hip, ext(J.hip, J.sh, .1)].map(p => add(p, mul(fwd(J), -14))), post: J => { const w = J.tw; torso(J, [-17, 89, 0], 32, 32, { head: 25 }); two((s, g) => { leg(J, s, [0, 4, g * 10], [1, 0, g * .15], [1, 0, g * .15]); arm(J, s, mix(add(J[s + 's'], [-1, -54.5, g * 3]), [8, 90, g * 21], w), [-1, .6, g * .25]); }); } };
  // pose of S01 with the eyes closed
  const lids = ({ J, K, rod }) => { const fr = cross(norm(sub(J.sh, J.mid)), J.lat), u = norm(sub(J.head, J.sh)), q = norm(sub(fr, mul(u, dot(fr, u)))), l = cross(u, q); [-1, 1].forEach(g => { const p = i => { const x = 3.1 * g + 1.8 * i, y = .9 + i * i; return add(J.head, add(mul(l, x), add(mul(u, y), mul(q, 9.2 * Math.sqrt(1 - (x / 7.8) ** 2 - (y / 10.8) ** 2) + .15)))); }; for (let i = -2; i < 2; i++) rod(p(i / 2), p((i + 1) / 2), .55, K.hair); }); };
  X.S06 = { yaw: 66, pitch: 8, cue: [], post: J => X.S01.post(J), props: lids };
  // the wall is beside the body: the hand stays on it, both feet stay in place (anim.js: hand and rear foot let go); not as deep as L11
  X.L17 = { yaw: 36, pitch: 11, skip: ['wall'], cue: ['ar'], post: J => { torso(J, [0, lr(79, 63, J.tw), 0], 90, 90); leg(J, 'n', [45, 4, 9], [1, 1, 0]); leg(J, 'f', [-51, 13, -9], [.3, -1, 0], [.35, -.94, 0]); hang(J); arm(J, 'f', [14, 116, -45.5], [-.4, -1, 0]); J.fhd = [[0, 1, 0], [0, 0, 1]]; beside(J, 'hip', 36); },
    props: ({ K, box }) => box(-78, 70, 0, 160, -51, -48, K.wall) };
  // forearm plank, feet wide, hips level; one arm goes forward
  X.C20 = { yaw: 40, pitch: 17, over: J => [J.nf, J.nhp, J.ns], post: J => { const w = J.tw, S = [60, 34.5, 0], a = Math.asin((S[1] - 12) / 150) / RAD, d = dr(a); torso(J, sub(S, mul(d, 60)), a, a, { head: a - 8 }); two((s, g) => { const u = norm([-d[0], -d[1], g * .16]); J[s + 'k'] = add(J[s + 'hp'], mul(u, 46)); J[s + 'f'] = add(J[s + 'hp'], mul(u, 90)); J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); arm(J, s, [85.5, 4, g * 12], [-.3, -1, 0]); });
      arm(J, 'n', mix([85.5, 4, 12], [116, 39.5, 17], w), [-.3, -1, .1]); } };
  // on the side, hips and knees 90 degrees, knees stay together; the top arm opens, chest and eyes follow the hand
  Object.defineProperty(ANIM, 'M02_2', { enumerable: false, value: { ...ANIM.M02, noground: false, props: [] } });
  X.M02_2 = { yaw: 12, pitch: 46, mat: [-96, 62, -76, 66], post: J => { const w = J.tw, q = 66 * w * RAD, c = Math.cos(q), s = Math.sin(q), la = [0, c, -s]; J.hip = [0, 17.5, 0]; J.mid = [-30, lr(17, 15.5, w), -w]; J.mid2 = [-43, lr(17.5, 15, w), -2 * w]; J.sh = [-60, lr(18, 13.5, w), lr(2, -4, w)]; J.head = [-74.2, lr(13.4, 11.5, w), J.sh[2]]; J.hlat = [0, 1, 0]; J.lat = la; J.nhp = [0, 26, 0]; J.fhp = [0, 9, 0];
      J.ns = add(J.sh, mul(la, 15)); J.fs = add(J.sh, mul(la, -12)); J.fs[1] = Math.max(6, J.fs[1]); J.fk = [0, 7.5, 46]; J.ff = [44, 5, 45]; J.ft = [46, 4.5, 54.8]; J.nk = [1, 19, 45.5]; J.nf = [45, 16, 44.5]; J.nt = [47, 15, 54.2]; arm(J, 'f', [-60, 4, 57.6], [-1, 0, 0]); J.fhd = [[0, 0, 1], [0, 1, 0]];
      const p = lr(-22, 196.5, w) * RAD; J.ne = add(J.ns, mul([0, Math.sin(p), Math.cos(p)], 30)); J.nh = add(J.ns, mul([0, Math.sin(p), Math.cos(p)], 55.8)); const k = lr(0, 118, w) * RAD; J.look = [0, Math.sin(k), Math.cos(k)]; } };
  // knees under the hips, 3 cm off the floor; hands, toes and back do not move
  X.C09 = { yaw: 34, pitch: 6, cue: ['ar'], over: J => [J.hip, J.sh].map(p => add(p, [0, 15, 0])), post: J => { const w = J.tw; torso(J, [0, lr(52, 55.5, w), 0], lr(5.6, 2, w), lr(5.6, 2, w), { head: -6 }); two((s, g) => { J[s + 'k'] = [lr(2.4, 3, w), lr(6, 9.7, w), g * 10]; J[s + 'f'] = [-40.8, 13.2, g * 10]; J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); arm(J, s, [60, 3.5, g * 17], [-1, 0, g * .3]); }); J.ar = [13, lr(3, 18, w), 14]; J.top = add(J.sh, [0, 12, 0]); } };   // top: room in the picture for the dashed line above the back
  // sits with one buttock on the ball, that ankle on the other knee; hands and foot stay in place, the body rolls a few cm
  X.F02 = { yaw: 34, pitch: 15, skip: ['ball'], post: J => { const x = lr(-3.5, 3.5, J.tw); torso(J, [x, 17, 0], 139, 141, { head: 128 }); leg(J, 'f', [50, 4, -10], [0, 1, 0]); const T = norm(sub(J.fk, J.fhp)); leg(J, 'n', add(J.fk, add(mul(T, -7), add(mul([-T[1], T[0], 0], 10.5), [0, 0, 1]))), [.4, .3, 1], [.2, .9, -.4]); two((s, g) => arm(J, s, [-53, 3.5, g * 24], [-1, 0, g * .3])); },
    props: ({ J, K, ball }) => ball([J.hip[0] / 2 - 2, 5.5, 11], 5.5, K.ac) };
  // the far leg makes a big step back, then the body goes straight down; front knee above the ankle, rear knee just above the floor
  X.L08 = { yaw: 36, pitch: 11, disc: [-46, 80], cue: ['ar'], post: J => { const w = J.tw, v = Math.min(1, w * 1.35), q = v * v * (3 - 2 * v); torso(J, [lr(0, -45, w), lr(93, 56, w), 0], 90, 90); leg(J, 'n', [0, 4, 9], [1, lr(0, 1, w), 0]); leg(J, 'f', [lr(0, -96, q), lr(4, 13, q) + 6 * Math.sin(Math.PI * q), -9], mix([1, 0, 0], [.3, -1, 0], q), mix([1, 0, 0], [.35, -.94, 0], q)); hang(J); beside(J, 'hip', 28); } };
  // elbows beside the body press down, chest and shoulders come just off the floor, lower back stays down
  X.R20 = { yaw: 38, pitch: 17, grip: true, cue: ['pn', 'pf'], post: (J, f) => { const a = 9 * J.tw; torso(J, [0, 10, 0], 180, 180 - a, { head: 178 - a * .6 }); two((s, g) => { const E = [-32.3, 4, g * 25]; J[s + 'e'] = add(J[s + 's'], mul(norm(sub(E, J[s + 's'])), 30)); J[s + 'h'] = add(J[s + 'e'], [6.5, 25.2, 0]); J[s + 'hd'] = [[.25, .97, 0], [.97, -.25, 0]]; J['p' + s] = [-33, f.k0 ? 8 : lr(30, 8, f.e), g * 35]; leg(J, s, [46, 4, g * 9.5], [0, 1, 0], [1, 0, g * .1]); }); } };
  // same couch and turn as H08, both feet on the floor, both hands hold the weight on the hip crease
  X.H05 = { yaw: 34, pitch: 14, skip: ['box', 'db'], grip: true, cue: ['ar'], over: J => [J.nk, J.nhp, J.ns], post: J => { const w = J.tw, a = lr(35, 0, w), d = [Math.cos(a * RAD), -Math.sin(a * RAD), 0], m = [-d[1], d[0], 0], S = add([-50, 36, 0], add(mul(m, 10.8), mul(d, -10))); torso(J, add(S, mul(d, 60)), 180 - a, 180 - a, { head: lr(140, 160, w) });
      J.kg = add(J.hip, add(mul(d, lr(-14, -2, w)), mul(m, lr(15.5, 14, w)))); beside(J, 'hip', 24, 0, -8); two((s, g) => { leg(J, s, [46.5, 4, g * 11], [0, 1, 0], [1, 0, g * .1]); arm(J, s, add(J.kg, add(mul(d, -3), [0, 0, g * 15])), [-.2, .3, g]); }); },
    props: ({ J, K, box }) => { box(-92, -50, 0, 36, -34, 34, K.box); dumbbell(J.kg, [0, 0, 1], K, .95); } };
  // toes stay on the chair, hands on the floor; the body is one plank that turns around the feet
  X.R15 = { yaw: 34, pitch: 13, skip: ['box'], over: J => [J.nf, J.nhp, J.ns], post: J => { const a = Math.asin((lr(57, 27, J.tw) - 56) / 150) / RAD, d = dr(a), F = [-89, 56, 0]; torso(J, add(F, mul(d, 90)), a, a, { head: a - 6 }); two((s, g) => { J[s + 'f'] = add(F, [0, 0, g * 8]); J[s + 'k'] = add(J[s + 'f'], mul(d, 44)); J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); arm(J, s, [54, 3.5, g * 27], [-1, .9, g * .6]); }); },
    props: ({ K, box, rod }) => seat(-112, -72, -22, 22, 44, K, box, rod) };
  // stands on one leg, sits down slowly on a high chair and gets up again; the other foot stays off the floor in front
  X.L16 = { yaw: 40, pitch: 11, skip: ['box'], disc: [-12, 64], cue: ['ar'], post: J => { const w = J.tw; torso(J, [lr(-1, -40, w), lr(92, 58, w), lr(4, 2, w)], lr(90, 63, w), lr(90, 66, w), { head: lr(90, 80, w) }); leg(J, 'n', [0, 4, 8.5], [1, 0, 0]); const d = dr(lr(-52, -8, w)); J.fk = add(J.fhp, mul(d, 46)); J.ff = add(J.fhp, mul(d, 90)); J.ft = add(J.ff, mul([-d[1], d[0], 0], 10)); two((s, g) => arm(J, s, add(J[s + 's'], [55, 1, -g * 3]), [0, -1, g * .3])); beside(J, 'hip', 24); },
    props: ({ K, box, rod }) => seat(-64, -24, -21, 21, 47.5, K, box, rod) };
  // stick along the back: head, upper back and tailbone touch it; one hand behind the neck, one at the lower back; hips go back
  const stick = J => { const d = norm(sub(J.sh, J.hip)), b = mul(fwd(J), -13.6); return k => add(add(J.hip, b), mul(d, k)); };
  X.H20 = { yaw: -34, pitch: 11, skip: ['stick'], cue: ['ar'], post: J => { const w = J.tw, a = lr(90, 38, w); torso(J, [lr(0, -22, w), lr(92.6, 87.5, w), 0], a, a, { head: a + 8 }); two((s, g) => leg(J, s, [0, 4, g * 9.5], [1, 0, g * .1], [1, 0, g * .12])); const P = stick(J), d = norm(sub(J.sh, J.hip)), u = fwd(J); arm(J, 'f', add(P(69), [0, 0, -2]), add(mul(d, .45), add(mul(u, .35), [0, 0, -1]))); arm(J, 'n', add(P(17), [0, 0, 2]), add(mul(u, -.6), [0, 0, 1])); beside(J, 'hip', 24, 0, -4); J.top = P(87); },   // top: room in the picture for the end of the stick
    props: ({ J, K, rod }) => { const P = stick(J); rod(P(-14), P(94), 1.5, K.ac); } };
  // right hand and left knee work, left hand and right knee stay on the floor; elbow and knee meet under the belly, pelvis level
  X.C30 = { yaw: 38, pitch: 11, cue: ['ne', 'fk'], post: J => { const w = J.tw; torso(J, [0, 52, 0], 5, 5, { head: lr(0, -14, w) }); kneel(J, 'n', 1); arm(J, 'f', [59, 3.5, -17], [-1, 0, -.2]);
      const sw = (v, z, l) => mul(norm([Math.cos(v * RAD), Math.sin(v * RAD), z]), l), b = Math.sin(Math.PI * w); J.ne = add(J.ns, sw(lr(4, -127, w), lr(0, -.42, w), 30)); J.nh = add(J.ne, sw(lr(4, -26, w), lr(0, .1, w), 26)); J.fk = add(J.fhp, sw(lr(181, 323, w), lr(0, .12, w) - .3 * b, 46)); const q = lr(179, 197, w) - 14 * b; J.ff = add(J.fk, sw(q, lr(0, -.1, w), 44)); J.ft = add(J.ff, sw(q + lr(75, 30, w), 0, 10)); } };
  // forearm and feet stay on the floor, hips stay up; the top arm goes under the body and opens again, the chest turns along
  X.C15 = { yaw: -20, pitch: 10, over: J => [mix(J.nf, J.ff, .5), J.hip, J.sh].map(p => add(p, [0, 0, 14])), post: J => { const w = J.tw, a = 15.1 * RAD, up = [Math.sin(a), Math.cos(a), 0], d = [-Math.cos(a), Math.sin(a), 0], q = lr(-8, 80, w) * RAD, tn = k => add(mul(up, Math.cos(q * k)), [0, 0, Math.sin(q * k)]); J.sh = [-56.8, 50, 0]; J.hip = sub(J.sh, mul(d, 60)); J.mid = mix(J.hip, J.sh, .5); J.mid2 = mix(J.mid, J.sh, .45); J.head = add(J.sh, mul(norm(add(d, [0, .06, 0])), 15)); J.lat = tn(1); J.hlat = tn(.25);
      J.ns = add(J.sh, mul(J.lat, 16)); J.fs = add(J.sh, mul(up, -16)); J.nhp = add(J.hip, mul(J.hlat, 8.5)); J.fhp = add(J.hip, mul(J.hlat, -8.5)); J.fe = [-61, 4.5, 0]; J.fh = [-63, 4, 26]; const A = sub(J.hip, mul(d, 90)); leg(J, 'n', add(A, mul(up, 4.5)), [0, 0, 1], [.2, -.1, 1]); leg(J, 'f', add(A, mul(up, -5)), [0, 0, 1], [.2, -.1, 1]);
      const p = lr(92, -135, w) * RAD, R = lr(55.5, 50.4, w) - 6 * Math.sin(Math.PI * w); arm(J, 'n', add(J.ns, mul(norm([lr(.1, .42, w), Math.sin(p), Math.cos(p)]), R)), [0, -w, 1]); } };
  // in a doorway: feet at the frame, body straight and leaning back, hands stay on the frame; elbows go back, chest to the door
  X.R18 = { yaw: -34, pitch: 10, skip: ['wall'], grip: true, over: J => [J.nf, J.nhp, J.ns], post: J => { const a = lr(20, 4, J.tw), at = k => add([2, 4, 0], mul([-Math.sin(a * RAD), Math.cos(a * RAD), 0], k)); torso(J, at(90), 90 + a, 90 + a, { head: 90 + a * .5 }); two((s, g) => { J[s + 'f'] = add(at(0), [0, 0, g * 8.5]); J[s + 'k'] = add(at(44), [0, 0, g * 8.5]); J[s + 't'] = add(J[s + 'f'], [10, 0, g]); arm(J, s, [-2, 126, g * 37], [-1, -.4, g * .5]); }); },
    props: ({ K, box }) => [-1, 1].forEach(g => { const z = (u, v) => g > 0 ? [u, v] : [-v, -u]; box(-5, 9, 0, 172, ...z(39, 45), K.box); box(-1, 5, 0, 172, ...z(45, 72), K.wall); }) };

  /* ---------- batch 5 (Vic 18-12-2026): the next 20, built from the cues in the same way ---------- */
  const head3 = J => add(J.sh, mul(sub(J.head, J.sh), 1.42));   // where the head ends up (lift() makes the neck longer after post)
  const behindHead = (J, y = 0) => { const f = fwd(J), H = head3(J); two((s, g) => arm(J, s, add(H, add(mul(f, -8), [0, y, g * 4.5])), add(mul(f, .5), [0, 0, g]))); };   // fingers on the back of the head, elbows wide
  // side plank on the forearm (as C15): forearm on the floor, chest to the viewer, body one line from the feet to the head
  const sidePlank = J => { const a = 17 * RAD, up = [Math.sin(a), Math.cos(a), 0], d = [-Math.cos(a), Math.sin(a), 0]; J.sh = [-56.8, 50, 0]; J.hip = sub(J.sh, mul(d, 60)); J.mid = mix(J.hip, J.sh, .5); J.mid2 = mix(J.mid, J.sh, .45); J.head = add(J.sh, mul(norm(add(d, [0, .06, 0])), 15)); J.lat = J.hlat = up;
    J.ns = add(J.sh, mul(up, 16)); J.fs = add(J.sh, mul(up, -16)); J.nhp = add(J.hip, mul(up, 8.5)); J.fhp = add(J.hip, mul(up, -8.5)); J.fe = [-61, 4.2, 0]; J.fh = [-63, 4, 26]; arm(J, 'n', add(J.hip, add(mul(up, 17), [-6, 0, 4])), add(up, [0, 0, -.3])); return { up, d }; };
  // the top leg goes up slowly (about 30 degrees), the hip stays high, the bottom leg stays on the floor
  X.C25 = { yaw: -20, pitch: 10, over: J => [J.ff, J.hip, J.sh].map(p => add(p, [0, 0, 14])), post: J => { const { up, d } = sidePlank(J), A = sub(J.hip, mul(d, 90)), q = 32 * J.tw * RAD, u = add(mul(d, -Math.cos(q)), mul(up, Math.sin(q)));
    leg(J, 'f', A, [0, 0, 1], [.2, 0, 1]); J.nk = add(J.nhp, mul(u, 46)); J.nf = add(J.nhp, mul(u, 89.5)); J.nt = add(J.nf, mul(norm(add([0, 0, 1], mul(u, .2))), 10)); } };
  // high plank, hands under the shoulders; one knee comes to the chest, then the other; hips low and still
  X.P02 = { yaw: 40, pitch: 14, post: J => { const w = J.tw; two((s, g) => { const p = s === 'n' ? 1 - w : w;   // p = 1: knee at the chest; the foot lifts a little on the way
    // the hips stay low (cue), so the knee passes just above the floor and the soft floor guard makes the leg up to 10 % shorter for that moment
    leg(J, s, [lr(-85.6, 4, p), lr(13.6, 18.4, p) + 6 * Math.sin(Math.PI * p), g * 9.5], [1, -.3, 0], mix([2.6, -9.6, 0], [-2, -9.8, 0], p)); }); } };
  // high plank, feet wide; one hand taps the other shoulder, the hips do not swing
  X.C07 = { yaw: 56, pitch: 20, post: J => { const w = J.tw; two((s, g) => { J[s + 'f'][2] = g * 21; J[s + 'k'][2] = g * 15; J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, g * 1.5]); }); arm(J, 'f', [57, 3.5, -17], [-1, 0, -.2]);
    arm(J, 'n', add(mix([57, 3.5, 17], add(J.fs, [3, -7, 2]), w), [0, 12 * Math.sin(Math.PI * w), 0]), [-.2, -.3, 1]); } };
  // arms straight at shoulder height, the band goes apart to the chest
  X.R03 = { yaw: 68, pitch: 30, grip: true, skip: ['band2'], cue: ['nh'], post: J => { const w = J.tw, z = lr(1, 79, w); torso(J, [0, 93, 0], 90, 90); two((s, g) => { leg(J, s, [0, 4, g * 10], [1, 0, 0], [1, 0, g * .12]); const d = dr(-3, g * z); J[s + 'e'] = add(J[s + 's'], mul(d, 30)); J[s + 'h'] = add(J[s + 's'], mul(d, 56)); J[s + 'hd'] = [d, [0, -1, 0]]; }); },
    props: ({ J, K, rod }) => rod(J.nh, J.fh, 1.6, K.ac) };
  // bridge on the heels; the heels walk away in small steps and back, the hips stay as high as they can (shoulder, hip and knee one line, as H27)
  X.H26 = { yaw: 38, pitch: 14, disc: [12, 92], over: J => [mix(J.nk, J.fk, .5), J.hip, J.sh], post: J => {   // the drawing steps out 39 cm with one foot, then the other; here the feet take turns, 19,5 cm per step (Q = how far the feet are out together, T = Q at each pose)
    const Q = J.nf[0] + J.ff[0] - 91.2, T = [0, 19.04, 39.07, 58.05, 78.04], p = T.slice(0, 4).map((t, i) => Math.min(1, Math.max(0, (Q - t) / (T[i + 1] - t)))), sn = Math.PI,
      F = { n: [45.6 + 19.5 * (p[0] + p[2]), 7 + 4.8 * (Math.sin(sn * p[0]) + Math.sin(sn * p[2]))], f: [45.6 + 19.5 * (p[1] + p[3]), 7 + 4.8 * (Math.sin(sn * p[1]) + Math.sin(sn * p[3]))] }, x = (F.n[0] + F.f[0]) / 2, S = [-58, 10, 0], k = sub(bend(S, [x, 7, 0], 106, 44, [0, 1, 0])[0], S), a = Math.atan2(k[1], k[0]) / RAD;
    torso(J, add(S, mul(dr(a), 60)), 180 + a, 180 + a, { head: 178 }); two((s, g) => { const p = F[s]; arm(J, s, [-4, 4, g * 22], [0, -1, g]); leg(J, s, [p[0], 7 + Math.max(0, p[1] - 4) * .6, g * 9], [0, 1, 0], dr(lr(30, 62, (p[0] - 45.6) / 39))); }); } };
  // calf raise: the ball of the foot stays on its place (B), the foot turns around it (t = angle of the foot, + = toes up); D = hip to ankle (90 = knee straight)
  const calf = (J, B, t, D) => { const fd = dr(t), A = add(sub(B, mul(fd, 12)), mul([-fd[1], fd[0], 0], 4)); torso(J, [A[0] - 2, A[1] + Math.sqrt(D * D - 4), 1], 90, 90); leg(J, 'n', A, [1, 0, 0], fd); leg(J, 'f', add(J.fhp, [-40, -50, -1]), [1, 0, 0], [-.3, -1, 0]); hang(J); return A; };
  // on one leg on the edge of a step: the heel goes below the step and up as high as it can, slowly
  X.L12 = { yaw: 40, pitch: 10, skip: ['box'], cue: ['ar'], post: J => { const A = calf(J, [10, 15, 9], lr(22, -38, J.tw), 89.9); beside(J, 'nf', 26, -6); },
    props: ({ K, box }) => box(6, 44, 0, 15, -20, 28, K.box) };
  // knee a little bent and kept so, on the floor
  X.L14 = { yaw: 40, pitch: 10, cue: ['ar'], post: J => { const w = J.tw, A = calf(J, [12, 0, 9], lr(0, -38, w), 87.5); J.ar = [A[0] - 8, lr(5, 22, w), 26]; } };   // ar: the heel goes up about 7 cm, the arrow is drawn longer
  // on the roller with the upper back, arms crossed in front of the chest, feet flat; the body rolls from the shoulder blades to the middle of the back
  X.F03 = { yaw: 34, pitch: 14, skip: ['roller'], post: J => { const w = J.tw; torso(J, [lr(4.5, -17.8, w), lr(14, 17.5, w), 0], 160, 172, { head: 176 }); two((s, g) => leg(J, s, [44, 4, g * 12], [0, 1, 0]));
    const f = fwd(J); arm(J, 'n', add(J.fs, add(mul(f, 9), [3, 0, 3])), [.3, .4, 1]); arm(J, 'f', add(J.ns, add(mul(f, 13), [5, 0, -3])), [.3, .4, -1]); },
    props: ({ K, rod }) => rod([-46, 9, -30], [-46, 9, 30], 9, K.ac) };
  // sits with the hands behind on the floor, hips up, both calves on the roller; rolls slowly forward and back, the feet turn in and out.
  // v3.0.0 (Vic 18-12-2026 "not natural"): trunk at one angle and the hands halfway the shoulder path, so the arms stay almost straight (they were bent out to the side)
  X.F04 = { yaw: 34, pitch: 14, skip: ['roller'], post: J => { const w = J.tw, x = lr(-10, 10, w), q = 35 * Math.sin(2 * Math.PI * w) * RAD; torso(J, [x, 18, 0], 140, 140, { head: 122 });
    two((s, g) => { arm(J, s, [-46, 3.5, g * 19], [-1, 0, g * .2]); leg(J, s, [x + 90, 24, g * 9], [0, 1, 0], [.25, Math.cos(q), -g * Math.sin(q)]); }); },
    props: ({ K, rod }) => rod([66, 9, -30], [66, 9, 30], 9, K.ac) };
  // roller under the shoulder blades, hips on the floor, hands behind the head; the upper back bends back over the roller
  X.M10 = { yaw: 22, pitch: 22, skip: ['roller'], post: J => { const w = J.tw; torso(J, [0, 12, 0], 158, lr(180, 192, w), { head: lr(182, 196, w) }); two((s, g) => leg(J, s, [44, 4, g * 12], [0, 1, 0])); behindHead(J, 1.5); },
    props: ({ K, rod }) => rod([-41.3, 9, -30], [-41.3, 9, 30], 9, K.ac) };
  // back and buttocks against the wall, legs long, heels 30 cm from it; the foot turns around the heel, the toes come up
  X.L13 = { yaw: 40, pitch: 10, skip: ['wall'], cue: ['nt'], post: J => { const q = lr(0, 32, J.tw) * RAD, A = [14 + 5.5 * Math.cos(q) - 4 * Math.sin(q), 5.5 * Math.sin(q) + 4 * Math.cos(q)]; torso(J, [-6, 90.3 + A[1] - 4, 0], 89, 89, { head: 91 }); two((s, g) => leg(J, s, [A[0], A[1], g * 9], [1, 0, 0], dr(q / RAD))); hang(J, 4); },
    props: ({ K, box }) => box(-19, -16, 0, 160, -46, 46, K.wall) };
  // bar on the upper back, hands wide on the bar; as L18: knees over the toes, heels down, chest high
  X.L03 = { yaw: -40, pitch: 12, skip: ['bar'], grip: true, cue: ['ar'], post: J => { squat(J, J.tw); beside(J, 'hip', -28); const B = add(J.sh, add(mul(norm(sub(J.sh, J.mid)), 2), mul(fwd(J), -7))); J.bar = B; J.top = add(B, [0, 19, 0]); two((s, g) => arm(J, s, add(B, [0, 0, g * 27]), [-.5, -1, g * .5])); },
    props: ({ J, K, rod }) => { rod(add(J.bar, [0, 0, -62]), add(J.bar, [0, 0, 62]), 1.5, K.ac2); [-1, 1].forEach(g => rod(add(J.bar, [0, 0, g * 47]), add(J.bar, [0, 0, g * 53]), 16, K.ac)); } };
  // inside the six-sided bar, hands on the side handles, arms long; hips back and down, back flat, chest high
  X.H18 = { yaw: 64, pitch: 20, skip: ['disc', 'bar'], grip: true, cue: ['ar'], post: J => { const w = J.tw, a = lr(90, 35, w); torso(J, [lr(0, -45, w), lr(93, 54, w), 0], a, a, { head: lr(90, 30, w) }); two((s, g) => { leg(J, s, [0, 4, g * 13], [1, 0, g * .3], [1, 0, g * .15]); arm(J, s, [J.sh[0] - 1, J.sh[1] - 55.8, g * 24], [-.3, 0, g]); }); beside(J, 'hip', 30); },
    props: ({ J, K, rod }) => { const c = mix(J.nh, J.fh, .5), y = c[1] - 8, P = [[38, 0], [19, 33], [-19, 33], [-38, 0], [-19, -33], [19, -33]].map(([x, z]) => [c[0] + x, y, z]); P.forEach((p, i) => rod(p, P[(i + 1) % 6], 1.6, K.ac2));
      [-1, 1].forEach(g => { rod([c[0] - 12, c[1], g * 24], [c[0] + 12, c[1], g * 24], 1.7, K.ac2); [-12, 12].forEach(x => rod([c[0] + x, c[1], g * 24], [c[0] + x, y, g * 33], 1.4, K.ac2)); rod([c[0], y, g * 33], [c[0], y, g * 68], 1.6, K.ac2); rod([c[0], y, g * 50], [c[0], y, g * 57], 24, K.ac); }); } };
  // as H25, but the top leg stays long: the shin lies on the chair just below the knee, the lower leg hangs free under the body
  X.C08 = { yaw: -22, pitch: 12, skip: ['box'], over: J => { const d = norm(sub(J.hip, J.sh)); return [add(J.hip, mul(d, 44)), J.hip, J.sh].map(p => add(p, [0, 0, 14])); },
    post: J => { X.H25.post(J); const u = norm(sub(J.nk, J.nhp)); J.nf = add(J.nk, mul(u, 44)); J.nt = add(J.nf, mul(norm([.5, 0, -.86]), 10)); },
    props: ({ K, box, rod }) => seat(38, 76, -21, 21, 44, K, box, rod) };
  // back against the wall from the start; slides down until the knees are at 90 degrees; feet stay, weight on the heels
  X.L04 = { yaw: 40, pitch: 10, skip: ['wall'], cue: ['ar'], post: J => { torso(J, [-46, lr(81, 48.5, J.tw), 0], 90, 90); two((s, g) => leg(J, s, [0, 4, g * 11], [.5, 1, 0])); hang(J, 5); beside(J, 'hip', 26); },
    props: ({ K, box }) => box(-61, -58, 0, 160, -50, 50, K.wall) };
  // sits on a chair with a backrest, hands behind the head; the upper back bends back over the top of the backrest, the lower back stays against it
  X.M17 = { yaw: 40, pitch: 12, skip: ['box', 'wall'], post: J => { const w = J.tw; torso(J, [0, 52, 0], lr(90, 96, w), lr(90, 128, w), { head: lr(92, 140, w) }); two((s, g) => leg(J, s, [45, 4, g * 12], [.3, 1, 0])); behindHead(J); },
    props: ({ K, box, rod }) => { seat(-18, 24, -22, 22, 45, K, box, rod); box(-21, -17, 45, 76, -22, 22, K.box); } };
  // squat to a chair behind: the buttocks just touch the seat; knees over the toes, arms forward (as L18)
  X.L01 = { yaw: 52, pitch: 10, skip: ['box'], cue: ['ar'], post: J => { squat(J, J.tw * .86); beside(J, 'hip', 25); two((s, g) => arm(J, s, add(J[s + 's'], [55, 1, -g * 3]), [0, -1, g * .3])); },
    props: ({ K, box, rod }) => seat(-62, -24, -21, 21, 44, K, box, rod) };
  // hands a little wider than the shoulders, elbows about 45 degrees out; the body stays one plank from the heels to the head
  X.R04 = { yaw: 36, pitch: 22, over: J => [J.nf, J.nhp, J.ns], post: J => { const F = [-89, 10, 0], a = Math.asin((lr(58.4, 17, J.tw) - 10) / 150) / RAD, d = dr(a); torso(J, add(F, mul(d, 90)), a, a, { head: a - 6 });
    two((s, g) => { J[s + 'f'] = add(F, [0, 0, g * 9]); J[s + 'k'] = add(J[s + 'f'], mul(d, 44)); J[s + 't'] = add(J[s + 'f'], [2.6, -9.6, 0]); arm(J, s, [55, 3.5, g * 24], [-1, .5, g]); }); } };
  // reverse lunge (as L08) with a weight in each hand, trunk upright
  X.L10 = { yaw: 36, pitch: 11, disc: [-46, 80], skip: ['db'], grip: true, cue: ['ar'], post: J => { X.L08.post(J); hang(J, 8); }, props: ({ J, K }) => two(s => dumbbell(J[s + 'h'], [1, 0, 0], K, .95)) };
  // short dip with the arms back; jump about 10 cm high with the arms up; land softly into the dip, knees over the toes
  X.P06 = { yaw: 52, pitch: 10, cue: ['ar'], post: J => { const w = J.tw, v = Math.min(1, Math.max(0, (w - .62) / .38)), h = 10 * v * v * (3 - 2 * v); squat(J, lr(.55, 0, Math.min(1, w / .62)));
    if (h) for (const k in J) if (Array.isArray(J[k]) && !/lat$/.test(k)) J[k] = add(J[k], [0, h, 0]);
    two((s, g) => { J[s + 't'] = add(J[s + 'f'], mul(norm(mix([9, 0, g * 3.6], [4, -9, g * 1.5], v)), 10)); arm(J, s, add(J[s + 's'], add(mul(dr(lr(-115, 85, w)), 55), [0, 0, g * 3])), [0, -1, 0]); }); beside(J, 'hip', 25); } };

  /* ---------- batch 6 (Vic 18-12-2026): the last 43, built from the cues in the same way ---------- */
  // front view: hands together on a band or a weight. Both hands go to the same point; if a shoulder cannot reach it, the point moves closer, so the hands stay together
  const together = (J, T, pole, d = 2.5) => { const o = J.sh; for (let i = 0; i < 30 && ['ns', 'fs'].some((k, j) => V.len(sub(J[k], add(T, [j ? -d : d, 0, 0]))) > 54); i++) T = mix(o, T, .97); two((s, g) => arm(J, s, add(T, [g * d, 0, 0]), [g * pole[0], pole[1], pole[2]])); };
  const chop = J => together(J, add(mix(J.nh, J.fh, .5), [0, 0, 26 - mix(J.nh, J.fh, .5)[2]]), [1, -.5, -.3]);   // diagonal band pull: path of the 2D hands, about 26 cm in front of the body
  const toesFwd = J => two(s => { const z = J[s + 'k'][2], d = z * Math.abs(z) / (Math.abs(z) + 3) - z; ['k', 'f'].forEach(q => { J[s + q][2] += d; }); J[s + 't'] = add(J[s + 'f'], [(J[s + 'f'][0] - J.hip[0]) * .12, 0, 10]); });   // walking, front view: toes always to the front, and the knee of the straight leg comes forward smoothly (no jump)
  const wideFeet = (J, z = 22) => two((s, g) => { J[s + 'k'][2] = g * (z * .65); J[s + 'f'][2] = g * z; J[s + 't'][2] = g * (z + 1); });
  /* fixes of Vic's list 18-12-2026 (v3.0.0): shift = move the whole figure; kneelF = kneeling seen from the front (x = sideways, +z = forward): knee on the mat
     under the hip, shin and foot flat to the BACK (the 2D front view has no depth, so the shin pointed forward: the knee looked bent the wrong way) */
  const shift = (J, v) => { for (const k in J) if (Array.isArray(J[k]) && typeof J[k][0] === 'number' && !/lat$|look/.test(k)) J[k] = add(J[k], v); };
  const kneelF = (J, s) => { const h = J[s + 'hp']; J[s + 'k'] = [h[0], 6, h[2] - 2]; J[s + 'f'] = [h[0], 5, h[2] - 46]; J[s + 't'] = [h[0], 4, h[2] - 56]; };
  const kneelDown = J => shift(J, [0, 52 - J.hip[1], 0]);   // hip 46 cm above the knee on the mat
  const halfKneel = J => { kneelDown(J); kneelF(J, 'n'); leg(J, 'f', [J.fhp[0] - 6, 4, 44], [0, 1, .2], [0, 0, 1]); };   // rear knee down, front foot flat, front knee about 90°
  const KMAT = [-48, 48, -66, 56];
  // arms hang beside the body, outside the trunk (they hung inside it: no arms visible), elbows a little back
  const carry = J => { toesFwd(J); two((s, g) => arm(J, s, [J[s + 's'][0] + g * 6, J[s + 's'][1] - 54, 1.5], [0, 0, -1])); };
  X.F01 = { yaw: 30, pitch: 14 };
  // feet flat on the plate: the plate stands square to the sled (52°), toes along the plate; a closed plate instead of five loose bars (the feet showed through the gaps)
  X.L06 = { yaw: 36, pitch: 12, skip: ['sled'], post: J => two(s => { J[s + 't'] = add(J[s + 'f'], [-7.9, 6.2, 0]); }),
    props: ({ J, K, rod }) => { const d = [.616, .788, 0], q = [-.788, .616, 0], c = add(mix(J.nf, J.ff, .5), mul(d, 7)); c[2] = 0; for (let z = -21; z <= 21; z += 3.5) rod(add(c, add(mul(q, -15), [0, 0, z])), add(c, add(mul(q, 21), [0, 0, z])), 3, K.box); } };
  // hands and knees: the arm goes from the ceiling down and under the chest to the other side; the trunk turns with it and the near shoulder goes down
  X.M03 = { yaw: 34, pitch: 18, cue: ['nh'],
    post: J => { const w = J.tw; torso(J, [0, 52, 0], lr(4, 0, w), lr(4, -16, w), { roll: lr(30, -30, w), head: lr(-4, -40, w) }); two((s, g) => kneel(J, s, g)); arm(J, 'f', [58, 3.5, -17], [-1, 0, -.3]);
      const p = lr(90, -130, w) * RAD; arm(J, 'n', add(J.ns, [0, Math.max(5 - J.ns[1], 55 * Math.sin(p)), 55 * Math.cos(p)]), [-1, 0, 0]); } };
  // sits on the roller with the back of the thighs, hands on the floor behind with straight arms, hips up, legs long; the body rolls 20 cm, from the knee towards the buttock
  // v3.0.0 second round (Vic: "floating above the roll"): legs almost straight and sloping a little down, so the back of the thighs rests on the roller all through the roll
  X.F05 = { yaw: 30, pitch: 14, skip: ['roller'], post: J => { const x = lr(-10, 10, J.tw); torso(J, [x, 26.5, 0], 150, 150, { head: 128 });
    two((s, g) => { arm(J, s, [-52, 3.5, g * 19], [-1, 0, g * .2]); const u = norm([1, -.06, 0]); J[s + 'k'] = add(J[s + 'hp'], mul(u, 46)); J[s + 'f'] = add(J[s + 'hp'], mul(u, 90)); J[s + 't'] = add(J[s + 'f'], mul(norm([.45, .9, 0]), 10)); }); },   // straight legs
    props: ({ K, rod }) => rod([28, 9, -30], [28, 9, 30], 9, K.ac) };
  // skater hop: the body flies in an arc (about 12 cm high) from one leg to the other; legs and arms keep their length (the 2D mix shortened them, so the knee jumped forward)
  X.P07 = { yaw: 18, pitch: 10, post: (J, f) => { const m = f.k0 !== f.k1 ? Math.sin(Math.PI * f.e) : 0, F = { n: [J.nf[0], J.nf[1], 0], f: [J.ff[0], J.ff[1], 0] }, H = { n: [J.nh[0], J.nh[1], 4], f: [J.fh[0], J.fh[1], 4] };
    shift(J, [0, 12 * m, 0]); two((s, g) => { leg(J, s, add(F[s], [0, 12 * m + 4 * m, 0]), [0, .15, 1], [0, -.3 * m, 1]); arm(J, s, add(H[s], [0, 12 * m, 0]), [g, -.3, .3]); }); } };
  X.C11 = { yaw: 20, pitch: 10, post: carry };
  X.C10 = { yaw: 34, pitch: 14, post: J => wideFeet(J) };   // feet wide for balance
  // one-arm row: knee and hand of the other side on a bench (43 cm, seen from that side and the front); the rowing hand has its own dumbbell (the 2D drawing let a second one appear when the hands overlapped: it flickered)
  X.R05 = { yaw: 118, pitch: 22, skip: ['box', 'db'], grip: true,
    post: J => { const w = J.tw; torso(J, [0, 94, 0], 6, 6, { head: 8 }); J.fk = [0, 48.5, -12]; J.ff = [-44, 48, -12]; J.ft = [-53, 45, -12]; leg(J, 'n', [10, 5, 15], [1, 0, .2]);
      arm(J, 'f', [57, 45.5, -18], [-1, 0, -.3]); J.fhd = [[1, 0, 0], [0, 1, 0]]; arm(J, 'n', add(J.ns, [lr(0, -27, w), lr(-54, -13, w), 2]), [lr(-.2, -.6, w), 1, .2]); },
    props: ({ J, K, box, rod }) => { seat(-52, 66, -30, -2, 43, K, box, rod); dumbbell(J.nh, [1, 0, 0], K, .95); } };
  // the seat does not sink when the knees open (the 2D drawing lowers the body 10 cm): hips stay on the seat, feet on the foot rests; hands on the handles beside the seat
  X.H13 = { yaw: 20, pitch: 12, grip: true, post: J => { shift(J, [0, 70 - J.hip[1], 0]); two((s, g) => arm(J, s, [g * 26, 77, 7], [g * .4, -.2, -1])); },
    props: ({ K, rod }) => two((s, g) => { rod([g * 26, 66, 7], [g * 26, 82, 7], 1.8, K.box); rod([g * 26, 66, 7], [g * 20, 58, 2], 1.8, K.box); }) };
  // incline push-up (Vic: "hands are in the box"): the hands stay in one place ON the box (the 2D hands slid 7 cm and sank 1 cm); own box with its top just under the hands
  X.R13 = { yaw: 34, pitch: 12, skip: ['box'], post: J => two((s, g) => arm(J, s, [49, 34, g * 18], [-1, .9, g * .6])), props: ({ K, box }) => box(34, 66, 0, 30.5, -32, 32, K.box) };
  X.R02 = { yaw: 36, pitch: 10 };
  X.S04 = { yaw: 58, pitch: 10, mat: KMAT, post: J => { kneelDown(J); two(s => kneelF(J, s)); together(J, [0, J.sh[1] - 13, lr(12, 50, J.tw)], [1, -.6, -.2]); } };   // on both knees, shins flat behind; hands together in front of the chest, pressed straight forward
  X.C16 = { yaw: 34, pitch: 16 };
  X.H23 = { yaw: 34, pitch: 12 };
  // 45° bench: arms crossed on the chest (the 2D drawing let the hands go through the floor at the bottom); the pad lies under the FRONT of the thighs up to the hips
  // (the 2D bench lay on the back of the legs), the heels under the ankle roller, the feet on the plate
  X.H19 = { yaw: 36, pitch: 12, cue: ['head'], skip: ['bench45'],
    post: J => { for (const k in J) if (Array.isArray(J[k]) && !/lat$/.test(k)) J[k] = add(J[k], [0, 24, 0]);   // pad at hip height (about 86 cm), so the head stays above the floor at the bottom
      // v3.0.0 second round (Vic: "goes too far"): the trunk goes down to a right angle with the legs, not to vertical (the 2D drawing: about 122° of bending)
      const el = (A, B) => Math.atan2(B[1] - A[1], B[0] - A[0]), aL = el(J.nf, J.hip), a = el(J.hip, J.sh), r = aL + (a - aL) * 1.4 / (aL + 1.4382) - a, rc = Math.cos(r), rs = Math.sin(r);
      ['mid', 'sh', 'ns', 'fs', 'head'].forEach(k => { const p = sub(J[k], J.hip); J[k] = add(J.hip, [p[0] * rc - p[1] * rs, p[0] * rs + p[1] * rc, p[2]]); });
      const d = sub(J.sh, J.mid), L = V.len(d), m = mul(d, 30 / L - 1); ['sh', 'ns', 'fs', 'head'].forEach(k => { J[k] = add(J[k], m); });
      const c = add(mix(J.sh, J.mid, .3), mul(fwd(J), 11)), dn = norm(sub(J.mid, J.sh)); two((s, g) => arm(J, s, add(c, [0, 0, -g * 5]), add(dn, [0, 0, g * .6]))); },
    props: ({ J0, K, box, rod }) => { const A = J0.nf, B = J0.nhp, d = norm(sub(B, A)), q = [d[1], -d[0], 0], P0 = mix(A, B, .45), P1 = add(B, mul(d, 3)), Pm = add(mix(P0, P1, .5), mul(q, 15));   // q = towards the front of the legs (the person looks down)
      [-13, -6.5, 0, 6.5, 13].forEach(z => rod(add(add(P0, mul(q, 12)), [0, 0, z - P0[2]]), add(add(P1, mul(q, 12)), [0, 0, z - P1[2]]), 3.5, K.box));   // pad
      const R = add(A, mul(q, -7.5)); rod(add(R, [0, 0, -15 - R[2]]), add(R, [0, 0, 15 - R[2]]), 4, K.box);   // ankle roller on the back of the ankles
      box(A[0] - 16, A[0] + 12, 0, A[1] - 4, -22, 22, K.box); box(Pm[0] - 3, Pm[0] + 3, 0, Pm[1], -4, 4, K.box); rod([A[0] + 4, A[1] - 4, 0], [Pm[0], Pm[1], 0], 2.5, K.box); } };   // foot plate, post under the pad, beam
  X.R22 = { yaw: 34, pitch: 10 };
  // band under both feet and behind the neck; the hands hold it beside the neck, elbows down (as for a back squat); two strands from the feet to the hands
  X.H17 = { yaw: 36, pitch: 10, skip: ['band2'], grip: true, post: J => { const u = norm(sub(J.sh, J.mid)), f = fwd(J); two((s, g) => arm(J, s, add(J.sh, add(add(mul(J.lat, g * 27), mul(u, 3)), mul(f, -3))), add(mul(u, -1), mul(f, -.3)))); },
    props: ({ J, K, rod }) => { const u = norm(sub(J.sh, J.mid)), f = fwd(J), nk = add(J.sh, add(mul(u, 5), mul(f, -8))); rod(J.nh, nk, 1.6, K.ac); rod(nk, J.fh, 1.6, K.ac); two(s => rod(add(J[s + 'f'], [4, -3, 0]), J[s + 'h'], 1.6, K.ac)); } };
  // hands flat on the wall at shoulder height, elbows down and a little out; the wall reaches above the head (the 2D wall ended below the hands)
  X.R21 = { yaw: 28, pitch: 10, skip: ['wall'], post: J => { J.top = [81, 178, 0]; two((s, g) => { arm(J, s, [77, 145, g * 21], [0, -1, g * .7]); J[s + 'hd'] = [[0, 1, 0], [1, 0, 0]]; }); },   // top: room for the top of the wall
    props: ({ K, box }) => box(79.8, 83, 0, 165, -50, 50, K.wall) };
  X.C17 = { yaw: 32, pitch: 14 };
  // hand-release push-up: the hands stay beside the chest (the 2D drawing swung them back to the hips); at the bottom, chest on the floor, they lift a few cm and come down again
  X.P03 = { yaw: 30, pitch: 14, post: J => { const up = 6 * Math.max(0, (J.tw - .82) / .18); two((s, g) => arm(J, s, [57, 4 + up, g * 22], [-1, .8, g * .8])); } };
  X.H10 = { yaw: 34, pitch: 16 };
  X.R17 = { yaw: 20, pitch: 10, post: carry };
  // prone swimmers: the straight arms sweep in a half circle just above the floor, from overhead out to the side and to the hips (the 2D side view shows only the front-back part)
  X.R06 = { yaw: 30, pitch: 30, cue: ['nh'],
    post: J => two((s, g) => { const S = J[s + 's'], th = Math.PI * (1 - Math.min(1, Math.max(-1, (J[s + 'h'][0] - S[0]) / 55))) / 2; J[s + 'h'] = add(S, [55 * Math.cos(th), 5, g * (55 * Math.sin(th) + 6 * th / Math.PI)]); J[s + 'e'] = mix(S, J[s + 'h'], 30 / 56); }) };
  X.L09 = { yaw: 34, pitch: 10 };
  X.P08 = { yaw: 34, pitch: 10 };
  X.S09 = { yaw: 34, pitch: 16 };
  X.C18 = { yaw: 34, pitch: 12 };
  // standing on one leg (the 2D figure stood 12 cm above the floor), the other foot flat on a small ball (9 cm) that stays in place: the sole rolls over it from the heel (start) to the toes
  X.F06 = { yaw: 40, pitch: 16, skip: ['ball'], post: J => { shift(J, [0, 4 - J.ff[1], 0]); leg(J, 'n', [lr(10.5, -5.5, J.tw), 13, 10], [1, 0, .1]); J.nt = add(J.nf, [10, 0, 0]); },
    props: ({ K, ball }) => ball([6.5, 4.5, 10], 4.5, K.ac) };
  // pec release: the ball lies between the chest (just under the collarbone) and the wall; the arm on that side goes slowly out to the side and up, parallel to the wall.
  // Seen from behind, so the wall is behind the figure and the sideways arm shows (from the side it came straight at you)
  X.F07 = { yaw: -50, pitch: 12, skip: ['wall', 'ball'], cue: ['nh'],
    post: J => { torso(J, [0, 94, 0], 84, 84, { head: 86 }); leg(J, 'n', [0, 4, 10], [1, 0, 0]); leg(J, 'f', [0, 4, -10], [1, 0, 0]);
      const a = lr(5, 150, J.tw) * RAD; arm(J, 'n', add(J.ns, mul([.12, -Math.cos(a), Math.sin(a)], 55)), [-1, 0, 0]); arm(J, 'f', add(J.fs, [3, -54, -3]), [-1, 0, 0]); },
    props: ({ J, K, ball, box }) => { const c = add(add(J.sh, mul(J.lat, 9)), add(mul(fwd(J), 18), [0, -7, 0])); ball(c, 7, K.ac); box(c[0] + 7, c[0] + 10, 0, 190, -40, 60, K.wall); } };
  X.R07 = { yaw: 34, pitch: 16 };
  X.R11 = { yaw: 30, pitch: 8, post: J => { J.top = [J.hip[0], 196, 0]; } };   // room for the pulley at the top
  // knee tuck on the ball: the ball (54 cm) stays under the ankles and rolls along; shins and feet lie on top of it (the 2D ball had a fixed size and the shins sank into it), the knees come to the chest
  X.P05 = { yaw: 34, pitch: 14, skip: ['floorball'], post: J => { const A = [lr(-90, -8, J.tw), 58, 0]; two((s, g) => leg(J, s, add(A, [0, 0, g * 9]), [1, -1, 0], [-.95, -.2, 0])); },
    props: ({ J, K, ball }) => ball([mix(J.nf, J.ff, .5)[0] - 2, 27, 0], 27, K.ac) };
  X.C26 = { yaw: 58, pitch: 10, post: J => together(J, [0, J.sh[1] - 13, lr(12, 50, J.tw)], [1, -.6, -.2]) };
  // chops and lifts: the band comes from the side the hands start on, high for a chop, low for a lift (cues of C13 and C14; the 2D drawing had them the other way round)
  const anchor = (J0, J, K, box, rod, high) => { const y = high ? Math.max(J0.nh[1], J0.fh[1]) + 4 : 15, an = [J0.sh[0] - 62 * 1.25, y, 0]; box(an[0] - 3, an[0] + 3, 0, y + 4, -4, 4, K.box); rod(an, mix(J.nh, J.fh, .5), 1.5, K.ac); };
  X.P01 = { yaw: 22, pitch: 10, skip: ['band'], post: chop, props: ({ J0, J, K, box, rod }) => anchor(J0, J, K, box, rod, true) };
  X.R14 = { yaw: 36, pitch: 14 };
  X.S07 = { yaw: 30, pitch: 10, post: (J, f) => { const l = f.st && f.st.lab; if (l) J.look = [.5, 0, l === 'right' ? .87 : -.87]; } };   // the 2D side view cannot show the head turn; the solid head looks right or left (the hair shows it), the caption says the side
  X.L05 = { yaw: 34, pitch: 10 };
  X.S05 = { yaw: 34, pitch: 14 };
  X.C13 = { yaw: 22, pitch: 10, skip: ['band'], mat: KMAT, post: J => { halfKneel(J); chop(J); }, props: ({ J0, J, K, box, rod }) => anchor(J0, J, K, box, rod, true) };
  X.R08 = { yaw: 36, pitch: 10 };
  X.C14 = { yaw: 22, pitch: 10, skip: ['band'], mat: KMAT, post: J => { halfKneel(J); chop(J); }, props: ({ J0, J, K, box, rod }) => anchor(J0, J, K, box, rod, false) };
  // halo: the weight goes around the head (front, side, behind, other side) at head height, both hands on it
  X.C27 = { yaw: 22, pitch: 14,
    post: (J, f) => { const a = lr(f.k0, f.k0 === 3 && f.k1 === 0 ? 4 : f.k1, f.e) * Math.PI / 2; together(J, [20 * Math.sin(a), 166 + 7 * (1 - Math.cos(a)), 2 + 16 * Math.cos(a)], [1, -.3, .5]); } };
  // Y-T-W lying on the ball: key 0 arms hanging, 1 = Y (forward and out), 2 = T (straight out to the side), 3 = W (elbows bent, hands out); feet wide
  // the ball (65 cm) stands on the floor under the belly (the 2D ball floated); legs long to the back, toes on the floor, feet wide
  X.R16 = { yaw: 24, pitch: 26, cue: ['nh'], skip: ['circ'],
    // v3.0.0 second round (Vic: "person is in the ball"): the largest ball on the floor that touches the belly without entering the trunk or the thighs (body surface: trunk 11 cm, thigh 9 cm from the bone line)
    props: ({ J, K, ball }) => { const ds = (C, A, B) => { const v = sub(B, A), t = Math.max(0, Math.min(1, dot(sub(C, A), v) / dot(v, v))); return V.len(sub(C, add(A, mul(v, t)))); };
      let best = [0, 0]; for (let x = J.hip[0] - 10; x <= lr(J.hip[0], J.sh[0], .55); x += 1) { let R = 34; while (R > 12) { const C = [x, R, 0]; if (ds(C, J.hip, J.sh) >= R + 11 && ds(C, J.nhp, J.nk) >= R + 9 && ds(C, J.fhp, J.fk) >= R + 9) break; R -= .5; } if (R > best[1]) best = [x, R]; }
      ball([best[0], best[1], 0], best[1], K.ac); },
    post: (J, f) => { two((s, g) => leg(J, s, [J.hip[0] - 50, 12, g * 22], [0, -1, 0], [-.25, -.97, 0])); const td = norm(sub(J.sh, J.hip));
      two((s, g) => { const D = [[[0, -1, g * .07], 54], [add(td, [0, .3, g * .62]), 54], [[0, .15, g], 54], [[-.05, .2, g], 37]], A = D[f.k0], B = D[f.k1];
        arm(J, s, add(J[s + 's'], mul(norm(mix(norm(A[0]), norm(B[0]), f.e)), lr(A[1], B[1], f.e))), [-1, -.5, 0]); }); } };

  /* the drawings of anim.js that show the movement wrong (hands or feet let go of the floor, wall, chair or table, the hip goes the wrong way, the stick lies in front, …): solid figure in the library and the exercise sheet too
     (Vic 17-12-2026: M05, M13, M16 and R19 in v2.11.0, the others in v2.12.0; Vic 18-12-2026: M17 in v2.13.0, hands above instead of behind the head) */
  const WRONG = ['M05', 'M13', 'M16', 'R19', 'L17', 'H20', 'R18', 'R15', 'C15', 'C30', 'F02', 'M15', 'L07', 'C12', 'L11', 'M17'];

  /* ---------- guided mode: canvas instead of the svg of anim.js, same classes, same loop position ---------- */
  const ALIAS = { H04: 'H04_2', M02: 'M02_2' };   // own timeline or own ground instead of the one of anim.js
  const key = (id, side) => id === 'C31' || id === 'M06' ? `${id}_${side === 'L' || side === 'R' ? side : 3}` : ALIAS[id] || id, has = id => !!X[key(id)], FRAME = 1000 / 30, SLOW = 33;
  const mq = q => { try { return matchMedia(q); } catch (e) { return { matches: false }; } }, mDark = mq('(prefers-color-scheme: dark)'), mStill = mq('(prefers-reduced-motion: reduce)');
  let slow = false, running = false, last = -1e9, cnt = 0, late = 0;
  const box0 = () => document.getElementById('guided');
  /* same call as ANIMV.svg, plus the side of the step; '' = not in this batch or no 3D here, then app.js takes the svg */
  function fig(id, cls = '', o = {}) {
    if (!has(id) || slow || !init()) return '';
    const k = key(id, o.side); let ar = 0;
    if (!o.box) { let b; try { b = bounds(k, ...view(k)); } catch (e) { return ''; } const cap = /\bcap\b/.test(cls); ar = Math.min(2.4, Math.max(.8, (b[1] - b[0] + 8) / (b[3] - b[2] + 8 + (cap ? 20 : 0)))); }   // box = fixed frame (library thumbnail): no shape needed now, the frame is worked out when it is drawn
    return `<canvas class="fig3 ${cls}" data-f3="${id}"${o.side ? ` data-side="${o.side}"` : ''}${o.secs === false ? ' data-secs="0"' : ''}${o.tight ? ' data-t="1"' : ''}${o.pose ? ` data-pose="${o.pose}"` : ''}${ar ? ` style="aspect-ratio:${ar.toFixed(3)}"` : ''} aria-hidden="true"></canvas>`;
  }
  const lib = (id, cls, o = {}) => has(id) ? fig(id, cls, { ...o, ...(/\bstill\b/.test(cls) ? { pose: 1, box: true } : {}) }) : '';   // library (still: end position, as in anim.js) and exercise sheet: since v2.14.0 every exercise with a solid figure (Vic 18-12-2026)
  function toOld() {   // put the svg figure back for every canvas on the screen
    document.querySelectorAll('canvas.fig3').forEach(el => { const still = el.classList.contains('still'); el.outerHTML = ANIMV.svg(el.dataset.f3, [...el.classList].filter(c => c !== 'fig3').join(' '), { tight: el.dataset.t === '1', secs: el.dataset.secs !== '0', ...(still ? { pose: +(el.dataset.pose || 0) } : {}) }); });
  }
  const cx2 = document.createElement('canvas').getContext('2d');
  const capW = (id, secs) => { cx2.font = '700 15px Poppins,system-ui,sans-serif'; return 48 + Math.ceil(Math.max(...ANIMV.timeline(id).steps.filter(s => s.lab).map(s => cx2.measureText(t('al_' + s.lab) + (secs && s.d >= 1.5 ? ' · 8 s' : '')).width), 0)); };   // widest caption of this loop
  function paint(el, ts) {
    const id = key(el.dataset.f3, el.dataset.side), still = el.classList.contains('still'), capt = el.classList.contains('cap'), ks = +(el.dataset.pose || 0), theme = mDark.matches ? 'dark' : 'light', size = `${theme}|${el.clientWidth}x${el.clientHeight}`; let f, sig = size, txt = '';
    if (!el.clientWidth) return;
    if (still) f = { k0: ks, k1: ks, e: 0 };
    else if (mStill.matches) f = { k0: 0, k1: 0, e: 0, gk: ANIM[id].tempo[0].to || 1, af: 0 };   // reduced motion: start position + path
    else { f = ANIMV.frameAt(id, ts / 1000 / ANIMV.timeline(id).period); const s = Math.max(1, Math.ceil(f.left - 1e-6)); if (capt && f.st.lab) txt = t('al_' + f.st.lab) + (el.dataset.secs !== '0' && f.st.d >= 1.5 ? ` · ${s} s` : ''); sig += `|${f.i}|${f.e.toFixed(4)}|${txt}`; }
    if (el._k === sig) return false; el._k = sig;   // nothing changes during a hold
    const t0 = performance.now(); let good = false;
    try { good = draw(el, id, f, { theme, arrow: !still, cap: still || !capt ? 0 : capW(id, el.dataset.secs !== '0'), txt }); } catch (e) { ok = false; }
    if (!good) { toOld(); return false; }
    if (!still && ++cnt > 15) { if (performance.now() - t0 > SLOW) late++; if (cnt === 75) { if (late > 30) { slow = true; toOld(); } cnt = 15; late = 0; } }   // most pictures too slow for 30 a second: old figure until the app restarts (one hiccup does not count)
    return true;
  }
  /* still pictures (library, "Hierna"): only those on or near the screen, new ones for at most 12 ms per screen frame (at least one), so scrolling stays smooth on a slow phone; the rest when scrolled to (v2.14.0: the library has up to 133) */
  const BUDGET = 12, near = el => { const r = el.getBoundingClientRect(); return r.bottom > -150 && r.top < innerHeight + 150; };
  function tick(ts) {   // v2.14.0: was also called loop, like the ring function above, which it replaced: a kettlebell handle could stop the animation
    running = false; if (document.hidden) return;
    const c = [...document.querySelectorAll('canvas.fig3')].filter(el => el.clientWidth); if (!c.length) return;   // not on the screen (guided mode or sheet closed): no work
    const mv = c.filter(el => !el.classList.contains('still')), st = c.filter(el => el.classList.contains('still') && near(el)); let more = false;
    const due = ts - last >= FRAME - 2 || c.some(el => !el._k && (mv.includes(el) || st.includes(el)));
    if (due) { last = ts; mv.forEach(el => paint(el, ts)); const t0 = performance.now(); let k = 0; for (const el of st) { if (k && performance.now() - t0 > BUDGET) { more = true; break; } if (paint(el, ts)) k++; } }   // a new canvas is drawn at once
    if (!due || more || !mStill.matches && mv.some(el => el.isConnected)) kick();
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(tick); } }
  if (box0()) {   // a new step: draw before the browser shows it, then keep moving
    new MutationObserver(() => { const g = box0(); if (g.hidden) return; const c = [...g.querySelectorAll('canvas.fig3')]; if (c.some(el => !el._k)) { last = performance.now(); c.forEach(el => { if (!el._k) paint(el, last); }); } if (c.length) kick(); }).observe(box0(), { childList: true, subtree: true });
    new MutationObserver(() => { if ([...document.querySelectorAll('canvas.fig3')].some(el => !el._k)) kick(); }).observe(document.body, { childList: true, subtree: true });   // library and exercise sheet
    document.addEventListener('visibilitychange', kick); window.addEventListener('resize', kick); window.addEventListener('scroll', kick, { passive: true, capture: true });
    [mDark, mStill].forEach(m => m.addEventListener && m.addEventListener('change', kick));
  }
  return { has, fig, lib, wrong: () => [...WRONG], ids: () => [...new Set(Object.keys(X).map(k => k.split('_')[0]))], state: () => ({ ok, lost, slow }),
    lift: (id, f) => lift(key(id), f), draw: (el, id, f, o) => draw(el, key(id), f, o), timeline: (id, side) => ANIMV.timeline(key(id, side)), frameAt: (id, c, side) => ANIMV.frameAt(key(id, side), c) };   // tools and tests
})();
