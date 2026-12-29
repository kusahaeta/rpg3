'use strict';
// ============================================================
//  会話シーンの演出：物語の場所に立ち、にゃんこたちが演技をする
//  ・背景は探索フィールドの区画をそのまま組み立てる（SCENE_STAGES の zone / at / face）
//  ・キャラクターは向き合って立ち、話し手の方を見る。行ごとの演出は台本の行の最後に
//    { f: 表情, g: 身振り, r: 周りの反応, ... } で書く（書かなければ台詞から推測する）
//  ・カメラは全景・話し手の寄り・肩越しを切り替え、ゆっくり動かす
// ============================================================

// ---------- 会話用の姿勢（立ち方）と身振り ----------
// 体ごと横へ倒して寝ころぶ立ち方：lie は倒す角度（度）。大きな頭で体が持ちあがるので、真横（90）より手前の、頭も足も地面につく角度。
//   shut：目を閉じる。地面の傾きにそわせ、高さは姿勢からはかって、めりこまないように置く（Actor.layDown）。倒れるのも起きあがるのも、立ち方を変えるだけ
//   rise：起きあがるのにかかる秒数（下の手で地面を押して体を起こし、しゃがんでから立つ。Actor.beginRise）
const LIE_STANCES = { faint: { lie: 70, shut: true, rise: 1.6 }, flop: { lie: 70, rise: 1.3 } };
const ease01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };   // 0〜1 のなめらかな移り（0 未満は 0、1 より上は 1）
Object.assign(POSES, {
  // 猫じゃらしで遊ぶ：左手の猫じゃらしを頭の上にかかげ、右の前足でじゃれつく（猫じゃらしは jarashiUp で持たせる）
  jarashi:     { armLx: -2.5, armLz: 0.3, elbowL: -0.55, armRx: -1.7, armRz: -0.25, elbowR: -1.1, headX: -0.32, lean: -0.04 },
  armsCrossed: { armRx: -0.5, armRz: 0.6, elbowR: -1.95, armLx: -0.45, armLz: -0.62, elbowL: -1.9, headX: 0.04 },
  polite:      { armRx: -0.28, armRz: 0.36, elbowR: -1.15, armLx: -0.28, armLz: -0.36, elbowL: -1.15 },
  hipHand:     { armLz: 0.75, armLx: 0.25, elbowL: -1.5, armRz: -0.12, elbowR: -0.3, twist: 0.06 },
  weak:        { hipsY: -0.04, lean: 0.14, headX: 0.22, armLx: -0.55, armLz: -0.2, elbowL: -1.4, armRz: -0.1, elbowR: -0.25, kneeL: 0.12, kneeR: 0.1 },
  kneel:       { hipsY: -0.47, lean: 0.1, headX: 0.18, legLx: -1.5, kneeL: 1.5, legRx: 0.12, kneeR: 1.45, armLx: -0.75, armLz: 0.1, elbowL: -0.35, armRx: -0.2, armRz: -0.25, elbowR: -0.4 },
  sit:         { hipsY: -0.3, lean: 0.04, legLx: -1.45, kneeL: 1.35, legRx: -1.45, kneeR: 1.35, armLx: -0.55, armLz: 0.1, elbowL: -0.9, armRx: -0.55, armRz: -0.1, elbowR: -0.9 },   // いすに腰かける（cast の y でいすの高さまで持ち上げる）
  // だんごを食べる：左手の串を口もとへ（eat は立ったまま、sitEat は縁台に腰かけて）
  eat:         { armLx: -1.5, armLz: -0.1, elbowL: -1.0, armRx: -0.1, armRz: -0.12, elbowR: -0.3 },
  sitEat:      { hipsY: -0.3, lean: 0.04, legLx: -1.45, kneeL: 1.35, legRx: -1.45, kneeR: 1.35, armLx: -1.5, armLz: -0.1, elbowL: -1.0, armRx: -0.55, armRz: -0.1, elbowR: -0.9 },
  halves:      { armLx: -1.35, armLz: 0.35, elbowL: -0.6, armRx: -1.35, armRz: -0.35, elbowR: -0.6, headX: -0.04 },   // 半分こした魚を、両手に持って見せる
  // 手を引いて歩く（行の arm。腕だけを使う）：leadR 前の子が右手をうしろへのばす／ledL 引かれる子が左手を前へのばす
  leadR:       { armRx: 0.95, armRz: -0.45, elbowR: -0.05 },
  ledL:        { armLx: -1.35, armLz: 0.1, elbowL: -0.05 },
  // 左手に持った物を、背中のうしろへかくす（ミケの魚）
  hideBack:    { armLx: 0.95, armLz: -0.35, elbowL: -0.75, armRx: 0.5, armRz: 0.1, elbowR: -0.5, lean: -0.05, headX: 0.04 },
  crouch:      { hipsY: -0.42, lean: 0.35, headX: -0.25, legLx: -1.2, kneeL: 1.9, legRx: -0.9, kneeR: 1.7, armLx: -0.9, elbowL: -1.2, armRx: -0.9, elbowR: -1.2 },
  // 倒れて、右わきを下に寝ころぶ（気を失っている faint・ばたっと倒れた flop）。体ごと倒す角度は LIE_STANCES。
  //   上の手足は軽く曲げて前へ、下の脚はのばしぎみに（POSES.down は戦闘の、ひざを折って丸まる姿。会話の舞台では頭が地面にめりこんだ）
  faint:       { lean: 0.2, headX: 0.15, armRx: -1.0, armRz: 0.15, elbowR: -0.5, armLx: -0.55, armLz: 0.25, elbowL: -0.7, legLx: -0.55, kneeL: 0.7, legRx: -0.2, kneeR: 0.45 },
  flop:        { lean: 0.2, headX: 0.15, armRx: -1.0, armRz: 0.15, elbowR: -0.5, armLx: -0.55, armLz: 0.25, elbowL: -0.7, legLx: -0.55, kneeL: 0.7, legRx: -0.2, kneeR: 0.45 },
  //   起きあがるとちゅう：下になった右手を横へのばして地面を押し、ひざを胸へ引きよせる（risePush）→ しゃがむ（riseSquat。足の裏を地面につける）→ 立ち方へ。
  //   猫の脚はひざの先がすぐ足なので、片ひざ立ちにすると、折った足で体が持ちあがって片足立ちに見えた。腰の高さは、脚の形から決める（Actor.risePose）
  risePush:    { lean: 0.3, headX: 0.35, armRx: -0.45, armRz: -0.95, elbowR: -0.15, armLx: -0.7, armLz: 0.2, elbowL: -0.9, legLx: -1.55, kneeL: 2.1, legRx: -1.45, kneeR: 2.0 },
  riseSquat:   { lean: 0.35, headX: 0.3, legLx: -1.7, kneeL: 2.25, legRx: -1.6, kneeR: 2.1, armLx: -0.85, armLz: 0.05, elbowL: -0.6, armRx: -0.75, armRz: -0.3, elbowR: -0.3 },
  guardStaff:  { hipsY: -0.02, armRx: -1.1, armRz: 0.1, elbowR: -0.9, armLx: -0.6, armLz: -0.25, elbowL: -1.1, legLx: -0.25, legRx: 0.2, kneeL: 0.2, kneeR: 0.2 },
  explain:     { armRx: -0.9, armRz: -0.35, elbowR: -0.9, armLz: 0.2, elbowL: -0.3, headY: 0.05 },
  // 空中ブランコ：両手でバーにぶらさがる（hang）。受け手は、ひざをバーにかけて、さかさまにぶらさがる（hangKnees。体ごと上下さかさまにして使う）
  hang:        { hipsY: 0, lean: 0, twist: 0, headX: -0.12, headY: 0, armLx: -3.05, armLz: 0.14, elbowL: -0.05, armRx: -3.05, armRz: -0.14, elbowR: -0.05, legLx: 0.12, legRx: 0.04, kneeL: 0.3, kneeR: 0.35 },
  hangKnees:   { hipsY: 0, lean: 0, twist: 0, headX: 0.3, headY: 0, armLx: -3.05, armLz: 0.18, elbowL: -0.05, armRx: -3.05, armRz: -0.18, elbowR: -0.05, legLx: -0.3, legRx: -0.3, kneeL: 1.7, kneeR: 1.7 },
  point:       { armRx: -1.45, armRz: -0.05, elbowR: -0.08, lean: 0.04, headX: -0.03 },
  cheer:       { armRx: -2.85, armRz: -0.35, elbowR: -0.25, armLx: -2.85, armLz: 0.35, elbowL: -0.25, headX: -0.15, lean: -0.05 },
  fist:        { armRx: -1.3, armRz: 0.25, elbowR: -2.0, armLz: 0.2, elbowL: -0.4, lean: 0.06 },
  handChest:   { armRx: -0.55, armRz: 0.62, elbowR: -1.7, armLz: 0.15, elbowL: -0.25, headX: 0.08 },
  bothChest:   { armRx: -0.6, armRz: 0.6, elbowR: -1.8, armLx: -0.6, armLz: -0.6, elbowL: -1.8, headX: 0.15 },
  think:       { armRx: -1.05, armRz: 0.4, elbowR: -2.25, armLx: -0.45, armLz: -0.55, elbowL: -1.7, headX: 0.12, headY: 0.12 },
  surprised:   { lean: -0.12, headX: -0.08, armRx: -0.7, armRz: -0.45, elbowR: -1.25, armLx: -0.7, armLz: 0.45, elbowL: -1.25, hipsY: 0.01 },
  recoil:      { lean: -0.2, twist: 0.1, headX: -0.1, armRx: -0.5, armRz: -0.3, elbowR: -1.5, armLx: -0.3, armLz: 0.3, elbowL: -0.8, legLx: 0.25, kneeL: 0.1 },
  shrug:       { armRx: -0.35, armRz: -0.6, elbowR: -1.35, armLx: -0.35, armLz: 0.6, elbowL: -1.35, headY: 0.18, headX: 0.05 },
  offer:       { armRx: -1.15, armRz: -0.15, elbowR: -0.45, lean: 0.06, headX: 0.04 },
  offerL:      { armLx: -1.15, armLz: 0.15, elbowL: -0.45, lean: 0.06, headX: 0.04 },
  offerUp:     { armLx: -2.0, armLz: 0.05, elbowL: -0.15, lean: 0.06, headX: -0.05 },   // 左手に持った物を、向かいの子の口もとまで持ち上げて差し出す（のら犬に魚を食べさせる）
  present:     { armLx: -0.8, armLz: 0.7, elbowL: -0.35, armRz: -0.1, elbowR: -0.3, twist: 0.15 },
  raise:       { armLx: -2.9, armLz: 0.1, elbowL: -0.25, armRz: -0.2, elbowR: -0.3, headX: -0.18 },
  // 左手に持った物を、胸の前で見つめる。身振り gazeHand のほか、立ち方（stance）にして持ち上げたままにもできる（タマの灰色の葉）
  gazeHand:    { armLx: -1.35, armLz: -0.2, elbowL: -0.9, headX: 0.22 },
  reach:       { armLx: -1.5, armLz: -0.05, elbowL: -0.12, lean: 0.12, headX: -0.1, legLx: -0.3, kneeL: 0.15 },
  // 浮いている子の手を、高めにのばしてつかむ（grab は左手、grabR は右手）
  grab:        { armLx: -2.8, armLz: -0.05, elbowL: -0.1, lean: 0.1, headX: -0.25, legLx: -0.35, kneeL: 0.2 },
  grabR:       { armRx: -2.8, armRz: 0.05, elbowR: -0.1, lean: 0.1, headX: -0.25, legRx: -0.35, kneeR: 0.2 },
  // 浮いている子の手をつかんだまま、いっしょに引きずられまいと、うしろへ体をそらしてふんばる（シロ）
  dragged:     { armLx: -2.7, armLz: -0.05, elbowL: -0.1, armRx: -0.7, armRz: 0.4, elbowR: -0.5, lean: -0.27, hipsY: -0.08, headX: -0.2, legLx: -0.65, kneeL: 0.08, legRx: 0.35, kneeR: 0.6 },
  // 浮いている子の手へ、右手を高くのばす（まだ届かない。ミケ）
  reachR:      { armRx: -2.5, armRz: 0.1, elbowR: -0.15, armLx: -0.4, armLz: -0.3, elbowL: -0.4, lean: 0.14, headX: -0.3, legRx: -0.4, kneeR: 0.2 },
  // 樹の心臓の光に引かれて浮かぶ（タマ）：両手を下の一行のほうへのばし、足はうしろへ流れる
  pulled:      { armLx: -0.5, armLz: 0.12, elbowL: -0.1, armRx: -0.5, armRz: -0.12, elbowR: -0.1, lean: -0.1, headX: -0.1, legLx: 0.45, kneeL: 0.35, legRx: 0.3, kneeR: 0.45 },
  // うしろから両手で肩をささえて、ふんばる（クロがシロを）
  brace:       { hipsY: -0.06, lean: -0.08, headX: -0.05, armLx: -1.25, armLz: -0.22, elbowL: -0.45, armRx: -1.25, armRz: 0.22, elbowR: -0.45, legLx: -0.45, kneeL: 0.3, legRx: 0.4, kneeR: 0.15 },
  insert:      { armLx: -1.05, armLz: -0.15, elbowL: -0.55, armRx: -0.3, elbowR: -0.5, lean: 0.28, headX: 0.25 },
  bow:         { lean: 0.55, headX: 0.25, armRx: 0.05, armRz: 0.25, elbowR: -0.5, armLx: 0.05, armLz: -0.25, elbowL: -0.5 },
  lookDown:    { headX: 0.4, lean: 0.06, armRz: -0.08, armLz: 0.08 },
  lookUp:      { headX: -0.45, lean: -0.08 },
  wave:        { armRx: -2.4, armRz: -0.75, elbowR: -0.9 },
  wave2:       { armRx: -2.4, armRz: -0.35, elbowR: -1.1 },
  laugh:       { lean: -0.12, headX: -0.18, armRx: -0.6, armRz: 0.5, elbowR: -1.6, armLz: 0.3, elbowL: -0.5 },
  pout:        { armRx: -0.5, armRz: 0.6, elbowR: -1.9, armLx: -0.45, armLz: -0.62, elbowL: -1.9, headY: -0.35, headX: -0.1 },
  // 横笛を吹く（ハチ）：笛は口もとから右へ（小物 flutePlay）。両手は holdFlute が笛へ合わせる（ここの腕は、そこへ移るとちゅうの形）
  flute:       { armLx: -2.0, armLz: -0.75, elbowL: -1.0, armRx: -1.75, armRz: -0.15, elbowR: -0.7, headX: 0.04, headY: -0.12, lean: -0.03 },
  // 腰の締太鼓をたたく（ブチ）：右・左のばちを交互に振りあげて（drumUpR・drumUpL）、打つ（drumR・drumL）。目は太鼓へ
  //   これより高く振りあげると、手とばちが大きな頭にめりこんで、ばちが片方消えて見える
  drumUpR:     { armRx: -1.45, armRz: 0.5, elbowR: -1.0, armLx: -0.75, armLz: -0.25, elbowL: -0.5, headX: 0.2 },
  drumR:       { armRx: -0.8, armRz: 0.3, elbowR: -0.45, armLx: -0.75, armLz: -0.25, elbowL: -0.5, headX: 0.24, lean: 0.03 },
  drumUpL:     { armLx: -1.45, armLz: -0.5, elbowL: -1.0, armRx: -0.75, armRz: 0.25, elbowR: -0.5, headX: 0.2 },
  drumL:       { armLx: -0.8, armLz: -0.3, elbowL: -0.45, armRx: -0.75, armRz: 0.25, elbowR: -0.5, headX: 0.24, lean: 0.03 },
});
// 横笛（ハチ）の置き方：mouth 歌口・dir 房のほうの向き（どちらも頭の座標）、stretch 腕をのばす上限、
//   handR・handL [歌口から房のほうへの距離, そこから手のまん中までのずれ x, y, z]
const FLUTE = { mouth: [0, 0.11, 0.29], dir: [-0.85, -0.4, -0.3], stretch: 1.6, handR: [0.22, 0, -0.035, -0.03], handL: [0.08, 0.02, -0.04, -0.02] };
// 身振り：[姿勢の名前または部分的な姿勢, 保つ秒数, { hop: 跳ねる高さ }]
const GESTURES = {
  talk: [['talk', 1.0]], talk2: [['talk2', 1.0]], explain: [['explain', 1.3]], point: [['point', 1.7]],
  cheer: [['cheer', 1.0, { hop: 0.22 }]], fist: [['fist', 1.1, { hop: 0.08 }]], handChest: [['handChest', 1.8]], bothChest: [['bothChest', 1.8]],
  think: [['think', 2.0]], surprise: [['surprised', 1.0, { hop: 0.06 }]], recoil: [['recoil', 1.1]], shrug: [['shrug', 1.1]],
  offer: [['offer', 1.8]], give: [['offerL', 1.6]], present: [['present', 1.4]], raise: [['raise', 2.2]], reach: [['reach', 3.5]], insert: [['insert', 2.4]],
  bow: [['bow', 0.9]], lookDown: [['lookDown', 1.8]], lookUp: [['lookUp', 1.6]], laugh: [['laugh', 0.3, { hop: 0.05 }], [{ ...POSES.laugh, lean: -0.05 }, 0.25], ['laugh', 0.3], [{ ...POSES.laugh, lean: -0.05 }, 0.3]],
  wave: [['wave', 0.3], ['wave2', 0.3], ['wave', 0.3], ['wave2', 0.3]],
  nod: [[{ headX: 0.3 }, 0.18], [{ headX: -0.02 }, 0.16], [{ headX: 0.2 }, 0.16], [{}, 0.1]],
  shake: [[{ headY: 0.32 }, 0.16], [{ headY: -0.32 }, 0.2], [{ headY: 0.24 }, 0.18], [{}, 0.1]],
  tilt: [[{ headY: 0.18, headX: 0.06, twist: 0.06 }, 1.3]],
  turnAway: [[{ headY: -0.7, twist: -0.18 }, 2.2]],
  hop: [[{}, 0.4, { hop: 0.25 }]],
  peek: [[{ headY: 0.6 }, 0.4], [{ headY: -0.6 }, 0.5], [{}, 0.15]],   // 左右をうかがう
  snatch: [[{ armLx: -2.15, armLz: -0.12, elbowL: -0.1, lean: 0.3, headX: -0.25 }, 0.5], [{ armLx: -1.7, armLz: -0.1, elbowL: -0.8, headX: 0.1 }, 0.5]],   // 台の上の物へ左手をのばして、さっと取る
  // 右手で口もとをごしごしふく（よだれ）
  wipe: Array.from({ length: 3 }, () => [[{ armRx: -1.5, armRz: 0.5, elbowR: -2.0, headX: 0.08, headY: 0.1 }, 0.14], [{ armRx: -1.35, armRz: 0.15, elbowR: -2.0, headX: 0.08, headY: -0.1 }, 0.14]]).flat(),
  pout: [['pout', 1.8]],
  slash: [['windup', 0.16], ['strike', 0.5]],   // 刀を振りかぶって、横に斬る（演出 strike で、踏みこみながら）
  hurt: [['hurt', 0.55]],
  munch: Array.from({ length: 5 }, () => [[{ ...POSES.eat, headX: 0.2 }, 0.13], [{ ...POSES.eat, headX: 0.02 }, 0.13]]).flat(),   // 左手の物を、がつがつ食べる（1.3 秒）
  gazeHand: [['gazeHand', 8]],   // 左手に持った物（手紙など）を、胸の前で見つめる
  // 笛と太鼓の合奏（ハチとブチ。曲 duet は 8 秒・一拍 0.5 秒）：笛は拍ごとに体をゆらし、太鼓は一拍に一度、振りあげて打つ
  playFlute: Array.from({ length: 16 }, (_, i) => [{ ...POSES.flute, lean: i % 2 ? 0.02 : -0.05, headY: i % 4 < 2 ? -0.18 : -0.06 }, 0.5]),
  playDrum: Array.from({ length: 8 }, () => [['drumUpR', 0.3], ['drumR', 0.2], ['drumUpL', 0.3], ['drumL', 0.2]]).flat(),
};
// キャラクターごとの普段の立ち方と表情、戦うときの構え、よく使う身振り
const CHAR_ACT = {
  mike:  { stance: 'idle', face: 'smile', excite: 'joy', ready: 'ready', talk: ['talk2', 'fist', 'explain', 'hop'] },
  kuro:  { stance: 'armsCrossed', face: 'serious', ready: 'ready', talk: ['tilt', null, 'nod', 'turnAway'] },
  shiro: { stance: 'hipHand', face: 'smug', excite: 'joy', ready: 'ready', talk: ['explain', 'point', 'handChest', 'shrug'] },
  tama:  { stance: 'idle', face: 'sleepy', excite: 'smile', ready: 'idle', talk: ['tilt', 'lookUp', null] },
  maou:  { stance: 'armsCrossed', face: 'smug', excite: 'joy', ready: 'ready', talk: ['explain', 'point', 'shrug', 'turnAway'] },
  sonchou: { stance: 'idle', face: 'neutral', talk: ['explain', 'shake', 'nod'] },
  sakanaya: { stance: 'hipHand', face: 'smile', excite: 'joy', talk: ['point', 'talk2', 'laugh'] },
  king_npc: { stance: 'idle', face: 'sad', talk: ['lookDown', 'talk', 'shake'] },
  piero_npc: { stance: 'idle', face: 'cry', talk: ['bothChest', 'lookDown', 'shrug'] },
  nyahaha_ou: { stance: 'idle', face: 'sad', talk: ['explain', 'lookDown', 'shake'] },
  uketsuke: { stance: 'idle', face: 'smile', excite: 'joy', talk: ['bow', 'explain', 'point'] },
  gutsugutsu: { stance: 'hipHand', face: 'joy', excite: 'joy', talk: ['explain', 'point', 'laugh', 'fist'] },
  nemunemu: { stance: 'idle', face: 'sleepy', talk: ['tilt', 'lookDown', null] },
  chokichoki: { stance: 'idle', face: 'gentle', talk: ['nod', 'explain', 'lookUp'] },
  dodon: { stance: 'armsCrossed', face: 'smug', excite: 'joy', talk: ['nod', 'explain', 'laugh', 'fist'] },
};
// 台詞から表情と身振りを推し量る（台本に書かれていないとき）
function inferAct(key, text) {
  const C = CHAR_ACT[key] || {}, t = String(text).replace('（通信）', '').trim();   // lang:keep（台本の印）
  const pick = C.talk || ['talk', 'explain'];
  let f = C.face || 'neutral', g = pick[Math.floor(Math.random() * pick.length)];
  if (/！？|！\?|^(えっ|わっ|なっ|ええっ|うそ|にゃっ)/.test(t)) { f = 'surprise'; g = 'surprise'; }
  else if (/^……/.test(t) && t.length < 16) { f = key === 'kuro' ? 'serious' : key === 'tama' ? 'sleepy' : 'worry'; g = 'lookDown'; }
  else if (/？$/.test(t)) { g = 'tilt'; if (f === 'serious' && key !== 'kuro') f = 'neutral'; }
  else if (/！$/.test(t)) { f = C.excite || (f === 'serious' ? 'serious' : 'smile'); }
  if (/ありがとう|よかった|よろしく/.test(t)) f = C.excite || 'smile';
  return { f, g };
}

// ============================================================
//  役者：立ち位置・向き・視線・身振り・歩き・登場
// ============================================================
// 焼き魚：第一章の話のまん中の小物（味見・半分こ・分けてあげる）。寄りの画の外からでも魚と分かる大きさと形（尾びれ・背びれ・目）、
//   白い毛の子が持っても毛にとけない、こんがりした濃い色。もとは高さ 0.26・幅 0.07 の薄茶の玉で、手の中で見えなかった
//   part：all まるごと／head・tail 半分にわったもの（切り口に白い身）／bone 頭のほうの半分を食べたあと（頭と骨）／bones 一匹まるごと食べたあと（頭・骨・尾びれ。白い毛のミケが持つので、骨は濃いめの色）。手の中に、持つ所（まん中。bones は尾びれのつけ根で、骨と頭は手の先へ）がくる
const DROOL = [0.045, 0.115, 0.31];   // よだれ（演出 drool）のつけ根：口のはし（頭の座標）
const GRILLED = { fish: 'all', fishPair: 'head', fishHead: 'head', fishTail: 'tail', fishBone: 'bone', fishBones: 'bones' };
//   mat：材質の作り方（色 → 材質）と cols：[胴, ひれと筋] は、魚屋の屋台に並べる魚（ZoneKit.fishGoods）が使う
function grilledFish(part, cols = ['#d98a3e', '#a8582a'], mat = toon) {
  const g = new THREE.Group(), body = mat(cols[0]), fin = mat(cols[1]), meat = mat('#fff0d8');
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const whole = part === 'bones', head = part !== 'tail', tail = part === 'all' || part === 'tail' || whole, bone = part === 'bone' || whole, rib = whole ? mat('#c89a5c') : meat;
  // 胴（長さ 0.35・高さ 0.19・厚み 0.1）：頭が下。半分は、球を半分（骨は、頭の先だけ）に切ったもの
  const [t0, t1] = { all: [0, Math.PI], head: [Math.PI * 0.5, Math.PI], tail: [0, Math.PI * 0.5], bone: [Math.PI * 0.7, Math.PI], bones: [Math.PI * 0.7, Math.PI] }[part];
  add(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, t0, t1 - t0), body, 0, 0, 0).scale.set(0.5, 1.75, 0.95);
  if (part !== 'all') {   // 切り口の身
    const c = Math.cos(bone ? t0 : Math.PI / 2), r = Math.sin(bone ? t0 : Math.PI / 2);
    add(new THREE.SphereGeometry(0.1 * r, 16, 8), meat, 0, 0.175 * c, 0).scale.set(0.5, 0.14, 0.95);
  }
  if (tail) {
    const t = add(new THREE.ConeGeometry(0.09, 0.13, 4), fin, 0, 0.22, 0); t.rotation.set(Math.PI, Math.PI / 4, 0); t.scale.set(0.3, 1, 1);
    if (!bone) { const d = add(new THREE.ConeGeometry(0.05, 0.1, 4), fin, 0, 0.02, 0.085); d.rotation.set(-0.35, Math.PI / 4, 0); d.scale.set(0.25, 1, 1); }
  }
  for (const sx of [-1, 1]) {   // 目（両側）と、焼き目の筋
    if (head) { add(new THREE.SphereGeometry(0.022, 10, 8), mat('#fff8ec'), sx * 0.04, -0.12, 0.03); add(new THREE.SphereGeometry(0.012, 8, 6), mat('#2a1a14'), sx * 0.058, -0.123, 0.032); }
    for (const [y, on] of [[-0.03, head && !bone], [0.05, tail && !bone]]) if (on) { const o = add(new THREE.SphereGeometry(0.06, 10, 6), fin, sx * 0.044, y, 0); o.scale.set(0.12, 0.12, 1); o.rotation.x = 0.5; }
  }
  if (bone) {   // 背骨と、小骨
    const k = whole ? 1.5 : 1;   // 骨の太さ
    add(new THREE.CylinderGeometry(0.009 * k, 0.011 * k, 0.26, 6), rib, 0, whole ? 0.04 : 0.01, 0);
    (whole ? [0.085, 0.08, 0.065, 0.045] : [0.075, 0.06, 0.045]).forEach((w, i) => { const o = add(new THREE.CylinderGeometry(0.006 * k, 0.006 * k, w * 2, 5), rib, 0, -0.03 + i * 0.05, 0); o.rotation.x = Math.PI / 2; });
  }
  if (whole) g.rotation.y = Math.PI / 2;   // 小骨の並ぶ面を、横（見ている人の側）へ
  g.position.y = { all: 0, head: 0.06, tail: -0.08, bone: 0, bones: -0.2 }[part];
  return g;
}

