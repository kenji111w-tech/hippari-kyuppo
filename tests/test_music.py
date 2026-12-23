#!/usr/bin/env python3
"""ひっぱりキュッポ：音楽（BGM）の確かめ（Playwright・chromium）
使い方: python3 tests/test_music.py
- 門とダンジョン＝探索の曲（dungeon）、ボスのフロア＝ボス戦の曲（boss）、ボスを たおすと 探索の曲へ
- 設定書 v1：タイトル・ステージえらび・結果＝タイトルの曲（title・60.95 秒）、ステージ＝ステージの曲（stage・60 秒）。ボスの曲は 0.7 倍・ステージの曲は 0.85 倍（曲の大きさを そろえる）
- 「音 オフ」「BGM オフ」で 鳴らない（設定は のこる）、やめる？の たしかめの 間は 小さく（duck）
- ループの区間（m4a の 先頭の余白を のぞく・ボスは 前奏の あとから くりかえす）・ファイルの 大きさ・ページの エラーなし"""
import functools, http.server, os, pathlib, socketserver, sys, threading, json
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
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def info(pg): return pg.evaluate('__hip.music()')
def wait_play(pg, name, ms=20000):
    pg.wait_for_function("(()=>{const i=__hip.music(); return i && i.playing===%s})()" % json.dumps(name), timeout=ms)

