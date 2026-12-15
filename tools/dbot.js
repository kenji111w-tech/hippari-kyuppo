/* ひっぱりキュッポ ダンジョン：調整用の 自動プレイ（docs/dungeon-spec.md 10.3）
   node tools/bot.js dungeon [たねの数]  か  node tools/dbot.js [たねの数] [はじめの たね番号]
   greedy：向き NA × 強さ POWS を 止まるまで＋テキの番まで 先読みし「与えた ダメージ − 被弾 ×3」が いちばん 大きい 手。
   人の 手の ぶれ（向き ±NOISE_A・強さ ±NOISE_P）を たねで 入れる。ちからは ランダム、やすみ部屋は ハートが へっていれば ハート。
   random：でたらめな 向き・強さ。  JOBS=2 で 2つの プロセスに 分ける。 */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
// ためしの 数字：TUNE='{"hpK":0.1,"bossHp":[80,140,200],"cnt":{"pomu":3}}' のように（js/dungeon.js の TUNE と ETYPES・BOSSES を 上書き）
var T0 = process.env.TUNE ? JSON.parse(process.env.TUNE) : {};
global.__dgTune = T0;
require(path.join(root, 'js/art.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/dungeon.js'));
var S = window.HippariSim, D = window.HippariDungeon, DT = 1 / 240;
if (T0.bossHp) T0.bossHp.forEach(function (h, i) { D.BOSSES[i + 1].hp = h; });
['hp', 'cnt', 'zone', 'cost', 'from'].forEach(function (k) { if (T0[k]) Object.keys(T0[k]).forEach(function (t) { D.ETYPES[t][k] = T0[k][t]; }); });
if (T0.cntB) D.ETYPES.boss.cntB = T0.cntB;
var NOISE_A = +(process.env.NOISE_A || 0.035), NOISE_P = +(process.env.NOISE_P || 0.06);
var NA = +(process.env.NA || 48), POWS = (process.env.POWS || '0.3,0.55,0.8,1').split(',').map(Number);
var MAXF = +(process.env.MAXF || 30);

function clone(s) {
  var c = s.clone(); c.ev = {}; c.acorns = Object.assign({}, s.acorns); c.chest = s.chest ? Object.assign({}, s.chest) : null;
  c.pows = s.pows; c.popups = []; c.probe = false; c.ghost = false; c.over = null;
  return c;
}
function runShot(c) { var n = 0; while ((c.k.moving || c.k.fall) && n < 240 * 10) { c.step(DT); n++; } return n; }
function value(s, c) {
  var dmg = 0;
  s.enemies.forEach(function (e, i) { var q = c.enemies[i]; dmg += (e.hp - q.hp) + (q.dead && !e.dead ? 2 : 0); });   // たおすと +2
  if (!c.alive().length) return 1e6 + c.hearts * 10;   // クリア
  c.phase = null; if (!c.over) c.enemyTurn();            // テキの番も 先読み（たねで 決まる）
  var lost = s.hearts - c.hearts;
  if (c.hearts <= 0) return -1e6 + dmg;
  return dmg - lost * 3;
}
function greedy(s) {
  var best = -1e18, bc = [-Math.PI / 2, 0.8];
  for (var i = 0; i < NA; i++) {
    var ang = i / NA * Math.PI * 2;
    for (var j = 0; j < POWS.length; j++) {
      var c = clone(s);
      if (!c.shoot(ang, POWS[j])) continue;
      runShot(c);
      var v = value(s, c) + (j * 0.001);
      if (v > best) { best = v; bc = [ang, POWS[j]]; }
    }
  }
  return bc;
}
function play(seed, kind) {
  var s = new D.DSim({ seed: seed, floor: 1 }), r = S.rng(seed ^ 0x5bd1e995), pr = S.rng(seed ^ 0x27d4eb2d);
  s.ev = {};
  var st = { seed: seed, floors: {}, boss: {}, hp: {}, shots: 0, maxShot: 0, steps: 0 };
  var guard = 0, fs = 0;
  while (!s.over && guard++ < 2e6) {
    if (s.kind === 'rest' && !s.cleared) {
      var wantHeart = s.hearts <= s.heartsMax - 2;
      s.restChoose(wantHeart ? 'heart' : 'pow');
      fs = 0;
      if (!wantHeart) { var cs = s.cards(0); if (cs.length) s.takePow(cs[Math.floor(pr() * cs.length)]); }
      if (s.floor >= MAXF || !s.nextFloor()) break;
      continue;
    }
    if (s.cleared && !s.k.moving && !s.k.fall) {
      // テキの番 → クリア の まち を すすめる
      var n0 = 0; while (s.phase && !(s.phase.kind === 'clear' && s.phase.sent) && n0++ < 240 * 3) s.step(DT);
      st.floors[s.floor] = fs;
      if (s.kind === 'boss') st.boss[s.floor] = fs;
      fs = 0;
      var cs2 = s.cards(0); if (cs2.length) s.takePow(cs2[Math.floor(pr() * cs2.length)]);
      if (s.floor >= MAXF || !s.nextFloor()) { if (!s.over) s.end('win'); break; }
      continue;
    }
    if (st.hp[s.floor] == null) st.hp[s.floor] = s.hearts;
    if (fs >= 40) { s.end('stuck'); break; }   // 1フロア 40発で おわり（ながすぎ）
    if (s.canShoot()) {
      var c = kind === 'greedy' ? greedy(s) : [r() * Math.PI * 2, r()];
      s.shoot(c[0] + (r() * 2 - 1) * NOISE_A, Math.max(0.05, Math.min(1, c[1] * (1 + (r() * 2 - 1) * NOISE_P))));
      st.shots++; fs++;
      var t = runShot(s); st.maxShot = Math.max(st.maxShot, t * DT);
      continue;
    }
    s.step(DT);
  }
  st.floor = s.floor; st.over = s.over; st.turns = s.turns; st.hearts = s.hearts; st.pows = s.picks.length;
  if (s.boss && !s.boss.dead) st.bossDied = s.floor;
  return st;
}
module.exports = { play: play };