class Actor {
  constructor(view, key, m, o = {}) {
    Object.assign(this, { v: view, key, m, foe: !!o.foe, comm: !!o.comm, base: key.replace(/#\d+$/, '') });
    const C = CHAR_ACT[this.base] || {};
    this.stance = o.stance || C.stance || 'idle';
    this.pos = V3(); this.yaw = 0; this.baseYaw = 0; this.faceT = o.face ?? null; this.look = null;
    this.cur = { ...POSES.idle, ...(POSES[this.stance] || {}) }; this.head = { x: 0, y: 0 };
    this.gest = null; this.gi = 0; this.gt = 0; this.hopT = 1; this.hopH = 0; this.path = null; this.phase = 0; this.speed = 0;
    this.seed = Math.random() * 10; this.alpha = 1; this.lift = o.y || 0; this.dead = 0;
    this.lie = (o.lie || 0) * Math.PI / 180;   // 横になる（度）：体を前後の軸で倒す。-90 で頭が左、90 で頭が右（寝袋で眠るなど）
    // 倒れて寝ころぶ立ち方（LIE_STANCES）：fall は 0 で立っている、1 で寝ころんでいる。はじめから寝ころんでいる役は 1 から
    this.fallB = LIE_STANCES[this.stance] || null; this.fall = this.fallB ? 1 : 0; this.fallLift = null; this.lieNow = this.lie; this.fallUpY = 0;
    this.riseS = null; this.gestQ = null;   // riseS：起きあがっているとちゅう（beginRise）／gestQ：起きあがってからする身振り
    m.group.rotation.order = 'YXZ';   // 向き → 地面の傾き → 横への倒れ、の順に回す（x が 0 のあいだは、これまでの XYZ と同じ）
    // still：骨組みの敵を、動かない石像として立たせる（目を閉じ、息づかいも止める）。enter で目をさまして身構える
    this.still = !!(o.still && this.foe && m.critter); this.stillT = 0;
    if (this.still) { m.critter.setPose(POSES.idle); m.critter.face.shut = true; }
    this.headH = this.foe ? m.height * 0.6 : m.height * 0.88;
    if (!this.foe && m.face) m.face.set(C.face || defaultFace(this.base));
  }
  // ワールド座標の頭の位置
  headPos() {
    // 起きあがるとちゅうは、腰を軸に体を起こすので、模型の向きから（目の高さの点を、体といっしょに回す）
    if (this.riseS) { const g = this.m.group; g.updateWorldMatrix(true, false); return g.localToWorld(V3(0, this.headH / g.scale.y, 0)); }
    const L = this.lieNow;
    if (!L) return V3(this.pos.x, this.pos.y + this.lift + this.headH, this.pos.z);
    const s = -Math.sin(L) * this.headH, c = Math.cos(L) * this.headH;   // 体の上向きを、倒した向きと体の向きで回す
    return V3(this.pos.x + s * Math.cos(this.yaw), this.pos.y + this.lift + this.fallUpY + c, this.pos.z - s * Math.sin(this.yaw));
  }
  place(p) { this.pos.copy(p); this.pos.y = this.v.gy(p.x, p.z); }
  setFace(f) { if (f && this.m.face) this.m.face.set(f); }
  talk(on) { if (this.m.face) this.m.face.talking = on; }
  gesture(name) {
    const G = name && GESTURES[name]; if (!G || LIE_STANCES[this.stance]) return;   // 寝ころんでいるあいだは、身振りをしない
    if (this.fall) { this.gestQ = G; return; }   // 起きあがるとちゅうは、立ってから（起きあがりの姿勢を身振りでくずさない）
    this.gest = G; this.gi = 0; this.gt = 0; this.applyKey();
  }
  applyKey() { const k = this.gest && this.gest[this.gi]; if (k && k[2] && k[2].hop) { this.hopT = 0; this.hopH = k[2].hop; } }
  setStance(s) { if (s) this.stance = s; }
  walkTo(pts, speed = 1.6) { this.path = pts.map(p => p.clone()); this.speed = speed; }
  // 向き先（役者・ワールド座標・角度）の方位
  targetYaw(t) {
    if (t == null) return this.baseYaw;
    if (typeof t === 'number') return t;
    const p = t instanceof THREE.Vector3 ? t : this.v.actors[t] ? this.v.actors[t].pos : null;
    if (!p) return this.baseYaw;
    return Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }
  lookPoint() {
    const t = this.look;
    if (!t || this.faceLock != null) return null;   // 向きを決められているあいだ（ふとんで眠っている）は、話し手を見ない
    if (t instanceof THREE.Vector3) return t;
    const a = this.v.actors[t]; return a && a.visible() ? a.headPos() : null;
  }
  visible() { return this.m.group.visible && this.alpha > 0.05; }
  update(dt, t) {
    const m = this.m, P = m.pose;
    // 倒れる・起きあがる：倒れるのは速く（0.38 秒）。寝ころびきってから起きあがるときは、下の手で地面を押して体を起こし、しゃがんでから立つ
    //   （beginRise。かかる秒数は LIE_STANCES の rise）。倒れきる前に起きるときは、倒れたのを戻すだけ（0.75 秒）。寝ころんでいるあいだは身振りをしない
    const B = LIE_STANCES[this.stance];
    if (B) {
      if (this.riseS) { this.riseS = null; this.fallLift = null; }   // 起きあがるとちゅうで、また倒れる
      if (this.fallB !== B) { this.fallB = B; this.fallLift = null; }
      this.gest = null; this.gestQ = null;
      if (this.fall < 1) { this.fall = Math.min(1, this.fall + dt / 0.38); this.fallRise = false; }
    } else if (this.fall > 0) {
      if (!this.riseS && this.fall >= 1 && this.fallB && this.m.hips) this.riseS = this.beginRise();
      const R = this.riseS;
      if (R) { R.t = Math.min(R.T, R.t + dt); this.fall = R.t < R.T ? Math.max(1e-4, this.riseTilt(R.t / R.T)) : 0; }
      else { this.fall = Math.max(0, this.fall - dt / 0.75); this.fallRise = true; }
      if (!this.fall) this.endRise();
    }
    // 歩く（寝ころんでいるときは、起きあがってから）
    let moving = 0;
    if (this.path && this.path.length && !this.fall) {
      const tg = this.path[0], dx = tg.x - this.pos.x, dz = tg.z - this.pos.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, this.speed * dt);
      if (d > 0.02) { this.pos.x += dx / d * step; this.pos.z += dz / d * step; this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt)); moving = this.speed; }
      // ごろごろ岩は、進んだぶん本体がころがる（userData.spin。ほかの敵は使わない）
      if (this.foe) this.m.group.userData.spin = (this.m.group.userData.spin || 0) + step / (this.m.radius || 1);
      if (d < 0.05) this.path.shift();
      this.pos.y = this.v.gy(this.pos.x, this.pos.z);
      if (!this.path.length) this.path = null;
    }
    // 向き：向き先へ体を回し、見ている相手へ少しだけ体をひねる
    if (!moving && !this.fall) {   // 寝ころんでいるあいだ・起きあがるあいだは、向きを変えない（地面の上で回らない）
      // faceLock：小道具が決めた向き（ふとんで眠っているあいだ）。話し相手より強く、話し手も見ない
      // bodyLock：体の向きだけを決める（しっぽをからめて、となりに並んでいるあいだ）。頭は話し手を見る
      let yaw = this.targetYaw(this.faceLock ?? this.bodyLock ?? this.faceT);
      const lp = this.lookPoint();
      if (lp) { const dy = ((Math.atan2(lp.x - this.pos.x, lp.z - this.pos.z) - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yaw += clamp(dy * 0.35, -0.5, 0.5); }
      this.yaw = lerpAngle(this.yaw, yaw, 1 - Math.exp(-5 * dt));
    }
    if (this.item && this.item.userData.swing) this.item.rotation.z = Math.sin(t * 7) * 0.45;
    if (this.foe) { this.updateFoe(dt, t); return; }
    if (m.face) m.face.shut = this.stance === 'sleep' || !!(B && B.shut && this.fall > 0.6);   // 眠っている・気を失っているあいだは目を閉じる
    // 姿勢：立ち方 + 身振り（なめらかに移る）
    const tgt = { ...POSES.idle, ...(POSES[this.stance] || {}) };
    if (this.gest) {
      const k = this.gest[this.gi];
      Object.assign(tgt, typeof k[0] === 'string' ? POSES[k[0]] : k[0]);
      if ((this.gt += dt) >= k[1]) { this.gt = 0; this.gi++; if (this.gi >= this.gest.length) this.gest = null; else this.applyKey(); }
    }
    if (this.riseS) this.risePose(this.riseS.t / this.riseS.T, tgt);   // 起きあがるとちゅうは、段取りどおりの姿勢（cur を直接決める）
    else { const r = 1 - Math.exp(-9 * dt); for (const k of POSE_KEYS) this.cur[k] = lerp(this.cur[k] || 0, tgt[k] || 0, r); }
    for (const k of POSE_KEYS) P[k] = this.cur[k];
    // 歩きのポーズ
    //   歩きだし・立ちどまりは、歩きの姿と立ち姿をまぜて、なめらかに移る（gait：歩きの姿の割合）
    this.gait = (this.gait || 0) + ((moving ? 1 : 0) - (this.gait || 0)) * (1 - Math.exp(-(moving ? 18 : 9) * dt));
    if (moving) { this.phase += dt * (5 + this.speed * 1.45); this.gaitV = this.speed; }
    if (this.gait > 0.02) {
      const v = this.gaitV, a = Math.min(1, v / 3), Q = this.gaitQ || (this.gaitQ = {});
      for (const k of POSE_KEYS) Q[k] = P[k];
      gaitPose(Q, this.phase, a, clamp((v - 3.5) / 1.5, 0, 1));   // js/gfx/cats.js
      Q.lean = 0.08 * a + (v > 4 ? 0.3 : 0);
      if (v > 4) Object.assign(Q, { armRx: 0.9, armRz: -0.4, elbowR: -0.2, armLx: -0.9, armLz: 0.3, elbowL: -1.0 });
      for (const k of POSE_KEYS) P[k] = lerp(P[k], Q[k], this.gait);
    }
    // arm：歩いているあいだも、腕だけはその姿勢のまま（手を引く・引かれる）
    this.armW = clamp((this.armW || 0) + (this.arm ? dt : -dt) / 0.25, 0, 1);
    if (this.arm) this.armP = POSES[this.arm];
    if (this.armW > 0) for (const k in this.armP) P[k] = lerp(P[k], this.armP[k], this.armW);
    // 視線：頭を見ている相手へ（体の向きとの差ぶん）
    const lp = this.fall ? null : this.lookPoint();   // 寝ころんでいるあいだは、話し手のほうへ首を回さない
    let hy = 0, hx = 0;
    if (lp) {
      const h = this.headPos(), dy = ((Math.atan2(lp.x - h.x, lp.z - h.z) - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      hy = clamp(dy, -1.0, 1.0) * 0.85; hx = clamp(-Math.atan2(lp.y - h.y, Math.hypot(lp.x - h.x, lp.z - h.z)), -0.5, 0.5) * 0.8;
    }
    this.head.x = lerp(this.head.x, hx, 1 - Math.exp(-6 * dt)); this.head.y = lerp(this.head.y, hy, 1 - Math.exp(-6 * dt));
    P.headY += this.head.y; P.headX += this.head.x;
    // 息づかい・重心の揺れ
    P.twist += Math.sin(t * 0.6 + this.seed) * 0.025; P.hipsY += Math.sin(t * 0.9 + this.seed) * 0.004;
    // おなかが鳴る（演出 growl）：おなかから体がぶるぶるふるえて、おさまる
    if (this.growlT > 0) { this.growlT -= dt; const k = Math.min(1, this.growlT / 0.5); P.twist += Math.sin(this.growlT * 38) * 0.09 * k; P.hipsY += Math.sin(this.growlT * 29) * 0.03 * k; }
    // 跳ねる
    let hop = 0;
    if (this.hopT < 1) { this.hopT = Math.min(1, this.hopT + dt / 0.42); hop = Math.sin(this.hopT * Math.PI) * this.hopH; }
    m.group.position.set(this.pos.x, this.pos.y + this.lift + hop, this.pos.z);
    m.group.rotation.set(0, this.yaw, this.lie);
    if (this.riseS) this.riseDraw(P); else if (this.fall) this.layDown(); else { this.lieNow = this.lie; this.fallUpY = 0; }
    // rig：ほかのしくみ（空中ブランコなど）が、体の置き場所・かたむき・姿勢を決める
    if (this.rig) this.rig(P, dt);
    m.update(dt, t);
    if (this.flute) this.holdFlute(dt);
    if (this.riseS) this.riseGround(P);   // 姿勢をのせてから、いちばん低いところが地面にふれる高さへ
    if (this.holo) this.updateHolo(dt, t);
  }
  // 寝ころぶ（LIE_STANCES）：体の右わきを下にして、足もとを軸に横へ倒す。倒れるときは、だんだん速く（重さで落ちる）、起きあがるときは、なめらかに。
  //   斜面では、足もと・頭のほう・体の前後の地面から傾きをとって体をそわせる（くぼ地のように曲がった地面でも、頭と足が地面につく）
  layDown() {
    const g = this.m.group, B = this.fallB, k = this.fall, e = this.fallRise ? k * k * (3 - 2 * k) : k * k, v = this.v;
    if (this.fallLift == null) this.fallLift = this.measureLie(B.lie);
    const x = this.pos.x, z = this.pos.z, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), L = this.m.height * 0.6;
    const at = (px, pz) => V3(px, v.gy(px, pz), pz), mx = x - cy * L * 0.5, mz = z + sy * L * 0.5;
    const u = at(x - cy * L, z + sy * L).sub(at(x, z)), w = at(mx + sy * 0.25, mz + cy * 0.25).sub(at(mx - sy * 0.25, mz - cy * 0.25));
    const n = V3().crossVectors(u, w).normalize(); if (n.y < 0) n.negate();
    const up = V3(0, 1, 0), nn = up.clone().lerp(n, e).normalize(), lie = this.lie + B.lie * Math.PI / 180 * e;
    g.quaternion.setFromUnitVectors(up, nn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, lie, 'YXZ')));
    g.position.addScaledVector(nn, this.fallLift * e);
    this.lieNow = lie; this.fallUpY = this.fallLift * e; this.fallN = n;
  }
  // 起きあがる（寝ころびきった姿から）：体は腰を軸に起こす（足もとを軸に回すと、板が立ちあがるように見えた）。立つのは、寝ころんでいた腰のところ。
  //   段取り（risePose・riseTilt）：少し間をおいて、下の右手を横について地面を押し、ひざを引きよせて体を起こす → しゃがむ → 立ち方へ。
  //   高さは毎コマ、模型のいちばん低いところが地面にふれるように決める（riseGround。とちゅうで足が斜面にめりこんだ）
  beginRise() {
    const m = this.m, g = m.group, skip = new Set(); (m.tail || []).forEach(o => o.traverse(c => skip.add(c)));
    g.updateMatrixWorld(true);
    const hip = m.hips.getWorldPosition(V3()), A = V3(hip.x, this.v.gy(hip.x, hip.z), hip.z), n = (this.fallN || V3(0, 1, 0)).clone();
    // 低いところを測る点：見えている部品の頂点（しっぽは除く。地面にそって垂れる）。頂点の多い部品は間引く
    const shown = o => { for (; o && o !== g; o = o.parent) if (!o.visible) return false; return true; };
    const hull = [];
    g.traverse(o => {
      const P = o.isMesh && !skip.has(o) && shown(o) && o.geometry.attributes.position; if (!P) return;
      const st = Math.max(1, Math.floor(P.count / 400)), a = [];
      for (let i = 0; i < P.count; i += st) a.push(P.getX(i), P.getY(i), P.getZ(i));
      hull.push({ o, a: new Float32Array(a) });
    });
    const R = { t: 0, T: this.fallB.rise || 1.2, B: this.fallB, n, hull, p: V3(), h: hip.y - A.y, lo1: 0,
      K0: { ...this.cur }, K1: { ...POSES.idle, ...POSES.risePush }, K2: { ...POSES.idle, ...POSES.riseSquat } };
    R.lo1 = this.riseLow(R, A);   // 寝ころんだ姿の、地面とのすきま（はじめは、このすきまのまま起こしはじめる）
    this.pos.copy(A);
    return R;
  }
  // 模型のいちばん低い点の、地面（足もとの点 o を通り、傾き R.n の面）からの高さ
  riseLow(R, o) {
    const n = R.n, p = R.p; let lo = Infinity;
    for (const H of R.hull) {
      const M = H.o.matrixWorld, a = H.a;
      for (let i = 0; i < a.length; i += 3) { p.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(M); const d = (p.x - o.x) * n.x + (p.y - o.y) * n.y + (p.z - o.z) * n.z; if (d < lo) lo = d; }
    }
    return lo;
  }
  // 体のかたむき（寝ころんだ角度に対する割合。u：0〜1）：はじめに少し間をおき、手で押して起こす（しゃがんだところで少しだけ残す）→ 立つときにまっすぐ
  riseTilt(u) { return 1 - 0.93 * ease01((u - 0.07) / 0.48) - 0.07 * ease01((u - 0.64) / 0.28); }
  // 姿勢：寝ころんだ姿 → 地面を押す（risePush）→ しゃがむ（riseSquat。ひと息おく）→ 立ち方（tgt）。
  //   しゃがむところは、腰の高さを脚の形から決める（足の裏が地面につく高さ。歩きの gaitPose と同じ）
  risePose(u, tgt) {
    const R = this.riseS, w1 = ease01(u / 0.3), w2 = ease01((u - 0.28) / 0.3), w3 = ease01((u - 0.66) / 0.3), c = this.cur;
    for (const k of POSE_KEYS) {
      let v = lerp(R.K0[k] || 0, R.K1[k] || 0, w1); v = lerp(v, R.K2[k] || 0, w2);
      c[k] = lerp(v, tgt[k] || 0, w3);
    }
    const foot = (Math.max(catFootDrop(c.legLx, c.kneeL, c.liftL || 0, c.lean, 0, 1), catFootDrop(c.legRx, c.kneeR, c.liftR || 0, c.lean, 0, -1)) - CAT_FOOT0) / CAT.HIPK;
    c.hipsY = lerp(c.hipsY, foot, ease01((u - 0.3) / 0.25) * (1 - ease01((u - 0.82) / 0.18)));   // 立ちきるときは、立ち方の腰の高さ
  }
  // 体を腰のまわりで回して置く（高さは前のコマのまま。riseGround で地面にあわせる）
  riseDraw(P) {
    const R = this.riseS, g = this.m.group, e = this.fall, up = V3(0, 1, 0);
    const nn = up.clone().lerp(R.n, e).normalize(), lie = this.lie + R.B.lie * Math.PI / 180 * e;
    g.quaternion.setFromUnitVectors(up, nn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, lie, 'YXZ')));
    const hl = V3(0, (CAT.HIP + P.hipsY * CAT.HIPK) * g.scale.y, 0).applyQuaternion(g.quaternion);
    g.position.set(this.pos.x, this.pos.y + R.h, this.pos.z).sub(hl);
    this.lieNow = lie; this.fallUpY = 0;
  }
  // いちばん低いところが地面にふれる高さへ（はじめは寝ころんだ姿のすきまから、立ちきるところで、ふだんの立ち姿の高さ＝足もとが pos へ）
  riseGround(P) {
    const R = this.riseS, g = this.m.group, u = R.t / R.T;
    g.updateMatrixWorld(true);
    const lo = this.riseLow(R, this.pos), c = lerp(R.lo1, 0.005, ease01(u / 0.2));
    const h = lerp(R.h + (c - lo) / R.n.y, (CAT.HIP + P.hipsY * CAT.HIPK) * g.scale.y + this.lift, ease01((u - 0.8) / 0.2));
    g.position.y += h - R.h; R.h = h;
  }
  endRise() {
    this.riseS = null; this.fall = 0; this.lieNow = this.lie; this.fallUpY = 0;
    if (this.gestQ) { this.gest = this.gestQ; this.gestQ = null; this.gi = 0; this.gt = 0; this.applyKey(); }   // 起きあがるとちゅうに頼まれた身振り
  }
  // 寝ころんだ姿で、いちばん低い点が足もとの面からどれだけ下になるか（その立ち方の手足のポーズで、平らな地面に倒したとき）。しっぽは数えない（地面にそって垂れる）
  measureLie(deg) {
    const m = this.m, g = m.group, P = m.pose, keep = {}, q0 = g.quaternion.clone(), tgt = { ...POSES.idle, ...(POSES[this.stance] || {}) };
    for (const k of POSE_KEYS) { keep[k] = P[k]; P[k] = tgt[k] || 0; }
    g.quaternion.setFromEuler(new THREE.Euler(0, this.yaw, deg * Math.PI / 180, 'YXZ'));
    m.update(0, 0); g.updateMatrixWorld(true);
    const skip = new Set(); (m.tail || []).forEach(o => o.traverse(c => skip.add(c)));
    const p = V3(), y0 = g.getWorldPosition(V3()).y; let lo = 0;
    g.traverse(o => { if (!o.isMesh || !o.visible || skip.has(o)) return; const A = o.geometry.attributes.position; if (!A) return;
      for (let i = 0; i < A.count; i++) { p.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld); if (p.y - y0 < lo) lo = p.y - y0; } });
    for (const k of POSE_KEYS) P[k] = keep[k];
    g.quaternion.copy(q0);
    return 0.005 - lo;
  }
  // 敵：こちらを向いて身構える。roar で吠え、defeat で光の粒になって消える
  updateFoe(dt, t) {
    const m = this.m;
    if (this.roarT != null) { this.roarT += dt; const k = Math.max(0, 1 - this.roarT / 0.6); m.group.scale.setScalar(this.scale0 * (1 + Math.sin(this.roarT * 18) * 0.05 * k)); if (this.roarT > 0.6) this.roarT = null; }
    if (this.dead > 0 && m.group.visible) {   // 消えきったら、もう粒は出さない
      this.dead = Math.min(1, this.dead + dt / 1.8);
      m.group.scale.setScalar(this.scale0 * (1 - Ease.in(this.dead) * 0.9));
      if (Math.random() < 0.9) this.v.p.emit(this.headPos().add(V3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5)), V3(0, 1.5 + Math.random() * 2, 0), hdr(m.color || '#ff4d6d', 2.4), { life: 1.2, size: 0.12 });
      if (this.dead >= 1) m.group.visible = false;
    }
    m.group.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z);
    m.group.rotation.y = this.yaw;
    // 石像のあいだは時間を止めて描く（はじめの少しだけ dt を進めて、ポーズと閉じた目をのせる）
    if (this.still) { m.update((this.stillT += dt) < 0.6 ? dt : 0, 0); return; }
    m.update(dt, t);
    if (m.emit) m.emit(this.v.p, m.group.position);
  }
  roar() { this.roarT = 0; this.m.flash(this.m.color || '#ff4d6d', 0.9); }
  // 通信の相手はホログラムで映す
  makeHolo() {
    const mat = new THREE.MeshBasicMaterial({ color: hdr('#7fd8ff', 0.75), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    this.m.group.traverse(o => { if (!o.isMesh) return; if (o.userData.outline || o.userData.face || o.userData.solid) o.visible = false; else o.material = mat; o.castShadow = false; });
    this.holoMat = mat; this.holo = true; this.alpha = 0; this.want = 0;
    const base = new THREE.Group(); this.v.scene.add(base); this.holoBase = base;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), new THREE.MeshBasicMaterial({ color: hdr('#7fd8ff', 1.4), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; base.add(disc);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 2.1, 24, 1, true), new THREE.MeshBasicMaterial({ color: hdr('#7fd8ff', 0.8), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.y = 1.05; base.add(cone);
    this.holoParts = [disc, cone];
  }
  updateHolo(dt, t) {
    this.alpha = lerp(this.alpha, this.want, 1 - Math.exp(-6 * dt));
    const flick = 0.85 + Math.sin(t * 40) * 0.05 + (Math.random() < 0.03 ? -0.3 : 0);
    this.holoMat.opacity = 0.3 * this.alpha * flick;
    this.m.group.visible = this.alpha > 0.02;
    this.holoBase.position.set(this.pos.x, this.pos.y + this.lift - 0.05, this.pos.z);
    this.holoParts[0].material.opacity = 0.5 * this.alpha; this.holoParts[1].material.opacity = 0.12 * this.alpha;
    this.holoBase.visible = this.alpha > 0.02;
  }
  // 横笛を吹くあいだ、両手で笛を持つ：姿勢で決めた腕を、笛の上の持つ所へ向けなおす（笛は頭につけてあるので、頭が動いても手が離れない）。
  //   二頭身の短い腕は口もとまで届かないので、足りないぶんは腕を少しのばし（FLUTE.stretch まで）、残りは肩を前へ出す
  holdFlute(dt) {
    const F = this.flute, m = this.m, hp = m.headPivot, w = F.w = Math.min(1, F.w + dt / 0.25);
    hp.updateMatrix();
    for (const arm of [m.armR, m.armL]) {
      const [s, ox, oy, oz] = arm.side < 0 ? FLUTE.handR : FLUTE.handL, pv = arm.pv;
      if (!arm.home) arm.home = pv.position.clone();
      // 持つ所（腰の座標）：歌口から房のほうへ s、そこから手のひらの厚みぶん ずらす
      const T = V3(...FLUTE.mouth).addScaledVector(F.u, s).applyMatrix4(hp.matrix).add(V3(ox, oy, oz));
      const d = T.clone().sub(arm.home), len = d.length(), k = clamp(len / 0.17, 1, FLUTE.stretch), c = Math.min(len, 0.17 * k), n = d.normalize();
      // 腕の長さ c になるだけ、ひじを曲げる（上腕 0.1・ひじから手 0.07）
      const e = -Math.acos(clamp((c * c / (k * k) - 0.0149) / 0.014, -1, 1)), hand = V3(0, -0.1 - 0.07 * Math.cos(e), -0.07 * Math.sin(e)).normalize();
      pv.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(hand, n), w);
      arm.el.rotation.x = lerp(arm.el.rotation.x, e, w);
      pv.scale.y = lerp(1, k, w); arm.paw.scale.y = 0.95 / pv.scale.y;   // のばすのは腕だけ。手は丸いまま
      pv.position.copy(arm.home).addScaledVector(n, (len - c) * w);
    }
  }
  dropFlute() {
    this.flute = null;
    for (const arm of [this.m.armR, this.m.armL]) if (arm.home) { arm.pv.position.copy(arm.home); arm.pv.scale.y = 1; arm.paw.scale.y = 0.95; }
  }
  // 手に小物を持たせる（左手）。null で消す
  hold(item) {
    if (this.item) { this.item.removeFromParent(); this.item = null; }
    if (this.flute) this.dropFlute();
    if (this.extraItems) { this.extraItems.forEach(o => o.removeFromParent()); this.extraItems = null; }
    // 片手に二つは持てない：左手にもとから持っている物（タマのまくら）は、小物を持つあいだかくす
    if (this.m.armL) this.m.armL.grip.children.forEach(c => {
      if (!item && c.userData.hiddenByHold) { c.visible = true; c.userData.hiddenByHold = false; }
      else if (item && c.visible) { c.visible = false; c.userData.hiddenByHold = true; }
    });
    if (!item || !this.m.armL) return;
    const g = new THREE.Group();
    if (GRILLED[item]) {   // 焼き魚（まるごと・半分こ・骨）
      g.add(grilledFish(GRILLED[item]));
      if (item === 'fishPair') {   // 半分こ：左手に頭のほう、右手にしっぽのほう。右手の grip は会話中に武器ごとかくれるので、腕（el）につける
        const R = this.m.armR, t = grilledFish('tail'); t.position.y = R.grip.position.y - 0.03; R.el.add(t); this.extraItems = [t];
      }
    } else if (item === 'dango') { const s = dangoStick(); s.position.y = 0.3; s.rotation.z = Math.PI; g.add(s);   // 三色だんご：串の根もとを持つ
    } else if (item === 'dangoPlate') { g.add(dangoPlate());
    } else if (item === 'rawFish') {   // 生の魚（シロの魔法で降ってくる魚と同じ色）。焼き魚より大きく、遠くからでも見える
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon('#8ab8d8')); f.scale.set(0.55, 2, 0.8); f.position.y = 0.12; g.add(f);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.1, 3), toon('#6a98b8')); t.position.y = 0.36; t.scale.z = 0.3; g.add(t);
    } else if (item === 'fruit' || item === 'fruitGray') {   // 笑いの実
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), item === 'fruit' ? glowMat('#ffd24a', 2.2) : toon('#9a9488')); g.add(f);
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon('#5ab04a')); lf.scale.set(1.4, 0.4, 0.8); lf.position.set(0.04, 0.09, 0); g.add(lf);
      if (item === 'fruit') { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ffd24a', 0.9), blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.5); g.add(sp); }
    } else if (item === 'jarashi' || item === 'jarashiUp') {   // 猫じゃらし（jarashiUp：手の先へのばして持ち、ゆらゆら振る）
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 5), toon('#8ab85a')); st.position.y = 0.18; g.add(st);
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.12, 3, 8), toon('#e8d890')); ear.position.set(0.03, 0.42, 0); ear.rotation.z = -0.5; g.add(ear);
    } else if (item === 'book') {   // 古い記録
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.04), toon('#8a5a3a')); g.add(b);
    } else if (item === 'flower') {
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), toon('#ffffff')); f.position.set((i - 1) * 0.04, 0.18, 0); g.add(f); }
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 5), toon('#5ab04a')); st.position.y = 0.09; g.add(st);
    } else if (item === 'card') {   // 魔王城の面会許可証（ハンコの欄が五つ）
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.01), toon('#f8f0e0')); c.position.y = 0.06; g.add(c);
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), toon('#d84a4a')); s.position.set(-0.07 + i * 0.035, 0.04, 0.006); g.add(s); }
    } else if (item === 'letter') {   // 手紙：水色の封筒に、桃色のハートの封（白い毛の子が持っても見えるように）
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.014), toon('#a8d4ff')); e.position.y = 0.07; g.add(e);
      for (const sd of [-1, 1]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), toon('#ff5a8a')); s.scale.z = 0.6; s.position.set(sd * 0.012, 0.078, 0); g.add(s); }
    } else if (item === 'manju') {   // 温泉まんじゅう
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), toon('#c8885a')); b.scale.y = 0.7; b.position.y = 0.05; g.add(b);
      const s = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), toon('#6a3a2a')); s.position.set(0, 0.09, 0.03); s.rotation.x = -0.9; g.add(s);
    } else if (item === 'ladle') {   // おたま
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), toon('#c8c8d8')); st.position.y = 0.12; g.add(st);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#e8e8f0', { side: THREE.DoubleSide })); cup.position.y = 0.28; cup.rotation.x = Math.PI; g.add(cup);
    } else if (item === 'leaf') {   // にゃんだーの樹の灰色の葉：根もとに舞い落ちている葉と同じ絵・形（leafGlow で一瞬だけ光る）
      const lf = new THREE.Mesh(leafGeo(0.34), leafMat('#b4b4a6', '#6a6a60')); lf.position.y = 0.15; g.add(lf);
      g.userData.leaf = lf;
    } else if (item === 'star') {   // 星のかけら
      const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), glowMat('#fff0a8', 2.6)); g.add(s2);
    } else if (item === 'flute' || item === 'flutePlay') {   // ハチの横笛：竹の笛に、黒い籐の巻きと指穴。はしに、ハチの差し色の房
      const fl = new THREE.Group(), bam = toon('#d8b06a'), wrap = toon('#2e2018'), L = 0.44;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, L, 12), bam); fl.add(b);
      for (const y of [-0.2, -0.11, 0.17, 0.205]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0215, 0.0215, 0.016, 12), wrap); w.position.y = y; fl.add(w); }
      for (const y of [0.13, -0.02, -0.05, -0.08, 0.02, 0.05]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.0075, 8), wrap); h.position.set(0, y, 0.0195); fl.add(h); }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), toon('#e0a040')); knot.position.y = -L / 2 - 0.012; fl.add(knot);
      const tas = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 8), toon('#e0a040')); tas.position.set(0, -L / 2 - 0.06, 0); tas.rotation.x = Math.PI; fl.add(tas);
      if (item === 'flutePlay') {
        // 吹くとき：口もと（顔の正面の下のほう）に歌口をあて、笛はハチの右（-x）・下へ（房が先）。頭といっしょに動く。
        //   両手は、毎コマ holdFlute が笛の上へ合わせる
        const u = V3(...FLUTE.dir).normalize();   // 房のほう
        fl.quaternion.setFromUnitVectors(V3(0, -1, 0), u);
        fl.position.set(...FLUTE.mouth).addScaledVector(u, L / 2 - 0.05);
        this.m.headPivot.add(fl); this.item = fl; this.flute = { u, w: 0 }; return;
      }
      g.add(fl);
    } else if (item === 'drum') {   // ブチの締太鼓：腰の前に下げた小さな太鼓（赤い胴に生成りの皮、皮を締める紐）。両手に、ばち。
      //   二頭身は手が顔の高さにあり、手に持つ太鼓はどう向けても顔にかかるので、腰に下げる（上の皮を少し前へかたむける）
      const D = new THREE.Group(), red = toon('#c8483a'), skin = toon('#f2e2c0'), cord = toon('#5ab8a8');
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 20), red); D.add(body);
      for (const y of [-0.056, 0.056]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.014, 24), skin); sk.position.y = y; D.add(sk); }
      for (let i = 0; i < 8; i++) {   // 上下の皮を締める紐（ブチの差し色）：胴のまわりに、ななめに
        const a = i / 8 * Math.PI * 2, c = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.12, 0.008), cord);
        c.position.set(Math.cos(a) * 0.118, 0, Math.sin(a) * 0.118); c.rotation.set(0, -a, 0.35); D.add(c);
      }
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24), cord); belt.rotation.x = Math.PI / 2; belt.position.set(0, 0.03, 0); this.m.hips.add(belt);
      D.position.set(0, -0.02, 0.26); D.rotation.x = 0.55; this.m.hips.add(D);
      this.item = D; this.extraItems = [belt];
      for (const arm of [this.m.armR, this.m.armL]) {   // ばち：先を手の先へ。会話のあいだ、右手の grip は武器ごとかくれている（showWeapon）ので、腕（el）のほうにつける
        const st = new THREE.Group(), bc = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.013, 0.22, 8), toon('#a8784a')); bc.position.y = 0.09; st.add(bc);
        st.position.y = arm.grip.position.y - 0.03; st.rotation.x = Math.PI; arm.el.add(st); this.extraItems.push(st);
      }
      return;
    }
    g.position.y = -0.03;
    if (item === 'jarashiUp') { g.rotation.x = Math.PI; g.userData.swing = true; }   // 手の先（腕の向き）へのばす
    if (item === 'dango') g.rotation.x = Math.PI;   // だんごを手の先へ
    if (item === 'rawFish') g.rotation.x = Math.PI;   // 頭を手の先へ（差し出すしぐさで、相手のほうへ向く）
    if (item === 'letter') g.rotation.x = Math.PI / 2;   // 封筒の面を、手のひらの向き（見ている人の側）へ
    if (item === 'leaf') g.rotation.set(-1.9, 0, 0.2);   // 軸をつまんで、葉を下へ垂らす（立てると大きな頭にめりこむ）。gazeHand の手で、面が前を向く
    this.m.armL.grip.add(g); this.item = g;
  }
  showWeapon(on) { if (this.m.armR && this.m.armR.grip) this.m.armR.grip.visible = on; if (this.m.extras && this.m.extras.offhand) this.m.extras.offhand.visible = on; }   // offhand：左手の武器（双子の小太刀）
}

