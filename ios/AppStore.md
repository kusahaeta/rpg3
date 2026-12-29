# App Store に出すときのメモ

App Store Connect に入れる文面と、答える項目の案。審査に出すまでの手順は最後にまとめた。

## アプリの情報

| 項目 | 内容 |
| --- | --- |
| 名前（30字まで） | にゃんこファンタジー |
| サブタイトル（30字まで） | かわいいにゃんこと不思議な世界を大冒険 |
| バンドル ID | com.kusahaeta.nyanko |
| SKU | nyanko-fantasy |
| 主な言語 | 日本語（英語のローカリゼーションも足す。下の「英語の文面」） |
| カテゴリ | ゲーム › ロールプレイング（2つ目：ゲーム › アドベンチャー） |
| 価格 | 無料（App 内課金なし） |
| 対応機種 | iPhone だけ（iPad では iPhone 用の画面で動く） |
| プライバシーポリシーの URL | https://kusahaeta.github.io/rpg3/privacy.html（日本語と英語。ブラウザの言語で切りかわる） |
| サポートの URL | https://kusahaeta.github.io/rpg3/support.html（日本語と英語。問い合わせは Google フォーム：https://docs.google.com/forms/d/e/1FAIpQLSc08dt3hJR7oivL-jWh4hT5vhKLhDDexTu3wUKwtm-2VaoFsg/viewform） |
| 著作権 | 2026 kusahaeta |

ホーム画面に出る名前は、日本語の端末で「にゃんこ」、英語の端末で「Nyanko」（`ja.lproj`・`en.lproj` の `InfoPlist.strings`）。ゲームの言語も端末の言語で決まり、タイトル画面とオプションで切りかえられる。

## プロモーション用テキスト（170字まで・審査なしでいつでも変えられる）

```
食いしんぼうの勇者、無口なツッコミ役、失敗しない（はずの）天才魔法使い、戦闘中でも寝るヒーラー。
そんなでこぼこな猫たちが、世界を救う旅に出る。笑って、ぶつかって、少しずつ本当の仲間になっていくRPG。
広告なし・課金なし・最後まで無料
```

（2026-11-08 に入れた。それまでの「広告なし・課金なし・最後まで無料」だけのころは、プロダクトページを見た人の約 8% がダウンロードしていた）

## 説明

```
くせが強いけど、なぜか憎めない。
そんなにゃんこたちと、世界を救う冒険へ！

ぽかぽか村に暮らす、くいしんぼうなにゃんこ・ミケ。
流れ星が落ちた村はずれの丘で出会ったのは、空からやってきた不思議な黒猫だった。
世界を支える生命樹「にゃんだーの樹」が弱りはじめ、世界のあちこちで不思議な異変が起きている。
一匹ではできないことも、仲間とならきっと乗り越えられる。

2頭身のかわいいにゃんこたちが、ぽかぽか村から魔王城まで旅をする3DコマンドRPGです。

■ くせの強い仲間たち
・ミケ：勇者なのに、魚を見るとついつまみ食い。困っている猫はほうっておけない
・クロ：無口でクールなツッコミ役。……でも、すぐ照れる
・シロ：自称・天才魔法使い。「ファイア！」と唱えたのに、なぜか魚が降ってくる
・タマ：とにかくよく寝る。戦闘中でも寝る。たんぽぽの綿毛のてっぺんでも寝る
そして……？
ボケとツッコミが止まらない旅のなかで、笑って、ケンカして、助けあって。
にゃんこたちは少しずつ、本当の仲間になっていきます。

■ 戦略とユーモアがいっぱいのターン制バトル
速さで決まる行動順を読み、仲間で分けあうスキルポイントをやりくり。
敵の弱点を突いて「弱点撃破」を決めたら、ためた必殺技で一気にたたみかけよう！
ただし、タマはときどき戦闘中に寝てしまうし、シロの魔法はたまに失敗して、魚が降ってくることも……！？

■ 仲よくなるほど、強くなる
いっしょに戦い、話すほど、二匹ずつの友情が深まります。
戦闘中にふたりの掛け合いが聞けるようになり、ふたりで放つコンボ技も解放！
友情から生まれる、ふたりだけの特別なイベントも見られます。

■ 行く先々で、ひと騒動！
坂を転がってくる大岩をよけながら進んだり、仲間を入れかえて、それぞれの得意わざで道をひらいたり。
笑わせないと通れない道や、ひらめきで解く謎も……！？
場所が変わるたびに、ちがう遊びが待っています。
宝箱さがしや、ちょっと変わった住人たちとのおしゃべりも、旅のお楽しみ。

■ おしゃれも楽しめる
シルクハットにタキシード、むぎわら帽子にはっぴ。
着せかえた姿のまま、冒険も会話も戦闘も。お気に入りのコーデで旅に出よう！

■ 安心して遊べる
・広告なし・アプリ内課金なし。最後まで無料で遊べます
・オフライン対応（インターネット接続不要）
・セーブは自動
・横画面でプレイ
```

