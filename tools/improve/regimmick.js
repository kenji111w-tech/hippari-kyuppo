/* ひっぱりキュッポ：改善 2612「しかけを 道に 使う」作り直し。node tools/improve/regimmick.js 番号 [たね] [秒]
   tools/redo.js の attempt（わくは tools/frames2.js）で 候補を 作り、redo.js より きびしく えらぶ：
   ・ねらえる まど（となり合う 8マス以上の かたまり）は **どれも** need の しかけを 使う（使う わりあい 90% 以上）
     ＝ しかけを 使わずに 指で ねらえる 1発が ない
   ・えらんだ まどは、しかけ（ぽよん台・あな・うごく箱・かぜ・われる箱）を ぬいた へやでは 同じ 1発で そろわない（10% 以下）
   ・まっすぐ（はね返り 0〜1回）で そろう 1発が 0・まど 8マス以上・まどの中 66% 以上（しかけを 使って そろう ものだけ 数える）
   ・打てる数は redo.js と 同じ（greedy・ぶれあり 12回）
   結果は /tmp/hk/rg-番号-たね.json（OUT=1 なら tools/out/番号.json）。 */
'use strict';
var path = require('path'), fs = require('fs');
var L = require('../lab.js'), R = require('../redo.js'), FR = require('../frames2.js'), bot = require('../bot.js');
var S = L.S, NA = L.NA, NP = L.NP, clone = L.clone;
function used(u, need) {
  return need.every(function (k) { return k === 'pad' ? u.pad > 0 : k === 'brk' ? u.brk > 0 : k === 'mover' ? u.mover > 0 : k === 'fan' ? u.fan > 0.1 : true; });
}
function bareOf(def) { var b = clone(def); delete b.pads; delete b.holes; delete b.movers; delete b.fans; delete b.breaks; return b; }
function rateTarget(n, cut) {
  if (n === 100) return 0.37;
  if (n >= 66) return 0.55 - (n - 66) / 33 * 0.12 - (cut ? 0.06 : 0);
  if (n === 65) return 0.55;
  return 0.85 - (n - 31) / 34 * 0.30 - (cut ? 0.08 : 0);
}
function localComp(b, i0, j0, need, cap) {
  var seen = {}, q = [[i0, j0]], cells = [], unused = 0; seen[i0 + ',' + j0] = 1;
  while (q.length && cells.length < cap) {
    var c = q.shift(), r = L.shot(b, L.angOf(c[0]), L.powOf(c[1])); if (!r.ok) continue;
    if (!used(r.u, need)) unused++;
    cells.push({ i: c[0], j: c[1], nb: r.nbw, t: r.t, u: r.u });
    for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
      var i = (c[0] + di + NA) % NA, j = c[1] + dj, key = i + ',' + j;
      if (j < 1 || j > NP || seen[key]) continue; seen[key] = 1; q.push([i, j]);
    }
  }
  return { cells: cells, unused: unused };
}
function run(n, off, sec) {
  var F = FR[n]; if (!F) throw new Error('frame ' + n);
  var need = (F.need || []).filter(function (k) { return k !== 'sw'; });
  var rand = S.rng(n * 7919 + off * 104729 + 5), t0 = Date.now(), tries = 0, why = {}, out = [];
  function no(k) { why[k] = (why[k] || 0) + 1; }
  while (Date.now() - t0 < sec * 1000 && out.length < (F.cands || 3)) {
    tries++;
    var a = R.attempt(F, rand); if (!a) continue;
    var def = a.def, b = L.base(def);
    var lc = localComp(b, a.i, a.j, need, 400);
    if (lc.cells.length < 8) { no('win<8'); continue; }
    if (lc.unused / lc.cells.length > 0.1) { no('local-unused'); continue; }
    var flt = function (r) { return used(r.u, need); };
    if (L.robust(def, lc.cells, 60, 77, flt) < 0.62) { no('robust'); continue; }
    if (R.shortCount(def, 1, 1, 6).n > 0) { no('straight'); continue; }
    // ぜんぶの マス：ねらえる まど（8マス以上）は どれも しかけを 使う
    var g = L.grid(def), cs = L.comps(g.cells), best = null, bad = false;
    for (var x = 0; x < cs.length && cs[x].length >= 8; x++) {
      var ur = cs[x].filter(function (c) { return used(c.u, need); }).length / cs[x].length;
      if (ur < 0.9) { bad = true; break; }
      if (!best) best = cs[x];
    }
    if (process.env.V) console.log('  grid hits ' + g.cells.length + ' comps ' + cs.slice(0, 5).map(function (c) { return c.length + ':' + Math.round(c.filter(function (q) { return used(q.u, need); }).length / c.length * 100); }).join(' ') + (bad ? ' NG' : '') + ' ' + Math.round((Date.now() - t0) / 1000) + 's');
    if (bad || !best) { no('free-window'); continue; }
    if (R.shortCount(def, 1, 1).n > 0) { no('straight-full'); continue; }
    var rb = L.robust(def, best, 300, 78, flt); if (rb < 0.66) { no('robust300'); continue; }
    var bb = L.base(bareOf(def)), same = 0; best.forEach(function (c) { if (L.shot(bb, L.angOf(c.i), L.powOf(c.j)).ok) same++; });
    if (same / best.length > 0.1) { no('bare'); continue; }
    var cen = L.center(best), sol = [L.angOf(cen.i), L.powOf(cen.j)], sr = L.shot(L.base(def), sol[0], sol[1]);
    if (!sr.ok || !used(sr.u, need)) { no('sol'); continue; }
    var want = F.want != null ? F.want : rateTarget(n, F.cut), needS = [];
    [0, 777].forEach(function (o2) { for (var s = 0; s < 6; s++) { var d = clone(def); d.limit = 40; var r = bot.play(d, 9001 + s * 15485863 + (n - 1) * 7 + o2, 'greedy', 40); needS.push(r.over === 'clear' ? r.shots : 99); } });
    needS.sort(function (p, q) { return p - q; });
    var rL = function (l) { return needS.filter(function (v) { return v <= l; }).length / needS.length; }, Lm = 2;
    while (Lm <= 8 && rL(Lm) < want - 0.04) Lm++;
    if (Lm > 8) Lm = 8;
    if (Lm > 2 && Math.abs(rL(Lm - 1) - want) < Math.abs(rL(Lm) - want)) Lm--;
    def.limit = Lm;
    var useAll = g.cells.filter(function (c) { return used(c.u, need); }).length / g.cells.length;
    var o = { n: n, def: def, solution: sol, win: best.length, angW: L.angW(best), robust: rb, hits: g.cells.length, need: needS, limit: Lm, rate: rL(Lm), want: want, nb: sr.nbw, t: +sr.t.toFixed(2), len: Math.round(sr.len), use: sr.u, useAll: +useAll.toFixed(2), bareSame: +(same / best.length).toFixed(2), tries: tries, sec: Math.round((Date.now() - t0) / 1000), redo: 1, regimmick: 1 };
    if (F.tip) o.tip = F.tip;
    o.score = -Math.abs(o.rate - want) * 2 - Math.abs(Math.log(o.win / 25)) * 0.5 + useAll;
    out.push(o);
    console.log(n + ' cand win ' + o.win + ' (' + o.angW + '°) rb ' + Math.round(rb * 100) + '% hits ' + o.hits + ' useAll ' + o.useAll + ' bare ' + o.bareSame + ' nb ' + o.nb + ' t ' + o.t + ' limit ' + Lm + ' rate ' + Math.round(o.rate * 100) + '% (want ' + Math.round(want * 100) + ') need ' + needS.join(',') + ' ' + o.sec + 's');
  }
  out.sort(function (p, q) { return q.score - p.score; });
  console.log(n + ' tries ' + tries + ' cands ' + out.length + ' why ' + JSON.stringify(why) + ' redo-why ' + JSON.stringify(R.WHY));
  return out;
}
if (require.main === module) {
  var n = +process.argv[2], off = +(process.argv[3] || 0), sec = +(process.argv[4] || 240);
  var out = run(n, off, sec);
  if (!out.length) process.exit(1);
  var dst = process.env.OUT ? path.join(__dirname, '..', 'out', n + '.json') : path.join('/tmp/hk', 'rg-' + n + '-' + off + '.json');
  fs.writeFileSync(dst, JSON.stringify(out[0]));
  fs.writeFileSync(path.join('/tmp/hk', 'rg-' + n + '-' + off + '-all.json'), JSON.stringify(out));
  console.log('→ ' + dst);
}
