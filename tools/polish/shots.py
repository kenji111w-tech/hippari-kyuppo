"""ひっぱりキュッポ 磨き（バイブル v1）の 前後の 写真：
  /home/claude/polish_srv_hippari/{before,after} → shots/polish/<name>_<ver>.png ＋ contact_sheet.png（390x844）
使い方: python3 tools/polish/shots.py [before] [after]
before は 磨く前の コミットを `git archive <rev> | tar -x -C /home/claude/polish_srv_hippari/before` で 置く。after は この リポジトリへの リンク"""
import functools, http.server, socketserver, sys, threading, pathlib
REPO = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'tests'))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = '/home/claude/polish_srv_hippari'
OUT = REPO / 'shots' / 'polish'; OUT.mkdir(parents=True, exist_ok=True)
VERS = sys.argv[1:] or ['before', 'after']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
PORT = srv.server_address[1]
STARS = "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:30},(_,i)=>[String(i+1),(i%3)+1]))));"
def snap(pg, name, ver): pg.screenshot(path=str(OUT / ('%s_%s.png' % (name, ver))))
def cvxy(pg, x, y):
    return pg.evaluate("(a)=>{ const r=document.getElementById('cv').getBoundingClientRect(), s=__hip.view(); return [r.left+a[0]*s, r.top+a[1]*s]; }", [x, y])
with sync_playwright() as p:
    b = p.chromium.launch()
    for ver in VERS:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=False, is_mobile=False, locale='ja-JP', timezone_id='Asia/Tokyo')
        ctx.route(KIT.PATTERN, KIT._sync_handler)
        ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,bgm:false,tutDone:true,dgTutDone:true})); localStorage.setItem('hippari.stagesRev','9'); %s sessionStorage.setItem('__seed','1'); } }catch(e){} window.__hipSeed=12345;" % STARS)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:%d/%s/index.html' % (PORT, ver), wait_until='load')
        pg.wait_for_timeout(1700); snap(pg, '1_title', ver)
        pg.click('#btn-stage'); pg.wait_for_timeout(500); snap(pg, '2_select', ver)
        pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=8000); pg.wait_for_timeout(3400)
        k = pg.evaluate('[__hip.sim().k.x, __hip.sim().k.y]')
        a = cvxy(pg, k[0], k[1] - 120)
        pg.mouse.move(a[0], a[1]); pg.mouse.down(); pg.mouse.move(a[0] + 30, a[1] + 110, steps=8); pg.wait_for_timeout(400)
        snap(pg, '3_stage_pull', ver)
        pg.mouse.move(a[0], a[1], steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
        # クリアの 結果
        pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=8000)
        sol = pg.evaluate('HippariStages.list[30].solution')
        pg.evaluate('(a)=>__hip.sim().shoot(a[0], a[1])', sol)
        pg.wait_for_function('__hip.sim().over==="clear"', timeout=15000, polling=16); pg.wait_for_timeout(900); snap(pg, '4_stage_clear', ver)
        pg.wait_for_function('__hip.screen()==="result"', timeout=8000); pg.wait_for_timeout(1200); snap(pg, '5_result', ver)
        pg.evaluate('__hip.finish("shots")') if False else None
        pg.click('#btn-select') if pg.is_visible('#btn-select') else None
        pg.evaluate("document.getElementById('btn-sel-back').click()"); pg.wait_for_timeout(200); pg.click('#btn-dungeon'); pg.wait_for_timeout(1200); snap(pg, '5b_gate', ver)
        # ダンジョン
        pg.evaluate('__hip.startDungeon(null, false)'); pg.wait_for_timeout(3200); snap(pg, '6_dungeon', ver)
        pg.evaluate("(()=>{ const d=__hip.sim().saveData(); d.floor=10; __hip.startDungeon(d, false); })()"); pg.wait_for_timeout(4200); snap(pg, '7_boss', ver)
        pg.evaluate("(()=>{ const s=__hip.sim(); s.damage(s.boss, 9999); })()"); pg.wait_for_timeout(700); snap(pg, '8_boss_down', ver)
        pg.evaluate("(()=>{ const d=__hip.sim().saveData(); d.floor=30; d.hearts=1; __hip.startDungeon(d, false); })()"); pg.wait_for_timeout(4200); snap(pg, '7b_boss_lv3', ver)
        pg.evaluate("__hip.finishDungeon('dead')"); pg.wait_for_timeout(1200); snap(pg, '9_dres', ver)
        if ver == 'after':
            url = pg.evaluate('''()=>{ const cv=document.createElement('canvas'); cv.width=1560; cv.height=560; const c=cv.getContext('2d'); c.fillStyle='#FFF3D6'; c.fillRect(0,0,1560,560);
              const F=['normal','focused','excited','happy','proud','surprised','worried','sad','wink','blink'];
              c.font='bold 20px sans-serif'; c.textAlign='center';
              F.forEach((f,i)=>{ const x=80+i*150; HippariArt.kyuppo(c,x,120,52,{face:f}); HippariArt.kyuppo(c,x,250,14,{face:f}); c.fillStyle='#3A2630'; c.fillText(f,x,292); });
              const E=['pomu','toge','fuwa','ponpo','kachi','sumo','mirror'];
              c.save(); c.scale(2,2); E.forEach((t,i)=>{ HippariDungeon.drawEnemyIcon(c,t,45+i*62,190); }); c.restore();
              [1,2,3].forEach((lv,i)=>{ c.save(); c.translate(1050+i*170, 460); c.scale(1.3,1.3); HippariDungeon.drawBossIcon && HippariDungeon.drawBossIcon(c,lv); c.restore(); });
              c.fillStyle='#3A2630'; c.fillText('表情（大 52・遊ぶ大きさ 14）／ テキ ×2 ／ ボス Lv1〜3',780,545); return cv.toDataURL('image/png'); }''')
            import base64; (OUT / 'faces_after.png').write_bytes(base64.b64decode(url.split(',')[1]))
        pg.evaluate("(()=>{ const s=__hip.sim(); })()")
        print(ver, 'errors', errs); ctx.close()
    b.close()
names = sorted({f.name.rsplit('_', 1)[0] for f in OUT.glob('*_*.png') if not f.name.startswith(('contact', 'faces'))})
TW = 195; TH = 422
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 16)
COLS = 3; cellw = TW * 2 + 24; cellh = TH + 30
rows = (len(names) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * cellw + 10, rows * cellh + 10), '#20202a'); d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    x0 = 10 + (i % COLS) * cellw; y0 = 10 + (i // COLS) * cellh
    d.text((x0, y0), n + '（左：前／右：後）', fill='#fff', font=font)
    for j, v in enumerate(['before', 'after']):
        f = OUT / ('%s_%s.png' % (n, v))
        if f.exists(): sheet.paste(Image.open(f).convert('RGB').resize((TW, TH)), (x0 + j * (TW + 6), y0 + 24))
sheet.save(OUT / 'contact_sheet.png')
print('sheet', OUT / 'contact_sheet.png')