（2026-11-15 に書き直した。ねらいは、読んだ人が「楽しそう」と思うこと。しくみの名前（行動順・共有のスキルポイント・弱点撃破）は残したうえで、そのしくみで何が起きるかを具体的な場面で言う：猫ごとのボケ、おしゃれ。技の名前と動きの説明、仕掛けや場所の中身（むすっと幕・光の鏡・時の水晶など）は入れない。遊ぶ前の人には伝わらず、ネタバレにもなる。探索は寄り道を売りにしない（寄り道は行き止まりの宝箱と住人の会話くらい。笑わせる道や仕掛けは本筋にある）。探索の売りは、本筋の道にある場所ごとの仕掛け（切り通しの大岩・関所で仲間の得意わざ・笑わせる道・光や時の謎）。例はネタバレの少ない第二章のものにする。宝箱と住人はおまけなので最後に軽く。呼びかけ（「〜しよう！」）で遊ぶ人の目線にする）

## キーワード（100字まで・カンマ区切り）

```
RPG,ねこ,猫,にゃんこ,コマンドバトル,ターン制,3D,冒険,ファンタジー,友情,かわいい,オフライン,ロールプレイング
```

## 英語の文面（English (U.S.) のローカリゼーション）

App Store Connect で「English (U.S.)」のローカリゼーションを足して入れる。日本以外でも配信するときは「価格および配信状況」で国を選ぶ（英語の文面を入れるだけなら、配信する国は変わらない）。

| 項目 | 内容 |
| --- | --- |
| 名前（30字まで） | Nyanko Fantasy |
| サブタイトル（30字まで） | A Cozy 3D Cat RPG Adventure |
| プライバシーポリシーの URL | https://kusahaeta.github.io/rpg3/privacy.html?lang=en |
| サポートの URL | https://kusahaeta.github.io/rpg3/support.html?lang=en（英語の問い合わせは Google フォームの英語版：https://docs.google.com/forms/d/e/1FAIpQLSeYLTOc9VE4JJbzA2dVWAYEYCVrlzm1p5cn1U8KDmjzHs4fWg/viewform） |

プライバシーポリシーとサポートのページは、1 つのページに日本語と英語の両方が書いてあり、ブラウザの言語で切りかわる（日本語以外は英語）。`?lang=en`／`?lang=ja` を付けると、その言語で開く。

プロモーション用テキスト（170字まで）：

```
Cute two-head-tall cats journey from a cozy village to the end of the world in this 3D turn-based RPG. The closer your party grows, the more combo moves you unlock.
```

説明：

