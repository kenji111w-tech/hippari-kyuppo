/* ひっぱりキュッポ：調整用の自動プレイ（node tools/bot.js [stages|endless|all|oneshot|dungeon] [たねの数] [から] [まで]）
   random：でたらめな向き・強さ / greedy：向き48×強さ4 の192通りを 止まるまで先読みして いちばん良いもの。
   どちらも 人の手のぶれ（向き ±0.012・強さ ±2%）を たねで入れる。LIMIT=0 で 打てる数なし（何発でクリアするか）。
   oneshot：スタート台から 1発で クリアできる 向き・強さを さがす（NA1×NP1 通り・ぶれなし）。 */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
require(path.join(root, 'js/art.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js')); require(path.join(root, 'js/stages2.js'));
var S = window.HippariSim, ST = window.HippariStages, DT = 1 / 240;
var NOISE_A = +(process.env.NOISE_A || 0.035), NOISE_P = +(process.env.NOISE_P || 0.06);
var NA = +(process.env.NA || 48), POWS = (process.env.POWS || '0.2,0.45,0.7,1').split(',').map(Number);

function runOut(c) {
  var n = 0;
  while ((c.k.moving || c.k.fall) && n < 240 * 10) { c.step(DT); n++; }
}
function objectives(s) {
  var o = [], g = s.goal;
  s.stars.forEach(function (q) { if (!q.got) o.push([q.x, q.y]); });
  if (g.targets) s.targets.forEach(function (q) { if (!q.hit) o.push([q.x, q.y]); });
  if (g.flag && s.flag && !s.flag.done && s.flagReady()) o.push([s.flag.x, s.flag.y - 10]);
  s.switches.forEach(function (q) { if (!q.on) o.push([q.x, q.y]); });
  return o;
}
function value(c, s0) {
  if (c.goalDone()) return 1e7;
  var v = 0, g = c.goal;
  var sg = c.stars.filter(function (q) { return q.got; }).length, sg0 = s0.stars.filter(function (q) { return q.got; }).length;
  v += (sg - sg0) * 1000;
  v += (c.targets.filter(function (q) { return q.hit; }).length - s0.targets.filter(function (q) { return q.hit; }).length) * (g.targets ? 1000 : 0);
  v += (c.switches.filter(function (q) { return q.on; }).length - s0.switches.filter(function (q) { return q.on; }).length) * 600;
  v += (c.breaksN - s0.breaksN) * 40;
  v -= (c.falls - s0.falls) * 700;
  var ob = objectives(c), md = 1e9;
  ob.forEach(function (p) { md = Math.min(md, Math.hypot(p[0] - c.k.x, p[1] - c.k.y)); });
  if (ob.length) v -= md * 1.2;
  // その場で もぞもぞ（進まない）は さける
  if (Math.hypot(c.k.x - s0.k.x, c.k.y - s0.k.y) < 40) v -= 300;
  // あなの そばで止まるのは こわい
  c.holes.forEach(function (h) { var d = Math.hypot(h.x - c.k.x, h.y - c.k.y); if (d < h.r + 40) v -= (h.r + 40 - d) * 2; });
  return v;
}
function greedy(s) {
  var best = -1e18, bc = [0, 0.5];
  for (var i = 0; i < NA; i++) {
    var ang = i / NA * Math.PI * 2;
    for (var j = 0; j < POWS.length; j++) {
      var c = s.clone(); c.probe = true; c.ev = {};
      if (!c.shoot(ang, POWS[j])) continue;
      runOut(c);
      var v = value(c, s);
      if (v > best) { best = v; bc = [ang, POWS[j]]; }
    }
  }
  return bc;
}
function play(def, seed, kind, maxShots) {
  var s = new S.Sim({ seed: seed, stage: def }), r = S.rng(seed ^ 0x5bd1e995);
  maxShots = maxShots || 60;
  var guard = 0;
  while (!s.over && s.totalShots < maxShots && guard++ < 100000) {
    if (s.canShoot()) {
      var c = kind === 'greedy' ? greedy(s) : [r() * Math.PI * 2, r()];
      s.shoot(c[0] + (r() * 2 - 1) * NOISE_A, Math.max(0, Math.min(1, c[1] * (1 + (r() * 2 - 1) * NOISE_P))));
    }
    s.step(DT);
  }
  return { over: s.over || 'time', shots: s.totalShots, score: s.score, rooms: s.rooms };
}
/* 1発クリア（一筆書き）を さがす：スタート台から 向き NA1 × 強さ NP1 を ぶれなしで ためす */
function oneShot(def) {
  var NA1 = +(process.env.NA1 || 720), NP1 = +(process.env.NP1 || 20), s = new S.Sim({ seed: 1, stage: def }), hits = 0, first = null;
  for (var i = 0; i < NA1; i++) {
    for (var j = 1; j <= NP1; j++) {
      var ang = i / NA1 * Math.PI * 2, pow = j / NP1, c = s.clone(); c.probe = true; c.ev = {};
      c.shoot(ang, pow); runOut(c);
      if (c.goalDone()) { hits++; if (!first) first = [ang, pow]; }
    }
  }
  return { hits: hits, n: NA1 * NP1, first: first };
}
module.exports = { play: play, greedy: greedy, oneShot: oneShot };

