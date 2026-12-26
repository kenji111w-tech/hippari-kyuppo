#!/usr/bin/env python3
"""FM の曲を ゲームと同じエンジン（js/kyu-fm.js・js/fm-songs.js）で 書き出して、聞ける m4a と数字の確かめを作る（KYUPPO WORKS 共通）。
ヘッドレス Chromium の OfflineAudioContext → WAV → ffmpeg（AAC）。
使い方: python3 tools/fm/render_preview.py [出力フォルダ] [秒数（0=2周）] [曲…]
  出力の名前は <ゲーム>-<曲>.m4a（ゲーム＝このファイルの GAME）。once: true の曲（ファンファーレ）は 1回だけ
確かめ：ピーク ≤ -1 dBFS・ループのつなぎ目（1周の書き出し と 2周つづけて書き出したもの の まん中が同じ）・同時に鳴る FM の声 ≤ 6・1周 60〜90 秒"""
import base64, json, math, pathlib, struct, subprocess, sys
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parents[2]
GAME = {'puchi-ikusei': 'ryunosu', 'hippari-kyuppo': 'hippari', 'tsumiage-tower': 'tower'}.get(REPO.name, REPO.name)
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/user-data/outputs/fm-sample'); OUT.mkdir(parents=True, exist_ok=True)
SEC = float(sys.argv[2]) if len(sys.argv) > 2 else 40
JS = """async (id) => { const r = await KyuFM.render(KYU_FM_SONGS[id]); const d = r.buffer.getChannelData(0), n = d.length;
  const i16 = new Int16Array(n); for (let i = 0; i < n; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767)));
  let s = ''; const u8 = new Uint8Array(i16.buffer); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  const S = KYU_FM_SONGS[id], B = S.bars, dbl = v => Array.isArray(v) ? (v.length === B ? v.concat(v) : v) : v, S2 = Object.assign({}, S, { bars: B * 2 });
  ['chords', 'mel', 'counter', 'bass', 'pad', 'arp', 'drums'].forEach(k => { if (S[k] !== undefined) S2[k] = dbl(S[k]); }); if (S.crashAt) S2.crashAt = S.crashAt.concat(S.crashAt.map(x => x + B));
  const rf = await KyuFM.render(S, { fixedNoise: true }), df = rf.buffer.getChannelData(0), r2 = await KyuFM.render(S2, { fixedNoise: true, loopFrames: 2 * n }), d2 = r2.buffer.getChannelData(0); let e = 0; const W = 2000;
  for (let j = -W; j < W; j++) e = Math.max(e, Math.abs(df[(j + n) % n] - d2[n + j]));
  return { seamDiff: e, once: !!S.once, b64: btoa(s), sr: r.buffer.sampleRate, n, stats: r.stats }; }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.set_content('<html><body></body></html>')
    pg.add_script_tag(path=str(REPO / 'js' / 'kyu-fm.js')); pg.add_script_tag(path=str(REPO / 'js' / 'fm-songs.js'))
    IDS = sys.argv[3:] or pg.evaluate('Object.keys(KYU_FM_SONGS)')
    for i in IDS:
        r = pg.evaluate(JS, i); raw = base64.b64decode(r['b64']); n = r['n']; sr = r['sr']
        loop = struct.unpack('<%dh' % n, raw)
        if r['once']: data = list(loop)
        else:
            reps = 2 if SEC <= 0 else max(1, math.ceil(SEC * sr / n))
            data = list(loop) * reps
            if SEC > 0:
                data = data[:int(SEC * sr)]
                f = int(2 * sr)   # 抜き出しの最後は 2 秒で 小さく
                for k in range(f): data[-f + k] = int(data[-f + k] * (1 - k / f))
        wav = OUT / ('%s-%s.wav' % (GAME, i))
        with open(wav, 'wb') as fh:
            body = struct.pack('<%dh' % len(data), *data)
            fh.write(b'RIFF' + struct.pack('<I', 36 + len(body)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, sr, sr * 2, 2, 16) + b'data' + struct.pack('<I', len(body)) + body)
        m4a = OUT / ('%s-%s.m4a' % (GAME, i))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-ar', '44100', '-c:a', 'aac', '-b:a', '128k', str(m4a)], check=True)
        wav.unlink()
        vd = subprocess.run(['ffmpeg', '-i', str(m4a), '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        st = r['stats']; pk = max(abs(x) for x in loop) / 32767
        res[i] = dict(name=pg.evaluate('id => KYU_FM_SONGS[id].name', i), sec=round(st['sec'], 2), bars=st['bars'], bpm=st['bpm'], once=r['once'],
                      peak_dbfs=round(20 * math.log10(pk), 2), file_peak_db=float(vd.split('max_volume:')[1].split('dB')[0]), file_mean_db=float(vd.split('mean_volume:')[1].split('dB')[0]),
                      maxVoices=st['maxVoices'], stolen=st['stolen'], dropped=st['dropped'], seam_vs_continuous_maxdiff=round(r['seamDiff'], 6), render_ms=st['ms'],
                      preview=str(m4a), preview_sec=round(len(data) / sr, 1))
        print(i, json.dumps(res[i], ensure_ascii=False), flush=True)
    b.close()
bad = [k for k, v in res.items() if v['peak_dbfs'] > -1 or v['file_peak_db'] > -1 or v['maxVoices'] > 6 or v['seam_vs_continuous_maxdiff'] > 0.001 or (not v['once'] and not 60 <= v['sec'] <= 90)]
print('OK' if not bad else 'NG ' + ','.join(bad))
(OUT / ('stats-%s.json' % GAME)).write_text(json.dumps(res, ensure_ascii=False, indent=1))
sys.exit(1 if bad else 0)