```
Quirky, but impossible not to love.
Join these cats on an adventure to save the world!

Mike is a food-loving calico cat who lives in the village of Cozyville.
On the hill outside the village where a shooting star fell, Mike meets a mysterious black cat who came from the sky.
The great Nyander Tree that supports the world is weakening, and strange things are happening all over the world.
What one cat can't do alone, friends can surely overcome together.

A 3D turn-based command RPG in which adorable two-head-tall cats travel from their village all the way to the Demon King's castle.

■ A Quirky Crew
・Mike: A hero who can't resist snacking on any fish in sight, and can't ignore a cat in trouble
・Kuro: The quiet, cool-headed straight man. ...But easily flustered
・Shiro: A (self-proclaimed) genius mage. She casts "Fire!" and somehow, fish rain from the sky
・Tama: Sleeps. A lot. Sleeps in battle. Sleeps on top of a dandelion puff
And then...?
On a journey full of jokes and comebacks, they laugh, squabble, and help each other out,
and little by little, they become true friends.

■ Turn-Based Battles Full of Strategy and Humor
Read the turn order decided by speed, and manage the skill points your whole party shares.
Strike enemy weaknesses for a "Weakness Break," then finish them off with your charged-up Ultimates!
Just know that Tama sometimes dozes off mid-battle, and Shiro's spells sometimes fail and make fish rain from the sky...?!

■ The Closer They Get, the Stronger They Are
Fight and talk together, and the bond between each pair of cats grows.
Unlock their banter in battle, and powerful combo moves for two!
You can also see special events just for the two of them, born from their friendship.

■ Something's Always Happening!
Dodge giant boulders rolling down a slope, or swap your lead cat and use each friend's special skill to clear the way.
There are paths you can only pass by making someone laugh, and puzzles that take a flash of inspiration...?!
Every new place brings a new kind of fun.
Hunting for treasure chests and chatting with some delightfully odd locals add to the journey, too.

■ Dress Up, Too
Top hats and tuxedos, straw hats and happi coats.
Your outfits show up everywhere: exploring, in story scenes, and in battle. Head out in your favorite look!

■ Play with Peace of Mind
・No ads, no in-app purchases. Free all the way to the end
・Play offline (no internet connection needed)
・Saves automatically
・Played in landscape
・Play in English or Japanese (switch anytime from the title screen or Options)
```

キーワード（100字まで）：

```
rpg,cat,cats,kitten,turn-based,3d,adventure,offline,cute,story,party,jrpg,friendship,meow,quest
```

スクリーンショットは、英語の画面のものを `ios/screenshots/en/` に用意した（日本語版と同じ 6 枚・同じサイズ。下の「スクリーンショット」）。English (U.S.) のローカリゼーションにはこちらを入れる。プレビュー動画も英語版 `promo/app-store-1920x886-world-en.mp4`（英語の画面・英語の見出し。下の「プレビュー動画」）を English (U.S.) に入れる。入れないと、主な言語（日本語）の分が出る。

## 年齢レーティングの答え

- アニメまたはファンタジーの暴力：まれ／軽度（ねこやモンスターの戦い。血は出ない）
- ほかの項目（リアルな暴力・性的な内容・ホラー・ギャンブル・酒やたばこ・下品な言葉・医療の情報など）：なし
- 制限のない Web アクセス・ユーザーどうしのやりとり・ユーザーが作る内容：なし
- 広告：なし／App 内課金：なし

答えから自動で決まる。9+ の見こみだったが、ストアでは 13+ になった（戦闘がゲームの中心なので、そのままにする）。

## App のプライバシー

「データを収集していません」を選ぶ。本アプリは外と通信しない（`fetch`・`XMLHttpRequest`・`WebSocket` も外の URL もなく、WebView はゲームの外へ移らない）。アプリのプライバシーマニフェストは `ios/Nyanko/PrivacyInfo.xcprivacy`。

## 輸出コンプライアンス

`Info.plist` に `ITSAppUsesNonExemptEncryption = false` が入っているので、アップロードのたびに聞かれない。

## 審査へのメモ（App Review Information の Notes）