if (require.main === module) {
  var what = process.argv[2] || 'all', N = +(process.argv[3] || 6), from = +(process.argv[4] || 1), to = +(process.argv[5] || ST.list.length);
  var kinds = (process.env.KINDS || 'greedy,random').split(',');
  if (what === 'dungeon') {   // ダンジョン（v3）：tools/dbot.js（greedy・random・たね N）
    require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'dbot.js'), String(process.argv[3] || 30)], { stdio: 'inherit' });
    return;
  }
  if (what === 'oneshot') {
    var none = [];
    ST.list.forEach(function (st, i) {
      if (i + 1 < from || i + 1 > to) return;
      var r = oneShot(ST.room(i));
      if (!r.hits) none.push(i + 1);
      console.log(('  ' + (i + 1)).slice(-2) + ' ' + ST.goalText(st.goal) + '  1発クリア ' + r.hits + '/' + r.n + (r.first ? '  例 向き ' + (r.first[0] * 180 / Math.PI).toFixed(1) + '° 強さ ' + r.first[1].toFixed(2) : ''));
    });
    console.log('1発クリアが 見つからない: ' + (none.join(',') || 'なし'));
    return;
  }
  if (what === 'endless' || what === 'all') {
    kinds.forEach(function (kind) {
      var res = [];
      for (var i = 0; i < N; i++) res.push(play(null, 1000 + i * 7919 + (+process.env.SEEDOFF || 0), kind, 400));
      var avg = function (f) { return res.reduce(function (a, b) { return a + b[f]; }, 0) / res.length; };
      console.log('endless ' + kind + ': rooms ' + avg('rooms').toFixed(1) + ', shots ' + avg('shots').toFixed(1) + '  [' + res.map(function (x) { return x.rooms; }).join(' ') + ']');
    });
  }
  if (what === 'stages' || what === 'all') {
    var noLimit = process.env.LIMIT === '0', bands = {};
    ST.list.forEach(function (st, i) {
      if (i + 1 < from || i + 1 > to) return;
      var out = {}, need = [];
      kinds.forEach(function (kind) {
        out[kind] = 0;
        for (var j = 0; j < N; j++) {
          var d = ST.room(i); if (noLimit) d.limit = 40;
          var r = play(d, 9001 + j * 15485863 + i * 7 + (+process.env.SEEDOFF || 0), kind, 40);
          if (r.over === 'clear') { out[kind]++; if (kind === 'greedy') need.push(r.shots); }
        }
      });
      var b = Math.floor(i / 10); bands[b] = bands[b] || { g: 0, r: 0, n: 0 }; bands[b].g += out.greedy || 0; bands[b].r += out.random || 0; bands[b].n += N;
      need.sort(function (a, b) { return a - b; });
      console.log(('  ' + (i + 1)).slice(-2) + ' ' + ST.goalText(st.goal) + ' / ' + st.limit + '発  ' + kinds.map(function (k) { return k + ' ' + out[k] + '/' + N; }).join('  ') + '  need ' + need.join(','));
    });
    Object.keys(bands).forEach(function (b) { console.log('band ' + (b * 10 + 1) + '-' + (b * 10 + 10) + ': greedy ' + Math.round(100 * bands[b].g / bands[b].n) + '%  random ' + Math.round(100 * bands[b].r / bands[b].n) + '%'); });
  }
}
