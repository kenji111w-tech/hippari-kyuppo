# ひっぱりキュッポ オリジナル曲 2つ（作曲・編曲・音づくり：すべてこのファイルと synth.py で。サンプル素材なし）
# 使い方：python3 hippari_tracks.py [title stage]   → out/hippari-*.wav
#   title ＝「ぽーんと 午後の はねっこ」 F メジャー 126 BPM 32小節（60.95 秒）  タイトル・ステージえらび・結果
#            ゴムが のびて はねる感じ：ピチカートの はずむ ベース・マリンバ・口笛・木琴の「ぴょん」
#   stage ＝「はね返り ひらめき帳」     C メジャー 120 BPM 30小節（60.0 秒）    ステージ・エンドレス・今日の1回
#            考えるのを じゃましない：エレピの和音・マレットの 細かい ふし・やわらかい ドラム。メロディは 少なめ
# どれも 前奏なしで 頭から切れ目なくループ（曲の余韻を ループの頭に重ねる）
import sys, os, time
from synth import Song, midi, master, write_wav, SR
from tracks import chord, OUT


def low(c, top='E3'):
    root, tones = chord(c, 3)
    if root > midi(top):
        root -= 12; tones = [t - 12 for t in tones]
    return root, tones


def title():
    S = Song(126, 32 * 4)
    prog = ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C',
            'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'C',
            'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'F',
            'Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'Bb', 'C7']
    for bar, c in enumerate(prog):
        b0 = bar * 4; sec = bar // 8
        root, tones = low(c)
        # はずむ ピチカートのベース（ぽん・ぽーん）
        for bt, off, v in ((0, 0, 0.95), (1, 12, 0.5), (1.5, 7, 0.6), (2, 0, 0.8), (3, 12, 0.5), (3.5, 7, 0.55)):
            S.note('bass', 'pizz', b0 + bt, 0.4, root - 12 + off + (12 if root < midi('C3') else 0), v)
        # ギター風の うら拍
        hi = sorted(t + 12 for t in tones[:3])
        for k in range(4):
            for j, m in enumerate(hi):
                S.note('gtr', 'pluck', b0 + k + 0.5 + j * 0.012, 0.28, m, 0.4 if k % 2 else 0.48)
        # やわらかい弦（B・D）
        if sec in (1, 3):
            for m in hi:
                S.note('pad', 'strings', b0, 4.0, m, 0.26, bright=0.25, att=0.4)
        # ドラム：やさしい キック＋クラップ＋シェイカー
        S.hit('drm', 'softkick', b0, 0.85); S.hit('drm', 'softkick', b0 + 2.5, 0.55)
        if sec >= 1:
            S.hit('drm', 'clap', b0 + 1, 0.4); S.hit('drm', 'clap', b0 + 3, 0.46)
        for k in range(8):
            S.hit('shk', 'shaker', b0 + k * 0.5, 0.55 if k % 2 else 0.28)
        # 4小節ごとに 木琴の「ぴょーん」（ゴムで はねる 合図）
        if bar % 4 == 3:
            S.line('boing', 'marimba', b0 + 3, 'C5/.25 F5/.25 A5/.25 C6/.25', 0.5)
    A = ('C5/.5 F5/.5 r/.5 F5/.5 A5/1 G5/.5 F5/.5 E5/1 G5/1 C5/2 '
         'D5/.5 F5/.5 r/.5 F5/.5 A5/1 Bb5/.5 A5/.5 G5/3 r/1 '
         'C5/.5 F5/.5 r/.5 F5/.5 A5/1 C6/.5 A5/.5 G5/1 E5/1 C5/2 '
         'D5/1 Bb4/1 D5/1 F5/1 E5/1 G5/1 C5/2 ')
    A1 = A[:-1]
    B = ('A4/1.5 Bb4/.5 C5/2 D5/1 C5/.5 Bb4/.5 A4/2 G4/1 A4/1 Bb4/1 D5/1 C5/3 r/1 '
         'A4/1.5 Bb4/.5 C5/1 F5/1 F5/1.5 E5/.5 D5/2 Bb4/1 D5/1 G5/1 F5/1 E5/2 G5/2')
    C = ('F5/.5 A5/.5 C6/1 A5/.5 F5/.5 G5/1 E5/.5 G5/.5 C6/1 G5/.5 E5/.5 F5/1 D5/1 F5/1 A5/1 Bb5/1 C6/2 A5/2 '
         'D6/.5 C6/.5 Bb5/1 A5/.5 G5/.5 F5/1 E5/.5 F5/.5 G5/1 A5/1 Bb5/1 G5/1 E5/1 C5/1 F5/1.5 G5/.5 E5/2')
    D = ('Bb4/1 D5/1 F5/1 D5/1 C5/1 E5/1 G5/2 A4/1 C5/1 E5/1 A5/1 F5/2 D5/2 '
         'G4/1 Bb4/1 D5/1 G5/1 E5/1 G5/1 C6/2 Bb5/1 A5/1 G5/1 E5/1 G5/1.5 F5/.5 E5/1 C5/1')
    S.line('lead', 'marimba', 0, A1, 0.9, legato=0.9)
    S.line('lead2', 'whistle', 0, A1, 0.32, transpose=-12, legato=0.85)
    S.line('wh', 'whistle', 8 * 4, B, 0.75, legato=0.93)
    S.line('lead2', 'marimba', 8 * 4, B, 0.32, transpose=-12, legato=0.9)
    S.line('lead', 'marimba', 16 * 4, C, 0.9, legato=0.9)
    S.line('glk', 'glock', 16 * 4, C, 0.28, transpose=12)
    S.line('wh', 'reed', 24 * 4, D, 0.7, legato=0.93, kind='flute')
    S.line('lead2', 'marimba', 24 * 4, D, 0.35, legato=0.9)
    x = S.mix({'bass': 0.7, 'gtr': 0.45, 'pad': 0.45, 'drm': 0.5, 'shk': 1.1, 'boing': 0.6, 'lead': 1.0, 'lead2': 0.6, 'wh': 0.85, 'glk': 0.7},
              {'bass': 0.08, 'gtr': 0.2, 'pad': 0.4, 'drm': 0.1, 'shk': 0.1, 'boing': 0.4, 'lead': 0.3, 'lead2': 0.3, 'wh': 0.35, 'glk': 0.45},
              rev_time=1.9, rev_gain=0.36)
    return master(x, drive=1.4), 0.0