はじめての提出では「審査の記録が少ないアカウントなので、くわしく教えて」と、iPhone 実機での画面収録と 5 つの問いへの答えを求められた（2026-10）。下の英文を App Store Connect の返信と Notes の両方に入れ、画面収録を返信に添える。次の提出からも Notes に残しておく。日本以外でも配信するときは、5 の 1 文目を「The app is distributed on the App Store in Japan and other regions.」に変える。

```
Thank you for reviewing our app. Below is the information you requested. A screen recording captured on a physical iPhone running the latest iOS is attached to this reply.

1. Screen recording
The recording starts from the Home Screen, launches the app, and shows the typical flow: title screen, new game, the opening story scene, exploring the field (moving, talking to villagers, opening a treasure chest), a turn-based battle, and the menu.
The app has no account registration, no login, no user-generated content, and no paid content or In-App Purchases, so none of those flows exist.

2. Purpose and target audience
Nyanko Fantasy is an offline, single-player 3D turn-based RPG in which a party of cute two-head-tall cats travels from their village to the end of the world. It is meant for players (rated 13+) who enjoy story-driven RPGs. It provides a complete adventure with exploration, puzzles and turn-based battles, and the bonds between party members unlock combo skills and special events. The game is free, with no ads and no In-App Purchases.

3. Setup and how to access the main features
No login, account or sample files are needed. Launch the app and tap the title screen to start a new game; progress is saved automatically on the device.
The game is played in landscape. Field: drag on the left half of the screen to move, drag on the right half to rotate the camera, tap "Attack" (攻撃) to strike enemies, and tap "Check" (調べる) to talk to characters and open chests. Running into an enemy starts a battle (hitting it with "Attack" first gives a first strike); in battle, tap the skill buttons to act.
The game text is available in English and Japanese. The language follows the device language and can be switched from the language buttons on the title screen or from Options in the menu.

4. External services
None. All game content is bundled in the app. The app does not connect to the internet and uses no third-party services such as analytics, advertising, authentication, payment or AI services. It uses the open-source three.js library (MIT License) inside the app for 3D rendering.

5. Regional differences
The app is distributed on the App Store in Japan and other regions. There are no regional differences in features or content; the app works the same way everywhere.

6. Regulated industry / third-party material
Not applicable. The app is a game and is not in a regulated industry. The characters, story, 3D models, art and music are original works created by the developer; three.js is used under the MIT License.
```

画面収録の撮り方（iPhone 実機・最新の iOS）：

- 審査に出したのと同じビルドを TestFlight で入れ、セーブを消して（アプリを入れなおす）はじめから撮る
- コントロールセンターの「画面収録」で撮る。マイクはオフ。ホーム画面から始めて、アイコンをタップして開くところを必ず入れる
- 流れ：タイトル → はじめから → 最初の会話（何回か送れば十分） → フィールドを歩く・住人と話す・宝箱を開ける → 戦闘を 1 回勝つ → メニューを開く。2〜4 分におさめる
- 写真アプリで頭とおしりを切って、返信に添付する。大きすぎて添付できないときは、限定公開の動画（YouTube の限定公開など）のリンクを返信に書く

## スクリーンショット

iPhone 6.9 インチ（横 2868×1320）を 3〜10 枚。`ios/screenshots/` の 6 枚を、ファイル名の番号の順に入れる。最初の 1〜3 枚でゲームの中身（戦闘・冒険）が伝わるよう、戦闘と探索を先に、タイトルは最後にした（2026-11-01）。戦闘のほかは、どの 1 枚も猫の顔が見えるようにした（2026-11-08。いちばんの売りの顔が、後ろ姿ばかりで伝わらなかったため）。顔を見せるための向き・並びは撮るときだけ変え、ゲームの画面はそのまま。

