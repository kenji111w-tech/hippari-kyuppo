#!/usr/bin/env python3
"""ひっぱりキュッポ：改善（improve-2612）の 確かめ（Playwright・chromium）。
使い方: python3 tests/test_improve.py
1. お題の帯：100 ステージ ぜんぶ・390 と 320 の はばで、お題の ことばが 切れて いない（「…」なし・はみ出し なし・重なり なし）
2. キットの 遊び方（?tutorial=1）の あとは ステージが すぐ はじまる。ダンジョンの 遊び方は ダンジョンを はじめて ひらく とき だけ
写真: shots/improve/test-goal-<はば>-<番号>.png"""
import functools, http.server, os, pathlib, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots' / 'improve'
SHOTS.mkdir(parents=True, exist_ok=True)

fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def seed(settings, extra=''):
    return "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify(%s)); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % (settings, extra)
SEEN = seed('{mute:true,tutDone:true,dgTutDone:true}')
NEW = seed('{mute:true}')

def open_page(b, kit='local', query='', w=390, h=844, init=SEEN):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    if kit == 'off': ctx.route(KIT.PATTERN, lambda r: r.abort())
    else: ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(init)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    def con(m):
        if m.type != 'error': return
        url = (m.location or {}).get('url', '')
        if kit == 'off' and url.startswith(KIT.PREFIX): return
        errs.append(m.text)
    pg.on('console', con)
    pg.goto(BASE + query, wait_until='load')
    pg.wait_for_timeout(600)
    return ctx, pg, errs

# お題の帯と「お題：…」の お知らせを はかる。もどり値＝こまった 点の リスト（空なら よし）
GOAL_JS = '''(n) => {
  __hip.start('stage', n);
  const bad = [], W = innerWidth, q = s => document.querySelector(s), R = e => e.getBoundingClientRect();
  const bar = q('#goalbar'), gt = q('#goal-text'), no = q('#goal-no'), pr = q('#goal-prog'), lf = q('.goalbar .g-left'), cv = q('#cv'), st = q('#stage'), wn = q('#warn');
  const want = HippariStages.goalText(HippariStages.list[n - 1].goal);
  const txt = gt.textContent.replace(/\\s+/g, ' ').trim();
  if (txt !== want) bad.push('ことばが ちがう: ' + txt);
  if (/…|\\.\\.\\./.test(gt.textContent)) bad.push('…');
  const cs = getComputedStyle(gt);
  if (cs.textOverflow === 'ellipsis') bad.push('text-overflow: ellipsis');
  if (gt.scrollWidth > gt.clientWidth + 1) bad.push('お題が はばに 入らない ' + gt.scrollWidth + '>' + gt.clientWidth);
  if (gt.scrollHeight > gt.clientHeight + 1) bad.push('お題が 高さに 入らない');
  const b = R(bar), g = R(gt);
  if (b.left < -0.5 || b.right > W + 0.5) bad.push('帯が 画面の 外');
  if (g.left < b.left - 0.5 || g.right > b.right + 0.5 || g.top < b.top - 0.5 || g.bottom > b.bottom + 0.5) bad.push('お題が 帯の 外');
  const tops = new Set();
  const hit = (a, c) => a.left < c.right - 0.5 && a.right > c.left + 0.5 && a.top < c.bottom - 0.5 && a.bottom > c.top + 0.5;
  gt.querySelectorAll('i').forEach(i => {
    const r = R(i); tops.add(Math.round(r.top));
    if (r.width < 4 || r.height < 4) bad.push('かたまりが つぶれた: ' + i.textContent);
    if (r.left < g.left - 0.5 || r.right > g.right + 0.5 || r.top < g.top - 0.5 || r.bottom > g.bottom + 0.5) bad.push('かたまりが はみ出し: ' + i.textContent);
    if (r.left < 0 || r.right > W) bad.push('かたまりが 画面の 外: ' + i.textContent);
    [no, pr, lf].forEach(o => { if (hit(r, R(o))) bad.push('重なり: ' + i.textContent + ' × ' + o.className); });
  });
  if (tops.size > 2) bad.push('お題が 3行 以上');
  [no, pr, lf].forEach(o => { const r = R(o); if (r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.width < 4) bad.push('帯の 外: ' + o.className); });
  if (hit(R(pr), R(lf)) || hit(R(no), R(pr))) bad.push('進みと のこりが 重なる');
  if (pr.scrollWidth > pr.clientWidth + 1) bad.push('進みが 切れる');
  // へや（キャンバス）は 帯の 下・画面の 中
  const c = R(cv), s = R(st);
  if (c.top < b.bottom - 0.5 || c.bottom > innerHeight + 0.5 || c.left < -0.5 || c.right > W + 0.5 || c.top < s.top - 0.5 || c.bottom > s.bottom + 0.5) bad.push('へやが はみ出し');
  if (Math.abs(c.width / c.height - HippariSim.W / HippariSim.H) > 0.01) bad.push('へやの 形が くずれた');
  // 「お題：…」の お知らせ
  const w = R(wn);
  if (!wn.classList.contains('on')) bad.push('お知らせが 出ない');
  if (wn.textContent !== 'お題：' + want) bad.push('お知らせの ことば');
  if (w.left < -0.5 || w.right > W + 0.5) bad.push('お知らせが 画面の 外 ' + Math.round(w.left) + '〜' + Math.round(w.right));
  if (wn.scrollWidth > wn.clientWidth + 1) bad.push('お知らせが 切れる');
  return { bad: bad, two: bar.classList.contains('two'), h: Math.round(b.height), cw: Math.round(c.width) };
}'''

