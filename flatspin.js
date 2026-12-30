// Flatspin: turn a flat SVG icon like a solid thing, with no 3D engine.
//
// How: the icon is read as rows of pixels. Every part of the shape gets a depth, front to back,
// from how thick the shape is at that place. Turning the icon is then row maths: each row's width
// at an angle is the shadow of its top view. Small enclosed holes (an eye, a lens) are painted on
// the body's front and back and ride round with it; large ones go through.
// Output is one flat colour on a 2D canvas: no WebGL, no meshes, no perspective, no dependencies.
//
//   const icon = await flatspin.load(svgText, { size: 320 });     // size: the icon's longer side, CSS px
//   icon.draw(ctx, x, y, degrees, "#181512");                     // x: the upright axis, y: the top
//
//   const spin = await flatspin.spin(canvas, svgText, { size: 320, colour: "#181512" });   // or let it run
//   spin.stop();
//
// Two more ways to draw, for showing how it works: icon.draw(..., { pitch, thick }) draws separate rows,
// and icon.slices(ctx, x, y, degrees, tilt, { pitch, colour, ground }) tips the rows toward the viewer.
//
// Options for load() and spin():
//   plate   the most depth any part gets, as a share of the icon's size. 0.2 by default: the icon
//           turns like a thick, soft-edged plate. This reads for any icon.
//   round   true: no limit, every part is as deep as it is wide, so a disc is a ball. Only suits
//           soft, solid shapes. Sharp or thin icons turn into lumps.
//   holes   "auto" (default), "paint" or "through".
//   scale   rows per CSS pixel, 2 by default.
// More for spin(): colour, ground (a fill behind the icon, none by default), period (seconds per
// loop, 3), turn(t) (your own angle in degrees at t seconds).
//   hover   true: the icon rests flat and makes one turn when the pointer comes over it.
//   drag    true: the icon rests flat, turns under a finger or the mouse, and a flick keeps going
//           and settles flat. Up-and-down swipes still scroll the page. Use either or both; with
//           neither, the icon turns by itself in a loop.
//
// MIT License. Copyright (c) 2026 Jakub Saniewski, Boski.
(function (root) {
  const ROUND = 0.92;            // depth as a share of thickness (1 = a disc turns into a perfect ball)
  const PLATE = 0.2;             // the default depth limit, as a share of the icon's size
  const PAINT = 0.22;            // an enclosed hole smaller than this share of its body is painted on; a bigger one goes through

  // exact Euclidean distance to the nearest empty pixel (Felzenszwalb), squared
  function edt(inside, w, h) {
    const INF = 1e20, f = new Float64Array(Math.max(w, h)), d = new Float64Array(w * h), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1), out = new Float64Array(Math.max(w, h));
    const pass = (n) => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < n; q++) {
        let s;
        do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; out[q] = (q - p) * (q - p) + f[p]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = inside[y * w + x] ? INF : 0; pass(h); for (let y = 0; y < h; y++) d[y * w + x] = out[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = d[y * w + x]; pass(w); for (let x = 0; x < w; x++) d[y * w + x] = out[x]; }
    return d;
  }

  // Read the alpha of an SVG drawn into a box, the artwork's bounds fitted to `size` px.
  async function raster(svg, size, pad) {
    const img = new Image();
    if (!/\swidth=/.test(svg.slice(0, svg.indexOf(">")))) svg = svg.replace("<svg", '<svg width="512" height="512"');
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const probe = 256, c0 = document.createElement("canvas"); c0.width = c0.height = probe;
    const g0 = c0.getContext("2d", { willReadFrequently: true }); g0.drawImage(img, 0, 0, probe, probe);
    const a0 = g0.getImageData(0, 0, probe, probe).data;
    let x0 = probe, x1 = -1, y0 = probe, y1 = -1;
    for (let y = 0; y < probe; y++) for (let x = 0; x < probe; x++) if (a0[(y * probe + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error("the SVG draws nothing");
    x1++; y1++;
    const k = size / Math.max(x1 - x0, y1 - y0), bw = (x1 - x0) * k, bh = (y1 - y0) * k;
    const w = Math.ceil(bw + 2 * pad), h = Math.ceil(bh + 2 * pad);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, pad - x0 * k, pad - y0 * k, probe * k, probe * k);
    const px = g.getImageData(0, 0, w, h).data, A = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) A[i] = px[i * 4 + 3] / 255;
    return { A, w, h };
  }

  async function load(svg, opt = {}) {
    const size = Math.round((opt.size || 400) * (opt.scale || 2));         // rows are device pixels; drawn at 1/scale
    const depth = opt.depth == null ? 1 : opt.depth, paint = opt.holes === "through" ? 0 : opt.holes === "paint" ? 1 : PAINT;
    const cap = opt.round ? 0 : (opt.plate == null ? PLATE : opt.plate) * size / 2;                        // plate: the most depth any part gets, as a share of the icon's size (0 = none, fully round)
    const pad = 4, { A, w, h } = await raster(svg, size, pad), n = w * h;
    const M = new Uint8Array(n); for (let i = 0; i < n; i++) M[i] = A[i] > 0.5 ? 1 : 0;

    // enclosed holes: empty pixels the outside cannot reach
    const out = new Uint8Array(n), stack = [];
    const push = (i) => { if (!M[i] && !out[i]) { out[i] = 1; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (stack.length) { const i = stack.pop(), x = i % w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w); }
    // the bodies with every hole filled, labelled, so each hole can be compared with the body it is in
    const lab = new Int32Array(n), area = [0]; let labels = 0;
    for (let s = 0; s < n; s++) if (!out[s] && !lab[s]) {
      lab[s] = ++labels; area.push(0); stack.push(s);
      while (stack.length) { const i = stack.pop(), x = i % w; area[labels]++;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && !lab[j]) { lab[j] = labels; stack.push(j); } }
    }
    const F = M.slice(), H = new Uint8Array(n), seen = new Uint8Array(n);  // F the solid body, H the holes painted on it
    for (let s = 0; s < n; s++) if (!M[s] && !out[s] && !seen[s]) {
      const cells = []; seen[s] = 1; stack.push(s);
      while (stack.length) { const i = stack.pop(), x = i % w; cells.push(i);
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !M[j] && !out[j] && !seen[j]) { seen[j] = 1; stack.push(j); } }
      if (cells.length < paint * area[lab[s]] || paint >= 1) for (const i of cells) { F[i] = 1; H[i] = 1; }
    }

    // how thick the body is at every pixel: the radius of the biggest circle that fits inside and covers it
    const D2 = edt(F, w, h), D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = Math.sqrt(D2[i]);
    const q = Math.max(1, Math.round(size / 160)), lw = Math.ceil(w / q), lh = Math.ceil(h / q), L = new Float32Array(lw * lh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = Math.min(h - 1, y * q + (q >> 1)) * w + Math.min(w - 1, x * q + (q >> 1)), r = D[i] / q;
      if (r <= 0) continue;
      const R = Math.ceil(r), r2 = r * r;
      for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy < 0 || yy >= lh) continue;
        for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx < 0 || xx >= lw || dx * dx + dy * dy > r2) continue; const j = yy * lw + xx; if (L[j] < D[i]) L[j] = D[i]; } }
    }
    for (let pass = 0; pass < 3; pass++) {                                   // soften the thickness field, so depth has no steps
      const B = L.slice();
      for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { let s = 0, c = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || yy >= lh || xx < 0 || xx >= lw || !B[yy * lw + xx]) continue; s += B[yy * lw + xx]; c++; }
        if (B[y * lw + x]) L[y * lw + x] = s / c; }
    }
    // each pixel's depth: a dome over the thickness, so a disc is a ball and a bar is a rod
    const Z = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!F[i]) continue;
      const fx = Math.min(lw - 1, Math.max(0, (x - (q >> 1)) / q)), fy = Math.min(lh - 1, Math.max(0, (y - (q >> 1)) / q));
      const ix = Math.min(lw - 2, Math.floor(fx)), iy = Math.min(lh - 2, Math.floor(fy)), tx = fx - ix, ty = fy - iy;
      const at = (a, b) => L[Math.max(0, Math.min(lh - 1, b)) * lw + Math.max(0, Math.min(lw - 1, a))];
      const t = Math.max(D[i], (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty);
      const dome = ROUND * Math.sqrt(Math.max(0, D[i] * (2 * t - D[i])));
      Z[i] = depth * (cap ? Math.pow(Math.pow(dome, -3) + Math.pow(cap, -3), -1 / 3) : dome);
    }

    // rows: for each, the runs of body, with sub-pixel ends from the artwork's own soft edge
    let bx0 = w, bx1 = 0; for (let i = 0; i < n; i++) if (F[i]) { const x = i % w; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; }
    const AX = (bx0 + bx1 + 1) / 2;                                        // the upright axis: the middle of the artwork
    const rows = [];
    for (let y = 0; y < h; y++) {
      const runs = [], holes = [], o = y * w;
      for (let x = 0; x < w; x++) if (F[o + x]) {
        const a = x; while (x + 1 < w && F[o + x + 1]) x++;
        const xl = a + 1 - (H[o + a] ? 1 : A[o + a]) - (a > 0 ? A[o + a - 1] : 0) * 0, xr = x + (H[o + x] ? 1 : A[o + x]);
        runs.push([a, x, Math.min(a + 0.5, xl), Math.max(x + 0.5, xr)]);
      }
      for (let x = 0; x < w; x++) if (H[o + x]) { const a = x; while (x + 1 < w && H[o + x + 1]) x++; holes.push([a, x]); }
      rows.push({ runs, holes });
    }
    const reach = Math.ceil(Math.max(AX - bx0, bx1 + 1 - AX) * 1.08) + 2;  // room each side of the axis for the turn
    const k = 1 / (opt.scale || 2);
    const EDGE = size * 0.022;                                             // a painted hole never comes closer than this to the body's edge

    // Draw the icon turned by `deg` about its upright axis, its axis at x and its top at y.
    const layer = document.createElement("canvas"); layer.width = 2 * reach; layer.height = h; const lg = layer.getContext("2d");
    // bands, optional: { pitch, thick } in CSS px. Draws the icon as separate rows, to show how it is made.
    function draw(out, x, y, deg, colour, bands) {
      const bp = bands ? Math.max(2, Math.round(bands.pitch / k)) : 0, bt = bands ? Math.max(1, Math.round(bands.thick / k)) : 0;
      const th = deg * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
      const ctx = lg; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, layer.width, layer.height); ctx.translate(reach, pad); ctx.fillStyle = colour || "#000";
      const cut = [];
      for (let r = 0; r < h; r++) {
        if (bp && (r - pad + bp * 1000) % bp >= bt) continue;
        const row = rows[r], o = r * w; let was = -1e9, from = 0;
        const spans = [];
        for (const run of row.runs) {
          let lo = Math.min((run[2] - AX) * co, (run[3] - AX) * co), hi = Math.max((run[2] - AX) * co, (run[3] - AX) * co);
          for (let i = run[0]; i <= run[1]; i++) { const c = (i + 0.5 - AX) * co, d = Math.abs(Z[o + i] * si); if (c - d < lo) lo = c - d; if (c + d > hi) hi = c + d; }
          spans.push([lo, hi]);
        }
        spans.sort((a, b) => a[0] - b[0]);
        const lim = spans.length ? [Math.min(...spans.map((s) => s[0])) + EDGE, Math.max(...spans.map((s) => s[1])) - EDGE] : null;
        for (const s of spans) { if (s[0] > was) { if (was > -1e8) ctx.fillRect(from, r - pad, was - from, 1); from = s[0]; was = s[1]; } else if (s[1] > was) was = s[1]; }
        if (was > -1e8) ctx.fillRect(from, r - pad, was - from, 1);
        // painted holes: on the front where the front faces us, on the back where the back does
        for (const hs of row.holes) for (const side of [-1, 1]) {
          let a = null, b = null;
          const put = (a, b) => { a = Math.max(a, lim[0]); b = Math.min(b, lim[1]); if (b - a > 0.5) cut.push(a, r, b - a); };
          const zb = (i) => i <= 0 || i >= w ? 0 : (Z[o + i - 1] + Z[o + i]) / 2;
          let p0 = (hs[0] - AX) * co + side * zb(hs[0]) * si;
          for (let i = hs[0]; i <= hs[1]; i++) {
            const p1 = (i + 1 - AX) * co + side * zb(i + 1) * si, facing = side < 0 ? p1 > p0 : p1 < p0;
            if (facing) { if (a == null) { a = Math.min(p0, p1); b = Math.max(p0, p1); } else { a = Math.min(a, p0, p1); b = Math.max(b, p0, p1); } }
            else if (a != null) { put(a, b); a = null; }
            p0 = p1;
          }
          if (a != null) put(a, b);
        }
      }
      ctx.globalCompositeOperation = "destination-out";
      for (let i = 0; i < cut.length; i += 3) ctx.fillRect(cut[i], cut[i + 1] - pad, cut[i + 2], 1);
      // the layer goes down with its rows on whole device pixels, so rows never blur into each other
      const m = out.getTransform(), top = y - pad * k, snap = (Math.round(m.f + top * m.d) - (m.f + top * m.d)) / m.d;
      out.drawImage(layer, x - reach * k, top + snap, layer.width * k, layer.height * k);
    }
    // The same rows seen from a camera tipped `tilt` degrees above: each row as the outline of its top view,
    // which is the depth Flatspin gave it. For explaining the trick, not for the turn itself.
    // o: { pitch (CSS px between rows), colour, ground (fills each outline), line (stroke, CSS px) }
    function slices(out, x, y, deg, tilt, o = {}) {
      const th = deg * Math.PI / 180, co = Math.cos(th), si = Math.sin(th), ph = tilt * Math.PI / 180, cp = Math.cos(ph), sp = Math.sin(ph);
      const bp = Math.max(2, Math.round((o.pitch || 8) / k)), mid = h / 2, step = Math.max(1, Math.round(1 / k));
      out.save(); out.translate(x, y + (h / 2 - pad) * k); out.scale(k, k);
      out.lineWidth = (o.line || 1.5) / k; out.lineJoin = "round"; out.strokeStyle = o.colour || "#000"; out.fillStyle = o.ground || "#fff";
      const first = pad + Math.floor(bp / 2);
      for (let r = first + Math.floor((h - pad - 1 - first) / bp) * bp; r >= first; r -= bp) {   // foot first, so the rows above cover what is under them
        const oo = r * w;
        for (const run of rows[r].runs) {
          const pts = [[run[2] - AX, 0]];
          for (let i = run[0]; i <= run[1]; i += step) pts.push([i + 0.5 - AX, Z[oo + i]]);
          pts.push([run[3] - AX, 0]);
          for (let i = run[1]; i >= run[0]; i -= step) pts.push([i + 0.5 - AX, -Z[oo + i]]);
          for (let pass = 0; pass < 2; pass++) for (let n = 1, was = pts[0][1]; n < pts.length - 1; n++) { const now = pts[n][1]; pts[n][1] = (was + 2 * now + pts[n + 1][1]) / 4; was = now; }   // a little smoothing, so outlines are calm
          out.beginPath();
          pts.forEach((p, n) => { const sx = p[0] * co - p[1] * si, zr = p[0] * si + p[1] * co, sy = (r - mid) * cp + zr * sp; n ? out.lineTo(sx, sy) : out.moveTo(sx, sy); });
          out.closePath(); out.fill(); out.stroke();
        }
      }
      out.restore();
    }
    return { draw, slices, width: (bx1 + 1 - bx0) * k, height: (h - 2 * pad) * k, reach: reach * k, painted: H.some((v) => v), parts: labels };
  }
  // A canvas that keeps turning: one eased turn, a rest, again. Honours reduced motion with a still icon.
  async function spin(canvas, svg, opt = {}) {
    const icon = await load(svg, opt), dpr = Math.max(1, Math.round(window.devicePixelRatio || 1)), period = opt.period || 3;
    const w = canvas.clientWidth || Math.ceil(icon.reach * 2), h = canvas.clientHeight || Math.ceil(icon.height + 8);
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d"), ease = (x) => x * x * (3 - 2 * x), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const turn = opt.turn || ((t) => 360 * ease(Math.max(0, Math.min(1, ((t % period) - 0.25 * period) / (0.6 * period)))));
    const paint = (deg) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (opt.ground) { ctx.fillStyle = opt.ground; ctx.fillRect(0, 0, canvas.width, canvas.height); } else ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr); icon.draw(ctx, w / 2, (h - icon.height) / 2, deg, opt.colour || "#000"); api.angle = deg;
    };
    let on = true; const t0 = performance.now(), off = [];
    const listen = (type, fn) => { canvas.addEventListener(type, fn); off.push(() => canvas.removeEventListener(type, fn)); };
    const stop = () => { on = false; off.forEach((f) => f()); };
    const api = { icon, stop, angle: 0 };                            // angle: where it is now, in degrees, for reading

    if (!opt.hover && !opt.drag) {                                   // the default: it turns by itself, in a loop
      const frame = (now) => { if (!on) return; paint(still ? 0 : turn((now - t0) / 1000)); if (!still) requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      return api;
    }

    // hover and drag: the icon rests flat and only moves when someone moves it
    let deg = 0, from = 0, to = 0, start = 0, tau = 0, run = null, raf = 0, held = null, lastX = 0, lastT = 0, vel = 0;
    const TURN = 900, GLIDE = 0.35;                                  // ms for the hover turn; how far a flick carries, in seconds of its speed
    const frame = (now) => {
      if (!on || !run) return;
      const t = now - start;
      if (run === "turn") { const k = Math.min(1, t / TURN); deg = from + (to - from) * ease(k); if (k === 1) run = null; }
      else { const k = Math.min(1, t / 1000 / tau); deg = to - (to - from) * (1 - k) ** 3; if (k === 1) run = null; }      // starts at the flick's speed, slows to a stop
      if (!run) deg = to = 0;                                          // every rest is the same flat front
      paint(deg);
      if (run) raf = requestAnimationFrame(frame);
    };
    const go = (kind, target, t) => { from = deg; to = target; tau = t; start = performance.now(); if (still) { run = null; deg = 0; paint(0); return; } cancelAnimationFrame(raf); run = kind; raf = requestAnimationFrame(frame); };
    if (opt.hover) listen("pointerenter", (e) => { if (e.pointerType === "mouse" && !run && held === null && !still) go("turn", 360); });
    if (opt.drag) {
      canvas.style.touchAction = "pan-y"; canvas.style.cursor = "grab";       // a sideways drag turns the icon; up and down still scrolls the page
      const perPx = 180 / Math.max(60, icon.reach * 2);                // dragging across the icon is half a turn
      listen("pointerdown", (e) => { held = e.pointerId; run = null; lastX = e.clientX; lastT = e.timeStamp; vel = 0; canvas.setPointerCapture(held); canvas.style.cursor = "grabbing"; e.preventDefault(); });
      listen("pointermove", (e) => {
        if (e.pointerId !== held) return;
        const d = (e.clientX - lastX) * perPx, dt = Math.max(1, e.timeStamp - lastT) / 1000;
        vel = 0.6 * vel + 0.4 * (d / dt); deg += d; lastX = e.clientX; lastT = e.timeStamp; paint(deg);
      });
      const drop = (e) => {
        if (e.pointerId !== held) return;
        held = null; canvas.style.cursor = "grab";
        if (e.timeStamp - lastT > 80) vel = 0;                         // it was held still before letting go
        const v = Math.max(-2400, Math.min(2400, vel)), rest = Math.round((deg + v * GLIDE) / 360) * 360;   // glide on, then come to rest flat
        go("glide", rest, Math.abs(v) > 60 ? Math.max(0.3, Math.min(1.4, 3 * (rest - deg) / v)) : 0.3);
      };
      listen("pointerup", drop); listen("pointercancel", drop);
    }
    paint(0);
    return api;
  }
  root.flatspin = { load, spin };
})(typeof window !== "undefined" ? window : globalThis);