for n, lim in (('dungeon', 520000), ('boss', 520000), ('title', 480000), ('stage', 480000)):
    sz = (REPO / 'audio' / (n + '.m4a')).stat().st_size
    ok(sz < lim, 'audio/%s.m4a は 小さい（%d KB）' % (n, sz // 1024), sz)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('hippari.settings', JSON.stringify({mute:false,tutDone:true,dgTutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}")
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    i = info(pg)
    ok(i['playing'] is None and not i['unlocked'], 'タップの前は 鳴らない', i)
    ok(pg.inner_text('#btn-bgm') == 'BGM オン', 'タイトルに「BGM オン」', pg.inner_text('#btn-bgm'))
    pg.click('#btn-howto'); pg.wait_for_timeout(300); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    if pg.evaluate("!document.getElementById('tut').hidden"):
        pg.evaluate("document.getElementById('tut').hidden=true")
    pg.wait_for_timeout(300)
    i = info(pg)
    ok(i['unlocked'] and i['want'] == 'title', 'タイトルは タイトルの曲（タップで 音の許可が とれたら）', i)
    wait_play(pg, 'title')
    i = info(pg); rg = i['regions']['title']
    ok(abs(rg['expected'] - 60.952) < 0.01 and rg['priming'] is not None and abs(rg['end'] - rg['start'] - 60.952) < 0.01 and i['loop']['start'] == rg['start'], 'タイトルの曲の ループ区間（elst を 読んで 60.95 秒・前奏なし）', rg)
    ok(abs(i['target'] - 0.2) < 1e-6, 'タイトルの曲の 大きさ 0.2', i['target'])
    pg.click('#btn-stage'); pg.wait_for_timeout(300)
    ok(pg.evaluate('__hip.screen()') == 'select' and info(pg)['playing'] == 'title', 'ステージえらびも タイトルの曲（そのまま つづく）', info(pg))
    pg.click('#btn-sel-back'); pg.wait_for_timeout(200)
    pg.click('#btn-dungeon'); pg.wait_for_timeout(200)
    ok(pg.evaluate('__hip.screen()') == 'dgn', 'ダンジョンの 門へ')
    wait_play(pg, 'dungeon')
    i = info(pg)
    ok(i['playing'] == 'dungeon', '門で 探索の曲', i)
    rg = i['regions']['dungeon']
    ok(abs(rg['expected'] - 76.8) < 0.01 and rg['priming'] is not None and abs(rg['end'] - rg['start'] - 76.8) < 0.01, '探索の曲の ループ区間（elst を 読んで 76.8 秒）', rg)
    pg.click('#btn-dgn-new'); pg.wait_for_timeout(600)
    ok(pg.evaluate('__hip.screen()') == 'play' and info(pg)['playing'] == 'dungeon', 'B1 で 探索の曲（そのまま つづく）', info(pg))
    # やめる？ の 間は 小さく
    pg.click('#btn-quit'); pg.wait_for_timeout(700)
    i = info(pg)
    ok(i['ducked'] and abs(i['target'] - 0.2 * 0.35) < 1e-6, 'やめる？の 間は 小さく', i)
    pg.click('#quit-no'); pg.wait_for_timeout(700)
    i = info(pg)
    ok(not i['ducked'] and abs(i['gain'] - 0.2) < 0.02, 'つづけると もとの 大きさ', i)
    # ボスの フロア（B10）：自動セーブを B10 に して つづきから
    pg.evaluate("""(()=>{ const d=__hip.sim().saveData(); d.floor=10; d.daily=false; localStorage.setItem('hippari.dg.run', JSON.stringify(d)); })()""")
    pg.click('#btn-quit'); pg.wait_for_timeout(200); pg.click('#quit-yes'); pg.wait_for_timeout(800)
    scr = pg.evaluate('__hip.screen()')
    ok(scr in ('dres', 'title'), 'やめると 結果へ', scr)
    i = info(pg)
    ok(i['want'] == 'title', '結果の画面は タイトルの曲', i)
    pg.evaluate("""(()=>{ const d=JSON.parse(localStorage.getItem('hippari.dg.run')||'null'); return d; })()""")
    pg.evaluate("""(()=>{ const s0=JSON.parse(localStorage.getItem('hippari.dg.run')||'null'); })()""")
    # つづきから：やめたので 自動セーブは けされている → もう一度 作る
    pg.click('#btn-dres-gate'); pg.wait_for_timeout(300)
    pg.click('#btn-dgn-new'); pg.wait_for_timeout(500)
    pg.evaluate("""(()=>{ const d=__hip.sim().saveData(); d.floor=10; localStorage.setItem('__b10', JSON.stringify(d)); })()""")
    pg.click('#btn-quit'); pg.wait_for_timeout(200); pg.click('#quit-yes'); pg.wait_for_timeout(500)
    pg.evaluate("localStorage.setItem('hippari.dg.run', localStorage.getItem('__b10'))")
    pg.click('#btn-dres-gate'); pg.wait_for_timeout(300)
    ok(pg.is_visible('#btn-dgn-cont'), '「つづきから」が 出る')
    pg.click('#btn-dgn-cont'); pg.wait_for_timeout(400)
    k = pg.evaluate("[__hip.sim().floor, __hip.sim().kind]")
    ok(k == [10, 'boss'], 'B10 は ボスの フロア', k)
    wait_play(pg, 'boss')
    i = info(pg)
    rg = i['regions']['boss']
    ok(i['playing'] == 'boss', 'ボスの フロアで ボス戦の曲', i)
    ok(abs(i['target'] - 0.2 * 0.7) < 1e-6, 'ボス戦の曲は 0.7 倍（ほかの 曲と 大きさを そろえる）', i['target'])
    ok(abs(i['loop']['start'] - (rg['start'] + 6.154)) < 0.002 and abs(i['loop']['end'] - rg['end']) < 0.002, 'ボス戦の曲は 前奏（6.15秒）の あとから くりかえす', i['loop'])
    # BGM オフ／オン（遊んでいる 間は「音」ボタン＝ぜんぶ の オンオフ）
    pg.click('#btn-sound2'); pg.wait_for_timeout(800)
    i = info(pg)
    ok(i['playing'] is None and not i['enabled'], '「消音」で 音楽も 止まる', i)
    pg.click('#btn-sound2'); pg.wait_for_timeout(300)
    wait_play(pg, 'boss')
    ok(True, 'もう一度 押すと ボス戦の曲に もどる')
    # ボスを たおす → 探索の曲
    pg.evaluate("(()=>{ const s=__hip.sim(); s.bossDown(s.boss); })()")
    wait_play(pg, 'dungeon', 8000)
    ok(info(pg)['playing'] == 'dungeon', 'ボスを たおすと 探索の曲へ')
    # タイトルへ → 音楽なし・BGM オフの 設定
    pg.evaluate("document.getElementById('dg-veil').hidden=true")
    pg.click('#btn-quit'); pg.wait_for_timeout(200)
    if pg.is_visible('#quit-yes'): pg.click('#quit-yes'); pg.wait_for_timeout(500)
    pg.click('#btn-dres-title'); pg.wait_for_timeout(800)
    ok(pg.evaluate('__hip.screen()') == 'title' and info(pg)['want'] == 'title', 'タイトルに もどると タイトルの曲', info(pg))
    pg.click('#btn-bgm'); pg.wait_for_timeout(200)
    ok(pg.inner_text('#btn-bgm') == 'BGM オフ' and json.loads(pg.evaluate("localStorage.getItem('hippari.settings')"))['bgm'] is False, '「BGM オフ」が のこる')
    pg.click('#btn-dungeon'); pg.wait_for_timeout(900)
    i = info(pg)
    ok(i['want'] == 'dungeon' and i['playing'] is None, 'BGM オフなら 門でも 鳴らない（効果音は そのまま）', i)
    ok(not pg.evaluate("HippariSound.isMuted()"), 'BGM オフでも 効果音は オン')
    pg.reload(wait_until='load'); pg.wait_for_timeout(400)
    ok(pg.inner_text('#btn-bgm') == 'BGM オフ', '読みこみ直しても BGM オフ')
    pg.click('#btn-bgm'); pg.wait_for_timeout(200)
    pg.click('#btn-dungeon'); wait_play(pg, 'dungeon')
    ok(True, 'BGM オンに もどすと 門で 探索の曲')
    # ステージ（パズル）は ステージの曲
    pg.click('#btn-dgn-back'); pg.wait_for_timeout(300)
    pg.evaluate("__hip.start('stage', 1)"); wait_play(pg, 'stage')
    i = info(pg); rg = i['regions']['stage']
    ok(pg.evaluate('__hip.screen()') == 'play' and i['playing'] == 'stage', 'ステージは ステージの曲', i)
    ok(abs(rg['end'] - rg['start'] - 60.0) < 0.01 and abs(i['target'] - 0.2 * 0.85) < 1e-6, 'ステージの曲の ループ区間（60 秒）と 大きさ（0.85 倍）', [rg, i['target']])
    pg.click('#btn-quit'); pg.wait_for_timeout(700)
    ok(info(pg)['ducked'], 'ステージでも やめる？の 間は 小さく', info(pg))
    pg.click('#quit-no'); pg.wait_for_timeout(300)
    # タブが 裏に 回ると 止まる
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    ok(info(pg)['state'] == 'suspended', 'タブが 裏に 回ると 止まる', info(pg)['state'])
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    ok(info(pg)['state'] == 'running', 'もどると 再開', info(pg)['state'])
    ok(not errs, 'ページの エラーなし', errs)
    b.close()

print('\n%d NG' % len(fails) if fails else '\nALL OK')
sys.exit(1 if fails else 0)
