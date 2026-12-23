#!/usr/bin/env python3
"""ステージの 見直し（Fable）の確かめ：作り直した ステージ（HippariStages.REDO）と ★の とり直し。
・おてほんの 1発で ほんとうに クリア／まど 8マス以上・まどの中 55% 以上（せっけいでは 66% 以上）
・まっすぐ（かべ・箱・ぽよん台に 0〜1回 当たる だけ）で そろう 1発が 1マスも ない
・おてほんは 3回 以上 はね返り、道のりが 長い
・★：作り直した ステージの ★だけ しまって とり直し（1回だけ・ほかは そのまま・ひらいた ステージは とじない）・おしらせは 1回
使い方: python3 tests/test_stages_review.py"""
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


def open_page(b, seed_js=''):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true,dgTutDone:true})); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % seed_js)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load')
    pg.wait_for_timeout(400)
    return ctx, pg, errs


LAB = '''window.__lab = (function(){ const S=HippariSim, T=HippariStages, PB=S.Sim.prototype.bounce;
  function base(d){ const s=new S.Sim({seed:1, stage:d}); s.probe=true; s.ev={}; s._nb=0; s.bounce=function(h,e,a,b){ const r=PB.call(this,h,e,a,b); if(r>0) this._nb++; return r; }; return s; }
  // 1発：そろう までの はね返り（まとの 1回目は 数えない・ぽよん台は 数える）と 道のり。maxNb を こえたら やめる
  function shot(b, ang, pow, maxNb){ const c=b.clone(); c.probe=true; let pn=0, fell=false, len=0; c.ev={pad(){pn++;}, fall(){fell=true;}}; c.shoot(ang,pow);
    let n=0, k=c.k, px=k.x, py=k.y; while((k.moving||k.fall)&&n<2400){ c.step(1/240); n++; if(fell||k.fall) return null; len+=Math.hypot(k.x-px,k.y-py); px=k.x; py=k.y;
      const nb=c._nb+pn-c.targetsHit; if(maxNb!=null && nb>maxNb) return null; if(c.goalDone()) return {nb, len, t:n/240}; } return null; }
  return { base, shot,
    check(no){ const d=T.room(no-1), sol=d.solution, b=base(d), A=i=>i/720*2*Math.PI, r={no};
      const s=new S.Sim({seed:1, stage:T.room(no-1)}); s.shoot(sol[0], sol[1]); let n=0; while(!s.over && n<240*12){ s.step(1/240); n++; }
      r.clear = s.over==='clear' && s.totalShots===1;
      const sr=shot(b, sol[0], sol[1]); r.nb=sr?sr.nb:-1; r.len=sr?Math.round(sr.len):0;
      const i0=Math.round(sol[0]/(2*Math.PI)*720), j0=Math.round(sol[1]*20), seen={}, q=[[i0,j0]], cells=[]; seen[i0+','+j0]=1;
      while(q.length && cells.length<400){ const [a,p]=q.shift(); if(!shot(b, A(a), p/20)) continue; cells.push([a,p]);
        for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++){ const a2=(a+di+720)%720, p2=p+dj, k=a2+','+p2; if(p2<1||p2>20||seen[k]) continue; seen[k]=1; q.push([a2,p2]); } }
      r.win=cells.length; const R=S.rng(2026); let okc=0; if(cells.length) for(let k=0;k<200;k++){ const c=cells[Math.floor(R()*cells.length)]; if(shot(b, (c[0]+R()-0.5)/720*2*Math.PI, Math.min(1,(c[1]+R()-0.5)/20))) okc++; }
      r.inwin=Math.round(okc/2);
      let st=0; for(let i=0;i<720;i++) for(let j=1;j<=20;j++) if(shot(b, A(i), j/20, 1)) st++;
      r.straight=st; return r; } }; })();'''

ALL = "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:100},(_,i)=>[String(i+1),1+(i%3)]))));"

