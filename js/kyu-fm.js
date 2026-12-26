/* KYUPPO WORKS 共通：FM 音源 BGM エンジン  kyu-fm.js v1
   ファミコン後期の拡張音源（VRC7 など）っぽい「2オペレータ FM」の BGM を、音のファイルなしで Web Audio だけで鳴らす。
   ゲームごとに えらぶ（オプトイン）：js/fm-songs.js（曲のデータ）を持つゲームだけが使う。持たないゲームは 今までの m4a（kyu-music.js）のまま。
   - 1つの音 = モジュレータ（変調）→ キャリア（音になる側）の 2オペレータ。モジュレータには軽いフィードバック
   - 変調の深さ（モジュレーション・インデックス）は 鳴りはじめが明るく → だんだん やわらかく（エンベロープ）
   - FM の声は同時に 6つまで（VRC7 と同じ）。7つ目は 優先度の低い声から うばう（ボイス・スティール）。ドラムは数えない
   - ドラムはファミコン風ノイズ（15bit の LFSR。長い周期＝ザッ／短い周期＝金属っぽいチッ）と 音程が落ちるキック
   - 曲は OfflineAudioContext で 1回だけ AudioBuffer に書き出して（ほしい曲だけ・あとで・小分けに）、それを切れ目なくループ
     → 遊んでいる間の CPU はほぼ 0。書き出しは「1周前の続き」から始めるので、ループのつなぎ目は 前後の音が自然につながる
   - 音色のつまみは CONFIG（このすぐ下）にまとめてある。意味は brand/fm/README.md
   使い方（kyu-music.js と同じ形）：
     var M = KyuFM.create({ songs: KYU_FM_SONGS, vol: 0.5, ctx: function () { return 既存の AudioContext }, dest: function () { return つなぐ先 } });
     M.setTrack('title' | null); M.setEnabled(bool); M.setVolume(0〜1); M.duck(bool); M.info()
   書き出しだけ：KyuFM.render(song).then(function (r) { r.buffer; r.stats; });
   曲の書き方：brand/fm/README.md の「曲のデータ」 */
