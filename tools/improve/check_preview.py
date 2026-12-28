#!/usr/bin/env python3
"""確認版（tools/improve/make_preview.py の 出力）の 確かめ。使い方: python3 tools/improve/check_preview.py [フォルダ]
外への 読みこみを ぜんぶ 止めた 状態（確認ページと 同じ）で：エラー 0・外へ 何も 取りに 行かない・メニューが 動く・保存が 使えなくても 動く。"""
import functools, http.server, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/hippari-preview').resolve()
REPO = pathlib.Path(__file__).resolve().parent.parent.parent
SHOTS = REPO / 'shots' / 'improve'; SHOTS.mkdir(parents=True, exist_ok=True)
fails = []
def ok(c, m, info=''):
    print(('  OK  ' if c else '  NG  ') + m + (('  … ' + str(info)) if info and not c else ''), flush=True)
    if not c: fails.append(m)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_address[1]
def open_page(b, w, h, init=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ext = []
    def route(r):
        if r.request.url.startswith(BASE): r.continue_()
        else: ext.append(r.request.url); r.abort()
    ctx.route('**/*', route)
    if init: ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(BASE + 'index.html', wait_until='load'); pg.wait_for_timeout(700)
    return ctx, pg, errs, ext
def home(pg):
    pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(250)
    pg.click('#btn-select'); pg.wait_for_timeout(250)
    pg.click('#btn-sel-back'); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((390, 844), (320, 568)):
        ctx, pg, errs, ext = open_page(b, w, h)
        ok(pg.evaluate('__hip.screen()') == 'title' and pg.is_visible('#pv-menu'), 'はば %d：タイトルと 確認版メニューが 出る' % w)
        ok(not ext, 'はば %d：外へ 何も 取りに 行かない' % w, ext)
        pg.screenshot(path=str(SHOTS / ('preview-title-%d.png' % w)))
        pg.click('#pv-menu summary'); pg.wait_for_timeout(200)
        r = pg.evaluate("(()=>{const m=document.querySelector('#pv-menu').getBoundingClientRect(); const bad=[]; document.querySelectorAll('#pv-menu button').forEach(x=>{const q=x.getBoundingClientRect(); if(q.left<0||q.right>innerWidth||q.height<40) bad.push(x.textContent);}); return [m.left>=0&&m.right<=innerWidth, bad, document.documentElement.scrollWidth<=innerWidth];})()")
        ok(r[0] and not r[1] and r[2], 'はば %d：メニューが 画面の はばに 入る・ボタンは 40 以上' % w, r)
        pg.screenshot(path=str(SHOTS / ('preview-menu-%d.png' % w)), full_page=True)
        pg.locator('#pv-menu button[data-pv="tut"]').scroll_into_view_if_needed(); pg.click('#pv-menu button[data-pv="tut"]'); pg.wait_for_timeout(300)
        ok(pg.is_visible('#tut'), 'はば %d：「遊び方」ボタンで 遊び方' % w)
        for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        ok(pg.evaluate('__hip.screen()') == 'play' and pg.inner_text('#goal-no') == '1', 'はば %d：おわると ステージ 1' % w, [pg.evaluate('__hip.screen()'), pg.inner_text('#goal-no')])
        home(pg)
        for n in pg.evaluate("[...document.querySelectorAll('#pv-menu button[data-pv]')].map(x=>x.dataset.pv).filter(x=>/^\\d+$/.test(x))"):
            pg.click('#pv-menu button[data-pv="%s"]' % n); pg.wait_for_timeout(2300)
            ok(pg.evaluate('__hip.screen()') == 'play' and pg.inner_text('#goal-no') == n, 'はば %d：メニューから ステージ %s' % (w, n))
            pg.screenshot(path=str(SHOTS / ('preview-stage%s-%d.png' % (n, w))))
            home(pg)
        pg.click('#btn-stage'); pg.wait_for_timeout(300)
        if pg.is_visible('#tut'):
            for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
        ok(pg.evaluate('__hip.screen()') == 'select' and pg.evaluate('__hip.unlocked(83) && __hip.unlocked(100)'), 'はば %d：ぜんぶの ステージを えらべる' % w)
        ok(not errs, 'はば %d：エラー 0' % w, errs)
        ctx.close()
    # 保存（localStorage）が 使えない 場合
    ctx, pg, errs, ext = open_page(b, 390, 844, "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });")
    ok(pg.evaluate('__hip.screen()') == 'title', '保存が 使えなくても タイトルが 出る')
    pg.click('#pv-menu summary'); pg.wait_for_timeout(200)
    pg.click('#pv-menu button[data-pv="60"]'); pg.wait_for_timeout(500)
    ok(pg.evaluate('__hip.screen()') == 'play', '保存が 使えなくても ステージが はじまる')
    ok(not errs, '保存が 使えなくても エラー 0', errs)
    ctx.close(); b.close()
print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
