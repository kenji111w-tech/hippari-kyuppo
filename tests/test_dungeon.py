#!/usr/bin/env python3
"""ひっぱりキュッポ ダンジョン（v3・まとまり 1）の 確かめ（Playwright・chromium）。
使い方: python3 tests/test_dungeon.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/dgn-c1-room.png・dgn-c1-clear.png・dgn-c1-result.png（390x844）"""
import functools, http.server, json, os, pathlib, socketserver, subprocess, sys, tempfile, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots'
V22 = '5c8ce09'   # ステージ 100 の 版（v2.2）。ステージの 物理が これと 同じか くらべる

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
SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"

def open_page(b, w=390, h=844, dpr=1):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(SEEN)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(BASE, wait_until='load')
    pg.wait_for_timeout(500)
    return ctx, pg, errs

def screen(pg): return pg.evaluate('__hip.screen()')
def simv(pg, expr): return pg.evaluate('(()=>{const s=__hip.sim();return ' + expr + '})()')
def wpt(pg, x, y):
    box = pg.locator('#cv').bounding_box(); k = box['width'] / 360
    return box['x'] + x * k, box['y'] + y * k
# ページの中で 自由な へや（テキつき）を 作って 動かす
PRE = '''const S=HippariSim, D=HippariDungeon;
  const mk=(def,o)=>{ const s=new D.DSim(Object.assign({seed:1}, o||{})); s.load(Object.assign({goal:{}, limit:1e9, pad:[180,480], enemies:[], floor:1}, def)); return s; };
  const go=(s,T)=>{ let t=0; while((s.k.moving||s.k.fall)&&t<(T||12)){ s.step(1/240); t+=1/240; } return t; };
  const first=(s)=>{ const h0=s.enemies.map(e=>e.hp); let n=0; while(s.k.moving && n<240*12){ s.step(1/240); n++; const i=s.enemies.findIndex((e,j)=>e.hp!==h0[j]); if(i>=0) return h0[i]-s.enemies[i].hp; } return 0; };
  const turn=(s)=>{ let n=0; while(s.phase && n<240*3){ s.step(1/240); n++; } return n; };
'''
def run(pg, body, arg=None):
    return pg.evaluate('(__a)=>{' + PRE + body + '}', arg)

