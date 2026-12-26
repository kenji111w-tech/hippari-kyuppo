/* ひっぱりキュッポ：FM 音源の曲（KYUPPO WORKS kyu-fm.js 用）。4曲とも 新しく作ったオリジナル（既存の曲のメロディ・進行は使っていない）
   書き方は /home/claude/brand/fm/README.md の「曲のデータ」。1周 1分〜1分半で 切れ目なく ループ。
   title  ：ぽよんと 発射台         A メジャー  144 BPM・40小節＝66.7 秒 … 元気に はずむ（タイトル・ステージえらび・結果）
   stage  ：はねかえり 考えちゅう   B♭ メジャー 112 BPM・32小節＝68.6 秒 … かるく 考える パズル（ステージ・エンドレス・今日の1回）
   dungeon：どんぐり 洞窟 たんけん   G マイナー  120 BPM・36小節＝72.0 秒 … わくわくの 探検（ダンジョンの 門・フロア）
   boss   ：でっかい やつが きた     F♯ マイナー 156 BPM・44小節＝67.7 秒 … はげしく 張りつめた（ボスの フロア） */
(function (root) {
  'use strict';
  function fill(x, n) { var o = []; for (var i = 0; i < n; i++) o.push(x); return o; }   // 同じものを n 小節

  var SONGS = {};

  // ------------------------------------------------------------------
  // title「ぽよんと 発射台」 前奏 4・A 8・A' 8・B 8・C 8（Dm で 色が かわる）・むすび 4
  // ------------------------------------------------------------------
  var TA = ['E5 - A5 - C#6 - B5 A5', 'F#5 - - - A5 - F#5 -'];
  SONGS.title = {
    name: 'ぽよんと 発射台', bpm: 144, bars: 40,
    chords: [].concat(
      ['A', 'E/G#', 'F#m', 'D,E'],
      ['A', 'D', 'A', 'E', 'F#m', 'D', 'B7', 'E'],
      ['A', 'D', 'A', 'E', 'D', 'E', 'A', 'A'],
      ['D', 'E', 'C#m', 'F#m', 'D', 'E', 'A', 'A7'],
      ['D', 'Dm', 'A', 'F#m', 'Bm', 'E', 'Bm,E', 'E'],
      ['A', 'E/G#', 'F#m', 'D,E']),
    mel: [].concat(
      fill(null, 4),
      TA, ['E5 - C#5 - E5 A5 - E5', 'G#5 - - - B5 - . .', 'A5 - F#5 - C#5 - F#5 A5', 'B5 - A5 - F#5 - D5 -', 'D#5 - F#5 - A5 - B5 -', 'G#5 - - - E5 - . .'],
      ['E5 - A5 - C#6 - B5 A5', 'F#5 - - - A5 - D6 -', 'C#6 - B5 A5 E5 - C#5 -', 'B4 - - - E5 - G#5 -', 'A5 - F#5 - D5 - F#5 A5', 'B5 - G#5 - E5 - B5 -', 'A5 - - - - - . .', '. . E5 F#5 G#5 - A5 B5'],
      ['C#6 - - B5 A5 - F#5 -', 'B5 - - A5 G#5 - E5 -', 'E5 - G#5 - C#6 - B5 -', 'A5 - - - F#5 - . .', 'D6 - - C#6 B5 - A5 -', 'B5 - C#6 - D6 - E6 -', 'C#6 - - - A5 - . .', 'G5 - - - E5 - C#5 -'],
      ['F#5 - - - A5 - D6 -', 'F5 - - - A5 - D6 -', 'E6 - C#6 - A5 - E5 -', 'F#5 - A5 - C#6 - A5 -', 'D6 - - C#6 B5 - F#5 -', 'G#5 - B5 - E6 - D6 -', 'C#6 - B5 - A5 - G#5 -', 'B5 - - - - - . .'],
      fill(null, 4)),
    counter: [].concat(
      ['E6 - C#6 - A5 - E5 -', 'E6 - B5 - G#5 - E5 -', 'F#6 - C#6 - A5 - F#5 -', 'F#6 - D6 - E6 - B5 -'],
      fill(null, 32),
      ['C#6 - E6 - A6 - E6 -', 'B5 - E6 - G#6 - E6 -', 'A5 - C#6 - F#6 - C#6 -', 'A5 - D6 - B5 - E6 -']),
    counterPart: 'bell',
    bass: [].concat(
      fill('R...R...R...R.O.', 4),
      fill('R.OR.5O.R.OR5.O.', 16),
      fill('R-R-O-R-5-R-O-R-', 8),
      fill('R---R-O-5---R-O-', 8),
      fill('R...R...R...R.O.', 4)),
    pad: [].concat(fill(null, 4), fill('p-------p-------', 16), fill('P-------P-------', 8), fill('P---------------', 8), fill(null, 4)),
    arp: [].concat(fill(null, 4), fill('0.1.2.1.0.1.2.1.', 8), fill('0...2...3...2...', 8), fill('0.1.2.3.4.3.2.1.', 8), fill('0...1...2...3...', 8), fill(null, 4)),
    drums: [].concat(
      fill('k...k...k...k.h.', 4),
      fill('k.h.s.hkk.h.s.h.', 16),
      fill('k.h.s.h.k.k.s.ho', 8),
      fill('k.h.k.h.s.h.k.h.', 8),
      fill('k...k...k...k.h.', 4)),
    fill: [   // 4小節ごとの フィルは 8小節の 区切り（前奏・A・A'・B・C・むすびの おわり）だけ。そのほかの 4小節目は ふだんの 形
      'k...k...k...s.s.', 'k.h.s.hkk.h.s.h.', 'k.h.s.h.s.s.t.T.', 'k.h.s.hkk.h.s.h.', 'k.h.s.h.s.s.t.T.',
      'k.h.s.h.k.k.s.ho', 'k.h.s.h.s.s.t.T.', 'k.h.k.h.s.h.k.h.', 'k.h.k.s.s.s.T.T.', 'k...k...k.s.s.S.'], fillEvery: 4,
    crashAt: [4, 12, 20, 28],
    bassOct: 36, arpOct: 72, padCenter: 64
  };

  // ------------------------------------------------------------------
  // stage「はねかえり 考えちゅう」 A 8（はねる スタッカート）・B 8（のびやかに）・A' 8・C 8（E♭m の 色）
  // ------------------------------------------------------------------
  var SA = ['D5 . F5 . Bb5 . A5 Bb5', 'G5 . D5 . Bb4 - . .', 'Eb5 . G5 . Bb5 . C6 Bb5', 'A5 - - - F5 - . .'];
  SONGS.stage = {
    name: 'はねかえり 考えちゅう', bpm: 112, bars: 32,
    chords: [].concat(
      ['Bb', 'Gm', 'Eb', 'F', 'Bb', 'Gm', 'Cm7', 'F'],
      ['Eb', 'F', 'Dm', 'Gm', 'Eb', 'F', 'Gm,F', 'Eb,F'],
      ['Bb', 'Gm', 'Eb', 'F', 'Dm', 'Gm', 'Cm7,F', 'Bb'],
      ['Eb', 'Ebm', 'Bb', 'G7', 'Cm', 'F', 'Dm,Gm', 'Cm7,F']),
    mel: [].concat(
      SA, ['D5 . F5 . Bb5 . D6 C6', 'Bb5 . G5 . D5 . G5 A5', 'Bb5 . G5 . Eb5 . C5 .', 'F5 - - - . . . .'],
      ['G5 - - - Bb5 - - -', 'A5 - - - C6 - - -', 'F5 - - - A5 - D6 -', 'D6 - - - Bb5 - . .', 'G5 - - - Bb5 - Eb6 -', 'C6 - - - A5 - F5 -', 'G5 - Bb5 - A5 - C6 -', 'Bb5 - - - A5 - . .'],
      SA, ['F5 . A5 . D6 . C6 A5', 'Bb5 . G5 . D5 . F5 G5', 'Eb5 . G5 . F5 . A5 .', 'Bb5 - - - . . . .'],
      ['G5 - Bb5 - Eb6 - D6 C6', 'Gb5 - Bb5 - Eb6 - Db6 Bb5', 'F5 - - D5 Bb4 - D5 F5', 'B4 - D5 - F5 - G5 -', 'Eb5 - G5 - C6 - Bb5 G5', 'A5 - C6 - F6 - Eb6 C6', 'D6 - C6 - Bb5 - A5 -', 'G5 - - - F5 - . .']),
    counter: [].concat(
      fill(null, 8),
      ['. . . . . . Eb6 D6', '. . . . . . F6 Eb6', '. . . . . . F6 -', '. . . . . . G5 A5', '. . . . . . G6 F6', '. . . . . . C6 -', null, '. . . . . . C6 -'],
      fill(null, 16)),
    counterPart: 'bell',
    bass: [].concat(
      fill('R.R.5...R.R.3...', 8),
      fill('R---5---R---5---', 8),
      fill('R.R.5...R.R.3...', 8),
      fill('R---R-5-O---5---', 8)),
    pad: [].concat(fill(null, 8), fill('p-------p-------', 8), fill('p...p...p...p...', 8), fill('P-------P-------', 8)),
    arp: [].concat(fill('0...1...2...1...', 8), fill('0.1.2.1.0.1.2.1.', 8), fill('0...1...2...1...', 8), fill('0.2.1.2.0.2.1.2.', 8)),
    drums: [].concat(
      fill('k.m.h.m.s.m.h.m.', 8),
      fill('k...h...s...h.h.', 8),
      fill('k.m.h.m.s.m.h.m.', 8),
      fill('k.h.h.k.s.h.h.h.', 8)),
    fill: ['k.m.h.m.s.m.h.m.', 'k.m.h.m.s.s.t.t.', 'k...h...s...h.h.', 'k...h...s.s.t.T.', 'k.m.h.m.s.m.h.m.', 'k.m.h.m.s.s.t.t.', 'k.h.h.k.s.h.h.h.', 'k.h.s.h.s.s.T.T.'], fillEvery: 4,
    crashAt: [0, 16],
    bassOct: 36, arpOct: 72, padCenter: 64
  };

  // ------------------------------------------------------------------
  // dungeon「どんぐり 洞窟 たんけん」 前奏 4・A 8・A' 8・B 8（長調で 少し 明るく）・C 8（A♭ で あやしく）
  // ------------------------------------------------------------------
  var DA = ['G4 - Bb4 - D5 - - G5', 'F5 - D5 - Bb4 - C5 D5'];
  SONGS.dungeon = {
    name: 'どんぐり 洞窟 たんけん', bpm: 120, bars: 36,
    chords: [].concat(
      ['Gm', 'Eb', 'F', 'D'],
      ['Gm', 'Gm', 'Eb', 'F', 'Gm', 'Gm', 'Cm', 'D'],
      ['Gm', 'Gm', 'Eb', 'F', 'Bb', 'F/A', 'Cm,D', 'Gm'],
      ['Eb', 'F', 'Bb', 'Gm', 'Eb', 'F', 'Am7b5', 'D'],
      ['Cm', 'Gm', 'Ab', 'Eb', 'Cm', 'Gm', 'Ab', 'D']),
    mel: [].concat(
      fill(null, 4),
      DA, ['Eb5 - - - G5 - F5 Eb5', 'D5 - - - C5 - . .', 'G4 - Bb4 - D5 - G5 A5', 'Bb5 - A5 - G5 - D5 -', 'Eb5 - D5 - C5 - Eb5 G5', 'F#5 - - - D5 - . .'],
      DA, ['Eb5 - G5 - Bb5 - C6 Bb5', 'A5 - - - F5 - . .', 'D5 - F5 - Bb5 - A5 G5', 'F5 - - - C5 - A4 C5', 'Eb5 - D5 C5 D5 - F#5 A5', 'G5 - - - - - . .'],
      ['Bb5 - - G5 Eb5 - G5 -', 'C6 - - A5 F5 - A5 -', 'D6 - C6 Bb5 F5 - D5 F5', 'G5 - - - D5 - . .', 'Eb5 - G5 - Bb5 - Eb6 -', 'D6 - C6 - A5 - F5 -', 'Eb5 - - C5 A4 - C5 Eb5', 'D5 - - - F#5 - A5 -'],
      ['C6 - - Bb5 G5 - Eb5 -', 'D5 - - - G5 - Bb5 -', 'C6 - - Bb5 Ab5 - Eb5 -', 'G5 - - - Bb5 - . .', 'Eb6 - D6 C6 G5 - C6 -', 'Bb5 - A5 G5 D5 - G5 -', 'Ab5 - G5 F5 Eb5 - C5 -', 'D5 - F#5 - A5 - C6 -']),
    counter: [].concat(
      ['G5 - - - D5 - - -', 'G5 - - - Bb5 - - -', 'A5 - - - C6 - - -', 'F#5 - - - A5 - - -'],
      fill(null, 32)),
    counterPart: 'bell',
    bass: [].concat(
      fill('R-------R-------', 4),
      fill('R-R-O-R-R-R-5-R-', 16),
      fill('R---R-5-O---5---', 8),
      fill('R.RR.RR.R.RR.R5.', 8)),
    pad: [].concat(fill('P-------P-------', 4), fill('p-------p-------', 16), fill('P-------P-------', 8), fill('P---------------', 8)),
    arp: [].concat(fill('0...1...2...3...', 4), fill(null, 8), fill('0.1.2.3.2.1.0.1.', 8), fill('0...2...3...2...', 8), fill('0.1.2.1.0.1.2.1.', 8)),
    drums: [].concat(
      fill('k.......k...h.h.', 4),
      fill('k.h.s.h.k.hks.h.', 16),
      fill('k.h.s.hkk.h.s.ho', 8),
      fill('kkh.s.hkk.hks.hh', 8)),
    fill: ['k.......k...s.s.', 'k.h.s.h.k.hks.h.', 'k.h.s.h.t.t.t.T.', 'k.h.s.h.k.hks.h.', 'k.h.s.s.t.t.T.T.', 'k.h.s.hkk.h.s.ho', 'k.h.s.h.s.s.t.t.', 'kkh.s.hkk.hks.hh', 'k.s.s.s.t.t.TTTT'], fillEvery: 4,
    crashAt: [4, 20, 28],
    bassOct: 36, arpOct: 72, padCenter: 62
  };

  // ------------------------------------------------------------------
  // boss「でっかい やつが きた」 リフ 4・A 8・A' 8・B 8（きざむ）・C 8（いちばん 高く）・リフ 4・のぼり 4
  // ------------------------------------------------------------------
  var RIFF = ['F#4 . F#4 A4 C#5 . F#5 E5', 'F#5 . E5 C#5 A4 . C#5 E5', 'D5 . D5 F#5 A5 . B5 A5', 'G#5 - - - E#5 - C#5 -'];
  var BA = ['C#5 - - F#5 A5 - G#5 F#5', 'A5 - - F#5 D5 - F#5 A5'];
  SONGS.boss = {
    name: 'でっかい やつが きた', bpm: 156, bars: 44,
    chords: [].concat(
      ['F#m', 'F#m', 'D', 'C#'],
      ['F#m', 'D', 'E', 'C#', 'F#m', 'D', 'Bm', 'C#'],
      ['F#m', 'D', 'E', 'C#', 'Bm', 'C#', 'F#m', 'F#m'],
      ['D', 'E', 'F#m', 'F#m', 'D', 'E', 'C#', 'C#'],
      ['Bm', 'C#', 'F#m', 'D', 'Bm', 'C#', 'D', 'C#'],
      ['F#m', 'F#m', 'D', 'C#'],
      ['D', 'E', 'C#', 'C#']),
    mel: [].concat(
      RIFF,
      BA, ['B5 - - G#5 E5 - B4 -', 'E#5 - - - G#5 - C#6 -', 'C#6 - - B5 A5 - F#5 -', 'D6 - - C#6 B5 - A5 -', 'B5 - D6 - F#6 - E6 D6', 'C#6 - - - - - . .'],
      BA, ['B5 - - G#5 E5 - G#5 B5', 'C#6 - - B5 G#5 - E#5 -', 'D6 - C#6 B5 F#5 - B5 D6', 'E#6 - - - C#6 - G#5 -', 'A5 - - - F#5 - . .', '. . C#5 - F#5 - A5 -'],
      ['A5 . A5 . F#5 . A5 B5', 'B5 . B5 . G#5 . B5 C#6', 'C#6 - A5 - F#5 - C#5 -', 'F#5 . F#5 . A5 . C#6 .', 'D6 . D6 . A5 . D6 E6', 'E6 . E6 . B5 . G#5 E5', 'E#5 - G#5 - C#6 - E#6 -', 'G#5 - - - - - . .'],
      ['D6! - - C#6 B5 - F#5 -', 'E#6! - - D6 C#6 - G#5 -', 'F#6 - - E6 C#6 - A5 -', 'A5 - - - F#5 - D5 -', 'B5 - D6 - F#6 - E6 D6', 'C#6 - E#6 - C#6 - G#5 E#5', 'F#5 - A5 - D6 - F#6 -', 'E#6 - - - C#6 - - -'],
      RIFF,
      ['A5 - - - B5 - - -', 'C#6 - - - D6 - - -', 'E#6 - - - - - - -', '. . . . . . . .']),
    bass: [].concat(
      fill('R.RR.RR.R.RR.RO.', 4),
      fill('R-R-O-R-R-R-O-R-', 16),
      fill('RRR-RRR-RRR-R-O-', 8),
      fill('R-O-R-O-R-O-R-O-', 8),
      fill('R.RR.RR.R.RR.RO.', 4),
      fill('R-R-R-R-R-R-R-R-', 4)),
    pad: [].concat(fill(null, 4), fill('p-------p-------', 16), fill(null, 8), fill('P-------P-------', 8), fill(null, 4), fill('P---------------', 4)),
    arp: [].concat(fill(null, 4), fill('0.3.1.3.2.3.1.3.', 16), fill('0123012301230123', 8), fill('0.1.2.3.4.3.2.1.', 8), fill(null, 4), fill('0.1.2.3.4.5.6.5.', 4)),
    drums: [].concat(
      fill('k..k..k.s..k..k.', 4),
      fill('x.h.S.hkk.x.S.hm', 16),
      fill('kkh.S.hkk.hkS.hh', 8),
      fill('x.x.S.x.x.x.S.xS', 8),
      fill('k..k..k.s..k..k.', 4),
      fill('k.h.s.h.k.h.s.h.', 4)),
    fill: ['k..k..k.s.s.S.S.', 'x.h.S.hkk.x.S.hm', 'x.h.S.hkk.s.SSSS', 'x.h.S.hkk.x.S.hm', 'x.h.S.hkk.s.SSSS', 'kkh.S.hkk.hkS.hh', 'kks.S.s.S.s.SSSS', 'x.x.S.x.x.x.S.xS', 'x.x.S.x.s.s.SSSS', 'k..k..k.s.s.S.S.', 'k.s.s.s.ssssSSSS'], fillEvery: 4,
    crashAt: [4, 12, 20, 28, 36],
    bassOct: 36, arpOct: 72, padCenter: 64
  };

  root.KYU_FM_SONGS = SONGS;
})(typeof window !== 'undefined' ? window : this);
