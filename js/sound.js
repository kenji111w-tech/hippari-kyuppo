/* ひっぱりキュッポ：効果音（WebAudio で その場で作る。音のファイルなし）
   設定書 v1 の 4つの 家族：①UI＝短い サイン 1〜2音（tap・dCardSel）②よい＝上がる 2〜3音（star・target・sw・dKill・dSafe…）
   ③こまる＝低い 1音＋ノイズ（fall・over・undo・dHurt）④大きな ほめ＝ファンファーレ 1〜2秒（best・dFloor・hitofude。鳴る 間 BGM は 小さく）。master 0.45
   音色は 矩形波（FM 音源の BGM と はっきり ちがう 音に。ノイズは そのまま）。音の 出口：効果音（master）と BGM（bgmBus）を 別の 音量で → リミッター → スピーカー */
(function () {
  'use strict';
  var ctx = null, master = null, bgmBus = null, muted = false;
  var SE_BASE = 0.45, VOL = { se: 1, bgm: 1 };   // 音量（0〜1。設定の つまみ）

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        var lim = window.KyuFM ? window.KyuFM.limiter(ctx) : null, out = lim ? lim.input : ctx.destination;
        if (lim) lim.output.connect(ctx.destination);
        master = ctx.createGain(); master.gain.value = SE_BASE * VOL.se; master.connect(out);
        bgmBus = ctx.createGain(); bgmBus.gain.value = VOL.bgm; bgmBus.connect(out);
      } catch (e) { ctx = null; return null; }
    }
    return ctx;
  }
  // iOS：電話・ほかのアプリの音で止まったら、次のタップで戻す
  function unlock() {
    var c = ensure(); if (!c) return;
    if (c.state !== 'running') { try { c.resume(); } catch (e) {} }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, unlock, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ctx && ctx.state !== 'running') { /* 次のタップで戻す */ } });

  var SFX_SQ = { sine: 0.42, triangle: 0.5, sawtooth: 0.7, square: 1 };   // 矩形波に した ときの 大きさ合わせ
  function tone(freq, freq2, dur, type, vol, delay) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    vol = (vol || 0.3) * (SFX_SQ[type || 'sine'] || 1); type = 'square';
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, hp, delay, ftype) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.value = hp || 1200; f.Q.value = 0.8;
    var g = c.createGain(); g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }

  var lastWall = 0, lastHit = 0, lastAtk = 0;
  function gap() { return ctx ? ctx.currentTime : false; }
  window.HippariSound = {
    unlock: unlock,
    ctx: function () { return ensure(); },   // 音楽（kyu-music.js）も 同じ AudioContext を使う
    setMuted: function (m) { muted = !!m; },
    bgmDest: function () { ensure(); return bgmBus; },   // FM の BGM の つなぐ先
    setVol: function (kind, v) {   // 音量（kind: 'se' | 'bgm'、0〜1）
      if (kind !== 'se' && kind !== 'bgm') return;
      VOL[kind] = Math.max(0, Math.min(1, +v || 0));
      var node = kind === 'se' ? master : bgmBus, to = kind === 'se' ? SE_BASE * VOL.se : VOL.bgm;
      if (node && ctx) { var t = ctx.currentTime; node.gain.cancelScheduledValues(t); node.gain.setValueAtTime(node.gain.value, t); node.gain.linearRampToValueAtTime(to, t + 0.08); }
    },
    vol: function () { return ctx ? { se: SE_BASE * VOL.se, bgm: VOL.bgm, node: { se: master.gain.value, bgm: bgmBus.gain.value } } : null; },   // 確かめ用：音量（ねらいの 値と ノードの 値）
    isMuted: function () { return muted; },
    state: function () { return ctx ? ctx.state : 'none'; },
    pull: function (p) { tone(300 + 500 * p, null, 0.03, 'sine', 0.04); },
    shoot: function (p) { p = p == null ? 0.5 : p; tone(220 + 200 * p, 700 + 500 * p, 0.14, 'triangle', 0.2); noise(0.06, 0.08, 1800); },
    wall: function (imp) { var c = ctx; if (!c) return; var n = c.currentTime; if (n - lastWall < 0.05) return; lastWall = n; tone(200 + Math.min(300, imp * 0.3), 120, 0.08, 'sine', Math.min(0.22, 0.05 + imp / 3000)); },
    pad: function () { tone(330, 990, 0.16, 'sine', 0.22); },
    star: function (n) { var f = 880 * Math.pow(1.122, Math.min(8, (n || 1) - 1) * 2); tone(f, f * 1.5, 0.1, 'triangle', 0.2); tone(f * 1.5, f * 2, 0.12, 'sine', 0.1, 0.06); },
    target: function () { tone(660, 660, 0.06, 'square', 0.08); tone(990, 1320, 0.14, 'triangle', 0.16, 0.05); },
    brk: function () { noise(0.2, 0.25, 600); tone(180, 80, 0.15, 'square', 0.06); },
    fall: function () { tone(420, 110, 0.42, 'sine', 0.22); noise(0.22, 0.08, 500, 0.02, 'lowpass'); },
    sw: function () { tone(520, 520, 0.05, 'square', 0.08); tone(780, 1040, 0.12, 'triangle', 0.14, 0.06); },
    flag: function () { [659, 784, 1047].forEach(function (f, i) { tone(f, null, 0.14, 'triangle', 0.18, i * 0.07); }); },
    undo: function () { tone(360, 240, 0.2, 'triangle', 0.13); noise(0.1, 0.05, 700, 0, 'lowpass'); },
    room: function () { [784, 988, 1319].forEach(function (f, i) { tone(f, null, 0.12, 'triangle', 0.16, i * 0.06); }); },
    over: function () { tone(440, 220, 0.5, 'triangle', 0.22); noise(0.3, 0.1, 700); },
    best: function () {   // ファンファーレ（約 1.3 秒）：上がる 4音 → 和音を のばす
      [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, null, 0.18, 'triangle', 0.16, i * 0.09); });
      [784, 988, 1175].forEach(function (f) { tone(f, f * 1.004, 0.9, 'triangle', 0.07, 0.42); tone(f * 2, null, 0.7, 'sine', 0.025, 0.42); });
      noise(0.5, 0.035, 6000, 0.42, 'highpass');
    },
    clang: function () { tone(1400, 1250, 0.09, 'square', 0.07); tone(2100, 1900, 0.12, 'triangle', 0.08, 0.02); },
    hitofude: function () { [1047, 1319, 1568, 2093, 2637].forEach(function (f, i) { tone(f, f * 1.01, 0.16, 'triangle', 0.12, 0.25 + i * 0.07); }); noise(0.4, 0.05, 6000, 0.3, 'highpass'); },
    tap: function () { tone(880, 990, 0.05, 'sine', 0.08); },
    /* ---------- ダンジョン（v3・まとまり 6）：みな その場で 作る・ミュートで 鳴らない ---------- */
    // 体当たり：ダメージが 大きいほど 高く 太く。上限（cap）は 金っぽい ひびき
    dHit: function (dmg, cap) {
      var n = gap(); if (n === false || n - lastHit < 0.035) return; lastHit = n;
      var q = Math.min(1, (dmg || 1) / 8), f = 260 + 380 * q;
      tone(f, f * 0.55, 0.09, 'square', 0.07 + 0.06 * q); noise(0.07, 0.12 + 0.1 * q, 900 + 900 * q);
      if (cap && dmg >= cap) tone(f * 2, f * 2.6, 0.12, 'triangle', 0.1, 0.03);
    },
    dDud: function () { tone(420, 380, 0.05, 'sine', 0.05); },                      // 「…」：止まりかけの ちょん
    dCrit: function () { tone(1320, 1760, 0.1, 'triangle', 0.12); tone(1760, 2349, 0.14, 'sine', 0.08, 0.05); },
    dKill: function () { tone(520, 1040, 0.12, 'triangle', 0.17); tone(1040, 1560, 0.12, 'sine', 0.1, 0.06); noise(0.08, 0.08, 2400); },
    dClang: function () { tone(1500, 1380, 0.16, 'square', 0.06); tone(2250, 2100, 0.22, 'triangle', 0.07, 0.01); tone(3000, 2900, 0.12, 'sine', 0.04, 0.02); },
    // テキの こうげき（ts：こうげきした しゅるい）。当たっても 当たらなくても 鳴る
    dAtk: function (ts) {
      var n = gap(); if (n === false || n - lastAtk < 0.1) return; lastAtk = n; ts = ts || {};
      if (ts.pomu || ts.toge) { tone(150, 60, 0.18, 'sine', 0.26); noise(0.1, 0.12, 300, 0, 'lowpass'); }
      if (ts.toge) tone(900, 1300, 0.05, 'square', 0.05, 0.02);
      if (ts.fuwa) { tone(600, 1200, 0.16, 'sine', 0.12); tone(1200, 500, 0.12, 'triangle', 0.08, 0.14); }
      if (ts.kachi) { tone(1100, 220, 0.3, 'sawtooth', 0.07); noise(0.25, 0.06, 3000, 0, 'highpass'); }
    },
    dSafe: function () { tone(660, null, 0.07, 'sine', 0.08); tone(880, null, 0.1, 'sine', 0.08, 0.06); },                      // よけた
    dHurt: function (big) { tone(380, 150, 0.22, 'square', 0.1); noise(0.12, 0.14, 500); if (big) tone(120, 50, 0.3, 'sine', 0.25, 0.04); },
    dBoom: function () { noise(0.5, 0.32, 380, 0, 'lowpass'); tone(110, 36, 0.45, 'sine', 0.32); noise(0.18, 0.12, 1800, 0.02); },
    dSlam: function (big) { tone(big ? 95 : 120, 30, big ? 0.55 : 0.35, 'sine', 0.36); noise(big ? 0.5 : 0.3, 0.22, 240, 0, 'lowpass'); },
    dRocks: function () { tone(90, 30, 0.6, 'sine', 0.3); for (var i = 0; i < 5; i++) noise(0.12, 0.14, 300 + i * 90, 0.05 + i * 0.07, 'lowpass'); },
    dSpawn: function () { tone(300, 600, 0.1, 'sine', 0.1); tone(450, 900, 0.08, 'sine', 0.07, 0.07); },
    dWarn: function () { tone(988, 988, 0.05, 'square', 0.035); tone(988, 988, 0.05, 'square', 0.035, 0.09); },  // カウント 1 に なった
    dCardSel: function () { tone(740, 880, 0.06, 'triangle', 0.1); },
    dCard: function () { [784, 1175, 1568].forEach(function (f, i) { tone(f, f * 1.01, 0.14, 'triangle', 0.14, i * 0.05); }); noise(0.15, 0.05, 5000, 0.1, 'highpass'); },
    dReroll: function () { noise(0.22, 0.1, 1500); tone(400, 800, 0.18, 'triangle', 0.08); },
    dRest: function () { [523, 659, 784].forEach(function (f, i) { tone(f, null, 0.5, 'sine', 0.1, i * 0.12); }); },
    dChest: function () { [1047, 1319, 1568, 2093].forEach(function (f, i) { tone(f, null, 0.12, 'triangle', 0.13, i * 0.06); }); },
    dFloorIn: function (boss) { if (boss) { tone(110, 82, 0.6, 'sawtooth', 0.06); tone(55, 41, 0.7, 'sine', 0.25); } else { noise(0.25, 0.06, 900); tone(392, 523, 0.18, 'triangle', 0.1, 0.05); } },
    dFloor: function () { [659, 784, 988, 1319].forEach(function (f, i) { tone(f, null, 0.16, 'triangle', 0.16, i * 0.08); }); [659, 784, 988].forEach(function (f) { tone(f, null, 0.7, 'triangle', 0.06, 0.34); }); },
    dOver: function () { [523, 440, 349, 262].forEach(function (f, i) { tone(f, f * 0.97, 0.26, 'triangle', 0.16, i * 0.18); }); tone(130, 65, 0.6, 'sine', 0.18, 0.72); }
  };
})();