| ファイル | 中身 | 見出し |
| --- | --- | --- |
| 01-combo | 古代遺跡・外庭で、ミケとクロのコンボ技「にゃんこブレイク」の二つの斬撃が、石のねこ像の前で X に重なったところ | 仲間とのコンボ技 |
| 02-field | 冒険の 3 か所を縦に 3 つ並べる：魔王領の南の広場で、城門と猫の頭の形の魔王城の大塔（耳と光る目）を背にこちらへ歩いてくる 4 匹（低いカメラで少し見上げ、大塔の顔を見出しより下に）、まどろみの林・大樹のうろの東の高台を地面すれすれから見上げた、綿毛のたんぽぽと赤いきのこのそばを歩いてくる 4 匹（画角を広げて綿毛ときのこを列に入れる）、笑顔の塔 1F の大ロビーで、むすっと幕の舞台と玉のりの玉を背にこちらへ歩いてくる 4 匹。立ち止まると記念撮影のようになるので、少しななめに歩いているところを撮る。4 匹は左からクロ・タマ・ミケ・シロに横へ広げて並べる（ふだんの並びではタマがミケの真後ろに隠れる）。地名・目的・仲間の顔のアイコンと、目的地の光の柱・距離の札は隠す | かわいいにゃんこと不思議な世界を大冒険 |
| 03-yoroi | くろねこ谷で、ミケの番に「勇者のつるぎ」でさまよう鎧を狙うコマンド選択（下の仲間・技のボタンを切らないよう、上を切る） | ターン制のコマンドバトル／弱点を狙って有利に導こう（2 行） |
| 04-fit | おしゃれの 4 匹を縦に 4 つ並べる（ミケ：むぎわら帽子・はっぴ、クロ：シルクハット・タキシード、シロ：ベレー帽・まるメガネ、タマ：ピエロ） | 帽子にマントに服 おしゃれも楽しい |
| 05-friends | 会話の 4 匹を 2×2 で 1 枚に。会話ウィンドウは隠し、セリフの代わりに猫ごとの紹介文を下に入れる（魚の話はミケだけ）。上の段はシロの名のり（第二章「自称・天才魔法使い」）とクロの照れ顔（第一章「空から来た黒猫」で魚をもう一匹すすめたとき）、下の段はミケが両手を挙げる（第一章「魚どろぼう」の「すっごくおいしかったよ！」）とタマが綿毛のてっぺんで寝ているところ（第二章「綿毛の上の子猫」、寄って下から見上げる）。紹介文に顔がかからないよう、猫は画面の上寄りに撮る | なし（紹介文：天才（自称）シロ。／魔法はだいたい予想外。・クールなクロ。／……でも、すぐ照れる。・勇者ミケ。／今日も魚をつまみ食い。・タマは寝てる。／だいたい寝てる。） |
| 06-title | タイトル。樹とロゴの構図はそのままで、5 匹がふり向いてこちらに顔を向けたところ。表情とポーズで性格を見せる：ミケは笑って手をあげる、クロはむすっとそっぽ、シロは杖をかかげて得意げ、タマはまくらを抱いて立ったまま居眠り、マオウはあごを上げて見くだす（ゲームのタイトルは後ろ姿。「タップして はじめる」と言語ボタンなし） | なし |

見出しはゲームの画面の上に重ねる（ゲームと同じ丸ゴシック。英語版は英語の見出し）。ゲームの画面は枠の横はばいっぱいに広げ（左右に星の帯を残さない）、はみ出す上下を切る。

