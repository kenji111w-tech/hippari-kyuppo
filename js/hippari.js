/* ひっぱりキュッポ：画面・操作・記録 */
(function () {
  'use strict';
  var S = window.HippariSim, A = window.HippariArt, SND = window.HippariSound, STG = window.HippariStages;
  var $ = function (id) { return document.getElementById(id); };
  var K = window.KyuppoBrand = window.KyuppoBrand || {};
  function kyuSay(t, o) { try { var k = window.KyuppoBrand; if (k && k.say) k.say(t, o); } catch (e) {} }

  /* ---------- 記録（hippari. で始まるキーだけ） ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('hippari.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('hippari.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var settings = Object.assign({ mute: false, tutDone: false }, store.get('settings', {}));
  function saveSettings() { store.set('settings', settings); }
  function best() { return +store.get('best', 0) || 0; }
  function starsMap() { var m = store.get('stars', {}); return m && typeof m === 'object' ? m : {}; }
  function starsOf(n) { return +starsMap()[n] || 0; }
  function totalStars() { var m = starsMap(), t = 0; for (var k in m) t += +m[k] || 0; return t; }
  function unlocked(n) { return n === 1 || starsOf(n - 1) > 0 || starsOf(n) > 0; }
  function nextStage() { for (var n = 1; n <= STG.COUNT; n++) if (!starsOf(n)) return n; return STG.COUNT; }

  function jstDate(now) { return new Date((now == null ? Date.now() : now) + 9 * 3600e3).toISOString().slice(0, 10); }
  function dailySeed(date) { return S.hashStr('hippari-kyuppo-daily-' + date); }
  function dailyRec() { var r = store.get('daily', null); return r && r.date === jstDate() ? r : null; }

  /* ---------- 画面 ---------- */
  var scr = { title: $('scr-title'), select: $('scr-select'), play: $('scr-play'), result: $('scr-result') };
  var cur = 'title';
  function show(name) {
    for (var k in scr) scr[k].hidden = k !== name;
    cur = name;
    if (quitOpen) closeQuit();
    try { if (K.setPlaying) K.setPlaying(name === 'play'); } catch (e) {}
    if (name === 'play') fit();
    if (name === 'title') { fitHero(); refreshTitle(); }
    if (name === 'select') renderSelect();
  }

  /* ---------- 音 ---------- */
  function applyMute() {
    SND.setMuted(settings.mute);
    $('btn-sound').textContent = settings.mute ? '音 オフ' : '音 オン';
    $('btn-sound').setAttribute('aria-pressed', String(!settings.mute));
    $('btn-sound2').textContent = settings.mute ? '消音' : '音';
    $('btn-sound2').classList.toggle('off', settings.mute);
  }
  function toggleMute() { settings.mute = !settings.mute; saveSettings(); applyMute(); if (!settings.mute) SND.tap(); }
  $('btn-sound').onclick = toggleMute;
  $('btn-sound2').onclick = toggleMute;
  applyMute();

  /* ---------- タイトル ---------- */
  function refreshTitle() {
    $('best-num').textContent = best();
    var r = dailyRec(), b = $('btn-daily');
    if (r && r.done) { b.classList.add('done'); $('daily-sub').textContent = '今日の記録 ' + r.score + 'へや・あしたまた'; }
    else if (r && r.started) { b.classList.add('done'); $('daily-sub').textContent = '今日はもう遊んだよ・あしたまた'; }
    else { b.classList.remove('done'); $('daily-sub').textContent = '日替わり・1日1回'; }
    $('stage-sub').textContent = '★ ' + totalStars() + ' / ' + STG.COUNT * 3 + '　つぎは ' + nextStage();
  }

  /* ---------- ステージえらび（20ずつの しょう＝ページ） ---------- */
  var PAGE = STG.CHAPTER || 20, selPage = -1;
  function pages() { return Math.ceil(STG.COUNT / PAGE); }
  function pageOf(n) { return Math.floor((n - 1) / PAGE); }
  function renderSelect() {
    var nx = nextStage(), m = starsMap(), np = pages();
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
      html += '<button class="' + cls + '" data-n="' + n + '"' + (n % 10 === 0 && n > 30 ? ' data-cut="1"' : '') + (lk2 ? ' aria-disabled="true"' : '') + ' aria-label="ステージ' + n + (st ? ' ★' + st : lk2 ? ' まだ' : '') + '">' + n + '<i>' + star + '</i></button>';
    }
    $('sel-grid').innerHTML = html;
    $('sel-stars').textContent = '★ ' + totalStars();
  }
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
  var events = {
    shoot: function (p) { SND.shoot(p); },
    wall: function (imp) { SND.wall(imp); },
    pad: function () { SND.pad(); },
    star: function (n) { SND.star(n); if (n === 3) kyuSay('3コンボ！ びよーん', { pos: 'top', ms: 1300 }); },
    target: function () { SND.target(); },
    brk: function () { SND.brk(); },
    fall: function () { SND.fall(); showWarn('おちた！ スタート台へ', 1100); },
    sw: function () { SND.sw(); showWarn('とびらが ひらいた', 1100, 'info'); },
    flag: function () { SND.flag(); },
    undo: function () { SND.undo(); showWarn('1回で ' + sim.goal.combo + 'つ以上 とってね', 1300, 'info'); },
    room: function (n) { SND.room(); showWarn('へや ' + n + ' クリア！', 900, 'good'); },
    newRoom: function () { hudKey = ''; },
    over: function (why) {
      if (why === 'clear') { SND.best(); showWarn('クリア！', 0, 'good'); kyuSay('クリア！ ひっぱり上手〜', { pos: 'top', ms: 1500 }); }
      else SND.over();
      endTimer = setTimeout(function () { finish(why); }, why === 'clear' ? 1100 : 900);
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
    hold = null; aim = null; keyAim = null;
    $('mode-tag').textContent = mode === 'daily' ? '今日の1回 ' + jstDate().slice(5).replace('-', '/') : mode === 'stage' ? '' : 'エンドレス';
    $('warn').className = 'warn';
    $('score-unit').textContent = mode === 'stage' ? '点' : 'へや';
    $('btn-redo').hidden = mode === 'daily';   // 今日の1回は 1日1回（やり直せない）
    show('play');
    hudKey = '';
    updateHud(true);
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
  window.addEventListener('resize', function () { if (cur === 'play') fit(); if (cur === 'title') fitHero(); });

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
    if (!sim || quitOpen || !sim.canShoot()) return;
    e.preventDefault();
    var p = world(e);
    hold = { x: p.x, y: p.y, id: e.pointerId }; keyAim = null;
    setAim(0, 0);
    try { stage.setPointerCapture(e.pointerId); } catch (er) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!hold || !sim) return;
    var p = world(e);
    setAim(p.x - hold.x, p.y - hold.y);
  });
  function release(e) {
    if (!hold || !sim) return;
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
    if (cur !== 'play' || !sim || quitOpen || !sim.canShoot()) return;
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
  function progText() {
    return sim.progress().map(function (p) { return p.k === 'flag' ? (p.v ? '旗✓' : '旗') : (p.k === 'star' ? '★' : 'まと') + p.v + '/' + p.n; }).join(' ');
  }
  function updateHud(force) {
    if (!sim) return;
    var sc = mode === 'stage' ? sim.score : sim.rooms;
    var no = mode === 'stage' ? stageNo : sim.room, left = sim.left(), prog = progText();
    var key = sc + '|' + no + '|' + left + '|' + prog + '|' + sim.shotStars;
    if (!force && key === hudKey) return;
    hudKey = key;
    $('score').textContent = sc;
    $('combo').textContent = sim.shotStars >= 2 ? sim.shotStars + 'コンボ' : '';
    $('goal-no').textContent = mode === 'stage' ? no : 'へや' + no;
    $('goal-text').textContent = STG.goalText(sim.goal);
    $('goal-prog').textContent = prog;
    $('goal-prog').classList.toggle('done', sim.goalDone());
    $('goal-left').textContent = left;
    $('goal-left').parentNode.classList.toggle('low', left <= 1);
  }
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
      if (quitOpen) { drawPlay(); return; }   // たしかめ中は とまる
      acc += dt;
      var n = 0;
      while (acc >= STEP && n < 14) { sim.step(STEP); acc -= STEP; n++; }
      if (n >= 14) acc = 0;
      drawPlay();
      updateHud();
    } else if (cur === 'title') drawHero(ts / 1000);
  }
  function drawPlay() {
    var k = view.s * view.dpr;
    cx.setTransform(k, 0, 0, k, 0, 0);
    sim.render(cx, { aim: aim && sim.canShoot() ? aim : null });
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
    c.fillStyle = '#FFF8E6'; c.strokeStyle = A.INK; c.lineWidth = 3;
    c.beginPath(); if (c.roundRect) c.roundRect(bx, by, bw, bh, 16); else c.rect(bx, by, bw, bh); c.fill();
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
      A.kyuppo(c, p0[0] + ox, p0[1] + oy, r, { sx: 1 + pull * 0.2, sy: 1 - pull * 0.1, ang: ang, face: 'pull' });
    } else A.kyuppo(c, kp[0], kp[1], r, { rot: Math.sin(flyQ * 20) * 0.4, face: flyQ < 0.9 ? 'pull' : 'happy' });
  }

  /* ---------- 遊び方（3ステップ） ---------- */
  var TUT = [
    { t: 'ひっぱって、はなす', p: 'へやの どこかを押して、指を うしろへ ずらすと ゴムがのびます。はなすと 反対へ ぽーん。長く ひっぱるほど 強い（MAX まで）。' },
    { t: 'はね返って ★をとる', p: 'かべや箱で はね返ります。点線は 最初に ぶつかる所まで。1回で ★を2つ以上とると コンボ！ 何回か はねると すぐ止まり、そこから次を打ちます。' },
    { t: 'お題を 打てる数で', p: '★・まと・旗など お題を 打てる数の うちにクリア。黒い あなに落ちると スタート台へ もどります。エンドレスは へやが つづきます。' }
  ];
  var tutStep = 0, tutThen = null, tutT0 = 0, tutRaf = 0;
  function openTutorial(then) {
    tutStep = 0; tutThen = then || null;
    $('tut').hidden = false;
    renderTut();
    cancelAnimationFrame(tutRaf); tutT0 = performance.now(); tutRaf = requestAnimationFrame(drawTut);
  }
  function closeTutorial(go) {
    $('tut').hidden = true; cancelAnimationFrame(tutRaf);
    settings.tutDone = true; saveSettings();
    var f = tutThen; tutThen = null;
    if (go) { if (f === 'select') show('select'); else start(f || 'normal'); }
  }
  function renderTut() {
    var s = TUT[tutStep];
    $('tut-title').textContent = s.t; $('tut-text').textContent = s.p;
    $('tut-dots').innerHTML = TUT.map(function (_, i) { return '<i class="' + (i === tutStep ? 'on' : '') + '">' + (i + 1) + '</i>'; }).join('');
    $('tut-next').textContent = tutStep === TUT.length - 1 ? 'はじめる' : 'つぎへ';
  }
  function drawTut(ts) {
    tutRaf = requestAnimationFrame(drawTut);
    var c = $('tut-cv').getContext('2d'), t = (ts - tutT0) / 1000, INK = A.INK;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 560, 300);
    c.fillStyle = '#FFF8E6'; c.fillRect(0, 0, 560, 300);
    c.strokeStyle = '#C98A4B'; c.lineWidth = 12; c.strokeRect(6, 6, 548, 288);
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(12, 12, 536, 276);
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
  $('tut-next').onclick = function () { if (tutStep < TUT.length - 1) { tutStep++; renderTut(); } else closeTutorial(true); };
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
  function saveImage() {
    if (!lastResult) return;
    var c = makeCard(), name = 'hippari-kyuppo-' + lastResult.date + '-' + lastResult.score + '.png';
    window.__hipCard = c;
    c.toBlob(function (blob) {
      if (!blob) return;
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'ひっぱりキュッポ', text: 'ひっぱりキュッポ ' + lastResult.score + (lastResult.mode === 'stage' ? '点' : 'へや') }).catch(function (e) {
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
  $('btn-start').onclick = function () { if (!settings.tutDone) openTutorial('normal'); else start('normal'); };
  $('btn-stage').onclick = function () { if (!settings.tutDone) openTutorial('select'); else show('select'); };
  $('btn-sel-back').onclick = function () { show('title'); };
  $('btn-select').onclick = function () { show('select'); };
  $('btn-daily').onclick = function () {
    var r = dailyRec();
    if (r && r.started) { kyuSay(r.done ? '今日の1回は ' + r.score + 'へや！ またあした' : '今日の1回は もう遊んだよ。またあした'); return; }
    if (!settings.tutDone) openTutorial('daily'); else start('daily');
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
      : mode === 'stage' ? 'ステージえらびに もどるよ（クリアには ならない）'
      : mode === 'daily' ? '今日の1回は これで おしまい（' + sim.rooms + 'へや で 記録）。タイトルに もどるよ'
      : 'ここまでの ' + sim.rooms + 'へや で おわって タイトルに もどるよ';
    $('quit-modal').hidden = false;
    $('quit-no').focus();
  }
  function closeQuit() { quitOpen = false; $('quit-modal').hidden = true; last = 0; }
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

  /* ---------- キット（?tutorial=1） ---------- */
  function tutorialFromKit() {
    if (cur !== 'title') show('title');
    openTutorial('normal');
    kyuSay('まずは遊び方だよ。3つだけ！', { pos: 'top' });
  }
  K.onTutorial = tutorialFromKit;
  if (/[?&]tutorial=1(&|$)/.test(location.search)) {
    addEventListener('load', function () { setTimeout(function () { if (!K.ready && $('tut').hidden) tutorialFromKit(); }, 0); });
  }

  /* ---------- テスト用の入口 ---------- */
  window.__hip = {
    sim: function () { return sim; }, screen: function () { return cur; }, start: start, finish: finish,
    stars: starsMap, totalStars: totalStars, unlocked: unlocked, result: function () { return lastResult; },
    jstDate: jstDate, dailySeed: dailySeed, best: best, makeCard: function () { return makeCard(); }, rankOf: rankOf,
    aim: function () { return aim; }, view: function () { return view.s; }
  };

  show('title');
  requestAnimationFrame(frame);
})();
