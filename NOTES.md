# ひっぱりキュッポ：ステージ見直し（Fable）の 引きつぎメモ

2026-12-23。つづきを する 人（Opus）むけ。くわしい 数字は `docs/stages-audit.md`。

## やった こと
- **点検**：`node tools/audit.js から まで` → `tools/audit/NN.json`（見直し前は `tools/audit/before/`）。まとめは `node tools/audit-report.js` → `docs/stages-audit.md`。
- **作り直し 15 ステージ**：32・38・52・55・58・62・71・74・82・85・88・92・95・96・98（`js/stages2.js` の `T.REDO.list`）。1〜30 と ほかの 55 ステージは 1文字も 変えて いない（テストが ハッシュで 見て いる）。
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
- **まっすぐの まま**：65・72（まっすぐ窓 25・21）と 100（さいごの へや・まどの 道が はね返り 1回）。わくの 案は `tools/frames2.js` に 残して ある（56・65・72・78・100）が、`redo.js` で 候補が 出なかった（56・65・78・100＝とびら＋もの 多すぎ、72＝ぽよん台で まどの中 60% 未満）。
- 92 は まっすぐは 消えたが、2回 はね返って はこに 入る 短い 道の まど（44マス）が のこり、greedy は 2発で 83%（めあて 46%）と まだ やさしい。82 は まとを 3→2 に した。
- **短い／しかけ無関係**：56・78（短い）、33・40・44・53・60・70・83・90・99 など（`docs/stages-audit.md` の さいごの 表）。
- **同じ 型**：上に 横いっぱいの とびら（40・54・63・70・80・84・90・93・100）。
- 96 は まどの中が テストの たねで 55%（せっけいの たねで 67%）。きじゅん ぎりぎり なので 余力が あれば たねを 変えて 取り直す（`RB=0.72 node tools/redo.js 96 たね`）。
- 打てる数は greedy 12回（design.js は 24回）で 決めた。88・98 は 2発（greedy 33%）で きびしめ。持ち主の 手ざわりで 3発に しても よい（`tools/out/NN.json` の `def.limit` → build）。
- 見くらべの 絵は `shots/review/`（コミット しない）。`tools/review.html?list=32,38&dir=../js` で 作れる。

# 磨き（KYUPPO WORKS 設定書 v1）2026-12-24
設定書：`/home/claude/brand/kyuppo-bible.md`（リグ `js/kyuppo-rig.js` は `brand/bible/kyuppo-rig.js` の 写し。`tests/test_polish.py` が 同じか 見る）。ルール・ステージ・物理・点・記録は 変えて いない。
- **キュッポ**（`js/art.js` の `kyuppo`）：設定書の すがた（とがった 耳・大きい 顔・1番の 丸・ツヤ・ひげ）＋ リグの 顔。むかしの 顔の 名前（pull・joy・worry・dizzy・happy）も 使える（`HippariArt.faceName`）。`o.pose`＝{name:'cheer'|'flinch', t}。
- **表情**（`js/hippari.js` の setMood(mood, ms, face, pose, delay)・faceNow・poseNow）：ひっぱる＝focused（sim.render）／当たり＝excited／クリア・ボス げきは＝proud＋cheer（一筆は excited）／へや・フロアの ぜんめつ＝happy＋cheer／あな＝surprised＋flinch（もどってから）／ダメージ＝surprised＋flinch／からぶり・…＝worried／のこり 1発・ハート 1＝worried／打てる数 切れ・ゲームオーバー＝sad。`__hip.feel()` に face・pose。mood（joy／worry）は むかしの まま（test_feel）。動きを減らす では ポーズなし。
- **テキ・ボス**（`js/dungeon.js`）：線は こげ茶 #5A3E2B・左上の ツヤ・まばたき（blinkAt）・1体ずつ 個性（ポム＝ゆれる 葉と 口・トゲコロ＝きば・フワ＝にっこり・ポンポコ＝あせ・カチカチ＝ツヤと 口・スモリン＝まばたき・ハネカエル＝きらっ）。ボス Lv2＝つの＋きば・Lv3＝かんむり＋ひげ。`HippariDungeon.drawBossIcon(g, lv)`。
- **UI**：タイトルの 絵＝空と 雲と 草・キュッポ（とぶ＝excited・着地＝happy→wink）・下に KYUPPO WORKS の マーク。ステージえらび＝つぎの ステージの 上で キュッポが ふわふわ・ボタンの 影と 押しこみ。HUD＝うすい 影の 帯。結果（ステージ・ダンジョン）＝カードの 右上に キュッポ（proud／happy／excited／sad／wink）が ポップ。キュッポの 絵は SVG を `<img>` に して 入れる（ボタンの 文字に「1」が まざらない）。
- **曲**：タイトル・ステージえらび・結果＝`audio/title.m4a`「ぽーんと 午後の はねっこ」（F・126・60.95 秒）、ステージ・エンドレス・今日の1回＝`audio/stage.m4a`「はね返り ひらめき帳」（C・120・60 秒・×0.85）。ダンジョン・ボスの 曲は そのまま（ボスは 大きかったので ×0.7）。曲ごとの 大きさは `kyu-music.js` の tracks[name].gain。作曲は `tools/music/hippari_tracks.py`。ファンファーレ（クリア・ボス・フロア クリア）の 間 2.3 秒 BGM を 小さく。
- **曲（FM 音源・いま）**：m4a を やめて FM 音源の 新曲 4つ（`js/fm-songs.js`・エンジン `js/kyu-fm.js`＝KYUPPO WORKS 共通）。title「ぽよんと 発射台」A 144・66.7 秒／stage「はねかえり 考えちゅう」B♭ 112・68.6 秒／dungeon「どんぐり 洞窟 たんけん」Gm 120・72 秒／boss「でっかい やつが きた」F♯m 156・67.7 秒。大きさは どれも 0.22。効果音は 矩形波。タイトルに BGM・効果音の 音量の つまみ（hippari.settings の bgmVol・seVol）。確かめ `tests/test_fm.py`、見本 `python3 tools/fm/render_preview.py`。
- **効果音**（`js/sound.js`）：master 0.45・fall／undo を「低い 1音＋ノイズ」に・best を 1.3 秒の ファンファーレに・dSafe を 上がる 2音に・dFloor に のばす 和音。
- 写真：`python3 tools/polish/shots.py before after`（before は `git archive ef4d7b3 | tar -x -C /home/claude/polish_srv_hippari/before`）→ `shots/polish/`（コミット しない）。

