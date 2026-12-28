#!/usr/bin/env python3
"""改善 2612 の「確認版」を 作る（持ち主が claude.ai の 非公開ページで さわる 用）。
使い方: python3 tools/improve/make_preview.py [出力フォルダ]（なければ /home/claude/hippari-preview）
ゲームの 中身（js・css）は そのまま。index.html だけ 次を 変える：
・キット（kenji111w-tech.github.io/kit）の 読みこみを 外す（確認ページでは 外の スクリプトが 止められる。ゲームは キットなしで 動く）
・題名に「確認版」・ページの 説明・タイトルの 下に「確認版メニュー」（遊び方の 流れ・作り直しの 案の ステージへ すぐ 行く）
・ぜんぶの ステージを えらべる（確認ページの 中だけの 記録。本物の サイトの 記録には さわれない＝別の 場所）"""
import pathlib, re, shutil, sys
REPO = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/hippari-preview').resolve()
PROPOSAL = [53, 60, 63, 65, 70, 83, 88, 90]   # 作り直しの 案（要承認）
if OUT.exists(): shutil.rmtree(OUT)
OUT.mkdir(parents=True)
for d in ('css', 'js', 'icons', 'img'):
    shutil.copytree(REPO / d, OUT / d)
shutil.copy(REPO / 'manifest.webmanifest', OUT / 'manifest.webmanifest')
h = (REPO / 'index.html').read_text(encoding='utf-8')
n = 0
def sub(pat, rep, flags=0):
    global h, n
    h2, k = re.subn(pat, rep, h, count=1, flags=flags)
    assert k == 1, pat
    h = h2; n += 1
sub(r'<title>ひっぱりキュッポ</title>', '<title>ひっぱりキュッポ 確認版</title>\n<meta name="claude:search" content="ひっぱりキュッポの 確認版。キュッポを うしろへ ひっぱって はなすと 飛んで、かべや箱で はね返りながら ★・まと・旗の お題を クリアする 1画面の 物理パズル（100 ステージと ダンジョン）。明るい 木の わくの へやを 上から 見た 画面。スリングショット・ビリヤード風の ひっぱりアクション。">')
sub(r'<script src="https://kenji111w-tech\.github\.io/kit/kyuppo-brand\.js" defer></script>\n', '')
sub(r'<link rel="manifest" href="manifest\.webmanifest">\n', '')
menu = '''  <details class="pv-menu" id="pv-menu">
    <summary>確認版メニュー（おすと ひらく）</summary>
    <div><button type="button" data-pv="tut">遊び方 → ステージ（キットから 来た ときの 流れ）</button></div>
    <div><span>お題の帯</span><button type="button" data-pv="60">60</button><button type="button" data-pv="100">100</button><button type="button" data-pv="26">26</button></div>
    <div><span>作り直しの 案</span>%s</div>
    <div><button type="button" data-pv="reset">確認版の 記録を 消す（はじめての 人に もどる）</button></div>
  </details>
''' % ''.join('<button type="button" data-pv="%d">%d</button>' % (x, x) for x in PROPOSAL)
sub(r'(  <p class="kw-credit"[^\n]*\n)', lambda m: m.group(1) + menu)
style = '''<style>
.pv-menu { margin: 6px auto 0; padding: 8px 10px; border: 2px dashed #B8860B; border-radius: 12px; background: #FFFBEA; font-size: 13px; font-weight: 700; color: #3A2630; max-width: 360px; flex: none; }
.pv-menu div { margin-top: 6px; }
.pv-menu summary { min-height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.pv-menu[open] summary { margin-bottom: 6px; }
.pv-menu:not([open]) { padding: 2px 10px; }
.pv-menu div { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.pv-menu button { font: inherit; min-height: 40px; padding: 4px 12px; border-radius: 10px; border: 2px solid #3A2630; background: #fff; color: #3A2630; }
#scr-title { overflow-y: auto; }
</style>
'''
sub(r'</head>', lambda m: style + '</head>')
boot = '''<script>
/* 確認版だけ：ぜんぶの ステージを えらべる ように（この ページの 中だけの 記録） */
try { if (localStorage.getItem('hippari.reach') == null) localStorage.setItem('hippari.reach', '100'); } catch (e) {}
</script>
'''
sub(r'(<script src="js/sound\.js"></script>)', lambda m: boot + m.group(1))
tail = '''<script>
document.getElementById('pv-menu').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  var k = b.getAttribute('data-pv');
  if (k === 'tut') { if (window.KyuppoBrand && KyuppoBrand.onTutorial) KyuppoBrand.onTutorial(); }
  else if (k === 'reset') {
    try { Object.keys(localStorage).forEach(function (x) { if (x.indexOf('hippari.') === 0) localStorage.removeItem(x); }); } catch (err) {}
    location.reload();
  } else __hip.start('stage', +k);
});
</script>
'''
sub(r'</body>', lambda m: tail + '</body>')
(OUT / 'index.html').write_text(h, encoding='utf-8')
files = sorted(str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file())
print(OUT, len(files), 'files'); print('\n'.join(files))
