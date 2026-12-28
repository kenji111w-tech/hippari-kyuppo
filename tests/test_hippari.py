#!/usr/bin/env python3
"""ひっぱりキュッポ の確かめ（Playwright・chromium）。
使い方: python3 tests/test_hippari.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/title.png・select.png・play.png・clear.png・result.png（390x844）・card.png"""
import functools, http.server, os, pathlib, socketserver, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots'
SHOTS.mkdir(exist_ok=True)
STAGE31_65_HASH = 3710442194   # 31〜65（36・52・65 と、Fable の 見直しで 作り直した 32・38・55・58・62、改善 2612 の しかけ直し 53・60・63 を のぞく）の データ（v2.1 から かえない）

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

def open_page(b, kit='local', query='', w=390, h=844, seen=True, mobile=True, dpr=1):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=mobile, is_mobile=mobile,
                        locale='ja-JP', timezone_id='Asia/Tokyo', accept_downloads=True)
    if kit == 'off': ctx.route(KIT.PATTERN, lambda r: r.abort())
    else: ctx.route(KIT.PATTERN, KIT._sync_handler)
    if seen: ctx.add_init_script(SEEN)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    def con(m):
        if m.type != 'error': return
        url = (m.location or {}).get('url', '')
        if kit == 'off' and url.startswith(KIT.PREFIX): return
        errs.append(m.text)
    pg.on('console', con)
    pg.goto(BASE + query, wait_until='load')
    pg.wait_for_timeout(600)
    return ctx, pg, errs

def screen(pg): return pg.evaluate('__hip.screen()')
def simv(pg, expr): return pg.evaluate('(()=>{const s=__hip.sim();return ' + expr + '})()')
def wpt(pg, x, y):
    """ゲームの座標 → 画面の座標"""
    box = pg.locator('#cv').bounding_box(); k = box['width'] / 360
    return box['x'] + x * k, box['y'] + y * k
def pull(pg, x0, y0, dx, dy, release=True):
    """(x0,y0) を押して (dx,dy) だけ ずらして はなす（ゲームの座標）"""
    sx, sy = wpt(pg, x0, y0); ex, ey = wpt(pg, x0 + dx, y0 + dy)
    pg.mouse.move(sx, sy); pg.mouse.down(); pg.mouse.move(ex, ey, steps=6)
    if release: pg.mouse.up()
# ページの中で 自由なへやを作って 動かす
SIMJS = '''(def, f) => { const S=HippariSim; const s=new S.Sim({seed:1, stage:Object.assign({goal:{stars:1}, limit:9, pad:[180,480]}, def)}); return f(s, S); }'''
def run(pg, body, arg=None):
    return pg.evaluate('(__a)=>{const S=HippariSim; const mk=(def)=>new S.Sim({seed:1, stage:Object.assign({goal:{stars:1}, limit:9, pad:[180,480]}, def)}); const go=(s,T)=>{let t=0; while((s.k.moving||s.k.fall)&&t<(T||10)){s.step(1/240); t+=1/240;} return t;}; ' + body + '}', arg)

STAMP_JS = '''() => {
  const s = document.querySelector('.kyb-stamp'); if (!s) return ['刻印なし'];
  const r = s.getBoundingClientRect(), bad = [];
  document.querySelectorAll('button,a').forEach(e => {
    if (!e.getClientRects().length) return;
    const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') return;
    let p = e; while (p) { if (p.hidden) return; p = p.parentElement; }
    const q = e.getBoundingClientRect(); if (!q.width || !q.height) return;
    if (q.left < r.right && q.right > r.left && q.top < r.bottom + 4 && q.bottom + 4 > r.top) bad.push(e.id || e.className);
  });
  if (document.documentElement.scrollWidth > innerWidth + 0.5) bad.push('横スクロール');
  return bad;
}'''

