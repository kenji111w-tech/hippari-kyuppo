/* ひっぱりキュッポ：画面・操作・記録 */
(function () {
  'use strict';
  var S = window.HippariSim, A = window.HippariArt, SND = window.HippariSound, STG = window.HippariStages, D = window.HippariDungeon;
  var $ = function (id) { return document.getElementById(id); };
  var K = window.KyuppoBrand = window.KyuppoBrand || {};
  var CALM_MQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;   // へらす うごき：ゆれ・とびだしを 止める
  function kyuSay(t, o) { try { var k = window.KyuppoBrand; if (k && k.say) k.say(t, o); } catch (e) {} }

  /* ---------- 記録（hippari. で始まるキーだけ） ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('hippari.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('hippari.' + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem('hippari.' + k); } catch (e) {} }
  };
  var settings = Object.assign({ mute: false, bgm: true, tutDone: false }, store.get('settings', {}));
  function saveSettings() { store.set('settings', settings); }
  function best() { return +store.get('best', 0) || 0; }
  function starsMap() { var m = store.get('stars', {}); return m && typeof m === 'object' ? m : {}; }
  function starsOf(n) { return +starsMap()[n] || 0; }
  function totalStars() { var m = starsMap(), t = 0; for (var k in m) t += +m[k] || 0; return t; }
  /* いちど ひらいた ステージは とじない：hippari.reach＝作り直しの 前に クリアして いた いちばん 先の 番号 */
  function reach() { return +store.get('reach', 0) || 0; }
  function unlocked(n) { return n === 1 || starsOf(n - 1) > 0 || starsOf(n) > 0 || n <= reach() + 1; }
  /* 作り直した ステージ（STG.REDO＝{v, list}）：その ステージの ★だけ とり直しに する（1回だけ）。
     前の ★は hippari.stars.old<v> に しまう（消さない）。ほかの ステージ・ダンジョン・設定は さわらない。
     hippari.stagesNews＝まだ 見せて いない おしらせ（番号の ならび）・hippari.redo＝作り直しの あと まだ クリアして いない 番号 */
  (function migrateStages() {
    var R = STG.REDO; if (!R || !R.v || !R.list) return;
    try {
      if ((+store.get('stagesRev', 0) || 0) >= R.v) return;
      var raw = localStorage.getItem('hippari.stars'), m = starsMap(), old = {}, hit = [], top = 0, k;
      for (k in m) if (+m[k] > 0 && +k > top) top = +k;
      R.list.forEach(function (n) { if (+m[n] > 0) { old[n] = +m[n]; hit.push(n); delete m[n]; } });
      if (hit.length) {
        store.set('stars.old' + R.v, { at: jstDateSafe(), stars: old });
        if (localStorage.getItem('hippari.stars.old' + R.v) == null) return;   // しまえなかったら なにも しない（つぎの 起動で もう一度）
        if (top > reach()) store.set('reach', top);
        store.set('stars', m);
        store.set('redo', hit);
        store.set('stagesNews', hit);
      }
      store.set('stagesRev', R.v);
    } catch (e) {}
  })();
  function jstDateSafe() { try { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); } catch (e) { return ''; } }
  function redoList() { var a = store.get('redo', []); return Array.isArray(a) ? a : []; }
  function stagesNews() { var a = store.get('stagesNews', null); return Array.isArray(a) && a.length ? a : null; }
  function nextStage() { for (var n = 1; n <= STG.COUNT; n++) if (!starsOf(n)) return n; return STG.COUNT; }

  function jstDate(now) { return new Date((now == null ? Date.now() : now) + 9 * 3600e3).toISOString().slice(0, 10); }
  function dailySeed(date) { return S.hashStr('hippari-kyuppo-daily-' + date); }
  function dailyRec() { var r = store.get('daily', null); return r && r.date === jstDate() ? r : null; }
  /* ダンジョン：hippari.dg（{acorns, best:{floor,score}, runs}）・hippari.dg.run（フロアの はじめの 自動セーブ）。
     エンドレスの hippari.best は 消さずに のこす（表示は しない・持ち主の 決定 ①） */
  function dgMeta() { var m = store.get('dg', null); m = m && typeof m === 'object' ? m : {}; return { acorns: +m.acorns || 0, best: m.best && m.best.floor ? m.best : { floor: 0, score: 0 }, runs: +m.runs || 0 }; }
  function dgRun() { var r = store.get('dg.run', null); return r && r.v === 1 && r.seed && r.floor >= 1 && r.hearts > 0 ? r : null; }
  /* 今日のダンジョン（まとまり 5）：日本時間の 日付の たね・1日1回（はじめた 時点で 今日の分）・とじても つづきから（今日の うち）。
     hippari.dg.daily＝今日の 記録 {date, started, done, floor, score}・hippari.dg.drun＝フロアの はじめの 自動セーブ。
     いまの「今日の1回」（エンドレス）の hippari.daily は さわらない */
  function dgDailySeed(date) { return S.hashStr('hippari-kyuppo-dungeon-' + date); }
  function dgDailyRec() { var r = store.get('dg.daily', null); return r && r.date === jstDate() ? r : null; }
  function dgDailyRun() { var r = store.get('dg.drun', null); return r && r.v === 1 && r.daily && r.date === jstDate() && r.seed && r.floor >= 1 && r.hearts > 0 ? r : null; }
  var UNLOCKS = [30, 80, 150];   // ちからの 解放の ねだん（spec 6.2・解放 そのものは のちの 版）

  /* ---------- 画面 ---------- */
  var scr = { title: $('scr-title'), select: $('scr-select'), dgn: $('scr-dgn'), play: $('scr-play'), result: $('scr-result'), dres: $('scr-dres') };
  var cur = 'title';
  function show(name) {
    for (var k in scr) scr[k].hidden = k !== name;
    cur = name;
    if (quitOpen) closeQuit();
    if (listOpen) closePows();
    try { if (K.setPlaying) K.setPlaying(name === 'play'); } catch (e) {}
    if (name === 'play') fit();
    if (name === 'title') { fitHero(); refreshTitle(); }
    if (name === 'select') renderSelect();
    if (name === 'dgn') renderGate();
    bgmSync();
  }

  /* ---------- 音 ---------- */
  function applyMute() {
    SND.setMuted(settings.mute);
    $('btn-sound').textContent = settings.mute ? '音 オフ' : '音 オン';
    $('btn-sound').setAttribute('aria-pressed', String(!settings.mute));
    $('btn-sound2').textContent = settings.mute ? '消音' : '音';
    $('btn-sound2').classList.toggle('off', settings.mute);
    bgmSync();
  }
  function toggleMute() { settings.mute = !settings.mute; saveSettings(); applyMute(); if (!settings.mute) SND.tap(); }
  $('btn-sound').onclick = toggleMute;
  $('btn-sound2').onclick = toggleMute;

  /* ---------- 音楽（BGM）：FM 音源の オリジナル 4曲（js/fm-songs.js を js/kyu-fm.js で 書き出して 切れ目なく ループ） ----------
     門（ダンジョンの 入口）と ダンジョンの フロア＝探索の曲、ボスが 生きている フロア＝ボス戦の曲、ほかの 画面は 音楽なし。
     「音 オフ」（ぜんぶ 消す）でも「BGM オフ」でも 鳴らない。たしかめ・ちからの 一覧を 開いている 間は 小さく */
  /* OfflineAudioContext で 1回だけ 書き出す（読みこみの あと 空いた 時間に。音は 最初の タップの あと）。画面が 変わると 前の 曲を 0.5 秒で 消してから 次の 曲。
     タイトル・ステージえらび・結果＝「ぽよんと 発射台」（title）、ステージ・エンドレス・今日の1回＝「はねかえり 考えちゅう」（stage）、
     ダンジョン＝「どんぐり 洞窟 たんけん」（dungeon）、ボスの フロア＝「でっかい やつが きた」（boss）。書き出せない ブラウザは 前と 同じく 音楽なし */
  var MUS = window.KyuFM && window.KyuFM.supported && window.KYU_FM_SONGS ? window.KyuFM.create({
    songs: window.KYU_FM_SONGS, vol: 0.22, ctx: SND.ctx, dest: SND.bgmDest,
    prerender: ['title'], preload: { title: ['stage', 'dungeon'], dungeon: ['boss'], stage: ['title'] }
  }) : null;
  /* 音量（BGM・効果音。タイトルの つまみ・端末に 保存） */
  function volOf(k) { var v = settings[k]; return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, v)) : 100; }
  ['bgm', 'se'].forEach(function (k) {
    var el = $('vol-' + k), key = k + 'Vol';
    SND.setVol(k, volOf(key) / 100);
    if (!el) return;
    el.value = volOf(key);
    el.addEventListener('input', function () { settings[key] = Math.round(+el.value); saveSettings(); SND.setVol(k, settings[key] / 100); });
    el.addEventListener('change', function () { if (k === 'se') SND.tap(); });
  });
  function bgmPick() {
    if (cur === 'dgn') return 'dungeon';
    if (cur === 'title' || cur === 'select' || cur === 'result' || cur === 'dres') return 'title';
    if (cur === 'play' && mode !== 'dungeon') return 'stage';
    if (cur !== 'play' || mode !== 'dungeon' || !sim || sim.over) return null;
    return sim.kind === 'boss' && sim.boss && !sim.boss.dead && !sim.cleared ? 'boss' : 'dungeon';
  }
  function bgmSync() {
    if (!MUS) return;
    MUS.setEnabled(!settings.mute && settings.bgm !== false);
    MUS.setTrack(bgmPick());
    MUS.duck(!!(quitOpen || listOpen || nowMs() < fanfareT));
  }
  function applyBgm() {
    var on = settings.bgm !== false;
    $('btn-bgm').textContent = on ? 'BGM オン' : 'BGM オフ';
    $('btn-bgm').setAttribute('aria-pressed', String(on));
    bgmSync();
  }
  $('btn-bgm').onclick = function () { settings.bgm = settings.bgm === false; saveSettings(); applyBgm(); SND.tap(); };
  applyMute(); applyBgm();

  /* キュッポの 絵（共通リグの SVG）：ステージえらび・結果・クレジットの マーク */
  function kyuSvg(face, size, cls) {
    if (!window.KyuppoRig) return '';
    var s = '<img alt="" draggable="false" width="' + size + '" src="data:image/svg+xml,' + encodeURIComponent(KyuppoRig.svg(face, { size: size })) + '">';   // 画像に して 文字（番号の 1）を ボタンの 文字に まぜない
    return cls ? '<span class="' + cls + '" aria-hidden="true">' + s + '</span>' : s;
  }
  function resKyu(id, face) {
    var el = $(id); if (!el) return;
    el.innerHTML = kyuSvg(face, 96); el.setAttribute('data-face', face);
    el.classList.remove('pop'); void el.offsetWidth; if (!calmNow()) el.classList.add('pop');
  }
  if ($('kw-mark')) $('kw-mark').innerHTML = kyuSvg('normal', 21);

  /* ---------- タイトル ---------- */
  function refreshTitle() {
    var dm = dgMeta(), dr = dgRun();
    $('dg-sub').textContent = dr ? 'つづき B' + dr.floor : dm.best.floor ? 'ベスト B' + dm.best.floor : 'テキを たおして もぐる';
    var r = dgDailyRec(), run = dgDailyRun(), b = $('btn-daily');
    if (r && r.done) { b.classList.add('done'); $('daily-sub').textContent = '今日の記録 B' + r.floor + '・' + r.score + '点'; }
    else if (run) { b.classList.remove('done'); $('daily-sub').textContent = 'つづき B' + run.floor; }
    else if (r && r.started) { b.classList.add('done'); $('daily-sub').textContent = '今日は もう 遊んだよ・あしたまた'; }
    else { b.classList.remove('done'); $('daily-sub').textContent = 'まだ・みんな 同じ へや・1日1回'; }
    $('stage-sub').textContent = '★ ' + totalStars() + ' / ' + STG.COUNT * 3 + '　つぎは ' + nextStage();
  }

  /* ---------- ステージえらび（20ずつの しょう＝ページ） ---------- */
  var PAGE = STG.CHAPTER || 20, selPage = -1;
  function pages() { return Math.ceil(STG.COUNT / PAGE); }
  function pageOf(n) { return Math.floor((n - 1) / PAGE); }
  function renderSelect() {
    var nx = nextStage(), m = starsMap(), np = pages();
    var redo = redoList(), news = stagesNews();
    $('sel-news').hidden = !news;
    if (news) $('sel-news-text').textContent = 'ステージ ' + news.length + 'こ が 新しく なったよ（' + news.slice(0, 6).join('・') + (news.length > 6 ? ' ほか' : '') + '）。「新」の ステージは もう一度 クリアで ★が つくよ。ほかの ★は そのまま。';
    if (selPage < 0 || selPage >= np) selPage = pageOf(nx);
    var tabs = '';
    for (var p = 0; p < np; p++) {
      var a = p * PAGE + 1, b = Math.min(STG.COUNT, a + PAGE - 1), got = 0;
      for (var k = a; k <= b; k++) got += +m[k] || 0;
      var lk = !unlocked(a);
      tabs += '<button role="tab" data-p="' + p + '" class="' + (p === selPage ? 'on' : '') + (lk ? ' lock' : '') + '" aria-selected="' + (p === selPage) + '">' + a + '〜' + b + '<i>' + (lk ? 'まだ' : '★' + got + '/' + (b - a + 1) * 3) + '</i></button>';
    }
    $('sel-tabs').innerHTML = tabs;
    var html = '', a0 = selPage * PAGE + 1, b0 = Math.min(STG.COUNT, a0 + PAGE - 1);
    for (var n = a0; n <= b0; n++) {
      var st = starsOf(n), lk2 = !unlocked(n), cls = lk2 ? 'lock' : st ? 'clear' : n === nx ? 'next' : '';
      var star = st ? '★★★'.slice(0, st) + '<span class="no">' + '★★★'.slice(st) + '</span>' : '';
      html += '<button class="' + cls + '" data-n="' + n + '"' + (n % 10 === 0 && n > 30 ? ' data-cut="1"' : '') + (!st && redo.indexOf(n) >= 0 ? ' data-new="1"' : '') + (lk2 ? ' aria-disabled="true"' : '') + ' aria-label="ステージ' + n + (st ? ' ★' + st : lk2 ? ' まだ' : '') + '">' + (cls === 'next' ? kyuSvg('normal', 34, 'sel-kyu') : '') + n + '<i>' + star + '</i></button>';
    }
    $('sel-grid').innerHTML = html;
    $('sel-stars').textContent = '★ ' + totalStars();
  }
  $('sel-news-ok').onclick = function () { store.del('stagesNews'); SND.tap(); renderSelect(); };
  $('sel-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    selPage = +b.getAttribute('data-p'); SND.tap(); renderSelect();
  });
  $('sel-grid').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var n = +b.getAttribute('data-n');
    if (!unlocked(n)) { kyuSay('まえのステージを クリアしてね'); return; }
    SND.tap(); start('stage', n);
  });

  /* ---------- ゲーム ---------- */
  var sim = null, mode = 'normal', stageNo = 0, endTimer = 0, lastResult = null;
  var hold = null, aim = null, keyAim = null;
  var cv = $('cv'), cx = cv.getContext('2d'), view = { s: 1, dpr: 1 };
  /* ---------- 手ざわり：キュッポの 顔（当たり・クリアで にっこり／あな・からぶりで しょんぼり）と 一筆の きらきら ----------
     画面だけ（物理・点・記録には さわらない）。一筆＝ステージを 1発目で クリア */
  var feel = { mood: null, until: 0, face: null, pose: null, shotHit: false, trail: [], one: null };
  function nowMs() { return performance.now(); }
  /* 表情（設定書 v1・共通リグ）：mood＝'joy'／'worry'（むかしからの 気分）、face＝リグの 表情、pose＝よろこび（cheer）・びくっ（flinch）。
     当たり＝わくわく・クリア／ボス げきは＝えっへん・あな／ダメージ＝びっくり＋びくっ・からぶり＝こまった・おしまい＝かなしい。
     なにも ない ときも のこり 1発（ステージ）・ハート 1（ダンジョン）なら こまった顔。ひっぱって いる 間は しゅうちゅう（sim.render） */
  function setMood(m, ms, face, pose, delay) {   // delay：ポーズを 始めるまで（あなは 落ちきって スタート台に もどってから びくっ）
    feel.mood = m; feel.until = ms ? nowMs() + ms : Infinity;
    feel.face = face || (m === 'joy' ? 'happy' : m === 'worry' ? 'worried' : null);
    feel.pose = pose ? { name: pose, t0: nowMs() + (delay || 0) } : null;
  }
  function moodNow() { return feel.mood && nowMs() < feel.until ? feel.mood : null; }
  function faceNow() {
    if (moodNow()) return feel.face;
    if (!sim || sim.over || sim.k.moving || cur !== 'play') return null;
    if (mode === 'dungeon') return sim.hearts === 1 ? 'worried' : null;
    return typeof sim.left === 'function' && sim.limit < 1e8 && sim.left() === 1 ? 'worried' : null;
  }
  function poseNow() {
    var p = feel.pose; if (!p || calmNow() || !window.KyuppoRig) return null;
    var t = (nowMs() - p.t0) / 1000, d = KyuppoRig.POSE[p.name] ? KyuppoRig.POSE[p.name].dur : 0;
    return t >= 0 && t < d ? { name: p.name, t: t } : null;
  }
  function feelReset() { feel.mood = null; feel.until = 0; feel.face = null; feel.pose = null; feel.shotHit = false; feel.trail = []; feel.one = null; }
  function hitJoy() { feel.shotHit = true; setMood('joy', 900, 'excited'); }
  /* ファンファーレ中は BGM を 小さく（2.3 秒） */
  var fanfareT = 0;
  function fanfare() { fanfareT = nowMs() + 2300; bgmSync(); setTimeout(bgmSync, 2350); }
  function calmNow() { return CALM_MQ ? CALM_MQ.matches : false; }
  function trackTrail() {
    if (!sim || !sim.k.moving || feel.one) return;
    var tr = feel.trail, k = sim.k, l = tr[tr.length - 1];
    if (!l || Math.abs(l[0] - k.x) + Math.abs(l[1] - k.y) > 3) { tr.push([k.x, k.y]); if (tr.length > 3000) tr.shift(); }
  }
  function oneShotClear() {
    var tr = feel.trail.slice(); tr.push([sim.k.x, sim.k.y]);
    feel.one = { t0: nowMs(), pts: tr };
    SND.hitofude();
    banner('ひとふで', '一筆！', 'gold hitofude', 1700);
  }
  function drawTrail(g) {
    var one = feel.one; if (!one || one.pts.length < 2) return;
    var pts = one.pts, calm = calmNow(), age = (nowMs() - one.t0) / 1000;
    var L = [0], i;
    for (i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var tot = L[L.length - 1], upto = calm ? tot : tot * Math.min(1, age / 0.7);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    [[12, 'rgba(255,212,59,.28)'], [5, '#FFD43B'], [1.6, '#fff']].forEach(function (st) {
      g.strokeStyle = st[1]; g.lineWidth = st[0]; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (var j = 1; j < pts.length && L[j - 1] <= upto; j++) {
        if (L[j] > upto) { var u = (upto - L[j - 1]) / (L[j] - L[j - 1]); g.lineTo(pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u); break; }
        g.lineTo(pts[j][0], pts[j][1]);
      }
      g.stroke();
    });
    // きらきら：道のりに そって 34 ごと
    g.fillStyle = '#FFF6C8'; g.strokeStyle = '#E0A800'; g.lineWidth = 1;
    for (var d = 17, n = 0; d < upto; d += 34, n++) {
      var j2 = 1; while (j2 < L.length - 1 && L[j2] < d) j2++;
      var u2 = (d - L[j2 - 1]) / Math.max(0.001, L[j2] - L[j2 - 1]);
      var x = pts[j2 - 1][0] + (pts[j2][0] - pts[j2 - 1][0]) * u2, y = pts[j2 - 1][1] + (pts[j2][1] - pts[j2 - 1][1]) * u2;
      var sz = calm ? 5 : 3.5 + 3 * (0.5 + 0.5 * Math.sin(age * 7 + n * 1.7));
      g.beginPath(); g.moveTo(x, y - sz); g.quadraticCurveTo(x, y, x + sz, y); g.quadraticCurveTo(x, y, x, y + sz); g.quadraticCurveTo(x, y, x - sz, y); g.quadraticCurveTo(x, y, x, y - sz); g.fill(); g.stroke();
    }
    g.restore();
  }

  var events = {
    shoot: function (p) { SND.shoot(p); feel.shotHit = false; if (!feel.one) feel.trail = []; },
    wall: function (imp) { SND.wall(imp); },
    pad: function () { SND.pad(); },
    star: function (n) { SND.star(n); hitJoy(); if (n === 3) kyuSay('3コンボ！ びよーん', { pos: 'top', ms: 1300 }); },
    target: function () { SND.target(); hitJoy(); },
    brk: function () { SND.brk(); hitJoy(); },
    fall: function () { SND.fall(); setMood('worry', 1600, 'surprised', 'flinch', 480); showWarn('おちた！ スタート台へ', 1100); },
    sw: function () { SND.sw(); hitJoy(); showWarn('とびらが ひらいた', 1100, 'info'); },
    flag: function () { SND.flag(); hitJoy(); },
    stop: function () { if (!feel.shotHit && !sim.over && !moodNow()) setMood('worry', 1100); },
    undo: function () { SND.undo(); showWarn('1回で ' + sim.goal.combo + 'つ以上 とってね', 1300, 'info'); },
    room: function (n) { SND.room(); hitJoy(); setMood('joy', 1400, 'happy', 'cheer'); showWarn('へや ' + n + ' クリア！', 900, 'good'); },
    newRoom: function () { hudKey = ''; feel.trail = []; },
    over: function (why) {
      var one = why === 'clear' && mode === 'stage' && sim.shots === 1;
      if (why === 'clear') setMood('joy', 0, one ? 'excited' : 'proud', 'cheer'); else setMood('worry', 0, 'sad');
      if (why === 'clear') { SND.best(); fanfare(); showWarn('クリア！', 0, 'good'); kyuSay(one ? '一筆で クリア！ すごい〜' : 'クリア！ ひっぱり上手〜', { pos: 'top', ms: 1500 }); }
      else SND.over();
      if (one) oneShotClear();
      endTimer = setTimeout(function () { finish(why); }, why === 'clear' ? (one ? 1900 : 1100) : 900);
    }
  };

  function start(m, n) {
    clearTimeout(endTimer);
    mode = m || 'normal';
    stageNo = mode === 'stage' ? Math.max(1, Math.min(STG.COUNT, n || nextStage())) : 0;
    if (stageNo) selPage = pageOf(stageNo);
    var seed;
    if (mode === 'daily') {
      var date = jstDate();
      seed = dailySeed(date);
      store.set('daily', { date: date, started: true, done: false, score: 0 });
    } else seed = ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0) || 7;
    if (window.__hipSeed) seed = window.__hipSeed >>> 0;
    sim = new S.Sim({ seed: seed, events: events, stage: mode === 'stage' ? STG.room(stageNo - 1) : null });
    hold = null; aim = null; keyAim = null; feelReset();
    dgHud(false);
    $('mode-tag').textContent = mode === 'daily' ? '今日の1回 ' + jstDate().slice(5).replace('-', '/') : mode === 'stage' ? '' : 'エンドレス';
    $('warn').className = 'warn';
    $('score-unit').textContent = mode === 'stage' ? '点' : 'へや';
    $('btn-redo').hidden = mode === 'daily';   // 今日の1回は 1日1回（やり直せない）
    show('play');
    hudKey = '';
    updateHud(true);
    fitGoal();
    if (mode === 'stage') {
      var sd = STG.list[stageNo - 1];
      showWarn('お題：' + STG.goalText(sd.goal), 1800, 'info');
      if (sd.tip) kyuSay(sd.tip, { ms: 2600 });
    } else showWarn('へや 1：★を ぜんぶ とろう', 1500, 'info');
    window.__hipStartedAt = performance.now();
  }

  function finish(why, noShow) {
    if (!sim) return;
    var endless = mode !== 'stage', sc = endless ? sim.rooms : sim.score, prev = best(), nb = endless && sc > prev && sc > 0, stars = 0, prevStars = 0;
    if (nb) store.set('best', sc);
    if (mode === 'daily') store.set('daily', { date: jstDate(), started: true, done: true, score: sc });
    if (mode === 'stage') {
      prevStars = starsOf(stageNo);
      if (why === 'clear') {
        stars = STG.stars(sim.left(), sim.limit);
        if (stars > prevStars) { var m = starsMap(); m[stageNo] = stars; store.set('stars', m); }
      }
    }
    lastResult = { score: sc, why: why, mode: mode, stage: stageNo, stars: stars, prevStars: prevStars, newBest: nb, shots: sim.totalShots, left: mode === 'stage' ? sim.left() : 0,
      got: sim.starsGot, combo: sim.maxCombo, rooms: sim.rooms, falls: sim.falls, date: jstDate(), best: Math.max(prev, sc) };
    if (noShow) return;
    try { lastResult.snap = snapshot(); } catch (e) { lastResult.snap = null; }
    renderResult();
    show('result');
    if (nb) setTimeout(function () { SND.best(); }, 450);
    if (why !== 'clear') kyuSay(nb ? '自己ベスト更新！ ひっぱり名人〜' : why === 'quit' ? 'また ひっぱりにきてね' : why === 'shots' ? '打てる数が なくなっちゃった！ もう一回？' : 'もう一回？');
  }

  /* ランク（エンドレス・今日の1回＝へやの数）【v2 の ボット（greedy 平均 約6へや）で 決め直し：docs/spec.md 9.2】 */
  var RANKS = [10, 6, 4, 2];   // S・A・B・C の 下の線
  function rankOf(s) {
    if (s >= RANKS[0]) return ['S', 'ひっぱり名人'];
    if (s >= RANKS[1]) return ['A', 'ぽよん上手'];
    if (s >= RANKS[2]) return ['B', 'びよーん'];
    if (s >= RANKS[3]) return ['C', 'ぽーん'];
    return ['D', 'よちよち'];
  }

  function renderResult() {
    var r = lastResult, rk = rankOf(r.score), stg = r.mode === 'stage';
    $('res-mode').textContent = r.mode === 'daily' ? '今日の1回（' + r.date.slice(5).replace('-', '/') + '）' : stg ? 'ステージ ' + r.stage + '：' + STG.goalText(STG.list[r.stage - 1].goal) : 'エンドレス';
    $('res-reason').textContent = reasonText(r.why, stg);
    $('res-reason').classList.toggle('good', r.why === 'clear');
    var n = $('res-num'); n.textContent = stg ? r.score : r.score + 'へや';
    n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
    if (stg) $('res-grade').innerHTML = '<span class="stars">' + starText(r.stars) + '</span>';
    else $('res-grade').innerHTML = '<b>' + rk[0] + '</b><span>' + rk[1] + '</span>';
    $('res-grade').hidden = stg && r.why !== 'clear';
    $('res-newbest').hidden = !(r.newBest || (stg && r.stars > r.prevStars && r.prevStars > 0));
    $('res-newbest').textContent = stg ? '記録更新' : '自己ベスト更新';
    $('res-stats').innerHTML = stg
      ? '<div><b>' + r.shots + '</b><span>打った</span></div><div><b>' + r.left + '</b><span>のこり</span></div><div><b>' + r.got + '</b><span>★とった</span></div><div><b>' + r.combo + '</b><span>最大コンボ</span></div>'
      : '<div><b>' + r.shots + '</b><span>打った</span></div><div><b>' + r.got + '</b><span>★とった</span></div><div><b>' + r.combo + '</b><span>最大コンボ</span></div><div><b>' + r.best + '</b><span>自己ベスト</span></div>';
    $('btn-retry').textContent = stg ? (r.why === 'clear' && r.stage < STG.COUNT ? 'つぎのステージ' : 'もう一回') : r.mode === 'daily' ? 'エンドレスで もう一回' : 'もう一回';
    $('btn-select').hidden = !stg; $('btn-title').hidden = stg;
    resKyu('res-kyu', r.why === 'clear' ? (stg && r.shots === 1 ? 'excited' : stg && r.stars >= 3 ? 'proud' : 'happy') : r.newBest ? 'proud' : r.why === 'shots' ? 'sad' : r.why === 'quit' ? 'wink' : 'happy');
  }
  function starText(k) { return '★★★'.slice(0, k) + '<s>' + '★★★'.slice(k) + '</s>'; }
  function reasonText(w, stg) { return w === 'clear' ? 'クリア！' : w === 'shots' ? (stg ? '打てる数が なくなった' : 'へやで 打てる数が なくなった') : 'ここまで'; }

  /* ---------- 画面の大きさ ---------- */
  function fit() {
    var st = $('stage'), w = st.clientWidth, h = st.clientHeight - (parseFloat(getComputedStyle(st).paddingBottom) || 0);
    if (!w || !h) return;
    var s = Math.min(w / S.W, h / S.H), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = Math.round(S.W * s) + 'px'; cv.style.height = Math.round(S.H * s) + 'px';
    cv.width = Math.round(S.W * s * dpr); cv.height = Math.round(S.H * s * dpr);
    view.s = s; view.dpr = dpr;
  }
  window.addEventListener('resize', function () { if (cur === 'play') { fitGoal(); fit(); } if (cur === 'title') fitHero(); });

  /* ---------- 操作（押す → うしろへ ずらす＝ゴム → はなす） ---------- */
  function world(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / view.s, y: (e.clientY - r.top) / view.s }; }
  var lastTick = 0, guideKey = '';
  function setAim(px, py) {
    var d = Math.hypot(px, py);
    if (d > S.PULL_MAX) { px *= S.PULL_MAX / d; py *= S.PULL_MAX / d; }
    aim = { px: px, py: py, guide: aim && aim.guide };
    var f = S.fromPull(px, py);
    if (f) {
      var key = f.ang.toFixed(3) + ',' + f.pow.toFixed(3);
      if (key !== guideKey) { guideKey = key; aim.guide = sim.predict(f.ang, f.pow); }
      var tick = Math.floor(f.pow * 4);
      if (tick !== lastTick) { lastTick = tick; SND.pull(f.pow); }
    } else { aim.guide = null; guideKey = ''; lastTick = -1; }
  }
  var stage = $('stage');
  stage.addEventListener('pointerdown', function (e) {
    if (!sim || quitOpen || listOpen) return;
    if (mode === 'dungeon' && sim.k.moving) { e.preventDefault(); if (!fast) { fast = true; SND.tap(); } return; }   // 飛んでいる 間に タップ＝はやおくり
    if (!sim.canShoot()) return;
    e.preventDefault();
    var p = world(e);
    hold = { x: p.x, y: p.y, id: e.pointerId, enemy: mode === 'dungeon' ? sim.enemyAt(p.x, p.y) : null, t0: performance.now(), moved: 0 }; keyAim = null; tip = null;
    if (hold.enemy) { var h0 = hold; tipTimer = setTimeout(function () { if (hold === h0 && h0.moved < 10) { tip = h0.enemy; aim = null; } }, 400); }
    setAim(0, 0);
    try { stage.setPointerCapture(e.pointerId); } catch (er) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!sim) return;
    var p = world(e);
    if (!hold) {   // PC：テキに マウスを のせると 説明
      if (mode === 'dungeon' && e.pointerType === 'mouse') tip = sim.enemyAt(p.x, p.y);
      return;
    }
    hold.moved = Math.max(hold.moved, Math.hypot(p.x - hold.x, p.y - hold.y));
    if (tip && hold.enemy) return;   // 説明を 出している 間は ねらわない
    setAim(p.x - hold.x, p.y - hold.y);
  });
  function release(e) {
    if (!hold || !sim) return;
    clearTimeout(tipTimer);
    if (tip && hold.enemy) { hold = null; aim = null; tip = null; guideKey = ''; return; }   // 長おしの 説明だけ（打たない）
    var a = aim; hold = null; aim = null; guideKey = '';
    if (e && e.type === 'pointercancel') return;
    var f = a && S.fromPull(a.px, a.py);
    if (f) sim.shoot(f.ang, f.pow);
    updateHud();
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    if (cur !== 'play' || !sim || quitOpen || listOpen || !sim.canShoot()) return;
    if (!keyAim) keyAim = { ang: -Math.PI / 2, pow: 0.5 };
    if (e.key === 'ArrowLeft') keyAim.ang -= 0.05;
    else if (e.key === 'ArrowRight') keyAim.ang += 0.05;
    else if (e.key === 'ArrowUp') keyAim.pow = Math.min(1, keyAim.pow + 0.1);
    else if (e.key === 'ArrowDown') keyAim.pow = Math.max(0, keyAim.pow - 0.1);
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); sim.shoot(keyAim.ang, keyAim.pow); aim = null; keyAim = null; return; }
    else return;
    e.preventDefault();
    var L = S.PULL_MIN + keyAim.pow * (S.PULL_MAX - S.PULL_MIN) + 0.01;
    setAim(-Math.cos(keyAim.ang) * L, -Math.sin(keyAim.ang) * L);
  });

  /* ---------- HUD ---------- */
  var hudKey = '';
  var fast = false, tip = null, tipTimer = 0;
  function progText() {
    return sim.progress().map(function (p) { return p.k === 'flag' ? (p.v ? '旗✓' : '旗') : (p.k === 'star' ? '★' : 'まと') + p.v + '/' + p.n; }).join(' ');
  }
  function updateHud(force) {
    if (!sim) return;
    if (mode === 'dungeon') { dgUpdateHud(force); return; }
    var sc = mode === 'stage' ? sim.score : sim.rooms;
    var no = mode === 'stage' ? stageNo : sim.room, left = sim.left(), prog = progText();
    var key = sc + '|' + no + '|' + left + '|' + prog + '|' + sim.shotStars;
    if (!force && key === hudKey) return;
    hudKey = key;
    $('score').textContent = sc;
    $('combo').textContent = sim.shotStars >= 2 ? sim.shotStars + 'コンボ' : '';
    $('goal-no').textContent = mode === 'stage' ? no : 'へや' + no;
    setGoalText(STG.goalParts(sim.goal));
    $('goal-prog').textContent = prog;
    $('goal-prog').classList.toggle('done', sim.goalDone());
    $('goal-left').textContent = left;
    $('goal-left').parentNode.classList.toggle('low', left <= 1);
  }
  /* お題の帯：お題の ことばは 切らない（「…」に しない）。1行に 入らない ときは 帯を 2行に する（上＝お題・下＝進みと のこり）。
     かたまり（「★を ぜんぶ」など）の 間でだけ 折り返す。帯の 高さが 変わったら へやの 大きさを 合わせ直す */
  var goalKey = '';
  function setGoalText(parts) {
    var k = parts.join('|');
    if (k === goalKey) return;
    goalKey = k;
    var el = $('goal-text'); el.textContent = '';
    parts.forEach(function (p) { var i = document.createElement('i'); i.textContent = p; el.appendChild(i); el.appendChild(document.createTextNode(' ')); });
    el.setAttribute('aria-label', parts.join(' '));
    fitGoal();
  }
  function fitGoal() {
    var bar = $('goalbar'), el = $('goal-text');
    if (cur !== 'play' || bar.hidden || !bar.clientWidth) return;
    var was = bar.classList.contains('two');
    bar.classList.remove('two');
    var two = el.scrollWidth > el.clientWidth + 0.5;
    bar.classList.toggle('two', two);
    if (two !== was) fit();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitGoal(); });
  var warnTimer = 0;
  function showWarn(text, ms, kind) {
    var w = $('warn'); w.textContent = text; w.className = 'warn on' + (kind ? ' ' + kind : '');
    clearTimeout(warnTimer); if (ms) warnTimer = setTimeout(function () { w.className = 'warn'; }, ms);
  }

  /* ---------- ループ ---------- */
  var last = 0, acc = 0, STEP = 1 / 240;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
    if (document.hidden) return;
    if (cur === 'play' && sim) {
      if (quitOpen || listOpen) { drawPlay(); return; }   // たしかめ中・ちからの 一覧中は とまる
      acc += dt;
      var n = 0, per = mode === 'dungeon' && fast && sim.k.moving ? 2 : 1;   // はやおくり：同じ きざみを 2回ずつ（結果は かわらない）
      while (acc >= STEP && n < 14) { for (var j = 0; j < per; j++) sim.step(STEP); acc -= STEP; n++; }
      if (n >= 14) acc = 0;
      if (!sim.k.moving) fast = false;
      trackTrail();
      drawPlay();
      updateHud();
    } else if (cur === 'title') drawHero(ts / 1000);
  }
  function drawPlay() {
    var k = view.s * view.dpr;
    cx.setTransform(k, 0, 0, k, 0, 0);
    sim.calm = CALM_MQ ? CALM_MQ.matches : false;
    sim.render(cx, { aim: aim && sim.canShoot() && !tip ? aim : null, tip: tip, fast: fast, mood: moodNow(), face: faceNow(), pose: poseNow(), under: feel.one ? drawTrail : null });
  }
  function snapshot() {
    aim = null; drawPlay();
    var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    c.getContext('2d').drawImage(cv, 0, 0);
    return c;
  }

  /* タイトルのお手本（ひっぱって ぽーん・はね返って ★） */
  var hero = { cv: $('hero-cv'), w: 0, h: 0, dpr: 1 };
  function fitHero() {
    var c = hero.cv, box = c.parentNode, w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    c.style.width = w + 'px'; c.style.height = h + 'px';
    hero.w = w; hero.h = h; hero.dpr = dpr;
  }
  var HERO_PATH = [[0.18, 0.78], [0.62, 0.12], [0.94, 0.42], [0.55, 0.86], [0.42, 0.62]];
  var HERO_STARS = [[0.4, 0.45], [0.8, 0.27], [0.74, 0.64]];
  function heroAt(q) { // 0〜1 → 道のりの位置
    var L = [], tot = 0, i;
    for (i = 1; i < HERO_PATH.length; i++) { var d = Math.hypot(HERO_PATH[i][0] - HERO_PATH[i - 1][0], HERO_PATH[i][1] - HERO_PATH[i - 1][1]); L.push(d); tot += d; }
    var s = q * tot;
    for (i = 0; i < L.length; i++) { if (s <= L[i]) { var u = s / L[i]; return [HERO_PATH[i][0] + (HERO_PATH[i + 1][0] - HERO_PATH[i][0]) * u, HERO_PATH[i][1] + (HERO_PATH[i + 1][1] - HERO_PATH[i][1]) * u]; } s -= L[i]; }
    return HERO_PATH[HERO_PATH.length - 1];
  }
  function drawHero(t) {
    if (!hero.w) return;
    var c = hero.cv.getContext('2d'), W = hero.w, H = hero.h, k = hero.dpr;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    var bx = 18, by = 8, bw = W - 36, bh = H - 16;
    // 設定書 v1：空色 → クリームの 空・ゆっくり 流れる 雲・木の わく
    var sky = c.createLinearGradient(0, by, 0, by + bh); sky.addColorStop(0, '#8FD0F4'); sky.addColorStop(0.62, '#D8F0FB'); sky.addColorStop(1, '#FFF8E6');
    c.fillStyle = sky; c.strokeStyle = A.INK; c.lineWidth = 3;
    c.beginPath(); if (c.roundRect) c.roundRect(bx, by, bw, bh, 16); else c.rect(bx, by, bw, bh); c.fill();
    c.save(); c.clip();
    var calm = calmNow();
    [[0.2, 0.2, 1], [0.7, 0.12, 0.8], [1.05, 0.33, 0.65]].forEach(function (cl, i) {
      var cxp = bx + (((cl[0] + (calm ? 0 : t * 0.012 * (i + 1))) % 1.3) - 0.15) * bw, cyp = by + cl[1] * bh, s = cl[2] * Math.min(1.2, bw / 300);
      c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(cxp, cyp, 26 * s, 9 * s, 0, 0, 7); c.ellipse(cxp - 10 * s, cyp - 6 * s, 12 * s, 9 * s, 0, 0, 7); c.ellipse(cxp + 9 * s, cyp - 8 * s, 14 * s, 11 * s, 0, 0, 7); c.fill();
    });
    c.fillStyle = '#9BD77E'; c.beginPath(); c.ellipse(bx + bw * 0.3, by + bh + 8, bw * 0.45, 26, 0, 0, 7); c.ellipse(bx + bw * 0.85, by + bh + 12, bw * 0.35, 30, 0, 0, 7); c.fill();
    c.restore();
    c.beginPath(); if (c.roundRect) c.roundRect(bx, by, bw, bh, 16); else c.rect(bx, by, bw, bh);
    c.lineWidth = 8; c.strokeStyle = '#C98A4B'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = A.INK; c.stroke();
    var P = function (p) { return [bx + 10 + p[0] * (bw - 20), by + 10 + p[1] * (bh - 20)]; };
    var ph = (t % 3.6) / 3.6, r = Math.max(14, Math.min(26, bh * 0.1));
    var flyQ = ph < 0.35 ? 0 : Math.min(1, 1 - Math.pow(1 - (ph - 0.35) / 0.5, 2.2));
    var kp = P(heroAt(flyQ));
    HERO_STARS.forEach(function (s, i) {
      var sp = P(s), got = false;
      for (var q = 0; q <= flyQ; q += 0.01) { var a = P(heroAt(q)); if (Math.hypot(a[0] - sp[0], a[1] - sp[1]) < r + 8) { got = true; break; } }
      if (!got) A.star(c, sp[0], sp[1] + Math.sin(t * 3 + i) * 2, r * 0.75, Math.sin(t * 2 + i) * 0.15);
    });
    var p0 = P(HERO_PATH[0]);
    c.strokeStyle = '#F2BE1E'; c.lineWidth = 3; c.setLineDash([5, 4]); c.beginPath(); c.arc(p0[0], p0[1], r + 6, 0, 7); c.stroke(); c.setLineDash([]);
    if (ph < 0.35) {
      var pull = Math.min(1, ph / 0.28), ang = Math.atan2(HERO_PATH[1][1] - HERO_PATH[0][1], HERO_PATH[1][0] - HERO_PATH[0][0]);
      var ox = -Math.cos(ang) * pull * r * 1.6, oy = -Math.sin(ang) * pull * r * 1.6, nx = -Math.sin(ang) * r * 1.5, ny = Math.cos(ang) * r * 1.5;
      c.strokeStyle = '#C0507A'; c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p0[0] + nx, p0[1] + ny); c.lineTo(p0[0] + ox, p0[1] + oy); c.lineTo(p0[0] - nx, p0[1] - ny); c.stroke();
      c.fillStyle = A.INK; c.beginPath(); c.arc(p0[0] + nx, p0[1] + ny, 4, 0, 7); c.arc(p0[0] - nx, p0[1] - ny, 4, 0, 7); c.fill();
      A.kyuppo(c, p0[0] + ox, p0[1] + oy, r, { sx: 1 + pull * 0.2, sy: 1 - pull * 0.1, ang: ang, face: pull > 0.15 ? 'focused' : (t % 3.8) < 0.14 ? 'blink' : 'normal' });
    } else A.kyuppo(c, kp[0], kp[1], r, { rot: flyQ < 0.97 ? Math.sin(flyQ * 20) * 0.4 : 0, face: flyQ < 0.97 ? 'excited' : ph > 0.93 ? 'wink' : 'happy' });   // とぶ＝わくわく・着地＝にっこり → ウインク
  }

  /* ---------- 遊び方（3ステップ） ---------- */
  var TUT = [
    { t: 'ひっぱって、はなす', p: 'へやの どこかを押して、指を うしろへ ずらすと ゴムがのびます。はなすと 反対へ ぽーん。長く ひっぱるほど 強い（MAX まで）。' },
    { t: 'はね返って ★をとる', p: 'かべや箱で はね返ります。点線は 最初に ぶつかる所まで。1回で ★を2つ以上とると コンボ！ 何回か はねると すぐ止まり、そこから次を打ちます。' },
    { t: 'お題を 打てる数で', p: '★・まと・旗など お題を 打てる数の うちにクリア。黒い あなに落ちると スタート台へ もどります。ダンジョンは テキを たおして 地下へ もぐります。' }
  ];
  /* ダンジョンの 遊び方（まとまり 6）：はじめて ダンジョンに 入る とき・入口の「遊び方」・ダンジョンの 画面で ?tutorial=1 */
  var TUT_DG = [
    { t: 'はね返るほど つよい 体当たり', p: 'ひっぱって はなすのは ステージと 同じ。かべや 箱で はね返るたびに パワー ×2・×3…（上限 ×5）。テキに 当たると パワー ぶんの ダメージ！' },
    { t: 'テキの番を よむ', p: '1発 うって 止まると テキの番。頭の 数字が 1 へり、0 で こうげき。数字が 赤い テキの 赤い しまもようの 外で 止まれば セーフ。ハートが 0 で おしまい。' },
    { t: 'ちからを えらんで 地下へ', p: 'テキを ぜんぶ たおすと ちから カードを 3まいから 1まい。B5 やすみ部屋・B7 たからの へや・B10 は ボス！ フロアの はじめで 自動セーブ。' }
  ];
  var tutStep = 0, tutThen = null, tutT0 = 0, tutRaf = 0, tutSet = TUT;
  function openTutorial(then, dg) {
    tutStep = 0; tutThen = then || null; tutSet = dg ? TUT_DG : TUT;
    $('tut').classList.toggle('dg', !!dg);
    $('tut').hidden = false;
    renderTut();
    cancelAnimationFrame(tutRaf); tutT0 = performance.now(); tutRaf = requestAnimationFrame(drawTut);
  }
  function closeTutorial(go) {
    $('tut').hidden = true; cancelAnimationFrame(tutRaf);
    if (tutSet === TUT_DG) settings.dgTutDone = true; else settings.tutDone = true;
    saveSettings();
    var f = tutThen; tutThen = null;
    if (go && tutSet === TUT_DG && !f) return;
    if (go) { if (f === 'dgnew') startDungeon(null); else if (f === 'select') show('select'); else if (f === 'dgn') show('dgn'); else if (f === 'stage') start('stage'); else if (f === 'dgdaily') startDungeon(null, true); else start(f || 'normal'); }
  }
  function renderTut() {
    var TUT = tutSet, s = TUT[tutStep];
    $('tut-title').textContent = s.t; $('tut-text').textContent = s.p;
    $('tut-dots').innerHTML = TUT.map(function (_, i) { return '<i class="' + (i === tutStep ? 'on' : '') + '">' + (i + 1) + '</i>'; }).join('');
    $('tut-next').textContent = tutStep === TUT.length - 1 ? (tutThen || TUT !== TUT_DG ? 'はじめる' : 'とじる') : 'つぎへ';
  }
  function drawTut(ts) {
    tutRaf = requestAnimationFrame(drawTut);
    var c = $('tut-cv').getContext('2d'), t = (ts - tutT0) / 1000, INK = A.INK;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 560, 300);
    c.fillStyle = '#FFF8E6'; c.fillRect(0, 0, 560, 300);
    c.strokeStyle = '#C98A4B'; c.lineWidth = 12; c.strokeRect(6, 6, 548, 288);
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(12, 12, 536, 276);
    if (tutSet === TUT_DG) { drawTutDg(c, t); return; }
    if (tutStep === 0) {
      var ph = (t % 2.6) / 2.6, kx = 150, ky = 200;
      if (ph < 0.55) {
        var pl = Math.min(1, ph / 0.4), fx = kx - 110 * pl, fy = ky + 50 * pl, ang = Math.atan2(fy - ky, fx - kx);
        c.fillStyle = 'rgba(58,42,30,.5)';
        for (var i = 1; i < 14; i++) { c.beginPath(); c.arc(kx - Math.cos(ang) * i * 22, ky - Math.sin(ang) * i * 22, 3, 0, 7); c.fill(); }
        c.strokeStyle = pl > 0.95 ? '#E0471F' : '#C0507A'; c.lineWidth = 4; c.lineCap = 'round';
        var bxp = kx + Math.cos(ang) * pl * 36, byp = ky + Math.sin(ang) * pl * 36;
        c.beginPath(); c.moveTo(kx - Math.sin(ang) * 30, ky + Math.cos(ang) * 30); c.lineTo(bxp, byp); c.lineTo(kx + Math.sin(ang) * 30, ky - Math.cos(ang) * 30); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(kx - Math.sin(ang) * 30, ky + Math.cos(ang) * 30, 5, 0, 7); c.arc(kx + Math.sin(ang) * 30, ky - Math.cos(ang) * 30, 5, 0, 7); c.fill();
        A.kyuppo(c, bxp, byp, 22, { sx: 1 + pl * 0.2, sy: 1 - pl * 0.1, ang: ang, face: 'pull' });
        c.fillStyle = 'rgba(255,255,255,.9)'; c.strokeStyle = INK; c.lineWidth = 3;
        c.beginPath(); c.ellipse(fx - 6, fy + 20, 14, 18, -0.4, 0, 7); c.fill(); c.stroke();
        if (pl > 0.95) { c.fillStyle = '#E0471F'; c.font = '900 20px sans-serif'; c.textAlign = 'center'; c.fillText('MAX', fx - 10, fy - 14); }
      } else {
        var q = (ph - 0.55) / 0.45, e2 = 1 - Math.pow(1 - q, 2.5);
        A.kyuppo(c, kx + 340 * e2, ky - 155 * e2, 22, { rot: q * 3, face: 'pull' });
        c.fillStyle = '#E0471F'; c.font = '900 28px sans-serif'; c.textAlign = 'center'; c.fillText('ぽーん！', 300, 260);
      }
    } else if (tutStep === 1) {
      var p2 = (t % 3) / 3, pts = [[90, 240], [300, 40], [520, 170], [400, 260]], seg = Math.min(2.999, p2 * 3.6), si = Math.floor(seg), u = seg - si;
      if (p2 > 0.83) { si = 2; u = 1; }
      var x = pts[si][0] + (pts[si + 1][0] - pts[si][0]) * u, y = pts[si][1] + (pts[si + 1][1] - pts[si][1]) * u;
      [[195, 140, 0.25], [410, 105, 0.6], [470, 215, 0.9]].forEach(function (s, i) { if (p2 < s[2] * 0.83) A.star(c, s[0], s[1], 16, 0); });
      c.fillStyle = 'rgba(58,42,30,.4)'; for (var j = 1; j < 10; j++) { c.beginPath(); c.arc(90 + (300 - 90) * j / 10, 240 + (40 - 240) * j / 10, 3, 0, 7); c.fill(); }
      A.kyuppo(c, x, y, 20, { rot: p2 * 6, face: 'happy' });
      if (p2 > 0.5) { c.fillStyle = '#E0471F'; c.font = '900 26px sans-serif'; c.textAlign = 'center'; c.fillText(p2 > 0.75 ? '3コンボ！' : '2コンボ！', 280, 160); }
    } else {
      A.flag(c, 470, 90, true, t); A.star(c, 300, 70, 16, 0); A.star(c, 200, 120, 16, 0);
      c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(420, 220, 16, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#F0604F'; c.beginPath(); c.arc(420, 220, 11, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(420, 220, 6, 0, 7); c.fill();
      c.fillStyle = '#231a20'; c.beginPath(); c.arc(260, 225, 30, 0, 7); c.fill();
      var p3 = (t % 2.4) / 2.4;
      c.strokeStyle = '#F2BE1E'; c.lineWidth = 4; c.setLineDash([6, 5]); c.beginPath(); c.arc(90, 230, 28, 0, 7); c.stroke(); c.setLineDash([]);
      if (p3 < 0.5) A.kyuppo(c, 90 + 340 * p3, 230 - 10 * p3, 20, { face: 'happy' });
      else if (p3 < 0.75) A.kyuppo(c, 260, 225, 20 * (1 - (p3 - 0.5) * 3.6), { rot: p3 * 20, face: 'dizzy' });
      else A.kyuppo(c, 90, 230, 20, { face: 'happy' });
      c.fillStyle = INK; c.font = '900 20px sans-serif'; c.textAlign = 'left'; c.fillText('のこり 3', 30, 50);
    }
  }
  function tutEnemy(c, type, x, y, s, cnt) {
    c.save(); c.translate(x, y); c.scale(s, s);
    D.drawEnemyIcon(c, type, 0, 0);
    if (cnt != null) {
      c.fillStyle = cnt <= 1 ? '#E0471F' : '#fff'; c.strokeStyle = A.INK; c.lineWidth = 2;
      c.beginPath(); c.arc(0, -25, 10, 0, 7); c.fill(); c.stroke();
      c.fillStyle = cnt <= 1 ? '#fff' : A.INK; c.font = '900 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(cnt, 0, -24.5);
    }
    c.restore();
  }
  function tutTag(c, x, y, txt, col) {
    c.font = '900 20px sans-serif'; var w = c.measureText(txt).width + 18;
    c.fillStyle = '#fff'; c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); if (c.roundRect) c.roundRect(x - w / 2, y - 15, w, 30, 15); else c.rect(x - w / 2, y - 15, w, 30); c.fill(); c.stroke();
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y + 1);
  }
  function drawTutDg(c, t) {
    var INK = A.INK, calm = CALM_MQ && CALM_MQ.matches; t = Math.max(0, t);
    c.fillStyle = '#E9DCC3'; c.fillRect(14, 14, 532, 272);
    if (tutStep === 0) {   // かべで はね返って ×1 → ×2 → ×3、テキに −3
      var P = [[110, 250], [536, 150], [330, 26], [418, 168]], p = (t % 3.2) / 3.2, seg = Math.min(2.999, p * 3.6), si = Math.floor(seg), u = seg - si;
      if (p > 0.83) { si = 2; u = 1; }
      var x = P[si][0] + (P[si + 1][0] - P[si][0]) * u, y = P[si][1] + (P[si + 1][1] - P[si][1]) * u, hit = p > 0.83;
      if (!hit || (t % 0.3) < 0.2) tutEnemy(c, 'pomu', 430, 185, 2, hit ? null : 3);
      c.fillStyle = 'rgba(58,42,30,.35)'; for (var j = 1; j < 10; j++) { c.beginPath(); c.arc(110 + (536 - 110) * j / 10, 250 + (150 - 250) * j / 10, 3, 0, 7); c.fill(); }
      A.kyuppo(c, x, y, 20, { rot: calm ? 0 : p * 6, face: 'pull' });
      var pw = si + 1;
      tutTag(c, Math.min(500, x + 40), Math.max(36, y - 40), '×' + pw, pw >= 3 ? '#F08A24' : INK);
      if (hit) { c.fillStyle = '#E0471F'; c.font = '900 34px sans-serif'; c.textAlign = 'center'; c.fillText('−3', 430, calm ? 120 : 130 - (p - 0.83) * 60); }
      c.fillStyle = INK; c.font = '800 15px sans-serif'; c.textAlign = 'left'; c.fillText('かべ +1・ぽよん台 +2', 30, 40);
    } else if (tutStep === 1) {   // 赤い 数字の テキ・しまもようの 外で セーフ
      var q = (t % 3) / 3, ex = 190, ey = 150, zr = 100;
      c.save(); c.beginPath(); c.arc(ex, ey, zr, 0, 7); c.clip();
      c.fillStyle = 'rgba(224,71,31,.13)'; c.fillRect(ex - zr, ey - zr, zr * 2, zr * 2);
      c.strokeStyle = 'rgba(224,71,31,.45)'; c.lineWidth = 6; for (var k = -zr * 2; k < zr * 2; k += 18) { c.beginPath(); c.moveTo(ex + k, ey - zr); c.lineTo(ex + k + zr * 2, ey + zr); c.stroke(); }
      c.restore();
      c.strokeStyle = '#E0471F'; c.lineWidth = 3; c.beginPath(); c.arc(ex, ey, zr, 0, 7); c.stroke();
      tutEnemy(c, 'pomu', ex, ey, 2, q < 0.62 ? 1 : 3);
      var kx = 470 - 120 * Math.min(1, q / 0.4), ky = 250 - 60 * Math.min(1, q / 0.4);
      if (q < 0.4) kx = 120 + (350 - 120) * (q / 0.4), ky = 260 - 40 * (q / 0.4);
      else kx = 350, ky = 220;
      A.kyuppo(c, kx, ky, 20, { face: q > 0.62 ? 'happy' : 'pull' });
      if (q > 0.62) { c.strokeStyle = 'rgba(224,71,31,' + (1 - (q - 0.62) * 2.6) + ')'; c.lineWidth = 6; c.beginPath(); c.arc(ex, ey, calm ? zr : zr * (0.6 + (q - 0.62) * 1.2), 0, 7); c.stroke(); tutTag(c, 350, 172, 'セーフ！', '#1E9E55'); }
      c.fillStyle = INK; c.font = '800 15px sans-serif'; c.textAlign = 'left'; c.fillText(q < 0.62 ? 'テキの番の まえ' : 'テキの番', 380, 40);
      for (var h = 0; h < 5; h++) { c.fillStyle = '#F0604F'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); var hx = 400 + h * 26, hy = 70; c.moveTo(hx, hy + 8); c.bezierCurveTo(hx - 12, hy - 2, hx - 4, hy - 12, hx, hy - 4); c.bezierCurveTo(hx + 4, hy - 12, hx + 12, hy - 2, hx, hy + 8); c.fill(); c.stroke(); }
    } else {   // カード 3まい → 1まい
      var ids = ['spring', 'pierce', 'comet'], cols = { n: '#4A5672', r: '#1F6FB2', s: '#B88F0C' }, sel = Math.floor(t / 1.1) % 3;
      ids.forEach(function (id, i) {
        var P = D.POWERS[id], y0 = 30 + i * 82, on = i === sel;
        c.fillStyle = on ? '#FFF3C4' : '#fff'; c.strokeStyle = on ? '#E0471F' : cols[P.rar]; c.lineWidth = on ? 4 : 2.5;
        c.beginPath(); if (c.roundRect) c.roundRect(40, y0, 300, 70, 14); else c.rect(40, y0, 300, 70); c.fill(); c.stroke();
        c.save(); c.translate(48, y0 + 6); c.scale(58 / 86, 58 / 86); D.drawPowerIcon(c, id); c.restore();
        c.fillStyle = INK; c.font = '900 19px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(P.name, 116, y0 + 26);
        c.fillStyle = cols[P.rar]; c.font = '800 13px sans-serif'; c.fillText({ n: 'ふつう', r: 'レア', s: 'すごい' }[P.rar], 116, y0 + 50);
      });
      c.textBaseline = 'alphabetic';
      [['B5', 'やすみ', '#1F6FB2'], ['B7', 'たから', '#B88F0C'], ['B10', 'ボス', '#C0392B']].forEach(function (r, i) {
        var y0 = 54 + i * 78;
        c.fillStyle = r[2]; c.beginPath(); if (c.roundRect) c.roundRect(370, y0, 160, 52, 12); else c.rect(370, y0, 160, 52); c.fill();
        c.fillStyle = '#fff'; c.font = '900 24px sans-serif'; c.textAlign = 'left'; c.fillText(r[0], 384, y0 + 35);
        c.font = '800 18px sans-serif'; c.fillText(r[1], 448, y0 + 34);
      });
    }
  }
  $('tut-next').onclick = function () { if (tutStep < tutSet.length - 1) { tutStep++; renderTut(); } else closeTutorial(true); };
  $('tut-skip').onclick = function () { closeTutorial(!!tutThen); };

  /* ---------- 結果を画像で保存 ---------- */
  var kyuImg = new Image(); kyuImg.src = 'img/kyuppo.svg';
  var JP = '"Hiragino Sans","Noto Sans JP",sans-serif';
  function makeCard() {
    var r = lastResult, W = 720, H = 960, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#FFF3D6'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(201,138,75,.16)';
    for (var y = 30; y < H; y += 60) for (var x = 30 + (y / 60 % 2 ? 30 : 0); x < W; x += 60) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    if (r.snap) { try { var sw = 300, sh = sw * r.snap.height / r.snap.width; g.drawImage(r.snap, W - sw - 36, H - sh - 70, sw, sh); } catch (e) {} }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#2A2A3A';
    g.font = '900 60px ' + JP; g.fillText('ひっぱりキュッポ', 48, 118);
    g.font = '700 30px ' + JP; g.fillStyle = '#4A5672';
    g.fillText((r.mode === 'daily' ? '今日の1回 ' : r.mode === 'stage' ? 'ステージ ' + r.stage + (r.why === 'clear' ? ' クリア ' : ' ') : 'エンドレス ') + r.date.replace(/-/g, '/'), 50, 172);
    g.fillStyle = '#2A2A3A'; g.font = '800 170px "DIN Alternate","Bahnschrift","Roboto Condensed",sans-serif';
    g.fillText(String(r.score), 42, 350);
    var sw2 = g.measureText(String(r.score)).width;
    g.font = '800 40px ' + JP; g.fillText(r.mode === 'stage' ? '点' : 'へや', 52 + sw2, 350);
    var rk = rankOf(r.score);
    g.fillStyle = '#FFFFFF'; g.strokeStyle = '#2A2A3A'; g.lineWidth = 4;
    g.beginPath(); if (g.roundRect) g.roundRect(48, 430, 300, 96, 20); else g.rect(48, 430, 300, 96); g.fill(); g.stroke();
    if (r.mode === 'stage') {
      g.font = '900 60px sans-serif'; g.fillStyle = '#E8B400'; g.fillText('★★★'.slice(0, r.stars), 70, 500);
      g.fillStyle = '#C8D3DA'; g.fillText('★★★'.slice(r.stars), 70 + g.measureText('★★★'.slice(0, r.stars)).width, 500);
    } else {
      g.fillStyle = '#2A2A3A'; g.font = '900 64px sans-serif'; g.fillText(rk[0], 70, 501);
      g.font = '800 30px ' + JP; g.fillText(rk[1], 136, 492);
    }
    if (r.newBest || (r.mode === 'stage' && r.stars > r.prevStars && r.prevStars > 0)) {
      g.fillStyle = '#F5C21B'; g.beginPath(); if (g.roundRect) g.roundRect(48, 552, 300, 60, 30); else g.rect(48, 552, 300, 60); g.fill();
      g.fillStyle = '#17151F'; g.font = '900 30px ' + JP; g.fillText(r.mode === 'stage' ? '★ 記録更新' : '★ 自己ベスト更新', 74, 593);
    }
    g.fillStyle = '#4A5672'; g.font = '700 26px ' + JP;
    g.fillText('★ ' + r.got + 'こ ・ 最大コンボ ' + r.combo + ' ・ ' + r.shots + '発', 50, 668);
    A.kyuppo(g, 110, 740, 34, { face: 'happy' }); A.star(g, 180, 720, 18, 0.2); A.star(g, 222, 752, 14, -0.2);
    try { if (kyuImg.complete && kyuImg.naturalWidth) g.drawImage(kyuImg, 44, H - 170, 120, 120); } catch (e) {}
    g.fillStyle = '#2A2A3A'; g.font = '900 34px ' + JP; g.fillText('キュッポ工房', 176, H - 100);
    g.fillStyle = '#4A5672'; g.font = '700 22px sans-serif'; g.fillText('KYUPPO WORKS', 178, H - 66);
    return c;
  }
  /* ダンジョンの 結果の 画像（720×960） */
  function makeDgCard() {
    var r = lastResult, W = 720, H = 960, c = document.createElement('canvas'), NUMF = '"DIN Alternate","Bahnschrift","Roboto Condensed",sans-serif';
    c.width = W; c.height = H;
    var g = c.getContext('2d'), rr2 = function (x, y, w, h, q) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, q); else g.rect(x, y, w, h); };
    g.fillStyle = '#E9DCC0'; g.fillRect(0, 0, W, H);
    for (var y = 0, row = 0; y < H; y += 60, row++) for (var x = -(row % 2) * 45; x < W; x += 90) { g.fillStyle = (row + x / 90) % 3 ? '#F1E6CC' : '#EADBBC'; rr2(x + 3, y + 3, 84, 54, 9); g.fill(); }
    if (r.snap) { try { var sw = 290, sh = sw * r.snap.height / r.snap.width; g.save(); rr2(W - sw - 36, H - sh - 150, sw, sh, 16); g.clip(); g.drawImage(r.snap, W - sw - 36, H - sh - 150, sw, sh); g.restore(); g.strokeStyle = '#2A2A3A'; g.lineWidth = 4; rr2(W - sw - 36, H - sh - 150, sw, sh, 16); g.stroke(); } catch (e) {} }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#2A2A3A';
    g.font = '900 60px ' + JP; g.fillText('ひっぱりキュッポ', 48, 112);
    g.fillStyle = r.daily ? '#1F6FB2' : '#3A2A1E'; rr2(48, 136, r.daily ? 380 : 230, 48, 24); g.fill();
    g.fillStyle = '#fff'; g.font = '800 28px ' + JP; g.fillText((r.daily ? '今日のダンジョン ' : 'ダンジョン ') + r.date.replace(/-/g, '/').slice(r.daily ? 5 : 0), 66, 170);
    g.fillStyle = '#2A2A3A'; g.font = '800 170px ' + NUMF; g.fillText('B' + r.floor, 40, 340);
    var rk = D.rankOf(r.floor);
    g.fillStyle = '#fff'; g.strokeStyle = '#2A2A3A'; g.lineWidth = 4; rr2(48, 372, 300, 92, 20); g.fill(); g.stroke();
    g.fillStyle = '#2A2A3A'; g.font = '900 64px sans-serif'; g.fillText(rk[0], 70, 441); g.font = '800 28px ' + JP; g.fillText(rk[1], 132, 432);
    g.fillStyle = '#4A5672'; g.font = '800 28px ' + JP;
    g.fillText('スコア ' + r.score, 52, 520);
    g.fillText('たおした ' + r.kills + (r.bosses ? '（ボス ' + r.bosses + '）' : ''), 52, 562);
    g.fillText('ターン ' + r.turns, 52, 604);
    D.acornAt(g, 70, 642, 2.2); g.fillStyle = '#8E5A2B'; g.font = '900 30px ' + JP; g.fillText('+' + r.got + ' どんぐり', 100, 655);
    var pk = (r.picks || []).slice(0, 8);
    pk.forEach(function (id, i) { g.save(); g.translate(52 + (i % 4) * 70, 690 + Math.floor(i / 4) * 70); g.scale(60 / 86, 60 / 86); rr2(0, 0, 86, 86, 16); g.clip(); D.drawPowerIcon(g, id); g.restore(); g.strokeStyle = '#2A2A3A'; g.lineWidth = 3; rr2(52 + (i % 4) * 70, 690 + Math.floor(i / 4) * 70, 60, 60, 11); g.stroke(); });
    try { if (kyuImg.complete && kyuImg.naturalWidth) g.drawImage(kyuImg, 44, H - 140, 100, 100); } catch (e) {}
    g.fillStyle = '#2A2A3A'; g.font = '900 32px ' + JP; g.fillText('キュッポ工房', 156, H - 82);
    g.fillStyle = '#4A5672'; g.font = '700 21px sans-serif'; g.fillText('KYUPPO WORKS', 158, H - 50);
    return c;
  }
  function saveImage() {
    if (!lastResult) return;
    var dg = lastResult.mode === 'dungeon';
    var c = dg ? makeDgCard() : makeCard(), name = 'hippari-kyuppo-' + (dg ? (lastResult.daily ? 'daily-dungeon-' : 'dungeon-') + lastResult.date + '-B' + lastResult.floor : lastResult.date + '-' + lastResult.score) + '.png';
    window.__hipCard = c;
    c.toBlob(function (blob) {
      if (!blob) return;
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'ひっぱりキュッポ', text: 'ひっぱりキュッポ ' + (dg ? (lastResult.daily ? '今日のダンジョン ' : 'ダンジョン ') + 'B' + lastResult.floor : lastResult.score + (lastResult.mode === 'stage' ? '点' : 'へや')) }).catch(function (e) {
          if (e && e.name !== 'AbortError') download(blob, name);
        });
      } else download(blob, name);
    }, 'image/png');
  }
  function download(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }

  /* ---------- ボタン ---------- */
  $('btn-dungeon').onclick = function () { if (!settings.dgTutDone) openTutorial('dgn', true); else { SND.tap(); show('dgn'); } };   // はじめて ダンジョンに 入る とき：ダンジョンの 遊び方
  $('btn-stage').onclick = function () { if (!settings.tutDone) openTutorial('select'); else show('select'); };
  $('btn-sel-back').onclick = function () { show('title'); };
  $('btn-select').onclick = function () { show('select'); };
  $('btn-daily').onclick = function () {   // 今日のダンジョン
    var r = dgDailyRec(), run = dgDailyRun();
    if (run) { SND.tap(); startDungeon(run, true); return; }
    if (r && r.started) { kyuSay(r.done ? '今日のダンジョンは B' + r.floor + '！ またあした' : '今日のダンジョンは もう 遊んだよ。またあした'); return; }
    if (!settings.dgTutDone) openTutorial('dgdaily', true); else { SND.tap(); startDungeon(null, true); }
  };
  $('btn-howto').onclick = function () { openTutorial(null); };
  $('btn-retry').onclick = function () {
    var r = lastResult;
    if (r && r.mode === 'stage') start('stage', r.why === 'clear' ? Math.min(STG.COUNT, r.stage + 1) : r.stage);
    else start('normal');
  };
  $('btn-title').onclick = function () { show('title'); };
  $('btn-save').onclick = saveImage;
  /* やめる：たしかめ（はい／つづける）→ ステージは ステージえらびへ、エンドレス・今日の1回は タイトルへ。
     ステージは クリアに しない（★は 記録しない）。エンドレス・今日の1回は それまでの へや数を 記録（今日の1回は これで おしまい）。 */
  /* やり直す（v2.2）：ステージは 同じ ステージを さいしょから（まだ 打っていなければ すぐ・打ったあとは たしかめ。クリアにも 失敗にも ならない）。
     エンドレスは たしかめ → ここまでの へや数を 記録して あたらしく はじめる。今日の1回は 1日1回 なので ボタンを 出さない。 */
  var quitOpen = false, askKind = 'quit';
  function openQuit() { openAsk('quit'); }
  function openAsk(kind) {
    if (cur !== 'play' || !sim || sim.over) return;
    askKind = kind;
    quitOpen = true; hold = null; aim = null; keyAim = null;
    $('quit-title').textContent = kind === 'redo' ? 'やり直す？' : 'やめる？';
    $('quit-text').textContent = kind === 'redo'
      ? (mode === 'stage' ? 'ステージ' + stageNo + 'を さいしょから やり直すよ（クリアにも 失敗にも ならない）'
        : 'ここまでの ' + sim.rooms + 'へや で おわって、あたらしい エンドレスを はじめるよ')
      : mode === 'dungeon' && dgDaily ? '今日のダンジョンは これで おしまい。どんぐりは 半分（' + dailyAcorns(sim.acornTotal()) + 'こ）もちかえれるよ'
      : mode === 'dungeon' ? 'ここで おわる？ ここまでの どんぐり（' + sim.acornTotal() + 'こ）は もちかえれるよ'
      : mode === 'stage' ? 'ステージえらびに もどるよ（クリアには ならない）'
      : mode === 'daily' ? '今日の1回は これで おしまい（' + sim.rooms + 'へや で 記録）。タイトルに もどるよ'
      : 'ここまでの ' + sim.rooms + 'へや で おわって タイトルに もどるよ';
    $('quit-modal').hidden = false;
    $('quit-no').focus();
    bgmSync();
  }
  function closeQuit() { quitOpen = false; $('quit-modal').hidden = true; last = 0; bgmSync(); }
  function doRedo() {
    if (!sim || sim.over || mode === 'daily') return;
    clearTimeout(endTimer);
    if (mode === 'stage') { sim.over = 'quit'; start('stage', stageNo); return; }
    sim.over = 'quit';
    finish('quit', true);   // エンドレス：ここまでの へや数で ベストを くらべる
    start('normal');
  }
  function doQuit() {
    closeQuit();
    if (!sim || sim.over) return;
    if (askKind === 'redo') { doRedo(); return; }
    if (mode === 'dungeon') { sim.over = 'quit'; clearTimeout(endTimer); finishDungeon('quit'); return; }
    sim.over = 'quit'; clearTimeout(endTimer);
    var m = mode;
    finish('quit', true);
    show(m === 'stage' ? 'select' : 'title');
  }
  function onRedo() {
    if (cur !== 'play' || !sim || sim.over || mode === 'daily') return;
    // ステージで まだ 1発も 打っていない（とんでいない）なら たしかめ なしで すぐ
    if (mode === 'stage' && !sim.totalShots && !sim.k.moving) { doRedo(); return; }
    openAsk('redo');
  }
  $('btn-quit').onclick = openQuit;
  $('btn-redo').onclick = onRedo;
  $('quit-yes').onclick = doQuit;
  $('quit-no').onclick = closeQuit;
  $('quit-modal').addEventListener('click', function (e) { if (e.target === this) closeQuit(); });
  window.addEventListener('keydown', function (e) { if (quitOpen && e.key === 'Escape') { e.preventDefault(); closeQuit(); } });
  document.addEventListener('visibilitychange', function () { last = 0; });

  /* ---------- ダンジョン（v3・まとまり 1） ---------- */
  function heartSVG(full, lost) {
    return '<svg viewBox="0 0 24 22"' + (lost ? ' class="lost"' : '') + '><path d="M12 20.5 C4 15 1.5 11 1.5 7 C1.5 3.8 4 1.5 7 1.5 C9.2 1.5 11 2.8 12 4.5 C13 2.8 14.8 1.5 17 1.5 C20 1.5 22.5 3.8 22.5 7 C22.5 11 20 15 12 20.5Z" fill="' + (full ? '#F0604F' : lost ? '#F7C9C2' : '#fff') + '" stroke="#3A2A1E" stroke-width="2" stroke-linejoin="round"/>' + (full ? '<ellipse cx="7" cy="6.5" rx="2.4" ry="1.5" fill="rgba(255,255,255,.65)" transform="rotate(-30 7 6.5)"/>' : '') + '</svg>';
  }
  var dgPrevHearts = 0, runT0 = 0, runMs = 0;
  function dgHud(on) {
    $('scr-play').classList.toggle('dg', on);
    $('dg-floor').hidden = !on; $('dg-hearts').hidden = !on; $('dg-bar').hidden = !on;
    document.querySelector('.hud-score').hidden = on; $('goalbar').hidden = on;
    $('dg-veil').hidden = true; $('dg-banner').hidden = true;
  }
  function dgUpdateHud(force) {
    var s = sim, left = s.alive().length, bs = s.boss;
    var key = s.floor + '|' + s.hearts + '|' + s.heartsMax + '|' + left + '|' + s.acornTotal() + '|' + s.turns + '|' + JSON.stringify(s.pows) + '|' + (bs ? bs.hp + ',' + bs.angry : '');
    if (!force && key === hudKey) return;
    hudKey = key;
    $('dg-floor').textContent = bs ? 'BOSS' : 'B' + s.floor;
    $('dg-floor').classList.toggle('boss', !!bs);
    $('dg-floor').setAttribute('aria-label', 'B' + s.floor + (bs ? ' ボス' : ''));
    $('dg-bar').classList.toggle('boss', !!bs); $('dg-boss').hidden = !bs;
    if (bs) {   // ボスの HP バー（2行目の かわり）
      $('dg-boss-name').textContent = bs.name; $('dg-boss-hp').textContent = bs.hp + '/' + bs.max;
      $('dg-boss-fill').style.width = (100 * bs.hp / bs.max) + '%';
      $('dg-boss-bar').setAttribute('aria-valuenow', bs.hp); $('dg-boss-bar').setAttribute('aria-valuemax', bs.max);
      $('dg-boss').classList.toggle('angry', !!bs.angry);
    }
    var h = '', mx = Math.max(s.heartsMax, s.hearts);
    for (var i = 0; i < mx; i++) h += heartSVG(i < s.hearts, i >= s.hearts && i < dgPrevHearts);
    $('dg-hearts').innerHTML = h; $('dg-hearts').setAttribute('aria-label', 'ハート ' + s.hearts + '/' + mx);
    dgPrevHearts = s.hearts;
    $('dg-left').textContent = left; $('dg-acorn').textContent = s.acornTotal(); $('dg-turn').textContent = s.turns; $('dg-cap').textContent = s.pwCap;
    // もっている ちから：アイコン（とった じゅん・入りきらない ぶんは +n）。タップで 一覧
    var pk = s.picks, maxI = window.innerWidth < 360 ? 3 : 5, ic = '';
    pk.slice(0, pk.length > maxI ? maxI - 1 : maxI).forEach(function (id) { var P = D.POWERS[id], l = s.lv(id); ic += '<i class="' + P.rar + '" title="' + P.name + '">' + P.ic + (l > 1 ? '<sub>' + l + '</sub>' : '') + '</i>'; });
    if (pk.length > maxI) ic += '<i class="more">+' + (pk.length - maxI + 1) + '</i>';
    $('dg-pows').innerHTML = ic; $('dg-pows').hidden = !pk.length; $('dg-capbox').hidden = !!pk.length;
  }
  /* ちからの 一覧（一時停止） */
  var listOpen = false;
  function powCanvas(c, id, px) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(px * dpr); c.height = Math.round(px * dpr);
    var g = c.getContext('2d'); g.setTransform(px * dpr / 86, 0, 0, px * dpr / 86, 0, 0); D.drawPowerIcon(g, id);
  }
  function openPows() {
    if (cur !== 'play' || mode !== 'dungeon' || !sim) return;
    listOpen = true; hold = null; aim = null; keyAim = null;
    var s = sim, h = '';
    s.picks.forEach(function (id) { var P = D.POWERS[id], l = s.lv(id); h += '<div class="row"><canvas data-k="' + id + '"></canvas><div><b>' + P.name + '</b><small>Lv' + l + (l >= P.max ? '（最大）' : '') + '</small><br>' + P.eff(l).replace(/<b>[^<]*→ /g, '<b>') + '</div></div>'; });
    $('pows-list').innerHTML = h || '<div class="none">まだ ない。へやを クリアすると えらべるよ</div>';
    [].forEach.call($('pows-list').querySelectorAll('canvas'), function (c) { powCanvas(c, c.getAttribute('data-k'), 44); });
    $('pows-modal').hidden = false; $('pows-close').focus(); bgmSync();
  }
  function closePows() { listOpen = false; $('pows-modal').hidden = true; last = 0; bgmSync(); }
  $('dg-pows').onclick = function (e) { e.stopPropagation(); SND.tap(); openPows(); };
  $('pows-close').onclick = closePows;
  $('pows-modal').addEventListener('click', function (e) { if (e.target === this) closePows(); });
  /* 帯（ボスの 登場・たおした・やすみ部屋） */
  var banT = 0;
  function banner(sub, main, cls, ms) {
    var b = $('dg-banner');
    $('dg-banner-sub').textContent = sub; $('dg-banner-main').textContent = main;
    b.className = 'dg-banner' + (cls ? ' ' + cls : ''); b.hidden = false;
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; b.style.animationDuration = (ms || 1800) + 'ms';
    clearTimeout(banT); banT = setTimeout(function () { b.hidden = true; }, ms || 1800);
  }
  /* フロアに 入った とき：ボスは 上から ドスン（1.8秒 打てない）・やすみ部屋は 2択・たからの へやは おしらせ */
  function enterFloor(first) {
    var s = sim, f = s.floor;
    bgmSync();   // ボスの フロアは ボス戦の曲へ
    if (s.kind !== 'normal') { clearTimeout(warnTimer); $('warn').className = 'warn'; }
    if (s.kind === 'boss') {
      s.introT = D.INTRO_T;
      banner('BOSS', s.boss.name, '', 1800);
      SND.dFloorIn(true);
    } else if (s.kind === 'rest') {
      banner('B' + f, 'やすみ部屋', 'rest', 1200);
      SND.dRest();
      showRest();
    } else if (s.kind === 'treasure') {
      banner('B' + f, 'たからの へや', 'gold', 1200); SND.dFloorIn(false);
      showWarn('スイッチで とびらを ひらこう', 2200, 'info');
    } else {   // フロアの はじめの「B7」帯（1.2秒・打つのは じゃましない）
      var nw = D.ORDER.filter(function (t) { return D.ETYPES[t].from === f; })[0];
      banner(nw && !first ? 'あたらしい テキ' : 'テキ ' + s.alive().length + '体', 'B' + f, 'floor', 1200); SND.dFloorIn(false);
      if (nw && !first) showWarn('あたらしい テキ「' + D.ETYPES[nw].name + '」', 2000, 'info');
    }
  }
  /* やすみ部屋：「ハート +3」か「ちからを 1まい」（どちらも 2回 タップで 決定） */
  function showRest() {
    var s = sim;
    $('dg-veil-tag').textContent = 'B' + s.floor + ' やすみ部屋';
    $('dg-veil-title').textContent = 'ひとやすみ。どちらか 1つ';
    $('dg-veil-gain').innerHTML = '<span>ハート<b>' + s.hearts + '/' + s.heartsMax + '</b></span><span>どんぐり<b>' + s.acornTotal() + '</b></span>';
    $('dg-cards').hidden = false; $('dg-acts').hidden = false; $('btn-dg-next').hidden = true;
    $('dg-veil').hidden = false;
    renderOpts();
  }
  function renderOpts() {
    var s = sim, box = $('dg-cards'), nh = Math.min(s.heartsMax, s.hearts + D.REST_HEARTS);
    cardList = ['@heart', '@pow']; cardSel = -1;
    var O = { '@heart': ['ハート +' + D.REST_HEARTS, s.hearts + ' → ' + nh, 'ハートを <b>' + D.REST_HEARTS + '</b> 回ふく（最大 ' + s.heartsMax + ' まで）'],
      '@pow': ['ちからを 1まい', '3まいから', 'ちから カードを <b>3まい</b> から 1まい えらぶ'] };
    box.innerHTML = cardList.map(function (id, i) {
      return '<button class="pcard opt" type="button" role="option" aria-selected="false" data-i="' + i + '"><canvas data-k="' + id + '"></canvas><div><span class="rar">やすむ</span><h3>' + O[id][0] + '<small>' + O[id][1] + '</small></h3><p>' + O[id][2] + '</p></div></button>';
    }).join('');
    var px = window.innerHeight <= 600 ? 46 : window.innerHeight <= 700 ? 58 : 80, dpr = Math.min(2, window.devicePixelRatio || 1);
    [].forEach.call(box.querySelectorAll('canvas'), function (c) { c.width = Math.round(px * dpr); c.height = Math.round(px * dpr); var g = c.getContext('2d'); g.setTransform(px * dpr / 86, 0, 0, px * dpr / 86, 0, 0); D.drawOptIcon(g, c.getAttribute('data-k')); });
    [].forEach.call(box.querySelectorAll('.pcard'), function (b) { b.onclick = function () { pickCard(+b.getAttribute('data-i')); }; });
    $('btn-dg-pick').disabled = true; $('btn-dg-reroll').hidden = true;
  }
  /* ちから カード 3まい：タップで えらぶ → もう一度 タップ（か「これにする」）で 決定。えらびなおしは 1ランに 1回 */
  var cardList = [], cardSel = -1, cardRoll = 0;
  function renderCards() {
    var s = sim, box = $('dg-cards');
    cardList = s.cards(cardRoll); cardSel = -1;
    box.innerHTML = cardList.map(function (id, i) {
      var P = D.POWERS[id], l = s.lv(id), rn = { n: 'ふつう', r: 'レア', s: 'すごい' }[P.rar];
      return '<button class="pcard ' + P.rar + '" type="button" role="option" aria-selected="false" data-i="' + i + '"><canvas data-k="' + id + '"></canvas><div><span class="rar">' + rn + '</span><h3>' + P.name + '<small>' + (l ? 'Lv' + l + ' → Lv' + (l + 1) : 'Lv1') + '</small></h3><p>' + P.eff(l + 1) + '</p></div></button>';
    }).join('');
    var px = window.innerHeight <= 600 ? 46 : window.innerHeight <= 700 ? 58 : 80;
    [].forEach.call(box.querySelectorAll('canvas'), function (c) { powCanvas(c, c.getAttribute('data-k'), px); });
    [].forEach.call(box.querySelectorAll('.pcard'), function (b) { b.onclick = function () { pickCard(+b.getAttribute('data-i')); }; });
    $('btn-dg-pick').disabled = true; $('btn-dg-reroll').hidden = false;
    $('btn-dg-reroll').disabled = s.rerolls <= 0;
    $('dg-reroll-n').textContent = 'のこり ' + s.rerolls;
  }
  function pickCard(i) {
    if (!cardList[i]) return;
    if (cardSel === i) { confirmCard(); return; }
    SND.dCardSel(); cardSel = i;
    [].forEach.call($('dg-cards').querySelectorAll('.pcard'), function (b, j) {
      b.classList.toggle('pick', j === i); b.setAttribute('aria-selected', j === i ? 'true' : 'false');
      var t = b.querySelector('.tick'); if (t) t.remove();
      if (j === i) b.insertAdjacentHTML('beforeend', '<span class="tick">えらんだ</span>');
    });
    $('btn-dg-pick').disabled = false;
  }
  function confirmCard() {
    if (cardSel < 0 || !sim) return;
    var id = cardList[cardSel];
    if (id === '@heart' || id === '@pow') {   // やすみ部屋の 2択
      if (!sim.restChoose(id === '@heart' ? 'heart' : 'pow')) return;
      if (id === '@heart') SND.dRest(); else SND.dCard();
      cardList = []; cardSel = -1;
      if (id === '@heart') { showWarn('ハート +' + sim.restGot + '！', 1200, 'good'); dgNext(); return; }
      cardRoll = 0; $('dg-veil-title').textContent = 'ちからを 1つ えらぶ';
      renderCards(); return;
    }
    if (!sim.cleared) return;
    sim.takePow(id); SND.dCard();
    showWarn(D.POWERS[id].name + ' Lv' + sim.lv(id) + '！', 1200, 'good');
    cardList = []; cardSel = -1;
    dgNext();
  }
  function rerollCards() {
    if (!sim || sim.rerolls <= 0 || !cardList.length || cardList[0].charAt(0) === '@') return;
    sim.rerolls--; cardRoll++; SND.dReroll();
    renderCards();
  }
  $('btn-dg-pick').onclick = confirmCard;
  $('btn-dg-reroll').onclick = rerollCards;
  var dgEvents = {
    shoot: function (p) { SND.shoot(p); feel.shotHit = false; },
    wall: function (imp) { SND.wall(imp); },
    pad: function () { SND.pad(); },
    brk: function () { SND.brk(); },
    hit: function (d) { SND.dHit(d, sim.pwCap); hitJoy(); },
    kill: function () { SND.dKill(); hitJoy(); },
    crit: function () { SND.dCrit(); hitJoy(); },
    dud: function () { SND.dDud(); setMood('worry', 900); },
    stop: function () { if (!feel.shotHit && !sim.over && !moodNow()) setMood('worry', 1100); },
    acorn: function () { SND.sw(); },
    fall: function () { SND.fall(); setMood('worry', 1600, 'surprised', 'flinch', 480); showWarn('おちた！ ハート −1', 1100); },
    hurt: function (h, why) { SND.dHurt(why === 'big'); setMood('worry', 1300, 'surprised', 'flinch'); try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {} },
    clang: function () { SND.dClang(); },
    boom: function () { SND.dBoom(); },
    spawn: function () { SND.dSpawn(); },
    slam: function () { SND.dSlam(false); },
    enemyTurn: function (r) {
      SND.dAtk(r.types);
      if (r.attacks && !r.hits) { SND.dSafe(); showWarn('よけた！', 800, 'good'); }
      if (r.warn && !r.hits) SND.dWarn();
    },
    sw: function () { SND.sw(); showWarn('とびらが ひらいた', 1000, 'info'); },
    chest: function () { SND.dChest(); hitJoy(); showWarn('たからばこ！ どんぐり +' + D.CHEST_ACORNS, 1300, 'good'); },
    weak: function () { SND.star(4); },
    angry: function (e) { SND.undo(); showWarn(e.name + 'が おこった！ カウントが へる', 1500); },
    bigAttack: function () { SND.dRocks(); try { if (navigator.vibrate) navigator.vibrate([40, 30, 80]); } catch (e) {} },
    land: function () { SND.dSlam(true); try { if (navigator.vibrate) navigator.vibrate(80); } catch (e) {} },
    bossDown: function (e) { bgmSync(); SND.best(); fanfare(); setMood('joy', 2500, 'proud', 'cheer'); banner('たおした！', e.name, 'win', 1800); kyuSay('やったー！ ' + e.name + 'を たおした', { pos: 'top', ms: 1600 }); },
    allDown: function (f) { SND.room(); if (!(moodNow() && feel.face === 'proud')) setMood('joy', 2000, 'happy', 'cheer');   // ボス げきはの えっへんは そのまま
      showWarn('ぜんぶ たおした！', 1000, 'good'); var sd = sim.seed; if (f < D.FLOORS) setTimeout(function () { D.genFloor(sd, f + 1); }, 60); },   // つぎの へやを 先に 作っておく
    floorClear: function (f) {
      SND.dFloor(); fanfare();
      var s = sim;
      var bossF = s.kind === 'boss';
      $('dg-veil-tag').textContent = bossF ? 'B' + f + ' ボス たおした' : 'B' + f + ' クリア';
      $('dg-veil-gain').innerHTML = (bossF ? '<span>ボス<b>+' + D.BOSS_ACORNS + '</b></span>' : '') + '<span>どんぐり<b>' + s.acornTotal() + '</b></span><span>ハート<b>' + s.hearts + '</b></span><span>ターン<b>' + s.turn + '</b></span>';
      cardRoll = 0; cardList = [];
      var isLast = f >= D.FLOORS, any = !isLast && s.cards(0).length > 0;
      $('dg-veil-title').textContent = isLast ? 'さいごの フロアを クリア！' : any ? (bossF ? 'ごほうび：ちからを 1つ（レア いじょう あり）' : 'ちからを 1つ えらぶ') : 'ぜんぶ たおした！';
      $('dg-cards').hidden = !any; $('dg-acts').hidden = !any; $('btn-dg-next').hidden = any;
      $('btn-dg-next').textContent = isLast ? 'けっかへ' : 'B' + (f + 1) + ' へ すすむ';
      $('dg-veil').hidden = false;
      if (any) renderCards(); else $('btn-dg-next').focus();
    },
    newFloor: function (f) {
      hudKey = ''; saveRun(); feel.mood = null;
      enterFloor(false);
    },
    over: function (why) {
      if (why === 'win') setMood('joy', 0, 'proud', 'cheer'); else setMood('worry', 0, 'sad');
      if (why === 'dead') SND.dOver(); else if (why === 'win') SND.best(); else SND.over();
      endTimer = setTimeout(function () { finishDungeon(why); }, why === 'win' ? 300 : 1000);
    }
  };
  var dgDaily = false, dgDate = '';
  function runKey() { return dgDaily ? 'dg.drun' : 'dg.run'; }
  function dailyAcorns(n) { return Math.max(5, Math.floor(n / 2)); }   // 今日のダンジョンは どんぐり 半分・最低 5
  function saveRun() {
    if (!sim || mode !== 'dungeon' || sim.over) return;
    var d = sim.saveData(); d.ms = runMs + (performance.now() - runT0);
    if (dgDaily) { d.daily = true; d.date = dgDate; }
    store.set(runKey(), d);
  }
  function startDungeon(save, daily) {
    clearTimeout(endTimer);
    mode = 'dungeon'; stageNo = 0;
    dgDaily = !!(daily || (save && save.daily)); dgDate = save && save.date || jstDate();
    var seed = save ? save.seed : dgDaily ? dgDailySeed(dgDate) : (((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0) || 7);
    if (!save && !dgDaily && window.__hipSeed) seed = window.__hipSeed >>> 0;
    if (dgDaily && !save) store.set('dg.daily', { date: dgDate, started: true, done: false, floor: 1, score: 0 });   // はじめた 時点で 今日の分
    var o = save ? Object.assign({}, save) : { seed: seed, floor: 1 };
    o.events = dgEvents;
    sim = new D.DSim(o); feelReset();
    runT0 = performance.now(); runMs = save && save.ms ? save.ms : 0;
    hold = null; aim = null; keyAim = null; fast = false; tip = null;
    dgHud(true);
    $('mode-tag').textContent = dgDaily ? '今日のダンジョン ' + dgDate.slice(5).replace('-', '/') : 'ダンジョン';
    $('warn').className = 'warn';
    $('btn-redo').hidden = true;   // ダンジョンでは 出さない（ローグライト）
    dgPrevHearts = sim.hearts;
    show('play');
    hudKey = ''; updateHud(true);
    saveRun();
    if (!save) { var m = dgMeta(); m.runs++; store.set('dg', m); }
    showWarn(save ? 'つづきから B' + sim.floor : 'B1：テキを ぜんぶ たおそう', 1500, 'info');
    if (!save && sim.floor === 1) kyuSay('かべで はね返るほど 強くなるよ！', { ms: 2400 });
    enterFloor(true);
    window.__hipStartedAt = performance.now();
  }
  function dgNext() {
    if (!sim || mode !== 'dungeon' || !sim.cleared || sim.over) return;
    $('dg-veil').hidden = true;
    if (!sim.nextFloor()) return;   // B30 の あと：おわり（'win'）
    hold = null; aim = null; fast = false; tip = null;
    updateHud(true);
  }
  function finishDungeon(why) {
    if (!sim || mode !== 'dungeon') return;
    clearTimeout(endTimer);
    if (!sim.over) sim.over = why;
    var s = sim, m = dgMeta(), full = s.acornTotal(), got = dgDaily ? dailyAcorns(full) : full, sc = s.runScore();
    var reached = s.floor, nb = !dgDaily && (reached > m.best.floor || (reached === m.best.floor && sc > m.best.score));   // ベストは ふつうの ダンジョン だけ
    m.acorns += got;
    if (nb) m.best = { floor: reached, score: sc };
    store.set('dg', m);
    store.del(runKey());
    if (dgDaily) store.set('dg.daily', { date: dgDate, started: true, done: true, floor: reached, score: sc, why: why });
    lastResult = { mode: 'dungeon', daily: dgDaily, why: why, floor: reached, score: sc, kills: s.kills, bosses: s.bosses, turns: s.turns, acorns: Object.assign({}, s.acorns), got: got, full: full, total: m.acorns,
      newBest: nb && reached > 1, hearts: s.hearts, pows: Object.assign({}, s.pows), picks: s.picks.slice(), ms: runMs + (performance.now() - runT0), date: dgDaily ? dgDate : jstDate() };
    try { lastResult.snap = snapshot(); } catch (e) { lastResult.snap = null; }
    renderDres();
    show('dres');
    if (lastResult.newBest) setTimeout(function () { SND.best(); }, 450);
  }
  function renderDres() {
    var r = lastResult, rk = D.rankOf(r.floor), sec = Math.round(r.ms / 1000);
    $('dres-mode').textContent = r.daily ? '今日のダンジョン（' + r.date.slice(5).replace('-', '/') + '）' : 'ダンジョン';
    $('dres-mode').classList.toggle('daily', !!r.daily);
    $('btn-dres-retry').textContent = r.daily ? 'ダンジョンで もう一回' : 'もう一回';
    $('dres-reason').textContent = r.why === 'win' ? 'B' + r.floor + ' まで クリア！' : r.why === 'quit' ? 'B' + r.floor + ' で おわりに した' : 'B' + r.floor + ' で ハートが なくなった';
    $('dres-reason').classList.toggle('good', r.why === 'win');
    var n = $('dres-num'); n.innerHTML = '<span class="b">B</span>' + r.floor;
    n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
    $('dres-grade').innerHTML = '<b>' + rk[0] + '</b><span>' + rk[1] + '</span>';
    $('dres-newbest').hidden = !r.newBest;
    resKyu('dres-kyu', r.why === 'win' || r.newBest ? 'proud' : r.why === 'dead' ? 'sad' : 'wink');
    $('dres-stats').innerHTML = '<div><b>' + r.kills + '</b><span>たおした</span></div><div><b>' + (r.bosses || 0) + '</b><span>ボス</span></div><div><b>' + r.score + '</b><span>スコア</span></div><div><b>' + Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2) + '</b><span>じかん</span></div>';
    $('dres-loot').innerHTML = '<div class="row"><i class="acorn-ic"></i><span class="big">+' + r.got + '<small>どんぐり</small></span><span class="tot">もちもの<b>' + r.total + '</b></span></div>' +
      '<div class="split"><span>テキ<b>' + r.acorns.enemy + '</b></span><span>フロア<b>' + r.acorns.floor + '</b></span><span>われる箱<b>' + r.acorns.box + '</b></span>' + (r.acorns.boss ? '<span>ボス<b>' + r.acorns.boss + '</b></span>' : '') + (r.acorns.chest ? '<span>たからばこ<b>' + r.acorns.chest + '</b></span>' : '') + '</div>' +
      (r.picks && r.picks.length ? '<div class="dres-pows"><span>ちから</span>' + r.picks.map(function (id) { var P = D.POWERS[id]; return '<i class="' + P.rar + '" title="' + P.name + '">' + P.ic + (r.pows[id] > 1 ? '<sub>' + r.pows[id] + '</sub>' : '') + '</i>'; }).join('') + '</div>' : '') +
      (r.daily ? '<div class="half">今日のダンジョンは どんぐり 半分（' + r.full + ' → ' + r.got + '）</div>' : '') + unlockGauge(r) +
      '<div class="note">どんぐりで「ちから」や きせかえを 解放（キュッポの へやは つぎの 版）</div>';
  }
  /* つぎの 解放 まで の ゲージ（30／80／150 どんぐり）。この ランで 線を こえたら「解放できる！」 */
  function unlockGauge(r) {
    var tot = r.total, nx = UNLOCKS.filter(function (t) { return t > tot; })[0], crossed = UNLOCKS.some(function (t) { return t > tot - r.got && t <= tot; });
    var pct = nx ? Math.round(100 * tot / nx) : 100;
    return '<div class="gauge"><span>' + (nx ? 'つぎの 解放' : '解放') + '</span><div class="bar" role="progressbar" aria-valuenow="' + tot + '" aria-valuemax="' + (nx || tot) + '"><i style="width:' + pct + '%"></i></div><b>' + (nx ? tot + '/' + nx : tot) + '</b></div>' +
      (crossed ? '<div><span class="unlock">解放できる！</span></div>' : '');
  }
  /* 入口 */
  var gateRaf = 0;
  function renderGate() {
    var m = dgMeta(), r = dgRun();
    $('dgn-acorns').innerHTML = '<i class="acorn-ic"></i>' + m.acorns;
    $('dgn-best').innerHTML = m.best.floor ? 'ベスト<b>B' + m.best.floor + '</b>（' + D.rankOf(m.best.floor)[0] + '）' : 'まだ もぐって いない';
    $('btn-dgn-cont').hidden = !r;
    if (r) $('dgn-cont-sub').textContent = 'B' + r.floor + ' の はじめから・ハート ' + r.hearts;
    $('btn-dgn-new').classList.toggle('primary', !r);
    $('dgn-new-sub').textContent = r ? 'B1 から（いまの つづきは きえる）' : 'B1 から・ハート ' + D.HEARTS;
    cancelAnimationFrame(gateRaf); gateRaf = requestAnimationFrame(drawGate);
  }
  function drawGate(ts) {
    if (cur !== 'dgn') return;
    gateRaf = requestAnimationFrame(drawGate);
    var c = $('dgn-cv'), box = c.parentNode, w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    var g = c.getContext('2d'), t = ts / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    var bx = 18, by = 6, bw = w - 36, bh = h - 12;
    g.fillStyle = '#D9C4A0'; g.strokeStyle = A.INK; g.lineWidth = 3;
    g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, bh, 16); else g.rect(bx, by, bw, bh); g.fill();
    g.save(); g.clip();
    for (var y = by + 4, row = 0; y < by + bh; y += 40, row++) for (var x = bx + 4 - (row % 2) * 30; x < bx + bw; x += 60) { g.fillStyle = (row + x) % 3 ? '#EBDDC2' : '#E4D3B4'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, 56, 36, 6); else g.rect(x, y, 56, 36); g.fill(); }
    g.restore();
    g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, bh, 16); else g.rect(bx, by, bw, bh);
    g.lineWidth = 8; g.strokeStyle = '#C98A4B'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = A.INK; g.stroke();
    var cy = by + bh * 0.55, s = Math.min(1.4, bh / 120);
    [['pomu', 0.16], ['toge', 0.82], ['fuwa', 0.66]].forEach(function (q, i) {
      g.save(); g.translate(bx + bw * q[1], cy + (i === 2 ? -bh * 0.25 : 0) + Math.sin(t * 2 + i) * 3); g.scale(s, s); D.drawEnemyIcon(g, q[0], 0, 0); g.restore();
    });
    var ph = (t % 2.4) / 2.4, kx = bx + bw * (0.44 + 0.05 * Math.sin(ph * Math.PI * 2)), ky = cy + bh * 0.12 - Math.abs(Math.sin(ph * Math.PI * 2)) * bh * 0.12;
    A.kyuppo(g, kx, ky, 18 * s, { face: 'pull', rot: Math.sin(t * 3) * 0.2 });
  }
  $('btn-dgn-back').onclick = function () { show('title'); };
  $('btn-dgn-howto').onclick = function () { SND.tap(); openTutorial(null, true); };
  $('btn-dgn-new').onclick = function () { SND.tap(); if (!settings.dgTutDone) openTutorial('dgnew', true); else startDungeon(null); };
  $('btn-dgn-cont').onclick = function () { var r = dgRun(); SND.tap(); startDungeon(r); };
  $('btn-dg-next').onclick = function () { SND.tap(); dgNext(); };
  $('btn-dres-retry').onclick = function () { startDungeon(null); };   // 今日のダンジョンの あとも ふつうの ダンジョン
  $('btn-dres-save').onclick = saveImage;
  $('btn-dres-gate').onclick = function () { show('dgn'); };
  $('btn-dres-title').onclick = function () { show('title'); };
  window.addEventListener('keydown', function (e) {
    if (listOpen) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); closePows(); } return; }
    if (cur !== 'play' || mode !== 'dungeon' || !sim || quitOpen) return;
    var veil = !$('dg-veil').hidden;
    if ((e.key === 'f' || e.key === 'F') && sim.k.moving) fast = true;
    else if (veil && cardList.length && /^[123]$/.test(e.key)) { e.preventDefault(); var ci = +e.key - 1; if (cardSel !== ci) pickCard(ci); }
    else if (veil && cardList.length && e.key === 'Enter') { e.preventDefault(); if (cardSel >= 0) confirmCard(); }
    else if (veil && cardList.length && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); rerollCards(); }
    else if (e.key === 'Enter' && veil) { e.preventDefault(); dgNext(); }
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && mode === 'dungeon' && cur === 'play' && sim && !sim.over) { var d = store.get(runKey(), null); if (d && d.floor === sim.floor) { d.ms = runMs + (performance.now() - runT0); store.set(runKey(), d); } } });

  /* ---------- キット（?tutorial=1） ---------- */
  function tutorialFromKit() {
    if (cur === 'dgn' || (cur === 'play' && mode === 'dungeon')) { openTutorial(null, true); return; }   // ダンジョンの 画面では ダンジョンの 遊び方
    if (cur !== 'title') show('title');
    openTutorial('stage');   // おわったら つぎの ステージ（はじめての 人は ステージ 1）を すぐ はじめる。ダンジョンの 遊び方は ダンジョンを はじめて ひらく とき（btn-dungeon）
    kyuSay('まずは遊び方だよ。3つだけ！', { pos: 'top' });
  }
  K.onTutorial = tutorialFromKit;
  if (/[?&]tutorial=1(&|$)/.test(location.search)) {
    addEventListener('load', function () { setTimeout(function () { if (!K.ready && $('tut').hidden) tutorialFromKit(); }, 0); });
  }

  /* ---------- テスト用の入口 ---------- */
  window.__hip = {
    sim: function () { return sim; }, screen: function () { return cur; }, start: start, finish: finish, music: function () { return MUS ? MUS.info() : null; },
    stars: starsMap, totalStars: totalStars, unlocked: unlocked, result: function () { return lastResult; },
    jstDate: jstDate, dailySeed: dailySeed, best: best, makeCard: function () { return makeCard(); }, rankOf: rankOf,
    aim: function () { return aim; }, view: function () { return view.s; },
    feel: function () { return { mood: moodNow(), face: faceNow(), pose: feel.pose ? feel.pose.name : null, trail: feel.trail.length, one: feel.one ? feel.one.pts.length : 0 }; },
    startDungeon: startDungeon, finishDungeon: finishDungeon, dgMeta: dgMeta, dgRun: dgRun, dgDailySeed: dgDailySeed, dgDailyRec: dgDailyRec, dgDailyRun: dgDailyRun, daily: function () { return dgDaily; }, makeDgCard: function () { return makeDgCard(); }, nextFloor: dgNext, cards: function () { return cardList.slice(); }, pickCard: pickCard, listOpen: function () { return listOpen; }, fast: function () { return fast; }, tip: function () { return tip; }
  };

  show('title');
  requestAnimationFrame(frame);
})();
