/* ひっぱりキュッポ：絵（キュッポ・★・旗など。オリジナルの図形だけ）。DOM にはさわらない */
(function () {
  'use strict';
  var INK = '#3A2A1E', BODY = '#F2BE1E', BELLY = '#FFFBF2', CHEEK = '#F7A9B5';

  /* キュッポ：x,y 中心・r 半径・o {sx,sy のびちぢみ, ang のびる向き, blink, face:'happy'|'dizzy'|'pull'|'joy'|'worry', rot}
     joy＝にっこり（^ ^ と あいた口）・worry＝しょんぼり（下がり まゆ・への字・あせ） */
  function kyuppo(g, x, y, r, o) {
    o = o || {};
    var sx = o.sx || 1, sy = o.sy || 1, ang = o.ang || 0;
    g.save(); g.translate(x, y);
    g.rotate(ang); g.scale(sx, sy); g.rotate(-ang);
    if (o.rot) g.rotate(o.rot);
    var lw = Math.max(1.5, r * 0.12);
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = lw; g.fillStyle = BODY;
    [-1, 1].forEach(function (s) {
      g.beginPath(); g.moveTo(s * r * 0.5, -r * 0.72); g.lineTo(s * r * 0.95, -r * 1.32); g.lineTo(s * r * 0.95, -r * 0.42); g.closePath(); g.fill(); g.stroke();
    });
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = BELLY; g.beginPath(); g.ellipse(0, r * 0.22, r * 0.72, r * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = CHEEK; g.beginPath(); g.ellipse(-r * 0.55, r * 0.3, r * 0.16, r * 0.1, 0, 0, 7); g.ellipse(r * 0.55, r * 0.3, r * 0.16, r * 0.1, 0, 0, 7); g.fill();
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = Math.max(1.2, r * 0.09); g.lineCap = 'round';
    var face = o.face || 'happy';
    if (face === 'pull') { // ぎゅっ（><）
      g.beginPath(); g.moveTo(-r * 0.42, r * 0.02); g.lineTo(-r * 0.2, r * 0.12); g.lineTo(-r * 0.42, r * 0.22);
      g.moveTo(r * 0.42, r * 0.02); g.lineTo(r * 0.2, r * 0.12); g.lineTo(r * 0.42, r * 0.22); g.stroke();
    } else if (face === 'dizzy') {
      [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(s * r * 0.3 - r * 0.1, r * 0.02); g.lineTo(s * r * 0.3 + r * 0.1, r * 0.22); g.moveTo(s * r * 0.3 + r * 0.1, r * 0.02); g.lineTo(s * r * 0.3 - r * 0.1, r * 0.22); g.stroke(); });
    } else if (face === 'joy') { // にっこり：^ ^
      [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(s * r * 0.27 - r * 0.13, r * 0.14); g.quadraticCurveTo(s * r * 0.27, -r * 0.04, s * r * 0.27 + r * 0.13, r * 0.14); g.stroke(); });
    } else if (face === 'worry') { // しょんぼり：小さい目・下がり まゆ
      g.beginPath(); g.ellipse(-r * 0.27, r * 0.13, r * 0.08, r * 0.1, 0, 0, 7); g.ellipse(r * 0.27, r * 0.13, r * 0.08, r * 0.1, 0, 0, 7); g.fill();
      g.lineWidth = Math.max(1, r * 0.07);
      [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(s * r * 0.14, -r * 0.1); g.lineTo(s * r * 0.4, -r * 0.02); g.stroke(); });
    } else {
      g.beginPath(); g.ellipse(-r * 0.27, r * 0.1, r * 0.11, o.blink ? r * 0.03 : r * 0.14, 0, 0, 7); g.ellipse(r * 0.27, r * 0.1, r * 0.11, o.blink ? r * 0.03 : r * 0.14, 0, 0, 7); g.fill();
      if (!o.blink) { g.fillStyle = '#fff'; g.beginPath(); g.arc(-r * 0.23, r * 0.05, r * 0.045, 0, 7); g.arc(r * 0.31, r * 0.05, r * 0.045, 0, 7); g.fill(); }
    }
    g.lineWidth = Math.max(1, r * 0.07);
    if (face === 'joy') { // あいた口
      g.fillStyle = '#C0392B'; g.beginPath(); g.moveTo(-r * 0.15, r * 0.33); g.quadraticCurveTo(0, r * 0.62, r * 0.15, r * 0.33); g.closePath(); g.fill(); g.stroke();
    } else if (face === 'worry') { // への字＋あせ
      g.beginPath(); g.moveTo(-r * 0.13, r * 0.44); g.quadraticCurveTo(0, r * 0.32, r * 0.13, r * 0.44); g.stroke();
      g.fillStyle = '#7CC4F0'; g.lineWidth = Math.max(1, r * 0.06);
      g.beginPath(); g.moveTo(r * 0.72, -r * 0.3); g.quadraticCurveTo(r * 0.9, -r * 0.02, r * 0.72, r * 0.04); g.quadraticCurveTo(r * 0.54, -r * 0.02, r * 0.72, -r * 0.3); g.fill(); g.stroke();
    } else {
      g.beginPath(); g.moveTo(-r * 0.12, r * 0.36); g.quadraticCurveTo(-r * 0.06, r * 0.44, 0, r * 0.36); g.quadraticCurveTo(r * 0.06, r * 0.44, r * 0.12, r * 0.36); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-r * 0.5, -r * 0.42, r * 0.17, r * 0.09, -0.7, 0, 7); g.fill();
    g.restore();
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
  window.HippariArt = { INK: INK, BODY: BODY, kyuppo: kyuppo, star: star, starPath: starPath, flag: flag };
})();
