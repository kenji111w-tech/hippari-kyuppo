#!/usr/bin/env python3
"""ひっぱりキュッポ：改善（improve-2612）の 確かめ（Playwright・chromium）。
使い方: python3 tests/test_improve.py
1. お題の帯：100 ステージ ぜんぶ・390 と 320 の はばで、お題の ことばが 切れて いない（「…」なし・はみ出し なし・重なり なし）
2. キットの 遊び方（?tutorial=1）の あとは ステージが すぐ はじまる。ダンジョンの 遊び方は ダンジョンを はじめて ひらく とき だけ
3. しかけ直し（HippariStages.PROPOSAL：53・60・63・65・70・83・88・90）：1発で クリアでき、その 1発が かならず しかけを 使う。ほかの ステージと ★の 記録は そのまま
写真: shots/improve/test-goal-<はば>-<番号>.png"""
import functools, http.server, os, pathlib, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots' / 'improve'
SHOTS.mkdir(parents=True, exist_ok=True)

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

def seed(settings, extra=''):
    return "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify(%s)); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % (settings, extra)
SEEN = seed('{mute:true,tutDone:true,dgTutDone:true}')
NEW = seed('{mute:true}')

def open_page(b, kit='local', query='', w=390, h=844, init=SEEN):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    if kit == 'off': ctx.route(KIT.PATTERN, lambda r: r.abort())
    else: ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(init)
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

# お題の帯と「お題：…」の お知らせを はかる。もどり値＝こまった 点の リスト（空なら よし）
GOAL_JS = '''(n) => {
  __hip.start('stage', n);
  const bad = [], W = innerWidth, q = s => document.querySelector(s), R = e => e.getBoundingClientRect();
  const bar = q('#goalbar'), gt = q('#goal-text'), no = q('#goal-no'), pr = q('#goal-prog'), lf = q('.goalbar .g-left'), cv = q('#cv'), st = q('#stage'), wn = q('#warn');
  const want = HippariStages.goalText(HippariStages.list[n - 1].goal);
  const txt = gt.textContent.replace(/\\s+/g, ' ').trim();
  if (txt !== want) bad.push('ことばが ちがう: ' + txt);
  if (/…|\\.\\.\\./.test(gt.textContent)) bad.push('…');
  const cs = getComputedStyle(gt);
  if (cs.textOverflow === 'ellipsis') bad.push('text-overflow: ellipsis');
  if (gt.scrollWidth > gt.clientWidth + 1) bad.push('お題が はばに 入らない ' + gt.scrollWidth + '>' + gt.clientWidth);
  if (gt.scrollHeight > gt.clientHeight + 1) bad.push('お題が 高さに 入らない');
  const b = R(bar), g = R(gt);
  if (b.left < -0.5 || b.right > W + 0.5) bad.push('帯が 画面の 外');
  if (g.left < b.left - 0.5 || g.right > b.right + 0.5 || g.top < b.top - 0.5 || g.bottom > b.bottom + 0.5) bad.push('お題が 帯の 外');
  const tops = new Set();
  const hit = (a, c) => a.left < c.right - 0.5 && a.right > c.left + 0.5 && a.top < c.bottom - 0.5 && a.bottom > c.top + 0.5;
  gt.querySelectorAll('i').forEach(i => {
    const r = R(i); tops.add(Math.round(r.top));
    if (r.width < 4 || r.height < 4) bad.push('かたまりが つぶれた: ' + i.textContent);
    if (r.left < g.left - 0.5 || r.right > g.right + 0.5 || r.top < g.top - 0.5 || r.bottom > g.bottom + 0.5) bad.push('かたまりが はみ出し: ' + i.textContent);
    if (r.left < 0 || r.right > W) bad.push('かたまりが 画面の 外: ' + i.textContent);
    [no, pr, lf].forEach(o => { if (hit(r, R(o))) bad.push('重なり: ' + i.textContent + ' × ' + o.className); });
  });
  if (tops.size > 2) bad.push('お題が 3行 以上');
  [no, pr, lf].forEach(o => { const r = R(o); if (r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.width < 4) bad.push('帯の 外: ' + o.className); });
  if (hit(R(pr), R(lf)) || hit(R(no), R(pr))) bad.push('進みと のこりが 重なる');
  if (pr.scrollWidth > pr.clientWidth + 1) bad.push('進みが 切れる');
  // へや（キャンバス）は 帯の 下・画面の 中
  const c = R(cv), s = R(st);
  if (c.top < b.bottom - 0.5 || c.bottom > innerHeight + 0.5 || c.left < -0.5 || c.right > W + 0.5 || c.top < s.top - 0.5 || c.bottom > s.bottom + 0.5) bad.push('へやが はみ出し');
  if (Math.abs(c.width / c.height - HippariSim.W / HippariSim.H) > 0.01) bad.push('へやの 形が くずれた');
  // 「お題：…」の お知らせ
  const w = R(wn);
  if (!wn.classList.contains('on')) bad.push('お知らせが 出ない');
  if (wn.textContent !== 'お題：' + want) bad.push('お知らせの ことば');
  if (w.left < -0.5 || w.right > W + 0.5) bad.push('お知らせが 画面の 外 ' + Math.round(w.left) + '〜' + Math.round(w.right));
  if (wn.scrollWidth > wn.clientWidth + 1) bad.push('お知らせが 切れる');
  return { bad: bad, two: bar.classList.contains('two'), h: Math.round(b.height), cw: Math.round(c.width) };
}'''

