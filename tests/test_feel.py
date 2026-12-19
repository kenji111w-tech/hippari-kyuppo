#!/usr/bin/env python3
"""手ざわり（一筆の きらきら と「一筆！」・キュッポの 顔）の確かめ。画面だけで、物理・点・記録は これまでどおり。
使い方: python3 tests/test_feel.py"""
import functools, http.server, os, pathlib, socketserver, sys, threading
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
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()


srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

STARS = "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:40},(_,i)=>[String(i+1),3]))));"
SPY = """window.__snd = []; (function wrap(){ if (!window.HippariSound) return setTimeout(wrap, 2);
  Object.keys(HippariSound).forEach(function (k) { var f = HippariSound[k]; if (typeof f !== 'function' || /^(unlock|setMuted|isMuted|state)$/.test(k)) return;
    HippariSound[k] = function () { window.__snd.push(k); return f.apply(this, arguments); }; }); })();"""


def open_page(b, w=390, h=844, reduced=False, mute=True):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo',
                        reduced_motion='reduce' if reduced else 'no-preference')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:%s,tutDone:true,dgTutDone:true})); %s sessionStorage.setItem('__seed','1'); } }catch(e){}"
                        % ('true' if mute else 'false', STARS))
    ctx.add_init_script(SPY)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load')
    pg.wait_for_timeout(500)
    return ctx, pg, errs


def feel(pg): return pg.evaluate('__hip.feel()')
def simv(pg, expr): return pg.evaluate('(()=>{const s=__hip.sim();return ' + expr + '})()')
def wait_still(pg, t=12000): pg.wait_for_function('!__hip.sim().k.moving && !__hip.sim().k.fall', timeout=t, polling=16)


def one_shot(pg, extra_shots=0):
    pg.evaluate('__hip.start("stage", 31)'); pg.wait_for_timeout(300)
    pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    sol = pg.evaluate('HippariStages.list[30].solution')
    pg.evaluate('(a)=>{const s=__hip.sim(); s.shots += %d; window.__snd.length=0; s.shoot(a[0], a[1]);}' % extra_shots, sol)
    pg.wait_for_function('__hip.sim().over==="clear"', timeout=15000, polling=16)
    pg.wait_for_timeout(250)