// ============================================================
//  会話シーンの舞台
// ============================================================
// 場面転換：台本の行に set: '名前' と書くと、暗転して scene.sets の舞台に組みかえる（エピローグで、仲間それぞれの暮らしを映すなど）
// その舞台で演じる行：set: の行から、次の set: の行の手前まで（set が null なら、最初の舞台 stage の行）
function setLines(scene, set) {
  if (!scene.sets) return scene.lines;
  const out = []; let cur = null;
  for (const l of scene.lines) {
    const d = Array.isArray(l) && l.find((x, i) => i >= 2 && x && typeof x === 'object');
    if (d && d.set) cur = d.set;
    if (cur === set) out.push(l);
  }
  return out;
}
// 影の姿：役を、黒く透けたシルエットにして、輪郭を col の光でふちどる（暗い所でも形がわかるように）。濃さ（0〜1）を変える関数を返す
function shadeModel(m, col) {
  const set = [], rim = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.12).multiplyScalar(1.15);
  let solid = false; m.group.traverse(o => { if (o.userData.solid) solid = true; });
  if (!solid) ghostDepth(m.group);   // 透けない猫（クロ）にも、めりこんだ部品をかくす奥行きを足す
  m.group.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.solid) return;
    const mt = o.material = o.material.clone(); mt.transparent = true; o.castShadow = false;
    if (o.userData.outline && mt.uniforms) {   // 輪郭線（outlineMat）：色と濃さはシェーダーの値。体のあとに描いて、体をすかして見えないように
      mt.uniforms.color.value = rim; mt.uniforms.op = { value: 1 }; o.renderOrder = 1;
      mt.fragmentShader = 'uniform vec3 color; uniform float op; void main(){ gl_FragColor = vec4(color, op); }';
      set.push(k => { mt.uniforms.op.value = k; }); return;
    }
    if (mt.color) mt.color.set('#120a1e');
    if (mt.map && !o.userData.face) mt.map = null;
    if (mt.emissive) { mt.emissive.set(col); mt.emissiveIntensity = 0.07; mt.userData.e0 = mt.emissive.clone(); mt.userData.ei0 = 0.07; }
    set.push(k => { mt.opacity = 0.88 * k; });
  });
  // うしろの淡いもや：黒い体が、暗い背景から浮いて見える
  const hz = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  hz.scale.set(2.3, 2.1, 1); hz.position.y = 0.98; hz.renderOrder = -1; m.group.add(hz); set.push(k => { hz.material.opacity = k; });
  const f = k => set.forEach(g => g(k)); f(1); return f;
}
// しっぽをからめる形（演出 tailWrap）：となりに並ぶ間、しっぽの節の長さ、からめたしっぽの長さ、らせんの半径・ひと巻きの長さ、
//   らせんの始まり（根もとのあいだから上・うしろへ）、軸のうしろへのかたむき（上 1 に対して）、根もとから出る向き [うしろ, 上]・らせんへ入る手前の長さ（m）、
//   からめる・ほどくのにかかる秒数、相手のしっぽが寄っていく子よりおくれて動きだす割合（からめる時間のうち）
//   ・tieTube：しっぽの代わりに出す、曲線に沿った筒。節のしっぽと同じ毛の材質・輪郭線で、先は丸める。形は毎フレーム、頂点を書きかえる
const TIE = { gap: 0.7, seg: 0.075, len: 0.64, r: 0.055, turn: 0.3, up: 0.12, back: 0.18, lean: 1.5, c1: [0.12, 0.08], c2: 0.1, dur: [2.0, 1.0], lag: 0.45 };
function tieTube(src, scene, N = 40, S = 10) {
  const pos = new Float32Array(N * S * 3), nor = new Float32Array(N * S * 3), idx = [];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, src.material); mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  const ol = src.children.find(o => o.userData.outline);
  if (ol) { const o = new THREE.Mesh(geo, ol.material); o.userData.outline = true; o.frustumCulled = false; mesh.add(o); }
  const n = V3(), b = V3(), t = V3(), d = V3();
  return { mesh, N,
    // 曲線の点（N 個）と根もとの太さ。先へ行くほど細く、先は半球に丸める
    set(P, r0) {
      let L = 0; const acc = [0]; for (let i = 1; i < N; i++) acc.push(L += P[i].distanceTo(P[i - 1]));
      const tip = r0 * 0.75;
      for (let i = 0; i < N; i++) {
        t.subVectors(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
        if (i === 0) { n.crossVectors(t, Math.abs(t.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0)).normalize(); }
        else { n.addScaledVector(t, -n.dot(t)).normalize(); }   // 前の輪の向きを引きつぐ（ねじれない枠）
        b.crossVectors(t, n);
        const s = acc[i], k = s / L, left = L - s;
        let r = r0 * (1 - 0.25 * k); if (left < tip) r *= Math.sqrt(Math.max(0, 1 - ((tip - left) / tip) ** 2));
        for (let j = 0; j < S; j++) {
          const a = j / S * Math.PI * 2; d.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
          const o = (i * S + j) * 3; pos[o] = P[i].x + d.x * r; pos[o + 1] = P[i].y + d.y * r; pos[o + 2] = P[i].z + d.z * r; nor[o] = d.x; nor[o + 1] = d.y; nor[o + 2] = d.z;
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); geo.dispose(); },
  };
}
class StageView extends BaseView {
  constructor(scene, id, set = null) {
    const st = set ? scene.sets[set] : SCENE_STAGES[id], Z = FIELD_ZONES[st.zone], bg = st.bg || Z.bg || CHAPTERS[Z.ci].bg;
    super(bg, 36, { field: true, bare: true, zone: Z });
    this.st = st; this.sc = scene; this.id = id; this.bg = bg; this.set = set; this.lines = setLines(scene, set);
    this.bloomStrength = { cave: 0.7, root: 0.7, end: 0.7, night: 0.8, tower: 0.6 }[bg] || 0.45; this.exposure = st.exposure || { meadow: 0.95, road: 0.95, dream: 0.9 }[bg] || 1;
    this.hooks = Object.assign({}, STAGE_FX);
    // 舞台の時計（later と同じ進み方。重い端末では、ふつうの時計よりゆっくり進む）。行の lock は、これで数える
    this.clock = 0;
    // 舞台の座標系：原点 O、前 F（一行が向いている方向）、右 R
    const [ox, oz] = zonePoint(Z, st.at), th = st.face * Math.PI / 180;
    this.F = V3(Math.sin(th), 0, -Math.cos(th)); this.R = V3(Math.cos(th), 0, Math.sin(th));
    this.O = V3(ox, 0, oz);
    const reserved = [{ x: ox, z: oz, r: 6 }];
    buildZoneSet(this, st.zone, { flags: st.flags, reserved });
    this.O.y = this.gy(ox, oz);
    // props：その場面だけの小道具 [ZoneKit の部品名, 右, 前, 向き（度。0 で舞台の前へ長く、90 で右へ）, 材質など、部品のつづきの引数]（野宿のたき火・寝袋など）
    for (const [kind, lx, lz, deg = 0, ...args] of st.props || []) { const p = this.W(lx, lz); this.kit[kind](p.x, p.z, Math.PI - th - deg * Math.PI / 180, ...args); }
    this.timers = []; this.lineIdx = 0; this.last = null; this.addr = null;
    this.buildCast();
    if (st.trapeze) this.tz = new TrapezeRig(this, st.trapeze);
    this.shot('wide', { drift: 0.5, dur: 7 });
    this.snapCam();
  }
  // 舞台の座標（右 lx, 前 lz, 高さ y）→ ワールド
  W(lx, lz, y = 0) { return V3(this.O.x + this.R.x * lx + this.F.x * lz, this.O.y + y, this.O.z + this.R.z * lx + this.F.z * lz); }
  WP(p) { return p.length === 3 ? this.W(p[0], p[2], p[1]) : this.W(p[0], p[1]); }
  point(name) {
    if (name instanceof THREE.Vector3) return name;
    if (Array.isArray(name)) return this.WP(name);   // 舞台から見た座標 [右, 前] または [右, 高さ, 前]
    if (this.actors[name]) return this.actors[name].headPos();
    if (name === 'skyTree') return this.skyTree();
    const p = (this.st.points || {})[name]; return typeof p === 'string' ? this.point(p) : p ? this.WP(p) : null;   // points.tree: 'skyTree' のように、ほかの点の名前でもよい
  }
  // 空のにゃんだーの樹の、樹冠のまん中（感情の実のまん中）。樹の方角は区画ごとにちがうので、舞台の座標で書くと外れる（丘では 50° ずれて、樹のないほうを見上げていた）
  skyTree() {
    const ft = this.env && this.env.farTree; if (!ft) return null;
    ft.g.updateMatrixWorld(true);
    if (!ft.fruits.length) return ft.g.position.clone().add(V3(0, 40 * ft.g.scale.y, 0));
    return ft.fruits.reduce((c, f) => c.add(f.getWorldPosition(V3())), V3()).multiplyScalar(1 / ft.fruits.length);
  }
  // ---------- 配役 ----------
  // 舞台の cast がなければ、仲間は一行の隊列、ほかの人物は向かい、敵はさらに奥へ自動で並べる
  // 場面転換の舞台（set）には、その舞台で演じる行の話し手と、舞台の cast だけを立たせる（シーンの cast は最初の舞台だけ）
  autoCast() {
    const st = this.st, lines = [], sceneCast = this.set ? [] : this.sc.cast || [];
    const walk = ls => ls.forEach(l => { if (Array.isArray(l)) lines.push(l); else if (l.c) l.c.forEach(([t, rs]) => { lines.push([HERO, t]); walk(rs); }); });
    walk(this.lines);
    const speakers = [...new Set(lines.map(l => l[0]).filter(k => k !== 'n'))];
    const comm = k => lines.filter(l => l[0] === k).every(l => String(l[1]).includes('（遠くから）') || String(l[1]).includes('（声）'));   // lang:keep（台本の印）
    const party = st.party || partyAt(this.id);
    const cast = {};
    const slots = [[0, 0], [-1.15, 0.3], [1.15, 0.35], [-2.2, -0.35], [2.3, -0.4]];
    party.forEach((k, i) => { cast[k] = { at: slots[i] || [i * 1.1 - 2, -1] }; });
    // voices：姿のない話し手（しゃべる幕やびっくり箱など。区画の小物が演じる）は立たせない
    const others = [...new Set([...speakers, ...(st.extra || []), ...sceneCast])].filter(k => !party.includes(k) && !k.startsWith('e:') && !comm(k) && !(st.voices || {})[k]);
    others.forEach((k, i) => { cast[k] = { at: [(i - (others.length - 1) / 2) * 1.3, 2.6 + (others.length > 3 ? (i % 2) * 0.8 : 0)], face: HERO }; });
    const foes = [...new Set([...speakers, ...sceneCast].map(k => k.split('#')[0]))].filter(k => k.startsWith('e:'));   // e:iwa#1（二匹め）は e:iwa の配役から
    foes.forEach((k, i) => { const d = ENEMIES[k.slice(2)]; cast[k] = { at: [(i - (foes.length - 1) / 2) * 3, d.boss ? 8 : 6] }; });
    for (const [k, o] of Object.entries(st.cast || {})) cast[k] = o === null ? undefined : Array.isArray(o) ? o.map(x => ({ ...(cast[k] || {}), ...x })) : { ...(cast[k] || {}), ...o };   // 配列 ＝ 同じ役を何匹も
    for (const k of Object.keys(cast)) if (!cast[k]) delete cast[k];
    return cast;
  }
  buildCast() {
    this.actors = {}; this.party = [];
    const st = this.st, lines = [];
    const walk = ls => ls.forEach(l => { if (Array.isArray(l)) lines.push(l); else if (l.c) l.c.forEach(([t, rs]) => { lines.push([HERO, t]); walk(rs); }); });
    walk(this.lines);
    const speakers = new Set(lines.map(l => l[0]).filter(k => k !== 'n'));
    const comm = k => lines.filter(l => l[0] === k).every(l => String(l[1]).includes('（遠くから）') || String(l[1]).includes('（声）'));   // lang:keep（台本の印）
    const face = f => f == null ? null : typeof f === 'number' ? f : Array.isArray(f) ? this.W(f[0], f[1]) : f;
    for (const [key, spec] of Object.entries(this.autoCast())) {
      const list = Array.isArray(spec) ? spec : [spec];
      list.forEach((o, i) => {
        const foe = key.startsWith('e:'), id = i ? `${key}#${i}` : key;
        const m = foe ? buildEnemy(key.slice(2), o.look) : buildCharacter(key);   // look：その場面だけの敵の見た目（魚をつかむカラスなど）
        if (o.scale) m.group.scale.multiplyScalar(o.scale);   // scale：その場面だけ大きく（探索で見る大きさにそろえる）
        this.scene.add(m.group);
        const a = new Actor(this, id, m, { foe, stance: o.stance, y: o.y, lie: o.lie, still: o.still });
        if (o.scale) a.headH *= o.scale;   // 視線・カメラの注視点も、大きさに合わせる
        if (o.carry === 'hammer') a.hammer = pikoHammer(m);
        if (o.ud) Object.assign(m.group.userData, o.ud);   // ud：敵の模型へ渡す状態（リスの表情 mood・calm など。monsters.js の各形が読む）
        if (o.juggle === false && m.extras) m.extras.off = true;   // juggle: false：ピエロのお手玉の球を出さない（戦いのあとの会話など）   // carry：手のない敵の姿に持たせる物（ピコピコハンマー。演出 piko で振る）
        a.place(this.W(o.at[0], o.at[1]));
        a.faceT = face(o.face) ?? (foe ? this.O.clone() : this.W(0, 3));
        a.yaw = a.baseYaw = a.targetYaw(a.faceT);
        if (foe) { a.scale0 = m.group.scale.x; m.color = ENEMIES[key.slice(2)].color; }
        if (o.hidden) { m.group.visible = false; a.alpha = 0; }
        // 会話のあいだ、仲間は武器をしまっておく（シロの杖だけは持ったまま）
        if (o.weapon === false || (!foe && o.weapon !== true && key !== 'shiro')) a.showWeapon(false);
        if (o.item) a.hold(o.item);
        if (o.f && m.face) m.face.set(o.f);
        if (o.shade) a.shade = shadeModel(m, o.shade);   // shade：黒く透けた影の姿（色は、ふちの光）
        this.actors[id] = a;
        if (!foe) this.party.push(a);
      });
    }
    // 遠くから聞こえる声（姿は見えない）
    for (const k of speakers) {
      if (this.actors[k] || k.startsWith('e:') || !comm(k)) continue;
      const m = buildCharacter(k); this.scene.add(m.group);
      const a = new Actor(this, k, m, { comm: true });
      const c = st.comm || [-1.8, 1.2];
      a.place(this.W(c[0], c[1])); a.lift = 0.12;
      a.faceT = this.W(0, 0); a.yaw = a.baseYaw = a.targetYaw(a.faceT);
      a.makeHolo();
      this.actors[k] = a;
    }
    this.host = st.host || this.party.find(a => a.key !== HERO && !CHARS[a.key])?.key || null;
  }
  // ---------- カメラ ----------
  snapCam() { const c = this.cam; this.camera.position.copy(c.p0); this.lookNow = c.l0.clone(); this.camera.lookAt(this.lookNow); }
  cut(pos, look, { drift = 0.3, dur = 5, snap = true, free = false, fov = null } = {}) {
    if (!free) pos = this.unblock(look, pos);
    // fov：このカットだけ画角を広げる（大きなものを全体で映す）
    this.fov0 = this.fov0 || this.camera.fov;
    const f = fov || this.fov0; if (this.camera.fov !== f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
    const dir = V3().subVectors(look, pos).setY(0).normalize(), side = V3(dir.z, 0, -dir.x);
    const s = (this.lineIdx % 2 ? 1 : -1) * drift;
    const p1 = pos.clone().addScaledVector(side, s).addScaledVector(dir, drift * 0.4);
    this.cam = { p0: pos, p1: free ? p1 : this.unblock(look, p1), l0: look, l1: look.clone(), t: 0, dur };
    if (snap) this.snapCam();
  }
  // 壁・天井に入らないよう、見る点の側へ寄せる
  unblock(look, pos) {
    if (!this.T) return pos;
    // 区画の外や遠く（遠景の城・樹・空）を見るときは、一行のいる所からカメラへ向かって調べる
    // （見る点の側から調べると、区画の外はすべて壁あつかいなので、カメラが見る点のそばまで飛んでしまう）
    const from = this.T.at(look.x, look.z) < 0 || look.distanceTo(pos) > 40 ? V3(this.O.x, pos.y, this.O.z) : look;
    // 見る点が地面などに埋まっているとき（足もとの足あとを見るなど）は、埋まっている所を出てから調べる
    // （出る前の当たりで止めると、カメラが見る点のそばの地面まで寄ってしまう）
    const n = 24; let last = from.clone(), out = !this.T.blocksView(from.x, from.y, from.z), i0 = 0;
    for (let i = 1; i <= n; i++) {
      const p = V3().lerpVectors(from, pos, i / n);
      if (this.T.blocksView(p.x, p.y, p.z)) { if (!out) continue; return i - i0 > 3 ? last : V3().lerpVectors(from, pos, (i0 + n * 0.15) / n); }
      if (!out) { out = true; i0 = i; }
      last = p;
    }
    return pos;
  }
  shot(kind, o = {}) {
    const st = this.st;
    let pos, look, to = null;
    if (typeof kind === 'object') { pos = this.WP(kind.pos); look = this.WP(kind.look); }
    // free：区画の外までカメラを引く／fov：画角（遠くから全体を映す）／to：{ pos, look } の画まで、dur のあいだにカメラを動かす（空の樹を見上げた画から、村の一行へおろす。drift のかわり）
    //   look は点の名前でもよい（look: 'tree'）
    else if (st.shots && st.shots[kind]) { const S = st.shots[kind]; pos = this.WP(S.pos); look = typeof S.look === 'string' ? this.point(S.look) : this.WP(S.look); if (S.free || S.fov) o = { ...o, free: !!S.free, fov: S.fov }; to = S.to || null; }
    else if (kind === 'wide') { const w = st.wide || { pos: [-2.6, 1.8, -3.6], look: [0, 0.75, 1.8] }; pos = this.WP(w.pos); look = this.WP(w.look); }
    else if (kind.startsWith('look:')) {   // 一行の後ろから、ある点を見上げる
      // 一行のいちばん後ろの子より、さらに後ろから
      const tgt = kind.slice(5), p = this.point(tgt), vis = this.party.filter(a => a.visible() && a.key !== tgt);
      const c = vis.length ? vis.reduce((v, a) => v.add(a.pos), V3()).multiplyScalar(1 / vis.length) : this.O.clone();
      const back = vis.length ? Math.min(...vis.map(a => V3().subVectors(a.pos, this.O).dot(this.F))) : 0;
      c.addScaledVector(this.F, back - V3().subVectors(c, this.O).dot(this.F));
      pos = c.addScaledVector(this.F, -3.4).addScaledVector(this.R, 1.2); pos.y = this.O.y + 1.0; look = p.clone();
      // 見上げすぎると一行が画面の下（会話ウィンドウの裏）に隠れるので、仰角を抑える
      look.y = Math.min(p.y, pos.y + Math.hypot(p.x - pos.x, p.z - pos.z) * 0.06);
    } else if (kind.startsWith('foe:')) {
      const a = this.actors[kind.slice(4)], vis = this.party.filter(x => x.visible()), c = this.centroid();
      const back = vis.length ? Math.min(...vis.map(x => V3().subVectors(x.pos, this.O).dot(this.F))) : 0;
      c.addScaledVector(this.F, back - V3().subVectors(c, this.O).dot(this.F));
      pos = c.clone().addScaledVector(this.F, -2.4).addScaledVector(this.R, (this.lineIdx % 2 ? 1.3 : -1.3)); pos.y = this.O.y + 1.25;
      look = a.pos.clone(); look.y += a.headH * 0.9;
      const away = V3().subVectors(pos, look), need = Math.max(2.6, a.m.height * 2.2);
      if (away.length() < need) pos = look.clone().addScaledVector(away.normalize(), need);
    } else if (kind.startsWith('ots:')) {   // 肩越し：ots:聞き手>話し手
      const [l, s] = kind.slice(4).split('>'); return this.ots(this.actors[l], this.actors[s], o);
    } else if (this.actors[kind]) return this.single(this.actors[kind], o);
    else { const w = st.wide || { pos: [-2.6, 1.8, -3.6], look: [0, 0.75, 1.8] }; pos = this.WP(w.pos); look = this.WP(w.look); }
    this.cut(pos, look, o);
    if (to) { const L = this.WP(to.look), P = this.WP(to.pos); this.cam.l1 = L; this.cam.p1 = o.free ? P : this.unblock(L, P); this.cam.ease = 'inOut'; }
  }
  centroid() {
    const vis = this.party.filter(a => a.visible()); if (!vis.length) return this.O.clone();
    const c = V3(); vis.forEach(a => c.add(a.pos)); return c.multiplyScalar(1 / vis.length);
  }
  // カメラと見る点のあいだに、ほかの人物が入っていないか
  // （歩いている人物は行き先で判定する。画面の中ほどに、見る点より手前で大きく映るなら邪魔）
  occluded(pos, look, skip) {
    const d = V3().subVectors(look, pos), far = d.length(); d.normalize();
    for (const a of Object.values(this.actors)) {
      if (skip.includes(a) || a.comm || (!a.visible() && !a.path)) continue;
      const sc = a.m.group.scale.y || 1, spots = [a.pos, ...(a.path ? [a.path[a.path.length - 1]] : [])];
      for (const sp of spots) for (const hk of [0.5, 1]) {
        const c = sp.clone(); c.y = a.pos.y + a.headH * hk;
        const v = V3().subVectors(c, pos), dist = v.length();
        // カメラが人物に埋まっている
        if (dist < 0.8 * sc) return true;
        if (dist > far - 0.2) continue;
        const ang = Math.acos(clamp(v.dot(d) / (dist || 1), -1, 1)), size = Math.atan(0.5 * sc / Math.max(0.1, dist));
        if (ang - size < 0.2) return true;
      }
    }
    return this.sceneryBlocks(pos, look);
  }
  // 話し手の顔が隠れずに映るか：顔の中心・左右・頭の上・あごへの線が、景色やほかの子に当たらないかを調べる
  // 隠れている点の数を返す（0 なら顔がぜんぶ見える）
  faceBlocked(pos, a) {
    const sc = a.m.group.scale.y || 1, h = a.headPos(), up = V3(0, 1, 0), right = V3().subVectors(h, pos).setY(0).normalize().cross(up);
    const pts = [h, h.clone().addScaledVector(right, 0.28 * sc), h.clone().addScaledVector(right, -0.28 * sc), h.clone().addScaledVector(up, 0.42 * sc), h.clone().addScaledVector(up, -0.18 * sc)];
    const others = Object.values(this.actors).filter(b => b !== a && !b.comm && b.visible());
    const hits = (p, c, r) => { const d = V3().subVectors(p, pos), t = clamp(V3().subVectors(c, pos).dot(d) / d.lengthSq(), 0, 1); return t < 0.97 && pos.clone().addScaledVector(d, t).distanceTo(c) < r; };
    let n = 0;
    for (const p of pts) if (this.sceneryBlocks(pos, p) || others.some(b => { const bs = b.m.group.scale.y || 1, body = b.pos.clone(); body.y += b.headH * 0.4; return hits(p, b.headPos(), 0.42 * bs) || hits(p, body, 0.36 * bs); })) n++;
    // ほかの子がカメラのすぐ前にいて、画面を大きくふさぐのも避ける
    const fd = V3().subVectors(h, pos), dist = fd.length(); fd.normalize();
    for (const b of others) { const v = V3().subVectors(b.headPos(), pos), d = v.length(); if (d < dist * 0.75 && Math.acos(clamp(v.dot(fd) / d, -1, 1)) < 0.5) n++; }
    return n;
  }
  // 景色（鳥居の柱・灯籠・建物・木など）が、カメラと見る点のあいだに入っているか
  sceneryBlocks(pos, look) {
    if (!this.blockers) {
      const mine = new Set(); for (const a of Object.values(this.actors)) a.m.group.traverse(o => mine.add(o));
      const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      this.blockers = [];
      this.scene.traverse(o => { const m = o.material; if (o.isMesh && !mine.has(o) && m && !m.transparent && m.blending !== THREE.AdditiveBlending && shown(o)) this.blockers.push(o); });
      this.rc = new THREE.Raycaster();
    }
    const d = V3().subVectors(look, pos), far = d.length() - 0.35;
    if (far <= 0) return false;
    this.rc.set(pos, d.normalize()); this.rc.near = 0.05; this.rc.far = far; this.rc.camera = this.camera;
    // 当たりの距離が数でないもの（高さが NaN の部品など）は、さえぎりに数えない（数えると、どの候補もさえぎられて、カメラ選びがとても重くなる）
    return this.rc.intersectObjects(this.blockers, false).some(h => Number.isFinite(h.distance));
  }
  // 話し手の寄り：顔の正面寄りから、聞き手のいる側に少しずらす
  single(a, o = {}) {
    const h = a.headPos(), dir = V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)), left = V3(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
    const to = o.to ? this.point(o.to) : null;
    const s0 = to ? Math.sign(V3().subVectors(to, a.pos).dot(left)) || 1 : (this.lineIdx % 2 ? 1 : -1);
    const sc = a.m.group.scale.y || 1, dist0 = (a.comm ? 2.8 : o.close ? 2.1 : 2.6) * Math.max(1, sc);
    // ang：顔の正面から横へ回りこむ角度（聞き手のいる側が正）
    const make = (ang, dist) => {
      const s = Math.sign(ang) || s0, yaw = a.yaw + ang * s0;
      const pos = h.clone().addScaledVector(V3(Math.sin(yaw), 0, Math.cos(yaw)), dist); pos.y += 0.06;
      // 下の会話ウィンドウに顔がかからないよう、注視点を頭より少し下にする
      const look = h.clone().addScaledVector(left, -0.16 * s * s0 * sc); look.y -= a.comm ? 0.4 : (o.close ? 0.16 : 0.22) * sc;
      return [pos, look];
    };
    // 手前に誰かや何かがあったら、反対側から・回りこんで・もう少し寄って撮る。どこからも隠れるなら、いちばん隠れが少ない所から
    let pick = null, best = null;
    for (const dist of [dist0, dist0 * 0.8, dist0 * 0.66]) {
      for (const ang of [0.23, -0.23, 0.6, -0.6, 1.0, -1.0, 1.4, -1.4]) {
        const c = make(ang, dist), n = this.faceBlocked(c[0], a) + (this.occluded(c[0], c[1], [a]) ? 0.5 : 0);
        if (n === 0) { pick = c; break; }
        if (!best || n < best.n) best = { c, n };
      }
      if (pick) break;
    }
    const [pos, look] = pick || best.c;
    this.cut(pos, look, o);
  }
  // 肩越し：聞き手 L の肩の後ろから話し手 S を見る
  ots(L, S, o = {}) {
    if (!L || !S) { if (S) this.single(S, o); return; }
    const lh = L.headPos(), sh = S.headPos(), d = V3().subVectors(sh, lh).setY(0).normalize(), p = V3(d.z, 0, -d.x);
    // 聞き手の頭が画面の端に来るまで、横へずらす
    const make = s => {
      let pos, look;
      for (const side of [0.9, 1.15, 1.4]) {
        pos = lh.clone().addScaledVector(d, -1.6).addScaledVector(p, side * s); pos.y += 0.22;
        look = sh.clone().addScaledVector(p, -0.12 * s); look.y -= 0.2;
        const a = V3().subVectors(look, pos).normalize(), b = V3().subVectors(lh, pos), dist = b.length();
        if (Math.acos(clamp(a.dot(b) / dist, -1, 1)) - Math.atan(0.34 / dist) > 0.1) break;
      }
      return [pos, look];
    };
    let s = this.lineIdx % 2 ? 1 : -1, c = make(s);
    if (this.occluded(c[0], c[1], [L, S])) { const c2 = make(-s); if (!this.occluded(c2[0], c2[1], [L, S])) c = c2; else { this.single(S, o); return; } }
    this.cut(c[0], c[1], o);
  }
  // ---------- 台本の1行 ----------
  line(sp, text, dir = {}) {
    this.lineIdx++;
    const A = this.actors[sp];
    const d = A && !A.foe ? { ...inferAct(A.base, text), ...dir } : { ...dir };
    this.stopTalk();
    this.apply(d);
    if (A) {
      if (A.comm) this.commOn = sp;
      if (!A.foe) {
        A.setFace(d.f); A.gesture(d.g); A.talk(true);
        // 誰に話しているか：指定がなければ直前の話し手、アステルなら相手役
        const to = d.to || (this.last && this.last !== sp && this.actors[this.last] ? this.last : sp === HERO ? (this.host || this.party.find(a => a.key !== HERO)?.key) : HERO);
        this.addr = to;
        if (!(d.look && (d.look[sp] || d.look.all))) A.look = to && this.actors[to] ? to : null;
        // 話しかける相手の方へ体を向ける（向きの指定がある行は除く）
        if (to && this.actors[to] && !this.actors[to].comm && !(d.face && (d.face[sp] || d.face.all))) A.faceT = to;
      } else {
        // 敵がしゃべると吠えて光る。calm（戦わない場面）のときは光らず、口だけ動かす（userData.talk）
        A.m.group.userData.talk = 1;
        if (!A.m.group.userData.calm) { A.roar(); Object.values(this.actors).filter(a => a.foe && a.base === sp).forEach(a => a !== A && a.roar()); }
      }
      // 聞き手は話し手を見る
      for (const a of this.party) if (a !== A && !(d.look && (d.look[a.key] || d.look.all))) a.look = sp;
      if (A.comm) for (const a of this.party) if (!(d.look && d.look[a.key])) a.look = sp;
    }
    // 姿のない話し手（voices）：みんなは、その小物のほうを見る
    const vp = !A && (this.st.voices || {})[sp];
    if (vp) for (const a of this.party) if (!(d.look && (d.look[a.key] || d.look.all))) a.look = this.point(vp);
    // 通信が終わったらホログラムを消す
    if (this.commOn && this.commOn !== sp && !(A && A.comm)) { const c = this.actors[this.commOn]; if (c && this.sinceComm++ > 0) { c.want = 0; this.commOn = null; } }
    if (A && A.comm) this.sinceComm = 0;
    this.camFor(sp, A, d);
    this.last = sp;
  }
  lineDone() { this.stopTalk(); }
  // 歩いている人物がいるか（台本の waitMove で、着くまで次の行を待つ）。空中ブランコで跳んだり落ちたりしているあいだも
  walking() { return Object.values(this.actors).some(a => a.path && a.path.length) || !!(this.tz && this.tz.moving()); }
  stopTalk() { for (const a of Object.values(this.actors)) if (!a.foe) a.talk(false); else a.m.group.userData.talk = 0; }
  // カメラの選び方
  camFor(sp, A, d) {
    // keep：前の行のカメラのまま（切りかえは later の cam で）
    if (d.cam === 'keep') { this.lastShot = 'keep'; return; }
    // 演出がカメラを決めた行（しっぽをほどいて、もどっていく）
    if (this.skipCam) { this.skipCam = false; return; }
    if (d.cam) { this.shot(d.cam, { to: this.addr, drift: d.drift ?? 0.3, dur: d.dur || 5, close: d.close }); this.lastShot = d.cam; return; }
    // 姿のない話し手は、その小物を映す（shots に同じ名前の画があれば、その画）。続けて話すあいだは切りかえない
    if (!A && (this.st.voices || {})[sp]) { const v = this.st.voices[sp], k = (this.st.shots || {})[v] ? v : 'look:' + v; if (this.lastShot !== k) this.shot(k, { drift: 0.3, dur: 6 }); this.lastShot = k; return; }
    if (!A) { this.shot('wide', { drift: 0.5, dur: 7 }); this.lastShot = 'wide'; return; }
    // 登場しながら話す行は、歩いてくるところが映るよう引きの画にする
    if (d.enter) { this.shot('wide', { drift: 0.3, dur: 6 }); this.lastShot = 'wide'; return; }
    if (A.foe) { this.shot('foe:' + A.key, { drift: 0.2, dur: 4 }); this.lastShot = 'foe'; return; }
    // 横になっている子（寝袋で眠る・倒れて寝ころんでいるなど）は、寄りの画が地面すれすれになる（カメラが体に入る）ので引きで
    if (A.lie || A.fall) { this.shot('wide', { drift: 0.3, dur: 5 }); this.lastShot = 'wide'; return; }
    // 通信（ホログラム）は、アステルの肩越しに映す
    if (A.comm) { const L2 = this.party.find(a => a.visible()); if (this.lastShot !== 'sp:' + sp) { if (L2) this.single(L2, { dur: 6, drift: 0.15 }); else this.shot('wide', { dur: 6 }); } else { this.cam.p0 = this.camera.position.clone(); this.cam.l0 = this.lookNow.clone(); this.cam.t = 0; } this.lastShot = 'sp:' + sp; return; }
    const L = this.actors[this.addr];
    // 同じ話し手が続くときは切らずにゆっくり寄せる
    if (this.lastShot === 'sp:' + sp) { this.cam.p0 = this.camera.position.clone(); this.cam.l0 = this.lookNow.clone(); this.cam.t = 0; return; }
    // 肩越しは、話し手が聞き手の方を向いているときだけ（背中を映さない）
    const facing = L ? Math.cos(A.targetYaw(A.faceT) - Math.atan2(L.pos.x - A.pos.x, L.pos.z - A.pos.z)) : 0;
    if (L && !L.comm && !A.comm && !L.fall && L.visible() && facing > 0.5 && this.lineIdx % 3 !== 0) this.ots(L, A, { dur: 5 });   // 寝ころんでいる子の肩ごしにはしない
    else this.single(A, { to: this.addr, dur: 5 });
    this.lastShot = 'sp:' + sp;
  }
  choice() {
    const a = this.actors[HERO]; if (!a) return;
    a.setFace('neutral'); a.gesture('think');
    // shots に choice があれば、その画（右のまん中に出る選択肢に、顔がかくれないように）
    if ((this.st.shots || {}).choice) { this.shot('choice', { dur: 6, drift: 0.15 }); this.lastShot = 'choice'; return; }
    // 直前の話し手の肩越しに（ミケ自身が話したあとなら、ミケだけを映す。自分の肩越しにはできない）
    //   寝ころんでいる子の肩ごしにはしない
    const L = this.last !== HERO && this.actors[this.last] && !this.actors[this.last].fall && !this.actors[this.last].foe && !this.actors[this.last].comm ? this.actors[this.last] : null;
    if (L) this.ots(L, a, { dur: 6, drift: 0.15 }); else this.single(a, { close: true, dur: 6 });
    this.lastShot = 'choice';
  }
  give(k, d) {
    const a = this.actors[k]; if (!a) return;
    if (d) this.apply(d);
    a.setFace('serious'); a.gesture('nod');
    a.m.group.visible = true; a.alpha = 1;
    for (const p of this.party) if (p !== a) { p.look = k; if (p.key === HERO) { p.setFace('joy'); p.gesture('cheer'); } }
    if (d && d.look) this.apply({ look: d.look });
    this.shot((this.st.shots || {}).give ? 'give' : 'wide', { drift: 0.4, dur: 6 }); this.lastShot = 'wide';   // 仲間になる画：shots に give があれば、その画
  }
  // ---------- 行の演出 ----------
  apply(d) {
    // fresh：前の行の later の、まだ起きていない演出を捨てる（早く進めると、つぎの画に前の行の動きやカメラが割りこむため）
    if (d.fresh) this.timers.length = 0;
    const each = (o, fn) => { if (!o) return; for (const [k, val] of Object.entries(o)) (k === 'all' ? this.party : k === 'foes' ? Object.values(this.actors).filter(a => a.foe) : [this.actors[k]]).forEach(a => a && fn(a, val)); };
    // 周りの反応 r: { キャラ: '表情' | [表情, 身振り] }
    each(d.r, (a, v) => { const [f, g] = Array.isArray(v) ? v : [v]; a.setFace(f); if (g) a.gesture(g); });
    // 自分自身は見ない（all でまとめて指定したとき。頭の向きが決まらなくなる）
    each(d.look, (a, v) => { if (v === a.key) return; a.look = v === null ? null : this.point(v) && !this.actors[v] ? this.point(v) : v; });
    each(d.face, (a, v) => { a.faceT = typeof v === 'number' ? v : this.actors[v] ? v : Array.isArray(v) ? this.W(v[0], v[1]) : this.point(v); });
    each(d.stance, (a, v) => { a.setStance(v === 'ready' ? (CHAR_ACT[a.base] || {}).ready || 'ready' : v); if (v === 'ready' && !a.foe) a.showWeapon(true); });
    // put：その場へ一瞬で移す（画を切りかえるときに、道のりを飛ばす）。同じ演出に move があれば、その一点めのほうへ向けておく
    each(d.put, (a, v) => {
      a.place(this.W(v[0], v[1])); a.path = null;
      const m = d.move && d.move[a.key], q = m && (Array.isArray(m[0]) ? m[0] : m);
      if (q) { const w = this.W(q[0], q[1]); a.yaw = Math.atan2(w.x - a.pos.x, w.z - a.pos.z); }
    });
    each(d.move, (a, v) => { const pts = (Array.isArray(v[0]) ? v : [v]).map(p => this.W(p[0], p[1])); a.walkTo(pts, d.speed || 1.6); });
    each(d.hold, (a, v) => a.hold(v));
    each(d.arm, (a, v) => { a.arm = v; });
    each(d.ud, (a, v) => Object.assign(a.m.group.userData, v));
    each(d.weapon, (a, v) => { a.showWeapon(v); if (v) { this.fx.sprite(a.m.handPos(), (CHARS[a.key] || NPCS[a.key] || {}).color || ELEMENTS.physical.color, 1.0, 0.5); Sfx.zap(); } });
    each(d.meow, a => Sfx.meow(a.base));
    each(d.lift, (a, v) => { const y0 = a.lift; GFX.tween(0.5, e => { a.lift = lerp(y0, v, e); }); });
    const foeIn = d.enter ? [].concat(d.enter).map(k => this.enter(k, d.enterFx)).includes(true) : false;
    // 影の姿（shade）は、ゆっくり闇にとけるように消える
    if (d.exit) [].concat(d.exit).forEach(k => { const a = this.actors[k]; if (a) GFX.tween(a.shade ? 1.2 : 0.5, e => { a.alpha = 1 - e; if (a.shade) a.shade(1 - e); }).then(() => { a.m.group.visible = false; }); });
    if (d.defeat) [].concat(d.defeat).forEach(k => Object.values(this.actors).filter(a => a.base === k).forEach(a => { a.dead = 0.001; a.m.flash('#ffffff', 1.2); }));
    const played = Sfx.played;
    if (d.fx) [].concat(d.fx).forEach(f => { const i = f.indexOf(':'), n = i < 0 ? f : f.slice(0, i), arg = i < 0 ? undefined : f.slice(i + 1); const h = this.hooks[n]; if (h) h.call(this, arg); else if (n === 'glow') this.chestGlow(arg); });
    if (d.bgm) Music.play(d.bgm);
    if (d.tune) Music.once(d.tune);   // 登場人物の演奏など、一度だけ流す曲（そのあいだ BGM は小さく）
    if (d.roar) [].concat(d.roar).forEach(k => Object.values(this.actors).filter(a => a.base === k).forEach(a => a.roar()));
    if (d.shake) GFX.shake(d.shake);
    if (d.flash) GFX.flash(d.flash, 0.5, 0.6);
    if (d.sfx) [].concat(d.sfx).forEach(n => Sfx[n] && Sfx[n]());
    // 敵の登場の音は一行に一回（何匹いっしょに出ても重ねない）。その行の fx・sfx が音を鳴らしたら、そちらにまかせて鳴らさない
    if (foeIn && Sfx.played === played) Sfx.appearFoe();
    if (d.later) this.timers.push({ t: d.later[0], d: d.later[1] });
  }
  handOf(k) { const a = this.actors[k]; return a ? (a.item ? a.item.getWorldPosition(V3()) : a.m.handPos()) : this.point(k); }
  // 登場：敵は赤い閃光、それ以外は風を巻いて現れる（style 'quiet'：演出なしで姿だけ見せる。遠くから転がってくる岩など）
  //   同じ敵を何匹も並べたとき、e:敵 はみんなをいっしょに出す。一匹ずつ出すときは e:敵#0（一匹め）・e:敵#1 …と書く。倒れた敵は出さない
  //   音は鳴らさない。敵が演出つきで出たら true を返し、呼ぶ側が一行に一回だけ敵の登場の音を鳴らす
  //   仲間・村の人の登場は無音（歩いて入ってくることが多い）。叩いた音（hit・swing・enemy）にすると会話の中でうるさい
  enter(k, style) {
    const one = k.endsWith('#0') ? k.slice(0, -2) : null;
    const list = Object.values(this.actors).filter(a => (one ? a.key === one : a.key === k || a.base === k) && !(a.dead > 0));
    list.forEach((a, i) => {
      a.m.group.visible = true; a.alpha = 1;
      if (a.shade) GFX.tween(1.0, e => a.shade(e));   // 影の姿は、闇からにじみ出る
      if (a.still) { a.still = false; a.m.critter.setPose(POSES.ready); a.m.critter.face.shut = false; a.faceT = this.O.clone(); }   // 石像が目をさまして、一行のほうを向く
      if (style === 'quiet') return;
      const p = a.pos.clone(); p.y += 1 + a.lift;
      if (a.foe) { this.fx.pillar(a.pos, a.m.color || '#ff4d6d', { h: 4, r: 0.8, life: 0.6 }); this.p.burst(p, a.m.color || '#ff4d6d', 40, { speed: 4, life: 0.8 }); a.roar(); }
      else { const pp = a.pos.clone(); pp.y += 0.6 + a.lift; this.p.burst(pp, (CHARS[a.key] ? CHARS[a.key].color : '#ffffff'), 40, { speed: 3, life: 0.9, up: 0.5 }); }
    });
    if (style === 'quiet' || !list.some(a => a.foe)) return false;
    GFX.flash('#ff3040', 0.35, 0.4); return true;
  }
  // 胸の奥が熱を帯びる（星核と共鳴する光）
  chestGlow(k) {
    const a = this.actors[k]; if (!a) return;
    let t = 0; const col = this.glowCol || '#fff0a8';
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 1.2), blending: THREE.AdditiveBlending, depthWrite: false })); this.scene.add(sp);
    this.zoneTicks.push(dt => {
      if (t > 4) { sp.visible = false; return; }
      t += dt; const p = a.headPos(); p.y -= 0.3; p.addScaledVector(V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)), 0.2);
      sp.position.copy(p); sp.scale.setScalar(0.5 + Math.sin(t * 6) * 0.12); sp.material.opacity = Math.min(1, t * 2, (4 - t) * 1.5);
      if (Math.random() < 0.5) this.p.emit(p, V3((Math.random() - 0.5) * 0.6, 0.6 + Math.random(), (Math.random() - 0.5) * 0.6), hdr(col, 2), { life: 0.8, size: 0.05 });
    });
  }
  // 区画の出入口（隔壁扉）を開ける
  openExit(key) {
    const ph = (this.exitsPhys || []).find(e => e.key === key); if (!ph) return;
    ph.locked = false; ph.want = 1;
    const line = THEMES[this.ch.bg].line;
    ph.g.traverse(o => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !o.material.map) o.material.color.copy(hdr(line, 2.4)); });
    Sfx.door(); Sfx.slam();
  }
  // ---------- しっぽをからめる（演出 tailWrap） ----------
  //   二本のしっぽを、ねじった縄のようにからめる。二匹のしっぽの根もとのあいだから、うしろへのびる軸のまわりを、
  //   二本が向かい合ってらせんに回る。それぞれのしっぽは、根もとからその軸の始まりへ曲がってわたり、らせんに入る
  //   からめているあいだは、節のしっぽをかくして、なめらかな筒（tieTube）を出す（節のままだと、らせんがかくかくに折れる）。
  //   筒は、ふだんのしっぽの線から、からめた形へ、少しずつ形を変える
  tieTails(dt) {
    const T = this.tie, { A, B } = T, C = TIE;
    // 着いたら、からめはじめる
    if (!T.go && !A.path) { T.go = true; if (T.want) this.tieShot(); }
    const want = T.go ? T.want : 0;
    T.k = clamp(T.k + Math.sign(want - T.k) * dt / (want ? C.dur[0] : C.dur[1]), 0, 1);
    // 寄っていく子（ミケ）のしっぽが先に、相手のほうへのびて、少しおくれて相手（タマ）のしっぽが巻きつきに行く
    //   （ほどくときは、その逆。相手のしっぽが先にはなれる）
    const part = (k0, k1) => Ease.inOut(clamp((T.k - k0) / (k1 - k0), 0, 1)), eA = part(0, 1 - C.lag), eB = part(C.lag, 1), on = T.k > 0;
    A.m.group.updateMatrixWorld(true); B.m.group.updateMatrixWorld(true);
    const rA = A.m.tail[0].getWorldPosition(V3()), rB = B.m.tail[0].getWorldPosition(V3());
    const up = V3(0, 1, 0), back = this.F.clone().negate(), u = V3().subVectors(rB, rA).setY(0).normalize();
    const D = up.clone().addScaledVector(back, C.lean).normalize(), w = V3().crossVectors(D, u).normalize();
    const S0 = rA.clone().add(rB).multiplyScalar(0.5).addScaledVector(back, C.back).addScaledVector(up, C.up), om = Math.PI * 2 / C.turn;
    const helix = (sx, ph) => S0.clone().addScaledVector(D, sx).addScaledVector(u, Math.cos(ph + om * sx) * C.r).addScaledVector(w, Math.sin(ph + om * sx) * C.r);
    for (const [a, r0, ph, key, e] of [[A, rA, Math.PI, 'ta', eA], [B, rB, 0, 'tb', eB]]) {
      const tail = a.m.tail, ws = tail[0].getWorldScale(V3()).y;
      tail.forEach(g => { if (g.children[0]) g.children[0].visible = !on; });
      if (!on) { if (T[key]) T[key].mesh.visible = false; continue; }
      const tube = T[key] || (T[key] = tieTube(tail[0].children[0], this.scene));
      tube.mesh.visible = true;
      // ふだんのしっぽ：節の根もとを結んだ線（先は、最後の節の先まで）
      const anim = tail.map(g => g.getWorldPosition(V3())); anim.push(tail[tail.length - 1].localToWorld(V3(0, C.seg, 0)));
      // からめた形：根もとから、らせんの始まりへわたる曲線（3 次ベジェ）と、らせん。長さ C.len で切る
      const h0 = helix(0, ph), tan = D.clone().addScaledVector(u, -Math.sin(ph) * C.r * om).addScaledVector(w, Math.cos(ph) * C.r * om).normalize();
      const c1 = r0.clone().addScaledVector(back, C.c1[0]).addScaledVector(up, C.c1[1]), c2 = h0.clone().addScaledVector(tan, -C.c2), wrap = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16, m = 1 - t; wrap.push(r0.clone().multiplyScalar(m * m * m).addScaledVector(c1, 3 * m * m * t).addScaledVector(c2, 3 * m * t * t).addScaledVector(h0, t * t * t)); }
      for (let i = 1, len = 0; len < C.len * ws && i < 400; i++) { const p = helix(i * 0.01, ph); len += p.distanceTo(wrap[wrap.length - 1]); wrap.push(p); }
      // 根もとは、体の中へ少しもぐらせる（筒の切り口を見せない）
      for (const L of [anim, wrap]) L.unshift(L[0].clone().addScaledVector(V3().subVectors(L[0], L[1]).normalize(), 0.03 * ws));
      const N = tube.N, P0 = new THREE.CatmullRomCurve3(anim).getSpacedPoints(N - 1), P1 = new THREE.CatmullRomCurve3(wrap).getSpacedPoints(N - 1);
      tube.set(P0.map((p, i) => p.lerp(P1[i], e)), 0.048 * ws);
    }
    if (!T.go || want || T.k > 0) return;
    // ほどけきったら、筒をしまって、もとの場所へ
    for (const key of ['ta', 'tb']) if (T[key]) T[key].dispose();
    this.tie = null; A.bodyLock = B.bodyLock = null; A.walkTo(this.tieRoute(A.pos, T.home), 1.4);
    this.tieBack = { A, li: T.liOff };
  }
  // となりへ行く道：まっすぐ行くと、あいだに立っている子をすりぬけるので、一行のうしろへ下がって回る
  tieRoute(from, to) { return [V3().lerpVectors(from, to, 0.5).addScaledVector(this.F, -0.7), to.clone()]; }
  // しっぽが映るよう、二匹のななめうしろ（寄っていく子の反対の、相手の側）から撮る。からめたしっぽが、寄っていく子の背中の前に映る
  //   （もう次の行へ進んでいたら撮らない）
  tieShot(bk = 1.9, sd = 1.4, y = 0.95) {
    const T = this.tie; if (this.lineIdx > T.li + 1) return;
    const mid = V3().addVectors(T.A.path ? T.A.path[T.A.path.length - 1] : T.A.pos, T.B.pos).multiplyScalar(0.5);
    const pos = mid.clone().addScaledVector(this.F, -bk).addScaledVector(this.R, -T.side * sd); pos.y += y;
    const look = mid.clone(); look.y += 0.45;
    this.cut(pos, look, { drift: 0.1, dur: 6 }); this.lastShot = 'tie';
  }
  // ---------- 毎フレーム ----------
  update(dt, t, rdt) {
    const d = Math.min(rdt, 0.05);
    this.clock += d;
    this.env.update(d, t);
    for (const f of this.zoneTicks) f(d, t);
    for (const f of this.emitters) f(d);
    for (let i = 0; i < this.timers.length; i++) {
      const tm = this.timers[i];
      if ((tm.t -= d) > 0) continue;
      this.timers.splice(i--, 1); this.apply(tm.d);
      if (tm.d.cam) { this.shot(tm.d.cam, { dur: tm.d.dur || 4, drift: 0.3, close: tm.d.close }); this.lastShot = tm.d.cam; }
    }
    for (const a of Object.values(this.actors)) a.update(d, t);
    if (this.tie) this.tieTails(d);
    // しっぽをほどいて、もとの場所へもどった子を映す（着いて、話し相手のほうへ向きなおってから）
    if (this.tieBack && !this.tieBack.A.path && (this.tieBack.t = (this.tieBack.t || 0) + d) > 0.7) { const b = this.tieBack; this.tieBack = null; if (this.lineIdx === b.li) { this.single(b.A, { dur: 5 }); this.lastShot = 'sp:' + b.A.key; } }
    // 自動扉は近くに誰かいれば開く
    if (this.arch) for (const D of this.arch.doors) {
      const near = Object.values(this.actors).some(a => a.visible() && Math.abs(a.pos.x - D.x) < D.w / 2 + 3 && Math.abs(a.pos.z - D.z) < D.d / 2 + 3 && Math.abs(a.pos.y - D.h) < 2);
      D.open += ((near ? 1 : 0) - D.open) * (1 - Math.exp(-9 * d));
      D.apply(D.open);
    }
    for (const ph of this.exitsPhys || []) {
      ph.open += ((ph.want || 0) - ph.open) * (1 - Math.exp(-(ph.cabin ? 7 : 1.2) * d));
      ph.apply(ph.open);
      if (ph.lamps) ph.lamps.forEach(l => { l.visible = !ph.locked || Math.sin(t * 5) > 0; });
    }
    // カメラ
    const c = this.cam;
    c.t = Math.min(c.dur, c.t + d);
    const e = Ease[c.ease || 'out'](c.t / c.dur);   // to のある画は、ゆっくり動きだして、ゆっくり止まる
    this.camera.position.lerpVectors(c.p0, c.p1, e);
    // 見る先が動く画（to）は、カメラから見た向きでまぜる。点のまま混ぜると、足もとの実から遠くの樹へ上げるとき、動きだしてすぐ樹のほうを向いてしまう
    let L = c.l1;
    if (c.l0.distanceToSquared(c.l1) > 1e-6) {
      const P = this.camera.position, a = V3().subVectors(c.l0, P), b = V3().subVectors(c.l1, P), na = a.length(), nb = b.length();
      L = P.clone().addScaledVector(a.normalize().lerp(b.normalize(), e).normalize(), na + (nb - na) * e);
    }
    this.lookNow.lerp(L, 1 - Math.exp(-10 * d));
    this.camera.lookAt(this.lookNow);
    const key = this.env.key;
    key.position.set(this.O.x + 6, this.O.y + 12, this.O.z + 8); key.target.position.copy(this.O);
    this.env.focus.copy(this.O);
    this.fx.update(d, this.camera);
    this.p.update(d);
  }
}
// ---------- 空中ブランコ（舞台の st.trapeze：{ bars: [[右, 前], ...], top: 支点の高さ, len: 綱の長さ }） ----------
//   支点からつるしたバーが、舞台の左右の向きにふり子のようにゆれる。台本の fx 'tz:命令,引数,…' で、役者を乗せて演じさせる
//   mount,役,バー[,hang|knees|sit[,秒]] … 床から跳びついて、バーにぶらさがる（knees：ひざをかけて、さかさまの受け手。sit：バーの上で丸くなる）
//   swing[,バー]                         … ゆれはじめる（となりのバーとは逆向きに。まん中で近づく）。バーを書けば、そのバーだけ
//   fly,跳ぶ役[,受ける役]                … つぎに相手へいちばん近づいたときに手をはなし、受ける役の手へ跳ぶ（受ける役がいなければ、そのまま落ちる）
//   drop,役[,下の役]                      … バーがいちばん下をすぎるときに手をはなして落ちる（その役の手にぶらさがっている役も、いっしょに）。下の役がいれば、その上に重なる
//   down                                  … みんなブランコから下りて、乗る前の場所へもどり、バーのゆれもおさまっていく
const TZ_HANG = 1.18, TZ_W = 2.42;   // ぶらさがった手から足までの長さ（m）、ゆれの速さ（ひとゆれ 2.6 秒）
class TrapezeRig {
  constructor(v, o) {
    this.v = v; this.len = o.len || 3.6; this.time = 0; this.riders = {};
    const th = v.st.face * Math.PI / 180, top = o.top || 8.2;
    this.yaw = Math.atan2(-v.F.x, -v.F.z);   // 乗った役は、一行（カメラ）のほうを向く
    this.bars = o.bars.map(([lx, lz], i) => {
      const piv = v.W(lx, lz, top), g = new THREE.Group(); g.position.copy(piv); g.rotation.y = -th; v.scene.add(g);
      const sw = new THREE.Group(); g.add(sw);
      const rope = toon('#ffd27a'), gold = toon('#e8b84a');
      for (const sz of [-0.8, 0.8]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, this.len, 6), rope); r.position.set(0, -this.len / 2, sz); sw.add(r); }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 10), gold); bar.rotation.x = Math.PI / 2; bar.position.y = -this.len; bar.castShadow = true; sw.add(bar);
      // 支点の金具と、天井へのびる吊り綱
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 1.9), gold); g.add(cap);
      for (const sz of [-0.9, 0.9]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4, 5), rope); c.position.set(0, 2, sz); g.add(c); }
      return { piv, sw, amp: 0, ampT: 0, ph: i % 2 ? Math.PI : 0, theta: 0 };
    });
    v.zoneTicks.push(dt => this.update(dt));
  }
  update(dt) {
    this.time += dt;
    for (const b of this.bars) { b.amp += Math.sign(b.ampT - b.amp) * Math.min(Math.abs(b.ampT - b.amp), dt * 0.45); b.theta = b.amp * Math.sin(TZ_W * this.time + b.ph); b.sw.rotation.z = b.theta; }
  }
  cmd(arg) { const [c, ...p] = String(arg).split(','); if (this[c]) this[c](...p); }
  moving() { return Object.values(this.riders).some(r => r.state !== 'ride' && r.state !== 'lie'); }
  // バーの位置と、綱の向き（支点から下へ）
  barAt(b) { const v = this.v, s = Math.sin(b.theta), c = Math.cos(b.theta); const d = v.R.clone().multiplyScalar(s).add(V3(0, -c, 0)); return { d, bar: b.piv.clone().addScaledVector(d, this.len) }; }
  // 乗っている役の足もとの位置と、体のかたむき（hang：手がバー。knees：さかさまで、足がバー。under：受ける役の手に、手でぶらさがる。sit：バーの上）
  seat(r) {
    if (r.mode === 'under') {
      const q = this.riders[r.on], { d, bar } = this.barAt(this.bars[q.bar]), hands = bar.clone().addScaledVector(d, TZ_HANG - 0.15);
      return { pos: hands.addScaledVector(d, TZ_HANG), roll: this.bars[q.bar].theta };
    }
    const b = this.bars[r.bar], { d, bar } = this.barAt(b);
    if (r.mode === 'knees') return { pos: bar.addScaledVector(d, -0.15), roll: b.theta + Math.PI };
    if (r.mode === 'sit') return { pos: bar.addScaledVector(d, -0.02), roll: b.theta };
    return { pos: bar.addScaledVector(d, TZ_HANG), roll: b.theta };
  }
  mount(key, bi, mode = 'hang', sec = 0.9) {
    const a = this.v.actors[key]; if (!a) return;
    if (!a.home) a.home = a.pos.clone();
    const old = this.riders[key], from = old ? old.p.clone() : a.pos.clone();
    const r = this.riders[key] = { a, bar: +bi, mode, state: 'jump', t: 0, dur: +sec, from, p: from.clone(), roll0: old ? old.roll || 0 : 0 };
    a.path = null; Sfx.swing();
    a.rig = (P, dt) => this.drive(r, P, dt);
  }
  swing(bi) { this.bars.forEach((b, i) => { if (bi == null || +bi === i) b.ampT = 0.72; }); }
  // 相手のバーへいちばん近づく時（fly）、いちばん下をすぎる時（drop）まで待つ
  nextPhase(b, target, period) { const cur = TZ_W * this.time + b.ph; let dt = ((target - cur) % period + period * 4) % period / TZ_W; if (dt < 0.3) dt += period / TZ_W; return this.time + dt; }
  fly(key, to) {
    const r = this.riders[key]; if (!r) return;
    const b = this.bars[r.bar], other = to && this.riders[to] ? this.bars[this.riders[to].bar] : this.bars.find(x => x !== b) || b;
    const s = Math.sign(V3().subVectors(other.piv, b.piv).dot(this.v.R)) || 1;
    Object.assign(r, { state: 'wait', release: this.nextPhase(b, s > 0 ? Math.PI / 2 : Math.PI * 1.5, Math.PI * 2), to: to && this.riders[to] ? to : null, s });
  }
  drop(key, onto) {
    const r = this.riders[key]; if (!r) return;
    Object.assign(r, { state: 'wait', release: this.nextPhase(this.bars[r.bar], 0, Math.PI), drop: true, onto: onto || null });
  }
  down() {
    for (const r of Object.values(this.riders)) Object.assign(r, { state: 'down', t: 0, dur: 0.9, from: r.p.clone(), roll0: r.roll || 0, lie0: r.lie || 0 });
    this.bars.forEach(b => { b.ampT = 0; });
  }
  // 落ちはじめる（手にぶらさがっている役も、いっしょに）
  fall(r, vx) {
    Object.assign(r, { state: 'fall', vel: this.v.R.clone().multiplyScalar(vx || 0), stack: 0 });
    // 手にぶらさがっていた役は、下にいるので先に着く。落としたほうは、その上に重なる
    for (const q of Object.values(this.riders)) if (q.mode === 'under' && q.on === r.a.key && q.state === 'ride') { Object.assign(q, { state: 'fall', vel: r.vel.clone(), onto: r.onto, stack: 0 }); r.stack = 1; }
  }
  drive(r, P, dt) {
    const a = r.a, g = a.m.group, v = this.v;
    let pos, roll;
    const pose = k => { const Q = POSES[k]; for (const key of POSE_KEYS) if (Q[key] != null) P[key] = Q[key]; };
    if (r.state === 'jump' || r.state === 'fly') {
      r.t += dt; const k = Math.min(1, r.t / r.dur), e = k * k * (3 - 2 * k), S = this.seat(r);
      pos = r.from.clone().lerp(S.pos, e); pos.y += Math.sin(k * Math.PI) * (r.state === 'fly' ? 0.7 : 1.2); roll = lerp(r.roll0, S.roll, e);
      if (k >= 1) { r.state = 'ride'; if (r.mode === 'under') { Sfx.tone(880, 0.12, 'triangle', 0.05); v.p.burst(pos.clone().add(V3(0, 1.1, 0)), '#ffe8a0', 16, { speed: 2, life: 0.5, size: 0.08 }); } }
    } else if (r.state === 'ride' || r.state === 'wait') {
      const S = this.seat(r); pos = S.pos; roll = S.roll;
      // 下で受ける役が、まだ歩いているあいだは、つぎにいちばん下をすぎるときまで待つ
      if (r.state === 'wait' && this.time >= r.release && r.drop && r.onto && v.actors[r.onto] && v.actors[r.onto].path) r.release = this.nextPhase(this.bars[r.bar], 0, Math.PI);
      if (r.state === 'wait' && this.time >= r.release) {
        if (r.drop) this.fall(r, 0);
        else if (r.to) Object.assign(r, { state: 'fly', t: 0, dur: 0.55, from: pos.clone(), roll0: roll, mode: 'under', on: r.to });
        else this.fall(r, r.s * 2.6);
        Sfx.swing();
      }
    } else if (r.state === 'fall') {
      r.vel.y -= 13 * dt; pos = r.p.clone().addScaledVector(r.vel, dt); roll = (r.roll || 0) * Math.exp(-4 * dt);
      const under = r.onto && v.actors[r.onto], land = under ? under.pos.y + 0.5 + (r.stack || 0) * 0.42 : v.gy(pos.x, pos.z);
      if (pos.y <= land) {
        pos.y = land; r.state = 'lie'; r.lie = (r.stack ? -1 : 1) * Math.PI / 2; r.landAt = pos.clone();
        Sfx.hit(); GFX.shake(0.25); v.p.burst(pos.clone().add(V3(0, 0.3, 0)), '#f4e8f0', 24, { speed: 2.5, up: 0.8, life: 0.7, size: 0.12 });
        if (under) { under.setStance('crouch'); under.setFace('pained'); }
      }
    } else if (r.state === 'lie') { pos = r.landAt; roll = 0; }
    else if (r.state === 'down') {
      r.t += dt; const k = Math.min(1, r.t / r.dur), e = k * k * (3 - 2 * k);
      pos = r.from.clone().lerp(a.home, e); pos.y += Math.sin(k * Math.PI) * 1.0; roll = lerp(r.roll0, 0, e); r.lie = lerp(r.lie0 || 0, 0, e);
      if (k >= 1) {
        a.rig = null; a.pos.copy(a.home); a.home = null; a.lie = 0; a.lift = 0; delete this.riders[a.key];
        for (const q of Object.values(v.actors)) if (q.stance === 'crouch' && !this.riders[q.key]) q.setStance((CHAR_ACT[q.base] || {}).stance || 'idle');
        return;
      }
    }
    r.roll = roll; r.p = pos.clone();
    if (r.state === 'lie') { g.position.copy(pos); g.rotation.set(0, this.yaw, r.lie); pose('hang'); return; }
    if (r.state === 'down') { g.position.copy(pos); g.rotation.set(0, this.yaw, roll + (r.lie || 0)); return; }
    g.position.copy(pos); g.rotation.set(0, this.yaw, roll);
    if (r.mode === 'sit' && r.state === 'ride') pose('sleep'); else pose(r.mode === 'knees' ? 'hangKnees' : 'hang');
  }
}

