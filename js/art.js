/* ひっぱりキュッポ：絵（キュッポ・★・旗など。オリジナルの図形だけ）。DOM にはさわらない */
(function () {
  'use strict';
  var INK = '#3A2A1E', BODY = '#F5C21B';

  /* キュッポ（KYUPPO WORKS キャラクター設定書 v1 の すがた・共通リグ js/kyuppo-rig.js の 顔）
     x,y 中心・r 半径・o {sx,sy のびちぢみ, ang のびる向き, rot, blink, face, pose:{name,t}（cheer／flinch。動きを減らす ときは 呼ぶ側で 渡さない）}
     face：リグの 表情（normal・happy・excited・worried・sad・surprised・focused・proud・sleepy・wink・blink）。
     むかしの 名前も そのまま 使える：'happy'（ふだん）→ normal・'pull' → focused・'joy' → happy・'worry' → worried・'dizzy' → surprised */
  var RIG = window.KyuppoRig, RC = RIG ? RIG.C : { yellow: '#F5C21B', yellowHi: '#FFE9A6', face: '#FFFBF2', line: '#5A3E2B', cheek: '#F7A9B5', badge: '#fff', badgeInk: '#3A2A1E', ink: '#3A2630' };
  var OLD = { happy: 'normal', pull: 'focused', joy: 'happy', worry: 'worried', dizzy: 'surprised' };
  var FACES = { normal: 1, happy: 1, excited: 1, worried: 1, sad: 1, surprised: 1, focused: 1, proud: 1, sleepy: 1, wink: 1, blink: 1 };
  function faceName(o) {
    var f = o.face == null ? 'normal' : o.face;
    if (!FACES[f] && OLD[f]) f = OLD[f];
    if (!FACES[f]) f = 'normal';
    if (o.blink && f === 'normal') f = 'blink';
    return f;
  }
  var P2 = {};
  function rigFace(g, name, s, small) {   // リグの 顔（顔の座標）。線は 小さくても 1.1px より 細く しない
    var X = RIG && RIG.X[name]; if (!X) return false;
    var list = [['M-3,12L3,12L0,15Z', '#FF8AA0']].concat(X.eyes, X.mouth, small ? [] : (X.extra || []));
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (var i = 0; i < list.length; i++) {
      var it = list[i], p = P2[it[0]] || (P2[it[0]] = new Path2D(it[0]));
      if (it[1]) { g.fillStyle = it[1]; g.fill(p); }
      if (it[2]) { g.strokeStyle = it[2]; g.lineWidth = Math.max(it[3] || 3, 1.1 / s); g.stroke(p); }
    }
    return true;
  }
  function kyuppo(g, x, y, r, o) {
    o = o || {};
    var sx = o.sx || 1, sy = o.sy || 1, ang = o.ang || 0, name = faceName(o);
    api.last = name; api.lastPose = o.pose ? o.pose.name : null;   // テスト用：さいごに 描いた 表情・ポーズ
    g.save(); g.translate(x, y);
    if (o.pose && RIG) {   // ポーズ（よろこび・びくっ）：足もとを 中心に
      var q = RIG.pose(o.pose.name, o.pose.t || 0);
      g.translate((q.dx || 0) * r, q.dy * r + r); g.rotate(q.rot); g.scale(q.sx, q.sy); g.translate(0, -r);
    }
    g.rotate(ang); g.scale(sx, sy); g.rotate(-ang);
    if (o.rot) g.rotate(o.rot);
    var lw = Math.max(1.5, r * 0.075), up = name === 'excited' || name === 'surprised' || (o.pose && o.pose.name === 'cheer') ? r * 0.09 : 0;
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = RC.line; g.lineWidth = lw;
    // とがった 耳（Y）：外は 黄・内は うすい黄。よろこぶ／びっくりで ぴょこっと 上がる
    [-1, 1].forEach(function (s) {
      g.fillStyle = RC.yellow; g.beginPath(); g.moveTo(s * r * 0.84, -r * 0.29); g.lineTo(s * r * 0.98, -r * 1.22 - up); g.lineTo(s * r * 0.22, -r * 0.82); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = RC.yellowHi; g.beginPath(); g.moveTo(s * r * 0.76, -r * 0.53); g.lineTo(s * r * 0.82, -r * 1.02 - up * 0.8); g.lineTo(s * r * 0.4, -r * 0.8); g.closePath(); g.fill();
    });
    // フード（まるい 体）・大きめの 顔・番号の 丸（ビリヤードの 1番）
    g.fillStyle = RC.yellow; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
    g.fillStyle = RC.face; g.beginPath(); g.ellipse(0, r * 0.2, r * 0.844, r * 0.711, 0, 0, 7); g.fill(); g.lineWidth = lw * 0.8; g.stroke();
    g.fillStyle = 'rgba(233,226,212,.5)'; g.beginPath(); g.ellipse(0, r * 0.71, r * 0.62, r * 0.14, 0, 0, 7); g.fill();
    g.fillStyle = RC.badge; g.lineWidth = lw * 0.8; g.beginPath(); g.arc(0, -r * 0.82, r * 0.19, 0, 7); g.fill(); g.stroke();
    if (r >= 18) { g.fillStyle = RC.badgeInk; g.font = '900 ' + (r * 0.27).toFixed(1) + 'px Arial,Helvetica,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 0, -r * 0.8); }
    // ツヤ（左上から 光・白 55%・-38°）
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-r * 0.62, -r * 0.51, r * 0.18, r * 0.1, -0.66, 0, 7); g.fill();
    // ほっぺ・ひげ
    g.fillStyle = RC.cheek; g.beginPath(); g.ellipse(-r * 0.58, r * 0.4, r * 0.155, r * 0.093, 0, 0, 7); g.ellipse(r * 0.58, r * 0.4, r * 0.155, r * 0.093, 0, 0, 7); g.fill();
    if (r >= 16) {
      g.strokeStyle = RC.line; g.lineWidth = Math.max(1, r * 0.04); g.beginPath();
      [-1, 1].forEach(function (s) { g.moveTo(s * r * 1.02, r * 0.24); g.lineTo(s * r * 0.69, r * 0.29); g.moveTo(s * r * 1.02, r * 0.42); g.lineTo(s * r * 0.69, r * 0.4); });
      g.stroke();
    }
    // 顔（リグ）：顔の座標の 原点は 体の 中心から 0.156r 下・目は ±0.30r
    var fs = r * 0.0151;
    g.save(); g.translate(0, r * 0.156); g.scale(fs, fs);
    if (!rigFace(g, name, fs, r < 22)) {   // リグが ない とき（ふつうの 目と ω）
      g.fillStyle = RC.ink; g.beginPath(); g.ellipse(-20, 0, 10, 12, 0, 0, 7); g.ellipse(20, 0, 10, 12, 0, 0, 7); g.fill();
    }
    g.restore();
    g.restore();
    return name;
  }

  function starPath(g, x, y, r, rot) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
  }
  function star(g, x, y, r, rot, ghost) {
    g.save();
    g.lineJoin = 'round';
    starPath(g, x, y, r, rot || 0);
    g.fillStyle = ghost ? 'rgba(255,255,255,.5)' : '#FFD43B'; g.strokeStyle = ghost ? 'rgba(58,42,30,.35)' : INK; g.lineWidth = 2.2;
    g.fill(); g.stroke();
    if (!ghost) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - r * 0.18, y - r * 0.22, r * 0.14, 0, 7); g.fill(); }
    g.restore();
  }
  function flag(g, x, y, ready, t) {
    g.save();
    g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.ellipse(x, y + 2, 15, 6, 0, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke();
    var w = Math.sin((t || 0) * 5) * 2;
    g.fillStyle = ready ? '#2FB36B' : '#B8BEC6'; g.lineWidth = 2.2; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x + 1, y - 34); g.quadraticCurveTo(x + 12, y - 30 + w, x + 24, y - 28); g.lineTo(x + 1, y - 18); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = ready ? '#fff' : '#E4E7EB'; g.beginPath(); g.arc(x, y - 36, 3.5, 0, 7); g.fill(); g.stroke();
    g.restore();
  }
  var api = window.HippariArt = { INK: INK, BODY: BODY, kyuppo: kyuppo, faceName: faceName, last: null, lastPose: null, star: star, starPath: starPath, flag: flag };
})();
