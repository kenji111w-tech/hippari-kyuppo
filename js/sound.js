/* ひっぱりキュッポ：効果音（WebAudio で その場で作る。音のファイルなし） */
(function () {
  'use strict';
  var ctx = null, master = null, muted = false;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } catch (e) { ctx = null; return null; }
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

  function tone(freq, freq2, dur, type, vol, delay) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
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
  function noise(dur, vol, hp, delay) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hp || 1200; f.Q.value = 0.8;
    var g = c.createGain(); g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }

  var lastWall = 0;
  window.HippariSound = {
    unlock: unlock,
    setMuted: function (m) { muted = !!m; },
    isMuted: function () { return muted; },
    state: function () { return ctx ? ctx.state : 'none'; },
    pull: function (p) { tone(300 + 500 * p, null, 0.03, 'sine', 0.04); },
    shoot: function (p) { p = p == null ? 0.5 : p; tone(220 + 200 * p, 700 + 500 * p, 0.14, 'triangle', 0.2); noise(0.06, 0.08, 1800); },
    wall: function (imp) { var c = ctx; if (!c) return; var n = c.currentTime; if (n - lastWall < 0.05) return; lastWall = n; tone(200 + Math.min(300, imp * 0.3), 120, 0.08, 'sine', Math.min(0.22, 0.05 + imp / 3000)); },
    pad: function () { tone(330, 990, 0.16, 'sine', 0.22); },
    star: function (n) { var f = 880 * Math.pow(1.122, Math.min(8, (n || 1) - 1) * 2); tone(f, f * 1.5, 0.1, 'triangle', 0.2); tone(f * 1.5, f * 2, 0.12, 'sine', 0.1, 0.06); },
    target: function () { tone(660, 660, 0.06, 'square', 0.08); tone(990, 1320, 0.14, 'triangle', 0.16, 0.05); },
    brk: function () { noise(0.2, 0.25, 600); tone(180, 80, 0.15, 'square', 0.06); },
    fall: function () { tone(700, 120, 0.45, 'sine', 0.2); },
    sw: function () { tone(520, 520, 0.05, 'square', 0.08); tone(780, 1040, 0.12, 'triangle', 0.14, 0.06); },
    flag: function () { [659, 784, 1047].forEach(function (f, i) { tone(f, null, 0.14, 'triangle', 0.18, i * 0.07); }); },
    undo: function () { tone(600, 300, 0.2, 'triangle', 0.12); },
    room: function () { [784, 988, 1319].forEach(function (f, i) { tone(f, null, 0.12, 'triangle', 0.16, i * 0.06); }); },
    over: function () { tone(440, 220, 0.5, 'triangle', 0.22); noise(0.3, 0.1, 700); },
    best: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, null, 0.18, 'triangle', 0.16, i * 0.09); }); },
    clang: function () { tone(1400, 1250, 0.09, 'square', 0.07); tone(2100, 1900, 0.12, 'triangle', 0.08, 0.02); },
    tap: function () { tone(880, 990, 0.05, 'sine', 0.08); }
  };
})();