function summary(kind, res) {
  var n = res.length, avg = function (f) { return res.reduce(function (a, b) { return a + f(b); }, 0) / n; };
  var pass = function (f) { return Math.round(100 * res.filter(function (x) { return x.floor > f || (x.floor === f && x.over === 'win'); }).length / n); };
  var reach = function (f) { return res.filter(function (x) { return x.floor >= f; }).length; };
  var bt = [], ft = [];
  res.forEach(function (x) { Object.keys(x.boss).forEach(function (f) { if (+f === 10) bt.push(x.boss[f]); }); Object.keys(x.floors).forEach(function (f) { if (D.kindOf(+f) !== 'boss') ft.push(x.floors[f]); }); });
  var at10 = reach(10);
  var sorted = res.map(function (x) { return x.floor; }).sort(function (a, b) { return a - b; });
  console.log(kind + ' (' + n + '): 平均 とどいた B' + avg(function (x) { return x.floor; }).toFixed(1) + '  中央 B' + sorted[n >> 1] +
    '  B10 こえ ' + pass(10) + '%（B10 に ついた ' + at10 + ' のうち ' + (at10 ? Math.round(100 * bt.length / at10) : 0) + '% たおす）  B20 こえ ' + pass(20) + '%  B30 ' + pass(30) + '%');
  console.log('   ボス B10 の ターン 平均 ' + (bt.length ? (bt.reduce(function (a, b) { return a + b; }, 0) / bt.length).toFixed(1) : '-') + ' [' + bt.join(' ') + ']  ふつうの へや 平均 ' + (ft.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, ft.length)).toFixed(2) + ' ターン' +
    '  1ラン めやす ' + (avg(function (x) { return x.turns * 5 + x.floor * 6; }) / 60).toFixed(1) + '分  いちばん 長い 1発 ' + Math.max.apply(null, res.map(function (x) { return x.maxShot; })).toFixed(2) + '秒');
  console.log('   [' + res.map(function (x) { return x.floor; }).join(' ') + ']');
}
if (require.main === module) {
  var N = +(process.argv[2] || 30), from = +(process.argv[3] || 0), kinds = (process.env.KINDS || 'greedy,random').split(','), JOBS = +(process.env.JOBS || 1);
  if (process.env.CHILD) {
    var out = [];
    for (var i = from; i < from + N; i++) { out.push(play(7001 + i * 104729, process.env.CHILD)); if (process.env.PROG) process.stderr.write(process.env.CHILD[0] + out[out.length - 1].floor + ' '); }
    process.stdout.write(JSON.stringify(out));
    return;
  }
  var cp = require('child_process');
  var runKind = function (ki) {
    if (ki >= kinds.length) return;
    var kind = kinds[ki], per = Math.ceil(N / JOBS), res = [], left = 0;
    for (var j = 0; j < JOBS; j++) {
      var cnt = Math.min(per, N - j * per); if (cnt <= 0) break;
      left++;
      (function () {
        var buf = '', p = cp.spawn(process.execPath, [__filename, String(cnt), String(from + j * per)], { env: Object.assign({}, process.env, { CHILD: kind }) });
        p.stdout.on('data', function (d) { buf += d; }); p.stderr.on('data', function (d) { process.stderr.write(d); });
        p.on('close', function () { res = res.concat(JSON.parse(buf)); if (--left === 0) { res.sort(function (a, b) { return a.seed - b.seed; }); summary(kind, res); runKind(ki + 1); } });
      })();
    }
  };
  runKind(0);
}
