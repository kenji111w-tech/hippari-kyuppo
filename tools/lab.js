/* ひっぱりキュッポ：ステージの 点検と 作り直しの 道具ばこ（tools/audit.js・tools/redo.js が 使う）
   shot(base, ang, pow)：1発を「お題が そろう／止まる／あなに 落ちる」まで 走らせ、
   はね返りの数・時間・道のり・使った しかけ を 返す。 */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
if (!window.HippariSim) { require(path.join(root, 'js/art.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js')); require(path.join(root, 'js/stages2.js')); }
var S = window.HippariSim, ST = window.HippariStages, DT = 1 / 240, NA = 720, NP = 20;
var PB = S.Sim.prototype.bounce;

function clone(o) { return JSON.parse(JSON.stringify(o)); }
function angOf(i) { return i / NA * Math.PI * 2; }
function powOf(j) { return j / NP; }
function base(def) {
  var s = new S.Sim({ seed: 1, stage: clone(def) }); s.probe = true; s.ev = {};
  s._nb = 0; s._mv = 0;
  s.bounce = function (h, e, vbx, vby) { var r = PB.call(this, h, e, vbx, vby); if (r > 0) { this._nb++; if (vbx !== undefined) this._mv++; } return r; };
  return s;
}
/* 1発。full=true なら 止まるまで（みちすじ pts つき） */
function shot(b, ang, pow, full) {
  var c = b.clone(); c.probe = true;
  var u = { pad: 0, brk: 0, sw: 0, fan: 0, mover: 0 }, fell = false;
  c.ev = { pad: function () { u.pad++; }, brk: function () { u.brk++; }, sw: function () { u.sw++; }, fall: function () { fell = true; } };
  c.shoot(ang, pow);
  var n = 0, k = c.k, len = 0, done = false, tDone = null, pts = full ? [] : null, px = k.x, py = k.y, fanT = 0, nbDone = 0, hitDone = 0, uDone = null;
  while ((k.moving || k.fall) && n < 2400) {
    c.step(DT); n++;
    if (fell) break;
    len += Math.hypot(k.x - px, k.y - py); px = k.x; py = k.y;
    if (c.fans.length) for (var i = 0; i < c.fans.length; i++) if (S.inFan(c.fans[i], k.x, k.y)) { fanT += DT; break; }
    if (pts) pts.push([k.x, k.y]);
    if (!done && c.goalDone()) {
      done = true; tDone = n * DT; nbDone = c._nb; hitDone = c.targetsHit;
      u.fan = fanT; u.mover = c._mv; uDone = { pad: u.pad, brk: u.brk, sw: u.sw, fan: fanT, mover: c._mv, len: len };
      if (!full) break;
    }
  }
  if (!done) { u.fan = fanT; u.mover = c._mv; }
  return { ok: done, fell: fell, t: done ? tDone : n * DT, nb: done ? nbDone : c._nb, nbw: (done ? nbDone : c._nb) - (done ? hitDone : c.targetsHit) + (done ? uDone.pad : u.pad), len: done ? uDone.len : len, u: done ? uDone : u, pts: pts, sim: c, stars: c.stars.filter(function (q) { return q.got; }).length, tg: c.targetsHit };
}
/* ぜんぶの マス（720×20）。step で 向きを まびく */
function grid(def, step) {
  var b = base(def), cells = [], falls = 0, n = 0; step = step || 1;
  for (var i = 0; i < NA; i += step) for (var j = 1; j <= NP; j++) {
    var r = shot(b, angOf(i), powOf(j)); n++;
    if (r.fell) falls++;
    if (r.ok) cells.push({ i: i, j: j, nb: r.nbw, t: r.t, len: r.len, u: r.u });
  }
  return { cells: cells, falls: falls, n: n };
}
/* つながった かたまり（8方向） */
function comps(cells) {
  var set = {}, seen = {}, out = [];
  cells.forEach(function (c) { set[c.i + ',' + c.j] = c; });
  cells.forEach(function (c0) {
    var k0 = c0.i + ',' + c0.j; if (seen[k0]) return; seen[k0] = 1;
    var q = [c0], comp = [];
    while (q.length) {
      var c = q.pop(); comp.push(c);
      for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
        var key = ((c.i + di + NA) % NA) + ',' + (c.j + dj);
        if (set[key] && !seen[key]) { seen[key] = 1; q.push(set[key]); }
      }
    }
    out.push(comp);
  });
  out.sort(function (a, b) { return b.length - a.length; });
  return out;
}
/* まどの 中を こまかく ためす（マスの あいだも）。filter：その 1発が「よい 1発」か */
function robust(def, comp, n, seed, filter) {
  var r = S.rng(seed || 77), ok = 0, b = base(def);
  for (var k = 0; k < n; k++) {
    var c = comp[Math.floor(r() * comp.length)];
    var res = shot(b, angOf(c.i + r() - 0.5), Math.min(1, powOf(c.j + r() - 0.5)));
    if (res.ok && (!filter || filter(res))) ok++;
  }
  return ok / n;
}
/* まどの まんなか（まわり 8マスも クリアの マスを 優先） */
function center(comp) {
  var set = {}, a0 = comp[0].i, ci = 0, cj = 0;
  comp.forEach(function (c) { set[c.i + ',' + c.j] = 1; var di = c.i - a0; if (di > 360) di -= 720; if (di < -360) di += 720; ci += di; cj += c.j; });
  ci = a0 + ci / comp.length; cj /= comp.length;
  var bc = null, bd = 1e18;
  comp.forEach(function (c) {
    var di = c.i - ci; if (di > 360) di -= 720; if (di < -360) di += 720;
    var nb = 0; for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) if (set[((c.i + x + NA) % NA) + ',' + (c.j + y)]) nb++;
    var d = di * di + (c.j - cj) * (c.j - cj) * 4 - nb * 1000;
    if (d < bd) { bd = d; bc = c; }
  });
  return bc;
}
function angW(comp) { var a = {}; comp.forEach(function (c) { a[c.i] = 1; }); return Object.keys(a).length * 0.5; }
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : 0; }
function kindsOf(d) { var k = []; ['pads', 'breaks', 'holes', 'gates', 'movers', 'fans'].forEach(function (x) { if ((d[x] || []).length) k.push(x); }); return k; }
module.exports = { S: S, ST: ST, DT: DT, NA: NA, NP: NP, clone: clone, angOf: angOf, powOf: powOf, base: base, shot: shot, grid: grid, comps: comps, robust: robust, center: center, angW: angW, med: med, kindsOf: kindsOf };
