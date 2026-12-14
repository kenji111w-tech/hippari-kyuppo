#!/usr/bin/env python3
"""icons/icon-180/192/512.png を tools/icon.html（js/art.js の絵）から作る"""
import pathlib, io
from playwright.sync_api import sync_playwright
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 512, 'height': 512})
    pg.goto((R / 'tools' / 'icon.html').as_uri()); pg.wait_for_timeout(300)
    png = pg.locator('#c').screenshot(); b.close()
im = Image.open(io.BytesIO(png)).convert('RGB')
for s in (180, 192, 512):
    im.resize((s, s), Image.LANCZOS).save(R / 'icons' / ('icon-%d.png' % s))
print('ok')