- 6.1／6.3 インチの枠は `6.3inch/`（2622×1206）、6.5 インチの枠は `6.5inch/`（2778×1284）。6.9 インチの分があれば、ほかのサイズは要らない
- 英語版は `en/` に同じ並び（`en/` のすぐ下が 6.9 インチ、`en/6.3inch/`・`en/6.5inch/`・`en/header.png`・`en/search.png`）。English (U.S.) のローカリゼーションに入れる
- ヘッダの画像は `header.png`（3840×1646。PNG だけ）、検索結果の画像は `search.png`（3840×2560）。App Store Connect の「ヘッダと検索結果」で、それぞれの欄に別々に入れる（「ヘッダの素材を検索結果にも使う」は選ばない）。端は機種や向きで切られ、必ず見えるのは [Apple の言う Art safe area](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications) だけ：ヘッダはまん中の 1646×661、検索結果はまん中の 2168×1030。ロゴと 5 匹の顔をその中におさめ、外がわは丘・樹・空の景色だけにした。はじめは 1 枚（5244×2950）を両方に使い回していたが、必ず見えるのが 1402×962 しかなく、検索結果で見切れた（2026-12-29 に作り直し）。画は 06-title と同じ、5 匹がこちらを向いた性格のポーズ。Google Play のフィーチャー グラフィック（`android/store/feature-graphic.png`、1024×500）は 06-title の画から作る

作りなおすときは、ゲームの画面（16:9）だけを 3840×2160 で撮ってから、`tools/store-compose.mjs` で切り抜き・並べ・見出しを入れる。撮るのは `tools/shoot-store.mjs`（紹介動画の録画と同じ仮の時計でコマ送りするので、毎回同じ画になる。いくつも同時に動かすと読みこみの速さで 1〜2 コマずれるので、1 つずつ撮る）（タイトルも）。ヘッドレスの Chrome で `?debug` のゲームを開き、画質は「なめらか」に固定して撮る。場面の中身・切り方・見出しの文は、それぞれのスクリプトの SHOTS・SLIDES に書いてある：

```
PORT=8937 node .claude/serve.js
for n in combo demon woods tower yoroi fit-mike fit-kuro fit-shiro fit-tama shiro kuro oishii tama title; do node tools/shoot-store.mjs $n <撮るフォルダ>/ja/$n.png; done
node tools/store-compose.mjs <撮るフォルダ>/ja ja     # ios/screenshots/ の 3 サイズと android/store/screenshots/
```

英語版は `SHOT_LANG=en` を付けて `<撮るフォルダ>/en/` に撮り、`node tools/store-compose.mjs <撮るフォルダ>/en en`（`ios/screenshots/en/` と、Google Play の `android/store/screenshots/en/` に書く）。ヘッダと検索結果は `node tools/shoot-store.mjs header ios/screenshots/header.png` と `node tools/shoot-store.mjs search ios/screenshots/search.png`（英語版は `SHOT_LANG=en` で `en/` の下に。大きさ・切れない範囲・並べ方は、スクリプトの WIDE）。フィーチャー グラフィックは、日本語の title.png（3840×2160）を 1024×576 に縮めて、上から 60px のところで 500px の高さに切る（`sips -z 576 1024 title.png --out t.png && sips -c 500 1024 --cropOffset 60 0 t.png --out android/store/feature-graphic.png`）英語版（`android/store/en/feature-graphic.png`）は、`SHOT_LANG=en` で撮った title.png から同じ切り方で作る。

## プレビュー動画

はじめに作った街めぐり版は `promo/app-store-1920x886.mp4`（30 秒・横 1920×886・H.264 30fps・AAC 256kbps）。iPhone 6.9／6.5 インチのプレビューの決まり（15〜30 秒、30fps まで、音声トラック必須）にあわせた。6.1 インチなどは 6.9 インチの分が縮めて使われる。ポスターフレーム（既定は 5 秒）は、ロゴと 5 匹がそろったタイトル。

タイトル → 風車の丘 → シロの「ファイア！」 → 綿毛 → 城下町 → 戦闘（にゃんこブレイク・必殺技 3 つ）→ 見晴らし台から見るお城。BGM はタイトルの曲の 2 小節目からで、1 小節ごとに場面を切りかえ、ちょうど 30 秒で旋律が主音にもどって終わる。効果音はゲームのもの。作りなおすときは：