with sync_playwright() as p:
    b = p.chromium.launch()

    print('— 1. お題の帯（100 ステージ × 390・320）')
    ctx, pg, errs = open_page(b)
    NST = pg.evaluate('HippariStages.COUNT')
    ok(NST == 100, 'ステージは 100', NST)
    ctx.close()
    for w, h in ((390, 844), (320, 568)):
        ctx, pg, errs = open_page(b, w=w, h=h)
        bad, two, cws = {}, [], {}
        for n in range(1, NST + 1):
            r = pg.evaluate(GOAL_JS, n)
            if r['bad']: bad[n] = r['bad']
            if r['two']: two.append(n)
            cws[n] = r['cw']
            if n in (1, 26, 60, 100):
                pg.wait_for_timeout(250)
                pg.screenshot(path=str(SHOTS / ('test-goal-%d-%d.png' % (w, n))))
        ok(not bad, 'はば %d：100 ステージの お題が 切れて いない・はみ出さない・重ならない' % w, bad)
        ok(60 in two and 100 in two, 'はば %d：ステージ 60・100 は 2行の 帯' % w, two)
        ok(1 not in two and 3 not in two, 'はば %d：短い お題（1・3）は 1行の まま' % w, two)
        print('      2行の 帯に なる ステージ（はば %d）：%d こ' % (w, len(two)))
        # 2行の 帯でも へやは 小さく なりすぎない（1行の ときの 93% 以上）
        m1 = max(cws.values()); mn = min(cws.values())
        ok(mn >= m1 * 0.93, 'はば %d：2行の 帯でも へやの 大きさは 1行の ときの 93%% 以上' % w, [mn, m1])
        # 1行 → 2行 → 1行 と かわっても へやの 大きさが もどる
        a = pg.evaluate(GOAL_JS, 1)['cw']; pg.evaluate(GOAL_JS, 60); c = pg.evaluate(GOAL_JS, 1)['cw']
        ok(a == c, 'はば %d：2行の あと 1行に もどると へやの 大きさも もどる' % w, [a, c])
        # 結果の「ステージ 60：お題」も 画面の 中
        pg.evaluate('__hip.start("stage", 60); __hip.finish("quit")'); pg.wait_for_timeout(300)
        pg.evaluate('__hip.start("stage", 60); const s=__hip.sim(); s.shots=s.limit; __hip.finish("out")'); pg.wait_for_timeout(700)
        r = pg.evaluate("(()=>{const e=document.querySelector('#res-mode'); if(!e||!e.getClientRects().length) return null; const r=e.getBoundingClientRect(); return [r.left, r.right, innerWidth, e.scrollWidth, e.clientWidth, e.textContent];})()")
        ok(r is not None and r[0] >= -0.5 and r[1] <= r[2] + 0.5 and r[3] <= r[4] + 1, 'はば %d：結果の「ステージ 60：お題」が 画面に 入る' % w, r)
        ok(not errs, 'はば %d：エラー 0' % w, errs)
        ctx.close()
    # 画面の はばを かえても 合わせ直す（390 → 320 → 390）
    ctx, pg, errs = open_page(b)
    pg.evaluate('__hip.start("stage", 26)'); pg.wait_for_timeout(200)
    one = pg.evaluate("document.querySelector('#goalbar').classList.contains('two')")
    pg.set_viewport_size({'width': 320, 'height': 568}); pg.wait_for_timeout(300)
    r = pg.evaluate("(()=>{const g=document.querySelector('#goal-text'); return [document.querySelector('#goalbar').classList.contains('two'), g.scrollWidth<=g.clientWidth+1];})()")
    ok(r == [True, True], 'はばを 320 に かえると 2行に なって 切れない', [one, r])
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('#goalbar').classList.contains('two')") == one, 'はばを もどすと もとの 行数', one)
    ctx.close()

    print('— 2. 遊び方の あと')
    for kit in ('local', 'off'):
        nm = 'キット%s' % ('あり' if kit == 'local' else 'なし')
        ctx, pg, errs = open_page(b, kit=kit, query='?tutorial=1', init=NEW)
        pg.wait_for_timeout(600)
        ok(pg.is_visible('#tut') and not pg.evaluate("document.querySelector('#tut').classList.contains('dg')"), '?tutorial=1 で ステージの 遊び方（%s）' % nm)
        for i in range(3):
            if i == 2: ok(pg.inner_text('#tut-next') == 'はじめる', 'さいごの ボタンは「はじめる」（%s）' % nm, pg.inner_text('#tut-next'))
            pg.click('#tut-next'); pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        r = pg.evaluate("[__hip.screen(), document.querySelector('#goal-no').textContent, !document.querySelector('#goalbar').hidden, document.querySelector('#tut').hidden, JSON.parse(localStorage.getItem('hippari.settings'))]")
        ok(r[0] == 'play' and r[1] == '1' and r[2] and r[3], '遊び方の あと ステージ 1 が すぐ はじまる（ダンジョンの 画面へ 行かない・%s）' % nm, r)
        ok(r[4].get('tutDone') is True and not r[4].get('dgTutDone'), 'ステージの 遊び方だけ 見た ことに なる（%s）' % nm, r[4])
        ok(pg.evaluate('__hip.sim().canShoot() && __hip.sim().shots === 0'), 'すぐ 打てる（%s）' % nm)
        # タイトルへ もどって ダンジョン：ここで はじめて ダンジョンの 遊び方
        pg.evaluate('__hip.finish("quit")'); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('#btn-select') && 0");
        pg.evaluate("(()=>{ const b=document.querySelector('#btn-sel-back'); if(__hip.screen()==='select') b.click(); })()"); pg.wait_for_timeout(300)
        if pg.evaluate('__hip.screen()') != 'title':
            pg.evaluate("(()=>{ const b=[...document.querySelectorAll('#scr-result button')].find(x=>/タイトル|ステージえらび/.test(x.textContent)); if(b) b.click(); })()"); pg.wait_for_timeout(300)
            pg.evaluate("(()=>{ if(__hip.screen()==='select') document.querySelector('#btn-sel-back').click(); })()"); pg.wait_for_timeout(300)
        ok(pg.evaluate('__hip.screen()') == 'title', 'タイトルへ もどれる（%s）' % nm, pg.evaluate('__hip.screen()'))
        pg.click('#btn-dungeon'); pg.wait_for_timeout(300)
        ok(pg.is_visible('#tut') and pg.evaluate("document.querySelector('#tut').classList.contains('dg')"), 'ダンジョンを はじめて ひらくと ダンジョンの 遊び方（%s）' % nm)
        for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        ok(pg.evaluate('__hip.screen()') == 'dgn' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.settings')).dgTutDone") is True, 'その あと ダンジョンの 入口（%s）' % nm)
        pg.click('#btn-dgn-back'); pg.wait_for_timeout(300); pg.click('#btn-dungeon'); pg.wait_for_timeout(300)
        ok(pg.is_hidden('#tut') and pg.evaluate('__hip.screen()') == 'dgn', '2回目は 遊び方なしで 入口（%s）' % nm)
        ok(not errs, '遊び方 エラー 0（%s）' % nm, errs)
        ctx.close()
    # 進んで いる 人（1〜3 クリア）が ?tutorial=1 で 見た ときは つぎの ステージ（4）
    ctx, pg, errs = open_page(b, query='?tutorial=1', init=seed('{mute:true,tutDone:true,dgTutDone:true}', "localStorage.setItem('hippari.stars', JSON.stringify({1:3,2:2,3:1}));"))
    pg.wait_for_timeout(600)
    ok(pg.is_visible('#tut'), '進んで いる 人にも ?tutorial=1 で 遊び方')
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    pg.wait_for_timeout(300)
    r = pg.evaluate("[__hip.screen(), document.querySelector('#goal-no').textContent, localStorage.getItem('hippari.stars')]")
    ok(r[0] == 'play' and r[1] == '4', '進んで いる 人は つぎの ステージ（4）から', r)
    ok(r[2] == '{"1":3,"2":2,"3":1}', '★の 記録は そのまま', r[2])
    ctx.close()
    # タイトルの「遊び方」ボタン・「ステージ」ボタン（はじめて）は 前の まま
    ctx, pg, errs = open_page(b, init=NEW)
    pg.click('#btn-howto'); pg.wait_for_timeout(200)
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.screen()') == 'play' and pg.evaluate("document.querySelector('#goalbar').hidden") is False, 'タイトルの「遊び方」は 前の まま（おわると へやが はじまる）', pg.evaluate('__hip.screen()'))
    ctx.close()
    ctx, pg, errs = open_page(b, init=NEW)
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.screen()') == 'select', 'はじめての「ステージ」ボタンは 前の まま（遊び方 → ステージえらび）', pg.evaluate('__hip.screen()'))
    ctx.close()

    print('— 3. しかけ直しの 案（1発の 道が しかけを 使う）')
    ALLG, SF, TF = {'stars': 1, 'targets': 1, 'flag': 1}, {'stars': 1, 'flag': 1}, {'targets': 1, 'flag': 1}
    NEED = {53: ['fan', 'brk'], 60: ['mover'], 63: ['mover'], 65: ['fan'], 70: ['mover'], 83: ['pad'], 88: ['mover'], 90: ['mover']}   # その ステージの 1発が かならず 使う しかけ
    GOAL = {53: SF, 60: ALLG, 63: SF, 65: ALLG, 70: ALLG, 83: SF, 88: TF, 90: ALLG}   # お題の 種類は 前と 同じ
    KINDS = {53: ['breaks', 'fans'], 60: ['gates', 'holes', 'movers', 'pads'], 63: ['gates', 'holes', 'movers'], 65: ['breaks', 'fans', 'gates', 'holes'], 70: ['breaks', 'gates', 'movers', 'pads'],
             83: ['holes', 'pads'], 88: ['gates', 'holes', 'movers'], 90: ['breaks', 'gates', 'holes', 'movers', 'pads']}   # しかけの 種類も 前と 同じ
    ALLSTARS = "localStorage.setItem('hippari.stars', JSON.stringify(Object.fromEntries(Array.from({length:100},(_,i)=>[String(i+1),1+(i%3)])))); localStorage.setItem('hippari.stagesRev','1');"
    ctx, pg, errs = open_page(b, init=seed('{mute:true,tutDone:true,dgTutDone:true}', ALLSTARS))
    L = pg.evaluate('HippariStages.PROPOSAL.list')
    ok(L == [53, 60, 63, 65, 70, 83, 88, 90], 'しかけ直しは 53・60・63・65・70・83・88・90 の 8つ', L)
    ok(pg.evaluate('HippariStages.REDO') == {'v': 1, 'list': [32, 38, 52, 55, 58, 62, 71, 74, 82, 85, 88, 92, 95, 96, 98]}, '★の とり直し（REDO）の 番号は 前の まま（案の ステージは ★を 消さない）')
    st = pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))")
    ok(len(st) == 100 and all(st[str(n)] == 1 + ((n - 1) % 3) for n in range(1, 101)) and pg.evaluate("localStorage.getItem('hippari.stars.old2')") is None, '★の 記録は 1つも 変わらない（100 ステージ ぶん）')
    ok(pg.evaluate('HippariSim.hashStr(JSON.stringify(HippariStages.list.slice(0,30)))') == 1146710434, 'ステージ 1〜30 は 前と まったく同じ')
    ok(pg.evaluate('HippariSim.hashStr(JSON.stringify(HippariStages.list.slice(65).filter((_,i)=>[70,83,88,90].indexOf(66+i)<0)))') == 2531792680, 'ステージ 66〜100（70・83・88・90 の ほか）は 前と まったく同じ')
    pg.evaluate(r"""window.__rg = (function(){ const S=HippariSim, T=HippariStages, PB=S.Sim.prototype.bounce, A=i=>i/720*2*Math.PI;
      function base(d){ const s=new S.Sim({seed:1, stage:d}); s.probe=true; s.ev={}; s._nb=0; s._mv=0; s.bounce=function(h,e,a,b){ const r=PB.call(this,h,e,a,b); if(r>0){ this._nb++; if(a!==undefined) this._mv++; } return r; }; return s; }
      function shot(b, ang, pow, maxNb){ const c=b.clone(); c.probe=true; const u={pad:0,brk:0,fan:0,mover:0}; let fell=false;
        c.ev={pad(){u.pad++;}, brk(){u.brk++;}, fall(){fell=true;}}; c.shoot(ang,pow);
        let n=0; const k=c.k; while((k.moving||k.fall)&&n<2400){ c.step(1/240); n++; if(fell||k.fall) return null;
          for(let i=0;i<c.fans.length;i++) if(S.inFan(c.fans[i],k.x,k.y)){ u.fan+=1/240; break; }
          const nb=c._nb+u.pad-c.targetsHit; if(maxNb!=null && nb>maxNb) return null;
          if(c.goalDone()){ u.mover=c._mv; u.nb=nb; return u; } } return null; }
      const used=(u,need)=>need.every(k=>k==='pad'?u.pad>0:k==='brk'?u.brk>0:k==='mover'?u.mover>0:k==='fan'?u.fan>0.1:true);
      return { check(no, need){ const d=T.room(no-1), sol=d.solution, b=base(d), r={no};
        const s=new S.Sim({seed:1, stage:T.room(no-1)}); s.shoot(sol[0], sol[1]); let n=0; while(!s.over && n<240*12){ s.step(1/240); n++; }
        r.clear = s.over==='clear' && s.totalShots===1;
        const su=shot(b, sol[0], sol[1]); r.solUse = !!su && used(su, need); r.nb = su?su.nb:-1;
        // ぜんぶの マス（720×20）
        const cells=[], set={}; let straight=0;
        for(let i=0;i<720;i++) for(let j=1;j<=20;j++){ const u=shot(b, A(i), j/20); if(u){ const c={i,j,ok:used(u,need),nb:u.nb}; cells.push(c); set[i+','+j]=c; if(u.nb<=1) straight++; } }
        r.hits=cells.length; r.straight=straight; r.useAll=Math.round(cells.filter(c=>c.ok).length/Math.max(1,cells.length)*100);
        // となり合う かたまり（ねらえる まど＝8マス以上）
        const seen={}, comps=[];
        cells.forEach(c0=>{ const k0=c0.i+','+c0.j; if(seen[k0]) return; seen[k0]=1; const q=[c0], comp=[]; while(q.length){ const c=q.pop(); comp.push(c);
          for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++){ const key=((c.i+di+720)%720)+','+(c.j+dj); if(set[key]&&!seen[key]){ seen[key]=1; q.push(set[key]); } } } comps.push(comp); });
        comps.sort((a,b)=>b.length-a.length);
        r.wins=comps.filter(c=>c.length>=8).map(c=>[c.length, Math.round(c.filter(x=>x.ok).length/c.length*100)]);
        const i0=Math.round(sol[0]/(2*Math.PI)*720)%720, j0=Math.round(sol[1]*20), mine=comps.find(c=>c.some(x=>x.i===i0&&x.j===j0)) || [];
        r.win=mine.length;
        // まどの 中（マスの あいだも）
        const R=S.rng(2026); let okc=0; if(mine.length) for(let k=0;k<200;k++){ const c=mine[Math.floor(R()*mine.length)]; const u=shot(b, (c.i+R()-0.5)/720*2*Math.PI, Math.min(1,(c.j+R()-0.5)/20)); if(u&&used(u,need)) okc++; }
        r.inwin=Math.round(okc/2);
        // しかけ（ぽよん台・あな・うごく箱・かぜ・われる箱）を ぬいた へや：同じ 1発で そろう わりあい
        const bare=T.room(no-1); delete bare.pads; delete bare.holes; delete bare.movers; delete bare.fans; delete bare.breaks; const bb=base(bare);
        r.bare=Math.round(mine.filter(c=>shot(bb, A(c.i), c.j/20)).length/Math.max(1,mine.length)*100);
        r.goal=d.goal; r.limit=d.limit; r.kinds=['pads','breaks','holes','gates','movers','fans'].filter(k=>(d[k]||[]).length).sort();
        return r; } }; })();""")
    for no in L:
        r = pg.evaluate('([n, need]) => __rg.check(n, need)', [no, NEED[no]])
        ok(r['clear'] and r['solUse'], 'ステージ%d：おてほんの 1発で クリア・その 1発は しかけ（%s）を 使う' % (no, '・'.join(NEED[no])), r)
        ok(r['win'] >= 8 and r['inwin'] >= 55, 'ステージ%d：まど %d マス・まどの中 %d%%（8マス以上・55%% 以上）' % (no, r['win'], r['inwin']), r)
        ok(r['wins'] and all(w[1] >= 90 for w in r['wins']), 'ステージ%d：ねらえる まど（8マス以上）は どれも しかけを 使う %s' % (no, r['wins']), r)
        ok(r['bare'] <= 10, 'ステージ%d：しかけを ぬいた へやでは 同じ 1発で そろわない（そろう わりあい %d%%）' % (no, r['bare']), r)
        ok(r['straight'] == 0 and r['nb'] >= 3, 'ステージ%d：まっすぐ（はね返り 0〜1回）で そろう 1発は 0・おてほんは %d回 はね返る' % (no, r['nb']), r)
        ok(r['goal'] == GOAL[no] and r['kinds'] == sorted(KINDS[no]) and 2 <= r['limit'] <= 8, 'ステージ%d：お題と しかけの 種類は 前と 同じ・打てる数 %d' % (no, r['limit']), r)
        print('      1発マス %d・しかけを 使う わりあい %d%%' % (r['hits'], r['useAll']))
    # ほんとうの 画面で おてほんの 1発 → クリア・★3
    pg.evaluate('__hip.start("stage", 63)'); pg.wait_for_timeout(300)
    pg.wait_for_function('__hip.sim().canShoot()', timeout=5000)
    pg.evaluate('(a)=>{__hip.sim().shoot(a[0], a[1]);}', pg.evaluate('HippariStages.list[62].solution'))
    pg.wait_for_function('__hip.screen()==="result"', timeout=20000); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.result().why') == 'clear' and pg.evaluate("JSON.parse(localStorage.getItem('hippari.stars'))['63']") == 3, 'ステージ63 を 画面で 1発クリア → ★3')
    ok(not errs, 'しかけ直しの 案 エラー 0', errs)
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
