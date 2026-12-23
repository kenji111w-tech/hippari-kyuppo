# ひっぱりキュッポ：ステージ見直し（Fable）の 引きつぎメモ

2026-12-23。つづきを する 人（Opus）むけ。くわしい 数字は `docs/stages-audit.md`。

## やった こと
- **点検**：`node tools/audit.js から まで` → `tools/audit/NN.json`（見直し前は `tools/audit/before/`）。まとめは `node tools/audit-report.js` → `docs/stages-audit.md`。
- **作り直し 13 ステージ**：32・38・52・55・58・62・71・74・85・88・95・96・98（`js/stages2.js` の `T.REDO.list`）。1〜30 と ほかの 57 ステージは 1文字も 変えて いない（テストが ハッシュで 見て いる）。
- **★の とり直し**（`js/hippari.js` の `migrateStages`）：`T.REDO.v` が 保存の `hippari.stagesRev` より 大きい ときに 1回だけ、`T.REDO.list` の ★を `hippari.stars.old<v>` に しまって 消す。`hippari.reach` で ひらいて いた ステージは とじない。ステージえらびに 1回だけ おしらせ（`#sel-news`）と「新」の しるし。
- **テスト**：`tests/test_stages_review.py`（新）。`tests/test_hippari.py` の 31〜65 の ハッシュは「作り直した 番号を のぞく」に 直した。

## 作り直しの 手順（1ステージ）
1. `tools/frames2.js` に わく（かべ・しかけ・お題・need・minNb など）を 書く。
2. `DRY=1 V=1 node tools/redo.js 番号 たね` → `/tmp/hk/番号-たね.json`（DRY なしなら `tools/out/番号.json`）。110〜300 秒。NG の ときは 末尾の 理由の 数を 見る（`need-*`＝しかけに さわらない・`win<8`＝まどが 細い・`robust`＝まどの中 62% 未満・`straight`＝まっすぐで そろう・`F-alt`＝もっと 大きい まどが 短い 道）。
3. `tools/out/番号.json` に 置いて `node tools/design.js build`（`js/stages2.js` と `T.REDO.list` を 作る）。
4. `tools/redo-notes.json` に 1行、`node tools/audit.js 番号 番号`、`node tools/audit-report.js`、テスト ぜんぶ。
- **つぎに ★の とり直しを する ときは `tools/design.js` の `T.REDO = { v: 1` を `v: 2` に 上げ、list は「こんど 作り直した 番号だけ」に する**（v1 の 番号を 入れた ままだと、v1 の あとで とり直した ★が また 消える）。

## わかった こと（せっけいの コツ）
- 平らな かべは ずれを 広げない（道のり×角度の ずれ だけ）。**ぽよん台と まとは 丸いので ずれを 何倍にも する** → その あとに 置く ものは 近くに。まとは 道の さいごに まとめる（`tgLast`・`tgGap`）。
- うごく箱は「横に すべる 広い 箱の 上下の 面」で はね返す と、タイミングに よらず 同じ 道に なる（たてに うごく 箱は まどが 2マスに なる）。
- 旗だけの お題は かべの 形で まっすぐを ふさぐ（85 の つぼ・95 の うずまき）。
- とびら＋しかけ 2つ＋もの 5つ は まどが ほぼ 出ない。ものを 減らす か need を 減らす。

## のこり（やって いない）
- **まっすぐの まま**：65・72・82・92（まっすぐ窓 15〜45）と 100（さいごの へや・まどの 道が はね返り 1回）。わくの 案は `tools/frames2.js` に 残して ある（56・65・72・78・82・92・100）が、`redo.js` で 候補が 出なかった（56・65・78・100＝とびら＋もの 多すぎ、72＝ぽよん台で まどの中 60% 未満、82＝まと 3つ、92＝はこの 中へ 2回の はね返りで 入る 道の 方が 大きい）。
- **短い／しかけ無関係**：56・78（短い）、33・40・44・53・60・70・83・90・99 など（`docs/stages-audit.md` の さいごの 表）。
- **同じ 型**：上に 横いっぱいの とびら（40・54・63・70・80・84・90・93・100）。
- 96 は まどの中が テストの たねで 55%（せっけいの たねで 67%）。きじゅん ぎりぎり なので 余力が あれば たねを 変えて 取り直す（`RB=0.72 node tools/redo.js 96 たね`）。
- 打てる数は greedy 12回（design.js は 24回）で 決めた。88・98 は 2発（greedy 33%）で きびしめ。持ち主の 手ざわりで 3発に しても よい（`tools/out/NN.json` の `def.limit` → build）。
- 見くらべの 絵は `shots/review/`（コミット しない）。`tools/review.html?list=32,38&dir=../js` で 作れる。