```
PORT=8937 node .claude/serve.js
for n in title hill talk fluff town battle vista; do node tools/promo/rec.mjs $n <場面のフォルダ>/$n; done
node tools/promo/make.mjs <場面のフォルダ> <出力のフォルダ>
```

**いま出すのは、第一章〜第六章をめぐる版** `promo/app-store-1920x886-world.mp4`（30 秒。Google Play 用は `promo/google-play-1920x1080-world.mp4`）。ダウンロードが伸びなかったので、2026-11 に作り直した。前の 2 本（1 つの戦場が 13 秒続く・猫が後ろ姿・文字なし）とちがう所：

- 頭の 3 秒は、いちばん派手な必殺技で目を引く：くろねこ谷の夜空の月へ跳ぶ、クロの「満月」（カットイン → 月 → 三日月の斬撃）
- 検索結果では音なしで流れるので、大きな見出しを入れた。見出しはゲームの説明（「ターン制コマンドバトル」「2頭身にゃんこの 3D RPG」のようなジャンル・しくみの名前）にしない。ねこたちの人柄と笑い、仲間の話を言う：
  「かわいい顔して、技はド派手。」「ゆかいな4匹と、旅に出よう。」「流れ星の丘から、魔王城まで。」「勇者ミケ。今日も魚をつまみ食い。」「クールなクロ。……でも魚はもらう。」「天才（自称）シロ。炎のはずが、魚。」「タマは寝てる。だいたい寝てる。」「出てくる敵も、クセが強い。」「一匹じゃ弱くても、二匹なら。」「仲間となら、どこまでも強くなる。」「……やりすぎた。」「このにゃんこたちが、世界を救う。……たぶん。」
- 猫の顔が見える画だけ：探索はカメラのほうへ歩かせ、会話は正面から撮る（ストアのスクショと同じ考え）。締めのタイトルも、スクショと同じ 5 匹がこちらを向いた画
- 0.9〜3 秒で次つぎに切りかえて、景色の数を見せる：満月 → 風車の丘を走ってくる 4 匹 → ほしふる森・城下町・笑顔の塔・黒影洞窟・魔王領 → ミケ・クロ・シロ・タマ → 切り通しの特攻隊長 → 戦闘（風車の畑で技を選ぶ・にゃんこブレイク、ネズミの王国でマオウの暗黒ねこ波、切り通しでシロのちょう大ばくはつと、けむりで頭がもこもこのシロ）→ タイトル
- 曲はタイトルの曲を 96bpm にして、前奏 4 小節 → A'（弦とドラムが重なる 8 小節。仲間の紹介から）。1 拍（0.625 秒）か半拍で切りかえ、27.5 秒で主音に着いて 30 秒で終わる。効果音は入れない（戦闘の音が重なってうるさかった。`PLANS.world.se`）
- App Store 用は、ゲームの画面を横いっぱいにして上下を場面ごとに切る（`PLANS.world.crop`）。探索は右下のボタンだけ残し、ほかの表示は隠した
- ポスターフレームは、頭の 2 秒あたり（夜空の月と「かわいい顔して、技はド派手。」）か、締めのタイトル（28 秒あたり）にする

場面は `scenes.mjs` の `w_…`、並びと見出しは `make.mjs` の `PLANS.world`（切り出すコマは、場面のフォルダの `marks.json` の目印から何コマ、で決める。読みこみの速さで出来事のコマがずれるため）：

```
for n in w_bMoon w_run w_forest w_town w_tower w_cave w_demon w_mike w_kuro w_shiro w_tama w_boar w_bField w_bWave w_bBoom w_title; do node tools/promo/rec.mjs $n <場面のフォルダ>/$n; done
node tools/promo/make.mjs <場面のフォルダ> <出力のフォルダ> --plan=world
```

英語版（`promo/app-store-1920x886-world-en.mp4`・`promo/google-play-1920x1080-world-en.mp4`）は、ゲームを英語にして同じ場面を撮り（`PROMO_LANG=en`。会話の行は `Tx` で英語の文にして探す）、見出しを `PLANS.world.captionsEn` にする。見出しは直訳でなく、同じ笑い・同じオチを英語で言う（"Cute faces. Huge moves."「……やりすぎた。」→ "...Overdid it." など）：

