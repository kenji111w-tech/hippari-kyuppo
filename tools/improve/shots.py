#!/usr/bin/env python3
"""改善（improve-2612）の 写真。使い方: python3 tools/improve/shots.py <ゲームの フォルダ> <before|after> [ステージ番号…]
shots/improve/<名前>-<ステージ>-<はば>.png（お題の帯）と、キットの 遊び方の あとの 画面。"""
import functools, http.server, os, pathlib, socketserver, sys, threading
REPO = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO / 'tests'))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
root = pathlib.Path(sys.argv[1]).resolve(); tag = sys.argv[2]
stages = [int(x) for x in sys.argv[3:]] or [60, 100]
OUT = REPO / 'shots' / 'improve'; OUT.mkdir(parents=True, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true,dgTutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((390, 844), (320, 568)):
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
        ctx.route(KIT.PATTERN, KIT._sync_handler); ctx.add_init_script(SEEN)
        pg = ctx.new_page(); pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
        for n in stages:
            pg.evaluate('n=>__hip.start("stage",n)', n); pg.wait_for_timeout(2300)
            pg.screenshot(path=str(OUT / ('%s-stage%d-%d.png' % (tag, n, w))))
            pg.screenshot(path=str(OUT / ('%s-stage%d-%d-bar.png' % (tag, n, w))), clip={'x': 0, 'y': 0, 'width': w, 'height': 130})
        ctx.close()
    # キットの 遊び方（?tutorial=1・はじめての 人）→ さいごまで 進めた あとの 画面
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}")
    pg = ctx.new_page(); pg.goto(BASE + '?tutorial=1', wait_until='load'); pg.wait_for_timeout(1200)
    pg.screenshot(path=str(OUT / ('%s-tut-1.png' % tag)))
    for i in range(3):
        if pg.locator('#tut').is_hidden(): break
        pg.locator('#tut-next').click(); pg.wait_for_timeout(300)
    pg.wait_for_timeout(2300)
    print(tag, 'チュートリアルの あと:', pg.evaluate('__hip.screen()'))
    pg.screenshot(path=str(OUT / ('%s-tut-after.png' % tag)))
    b.close()
