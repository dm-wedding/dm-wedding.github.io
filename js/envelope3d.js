/* Wedding invitation — the envelope, drawn in WebGL (no libraries).

   What is drawn here: the painted envelope, a white satin ribbon that really unties, soft shadows,
   and the paper flap. The ribbon is ONE strip of constant length. Pulling the left tail draws the
   right loop through the knot (the loop gets shorter by exactly what the tail gains); once the bow
   has come apart the whole ribbon is drawn along its own path and off the envelope.

   The envelope is measured in artwork pixels (its picture is 768 x 1376); z is the height above
   the envelope. The ribbon is measured in its own pixels (see RS below). The camera looks straight down. */
(function () {
  'use strict';

  var ART_W = 768, ART_H = 1376;
  var KX = 385.5, KY = 689;        // centre of the knot
  var VX = 386, HY = 688;          // centre lines of the vertical and the horizontal band
  var HW = 65;                     // half of the ribbon's width
  var NOTCH = 56;                  // depth of the V cut at both ends
  var RING_Z = 15;                 // height of the ribbon where it is gathered in the knot
  var SG = 165;                    // how far from the knot the gathers reach
  var DIR_TA = [-0.693, 0.721];    // left tail: the one that is pulled
  var DIR_TB = [0.711, 0.703];     // right tail
  var DIR_LA = [0.899, -0.438];    // right loop: it belongs to the pulled strand
  var DIR_LB = [-0.899, -0.438];   // left loop
  var L_TA = 318, L_TB = 318;      // length of the tails
  var LOOP_L = 268;                // knot to the tip of a loop
  var PUFF = 0.40;                 // how high a loop arches, as a share of its length
  var CORE = 40;                   // ribbon hidden inside the knot
  var D_BACK = 300;                // ribbon hidden behind the envelope between two bands
  var FLAP_TIP = 805.6;            // flap outline on the picture: (0,165) – tip (385,805.6) – (768,172)

  /* The painting shows the envelope closed, so it had the closed flap's shadow painted on the pocket. That
     shadow has been taken out of envelope.jpg (tools/pocket-shadow.html) and is kept apart in
     pocket-shade.jpg, picture rows 156 ... 876 (white = no shadow; the numbers are repeated in FS_PAPER). The
     drawing multiplies the pocket by it while the flap lies closed and lets it go as the flap lifts. */

  /* The size of the whole ribbon. 1 is the size it was first made at: 130 px wide on the 768 px picture.
     The ribbon is modelled at that size, in its own pixels, and drawn RS times smaller around the knot,
     so the bow, the tails and the bands keep their proportions whatever the size. Seen from the ribbon
     the envelope is 1 / RS times larger: these are the envelope's edges in the ribbon's pixels. */
  var RS = 0.66;
  var EL = KX - KX / RS, ER = KX + (ART_W - KX) / RS, ET = KY - KY / RS, EB = KY + (ART_H - KY) / RS;
  function ribX(x) { return KX + (x - KX) / RS; }   // artwork pixels -> the ribbon's pixels
  function ribY(y) { return KY + (y - KY) / RS; }

  var LIGHT = (function () {
    var v = [-0.329, -0.470, 0.819], l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  })();
  var SH = [-LIGHT[0] / LIGHT[2], -LIGHT[1] / LIGHT[2]]; // where a shadow falls, per unit of height

  /* ------------------------------------------------------------------ */
  /* Small maths                                                         */
  /* ------------------------------------------------------------------ */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  /* Width of the ribbon near the knot: gathered to g0 of its width in the knot, full width SG away. */
  function fan(s, g0) { var q = 1 - clamp(s / SG, 0, 1); return g0 + (1 - g0) * (1 - Math.pow(q, 1.7)); }
  function foldAt(s) { return Math.pow(1 - clamp(s / SG, 0, 1), 1.7); }

  /* ------------------------------------------------------------------ */
  /* Strips: rows across the ribbon, turned into two vertices each       */
  /* ------------------------------------------------------------------ */
  var MAX_ROWS = 1600;
  var ROW = 14;      // x y z · side x y z · roll · half width · u · fold · end distance · ao · blur · flag
  var VSTRIDE = 17;  // position 3 · tangent 3 · side 3 · uv 2 · misc 4 · extra 2
  var scratch = new Float32Array(400 * ROW);
  var nScratch = 0;
  var verts = new Float32Array(MAX_ROWS * 2 * VSTRIDE);
  var inds = new Uint16Array(MAX_ROWS * 6);
  var nVerts = 0, nInds = 0;
  var rowCup = 0;   // how much the strip bulges across its width (set before the rows of a strip)

  function resetMesh() { nVerts = 0; nInds = 0; }
  function begin() { nScratch = 0; }
  function row(x, y, z, sx, sy, sz, roll, hw, u, fold, endD, ao, blur, flag) {
    if (nScratch >= 400) return;
    var o = nScratch * ROW;
    scratch[o] = x; scratch[o + 1] = y; scratch[o + 2] = z;
    scratch[o + 3] = sx; scratch[o + 4] = sy; scratch[o + 5] = sz;
    scratch[o + 6] = roll; scratch[o + 7] = hw; scratch[o + 8] = u; scratch[o + 9] = fold;
    scratch[o + 10] = endD; scratch[o + 11] = ao; scratch[o + 12] = blur; scratch[o + 13] = flag;
    nScratch++;
  }
  function end() {
    var n = nScratch;
    if (n < 2 || nVerts + n * 2 > MAX_ROWS * 2) return;
    for (var i = 0; i < n; i++) {
      var o = i * ROW, a = (i > 0 ? i - 1 : 0) * ROW, b = (i < n - 1 ? i + 1 : n - 1) * ROW;
      var tx = scratch[b] - scratch[a], ty = scratch[b + 1] - scratch[a + 1], tz = scratch[b + 2] - scratch[a + 2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      var sx = scratch[o + 3], sy = scratch[o + 4], sz = scratch[o + 5];
      var d = sx * tx + sy * ty + sz * tz;
      sx -= tx * d; sy -= ty * d; sz -= tz * d;
      var sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;
      var roll = scratch[o + 6];
      if (roll) { // turn the ribbon around its own length
        var nx = ty * sz - tz * sy, ny = tz * sx - tx * sz, nz = tx * sy - ty * sx;
        var c = Math.cos(roll), s = Math.sin(roll);
        sx = sx * c + nx * s; sy = sy * c + ny * s; sz = sz * c + nz * s;
      }
      var hw = scratch[o + 7];
      for (var k = -1; k <= 1; k += 2) {
        var v = nVerts * VSTRIDE;
        verts[v] = scratch[o] + sx * hw * k; verts[v + 1] = scratch[o + 1] + sy * hw * k; verts[v + 2] = scratch[o + 2] + sz * hw * k;
        verts[v + 3] = tx; verts[v + 4] = ty; verts[v + 5] = tz;
        verts[v + 6] = sx; verts[v + 7] = sy; verts[v + 8] = sz;
        verts[v + 9] = scratch[o + 8]; verts[v + 10] = k * hw;
        verts[v + 11] = scratch[o + 9]; verts[v + 12] = scratch[o + 10]; verts[v + 13] = scratch[o + 11]; verts[v + 14] = scratch[o + 13];
        verts[v + 15] = scratch[o + 12]; verts[v + 16] = rowCup;
        nVerts++;
      }
      if (i) {
        var q = nVerts - 4;
        inds[nInds++] = q; inds[nInds++] = q + 1; inds[nInds++] = q + 2;
        inds[nInds++] = q + 1; inds[nInds++] = q + 3; inds[nInds++] = q + 2;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* A loop of the bow, seen from the side: a teardrop                   */
  /* ------------------------------------------------------------------ */
  var _bp = [0, 0];
  function bightPoint(l, m, puff, tau) {
    var zt = RING_Z + 7 * m, zb = RING_Z - 7 * m;
    var a = 1.3 * l, mt = 1 - tau;
    var w0 = mt * mt * mt, w1 = 3 * mt * mt * tau, w2 = 3 * mt * tau * tau, w3 = tau * tau * tau;
    _bp[0] = (w1 + w2) * a;
    var ze = w0 * zt + w1 * (zt + puff * l) + w2 * (zb - 0.03 * l) + w3 * zb;
    // Under the band that cinches the knot the ribbon is squeezed flat; it rises only once it is clear of it.
    _bp[1] = Math.max(Math.min(ze, 12 + Math.max(0, _bp[0] - 30) * 0.9), 4.5);
    return _bp;
  }
  function bightLength(l, m, puff) {
    var len = 0, px = 0, pz = bightPoint(l, m, puff, 0)[1];
    for (var i = 1; i <= 24; i++) {
      var p = bightPoint(l, m, puff, i / 24);
      len += Math.sqrt((p[0] - px) * (p[0] - px) + (p[1] - pz) * (p[1] - pz));
      px = p[0]; pz = p[1];
    }
    return len;
  }
  /* Size of the teardrop whose outline is exactly `per` long. */
  function bightSize(per, m, puff) {
    var l = per / 2.3;
    for (var k = 0; k < 4; k++) l *= per / bightLength(l, m, puff);
    return l;
  }
  function bight(kx, ky, dx, dy, per, puff, g0, rollAmp, uBase) {
    if (per < 14) return;   // the last of it is hidden under the band of the knot
    var m = sstep(0, 150, per);
    var l = bightSize(per, m, puff);
    var n = clamp(Math.round(per / 11), 8, 56);
    begin();
    var s = 0, px = 0, pz = 0;
    for (var i = 0; i <= n; i++) {
      var tau = i / n, p = bightPoint(l, m, puff, tau), xi = p[0], ze = p[1];
      if (i) s += Math.sqrt((xi - px) * (xi - px) + (ze - pz) * (ze - pz));
      px = xi; pz = ze;
      var sr = Math.min(s, Math.max(per - s, 0));
      row(kx + dx * xi, ky + dy * xi, ze, -dy, dx, 0, rollAmp * Math.sin(Math.PI * tau),
        HW * fan(sr, g0) * (1 - 0.13 * Math.exp(-Math.pow((s - per / 2) / 20, 2))), uBase + s, foldAt(sr), 1e4, tau > 0.56 ? 0.8 : 1, 0, 0);
    }
    end();
  }

  /* ------------------------------------------------------------------ */
  /* Motion: what the ribbon does after the tap                          */
  /* ------------------------------------------------------------------ */
  var DT = 1 / 960;   // small enough that a frame arriving a little early or late does not show
  var T_GRAB = 0.14, T_PULL = 0.80, T_BEAT = 1.0; // the end is picked up · first pull unties the bow · a beat · then it is drawn away
  var WHIP = 3050, WHIP_POW = 2.15;

  function Motion() {
    this.perA0 = bightLength(LOOP_L, 1, PUFF);
    this.perB0 = this.perA0;
    this.P1 = this.perA0;            // pull needed to draw the right loop out of the knot
    this.bounds = [EL - 200, ET - 200, ER + 200, EB + 200];   // what the screen shows, in the ribbon's pixels
    this.o = { pk: [0, 0, 0], hand: [0, 0, 0], env: [0, 0, 0] };
    this.reset();
    this.tEnd = this.findEnd();
  }
  Motion.prototype.reset = function () {
    this.t = 0; this.p = 0; this.v = 0; this.X = 0; this.e = 0; this.ePrev = 0;
    this.dx = 0; this.dy = 0; this.dvx = 0; this.dvy = 0;   // the knot, tugged out of place
    this.fl = 0; this.flv = 0;                                // flutter of the pulled ribbon
    this.rel = 0; this.relv = 0;                              // the left loop relaxing once the bow gives
    this.kap = 1; this.kapv = 0;                              // the kink at the knot, springing straight
    this.col = 0; this.colv = 0;                              // the band around the middle, coming undone
    this.ex = 0; this.ey = 0; this.er = 0; this.evx = 0; this.evy = 0; this.evr = 0; // the envelope, nudged
    this.tPop = -1; this.tRel = -1;
  };
  /* How far the hand has pulled the end, in the ribbon's pixels. */
  Motion.prototype.handX = function (t) {
    var X1 = this.P1 + 30, q;
    if (t <= 0) return 0;
    if (t < T_GRAB) { q = t / T_GRAB; return 8 * q * q * (3 - 2 * q); }
    if (t < T_PULL) { q = (t - T_GRAB) / (T_PULL - T_GRAB); return 8 + (X1 - 8) * q * q * (3 - 2 * q); }
    if (t < T_BEAT) { q = Math.sin(Math.PI * (t - T_PULL) / (T_BEAT - T_PULL)); return X1 - 18 * q * q; }
    return X1 + WHIP * Math.pow(t - T_BEAT, WHIP_POW);
  };
  Motion.prototype.step = function () {
    var t = this.t;
    var X = this.handX(t), Xv = (this.handX(t + DT) - X) / DT;
    var e = X - this.p, ep = e > 0 ? e : 0;   // how far the ribbon is stretched between the knot and the hand
    // The knot resists: a little while the loop slips through, most just before it pops out.
    var rho;
    if (this.p < this.P1) { var f = this.p / this.P1; rho = 5 + 7 * sstep(0.5, 0.9, f) + 17 * sstep(0.9, 1, f); }
    else rho = 3 + 0.0034 * this.v;
    var acc = 0;
    if (ep > rho || this.v > 0) acc = 3025 * (ep - rho) + (ep > 0 ? 55 * (Xv - this.v) : 0);
    this.v += acc * DT;
    if (this.v < 0) this.v = 0;
    var p0 = this.p;
    this.p += this.v * DT;
    if (p0 < this.P1 && this.p >= this.P1) this.tPop = t;
    var w = this.p - this.P1 - this.perB0 - L_TB;        // > 0: the loose end has left the knot
    if (w > 0 && this.tRel < 0) this.tRel = t;

    // The knot is tugged towards the pull and springs back.
    var m = Math.min(13, 0.45 * ep) * (1 - sstep(0, 80, w));
    this.dvx += (2304 * (m * DIR_TA[0] - this.dx) - 29 * this.dvx) * DT;
    this.dvy += (2304 * (m * DIR_TA[1] - this.dy) - 29 * this.dvy) * DT;
    this.dx += this.dvx * DT; this.dy += this.dvy * DT;

    // A sudden drop in tension makes the ribbon flutter.
    var drop = this.ePrev - ep;
    if (drop > 0) this.flv += 0.42 * drop;
    this.flv += (-1668 * this.fl - 13 * this.flv) * DT;
    this.fl += this.flv * DT;
    this.ePrev = ep;

    if (this.tPop >= 0) {
      this.relv += (676 * (1 - this.rel) - 26 * this.relv) * DT; this.rel += this.relv * DT;
      this.colv += (484 * (1 - this.col) - 44 * this.colv) * DT; this.col += this.colv * DT;
    }
    if (this.tRel >= 0) { this.kapv += (-530 * this.kap - 42 * this.kapv) * DT; this.kap += this.kapv * DT; }

    // The envelope itself is dragged a touch.
    var tug = Math.min(3, 0.14 * ep), turn = -0.26 * Math.min(1, ep / 26);
    this.evx += (676 * (tug * DIR_TA[0] - this.ex) - 36 * this.evx) * DT;
    this.evy += (676 * (tug * DIR_TA[1] - this.ey) - 36 * this.evy) * DT;
    this.evr += (676 * (turn - this.er) - 36 * this.evr) * DT;
    this.ex += this.evx * DT; this.ey += this.evy * DT; this.er += this.evr * DT;

    this.X = X; this.e = e;
    this.t = t + DT;
  };
  Motion.prototype.at = function (t) {
    if (t < this.t - 1e-6) this.reset();
    while (this.t + DT <= t) this.step();
    return this.out();
  };
  Motion.prototype.out = function () {
    var o = this.o, t = this.t, p = this.p, X = this.X;
    var ep = this.e > 0 ? this.e : 0, ten = clamp(ep / 20, 0, 1);
    var q = Math.max(0, p - this.P1);
    o.t = t; o.p = p; o.q = q; o.ten = ten;
    o.perA = Math.max(0, this.perA0 - p);
    // The band round the middle: whole while the bow is tied; once the loop is out it shrinks to a plain
    // knot, and that slips free just as the last of the right tail is drawn in.
    o.collar = (1 - 0.55 * clamp(this.col, 0, 1)) * (1 - sstep(this.perB0 + L_TB - 110, this.perB0 + L_TB + 30, q));
    o.perB = this.perB0 - clamp(q, 0, this.perB0);
    var r = q - this.perB0;
    o.tailB = L_TB - clamp(r, 0, L_TB);
    o.w = r - L_TB;                          // how far the loose end has travelled from the knot
    o.kx = KX + this.dx; o.ky = KY + this.dy;
    o.rel = this.rel;
    o.speed = this.v;
    o.blur = clamp(this.v * 0.011, 0, 80);
    o.sp = clamp(this.v / 4000, 0, 1);
    o.lift = sstep(0, 0.16, t);
    o.handRoll = 0.16 * sstep(0.04, 0.5, t) + 0.05 * Math.sin(t * 9.0);
    o.flut = this.fl + o.sp * (0.06 * Math.sin(t * 37) + 0.04 * Math.sin(t * 61 + 1));
    o.tent = 1.6 * ten * (1 - sstep(0, 200, o.w));   // kept below the tails that lie on the band
    var reach = L_TA + X;
    o.hand[0] = KX + DIR_TA[0] * reach; o.hand[1] = KY + DIR_TA[1] * reach;
    o.hand[2] = Math.min(330, 4 + 30 * o.lift + 0.10 * X);
    o.Lf = L_TA + p;
    if (o.w <= 0) {
      o.hookA = 1;
      o.pk[0] = o.kx; o.pk[1] = o.ky; o.pk[2] = RING_Z + 3 + 5 * ten;
    } else {
      // Nothing holds the ribbon at the knot any more: it springs onto the straight line
      // from the envelope's top edge to the hand.
      var kap = this.kap, kc = clamp(kap, 0, 1);
      var hx = o.hand[0] - VX, hy = o.hand[1] - ET, hz = o.hand[2] - 1.6;
      var tt = clamp(((KX - VX) * hx + (KY - ET) * hy) / (hx * hx + hy * hy), 0, 1);
      var cx = VX + hx * tt, cy = ET + hy * tt, cz = 1.6 + hz * tt;
      o.hookA = kc;
      o.pk[0] = cx + (o.kx - cx) * kap; o.pk[1] = cy + (o.ky - cy) * kap; o.pk[2] = cz + (RING_Z + 8 - cz) * kc;
      var dxh = o.hand[0] - o.pk[0], dyh = o.hand[1] - o.pk[1], dzh = o.hand[2] - o.pk[2];
      o.Lf = mix(o.Lf, Math.sqrt(dxh * dxh + dyh * dyh + dzh * dzh), sstep(0, 0.08, t - this.tRel));
    }
    // The loose end on its way round the envelope.
    var wV = EB - KY, wH0 = wV + D_BACK, wU0 = wH0 + (ER - EL) + D_BACK;
    o.yEnd = o.w > 0 ? KY + o.w : -1;                    // on the lower band
    o.xEnd = ER - (o.w - wH0);                           // on the horizontal band
    o.w3 = o.w - wU0;                                    // past the top edge, on the upper band
    var L0 = Math.sqrt((o.pk[0] - VX) * (o.pk[0] - VX) + (o.pk[1] - ET) * (o.pk[1] - ET));
    o.L0 = L0;
    o.endOnStrap = o.w3 > L0 ? o.w3 - L0 : -1;           // beyond the kink, on the pulled part
    o.done = false;
    if (o.endOnStrap > 0) {
      var dl = Math.sqrt((o.hand[0] - o.pk[0]) * (o.hand[0] - o.pk[0]) + (o.hand[1] - o.pk[1]) * (o.hand[1] - o.pk[1])) || 1;
      var f2 = (o.endOnStrap - NOTCH - 80) / dl;
      var ex = o.pk[0] + (o.hand[0] - o.pk[0]) * f2, ey = o.pk[1] + (o.hand[1] - o.pk[1]) * f2, bb = this.bounds;
      o.done = f2 >= 1 || ex < bb[0] - HW || ex > bb[2] + HW || ey < bb[1] - HW || ey > bb[3] + HW;
    }
    o.env[0] = this.ex; o.env[1] = this.ey; o.env[2] = this.er;
    o.bb = this.bounds;
    return o;
  };
  /* The moment the last of the ribbon leaves the picture. */
  Motion.prototype.findEnd = function () {
    this.reset();
    var tEnd = 3.2;
    while (this.t < 3.2) {
      this.step();
      if (this.p > this.P1 + 2500 && this.out().done) { tEnd = this.t; break; }
    }
    this.reset();
    return tEnd;
  };

  /* ------------------------------------------------------------------ */
  /* The ribbon, built for one moment                                    */
  /* ------------------------------------------------------------------ */
  function bandH(st) {
    var wH0 = EB - KY + D_BACK;
    var moving = st.w > wH0 - 60;
    var xEnd = st.xEnd;
    if (moving && xEnd < EL - 260) return;
    var x1 = moving ? Math.min(ER + 160, xEnd) : ER + 160;
    var hook = 1 - sstep(0, 200, st.w);
    begin();
    for (var x = EL - 160, last = false; !last;) {
      if (x >= x1) { x = x1; last = true; }
      var dk = x - st.kx, hk = Math.exp(-dk * dk / 22500) * hook;
      var endD = moving ? xEnd - x : 1e4;
      var near = moving ? Math.exp(-endD / 110) * st.sp : 0;
      row(x + (st.kx - KX) * 0.6 * hk, HY + (st.ky - KY) * 0.6 * hk, 1 + st.tent * hk + 12 * near,
        0, 1, 0, 0.3 * near * Math.sin(st.t * 31), HW * (1 - 0.07 * hk), 3000 + x + st.q, 0, endD, 1, moving ? st.blur : 0, 1);
      x += Math.abs(dk) < 200 ? 22 : 56;
    }
    end();
  }

  function bandVLow(st) {
    var moving = st.w > 0;
    if (moving && st.yEnd > EB + 220) return;
    var hook = 1 - sstep(0, 90, st.w);
    var y0 = moving ? st.yEnd : st.ky;
    begin();
    for (var y = y0, last = false; !last;) {
      if (y >= EB + 160) { y = EB + 160; last = true; }
      var sk = Math.max(0, y - st.ky);
      var endD = moving ? y - y0 : 1e4;
      var near = moving ? Math.exp(-endD / 110) * st.sp : 0;
      row(VX + (st.kx - VX) * Math.exp(-sk / 160) * hook, y, mix(1.4, RING_Z - 6, Math.exp(-sk / 55) * hook) + 12 * near,
        -1, 0, 0, 0.3 * near * Math.sin(st.t * 29 + 1), HW * mix(1, fan(sk, 0.36), hook), 5000 + (EB - y) + st.q,
        hook * foldAt(sk), endD, 1, moving ? st.blur : 0, 1);
      y += (y - y0) < 190 ? 14 : 58;
    }
    end();
  }

  /* The pulled strand above the knot: from the knot (later: the kink) up and over the top edge. */
  function strandUpper(st) {
    var pk = st.pk, L0 = st.L0 || 1;
    var ux = (VX - pk[0]) / L0, uy = (ET - pk[1]) / L0;
    var moving = st.w3 > 0;
    var sMax = moving ? L0 - st.w3 : L0 + 170;
    if (sMax <= 2) return;
    var kc = st.hookA;
    begin();
    for (var s = 0, last = false; !last;) {
      if (s >= sMax) { s = sMax; last = true; }
      var endD = moving ? sMax - s : 1e4;
      var near = moving ? Math.exp(-endD / 110) * st.sp : 0;
      var zTied = mix(1.6, pk[2], Math.exp(-s / 60));
      var zFree = 1.6 + (pk[2] - 1.6) * clamp(1 - s / L0, 0, 1);
      row(pk[0] + ux * s, pk[1] + uy * s, mix(zFree, zTied, kc) + 12 * near,
        -uy, ux, 0, st.flut * (1 - kc) * Math.sin(Math.PI * clamp(s / L0, 0, 1)) + 0.3 * near * Math.sin(st.t * 33),
        HW * mix(1, fan(s, 0.36), kc), L_TA + st.p + CORE + s, kc * foldAt(s), endD, 1, moving ? st.blur : 0, 1);
      s += s < 200 ? 14 : 58;
    }
    end();
  }

  /* The pulled tail: from the knot to the hand. Straight while it is taut, sagging when it goes slack. */
  function strap(st) {
    var R = st.pk, Hd = st.hand, Lf = st.Lf;
    var ddx = Hd[0] - R[0], ddy = Hd[1] - R[1], ddz = Hd[2] - R[2];
    var Dxy = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
    var D3 = Math.sqrt(Dxy * Dxy + ddz * ddz);
    var slack = Lf - D3;
    var depth = slack > 0 ? Math.sqrt(0.375 * slack * 0.5 * D3) : 0;
    var wave = slack > 0 ? Math.min(10, 2 * Math.sqrt(0.5 * slack / Lf) / 0.037) : 0;
    var ux = ddx / Dxy, uy = ddy / Dxy;
    var kc = st.hookA, s0 = st.endOnStrap, count = 0, bb = st.bb;
    begin();
    for (var s = s0 > 0 ? s0 : 0, last = false; !last;) {
      if (s >= Lf) { s = Lf; last = true; }
      var f = s / Lf;
      var x = R[0] + ddx * f, y = R[1] + ddy * f;
      var z = Math.max(R[2] + ddz * f - depth * 4 * f * (1 - f) + wave * Math.sin(0.037 * (Lf - s) - st.t * 16) * Math.sin(Math.PI * f), 3.2);
      var zd = 3.2 + (R[2] - 3.2) * Math.exp(-s / 36) + 2.0 * Math.sin((Lf - s) / 52 + 2.1) * (1 - Math.exp(-s / 70));
      z = mix(zd, z, st.lift);
      var endD = Lf - s;
      if (s0 > 0 && s - s0 < endD) endD = s - s0;
      row(x, y, z, -uy, ux, 0,
        st.handRoll * Math.pow(f, 1.4) + st.flut * Math.sin(Math.PI * (1.2 * f + 0.15)) * sstep(0, 0.12, f),
        HW * mix(1, fan(s, 0.36), kc), Lf - s, kc * foldAt(s), endD, 1, s0 > 0 ? st.blur : 0, 0);
      if (++count > 2 && (x < bb[0] - 400 || x > bb[2] + 400 || y < bb[1] - 400 || y > bb[3] + 400)) break; // far off the screen
      s += s < 220 ? 12 : 44;
    }
    end();
  }

  /* The same strand once nothing holds it at the knot: one strip from the top edge, round the fading
     bend, to the hand. */
  function strandFree(st) {
    var pk = st.pk, Hd = st.hand, L0 = st.L0 || 1, kc = st.hookA;
    var ax = (pk[0] - VX) / L0, ay = (pk[1] - ET) / L0;                // top edge -> bend
    var bx = Hd[0] - pk[0], by = Hd[1] - pk[1], bz = Hd[2] - pk[2];
    var Lb = Math.sqrt(bx * bx + by * by) || 1;
    bx /= Lb; by /= Lb;                                                // bend -> hand
    var slope = bz / Lb, RO = Math.min(80, L0 * 0.5, Lb * 0.5);        // the bend is rounded over RO
    var d0 = st.w3 > 0 ? st.w3 : -170, total = L0 + Lb, count = 0, bb = st.bb;
    begin();
    for (var d = d0, last = false; !last;) {
      if (d >= total) { d = total; last = true; }
      var x, y, z, sx, sy;
      var e = d - L0;                                                  // distance past the bend
      if (e < -RO || e > RO) {
        if (e < 0) { x = VX + ax * d; y = ET + ay * d; sx = -ay; sy = ax; }
        else { x = pk[0] + bx * e; y = pk[1] + by * e; sx = -by; sy = bx; }
      } else {
        var tau = (e + RO) / (2 * RO), m = 1 - tau;
        var x0 = pk[0] - ax * RO, y0 = pk[1] - ay * RO, x1 = pk[0] + bx * RO, y1 = pk[1] + by * RO;
        x = m * m * x0 + 2 * m * tau * pk[0] + tau * tau * x1;
        y = m * m * y0 + 2 * m * tau * pk[1] + tau * tau * y1;
        sx = -(ay * m + by * tau); sy = ax * m + bx * tau;
      }
      if (e < 0) {
        var up = -e;
        z = mix(1.6 + (pk[2] - 1.6) * clamp(1 - up / L0, 0, 1), mix(1.6, pk[2], Math.exp(-up / 60)), kc);
      } else {
        z = pk[2] + slope * e;
      }
      var endD = total - d;
      if (st.w3 > 0 && d - d0 < endD) endD = d - d0;
      var near = st.w3 > 0 ? Math.exp(-(d - d0) / 110) * st.sp : 0;
      var ae = Math.abs(e);
      row(x, y, z + 12 * near, sx, sy, 0,
        st.flut * Math.sin(Math.PI * clamp(d / total, 0, 1) * 2.2) * (1 - kc) + st.handRoll * clamp(e / 600, 0, 1) + 0.3 * near * Math.sin(st.t * 33),
        HW * mix(1, fan(ae, 0.36), kc), st.Lf + L0 - d, kc * foldAt(ae), endD, 1, st.w3 > 0 ? st.blur : 0, 2);
      if (++count > 3 && e > 0 && (x < bb[0] - 400 || x > bb[2] + 400 || y < bb[1] - 400 || y > bb[3] + 400)) break;
      d += ae < 220 ? 14 : 50;
    }
    end();
  }

  /* A tail lying on the envelope (the right one, until it is drawn into the knot). */
  function tailDraped(st) {
    var len = st.tailB;
    if (len < 4) return;
    var g0 = mix(0.34, 0.40, st.rel), m0 = L_TB - len, zr = RING_Z - 3, fl = 3.2;
    var bl = len < L_TB ? st.blur * 0.5 : 0;
    begin();
    for (var s = 0, last = false; !last;) {
      if (s >= len) { s = len; last = true; }
      var mm = m0 + s;
      row(st.kx + DIR_TB[0] * s, st.ky + DIR_TB[1] * s,
        fl + (zr - fl) * Math.exp(-s / 36) + 2.0 * Math.sin(mm / 52 + 0.8) * (1 - Math.exp(-s / 70)),
        -DIR_TB[1], DIR_TB[0], 0, 0, HW * fan(s, g0), 8000 + mm, foldAt(s), len - s, 1, bl, 0);
      s += s < 200 ? 13 : 30;
    }
    end();
  }

  /* The band that cinches the middle of the bow: an arch that comes up from behind the bundle, goes over
     it and down behind it again, so its two ends are never seen. Once the bow has come apart it is
     smaller (a plain knot), and it shrinks away when the ribbon slips free. */
  function collar(st) {
    var amt = st.collar;
    if (amt <= 0.02) return;
    var R = 20 + 17 * amt, span = 1.9 * sstep(0, 0.3, amt), lift = 44 * Math.pow(amt, 0.6);
    var wd = 37 * (0.62 + 0.38 * amt) * (1 - 0.05 * st.ten);
    begin();
    rowCup = 0.6;
    for (var i = 0; i <= 16; i++) {
      var a = (i / 8 - 1) * span, s = R * Math.sin(a);
      row(st.kx + 0.1 * s, st.ky - 2 + s, 15 * Math.min(1, amt * 2.5) + lift * Math.cos(a), -1, 0.1, 0, 0,
        wd * (0.8 + 0.2 * Math.max(Math.cos(a), 0)), 9000 + R * a, 0.5, 1e4, 1, 0, 0);
    }
    end();
    rowCup = 0;
  }

  function buildRibbon(st, perA0) {
    resetMesh();
    // lowest first, so soft edges blend over what lies beneath them
    bandH(st);
    bandVLow(st);
    if (st.w > 0) strandFree(st); else strandUpper(st);
    tailDraped(st);
    var turnB = -0.09 * st.rel, cb = Math.cos(turnB), sb = Math.sin(turnB);
    bight(st.kx, st.ky, DIR_LB[0] * cb - DIR_LB[1] * sb, DIR_LB[0] * sb + DIR_LB[1] * cb, st.perB,
      PUFF * (1 - 0.3 * st.rel), mix(0.34, 0.40, st.rel), -0.07, 7000);
    // The loop that is being drawn into the knot swings round to face the pull and twists as it gets small.
    var small = 1 - st.perA / perA0, turnA = -0.24 * small, ca = Math.cos(turnA), sa = Math.sin(turnA);
    bight(st.kx, st.ky, DIR_LA[0] * ca - DIR_LA[1] * sa, DIR_LA[0] * sa + DIR_LA[1] * ca, st.perA,
      PUFF * (1 - 0.2 * st.ten), 0.34, 0.07 + 0.4 * small * small, L_TA + st.p + (perA0 - st.perA));
    if (st.w <= 0) strap(st);
    collar(st);
  }

  /* ------------------------------------------------------------------ */
  /* Paper: the pocket (fixed) and the flap (bends as it lifts)          */
  /* ------------------------------------------------------------------ */
  var POCKET = (function () {
    var pts = [[0, 165], [385, FLAP_TIP], [0, ART_H], [385, FLAP_TIP], [768, 172], [768, ART_H], [385, FLAP_TIP], [768, ART_H], [0, ART_H]];
    var a = new Float32Array(pts.length * 8);
    pts.forEach(function (p, i) {
      a.set([p[0], p[1], 0, 0, 0, 1, p[0] / ART_W, p[1] / ART_H], i * 8);
    });
    return a;
  })();
  var FLAP_R = (function () {
    var r = [165, 172];
    for (var i = 0; i <= 30; i++) r.push(FLAP_TIP * i / 30);
    return r.sort(function (a, b) { return a - b; });
  })();
  var flapVerts = new Float32Array(FLAP_R.length * 2 * 8);
  /* base, tip: how far the flap has turned at the fold and at its point, in radians. */
  function buildFlap(base, tip) {
    var y = 0, z = 0, prev = 0;
    for (var i = 0; i < FLAP_R.length; i++) {
      var r = FLAP_R[i];
      var mid = (prev + r) / 2, am = base + (tip - base) * Math.pow(mid / FLAP_TIP, 1.5);
      y += Math.cos(am) * (r - prev); z += Math.sin(am) * (r - prev);
      prev = r;
      var a = base + (tip - base) * Math.pow(r / FLAP_TIP, 1.5);
      var xl = r <= 165 ? 0 : 385 * (r - 165) / (FLAP_TIP - 165);
      var xr = r <= 172 ? 768 : 768 - 383 * (r - 172) / (FLAP_TIP - 172);
      flapVerts.set([xl, y, z, 0, -Math.sin(a), Math.cos(a), xl / ART_W, r / ART_H,
        xr, y, z, 0, -Math.sin(a), Math.cos(a), xr / ART_W, r / ART_H], i * 16);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Shaders                                                             */
  /* ------------------------------------------------------------------ */
  var VS_COMMON = [
    'uniform vec4 uView; uniform vec4 uEnv; uniform vec2 uSh;',
    'const vec2 PIVOT = vec2(384.0, 688.0); const float CAM = 3200.0;',
    'vec2 envXf(vec2 p){ vec2 a = p - PIVOT; return vec2(a.x*uEnv.x - a.y*uEnv.y, a.x*uEnv.y + a.y*uEnv.x) + PIVOT + uEnv.zw; }',
    'float depthOf(float z){ return 1.0 - 2.0*(z + 20.0)/1100.0; }',
    'vec4 toClip(vec3 p){ vec2 w = envXf(p.xy); float k = CAM/(CAM - p.z); vec2 q = PIVOT + (w - PIVOT)*k; return vec4(q*uView.xy + uView.zw, depthOf(p.z), 1.0); }',
    'vec4 toGround(vec3 p){ vec2 g = envXf(p.xy) + uSh*max(p.z, 0.0); return vec4(g*uView.xy + uView.zw, depthOf(p.z), 1.0); }',
    // the ribbon is modelled in its own pixels: uRib is the knot (x, y) and the ribbon's size on the artwork
    'uniform vec3 uRib;',
    'vec3 ribbonAt(vec3 p){ return vec3(uRib.xy + (p.xy - uRib.xy)*uRib.z, p.z*uRib.z); }'
  ].join('\n');

  var RIBBON_ATTR = 'attribute vec3 aPos; attribute vec3 aTan; attribute vec3 aSide; attribute vec2 aUV; attribute vec4 aMisc; attribute vec2 aExtra;';

  var VS_RIBBON = [RIBBON_ATTR, VS_COMMON,
    'varying vec3 vPos; varying vec3 vT; varying vec3 vS; varying vec3 vUV; varying vec4 vMisc; varying vec2 vExtra; varying vec2 vG;',
    'void main(){',
    '  vPos = aPos; vT = aTan; vS = aSide; vUV = vec3(aUV.x, aUV.y, abs(aUV.y)); vMisc = aMisc; vExtra = aExtra;',
    '  vec3 p = ribbonAt(aPos);',
    '  p.z = max(p.z, 0.3);',   // a rolled edge must not dip under the paper
    '  vec2 g = envXf(p.xy) + uSh*max(p.z, 0.0);',
    '  vG = (g*uView.xy + uView.zw)*0.5 + 0.5;',
    '  gl_Position = toClip(p);',
    '}'].join('\n');

  var FS_RIBBON = [
    'precision highp float;',
    'TAPS',   // replaced by the number of shadow samples for the chosen quality
    'uniform vec3 uL; uniform sampler2D uLight; uniform vec2 uPx; uniform vec4 uClip; uniform float uNotch; uniform float uHk;',
    'varying vec3 vPos; varying vec3 vT; varying vec3 vS; varying vec3 vUV; varying vec4 vMisc; varying vec2 vExtra; varying vec2 vG;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
    // height of whatever lies o ribbon pixels away, towards the light (the map holds heights above the artwork)
    'float hgt(vec2 o){ vec4 c = texture2D(uLight, vG + o*uPx); return (c.r*65280.0 + c.g*255.0)*uHk*step(0.5, c.a); }',
    'float occ(vec2 o, float z0){ return smoothstep(0.0, 4.0, hgt(o) - z0); }',
    'void main(){',
    '  float u = vUV.x, v = vUV.y/vUV.z, av = abs(v);',
    '  float fold = vMisc.x;',
    '  if (vMisc.w > 1.5) { if (vPos.y < uClip.y) discard; }',
    '  else if (vMisc.w > 0.5 && (vPos.x < uClip.x || vPos.x > uClip.z || vPos.y < uClip.y || vPos.y > uClip.w)) discard;',
    '  float cut = vMisc.y - uNotch*(1.0 - av);',            // the V cut at the ends
    '  if (cut <= 0.0) discard;',
    '  float alpha = smoothstep(0.0, 1.6 + vExtra.x, cut);',
    '  vec3 T = normalize(vT);',
    '  vec3 S = normalize(vS - T*dot(vS, T));',
    '  vec3 N = cross(T, S);',
    // gathers near the knot: uneven ridges that run along the ribbon
    '  float a1 = v*8.2 + 0.7 + 0.5*sin(u*0.004);',
    '  float ridge = sin(a1) + 0.5*sin(a1*1.83 + 2.1);',
    '  float slope = fold*(1.4*cos(a1) + 0.85*cos(a1*1.83 + 2.1));',
    // the cloth is never perfectly flat: slow waves that travel with the material, and fine streaks of the weave
    '  float und = 0.05*sin(u*0.0205 + 1.4*sin(u*0.0063)) + 0.02*sin(u*0.051 + v*1.7);',
    '  float streak = noise(vec2(u*0.011, v*23.0)) - 0.5;',
    '  float edge = smoothstep(0.93, 1.0, av)*sign(v);',     // the woven edge is rounded
    '  vec3 n = normalize(N - S*(slope + 0.08*v*(1.0 - fold) - vExtra.y*v + 0.022*streak - 0.9*edge) - T*und);',
    '  float face = 1.0;',
    '  if (n.z < 0.0) { n = -n; face = 0.0; }',
    // soft shadow of whatever is higher, between here and the light: the further away, the softer
    '  float z0 = vPos.z + 1.0 + 3.0*(1.0 - n.z);',
    '  highp vec2 fc = gl_FragCoord.xy;',   // gl_FragCoord itself is medium precision in WebGL 1: too coarse for this arithmetic on some phones
    '  float phi = 6.2832*fract(52.9829189*fract(dot(fc, vec2(0.06711056, 0.00583715))));',
    '  vec2 sd = vec2(cos(phi), sin(phi));',
    '  float sum = 0.0, cnt = 0.0;',
    '  for (int i = 0; i < TAPS_A; i++) {',
    '    float d = hgt(sd*sqrt((float(i) + 0.5)/float(TAPS_A))*17.0) - z0;',
    '    if (d > 0.0) { sum += d; cnt += 1.0; }',
    '    sd = vec2(sd.x*-0.7374 - sd.y*0.6755, sd.x*0.6755 + sd.y*-0.7374);', // turn by the golden angle
    '  }',
    '  float sh = 0.0;',
    '  if (cnt > 0.0) {',
    '    float r = clamp(sum/cnt*0.42, 2.0, 17.0);',
    '    sd = vec2(-sd.y, sd.x);',
    '    for (int j = 0; j < TAPS_B; j++) {',
    '      sh += occ(sd*sqrt((float(j) + 0.5)/float(TAPS_B))*r, z0);',
    '      sd = vec2(sd.x*-0.7374 - sd.y*0.6755, sd.x*0.6755 + sd.y*-0.7374);',
    '    }',
    '    sh /= float(TAPS_B);',
    '  }',
    // satin: soft diffuse light plus a sheen that follows the threads
    '  float ndl = dot(n, uL);',
    '  float wrap = clamp((ndl + 0.30)/1.30, 0.0, 1.0);',
    '  float diff = wrap*wrap*(3.0 - 2.0*wrap);',
    '  vec3 H = normalize(uL + vec3(0.0, 0.0, 1.0));',
    '  vec3 t1 = normalize(T - n*dot(T, n));',
    '  vec3 t2 = cross(n, t1);',
    '  float th = dot(t1, H), bh = dot(t2, H);',
    '  float lobe = pow(max(dot(n, H), 0.0), 6.0);',
    '  float spec = (0.75*pow(max(1.0 - th*th, 0.0), 6.0) + 0.35*pow(max(1.0 - bh*bh, 0.0), 22.0))*lobe*mix(0.3, 1.0, face);',
    '  spec *= 1.0 + 0.2*streak;',
    '  float crease = 1.0 - 0.20*fold*(0.5 - 0.33*ridge);',
    '  vec3 amb = vec3(0.612, 0.620, 0.632)*vMisc.z*crease;',
    '  vec3 dir = vec3(1.0, 0.985, 0.955)*(0.22*diff + 0.20*spec)*(1.0 - 0.8*sh);',
    '  vec3 col = (amb + dir)*(1.0 + 0.012*streak);',
    '  col = mix(col*0.94, col, face);',
    '  gl_FragColor = vec4(min(col, vec3(1.0))*alpha, alpha);',
    '}'].join('\n');

  /* Light pass: everything that casts a shadow, seen from the light, storing its height. */
  var VS_RIBBON_LIGHT = [RIBBON_ATTR, VS_COMMON,
    'varying vec3 vPos; varying vec2 vV; varying vec4 vMisc; varying float vH;',
    'void main(){ vPos = aPos; vV = vec2(aUV.y, abs(aUV.y)); vMisc = aMisc; vec3 p = ribbonAt(aPos); p.z = max(p.z, 0.3); vH = p.z; gl_Position = toGround(p); }'].join('\n');
  var FS_RIBBON_LIGHT = [
    'precision highp float;',
    'uniform vec4 uClip; uniform float uNotch;',
    'varying vec3 vPos; varying vec2 vV; varying vec4 vMisc; varying float vH;',
    'void main(){',
    '  if (vMisc.w > 1.5) { if (vPos.y < uClip.y) discard; }',
    '  else if (vMisc.w > 0.5 && (vPos.x < uClip.x || vPos.x > uClip.z || vPos.y < uClip.y || vPos.y > uClip.w)) discard;',
    '  if (vMisc.y - uNotch*(1.0 - abs(vV.x/vV.y)) <= 0.0) discard;',
    '  float h = clamp(vH, 0.0, 2000.0)*32.0; float hi = floor(h/256.0);',
    '  gl_FragColor = vec4(hi/255.0, (h - hi*256.0)/255.0, 0.0, 1.0);',
    '}'].join('\n');

  var PAPER_ATTR = 'attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aTex;';
  var VS_PAPER = [PAPER_ATTR, VS_COMMON,
    'varying vec2 vTex; varying vec3 vN;',
    'void main(){ vTex = aTex; vN = aNrm; gl_Position = toClip(aPos); }'].join('\n');
  var FS_PAPER = [
    'precision highp float;',
    'uniform sampler2D uTex; uniform vec3 uL; uniform vec2 uSize; uniform float uCubic;',
    'uniform sampler2D uShade; uniform float uShadeOn; uniform float uOpen; uniform float uPocket;',
    'varying vec2 vTex; varying vec3 vN;',
    // Catmull-Rom filtering in nine linear look-ups: keeps edges crisp where the picture is shown larger than it is.
    'vec3 cubic(vec2 uv){',
    '  vec2 pos = uv*uSize, p1 = floor(pos - 0.5) + 0.5, f = pos - p1;',
    '  vec2 w0 = f*(-0.5 + f*(1.0 - 0.5*f)), w1 = 1.0 + f*f*(-2.5 + 1.5*f), w2 = f*(0.5 + f*(2.0 - 1.5*f)), w3 = f*f*(-0.5 + 0.5*f);',
    '  vec2 w12 = w1 + w2, t0 = (p1 - 1.0)/uSize, t3 = (p1 + 2.0)/uSize, t12 = (p1 + w2/w12)/uSize;',
    '  vec3 c = texture2D(uTex, vec2(t0.x, t0.y)).rgb*w0.x*w0.y + texture2D(uTex, vec2(t12.x, t0.y)).rgb*w12.x*w0.y + texture2D(uTex, vec2(t3.x, t0.y)).rgb*w3.x*w0.y',
    '         + texture2D(uTex, vec2(t0.x, t12.y)).rgb*w0.x*w12.y + texture2D(uTex, vec2(t12.x, t12.y)).rgb*w12.x*w12.y + texture2D(uTex, vec2(t3.x, t12.y)).rgb*w3.x*w12.y',
    '         + texture2D(uTex, vec2(t0.x, t3.y)).rgb*w0.x*w3.y + texture2D(uTex, vec2(t12.x, t3.y)).rgb*w12.x*w3.y + texture2D(uTex, vec2(t3.x, t3.y)).rgb*w3.x*w3.y;',
    '  return clamp(c, 0.0, 1.0);',
    '}',
    'void main(){',
    '  vec3 n = normalize(vN);',
    '  float sh = clamp(1.0 + 0.6*(dot(n, uL) - uL.z), 0.5, 1.0);', // exactly 1 while the paper lies flat; never brighter (white paper would burn out)
    '  highp vec2 fc = floor(gl_FragCoord.xy);',
    '  float grain = fract(sin(dot(fc, vec2(12.9898, 78.233)))*43758.5453) - 0.5;', // tooth of the paper
    '  vec3 c;',
    '  if (uCubic > 0.5) c = cubic(vTex); else c = texture2D(uTex, vTex).rgb;',
    '  if (uPocket*uShadeOn > 0.5 && uOpen < 1.0) {',   // the closed flap's shadow on the pocket, leaving as the flap lifts
    '    float y = (vTex.y*1376.0 - 156.0)/720.0;',   // rows 156 ... 876 of the picture
    '    if (y > 0.0 && y < 1.0) c *= mix(texture2D(uShade, vec2(vTex.x, y)).rgb, vec3(1.0), uOpen);',
    '  }',
    '  gl_FragColor = vec4(c*sh*(1.0 + 0.014*grain), 1.0);',
    '}'].join('\n');
  var VS_PAPER_LIGHT = [PAPER_ATTR, VS_COMMON,
    'varying float vH;',
    'void main(){ vH = aPos.z; gl_Position = toGround(aPos); }'].join('\n');
  var FS_PAPER_LIGHT = [
    'precision highp float;',
    'varying float vH;',
    'void main(){ float h = clamp(vH, 0.0, 2000.0)*32.0; float hi = floor(h/256.0); gl_FragColor = vec4(hi/255.0, (h - hi*256.0)/255.0, 0.0, 1.0); }'].join('\n');

  var VS_QUAD = 'attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP*0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }';
  /* Sorts shadow casters by height: low ones give tight contact shadows, high ones wide soft ones. */
  var FS_WEIGHTS = [
    'precision highp float;',
    'uniform sampler2D uTex; varying vec2 vUv;',
    'void main(){',
    '  vec4 c = texture2D(uTex, vUv);',
    '  float h = (c.r*65280.0 + c.g*255.0)/32.0;',
    '  float lo = 1.0 - smoothstep(3.0, 20.0, h), hi = smoothstep(90.0, 260.0, h);',
    '  gl_FragColor = vec4(lo, 1.0 - lo - hi, hi, 1.0)*c.a;',
    '}'].join('\n');
  var FS_BLUR = [
    'precision highp float;',   // medium precision would place the samples a fraction of a pixel off on tall screens
    'uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;',
    'void main(){',
    '  vec4 c = texture2D(uTex, vUv)*0.227027;',
    '  c += (texture2D(uTex, vUv + uDir*1.384615) + texture2D(uTex, vUv - uDir*1.384615))*0.316216;',
    '  c += (texture2D(uTex, vUv + uDir*3.230769) + texture2D(uTex, vUv - uDir*3.230769))*0.070270;',
    '  gl_FragColor = c;',
    '}'].join('\n');
  /* uPocketOff: once the ribbon has gone, the lifted flap's shadow falls only into the opening (on the lining
     and the card inside), never on the front of the pocket: an open envelope shows no shadow of its flap. */
  var FS_SHADOW = [
    'precision highp float;',
    'uniform sampler2D uS1; uniform sampler2D uS2; uniform sampler2D uS3; uniform vec3 uK; varying vec2 vUv;',
    'uniform vec4 uView; uniform vec4 uEnv; uniform float uPocketOff;',
    'void main(){',
    '  float a = texture2D(uS1, vUv).r*uK.x, b = texture2D(uS2, vUv).g*uK.y, c = texture2D(uS3, vUv).b*uK.z;',
    '  float s = 1.0 - (1.0 - a)*(1.0 - b)*(1.0 - c);',
    // this point on the picture (pixels of the artwork), with the envelope's nudge (envXf) undone
    '  vec2 w = ((vUv*2.0 - 1.0) - uView.zw)/uView.xy - vec2(384.0, 688.0) - uEnv.zw;',
    '  vec2 q = vec2(w.x*uEnv.x + w.y*uEnv.y, w.y*uEnv.x - w.x*uEnv.y) + vec2(384.0, 688.0);',
    '  float edge = q.x <= 385.0 ? 165.0 + 640.6*q.x/385.0 : 172.0 + 633.6*(768.0 - q.x)/383.0;',   // the flap's lower edges
    // (only on the envelope: on the table beside it, where the canvas is wider, the shadow stays whole)
    '  float on = smoothstep(-1.0, 1.0, q.x)*(1.0 - smoothstep(767.0, 769.0, q.x))*(1.0 - smoothstep(1375.0, 1377.0, q.y));',
    '  s *= 1.0 - uPocketOff*on*smoothstep(-1.0, 1.0, q.y - edge);',
    '  gl_FragColor = vec4(vec3(0.20, 0.16, 0.13)*s, s);',
    '}'].join('\n');

  /* ------------------------------------------------------------------ */
  /* Renderer                                                            */
  /* ------------------------------------------------------------------ */
  function program(gl, vs, fs, attribs) {
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    attribs.forEach(function (name, i) { gl.bindAttribLocation(p, i, name); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }

  function Renderer(canvas, image, shade) {
    var opts = { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true };
    var gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) throw new Error('WebGL is not available');
    if (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision < 1) throw new Error('no high precision');
    this.gl = gl; this.canvas = canvas;
    var RA = ['aPos', 'aTan', 'aSide', 'aUV', 'aMisc', 'aExtra'], PA = ['aPos', 'aNrm', 'aTex'];
    this.RA = RA;
    this.PA = PA;
    this.quality = -1;
    this.ribbons = [];    // the ribbon's program for each quality level, built when first needed and kept
    this.pRibbon = null;
    this.setQuality(0);
    this.pPaper = program(gl, VS_PAPER, FS_PAPER, PA);
    this.pRibbonLight = program(gl, VS_RIBBON_LIGHT, FS_RIBBON_LIGHT, RA);
    this.pPaperLight = program(gl, VS_PAPER_LIGHT, FS_PAPER_LIGHT, PA);
    this.pWeights = program(gl, VS_QUAD, FS_WEIGHTS, ['aP']);
    this.pBlur = program(gl, VS_QUAD, FS_BLUR, ['aP']);
    this.pShadow = program(gl, VS_QUAD, FS_SHADOW, ['aP']);

    this.bRibbon = gl.createBuffer();
    this.bRibbonI = gl.createBuffer();
    this.bPocket = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bPocket);
    gl.bufferData(gl.ARRAY_BUFFER, POCKET, gl.STATIC_DRAW);
    this.bFlap = gl.createBuffer();
    this.bQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // The closed flap's shadow on the pocket (pocket-shade.jpg), on texture unit 4; without it the pocket is
    // drawn without that shadow.
    this.shadeTex = null;
    if (shade) {
      this.shadeTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, this.shadeTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, shade);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
    }

    this.image = image;
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    this.texDiv = 0;
    this.texSize = [ART_W, ART_H];
    this.sharp = true;    // may the finer (costlier) picture filter be used: only for the picture that stands still
    this.cubic = false;
    this.texes = {};      // the picture as a texture, one for each size made so far (see useTexture)
    this.tex = null;      // the one in use; layout() chooses it, once the size on screen is known

    this.targets = null;
    this.view = [1, 1, 0, 0];
    this.env = [1, 0, 0, 0];
    gl.disable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
  }

  /* 0: best ... 3: lightest. Fewer shadow samples and a smaller shadow map on slower phones. */
  var TAPS = ['#define TAPS_A 14\n#define TAPS_B 20', '#define TAPS_A 10\n#define TAPS_B 14', '#define TAPS_A 6\n#define TAPS_B 8', '#define TAPS_A 4\n#define TAPS_B 5'];
  var LIGHT_SCALE = [1, 1, 0.5, 0.5];   // size of the shadow map, as a share of the canvas
  Renderer.prototype.setQuality = function (q) {
    if (q === this.quality) return;
    this.quality = q;
    this.pRibbon = this.ribbons[q] || (this.ribbons[q] = program(this.gl, VS_RIBBON, FS_RIBBON.replace('TAPS', TAPS[q]), this.RA));
  };
  /* The envelope picture as a texture. The file has more pixels than the artwork's 768 across; where the
     screen shows the envelope with fewer (across: its width in device pixels), a half-size copy is used,
     because WebGL 1 has no mip-maps for a picture of this shape and one shrunk too far would shimmer. */
  Renderer.prototype.useTexture = function (across) {
    var gl = this.gl, img = this.image, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var div = 1;
    while ((w / div > ART_W && w / (div * 2) >= across / 1.1) || w / div > this.maxTex || h / div > this.maxTex) div *= 2;
    if (div === this.texDiv) return;
    this.texDiv = div;
    var made = this.texes[div];
    if (!made) {   // each size is prepared once and kept: the still picture and the moving one may want different ones
      var src = img;
      if (div > 1) {
        src = document.createElement('canvas');
        src.width = Math.max(1, Math.round(w / div)); src.height = Math.max(1, Math.round(h / div));
        var g = src.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, src.width, src.height);
      }
      var tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      made = this.texes[div] = { tex: tex, size: [div > 1 ? src.width : w, div > 1 ? src.height : h] };
    }
    this.tex = made.tex;
    this.texSize = made.size;
  };
  /* Opacity (0-255) of the middle of the picture just drawn: 0 means nothing reached the screen. */
  Renderer.prototype.centreAlpha = function () {
    var gl = this.gl, px = new Uint8Array(4);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px[3];
  };
  /* Milliseconds one frame takes, measured by waiting for the graphics card to finish it. */
  Renderer.prototype.measure = function (drawFrame) {
    var gl = this.gl, px = new Uint8Array(4), best = 1e9, now = window.performance;
    for (var i = 0; i < 5; i++) {
      var t0 = now.now();
      drawFrame();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      var ms = now.now() - t0;
      if (i > 1 && ms < best) best = ms;   // the first frames also pay for setting things up
    }
    return best;
  };

  Renderer.prototype.target = function (w, h, filter, depth) {
    var gl = this.gl;
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
    return { tex: tex, fb: fb, rb: rb, w: w, h: h };
  };

  Renderer.prototype.freeTargets = function () {
    var gl = this.gl;
    (this.targets || []).forEach(function (t) {
      gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb);
      if (t.rb) gl.deleteRenderbuffer(t.rb);
    });
    this.targets = null;
  };

  /* cw, ch: canvas size in device pixels. left, top, scale: where the artwork sits, in CSS pixels.
     soft: [width, height] of the canvas the soft shadows are tuned for, when that is not this one. The shadows
     are blurred by a fixed number of drawn pixels, so the finer still picture would otherwise get tighter
     shadows than the moving picture that takes over from it. */
  Renderer.prototype.layout = function (cw, ch, vw, vh, left, top, scale, soft) {
    var gl = this.gl;
    var ls = LIGHT_SCALE[this.quality];
    var sw = soft ? soft[0] : cw, sh = soft ? soft[1] : ch;
    if (this.canvas.width !== cw || this.canvas.height !== ch || !this.targets || this.lightScale !== ls || this.softW !== sw || this.softH !== sh) {
      this.canvas.width = cw; this.canvas.height = ch;
      this.lightScale = ls;
      this.softW = sw; this.softH = sh;
      this.freeTargets();
      var w = sw / 2, h = sh / 2;
      this.tLight = this.target(cw * ls, ch * ls, gl.NEAREST, true);
      this.tW = this.target(w, h, gl.LINEAR, false);
      this.m1 = this.target(w / 2, h, gl.LINEAR, false); this.s1 = this.target(w / 2, h / 2, gl.LINEAR, false);
      this.m2 = this.target(w / 4, h / 2, gl.LINEAR, false); this.s2 = this.target(w / 4, h / 4, gl.LINEAR, false);
      this.m3 = this.target(w / 8, h / 4, gl.LINEAR, false); this.s3 = this.target(w / 8, h / 8, gl.LINEAR, false);
      this.targets = [this.tLight, this.tW, this.m1, this.s1, this.m2, this.s2, this.m3, this.s3];
    }
    this.view = [2 * scale / vw, -2 * scale / vh, 2 * left / vw - 1, 1 - 2 * top / vh];
    var across = scale * ART_W * cw / vw;                 // the envelope's width in device pixels
    this.useTexture(across);
    // (measured: this filter stays closer to an ideal resample than the plain one down to about 0.65 of the picture's size)
    this.cubic = this.sharp && across / this.texSize[0] > 0.8;
  };

  Renderer.prototype.common = function (pr) {
    var gl = this.gl, u = pr.u;
    gl.useProgram(pr.p);
    if (u.uView) gl.uniform4fv(u.uView, this.view);
    if (u.uEnv) gl.uniform4fv(u.uEnv, this.env);
    if (u.uSh) gl.uniform2f(u.uSh, SH[0], SH[1]);
    if (u.uL) gl.uniform3fv(u.uL, LIGHT);
    if (u.uClip) gl.uniform4f(u.uClip, ribX(-0.5), ribY(-0.5), ribX(ART_W + 0.5), ribY(ART_H + 0.5)); // the envelope's outline
    if (u.uRib) gl.uniform3f(u.uRib, KX, KY, RS);
    if (u.uNotch) gl.uniform1f(u.uNotch, NOTCH);
  };
  Renderer.prototype.arrays = function (n) {
    var gl = this.gl;
    for (var i = 0; i < 6; i++) { if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }
  };
  Renderer.prototype.drawRibbon = function (pr) {
    var gl = this.gl, F = 4, st = VSTRIDE * F;
    this.common(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bRibbon);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bRibbonI);
    this.arrays(6);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 3 * F);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, st, 6 * F);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, st, 9 * F);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, st, 11 * F);
    gl.vertexAttribPointer(5, 2, gl.FLOAT, false, st, 15 * F);
    gl.drawElements(gl.TRIANGLES, nInds, gl.UNSIGNED_SHORT, 0);
  };
  Renderer.prototype.drawPaper = function (pr, buffer, mode, count) {
    var gl = this.gl;
    this.common(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    this.arrays(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    gl.drawArrays(mode, 0, count);
  };
  Renderer.prototype.quad = function (pr, dst) {
    var gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : gl.drawingBufferWidth, dst ? dst.h : gl.drawingBufferHeight);
    if (dst) gl.clear(gl.COLOR_BUFFER_BIT);   // tells a phone's graphics chip it need not load what was there
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bQuad);
    this.arrays(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  Renderer.prototype.blur = function (src, mid, dst, spread) {
    var gl = this.gl, pr = this.pBlur;
    gl.useProgram(pr.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(pr.u.uTex, 0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform2f(pr.u.uDir, spread / src.w, 0);
    this.quad(pr, mid);
    gl.bindTexture(gl.TEXTURE_2D, mid.tex);
    gl.uniform2f(pr.u.uDir, 0, spread / src.h);
    this.quad(pr, dst);
  };

  /* ribbon: draw the ribbon mesh that was just built. flap: null while it lies flat, or [base, tip] angles;
     false when it has left the picture. env: [x, y, degrees] nudge of the whole envelope. */
  Renderer.prototype.draw = function (ribbon, flap, env, shade, pocketOff) {
    var gl = this.gl;
    var a = (env ? env[2] : 0) * Math.PI / 180;
    this.env = [Math.cos(a), Math.sin(a), env ? env[0] : 0, env ? env[1] : 0];
    var lifted = !!flap, casts = (ribbon && nInds > 0) || lifted;
    var nFlap = FLAP_R.length * 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bFlap);
    if (flap !== false) {
      buildFlap(flap ? flap[0] : 0, flap ? flap[1] : 0);
      gl.bufferData(gl.ARRAY_BUFFER, flapVerts, gl.DYNAMIC_DRAW);
    }
    if (ribbon && nInds > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bRibbon);
      gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, nVerts * VSTRIDE), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bRibbonI);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, inds.subarray(0, nInds), gl.DYNAMIC_DRAW);
    }

    gl.disable(gl.BLEND);
    if (casts) {
      // 1. heights of everything that casts a shadow, laid out where its shadow falls
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.tLight.fb);
      gl.viewport(0, 0, this.tLight.w, this.tLight.h);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (ribbon && nInds > 0) this.drawRibbon(this.pRibbonLight);
      if (lifted) this.drawPaper(this.pPaperLight, this.bFlap, gl.TRIANGLE_STRIP, nFlap);
      // 2. three blurred copies: tight, medium and wide shadows
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.pWeights.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tLight.tex);
      gl.uniform1i(this.pWeights.u.uTex, 0);
      this.quad(this.pWeights, this.tW);
      this.blur(this.tW, this.m1, this.s1, 1.0);
      this.blur(this.s1, this.m2, this.s2, 1.3);
      this.blur(this.s2, this.m3, this.s3, 1.8);
    }

    // 3. the picture itself
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.useProgram(this.pPaper.p);
    gl.uniform1i(this.pPaper.u.uTex, 0);
    gl.uniform2f(this.pPaper.u.uSize, this.texSize[0], this.texSize[1]);
    gl.uniform1f(this.pPaper.u.uCubic, this.cubic ? 1 : 0);
    // The closed flap's shadow on the pocket: all of it while the flap lies flat, none once it is up.
    var open = flap === false ? 1 : (flap ? sstep(0.03, 0.45, Math.max(flap[0], flap[1])) : 0);
    if (this.shadeTex) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, this.shadeTex);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(this.pPaper.u.uShade, 4);
    }
    gl.uniform1f(this.pPaper.u.uShadeOn, this.shadeTex ? 1 : 0);
    gl.uniform1f(this.pPaper.u.uOpen, open);
    if (!this.bare) {   // (bare: the ribbon and its shadow alone, to make the picture for browsers without WebGL)
      gl.uniform1f(this.pPaper.u.uPocket, 1);
      this.drawPaper(this.pPaper, this.bPocket, gl.TRIANGLES, 9);
      gl.uniform1f(this.pPaper.u.uPocket, 0);
      if (flap === null) this.drawPaper(this.pPaper, this.bFlap, gl.TRIANGLE_STRIP, nFlap);
    }

    gl.enable(gl.BLEND);
    if (casts) {
      gl.disable(gl.DEPTH_TEST);
      var ps = this.pShadow;
      gl.useProgram(ps.p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.s1.tex);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.s2.tex);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.s3.tex);
      gl.uniform1i(ps.u.uS1, 1); gl.uniform1i(ps.u.uS2, 2); gl.uniform1i(ps.u.uS3, 3);
      var k = shade == null ? 1 : shade;
      gl.uniform3f(ps.u.uK, 0.52 * k, 0.34 * k, 0.26 * k);
      gl.uniform4fv(ps.u.uView, this.view);
      gl.uniform4fv(ps.u.uEnv, this.env);
      gl.uniform1f(ps.u.uPocketOff, pocketOff || 0);
      this.quad(ps, null);
      gl.enable(gl.DEPTH_TEST);
    }
    if (lifted) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      this.drawPaper(this.pPaper, this.bFlap, gl.TRIANGLE_STRIP, nFlap);
    }
    if (ribbon && nInds > 0) {
      var pr = this.pRibbon;
      gl.useProgram(pr.p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.tLight.tex);
      gl.uniform1i(pr.u.uLight, 1);
      gl.uniform2f(pr.u.uPx, this.view[0] * 0.5 * RS, this.view[1] * 0.5 * RS);
      gl.uniform1f(pr.u.uHk, 1 / (32 * RS));
      this.drawRibbon(pr);
    }
    gl.activeTexture(gl.TEXTURE0);
  };

  Renderer.prototype.dispose = function () {
    var gl = this.gl;
    this.freeTargets();
    var ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  };

  /* ------------------------------------------------------------------ */
  /* Public: one object that draws the envelope at a given moment        */
  /* ------------------------------------------------------------------ */
  var FLAP_FOR = 1.05;   // seconds the flap takes to swing out of the picture
  function flapEase(x) { x = Math.pow(clamp(x, 0, 1), 0.8); return x * x * (3 - 2 * x); }

  function create(options) {
    var renderer = new Renderer(options.canvas, options.envelope, options.shade || null);
    renderer.bare = !!options.bare;
    var motion = new Motion();
    var times = { ribbonEnd: 0, flapStart: 0, flapEnd: 0 };
    function retime() {
      times.ribbonEnd = motion.tEnd;
      times.flapStart = motion.tEnd - 0.06;
      times.flapEnd = times.flapStart + FLAP_FOR;
    }
    retime();
    var quality = -1, lastSize = '', gone = false, hasStill = false, stillCubic = false, tested = [];
    var sharpness = [3, 2, 1.5, 1.25];       // device pixels per CSS pixel while the opening plays, by quality level
    var stillSharpness = [3, 3, 2.5, 2];     // and for the still picture before the tap
    function drawRest() { buildRibbon(motion.at(0), motion.perA0); renderer.draw(true, null, null); }
    /* Draws the envelope t seconds after the tap. Returns the nudge of the envelope: [x, y, degrees]. */
    function drawAt(t) {
      var showRibbon = t < times.ribbonEnd;
      var st = motion.at(Math.min(Math.max(t, 0), times.ribbonEnd));
      if (showRibbon) buildRibbon(st, motion.perA0); else resetMesh();
      var flap = null, tf = t - times.flapStart;
      if (tf > 0) flap = tf >= FLAP_FOR ? false : [2.06 * flapEase((tf - 0.11) / 0.92), 2.06 * flapEase(tf / 0.92)];
      var settle = 1 - sstep(times.ribbonEnd - 0.15, times.flapStart + 0.35, t);
      var env = [st.env[0] * settle, st.env[1] * settle, st.env[2] * settle];
      renderer.draw(showRibbon, flap, env, 1 - sstep(0.62, 0.96, tf / FLAP_FOR), sstep(times.flapStart - 0.05, times.flapStart + 0.2, t));
      return env;
    }
    // The browser may take the graphics context away (memory pressure, a backgrounded tab): tell the page.
    options.canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      if (!gone && options.onLost) { gone = true; options.onLost(); }
    });
    function apply(vw, vh, left, top, scale, ratio, q, sharp, softRatio) {
      renderer.setQuality(q);
      renderer.sharp = sharp;
      renderer.layout(Math.round(vw * ratio), Math.round(vh * ratio), vw, vh, left, top, scale,
        softRatio ? [Math.round(vw * softRatio), Math.round(vh * softRatio)] : null);
    }
    function moving(vw, vh, left, top, scale, dpr) {
      // (the plain picture filter: the opening and the speed test must not pay for the finer one)
      apply(vw, vh, left, top, scale, Math.max(1, Math.min(dpr, sharpness[quality])), quality, false);
    }
    /* Before the tap the envelope is one still picture, not a film, so it can be finer than the moving one:
       drawn once with the finer picture filter and, where the opening is drawn coarser to stay smooth, at the
       screen's own sharpness and with the better shadows. It goes into options.still, a 2D canvas the page
       keeps over this one until the opening starts. */
    function still(vw, vh, left, top, scale, dpr) {
      var cv = options.still;
      var fine = Math.max(1, Math.min(dpr, stillSharpness[quality])), coarse = Math.max(1, Math.min(dpr, sharpness[quality]));
      hasStill = false;
      stillCubic = false;
      if (!cv) return;
      try {
        // (its soft shadows as wide as in the moving picture, so that only the sharpness changes at the tap)
        apply(vw, vh, left, top, scale, fine, Math.max(0, quality - 2), true, coarse);
        // Worth making only if it differs from the moving picture: more pixels, better shadows, or the finer filter.
        if (fine > coarse * 1.02 || quality > 0 || renderer.cubic) {
          drawRest();
          cv.width = options.canvas.width; cv.height = options.canvas.height;
          cv.getContext('2d').drawImage(options.canvas, 0, 0);
          hasStill = true;
          stillCubic = renderer.cubic;
        }
      } catch (e) { hasStill = false; }
      moving(vw, vh, left, top, scale, dpr);
    }
    return {
      times: times,
      /* vw, vh: size of the screen in CSS pixels. left, top, scale: where the artwork sits.
         dpr: the most device pixels per CSS pixel worth drawing. */
      layout: function (vw, vh, left, top, scale, dpr) {
        if (quality < 0) {
          if (options.quality != null) {          // set by hand (the development lab does this)
            quality = options.quality;
            moving(vw, vh, left, top, scale, dpr);
          } else {
            // First time: measure the phone. A frame of the tied bow has to take well under the 16.7 ms a
            // screen allows at 60 a second. Start in the middle: only a phone that proves fast is asked for the
            // costliest level, and only a slow one has to try the lighter ones.
            var time = function (q) {
              quality = q;
              moving(vw, vh, left, top, scale, dpr);
              var ms = renderer.measure(drawRest);
              tested.push('q' + q + ':' + Math.round(ms * 10) / 10);
              return ms;
            };
            var ms = time(1);
            if (ms < 7.5) {
              if (time(0) >= 9) quality = 1;
            } else if (ms >= 9 && time(2) >= 9 && time(3) > 30) {
              // Even the lightest drawing is far too slow here: better the plain envelope than a slide show.
              throw new Error('too slow');
            }
            moving(vw, vh, left, top, scale, dpr);   // (the level kept may not be the last one tried)
          }
          still(vw, vh, left, top, scale, dpr);
          drawRest();
          if (renderer.centreAlpha() < 128) throw new Error('nothing was drawn');
        } else if (lastSize !== vw + 'x' + vh + 'x' + dpr) {
          moving(vw, vh, left, top, scale, dpr);
          still(vw, vh, left, top, scale, dpr);
        } else {
          renderer.view = [2 * scale / vw, -2 * scale / vh, 2 * left / vw - 1, 1 - 2 * top / vh];
        }
        var first = lastSize === '';
        lastSize = vw + 'x' + vh + 'x' + dpr;
        motion.bounds = [ribX(-left / scale), ribY(-top / scale), ribX((vw - left) / scale), ribY((vh - top) / scale)];
        motion.tEnd = motion.findEnd();
        retime();
        if (first) {
          // Draw the busiest moments once now, unseen, so nothing has to be set up in the middle of the opening.
          drawAt(1.3); drawAt(times.ribbonEnd - 0.1); drawAt(times.flapStart + 0.35); drawAt(0);
        }
      },
      quality: function () { return quality; },
      /* Does options.still hold a finer picture of the closed envelope (to be shown until the opening starts)? */
      hasStill: function () { return hasStill; },
      /* For testing on a phone: the level chosen, the milliseconds a frame took at each level tried, the sizes. */
      info: function () {
        var cv = options.canvas, st = options.still;
        return 'q' + quality + ' ' + cv.width + 'x' + cv.height + ' ms ' + tested.join('/') + (hasStill && st ? ' still ' + st.width + 'x' + st.height : '') +
          ' tex ' + renderer.texSize.join('x') + (stillCubic ? ' (still: cubic)' : '');
      },
      frame: drawAt,
      state: function (t) { return motion.at(t); },
      dispose: function () { gone = true; renderer.dispose(); }
    };
  }

  window.Envelope3D = { create: create };
})();
