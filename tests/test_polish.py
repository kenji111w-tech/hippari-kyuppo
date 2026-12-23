#!/usr/bin/env python3
"""設定書 v1（KYUPPO WORKS キャラクター＆スタイル設定書）の 磨きの 確かめ。絵・表情・曲・UI だけで、ルール・ステージ・物理・記録は これまでどおり。
使い方: python3 tests/test_polish.py
- キュッポは 共通リグ（js/kyuppo-rig.js）の 顔：むかしの 名前（pull・joy・worry・dizzy）も リグの 表情に つながる
- できごと → 表情：ひっぱる＝しゅうちゅう／当たり＝わくわく／クリア＝えっへん＋よろこび／あな＝びっくり＋びくっ／のこり 1発・ハート 1＝こまった／
  打てる数 切れ・ゲームオーバー＝かなしい／ボス げきは＝えっへん
- 動きを減らす：ポーズ（よろこび・びくっ）は しない・結果の ポップも しない（表情だけ 変わる）
- 結果・ステージえらび・タイトルの キュッポ（SVG）・テキ／ボスの 絵（Lv1〜3）・曲の ファイル・3サイズで エラーなし"""
import functools, http.server, os, pathlib, socketserver, sys, threading, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
STARS = "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:40},(_,i)=>[String(i+1),3]))));"

print('[ファイル]')
rig = (REPO / 'js' / 'kyuppo-rig.js').read_bytes()
bible = pathlib.Path('/home/claude/brand/bible/kyuppo-rig.js')
if bible.exists():
    ok(hashlib.sha1(rig).hexdigest() == hashlib.sha1(bible.read_bytes()).hexdigest(), 'js/kyuppo-rig.js は 設定書の リグと 同じ')
for n in ('title', 'stage'):
    sz = (REPO / 'audio' / (n + '.m4a')).stat().st_size
    ok(sz < 480000, 'audio/%s.m4a は 小さい（%d KB）' % (n, sz // 1024), sz)
html = (REPO / 'index.html').read_text(encoding='utf-8')
ok(html.index('js/kyuppo-rig.js') < html.index('js/art.js'), 'リグは art.js より 先に 読む')

def open_page(b, w=390, h=844, reduced=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo',
                        reduced_motion='reduce' if reduced else 'no-preference')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true,dgTutDone:true})); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % STARS)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    return ctx, pg, errs

def feel(pg): return pg.evaluate('__hip.feel()')
def last(pg): pg.wait_for_timeout(60); return pg.evaluate('[HippariArt.last, HippariArt.lastPose]')
def wait_still(pg, t=12000): pg.wait_for_function('!__hip.sim().k.moving && !__hip.sim().k.fall', timeout=t, polling=16)