```
for n in w_bMoon w_run w_forest w_town w_tower w_cave w_demon w_mike w_kuro w_shiro w_tama w_boar w_bField w_bWave w_bBoom w_title; do PROMO_LANG=en node tools/promo/rec.mjs $n <英語の場面のフォルダ>/$n; done
node tools/promo/make.mjs <英語の場面のフォルダ> <出力のフォルダ> --plan=world --lang=en
```

Google Play は言語ごとに YouTube の URL を登録できるので、英語版を別の動画として上げて英語の掲載情報に入れる。

必殺技から始まる版は `promo/app-store-1920x886-ult.mp4`（28 秒。Google Play 用は `promo/google-play-1920x1080-ult.mp4`）。検索結果ではプレビューの頭が音なしで流れるので、いちばん動きのある必殺技を先にした。ミケ「炎の大車輪」→ シロ「ダイヤモンドダスト」→ マオウ「暗黒ねこ波」（それぞれカットイン → 技 → ダメージの数字）→ シロの「ファイア！」で魚が降る → 綿毛のてっぺんで眠るタマ → タイトル。曲は戦闘の曲から、魚の場面でタイトルの曲へ（後半はちょうど 6 小節で、街めぐり版と同じ所で終わる）。両わきの星の帯は入れず、ゲームの画面を横いっぱいにして上下を切る（場面ごとの位置は `PLANS.ult.crop`）。並びは `make.mjs` の `PLANS.ult`：

```
for n in battleUlt talk tamaNap title; do node tools/promo/rec.mjs $n <場面のフォルダ>/$n; done
node tools/promo/make.mjs <場面のフォルダ> <出力のフォルダ> --plan=ult
```

字幕入り版は `promo/app-store-1920x886-captions.mp4`（Google Play 用は `promo/google-play-1920x1080-captions.mp4`）。場面ごとに「2頭身のにゃんこと 大冒険」「にぎやかな仲間たち」などの字幕が上に出て、最後の見晴らし台にタイトルの文字が出る。字幕の文字と位置は `make.mjs` の `CAPTIONS`。探索に入ったときの地名が字幕と重なるので、探索の場面（hill・fluff・town）だけ地名を消して撮りなおし、ほかの場面はそのまま使う：

```
for n in hill fluff town; do PROMO_NOZONE=1 node tools/promo/rec.mjs $n <字幕版の場面のフォルダ>/$n; done
node tools/promo/make.mjs <字幕版の場面のフォルダ> <出力のフォルダ> --captions
```

`rec.mjs` はヘッドレス Chrome の時計（requestAnimationFrame・タイマー・CSS アニメ・乱数）を差しかえて 1/30 秒ずつ進めて撮るので、コマ落ちしない。効果音は鳴らさずに時刻だけ記録し、`make.mjs` が BGM といっしょに OfflineAudioContext で書き出す。場面の撮り方は `tools/promo/scenes.mjs`、つなぎ方（使うコマ）は `make.mjs` の `EDIT`。

## 出すまでの手順

1. [App Store Connect](https://appstoreconnect.apple.com/) → アプリ → ＋ → 新規 App。プラットフォームは iOS、名前・言語・バンドル ID（`com.kusahaeta.nyanko`）・SKU は上の表のとおり
2. このリポジトリで `sh ios/tools/release.sh upload`。ビルド番号は main のコミット数で、数十分後に TestFlight に出る
3. TestFlight で手元の iPhone に入れて、リリース版で通しで遊べるかを確かめる
4. App Store Connect の「1.0 提出の準備中」に、上の文面・スクリーンショット・URL・年齢レーティング・プライバシーを入れ、ビルドを選んで「審査に追加」