// 三色だんごの串（長さ 0.34。だんごは y が大きいほう）と、二本のせた皿。会話の舞台で、手に持つ・縁台に置く
function dangoStick() {
  const g = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), toon('#c89a5a')); g.add(st);
  ['#8ad06a', '#fff6e8', '#ffa8c4'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), toon(c)); m.position.y = -0.02 + i * 0.088; m.castShadow = true; g.add(m); });
  return g;
}
function dangoPlate() {
  const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.03, 24), toon('#5a86a8')); p.position.y = 0.015; p.castShadow = p.receiveShadow = true; g.add(p);
  for (const s of [-1, 1]) { const d = dangoStick(); d.rotation.x = Math.PI / 2; d.position.set(s * 0.065, 0.08, -0.03); g.add(d); }
  return g;
}

// ---------- 動く小道具（台本の fx 'item:名前,動き,引数…'。名前ごとに一つ。はじめて使うときに作る） ----------
//   futon（ふとん）：show,右,前（床に置く）／lift,役（頭の上にかかげる）／throw,役（放り投げて、その役の頭にばさっとかぶさる）／
//                    bed,役（その役が、ふとんの上にぴょんと移って、すわって眠る）／tug,役（その役のほうへ、ゆさゆさ引っぱられる）／
//                    back（眠っていた役は元の場所へ、かけぶとんは床へ）／hide
//   can（アルミ缶）：show,右,前（床に立てる）／stand,役（その役が、ぴょんと缶の上にのる）／crush（べこっとつぶれる）／
//                    slice（輪切りになって、ころころ並ぶ）／fish（魚が一ぴき、上にぽとっとのる）／reset（新しい缶。のっていた役は元の場所へ）／hide
//   dango（だんごの皿）：show,右,前,高さ（縁台などの上に置く）／hide
const STAGE_ITEMS = {
  dango(v) {
    const g = dangoPlate(); g.visible = false; v.scene.add(g);
    return { g, show(lx, lz, y = 0) { g.position.copy(v.W(+lx, +lz)); g.position.y += +y; g.visible = true; Sfx.tone(520, 0.08, 'sine', 0.04, -120); }, hide() { g.visible = false; } };
  },
  // 白い敷きぶとん・水色のまくら・ピンクのかけぶとん。かけぶとんは、ふっくら綿の入った一枚の布（格子の頂点）で、場面ごとに形を変える：
  //   床（頭の側を折り返して敷く）／寝床（すわって眠る子のひざにかかる）／かかげる（頭の上で、左右にたれる）／
  //   飛ぶ（ひろがって波打つ）／かぶさる（頭からすっぽり、顔がかくれるところまで。四すみが少し長くたれる）
  futon(v) {
    const g = new THREE.Group(); g.visible = false; v.scene.add(g);   // 床に置くひとそろい（敷きぶとんの長さが x。まくらは -x の端）
    const ML = 2.0, MW = 1.25, MH = 0.11;
    const mat = new THREE.Mesh(new THREEX.RoundedBoxGeometry(ML, MH, MW, 3, 0.045), toon('#fffaf2')); mat.position.y = MH / 2; mat.castShadow = mat.receiveShadow = true; g.add(mat);
    const pil = new THREE.Mesh(new THREEX.RoundedBoxGeometry(0.34, 0.15, 0.62, 3, 0.07), toon('#a8d8f0')); pil.position.set(-ML / 2 + 0.25, MH + 0.07, 0); pil.castShadow = true; g.add(pil);
    // かけぶとん：長さ L（x）・幅 W（z）。中面 M を姿勢ごとに決め、その法線の向きに、綿の厚みの半分ずつ表と裏をふくらませる
    const L = 1.7, W = 1.5, T = 0.13, NU = 30, NV = 26, N = (NU + 1) * (NV + 1);
    const CX = new Float32Array(N), CZ = new Float32Array(N), TH = new Float32Array(N);
    const near = (x, ss) => Math.min(...ss.map(s => Math.abs(x - s)));
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const k = j * (NU + 1) + i, cx = (i / NU - 0.5) * L, cz = (j / NV - 0.5) * W; CX[k] = cx; CZ[k] = cz;
      // ふちへ向かって薄く、とじ糸（縦に 3 本・横に 2 本）のところでへこむ
      const de = Math.min(L / 2 - Math.abs(cx), W / 2 - Math.abs(cz)), st = Math.min(near(cx, [-L / 4, 0, L / 4]), near(cz, [-W / 6, W / 6]));
      TH[k] = T * Math.sqrt(Math.min(1, de / 0.09)) * (1 - 0.45 * Math.exp(-((st / 0.035) ** 2)));
    }
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), uv = new Float32Array(N * 4), idx = [];
    for (let k = 0; k < N; k++) { const u = (CX[k] / L + 0.5), w = (CZ[k] / W + 0.5); uv.set([u, w], k * 2); uv.set([u, w], (N + k) * 2); }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const nTop = idx.length; for (let n = 0; n < nTop; n += 3) idx.push(N + idx[n], N + idx[n + 2], N + idx[n + 1]);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    geo.addGroup(0, nTop, 0); geo.addGroup(nTop, nTop, 1);
    // 表の柄：ピンクに白い小花、とじ糸の点線、白いふち
    const tex = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 452; const x = c.getContext('2d');
      x.fillStyle = '#ff9ab8'; x.fillRect(0, 0, 512, 452);
      let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 7; gx++) {
        const px = (gx + 0.5 + (gy % 2) * 0.5) * 512 / 7 + (rnd() - 0.5) * 18, py = (gy + 0.5) * 452 / 6 + (rnd() - 0.5) * 18, r = 9 + rnd() * 4, a0 = rnd() * 6;
        x.fillStyle = '#fff6fa'; for (let p = 0; p < 5; p++) { x.beginPath(); x.arc(px + Math.cos(a0 + p * 1.2566) * r * 0.62, py + Math.sin(a0 + p * 1.2566) * r * 0.62, r * 0.5, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#ffd27a'; x.beginPath(); x.arc(px, py, r * 0.3, 0, Math.PI * 2); x.fill();
      }
      x.strokeStyle = '#e8709a'; x.lineWidth = 3; x.setLineDash([10, 8]); x.beginPath();
      for (const u of [0.25, 0.5, 0.75]) { x.moveTo(u * 512, 0); x.lineTo(u * 512, 452); }
      for (const w of [1 / 3, 2 / 3]) { x.moveTo(0, w * 452); x.lineTo(512, w * 452); }
      x.stroke(); x.setLineDash([]); x.strokeStyle = '#fff4f0'; x.lineWidth = 16; x.strokeRect(0, 0, 512, 452);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const qm = new THREE.Mesh(geo, [toon('#ffffff', { map: tex }), toon('#ffe4ec')]); qm.castShadow = true; qm.receiveShadow = true;
    const q = new THREE.Group(); q.add(qm); g.add(q);
    const M = new Float32Array(N * 3), F = new Float32Array(N * 3), G = new Float32Array(N * 3), o = V3();
    let thk = 1;
    const build = () => {
      const S = NU + 1;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const k = j * S + i, a = (j * S + Math.min(NU, i + 1)) * 3, b = (j * S + Math.max(0, i - 1)) * 3, c = (Math.min(NV, j + 1) * S + i) * 3, d = (Math.max(0, j - 1) * S + i) * 3;
        const ax = M[a] - M[b], ay = M[a + 1] - M[b + 1], az = M[a + 2] - M[b + 2], bx = M[c] - M[d], by = M[c + 1] - M[d + 1], bz = M[c + 2] - M[d + 2];
        let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const nl = Math.hypot(nx, ny, nz) || 1, h = TH[k] * thk / 2 / nl; nx *= h; ny *= h; nz *= h;
        pos[k * 3] = M[k * 3] + nx; pos[k * 3 + 1] = M[k * 3 + 1] + ny; pos[k * 3 + 2] = M[k * 3 + 2] + nz;
        pos[(N + k) * 3] = M[k * 3] - nx; pos[(N + k) * 3 + 1] = M[k * 3 + 1] - ny; pos[(N + k) * 3 + 2] = M[k * 3 + 2] - nz;
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    const fill = (fn, A, e) => { for (let k = 0; k < N; k++) { fn(CX[k], CZ[k], o, e); A[k * 3] = o.x; A[k * 3 + 1] = o.y; A[k * 3 + 2] = o.z; } };
    // 形を変える：fn(cx, cz, out, e) の形へ、dur 秒で。each(e) で、置き場所も同時に動かす。あとから始めた形がえが勝つ
    let tok = 0;
    const shape = fn => { tok++; fill(fn, M, 1); build(); };
    const morph = (dur, fn, ease, each) => {
      const my = ++tok; F.set(M);
      return GFX.tween(dur, e => { if (my !== tok) return; fill(fn, G, e); for (let n = 0; n < N * 3; n++) M[n] = F[n] + (G[n] - F[n]) * e; if (each) each(e); build(); }, ease);
    };
    // ふちからはみ出したぶん e が、丸くまわって下へたれ、床についたら床にそってひろがる：[外へ, 下へ]
    const over = (e, H) => { const R = 0.05, a = R * Math.PI / 2; let out, drop; if (e <= 0) return [e, 0]; if (e < a) { out = R * Math.sin(e / R); drop = R * (1 - Math.cos(e / R)); } else { out = R; drop = R + e - a; } if (drop > H) { out += drop - H; drop = H; } return [out, drop]; };
    const onBed = (x, z, y) => {
      let dx = 0, dz = 0; if (x > ML / 2) { const [ou, dr] = over(x - ML / 2, MH); x = ML / 2 + ou; dx = dr; }
      if (Math.abs(z) > MW / 2) { const [ou, dr] = over(Math.abs(z) - MW / 2, MH); z = Math.sign(z) * (MW / 2 + ou); dz = dr; }
      return o.set(x, Math.max(0.05, y - dx - dz), z);
    };
    const BY = MH + 0.05, FOLD = -0.55, FR = 0.07, SX = -0.36;
    const POSE = {
      // 床：足の側へずらして敷き、頭の側を、くるっと折り返す
      floor(cx, cz) {
        let x = 0.3 + cx, y = BY;
        if (cx < FOLD) { const s = FOLD - cx, a = Math.PI * FR, xf = 0.3 + FOLD; if (s < a) { x = xf - FR * Math.sin(s / FR); y += FR * (1 - Math.cos(s / FR)); } else { x = xf + s - a; y += 2 * FR; } }
        return onBed(x, cz, y);
      },
      // 寝床：まくらの前にすわって眠る子（x = SX）の、おなかまで引き上げて、ひざの上でこんもり
      bed(cx, cz) {
        const x = cx + 0.45 + SX + 0.42, r2 = ((x - SX) / 0.55) ** 2 + (cz / 0.5) ** 2;
        return onBed(x, cz, BY + (r2 < 1 ? 0.32 * (1 - r2) ** 2 : 0));
      },
      // かかげる：くるくる巻いて、丸太のように頭の上にかつぐ（巻きの軸は左右。柄の面が外に出る）
      held(cx, cz) {
        const sp = L / 2 + cx, P = T, r0 = 0.05, th = (-r0 + Math.sqrt(r0 * r0 + P * sp / Math.PI)) / (P / (2 * Math.PI)), r = r0 + P * th / (2 * Math.PI);
        return o.set(cz * 0.95, r * Math.sin(th), r * Math.cos(th));
      },
      // 飛ぶ：ひろがって、ふちが風であおられる
      fly(cx, cz, out, e) { const r2 = (cx / (L / 2)) ** 2 + (cz / (W / 2)) ** 2; return o.set(cx * 0.95, r2 * (0.22 + Math.sin(cx * 5 + e * 14) * 0.06) + Math.sin(cz * 6 - e * 10) * 0.03, cz * 0.95); },
      // かぶさる：頭（帽子もふくめて）のまるい山にそって、肩から下は、すそが少しひろがってたれる（D は頭の大きさ。throw で測る）
      drape(cx, cz) {
        const d = Math.hypot(cx, cz), ang = Math.atan2(cz, cx), c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
        const dE = Math.min(c > 1e-4 ? L / 2 / c : 1e9, sn > 1e-4 ? W / 2 / sn : 1e9);
        const s = d / dE * (D.arc + D.yS - D.yH + 0.55 * (dE - W / 2));   // ふちはどこも顔の下まで、すみはもう少し長く
        let r, y;
        if (s < D.arc) { const p = s / D.arc * Math.PI / 2; r = D.R * Math.sin(p); y = D.yS + (D.yT - D.yS) * Math.cos(p); }
        else { const h = s - D.arc; r = D.R + 0.06 * h + Math.sin(ang * 6) * 0.045 * Math.min(1, h * 3); y = D.yS - h; }
        if (y < D.yF) { r += D.yF - y; y = D.yF; }
        return o.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      },
    };
    let D = null;
    const IDQ = new THREE.Quaternion();
    // かけぶとんを、ひとそろいの上（床の形）へもどす
    const home = () => { g.add(q); q.position.set(0, 0, 0); q.quaternion.identity(); q.scale.set(1, 1, 1); q.visible = true; thk = 1; shape(POSE.floor); };
    home();
    const it = { g, home: null,
      put(p, yaw = 0) { v.scene.attach(g); g.position.copy(p); g.rotation.set(0, yaw, 0); g.visible = true; home(); },
      show(lx, lz) { it.home = v.W(+lx, +lz); it.put(it.home, Math.PI / 2 - v.st.face * Math.PI / 180); Sfx.fluff(); },
      // もとどおり：眠っていた子は元の場所へぴょんともどり、かけぶとんは床の形へ
      back() {
        const a = it.sleeper; if (a) {
          it.sleeper = null; a.faceLock = null; const p0 = a.pos.clone(), to = it.from;
          GFX.tween(0.45, e => { a.pos.lerpVectors(p0, to, e); a.lift = MH * (1 - e) + Math.sin(e * Math.PI) * 0.4; }).then(() => { a.lift = 0; });
        }
        if (q.parent !== g || !g.visible) { if (it.home) it.put(it.home, Math.PI / 2 - v.st.face * Math.PI / 180); return; }
        const p0 = q.position.clone(); morph(0.4, POSE.floor, Ease.inOut, e => { q.position.lerpVectors(p0, V3(), e); });
      },
      hide() { home(); g.visible = false; },
      // 頭の上にかかげる（床から、ふわっと持ち上がって、たれる）
      lift(k) {
        const a = v.actors[k]; if (!a) return; g.visible = true; q.visible = true;
        const grp = a.m.group, sc = grp.scale.y || 1; grp.updateWorldMatrix(true, true);
        const top = (new THREE.Box3().setFromObject(a.m.headPivot).max.y - grp.getWorldPosition(V3()).y) / sc;
        grp.attach(q); const p0 = q.position.clone(), q0 = q.quaternion.clone(), to = V3(0, top + 0.18, 0);
        Sfx.fluff(); morph(0.45, POSE.held, Ease.inOut, e => { q.position.lerpVectors(p0, to, e); q.position.y += Math.sin(e * Math.PI) * 0.3; q.quaternion.slerpQuaternions(q0, IDQ, e); thk = 1 - 0.1 * e; });
      },
      // 放り投げる：ひろがってくるくる宙を舞い、その役の頭に、ばさっとかぶさる
      throw(k) {
        const a = v.actors[k]; if (!a) return; q.visible = true;
        const P = a.m.headPivot; P.updateWorldMatrix(true, true);
        const pw = P.getWorldPosition(V3()), box = new THREE.Box3().setFromObject(P), sz = box.getSize(V3()), ps = P.getWorldScale(V3()).y || 1;
        // 頭の山の大きさ（頭の付け根からの高さ。傾きは見ない）：てっぺん・肩・すそ・床
        const yT = (box.max.y - pw.y) / ps + 0.04, R = Math.min(sz.x, sz.z) / 2 / ps + 0.07, yS = yT - 0.6 * sz.y / ps, b = yT - yS;
        D = { yT, R, yS, yH: Math.min(yS, (box.min.y - pw.y) / ps + 0.12), yF: (0.04 - pw.y) / ps, arc: Math.PI / 4 * (3 * (R + b) - Math.sqrt((3 * R + b) * (R + 3 * b))) };
        v.scene.attach(q); const from = q.position.clone(), q0 = q.quaternion.clone(), to = V3(pw.x, box.max.y + 0.3, pw.z), qEnd = P.getWorldQuaternion(new THREE.Quaternion());
        const spin = new THREE.Quaternion(), tilt = new THREE.Quaternion(), Y = V3(0, 1, 0), X = V3(1, 0, 0);
        Sfx.swing();
        morph(0.75, POSE.fly, Ease.linear, e => {
          q.position.lerpVectors(from, to, e); q.position.y += Math.sin(e * Math.PI) * 1.6;
          spin.setFromAxisAngle(Y, e * Math.PI * 2); tilt.setFromAxisAngle(X, Math.sin(e * Math.PI * 2) * 0.5);
          q.quaternion.slerpQuaternions(q0, qEnd, e).premultiply(spin).multiply(tilt);
        }).then(() => {
          if (q.parent !== v.scene) return;   // 飛んでいるあいだに、もどされた・しまわれた
          P.attach(q); const p1 = q.position.clone(), q1 = q.quaternion.clone(), t0 = thk;
          Sfx.fluff();
          morph(0.35, POSE.drape, Ease.out, e => {
            q.position.lerpVectors(p1, V3(), e); q.quaternion.slerpQuaternions(q1, IDQ, e); thk = t0 + (0.7 - t0) * e;
            const w = Math.sin(e * Math.PI); q.scale.set(1 + w * 0.12, 1 - w * 0.18, 1 + w * 0.12);
          });
        });
      },
      // その役が、ぴょんとふとんの上（まくらの前）へ移って、足の側を向いてすわり、かけぶとんがひざにかかる
      bed(k) {
        const a = v.actors[k]; if (!a || !g.visible) return; if (it.sleeper) return;
        if (q.parent !== g) home();
        const yaw = g.rotation.y + Math.PI / 2, to = g.localToWorld(V3(SX, 0, 0)), p0 = a.pos.clone(), y0 = a.yaw;
        it.sleeper = a; it.from = p0.clone(); a.path = null; a.faceLock = yaw; Sfx.swing();
        GFX.tween(0.5, e => { a.pos.lerpVectors(p0, to, e); a.lift = MH * e + Math.sin(e * Math.PI) * 0.5; a.yaw = lerpAngle(y0, yaw, e); }).then(() => { if (it.sleeper !== a || q.parent !== g) return; Sfx.fluff(); morph(0.5, POSE.bed, Ease.out); });
      },
      // ゆさゆさ：その役のほうへ引っぱられては、もどる（その役が歩いているあいだは、着くまで待つ）
      tug(k, n = 0) {
        const a = v.actors[k]; if (a && a.path && n < 40) { GFX.delay(0.1).then(() => it.tug(k, n + 1)); return; }
        const d = a ? g.worldToLocal(a.pos.clone()).setY(0).normalize() : V3(1, 0, 0), p0 = q.position.clone();
        GFX.tween(1.2, e => { q.position.copy(p0).addScaledVector(d, Math.abs(Math.sin(e * Math.PI * 5)) * 0.1 * (1 - e * 0.6)); }).then(() => { q.position.copy(p0); });
      },
    };
    return it;
  },
  can(v) {
    const g = new THREE.Group(); g.visible = false; v.scene.add(g);
    const body = new THREE.Group(); g.add(body);
    const metal = new THREE.MeshStandardMaterial({ color: '#d8dce4', metalness: 0.8, roughness: 0.3 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 18), metal); c.position.y = 0.16; c.castShadow = true; body.add(c);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.113, 0.113, 0.12, 18), toon('#e04a5a')); band.position.y = 0.16; body.add(band);
    const top = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 18), metal); top.rotation.x = Math.PI / 2; top.position.y = 0.32; body.add(top);
    const rings = [0, 1, 2, 3, 4].map(i => { const r = new THREE.Group(); const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.055, 18), i === 2 ? toon('#e04a5a') : metal); r.add(m1); r.visible = false; g.add(r); return r; });
    const fish = new THREE.Group(); fish.visible = false; g.add(fish);
    { const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon('#8ab8d8')); f.scale.set(0.6, 0.55, 2.0); fish.add(f); const t = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 3), toon('#6a98b8')); t.rotation.x = -Math.PI / 2; t.position.z = -0.24; t.scale.y = 0.35; fish.add(t); const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), toon('#2a1a2a')); e.position.set(0.05, 0.03, 0.12); fish.add(e); }
    const it = { g,
      show(lx, lz) { g.position.copy(v.W(+lx, +lz)); g.visible = true; it.reset(); },
      hide() { g.visible = false; if (it.on) it.off(); },
      reset() { body.visible = true; body.scale.set(1, 1, 1); rings.forEach(r => { r.visible = false; }); fish.visible = false; if (it.on) it.off(); },
      // のっている役を、のる前の場所へ
      off() { const a = it.on; it.on = null; const p0 = a.pos.clone(); GFX.tween(0.4, e => { a.pos.lerpVectors(p0, it.from, e); a.lift = Math.sin(e * Math.PI) * 0.4; }).then(() => { a.lift = 0; }); },
      stand(k) { const a = v.actors[k]; if (!a) return; it.on = a; it.from = a.pos.clone(); a.path = null; const p0 = a.pos.clone(), to = g.position.clone(); Sfx.swing(); GFX.tween(0.5, e => { a.pos.lerpVectors(p0, to, e); a.lift = 0.32 * e + Math.sin(e * Math.PI) * 0.5; }); },
      // べこっ：缶がつぶれて、のっていた子は、しりもちをつくように元の場所へぴょんとおりる（つぶれた缶が見えるように）
      crush() { Sfx.hit(); GFX.shake(0.12); GFX.tween(0.15, e => { body.scale.set(1 + e * 0.4, 1 - e * 0.8, 1 + e * 0.4); if (it.on) it.on.lift = 0.32 * (1 - e * 0.8); }).then(() => GFX.delay(0.35)).then(() => { if (it.on) it.off(); }); v.p.burst(g.position.clone().add(V3(0, 0.1, 0)), '#e8ecf4', 16, { speed: 2, up: 0.5, life: 0.5, size: 0.06 }); },
      slice() {
        body.visible = false; Sfx.zap(); v.fx.sprite(g.position.clone().add(V3(0, 0.2, 0)), '#ffffff', 1, 0.3);
        rings.forEach((r, i) => { r.visible = true; const to = v.R.clone().multiplyScalar((i - 2) * 0.26); GFX.tween(0.6, e => { r.position.set(to.x * e, lerp(0.03 + 0.06 * i, 0.11, e) + Math.sin(e * Math.PI) * 0.15, to.z * e); r.rotation.set(Math.PI / 2 * e, 0, 0); }); });   // 輪は、ころがるように立って並ぶ（立つと、半径ぶん浮く）
      },
      fish() { fish.visible = true; GFX.tween(0.6, e => { const b = e < 0.7 ? 1 - (e / 0.7) ** 2 : Math.sin((e - 0.7) / 0.3 * Math.PI) * 0.08; fish.position.set(0, 0.36 + 0.06 + b * 2.4, 0); fish.rotation.set(0, e * 3, 0); }).then(() => { Sfx.tone(320, 0.12, 'sine', 0.05, -80); }); },
    };
    return it;
  },
};