with sync_playwright() as p:
    b = p.chromium.launch()
    print('[リグと 絵]')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate("""(()=>{ const A=HippariArt; return { v: KyuppoRig.version, m: ['happy','pull','joy','worry','dizzy','proud','nope'].map(f=>A.faceName({face:f})), blink: A.faceName({blink:true}),
      draw: (()=>{ const c=document.createElement('canvas').getContext('2d'); KyuppoRig.ORDER.concat(['blink']).forEach(f=>{ A.kyuppo(c,50,50,40,{face:f}); A.kyuppo(c,50,50,14,{face:f, pose:{name:'cheer',t:.3}}); }); return true; })(),
      enemies: (()=>{ const c=document.createElement('canvas').getContext('2d'); ['pomu','toge','fuwa','ponpo','kachi','sumo','mirror'].forEach(t=>HippariDungeon.drawEnemyIcon(c,t,40,40)); [1,2,3].forEach(lv=>HippariDungeon.drawBossIcon(c,lv)); return true; })() }; })()""")
    ok(r['v'] == 1 and r['m'] == ['happy', 'focused', 'happy', 'worried', 'surprised', 'proud', 'normal'] and r['blink'] == 'blink', 'むかしの 顔の 名前 → リグの 表情（happy は リグの うれしい）', r)
    ok(r['draw'] and r['enemies'], 'ぜんぶの 表情・ポーズ・テキ・ボス（Lv1〜3）が 描ける')
    ok(pg.evaluate("!!document.querySelector('#kw-mark img')") and 'KYUPPO WORKS' in pg.inner_text('.kw-credit'), 'タイトルの 下に KYUPPO WORKS の マーク')
    pg.click('#btn-stage'); pg.wait_for_timeout(300)
    ok(pg.evaluate("!!document.querySelector('#sel-grid button.next .sel-kyu img')"), 'ステージえらび：つぎの ステージに キュッポ')
    ok(pg.evaluate("document.querySelectorAll('#sel-grid .sel-kyu').length") == 1, 'キュッポは 1つだけ')

    print('[ステージ：表情]')
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=5000); pg.wait_for_timeout(300)
    ok(last(pg)[0] in ('normal', 'blink'), 'はじめは ふつう（ときどき まばたき）', last(pg))
    k = pg.evaluate("(()=>{ const r=document.getElementById('cv').getBoundingClientRect(), s=__hip.view(), k=__hip.sim().k; return [r.left+k.x*s, r.top+(k.y-150)*s]; })()")
    pg.mouse.move(k[0], k[1]); pg.mouse.down(); pg.mouse.move(k[0] + 10, k[1] + 90, steps=6); pg.wait_for_timeout(200)
    ok(last(pg)[0] == 'focused', 'ひっぱって いる 間は しゅうちゅう', last(pg))
    pg.mouse.move(k[0], k[1], steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    pg.evaluate('(()=>{const s=__hip.sim(); s.rects=s.rects.filter(r=>r.kind==="wall"); s.holes=[]; s.targets=[]; s.limit=9; s.shots=0; s.goal={stars:1}; s.stars=[{x:s.k.x, y:s.k.y-120, got:false, shot:false}, {x:330, y:30, got:false, shot:false}]; s.shoot(-Math.PI/2, 0.25);})()')
    pg.wait_for_function('__hip.sim().starsGot>0', timeout=5000, polling=16)
    f = feel(pg)
    ok(f['mood'] == 'joy' and f['face'] == 'excited', '★に 当たると わくわく（気分は にっこり の まま）', f)
    wait_still(pg); pg.wait_for_timeout(1000)
    pg.evaluate('(()=>{const s=__hip.sim(); s.stars.forEach(q=>{ if(!q.got){ q.x=330; q.y=30; } }); s.holes=[{x:s.k.x, y:s.k.y-150, r:22}]; s.shoot(-Math.PI/2, 0.3);})()')
    pg.wait_for_function('__hip.sim().falls>0', timeout=5000, polling=16)
    f = feel(pg)
    ok(f['mood'] == 'worry' and f['face'] == 'surprised' and f['pose'] == 'flinch', 'あなに 落ちると びっくり＋びくっ', f)
    try: pg.wait_for_function("HippariArt.lastPose==='flinch' && HippariArt.last==='surprised'", timeout=3000, polling=16); fl = True
    except Exception: fl = False
    ok(fl, 'スタート台に もどって びくっ（描いた 顔と ポーズ）', last(pg))
    pg.wait_for_timeout(1700)
    pg.evaluate('(()=>{const s=__hip.sim(); s.holes=[]; s.shots=s.limit-1; })()'); pg.wait_for_timeout(100)
    ok(feel(pg)['face'] == 'worried' and last(pg)[0] == 'worried', 'のこり 1発は こまった顔', [feel(pg), last(pg)])
    pg.evaluate('(()=>{const s=__hip.sim(); s.shots=0; })()')
    # クリア → えっへん＋よろこび・結果の キュッポ
    pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    sol = pg.evaluate('HippariStages.list[30].solution')
    pg.evaluate('(a)=>{ const s=__hip.sim(); s.shots += 1; s.shoot(a[0], a[1]); }', sol)
    pg.wait_for_function('__hip.sim().over==="clear"', timeout=15000, polling=16)
    f = feel(pg)
    ok(f['mood'] == 'joy' and f['face'] == 'proud' and f['pose'] == 'cheer', 'クリアで えっへん＋よろこび', f)
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000); pg.wait_for_timeout(100)
    rk = pg.evaluate("[document.getElementById('res-kyu').dataset.face, document.getElementById('res-kyu').classList.contains('pop'), !!document.querySelector('#res-kyu img')]")
    ok(rk[0] in ('proud', 'happy', 'excited') and rk[1] and rk[2], '結果に キュッポ（クリア＝えっへん／にっこり／わくわく・ポップ）', rk)
    pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    pg.evaluate('__hip.sim().shoot(%s, %s)' % tuple(sol))
    pg.wait_for_function('__hip.sim().over==="clear"', timeout=15000, polling=16)
    ok(feel(pg)['face'] == 'excited', '一筆の クリアは わくわく', feel(pg))
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000)
    ok(pg.evaluate("document.getElementById('res-kyu').dataset.face") == 'excited', '結果も わくわく（一筆）')
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    pg.evaluate('__hip.finish("shots")'); pg.wait_for_timeout(100)
    ok(pg.evaluate("document.getElementById('res-kyu').dataset.face") == 'sad', '打てる数 切れの 結果は かなしい')

    print('[ダンジョン：表情]')
    pg.evaluate('window.__hipSeed=777; __hip.startDungeon(null, false)'); pg.wait_for_timeout(2600)
    pg.evaluate('(()=>{ const s=__hip.sim(); s.hearts=1; })()'); pg.wait_for_timeout(100)
    ok(feel(pg)['face'] == 'worried', 'ハート 1 は こまった顔', feel(pg))
    pg.evaluate('(()=>{ const s=__hip.sim(); s.hearts=3; s.ev.hurt(1, "x"); })()')
    f = feel(pg); ok(f['face'] == 'surprised' and f['pose'] == 'flinch', 'ダメージで びっくり＋びくっ', f)
    pg.evaluate("(()=>{ const d=__hip.sim().saveData(); d.floor=30; __hip.startDungeon(d, false); })()"); pg.wait_for_timeout(3600)
    ok(pg.evaluate('__hip.sim().boss.lv') == 3 and pg.evaluate("__hip.music()") is not None, 'B30 は ボス Lv3（王）')
    pg.evaluate('(()=>{ const s=__hip.sim(); s.damage(s.boss, 99999); })()'); pg.wait_for_timeout(100)
    f = feel(pg); ok(f['face'] == 'proud' and f['pose'] == 'cheer', 'ボス げきはで えっへん＋よろこび', f)
    pg.evaluate("__hip.finishDungeon('dead')"); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.getElementById('dres-kyu').dataset.face") in ('sad', 'proud'), 'ダンジョンの 結果にも キュッポ', pg.evaluate("document.getElementById('dres-kyu').dataset.face"))
    ok(not errs, 'ページの エラーなし', errs)
    ctx.close()

    print('[動きを減らす]')
    ctx, pg, errs = open_page(b, reduced=True)
    pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    sol = pg.evaluate('HippariStages.list[30].solution')
    pg.evaluate('(a)=>{ const s=__hip.sim(); s.shots += 1; s.shoot(a[0], a[1]); }', sol)
    pg.wait_for_function('__hip.sim().over==="clear"', timeout=15000, polling=16); pg.wait_for_timeout(80)
    ok(last(pg) == ['proud', None], '表情は 変わる・よろこびの ポーズは しない', last(pg))
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000)
    ok(not pg.evaluate("document.getElementById('res-kyu').classList.contains('pop')"), '結果の ポップも しない')
    ok(pg.evaluate("getComputedStyle(document.querySelector('#res-kyu')).animationName") == 'none', 'アニメーションなし')
    ok(not errs, 'ページの エラーなし', errs)
    ctx.close()

    print('[3サイズ]')
    for w, h in ((320, 568), (375, 667), (390, 844)):
        ctx, pg, errs = open_page(b, w, h)
        ov = pg.evaluate("(()=>{ const e=document.scrollingElement; return e.scrollWidth - e.clientWidth; })()")
        lines = pg.evaluate("(()=>{ const e=document.querySelector('#btn-daily .d-main'); return e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize); })()")
        ok(ov <= 0, '%dx%d：横に はみ出さない' % (w, h), ov)
        ok(lines < 1.8, '%dx%d：「今日のダンジョン」は 1行' % (w, h), lines)
        pg.click('#btn-stage'); pg.wait_for_timeout(200)
        pg.evaluate('__hip.start("stage", 5)'); pg.wait_for_timeout(300)
        pg.evaluate('window.__hipSeed=5; __hip.startDungeon(null, false)'); pg.wait_for_timeout(300)
        ok(not errs, '%dx%d：エラーなし' % (w, h), errs)
        ctx.close()
    b.close()

print('\n%d NG' % len(fails) if fails else '\nALL OK')
sys.exit(1 if fails else 0)
