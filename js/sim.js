/* ひっぱりキュッポ：物理（上から見た へや・はね返り・しかけ）とルール・へやの描画。DOM にはさわらない
   自前の決まった物理（1/240秒きざみ・同じたね＋同じ操作なら同じ結果）。よわい ブレーキで 長く すべり（一筆書き）、おそくなったら すっと止まる。 */
(function () {
  'use strict';
  var A = window.HippariArt;
  var W = 360, H = 560, M = 12;                 // へや：内がわは x 12〜348・y 12〜548
  var R = 14;                                   // キュッポの半径
  var PULL_MIN = 16, PULL_MAX = 120;            // ひっぱる長さ（ゲームの長さ）
  var VMIN = 170, VMAX = 1200, VCAP = 1300;     // 速さ【仮決め】（VCAP：かぜ などで これより速くならない）
  var DAMP_K = 0.1, DAMP_F = 50;                // よわい ブレーキ（速さ比例＋いつも）＝長く すべる【仮決め】
  var SLOW_V = 200, SLOW_F = 600, STOP_V = 10;  // 速さ 200 を下まわったら 強い ブレーキで すっと止まる
  var LATE_T = 7, LATE_K = 3, HARD_T = 9;       // 7秒すぎたら もっと強いブレーキ（ぽよん台も 弱まる）
  var E_WALL = 0.9, KEEP = 0.97, E_TARGET = 0.9;
  var PAD_V = 560, BREAK_V = 240, BREAK_KEEP = 0.7, WIND_A = 650;
  var STAR_R = 11, TARGET_R = 13, SWITCH_R = 12, FLAG_R = 14, HOLE_IN = 5;
  var STAR_PTS = 100, TARGET_PTS = 150, BREAK_PTS = 30, FLAG_PTS = 300, LEFT_PTS = 200;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function speedOf(pow) { return VMIN + (VMAX - VMIN) * clamp(pow, 0, 1); }
  /* ひっぱり（指をずらした長さ・向き）→ 飛ぶ向きと強さ。短すぎたら null（取り消し） */
  function fromPull(px, py) {
    var d = Math.hypot(px, py);
    if (d < PULL_MIN) return null;
    return { ang: Math.atan2(-py, -px), pow: clamp((d - PULL_MIN) / (PULL_MAX - PULL_MIN), 0, 1), max: d >= PULL_MAX };
  }

  /* ---------- エンドレスの へや（たねから作る）【仮決め】 ---------- */
  function roomShots(k, nStars) { return Math.max(nStars - 1, nStars + 2 - Math.floor((k - 1) / 4)); }
  function roomHoles(k) { return k >= 15 ? 4 : k >= 11 ? 3 : k >= 7 ? 2 : k >= 3 ? 1 : 0; }
  function genRoom(k, rand) {
    var nS = 3 + (k >= 4 ? 1 : 0) + (k >= 9 ? 1 : 0);
    for (var tries = 0; tries < 60; tries++) {
      var d = { goal: { stars: 1 }, limit: roomShots(k, nS), stars: [], blocks: [], holes: [], pads: [], breaks: [], fans: [], movers: [] };
      var pts = [];   // [x,y,半径] 置いた物
      var free = function (x, y, r) { for (var i = 0; i < pts.length; i++) if (Math.hypot(x - pts[i][0], y - pts[i][1]) < r + pts[i][2]) return false; return true; };
      var rectFree = function (x, y, w, h, gap) { for (var i = 0; i < pts.length; i++) { var p = pts[i], cx = clamp(p[0], x, x + w), cy = clamp(p[1], y, y + h); if (Math.hypot(p[0] - cx, p[1] - cy) < p[2] + gap) return false; } return true; };
      var px = 70 + rand() * 220; d.pad = [Math.round(px), 500]; pts.push([px, 500, 40]);
      var ok = true, i, x, y, n;
      for (i = 0; i < nS && ok; i++) {
        for (n = 0; n < 80; n++) { x = 40 + rand() * 280; y = 46 + rand() * 380; if (free(x, y, 34)) break; }
        if (n >= 80) { ok = false; break; }
        d.stars.push([Math.round(x), Math.round(y)]); pts.push([x, y, 16]);
      }
      if (!ok) continue;
      var nb = 1 + Math.floor(rand() * 3);
      for (i = 0; i < nb; i++) {
        for (n = 0; n < 60; n++) {
          var hor = rand() < 0.6, w = hor ? 50 + rand() * 70 : 18, h = hor ? 18 : 50 + rand() * 60;
          x = 30 + rand() * (300 - w); y = 60 + rand() * (380 - h);
          if (rectFree(x, y, w, h, 18)) { d.blocks.push([Math.round(x), Math.round(y), Math.round(w), Math.round(h)]); pts.push([x + w / 2, y + h / 2, Math.max(w, h) / 2]); break; }
        }
      }
      var gims = [];
      if (k >= 2) gims.push('pad'); if (k >= 5) gims.push('break'); if (k >= 6) gims.push('fan'); if (k >= 8) gims.push('mover');
      var ng = gims.length ? Math.floor(rand() * 3) : 0;
      for (i = 0; i < ng; i++) {
        var gk = gims[Math.floor(rand() * gims.length)];
        for (n = 0; n < 40; n++) {
          if (gk === 'pad') { x = 50 + rand() * 260; y = 70 + rand() * 360; if (free(x, y, 40)) { d.pads.push([Math.round(x), Math.round(y), 16]); pts.push([x, y, 18]); break; } }
          else if (gk === 'break') { x = 40 + rand() * 230; y = 70 + rand() * 340; if (rectFree(x, y, 60, 22, 16)) { d.breaks.push([Math.round(x), Math.round(y), 60, 22]); pts.push([x + 30, y + 11, 30]); break; } }
          else if (gk === 'fan') { if (d.fans.length) break; y = 120 + rand() * 260; d.fans.push([M, Math.round(y), W - 2 * M, 54, rand() < 0.5 ? 0 : 2]); break; }
          else { x = 60 + rand() * 170; y = 100 + rand() * 300; if (rectFree(x - 50, y - 6, 170, 30, 16)) { d.movers.push([Math.round(x), Math.round(y), 70, 18, 50, 0, 2.4]); pts.push([x + 35, y + 9, 60]); break; } }
        }
      }
      var nh = roomHoles(k);
      for (i = 0; i < nh; i++) {
        for (n = 0; n < 80; n++) { x = 44 + rand() * 272; y = 50 + rand() * 420; var hr = 19 + Math.round(rand() * 5); if (free(x, y, hr + 22) && Math.hypot(x - px, y - 500) > 90) { d.holes.push([Math.round(x), Math.round(y), hr]); pts.push([x, y, hr]); break; } }
      }
      return d;
    }
    return { goal: { stars: 1 }, limit: 4, pad: [180, 500], stars: [[100, 200], [260, 200], [180, 100]] };
  }

  /* ---------- Sim ---------- */
  function Sim(opts) {
    opts = opts || {};
    this.seed = (opts.seed >>> 0) || 1;
    this.rand = rng(this.seed);
    this.ev = opts.events || {};
    this.endless = !opts.stage;
    this.demo = !!opts.demo;
    this.t = 0; this.over = null; this.overT = 0;
    this.score = 0; this.totalShots = 0; this.room = 0; this.rooms = 0;
    this.starsGot = 0; this.targetsHit = 0; this.maxCombo = 0; this.falls = 0; this.breaksN = 0;
    this.fx = []; this.popups = [];
    this.load(opts.stage || genRoom(1, this.rand));
    this.room = 1;
  }
  Sim.prototype.load = function (d) {
    this.def = d;
    this.goal = d.goal || { stars: 1 };
    this.limit = d.limit || 0;
    this.shots = 0;
    this.pad = { x: d.pad ? d.pad[0] : 180, y: d.pad ? d.pad[1] : 500 };
    this.k = { x: this.pad.x, y: this.pad.y, vx: 0, vy: 0, moving: false, ft: 0, fall: 0, spin: 0, squash: 0, sqa: 0 };
    this.stars = (d.stars || []).map(function (p) { return { x: p[0], y: p[1], got: false, shot: false }; });
    this.targets = (d.targets || []).map(function (p) { return { x: p[0], y: p[1], r: TARGET_R, hit: false, fl: 0 }; });
    this.flag = d.flag ? { x: d.flag[0], y: d.flag[1], done: false } : null;
    this.pads = (d.pads || []).map(function (p) { return { x: p[0], y: p[1], r: p[2] || 16, fl: 0 }; });
    this.holes = (d.holes || []).map(function (p) { return { x: p[0], y: p[1], r: p[2] || 20 }; });
    this.fans = (d.fans || []).map(function (p) { return { x: p[0], y: p[1], w: p[2], h: p[3], dir: p[4] }; });
    this.switches = (d.sw || []).map(function (p) { return { x: p[0], y: p[1], id: p[2] || 0, on: false }; });
    var rects = [
      { x: -40, y: -40, w: 40 + M, h: H + 80, kind: 'wall', alive: true }, { x: W - M, y: -40, w: 40 + M, h: H + 80, kind: 'wall', alive: true },
      { x: -40, y: -40, w: W + 80, h: 40 + M, kind: 'wall', alive: true }, { x: -40, y: H - M, w: W + 80, h: 40 + M, kind: 'wall', alive: true }
    ];
    (d.blocks || []).forEach(function (p) { rects.push({ x: p[0], y: p[1], w: p[2], h: p[3], kind: 'block', alive: true }); });
    (d.breaks || []).forEach(function (p) { rects.push({ x: p[0], y: p[1], w: p[2], h: p[3], kind: 'break', alive: true }); });
    (d.gates || []).forEach(function (p) { rects.push({ x: p[0], y: p[1], w: p[2], h: p[3], kind: 'gate', id: p[4] || 0, alive: true }); });
    (d.movers || []).forEach(function (p) { rects.push({ x: p[0], y: p[1], w: p[2], h: p[3], kind: 'move', bx: p[0], by: p[1], dx: p[4], dy: p[5], per: p[6] || 2.4, vx: 0, vy: 0, alive: true }); });
    this.rects = rects;
    this.mt = 0;                  // うごく箱の時計（飛んでいる間だけ進む）
    this.shotStars = 0; this.shotPts = 0;
    this.roomT = 0;
  };
  Sim.prototype.left = function () { return Math.max(0, this.limit - this.shots); };
  Sim.prototype.canShoot = function () { return !this.over && !this.k.moving && !this.k.fall && !this.roomT && this.shots < this.limit; };
  Sim.prototype.shoot = function (ang, pow) {
    if (!this.canShoot()) return false;
    var v = speedOf(pow), k = this.k;
    k.vx = Math.cos(ang) * v; k.vy = Math.sin(ang) * v; k.moving = true; k.ft = 0;
    this.shots++; this.totalShots++; this.lastPow = pow;
    this.shotStars = 0; this.shotPts = 0; this.firstHit = null;
    if (this.ev.shoot) this.ev.shoot(pow);
    return true;
  };
  Sim.prototype.moversAt = function () {
    var mt = this.mt;
    for (var i = 0; i < this.rects.length; i++) {
      var r = this.rects[i]; if (r.kind !== 'move') continue;
      var w = 2 * Math.PI / r.per, s = Math.sin(mt * w), c = Math.cos(mt * w);
      r.x = r.bx + r.dx * s; r.y = r.by + r.dy * s; r.vx = r.dx * w * c; r.vy = r.dy * w * c;
    }
  };
  Sim.prototype.addScore = function (p, x, y, label) {
    this.score += p;
    if (!this.ghost) this.popups.push({ x: x, y: y, t: 0, text: label || ('+' + p) });
  };
  Sim.prototype.burst = function (x, y, col, n) {
    if (this.ghost) return;
    for (var i = 0; i < (n || 8); i++) { var a = i / (n || 8) * Math.PI * 2 + this.t; this.fx.push({ x: x, y: y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, t: 0, c: col }); }
  };
  function hitRect(px, py, r, q) {
    var cx = clamp(px, q.x, q.x + q.w), cy = clamp(py, q.y, q.y + q.h), dx = px - cx, dy = py - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 > 1e-9) { var d = Math.sqrt(d2); return { nx: dx / d, ny: dy / d, pen: r - d }; }
    var l = px - q.x, rr = q.x + q.w - px, t = py - q.y, b = q.y + q.h - py, m = Math.min(l, rr, t, b);
    if (m === l) return { nx: -1, ny: 0, pen: l + r }; if (m === rr) return { nx: 1, ny: 0, pen: rr + r };
    if (m === t) return { nx: 0, ny: -1, pen: t + r }; return { nx: 0, ny: 1, pen: b + r };
  }
  /* はね返り。戻り値 ぶつかった速さ（法線方向） */
  Sim.prototype.bounce = function (h, e, vbx, vby) {
    var k = this.k; vbx = vbx || 0; vby = vby || 0;
    k.x += h.nx * h.pen; k.y += h.ny * h.pen;
    var rx = k.vx - vbx, ry = k.vy - vby, vn = rx * h.nx + ry * h.ny;
    if (vn >= 0) return 0;
    var tx = rx - vn * h.nx, ty = ry - vn * h.ny;
    rx = -vn * e * h.nx + tx * KEEP; ry = -vn * e * h.ny + ty * KEEP;
    k.vx = rx + vbx; k.vy = ry + vby;
    this.contact = true;
    if (!this.firstHit) this.firstHit = { x: k.x, y: k.y, vx: k.vx, vy: k.vy };
    if (-vn > 60) { k.squash = Math.min(1, -vn / 700); k.sqa = Math.atan2(h.ny, h.nx); }
    return -vn;
  };
  Sim.prototype.collide = function () {
    var k = this.k, i, h, q;
    for (var it = 0; it < 2; it++) {
      for (i = 0; i < this.rects.length; i++) {
        q = this.rects[i]; if (!q.alive) continue;
        h = hitRect(k.x, k.y, R, q); if (!h) continue;
        if (q.kind === 'break') {
          var vn = -(k.vx * h.nx + k.vy * h.ny);
          if (vn >= BREAK_V) {
            if (!this.firstHit) this.firstHit = { x: k.x, y: k.y, vx: k.vx, vy: k.vy, brk: true };
            if (this.ghost) { this.firstHit.brk = true; continue; }
            q.alive = false; k.vx *= BREAK_KEEP; k.vy *= BREAK_KEEP; this.breaksN++;
            this.addScore(BREAK_PTS, q.x + q.w / 2, q.y + q.h / 2); this.burst(q.x + q.w / 2, q.y + q.h / 2, '#C98A4B', 10);
            if (this.ev.brk) this.ev.brk();
            continue;
          }
        }
        var imp = q.kind === 'move' ? this.bounce(h, E_WALL, q.vx, q.vy) : this.bounce(h, E_WALL);
        if (imp > 80 && this.ev.wall && !this.ghost) this.ev.wall(imp);
      }
      for (i = 0; i < this.targets.length; i++) {
        q = this.targets[i];
        var dx = k.x - q.x, dy = k.y - q.y, d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        this.bounce({ nx: dx / d, ny: dy / d, pen: R + q.r - d }, E_TARGET);
        if (!q.hit && !this.ghost) {
          q.hit = true; q.fl = 1; this.targetsHit++;
          this.addScore(TARGET_PTS, q.x, q.y - 18); this.burst(q.x, q.y, '#F0604F', 10);
          if (this.ev.target) this.ev.target();
        }
      }
      for (i = 0; i < this.pads.length; i++) {
        q = this.pads[i];
        dx = k.x - q.x; dy = k.y - q.y; d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        var nx = dx / d, ny = dy / d;
        k.x += nx * (R + q.r - d); k.y += ny * (R + q.r - d);
        var vn2 = k.vx * nx + k.vy * ny;
        if (vn2 < 0) {
          if (!this.firstHit) this.firstHit = { x: k.x, y: k.y };
          var out = this.k.ft > LATE_T ? -vn2 * E_WALL : Math.max(-vn2, PAD_V);
          k.vx = k.vx - vn2 * nx + out * nx; k.vy = k.vy - vn2 * ny + out * ny;
          if (this.firstHit && this.firstHit.vx == null) { this.firstHit.vx = k.vx; this.firstHit.vy = k.vy; }
          this.contact = true; q.fl = 1; k.squash = 0.8; k.sqa = Math.atan2(ny, nx);
          if (this.ev.pad && !this.ghost) this.ev.pad();
        }
      }
    }
  };
  Sim.prototype.goalDone = function () {
    var g = this.goal;
    if ((g.stars || g.combo) && this.stars.some(function (s) { return !s.got; })) return false;
    if (g.targets && this.targets.some(function (s) { return !s.hit; })) return false;
    if (g.flag && !(this.flag && this.flag.done)) return false;
    return true;
  };
  Sim.prototype.flagReady = function () {
    var g = this.goal;
    if ((g.stars || g.combo) && this.stars.some(function (s) { return !s.got; })) return false;
    if (g.targets && this.targets.some(function (s) { return !s.hit; })) return false;
    return true;
  };
  Sim.prototype.triggers = function () {
    var k = this.k, i, q;
    for (i = 0; i < this.holes.length; i++) {
      q = this.holes[i];
      if (Math.hypot(k.x - q.x, k.y - q.y) < q.r - HOLE_IN) {
        if (this.ghost) { this.fell = true; k.moving = false; return; }
        k.fall = 0.0001; k.fx = q.x; k.fy = q.y; k.vx = k.vy = 0; this.falls++;
        if (this.ev.fall) this.ev.fall();
        return;
      }
    }
    if (this.ghost) return;
    for (i = 0; i < this.stars.length; i++) {
      q = this.stars[i]; if (q.got) continue;
      if (Math.hypot(k.x - q.x, k.y - q.y) < R + STAR_R) {
        q.got = true; q.shot = true; this.shotStars++; this.starsGot++;
        var p = STAR_PTS * this.shotStars; this.shotPts += p;
        this.maxCombo = Math.max(this.maxCombo, this.shotStars);
        this.addScore(p, q.x, q.y - 16, this.shotStars >= 2 ? this.shotStars + 'コンボ +' + p : '+' + p);
        this.burst(q.x, q.y, '#FFD43B', 8);
        if (this.ev.star) this.ev.star(this.shotStars);
      }
    }
    for (i = 0; i < this.switches.length; i++) {
      q = this.switches[i]; if (q.on) continue;
      if (Math.hypot(k.x - q.x, k.y - q.y) < R + SWITCH_R - 4) {
        q.on = true;
        var id = q.id, self = this;
        this.rects.forEach(function (r) { if (r.kind === 'gate' && r.id === id && r.alive) { r.alive = false; self.burst(r.x + r.w / 2, r.y + r.h / 2, '#3E8EDE', 8); } });
        if (this.ev.sw) this.ev.sw();
      }
    }
    if (this.flag && !this.flag.done && this.goal.flag && this.flagReady() && Math.hypot(k.x - this.flag.x, k.y - (this.flag.y - 10)) < R + FLAG_R) {
      this.flag.done = true; this.addScore(FLAG_PTS, this.flag.x, this.flag.y - 44); this.burst(this.flag.x, this.flag.y - 20, '#2FB36B', 12);
      if (this.ev.flag) this.ev.flag();
    }
    this.checkClear();
  };
  Sim.prototype.checkClear = function () {
    if (this.over || this.roomT || this.ghost || this.demo || this.probe) return;
    if (!this.goalDone()) return;
    if (this.endless) {
      this.rooms++; this.score = this.rooms; this.roomT = 1.0;
      if (this.ev.room) this.ev.room(this.rooms);
    } else {
      var lb = this.left() * LEFT_PTS;
      if (lb) this.addScore(lb, this.k.x, this.k.y - 30, 'のこり +' + lb);
      this.end('clear');
    }
  };
  function inFan(f, x, y) { return x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h; }
  Sim.prototype.endShot = function () {
    var k = this.k;
    k.moving = false; k.vx = k.vy = 0;
    if (this.ghost) return;
    if (this.goal.combo && this.shotStars > 0 && this.shotStars < this.goal.combo && !this.goalDone()) {
      var self = this, back = 0;
      this.stars.forEach(function (s) { if (s.shot) { s.got = false; back++; self.burst(s.x, s.y, '#FFD43B', 6); } });
      this.starsGot -= back; this.score -= this.shotPts;
      this.popups.push({ x: k.x, y: k.y - 26, t: 0, text: '★が もどった' });
      if (this.ev.undo) this.ev.undo();
    }
    this.stars.forEach(function (s) { s.shot = false; });
    this.shotStars = 0; this.shotPts = 0;
    if (this.ev.stop) this.ev.stop();
    if (!this.over && !this.roomT && !this.demo && this.shots >= this.limit && !this.goalDone()) this.end('shots');
  };
  Sim.prototype.end = function (why) { if (this.over) return; this.over = why; this.overT = 0; if (this.ev.over) this.ev.over(why); };
  Sim.prototype.step = function (dt) {
    this.t += dt;
    if (this.over) this.overT += dt;
    var k = this.k, i;
    if (!this.ghost) {
      for (i = this.fx.length - 1; i >= 0; i--) { var f = this.fx[i]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; if (f.t > 0.5) this.fx.splice(i, 1); }
      for (i = this.popups.length - 1; i >= 0; i--) { this.popups[i].t += dt; if (this.popups[i].t > 1.1) this.popups.splice(i, 1); }
      this.targets.forEach(function (q) { q.fl = Math.max(0, q.fl - dt * 3); });
      this.pads.forEach(function (q) { q.fl = Math.max(0, q.fl - dt * 4); });
      k.squash = Math.max(0, k.squash - dt * 6);
    }
    if (this.roomT) {
      this.roomT -= dt;
      if (this.roomT <= 0) { this.roomT = 0; this.room++; this.load(genRoom(this.room, this.rand)); if (this.ev.newRoom) this.ev.newRoom(this.room); }
      else if (k.moving) { var s0 = Math.exp(-8 * dt); k.vx *= s0; k.vy *= s0; k.x += k.vx * dt; k.y += k.vy * dt; this.collide(); }
      return;
    }
    if (k.fall) {
      k.fall += dt; k.x += (k.fx - k.x) * Math.min(1, dt * 12); k.y += (k.fy - k.y) * Math.min(1, dt * 12);
      if (k.fall > 0.5) { k.fall = 0; k.x = this.pad.x; k.y = this.pad.y; this.endShot(); }
      return;
    }
    if (!k.moving) return;
    k.ft += dt; this.mt += dt;
    this.moversAt();
    var wind = false;
    for (i = 0; i < this.fans.length; i++) {
      var fn = this.fans[i];
      if (inFan(fn, k.x, k.y)) { wind = true; var a = WIND_A * dt; if (fn.dir === 0) k.vx += a; else if (fn.dir === 1) k.vy += a; else if (fn.dir === 2) k.vx -= a; else k.vy -= a; }
    }
    var sp = Math.hypot(k.vx, k.vy);
    if (sp > 0) {
      var dec = (DAMP_K * sp + (sp < SLOW_V ? SLOW_F : DAMP_F)) * dt + (k.ft > LATE_T ? LATE_K * sp * dt : 0);
      if (sp - dec > VCAP) dec = sp - VCAP;
      var ns = Math.max(0, sp - dec), sc = ns / sp; k.vx *= sc; k.vy *= sc; sp = ns;
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    k.spin += sp * dt * 0.03 * (k.vx >= 0 ? 1 : -1);
    this.contact = false;
    this.collide();
    this.triggers();
    if (k.fall || !k.moving) return;
    sp = Math.hypot(k.vx, k.vy);
    if ((sp < STOP_V && k.ft > 0.08 && (!wind || this.contact)) || k.ft > HARD_T) this.endShot();
  };
  /* ガイド：最初に ぶつかる所まで＋はね返る向き */
  Sim.prototype.clone = function () {
    var c = Object.create(Object.getPrototypeOf(this));   // ダンジョンの DSim も そのまま
    for (var key in this) if (Object.prototype.hasOwnProperty.call(this, key)) c[key] = this[key];
    c.k = Object.assign({}, this.k);
    c.rects = this.rects.map(function (r) { return Object.assign({}, r); });
    c.stars = this.stars.map(function (r) { return Object.assign({}, r); });
    c.targets = this.targets.map(function (r) { return Object.assign({}, r); });
    c.switches = this.switches.map(function (r) { return Object.assign({}, r); });
    c.pads = this.pads.map(function (r) { return Object.assign({}, r); });
    c.flag = this.flag ? Object.assign({}, this.flag) : null;
    c.goal = Object.assign({}, this.goal);
    c.fx = []; c.popups = []; c.ev = {}; c.rand = rng(99);
    return c;
  };
  Sim.prototype.predict = function (ang, pow) {
    var c = this.clone(); c.ghost = true; c.firstHit = null; c.shots = 0; c.limit = 1; c.over = null; c.roomT = 0;
    c.shoot(ang, pow);
    var pts = [c.k.x, c.k.y], n = 0;
    while (c.k.moving && !c.firstHit && n < 240 * 3) {
      c.step(1 / 240); n++;
      if (n % 6 === 0) pts.push(c.k.x, c.k.y);
    }
    var fh = c.firstHit;
    if (fh) pts.push(fh.x, fh.y); else pts.push(c.k.x, c.k.y);
    return { pts: pts, hit: fh ? { x: fh.x, y: fh.y, ang: fh.vx != null ? Math.atan2(fh.vy, fh.vx) : null, brk: !!fh.brk } : null, fell: !!c.fell };
  };
  Sim.prototype.progress = function () {
    var g = this.goal, o = [];
    var sg = this.stars.filter(function (s) { return s.got; }).length;
    if (g.stars || g.combo) o.push({ k: 'star', v: sg, n: this.stars.length });
    if (g.targets) o.push({ k: 'target', v: this.targets.filter(function (s) { return s.hit; }).length, n: this.targets.length });
    if (g.flag) o.push({ k: 'flag', v: this.flag && this.flag.done ? 1 : 0, n: 1 });
    return o;
  };

  /* ---------- 描画 ---------- */
  var INK = A.INK, WOOD = '#C98A4B', WOOD_D = '#8E5A2B';
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  Sim.prototype.render = function (g, o) {
    o = o || {};
    var t = this.t, k = this.k, i, KR = this.kr || R;   // KR：ダンジョンの「まるまる」で 大きく なる（ステージは R のまま）
    // ゆか
    if (o.floor) o.floor(g);   // ダンジョン：石だたみ
    else {
      g.fillStyle = '#FFF8E6'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(201,138,75,.13)';
      for (var yy = M + 20; yy < H; yy += 40) for (var xx = M + 20 + ((yy / 40) % 2 ? 20 : 0); xx < W; xx += 40) { g.beginPath(); g.arc(xx, yy, 2.2, 0, 7); g.fill(); }
    }
    // かぜ
    this.fans.forEach(function (f) {
      g.fillStyle = 'rgba(110,200,230,.16)'; g.fillRect(f.x, f.y, f.w, f.h);
      g.strokeStyle = 'rgba(60,150,200,.5)'; g.lineWidth = 2; g.lineCap = 'round';
      var hor = f.dir === 0 || f.dir === 2, sgn = f.dir === 0 || f.dir === 1 ? 1 : -1, L = hor ? f.w : f.h;
      for (var j = 0; j < 7; j++) {
        var p = ((t * 0.9 + j / 7) % 1) * L, q = (j * 37 % 100) / 100 * (hor ? f.h - 10 : f.w - 10) + 5;
        var a0 = sgn > 0 ? p : L - p;
        g.beginPath();
        if (hor) { g.moveTo(f.x + a0, f.y + q); g.lineTo(f.x + a0 + 16 * sgn, f.y + q); } else { g.moveTo(f.x + q, f.y + a0); g.lineTo(f.x + q, f.y + a0 + 16 * sgn); }
        g.stroke();
      }
      // せんぷうき（はしっこ）
      var fx = f.dir === 0 ? f.x + 10 : f.dir === 2 ? f.x + f.w - 10 : f.x + f.w / 2, fy = f.dir === 1 ? f.y + 10 : f.dir === 3 ? f.y + f.h - 10 : f.y + f.h / 2;
      g.save(); g.translate(fx, fy); g.rotate(t * 8 * sgn);
      g.fillStyle = '#6EC8E6'; g.strokeStyle = INK; g.lineWidth = 1.5;
      for (var b = 0; b < 3; b++) { g.rotate(Math.PI * 2 / 3); g.beginPath(); g.ellipse(0, -6, 3.5, 7, 0, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 2.5, 0, 7); g.fill();
      g.restore();
    });
    // あな
    this.holes.forEach(function (q) {
      var gr = g.createRadialGradient(q.x, q.y, 2, q.x, q.y, q.r);
      gr.addColorStop(0, '#0d0a10'); gr.addColorStop(0.75, '#2A2230'); gr.addColorStop(1, '#5A4A3A');
      g.fillStyle = gr; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.fill();
      g.strokeStyle = '#8E5A2B'; g.lineWidth = 2; g.stroke();
    });
    // スイッチ
    this.switches.forEach(function (q) {
      g.fillStyle = '#9FB7CF'; g.beginPath(); g.arc(q.x, q.y, SWITCH_R + 3, 0, 7); g.fill();
      g.fillStyle = q.on ? '#7FB0E0' : '#3E8EDE'; g.strokeStyle = INK; g.lineWidth = 2;
      g.beginPath(); g.arc(q.x, q.y - (q.on ? 0 : 2), SWITCH_R - 1, 0, 7); g.fill(); g.stroke();
      if (!q.on) { g.fillStyle = '#fff'; g.font = '900 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', q.x, q.y - 2); }
    });
    // スタート台
    g.strokeStyle = '#F2BE1E'; g.lineWidth = 4; g.setLineDash([6, 5]);
    g.beginPath(); g.arc(this.pad.x, this.pad.y, R + 7, 0, 7); g.stroke(); g.setLineDash([]);
    // 旗
    if (this.flag) A.flag(g, this.flag.x, this.flag.y, this.flagReady(), t);
    // 箱
    this.rects.forEach(function (q) {
      if (!q.alive || q.kind === 'wall') return;
      if (q.kind === 'block') { g.fillStyle = WOOD; g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, q.x, q.y, q.w, q.h, 5); g.fill(); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(q.x + 5, q.y + 4); g.lineTo(q.x + q.w - 5, q.y + 4); g.stroke(); }
      else if (q.kind === 'break') {
        g.fillStyle = '#E8B77A'; g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, q.x, q.y, q.w, q.h, 4); g.fill(); g.stroke();
        g.strokeStyle = WOOD_D; g.lineWidth = 1.8; g.beginPath(); g.moveTo(q.x + q.w * 0.3, q.y + 2); g.lineTo(q.x + q.w * 0.42, q.y + q.h * 0.5); g.lineTo(q.x + q.w * 0.34, q.y + q.h - 2); g.moveTo(q.x + q.w * 0.42, q.y + q.h * 0.5); g.lineTo(q.x + q.w * 0.62, q.y + q.h * 0.45); g.lineTo(q.x + q.w * 0.7, q.y + q.h - 3); g.stroke();
      } else if (q.kind === 'gate') {
        g.save(); rr(g, q.x, q.y, q.w, q.h, 4); g.clip();
        g.fillStyle = '#3E8EDE'; g.fillRect(q.x, q.y, q.w, q.h); g.strokeStyle = '#8CC2F5'; g.lineWidth = 5;
        for (var s = -q.h; s < q.w; s += 14) { g.beginPath(); g.moveTo(q.x + s, q.y + q.h); g.lineTo(q.x + s + q.h, q.y); g.stroke(); }
        g.restore(); g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, q.x, q.y, q.w, q.h, 4); g.stroke();
      } else if (q.kind === 'move') {
        g.fillStyle = '#9A6AD8'; g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, q.x, q.y, q.w, q.h, 5); g.fill(); g.stroke();
        g.fillStyle = '#fff'; var cx = q.x + q.w / 2, cy = q.y + q.h / 2, hor = Math.abs(q.dx) >= Math.abs(q.dy);
        g.beginPath();
        if (hor) { g.moveTo(cx - 16, cy); g.lineTo(cx - 9, cy - 5); g.lineTo(cx - 9, cy + 5); g.moveTo(cx + 16, cy); g.lineTo(cx + 9, cy - 5); g.lineTo(cx + 9, cy + 5); }
        else { g.moveTo(cx, cy - 16); g.lineTo(cx - 5, cy - 9); g.lineTo(cx + 5, cy - 9); g.moveTo(cx, cy + 16); g.lineTo(cx - 5, cy + 9); g.lineTo(cx + 5, cy + 9); }
        g.fill();
      }
    });
    // うごく箱の とおり道（うすく）
    this.rects.forEach(function (q) {
      if (q.kind !== 'move') return;
      g.strokeStyle = 'rgba(154,106,216,.35)'; g.lineWidth = 2; g.setLineDash([4, 6]);
      g.strokeRect(q.bx - Math.abs(q.dx), q.by - Math.abs(q.dy), q.w + 2 * Math.abs(q.dx), q.h + 2 * Math.abs(q.dy)); g.setLineDash([]);
    });
    // ぽよん台
    this.pads.forEach(function (q) {
      var s = 1 + q.fl * 0.18;
      g.fillStyle = '#FF7FB0'; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.arc(q.x, q.y, q.r * s, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, q.r * 0.55 * s, 0, 7); g.stroke();
    });
    // まと
    this.targets.forEach(function (q) {
      g.fillStyle = q.hit ? '#FFE27A' : '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.arc(q.x, q.y, q.r + q.fl * 4, 0, 7); g.fill(); g.stroke();
      g.fillStyle = q.hit ? '#F5A623' : '#F0604F'; g.beginPath(); g.arc(q.x, q.y, q.r * 0.68, 0, 7); g.fill();
      g.fillStyle = q.hit ? '#FFE27A' : '#fff'; g.beginPath(); g.arc(q.x, q.y, q.r * 0.38, 0, 7); g.fill();
      if (q.hit) { g.strokeStyle = '#2FB36B'; g.lineWidth = 3; g.beginPath(); g.moveTo(q.x - 5, q.y); g.lineTo(q.x - 1, q.y + 4); g.lineTo(q.x + 6, q.y - 4); g.stroke(); }
    });
    // ★
    for (i = 0; i < this.stars.length; i++) {
      var st = this.stars[i];
      if (st.got) { if (this.goal.combo && st.shot) A.star(g, st.x, st.y, STAR_R, 0, true); continue; }
      A.star(g, st.x, st.y + Math.sin(t * 3 + i) * 1.5, STAR_R + 1, Math.sin(t * 2 + i) * 0.15);
    }
    // かべ（木のわく）
    g.fillStyle = WOOD; g.fillRect(0, 0, W, M); g.fillRect(0, H - M, W, M); g.fillRect(0, 0, M, H); g.fillRect(W - M, 0, M, H);
    g.strokeStyle = INK; g.lineWidth = 2.5; g.strokeRect(M, M, W - 2 * M, H - 2 * M); g.strokeRect(1.25, 1.25, W - 2.5, H - 2.5);
    if (o.mid) o.mid(g);       // ダンジョン：テキ・はんい・どんぐり（キュッポの 下）
    if (o.under) o.under(g);   // 画面がわ：一筆の きらきらの 通り道（キュッポの 下）
    // ねらい（ゴム・ガイド）
    var aim = o.aim;
    if (aim && !k.moving && !k.fall) {
      var pl = Math.min(PULL_MAX, Math.hypot(aim.px, aim.py)), au = Math.atan2(aim.py, aim.px), on = pl >= PULL_MIN;
      var kx = k.x + Math.cos(au) * pl * 0.32, ky = k.y + Math.sin(au) * pl * 0.32, pw = on ? clamp((pl - PULL_MIN) / (PULL_MAX - PULL_MIN), 0, 1) : 0;
      if (on && aim.guide) {
        g.fillStyle = 'rgba(58,42,30,.55)';
        var P = aim.guide.pts;
        for (i = 2; i < P.length - 2; i += 2) { g.beginPath(); g.arc(P[i], P[i + 1], 2.6, 0, 7); g.fill(); }
        var hz = aim.guide.hit;
        if (hz) {
          g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = '#fff'; g.beginPath(); g.arc(hz.x, hz.y, 5, 0, 7); g.fill(); g.stroke();
          if (hz.ang != null) {
            var ex = hz.x + Math.cos(hz.ang) * 34, ey = hz.y + Math.sin(hz.ang) * 34;
            g.strokeStyle = 'rgba(224,71,31,.85)'; g.lineWidth = 3; g.lineCap = 'round';
            g.beginPath(); g.moveTo(hz.x, hz.y); g.lineTo(ex, ey); g.lineTo(ex - Math.cos(hz.ang - 0.5) * 9, ey - Math.sin(hz.ang - 0.5) * 9); g.moveTo(ex, ey); g.lineTo(ex - Math.cos(hz.ang + 0.5) * 9, ey - Math.sin(hz.ang + 0.5) * 9); g.stroke();
          }
        }
      }
      // ゴム（スタートの わっかの 左右から）
      var nxp = -Math.sin(au), nyp = Math.cos(au), col = pw > 0.98 ? '#E0471F' : pw > 0.6 ? '#F08A24' : '#C0507A';
      g.strokeStyle = col; g.lineWidth = 4 - pw * 1.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(k.x + nxp * 22, k.y + nyp * 22); g.lineTo(kx - Math.cos(au) * 8, ky - Math.sin(au) * 8); g.lineTo(k.x - nxp * 22, k.y - nyp * 22); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(k.x + nxp * 22, k.y + nyp * 22, 4, 0, 7); g.arc(k.x - nxp * 22, k.y - nyp * 22, 4, 0, 7); g.fill();
      A.kyuppo(g, kx, ky, KR, { sx: 1 + pw * 0.22, sy: 1 - pw * 0.12, ang: au, face: on ? 'focused' : (o.face || 'normal') });   // ひっぱって いる 間は しゅうちゅう
      if (on) { g.fillStyle = col; g.font = '900 13px "DIN Alternate",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pw > 0.98 ? 'MAX' : Math.round(pw * 100) + '%', kx + Math.cos(au) * 30, ky + Math.sin(au) * 30); }
    } else if (k.fall) {
      var fs = Math.max(0.05, 1 - k.fall / 0.45);
      A.kyuppo(g, k.x, k.y, KR * fs, { rot: k.fall * 14, face: 'surprised' });   // あなに 落ちる：びっくり
    } else {
      var sq = k.squash;
      // o.face：画面がわの 表情（リグの 名前。excited 当たり・proud クリア・surprised あな・worried からぶり／のこり 1 など）。o.mood（'joy'／'worry'）は むかしの 名前。o.pose：よろこび・びくっ。物理には かかわらない
      var face = o.face || (o.mood === 'joy' ? 'happy' : o.mood === 'worry' ? 'worried' : null);
      A.kyuppo(g, k.x, k.y, KR, { sx: 1 - sq * 0.25, sy: 1 + sq * 0.15, ang: k.sqa, rot: k.moving ? Math.sin(k.spin) * 0.5 : 0, face: face || (k.moving && Math.hypot(k.vx, k.vy) > 500 ? 'focused' : 'normal'), blink: !face && !k.moving && (t % 3.8) < 0.14, pose: !k.moving && !this.calm ? o.pose : null });
    }
    // きらきら・点
    this.fx.forEach(function (f) { g.globalAlpha = 1 - f.t / 0.5; g.fillStyle = f.c; g.beginPath(); g.arc(f.x, f.y, 3.5, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    this.popups.forEach(function (p) {
      g.globalAlpha = Math.min(1, 2.2 - p.t * 2); g.font = '900 15px "Hiragino Sans","Noto Sans JP",sans-serif';
      g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeText(p.text, p.x, p.y - p.t * 26); g.fillStyle = '#E0471F'; g.fillText(p.text, p.x, p.y - p.t * 26);
    });
    g.globalAlpha = 1;
  };

  window.HippariSim = {
    Sim: Sim, hitRect: hitRect, inFan: inFan, W: W, H: H, M: M, R: R, PULL_MIN: PULL_MIN, PULL_MAX: PULL_MAX, VMIN: VMIN, VMAX: VMAX, STOP_V: STOP_V,
    rng: rng, hashStr: hashStr, fromPull: fromPull, speedOf: speedOf, genRoom: genRoom, roomShots: roomShots, roomHoles: roomHoles,
    LATE_T: LATE_T, HARD_T: HARD_T, E_WALL: E_WALL, E_TARGET: E_TARGET, BREAK_KEEP: BREAK_KEEP, HOLE_IN: HOLE_IN, SLOW_V: SLOW_V, VCAP: VCAP, BREAK_V: BREAK_V, PAD_V: PAD_V
  };
})();
