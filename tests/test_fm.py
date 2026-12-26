#!/usr/bin/env python3
"""ひっぱりキュッポ：BGM を FM 音源に（js/kyu-fm.js・js/fm-songs.js）の 確かめ。 python3 tests/test_fm.py
  1  エンジン（KyuFM v1・KYUPPO WORKS の 写しと 同じ）・曲 4つ（title・stage・dungeon・boss）・1周 60〜90 秒・m4a は なし
  2  タップの 前は 音を 出さない（AudioContext を 作らない）。タイトルの 曲は 前もって 書き出すだけ（OfflineAudioContext）
  3  タップの あと：切れ目なく ループ（loop・バッファの 長さ＝ループの 長さ・128 サンプルの 倍数）・ピーク ≤ -1 dBFS・AudioContext は 1つ
  4  音量：BGM と 効果音が 別（タイトルの つまみ・端末に 保存・読みなおしても 同じ）。BGM オフでも 効果音は 鳴る
  5  画面が 変わる（タイトル → ステージ）：前の 曲を 0.5 秒で 小さくしてから 次の 曲（次の 曲の 始まりは 0.5 秒より 後）
  6  ループの つなぎ目：1周の 書き出し と 2周 つづけて 書き出したもの の まん中が 同じ
  7  同時に 鳴る FM の 声は 6 まで（上限を 3 に すると 3 まで）
  8  効果音は 矩形波（ノイズは そのまま）
  9  書き出せない ブラウザ（OfflineAudioContext なし）は 前と 同じく 音楽なし・効果音は 鳴る・エラーなし
  10 ページの エラー 0"""
import functools, http.server, json, os, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SONGS = ['title', 'stage', 'dungeon', 'boss']
res = []
def ok(c, name, d=''):
    res.append(bool(c)); print(('  OK  ' if c else '  NG  ') + name + (('  … ' + str(d)[:400]) if d and not c else ''), flush=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=REPO)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def seed(extra=None):
    st = {'mute': False, 'tutDone': True, 'dgTutDone': True}; st.update(extra or {})
    return "if(!sessionStorage.getItem('__s')){ localStorage.setItem('hippari.settings', %s); sessionStorage.setItem('__s','1'); }" % json.dumps(json.dumps(st))
SPY = """(()=>{ window.__acNew = 0; for (const k of ['AudioContext','webkitAudioContext']) { const A = window[k]; if (!A) continue;
  window[k] = new Proxy(A, { construct(t, a) { const c = Reflect.construct(t, a); window.__acNew++; window.__ac = c; return c; } }); }
  window.__ramps = []; const R = AudioParam.prototype.linearRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime = function (v, t) { if (window.__ac) window.__ramps.push([v, t - window.__ac.currentTime]); return R.call(this, v, t); };
  window.__starts = []; const S = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (w, o, d) { if (window.__ac && this.buffer && this.buffer.duration > 3) window.__starts.push({ at: Math.max(w || 0, window.__ac.currentTime), loop: this.loop, dur: this.buffer.duration }); return S.apply(this, arguments); }; })();"""
SFX = """(()=>{ const H = HippariSound, skip = ['unlock','ctx','setMuted','isMuted','state','bgmDest','setVol','vol'];
  return Object.keys(H).filter(k => typeof H[k] === 'function' && skip.indexOf(k) < 0); })()"""

def page(b, init):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until='load'); pg.wait_for_function('window.__hip && window.HippariSound', timeout=15000)
    return ctx, pg, errs
