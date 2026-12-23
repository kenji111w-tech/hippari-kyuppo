/* ひっぱりキュッポ：ステージの 点検（node tools/audit.js から まで [向きの まびき]）→ tools/audit/NN.json
   1発クリアの マス（720×20）・いちばん大きい まど・まどの中の 成功率・
   「まっすぐ」（かべに 0〜1回 当たる だけで そろう）の まど・1発の みちすじで 使う しかけ を はかる。 */
'use strict';
var L = require('./lab.js'), fs = require('fs'), path = require('path');
var OUT = path.join(__dirname, 'audit');
function audit(n, step) {
  var def = L.ST.room(n - 1), g = L.grid(def, step), cs = L.comps(g.cells), o = { n: n, goal: def.goal, limit: def.limit, kinds: L.kindsOf(def), hits: g.cells.length * (step || 1), fallRate: g.falls / g.n };
  if (!cs.length) { o.win = 0; return o; }
  // いちばん大きい まど（design.js と 同じ えらび方：8マス以上で まどの中 6割以上の さいしょ）
  var best = cs[0], rb = -1;
  for (var i = 0; i < cs.length && cs[i].length >= 8 && i < 6; i++) { var r = L.robust(def, cs[i], 120); if (r >= 0.6) { best = cs[i]; rb = r; break; } if (r > rb) { rb = r; best = cs[i]; } }
  if (rb < 0) rb = L.robust(def, best, 120);
  o.win = best.length; o.angW = L.angW(best); o.robust = rb;
  o.winNb = L.med(best.map(function (c) { return c.nb; })); o.winT = +L.med(best.map(function (c) { return c.t; })).toFixed(2); o.winLen = Math.round(L.med(best.map(function (c) { return c.len; })));
  // まっすぐ：かべ・箱・ぽよん台に 0〜1回 だけ 当たって そろう マス
  var easy = g.cells.filter(function (c) { return c.nb <= 1; }), ec = L.comps(easy);
  o.straight = easy.length * (step || 1); o.straightWin = ec.length ? ec[0].length : 0;
  var easy2 = g.cells.filter(function (c) { return c.nb <= 2; }), ec2 = L.comps(easy2);
  o.short2Win = ec2.length ? ec2[0].length : 0;
  o.minNb = Math.min.apply(null, g.cells.map(function (c) { return c.nb; }));
  o.allNb = L.med(g.cells.map(function (c) { return c.nb; }));
  // しかけの 使われ方（クリアの マスの うち、そろう前に さわった わりあい）
  var use = {}, f = function (k, fn) { use[k] = +(g.cells.filter(fn).length / g.cells.length).toFixed(2); };
  if ((def.pads || []).length) f('pads', function (c) { return c.u.pad > 0; });
  if ((def.breaks || []).length) f('breaks', function (c) { return c.u.brk > 0; });
  if ((def.gates || []).length) f('gates', function (c) { return c.u.sw > 0; });
  if ((def.movers || []).length) f('movers', function (c) { return c.u.mover > 0; });
  if ((def.fans || []).length) f('fans', function (c) { return c.u.fan > 0.08; });
  o.use = use;
  // しかけを ぬいても（かべ・箱・とびらは そのまま）同じ 1発で そろう わりあい → 高いと「しかけが 関係ない」
  var bare = L.clone(def); delete bare.pads; delete bare.holes; delete bare.movers; delete bare.fans; delete bare.breaks;
  var bb = L.base(bare), same = 0, smp = best.length > 60 ? best.filter(function (c, i) { return i % Math.ceil(best.length / 60) === 0; }) : best;
  smp.forEach(function (c) { if (L.shot(bb, L.angOf(c.i), L.powOf(c.j)).ok) same++; });
  o.bareSame = +(same / smp.length).toFixed(2);
  var sol = def.solution; if (sol) { var sr = L.shot(L.base(def), sol[0], sol[1]); o.sol = { ok: sr.ok, nb: sr.nbw, t: +sr.t.toFixed(2), len: Math.round(sr.len), u: sr.u }; }
  return o;
}
module.exports = { audit: audit };
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  var from = +process.argv[2] || 1, to = +process.argv[3] || L.ST.COUNT, step = +process.argv[4] || 1;
  for (var n = from; n <= to; n++) {
    var t0 = Date.now(), o = audit(n, step);
    fs.writeFileSync(path.join(OUT, n + '.json'), JSON.stringify(o));
    console.log(n + ' hits ' + o.hits + ' win ' + o.win + ' rb ' + Math.round((o.robust || 0) * 100) + '% nb ' + o.winNb + ' t ' + o.winT + ' straightWin ' + o.straightWin + ' short2 ' + o.short2Win + ' minNb ' + o.minNb + ' use ' + JSON.stringify(o.use) + ' bare ' + o.bareSame + ' fall ' + Math.round(o.fallRate * 100) + '%  ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
}
