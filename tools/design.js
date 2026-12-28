/* ひっぱりキュッポ：ステージ作りの道具（31〜）。node tools/design.js から まで [たね]
   へやの「わく」（かべ・しかけ・スタート台・お題の種類）を 手で書き、
   1発（一筆書き）の みちすじに そって ★・まと・スイッチ・旗を 置く → 1発クリアの まど（720×20 のマス）を はかる
   → greedy（ぶれあり）で 打てる数を決める。結果は tools/out/NN.json（tools/design.js build で js/stages2.js を作る）。 */
'use strict';
global.window = global;
var path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
require(path.join(root, 'js/art.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js'));
var S = window.HippariSim, DT = 1 / 240, NA1 = 720, NP1 = 20;
var FR = require('./frames.js');
var OUT = path.join(__dirname, 'out');

function clone(o) { return JSON.parse(JSON.stringify(o)); }
function cleanDef(f) {
  var d = {};
  ['goal', 'limit', 'pad', 'stars', 'targets', 'flag', 'blocks', 'breaks', 'gates', 'pads', 'holes', 'sw', 'movers', 'fans'].forEach(function (k) { if (f[k] != null) d[k] = clone(f[k]); });
  d.stars = d.stars || []; d.targets = d.targets || []; d.limit = d.limit || 9;
  return d;
}
function angOf(i) { return i / NA1 * Math.PI * 2; }
function powOf(j) { return j / NP1; }
/* 1発を 止まるまで 走らせて みちすじと できごとの時間を記録 */
function trace(def, ang, pow) {
  var s = new S.Sim({ seed: 1, stage: def }); s.probe = true;
  var t = 0, ev = {}, pts = [], fell = false, tg = {}, ts = {};
  s.ev = {
    pad: function () { if (ev.pad == null) ev.pad = t; }, brk: function () { if (ev.brk == null) ev.brk = t; },
    sw: function () { if (ev.sw == null) ev.sw = t; }, fall: function () { fell = true; }
  };
  var ob = s.bounce;
  s.bounce = function (h, e, vx, vy) { if (arguments.length >= 3 && vx !== undefined && ev.mover == null) ev.mover = t; return ob.apply(this, arguments); };
  s.shoot(ang, pow);
  var n = 0;
  while ((s.k.moving || s.k.fall) && n < 240 * 10) {
    s.step(DT); n++; t = n * DT;
    if (s.k.fall) { fell = true; break; }
    var k = s.k;
    pts.push([t, k.x, k.y, k.vx, k.vy]);
    for (var i = 0; i < s.fans.length; i++) { var f = s.fans[i]; if (k.x >= f.x && k.x <= f.x + f.w && k.y >= f.y && k.y <= f.y + f.h && ev.fan == null) ev.fan = t; }
    s.targets.forEach(function (q, i) { if (q.hit && tg[i] == null) tg[i] = t; });
    s.stars.forEach(function (q, i) { if (q.got && ts[i] == null) ts[i] = t; });
  }
  return { pts: pts, ev: ev, fell: fell, done: s.goalDone(), tEnd: t, tg: tg, ts: ts, sim: s };
}
function clears(def, ang, pow) {
  var s = new S.Sim({ seed: 1, stage: def }); s.probe = true; s.shoot(ang, pow);
  var n = 0; while ((s.k.moving || s.k.fall) && n < 2400) { s.step(DT); n++; }
  return s.goalDone();
}
/* 1発クリアの マスの かたまり（8方向に つながった数） */
function comp(def, i0, j0, cap, cells) {
  var seen = {}, q = [[i0, j0]], n = 0; seen[i0 + ',' + j0] = 1;
  while (q.length && n < cap) {
    var c = q.shift(); n++; if (cells) cells.push(c);
    for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
      var i = (c[0] + di + NA1) % NA1, j = c[1] + dj, key = i + ',' + j;
      if (j < 1 || j > NP1 || seen[key]) continue; seen[key] = 1;
      if (clears(def, angOf(i), powOf(j))) q.push([i, j]);
    }
  }
  return n;
}
function fullCount(def) {
  var hits = 0, cells = [];
  for (var i = 0; i < NA1; i++) for (var j = 1; j <= NP1; j++) if (clears(def, angOf(i), powOf(j))) { hits++; cells.push([i, j]); }
  return { hits: hits, cells: cells };
}
function estCount(def) {
  var hits = 0;
  for (var i = 0; i < NA1; i += 4) for (var j = 1; j <= NP1; j++) if (clears(def, angOf(i), powOf(j))) hits++;
  return hits * 4;
}
/* いちばん大きい まど（8方向に つながった 1発クリアの マス）と その まんなか */
function bestWindow(cells, def) {
  var set = {}, seen = {}, best = [], comps = [];
  cells.forEach(function (c) { set[c[0] + ',' + c[1]] = 1; });
  cells.forEach(function (c0) {
    var k0 = c0[0] + ',' + c0[1]; if (seen[k0]) return; seen[k0] = 1;
    var q = [c0], comp = [];
    while (q.length) {
      var c = q.pop(); comp.push(c);
      for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
        var i = (c[0] + di + NA1) % NA1, j = c[1] + dj, key = i + ',' + j;
        if (set[key] && !seen[key]) { seen[key] = 1; q.push([i, j]); }
      }
    }
    comps.push(comp);
  });
  comps.sort(function (a, b) { return b.length - a.length; });
  best = comps[0];
  if (def) {
    var br = -1;
    for (var ci0 = 0; ci0 < comps.length && comps[ci0].length >= 8; ci0++) {
      var rb = robust(def, comps[ci0], 120);
      if (rb >= 0.6) { best = comps[ci0]; break; }
      if (rb > br) { br = rb; best = comps[ci0]; }
    }
  }
  var a0 = best[0][0], ci = 0, cj = 0;
  best.forEach(function (c) { var di = c[0] - a0; if (di > 360) di -= 720; if (di < -360) di += 720; ci += di; cj += c[1]; });
  ci = a0 + ci / best.length; cj /= best.length;
  var bc = null, bd = 1e9;
  best.forEach(function (c) {
    var di = c[0] - ci; if (di > 360) di -= 720; if (di < -360) di += 720;
    // まわり 8マスが ぜんぶ クリアの マスを えらぶ
    var nb = 0; for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) if (set[((c[0] + x + NA1) % NA1) + ',' + (c[1] + y)]) nb++;
    var d = di * di + (c[1] - cj) * (c[1] - cj) * 4 - nb * 1000;
    if (d < bd) { bd = d; bc = c; }
  });
  var angs = {}; best.forEach(function (c) { angs[c[0]] = 1; });
  return { size: best.length, cells: best, cell: bc, solution: [angOf(bc[0]), powOf(bc[1])], angW: Object.keys(angs).length * 0.5 };
}
/* まどの 中を こまかく（マスの あいだも）ためす：うまくいく わりあい */
function robust(def, cells, n) {
  var r = S.rng(77), ok = 0;
  for (var k = 0; k < n; k++) {
    var c = cells[Math.floor(r() * cells.length)];
    if (clears(def, angOf(c[0] + r() - 0.5), Math.min(1, powOf(c[1] + r() - 0.5)))) ok++;
  }
  return ok / n;
}
function rectDist(x, y, r) { var cx = Math.max(r[0], Math.min(x, r[0] + r[2])), cy = Math.max(r[1], Math.min(y, r[1] + r[3])); return Math.hypot(x - cx, y - cy); }
function inRect(x, y, r, pad) { pad = pad || 0; return x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad; }
var CUR_GATES = [];
function valid(x, y, def, placed, kind) {
  if (x < 32 || x > 328 || y < 32 || y > 528) return false;
  var rs = [].concat(def.blocks || [], def.breaks || [], def.gates || [], CUR_GATES);
  for (var i = 0; i < rs.length; i++) if (rectDist(x, y, rs[i]) < 22) return false;
  var mv = def.movers || [];
  for (i = 0; i < mv.length; i++) { var m = mv[i], ax = Math.abs(m[4]), ay = Math.abs(m[5]); if (rectDist(x, y, [m[0] - ax, m[1] - ay, m[2] + 2 * ax, m[3] + 2 * ay]) < 20) return false; }
  var hs = def.holes || [];
  for (i = 0; i < hs.length; i++) if (Math.hypot(x - hs[i][0], y - hs[i][1]) < hs[i][2] + 24) return false;
  var ps = def.pads || [];
  for (i = 0; i < ps.length; i++) if (Math.hypot(x - ps[i][0], y - ps[i][1]) < ps[i][2] + 26) return false;
  if (Math.hypot(x - def.pad[0], y - def.pad[1]) < 66) return false;
  for (i = 0; i < placed.length; i++) if (Math.hypot(x - placed[i][0], y - placed[i][1]) < 50) return false;
  if (kind === 'flag') {   // 旗は 上に 絵がのびる
    if (y < 64) return false;
    for (i = 0; i < rs.length; i++) if (rectDist(x, y - 28, rs[i]) < 16) return false;
  }
  return true;
}
function pointAt(tr, t) { var k = Math.max(0, Math.min(tr.pts.length - 1, Math.round(t / DT) - 1)); return tr.pts[k]; }