def music(pg): return pg.evaluate('__hip.music()')
def tap(pg): pg.click('#btn-stage'); pg.wait_for_timeout(200)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg, errs = page(b, seed() + SPY)
    print('[1] エンジン・曲')
    eng = open(os.path.join(REPO, 'js/kyu-fm.js'), encoding='utf-8').read()
    master = '/home/claude/brand/fm/kyu-fm.js'
    ok(not os.path.exists(master) or open(master, encoding='utf-8').read() == eng, 'js/kyu-fm.js は KYUPPO WORKS の 写しと 同じ（音色の つまみは そのまま）')
    ok(not os.path.exists(os.path.join(REPO, 'audio')) and not os.path.exists(os.path.join(REPO, 'js/kyu-music.js')), 'm4a の 曲と kyu-music.js は もう ない')
    r = pg.evaluate("""()=>({ v: KyuFM.version, ids: Object.keys(KYU_FM_SONGS), maxV: KyuFM.CONFIG.maxVoices,
      len: Object.fromEntries(Object.entries(KYU_FM_SONGS).map(([k,s])=>[k, s.bars*(s.beats||4)*60/s.bpm])) })""")
    ok(r['v'] == 1 and r['ids'] == SONGS and r['maxV'] == 6, 'KyuFM v1・曲 4つ・声 6', r)
    ok(all(60 <= x <= 90 for x in r['len'].values()), 'どの 曲も 1周 60〜90 秒', r['len'])

    print('[2] タップの 前')
    pg.wait_for_function("KyuFM.cache.title && (KyuFM.cache.title.then(r=>{window.__pre=r.stats}), window.__pre)", timeout=20000)
    r = pg.evaluate("()=>({ ac: window.__acNew, m: __hip.music() })")
    ok(r['ac'] == 0 and not r['m']['unlocked'] and r['m']['playing'] is None, 'タップの 前は AudioContext を 作らない（音を 出さない）', r)
    ok(pg.evaluate('window.__pre.sec') > 60, 'タイトルの 曲は 前もって 書き出しておく（音は 出さない）')

    print('[3] タップの あと')
    tap(pg); pg.wait_for_function("__hip.music().playing === 'title'", timeout=15000)
    r = pg.evaluate("""async ()=>{ const m = __hip.music(), R = await KyuFM.cache.title, d = R.buffer.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      return { loop: m.loop, dur: R.buffer.duration, frames: R.buffer.length, peakDb: 20 * Math.log10(pk), stats: m.stats, ac: window.__acNew }; }""")
    ok(r['loop']['loop'] and abs(r['loop']['end'] - r['dur']) < 1e-9 and r['frames'] % 128 == 0 and 60 <= r['dur'] <= 90, 'バッファを そのまま 切れ目なく ループ（128 サンプルの 倍数）', r)
    ok(r['peakDb'] <= -1 and r['stats']['maxVoices'] <= 6, 'ピーク ≤ -1 dBFS・声 ≤ 6', r)
    ok(r['ac'] == 1, 'AudioContext は 1つ（効果音と 同じ）', r)
    pg.click('#btn-sel-back'); pg.wait_for_timeout(200)

    print('[4] 音量')
    def slide(el, v): pg.evaluate("([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }", [el, v])
    ok(pg.is_visible('#vol-bgm') and pg.is_visible('#vol-se'), 'タイトルに BGM と 効果音の 音量の つまみ')
    slide('vol-bgm', 30); pg.wait_for_timeout(600); v1 = pg.evaluate('HippariSound.vol()')
    slide('vol-se', 50); pg.wait_for_timeout(600); v2 = pg.evaluate('HippariSound.vol()')
    ok(abs(v1['bgm'] - 0.3) < 0.01 and abs(v1['se'] - 0.45) < 0.01 and abs(v1['node']['bgm'] - 0.3) < 0.01, 'BGM の 音量だけ 変わる', v1)
    ok(abs(v2['se'] - 0.225) < 0.01 and abs(v2['bgm'] - 0.3) < 0.01 and v2['node']['se'] < 0.3, '効果音の 音量だけ 変わる（ノードは 鳴っている 間だけ 進むので 下がりはじめを 見る）', v2)
    st = json.loads(pg.evaluate("localStorage.getItem('hippari.settings')"))
    ok(st.get('bgmVol') == 30 and st.get('seVol') == 50, '端末に 保存', st)
    pg.click('#btn-bgm'); pg.wait_for_timeout(700)
    played = pg.evaluate("(()=>{ let n = 0; const O = window.__ac.createOscillator.bind(window.__ac); window.__ac.createOscillator = () => { n++; return O(); }; HippariSound.tap(); window.__ac.createOscillator = O; return n; })()")
    m = music(pg)
    ok(not m['enabled'] and m['playing'] is None and played > 0, 'BGM オフ：曲は 止まる・効果音は 鳴る', (m, played))
    pg.click('#btn-bgm'); pg.wait_for_function("__hip.music().playing === 'title'", timeout=5000)

    print('[8] 効果音は 矩形波')
    names = pg.evaluate(SFX)
    r = pg.evaluate("""(names)=>{ const P = OscillatorNode.prototype, d = Object.getOwnPropertyDescriptor(P, 'type'), seen = [];
      Object.defineProperty(P, 'type', { configurable: true, get() { return d.get.call(this); }, set(v) { seen.push(v); d.set.call(this, v); } });
      try { names.forEach(n => HippariSound[n](n === 'dAtk' ? { pomu: 1, toge: 1, fuwa: 1, kachi: 1 } : 3, 8)); } finally { Object.defineProperty(P, 'type', d); } return seen; }""", names)
    ok(len(names) > 30 and len(r) > 40 and set(r) == {'square'}, '効果音（%d 種）の 音色は ぜんぶ square' % len(names), sorted(set(r)))

    print('[5] タイトル → ステージ：消してから 次の 曲')
    pg.wait_for_function("KyuFM.cache.stage && (KyuFM.cache.stage.then(()=>{window.__st=1}), window.__st)", timeout=20000)
    pg.evaluate("window.__ramps = []; window.__starts = []; window.__t0 = window.__ac.currentTime; __hip.start('stage', 1)")
    pg.wait_for_function("__hip.music().playing === 'stage'", timeout=20000); pg.wait_for_timeout(200)
    r = pg.evaluate("({ m: __hip.music(), ramps: window.__ramps, starts: window.__starts, t0: window.__t0 })")
    fades = [x for x in r['ramps'] if x[0] == 0 and 0.4 < x[1] < 0.6]
    ok(fades, '前の 曲（タイトル）を 0.5 秒で 消す', r['ramps'])
    ok(len(r['starts']) == 1 and r['starts'][0]['loop'] and r['starts'][0]['at'] - r['t0'] >= 0.45 and abs(r['starts'][0]['dur'] - 68.571) < 0.05, 'ステージの 曲は 前の 曲が 消えてから 始まる（ループ）', r['starts'])

    print('[6・7] ループの つなぎ目・声の 数')
    r = pg.evaluate("""async ()=>{ const out = {};
      for (const id of Object.keys(KYU_FM_SONGS)) { const S = KYU_FM_SONGS[id], q = KyuFM.sequence(S), al = KyuFM.allocate(q.events, q.len); out[id] = { max: KyuFM.maxOverlap(al.notes, -1e9, 1e9) };
        const B = S.bars, dbl = v => Array.isArray(v) && v.length === B ? v.concat(v) : v, S2 = Object.assign({}, S, { bars: 2 * B });
        ['chords','mel','counter','bass','pad','arp','drums'].forEach(k => { if (S[k] !== undefined) S2[k] = dbl(S[k]); }); if (S.crashAt) S2.crashAt = S.crashAt.concat(S.crashAt.map(x => x + B));
        const a = await KyuFM.render(S, { fixedNoise: true }), n = a.buffer.length, c = await KyuFM.render(S2, { fixedNoise: true, loopFrames: 2 * n }), d = a.buffer.getChannelData(0), e = c.buffer.getChannelData(0);
        let m = 0; for (let j = -3000; j < 3000; j++) m = Math.max(m, Math.abs(d[(j + n) % n] - e[n + j])); out[id].seam = m; }
      const keep = KyuFM.CONFIG.maxVoices; KyuFM.CONFIG.maxVoices = 3; const q = KyuFM.sequence(KYU_FM_SONGS[Object.keys(KYU_FM_SONGS)[0]]); out.cap3 = KyuFM.maxOverlap(KyuFM.allocate(q.events, q.len).notes, -1e9, 1e9); KyuFM.CONFIG.maxVoices = keep;
      return out; }""")
    ok(all(r[k]['max'] <= 6 for k in SONGS), 'FM の 声は どの 曲も 同時に 6 まで', r)
    ok(r['cap3'] <= 3, '上限を 3 に すると 3 まで（うばう しくみ）', r['cap3'])
    ok(all(r[k]['seam'] < 1e-3 for k in SONGS), 'ループの つなぎ目 = 2周 つづけて 鳴らした ときと 同じ（切れ目なし）', r)
    ok(not errs, 'ページの エラー 0', errs); ctx.close()

    print('[4b] 読みなおしても 音量は 同じ')
    ctx, pg, errs = page(b, seed({'bgmVol': 40, 'seVol': 70}) + SPY)
    ui = pg.evaluate("[document.getElementById('vol-bgm').value, document.getElementById('vol-se').value]")
    tap(pg); pg.wait_for_function("__hip.music().playing === 'title'", timeout=15000); pg.wait_for_timeout(150)
    v = pg.evaluate('HippariSound.vol()')
    ok(ui == ['40', '70'] and abs(v['bgm'] - 0.4) < 0.01 and abs(v['se'] - 0.315) < 0.01, 'つまみと 音量が 保存した 値', (ui, v))
    ok(not errs, 'ページの エラー 0', errs); ctx.close()

    print('[9] 書き出せない ブラウザ')
    ctx, pg, errs = page(b, seed() + 'window.OfflineAudioContext = undefined; window.webkitOfflineAudioContext = undefined;')
    tap(pg); pg.wait_for_timeout(500)
    n = pg.evaluate("(()=>{ const c = HippariSound.ctx(); let n = 0; const O = c.createOscillator.bind(c); c.createOscillator = () => { n++; return O(); }; HippariSound.tap(); c.createOscillator = O; return n; })()")
    ok(music(pg) is None and n > 0, '音楽なし（前と 同じ）・効果音は 鳴る', n)
    ok(not errs, 'ページの エラー 0', errs); ctx.close()
    b.close()
print('%d 件中 %d 件 OK' % (len(res), sum(res)))
sys.exit(0 if all(res) else 1)
