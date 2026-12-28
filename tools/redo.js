/* ひっぱりキュッポ：ステージの 作り直し（Fable の 見直し）。node tools/redo.js 番号 [たね] [候補の数]
   わく は tools/frames2.js（手で 書く）。design.js との ちがい：
   ・1発の みちすじは かべ・箱・ぽよん台に minNb 回 以上 はね返ってから そろう（長く すべる・たくさん はね返る）
   ・★・まと・スイッチ・旗は 1つずつ べつの「はね返りの 間」に 置く（1本の 直線に ならばない）
   ・「まっすぐ」（はね返り 0〜1回で そろう 1発）が 1マスも ない ことを 全マスで たしかめる
   ・しかけ（need）は そろう前に かならず 使い、しかけを ぬくと 同じ 1発では そろわない
   ・まど 8マス以上・まどの中 60% 以上。打てる数は greedy（ぶれあり）で 決める（design.js と 同じ めあて）
   結果は tools/out/NN.json（node tools/design.js build で js/stages2.js へ）。 */
'use strict';
var L = require('./lab.js'), fs = require('fs'), path = require('path');
var S = L.S, DT = L.DT, NA = L.NA, NP = L.NP, clone = L.clone;
var FR = require('./frames2.js'), OUT = path.join(__dirname, 'out');

