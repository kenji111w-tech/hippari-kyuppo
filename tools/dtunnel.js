/* ダンジョンの すりぬけ チェック（spec 17）：ちから ぜんぶ 最大（はずみ上手3・ロケット3・まるまる3・ほうき星…）で でたらめに N 発。
   かべ・箱・とびら・テキの まる（つらぬき なし）を すりぬけない・へやの 外に 出ない・9秒 以内に 止まる。 node tools/dtunnel.js [発数] */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
require(path.join(root, 'js/art.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/dungeon.js'));
var S = window.HippariSim, D = window.HippariDungeon, DT = 1 / 240;
var N = +(process.argv[2] || 3000), R = S.rng(20261215), bad = [], tmax = 0, vmax = 0, hits = 0, kills = 0, n = 0;
for (var k = 0; k < N; k++) {
  var f = 1 + (k % 30), pier = k % 3 === 0;
  if (D.kindOf(f) === 'rest') f++;
  var pows = { spring: 3, rocket: 3, round: 3, tough: 4, magnet: 3, crit: 3, comet: 1 };
  if (pier) pows.pierce = 3;
  var s = new D.DSim({ seed: 1 + Math.floor(k / 30), floor: f, pows: pows }); s.ev = {};
  s.enemies.forEach(function (e) { e.hp = e.max = 9999; });   // たおさない（まるが ずっと のこる）
  if (k % 4 === 1) s.pw = s.pwCap;
  s.shoot(R() * Math.PI * 2, R() < 0.6 ? 1 : 0.2 + 0.8 * R()); n++;
  var t = 0, Rk = s.kr;
  while ((s.k.moving || s.k.fall) && t < 12) {
    var h0 = s.enemies.map(function (e) { return e.hp; });
    s.step(DT); t += DT;
    if (!s.k.moving) continue;
    var x = s.k.x, y = s.k.y; vmax = Math.max(vmax, Math.hypot(s.k.vx, s.k.vy));
    if (x < S.M || x > S.W - S.M || y < S.M || y > S.H - S.M) bad.push(['out', k, f, x, y]);
    s.rects.forEach(function (q) { if (q.alive && q.kind !== 'wall' && x > q.x + 2 && x < q.x + q.w - 2 && y > q.y + 2 && y < q.y + q.h - 2) bad.push(['rect', k, f, q.kind]); });
    s.enemies.forEach(function (e, i) {
      if (e.hp !== h0[i]) hits++;
      if (e.dead || e.pierced === s.shotNo) return;
      if (Math.hypot(x - e.x, y - e.y) < e.r - 2) bad.push(['enemy', k, f, e.t]);
    });
  }
  tmax = Math.max(tmax, t);
}
var out = { shots: n, bad: bad.length, first: bad.slice(0, 5), tmax: +tmax.toFixed(3), vmax: Math.round(vmax), hits: hits };
console.log(JSON.stringify(out));