def stage():
    S = Song(120, 30 * 4)
    prog = ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G',
            'Em', 'Am', 'F', 'C', 'Dm', 'G', 'C', 'G',
            'F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C',
            'F', 'Em', 'Dm', 'G', 'F', 'G7']
    for bar, c in enumerate(prog):
        b0 = bar * 4; sec = min(3, bar // 8)
        root, tones = low(c)
        q = c.replace('7', '')
        ep_q = 'maj7' if q in ('C', 'F') else 'm7' if q.endswith('m') else '7' if q == 'G' else ''
        # エレピ：2拍目うらと 4拍目の やさしい和音（考える じゃまを しない）
        ch = sorted(t for t in tones[:3])
        ch = [t + 12 for t in ch] + ([tones[0] + 23] if ep_q == 'maj7' else [tones[0] + 22] if ep_q in ('7', 'm7') else [])
        for bt, v in ((0, 0.42), (1.5, 0.34), (3, 0.3)):
            for m in ch:
                S.note('ep', 'ep', b0 + bt, 1.2, m, v)
        # ベース：まるい 2分＋はずみ
        for bt, off, v in ((0, 0, 0.9), (1.5, 0, 0.45), (2, 7, 0.7), (3.5, 12, 0.4)):
            S.note('bass', 'pickbass', b0 + bt, 0.6, root - 12 + off + (12 if root < midi('C3') else 0), v)
        # マレットの 細かい ふし（8分）：和音の 音を 上下
        up = sorted(t + 24 for t in tones[:3])
        pat = [up[0], up[1], up[2], up[1], up[0] + 12, up[2], up[1], up[2]]
        if sec != 2 or bar % 2 == 0:
            for k, m in enumerate(pat):
                S.note('mal', 'mallet', b0 + k * 0.5, 0.4, m, 0.34 if k % 2 else 0.42)
        # ドラム（やわらかい）
        S.hit('drm', 'softkick', b0, 0.75); S.hit('drm', 'softkick', b0 + 2.5, 0.5)
        if sec >= 1:
            S.hit('drm', 'rim', b0 + 1, 0.32); S.hit('drm', 'rim', b0 + 3, 0.38)
        for k in range(8):
            S.hit('shk', 'shaker', b0 + k * 0.5, 0.45 if k % 2 else 0.22)
        if bar % 8 == 7:
            S.hit('drm', 'tick', b0 + 3.5, 0.5); S.hit('drm', 'tick', b0 + 3.75, 0.4)
    # メロディ：少なめ（A：セレスタ・C：口笛・D：フルート）
    A = ('E5/1.5 G5/.5 C6/2 B5/1 A5/1 E5/2 r/2 F5/1.5 A5/.5 C6/1 B5/1 G5/3 r/1 '
         'E5/1.5 G5/.5 C6/2 D6/1 C6/1 A5/2 r/2 F5/1 A5/1 G5/1 D5/1 G5/3 r/1')
    B = ('B4/2 E5/2 C5/2 A4/2 A4/1 C5/1 F5/2 G5/3 r/1 '
         'F5/2 A5/2 D5/1 G5/1 B5/2 C6/3 r/1 B5/1 A5/1 G5/1 D5/1')
    C = ('A5/1.5 G5/.5 F5/2 G5/1.5 F5/.5 E5/2 G5/1 E5/1 B4/2 C5/1 E5/1 A5/2 '
         'A5/1 F5/1 D5/1 F5/1 B5/1.5 A5/.5 G5/2 E5/1 G5/1 C6/2 C6/3 r/1')
    D = 'A5/1.5 C6/.5 A5/2 G5/1.5 B5/.5 G5/2 F5/1 A5/1 D6/2 D6/1 C6/1 B5/1 A5/1 C6/1 A5/1 F5/2 G5/1 B5/1 D6/2'
    S.line('lead', 'celesta', 0, A, 0.7, legato=0.95)
    S.line('wh', 'whistle', 8 * 4, B, 0.55, legato=0.93)
    S.line('lead', 'celesta', 16 * 4, C, 0.65, legato=0.95)
    S.line('wh', 'reed', 16 * 4, C, 0.35, transpose=-12, legato=0.93, kind='flute')
    S.line('wh', 'reed', 24 * 4, D, 0.6, legato=0.93, kind='flute')
    x = S.mix({'ep': 0.55, 'bass': 0.65, 'mal': 0.75, 'drm': 0.5, 'shk': 0.9, 'lead': 0.9, 'wh': 0.75},
              {'ep': 0.35, 'bass': 0.05, 'mal': 0.4, 'drm': 0.1, 'shk': 0.1, 'lead': 0.45, 'wh': 0.4},
              rev_time=2.1, rev_gain=0.4)
    return master(x, drive=1.3), 0.0


TRACKS = {'title': title, 'stage': stage}

if __name__ == '__main__':
    for name in sys.argv[1:] or TRACKS:
        t0 = time.time()
        x, intro = TRACKS[name]()
        write_wav(os.path.join(OUT, 'hippari-' + name + '.wav'), x)
        print(name, '%.3fs' % (len(x) / SR), 'render %.1fs' % (time.time() - t0), flush=True)
