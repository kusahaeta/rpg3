# Google Play に出すときのメモ

Play Console に入れる文面と、答える項目の案。出すまでの手順は最後にまとめた。文面は iOS（`ios/AppStore.md`）とそろえてある。

## アプリの情報

| 項目 | 内容 |
| --- | --- |
| アプリ名（30字まで） | にゃんこファンタジー |
| パッケージ名 | com.kusahaeta.nyanko（あとから変えられない） |
| デフォルトの言語 | 日本語 – ja-JP |
| アプリかゲームか | ゲーム |
| 無料か有料か | 無料（あとから有料にはできない） |
| カテゴリ | ロールプレイング |
| タグ | ロールプレイング・アドベンチャー・カジュアル・シングルプレイヤー・オフライン など（最大 5 つ） |
| 連絡先のメールアドレス | ストアに公開される。問い合わせを受けるアドレスを入れる |
| ウェブサイト | https://kusahaeta.github.io/rpg3/support.html |
| プライバシーポリシーの URL | https://kusahaeta.github.io/rpg3/privacy.html |
| 配信する国 | 日本だけ（iOS とそろえる） |

どちらのページも日本語と英語の両方が書いてあり、ブラウザの言語で切りかわる（日本語以外は英語。`?lang=en` で英語に固定）。Play Console の URL は 1 つだけなので、このまま両方の言語に使える。

ホーム画面の名前は、日本語の端末で「にゃんこファンタジー」（`app/src/main/res/values-ja/strings.xml`）、ほかの言語の端末で「Nyanko Fantasy」（`values/strings.xml`）。ゲームの言語も端末の言語で決まり、タイトル画面とオプションで切りかえられる。

## 簡単な説明（80字まで）

```
ゆかいなにゃんこたちと、世界を救う旅へ。仲よくなるほどコンボ技が増える、広告なしの3D RPG。
```

## 詳しい説明（4000字まで）

`ios/AppStore.md` の「説明」をそのまま使う。

## 英語の文面（English (United States) – en-US の翻訳）

Play Console の「メインのストア掲載情報」→「翻訳を管理」で英語（en-US）を足して、自分の訳を入れる。

| 項目 | 内容 |
| --- | --- |
| アプリ名（30字まで） | Nyanko Fantasy |
| 簡単な説明（80字まで） | Save the world with a quirky crew of cats. Grow closer, unlock combos. No ads. |
| 詳しい説明（4000字まで） | `ios/AppStore.md` の「英語の文面」の説明をそのまま使う |

英語の翻訳には、英語の画面のスクリーンショット `screenshots/en/*.jpg` の 6 枚を入れる（下の「画像」）。入れなければ、デフォルトの言語（日本語）の画像が出る。

## 画像（`android/store/`）

| 項目 | ファイル | 決まり |
| --- | --- | --- |
| アプリのアイコン | `icon-512.png` | 512×512 の PNG、1MB まで。iOS のアイコン（`icon-1024.png`）と同じ画（`tools/shoot-store.mjs icon`）。角の丸めと影は Play が付ける |
| フィーチャー グラフィック | `feature-graphic.png` | 1024×500。タイトル画面を 3840×2160 で撮り（「タップして はじめる」なし）、上下を切って縮めた 英語の翻訳には、ロゴが英語の `en/feature-graphic.png` |
| スマートフォンのスクリーンショット | `screenshots/*.jpg` の 6 枚 | 1920×1080（16:9）。2〜8 枚、長い辺は短い辺の 2 倍まで |
| 7 インチ・10 インチのタブレット | 同じ 6 枚 | 任意。入れるとタブレットの検索で出やすい |

スクリーンショットは App Store と同じ 6 枚・同じ見出し（`ios/AppStore.md` の「スクリーンショット」）。`tools/store-compose.mjs <撮ったフォルダ> ja` が iPhone の分といっしょに 1920×1080 で書き出す（16:9 なので上下は切らない）。英語版は `SHOT_LANG=en` で撮った絵から `tools/store-compose.mjs <撮ったフォルダ> en` で、`screenshots/en/` に書く（見出しは App Store の英語版と同じ）。iPhone の 2868×1320 は横長すぎて（2.17:1）Play では受け付けない。

フィーチャー グラフィックは、夕暮れの空にしたあと（2026-10-25）に `tools/shoot-title.mjs` で撮った。撮りなおすときは：

```
PORT=8937 node .claude/serve.js
node tools/shoot-title.mjs title-4k.png 3 nostart      # 3840×2160（フィーチャー グラフィック用）
```

