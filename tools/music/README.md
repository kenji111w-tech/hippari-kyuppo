# 音楽（オリジナル曲）の作り方

> **いまの BGM は FM 音源**（`js/fm-songs.js` の 曲を `js/kyu-fm.js` で 書き出して ループ。見本は `python3 tools/fm/render_preview.py`）。m4a の 曲は 消した。このフォルダは 前の m4a の 作り方の 記録。

KYUPPO WORKS のゲームの曲は すべて このフォルダの Python で 作曲・合成した オリジナル（サンプル音源・既存曲の素材なし）。

```
pip install numpy scipy
python3 tracks.py dungeon boss bath focus   # out/*.wav（1曲 5〜15秒）
ffmpeg -i out/boss.wav -ac 1 -c:a aac -b:a 56k -movflags +faststart boss.m4a
```

- `tracks.py`：曲（楽譜・アレンジ・ミックス）。`synth.py`：楽器・打楽器・リバーブ・ループの つなぎ目
- ループ：曲の最後の余韻を ループの頭（ボスは 前奏のあと）に重ねて 書き出すので 切れ目なし
- 再生は `js/kyu-music.js`（m4a の elst を読んで AAC の先頭の余白を除く）

- `hippari_tracks.py`（設定書 v1）：`python3 hippari_tracks.py title stage` → out/hippari-*.wav → `ffmpeg -i out/hippari-title.wav -ac 1 -c:a aac -b:a 56k -movflags +faststart ../../audio/title.m4a`（stage も 同じ）
