/* ひっぱりキュッポ：点検の まとめ docs/stages-audit.md を 作る（node tools/audit-report.js）
   tools/audit/before/NN.json＝見直し前・tools/audit/NN.json＝いま（作り直した ステージは 測り直す）・tools/out/NN.json＝せっけいの 記録 */
'use strict';
var fs = require('fs'), path = require('path'), A = path.join(__dirname, 'audit'), O = path.join(__dirname, 'out');
function rd(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
var notes = rd(path.join(__dirname, 'redo-notes.json')) || {};
function goalS(g) { return g.combo ? 'コンボ' + g.combo : [g.stars ? '★' : '', g.targets ? 'まと' : '', g.flag ? '旗' : ''].filter(Boolean).join('＋'); }
var KN = { pads: 'ぽよん', breaks: 'われる箱', holes: 'あな', gates: 'とびら', movers: 'うごく箱', fans: 'かぜ' };
function flags(o) {
  var f = [];
  if (!o || !o.win) return ['1発 なし'];
  if (o.straightWin >= 8) f.push('まっすぐ');
  else if (o.straightWin >= 2 || o.winNb <= 1) f.push('まっすぐ気味');
  if (o.short2Win >= 20 && o.straightWin < 8) f.push('短い');
  var gk = o.kinds.filter(function (k) { return k !== 'holes' && k !== 'gates'; });
  if (o.bareSame >= 0.9 && gk.length) f.push('しかけ無関係');
  if (o.win < 12) f.push('まど細い');
  if (o.robust < 0.6) f.push('まどの中 <60%');
  return f;
}
function row(n, o) {
  if (!o || !o.win) return '| ' + n + ' | ' + (o ? goalS(o.goal) : '') + ' | ' + (o ? o.limit : '') + ' | 0 | – | – | – | – | – | – | – | 1発では そろわない |';
  var use = Object.keys(o.use || {}).map(function (k) { return KN[k] + Math.round(o.use[k] * 100); }).join(' ');
  return '| ' + n + ' | ' + goalS(o.goal) + ' | ' + o.limit + ' | ' + o.hits + ' | ' + o.win + ' | ' + Math.round(o.robust * 100) + '% | ' + o.winNb + ' | ' + o.winT + ' | ' + o.straightWin + ' | ' + Math.round(o.bareSame * 100) + '% | ' + (use || '–') + ' | ' + flags(o).join('・') + ' |';
}
var HEAD = '| № | お題 | 打数 | 1発マス | まど | まど内 | はね返り | 秒 | まっすぐ窓 | しかけ抜きでも | しかけ使用% | 気になる点 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
var B = [], N = [], redo = [], prop = [];
for (var n = 1; n <= 100; n++) { B[n] = rd(path.join(A, 'before', n + '.json')); N[n] = rd(path.join(A, n + '.json')); var o = rd(path.join(O, n + '.json')); if (o && o.fable) redo.push(n); if (o && o.regimmick) prop.push(n); }
var md = [];
md.push('# ステージの 点検（Fable の 見直し）\n');
md.push('ステージ 1〜100 を `tools/audit.js`（`tools/lab.js`）で 測った 記録と、作り直した ステージの 一覧。\n');
md.push('## はかり方\n');
md.push('- スタート台から 向き 720（0.5°きざみ）× 強さ 20 ＝ 14,400 マスを ぶれなしで 1発ずつ 打つ（ゲームと 同じ 計算）。');
md.push('- **1発マス**＝1発で お題が そろう マスの 数。**まど**＝となり合う マスの いちばん 大きい かたまり（指で ねらえる はば）。**まど内**＝まどの 中を マスの あいだも ふくめて 打った ときに そろう わりあい。');
md.push('- **はね返り**・**秒**＝まどの 中の 1発が そろう までに かべ・箱・ぽよん台に 当たる 回数（まとに 当たる 1回目は 数えない）と 時間の まんなかの 値。');
md.push('- **まっすぐ窓**＝はね返り 0〜1回で そろう マスの いちばん 大きい かたまり。8 以上なら「ねらって まっすぐ 打つだけ」で クリアできる。');
md.push('- **しかけ抜きでも**＝ぽよん台・あな・うごく箱・かぜ・われる箱を ぬいた へやで、同じ 1発が そろう わりあい。90% 以上は しかけが 1発の 道に 関係して いない。');
md.push('- **しかけ使用%**＝1発マスの うち、そろう 前に その しかけに さわった わりあい。');
md.push('- 打数（打てる数）と greedy の クリア率は `tools/out/NN.json`。\n');
var cnt = function (f) { var c = []; for (var n = 31; n <= 100; n++) if (B[n] && flags(B[n]).indexOf(f) >= 0) c.push(n); return c; };
md.push('## 見直し前の まとめ（31〜100）\n');
md.push('- **まっすぐ**（まっすぐ窓 8マス以上）：' + cnt('まっすぐ').join('・'));
md.push('- **まっすぐ気味**（まっすぐの マスが 少し ある／まどの 道が はね返り 1回 以下）：' + cnt('まっすぐ気味').join('・'));
md.push('- **短い**（はね返り 2回 以下の まどが 20マス以上）：' + cnt('短い').join('・'));
md.push('- **しかけ無関係**（しかけを ぬいても 同じ 1発で そろう）：' + cnt('しかけ無関係').join('・'));
md.push('- **まど細い**（12マス 未満）：' + cnt('まど細い').join('・'));
md.push('- **まどの中 60% 未満**：' + (cnt('まどの中 <60%').join('・') || 'なし'));
var d = rd(path.join(A, 'before', 'dups.json')) || [];
md.push('- **そっくり**（かべ・しかけの 置き方が 55% 以上 重なる 組）：' + d.map(function (x) { return x[0] + '–' + x[1] + '（' + Math.round(x[2] * 100) + '%）'; }).join('・'));
md.push('- **同じ 型の くり返し**：「上に 横いっぱいの とびら＋その おくに 旗」が 40・54・63・70・78・80・84・90・93・98・100、「かどの 小部屋を とびらで とじる」が 35・42・48・50・65・68・75・88、「横いっぱいの われる箱」が 32・38・43・73・85。');
md.push('- **原因**：31〜100 は「わく（かべ・しかけ）を 手で 書き、でたらめな 1発の 道に そって ★・まとを 置く」作り方。道の 長さや はね返りの 数に 下限が なく、まとは 当たると 道が ずれる ので 1本目の 直線に ならびやすかった（まっすぐの 11 ステージ中 8つが まとの お題）。');
md.push('- **難しさの 流れ**：greedy の クリア率は 31 の 75〜100% から 100 の 38% へ なだらかに 下がって いて 大きな 段差は なし。ただし 85・95（旗だけ・まっすぐ窓 180マス）と 92（1発マス 1609）は 終盤なのに とても かんたん だった。');
md.push('- **区切り**（40・50・…・100）：どれも 1発で そろい まど 9〜20マス。100 は いちばん 大きい まどが「はね返り 1回・1.5秒」で、80 と へやの 形が 63% 同じ。70・90 は しかけを ぬいても 同じ 道で そろう（しかけは かざり）。\n');
md.push('## 見直し前の 表（31〜100）\n');
md.push(HEAD + (function () { var r = []; for (var n = 31; n <= 100; n++) r.push(row(n, B[n])); return r.join('\n'); })() + '\n');
md.push('## 1〜30（かるく 点検・変更なし）\n');
md.push('1〜30 は 持ち主が 手で 遊んで 決めた ステージで、何発かで クリアする 作り（1発クリアは めあてに して いない）。データは 変えて いない。');
md.push('気づいた 点だけ：1・2・13 は まっすぐ 1発で そろう（入門なので 問題なし）。27 は 1発では そろわない、26・29・30 は 1発マスが 1〜3（＝ほぼ 何発か 使う 前提）。こわれて いる ステージは なし。\n');
md.push(HEAD + (function () { var r = []; for (var n = 1; n <= 30; n++) r.push(row(n, B[n])); return r.join('\n'); })() + '\n');
md.push('## 作り直した ステージ（' + redo.length + '）\n');
md.push('作り方（`tools/redo.js`＋`tools/frames2.js`）：へやの わくを 手で 書き直し、1発の 道は「' + '決めた 回数 以上 はね返ってから そろう」「★・まと・スイッチ・旗は べつべつの はね返りの 間に 置く」「はね返り 0〜1回で そろう 1発が 全マスで 0」「need の しかけを そろう前に 使う」「まど 8マス以上・まど内 66% 以上」を みたす ものだけ 採用。番号・お題の 種類・区切りは そのまま。\n');
md.push('| № | 前（まど／はね返り／まっすぐ窓） | 後（まど／まど内／はね返り／秒／まっすぐ） | 打数 前→後 | どう 変えたか |\n|---|---|---|---|---|');
redo.forEach(function (n) {
  var b = B[n], a = N[n], o = rd(path.join(O, n + '.json'));
  md.push('| ' + n + ' | ' + (b ? b.win + '／' + b.winNb + '／' + b.straightWin : '') + ' | ' + (a ? a.win + '／' + Math.round(a.robust * 100) + '%／' + a.winNb + '／' + a.winT + '／' + a.straightWin : o.win + '／' + Math.round(o.robust * 100) + '%／' + o.nb + '／' + o.t + '／0') + ' | ' + (b ? b.limit : '') + '→' + o.limit + ' | ' + (notes[n] || '') + ' |');
});
md.push('');
md.push('## 見直し後の 表（作り直した ステージ）\n');
md.push(HEAD + redo.map(function (n) { return row(n, N[n]); }).join('\n') + '\n');
if (prop.length) {
  var useS = function (o) { return Object.keys(o.use || {}).map(function (k) { return KN[k] + Math.round(o.use[k] * 100); }).join(' ') || '–'; };
  md.push('## しかけ直しの 案（改善 2612・持ち主の 承認まち・' + prop.length + '）\n');
  md.push('「しかけ無関係」（しかけを ぬいても 同じ 1発で そろう）だった ステージを、**1発の 道が かならず しかけを 使う** ように 置き直した 案。まず ' + prop.join('・') + ' の ' + prop.length + 'つ だけ。');
  md.push('作り方（`tools/improve/regimmick.js`＋`tools/frames2.js`）：`tools/redo.js` の 条件に くわえて「ねらえる まど（となり合う 8マス以上）は **どれも** しかけを 使う（90% 以上）」「えらんだ まどは しかけを ぬいた へやでは そろわない（10% 以下）」を みたす ものだけ 採用。');
  md.push('番号・お題の 種類・しかけの 種類は そのまま。**★の 記録は さわらない**（`T.REDO` に 入れて いない＝とり直しに しない）。確かめは `tests/test_improve.py` の 3。\n');
  md.push('| № | 前（まど／しかけ抜きでも／しかけ使用%） | 後（まど／まど内／はね返り／秒／しかけ抜きでも／しかけ使用%） | 打数 前→後 | どう 変えたか |\n|---|---|---|---|---|');
  prop.forEach(function (n) {
    var b = B[n], a = N[n], o = rd(path.join(O, n + '.json'));
    md.push('| ' + n + ' | ' + b.win + '／' + Math.round(b.bareSame * 100) + '%／' + useS(b) + ' | ' + a.win + '／' + Math.round(a.robust * 100) + '%／' + a.winNb + '／' + a.winT + '／' + Math.round(a.bareSame * 100) + '%／' + useS(a) + ' | ' + b.limit + '→' + o.limit + ' | ' + (notes[n] || '') + ' |');
  });
  md.push('');
  md.push(HEAD + prop.map(function (n) { return row(n, N[n]); }).join('\n') + '\n');
  md.push('**承認されたら つづけて 直せる ステージ**（しかけ無関係の のこり）：');
  md.push('- かぜ・うごく箱（道が はっきり 変わるので 直しやすい）：60・65・70・90（60・70・90 は 区切り）、作り直し ずみで まだ 無関係の 88。');
  md.push('- ぽよん台（丸いので ずれが 広がり、まどは 細めに なる）：40・46・49・56・72、作り直し ずみの 74。');
  md.push('- われる箱だけ（わって 通る だけでは「ぬいても 同じ 道」に なる。箱の むこうで 速さが 7割に なる ことを 使う 置き方を 考える 必要あり）：44・78、作り直し ずみの 32・58・85・92・95。\n');
}
var left = []; for (n = 31; n <= 100; n++) if (redo.indexOf(n) < 0 && prop.indexOf(n) < 0 && B[n]) { var f = flags(B[n]); if (f.length) left.push(n + '（' + f.join('・') + '）'); }
md.push('## まだ 手を 入れて いない 気になる ステージ\n');
md.push(left.join('、') + '\n');
md.push('「まど細い」は きじゅん（8マス以上・60% 以上）は みたして いる。「しかけ無関係」は 1発の 道だけの 話で、何発か 使う 遊び方では しかけ（とくに あな）は きいて いる。');
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'stages-audit.md'), md.join('\n') + '\n');
console.log('docs/stages-audit.md  作り直し ' + redo.length + '：' + redo.join(','));