紹介動画は `promo/google-play-1920x1080.mp4`（30 秒）。Play Console には YouTube の URL を入れるので、YouTube に上げて（公開か限定公開。広告なし）その URL を「プレビュー動画」に入れる。中身と作りなおし方は App Store のプレビューと同じ（`ios/AppStore.md` の「プレビュー動画」）で、まん中の 16:9 だけを切り出している。

フィーチャー グラフィックは、3840×2160 の上下をまん中で切って 3840×1875 にし、1024×500 に縮める（樹冠が多く入るので、下に寄せるよりまん中がよい）。

## アプリのコンテンツ（ポリシーの申告）

- **プライバシー ポリシー**：上の URL
- **広告**：含まない
- **アプリのアクセス権**：すべての機能が制限なしで使える（ログインなし）
- **コンテンツのレーティング**（IARC のアンケート）：カテゴリは「ゲーム」。暴力は「アニメ・ファンタジーの暴力」（ねこやモンスターの戦い、血は出ない）。性的な内容・ホラー・ギャンブル・薬物・下品な言葉・ユーザーどうしのやりとり・位置情報の共有・デジタル商品の購入はすべて「いいえ」
- **ターゲット ユーザー**：13 歳以上の年齢層を選ぶのが手軽。13 歳未満を含めると「ファミリー ポリシー」の審査が加わる（広告もデータの収集もないので満たせるはずだが、項目が増える）
- **データ セーフティ**：「収集・共有するデータはない」。外と通信しない（`fetch`・`XMLHttpRequest`・`WebSocket` も外の URL もなく、WebView はゲームの外へ移らない）。セーブは端末の中（WebView の localStorage）。Android の自動バックアップ（`allowBackup`）でユーザー自身の Google アカウントに残るのは「収集」に入らない
  - レビューのお願い（Play In-App Review）で入力された評価と感想は、Play ストアが受け取る。アプリには何も渡らず、インターネットの権限も増えない。Google は「申告の答えは開発者が決める」としているので、出す前に一度見なおす（[公式の説明](https://developer.android.com/guide/playcore/in-app-review#data-safety)）
- **広告 ID**：使わない
- **金融・健康・ニュース・政府のアプリ**：どれでもない

## 出すまでの手順

1. [Play Console](https://play.google.com/console/) でデベロッパー アカウントを作る（登録料 25 ドル、本人確認あり）
2. このリポジトリで `sh android/tools/make-upload-key.sh` を 1 度だけ実行し、アップロード鍵を作る。鍵は `~/.android/nyanko-upload.jks`、パスワードは `android/keystore.properties`（どちらもリポジトリに入らない）。鍵とパスワードは別の場所にも控える
3. `sh android/tools/release.sh` で AAB を作る。`versionCode` は main のコミット数（iOS のビルド番号と同じ）、`versionName` は `app/build.gradle` の `1.0`
4. Play Console → アプリを作成 → 上の表のとおりに入れる。アプリの署名は「Google Play アプリ署名」（はじめの AAB を上げると自動で有効になる）
5. まず「内部テスト」に AAB を上げ、手元の Android で入れて通しで遊べるかを確かめる
6. 個人のアカウント（2023-11-13 以降に作ったもの）は、**クローズド テストに 12 人以上が 14 日続けて参加**しないと製品版に出せない。テスターの Google アカウント（Gmail）を集めてクローズド テストに招き、14 日たったらダッシュボードから「製品版へのアクセス」を申し込む
7. 製品版のリリースを作って審査に出す（数時間〜数日）

## つまずきやすいところ

- **レビューのお願い**：タマが仲間になる会話のあと、一度だけ出す（`js/story.js` の `askReview` → `MainActivity` の `ReviewRequest`）。出すかどうかは Play ストアが決め、手元で入れた APK では出ない。画面を確かめるときは「内部テスト」に上げ、Play ストアから入れる（まだレビューを書いていないアカウントで）
- **向ける API**：2026-08-31 から、新しいアプリと更新は API 36（Android 16）向けでないと出せない。毎年 8 月末に 1 つ上がるので、そのたびに `app/build.gradle` の `compileSdk`・`targetSdk` を上げる
- **戻るキー**：API 36 向けにすると、Android 16 では `onBackPressed` が呼ばれない。`MainActivity` で `OnBackInvokedCallback` も登録して、どちらでも裏に回るだけにしてある
- **タブレット**：Android 16 は大きい画面でアプリの向きの指定を無視するが、ゲーム（`android:appCategory="game"`）は対象外。これで横画面のまま遊べる
- ビルドは Android Studio の JDK 17 で通る。Android Studio で開くときは、AGP 8.13 に合う新しい版（2025 年以降）に上げておく
