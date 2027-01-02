'use strict';
// ============================================================
//  技ごとのモーション（BattleView に足す）
//  技の定義（CHARS・WEAPONS）の anim で選ぶ。anim のない技は views.js の共通の動き
//  （近接：飛びこんで斬る／遠距離：弾を撃つ／味方へ：杖を掲げる）
//  MOVES[anim] の中身：
//    attack(e, ts, c)  敵への技（ts：対象の ent、c：{ col, ult, kind, opt }）
//    hop(e, te, c)     連続攻撃（bounce）の 2 発目から
//    restrike(e, te, i, c)  同じ敵へ続けて斬る技（二連・三連影）の i 太刀目（1 から）
//    support(e, ts, c) 味方への技（技の効果より先に動く）
//  ダメージのない技は、技の run から B.motion(s, anim) で動きだけを出す（attack か support を使う）
//    keep：友情技で、先に持ち場をはなれた相方を戻さずに残す（最後の attackEnd でみんな戻る）
// ============================================================
const DASHI = '#d8943c';   // だしの色（だしの大波）
const KURO_SHADOW = '#6a58c8';   // クロの影の色（残像・黒い気）
const MOON = '#c8b8ff';   // 月の光（月影の刀・居合）
const TWIN = '#d8e4ff';   // 双子の小太刀の刃の光
const VIGNETTE = 1.15;   // 画面のふちの暗さの、ふだんの値（core.js の GradeShader）。技で夜に沈めたあと、ここへ戻す
// 月影一閃のポーズ：刀をうしろへ流して駆けぬける・刀を左の腰へおさめる（居合の構えより腰が高い）
const ISSEN_RUN = { hipsY: -0.14, lean: 0.5, twist: -0.3, headX: -0.1, armRx: -0.4, armRz: -1.4, elbowR: 0, armLx: 0.5, armLz: 0.3, elbowL: -0.8, legLx: -1.0, kneeL: 0.9, legRx: 0.7, kneeR: 1.0 };
const ISSEN_NOTO = { ...POSES.iai, hipsY: -0.08, lean: 0.12, twist: 0.1, headX: 0.15, headY: 0.2, armRz: 0.6, legLx: -0.4, kneeL: 0.35, legRx: 0.3, kneeR: 0.35 };
// 満月のポーズ：踏みきりの沈みこみ・跳ねあがる伸び・ふりかぶり・ふりおろし・急降下・着地・決めのかまえ・血ぶり
const MANGETSU = {
  crouch: { hipsY: -0.3, lean: 0.62, twist: -0.25, headX: -0.35, armRx: 0.55, armRz: -0.75, elbowR: -0.2, armLx: -0.6, armLz: 0.5, elbowL: -0.7, legLx: -1.15, kneeL: 1.55, legRx: 0.35, kneeR: 1.35 },
  leap: { hipsY: 0.04, lean: 0.05, twist: -0.1, headX: -0.3, armRx: 0.5, armRz: -0.5, elbowR: -0.1, armLx: -1.6, armLz: 0.5, elbowL: -0.4, legLx: 0.35, kneeL: 0.3, legRx: 0.6, kneeR: 0.5 },
  raise: { lean: -0.12, twist: -0.35, headX: 0.12, headY: -0.25, armRx: -2.7, armRz: -0.35, elbowR: -0.5, armLx: 0.5, armLz: 1.1, elbowL: -0.4, legLx: -0.75, kneeL: 1.35, legRx: 0.45, kneeR: 1.5 },
  cut: { lean: 0.55, twist: -0.45, headX: -0.1, armRx: -0.5, armRz: -0.7, elbowR: 0, armLx: 0.7, armLz: 0.9, elbowL: -0.3, legLx: -1.0, kneeL: 1.4, legRx: 0.7, kneeR: 0.9 },
  dive: { lean: 0.9, twist: -0.3, headX: -0.55, armRx: 0.3, armRz: -0.9, elbowR: 0, armLx: 0.8, armLz: 0.7, elbowL: -0.3, legLx: 0.5, kneeL: 0.7, legRx: 0.8, kneeR: 0.4 },
  land: { hipsY: -0.32, lean: 0.55, twist: 0.35, headX: -0.3, armRx: -0.2, armRz: -1.0, elbowR: -0.1, armLx: 0.5, armLz: 0.9, elbowL: -0.4, legLx: -1.2, kneeL: 1.5, legRx: 0.75, kneeR: 0.8 },
  hold: { hipsY: -0.32, lean: 0.5, twist: -0.75, headX: -0.15, headY: 0.45, armRx: -0.7, armRz: 0.55, elbowR: -0.7, armLx: -0.2, armLz: 0.6, elbowL: -0.8, legLx: -0.95, kneeL: 1.1, legRx: 0.7, kneeR: 0.8 },
  flick: { hipsY: -0.22, lean: 0.4, twist: 0.7, headX: -0.05, headY: -0.3, armRx: -0.6, armRz: -1.35, elbowR: 0, armLx: 0.35, armLz: 0.6, elbowL: -0.5, legLx: -0.8, kneeL: 0.8, legRx: 0.65, kneeR: 0.5 },
};
// 影分身のポーズ：腰を落とし、二本の小太刀を左右へ翼のように広げる構え・二本をうしろへ流して駆けぬける（刀の向きは swordAim で）
const KAGE_WING = { hipsY: -0.2, lean: 0.3, headX: -0.15, armRx: -0.4, armRz: -1.0, elbowR: -0.3, armLx: -0.4, armLz: 1.0, elbowL: -0.3, legLx: -0.8, kneeL: 1.0, legRx: 0.6, kneeR: 0.9 };
const KAGE_RUN = { hipsY: -0.14, lean: 0.55, headX: -0.1, armRx: 0.5, armRz: -0.6, elbowR: -0.2, armLx: 0.5, armLz: 0.6, elbowL: -0.2, legLx: -1.0, kneeL: 0.9, legRx: 0.7, kneeR: 1.0 };
const KAGE = '#9a80ff';
const KAGE_REACH = 0.85;   // 跳び斬りの、敵の体のはしから先へ抜ける長さ（m）   // 影分身の太刀すじ
// つぶれる演出の元の形：つぶれているあいだに次が当たっても、最初につぶれる前の形を返す
// （つぶれた途中の形を覚えて戻すと、連続で当たるたびに背が縮んで横に広がっていく）
// 演出が終わったら squashEnd。最後のひとつが終わったときだけ元の形に戻す
function squashStart(g) {
  const ud = g.userData;
  if (!ud.sqN) ud.sq0 = g.scale.clone();
  ud.sqN = (ud.sqN || 0) + 1;
  return ud.sq0;
}
function squashEnd(g, restore = true) {
  const ud = g.userData;
  if (--ud.sqN <= 0) { ud.sqN = 0; if (restore) g.scale.copy(ud.sq0); }
}
// 霜の模様（白、アルファ付き）：まんなかから外へうすれる円に、霜の結晶の細い筋を散らす
function frostTex() {
  if (TexCache.frost) return TexCache.frost;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {   // 小さな雪の結晶の形（六本の枝）
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * S * 0.42, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, l = 3 + Math.random() * 7, r0 = Math.random();
    g.lineWidth = 1 + Math.random();
    g.beginPath();
    for (let k = 0; k < 6; k++) { const b = r0 + k * Math.PI / 3; g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); }
    g.stroke();
  }
  return (TexCache.frost = new THREE.CanvasTexture(evenTint(c)));
}
// 空に出す月の描く順：景色の半透明（土の道の塗り・滝の幕など、〜5）よりあと、キャラにつくシールドの泡・氷（OVER_PAINT）と技の光（9〜）より先。
//   月は skyPin でキャラクターのすぐうしろの深さに寄せるので、順番で、ほかの光やシールドを月の手前に出す
const SKY_ORDER = OVER_PAINT - 0.5;
// 月（色つき、アルファ付き）：左上が明るい円に、うすい影の模様
function moonTex() {
  if (TexCache.moon) return TexCache.moon;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), gr = g.createRadialGradient(S * 0.4, S * 0.38, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#f2eeff'); gr.addColorStop(0.96, '#d4cbef'); gr.addColorStop(1, 'rgba(212,203,239,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(150,140,195,0.2)';
  for (const [x, y, r] of [[0.38, 0.36, 0.13], [0.6, 0.5, 0.1], [0.44, 0.65, 0.12], [0.67, 0.31, 0.07], [0.3, 0.55, 0.06]]) { g.beginPath(); g.arc(x * S, y * S, r * S, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache.moon = t);
}
// 光の線（白、アルファ付き）：幅の向きはまんなかが濃く、長さの向きは始まりだけうすれて、あとはずっと同じ濃さ
function lineTex() {
  if (TexCache.line) return TexCache.line;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.2, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return (TexCache.line = new THREE.CanvasTexture(evenTint(c)));
}
// 光の柱の帯（白、アルファ付き）：横はまんなかが明るくふちへうすれ、縦は根もと（下）から先へ同じ明るさで、先の 2 割だけうすれる
function pillarTex() {
  if (TexCache.pillar) return TexCache.pillar;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)');
  gr.addColorStop(0.7, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.2, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 64, 256);
  return (TexCache.pillar = new THREE.CanvasTexture(evenTint(c)));
}
// 衝撃波の壁（白、アルファ付き）：根もと（下）が明るく、上へうすれる
function shockTex() {
  if (TexCache.shock) return TexCache.shock;
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
  return (TexCache.shock = new THREE.CanvasTexture(evenTint(c)));
}
// ---------- ちょう天才メテオ（シロ・見習いの杖）の絵 ----------
const GENIUS = '#ffd76a';   // シロの天才の金（魔法陣・杖の光・雷）
// 天才の魔法陣（白、アルファ付き）：ring は外の輪（三重の円・目盛り・星のしるしの帯）、ないときは内がわ（六芒星・二重の円・まんなかの星）
//   二枚を反対向きに回す
function geniusSigilTex(ring) {
  const key = ring ? 'geniusRing' : 'geniusStar';
  if (TexCache[key]) return TexCache[key];
  const S = 512, C = S / 2, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#ffffff'; g.lineCap = g.lineJoin = 'round';
  const circle = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.stroke(); };
  const star = (x, y, r, a0) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = a0 + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  if (ring) {
    circle(246, 9); circle(222, 4); circle(170, 5);
    g.lineWidth = 3;
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, q = i % 4 ? 236 : 243; g.beginPath(); g.moveTo(C + Math.cos(a) * 227, C + Math.sin(a) * 227); g.lineTo(C + Math.cos(a) * q, C + Math.sin(a) * q); g.stroke(); }
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, b = a + Math.PI / 12;
      star(C + Math.cos(a) * 196, C + Math.sin(a) * 196, i % 3 ? 10 : 17, a);
      g.beginPath(); g.arc(C + Math.cos(b) * 196, C + Math.sin(b) * 196, 4, 0, Math.PI * 2); g.fill();
    }
  } else {
    g.lineWidth = 7;
    for (const a0 of [-Math.PI / 2, Math.PI / 2]) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = a0 + i * Math.PI * 2 / 3; g[i ? 'lineTo' : 'moveTo'](C + Math.cos(a) * 162, C + Math.sin(a) * 162); } g.stroke(); }
    circle(96, 5); circle(70, 3);
    star(C, C, 46, -Math.PI / 2);
  }
  return (TexCache[key] = new THREE.CanvasTexture(evenTint(c)));
}
// 隕石の岩肌の割れ目（光らせる所だけ白、ほかは黒）：くねくね枝分かれする線と、まわりのにじみ
function meteorCrackTex() {
  if (TexCache.meteorCrack) return TexCache.meteorCrack;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#000000'; g.fillRect(0, 0, S, S); g.lineCap = g.lineJoin = 'round';
  const lines = [];
  const walk = (x, y, a, n, w) => {
    const pts = [[x, y]];
    for (let i = 0; i < n; i++) {
      a += (Math.random() - 0.5) * 1.1; x += Math.cos(a) * 8; y += Math.sin(a) * 8; pts.push([x, y]);
      if (w > 1.6 && Math.random() < 0.14) walk(x, y, a + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random()), 3 + (Math.random() * 6 | 0), w * 0.55);
    }
    lines.push([pts, w]);
  };
  for (let i = 0; i < 16; i++) walk(Math.random() * S, Math.random() * S, Math.random() * Math.PI * 2, 8 + (Math.random() * 14 | 0), 2.4 + Math.random() * 2.4);
  for (const [k, col] of [[3.2, 'rgba(255,255,255,0.22)'], [1, '#ffffff']]) {
    g.strokeStyle = col;
    for (const [pts, w] of lines) { g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (TexCache.meteorCrack = t);
}
// 流れ星の尾（白、アルファ付き）：左はし（頭）がいちばん明るく、右へうすれる。幅の向きはまんなかが濃い
function meteorTailTex() {
  if (TexCache.meteorTail) return TexCache.meteorTail;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.03, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 256, 64);
  return (TexCache.meteorTail = new THREE.CanvasTexture(evenTint(c)));
}
// 隕石の焼けあと（地面に敷く）：lava が false ならこげ茶のしみ（まんなかが濃く、ふちのぎざぎざへうすれる）、
//   true なら赤く光る割れ目（まんなかから外へのびる。白、アルファ付き）
function scorchTex(lava) {
  const key = lava ? 'lavaCrack' : 'scorch';
  if (TexCache[key]) return TexCache[key];
  const S = 256, C = S / 2, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  if (!lava) {
    for (let i = 0; i < 26; i++) {   // ふちがぎざぎざのしみを、少しずつずらして重ねる
      const a = Math.random() * Math.PI * 2, d = Math.random() * 30, r = 60 + Math.random() * 50, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    }
    return (TexCache[key] = new THREE.CanvasTexture(evenTint(c, [34, 22, 18])));
  }
  g.strokeStyle = '#ffffff'; g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 11; i++) {
    let a = i / 11 * Math.PI * 2 + Math.random() * 0.4, x = C + Math.cos(a) * 12, y = C + Math.sin(a) * 12, w = 5;
    g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 12 && w > 0.6; j++) { a += (Math.random() - 0.5) * 0.7; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineWidth = w; g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x, y); w *= 0.86; }
  }
  const gr = g.createRadialGradient(C, C, 0, C, C, 34);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return (TexCache[key] = new THREE.CanvasTexture(evenTint(c)));
}
// ---------- きちょうめんな雷雨（シロ・まじめな杖）の絵 ----------
const KICHO = '#ffd23c';   // 雷の金（雷の属性の色）
const KICHO_RAIN = '#e8f0ff';   // 雨の白
const KICHO_CLOUD = '#646a84';   // 雨雲の色
const KICHO_STORM = [0.42, 0.48, 0.66];   // 雨雲の下の暗さ（画面の色の掛け算）
const KICHO_NOTES = [523, 587, 659, 698, 784, 880, 988];   // 杖の七つの目もりが、根もとから順にともる音（ドレミファソラシ）
const KICHO_CELL = 1;   // 地面に引くます目の一辺
// 杖を敵へまっすぐ向ける（杖の向きは swordAim で）。KICHO_TAP は、そこから前へかがんで、杖の先で地面をとんと突く形
const KICHO_POINT = { ...POSES.cast, lean: -0.02, headX: 0.04 };
const KICHO_TAP = { ...POSES.cast, hipsY: -0.04, lean: 0.14, headX: 0.16, armRx: -1.25 };
// 四角い枠（白、アルファ付き）。fill：中の塗りの濃さ
function kichoSquareTex(fill = 0) {
  const key = 'kichoSq' + fill;
  if (TexCache[key]) return TexCache[key];
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  if (fill) { g.fillStyle = `rgba(255,255,255,${fill})`; g.fillRect(0, 0, S, S); }
  g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.strokeRect(5, 5, S - 10, S - 10);
  return (TexCache[key] = new THREE.CanvasTexture(evenTint(c)));
}
// 杖を天へつき上げる（杖の向きは swordAim で真上へ）。胸をはって、あごを上げる
const TENSAI_UP ={ ...POSES.staffUp, lean: -0.15, headX: -0.28, legLx: -0.3, legRx: 0.3 };
// ドヤ顔：敵に背を向けて、右手の杖を外の斜め上へ立てる（杖の向きは swordAim で）。左手は腰。あごを上げて、首を少しかしげる
//   （2頭身では、肩にかつぐと杖が大きな頭のうしろにかくれる）
const TENSAI_DOYA = { lean: -0.06, roll: 0.06, headX: -0.2, headY: -0.15, armRx: -0.5, armRz: -1.1, elbowR: -0.6, armLx: 0.25, armLz: 0.55, elbowL: -1.4, legLx: -0.12, legRx: 0.18, kneeR: 0.12 };
// にゃんだー斬りの構え：右手を横へ高くかかげ（剣は柱の部品がまっすぐ天へ向ける。柱が顔の前を通らない）、左手は前でかまえる。顔はまっすぐ前
const NYANDER_KIME = { hipsY: -0.1, lean: -0.05, twist: -0.1, headX: 0, headY: 0, armRx: -0.3, armRz: -2.4, elbowR: -0.1, armLx: -0.7, armLz: 0.3, elbowL: -0.9, legLx: -0.5, kneeL: 0.5, legRx: 0.45, kneeR: 0.3 };
// ぶんまわしの構え：腰を落として、剣を持つ右手を横へ（剣の向きは swordAim が外へ水平に向ける）。左手は前で力をためる
const SWING_OUT = { hipsY: -0.16, lean: 0.12, armRx: -0.15, armRz: -1.3, elbowR: -0.05, armLx: -0.35, armLz: 0.6, elbowL: -0.7, legLx: -0.5, kneeL: 0.5, legRx: 0.5, kneeR: 0.45 };
const SWING_BACK = { ...SWING_OUT, hipsY: -0.22, lean: 0.25, headY: 0.2 };   // 振りかぶり：もっと低く、顔は敵へ
// 光を足しながら、アルファのぶんだけ下の色をおおう重ね方（明るい草原でも、暗い洞窟でも見える）
const MANGETSU_LIGHT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
// 満月の材質（絵はぜんぶシェーダーで描く）：sky 夜空と月・arc 光の斬撃。使い方は moonSky・moonArc
const MANGETSU_MATS = {
  sky: {
    transparent: true, depthWrite: false,
    vertexShader: 'uniform vec2 at; varying vec2 vU; void main(){ vU = position.xy * vec2(length(modelMatrix[0].xyz) / length(modelMatrix[1].xyz), 1.0) - at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float op, R, time, dark; uniform vec3 tint; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ return nz(p) * 0.5 + nz(p * 2.1 + 3.7) * 0.28 + nz(p * 4.3 + 8.1) * 0.15 + nz(p * 8.9 + 1.3) * 0.07; }
      float star(vec2 p, float s){ vec2 i = floor(p), f = fract(p) - 0.5; vec2 o = (vec2(h(i + 3.1), h(i + 7.7)) - 0.5) * 0.7; return step(s, h(i)) * smoothstep(0.07, 0.0, length(f - o)) * (0.3 + 0.7 * h(i + 1.7)); }
      void main(){
        vec2 q = vU / R; float r = length(q), g = max(0.0, r - 1.0);
        float halo = (exp(-g * 2.4) * 0.5 + exp(-g * 9.0) * 0.5) * (1.0 - 0.9 * dark);
        vec3 c = mix(vec3(0.020, 0.030, 0.105), vec3(0.004, 0.006, 0.028), smoothstep(-1.4, 0.7, vU.y)) + vec3(0.7, 0.78, 1.0) * star(vU * 12.0 + 40.0, 0.84) * smoothstep(0.1, 0.7, g);
        c += vec3(0.20, 0.24, 0.52) * halo * 0.62;
        vec2 w = q + 0.14 * vec2(nz(q * 3.0 + 2.0), nz(q * 3.0 + 9.0)); float sea = fbm(w * 2.3 + 3.4);
        vec3 day = mix(vec3(1.0, 0.90, 0.66), vec3(0.50, 0.44, 0.44), smoothstep(0.46, 0.66, sea) * 0.62) * (0.74 + 0.30 * sqrt(max(0.0, 1.0 - r * r)));
        day = mix(day, day * vec3(0.030, 0.036, 0.085) + vec3(0.03, 0.04, 0.12) * pow(min(r, 1.0), 6.0), dark);
        c = mix(c, day, smoothstep(1.004, 0.996, r));
        // 月の前をながれる、うすい雲。月の光をうけるふちだけが明るい
        float cl = fbm(vec2(vU.x * 1.15 - time * 0.16 + 20.0, vU.y * 4.2 + 21.7)), band = smoothstep(0.75, 0.15, abs(vU.y + 0.60)) * 0.95 + smoothstep(0.35, 0.0, abs(vU.y - 0.40)) * 0.5;
        float k = smoothstep(0.50, 0.70, cl) * band; c = mix(c, vec3(0.030, 0.038, 0.115) + vec3(0.46, 0.42, 0.44) * halo * smoothstep(0.72, 0.52, cl), k * 0.86);
        gl_FragColor = vec4(c / max(tint, vec3(0.05)), op); }`,
  },
  arc: {
    ...MANGETSU_LIGHT,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // head・len：ふりぬいた刃先の角度と、そこから尾までの長さ。W：厚み（半径 1 に対して）。full：ひとまわりした輪の、中の満ちぐあい。er：ほどけて消えるぐあい
    fragmentShader: `uniform float head, len, W, full, er, op, seed; uniform vec3 tint; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float r = length(vU), b = mod(head - atan(vU.y, vU.x), 6.28318), s = b / max(len, 0.001);
        if (s > 1.0) discard;
        float tp = mix(pow(max(0.0, sin(3.14159 * pow(s, 0.62))), 0.85), 1.0, step(0.001, full)), w = max(W * tp * smoothstep(0.0, 0.8, len), 0.0004), d = (1.0 - r) / w;   // tp：両はしへ細くなる
        float ins = smoothstep(1.0, 0.992, r), body = ins * clamp(1.0 - d, 0.0, 1.0);
        float str = nz(vec2(r * 64.0 + seed, b * 1.2 + seed)) * 0.55 + nz(vec2(r * 23.0 - seed, b * 0.7)) * 0.45;   // 刃のながれにそった、細いすじ
        float hot = body * body * (0.55 + 0.75 * str) + smoothstep(0.80, 0.95, body);                              // 熱さ：刃先ほど白く、内がわは、すじになって夜へほどける
        float a = smoothstep(0.02, 0.38, hot) * smoothstep(er * 1.5 - 0.35, er * 1.5, str * 0.8 + body * 0.45);
        vec3 c = mix(vec3(0.07, 0.09, 0.50), vec3(1.0, 0.42, 0.05), smoothstep(0.05, 0.42, hot));
        c = mix(c, vec3(1.25, 0.80, 0.24), smoothstep(0.35, 0.75, hot)); c = mix(c, vec3(2.2, 2.05, 1.65), smoothstep(0.72, 1.15, hot) * (1.0 - 0.7 * er));
        float rimw = exp(-max(0.0, r - 1.0) * 30.0) * (1.0 - ins) * tp * tp * (1.0 - er);
        float fl = full * smoothstep(1.0, 0.99, r) * (0.45 + 0.55 * r * r) * (1.0 - er) * (0.55 + 0.75 * nz(vec2(r * 14.0 + seed, b * 1.1 + r * 3.0)));   // 満ちた光：ふちほど濃く、うずのすじ
        vec3 o = c * a + vec3(1.0, 0.58, 0.18) * rimw * 0.4 + vec3(1.0, 0.70, 0.30) * fl * (1.0 - a) * 0.6;
        gl_FragColor = vec4(o / max(tint, vec3(0.12)), clamp(a * 0.95 + fl * 0.35 * (1.0 - a) + rimw * 0.15, 0.0, 1.0)) * op; }`,
  },
};
const mangetsuMat = (kind, uniforms) => new THREE.ShaderMaterial({ ...MANGETSU_MATS[kind], uniforms });
const MOVES = {
  // ねこパンチ：剣を持たない左の手で、ぽかっと
  punch: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.5);
      this.sideCam(dest, t);
      await this.dashTo(e, dest, { pose: POSES.punchUp, dur: 0.28, hop: 0.3 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.punch, 0.07);
      const p = this.hitPoint(t.u);
      this.fx.sprite(p, c.col, 1.3, 0.25, { k: 3 });
      this.fx.ring(p, '#ffffff', { r: 0.8, life: 0.3, face: this.camera.position, width: 0.08 });
      this.squash(t, 0.15);
    },
  },
  // まくら：横から振りまわして、ぽふっ（振るあいだ、まくらがふくらむ）。おもちゃの笏：両手で振りかぶって、ピコッ
  bonk: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.45);
      const pillow = CHARS[e.u.key].gear.weapon === 'pillow', pl = pillow && m.extras.tip;
      this.sideCam(dest, t);
      if (pl) GFX.tween(0.3, k => pl.scale.setScalar(1 + Ease.back(k) * 0.7));
      await this.dashTo(e, dest, { pose: pillow ? POSES.swingUp : POSES.bonkUp, dur: 0.34, hop: 0.55 });
      this.face(e, t.home);
      await this.tweenPose(m, pillow ? POSES.swing : POSES.bonk, 0.09);
      if (pl) GFX.delay(0.25).then(() => GFX.tween(0.3, k => pl.scale.setScalar(1.7 - k * 0.7)));
      const p = this.hitPoint(t.u).add(V3(0, t.model.height * 0.3, 0));
      this.squash(t, 0.3);
      if (pillow) {
        Sfx.puff();
        this.p.burst(p, '#ffffff', 26, { speed: 2.6, up: 1.2, life: 1.0, size: 0.1, grav: 1.5, drag: 3 });
      } else {
        Sfx.boing();
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; this.fx.sprite(p.clone().add(V3(Math.cos(a) * 0.5, Math.sin(a) * 0.35 + 0.2, 0.2)), '#ffe066', 0.35, 0.45, { k: 3, grow: 0.6 }); }
        this.fx.ring(p, '#ffe066', { r: 1.0, life: 0.35, face: this.camera.position, width: 0.08 });
      }
    },
  },
  // 魔王のしっぽ・のろいのしっぽ：えらそうに歩みよって「ふん」と背を向け、ぴんと立てたしっぽで、ぺしっとはたく
  //   のろいの笏：しっぽが緑に光り、はたいたところに小さな稲妻（感電）
  tail: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.55), was = m.face && m.face.expr;
      const curse = equippedWeapon(e.u.key) === 'maou_curse', glow = curse ? '#8aff6a' : '#a07bff';
      this.sideCam(dest, t);
      if (m.face) m.face.set('smug');
      await this.dashTo(e, dest, { pose: POSES.ready, dur: 0.34, hop: 0.12, trail: false });
      const y0 = Math.atan2(t.home.x - dest.x, t.home.z - dest.z), tip = () => m.tail[m.tail.length - 1].localToWorld(V3(0, 0.09, 0));
      // ふん：背を向けて、しっぽをぴんと立てる。先が光る
      this.huff(e);
      Sfx.tone(240, 0.12, 'triangle', 0.05, -60);
      const shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(glow, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      shine.renderOrder = 12;
      this.fx.add(shine, 1.0, k => { shine.position.copy(tip()); shine.scale.setScalar(0.3 + Math.sin(k * 30) * 0.05); shine.material.opacity = k > 0.8 ? (1 - k) / 0.2 : 1; });
      await GFX.tween(0.2, k => { m.tailOut = k; m.group.rotation.y = y0 + (Math.PI - 0.9) * Ease.out(k); });
      await GFX.delay(0.18);
      // ぺしっ：しっぽを横へ振りぬく（しっぽの先の通り道に光の帯）
      Sfx.noise(0.12, 0.12, 3200);
      let hit = false;
      await GFX.tween(0.16, (k, p) => {
        m.group.rotation.y = y0 + Math.PI - 0.9 + 2.0 * k;
        const q = tip();
        for (let i = 0; i < 4; i++) this.p.emit(q, V3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3), hdr(glow, 2.4), { life: 0.3, size: 0.16, drag: 6 });
        if (!hit && p > 0.45) {
          hit = true;
          const hp = this.hitPoint(t.u).add(V3(0, -0.1, 0));
          this.fx.slash(hp, glow, { cam: this.camera, size: 2.4, angle: 0.12 });
          this.starFx(hp, glow);
          this.squash(t, 0.25);
          Sfx.tone(900, 0.06, 'square', 0.05, -500); Sfx.noise(0.08, 0.2, 2000);
          if (curse) for (let i = 0; i < 3; i++) GFX.delay(i * 0.06).then(() => { const a = Math.random() * Math.PI * 2; this.fx.bolt(hp.clone().add(V3(Math.cos(a) * 0.5, 0.4, 0.2)), hp.clone().add(V3(-Math.cos(a) * 0.3, -0.3, 0.2)), glow, { life: 0.18, segs: 7, jag: 0.1, r: 0.02, k: 3 }); });
        }
      }, Ease.in);
      // 向きなおって、すまし顔
      const r1 = m.group.rotation.y;
      GFX.tween(0.25, k => { m.tailOut = 1 - k; });
      await GFX.tween(0.22, k => { m.group.rotation.y = lerp(r1, y0 + Math.PI * 2, Ease.out(k)); });
      m.group.rotation.y = y0;
      if (m.face) GFX.delay(0.5).then(() => { if (m.face.expr === 'smug') m.face.set(was || 'neutral'); });
    },
  },
  // ---------------- ミケ（剣）：技ごとに、剣のふるい方を変える ----------------
  // 勇者のつるぎ：敵の前へ駆けこみ、剣を横へ引いて構えた切っ先がきらり。横一文字に、となりの敵ごとなぎ払う
  hero: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.8);
      const cx = ts.reduce((a, x) => a + x.home.x, 0) / ts.length;
      // 横一文字を引く高さ（ねらう敵の列の、斬りつけるところ）
      const ps = ts.map(x => this.hitPoint(x.u)), mid = ps.reduce((a, p) => a.add(p), V3()).multiplyScalar(1 / ps.length);
      this.setCam(V3(cx + 2.4, 2.3, dest.z + 3.4), V3(cx - 0.2, 0.7, t.home.z), { speed: 5 });
      await this.dashTo(e, dest, { pose: POSES.dash, dur: 0.26, hop: 0.15 });
      this.face(e, t.home);
      // 返す刀の構えで、切っ先を斬りつける高さまで上げる（POSES.raise だと 2頭身では切っ先が地面まで下がる）
      await this.tweenPose(m, { ...POSES.strike2, armRx: -1.8, elbowR: -0.4 }, 0.14);
      // きらりは横一文字と同じ高さに（大きな敵では、切っ先の真上の斬りつけるところに出る）
      const tip = m.tipPos();
      this.glint(V3(tip.x, mid.y, tip.z), '#fff4c8', 1.1);
      await GFX.delay(0.18);
      await this.tweenPose(m, POSES.strike2, 0.08);
      await this.sweep(m, POSES.strike, 0.16, c.col, { twist: -0.9 });
      // 横一文字：剣をふった向き（右から左）へ、細い光が敵の列をなぞっていく
      const span = Math.max(...ps.map(p => Math.abs(p.x - mid.x))) * 2, n = Math.max(2, Math.round(span / 1.1) + 2);
      for (let i = 0; i < n; i++) GFX.delay(i * 0.025).then(() => this.fx.slash(V3(mid.x + span / 2 + 0.6 - i * (span + 1.2) / (n - 1), mid.y, mid.z + 0.3), c.col, { cam: this.camera, size: 2.0, angle: 0.04, life: 0.36 }));
      for (const x of ts) this.squash(x, 0.15);
      // 勇者の光：金の星が散る
      for (let i = 0; i < 5; i++) GFX.delay(0.06 + i * 0.05).then(() => this.glint(mid.clone().add(V3((Math.random() - 0.5) * (span + 1.6), (Math.random() - 0.3) * 0.9, 0.3)), '#ffd76a', 0.5));
    },
  },
  // 流星ねこぎり：空高く跳びあがり、炎をまとって流れ星のように斬りおろす
  meteor: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home;
      this.focus(e); this.face(e, t.home);
      const cam = V3(h.x + 1.5, 0.45, h.z + 2.3), look = V3(h.x, 0.9, h.z - 0.4);
      this.setCam(cam, look, { snap: true });
      await this.tweenPose(m, POSES.slam, 0.16);
      Sfx.fire();
      this.fx.ring(h.clone().add(V3(0, 0.05, 0)), c.col, { r: 1.8, life: 0.45, width: 0.2 });
      this.p.burst(h.clone().add(V3(0, 0.1, 0)), '#d8c8a8', 24, { speed: 3.5, up: 0.8, life: 0.6, size: 0.12, drag: 4 });
      // 地面をけって、画面の上へ消える（カメラは見上げて追う）
      this.tweenPose(m, POSES.jump, 0.1);
      await GFX.tween(0.42, k => {
        m.group.position.y = k * 13;
        this.setCam(cam, V3(look.x, look.y + k * 9, look.z), { snap: true });
        for (let i = 0; i < 3; i++) this.p.emit(this.hitPoint(e.u), V3((Math.random() - 0.5) * 0.6, -1.5, (Math.random() - 0.5) * 0.6), hdr(c.col, 3), { life: 0.45, size: 0.14 });
      }, Ease.in);
      this.lastAttack.moved = true;
      // 敵のほうへ切りかえ。右上の空から、炎をまとって落ちてくる（落ちる道すじが画面に入るよう、左手前から引いて映す）
      const dest = this.meleeSpot(t, 0.55), top = dest.clone().add(V3(3.6, 6.5, 1.0));
      this.setCam(V3(t.home.x - 4.5, 1.4, dest.z + 5.5), V3(t.home.x + 0.6, 2.2, t.home.z), { snap: true });
      m.group.position.copy(top);
      m.group.rotation.y = Math.atan2(dest.x - top.x, dest.z - top.z);
      this.tweenPose(m, POSES.charge, 0.08);
      const glow = this.fx.sprite(this.hitPoint(e.u), c.col, 1.8, 0.6, { k: 3, grow: 1 });
      await GFX.tween(0.42, k => {
        m.group.position.lerpVectors(top, dest, k);
        glow.position.copy(this.hitPoint(e.u));
        for (let i = 0; i < 6; i++) this.p.emit(this.hitPoint(e.u).add(V3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4)), V3(0, 1.2, 0), hdr(i % 2 ? '#ffd76a' : c.col, 3), { life: 0.5, size: 0.18, drag: 2 });
      }, Ease.in);
      this.face(e, t.home);
      this.tweenPose(m, POSES.cleave, 0.06);
      Sfx.slam(); GFX.shake(0.45); GFX.flash(c.col, 0.15, 0.2);
      // 着地：地面に炎の輪がひろがり、火の粉が舞いあがる（カメラが近いので、光の柱は立てない）
      const g = t.home.clone().add(V3(0, 0.05, 0)), p = this.hitPoint(t.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: 3.6, angle: Math.PI / 2 - 0.5 });
      this.fx.ring(g, c.col, { r: 4.5, life: 0.7, width: 0.35 });
      this.fx.ring(g, '#ffd76a', { r: 2.6, life: 0.5, width: 0.2 });
      this.fx.shards(p, '#ffb03a', 14, 6);
      this.p.burst(g, c.col, 60, { speed: 6, up: 3, life: 0.8, size: 0.13, grav: 4 });
      await GFX.delay(0.12);
    },
  },
  // ひとけずり：敵の横から、かんなをかけるように二度すべらせる。削りぶしがひらひら舞う
  shave: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.55);
      this.sideCam(dest, t, 1);
      await this.dashTo(e, dest, { pose: POSES.ready, dur: 0.24, hop: 0.25 });
      this.face(e, t.home);
      const p = this.hitPoint(t.u);
      for (let i = 0; i < 2; i++) {
        await this.tweenPose(m, POSES.windup, 0.09);
        await this.tweenPose(m, POSES.cleave, 0.07);
        if (i) Sfx.swing();
        this.fx.slash(p.clone().add(V3(i ? 0.15 : -0.15, 0, 0.1)), c.col, { cam: this.camera, size: 1.5, angle: Math.PI / 2 + (i ? -0.25 : 0.25), life: 0.25 });
        this.katsuoFlakes(p, 10, { size: 0.2 });
        this.squash(t, 0.08);
      }
    },
  },
  // けずり節：その場で剣をふるうたび、削りぶしが手裏剣のようにくるくる飛んでいく
  flakes: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home;
      this.focus(e);   // 肩ごしに敵の列を映す（となりの仲間で隠れないように）
      this.setCam(V3(h.x - 1.6, 1.8, h.z + 2.8), V3(t.home.x * 0.6 + 0.3, 0.7, t.home.z), { speed: 5 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.windup, 0.15);
      this.katsuoFlakes(m.tipPos(), 6, { speed: 1.2 });
      await this.flakeShot(e, t, c.col);
    },
    async hop(e, te, c) { await this.flakeShot(e, te, c.col); },
  },
  // 火の粉：間合いの手前で、切っ先を地面すれすれから跳ねあげ、火の粉を浴びせる
  ember: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = e.home.clone().lerp(this.meleeSpot(t, 0.6), 0.5), mid = dest.clone().lerp(t.home, 0.5);
      this.setCam(V3(mid.x + 3.4, 1.4, mid.z + 2.0), V3(mid.x - 0.3, 0.8, mid.z - 0.1), { speed: 6 });
      await this.dashTo(e, dest, { pose: POSES.dash, dur: 0.22, hop: 0.12 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.cleave, 0.1);
      this.p.burst(m.tipPos(), hdr(c.col, 3), 10, { speed: 1.5, up: 1, life: 0.4, size: 0.1 });
      Sfx.fire();
      await this.sweep(m, POSES.windup, 0.12, c.col, { n: 4 });
      const tip = m.tipPos(), to = this.hitPoint(t.u), d = to.clone().sub(tip);
      for (let i = 0; i < 40; i++) this.p.emit(tip, d.clone().multiplyScalar(1.6 + Math.random() * 0.8).add(V3((Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2)), hdr(i % 3 ? c.col : '#ffd76a', 3), { life: 0.6, size: 0.1, grav: 6, drag: 0.5 });
      await Promise.all([0, 1, 2, 3].map(i => GFX.delay(i * 0.04).then(() => this.fx.projectile(tip, to.clone().add(V3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5, 0)), c.col, { dur: 0.3, size: 0.3, arc: 0.6 + Math.random() * 0.6 }))));
      this.p.burst(to, hdr(c.col, 3), 26, { speed: 3, up: 1.5, life: 0.6, size: 0.1 });
      this.fx.sprite(to, '#ffb03a', 1.3, 0.3, { k: 3 });
    },
  },
  // 燃えうつり：斬った敵が燃えあがり、その炎がとなりの敵へ跳びうつる
  spread: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.7);
      this.closeCam(dest);
      await this.dashTo(e, dest, { pose: POSES.windup, dur: 0.28, hop: 0.35 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.strike, 0.08);
      const p = this.hitPoint(t.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: 2.6, angle: 0.6 });
      Sfx.fire();
      this.flameUp(t, c.col);
      const adj = ts.slice(1);
      if (!adj.length) { await GFX.delay(0.2); return; }
      const cx = ts.reduce((a, x) => a + x.home.x, 0) / ts.length;
      this.setCam(V3(cx + 1.2, 3.0, t.home.z + 6.2), V3(cx, 0.9, t.home.z - 0.3), { speed: 4 });
      await GFX.delay(0.25);
      await Promise.all(adj.map((a, i) => GFX.delay(i * 0.08)
        .then(() => this.fx.projectile(p, this.hitPoint(a.u), c.col, { dur: 0.36, size: 0.8, arc: 1.5 }))
        .then(() => this.flameUp(a, c.col, 0.75))));
    },
  },
  // ぶんまわし：大剣をぐんと大きくして、体ごとぐるりと一回転。剣はうしろから回って勢いをつけ、いちばん速いところで敵の列を
  //   なぎ払う（地面と平行な太刀すじの扇が、となりの敵までまとめて通る。切っ先が通った敵から順にはじける）。
  //   切っ先のねこじゃらしの穂から、わた毛が舞う
  bigSwing: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, g = m.group, dest = this.meleeSpot(t, 0.85);
      const gold = '#ffe07a', up = V3(0, 1, 0), TAU = Math.PI * 2;
      const ang = v => Math.atan2(v.x, v.z), wrap = a => a - TAU * Math.round(a / TAU);
      this.hitGlow = 0.5;
      const f0 = V3(t.home.x - dest.x, 0, t.home.z - dest.z).normalize(), r0 = V3(-f0.z, 0, f0.x);
      // 剣を持つ手は、体のどちらがわか（敵を向いたときの左右）
      g.updateMatrixWorld(true);
      const hs = Math.sign(m.handPos().sub(g.position).dot(V3(-Math.cos(g.rotation.y), 0, Math.sin(g.rotation.y)))) || 1;
      // 回す向き：剣を持つ手が、まずうしろへ回っていく向き（勢いをつけてから敵の列へ）
      const spin = Math.sign(wrap(ang(f0.clone().negate()) - ang(r0.clone().multiplyScalar(hs)))) || 1;
      // いつもの引きの画のまま、敵の前へ跳びこむ
      await this.dashTo(e, dest, { pose: POSES.ready, dur: 0.28, hop: 0.3 });
      this.face(e, t.home);
      // 立ち位置の前、剣と反対がわから顔へ：横へのびてふくらむ大剣が見えるように
      //   （剣は横へ水平に向くので、剣のがわから映すと切っ先がこちらを向いて短く見える。敵は画面のうしろ）
      this.focus(e);
      this.setFov(46);
      this.setCam(dest.clone().addScaledVector(f0, 0.3).addScaledVector(r0, -hs * 1.5).add(V3(0, 0.75, 0)), dest.clone().addScaledVector(r0, hs * 0.45).add(V3(0, 0.5, 0)), { snap: true });
      const rot0 = g.rotation.y;
      // 切っ先がとどく長さ：いちばん遠い敵の体の中ほどまで。太刀すじの高さは敵の体の中ほど
      const reach = clamp(Math.max(...ts.map(x => Math.hypot(x.home.x - dest.x, x.home.z - dest.z) - x.model.radius * 0.35)), 1.5, 3.4);
      const yT = clamp(ts.reduce((a, x) => a + this.hitPoint(x.u).y, 0) / ts.length, 0.35, 0.75);
      // 剣は、体の中心から手を通って外へ、地面と平行に（切っ先が太刀すじの高さ）。剣の向きを決めてから swordAim が向ける
      const radial = () => { const v = m.handPos().sub(g.position); v.y = 0; return v.normalize(); };
      let blade = 0, sw = null;
      const pointer = () => {
        if (!sw) return;
        const hp = m.handPos();
        sw.dir.copy(radial()).multiplyScalar(Math.max(0.3, blade)).add(V3(0, yT - hp.y, 0)).normalize();
      };
      this.late.add(pointer);
      sw = this.swordAim(m); sw.aim = 0;
      // 構える：腰を落として、剣を持つ手を横へ。剣がぐんと大きくなる（ひと呼吸、回す向きと逆へ体をひねる）。にやり
      const face0 = m.face && m.face.expr;
      if (m.face) m.face.set('smug');
      Sfx.tone(240, 0.3, 'triangle', 0.05, 380);
      const b0 = m.tipPos().distanceTo(m.handPos()) / m.extras.hold.scale.x;
      const grow = clamp((reach - 0.32) / b0, 2.2, 4.4);
      this.tweenPose(m, SWING_BACK, 0.28);
      this.weaponGrow(m, grow, 0.32);
      await GFX.tween(0.32, k => {
        g.rotation.y = rot0 - spin * 0.35 * Ease.out(k);
        sw.aim = k; blade = b0 * lerp(1, grow, k);
      });
      for (let i = 0; i < 6; i++) this.fluffBits(m.tipPos(), V3((Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6));
      await GFX.delay(0.05);
      // うしろ上から：回る体と、扇の太刀すじと、なぎ払われる敵の列がいっしょに見えるように
      //   （真うしろだと、すぐ前の敵が子の頭にかくれる。剣と反対がわへずらす）
      const cx = ts.reduce((a, x) => a.add(x.home), V3()).multiplyScalar(1 / ts.length), mid = dest.clone().lerp(cx, 0.45);
      const wideX = Math.max(...ts.map(x => Math.abs(x.home.clone().sub(mid).dot(r0))));
      const back = 3.2 + wideX * 0.7;
      this.setFov(38);
      this.setCam(mid.clone().addScaledVector(f0, -back).addScaledVector(r0, -hs * 1.6).add(V3(0, 2.9 + wideX * 0.4, 0)), mid.clone().add(V3(0, 0.3, 0)), { snap: true });
      // ぐるりと一回転：うしろからだんだん速く回って、いちばん速いところで敵の列を通る
      Sfx.noise(0.55, 0.16, 1400);
      this.tweenPose(m, SWING_OUT, 0.15);
      const total = TAU + 0.35, th0 = ang(radial());
      const smear = this.swingSmear(g.position, { spin, r0: reach * 0.35, r1: reach + 0.15, y: yT, col: gold });
      // 切っ先が通る順（回しはじめから何ラジアンか）
      const pass = ts.map(x => ({ x, at: ((wrap(ang(x.home.clone().sub(dest)) - th0) * spin) % TAU + TAU) % TAU })).sort((a, b) => a.at - b.at);
      let pi = 0;
      await GFX.tween(0.5, k => {
        const p = total * k;
        g.rotation.y = rot0 - spin * 0.35 + spin * p;
        g.updateMatrixWorld(true);
        const rd = radial();
        smear.head = ang(rd);
        // 切っ先から、わた毛
        if (k > 0.3 && Math.random() < 0.8) this.fluffBits(m.tipPos(), V3().crossVectors(up, rd).multiplyScalar(spin * (0.5 + Math.random())).add(V3(0, 0.3, 0)));
        while (pi < pass.length && p >= pass[pi].at) { this.swingHit(pass[pi].x, rd, spin, gold, pass[pi].x === t ? 1 : 0.75); pi++; }
      }, Ease.in);
      Sfx.swing();
      // ふりぬいて、少し行きすぎてから構えにもどる。剣を元の大きさに
      smear.stop();
      GFX.tween(0.25, k => { g.rotation.y = rot0 + spin * 0.3 * Math.sin(k * Math.PI) * (1 - k * 0.5); }, Ease.out).then(() => { g.rotation.y = rot0; });
      this.tweenPose(m, POSES.ready, 0.25);
      GFX.delay(0.12).then(() => { sw.release(0.2).then(() => this.late.delete(pointer)); this.weaponGrow(m, 1, 0.25); if (m.face) m.face.set(face0 || 'neutral'); });
    },
  },
  // にゃんだー斬り：その場で大剣を右手で天へかかげると、刃の根もとから天へ光の柱がのびる。キメ顔を見せてから、その柱ごと振りおろして敵をまっぷたつ、
  //   地面に衝撃波がひろがる（柱が敵に当たったところで終わり、ダメージが入る）
  nyander: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home, col = '#ffd84a', up = V3(0, 1, 0);
      this.focus(e); this.face(e, t.home);
      this.hitGlow = 0.5;
      // 敵がわの斜め前、剣を持つ手のがわから低く見上げて：かかげた剣と、その刃から天へのびる柱
      //   （手は頭より少しうしろにあるので、手のがわから映すと柱が顔の横に立つ。真横からだと手が顔の手前に来て、柱が顔にかかる）
      const f0 = V3(t.home.x - h.x, 0, t.home.z - h.z).normalize(), r0 = V3(-f0.z, 0, f0.x);
      const side = h.x > 0.3 ? -1 : 1;
      m.group.updateMatrixWorld(true);
      const hs = Math.sign(m.handPos().sub(h).dot(r0)) || 1;   // 剣を持つ手は、体のどちらがわか
      this.setFov(40);
      this.setCam(h.clone().addScaledVector(f0, 4.2).addScaledVector(r0, hs * 2.0).add(V3(0, 0.45, 0)), h.clone().addScaledVector(r0, hs * 0.2).add(V3(0, 1.7, 0)), { snap: true });
      // 剣は柱の部品が向きを決める（はじめは今の向き。かかげながら、まっすぐ天へ）
      const pl = this.lightPillar(m, col, { w: 1, life: 4.5 });
      const d0 = pl.dir.clone();
      this.tweenPose(m, NYANDER_KIME, 0.25);
      await GFX.tween(0.25, k => pl.dir.copy(d0).lerp(up, k).normalize());
      this.weaponGrow(m, 1.6, 0.3);
      // 刃へ、光があつまる
      m.flash(col, 0.8);
      Sfx.tone(330, 0.6, 'triangle', 0.05, 330);
      await this.every(0.4, 12, () => {
        const tp = pl.base.clone().lerp(m.tipPos(), Math.random());
        for (let j = 0; j < 2; j++) {
          const a = Math.random() * Math.PI * 2, from = tp.clone().add(V3(Math.cos(a) * 1.2, (Math.random() - 0.3) * 1.2, Math.sin(a) * 1.2));
          this.p.emit(from, tp.clone().sub(from).multiplyScalar(2.6), hdr(col, 3), { life: 0.38, size: 0.12, drag: 0 });
        }
      });
      // 刃の根もとから、天へ光の柱
      Sfx.ult();
      this.fx.sprite(pl.base.clone(), col, 1.6, 0.35, { k: 3 });
      this.fx.ring(h.clone().add(V3(0, 0.05, 0)), col, { r: 2.0, life: 0.5, width: 0.14 });
      await GFX.tween(0.3, k => { pl.len = 14 * k; pl.w = 0.3 + 0.7 * k; }, Ease.out);
      // かかげたまま：柱のまわりを光の粒がのぼる
      await this.every(0.35, 7, () => {
        const b = pl.base;
        for (let j = 0; j < 3; j++) this.p.emit(b.clone().add(V3((Math.random() - 0.5) * 0.7, Math.random() * 4, (Math.random() - 0.5) * 0.7)), V3(0, 3 + Math.random() * 2, 0), hdr(col, 2.6), { life: 0.5, size: 0.1, drag: 0.5 });
      });
      // キメ顔：敵がわの前から、剣を持つ手のがわへ少し回って顔へ寄る
      //   （手は頭より少しうしろにあるので、手のがわへ回ると柱が顔の横へはなれる）。
      //   きりっとした顔で、目がきらり
      const face0 = m.face && m.face.expr;
      if (m.face) m.face.set('serious');
      const eye = m.eyePos(-1).add(m.eyePos(1)).multiplyScalar(0.5);
      const look = eye.clone().addScaledVector(r0, hs * 0.12).add(V3(0, -0.08, 0));
      // きらりは、剣と反対がわの目（柱にかくれない）
      const far = [-1, 1].find(k => m.eyePos(k).sub(eye).dot(r0) * hs < 0) || 1;
      const cam = eye.clone().addScaledVector(f0, 1.9).addScaledVector(r0, hs * 0.45).add(V3(0, -0.12, 0));
      pl.w = 0.45;
      this.setFov(34);
      this.setCam(cam, look, { snap: true });
      this.setCam(eye.clone().addScaledVector(f0, 1.55).addScaledVector(r0, hs * 0.38).add(V3(0, -0.1, 0)), look, { speed: 1.5 });   // ゆっくり寄る
      await this.every(0.75, 10, i => {
        const b = pl.base;
        for (let j = 0; j < 2; j++) this.p.emit(b.clone().add(V3((Math.random() - 0.5) * 0.4, Math.random() * 1.5, (Math.random() - 0.5) * 0.4)), V3(0, 2 + Math.random(), 0), hdr(col, 2.6), { life: 0.5, size: 0.06, drag: 0.5 });
        if (i === 4) { this.glint(m.eyePos(far), col, 0.32); Sfx.tone(1800, 0.15, 'triangle', 0.04, 400); }
      });
      // 横から引いて：柱をかかげた子と敵が並び、柱が弧をえがいて敵へ落ちるのが見えるように
      this.setFov(40); pl.w = 1;
      const p = this.hitPoint(t.u), mid = h.clone().lerp(t.home, 0.5);
      const span = h.distanceTo(t.home);
      this.setCam(mid.clone().addScaledVector(r0, side * (span * 1.25 + 2.5)).addScaledVector(f0, -0.8).add(V3(0, 2.6, 0)), mid.clone().add(V3(0, 2.4, 0)), { snap: true });
      const reach = () => pl.base.distanceTo(p) + 0.6;
      pl.len = span + 1.5;
      // すこしそって、ためる（剣と柱もうしろへかたむく）
      const back = up.clone().addScaledVector(f0, -0.3).normalize();
      this.tweenPose(m, { ...NYANDER_KIME, lean: -0.3, hipsY: -0.14 }, 0.35);
      await GFX.tween(0.35, k => pl.dir.copy(up).lerp(back, k).normalize(), Ease.out);
      await GFX.delay(0.08);
      // 振りおろす：剣と柱がひとつながりのまま弧をえがいて、敵の上へ。向きは、いまの手もとから敵へ（手が動いても行きすぎない）
      Sfx.swing();
      pl.depth = false;
      this.tweenPose(m, { ...POSES.cleave, armRx: -1.4, armLx: -1.4 }, 0.3);
      const L0 = pl.len;
      let last = 0;
      await GFX.tween(0.3, k => {
        const to = p.clone().sub(m.handPos()).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(back, to);
        pl.dir.copy(back).applyQuaternion(new THREE.Quaternion().slerp(q, k));
        pl.len = lerp(L0, reach(), k);
        // 柱の通り道に、光の粒の残像
        if (k - last > 0.06) {
          last = k;
          for (let i = 1; i <= 7; i++) this.p.emit(pl.base.clone().addScaledVector(pl.dir, pl.len * i / 7), V3(0, 0, 0), hdr(col, 2.4), { life: 0.35, size: 0.2, drag: 2 });
        }
      }, Ease.in);
      pl.dir.copy(p).sub(m.handPos()).normalize(); pl.len = reach();
      // 当たる：柱が太く光り、敵の足もとから衝撃波がひろがる
      Sfx.slam(); GFX.shake(0.55);
      GFX.tween(0.12, k => { pl.w = 1 + 0.15 * Math.sin(k * Math.PI); });
      GFX.delay(0.1).then(() => pl.end(0.3));
      this.shockwave(p, col, { r: 4 + t.model.radius });
      this.fx.shards(p, col, 14, 6);
      this.squash(t, 0.35);
      GFX.delay(0.5).then(async () => { await pl.release(0.2); this.weaponGrow(m, 1, 0.3); if (m.face) m.face.set(face0 || 'neutral'); });
      await GFX.delay(0.05);
    },
  },
  // ---------------- クロ（刀）：影と月。ひとりで戦ってきた、静かで速い太刀すじ ----------------
  // 黒爪：低く地をすべるように踏みこみ（通った道に残像）、ひとふりで三本の爪あと
  claw: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.6), from = m.group.position.clone();
      this.sideCam(dest, t, 1);
      this.face(e, dest);
      this.tweenPose(m, POSES.dash, 0.1);
      let n = 0;
      await GFX.tween(0.2, (k, p) => {
        m.group.position.lerpVectors(from, dest, k);
        if (n < 3 && p >= n * 0.3) { n++; this.afterimage(e, { life: 0.35, op: 0.5 }); }
      }, Ease.inOut);
      this.lastAttack.moved = true;
      this.face(e, t.home);
      await this.tweenPose(m, POSES.windup, 0.07);
      await this.sweep(m, POSES.strike, 0.08, KURO_SHADOW, { twist: -0.8 });
      const p = this.hitPoint(t.u);
      this.clawMarks(p, c.col, { angle: 1.0, size: 2.3, gap: 0.4, life: 0.42 });
      this.p.burst(p, hdr(KURO_SHADOW, 2.5), 14, { speed: 3, life: 0.4, size: 0.1, drag: 4 });
      this.squash(t, 0.12);
    },
  },
  // 孤高の剣：敵をにらむと金の目がきらり、黒い気がたちのぼる。ひと息に踏みこんで袈裟に斬り、刀をはらう
  lone: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home;
      this.focus(e); this.face(e, t.home);
      // 敵がわから、ななめに顔へ寄る（前から映すカメラは snap）
      this.setCam(V3(h.x + 0.9, 0.95, h.z - 2.2), V3(h.x, 0.75, h.z), { snap: true });
      await this.tweenPose(m, { ...POSES.ready, headX: 0.18, lean: 0.12 }, 0.2);
      Sfx.tone(70, 0.6, 'sawtooth', 0.05, 30);
      this.fx.ring(h.clone().add(V3(0, 0.05, 0)), KURO_SHADOW, { r: 1.2, life: 0.6, width: 0.12 });
      await this.every(0.45, 12, () => {
        const a = Math.random() * Math.PI * 2;
        this.p.emit(V3(h.x + Math.cos(a) * 0.4, 0.1, h.z + Math.sin(a) * 0.3), V3(0, 1.6 + Math.random(), 0), hdr(KURO_SHADOW, 2), { life: 0.6, size: 0.12 });
      });
      this.glare(e);
      await GFX.delay(0.3);
      // 横から：ひと息に踏みこみ、袈裟がけの大きな一太刀
      this.unfocus();
      const dest = this.meleeSpot(t, 0.7), mid = dest.clone().add(t.home).multiplyScalar(0.5);
      this.setCam(V3(mid.x + 2.6, 1.15, mid.z + 1.1), V3(mid.x, 0.75, mid.z), { snap: true });
      await this.dashTo(e, dest, { pose: POSES.windup, dur: 0.16, hop: 0.1 });
      this.face(e, t.home);
      await this.sweep(m, POSES.strike, 0.1, c.col, { twist: -0.9, n: 5 });
      const p = this.hitPoint(t.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: 3.4, angle: -0.85 });
      this.fx.slash(p, KURO_SHADOW, { cam: this.camera, size: 2.8, angle: -0.85, life: 0.45 });
      GFX.shake(0.18);
      this.squash(t, 0.2);
      await GFX.delay(0.15);
      // 血ぶり：刀を横へはらって、しずくを切る
      await this.tweenPose(m, POSES.chiburi, 0.12);
      const tp = m.tipPos();
      for (let i = 0; i < 6; i++) this.p.emit(tp, V3(0.8 + Math.random(), 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6), hdr(c.col, 1.5), { life: 0.4, size: 0.05, grav: 6, drag: 0.5 });
    },
  },
  // 月影一閃：画面が夜に沈み、月を背に居合の構え。光が一閃してクロが消え、敵の列の手前を月の光の線を引いて駆けぬける。
  //   列の端で、背を向けたまま刀をおさめる。ちん、と鳴ったとき、うしろの敵がみんな斬れる
  issen: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter();
      const x0 = Math.min(...ts.map(t => t.home.x - t.model.radius)) - 1.3, x1 = Math.max(...ts.map(t => t.home.x + t.model.radius)) + 1.3;
      const z = Math.max(...ts.map(t => t.home.z + t.model.radius)) + 0.8;
      const at = (x, yy, zz) => V3(h.x + x, yy, h.z + zz);
      // 刀をおさめる向き：左の腰からうしろ下へ（刃が体のかげにかくれて、鞘におさまって見える）
      const sheathDir = () => {
        const r = m.group.rotation.y, f = V3(Math.sin(r), 0, Math.cos(r));
        return f.clone().negate().add(V3(f.z * 0.3, -0.35, -f.x * 0.3)).normalize();
      };
      // 構えを pose へ、刀の向きを鞘のほうへ、いっしょに寄せる
      const toSheath = (aim, pose, dur, ease) => {
        const from = { ...m.pose }, d0 = aim.dir.clone(), d1 = sheathDir();
        return GFX.tween(dur, k => {
          for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], pose[key] || 0, k);
          aim.dir.copy(d0).lerp(d1, k).normalize();
        }, ease);
      };
      this.hitGlow = 0.15;   // 斬れたときの命中の光で、画面が白く飛ばないように（光の線と、斬れた月の色の光を見せる）
      this.breakGlow = 0.15;   // いっせいに弱点撃破になっても（夜に沈めた暗い画面では、撃破の白いフラッシュが少しでも霧のように浮く。光が何体ぶんも重なると、斬れたところが白くうもれる）
      this.focus(e); this.face(e, cen);
      // 夜に沈める：暗く青く、色もすこし抜き、画面のふちを落とす（明るい草原でも夜に見えるように）。クロが持ち場へ戻りはじめるまで
      const U = GFX.grade.uniforms;
      const night = k => GFX.tween(0.5, t => { const f = k ? t : 1 - t; U.desat.value = 0.4 * f; U.vignette.value = VIGNETTE + 0.6 * f; }, Ease.inOut, true);
      this.dim(1, 0.5, [0.34, 0.38, 0.64]); night(1);
      const moon = this.issenMoon();
      // どの画も、大きな敵に合わせて引かない（引くとクロが小さくなる。大きな敵は、うしろで画からはみ出させる）
      this.fit = null;
      // ① 構え：右前の下から、月を背に。腰を落として鞘の柄に手をかけ、カメラはじわりと寄る
      const c0 = at(1.15, 0.5, -2.4), c1 = at(1.0, 0.52, -2.1), l0 = at(0, 0.72, 0), l1 = at(0.02, 0.74, 0);
      moon.place(c0, l0, -0.22, 0.2);
      this.rail(1.1, c0, c1, l0, l1, { ease: Ease.out, fov0: 38, fov1: 35 });
      if (m.face) m.face.set('serious');
      Sfx.tone(60, 0.9, 'sawtooth', 0.05, 20);
      this.every(1.1, 24, () => this.p.emit(at((Math.random() - 0.5) * 1.6, 0.05, (Math.random() - 0.5) * 1.2), V3((Math.random() - 0.5) * 0.2, 0.45 + Math.random() * 0.4, 0), hdr(MOON, 2), { life: 1.1, size: 0.035, drag: 0.3 }));
      let aim = this.swordAim(m);
      await toSheath(aim, POSES.iai, 0.3);
      // 構えたまま、ひと吹きの風：月の光の粒が、画面の右から左へ流れていく（抜く前の、しんとした間）
      const wr = V3().subVectors(c1, l1).cross(V3(0, 1, 0)).setY(0).normalize();   // カメラから見て右
      this.every(0.45, 14, () => this.p.emit(at(0, 0.15 + Math.random() * 0.9, 0).addScaledVector(wr, 0.9 + Math.random() * 0.4).add(V3(0, 0, (Math.random() - 0.5) * 0.6)),
        wr.clone().multiplyScalar(-1.6 - Math.random() * 0.8).setY(0.15), hdr(MOON, 1.8), { life: 0.9, size: 0.03, drag: 0.2 }));
      await GFX.delay(0.45);
      // 鯉口を切る：柄元と、金の目がきらり
      this.glint(m.handPos(), MOON, 0.4);
      for (const k of [-1, 1]) this.glint(m.eyePos(k), '#ffd24a', 0.12);
      Sfx.tone(1400, 0.04, 'square', 0.03); Sfx.tone(1800, 0.15, 'triangle', 0.04, 400);
      await GFX.delay(0.35);
      // ② 一閃：画面を横一文字の光が走り、クロは消える（構えの影がほんの一瞬残り、月の光の粒になってほどける）
      aim.stop();
      const chest = this.hitPoint(e.u);   // 光は胸の高さを走る（抜く手の高さだと、この画では画面のいちばん下、仲間の札のうしろを通ってしまう）
      Sfx.swing(); Sfx.tone(4200, 0.25, 'sine', 0.035, -2600);
      this.afterimage(e, { life: 0.35, op: 0.55, depth: true });
      this.p.burst(chest, hdr(KURO_SHADOW, 2), 18, { speed: 2.2, life: 0.4, size: 0.12 });
      for (let i = 0; i < 18; i++) this.p.emit(at((Math.random() - 0.5) * 0.6, 0.1 + Math.random() * m.height, (Math.random() - 0.5) * 0.4), V3((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.6, 0), hdr(MOON, 2), { life: 0.6, size: 0.035, drag: 1 });
      m.group.visible = false;
      const fi = this.fx.items.length;
      this.breakLine(chest, MOON, { angle: 0.03, len: 5, w: 0.035, dur: 0.07, hold: 0.25 });
      const flash = this.fx.items[fi] && this.fx.items[fi].obj;   // 画面にはりついた線なので、画を切りかえたら消す
      this.aberr(0.025, 0.3);
      await GFX.delay(0.24);
      if (flash) flash.visible = false;
      // ③ 駆けぬける：敵の列の手前を、左から右へ。カメラは列の手前の低い所から、クロより遅れて横へ流れる。
      //   クロは画の左から右へ駆けぬけ、そのうしろを敵の列が流れていく。刀は体のうしろへ水平に流し、その切っ先が、敵を横切る月の光の線を引いていく
      const a = V3(x0, 0, z), b = V3(x1, 0, z), cz = z + 3.1;
      const p0 = V3(x0 + 1.3, 0.62, cz), p1 = V3(Math.max(x0 + 1.3, x1 - 1.45), 0.62, cz);
      const look = (p, o = V3()) => o.set(p.x + 0.25, 0.58, z - 1.2);
      this.cut(p0, look(p0), { fov: 40 });
      moon.place(this.camPos, this.camLook, 0.3, 0.24);
      m.group.visible = true; m.group.position.copy(a); this.face(e, b); m.setPose(ISSEN_RUN);
      aim = this.swordAim(m); aim.dir.set(a.x - b.x, 0, a.z - b.z).normalize().setY(0.08);   // 切っ先がすこし上がって、線が敵の腰を通る
      this.p.burst(this.hitPoint(e.u), hdr(KURO_SHADOW, 2), 14, { speed: 2, life: 0.35, size: 0.12 });
      this.lastAttack.moved = true;
      Sfx.noise(0.35, 0.2, 5000);
      const passed = new Set(), cp = V3(), cl = V3(), ghosts = GFX.low ? 6 : 10; let n = 0, dust = 0, line = null;   // 残像は一体ごとにモデルを組むので、軽量の画質では少なく
      // 切っ先の位置は、骨と刀の向きが決まったあと（late）に読む。線は走りはじめの切っ先から、いまの切っ先まで
      const trace = () => {
        const tp = m.tipPos();
        if (!line) line = this.moonLine(tp, MOON, { pop: 0.35 });   // ちんではじけるとき、太らせすぎると手前の画で白い霧の帯になって敵がうもれる
        line.to(tp);
        for (const t of ts) if (!passed.has(t) && tp.x >= t.home.x) { passed.add(t); this.glint(tp, MOON, 0.4); }   // 通りすぎざまの、切っ先の光
      };
      this.late.add(trace);
      await GFX.tween(0.4, (k, p) => {
        m.group.position.lerpVectors(a, b, k);
        cp.lerpVectors(p0, p1, k);
        this.setCam(cp, look(cp, cl), { snap: true });
        if (n < ghosts && p >= n / ghosts) { n++; this.afterimage(e, { life: 0.4, op: 0.5, depth: true, back: 0.5 }); }   // 光の線より奥へ（手前だと、残像の刀や手の形に線が欠ける）
        if (dust < 14 && p >= dust / 14) {   // 足もとから、うしろへ舞う土けむり
          dust++;
          const g = m.group.position;
          this.p.emit(V3(g.x, 0.04, g.z + (Math.random() - 0.5) * 0.2), V3(-0.8 - Math.random(), 0.25 + Math.random() * 0.35, (Math.random() - 0.5) * 0.3), hdr('#8a84a8', 1.2), { life: 0.45, size: 0.1, drag: 3 });
        }
      }, k => 1 - (1 - k) * (1 - k));
      // 列の端で、足をすべらせて止まる。刀はうしろへ流したまま、線の端も切っ先についていく
      const b2 = b.clone().add(V3(0.35, 0, 0));
      this.p.burst(V3(b.x, 0.05, b.z), '#8a84a8', 14, { speed: 1.6, up: 0.6, life: 0.45, size: 0.1, drag: 3 });
      GFX.tween(0.16, k => m.group.position.lerpVectors(b, b2, k), Ease.out);
      this.tweenPose(m, ULT_POSES.kuro.pose, 0.16);
      await GFX.delay(0.3);
      // ④ 残心：敵に背を向けたまま（顔が見えるよう、すこしカメラのほうへ）。うしろの敵には、まだ何も起きない
      m.group.rotation.y = 1.0;
      const c2 = V3(b2.x + 1.2, 0.55, z + 2.2), l2 = V3(b2.x - 1.5, 0.9, z - 0.6);
      this.cut(c2, l2, { fov: 38 });
      moon.place(this.camPos, this.camLook, -0.3, 0.22);
      this.rail(0.95, c2, c2.clone().lerp(l2, 0.06), l2, l2, { fov0: 38, fov1: 36 });   // ちんまで
      this.every(0.9, 12, () => this.p.emit(V3(b2.x - Math.random() * 3, 0.3 + Math.random() * 1.4, z - Math.random() * 1.5), V3(0.25, 0.08, 0), hdr(MOON, 1.8), { life: 1.2, size: 0.03, drag: 0 }));
      await GFX.delay(0.45);
      // 刀をおさめる：ゆっくり腰へ、さいごはすっと。ちん。刀が線をはなれ、線はその場に残る
      this.late.delete(trace);
      await toSheath(aim, ISSEN_NOTO, 0.5, Ease.in);
      Sfx.tone(2400, 0.14, 'triangle', 0.06); Sfx.tone(3200, 0.3, 'sine', 0.035, 0, 0.03);
      this.glint(m.handPos(), MOON, 0.2);   // 寄りの画で手がカメラに近いので、小さく
      if (m.face) m.face.shut = true;
      // ⑤ ちん、と鳴ったとき、みんなが斬れる。一瞬、時がとまったように遅くなり、カメラがぐっと寄る
      line.end(); moon.fade();
      GFX.slowmo(0.3, 0.4);
      const fov = this.camera.fov; let punch = true;   // 引きの画へ切りかえたら（stay）、寄せるのをやめる
      GFX.tween(0.45, k => { if (punch) this.setFov(fov - 2.5 * (1 - k) * (1 - k)); }, Ease.linear, true);
      const C = this.camera.position.clone(), A = line.a, Z = line.b, cross = (x, z, t) => (x - C.x) * (t.home.z - C.z) - (z - C.z) * (t.home.x - C.x);
      // クロが駆けぬけた順（左から）に、ほんのすこしずつずれて斬れる（そろいすぎると作りものに見える）
      [...ts].sort((p, q) => p.home.x - q.home.x).forEach((t, i) => GFX.delay(i * 0.025).then(() => {
        // 上から見て、カメラから敵へ向かう線が光の線と交わるところ（画面で、光の線が敵を横切って見えるところ）
        const c0 = cross(A.x, A.z, t), c1 = cross(Z.x, Z.z, t), p = A.clone().lerp(Z, clamp(c0 / (c0 - c1 || 1), 0, 1));
        const ang = this.screenAngle(p.clone().add(V3(-0.5, 0, 0)), p.clone().add(V3(0.5, 0, 0)));
        this.fx.slash(p, MOON, { cam: this.camera, size: 2.4, angle: ang, life: 0.4, sym: true });
        this.p.burst(p, hdr(MOON, 2.2), 26, { speed: 3, spread: 0.4, life: 0.6, size: 0.06, drag: 3 });   // 斬れたところから、月の光の粒が横へ散る
        this.squash(t, 0.3);
        // 太刀が通りぬけた向き（右）へ、体がぐらりと持っていかれて戻る
        const g = t.model.group, gx = g.position.x;
        GFX.tween(0.45, k => { const s = Math.sin(k * Math.PI) * (1 - k); g.position.x = gx + s * 0.16; g.rotation.z = -s * 0.12; }, Ease.out)
          .then(() => { g.position.x = gx; g.rotation.z = 0; });
      }));
      Sfx.noise(0.45, 0.3, 4200);
      GFX.shake(0.22); this.aberr(0.02, 0.35);
      // 刀は鞘に、目は閉じたまま。持ち場へ戻りはじめたら（attackEnd）、いつもの構えへ。
      //   カメラは引きの画へ切りかえる（寄りの画からなめらかに引くと、戦場の端の物の中をカメラが通る）
      const stay = () => {
        const moved = m.group.position.distanceTo(b2) >= 0.02;
        if (!moved && stay.t-- > 0) return;
        this.late.delete(stay); aim.release(0.2); punch = false; if (m.face) m.face.shut = false;
        if (moved) { this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook); }   // 仲間も、ここで戻る
        this.dim(0, 0.5); night(0);
      };
      stay.t = 300; this.late.add(stay);
    },
  },
  // 受け流し：木刀を横に構えて、敵の打ちこみを受ける。火花が散って少し押され、そのまま返す刀で斬りあげる
  parry: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.75), wood = '#ffe0a0';
      this.sideCam(dest, t, 1);
      await this.dashTo(e, dest, { pose: POSES.ready, dur: 0.26, hop: 0.2 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.guard, 0.1);
      // 敵が打ちこんでくる
      const g = t.model.group, z0 = t.home.z;
      await GFX.tween(0.12, k => { g.position.z = z0 + k * 0.35; }, Ease.in);
      const tp = m.tipPos().lerp(m.handPos(), 0.4);
      Sfx.tone(1500, 0.14, 'square', 0.04, -300); Sfx.tone(2300, 0.1, 'triangle', 0.04);
      this.p.burst(tp, hdr(wood, 3), 22, { speed: 5, life: 0.35, size: 0.06, drag: 3 });
      this.fx.sprite(tp, '#ffffff', 0.8, 0.15, { k: 4 });
      GFX.shake(0.08);
      const back = dest.clone().add(V3(0, 0, 0.22));
      GFX.tween(0.14, k => { g.position.z = z0 + 0.35 * (1 - k); });
      await GFX.tween(0.1, k => { m.group.position.lerpVectors(dest, back, k); }, Ease.out);
      // 受けた力のまま、返す刀で斬りあげる
      await this.sweep(m, POSES.strike2, 0.09, wood, { n: 4 });
      const p = this.hitPoint(t.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: 2.6, angle: -0.6 });
      this.fx.ring(p, wood, { r: 1.3, life: 0.35, face: this.camera.position, width: 0.08 });
      this.squash(t, 0.15);
    },
  },
  // 不動の壁：木刀を地面に突き立てると、仲間の前に壁が立ち、地を這う衝撃が敵のみんなへ走る
  wall: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), wood = '#ffe0a0';
      this.focus(e); this.face(e, cen);
      // 横から：木刀を立てて、地面へ突き立てる
      this.setCam(V3(h.x + 3.0, 1.0, h.z - 0.9), V3(h.x, 0.7, h.z - 0.4), { snap: true });
      await this.tweenPose(m, POSES.swordUp, 0.22);
      m.flash(wood, 0.8);
      await GFX.delay(0.15);
      await this.tweenPose(m, POSES.plant, 0.08);
      Sfx.slam(); GFX.shake(0.3);
      const g0 = h.clone().add(V3(0, 0.05, -0.5));
      this.fx.ring(g0, wood, { r: 2.4, life: 0.5, width: 0.2 });
      this.p.burst(g0, '#d8c8a8', 30, { speed: 3.5, up: 1, life: 0.6, size: 0.12, drag: 4 });
      await GFX.delay(0.25);
      // うしろ上から：仲間の前に壁が立つ
      this.unfocus();
      this.setCam(V3(h.x + 1.2, 2.3, h.z + 3.4), V3(h.x, 0.6, h.z - 1.5), { snap: true });
      Sfx.shield();
      const xs = [...this.ents.values()].filter(x => x.ally).map(x => x.home.x);
      this.barrier(V3((Math.min(...xs) + Math.max(...xs)) / 2, 0, h.z - 0.75), Math.max(...xs) - Math.min(...xs) + 2.0, wood, 2.2);
      await GFX.delay(0.4);
      // 衝撃が地面を割って走り、敵の足もとから土を突きあげる
      this.setCam(V3(cen.x + 1.5, 3.4, h.z + 4.5), V3(cen.x, 0.5, cen.z + 0.5), { speed: 4 });
      Sfx.slam();
      await Promise.all(ts.map(t => {
        const g1 = t.home.clone().add(V3(0, 0.05, 0));
        return this.every(0.35, 9, i => {
          const q = g0.clone().lerp(g1, (i + 1) / 9);
          this.p.burst(q, '#c8b898', 10, { speed: 1.5, up: 3, life: 0.6, size: 0.16, grav: 6 });
          this.fx.ring(q, wood, { r: 0.6, life: 0.3, width: 0.1 });
        }).then(() => {
          this.p.burst(g1, '#c8b898', 40, { speed: 2.5, up: 5, life: 0.8, size: 0.2, grav: 9 });
          this.fx.ring(g1, wood, { r: 2, life: 0.4, width: 0.15 });
          this.squash(t, 0.3);
        });
      }));
      GFX.shake(0.25);
      GFX.delay(0.2).then(() => this.tweenPose(m, POSES.ready, 0.3));
    },
  },
  // 二連：右の小太刀、左の小太刀と続けて、X の字に斬る
  twin: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.6);
      this.sideCam(dest, t, 1);
      await this.dashTo(e, dest, { pose: POSES.windup, dur: 0.22, hop: 0.25 });
      this.face(e, t.home);
      await this.sweep(m, POSES.strike, 0.08, TWIN, { twist: -0.7 });
      this.fx.slash(this.hitPoint(t.u), c.col, { cam: this.camera, size: 2.2, angle: 0.75, life: 0.45 });
      this.squash(t, 0.08);
    },
    async restrike(e, te, i, c) {
      const m = e.model;
      this.face(e, te.home);
      await this.tweenPose(m, POSES.offStrike, 0.08);
      const p = this.hitPoint(te.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: 2.2, angle: -0.75 });
      this.glint(p, TWIN, 0.6);
      this.squash(te, 0.1);
    },
  },
  // 三連影：敵のまわりを、影から影へ跳びうつりながら三度斬る。斬った場所には残像が残り、最後は三人のクロが敵をかこむ
  triple: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model;
      this.setCam(V3(t.home.x + 0.8, 2.0, t.home.z + t.model.radius + 4.2), V3(t.home.x, 0.7, t.home.z), { speed: 6 });
      await this.dashTo(e, this.ringSpot(t, -0.85), { pose: POSES.windup, dur: 0.22, hop: 0.3 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.strike, 0.07);
      this.fx.slash(this.hitPoint(t.u), c.col, { cam: this.camera, size: 2.2, angle: 0.6 });
    },
    async restrike(e, te, i, c) {
      const m = e.model, last = i === 2;
      this.afterimage(e, { life: 0.9, op: 0.8 });
      this.p.burst(this.hitPoint(e.u), hdr(KURO_SHADOW, 2), 12, { speed: 2, life: 0.35, size: 0.12 });
      Sfx.tone(300, 0.08, 'sine', 0.04, 500);
      m.group.position.copy(this.ringSpot(te, last ? 0 : 0.85));
      if (last) m.group.position.y = 1.1;
      this.face(e, te.home);
      m.setPose(last ? POSES.jump : POSES.windup);
      this.p.burst(this.hitPoint(e.u), hdr(KURO_SHADOW, 2), 12, { speed: 2, life: 0.35, size: 0.12 });
      await GFX.delay(0.05);
      const p = this.hitPoint(te.u);
      if (last) {
        GFX.tween(0.12, k => { m.group.position.y = 1.1 * (1 - k); }, Ease.in);
        await this.tweenPose(m, POSES.cleave, 0.1);
        this.fx.slash(p, c.col, { cam: this.camera, size: 2.8, angle: Math.PI / 2 - 0.15 });
        this.fx.ring(te.home.clone().add(V3(0, 0.05, 0)), KURO_SHADOW, { r: 2.2, life: 0.45, width: 0.15 });
      } else {
        await this.tweenPose(m, POSES.strike2, 0.07);
        this.fx.slash(p, c.col, { cam: this.camera, size: 2.2, angle: -0.6 });
      }
      this.squash(te, 0.1);
    },
  },
  // 月の爪：踏みこんで、月の光の三日月で斬る。傷口から赤いしずくが散る
  moonClaw: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, dest = this.meleeSpot(t, 0.6);
      this.sideCam(dest, t, 1);
      await this.dashTo(e, dest, { pose: POSES.windup, dur: 0.24, hop: 0.3 });
      this.face(e, t.home);
      await this.sweep(m, POSES.strike, 0.1, MOON, { twist: -0.8 });
      const p = this.hitPoint(t.u);
      this.crescent(p, MOON, { r: 1.1, angle: -0.45 });
      this.fx.slash(p, c.col, { cam: this.camera, size: 1.6, angle: 0.9, life: 0.25 });
      this.bleed(p);
      this.squash(t, 0.12);
    },
  },
  // 月影斬り：足もとの影に沈み、影だけが地面をすべって敵の足もとへ。敵の影から跳びだして三日月に斬りあげ、にらみつける
  moonCut: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home, dest = this.meleeSpot(t, 0.55), mid = h.clone().lerp(dest, 0.55);
      this.focus(e);
      this.setCam(V3(mid.x + 6.2, 1.7, mid.z + 1.2), V3(mid.x, 0.5, mid.z - 0.2), { snap: true });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.slam, 0.15);
      const pool = this.shadowPool(h, 0.75, 1.3);
      Sfx.tone(180, 0.35, 'sine', 0.05, -120);
      await GFX.tween(0.24, k => { m.group.position.y = -1.4 * k; }, Ease.in);
      this.lastAttack.moved = true;
      // 影が地面をすべる
      await GFX.tween(0.3, k => {
        pool.position.set(lerp(h.x, dest.x, k), 0.03, lerp(h.z, dest.z, k));
        for (let i = 0; i < 3; i++) this.p.emit(pool.position.clone().add(V3((Math.random() - 0.5) * 0.8, 0.05, (Math.random() - 0.5) * 0.5)), V3(0, 1.2, 0), hdr(KURO_SHADOW, 2), { life: 0.4, size: 0.1 });
      }, Ease.inOut);
      // 敵の影から、三日月に斬りあげて跳びだす
      m.group.position.set(dest.x, -1.4, dest.z); this.face(e, t.home);
      m.setPose(POSES.windup);
      Sfx.swing();
      const up = GFX.tween(0.16, k => { m.group.position.y = lerp(-1.4, 0.6, k); }, Ease.out);
      await this.sweep(m, POSES.strike2, 0.14, MOON, { n: 5 });
      const p = this.hitPoint(t.u);
      this.crescent(p, MOON, { r: 1.6, angle: Math.PI / 2 + 0.3, life: 0.5 });
      this.bleed(p, 22);
      this.squash(t, 0.2);
      await up;
      await GFX.tween(0.16, k => { m.group.position.y = 0.6 * (1 - k); }, Ease.in);
      this.tweenPose(m, { ...POSES.ready, headX: 0.15 }, 0.15);
      this.glare(e);   // 仲間は attackEnd の wide で戻る
    },
  },
  // 満月：踏みきりから斬りおわりまで、カメラを切らない一続きの動き。
  //   うしろの低い所から踏みきりを見送り、跳ぶクロを追って見上げると、月。ひとふりで月の光を刀がさらい、三日月の斬撃になる →
  //   斬撃とクロがいっしょに急降下（カメラも追って見おろす）、そのまま敵の列へ → 着地して、返す刀で左へ駆けぬけ、足を止めずに敵のまわりをひとまわり →
  //   輪が閉じて光が満ち、刀をはらうと、ほどけてみんなが斬れる。
  //   動きはぜんぶ、ひとつの時計（t 秒）で決める。クロの道のり・カメラ・刃先・光が、いつもつながっているように。月は空の画だけに出す
  fullMoon: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), low = GFX.low, U = GFX.grade.uniforms, B = GFX.bloom, bloom = this.bloomStrength, g = m.group;
      const wide = Math.max(...ts.map(t => Math.abs(t.home.x - cen.x) + t.model.radius)), topH = Math.max(...ts.map(t => this.foeTop(t)));
      this.hitGlow = 0.2; this.breakGlow = 0.15; this.hitRing = false;   // 夜の画なので、命中と弱点撃破の白い光をおさえる
      this.fit = null;   // 大きな敵に合わせた引きは、下で自分で決める
      this.focus(e); this.lastAttack.moved = true;
      if (m.face) { m.face.set('serious'); m.face.blinkT = m.face.closed ? 0 : 3; }   // 月の前でまばたきさせない（金の目を見せる）

      // ---- 時刻（秒）：踏みきり・頂点・ふる・急降下・斬撃が届く・着地・駆けだす・止まる・満ちる・はらう
      const T = { jump: 0.34, top: 0.84, cut: 1.16, dive: 1.4, hit: 1.7, land: 1.74, run: 1.93, stop: 2.74, full: 2.92, flick: 3.02, end: 3.11 };
      const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1), smooth = k => k * k * (3 - 2 * k), near = (rate, dt) => 1 - Math.exp(-rate * dt);

      // ---- 場所
      const C = V3(cen.x, 0, cen.z), waist = clamp(topH * 0.5, 0.6, 1.9);
      // 円は、体の足もと（雲などの台もふくめて）より外へ。中に入ると、かくれて見えない
      const bx = new THREE.Box3(), foot = Math.max(...ts.map(t => { bx.makeEmpty(); t.model.inner.traverse(o => { if (o.isMesh && o.visible) { const b = new THREE.Box3().setFromObject(o); if (b.min.y < 0.35) bx.union(b); } }); return bx.isEmpty() ? 0 : Math.max(bx.max.x - C.x, C.x - bx.min.x); }));
      const R = Math.max(2.1, wide + 0.9, Math.min(foot + 0.45, 3.4)), Rz = Math.min(R, Math.max(2.5, R * 0.85)), front = C.z + Math.max(...ts.map(t => t.home.z - C.z + t.model.radius)) + 0.55;
      const top = V3(lerp(h.x, C.x, 0.35), 4.1, h.z - 1.3);                          // 跳んだ頂点（足もと）
      const A = V3(C.x + R * 0.62, 0, front + 0.5), A2 = A.clone().add(V3(0.45, 0, 0.12));   // 着地する所と、すべって止まる所
      const ga = Math.PI + 1.04, out = 0.34, onRing = (a, o) => o.set(C.x + Math.cos(a) * (R + out), 0, C.z - Math.sin(a) * (Rz + out));   // 円の上の角度は、画面の右が 0、奥まわりに π で左。クロは円の少し外を走り、刃先が円の上を通る
      const Q = onRing(ga, V3()), tan0 = V3(Math.sin(ga) * (R + out), 0, Math.cos(ga) * (Rz + out)).normalize(), K = Q.clone().addScaledVector(tan0, -2.4);   // 駆けだしは、円のはじまりへ、円にそう向きで入る
      const dash = (k, o) => o.set(0, 0, 0).addScaledVector(A2, (1 - k) ** 2).addScaledVector(K, 2 * k * (1 - k)).addScaledVector(Q, k * k);
      let Ld = 0; { const p = V3(), q = A2.clone(); for (let i = 1; i <= 12; i++) { dash(i / 12, p); Ld += p.distanceTo(q); q.copy(p); } }
      const Lr = Math.PI * (R + Rz + 2 * out), kd = Ld / (Ld + Lr);
      const pace = u => { const a = 0.14, b = 0.3, n = 1 - (a + b) / 2; return (u < a ? u * u / (2 * a) : u < 1 - b ? u - a / 2 : n - (1 - u) ** 2 / (2 * b)) / n; };   // 駆けだしで加速し、おわりは足をすべらせて止まる

      // ---- カメラ：うしろの低い所 → 跳んだクロを追って見上げる → 斬撃を追って見おろす → 敵がわの引き
      const tanF = Math.tan(19 * Math.PI / 180), far = Math.max((topH + 1.9) / 2 / tanF, (R + 0.7) / tanF / this.camera.aspect) + Rz;
      const look = V3(C.x, topH * 0.37 + 0.02, C.z + 0.4), eye = V3(C.x + far * 0.14, 1.3 + far * 0.25, C.z + far);
      const sc = V3(top.x + 0.3, 1.35, h.z + 2.75), sl = V3(top.x + 0.15, top.y + 0.5, top.z);
      const keys = [
        [0, V3(h.x + 1.7, 1.15, h.z + 3.5), V3(h.x + 0.5, 0.42, h.z - 1), 40],
        [T.jump, V3(h.x + 1.45, 0.85, h.z + 3.2), V3(h.x + 0.4, 0.4, h.z - 1), 39],
        [T.top + 0.02, sc, sl, 38],
        [T.dive - 0.04, sc.clone().add(V3(-0.12, 0.12, -0.32)), sl.clone().add(V3(0.05, -0.1, 0)), 37],
        [T.hit - 0.02, eye, look, 38],
        [T.end + 0.12, eye.clone().lerp(look, 0.09).add(V3(-far * 0.09, 0, 0)), look, 37],
      ];
      const cp = V3(), cl = V3(), camAt = t => {
        let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
        const [t0, p0, l0, f0] = keys[i], [t1, p1, l1, f1] = keys[i + 1], x = seg(t, t0, t1), k = i === 1 ? 1 - (1 - x) ** 2.2 : i === 2 ? x : i === 3 ? smooth(x ** 1.25) : i === 4 ? 1 - (1 - x) ** 1.6 : smooth(x);
        this.setCam(cp.lerpVectors(p0, p1, k), cl.lerpVectors(l0, l1, k), { snap: true }); this.setFov(lerp(f0, f1, k));
      };
      this.roll = 0; camAt(0);
      // 空の画と敵がわの画の、画面の右と上（まだカメラがそこにいなくても使えるように、計算しておく）
      const axes = (p, l, a) => { const d = l.clone().sub(p).normalize(), x = V3().crossVectors(d, V3(0, 1, 0)).normalize(), y = V3().crossVectors(x, d); return { x: x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), y: y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)), d }; };
      const S = axes(sc, sl, 0);

      // ---- 夜がおりる。月は遠い空の一点に止めておき、カメラが見上げると、上からあらわれる
      const NIGHT = [0.24, 0.29, 0.6], night = k => { U.desat.value = 0.35 * k; U.vignette.value = VIGNETTE + 0.6 * k; };
      this.dim(1, T.jump, [0.3, 0.36, 0.68]);
      B.strength = 0.015;   // 月は、夜の暗さを打ち消したぶん明るいので、にじみをほぼ切る（白くかすんで、影絵がぼけないように）
      const sky = this.moonSky(sc.clone().add(sl.clone().addScaledVector(S.x, 0.3).addScaledVector(S.y, 0.3).sub(sc).multiplyScalar(16)), 0.86, m);
      const bars = v => { for (const x of this.ents.values()) if (!x.ally && x.u.el) x.u.el.style.visibility = v; };   // 空を見上げる画では、敵の名前と HP のバーを出さない
      let veiled = false;
      const veil = k => { sky.u.op.value = k; if ((k > 0.35) !== veiled) { veiled = !veiled; bars(veiled ? 'hidden' : ''); this.p.points.visible = !veiled; } };   // ほたるなど景色の粒も、夜空の手前に大きくぼけて映るのでかくす

      // ---- 刀と体：どれも目あてへなめらかに寄せる（姿勢が一瞬で切りかわらないように）
      const aim = this.swordAim(m), want = V3(0.5, -0.15, 0.85).normalize(), body = V3(0, m.height * 0.5, 0), pos = h.clone(), prev = h.clone(), vel = V3(), tmp = V3();
      this.weaponGrow(m, 1.25, T.jump);
      let yaw = Math.PI, roll = 0, sq = 0; const s0 = g.scale.clone(); const qr = new THREE.Quaternion(), qy = new THREE.Quaternion(), UP = V3(0, 1, 0);
      const poseTo = (P, k, x) => { for (const key of POSE_KEYS) m.pose[key] = lerp(m.pose[key] || 0, (P[key] || 0) + (x && x[key] || 0), k); };
      const turn = (a, k) => { yaw += Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)) * k; };
      const dust = (p, n, sp) => this.p.burst(p.clone().setY(0.08), hdr('#8a84a8', 1.1), low ? n >> 1 : n, { speed: sp, up: 0.4, life: 0.5, size: 0.11, drag: 3 });
      const foeHit = amt => { for (const t of ts) { this.squash(t, amt); this.p.burst(this.hitPoint(t.u), hdr('#ffdf9a', 2), low ? 4 : 9, { speed: 3.4, life: 0.45, size: 0.05, drag: 3 }); } };

      // ---- 光の斬撃（どれも、クロの動きに合わせて手で進める）
      let wave = null, back = null, ring = null, ghost = 0;
      const w0 = V3(), w1 = V3(), q0 = new THREE.Quaternion(), F = axes(eye, look, -1.38), R0 = 1.7, R1 = R * 1.12, fall = V3();
      w1.set(C.x, waist + 0.05, front).addScaledVector(F.x, -R1 * 0.93);

      // ---- 出来事（時刻が来たら一度だけ）
      const events = [
        [0, () => { Sfx.tone(55, 1.2, 'sine', 0.1, 10); Sfx.wind(0.36, 0.1, 300, 900, 0.3); }],
        [T.jump, () => { dust(h, 18, 2.4); Sfx.noise(0.2, 0.18, 500); Sfx.wind(0.5, 0.16, 700, 1900, 0.08); GFX.shake(0.06); }],
        [T.top + 0.1, () => { for (const k of [-1, 1]) this.glint(m.eyePos(k), '#ffd24a', 0.12); }],
        [T.cut, () => {
          Sfx.swing(); Sfx.wind(0.3, 0.22, 2400, 600, 0.04); Sfx.tone(110, 0.4, 'sine', 0.12, -50);
          wave = this.moonArc({ c: w0.copy(pos).add(body).addScaledVector(S.d, -0.5), R: R0, x: S.x, y: S.y, from: 2.0, turn: -4.0, W: 0.42 }); q0.copy(wave.q);
        }],
        [T.cut + 0.1, () => GFX.shake(0.08)],
        [T.dive, () => { Sfx.wind(0.36, 0.24, 500, 2600, 0.3); B.strength = 0.07; }],
        [T.hit, () => { foeHit(0.24); GFX.shake(0.16); Sfx.noise(0.3, 0.26, 1500); Sfx.tone(84, 0.35, 'sine', 0.16, -36); wave.out(0.3); }],
        [T.land, () => { dust(A, 16, 2.4); Sfx.noise(0.16, 0.14, 420); }],
        [T.run, () => {
          dust(A2, 12, 2.6); Sfx.swing(); Sfx.wind(0.82, 0.2, 900, 2600, 0.35);
          const r = R * 1.75, { x, y } = axes(eye, look, 1.48);
          back = this.moonArc({ c: V3(C.x, waist + 0.25, front).addScaledVector(x, -r * 0.95), R: r, x, y, from: -0.74, turn: 1.62, W: 0.22 });
          ring = this.moonArc({ c: V3(C.x, 0.08, C.z), R, ry: Rz / R, x: V3(1, 0, 0), y: V3(0, 0, -1), from: ga, turn: -Math.PI * 2, W: 0.2, ground: true });
        }],
        [T.run + 0.1, () => { foeHit(0.22); GFX.shake(0.12); Sfx.noise(0.2, 0.18, 1800); }],
        [T.stop - 0.12, () => { dust(Q, 12, 1.6); Sfx.noise(0.22, 0.12, 380); }],
        [T.stop - 0.04, () => { ring.fill(T.full - T.stop); this.dim(1, 0.16, [0.15, 0.18, 0.42]); Sfx.tone(82, 0.6, 'sine', 0.16, -14); [294, 440].forEach((q, i) => Sfx.tone(q, 0.5, 'sine', 0.03, 0, i * 0.03, 0.05)); }],
        [T.flick, () => {
          Sfx.swing(); Sfx.wind(0.14, 0.18, 2600, 800, 0.02);
          // はらう刀の太刀すじ：手前へ引いた刀を、敵のほうへ大きくふりぬく
          const a = this.moonArc({ c: pos.clone().add(V3(0, m.height * 0.42, 0)), R: 1.55, x: V3(1, 0.1, 0).normalize(), y: V3(0, 0.3, -1).normalize(), from: -2.1, turn: 3.7, W: 0.3 });
          GFX.tween(0.09, k => a.sweep(k), Ease.out).then(() => a.out(0.26));
        }],
      ];

      let last = 0, ei = 0, backDone = false;
      const step = t => {
        const dt = Math.max(0, t - last); last = t;
        // 場所
        prev.copy(pos);
        let runK = 0, heading = null;
        if (t < T.jump) pos.copy(h);
        else if (t < T.dive) {
          const u = seg(t, T.jump, T.top), hang = seg(t, T.top, T.dive);
          pos.lerpVectors(h, top, 1 - (1 - u) ** 1.5); pos.y = top.y * (1 - (1 - u) ** 2);
          pos.addScaledVector(S.x, 0.16 * hang); pos.y -= 0.1 * hang * hang;   // 頂点で、ほんの少し流れながら沈みはじめる
          tmp.copy(pos);
        } else if (t < T.land) {
          const u = seg(t, T.dive, T.land), k = u ** 1.3;
          const s0 = tmp.copy(top).addScaledVector(S.x, 0.16); s0.y -= 0.1;
          pos.lerpVectors(s0, A, k);
        } else if (t < T.run) { const u = seg(t, T.land, T.run - 0.02); pos.lerpVectors(A, A2, 1 - (1 - u) ** 2); }
        else {
          runK = pace(seg(t, T.run, T.stop));
          if (runK < kd) dash(runK / kd, pos); else onRing(ga - (runK - kd) / (1 - kd) * Math.PI * 2, pos);
        }
        if (dt > 0) vel.subVectors(pos, prev).divideScalar(dt);
        const sp = Math.hypot(vel.x, vel.z); if (sp > 1.5) heading = Math.atan2(vel.x, vel.z);
        // 姿勢・向き・刀
        let wr = 0, ak = 14;
        if (t < T.jump) { const cr = seg(t, 0, T.jump - 0.05); poseTo(t < T.jump - 0.05 ? MANGETSU.crouch : MANGETSU.leap, near(cr < 1 ? 15 : 40, dt)); want.set(0.45, -0.1, 0.88); }
        else if (t < T.cut) {
          // 跳びながら体をひねって、横顔を月へ。刀は下から弧をえがいて、頭のうしろへ
          const u = seg(t, T.jump, T.top);
          poseTo(u < 0.3 ? MANGETSU.leap : MANGETSU.raise, near(u < 0.3 ? 30 : 9, dt));
          yaw = lerp(Math.PI, 0.95, smooth(seg(t, T.jump + 0.06, T.top + 0.05))); wr = 0.14 * smooth(u) + 0.1 * smooth(seg(t, T.cut - 0.14, T.cut));   // ふる直前に、もうひと呼吸ためる
          const a = lerp(3.9, 2.0, smooth(seg(t, T.jump + 0.1, T.top + 0.1))) + 0.18 * smooth(seg(t, T.cut - 0.14, T.cut));
          want.copy(S.x).multiplyScalar(Math.cos(a)).addScaledVector(S.y, Math.sin(a)); ak = 22;
        } else if (t < T.dive) {
          const k = 1 - (1 - seg(t, T.cut, T.cut + 0.13)) ** 2.2, a = 2.18 - 4.1 * k;
          poseTo(MANGETSU.cut, near(28, dt)); turn(1.35, near(12, dt)); wr = 0.24 - 0.62 * smooth(seg(t, T.cut, T.cut + 0.2));
          want.copy(S.x).multiplyScalar(Math.cos(a)).addScaledVector(S.y, Math.sin(a)); ak = 90;
          if (wave) wave.sweep(k);
        } else if (t < T.land) {
          const u = seg(t, T.dive, T.land); poseTo(MANGETSU.dive, near(16, dt)); if (heading != null) turn(heading, near(14, dt));
          wr = -0.38 * (1 - smooth(u)); want.copy(vel).normalize().multiplyScalar(-0.8).add(tmp.set(-0.5, -0.1, 0)).normalize(); ak = 12;
        } else if (t < T.run) { poseTo(MANGETSU.land, near(34, dt)); turn(-Math.PI * 0.62, near(11, dt)); want.set(0.75, 0.1, -0.55); ak = 22; }   // 敵を左に見て沈みこみ、返す刀のかまえ
        else if (t < T.stop - 0.1) {
          const w = t * 52, st = Math.sin(w) * 0.55;
          poseTo(ISSEN_RUN, near(26, dt), { legLx: 0.15 + st, legRx: 0.15 - st, kneeL: 0.2 - st * 0.4, kneeR: st * 0.4 });
          if (heading != null) turn(heading, near(24, dt));
          want.copy(vel).setY(0).normalize().multiplyScalar(-0.72).add(tmp.set(C.x - pos.x, 0, C.z - pos.z).normalize().multiplyScalar(0.62)).setY(-0.12); ak = 34;   // 刃先は体のうしろ、円の上を通る
        } else if (t < T.flick) { poseTo(MANGETSU.hold, near(13, dt)); turn(Math.atan2(C.x - pos.x, C.z - pos.z), near(11, dt)); want.set(-0.5, 0.05, 0.86); ak = 13; }
        else { const a = -2.1 + 3.7 * (1 - (1 - seg(t, T.flick, T.end)) ** 2); poseTo(MANGETSU.flick, near(34, dt)); turn(Math.atan2(C.x - pos.x, C.z - pos.z) + 0.35, near(20, dt)); want.set(Math.cos(a), 0.05, -Math.sin(a)); ak = 80; }
        // 踏みきりの沈みこみと伸び、着地と決めの沈みこみ（体をたてに縮めたぶん、横へふくらませる）
        const sw = t < T.jump - 0.05 ? 0.17 * smooth(seg(t, 0, T.jump - 0.08)) : t < T.jump + 0.12 ? -0.15 : t < T.land ? 0 : t < T.land + 0.1 ? 0.16 : t > T.stop - 0.08 && t < T.flick ? 0.1 : 0;
        sq = lerp(sq, sw, near(26, dt)); g.scale.set(s0.x * (1 + sq * 0.5), s0.y * (1 - sq), s0.z * (1 + sq * 0.5));
        roll = lerp(roll, wr, near(t < T.cut ? 14 : 24, dt));
        aim.dir.lerp(want.normalize(), near(ak, dt)); if (aim.dir.lengthSq() < 0.05) aim.dir.copy(want); aim.dir.normalize();
        g.quaternion.copy(qr.setFromAxisAngle(S.d, -roll)).multiply(qy.setFromAxisAngle(UP, yaw));
        body.y = m.height * 0.5 * (1 - sq); g.position.copy(pos).add(body).sub(tmp.copy(body).applyQuaternion(g.quaternion));
        // 空
        veil(smooth(seg(t, T.jump + 0.1, T.jump + 0.34)) * (1 - smooth(seg(t, T.dive + 0.05, T.hit - 0.08))));
        sky.u.dark.value = smooth(seg(t, T.cut + 0.02, T.cut + 0.2)); night(smooth(seg(t, 0, T.jump)));
        // 空で放った斬撃は、ふくらみを先にして敵の列へ落ちていく。通りぬけながら、ほどける
        if (wave && t >= T.dive - 0.06) {
          const u = seg(t, T.dive - 0.06, T.hit), k = u ** 1.9;
          if (u < 1) { wave.o.position.lerpVectors(w0, w1, k); fall.subVectors(w1, w0).normalize(); }
          else wave.o.position.copy(w1).addScaledVector(F.x, 3.4 * (t - T.hit));
          wave.o.quaternion.slerpQuaternions(q0, wave.orient(F.x, F.y), smooth(Math.min(1, u * 1.15))); wave.size(lerp(R0, R1, k)); wave.span(lerp(2.0, 1.42, k), lerp(4.0, 2.84, k));
        }
        if (back && !backDone) { const k = Math.min(1, runK / kd / 0.92); back.sweep(smooth(k)); if (k >= 1) { backDone = true; GFX.delay(0.07).then(() => back.out(0.28)); } }
        if (ring && t <= T.stop) ring.sweep(clamp((runK - kd) / (1 - kd), 0, 1));
        if (!low && t > T.run && t < T.stop - 0.1 && (ghost -= dt) <= 0) { ghost = 0.045; this.afterimage(e, { life: 0.2, op: 0.4, depth: true, order: 10 }); }   // 地面の輪（9）よりあとに描く（先だと、残像の形に輪が抜ける）
        while (ei < events.length && t >= events[ei][0]) events[ei++][1]();
        if (t <= T.end) camAt(t);
      };
      await GFX.tween(T.end, (k, u) => step((u ?? k) * T.end), Ease.linear);
      veil(0); sky.stop(); g.scale.copy(s0);
      g.rotation.set(0, yaw, 0); g.position.copy(pos);   // quaternion で回していたぶんを、ふつうの向き（rotation.y）に戻す。戻さないと、attackEnd のあと逆を向く
      // ---- はらった刀に合わせて、満ちた光が一度にほどけ、みんなが斬れる（ダメージは、このすぐあと）
      Sfx.noise(0.5, 0.3, 2400); Sfx.noise(0.35, 0.22, 600); Sfx.tone(90, 0.5, 'sine', 0.18, -42);
      GFX.slowmo(0.3, 0.24); this.aberr(0.014, 0.3); GFX.shake(0.22);
      ring.out(0.4); this.dim(1, 0.35, NIGHT);
      [...ts].sort((p, q) => p.home.x - q.home.x).forEach((t, i) => {
        const p = this.hitPoint(t.u), r = clamp(this.foeTop(t) * 0.8, 1.25, 2.6), { x, y } = axes(this.camera.position, look, (i % 2 ? 1 : -1) * (0.5 + Math.random() * 0.3));   // 円の中心を敵の横へずらして、弧が敵をななめに通りぬけるように
        const arc = this.moonArc({ c: p.clone().addScaledVector(x, -r * 0.82), R: r, x, y, from: 1.25, turn: -2.5, W: 0.34 });
        GFX.tween(0.07, k => arc.sweep(k), Ease.out).then(() => GFX.delay(0.06)).then(() => arc.out(0.3));
        this.squash(t, 0.3);
        this.p.burst(p, hdr('#ffdf9a', 2.4), low ? 10 : 22, { speed: 4, life: 0.65, size: 0.055, drag: 3 });
      });
      await GFX.delay(0.05);
      // 刀をはらった姿のまま残る。持ち場へ戻りはじめたら（attackEnd）、夜が明ける
      const dest = g.position.clone(); let wait = 12;
      const stay = dt => {
        wait -= dt;
        if (this.lastAttack && g.position.distanceTo(dest) < 0.02 && wait > 0) return;
        this.late.delete(stay); aim.release(0.2); this.weaponGrow(m, 1, 0.2);
        const b0 = B.strength, d0 = U.desat.value / 0.35; GFX.tween(0.4, k => { if (GFX.view === this) B.strength = lerp(b0, bloom, k); }, Ease.inOut, true);
        this.dim(0, 0.55); GFX.tween(0.55, k => night(d0 * (1 - k)), Ease.inOut, true);
      };
      this.late.add(stay);
    },
  },
  // ためぎり：その場で大きく振りかぶって力をため、一気に間合いをつめて振りおろす
  charge: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home;
      this.focus(e); this.face(e, t.home);
      this.setCam(V3(h.x + 1.1, 0.95, h.z - 2.3), V3(h.x, 0.8, h.z), { snap: true });
      await this.tweenPose(m, POSES.charge, 0.3);
      const tip = () => m.tipPos();
      const n = c.ult ? 24 : 16;
      await this.every(c.ult ? 0.9 : 0.6, n, i => {
        for (let j = 0; j < 2; j++) {
          const p = tip(), a = Math.random() * Math.PI * 2, from = p.clone().add(V3(Math.cos(a) * 0.8, (Math.random() - 0.3) * 0.8, Math.sin(a) * 0.8));
          this.p.emit(from, p.clone().sub(from).multiplyScalar(2.6), hdr(c.col, 3), { life: 0.38, size: 0.13, drag: 0 });
        }
        this.fx.sprite(tip(), c.col, 0.3 + i / n * 0.6, 0.15, { k: 3, grow: 1 });
        if (i % 4 === 0) this.fx.ring(h.clone().add(V3(0, 0.05, 0)), c.col, { r: 1.0, life: 0.3 });
      });
      m.flash(c.col, 1.0);
      this.fx.sprite(tip(), c.col, 1.2, 0.25, { k: 3 });
      const dest = this.meleeSpot(t, 0.7);
      this.closeCam(dest);
      await this.dashTo(e, dest, { pose: POSES.charge, dur: 0.18, hop: 0.15 });
      this.unfocus();
      this.face(e, t.home);
      await this.tweenPose(m, POSES.cleave, 0.08);
      GFX.shake(c.ult ? 0.35 : 0.22);
      const p = this.hitPoint(t.u);
      this.fx.slash(p, c.col, { cam: this.camera, size: c.ult ? 4.0 : 3.2, angle: Math.PI / 2 - 0.2 });
      this.fx.ring(t.home.clone().add(V3(0, 0.05, 0)), c.col, { r: 2.4, life: 0.5 });
      if (c.ult) { this.fx.pillar(t.home, c.col, { h: 10, r: 1.0 }); GFX.flash(c.col, 0.3, 0.3); }
    },
  },
  // 炎の大車輪：敵のまんなかへ跳びこみ、剣を伸ばして炎の輪をえがく
  spin: {
    async attack(e, ts, c) {
      const m = e.model, cen = this.enemyCenter();
      const dest = V3(cen.x, 0, Math.max(...ts.map(t => t.home.z)) + 1.6);
      this.setCam(V3(dest.x + 2.6, 2.4, dest.z + 4.2), V3(dest.x, 0.8, dest.z - 1.2), { speed: 5 });
      await this.dashTo(e, dest, { pose: POSES.jump, dur: 0.32, hop: 1.0 });
      this.tweenPose(m, POSES.spin, 0.1);
      const y0 = m.group.rotation.y, at = dest.clone().add(V3(0, 0.55, 0));
      for (let i = 0; i < 3; i++) GFX.delay(i * 0.12).then(() => this.fx.swirl(at, c.col, { r: 1.2 + i * 0.5, life: 0.6, tilt: 0, speed: 14, arc: 3.6, width: 0.06 }));
      await GFX.tween(0.6, k => {
        m.group.rotation.y = y0 + k * Math.PI * 4;
        m.group.position.y = Math.sin(k * Math.PI) * 0.25;
        for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2; this.p.emit(at.clone().add(V3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4)), V3(Math.cos(a) * 2, 1, Math.sin(a) * 2), hdr(c.col, 3), { life: 0.5, size: 0.14 }); }
      }, Ease.inOut);
      this.fx.ring(dest.clone().add(V3(0, 0.05, 0)), c.col, { r: 6, life: 0.6, width: 0.3 });
      for (const t of ts) this.fx.slash(this.hitPoint(t.u), c.col, { cam: this.camera, size: 3.0, angle: 0.1 });
      GFX.shake(0.25);
    },
  },
  // 暗黒ねこ波：笏をかかげると、足もとから闇がわいて地面に広がる。笏を突きたてると、闇が敵のむこうへ流れて、
  //   ねこの頭の形をした闇の大波が立ちあがる（とがった耳が二つ、たてに細い赤い目がぎらり）。
  //   波はふせて身がまえ、とびかかるように敵の上へくずれおちる。最後に、マオウがくっくっと笑って、ふんと鼻を鳴らす
  nekoWave: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), vio = c.col, red = '#ff3a5a', was = m.face && m.face.expr;
      const xs = ts.map(t => t.home.x), wide = (Math.max(...xs) - Math.min(...xs)) / 2, tall = this.enemyTall();
      const topH = Math.max(...ts.map(t => t.model.height)), zFront = Math.max(...ts.map(t => t.home.z + t.model.radius));
      // ① 笏をかかげると、足もとから闇がわいて、地面に広がる
      this.focus(e); this.face(e, cen);
      this.staffCam(e);
      if (m.face) m.face.set('smug');
      await this.tweenPose(m, POSES.staffUp, 0.22);
      this.dim(1, 0.8, [0.52, 0.44, 0.64]);
      Sfx.noise(0.9, 0.06, 300); Sfx.tone(70, 1.0, 'sawtooth', 0.05, 25);
      const pool = this.shadowPool(h, 0.1, 2.2);
      await this.every(0.7, 14, i => {
        pool.scale.setScalar(0.3 + i / 13 * 1.4);
        const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 1.1, q = h.clone().add(V3(Math.cos(a) * r, 0.05, Math.sin(a) * r));
        this.p.emit(q, m.tipPos().sub(q).multiplyScalar(1 / 0.4), hdr(i % 3 ? vio : red, 2.4), { life: 0.4, size: 0.1, drag: 0 });
        if (i % 2 === 0) this.miasma(q, 1, { size: 0.7, up: 0.7, spread: 0.4, life: 0.7 });
      });
      this.eyeGlint(e);
      Sfx.tone(1600, 0.15, 'triangle', 0.04, -500);
      await GFX.delay(0.15);
      // 笏を突きたてる：闇が、敵のほうへ流れていく
      Sfx.swing();
      await this.sweep(m, POSES.plant, 0.14, vio, { n: 4, size: 0.14 });
      GFX.shake(0.12); Sfx.slam();
      this.fx.ring(h.clone().add(V3(0, 0.05, 0)), vio, { r: 1.8, life: 0.5, width: 0.25 });
      const p0 = pool.position.clone();
      GFX.tween(0.45, k => { pool.position.lerpVectors(p0, V3(cen.x * 0.5, 0.03, h.z - 2.2), Ease.in(k)); pool.scale.setScalar(1.7 + k); });
      await GFX.delay(0.3);
      // ② 敵のうしろから、敵ごしに見上げる：ねこの頭の形の闇の大波が立ちあがる（仲間は隠す）
      this.focus(null);
      const W = wide * 2 + 4.6, H = Math.max(3.6, topH * 1.6 + 0.8), hw = Math.min(W * 0.3, 1.4 + H * 0.3);
      const z0 = Math.min(h.z - 1.2, zFront + H * 0.4 + 1.2), zEnd = Math.max(zFront + 0.3, cen.z + H * 0.75 - 0.3);
      //   敵がわの右ななめ前から：波の顔と、前へかたむいてとびかかる形の両方が見える角度。
      //   ボスは奥（カメラのそば）に立つので、もっと横へ回って、ボスの横から波を見る
      const boss = this.b.enemies.some(x => x.def.boss), mz = (z0 + cen.z) / 2, D = 1.55 * H + wide * 0.5 + (boss ? 3.0 : 2.0), th = boss ? 1.05 : 0.7;
      this.setCam(V3(cen.x * 0.6 + Math.sin(th) * D, 1.0 + tall * 0.4, mz - Math.cos(th) * D), V3(cen.x * 0.6 - 0.3, H * 0.52, mz + 0.4), { snap: true });
      const wave = this.catWave(V3(cen.x * 0.6, 0, z0), W, H, hw), U = wave.userData;
      Sfx.noise(1.2, 0.1, 400); Sfx.tone(55, 1.4, 'sawtooth', 0.07, 15);
      await GFX.tween(0.8, k => {
        U.rise = Ease.out(k); U.lean = 0.05 + k * 0.17; wave.position.z = z0 - k * 0.3;
        if (Math.random() < 0.5) this.miasma(V3(wave.position.x + (Math.random() - 0.5) * W * 0.8, 0.2, wave.position.z - 0.4), 1, { size: 1.3, up: 0.6, spread: 0.6, life: 0.8 });
      }, Ease.linear);
      // 赤い目が、ぎらり
      Sfx.tone(1500, 0.2, 'triangle', 0.05, -600); Sfx.tone(90, 0.6, 'sawtooth', 0.06, -20);
      await GFX.tween(0.14, k => { U.eyes = Ease.back(k); });
      for (const p of wave.eyePos()) { this.fx.sprite(p, red, hw * 0.6, 0.4, { k: 3, grow: 0.6 }); this.fx.slash(p, red, { cam: this.camera, size: hw * 0.7, angle: Math.PI / 2, sym: true, life: 0.4 }); }
      // ふせて身がまえる（おしりをふるように、左右にゆれる）
      const x0 = wave.position.x;
      await GFX.tween(0.4, (k, p) => { U.crouch = Ease.inOut(Math.min(1, k * 2)); U.lean = 0.22 - U.crouch * 0.12; wave.position.x = x0 + Math.sin(p * 40) * 0.06 * U.crouch; }, Ease.linear);
      wave.position.x = x0;
      // ③ とびかかって、敵の上へくずれおちる
      Sfx.meow('maou'); Sfx.noise(0.6, 0.12, 700);
      const zB = wave.position.z;
      await GFX.tween(0.6, k => {
        U.crouch = 1 - Math.min(1, k * 3);
        U.rise = 1 + Math.sin(Math.min(1, k * 1.8) * Math.PI) * 0.25;   // のびあがって
        U.lean = 0.1 + Ease.in(k) * 1.3;                                  // 前へおおいかぶさり
        U.drop = k > 0.5 ? ((k - 0.5) / 0.5) ** 1.5 * 0.75 : 0;          // くずれおちる
        wave.position.z = lerp(zB, zEnd, Ease.inOut(k));
      }, Ease.linear);
      // がぶり
      GFX.flash(vio, 0.15, 0.3); GFX.shake(0.42);
      Sfx.slam(); this.boomSfx(1.2); Sfx.tone(42, 0.9, 'sawtooth', 0.09, -10);
      const flood = this.shadowPool(V3(cen.x, 0, cen.z), 0.1, 0.9);
      GFX.tween(0.4, k => flood.scale.setScalar((wide + 1.6) * Ease.out(k)));
      for (let i = 0; i < 3; i++) GFX.delay(i * 0.09).then(() => this.fx.ring(V3(cen.x, 0.07, cen.z), i === 1 ? red : vio, { r: W * 0.55 + i * 1.0, life: 0.6, width: 0.3 - i * 0.07, k: 2.4 }));
      for (const t of ts) {
        const hp = this.hitPoint(t.u);
        this.squash(t, 0.45);
        t.model.flash('#2a0a3a', 1.1);
        this.p.burst(hp, vio, 26, { speed: 6, up: 1.5, life: 0.6, size: 0.14 });
        this.miasma(t.home.clone().add(V3(0, 0.3, 0)), 4, { size: 1.6, up: 1.2, spread: 1.4, life: 0.9 });
        for (let j = 0; j < 8; j++) this.p.emit(t.home.clone().add(V3((Math.random() - 0.5) * 1.4, 0.1, (Math.random() - 0.5) * 1.0)), V3((Math.random() - 0.5) * 2, 3 + Math.random() * 2.5, (Math.random() - 0.5) * 2), hdr(j % 3 ? vio : red, 2.2), { life: 0.7, size: 0.13, grav: 7 });
      }
      await GFX.tween(0.45, k => { U.drop = 0.75 + k * 0.25; U.lean = 1.3 + k * 0.4; U.fade = k; U.eyes = 1 - k; });
      wave.userData.gone = true;
      await GFX.delay(0.3);
      // ④ くっくっと笑って、ふんと鼻を鳴らす（うしろに仲間が見える前からの画）
      this.unfocus();
      this.dim(0, 0.6);
      m.group.rotation.y = Math.PI + 0.2;   // 前（敵がわ）のカメラへ顔を向ける（笏の石が顔にかぶらない向き）
      this.setCam(V3(h.x - 1.0, 0.75, h.z - 2.6), V3(h.x + 0.5, 0.95, h.z + 0.8), { snap: true });
      if (m.face) m.face.set('smug');
      await this.tweenPose(m, ULT_POSES.maou.pose, 0.2);
      m.flash(vio, 0.4);
      Sfx.tone(196, 0.4, 'sawtooth', 0.04, 0); Sfx.tone(247, 0.4, 'sawtooth', 0.035, 0, 0.1);
      await this.chuckle(e, 0.55);
      this.huff(e); Sfx.puff();
      await GFX.delay(0.4);
      if (m.face) GFX.delay(0.3).then(() => { if (m.face.expr === 'smug') m.face.set(was || 'neutral'); });
      // 前からの画なので、引きの画へは切りかえて戻す（なめらかに戻すと、仲間の体を通りぬける）
      m.group.rotation.y = Math.PI;
      this.setCam(V3(0, boss ? 2.8 : 2.1, (boss ? 10.2 : 8.2) + tall), V3(0, boss ? 2.1 : 1.0, -2.5), { snap: true });
    },
  },
  // だしの大波：剣を立てると足もとにだしがわき、振りおろすと、削りぶしを乗せたこはく色の大波が巻きながら敵へ押しよせる
  dashi: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter();
      this.focus(e); this.face(e, cen);
      // 足もとに、だしがわく（湯気と削りぶしが舞いあがる）
      this.setCam(V3(h.x + 2.6, 0.9, h.z + 1.3), V3(h.x - 0.1, 0.9, h.z - 0.6), { snap: true });
      await this.tweenPose(m, POSES.swordUp, 0.22);
      m.flash(DASHI, 1);
      Sfx.puff();
      this.fx.ring(h.clone().add(V3(0, 0.04, 0)), DASHI, { r: 1.6, life: 0.7, width: 0.5, k: 1.6 });
      await this.every(0.6, 12, i => {
        const a = Math.random() * Math.PI * 2, q = Math.random() * 1.1, p = h.clone().add(V3(Math.cos(a) * q, 0.05, Math.sin(a) * q));
        this.p.emit(p, V3(0, 1.4 + Math.random(), 0), hdr('#ffffff', 1.2), { life: 0.9, size: 0.22, drag: 1.5 });
        this.p.emit(p, V3(0, 0.8, 0), hdr(DASHI, 2), { life: 0.4, size: 0.1 });
        if (i % 3 === 0) this.katsuoFlakes(p.clone().add(V3(0, 0.2, 0)), 3, { speed: 1.6, size: 0.18 });
      });
      // 振りおろすと、大波が立ちあがって敵へ
      const xs = ts.map(t => t.home.x), w = Math.max(...xs) - Math.min(...xs) + 4, H = Math.max(2.4, ...ts.map(t => t.model.height * 1.4));
      const z0 = h.z - 0.6, z1 = Math.min(...ts.map(t => t.home.z)) - 0.2, midZ = (z0 + z1) / 2;
      // 敵の右前から低く見上げて：押しよせてくる波の正面（巻いた波がしら）と、のみこまれる敵を映す
      this.setCam(V3(cen.x + 5.2, 0.8, z1 - 4.2), V3(cen.x - 0.6, 1.5, midZ + 0.6), { snap: true });
      Sfx.swing();
      await this.sweep(m, POSES.cleave, 0.12, DASHI, { n: 6, size: 0.18 });
      Sfx.fire(); GFX.shake(0.15);
      const hit = new Set();
      await this.dashiWave(V3(cen.x * 0.5, 0, z0), z1, w, H, 0.85, z => {
        for (const t of ts) {
          if (hit.has(t) || z > t.home.z + t.model.radius * 0.5) continue;
          hit.add(t);
          const p = this.hitPoint(t.u);
          this.squash(t, 0.3);
          this.p.burst(p, hdr(DASHI, 2), 30, { speed: 4.5, up: 2, life: 0.8, size: 0.12, grav: 7 });
          this.katsuoFlakes(p.clone().add(V3(0, 0.4, 0)), 6, { size: 0.2 });
          for (let i = 0; i < 6; i++) this.p.emit(p.clone().add(V3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.4)), V3(0, 1.5 + Math.random(), 0), hdr('#ffffff', 1.2), { life: 1.0, size: 0.28, drag: 1.2 });
        }
      });
      GFX.shake(0.2);
      await GFX.delay(0.25);
      // 敵のむこうからの画なので、引きの画へは切りかえて戻す（なめらかに戻すと、敵の体を通りぬける）
      const boss = this.b.enemies.some(x => x.def.boss);
      this.setCam(V3(0, boss ? 2.8 : 2.1, boss ? 10.2 : 8.2), V3(0, boss ? 2.1 : 1.0, -2.5), { snap: true });
    },
  },
  // 滅びの黒月：大笏に闇の光を吸いこむと、敵の頭上に、紅い光輪をまとった黒い月が生まれる。月はまわりの光を吸ってふくらみ、
  //   敵を浮かせる。笏をふりおろすと月が落ちて、闇のドームがはじけ、地面がひび割れる。
  //   最後に、紅い気をまとったマオウが、あごを上げてふんぞりかえる（余に続け）
  blackMoon: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), vio = c.col, red = '#ff3a5a', was = m.face && m.face.expr;
      const xs = ts.map(t => t.home.x), wide = (Math.max(...xs) - Math.min(...xs)) / 2, tall = this.enemyTall();
      // ① 笏の紅い石へ、まわりの光が吸いこまれる
      this.focus(e); this.face(e, cen);
      this.staffCam(e);
      if (m.face) m.face.set('angry');
      await this.tweenPose(m, POSES.staffUp, 0.22);
      this.dim(1, 0.8, [0.42, 0.34, 0.5]);
      Sfx.tone(65, 1.1, 'sawtooth', 0.06, 30); Sfx.noise(0.9, 0.05, 300);
      const tip = m.tipPos();
      this.fx.sprite(tip, red, 0.3, 0.9, { k: 3, grow: 3 });
      await this.every(0.6, 20, i => {
        const d = V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize(), q = tip.clone().addScaledVector(d, 1.3);
        this.p.emit(q, d.multiplyScalar(-1.3 / 0.32), hdr(i % 3 ? vio : red, 2.6), { life: 0.32, size: 0.1, drag: 0 });
      });
      this.eyeGlint(e);
      Sfx.tone(1600, 0.15, 'triangle', 0.04, -500);
      await GFX.delay(0.3);
      // ② 敵の頭上に、黒い月が生まれ、光を吸ってふくらむ。敵は浮きあがってふるえる
      this.focus(null);
      //   月は一番背の高い敵の頭より上に。地面から月の光輪までが画面に収まる距離から映す（縦の画角 38°）
      const topH = Math.max(...ts.map(t => t.model.height)), R = 0.75 + wide * 0.18 + tall * 0.15, Y = Math.max(3.0, topH + 1.0) + R, M = V3(cen.x, Y, cen.z - 0.4);
      const span = Y + R * 1.6, far = span / 2 / Math.tan(19 * Math.PI / 180) + wide * 0.5;
      const moonCam = (dx, k = 1) => this.setCam(V3(cen.x + dx, span * 0.25, cen.z + far * k), V3(cen.x, span * 0.5, cen.z), { snap: true });
      moonCam(1.0);
      const moon = this.blackMoonBody(M, R);
      Sfx.tone(48, 1.6, 'sawtooth', 0.08, 12); Sfx.noise(1.4, 0.06, 500);
      const lifts = ts.map(t => ({ t, g: t.model.group, y0: t.model.group.position.y }));
      await GFX.tween(1.0, (k, p) => {
        moon.userData.size = Ease.out(Math.min(1, k * 1.6)) * (0.8 + 0.2 * k);
        // 地面とまわりから、光が月へ吸いこまれる
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 2.5, q = V3(cen.x + Math.cos(a) * r, 0.2 + Math.random() * (Y - 0.5), cen.z + Math.sin(a) * r * 0.6);
          this.p.emit(q, M.clone().sub(q).multiplyScalar(1 / 0.45), hdr(Math.random() < 0.4 ? red : vio, 2.2), { life: 0.45, size: 0.11, drag: 0 });
        }
        for (const l of lifts) { l.g.position.y = l.y0 + Ease.inOut(k) * 0.5; l.g.position.x = l.t.home.x + Math.sin(p * 90 + l.t.home.x) * 0.03 * k; }
      }, Ease.linear);
      // ③ マオウが笏をふりおろす
      this.focus(e);
      this.setCam(V3(h.x + 1.9, 0.75, h.z - 1.6), V3(h.x - 0.1, 0.9, h.z - 0.4), { snap: true });
      this.eyeGlint(e);
      Sfx.swing();
      await this.sweep(m, POSES.plant, 0.14, red, { n: 4, size: 0.14 });
      this.fx.sprite(m.tipPos(), red, 1.2, 0.3, { k: 3 });
      await GFX.delay(0.3);
      // ④ 月が落ちる
      this.focus(null);
      moonCam(1.5, 1.08);
      const hitY = Math.max(R, topH * 0.45);
      Sfx.noise(0.45, 0.1, 900);
      await GFX.tween(0.32, k => {
        moon.position.y = Y + (hitY - Y) * k * k;
        moon.userData.size = 1 + k * 0.15;
        this.p.emit(moon.position.clone().add(V3((Math.random() - 0.5) * R * 2, R * 0.6, (Math.random() - 0.5) * R)), V3(0, 3, 0), hdr(red, 2.4), { life: 0.3, size: 0.12 });
      });
      for (const l of lifts) { l.g.position.y = l.y0; l.g.position.x = l.t.home.x; }
      // ⑤ 闇のドームがはじける
      moon.userData.gone = true;
      const W = Math.max(wide + 2.4, (topH + 0.6) / 0.8);   // ドーム（高さは半径の 0.8）が一番背の高い敵ものみこむ
      this.darkDome(V3(cen.x, 0, cen.z), R, W, 0.75);
      GFX.flash(red, 0.12, 0.3); GFX.shake(0.4);
      Sfx.slam(); this.boomSfx(1.4); Sfx.tone(40, 0.9, 'sawtooth', 0.09, -10);
      for (let i = 0; i < 3; i++) GFX.delay(i * 0.09).then(() => this.fx.ring(V3(cen.x, 0.07, cen.z), i === 1 ? vio : red, { r: W * 1.3 + i * 1.2, life: 0.65, width: 0.35 - i * 0.08, k: 2.5 }));
      for (const t of ts) {
        this.squash(t, 0.5);
        t.model.flash('#2a0a14', 1.2);
        this.groundCracks(t.home.clone().add(V3(0, 0.03, 0)), t.model.radius + 1.0);
        this.dustFx(t.home, 12);
        for (let j = 0; j < 6; j++) this.p.emit(t.home.clone().add(V3((Math.random() - 0.5) * 1.2, 0.1, (Math.random() - 0.5) * 1.0)), V3(0, 2.5 + Math.random() * 2, 0), hdr(j % 2 ? red : vio, 2.2), { life: 0.6, size: 0.14, grav: 5 });
      }
      this.fx.shards(V3(cen.x, hitY, cen.z), '#1a0f24', 16, 6);
      this.p.burst(V3(cen.x, hitY, cen.z), red, 40, { speed: 8, life: 0.6, size: 0.13 });
      await GFX.delay(0.75);
      // ⑥ 紅い気をまとって、あごを上げてふんぞりかえる（うしろに仲間が見える前からの画）
      this.unfocus();
      this.dim(0, 0.6);
      m.group.rotation.y = Math.PI + 0.2;   // 前（敵がわ）のカメラへ顔を向ける（笏の石が顔にかぶらない向き）
      this.setCam(V3(h.x - 1.0, 0.75, h.z - 2.6), V3(h.x + 0.5, 0.95, h.z + 0.8), { snap: true });
      if (m.face) m.face.set('smug');
      this.tweenPose(m, ULT_POSES.maou.pose, 0.22);
      m.flash(red, 0.5);
      this.fx.ring(h.clone().add(V3(0, 0.06, 0)), red, { r: 1.6, life: 0.6, width: 0.2 });
      Sfx.tone(196, 0.5, 'sawtooth', 0.05, 0); Sfx.tone(294, 0.5, 'sawtooth', 0.04, 0, 0.08);
      await this.every(0.6, 18, i => {
        const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.25;
        this.p.emit(h.clone().add(V3(Math.cos(a) * r, 0.1, Math.sin(a) * r)), V3(0, 1.6 + Math.random(), 0), hdr(i % 3 ? red : '#ffcf4a', 2.4), { life: 0.6, size: 0.1, drag: 1 });
      });
      await GFX.delay(0.15);
      if (m.face) GFX.delay(0.3).then(() => { if (m.face.expr === 'smug') m.face.set(was || 'neutral'); });
      // 前からの画なので、引きの画へは切りかえて戻す（なめらかに戻すと、仲間の体を通りぬける）
      m.group.rotation.y = Math.PI;
      const boss = this.b.enemies.some(x => x.def.boss);
      this.setCam(V3(0, boss ? 2.8 : 2.1, (boss ? 10.2 : 8.2) + tall), V3(0, boss ? 2.1 : 1.0, -2.5), { snap: true });
    },
  },
  // 魔王のいあつ：笏を立てて、黒い気をまとい、赤い目がぎらり。敵の向こうに巨大なマオウの影がそびえ、
  //   すくんだ敵の上へ、闇がずしんとのしかかる
  aura: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), vio = c.col, was = m.face && m.face.expr;
      this.focus(e); this.face(e, cen);
      this.setCam(V3(h.x + 0.75, 0.6, h.z - 1.9), V3(h.x, 1.0, h.z), { snap: true });
      if (m.face) m.face.set('angry');
      await this.tweenPose(m, POSES.staffUp, 0.22);
      this.smokePuffs(h.clone().add(V3(0, 0.1, 0.5)), 0.3, 14, { up: 1.4, spread: 0.5, life: 0.45, dark: 0.85 });
      m.flash(vio, 1);
      Sfx.tone(90, 0.9, 'sawtooth', 0.06, -20); Sfx.noise(0.7, 0.06, 380);
      await GFX.delay(0.3);
      this.eyeGlint(e);
      Sfx.tone(1400, 0.18, 'triangle', 0.04, 500);
      await GFX.delay(0.35);
      // 敵の向こうに、巨大なマオウの影（カメラが仲間のうしろに来るので、仲間は隠す）
      this.focus(null);
      const xs = ts.map(t => t.home.x), wide = (Math.max(...xs) - Math.min(...xs)) / 2, zMin = Math.min(...ts.map(t => t.home.z)), zMax = Math.max(...ts.map(t => t.home.z));
      const S = Math.max(6, wide * 2 + 4.5) + this.enemyTall() * 0.6, sz = zMin - 2.6;
      this.setCam(V3(cen.x + 0.9, 1.5, zMax + 5.6 + wide * 0.7), V3(cen.x, 2.1, zMin - 1), { snap: true });
      const sh = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.maouShadowTex(), transparent: true, depthWrite: false, opacity: 0 }));
      this.fx.add(sh, 1.7, k => {
        const r = Ease.out(Math.min(1, k / 0.35));
        sh.scale.set(S, S, 1); sh.position.set(cen.x, S * (0.1 + 0.32 * r), sz);
        sh.material.opacity = (k < 0.25 ? k / 0.25 : k > 0.8 ? (1 - k) / 0.2 : 1) * 0.92;
      });
      Sfx.tone(55, 1.1, 'sawtooth', 0.08, 10);
      await GFX.delay(0.5);
      // 影の目が光り、敵がすくむ
      for (const s of [-1, 1]) { const p = V3(cen.x + s * S * 30 / 256, S * 0.42 + S * (0.5 - 128 / 256), sz + 0.05); this.fx.sprite(p, '#ff3a5a', S * 0.12, 0.45, { k: 3, grow: 0.5 }); }
      Sfx.tone(1800, 0.15, 'triangle', 0.04, -600);
      for (const t of ts) {
        const g = t.model.group, s0 = g.scale.clone();   // びくっとすくんで、ふるえる
        GFX.tween(0.4, k => { g.position.x = t.home.x + Math.sin(k * 70) * 0.05 * (1 - k); g.scale.set(s0.x * (1 + 0.08 * Math.sin(Math.min(1, k * 4) * Math.PI)), s0.y * (1 - 0.1 * Math.sin(Math.min(1, k * 4) * Math.PI)), s0.z); }).then(() => { g.position.x = t.home.x; g.scale.copy(s0); });
      }
      await GFX.delay(0.35);
      // 上から、闇がずしんとのしかかる
      for (const t of ts) {
        const r = t.model.radius * 1.5 + 0.3, top = t.model.height + 3.5;
        const disc = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.6, r * 2.6), new THREE.MeshBasicMaterial({ map: glowTex(), color: '#1a0a24', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
        disc.rotation.x = -Math.PI / 2; disc.renderOrder = 11;
        this.fx.add(disc, 0.5, k => { const f = Math.min(1, k / 0.35); disc.position.set(t.home.x, 0.06 + top * (1 - f * f), t.home.z); disc.material.opacity = 0.8 * (k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65); });
      }
      await GFX.delay(0.17);
      for (const t of ts) {
        this.squash(t, 0.45);
        this.fx.ring(t.home.clone().add(V3(0, 0.06, 0)), vio, { r: t.model.radius * 3 + 0.6, life: 0.5, width: 0.25 });
        this.dustFx(t.home, 10);
      }
      GFX.shake(0.22); GFX.flash(vio, 0.15, 0.25); Sfx.slam();
      await GFX.delay(0.2);
      if (m.face) GFX.delay(0.5).then(() => { if (m.face.expr === 'angry') m.face.set(was || 'neutral'); });
    },
  },
  // 闇の重圧（漆黒の大笏）：笏を地面に突き立てると、敵の足もとに魔法陣。天から黒い闇の柱が落ちて、敵を地面へ押しつぶし、地面がひび割れる
  gravity: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), vio = c.col;
      this.focus(e); this.face(e, cen);
      this.setCam(V3(h.x + 2.0, 0.9, h.z - 1.0), V3(h.x - 0.1, 0.65, h.z - 0.3), { snap: true });
      await this.tweenPose(m, POSES.staffUp, 0.2);
      m.flash(vio, 1);
      await GFX.delay(0.15);
      await this.tweenPose(m, POSES.plant, 0.08);
      const foot = h.clone().add(V3(0, 0.05, -0.45));
      this.fx.ring(foot, vio, { r: 1.8, life: 0.5, width: 0.18 });
      this.groundCracks(foot, 0.9);
      this.dustFx(foot, 10);
      GFX.shake(0.15); Sfx.slam();
      await GFX.delay(0.3);
      this.focus(null);
      const xs = ts.map(t => t.home.x), wide = (Math.max(...xs) - Math.min(...xs)) / 2, zMax = Math.max(...ts.map(t => t.home.z));
      this.setCam(V3(cen.x + 1.2, 3.2 + this.enemyTall() * 0.4, zMax + 5.4 + wide * 0.6), V3(cen.x, 0.5, cen.z), { snap: true });
      for (const t of ts) this.fx.sigil(t.home.clone().add(V3(0, 0.06, 0)), vio, { r: t.model.radius * 1.6 + 0.5, life: 1.2, spin: 2 });
      Sfx.tone(70, 0.8, 'sawtooth', 0.06, 30);
      await GFX.delay(0.35);
      // 天から、重い闇の柱
      ts.forEach((t, i) => GFX.delay(i * 0.06).then(() => {
        const r = t.model.radius * 1.2 + 0.25, H = 7;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, H, 28, 1, true), new THREE.MeshBasicMaterial({ map: this.fadeUpTex(), color: '#2a1238', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
        col.renderOrder = 11;
        this.fx.add(col, 0.55, k => {
          const f = Math.min(1, k / 0.3);
          col.position.set(t.home.x, H / 2 + 7 * (1 - f * f), t.home.z);
          if (k > 0.3) { const q = (k - 0.3) / 0.7; col.scale.set(1 + q * 0.5, 1, 1 + q * 0.5); col.material.opacity = 0.85 * (1 - q); }
        });
        GFX.delay(0.165).then(() => {
          this.squash(t, 0.55);
          this.groundCracks(t.home.clone().add(V3(0, 0.03, 0)), t.model.radius + 0.9);
          this.fx.ring(t.home.clone().add(V3(0, 0.06, 0)), vio, { r: t.model.radius * 3 + 0.8, life: 0.5, width: 0.3 });
          this.dustFx(t.home, 14);
          for (let j = 0; j < 6; j++) this.p.emit(t.home.clone().add(V3((Math.random() - 0.5) * 1.2, 0.1, (Math.random() - 0.5) * 1.2)), V3(0, 2 + Math.random() * 2, 0), hdr(vio, 2), { life: 0.5, size: 0.14, grav: 6 });
        });
      }));
      await GFX.delay(0.2 + ts.length * 0.06);
      GFX.shake(0.3); Sfx.slam(); Sfx.tone(50, 0.6, 'sawtooth', 0.08, -10);
      await GFX.delay(0.35);
    },
  },
  // 闇のつぶて（漆黒の大笏）：笏を立てると、先に黒い石のつぶてが三つ。笏をふるたびに一つずつ撃ちこみ、
  //   最後の一つがはじけて、となりの敵へもかけらが飛ぶ
  tsubute: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, t = ts[0], vio = c.col, red = '#ff3a5a';
      this.setCam(V3(h.x + 1.4, 1.4, h.z + 2.6), V3(t.home.x * 0.7, 0.9, t.home.z), { speed: 5 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.staffUp, 0.16);
      const tip = m.tipPos(), to = this.hitPoint(t.u);
      const stones = [0, 1, 2].map(i => {
        const g = new THREE.Group();
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(i === 2 ? 0.15 : 0.11), new THREE.MeshBasicMaterial({ color: '#1a0f24' }));
        s.scale.y = 1.5; g.add(s);
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(red, 2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); gl.scale.setScalar(0.42); gl.renderOrder = 11; g.add(gl);
        const a = i / 3 * Math.PI * 2; g.userData.at = tip.clone().add(V3(Math.cos(a) * 0.3, 0.25 + Math.sin(a) * 0.22, 0));
        g.scale.setScalar(0.01); this.fx.add(g, 1.6, (k, o, dt) => { s.rotation.y += dt * 8; });
        return g;
      });
      Sfx.tone(300, 0.2, 'triangle', 0.04, 300);
      await GFX.tween(0.18, k => stones.forEach(g => { g.position.copy(g.userData.at); g.scale.setScalar(Math.max(0.01, Ease.back(k))); }));
      await GFX.delay(0.12);
      for (let i = 0; i < 3; i++) {
        const g = stones[i], p0 = g.position.clone(), aim = to.clone().add(V3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0)), last = i === 2;
        this.tweenPose(m, i % 2 ? POSES.staffUp : POSES.cast, 0.06);
        Sfx.noise(0.08, 0.1, 4000);
        await GFX.tween(0.13, k => { g.position.copy(p0).lerp(aim, k); this.p.emit(g.position, V3(0, 0, 0), hdr(i % 2 ? vio : red, 2), { life: 0.25, size: 0.13 }); }, Ease.in);
        g.visible = false;
        this.fx.sprite(aim, vio, last ? 1.6 : 0.8, 0.3, { k: 3 });
        this.fx.shards(aim, '#1a0f24', last ? 10 : 4, last ? 4 : 2.5);
        this.squash(t, last ? 0.25 : 0.1);
        Sfx.tone(last ? 160 : 220, 0.1, 'square', 0.05, -80);
        if (last) for (const a of ts.slice(1)) this.fx.projectile(aim, this.hitPoint(a.u), vio, { dur: 0.22, size: 0.35, arc: 0.5 });
      }
      await GFX.delay(0.15);
    },
  },
  // 稲妻：杖を掲げると、空から雷が落ちる
  bolt: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, main = ts[0];
      this.setCam(V3(h.x + 1.3, 1.4, h.z + 2.6), V3(main.home.x * 0.7, 1.4, main.home.z), { speed: 5 });
      this.face(e, main.home);
      await this.tweenPose(m, POSES.raise, 0.2);
      const tip = m.tipPos();
      this.fx.sprite(tip, c.col, 1.0, 0.35);
      this.fx.bolt(tip, tip.clone().add(V3(0, 4, 0)), c.col, { life: 0.18, segs: 8, jag: 0.15, r: 0.02 });
      Sfx.zap();
      await GFX.delay(0.15);
      this.foeCam(ts, 1.6);
      await GFX.delay(0.12);
      ts.forEach((t, i) => this.thunder(t, c.col, i === 0 ? 1.3 : 1));
    },
    async hop(e, te, c) { this.thunder(te, c.col, 1); await GFX.delay(0.06); },
  },
  // 氷：足もとに魔法陣、地面から氷柱が突き出す
  ice: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, main = ts[0];
      this.setCam(V3(h.x + 1.3, 1.4, h.z + 2.6), V3(main.home.x * 0.7, 1.0, main.home.z), { speed: 5 });
      this.face(e, main.home);
      await this.tweenPose(m, POSES.cast, 0.2);
      this.fx.swirl(m.tipPos(), c.col, { r: 0.25, life: 0.5 });
      this.foeCam(ts, 1.0);
      for (const t of ts) this.fx.sigil(t.home.clone().add(V3(0, 0.06, 0)), c.col, { r: t.model.radius * 1.8 + 0.6, life: 0.9 });
      await GFX.delay(0.3);
      ts.forEach((t, ti) => {
        const r = t.model.radius, n = ti === 0 ? 6 : 4;
        for (let j = 0; j < n; j++) {
          const a = j / n * Math.PI * 2 + Math.random() * 0.5, d = r * (0.5 + Math.random() * 0.5);
          this.fx.iceSpike(t.home.clone().add(V3(Math.cos(a) * d, 0, Math.sin(a) * d)), { h: (0.7 + Math.random() * 0.7) * Math.max(1, r), r: 0.16 * Math.max(1, r), dir: a, tilt: 0.4, life: 1.1, color: c.col });
        }
      });
      await GFX.delay(0.12);
    },
  },
  // ダイヤモンドダスト：杖を掲げると空気が凍り、きらめく氷の粒が敵のまわりで渦を巻く。
  //   粒が敵へ吸いこまれると体から氷の結晶がはじけ出し、砕けて、きらきら舞いおちる（アイス・改の「足もとの魔法陣と氷柱」とは別の見せ方）
  diamondDust: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), tall = this.enemyTall();
      this.focus(e); this.face(e, cen);
      this.dim(1, 0.5, [0.72, 0.84, 1.0]);
      // 杖を立てると、まわりの空気から氷の粒が杖の先へ集まる
      this.staffCam(e);
      this.fx.swirl(h.clone(), '#cfefff', { r: 0.5, life: 0.7, tilt: 0.1, y0: 0.1, y1: 1.1, width: 0.015, k: 1.6 });
      await this.tweenPose(m, POSES.staffUp, 0.2);
      const tip = m.tipPos(), from = [];
      for (let i = 0; i < 36; i++) from.push(tip.clone().add(V3(Math.random() - 0.5, Math.random() * 0.8 - 0.2, -Math.random()).normalize().multiplyScalar(0.8 + Math.random() * 0.8)));   // カメラのない奥がわから
      this.frostDust(36, 0.5, (i, t, P) => { const k = Ease.in(Math.min(1, t * 1.15)); P.lerpVectors(from[i], tip, k); return Math.min(1, t * 6) * (1 - k * 0.8); }, { size: 0.045 });
      [1319, 1568, 1976, 2349].forEach((f, i) => Sfx.tone(f, 0.35, 'triangle', 0.035, 0, i * 0.09));
      await GFX.delay(0.45);
      this.glint(tip, '#e8fbff', 0.45);
      Sfx.tone(2637, 0.5, 'sine', 0.05);
      await GFX.delay(0.22);
      // 敵がわへ切りかえ：地面が白く凍りつき、無数の氷の粒がきらめきながら敵のまわりで渦を巻く
      const R = Math.max(...ts.map(t => Math.abs(t.home.x - cen.x) + t.model.radius)) + 1.2, top = 2.6 + tall;
      const camP = V3(cen.x + 1.2, 2.2 + tall * 0.5, cen.z + 7.4 + tall * 1.2), camL = V3(cen.x, 1.3 + tall * 0.4, cen.z);
      this.setCam(camP, camL, { snap: true });
      this.setCam(camP.clone().lerp(camL, 0.15), camL, { speed: 1.2 });   // ゆっくり寄る
      this.frostGround(cen.clone().add(V3(0, 0.03, 0)), R + 0.6, 2.2);
      Sfx.noise(1.3, 0.07, 5200);
      for (let i = 0; i < 2; i++) this.fx.swirl(cen.clone().add(V3(0, 0.5 + i * 1.0, 0)), '#cfefff', { r: R * (0.85 - i * 0.2), life: 1.1, tilt: 0.12, speed: 3.5, arc: 3, width: 0.012, k: 2.5, y1: 0.5 });
      const hp = ts.map(t => this.hitPoint(t.u)), N = 150, TB = 1.0, TC = 0.3;
      const mo = Array.from({ length: N }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: R * (0.25 + Math.random() * 0.75), y: 0.2 + Math.random() * top, w: (1.2 + Math.random() * 1.4) * (i % 2 ? 1 : 0.8),
        to: hp[i % hp.length].clone().add(V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.4)) }));
      const swirlAt = (o, sec, P) => { const a = o.a + o.w * sec, r = o.r * (1 - sec * 0.15); return P.set(cen.x + Math.cos(a) * r, o.y + Math.sin(sec * 3 + o.a) * 0.15, cen.z + Math.sin(a) * r * 0.6); };
      this.frostDust(N, TB + TC, (i, t, P) => {
        const o = mo[i], sec = t * (TB + TC);
        if (sec < TB) { swirlAt(o, sec, P); return Math.min(1, sec * 4); }
        const k = Ease.in((sec - TB) / TC);
        swirlAt(o, TB, P).lerp(o.to, k);
        return 1 - k * 0.6;
      }, { size: 0.06 });
      for (let i = 0; i < 12; i++) {
        const sec = 0.12 + i * 0.07;
        GFX.delay(sec).then(() => { this.glint(swirlAt(mo[(Math.random() * N) | 0], sec, V3()), '#ffffff', 0.45); Sfx.tone(2000 + Math.random() * 1500, 0.2, 'sine', 0.02); });
      }
      await GFX.delay(TB);
      Sfx.tone(880, 0.3, 'sine', 0.04, 1400);   // 粒が吸いこまれる
      await GFX.delay(TC);
      // 粒が敵に吸いこまれると、体から氷の結晶がはじけ出して閉じこめる
      Sfx.noise(0.25, 0.25, 6500); Sfx.tone(3200, 0.25, 'triangle', 0.04, -1200);
      const hold = 0.36;
      this.iceBloom(ts, hold);
      for (const t of ts) this.squash(t, 0.3);
      GFX.shake(0.12);
      await GFX.delay(hold);
      // 砕けて、きらきら舞いおちる（ダメージの数字が出るあいだも舞いつづける）
      Sfx.noise(0.6, 0.28, 7000); [3136, 2637, 2093].forEach((f, i) => Sfx.tone(f, 0.4, 'triangle', 0.035, -300, i * 0.05));
      for (const p of hp) this.fx.shards(p, '#bfefff', 8, 4.5);
      const M = Math.min(180, ts.length * 36), fall = Array.from({ length: M }, (_, i) => ({ p: hp[i % hp.length], v: V3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(1.5 + Math.random() * 3) }));
      this.frostDust(M, 1.8, (i, t, P) => {
        const o = fall[i], sec = t * 1.8, d = (1 - Math.exp(-2.5 * sec)) / 2.5;
        P.copy(o.p).addScaledVector(o.v, d); P.y -= sec * 0.35;
        return t < 0.6 ? 1 : (1 - t) / 0.4;
      }, { size: 0.055 });
      GFX.flash('#e8fbff', 0.25, 0.3);
      this.dim(0, 0.8);
      await GFX.delay(0.1);
    },
  },
  // ---------------- シロ（見習いの杖） ----------------
  // ちょう天才メテオ：足もとに金の魔法陣。杖を天へつき上げると、金の雷が空へかけのぼり、敵の上の空に大きな魔法陣がひらく。
  //   流れ星が降りそそいだあと、陣を割って、割れ目の赤く光る大岩が炎をまとってあらわれる。
  //   シロは敵に背を向けて杖を外へ立て、ドヤ顔。そのうしろへ隕石が落ちて、敵の列ごと吹きとばす。
  //   第七章で失敗を受け入れたあと（shiroGrow）の本物の技。それまではふつうの必殺技の動き（data.js の ult の anim）
  tensaiMeteor: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), tall = this.enemyTall(), was = m.face && m.face.expr;
      const zF = Math.max(...ts.map(t => t.home.z + t.model.radius));   // いちばん手前の敵の前のはし
      const R = Math.max(2.2, ...ts.map(t => Math.abs(t.home.x - cen.x) + t.model.radius + 0.6));   // 敵の列の半幅
      this.hitGlow = 0.35;   // 命中の光で、爆発が白くうもれないように（attackEnd で戻る）
      this.fit = null;   // 背の高い敵に合わせて引かない（寄りの画でシロが小さくなる）
      this.focus(e); this.face(e, cen);
      // 夕焼けの赤むらさきに沈める（明るい草原でも、金の光と炎が見えるように）。隕石が落ちると、もとの明るさへ
      const U = GFX.grade.uniforms, dusk = (k, dur) => { const d0 = U.desat.value; this.dim(k, dur, [0.6, 0.42, 0.56]); return GFX.tween(dur, t => { U.desat.value = lerp(d0, 0.18 * k, t); }, Ease.inOut, true); };
      dusk(1, 0.6);
      // 画ごとのカメラのレール（次の画に切りかえたら、前のレールは止まる）
      let shot = 0;
      const rail = (dur, p0, p1, l0, l1, f0, f1, ease = Ease.inOut) => {
        const id = ++shot, P = V3(), L = V3();
        this.cut(p0, l0, { fov: f0 });
        return GFX.tween(dur, k => { if (id === shot) { this.setCam(P.lerpVectors(p0, p1, k), L.lerpVectors(l0, l1, k), { snap: true }); this.setFov(lerp(f0, f1, k)); } }, ease);
      };
      // ① 天才のかまえ：前の斜め下から。足もとに金の魔法陣がひらき、杖を天へつき上げると、まわりの光が杖の先へ集まる
      const P1 = V3(h.x + 1.75, 0.55, h.z - 2.0), L1 = V3(h.x - 0.05, 1.0, h.z);
      rail(0.84, V3(h.x + 2.0, 0.6, h.z - 2.35), P1, V3(h.x - 0.05, 0.92, h.z), L1, 38, 36, Ease.out);
      if (m.face) m.face.set('smug');
      this.geniusSigil(V3(h.x, 0.04, h.z), 1.2, 1.3, { spin: 1.1 });
      Sfx.tone(196, 0.8, 'triangle', 0.035, 196);
      const aim = this.swordAim(m), fwd = V3(Math.sin(m.group.rotation.y), 0, Math.cos(m.group.rotation.y));
      const d0 = aim.dir.clone(), d1 = V3(0, 1, 0).addScaledVector(fwd, 0.12).normalize(), from = { ...m.pose };
      await GFX.tween(0.24, k => {
        for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], TENSAI_UP[key] || 0, k);
        aim.dir.copy(d0).lerp(d1, k).normalize();
      }, Ease.out);
      const tip = m.tipPos();
      this.fx.sprite(tip, GENIUS, 0.3, 0.6, { k: 2.2, grow: 2.6 });
      Sfx.tone(392, 0.6, 'sine', 0.03, 600);
      await this.every(0.6, 30, i => {   // 光の粒が、シロのうしろ・上から杖の先へ（顔の前を通らない）
        const d = V3(Math.random() - 0.5, 0.2 + Math.random() * 0.8, 0.2 + Math.random() * 0.6).normalize().multiplyScalar(0.7 + Math.random() * 0.5);
        this.p.emit(tip.clone().add(d), d.multiplyScalar(-1 / 0.32), hdr(i % 3 ? GENIUS : '#ffffff', 2.6), { life: 0.32, size: 0.08, drag: 0 });
      });
      // ② 天へ：杖の先から金の雷が空へかけのぼり、カメラも見上げて追う
      const sky = tip.clone().add(V3(-0.5, 12, -2.5));
      this.fx.bolt(tip, sky, GENIUS, { life: 0.42, segs: 18, jag: 0.32, r: 0.04, k: 3 });
      this.fx.bolt(tip, sky, '#ffffff', { life: 0.32, segs: 18, jag: 0.28, r: 0.014, k: 2.5 });
      this.fx.sprite(tip, '#fff2c0', 0.8, 0.25, { k: 2.5 });
      Sfx.zap(); Sfx.tone(900, 0.45, 'sawtooth', 0.03, 1600);
      Sfx.noise(0.5, 0.22, 5200); GFX.flash(GENIUS, 0.12, 0.2);
      await rail(0.34, P1, P1.clone().add(V3(0.1, -0.1, 0.2)), L1, L1.clone().add(V3(-0.2, 4.0, -1.6)), 36, 40, Ease.in);
      // ③ 空がひらく：敵の手前の低いところから、敵の上の空を見上げる（地平の木や山が入らないよう、空だけの画に）。
      //   大きな魔法陣がひらき、流れ星が降りそそいだあと、陣を割って大岩があらわれ、こちらへ向かってくる
      this.focus(null);   // 敵がわの画では、手前の仲間を隠す
      const S = V3(cen.x - 1.0, 8.2 + tall, cen.z - 2.2), Rs = 4.0 + R * 0.3, I = V3(cen.x, 0.6, cen.z);
      const P3 = V3(cen.x + 1.0, 0.3, zF + 2.4), L3 = V3(cen.x - 0.6, 6.2 + tall, cen.z - 2.0);
      rail(1.2, P3, P3.clone().add(V3(-0.1, 0.05, 0.3)), L3, L3.clone().add(V3(0, -0.6, 0)), 56, 52);
      this.geniusSigil(S, Rs, 2.2, { spin: 0.45, k: 2.6, down: true });
      Sfx.tone(98, 1.5, 'sawtooth', 0.05, 30); Sfx.noise(1.5, 0.07, 300);   // ゴゴゴ……
      for (let i = 0; i < 6; i++) GFX.delay(i * 0.2).then(() => GFX.shake(0.05));
      const fire = this.fireBits(GFX.low ? 360 : 640, 3.4);
      await GFX.delay(0.2);
      // 流れ星：陣のあちこちから、敵のうしろへ斜めに降りそそぐ（はじける炎で、敵のかげが浮かびあがる）
      const N = GFX.low ? 4 : 6;
      for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * Rs * 0.6, tg = ts[i % ts.length];
        const p0 = S.clone().add(V3(Math.cos(a) * rr, -0.3, Math.sin(a) * rr)), p1 = V3(tg.home.x + (Math.random() - 0.5) * 1.6, 0.1, tg.home.z - tg.model.radius - 0.4 - Math.random() * 1.6);
        GFX.delay(i * 0.11 + Math.random() * 0.05).then(() => this.smallMeteor(p0, p1, 0.32 + Math.random() * 0.08, fire));
      }
      await GFX.delay(0.3);
      // 大岩：陣のまんなかから押しだされるように出てきて、ゆっくり敵の列へ向かう
      const rock = this.meteor(1.3 + Math.min(0.6, R * 0.1), fire, 3.2), path = f => V3().lerpVectors(S, I, f);
      Sfx.tone(60, 1.2, 'sawtooth', 0.07, -15); Sfx.noise(1.0, 0.1, 900);
      const F0 = 0.28;
      await GFX.tween(0.72, (k, p) => {
        rock.s = Ease.out(Math.min(1, p / 0.45));
        rock.to(path(F0 * Ease.in(p)).add(V3(0, (1 - rock.s) * 0.8, 0)));   // 陣の上から、くぐって出てくる
      }, Ease.linear);
      // ④ ドヤ：シロは敵に背を向け、杖を外へ立てて、目をつむる。そのうしろの空から、隕石が落ちる
      this.focus(e);
      m.group.rotation.y = 0;   // カメラのほう（+Z）を向く
      m.setPose(TENSAI_DOYA);
      aim.dir.set(-0.5, 0.85, -0.15).normalize();   // 右手の杖を、外の斜め上へ
      if (m.face) m.face.shut = true;
      // カメラは味方の列のうしろ（ふり向いたシロの前）の左。うしろの敵（いちばん右）のダメージの数字がシロの顔にかからないよう、
      //   その敵がシロの顔より左に見えるまで、カメラを左へずらす（列が長いと届かないので、ほどほどで止める）。
      //   見る向きは、シロが画面の右寄り（まんなかから 19° ほど）に来るように
      const zc = h.z + 1.95, zl = h.z - 2.0, side = (cx, x, z) => Math.atan2(x - cx, zc - z);
      const eR = ts.reduce((a, t) => t.home.x > a.home.x ? t : a, ts[0]);
      let cx = h.x - 0.95;
      while (cx > h.x - 1.7 && side(cx, h.x, h.z) - side(cx, eR.home.x, eR.home.z) < 0.245) cx -= 0.05;
      const L4 = V3(cx + (zc - zl) * Math.tan(side(cx, h.x, h.z) - 0.34), 1.15, zl);
      const P4 = V3(cx - 0.1, 0.55, zc + 0.35);
      rail(1.6, P4, P4.clone().add(V3(0.1, 0.02, -0.35)), L4, L4.clone().add(V3(0, 0.15, 0)), 40, 38, Ease.out);
      await GFX.tween(0.3, k => rock.to(path(F0 + (1 - F0) * k)), Ease.in);
      rock.done();
      // ⑤ どーん：敵の列をのみこむ炎（まんなかから列のはしへ走る）・地をはう土けむりの輪・飛びちる岩・焼けあと。シロのところまで風がとどく
      const g = V3(cen.x, 0.05, cen.z), core = V3(cen.x, 0.8, cen.z), low = GFX.low;
      Sfx.slam(); this.boomSfx(2.4); Sfx.noise(1.2, 0.25, 600);
      GFX.flash('#ffd8a0', 0.15, 0.25); GFX.shake(0.6);
      dusk(0, 1.2);
      const blast = this.fireBits(low ? 420 : 760, 2.6);
      this.fx.sprite(core, '#fff0c0', R * 1.3, 0.5, { k: 1.2, grow: 1.6 });   // 火の玉のまんなかが、しばらく白く熱い
      this.fireBlast(blast, core, R * 0.55, low ? 150 : 260, { flat: 0.35, life: 1.1 });
      const K = Math.round(R * 2);
      for (let i = 0; i <= K; i++) {
        const x = cen.x - R + 2 * R * i / K;
        GFX.delay(Math.abs(x - cen.x) * 0.03).then(() => this.fireBlast(blast, V3(x, 0.35, cen.z + (Math.random() - 0.5) * 0.8), 0.75, low ? 8 : 14, { flat: 0.7, life: 0.8 }));
      }
      for (const t of ts) GFX.delay(0.04 + Math.random() * 0.1).then(() => { this.fireBlast(blast, this.hitPoint(t.u), 0.4 + t.model.radius * 0.35, low ? 16 : 28); this.squash(t, 0.35); });
      // 地をはう輪と土けむり
      this.fx.ring(g, '#ffb060', { r: R * 2.5, life: 0.6, width: 0.4 });
      this.fx.ring(g, '#fff4d8', { r: R * 1.7, life: 0.45, width: 0.2 });
      const dust = this.fireBits(low ? 60 : 110, 1.3, { ramp: [[0, '#e8d4b4'], [0.5, '#b8a088'], [1, '#8a7a6e']] });
      for (let i = 0; i < (low ? 60 : 110); i++) {
        const a = Math.random() * Math.PI * 2, d = V3(Math.cos(a), 0, Math.sin(a) * 0.7);
        dust.emit(g.clone().addScaledVector(d, R * 0.7).setY(0.25 + Math.random() * 0.3), d.multiplyScalar(5 + Math.random() * 5).setY(0.6 + Math.random()), 0.5 + Math.random() * 0.5, 1.1, 2.2);
      }
      this.scorch(g, R * 1.15, 2.4);
      this.rockBits(core, GFX.low ? 10 : 16, { speed: 8, size: 0.08 + R * 0.012 });
      this.p.burst(core, hdr('#ffb040', 2.5), GFX.low ? 40 : 70, { speed: 10, up: 1.2, life: 1.1, size: 0.1, grav: 5 });
      // 風：爆発のほうから、シロのわきを抜けてカメラへ土けむりが吹く
      this.every(0.5, 24, () => this.p.emit(V3(h.x + (Math.random() - 0.5) * 2.4, 0.1 + Math.random() * 0.9, h.z - 1.2 - Math.random()), V3((Math.random() - 0.5) * 1.5, 0.4, 5 + Math.random() * 3), hdr('#ffd8a0', 1.2), { life: 0.5, size: 0.1, drag: 1 }));
      // ふふん：目をあけて、きらり
      await GFX.delay(0.28);
      if (m.face) { m.face.shut = false; m.face.blinkT = 0; }   // すぐあける（blinkT が残っていると、0.3 秒とじたまま）
      this.tweenPose(m, { ...TENSAI_DOYA, headX: -0.28 }, 0.2);
      await GFX.delay(0.06);
      this.glint(m.eyePos(1), '#fff4c8', 0.22);
      Sfx.tone(1800, 0.15, 'triangle', 0.04, 400);
      await GFX.delay(0.12);
      // 敵へ向きなおるのは attackEnd が向きを戻したとき（ここでくるっと回して、杖と顔を戻す）。
      //   カメラは引きの画へ切りかえる（寄りの画からなめらかに引くと、となりの仲間の頭のすぐうしろを通る）
      const stay = () => {
        if (Math.abs(m.group.rotation.y) < 1e-6 && stay.t-- > 0) return;
        this.late.delete(stay);
        aim.release(0.25);
        if (m.face) { if (m.face.shut) m.face.blinkT = 0; m.face.shut = false; m.face.set(was || 'neutral'); }
        const r1 = m.group.rotation.y;
        m.group.rotation.y = 0;
        GFX.tween(0.3, k => { m.group.rotation.y = lerp(0, r1, k); });
        shot++;   // ドヤの画のレールを止める
        if (r1 !== 0) { this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook); }
      };
      stay.t = 300; this.late.add(stay);
    },
  },
  // ---------------- シロ（まじめな杖）：説明書どおりの、きっちりした魔法 ----------------
  // きちょうめんな雷雨：まず、はかる。杖を敵へまっすぐ向けると、杖の七つの目もりが根もとから順にともり、杖の先で地面をとんと突く。
  //   突いたところから光の線が地面をまっすぐ走り、敵の足もとに、同じ大きさのます目をきっちり引く（方眼紙）。
  //   空が暗くなって、底のまっすぐな雨雲が左から順に並び、等しい間の雨が降る。雷は直角に折れながら落ちて（定規で引いたような稲妻）、
  //   ねらった敵のます目を光らせる（kichoStrike。二つめからは hop）。七つ落としきると、ます目の線を電気が走り（kichoShock）、
  //   雨は空中でぴたりと止まって消え、雲もます目も順にたたまれる（kichoDone）。シロを映すのは、はじめの「はかる」だけ
  kichoStorm: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home;
      this.fit = null;   // 背の高い敵に合わせて引かない
      this.hitGlow = 0.4; this.breakGlow = 0.5;   // 命中・撃破の光で、雷と雨が白くうもれないように（attackEnd で戻る）
      this.hitRing = false;   // 命中の丸い輪を出さない（この技の光は四角）
      this.focus(e);
      const K = this.kichoBegin(e), S = K.stage = this.kichoStage(h);
      this.face(e, V3(h.x, 0, S.gz1));   // ます目へまっすぐ（ななめを向かない）
      // ① はかる：杖を持つがわの真横から（杖が定規のように横に見える）。杖を敵へまっすぐ向けると、目もりが根もとから順にともる
      const P1 = V3(h.x + 3.5, 0.8, h.z - 0.8), L1 = V3(h.x - 0.1, 0.62, h.z - 1.3);
      K.rail(1.2, P1, P1.clone().add(V3(-0.25, 0, 0)), L1, L1, 38, 36, Ease.out);
      if (m.face) m.face.set('serious');
      this.weaponGrow(m, 1.6, 0.15);   // 細い杖で、そのままでは目もりが見えない
      const aim = K.aim = this.swordAim(m), d0 = aim.dir.clone(), fwd = V3(0, 0.1, -1).normalize();
      let from = { ...m.pose };
      await GFX.tween(0.2, k => {
        for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], KICHO_POINT[key] || 0, k);
        aim.dir.copy(d0).lerp(fwd, k).normalize();
      }, Ease.out);
      const rings = K.rings = this.kichoRings(m);
      for (let i = 0; i < 7; i++) { rings.on(i); Sfx.tone(KICHO_NOTES[i], 0.14, 'triangle', 0.03); await GFX.delay(0.045); }
      await GFX.delay(0.08);
      // とん：前へかがんで、杖の先で少し前の地面を突く（手が少し下がるぶんも見こんで、先がちょうど地面に着く向きに）
      const hand = m.handPos().add(V3(0, -0.05, 0)), len = m.tipPos().distanceTo(m.handPos());
      const ahead = Math.sqrt(Math.max(0, len * len - (hand.y - 0.03) ** 2)), at = V3(hand.x, 0.03, hand.z - ahead);
      const d1 = aim.dir.clone(), d2 = at.clone().sub(hand).normalize();
      from = { ...m.pose };
      await GFX.tween(0.08, k => {
        for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], KICHO_TAP[key] || 0, k);
        aim.dir.copy(d1).lerp(d2, k).normalize();
      }, Ease.in);
      Sfx.tone(196, 0.09, 'sine', 0.07, -50); Sfx.noise(0.05, 0.06, 1800);   // とん
      rings.off();
      this.fx.sprite(at.clone().setY(0.08), KICHO, 0.45, 0.2, { k: 2.4 });
      this.kichoSquare(at, [0.25, 0.25], 3.2, 0.3);
      GFX.tween(0.6, k => { K.S = k; }, Ease.inOut);   // 突いたとたん、空が暗くなる
      // 光の線が、ます目の手前のはしへ、まっすぐ走る（カメラも線を追って前を向く）
      K.grid = this.kichoGrid(S, at);
      Sfx.noise(0.3, 0.05, 5200);   // しゅっ
      const P2 = this.camera.position.clone();
      await K.rail(0.24, P2, P2.clone().add(V3(0, 0.15, -0.6)), L1, V3(at.x - 0.3, 0.1, at.z - 4.2), 36, 40, Ease.in);
      // ② ます目と雨雲：敵の列の正面の少し高いところから（仲間は隠す）。ます目がひろがり、雨雲が左から順に並んで、雨が降りだす
      this.focus(null);
      K.rail(8, S.P, S.P.clone().lerp(S.L, 0.08), S.L, S.L, S.fov, S.fov - 2, Ease.out);   // ゆっくり寄る（次の画で止まる）
      K.cloud = this.kichoCloud(S);
      Sfx.noise(1.0, 0.09, 260); Sfx.tone(65, 0.9, 'sawtooth', 0.035, -12);   // ごろごろ……
      GFX.delay(0.25).then(() => { if (this.kicho === K && !K.ended) K.rain = this.kichoRain(S); });   // 雲が並びかけたところで、雨が降りだす
      await K.grid.done;
      await GFX.delay(0.05);
      // ③ 落雷（一つめ。二つめからは hop）
      await this.kichoStrike(ts[0]);
    },
    async hop(e, te, c) {
      if (!this.kicho) { this.thunder(te, c.col, 1); await GFX.delay(0.06); return; }
      this.fit = null;
      await this.kichoStrike(te);
    },
  },
  // 七つ落としきったあと：雷の落ちたます目から外へ、ます目の線を電気が走り、雨も金に光って、敵がしびれる（このあと技の run で感電をかける）
  kichoShock: {
    async attack(e, ts) {
      this.focus(null);   // motion が仲間を出すので、すぐ隠す（カメラは仲間のうしろにいる）
      const K = this.kicho; if (!K) return;
      this.fit = null;
      if (!ts.length) return;
      K.zap = 1; K.F = 1;
      K.grid.surge();
      Sfx.zap(); Sfx.noise(0.45, 0.1, 4200); Sfx.zap();
      for (const t of ts) this.sparks(t, 0.45);
      await GFX.delay(0.25);
    },
  },
  // 雨があがる：雨は空中でぴたりと止まってから、ふっと消える。雲は左から順に、ます目は引いた順の逆にたたまれて、空が明るくなる。
  //   カメラは敵の列のまま（シロは映さない）
  kichoDone: {
    async attack(e) {
      this.focus(null);
      const K = this.kicho; if (!K) return;
      if (!K.rain || !K.cloud || !K.grid) { this.kichoEnd(K); return; }
      const m = e.model;
      this.fit = null;
      // 隠れているあいだに、シロの構えを戻しておく（引きの画にもどったとき、かがんだままにならないよう）
      this.tweenPose(m, POSES.ready, 0.3);
      if (K.aim) { K.aim.release(0.3); K.aim = null; }
      this.weaponGrow(m, 1, 0.3);
      K.rain.freeze(); Sfx.tone(1319, 0.08, 'triangle', 0.03);   // ぴたっ
      await GFX.delay(this.b.aliveEnemies().length ? 0.3 : 0.15);   // 感電の文字を見せる
      K.rain.fade(0.15);
      K.cloud.fold(0.4);
      GFX.tween(0.6, k => { K.S = 1 - k; }, Ease.inOut);
      Sfx.wind(0.5, 0.03, 900, 2400, 0.1);   // ふっ
      await GFX.delay(0.1);
      await K.grid.fold(0.35);
      Sfx.tone(1568, 0.05, 'square', 0.02);   // かちっ（しまいおえた）
      await GFX.delay(0.08);
      this.kichoEnd(K);
      // いつもの引きの画へ切りかえる（敵の列の正面からなめらかに引くと、仲間の列を通りぬける）
      this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook);
    },
  },
  // ---------------- シロ（大ばくはつの杖）：まんがの爆発。火の玉と、もくもくの黒い煙 ----------------
  // ぼんっ：火花をちらす玉がぽーんと山なりに飛んでいき、敵の前でぼんっ（となりの敵にも小さく）
  pon: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, t = ts[0];
      this.setCam(V3(h.x + 1.3, 1.4, h.z + 2.6), V3(t.home.x * 0.7, 1.0, t.home.z), { speed: 5 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.cast, 0.18);
      const tip = m.tipPos(), to = this.hitPoint(t.u);
      this.p.burst(tip, hdr('#ffd060', 3), 10, { speed: 1.5, up: 1, life: 0.35, size: 0.07, grav: 4 });
      Sfx.toss();
      this.foeCam(ts, 0.9, 4);
      await this.fx.projectile(tip, to, c.col, { dur: 0.42, size: 0.35, arc: 1.1 });
      this.boom(to, 0.5 + t.model.radius * 0.4, { smoke: 6 });
      this.boomSfx(0.6);
      this.squash(t, 0.25);
      ts.slice(1).forEach((a, i) => GFX.delay(0.08 + i * 0.05).then(() => { this.boom(this.hitPoint(a.u), 0.3 + a.model.radius * 0.25, { smoke: 3, ring: false, sparks: 10 }); this.squash(a, 0.15); }));
      await GFX.delay(0.12);
    },
  },
  // ばくはつ魔法：杖の先で導火線のように火花がちりちり。赤い魔法の玉が敵のまんなかへ落ちて、ピッ、ピッ、ピピッと光り、敵から敵へ爆発が走る
  //   大成功（opt.boom === 'great'）は大きく、金の星が散る。自分もまきこまれたときは、技の run から B.motion(s, 'soot')
  bakuhatsu: {
    async attack(e, ts, c) {
      const m = e.model, cen = this.enemyCenter(), great = c.opt.boom === 'great', g = great ? 1.35 : 1;
      this.focus(e); this.face(e, cen);
      this.staffCam(e);
      await this.tweenPose(m, POSES.staffUp, 0.18);
      const tip = m.tipPos();
      Sfx.noise(0.5, 0.05, 6500);
      this.fx.sprite(tip, '#ffa040', 0.5, 0.5, { k: 2.5, grow: 1.4 });
      await this.every(0.45, 24, () => this.p.emit(tip, V3((Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4), hdr(Math.random() < 0.5 ? '#ffd060' : '#ff7a2a', 3), { life: 0.4, size: 0.12, grav: 5, drag: 0.5 }));
      this.focus(null);   // 敵がわの画では、手前の仲間を隠す
      const core = cen.clone().add(V3(0, 1.0, 0));
      this.boomCam(ts, 0);
      Sfx.toss();
      await this.fx.projectile(cen.clone().add(V3(-2.5, 6, 1.5)), core, '#ff4a2a', { dur: 0.35, size: 0.8, arc: 0 });
      // 魔法の玉：赤い玉がふくらみながら、だんだん速く白く光る
      const orb = this.magicOrb(core, 0.6);
      await GFX.delay(0.6);
      orb.visible = false;
      // ばくはつ：まんなかで大きく。そこから外へ、敵から敵へ
      this.boom(core, 1.3 * g, { smoke: 9 });
      this.boomSfx(1.2 * g);
      GFX.shake(0.25 * g);
      for (const t of ts) GFX.delay(0.05 + Math.abs(t.home.x - cen.x) * 0.04).then(() => { this.boom(this.hitPoint(t.u), (0.55 + t.model.radius * 0.4) * g, { smoke: 4, ring: false, sparks: 14 }); this.squash(t, 0.3); });
      if (great) for (let i = 0; i < 9; i++) GFX.delay(0.1 + i * 0.04).then(() => this.glint(core.clone().add(V3((Math.random() - 0.5) * 6, Math.random() * 2.2, 0.5)), '#ffd84a', 0.6));
      await GFX.delay(0.2);   // 仲間は attackEnd（wide）で戻る
    },
  },
  // ちょう大ばくはつ：画面が赤黒く沈み、杖の先へ力が集まる。玉が空へ上がって、敵のまんなかへ落ちる。
  //   真っ白に光ったあと、敵全体をのみこむ火の玉と、きのこ雲。毛が爆発するのは、技の run から B.motion(s, 'frizz')
  chouBakuhatsu: {
    async attack(e, ts, c) {
      const m = e.model, cen = this.enemyCenter(), was = m.face && m.face.expr;
      this.focus(e); this.face(e, cen);
      this.dim(1, 0.5, [0.86, 0.6, 0.55]);
      this.staffCam(e);
      if (m.face) m.face.set('joy');
      await this.tweenPose(m, POSES.staffUp, 0.2);
      const tip = m.tipPos();
      Sfx.tone(70, 1.0, 'sawtooth', 0.08, 30); Sfx.tone(300, 0.9, 'triangle', 0.04, 900);
      // 杖の先に赤い光がふくらみ、まわりから火の粉が吸いこまれる（顔にかからないよう、奥がわ・上がわから）
      const glow = this.fx.sprite(tip, '#ff5a2a', 0.2, 1.0, { k: 2.5, grow: 4 });
      this.fx.swirl(tip, '#ff6a2a', { r: 0.28, life: 0.9, tilt: 0.4, speed: 12, width: 0.008, k: 2 });
      for (let i = 0; i < 3; i++) GFX.delay(i * 0.26).then(() => this.fx.ring(e.home.clone().add(V3(0, 0.05, 0)), '#ff6a2a', { r: 1.6 - i * 0.3, life: 0.5, width: 0.1, k: 2.5 }));   // 足もとから熱の輪
      await this.every(0.85, 36, i => {
        const d = V3(Math.random() - 0.5, Math.random() * 0.8, -Math.random()).normalize().multiplyScalar(0.8 + Math.random() * 0.4);
        this.p.emit(tip.clone().add(d), d.multiplyScalar(-2.4), hdr(i % 3 ? '#ff7a2a' : '#ffd060', 3), { life: 0.36, size: 0.12, drag: 0 });
        if (i % 6 === 0) GFX.shake(0.04);
      });
      glow.visible = false;
      // 玉が空へ
      Sfx.toss(); Sfx.tone(600, 0.35, 'sine', 0.05, 1400);
      await this.fx.projectile(tip, tip.clone().add(V3(0, 5, -1)), '#ffb04a', { dur: 0.3, size: 0.5, arc: 0 });
      // 引きの画で：空から落ちてくる（手前の仲間は隠す）
      this.focus(null); if (m.face) m.face.set(was || 'neutral');
      const core = cen.clone().add(V3(0, 0.6, 0)), R = Math.max(2.2, ...ts.map(t => Math.abs(t.home.x - cen.x) + t.model.radius + 0.6));
      this.boomCam(ts, 1);
      Sfx.tone(2200, 0.5, 'sine', 0.05, -1800);
      await this.fx.projectile(cen.clone().add(V3(1.0, 10, 0)), core, '#fff0b0', { dur: 0.5, size: 1.0, arc: 0 });
      // どかーん
      GFX.flash('#ffffff', 0.6, 0.25);
      Sfx.slam(); this.boomSfx(2);
      GFX.shake(0.5);
      this.boom(core, R * 0.6, { smoke: 0, ring: false, sparks: 0, k: 1.25, life: 0.85, lumps: 9, glow: false });
      this.fx.ring(cen.clone().add(V3(0, 0.06, 0)), '#ffb060', { r: R * 2.6, life: 0.8, width: 0.4 });
      this.fx.ring(cen.clone().add(V3(0, 0.06, 0)), '#ffffff', { r: R * 1.8, life: 0.6, width: 0.2 });
      this.p.burst(core, hdr('#ffc060', 3), 90, { speed: 12, up: 0.5, life: 0.9, size: 0.14, grav: 5 });
      this.mushroom(cen, R);
      for (const t of ts) { this.squash(t, 0.35); GFX.delay(0.15 + Math.random() * 0.15).then(() => this.boom(this.hitPoint(t.u), 0.5 + t.model.radius * 0.4, { smoke: 3, ring: false, sparks: 10 })); }
      this.dim(0, 1.0);
      await GFX.delay(0.45);   // 仲間は attackEnd（wide）で戻る
    },
  },
  // 爆発のあおりで、自分もまきこまれる：煙につつまれて、すすけて、けほっ（ばくはつ魔法）
  soot: {
    async attack(e) { await this.blowback(e, false); },
  },
  // 毛が爆発：煙が晴れると、頭の毛がぼわっとふくらんでいる（ちょう大ばくはつ）
  frizz: {
    async attack(e) { await this.blowback(e, true); },
  },
  // 失敗した魔法：魚が降ってくる
  fish: {
    async attack(e, ts, c) {
      const m = e.model;
      this.foeCam(ts, 1.4, 5);
      await this.tweenPose(m, POSES.raise, 0.2);
      this.fx.sprite(m.tipPos(), '#8fd8ff', 0.8, 0.35);
      for (const t of ts) for (let i = 0; i < 3; i++) this.dropFish(t, i * 0.09 + Math.random() * 0.06);
      await GFX.delay(0.55);
    },
  },
  // 三つののろい：マオウの肩ごしに。笏の先から、三つののろいの火の玉（炎・雷・裂）が一つずつ出て、マオウのまわりを回り、
  //   順に敵へ飛びこんで、それぞれのしるしをつける
  curse3: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, t = ts[0], was = m.face && m.face.expr;
      const look = h.clone().lerp(t.home, 0.5);
      this.focus(e); this.face(e, t.home);
      this.setCam(V3(h.x - 1.5, 1.45, h.z + 2.1), V3(look.x, 0.9, look.z), { snap: true });   // マオウの肩ごしに、奥の敵まで
      if (m.face) m.face.set('smug');
      await this.tweenPose(m, POSES.staffUp, 0.2);
      this.chuckle(e, 0.4);
      Sfx.tone(700, 0.08, 'square', 0.03, 200); Sfx.tone(760, 0.08, 'square', 0.03, 200, 0.12); Sfx.tone(820, 0.08, 'square', 0.03, 200, 0.24);
      const kinds = [['#ff6a3c'], ['#ffd23c'], ['#e83a5a']], to = this.hitPoint(t.u), head = this.headPos(e).add(V3(0, 0.45, 0));
      const tip = m.tipPos(), APPEAR = 0.12, ORBIT = 0.8, GAP = 0.14, FLY = 0.32, D = ORBIT + GAP * 2 + FLY + 0.05;
      const wisps = kinds.map(([col]) => { const f = this.curseFlame(col); f.scale.setScalar(0.01); return f; });
      const done = kinds.map(() => false), g = new THREE.Group(); wisps.forEach(s => g.add(s));
      this.fx.add(g, D + 0.1, null);
      const P = V3();
      await GFX.tween(D, (_, p) => {
        const s = p * D;
        wisps.forEach((w, i) => {
          const t0 = i * APPEAR, tf = ORBIT + i * GAP;
          if (s < t0) return;
          const a = (s - t0) * 7 + i * 2.1, orbit = V3(head.x + Math.cos(a) * 0.55, head.y + Math.sin(s * 6 + i) * 0.12, head.z + Math.sin(a) * 0.45);
          if (s < tf) {
            const f = Math.min(1, (s - t0) / 0.15);
            P.copy(tip).lerp(orbit, Ease.out(f));
          } else {
            const f = Math.min(1, (s - tf) / FLY), from = V3(head.x + Math.cos((tf - t0) * 7 + i * 2.1) * 0.55, head.y, head.z + Math.sin((tf - t0) * 7 + i * 2.1) * 0.45);
            P.copy(from).lerp(to, Ease.in(f)); P.y += Math.sin(f * Math.PI) * 0.9;
            if (f >= 1 && !done[i]) {
              done[i] = true; w.visible = false;
              const [col] = kinds[i];
              this.fx.sprite(to, col, 1.1, 0.3, { k: 3 });
              this.fx.ring(to, col, { r: 0.9, life: 0.35, face: this.camera.position, width: 0.1 });
              this.p.burst(to, col, 16, { speed: 3, life: 0.5, size: 0.12 });
              this.squash(t, 0.12);
              Sfx.tone(300 + i * 160, 0.12, 'square', 0.04, -200);
            }
          }
          if (!done[i]) {
            w.position.copy(P);
            w.scale.setScalar(Math.max(0.01, Math.min(1, (s - t0) / 0.12)) * (1 + Math.sin(s * 30 + i) * 0.1));
            this.flameTrail(P, kinds[i][0]);
          }
        });
      }, Ease.linear);
      this.unfocus();
      if (m.face) GFX.delay(0.4).then(() => { if (m.face.expr === 'smug') m.face.set(was || 'neutral'); });
    },
  },
  // のろい返し：肩をゆらして笑い、笏をかかげると、敵の上にのろいの紋。三つの火の玉が敵のまわりをめぐって飛びこみ、
  //   紋から緑の稲妻が落ちる（このあと、持続ダメージがその場でもう一度はじける）
  curseBack: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter(), gc = '#8aff6a', was = m.face && m.face.expr;
      this.focus(e); this.face(e, cen);
      this.setCam(V3(h.x + 0.85, 0.7, h.z - 2.0), V3(h.x, 1.0, h.z), { snap: true });
      if (m.face) m.face.set('smug');
      await this.tweenPose(m, POSES.staffUp, 0.2);
      this.chuckle(e, 0.55);
      [520, 480, 440].forEach((f, i) => Sfx.tone(f, 0.14, 'square', 0.03, -60, i * 0.16));
      this.smokePuffs(h.clone().add(V3(0, 0.1, 0.5)), 0.3, 12, { up: 1.3, spread: 0.5, life: 0.5, dark: 0.8 });
      await GFX.delay(0.6);
      this.focus(null);
      const xs = ts.map(t => t.home.x), wide = (Math.max(...xs) - Math.min(...xs)) / 2, zMax = Math.max(...ts.map(t => t.home.z)), top = 2.7 + this.enemyTall() * 0.7;
      this.setCam(V3(cen.x + 1.0, 2.0, zMax + 6.4 + wide * 0.7), V3(cen.x, 1.9, cen.z), { snap: true });
      // 敵の上に、のろいの紋
      const R = wide + 2.2, sig = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.curseSigilTex(), color: gc, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      sig.rotation.x = -Math.PI / 2; sig.renderOrder = 11; sig.position.set(cen.x, top, cen.z);
      this.fx.add(sig, 1.9, (k, o, dt) => { sig.rotation.z += dt * 1.5; sig.scale.setScalar(R * Ease.back(Math.min(1, k * 4))); sig.material.opacity = k > 0.8 ? (1 - k) / 0.2 : 1; });
      Sfx.tone(110, 1.0, 'sawtooth', 0.05, 40);
      await GFX.delay(0.3);
      // 三つの火の玉が、敵のまわりをめぐって飛びこむ
      const kinds = ['#ff6a3c', '#ffd23c', '#e83a5a'];
      for (const t of ts) {
        const hp = this.hitPoint(t.u), r0 = t.model.radius + 0.6;
        kinds.forEach((col, i) => {
          const w = this.curseFlame(col, 1.5);
          this.fx.add(w, 0.7, k => {
            const a = k * 9 + i * 2.1, r = r0 * (1 - Ease.in(k));
            w.position.set(hp.x + Math.cos(a) * r, hp.y + 0.3 * (1 - k), hp.z + Math.sin(a) * r * 0.6);
            w.visible = k < 0.97;
            if (w.visible) this.flameTrail(w.position, col);
          });
        });
      }
      Sfx.noise(0.7, 0.05, 1800);
      await GFX.delay(0.68);
      // 紋から緑の稲妻
      ts.forEach((t, i) => GFX.delay(i * 0.05).then(() => {
        const hp = this.hitPoint(t.u);
        this.fx.bolt(V3(t.home.x, top, t.home.z), hp, gc, { life: 0.3, segs: 12, jag: 0.25, r: 0.04, k: 3 });
        this.fx.sprite(hp, gc, 2.2, 0.4, { k: 3 });
        kinds.forEach((col, j) => this.fx.ring(hp, col, { r: 1.0 + j * 0.35, life: 0.45, face: this.camera.position, width: 0.1 }));
        this.squash(t, 0.3);
      }));
      GFX.flash(gc, 0.18, 0.3); GFX.shake(0.25); Sfx.zap(); Sfx.slam();
      await GFX.delay(0.3);
      if (m.face) GFX.delay(0.5).then(() => { if (m.face.expr === 'smug') m.face.set(was || 'neutral'); });
    },
  },
  // 影分身：腰を落として二本の小太刀を広げると、足もとの影から分身が立ちあがり、五人のクロが並ぶ。
  //   みんな消えると、本人が左右から敵を跳び斬りぬけては着地して構え、そのあいだも四人の分身がてんでに敵を斬りぬけつづける
  shadow: {
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, h = e.home, at = (x, y, z) => V3(h.x + x, y, h.z + z);
      const f = V3(Math.sin(m.group.rotation.y), 0, Math.cos(m.group.rotation.y));
      this.focus(e); this.fit = null;
      this.hitGlow = 0.35;   // 八回の命中の光で、分身と太刀すじがかくれないように（attackEnd で戻る）
      this.dim(1, 0.4, [0.62, 0.56, 0.82]);
      // ① 構え：前の低いところから。足もとに影が広がり、刀を左右へ
      const c0 = at(0.75, 0.5, -1.75), l0 = at(0, 0.62, 0);
      this.cut(c0, l0, { fov: 38 });
      if (m.face) m.face.set('serious');
      const K = this.kage = { crew: this.shadowCrew(e, 4), n: 0, aims: [this.swordAim(m), this.swordAim(m, m.extras.offhand)] };
      this.kageWing(m, K.aims, f, 0.25);
      this.weaponGrow(m, 1.5, 0.25);
      this.shadowPool(h, 1.3, 1.4);
      this.every(0.9, 30, () => this.p.emit(at((Math.random() - 0.5) * 1.6, 0.05, (Math.random() - 0.5) * 1.0), V3(0, 0.6 + Math.random() * 0.5, 0), hdr(KURO_SHADOW, 2), { life: 0.7, size: 0.09, drag: 0.5 }));
      Sfx.tone(110, 0.6, 'sawtooth', 0.04, -40);
      await GFX.delay(0.4);
      for (const k of [-1, 1]) this.glint(m.eyePos(k), '#ffd24a', 0.07);
      Sfx.tone(1800, 0.15, 'triangle', 0.04, 400);
      await GFX.delay(0.2);
      // ② 分身：影から四人が立ちあがって、左右へすべり出る。カメラは引いて、五人の列をななめから
      Sfx.warp();
      const left = V3(f.z, 0, -f.x), slots = [-0.95, 0.95, -1.9, 1.9];
      K.crew.forEach((cl, i) => GFX.delay(i < 2 ? 0 : 0.08).then(() => {
        const to = h.clone().addScaledVector(left, slots[i]);
        cl.place(h, m.group.rotation.y, KAGE_WING); this.kageWing(cl, cl.aims, f);
        cl.fadeTo(0.92, 12);
        GFX.tween(0.26, k => cl.group.position.lerpVectors(h, to, k), Ease.out);
        this.every(0.26, 8, () => this.p.emit(cl.group.position.clone().add(V3(0, 0.35, 0)), V3(0, 0.3, 0), hdr(KURO_SHADOW, 2.2), { life: 0.45, size: 0.1, drag: 1 }));
      }));
      this.rail(0.5, c0, at(1.3, 0.62, -3.7), l0, at(-0.15, 0.55, 0), { ease: Ease.out, fov0: 38, fov1: 42 });
      await GFX.delay(0.75);
      // ③ 五人が同時に消える
      Sfx.noise(0.3, 0.25, 4000); Sfx.swing();
      for (const x of [m, ...K.crew]) { this.p.burst(x.group.position.clone().add(V3(0, 0.45, 0)), hdr(KURO_SHADOW, 2), 16, { speed: 2.4, life: 0.4, size: 0.13 }); }
      K.crew.forEach(cl => cl.fadeTo(0, 30));
      m.group.visible = false;
      await GFX.delay(0.12);
      // ④ 敵の前へ：カメラは列の手前の上から。本人の一撃ごとにダメージ、分身たちはばらばらに斬りまくる
      const ents = this.b.aliveEnemies().map(u => this.ent(u)).filter(Boolean);
      const xs = ents.map(x => x.home.x), front = Math.max(...ents.map(x => x.home.z + x.model.radius));
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
      const tall = Math.max(0, Math.max(...ents.map(x => this.hitPoint(x.u).y)) - 1.2);   // 背の高い敵は、引いて上を見る
      //   はしの敵を斬りぬけて降りる所（列の外）まで画に入るよう引く
      const reach = Math.max(...ents.map(x => Math.abs(x.home.x - cx) + x.model.radius + KAGE_REACH + 0.35));
      const back = Math.max(3.4, reach / (Math.tan(24 * Math.PI / 180) * this.camera.aspect * 0.86)) + tall * 1.4;
      this.cut(V3(cx + 0.5, 1.45 + tall * 0.5, front + back), V3(cx, 0.6 + tall * 0.6, front - 1.2), { fov: 48 });
      K.me = this.kageSelf(e, K.aims);
      const first = this.kageStrike(t);
      this.kageSwarm(K);
      await first;
      this.kageEnd(e);
    },
    async hop(e, te, c) {
      const K = this.kage;
      if (!K) { this.fx.slash(this.hitPoint(te.u), c.col, { cam: this.camera, size: 2.4 }); return; }
      await this.kageStrike(te);
    },
  },
  // びっくり箱：笏から箱が跳んでいき、敵の前でぽんっと開く
  box: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter();
      this.setCam(V3(h.x + 1.3, 1.4, h.z + 2.6), V3(cen.x * 0.7, 1.0, cen.z), { speed: 5 });
      this.face(e, cen);
      await this.tweenPose(m, POSES.raise, 0.2);
      this.p.burst(m.tipPos(), '#ffd76a', 20, { speed: 3, life: 0.6, size: 0.08 });
      Sfx.boing();
      this.foeCam(this.b.aliveEnemies().map(u => this.ent(u)).filter(Boolean), 0.8, 4);
      await this.jackBox(e, ts[0]);
    },
    async hop(e, te) { await this.jackBox(e, te); },
  },
  // 歌：まくらを抱いて歌うと、音符がふわふわ飛んでいく（子守歌は敵を、おひさまのうたは味方を）
  lullaby: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter();
      const was = m.face && m.face.expr;
      this.focus(e); this.face(e, cen);
      this.setCam(V3(h.x + 0.9, 0.95, h.z - 2.1), V3(h.x, 0.75, h.z), { snap: true });
      if (m.face) m.face.set('gentle');
      Sfx.lullaby();
      await this.sing(m, 0.9, () => { const p = this.headPos(e); this.p.emit(p.clone().add(V3((Math.random() - 0.5) * 0.4, 0.2, 0)), V3(0, 0.8, 0), hdr('#fff0a8', 2), { life: 0.6, size: 0.06 }); });
      this.unfocus();
      this.foeCam(ts, 1.0, 4);
      // 音符は、カメラの手前を横切らないよう、タマと敵のなかほどから飛ばす
      const head = this.headPos(e);
      ts.forEach((t, i) => { const to = this.hitPoint(t.u).add(V3(0, 0.5, 0)), from = head.clone().lerp(to, 0.45); for (let j = 0; j < 3; j++) GFX.delay(i * 0.05 + j * 0.12).then(() => this.noteFly(from, to, 0.6)); });
      await GFX.delay(0.75);
      for (const t of ts) {
        const p = this.hitPoint(t.u).add(V3(0.2, 0.5, 0));
        for (let i = 0; i < 2; i++) GFX.delay(i * 0.2).then(() => { const z = this.zSprite(); z.position.copy(p); this.fx.add(z, 1.1, (k, o) => { o.position.y += 0.01; o.material.opacity = 1 - k; }); });
      }
      this.tweenPose(m, POSES.ready, 0.3);
      if (m.face) GFX.delay(0.5).then(() => m.face.set(was || 'neutral'));
    },
    async support(e, ts) {
      const m = e.model, h = e.home;
      const was = m.face && m.face.expr;
      this.setCam(V3(h.x * 0.3 + 0.6, 1.5, h.z - 4.6), V3(h.x * 0.3, 0.7, h.z), { snap: true });
      if (m.face) m.face.set('joy');
      Sfx.lullaby();
      for (let i = 0; i < 40; i++) this.p.emit(V3(h.x * 0.3 + (Math.random() - 0.5) * 6, 2.5 + Math.random() * 1.5, h.z + (Math.random() - 0.5) * 1.5), V3(0, -0.8, 0), hdr('#ffe08a', 2), { life: 1.6, size: 0.08, drag: 0.3 });
      let n = 0;
      await this.sing(m, 1.0, () => { const t = ts[n++ % ts.length]; if (t) this.noteFly(this.headPos(e), this.hitPoint(t).add(V3(0, 0.4, 0)), 0.6); });
      for (const t of ts) { const te = this.ent(t); if (te) this.fx.pillar(te.home, '#ffe08a', { h: 3, r: 0.35, life: 0.7, k: 0.7 }); }
      this.tweenPose(m, POSES.ready, 0.3).then(() => { m.group.rotation.y = Math.PI; });
      if (m.face) GFX.delay(0.6).then(() => m.face.set(was || 'neutral'));
    },
  },
  // かばう構え：刀を横に構えて仲間の前に立ち、光の壁を張る
  guard: {
    async support(e, ts, c) {
      const m = e.model, h = e.home;
      this.face(e, this.enemyCenter());
      this.setCam(V3(h.x + 0.9, 2.0, h.z + 2.9), V3(h.x, 0.6, h.z - 1.2), { speed: 4 });   // うしろ上から：仲間の前に壁が立つのが見えるように
      await this.tweenPose(m, POSES.guard, 0.18);
      Sfx.shield();
      m.flash('#b8c6ff', 0.8);
      const xs = [...this.ents.values()].filter(x => x.ally).map(x => x.home.x);
      this.barrier(V3((Math.min(...xs) + Math.max(...xs)) / 2, 0, h.z - 0.75), Math.max(...xs) - Math.min(...xs) + 1.6, '#9fd8ff');
      this.fx.ring(h.clone().add(V3(0, 0.05, 0)), '#9fd8ff', { r: 1.8, life: 0.5 });
      GFX.shake(0.06);
      await GFX.delay(0.45);
      this.tweenPose(m, POSES.ready, 0.3).then(() => { m.group.rotation.y = Math.PI; });
    },
  },
  // なでなで：相手のとなりまでとことこ歩いていき、頭をなでる
  pat: {
    async support(e, ts) {
      const m = e.model, t = ts[0], te = t && this.ent(t);
      if (!te || te === e) return MOVES.hug.support.call(this, e, ts);
      const side = Math.sign(e.home.x - te.home.x) || 1;
      const dest = te.home.clone().add(V3(side * 0.62, 0, -0.18));
      this.setCam(V3((te.home.x + dest.x) / 2 + side * 0.4, 1.15, te.home.z - 2.9), V3((te.home.x + dest.x) / 2, 0.75, te.home.z), { snap: true });
      await this.walkTo(e, dest, 0.4);
      this.face(e, te.home);
      const tm = te.model, was = [m.face && m.face.expr, tm.face && tm.face.expr];
      if (m.face) m.face.set('gentle');
      if (tm.face) tm.face.set('joy');
      for (let i = 0; i < 3; i++) {
        await this.tweenPose(m, POSES.patUp, 0.11);
        await this.tweenPose(m, POSES.patDown, 0.11);
        if (i === 1) this.heart(this.headPos(te).add(V3(0, 0.45, 0)));
      }
      GFX.delay(0.5).then(async () => {
        if (m.face) m.face.set(was[0] || 'neutral');
        if (tm.face) tm.face.set(was[1] || 'neutral');
        await this.walkTo(e, e.home, 0.35);
        m.group.rotation.y = Math.PI;
      });
    },
  },
  // みんなでぎゅっ：腕を大きく広げて、みんなをぎゅっ（ひとりでも、まくらをぎゅっ）
  hug: {
    async support(e, ts) {
      const m = e.model, h = e.home, all = ts.map(t => this.ent(t)).filter(Boolean);
      const was = m.face && m.face.expr;
      this.setCam(V3(h.x * 0.3 + 0.4, 1.4, h.z - 4.2), V3(h.x * 0.3, 0.7, h.z), { snap: true });
      m.group.rotation.y = Math.PI;
      if (m.face) m.face.set('joy');
      await this.tweenPose(m, all.length > 1 ? POSES.open : POSES.cheer, 0.25);
      await GFX.delay(0.15);
      await this.tweenPose(m, POSES.hugPillow, 0.12);
      Sfx.fluff();
      for (const x of all) {
        const g = x.model.group;
        if (x !== e) GFX.tween(0.3, k => { g.position.y = Math.sin(k * Math.PI) * 0.18; });
        this.heart(this.headPos(x).add(V3(0, 0.45, 0)));
      }
      await GFX.delay(0.4);
      this.tweenPose(m, POSES.ready, 0.3).then(() => { m.group.rotation.y = Math.PI; });
      if (m.face) GFX.delay(0.4).then(() => m.face.set(was || 'neutral'));
    },
  },
  // もふもふ応援：相手のほうを向いて、まくらを振って応援する
  cheer: {
    async support(e, ts) {
      const m = e.model, h = e.home, te = ts[0] && this.ent(ts[0]);
      const was = m.face && m.face.expr;
      const mid = te ? te.home.clone().add(h).multiplyScalar(0.5) : h, span = te ? Math.abs(te.home.x - h.x) : 0;
      this.setCam(V3(mid.x + 0.3, 1.2, h.z - Math.max(3.2, span * 1.3 + 1.6)), V3(mid.x, 0.75, h.z), { snap: true });
      if (te) this.face(e, te.home);
      if (m.face) m.face.set('joy');
      for (let i = 0; i < 3; i++) {
        await this.tweenPose(m, { ...POSES.cheer, twist: 0.25, armLz: 0.9, armRz: -0.2 }, 0.13);
        await this.tweenPose(m, { ...POSES.cheer, twist: -0.25, armLz: 0.2, armRz: -0.9 }, 0.13);
        this.p.burst(m.tipPos(), '#ffd76a', 10, { speed: 2, up: 1, life: 0.6, size: 0.08 });
      }
      if (te) { this.fx.beam(m.tipPos(), this.hitPoint(te.u), '#ffd76a', { life: 0.4, r: 0.03 }); te.model.flash('#ffd76a', 0.8); this.p.burst(this.hitPoint(te.u), '#ffd76a', 30, { speed: 3, up: 1, life: 0.8, size: 0.09 }); }
      await GFX.delay(0.2);
      this.tweenPose(m, POSES.ready, 0.3).then(() => { m.group.rotation.y = Math.PI; });
      if (m.face) GFX.delay(0.4).then(() => m.face.set(was || 'neutral'));
    },
  },
  // まくらの砦：みんなの前に、まくらがどさどさ降ってきて砦になる
  fort: {
    async support(e, ts) {
      const m = e.model, h = e.home;
      this.setCam(V3(h.x * 0.3 + 0.5, 1.6, h.z - 4.6), V3(h.x * 0.3, 0.6, h.z), { snap: true });
      await this.tweenPose(m, POSES.cheer, 0.25);
      this.p.burst(m.tipPos(), '#ffffff', 16, { speed: 2, up: 1, life: 0.6, size: 0.08 });
      const w = WEAPONS[equippedWeapon(e.u.key)], col = (w.look && w.look.c) || '#ffe0ea';
      ts.forEach((t, i) => { const x = this.ent(t); if (x) for (let j = 0; j < 3; j++) this.dropPillow(x.home.clone().add(V3((j - 1) * 0.32, 0, -0.55)), j === 1 ? 0.26 : 0, col, i * 0.08 + j * 0.06); });
      await GFX.delay(0.7);
      Sfx.fluff();
      this.tweenPose(m, POSES.ready, 0.3);
    },
  },
  // 魔法の失敗「かき氷」：みんなの頭の上に雪がふる
  snow: {
    async support(e, ts) {
      const m = e.model, h = e.home;
      this.setCam(V3(h.x * 0.3 + 0.5, 1.6, h.z - 4.6), V3(h.x * 0.3, 0.8, h.z), { snap: true });
      await this.tweenPose(m, POSES.raise, 0.2);
      for (const t of ts) { const x = this.ent(t); if (!x) continue; for (let i = 0; i < 20; i++) this.p.emit(x.home.clone().add(V3((Math.random() - 0.5) * 0.8, 1.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6)), V3(0, -1.2, 0), hdr('#ffffff', 2), { life: 1.0, size: 0.07, drag: 0.3 }); }
      await GFX.delay(0.6);
      this.tweenPose(m, POSES.ready, 0.3);
    },
  },
  // なにが出るかな：おもちゃの笏をふると、ピコピコ鳴って紙ふぶきが出る
  surprise: {
    async attack(e) {
      const m = e.model, h = e.home;
      this.focus(e); this.face(e, this.enemyCenter());
      this.setCam(V3(h.x + 0.8, 0.9, h.z - 2.2), V3(h.x, 0.85, h.z), { snap: true });
      for (let i = 0; i < 2; i++) { await this.tweenPose(m, POSES.raise, 0.12); Sfx.boing(); await this.tweenPose(m, POSES.cast, 0.12); }
      const cols = ['#ff6a8a', '#ffd76a', '#6ad8ff', '#8aff8a'];
      for (let i = 0; i < 40; i++) this.p.emit(m.tipPos(), V3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3), hdr(pick(cols), 2.5), { life: 1.0, size: 0.09, grav: 4, drag: 1 });
      await GFX.delay(0.3);
      this.unfocus();
    },
  },
  // ピコピコハンマー：敵の頭の上に大きなハンマーがあらわれて、ピコッ
  hammer: {
    async attack(e, ts) {
      this.foeCam(ts, 1.2, 5);
      await Promise.all(ts.map((t, i) => GFX.delay(i * 0.1).then(() => this.toyHammer(t))));
    },
  },
  // おおきなパンチ：大きなグローブが飛んでいく
  glove: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, t = ts[0];
      this.setCam(V3(h.x + 1.3, 1.6, h.z + 2.8), V3(t.home.x * 0.7, 1.0, t.home.z), { speed: 5 });
      this.face(e, t.home);
      await this.tweenPose(m, POSES.cast, 0.15);
      const g = new THREE.Group(), mat = toon('#ff4a5a');
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), mat); fist.scale.set(1, 0.9, 1.15); g.add(fist);
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat); thumb.position.set(0.3, 0.05, 0.1); g.add(thumb);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.25, 14), toon('#ffffff')); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.42; g.add(cuff);
      const from = m.tipPos(), to = this.hitPoint(t.u);
      g.position.copy(from); g.lookAt(to);
      await new Promise(res => this.fx.add(g, 0.5, k => {
        const f = Math.min(1, k / 0.6);
        g.position.lerpVectors(from, to, Ease.in(f));
        g.scale.setScalar(k < 0.6 ? 0.5 + f * 0.7 : 1.2 * (1 - (k - 0.6) / 0.4));
        if (f >= 1 && !g.userData.hit) { g.userData.hit = true; res(); }
      }));
      this.squash(t, 0.35);
      Sfx.boing();
    },
  },
  // こちょこちょ：敵のまわりで羽根がくすぐる
  tickle: {
    async attack(e, ts) {
      this.foeCam(ts, 0.9, 5);
      for (const t of ts) {
        const p = this.hitPoint(t.u);
        for (let i = 0; i < 2; i++) {
          const f = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), toon('#fff4fa')); f.scale.set(0.35, 1.6, 0.2);
          const s = i ? 1 : -1, base = p.clone().add(V3(s * (t.model.radius + 0.1), -0.1, 0.3));
          this.fx.add(f, 1.1, k => { f.position.copy(base).add(V3(Math.sin(k * 40) * 0.08, Math.sin(k * 25) * 0.05, 0)); f.rotation.z = s * 0.6 + Math.sin(k * 40) * 0.5; f.scale.setScalar(k > 0.8 ? (1 - k) * 5 : 1).multiply(V3(0.35, 1.6, 0.2)); });
        }
        const g = t.model.group, x0 = g.position.x;
        GFX.tween(1.0, k => { g.position.x = x0 + Math.sin(k * 50) * 0.04 * (1 - k); });
      }
      Sfx.laugh();
      await GFX.delay(1.0);
    },
  },
  // がんばれの旗：みんなのうしろに小さな旗が立つ
  flag: {
    async support(e, ts) {
      const m = e.model, h = e.home;
      this.setCam(V3(h.x * 0.3 + 0.5, 1.5, h.z - 4.4), V3(h.x * 0.3, 0.8, h.z), { snap: true });
      await this.tweenPose(m, POSES.raise, 0.2);
      Sfx.horn(0.6);
      ts.forEach((t, i) => {
        const x = this.ent(t); if (!x) return;
        const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), toon('#c8a060')); pole.position.y = 0.35; g.add(pole);
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), toon(['#ff6a8a', '#ffd76a', '#6ad8ff', '#8aff8a'][i % 4], { side: THREE.DoubleSide })); cloth.position.set(0.14, 0.6, 0); g.add(cloth);
        g.position.copy(x.home).add(V3(0.32, 0, 0.3));
        this.fx.add(g, 1.6, k => { g.scale.setScalar(Ease.back(Math.min(1, k * 5)) * (k > 0.85 ? (1 - k) / 0.15 : 1)); cloth.rotation.y = Math.sin(k * 20) * 0.3; });
      });
      await GFX.delay(0.6);
      this.tweenPose(m, POSES.ready, 0.3);
    },
  },
  // ---------------- 友情技（コンボスキル） ----------------
  // にゃんこブレイク：二人の背中ごしに身をかがめ、敵の左右へ跳びこむ。ミケが斬り上げた線が残り、
  //   クロが居合の返す刀で逆の線を引いて十字がそろう。ふたりがこちらを向いて刀をはらうと、十字がはじけて、二人分のダメージが続けて入る
  //   （battle の markHits。決めとダメージは pairIn の finish）
  pairIn: {
    async attack(e, ts, c) {
      const t = ts[0], k = this.allyEnt('kuro'), kOk = !!k && k.u.alive, m = e.model;
      const s = !kOk || e.home.x <= k.home.x ? 1 : -1;   // ミケが左なら 1（並びが逆なら左右を入れかえる）
      const r = t.model.radius + 0.55;
      const L = t.home.clone().add(V3(-s * r * 0.8, 0, r * 0.65)), R = t.home.clone().add(V3(s * r * 0.8, 0, r * 0.65));
      const pair = kOk ? [e, k] : [e];
      for (const x of this.ents.values()) if (x.ally) x.model.group.visible = pair.includes(x);
      // 背中ごしに：ミケは振りかぶり、クロは居合の構え。足もとにそれぞれの色の輪
      const mx = pair.reduce((a, x) => a + x.home.x, 0) / pair.length, hz = e.home.z;
      this.setCam(V3(mx + 0.2, 1.35, hz + 3.7), V3(lerp(mx, t.home.x, 0.5), 0.7, t.home.z), { snap: true });
      this.hitGlow = 0.4;   // 命中の光をひかえめに（十字の線が白い光にうもれないよう。attackEnd で戻る）
      pair.forEach(x => { this.face(x, t.home); if (x === e) x.model.flash(e.u.color, 0.6); this.fx.ring(x.home.clone().add(V3(0, 0.05, 0)), x === e ? e.u.color : KURO_SHADOW, { r: 1.0, life: 0.5, width: 0.12 }); });
      this.tweenPose(m, POSES.windup, 0.2);
      if (kOk) this.tweenPose(k.model, POSES.iai, 0.2);
      Sfx.tone(180, 0.35, 'sawtooth', 0.04, 260);
      await GFX.delay(0.32);
      // 敵の左右へ、高く跳びこむ（カメラから遠ざかるので、だれもカメラの前をふさがない）
      await Promise.all([
        this.dashTo(e, L, { pose: POSES.jump, dur: 0.34, hop: 1.1 }),
        kOk ? GFX.delay(0.05).then(() => this.dashTo(k, R, { pose: POSES.jump, dur: 0.3, hop: 0.9 })) : null,
      ]);
      // 着地で切りかえ：敵の斜め前の少し上から。十字がまるごと入るよう、線の長さに合わせて引く
      //   ふたりの戻り道から遠い側に置く（戻るときにカメラの前を通らないように）。高さは、戻ったあとの wide で仲間の頭の上を通るように
      const p = this.hitPoint(t.u), len = Math.max(3.0, t.model.height * 2.4, t.model.radius * 4.5), d = Math.max(t.model.radius + 2.4, len * 1.2);
      const cz = t.home.z + d * 0.92, roads = [[e, L], kOk ? [k, R] : null].filter(Boolean).map(([x, at]) => lerp(at.x, x.home.x, Math.min(1, Math.max(0, (cz - at.z) / (x.home.z - at.z)))));
      const gap = sd => Math.min(...roads.map(x => Math.abs(t.home.x + sd * d * 0.45 - x))), side = gap(1) >= gap(-1) ? 1 : -1;
      this.setCam(V3(t.home.x + side * d * 0.45, p.y + 1.3, cz), V3(t.home.x, p.y - 0.1, t.home.z), { snap: true });
      this.face(e, t.home); if (kOk) this.face(k, t.home);
      m.setPose({ ...POSES.strike, hipsY: -0.2 });
      if (kOk) k.model.setPose(POSES.iai);
      await GFX.delay(0.08);
      // ミケの斬り上げ：下から上へ、ミケの色の線が引かれて残る
      Sfx.swing();
      const a1 = s > 0 ? 0.85 : Math.PI - 0.85;
      this.sweep(m, { ...POSES.windup, twist: -0.3 }, 0.12, e.u.color);
      const line = this.breakLine(p, e.u.color, { angle: a1, len, w: 0.11 });
      this.breakX = { t: t.u, te: t, line, a1, len, p, col: e.u.color };
      await GFX.delay(0.12);
      this.squash(t, 0.18);
      this.p.burst(p, e.u.color, 24, { speed: 5, life: 0.5, size: 0.1, drag: 3 });
    },
    // 決め（battle の markHits。ダメージは land で入る）：十字がそろっていれば、ふたりがこちらを向いて刀をはらい、
    //   うしろで十字がはじけて、ミケ・クロの順にダメージが入る
    async finish(n, land) {
      const bx = this.breakX; this.breakX = null;
      if (!bx || !bx.line2) {
        // クロが斬らなかった（クロがいないときなど。ふつうはない）：ミケの線だけがはじける
        if (bx) { bx.line.end(); this.fx.shards(bx.p, bx.col, 8, 4); this.squash(bx.te, 0.25); }
        for (let j = 0; j < n; j++) await land(j);
        if (bx) await this.breakWide();
        return;
      }
      for (const x of bx.pair) { this.face(x, this.camera.position); this.tweenPose(x.model, POSES.chiburi, 0.1); }
      await GFX.delay(0.1);
      bx.line.end(); bx.line2.end();
      const q = this.camera.quaternion;
      this.fx.ring(bx.p, '#ffcf4a', { r: bx.len * 0.55, life: 0.5, face: this.camera.position, width: 0.1 });
      this.fx.shards(bx.p, bx.col, 10, 5);
      this.fx.shards(bx.p, MOON, 10, 5);
      for (const a of [bx.a1, Math.PI - bx.a1]) {
        const dir = V3(Math.cos(a), Math.sin(a), 0).applyQuaternion(q);
        for (let i = 0; i < 14; i++) { const f = (Math.random() - 0.5) * bx.len, sp = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 2); this.p.emit(bx.p.clone().addScaledVector(dir, f), dir.clone().multiplyScalar(sp).add(V3(0, 0.6, 0)), hdr(i % 2 ? '#ffcf4a' : '#fff4c8', 2.5), { life: 0.5, size: 0.08, drag: 2 }); }
      }
      this.squash(bx.te, 0.35);
      Sfx.slam(); GFX.shake(0.35);
      for (let j = 0; j < n; j++) { await land(j); await GFX.delay(0.09); }
      await this.breakWide();
    },
  },
  pairX: {
    keep: true,
    async attack(e, ts, c) {
      const t = ts[0], m = e.model, bx = this.breakX && this.breakX.t === t.u ? this.breakX : null, mk = this.allyEnt('mike');
      this.breakX = null;
      if (!bx || (!this.partners.has(e) && !this.lastAttack.moved)) {
        // ミケが跳びこんでいない（ふつうはない）：ひとりで跳んでいき、正面から斬る
        if (!this.partners.has(e) && !this.lastAttack.moved) await this.dashTo(e, this.meleeSpot(t, 0.6), { dur: 0.25 });
        this.face(e, t.home);
        await this.tweenPose(m, POSES.strike2, 0.08);
        this.fx.slash(this.hitPoint(t.u), MOON, { cam: this.camera, size: 3, angle: -0.75 });
        return;
      }
      const pair = [e, mk].filter(x => x && x.u.alive && x.model.group.position.distanceTo(x.home) > 0.5);
      for (const x of this.ents.values()) if (x.ally) x.model.group.visible = pair.includes(x);
      // クロの居合：残像を置いて刀を返す。ミケの線と逆の向きの線で、十字がそろう
      this.face(e, t.home);
      this.afterimage(e, { life: 0.4, op: 0.5 });
      Sfx.swing();
      this.sweep(m, POSES.strike2, 0.1, MOON);
      const line = this.breakLine(bx.p, KURO_SHADOW, { angle: Math.PI - bx.a1, len: bx.len, w: 0.11, core: MOON });
      await GFX.delay(0.12);
      Sfx.tone(2400, 0.12, 'triangle', 0.06); Sfx.tone(3200, 0.25, 'sine', 0.03, 0, 0.03);
      GFX.slowmo(0.2, 0.3);
      await GFX.delay(0.22);
      // 決め（十字がはじけてダメージが入る）は pairIn の finish で
      this.breakX = { ...bx, line2: line, pair };
    },
  },
  // ファイアボール：ミケが魚を放り投げ、シロの炎で大きな火の玉になって敵へ落ちる
  fireball: {
    async attack(e, ts, c) {
      const mk = this.allyEnt('mike'), cen = this.enemyCenter(), h = e.home;
      const mid = V3((h.x + cen.x) / 2, 0, (h.z + cen.z) / 2);
      this.setCam(V3(mid.x + 3.0, 2.0, h.z + 3.8), V3(mid.x - 0.4, 1.7, mid.z - 0.4), { snap: true });
      this.face(e, cen);
      const top = V3(mid.x, 3.2, mid.z - 0.4);
      let fish = null;
      if (mk && mk.u.alive) {
        this.face(mk, cen);
        await this.tweenPose(mk.model, { ...POSES.windup, armLx: 0.6 }, 0.18);
        await this.tweenPose(mk.model, POSES.strike, 0.08);
        Sfx.swing();
        fish = this.flyFish(mk.model.handPos(), top, 0.5);
      }
      await this.tweenPose(e.model, POSES.raise, 0.25);
      await GFX.delay(fish ? 0.12 : 0);
      // 火がつく：杖から炎が走り、魚が大きな火の玉になる
      this.fx.bolt(() => e.model.tipPos(), top, c.col, { life: 0.25, segs: 10, jag: 0.12, r: 0.03 });
      Sfx.fire();
      await GFX.delay(0.12);
      const ball = this.fx.sprite(top, c.col, 1.2, 2.0, { k: 6, grow: 1 });
      this.fx.add(new THREE.Object3D(), 0.35, k => { ball.scale.setScalar(1.2 + Ease.out(k) * 1.6); for (let i = 0; i < 4; i++) this.p.emit(top, V3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3), hdr(c.col, 3), { life: 0.4, size: 0.16 }); });
      await GFX.delay(0.35);
      this.setCam(V3(cen.x + 1.2, 2.2, cen.z + 6.4), V3(cen.x, 1.0, cen.z), { speed: 6 });
      const land = cen.clone().add(V3(0, 0.5, 0));
      await this.fx.projectile(top, land, c.col, { dur: 0.3, size: 2.6, arc: 0.4 });
      ball.visible = false;
      this.fx.ring(cen.clone().add(V3(0, 0.05, 0)), c.col, { r: 6, life: 0.7, width: 0.4 });
      this.fx.sprite(land, c.col, 7, 0.5, { k: 3 });
      for (const t of ts) this.fx.pillar(t.home, c.col, { h: 5, r: t.model.radius * 0.9 + 0.3, life: 0.6, k: 2 });
      this.p.burst(land, c.col, 100, { speed: 9, up: 0.8, life: 0.8, size: 0.14 });
      GFX.flash(c.col, 0.3, 0.3); GFX.shake(0.3);
      if (mk) { mk.model.group.rotation.y = Math.PI; this.tweenPose(mk.model, POSES.ready, 0.3); }   // 相方の向きを戻す（attackEnd はシロだけ）
    },
  },
  // 黒白連撃：構えた二人を前から。クロは影にしずみ、敵のそばの影から跳びだして斬る。シロは杖から白い稲妻。
  //   ひと太刀・ひと雷ごとに、敵に黒と白のしるしが残る。最後は白い稲妻がしるしからしるしへ走り、クロが刀をおさめると、
  //   しるしがつぎつぎにはじけて、そのたびにダメージが入る（battle の markHits。ダメージは finish の land で入る）
  //   （技の run が opt.hit に何発目かを入れる。0 が最初のクロ、5 が最後のシロ）
  kokubyaku: {
    keep: true,
    async attack(e, ts, c) {
      const t = ts[0], i = c.opt.hit || 0, k = this.allyEnt('kuro'), sh = this.allyEnt('shiro');
      if (i === 0 || !this.kkb) this.kkb = { marks: [], side: 1, bside: 1 };
      const S = this.kkb, pair = [k, sh].filter(x => x && x.u.alive);
      S.hit = i;
      for (const x of this.ents.values()) if (x.ally) x.model.group.visible = pair.includes(x);
      this.hitGlow = 0.4;   // 命中の光をひかえめに（しるしが白い光にうもれないよう。attackEnd で戻る）
      const fast = 1 - Math.min(i, 5) * 0.07;   // だんだん速く
      if (i === 0) await this.kkOpen(pair, k);
      if (e.u.key === 'kuro') await this.kkSlash(e, t, S, fast);
      else await this.kkBolt(e, t, S, fast, i === 5);
    },
    async finish(n, land) { await this.kkFinish(this.kkb, this.allyEnt('kuro'), n, land); },
  },
  // にゃんにゃんヒール：みんなでこちらを向いて声を合わせ、音符と光が一行をつつむ
  chorus: {
    async support(e, ts) {
      const all = [...this.ents.values()].filter(x => x.ally && x.u.alive);
      const cx = all.reduce((a, x) => a + x.home.x, 0) / all.length, z = e.home.z;
      const was = all.map(x => x.model.face && x.model.face.expr);
      this.setCam(V3(cx + 0.4, 1.3, z - 4.6), V3(cx, 0.7, z), { snap: true });
      all.forEach(x => { x.model.group.rotation.y = Math.PI; if (x.model.face) x.model.face.set('joy'); });   // 敵がわのカメラのほうを向く
      Sfx.lullaby();
      await Promise.all(all.map((x, i) => GFX.delay(i * 0.05).then(() => this.sing(x.model, 1.0, n => { if (n % 2 === i % 2) this.noteFly(this.headPos(x), this.headPos(x).add(V3((Math.random() - 0.5) * 0.6, 1.2, 0)), 0.8); }))));
      this.fx.ring(V3(cx, 0.05, z), '#6dff9e', { r: Math.max(3, all.length * 0.8), life: 0.8, width: 0.25 });
      for (let i = 0; i < 60; i++) this.p.emit(V3(cx + (Math.random() - 0.5) * all.length * 1.3, Math.random() * 0.4, z + (Math.random() - 0.5)), V3(0, 1.5 + Math.random() * 1.5, 0), hdr(i % 2 ? '#6dff9e' : '#ffe08a', 2.5), { life: 1.0, size: 0.1, drag: 1 });
      GFX.flash('#e8ffe8', 0.2, 0.4);
      await GFX.delay(0.3);
      all.forEach((x, i) => { this.tweenPose(x.model, POSES.ready, 0.3).then(() => { x.model.group.rotation.y = Math.PI; }); if (x.model.face) GFX.delay(0.4).then(() => x.model.face.set(was[i] || 'neutral')); });
    },
  },
  // 魔王の号令：マオウが笏を振りあげて号令をかけ、みんなが拳をあげて奮い立つ。そして闇の波が敵へ
  gorei: {
    async attack(e, ts, c) {
      const m = e.model, h = e.home, cen = this.enemyCenter();
      const all = [...this.ents.values()].filter(x => x.ally && x.u.alive);
      const was = m.face && m.face.expr;
      this.focus(e);
      this.setCam(V3(h.x + 0.6, 0.6, h.z - 2.0), V3(h.x, 1.0, h.z), { snap: true });
      m.group.rotation.y = Math.PI;
      if (m.face) m.face.set('angry');
      await this.tweenPose(m, POSES.raise, 0.2);
      m.flash(c.col, 1);
      this.fx.ring(this.headPos(e), '#ffcf4a', { r: 1.6, life: 0.5, face: this.camera.position, width: 0.08 });
      GFX.delay(0.12).then(() => this.fx.ring(this.headPos(e), '#ffcf4a', { r: 2.4, life: 0.5, face: this.camera.position, width: 0.06 }));
      Sfx.horn(0.8);
      GFX.shake(0.1);
      await GFX.delay(0.45);
      // みんなが奮い立つ
      this.unfocus();
      const cx = all.reduce((a, x) => a + x.home.x, 0) / all.length;
      this.setCam(V3(cx + 0.4, 1.2, h.z - 4.4), V3(cx, 0.75, h.z), { snap: true });
      all.forEach((x, i) => {
        x.model.group.rotation.y = Math.PI;
        if (x !== e && x.model.face) x.model.face.set('joy');
        GFX.delay(i * 0.06).then(() => { this.tweenPose(x.model, POSES.victory, 0.15); GFX.tween(0.3, k => { x.model.group.position.y = Math.sin(k * Math.PI) * 0.25; }); });
        for (let j = 0; j < 14; j++) this.p.emit(x.home.clone().add(V3((Math.random() - 0.5) * 0.7, 0.1, (Math.random() - 0.5) * 0.5)), V3(0, 2.5 + Math.random() * 2, 0), hdr('#ffcf4a', 2.5), { life: 0.8, size: 0.1 });
        x.model.flash('#ffcf4a', 0.7);
      });
      await GFX.delay(0.65);
      all.forEach(x => { x.model.group.rotation.y = Math.PI; this.tweenPose(x.model, POSES.ready, 0.2); if (x !== e && x.model.face) x.model.face.set('neutral'); });
      // 闇の波
      this.focus(e);
      this.setCam(V3(h.x + 1.8, 1.6, h.z + 2.6), V3(cen.x, 0.7, cen.z), { snap: true });
      this.face(e, cen);
      await this.tweenPose(m, POSES.cleave, 0.1);
      const far = Math.max(...ts.map(t => h.distanceTo(t.home))) + 1.5;
      this.waveFx(h, c.col, { to: far, dur: 0.55 });
      GFX.delay(0.1).then(() => this.waveFx(h, '#ffcf4a', { to: far, dur: 0.55, h: 0.7 }));
      GFX.shake(0.15);
      await GFX.delay(0.45);
      this.unfocus();
      if (m.face) m.face.set(was || 'neutral');
      // 友情技の attackEnd は最後の子（マオウではない）なので、ここで向きを戻す
      m.group.rotation.y = Math.PI; this.tweenPose(m, POSES.ready, 0.3);
    },
  },
};

Object.assign(BattleView.prototype, {
  // いま使っている技の anim（技の run から opt.anim で差しかえられる）
  animOf(opt = {}) { return opt.anim || (this.b.curAb && this.b.curAb.anim) || null; },
  allyEnt(key) { return [...this.ents.values()].find(x => x.ally && x.u.key === key) || null; },
  // ---------- ミケの技の部品 ----------
  // 剣をふりぬく：ポーズへ寄せながら、切っ先の通り道に光の粒を残す（twist で、ひねりをポーズより大きく）
  sweep(m, pose, dur, col, { twist = pose.twist || 0, n = 3, size = 0.12, ease = Ease.in } = {}) {
    const from = { ...m.pose }, c = hdr(col, 3);
    return GFX.tween(dur, k => {
      for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], pose[key] || 0, k);
      m.pose.twist = lerp(from.twist, twist, k);
      const tp = m.tipPos();
      for (let i = 0; i < n; i++) this.p.emit(tp, V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.4), c, { life: 0.3, size, drag: 4 });
    }, ease);
  },
  // きらり：十字の光（真ん中が p にくるよう、光の中心がまんなかの模様で。地面すれすれでも下半分が地面にかくれないよう、手前に描く）
  glint(p, col, size = 1) {
    this.fx.sprite(p, col, size * 0.8, 0.3, { k: 4, grow: 1.2, top: true });
    for (const a of [0, Math.PI / 2]) this.fx.slash(p, col, { cam: this.camera, size: size * 1.6, angle: a, life: 0.3, sym: true, top: true });
  },
  // にゃんこブレイクの決めのあと：いつもの引きの画へ切りかえてから、ふたりが戻る
  //   （十字を映すカメラのまま wide へなめらかに引くと、敵が真ん中のとき、戻るクロの頭のすぐ前をカメラが通る）
  async breakWide() {
    await GFX.delay(0.35);
    this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook);
  },
  // 残る斬撃の線（にゃんこブレイクの十字の一本）：p を通る、画面の上で angle の向きの線を、dur 秒で引く。
  //   end() で太く光ってはじけて消える（呼ばれなければ hold 秒で消える）。明るい草原でも見えるよう、色の芯はふつうの合成で
  breakLine(p, col, { angle = 0.8, len = 3, w = 0.11, dur = 0.12, hold = 1.3, glow = col, core = '#ffffff' } = {}) {
    const q = this.camera.quaternion, dir = V3(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(q);
    const g = new THREE.Group();
    g.position.copy(p).addScaledVector(dir, -len / 2);
    g.quaternion.copy(q); g.rotateZ(angle);
    const layer = (color, h, add, op) => {
      const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0.5, 0, 0);
      const ms = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: flareTex(), color, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      ms.scale.y = h; ms.renderOrder = 12; ms.userData.h = h; ms.userData.op = op; g.add(ms); return ms;
    };
    const ls = [layer(hdr(glow, 1.4), w * 4, true, 0.7), layer(new THREE.Color(col), w * 1.4, false, 1), layer(hdr(core, 2.2), w * 0.45, true, 1)];
    const life = hold + 0.6, ctl = { endAt: -1, end() { if (ctl.endAt < 0) ctl.endAt = ctl.age; } };
    ctl.age = 0;
    this.fx.add(g, life, kk => {
      const age = ctl.age = kk * life, draw = Ease.out(Math.min(1, age / dur));
      let thick = 1, op = 1, grow = 1;
      if (ctl.endAt >= 0) { const f = Math.min(1, (age - ctl.endAt) / 0.35); thick = 1 + Math.sin(Math.min(1, f * 2.5) * Math.PI / 2) * 0.8; op = 1 - f * f; grow = 1 + f * 0.25; }
      else if (age > hold) op = Math.max(0, 1 - (age - hold) / 0.3);
      else if (age > dur) thick = 1 + Math.sin((age - dur) * 14) * 0.06;
      if (ctl.endAt >= 0 && age - ctl.endAt > 0.35) op = 0;
      g.scale.x = len * draw * grow;
      g.position.copy(p).addScaledVector(dir, -len * grow / 2);
      for (const ms of ls) { ms.scale.y = ms.userData.h * thick; ms.material.opacity = ms.userData.op * op; }
      if (age < dur) { const tip = g.position.clone().addScaledVector(dir, len * draw); for (let i = 0; i < 3; i++) this.p.emit(tip, V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.2), hdr(glow, 3), { life: 0.35, size: 0.09, drag: 3 }); }
    });
    return ctl;
  },
  // ---------- 黒白連撃の部品 ----------
  // 構え：敵がわから二人を。クロは居合に構えて黒い気、シロは杖を立てて白い火花。クロは足もとの影にしずむ
  async kkOpen(pair, k) {
    const mx = pair.reduce((a, x) => a + x.home.x, 0) / pair.length, hz = pair[0].home.z, wide = Math.abs(pair[0].home.x - mx);
    this.setCam(V3(mx + 0.5, 0.95, hz - 3.0 - wide * 1.2), V3(mx, 0.72, hz), { snap: true });
    for (const x of pair) {
      const kuro = x === k, m = x.model;
      m.group.rotation.y = Math.PI;
      this.tweenPose(m, kuro ? POSES.iai : POSES.staffUp, 0.2);
      this.fx.ring(x.home.clone().add(V3(0, 0.05, 0)), kuro ? KURO_SHADOW : '#ffe9a0', { r: 1.0, life: 0.5, width: 0.12 });
      if (kuro) this.miasma(x.home, 8, { size: 0.5, up: 1.0, spread: 0.5, life: 0.7 });
    }
    const sh = pair.find(x => x !== k);
    Sfx.tone(90, 0.5, 'sawtooth', 0.04, 40);
    await this.every(0.4, 8, n => {
      if (!sh) return;
      const tp = sh.model.tipPos();
      this.fx.bolt(tp, tp.clone().add(V3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.5)), n % 2 ? '#ffffff' : '#ffd23c', { life: 0.1, segs: 5, jag: 0.06, r: 0.014 });
      if (n % 3 === 0) Sfx.zap();
    });
    if (k && k.u.alive) {
      this.glare(k);
      await GFX.delay(0.12);
      // 影にしずむ
      const m = k.model;
      this.shadowPool(k.home, 0.55, 0.5);
      this.afterimage(k, { life: 0.35, op: 0.5 });
      await GFX.tween(0.14, t => { m.group.position.y = -1.1 * Ease.in(t); });
      m.group.visible = false;
    }
  },
  // クロ：ねらう敵のななめ前の影から跳びだして、ひと太刀。黒いしるしが残る
  //   カメラはクロと敵を結ぶ線の真横（手前がわ）から。クロの横顔と敵が並ぶ。左右はひと太刀ごとに入れかえる
  async kkSlash(e, t, S, fast) {
    S.side = -S.side;
    const m = e.model, a = S.side * (0.85 + Math.random() * 0.3), r = t.model.radius + 0.55;
    const dir = V3(Math.sin(a), 0, Math.cos(a)), dest = t.home.clone().addScaledVector(dir, r), mid = dest.clone().add(t.home).multiplyScalar(0.5);
    const D = 2.4 + t.model.radius * 1.4 + t.model.height * 0.6, perp = V3(-dir.z, 0, dir.x).multiplyScalar(S.side);   // 線に直角で、手前（+z）がわ
    this.setCam(mid.clone().addScaledVector(perp, D).add(V3(0, 0.55 + t.model.height * 0.35, 0)), V3(mid.x, t.model.height * 0.45, mid.z), { snap: true });
    this.shadowPool(dest, 0.5, 0.5);
    m.group.visible = true;
    m.group.position.set(dest.x, -1.1, dest.z);
    this.face(e, t.home);
    m.setPose(POSES.iai);
    this.lastAttack.moved = true;
    await GFX.delay(0.07 * fast);
    // 影から跳びだす
    this.tweenPose(m, POSES.windup, 0.12 * fast);
    this.miasma(dest, 4, { size: 0.45, up: 1.2, spread: 0.4, life: 0.5 });
    await GFX.tween(0.13 * fast, k => { m.group.position.y = -1.1 * (1 - Ease.out(k)) + Math.sin(k * Math.PI) * 0.3; });
    m.group.position.y = 0;
    this.afterimage(e, { life: 0.3, op: 0.45 });
    Sfx.swing();
    const up = S.marks.filter(x => x.black).length % 2 === 0, ang = up ? 0.75 : -0.75;
    await this.sweep(m, up ? POSES.strike : POSES.strike2, 0.08 * fast, KURO_SHADOW, { n: 4 });
    const p = this.hitPoint(t.u);
    S.marks.push({ t, hit: S.hit, black: true, ctl: this.kkMark(t, true, ang, S) });
    this.p.burst(p, hdr(KURO_SHADOW, 2.5), 14, { speed: 3, life: 0.4, size: 0.1, drag: 4 });
    this.squash(t, 0.15);
    await GFX.delay(0.05);
  },
  // シロ：杖から白い稲妻。白いしるしが残る。カメラはシロの肩ごし（左右をかわりばんこに）
  async kkBolt(e, t, S, fast, last) {
    const m = e.model, h = e.home, d = t.home.clone().sub(h).setY(0).normalize();
    S.bside = -S.bside;
    const perp = V3(d.z, 0, -d.x).multiplyScalar(S.bside);
    this.setCam(h.clone().addScaledVector(perp, 1.5).addScaledVector(d, -2.3).add(V3(0, 1.25, 0)), h.clone().lerp(t.home, 0.62).setY(0.6), { snap: true });
    this.face(e, t.home);
    await this.tweenPose(m, last ? POSES.staffUp : POSES.cast, 0.1 * fast);
    const tip = m.tipPos(), p = this.hitPoint(t.u), big = last ? 1.25 : 1;
    this.fx.sprite(tip, '#fff4c8', 0.45 * big, 0.15, { k: 3 });
    this.fx.bolt(tip, p, '#ffd23c', { life: 0.3, segs: 16, jag: 0.25, r: 0.035 * big, k: 3 });
    this.fx.bolt(tip, p, '#ffffff', { life: 0.24, segs: 16, jag: 0.2, r: 0.014 * big, k: 4 });
    this.fx.sprite(p, '#ffffff', 1.0 * big, 0.15, { k: 3 });
    Sfx.zap(); if (last) Sfx.zap();
    S.marks.push({ t, hit: S.hit, black: false, ctl: this.kkMark(t, false, Math.random() * 0.6, S) });
    this.p.burst(p, '#ffd23c', 16, { speed: 4, life: 0.35, size: 0.08, drag: 3 });
    this.squash(t, 0.12);
    await GFX.delay(0.08 * fast);
    if (!last) this.tweenPose(m, POSES.ready, 0.2);
  },
  // しるし：敵に残る黒い斬りあと（black）／白い稲妻の十字。カメラに向いた板なので、カメラを切りかえても形はくずれない
  //   ctl.burst() で太く光ってはじけ、ctl.fade() で消える（敵が倒れても消える）
  kkMark(t, black, angle, S) {
    const g = new THREE.Group(), L = Math.max(1.0, t.model.height * 1.0, t.model.radius * 1.8);
    const n = S.marks.filter(x => x.t === t).length, off = V3((n % 2 ? 1 : -1) * 0.12 * Math.min(n, 3), (n % 3 - 1) * 0.1, 0);
    const sp = (col, sx, sy, rot, add, op, tex = flareTex()) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, rotation: rot, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, opacity: op, depthWrite: false, depthTest: false }));
      s.renderOrder = 12; s.userData = { sx, sy, op, rot }; g.add(s); return s;
    };
    if (black) {
      sp(new THREE.Color(KURO_SHADOW), L * 1.15, 0.36, angle, false, 0.55);
      sp(new THREE.Color('#14101f'), L, 0.2, angle, false, 1);
      sp(hdr(MOON, 1.6), L * 0.8, 0.04, angle, true, 0.9);
    } else {
      sp(new THREE.Color('#ffc21a'), L * 0.95, 0.32, angle, false, 0.6); sp(new THREE.Color('#ffc21a'), L * 0.95, 0.32, angle + Math.PI / 2, false, 0.6);
      for (const a of [angle, angle + Math.PI / 2]) sp(new THREE.Color('#ffffff'), L * 0.8, 0.16, a, false, 1);
    }
    const life = 8, ctl = { age: 0, at: -1, mode: 0, burst() { if (!ctl.mode) { ctl.mode = 1; ctl.at = ctl.age; } }, fade() { if (!ctl.mode) { ctl.mode = 2; ctl.at = ctl.age; } } };
    this.fx.add(g, life, kk => {
      const age = ctl.age = kk * life;
      if (!ctl.mode && (!t.u.alive || age > life - 0.4)) ctl.fade();
      g.position.copy(this.hitPoint(t.u)).add(off);
      const draw = Ease.out(Math.min(1, age / 0.1));
      let thick = 1 + (age < 0.25 ? (1 - age / 0.25) * 0.5 : Math.sin(age * 9) * 0.05), op = 1, grow = draw, jit = 0;
      if (!black) { op = 0.85 + Math.random() * 0.15; jit = (Math.random() - 0.5) * 0.08; }
      if (ctl.mode) {
        const f = Math.min(1, (age - ctl.at) / (ctl.mode === 1 ? 0.35 : 0.3));
        if (ctl.mode === 1) { thick = 1 + Math.sin(Math.min(1, f * 2.5) * Math.PI / 2) * 0.8; grow = 1 + f * 0.5; }
        op *= 1 - f * f;
        if (f >= 1) { g.visible = false; return; }
      }
      for (const s of g.children) { const u = s.userData; s.scale.set(u.sx * grow, u.sy * (u.sx === u.sy ? grow : thick), 1); s.material.opacity = u.op * op; s.material.rotation = u.rot + jit; }
    });
    return ctl;
  },
  // 決め：しるしのついた敵をみんな映す。白い稲妻がしるしからしるしへ走り、クロが刀をおさめると、
  //   しるしがつけた順につぎつぎはじけて、land(j) で j 発目のダメージが入る
  async kkFinish(S, k, n, land) {
    const marks = S ? S.marks.filter(x => x.t.u.alive && !x.ctl.mode) : [], ts = [...new Set(marks.map(x => x.t))];
    if (!ts.length) { for (let j = 0; j < n; j++) await land(j); return; }
    await GFX.delay(0.24);   // シロの稲妻が消えてから切りかえる
    this.focus(k);   // 敵のそばのクロだけ映す（シロの稲妻は空から。仲間は attackEnd の wide で戻る）
    const cx = ts.reduce((a, t) => a + t.home.x, 0) / ts.length, z = Math.max(...ts.map(t => t.home.z)), wide = Math.max(...ts.map(t => Math.abs(t.home.x - cx) + t.model.radius));
    const tall = Math.max(...ts.map(t => t.model.height));
    //   背の高い敵は頭まで入るように引く。クロの戻り道（持ち場のある側）と逆の側から映す（戻るときにカメラの前を通らないように）
    //   カメラは仲間の列より前に止め、入りきらない分は画角を広げる（attackEnd の wide で 38 に戻る）
    const want = Math.max(1.6 + wide * 1.45 + tall * 0.9, tall * 2.4), side = k && k.home.x > cx ? -1 : 1;
    const dist = Math.min(want, Math.max(3, (k ? k.home.z : 2.6) - 1.2 - z));
    if (dist < want) this.setFov(Math.min(60, 2 * Math.atan(Math.tan(19 * Math.PI / 180) * want / dist) * 180 / Math.PI));
    this.setCam(V3(cx + side * 1.0, 2.0 + tall * 0.45, z + dist), V3(cx, tall * 0.45, z - 0.4), { snap: true });   // 高めに（wide へ引くとき、仲間の頭の上を通るように）
    const kOk = k && k.u.alive && k.model.group.visible;
    if (kOk) this.tweenPose(k.model, POSES.iai, 0.15);
    await GFX.delay(0.15);
    // 白い稲妻が、しるしをつけた順に、敵から敵へ
    let from = this.hitPoint(ts[0].u).add(V3(0.6, 5, 0.4));
    for (const t of ts) {
      const p = this.hitPoint(t.u);
      this.fx.bolt(from, p, '#ffd23c', { life: 0.5, segs: 14, jag: 0.25, r: 0.04, k: 3 });
      this.fx.bolt(from, p, '#ffffff', { life: 0.45, segs: 14, jag: 0.2, r: 0.016, k: 4 });
      this.fx.sprite(p, '#ffffff', 0.9, 0.2, { k: 3 });
      Sfx.zap();
      from = p;
      await GFX.delay(0.07);
    }
    await GFX.delay(0.12);
    // 刀をおさめる、ちん
    if (kOk) { this.face(k, this.camera.position); await this.tweenPose(k.model, POSES.ready, 0.12); this.glare(k); }
    Sfx.tone(2400, 0.12, 'triangle', 0.06); Sfx.tone(3200, 0.25, 'sine', 0.03, 0, 0.03);
    GFX.slowmo(0.25, 0.25);
    await GFX.delay(0.12);
    // しるしがつぎつぎにはじけて、ひとつごとにダメージ。稲妻が走った順に、敵ごとに
    const order = ts.flatMap(t => marks.filter(m => m.t === t).map(m => m.hit)).filter(j => j < n);
    for (let j = 0; j < n; j++) if (!order.includes(j)) order.push(j);
    for (const j of order) {
      const x = marks.find(m => m.hit === j);
      if (x) {
        x.ctl.burst();
        const p = this.hitPoint(x.t.u);
        this.fx.sprite(p, '#ffd23c', 1.2 + x.t.model.radius, 0.25, { k: 1.6 });
        this.fx.shards(p, x.black ? '#2a2240' : '#fffbe8', 6, 5);
        this.squash(x.t, 0.22);
      }
      await land(j);
      await GFX.delay(0.07);
    }
    Sfx.slam(); GFX.shake(0.3);
    await GFX.delay(0.4);
    // いつもの引きの画へ切りかえてから、クロが戻る（なめらかに引くと、戻るクロの頭のすぐ上をカメラが通る）
    this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook);
  },
  // ---------- シロ（まじめな杖）の技の部品 ----------
  // fx から途中で外す（次のコマで片づく）
  fxKill(o) { const it = this.fx.items.find(x => x.obj === o); if (it) it.life = 0; },
  // きちょうめんな雷雨のあいだの持ちもの（this.kicho）：画ごとのカメラのレール・雨雲の下の暗さ・目もり・ます目・雲・雨。kichoEnd で片づける
  kichoBegin(e) {
    const U = GFX.grade.uniforms, m = e.model;
    const K = this.kicho = { e, shot: 0, n: 0, S: 0, F: 0, zap: 0, t0: U.tint.value.clone(), d0: U.desat.value, was: m.face && m.face.expr, until: GFX.time + 30, hiss: 0 };
    // カメラのレール（次の画に切りかえたら、前のレールは止まる）
    K.rail = (dur, p0, p1, l0, l1, f0, f1 = f0, ease = Ease.inOut) => {
      const id = ++K.shot, P = V3(), L = V3();
      this.cut(p0, l0, { fov: f0 });
      return GFX.tween(dur, k => { if (id === K.shot) { this.setCam(P.lerpVectors(p0, p1, k), L.lerpVectors(l0, l1, k), { snap: true }); this.setFov(lerp(f0, f1, k)); } }, ease);
    };
    // 雨雲の下の暗さ（S：0〜1）と、雷が落ちた瞬間のあかるさ（F）・雨に電気が走るあいだ（zap）を、毎コマ画面の色へ。雨の音もここで足しつづける
    K.tick = dt => {
      if (GFX.time > K.until) { this.kichoEnd(K); return; }   // 技が途中で終わったとき（ふつうは kichoDone で片づく）
      K.F *= Math.exp(-dt * 9); K.zap *= Math.exp(-dt * 3.5);
      const s = K.S * (1 - 0.65 * K.F);
      U.tint.value.setRGB(K.t0.r * lerp(1, KICHO_STORM[0], s), K.t0.g * lerp(1, KICHO_STORM[1], s), K.t0.b * lerp(1, KICHO_STORM[2], s));
      U.desat.value = lerp(K.d0, Math.max(K.d0, 0.3), K.S);
      if (K.rain && K.rain.on && GFX.time >= K.hiss) { Sfx.wind(1.4, 0.04, 5200, 4700, 0.35); K.hiss = GFX.time + 1.05; }   // ざあっ（止まるまで）
    };
    this.late.add(K.tick);
    return K;
  },
  kichoEnd(K) {
    if (K.ended) return;
    K.ended = true; K.shot++;   // カメラのレールを止める
    const U = GFX.grade.uniforms, m = K.e.model;
    this.late.delete(K.tick); U.tint.value.copy(K.t0); U.desat.value = K.d0;
    for (const k of ['rings', 'grid', 'cloud', 'rain']) if (K[k]) K[k].kill();
    if (K.aim) K.aim.release(0.2);
    this.weaponGrow(m, 1, 0.2);
    if (m.face) m.face.set(K.was || 'neutral');
    if (this.kicho === K) this.kicho = null;
  },
  // 敵がわの画の寸法：雲の底の高さ y（いちばん背の高い敵の頭の上）・雲を並べる半幅 span・地面のます目（gx0〜gx1、手前のはし gz0〜うしろのはし gz1）と、
  //   カメラ（列の正面の少し高いところ）。h：線を引きはじめるシロの立ち位置（ます目は、シロの前まで横にのばす）
  kichoStage(h) {
    let ents = this.b.aliveEnemies().map(u => this.ent(u)).filter(Boolean);
    if (!ents.length) ents = [{ home: this.enemyCenter(), model: { radius: 0.6 } }];
    const xs = ents.map(x => x.home.x), cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const zF = Math.max(...ents.map(x => x.home.z + x.model.radius)), zB = Math.min(...ents.map(x => x.home.z - x.model.radius)), zc = (zF + zB) / 2;
    const half = Math.max(...ents.map(x => Math.abs(x.home.x - cx) + x.model.radius));
    const y = Math.max(2.8, ...ents.map(x => x.u ? this.foeTop(x) + 1.1 : 0)), span = Math.max(1.3, half - 0.3);
    // ます目：列のまんなかを、ます目のまんなかに。横は列のはしの外に半ます以上、縦は列の手前・うしろに
    const C = KICHO_CELL, nH = Math.max(2, Math.ceil(half + 0.4 - C / 2));
    const nL = Math.max(nH, Math.ceil((cx - h.x + 0.4) / C - 0.5)), nR = Math.max(nH, Math.ceil((h.x - cx + 0.4) / C - 0.5));
    const nF = Math.max(1, Math.ceil((zF + 0.9 - zc) / C - 0.5)), nB = Math.max(1, Math.ceil((zc - zB + 0.4) / C - 0.5));
    const gx0 = cx - (nL + 0.5) * C, gx1 = cx + (nR + 0.5) * C, gz0 = zc + (nF + 0.5) * C, gz1 = zc - (nB + 0.5) * C;
    // カメラ：雲の上の端が上の帯より下に、ます目の手前の一列が下の仲間の札より上に、列のはしの敵が左右に入るまで引く
    const fov = 50, T = Math.tan(fov * Math.PI / 360), up = Math.atan(0.8 * T), dn = Math.atan(0.56 * T), yC = 1.9, top = y + 0.6;
    let D = 4, pitch = 0;
    for (; D < 40; D += 0.1) {
      const a1 = Math.atan2(top - yC, D), a0 = Math.atan2(-yC, zc + D - gz0 + 0.5 * C);
      if (a1 - a0 <= up + dn && (half + 0.9) / (zc + D - zF) <= T * this.camera.aspect * 0.92) { pitch = (a1 - up + a0 + dn) / 2; break; }
    }
    return { cx, zF, zB, zc, half, y, span, gx0, gx1, gz0, gz1, fov, P: V3(cx + 0.35, yC, zc + D), L: V3(cx, yC + Math.tan(pitch) * D, zc) };
  },
  // 杖の七つの目もり：根もとから順に on(i) で金にともり（輪を光る材質にかえて、小さな光もそえる）、off() で消える
  kichoRings(m) {
    const hold = m.extras.hold, ws = V3(), gold = new THREE.MeshBasicMaterial({ color: hdr(KICHO, 2.2), fog: false });
    const rings = hold.children.filter(o => o.isMesh && o.geometry.parameters && o.geometry.parameters.height === 0.006).sort((a, b) => a.position.y - b.position.y);
    const mats = rings.map(r => r.material);
    const sp = rings.map(r => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(KICHO, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
      r.getWorldScale(ws); s.scale.setScalar(0.12 / ws.x); s.renderOrder = 12; r.add(s);
      return s;
    });
    const s0 = sp.map(s => s.scale.x);
    const back = () => rings.forEach((r, i) => { r.material = mats[i]; });
    return {
      on: i => { const s = sp[i]; if (!s) return; rings[i].material = gold; GFX.tween(0.14, k => { s.material.opacity = Math.min(1, k * 2) * (1 - 0.4 * k); s.scale.setScalar(s0[i] * (1.8 - 0.8 * Ease.out(k))); }); },
      off: () => { sp.forEach((s, i) => GFX.tween(0.25, k => { s.material.opacity = Math.min(s.material.opacity, 1 - k); s.scale.setScalar(s0[i] * (1 + k)); })); GFX.delay(0.12).then(back); },
      kill: () => { back(); sp.forEach(s => { s.removeFromParent(); s.material.dispose(); }); gold.dispose(); },
    };
  },
  // 地面の四角い光：p を中心に、size（[横, 縦]）から grow 倍へひろがって消える
  kichoSquare(p, size, grow, life, { k = 2.2 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: kichoSquareTex(), color: hdr(KICHO, k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: false });
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    ms.rotation.x = -Math.PI / 2; ms.position.set(p.x, 0.045, p.z); ms.renderOrder = 4;
    return this.fx.add(ms, life, t => { const s = lerp(1, grow, Ease.out(t)); ms.scale.set(size[0] * s, size[1] * s, 1); mat.opacity = 1 - t; });
  },
  // 方眼のます目：from（杖で突いたところ）から光の線がまっすぐ手前のはしへ走り、そこから左右へ、そしてうしろへと、等しい間の線を引いていく
  //   （線は一本ずつ板で、一回の InstancedMesh）。done：引きおえる約束。cell(p, r)：その足もとのます目（aim() でねらい、hit() で光る）。
  //   surge()：光ったます目から外へ、線を電気が走る。fold(秒)：引いた順の逆にたたむ（約束）
  kichoGrid(S, from) {
    const C = KICHO_CELL, { gx0, gx1, gz0, gz1 } = S;
    const nx = Math.round((gx1 - gx0) / C), nz = Math.round((gz0 - gz1) / C), X = i => gx0 + i * C, Z = j => gz0 - j * C;
    const ex = clamp(from.x, gx0, gx1), V0 = 12, V1 = 20, V2 = 14;   // 線が手前のはしに着くところ。走る線・手前のはしを左右へ・うしろへ引く速さ
    const segs = [], add = (a, b, t0, v, w) => segs.push({ a, b, t0, dur: a.distanceTo(b) / v, w });
    // 走る線（突いたところから、手前のはしまで）
    const tE = Math.max(0, from.z - gz0) / V0;
    add(V3(from.x, 0, from.z), V3(ex, 0, gz0), 0, V0, 0.07);
    // 手前のはしの線（着いたところから左右へ）・縦の線（手前のはしからうしろへ）・うしろの横の線（縦の線が着いたところから外へ）
    const tCol = i => tE + Math.abs(X(i) - ex) / V1;
    for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) {
      const xa = X(i), xb = X(i + 1), z = Z(j), t = j * C / V2;
      if (j === 0 && ex > xa && ex < xb) { add(V3(ex, 0, z), V3(xa, 0, z), tE, V1, 0.1); add(V3(ex, 0, z), V3(xb, 0, z), tE, V1, 0.1); continue; }
      const na = Math.abs(xa - ex) <= Math.abs(xb - ex);
      add(V3(na ? xa : xb, 0, z), V3(na ? xb : xa, 0, z), tCol(na ? i : i + 1) + t, V1, 0.1);
    }
    for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) add(V3(X(i), 0, Z(j)), V3(X(i), 0, Z(j + 1)), tCol(i) + j * C / V2, V2, 0.06);
    const tEnd = Math.max(...segs.map(s => s.t0 + s.dur));
    // 線を引く音：手前のはしと、うしろの線が一列ずつ引かれるたびに、かちっ
    let dead = false;
    for (let j = 0; j <= nz; j++) GFX.delay(tE + j * C / V2).then(() => { if (!dead) Sfx.tone(2093, 0.025, 'triangle', 0.016); });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false });
    const mesh = new THREE.InstancedMesh(geo, mat, segs.length); mesh.frustumCulled = false; mesh.renderOrder = 3;
    const base = hdr(KICHO, 1.25), hot = hdr(KICHO, 2.6), col = new THREE.Color();
    segs.forEach((s, i) => mesh.setColorAt(i, base));
    // 走る線の先の光
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(KICHO, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    head.scale.setScalar(0.55); head.renderOrder = 12; mesh.add(head);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(), Sc = V3(), cells = new Map();
    let age = 0, surgeAt = -1, foldAt = -1, foldDur = 0.4, doneRes, foldRes;
    const done = new Promise(r => { doneRes = r; });
    const fk = () => foldDur / tEnd;
    const ctl = {
      done,
      cell: (p, r) => {
        const i0 = clamp(Math.floor((p.x - r - gx0) / C), 0, nx - 1), i1 = clamp(Math.floor((p.x + r - gx0) / C), 0, nx - 1);
        const j0 = clamp(Math.floor((gz0 - p.z - r) / C), 0, nz - 1), j1 = clamp(Math.floor((gz0 - p.z + r) / C), 0, nz - 1);
        const key = [i0, i1, j0, j1].join();
        if (!cells.has(key)) cells.set(key, this.kichoCell(V3((X(i0) + X(i1 + 1)) / 2, 0, (Z(j0) + Z(j1 + 1)) / 2), [(i1 - i0 + 1) * C, (j1 - j0 + 1) * C], () => (foldAt < 0 ? 1 : clamp(1 - (age - foldAt) / 0.2, 0, 1))));
        return cells.get(key);
      },
      surge: () => {
        surgeAt = age;
        const lit = [...cells.values()].filter(c => c.lit).map(c => c.p);
        for (const s of segs) { const m0 = s.a.clone().lerp(s.b, 0.5); s.d = lit.length ? Math.min(...lit.map(q => Math.abs(q.x - m0.x) + Math.abs(q.z - m0.z))) : 0; }
        for (const c of cells.values()) if (c.lit) c.hit();
      },
      fold: (d = 0.4) => { foldAt = age; foldDur = d; return new Promise(r => { foldRes = r; }); },
      kill: () => { dead = true; for (const c of cells.values()) c.kill(); this.fxKill(mesh); if (doneRes) doneRes(); if (foldRes) foldRes(); },
    };
    this.fx.add(mesh, 30, (k, o, dt) => {
      age += dt;
      if (doneRes && age >= tEnd) { doneRes(); doneRes = null; }
      segs.forEach((s, i) => {
        let g = clamp((age - s.t0) / s.dur, 0, 1);
        if (foldAt >= 0) g = Math.min(g, clamp(1 - (age - foldAt - (tEnd - s.t0 - s.dur) * fk()) / (s.dur * fk()), 0, 1));
        const L = s.a.distanceTo(s.b) * g, alongX = Math.abs(s.b.x - s.a.x) > 1e-4;
        P.lerpVectors(s.a, s.b, g / 2); P.y = 0.035;
        if (g <= 0) Sc.set(0, 0, 0); else Sc.set(alongX ? L + s.w : s.w, 1, alongX ? s.w : L + s.w);
        mesh.setMatrixAt(i, M.compose(P, Q, Sc));
        if (surgeAt >= 0) { const u = age - surgeAt - s.d / 16; mesh.setColorAt(i, col.copy(base).lerp(hot, u > 0 ? Math.exp(-u * 4) : 0)); }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (surgeAt >= 0) mesh.instanceColor.needsUpdate = true;
      // 走る線の先の光（手前のはしに着いたら、左右へ分かれる線にとけて消える）
      const s0 = segs[0], g0 = clamp(age / Math.max(1e-3, s0.dur), 0, 1);
      head.position.lerpVectors(s0.a, s0.b, g0).setY(0.08); head.material.opacity = age < s0.dur ? 1 : Math.max(0, 1 - (age - s0.dur) / 0.15);
      if (foldAt >= 0 && age - foldAt > foldDur + 0.05) { if (foldRes) { foldRes(); foldRes = null; } ctl.kill(); }
    });
    return ctl;
  },
  // ねらったます目（p：まんなか、size：[横, 縦]）。aim() で枠がまたたき、hit() で白く光ってから、うすい金の塗りで残る。vis()：たたむときの見え方
  kichoCell(p, size, vis) {
    const mat = new THREE.MeshBasicMaterial({ map: kichoSquareTex(0.35), color: hdr(KICHO, 1.4), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: false });
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    ms.rotation.x = -Math.PI / 2; ms.position.set(p.x, 0.04, p.z); ms.scale.set(size[0], size[1], 1); ms.renderOrder = 4;
    let age = 0, aimAt = -1, hitAt = -1;
    const ctl = { p, size, lit: false, aim: () => { aimAt = age; }, hit: () => { hitAt = age; ctl.lit = true; }, kill: () => this.fxKill(ms) };
    this.fx.add(ms, 30, (k, o, dt) => {
      age += dt;
      let op = 0, b = 1.4;
      if (ctl.lit) { const h = age - hitAt; op = lerp(0.55, 1, Math.exp(-h * 5)); b = lerp(1.4, 3.6, Math.exp(-h * 7)); }
      if (aimAt >= 0 && (!ctl.lit || hitAt < aimAt)) { const a = age - aimAt; if (a < 0.13) { op = Math.max(op, Math.floor(a / 0.03) % 2 ? 0.35 : 1); b = 2.2; } }   // ちかちかっと、ねらう
      mat.opacity = op * vis(); mat.color.copy(hdr(KICHO, b));
    });
    return ctl;
  },
  // 雨雲：同じ大きさの玉を、前とうしろの列と、まんなかの大きな列にまっすぐ並べる。底はみな同じ高さで、定規で切ったようにまっすぐ。
  //   左から順に、ぽこぽことふくらむ。トゥーンの面で描く（一回の InstancedMesh）。雷が落ちると、中から白く光る。fold(秒)：左から順にしぼんで消える
  kichoCloud(S) {
    const W = S.span + 1.1, dx = 0.62, n = Math.max(4, Math.round(2 * W / dx)), list = [];
    for (const [k, dz, r] of [[n, 0.42, 0.46], [n - 1, -0.42, 0.46], [n - 2, 0, 0.6]]) {
      for (let i = 0; i < k; i++) {
        const x = S.cx + (i - (k - 1) / 2) * dx;
        list.push({ p: V3(x, S.y, S.zc + dz), r, u: (x - S.cx + W) / (2 * W) });   // u：左のはしから右のはしへ 0〜1
      }
    }
    const geo = new THREE.SphereGeometry(1, 16, 12), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) pos.setY(i, 0);   // 下の半分をつぶして、底をまっすぐに
    geo.scale(1, 0.9, 1); geo.computeVertexNormals();
    const mat = new THREE.MeshToonMaterial({ color: KICHO_CLOUD, gradientMap: TOON_GRAD, transparent: true });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length); mesh.frustumCulled = false; mesh.renderOrder = 4;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sc = V3(), K = this.kicho, base = new THREE.Color(KICHO_CLOUD).multiplyScalar(0.3), lit = new THREE.Color('#e4e6ff');   // 中から光るのは白（金だと、暗い雲と混ざって茶色く見えた）
    let age = 0, out = -1, outDur = 0.5;
    const ctl = { fold: (d = 0.5) => { out = age; outDur = d; }, kill: () => this.fxKill(mesh) };
    this.fx.add(mesh, 30, (k, o, dt) => {
      age += dt;
      list.forEach((c, i) => {
        let s = Ease.back(clamp((age - c.u * 0.35) / 0.22, 0, 1));
        if (out >= 0) s *= 1 - Ease.in(clamp((age - out - c.u * (outDur - 0.18)) / 0.18, 0, 1));
        mesh.setMatrixAt(i, M.compose(c.p, Q, Sc.setScalar(Math.max(1e-4, c.r * s))));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mat.opacity = 0.96;
      mat.emissive.copy(base).lerp(lit, K ? Math.min(0.7, K.F * 0.5 + K.zap * 0.3) : 0);
      if (out >= 0 && age - out > outDur + 0.05) ctl.kill();
    });
    return ctl;
  },
  // まっすぐな雨：同じ長さのすじが、等しい間の列になって、まっすぐ同じ速さで落ちる（雲の底から地面まで）。
  //   一回の InstancedMesh で、すじはカメラのほうへ向ける。電気が走ると（kicho.zap）金に光る。freeze()：空中でぴたりと止まる。fade(秒)：消える
  kichoRain(S) {
    const W = S.half + 1.7, dx = 0.34, H = S.y, V = 11, L = 0.5, cols = Math.round(2 * W / dx) + 1, drops = [];
    for (let z = S.zF + 2.2, j = 0; z >= S.zB - 0.5; z -= 0.68, j++)
      for (let i = 0; i < cols; i += GFX.low ? 2 : 1) for (const h of [0, 0.5]) drops.push({ x: S.cx - W + i * dx + (j % 2) * dx / 2, z, ph: ((i * 3 + j * 2) % 8) / 8 + h });
    const geo = new THREE.PlaneGeometry(0.02, L); geo.translate(0, -L / 2, 0);   // すじの上の端を原点に
    const mat = new THREE.MeshBasicMaterial({ color: KICHO_RAIN, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const mesh = new THREE.InstancedMesh(geo, mat, drops.length); mesh.frustumCulled = false; mesh.renderOrder = 10;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(), ONE = V3(1, 1, 1), NONE = V3(0, 0, 0), Y = V3(0, 1, 0), K = this.kicho;
    const rain = new THREE.Color(KICHO_RAIN), zap = hdr(KICHO, 2.2);
    let age = 0, t = 0, frozen = false, fadeAt = -1, fadeDur = 0.15;
    const ctl = { on: true, freeze: () => { frozen = true; ctl.on = false; }, fade: (d = 0.15) => { fadeAt = age; fadeDur = d; ctl.on = false; }, kill: () => { ctl.on = false; this.fxKill(mesh); } };
    this.fx.add(mesh, 30, (k, o, dt) => {
      age += dt; if (!frozen) t += dt;
      const cam = this.camera.position;
      drops.forEach((d, i) => {
        const f = t * V / H + d.ph, cyc = Math.floor(f), born = (cyc - d.ph) * H / V;   // このすじが雲を出た時刻（降りはじめより前は出さない）
        P.set(d.x, H - (f - cyc) * (H + L) + L, d.z);
        Q.setFromAxisAngle(Y, Math.atan2(cam.x - d.x, cam.z - d.z));
        mesh.setMatrixAt(i, M.compose(P, Q, born >= 0 ? ONE : NONE));
      });
      mesh.instanceMatrix.needsUpdate = true;
      const fade = fadeAt < 0 ? 1 : Math.max(0, 1 - (age - fadeAt) / fadeDur);
      mat.opacity = (0.45 * Math.min(1, t / 0.3) + (K ? K.zap * 0.45 : 0)) * fade;   // 暗い戦場（洞窟・夜）では、雨はよく見える
      mat.color.copy(rain).lerp(zap, K ? Math.min(1, K.zap) : 0);
      if (fadeAt >= 0 && age > fadeAt + fadeDur) ctl.kill();
    });
    return ctl;
  },
  // 定規で引いたような稲妻：a（上）から b（下）へ、同じ長さの縦の線を、同じ幅の横の線で直角につなぐ（横はカメラの左右）。
  //   上から順に一本ずつ、すばやく引かれる。線は四角い棒（外のにじみ・金の芯・白い芯で、どれも一回の InstancedMesh）
  kichoBolt(a, b, { w = 0.24, n = 5, life = 0.38 } = {}) {
    const R = V3(1, 0, 0).applyQuaternion(this.camera.quaternion); R.y = 0; R.normalize();
    const off = [0]; for (let i = 1; i < n - 1; i++) off.push(i % 2 ? w : -w); off.push(0);   // 縦の線ごとの横のずれ（はじめと終わりは、まっすぐ上下）
    const at = (i, o) => a.clone().lerp(b, i / n).addScaledVector(R, o), segs = [];
    for (let i = 0; i < n; i++) {
      const p0 = at(i, off[i]), p1 = at(i + 1, off[i]);
      segs.push({ c: p0.clone().lerp(p1, 0.5), len: p0.distanceTo(p1), h: false });
      if (i < n - 1 && off[i] !== off[i + 1]) { const q = at(i + 1, off[i + 1]); segs.push({ c: p1.clone().lerp(q, 0.5), len: p1.distanceTo(q), h: true }); }
    }
    const qH = new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), R), Q0 = new THREE.Quaternion(), M = new THREE.Matrix4(), Sc = V3(), g = new THREE.Group();
    const layer = (t, color, add, op) => {
      const ms = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, opacity: op, depthWrite: false, fog: false }), segs.length);
      ms.userData = { op, t }; ms.renderOrder = 12; ms.frustumCulled = false; g.add(ms); return ms;
    };
    const ls = [layer(0.26, hdr(KICHO, 1.6), true, 0.4), layer(0.09, hdr(KICHO, 1.3), false, 1), layer(0.034, hdr('#ffffff', 3), true, 1)];
    const draw = 0.04;   // 上から下まで引ききる秒
    return this.fx.add(g, life, k => {
      const s = k * life, shown = Math.min(segs.length, Math.floor(s / draw * segs.length) + 1);
      const on = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55, fl = 0.75 + 0.25 * Math.sin(s * 90);   // ばちばちとまたたく
      ls.forEach((ms, li) => {
        const t = ms.userData.t;
        segs.forEach((sg, i) => ms.setMatrixAt(i, M.compose(sg.c, sg.h ? qH : Q0, i < shown ? (sg.h ? Sc.set(sg.len + t, t, t) : Sc.set(t, sg.len + t, t)) : Sc.set(0, 0, 0))));
        ms.instanceMatrix.needsUpdate = true;
        ms.material.opacity = ms.userData.op * on * (li === 1 ? 1 : fl);
      });
    });
  },
  // 一撃：ねらった敵の足もとのます目が、ちかちかっと光り、その真上の雲から、直角に折れる稲妻がまっすぐ落ちる。
  //   落ちた瞬間に resolve（そこでダメージ）。ます目が光り、四角い光が外へひろがって、火花は線にそって十字に散る
  async kichoStrike(te) {
    const K = this.kicho, S = K.stage, p = te.home;
    K.n++;
    const cell = K.grid.cell(p, te.model.radius * 0.5);   // 大きな敵は、足もとのます目をまとめて
    cell.aim(); Sfx.tone(1568, 0.04, 'square', 0.022);   // かちっ
    await GFX.delay(0.09);
    this.kichoBolt(V3(p.x, S.y, p.z), V3(p.x, 0.04, p.z));
    await GFX.delay(0.04);
    cell.hit(); K.F = 1;
    this.kichoSquare(cell.p, cell.size, 1 + 2.2 / Math.max(...cell.size), 0.35, { k: 2.6 });
    const g0 = V3(cell.p.x, 0.12, cell.p.z), col = hdr(KICHO, 2.4);
    for (const d of [V3(1, 0, 0), V3(-1, 0, 0), V3(0, 0, 1), V3(0, 0, -1)]) for (let i = 0; i < 3; i++) this.p.emit(g0, d.clone().multiplyScalar(4 + i * 1.6).setY(0.6), col, { life: 0.32, size: 0.07, drag: 4 });
    this.squash(te, 0.16);
    Sfx.zap(); Sfx.noise(0.3, 0.16, 800); Sfx.tone(90, 0.25, 'sawtooth', 0.04, -40);
  },
  // ---------- シロ（大ばくはつの杖）の技の部品 ----------
  // 杖を立てたシロを、前の斜め下から（顔と杖の先が見えるように）
  staffCam(e) { const h = e.home; this.setCam(V3(h.x + 2.3, 0.5, h.z - 1.3), V3(h.x - 0.1, 0.95, h.z - 0.5), { snap: true }); },
  // 爆発を映す引きの画（big：ちょう大ばくはつのきのこ雲が入るよう、もっと引いて上を見る）
  boomCam(ts, big) {
    const cen = this.enemyCenter(), tall = this.enemyTall(), wide = Math.max(...ts.map(t => Math.abs(t.home.x - cen.x)));
    this.setCam(V3(cen.x + 1.2, 2.2 + tall * 0.5 + big * 0.8, cen.z + 6.8 + wide * (0.6 + big * 0.7) + tall * 1.2 + big * 3.2), V3(cen.x, 1.2 + tall * 0.4 + big * 1.4, cen.z), { snap: true });
  },
  // 爆発の音（k：大きさ）
  boomSfx(k = 1) {
    Sfx.noise(0.35 + k * 0.25, Math.min(0.5, 0.2 + k * 0.12), 420);
    Sfx.noise(0.2 + k * 0.1, 0.15, 2600);
    Sfx.tone(110, 0.3 + k * 0.2, 'sawtooth', 0.06 + k * 0.02, -70);
  },
  // まんがの爆発：でこぼこの火の玉が、黄→橙→赤と色を変えながらふくらんではじけ、黒い煙がもくもく上がる
  //   size：火の玉の半径。明るい草原でも形が見えるよう、火も煙も不透明な面で描く（加算の光だけだと白くぼやける）
  //   火の玉は大小の玉を寄せたかたまり（一つの球だと、平たい円盤に見える）。外がわの玉ほど早く赤くなる
  boom(p, size, { smoke = 6, ring = true, sparks = 30, k = 1.6, life = 0.45, lumps = 6, glow = true } = {}) {
    const C0 = new THREE.Color('#fff2a8'), C1 = new THREE.Color('#ffa020'), C2 = new THREE.Color('#c8301a'), geo = new THREE.IcosahedronGeometry(1, 2);
    for (let i = 0; i <= lumps; i++) {
      const out = i ? 1 : 0, mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false });
      const ball = new THREE.Mesh(geo, mat); ball.renderOrder = 12 - out;
      const d = V3(Math.random() - 0.5, Math.random() * 0.7 - 0.2, Math.random() - 0.5).normalize(), r = size * (i ? 0.5 + Math.random() * 0.25 : 0.75), off = i ? size * (0.45 + Math.random() * 0.2) : 0;
      const at = i ? Math.random() * 0.06 : 0, early = i ? 0.55 : 1;   // 外がわは少しおくれてふくらみ、早く赤くなる
      this.fx.add(ball, life + at, t0 => {
        const t = Math.max(0, (t0 * (life + at) - at) / life);
        ball.position.copy(p).addScaledVector(d, off * (0.6 + 0.4 * Ease.out(Math.min(1, t * 3))));
        ball.scale.setScalar(Math.max(1e-3, r * (t < 0.22 ? Ease.out(t / 0.22) : 1 - Ease.in((t - 0.22) / 0.78) * 0.55)));
        const u = Math.min(1, t / early);
        (u < 0.3 ? mat.color.lerpColors(C0, C1, u / 0.3) : mat.color.lerpColors(C1, C2, (u - 0.3) / 0.7)).multiplyScalar(k * (1 - t * 0.45));
        mat.opacity = t0 === 0 ? 0 : t < 0.55 ? 1 : (1 - t) / 0.45;
      });
    }
    if (glow) this.fx.sprite(p, '#ffc070', size * 1.8, 0.2, { k: 1.2, grow: 1.3 });
    if (smoke) this.smokePuffs(p, size, smoke);
    if (sparks) this.p.burst(p, hdr('#ffc060', 3), sparks, { speed: 3 + size * 4, up: 0.6, life: 0.6, size: 0.09, grav: 5 });
    if (ring) this.fx.ring(V3(p.x, 0.06, p.z), '#ffb060', { r: size * 2.6, life: 0.5, width: 0.15 });
  },
  // 魔法の玉：赤い玉がふくらみながら、ピッ、ピッ、ピピッと白く光る（life 秒。爆発の前ぶれ）
  magicOrb(p, life) {
    const mat = new THREE.MeshBasicMaterial({ color: hdr('#ff3a1a', 1.4), fog: false });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat); orb.position.copy(p); orb.renderOrder = 12;
    const halo = this.fx.sprite(p, '#ff5a2a', 1.4, life, { k: 1.5, grow: 1.6 });
    const beeps = [0, 0.4, 0.66, 0.83];
    let n = 0;
    this.fx.add(orb, life, t => {
      while (n < beeps.length && t >= beeps[n]) { Sfx.tone(1400 + n * 120, 0.06, 'square', 0.04); n++; }
      const since = Math.min(...beeps.filter(b => b <= t).map(b => (t - b) * life));
      const w = Math.max(0, 1 - since / 0.08);
      mat.color.set('#ff3a1a').lerp(new THREE.Color('#ffffff'), w).multiplyScalar(1.4 + w);
      orb.scale.setScalar(0.3 + 0.25 * t + w * 0.06);
      halo.material.opacity = 0.6 + w * 0.4;
    });
    return orb;
  },
  // もくもくの煙：n 個の灰色の玉が、ふくらみながら外へ広がって上がり、うすれて消える
  smokePuffs(p, size, n, { up = 1, spread = 1, life = 1.1, dark = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color().setHSL(0.9, 0.04, (0.3 + Math.random() * 0.25) * (1 - dark));
      const mat = new THREE.MeshToonMaterial({ color: c, gradientMap: TOON_GRAD, transparent: true });
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat);
      const d = V3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).normalize();
      const from = p.clone().addScaledVector(d, size * 0.3), v = d.clone().multiplyScalar(size * 1.6 * spread).add(V3(0, (0.6 + Math.random() * 0.6) * up, 0));
      const s1 = size * (0.45 + Math.random() * 0.35), L = life * (0.8 + Math.random() * 0.4), rot = Math.random() * 3;
      m.position.copy(from); m.rotation.set(rot, rot * 2, 0);
      this.fx.add(m, L, t => {
        m.position.copy(from).addScaledVector(v, Ease.out(t));
        m.scale.setScalar(Math.max(1e-3, s1 * (0.3 + 0.7 * Ease.out(Math.min(1, t * 2.5))) * (1 - t * 0.2)));
        mat.opacity = t < 0.55 ? 1 : (1 - t) / 0.45;
      });
    }
  },
  // きのこ雲：火の玉の上へ太い煙の柱がのびて、てっぺんで傘のように横へ広がる
  mushroom(cen, R) {
    const H = 2.4 + R * 0.4;
    for (let i = 0; i < 7; i++) GFX.delay(0.08 + i * 0.05).then(() => this.smokePuffs(V3(cen.x + (Math.random() - 0.5) * 0.4, 0.8 + i / 7 * H, cen.z), R * 0.32, 3, { up: 0.5, spread: 0.25, life: 1.8 }));
    GFX.delay(0.4).then(() => {
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2, p = V3(cen.x + Math.cos(a) * R * 0.3, H + 0.5 + Math.random() * 0.4, cen.z + Math.sin(a) * R * 0.18);
        this.smokePuffs(p, R * 0.4, 1, { up: 0.3, spread: 1.6, life: 1.7 });
      }
    });
  },
  // 爆発のあおり：煙がつつむ → すすけた顔でけほっ。big：頭の毛がぼわっとふくらむ（すすけた毛のかたまりが頭をかこむ）
  async blowback(e, big) {
    const m = e.model, h = e.home, g = m.group, was = m.face && m.face.expr;
    this.focus(e);
    g.rotation.y = Math.PI;   // 敵がわを向いたまま、前（敵がわ）から映す（0 にすると背中が映る）
    this.setCam(V3(h.x + 0.9, 0.75, h.z - 2.9), V3(h.x, 1.0, h.z), { snap: true });
    this.tweenPose(m, POSES.hurt, 0.12);
    const hp = this.headPos(e);
    this.smokePuffs(hp.clone().add(V3(0, -0.2, 0)), 0.4, 6, { up: 0.5, spread: 0.8, life: 0.9, dark: 0.3 });
    this.p.burst(hp, hdr('#ffb050', 3), 16, { speed: 2.5, up: 0.6, life: 0.4, size: 0.07, grav: 4 });
    this.boomSfx(0.5);
    if (m.face) m.face.set(big ? 'surprise' : 'pained');
    const s0 = squashStart(g);
    GFX.tween(0.35, k => { const s = Math.sin(k * Math.PI) * 0.12; g.scale.set(s0.x * (1 + s), s0.y * (1 - s * 0.5), s0.z * (1 + s)); }, Ease.out).then(() => squashEnd(g));
    if (big) {
      // ぼわっ：すすけた毛のかたまりが、頭のてっぺんから横・うしろへふくらむ（顔の前にはかからない。顔は -Z 向き）
      const mat = new THREE.MeshToonMaterial({ color: '#8a8286', gradientMap: TOON_GRAD }), geo = new THREE.IcosahedronGeometry(1, 1);
      const tuft = new THREE.Group(), hc = m.eyePos(1, 0);   // 頭の球の中心
      for (let i = 0; i < 26; i++) {
        let d; do { d = V3(Math.random() - 0.5, Math.random() * 0.9 - 0.1, Math.random() - 0.5).normalize(); } while (d.z < -0.2);
        const b = new THREE.Mesh(geo, mat); b.position.copy(d).multiplyScalar(0.36 + Math.random() * 0.06); b.scale.setScalar(0.11 + Math.random() * 0.05); b.rotation.set(Math.random() * 3, Math.random() * 3, 0); tuft.add(b);
      }
      tuft.position.copy(hc);
      this.fx.add(tuft, 1.3, t => {
        tuft.position.copy(m.eyePos(1, 0));   // のけぞる頭についていく
        tuft.scale.setScalar(Math.max(1e-3, t < 0.15 ? Ease.back(t / 0.15) : t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1));
      });
    }
    await GFX.delay(0.4);
    Sfx.tone(520, 0.12, 'square', 0.03, -200); Sfx.tone(480, 0.12, 'square', 0.03, -200, 0.16);   // けほっ
    this.smokePuffs(hp.clone().add(V3(0, -0.1, 0.35)), 0.12, 2, { up: 0.6, spread: 0.6, life: 0.7 });
    await GFX.delay(big ? 0.75 : 0.45);
    if (m.face) m.face.set(was || 'neutral');
  },
  // ---------- シロ（見習いの杖）の技の部品 ----------
  // 天才の魔法陣：外の輪と内の六芒星を、反対向きに回す。ふわっとひらいて、さいごにうすれる（down：空に浮かべて下へ向ける）
  geniusSigil(at, r, life, { spin = 0.6, k = 2.4, down = false } = {}) {
    const g = new THREE.Group(); g.position.copy(at); g.rotation.x = down ? Math.PI / 2 : -Math.PI / 2;
    const mk = ring => {
      const ms = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: geniusSigilTex(ring), color: hdr(GENIUS, k), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ms.renderOrder = 11; g.add(ms); return ms;
    };
    const a = mk(true), b = mk(false);
    this.fx.add(g, life, (t, o, dt) => {
      const s = t * life;
      a.rotation.z += spin * dt; b.rotation.z -= spin * 1.7 * dt;
      g.scale.setScalar(Math.max(1e-3, r * Ease.back(Math.min(1, s / 0.35))));
      b.scale.setScalar(Math.max(1e-3, Math.min(1, s / 0.5)));
      a.material.opacity = b.material.opacity = Math.min(1, s / 0.12) * (t > 0.8 ? (1 - t) / 0.2 : 1) * (0.9 + Math.sin(s * 37) * 0.1);
    });
    return g;
  },
  // 炎の粒：光の足し算でなく、ふつうに重ねて塗る丸い粒（明るい草原でも見える。一回の Points で描く）。生まれたときは白っぽい黄、
  //   橙・赤と変わって、さいごは煙の灰色でうすれて消える。emit(p, v, size, life, drag) で足す。fx として life 秒のあいだ動かす
  fireBits(N, life, { ramp: R0 = null } = {}) {
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['size', size, 1], ['alpha', alpha, 1]]) geo.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 380 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC, (1.0 - smoothstep(0.3, 1.0, d)) * vA); }`,
      transparent: true, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 9;
    const ramp = (R0 || [[0, '#fff0b8'], [0.13, '#ffc040'], [0.34, '#ff6a1a'], [0.52, '#a8301a'], [0.72, '#4a3c38'], [1, '#5a5250']]).map(([t, c]) => [t, new THREE.Color(c)]);   // 燃えたあとは、赤いもやでなく灰色の煙に
    const colAt = (t, out) => { let i = 0; while (i < ramp.length - 2 && t > ramp[i + 1][0]) i++; const [t0, c0] = ramp[i], [t1, c1] = ramp[i + 1]; return out.copy(c0).lerp(c1, Math.min(1, (t - t0) / (t1 - t0))); };
    const P = [], C = new THREE.Color();
    this.fx.add(pts, life, (k, o, dt) => {
      let n = 0;
      for (let i = 0; i < P.length; i++) {
        const q = P[i]; q.age += dt;
        if (q.age >= q.life) { P[i--] = P[P.length - 1]; P.pop(); continue; }
        q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.p.addScaledVector(q.v, dt);
        const t = q.age / q.life; colAt(t, C);
        pos[n * 3] = q.p.x; pos[n * 3 + 1] = q.p.y; pos[n * 3 + 2] = q.p.z;
        col[n * 3] = C.r; col[n * 3 + 1] = C.g; col[n * 3 + 2] = C.b;
        size[n] = q.s * (t < 0.12 ? 0.5 + t / 0.12 * 0.5 : 1 + (t - 0.12) * 0.7);
        alpha[n] = t > 0.55 ? (1 - t) / 0.45 : 1;
        n++;
      }
      geo.setDrawRange(0, n);
      for (const a of ['position', 'color', 'size', 'alpha']) geo.attributes[a].needsUpdate = true;
    });
    return { emit: (p, v, s, l = 0.5, drag = 2) => { if (P.length < N) P.push({ p: p.clone(), v: v.clone(), s, life: l * (0.8 + Math.random() * 0.4), age: 0, drag }); } };
  },
  // 流れ星の尾：頭からうしろ（進む向きの逆）へのびる光の帯。set(頭, 進む向き, 長さ, 幅) で毎フレーム置く（面はカメラへ向ける）
  meteorTail(life) {
    const g = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0.5, 0, 0);
    const layer = (color, w, op) => {
      const ms = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: meteorTailTex(), color, blending: THREE.AdditiveBlending, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ms.userData.w = w; ms.renderOrder = 11; ms.frustumCulled = false; g.add(ms); return ms;
    };
    const ls = [layer(new THREE.Color('#ff7a2a'), 0.8, 0.5), layer(hdr('#ff5a1a', 2.0), 1, 0.75), layer(hdr('#ffe2a0', 2.4), 0.38, 0.9)];
    ls[0].material.blending = THREE.NormalBlending;   // 光の足し算だけだと、明るい空で見えない
    const X = V3(), Y = V3(), Z = V3(), M = new THREE.Matrix4();
    g.visible = false;
    this.fx.add(g, life, null);
    return {
      set: (p, d, len, w) => {
        X.copy(d).normalize().negate();
        Z.copy(this.camera.position).sub(p); Z.addScaledVector(X, -Z.dot(X));
        if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
        Z.normalize(); Y.crossVectors(Z, X);
        M.makeBasis(X, Y, Z); g.quaternion.setFromRotationMatrix(M); g.position.copy(p);
        for (const ms of ls) ms.scale.set(Math.max(1e-3, len), w * ms.userData.w, 1);
        g.visible = len > 0.01;
      },
      hide: () => { g.visible = false; },
    };
  },
  // 隕石：割れ目が赤く光るでこぼこの岩と、まわりの熱の光・うしろへのびる尾・炎の粒（fire に足す）。
  //   返す ctl の to(位置) と s（大きさの倍率）を毎フレーム決めると、動いた量から速さ v を求めて、尾と炎を進む向きの逆へ流す。done() で消える
  meteor(r, fire, life) {
    const geo = new THREE.IcosahedronGeometry(1, 2), pos = geo.attributes.position, v = V3();
    const dents = Array.from({ length: 6 }, () => V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize());
    for (let i = 0; i < pos.count; i++) {   // でこぼこ：向きだけで決めるので、同じ点の頂点はいっしょに動いて割れない
      v.fromBufferAttribute(pos, i).normalize();
      let k = 1 + Math.sin(v.x * 5 + v.y * 3) * 0.05 + Math.sin(v.z * 7 - v.y * 4) * 0.04;
      for (const d of dents) k -= Math.max(0, v.dot(d) - 0.82) * 1.1;   // くぼみ
      pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshToonMaterial({ color: '#5a3a30', gradientMap: TOON_GRAD, emissive: '#ff5a14', emissiveMap: meteorCrackTex(), emissiveIntensity: 2.2, fog: false });   // 空の高いところで霧に白くぼけないように
    const g = new THREE.Group(), rock = outlined(geo, mat, { shadow: false, oc: '#1a0c08' }); g.add(rock);
    const spr = (col, k, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); m.scale.setScalar(s); m.renderOrder = 12; g.add(m); return m; };
    spr('#ff6a20', 1.2, 4.0); const hot = spr('#ffe08a', 1.5, 1.6);   // 強くすると、岩の割れ目が光にうもれる
    // 熱のふち：岩より少し大きな玉の、カメラから見たふちが光る。進む向きの側ほど明るい（大気にこすれて燃える）
    const rimU = { col: { value: hdr('#ff8a2a', 2.2) }, dir: { value: V3(0, -1, 0) } };
    const rim = new THREE.Mesh(new THREE.SphereGeometry(1.12, 24, 16), new THREE.ShaderMaterial({
      uniforms: rimU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN, vV, vW; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 col, dir; varying vec3 vN, vV, vW; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); float front = 0.25 + 0.75 * max(0.0, dot(vW, dir)); gl_FragColor = vec4(col * f * front, 1.0); }`,
    }));
    rim.renderOrder = 12; g.add(rim);
    const tail = this.meteorTail(life), D = V3(), q = V3(), w = V3(), prev = V3();
    const ctl = { p: V3(), v: V3(), s: 1, on: true, lt: null,
      to(p) { const t = GFX.time; if (ctl.lt != null && t > ctl.lt) ctl.v.copy(p).sub(ctl.p).divideScalar(t - ctl.lt); ctl.lt = t; ctl.p.copy(p); },
      done() { ctl.on = false; } };
    g.visible = false;
    this.fx.add(g, life, (k, o, dt) => {
      if (!ctl.on || ctl.lt == null) { o.visible = false; tail.hide(); return; }
      const R = r * Math.max(1e-3, ctl.s), sp = ctl.v.length();
      o.visible = true; o.position.copy(ctl.p); o.scale.setScalar(R);
      rock.rotation.x += dt * 1.3; rock.rotation.z += dt * 0.8;
      D.copy(sp > 0.05 ? ctl.v : V3(0, -1, 0)).normalize();
      hot.position.copy(D).multiplyScalar(0.5);   // 進む向きのはだが、いちばん熱い
      rimU.dir.value.copy(D);
      tail.set(ctl.p, D, R * (1.4 + Math.min(40, sp) * 0.22), R * 2.2);
      // 炎：岩のはだ（前のほうが多い）から、うしろへ流れる。速いときは、前のコマからの道すじに散らして、すきまをあけない
      const n = Math.round((GFX.low ? 7 : 12) * Math.min(2, dt * 30) * (1 + Math.min(1, sp / 20)));
      if (!ctl.started) { prev.copy(ctl.p); ctl.started = true; }
      for (let i = 0; i < n; i++) {
        q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        if (q.dot(D) < -0.3) q.addScaledVector(D, -2 * q.dot(D));
        w.copy(ctl.v).multiplyScalar(0.3).addScaledVector(D, -R * (1.2 + Math.random() * 1.6)).addScaledVector(q, R * 0.5);
        fire.emit(q.multiplyScalar(R * 0.85).add(prev.clone().lerp(ctl.p, Math.random())), w, R * (0.7 + Math.random() * 0.5), sp > 12 ? 0.26 : 0.42, 3);   // 速いときは短く（落ちたあと、道すじに炎の柱が残らない）
      }
      prev.copy(ctl.p);
    });
    return ctl;
  },
  // 小さな流れ星：p0 から p1 へ dur 秒で落ちて、地面で炎がはじける
  async smallMeteor(p0, p1, dur, fire) {
    const met = this.meteor(0.32 + Math.random() * 0.12, fire, dur + 0.1);
    await GFX.tween(dur, k => met.to(V3().lerpVectors(p0, p1, k)), Ease.in);
    met.done();
    const at = V3(p1.x, 0.3, p1.z);
    this.fx.sprite(at, '#ffd890', 1.6, 0.25, { k: 1.6, grow: 1.6 });
    this.fireBlast(fire, at, 0.45, GFX.low ? 16 : 26, { flat: 0.4 });
    this.fx.ring(V3(p1.x, 0.06, p1.z), '#ffb060', { r: 1.6, life: 0.45, width: 0.15 });
    this.boomSfx(0.4); GFX.shake(0.1);
  },
  // 炎の爆発：p から n 個の炎の粒が外へふくらむ（r：火の玉の半径くらい。flat：地面をはって横へひろがる粒の割合）
  //   粒は大きく、あまり遠くへ飛ばさずに重ねる（はなれると、点々に見える）。上へ向かう粒ほど長く残って、煙になってのぼる
  fireBlast(fire, p, r, n, { flat = 0.5, life = 0.9 } = {}) {
    for (let i = 0; i < n; i++) {
      const d = V3(Math.random() - 0.5, Math.random() * 0.9 + 0.05, Math.random() - 0.5).normalize();
      if (Math.random() < flat) d.y *= 0.25;
      const v = d.clone().multiplyScalar(r * (1.2 + Math.random() * 2.6)); v.y += r * Math.random() * 0.8;
      fire.emit(p.clone().addScaledVector(d, r * Math.random() * 0.5), v, r * (0.6 + Math.random() * 0.5), life * (0.8 + d.y * 0.8), 2.6);
    }
  },
  // 隕石の焼けあと：こげ茶のしみと、赤く光る割れ目（割れ目は早くさめる）。地面にすれすれに敷く（敵の足は上に描く）
  scorch(at, r, life) {
    const mk = (lava, op) => {
      const mat = new THREE.MeshBasicMaterial({ map: scorchTex(lava), color: lava ? hdr('#ff7a2a', 2.2) : '#ffffff', blending: lava ? THREE.AdditiveBlending : THREE.NormalBlending,
        transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      const ms = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), mat);
      ms.rotation.set(-Math.PI / 2, 0, Math.random() * 6); ms.position.set(at.x, 0.04, at.z); ms.renderOrder = lava ? 2 : 1;
      this.fx.add(ms, lava ? life * 0.6 : life, t => { mat.opacity = op * Math.min(1, t * 12) * (t > 0.6 ? (1 - t) / 0.4 : 1); });
    };
    mk(false, 0.9); mk(true, 1);
  },
  // 岩のかけら：n 個の小さな岩が、p から外・上へ飛び、回りながら落ちて地面ではねる（一回で描く）
  rockBits(p, n, { speed = 7, size = 0.16, life = 1.3 } = {}) {
    const mat = new THREE.MeshToonMaterial({ color: '#3a302c', gradientMap: TOON_GRAD, emissive: '#ff5a14', emissiveIntensity: 0.12 });   // 光らせすぎると、赤い六角形に見える
    const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat, n); mesh.frustumCulled = false;
    const B = Array.from({ length: n }, () => ({ p: p.clone().add(V3((Math.random() - 0.5) * 0.8, Math.random() * 0.5, (Math.random() - 0.5) * 0.8)),
      v: V3(Math.random() - 0.5, 0.5 + Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.7)),
      s: size * (0.5 + Math.random()), r: V3(Math.random() * 6, Math.random() * 6, 0), w: V3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 0) }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V3();
    this.fx.add(mesh, life, (t, o, dt) => {
      B.forEach((b, i) => {
        b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt);
        if (b.p.y < b.s * 0.5) { b.p.y = b.s * 0.5; b.v.multiplyScalar(0.3); b.v.y = Math.abs(b.v.y) * 0.4; }
        b.r.addScaledVector(b.w, dt);
        mesh.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E.set(b.r.x, b.r.y, 0)), S.setScalar(Math.max(1e-4, b.s * (t > 0.8 ? (1 - t) / 0.2 : 1)))));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  },
  // ---------- シロ（こおりの杖）の技の部品 ----------
  // 氷の粒（ダイヤモンドダスト）：n 個の小さな八面体を一度に描く（粒ごとに描くと、非力なスマホで重い）
  //   at(i, t, P)：t（0〜1）での i 個目の位置を P に入れ、大きさの倍率を返す（0 で見えない）。粒ごとに光り方をずらして、ときどき強くきらめかせる
  frostDust(n, life, at, { size = 0.05 } = {}) {
    const geo = new THREE.OctahedronGeometry(1, 0); geo.scale(0.6, 1, 0.6);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false; mesh.renderOrder = 11;
    const ph = Array.from({ length: n }, () => Math.random() * 10), sp = Array.from({ length: n }, () => 5 + Math.random() * 9);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V3(), S = V3(), C = new THREE.Color();
    let time = 0;
    const set = t => {
      for (let i = 0; i < n; i++) {
        const s = Math.max(1e-4, at(i, t, P) * size);
        Q.setFromEuler(E.set(ph[i] + time * 3, ph[i] * 2 + time * 4, 0));
        mesh.setMatrixAt(i, M.compose(P, Q, S.setScalar(s)));
        const tw = Math.pow(0.5 + 0.5 * Math.sin(ph[i] * 7 + time * sp[i]), 8) * 2.2;
        mesh.setColorAt(i, C.setRGB(0.78 + tw, 0.92 + tw, 1.0 + tw));
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    };
    set(0);
    return this.fx.add(mesh, life, (t, o, dt) => { time += dt; set(t); });
  },
  // 地面が白く凍りつく（中心から広がって、life 秒の終わりに消える）
  frostGround(p, r, life) {
    const mat = new THREE.MeshBasicMaterial({ map: frostTex(), color: '#e4f6ff', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    m.position.copy(p); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * Math.PI; m.renderOrder = 2;
    return this.fx.add(m, life, t => {
      m.scale.setScalar(r * (0.15 + 0.85 * Ease.out(Math.min(1, t * 2.2))));
      mat.opacity = 0.8 * Math.min(1, t * 6) * (t > 0.7 ? (1 - t) / 0.3 : 1);
    });
  },
  // 氷の結晶の花：敵の体から大きな氷の結晶がいくつもはじけ出す（life 秒で消える。砕ける演出は呼んだ側で）
  iceBloom(ts, life) {
    const list = [];
    for (const t of ts) {
      const p = this.hitPoint(t.u), s = 0.75 + t.model.radius * 0.9, n = 8;
      for (let j = 0; j < n; j++) {
        const a = j / n * Math.PI * 2 + Math.random() * 0.5, el = -0.25 + Math.random() * 1.1;
        list.push({ p, d: V3(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)), len: (0.8 + Math.random() * 0.5) * s, w: (0.12 + Math.random() * 0.05) * s, spin: Math.random() * Math.PI, delay: Math.random() * 0.06 });
      }
    }
    const geo = new THREE.OctahedronGeometry(1, 0); geo.translate(0, 1, 0);   // 根もとを原点に、上へ長さ 2
    const mat = new THREE.MeshStandardMaterial({ color: '#f0fbff', emissive: '#8fe0ff', emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.95, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length); mesh.frustumCulled = false;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = V3(), up = V3(0, 1, 0);
    const set = t => {
      list.forEach((o, i) => {
        const k = Ease.back(Math.min(1, Math.max(0, (t * life - o.delay) / 0.14)));
        Q.setFromUnitVectors(up, o.d).multiply(Q2.setFromAxisAngle(up, o.spin));
        mesh.setMatrixAt(i, M.compose(o.p, Q, S.set(Math.max(1e-4, o.w * k), Math.max(1e-4, o.len * 0.5 * k), Math.max(1e-4, o.w * k))));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    set(0);
    return this.fx.add(mesh, life, set);
  },
  // 剣から出る光の柱（にゃんだー斬り）：m の右手の剣を ctl.dir へ向け、刃の根もと（持ち手の根もとから root の高さ）から
  //   同じ向きに長さ ctl.len の柱を出す（刃は柱の光につつまれる）。
  //   剣の向きは持ち手の根もと（extras.hold）を回して合わせるので、2頭身で腕が上がらなくても剣はまっすぐ立つ。
  //   置くのは体の骨を動かしたあと（view.late）なので、振っているあいだも剣と柱がずれない。
  //   柱はカメラのほうを向く帯の三枚重ね（外のにじみ・色の芯・白い芯）。根もとは刃の幅からひろがる。
  //   ctl.depth：奥行きを見て描く（頭のうしろを通る柱は頭にかくれる）。地面に横たわる振りおろしでは false にして、
  //   下が地面で四角く切れないよう、いつも手前に描く
  //   ctl.end(dur) で細くなって消える。ctl.release(dur) で剣の向きを元へ戻す
  lightPillar(m, col, { w = 1, life = 6, root = 0.08 } = {}) {
    const hold = m.extras.hold, aim = this.swordAim(m), g = new THREE.Group();
    // 帯の形（幅 1・長さ 1）：下の段は細く、TAPER の長さでひろがる。段の高さは毎フレーム、長さに合わせて直す
    const geo = new THREE.BufferGeometry(), TAPER = 0.9;
    const pos = new Float32Array([-0.08, 0, 0, 0.08, 0, 0, -0.5, 0.1, 0, 0.5, 0.1, 0, -0.5, 1, 0, 0.5, 1, 0]);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.35, 0, 0.65, 0, 0, 0.1, 1, 0.1, 0, 1, 1, 1]), 2));
    geo.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
    const layer = (color, wd, add, op) => {
      const ms = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: pillarTex(), color, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ms.userData.w = wd; ms.userData.op = op; ms.renderOrder = 12; ms.frustumCulled = false; g.add(ms); return ms;
    };
    const ls = [layer(hdr(col, 1.1), 2.2, true, 0.35), layer(new THREE.Color(col), 1.1, false, 0.9), layer(hdr('#ffffff', 1.4), 0.36, true, 0.9)];
    const X = V3(), Z = V3(), M = new THREE.Matrix4();
    // 剣の向き（ctl.dir）は swordAim と同じもの。剣を向けたあとに柱を置く（late は足した順に呼ばれる）
    const ctl = { dir: aim.dir, len: 0, w, op: 1, depth: true, endAt: -1, endDur: 0.4, age: 0, base: V3(),
      end(d = 0.4) { if (ctl.endAt < 0) { ctl.endAt = ctl.age; ctl.endDur = d; } },
      release: d => aim.release(d) };
    const late = dt => {
      ctl.age += dt;
      const b = hold.localToWorld(ctl.base.set(0, root, 0)), d = ctl.dir.clone().normalize();
      let op = ctl.op, wk = ctl.w * (1 + Math.sin(ctl.age * 31) * 0.04);
      if (ctl.endAt >= 0) { const f = Math.min(1, (ctl.age - ctl.endAt) / ctl.endDur); op *= 1 - f; wk *= 1 - f * 0.7; if (f >= 1) op = 0; }
      // 帯の面をカメラへ向ける（柱の向きのまわりに回す）
      Z.copy(this.camera.position).sub(b); Z.addScaledVector(d, -Z.dot(d));
      if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
      Z.normalize(); X.crossVectors(d, Z);
      M.makeBasis(X, d, Z); g.quaternion.setFromRotationMatrix(M);
      // 刃にかくれないよう、カメラのほうへ少しだけ出す（刃をつつむ光に見える。頭よりは奥のまま）
      g.position.copy(b).addScaledVector(Z, 0.15);
      const L = Math.max(0.001, ctl.len), ty = Math.min(0.45, TAPER / L);
      pos[7] = pos[10] = ty; geo.attributes.position.needsUpdate = true;
      geo.attributes.uv.array[5] = geo.attributes.uv.array[7] = ty; geo.attributes.uv.needsUpdate = true;
      for (const ms of ls) { ms.material.depthTest = ctl.depth; ms.scale.set(ms.userData.w * wk, L, 1); ms.material.opacity = ms.userData.op * op; ms.visible = op > 0.001 && ctl.len > 0.01; }
    };
    this.late.add(late);
    this.fx.add(g, life, k => { if (k >= 1) { this.late.delete(late); aim.stop(); } });
    return ctl;
  },
  // 右手の剣を ctl.dir へ向ける：持ち手の根もと（extras.hold）を回すので、2頭身で腕が上がらなくても剣は思った向きを向く。
  //   体の骨を動かしたあと（view.late）に置くので、振っているあいだもずれない。ctl.aim：1 でぴったり、0 で元の持ち方。
  //   ctl.release(dur) で元の持ち方へ戻して外す（ctl.stop() ですぐ外す）。hold：左手の刀（extras.offhand）など、刃が +Y を向く持ち手
  swordAim(m, hold = m.extras.hold) {
    const q0 = hold.quaternion.clone(), Y = V3(0, 1, 0), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();
    m.group.updateMatrixWorld(true);
    const late = () => {
      m.group.updateMatrixWorld(true);
      hold.parent.getWorldQuaternion(pq);
      wq.copy(pq).multiply(q0);
      const want = new THREE.Quaternion().setFromUnitVectors(Y.clone().applyQuaternion(wq), ctl.dir.clone().normalize()).multiply(wq);
      hold.quaternion.copy(pq.clone().invert().multiply(want)).slerp(q0, 1 - ctl.aim);
      hold.updateMatrixWorld(true);
    };
    const ctl = { dir: hold === m.extras.hold ? m.tipPos().sub(m.handPos()).normalize() : Y.clone().applyQuaternion(hold.getWorldQuaternion(wq)), aim: 1,   // はじめは今の構えのまま
      release: (d = 0.2) => GFX.tween(d, k => { ctl.aim = Math.min(ctl.aim, 1 - k); }).then(() => ctl.stop()),
      stop: () => { if (this.late.delete(late)) hold.quaternion.copy(q0); } };
    this.late.add(late);
    return ctl;
  },
  // 衝撃波：p を中心に、地面すれすれの光の壁の輪がひろがり、白い土けむりが外へ舞う
  shockwave(p, col, { r = 5.5, life = 0.55 } = {}) {
    const g0 = V3(p.x, 0.02, p.z);
    const wall = (color, add, op, h, delay) => {
      const mat = new THREE.MeshBasicMaterial({ map: shockTex(), color, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const ms = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), mat);
      ms.geometry.translate(0, 0.5, 0); ms.position.copy(g0); ms.renderOrder = 11; ms.visible = false;
      GFX.delay(delay).then(() => {
        ms.visible = true;
        this.fx.add(ms, life, t => {
          const e = Ease.out(t);
          ms.scale.set(0.3 + r * e, h * (1 - t * 0.7), 0.3 + r * e);
          mat.opacity = op * (t < 0.1 ? t * 10 : 1 - (t - 0.1) / 0.9);
        });
      });
    };
    wall(hdr(col, 2.2), true, 0.9, 1.1, 0);
    wall(new THREE.Color('#fffbe8'), false, 0.55, 0.7, 0);
    wall(hdr(col, 1.8), true, 0.6, 0.6, 0.1);
    this.fx.ring(V3(p.x, 0.06, p.z), col, { r: r * 1.05, life: life + 0.1, width: 0.45 });
    // 土けむり：輪の上の何か所かから、外へ
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + Math.random() * 0.4, at = V3(p.x + Math.cos(a) * 0.9, 0.15, p.z + Math.sin(a) * 0.9);
      this.smokePuffs(at, 0.45, 2, { up: 0.5, spread: 1.6, life: 0.7, dark: -0.7 });
    }
  },
  // 右手の武器を s 倍に（技のあいだだけ。終わったら 1 に戻す）
  weaponGrow(m, s, dur) {
    const ws = m.extras ? [m.extras.hold, m.extras.offhand].filter(Boolean) : []; if (!ws.length) return Promise.resolve();   // 二刀なら左手の刀も
    const s0 = ws[0].scale.x;
    return GFX.tween(dur, k => ws.forEach(w => w.scale.setScalar(lerp(s0, s, k))), s > s0 ? Ease.back : Ease.inOut);
  },
  // 削りぶし：うすい花かつおが、ひらひら舞いおちる
  katsuoFlakes(p, n = 10, { speed = 2.2, size = 0.14 } = {}) {
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: pick(['#f0c0a0', '#e8a888', '#f6d8c0']), transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.7), mat); f.position.copy(p);
      const v = V3(Math.random() - 0.5, 0.6 + Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      const spin = V3(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      this.fx.add(f, 1.0 + Math.random() * 0.5, (k, o, dt) => {
        v.y -= 3.2 * dt; v.multiplyScalar(Math.exp(-2.2 * dt));
        o.position.addScaledVector(v, dt);
        o.rotation.x += spin.x * dt; o.rotation.y += spin.y * dt; o.rotation.z += spin.z * dt;
        mat.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
      });
    }
  },
  // くるくる回って飛んでいく削りぶし（とどいたら resolve）
  flyFlake(from, to, delay = 0, dur = 0.24) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ color: '#f0c0a0', side: THREE.DoubleSide }));
    const spin = 18 + Math.random() * 8, c = hdr('#ffd8a0', 2.5);
    f.position.copy(from);
    return GFX.delay(delay).then(() => new Promise(res => this.fx.add(f, dur, (k, o) => {
      o.position.lerpVectors(from, to, k); o.position.y += Math.sin(k * Math.PI) * 0.35;
      o.rotation.set(0.6, k * spin, 0.3);
      this.p.emit(o.position, V3(0, 0, 0), c, { life: 0.25, size: 0.12 });
      if (k >= 1) res();
    })));
  },
  // けずり節のひとふり：削りぶしを 3 枚飛ばす（右へふったら、次は左へ返す）
  async flakeShot(e, te, col) {
    const m = e.model;
    this.face(e, te.home);
    Sfx.swing();
    await this.tweenPose(m, m.pose.twist > 0 ? POSES.strike : POSES.strike2, 0.08);
    const from = m.tipPos(), to = this.hitPoint(te.u);
    await Promise.all([-1, 0, 1].map(j => this.flyFlake(from, to.clone().add(V3(j * 0.22, j * j * 0.12, 0)), (j + 1) * 0.04)));
    this.katsuoFlakes(to, 10, { size: 0.2 });
    this.fx.slash(to, col, { cam: this.camera, size: 1.3, angle: Math.random() * Math.PI });
    this.squash(te, 0.1);
  },
  // 燃えあがる：炎の帯が敵のまわりを巻いてのぼる
  flameUp(t, col, s = 1) {
    const g = t.home.clone().add(V3(0, 0.1, 0)), r = t.model.radius, h = t.model.height, c = hdr(col, 3), c2 = hdr('#ffd76a', 3);
    for (let i = 0; i < 2; i++) this.fx.swirl(g, col, { r: r * (0.9 + i * 0.3) * s, life: 0.8, tilt: 0, speed: 10 + i * 4, arc: 3.2, width: 0.05, y0: 0.1, y1: h * 0.9 });
    for (let i = 0; i < 24 * s; i++) {
      const a = Math.random() * Math.PI * 2, q = Math.random() * r;
      this.p.emit(V3(g.x + Math.cos(a) * q, 0.1 + Math.random() * h * 0.5, g.z + Math.sin(a) * q), V3(0, 2 + Math.random() * 2, 0), i % 3 ? c : c2, { life: 0.7, size: 0.15 * s });
    }
    this.fx.sprite(this.hitPoint(t.u), col, 2 * s, 0.4, { k: 3 });
  },
  // ねこじゃらしの穂のわた毛：小さな白い玉が、ふわふわ流れてゆっくり落ちる（v：はじめの速さ）。
  //   明るい草原でも見えるよう、光でなく色の玉。ひとつの InstancedMesh にまとめて一回で描く
  fluffBits(p, v, s = 0.055) {
    const N = 96, LIFE = 4;
    let pool = this.fluffPool_;
    if (!pool || pool.dead) {
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ fog: false }), N);
      im.frustumCulled = false; im.renderOrder = 11; im.count = N;
      const cols = ['#fffbe8', '#fff4cc', '#ffeaa8'].map(x => new THREE.Color(x));
      for (let i = 0; i < N; i++) im.setColorAt(i, cols[i % 3]);
      pool = this.fluffPool_ = { im, P: Array.from({ length: N }, () => ({ live: false, p: V3(), v: V3(), age: 0, life: 1, s: 0, ph: 0 })), age: 0, dead: false };
      const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V3();
      this.fx.add(im, 1e6, (k, o, dt) => {
        let any = false;
        pool.P.forEach((q, i) => {
          let sc = 0;
          if (q.live) {
            q.age += dt;
            if (q.age >= q.life) q.live = false;
            else {
              any = true;
              q.v.multiplyScalar(Math.exp(-2.4 * dt));
              q.p.addScaledVector(q.v, dt);
              q.p.x += Math.sin(q.age * 3 + q.ph) * 0.12 * dt; q.p.z += Math.cos(q.age * 2.3 + q.ph) * 0.1 * dt;
              q.p.y = Math.max(0.03, q.p.y - 0.12 * dt);
              sc = q.s * Math.min(1, q.age / 0.08) * Math.min(1, (q.life - q.age) / 0.5);
            }
          }
          Mx.compose(q.p, Q, S.setScalar(Math.max(sc, 1e-4))); im.setMatrixAt(i, Mx);
        });
        im.instanceMatrix.needsUpdate = true;
        pool.age = any ? 0 : pool.age + dt;
        if (pool.age > LIFE) { pool.dead = true; o.visible = false; this.fx.items.find(it => it.obj === o).life = 0; }
      });
    }
    const q = pool.P.find(x => !x.live); if (!q) return;
    pool.age = 0;
    Object.assign(q, { live: true, age: 0, life: 1.6 + Math.random() * 1.2, s: s * (0.7 + Math.random() * 0.6), ph: Math.random() * 6 });
    q.p.copy(p); q.v.copy(v);
  },
  // ぶんまわしの太刀すじ：c を中心に、地面と平行な扇の帯（高さ y、半径 r0〜r1）。ctl.head（剣の向きの角度、atan2(x, z)）を追い、
  //   うしろへ span までのびて、しっぽほど薄れる。外のふちほど濃く金色。明るい草原でも見えるよう、ふつうの合成。
  //   ctl.stop() で、しっぽが頭に追いついて消える
  swingSmear(c, { spin = 1, r0 = 0.5, r1 = 2, y = 0.45, span = 2.6, col = '#ffe07a', cream = '#fffbe8', op = 0.85 } = {}) {
    const S = 40, RW = [0, 0.45, 0.84, 0.94, 1], RA = [0, 0.25, 0.8, 1, 0];   // 内から外への段（幅の割合）と、段ごとの濃さ
    const nr = RW.length, pos = new Float32Array((S + 1) * nr * 3), colr = new Float32Array((S + 1) * nr * 4), idx = [];
    for (let i = 0; i < S; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = a + nr; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colr, 4));
    const ms = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    ms.frustumCulled = false; ms.renderOrder = 11;
    const ca = hdr(cream, 1.05), cb = hdr(col, 1.6), cc = new THREE.Color();
    let start = null, len = 0, stopAt = -1, age = 0;
    const ctl = { head: null, stop() { if (stopAt < 0) stopAt = age; } };
    this.fx.add(ms, 30, (k, o, dt) => {
      age += dt;
      if (ctl.head == null) return;
      if (start == null) start = ctl.head;
      let fade = 1;
      if (stopAt >= 0) { const f = Math.min(1, (age - stopAt) / 0.3); len *= Math.exp(-9 * dt); fade = 1 - f; if (f >= 1) { o.visible = false; this.fx.items.find(it => it.obj === o).life = 0; return; } }
      else { let d = (ctl.head - start) * spin; d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); len = Math.min(span, Math.max(len, d)); }
      for (let i = 0; i <= S; i++) {
        const s = i / S, a = ctl.head - spin * len * s, as = Math.pow(1 - s, 1.5) * op * fade, sa = Math.sin(a), co = Math.cos(a);
        for (let j = 0; j < nr; j++) {
          const r = lerp(r0, r1, RW[j]), n = i * nr + j;
          pos[n * 3] = c.x + sa * r; pos[n * 3 + 1] = y; pos[n * 3 + 2] = c.z + co * r;
          cc.copy(ca).lerp(cb, RW[j]);
          colr[n * 4] = cc.r; colr[n * 4 + 1] = cc.g; colr[n * 4 + 2] = cc.b; colr[n * 4 + 3] = RA[j] * as;
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    });
    return ctl;
  },
  // ぶんまわしで切っ先が通った敵：ぽよんとつぶれ、なぎ払った向きへわた毛がはじけて、金色の太刀すじがひと筋
  swingHit(x, radial, spin, col, s = 1) {
    const p = this.hitPoint(x.u), tan = V3().crossVectors(V3(0, 1, 0), radial).multiplyScalar(spin);
    this.squash(x, 0.24 * s);
    GFX.shake(0.07 * s);
    Sfx.tone(520, 0.12, 'triangle', 0.035, 260);
    for (let i = 0; i < 14 * s; i++) this.fluffBits(p.clone().add(V3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.4)), tan.clone().multiplyScalar(1.2 + Math.random() * 2).add(V3((Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 1.2, (Math.random() - 0.5) * 1.2)), 0.065);
    // 太刀すじの向きを、画面の上の角度へ
    const a = p.clone().project(this.camera), b = p.clone().addScaledVector(tan, 0.4).project(this.camera);
    this.fx.slash(p, col, { cam: this.camera, size: 1.6 * s, angle: Math.atan2((b.y - a.y), (b.x - a.x) * this.camera.aspect), life: 0.26 });
  },
  // ---------- クロの技の部品 ----------
  // 影の体：キャラのモデルを、むらさきがかった半透明の黒にしたもの（影分身・残像）
  //   col・glow：体の色とにじむ光の色（影分身の分身は、顔が見えるよう明るめ）。depth：奥行きを書く（濃い分身で、体の奥の面が透けない）
  shadowBody(key, { col = '#16122a', glow = '#4a3aa8', gk = 0.35, depth = false } = {}) {
    const cl = buildCharacter(key);
    cl.group.traverse(o => {
      if (!o.isMesh) return;
      if (o.userData.outline) { o.visible = false; return; }
      o.material = o.material.clone();
      Object.assign(o.material, { transparent: true, opacity: 0, depthWrite: depth });
      if (o.material.color) o.material.color.set(col);
      if (o.material.emissive) { o.material.emissive.set(glow); o.material.emissiveIntensity = gk; }
      o.castShadow = false;
    });
    cl.setOpacity = op => cl.group.traverse(x => { if (x.isMesh && !x.userData.outline) x.material.opacity = op; });
    return cl;
  },
  // 残像：いまの姿のまま、その場に影を残す（v：流れていく速さ）。
  //   depth：奥行きを書く（体の中の目・腕が透けて見えない、一枚の影絵のような残像。寄りの画で大きく映るとき）
  //   奥行きを書く残像は、うすれて見えなくなっても、あとから描く光をその形に切りぬいてしまう。光とかさなる技では、次のどちらかを使う
  //   back：カメラから見た位置と大きさはそのままに、この長さ（m）だけ奥へさげる（光が残像の手前に出る）。order：描く順（光より大きくすると、光の上に残像がうすく重なる）
  afterimage(e, { life = 0.45, op = 0.6, v = null, depth = false, back = 0, order = 0 } = {}) {
    const m = e.model, cl = this.shadowBody(e.u.key, { depth });
    cl.group.position.copy(m.group.position); cl.group.rotation.copy(m.group.rotation);
    if (back) {
      const d = cl.group.position.distanceTo(this.camPos), s = (d + back) / Math.max(d, 0.5);
      cl.group.position.sub(this.camPos).multiplyScalar(s).add(this.camPos); cl.group.scale.multiplyScalar(s);
    }
    if (order) cl.group.traverse(o => { if (o.isMesh) o.renderOrder = order; });
    if (m.cape && cl.cape) Object.assign(cl.cape.state, m.cape.state);   // マントのなびきも、その瞬間の形で
    cl.setPose(m.pose); cl.update(0, GFX.time);
    if (m.extras && m.extras.hold && cl.extras && cl.extras.hold) cl.extras.hold.quaternion.copy(m.extras.hold.quaternion);   // swordAim で向けた刀も、そのまま
    return this.fx.add(cl.group, life, (k, o, dt) => {
      if (v) o.position.addScaledVector(v, dt * (1 - k));
      cl.setOpacity(op * (1 - k) * (1 - k));
    });
  },
  // 影分身の分身たち：影の体を n 体、技のあいだ使いまわす（一体ずつ組むと重い）。小太刀は本人と同じく大きめに。
  //   cl.place(位置, 向き, ポーズ)・cl.fadeTo(濃さ, 速さ)・cl.aims（二本の刀の swordAim）。crew.dispose() でまとめて消す
  shadowCrew(e, n) {
    const crew = [];
    for (let i = 0; i < n; i++) {
      const cl = this.shadowBody(e.u.key, { col: '#7a6ad0', glow: '#3a2a98', gk: 0.3, depth: true });
      let op = 0, to = 0, sp = 10;
      for (const w of [cl.extras.hold, cl.extras.offhand]) if (w) w.scale.setScalar(1.5);
      cl.setOpacity(0); cl.group.visible = false;
      cl.place = (p, ry, pose) => { cl.group.position.copy(p); cl.group.rotation.y = ry; if (pose) cl.setPose(pose); };
      cl.fadeTo = (o, speed = 10) => { to = o; sp = speed; };
      cl.aims = [this.swordAim(cl), this.swordAim(cl, cl.extras.offhand)];
      this.fx.add(cl.group, 1e6, (k, o, dt) => {
        op += (to - op) * Math.min(1, dt * sp);
        cl.setOpacity(op); o.visible = op > 0.01;
        cl.update(dt, GFX.time);
      });
      crew.push(cl);
    }
    crew.dispose = () => crew.forEach(cl => {
      cl.aims.forEach(a => a.stop());
      const it = this.fx.items.find(x => x.obj === cl.group); if (it) it.life = 0;
    });
    return crew;
  },
  // 影分身の構え：ポーズをつけ、二本の小太刀を左右うしろ下へ広げる（f：向いている向き。dur 秒かけて）
  kageWing(m, aims, f, dur = 0) {
    const [dR, dL] = this.wingDirs(f);
    if (!dur) { m.setPose(KAGE_WING); aims[0].dir.copy(dR); aims[1].dir.copy(dL); return Promise.resolve(); }
    const a0 = aims[0].dir.clone(), b0 = aims[1].dir.clone();
    this.tweenPose(m, KAGE_WING, dur);
    return GFX.tween(dur, k => { aims[0].dir.copy(a0).lerp(dR, k).normalize(); aims[1].dir.copy(b0).lerp(dL, k).normalize(); }, Ease.out);
  },
  // 構えの二本の刀の向き（右手・左手）：左右うしろ下へ
  wingDirs(f) {
    const r = V3(-f.z, 0, f.x);   // 右
    return [r.clone().addScaledVector(f, -0.6).setY(-0.35).normalize(), r.clone().negate().addScaledVector(f, -0.6).setY(-0.35).normalize()];
  },
  // 影分身の本人を、分身と同じ形（place・fadeTo・aims・tipPos）で kageDash へ渡す。
  //   跳び斬りぬけたら land：前へすべりながら降り、半身でカメラへ振りむいて刀を広げ、次の一撃まで止まる。
  //   次の place で、立っていたところに影を散らして消える。moving・rest は kageEnd が持ち場へ戻りはじめたかを見るため
  kageSelf(e, aims) {
    const m = e.model, me = { group: m.group, aims, tipPos: () => m.tipPos(), rest: V3(), moving: false, seq: 0 };
    me.place = (p, ry, pose) => {
      me.seq++;
      if (m.group.visible) this.p.burst(m.group.position.clone().add(V3(0, 0.45, 0)), hdr(KURO_SHADOW, 2), 12, { speed: 1.8, life: 0.35, size: 0.12 });
      m.group.visible = true; m.group.position.copy(p); m.group.rotation.y = ry;
      if (pose) m.setPose(pose);
      me.moving = true; this.lastAttack.moved = true;
    };
    me.fadeTo = () => {};
    me.land = dir => {
      const s = me.seq, p0 = m.group.position.clone(), from = { ...m.pose }, ry0 = m.group.rotation.y;
      const toCam = this.camera.position.clone().sub(p0).setY(0).normalize();
      const f = dir.clone().addScaledVector(toCam, 0.9).normalize(), [dR, dL] = this.wingDirs(f);
      let da = Math.atan2(f.x, f.z) - ry0; da = Math.atan2(Math.sin(da), Math.cos(da));
      const a0 = aims[0].dir.clone(), b0 = aims[1].dir.clone();
      return GFX.tween(0.16, k => {
        if (me.seq !== s) return;   // 着地のあいだに次の一撃
        const ko = Ease.out(k);
        m.group.position.copy(p0).addScaledVector(dir, 0.25 * ko); m.group.position.y = p0.y * (1 - Ease.in(k));
        m.group.rotation.y = ry0 + da * ko;
        for (const key of POSE_KEYS) m.pose[key] = lerp(from[key], KAGE_WING[key] || 0, ko);
        aims[0].dir.copy(a0).lerp(dR, ko).normalize(); aims[1].dir.copy(b0).lerp(dL, ko).normalize();
      }, Ease.linear).then(() => {
        if (me.seq !== s) return;
        me.rest.copy(m.group.position); me.moving = false;
        this.p.burst(m.group.position.clone().add(V3(0, 0.05, 0)), hdr(KURO_SHADOW, 1.6), 8, { speed: 1.2, life: 0.3, size: 0.09, drag: 2 });
      });
    };
    return me;
  },
  // 分身が te を斜めに跳び斬りぬける（ang：上から見た進む向き、rise：1 で下から上へ・-1 で上から下へ）。
  //   刀はうしろへ流し、右手の切っ先から太刀すじの線を引く。体の真ん中を通るとき（ダメージのとき）に、画面の上での斬る向きで resolve
  kageDash(cl, te, ang, rise, dur = 0.18) {
    const dir = V3(Math.cos(ang), 0, Math.sin(ang)), r = te.model.radius + KAGE_REACH, hp = this.hitPoint(te.u);
    const toCam = this.camera.position.clone().sub(hp).setY(0).normalize();
    hp.addScaledVector(toCam, te.model.radius * 0.8 + 0.15);   // 敵の体の少し手前を通る（同じ奥行きだと、体の中にかくれる）
    const d = dir.clone().setY(rise * Math.min(hp.y, 0.75) / r);   // 低いほうの端が地面になる傾き（背の高い敵へは、宙から宙へ。高く跳びすぎて画の上へ出ないよう）
    const P = k => { const p = hp.clone().addScaledVector(d, r * (2 * k - 1)); p.y = Math.max(0, p.y - 0.45); return p; };   // 足もと（切っ先がほぼ hp を通る）
    const back = dir.clone().negate(), rt = V3(-dir.z, 0, dir.x);
    cl.place(P(0), Math.atan2(dir.x, dir.z), KAGE_RUN);
    cl.aims[0].dir.copy(back).addScaledVector(rt, 0.3).setY(-0.1).normalize();
    cl.aims[1].dir.copy(back).addScaledVector(rt, -0.3).setY(-0.1).normalize();
    cl.fadeTo(0.9, 40);
    this.p.burst(P(0).add(V3(0, 0.45, 0)), hdr(KURO_SHADOW, 2), 10, { speed: 1.6, life: 0.3, size: 0.11 });
    let line = null;
    const trace = () => { const tp = cl.tipPos(); if (!line) line = this.moonLine(tp, KAGE, { w: 0.05 }); line.to(tp); };
    this.late.add(trace);
    const ang2 = this.screenAngle(hp.clone().addScaledVector(d, -0.5), hp.clone().addScaledVector(d, 0.5));
    return new Promise(res => {
      let hit = false;
      GFX.tween(dur, k => {
        cl.group.position.copy(P(k));
        if (!hit && k >= 0.5) { hit = true; res(ang2); }
      }, Ease.linear).then(() => {
        if (!hit) res(ang2);
        this.late.delete(trace);
        if (cl.land) cl.land(dir); else cl.fadeTo(0, 9);   // 本人は着地して構え、分身は消える
        GFX.delay(0.08).then(() => line && line.end());   // 線が何本も重なって残らないよう、すぐ消しはじめる
      });
    });
  },
  // 影分身の本人の一撃：左右交互に（いま立っている側から）te を跳び斬りぬけ、斬る瞬間に resolve（そこでダメージ）
  kageStrike(te) {
    const K = this.kage, i = K.n++;
    K.last = GFX.time;
    const a = (i % 2 ? Math.PI : 0) + (Math.random() - 0.5) * 0.7;
    return this.kageDash(K.me, te, a, i % 2 ? -1 : 1, 0.15 + Math.random() * 0.05).then(s => { this.kageCut(te, [s]); });
  },
  // 影分身の分身たち：本人の一撃とは別に、四人がてんでに好きな敵を跳び斬りぬけつづける（相手・向き・間合いはばらばら）。
  //   本人の一撃（kageStrike）がしばらく来ないあいだ（連撃のあと）は出ない。kageEnd で終わる
  kageSwarm(K) {
    const run = async cl => {
      await GFX.delay(0.03 + Math.random() * 0.25);
      while (this.kage === K) {
        if (GFX.time - K.last > 0.5) { await GFX.delay(0.1); continue; }
        const foes = this.b.aliveEnemies().map(u => this.ent(u)).filter(Boolean);
        if (!foes.length) break;
        const te = foes[Math.floor(Math.random() * foes.length)];
        const a = (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.0;
        const s = await this.kageDash(cl, te, a, Math.random() < 0.5 ? 1 : -1, 0.15 + Math.random() * 0.07);
        if (this.kage !== K) break;
        this.kageCut(te, [s], 0.6);
        await GFX.delay(0.25 + Math.random() * 0.3);   // 消えきってから次へ（薄く残ったまま飛ぶと、ぱっと移って見える）
      }
    };
    K.crew.forEach(run);
  },
  // 斬りぬけた瞬間：斬る向きの斬撃と、むらさきの光の粒
  kageCut(te, angs, k = 1) {   // k：分身の斬撃は、本人のより少し控えめに
    const p = this.hitPoint(te.u);
    for (const a of angs) this.fx.slash(p, KAGE, { cam: this.camera, size: 2.4 * (0.7 + 0.3 * k), angle: a, life: 0.32 });
    this.p.burst(p, hdr(KAGE, 2.2), Math.round(14 * k), { speed: 2.6, life: 0.4, size: 0.06, drag: 3 });
    this.squash(te, 0.12 * k);
  },
  // 影分身のあと：持ち場へ戻りはじめたら（attackEnd）、分身を消し、刀と画面の色を戻す。
  //   カメラは引きの画へ切りかえる（本人のうしろのカメラからなめらかに引くと、仲間の頭の上を通る）
  kageEnd(e) {
    const K = this.kage, m = e.model, me = K.me, until = GFX.time + 30;
    const stay = () => {
      if (me.moving && GFX.time < until) return;   // 跳び斬りの最中・着地のあいだ
      const moved = m.group.position.distanceTo(me.rest) >= 0.02;
      if (!moved && GFX.time < until) return;
      this.late.delete(stay);
      me.seq++;
      K.crew.dispose(); K.aims.forEach(a => a.release(0.2)); this.weaponGrow(m, 1, 0.2); this.dim(0, 0.4);
      if (moved) { this.wide(); this.camera.position.copy(this.camPos); this.curLook.copy(this.camLook); }
      if (this.kage === K) this.kage = null;
    };
    this.late.add(stay);
  },
  // 敵のまわりの立ち位置（a：正面からの角度）
  ringSpot(t, a, back = 0.7) {
    const r = t.model.radius + back;
    return t.home.clone().add(V3(Math.sin(a) * r, 0, Math.cos(a) * r));
  },
  // 三本の爪あと：画面の上で、angle の向きの斬撃を平行に並べる
  clawMarks(p, col, { angle = 0.9, n = 3, gap = 0.3, size = 2.0, life = 0.3 } = {}) {
    const q = this.camera.quaternion, r = V3(1, 0, 0).applyQuaternion(q), u = V3(0, 1, 0).applyQuaternion(q);
    const perp = r.multiplyScalar(-Math.sin(angle)).add(u.multiplyScalar(Math.cos(angle)));
    for (let i = 0; i < n; i++) GFX.delay(i * 0.03).then(() => this.fx.slash(p.clone().addScaledVector(perp, (i - (n - 1) / 2) * gap), col, { cam: this.camera, size: size * (i === (n - 1) / 2 ? 1.1 : 0.9), angle, life }));
  },
  // にらむ：金の目がきらり（挑発）
  glare(e) {
    for (const k of [-1, 1]) this.glint(e.model.eyePos(k), '#ffd24a', 0.24);   // 首の傾き・前かがみも込みの、顔に描いた目の位置
    Sfx.tone(1800, 0.15, 'triangle', 0.04, 400);
  },
  // 画面を夜の色に沈める（k：1 で沈め、0 で戻す。col：沈めたときの色の掛け算）
  dim(k, dur = 0.3, col = [0.5, 0.5, 0.72]) {
    const U = GFX.grade.uniforms, a = U.tint.value.clone();
    return GFX.tween(dur, t => U.tint.value.setRGB(lerp(a.r, 1 - (1 - col[0]) * k, t), lerp(a.g, 1 - (1 - col[1]) * k, t), lerp(a.b, 1 - (1 - col[2]) * k, t)), Ease.inOut, true);
  },
  // 空に出す物（月）を、景色にはかくれず、キャラクターにはかくれる深さに描く。
  //   遠く（far）にそのまま置くと、戦場のまわりの木の枝や崖のかげに入る。奥行きを見ずに描くと、月を背にしたクロに重なる。
  //   そこで、カメラから far へ向かう線の上を手前へ寄せ、寄せたぶん小さくする（画面での位置と大きさは far に置いたときと同じで、深さだけが変わる）。
  //   寄せる先は、画面で月に重なっているキャラクターのすぐうしろ（重ならなければ、カメラから near）。o の中身は far に置く大きさで作り、カメラに向ける。
  //   カメラが決まったあと（late）に毎コマ置きなおす。もどり値を呼ぶと止まる
  skyPin(o, far, r, near = 2.5) {
    const C = V3(), f = V3(), u = V3(), c = V3();
    const late = () => {
      const cam = this.camera; C.copy(cam.position); cam.getWorldDirection(f);
      const dist = Math.max(1e-3, u.subVectors(far, C).length()); u.divideScalar(dist);
      const cos = u.dot(f);
      if (cos < 0.05) { o.position.copy(far); o.scale.setScalar(1); o.lookAt(C); return; }   // カメラのうしろ（画の外）
      const reach = Math.atan(r * 1.6 / dist);   // 月とまわりのにじみの、画面での広がり（カメラから見た角度）
      let z = near;
      for (const e of this.ents.values()) {
        const m = e.model, g = m.group; if (!g.visible) continue;
        const R = Math.max(m.radius, m.height * 0.6) + 0.15;
        c.set(g.position.x, g.position.y + m.height * 0.5, g.position.z).sub(C);
        const dc = c.length(), cz = c.dot(f);
        if (cz <= 0 || dc < 1e-3) continue;
        if (Math.acos(clamp(c.dot(u) / dc, -1, 1)) > reach + Math.asin(Math.min(1, R / dc))) continue;
        z = Math.max(z, cz + R);
      }
      const d = Math.min(dist, (z + 0.3) / cos);
      o.position.copy(C).addScaledVector(u, d); o.scale.setScalar(d / dist); o.lookAt(C);
    };
    late();
    this.late.add(late);
    return () => this.late.delete(late);
  },
  // 月影一閃の月：画を切りかえるたびに place で、カメラから見て決まった向き（right：横、up：上）の遠くへ置きなおす
  //   （どの画にも、同じ月が出ているように見せる）。木や崖にかくれない（skyPin）。fade() で消える
  issenMoon(dist = 14, r = 1.15) {
    const g = new THREE.Group(), far = V3();
    const mat = new THREE.MeshBasicMaterial({ map: moonTex(), color: hdr('#ffffff', 1.5), transparent: true, opacity: 0, depthWrite: false, fog: false });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), mat); disc.renderOrder = SKY_ORDER + 0.1;
    const hm = new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#c8c0ff', 1.1), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const halo = new THREE.Sprite(hm); halo.scale.setScalar(r * 4.5); halo.renderOrder = SKY_ORDER;
    g.add(halo, disc);
    let op = 0, want = 1;
    const ctl = {
      place(pos, look, right, up) {
        const f = V3().subVectors(look, pos).normalize(), rt = V3().crossVectors(f, V3(0, 1, 0)).normalize(), u = V3().crossVectors(rt, f);
        far.copy(pos).addScaledVector(f.addScaledVector(rt, right).addScaledVector(u, up).normalize(), dist);
      },
      fade() { want = 0; },
    };
    const unpin = this.skyPin(g, far, r);
    this.fx.add(g, 30, (k, o, dt) => {
      op = want ? Math.min(1, op + dt * 3) : Math.max(0, op - dt * 2);
      mat.opacity = op; hm.opacity = op * 0.7;
      if (k >= 1) unpin();
      else if (!want && op <= 0) this.fx.items.find(it => it.obj === o).life = 0;
    });
    return ctl;
  },
  // 月影一閃の太刀すじ：a から先（ctl.to(p) で動かす。切っ先に合わせる）までの、月の光の線。奥行きを見て描く（手前に立つクロに、ちゃんとかくれる）。
  //   面は線を軸にしてカメラへ向けるので、どの向きの画でも細い線に見える。ctl.end() で太く光ってはじけて消える（pop：はじけるときに太る割合）
  moonLine(a, col, { w = 0.045, pop = 0.9 } = {}) {
    const g = new THREE.Group(), A = a.clone(), Z = a.clone(); g.position.copy(A);
    const layer = (color, h, op) => {
      const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0.5, 0, 0);
      const ms = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: lineTex(), color, blending: THREE.AdditiveBlending, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ms.userData.h = h; ms.userData.op = op; ms.renderOrder = 12; g.add(ms); return ms;
    };
    const ls = [layer(hdr(col, 1.4), w * 5, 0.7), layer(hdr('#ffffff', 2.2), w, 1)];
    let age = 0, endAt = -1;
    const d = V3(), n = V3(), up = V3(), M = new THREE.Matrix4();
    const face = () => {
      d.subVectors(Z, A); const len = Math.max(d.length(), 0.001);
      if (len > 0.001) d.divideScalar(len); else d.set(1, 0, 0);
      n.subVectors(this.camera.position, A); n.addScaledVector(d, -n.dot(d)).normalize();
      g.quaternion.setFromRotationMatrix(M.makeBasis(d, up.crossVectors(n, d), n));
      g.scale.x = len;
    };
    face();
    for (const ms of ls) ms.scale.y = ms.userData.h;
    const ctl = { a: A, b: Z, to(p) { Z.copy(p); face(); }, end() { if (endAt < 0) endAt = age; } };
    this.fx.add(g, 30, (k, o, dt) => {
      age += dt;
      face();
      let thick = 1 + Math.sin(age * 23) * 0.07, op = 1;
      if (endAt >= 0) {
        const f = Math.min(1, (age - endAt) / 0.32);
        thick = 1 + Math.sin(Math.min(1, f * 2.5) * Math.PI / 2) * pop; op = 1 - f;
        if (f >= 1) { o.visible = false; this.fx.items.find(it => it.obj === o).life = 0; return; }
      }
      for (const ms of ls) { ms.scale.y = ms.userData.h * thick; ms.material.opacity = ms.userData.op * op; }
    });
    return ctl;
  },
  // ---------- 満月の部品 ----------
  // 満月のシェーダーを、戦いのはじめにほかのものとまとめて作らせておく（撃った瞬間に作ると、そこで一度止まる）。見えない小さな板を置いておくだけ
  moonWarm() {
    const g = new THREE.Group(); g.visible = false;
    for (const k of Object.keys(MANGETSU_MATS)) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), mangetsuMat(k, {})));
    this.scene.add(g);
  },
  // 夜空と月：景色をぜんぶおおう一枚の板（m のすぐうしろの深さ）に、星と月と雲を描く。どの戦場でも同じ夜になる。月は at（遠くの一点）の向きに止まっていて、星と雲も月といっしょに動く（カメラを振ると、空ごと流れる）。R は大きさ（画角 37 度のとき、画面の高さの半分が 1）。u.op は濃さ、u.dark は月の光の消えぐあい
  moonSky(at, R, m) {
    const u = { op: { value: 0 }, time: { value: 0 }, dark: { value: 0 }, at: { value: new THREE.Vector2() }, R: { value: R }, tint: GFX.grade.uniforms.tint };
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mangetsuMat('sky', u));
    o.frustumCulled = false; o.renderOrder = SKY_ORDER;
    const v = V3(), f = V3();
    const late = () => {
      const cam = this.camera; cam.updateMatrixWorld(); cam.getWorldDirection(f);
      const d = Math.max(3, v.copy(m.group.position).sub(cam.position).dot(f) + 1.4);
      const hh = d * Math.tan(cam.fov * Math.PI / 360) * 1.02;
      o.position.copy(cam.position).addScaledVector(f, d); o.quaternion.copy(cam.quaternion); o.scale.set(hh * cam.aspect, hh, 1);
      v.copy(at).project(cam); u.at.value.set(v.x * cam.aspect / 1.02, v.y / 1.02); u.R.value = R * Math.tan(18.5 * Math.PI / 180) / Math.tan(cam.fov * Math.PI / 360);
    };
    this.late.add(late);
    this.fx.add(o, 1e6, (k, x, dt) => { u.time.value += dt; });
    return { u, stop: () => { this.late.delete(late); o.visible = false; this.fxKill(o); } };
  },
  // 光の斬撃：c を中心に、x・y の面の上を、角度 from から turn だけふりぬいた三日月。外のふちが白く熱い刃先で、内がわへ金→夜の青とほどける。輪郭線は引かない
  //   W：厚み（半径に対して）・ground：地面の上の輪（草や敵にかくれる。なければ、いつも手前に描く）・ry：たての縮み
  //   もどり値：sweep(k) ふりぬいた割合・span(先, 長さ) 弧の先の角度と長さ・size(半径)・orient(x, y) その面へ向ける回転・fill(秒) 中が光で満ちる・out(秒) ほどけて消える
  moonArc({ c, R, x, y, from, turn, W, ry = 1, ground = false }) {
    // turn が負（時計まわり）のときは、面を裏がえして、シェーダーの中ではいつも同じ向きにふる
    const sg = Math.sign(turn), orient = (a, b) => { const Y = b.clone().multiplyScalar(sg); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, Y, V3().crossVectors(a, Y))); };
    const u = { head: { value: from * sg }, len: { value: 0 }, W: { value: W }, full: { value: 0 }, er: { value: 0 }, op: { value: 1 }, seed: { value: Math.random() * 50 }, tint: GFX.grade.uniforms.tint };
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), mangetsuMat('arc', u));
    o.quaternion.copy(orient(x, y)); o.position.copy(c); o.scale.set(R, R * ry, 1);
    o.material.depthTest = ground; o.renderOrder = ground ? 9 : 12; o.frustumCulled = false;
    this.fx.add(o, 1e6);
    let r = R, dead = false;
    const size = k => o.scale.set(k, k * ry, 1), ctl = {
      o, orient, q: o.quaternion.clone(),
      size: k => { r = k; size(k); },
      sweep: k => { u.head.value = (from + turn * k) * sg; u.len.value = Math.min(6.2831, Math.abs(turn) * k); },
      span: (head, len) => { u.head.value = head; if (!dead) u.len.value = len; },
      fill: d => GFX.tween(d, k => { u.full.value = k; u.W.value = lerp(W, 0.8, k); }, Ease.inOut),
      out: (d = 0.3) => { dead = true; const l = u.len.value; return GFX.tween(d, k => { u.er.value = k; if (!u.full.value) u.len.value = l * (1 - 0.45 * k); size(r * (1 + 0.05 * k)); }, Ease.linear).then(() => { o.visible = false; this.fxKill(o); }); },
    };
    return ctl;
  },
  // 色収差を一瞬かけて、すっと戻す
  aberr(k, dur) {
    const U = GFX.grade.uniforms;
    return GFX.tween(dur, t => { U.aberr.value = k * (1 - t) * (1 - t); }, Ease.linear, true);
  },
  // a から b への向きの、画面の上での角度（斬撃の向きを、世界の線にそろえる）
  screenAngle(a, b) {
    const p = a.clone().project(this.camera), q = b.clone().project(this.camera);
    return Math.atan2(q.y - p.y, (q.x - p.x) * this.camera.aspect);
  },
  // 地面の影だまり（もどり値の位置を動かすと、影がすべっていく）
  shadowPool(at, r, life) {
    const mat = new THREE.MeshBasicMaterial({ color: '#0a0814', transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.03, at.z); m.scale.setScalar(r);
    return this.fx.add(m, life, k => { mat.opacity = 0.75 * Math.min(1, k * 8, (1 - k) * 5); });
  },
  // 三日月の斬撃：カメラに向いた三日月が、ひらきながら消える（angle：三日月のふくらむ向き）
  crescent(p, col, { r = 1.2, angle = 0, life = 0.4 } = {}) {
    const shape = (inner) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, 1, -Math.PI / 2, Math.PI / 2, false);
      s.absellipse(0, 0, inner, 1, Math.PI / 2, -Math.PI / 2, true);
      return new THREE.ShapeGeometry(s, 24);
    };
    const mk = (c, k, inner) => new THREE.Mesh(shape(inner), new THREE.MeshBasicMaterial({ color: hdr(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const g = new THREE.Group(), glow = mk(col, 1.6, 0.35), core = mk('#ffffff', 2.2, 0.78);
    glow.position.x = -0.68; core.position.set(-0.68, 0, 0.01);   // 三日月のまんなかを p に
    g.add(glow, core); g.renderOrder = 12;
    g.position.copy(p);
    return this.fx.add(g, life, k => {
      g.quaternion.copy(this.camera.quaternion); g.rotateZ(angle + k * 0.5);
      g.scale.setScalar(r * (0.55 + Ease.out(k) * 0.6));
      glow.material.opacity = 1 - k * k; core.material.opacity = 1 - k;
    });
  },
  // 裂創のしぶき：赤いしずくが飛んで落ちる
  bleed(p, n = 14) {
    for (let i = 0; i < n; i++) this.p.emit(p, V3((Math.random() - 0.5) * 3, 0.5 + Math.random() * 2, 0.5 + Math.random()), hdr('#e0304a', 1.6), { life: 0.55, size: 0.07, grav: 7, drag: 0.8 });
  },
  // 放物線で飛ぶ魚（ファイアボール）
  flyFish(from, to, dur) {
    const g = new THREE.Group(), mat = toon('#4a7ab8');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat); body.scale.set(0.55, 2.2, 0.9); g.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon('#e8f0f8')); belly.scale.set(0.5, 1.9, 0.8); belly.position.z = 0.03; g.add(belly);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 3), mat); tail.position.y = 0.3; tail.scale.z = 0.3; g.add(tail);
    g.scale.setScalar(2.6);
    this.fx.add(g, dur + 0.3, k => {
      const f = Math.min(1, k * (dur + 0.3) / dur);
      g.position.lerpVectors(from, to, f); g.position.y += Math.sin(f * Math.PI) * 0.8;
      g.rotation.z = f * 9;
      if (f >= 1) g.visible = false;
    });
    return g;
  },
  // 敵の前の立ち位置
  meleeSpot(t, back = 0.7) { return t.home.clone().add(V3(0, 0, t.model.radius + back)); },
  // 敵の手前から、対象の敵たちを映す
  foeCam(ts, lookY = 1.0, speed = 6) {
    const cx = ts.reduce((a, t) => a + t.home.x, 0) / ts.length, z = Math.max(...ts.map(t => t.home.z)), wide = Math.max(...ts.map(t => Math.abs(t.home.x - cx)));
    this.setCam(V3(cx + 1.0, 1.9, z + 4.4 + wide * 0.6), V3(cx, lookY, z - 0.3), { speed });
  },
  closeCam(dest) { this.setCam(V3(dest.x + 3.3, 1.5, dest.z + 2.8), V3(dest.x - 0.4, 0.9, dest.z - 1.4), { speed: 5 }); },
  // 横から：手もとの動き（まくら・こぶし・しっぽ）が見えるように
  //   敵へ向かうと左手が -X 側になるので、左手のもの（まくら・ねこパンチ）が見えるよう、ふつうは左から映す
  //   見る点は立ち位置から敵へ半分（0.75 まで。大きな敵では体の中に入り、カメラが体にめりこむ）
  sideCam(dest, t, side = -1) {
    const d = dest.distanceTo(t.home), mid = dest.clone().lerp(t.home, Math.min(0.5, 0.75 / Math.max(d, 0.01)));
    this.setCam(V3(mid.x + side * 2.3, 1.05, mid.z + 0.9), V3(mid.x, 0.7, mid.z), { speed: 9 });
  },
  // 立ち位置へ跳んでいく（攻撃のあとは attackEnd で戻る）
  async dashTo(e, dest, { pose = POSES.windup, dur = 0.3, hop = 0.35, trail = true } = {}) {
    const m = e.model, from = m.group.position.clone(), col = this.b.abColor(e.u);
    this.face(e, dest);
    this.tweenPose(m, pose, Math.min(0.22, dur));
    await GFX.tween(dur, t => {
      m.group.position.lerpVectors(from, dest, t);
      m.group.position.y = Math.sin(t * Math.PI) * hop;
      if (trail) for (let i = 0; i < 2; i++) this.p.emit(this.hitPoint(e.u), V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), hdr(col, 2.5), { life: 0.4, size: 0.12 });
    }, Ease.inOut);
    if (this.lastAttack && this.lastAttack.src === e.u) this.lastAttack.moved = true;
    else this.partners.add(e);   // 技を撃つ子でなければ、相方として覚えておく（attackEnd で戻る）
  },
  // とことこ歩く（小さく弾みながら）
  async walkTo(e, dest, dur) {
    const m = e.model, from = m.group.position.clone();
    if (from.distanceTo(dest) < 0.05) return;
    this.face(e, dest);
    this.tweenPose(m, POSES.ready, 0.15);
    await GFX.tween(dur, t => {
      m.group.position.lerpVectors(from, dest, t);
      m.group.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * 0.08;
    }, Ease.inOut);
  },
  // ぽよんとつぶれる
  squash(t, amt = 0.25) {
    const g = t.model.group, s0 = squashStart(g);
    GFX.tween(0.4, k => {
      if (t.dying) return;
      const s = Math.sin(k * Math.PI) * amt * (1 - k * 0.5);
      g.scale.set(s0.x * (1 + s * 0.6), s0.y * (1 - s), s0.z * (1 + s * 0.6));
    }, Ease.out).then(() => squashEnd(g, !t.dying));
  },
  // 歌う：体を左右にゆらしながら、dur 秒のあいだに 8 回 fn
  async sing(m, dur, fn) {
    await this.tweenPose(m, POSES.hugPillow, 0.25);
    let i = 0;
    await GFX.tween(dur, (_, p) => {
      m.pose.twist = Math.sin(p * Math.PI * 4) * 0.15;
      m.pose.headY = Math.sin(p * Math.PI * 4) * 0.2;
      const k = Math.floor(p * 8); while (i < k) { fn(i++); }
    }, Ease.linear);
  },
  // ♪・♥ などの一文字の板
  glyph(ch, fill, stroke, size = 0.32) {
    const key = 'glyph' + ch + fill;
    if (!TexCache[key]) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); g.font = '800 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = stroke; g.strokeText(ch, 32, 35, 58); g.fillStyle = fill; g.fillText(ch, 32, 35, 58);
      TexCache[key] = new THREE.CanvasTexture(c);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TexCache[key], transparent: true, depthWrite: false }));
    sp.scale.setScalar(size); sp.renderOrder = 12;
    return sp;
  },
  // 音符がふわふわ飛んでいく
  noteFly(from, to, dur) {
    const n = this.glyph(Math.random() < 0.5 ? '♪' : '♫', pick(['#ffe08a', '#ffb8d8', '#b8e0ff']), '#6a5a8a', 0.42);
    const side = V3((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.4, 0);
    this.fx.add(n, dur, k => {
      n.position.lerpVectors(from, to, Ease.inOut(k)).addScaledVector(side, Math.sin(k * Math.PI));
      n.material.rotation = Math.sin(k * 12) * 0.3;
      n.material.opacity = k > 0.85 ? (1 - k) / 0.15 : 1;
    });
  },
  heart(p) {
    for (let i = 0; i < 3; i++) {
      const s = this.glyph('♥', '#ff8ab8', '#ffffff', 0.26), q = p.clone().add(V3((i - 1) * 0.22, 0, 0));
      GFX.delay(i * 0.1).then(() => this.fx.add(s, 0.9, k => { s.position.copy(q).add(V3(0, k * 0.4, 0)); s.material.opacity = 1 - k * k; s.scale.setScalar(0.26 * Ease.back(Math.min(1, k * 4))); }));
    }
  },
  // 空から落ちる雷
  thunder(t, col, big = 1) {
    const g = t.home.clone().add(V3(0, 0.05, 0)), p = this.hitPoint(t.u);
    const top = V3(g.x + (Math.random() - 0.5) * 1.5, 9, g.z + (Math.random() - 0.5));
    this.fx.bolt(top, g, col, { life: 0.3, segs: 14, jag: 0.35, r: 0.05 * big, k: 6 });
    this.fx.bolt(top, g, '#ffffff', { life: 0.22, segs: 14, jag: 0.3, r: 0.02 * big, k: 6 });
    this.fx.ring(g, col, { r: 1.4 * big, life: 0.4 });
    this.fx.sprite(p, '#ffffff', 2 * big, 0.15, { k: 5 });
    this.p.burst(g, col, 20, { speed: 4, up: 1, life: 0.4, size: 0.08 });
    GFX.flash(col, 0.12, 0.15);
    Sfx.zap();
  },
  // 地面をすべる大きな波（前方の弧）
  //   壁は色を塗り（明るい背景でも見える）、波がしらは光らせる
  waveFx(at, col, { to = 8, dur = 0.55, h = 1.3, arc = 1.6 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true, Math.PI - arc / 2, arc); geo.translate(0, 0.5, 0);
    const w = new THREE.Mesh(geo, mat); w.position.set(at.x, 0, at.z); w.renderOrder = 11;
    const cmat = new THREE.MeshBasicMaterial({ color: hdr(col, 3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const crest = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.12, 48, 1, true, Math.PI - arc / 2, arc), cmat); w.add(crest);
    this.fx.add(w, dur, k => {
      const r = 0.5 + k * to, hh = h * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5 + 0.3) * (1 - k * 0.3);
      w.scale.set(r, hh, r); crest.position.y = 1; crest.scale.y = 1 / Math.max(0.1, hh);
      mat.opacity = 0.55 * (1 - k * k); cmat.opacity = 1 - k * k;
      for (let i = 0; i < 10; i++) { const a = Math.PI + (Math.random() - 0.5) * arc; this.p.emit(V3(at.x + Math.sin(a) * r, hh, at.z + Math.cos(a) * r), V3(0, 2.2, 0), hdr(col, 3), { life: 0.4, size: 0.14 }); }
    });
  },
  // だしの大波：幅 w・高さ H の、前へ巻いた波の壁。at から z1 まで dur 秒ですべり、波の前の z を onZ に知らせる
  //   断面（z・y）を巻いた形に作って横（x）へ押し出し、横にうねらせる。色は根もとが濃いだし、上ほど明るく、波がしらは泡の白
  dashiWave(at, z1, w, H, dur, onZ) {
    const s = new THREE.Shape();
    s.moveTo(0.8, 0);
    s.quadraticCurveTo(0.75, 0.75, 0.15, 1.0);
    s.quadraticCurveTo(-0.45, 1.15, -0.78, 0.72);   // 波がしらが前へ巻き出す
    s.quadraticCurveTo(-0.5, 0.8, -0.34, 0.6);
    s.quadraticCurveTo(-0.1, 0.35, -0.35, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: w, steps: Math.ceil(w * 3), bevelEnabled: false, curveSegments: 10 });
    geo.translate(0, 0, -w / 2); geo.rotateY(-Math.PI / 2);   // 断面の +x が うしろ（+z）、押し出しが横（x）
    const pos = geo.attributes.position, base = pos.array.slice(), n = pos.count, col = new Float32Array(n * 3);
    const deep = new THREE.Color('#a8601c'), light = new THREE.Color('#f2be6a'), foamC = new THREE.Color('#fff6e4'), cc = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], pz = base[i * 3 + 2];   // pz：断面の前後（- が前）
      cc.copy(deep).lerp(light, Math.min(1, y) ** 1.4).multiplyScalar(0.9 + 0.1 * Math.sin(x * 3 + y * 7));   // 水のすじ
      const f = Math.max(y > 0.95 ? (y - 0.95) / 0.12 : 0, pz < -0.5 ? (-0.5 - pz) / 0.22 : 0);   // 泡は頂と、巻いた先だけ
      if (f > 0) cc.lerp(foamC, Math.min(1, f) * 0.9);
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // 光を受ける材質で、巻いた形に陰影をつける（暗くなりすぎないよう、だしの色で少し自ら光らせる）
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#6a3a10'), transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
    const body = new THREE.Mesh(geo, mat); body.renderOrder = 11; body.frustumCulled = false;
    const g = new THREE.Group(); g.add(body); g.position.copy(at);
    const foam = hdr('#fff4e0', 1.6), drop = hdr(DASHI, 2), steam = hdr('#ffffff', 1.1), life = dur + 0.35;
    return new Promise(res => this.fx.add(g, life, (k, o) => {
      const s = k * life, t = Math.min(1, s / dur), up = Ease.out(Math.min(1, t * 2.5)), fall = s > dur ? (s - dur) / 0.35 : 0;
      // 横にうねる（x にそって高さと前後がゆれる）。両端は低く細くしぼる
      for (let i = 0; i < n; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], tp = Math.max(0.08, 1 - Math.abs(2 * x / w) ** 5);
        pos.array[i * 3 + 1] = y * tp * (1 + (Math.sin(x * 1.3 + s * 7) * 0.07 + Math.sin(x * 0.55 - s * 4) * 0.06));
        pos.array[i * 3 + 2] = base[i * 3 + 2] * (0.35 + 0.65 * tp) + Math.sin(x * 0.9 + s * 5) * 0.08 * y;
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
      const z = lerp(at.z, z1, Ease.inOut(t)), top = H * up * (1 - fall * 0.85);
      o.position.z = z;
      o.scale.set(1, Math.max(0.05, top), H * 0.75);
      mat.opacity = 0.75 * (1 - fall);
      if (fall < 1) {
        // 波がしらの泡・しぶき、乗っている削りぶし、湯気
        for (let i = 0; i < 14; i++) this.p.emit(V3(at.x + (Math.random() - 0.5) * w, top * (0.85 + Math.random() * 0.15), z - H * 0.6 * (0.2 + Math.random() * 0.4)), V3((Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 1.2, -1.2 - Math.random()), Math.random() < 0.7 ? foam : drop, { life: 0.5, size: 0.15, grav: 3 });
        for (let i = 0; i < 4; i++) this.p.emit(V3(at.x + (Math.random() - 0.5) * w, 0.1, z - H * 0.75 * 0.3), V3((Math.random() - 0.5) * 1.5, 1 + Math.random(), -2), foam, { life: 0.4, size: 0.13, grav: 4 });
        // 巻いた先から、だしが幕のように流れおちる
        for (let i = 0; i < 10; i++) this.p.emit(V3(at.x + (Math.random() - 0.5) * w * 0.85, top * 0.72, z - H * 0.75 * 0.76), V3(0, -0.3, -0.8), Math.random() < 0.5 ? foam : drop, { life: 0.45, size: 0.12, grav: 7 });
        if (Math.random() < 0.5) this.katsuoFlakes(V3(at.x + (Math.random() - 0.5) * w, top, z), 1, { speed: 1.4, size: 0.22 });
        if (Math.random() < 0.35) this.p.emit(V3(at.x + (Math.random() - 0.5) * w, top, z + 0.3), V3(0, 1.2, 0), steam, { life: 0.9, size: 0.3, drag: 1.2 });
      }
      if (t < 1) onZ(z - H * 0.75 * 0.6);
      else if (!o.userData.done) { o.userData.done = true; onZ(-Infinity); res(); }
    }));
  },
  // 光の壁（かばう構え）
  barrier(at, width, col, H = 1.4) {
    const mat = new THREE.MeshBasicMaterial({ color: hdr(col, 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.Group(); g.position.copy(at);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, H), mat); wall.position.y = H / 2; g.add(wall);
    const lmat = new THREE.MeshBasicMaterial({ color: hdr(col, 2.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    for (const y of [0.02, H * 0.36, H * 0.71, H]) { const l = new THREE.Mesh(new THREE.BoxGeometry(width, 0.02, 0.02), lmat); l.position.y = y; g.add(l); }
    this.fx.add(g, 1.0, k => {
      g.scale.y = Ease.back(Math.min(1, k * 4));
      mat.opacity = 0.22 * (k > 0.6 ? (1 - k) / 0.4 : 1);
      lmat.opacity = k > 0.6 ? (1 - k) / 0.4 : 1;
    });
    for (let i = 0; i < 30; i++) this.p.emit(V3(at.x + (Math.random() - 0.5) * width, Math.random() * H, at.z), V3(0, 1, 0), hdr(col, 2.5), { life: 0.7, size: 0.08 });
  },
  // 影の分身：te のまわりの p にあらわれて斬り、消える
  // びっくり箱：放物線で跳んでいき、敵の前でぽんっと開く
  async jackBox(e, te) {
    const cols = ['#ff6a8a', '#6ad8ff', '#ffd76a', '#8aff8a', '#c8a0ff'];
    const g = new THREE.Group(), body = new THREE.Mesh(new THREEX.RoundedBoxGeometry(0.34, 0.3, 0.34, 3, 0.04), toon(pick(cols)));
    g.scale.setScalar(1.4);
    body.position.y = 0.15; g.add(body);
    const lidP = new THREE.Group(); lidP.position.set(0, 0.3, -0.17); g.add(lidP);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), toon('#ffffff')); lid.position.z = 0.17; lidP.add(lid);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), glowMat('#ffe07a', 2)); head.visible = false; g.add(head);
    const from = e.model.tipPos(), to = te.home.clone().add(V3(0, 0, te.model.radius + 0.25));
    const S = 1.4, T1 = 0.2, T2 = 0.26;
    await new Promise(res => this.fx.add(g, 0.7, (k, o) => {
      const s = k * 0.7;
      if (s < T1) { const f = s / T1; o.position.lerpVectors(from, to, f); o.position.y = lerp(from.y, 0, f) + Math.sin(f * Math.PI) * 1.2; o.rotation.y = f * 6; }
      else if (s < T2) { o.position.copy(to); const f = Math.sin((s - T1) / (T2 - T1) * Math.PI); o.scale.set(S * (1 + f * 0.2), S * (1 - f * 0.25), S * (1 + f * 0.2)); }
      else {
        if (!head.visible) { head.visible = true; o.scale.setScalar(S); Sfx.pop(); this.p.burst(to.clone().add(V3(0, 0.6, 0)), pick(cols), 24, { speed: 3, up: 1.5, life: 0.6, size: 0.08 }); res(); }
        const f = Math.min(1, (s - T2) / 0.12);
        lidP.rotation.x = -f * 2.2; head.position.y = 0.3 + Ease.back(f) * 0.45; o.scale.setScalar(S * (s > 0.55 ? 1 - (s - 0.55) / 0.15 : 1));
      }
    }));
  },
  // ピコピコハンマー：敵の横に大きなハンマーがあらわれ、柄の先を支点に頭の上へ振りおろす
  async toyHammer(t) {
    const L = Math.max(0.9, t.model.radius * 1.6), hr = L * 0.26;
    const pivot = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 8), toon('#6ad8ff')); stick.position.y = L / 2; pivot.add(stick);
    const head = new THREE.Group(); head.position.y = L; pivot.add(head);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, hr * 2.4, 18), toon('#ff6a8a')); body.rotation.z = Math.PI / 2; head.add(body);
    for (const sx of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.05, hr * 1.05, hr * 0.25, 18), toon('#ffd76a')); cap.rotation.z = Math.PI / 2; cap.position.x = sx * hr * 1.2; head.add(cap); }
    const top = t.model.height + hr;
    pivot.position.set(t.home.x + L, top, t.home.z + 0.1);
    let hit = false;
    await new Promise(res => this.fx.add(pivot, 0.8, k => {
      const s = k * 0.8, f = clamp((s - 0.2) / 0.12, 0, 1);
      pivot.scale.setScalar(Ease.back(Math.min(1, s / 0.15)) * (s > 0.65 ? 1 - (s - 0.65) / 0.15 : 1));
      pivot.rotation.z = lerp(0.15, Math.PI / 2, Ease.in(f));
      if (f >= 1 && !hit) { hit = true; Sfx.boing(); this.squash(t, 0.4); this.p.burst(V3(t.home.x, top, t.home.z), '#ffe066', 18, { speed: 3, life: 0.5, size: 0.09 }); res(); }
    }));
  },
  dropFish(t, delay) {
    const g = new THREE.Group(), mat = toon(pick(['#8ab8d8', '#a8c8e0', '#f2a8a0']));
    g.scale.setScalar(1.7);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat); body.scale.set(0.55, 2.2, 0.9); g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 3), mat); tail.position.y = 0.3; tail.scale.z = 0.3; g.add(tail);
    const x = t.home.x + (Math.random() - 0.5) * t.model.radius * 1.6, z = t.home.z + (Math.random() - 0.3) * t.model.radius;
    const spin = (Math.random() - 0.5) * 16;
    GFX.delay(delay).then(() => this.fx.add(g, 0.9, k => {
      const s = k * 0.9;
      if (s < 0.4) { g.position.set(x, 7 - 7 * (s / 0.4) ** 2 + 0.15, z); g.rotation.z = s * spin; }
      else { const f = (s - 0.4) / 0.5; g.position.set(x, 0.2 + Math.sin(Math.min(1, f * 2) * Math.PI) * 0.3, z); g.rotation.z = Math.PI / 2 + Math.sin(f * 30) * 0.3 * (1 - f); g.scale.setScalar(1.7 * (f > 0.7 ? (1 - f) / 0.3 : 1)); }
    }));
  },
  dropPillow(at, y, col, delay) {
    const m = new THREE.Mesh(new THREEX.RoundedBoxGeometry(0.34, 0.24, 0.12, 4, 0.05), toon(col));
    m.rotation.set(0, (Math.random() - 0.5) * 0.4, Math.PI / 2);
    GFX.delay(delay).then(() => this.fx.add(m, 1.5, k => {
      const s = k * 1.5, f = Math.min(1, s / 0.3);
      m.position.set(at.x, y + 0.17 + (1 - f * f) * 4, at.z);
      const b = s > 0.3 && s < 0.45 ? Math.sin((s - 0.3) / 0.15 * Math.PI) * 0.2 : 0;
      m.scale.set(1 + b, 1 - b, 1);
      if (s > 1.2) m.scale.setScalar((1.5 - s) / 0.3);
    }));
  },
  // ---------- マオウの技の部品 ----------
  // 下が濃く、上へ行くほど消える縦のグラデーション（闇の柱）
  fadeUpTex() {
    if (TexCache.fadeUp) return TexCache.fadeUp;
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    return (TexCache.fadeUp = new THREE.CanvasTexture(evenTint(c)));
  },
  // ふんっ：鼻から、小さな白い息が二つ
  huff(e) {
    const m = e.model; m.group.updateMatrixWorld(true);
    for (const sd of [-1, 1]) {
      const p = m.headPivot.localToWorld(V3(sd * 0.05, 0.22, 0.34)), d = m.headPivot.localToWorld(V3(sd * 0.25, 0.12, 0.6)).sub(p);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })); s.renderOrder = 12;
      this.fx.add(s, 0.45, k => { s.position.copy(p).addScaledVector(d, Ease.out(k)); s.scale.setScalar(1 + k * 1.6); s.material.opacity = 1 - k; });
    }
  },
  // くっくっと笑う：肩をゆらす（dur 秒）
  chuckle(e, dur) {
    const m = e.model, y0 = m.group.position.y;
    return GFX.tween(dur, k => { m.group.position.y = y0 + Math.abs(Math.sin(k * Math.PI * 5)) * 0.05 * (1 - k * 0.5); }).then(() => { m.group.position.y = y0; });
  },
  // マオウの目の位置（s：-1 と 1）と、赤い目のぎらり
  maouEye(e, s) { e.model.group.updateMatrixWorld(true); return e.model.headPivot.localToWorld(V3(s * 0.12, 0.3, 0.3)); },
  eyeGlint(e, col = '#ff3a5a') {
    for (const s of [-1, 1]) { const p = this.maouEye(e, s); this.fx.sprite(p, col, 0.4, 0.5, { k: 4, grow: 0.6 }); this.fx.slash(p, col, { cam: this.camera, size: 0.8, angle: 0, sym: true, life: 0.45 }); }
  },
  // 巨大なマオウの影（いあつ）：角・耳・王冠の黒い影に、つりあがった赤い目
  maouShadowTex() {
    if (TexCache.maouShadow) return TexCache.maouShadow;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.shadowColor = 'rgba(160,123,255,0.9)'; g.shadowBlur = 16; g.fillStyle = '#140a1e';
    g.beginPath(); g.moveTo(34, 256); g.quadraticCurveTo(46, 182, 128, 176); g.quadraticCurveTo(210, 182, 222, 256); g.closePath(); g.fill();
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(128 + s * 44, 86); g.quadraticCurveTo(128 + s * 96, 66, 128 + s * 84, 14); g.quadraticCurveTo(128 + s * 74, 56, 128 + s * 30, 72); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(128 + s * 26, 80); g.lineTo(128 + s * 70, 44); g.lineTo(128 + s * 72, 108); g.closePath(); g.fill();
    }
    g.beginPath(); g.ellipse(128, 130, 74, 62, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(102, 80); g.lineTo(96, 46); g.lineTo(113, 60); g.lineTo(128, 38); g.lineTo(143, 60); g.lineTo(160, 46); g.lineTo(154, 80); g.closePath(); g.fill();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,207,74,0.8)'; g.lineWidth = 3; g.stroke();
    for (const s of [-1, 1]) {
      const x = 128 + s * 30, gr = g.createRadialGradient(x, 128, 0, x, 128, 22);
      gr.addColorStop(0, '#fff0f0'); gr.addColorStop(0.35, '#ff3a5a'); gr.addColorStop(1, 'rgba(255,58,90,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, 128, 22, 11, -s * 0.35, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (TexCache.maouShadow = t);
  },
  // のろいの火の玉：その色に光る芯と、まわりのにじみ（size：大きさ）。尾は flameTrail で毎コマ足す
  curseFlame(col, size = 1) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.09 * size, 14, 10), new THREE.MeshBasicMaterial({ color: hdr(col, 1.8) })); core.renderOrder = 12; g.add(core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.setScalar(0.42 * size); glow.renderOrder = 12; g.add(glow);
    return g;
  },
  // 火の玉の尾：上へゆらめいて消える炎の粒と、ときどき白い火の粉
  flameTrail(p, col) {
    for (let i = 0; i < 2; i++) this.p.emit(p.clone().add(V3((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1)), V3((Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4), hdr(col, 2.4), { life: 0.4, size: 0.16, drag: 2 });
    if (Math.random() < 0.3) this.p.emit(p, V3((Math.random() - 0.5) * 1.2, 0.6 + Math.random(), (Math.random() - 0.5) * 1.2), hdr('#ffffff', 2), { life: 0.3, size: 0.06, drag: 2 });
  },
  // のろいの紋（のろい返し）：二重の円に、ルーンと五芒星と目（白で描いて、色はマテリアルでつける）
  curseSigilTex() {
    if (TexCache.curseSigil) return TexCache.curseSigil;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff'; g.lineCap = 'round';
    g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 16; i++) {   // ルーン：短い線を組み合わせた記号
      const a = i / 16 * Math.PI * 2, x = 128 + Math.cos(a) * 108, y = 128 + Math.sin(a) * 108;
      g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.lineWidth = 2.5; g.beginPath();
      g.moveTo(-4, -6); g.lineTo(i % 2 ? 4 : 0, 6); g.moveTo(4, -6); g.lineTo(i % 3 ? -4 : 0, 0); if (i % 4 === 0) { g.moveTo(-5, 0); g.lineTo(5, 0); }
      g.stroke(); g.restore();
    }
    g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 4 / 5, x = 128 + Math.cos(a) * 92, y = 128 + Math.sin(a) * 92; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.lineWidth = 4; g.beginPath(); g.ellipse(128, 128, 26, 14, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (TexCache.curseSigil = t);
  },
  // 闇のもや：やわらかい黒紫のかたまりが、ふわっとふくらんで、のぼりながら消える（光らない）
  miasma(p, n, { size = 0.8, up = 0.8, spread = 0.6, life = 0.8 } = {}) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#1c0a2c', transparent: true, depthWrite: false, rotation: Math.random() * 6 })); m.renderOrder = 10;
      const from = p.clone().add(V3((Math.random() - 0.5) * spread, 0, (Math.random() - 0.5) * spread)), v = V3((Math.random() - 0.5) * spread, up * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * spread);
      const s1 = size * (0.7 + Math.random() * 0.6), L = life * (0.8 + Math.random() * 0.4);
      this.fx.add(m, L, t => { m.position.copy(from).addScaledVector(v, Ease.out(t)); m.scale.setScalar(s1 * (0.4 + 0.8 * Ease.out(t))); m.material.opacity = 0.85 * Math.min(1, t * 5) * (1 - t); });
    }
  },
  // 暗黒ねこ波の大波：幅 w・高さ H の闇の波の壁。まんなか（半幅 hw）が、ねこの頭の形にもりあがって、とがった耳が二つ立つ。
  //   頭の下のほうに、たてに細い赤い目が光る。波は前（-z）へかたむく。ふちは紫に光る。
  //   userData で動かす：rise（立ちあがり 0〜）・lean（前へのかたむき）・eyes（目のひらき）・crouch（ふせる）・drop（くずれる）・fade（うすれる）・gone（消す）
  //   position.z が波の根もとの z。eyePos() で目の位置
  catWave(at, w, H, hw) {
    const NX = 72, NY = 16, n = (NX + 1) * (NY + 1), U = { rise: 0, lean: 0, eyes: 0, crouch: 0, drop: 0, fade: 0 };
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    const deep = new THREE.Color('#140a20'), mid = new THREE.Color('#3a1a5e'), light = new THREE.Color('#8a5ad0'), cc = new THREE.Color();
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const v = j / NY, a = (j * (NX + 1) + i) * 3;
      cc.copy(deep).lerp(mid, Math.min(1, v * 1.6)); if (v > 0.6) cc.lerp(light, ((v - 0.6) / 0.4) ** 1.5);
      cc.multiplyScalar(0.8 + 0.2 * Math.sin((i / NX) * 70 + v * 4) * Math.sin((i / NX) * 23));   // 水のすじ
      col[a] = cc.r; col[a + 1] = cc.g; col[a + 2] = cc.b;
      if (i < NX && j < NY) { const q = j * (NX + 1) + i; idx.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2); }
    }
    const col0 = col.slice();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    // 光を受ける材質で、うねりとかたむきに陰をつける（まっ黒につぶれないよう、紫で少し自ら光らせる）
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#1a0a2a'), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const body = new THREE.Mesh(geo, mat); body.renderOrder = 11; body.frustumCulled = false;
    // 波がしらの光るふち（頭と耳の形をなぞる）
    const rg = new THREE.BufferGeometry(), rpos = new Float32Array((NX + 1) * 2 * 3), ridx = [];
    for (let i = 0; i < NX; i++) ridx.push(i, i + NX + 1, i + 1, i + 1, i + NX + 1, i + NX + 2);
    rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rg.setIndex(ridx);
    const rmat = new THREE.MeshBasicMaterial({ color: hdr('#b088ff', 2.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const rim = new THREE.Mesh(rg, rmat); rim.renderOrder = 12; rim.frustumCulled = false;
    // 目：たてに細い赤い光と、まんなかの白い芯。目じりがつりあがるよう、内がわへかたむける
    const eyes = [-1, 1].map(s => {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ff3a5a', 3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, rotation: s * 0.3 }));
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#fff0f0', 3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, rotation: s * 0.3 }));
      glow.renderOrder = core.renderOrder = 13;
      return { s, glow, core };
    });
    const g = new THREE.Group(); g.add(body, rim); for (const e of eyes) g.add(e.glow, e.core);
    g.position.copy(at); g.userData = U;
    // 頭のてっぺんの高さ（H に掛ける）。ゆるくうねる波に、頭のもりあがりと、とがった耳
    const ex = hw * 0.6, ew = hw * 0.36;
    const prof = (x, s) => {
      const ax = Math.abs(x), taper = Math.max(0.04, 1 - Math.abs(2 * x / w) ** 6), earK = Math.min(1, Math.max(0, (U.rise - 0.45) / 0.45));
      let y = 0.56 + Math.sin(x * 1.6 + s * 6) * 0.05 + Math.sin(x * 0.7 - s * 3) * 0.04;
      if (ax < hw) y += 0.24 * Math.cos(ax / hw * Math.PI / 2) ** 0.8;
      const d = Math.abs(ax - ex) / ew; if (d < 1) y += 0.3 * earK * (1 - d) ** 1.4;
      return y * taper;
    };
    // 前後（z）：上ほど前へかたむき、頭のあたりは少し前へせりだす。ゆるく波打つ
    const zAt = (x, v, s) => {
      const head = Math.max(0, 1 - (Math.abs(x) / (hw * 1.3)) ** 2);
      return -(U.lean * 0.6 + head * 0.15) * H * v * v + Math.sin(x * 1.1 + s * 5) * 0.06 * v;
    };
    const hgt = () => H * U.rise * (1 - U.drop * 0.92) * (1 - U.crouch * 0.12);
    const pt = (x, v, s, out) => { out.set(x, v * prof(x, s) * hgt(), zAt(x, v, s)); return out; };
    g.eyePos = () => (g.updateMatrixWorld(true), eyes).map(e => g.localToWorld(pt(e.s * hw * 0.34, 0.62 / prof(e.s * hw * 0.34, GFX.time), GFX.time, V3()).add(V3(0, 0, -0.12))));
    const tmp = V3();
    return this.fx.add(g, 12, (k, o) => {
      if (U.gone) { o.visible = false; return; }
      const s = GFX.time;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const a = (j * (NX + 1) + i) * 3, x = (i / NX - 0.5) * w, v = j / NY; pt(x, v, s, tmp);
        pos[a] = tmp.x; pos[a + 1] = tmp.y; pos[a + 2] = tmp.z;
        // 下から上へ流れる、うすい光のすじ（水が波がしらへ巻きあがる）
        const f = 1 + 1.1 * Math.max(0, Math.sin((v * 2.2 - s * 1.3 + Math.sin(x * 0.9) * 0.12) * Math.PI * 2)) ** 8 * v;
        col[a] = col0[a] * f; col[a + 1] = col0[a + 1] * f; col[a + 2] = col0[a + 2] * f;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
      for (let r = 0; r < 2; r++) for (let i = 0; i <= NX; i++) {
        const a = (r * (NX + 1) + i) * 3, x = (i / NX - 0.5) * w; pt(x, r ? 1 : 0.9, s, tmp);
        rpos[a] = tmp.x; rpos[a + 1] = tmp.y; rpos[a + 2] = tmp.z - 0.02;
      }
      rg.attributes.position.needsUpdate = true;
      mat.opacity = 0.95 * (1 - U.fade); rmat.opacity = Math.min(1, U.rise * 2) * (1 - U.fade);
      for (const e of eyes) {
        const x = e.s * hw * 0.34, v = 0.62 / prof(x, s); pt(x, v, s, tmp); tmp.z -= 0.12;
        e.glow.position.copy(tmp); e.core.position.copy(tmp);
        const op = Math.max(0, U.eyes);
        e.glow.scale.set(hw * 0.26, Math.max(1e-3, hw * 0.55 * op), 1); e.core.scale.set(hw * 0.07, Math.max(1e-3, hw * 0.4 * op), 1);
        e.glow.material.opacity = e.core.material.opacity = Math.min(1, op) * (1 - U.fade);
      }
      // 波がしらから、紫のしぶき
      if (U.rise > 0.1 && U.fade < 0.6) for (let i = 0; i < 6; i++) {
        const x = (Math.random() - 0.5) * w * 0.9; g.localToWorld(pt(x, 1, s, tmp));
        this.p.emit(tmp.clone(), V3((Math.random() - 0.5) * 0.8, 0.8 + Math.random(), -0.6 - Math.random() * (0.6 + U.lean * 2)), hdr(Math.random() < 0.8 ? '#a07bff' : '#ff3a5a', 2.2), { life: 0.45, size: 0.13, grav: 3 });
      }
    });
  },
  // 地面のひび（r：長さ）。根もとからのびて、しばらくして消える
  groundCracks(at, r) {
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + Math.random() * 0.5, len = r * (0.6 + Math.random() * 0.6);
      const geo = new THREE.PlaneGeometry(1, 0.06); geo.translate(0.5, 0, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#120818', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.set(-Math.PI / 2, 0, a); m.position.set(at.x, 0.035, at.z); m.renderOrder = 10;
      this.fx.add(m, 1.0, k => { m.scale.set(len * Ease.out(Math.min(1, k * 6)), 1 + (1 - k), 1); m.material.opacity = k > 0.6 ? (1 - k) / 0.4 : 1; });
    }
  },
  // 黒い月（滅びの黒月）：まっ黒な玉に、ふちの細い光の輪と、うしろの紅いにじみ（日食の月）。
  //   userData.size で大きさ（R に掛ける）を、userData.gone で消す。position を動かすと、輪とにじみもついてくる
  blackMoonBody(at, R) {
    const g = new THREE.Group(); g.position.copy(at); g.userData.size = 0;
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: '#05030a', fog: false })); core.renderOrder = 12;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ff3a5a', 2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); halo.renderOrder = 11;
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.07, 64), new THREE.MeshBasicMaterial({ color: hdr('#ffd0d8', 2.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); rim.renderOrder = 13;
    g.add(core, halo, rim);
    return this.fx.add(g, 6, (k, o, dt) => {
      const s = Math.max(1e-3, g.userData.size * R), t = GFX.time;
      if (g.userData.gone) { o.visible = false; return; }
      core.scale.setScalar(s);
      halo.scale.setScalar(s * (3.2 + Math.sin(t * 9) * 0.15)); halo.material.opacity = Math.min(1, g.userData.size * 1.5);
      rim.scale.setScalar(s); rim.quaternion.copy(this.camera.quaternion);
    });
  },
  // 闇のドーム：at の地面から、半径 r0 → r1 へ一気にふくらむ黒い半球。すそに紅い光の輪がついて、うすれて消える
  darkDome(at, r0, r1, life) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0c0614', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    dome.position.copy(at); dome.renderOrder = 11;
    const hem = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: hdr('#ff3a5a', 3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    hem.rotation.x = Math.PI / 2; hem.position.set(at.x, at.y + 0.08, at.z); hem.renderOrder = 12;
    const size = k => lerp(r0, r1, Ease.out(Math.min(1, k * 2.2)));
    this.fx.add(hem, life, k => { hem.scale.setScalar(size(k)); hem.material.opacity = 1 - k; });
    return this.fx.add(dome, life, k => {
      const s = size(k);
      dome.scale.set(s, s * 0.8, s);
      dome.material.opacity = 0.9 * (k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65);
    });
  },
});