with sync_playwright() as p:
    b = p.chromium.launch()

    print('[タイトル：エンドレス → ダンジョン]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.best','12')")
    pg.reload(); pg.wait_for_timeout(500)
    t = pg.inner_text('#scr-title')
    ok(pg.is_visible('#btn-dungeon') and 'ダンジョン' in pg.inner_text('#btn-dungeon') and 'エンドレス' not in t and pg.locator('#btn-start').count() == 0,
       'タイトルに「ダンジョン」・「エンドレス」の ボタンは ない', t)
    ok(pg.is_visible('#btn-stage') and pg.is_visible('#btn-daily'), '「ステージ」「今日の1回」は そのまま（今日のダンジョンは まとまり 5）')
    ok('12' not in t and pg.evaluate("localStorage.getItem('hippari.best')") == '12', 'エンドレスの ベスト hippari.best は のこす・表示しない', t)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(250)
    ok(screen(pg) == 'dgn' and pg.is_visible('#btn-dgn-new') and not pg.is_visible('#btn-dgn-cont'), '「ダンジョン」→ 入口（はじめる・つづき なし）', screen(pg))
    pg.evaluate('window.__hipSeed=4242'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and simv(pg, 's.floor') == 1 and simv(pg, 's.hearts') == 5 and simv(pg, 's.alive().length') >= 2,
       '「はじめる」→ B1・ハート 5・テキ 2体 以上', simv(pg, '[s.floor, s.hearts, s.alive().length]'))
    ok(pg.inner_text('#dg-floor') == 'B1' and pg.locator('#dg-hearts svg').count() == 5 and pg.is_visible('#dg-bar') and not pg.is_visible('#goalbar') and not pg.is_visible('#btn-redo'),
       'バー：B1・ハート 5こ・テキ／どんぐり／ターン。お題の帯と「↻ やり直す」は 出ない')
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run')).floor") == 1, 'フロアの はじめで 自動セーブ（hippari.dg.run）')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[へや作り：たねで 決まる]')
    ctx, pg, errs = open_page(b)
    r = run(pg, '''const a=[], c=[]; for(let f=1; f<=30; f++){ a.push(JSON.stringify(D.genFloor(77,f))); c.push(JSON.stringify(D.genFloor(77,f))); }
      const other=JSON.stringify(D.genFloor(78,3)); const fl=(f)=>D.genFloor(77,f);
      let bad=[]; for(let f=1; f<=30; f++){ const d=fl(f), n=d.enemies.length; if(n<2||n>6) bad.push(['n',f,n]);
        for(const e of d.enemies){ if(Math.hypot(e[1]-180,e[2]-500)<120) bad.push(['pad',f]); }
        for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){ const p=d.enemies[i], q=d.enemies[j]; if(Math.hypot(p[1]-q[1],p[2]-q[2])<40+32) bad.push(['near',f]); } }
      return {same:a.join('|')===c.join('|'), diff:other!==a[2], f1:fl(1).enemies.map(e=>e[0]), f2:fl(2).enemies.map(e=>e[0]), f4:fl(4).enemies.map(e=>e[0]),
        g3:fl(3).pads.length, g6:fl(6).holes.length, g1:fl(1).pads.length+fl(1).holes.length+fl(1).breaks.length, bad, hp:[D.hpAt(2,1), D.hpAt(2,10), D.hpAt(3,20)]};''')
    ok(r['same'] and r['diff'], '同じ たね＋フロア なら 同じ へや・ちがう たねなら ちがう', r)
    ok(r['f1'] == ['pomu', 'pomu'] and 'toge' in r['f2'] and 'fuwa' in r['f4'], 'B1＝ポムリン 2体・B2 で トゲコロ・B4 で フワリ（出はじめは かならず 1体）', r)
    ok(r['g1'] == 0 and r['g3'] >= 1 and r['g6'] >= 1, 'しかけ：B1 なし・B3 ぽよん台・B6 あな', r)
    ok(not r['bad'], 'テキは 2〜6体・スタート台から 120 以上・たがいに はなれる（30 フロア）', r['bad'])
    ok(r['hp'] == [2, 3, 7], 'テキの HP は フロアで ふえる（×(1+0.07(f−1))）', r['hp'])
    r = run(pg, '''const a=new D.DSim({seed:99}); a.cleared=true; a.nextFloor(); a.cleared=true; a.nextFloor();
      const b=new D.DSim({seed:99, floor:3}); const R=S.rng(3); const c=new D.DSim({seed:99}); for(let i=0;i<3;i++){ c.shoot(R()*6.28, 1); go(c); turn(c); } c.cleared=true; c.nextFloor(); c.cleared=true; c.nextFloor();
      const sig=(s)=>JSON.stringify([s.def, s.enemies.map(e=>[e.t,e.x,e.y,e.hp])]); return [a.floor, sig(a)===sig(b), sig(c)===sig(b)];''')
    ok(r == [3, True, True], '打ち方が ちがっても 同じ たねの B3 の へや・テキの 並びは 同じ', r)
    r = run(pg, '''const one=()=>{ const s=new D.DSim({seed:2024}); const R=S.rng(8); const o=[];
        for(let i=0;i<12 && !s.over;i++){ if(s.cleared){ s.phase=null; s.nextFloor(); } s.shoot(R()*6.283, 0.4+R()*0.6); go(s); turn(s); o.push([s.floor,s.hearts,s.kills,s.acornTotal(),s.k.x.toFixed(5),s.enemies.map(e=>e.x+','+e.y+','+e.hp+','+e.cnt).join(';')]); }
        return JSON.stringify(o); }; return one()===one();''')
    ok(r, '同じ たね＋同じ 打ち方 なら 同じ 結果（フロア・ハート・どんぐり・テキの うごき）')
    ctx.close()

    print('[パワー＝はね返り・ダメージ]')
    ctx, pg, errs = open_page(b)
    r = run(pg, '''const s=mk({enemies:[['pomu',180,150,9]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.5); return [first(s), s.pw];''')
    ok(r == [1, 1], 'うちだしの パワーは 1 → まっすぐ 当てると 1 ダメ', r)
    r = run(pg, '''const s=mk({enemies:[['pomu',90,300,9]]}); s.k.x=180; s.k.y=300; s.shoot(0, 0.6); return first(s);''')
    ok(r == 2, 'かべで 1回 はね返ってから 当てると 2 ダメ（1＋1）', r)
    r = run(pg, '''const s=mk({blocks:[[300,200,20,200]], enemies:[['pomu',60,300,9]]}); s.k.x=180; s.k.y=300; s.shoot(0, 0.6); return first(s);''')
    ok(r == 2, '箱で はね返っても +1', r)
    r = run(pg, '''const s=mk({pads:[[290,300,16]], enemies:[['pomu',60,300,9]]}); s.k.x=180; s.k.y=300; s.shoot(0, 0.3); return first(s);''')
    ok(r == 3, 'ぽよん台は +2（1＋2＝3 ダメ）', r)
    r = run(pg, '''const s=mk({enemies:[['pomu',40,40,99]]}); s.k.x=180; s.k.y=300; s.shoot(0.37, 1); let mx=0, wallN=0; const ob=s.bounce;
      s.bounce=function(h,e,a,b){ const v=ob.call(this,h,e,a,b); if(v>40) wallN++; return v; }; while(s.k.moving){ s.step(1/240); mx=Math.max(mx,s.pw); } return [mx, wallN, D.PW_CAP];''')
    ok(r[0] == 5 and r[1] >= 5, 'パワーの 上限は 5（はね返り %d 回でも 5）' % r[1], r)
    r = run(pg, '''const s=mk({enemies:[['pomu',180,260,9],['pomu',180,120,9]]}); s.k.x=180; s.k.y=400; s.pw=4; s.k.moving=true; s.k.ft=0.1; s.k.vx=0; s.k.vy=-900;
      while(s.k.moving && s.enemies[0].hp===9) s.step(1/240); return [s.enemies[0].hp, s.pw];''')
    ok(r == [5, 4], 'テキに 当たっても パワーは へらない（4 ダメ・パワー 4 のまま）', r)
    r = run(pg, '''const s=mk({enemies:[['pomu',180,269,9]]}); s.k.x=180; s.k.y=300; s.k.moving=true; s.k.ft=0.1; s.k.vx=0; s.k.vy=-100;
      for(let i=0;i<120 && s.k.moving;i++) s.step(1/240); const slow=[s.enemies[0].hp, s.popups.some(p=>p.text==='…')];
      const s2=mk({enemies:[['pomu',180,269,9]]}); s2.k.x=180; s2.k.y=300; s2.k.moving=true; s2.k.ft=0.1; s2.k.vx=0; s2.k.vy=-150;
      for(let i=0;i<120 && s2.k.moving;i++) s2.step(1/240); return slow.concat([s2.enemies[0].hp, D.HIT_V]);''')
    ok(r == [9, True, 8, 120], 'ぶつかる 速さ 120 未満は 0 ダメ（「…」）・150 なら 当たる', r)
    r = run(pg, '''const s=mk({enemies:[['pomu',180,150,1],['pomu',180,60,1]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.7); let minY=999, cl=null;
      while(s.k.moving){ s.step(1/240); minY=Math.min(minY,s.k.y); if(cl==null && s.cleared) cl=s.k.moving; } return [s.enemies.every(e=>e.dead), minY<150, s.kills, cl, s.drops.length];''')
    ok(r == [True, True, 2, True, 2], 'たおした テキは その場で きえ（キュッポは つきぬける）・飛行中でも ぜんぶ たおすと クリア・どんぐりを 落とす', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[テキの番：カウント・こうげきの はんい]')
    ctx, pg, errs = open_page(b)
    r = run(pg, '''const s=mk({enemies:[['pomu',180,300,9],['toge',60,60,9],['fuwa',300,60,9]]}); const c0=s.enemies.map(e=>e.cnt);
      s.k.x=180; s.k.y=470; s.shoot(-Math.PI/2, 0.02); go(s); const ph=!!s.phase, can=s.canShoot(); turn(s); return [c0, s.enemies.map(e=>e.cnt), ph, can, s.canShoot(), s.turn, s.hearts];''')
    ok(r[0] == [3, 2, 3] and r[1] == [2, 1, 2] and r[2] and not r[3] and r[4] and r[5] == 1 and r[6] == 5,
       'キュッポが 止まると テキの番 → カウントが ぜんいん 1 へる（その間は 打てない）', r)
    r = run(pg, '''const a=mk({enemies:[['pomu',180,300,9]]}); a.enemies[0].cnt=1; a.k.x=180; a.k.y=360; a.enemyTurn();
      const b=mk({enemies:[['pomu',180,300,9]]}); b.enemies[0].cnt=1; b.k.x=180; b.k.y=390; b.enemyTurn();
      return [a.hearts, a.enemies[0].cnt, b.hearts, b.enemies[0].cnt, b.inZone(b.enemies[0],180,379), b.inZone(b.enemies[0],180,381)];''')
    ok(r == [4, 3, 5, 3, True, False], 'ポムリン：カウント 0 で こうげき → はんい（半径 80）の 中なら ハート −1、外なら へらない・カウントは もとに もどる', r)
    r = run(pg, '''const s=mk({enemies:[['fuwa',60,60,9]]}); s.enemies[0].cnt=1; s.k.x=330; s.k.y=520; s.enemyTurn(); return [s.hearts, s.enemies[0].cnt];''')
    ok(r == [4, 3], 'フワリの たまは どこに いても 当たる', r)
    r = run(pg, '''const s=mk({enemies:[['toge',180,150,9]]}); s.k.x=180; s.k.y=450; const d0=Math.hypot(s.enemies[0].x-180, s.enemies[0].y-450); s.enemyTurn();
      const d1=Math.hypot(s.enemies[0].x-180, s.enemies[0].y-450); s.enemyTurn(); return [Math.round(d0-d1), s.hearts, s.enemies[0].cnt];''')
    ok(r[0] == 40 and r[1] == 5, 'トゲコロは 毎ターン 40 ちかづく（はんい 50 の 外なら 当たらない）', r)
    r = run(pg, '''const s=mk({blocks:[[150,200,60,18]], enemies:[['toge',180,160,9]]}); s.k.x=180; s.k.y=450; s.enemyTurn(); return [s.enemies[0].x, s.enemies[0].y];''')
    ok(r == [180, 160], 'トゲコロは 箱が あると 動かない', r)
    r = run(pg, '''const s=mk({enemies:[['fuwa',60,60,9]]}); s.k.x=180; s.k.y=450; s.enemyTurn(); const pre=[s.enemies[0].wx, s.enemies[0].wy]; s.enemyTurn(); return [pre, [s.enemies[0].x, s.enemies[0].y]];''')
    ok(r[0][0] is not None and r[0] == r[1], 'フワリは 2ターンごとに ワープ（ワープ先は 1ターン前に 予告）', r)
    r = run(pg, '''const s=mk({holes:[[180,300,24]], enemies:[['pomu',60,60,9]]}); s.shoot(-Math.PI/2, 0.8); go(s); return [s.hearts, s.k.x, s.k.y, !!s.phase];''')
    ok(r == [4, 180, 480, True], 'あなに 落ちると ハート −1・スタート台へ・テキの番', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[画面：はんいの 表示・クリア → つぎの フロア・セーブ]')
    ctx, pg, errs = open_page(b, dpr=2)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150)
    pg.evaluate('window.__hipSeed=31337'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(1700)
    # B1 を 見やすく：1体 カウント 1（赤い しまもよう）
    pg.evaluate('(()=>{const s=__hip.sim(); s.enemies[0].cnt=1;})()')
    ex, ey = simv(pg, '[s.enemies[1].x, s.enemies[1].y]')
    # 長おしで 説明
    sx, sy = wpt(pg, ex, ey)
    pg.mouse.move(sx, sy); pg.mouse.down(); pg.wait_for_timeout(550)
    tp = pg.evaluate('(()=>{const t=__hip.tip(); return t && t.t})()')
    pg.mouse.up(); pg.wait_for_timeout(60)
    ok(tp == 'pomu' and simv(pg, 's.totalShots') == 0, 'テキを 長おし → 名前・HP・こうげきの ふきだし（打たない）', tp)
    # ねらいの 絵（ぼかした ゴム）で 写真
    sx, sy = wpt(pg, 180, 470); ex2, ey2 = wpt(pg, 200, 560)
    pg.mouse.move(sx, sy); pg.mouse.down(); pg.mouse.move(ex2, ey2, steps=5); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'dgn-c1-room.png'))
    pg.mouse.move(sx, sy + 4); pg.mouse.up(); pg.wait_for_timeout(50)   # 短いので 取り消し
    ok(simv(pg, 's.totalShots') == 0, 'ずらしが 短いと 取り消し')
    # 1発 → はやおくり
    pg.evaluate('(()=>{const s=__hip.sim(); s.enemies.forEach(e=>{e.hp=1;}); s.k.x=180; s.k.y=480;})()')
    pg.evaluate('(()=>{const s=__hip.sim(); s.shoot(-1.2, 1);})()'); pg.wait_for_timeout(80)
    sx, sy = wpt(pg, 60, 520); pg.mouse.click(sx, sy); pg.wait_for_timeout(50)
    ok(pg.evaluate('__hip.fast()') and simv(pg, 's.totalShots') == 1, '飛んでいる 間に タップ → はやおくり（打った 数は ふえない）')
    pg.wait_for_function('!__hip.sim().k.moving && !__hip.sim().phase', timeout=12000)
    # ぜんぶ たおす（テストの 手）
    pg.evaluate('(()=>{const s=__hip.sim(); s.enemies.forEach(e=>{ if(!e.dead) s.damage(e, 99); });})()')
    ok(simv(pg, 's.cleared'), 'テキが いなくなると クリア')
    pg.evaluate('(()=>{const s=__hip.sim(); s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1;})()')   # 止まったときに クリアの 演出
    pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000)
    ac = simv(pg, 's.acornTotal()')
    ok('B1 クリア' in pg.inner_text('#dg-veil') and ac >= 3, 'クリアの まく「B1 クリア」・どんぐり（テキ＋フロア）', [pg.inner_text('#dg-veil'), ac])
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(SHOTS / 'dgn-c1-clear.png'))
    sig2 = pg.evaluate('JSON.stringify(HippariDungeon.genFloor(31337,2).enemies)')
    pg.click('#btn-dg-next'); pg.wait_for_timeout(200)
    st = simv(pg, '({f:s.floor, h:s.hearts, e:JSON.stringify(s.def.enemies), a:s.acornTotal(), c:s.cleared, can:s.canShoot()})')
    ok(st['f'] == 2 and st['e'] == sig2 and st['a'] == ac and not st['c'] and st['can'] and pg.inner_text('#dg-floor') == 'B2' and not pg.is_visible('#dg-veil'),
       '「B2 へ すすむ」→ B2（へやは たね どおり・どんぐりは そのまま）', st)
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run'))")
    ok(sv['floor'] == 2 and sv['seed'] == 31337 and sv['hearts'] == st['h'], 'B2 の はじめで 自動セーブ', sv)
    # 1発 打ってから とじる → つづきから は B2 の はじめ
    pg.evaluate('(()=>{const s=__hip.sim(); s.hearts=3; s.shoot(-1.0, 0.8);})()'); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(500)
    ok('つづき B2' in pg.inner_text('#btn-dungeon'), 'とじて 開くと タイトルに「つづき B2」', pg.inner_text('#btn-dungeon'))
    pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
    ok(pg.is_visible('#btn-dgn-cont') and 'B2' in pg.inner_text('#btn-dgn-cont'), '入口に「つづきから B2」', pg.inner_text('#btn-dgn-cont'))
    pg.click('#btn-dgn-cont'); pg.wait_for_timeout(300)
    st2 = simv(pg, '({f:s.floor, h:s.hearts, e:JSON.stringify(s.def.enemies), a:s.acornTotal(), n:s.totalShots})')
    ok(st2['f'] == 2 and st2['e'] == sig2 and st2['h'] == st['h'] and st2['a'] == ac and st2['n'] == 0, 'つづきから：同じ B2 の はじめから（ハート・どんぐりも セーブの まま）', st2)
    ok(not errs, 'エラー 0', errs)

    print('[ハート 0 → 結果・どんぐりを もちかえる]')
    pg.evaluate("localStorage.setItem('hippari.dg', JSON.stringify({acorns:10, best:{floor:0,score:0}, runs:1}))")
    pg.evaluate('(()=>{const s=__hip.sim(); s.hearts=1; s.enemies.forEach(e=>{ if(!e.dead) e.cnt=1; }); const e=s.alive()[0]; s.k.x=e.x; s.k.y=Math.min(530, e.y+40); s.enemies.forEach(q=>{ if(q!==e) q.cnt=5; }); s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1;})()')
    pg.wait_for_function("__hip.screen()==='dres'", timeout=5000)
    r = pg.evaluate("({m:JSON.parse(localStorage.getItem('hippari.dg')), run:localStorage.getItem('hippari.dg.run'), res:__hip.result()})")
    ok(r['res']['why'] == 'dead' and r['res']['floor'] == 2 and r['run'] is None, 'ハート 0 → 結果（B2 で ハートが なくなった）・つづきの セーブは きえる', r)
    ok(r['m']['acorns'] == 10 + r['res']['got'] and r['res']['got'] >= 3 and r['m']['best']['floor'] == 2, 'どんぐりが もちものに 足される・ベスト B2', r['m'])
    txt = pg.inner_text('#scr-dres')
    ok('ハートが なくなった' in txt and 'もちもの' in txt and pg.is_visible('#btn-dres-retry'), '結果：とどいた フロア・ランク・どんぐり・もう一回', txt)
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(SHOTS / 'dgn-c1-result.png'))
    pg.reload(); pg.wait_for_timeout(400)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).acorns") == r['m']['acorns'] and 'ベスト B2' in pg.inner_text('#btn-dungeon'), '開き直しても どんぐり・ベストが のこる', pg.inner_text('#btn-dungeon'))
    ok(not errs, 'エラー 0', errs)

    print('[やめる → 結果]')
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    pg.evaluate('(()=>{const s=__hip.sim(); s.damage(s.enemies[0], 99);})()')
    before = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).acorns")
    pg.click('#btn-quit'); pg.wait_for_timeout(100)
    ok(pg.is_visible('#quit-modal') and 'もちかえれる' in pg.inner_text('#quit-text'), '「✕ やめる」→ たしかめ（どんぐりは もちかえれる）', pg.inner_text('#quit-text'))
    pg.click('#quit-yes'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'dres' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).acorns") == before + pg.evaluate('__hip.result().got') and 'おわりに' in pg.inner_text('#dres-reason'),
       '「はい」→ 結果（どんぐりは のこる）', pg.inner_text('#dres-reason'))
    pg.click('#btn-dres-retry'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play' and simv(pg, 's.floor') == 1, '「もう一回」→ あたらしく B1')
    pg.click('#btn-quit'); pg.click('#quit-yes'); pg.wait_for_timeout(150); pg.click('#btn-dres-title'); pg.wait_for_timeout(150)
    ok(screen(pg) == 'title', '「タイトルへ」')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[ステージは かわらない]')
    with tempfile.TemporaryDirectory() as td:
        old = pathlib.Path(td) / 'sim_v22.js'
        old.write_text(subprocess.run(['git', 'show', V22 + ':js/sim.js'], cwd=REPO, capture_output=True, text=True, check=True).stdout)
        js = r'''
const vm=require('vm'), fs=require('fs'), path=require('path'), R=process.argv[2], OLD=process.argv[3];
function load(simPath){ const c={Math, JSON, Object, Array}; c.window=c; vm.createContext(c);
  for(const f of ['js/art.js', simPath, 'js/stages.js', 'js/stages2.js']) vm.runInContext(fs.readFileSync(path.isAbsolute(f)?f:path.join(R,f),'utf8'), c);
  return c.window; }
function play(w){ const S=w.HippariSim, T=w.HippariStages, out=[];
  for(let n=0;n<T.COUNT;n++){ const s=new S.Sim({seed:n+1, stage:T.room(n)}); const rnd=S.rng(n+7);
    for(let i=0;i<4 && !s.over;i++){ const g=s.predict(rnd()*6.283, rnd()); s.shoot(rnd()*6.283, 0.3+rnd()*0.7); let k=0; while((s.k.moving||s.k.fall)&&k<240*10){ s.step(1/240); k++; } out.push(s.k.x.toFixed(6)+','+s.k.y.toFixed(6)+','+s.score+','+(g.hit?g.hit.x.toFixed(4):'-')); } }
  return [T.COUNT, JSON.stringify(T.list).length, out.join('|')]; }
const a=play(load(OLD)), b=play(load('js/sim.js'));
console.log(JSON.stringify({count:b[0], same:a[2]===b[2], data:a[1]===b[1]}));
'''
        jf = pathlib.Path(td) / 'cmp.js'; jf.write_text(js)
        out = subprocess.run(['node', str(jf), str(REPO), str(old)], capture_output=True, text=True)
        try: r = json.loads(out.stdout.strip().splitlines()[-1])
        except Exception: r = {'err': out.stderr[-400:]}
    ok(r.get('count') == 100 and r.get('same') and r.get('data'), 'ステージ 1〜100：v2.2 と 同じ 物理・同じ 結果（400発・ガイドも）', r)
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify({1:3,2:2}))")
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play' and pg.is_visible('#goalbar') and not pg.is_visible('#dg-bar') and not pg.is_visible('#dg-hearts') and pg.is_visible('#btn-redo') and pg.is_visible('#score')
       and not pg.evaluate("document.getElementById('scr-play').classList.contains('dg')"), 'ステージ：お題の帯・点・やり直す（ダンジョンの バーは 出ない）')
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['1']") == 3, 'ステージの ★の 記録は そのまま')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[画面の大きさ]')
    for (w, h) in [(320, 568), (375, 667), (390, 844)]:
        tag = '%dx%d' % (w, h)
        ctx, pg, errs = open_page(b, w=w, h=h)
        bb = pg.locator('#btn-dungeon').bounding_box()
        ok(bb and bb['y'] + bb['height'] <= h, tag + ' 「ダンジョン」が 最初の画面に 入る', bb)
        pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
        nb = pg.locator('#btn-dgn-new').bounding_box()
        ok(nb['y'] + nb['height'] <= h, tag + ' 入口の「はじめる」が 画面に 入る', nb)
        pg.click('#btn-dgn-new'); pg.wait_for_timeout(250)
        hb = pg.evaluate("[...document.querySelectorAll('.hud > *')].filter(e=>!e.hidden && e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(); return [r.left, r.right];})")
        ok(all(hb[i][1] <= hb[i + 1][0] + 0.5 for i in range(len(hb) - 1)) and hb[-1][1] <= w + 0.5, tag + ' 上の列（やめる・B1・ハート・音）が 重ならない', hb)
        ok(pg.evaluate("document.getElementById('dg-bar').scrollWidth <= document.getElementById('dg-bar').clientWidth + 1"), tag + ' 2行目の バーが はみ出さない')
        cvb = pg.locator('#cv').bounding_box()
        ok(cvb['y'] + cvb['height'] <= h + 0.5 and cvb['x'] + cvb['width'] <= w + 0.5, tag + ' へやが 画面に 入る', cvb)
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()

    b.close()

print('\nぜんぶ OK（NG 0）' if not fails else '\nNG %d 件:\n  ' % len(fails) + '\n  '.join(fails))
sys.exit(1 if fails else 0)