var WHY = {};
function fail(k) { WHY[k] = (WHY[k] || 0) + 1; return null; }
function attempt(F, rand) {
  var base = cleanDef(F), gated = !!(F.gates && F.gates.length);
  CUR_GATES = gated ? F.gates : [];
  var open = clone(base); if (gated) delete open.gates;
  open.stars = []; open.targets = []; delete open.flag; open.sw = [];
  var i = Math.floor(rand() * NA1), j = (F.pmin || 8) + Math.floor(rand() * (NP1 - (F.pmin || 8) + 1));
  var ang = angOf(i), pow = powOf(j);
  var tr = trace(open, ang, pow);
  if (tr.fell || tr.tEnd < 1.2) return fail(0);
  var need = F.need || [], tNeed = 0;
  for (var q = 0; q < need.length; q++) { if (need[q] === 'sw') continue; var e = tr.ev[need[q]]; if (e == null) return fail(1); tNeed = Math.max(tNeed, e); }
  var tGate = null;
  if (gated) {
    for (q = 0; q < tr.pts.length && tGate == null; q++) for (var g = 0; g < F.gates.length; g++) if (inRect(tr.pts[q][1], tr.pts[q][2], F.gates[g], S.R - 1)) { tGate = tr.pts[q][0]; break; }
    if (tGate == null || tGate < 0.25) return fail(2);
  }
  var zone = F.zone, tZone = null;
  if (zone) { for (q = 0; q < tr.pts.length; q++) if (inRect(tr.pts[q][1], tr.pts[q][2], zone) && (tGate == null || tr.pts[q][0] > tGate)) { tZone = tr.pts[q][0]; break; } if (tZone == null) return fail(3); }
  // 置く順
  var kinds = [], k;
  for (k = 0; k < (F.n || 0); k++) kinds.push('star');
  for (k = 0; k < (F.nt || 0); k++) kinds.push('target');
  for (k = kinds.length - 1; k > 0; k--) { var r = Math.floor(rand() * (k + 1)), tmp = kinds[k]; kinds[k] = kinds[r]; kinds[r] = tmp; }
  if (gated) kinds.unshift('sw');
  if (F.flag) kinds.push('flag');
  var zoneN = zone ? (F.zoneN || 1) : 0, def = clone(open), placed = [], prev = 0.1, K = kinds.length;
  for (k = 0; k < K; k++) {
    var kind = kinds[k], rem = K - k, lo = prev + 0.14, hi = tr.tEnd - 0.06 - (rem - 1) * 0.14;
    if (kind === 'sw') hi = Math.min(hi, tGate - 0.06);
    if (k >= K - zoneN) lo = Math.max(lo, tZone + 0.02);
    if (k === K - 1) lo = Math.max(lo, tNeed + 0.05, tGate != null ? tGate + 0.05 : 0);
    if (hi <= lo) return fail(4);
    var t0 = lo + (hi - lo) * rand() * (rem === 1 ? 1 : Math.min(1, 1.7 / rem)), got = null;
    for (var off = 0; off <= 0.4 && !got; off += 1 / 60) {
      for (var sg = -1; sg <= 1 && !got; sg += 2) {
        var t = t0 + sg * off; if (t < lo || t > hi) continue;
        var p = pointAt(tr, t), x = p[1], y = p[2];
        if (k >= K - zoneN && !inRect(x, y, zone, -16)) continue;
        if (kind === 'target') {
          var sp = Math.hypot(p[3], p[4]); if (sp < 250) continue;
          var side = rand() < 0.5 ? 1 : -1, nx = -p[4] / sp * side, ny = p[3] / sp * side;
          x += nx * 19; y += ny * 19;
        }
        x = Math.round(x); y = Math.round(y);
        var fy = kind === 'flag' ? y + 10 : y;
        if (!valid(x, fy, def, placed, kind)) continue;
        got = [x, fy, t];
      }
    }
    if (!got) return fail(5);
    placed.push([got[0], got[1]]);
    if (kind === 'star') def.stars.push([got[0], got[1]]);
    else if (kind === 'sw') def.sw.push([got[0], got[1], 0]);
    else if (kind === 'flag') def.flag = [got[0], got[1]];
    else {
      def.targets.push([got[0], got[1]]);
      tr = trace(def, ang, pow);
      var ht = tr.tg[def.targets.length - 1];
      if (tr.fell || ht == null || ht <= prev + 0.05) return fail(6);
      got[2] = ht;
      if (zone) { tZone = null; for (q = 0; q < tr.pts.length; q++) if (tr.pts[q][0] > got[2] && inRect(tr.pts[q][1], tr.pts[q][2], zone)) { tZone = tr.pts[q][0]; break; } if (tZone == null && k < K - 1 && K - 1 - k <= zoneN) return fail(7); if (tZone == null) tZone = 99; }
    }
    prev = got[2];
  }
  if (!def.sw.length) delete def.sw;
  var fin = clone(def); if (gated) fin.gates = clone(F.gates);
  fin.goal = clone(F.goal);
  if (!clears(fin, ang, pow)) return fail(8);
  // スイッチなしでは 1発で とどかない（とびらが 意味をもつ）
  if (gated) { var ns = clone(fin); delete ns.sw; if (clears(ns, ang, pow)) return fail(9); }
  return { def: fin, i: i, j: j };
}
/* greedy の クリア率の めあて：31 で 85% → 65 で 55%（区切り −8%）／66 で 55% → 99 で 43%（区切り −6%）・100 は 37% */
function rateTarget(n, cut) {
  if (n === 100) return 0.37;
  if (n >= 66) return 0.55 - (n - 66) / 33 * 0.12 - (cut ? 0.06 : 0);
  if (n === 65) return 0.55;
  return 0.85 - (n - 31) / 34 * 0.30 - (cut ? 0.08 : 0);
}
function hitsTarget(n, cut) {
  if (n >= 66) return cut ? 14 : Math.round(22 * Math.pow(14 / 22, (n - 65) / 34));
  return cut ? 16 : Math.round(200 * Math.pow(22 / 200, (n - 31) / 34));
}
/* greedy（ぶれあり）の「クリアまでの数」：たね 12×2組（A＝ふつう・B＝SEEDOFF=777。tools/bot.js と 同じ たね） */
var SEEDSETS = [0, 777];
function greedyNeed(def0, n, N) {
  var bot = require('./bot.js'), need = [];
  SEEDSETS.forEach(function (off) {
    for (var s = 0; s < N; s++) {
      var d = clone(def0); d.limit = 40;
      var r = bot.play(d, 9001 + s * 15485863 + (n - 1) * 7 + off, 'greedy', 40);
      need.push(r.over === 'clear' ? r.shots : 99);
    }
  });
  return need;   // さいしょの N こ＝A・あとの N こ＝B
}
function design(n, seedOff) {
  var F = FR[n]; if (!F) throw new Error('frame ' + n);
  var rand = S.rng(n * 1009 + (seedOff || 0)), cands = [], tgt = hitsTarget(n, F.cut), tries = 0, t0 = Date.now();
  while (cands.length < (F.cands || 14) && tries < (F.tries || 6000)) {
    tries++;
    var a = attempt(F, rand); if (!a) continue;
    var cells = [];
    a.comp = comp(a.def, a.i, a.j, 1200, cells);
    // まどの まんなかの マスを おてほんに
    var ci = 0, cj = 0; cells.forEach(function (c) { var di = c[0] - a.i; if (di > 360) di -= 720; if (di < -360) di += 720; ci += di; cj += c[1]; });
    ci = a.i + ci / cells.length; cj /= cells.length;
    var bc = null, bd = 1e9; cells.forEach(function (c) { var di = c[0] - ci; if (di > 360) di -= 720; if (di < -360) di += 720; var d = di * di + (c[1] - cj) * (c[1] - cj) * 4; if (d < bd) { bd = d; bc = c; } });
    a.i = bc[0]; a.j = bc[1];
    if (a.comp >= 8 && robust(a.def, cells, 100) < 0.6) continue;
    if (a.comp < 8) continue;
    a.est = Math.max(a.comp, estCount(a.def));
    a.score = Math.abs(Math.log(a.est / tgt));
    cands.push(a);
  }
  cands.sort(function (x, y) { return x.score - y.score; });
  var want = F.want != null ? F.want : rateTarget(n, F.cut), done = [], N = 12, tried = 0;
  /* greedy で 打てる数を決め、めあてに 近い じゅんに まど（ぜんぶの マス）を はかる。
     まど 8マス以上・まどの中 6割以上 の さいしょの ものを えらぶ */
  for (var c = 0; c < Math.min(cands.length, F.ncheck || 6); c++) {
    var a2 = cands[c];
    a2.raw = greedyNeed(a2.def, n, N); a2.need = a2.raw.slice().sort(function (x, y) { return x - y; });
    var M = a2.need.length, L = 2;
    while (L <= 8 && a2.need.filter(function (v) { return v <= L; }).length / M < want - 0.04) L++;
    if (L > 8) { a2.bad = 'greedy'; continue; }
    // めあてに より 近い 方（1つ 少ない数も くらべる）
    var rL = function (l) { return a2.need.filter(function (v) { return v <= l; }).length / M; };
    if (L > 2 && Math.abs(rL(L - 1) - want) < Math.abs(rL(L) - want)) L--;
    a2.limit = L; a2.rate = rL(L); a2.err = Math.abs(a2.rate - want);
    done.push(a2);
    if (a2.err <= 0.05) {
      tried++;
      var w0 = winOf(a2); if (w0) return save(n, F, a2, w0, want, tries, cands.length, t0);
    }
  }
  done.sort(function (x, y) { return x.err - y.err; });
  for (c = 0; c < done.length; c++) {
    if (done[c].err <= 0.05 || done[c].win0) continue;
    var w1 = winOf(done[c]); if (w1) return save(n, F, done[c], w1, want, tries, cands.length, t0);
  }
  return { n: n, fail: true, tries: tries, ncands: cands.length, comps: cands.map(function (x) { return x.comp + '/' + x.est + (x.bad ? '!' : '') + (x.need ? '[' + x.need.join(',') + ']' : '') + (x.win0 ? '<' + x.win0 + '>' : ''); }) };
}
function winOf(a) {
  var def = a.def; def.limit = a.limit;
  var full = fullCount(def), bw = bestWindow(full.cells, def), rb = robust(def, bw.cells, 300);
  a.win0 = bw.size + '/' + Math.round(rb * 100) + '%';
  if (bw.size < 8 || rb < 0.6) return null;
  return { full: full, bw: bw, rb: rb };
}
function save(n, F, a2, w, want, tries, nc, t0) {
  var def = a2.def, bw = w.bw;
  var out = { n: n, def: def, solution: bw.solution, win: bw.size, angW: bw.angW, robust: w.rb, comp: a2.comp, hits: w.full.hits, need: a2.need, est: a2.est, limit: a2.limit, rate: a2.rate, rateA: a2.raw.slice(0, 12).filter(function (v) { return v <= a2.limit; }).length / 12, rateB: a2.raw.slice(12).filter(function (v) { return v <= a2.limit; }).length / 12, want: want, tries: tries, ncands: nc, sec: (Date.now() - t0) / 1000 };
  if (F.tip) out.tip = F.tip;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, n + '.json'), JSON.stringify(out));
  return out;
}
/* js/stages2.js を 作る */
function build() {
  var lines = [], names = fs.readdirSync(OUT).filter(function (f) { return /^\d+\.json$/.test(f); }).map(function (f) { return +f.split('.')[0]; }).sort(function (a, b) { return a - b; });
  names.forEach(function (n) {
    var o = JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8')), d = o.def, keys = ['pad', 'stars', 'targets', 'flag', 'sw', 'gates', 'blocks', 'breaks', 'pads', 'holes', 'movers', 'fans'], parts = [];
    keys.forEach(function (k) { if (d[k] != null && !(Array.isArray(d[k]) && !d[k].length)) parts.push(k + ': ' + JSON.stringify(d[k]).replace(/,/g, ', ')); });
    parts.push('solution: ' + JSON.stringify(o.solution));
    var g = JSON.stringify(d.goal);
    lines.push('    /* ' + n + (FR[n].cut ? '（区切り）' : '') + (o.fable ? '【作り直し】' + o.nb + '回 はね返る・' : '') + (o.regimmick ? '【しかけ直しの 案】' + o.nb + '回 はね返る・' : '') + ' 1発クリア ' + o.hits + 'マス・いちばん大きい まど ' + o.win + 'マス（向き ' + o.angW + '°） */ st(' + g + ', ' + d.limit + ', { ' + parts.join(', ') + ' }' + (o.tip ? ', ' + JSON.stringify(o.tip) : '') + ')');
  });
  var src = fs.readFileSync(path.join(root, 'js/stages2.js'), 'utf8');
  src = src.replace(/(\/\* GEN-START \*\/)[\s\S]*?(\n\s*\/\* GEN-END \*\/)/, function (m, a, b) { return a + '\n' + lines.join(',\n') + b; });
  var redo = names.filter(function (n) { return JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8')).fable; });
  src = src.replace(/T\.REDO = \{[^}]*\};(\s*\/\/ GEN-REDO)/, function (m, b) { return 'T.REDO = { v: 1, list: ' + JSON.stringify(redo).replace(/,/g, ', ') + ' };' + b; });
  // しかけ直しの 案（改善 2612・tools/improve/regimmick.js）：★の とり直しは しない（T.REDO に 入れない）
  var prop = names.filter(function (n) { return JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8')).regimmick; });
  src = src.replace(/T\.PROPOSAL = \{[^}]*\};(\s*\/\/ GEN-PROPOSAL)/, function (m, b) { return 'T.PROPOSAL = { list: ' + JSON.stringify(prop).replace(/,/g, ', ') + ' };' + b; });
  fs.writeFileSync(path.join(root, 'js/stages2.js'), src);
  console.log('stages2.js: ' + names.length + ' ステージ（' + names[0] + '〜' + names[names.length - 1] + '）');
}
module.exports = { WHY: WHY, attempt: attempt, trace: trace, clears: clears, comp: comp, fullCount: fullCount, design: design };
if (require.main === module) {
  if (process.argv[2] === 'build') { build(); return; }
  if (process.argv[2] === 'window') {   // できた ステージの まどを はかり直す
    for (var m = +process.argv[3]; m <= +(process.argv[4] || process.argv[3]); m++) {
      var fn = path.join(OUT, m + '.json'); if (!fs.existsSync(fn)) continue;
      var o2 = JSON.parse(fs.readFileSync(fn, 'utf8')), fc = fullCount(o2.def), b2 = bestWindow(fc.cells, o2.def);
      o2.hits = fc.hits; o2.win = b2.size; o2.angW = b2.angW; o2.solution = b2.solution; o2.robust = robust(o2.def, b2.cells, 300);
      fs.writeFileSync(fn, JSON.stringify(o2));
      console.log(m + ' hits ' + o2.hits + ' win ' + o2.win + ' angW ' + o2.angW + '° robust ' + Math.round(o2.robust * 100) + '%');
    }
    return;
  }
  var from = +process.argv[2], to = +(process.argv[3] || from), off = +(process.argv[4] || 0);
  for (var n = from; n <= to; n++) {
    var o = design(n, off);
    if (process.env.WHY) console.log(JSON.stringify(WHY));
    if (o.fail) console.log(n + ' NG  tries ' + o.tries + ' cands ' + o.ncands + ' ' + o.comps.join(' '));
    else console.log(n + ' OK  comp ' + o.comp + ' hits ' + o.hits + ' win ' + o.win + ' robust ' + Math.round(o.robust * 100) + '% limit ' + o.limit + ' rate ' + Math.round(o.rate * 100) + '% A/B ' + Math.round(o.rateA * 100) + '/' + Math.round(o.rateB * 100) + ' (want ' + Math.round(o.want * 100) + ')  need ' + o.need.join(',') + '  tries ' + o.tries + ' ' + o.sec.toFixed(0) + 's');
  }
}
