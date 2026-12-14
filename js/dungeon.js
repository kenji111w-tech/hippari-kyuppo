/* ひっぱりキュッポ：ダンジョン（v3・まとまり 1）。DOM には さわらない（物理・ルール・へや作り・描画）
   DSim は Sim（js/sim.js）を 引きつぐ。ステージ・エンドレスの Sim は そのまま。
   1ターン＝ 自分の 1発 → 止まって 0.3秒 → テキの番（カウント −1・0 で こうげき・うごく）。
   パワー：うちだし 1、かべ・箱・とびら・うごく箱・われる箱 +1、ぽよん台 +2、上限 5。テキに 当てると パワー ぶん ダメージ（へらない）。
   たね：へや＝たね＋フロア、テキの うごき＝たね＋2000＋フロア×100＋ターン（docs/dungeon-spec.md 11） */
(function () {
  'use strict';
  var S = window.HippariSim, A = window.HippariArt, Sim = S.Sim, rng = S.rng;
  var W = S.W, H = S.H, M = S.M, R = S.R, INK = A.INK;
  var FLOORS = 30;                 // 30 フロア（持ち主の 決定 ②）
  var HEARTS = 5, HEARTS_MAX = 9;
  var PW_CAP = 5, HIT_V = 120, HIT_CD = 0.15, BOUNCE_MIN = 40;
  var PHASE_WAIT = 0.3, PHASE_END = 0.9, CLEAR_WAIT = 0.6;
  var ACORN_R = 9;

  /* ---------- テキ（まとまり 1：3しゅ）【数字は 仮決め・spec 7】 ---------- */
  var ETYPES = {
    pomu: { name: 'ポムリン', hp: 2, cnt: 3, zone: 80, cost: 1, from: 1, drop: 1, r: 16, atk: 'ドスン（赤い まるの中）' },
    toge: { name: 'トゲコロ', hp: 3, cnt: 2, zone: 50, cost: 2, from: 2, drop: 1, r: 16, atk: 'チクッ（赤い まるの中）・毎ターン ちかづく', step: 40 },
    fuwa: { name: 'フワリ', hp: 2, cnt: 3, zone: 'sure', cost: 2, from: 4, drop: 2, r: 16, atk: 'たま（かならず 当たる）・2ターンで ワープ' }
  };
  var ORDER = ['pomu', 'toge', 'fuwa'];
  function mix(seed, tag) { return S.hashStr((seed >>> 0) + ':' + tag); }
  function budget(f) { return 2 + Math.floor(f * 0.7); }
  function hpAt(base, f) { return Math.max(1, Math.round(base * (1 + 0.07 * (f - 1)))); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- へや作り（たね＋フロアで 決まる。js/sim.js の genRoom と 同じ 作り方）【仮決め】 ---------- */
  function genFloor(seed, f) {
    var rand = rng(mix(seed, 'room' + f));
    for (var tries = 0; tries < 80; tries++) {
      var d = { goal: {}, limit: 1e9, pad: [180, 500], blocks: [], holes: [], pads: [], breaks: [], fans: [], movers: [], enemies: [], floor: f };
      var pts = [[180, 500, 46]];   // [x,y,半径] 置いた物（スタート台の まわりは あける）
      var free = function (x, y, r) { for (var i = 0; i < pts.length; i++) if (Math.hypot(x - pts[i][0], y - pts[i][1]) < r + pts[i][2]) return false; return true; };
      var rectFree = function (x, y, w, h, gap) { for (var i = 0; i < pts.length; i++) { var p = pts[i], cx = clamp(p[0], x, x + w), cy = clamp(p[1], y, y + h); if (Math.hypot(p[0] - cx, p[1] - cy) < p[2] + gap) return false; } return true; };
      var i, n, x, y;
      // 箱
      var nb = 1 + Math.floor(rand() * (f <= 2 ? 2 : 3));
      for (i = 0; i < nb; i++) {
        for (n = 0; n < 60; n++) {
          var hor = rand() < 0.6, w = hor ? 50 + rand() * 60 : 18, h = hor ? 18 : 50 + rand() * 50;
          x = 30 + rand() * (300 - w); y = 60 + rand() * (380 - h);
          if (rectFree(x, y, w, h, 22)) { d.blocks.push([Math.round(x), Math.round(y), Math.round(w), Math.round(h)]); pts.push([x + w / 2, y + h / 2, Math.max(w, h) / 2]); break; }
        }
      }
      // しかけ（spec 8 の 出はじめ）
      var gims = [];
      if (f >= 3) gims.push('pad'); if (f >= 5) gims.push('break'); if (f >= 6) gims.push('hole'); if (f >= 11) gims.push('mover'); if (f >= 14) gims.push('fan');
      var ng = !gims.length ? 0 : f <= 5 ? Math.floor(rand() * 2) : f <= 15 ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 2);
      if (f === 3 || f === 5 || f === 6) ng = Math.max(ng, 1);   // 出はじめの フロアは かならず 1こ（おひろめ）
      for (i = 0; i < ng; i++) {
        var gk = i === 0 && (f === 3 || f === 5 || f === 6 || f === 11 || f === 14) ? gims[gims.length - 1] : gims[Math.floor(rand() * gims.length)];
        for (n = 0; n < 40; n++) {
          if (gk === 'pad') { x = 50 + rand() * 260; y = 70 + rand() * 340; if (free(x, y, 40)) { d.pads.push([Math.round(x), Math.round(y), 16]); pts.push([x, y, 18]); break; } }
          else if (gk === 'break') { x = 40 + rand() * 230; y = 70 + rand() * 330; if (rectFree(x, y, 60, 22, 18)) { d.breaks.push([Math.round(x), Math.round(y), 60, 22]); pts.push([x + 30, y + 11, 30]); break; } }
          else if (gk === 'hole') { x = 44 + rand() * 272; y = 60 + rand() * 380; var hr = 19 + Math.round(rand() * 4); if (free(x, y, hr + 22) && Math.hypot(x - 180, y - 500) > 100) { d.holes.push([Math.round(x), Math.round(y), hr]); pts.push([x, y, hr]); break; } }
          else if (gk === 'fan') { if (d.fans.length) break; y = 140 + rand() * 220; d.fans.push([M, Math.round(y), W - 2 * M, 54, rand() < 0.5 ? 0 : 2]); break; }
          else { x = 60 + rand() * 170; y = 100 + rand() * 280; if (rectFree(x - 50, y - 6, 170, 30, 16)) { d.movers.push([Math.round(x), Math.round(y), 70, 18, 50, 0, 2.4]); pts.push([x + 35, y + 9, 60]); break; } }
        }
      }
      // テキ（予算を ねだんで うめる・2〜6体・出はじめの テキは かならず 1体）
      var avail = ORDER.filter(function (t) { return ETYPES[t].from <= f; });
      var list = [], left = budget(f);
      avail.forEach(function (t) { if (ETYPES[t].from === f) { list.push(t); left -= ETYPES[t].cost; } });
      while (list.length < 6) {
        var can = avail.filter(function (t) { return ETYPES[t].cost <= left; });
        if (!can.length) break;
        var t = can[Math.floor(rand() * can.length)];
        list.push(t); left -= ETYPES[t].cost;
      }
      while (list.length < 2) list.push('pomu');
      var ok = true, placed = [];
      for (i = 0; i < list.length && ok; i++) {
        var er = ETYPES[list[i]].r;
        for (n = 0; n < 120; n++) {
          x = 40 + rand() * 280; y = 50 + rand() * 360;
          if (Math.hypot(x - 180, y - 500) < 120 || !free(x, y, er + 14)) continue;
          if (placed.some(function (p) { return Math.hypot(x - p[0], y - p[1]) < 2 * er + 40; })) continue;
          if (d.fans.some(function (q) { return y + er > q[1] && y - er < q[1] + q[3]; })) continue;
          break;
        }
        if (n >= 120) { ok = false; break; }
        placed.push([x, y]);
        d.enemies.push([list[i], Math.round(x), Math.round(y), hpAt(ETYPES[list[i]].hp, f)]);
      }
      if (!ok) continue;
      return d;
    }
    return { goal: {}, limit: 1e9, pad: [180, 500], floor: f, enemies: [['pomu', 110, 200, hpAt(2, f)], ['pomu', 250, 200, hpAt(2, f)]] };
  }

  /* ---------- DSim ---------- */
  /* o: { seed, floor, hearts, acorns:{enemy,box,floor}, kills, turns, events } */
  function DSim(o) {
    o = o || {};
    this.floor = o.floor || 1;
    this.hearts = o.hearts == null ? HEARTS : o.hearts;
    this.heartsMax = o.heartsMax || HEARTS;
    this.acorns = Object.assign({ enemy: 0, box: 0, floor: 0 }, o.acorns || {});
    this.kills = o.kills || 0;
    this.turns = o.turns || 0;
    this.pwCap = PW_CAP;
    this.dungeon = true;
    var seed = (o.seed >>> 0) || 1;
    Sim.call(this, { seed: seed, events: o.events, stage: genFloor(seed, this.floor) });
  }
  DSim.prototype = Object.create(Sim.prototype);
  DSim.prototype.constructor = DSim;

  DSim.prototype.load = function (d) {
    Sim.prototype.load.call(this, d);
    this.enemies = (d.enemies || []).map(function (p, i) {
      var T = ETYPES[p[0]];
      return { id: i, t: p[0], x: p[1], y: p[2], r: T.r, hp: p[3], max: p[3], cnt: T.cnt, cnt0: T.cnt, dead: false, fl: 0, atk: 0, lastHit: -9, wcd: 2, wx: null, wy: null, look: 0, die: 0 };
    });
    this.drops = [];
    this.dropRand = rng(mix(this.seed, 'drop' + (d.floor || this.floor)));
    this.turn = 0; this.pw = 1; this.phase = null; this.cleared = false; this.fellNow = false; this.hurtT = 0; this.lastAttack = null;
  };
  DSim.prototype.alive = function () { return this.enemies.filter(function (e) { return !e.dead; }); };
  DSim.prototype.acornTotal = function () { return this.acorns.enemy + this.acorns.box + this.acorns.floor; };
  DSim.prototype.canShoot = function () { return Sim.prototype.canShoot.call(this) && !this.phase && !this.cleared; };
  DSim.prototype.shoot = function (ang, pow) {
    if (!Sim.prototype.shoot.call(this, ang, pow)) return false;
    this.pw = 1;
    return true;
  };
  DSim.prototype.powerUp = function (n) {
    if (this.ghost) return;
    var before = this.pw;
    this.pw = Math.min(this.pwCap, this.pw + n);
    if (this.pw !== before && this.ev.power) this.ev.power(this.pw);
  };
  DSim.prototype.say = function (x, y, text, col) { if (!this.ghost) this.popups.push({ x: x, y: y, t: 0, text: text, col: col }); };

  /* あたり：Sim.collide と 同じ＋テキの まる・パワー */
  DSim.prototype.collide = function () {
    var k = this.k, i, h, q, dx, dy, d, nx, ny;
    for (var it = 0; it < 2; it++) {
      for (i = 0; i < this.rects.length; i++) {
        q = this.rects[i]; if (!q.alive) continue;
        h = S.hitRect(k.x, k.y, R, q); if (!h) continue;
        if (q.kind === 'break') {
          var vn = -(k.vx * h.nx + k.vy * h.ny);
          if (vn >= S.BREAK_V) {
            if (!this.firstHit) this.firstHit = { x: k.x, y: k.y, vx: k.vx, vy: k.vy, brk: true };
            if (this.ghost) { this.firstHit.brk = true; continue; }
            q.alive = false; k.vx *= S.BREAK_KEEP; k.vy *= S.BREAK_KEEP; this.breaksN++;
            this.burst(q.x + q.w / 2, q.y + q.h / 2, '#C98A4B', 10);
            this.spawnDrops(q.x + q.w / 2, q.y + q.h / 2, 1, 'box');
            this.powerUp(1);
            if (this.ev.brk) this.ev.brk();
            continue;
          }
        }
        var imp = q.kind === 'move' ? this.bounce(h, S.E_WALL, q.vx, q.vy) : this.bounce(h, S.E_WALL);
        if (imp > BOUNCE_MIN) this.powerUp(1);
        if (imp > 80 && this.ev.wall && !this.ghost) this.ev.wall(imp);
      }
      for (i = 0; i < this.enemies.length; i++) {
        q = this.enemies[i]; if (q.dead) continue;
        dx = k.x - q.x; dy = k.y - q.y; d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        nx = dx / d; ny = dy / d;
        var sp = Math.hypot(k.vx, k.vy), app = k.vx * nx + k.vy * ny < 0;
        if (app && !this.ghost && this.t - q.lastHit >= HIT_CD) {
          q.lastHit = this.t;
          if (sp >= HIT_V) { if (this.damage(q, this.pw)) continue; }   // たおした：その場で きえる（キュッポは そのまま すべる）
          else this.say(q.x, q.y - 22, '…', '#4A5672');
        }
        this.bounce({ nx: nx, ny: ny, pen: R + q.r - d }, S.E_TARGET);
      }
      for (i = 0; i < this.pads.length; i++) {
        q = this.pads[i];
        dx = k.x - q.x; dy = k.y - q.y; d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        nx = dx / d; ny = dy / d;
        k.x += nx * (R + q.r - d); k.y += ny * (R + q.r - d);
        var vn2 = k.vx * nx + k.vy * ny;
        if (vn2 < 0) {
          if (!this.firstHit) this.firstHit = { x: k.x, y: k.y };
          var out = k.ft > S.LATE_T ? -vn2 * S.E_WALL : Math.max(-vn2, S.PAD_V);
          k.vx = k.vx - vn2 * nx + out * nx; k.vy = k.vy - vn2 * ny + out * ny;
          if (this.firstHit && this.firstHit.vx == null) { this.firstHit.vx = k.vx; this.firstHit.vy = k.vy; }
          this.contact = true; q.fl = 1; k.squash = 0.8; k.sqa = Math.atan2(ny, nx);
          this.powerUp(2);
          if (this.ev.pad && !this.ghost) this.ev.pad();
        }
      }
    }
  };
  /* テキに ダメージ。たおしたら true */
  DSim.prototype.damage = function (e, dmg) {
    e.hp = Math.max(0, e.hp - dmg); e.fl = 1;
    this.say(e.x, e.y - 24, '−' + dmg, dmg >= this.pwCap ? '#C0392B' : '#E0471F');
    if (e.hp > 0) { if (this.ev.hit) this.ev.hit(dmg, e); return false; }
    e.dead = true; e.die = 1; this.kills++;
    this.burst(e.x, e.y, '#7CCB6A', 12);
    this.spawnDrops(e.x, e.y, ETYPES[e.t].drop, 'enemy');
    if (this.ev.kill) this.ev.kill(e);
    this.checkClear();
    return true;
  };
  DSim.prototype.spawnDrops = function (x, y, n, src) {
    var r = this.dropRand;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + r() * 2, dd = n > 1 ? 16 + r() * 8 : 0;
      this.drops.push({ x: clamp(x + Math.cos(a) * dd, M + 12, W - M - 12), y: clamp(y + Math.sin(a) * dd, M + 12, H - M - 12), src: src, got: false, t: 0 });
    }
  };
  DSim.prototype.triggers = function () {
    var k = this.k, i, q;
    for (i = 0; i < this.holes.length; i++) {
      q = this.holes[i];
      if (Math.hypot(k.x - q.x, k.y - q.y) < q.r - S.HOLE_IN) {
        if (this.ghost) { this.fell = true; k.moving = false; return; }
        k.fall = 0.0001; k.fx = q.x; k.fy = q.y; k.vx = k.vy = 0; this.falls++; this.fellNow = true;
        if (this.ev.fall) this.ev.fall();
        return;
      }
    }
    if (this.ghost) return;
    for (i = 0; i < this.drops.length; i++) {
      q = this.drops[i]; if (q.got) continue;
      if (Math.hypot(k.x - q.x, k.y - q.y) < R + ACORN_R) { this.pick(q); }
    }
    this.checkClear();
  };
  DSim.prototype.pick = function (q) {
    q.got = true; this.acorns[q.src === 'box' ? 'box' : 'enemy']++;
    this.say(q.x, q.y - 14, '+1', '#8E5A2B');
    if (this.ev.acorn) this.ev.acorn(this.acornTotal());
  };
  DSim.prototype.checkClear = function () {
    if (this.over || this.cleared || this.ghost || this.demo || this.probe) return;
    if (this.alive().length) return;
    this.cleared = true;
    if (this.ev.allDown) this.ev.allDown(this.floor);
  };
  DSim.prototype.hurt = function (n, why) {
    if (this.ghost || this.over) return;
    this.hearts = Math.max(0, this.hearts - n); this.hurtT = 0.7;
    this.say(this.k.x, this.k.y - 30, '♥ −' + n, '#C0392B');
    if (this.ev.hurt) this.ev.hurt(this.hearts, why);
  };
  DSim.prototype.endShot = function () {
    var k = this.k;
    k.moving = false; k.vx = k.vy = 0;
    if (this.ghost || this.over) return;
    if (this.fellNow) { this.fellNow = false; this.hurt(1, 'fall'); }
    if (this.ev.stop) this.ev.stop();
    if (this.hearts <= 0) { this.end('dead'); return; }
    if (this.cleared) { this.phase = { kind: 'clear', t: 0 }; return; }
    this.phase = { kind: 'enemy', t: 0, done: false };
  };
  /* テキの番（ぜんいん いっせいに）：カウント −1 → 0 なら こうげき（はんいの 中なら ハート −1）→ うごく */
  DSim.prototype.inZone = function (e, x, y) {
    var z = ETYPES[e.t].zone;
    return z === 'sure' || Math.hypot(x - e.x, y - e.y) <= z;
  };
  DSim.prototype.enemyTurn = function () {
    this.turn++; this.turns++;
    var r = rng(mix(this.seed, 2000 + this.floor * 100 + this.turn)), k = this.k, self = this, res = { attacks: 0, hits: 0 };
    var alive = this.alive();
    alive.forEach(function (e) {
      e.cnt--;
      if (e.cnt > 0) return;
      e.cnt = e.cnt0; e.atk = 1; res.attacks++;
      if (self.inZone(e, k.x, k.y)) { res.hits++; self.hurt(1, e.t); }
      else self.say(k.x, k.y - 30, 'セーフ！', '#1E9E55');
    });
    alive.forEach(function (e) { self.moveEnemy(e, r); });
    this.lastAttack = res;
    if (this.ev.enemyTurn) this.ev.enemyTurn(res);
    return res;
  };
  DSim.prototype.spotFree = function (e, x, y, gap) {
    var er = e.r, k = this.k, i, q;
    if (x < M + er + 2 || x > W - M - er - 2 || y < M + er + 2 || y > H - M - er - 2) return false;
    for (i = 0; i < this.rects.length; i++) { q = this.rects[i]; if (q.alive && q.kind !== 'wall' && S.hitRect(x, y, er + 3, q)) return false; }
    for (i = 0; i < this.holes.length; i++) { q = this.holes[i]; if (Math.hypot(x - q.x, y - q.y) < q.r + er + 2) return false; }
    for (i = 0; i < this.pads.length; i++) { q = this.pads[i]; if (Math.hypot(x - q.x, y - q.y) < q.r + er + 4) return false; }
    for (i = 0; i < this.enemies.length; i++) { q = this.enemies[i]; if (q !== e && !q.dead && Math.hypot(x - q.x, y - q.y) < q.r + er + 8) return false; }
    if (Math.hypot(x - k.x, y - k.y) < R + er + (gap || 4)) return false;
    return true;
  };
  DSim.prototype.moveEnemy = function (e, r) {
    var k = this.k, T = ETYPES[e.t];
    e.look = Math.atan2(k.y - e.y, k.x - e.x);
    if (e.t === 'toge') {
      var dx = k.x - e.x, dy = k.y - e.y, d = Math.hypot(dx, dy), st = Math.min(T.step, d - (R + e.r + 6));
      if (st <= 1) return;
      var x = e.x + dx / d * st, y = e.y + dy / d * st;   // まっすぐ 行けなければ 動かない（箱の 厚み 18＋半径×2 ＞ 40 なので とびこえない）
      if (this.spotFree(e, x, y)) { e.x = Math.round(x * 10) / 10; e.y = Math.round(y * 10) / 10; }
    } else if (e.t === 'fuwa') {
      e.wcd--;
      if (e.wcd <= 0) {
        if (e.wx != null && this.spotFree(e, e.wx, e.wy, 60)) { this.burst(e.x, e.y, '#CDEFFB', 8); e.x = e.wx; e.y = e.wy; }
        e.wx = e.wy = null; e.wcd = 2;
      }
      if (e.wcd === 1) {   // つぎの ワープ先（うすい わで 予告）
        for (var n = 0; n < 40; n++) {
          var wx = Math.round(40 + r() * 280), wy = Math.round(50 + r() * 380);
          if (Math.hypot(wx - k.x, wy - k.y) > 110 && this.spotFree(e, wx, wy, 60)) { e.wx = wx; e.wy = wy; break; }
        }
      }
    }
  };
  DSim.prototype.step = function (dt) {
    var ph = this.phase;
    if (ph && !this.over) {
      ph.t += dt;
      if (ph.kind === 'enemy') {
        if (!ph.done && ph.t >= PHASE_WAIT) { ph.done = true; this.enemyTurn(); }
        if (ph.t >= PHASE_END) { this.phase = null; if (this.hearts <= 0) this.end('dead'); }
      } else if (ph.kind === 'clear' && !ph.sent && ph.t >= CLEAR_WAIT) {
        ph.sent = true;
        var self = this;
        this.drops.forEach(function (q) { if (!q.got) self.pick(q); });   // のこりの どんぐりも ひろう
        this.acorns.floor++;
        if (this.ev.floorClear) this.ev.floorClear(this.floor);
      }
    }
    if (!this.ghost) {
      for (var i = 0; i < this.enemies.length; i++) { var e = this.enemies[i]; e.fl = Math.max(0, e.fl - dt * 4); e.atk = Math.max(0, e.atk - dt * 2); if (e.dead) e.die = Math.max(0, e.die - dt * 3); }
      this.hurtT = Math.max(0, this.hurtT - dt);
    }
    Sim.prototype.step.call(this, dt);
  };
  /* つぎの フロアへ（ハート・どんぐり・たおした数は そのまま） */
  DSim.prototype.nextFloor = function () {
    if (this.floor >= FLOORS) { this.end('win'); return false; }
    this.floor++;
    this.load(genFloor(this.seed, this.floor));
    if (this.ev.newFloor) this.ev.newFloor(this.floor);
    return true;
  };
  DSim.prototype.clone = function () {
    var c = Sim.prototype.clone.call(this);
    c.enemies = this.enemies.map(function (e) { return Object.assign({}, e); });
    c.drops = []; c.phase = null; c.cleared = false;
    return c;
  };
  DSim.prototype.saveData = function () {
    return { v: 1, seed: this.seed, floor: this.floor, hearts: this.hearts, heartsMax: this.heartsMax, acorns: Object.assign({}, this.acorns), kills: this.kills, turns: this.turns };
  };
  DSim.prototype.score = 0;
  DSim.prototype.runScore = function () { return this.floor * 100 + this.kills * 10 + this.hearts * 50 - this.turns * 2; };
  DSim.prototype.enemyAt = function (x, y) {
    for (var i = this.enemies.length - 1; i >= 0; i--) { var e = this.enemies[i]; if (!e.dead && Math.hypot(x - e.x, y - e.y) < e.r + 10) return e; }
    return null;
  };
  /* ランク（とどいた フロア）【仮決め・spec 5】 */
  function rankOf(floor) {
    if (floor >= 21) return ['S', 'ダンジョン名人'];
    if (floor >= 11) return ['A', 'ボスを こえた'];
    if (floor >= 7) return ['B', 'ずんずん'];
    if (floor >= 4) return ['C', 'てくてく'];
    return ['D', 'よちよち'];
  }

  /* ---------- 描画（モックアップ shots/mock/dungeon.html と 同じ 絵） ---------- */
  var TONE = { base: '#D9C4A0', a: '#EBDDC2', b: '#E4D3B4' };
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function stoneFloor(g) {
    g.fillStyle = TONE.base; g.fillRect(0, 0, W, H);
    var a = 7;
    for (var y = 12, row = 0; y < H; y += 46, row++) {
      for (var x = 12 - (row % 2) * 34; x < W; x += 68) {
        a = (a * 16807) % 2147483647;
        g.fillStyle = a / 2147483647 < 0.5 ? TONE.a : TONE.b;
        rr(g, x + 2, y + 2, 64, 42, 7); g.fill();
      }
    }
  }
  function hatchCircle(g, x, y, r, t) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.fillStyle = 'rgba(240,96,79,.16)'; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.strokeStyle = 'rgba(224,71,31,.42)'; g.lineWidth = 4;
    var off = (t * 10) % 13;
    for (var s = -r * 2; s < r * 2; s += 13) { g.beginPath(); g.moveTo(x + s - r + off, y + r); g.lineTo(x + s + r + off, y - r); g.stroke(); }
    g.restore();
    g.strokeStyle = '#E0471F'; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]);
  }
  function eyes(g, x, y, r, look, angry) {
    var lx = Math.cos(look || 0) * r * 0.08, ly = Math.sin(look || 0) * r * 0.08;
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(x + s * r * 0.33, y - r * 0.08, r * 0.22, r * 0.26, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + s * r * 0.33 + lx, y - r * 0.05 + ly, r * 0.11, 0, 7); g.fill();
      if (angry) { g.strokeStyle = INK; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * r * 0.55, y - r * 0.45); g.lineTo(x + s * r * 0.15, y - r * 0.32); g.stroke(); }
    });
  }
  function shine(g, x, y, r) { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.45, y - r * 0.5, r * 0.2, r * 0.1, -0.7, 0, 7); g.fill(); }
  function shadow(g, x, y, r) { g.fillStyle = 'rgba(40,25,15,.18)'; g.beginPath(); g.ellipse(x, y + r * 0.85, r * 0.95, r * 0.32, 0, 0, 7); g.fill(); }
  var DRAW = {
    pomu: function (g, x, y, e) {
      var r = 17;
      shadow(g, x, y, r);
      g.fillStyle = '#7CCB6A'; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x - r, y + r * 0.6); g.quadraticCurveTo(x - r * 1.1, y - r * 1.1, x, y - r); g.quadraticCurveTo(x + r * 1.1, y - r * 1.1, x + r, y + r * 0.6); g.quadraticCurveTo(x, y + r * 1.05, x - r, y + r * 0.6); g.fill(); g.stroke();
      g.fillStyle = '#5DAE4F'; g.beginPath(); g.ellipse(x + 2, y - r * 0.95, 5, 3, 0.4, 0, 7); g.fill(); g.stroke();
      eyes(g, x, y + 2, r, e.look, e.cnt <= 1); shine(g, x, y, r);
    },
    toge: function (g, x, y, e) {
      var r = 15;
      shadow(g, x, y, r + 2);
      g.fillStyle = '#9A6AD8'; g.strokeStyle = INK; g.lineWidth = 2.2; g.lineJoin = 'round';
      g.beginPath();
      for (var i = 0; i < 20; i++) { var a = i * Math.PI / 10 + 0.1, q = i % 2 ? r : r + 7; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#B996EA'; g.beginPath(); g.arc(x, y, r - 3, 0, 7); g.fill();
      eyes(g, x, y + 1, r, e.look, true); shine(g, x, y, r);
    },
    fuwa: function (g, x, y, e, t) {
      var r = 16; y += Math.sin(t * 2.4 + e.id) * 2;
      g.fillStyle = 'rgba(40,25,15,.12)'; g.beginPath(); g.ellipse(x, y + r + 8, r * 0.7, r * 0.22, 0, 0, 7); g.fill();
      g.fillStyle = '#CDEFFB'; g.strokeStyle = INK; g.lineWidth = 2.2;
      g.beginPath(); g.arc(x, y - 2, r, Math.PI, 0);
      g.lineTo(x + r, y + 8); g.quadraticCurveTo(x + r * 0.6, y + 16, x + r * 0.3, y + 9); g.quadraticCurveTo(x, y + 17, x - r * 0.3, y + 9); g.quadraticCurveTo(x - r * 0.6, y + 16, x - r, y + 8); g.closePath(); g.fill(); g.stroke();
      eyes(g, x, y - 2, r, e.look); g.fillStyle = '#F7A9B5'; g.beginPath(); g.arc(x - 9, y + 4, 2.5, 0, 7); g.arc(x + 9, y + 4, 2.5, 0, 7); g.fill(); shine(g, x, y - 2, r);
    }
  };
  function acornAt(g, x, y, s) {
    s = s || 1; g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = 'rgba(40,25,15,.15)'; g.beginPath(); g.ellipse(0, 9, 7, 2.5, 0, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.6; g.fillStyle = '#C98A4B';
    g.beginPath(); g.moveTo(-6, -1); g.quadraticCurveTo(-6, 8, 0, 9); g.quadraticCurveTo(6, 8, 6, -1); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7A4A26'; g.beginPath(); g.moveTo(-7.5, -0.5); g.quadraticCurveTo(-7, -6, 0, -6); g.quadraticCurveTo(7, -6, 7.5, -0.5); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -6); g.lineTo(1, -9); g.stroke();
    g.restore();
  }
  var NUM = '"DIN Alternate","Bahnschrift","Roboto Condensed",sans-serif', JP = '"Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif';
  function textPop(g, x, y, txt, col, size) {
    g.font = '900 ' + (size || 16) + 'px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeText(txt, x, y); g.fillStyle = col || '#E0471F'; g.fillText(txt, x, y);
  }
  function powerTag(g, x, y, p, cap) {
    var col = p >= cap ? '#E0471F' : p >= 4 ? '#F08A24' : INK;
    g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 2.5; rr(g, x, y, 38, 22, 11); g.fill(); g.stroke();
    g.fillStyle = col; g.font = '800 16px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('×' + p, x + 19, y + 12);
  }
  function drawEnemy(g, e, t) {
    var T = ETYPES[e.t], x = e.x, y = e.y, r = T.r + 1;
    if (e.dead) {
      if (e.die > 0) { g.globalAlpha = e.die; g.save(); g.translate(x, y); g.scale(1 + (1 - e.die) * 0.6, 1 + (1 - e.die) * 0.6); DRAW[e.t](g, 0, 0, e, t); g.restore(); g.globalAlpha = 1; }
      return;
    }
    var sc = 1 + e.atk * 0.25 * Math.sin(e.atk * Math.PI), sh = e.fl > 0 ? Math.sin(e.fl * 30) * 3 * e.fl : 0;
    g.save(); g.translate(x + sh, y); g.scale(sc, sc);
    DRAW[e.t](g, 0, 0, e, t);
    if (e.fl > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,' + (0.5 * e.fl) + ')'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    g.restore();
    // HP の つぶ
    var n = e.max, w = Math.max(3, Math.min(7, 40 / n)), tot = w * n + (n - 1) * 2, x0 = x - tot / 2, y0 = y + r + 7;
    g.fillStyle = 'rgba(58,42,30,.85)'; rr(g, x0 - 3, y0 - 3, tot + 6, 10, 5); g.fill();
    for (var i = 0; i < n; i++) { g.fillStyle = i < e.hp ? '#7CE08A' : '#5A4A3A'; rr(g, x0 + i * (w + 2), y0 - 0.5, w, 5, 2); g.fill(); }
    // カウント（1 = つぎの テキの番で こうげき → 赤）
    var bx = x + r * 0.82, by = y - r * 0.9, warn = e.cnt <= 1;
    g.fillStyle = warn ? '#E0471F' : '#fff'; g.strokeStyle = INK; g.lineWidth = 2.2;
    g.beginPath(); g.arc(bx, by, 10.5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = warn ? '#fff' : INK; g.font = '800 15px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(e.cnt), bx, by + 1);
  }
  DSim.prototype.drawMid = function (g, o) {
    var t = this.t, k = this.k, self = this;
    var live = this.alive();
    // こうげきの はんい（カウント 1）・フワリの ワープ先
    live.forEach(function (e) {
      var z = ETYPES[e.t].zone;
      if (e.cnt <= 1 && z !== 'sure') hatchCircle(g, e.x, e.y, z, t);
      if (e.wx != null) { g.strokeStyle = 'rgba(80,160,200,.55)'; g.lineWidth = 2.5; g.setLineDash([4, 5]); g.beginPath(); g.arc(e.wx, e.wy, e.r + 2 + Math.sin(t * 4) * 2, 0, 7); g.stroke(); g.setLineDash([]); }
    });
    // どんぐり
    this.drops.forEach(function (q, i) { if (!q.got) acornAt(g, q.x, q.y + Math.sin(t * 3 + i) * 1.2, 1); });
    // テキ
    this.enemies.forEach(function (e) { drawEnemy(g, e, t); });
    // フワリの たま：かならず 当たる → キュッポへ 点線
    live.forEach(function (e) {
      if (e.cnt > 1 || ETYPES[e.t].zone !== 'sure' || k.fall) return;
      g.strokeStyle = 'rgba(224,71,31,.8)'; g.lineWidth = 2.5; g.setLineDash([3, 7]); g.lineCap = 'round';
      g.lineDashOffset = -t * 20;
      g.beginPath(); g.moveTo(e.x, e.y + 8); g.lineTo(k.x, k.y); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      g.fillStyle = '#E0471F'; g.beginPath(); g.arc(k.x, k.y - R - 4, 4, 0, 7); g.fill();
    });
    // こうげきの わ（テキの番）
    this.enemies.forEach(function (e) {
      if (e.atk <= 0 || e.dead) return;
      var z = ETYPES[e.t].zone, q = 1 - e.atk;
      g.strokeStyle = 'rgba(224,71,31,' + e.atk + ')'; g.lineWidth = 5;
      if (z === 'sure') { g.fillStyle = '#E0471F'; g.beginPath(); g.arc(e.x + (k.x - e.x) * q, e.y + (k.y - e.y) * q, 6, 0, 7); g.fill(); }
      else { g.beginPath(); g.arc(e.x, e.y, z * (0.4 + 0.6 * q), 0, 7); g.stroke(); }
    });
  };
  DSim.prototype.drawTop = function (g, o) {
    var k = this.k;
    // パワー「×N」
    if (k.moving) powerTag(g, clamp(k.x + 16, 14, W - 52), clamp(k.y - 44, 14, H - 36), this.pw, this.pwCap);
    else if (o.aim && this.canShoot()) powerTag(g, clamp(k.x + 22, 14, W - 52), clamp(k.y - 46, 14, H - 36), 1, this.pwCap);
    // テキの番
    if (this.phase && this.phase.kind === 'enemy') {
      g.fillStyle = 'rgba(58,34,36,.85)'; rr(g, W / 2 - 56, H - 50, 112, 26, 13); g.fill();
      g.fillStyle = '#FFD43B'; g.font = '900 14px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('テキの番', W / 2, H - 36);
    }
    // ダメージを うけた：赤い ふち
    if (this.hurtT > 0) { g.strokeStyle = 'rgba(224,40,30,' + (this.hurtT * 0.9) + ')'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14); }
    // はやおくり
    if (o.fast && k.moving) {
      g.fillStyle = 'rgba(42,30,24,.78)'; rr(g, 24, 24, 74, 24, 12); g.fill();
      g.fillStyle = '#fff'; g.font = '800 13px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▶▶ ×2', 61, 37);
    }
    // 説明の ふきだし（長おし・マウス）
    var e = o.tip;
    if (e && !e.dead) {
      var T = ETYPES[e.t], l1 = T.name + '  HP ' + e.hp + '/' + e.max, l2 = 'つぎ ' + (e.cnt <= 1 ? 'こうげき！' : 'あと ' + e.cnt + 'ターン'), l3 = T.atk;
      g.font = '800 13px ' + JP;
      var bw = Math.max(g.measureText(l1).width, g.measureText(l2).width, g.measureText(l3).width) + 24, bh = 66;
      var bx = clamp(e.x - bw / 2, 16, W - 16 - bw), up = e.y > 160, by = up ? e.y - e.r - 26 - bh : e.y + e.r + 22;
      g.fillStyle = 'rgba(42,30,24,.93)'; rr(g, bx, by, bw, bh, 10); g.fill();
      g.beginPath(); if (up) { g.moveTo(e.x - 8, by + bh); g.lineTo(e.x, by + bh + 12); g.lineTo(e.x + 8, by + bh); } else { g.moveTo(e.x - 8, by); g.lineTo(e.x, by - 12); g.lineTo(e.x + 8, by); } g.fill();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.fillText(l1, bx + 12, by + 15);
      g.fillStyle = e.cnt <= 1 ? '#FFB4A6' : '#FFE27A'; g.fillText(l2, bx + 12, by + 33);
      g.fillStyle = '#D9CBB8'; g.font = '700 12px ' + JP; g.fillText(l3, bx + 12, by + 51);
    }
  };
  DSim.prototype.render = function (g, o) {
    o = o || {};
    var self = this, popups = this.popups;
    this.popups = [];   // ポップアップは さいごに 自分で（色つき）
    Sim.prototype.render.call(this, g, Object.assign({}, o, { floor: stoneFloor, mid: function (gg) { self.drawMid(gg, o); } }));
    this.popups = popups;
    this.drawTop(g, o);
    popups.forEach(function (p) {
      g.globalAlpha = Math.min(1, 2.2 - p.t * 2);
      textPop(g, p.x, p.y - p.t * 26, p.text, p.col || '#E0471F', p.text.charAt(0) === '−' ? 20 : 15);
    });
    g.globalAlpha = 1;
  };

  window.HippariDungeon = {
    DSim: DSim, genFloor: genFloor, ETYPES: ETYPES, budget: budget, hpAt: hpAt, rankOf: rankOf, mix: mix,
    FLOORS: FLOORS, HEARTS: HEARTS, HEARTS_MAX: HEARTS_MAX, PW_CAP: PW_CAP, HIT_V: HIT_V, HIT_CD: HIT_CD,
    PHASE_WAIT: PHASE_WAIT, PHASE_END: PHASE_END, CLEAR_WAIT: CLEAR_WAIT, acornAt: acornAt, drawEnemyIcon: function (g, t, x, y) { DRAW[t](g, x, y, { look: 0, cnt: 3, id: 0 }, 0); }
  };
})();