(function (root) {
  'use strict';

  // ======================================================================
  //  音色のつまみ（ぜんぶここ）。数字の意味は README.md の表
  // ======================================================================
  var CONFIG = {
    sampleRate: 32000,      // 書き出しのサンプリング周波数（Hz）。低いほど軽い・高いほど高音がきれい
    maxVoices: 6,           // FM の声の数の上限（VRC7 は 6）。ドラムは別
    chunkSec: 4,            // 書き出しのとき 何秒ずつ 音符を置くか（一度に作る部品を減らして 画面がカクつかないように）
    master: {
      gain: 1.0,            // BGM 全体の大きさ（create の vol と かけ算）
      peakDb: -5,           // 書き出した曲の いちばん大きい所を 何 dB にそろえるか（0 dB = 割れる手前）。-5 = 余白 5 dB（効果音と重なっても割れにくい）
      lowpass: 11000,       // ファミコンの出口のフィルタのまね（Hz）。高すぎる音（ノイズのギラギラ）を少しけずる
      highpass: 30,         // 低すぎてスピーカーで鳴らない音をけずる（Hz）
      limiter: { threshold: -10, knee: 6, ratio: 8, attack: 0.003, release: 0.2 }   // 書き出しのときの コンプレッサ（音割れ止め）
    },
    // ---- FM の楽器（パート）。ratio＝周波数の比（音の高さ × 比）。index＝変調の深さ（大きいほど明るい・ギラギラ）----
    parts: {
      lead: {               // メロディ：太いブラス
        priority: 4,        // 声が足りないとき 大きいほど うばわれにくい
        mono: true,         // 1つずつ鳴る（次の音で前の音を止める）
        ratio: { car: 1, mod: 1 },                     // キャリア:モジュレータ = 1:1（のこぎり波っぽい 金管の音）
        index: { start: 3.4, end: 1.3, time: 0.35 },   // 鳴りはじめ 3.4 → 0.35 秒かけて 1.3 へ（明るい → やわらかい）
        feedback: 0.55,     // モジュレータの フィードバック（0〜1.5。大きいほど ザラッと太い）
        adsr: { a: 0.03, d: 0.35, s: 0.75, r: 0.12 },  // 音量：立ち上がり・減る時間・続く大きさ（0〜1）・はなしてから消える時間（秒）
        level: 0.30,        // このパートの大きさ
        gate: 0.92,         // 音符の長さの何割 鳴らすか（1 = つなげる）
        vibrato: { depth: 16, rate: 5.4, delay: 0.3, fade: 0.25 }   // ビブラート：深さ（セント）・速さ（Hz）・かかるまで（秒）・かかりきるまで（秒）。長い音だけ
      },
      bass: {               // ベース：アタックの強い FM ベース
        priority: 3, mono: true,
        ratio: { car: 1, mod: 1 },
        index: { start: 6.5, end: 1.6, time: 0.07 },   // はじめ ギラッ → すぐ丸く（ペチッという強いアタック）
        feedback: 0.7,
        adsr: { a: 0.002, d: 0.2, s: 0.55, r: 0.05 },
        level: 0.40, gate: 0.85, vibrato: null
      },
      strings: {            // 伴奏：やわらかいストリングスの和音
        priority: 2, mono: false,
        ratio: { car: 1, mod: 2 },
        index: { start: 1.5, end: 0.7, time: 0.9 },
        feedback: 0.2,
        adsr: { a: 0.2, d: 0.6, s: 0.8, r: 0.35 },
        level: 0.085, gate: 0.98,
        vibrato: { depth: 7, rate: 4.6, delay: 0.45, fade: 0.4 }
      },
      bell: {               // 伴奏：金属っぽいベルのアルペジオ
        priority: 1, mono: false,
        ratio: { car: 1, mod: 3.5 },                   // 整数でない比 = 鐘のような 金属の響き
        index: { start: 2.8, end: 0.3, time: 0.25 },
        feedback: 0.0,
        adsr: { a: 0.002, d: 0.55, s: 0.0, r: 0.2 },
        level: 0.10, gate: 1.0, vibrato: null
      }
    },
    stealRelease: 0.008,    // 声をうばうとき 前の音を何秒で消すか（短すぎるとプチッ）
    // ---- ドラム（FM の 6声には数えない）----
    drums: {
      level: 1.0,           // ドラム全体の大きさ
      clock: 1789773,       // ファミコンの CPU の速さ（Hz）。ノイズの周期の計算に使う
      // ノイズ：mode long＝ザーッ（32767 歩の周期）／short＝金属っぽい（93 歩の周期）。period＝ファミコンのノイズの周期の番号 0〜15（大きいほど低い）
      kick:  { wave: 'triangle', f0: 170, f1: 46, drop: 0.09, decay: 0.24, level: 0.70, click: 0.10 },   // f0→f1 Hz へ drop 秒で落ちる・decay 秒で消える・click＝頭のノイズ
      snare: { mode: 'long',  period: 6, decay: 0.15, level: 0.22, body: 190, bodyLevel: 0.20 },        // body＝胴の音（Hz）
      hat:   { mode: 'long',  period: 1, decay: 0.035, level: 0.08 },
      open:  { mode: 'long',  period: 1, decay: 0.16, level: 0.07 },
      metal: { mode: 'short', period: 3, decay: 0.05, level: 0.06 },
      crash: { mode: 'long',  period: 2, decay: 0.9, level: 0.08 },
      tom:   { wave: 'triangle', f0: 220, f1: 110, drop: 0.12, decay: 0.2, level: 0.40, click: 0.05 }
    }
  };

  var NES_NOISE = [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068];   // ファミコンのノイズの周期（CPU の数）

  // ======================================================================
  //  曲のデータを 音符の表に
  // ======================================================================
  var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(s) {   // "C#5" → 73
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) throw new Error('kyu-fm: 音の名前 ' + s);
    return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  var QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7],
    dim: [0, 3, 6], aug: [0, 4, 8], add9: [0, 4, 7, 14], m6: [0, 3, 7, 9], '6': [0, 4, 7, 9], m7b5: [0, 3, 6, 10] };
  function chord(s) {   // "Am7/G" → { root: 9, tones: [0,3,7,10], bass: 7 }
    var m = /^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/.exec(s); if (!m || !QUAL.hasOwnProperty(m[3])) throw new Error('kyu-fm: コード ' + s);
    var r = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, b = r;
    if (m[4]) b = (PC[m[4][0]] + (m[4][1] === '#' ? 1 : m[4][1] === 'b' ? -1 : 0) + 12) % 12;
    return { root: r, tones: QUAL[m[3]], bass: b };
  }
  function pick(v, bar) { if (v == null) return null; if (typeof v === 'string') return v; return v[bar % v.length]; }
  function tokens(str) { return str.trim().split(/\s+/); }

  // song → { events: [{part, t, dur, m, vel}], drums: [{kind, t, vel}], len, st }
  function sequence(song) {
    var bpm = song.bpm, steps = (song.beats || 4) * 4, st = 60 / bpm / 4, bars = song.bars || song.mel.length, tr = song.tr || 0;
    var ev = [], dr = [], prevVoicing = null, b, s, c, ch, pat;
    var chordAt = [];
    for (b = 0; b < bars; b++) {
      var cs = pick(song.chords, b).split(','), row = [];
      for (s = 0; s < steps; s++) row.push(chord(cs[Math.min(cs.length - 1, Math.floor(s * cs.length / steps))]));
      chordAt.push(row);
    }
    // メロディ（とカウンター）：トークンを均等に並べる。"-" のばす・"." 休み・"A/B" 半分ずつ・"E5!" 強く
    function line(part, rows) {
      var last = null;
      for (var bb = 0; bb < bars; bb++) {
        var r = pick(rows, bb); if (!r) { last = null; continue; }
        var tk = tokens(r), span = steps / tk.length;
        tk.forEach(function (tok, k) {
          var s0 = bb * steps + k * span;
          if (tok === '-') { if (last) last.dur += span * st; return; }
          if (tok === '.') { last = null; return; }
          var ps = tok.split('/'), sub = span / ps.length;
          ps.forEach(function (p, j) {
            if (p === '-') { if (last) last.dur += sub * st; return; }
            if (p === '.') { last = null; return; }
            var acc = /!$/.test(p); p = p.replace('!', '');
            last = { part: part, t: (s0 + j * sub) * st, dur: sub * st, m: midi(p) + tr, vel: acc ? 1 : 0.85 };
            ev.push(last);
          });
        });
      }
    }
    line('lead', song.mel);
    if (song.counter) line(song.counterPart || 'bell', song.counter);
    // ベース：16分ごとの文字。R＝根音 5＝5度 3＝3度 7＝7度 O＝1オクターブ上の根音 L＝下の5度 -＝のばす .＝休み
    var B0 = song.bassOct == null ? 36 : song.bassOct, lastB = null;
    for (b = 0; b < bars; b++) {
      pat = pick(song.bass, b); if (!pat) { lastB = null; continue; }
      for (s = 0; s < steps; s++) {
        c = pat[s] || '.'; ch = chordAt[b][s];
        if (c === '-') { if (lastB) lastB.dur += st; continue; }
        if (c === '.') { lastB = null; continue; }
        var root0 = B0 + ((ch.bass + tr) % 12 + 12) % 12, iv = { R: 0, r: 0, '5': 7, '3': ch.tones[1], '7': ch.tones[3] || 10, O: 12, o: 12, L: -5 }[c];
        if (iv == null) continue;
        lastB = { part: 'bass', t: (b * steps + s) * st, dur: st, m: root0 + iv, vel: c === 'R' || c === 'O' ? 1 : 0.85 }; ev.push(lastB);
      }
    }
    // ストリングス：P＝和音をはじめる（p＝弱く）。次の P か . まで のばす。和音はなめらかにつながる形（転回）をえらぶ
    var lastP = null, center = song.padCenter || 64;
    // 何回か まわす：前の周の終わりの和音の形から始めて「1周まわすと 同じ形にもどる」まで（多くて 8回）。そのあとの 1回を 音にする
    // （ループの頭も 前の周の終わりから なめらかに。1周の書き出し ＝ 2周つづけて鳴らしたときの音）
    var padPush = false;
    for (var pass = 0; pass < 9; pass++) { var padFrom = prevVoicing ? prevVoicing.join() : ''; for (b = 0; b < bars; b++) {
      pat = pick(song.pad, b); if (!pat) { lastP = null; continue; }
      for (s = 0; s < steps; s++) {
        c = pat[s] || '.';
        if (c === '-') { if (lastP) lastP.forEach(function (e) { e.dur += st; }); continue; }
        if (c === '.') { lastP = null; continue; }
        if (c !== 'P' && c !== 'p') continue;
        ch = chordAt[b][s];
        var pcs = ch.tones.slice(0, 3).map(function (x) { return (ch.root + x + tr + 1200) % 12; });
        var voicing = voice(pcs, prevVoicing, center); prevVoicing = voicing;
        var t0 = (b * steps + s) * st, vv = c === 'P' ? 0.9 : 0.7;
        lastP = voicing.map(function (m) { return { part: 'strings', t: t0, dur: st, m: m, vel: vv }; });
        if (padPush) Array.prototype.push.apply(ev, lastP);
      }
    }
    if (padPush) break;
    if (pass >= 7 || (prevVoicing ? prevVoicing.join() : '') === padFrom) padPush = true; }
    // ベルのアルペジオ：0〜2＝和音の何番目の音・3＝根音の1オクターブ上・4〜6＝さらに1オクターブ上の 0〜2。. 休み
    var A0 = song.arpOct == null ? 72 : song.arpOct;
    for (b = 0; b < bars; b++) {
      pat = pick(song.arp, b); if (!pat) continue;
      for (s = 0; s < steps; s++) {
        c = pat[s] || '.'; var n = '0123456'.indexOf(c); if (n < 0) continue;
        ch = chordAt[b][s];
        var base = A0 + ((ch.root + tr) % 12 + 12) % 12; if (base > A0 + 6) base -= 12;
        var tn = n === 3 ? 12 : n > 3 ? 12 + ch.tones[n - 4] : ch.tones[n];
        ev.push({ part: 'bell', t: (b * steps + s) * st, dur: st, m: base + tn, vel: (s % 4 === 0) ? 1 : 0.8 });
      }
    }
    // ドラム：k キック s スネア h ハット o オープン m 金属 c クラッシュ t タム x＝k+h b＝k+s 大文字＝強く
    for (b = 0; b < bars; b++) {
      pat = pick(song.drums, b);
      var fe = song.fillEvery || 0;
      if (song.fill && fe && (b + 1) % fe === 0) pat = pick(song.fill, Math.floor(b / fe));
      if (song.drumOverride && song.drumOverride[b] !== undefined) pat = song.drumOverride[b];
      if (song.crashAt && song.crashAt.indexOf(b) >= 0) dr.push({ kind: 'crash', t: b * steps * st, vel: 1, pitch: 0 });   // 区切りのシンバル
      if (!pat) continue;
      for (s = 0; s < steps; s++) {
        c = pat[s] || '.'; if (c === '.') continue;
        var lc = c.toLowerCase(), vel = c === lc ? 0.8 : 1, t = (b * steps + s) * st;
        var kinds = lc === 'x' ? ['kick', 'hat'] : lc === 'b' ? ['kick', 'snare'] : [{ k: 'kick', s: 'snare', h: 'hat', o: 'open', m: 'metal', c: 'crash', t: 'tom' }[lc]];
        kinds.forEach(function (kd) { if (kd) dr.push({ kind: kd, t: t, vel: vel, pitch: lc === 't' ? Math.floor(s / 4) % 4 : 0 }); });
      }
    }
    ev.sort(function (a, z) { return a.t - z.t || PRIO(z.part) - PRIO(a.part); });
    return { events: ev, drums: dr, len: bars * steps * st, st: st, bars: bars, steps: bars * steps };
  }
  function PRIO(p) { return (CONFIG.parts[p] || {}).priority || 0; }
  function voice(pcs, prev, center) {   // 3音を center のまわりに。前の和音から動きが少ない転回をえらぶ
    var best = null, bestCost = 1e9;
    for (var inv = 0; inv < 3; inv++) for (var o = -1; o <= 1; o++) {
      var ns = [], base = center - 6 + o * 12;
      for (var i = 0; i < 3; i++) {
        var pc = pcs[(i + inv) % 3], m = base + ((pc - base) % 12 + 12) % 12;
        while (ns.length && m <= ns[ns.length - 1]) m += 12;
        ns.push(m);
      }
      var mid = (ns[0] + ns[2]) / 2, cost = Math.abs(mid - center) * 0.6;
      if (prev) cost += ns.reduce(function (a, mm, k) { return a + Math.abs(mm - prev[k]); }, 0);
      if (ns[2] - ns[0] > 12) cost += 20;
      if (cost < bestCost) { bestCost = cost; best = ns; }
    }
    return best;
  }

  // ======================================================================
  //  声の割りあて（同時 6声まで）。ループの前後（前の周・次の周）もふくめて決める
  // ======================================================================
  function allocate(events, len) {
    var C = CONFIG, N = C.maxVoices, all = [], v, o;
    [-2, -1, 0, 1].forEach(function (k) { events.forEach(function (e, i) { var P = C.parts[e.part]; all.push({ src: i, copy: k, part: e.part, t: e.t + k * len, end: e.t + k * len + e.dur * (P.gate || 1), m: e.m, vel: e.vel, rel: P.adsr.r, stolen: false, drop: false }); }); });
    all.sort(function (a, b) { return a.t - b.t || PRIO(b.part) - PRIO(a.part); });
    var voices = []; for (v = 0; v < N; v++) voices.push(null);
    var stolen = 0, dropped = 0;
    function busyUntil(n) { return n && !n.drop ? n.end + n.rel : -1e9; }
    function cut(n, at) {   // 前の音を at までに消す
      if (at <= n.t + 0.004) { n.drop = true; return; }
      if (at < n.end + n.rel) {
        var R = C.stealRelease;
        if (at - R <= n.end) { n.end = Math.max(n.t + 0.002, at - R); n.rel = Math.max(0.001, at - n.end - 1e-6); }
        else n.rel = Math.max(0.001, at - n.end - 1e-6);   // 次の音の頭より ほんの少し前に 消しきる
        n.stolen = true;
      }
    }
    all.forEach(function (n) {
      var P = C.parts[n.part], slot = -1;
      if (P.mono) for (v = 0; v < N; v++) if (voices[v] && voices[v].part === n.part && busyUntil(voices[v]) > n.t) { cut(voices[v], n.t); slot = v; break; }
      if (slot < 0) for (v = 0; v < N; v++) if (busyUntil(voices[v]) <= n.t) { slot = v; break; }
      if (slot < 0) {   // うばう：同じパートの古い声 → 優先度の低いパートの古い声
        var cand = -1;
        for (v = 0; v < N; v++) { o = voices[v]; if (o.part === n.part && (cand < 0 || o.t < voices[cand].t)) cand = v; }
        if (cand < 0) for (v = 0; v < N; v++) { o = voices[v]; if (PRIO(o.part) <= PRIO(n.part) && (cand < 0 || PRIO(o.part) < PRIO(voices[cand].part) || (PRIO(o.part) === PRIO(voices[cand].part) && o.t < voices[cand].t))) cand = v; }
        if (cand < 0) { n.drop = true; if (n.copy === 0) dropped++; return; }
        cut(voices[cand], n.t); if (n.copy === 0) stolen++; slot = cand;
      }
      voices[slot] = n;
    });
    var use = all.filter(function (n) { return (n.copy === -1 || n.copy === 0) && !n.drop; });
    return { notes: use, stolen: stolen, dropped: dropped };
  }
  function maxOverlap(notes, from, to) {   // 同時に鳴っている声の数の いちばん多いとき
    var pts = [];
    notes.forEach(function (n) { var a = Math.max(n.t, from), b = Math.min(n.end + n.rel, to); if (b > a) { pts.push([a, 1]); pts.push([b, -1]); } });
    pts.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
    var c = 0, mx = 0; pts.forEach(function (p) { c += p[1]; if (c > mx) mx = c; }); return mx;
  }

  // ======================================================================
  //  音を作る（OfflineAudioContext の中）
  // ======================================================================
  function fbWave(ctx, fb) {   // フィードバックつきのサイン波（y = sin(φ + fb·y)）の 1周期を 倍音にして PeriodicWave に
    ctx.__kyuFb = ctx.__kyuFb || {};
    var key = fb.toFixed(3); if (ctx.__kyuFb[key]) return ctx.__kyuFb[key];
    var N = 1024, H = 40, y = 0, cyc = new Float32Array(N), i;
    for (var rep = 0; rep < 4; rep++) for (i = 0; i < N; i++) { y = Math.sin(2 * Math.PI * i / N + fb * y); if (rep === 3) cyc[i] = y; }
    var re = new Float32Array(H + 1), im = new Float32Array(H + 1);
    for (var h = 1; h <= H; h++) { var a = 0, b = 0; for (i = 0; i < N; i++) { var p = 2 * Math.PI * h * i / N; a += cyc[i] * Math.cos(p); b += cyc[i] * Math.sin(p); } re[h] = 2 * a / N; im[h] = 2 * b / N; }
    return (ctx.__kyuFb[key] = ctx.createPeriodicWave(re, im, { disableNormalization: true }));
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function fmNote(ctx, out, n, t0) {   // 1つの FM の音（t0 = 書き出しの中の時刻）
    var P = CONFIG.parts[n.part], f = hz(n.m), fc = f * P.ratio.car, fm = f * P.ratio.mod, dur = Math.max(0.004, n.end - n.t), t1 = t0 + dur, rel = Math.max(0.002, n.rel), stop = t1 + rel + 0.01;
    var car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), amp = ctx.createGain();
    car.frequency.value = fc; mod.frequency.value = fm;
    if (P.feedback > 0) mod.setPeriodicWave(fbWave(ctx, P.feedback));
    // 変調の深さ：PM（位相変調）の深さ I は、サインのモジュレータなら FM の周波数のずれ I × fm と同じ
    mg.gain.setValueAtTime(P.index.start * fm, t0); mg.gain.setTargetAtTime(P.index.end * fm, t0, Math.max(0.005, P.index.time / 3));
    // 音量：ADSR（はなす時刻 t1 の値を計算して そこから直線で 0 へ）
    var A = P.adsr, lv = P.level * n.vel, a = Math.min(A.a, dur * 0.9), tau = Math.max(0.005, A.d / 3);
    var vEnd = dur <= a ? lv : lv * (A.s + (1 - A.s) * Math.exp(-(dur - a) / tau));
    amp.gain.setValueAtTime(0, t0); amp.gain.linearRampToValueAtTime(lv, t0 + a);
    amp.gain.setTargetAtTime(lv * A.s, t0 + a, tau);
    amp.gain.setValueAtTime(vEnd, t1); amp.gain.linearRampToValueAtTime(0, t1 + rel);
    mod.connect(mg); mg.connect(car.frequency); car.connect(amp); amp.connect(out);
    var V = P.vibrato;
    if (V && dur > V.delay + 0.05) {   // 長い音だけ ビブラート（キャリアとモジュレータを いっしょにゆらす）
      var lfo = ctx.createOscillator(), vg = ctx.createGain(), vm = ctx.createGain(), dep = f * (Math.pow(2, V.depth / 1200) - 1);
      lfo.frequency.value = V.rate;
      vg.gain.setValueAtTime(0, t0 + V.delay); vg.gain.linearRampToValueAtTime(dep * P.ratio.car, t0 + V.delay + V.fade);
      vm.gain.setValueAtTime(0, t0 + V.delay); vm.gain.linearRampToValueAtTime(dep * P.ratio.mod, t0 + V.delay + V.fade);
      lfo.connect(vg); vg.connect(car.frequency); lfo.connect(vm); vm.connect(mod.frequency); lfo.start(t0); lfo.stop(stop);
    }
    car.start(t0); mod.start(t0); car.stop(stop); mod.stop(stop);
  }
  function lfsr(mode, period, sr, sec) {   // ファミコンのノイズ（15bit の LFSR）を sr で読んだもの
    var clock = CONFIG.drums.clock / NES_NOISE[Math.max(0, Math.min(15, period | 0))], n = Math.round(sr * sec), out = new Float32Array(n);
    var reg = 1, tap = mode === 'short' ? 6 : 1, acc = 0, per = clock / sr;
    for (var i = 0; i < n; i++) {
      acc += per; while (acc >= 1) { var bit = (reg & 1) ^ ((reg >> tap) & 1); reg = (reg >> 1) | (bit << 14); acc -= 1; }
      out[i] = (reg & 1) ? -1 : 1;
    }
    return out;
  }
  function noiseBuf(ctx, kind) {
    ctx.__kyuNz = ctx.__kyuNz || {};
    if (ctx.__kyuNz[kind]) return ctx.__kyuNz[kind];
    var D = CONFIG.drums[kind], sec = Math.min(3, D.decay * 3 + 0.8), d = lfsr(D.mode, D.period, ctx.sampleRate, sec);
    var b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return (ctx.__kyuNz[kind] = b);
  }
  function drumNoise(ctx, out, kind, t0, lv, decay, idx) {   // idx < 0 = いつも頭から（確かめ用）
    var buf = noiseBuf(ctx, kind), s = ctx.createBufferSource(), g = ctx.createGain(), len = Math.min(buf.duration - 0.05, decay * 3 + 0.02);
    s.buffer = buf; g.gain.setValueAtTime(lv, t0); g.gain.setTargetAtTime(0, t0 + 0.002, decay / 3); g.gain.setValueAtTime(0, t0 + len);
    s.connect(g); g.connect(out);
    var off = idx < 0 ? 0 : (idx * 0.1371) % Math.max(0.01, buf.duration - len - 0.02);   // LFSR は回りつづけているので 毎回ちがう所から
    s.start(t0, off, len + 0.005);
  }
  function drum(ctx, out, h, t0, idx) {
    var D = CONFIG.drums[h.kind], g = ctx.createGain(), lv = D.level * h.vel;
    if (h.kind === 'kick' || h.kind === 'tom') {   // 音程が落ちる キック／タム
      var o = ctx.createOscillator(); o.type = D.wave || 'triangle';
      var f0 = D.f0 * (h.kind === 'tom' ? [1, 0.84, 0.7, 0.6][h.pitch || 0] : 1), f1 = D.f1 * (f0 / D.f0), end = t0 + D.decay * 1.4;
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + D.drop);
      g.gain.setValueAtTime(lv, t0); g.gain.setTargetAtTime(0, t0 + 0.01, D.decay / 4); g.gain.setValueAtTime(g.gain.value * 0, end);
      o.connect(g); g.connect(out); o.start(t0); o.stop(end + 0.01);
      if (D.click) drumNoise(ctx, out, 'hat', t0, D.click * h.vel, 0.006, idx);
      return;
    }
    drumNoise(ctx, out, h.kind, t0, lv, D.decay, idx);
    if (h.kind === 'snare' && D.body) {   // スネアの胴（短い三角波）
      var b = ctx.createOscillator(), bg = ctx.createGain(); b.type = 'triangle'; b.frequency.setValueAtTime(D.body, t0); b.frequency.exponentialRampToValueAtTime(D.body * 0.7, t0 + 0.06);
      bg.gain.setValueAtTime(D.bodyLevel * h.vel, t0); bg.gain.setTargetAtTime(0, t0, 0.02); bg.gain.setValueAtTime(0, t0 + 0.12);
      b.connect(bg); bg.connect(out); b.start(t0); b.stop(t0 + 0.13);
    }
  }

  // ======================================================================
  //  書き出し：曲 → AudioBuffer（1周ぶん・切れ目なし）
  // ======================================================================
  var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
  function render(song, opt) {
    opt = opt || {};
    if (!OAC) return Promise.reject(new Error('kyu-fm: OfflineAudioContext がない'));
    var t00 = Date.now(), C = CONFIG, sr = opt.sampleRate || C.sampleRate, seq = sequence(song);
    // 1周を 128 サンプル（Web Audio の処理の単位）の ちょうど倍数に（テンポが 1万分の1 以下 変わるだけ）。こうすると 1周目と2周目が まったく同じに作られる
    var N = opt.loopFrames || Math.round(seq.len * sr / 128) * 128, L = N / sr, k = L / seq.len;
    // 時刻を サンプルとサンプルの まん中に そろえる（計算のこまかい誤差で 1サンプル ずれないように → 1周目と2周目で 同じ音になる）
    var q = function (x) { return (Math.round(x * sr) + 0.5) / sr; };
    seq.events.forEach(function (e) { var t1 = q((e.t + e.dur) * k); e.t = q(e.t * k); e.dur = t1 - e.t; }); seq.drums.forEach(function (d) { d.t = q(d.t * k); });
    var al = allocate(seq.events, L);
    // 前の周の続き（余韻）をふくめるため、P 秒前から書き出して そこを捨てる → 1周の頭と終わりが そのままつながる
    var longest = 0; al.notes.forEach(function (n) { longest = Math.max(longest, n.end - n.t + n.rel); });
    var P = Math.min(8, Math.max(1.5, longest + 0.5, C.drums.crash.decay * 3 + 0.3));
    P = Math.ceil(P * sr / 128) * 128 / sr;
    var notes = al.notes.filter(function (n) { return n.t + P >= 0; }).map(function (n) { return { n: n, at: n.t + P }; });
    var hits = [];
    seq.drums.forEach(function (d, i) { [-1, 0].forEach(function (cp) { var at = d.t + cp * L + P; if (at >= 0) hits.push({ h: d, at: at, i: opt.fixedNoise ? -1 : i }); }); });
    notes.sort(function (a, b) { return a.at - b.at; }); hits.sort(function (a, b) { return a.at - b.at; });
    var total = Math.ceil((P + L) * sr), ctx = new OAC(1, total, sr);
    var mix = ctx.createGain(), comp = ctx.createDynamicsCompressor(), dbus = ctx.createGain(), Lm = C.master.limiter;
    comp.threshold.value = Lm.threshold; comp.knee.value = Lm.knee; comp.ratio.value = Lm.ratio; comp.attack.value = Lm.attack; comp.release.value = Lm.release;
    var lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(C.master.lowpass, sr * 0.45); lp.Q.value = 0.5; hp.type = 'highpass'; hp.frequency.value = C.master.highpass; hp.Q.value = 0.5;
    dbus.gain.value = C.drums.level; dbus.connect(mix); mix.connect(hp); hp.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    var ni = 0, hi = 0, chunk = opt.chunkSec || C.chunkSec, dur = total / sr;
    function place(upTo) {
      while (ni < notes.length && notes[ni].at < upTo) { fmNote(ctx, mix, notes[ni].n, notes[ni].at); ni++; }
      while (hi < hits.length && hits[hi].at < upTo) { drum(ctx, dbus, hits[hi].h, hits[hi].at, hits[hi].i); hi++; }
    }
    place(chunk);
    if (typeof ctx.suspend === 'function' && !opt.noChunk) {   // 小分け：chunk 秒ごとに止めて 次の音符を置く
      for (var tc = chunk; tc < dur; tc += chunk) (function (tc) {
        var at = Math.max(128 / sr, Math.floor((tc - 0.25) * sr / 128) * 128 / sr);
        ctx.suspend(at).then(function () { place(tc + chunk); ctx.resume(); });
      })(tc);
    } else place(dur + 1);
    var p = ctx.startRendering();
    if (!p || !p.then) p = new Promise(function (res) { ctx.oncomplete = function (e) { res(e.renderedBuffer); }; });
    return p.then(function (full) {
      var src = full.getChannelData(0), off = Math.round(P * sr), out = ctx.createBuffer(1, N, sr), d = out.getChannelData(0), i;
      d.set(src.subarray(off, off + N));
      var pk = 0; for (i = 0; i < N; i++) { var a = d[i] < 0 ? -d[i] : d[i]; if (a > pk) pk = a; }
      var target = Math.pow(10, C.master.peakDb / 20), g = pk > 0 ? target / pk : 1;
      for (i = 0; i < N; i++) d[i] *= g;
      var seam = Math.abs(d[0] - d[N - 1]), md = 0; for (i = 1; i < N; i++) { var df = Math.abs(d[i] - d[i - 1]); if (df > md) md = df; }
      return { buffer: out, loopSec: L, stats: {
        maxVoices: maxOverlap(al.notes, -1e9, 1e9), notes: seq.events.length, stolen: al.stolen, dropped: al.dropped, drums: seq.drums.length,
        peakDb: 20 * Math.log10(target), gainApplied: g, seam: seam, maxStep: md, preRoll: P, bars: seq.bars, bpm: song.bpm, sec: L, ms: Date.now() - t00 } };
    });
  }

  // ======================================================================
  //  鳴らす（kyu-music.js と同じ使い方）
  // ======================================================================
  var cache = {};   // 曲の名前 → Promise<{buffer, stats}>（AudioBuffer はどの AudioContext でも使える）
  function renderCached(songs, name) {
    if (!cache[name]) cache[name] = render(songs[name]).catch(function (e) { delete cache[name]; throw e; });
    return cache[name];
  }
  function idle(fn) { if (root.requestIdleCallback) root.requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 200); }
  function loopSource(ac, buffer, dest, when, offset) {   // 切れ目なくループする音源（offset 秒から）
    var s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = 0; s.loopEnd = buffer.duration;
    s.connect(dest); s.start(when, ((offset || 0) % buffer.duration + buffer.duration) % buffer.duration); return s;
  }
  function limiter(ac) {   // 音割れ止めのリミッター（ブラウザが自動で足す音量を もどして、ふつうの音の大きさは変えない）
    var c = ac.createDynamicsCompressor(), g = ac.createGain(), th = -2, ra = 20;
    c.threshold.value = th; c.knee.value = 0; c.ratio.value = ra; c.attack.value = 0.002; c.release.value = 0.15;
    var full = Math.pow(10, (th + (0 - th) / ra) / 20); g.gain.value = 1 / Math.pow(1 / full, 0.6);
    c.connect(g); return { input: c, output: g };
  }
  function create(opt) {
    var SONGS = opt.songs, VOL = opt.vol == null ? 0.5 : opt.vol, DUCK = opt.duckLevel == null ? 0.35 : opt.duckLevel, FADE = opt.fade == null ? 0.5 : opt.fade;
    var ac = null, out = null, unlocked = false, enabled = true, ducked = false, want = null, cur = null, volume = 1, seq = 0;
    function ensureCtx() {
      if (ac) return ac;
      try {
        ac = opt.ctx ? opt.ctx() : null;
        if (!ac) { var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null; ac = new AC(); }
        out = ac.createGain(); out.gain.value = 1;
        if (opt.dest) out.connect(opt.dest()); else { var lim = limiter(ac); out.connect(lim.input); lim.output.connect(ac.destination); }
      } catch (e) { ac = null; }
      return ac;
    }
    function level() { return enabled ? VOL * CONFIG.master.gain * volume * (ducked ? DUCK : 1) : 0; }
    function ramp(g, to, sec) { var t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + sec); }
    function apply() {
      if (!ac || !unlocked) return;
      var name = enabled ? want : null, my = ++seq;
      if (cur && cur.name === name) { ramp(cur.gain, level(), 0.15); return; }
      var wait = 0;
      if (cur) { stopCur(); wait = FADE; }   // 前の曲を消してから 次の曲
      if (!name || !SONGS[name]) return;
      var asked = ac.currentTime;
      renderCached(SONGS, name).then(function (r) {
        if (my !== seq || !ac) return;
        var g = ac.createGain(), t = Math.max(ac.currentTime + 0.02, asked + wait);
        g.gain.setValueAtTime(0, ac.currentTime); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level(), t + 0.05); g.connect(out);
        cur = { name: name, src: loopSource(ac, r.buffer, g, t, 0), gain: g, stats: r.stats };
        (opt.preload && opt.preload[name] || []).forEach(function (n) { idle(function () { renderCached(SONGS, n).catch(function () {}); }); });
      }).catch(function () {});
    }
    function stopCur() { var c = cur; cur = null; ramp(c.gain, 0, FADE); try { c.src.stop(ac.currentTime + FADE + 0.05); } catch (e) {} }
    function unlock() {
      if (!ensureCtx()) return;
      if (ac.state !== 'running' && !document.hidden) { try { ac.resume(); } catch (e) {} }
      if (!unlocked) { unlocked = true; try { var s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) {} apply(); }
    }
    if (opt.autoUnlock !== false) ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { root.addEventListener(ev, unlock, { capture: true, passive: true }); });
    document.addEventListener('visibilitychange', function () {
      if (!ac) return;
      if (document.hidden) { if (ac.state === 'running') { try { ac.suspend(); } catch (e) {} } }
      else if (unlocked && ac.state !== 'running') { try { ac.resume(); } catch (e) {} }
    });
    if (opt.prerender) idle(function () { opt.prerender.forEach(function (n, i) { setTimeout(function () { idle(function () { renderCached(SONGS, n).catch(function () {}); }); }, i * 300); }); });
    return {
      setTrack: function (name) { name = name || null; if (want === name) return; want = name; apply(); },
      setEnabled: function (on) { on = !!on; if (enabled === on) return; enabled = on; apply(); },
      setVolume: function (v) { volume = Math.max(0, Math.min(1, +v || 0)); if (cur && ac) ramp(cur.gain, level(), 0.1); },
      duck: function (on) { on = !!on; if (ducked === on) return; ducked = on; apply(); },
      unlock: unlock,
      prerender: function (name) { return renderCached(SONGS, name); },
      info: function () {
        return { unlocked: unlocked, enabled: enabled, ducked: ducked, want: want, playing: cur ? cur.name : null, state: ac ? ac.state : 'none', volume: volume,
          gain: cur ? cur.gain.gain.value : 0, target: level(), loop: cur ? { loop: cur.src.loop, end: cur.src.loopEnd } : null, stats: cur ? cur.stats : null, cached: Object.keys(cache) };
      }
    };
  }
  // 効果音用：BGM とはっきりちがう 矩形波（パルス波）。duty＝0.125 / 0.25 / 0.5
  function pulseWave(ac, duty) {
    ac.__kyuPulse = ac.__kyuPulse || {}; var key = String(duty); if (ac.__kyuPulse[key]) return ac.__kyuPulse[key];
    var H = 32, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
    for (var n = 1; n <= H; n++) { var a = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty); re[n] = a * Math.cos(n * Math.PI * duty); im[n] = a * Math.sin(n * Math.PI * duty); }
    return (ac.__kyuPulse[key] = ac.createPeriodicWave(re, im));
  }

  root.KyuFM = { version: 1, CONFIG: CONFIG, sequence: sequence, allocate: allocate, render: render, renderCached: renderCached, cache: cache,
    create: create, loopSource: loopSource, limiter: limiter, pulseWave: pulseWave, lfsr: lfsr, midi: midi, chord: chord, maxOverlap: maxOverlap, supported: !!OAC };
})(typeof window !== 'undefined' ? window : this);