with sync_playwright() as p:
    b = p.chromium.launch()

    print('— 1. お題の帯（100 ステージ × 390・320）')
    ctx, pg, errs = open_page(b)
    NST = pg.evaluate('HippariStages.COUNT')
    ok(NST == 100, 'ステージは 100', NST)
    ctx.close()
    for w, h in ((390, 844), (320, 568)):
        ctx, pg, errs = open_page(b, w=w, h=h)
        bad, two, cws = {}, [], {}
        for n in range(1, NST + 1):
            r = pg.evaluate(GOAL_JS, n)
            if r['bad']: bad[n] = r['bad']
            if r['two']: two.append(n)
            cws[n] = r['cw']
            if n in (1, 26, 60, 100):
                pg.wait_for_timeout(250)
                pg.screenshot(path=str(SHOTS / ('test-goal-%d-%d.png' % (w, n))))
        ok(not bad, 'はば %d：100 ステージの お題が 切れて いない・はみ出さない・重ならない' % w, bad)
        ok(60 in two and 100 in two, 'はば %d：ステージ 60・100 は 2行の 帯' % w, two)
        ok(1 not in two and 3 not in two, 'はば %d：短い お題（1・3）は 1行の まま' % w, two)
        print('      2行の 帯に なる ステージ（はば %d）：%d こ' % (w, len(two)))
        # 2行の 帯でも へやは 小さく なりすぎない（1行の ときの 93% 以上）
        m1 = max(cws.values()); mn = min(cws.values())
        ok(mn >= m1 * 0.93, 'はば %d：2行の 帯でも へやの 大きさは 1行の ときの 93%% 以上' % w, [mn, m1])
        # 1行 → 2行 → 1行 と かわっても へやの 大きさが もどる
        a = pg.evaluate(GOAL_JS, 1)['cw']; pg.evaluate(GOAL_JS, 60); c = pg.evaluate(GOAL_JS, 1)['cw']
        ok(a == c, 'はば %d：2行の あと 1行に もどると へやの 大きさも もどる' % w, [a, c])
        # 結果の「ステージ 60：お題」も 画面の 中
        pg.evaluate('__hip.start("stage", 60); __hip.finish("quit")'); pg.wait_for_timeout(300)
        pg.evaluate('__hip.start("stage", 60); const s=__hip.sim(); s.shots=s.limit; __hip.finish("out")'); pg.wait_for_timeout(700)
        r = pg.evaluate("(()=>{const e=document.querySelector('#res-mode'); if(!e||!e.getClientRects().length) return null; const r=e.getBoundingClientRect(); return [r.left, r.right, innerWidth, e.scrollWidth, e.clientWidth, e.textContent];})()")
        ok(r is not None and r[0] >= -0.5 and r[1] <= r[2] + 0.5 and r[3] <= r[4] + 1, 'はば %d：結果の「ステージ 60：お題」が 画面に 入る' % w, r)
        ok(not errs, 'はば %d：エラー 0' % w, errs)
        ctx.close()
    # 画面の はばを かえても 合わせ直す（390 → 320 → 390）
    ctx, pg, errs = open_page(b)
    pg.evaluate('__hip.start("stage", 26)'); pg.wait_for_timeout(200)
    one = pg.evaluate("document.querySelector('#goalbar').classList.contains('two')")
    pg.set_viewport_size({'width': 320, 'height': 568}); pg.wait_for_timeout(300)
    r = pg.evaluate("(()=>{const g=document.querySelector('#goal-text'); return [document.querySelector('#goalbar').classList.contains('two'), g.scrollWidth<=g.clientWidth+1];})()")
    ok(r == [True, True], 'はばを 320 に かえると 2行に なって 切れない', [one, r])
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('#goalbar').classList.contains('two')") == one, 'はばを もどすと もとの 行数', one)
    ctx.close()

    print('— 2. 遊び方の あと')
    for kit in ('local', 'off'):
        nm = 'キット%s' % ('あり' if kit == 'local' else 'なし')
        ctx, pg, errs = open_page(b, kit=kit, query='?tutorial=1', init=NEW)
        pg.wait_for_timeout(600)
        ok(pg.is_visible('#tut') and not pg.evaluate("document.querySelector('#tut').classList.contains('dg')"), '?tutorial=1 で ステージの 遊び方（%s）' % nm)
        for i in range(3):
            if i == 2: ok(pg.inner_text('#tut-next') == 'はじめる', 'さいごの ボタンは「はじめる」（%s）' % nm, pg.inner_text('#tut-next'))
            pg.click('#tut-next'); pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        r = pg.evaluate("[__hip.screen(), document.querySelector('#goal-no').textContent, !document.querySelector('#goalbar').hidden, document.querySelector('#tut').hidden, JSON.parse(localStorage.getItem('hippari.settings'))]")
        ok(r[0] == 'play' and r[1] == '1' and r[2] and r[3], '遊び方の あと ステージ 1 が すぐ はじまる（ダンジョンの 画面へ 行かない・%s）' % nm, r)
        ok(r[4].get('tutDone') is True and not r[4].get('dgTutDone'), 'ステージの 遊び方だけ 見た ことに なる（%s）' % nm, r[4])
        ok(pg.evaluate('__hip.sim().canShoot() && __hip.sim().shots === 0'), 'すぐ 打てる（%s）' % nm)
        # タイトルへ もどって ダンジョン：ここで はじめて ダンジョンの 遊び方
        pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('#btn-select') && 0");
        pg.evaluate("(()=>{ const b=document.querySelector('#btn-sel-back'); if(__hip.screen()==='select') b.click(); })()"); pg.wait_for_timeout(300)
        if pg.evaluate('__hip.screen()') != 'title':
            pg.evaluate("(()=>{ const b=[...document.querySelectorAll('#scr-result button')].find(x=>/タイトル|ステージえらび/.test(x.textContent)); if(b) b.click(); })()"); pg.wait_for_timeout(300)
            pg.evaluate("(()=>{ if(__hip.screen()==='select') document.querySelector('#btn-sel-back').click(); })()"); pg.wait_for_timeout(300)
        ok(pg.evaluate('__hip.screen()') == 'title', 'タイトルへ もどれる（%s）' % nm, pg.evaluate('__hip.screen()'))
        pg.click('#btn-dungeon'); pg.wait_for_timeout(300)
        ok(pg.is_visible('#tut') and pg.evaluate("document.querySelector('#tut').classList.contains('dg')"), 'ダンジョンを はじめて ひらくと ダンジョンの 遊び方（%s）' % nm)
        for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        ok(pg.evaluate('__hip.screen()') == 'dgn' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.settings')).dgTutDone") is True, 'その あと ダンジョンの 入口（%s）' % nm)
        pg.click('#btn-dgn-back'); pg.wait_for_timeout(300); pg.click('#btn-dungeon'); pg.wait_for_timeout(300)
        ok(pg.is_hidden('#tut') and pg.evaluate('__hip.screen()') == 'dgn', '2回目は 遊び方なしで 入口（%s）' % nm)
        ok(not errs, '遊び方 エラー 0（%s）' % nm, errs)
        ctx.close()
    # 進んで いる 人（1〜3 クリア）が ?tutorial=1 で 見た ときは つぎの ステージ（4）
    ctx, pg, errs = open_page(b, query='?tutorial=1', init=seed('{mute:true,tutDone:true,dgTutDone:true}', "localStorage.setItem('hippari.stars', JSON.stringify({1:3,2:2,3:1}));"))
    pg.wait_for_timeout(600)
    ok(pg.is_visible('#tut'), '進んで いる 人にも ?tutorial=1 で 遊び方')
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    pg.wait_for_timeout(300)
    r = pg.evaluate("[__hip.screen(), document.querySelector('#goal-no').textContent, localStorage.getItem('hippari.stars')]")
    ok(r[0] == 'play' and r[1] == '4', '進んで いる 人は つぎの ステージ（4）から', r)
    ok(r[2] == '{"1":3,"2":2,"3":1}', '★の 記録は そのまま', r[2])
    ctx.close()
    # タイトルの「遊び方」ボタン・「ステージ」ボタン（はじめて）は 前の まま
    ctx, pg, errs = open_page(b, init=NEW)
    pg.click('#btn-howto'); pg.wait_for_timeout(200)
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.screen()') == 'play' and pg.evaluate("document.querySelector('#goalbar').hidden") is False, 'タイトルの「遊び方」は 前の まま（おわると へやが はじまる）', pg.evaluate('__hip.screen()'))
    ctx.close()
    ctx, pg, errs = open_page(b, init=NEW)
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.screen()') == 'select', 'はじめての「ステージ」ボタンは 前の まま（遊び方 → ステージえらび）', pg.evaluate('__hip.screen()'))
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