with sync_playwright() as p:
    b = p.chromium.launch()
    print('[作り直した ステージ：1発の 道・まど・まっすぐ なし]')
    ctx, pg, errs = open_page(b)
    redo = pg.evaluate('HippariStages.REDO')
    L = redo['list']
    ok(redo['v'] >= 1 and 10 <= len(L) <= 30 and all(31 <= n <= 100 for n in L), '作り直した ステージは 31〜100 の %d こ' % len(L), redo)
    ok(pg.evaluate('HippariSim.hashStr(JSON.stringify(HippariStages.list.slice(0,30)))') == 1146710434, 'ステージ 1〜30 は 前と まったく同じ')
    ok(pg.evaluate('HippariStages.COUNT') == 100 and pg.evaluate('[40,50,60,70,80,90,100].every(n=>/区切り|さいごの/.test(HippariStages.list[n-1].tip))'), '100 ステージ・区切り（40〜100）は そのまま 区切り')
    pg.evaluate(LAB)
    rows = []
    for no in L:
        r = pg.evaluate('__lab.check(%d)' % no); rows.append(r)
        good = r['clear'] and r['win'] >= 8 and r['inwin'] >= 55 and r['straight'] == 0 and r['nb'] >= 3 and r['len'] >= 800
        ok(good, 'ステージ%d：1発クリア・まど %d マス・まどの中 %d%%・まっすぐ %d マス・%d回 はね返る・道のり %d' % (no, r['win'], r['inwin'], r['straight'], r['nb'], r['len']), r)
    ok(not errs, 'ページのエラー 0', errs)
    ctx.close()

    print('[★の とり直し：作り直した ステージ だけ・1回だけ]')
    ctx, pg, errs = open_page(b, ALL + "localStorage.setItem('hippari.dg', JSON.stringify({acorns:77,best:{floor:12,score:3400},runs:5})); localStorage.setItem('hippari.best','9');")
    st = pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))")
    old = pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars.old1'))")
    ok(all(str(n) not in st for n in L) and len(st) == 100 - len(L), '作り直した %d ステージの ★だけ 消える（のこり %d）' % (len(L), len(st)), sorted(st.keys(), key=int))
    ok(all(st[str(n)] == 1 + ((n - 1) % 3) for n in range(1, 101) if n not in L), 'ほかの ステージの ★は そのまま')
    ok(old and all(old['stars'].get(str(n)) == 1 + ((n - 1) % 3) for n in L) and len(old['stars']) == len(L), '前の ★は hippari.stars.old1 に しまって ある', old)
    ok(pg.evaluate("localStorage.getItem('hippari.reach')") == '100' and pg.evaluate('Array.from({length:100},(_,i)=>__hip.unlocked(i+1)).every(Boolean)'), 'ひらいて いた ステージは ぜんぶ ひらいた まま（hippari.reach=100）')
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).acorns") == 77 and pg.evaluate("localStorage.getItem('hippari.best')") == '9' and pg.evaluate("Object.keys(localStorage).every(k=>k.indexOf('hippari.')===0)"), 'ダンジョン・エンドレスの 記録は そのまま・キーは hippari. だけ')
    pg.click('#btn-stage'); pg.wait_for_timeout(250)
    ok(pg.is_visible('#sel-news') and ('%dこ' % len(L)) in pg.inner_text('#sel-news-text'), 'ステージえらびに おしらせ（%d こ が 新しく なった）' % len(L), pg.inner_text('#sel-news-text'))
    first = L[0]
    ok(pg.evaluate("document.querySelector('#sel-grid button.next').dataset.n") == str(first) and pg.evaluate("[...document.querySelectorAll('#sel-grid button[data-new]')].map(b=>+b.dataset.n)") == [n for n in L if (first - 1) // 20 == (n - 1) // 20], '「つぎ」は 作り直した さいしょの ステージ（%d）・「新」の しるし' % first)
    r = pg.evaluate("(()=>{const n=document.getElementById('sel-news').getBoundingClientRect(), g=document.querySelector('#sel-grid button:last-child').getBoundingClientRect(); return [n.left>=0&&n.right<=innerWidth, g.bottom<=innerHeight, document.documentElement.scrollWidth<=innerWidth+0.5];})()")
    ok(all(r), 'おしらせが あっても 画面に おさまる（390×844）', r)
    pg.click('#sel-news-ok'); pg.wait_for_timeout(150)
    ok(not pg.is_visible('#sel-news') and pg.evaluate("localStorage.getItem('hippari.stagesNews')") is None, 'OK で おしらせは 消える')
    # 作り直した ステージを おてほんの 1発で クリア → ★が つく・「新」が 消える
    pg.evaluate('__hip.start("stage", %d)' % first); pg.wait_for_timeout(300)
    pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    pg.evaluate('(a)=>{__hip.sim().shoot(a[0], a[1]);}', pg.evaluate('HippariStages.list[%d].solution' % (first - 1)))
    pg.wait_for_function('__hip.screen()==="result"', timeout=20000); pg.wait_for_timeout(200)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['%d']" % first) == 3, 'ステージ%d を 1発で クリア → ★3 を 保存' % first)
    pg.reload(wait_until='load'); pg.wait_for_timeout(400)
    st2 = pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))")
    ok(st2.get(str(first)) == 3 and len(st2) == 100 - len(L) + 1 and pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars.old1')).stars['%d']" % first) == old['stars'][str(first)], 'もう一度 ひらいても とり直しは 1回だけ（とった ★は 消えない・しまった ★も そのまま）', st2.get(str(first)))
    pg.click('#btn-stage'); pg.wait_for_timeout(250)
    ok(not pg.is_visible('#sel-news') and pg.evaluate("!document.querySelector('#sel-grid button[data-n=\"%d\"]') || !document.querySelector('#sel-grid button[data-n=\"%d\"]').hasAttribute('data-new')" % (first, first)), 'おしらせは 1回だけ・クリアした ステージの「新」は 消える')
    ok(not errs, 'ページのエラー 0', errs)
    ctx.close()

    print('[はじめての 人・前の 版の 保存（作り直した ステージを まだ クリアして いない）]')
    ctx, pg, errs = open_page(b)
    ok(pg.evaluate("localStorage.getItem('hippari.stagesRev')") == str(redo['v']) and pg.evaluate("localStorage.getItem('hippari.stars.old1')") is None and pg.evaluate("localStorage.getItem('hippari.stagesNews')") is None, 'はじめての 人：しまう ものなし・おしらせ なし')
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(not pg.is_visible('#sel-news') and pg.locator('#sel-grid button[data-new]').count() == 0 and pg.evaluate("[...document.querySelectorAll('#sel-grid button')].filter(b=>b.classList.contains('lock')).length") == 19, 'おしらせ・「新」なし・ステージ1 だけ 遊べる')
    ctx.close()
    ctx, pg, errs = open_page(b, "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:30},(_,i)=>[String(i+1),2]))));")
    ok(pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('hippari.stars'))).length") == 30 and pg.evaluate("localStorage.getItem('hippari.stars.old1')") is None and 'つぎは 31' in pg.inner_text('#stage-sub') and not pg.evaluate('__hip.unlocked(32)'), '1〜30 クリアの 保存：なにも 変わらない（つぎは 31・32 は まだ）')
    ok(not errs, 'ページのエラー 0', errs)
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
