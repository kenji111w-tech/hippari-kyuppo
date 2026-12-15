#!/usr/bin/env python3
"""ひっぱりキュッポ ダンジョン（v3・まとまり 1）の 確かめ（Playwright・chromium）。
使い方: python3 tests/test_dungeon.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/dgn-c1-room.png・dgn-c1-clear.png・dgn-c1-result.png・dgn-c2-enemies.png・dgn-c2-tip.png・dgn-c2-room.png・dgn-c3-cards.png・dgn-c3-bar.png・dgn-c3-list.png・dgn-c4-intro.png・dgn-c4-boss.png・dgn-c4-down.png・dgn-c4-rest.png・dgn-c4-treasure.png・dgn-c5-title.png・dgn-c5-result.png・dgn-c5-card.png（390x844）・dgn-c6-*.png（音・演出・遊び方・3サイズ）"""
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
SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true,dgTutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"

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
    ok(pg.is_visible('#btn-stage') and pg.is_visible('#btn-daily') and '今日のダンジョン' in pg.inner_text('#btn-daily') and '今日の1回' not in t, '「ステージ」・「今日の1回」→「今日のダンジョン」')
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
      let bad=[]; for(let f=1; f<=30; f++){ const d=fl(f), n=d.enemies.length; if(d.kind==='rest'){ if(n) bad.push(['rest',f,n]); continue; } if(n<2||n>6) bad.push(['n',f,n]);
        for(const e of d.enemies){ if(Math.hypot(e[1]-180,e[2]-500)<120) bad.push(['pad',f]); }
        for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){ const p=d.enemies[i], q=d.enemies[j]; if(Math.hypot(p[1]-q[1],p[2]-q[2])<40+32) bad.push(['near',f]); } }
      return {same:a.join('|')===c.join('|'), diff:other!==a[2], f1:fl(1).enemies.map(e=>e[0]), f2:fl(2).enemies.map(e=>e[0]), f4:fl(4).enemies.map(e=>e[0]),
        g3:fl(3).pads.length, g6:fl(6).holes.length, g1:fl(1).pads.length+fl(1).holes.length+fl(1).breaks.length, bad, hp:[D.hpAt(2,1), D.hpAt(2,10), D.hpAt(3,20)]};''')
    ok(r['same'] and r['diff'], '同じ たね＋フロア なら 同じ へや・ちがう たねなら ちがう', r)
    ok(r['f1'] == ['pomu', 'pomu', 'pomu'] and 'toge' in r['f2'] and 'fuwa' in r['f4'], 'B1＝ポムリン 3体（予算 3・まとまり 7）・B2 で トゲコロ・B4 で フワリ（出はじめは かならず 1体）', r)
    ok(r['g1'] == 0 and r['g3'] >= 1 and r['g6'] >= 1, 'しかけ：B1 なし・B3 ぽよん台・B6 あな', r)
    ok(not r['bad'], 'テキは 2〜6体（やすみ部屋は 0）・スタート台から 120 以上・たがいに はなれる（30 フロア）', r['bad'])
    ok(r['hp'] == [2, 4, 10], 'テキの HP は フロアで ふえる（×(1+0.12(f−1))・まとまり 7）', r['hp'])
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
    pg.wait_for_function("!__hip.sim().k.moving && (!__hip.sim().phase || __hip.sim().phase.kind==='clear')", timeout=12000)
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
    ok(pg.locator('#dg-cards .pcard').count() == 3 and not pg.is_visible('#btn-dg-next'), 'クリアの まくに ちから カード 3まい（「つぎへ」だけの ボタンは ない）')
    pg.locator('#dg-cards .pcard').nth(0).click(); pg.locator('#dg-cards .pcard').nth(0).click(); pg.wait_for_timeout(200)
    st = simv(pg, '({f:s.floor, h:s.hearts, e:JSON.stringify(s.def.enemies), a:s.acornTotal(), c:s.cleared, can:s.canShoot()})')
    ok(st['f'] == 2 and st['e'] == sig2 and st['a'] == ac and not st['c'] and st['can'] and pg.inner_text('#dg-floor') == 'B2' and not pg.is_visible('#dg-veil'),
       'カードを えらぶ → B2（へやは たね どおり・どんぐりは そのまま）', st)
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

    print('[まとまり 2：ポンポコ（ばくはつ・れんさ）]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const a=mk({enemies:[['ponpo',180,300,1,0],['pomu',40,40,9,0]]}); a.enemies[0].cnt=1; a.k.x=180; a.k.y=365; a.enemyTurn();
      const b=mk({enemies:[['ponpo',180,300,1,0],['pomu',40,40,9,0]]}); b.enemies[0].cnt=1; b.k.x=180; b.k.y=375; b.enemyTurn();
      return [D.ETYPES.ponpo.zone, a.hearts, a.enemies[0].dead, a.kills, a.drops.length, b.hearts, b.enemies[0].dead];""")
    ok(r == [70, 4, True, 0, 0, 5, True], 'ポンポコ：カウント 0 で じばく（半径 70 の 中なら ハート −1・外なら セーフ）・きえる（たおした 数・どんぐりに ならない）', r)
    r = run(pg, """const s=mk({enemies:[['ponpo',180,200,1,0],['pomu',235,200,9,0],['ponpo',125,200,1,0],['pomu',70,200,9,0],['pomu',180,300,9,0]]});
      s.damage(s.enemies[0], 1); return [s.enemies.map(e=>e.hp), s.enemies.map(e=>e.dead), s.kills];""")
    ok(r == [[0, 7, 0, 7, 9], [True, False, True, False, False], 2], 'ポンポコを たおすと 半径 70 の テキに 2ダメ・となりの ポンポコも ばくはつ（れんさ）・とおくは そのまま', r)
    r = run(pg, """const s=mk({enemies:[['ponpo',180,250,1,0],['pomu',60,60,9,0]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.6); go(s); return [s.enemies[0].dead, s.kills, s.drops.length>=1];""")
    ok(r == [True, 1, True], 'ポンポコに 当てて たおす → たおした 数・どんぐり', r)
    r = run(pg, """const s=mk({enemies:[['ponpo',180,300,1,0]]}); s.enemies[0].cnt=1; s.k.x=40; s.k.y=470; let fc=0; s.ev={floorClear:()=>fc++};
      s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1; let n=0; while(n<240*3){ s.step(1/240); n++; } return [s.cleared, fc, s.hearts, s.phase&&s.phase.kind];""")
    ok(r == [True, 1, 5, 'clear'], 'さいごの 1体が じばくしても クリア → クリアの まく', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 2：カチカチ（たて・ビーム）]')
    ctx, pg, errs = open_page(b)
    hit = """const hitK=(face, ang)=>{ const s=mk({enemies:[['kachi',180,240,9,0,face]]}); s.k.x=180+Math.cos(ang+Math.PI)*120; s.k.y=240+Math.sin(ang+Math.PI)*120;
        s.shoot(ang, 0.5); let n=0; while(s.k.moving && n<2400 && s.enemies[0].lastHit<0){ s.step(1/240); n++; } return [9-s.enemies[0].hp, s.popups.some(p=>p.text==='カキン')]; };"""
    r = run(pg, hit + """return [hitK(Math.PI/2, -Math.PI/2), hitK(Math.PI/2+0.9, -Math.PI/2), hitK(-Math.PI/2, -Math.PI/2), hitK(0, -Math.PI/2), hitK(Math.PI/2+1.2, -Math.PI/2)];""")
    ok(r[0] == [0, True] and r[1] == [0, True], 'カチカチ：前（たての 向き ±60°）から 当てると 0ダメ「カキン」', r)
    ok(r[2] == [1, False] and r[3] == [1, False] and r[4] == [1, False], 'よこ・うしろ（±60° の 外）からは ふつうに ダメージ', r)
    r = run(pg, """const z=(kx,ky,face)=>{ const s=mk({enemies:[['kachi',180,200,9,0,face]]}); s.enemies[0].cnt=1; s.k.x=kx; s.k.y=ky; s.enemyTurn(); return 5-s.hearts; };
      return [z(195,500,Math.PI/2), z(205,500,Math.PI/2), z(180,100,Math.PI/2), z(330,205,0), z(30,205,0), D.ETYPES.kachi.cnt];""")
    ok(r == [1, 0, 0, 1, 0, 4], 'ビーム：向いている ほうへ はば 40・へやの はしまで（うしろ・はばの 外は セーフ）・カウント 4', r)
    r = run(pg, """const s=mk({enemies:[['kachi',180,200,9,0,0]]}); s.k.x=180; s.k.y=470; s.enemyTurn(); const f1=s.enemies[0].face; s.enemyTurn(); const f2=s.enemies[0].face; s.k.x=40; s.k.y=200; s.enemyTurn(); const f3=s.enemies[0].face; s.enemyTurn(); return [f1, f2, f3, s.enemies[0].face];""")
    ok(r[0] == 0 and abs(r[1] - 1.57) < 0.02 and r[2] == r[1] and abs(abs(r[3]) - 3.14) < 0.02, '2ターンごとに キュッポの ほうを 向く', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 2：スモリン（ポムリンを 出す）・ハネカエル（はじく・助ける）]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const s=mk({enemies:[['sumo',180,200,9,0]]}); s.k.x=180; s.k.y=470; const o=[]; for(let i=0;i<3;i++){ s.enemyTurn(); o.push([s.enemies[0].cnt, s.enemies[0].sx!=null, s.enemies.length]); }
      const p=s.enemies[1]; return [o, p && p.t, p && Math.round(Math.hypot(p.x-180,p.y-200)), p && p.hp, s.hearts];""")
    ok(r[0] == [[2, False, 1], [1, True, 1], [3, False, 2]] and r[1] == 'pomu' and r[2] <= 50 and r[4] == 5,
       'スモリン：カウント 1 で 出る 場所を 予告 → 0 で となりに ポムリン（こうげきは しない）', r)
    r = run(pg, """const E=[['sumo',180,200,9,0],['pomu',60,60,9,0],['pomu',300,60,9,0],['pomu',60,330,9,0],['pomu',300,330,9,0],['pomu',180,60,9,0]];
      const s=mk({enemies:E}); s.enemies[0].cnt=1; s.k.x=180; s.k.y=470; s.enemyTurn(); return [s.enemies.length, s.popups.some(p=>p.text==='まんいん')];""")
    ok(r == [6, True], 'へやの テキが 6体なら 出さない', r)
    r = run(pg, """const s=mk({enemies:[['mirror',180,250,9,0]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.25); const v0=Math.hypot(s.k.vx,s.k.vy); let n=0;
      while(s.k.moving && s.enemies[0].lastHit<0 && n<2400){ s.step(1/240); n++; } return [9-s.enemies[0].hp, s.pw, Math.round(Math.hypot(s.k.vx,s.k.vy)), Math.round(v0), s.k.vy>0];""")
    ok(r[0] == 1 and r[1] == 2 and r[2] >= 560 and r[4], 'ハネカエル：当たると ぽよん台の ように はじく（速さ 560 以上）・パワー +1・ダメージも 入る', r)
    r = run(pg, """const s=mk({enemies:[['mirror',180,250,9,0],['pomu',180,160,9,0]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.3); const h=first(s); return [h, s.pw];""")
    ok(r[0] == 1 and r[1] >= 2, 'ハネカエルで はじいた パワーを 利用できる（つぎの テキに パワー 2 以上）', r)
    r = run(pg, """const s=mk({enemies:[['mirror',180,200,9,0],['pomu',260,200,9,0],['kachi',180,110,9,0,0],['pomu',40,480,9,0]]}); s.k.x=330; s.k.y=470; const c0=s.enemies.map(e=>e.cnt);
      s.enemyTurn(); const c1=s.enemies.map(e=>e.cnt); s.enemyTurn(); return [c0, c1, s.enemies.map(e=>e.cnt), s.hearts, D.ETYPES.mirror.help];""")
    ok(r[0] == [2, 3, 4, 3] and r[1] == [1, 2, 3, 2] and r[2] == [2, 2, 3, 1] and r[3] == 5,
       'ハネカエル：2ターンごとに まわり（半径 100）の テキの カウント +1・とおくの テキは そのまま・こうげき しない', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 2：つよい テキ・わく 16・1発で とどく]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const o={early:0, rooms:0, strongRooms:0, multi:0, hpBad:[], pad:[], frames:{}, rep:[], blocks:[], reach:0, n:0, types:{}};
      for(let sd=1; sd<=8; sd++){ for(let f=1; f<=30; f++){ const d=D.genFloor(sd*131, f); o.n++; if(d.reach) o.reach++; if(d.kind==='rest'||d.kind==='boss') continue;
        const st=d.enemies.filter(e=>e[4]); if(st.length && f<9) o.early++; if(f>=9){ o.rooms++; if(st.length) o.strongRooms++; } if(st.length>1) o.multi++;
        st.forEach(e=>{ if(e[3]!==D.hpAt(D.ETYPES[e[0]].hp,f)*2) o.hpBad.push([f,e]); });
        d.enemies.forEach(e=>{ o.types[e[0]]=(o.types[e[0]]||0)+1; });
        const cov=d.enemies.filter(e=>{ const z=D.ETYPES[e[0]].zone; if(typeof z==='number') return Math.hypot(e[1]-180,e[2]-500)<=z;
          if(z==='beam'){ const dx=180-e[1], dy=500-e[2], c=Math.cos(e[5]), s=Math.sin(e[5]); return dx*c+dy*s>=0 && Math.abs(-dx*s+dy*c)<=20; } return false; }).length; if(cov>1) o.pad.push([sd,f,cov]);
        o.frames[d.frame]=(o.frames[d.frame]||0)+1;
        if(f>2){ const p1=D.frameOf(sd*131,f-1), p2=D.frameOf(sd*131,f-2); if(d.frame===p1||d.frame===p2) o.rep.push([sd,f]); }
        const fw=D.FRAMES[d.frame].walls; if(!fw.every(w=>d.blocks.some(b=>b.join()===w.join()))) o.blocks.push([sd,f]); } }
      return o;""")
    ok(r['early'] == 0 and r['multi'] == 0 and 0.18 <= r['strongRooms'] / r['rooms'] <= 0.45 and not r['hpBad'],
       'つよい テキ：F9 から・1へやに 1体 まで・だいたい 30%%（%d/%d）・HP ×2' % (r['strongRooms'], r['rooms']), {k: r[k] for k in ('early', 'multi', 'strongRooms', 'rooms', 'hpBad')})
    ok(set(r['types']) == {'pomu', 'toge', 'ponpo', 'fuwa', 'kachi', 'sumo', 'mirror'}, 'へやに 7しゅの テキが 出る', r['types'])
    ok(len(r['frames']) == 16 and not r['rep'] and not r['blocks'], 'わく 16 こ ぜんぶ 出る・同じ わくは 3フロア つづけて 出ない・わくの かべは へやに 入る', [r['frames'], r['rep'][:5], r['blocks'][:5]])
    ok(not r['pad'], 'こうげき はんいが スタート台に かかる テキは 1体まで', r['pad'][:5])
    ok(r['reach'] == r['n'], '1発で とどく：どの へやも ぜんぶの テキに 1発で とどく（%d/%d へや）' % (r['reach'], r['n']))
    r = run(pg, """const F=D.FRAMES, bad=[]; F.forEach((fr,i)=>{ fr.walls.concat(fr.boxes).forEach(q=>{ if(q[0]<12||q[1]<12||q[0]+q[2]>348||q[1]+q[3]>548) bad.push([i,'out']);
        const cx=Math.max(q[0],Math.min(180,q[0]+q[2])), cy=Math.max(q[1],Math.min(500,q[1]+q[3])); if(Math.hypot(180-cx,500-cy)<120) bad.push([i,'pad']); }); });
      return [F.length, F.filter(f=>f.from<=1).length, bad];""")
    ok(r[0] == 16 and r[1] >= 3 and not r[2], 'わく 16（はじめは かんたんな わく）・かべは スタート台から はなれる', r)
    r = run(pg, """const d=D.genFloor(5,12); const t0=performance.now(); const a=D.reachable(d); const ms=performance.now()-t0;
      const box={goal:{}, limit:1e9, pad:[180,500], floor:1, blocks:[[130,150,100,18],[130,232,100,18],[130,150,18,100],[212,150,18,100]], enemies:[['pomu',180,200,2,0],['pomu',60,300,2,0]]};
      const b=D.reachable(box); return [a.all, b.all, !!b.got[1], !!b.got[0], Math.round(ms)];""")
    ok(r[0] and not r[1] and r[2] and not r[3], 'とどく チェック：箱で かこまれた テキは とどかない と わかる（向き 72×強さ 5）', r)
    r = run(pg, """const f=(n)=>JSON.stringify(D.genFloor(9,12,{reachFn:(d,k)=>k>=n}));
      const a=JSON.parse(f(3)), b=JSON.parse(f(3)), c=JSON.parse(f(1));
      return [a.tries, a.reach, f(3)===f(3), JSON.stringify(a.enemies)!==JSON.stringify(c.enemies), JSON.stringify(D.genFloor(9,12))===JSON.stringify(D.genFloor(9,12)), a.frame===c.frame];""")
    ok(r == [3, True, True, True, True, True], 'とどかなければ 置き直す（たねで 決まる・同じ たねなら 同じ へや・わくは そのまま）', r)
    r = run(pg, """const s=mk({enemies:[['pomu',180,200,3,1]]}); s.damage(s.enemies[0], 9); return [s.drops.length, s.enemies[0].strong];""")
    ok(r == [3, True], 'つよい テキは どんぐり ×3', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 2：画面]')
    ctx, pg, errs = open_page(b, dpr=2)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150)
    pg.evaluate('window.__hipSeed=2468'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    pg.evaluate('(()=>{const s=__hip.sim(); s.floor=2; s.cleared=true; })()'); pg.evaluate('__hip.nextFloor()'); pg.wait_for_timeout(100)
    ok('ポンポコ' in pg.inner_text('#warn') and 'ponpo' in simv(pg, 's.enemies.map(e=>e.t)'), 'B3：「あたらしい テキ ポンポコ」の おしらせ・ポンポコが いる', pg.inner_text('#warn'))
    pg.wait_for_timeout(1900)
    pg.evaluate("""(()=>{const s=__hip.sim(), D=HippariDungeon; s.floor=12; s.load({goal:{},limit:1e9,pad:[180,500],floor:12,blocks:D.FRAMES[5].walls.map(q=>q.slice()),pads:[[60,430,16]],
      enemies:[['ponpo',60,80,1,0],['kachi',290,90,6,1,2.2],['sumo',180,200,8,0],['mirror',290,330,5,0],['pomu',60,330,3,0],['fuwa',180,60,3,0]]});
      s.enemies[0].cnt=1; s.enemies[1].cnt=1; s.enemies[3].cnt=1; s.enemies[2].cnt=2; s.enemyTurn(); s.phase=null; s.k.x=180; s.k.y=500; })()""")
    pg.wait_for_timeout(1300)
    pg.screenshot(path=str(SHOTS / 'dgn-c2-enemies.png'))
    kx, ky = simv(pg, '[s.enemies[1].x, s.enemies[1].y]')
    sx, sy = wpt(pg, kx, ky); pg.mouse.move(sx, sy); pg.mouse.down(); pg.wait_for_timeout(550)
    tp = pg.evaluate('(()=>{const t=__hip.tip(); return t && [t.t, t.strong]})()')
    pg.screenshot(path=str(SHOTS / 'dgn-c2-tip.png'))
    pg.mouse.up(); pg.wait_for_timeout(60)
    ok(tp == ['kachi', True], 'つよい カチカチを 長おし → 説明（「つよい」）', tp)
    # 本当に 作った B12 の へや
    pg.evaluate('(()=>{const s=__hip.sim(); s.floor=12; s.load(HippariDungeon.genFloor(2468, 12)); })()'); pg.wait_for_timeout(400)
    pg.screenshot(path=str(SHOTS / 'dgn-c2-room.png'))
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 3：ちから 8しゅ]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const s=mk({enemies:[]}); const o=[s.pwCap]; for(let i=0;i<3;i++){ s.takePow('spring'); o.push(s.pwCap); } o.push(s.takePow('spring'), s.lv('spring')); return o;""")
    ok(r == [5, 7, 9, 11, False, 3], 'はずみ上手：パワーの 上限 5 → 7 → 9 → 11（最大 Lv3）', r)
    r = run(pg, """const a=mk({enemies:[['pomu',180,150,9,0]]}); a.takePow('rocket'); a.k.x=180; a.k.y=400; a.shoot(-Math.PI/2,0.5); const d1=first(a);
      const b=mk({enemies:[['pomu',180,150,9,0]]}); b.takePow('rocket'); b.takePow('rocket'); b.k.x=180; b.k.y=400; b.shoot(-Math.PI/2,0.5); return [d1, first(b)];""")
    ok(r == [2, 3], 'ロケットスタート：うちだしの パワー 1 → 2 → 3', r)
    r = run(pg, """const t=(lv)=>{ const s=mk({enemies:[['pomu',212,150,9,0]]}); for(let i=0;i<lv;i++) s.takePow('round'); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2,0.5); return [s.kr, first(s)]; };
      return [t(0), t(1), t(3)];""")
    ok(r == [[14, 0], [17, 1], [23, 1]], 'まるまる：からだ 14 → 17 → 23。とどかなかった テキに 当たる', r)
    r = run(pg, """const s=mk({enemies:[]}); const o=[]; for(let i=0;i<5;i++){ o.push(s.takePow('tough')); } return [o, s.hearts, s.heartsMax, s.lv('tough')];""")
    ok(r == [[True, True, True, True, False], 9, 9, 4], 'かたい からだ：最大ハート +1・ハート +1（最大 Lv4 → 9）', r)
    r = run(pg, """const t=(lv)=>{ const s=mk({enemies:[['pomu',40,40,9,0]]}); for(let i=0;i<lv;i++) s.takePow('magnet'); s.drops.push({x:230,y:300,src:'enemy',got:false,t:0}); s.k.x=180; s.k.y=480; s.shoot(-Math.PI/2,0.6); go(s); return [s.magnetR, s.acorns.enemy]; };
      return [t(0), t(1), t(3)];""")
    ok(r == [[0, 0], [60, 1], [150, 1]], 'どんぐりじしゃく：はなれた どんぐり（50）を すいよせて とる（半径 60／100／150）', r)
    r = run(pg, """const t=(lv)=>{ const s=mk({enemies:[['pomu',180,300,9,0],['pomu',180,220,9,0],['pomu',180,140,9,0]]}); for(let i=0;i<lv;i++) s.takePow('pierce'); s.k.x=180; s.k.y=450; s.shoot(-Math.PI/2,0.6);
        let n=0, mn=999; while(s.k.moving && n<240*2 && s.k.vy<0){ s.step(1/240); n++; mn=Math.min(mn, s.k.y); } return s.enemies.map(e=>9-e.hp); };
      return [t(0), t(1), t(2)];""")
    ok(r == [[1, 0, 0], [1, 1, 0], [1, 1, 1]], 'つらぬき：テキで はね返らず つきぬける（Lv1＝1体・Lv2＝2体まで）', r)
    r = run(pg, """const t=(lv,v)=>{ const s=mk({enemies:[['pomu',180,150,9,0]]}); for(let i=0;i<lv;i++) s.takePow('crit'); s.critRand=()=>v; s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2,0.5); const d=first(s); return [d, s.popups.some(p=>p.text==='かいしん！')]; };
      const many=()=>{ let c=0; for(let i=0;i<200;i++){ const s=new D.DSim({seed:i+1, def:{enemies:[['pomu',180,150,99,0]], floor:1, pad:[180,400], limit:1e9}}); s.takePow('crit'); s.shoot(-Math.PI/2,0.5); if(first(s)===2) c++; } return c; };
      return [t(0,0), t(1,0.19), t(1,0.21), t(3,0.49), t(3,0.51), many()];""")
    ok(r[0] == [1, False] and r[1] == [2, True] and r[2] == [1, False] and r[3] == [2, True] and r[4] == [1, False] and 20 <= r[5] <= 65,
       'かいしん：20%%（Lv3 で 50%%）で ダメージ ×2「かいしん！」（200発で %d 回）' % r[5], r)
    r = run(pg, """const s=mk({enemies:[['pomu',90,300,9,0]]}); s.takePow('comet'); s.k.x=180; s.k.y=300; s.shoot(0, 0.6); const d=first(s);
      const c=mk({enemies:[['pomu',60,300,9,0]], blocks:[[300,200,20,200]]}); c.takePow('comet'); c.k.x=180; c.k.y=300; c.shoot(0, 0.6); return [d, first(c), s.pwCap, s.takePow('comet')];""")
    ok(r == [3, 3, 8, False], 'ほうき星：かべ・箱の はね返りで パワー +2・上限 +3（最大 Lv1）', r)
    r = run(pg, """const a=new D.DSim({seed:777}); const c0=a.cards(0), c1=a.cards(1);
      const b=new D.DSim({seed:777}); const R=S.rng(4); for(let i=0;i<3;i++){ b.shoot(R()*6.28, R()); go(b); turn(b); }
      const all=[]; for(let sd=1; sd<=300; sd++){ const s=new D.DSim({seed:sd, def:{enemies:[], floor:1}}); all.push(s.cards(0)); }
      const m=new D.DSim({seed:5, def:{enemies:[], floor:1}}); ['spring','spring','spring','comet','pierce','pierce','pierce'].forEach(id=>m.takePow(id)); let maxed=0;
      for(let k=0;k<50;k++) m.cards(k).forEach(id=>{ if(id==='spring'||id==='comet'||id==='pierce') maxed++; });
      const rar={n:0,r:0,s:0}; all.forEach(cs=>cs.forEach(id=>rar[D.POWERS[id].rar]++));
      return [c0.length, new Set(c0).size, JSON.stringify(c0)===JSON.stringify(b.cards(0)), JSON.stringify(c0)!==JSON.stringify(c1), all.every(cs=>cs.length===3 && new Set(cs).size===3), maxed, rar, D.POW_ORDER.length];""")
    ok(r[0] == 3 and r[1] == 3 and r[4], 'カード 3まいは ぜんぶ ちがう', r)
    ok(r[2] and r[3], 'カードは たね＋フロアで 決まる（打ち方に よらない）・えらびなおすと かわる', r)
    ok(r[5] == 0, '最大 Lv の ちからは カードに 出ない', r)
    ok(r[6]['n'] > r[6]['r'] > r[6]['s'] > 0 and r[7] == 8, 'めずらしさ：ふつう ＞ レア ＞ すごい（ちから 8しゅ）', r[6])
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 3：カード画面・えらびなおし・バーの アイコン・セーブ]')
    ctx, pg, errs = open_page(b, dpr=2)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150)
    pg.evaluate('window.__hipSeed=97531'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    clear = "(()=>{const s=__hip.sim(); s.enemies.forEach(e=>{ if(!e.dead) s.damage(e,99); }); s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1;})()"
    pg.evaluate(clear); pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000); pg.wait_for_timeout(200)
    c0 = pg.evaluate('__hip.cards()')
    ok(len(c0) == 3 and c0 == simv(pg, 's.cards(0)') and 'ちからを 1つ えらぶ' in pg.inner_text('#dg-veil') and pg.is_disabled('#btn-dg-pick') and 'のこり 1' in pg.inner_text('#btn-dg-reroll'),
       'B1 クリア → カード 3まい（めずらしさ・Lv・ききめ）・「これにする」は えらぶまで おせない・えらびなおし のこり 1', c0)
    txt = pg.inner_text('#dg-cards')
    ok(all(pg.evaluate('HippariDungeon.POWERS[%s].name' % json.dumps(c)) in txt for c in c0) and 'Lv1' in txt and any(k in txt for k in ('ふつう', 'レア', 'すごい')), 'カードに 名前・めずらしさ・Lv', txt)
    pg.click('#btn-dg-reroll'); pg.wait_for_timeout(100)
    c1 = pg.evaluate('__hip.cards()')
    ok(c1 != c0 and c1 == simv(pg, 's.cards(1)') and simv(pg, 's.rerolls') == 0 and pg.is_disabled('#btn-dg-reroll') and 'のこり 0' in pg.inner_text('#btn-dg-reroll'), 'えらびなおし：3まい 入れかわる・のこり 0（もう おせない）', [c0, c1])
    pg.locator('#dg-cards .pcard').nth(1).click(); pg.wait_for_timeout(100)
    ok(simv(pg, 's.floor') == 1 and pg.locator('#dg-cards .pcard.pick').count() == 1 and not pg.is_disabled('#btn-dg-pick') and 'えらんだ' in pg.inner_text('#dg-cards'), '1回 タップ → えらんだ（まだ 決まらない）')
    pg.screenshot(path=str(SHOTS / 'dgn-c3-cards.png'))
    pg.locator('#dg-cards .pcard').nth(1).click(); pg.wait_for_timeout(200)
    st = simv(pg, '({f:s.floor, p:s.pows, pk:s.picks})')
    ok(st['f'] == 2 and st['p'] == {c1[1]: 1} and st['pk'] == [c1[1]], 'もう一度 タップ → 決定（ちから Lv1）→ B2', st)
    ok(pg.is_visible('#dg-pows') and pg.locator('#dg-pows i').count() == 1 and not pg.is_visible('#dg-capbox'), 'バーに ちからの アイコン')
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run'))")
    ok(sv['pows'] == {c1[1]: 1} and sv['rerolls'] == 0 and sv['picks'] == [c1[1]], 'B2 の 自動セーブに ちから・えらびなおしの のこりが 入る', sv)
    # B2 → キーボード（2 → Enter）
    pg.evaluate(clear); pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000); pg.wait_for_timeout(150)
    ok(pg.is_disabled('#btn-dg-reroll'), 'えらびなおしは 1ランに 1回（B2 でも のこり 0）')
    c2 = pg.evaluate('__hip.cards()')
    pg.keyboard.press('2'); pg.wait_for_timeout(50); ok(simv(pg, 's.floor') == 2, 'キーボード 2 → えらぶ（まだ 決まらない）')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    ok(simv(pg, 's.floor') == 3 and simv(pg, 's.lv(%s)' % json.dumps(c2[1])) >= 1, 'Enter → 決定 → B3', c2)
    # とった ちからを 多めに して バーと 一覧
    pg.evaluate("(()=>{const s=__hip.sim(); ['spring','spring','pierce','round','crit','comet','magnet'].forEach(id=>s.takePow(id)); })()"); pg.wait_for_timeout(100)
    pg.screenshot(path=str(SHOTS / 'dgn-c3-bar.png'))
    pg.click('#dg-pows'); pg.wait_for_timeout(100)
    t0 = simv(pg, 's.t'); pg.wait_for_timeout(300); t1 = simv(pg, 's.t')
    ok(pg.is_visible('#pows-modal') and pg.evaluate('__hip.listOpen()') and t0 == t1 and pg.locator('#pows-list .row').count() == simv(pg, 's.picks.length'), 'アイコンを タップ → もっている ちから 一覧（一時停止）', [t0, t1])
    pg.screenshot(path=str(SHOTS / 'dgn-c3-list.png'))
    pg.click('#pows-close'); pg.wait_for_timeout(200)
    ok(not pg.is_visible('#pows-modal') and simv(pg, 's.t') > t1, '「つづける」で もどる（うごきだす）')
    # つづきから：ちからも もどる
    pows = simv(pg, 's.pows'); pg.evaluate('(()=>{const s=__hip.sim(); s.cleared=true;})()'); pg.evaluate('__hip.nextFloor()'); pg.wait_for_timeout(100)
    pg.reload(); pg.wait_for_timeout(400); pg.click('#btn-dungeon'); pg.wait_for_timeout(150); pg.click('#btn-dgn-cont'); pg.wait_for_timeout(300)
    st = simv(pg, '({f:s.floor, p:s.pows, cap:s.pwCap, kr:s.kr, rr:s.rerolls})')
    ok(st['f'] == 4 and st['p'] == pows and st['cap'] == 5 + 2 * pows.get('spring', 0) + 3 * pows.get('comet', 0) and st['kr'] == 14 + 3 * pows.get('round', 0) and st['rr'] == 0,
       'つづきから：ちから（Lv・上限・からだ）も もどる', st)
    # B30 は カード なし
    pg.evaluate('(()=>{const s=__hip.sim(); s.floor=30;})()'); pg.evaluate(clear); pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000)
    ok(pg.is_visible('#btn-dg-next') and not pg.is_visible('#dg-cards') and 'けっかへ' in pg.inner_text('#btn-dg-next'), 'B30 クリアは カード なしで「けっかへ」')
    pg.click('#btn-dg-next'); pg.wait_for_function("__hip.screen()==='dres'", timeout=3000)
    ok(pg.locator('.dres-pows i').count() == len(pows), '結果に もっていた ちから', pg.inner_text('#dres-loot'))
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    for (w, h) in [(320, 568), (375, 667)]:
        ctx, pg, errs = open_page(b, w=w, h=h)
        pg.click('#btn-dungeon'); pg.wait_for_timeout(100); pg.evaluate('window.__hipSeed=97531'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(250)
        pg.evaluate("(()=>{const s=__hip.sim(); ['spring','pierce','round','crit','comet','magnet'].forEach(id=>s.takePow(id)); })()")
        pg.evaluate(clear); pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000); pg.wait_for_timeout(150)
        bx = pg.evaluate("[...document.querySelectorAll('#dg-cards .pcard, #dg-acts .btn')].map(e=>{const r=e.getBoundingClientRect(); return [r.top, r.bottom, r.left, r.right];})")
        ok(len(bx) == 5 and all(q[0] >= 0 and q[1] <= h + 0.5 and q[3] <= w + 0.5 for q in bx) and all(bx[i][1] <= bx[i + 1][0] + 0.5 for i in range(2)), '%dx%d カード 3まいと ボタンが 画面に 入る' % (w, h), bx)
        ok(pg.evaluate("document.getElementById('dg-bar').scrollWidth <= document.getElementById('dg-bar').clientWidth + 1"), '%dx%d ちからが 6こ でも バーが はみ出さない' % (w, h))
        ok(not errs, 'エラー 0', errs)
        ctx.close()

    print('[まとまり 4：フロアの しゅるい（ボス・やすみ部屋・たからの へや）]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const k=[]; for(let f=1; f<=30; f++) k.push(D.kindOf(f)); const o={k, bad:[]};
      for(let sd=1; sd<=6; sd++){ const seed=sd*977;
        for(const f of [5,15,25]){ const d=D.genFloor(seed,f); if(d.kind!=='rest'||d.enemies.length) o.bad.push(['rest',sd,f]); }
        for(const f of [7,17,27]){ const d=D.genFloor(seed,f); const cost=d.enemies.reduce((a,e)=>a+D.ETYPES[e[0]].cost*(e[4]?2:1),0);
          if(d.kind!=='treasure'||!d.sw||d.sw.length!==1||!d.gates||!d.chest||!d.reach) o.bad.push(['tre',sd,f,!!d.reach]);
          if(cost>Math.max(2, Math.floor(D.budget(f)*D.TREASURE_BUDGET))+0 && d.enemies.length>2) o.bad.push(['budget',sd,f,cost]);
          if(d.enemies.some(e=>e[1]>112-16&&e[1]<248+16&&e[2]<116+16)) o.bad.push(['nook',sd,f]); }
        for(const f of [10,20,30]){ const d=D.genFloor(seed,f); const bs=d.enemies.filter(e=>e[0]==='boss'); if(d.kind!=='boss'||bs.length!==1||!d.reach) o.bad.push(['boss',sd,f]); } }
      o.hp=[10,20,30].map(f=>D.genFloor(1,f).enemies[0][3]); o.n=[10,20,30].map(f=>D.genFloor(1,f).enemies.length);
      o.same=JSON.stringify(D.genFloor(42,10))===JSON.stringify(D.genFloor(4242,10)); return o;""")
    exp = ['normal'] * 30
    for f in (5, 15, 25): exp[f - 1] = 'rest'
    for f in (7, 17, 27): exp[f - 1] = 'treasure'
    for f in (10, 20, 30): exp[f - 1] = 'boss'
    ok(r['k'] == exp, '5・15・25＝やすみ部屋、7・17・27＝たからの へや、10・20・30＝ボス', r['k'])
    ok(not r['bad'], 'やすみ部屋は テキ なし・たからの へやは スイッチ＋とびら＋たからばこ（テキの 予算 −30%・くぼみに テキは 置かない・1発で とどく）・ボスは 1体（6 たね）', r['bad'][:6])
    ok(r['hp'] == [160, 270, 380] and r['n'] == [3, 3, 4] and r['same'], 'ボス：B10 ドッスン山 HP160＋おとも 2・B20／B30 は 色ちがい（HP 270／380・TODO）・ボスの へやは 決まった わく', r)

    print('[まとまり 4：ドッスン山（小わざ・大わざ・よわてん・おこった・おとも）]')
    BOSS = """const boss=(o)=>{ const s=mk({kind:'boss', enemies:[['boss',180,240,40,0,1]].concat((o&&o.more)||[])}, {floor:10}); s.boss=s.enemies[0]; return s; };"""
    r = run(pg, BOSS + """const s=boss(); const e=s.boss; const c0=[e.cnt, e.cntB, e.scd, e.hp, e.max, e.r, e.name]; s.k.x=40; s.k.y=520; s.enemyTurn(); return [c0, [e.cnt, e.cntB, e.scd], s.hearts];""")
    ok(r[0] == [3, 5, 4, 40, 40, 44, 'ドッスン山'] and r[1] == [2, 4, 3] and r[2] == 5, 'ドッスン山：小わざ 3・大わざ ★5・おとも 4ターン → テキの番で 1ずつ へる', r)
    r = run(pg, BOSS + """const t=(x,y)=>{ const s=boss(); s.boss.cnt=1; s.boss.cntB=9; s.k.x=x; s.k.y=y; const res=s.enemyTurn(); return [5-s.hearts, s.boss.cnt, res.attacks, res.hits]; };
      return [t(180,345), t(180,355), t(70,240), t(40,520)];""")
    ok(r[0] == [1, 3, 1, 1] and r[1] == [0, 3, 1, 0] and r[2] == [1, 3, 1, 1] and r[3] == [0, 3, 1, 0], '小わざ：まわり 110 の 中なら ハート −1・外なら 当たらない（カウントは もどる）', r)
    r = run(pg, BOSS + """const t=(side,x)=>{ const s=boss(); const e=s.boss; e.side=side; e.cnt=9; e.cntB=1; s.k.x=x; s.k.y=500; const res=s.enemyTurn(); return [5-s.hearts, e.cntB, res.big, e.atkB>0, e.atkSide]; };
      const nx=()=>{ const a=boss(), b=boss(); a.boss.cntB=1; b.boss.cntB=1; a.k.x=b.k.x=40; a.enemyTurn(); b.enemyTurn(); return [a.boss.side===b.boss.side, [0,1].includes(a.boss.side)]; };
      return [t(0,60), t(0,300), t(1,300), t(1,60), t(1,180), t(0,179), nx()];""")
    ok(r[0] == [2, 5, 1, True, 0] and r[1][0] == 0 and r[2][0] == 2 and r[3][0] == 0, '大わざ（★）：ねらった 半分（左／右）に いたら ハート −2・反対がわなら 0', r)
    ok(r[4][0] == 2 and r[5][0] == 2 and r[6] == [True, True], '大わざの さかいめ：x 180 から 右・179 は 左／つぎの ねらいは たねで 決まって すぐ 予告', r)
    r = run(pg, """const s=mk({enemies:[['boss',180,300,40,0,1]]}, {floor:10}); s.k.x=180; s.k.y=120; s.shoot(Math.PI/2, 0.5); const top=first(s);
      const u=mk({enemies:[['boss',180,240,40,0,1]]}, {floor:10}); u.k.x=180; u.k.y=470; u.shoot(-Math.PI/2, 0.5); const bot=first(u);
      const v=mk({enemies:[['boss',180,240,40,0,1]]}, {floor:10}); v.k.x=40; v.k.y=240; v.shoot(0, 0.5); const side=first(v);
      return [top, bot, side, s.popups.some(p=>p.text==='よわてん ×2'), u.popups.some(p=>p.text==='よわてん ×2')];""")
    ok(r == [2, 1, 1, True, False], 'よわてん：うしろ（上がわ）の ひびに 当てると ダメージ ×2「よわてん ×2」・下・よこは ふつう', r)
    r = run(pg, BOSS + """const a=boss(); a.damage(a.boss, 20); const half=[a.boss.hp, a.boss.angry, a.boss.cnt0, a.boss.cntB0];
      const b=boss(); b.boss.cnt=3; b.boss.cntB=5; b.damage(b.boss, 21); const ang=[b.boss.hp, b.boss.angry, b.boss.cnt0, b.boss.cntB0, b.boss.cnt, b.boss.cntB, b.popups.some(p=>p.text==='おこった！')];
      b.enemyTurn(); b.enemyTurn(); b.k.x=40; b.k.y=520; const c=b.boss; const seq=[c.cnt, c.cntB]; b.enemyTurn(); seq.push(c.cnt); return [half, ang, seq];""")
    ok(r[0] == [20, False, 3, 5] and r[1] == [19, True, 2, 4, 2, 4, True], 'おこった：HP が 半分を 切ると カウント −1（小わざ 3→2・大わざ 5→4）「おこった！」・ちょうど 半分では まだ', r)
    ok(r[2] == [2, 2, 1], 'おこった あとは 小わざが 2ターンごと', r)
    r = run(pg, BOSS + """const s=boss(); s.k.x=40; s.k.y=520; const o=[]; for(let i=0;i<4;i++){ s.enemyTurn(); o.push([s.boss.scd, s.boss.sx!=null, s.enemies.length]); }
      const p=s.enemies[1]; return [o, p&&p.t, p&&Math.round(Math.hypot(p.x-180,p.y-240))];""")
    ok(r[0][2] == [1, True, 1] and r[0][3] == [4, False, 2] and r[1] == 'pomu' and r[2] <= 80, 'おとも：4ターンごとに ポムリンを 1体（出る 場所は 1ターン前に 予告）', r)
    r = run(pg, BOSS + """const s=boss({more:[['pomu',60,400,3,0],['pomu',300,400,3,0]]}); s.hearts=2; let fc=0, bd=0; s.ev={bossDown:()=>bd++};
      s.damage(s.boss, 99); return [s.boss.dead, s.enemies.every(e=>e.dead), s.kills, s.bosses, s.acorns.boss, s.hearts, s.cleared, bd, s.drops.length, s.runScore()>=300];""")
    ok(r == [True, True, 1, 1, 20, 4, True, 1, 0, True], 'ボスを たおす：どんぐり 20・ハート +2・おともは にげる → クリア（スコアに ボス ×300）', r)
    r = run(pg, BOSS + """const s=boss(); s.hearts=4; s.damage(s.boss, 99); return s.hearts;""")
    ok(r == 5, 'ボスの ハート +2 は 最大ハートまで', r)
    r = run(pg, """let bad=0, n=0; for(let sd=1; sd<=200; sd++){ const s=new D.DSim({seed:sd, floor:10}); for(let k=0;k<3;k++){ n++; const cs=s.cards(k); if(!cs.some(id=>D.POWERS[id].rar!=='n')) bad++; } }
      let plain=0; for(let sd=1; sd<=200; sd++){ const s=new D.DSim({seed:sd, floor:11}); if(!s.cards(0).some(id=>D.POWERS[id].rar!=='n')) plain++; } return [bad, n, plain];""")
    ok(r[0] == 0 and r[2] > 0, 'ボスの あとの カード：1まいは かならず レア以上（ふつうの フロアは そうとは かぎらない）', r)
    r = run(pg, """const s=mk({enemies:[['boss',180,240,99,0,1]]}, {floor:10}); s.k.x=180; s.k.y=470; s.takePow('pierce'); s.takePow('pierce'); s.shoot(-Math.PI/2, 1);
      let n=0, hits=[]; const e=s.enemies[0]; let last=e.hp; while(s.k.moving && n<240*9){ s.step(1/240); n++; if(e.hp!==last){ hits.push(s.t); last=e.hp; } }
      const gaps=hits.slice(1).map((t,i)=>t-hits[i]); return [s.k.y>240, gaps.every(g=>g>=0.5-1e-9), hits.length];""")
    ok(r[0] and r[1], 'ボスは つらぬけない（はね返る）・はさまっても 0.5秒に 1回', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 4：やすみ部屋・たからの へや（しくみ）]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const s=new D.DSim({seed:3, floor:5, hearts:2}); const a=[s.kind, s.canShoot(), s.alive().length];
      const h=s.restChoose('heart'); const b=[h, s.hearts, s.restGot, s.cleared, s.acorns.floor, s.restChoose('pow')];
      const t=new D.DSim({seed:3, floor:5, hearts:4}); t.restChoose('heart'); const u=new D.DSim({seed:3, floor:5, hearts:2}); u.restChoose('pow');
      return [a, b, t.hearts, [u.hearts, u.cleared, u.restPick, u.cards(0).length], u.nextFloor(), u.floor];""")
    ok(r[0] == ['rest', False, 0] and r[1] == [True, 5, 3, True, 1, False], 'やすみ部屋：テキ なし・打てない。「ハート +3」→ 2→5・フロアの どんぐり +1・えらぶのは 1回', r)
    ok(r[2] == 5 and r[3] == [2, True, 'pow', 3] and r[4] and r[5] == 6, 'ハートは 最大まで／「ちから」→ カード 3まい → B6 へ', r)
    TRE = """const tre=()=>{ const N=D.NOOK; const s=mk({kind:'treasure', blocks:N.walls.map(q=>q.slice()), gates:[N.gate.slice()], chest:N.chest.slice(), sw:[[60,300,1]], enemies:[['pomu',300,300,9,0]]}, {floor:7}); return s; };"""
    r = run(pg, TRE + """const a=tre(); a.k.x=180; a.k.y=300; a.shoot(-Math.PI/2, 0.7); go(a); const shut=[a.chest.got, a.acorns.chest, a.k.y>80];
      const b=tre(); b.hearts=3; b.k.x=180; b.k.y=300; b.shoot(Math.PI, 0.25); go(b); const sw=[b.switches[0].on, b.rects.filter(r=>r.kind==='gate')[0].alive];
      b.phase=null; b.k.x=180; b.k.y=300; b.shoot(-Math.PI/2, 0.7); go(b); return [shut, sw, b.chest.got, b.acorns.chest, b.hearts, b.acornTotal()];""")
    ok(r[0] == [False, 0, True], 'たからばこ：とびらが しまっていると とどかない', r)
    ok(r[1] == [True, False] and r[2] and r[3] == 10 and r[4] == 4 and r[5] >= 10, 'スイッチ → とびらが ひらく → たからばこ：どんぐり 10・ハート +1', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 4：画面（ボスの 登場・HP バー・たおした・やすみ部屋・たからの へや・つづきから）]')
    ctx, pg, errs = open_page(b, dpr=2)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150)
    pg.evaluate('window.__hipSeed=8642'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    jump = "(f)=>{ const s=__hip.sim(); s.floor=f-1; s.cleared=true; s.phase=null; __hip.nextFloor(); }"
    # B5 やすみ部屋
    pg.evaluate('(()=>{const s=__hip.sim(); s.hearts=2;})()')
    pg.evaluate(jump, 5); pg.wait_for_timeout(700)
    ok(simv(pg, 's.kind') == 'rest' and pg.is_visible('#dg-veil') and pg.locator('#dg-cards .pcard').count() == 2 and 'やすみ部屋' in pg.inner_text('#dg-veil') and not pg.is_visible('#btn-dg-reroll'),
       'B5：やすみ部屋の まく（ハート +3／ちからを 1まい の 2まい・えらびなおし なし）', pg.inner_text('#dg-veil'))
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run'))")
    ok(sv['floor'] == 5 and sv['hearts'] == 2, 'やすみ部屋の はじめで 自動セーブ', sv)
    pg.screenshot(path=str(SHOTS / 'dgn-c4-rest.png'))
    pg.reload(); pg.wait_for_timeout(400); pg.click('#btn-dungeon'); pg.wait_for_timeout(150); pg.click('#btn-dgn-cont'); pg.wait_for_timeout(500)
    ok(simv(pg, '[s.floor, s.kind, s.hearts]') == [5, 'rest', 2] and pg.locator('#dg-cards .pcard').count() == 2, 'とじて 開いて「つづきから」→ また やすみ部屋の 2択', simv(pg, '[s.floor, s.kind, s.hearts]'))
    pg.locator('#dg-cards .pcard').nth(0).click(); pg.wait_for_timeout(80)
    ok(simv(pg, 's.floor') == 5, '1回 タップでは まだ 決まらない')
    pg.locator('#dg-cards .pcard').nth(0).click(); pg.wait_for_timeout(300)
    ok(simv(pg, '[s.floor, s.hearts]') == [6, 5] and not pg.is_visible('#dg-veil'), 'もう一度 タップ「ハート +3」→ ハート 2→5・B6 へ', simv(pg, '[s.floor, s.hearts]'))
    # B15 の やすみ部屋で「ちから」
    pg.evaluate(jump, 15); pg.wait_for_timeout(400)
    pg.keyboard.press('2'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    ok(pg.locator('#dg-cards .pcard').count() == 3 and pg.is_visible('#btn-dg-reroll') and simv(pg, 's.floor') == 15, 'B15：「ちからを 1まい」（キー 2 → Enter）→ カード 3まい', pg.inner_text('#dg-veil'))
    np0 = simv(pg, 'Object.keys(s.pows).length')
    pg.keyboard.press('1'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok(simv(pg, 's.floor') == 16 and simv(pg, 'Object.values(s.pows).reduce((a,b)=>a+b,0)') >= 1, 'カードを えらぶ → B16', simv(pg, '[s.floor, s.pows]'))
    # B7 たからの へや
    pg.evaluate(jump, 7); pg.wait_for_timeout(300)
    d7 = simv(pg, '({k:s.kind, sw:s.switches.length, gate:s.rects.filter(r=>r.kind==="gate").length, c:!!s.chest})')
    ok(d7 == {'k': 'treasure', 'sw': 1, 'gate': 1, 'c': True} and 'たからの へや' in pg.text_content('#dg-banner') and 'スイッチ' in pg.inner_text('#warn'), 'B7：たからの へや（スイッチ・とびら・たからばこ）のおしらせ（帯＋ひとこと）', [d7, pg.inner_text('#warn')])
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(SHOTS / 'dgn-c4-treasure.png'))
    sig7 = simv(pg, 'JSON.stringify(s.def)')
    pg.reload(); pg.wait_for_timeout(400); pg.click('#btn-dungeon'); pg.wait_for_timeout(150); pg.click('#btn-dgn-cont'); pg.wait_for_timeout(300)
    ok(simv(pg, 'JSON.stringify(s.def)') == sig7 and simv(pg, 's.floor') == 7, 'つづきから：同じ たからの へや（スイッチの 場所も 同じ）')
    pg.evaluate('(()=>{const s=__hip.sim(); const q=s.switches[0]; s.k.x=q.x; s.k.y=q.y+40; s.shoot(-Math.PI/2, 0.05);})()'); pg.wait_for_timeout(1200)
    ok(simv(pg, 's.switches[0].on') and not simv(pg, 's.rects.filter(r=>r.kind==="gate")[0].alive'), 'スイッチに ふれると とびらが ひらく（画面）')
    # B10 ボス
    pg.evaluate(jump, 10); pg.wait_for_timeout(350)
    ok(pg.is_visible('#dg-banner') and 'ドッスン山' in pg.inner_text('#dg-banner') and 'BOSS' in pg.inner_text('#dg-banner'), 'B10：ボスの 登場（「BOSS ドッスン山」の 帯）', pg.inner_text('#dg-banner'))
    ok(not simv(pg, 's.canShoot()') and simv(pg, 's.introT') > 0, '登場の あいだ（1.8秒）は 打てない')
    pg.screenshot(path=str(SHOTS / 'dgn-c4-intro.png'))
    pg.wait_for_timeout(1700)
    ok(simv(pg, 's.canShoot()') and not pg.is_visible('#dg-banner'), '登場が おわると 打てる')
    ok(pg.inner_text('#dg-floor') == 'BOSS' and pg.is_visible('#dg-boss') and 'ドッスン山' in pg.inner_text('#dg-boss') and '160/160' in pg.inner_text('#dg-boss') and not pg.is_visible('#dg-left'),
       'バー：「BOSS」（赤）・2行目は ボスの 名前と HP バー 160/160', pg.inner_text('#dg-bar'))
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run'))")
    ok(sv['floor'] == 10, 'ボスの フロアの はじめで 自動セーブ', sv)
    pg.reload(); pg.wait_for_timeout(400); pg.click('#btn-dungeon'); pg.wait_for_timeout(150)
    ok('B10' in pg.inner_text('#btn-dgn-cont'), '入口に「つづきから B10」', pg.inner_text('#btn-dgn-cont'))
    pg.click('#btn-dgn-cont'); pg.wait_for_timeout(1900)
    ok(simv(pg, '[s.floor, s.kind, s.boss.hp, s.boss.max]') == [10, 'boss', 160, 160], 'つづきから：B10 ボスの はじめから（HP 160）', simv(pg, '[s.floor, s.kind, s.boss.hp]'))
    # 見本の 絵：おこった・★1（左半分）・小わざ 1・よわてん
    pg.evaluate("""(()=>{const s=__hip.sim(), e=s.boss; s.damage(e, 142); e.cntB=1; e.side=1; e.cnt=2; s.popups=[]; s.k.x=90; s.k.y=470; e.weakFl=1;
      s.say(e.x+64, e.y-26, 'よわてん ×2', '#E0471F'); s.say(e.x, e.y-54, '−10', '#C0392B'); })()""")
    pg.wait_for_timeout(250)
    ok('18/160' in pg.inner_text('#dg-boss') and pg.evaluate("document.getElementById('dg-boss').classList.contains('angry')"), 'HP バーが へる（18/160）・おこった', pg.inner_text('#dg-boss'))
    pg.screenshot(path=str(SHOTS / 'dgn-c4-boss.png'))
    # 大わざ：右半分 → 左に いれば セーフ
    h0 = simv(pg, 's.hearts')
    pg.evaluate("(()=>{const s=__hip.sim(); s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1;})()"); pg.wait_for_timeout(1300)
    ok(simv(pg, 's.hearts') == h0 and simv(pg, 's.boss.cntB') == 4, '大わざ（右半分）：左に 止まれば ハートは へらない・★は 4（おこった）に もどる', simv(pg, '[s.hearts, s.boss.cntB]'))
    pg.evaluate("(()=>{const s=__hip.sim(); s.damage(s.boss, 99); s.k.moving=true; s.k.vx=1; s.k.vy=0; s.k.ft=1;})()"); pg.wait_for_timeout(250)
    ok(pg.is_visible('#dg-banner') and 'たおした' in pg.inner_text('#dg-banner'), 'たおすと「たおした！ ドッスン山」の 帯', pg.inner_text('#dg-banner'))
    pg.wait_for_timeout(150)
    pg.screenshot(path=str(SHOTS / 'dgn-c4-down.png'))
    pg.wait_for_selector('#dg-veil:not([hidden])', timeout=3000); pg.wait_for_timeout(200)
    cs = pg.evaluate('__hip.cards()')
    rar = pg.evaluate('(c)=>c.map(id=>HippariDungeon.POWERS[id].rar)', cs)
    ok('ボス たおした' in pg.inner_text('#dg-veil') and len(cs) == 3 and any(x != 'n' for x in rar), 'クリアの まく：ボス たおした・カードに レア以上 1まい', [pg.inner_text('#dg-veil-tag'), rar])
    st = simv(pg, '({b:s.bosses, a:s.acorns.boss})')
    pg.locator('#dg-cards .pcard').nth(0).click(); pg.locator('#dg-cards .pcard').nth(0).click(); pg.wait_for_timeout(300)
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.run'))")
    ok(st == {'b': 1, 'a': 20} and sv['floor'] == 11 and sv['bosses'] == 1 and sv['acorns']['boss'] == 20 and pg.inner_text('#dg-floor') == 'B11' and not pg.is_visible('#dg-boss'),
       'B11 へ：セーブに たおした ボス・ボスの どんぐり 20。バーは もとに もどる', [st, sv.get('bosses'), sv.get('acorns')])
    pg.click('#btn-quit'); pg.click('#quit-yes'); pg.wait_for_timeout(300)
    txt = pg.inner_text('#scr-dres')
    ok('ボス' in pg.inner_text('#dres-loot') and pg.evaluate("[...document.querySelectorAll('#dres-stats div')].some(d=>d.innerText.replace(/\\s/g,'')==='1ボス')"), '結果：どんぐりの 内わけに ボス・たおした ボス 1', txt)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[まとまり 5：今日のダンジョン・結果の 画像・解放 ゲージ]')
    ctx, pg, errs = open_page(b, dpr=2)
    r = pg.evaluate("""(()=>{ const D=HippariDungeon, sd=__hip.dgDailySeed('2026-12-15'), sd2=__hip.dgDailySeed('2026-12-16');
      const sig=(seed)=>{ const o=[]; for(let f=1; f<=30; f++){ const d=D.genFloor(seed,f); const s=new D.DSim({seed:seed, floor:f}); o.push(JSON.stringify(d)+'#'+JSON.stringify([s.cards(0), s.cards(1)])+'#'+d.kind); } return o; };
      const a=sig(sd), b=sig(sd); const c=sig(sd2);
      return [a.join('|')===b.join('|'), a.join('|')!==c.join('|'), sd===__hip.dgDailySeed('2026-12-15'), a[4].endsWith('#rest'), a[6].endsWith('#treasure'), a[9].endsWith('#boss')]; })()""")
    ok(r == [True, True, True, True, True, True], '今日のダンジョン：同じ 日付なら 30 フロアの へや・カード・やすみ部屋／たから／ボスが 同じ・日が ちがえば ちがう', r)
    today = pg.evaluate('__hip.jstDate()')
    pg.screenshot(path=str(SHOTS / 'dgn-c5-title.png'))
    pg.click('#btn-daily'); pg.wait_for_timeout(300)
    ok(pg.evaluate('__hip.daily()') and simv(pg, 's.seed') == pg.evaluate('__hip.dgDailySeed(__hip.jstDate())') and simv(pg, 's.hearts') == 5 and simv(pg, 's.rerolls') == 1,
       '今日のダンジョン：日付の たね・ハート 5・えらびなおし 1')
    rec = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.daily'))")
    ok(rec['date'] == today and rec['started'] and not rec['done'] and pg.evaluate("localStorage.getItem('hippari.dg.drun')") and not pg.evaluate("localStorage.getItem('hippari.dg.run')"),
       'はじめた 時点で 今日の分（ふつうの ダンジョンの セーブとは べつ）', rec)
    # B4 → B5 やすみ部屋（今日のダンジョンでも 同じ）→ つづきから
    pg.evaluate("(()=>{ const s=__hip.sim(); s.floor=4; s.cleared=true; s.phase=null; __hip.nextFloor(); })()"); pg.wait_for_timeout(300)
    sv = pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.drun'))")
    ok(sv['floor'] == 5 and sv['daily'] and sv['date'] == today and simv(pg, 's.kind') == 'rest', '今日のダンジョンの 自動セーブ（B5 やすみ部屋）', sv)
    pg.reload(); pg.wait_for_timeout(400)
    ok('つづき B5' in pg.inner_text('#daily-sub'), 'タイトル：今日のダンジョン「つづき B5」', pg.inner_text('#daily-sub'))
    pg.click('#btn-daily'); pg.wait_for_timeout(400)
    ok(pg.evaluate('__hip.daily()') and simv(pg, '[s.floor, s.kind]') == [5, 'rest'] and pg.locator('#dg-cards .pcard').count() == 2, 'つづきから：B5 やすみ部屋の 2択')
    # 結果：どんぐり 半分・解放 ゲージ（30 を こえた → 解放できる！）・画像
    pg.evaluate("localStorage.setItem('hippari.dg', JSON.stringify({acorns:20, best:{floor:7,score:900}, runs:3}))")
    pg.evaluate("(()=>{ const s=__hip.sim(); s.acorns.enemy=18; s.acorns.floor=4; s.acorns.box=1; s.acorns.boss=0; s.kills=9; s.turns=21; s.takePow('crit'); s.takePow('spring'); __hip.finishDungeon('quit'); })()"); pg.wait_for_timeout(300)
    r = pg.evaluate('__hip.result()')
    loot = pg.inner_text('#dres-loot')
    ok(r['daily'] and r['full'] == 23 and r['got'] == 11 and r['total'] == 31 and '半分' in loot, '結果：今日のダンジョンは どんぐり 半分（23 → 11）', [r.get('full'), r.get('got'), loot])
    ok('31' in loot and '解放できる' in loot and pg.locator('#dres-loot .gauge').count() == 1, '解放 ゲージ（30 を こえた →「解放できる！」）', loot)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).best.floor") == 7 and pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.daily')).done") and not pg.evaluate("localStorage.getItem('hippari.dg.drun')"),
       '今日の記録（done）・ふつうの ベストは そのまま・つづきの セーブは きえる')
    ok(pg.inner_text('#btn-dres-retry') == 'ダンジョンで もう一回' and '今日のダンジョン' in pg.inner_text('#dres-mode') and 'スコア' in pg.inner_text('#dres-stats'), '結果：「ダンジョンで もう一回」・スコア・ランク', pg.inner_text('#btn-dres-retry'))
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(SHOTS / 'dgn-c5-result.png'))
    with pg.expect_download(timeout=5000) as dl:
        pg.click('#btn-dres-save')
    d = dl.value
    data = open(d.path(), 'rb').read()
    ok(data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) > 20000 and d.suggested_filename == 'hippari-kyuppo-daily-dungeon-%s-B5.png' % today, '「結果を画像で保存」（ダンジョン版の PNG・%d バイト）' % len(data), d.suggested_filename)
    open(SHOTS / 'dgn-c5-card.png', 'wb').write(data)
    ok(pg.evaluate('[window.__hipCard.width, window.__hipCard.height]') == [720, 960], '画像は 720×960')
    pg.click('#btn-dres-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and not pg.evaluate('__hip.daily()') and pg.inner_text('#mode-tag') == 'ダンジョン', '「ダンジョンで もう一回」→ ふつうの ダンジョン B1')
    pg.click('#btn-quit'); pg.click('#quit-yes'); pg.wait_for_timeout(300)
    ok('今日のダンジョン' not in pg.inner_text('#dres-mode') and pg.inner_text('#btn-dres-retry') == 'もう一回', 'ふつうの 結果は「ダンジョン」「もう一回」')
    with pg.expect_download(timeout=5000) as dl:
        pg.click('#btn-dres-save')
    ok(dl.value.suggested_filename.startswith('hippari-kyuppo-dungeon-'), 'ふつうの ダンジョンの 画像も 保存できる', dl.value.suggested_filename)
    pg.click('#btn-dres-title'); pg.wait_for_timeout(200)
    ok('今日の記録 B5' in pg.inner_text('#daily-sub') and pg.evaluate("document.getElementById('btn-daily').classList.contains('done')"), 'タイトル：今日の記録 B5（1日1回）', pg.inner_text('#daily-sub'))
    pg.click('#btn-daily'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'title', '同じ日は もう 始まらない')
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

    print('[まとまり 6：音・演出・遊び方]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.settings', JSON.stringify({mute:true,tutDone:true}))"); pg.reload(); pg.wait_for_timeout(400)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(250)
    ok(pg.is_visible('#tut') and 'はね返る' in pg.inner_text('#tut-title') and pg.locator('#tut-dots i').count() == 3, 'はじめて ダンジョンに 入る とき：ダンジョンの 遊び方（3ステップ）', pg.inner_text('#tut-title'))
    pg.wait_for_timeout(1200)
    pg.screenshot(path=str(SHOTS / 'dgn-c6-tut1.png'))
    pg.click('#tut-next'); pg.wait_for_timeout(1300)
    ok('テキの番' in pg.inner_text('#tut-title'), '2：テキの番を よむ')
    pg.screenshot(path=str(SHOTS / 'dgn-c6-tut2.png'))
    pg.click('#tut-next'); pg.wait_for_timeout(300)
    ok('ちから' in pg.inner_text('#tut-title') and pg.inner_text('#tut-next') == 'はじめる', '3：ちからを えらんで 地下へ（「はじめる」）')
    pg.screenshot(path=str(SHOTS / 'dgn-c6-tut3.png'))
    pg.click('#tut-next'); pg.wait_for_timeout(250)
    ok(screen(pg) == 'dgn' and not pg.is_visible('#tut') and pg.evaluate("JSON.parse(localStorage.getItem('hippari.settings')).dgTutDone===true"), '3ステップの あと 入口へ（dgTutDone を 保存）')
    pg.click('#btn-dgn-howto'); pg.wait_for_timeout(200)
    for i in range(2): pg.click('#tut-next'); pg.wait_for_timeout(100)
    ok(pg.inner_text('#tut-next') == 'とじる', '入口の「ダンジョンの 遊び方」：さいごは「とじる」')
    pg.click('#tut-next'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'dgn' and not pg.is_visible('#tut'), '「とじる」で 入口に のこる')
    pg.evaluate('KyuppoBrand.onTutorial && KyuppoBrand.onTutorial()'); pg.wait_for_timeout(200)
    ok(pg.is_visible('#tut') and 'はね返る' in pg.inner_text('#tut-title'), 'ダンジョンの 画面で ?tutorial=1（キットの 遊び方）→ ダンジョンの 遊び方', pg.inner_text('#tut-title'))
    pg.click('#tut-skip'); pg.wait_for_timeout(150)
    ok(screen(pg) == 'dgn', '「とばす」で とじる')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    # 音：ミュートなら 1つも 鳴らない・鳴らすと オシレーターが できる。ダンジョンの できごと → 音
    AUD = "window.__osc=0; (()=>{ const P=(window.AudioContext||window.webkitAudioContext).prototype, o=P.createOscillator; P.createOscillator=function(){ window.__osc++; return o.apply(this, arguments); }; })();"
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("localStorage.setItem('hippari.settings', JSON.stringify({mute:false,tutDone:true,dgTutDone:true}));" + AUD)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(300)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
    names = ['dHit', 'dDud', 'dCrit', 'dKill', 'dClang', 'dAtk', 'dSafe', 'dHurt', 'dBoom', 'dSlam', 'dRocks', 'dSpawn', 'dWarn', 'dCardSel', 'dCard', 'dReroll', 'dRest', 'dChest', 'dFloorIn', 'dFloor', 'dOver']
    r = pg.evaluate("""(ns)=>{ const S=HippariSound; const out={state:S.state(), missing:ns.filter(n=>typeof S[n]!=='function')};
      const play=()=>{ ns.forEach(n=>S[n](n==='dAtk'?{pomu:1,fuwa:1,kachi:1}:3, 5)); };
      window.__osc=0; play(); out.on=window.__osc; S.setMuted(true); window.__osc=0; play(); out.off=window.__osc; S.setMuted(false); return out; }""", names)
    ok(not r['missing'] and r['state'] == 'running' and r['on'] >= 25 and r['off'] == 0, 'ダンジョンの 効果音 %d しゅ：鳴る（%s）・ミュートなら 0' % (len(names), r.get('on')), r)
    pg.evaluate('window.__hipSeed=4242'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    r = pg.evaluate("""(()=>{ const S=HippariSound, s=__hip.sim(), got=[];
      ['dHit','dKill','dClang','dAtk','dBoom','dSlam','dRocks','dHurt','dFloor','dCard','dChest','dOver','dWarn','dSafe'].forEach(n=>{ const f=S[n]; S[n]=function(){ got.push(n); return f.apply(this, arguments); }; });
      const e=s.alive()[0]; e.hp=9; e.max=9; s.damage(e, 4);
      const out={ring:s.rings.length, big:(s.popups.filter(p=>p.text==='−4')[0]||{}).size, shake:s.shake};
      s.ev.clang(e); s.blast(e); s.k.x=e.x; s.k.y=e.y; s.alive().forEach(q=>{ q.cnt=1; }); s.enemyTurn();
      out.got=got.slice(); return out; })()""")
    ok(r['ring'] >= 1 and r['big'] and r['big'] > 20 and r['shake'] > 0, '当たり：わ・大きい 数字（−4）・小さな ゆれ', r)
    ok(all(n in r['got'] for n in ['dHit', 'dClang', 'dBoom', 'dAtk', 'dHurt']), 'できごと → 音（当たり・カキン・ばくはつ・テキの こうげき・いたい）', r['got'])
    pg.evaluate("(()=>{ const s=__hip.sim(); s.hearts=5; s.enemies.forEach(q=>{ q.dead=true; }); s.cleared=true; s.phase={kind:'clear',t:0}; })()"); pg.wait_for_timeout(1000)
    ok(pg.is_visible('#dg-veil'), 'クリアの まく')
    pg.click('#dg-cards .pcard >> nth=0'); pg.click('#dg-cards .pcard >> nth=0'); pg.wait_for_timeout(250)
    ok(pg.is_visible('#dg-banner') and pg.inner_text('#dg-banner-main') == 'B2' and 'テキ' in pg.inner_text('#dg-banner-sub'), 'フロアの はじめの「B2」帯', pg.inner_text('#dg-banner'))
    pg.screenshot(path=str(SHOTS / 'dgn-c6-floor.png'))
    pg.wait_for_timeout(1300)
    ok(not pg.is_visible('#dg-banner'), '帯は 1.2秒で きえる')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    # へらす うごき（prefers-reduced-motion）：ゆれ・とびだし なし（sim.calm）・帯は うすく 出るだけ
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce', has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler); ctx.add_init_script(SEEN)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(300)
    pg.evaluate('window.__hipSeed=4242; __hip.startDungeon(null)'); pg.wait_for_timeout(300)
    r = pg.evaluate("""(()=>{ const s=__hip.sim(); return [s.calm, getComputedStyle(document.getElementById('dg-banner')).animationName]; })()""")
    ok(r[0] is True and r[1] == 'dgBanFade', 'へらす うごき：sim.calm・帯は ふわっと 出るだけ', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    # 3つの 大きさ：当たりの 数字・わ・帯（写真）
    for (w, h) in [(320, 568), (375, 667), (390, 844)]:
        tag = '%dx%d' % (w, h)
        ctx, pg, errs = open_page(b, w=w, h=h, dpr=2)
        pg.evaluate('window.__hipSeed=31337; __hip.startDungeon(null)'); pg.wait_for_timeout(300)
        pg.evaluate("(()=>{ const s=__hip.sim(); s.floor=11; s.cleared=true; s.phase=null; __hip.nextFloor(); })()"); pg.wait_for_timeout(350)
        pg.evaluate("(()=>{ const s=__hip.sim(); const a=s.alive(); s.pw=5; a[0].hp=20; a[0].max=20; s.damage(a[0], 5); if(a[1]) s.damage(a[1], 2); })()"); pg.wait_for_timeout(120)
        ok(pg.is_visible('#dg-banner') and pg.inner_text('#dg-banner-main') == 'B12', tag + ' 帯「B12」', pg.inner_text('#dg-banner'))
        bb = pg.locator('#dg-banner').bounding_box()
        ok(bb['x'] >= -0.5 and bb['x'] + bb['width'] <= w + 0.5 and pg.evaluate("document.getElementById('dg-banner-main').scrollWidth <= document.getElementById('dg-banner').clientWidth"), tag + ' 帯が はみ出さない', bb)
        pg.screenshot(path=str(SHOTS / ('dgn-c6-%s.png' % tag)))
        hb = pg.evaluate("[...document.querySelectorAll('.hud > *')].filter(e=>!e.hidden && e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(); return [r.left, r.right];})")
        ok(all(hb[i][1] <= hb[i + 1][0] + 0.5 for i in range(len(hb) - 1)), tag + ' 上の列が 重ならない', hb)
        pg.evaluate("__hip.finishDungeon('quit')"); pg.wait_for_timeout(200); pg.click('#btn-dres-title'); pg.wait_for_timeout(150)
        pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
        hw = pg.locator('#btn-dgn-howto').bounding_box(); nb = pg.locator('#btn-dgn-new').bounding_box()
        ok(hw['y'] + hw['height'] <= h + 0.5 and nb['y'] + nb['height'] <= hw['y'] + 0.5, tag + ' 入口：「はじめる」と「遊び方」が 重ならず 画面に 入る', [nb, hw])
        bad = pg.evaluate("""(()=>{ const st=document.querySelector('.kyb-stamp'); if(!st||st.classList.contains('kyb-hide')||!st.getClientRects().length) return null; const a=st.getBoundingClientRect();
          return [...document.querySelectorAll('#scr-dgn button')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()).filter(r=>!(r.right<=a.left||r.left>=a.right||r.bottom<=a.top||r.top>=a.bottom)).length || null; })()""")
        ok(not bad, tag + ' 入口：刻印が ボタンに 重ならない', bad)
        if w == 320: pg.screenshot(path=str(SHOTS / 'dgn-c6-gate-320.png'))
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()

    print('[まとまり 7：数字（ボットで 決めた）・すりぬけ 3000発]')
    ctx, pg, errs = open_page(b)
    r = run(pg, """const s=mk({enemies:[['pomu',180,300,6,1],['pomu',60,100,3,0]]}); s.enemies.forEach(e=>{ e.cnt=1; }); s.k.x=180; s.k.y=300; s.enemyTurn();
      const t=mk({enemies:[['pomu',180,300,3,0]]}); t.enemies[0].cnt=1; t.k.x=180; t.k.y=300; t.enemyTurn();
      return [5-s.hearts, 5-t.hearts, D.budget(1), D.budget(10), D.budget(24), D.BOSSES[1].hp, D.ETYPES.boss.cntB, D.ETYPES.boss.cnt];""")
    ok(r == [2, 1, 3, 12, 26, 160, 5, 3], 'つよい テキ（金の ふち）の こうげきは ハート −2・ふつうは −1／予算 2＋1.0f／ボス HP 160・小わざ 3・大わざ ★5', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    out = subprocess.run(['node', str(REPO / 'tools' / 'dtunnel.js'), '3000'], capture_output=True, text=True)
    try: r = json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: r = {'err': out.stderr[-400:]}
    ok(r.get('shots') == 3000 and r.get('bad') == 0 and r.get('tmax', 99) <= 9.01 and r.get('hits', 0) > 1000,
       'すりぬけ 0：ちから ぜんぶ 最大（まるまる・ほうき星・つらぬき…）で でたらめ 3000発・かべ／箱／テキの まる・止まるまで %.2f 秒' % r.get('tmax', 99), r)

    # キットなしでも ダンジョンが 遊べる（spec 17 の さいご）
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, lambda route: route.abort()); ctx.add_init_script(SEEN)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errs.append(m.text))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(400)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(150); pg.evaluate('window.__hipSeed=4242'); pg.click('#btn-dgn-new'); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{ const s=__hip.sim(); s.shoot(-1.2, 0.8); })()"); pg.wait_for_timeout(2500)
    ok(screen(pg) == 'play' and simv(pg, 's.totalShots') == 1 and pg.locator('.kyb-bar,.kyb-stamp').count() == 0, 'キットなしでも ダンジョンが 遊べる（帯・刻印なし）')
    ok(not errs, 'キットなし エラー 0', errs)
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
        pg.evaluate("(()=>{ const s=__hip.sim(); s.floor=10; s.load(HippariDungeon.genFloor(s.seed,10)); })()"); pg.evaluate('__hip.nextFloor'); pg.wait_for_timeout(100)
        pg.evaluate("(()=>{ const s=__hip.sim(); s.floor=9; s.cleared=true; s.phase=null; __hip.nextFloor(); })()"); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.getElementById('dg-bar').scrollWidth <= document.getElementById('dg-bar').clientWidth + 1") and pg.is_visible('#dg-boss'), tag + ' ボスの HP バーが はみ出さない')
        pg.evaluate("(()=>{ const s=__hip.sim(); s.acorns.enemy=40; s.bosses=1; s.takePow('crit'); s.takePow('spring'); __hip.finishDungeon('dead'); })()"); pg.wait_for_timeout(300)
        rb = pg.locator('#btn-dres-retry').bounding_box(); tb = pg.locator('#btn-dres-title').bounding_box()
        ok(rb['y'] + rb['height'] <= h + 0.5 and tb['y'] + tb['height'] <= h + 0.5, tag + ' 結果：「もう一回」と「タイトルへ」が 画面に 入る', [rb, tb])
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()

    b.close()

print('\nぜんぶ OK（NG 0）' if not fails else '\nNG %d 件:\n  ' % len(fails) + '\n  '.join(fails))
sys.exit(1 if fails else 0)