// ---------- 物語の出来事の演出（台本の fx: '名前:引数' で呼ぶ。this は StageView） ----------
const STAGE_FX = {
  // おなかが鳴る：'growl:クロ'。体がふるえる（音は鳴らさない）
  growl(arg) { const a = this.actors[arg]; if (!a) return; a.growlT = 1.5; },
  // 左手の食べ物を、がつがつ食べる：'munch:クロ'（1.3 秒。食べおわった姿は、行の later の hold で。音は鳴らさない）
  munch(arg) { const a = this.actors[arg]; if (!a) return; a.gesture('munch'); },
  // 口のはしから、よだれがたれる：'drool:ミケ'。'drool:ミケ,off' で、ふきとる
  drool(arg) {
    const [k, off] = String(arg).split(','), a = this.actors[k]; if (!a || !a.m.headPivot) return;
    if (off) { if (a.drool) { a.drool.removeFromParent(); a.drool = null; } return; }
    if (a.drool) return;
    const g = a.drool = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#8fd0ff', roughness: 0.08, metalness: 0, emissive: '#4aa4e8', emissiveIntensity: 0.35 });
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 1, 8).translate(0, -0.5, 0), m), bead = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), m);
    g.add(thread, bead); g.position.set(...DROOL); a.m.headPivot.add(g);
    let t = 0;
    this.zoneTicks.push(dt => { if (a.drool !== g) return; t += dt;   // のびて、玉がふくらみ、ゆっくり上下する
      const e = ease01(t / 0.9), L = 0.012 + 0.05 * e + Math.sin(t * 3.2) * 0.009 * e;
      thread.scale.set(e, L, e); bead.position.y = -L; bead.scale.setScalar(Math.max(0.01, e)); });
  },
  // 手に持った物を、ぽろっと落とす：'dropItem:ミケ'（足もとにころがって、そのまま残る）
  dropItem(arg) {
    const a = this.actors[arg], o = a && a.item; if (!o) return;
    this.scene.attach(o); a.item = null; a.hold(null);
    const p0 = o.position.clone(), q0 = o.quaternion.clone(), p1 = p0.clone().addScaledVector(V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)), 0.22); p1.y = this.gy(p1.x, p1.z) + 0.035;
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.yaw + 0.6, Math.PI / 2, 'YXZ'));
    let t = 0; this.zoneTicks.push(dt => { if (t >= 1) return; t = Math.min(1, t + dt / 0.55);
      const u = Math.min(1, t / 0.7), b = t > 0.7 ? Math.sin((t - 0.7) / 0.3 * Math.PI) * 0.05 : 0;   // 落ちて、一度だけ小さくはねる
      o.position.lerpVectors(p0, p1, u); o.position.y = lerp(p0.y, p1.y, u * u) + b; o.quaternion.slerpQuaternions(q0, q1, u); });
  },
  // 屋台の焼き魚を、一匹取る：'takeFish'（区画の flags に fishTheft がある舞台だけ。取った魚は、行の hold で手に持たせる）
  takeFish() { if (this.stolenFish) this.stolenFish.visible = false; },
  // 足音：'step'（一歩ずつ間をおいて歩く場面。土をふむ、小さな音）
  step() { Sfx.step(); },
  // しっぽをからめる：'tailWrap:ミケ,タマ' で、ミケがタマのとなりへ行って並び、二本のしっぽをねじった縄のようにからめる
  //   'tailWrap:off' で、ほどいて、もとの場所へもどる（からめていなければ何もしない）
  //   からめているあいだ、二匹は前を向いたまま（頭は話し手を見る）。行の cam: 'keep' と組み合わせると、からめるところをうしろから撮る
  tailWrap(arg) {
    // ほどく行は、もどっていくところが映るよう引きの画にする（その行のふだんのカメラは使わない。もどったら、その子を映す）
    if (arg === 'off') { if (!this.tie) return; this.tie.want = 0; this.tie.liOff = this.lineIdx; this.skipCam = true; this.shot('wide', { drift: 0.3, dur: 5 }); this.lastShot = 'wide'; return; }
    const [ka, kb] = (arg || '').split(','), A = this.actors[ka], B = this.actors[kb];
    if (!A || !B || !A.m.tail || !B.m.tail || this.tie) return;
    const side = Math.sign(V3().subVectors(A.pos, B.pos).dot(this.R)) || 1, to = B.pos.clone().addScaledVector(this.R, side * TIE.gap);
    A.bodyLock = B.bodyLock = Math.atan2(this.F.x, this.F.z);
    this.tie = { A, B, k: 0, want: 1, go: false, side, home: A.pos.clone(), li: this.lineIdx };
    A.walkTo(this.tieRoute(A.pos, to), 1.4);   // あいだに立っている子は、うしろを回ってよける
    this.tieShot(2.5, 1.7, 1.15);   // 歩いていくところも、同じ向きから少し引いて
  },
  // 流れ星が落ちる（夜の丘）
  meteor(arg) {
    // 一行の後ろから見て、左上の空の奥から飛んでくる（look: のカメラの画に、はじめから入るように）
    const to = this.point(arg || 'crater') || this.W(0, 10), from = to.clone().addScaledVector(this.R, -32).addScaledVector(this.F, 15).add(V3(0, 26, 0));
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#fff0c8', 5), blending: THREE.AdditiveBlending, depthWrite: false }));
    m.scale.setScalar(2.4);
    this.fx.add(m, 2.2, (k, o) => { const e = Ease.in(k); o.position.lerpVectors(from, to, e); for (let i = 0; i < 6; i++) this.p.emit(o.position, V3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)), hdr(Math.random() < 0.5 ? '#fff0c8' : '#8ad8ff', 3), { life: 1.2, size: 0.5 }); });
    // 着地は、玉と同じ時計（効果の時間は Game.speed をかけない）で。GFX.delay だと、速度 2 倍の設定のとき玉が空の途中で地面が光る
    GFX.tween(2.2, () => {}, Ease.linear, true).then(() => { GFX.flash('#ffffff', 0.9, 1.0); GFX.shake(0.5); Sfx.slam(); this.fx.ring(to, '#fff0c8', { r: 14, life: 1.2, width: 0.5 }); this.p.burst(to, '#fff0c8', 200, { speed: 12, up: 1, life: 1.6, size: 0.2 }); this.fx.pillar(to, '#fff0c8', { h: 30, r: 1.6, life: 1.4, k: 3 }); });
  },
  // 空から魚が降ってくる（シロの魔法の失敗）
  fishRain(arg) {
    const c = this.point(arg || HERO) || this.O.clone();
    for (let i = 0; i < 16; i++) GFX.delay(i * 0.08).then(() => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), toon(pick(['#8ab8d8', '#b8c8d8', '#ff9a7a']))); f.scale.set(0.5, 0.6, 2);
      const x = c.x + (Math.random() - 0.5) * 5, z = c.z + (Math.random() - 0.5) * 4; f.position.set(x, c.y + 6, z);
      const spin = Math.random() * 10;
      this.fx.add(f, 1.4, (k, o, dt) => { o.position.y = Math.max(this.O.y + 0.05, c.y + 6 - k * k * 14); o.rotation.x += spin * dt; if (o.position.y <= this.O.y + 0.06) o.rotation.set(0, spin, 0); });
    });
    Sfx.tone(600, 0.3, 'triangle', 0.05, -300);
  },
  // 魔法の閃光（シロ）
  spell(arg) {
    const a = this.actors[arg || 'shiro']; if (!a) return;
    const p = a.m.tipPos();
    this.fx.sprite(p, '#ffd23c', 2, 0.6, { k: 3 }); this.p.burst(p, '#ffd23c', 40, { speed: 4, life: 0.8 }); Sfx.zap();
  },
  // シロの毛が爆発する
  poof(arg) { const a = this.actors[arg || 'shiro']; if (!a) return; const h = a.headPos(); this.p.burst(h, '#ffffff', 60, { speed: 3, life: 0.8, size: 0.12 }); this.fx.sprite(h, '#ffffff', 1.4, 0.4); Sfx.noise(0.3, 0.2, 1200); a.m.headPivot.scale.setScalar(1.12); GFX.delay(2).then(() => a.m.headPivot.scale.setScalar(1)); },
  // 笑いがもどる（色とりどりの紙吹雪）
  laugh() { const c = this.O.clone().add(V3(0, 3, 0)); for (let i = 0; i < 6; i++) GFX.delay(i * 0.15).then(() => this.p.burst(c.clone().add(V3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6)), pick(['#ff6a8a', '#ffd27a', '#6ad8ff', '#8aff9a']), 50, { speed: 5, up: 1.2, life: 2, grav: 2, size: 0.1 })); Sfx.win(); },
  // きらきら（喜び・友情）
  // 笑顔の塔：むすっと幕が、ぷっと吹き出して、笑った顔になって巻き上がる（区画の seals の look: 'laugh'）
  curtain() { const o = (this.sealObjs || []).find(q => q.S.look === 'laugh' && !q.open); if (!o) return; o.open = true; GFX.shake(0.25); STAGE_FX.confetti.call(this, 'curtain'); },
  // 大きなびっくり箱が笑って「ばあっ！」と開く（jackPop）。わきへ跳びのく（jackHop）。しょんぼり顔でのぞいて、ひっこむ（jackPeek）。区画の rubble の look: 'jackbox'
  jackPop() { const o = (this.rubbleObjs || []).find(q => q.R.look === 'jackbox'); if (o && o.pop) o.pop(); },
  jackPeek() { const o = (this.rubbleObjs || []).find(q => q.R.look === 'jackbox'); if (o && o.peek) o.peek(); },
  jackHop() { const o = (this.rubbleObjs || []).find(q => q.R.look === 'jackbox'); if (o && o.hop) o.hop(); },
  // ピコッ！：ピコピコハンマーを持った役が、arg の子のところへ飛んでいって、頭をたたいて、元の場所へもどる
  piko(arg) {
    const a = Object.values(this.actors).find(q => q.hammer), b = this.actors[arg || HERO]; if (!a || !b || a.bonking) return;
    const pv = a.hammer, g = a.m.group, rest = pv.userData.rest, tilt = pv.userData.tilt, HIT = PIKO.hit;
    // ななめ前（右）から来て、ななめうしろ向きにたたく（正面から映しても、両方が見える）
    const f = this.R.clone().add(this.F).multiplyScalar(-1).normalize(), yawT = Math.atan2(f.x, f.z);
    // 振りおろした形（rotation.x = HIT、かたむきなし）で、たたく面のまん中が体の足もとからどこにあるかを測る
    //   ふわふわ浮く体は、上下のゆれのまん中で測り、たたくあいだは、ゆれのぶんを浮きの高さで打ち消す
    const inner = a.m.inner, mid = a.m.float ? 0.1 : inner.position.y, bob = () => mid - inner.position.y;
    const sp = g.position.clone(), sr = g.rotation.clone(), px = pv.rotation.x, pz = pv.rotation.z, iy = inner.position.y;
    g.position.set(0, 0, 0); g.rotation.set(0, yawT, 0); pv.rotation.set(HIT, 0, 0); inner.position.y = mid; g.updateMatrixWorld(true);
    const face = pv.userData.head.localToWorld(V3(0, PIKO.half + 0.03, 0));
    g.position.copy(sp); g.rotation.copy(sr); pv.rotation.set(px, 0, pz); inner.position.y = iy;
    // たたく面が、ちょうど頭のてっぺんにのる場所へ（足もとの高さの差は、浮いてうめる）
    const top = b.pos.clone(); top.y += b.m.height * 1.02;
    const to = top.clone().sub(face), lift = to.y - b.pos.y; to.y = b.pos.y;
    const home = a.pos.clone(), y0 = a.yaw, face0 = a.faceT;
    a.bonking = true; a.faceT = yawT;
    GFX.tween(0.45, e => { a.pos.lerpVectors(home, to, e); a.lift = (lift + bob()) * e; a.yaw = lerpAngle(y0, yawT, e); pv.rotation.x = lerp(rest, -0.7, e); pv.rotation.z = lerp(tilt, 0, e); }, Ease.inOut).then(() =>
      GFX.tween(0.14, e => { a.lift = lift + bob(); pv.rotation.x = lerp(-0.7, HIT, e * e); }).then(() => {
        Sfx.tone(1400, 0.06, 'square', 0.05); Sfx.tone(1900, 0.08, 'square', 0.04, 0, 0.05); STAGE_FX.poof.call(this, b.key); b.setFace('pained'); b.gesture('recoil');
        // ピコッ：頭がぺこっとつぶれて、はねかえる
        GFX.tween(0.4, e => { a.lift = lift + bob(); pv.userData.head.scale.set(1, 1 - Math.sin(Math.min(1, e / 0.6) * Math.PI) * 0.35, 1); pv.rotation.x = HIT - Math.sin(Math.min(1, e / 0.6) * Math.PI) * 0.25; }).then(() => GFX.tween(0.5, e => { a.pos.lerpVectors(to, home, e); a.lift = (lift + bob()) * (1 - e); pv.rotation.x = lerp(HIT, rest, e); pv.rotation.z = lerp(0, tilt, e); }, Ease.inOut).then(() => { a.bonking = false; a.faceT = face0; a.lift = 0; }));
      }));
  },
  // 踏みこんで斬る：strike:攻める役,受ける役[,defeat|knock]（敵も e: のまま書ける。fx の名前は最初の : で切る）
  //   攻める役は相手の手前まで踏みこみ、当たったら元の場所へ下がる。defeat：受けた敵は光の粒になって消える。knock：受けた役は、うしろへはじかれる（向きは変えない）
  strike(arg) {
    const [ka, kb, opt] = String(arg).split(','), a = this.actors[ka], b = this.actors[kb]; if (!a || !b || a.striking) return;
    const home = a.pos.clone(), dir = V3(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z), dist = dir.length(); if (dist < 0.01) return;
    dir.multiplyScalar(1 / dist);
    const reach = (a.m.radius || 0.4) + (b.m.radius || 0.4) + (a.foe ? 0.5 : 0.35), to = home.clone().addScaledVector(dir, Math.max(0, dist - reach));
    const yawT = Math.atan2(dir.x, dir.z), face0 = a.faceT;
    a.striking = true; a.faceT = b.pos.clone(); a.yaw = yawT;
    if (!a.foe) { a.setFace('angry'); a.gesture('slash'); } else a.roar();
    Sfx.swing();
    GFX.tween(0.26, e => { a.pos.lerpVectors(home, to, e); a.pos.y = this.gy(a.pos.x, a.pos.z); a.yaw = yawT; }, Ease.in).then(() => {
      // 当たり：斬撃の光・火花・白い光
      const c = b.pos.clone(); c.y += (b.m.height || 1) * 0.55;
      this.fx.slash(c, a.foe ? '#ff6a8a' : '#d8e8ff', { size: 2.4, cam: this.camera, angle: a.foe ? -0.5 : 0.4 });
      this.p.burst(c, a.foe ? '#ff8aa0' : '#ffffff', 26, { speed: 5, life: 0.5, size: 0.08 });
      b.m.flash(a.foe ? '#ff4d6d' : '#ffffff', 1); Sfx.hit(); GFX.shake(a.foe ? 0.45 : 0.18);
      if (!b.foe) { b.setFace('pained'); b.gesture('hurt'); }
      if (opt === 'defeat' && b.foe) b.dead = 0.001;
      if (opt === 'knock') { const b0 = b.pos.clone(), b1 = b0.clone().addScaledVector(dir, 1.0), y0 = b.yaw; GFX.tween(0.3, e => { b.pos.lerpVectors(b0, b1, e); b.pos.y = this.gy(b.pos.x, b.pos.z); b.yaw = y0; }, Ease.out); }
      GFX.delay(0.35).then(() => GFX.tween(0.4, e => { a.pos.lerpVectors(to, home, e); a.pos.y = this.gy(a.pos.x, a.pos.z); a.yaw = yawT; }, Ease.inOut).then(() => { a.striking = false; a.faceT = face0; }));
    });
  },
  // 光の波：wave:役（シロの魔法など）。その役から光の輪が広がり、輪にふれた敵が白く光る
  wave(arg) {
    const a = this.actors[arg || 'shiro']; if (!a) return;
    const c = a.pos.clone(); c.y += 0.3;
    STAGE_FX.spell.call(this, a.key);
    this.fx.ring(c, '#d8e8ff', { r: 7, life: 0.9, width: 0.45, k: 2.2 });
    GFX.delay(0.12).then(() => this.fx.ring(c.clone().add(V3(0, 0.6, 0)), '#fff4c8', { r: 5.5, life: 0.8, width: 0.25, k: 2 }));
    for (let i = 0; i < 70; i++) { const t = Math.random() * Math.PI * 2, s = 6 + Math.random() * 4; this.p.emit(c.clone(), V3(Math.cos(t) * s, 0.4 + Math.random() * 1.2, Math.sin(t) * s), hdr(pick(['#d8e8ff', '#fff4c8']), 2.6), { life: 0.8, size: 0.1, drag: 0.6 }); }
    for (const f of Object.values(this.actors)) if (f.foe && f.visible() && !(f.dead > 0)) { const d = Math.hypot(f.pos.x - c.x, f.pos.z - c.z); GFX.delay(d / 9).then(() => f.m.flash('#ffffff', 1)); }
    GFX.flash('#e8f0ff', 0.22, 0.4); Sfx.tone(880, 0.5, 'sine', 0.06, 440);
  },
  // 動く小道具：item:名前,動き,引数…（STAGE_ITEMS）
  item(arg) { const [name, act, ...p] = String(arg).split(','); const items = this.items || (this.items = {}); const it = items[name] || (STAGE_ITEMS[name] && (items[name] = STAGE_ITEMS[name](this))); if (it && it[act]) it[act](...p); },
  // ふわふわとのぼっていく：rise:役[,balloons]（敵は e: をはぶいて書ける。fx の引数は : で切れるため）。左右にゆれながら天井をすりぬけて、見えなくなる。
  //   ピコピコハンマーを持っていれば、振りながら。balloons：頭の上に風船を三つ持って
  rise(arg) {
    const [k, opt] = String(arg || '').split(','), a = this.actors[k] || this.actors['e:' + k]; if (!a || a.rising) return;
    a.rising = true;
    if (opt === 'balloons') {
      const cols = ['#ff6a8a', '#ffd27a', '#6ad8ff'], h = (a.m.height || 1.4) / (a.m.group.scale.x || 1);
      cols.forEach((c, i) => {
        const x = (i - 1) * 0.32, y = h + 0.9 + (i === 1 ? 0.2 : 0);
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), toon(c)); b.scale.y = 1.18; b.position.set(x, y, 0); a.m.group.add(b);
        const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, y - h + 0.2, 4), toon('#ffffff')); str.position.set(x / 2, (y + h - 0.2) / 2, 0); str.rotation.z = Math.atan2(x / 2, y - h + 0.2); a.m.group.add(str);
      });
    }
    const x0 = a.pos.clone(), l0 = a.lift, pv = a.hammer;
    Sfx.tone(523, 0.6, 'sine', 0.04, 260); Sfx.tone(784, 0.7, 'triangle', 0.03, 300, 0.2);
    GFX.tween(3.6, e => {
      a.lift = l0 + e * e * 9;
      a.pos.copy(x0).addScaledVector(this.R, Math.sin(e * Math.PI * 3) * 0.35 * (1 - e * 0.5));
      if (pv) pv.rotation.x = pv.userData.rest + Math.sin(e * Math.PI * 8) * 0.6;
      if (Math.random() < 0.3) this.p.emit(a.pos.clone().add(V3(0, a.lift + 0.4, 0)), V3((Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4), hdr(pick(['#ffe8a0', '#ffd8f4', '#d8d8ff']), 1.6), { life: 1.2, size: 0.08, drag: 0.4 });
    }).then(() => { a.m.group.visible = false; a.alpha = 0; });
  },
  // 空中ブランコ：tz:命令,引数…（TrapezeRig）
  tz(arg) { if (this.tz) this.tz.cmd(arg); },
  // 紙吹雪：arg の点（なければ舞台のまん中）の上から、色とりどりの紙が舞い落ちる
  confetti(arg) {
    const c = (this.point(arg) || this.O.clone().add(V3(0, 2, 0))).clone(), cols = ['#ff6a8a', '#ffd27a', '#6ad8ff', '#8aff9a', '#c88aff'];
    for (let i = 0; i < 5; i++) GFX.delay(i * 0.12).then(() => this.p.burst(c.clone().add(V3((Math.random() - 0.5) * 5, 1.5 + Math.random(), (Math.random() - 0.5) * 3)), pick(cols), 40, { speed: 4, up: 1.5, life: 2.2, grav: 1.5, size: 0.11 }));
    Sfx.laugh();
  },
  sparkle(arg) { const a = this.actors[arg]; const c = a ? a.headPos() : this.O.clone().add(V3(0, 1, 0)); this.p.burst(c, '#fff0a8', 30, { speed: 2, up: 1, life: 1.2, size: 0.08 }); this.fx.sprite(c, '#fff0a8', 1.2, 0.5); Sfx.tone(1200, 0.2, 'sine', 0.05); Sfx.tone(1600, 0.25, 'sine', 0.04, 0, 0.08); },
  // 手に持った灰色の葉が、一瞬だけ緑に光って、また灰色にもどる（タマが樹の葉を拾う、第七章のはじめ）
  leafGlow(arg) {
    const a = this.actors[arg || 'tama'], lf = a && a.item && a.item.userData.leaf; if (!lf) return;
    const c = lf.getWorldPosition(V3()), green = new THREE.Color('#6ad87a'), gray = lf.material.color.clone(), glow0 = lf.material.emissive.clone();
    GFX.tween(2.6, k => { const s = Math.sin(k * Math.PI); lf.material.emissive.copy(glow0).lerp(green, s * 0.8); lf.material.color.copy(gray).lerp(green, s * 0.6); });
    this.fx.sprite(c, '#9af0a0', 0.5, 1.8, { k: 1.6, grow: 1.3 });
    this.p.burst(c, '#c8ffc0', 14, { speed: 0.5, up: 0.7, life: 1.6, size: 0.04 });
    Sfx.tone(880, 0.5, 'sine', 0.035); Sfx.tone(1320, 0.6, 'sine', 0.025, 0, 0.15);
  },
  // 闇がせまる・晴れる
  darkness() { const U = GFX.grade.uniforms; GFX.tween(1.2, k => { U.tint.value.setRGB(1 - 0.45 * k, 1 - 0.5 * k, 1 - 0.3 * k); U.desat.value = 0.4 * k; }, Ease.out, true); Sfx.tone(60, 1.5, 'sawtooth', 0.08, 20); },
  dawn() { const U = GFX.grade.uniforms, r = U.tint.value.r, g = U.tint.value.g, b = U.tint.value.b, d0 = U.desat.value; GFX.tween(1.6, k => { U.tint.value.setRGB(lerp(r, 1, k), lerp(g, 1, k), lerp(b, 1, k)); U.desat.value = d0 * (1 - k); }, Ease.inOut, true); GFX.flash('#fff4d8', 0.5, 1.2); },
  // 影（コドク・過去の幻）がわき上がる
  shadow(arg) { const c = this.point(arg) || this.W(0, 6); for (let i = 0; i < 80; i++) this.p.emit(V3(c.x + (Math.random() - 0.5) * 4, this.O.y + Math.random() * 0.5, c.z + (Math.random() - 0.5) * 3), V3(0, 1 + Math.random() * 2, 0), hdr(Math.random() < 0.3 ? '#8a5aff' : '#2a1a4a', 2), { life: 1.8, size: 0.4, drag: 0.4 }); Sfx.tone(80, 1, 'sawtooth', 0.06, -30); },
  // 光が集まる（樹・仲間のつながり）
  light(arg) {
    const a = this.actors[arg];
    if (a && a.visible()) {
      // 役者を名指しすると、体の大きさに合わせて、まるごと光で包む（コドクのような大きな敵でも、頭の一点からにならない）
      const box = new THREE.Box3().setFromObject(a.m.group), c = box.getCenter(V3()), sz = box.getSize(V3()), r = Math.max(sz.x, sz.z) * 0.6, foot = V3(c.x, box.min.y, c.z);
      this.fx.pillar(foot, '#fff0a8', { h: 30, r, life: 3, k: 1.6 });
      this.fx.sprite(c, '#fff0a8', Math.max(sz.x, sz.y) * 1.5, 3, { k: 1.6, grow: 1.2 });
      this.fx.ring(foot.clone().setY(foot.y + 0.05), '#fff0a8', { r: r * 2.5, life: 1.6, width: 0.3 });
      for (let i = 0; i < 4; i++) GFX.delay(i * 0.35).then(() => this.fx.swirl(V3(c.x, box.min.y, c.z), '#fff0a8', { r: r * 0.95, life: 2.4, width: 0.08, speed: 4, y0: sz.y * 0.1, y1: sz.y * 0.9 }));
      for (let i = 0; i < 120; i++) GFX.delay(i * 0.025).then(() => this.p.emit(V3(lerp(box.min.x, box.max.x, Math.random()), lerp(box.min.y, box.max.y, Math.random()), lerp(box.min.z, box.max.z, Math.random())), V3(0, 1 + Math.random() * 2, 0), hdr('#fff0a8', 2.4), { life: 2, size: 0.14, drag: 0.4 }));
      GFX.tween(3, k => a.m.flash('#fff0a8', 1.4 * (1 - k)));   // 黒い体が、光にそまっていく
      GFX.flash('#fff8e0', 0.6, 1); Sfx.win(); return;
    }
    const c = this.point(arg) || this.O.clone().add(V3(0, 1, 0)); this.fx.pillar(c, '#fff0a8', { h: 30, r: 1.4, life: 2, k: 2 }); this.fx.ring(c, '#fff0a8', { r: 10, life: 1.6, width: 0.3 }); this.p.burst(c, '#fff0a8', 160, { speed: 8, life: 2, size: 0.12 }); GFX.flash('#fff8e0', 0.6, 1); Sfx.win(); },
  // 世界中の猫の光（第八章）
  voices() { const cols = ['#ffe08a', '#ff9ab8', '#8ad8ff', '#b8ff8a']; for (let i = 0; i < 60; i++) GFX.delay(i * 0.03).then(() => this.p.emit(this.O.clone().add(V3((Math.random() - 0.5) * 20, 10 + Math.random() * 6, (Math.random() - 0.5) * 20)), V3(0, -3, 0), hdr(pick(cols), 2.6), { life: 3, size: 0.16, drag: 0.3 })); Sfx.tone(880, 0.4, 'sine', 0.05); Sfx.tone(1320, 0.5, 'sine', 0.04, 0, 0.15); },
  // 遠くのにゃんだーの樹が光る（第八章の終わり。村から見上げる）
  treeShine() {
    const ft = this.env.farTree; if (!ft) return;
    const h0 = ft.halo.material.color.clone(), e0 = ft.leaf.emissive.clone(), glow = hdr('#fff4c8', 0.9), green = new THREE.Color('#5ad06a').multiplyScalar(0.22);
    GFX.tween(3, k => { ft.halo.material.color.copy(h0).lerp(glow, k); ft.halo.scale.setScalar(120 + k * 50); ft.leaf.emissive.copy(e0).lerp(green, k); }, Ease.out);
    ft.fruits.forEach((f, i) => { f.userData.s = 0; GFX.delay(0.6 + i * 0.12).then(() => GFX.tween(0.8, k => { f.userData.s = k; }, Ease.out)); });
    Sfx.tone(660, 0.6, 'sine', 0.05); Sfx.tone(990, 0.8, 'sine', 0.04, 0, 0.3); Sfx.win();
  },
  // 呼び声が根を伝って、世界じゅうへ広がる（第七章の終わり。タマの呼びかけ）
  rootcall(arg) {
    const c = this.point(arg || 'tama') || this.O.clone(), g = V3(c.x, this.O.y + 0.1, c.z), cols = ['#ffe08a', '#ff9ab8', '#8ad8ff', '#b8ff8a'];
    this.fx.pillar(g, '#fff0a8', { h: 6, r: 0.8, life: 1.2, k: 2 }); GFX.flash('#fff8e0', 0.4, 0.8);
    for (let w = 0; w < 3; w++) GFX.delay(w * 0.6).then(() => {
      this.fx.ring(g, '#fff0a8', { r: 26, life: 2.2, width: 0.25 });
      for (let i = 0; i < 48; i++) { const a = Math.random() * Math.PI * 2, s = 8 + Math.random() * 6; this.p.emit(g.clone().add(V3(0, 0.15, 0)), V3(Math.cos(a) * s, 0.2, Math.sin(a) * s), hdr(pick(cols), 2.6), { life: 2, size: 0.14, drag: 0.2 }); }
      Sfx.tone(660 + w * 220, 0.5, 'sine', 0.05);
    });
  },
  // 樹の心臓が、どくん、と大きく脈打つ（第七章、タマが樹に取りこまれかける前ぶれ）。光の輪が床を外へ広がる
  heartBeat() {
    const c = this.point('core') || this.W(0, 12, 4.6), floor = V3(c.x, this.O.y + 0.06, c.z);
    for (let i = 0; i < 2; i++) GFX.delay(i * 0.34).then(() => {
      this.fx.sprite(c, '#b8ff9a', 7 - i * 2, 0.9, { k: 2.4, grow: 1.4 });
      this.fx.ring(floor, '#b8ff9a', { r: 16 - i * 4, life: 1.3, width: 0.35, k: 2.2 });
      Sfx.tone(62, 0.32, 'sine', 0.12 - i * 0.04, -18);
    });
    this.p.burst(c, '#d8ffc0', 60, { speed: 5, life: 1.2, size: 0.1 });
    GFX.flash('#e0ffd0', 0.25, 0.6);
  },
  // 樹の心臓の光が、役を引きよせる（第七章、コドクに勝ったあと、タマが樹に取りこまれかける）
  //   treePull:役,in,前,高さ … 心臓から光の流れがのびて役をつつみ、役は浮いて、心臓のほうへ引きよせられる（前：舞台の前の位置まで。高さ：浮く高さ）
  //                            光の流れは、役から心臓へ、らせんの帯が流れこむ筒。役の体は光にそまり、体からはがれた光の粒が流れに乗って心臓へ吸われる。
  //                            心臓は明るくなり、鼓動のたびに、役がぐっと心臓のほうへ引かれる（区画の heartFx。樹の心臓の間のほかでは、自分で数える）
  //   treePull:役,slip,前     … ぐいっと、もう少し引かれる（つないだ手がはなれかける）
  //   treePull:役,back,前,高さ … 流れが逆になる。光は金色にかわって、心臓から役をこえて一行のほうへ流れ、役は押しもどされて、床の近く（高さ。ないときは床）まで下りる
  //   treePull:役,hold,手の役  … 手の役が、役の手をつかむ（つないだ手のあいだに、小さなあたたかい光をともす）
  //   treePull:役,drag,手の役  … 手の役まで、いっしょに心臓のほうへ引きずられる（はじめにぐいっと、あとはじわじわ。鼓動のたびにぐっと。足もとに土ぼこり）
  //   treePull:役,catch,支え役 … 支え役が自分から駆けてきて、手の役のうしろから肩をつかむ。着いたところで引きずられるのが止まる
  //   treePull:役,join,仲間    … 仲間が駆けてきて、手の役の右どなりから、浮いた役へ手をのばす（つかむのは、その仲間の hold で）
  //                            着いた子は、手の役といっしょに動く（back で、みんなそろって、もとの所へすべりもどる）
  //   treePull:役,off          … 光がおさまる（つないだ手の光も消える）。まだ浮いていたら、すとんと床へ下りる
  //   引かれているあいだ、役は一行のほうを向いたまま（話し手も見ない）。体の置き場所は、この演出が決める（S.base・S.lift に、鼓動の引きと浮きのゆれを足す）
  treePull(arg) {
    const [k, mode = 'in', z, h] = String(arg).split(','), a = this.actors[k]; if (!a) return;
    const core = this.point('core') || this.W(0, 12, 4.6);
    let S = this.pull;
    if (!S) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#b8ff9a', 1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      this.scene.add(sp);
      // 光の流れ：役（y=0）から心臓（y=1）へのびる筒。心臓に近いほど太い。らせんの帯が、uDir の向きへ流れる。uReach：心臓の側から、どこまでのびたか
      const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 40, true); geo.translate(0, 0.5, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uCol: { value: hdr('#b8ff9a', 1.3) }, uK: { value: 0 }, uT: { value: 0 }, uDir: { value: 1 }, uLen: { value: 8 }, uReach: { value: 0 }, uRa: { value: 0.5 }, uRb: { value: 1.5 }, uBeat: { value: 0 } },
        vertexShader: `uniform float uT, uDir, uLen, uRa, uRb; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() {
            vUv = uv; float s = position.y, a = uv.x * 6.2832;
            float r = mix(uRa, uRb, s * s) * (1.0 + 0.1 * sin(s * uLen * 1.6 - uT * 7.0 * uDir + a * 2.0));
            vec4 mv = modelViewMatrix * vec4(position.x * r, s, position.z * r, 1.0);
            vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform vec3 uCol; uniform float uK, uT, uDir, uLen, uReach, uBeat; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() {
            float face = pow(abs(dot(normalize(vN), normalize(vV))), 1.3);
            float sp = fract(vUv.y * uLen / 1.5 - uT * 1.8 * uDir + vUv.x * 2.0);
            float band = smoothstep(0.0, 0.18, sp) * (1.0 - smoothstep(0.3, 0.7, sp));
            float ends = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.72, 0.92, vUv.y));
            float reach = smoothstep(1.0 - uReach - 0.12, 1.0 - uReach, vUv.y);
            float k = uK * ends * reach * face * (0.16 + band * (0.75 + uBeat * 0.6));
            gl_FragColor = vec4(uCol, k);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const stream = new THREE.Mesh(geo, mat); stream.frustumCulled = false; stream.renderOrder = 2; stream.visible = false; this.scene.add(stream);
      S = this.pull = { a, dir: 0, k: 0, hk: 0, reach: 0, sp, stream, hold: {}, base: null, lift: 0, go: 0, beatT: 0, off: 0, drag: null, catch: {}, offGo: null };
      const cGreen = hdr('#b8ff9a', 1.3), cGold = hdr('#ffe6a0', 1.5), up = V3(0, 1, 0);
      this.zoneTicks.push((dt, t) => {
        S.k = lerp(S.k, S.dir ? 1 : 0, 1 - Math.exp(-3 * dt));
        S.hk = lerp(S.hk, S.dir > 0 ? 1 : S.dir < 0 ? 0.5 : 0, 1 - Math.exp(-2.5 * dt));
        S.reach = S.dir ? Math.min(1, S.reach + dt / 0.7) : S.reach;
        // 心臓の鼓動（樹の心臓の間なら、区画の鼓動にあわせる）。引かれているあいだ、心臓も明るくなる
        const H = this.heartFx; let beat;
        if (H) { H.pull = S.hk; beat = H.beat; } else { const q = (S.beatT += dt) % 1.9; beat = 0.65 * (Math.exp(-(((q - 0.06) / 0.07) ** 2)) + 0.55 * Math.exp(-(((q - 0.34) / 0.08) ** 2))); }
        const b = S.a;
        // 引きずられる（drag）：はじめの勢いがじわじわまで落ち、鼓動のたびにぐっと進む。S.off：みんながそろって前へずれた長さ
        const D = S.drag;
        if (D) {
          D.sp = 0;
          if (D.on) { D.v = lerp(D.v, 0.2, 1 - Math.exp(-1.2 * dt)); const v = D.v + beat * 0.5; S.off = Math.min(1.4, S.off + v * dt); D.sp = v; if (S.off >= 1.4) D.on = false; }
        }
        // 押しもどし（back）：みんないっしょに、もとの所へすべりもどる
        if (S.offGo) { const g = S.offGo; g.t = Math.min(1, g.t + dt / g.dur); S.off = lerp(g.from, g.to, Ease.inOut(g.t)); if (D) D.sp = Math.abs(g.from - g.to) / g.dur * 1.5 * Math.sin(g.t * Math.PI); if (g.t >= 1) S.offGo = null; }
        // 鼓動のたびに、ぐっと心臓のほうへ引かれる。浮いているあいだは、ゆっくり上下にゆれる
        const surge = S.dir > 0 ? beat * 0.2 * S.k : 0;
        if (S.base) {
          b.pos.copy(S.base).addScaledVector(this.F, S.off + surge); b.pos.y = this.gy(b.pos.x, b.pos.z);
          b.lift = S.lift + (S.lift > 0.05 ? Math.sin(t * 1.7) * 0.05 * S.k : 0);
        }
        if (D) {
          const h = this.actors[D.k];
          D.sk = lerp(D.sk, D.on ? 1 : 0, 1 - Math.exp(-6 * dt));   // 支えられたら、鼓動の引きは、なめらかに消える
          h.pos.copy(D.base).addScaledVector(this.F, S.off + surge * D.sk); h.pos.y = this.gy(h.pos.x, h.pos.z);
          // すべる足もとに、土ぼこりが立つ
          if (D.sp > 0.12) for (const c of [h, ...Object.values(S.catch).filter(c => c.at).map(c => c.a)]) for (let i = 0; i < 2; i++) if (Math.random() < dt * 22 * Math.min(1.5, D.sp)) {
            const p = c.pos.clone().addScaledVector(this.R, (Math.random() - 0.5) * 0.35).addScaledVector(this.F, (Math.random() - 0.3) * 0.3); p.y += 0.04;
            this.p.emit(p, V3((Math.random() - 0.5) * 0.5, 0.25 + Math.random() * 0.35, 0).addScaledVector(this.F, -0.3 - Math.random() * 0.4), hdr(pick(['#e8e0c8', '#d4c8a8', '#f4eedc']), 1.4), { life: 0.7 + Math.random() * 0.4, size: 0.09 + Math.random() * 0.07, drag: 1.5 });
          }
          // 駆けつける仲間：手の役の、決まったそばへ（手の役が動くので、毎フレーム行き先をかえる）。着いたら、いっしょに動く
          for (const c of Object.values(S.catch)) {
            const ca = c.a;
            if (c.at) { ca.pos.copy(c.base).addScaledVector(this.F, S.off); ca.pos.y = this.gy(ca.pos.x, ca.pos.z); continue; }
            if ((c.wait -= dt) > 0) continue;
            const want = h.pos.clone().addScaledVector(this.R, c.r).addScaledVector(this.F, c.f); want.y = this.gy(want.x, want.z);
            if (Math.hypot(want.x - ca.pos.x, want.z - ca.pos.z) > 0.1) { ca.path = [want]; ca.speed = c.speed; continue; }
            c.at = true; ca.path = null; c.base = ca.pos.clone().addScaledVector(this.F, -S.off);
            ca.setStance(c.stance); ca.faceT = b.key;
            if (c.stop) {
              // うしろから肩をつかんで、ふんばる。引きずられるのが止まる
              D.on = false; GFX.shake(0.15); Sfx.tone(150, 0.25, 'triangle', 0.06, -50);
              const p = h.pos.clone(); p.y += 0.05; this.p.burst(p, '#cfc4a8', 14, { speed: 1.2, up: 0.3, life: 0.6, size: 0.06 });
            }
          }
        }
        const c = b.pos.clone(); c.y += b.lift + b.headH * 0.55;
        sp.position.copy(c); sp.scale.setScalar((1.3 + Math.sin(t * 7) * 0.12 + beat * 0.3) * S.k + 0.01); sp.material.opacity = S.k * 0.4;
        // つないだ手：つかんでいる役の手と、役の手のあいだに光をともす（左右の手のうち、近いほう）
        const near = (q, to) => ['L', 'R'].map(s => q.m['arm' + s].grip.getWorldPosition(V3())).sort((p, r) => p.distanceTo(to) - r.distanceTo(to))[0];
        for (const [hk, hs] of Object.entries(S.hold)) {
          const ha = this.actors[hk]; if (!ha) continue;
          const hp = near(ha, c), tp = near(b, hp);
          hs.position.lerpVectors(hp, tp, 0.5); hs.scale.setScalar(0.34 + Math.sin(t * 9 + hk.length) * 0.05);
        }
        // 光の流れ：役の体の中ほどから、心臓の光の中まで
        const to = V3().subVectors(core, c), len = to.length(), dir = to.clone().multiplyScalar(1 / len), U = stream.material.uniforms;
        stream.visible = S.k > 0.01;
        stream.position.copy(c); stream.quaternion.setFromUnitVectors(up, dir); stream.scale.set(1, len, 1);
        U.uK.value = S.k; U.uT.value = t; U.uLen.value = len; U.uReach.value = S.reach; U.uBeat.value = S.dir > 0 ? beat : 0;
        U.uDir.value = lerp(U.uDir.value, S.dir < 0 ? -1 : 1, 1 - Math.exp(-4 * dt)); U.uCol.value.lerp(S.dir < 0 ? cGold : cGreen, 1 - Math.exp(-3 * dt));
        if (S.k < 0.05) return;
        // 役の体が光にそまる（引かれているあいだは若葉の色、押しもどされると金色）
        if (S.dir) b.m.flash(S.dir > 0 ? '#c8ffb0' : '#ffe8b0', S.k * (S.dir > 0 ? 0.32 + beat * 0.3 : 0.25));
        const jit = s => V3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.8, (Math.random() - 0.5) * s);
        const side = () => { const r = V3().crossVectors(dir, up).normalize(), u = V3().crossVectors(r, dir), a = Math.random() * Math.PI * 2; return r.multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); };
        const along = (s, rr) => c.clone().addScaledVector(dir, s * len).addScaledVector(side(), rr * (0.5 + s * s * 1.0));
        if (S.dir > 0 && S.reach > 0.9) {
          // 役の体からはがれた光の粒が、流れに乗って心臓へ吸われる
          for (let i = 0; i < 3; i++) if (Math.random() < dt * 16 * S.k) {
            const from = c.clone().add(jit(0.8)), life = 0.9 + Math.random() * 0.4, dest = along(0.35 + Math.random() * 0.2, Math.random() * 0.4);
            this.p.emit(from, dest.sub(from).multiplyScalar(1 / life), hdr(pick(['#d8ffc0', '#ffffff', '#b8ff9a']), 2.4), { life, size: 0.07 + Math.random() * 0.04, drag: 0 });
          }
        }
        // 流れの中を進む光の粒（引かれているあいだは心臓へ、押しもどされると心臓から一行のほうへ）
        for (let i = 0; i < 4; i++) if (Math.random() < dt * (S.dir > 0 ? 22 : 40) * S.k * S.reach) {
          const col = hdr(S.dir > 0 ? pick(['#b8ff9a', '#fff0a8', '#d8ffc0']) : pick(['#fff0a8', '#ffe0a0', '#ffffff']), 2.4), life = 0.8 + Math.random() * 0.4;
          if (S.dir > 0) {
            const s0 = 0.08 + Math.random() * 0.5, from = along(s0, 0.5 + Math.random() * 0.6), dest = along(Math.min(0.85, s0 + 0.45), Math.random() * 0.4);
            this.p.emit(from, dest.sub(from).multiplyScalar(1 / life), col, { life, size: 0.09 + Math.random() * 0.05, drag: 0 });
          } else {           // 心臓のほうから、役をこえて一行のほうへ（心臓は根にかこまれて見えないので、少し手前から）
            const from = V3().lerpVectors(core, c, 0.45).add(jit(1.6)), to = c.clone().addScaledVector(this.F, -3.5).add(jit(2.4)); to.y = Math.max(to.y, this.O.y + 0.3);
            this.p.emit(from, to.sub(from).multiplyScalar(1 / life), col, { life, size: 0.11, drag: 0 });
          }
        }
        // 役の体から、小さな光の粒が立ちのぼる
        if (Math.random() < dt * 14 * S.k) this.p.emit(c.clone().add(jit(0.7)), V3(0, 0.6 + Math.random() * 0.6, 0), hdr('#e8ffd8', 2), { life: 0.9, size: 0.05, drag: 0.5 });
      });
    }
    S.a = a;
    if (mode === 'hold') {
      if (!S.hold[z]) { const hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ffe8b0', 2.2), blending: THREE.AdditiveBlending, depthWrite: false })); this.scene.add(hs); S.hold[z] = hs; }
      Sfx.tone(880, 0.25, 'sine', 0.04); return;
    }
    if (mode === 'drag') {
      const h = this.actors[z]; if (!h) return;
      h.path = null; S.drag = { k: z, base: h.pos.clone().addScaledVector(this.F, -S.off), on: true, v: 0.8, sp: 0, sk: 1 };
      GFX.shake(0.25); Sfx.tone(120, 0.7, 'sawtooth', 0.05, -40);
      return;
    }
    if (mode === 'catch' || mode === 'join') {
      const c = this.actors[z]; if (!c || !S.drag) return;
      S.catch[z] = mode === 'catch' ? { a: c, r: 0, f: -0.5, speed: 2.9, wait: 0.7, stance: 'brace', stop: true } : { a: c, r: 0.85, f: 0.35, speed: 3.4, wait: 0.85, stance: 'reachR' };
      return;
    }
    if (mode === 'off') {
      S.dir = 0; a.faceLock = null; for (const hs of Object.values(S.hold)) hs.removeFromParent(); S.hold = {};
      // 引きずられていた子・駆けつけた子の置き場所を返す（すべりもどる途中なら、もどった先へ。歩きだした子はそのまま）
      const off = S.offGo ? S.offGo.to : S.off; S.offGo = null;
      if (S.drag) {
        const h = this.actors[S.drag.k], ms = [[h, S.drag.base], ...Object.values(S.catch).filter(c => c.at).map(c => [c.a, c.base])];
        for (const [m, base] of ms) if (m && !m.path) { m.pos.copy(base).addScaledVector(this.F, off); m.pos.y = this.gy(m.pos.x, m.pos.z); }
        S.drag = null; S.catch = {};
      }
      // 体の置き場所を役に返す（押しもどされきる前に進めたら、行き先まで急いで運んで、床へ下ろす）
      if (S.base) {
        S.go++; const from = a.pos.clone(), to = (S.to || S.base).clone().addScaledVector(this.F, off), l = S.lift; S.base = null; S.off = 0;
        if (from.distanceTo(to) > 0.01 || l > 0.01) GFX.tween(0.3, e => { a.pos.lerpVectors(from, to, Ease.out(e)); a.pos.y = this.gy(a.pos.x, a.pos.z); a.lift = l * (1 - e * e); }).then(() => {
          if (l < 0.05) return;
          const foot = V3(a.pos.x, a.pos.y + 0.05, a.pos.z);   // 下りたところに、光の粒が小さく舞う
          this.p.burst(foot, '#fff0c8', 18, { speed: 1.4, up: 0.4, life: 0.6, size: 0.05 }); this.fx.ring(foot, '#fff0c8', { r: 0.7, life: 0.5, width: 0.08, k: 1.6 });
          Sfx.tone(330, 0.18, 'sine', 0.05, -80);
        });
        else { a.pos.copy(to); a.pos.y = this.gy(a.pos.x, a.pos.z); a.lift = 0; }
      }
      return;
    }
    // 役は一行のほうを向いたまま、前（心臓の方向）へ流される
    a.faceLock = Math.atan2(-this.F.x, -this.F.z);
    if (!S.base) { a.path = null; S.base = a.pos.clone(); S.lift = a.lift; }
    const lx = V3().subVectors(S.base, this.O).dot(this.R), p0 = S.base.clone(), l0 = S.lift;
    const go = (to, lift, dur, ease, wait = 0) => { const id = ++S.go; S.to = to.clone(); return GFX.delay(wait).then(() => GFX.tween(dur, e => { if (S.go !== id || !S.base) return; S.base.lerpVectors(p0, to, e); S.lift = lerp(l0, lift, e); }, ease)); };
    if (mode === 'in') {
      // 光が心臓からのびてタマに届いてから、体が浮く
      S.dir = 1; S.reach = 0;
      go(this.W(lx, +z), +(h ?? 0.4), 3.2, Ease.inOut, 0.6);
      this.fx.sprite(core, '#d8ffc0', 5, 0.8, { k: 2.2, grow: 1.3 });
      GFX.delay(0.6).then(() => { if (S.dir > 0) { this.fx.sprite(a.headPos().addScaledVector(V3(0, -1, 0), a.headH * 0.4), '#e8ffd8', 2.2, 0.6, { k: 2.4, grow: 1.6 }); GFX.flash('#e8ffd8', 0.18, 0.4); } });
      Sfx.tone(110, 2.4, 'sine', 0.06, 160); Sfx.tone(440, 2.2, 'sine', 0.03, 220, 0.3);
    } else if (mode === 'slip') {
      go(this.W(lx, +z), l0 + 0.08, 0.5, Ease.out);
      GFX.shake(0.2); Sfx.tone(180, 0.5, 'sawtooth', 0.04, 120);
    } else if (mode === 'back') {
      S.dir = -1;
      this.fx.sprite(core, '#fff0a8', 6, 0.9, { k: 2.6, grow: 1.4 }); GFX.flash('#fff8e0', 0.35, 0.7);
      go(this.W(lx, +z), +(h ?? 0), 2.4, Ease.inOut);
      if (S.off > 0.01) S.offGo = { from: S.off, to: 0, t: 0, dur: 2.4 };
      Sfx.tone(660, 0.8, 'sine', 0.05, -220); Sfx.tone(990, 1, 'sine', 0.04, -330, 0.25);
    }
  },
  // 闇が濃くなる：gloom:点 ／ gloom:off（第七章、コドクを倒したあとに集まりはじめていた闇が、タマを助けるあいだに強まる）
  //   点のまわりに黒紫の闇のかたまりがわき続け、2 秒かけてふくらむ。画面全体も暗くなる（darkness）。off で闇は消え、明るさは dawn でもどす
  gloom(arg) {
    let G = this.gloomFx;
    if (arg === 'off') { if (G) G.on = false; return; }
    const c = this.point(arg || 'ward') || this.W(0, 7);
    if (!G) {
      // 闇のかたまり：光を足す粒では黒が見えないので、ふつうに重ねる黒紫の煙の板を何枚か
      const puffs = [];
      for (let i = 0; i < 9; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(i % 3 ? '#140a24' : '#2e1650'), transparent: true, opacity: 0, depthWrite: false }));
        sp.userData = { a: i / 9 * Math.PI * 2, d: 0.4 + (i % 3) * 0.5, y: 0.3 + (i % 4) * 0.35, ph: i * 1.7, s: 2.3 + (i % 3) * 0.8 };
        this.scene.add(sp); puffs.push(sp);
      }
      G = this.gloomFx = { on: true, c, k: 0, puffs };
      this.zoneTicks.push((dt, t) => {
        G.k = G.on ? Math.min(1, G.k + dt / 2) : Math.max(0, G.k - dt / 0.8);
        for (const sp of G.puffs) {
          const u = sp.userData, a = u.a + t * 0.25, wob = Math.sin(t * 1.3 + u.ph);
          sp.position.set(G.c.x + Math.cos(a) * u.d * (0.6 + G.k), this.O.y + u.y * (0.5 + G.k) + wob * 0.12, G.c.z + Math.sin(a) * u.d * (0.6 + G.k));
          sp.scale.setScalar(u.s * (0.3 + G.k) * (1 + wob * 0.08)); sp.material.opacity = 0.85 * G.k;
        }
        if (G.k <= 0) return;
        const n = dt * 70 * G.k, r = 0.8 + G.k * 1.6;
        for (let i = 0; i < 4; i++) if (Math.random() < n / 4) {
          const a = Math.random() * Math.PI * 2, d = Math.random() * r;
          const p = V3(G.c.x + Math.cos(a) * d, this.O.y + Math.random() * 0.4, G.c.z + Math.sin(a) * d);
          this.p.emit(p, V3((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * (0.8 + G.k), (Math.random() - 0.5) * 0.4), hdr(Math.random() < 0.25 ? '#8a5aff' : pick(['#1a0f30', '#2a1a4a']), 2), { life: 1.6 + G.k, size: 0.35 + G.k * 0.35, drag: 0.3 });
        }
      });
    }
    G.on = true; G.c = c;
    STAGE_FX.darkness.call(this);
    Sfx.tone(55, 2, 'sawtooth', 0.07, 15);
  },
  // 影を食い止める：ward:役 ／ ward:役,off（第七章、タマを助けるあいだ、マオウが強まっていくコドクの闇をおさえる）
  //   舞台の点 ward（なければ役の前 2m）から闇がわき上がり、役のほうへ押しよせては、役の手前で紫の火花になって散る
  ward(arg) {
    const [k, mode] = String(arg).split(','), a = this.actors[k];
    let W = this.wardFx;
    if (mode === 'off') { if (W) W.on = false; return; }
    if (!a) return;
    const c = this.point('ward') || a.pos.clone().add(V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)).multiplyScalar(2));
    if (!W) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#b04aff', 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      this.scene.add(sp);
      W = this.wardFx = { on: true, a, c, k: 0, sp };
      this.zoneTicks.push((dt, t) => {
        W.k = lerp(W.k, W.on ? 1 : 0, 1 - Math.exp(-3 * dt));
        const b = W.a, front = V3().lerpVectors(b.pos, W.c, 0.3); front.y = b.pos.y + b.headH * 0.6;   // 闇がぶつかる所（役の前）
        W.sp.position.copy(front); W.sp.scale.setScalar((1.1 + Math.sin(t * 6) * 0.12) * W.k + 0.01); W.sp.material.opacity = W.k * 0.5;
        if (W.k < 0.05) return;
        const jit = s => V3((Math.random() - 0.5) * s, Math.random() * s * 0.5, (Math.random() - 0.5) * s);
        for (let i = 0; i < 3; i++) if (Math.random() < dt * 30 * W.k) {
          const from = W.c.clone().add(jit(2.4)), life = 0.7 + Math.random() * 0.3, to = front.clone().add(jit(0.4));
          this.p.emit(from, to.sub(from).multiplyScalar(1 / life), hdr(pick(['#2a1a4a', '#4a2a7a', '#8a5aff']), 2), { life, size: 0.3, drag: 0 });
        }
        if (Math.random() < dt * 12 * W.k) this.p.burst(front.clone().add(jit(0.5)), '#c8a0ff', 6, { speed: 2.5, life: 0.4, size: 0.05 });
      });
    }
    W.on = true; W.a = a; W.c = c;
    this.fx.ring(V3(c.x, this.O.y + 0.05, c.z), '#8a5aff', { r: 3, life: 1, width: 0.3 });
    Sfx.tone(80, 1, 'sawtooth', 0.05, -20); Sfx.tone(330, 0.5, 'sine', 0.04, 110, 0.4);
  },
  // 魔法が失敗して、光がはじける：fizzle:唱える役,相手。杖の先が光ってから、ふたりのあいだで、ぱちんと白い光が散る
  fizzle(arg) {
    const [ka, kb] = String(arg || 'shiro').split(','), a = this.actors[ka || 'shiro'], b = this.actors[kb]; if (!a) return;
    STAGE_FX.spell.call(this, a.key);
    GFX.delay(0.4).then(() => {
      const c = b ? V3().lerpVectors(a.m.handPos(), b.headPos(), 0.5) : a.m.tipPos();
      this.fx.sprite(c, '#ffffff', 1.1, 0.35, { k: 2, grow: 1.6 });
      this.fx.ring(c, '#fff0a8', { r: 1.1, life: 0.45, width: 0.06, k: 2, face: this.camera.position });
      this.p.burst(c, '#fff4c8', 40, { speed: 4, life: 0.5, size: 0.06 });
      this.p.burst(c, '#b8ff9a', 24, { speed: 2.5, life: 0.7, size: 0.05 });
      GFX.flash('#ffffff', 0.15, 0.3); GFX.shake(0.3);
      Sfx.noise(0.25, 0.22, 2400); Sfx.tone(520, 0.3, 'square', 0.04, -380);
    });
  },
  // 封印の扉が開く
  // 時の水晶：遺跡が「今」と「昔」で切りかわる（ZoneKit.timeShift。シーンの中だけで、セーブには残さない）
  timeshift() { const o = this.timeObj; if (!o) return; o.set(!o.past); const c = this.point('crystal') || this.O; GFX.flash(o.past ? '#ffe8c0' : '#d8fff4', 0.5, 0.7); this.fx.ring(c.clone().add(V3(0, 0.1, 0)), o.past ? '#ffc86a' : '#8affe0', { r: 10, life: 1.0, width: 0.3 }); this.p.burst(c.clone().add(V3(0, 1.5, 0)), o.past ? '#ffc86a' : '#8affe0', 80, { speed: 5, up: 1, life: 1.2, size: 0.1 }); Sfx.tone(o.past ? 660 : 880, 0.8, 'sine', 0.06, o.past ? -330 : 440); },
  // 封印が解ける：光の輪と粒、白い閃光。封印の扉（ZoneKit.sealDoor）があれば、模様が消えて扉が奥へ開く。seal:出入口の key で、扉の奥の出入口も通れる色にする
  seal(exit) { const c = this.point('door') || this.W(0, 8, 3); this.fx.ring(c, '#8affe0', { r: 5, life: 1.2, face: this.camera.position }); this.p.burst(c, '#8affe0', 120, { speed: 6, life: 1.4, size: 0.1 }); GFX.flash('#c8fff0', 0.6, 0.8); if (exit) this.openExit(exit); else { Sfx.door(); Sfx.slam(); } if (this.sealDoorObj) this.sealDoorObj.openUp(); else this.scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry' && o.geometry.parameters.radius > 2.5) o.visible = false; }); },
  // 樹がよみがえる
  revive() { Save.data.flags.treeRevived = true; Save.save(); STAGE_FX.light.call(this, 'sky'); STAGE_FX.laugh.call(this); },
  // 猫じゃらしにじゃれる
  lure(arg) { const a = this.actors[arg || 'maou']; if (!a) return; a.setFace('joy'); a.gesture('laugh'); Sfx.meow(a.base); },
  // まどろみの林：春風がふきぬける
  gust() {
    for (let i = 0; i < 110; i++) GFX.delay(i * 0.012).then(() => this.p.emit(this.W(-10 + Math.random() * 3, Math.random() * 10 - 1, 0.2 + Math.random() * 8), this.R.clone().multiplyScalar(10 + Math.random() * 5).add(V3(0, 0.8 + Math.random(), 0)), hdr(Math.random() < 0.7 ? '#ffffff' : '#c8f0a8', 1.3), { life: 1.2, size: 0.06, drag: 0.2 }));
    Sfx.noise(1.4, 0.12, 1300); Sfx.fluff();
  },
  // その子の頭の上に綿毛の玉（区画の大たんぽぽの綿毛が抜けて、つかまった形）
  fluff(arg) {
    const a = this.actors[arg || 'tama']; if (!a) return;
    if (this.hooks.pluckBig) this.hooks.pluckBig.call(this);
    const puff = makePuff(1.5); puff.position.y = a.headH + 1.3; a.m.group.add(puff);
    this.p.burst(a.headPos().add(V3(0, 1.3, 0)), '#ffffff', 50, { speed: 2.5, up: 1, life: 1.6, size: 0.08, drag: 0.8 });
    Sfx.fluff();
  },
  // ねむり花が眠りの粉をはく（桃色の雲が広がり、画面が少し桃色に）
  pollen(arg) {
    const c = this.point(arg || 'flower') || this.W(0, 4, 1);
    const cl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ff9ad8', 0.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    cl.position.copy(c); this.fx.add(cl, 3.4, (k, o) => { o.scale.setScalar(2 + Ease.out(Math.min(1, k * 2)) * 13); o.material.opacity = k < 0.6 ? 0.7 : 0.7 * (1 - (k - 0.6) / 0.4); });
    for (let i = 0; i < 5; i++) GFX.delay(i * 0.2).then(() => this.p.burst(c, pick(['#ff9ad8', '#ffc8ec', '#e8b8ff']), 60, { speed: 4, up: 0.5, life: 2.6, size: 0.14, drag: 1.2 }));
    const U = GFX.grade.uniforms; GFX.tween(1.4, k => { U.tint.value.setRGB(1, 1 - 0.14 * k, 1 - 0.05 * k); }, Ease.out, true);
    if (this.hooks.bigBloom) this.hooks.bigBloom.call(this);
    Sfx.puff();
  },
  // 寝息の「Z」（all ＝ 一行みんな）
  zzz(arg) {
    const list = !arg || arg === 'all' ? this.party.filter(a => a.visible()) : [this.actors[arg]].filter(Boolean);
    list.forEach(a => { for (let i = 0; i < 4; i++) GFX.delay(i * 0.55 + Math.random() * 0.3).then(() => floatZ(this.fx, a.headPos().add(V3(0.2, 0.1, 0)))); });
    Sfx.snore();
  },
  // 光を失う（笑いの実が灰色に）
  gray() { const U = GFX.grade.uniforms; GFX.tween(1.0, k => { U.desat.value = 0.55 * k; }, Ease.out, true); },
  color() { const U = GFX.grade.uniforms, d0 = U.desat.value; GFX.tween(1.4, k => { U.desat.value = d0 * (1 - k); }, Ease.inOut, true); },
};
// その場面で旅をしている仲間（台本の give の順に加わる）
function partyAt(sceneId) {
  const joined = [HERO];
  const gives = ls => { const out = []; const walk = l => l.forEach(x => { if (x && x.give) out.push(x.give); else if (x && x.c) x.c.forEach(([, rs]) => walk(rs)); }); walk(ls); return out; };
  for (const ch of STORY) for (const st of ch.steps) for (const id of [st.id, st.scene, st.after, ...(st.also || [])].filter(Boolean)) {
    if (id === sceneId) return joined.slice();
    const sc = SCENES[id]; if (sc) for (const k of gives(sc.lines)) if (!joined.includes(k)) joined.push(k);
    if (sc && sc.leave) sc.leave.forEach(k => { const i = joined.indexOf(k); if (i >= 0) joined.splice(i, 1); });
  }
  return joined.slice();
}

// 探索フィールドの部品（床の高さ・当たり判定・出入口）を借りる
for (const k of ['gy', 'hitsCol', 'blocked', 'freeSpot', 'safeAt', 'buildMapExits', 'makeBulkhead', 'makeCabin', 'makeGate', 'makeArchGate', 'makeFieldGate', 'makeStairGate', 'hideGateDoors', 'exitTop']) StageView.prototype[k] = FieldView.prototype[k];

function resolveBattleSet(loc) {
  const s = typeof loc === 'string' ? BATTLE_SETS[loc] : loc;
  return s && FIELD_ZONES[s.zone] ? s : null;
}
// 戦場の空と光：区画の bg（なければ章の bg）
function battleTheme(loc, fallback) {
  const s = loc && resolveBattleSet(loc); if (!s) return fallback;
  const Z = FIELD_ZONES[s.zone]; return Z.bg || CHAPTERS[Z.ci].bg;
}
// 区画を組み立てて、戦場の中心が原点・敵の方向が -Z になるよう回して置く
function buildBattleSet(view, loc) {
  const Z = FIELD_ZONES[loc.zone], [cx, cz] = loc.world ? loc.at : zonePoint(Z, loc.at);
  if (Z.battleSet && !loc.full) return buildLightBattleSet(view, loc, Z, cx, cz);   // full：軽い背景を使わず、区画をまるごと組み立てる（章のおしまいの画面など、一度きりの景色）
  const root = new THREE.Group(); view.scene.add(root);
  const lp = new Particles(root, 1500);
  // 組み立て用の代理：部品は root に、区画の粒子は root の座標で出す
  const pv = Object.create(view);
  Object.assign(pv, { scene: root, p: lp });
  const flags = typeof loc.flags === 'function' ? loc.flags() : loc.flags;
  // arena：戦場の範囲（戦場の中に立つ飾り、昔の猫の面影などは作らない）。face：戦場の向き（カメラのそばの木を植えない ZoneKit.nearBattleCam が使う）
  const arena = { x: cx, z: cz, r: 9, face: (loc.face || 0) * Math.PI / 180 };
  buildZoneSet(pv, loc.zone, { flags, reserved: [arena], arena, light: view });
  const h = pv.T ? pv.T.groundAt(cx, cz) : 0, a = loc.face * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  root.rotation.y = a;
  root.position.set(-(cx * c + cz * s), -h, -(-cx * s + cz * c));
  // 区画をまるごと組み立てるとき（章のおしまいの画面）は、地図の外の地面（環境の床）も区画といっしょに下げる。
  //   下げないと、高いところ（見晴らし台など）から見下ろす景色が、すぐ下の一面の地面にふさがれる
  if (loc.full && view.env.floor.visible) view.env.floor.position.y -= h;
  // 戦場の近くの自動扉は閉じたまま、区画の出入口は封鎖の表示のまま
  view.set = { root, pv, lp, hooks: pv.hooks || {}, update(dt, t) { for (const f of pv.zoneTicks) f(dt, t); for (const f of pv.emitters) f(dt); lp.update(dt); } };
  return view.set;
}
// 戦闘用の背景（zone.battleSet）：広い区画は、戦闘のたびに区画をまるごと組み立てると重いので、戦場のまわりだけを軽く組み立てる。
//   地面は、区画の高さ（丘など）にそった草地の板（環境の床と同じ模様）。小物は battleSet.build の組み立て（座標は戦場から見た位置。
//   pv.world で区画の座標へ、K.gy は区画の地面の高さ）。戦場の向き（loc.face）と中心は、区画を組み立てるときと同じ
function buildLightBattleSet(view, loc, Z, cx, cz) {
  const root = new THREE.Group(); view.scene.add(root);
  const lp = new Particles(root, 600);
  const T = Z.map ? new Terrain(Z) : null, a = loc.face * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const world = (lx, lz) => [cx + lx * c - lz * s, cz + lx * s + lz * c];
  const ground = (x, z) => {
    const i = T ? T.at(x, z) : -1; if (i < 0) return 0;
    const h = T.isWalkKind(T.kind[i]) ? T.groundOf(i, x, z) : T.baseAt(x, z);
    return Number.isFinite(h) ? h : 0;
  };
  const h0 = ground(cx, cz), hAt = (lx, lz) => ground(...world(lx, lz)) - h0;
  const geo = new THREE.PlaneGeometry(180, 180, 90, 90); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setY(k, hAt(pos.getX(k), pos.getZ(k)));
  geo.computeVertexNormals();
  const floor = new THREE.Mesh(geo, view.env.floor.material); floor.receiveShadow = true; root.add(floor);
  view.env.floor.visible = false;
  const pv = Object.create(view);
  Object.assign(pv, { scene: root, p: lp, zone: Z, zoneId: loc.zone, ci: Z.ci, ch: CHAPTERS[Z.ci], rand: seeded(hashStr(loc.zone)), T: null,
    colliders: [], reserved: [{ x: 0, z: 0, r: 9 }], zoneTicks: [], emitters: [], safe: [], flags: {}, hooks: {}, world, hAt, zt: T, face: a,
    local: (x, z) => { const dx = x - cx, dz = z - cz; return [dx * c + dz * s, -dx * s + dz * c]; } });
  const K = new ZoneKit(pv); K.gy = hAt;
  ZONE_BUILD[Z.battleSet.build](K); K.flush();
  view.set = { root, pv, lp, hooks: {}, update(dt, t) { for (const f of pv.zoneTicks) f(dt, t); for (const f of pv.emitters) f(dt); lp.update(dt); } };
  return view.set;
}
// 区画を背景に組み立てる画面（戦闘・章のおしまい）も、探索フィールドの部品を借りる
for (const V of [BattleView, SceneryView]) for (const k of ['gy', 'hitsCol', 'blocked', 'freeSpot', 'safeAt', 'buildMapExits', 'makeBulkhead', 'makeCabin', 'makeGate', 'makeArchGate', 'makeFieldGate', 'makeStairGate', 'hideGateDoors', 'exitTop']) if (!V.prototype[k]) V.prototype[k] = FieldView.prototype[k];
