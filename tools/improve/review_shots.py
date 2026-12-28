#!/usr/bin/env python3
"""しかけ直しの 案：前と 後の へや（おてほんの 1発の 道つき）を 並べた 絵。
使い方: python3 tools/improve/review_shots.py <前の フォルダ（git archive した もの）> 53,63,83 → shots/improve/stages-before.png・stages-after.png"""
import functools, http.server, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = REPO / 'shots' / 'improve'; OUT.mkdir(parents=True, exist_ok=True)
old = pathlib.Path(sys.argv[1]).resolve(); lst = sys.argv[2]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(d):
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(d))); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start(); return 'http://127.0.0.1:%d' % s.server_address[1]
with sync_playwright() as p:
    b = p.chromium.launch()
    for tag, root in (('before', old), ('after', REPO)):
        base = serve(root)
        pg = b.new_page(viewport={'width': 1000, 'height': 700}, device_scale_factor=1)
        pg.goto('%s/tools/review.html?list=%s&dir=../js&cols=3&sc=0.9' % (base, lst)); pg.wait_for_timeout(1500)
        pg.locator('#c').screenshot(path=str(OUT / ('stages-%s.png' % tag)))
        pg.close()
    b.close()