function cleanDef(f) {
  var d = {};
  ['goal', 'limit', 'pad', 'stars', 'targets', 'flag', 'blocks', 'breaks', 'gates', 'pads', 'holes', 'sw', 'movers', 'fans'].forEach(function (k) { if (f[k] != null) d[k] = clone(f[k]); });
  d.stars = d.stars || []; d.targets = d.targets || []; d.limit = d.limit || 9;
  return d;
}
/* みちすじ：点ごとに [t, x, y, vx, vy, leg]（leg＝それまでの はね返りの数） */
function trace(def, ang, pow) {
  var b = L.base(def), c = b.clone(); c.probe = true;
  var padN = 0, fell = false, ev = {}, t = 0;
  c.ev = { pad: function () { padN++; if (ev.pad == null) ev.pad = t; }, brk: function () { if (ev.brk == null) ev.brk = t; }, sw: function () { if (ev.sw == null) ev.sw = t; }, fall: function () { fell = true; } };
  c.shoot(ang, pow);
  var n = 0, k = c.k, pts = [], tg = {}, legT = [0];
  while ((k.moving || k.fall) && n < 2400) {
    var nb0 = c._nb + padN, th0 = c.targetsHit;
    c.step(DT); n++; t = n * DT;
    if (fell || k.fall) { fell = true; break; }
    if (c._mv && ev.mover == null) ev.mover = t;
    for (var i = 0; i < c.fans.length; i++) if (S.inFan(c.fans[i], k.x, k.y)) { ev.fanT = (ev.fanT || 0) + DT; if (ev.fanT > 0.1 && ev.fan == null) ev.fan = t; }
    var leg = c._nb + padN - c.targetsHit;
    if (c._nb + padN - (c.targetsHit - th0) > nb0) legT.push(t);
    c.targets.forEach(function (q, i2) { if (q.hit && tg[i2] == null) tg[i2] = t; });
    pts.push([t, k.x, k.y, k.vx, k.vy, legT.length - 1]);
  }
  return { pts: pts, ev: ev, fell: fell, tEnd: t, tg: tg, legT: legT, done: c.goalDone() };
}
function rectDist(x, y, r) { var cx = Math.max(r[0], Math.min(x, r[0] + r[2])), cy = Math.max(r[1], Math.min(y, r[1] + r[3])); return Math.hypot(x - cx, y - cy); }
function inRect(x, y, r, pad) { pad = pad || 0; return x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad; }
function valid(x, y, def, gates, placed, kind, sep) {
  if (x < 32 || x > 328 || y < 32 || y > 528) return false;
  var rs = [].concat(def.blocks || [], def.breaks || [], gates || []), i;
  for (i = 0; i < rs.length; i++) if (rectDist(x, y, rs[i]) < 22) return false;
  var mv = def.movers || [];
  for (i = 0; i < mv.length; i++) { var m = mv[i], ax = Math.abs(m[4]), ay = Math.abs(m[5]); if (rectDist(x, y, [m[0] - ax, m[1] - ay, m[2] + 2 * ax, m[3] + 2 * ay]) < 20) return false; }
  var hs = def.holes || [];
  for (i = 0; i < hs.length; i++) if (Math.hypot(x - hs[i][0], y - hs[i][1]) < hs[i][2] + 24) return false;
  var ps = def.pads || [];
  for (i = 0; i < ps.length; i++) if (Math.hypot(x - ps[i][0], y - ps[i][1]) < ps[i][2] + 26) return false;
  if (Math.hypot(x - def.pad[0], y - def.pad[1]) < 70) return false;
  for (i = 0; i < placed.length; i++) if (Math.hypot(x - placed[i][0], y - placed[i][1]) < (sep || 56)) return false;
  if (kind === 'flag') { if (y < 64) return false; for (i = 0; i < rs.length; i++) if (rectDist(x, y - 28, rs[i]) < 16) return false; }
  return true;
}
function minLenOf(F) { var m = F.minNb || 4; return F.minLen || (m <= 3 ? 900 : m === 4 ? 1100 : 1300); }
var WHY = {};
function fail(k) { WHY[k] = (WHY[k] || 0) + 1; return null; }
function attempt(F, rand) {
  var base = cleanDef(F), gated = !!(F.gates && F.gates.length), gates = gated ? F.gates : [];
  var open = clone(base); if (gated) delete open.gates;
  open.stars = []; open.targets = []; delete open.flag; open.sw = [];
  var pmin = F.pmin || 11, i = Math.floor(rand() * NA), j = pmin + Math.floor(rand() * (NP - pmin + 1));
  if (F.aim) { i = Math.round((F.aim[0] + (rand() * 2 - 1) * F.aim[1]) / 360 * NA + NA) % NA; }
  var ang = L.angOf(i), pow = L.powOf(j), minNb = F.minNb || 4;
  var tr = trace(open, ang, pow);
  if (tr.fell) return fail('fell');
  if (tr.legT.length - 1 < minNb + 1) return fail('fewB');
  var need = F.need || [], tNeed = 0, q;
  for (q = 0; q < need.length; q++) { if (need[q] === 'sw') continue; var e = tr.ev[need[q]]; if (e == null) return fail('need-' + need[q]); tNeed = Math.max(tNeed, e); }
  var tGate = null;
  if (gated) {
    for (q = 0; q < tr.pts.length && tGate == null; q++) for (var g = 0; g < gates.length; g++) if (inRect(tr.pts[q][1], tr.pts[q][2], gates[g], S.R - 1)) { tGate = tr.pts[q][0]; break; }
    if (tGate == null || tGate < (F.gateMinT || 0.5)) return fail('gate');
  }
  var zone = F.zone, tZone = null;
  if (zone) { for (q = 0; q < tr.pts.length; q++) if (inRect(tr.pts[q][1], tr.pts[q][2], zone) && (tGate == null || tr.pts[q][0] > tGate)) { tZone = tr.pts[q][0]; break; } if (tZone == null) return fail('zone'); }
  var kinds = [], k;
  for (k = 0; k < (F.n || 0); k++) kinds.push('star');
  for (k = 0; k < (F.nt || 0); k++) kinds.push('target');
  for (k = kinds.length - 1; k > 0; k--) { var r = Math.floor(rand() * (k + 1)), tmp = kinds[k]; kinds[k] = kinds[r]; kinds[r] = tmp; }
  if (F.tgLast) kinds.sort(function (p, q) { return (p === 'target') - (q === 'target'); });
  if (gated) kinds.unshift('sw');
  if (F.flag) kinds.push('flag');
  var zoneN = zone ? (F.zoneN || 1) : 0, def = clone(open), placed = [], prev = 0, prevLeg = F.firstLeg != null ? F.firstLeg - 1 : 1, K = kinds.length;
  var tMin = tr.legT[Math.min(tr.legT.length - 1, minNb)];   // さいごの 1つは minNb 回 はね返った あと
  var tCap = F.tMax || 6.5;
  for (k = 0; k < K; k++) {
    var kind = kinds[k], rem = K - k;
    // つぎの「はね返りの 間」から
    var near = (kind === 'target' && F.tgGap && k > 0 && kinds[k - 1] === 'target') ? F.tgGap : (kind === 'flag' && F.flagGap && k > 0) ? F.flagGap : 0;
    var lo = prev + 0.12, nl = prevLeg + 1;
    if (near) lo = prev + 0.07; else if (nl < tr.legT.length) lo = Math.max(lo, tr.legT[nl] + 0.03); else return fail('legs');
    var hi = Math.min(tr.tEnd - 0.08, tCap) - (rem - 1) * (F.tgGap ? 0.08 : 0.16);
    if (near) hi = Math.min(hi, prev + near);
    if (kind === 'target' && F.tgAfterNeed && !near) { lo = Math.max(prev + 0.07, tNeed + 0.04); hi = Math.min(hi, tNeed + F.tgAfterNeed); }
    if (kind === 'sw') { hi = Math.min(hi, tGate - 0.08); if (F.swMinLeg) lo = Math.max(lo, tr.legT[Math.min(tr.legT.length - 1, F.swMinLeg)] + 0.03); }
    if (k >= K - zoneN) lo = Math.max(lo, tZone + 0.02);
    if (k === K - 1) lo = Math.max(lo, tMin + 0.03, tNeed + 0.05, tGate != null ? tGate + 0.05 : 0);
    if (k === K - 1 && F.lastAfterNeed) hi = Math.min(hi, tNeed + F.lastAfterNeed);   // さいごの 1つは しかけの すぐ あと（ぽよん台は ずれを 広げるので 近くに）
    if (hi <= lo) return fail('span');
    var t0 = lo + (hi - lo) * rand() * (rem === 1 ? Math.min(1, 0.8) : Math.min(1, 1.6 / rem)), got = null;
    for (var off = 0; off <= 0.5 && !got; off += 1 / 60) {
      for (var sg = -1; sg <= 1 && !got; sg += 2) {
        var t = t0 + sg * off; if (t < lo || t > hi) continue;
        var p = tr.pts[Math.max(0, Math.min(tr.pts.length - 1, Math.round(t / DT) - 1))], x = p[1], y = p[2];
        if (k >= K - zoneN && zone && !inRect(x, y, zone, -16)) continue;
        if (kind === 'sw' && F.swZone && !inRect(x, y, F.swZone, -14)) continue;
        if (kind === 'star' && F.starZone && !inRect(x, y, F.starZone, -14)) continue;
        if (kind === 'target') {
          var sp = Math.hypot(p[3], p[4]); if (sp < 250) continue;
          var side = rand() < 0.5 ? 1 : -1, nx = -p[4] / sp * side, ny = p[3] / sp * side, o2 = (F.tgOff || 10) + rand() * 8;
          x += nx * o2; y += ny * o2;
        }
        x = Math.round(x); y = Math.round(y);
        var fy = kind === 'flag' ? y + 10 : y;
        if (!valid(x, fy, def, gates, placed, kind, F.sep)) continue;
        got = [x, fy, t, p[5]];
      }
    }
    if (!got) return fail('place');
    placed.push([got[0], got[1]]);
    if (kind === 'star') def.stars.push([got[0], got[1]]);
    else if (kind === 'sw') def.sw.push([got[0], got[1], 0]);
    else if (kind === 'flag') def.flag = [got[0], got[1]];
    else {
      def.targets.push([got[0], got[1]]);
      var d2 = clone(def); d2.goal = { stars: 1 };   // まとに 当たった あとの みちすじ
      tr = trace(d2, ang, pow);
      var ht = tr.tg[def.targets.length - 1];
      if (tr.fell || ht == null || ht <= prev + 0.05) return fail('tg');
      got[2] = ht; got[3] = tr.pts[Math.max(0, Math.round(ht / DT) - 1)][5];
      tMin = tr.legT[Math.min(tr.legT.length - 1, minNb)];
      if (gated) { tGate = null; for (q = 0; q < tr.pts.length && tGate == null; q++) for (g = 0; g < gates.length; g++) if (tr.pts[q][0] > ht && inRect(tr.pts[q][1], tr.pts[q][2], gates[g], S.R - 1)) { tGate = tr.pts[q][0]; break; } if (tGate == null) tGate = 99; }
      if (zone) { tZone = null; for (q = 0; q < tr.pts.length; q++) if (tr.pts[q][0] > ht && inRect(tr.pts[q][1], tr.pts[q][2], zone)) { tZone = tr.pts[q][0]; break; } if (tZone == null) { if (k < K - 1) return fail('zone2'); tZone = 99; } }
    }
    prev = got[2]; prevLeg = got[3];
  }
  if (!def.sw.length) delete def.sw;
  var fin = clone(def); if (gated) fin.gates = clone(gates);
  fin.goal = clone(F.goal);
  var b = L.base(fin), res = L.shot(b, ang, pow);
  if (!res.ok) return fail('noclear');
  if (res.nb < minNb) return fail('nbDone');
  if (res.len < minLenOf(F)) return fail('short');
  for (q = 0; q < need.length; q++) {
    var nk = need[q], u = res.u;
    if ((nk === 'pad' && !u.pad) || (nk === 'brk' && !u.brk) || (nk === 'mover' && !u.mover) || (nk === 'fan' && u.fan < 0.1)) return fail('use-' + nk);
  }
  if (gated) { var ns = clone(fin); delete ns.sw; if (L.shot(L.base(ns), ang, pow).ok) return fail('gateFree'); }
  // しかけを ぬくと そろわない
  if (need.some(function (x) { return x !== 'brk'; })) { var bare = clone(fin); delete bare.pads; delete bare.movers; delete bare.fans; if (L.shot(L.base(bare), ang, pow).ok) return fail('bare'); }
  return { def: fin, i: i, j: j, res: res };
}
/* はね返り maxNb 回 までで そろう マスの 数（まっすぐ の 点検。maxNb を こえたら やめるので 速い） */
function shortCount(def, maxNb, step, pstep) {
  var b = L.base(def), n = 0, cells = [];
  for (var i = 0; i < NA; i += (step || 1)) for (var j = NP; j >= 1; j -= (pstep || 1)) {
    var c = b.clone(); c.probe = true; var pn = 0, fell = false;
    c.ev = { pad: function () { pn++; }, fall: function () { fell = true; } };
    c.shoot(L.angOf(i), L.powOf(j));
    var m = 0, k = c.k;
    while (k.moving && m < 2400) { c.step(DT); m++; if (fell || k.fall) break; if (c._nb + pn - c.targetsHit > maxNb) break; if (c.goalDone()) { n++; cells.push({ i: i, j: j }); break; } }
  }
  return { n: n, cells: cells };
}
function comp(b, i0, j0, cap) {
  var seen = {}, q = [[i0, j0]], cells = []; seen[i0 + ',' + j0] = 1;
  while (q.length && cells.length < cap) {
    var c = q.shift(), r = L.shot(b, L.angOf(c[0]), L.powOf(c[1])); if (!r.ok) continue;
    cells.push({ i: c[0], j: c[1], nb: r.nbw, t: r.t });
    for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
      var i = (c[0] + di + NA) % NA, j = c[1] + dj, key = i + ',' + j;
      if (j < 1 || j > NP || seen[key]) continue; seen[key] = 1; q.push([i, j]);
    }
  }
  return cells;
}
function rateTarget(n, cut) {
  if (n === 100) return 0.37;
  if (n >= 66) return 0.55 - (n - 66) / 33 * 0.12 - (cut ? 0.06 : 0);
  if (n === 65) return 0.55;
  return 0.85 - (n - 31) / 34 * 0.30 - (cut ? 0.08 : 0);
}
function winTarget(n, cut) { return cut ? 14 : n <= 45 ? 45 : n <= 65 ? 30 : n <= 85 ? 20 : 14; }
function greedyNeed(def0, n, N) {
  var bot = require('./bot.js'), need = [];
  [0, 777].forEach(function (off) {
    for (var s = 0; s < N; s++) {
      var d = clone(def0); d.limit = 40;
      var r = bot.play(d, 9001 + s * 15485863 + (n - 1) * 7 + off, 'greedy', 40);
      need.push(r.over === 'clear' ? r.shots : 99);
    }
  });
  return need;
}
function design(n, seedOff, want) {
  var F = FR[n]; if (!F) throw new Error('frame ' + n);
  var rand = S.rng(n * 7919 + (seedOff || 0) * 104729 + 5), cands = [], tries = 0, t0 = Date.now(), NC = want || F.cands || 8, maxTries = F.tries || 60000, tgt = winTarget(n, F.cut);
  while (cands.length < NC && tries < maxTries && Date.now() - t0 < (F.maxSec || 110) * 1000) {
    tries++;
    var a = attempt(F, rand); if (!a) continue;
    var b = L.base(a.def), cells = comp(b, a.i, a.j, 500);
    WHY.maxWin = Math.max(WHY.maxWin || 0, cells.length); WHY.w4 = (WHY.w4 || 0) + (cells.length >= 4 ? 1 : 0);
    if (cells.length < Math.max(8, F.minWin || 8)) { fail('win<' + Math.max(8, F.minWin || 8)); continue; }
    var rb = L.robust(a.def, cells, 60); if (rb < 0.62) { fail('robust'); continue; }
    // まっすぐ（はね返り 0〜1回）で そろう 1発が ない
    var s1 = shortCount(a.def, 1, 1, 6); if (s1.n > 0) { fail('straight'); continue; }
    a.cells = cells; a.win = cells.length; a.rb = rb; a.nb = L.med(cells.map(function (c) { return c.nb; }));
    // 点：まどが めあてに 近い・はね返りが 多い・まどの中が たしか
    a.score = -Math.abs(Math.log(a.win / tgt)) * 1.0 + Math.min(a.nb, 9) * 0.22 + rb * 0.8;
    cands.push(a);
    if (process.env.V) console.log('  cand win ' + a.win + ' rb ' + Math.round(rb * 100) + ' nb ' + a.nb + ' score ' + a.score.toFixed(2) + ' tries ' + tries);
  }
  cands.sort(function (x, y) { return y.score - x.score; });
  for (var ci = 0; ci < Math.min(cands.length, 5); ci++) {
    var c = cands[ci], def = c.def;
    var s1f = shortCount(def, 1, 1); if (s1f.n > 0) { fail('F-straight' + s1f.n); continue; }
    var g = L.grid(def), cs = L.comps(g.cells), best = null, rbB = 0;
    var mN = F.minNb || 4, mL = minLenOf(F) * 0.9, alt = false;
    for (var x = 0; x < cs.length && cs[x].length >= 8 && x < 6; x++) {
      var nbx = L.med(cs[x].map(function (q) { return q.nb; })), lnx = L.med(cs[x].map(function (q) { return q.len; }));
      if (nbx >= mN && lnx >= mL) { var r = L.robust(def, cs[x], 300, 78); if (r >= +(process.env.RB || 0.66)) { best = cs[x]; rbB = r; break; } }
      if (nbx < (F.altNb || 3) || lnx < (F.altLen || 700)) { alt = true; break; }   // もっと 大きい まどが 短い 道 → 見送り
    }
    if (alt) { fail('F-alt'); continue; }
    if (!best) { fail('F-robust'); continue; }
    var s2 = L.comps(g.cells.filter(function (q) { return q.nb <= 2; }));
    if (s2.length && s2[0].length >= 8 && (F.minNb || 4) > 3) { fail('F-short2'); continue; }
    var cen = L.center(best), sol = [L.angOf(cen.i), L.powOf(cen.j)];
    var want2 = F.want != null ? F.want : rateTarget(n, F.cut), N = 6, raw = greedyNeed(def, n, N), need = raw.slice().sort(function (p, q) { return p - q; }), M = need.length;
    var rL = function (l) { return need.filter(function (v) { return v <= l; }).length / M; }, Lm = 2;
    while (Lm <= 8 && rL(Lm) < want2 - 0.04) Lm++;
    if (Lm > 8) Lm = 8;
    if (Lm > 2 && Math.abs(rL(Lm - 1) - want2) < Math.abs(rL(Lm) - want2)) Lm--;
    def.limit = Lm;
    var sr = L.shot(L.base(def), sol[0], sol[1]);
    var out = { n: n, def: def, solution: sol, win: best.length, angW: L.angW(best), robust: rbB, hits: g.cells.length, need: need, limit: Lm, rate: rL(Lm), want: want2, nb: sr.nbw, t: +sr.t.toFixed(2), len: Math.round(sr.len), use: sr.u, short2: s2.length ? s2[0].length : 0, tries: tries, ncands: cands.length, sec: (Date.now() - t0) / 1000, fable: 1 };
    if (F.tip) out.tip = F.tip;
    return out;
  }
  return { n: n, fail: true, tries: tries, ncands: cands.length, why: WHY };
}
module.exports = { attempt: attempt, design: design, trace: trace, shortCount: shortCount, WHY: WHY };
if (require.main === module) {
  var n = +process.argv[2], off = +(process.argv[3] || 0), o = design(n, off, +(process.argv[4] || 0));
  if (o.fail) { console.log(n + ' NG tries ' + o.tries + ' cands ' + o.ncands + ' ' + JSON.stringify(o.why)); process.exit(1); }
  var dst = process.env.DRY ? path.join('/tmp/hk', n + '-' + off + '.json') : path.join(OUT, n + '.json');
  fs.writeFileSync(dst, JSON.stringify(o));
  console.log(n + ' OK win ' + o.win + ' (' + o.angW + '°) robust ' + Math.round(o.robust * 100) + '% hits ' + o.hits + ' nb ' + o.nb + ' t ' + o.t + ' len ' + o.len + ' short2 ' + o.short2 + ' limit ' + o.limit + ' rate ' + Math.round(o.rate * 100) + '% (want ' + Math.round(o.want * 100) + ') need ' + o.need.join(',') + ' tries ' + o.tries + ' cands ' + o.ncands + ' ' + o.sec.toFixed(0) + 's  why ' + JSON.stringify(WHY));
}