with sync_playwright() as p:
    b = p.chromium.launch()
    print('[ステージ：一筆（1発目で クリア）]')
    ctx, pg, errs = open_page(b)
    one_shot(pg)
    f = feel(pg)
    ok(f['one'] > 10, '1発で クリア → 通り道を のこす（点 %d）' % f['one'], f)
    ok(pg.is_visible('#dg-banner.hitofude') and '一筆' in pg.inner_text('#dg-banner-main'), '「一筆！」の 帯が出る')
    ok('hitofude' in pg.evaluate('window.__snd'), '一筆の 音（音オフでは 鳴らない＝音の部品の中で 止まる）', pg.evaluate('window.__snd'))
    ok(f['mood'] == 'joy', 'クリアで キュッポは にっこり', f)
    score = simv(pg, 's.score')
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['31']") == 3 and score == pg.evaluate('__hip.result().score'), '★・点は これまでどおり（%d点）' % score)
    one_shot(pg, extra_shots=1)
    ok(feel(pg)['one'] == 0 and not pg.is_visible('#dg-banner.hitofude') and 'hitofude' not in pg.evaluate('window.__snd'), '2発目の クリアは 一筆に ならない')
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000)

    print('[ステージ：キュッポの 顔]')
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_timeout(300)
    pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    ok(feel(pg)['mood'] is None, 'はじめは ふつうの 顔')
    pg.evaluate('(()=>{const s=__hip.sim(); s.rects=s.rects.filter(r=>r.kind==="wall"); s.holes=[]; s.targets=[]; s.limit=9; s.goal={stars:1}; s.stars=[{x:s.k.x, y:s.k.y-120, got:false, shot:false}, {x:330, y:30, got:false, shot:false}]; s.shoot(-Math.PI/2, 0.25);})()')
    pg.wait_for_function('__hip.sim().starsGot>0', timeout=5000, polling=16)
    ok(feel(pg)['mood'] == 'joy', '★に 当たると にっこり')
    wait_still(pg)
    pg.wait_for_timeout(1000)
    pg.evaluate('(()=>{const s=__hip.sim(); s.stars.forEach(q=>{ if(!q.got){ q.x=330; q.y=30; } }); s.holes=[{x:s.k.x, y:s.k.y-150, r:22}]; s.shoot(-Math.PI/2, 0.3);})()')
    pg.wait_for_function('__hip.sim().falls>0', timeout=5000, polling=16)
    ok(feel(pg)['mood'] == 'worry', 'あなに 落ちると しょんぼり')
    wait_still(pg); pg.wait_for_timeout(1700)
    ok(feel(pg)['mood'] is None, 'しばらくすると もとの 顔')
    pg.evaluate('(()=>{const s=__hip.sim(); s.holes=[]; s.shoot(Math.PI, 0.05);})()')
    wait_still(pg)
    ok(feel(pg)['mood'] == 'worry', 'なにも 当たらないと（からぶり）しょんぼり')
    ok(not errs, 'ページのエラー 0', errs)
    ctx.close()

    print('[ダンジョン：キュッポの 顔]')
    ctx, pg, errs = open_page(b)
    pg.evaluate('window.__hipSeed=4242; __hip.startDungeon(null)')
    pg.wait_for_function('__hip.sim() && __hip.sim().canShoot()', timeout=8000, polling=50)
    pg.evaluate('''(()=>{const s=__hip.sim(); s.holes=[]; s.rects=s.rects.filter(r=>r.kind==="wall"); const e=s.enemies.find(e=>!e.dead);
      s.enemies.forEach(o=>{ if(o!==e){ o.x=40; o.y=40; } }); e.x=s.k.x; e.y=s.k.y-140; s.shoot(-Math.PI/2, 0.7);})()''')
    pg.wait_for_function('__hip.sim().enemies.some(e=>e.hp<e.max||e.dead)', timeout=5000, polling=16)
    ok(feel(pg)['mood'] == 'joy', 'テキに 当てると にっこり')
    pg.wait_for_function('__hip.sim().canShoot() || __hip.sim().over', timeout=15000, polling=50)
    if not simv(pg, 's.over'):
        pg.evaluate('(()=>{const s=__hip.sim(); s.enemies.forEach(o=>{ o.x=40; o.y=40; }); const d=s.k.y>280?-1:1; s.holes=[{x:s.k.x, y:s.k.y+d*150, r:22}]; s.shoot(d*Math.PI/2, 0.3);})()')
        pg.wait_for_function('__hip.sim().falls>0', timeout=5000, polling=16)
        ok(feel(pg)['mood'] == 'worry', 'ダンジョンでも あなで しょんぼり')
    ok(not errs, 'ページのエラー 0', errs)
    ctx.close()

    print('[動きを減らす・3サイズ]')
    ctx, pg, errs = open_page(b, reduced=True)
    one_shot(pg)
    an = pg.evaluate("getComputedStyle(document.getElementById('dg-banner')).animationName")
    ok(an == 'dgBanFade' and feel(pg)['one'] > 10, '動きを減らす：帯は うすく出るだけ・通り道は すぐ ぜんぶ（きらきらは またたかない）', an)
    ctx.close()
    for w, h in ((320, 568), (375, 667), (390, 844)):
        ctx, pg, errs = open_page(b, w=w, h=h)
        one_shot(pg)
        r = pg.evaluate('''(()=>{ const c=document.getElementById('dg-banner').getBoundingClientRect(), st=document.getElementById('stage').getBoundingClientRect();
          const m=document.getElementById('dg-banner-main').getBoundingClientRect();
          return { inside: c.top>=st.top && c.bottom<=st.bottom && m.left>=0 && m.right<=innerWidth,
            over: document.documentElement.scrollWidth<=innerWidth+0.5,
            stamp: !document.querySelector('.kyb-stamp') || document.querySelector('.kyb-stamp').classList.contains('kyb-hide') }; })()''')
        ok(r['inside'] and r['over'] and r['stamp'], '%dx%d：「一筆！」が 盤の中・はみ出さない・刻印は隠れている' % (w, h), r)
        pg.wait_for_function('__hip.screen()==="result"', timeout=8000)
        ok(not errs, '%dx%d：ページのエラー 0' % (w, h), errs)
        ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