with sync_playwright() as p:
    b = p.chromium.launch()

    print('[読みこみ・タイトル]')
    ctx, pg, errs = open_page(b, dpr=2)
    ok(screen(pg) == 'title', 'タイトル画面が出る')
    ok(pg.locator('meta[name="kyuppo-game"][content="hippari-kyuppo"]').count() == 1, 'meta kyuppo-game = hippari-kyuppo')
    ok(pg.locator('#other-games-slot .kyb-bar').count() == 1, '「ほかのゲーム」の帯が空き場所に入る')
    ok(pg.locator('#scr-play[data-kyuppo-play]').count() == 1, 'ゲーム画面に data-kyuppo-play')
    ok(pg.evaluate("!!document.querySelector('link[rel=manifest]') && !!document.querySelector('link[rel=apple-touch-icon]') && !!document.querySelector('link[href=\"css/kyu-ui.css\"]')"), 'manifest・ホーム画面アイコン・kyu-ui.css')
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(SHOTS / 'title.png'))
    ok(not errs, 'ページのエラー 0 件', errs)

    print('[ひっぱって 飛ばす]')
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(200)   # v3：エンドレスの ボタンは ない（中身は のこす）
    ok(screen(pg) == 'play', 'エンドレスでゲーム開始（__hip.start）')
    pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), 'ゲーム中は右下の刻印を隠す')
    # でたらめな へやの 箱・★に じゃまされないように（へやの 形は たねで 毎回 ちがう）
    pg.evaluate('(()=>{const s=__hip.sim(); s.holes=[]; s.rects=s.rects.filter(r=>r.kind==="wall"); s.stars.forEach(q=>{q.x=330;q.y=30;}); s.stars.length=Math.min(s.stars.length,1); s.k.x=180; s.k.y=300;})()')
    pull(pg, 100, 300, 40, 60, release=False)
    pg.wait_for_timeout(80)
    a = pg.evaluate('(()=>{const a=__hip.aim(); return a && {px:a.px, py:a.py, g:!!a.guide, hit:!!(a.guide&&a.guide.hit)}})()')
    ok(a and abs(a['px'] - 40) < 2 and abs(a['py'] - 60) < 2 and a['g'] and a['hit'], 'ずらしている間 ゴムと ねらいの点線（最初に ぶつかる所まで）が出る', a)
    ok(simv(pg, 's.shots') == 0, 'はなすまでは 飛ばない')
    pg.mouse.up(); pg.wait_for_timeout(30)
    st = simv(pg, '({n:s.shots, vx:s.k.vx, vy:s.k.vy, m:s.k.moving})')
    ok(st['n'] == 1 and st['m'], 'はなすと 1発 飛ぶ', st)
    ok(st['vx'] < -20 and st['vy'] < -20 and abs(st['vy'] / st['vx'] - 1.5) < 0.2, 'ずらした向き（右下）の はんたい（左上）へ 飛ぶ', st)
    pg.wait_for_function('!__hip.sim().k.moving && !__hip.sim().k.fall && !__hip.sim().roomT', timeout=11000); pg.wait_for_timeout(50)
    ok(not simv(pg, 's.k.moving') and simv(pg, 's.canShoot()'), '長く はね返って 止まり、次を打てる')
    # 短すぎると 取り消し
    pull(pg, 100, 300, 6, 8); pg.wait_for_timeout(50)
    ok(simv(pg, 's.totalShots') == 1, 'ずらしが 短いと 取り消し（打った数に数えない）')
    # 強さの頭打ち
    r = pg.evaluate('''(()=>{const S=HippariSim; const a=S.fromPull(0,60), b=S.fromPull(0,120), c=S.fromPull(0,400), d=S.fromPull(3,4);
      return [S.speedOf(a.pow), S.speedOf(b.pow), S.speedOf(c.pow), c.max, d, S.VMAX];})()''')
    ok(r[0] < r[1] and r[1] == r[2] == r[5] and r[3] and r[4] is None, '長く ひっぱるほど強い・%d で頭打ち（速さ %d）' % (120, r[5]), r)
    pg.evaluate('(()=>{const s=__hip.sim(); s.k.x=180; s.k.y=300;})()')
    pull(pg, 180, 200, 0, 300, release=False); pg.wait_for_timeout(50)
    a = pg.evaluate('(()=>{const a=__hip.aim(); return Math.hypot(a.px,a.py)})()')
    ok(abs(a - 120) < 0.5, '指を遠くまで ずらしても ゴムは 120 まで', a)
    pg.mouse.up(); pg.wait_for_timeout(30)
    ok(simv(pg, 's.lastPow') == 1 and simv(pg, 'Math.hypot(s.k.vx,s.k.vy)') > r[5] * 0.85, 'いちばん強いと 最大の速さで 飛ぶ', simv(pg, '[s.lastPow, Math.hypot(s.k.vx,s.k.vy)]'))
    pg.wait_for_timeout(2500)
    pg.screenshot(path=str(SHOTS / 'play-endless.png'))
    ok(not errs, 'プレイ中 エラー 0', errs)

    print('[はね返り・止まる・しかけ]')
    r = run(pg, '''const s=mk({}); s.k.x=180; s.k.y=300; s.shoot(0, 0.6); const v0=s.k.vx; let flip=null;
      for(let i=0;i<240*3 && s.k.moving;i++){ s.step(1/240); if(flip==null && s.k.vx<0) flip={vx:s.k.vx, x:s.k.x}; }
      return {v0, flip};''')
    ok(r['flip'] and r['flip']['vx'] < 0 and r['v0'] * 0.8 < abs(r['flip']['vx']) < r['v0'] * 0.93, 'かべで はね返る（はね返り 0.9・少し 速さが へる）', r)
    r = run(pg, '''const out=[]; for(let i=0;i<24;i++){ const s=mk({}); s.k.x=180; s.k.y=i%2?280:500; let nb=0; const ob=s.bounce; s.bounce=function(h,e,a,b){const v=ob.call(this,h,e,a,b); if(v>0) nb++; return v;};
        s.shoot(i/24*6.283+0.013, 1); let t=0, slow=null; while(s.k.moving&&t<12){ s.step(1/240); t+=1/240; if(slow==null && Math.hypot(s.k.vx,s.k.vy)<S.SLOW_V) slow=t; } out.push([t, nb, t-slow]); }
      const av=(j)=>out.reduce((a,b)=>a+b[j],0)/out.length; return {t:av(0), nb:av(1), tail:Math.max(...out.map(o=>o[2])), tmax:Math.max(...out.map(o=>o[0]))};''')
    ok(4 <= r['t'] <= 6.5 and r['nb'] >= 7.5 and r['tail'] < 0.4, 'いちばん強く打つと 長く すべる（一筆書き）：平均 %.1f 秒・はね返り %.1f 回・おそくなってから %.2f 秒で止まる' % (r['t'], r['nb'], r['tail']), r)
    r = run(pg, '''const R=S.rng(11); let bad=0, vmax=0;
      for(let k=0;k<120;k++){ const d=k%2?HippariStages.room(k%30):S.genRoom(1+k%30, S.rng(k)); const s=new S.Sim({seed:k+1, stage:d}); s.shoot(R()*6.283, R()<0.6?1:R()); let t=0;
        while((s.k.moving||s.k.fall)&&t<10){ s.step(1/240); t+=1/240; if(!s.k.moving) continue; vmax=Math.max(vmax, Math.hypot(s.k.vx,s.k.vy));
          if(s.k.x<S.M||s.k.x>S.W-S.M||s.k.y<S.M||s.k.y>S.H-S.M) bad++;
          for(const q of s.rects){ if(q.alive && q.kind!=='wall' && s.k.x>q.x+2 && s.k.x<q.x+q.w-2 && s.k.y>q.y+2 && s.k.y<q.y+q.h-2) bad++; } } }
      return {bad, vmax};''')
    ok(r['bad'] == 0 and r['vmax'] <= 1300.5, 'いちばん速くても かべ・箱を すりぬけない（120発・最大の速さ %.0f）' % r['vmax'], r)
    S_HARD = pg.evaluate('HippariSim.HARD_T') + 0.01
    r = run(pg, '''const R=S.rng(5), out=[], drift=[];
      for(let k=0;k<60;k++){ const s=new S.Sim({seed:k+1, stage:HippariStages.room(k%30)}); s.k.x=60+R()*240; s.k.y=60+R()*440;
        s.shoot(R()*6.283, R()<0.4?1:R()); const t=go(s,15); out.push(t);
        const x=s.k.x, y=s.k.y; for(let i=0;i<480;i++) s.step(1/240); drift.push(Math.hypot(s.k.x-x, s.k.y-y)); }
      return {max:Math.max(...out), avg:out.reduce((a,b)=>a+b)/out.length, drift:Math.max(...drift)};''')
    ok(r['max'] <= S_HARD, '60発（30ステージ・でたらめ）で 毎回 %.2f 秒以内に止まる（平均 %.2f 秒・%g 秒以内）' % (r['max'], r['avg'], S_HARD), r)
    ok(r['drift'] < 1e-9, '止まったあと ぷるぷる しない（2秒で %.6f）' % r['drift'], r)
    r = run(pg, '''const s=mk({blocks:[[12,150,336,20]]}); s.k.x=180; s.k.y=400; const P=s.predict(-Math.PI/2, 0.8);
      s.shoot(-Math.PI/2, 0.8); while(s.k.moving && !s.firstHit) s.step(1/240); return {p:P.hit, a:s.firstHit};''')
    ok(r['p'] and abs(r['p']['x'] - r['a']['x']) < 0.01 and abs(r['p']['y'] - r['a']['y']) < 0.01 and r['p']['ang'] > 0, 'ガイドの「最初に ぶつかる所」と はね返る向きが 本物と同じ', r)
    r = run(pg, '''const s=mk({stars:[[180,300],[180,200],[60,60]]}); s.shoot(-Math.PI/2, 0.7); go(s); return [s.starsGot, s.maxCombo, s.score];''')
    ok(r[0] == 2 and r[1] == 2 and r[2] == 300, '★にふれると とれる。1回で2つ → 2コンボ（100＋200点）', r)
    r = run(pg, '''const s=mk({goal:{combo:2}, stars:[[180,300],[60,60],[300,60]]}); s.shoot(-Math.PI/2, 0.5); go(s); return [s.starsGot, s.stars[0].got, s.score];''')
    ok(r == [0, False, 0], 'コンボのお題：1回で 2つに足りないと ★が もどる', r)
    r = run(pg, '''const s=mk({holes:[[180,300,24]], stars:[[60,60]]}); s.shoot(-Math.PI/2, 0.8); go(s); return [s.falls, s.k.x, s.k.y, s.k.moving, s.shots, s.canShoot()];''')
    ok(r == [1, 180, 480, False, 1, True], 'あなに落ちると その1回は終わり、スタート台へ もどる', r)
    r = run(pg, '''const a=mk({breaks:[[12,200,336,20]]}); a.shoot(-Math.PI/2, 1); let my=999; while(a.k.moving){ a.step(1/240); my=Math.min(my, a.k.y); } const b=mk({breaks:[[12,380,336,20]]}); b.shoot(-Math.PI/2, 0.02); go(b);
      return [a.breaksN, my<200, b.breaksN, b.k.y>400];''')
    ok(r == [1, True, 0, True], 'われる箱：強く当てると われて つきぬける・弱いと はね返る', r)
    r = run(pg, '''const s=mk({sw:[[180,300,0]], gates:[[12,150,336,18,0]]}); s.shoot(-Math.PI/2, 1); let my=999; while(s.k.moving){ s.step(1/240); my=Math.min(my, s.k.y); } return [s.switches[0].on, s.rects.filter(r=>r.kind==='gate')[0].alive, my<150];''')
    ok(r == [True, False, True], 'スイッチに ふれると とびらが 消える', r)
    r = run(pg, '''const s=mk({movers:[[100,200,60,18,80,0,2]]}); const x0=s.rects[4].x; for(let i=0;i<480;i++) s.step(1/240); const x1=s.rects[4].x;
      s.k.x=40; s.k.y=480; s.shoot(0, 0.5); for(let i=0;i<60;i++) s.step(1/240); return [x0, x1, s.rects[4].x];''')
    ok(r[0] == r[1] and r[2] != r[1], 'うごく箱は キュッポが 止まっている間は 止まり、飛ぶと うごく', r)
    r = run(pg, '''const s=mk({fans:[[12,150,336,80,0]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.7); go(s); return s.k.x;''')
    ok(r > 210, 'かぜの帯で 横に おし流される（x %.0f）' % r, r)
    r = run(pg, '''const s=mk({pads:[[180,250,16]]}); s.k.x=180; s.k.y=400; s.shoot(-Math.PI/2, 0.35); let mx=0; for(let i=0;i<240*3&&s.k.moving;i++){ s.step(1/240); if(s.k.vy>0) mx=Math.max(mx, s.k.vy);} return mx;''')
    ok(r >= 540, 'ぽよん台は 弱く当てても 強く はじく（%.0f）' % r, r)
    r = pg.evaluate('''(()=>{const S=HippariSim, T=HippariStages; const run=()=>{const s=new S.Sim({seed:5, stage:T.room(29)}); const o=[];
      for(let i=0;i<6;i++){ s.shoot(i*1.1, (i%4)/4+0.1); while(s.k.moving||s.k.fall) s.step(1/240); o.push(s.k.x.toFixed(6)+','+s.k.y.toFixed(6)); } return JSON.stringify([o, s.score]);}; return run()===run();})()''')
    ok(r, '同じ操作なら 物理も同じ結果（決まった計算）')

    print('[エンドレス：へやが つづく]')
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(100)
    r0 = simv(pg, '[s.room, s.rooms, s.limit, s.stars.length]')
    pg.evaluate('(()=>{const s=__hip.sim(); s.stars.forEach(q=>q.got=true); s.checkClear();})()')
    pg.wait_for_timeout(1300)
    r1 = simv(pg, '[s.room, s.rooms, s.shots, s.stars.filter(q=>!q.got).length>0]')
    ok(r0[0] == 1 and r1[:3] == [2, 1, 0] and r1[3], 'へやの ★を ぜんぶ とると つぎの へや（点＝へやの数）', [r0, r1])
    ok('へや2' in pg.inner_text('#goal-no') and pg.inner_text('#score') == '1', '帯に へやの番号・点はへやの数', [pg.inner_text('#goal-no'), pg.inner_text('#score')])
    r = pg.evaluate('''(()=>{const S=HippariSim, R=S.rng(3); const a=[]; for(const k of [1,4,8,12,16,24]){ const d=S.genRoom(k, R); a.push([d.limit, d.stars.length, (d.holes||[]).length]); } return a;})()''')
    ok(r[0][2] == 0 and r[-1][2] == 4 and r[-1][0] < r[0][0] + 2 and r[-1][0] - r[-1][1] < r[0][0] - r[0][1], 'へやが進むと あなが ふえ、打てる数の よゆうが へる', r)
    # 使いきる → 結果
    pg.evaluate('(()=>{const s=__hip.sim(); s.shots=s.limit-1; s.holes=[]; s.k.x=180; s.k.y=480;})()')
    pull(pg, 180, 300, 0, 20);
    pg.wait_for_function('__hip.screen()==="result"', timeout=8000)
    ok('なくなった' in pg.inner_text('#res-reason'), 'へやで 打てる数を 使いきると おしまい', pg.inner_text('#res-reason'))
    ok(pg.inner_text('#res-num') == '1へや' and pg.is_visible('#res-newbest'), '結果は へやの数・★自己ベスト更新', pg.inner_text('#res-num'))
    ok(pg.inner_text('#res-grade').startswith('D') or 'D' in pg.inner_text('#res-grade'), 'ランクが出る', pg.inner_text('#res-grade'))
    ok(pg.evaluate("localStorage.getItem('hippari.best')") == '1', 'hippari.best に保存')
    r = pg.evaluate('[0,1,2,3,4,5,6,9,10,20].map(n=>__hip.rankOf(n)[0]).join("")')
    ok(r == 'DDCCBBAASS', 'ランクの線（v2）：S 10へや・A 6・B 4・C 2', r)
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(SHOTS / 'result.png'))
    with pg.expect_download(timeout=5000) as dl:
        pg.click('#btn-save')
    d = dl.value
    data = open(d.path(), 'rb').read()
    ok(data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) > 20000, '「結果を画像で保存」で PNG（%d バイト）' % len(data))
    ok(d.suggested_filename.startswith('hippari-kyuppo-') and d.suggested_filename.endswith('-1.png'), 'ファイル名に点数', d.suggested_filename)
    open(SHOTS / 'card.png', 'wb').write(data)
    t0 = time.perf_counter()
    pg.click('#btn-retry')
    pg.wait_for_function('__hip.screen()==="play" && __hip.sim().rooms===0 && __hip.sim().totalShots===0', timeout=3000, polling=16)
    dt = time.perf_counter() - t0
    ok(dt < 0.5, '「もう一回」から %.0f ms でゲームが動きだす（0.5秒以内）' % (dt * 1000))
    inner = pg.evaluate("(()=>{const t=performance.now(); document.getElementById('btn-title').click(); document.getElementById('btn-retry').click(); return window.__hipStartedAt - t})()")
    ok(inner < 50, 'ページの中の再開処理 %.1f ms' % inner)
    ok(not errs, '結果・もう一回 エラー 0', errs)
    ctx.close()

    print('[自己ベストの保存と読みこみ・音の設定]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.best','12')")
    pg.click('#btn-sound')
    pg.reload(); pg.wait_for_timeout(500)
    ok(pg.evaluate("localStorage.getItem('hippari.best')") == '12' and '12' not in pg.inner_text('#scr-title'), '開き直しても エンドレスの 自己ベストは のこる（v3：表示は しない）')
    ok(pg.inner_text('#btn-sound') == '音 オン' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.settings')).mute") is False, '音のオンオフが保存される')
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(100)
    pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(200)
    ok(pg.evaluate("localStorage.getItem('hippari.best')") == '12', '低い点では 自己ベストは変わらない')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[やめる（たしかめ つき）]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify({1:3,2:2}))")
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_timeout(200)
    bq = pg.locator('#btn-quit').bounding_box(); gb = pg.locator('#goalbar').bounding_box()
    ok(pg.is_visible('#btn-quit') and 'やめる' in pg.inner_text('#btn-quit') and bq['y'] + bq['height'] <= gb['y'] + 1 and gb['y'] - (bq['y'] + bq['height']) < 20,
       'ゲーム中 お題の帯の すぐ上に「やめる」ボタン', [pg.inner_text('#btn-quit'), bq, gb])
    pull(pg, 270, 480, 0, 90); pg.wait_for_timeout(150)
    pg.click('#btn-quit'); pg.wait_for_timeout(100)
    ok(pg.is_visible('#quit-modal') and 'やめる？' in pg.inner_text('#quit-modal') and pg.is_visible('#quit-yes') and pg.is_visible('#quit-no'), '「やめる」→ たしかめ（はい／つづける）が出る', pg.inner_text('#quit-modal'))
    t0 = simv(pg, '[s.t, s.k.x, s.k.y]'); pg.wait_for_timeout(300); t1 = simv(pg, '[s.t, s.k.x, s.k.y]')
    ok(t0 == t1, 'たしかめの間は ゲームが止まる', [t0, t1])
    pg.click('#quit-no'); pg.wait_for_timeout(250)
    ok(not pg.is_visible('#quit-modal') and screen(pg) == 'play' and simv(pg, 's.t') > t1[0], '「つづける」で もどって 続きが動く')
    pg.click('#btn-quit'); pg.wait_for_timeout(100); pg.click('#quit-yes'); pg.wait_for_timeout(250)
    ok(screen(pg) == 'select' and not pg.is_visible('#quit-modal'), 'ステージで「はい」→ ステージえらびへ', screen(pg))
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))") == {'1': 3, '2': 2}, 'やめても クリアには ならない（★の記録は そのまま）', pg.evaluate("localStorage.getItem('hippari.stars')"))
    pg.evaluate("localStorage.setItem('hippari.best','5')")
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(150)
    pg.click('#btn-quit'); pg.wait_for_timeout(100)
    ok('タイトル' in pg.inner_text('#quit-text'), 'エンドレス：たしかめに「タイトルに もどる」', pg.inner_text('#quit-text'))
    pg.click('#quit-yes'); pg.wait_for_timeout(250)
    ok(screen(pg) == 'title' and pg.evaluate("localStorage.getItem('hippari.best')") == '5', 'エンドレスで「はい」→ タイトルへ（ベストは そのまま）', screen(pg))
    pg.click('#btn-daily'); pg.wait_for_timeout(150)
    pg.click('#btn-quit'); pg.wait_for_timeout(100)
    ok('おしまい' in pg.inner_text('#quit-text') and '半分' in pg.inner_text('#quit-text'), '今日のダンジョン：やめると 今日の分は おしまい（どんぐり 半分）と出る', pg.inner_text('#quit-text'))
    pg.click('#quit-yes'); pg.wait_for_timeout(250)
    ok(screen(pg) == 'dres' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg.daily')).done") is True, '今日のダンジョンで「はい」→ 結果・今日の記録（1日1回）', screen(pg))
    pg.click('#btn-dres-title'); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.getElementById('btn-daily').classList.contains('done')") and '今日の記録 B1' in pg.inner_text('#daily-sub'), 'タイトルに 今日の記録', pg.inner_text('#daily-sub'))
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[やり直す]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify({1:3,2:2}))")
    pg.evaluate('__hip.start("stage", 3)'); pg.wait_for_timeout(200)
    bq = pg.locator('#btn-quit').bounding_box(); br = pg.locator('#btn-redo').bounding_box(); gb = pg.locator('#goalbar').bounding_box()
    ok(pg.is_visible('#btn-redo') and 'やり直す' in pg.inner_text('#btn-redo') and abs(br['y'] - bq['y']) < 2 and br['x'] >= bq['x'] + bq['width'] - 0.5 and br['y'] + br['height'] <= gb['y'] + 1,
       'ゲーム中「やめる」の となりに「↻ やり直す」（同じ 行・お題の帯に かからない）', [bq, br, gb])
    pg.evaluate('window.__oldSim=__hip.sim()')
    pg.click('#btn-redo'); pg.wait_for_timeout(150)
    ok(not pg.is_visible('#quit-modal') and screen(pg) == 'play' and pg.evaluate('__hip.sim()!==window.__oldSim') and pg.inner_text('#goal-no') == '3', 'まだ 打っていなければ たしかめ なしで すぐ やり直す（同じ ステージ）')
    pull(pg, 270, 480, 0, 90); pg.wait_for_timeout(200)
    pg.evaluate('window.__oldSim=__hip.sim()')
    pg.click('#btn-redo'); pg.wait_for_timeout(100)
    ok(pg.is_visible('#quit-modal') and 'やり直す？' in pg.inner_text('#quit-modal') and 'ステージ3' in pg.inner_text('#quit-text'), '打ったあとは たしかめ「やり直す？」（はい／つづける）', pg.inner_text('#quit-modal'))
    t0 = simv(pg, '[s.t, s.k.x, s.k.y]'); pg.wait_for_timeout(250); t1 = simv(pg, '[s.t, s.k.x, s.k.y]')
    ok(t0 == t1, 'たしかめの間は ゲームが止まる', [t0, t1])
    pg.click('#quit-no'); pg.wait_for_timeout(150)
    ok(screen(pg) == 'play' and pg.evaluate('__hip.sim()===window.__oldSim') and simv(pg, 's.totalShots') == 1, '「つづける」で そのまま つづく')
    pg.click('#btn-redo'); pg.wait_for_timeout(100); pg.click('#quit-yes'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play' and pg.evaluate('__hip.sim()!==window.__oldSim') and simv(pg, 's.totalShots') == 0 and pg.inner_text('#goal-no') == '3' and pg.inner_text('#goal-left') == str(pg.evaluate('HippariStages.list[2].limit')),
       '「はい」→ ステージ3 を さいしょから（のこり数も もとどおり）', pg.inner_text('#goal-left'))
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))") == {'1': 3, '2': 2}, 'やり直しは クリアにも 失敗にも ならない（記録は そのまま）')
    pg.evaluate("localStorage.setItem('hippari.best','0')")
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(150)
    pg.evaluate('(()=>{const s=__hip.sim(); s.rooms=3;})()')
    pg.evaluate('window.__oldSim=__hip.sim()')
    pg.click('#btn-redo'); pg.wait_for_timeout(100)
    ok(pg.is_visible('#quit-modal') and 'あたらしい エンドレス' in pg.inner_text('#quit-text'), 'エンドレス：たしかめ「あたらしい エンドレスを はじめる」', pg.inner_text('#quit-text'))
    pg.click('#quit-yes'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play' and pg.evaluate('__hip.sim()!==window.__oldSim') and simv(pg, 's.rooms') == 0 and pg.evaluate("localStorage.getItem('hippari.best')") == '3', 'エンドレス：あたらしく はじまる・ここまでの へや数は ベストに', pg.evaluate("localStorage.getItem('hippari.best')"))
    pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(100)
    pg.evaluate('__hip.start("daily")'); pg.wait_for_timeout(150)
    ok(not pg.is_visible('#btn-redo') and pg.is_visible('#btn-quit'), '今日の1回では「やり直す」を 出さない（1日1回）')
    pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(100)
    # ステージ失敗の 結果：大きな「もう一回」
    pg.evaluate('__hip.start("stage", 2)'); pg.wait_for_timeout(150)
    ok(pg.is_visible('#btn-redo'), 'ステージに もどると「やり直す」が また出る')
    pg.evaluate('__hip.finish("shots")'); pg.wait_for_timeout(900)
    rb = pg.locator('#btn-retry').bounding_box()
    ok(pg.inner_text('#btn-retry') == 'もう一回' and 'primary' in pg.get_attribute('#btn-retry', 'class') and rb['height'] >= 48 and rb['width'] >= 200 and rb['y'] + rb['height'] <= 844,
       'ステージ失敗の 結果に 大きな「もう一回」', [pg.inner_text('#btn-retry'), rb])
    pg.click('#btn-retry'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '2', '「もう一回」で 同じ ステージ')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[今日のダンジョン（今日の1回 の かわり）]')
    seeds = []
    for i in range(2):
        ctx, pg, errs = open_page(b)
        ok('今日のダンジョン' in pg.inner_text('#btn-daily') and '今日の1回' not in pg.inner_text('#scr-title') and 'まだ' in pg.inner_text('#daily-sub'), 'タイトルに「今日のダンジョン」（まだ）・「今日の1回」は ない', pg.inner_text('#btn-daily'))
        pg.click('#btn-daily'); pg.wait_for_timeout(200)
        ok(screen(pg) == 'play' and pg.evaluate('__hip.daily()') and '今日のダンジョン' in pg.inner_text('#mode-tag') and simv(pg, 's.floor') == 1, '今日のダンジョン が B1 から 始まる（%d回目の端末）' % (i + 1))
        seeds.append((simv(pg, 's.seed'), simv(pg, 'JSON.stringify(s.def)'), simv(pg, 'JSON.stringify(s.cards(0))')))
        if i == 0:
            pg.reload(); pg.wait_for_timeout(400)
            ok('つづき B1' in pg.inner_text('#daily-sub'), 'とじても 今日のうちは「つづき」', pg.inner_text('#daily-sub'))
            pg.click('#btn-daily'); pg.wait_for_timeout(200)
            ok(screen(pg) == 'play' and pg.evaluate('__hip.daily()') and simv(pg, 's.seed') == seeds[0][0], 'つづきから 同じ 今日のダンジョン')
            pg.evaluate("localStorage.setItem('hippari.dg', JSON.stringify({acorns:0,best:{floor:0,score:0},runs:0}))")
            pg.evaluate('(()=>{const s=__hip.sim(); s.acorns.enemy=13; s.hearts=0; __hip.finishDungeon("dead");})()'); pg.wait_for_timeout(200)
            r = pg.evaluate('__hip.result()')
            ok(screen(pg) == 'dres' and '今日のダンジョン' in pg.inner_text('#dres-mode') and r['got'] == 6 and r['full'] == 13 and pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).acorns") == 6,
               '結果に「今日のダンジョン」・どんぐりは 半分（13 → 6）', [pg.inner_text('#dres-mode'), r.get('got')])
            ok(pg.inner_text('#btn-dres-retry') == 'ダンジョンで もう一回' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.dg')).best.floor") == 0, '「ダンジョンで もう一回」・ダンジョンの ベストは かわらない', pg.inner_text('#btn-dres-retry'))
            pg.click('#btn-dres-title'); pg.wait_for_timeout(200)
            ok(pg.evaluate("document.getElementById('btn-daily').classList.contains('done')"), '終わったら「今日の記録」（1日1回）', pg.inner_text('#daily-sub'))
            pg.click('#btn-daily'); pg.wait_for_timeout(200)
            ok(screen(pg) == 'title', '同じ日は 2回目の 今日のダンジョン を始めない')
            pg.reload(); pg.wait_for_timeout(400)
            ok('今日の記録' in pg.inner_text('#daily-sub'), '開き直しても 今日の記録が残る', pg.inner_text('#daily-sub'))
        ok(not errs, 'エラー 0', errs)
        ctx.close()
    ok(seeds[0] == seeds[1], '同じ日付なら たね・へや・カードが 同じ（ちがう 端末でも）')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate("[__hip.jstDate(Date.UTC(2026,11,13,14,59)), __hip.jstDate(Date.UTC(2026,11,13,15,0)), __hip.dailySeed('2026-12-14')===__hip.dailySeed('2026-12-14'), __hip.dailySeed('2026-12-14')!==__hip.dailySeed('2026-12-15')]")
    ok(r == ['2026-12-13', '2026-12-14', True, True], '日付は日本時間（0時で切りかわる）・日がちがえば たねもちがう', r)
    r = pg.evaluate("(()=>{const S=HippariSim; const run=()=>{const s=new S.Sim({seed:__hip.dailySeed('2026-12-14')}); const o=[]; for(let k=0;k<5;k++){ o.push(JSON.stringify(s.def)); s.stars.forEach(q=>q.got=true); s.checkClear(); for(let i=0;i<300;i++) s.step(1/240);} return o.join('|');}; return run()===run();})()")
    ok(r, '同じたねなら つづく へやも 同じ')
    ctx.close()

    print('[遊び方]')
    ctx, pg, errs = open_page(b, seen=False)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
    ok(pg.is_visible('#tut'), 'はじめて遊ぶときは 遊び方（3ステップ）が出る')
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(150)
    ok(screen(pg) == 'dgn' and not pg.is_visible('#tut'), '3ステップのあと ダンジョンの 入口へ')
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    for kit in ('local', 'off'):
        ctx, pg, errs = open_page(b, kit=kit, query='?tutorial=1')
        pg.wait_for_timeout(400)
        ok(pg.is_visible('#tut'), '?tutorial=1 で遊び方が出る（キット%s）' % ('あり' if kit == 'local' else 'なし'))
        if kit == 'local':
            ok(pg.evaluate("typeof KyuppoBrand.onTutorial==='function' && KyuppoBrand.ready===true"), 'KyuppoBrand.onTutorial を登録')
        ok(not errs, 'エラー 0', errs)
        ctx.close()

    print('[キットが読めないとき]')
    ctx, pg, errs = open_page(b, kit='off')
    ok(pg.locator('.kyb-bar,.kyb-stamp').count() == 0, '帯・刻印は出ない')
    pg.evaluate('__hip.start("normal")'); pg.wait_for_timeout(150)
    pg.evaluate('(()=>{const s=__hip.sim(); s.holes=[];})()')
    pull(pg, 180, 300, 20, 60); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and simv(pg, 's.shots') == 1, 'キットなしでも 遊べる')
    pg.evaluate('__hip.finish("shots")'); pg.wait_for_timeout(100)
    pg.click('#btn-retry'); pg.wait_for_timeout(100)
    ok(screen(pg) == 'play', 'キットなしでも 結果→もう一回')
    ok(not errs, 'キットなし エラー 0', errs)
    ctx.close()

    print('[画面の大きさ・右下の刻印]')
    for (w, h) in [(320, 568), (375, 667), (390, 844)]:
        tag = '%dx%d' % (w, h)
        ctx, pg, errs = open_page(b, w=w, h=h)
        pg.wait_for_timeout(500)
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' タイトル：刻印がボタンに重ならない', bad)
        for bid in ('#btn-stage', '#btn-dungeon', '#btn-daily'):
            bb = pg.locator(bid).bounding_box()
            ok(bb and bb['y'] + bb['height'] <= h, tag + ' ' + bid + ' が最初の画面に入る', bb)
        pg.click('#btn-stage'); pg.wait_for_timeout(200)
        ok(screen(pg) == 'select', tag + ' ステージえらび')
        lb = pg.locator('#sel-grid button').last.bounding_box(); tb = pg.locator('#sel-tabs button').last.bounding_box()
        ok(lb['y'] + lb['height'] <= h and lb['x'] + lb['width'] <= w + 0.5 and tb['x'] + tb['width'] <= w + 0.5, tag + ' しょうの タブと 20ステージ（1ページ）が1画面に入る', [lb, tb])
        ok(pg.evaluate("[...document.querySelectorAll('#sel-tabs button')].every(b=>b.scrollWidth<=b.clientWidth+1)"), tag + ' タブの 文字が はみ出さない')
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' ステージえらび：刻印がボタンに重ならない', bad)
        pg.click('#sel-grid button >> nth=0'); pg.wait_for_timeout(300)
        gb = pg.locator('#goalbar').bounding_box(); cvb = pg.locator('#cv').bounding_box()
        ok(pg.is_visible('#goalbar') and cvb['y'] >= gb['y'] + gb['height'] - 1 and cvb['y'] + cvb['height'] <= h + 0.5 and cvb['x'] >= -0.5 and cvb['x'] + cvb['width'] <= w + 0.5, tag + ' ステージ：お題の帯と へやが画面に収まる', [gb, cvb])
        ok(pg.evaluate("document.getElementById('goalbar').scrollWidth <= document.getElementById('goalbar').clientWidth + 1"), tag + ' お題の帯が はみ出さない')
        hb = pg.evaluate("[...document.querySelectorAll('.hud > *')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom];})")
        ok(all(hb[i][1] <= hb[i + 1][0] + 0.5 for i in range(len(hb) - 1)) and hb[-1][1] <= w + 0.5 and pg.evaluate("[...document.querySelectorAll('.hud .iconbtn')].every(b=>b.scrollWidth<=b.clientWidth+1)"), tag + ' 上の列（やめる・やり直す・点・音）が 重ならず 画面に入る', hb)
        ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), tag + ' ゲーム中は刻印を隠す')
        pg.evaluate('__hip.finish("shots")')
        pg.wait_for_timeout(1000)
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' 結果：刻印がボタンに重ならない', bad)
        rb = pg.locator('#btn-retry').bounding_box()
        ok(rb['y'] + rb['height'] <= h, tag + ' 「もう一回」が最初の画面に入る', rb)
        pg.click('#btn-select'); pg.wait_for_timeout(200); pg.click('#btn-sel-back'); pg.wait_for_timeout(200)
        pg.click('#btn-howto'); pg.wait_for_timeout(200)
        nb = pg.locator('#tut-next').bounding_box()
        ok(nb['y'] + nb['height'] <= h, tag + ' 遊び方の「つぎへ」が画面に入る', nb)
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()

    print('[ステージ：えらぶ・お題・クリア・失敗・保存]')
    ctx, pg, errs = open_page(b)
    ok(pg.evaluate("localStorage.getItem('hippari.stars')") is None, 'はじめは ステージの記録なし')
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'select', 'タイトルの「ステージ」で ステージえらび')
    NST = pg.evaluate('HippariStages.COUNT')
    ok(NST >= 100, 'ステージは %d' % NST)
    ok(pg.locator('#sel-grid button').count() == 20 and pg.locator('#sel-tabs button').count() == -(-NST // 20), '1ページ 20ステージ・しょうの タブ %d' % -(-NST // 20), [pg.locator('#sel-grid button').count(), pg.locator('#sel-tabs button').count()])
    ok(pg.evaluate("[...document.querySelectorAll('#sel-grid button')].filter(b=>b.classList.contains('lock')).length") == 19, 'はじめは ステージ1 だけ遊べる')
    ok(pg.evaluate("[...document.querySelectorAll('#sel-tabs button')].map(b=>b.className.trim())") == ['on'] + ['lock'] * (-(-NST // 20) - 1), 'はじめは 1〜20 の タブ・ほかは まだ')
    pg.click('#sel-grid button >> nth=1', force=True); pg.wait_for_timeout(150)
    ok(screen(pg) == 'select', 'まだのステージは はじまらない')
    pg.click('#sel-grid button >> nth=0'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.is_visible('#goalbar'), 'ステージ1 が始まり お題が出る')
    lim = pg.evaluate('HippariStages.list[0].limit')
    ok('★を ぜんぶ' in pg.inner_text('#goal-text') and pg.inner_text('#goal-prog') == '★0/3' and pg.inner_text('#goal-left') == str(lim), 'お題・進み具合・のこり数', [pg.inner_text('#goal-text'), pg.inner_text('#goal-prog'), pg.inner_text('#goal-left')])
    # まっすぐ上へ：★2つ（2コンボ）
    pull(pg, 180, 300, 0, 80, release=False); pg.wait_for_timeout(100)
    pg.screenshot(path=str(SHOTS / 'play.png'))
    pg.mouse.up(); pg.wait_for_timeout(100)
    pg.wait_for_function('!__hip.sim().k.moving && !__hip.sim().k.fall', timeout=11000); pg.wait_for_timeout(50)
    ok(pg.inner_text('#goal-left') == str(lim - 1) and simv(pg, 's.starsGot') == 2, '打つと のこり数がへる・まっすぐ上の ★2つが とれる', [pg.inner_text('#goal-left'), simv(pg, 's.starsGot')])
    ok(pg.inner_text('#goal-prog') == '★2/3', '帯の進み ★2/3', pg.inner_text('#goal-prog'))
    pg.evaluate('(()=>{const s=__hip.sim(); const q=s.stars.find(q=>!q.got); s.k.x=q.x; s.k.y=q.y+80;})()')
    pull(pg, 180, 300, 0, 30)
    pg.wait_for_function('__hip.screen()==="result"', timeout=6000)
    ok('クリア' in pg.inner_text('#res-reason'), 'お題を達成すると クリア', pg.inner_text('#res-reason'))
    exp = pg.evaluate('HippariStages.stars(%d,%d)' % (lim - 2, lim))
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))") == {'1': exp}, 'hippari.stars に ★%d を保存（のこり %d/%d）' % (exp, lim - 2, lim), pg.evaluate("localStorage.getItem('hippari.stars')"))
    ok(pg.inner_text('#btn-retry') == 'つぎのステージ' and pg.is_visible('#btn-select'), '「つぎのステージ」「ステージえらび」が出る')
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(SHOTS / 'clear.png'))
    pg.click('#btn-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '2', '「つぎのステージ」で ステージ2')
    # 失敗：打てる数を使いきる
    pg.evaluate('(()=>{const s=__hip.sim(); s.shots=s.limit-1;})()')
    pull(pg, 180, 300, 0, 20); pg.wait_for_timeout(100)
    ok(not simv(pg, 's.canShoot()') and pg.inner_text('#goal-left') == '0', 'のこり 0 で もう打てない')
    pg.wait_for_function('__hip.screen()==="result"', timeout=10000)
    ok('なくなった' in pg.inner_text('#res-reason') and pg.inner_text('#btn-retry') == 'もう一回', 'ステージ失敗：打てる数が なくなった → もう一回', pg.inner_text('#res-reason'))
    ok('2' not in pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))"), '失敗したステージは 記録しない')
    pg.click('#btn-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '2', '「もう一回」で 同じステージ')
    # 保存の読みこみ
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify({'1':3,'2':1}))")
    pg.reload(); pg.wait_for_timeout(500)
    ok('★ 4' in pg.inner_text('#stage-sub'), 'タイトルに ★の合計', pg.inner_text('#stage-sub'))
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    cls = pg.evaluate("[...document.querySelectorAll('#sel-grid button')].slice(0,4).map(b=>b.className)")
    ok(cls == ['clear', 'clear', 'next', 'lock'], '開き直しても クリア・つぎ・まだ が出る', cls)
    pg.evaluate("__hip.start('stage', 2)"); pg.wait_for_timeout(100)
    pg.evaluate('(()=>{const s=__hip.sim(); s.targets.forEach(t=>t.hit=true); s.checkClear();})()')
    pg.wait_for_function('__hip.screen()==="result"', timeout=6000)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['2']") == 3 and pg.is_visible('#res-newbest'), '★が ふえたら 上書き・「★記録更新」')
    keys = pg.evaluate('Object.keys(localStorage)')
    ok(all(k.startswith('hippari.') for k in keys), 'localStorage のキーは hippari. だけ', keys)
    r = pg.evaluate('''(()=>{const S=HippariSim, T=HippariStages, bad=[];
      for(let i=0;i<T.COUNT;i++){ const d=T.room(i), s=new S.Sim({seed:1, stage:d}); const pad=s.pad;
        if(!(d.limit>0)) bad.push('limit'+(i+1));
        const objs=[].concat(s.stars, s.targets, s.flag?[s.flag]:[], s.switches);
        s.rects.forEach(r=>{ if(r.kind==='wall') return; objs.concat([pad]).forEach(o=>{ const cx=Math.max(r.x,Math.min(o.x,r.x+r.w)), cy=Math.max(r.y,Math.min(o.y,r.y+r.h)); if(Math.hypot(o.x-cx,o.y-cy)<14) bad.push('重なり'+(i+1)); }); });
        s.holes.forEach(h=>{ objs.concat([pad]).forEach(o=>{ if(Math.hypot(o.x-h.x,o.y-h.y)<h.r+12) bad.push('あな'+(i+1)); }); });
        objs.concat([pad]).forEach(o=>{ if(o.x<26||o.x>334||o.y<26||o.y>534) bad.push('はし'+(i+1)); });
      } return bad;})()''')
    ok(not r, '%dステージ すべて 打てる数あり・物が 箱・あな・かべに うまっていない' % NST, r)
    r = pg.evaluate('HippariSim.hashStr(JSON.stringify(HippariStages.list.slice(0,30)))')
    ok(r == 1146710434, 'ステージ 1〜30 は 前と まったく同じ（持ち主が 遊んで いる）', r)
    # 31〜：スタート台から 1発（一筆書き）で クリアできる（solution を ほんとうの ゲームの計算で）
    r = pg.evaluate('''(()=>{const S=HippariSim, T=HippariStages, bad=[], win=[];
      const clr=(d,a,p)=>{ const s=new S.Sim({seed:1, stage:d}); s.probe=true; s.shoot(a,p); let n=0; while((s.k.moving||s.k.fall)&&n<2400){ s.step(1/240); n++; } return s.goalDone(); };
      for(let i=30;i<T.COUNT;i++){ const d=T.room(i), sol=d.solution;
        if(!sol){ bad.push('solution なし '+(i+1)); continue; }
        const s=new S.Sim({seed:1, stage:d}); s.shoot(sol[0], sol[1]); let n=0; while(!s.over && n<240*12){ s.step(1/240); n++; }
        if(s.over!=='clear' || s.totalShots!==1) bad.push((i+1)+':'+s.over);
        if(!(d.limit>=2)) bad.push('limit '+(i+1));
        // まど：solution の マス（720×20）から つながる 1発クリアの マスが 8 以上
        const i0=Math.round(sol[0]/(2*Math.PI)*720), j0=Math.round(sol[1]*20), seen={}, q=[[i0,j0]]; let c=0; seen[i0+','+j0]=1;
        while(q.length && c<8){ const [a,b]=q.shift(); if(!clr(d, a/720*2*Math.PI, b/20)) continue; c++;
          for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++){ const a2=(a+di+720)%720, b2=b+dj, k=a2+','+b2; if(b2<1||b2>20||seen[k]) continue; seen[k]=1; q.push([a2,b2]); } }
        win.push(c); if(c<8) bad.push('まど '+(i+1)+':'+c);
      } return {bad, n:win.length};})()''')
    ok(not r['bad'] and r['n'] == NST - 30, 'ステージ 31〜%d：おてほんの 1発で ほんとうに クリア・まわりの 8マス以上も 1発クリア（指で ねらえる）' % NST, r)
    # まどの 中（マスの あいだも）：66〜 と 直した 36・52 は 6割 以上 うまくいく（たね 200・ぶれを見て 55% 以上で OK）
    r = pg.evaluate('''(()=>{const S=HippariSim, T=HippariStages, out={}, R=S.rng(2024);
      const clr=(d,a,p)=>{ const s=new S.Sim({seed:1, stage:d}); s.probe=true; s.shoot(a,p); let n=0; while((s.k.moving||s.k.fall)&&n<2400){ s.step(1/240); n++; } return s.goalDone(); };
      const list=[36,52]; for(let n=66;n<=T.COUNT;n++) list.push(n);
      for(const no of list){ const d=T.room(no-1), sol=d.solution, i0=Math.round(sol[0]/(2*Math.PI)*720), j0=Math.round(sol[1]*20), seen={}, q=[[i0,j0]], cells=[]; seen[i0+','+j0]=1;
        while(q.length && cells.length<400){ const [a,b]=q.shift(); if(!clr(d, a/720*2*Math.PI, b/20)) continue; cells.push([a,b]);
          for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++){ const a2=(a+di+720)%720, b2=b+dj, k=a2+','+b2; if(b2<1||b2>20||seen[k]) continue; seen[k]=1; q.push([a2,b2]); } }
        let okc=0; for(let k=0;k<200;k++){ const c=cells[Math.floor(R()*cells.length)]; if(clr(d, (c[0]+R()-0.5)/720*2*Math.PI, Math.min(1,(c[1]+R()-0.5)/20))) okc++; }
        out[no]=[cells.length, Math.round(okc/2)]; }
      return out;})()''')
    ok(all(v[0] >= 8 and v[1] >= 55 for v in r.values()), 'ステージ 36・52・66〜%d：まど 8マス以上・まどの中の ためし 55%% 以上（せっけいでは 60%% 以上）' % NST, r)
    print('    まど（マス・まどの中 %）:', ' '.join('%s:%d/%d' % (k, v[0], v[1]) for k, v in r.items()))
    r = pg.evaluate('HippariSim.hashStr(JSON.stringify(HippariStages.list.slice(30,65).filter((_,i)=>[32,36,38,52,53,55,58,60,62,63,65].indexOf(31+i)<0)))')
    ok(r == STAGE31_65_HASH, 'ステージ 31〜65（36・52・65 と 作り直した 32・38・55・58・62、しかけ直し 53・60・63 の ほか）は 前と 同じ', r)
    r = pg.evaluate('''(()=>{const T=HippariStages; let g=0; for(let i=30;i<T.COUNT;i++){ const d=T.list[i].goal; if(d.combo) g|=1; if(d.targets) g|=2; if(d.flag) g|=4; if(d.stars) g|=8; } 
      const k={pads:0,breaks:0,holes:0,gates:0,movers:0,fans:0}; for(let i=30;i<T.COUNT;i++) for(const x in k) if((T.list[i][x]||[]).length) k[x]++; return [g,k];})()''')
    ok(r[0] == 15 and all(v >= 5 for v in r[1].values()), '31〜：お題（★・まと・旗・コンボ）と 6つの しかけを まぜて使う', r)
    print('[ステージえらび：ページ・保存の 引きつぎ]')
    # 前の版の 保存（1〜30 クリア）→ 31 が「つぎ」・21〜40 の ページが ひらく
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:30},(_,i)=>[String(i+1), (i%3)+1]))))")
    pg.reload(); pg.wait_for_timeout(400)
    ok('★ 60 / %d' % (NST * 3) in pg.inner_text('#stage-sub') and 'つぎは 31' in pg.inner_text('#stage-sub'), '前の版の 保存（30 クリア）を そのまま 読む：★60・つぎは 31', pg.inner_text('#stage-sub'))
    pg.click('#btn-stage'); pg.wait_for_timeout(300)
    r = pg.evaluate("[document.querySelector('#sel-grid button').dataset.n, document.querySelector('#sel-tabs button.on').textContent, [...document.querySelectorAll('#sel-grid button')].map(b=>b.className)]")
    ok(r[0] == '21' and r[1].startswith('21〜40') and r[2][:10] == ['clear'] * 10 and r[2][10] == 'next' and r[2][11:] == ['lock'] * 9, 'つぎ（31）の ある ページ 21〜40 が ひらく・クリア／つぎ／まだ', r)
    ok('★21/60' in r[1], 'タブに その しょうの ★（21〜30 の ★21）', r[1])
    pg.screenshot(path=str(SHOTS / 'select.png'))
    pg.click('#sel-tabs button >> nth=0'); pg.wait_for_timeout(150)
    ok(pg.evaluate("document.querySelector('#sel-grid button').dataset.n") == '1' and pg.locator('#sel-grid button.clear').count() == 20, 'タブ 1〜20 に もどれる')
    pg.click('#sel-tabs button >> nth=2'); pg.wait_for_timeout(150)
    ok(pg.evaluate("document.querySelector('#sel-grid button').dataset.n") == '41' and pg.locator('#sel-grid button.lock').count() == 20, 'タブ 41〜60：まだ（うすい）')
    pg.click('#sel-grid button >> nth=0', force=True); pg.wait_for_timeout(150)
    ok(screen(pg) == 'select', 'まだのステージは はじまらない')
    pg.click('#sel-tabs button >> nth=1'); pg.wait_for_timeout(150)
    pg.click('#sel-grid button >> nth=10'); pg.wait_for_timeout(400)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '31', 'ステージ31 が はじまる', pg.inner_text('#goal-no'))
    sol = pg.evaluate('HippariStages.list[30].solution')
    pg.evaluate('(a)=>{__hip.sim().shoot(a[0], a[1]);}', sol)
    pg.wait_for_function('__hip.screen()==="result"', timeout=15000)
    ok('クリア' in pg.inner_text('#res-reason') and pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['31']") == 3, 'ステージ31 を 1発で クリア → ★3 を 保存', pg.inner_text('#res-reason'))
    pg.click('#btn-select'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('#sel-grid button').dataset.n") == '21' and pg.locator('#sel-grid button.next').inner_text().startswith('32'), 'ステージえらびに もどると 同じ ページ・つぎは 32')
    # 5つめの しょう（81〜100）：85 まで クリア → 81〜100 が ひらく・100 は 区切り（赤い ふち）
    pg.evaluate("localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:85},(_,i)=>[String(i+1), (i%3)+1]))))")
    pg.reload(); pg.wait_for_timeout(400)
    pg.click('#btn-stage'); pg.wait_for_timeout(300)
    r = pg.evaluate("[[...document.querySelectorAll('#sel-tabs button')].map(b=>b.textContent), document.querySelector('#sel-tabs button.on').textContent, [...document.querySelectorAll('#sel-grid button')].map(b=>b.dataset.n+':'+b.className+(b.dataset.cut?'!':''))]")
    ok(len(r[0]) == 5 and r[0][4].startswith('81〜100') and r[1].startswith('81〜100'), 'しょうの タブ 5つ（81〜100）・つぎ（86）の ある しょうが ひらく', r[:2])
    ok(r[2][0] == '81:clear' and r[2][5] == '86:next' and r[2][6] == '87:lock' and r[2][19] == '100:lock!' and r[2][9] == '90:lock!', '81〜85 クリア・86 つぎ・90 と 100 は 区切り', r[2])
    pg.screenshot(path=str(SHOTS / 'select-5.png'))
    pg.click('#sel-grid button >> nth=5'); pg.wait_for_timeout(400)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '86', 'ステージ86 が はじまる', pg.inner_text('#goal-no'))
    sol = pg.evaluate('HippariStages.list[85].solution')
    pg.evaluate('(a)=>{__hip.sim().shoot(a[0], a[1]);}', sol)
    pg.wait_for_function('__hip.screen()==="result"', timeout=15000)
    ok('クリア' in pg.inner_text('#res-reason') and pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['86']") == 3, 'ステージ86 を おてほんの 1発で クリア → ★3', pg.inner_text('#res-reason'))
    pg.click('#btn-select'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('#sel-grid button').dataset.n") == '81' and pg.locator('#sel-grid button.next').inner_text().startswith('87'), 'もどると 81〜100 の しょう・つぎは 87')
    for no in (40, 60, 100):
        pg.evaluate('__hip.start("stage", %d)' % no); pg.wait_for_timeout(2200)
        pg.screenshot(path=str(SHOTS / ('stage-%d.png' % no)))
        ok(pg.inner_text('#goal-no') == str(no), 'ステージ%d の 写真' % no)
    pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(200)
    ok(not errs, 'ステージ エラー 0', errs)
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