# 改善 2612（持ち主 承認ずみ 2026-12-29：ぜんぶ 出す・★は そのまま・打てる数は 道具の まま・かぜと うごく箱だけ 直す）
- **遊び方の あと**：キットから 出た 遊び方（?tutorial=1・`KyuppoBrand.onTutorial`＝`tutorialFromKit`）は おわると `start('stage')`（つぎの ステージ・はじめての 人は 1）。前は `openTutorial('dgn')` で ダンジョンの 入口へ 行って いた。ダンジョンの 遊び方は 前から ある しくみ（`settings.dgTutDone`・ダンジョン／今日のダンジョンを はじめて ひらく とき）の まま。
- **お題の帯**：`STG.goalParts(goal)`＝切っては いけない かたまり。`setGoalText`→`fitGoal`（js/hippari.js）が 1行に 入らない ときだけ `#goalbar.two`（2行）を つけ、高さが 変わったら `fit()`。「…」は 使わない。はじめの「お題：…」（`.warn.info`）は 空白で 折り返す。
- **確かめ**：`tests/test_improve.py`（1＝お題の帯 100 ステージ × 390・320、2＝遊び方の 流れ、3＝しかけ直しの 案）。前の コード（19fff04）で 走らせると 1 と 2 が NG に なる ことを 確かめた。
- **しかけ直し（8つ）**：53・63・83（さいしょの 案）＋ 60・65・70・88・90（承認の あと。かぜ・うごく箱）＝`T.PROPOSAL.list`。90 は ★ 3→2・65 は ★ 3→2 と あな 2→1・63 は ★ 4→3。88 は `T.REDO` にも 入った まま（`tools/out/88.json` の `fable` を のこす）。ぽよん台（40・46・49・56・72・74）と われる箱だけ（44・78 ほか）は 手を 入れない と 決まった。道具 `node tools/improve/regimmick.js 番号 たね 秒`（`OUT=1` で `tools/out/番号.json`）→ `node tools/design.js build` → `node tools/audit.js 番号 番号` → `node tools/audit-report.js`。わくは `tools/frames2.js` の さいご（`lastAfterNeed`＝さいごの 1つを しかけの すぐ あとに 置く、を `tools/redo.js` に 足した）。前の データは `tools/out/NN.json` の `before`。
  - **★は とり直しに して いない**（`T.REDO` は v1 の まま）。承認の ときに「とり直しに する」なら NOTES の 上の 手順どおり `v: 2`・list は 53・63・83 だけ。
  - **承認されなかったら**：`git checkout 19fff04 -- tools/out/53.json tools/out/63.json tools/out/83.json tools/audit/53.json tools/audit/63.json tools/audit/83.json` → `node tools/design.js build` → `node tools/audit-report.js` → `tests/test_hippari.py` の ハッシュを 1250851001 と もとの 番号に もどし、`tests/test_improve.py` の 3 を 外す。
  - わかった こと：かぜ（へや いっぱいの 川）と 横に すべる 広い うごく箱は 候補が すぐ 出る（1〜2分）。ぽよん台は 丸くて ずれを 広げる ので 候補が 少ない（49 は 3回 さがして 0〜1、83 は ぽよん台を 半径 20 に して さいごの 旗を すぐ 先に 置いて やっと 1つ）。われる箱だけの ステージは「ぬいても 同じ 道」に なりやすい（わると 速さが 7割に なる だけ）。
- **確認版**：`python3 tools/improve/make_preview.py` → `/home/claude/hippari-preview`（キットの 読みこみを 外す・確認版メニュー・ぜんぶの ステージを えらべる）。`python3 tools/improve/check_preview.py` で 外への 読みこみ なし・エラー 0・保存が 使えなくても 動く ことを 見る。claude.ai の 非公開ページ（アーティファクト）に 出す。
- 写真：`python3 tools/improve/shots.py <フォルダ> before|after [番号…]`・`python3 tools/improve/review_shots.py <前の フォルダ> 53,63,83` → `shots/improve/`（コミット しない）。
- 一覧（ポータル）の 紹介文：`kenji111w-tech.github.io` の ブランチ `improve-2612`（catalog.json・catalog.js。main へは まだ）。
