/* ひっぱりキュッポ：ダンジョン（v3・まとまり 1〜3）。DOM には さわらない（物理・ルール・へや作り・描画）
   DSim は Sim（js/sim.js）を 引きつぐ。ステージ・エンドレスの Sim は そのまま。
   1ターン＝ 自分の 1発 → 止まって 0.3秒 → テキの番（カウント −1・0 で こうげき・うごく）。
   パワー：うちだし 1、かべ・箱・とびら・うごく箱・われる箱 +1、ぽよん台 +2、上限 5。テキに 当てると パワー ぶん ダメージ（へらない）。
   たね：へや＝たね＋フロア、テキの うごき＝たね＋2000＋フロア×100＋ターン（docs/dungeon-spec.md 11） */
(function () {
  'use strict';
  var S = window.HippariSim, A = window.HippariArt, Sim = S.Sim, rng = S.rng;
  var W = S.W, H = S.H, M = S.M, R = S.R, INK = A.INK;
  var FLOORS = 30;                 // 30 フロア（持ち主の 決定 ②）
  var HEARTS = 5, HEARTS_MAX = 9;
  var PW_CAP = 5, HIT_V = 120, HIT_CD = 0.15, BOUNCE_MIN = 40;
  var PHASE_WAIT = 0.3, PHASE_END = 0.9, CLEAR_WAIT = 0.6;
  var ACORN_R = 9;

  /* ---------- テキ（7しゅ）【数字は 仮決め・spec 7】
     zone：数字＝まわりの まる・'sure'＝かならず 当たる・'beam'＝まっすぐ（はば 40）・'spawn'＝ポムリンを 出す・'help'＝まわりの カウント +1 ---------- */
  var ETYPES = {
    pomu: { name: 'ポムリン', hp: 2, cnt: 3, zone: 80, cost: 1, from: 1, drop: 1, r: 16, atk: 'ドスン（赤い まるの中）' },
    toge: { name: 'トゲコロ', hp: 3, cnt: 2, zone: 50, cost: 2, from: 2, drop: 1, r: 16, atk: 'チクッ（赤い まるの中）・毎ターン ちかづく', step: 40 },
    ponpo: { name: 'ポンポコ', hp: 1, cnt: 2, zone: 70, cost: 1, from: 3, drop: 1, r: 16, atk: 'じばく（赤い まるの中）・たおすと まわりに 2ダメ', blast: 70, blastDmg: 2 },
    fuwa: { name: 'フワリ', hp: 2, cnt: 3, zone: 'sure', cost: 2, from: 4, drop: 2, r: 16, atk: 'たま（かならず 当たる）・2ターンで ワープ' },
    kachi: { name: 'カチカチ', hp: 4, cnt: 4, zone: 'beam', cost: 3, from: 6, drop: 2, r: 16, atk: 'ビーム（まっすぐ）・前の たては 0ダメ', beam: 20, shield: Math.PI / 3 },
    sumo: { name: 'スモリン', hp: 5, cnt: 3, zone: 'spawn', cost: 3, from: 8, drop: 3, r: 17, atk: 'ポムリンを 出す（6体まで）' },
    mirror: { name: 'ハネカエル', hp: 3, cnt: 2, zone: 'help', cost: 2, from: 12, drop: 2, r: 16, atk: 'はじく（パワー +1）・まわりの カウント +1', help: 100 }
  };
  /* ボス（まとまり 4）：ドッスン山。小わざ（cnt）＝まわり 110 に ドスン −1、大わざ（cntB・★）＝へやの 左／右 半分に いわ ふらし −2（ねらう がわは いつも 予告）、
     4ターンごとに ポムリンを 1体（おとも）。うしろ（上がわ）の ひび＝よわてん：ダメ ×2。HP が 半分を 切ると おこった（カウント −1・最小 2）【数字は 仮決め・spec 9】 */
  ETYPES.boss = { name: 'ドッスン山', hp: 160, cnt: 3, cntB: 5, zone: 110, cost: 0, from: 999, drop: 0, r: 44, boss: true, big: 2, spawnEvery: 4, weak: 0.6,
    atk: 'ドスン（まわり 110）・★いわ ふらし（半分・−2）・おとも' };
  /* B10＝ドッスン山。B20・B30 は（TODO：ヒュルル・ゴトゴト）いまは ドッスン山の 色ちがい・HP を ふやして 仮置き */
  var BOSSES = { 1: { name: 'ドッスン山', hp: 160, tint: 0 }, 2: { name: 'ドッスン山 改', hp: 270, tint: 1 }, 3: { name: 'ドッスン山 王', hp: 380, tint: 2 } };   // まとまり 7：40／70／110 → 160／270／380（ボット greedy で 6〜9発）
  var BOSS_HIT_CD = 0.5;   // ボスは 大きいので はさまって 連打に ならないよう 0.5秒に 1回【仮決め】
  var INTRO_T = 1.8, INTRO_LAND = 0.9;   // ボスの 登場（上から ドスン）：UI が introT＝1.8 を 入れる。0.9 で 着地
  var BOSS_ACORNS = 20, BOSS_HEARTS = 2, REST_HEARTS = 3, CHEST_ACORNS = 10, CHEST_HEARTS = 1, TREASURE_BUDGET = 0.7;
  /* フロアの しゅるい：10・20・30＝ボス、5・15・25＝やすみ部屋、7・17・27＝たからの へや（spec 2.1） */
  function kindOf(f) { var m = f % 10; return m === 0 ? 'boss' : m === 5 ? 'rest' : m === 7 ? 'treasure' : 'normal'; }
  function bossLv(f) { return Math.max(1, Math.min(3, Math.round(f / 10))); }
  var ORDER = ['pomu', 'toge', 'ponpo', 'fuwa', 'kachi', 'sumo', 'mirror'];
  var STRONG_FROM = 9, STRONG_P = 0.3, MAX_ENEMIES = 6;

  /* ---------- ちから（まとまり 3：はじめの 8しゅ）【数字は 仮決め・spec 6.2】 ----------
     rar：n＝ふつう・r＝レア・s＝すごい。eff(Lv)：その Lv の ききめ（カードには「つぎの Lv」だけ 書く） */
  var POWERS = {
    spring: { name: 'はずみ上手', rar: 'n', max: 3, ic: '弾', eff: function (l) { return 'パワーの 上限 <b>' + (5 + 2 * (l - 1)) + ' → ' + (5 + 2 * l) + '</b>'; } },
    rocket: { name: 'ロケットスタート', rar: 'n', max: 3, ic: '発', eff: function (l) { return 'うちだしの パワー <b>' + l + ' → ' + (l + 1) + '</b>'; } },
    round: { name: 'まるまる', rar: 'n', max: 3, ic: '丸', eff: function (l) { return 'からだが 大きく <b>' + (14 + 3 * (l - 1)) + ' → ' + (14 + 3 * l) + '</b>。当たりやすい'; } },
    tough: { name: 'かたい からだ', rar: 'n', max: 4, ic: '♥', eff: function (l) { return '最大ハート <b>+1</b>・ハート <b>+1</b>'; } },
    magnet: { name: 'どんぐりじしゃく', rar: 'n', max: 3, ic: '磁', eff: function (l) { return 'まわり <b>' + [0, 60, 100, 150][l] + '</b> の どんぐりを すいよせる'; } },
    pierce: { name: 'つらぬき', rar: 'r', max: 3, ic: '貫', eff: function (l) { return 'テキで はね返らず <b>つきぬける</b>（1発で ' + l + '体まで）'; } },
    crit: { name: 'かいしん', rar: 'r', max: 3, ic: '会', eff: function (l) { return '<b>' + (20 + 15 * (l - 1)) + '%</b> で ダメージ <b>×2</b>'; } },
    comet: { name: 'ほうき星', rar: 's', max: 1, ic: '星', eff: function (l) { return 'かべの はね返りで パワー <b>+2</b>・上限 <b>+3</b>'; } }
  };
  var POW_ORDER = ['spring', 'rocket', 'round', 'tough', 'magnet', 'pierce', 'crit', 'comet'];
  var RARITY = { n: 0.65, r: 0.28, s: 0.07 }, REROLLS = 1;
  function mix(seed, tag) { return S.hashStr((seed >>> 0) + ':' + tag); }
  /* むずかしさの 係数（まとまり 7：tools/dbot.js の ボットで 決める。ボットは window.__dgTune で ためしに かえられる） */
  /* まとまり 7 で 決めた（ボット greedy・たね 30）：予算 2＋1.0f（もとは 0.7f）・HP ×(1＋0.12(f−1))（もとは 0.07）・つよい テキ 30%（もとは 15%）で こうげき −2 */
  var TUNE = Object.assign({ budB: 2, budK: 1.0, hpK: 0.12, strongP: STRONG_P, strongDmg: 2 }, window.__dgTune || {});
  function budget(f) { return TUNE.budB + Math.floor(f * TUNE.budK); }
  function hpAt(base, f) { return Math.max(1, Math.round(base * (1 + TUNE.hpK * (f - 1)))); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- へやの わく 16（手がき）：walls＝かならず 置く かべ、boxes＝箱の 置き場の 候補、from＝出はじめ ---------- */
  var FRAMES = [
    { name: 'ひろば', from: 1, walls: [], boxes: [[60, 210, 80, 18], [220, 210, 80, 18], [150, 330, 60, 18]] },
    { name: 'ふたつの はしら', from: 1, walls: [[90, 190, 18, 80], [252, 190, 18, 80]], boxes: [[150, 120, 60, 18], [150, 330, 60, 18]] },
    { name: 'よこ一文字', from: 1, walls: [[120, 250, 120, 18]], boxes: [[30, 150, 60, 18], [270, 150, 60, 18]] },
    { name: 'かどの たな', from: 1, walls: [[12, 150, 70, 18], [278, 150, 70, 18]], boxes: [[150, 260, 60, 18], [40, 340, 60, 18], [260, 340, 60, 18]] },
    { name: 'まんなかの しま', from: 2, walls: [[155, 220, 50, 50]], boxes: [[50, 120, 70, 18], [240, 120, 70, 18], [50, 350, 70, 18]] },
    { name: 'ろうか', from: 3, walls: [[96, 130, 18, 170], [246, 130, 18, 170]], boxes: [[150, 90, 60, 18], [20, 360, 60, 18], [280, 360, 60, 18]] },
    { name: 'かいだん', from: 3, walls: [[40, 150, 70, 18], [145, 245, 70, 18], [250, 340, 70, 18]], boxes: [[250, 100, 18, 60]] },
    { name: 'さかさ かいだん', from: 3, walls: [[250, 150, 70, 18], [145, 245, 70, 18], [40, 340, 70, 18]], boxes: [[92, 100, 18, 60]] },
    { name: 'じゅうじ', from: 4, walls: [[171, 180, 18, 100], [130, 221, 100, 18]], boxes: [[40, 110, 60, 18], [260, 110, 60, 18], [40, 360, 60, 18]] },
    { name: 'コの字', from: 5, walls: [[110, 110, 140, 18], [110, 110, 18, 80], [232, 110, 18, 80]], boxes: [[30, 300, 70, 18], [260, 300, 70, 18]] },
    { name: 'でっぱり', from: 5, walls: [[12, 200, 90, 18], [258, 300, 90, 18]], boxes: [[200, 120, 70, 18], [40, 370, 60, 18]] },
    { name: 'ふたつの しま', from: 6, walls: [[70, 240, 50, 36], [240, 240, 50, 36]], boxes: [[150, 130, 60, 18], [150, 360, 60, 18]] },
    { name: 'さく', from: 7, walls: [[30, 170, 90, 18], [240, 170, 90, 18], [150, 90, 60, 18]], boxes: [[60, 320, 70, 18], [230, 320, 70, 18]] },
    { name: 'Vの字', from: 8, walls: [[60, 120, 18, 120], [282, 120, 18, 120], [150, 310, 60, 18]], boxes: [[150, 160, 60, 18]] },
    { name: 'まんなかの たて', from: 9, walls: [[171, 90, 18, 190]], boxes: [[40, 200, 70, 18], [250, 200, 70, 18], [60, 360, 60, 18]] },
    { name: '4つの はしら', from: 10, walls: [[88, 130, 24, 24], [248, 130, 24, 24], [88, 300, 24, 24], [248, 300, 24, 24]], boxes: [[150, 215, 60, 18]] }
  ];
  /* たからの へや：上の まんなかの くぼみ（かべ 2まい＋とびら）の おくに たからばこ。スイッチで とびらが ひらく */
  var NOOK = { walls: [[128, 12, 16, 84], [216, 12, 16, 84]], gate: [144, 80, 72, 14, 1], chest: [180, 44], zone: [112, 0, 136, 116] };
  var SW_SPOTS = [[52, 430], [308, 430], [52, 250], [308, 250], [60, 130], [300, 130], [180, 330]];
  function nook(q) { var z = NOOK.zone; return q[0] < z[0] + z[2] && q[0] + q[2] > z[0] && q[1] < z[1] + z[3] && q[1] + q[3] > z[1]; }
  /* ボスの へや（決まった わく）：ボス 1体＋おとも。lv 2・3（B20・B30）は TODO：いまは ドッスン山の 色ちがい */
  function bossFloor(seed, f) {
    var lv = bossLv(f), loop = Math.floor((f - 1) / 30), B = BOSSES[lv], hp = Math.round(B.hp * (1 + 0.6 * loop));
    var en = [['boss', 180, 190, hp, 0, lv], ['pomu', 95, 345, hpAt(2, f), 0], ['pomu', 290, 262, hpAt(2, f), 0]];
    if (lv >= 2) en[1] = ['toge', 95, 345, hpAt(3, f), 0];
    if (lv >= 3) en.push(['kachi', 300, 110, hpAt(4, f), 0, 2.6]);
    return { kind: 'boss', boss: lv, goal: {}, limit: 1e9, pad: [180, 500], floor: f, frame: -1, blocks: [[20, 280, 62, 18], [278, 330, 62, 18]], holes: [], pads: [[60, 150, 16]], breaks: [], fans: [], movers: [], enemies: en };
  }
  /* フロアの わく：たね＋フロアで 決まる。同じ わくは 3フロア つづけて 出ない（f−1・f−2 と ちがう） */
  function frameOf(seed, f) {
    var prev = [];
    for (var i = 1; i <= f; i++) {
      var rand = rng(mix(seed, 'frame' + i)), can = [], tr = kindOf(i) === 'treasure';
      for (var j = 0; j < FRAMES.length; j++) if (FRAMES[j].from <= i && prev.indexOf(j) < 0 && !(tr && FRAMES[j].walls.some(nook))) can.push(j);
      var pick = can[Math.floor(rand() * can.length)];
      prev.push(pick); if (prev.length > 2) prev.shift();
    }
    return pick;
  }

  /* ---------- へや作り（たね＋フロアで 決まる）【仮決め】 ----------
     1 わく → 2 しかけ → 3 テキ（予算・おひろめ・つよい）→ 4 置き場（スタート台から 120・たがいに 40・はんいが スタート台に かかるのは 1体まで）
     → 5「1発で とどく」チェック（向き 72×強さ 5）。だめなら 同じ ながれの たねで 置き直す（最大 20回） */
  var REACH_TRIES = 20;
  function covers(t, x, y, face, px, py) {
    var z = ETYPES[t].zone;
    if (typeof z === 'number') return Math.hypot(px - x, py - y) <= z;
    if (z === 'beam') return beamHit(x, y, face, ETYPES[t].beam, px, py);
    return false;
  }
  function beamHit(x, y, face, half, px, py) {
    var dx = px - x, dy = py - y, c = Math.cos(face), s = Math.sin(face), along = dx * c + dy * s;
    return along >= 0 && Math.abs(-dx * s + dy * c) <= half;
  }
  var cache = {}, cacheKeys = [];
  function genFloor(seed, f, opt) {
    if (opt) return makeFloor(seed, f, opt);
    var key = (seed >>> 0) + ':' + f;
    if (!cache[key]) { cache[key] = JSON.stringify(makeFloor(seed, f)); cacheKeys.push(key); if (cacheKeys.length > 8) delete cache[cacheKeys.shift()]; }
    return JSON.parse(cache[key]);
  }
  function makeFloor(seed, f, opt) {
    var check = !(opt && opt.noReach), kind = kindOf(f);
    if (kind === 'rest') return { kind: 'rest', goal: {}, limit: 1e9, pad: [180, 500], floor: f, frame: -1, blocks: [], holes: [], pads: [], breaks: [], fans: [], movers: [], enemies: [], reach: true };
    if (kind === 'boss') { var bd = bossFloor(seed, f); bd.reach = check ? reachable(bd).all : null; return bd; }
    var rand = rng(mix(seed, 'room' + f)), fi = frameOf(seed, f), FR = FRAMES[fi], last = null, tre = kind === 'treasure';
    for (var tries = 0, reachN = 0; tries < 80; tries++) {
      var d = { kind: kind, goal: {}, limit: 1e9, pad: [180, 500], blocks: [], holes: [], pads: [], breaks: [], fans: [], movers: [], enemies: [], floor: f, frame: fi };
      var pts = [[180, 500, 46]], rects = [];   // 置いた物：まる [x,y,半径] と 四角 [x,y,w,h]
      if (tre) { NOOK.walls.forEach(function (q) { d.blocks.push(q.slice()); }); d.gates = [NOOK.gate.slice()]; d.chest = NOOK.chest.slice(); rects.push(NOOK.zone); }
      var free = function (x, y, r) {
        for (var i = 0; i < pts.length; i++) if (Math.hypot(x - pts[i][0], y - pts[i][1]) < r + pts[i][2]) return false;
        for (i = 0; i < rects.length; i++) { var q = rects[i]; if (Math.hypot(x - clamp(x, q[0], q[0] + q[2]), y - clamp(y, q[1], q[1] + q[3])) < r) return false; }
        return true;
      };
      var rectFree = function (x, y, w, h, gap) {
        for (var i = 0; i < pts.length; i++) { var p = pts[i], cx = clamp(p[0], x, x + w), cy = clamp(p[1], y, y + h); if (Math.hypot(p[0] - cx, p[1] - cy) < p[2] + gap) return false; }
        for (i = 0; i < rects.length; i++) { var q = rects[i]; if (x < q[0] + q[2] + gap && x + w + gap > q[0] && y < q[1] + q[3] + gap && y + h + gap > q[1]) return false; }
        return true;
      };
      var i, n, x, y;
      // 1 わく：かべ＋箱（候補から 0〜2こ）
      FR.walls.forEach(function (q) { d.blocks.push(q.slice()); rects.push(q); });
      var nb = Math.min(FR.boxes.length, f <= 2 ? Math.floor(rand() * 2) : Math.floor(rand() * 3));
      var bs = FR.boxes.slice();
      for (i = 0; i < nb; i++) { var bq = bs.splice(Math.floor(rand() * bs.length), 1)[0]; if (rectFree(bq[0], bq[1], bq[2], bq[3], 4)) { d.blocks.push(bq.slice()); rects.push(bq); } }
      // 2 しかけ（spec 8 の 出はじめ）
      var gims = [];
      if (f >= 3) gims.push('pad'); if (f >= 5) gims.push('break'); if (f >= 6) gims.push('hole'); if (f >= 11) gims.push('mover'); if (f >= 14) gims.push('fan');
      var ng = !gims.length ? 0 : f <= 5 ? Math.floor(rand() * 2) : f <= 15 ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 2);
      if (f === 3 || f === 5 || f === 6) ng = Math.max(ng, 1);   // 出はじめの フロアは かならず 1こ（おひろめ）
      for (i = 0; i < ng; i++) {
        var gk = i === 0 && (f === 3 || f === 5 || f === 6 || f === 11 || f === 14) ? gims[gims.length - 1] : gims[Math.floor(rand() * gims.length)];
        for (n = 0; n < 40; n++) {
          if (gk === 'pad') { x = 50 + rand() * 260; y = 70 + rand() * 340; if (free(x, y, 40)) { d.pads.push([Math.round(x), Math.round(y), 16]); pts.push([x, y, 18]); break; } }
          else if (gk === 'break') { x = 40 + rand() * 230; y = 70 + rand() * 330; if (rectFree(x, y, 60, 22, 18)) { d.breaks.push([Math.round(x), Math.round(y), 60, 22]); rects.push([x, y, 60, 22]); break; } }
          else if (gk === 'hole') { x = 44 + rand() * 272; y = 60 + rand() * 380; var hr = 19 + Math.round(rand() * 4); if (free(x, y, hr + 22) && Math.hypot(x - 180, y - 500) > 100) { d.holes.push([Math.round(x), Math.round(y), hr]); pts.push([x, y, hr]); break; } }
          else if (gk === 'fan') { if (d.fans.length) break; y = 140 + rand() * 220; d.fans.push([M, Math.round(y), W - 2 * M, 54, rand() < 0.5 ? 0 : 2]); break; }
          else { x = 60 + rand() * 170; y = 100 + rand() * 280; if (rectFree(x - 50, y - 6, 170, 30, 16)) { d.movers.push([Math.round(x), Math.round(y), 70, 18, 50, 0, 2.4]); rects.push([x - 50, y - 6, 170, 30]); break; } }
        }
      }
      // たからの へや：スイッチ（候補から 1つ）
      if (tre) {
        var sws = SW_SPOTS.slice(), swp = null;
        while (sws.length && !swp) { var c0 = sws.splice(Math.floor(rand() * sws.length), 1)[0]; if (free(c0[0], c0[1], 34)) swp = c0; }
        if (!swp) continue;
        d.sw = [[swp[0], swp[1], 1]]; pts.push([swp[0], swp[1], 20]);
      }
      // 3 テキ（予算を ねだんで うめる・2〜6体・出はじめの テキは かならず 1体・F9〜 つよい 15%。たからの へやは 予算 −30%）
      var avail = ORDER.filter(function (t) { return ETYPES[t].from <= f; });
      var list = [], left = tre ? Math.floor(budget(f) * TREASURE_BUDGET) : budget(f), strongAt = -1;
      avail.forEach(function (t) { if (ETYPES[t].from === f) { list.push(t); left -= ETYPES[t].cost; } });
      if (f >= STRONG_FROM && rand() < TUNE.strongP) {
        var sc = avail.filter(function (t) { return ETYPES[t].cost * 2 <= left; });
        if (sc.length) { var st = sc[Math.floor(rand() * sc.length)]; strongAt = list.length; list.push(st); left -= ETYPES[st].cost * 2; }
      }
      while (list.length < MAX_ENEMIES) {
        var can = avail.filter(function (t) { return ETYPES[t].cost <= left; });
        if (!can.length) break;
        var t = can[Math.floor(rand() * can.length)];
        list.push(t); left -= ETYPES[t].cost;
      }
      while (list.length < 2) list.push('pomu');
      // 4 置き場
      var ok = true, placed = [], padN = 0;
      for (i = 0; i < list.length && ok; i++) {
        var et = list[i], er = ETYPES[et].r, face = 0;
        for (n = 0; n < 120; n++) {
          x = Math.round(40 + rand() * 280); y = Math.round(50 + rand() * 360);
          face = et === 'kachi' ? Math.round((rand() * 2 - 1) * Math.PI * 100) / 100 : 0;
          if (Math.hypot(x - 180, y - 500) < 120 || !free(x, y, er + 14)) continue;
          if (placed.some(function (p) { return Math.hypot(x - p[0], y - p[1]) < 2 * er + 40; })) continue;
          if (d.fans.some(function (q) { return y + er > q[1] && y - er < q[1] + q[3]; })) continue;
          if (padN >= 1 && covers(et, x, y, face, 180, 500)) continue;   // はんいが スタート台に かかる テキは 1体まで
          break;
        }
        if (n >= 120) { ok = false; break; }
        if (covers(et, x, y, face, 180, 500)) padN++;
        placed.push([x, y]);
        var hp = hpAt(ETYPES[et].hp, f) * (i === strongAt ? 2 : 1), row = [et, Math.round(x), Math.round(y), hp, i === strongAt ? 1 : 0];
        if (et === 'kachi') row.push(face);
        d.enemies.push(row);
      }
      if (!ok) continue;
      last = d;
      // 5 「1発で とどく」
      if (!check || reachN >= REACH_TRIES - 1) { d.reach = check ? reachable(d).all : null; return d; }
      reachN++;
      var rc = opt && opt.reachFn ? { all: opt.reachFn(d, reachN) } : reachable(d);
      if (rc.all) { d.reach = true; d.tries = reachN; return d; }
    }
    return last || { goal: {}, limit: 1e9, pad: [180, 500], floor: f, frame: fi, blocks: FR.walls.map(function (q) { return q.slice(); }), enemies: [['pomu', 110, 200, hpAt(2, f), 0], ['pomu', 250, 200, hpAt(2, f), 0]] };
  }
  /* 1発で とどくか：スタート台から 向き 72 × 強さ 5 を ためし、どの テキにも 速さ 120 以上で ふれる 手が あるか */
  var REACH_ANG = 72, REACH_POW = [1, 0.8, 0.6, 0.45, 0.3];
  function reachable(d) {
    var s = new DSim({ seed: 1, def: d }), n = d.enemies.length + (d.sw && d.sw.length ? 1 : 0), got = {}, cnt = 0, shots = 0;   // たからの へやは スイッチにも とどく
    s.probe = true; s.ev = {};
    for (var pi = 0; pi < REACH_POW.length && cnt < n; pi++) {
      for (var ai = 0; ai < REACH_ANG && cnt < n; ai++) {
        s.load(d); s.probe = true; s.reach = {};
        var ang = -Math.PI / 2 + (ai % 2 ? 1 : -1) * Math.ceil(ai / 2) * (Math.PI * 2 / REACH_ANG);   // まうえ から 左右へ
        s.shoot(ang, REACH_POW[pi]); shots++;
        for (var st = 0; st < 240 * 9 && s.k.moving; st++) {
          s.step(1 / 240);
          if (st % 24 === 0) { var all = true; for (var j = 0; j < n; j++) if (!got[j] && !s.reach[j]) { all = false; break; } if (all) break; }
        }
        for (var key in s.reach) if (!got[key]) { got[key] = 1; cnt++; }
      }
    }
    return { all: cnt >= n, got: got, shots: shots };
  }

  /* ---------- DSim ---------- */
  /* o: { seed, floor, hearts, acorns:{enemy,box,floor}, kills, turns, events } */
  function DSim(o) {
    o = o || {};
    this.floor = o.floor || 1;
    this.hearts = o.hearts == null ? HEARTS : o.hearts;
    this.heartsMax = o.heartsMax || HEARTS;
    this.acorns = Object.assign({ enemy: 0, box: 0, floor: 0, boss: 0, chest: 0 }, o.acorns || {});
    this.bosses = o.bosses || 0;
    this.kills = o.kills || 0;
    this.turns = o.turns || 0;
    this.pows = Object.assign({}, o.pows || {});   // もっている ちから { id: Lv }
    this.picks = (o.picks || []).slice();          // とった じゅん（バーの アイコン）
    this.rerolls = o.rerolls == null ? REROLLS : o.rerolls;
    this.applyPows();
    this.dungeon = true;
    var seed = (o.seed >>> 0) || 1;
    Sim.call(this, { seed: seed, events: o.events, stage: o.def || genFloor(seed, this.floor) });
  }
  DSim.prototype = Object.create(Sim.prototype);
  DSim.prototype.constructor = DSim;

  DSim.prototype.load = function (d) {
    Sim.prototype.load.call(this, d);
    var sideR = rng(mix(this.seed, 'side' + (d.floor || this.floor)));
    this.enemies = (d.enemies || []).map(function (p, i) {
      var T = ETYPES[p[0]];
      var e = { id: i, t: p[0], x: p[1], y: p[2], r: T.r, hp: p[3], max: p[3], strong: !!p[4], face: p[5] || 0, cnt: T.cnt, cnt0: T.cnt, dead: false, fl: 0, atk: 0, lastHit: -9, wcd: 2, tcd: 2, wx: null, wy: null, sx: null, sy: null, look: 0, die: 0 };
      if (T.boss) { e.face = 0; e.lv = p[5] || 1; e.name = BOSSES[e.lv].name; e.cntB = e.cntB0 = T.cntB; e.side = sideR() < 0.5 ? 0 : 1; e.scd = T.spawnEvery; e.angry = false; e.atkB = 0; e.atkSide = 0; }
      return e;
    });
    this.kind = d.kind || 'normal';
    this.boss = this.enemies.filter(function (e) { return e.t === 'boss'; })[0] || null;
    this.chest = d.chest ? { x: d.chest[0], y: d.chest[1], got: false, t: 0 } : null;
    this.shake = 0; this.rings = []; this.flashT = 0;
    this.drops = [];
    this.dropRand = rng(mix(this.seed, 'drop' + (d.floor || this.floor)));
    this.critRand = rng(mix(this.seed, 'crit' + (d.floor || this.floor)));
    this.shotNo = this.shotNo || 0; this.pierceLeft = 0;
    this.turn = 0; this.pw = 1; this.phase = null; this.cleared = false; this.fellNow = false; this.hurtT = 0; this.lastAttack = null;
  };
  DSim.prototype.alive = function () { return this.enemies.filter(function (e) { return !e.dead; }); };
  DSim.prototype.acornTotal = function () { var a = this.acorns; return a.enemy + a.box + a.floor + (a.boss || 0) + (a.chest || 0); };
  DSim.prototype.canShoot = function () { return Sim.prototype.canShoot.call(this) && !this.phase && !this.cleared && this.kind !== 'rest' && !(this.introT > 0); };
  /* やすみ部屋：'heart'＝ハート +3（最大まで）／'pow'＝ちからを 1まい（このあと カード）。どちらも フロアの どんぐり +1 → つぎへ すすめる */
  DSim.prototype.restChoose = function (what) {
    if (this.kind !== 'rest' || this.cleared) return false;
    if (what === 'heart') { var h0 = this.hearts; this.hearts = Math.min(this.heartsMax, this.hearts + REST_HEARTS); this.restGot = this.hearts - h0; }
    this.restPick = what; this.acorns.floor++; this.cleared = true;
    return true;
  };
  DSim.prototype.shoot = function (ang, pow) {
    if (!Sim.prototype.shoot.call(this, ang, pow)) return false;
    this.pw = Math.min(this.pwCap, 1 + this.lv('rocket'));   // ロケットスタート
    this.pierceLeft = this.lv('pierce'); this.shotNo = (this.shotNo || 0) + 1;
    return true;
  };
  /* ---------- ちから ---------- */
  DSim.prototype.lv = function (id) { return this.pows[id] || 0; };
  DSim.prototype.applyPows = function () {
    this.pwCap = PW_CAP + 2 * this.lv('spring') + 3 * this.lv('comet');
    this.kr = R + 3 * this.lv('round');
    this.magnetR = [0, 60, 100, 150][this.lv('magnet')] || 0;
  };
  /* ちからを 1つ とる（Lv +1）。かたい からだ：最大ハート +1・ハート +1 */
  DSim.prototype.takePow = function (id) {
    var P = POWERS[id]; if (!P || this.lv(id) >= P.max) return false;
    this.pows[id] = this.lv(id) + 1;
    if (this.picks.indexOf(id) < 0) this.picks.push(id);
    if (id === 'tough') { this.heartsMax = Math.min(HEARTS_MAX, this.heartsMax + 1); this.hearts = Math.min(this.heartsMax, this.hearts + 1); }
    this.applyPows();
    return true;
  };
  /* カード 3まい：たね＋1000＋フロア（＋えらびなおしの 回数）で 決まる。同じ ちからは かぶらない・最大 Lv は 出ない */
  DSim.prototype.cards = function (n) {
    var r = rng(mix(this.seed, 'card' + (1000 + this.floor) + ':' + (n || 0))), self = this, out = [];
    var open = POW_ORDER.filter(function (id) { return self.lv(id) < POWERS[id].max; });
    for (var i = 0; i < 3 && open.length; i++) {
      var x = r(), rar = x < RARITY.n ? 'n' : x < RARITY.n + RARITY.r ? 'r' : 's';
      var pool = open.filter(function (id) { return POWERS[id].rar === rar; });
      if (!pool.length) pool = open;
      var id = pool[Math.floor(r() * pool.length)];
      out.push(id); open.splice(open.indexOf(id), 1);
    }
    // ボスを たおした あとは 1まいは かならず レア以上（3まい目を 入れかえ）
    if (this.kind === 'boss' && out.length === 3 && !out.some(function (id) { return POWERS[id].rar !== 'n'; })) {
      var rp = open.filter(function (id) { return POWERS[id].rar !== 'n'; });
      if (rp.length) out[2] = rp[Math.floor(r() * rp.length)];
    }
    return out;
  };
  DSim.prototype.powerUp = function (n) {
    if (this.ghost) return;
    var before = this.pw;
    this.pw = Math.min(this.pwCap, this.pw + n);
    if (this.pw !== before && this.ev.power) this.ev.power(this.pw);
  };
  DSim.prototype.say = function (x, y, text, col, size) { if (!this.ghost) this.popups.push({ x: x, y: y, t: 0, text: text, col: col, size: size }); };
  /* 演出（まとまり 6・見た目だけ。物理・結果は かわらない）：当たりの わ・画面の ひかり・小さな ゆれ */
  DSim.prototype.ring = function (x, y, col, r0) { if (!this.ghost && !this.probe) this.rings.push({ x: x, y: y, t: 0, col: col, r0: r0 || 14 }); };
  DSim.prototype.flash = function (col, a) { if (!this.ghost && !this.probe) { this.flashC = col; this.flashT = a || 0.25; } };
  DSim.prototype.bump = function (v) { if (!this.ghost && !this.probe) this.shake = Math.max(this.shake, v); };

  /* あたり：Sim.collide と 同じ＋テキの まる・パワー */
  DSim.prototype.collide = function () {
    var R = this.kr, k = this.k, i, h, q, dx, dy, d, nx, ny;
    for (var it = 0; it < 2; it++) {
      for (i = 0; i < this.rects.length; i++) {
        q = this.rects[i]; if (!q.alive) continue;
        h = S.hitRect(k.x, k.y, R, q); if (!h) continue;
        if (q.kind === 'break') {
          var vn = -(k.vx * h.nx + k.vy * h.ny);
          if (vn >= S.BREAK_V) {
            if (!this.firstHit) this.firstHit = { x: k.x, y: k.y, vx: k.vx, vy: k.vy, brk: true };
            if (this.ghost) { this.firstHit.brk = true; continue; }
            q.alive = false; k.vx *= S.BREAK_KEEP; k.vy *= S.BREAK_KEEP; this.breaksN++;
            this.burst(q.x + q.w / 2, q.y + q.h / 2, '#C98A4B', 10);
            this.spawnDrops(q.x + q.w / 2, q.y + q.h / 2, 1, 'box');
            this.powerUp(1);
            if (this.ev.brk) this.ev.brk();
            continue;
          }
        }
        var imp = q.kind === 'move' ? this.bounce(h, S.E_WALL, q.vx, q.vy) : this.bounce(h, S.E_WALL);
        if (imp > BOUNCE_MIN) this.powerUp(this.lv('comet') ? 2 : 1);   // ほうき星：かべ・箱で +2
        if (imp > 80 && this.ev.wall && !this.ghost) this.ev.wall(imp);
      }
      for (i = 0; i < this.enemies.length; i++) {
        q = this.enemies[i]; if (q.dead) continue;
        dx = k.x - q.x; dy = k.y - q.y; d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        nx = dx / d; ny = dy / d;
        var sp = Math.hypot(k.vx, k.vy), vn = k.vx * nx + k.vy * ny, app = vn < 0;
        if (app && this.probe && sp >= HIT_V) this.reach[q.id] = 1;
        if (q.pierced === this.shotNo && !this.probe) continue;   // つらぬき中：とおりぬける
        if (app && !this.ghost && !this.probe && this.t - q.lastHit >= (q.t === 'boss' ? BOSS_HIT_CD : HIT_CD)) {
          q.lastHit = this.t;
          if (sp < HIT_V) { this.say(q.x, q.y - 22, '…', '#4A5672'); if (this.ev.dud) this.ev.dud(q); }
          else if (this.shielded(q, nx, ny)) { this.say(q.x, q.y - 24, 'カキン', '#4A5672', 17); q.fl = 0.6; this.ring(k.x - nx * R, k.y - ny * R, '#B8C4D8', 8); if (this.ev.clang) this.ev.clang(q); }
          else {
            var pier = this.pierceLeft > 0 && q.t !== 'mirror' && q.t !== 'boss' && sp >= HIT_V;   // ボスは つらぬけない
            if (pier) { this.pierceLeft--; q.pierced = this.shotNo; }
            var dmg = this.hitDmg(q);
            if (this.weakHit(q, nx, ny)) { dmg *= 2; q.weakFl = 1; this.say(q.x + 64, q.y - 26, 'よわてん ×2', '#E0471F'); if (this.ev.weak) this.ev.weak(q); }
            if (this.damage(q, dmg)) continue;   // たおした：その場で きえる（キュッポは そのまま すべる）
            if (pier) continue;                              // つらぬき：はね返らない
          }
        }
        if (q.t === 'mirror') {   // ハネカエル：ぽよん台と 同じく はじく（パワー +1）
          k.x += nx * (R + q.r - d); k.y += ny * (R + q.r - d);
          if (app) {
            var out = k.ft > S.LATE_T ? -vn * S.E_WALL : Math.max(-vn, S.PAD_V);
            k.vx = k.vx - vn * nx + out * nx; k.vy = k.vy - vn * ny + out * ny;
            this.contact = true; k.squash = 0.8; k.sqa = Math.atan2(ny, nx);
            this.powerUp(1);
            if (this.ev.pad && !this.ghost && !this.probe) this.ev.pad();
          }
          continue;
        }
        this.bounce({ nx: nx, ny: ny, pen: R + q.r - d }, S.E_TARGET);
      }
      for (i = 0; i < this.pads.length; i++) {
        q = this.pads[i];
        dx = k.x - q.x; dy = k.y - q.y; d = Math.hypot(dx, dy);
        if (d >= R + q.r || d < 1e-6) continue;
        nx = dx / d; ny = dy / d;
        k.x += nx * (R + q.r - d); k.y += ny * (R + q.r - d);
        var vn2 = k.vx * nx + k.vy * ny;
        if (vn2 < 0) {
          if (!this.firstHit) this.firstHit = { x: k.x, y: k.y };
          var out = k.ft > S.LATE_T ? -vn2 * S.E_WALL : Math.max(-vn2, S.PAD_V);
          k.vx = k.vx - vn2 * nx + out * nx; k.vy = k.vy - vn2 * ny + out * ny;
          if (this.firstHit && this.firstHit.vx == null) { this.firstHit.vx = k.vx; this.firstHit.vy = k.vy; }
          this.contact = true; q.fl = 1; k.squash = 0.8; k.sqa = Math.atan2(ny, nx);
          this.powerUp(2);
          if (this.ev.pad && !this.ghost) this.ev.pad();
        }
      }
    }
  };
  /* ボスの よわてん：うしろ（上がわ）の ひび。キュッポが ボスの 上から 当たる（中心から 見て まうえ ±53°） */
  DSim.prototype.weakHit = function (e, nx, ny) { return e.t === 'boss' && ny <= -ETYPES.boss.weak; };
  /* テキに ダメージ。たおしたら true */
  DSim.prototype.damage = function (e, dmg) {
    if (e.dead) return true;
    e.hp = Math.max(0, e.hp - dmg); e.fl = 1;
    this.say(e.x, e.y - (e.t === 'boss' ? 54 : 24), '−' + dmg, dmg >= this.pwCap ? '#C0392B' : '#E0471F', Math.min(30, 17 + dmg * 1.5));
    this.ring(e.x, e.y, dmg >= this.pwCap ? '#FFB020' : '#FFFFFF', e.r);
    if (dmg >= 4) this.bump(Math.min(0.3, 0.05 * dmg));
    if (e.t === 'boss' && e.hp > 0 && !e.angry && e.hp * 2 < e.max) this.enrage(e);
    if (e.hp > 0) { if (this.ev.hit) this.ev.hit(dmg, e); return false; }
    if (e.t === 'boss') { this.bossDown(e); return true; }
    e.dead = true; e.die = 1; this.kills++;
    this.burst(e.x, e.y, e.t === 'ponpo' ? '#FFB020' : '#7CCB6A', 12);
    this.spawnDrops(e.x, e.y, ETYPES[e.t].drop * (e.strong ? 3 : 1), 'enemy');
    if (this.ev.kill) this.ev.kill(e);
    this.bump(0.12);
    if (e.t === 'ponpo') this.blast(e);   // ポンポコ：たおされると まわり 半径 70 の テキに 2ダメ（れんさ する）
    this.checkClear();
    return true;
  };
  /* 当てた ダメージ：パワー（かいしん：20%＋15%×(Lv−1) で ×2） */
  DSim.prototype.hitDmg = function (q) {
    var c = this.lv('crit'), dmg = this.pw;
    if (c && this.critRand() < 0.2 + 0.15 * (c - 1)) { dmg *= 2; this.say(q.x, q.y - 44, 'かいしん！', '#B88F0C'); if (this.ev.crit) this.ev.crit(q); }
    return dmg;
  };
  /* おこった！：小わざ・大わざの カウント −1（最小 2）。いまの カウントも 1 へる（最小 1） */
  DSim.prototype.enrage = function (e) {
    e.angry = true;
    e.cnt0 = Math.max(2, e.cnt0 - 1); e.cntB0 = Math.max(2, e.cntB0 - 1);
    e.cnt = Math.max(1, e.cnt - 1); e.cntB = Math.max(1, e.cntB - 1);
    this.say(e.x, e.y - e.r - 30, 'おこった！', '#C0392B'); this.shake = Math.max(this.shake, 0.4);
    if (this.ev.angry) this.ev.angry(e);
  };
  /* ボスを たおした：どんぐり 20・ハート +2（最大まで）・おともは にげる（たおした 数・どんぐりに ならない）→ クリア */
  DSim.prototype.bossDown = function (e) {
    var self = this;
    e.dead = true; e.die = 1; e.down = 1; this.kills++; this.bosses++;
    this.burst(e.x, e.y, '#8C8A84', 18); this.burst(e.x, e.y - 20, '#7CCB6A', 10);
    this.shake = 0.9;
    this.acorns.boss += BOSS_ACORNS;
    var h0 = this.hearts; this.hearts = Math.min(this.heartsMax, this.hearts + BOSS_HEARTS); this.bossHeal = this.hearts - h0;
    this.say(e.x, e.y - 70, 'どんぐり +' + BOSS_ACORNS, '#8E5A2B');
    if (this.bossHeal) this.say(e.x, e.y - 44, '♥ +' + this.bossHeal, '#E0471F');
    this.enemies.forEach(function (q) { if (!q.dead && q !== e) { q.dead = true; q.die = 1; q.fled = 1; self.say(q.x, q.y - 22, 'にげた', '#4A5672'); } });
    if (this.ev.bossDown) this.ev.bossDown(e);
    this.checkClear();
  };
  DSim.prototype.blast = function (e) {
    var T = ETYPES.ponpo, self = this;
    e.boom = 1; this.bump(0.45); this.flash('#FFB020', 0.18); this.ring(e.x, e.y, '#FFB020', T.blast * 0.6);
    if (this.ev.boom) this.ev.boom(e);
    this.enemies.forEach(function (q) { if (q !== e && !q.dead && Math.hypot(q.x - e.x, q.y - e.y) <= T.blast + q.r) self.damage(q, T.blastDmg); });
  };
  /* カチカチの たて：キュッポが 来た 向き（テキ → キュッポ）が たての 向き ±60° なら 0ダメ */
  DSim.prototype.shielded = function (e, nx, ny) {
    if (e.t !== 'kachi') return false;
    var a = Math.atan2(ny, nx) - e.face;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) <= ETYPES.kachi.shield + 1e-9;
  };
  DSim.prototype.spawnDrops = function (x, y, n, src) {
    var r = this.dropRand;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + r() * 2, dd = n > 1 ? 16 + r() * 8 : 0;
      this.drops.push({ x: clamp(x + Math.cos(a) * dd, M + 12, W - M - 12), y: clamp(y + Math.sin(a) * dd, M + 12, H - M - 12), src: src, got: false, t: 0 });
    }
  };
  DSim.prototype.triggers = function () {
    var R = this.kr, k = this.k, i, q;
    for (i = 0; i < this.holes.length; i++) {
      q = this.holes[i];
      if (Math.hypot(k.x - q.x, k.y - q.y) < q.r - S.HOLE_IN) {
        if (this.ghost || this.probe) { this.fell = true; k.moving = false; return; }
        k.fall = 0.0001; k.fx = q.x; k.fy = q.y; k.vx = k.vy = 0; this.falls++; this.fellNow = true;
        if (this.ev.fall) this.ev.fall();
        return;
      }
    }
    // スイッチ → とびらが ひらく（たからの へや）
    for (i = 0; i < this.switches.length; i++) {
      q = this.switches[i]; if (q.on || Math.hypot(k.x - q.x, k.y - q.y) >= R + 12 - 4) continue;
      if (this.probe) { this.reach[this.enemies.length] = 1; continue; }
      if (this.ghost) continue;
      q.on = true;
      var id = q.id, self = this;
      this.rects.forEach(function (r) { if (r.kind === 'gate' && r.id === id && r.alive) { r.alive = false; self.burst(r.x + r.w / 2, r.y + r.h / 2, '#3E8EDE', 8); } });
      if (this.ev.sw) this.ev.sw();
    }
    if (this.ghost) return;
    // たからばこ：どんぐり 10・ハート +1
    var c = this.chest;
    if (c && !c.got && !this.probe && Math.abs(k.x - c.x) < R + 17 && Math.abs(k.y - c.y) < R + 13) {
      c.got = true; c.t = 0; this.acorns.chest += CHEST_ACORNS;
      var h0 = this.hearts; this.hearts = Math.min(this.heartsMax, this.hearts + CHEST_HEARTS);
      this.burst(c.x, c.y, '#FFD43B', 14);
      this.say(c.x, c.y + 30, 'どんぐり +' + CHEST_ACORNS + (this.hearts > h0 ? '・♥ +1' : ''), '#8E5A2B');
      if (this.ev.chest) this.ev.chest(this.acornTotal());
    }
    for (i = 0; i < this.drops.length; i++) {
      q = this.drops[i]; if (q.got) continue;
      var dd = Math.hypot(k.x - q.x, k.y - q.y);
      if (this.magnetR && dd < this.magnetR + R && dd > 1) { var mv = Math.min(dd, 6); q.x += (k.x - q.x) / dd * mv; q.y += (k.y - q.y) / dd * mv; dd -= mv; }   // どんぐりじしゃく（1/240秒に 6 ＝ 速さ 1440）
      if (dd < R + ACORN_R) { this.pick(q); }
    }
    this.checkClear();
  };
  DSim.prototype.pick = function (q) {
    q.got = true; this.acorns[q.src === 'box' ? 'box' : 'enemy']++;
    this.say(q.x, q.y - 14, '+1', '#8E5A2B');
    if (this.ev.acorn) this.ev.acorn(this.acornTotal());
  };
  DSim.prototype.checkClear = function () {
    if (this.over || this.cleared || this.ghost || this.demo || this.probe) return;
    if (this.alive().length) return;
    this.cleared = true;
    if (this.ev.allDown) this.ev.allDown(this.floor);
  };
  DSim.prototype.hurt = function (n, why) {
    if (this.ghost || this.over) return;
    this.hearts = Math.max(0, this.hearts - n); this.hurtT = 0.7; this.bump(n > 1 ? 0.5 : 0.3);
    this.say(this.k.x, this.k.y - 30, '♥ −' + n, '#C0392B');
    if (this.ev.hurt) this.ev.hurt(this.hearts, why);
  };
  DSim.prototype.endShot = function () {
    var k = this.k;
    k.moving = false; k.vx = k.vy = 0;
    if (this.ghost || this.over) return;
    if (this.fellNow) { this.fellNow = false; this.hurt(1, 'fall'); }
    if (this.ev.stop) this.ev.stop();
    if (this.hearts <= 0) { this.end('dead'); return; }
    if (this.cleared) { this.phase = { kind: 'clear', t: 0 }; return; }
    this.phase = { kind: 'enemy', t: 0, done: false };
  };
  /* テキの番（ぜんいん いっせいに）：カウント −1 → 0 なら こうげき（はんいの 中なら ハート −1）→ うごく */
  DSim.prototype.inZone = function (e, x, y) {
    var T = ETYPES[e.t], z = T.zone;
    if (z === 'sure') return true;
    if (z === 'beam') return beamHit(e.x, e.y, e.face, T.beam, x, y);
    if (typeof z !== 'number') return false;
    return Math.hypot(x - e.x, y - e.y) <= z;
  };
  DSim.prototype.enemyTurn = function () {
    this.turn++; this.turns++;
    var r = rng(mix(this.seed, 2000 + this.floor * 100 + this.turn)), k = this.k, self = this, res = { attacks: 0, hits: 0, spawns: 0, helps: 0, types: {}, warn: 0 };
    var alive = this.alive(), helpers = [];
    alive.forEach(function (e) {
      if (e.t === 'boss') { self.bossTurn(e, r, res); return; }
      e.cnt--;
      if (e.cnt > 0) return;
      e.cnt = e.cnt0; e.atk = 1;
      var z = ETYPES[e.t].zone;
      if (z === 'spawn') { if (self.spawnPomu(e, r)) res.spawns++; return; }   // スモリン：ポムリンを 出す
      if (z === 'help') { helpers.push(e); return; }                           // ハネカエル：あとで まわりを 助ける
      res.attacks++; res.types[e.t] = 1;
      if (self.inZone(e, k.x, k.y)) { res.hits++; self.hurt(e.strong ? TUNE.strongDmg : 1, e.t); }
      else self.say(k.x, k.y - 30, 'セーフ！', '#1E9E55');
      if (e.t === 'ponpo') { e.dead = true; e.die = 1; e.boom = 1; self.burst(e.x, e.y, '#FFB020', 16); self.bump(0.45); self.flash('#FFB020', 0.18); self.ring(e.x, e.y, '#FFB020', 40); if (self.ev.boom) self.ev.boom(e); }   // じばく：きえる（どんぐり なし）
    });
    helpers.forEach(function (h) {
      if (h.dead) return;
      self.alive().forEach(function (q) {
        if (q === h || q.t === 'mirror' || Math.hypot(q.x - h.x, q.y - h.y) > ETYPES.mirror.help) return;
        if (q.cnt >= q.cnt0 + 2) return;   // 助けは +2 まで（かさならない）
        q.cnt++; res.helps++; self.say(q.x, q.y - 26, '+1', '#1F6FB2');
      });
    });
    this.alive().forEach(function (e) { self.moveEnemy(e, r); if (e.cnt === 1 && ETYPES[e.t].zone !== 'help') res.warn++; });
    this.lastAttack = res;
    if (this.ev.enemyTurn) this.ev.enemyTurn(res);
    this.checkClear();
    return res;
  };
  /* ボスの 番：小わざ（まわり 110・−1）・大わざ（ねらった 半分・−2 → つぎの がわを えらんで 予告）・おとも（4ターンごと） */
  DSim.prototype.inHalf = function (side, x) { return side ? x >= W / 2 : x < W / 2; };
  DSim.prototype.bossTurn = function (e, r, res) {
    var k = this.k, T = ETYPES.boss;
    e.cnt--; e.cntB--; e.scd--;
    if (e.cnt <= 0) {
      e.cnt = e.cnt0; e.atk = 1; res.attacks++;
      if (Math.hypot(k.x - e.x, k.y - e.y) <= T.zone) { res.hits++; this.hurt(1, 'boss'); } else this.say(k.x, k.y - 30, 'セーフ！', '#1E9E55');
      this.shake = Math.max(this.shake, 0.3); this.ring(e.x, e.y + 20, '#8C8A84', T.zone * 0.7);
      if (this.ev.slam) this.ev.slam(e);
    }
    if (e.cntB <= 0) {
      e.cntB = e.cntB0; e.atkB = 1; e.atkSide = e.side; res.attacks++; res.big = (res.big || 0) + 1;
      if (this.inHalf(e.side, k.x)) { res.hits++; this.hurt(T.big, 'big'); } else this.say(k.x, k.y - 46, 'よけた！', '#1E9E55');
      e.side = r() < 0.5 ? 0 : 1;   // つぎに ねらう がわ（すぐ 予告）
      this.shake = Math.max(this.shake, 0.6); this.flash('#FFF3D6', 0.22);
      if (this.ev.bigAttack) this.ev.bigAttack(e);
    }
    if (e.scd <= 0) { e.scd = T.spawnEvery; if (this.spawnPomu(e, r)) res.spawns++; }
  };
  /* スモリン：となりに ポムリンを 1体（へやの テキが 6体なら 出さない）。出す場所は カウント 1 の ときに 予告 */
  DSim.prototype.spawnSpot = function (e, r) {
    var pr = ETYPES.pomu.r, d = e.r + pr + 12;
    for (var n = 0; n < 12; n++) {
      var a = (n === 0 && r ? r() : n / 12) * Math.PI * 2 + (n ? 0.3 : 0);
      var x = Math.round(e.x + Math.cos(a) * d), y = Math.round(e.y + Math.sin(a) * d);
      if (this.spotFree({ r: pr }, x, y, 20)) return [x, y];
    }
    return null;
  };
  DSim.prototype.spawnPomu = function (e, r) {
    if (this.alive().length >= MAX_ENEMIES) { this.say(e.x, e.y - 26, 'まんいん', '#8E5A2B'); return false; }
    var sp = e.sx != null && this.spotFree({ r: ETYPES.pomu.r }, e.sx, e.sy, 20) ? [e.sx, e.sy] : this.spawnSpot(e, r);
    e.sx = e.sy = null;
    if (!sp) return false;
    var hp = hpAt(ETYPES.pomu.hp, this.floor), T = ETYPES.pomu;
    var q = { id: this.enemies.length, t: 'pomu', x: sp[0], y: sp[1], r: T.r, hp: hp, max: hp, strong: false, face: 0, cnt: T.cnt, cnt0: T.cnt, dead: false, fl: 1, atk: 0, lastHit: -9, wcd: 2, tcd: 2, wx: null, wy: null, sx: null, sy: null, look: 0, die: 0, born: 1 };
    this.enemies.push(q);
    this.burst(sp[0], sp[1], '#7CCB6A', 8);
    if (this.ev.spawn) this.ev.spawn(q);
    return true;
  };
  DSim.prototype.spotFree = function (e, x, y, gap) {
    var R = this.kr, er = e.r, k = this.k, i, q;
    if (x < M + er + 2 || x > W - M - er - 2 || y < M + er + 2 || y > H - M - er - 2) return false;
    for (i = 0; i < this.rects.length; i++) { q = this.rects[i]; if (q.alive && q.kind !== 'wall' && S.hitRect(x, y, er + 3, q)) return false; }
    for (i = 0; i < this.holes.length; i++) { q = this.holes[i]; if (Math.hypot(x - q.x, y - q.y) < q.r + er + 2) return false; }
    for (i = 0; i < this.pads.length; i++) { q = this.pads[i]; if (Math.hypot(x - q.x, y - q.y) < q.r + er + 4) return false; }
    for (i = 0; i < this.enemies.length; i++) { q = this.enemies[i]; if (q !== e && !q.dead && Math.hypot(x - q.x, y - q.y) < q.r + er + 8) return false; }
    if (Math.hypot(x - k.x, y - k.y) < R + er + (gap || 4)) return false;
    return true;
  };
  DSim.prototype.moveEnemy = function (e, r) {
    var R = this.kr, k = this.k, T = ETYPES[e.t];
    e.look = Math.atan2(k.y - e.y, k.x - e.x);
    if (e.t === 'kachi') {   // 2ターンごとに キュッポの ほうを 向く
      e.tcd--;
      if (e.tcd <= 0) { e.tcd = 2; e.face = Math.round(e.look * 100) / 100; }
    } else if (e.t === 'boss') {
      if (e.scd === 1 && e.sx == null) { var bp = this.spawnSpot(e, r); if (bp) { e.sx = bp[0]; e.sy = bp[1]; } }
    } else if (e.t === 'sumo') {
      if (e.cnt === 1 && e.sx == null) { var sp = this.spawnSpot(e, r); if (sp) { e.sx = sp[0]; e.sy = sp[1]; } }
    } else if (e.t === 'toge') {
      var dx = k.x - e.x, dy = k.y - e.y, d = Math.hypot(dx, dy), st = Math.min(T.step, d - (R + e.r + 6));
      if (st <= 1) return;
      var x = e.x + dx / d * st, y = e.y + dy / d * st;   // まっすぐ 行けなければ 動かない（箱の 厚み 18＋半径×2 ＞ 40 なので とびこえない）
      if (this.spotFree(e, x, y)) { e.x = Math.round(x * 10) / 10; e.y = Math.round(y * 10) / 10; }
    } else if (e.t === 'fuwa') {
      e.wcd--;
      if (e.wcd <= 0) {
        if (e.wx != null && this.spotFree(e, e.wx, e.wy, 60)) { this.burst(e.x, e.y, '#CDEFFB', 8); e.x = e.wx; e.y = e.wy; }
        e.wx = e.wy = null; e.wcd = 2;
      }
      if (e.wcd === 1) {   // つぎの ワープ先（うすい わで 予告）
        for (var n = 0; n < 40; n++) {
          var wx = Math.round(40 + r() * 280), wy = Math.round(50 + r() * 380);
          if (Math.hypot(wx - k.x, wy - k.y) > 110 && this.spotFree(e, wx, wy, 60)) { e.wx = wx; e.wy = wy; break; }
        }
      }
    }
  };
  DSim.prototype.step = function (dt) {
    var ph = this.phase;
    if (ph && !this.over) {
      ph.t += dt;
      if (ph.kind === 'enemy') {
        if (!ph.done && ph.t >= PHASE_WAIT) { ph.done = true; this.enemyTurn(); }
        if (ph.t >= PHASE_END) { this.phase = null; if (this.hearts <= 0) this.end('dead'); else if (this.cleared) this.phase = { kind: 'clear', t: 0 }; }
      } else if (ph.kind === 'clear' && !ph.sent && ph.t >= CLEAR_WAIT) {
        ph.sent = true;
        var self = this;
        this.drops.forEach(function (q) { if (!q.got) self.pick(q); });   // のこりの どんぐりも ひろう
        this.acorns.floor++;
        if (this.ev.floorClear) this.ev.floorClear(this.floor);
      }
    }
    if (!this.ghost) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      if (this.introT > 0) { var it0 = this.introT; this.introT = Math.max(0, this.introT - dt); if (it0 > INTRO_LAND && this.introT <= INTRO_LAND) { this.shake = 0.8; if (this.ev.land) this.ev.land(); } }
      if (this.chest) this.chest.t += dt;
      for (var i = 0; i < this.enemies.length; i++) { var e = this.enemies[i]; if (e.atkB) e.atkB = Math.max(0, e.atkB - dt * 1.2); if (e.weakFl) e.weakFl = Math.max(0, e.weakFl - dt * 2); if (e.down) { e.down = Math.max(0, e.down - dt * 0.7); e.die = e.down; } e.fl = Math.max(0, e.fl - dt * 4); if (e.born) e.born = Math.max(0, e.born - dt * 3); e.atk = Math.max(0, e.atk - dt * 2); if (e.dead && !e.down && e.t !== 'boss') e.die = Math.max(0, e.die - dt * 3); }
      this.hurtT = Math.max(0, this.hurtT - dt); this.flashT = Math.max(0, this.flashT - dt);
      for (var ri = this.rings.length - 1; ri >= 0; ri--) { this.rings[ri].t += dt; if (this.rings[ri].t > 0.35) this.rings.splice(ri, 1); }
    }
    Sim.prototype.step.call(this, dt);
  };
  /* つぎの フロアへ（ハート・どんぐり・たおした数は そのまま） */
  DSim.prototype.nextFloor = function () {
    if (this.floor >= FLOORS) { this.end('win'); return false; }
    this.floor++;
    this.load(genFloor(this.seed, this.floor));
    if (this.ev.newFloor) this.ev.newFloor(this.floor);
    return true;
  };
  DSim.prototype.clone = function () {
    var c = Sim.prototype.clone.call(this);
    c.enemies = this.enemies.map(function (e) { return Object.assign({}, e); });
    c.drops = []; c.phase = null; c.cleared = false; c.rings = []; c.flashT = 0;
    return c;
  };
  DSim.prototype.saveData = function () {
    return { v: 1, seed: this.seed, floor: this.floor, hearts: this.hearts, heartsMax: this.heartsMax, acorns: Object.assign({}, this.acorns), kills: this.kills, turns: this.turns, bosses: this.bosses,
      pows: Object.assign({}, this.pows), picks: this.picks.slice(), rerolls: this.rerolls };
  };
  DSim.prototype.score = 0;
  DSim.prototype.runScore = function () { return this.floor * 100 + this.kills * 10 + this.bosses * 300 + this.hearts * 50 - this.turns * 2; };
  DSim.prototype.enemyAt = function (x, y) {
    for (var i = this.enemies.length - 1; i >= 0; i--) { var e = this.enemies[i]; if (!e.dead && Math.hypot(x - e.x, y - e.y) < e.r + 10) return e; }
    return null;
  };
  /* ランク（とどいた フロア）【仮決め・spec 5】 */
  function rankOf(floor) {
    if (floor >= 21) return ['S', 'ダンジョン名人'];
    if (floor >= 11) return ['A', 'ボスを こえた'];
    if (floor >= 7) return ['B', 'ずんずん'];
    if (floor >= 4) return ['C', 'てくてく'];
    return ['D', 'よちよち'];
  }

  /* ---------- 描画（モックアップ shots/mock/dungeon.html と 同じ 絵） ---------- */
  var TONE = { base: '#D9C4A0', a: '#EBDDC2', b: '#E4D3B4' };
  var CALM = false;   // へらす うごき（prefers-reduced-motion）：ゆれ・とびだし・広がる わ を 止める。UI が sim.calm を 入れる
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function stoneFloor(g) {
    g.fillStyle = TONE.base; g.fillRect(0, 0, W, H);
    var a = 7;
    for (var y = 12, row = 0; y < H; y += 46, row++) {
      for (var x = 12 - (row % 2) * 34; x < W; x += 68) {
        a = (a * 16807) % 2147483647;
        g.fillStyle = a / 2147483647 < 0.5 ? TONE.a : TONE.b;
        rr(g, x + 2, y + 2, 64, 42, 7); g.fill();
      }
    }
  }
  function hatchCircle(g, x, y, r, t) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.fillStyle = 'rgba(240,96,79,.16)'; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.strokeStyle = 'rgba(224,71,31,.42)'; g.lineWidth = 4;
    var off = (t * 10) % 13;
    for (var s = -r * 2; s < r * 2; s += 13) { g.beginPath(); g.moveTo(x + s - r + off, y + r); g.lineTo(x + s + r + off, y - r); g.stroke(); }
    g.restore();
    g.strokeStyle = '#E0471F'; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]);
  }
  function beamLen(x, y, a) {   // へやの はしまで
    var c = Math.cos(a), s = Math.sin(a), L = 1e9;
    if (c > 1e-6) L = Math.min(L, (W - M - x) / c); if (c < -1e-6) L = Math.min(L, (M - x) / c);
    if (s > 1e-6) L = Math.min(L, (H - M - y) / s); if (s < -1e-6) L = Math.min(L, (M - y) / s);
    return Math.max(0, L);
  }
  function hatchBeam(g, x, y, a, half, t) {
    var L = beamLen(x, y, a);
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.rect(0, -half, L, half * 2); g.clip();
    g.fillStyle = 'rgba(240,96,79,.16)'; g.fillRect(0, -half, L, half * 2);
    g.strokeStyle = 'rgba(224,71,31,.42)'; g.lineWidth = 4;
    var off = (t * 10) % 13;
    for (var s = -half * 2; s < L + half * 2; s += 13) { g.beginPath(); g.moveTo(s + off - half, half); g.lineTo(s + off + half, -half); g.stroke(); }
    g.restore();
    g.save(); g.translate(x, y); g.rotate(a);
    g.strokeStyle = '#E0471F'; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.strokeRect(0, -half, L, half * 2); g.setLineDash([]);
    g.restore();
  }
  /* 設定書 v1：テキも キュッポと 同じ 線（こげ茶 #5A3E2B）・左上の ツヤ。目は ときどき まばたき（1体ずつ ずらす） */
  var LN = '#5A3E2B';
  function blinkAt(t, id) { return !CALM && !!t && ((t + (id || 0) * 1.37) % 4.3) < 0.13; }
  function eyes(g, x, y, r, look, angry, blink) {
    var lx = Math.cos(look || 0) * r * 0.08, ly = Math.sin(look || 0) * r * 0.08;
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#fff'; g.strokeStyle = LN; g.lineWidth = 1.6;
      if (blink) { g.strokeStyle = INK; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * r * 0.33 - r * 0.18, y - r * 0.05); g.quadraticCurveTo(x + s * r * 0.33, y + r * 0.06, x + s * r * 0.33 + r * 0.18, y - r * 0.05); g.stroke(); }
      else {
      g.beginPath(); g.ellipse(x + s * r * 0.33, y - r * 0.08, r * 0.22, r * 0.26, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + s * r * 0.33 + lx, y - r * 0.05 + ly, r * 0.11, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + s * r * 0.33 + lx + r * 0.04, y - r * 0.1 + ly, r * 0.04, 0, 7); g.fill();
      }
      if (angry) { g.strokeStyle = LN; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * r * 0.55, y - r * 0.45); g.lineTo(x + s * r * 0.15, y - r * 0.32); g.stroke(); }
    });
  }
  function shine(g, x, y, r) { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.45, y - r * 0.5, r * 0.2, r * 0.1, -0.7, 0, 7); g.fill(); }
  function shadow(g, x, y, r) { g.fillStyle = 'rgba(40,25,15,.18)'; g.beginPath(); g.ellipse(x, y + r * 0.85, r * 0.95, r * 0.32, 0, 0, 7); g.fill(); }
  var DRAW = {
    pomu: function (g, x, y, e, t) {   // ポム：のんびり屋の 芽。葉っぱが ゆれる
      var r = 17, sw = CALM ? 0 : Math.sin((t || 0) * 2.2 + (e.id || 0)) * 0.35;
      shadow(g, x, y, r);
      g.fillStyle = '#7CCB6A'; g.strokeStyle = LN; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x - r, y + r * 0.6); g.quadraticCurveTo(x - r * 1.1, y - r * 1.1, x, y - r); g.quadraticCurveTo(x + r * 1.1, y - r * 1.1, x + r, y + r * 0.6); g.quadraticCurveTo(x, y + r * 1.05, x - r, y + r * 0.6); g.fill(); g.stroke();
      g.fillStyle = '#5DAE4F'; g.beginPath(); g.ellipse(x + 2 + sw * 4, y - r * 0.95, 5, 3, 0.4 + sw, 0, 7); g.fill(); g.stroke();
      eyes(g, x, y + 2, r, e.look, e.cnt <= 1, blinkAt(t, e.id));
      g.strokeStyle = INK; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); if (e.cnt <= 1) { g.moveTo(x - 4, y + 9); g.lineTo(x + 4, y + 9); } else { g.moveTo(x - 4, y + 8); g.quadraticCurveTo(x, y + 11, x + 4, y + 8); } g.stroke();
      shine(g, x, y, r);
    },
    toge: function (g, x, y, e, t) {   // トゲコロ：いじわる
      var r = 15;
      shadow(g, x, y, r + 2);
      g.fillStyle = '#9A6AD8'; g.strokeStyle = LN; g.lineWidth = 2.2; g.lineJoin = 'round';
      g.beginPath();
      for (var i = 0; i < 20; i++) { var a = i * Math.PI / 10 + 0.1, q = i % 2 ? r : r + 7; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#B996EA'; g.beginPath(); g.arc(x, y, r - 3, 0, 7); g.fill();
      eyes(g, x, y + 1, r, e.look, true, blinkAt(t, e.id));
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 5, y + 7); g.quadraticCurveTo(x, y + 10, x + 5, y + 7); g.stroke();   // いじわる顔の きば
      g.beginPath(); g.moveTo(x + 1.5, y + 8.2); g.lineTo(x + 3, y + 11); g.lineTo(x + 4.2, y + 7.6); g.fill(); g.stroke();
      shine(g, x, y, r);
    },
    fuwa: function (g, x, y, e, t) {
      var r = 16; y += Math.sin(t * 2.4 + e.id) * 2;
      g.fillStyle = 'rgba(40,25,15,.12)'; g.beginPath(); g.ellipse(x, y + r + 8, r * 0.7, r * 0.22, 0, 0, 7); g.fill();
      g.fillStyle = '#CDEFFB'; g.strokeStyle = LN; g.lineWidth = 2.2;
      g.beginPath(); g.arc(x, y - 2, r, Math.PI, 0);
      g.lineTo(x + r, y + 8); g.quadraticCurveTo(x + r * 0.6, y + 16, x + r * 0.3, y + 9); g.quadraticCurveTo(x, y + 17, x - r * 0.3, y + 9); g.quadraticCurveTo(x - r * 0.6, y + 16, x - r, y + 8); g.closePath(); g.fill(); g.stroke();
      eyes(g, x, y - 2, r, e.look, false, blinkAt(t, e.id)); g.strokeStyle = INK; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 3, y + 5); g.quadraticCurveTo(x, y + 8, x + 3, y + 5); g.stroke(); g.fillStyle = '#F7A9B5'; g.beginPath(); g.arc(x - 9, y + 4, 2.5, 0, 7); g.arc(x + 9, y + 4, 2.5, 0, 7); g.fill(); shine(g, x, y - 2, r);
    },
    ponpo: function (g, x, y, e, t) {   // ポンポコ：赤い ばくだん・導火線
      var r = 15, warn = e.cnt <= 1, sp = warn ? 0.6 + 0.4 * Math.abs(Math.sin((t || 0) * 12)) : 1;
      shadow(g, x, y, r);
      g.strokeStyle = LN; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 3, y - r + 1); g.quadraticCurveTo(x + 9, y - r - 8, x + 15, y - r - 6); g.stroke();
      g.fillStyle = '#FFB020'; g.beginPath(); g.arc(x + 16, y - r - 7, 4.5 * sp, 0, 7); g.fill(); g.fillStyle = '#FFF2A0'; g.beginPath(); g.arc(x + 16, y - r - 7, 2 * sp, 0, 7); g.fill();
      g.fillStyle = '#EE5A4A'; g.strokeStyle = LN; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#C23E33'; g.fillRect(x - 6, y - r - 2, 12, 5); g.strokeRect(x - 6, y - r - 2, 12, 5);
      eyes(g, x, y + 2, r, e.look, warn); shine(g, x, y, r);
      if (warn) { g.fillStyle = '#8FD8FF'; g.strokeStyle = LN; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - r + 1, y - 9); g.quadraticCurveTo(x - r - 4, y - 2, x - r + 1, y - 1); g.quadraticCurveTo(x - r + 5, y - 3, x - r + 1, y - 9); g.fill(); g.stroke(); }   // あせあせ
    },
    kachi: function (g, x, y, e) {   // カチカチ：こん色の 四角・前に たて
      var sz = 30, f = e.face || 0;
      shadow(g, x, y, 17);
      g.save(); g.translate(x, y); g.rotate(f);
      g.fillStyle = '#3F4E7A'; g.strokeStyle = LN; g.lineWidth = 2.5;
      rr(g, -sz / 2, -sz / 2, sz, sz, 7); g.fill(); g.stroke();
      g.fillStyle = '#B8C4D8'; g.beginPath(); g.moveTo(sz / 2 + 1, -sz / 2 - 4); g.quadraticCurveTo(sz / 2 + 11, 0, sz / 2 + 1, sz / 2 + 4); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sz / 2 + 4, -sz / 2 + 3); g.quadraticCurveTo(sz / 2 + 8, -4, sz / 2 + 5, 2); g.stroke();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,.45)'; rr(g, x - sz / 2 + 4, y - sz / 2 + 3, 10, 4, 2); g.fill();   // 箱の ツヤ（左上の 細い 光）
      eyes(g, x - 2, y + 1, 16, f, true);
      g.strokeStyle = '#B8C4D8'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 7, y + 9); g.lineTo(x + 3, y + 9); g.stroke();   // まじめな 口
    },
    sumo: function (g, x, y, e, t) {   // スモリン：はずかしがり（巣の 中から のぞく）   // スモリン：茶色い 巣・中に 目
      var r = 18;
      shadow(g, x, y, r);
      g.fillStyle = '#A8784C'; g.strokeStyle = LN; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, r + 2, r, 0, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = '#7A4A26'; g.lineWidth = 2; for (var i = 0; i < 5; i++) { g.beginPath(); g.arc(x, y + 3, r - 3 - i * 0.5, Math.PI * (0.1 + i * 0.18), Math.PI * (0.45 + i * 0.18)); g.stroke(); }
      g.fillStyle = '#2A1E18'; g.beginPath(); g.ellipse(x, y - 2, 10, 7, 0, 0, 7); g.fill();
      var lx = Math.cos(e.look || 0) * 1.5, ly = Math.sin(e.look || 0) * 1;
      if (blinkAt(t, e.id)) { g.strokeStyle = '#FFD43B'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 6, y - 2); g.lineTo(x - 2, y - 2); g.moveTo(x + 2, y - 2); g.lineTo(x + 6, y - 2); g.stroke(); }
      else { g.fillStyle = '#FFD43B'; g.beginPath(); g.arc(x - 4 + lx, y - 2 + ly, 2, 0, 7); g.arc(x + 4 + lx, y - 2 + ly, 2, 0, 7); g.fill(); }
      shine(g, x, y - 2, r);
    },
    mirror: function (g, x, y, e, t) {   // ハネカエル：銀色の ひし形
      var r = 19;
      shadow(g, x, y, 15);
      g.fillStyle = '#D9E2EA'; g.strokeStyle = LN; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.8, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.8, y); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 3, y - r + 7); g.lineTo(x + 4, y - r + 12); g.lineTo(x - 6, y - 2); g.closePath(); g.fill();
      eyes(g, x, y + 3, 13, e.look, false, blinkAt(t, e.id));
      var tw = CALM ? 0.8 : 0.5 + 0.5 * Math.sin((t || 0) * 3 + (e.id || 0));   // きらっ（じまん屋）
      g.fillStyle = 'rgba(255,255,255,' + tw.toFixed(2) + ')'; g.beginPath(); g.moveTo(x + 9, y - r - 2); g.quadraticCurveTo(x + 9, y - r + 3, x + 14, y - r + 3); g.quadraticCurveTo(x + 9, y - r + 3, x + 9, y - r + 8); g.quadraticCurveTo(x + 9, y - r + 3, x + 4, y - r + 3); g.quadraticCurveTo(x + 9, y - r + 3, x + 9, y - r - 2); g.fill();
    }
  };
  var BOSS_COL = [['#8C8A84', '#A9A7A0', '#6E6C66'], ['#8A7FA6', '#A79CC2', '#6C6188'], ['#B08A3E', '#CFAA5C', '#8A6A28']];
  DRAW.boss = function (g, x, y, e, t) {   // ドッスン山：大きな 岩の 山・てっぺんに 草・うしろの ひび（よわてん）
    var C = BOSS_COL[(e.lv || 1) - 1] || BOSS_COL[0], ang = e.angry, puff = ang ? Math.sin((t || 0) * 10) * 1.2 : 0;
    g.fillStyle = 'rgba(40,25,15,.22)'; g.beginPath(); g.ellipse(x, y + 40, 56, 12, 0, 0, 7); g.fill();
    g.lineJoin = 'round'; g.lineCap = 'round';
    var body = function () { g.beginPath(); g.moveTo(x - 54, y + 38); g.quadraticCurveTo(x - 44, y - 6, x - 16, y - 38); g.quadraticCurveTo(x, y - 52, x + 16, y - 38); g.quadraticCurveTo(x + 44, y - 6, x + 54, y + 38); g.quadraticCurveTo(x, y + 44, x - 54, y + 38); g.closePath(); };
    body(); g.fillStyle = ang ? '#9A7E78' : C[0]; g.fill();
    g.save(); body(); g.clip();
    g.fillStyle = C[1]; g.beginPath(); g.moveTo(x - 54, y + 40); g.quadraticCurveTo(x - 40, y - 8, x - 12, y - 40); g.quadraticCurveTo(x - 22, y, x - 26, y + 40); g.closePath(); g.fill();
    g.fillStyle = C[2]; g.beginPath(); g.moveTo(x + 22, y - 30); g.quadraticCurveTo(x + 40, y, x + 54, y + 40); g.lineTo(x + 34, y + 40); g.quadraticCurveTo(x + 34, y + 4, x + 22, y - 30); g.fill();
    if (ang) { g.fillStyle = 'rgba(224,71,31,.16)'; g.fillRect(x - 60, y - 60, 120, 110); }
    g.restore();
    var lv = e.lv || 1;
    if (lv >= 2) {   // 改：岩の つの 2本（おこりんぼ）
      g.fillStyle = C[2]; g.strokeStyle = LN; g.lineWidth = 2.4;
      [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(x + s * 22, y - 30); g.quadraticCurveTo(x + s * 40, y - 42, x + s * 38, y - 60); g.quadraticCurveTo(x + s * 30, y - 44, x + s * 12, y - 38); g.closePath(); g.fill(); g.stroke(); });
    }
    body(); g.strokeStyle = LN; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(x - 24, y - 16, 11, 5, -0.66, 0, 7); g.fill();   // ツヤ（左上）
    // 草
    g.fillStyle = '#6FBF5A'; g.strokeStyle = LN; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x - 22, y - 36); g.lineTo(x - 18, y - 54); g.lineTo(x - 9, y - 44); g.lineTo(x - 3, y - 60); g.lineTo(x + 4, y - 46); g.lineTo(x + 13, y - 56); g.lineTo(x + 22, y - 36); g.quadraticCurveTo(x, y - 46, x - 22, y - 36); g.closePath(); g.fill(); g.stroke();
    // ひび（よわてん）：光る
    var wf = e.weakFl || 0;
    g.strokeStyle = wf ? '#FFF2A0' : '#FFD43B'; g.lineWidth = 6 + wf * 3; g.beginPath(); g.moveTo(x + 2, y - 43); g.lineTo(x - 6, y - 32); g.lineTo(x + 3, y - 24); g.lineTo(x - 3, y - 14); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 2, y - 43); g.lineTo(x - 6, y - 32); g.lineTo(x + 3, y - 24); g.lineTo(x - 3, y - 14); g.stroke();
    // 目・まゆ・口
    [-1, 1].forEach(function (sg) {
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(x + sg * 17, y - 2, 9, 10, 0, 0, 7); g.fill(); g.stroke();
      var lx = Math.cos(e.look || 0) * 2.5, ly = Math.sin(e.look || 0) * 2;
      g.fillStyle = INK; g.beginPath(); g.arc(x + sg * 17 + lx, y - 1 + ly, 4.5, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 3.6; g.beginPath(); g.moveTo(x + sg * 29, y - 17 - (ang ? 3 : 0)); g.lineTo(x + sg * 8, y - 11 + (ang ? 2 : 0)); g.stroke();
    });
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 10, y + 18 + puff); g.quadraticCurveTo(x, y + 12, x + 10, y + 18 + puff); g.stroke();
    if (lv >= 2) { g.fillStyle = '#fff'; g.strokeStyle = LN; g.lineWidth = 1.6; [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(x + s * 8, y + 15.5 + puff * 0.7); g.lineTo(x + s * 5.5, y + 21 + puff); g.lineTo(x + s * 3, y + 14.2 + puff * 0.5); g.closePath(); g.fill(); g.stroke(); }); }   // きば
    if (lv >= 3) {   // 王：金の かんむり・ひげ（えらそう）
      g.fillStyle = '#F5C21B'; g.strokeStyle = LN; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(x - 17, y - 58); g.lineTo(x - 19, y - 78); g.lineTo(x - 9, y - 68); g.lineTo(x, y - 82); g.lineTo(x + 9, y - 68); g.lineTo(x + 19, y - 78); g.lineTo(x + 17, y - 58); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#E8392E'; g.beginPath(); g.arc(x, y - 64, 3.4, 0, 7); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - 12, y - 70, 3, 1.6, -0.66, 0, 7); g.fill();
      g.fillStyle = '#6B4E3A'; g.strokeStyle = LN; g.lineWidth = 1.8;
      [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(x, y + 9); g.quadraticCurveTo(x + s * 10, y + 5, x + s * 20, y + 11); g.quadraticCurveTo(x + s * 12, y + 13, x, y + 11); g.closePath(); g.fill(); g.stroke(); });
    }
    if (ang) {   // おこりマーク
      g.strokeStyle = '#E0471F'; g.lineWidth = 3;
      var ax = x + 36, ay = y - 26;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { g.beginPath(); g.moveTo(ax + q[0] * 2, ay + q[1] * 7); g.quadraticCurveTo(ax + q[0] * 2, ay + q[1] * 2, ax + q[0] * 7, ay + q[1] * 2); g.stroke(); });
    }
  };
  function drawChest(g, c, t) {
    var x = c.x, y = c.y;
    g.fillStyle = 'rgba(40,25,15,.2)'; g.beginPath(); g.ellipse(x, y + 14, 20, 5, 0, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 2.4; g.lineJoin = 'round';
    g.fillStyle = '#B5733A'; rr(g, x - 18, y - 4, 36, 18, 3); g.fill(); g.stroke();
    g.fillStyle = '#F2BE1E'; g.fillRect(x - 3, y - 4, 6, 18); g.strokeRect(x - 3, y - 4, 6, 18);
    if (!c.got) {
      g.fillStyle = '#C98A4B'; g.beginPath(); g.moveTo(x - 18, y - 3); g.quadraticCurveTo(x - 18, y - 16, x, y - 16); g.quadraticCurveTo(x + 18, y - 16, x + 18, y - 3); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#F2BE1E'; rr(g, x - 4, y - 7, 8, 8, 2); g.fill(); g.stroke();
      var tw = 0.5 + 0.5 * Math.sin(t * 4);   // きらっ
      g.fillStyle = 'rgba(255,242,160,' + tw + ')'; g.beginPath(); g.arc(x + 14, y - 14, 3, 0, 7); g.fill();
    } else {
      g.fillStyle = '#C98A4B'; g.beginPath(); g.moveTo(x - 18, y - 4); g.lineTo(x - 15, y - 20); g.lineTo(x + 15, y - 20); g.lineTo(x + 18, y - 4); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#FFE27A'; g.beginPath(); g.ellipse(x, y - 5, 13, 3, 0, 0, 7); g.fill();
    }
  }
  function drawRest(g, t) {   // やすみ部屋：たき火・しきもの・かんばん
    g.fillStyle = 'rgba(240,96,79,.13)'; g.beginPath(); g.ellipse(180, 270, 120, 70, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(201,138,75,.55)'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.ellipse(180, 270, 108, 60, 0, 0, 7); g.stroke(); g.setLineDash([]);
    g.strokeStyle = INK; g.lineWidth = 2.4; g.lineCap = 'round';
    g.fillStyle = '#8E5A2B'; [[-1], [1]].forEach(function (q) { g.save(); g.translate(180, 284); g.rotate(q[0] * 0.35); rr(g, -26, -6, 52, 12, 6); g.fill(); g.stroke(); g.restore(); });
    var f = Math.sin(t * 9) * 2, f2 = Math.cos(t * 7) * 2;
    g.fillStyle = '#FFB020'; g.beginPath(); g.moveTo(166, 282); g.quadraticCurveTo(162 + f, 254, 180, 236 + f2); g.quadraticCurveTo(198 - f, 254, 194, 282); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#FFF2A0'; g.beginPath(); g.moveTo(173, 282); g.quadraticCurveTo(172, 264 + f, 180, 254 + f2); g.quadraticCurveTo(188, 264 - f, 187, 282); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,212,59,.18)'; g.beginPath(); g.arc(180, 262, 52 + f, 0, 7); g.fill();
    g.fillStyle = '#C98A4B'; g.strokeStyle = INK; rr(g, 120, 74, 120, 40, 8); g.fill(); g.stroke();
    g.fillStyle = '#6B4E3A'; g.fillRect(176, 114, 8, 26); g.strokeRect(176, 114, 8, 26);
    g.fillStyle = '#fff'; g.font = '900 18px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('やすみ部屋', 180, 95);
    for (var i = 0; i < 3; i++) { var zt = (t * 0.6 + i / 3) % 1; g.globalAlpha = 1 - zt; g.fillStyle = '#4A5672'; g.font = '800 ' + (12 + zt * 8) + 'px ' + NUM; g.fillText('z', 200 + zt * 24, 470 - zt * 50); }
    g.globalAlpha = 1;
  }
  function drawHalf(g, e, t) {   // 大わざの ねらい：へやの 左／右 半分
    var x0 = e.side ? W / 2 : M, w = W / 2 - M, y0 = M, h = H - 2 * M, hot = e.cntB <= 1;
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    g.fillStyle = hot ? 'rgba(240,96,79,.16)' : 'rgba(240,96,79,.05)'; g.fillRect(x0, y0, w, h);
    if (hot) { g.strokeStyle = 'rgba(224,71,31,.36)'; g.lineWidth = 5; var off = (t * 10) % 16; for (var s = -h; s < w + h; s += 16) { g.beginPath(); g.moveTo(x0 + s + off, y0 + h); g.lineTo(x0 + s + off + h, y0); g.stroke(); } }
    g.restore();
    g.strokeStyle = hot ? '#E0471F' : 'rgba(224,71,31,.5)'; g.lineWidth = hot ? 3 : 2; g.setLineDash([8, 6]); g.strokeRect(x0 + 1.5, y0 + 1.5, w - 3, h - 3); g.setLineDash([]);
    textPop(g, x0 + w / 2, H - 70, hot ? '★ いわ ふらし −2' : '★ ねらい（あと ' + e.cntB + '）', hot ? '#E0471F' : '#C0392B', hot ? 17 : 13);
  }
  function drawRocks(g, e) {   // 大わざ：いわが ふる
    var q = 1 - e.atkB, x0 = e.atkSide ? W / 2 : M, w = W / 2 - M;
    g.fillStyle = 'rgba(255,90,60,' + (0.3 * e.atkB) + ')'; g.fillRect(x0, M, w, H - 2 * M);
    for (var i = 0; i < 9; i++) {
      var rx = x0 + 18 + ((i * 53) % (w - 36)), ry = M - 30 + Math.min(1, q * 1.6 + (i % 3) * 0.1) * ((i * 97) % (H - 120) + 80), rs = 9 + (i % 3) * 4;
      g.globalAlpha = e.atkB; g.fillStyle = '#8C8A84'; g.strokeStyle = INK; g.lineWidth = 2;
      g.beginPath(); g.moveTo(rx - rs, ry); g.lineTo(rx - rs * 0.4, ry - rs); g.lineTo(rx + rs * 0.7, ry - rs * 0.7); g.lineTo(rx + rs, ry + rs * 0.2); g.lineTo(rx + rs * 0.2, ry + rs); g.closePath(); g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  var BADGE = { sumo: ['#DFF3D6', '#2E7D32'], mirror: ['#DCEBFA', '#1F6FB2'] };   // こうげき しない テキの カウント（白 → 色）
  function acornAt(g, x, y, s) {
    s = s || 1; g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = 'rgba(40,25,15,.15)'; g.beginPath(); g.ellipse(0, 9, 7, 2.5, 0, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.6; g.fillStyle = '#C98A4B';
    g.beginPath(); g.moveTo(-6, -1); g.quadraticCurveTo(-6, 8, 0, 9); g.quadraticCurveTo(6, 8, 6, -1); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7A4A26'; g.beginPath(); g.moveTo(-7.5, -0.5); g.quadraticCurveTo(-7, -6, 0, -6); g.quadraticCurveTo(7, -6, 7.5, -0.5); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -6); g.lineTo(1, -9); g.stroke();
    g.restore();
  }
  var NUM = '"DIN Alternate","Bahnschrift","Roboto Condensed",sans-serif', JP = '"Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif';
  function textPop(g, x, y, txt, col, size) {
    g.font = '900 ' + (size || 16) + 'px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeText(txt, x, y); g.fillStyle = col || '#E0471F'; g.fillText(txt, x, y);
  }
  function powerTag(g, x, y, p, cap) {
    var col = p >= cap ? '#E0471F' : p >= 4 ? '#F08A24' : INK;
    g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 2.5; rr(g, x, y, 38, 22, 11); g.fill(); g.stroke();
    g.fillStyle = col; g.font = '800 16px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('×' + p, x + 19, y + 12);
  }
  function drawEnemy(g, e, t) {
    var T = ETYPES[e.t], x = e.x, y = e.y + (e.dropY || 0), r = T.r + 1;
    if (e.t === 'boss') {
      if (e.dead) {   // くずれる
        if (e.die <= 0) return;
        var q0 = 1 - e.die;
        g.save(); g.globalAlpha = Math.min(1, e.die * 1.5); g.translate(x, y + 40); g.scale(1 + q0 * 0.2, 1 - q0 * 0.7); DRAW.boss(g, 0, -40, e, t); g.restore();
        for (var j = 0; j < 10; j++) { var a = j / 10 * Math.PI * 2, d = 30 + q0 * 90; g.globalAlpha = e.die; g.fillStyle = j % 2 ? '#8C8A84' : '#A9A7A0'; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6 + q0 * q0 * 60, 5 + (j % 3) * 2, 0, 7); g.fill(); g.stroke(); }
        g.globalAlpha = 1; return;
      }
      var sh0 = e.fl > 0 && !CALM ? Math.sin(e.fl * 30) * 3 * e.fl : 0, sc0 = CALM ? 1 : 1 + e.atk * 0.12 * Math.sin(e.atk * Math.PI);
      g.save(); g.translate(x + sh0, y); g.scale(sc0, 2 - sc0); DRAW.boss(g, 0, 0, e, t);
      if (e.fl > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,' + (0.4 * e.fl) + ')'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
      g.restore();
      // カウント：小わざ（白い まる・右上）と 大わざ（★・左上）
      var badge = function (bx, by, txt, hot, big) {
        g.fillStyle = big ? (hot ? '#E0471F' : '#F08A24') : hot ? '#E0471F' : '#fff'; g.strokeStyle = INK; g.lineWidth = 2.4;
        g.beginPath(); g.arc(bx, by, big ? 15 : 12, 0, 7); g.fill(); g.stroke();
        g.fillStyle = big || hot ? '#fff' : INK; g.font = '800 ' + (big ? 15 : 16) + 'px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, bx, by + 1);
      };
      badge(x - 46, y - 28, '★' + e.cntB, e.cntB <= 1, true);
      badge(x + 44, y - 30, String(e.cnt), e.cnt <= 1, false);
      return;
    }
    if (e.dead) {
      if (e.boom && e.die > 0) { var bq = 1 - e.die; g.fillStyle = 'rgba(255,176,32,' + (0.45 * e.die) + ')'; g.beginPath(); g.arc(x, y, ETYPES.ponpo.blast * (0.3 + 0.7 * bq), 0, 7); g.fill(); g.strokeStyle = 'rgba(224,71,31,' + e.die + ')'; g.lineWidth = 4; g.stroke(); }
      if (e.die > 0) { g.globalAlpha = e.die; g.save(); g.translate(x, y); g.scale(1 + (1 - e.die) * 0.6, 1 + (1 - e.die) * 0.6); DRAW[e.t](g, 0, 0, e, t); g.restore(); g.globalAlpha = 1; }
      return;
    }
    var sc = CALM ? 1 : 1 + e.atk * 0.25 * Math.sin(e.atk * Math.PI), sh = e.fl > 0 && !CALM ? Math.sin(e.fl * 30) * 3 * e.fl : 0;
    if (e.born) { sc *= 1 - e.born * 0.6; }
    if (e.strong) {   // つよい テキ：金の ふち
      g.strokeStyle = '#F5C21B'; g.lineWidth = 5; g.beginPath(); g.arc(x + sh, y, r + 6, 0, 7); g.stroke();
      g.strokeStyle = '#8A6A08'; g.lineWidth = 1.5; g.beginPath(); g.arc(x + sh, y, r + 8.5, 0, 7); g.stroke();
    }
    g.save(); g.translate(x + sh, y); g.scale(sc, sc);
    DRAW[e.t](g, 0, 0, e, t);
    if (e.fl > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,' + (0.5 * e.fl) + ')'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    g.restore();
    // HP の つぶ
    var n = e.max, w = Math.max(3, Math.min(7, 40 / n)), tot = w * n + (n - 1) * 2, x0 = x - tot / 2, y0 = y + r + 7;
    g.fillStyle = 'rgba(58,42,30,.85)'; rr(g, x0 - 3, y0 - 3, tot + 6, 10, 5); g.fill();
    for (var i = 0; i < n; i++) { g.fillStyle = i < e.hp ? '#7CE08A' : '#5A4A3A'; rr(g, x0 + i * (w + 2), y0 - 0.5, w, 5, 2); g.fill(); }
    // カウント（1 = つぎの テキの番で こうげき → 赤）
    var bx = x + r * 0.82, by = y - r * 0.9, warn = e.cnt <= 1, bc = BADGE[e.t];
    g.fillStyle = bc ? (warn ? bc[1] : bc[0]) : warn ? '#E0471F' : '#fff'; g.strokeStyle = INK; g.lineWidth = 2.2;
    g.beginPath(); g.arc(bx, by, 10.5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = warn ? '#fff' : bc ? bc[1] : INK; g.font = '800 15px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(e.cnt), bx, by + 1);
  }
  /* ちからの 絵（86×86）：カード・一覧 */
  var POW_BG = { n: '#FFF3D6', r: '#DCEBFA', s: '#FFE89A' };
  function drawPowerIcon(g, id, t) {
    var P = POWERS[id]; t = t || 0;
    g.save();
    g.fillStyle = POW_BG[P.rar]; g.fillRect(0, 0, 86, 86);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (id === 'spring') {
      g.fillStyle = '#C98A4B'; g.fillRect(0, 0, 86, 9); g.fillRect(77, 0, 9, 86);
      g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-2, 9, 79, 90);
      g.strokeStyle = '#F2BE1E'; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 78); g.lineTo(42, 11); g.lineTo(75, 44); g.lineTo(46, 72); g.stroke();
      A.kyuppo(g, 40, 66, 10, { face: 'pull' });
      textPop(g, 42, 24, '+1', '#F08A24', 13); textPop(g, 64, 44, '+1', '#E0471F', 13);
    } else if (id === 'rocket') {
      g.fillStyle = '#FFB020'; g.beginPath(); g.moveTo(43, 54); g.quadraticCurveTo(30, 70, 43, 84); g.quadraticCurveTo(56, 70, 43, 54); g.fill();
      g.fillStyle = '#FFF2A0'; g.beginPath(); g.moveTo(43, 60); g.quadraticCurveTo(36, 70, 43, 78); g.quadraticCurveTo(50, 70, 43, 60); g.fill();
      g.strokeStyle = 'rgba(58,42,30,.35)'; g.lineWidth = 3; [-14, 14].forEach(function (dx) { g.beginPath(); g.moveTo(43 + dx, 60); g.lineTo(43 + dx * 0.8, 78); g.stroke(); });
      A.kyuppo(g, 43, 40, 15, { face: 'pull' });
      textPop(g, 66, 18, '+1', '#E0471F', 15);
    } else if (id === 'round') {
      g.strokeStyle = 'rgba(31,111,178,.6)'; g.lineWidth = 2.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(43, 45, 34, 0, 7); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 0.35; A.kyuppo(g, 43, 45, 16, {}); g.globalAlpha = 1;
      A.kyuppo(g, 43, 45, 25, { face: 'happy' });
    } else if (id === 'tough') {
      g.save(); g.translate(43, 46); g.scale(2.6, 2.6); g.translate(-12, -11);
      g.fillStyle = '#F0604F'; g.strokeStyle = INK; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(12, 20.5); g.bezierCurveTo(4, 15, 1.5, 11, 1.5, 7); g.bezierCurveTo(1.5, 3.8, 4, 1.5, 7, 1.5); g.bezierCurveTo(9.2, 1.5, 11, 2.8, 12, 4.5); g.bezierCurveTo(13, 2.8, 14.8, 1.5, 17, 1.5); g.bezierCurveTo(20, 1.5, 22.5, 3.8, 22.5, 7); g.bezierCurveTo(22.5, 11, 20, 15, 12, 20.5); g.closePath(); g.fill(); g.stroke();
      g.restore();
      g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(43, 34); g.lineTo(43, 56); g.moveTo(32, 45); g.lineTo(54, 45); g.stroke();
    } else if (id === 'magnet') {
      g.strokeStyle = INK; g.lineWidth = 2.5;
      g.fillStyle = '#E0471F'; g.beginPath(); g.arc(30, 46, 18, Math.PI / 2, Math.PI * 1.5); g.lineTo(30, 38); g.arc(30, 46, 8, Math.PI * 1.5, Math.PI / 2, true); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#E9EDF2'; g.fillRect(30, 28, 10, 10); g.strokeRect(30, 28, 10, 10); g.fillRect(30, 54, 10, 10); g.strokeRect(30, 54, 10, 10);
      acornAt(g, 58, 30, 1.1); acornAt(g, 70, 50, 1.1); acornAt(g, 56, 66, 1);
      g.strokeStyle = 'rgba(58,42,30,.4)'; g.lineWidth = 2; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(50, 36); g.lineTo(44, 40); g.moveTo(60, 50); g.lineTo(48, 48); g.stroke(); g.setLineDash([]);
    } else if (id === 'pierce') {
      DRAW.pomu(g, 46, 44, { look: 3.14, cnt: 3 }, 0);
      g.strokeStyle = '#1F6FB2'; g.lineWidth = 4; g.setLineDash([2, 7]); g.beginPath(); g.moveTo(4, 72); g.lineTo(82, 16); g.stroke(); g.setLineDash([]);
      A.kyuppo(g, 70, 24, 11, { face: 'pull' });
      g.strokeStyle = '#1F6FB2'; g.lineWidth = 4; g.beginPath(); g.moveTo(78, 12); g.lineTo(84, 8); g.stroke();
    } else if (id === 'crit') {
      g.fillStyle = '#FFD43B'; g.strokeStyle = INK; g.lineWidth = 2;
      g.beginPath(); for (var i = 0; i < 20; i++) { var a = i * Math.PI / 10, rr2 = i % 2 ? 22 : 38; g.lineTo(43 + Math.cos(a) * rr2, 43 + Math.sin(a) * rr2); } g.closePath(); g.fill(); g.stroke();
      textPop(g, 43, 45, '×2', '#E0471F', 24);
    } else if (id === 'comet') {
      var grd = g.createLinearGradient(8, 78, 52, 34); grd.addColorStop(0, 'rgba(255,212,59,0)'); grd.addColorStop(1, 'rgba(255,176,32,.9)');
      g.strokeStyle = grd; g.lineWidth = 16; g.beginPath(); g.moveTo(8, 80); g.lineTo(50, 38); g.stroke();
      g.fillStyle = '#fff'; [[20, 52], [30, 70], [12, 64]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 2, 0, 7); g.fill(); });
      A.kyuppo(g, 55, 33, 15, { face: 'pull' });
      textPop(g, 70, 70, '+2', '#E0471F', 15);
    }
    g.restore();
  }
  /* やすみ部屋の 2択の 絵（86×86）：'@heart'＝ハート +3、'@pow'＝カード 3まい */
  function drawOptIcon(g, id) {
    g.save(); g.fillStyle = '#FFF3D6'; g.fillRect(0, 0, 86, 86); g.lineJoin = 'round'; g.lineCap = 'round';
    if (id === '@heart') {
      g.save(); g.translate(43, 44); g.scale(2.5, 2.5); g.translate(-12, -11);
      g.fillStyle = '#F0604F'; g.strokeStyle = INK; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(12, 20.5); g.bezierCurveTo(4, 15, 1.5, 11, 1.5, 7); g.bezierCurveTo(1.5, 3.8, 4, 1.5, 7, 1.5); g.bezierCurveTo(9.2, 1.5, 11, 2.8, 12, 4.5); g.bezierCurveTo(13, 2.8, 14.8, 1.5, 17, 1.5); g.bezierCurveTo(20, 1.5, 22.5, 3.8, 22.5, 7); g.bezierCurveTo(22.5, 11, 20, 15, 12, 20.5); g.closePath(); g.fill(); g.stroke();
      g.restore();
      textPop(g, 43, 44, '+' + REST_HEARTS, '#fff', 22);
      g.fillStyle = '#E0471F'; g.font = '900 22px ' + NUM; g.fillText('+' + REST_HEARTS, 43, 44);
    } else {
      [[-14, -0.25, '#DCEBFA'], [14, 0.25, '#FFE89A'], [0, 0, '#fff']].forEach(function (q) {
        g.save(); g.translate(43 + q[0], 46); g.rotate(q[1]); g.fillStyle = q[2]; g.strokeStyle = INK; g.lineWidth = 2.2; rr(g, -15, -22, 30, 44, 5); g.fill(); g.stroke(); g.restore();
      });
      textPop(g, 43, 46, '?', '#F08A24', 22);
    }
    g.restore();
  }
  DSim.prototype.drawMid = function (g, o) {
    var t = this.t, k = this.k, self = this;
    var live = this.alive();
    if (this.kind === 'rest') drawRest(g, t);
    if (this.chest) drawChest(g, this.chest, t);
    var bs = this.boss;
    if (bs) {
      bs.dropY = this.introT > INTRO_LAND && !CALM ? -Math.pow((this.introT - INTRO_LAND) / (INTRO_T - INTRO_LAND), 2) * 320 : 0;
      if (!bs.dead && !(this.introT > INTRO_LAND)) drawHalf(g, bs, t);
      if (bs.atkB > 0) drawRocks(g, bs);
      if (!bs.dead && bs.sx != null) {
        g.strokeStyle = 'rgba(46,125,50,.7)'; g.fillStyle = 'rgba(124,203,106,.22)'; g.lineWidth = 2.5; g.setLineDash([4, 5]);
        g.beginPath(); g.arc(bs.sx, bs.sy, 15 + Math.sin(t * 4) * 1.5, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#2E7D32'; g.font = '900 16px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', bs.sx, bs.sy + 1);
      }
    }
    // こうげきの はんい（カウント 1）・フワリの ワープ先
    live.forEach(function (e) {
      var T = ETYPES[e.t], z = T.zone;
      if (e.cnt <= 1 && typeof z === 'number') hatchCircle(g, e.x, e.y, z, t);
      else if (e.cnt <= 1 && z === 'beam') hatchBeam(g, e.x, e.y, e.face, T.beam, t);
      else if (e.cnt <= 1 && z === 'help') { g.strokeStyle = 'rgba(31,111,178,.6)'; g.fillStyle = 'rgba(31,111,178,.07)'; g.lineWidth = 2.5; g.setLineDash([6, 6]); g.beginPath(); g.arc(e.x, e.y, T.help, 0, 7); g.fill(); g.stroke(); g.setLineDash([]); }
      else if (z === 'spawn' && e.sx != null) {   // ポムリンが 出る 場所
        g.strokeStyle = 'rgba(46,125,50,.7)'; g.fillStyle = 'rgba(124,203,106,.22)'; g.lineWidth = 2.5; g.setLineDash([4, 5]);
        g.beginPath(); g.arc(e.sx, e.sy, 15 + Math.sin(t * 4) * 1.5, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#2E7D32'; g.font = '900 16px ' + NUM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', e.sx, e.sy + 1);
      }
      if (e.wx != null) { g.strokeStyle = 'rgba(80,160,200,.55)'; g.lineWidth = 2.5; g.setLineDash([4, 5]); g.beginPath(); g.arc(e.wx, e.wy, e.r + 2 + Math.sin(t * 4) * 2, 0, 7); g.stroke(); g.setLineDash([]); }
    });
    // どんぐり
    this.drops.forEach(function (q, i) { if (!q.got) acornAt(g, q.x, q.y + Math.sin(t * 3 + i) * 1.2, 1); });
    // テキ
    this.enemies.forEach(function (e) { drawEnemy(g, e, t); });
    // フワリの たま：かならず 当たる → キュッポへ 点線
    live.forEach(function (e) {
      if (e.cnt > 1 || ETYPES[e.t].zone !== 'sure' || k.fall) return;
      g.strokeStyle = 'rgba(224,71,31,.8)'; g.lineWidth = 2.5; g.setLineDash([3, 7]); g.lineCap = 'round';
      g.lineDashOffset = -t * 20;
      g.beginPath(); g.moveTo(e.x, e.y + 8); g.lineTo(k.x, k.y); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      g.fillStyle = '#E0471F'; g.beginPath(); g.arc(k.x, k.y - R - 4, 4, 0, 7); g.fill();
    });
    // こうげきの わ（テキの番）
    this.enemies.forEach(function (e) {
      if (e.atk <= 0 || e.dead) return;
      var T = ETYPES[e.t], z = T.zone, q = 1 - e.atk;
      g.strokeStyle = 'rgba(224,71,31,' + e.atk + ')'; g.lineWidth = 5;
      if (z === 'spawn') return;
      if (z === 'help') { g.strokeStyle = 'rgba(31,111,178,' + e.atk + ')'; g.beginPath(); g.arc(e.x, e.y, T.help * (0.3 + 0.7 * q), 0, 7); g.stroke(); return; }
      if (z === 'beam') { var L = beamLen(e.x, e.y, e.face); g.save(); g.translate(e.x, e.y); g.rotate(e.face); g.fillStyle = 'rgba(255,90,60,' + (0.55 * e.atk) + ')'; g.fillRect(0, -T.beam * (0.4 + 0.6 * q), L, T.beam * 2 * (0.4 + 0.6 * q)); g.restore(); return; }
      if (z === 'sure') { g.fillStyle = '#E0471F'; g.beginPath(); g.arc(e.x + (k.x - e.x) * q, e.y + (k.y - e.y) * q, 6, 0, 7); g.fill(); }
      else { g.beginPath(); g.arc(e.x, e.y, z * (0.4 + 0.6 * q), 0, 7); g.stroke(); }
    });
  };
  DSim.prototype.drawTop = function (g, o) {
    var k = this.k;
    // パワー「×N」
    if (k.moving) powerTag(g, clamp(k.x + 16, 14, W - 52), clamp(k.y - 44, 14, H - 36), this.pw, this.pwCap);
    else if (o.aim && this.canShoot()) powerTag(g, clamp(k.x + 22, 14, W - 52), clamp(k.y - 46, 14, H - 36), 1, this.pwCap);
    // テキの番
    if (this.phase && this.phase.kind === 'enemy') {
      g.fillStyle = 'rgba(58,34,36,.85)'; rr(g, W / 2 - 56, H - 50, 112, 26, 13); g.fill();
      g.fillStyle = '#FFD43B'; g.font = '900 14px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('テキの番', W / 2, H - 36);
    }
    // 当たりの わ（へらす うごき なしの ときは 広がらない）
    this.rings.forEach(function (q) {
      var u = q.t / 0.35, rad = CALM ? q.r0 + 6 : q.r0 + 4 + u * 22;
      g.strokeStyle = q.col; g.globalAlpha = (1 - u) * 0.85; g.lineWidth = 4 * (1 - u) + 1.5; g.beginPath(); g.arc(q.x, q.y, rad, 0, 7); g.stroke();
    });
    g.globalAlpha = 1;
    if (this.flashT > 0) { g.fillStyle = this.flashC || '#fff'; g.globalAlpha = Math.min(0.35, this.flashT * 1.4); g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    // ダメージを うけた：赤い ふち
    if (this.hurtT > 0) { g.strokeStyle = 'rgba(224,40,30,' + (this.hurtT * 0.9) + ')'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14); }
    // はやおくり
    if (o.fast && k.moving) {
      g.fillStyle = 'rgba(42,30,24,.78)'; rr(g, 24, 24, 74, 24, 12); g.fill();
      g.fillStyle = '#fff'; g.font = '800 13px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▶▶ ×2', 61, 37);
    }
    // 説明の ふきだし（長おし・マウス）
    var e = o.tip;
    if (e && !e.dead) {
      var T = ETYPES[e.t], act = T.zone === 'spawn' ? 'ポムリンを 出す' : T.zone === 'help' ? 'まわりを 助ける' : 'こうげき';
      var l1 = (e.strong ? 'つよい ' : '') + (e.name || T.name) + '  HP ' + e.hp + '/' + e.max, l2 = 'つぎ ' + (e.cnt <= 1 ? act + '！' : 'あと ' + e.cnt + 'ターン') + (e.strong && (typeof T.zone === 'number' || T.zone === 'sure' || T.zone === 'beam') ? '（♥ −' + TUNE.strongDmg + '）' : ''), l3 = T.atk;
      if (e.t === 'boss') { l2 = 'ドスン あと ' + e.cnt + '・★いわ あと ' + e.cntB + (e.angry ? '（おこった）' : ''); l3 = 'よわてん：うしろ（上）の ひび ×2'; }
      g.font = '800 13px ' + JP;
      var bw = Math.max(g.measureText(l1).width, g.measureText(l2).width, g.measureText(l3).width) + 24, bh = 66;
      var bx = clamp(e.x - bw / 2, 16, W - 16 - bw), up = e.y > 160, by = up ? e.y - e.r - 26 - bh : e.y + e.r + 22;
      g.fillStyle = 'rgba(42,30,24,.93)'; rr(g, bx, by, bw, bh, 10); g.fill();
      g.beginPath(); if (up) { g.moveTo(e.x - 8, by + bh); g.lineTo(e.x, by + bh + 12); g.lineTo(e.x + 8, by + bh); } else { g.moveTo(e.x - 8, by); g.lineTo(e.x, by - 12); g.lineTo(e.x + 8, by); } g.fill();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.fillText(l1, bx + 12, by + 15);
      g.fillStyle = e.cnt <= 1 ? '#FFB4A6' : '#FFE27A'; g.fillText(l2, bx + 12, by + 33);
      g.fillStyle = '#D9CBB8'; g.font = '700 12px ' + JP; g.fillText(l3, bx + 12, by + 51);
    }
  };
  DSim.prototype.render = function (g, o) {
    o = o || {};
    var self = this, popups = this.popups;
    this.popups = [];   // ポップアップは さいごに 自分で（色つき）
    g.save();
    CALM = !!this.calm;
    if (this.shake > 0 && !CALM) g.translate(Math.sin(this.t * 83) * this.shake * 7, Math.cos(this.t * 71) * this.shake * 5);   // ゆれ（見た目だけ）
    Sim.prototype.render.call(this, g, Object.assign({}, o, { floor: stoneFloor, mid: function (gg) { self.drawMid(gg, o); } }));
    g.restore();
    this.popups = popups;
    this.drawTop(g, o);
    popups.forEach(function (p) {
      g.globalAlpha = Math.min(1, 2.2 - p.t * 2);
      textPop(g, p.x, p.y - (CALM ? 0 : p.t * 26), p.text, p.col || '#E0471F', p.size || (p.text.charAt(0) === '−' ? 20 : 15));
    });
    g.globalAlpha = 1;
  };

  window.HippariDungeon = {
    DSim: DSim, genFloor: genFloor, ETYPES: ETYPES, kindOf: kindOf, BOSSES: BOSSES, NOOK: NOOK, INTRO_T: INTRO_T, BOSS_ACORNS: BOSS_ACORNS, BOSS_HEARTS: BOSS_HEARTS, REST_HEARTS: REST_HEARTS, CHEST_ACORNS: CHEST_ACORNS, TREASURE_BUDGET: TREASURE_BUDGET, budget: budget, hpAt: hpAt, rankOf: rankOf, mix: mix,
    FLOORS: FLOORS, HEARTS: HEARTS, HEARTS_MAX: HEARTS_MAX, PW_CAP: PW_CAP, HIT_V: HIT_V, HIT_CD: HIT_CD,
    PHASE_WAIT: PHASE_WAIT, PHASE_END: PHASE_END, CLEAR_WAIT: CLEAR_WAIT, acornAt: acornAt, drawEnemyIcon: function (g, t, x, y) { DRAW[t](g, x, y, { look: 0, cnt: 3, id: 0, face: 0 }, 0); }, drawBossIcon: function (g, lv) { DRAW.boss(g, 0, 0, { lv: lv, look: 0, cnt: 3 }, 0); },
    POWERS: POWERS, POW_ORDER: POW_ORDER, RARITY: RARITY, REROLLS: REROLLS, drawPowerIcon: drawPowerIcon, drawOptIcon: drawOptIcon, FRAMES: FRAMES, frameOf: frameOf, reachable: reachable, STRONG_FROM: STRONG_FROM, MAX_ENEMIES: MAX_ENEMIES, ORDER: ORDER
  };
})();
