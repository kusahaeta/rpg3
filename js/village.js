'use strict';
// ============================================================
//  村と町の家（ZoneKit.villageHouse）：ぽかぽか村・街道の宿場・谷の集落
//   土地ごとの作りは HOUSE_STYLE（o.style）。下の説明は、ぽかぽか村（o.style なし）
//   ・post（街道の宿場）：町家ふう。下見板と白壁、縦にそろった桟瓦、正面いちめんのひさし、格子戸と格子窓、のれん、提灯、屋根の上の煙出し
//   ・valley（谷の集落）：腰まで石積みの壁、急な板石の屋根、妻壁に猫の目の窓
//   ・石積みの土台、むらのある漆喰の壁と木組み、一枚ずつ重ねた丸瓦の屋根（棟が少したわむ）、棟の両はしの猫の耳
//   ・石のアーチの木の扉（下に猫の小さな扉）、猫の耳のついた丸窓（カーテンと花の箱）、妻壁の肉球の窓、煙突、つた、根もとの草
//   ・店は、しまの日よけと、絵の吊り看板（o.icon）。大きな家は屋根窓（o.dormers）、看板のない家は扉の上の小屋根（o.hood）
//  一軒を、材質 4 つ（ざらつき・木・石積み・窓）＋影を落とさない部品の、合わせて 5 回で描く（色と陰は頂点の色）。
//  当たり判定は、幅 w・奥行き d・高さ h の箱だけ（もとの catHouse と同じ）。飾りは壁から 0.3m より先に出さない（頭の上の物は別）。
//  乱数は、場所で決まるもの（posHash）を使う。区画の乱数（K.r）は、もとの catHouse と同じ一回だけ進める（あとに置く小物の位置を変えない）
// ============================================================
const VIL_ROOF = { roofRed: '#d9614b', roofBlue: '#5c86c4', roofGreen: '#74a95a', roofOrange: '#e8984a' };
const VIL_WALL = ['#ffebcf', '#ffe4cb', '#fff0d6', '#ffe9c2'];
// 土地ごとの作り。rh：奥行き D から屋根の高さ、base：石積みの高さ、tile：瓦（A 一枚の形〔横 −0.5〜0.5、棟→軒 0〜1〕・w 幅・row 段の高さ・cr 丸み・nx 横の丸みの陰・align 桟瓦。縦にそろえ、A は使わない）
const HOUSE_STYLE = {
  village: { walls: VIL_WALL, wood: '#c29c80', door: '#dca878', trim: '#cb9c76', stone: '#fff2e0', cap: '#d2bd9c', arch: '#dcc5a0', roofs: VIL_ROOF, rh: D => Math.min(3, D * 0.55), base: 0.5, sway: 0.02, ear: 1,
    tile: { A: [[-0.5, 0], [0.5, 0], [0.5, 0.66], [0.3, 0.92], [0, 1], [-0.3, 0.92], [-0.5, 0.66]], w: 0.5, row: 0.44, cr: 0.05, nx: 0.8 },
    leaf: ['#4f8f3e', '#62a64a', '#78ba56', '#3f7c36'], flowers: [['#ff8fb0', '#ffffff'], ['#ffd24a', '#ffffff'], ['#ff7a5c', '#ffd24a'], ['#c49aff', '#ffffff']], grass: ['#4d8a3a', '#93c95e'] },
  post: { walls: ['#fff8ea', '#fff4e2'], wood: '#b39a84', door: '#d8ac80', trim: '#c8a482', board: '#cdb294', stone: '#f4ece0', cap: '#c9bda8', arch: '#cfc2ac', rh: D => Math.min(2.6, D * 0.44), base: 0.3, sway: 0.006, ear: 0.86,
    roofs: { roofRed: '#b9604c', roofBlue: '#5f7aa6', roofGreen: '#6f9660', roofOrange: '#cb8a4e' },
    tile: { w: 0.36, row: 0.42, cr: 0.09, nx: 1.7, align: true },
    leaf: ['#4f8f3e', '#62a64a', '#78ba56', '#3f7c36'], flowers: [['#ff8fb0', '#ffffff'], ['#ffd24a', '#ffffff']], grass: ['#4d8a3a', '#93c95e'] },
  valley: { walls: ['#d3d0e2', '#cbcce0', '#d8d2e0'], wood: '#8d8292', door: '#a98fa8', trim: '#a596b4', stone: '#c9c4da', cap: '#a9a4bc', arch: '#a8a2ba', rh: D => Math.min(3.7, D * 0.72), base: 1.02, sway: 0.032, ear: 1.05, eyes: true,
    roofs: { roofGray: '#7d7f98', roofPurple: '#7c5fb0' },
    tile: { A: [[-0.5, 0], [0.5, 0], [0.5, 0.9], [0.34, 1], [0, 0.97], [-0.38, 1], [-0.5, 0.88]], w: 0.42, row: 0.4, cr: 0.012, nx: 0.16 },
    leaf: ['#4a6a58', '#5a7a66', '#6a8a72', '#4a5a5c'], flowers: [['#c8a8ff', '#ffffff'], ['#a890f0', '#f0e4ff']], grass: ['#3f4a48', '#6a7a70'] },
};

// ---------------- 絵 ----------------
function villageMats() {
  if (TexCache.village) return TexCache.village;
  const rnd = seeded(4021), canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  // ざらつき（漆喰・瓦・切り石に共通。2m 四方、上下左右でつながる）：こてのむらと、細かいつぶ
  const [gc, g] = canvas(512, 512);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 512, 512);
  const wrap = (x, y, r, fn) => { for (const ox of [0, -512, 512]) for (const oy of [0, -512, 512]) if (x + ox > -r && x + ox < 512 + r && y + oy > -r && y + oy < 512 + r) { g.save(); g.translate(x + ox, y + oy); fn(); g.restore(); } };
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 24 + rnd() * 60, a = rnd() * 3.14, k = 0.35 + rnd() * 0.4, col = rnd() < 0.5 ? '255,255,255' : '176,166,156', al = 0.1 + rnd() * 0.14;
    wrap(x, y, r, () => { g.rotate(a); g.scale(1, k); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${col},${al})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); });
  }
  for (let i = 0; i < 70; i++) {   // こての跡
    const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 44, a = rnd() * 6.28, b = 0.5 + rnd() * 0.8, dk = rnd() < 0.5;
    wrap(x, y, r + 4, () => { g.strokeStyle = dk ? 'rgba(150,138,126,.16)' : 'rgba(255,255,255,.5)'; g.lineWidth = 1 + rnd() * 1.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r, a, a + b); g.stroke(); });
  }
  for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(130,118,106,.13)' : 'rgba(255,255,255,.35)'; g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2); }
  // 石積み（横 2.4m・たて 1.2m で一枚）：角の丸い石を 4 段。石ごとに色が少しちがい、上のふちは明るく、目地は暗い
  const [sc, s] = canvas(1024, 512), cols = ['#b9ae9c', '#a89e90', '#c6bba6', '#9d958a', '#b3a58e', '#aba7a0'];
  s.fillStyle = '#6d6457'; s.fillRect(0, 0, 1024, 512);
  for (let r = 0; r < 4; r++) {
    const ws = []; let sum = 0; while (sum < 1024) { const w = 90 + rnd() * 100; ws.push(w); sum += w; }
    let x = rnd() * 90; const k = 1024 / sum;
    for (const w0 of ws) {
      const w = w0 * k, y = r * 128, col = cols[Math.floor(rnd() * cols.length)], in0 = 4 + rnd() * 4, h = 128 - in0 * 2 - rnd() * 8, rr = 20 + rnd() * 14;
      const dots = Array.from({ length: 26 }, () => [rnd() * w, rnd() * h, 1 + rnd() * 3.5, rnd() < 0.5]);
      for (const ox of [0, -1024]) {
        if (x + ox + w < 0 || x + ox > 1024) continue;
        s.save(); s.translate(x + ox + in0, y + in0); const P = (i, dy = 0) => { s.beginPath(); s.roundRect(i, i + dy, w - in0 * 2 - i * 2, h - i * 2, Math.max(2, rr - i)); };
        P(0); s.fillStyle = col; s.fill(); s.clip();
        const q = s.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,248,232,.5)'); q.addColorStop(0.16, 'rgba(255,248,232,.1)'); q.addColorStop(0.7, 'rgba(50,38,28,0)'); q.addColorStop(1, 'rgba(50,38,28,.42)');
        s.fillStyle = q; s.fillRect(0, 0, w, h);
        for (const [a, b, c, d] of dots) { s.fillStyle = d ? 'rgba(255,250,240,.16)' : 'rgba(70,58,46,.16)'; s.beginPath(); s.ellipse(a, b, c * 1.6, c, 0, 0, 6.3); s.fill(); }
        s.restore();
      }
      x += w;
    }
  }
  // 窓（4 つ並び）：昼の窓・昼の窓と鉢植え・灯りのともる窓・灯りの前の猫の影。両わきに寄せたカーテン
  const [wc, w] = canvas(1024, 256), [ec, e] = canvas(1024, 256); e.fillStyle = '#000'; e.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 4; i++) {
    const lit = i > 1, X = i * 256; w.save(); w.beginPath(); w.rect(X, 0, 256, 256); w.clip(); w.translate(X, 0);
    const q = lit ? w.createRadialGradient(128, 110, 10, 128, 128, 170) : w.createLinearGradient(0, 0, 0, 256);
    if (lit) { q.addColorStop(0, '#ffe9b0'); q.addColorStop(0.5, '#ffc76e'); q.addColorStop(1, '#d9863c'); } else { q.addColorStop(0, '#a9d2e6'); q.addColorStop(0.5, '#5f8fa8'); q.addColorStop(1, '#3d5f74'); }
    w.fillStyle = q; w.fillRect(0, 0, 256, 256);
    if (!lit) { w.fillStyle = 'rgba(255,255,255,.3)'; for (const [a, b] of [[70, 34], [126, 14]]) { w.beginPath(); w.moveTo(a + 70, 0); w.lineTo(a + 70 + b, 0); w.lineTo(a - 60 + b, 256); w.lineTo(a - 60, 256); w.fill(); } }
    if (i === 1) { w.fillStyle = '#b5623e'; w.beginPath(); w.moveTo(98, 176); w.lineTo(158, 176); w.lineTo(150, 236); w.lineTo(106, 236); w.fill(); for (const [a, b, r, c] of [[128, 140, 34, '#4d8a44'], [102, 152, 24, '#5c9c50'], [154, 150, 25, '#6aac58'], [118, 122, 9, '#ff9ab8'], [146, 132, 9, '#ffd6e2'], [104, 144, 8, '#ff9ab8']]) { w.fillStyle = c; w.beginPath(); w.arc(a, b, r, 0, 6.3); w.fill(); } }
    if (i === 3) { w.fillStyle = '#6a3a1c'; w.beginPath(); w.ellipse(150, 232, 40, 66, 0, 0, 6.3); w.fill(); w.beginPath(); w.ellipse(150, 142, 37, 30, 0, 0, 6.3); w.fill(); for (const d of [-1, 1]) { w.beginPath(); w.moveTo(150 + d * 36, 140); w.lineTo(150 + d * 33, 92); w.lineTo(150 + d * 6, 118); w.fill(); } }
    for (const d of [-1, 1]) {   // カーテン：上から左右へしぼる
      w.save(); w.translate(128, 0); w.scale(d, 1);
      w.beginPath(); w.moveTo(20, 0); w.quadraticCurveTo(58, 118, 92, 142); w.quadraticCurveTo(84, 190, 78, 256); w.lineTo(130, 256); w.lineTo(130, 0); w.closePath();
      w.fillStyle = lit ? '#ffdca0' : '#f6efe2'; w.fill(); w.clip();
      w.strokeStyle = lit ? 'rgba(190,104,40,.4)' : 'rgba(120,108,100,.38)'; w.lineWidth = 4; for (let k = 0; k < 5; k++) { w.beginPath(); w.moveTo(38 + k * 20, 0); w.quadraticCurveTo(76 + k * 12, 110, 96 + k * 8, 142); w.quadraticCurveTo(92 + k * 9, 190, 88 + k * 10, 256); w.stroke(); }
      w.fillStyle = '#e8796a'; w.fillRect(84, 134, 50, 13); w.restore();
    }
    w.restore(); e.save(); e.globalAlpha = lit ? 1 : 0.12; e.drawImage(wc, X, 0, 256, 256, X, 0, 256, 256); e.restore();
  }
  // 吊り看板の絵（4 つ並び）：剣・かばん・ベッドと月・魚
  const [ic, k] = canvas(1024, 256);
  for (let i = 0; i < 4; i++) {
    k.save(); k.translate(i * 256 + 128, 128);
    k.fillStyle = '#f7e6c4'; k.fillRect(-128, -128, 256, 256); k.strokeStyle = '#a9743f'; k.lineWidth = 12; k.beginPath(); k.arc(0, 0, 108, 0, 6.3); k.stroke();
    k.lineCap = k.lineJoin = 'round'; k.strokeStyle = '#4a2c18'; k.lineWidth = 7; const fill = c => { k.fillStyle = c; k.fill(); k.stroke(); };
    if (i === 0) { k.rotate(0.7); k.beginPath(); k.moveTo(0, -88); k.lineTo(15, -66); k.lineTo(15, 28); k.lineTo(-15, 28); k.lineTo(-15, -66); k.closePath(); fill('#dfe7ee'); k.beginPath(); k.moveTo(0, -60); k.lineTo(0, 22); k.lineWidth = 4; k.stroke(); k.lineWidth = 7; k.beginPath(); k.roundRect(-36, 28, 72, 15, 7); fill('#e8b848'); k.beginPath(); k.roundRect(-9, 43, 18, 34, 6); fill('#9a5a34'); }
    if (i === 1) { k.beginPath(); k.arc(0, -36, 28, Math.PI, 0); k.lineWidth = 13; k.stroke(); k.lineWidth = 7; k.beginPath(); k.roundRect(-58, -36, 116, 98, 26); fill('#c9793f'); k.beginPath(); k.moveTo(-58, -14); k.quadraticCurveTo(0, 42, 58, -14); k.lineTo(58, -18); k.quadraticCurveTo(54, -36, 32, -36); k.lineTo(-32, -36); k.quadraticCurveTo(-54, -36, -58, -18); k.closePath(); fill('#e09a58'); k.beginPath(); k.arc(0, 16, 11, 0, 6.3); fill('#ffd76a'); }
    if (i === 2) { k.beginPath(); k.arc(26, -42, 30, 0.9, 5.0); k.quadraticCurveTo(14, -36, 45, -18); k.closePath(); fill('#ffd76a'); k.beginPath(); k.roundRect(-74, 8, 148, 36, 10); fill('#e8796a'); k.beginPath(); k.roundRect(-68, -12, 46, 28, 12); fill('#ffffff'); for (const d of [-64, 64]) { k.beginPath(); k.moveTo(d, 44); k.lineTo(d, 62); k.stroke(); } }
    if (i === 3) { k.beginPath(); k.moveTo(38, 0); k.lineTo(80, -32); k.lineTo(74, 0); k.lineTo(80, 32); k.closePath(); fill('#5a9ccf'); k.beginPath(); k.ellipse(-12, 0, 64, 38, 0, 0, 6.3); fill('#7cbce8'); k.beginPath(); k.arc(-44, -9, 6, 0, 6.3); k.fillStyle = '#4a2c18'; k.fill(); k.beginPath(); k.arc(-36, 0, 32, -0.9, 0.9); k.stroke(); }
    k.restore();
  }
  // 面の色で少しだけ自分で光らせる（fill）：日かげになる北向きの壁が、くすんだ灰色に沈まないように
  const std = (map, { fill, ...o }) => {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, metalness: 0, ...o });
    if (fill) { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${fill.toFixed(2)};`); }; m.customProgramCacheKey = () => 'vilFill' + fill; }
    return m;
  };
  const wt = tex(wc), et = tex(ec), M = {
    grain: std(tex(gc), { roughness: 0.9, fill: 0.14 }), stone: std(tex(sc), { roughness: 0.95, fill: 0.14 }), wood: std(ZoneKit.prototype.benchMats().seat.map, { roughness: 0.88 }),
    glass: std(wt, { roughness: 0.35, emissiveMap: et, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.15 }), icon: std(tex(ic), { roughness: 0.85 }),
  };
  M.deco = M.grain;
  return (TexCache.village = M);
}

// ---------------- 一軒の形をためる入れもの ----------------
// 家の中の座標：まん中の床が原点、+Z が玄関、+X が玄関に向かって右
class HouseGeo {
  constructor() { this.bins = {}; this.c = new THREE.Color(); }
  bin(m) { return this.bins[m] || (this.bins[m] = { P: [], N: [], C: [], U: [], I: [] }); }
  vert(b, x, y, z, nx, ny, nz, c, k, u, v) { b.P.push(x, y, z); b.N.push(nx, ny, nz); b.C.push(c.r * k, c.g * k, c.b * k); b.U.push(u, v); return b.P.length / 3 - 1; }
  // 三角形：向きは法線 n に合わせる
  tri(b, i, j, k, nx, ny, nz) {
    const P = b.P, ax = P[j * 3] - P[i * 3], ay = P[j * 3 + 1] - P[i * 3 + 1], az = P[j * 3 + 2] - P[i * 3 + 2], bx = P[k * 3] - P[i * 3], by = P[k * 3 + 1] - P[i * 3 + 1], bz = P[k * 3 + 2] - P[i * 3 + 2];
    if ((ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz < 0) b.I.push(i, k, j); else b.I.push(i, j, k);
  }
  // three の形を、行列 M で置いて足す。shade(x, y, z)：置いたあとの位置で決まる明るさ
  geo(m, g, M, col, shade) {
    const b = this.bin(m), i0 = b.P.length / 3; g.applyMatrix4(M);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = this.c.set(col).clone();
    for (let i = 0; i < p.count; i++) this.vert(b, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), c, shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1, u.getX(i), u.getY(i));
    if (g.index) for (const i of g.index.array) b.I.push(i0 + i); else for (let i = 0; i < p.count; i++) b.I.push(i0 + i);
    g.dispose();
  }
  // 平らな多角形（凸）
  poly(m, pts, n, col, k = 1, uv = null) {
    const b = this.bin(m), c = this.c.set(col).clone(), id = pts.map((p, i) => this.vert(b, p[0], p[1], p[2], n[0], n[1], n[2], c, Array.isArray(k) ? k[i] : k, uv ? uv[i][0] : (p[0] + p[2]) / 2, uv ? uv[i][1] : p[1] / 2));
    for (let i = 1; i + 1 < id.length; i++) this.tri(b, id[0], id[i], id[i + 1], n[0], n[1], n[2]);
  }
  meshes(mats, icon) {
    return Object.entries(this.bins).filter(([, b]) => b.I.length).map(([k, b]) => {
      const g = new THREE.BufferGeometry(), n = b.P.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.U, 2));
      const N = new Int8Array(n * 3), C = new Uint8ClampedArray(n * 3); for (let i = 0; i < n * 3; i++) { N[i] = Math.max(-127, Math.min(127, b.N[i] * 127)); C[i] = b.C[i] * 255; }
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true));
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(b.I) : new Uint16Array(b.I), 1));
      const m = new THREE.Mesh(g, mats[k]); m.castShadow = k !== 'deco' && k !== 'glass'; m.receiveShadow = true;
      if (k === 'deco') m.raycast = () => {};   // 瓦・草・つたは、会話のカメラの当たりを調べない（下の屋根や壁で足りる。一本ずつ調べると重い）
      return m;
    });
  }
}

Object.assign(ZoneKit.prototype, {
  // 家：幅 w（x 方向）・奥行き d（z 方向）・軒の高さ h、face＝玄関の向き（n/s/e/w）
  //   o.roof 屋根の色・sign／sub 看板・icon 吊り看板の絵（0 剣・1 かばん・2 ベッド・3 魚）・awning 日よけの色（村）・noren のれんの色・mill 水車小屋（板ばり）（宿場）・hood 扉の上の小屋根・
  //   dormers 屋根窓の数・lit 窓に灯り（夜の場面では、どの家も）・guests 灯りのともる窓に猫の影（宿屋だけ。ほかの家は、住んでいる子が外にいる場面がある）・smoke 煙・ivy つた（-1 左・1 右）・wood 薪の山（-1 左・1 右）・vane 風見（'cat'・'fish'）
  villageHouse(x, z, w, d, h, face, o = {}) {
    this.r();   // もとの catHouse が、壁の色を選ぶのに一回引いていた
    const ry = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 }[face], side = face === 'e' || face === 'w', W = side ? d : w, D = side ? w : d;
    const G = new HouseGeo(), S = HOUSE_STYLE[o.style || 'village'], WOOD = S.wood, post = o.style === 'post', seed = posHash(x, z), R = seeded(seed), mats = villageMats(), y0 = this.gy(x, z);
    const night = this.v.bg === 'night', lit = o.lit || night, roofC = S.roofs[o.roof] || Object.values(S.roofs)[0], wallC = S.walls[seed % S.walls.length];
    const RH = S.rh(D), RD = D / 2 + 0.7, RL = W + 1.0, BASE = S.base;
    const m4 = (px, py, pz, rx = 0, ryy = 0, rz = 0) => new THREE.Matrix4().compose(V3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ryy, rz, 'YXZ')), V3(1, 1, 1));
    // 壁の面 F：面のまん中の下が原点、+x が面にそって右、+z が外向き
    const faces = { front: m4(0, 0, 0).multiply(m4(0, 0, D / 2)), back: m4(0, 0, 0, 0, Math.PI).multiply(m4(0, 0, D / 2)), right: m4(0, 0, 0, 0, Math.PI / 2).multiply(m4(0, 0, W / 2)), left: m4(0, 0, 0, 0, -Math.PI / 2).multiply(m4(0, 0, W / 2)) };
    const on = (F, ...a) => F.clone().multiply(m4(...a));
    let plankN = seed % 100;
    // 角材：面 F の (u0, v0) から (u1, v1) へ。t 太さ・dep 壁からの出
    const beam = (F, u0, v0, u1, v1, t, dep, col = WOOD, out = 0) => {
      const L = Math.hypot(u1 - u0, v1 - v0), g = this.plankGeo(L, t, dep, plankN++, L);
      G.geo('wood', g, on(F, (u0 + u1) / 2, (v0 + v1) / 2, out + dep / 2 - 0.02, 0, 0, Math.atan2(v1 - v0, u1 - u0)), col);
    };
    const box = (m, bw, bh, bd, M, col, shade) => G.geo(m, new THREE.BoxGeometry(bw, bh, bd), M, col, shade);

    // ---------------- 屋根 ----------------
    // 棟を x の向きにした切妻屋根。L 棟の長さ・rd 棟から軒・rh 高さ。反り（棟の近くは急、軒はゆるやか）と、棟のたわみをつける
    const roof = (M, L, rd, rh, col, op = {}) => {
      const TL = S.tile, SIDES = op.sides || [-1, 1], rowH = op.row || TL.row, tw0 = op.tile || TL.w, sway = op.sway ?? S.sway * L, base = new THREE.Color(col), R3 = new THREE.Matrix3().getNormalMatrix(M), p = V3(), nn = V3();
      const yAt = t => rh * (1 - t) - rh * 0.12 * Math.sin(Math.PI * t) + 0.05 * t ** 5, sag = xx => -sway * (1 - (2 * xx / L) ** 2);
      const nAt = t => { const dy = (yAt(t + 0.01) - yAt(t - 0.01)) / 0.02, l = Math.hypot(dy, rd); return [-dy / l, rd / l]; };   // [軒の向き, 上]
      const put = (b, sd, xx, t, off, nx, c, k, u, v, flat) => {
        const [nz, ny] = nAt(Math.max(0, Math.min(1, t))); p.set(xx, yAt(t) + sag(xx) + ny * off, sd * (rd * t + nz * off)).applyMatrix4(M);
        if (flat) nn.set(flat[0], flat[1], flat[2]); else nn.set(nx, ny, sd * nz); nn.applyMatrix3(R3).normalize();
        return G.vert(b, p.x, p.y, p.z, nn.x, nn.y, nn.z, c, k, u, v);
      };
      const T = (b, i, j, k) => { const N = b.N; G.tri(b, i, j, k, N[i * 3] + N[j * 3] + N[k * 3], N[i * 3 + 1] + N[j * 3 + 1] + N[k * 3 + 1], N[i * 3 + 2] + N[j * 3 + 2] + N[k * 3 + 2]); };
      // 下地の板：表（瓦のすき間から見える濃い色）・裏（軒の裏の板）・軒先の鼻隠し
      const b = G.bin('grain'), dark = base.clone().multiplyScalar(0.42), under = new THREE.Color('#8a6244'), nt = 7, nx = Math.max(2, Math.round(L / 1.6)), TH = op.th ?? 0.14;
      for (const sd of SIDES) {
        for (const [off, c, k] of [[0, dark, 1], [-TH, under, 0.62]]) {
          const id = [];
          for (let j = 0; j <= nt; j++) for (let i = 0; i <= nx; i++) { const xx = -L / 2 + L * i / nx, a = put(b, sd, xx, j / nt, off, 0, c, k, xx / 2, j / 2); if (off) { b.N[a * 3] *= -1; b.N[a * 3 + 1] *= -1; b.N[a * 3 + 2] *= -1; } id.push(a); }
          for (let j = 0; j < nt; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; T(b, id[a], id[a + 1], id[a + nx + 1]); T(b, id[a + 1], id[a + nx + 2], id[a + nx + 1]); }
        }
        const w = G.bin('wood'), wc = new THREE.Color(WOOD);
        for (let i = 0; i < nx; i++) { const x0 = -L / 2 + L * i / nx, x1 = -L / 2 + L * (i + 1) / nx, f = [0, 0, sd], q = [[x0, 0.02, 0.9], [x1, 0.02, 0.9], [x1, -TH - 0.05, 0.6], [x0, -TH - 0.05, 0.6]].map(([xx, off, k], n) => put(w, sd, xx, 1, off, 0, wc, k, xx / 2, n < 2 ? 0.22 : 0.03, f)); T(w, q[0], q[1], q[2]); T(w, q[0], q[2], q[3]); }
        // 丸瓦：軒から棟へ、半分ずつずらして重ねる。一枚ごとに色が少しちがう
        const len = Math.hypot(rd, rh), N = Math.max(2, Math.round(len / rowH)), nC = Math.max(2, Math.round(L / tw0)), tw = L / nC, D2 = G.bin('deco'), c = new THREE.Color(), hsl = {}; base.getHSL(hsl);
        const A = TL.A;
        for (let r = 0; r < N; r++) for (let i = 0, half = r % 2 && !TL.align, n = half ? nC + 1 : nC; i < n; i++) {
          const cx = -L / 2 + (half ? i : i + 0.5) * tw, t1 = (N - r) / N + (r ? 0 : 0.012) + (R() - 0.5) * (TL.align ? 0.006 : 0.02), t0 = Math.max(0, t1 - 1.32 / N), lift = 0.05 + R() * 0.025, q = R();
          c.setHSL(hsl.h + (R() - 0.5) * 0.022, clamp(hsl.s * (0.86 + R() * 0.2), 0, 1), clamp(hsl.l * (q < 0.1 ? 1.14 : q > 0.9 ? 0.82 : 0.93 + R() * 0.13), 0, 0.9));
          if (TL.align) {   // 桟瓦：横に五つの点で丸みをつけた一枚。手前のはしに厚み（軒先は全部、ほかは山の所だけ）
            const X = [-0.5, -0.27, 0, 0.27, 0.5], of = a => 0.012 + lift * 0.7 + TL.cr * (1 - 4 * a * a), row = (t, k, dz) => X.map(a => put(D2, sd, clamp(cx + a * tw, -L / 2, L / 2), t, of(a) - dz, a * TL.nx, c, k * (1 - 0.5 * Math.abs(a)), (cx + a * tw) / 2, t * 2));
            const e0 = row(t0, 0.62, 0.03), e1 = row(t1, 1.16, 0);
            for (let k = 0; k < 4; k++) { T(D2, e0[k], e0[k + 1], e1[k + 1]); T(D2, e0[k], e1[k + 1], e1[k]); }
            for (let k = r ? 1 : 0; k < (r ? 3 : 4); k++) { const q = [[X[k], 1], [X[k + 1], 1], [X[k + 1], 0], [X[k], 0]].map(([a, tp]) => put(D2, sd, clamp(cx + a * tw, -L / 2, L / 2), t1, tp ? of(a) : -0.02, 0, c, tp ? 0.66 : 0.4, 0, 0, [a, -0.2, sd])); T(D2, q[0], q[1], q[2]); T(D2, q[0], q[2], q[3]); }
            continue;
          }
          const up = A.map(([a, bb]) => put(D2, sd, clamp(cx + a * tw * 0.97, -L / 2, L / 2), t0 + (t1 - t0) * bb, 0.012 + (lift + TL.cr * (1 - 4 * a * a)) * bb, a * TL.nx, c, bb < 0.1 ? 0.5 : bb < 0.7 ? 0.94 : 1.1, (cx + a * tw) / 2, (r + bb) * 0.2));
          for (let k = 1; k < 6; k++) T(D2, up[0], up[k], up[k + 1]);
          if (op.lip !== false) for (let k = r ? 3 : 2; k < (r ? 5 : 6); k++) {   // 瓦の厚み（軒先の列のほかは、先のほうだけ）
            const [a0, b0] = A[k], [a1, b1] = A[k + 1], e = [[a0, b0, 1], [a1, b1, 1], [a1, b1, 0], [a0, b0, 0]].map(([a, bb, tp]) => put(D2, sd, clamp(cx + a * tw * 0.97, -L / 2, L / 2), t0 + (t1 - t0) * bb, tp ? 0.012 + (lift + TL.cr * (1 - 4 * a * a)) * bb : -0.02, 0, c, tp ? 0.7 : 0.45, 0, 0, [(a0 + a1) * 0.7, -0.3, sd]));
            T(D2, e[0], e[1], e[2]); T(D2, e[0], e[2], e[3]);
          }
        }
      }
      // 破風板：妻のふちにそって曲がる板
      for (const ex of [-1, 1]) for (const sd of SIDES) {
        const w = G.bin('wood'), wc = new THREE.Color(WOOD), n = 7, bt = op.barge || 0.3, X0 = ex * (L / 2 - 0.02), X1 = ex * (L / 2 + 0.08);
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, u0 = t0 * 1.2, u1 = t1 * 1.2, q = (xx, off, a, bb, f, s) => { const id = [[a, off[0], 0.97], [bb, off[0], 0.97], [bb, off[1], 0.78], [a, off[1], 0.78]].map(([t, of, v]) => put(w, sd, xx, t, of, 0, wc, s, t === a ? u0 : u1, v, f)); T(w, id[0], id[1], id[2]); T(w, id[0], id[2], id[3]); };
          q(X1, [0.1, 0.1 - bt], t0, t1, [ex, 0, 0], 1); q(X0, [-TH, 0.1 - bt], t0, t1, [-ex, 0, 0], 0.6);
          for (const [of, f, s] of [[0.1, [0, 1, sd * 0.5], 1], [0.1 - bt, [0, -1, -sd * 0.5], 0.5]]) { const id = [[X0, t0], [X1, t0], [X1, t1], [X0, t1]].map(([xx, t], i) => put(w, sd, xx, t, of, 0, wc, s, t * 1.2, i % 3 ? 0.9 : 0.8, f)); T(w, id[0], id[1], id[2]); T(w, id[0], id[2], id[3]); }
        }
      }
      // 棟の丸瓦：半円の筒を、少しずつ重ねて並べる
      const nR = Math.max(2, Math.round(L / 0.52)), rr = op.ridge || 0.2, D2 = G.bin('deco'), c = new THREE.Color();
      const RU = op.up || 0;   // 棟を積みあげる高さ
      if (RU) G.geo('grain', new THREE.BoxGeometry(L + 0.06, RU + 0.14, rr * 1.5), M.clone().multiply(m4(0, rh + RU / 2 - 0.02, 0)), base.clone().multiplyScalar(0.62));
      for (let i = 0; i < (op.cap === false ? 0 : nR); i++) {
        c.copy(base).multiplyScalar(0.78 + R() * 0.14); const x0 = -L / 2 + L * i / nR - 0.03, x1 = -L / 2 + L * (i + 1) / nR + 0.05, ring = [];
        for (const [xx, r, k] of [[x0, rr * 0.9, 0.7], [x1, rr * 1.08, 1.1], [x1, rr * 0.7, 0.5]]) for (let j = 0; j <= 6; j++) {
          const a = j / 6 * Math.PI, cs = Math.cos(a), sn = Math.sin(a), end = r < rr * 0.8; p.set(xx, rh + sag(clamp(xx, -L / 2, L / 2)) - 0.03 + RU + sn * r, cs * r * 1.15).applyMatrix4(M); nn.set(end ? 1 : 0, end ? 0 : sn, end ? 0 : cs).applyMatrix3(R3).normalize();
          ring.push(G.vert(D2, p.x, p.y, p.z, nn.x, nn.y, nn.z, c, k, xx / 2, j / 6));
        }
        for (let s = 0; s < 2; s++) for (let j = 0; j < 6; j++) { const a = s * 7 + j; T(D2, ring[a], ring[a + 1], ring[a + 7]); T(D2, ring[a + 1], ring[a + 8], ring[a + 7]); }
      }
      return { y: (t, xx = 0) => yAt(t) + sag(xx) };
    };
    const RF = roof(m4(0, h, 0), RL, RD, RH, roofC, post ? { up: 0.2 } : {}), roofY = (zz, xx = 0) => h + RF.y(Math.abs(zz) / RD, xx);   // 屋根の下地の高さ
    // 棟の両はしの猫の耳：正面から見ると、家ぜんたいが猫の頭に見える
    const ear = (M, s, col) => {
      const shp = k => { const q = new THREE.Shape(); q.moveTo(-0.5 * k, 0); q.quadraticCurveTo(-0.4 * k, 0.62 * k, -0.1 * k, 0.98 * k); q.quadraticCurveTo(0.02 * k, 1.06 * k, 0.12 * k, 0.94 * k); q.quadraticCurveTo(0.42 * k, 0.56 * k, 0.5 * k, 0); q.closePath(); return q; };
      const g = new THREE.ExtrudeGeometry(shp(s), { depth: 0.14 * s, bevelEnabled: true, bevelSize: 0.06 * s, bevelThickness: 0.08 * s, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -0.07 * s);
      G.geo('grain', g, M, col, (a, b) => 0.75 + 0.3 * clamp((b - h - RH) / s, 0, 1));
      for (const sd of [-1, 1]) { const q = new THREE.ShapeGeometry(shp(s * 0.62), 5); G.geo('deco', q, M.clone().multiply(m4(0, 0.13 * s, sd * 0.16 * s, 0, sd > 0 ? 0 : Math.PI)), '#f7b3a6'); }
    };
    const es = (0.72 + W * 0.045) * S.ear;
    for (const s of [-1, 1]) ear(m4(s * (RL / 2 - 0.62 * es), h + RH - 0.06 + (post ? 0.2 : 0), 0, 0, 0, -s * 0.14), es, new THREE.Color(roofC).multiplyScalar(0.92));
    // 軒を支える垂木の先
    for (const F of [faces.front, faces.back]) for (let i = 0, n = Math.round(W / 0.75); i <= n; i++) { const u = -W / 2 + 0.1 + (W - 0.2) * i / n; G.geo('wood', this.plankGeo(0.62, 0.12, 0.12, plankN++, 0.62), on(F, u, roofY(D / 2 + 0.3) - 0.25, 0.28, Math.atan2(roofY(D / 2) - roofY(RD - 0.05), 0.65), Math.PI / 2, 0), WOOD, () => 0.7); }

    // ---------------- 壁 ----------------
    // 一枚の壁（u：面にそって、上の端は屋根の裏まで）。根もとと軒の下を暗くする
    const wall = (F, len, topAt, nu) => {
      const b = G.bin('grain'), c = new THREE.Color(wallC), n = V3(0, 0, 1).transformDirection(F), p = V3(), rows = 5, id = [];
      for (let i = 0; i <= nu; i++) { const u = -len / 2 + len * i / nu, top = topAt(u), ys = [0, 0.9, Math.min(h - 0.75, top - 0.7), top - 0.3, top], ks = [0.74, 0.97, 1, 0.84, 0.62]; for (let j = 0; j < rows; j++) { p.set(u, ys[j], 0).applyMatrix4(F); id.push(G.vert(b, p.x, p.y, p.z, n.x, n.y, n.z, c, ks[j], u / 2 + seed % 7 * 0.13, ys[j] / 2)); } }
      for (let i = 0; i < nu; i++) for (let j = 0; j + 1 < rows; j++) { const a = i * rows + j; G.tri(b, id[a], id[a + 1], id[a + rows], n.x, n.y, n.z); G.tri(b, id[a + 1], id[a + rows + 1], id[a + rows], n.x, n.y, n.z); }
    };
    const eaveY = roofY(D / 2) - 0.14;
    wall(faces.front, W, () => eaveY, 1); wall(faces.back, W, () => eaveY, 1);
    for (const k of ['right', 'left']) wall(faces[k], D, u => roofY(u, W / 2) - 0.12, 10);
    // 土台：石積み（上の角は斜めに落として明るく）
    for (const [F, u0, u1] of [[faces.front, -W / 2, post ? -0.99 : -0.6], [faces.front, post ? 0.99 : 0.6, W / 2], [faces.back, -W / 2, W / 2], [faces.right, -D / 2, D / 2], [faces.left, -D / 2, D / 2]]) {
      const n = V3(0, 0, 1).transformDirection(F), a = Math.abs(u0) < 1 ? u0 : u0 - 0.12, e = Math.abs(u1) < 1 ? u1 : u1 + 0.12, P = (u, v, q) => V3(u, v, q).applyMatrix4(F).toArray(), uo = (seed % 9) * 0.11, U = (u, v) => [u / 2.4 + uo, v / 1.2 + 0.02];
      G.poly('stone', [P(a, -0.2, 0.12), P(e, -0.2, 0.12), P(e, 0.12, 0.12), P(a, 0.12, 0.12)], n.toArray(), S.stone, [0.55, 0.55, 0.9, 0.9], [U(a, -0.2), U(e, -0.2), U(e, 0.12), U(a, 0.12)]);
      G.poly('stone', [P(a, 0.12, 0.12), P(e, 0.12, 0.12), P(e, BASE - 0.06, 0.12), P(a, BASE - 0.06, 0.12)], n.toArray(), S.stone, [0.9, 0.9, 1, 1], [U(a, 0.12), U(e, 0.12), U(e, BASE - 0.06), U(a, BASE - 0.06)]);
      G.poly('grain', [P(a, BASE - 0.06, 0.12), P(e, BASE - 0.06, 0.12), P(u1, BASE, -0.01), P(u0, BASE, -0.01)], [n.x * 0.35, 0.94, n.z * 0.35], S.cap);
    }
    // 木組み：角の柱・土台の上と軒下の横木・曲がった筋かい
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const H = eaveY - BASE + 0.1, g = this.plankGeo(H, 0.3, 0.3, plankN++, H); G.geo('wood', g, m4(sx * (W / 2 - 0.08), BASE + H / 2 - 0.02, sz * (D / 2 - 0.08), 0, 0, Math.PI / 2), WOOD); }
    const brace = (F, u, v, dir, s = 0.95, up = 1) => {   // 柱と横木のすみに、四分円の筋かい
      const q = new THREE.Shape(); q.absarc(0, 0, s, 0, Math.PI / 2, false); q.absarc(0, 0, s - 0.17, Math.PI / 2, 0, true); q.closePath();
      const g = new THREE.ExtrudeGeometry(q, { depth: 0.09, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, a * s / 2, (1.15 + clamp((r - s + 0.17) / 0.17, 0, 1) * 0.7) / 4); }
      // (u, v) は柱と横木の角。四分円の中心は、そこから内がわ・下へ s
      const rot = dir > 0 ? (up > 0 ? Math.PI / 2 : Math.PI) : (up > 0 ? 0 : -Math.PI / 2); G.geo('wood', g, on(F, u + dir * s, v - up * s, -0.02, 0, 0, rot), WOOD);
    };
    const gable = (F, k) => {
      const t = eaveY - 0.12; beam(F, -D / 2 + 0.1, t, D / 2 - 0.1, t, 0.24, 0.13); beam(F, -D / 2 + 0.1, BASE + 0.09, D / 2 - 0.1, BASE + 0.09, 0.18, 0.12);
      const q = Math.min(0.72, D * 0.13); for (const s of [-1, 1]) { beam(F, s * q, t, s * q, roofY(q, W / 2) - 0.2, 0.17, 0.11); const u = s * (D / 2 - 0.45); beam(F, u, t + 0.05, s * (q + 0.05), roofY(q, W / 2) - 0.62, 0.16, 0.09); }
      if (!post) for (const s of [-1, 1]) brace(F, s * (D / 2 - 0.22), t - 0.1, -s, 0.85);
      if (S.eyes) catEyes(F, 0, t + RH * 0.3); else pawWindow(F, 0, t + RH * 0.34);
    };

    // ---------------- 窓 ----------------
    // 丸いガラス：絵の i 番め（0・1 昼、2・3 灯り）
    const disc = (F, u, v, r, i, out = 0.015) => { const g = new THREE.CircleGeometry(r, 22), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.02 + uv.getX(k) * 0.96) / 4, uv.getY(k)); G.geo('glass', g, on(F, u, v, out), '#ffffff', (a, b, c) => 1); };
    const ring = (F, u, v, r, t, dep, col, seg = 20) => {   // 小さな輪は、内がわの面をはぶく
      for (const [g, k] of [[new THREE.RingGeometry(r, r + t, seg).translate(0, 0, dep), 1], [new THREE.CylinderGeometry(r + t, r + t, dep, seg, 1, true).rotateX(Math.PI / 2).translate(0, 0, dep / 2), 0.8], [new THREE.CylinderGeometry(r, r, dep, seg, 1, true).rotateX(Math.PI / 2).translate(0, 0, dep / 2).scale(-1, 1, 1), 0.5]].slice(0, r < 0.1 ? 2 : 3)) {
        const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; if (k === 0.5) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), 0);   // 内がわの面（scale(-1) で裏返してある）
        for (let i = 0; i < uv.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), q = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, a * r / 2, (2.2 + clamp((q - r) / t, 0, 1) * 0.6) / 4); }
        G.geo('wood', g, on(F, u, v, 0), col, () => k);
      }
    };
    const leafCols = S.leaf, fl = S.flowers[seed % S.flowers.length];
    // 葉の茂み：まん中で少し折れた葉を、半径 r の玉の外がわへ n 枚広げる。奥・下ほど暗い
    const ball = (x1, y1, z1, r, col, F) => G.geo('deco', new THREE.SphereGeometry(r, 6, 4), on(F, x1, y1, z1), col);
    const bush = (F, u, v, q, r, n) => {
      const M = on(F, u, v, q), up = V3(0, 1, 0), d = V3(), sd = V3(), e = V3();
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + R(), el = -0.25 + 1.2 * ((i + 0.5) / n) + (R() - 0.5) * 0.3, L = r * (0.95 + R() * 0.5), wd = L * 0.36, k = 0.72 + 0.28 * clamp(Math.sin(el) + 0.4, 0, 1), col = leafCols[Math.floor(R() * 4)];
        d.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); sd.crossVectors(d, up).normalize(); e.crossVectors(sd, d).normalize();
        const P = (t, s, h) => V3().addScaledVector(d, r * 0.25 + t * L).addScaledVector(sd, s * wd).addScaledVector(e, h * L).applyMatrix4(M).toArray(), a0 = P(0, 0, 0), tip = P(1, 0, -0.16);
        for (const s of [-1, 1]) { const nn = V3().copy(e).addScaledVector(sd, s * -0.45).addScaledVector(d, 0.35).normalize().transformDirection(M).toArray(), m = P(0.5, s, 0.14), q3 = [a0, m, tip]; G.poly('deco', q3, nn, col, [0.5 * k, k, 1.1 * k]); G.poly('deco', q3, nn.map(t => -t), col, 0.55 * k); }
      }
    };
    // 小さな花：五枚の花びら（正面を向けた星の形）と、黄色いまん中
    const bloom = (F, u, v, q, s, col) => {
      const M = on(F, u, v, q, -0.5 + R() * 0.3, (R() - 0.5) * 0.9, R() * 3), n = V3(0, 0, 1).transformDirection(M).toArray(), P = (a, r, zz) => V3(Math.cos(a) * r, Math.sin(a) * r, zz).applyMatrix4(M).toArray();
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; G.poly('deco', [P(a, 0, 0), P(a - 0.5, s * 0.75, 0.01), P(a, s, 0.02), P(a + 0.5, s * 0.75, 0.01)], n, col, [0.8, 1, 1, 1]); }
      G.poly('deco', [0, 1, 2, 3, 4].map(i => P(i / 5 * 6.2832, s * 0.3, 0.025)), n, '#ffcf4a');
    };
    const flowerBox = (F, u, v, bw) => {
      const g = this.plankGeo(bw, 0.2, 0.24, plankN++, bw); G.geo('wood', g, on(F, u, v, 0.14), '#d09a6c'); beam(F, u - bw / 2 - 0.03, v + 0.11, u + bw / 2 + 0.03, v + 0.11, 0.05, 0.3, '#e0ac7c');
      const n = Math.round(bw / 0.17); for (let i = 0; i < n; i++) { const a = u - bw / 2 + 0.09 + (bw - 0.18) * i / (n - 1); bush(F, a, v + 0.1, 0.1 + R() * 0.09, 0.14, 6); bloom(F, a + (R() - 0.5) * 0.08, v + 0.25 + R() * 0.08, 0.17 + R() * 0.09, 0.085 + R() * 0.025, fl[R() < 0.65 ? 0 : 1]); }
    };
    // 丸窓：木のわくの上に小さな猫の耳、十字の桟、下に花の箱
    const win = (F, u, v, r, op = {}) => {
      const L = op.lit ?? lit; if (o.mill) F = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.07)); if (post) shoji(F, [[r, u, v]]); else disc(F, u, v, r, L ? (o.guests && R() < 0.35 ? 3 : 2) : (R() < 0.4 ? 1 : 0)); ring(F, u, v, r - 0.02, 0.13, 0.13, S.trim);
      if (op.ears !== false) for (const s of [-1, 1]) { const q = new THREE.Shape(), k = r * 0.46; q.moveTo(-k * 0.5, -k * 0.25); q.lineTo(s * k * 0.12, k * 0.72); q.lineTo(k * 0.5, -k * 0.25); q.closePath(); const g = new THREE.ExtrudeGeometry(q, { depth: 0.1, bevelEnabled: false }), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getY(i), (0.3 + p.getX(i)) / 4 + 0.04); const a = Math.PI / 2 - s * 0.62; G.geo('wood', g, on(F, u + Math.cos(a) * (r + 0.1), v + Math.sin(a) * (r + 0.1), 0, 0, 0, -s * 0.5), S.trim); }
      beam(F, u, v - r, u, v + r, 0.05, 0.07, '#d8a67a', 0.01); beam(F, u - r, v, u + r, v, 0.05, 0.065, '#d8a67a', 0.01);
      if (post) for (const k of [-0.5, 0.5]) { const q = r * 0.86; beam(F, u + k * r, v - q, u + k * r, v + q, 0.025, 0.05, '#d8a67a', 0.01); beam(F, u - q, v + k * r, u + q, v + k * r, 0.025, 0.045, '#d8a67a', 0.01); }
      if (op.box !== false && !post) flowerBox(F, u, v - r - 0.27, r * 2 + 0.24);
    };
    // 妻壁の肉球の窓：大きな丸窓と、小さな丸窓四つ
    const pawWindow = (F, u, v) => { const r = 0.25, i = lit ? 2 : 0; disc(F, u, v, r, i); ring(F, u, v, r, 0.07, 0.1, S.trim, 16); for (const [a, b] of [[-0.4, 0.28], [-0.15, 0.48], [0.15, 0.48], [0.4, 0.28]]) { disc(F, u + a, v + b, 0.085, i); ring(F, u + a, v + b, 0.08, 0.04, 0.08, S.trim, 10); } };

    // 猫の目の窓（谷の集落）：丸窓を二つならべ、まん中に縦に細いひとみの桟
    const catEyes = (F, u, v) => { for (const s of [-1, 1]) { disc(F, u + s * 0.28, v, 0.2, lit ? 2 : 0); ring(F, u + s * 0.28, v, 0.19, 0.07, 0.1, S.trim, 16); beam(F, u + s * 0.28, v - 0.19, u + s * 0.28, v + 0.19, 0.075, 0.07, '#4a4252', 0.01); } };
    // 障子紙：丸 [半径, u, v] か四角 [横, たて, u, v]。灯りのともる家では、紙が光る
    const shoji = (F, list, out = 0.02) => {
      for (const q of list) {
        const g = q.length === 3 ? new THREE.CircleGeometry(q[0], 20) : new THREE.PlaneGeometry(q[0], q[1]), uv = g.attributes.uv, [u, v] = q.slice(-2);
        if (lit) for (let i = 0; i < uv.count; i++) uv.setXY(i, (2.4 + uv.getX(i) * 0.2) / 4, night ? 0.08 + uv.getY(i) * 0.16 : 0.42 + uv.getY(i) * 0.3);   // 夜は、絵のふちに近い濃い灯りの色
        G.geo(lit ? 'glass' : 'grain', g, on(F, u, v, out), lit ? '#fff3da' : '#fbf2e0');
      }
    };
    // 下見板：横の板を下から重ねて張る（下のはしが少し浮く）。topAt：その位置での壁の上のはし（妻壁）、gap [u0, u1, 高さ]：戸口をあける
    const clad = (F, len, v0, v1, topAt, gap) => {
      const n = Math.max(1, Math.round((v1 - v0) / 0.25)), bh = (v1 - v0) / n, P = (u, v, q) => V3(u, v, q).applyMatrix4(F).toArray(), N = (y, q) => V3(0, y, q).normalize().transformDirection(F).toArray();
      for (let k = 0; k < n; k++) {
        const a = v0 + k * bh, b = a + bh; let e = len / 2; while (topAt && e > 0.1 && topAt(e) < b) e -= 0.05; if (e <= 0.1) break;
        for (const [u0, u1] of gap && a < gap[2] ? [[-e, gap[0]], [gap[1], e]] : [[-e, e]]) {
          const q = R(), t = 0.86 + R() * 0.2, m = k % 4, U = [[u0, 0.08], [u1, 0.08], [u1, 0.92], [u0, 0.92]].map(([u, v]) => [u / 2 + q, (m + v) / 4]);
          G.poly('wood', [P(u0, a, 0.085), P(u1, a, 0.085), P(u1, b + 0.01, 0.035), P(u0, b + 0.01, 0.035)], N(0.2, 1), S.board, [t, t, t * 0.72, t * 0.72], U);
          G.poly('wood', [P(u0, a, 0.085), P(u1, a, 0.085), P(u1, a, 0.02), P(u0, a, 0.02)], N(-1, 0.1), S.board, 0.35, U);
        }
      }
    };

    gable(faces.right, 1); gable(faces.left, -1);
    const wy = Math.min(1.72, h - 1.45), wr = 0.47, tb = eaveY - 0.12;
    if (post) postFront.call(this);
    // 正面：扉の両わきの柱、窓
    else {
      const F = faces.front, span = W / 2 - 1.2, n = span > 2.7 ? 2 : 1;
      beam(F, -W / 2 + 0.1, tb, W / 2 - 0.1, tb, 0.24, 0.13);
      for (const s of [-1, 1]) { beam(F, s * (W / 2 - 0.1), BASE + 0.09, s * 0.95, BASE + 0.09, 0.18, 0.12); beam(F, s * 1.08, BASE, s * 1.08, tb, 0.19, 0.11); brace(F, s * (W / 2 - 0.22), tb - 0.1, -s, Math.min(0.85, span * 0.55)); for (let i = 0; i < n; i++) win(F, s * (1.2 + (span - 0.22) * (i + 0.5) / n), wy, wr); }
    }
    // 裏と横：窓は少なめに（花の箱は、横だけ）
    {
      const F = faces.back; beam(F, -W / 2 + 0.1, tb, W / 2 - 0.1, tb, 0.24, 0.13); beam(F, -W / 2 + 0.1, BASE + 0.09, W / 2 - 0.1, BASE + 0.09, 0.18, 0.12);
      if (!post) for (const s of [-1, 1]) brace(F, s * (W / 2 - 0.22), tb - 0.1, -s, 0.85); const n = W > 6.5 ? 3 : 2; for (let i = 0; i < n; i++) { const u = -W / 2 + W * (i + 0.5) / n; win(F, u, wy, wr, { box: false }); if (i) beam(F, u - W / n / 2, BASE, u - W / n / 2, tb, 0.19, 0.11); }
      for (const [k, s] of [['right', 1], ['left', -1]]) { const two = D > 6.5; for (const u of two ? [-D / 4, D / 4] : [0]) win(faces[k], u, wy, wr, { box: o.wood !== s }); if (two) beam(faces[k], 0, BASE, 0, tb, 0.19, 0.11); }
      if (post) {   // 下見板：ふつうは腰の高さまで、水車小屋（o.mill）は上まで
        const top = o.mill ? eaveY : 1.1, side = u => roofY(u, W / 2) - 0.12;
        clad(faces.back, W - 0.2, BASE, top); for (const k of ['right', 'left']) { clad(faces[k], D - 0.2, BASE, o.mill ? h + RH : top, side); if (!o.mill) beam(faces[k], -D / 2 + 0.1, top + 0.04, D / 2 - 0.1, top + 0.04, 0.1, 0.12); }
        if (!o.mill) beam(faces.back, -W / 2 + 0.1, top + 0.04, W / 2 - 0.1, top + 0.04, 0.1, 0.12);
      }
    }

    // ---------------- 扉 ----------------
    if (!post) {
      const F = faces.front, DW = 0.56, DH = 1.22, col = new THREE.Color(S.door), top = u => DH + Math.sqrt(Math.max(0, DW * DW - u * u)), P = (u, v, q) => V3(u, v, q).applyMatrix4(F).toArray(), n = V3(0, 0, 1).transformDirection(F).toArray();
      G.poly('deco', [P(-DW, 0, 0.02), P(DW, 0, 0.02), ...Array.from({ length: 9 }, (_, i) => P(Math.cos(i / 8 * Math.PI) * DW, DH + Math.sin(i / 8 * Math.PI) * DW, 0.02))], n, '#3a2416');
      for (let i = 0; i < 5; i++) {   // たて板 5 枚
        const a = -DW + DW * 2 * i / 5 + 0.008, b = a + DW * 2 / 5 - 0.016, k = 0.9 + R() * 0.16, pl = (plankN++) % 4, off = R(); const pts = [[a, 0.03], [b, 0.03], [b, top(b)], [(a + b) / 2, top((a + b) / 2)], [a, top(a)]];
        G.poly('wood', pts.map(([u, v]) => P(u, v, 0.06)), n, col, k, pts.map(([u, v]) => [off + v / 2, (pl + 0.12 + (u - a) / (b - a) * 0.76) / 4]));
      }
      for (const v of [0.56, 1.1]) { box('deco', 0.82, 0.07, 0.02, on(F, -0.12, v, 0.075), '#3c3a40'); ball(0.3, v, 0.08, 0.05, '#3c3a40', F); }   // 鉄の帯
      disc(F, 0, 1.4, 0.13, lit ? 2 : 0, 0.07); ring(F, 0, 1.4, 0.12, 0.05, 0.11, '#c08a5c', 14);
      G.geo('deco', new THREE.TorusGeometry(0.075, 0.018, 5, 12), on(F, 0.36, 0.86, 0.1), '#e8bc50'); ball(0.36, 0.94, 0.09, 0.035, '#e8bc50', F);
      // 猫の小さな扉：肉球のしるし
      const fp = Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * Math.PI) * 0.19, 0.24 + Math.sin(i / 8 * Math.PI) * 0.19]); G.poly('deco', [[-0.19, 0.05], [0.19, 0.05], ...fp].map(([u, v]) => P(u - 0.14, v + 0.02, 0.072)), n, '#4a2e1c'); G.poly('deco', [[-0.16, 0.07], [0.16, 0.07], ...fp.map(([u, v]) => [u * 0.84, 0.24 + (v - 0.24) * 0.84])].map(([u, v]) => P(u - 0.14, v + 0.02, 0.085)), n, '#efc590');
      for (const [u, v, r] of [[0, 0.2, 0.055], [-0.075, 0.27, 0.025], [-0.026, 0.305, 0.025], [0.026, 0.305, 0.025], [0.075, 0.27, 0.025]]) G.geo('deco', new THREE.CircleGeometry(r, 9), on(F, u - 0.14, v + 0.02, 0.09), '#b06a48');
      // 石のアーチ：わきに三つずつ、上に七つ（まん中の要石は少し大きい）
      const stone = () => new THREE.Color(S.arch).multiplyScalar(0.84 + R() * 0.22), wedge = (p4, dep) => {
        const q = new THREE.Shape(); p4.forEach(([a, b], i) => i ? q.lineTo(a, b) : q.moveTo(a, b)); q.closePath(); G.geo('grain', new THREE.ExtrudeGeometry(q, { depth: dep, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 1 }), F, stone());
      };
      for (const s of [-1, 1]) { let v = 0.02; for (const t of [0.44, 0.36, 0.42]) { const a = s * (DW + 0.03), b = s * (DW + 0.25 + R() * 0.07); wedge([[a, v], [b, v], [b, v + t - 0.05], [a, v + t - 0.05]], 0.11 + R() * 0.03); v += t; } }
      for (let i = 0; i < 7; i++) { const a0 = i / 7 * Math.PI + 0.045, a1 = (i + 1) / 7 * Math.PI - 0.045, r0 = DW + 0.03, r1 = DW + (i === 3 ? 0.36 : 0.27), at = (a, r) => [Math.cos(a) * r, DH + 0.02 + Math.sin(a) * r]; wedge([at(a0, r0), at(a0, r1), at(a1, r1), at(a1, r0)], i === 3 ? 0.17 : 0.12); }
      // 踏み石
      G.geo('grain', new THREE.CylinderGeometry(0.88, 0.94, 0.14, 14, 1, false, -Math.PI / 2, Math.PI), on(F, 0, 0, 0.08), o.style === 'valley' ? S.arch : '#cdb896', (a, b) => b > 0.05 ? 1 : 0.7);
      // 扉のわきの灯り
      box('deco', 0.05, 0.05, 0.24, on(F, 0.97, 2.0, 0.12), '#3c3a40'); box('glass', 0.15, 0.2, 0.15, on(F, 0.97, 1.82, 0.22), '#ffffff'); { const b = G.bins.glass; for (let i = b.U.length / 2 - 24; i < b.U.length / 2; i++) { b.U[i * 2] = 0.62; b.U[i * 2 + 1] = 0.52; } }
      G.geo('deco', new THREE.ConeGeometry(0.16, 0.12, 4).rotateY(Math.PI / 4), on(F, 0.97, 1.98, 0.22), '#3c3a40'); box('deco', 0.17, 0.03, 0.17, on(F, 0.97, 1.71, 0.22), '#3c3a40');
      if (o.hood) { const hy = Math.min(2.14, tb - 0.72); roof(on(F, 0, hy, 0.42, 0, Math.PI / 2), 0.95, 1.05, 0.62, roofC, { tile: 0.3, row: 0.3, sway: 0, ridge: 0.11, barge: 0.18, th: 0.07 }); for (const s of [-1, 1]) { G.geo('wood', this.plankGeo(0.8, 0.1, 0.1, plankN++, 0.8), on(F, s * 0.86, hy - 0.02, 0.4, 0, Math.PI / 2, 0), WOOD); G.geo('wood', this.plankGeo(0.72, 0.09, 0.09, plankN++, 0.72), on(F, s * 0.86, hy - 0.28, 0.27, 0.8, 0, 0).multiply(m4(0, 0, 0, 0, Math.PI / 2, 0)), WOOD); } }
      if (o.awning) awning(F, 2.06, o.awning);
    }
    // 宿場の正面：ひさしの下に、まん中の格子戸と両わきの格子窓。店（o.noren）は、のれんと提灯
    function postFront() {
      const F = faces.front, DW = 0.98, DT = 2.02, pv = o.mill ? 2.56 : 2.68, PW = o.mill ? 2.9 : W - 0.1, P = (u, v, q) => V3(u, v, q).applyMatrix4(F).toArray(), n = V3(0, 0, 1).transformDirection(F).toArray(), bk = n.map(t => -t);
      beam(F, -W / 2 + 0.1, tb, W / 2 - 0.1, tb, 0.24, 0.13);
      for (const s of [-1, 1]) { beam(F, s * (W / 2 - 0.1), BASE + 0.05, s * (DW + 0.1), BASE + 0.05, 0.14, 0.13); beam(F, s * (DW + 0.09), 0, s * (DW + 0.09), tb, 0.2, 0.15); }
      beam(F, -DW - 0.1, DT + 0.07, DW + 0.1, DT + 0.07, 0.16, 0.16); beam(F, -DW, 0.05, DW, 0.05, 0.1, 0.16);
      G.poly('deco', [P(-DW, 0, 0.01), P(DW, 0, 0.01), P(DW, DT, 0.01), P(-DW, DT, 0.01)], n, '#33241c');
      for (const s of [-1, 1]) {   // 引き戸二枚：下は板、上は障子に細い格子（右の戸が手前）
        const q = s > 0 ? 0.06 : 0.03, a = s > 0 ? 0 : -DW, b = a + DW, m = (a + b) / 2;
        shoji(F, [[DW - 0.1, 1.22, m, 1.3]], q); G.geo('wood', this.plankGeo(DW - 0.08, 0.52, 0.03, plankN++, 1), on(F, m, 0.37, q), S.door);
        for (const u of [a + 0.045, b - 0.045]) beam(F, u, 0.1, u, DT, 0.09, 0.06, S.door, q); for (const v of [0.66, 1.3, DT - 0.05]) beam(F, a, v, b, v, 0.07, 0.055, S.door, q);
        for (let i = 1; i < 7; i++) { const u = a + 0.09 + (DW - 0.18) * i / 7; beam(F, u, 0.68, u, DT - 0.06, 0.028, 0.05, S.door, q); }
        G.geo('deco', new THREE.CircleGeometry(0.045, 10), on(F, m + s * -0.34, 0.98, q + 0.062), '#3c3a40');
      }
      G.geo('grain', new THREE.BoxGeometry(2.3, 0.1, 0.62), on(F, 0, 0.03, 0.34), S.arch);   // 踏み石
      // 両わき：店と家は出格子、水車小屋は丸窓。下は腰板
      const wl = W / 2 - DW - 0.5, wm = DW + 0.24 + wl / 2;
      clad(F, W - 0.2, BASE, o.mill ? eaveY : 0.92, null, [-DW - 0.1, DW + 0.1, DT + 0.1]);
      for (const s of [-1, 1]) {
        const c = s * wm; if (o.mill) { win(F, s * (W / 2 - 0.78), wy, 0.36); continue; }
        const lo = 0.98, hi = 1.96; shoji(F, [[wl - 0.06, hi - lo, c, (lo + hi) / 2]], 0.03);
        for (const v of [lo, hi]) beam(F, c - wl / 2 - 0.04, v, c + wl / 2 + 0.04, v, 0.1, 0.2); for (const e of [-1, 1]) beam(F, c + e * wl / 2, lo, c + e * wl / 2, hi, 0.09, 0.19);
        beam(F, c - wl / 2, (lo + hi) / 2, c + wl / 2, (lo + hi) / 2, 0.045, 0.1, S.trim, 0.02); for (let i = 1, k = Math.round(wl / 0.135); i < k; i++) { const u = c - wl / 2 + wl * i / k; beam(F, u, lo, u, hi, 0.045, 0.07, S.trim, 0.09); }
      }
      // ひさし：腕木で支えた、正面いちめんの瓦のひさし
      roof(on(F, 0, pv - 0.42, 0), PW, 0.98, 0.42, roofC, { sides: [1], cap: false, sway: 0, barge: 0.16, th: 0.07, row: 0.34 });
      beam(F, -PW / 2, pv + 0.03, PW / 2, pv + 0.03, 0.13, 0.12);
      for (let i = 0, k = Math.max(2, Math.round(PW / 1.6)); i <= k; i++) { const u = -PW / 2 + 0.18 + (PW - 0.36) * i / k; G.geo('wood', this.plankGeo(0.86, 0.1, 0.09, plankN++, 0.86), on(F, u, pv - 0.5, 0.43, 0, Math.PI / 2), WOOD); }
      if (!o.mill && W > 6.5 && tb > 3.6) for (const s of [-1, 1]) {   // 虫籠窓：ひさしの上の白壁に、縦の細いすき間
        const c = s * (W / 2 - 1.05), v = (pv + 0.12 + tb - 0.12) / 2, hh = Math.min(0.62, tb - pv - 0.5); G.poly('deco', [[c - 0.55, v - hh / 2], [c + 0.55, v - hh / 2], [c + 0.55, v + hh / 2], [c - 0.55, v + hh / 2]].map(([a, b]) => P(a, b, 0.015)), n, lit ? '#e8a95a' : '#4a3a32');
        for (let i = 0; i <= 7; i++) box('grain', 0.075, hh, 0.05, on(F, c - 0.55 + 1.1 * i / 7, v, 0.03), wallC); for (const e of [-1, 1]) box('grain', 1.24, 0.08, 0.07, on(F, c, v + e * (hh / 2 + 0.02), 0.03), wallC);
      }
      if (o.noren) {   // のれん：四枚の布に、白い肉球をそめぬく。すそは少しゆれた形
        beam(F, -DW - 0.05, DT - 0.02, DW + 0.05, DT - 0.02, 0.045, 0.05, '#d8b088', 0.24);
        for (let i = 0; i < 4; i++) {
          const a = -DW + 0.02 + i * DW / 2, b = a + DW / 2 - 0.035, z0 = 0.27, z1 = 0.25 + (i % 2) * 0.05, v1 = 1.47, m = (a + b) / 2, q = [[a, DT - 0.03, z0], [b, DT - 0.03, z0], [b, 1.75, z0 + 0.02], [b, v1, z1 + 0.03], [m, v1 - 0.01, z1], [a, v1, z1 - 0.02], [a, 1.75, z0 - 0.01]].map(t => P(...t));
          G.poly('deco', q, n, o.noren, [0.8, 0.8, 1, 1, 0.9, 1.05, 1]); G.poly('deco', q, bk, o.noren, 0.6);
          G.geo('deco', new THREE.CircleGeometry(0.085, 12), on(F, m, 1.66, 0.3 + (i % 2) * 0.02), '#fff8ec', () => 0.97); for (const [du, dv] of [[-0.1, 0.07], [-0.036, 0.125], [0.036, 0.125], [0.1, 0.07]]) G.geo('deco', new THREE.CircleGeometry(0.03, 8), on(F, m + du, 1.66 + dv, 0.3 + (i % 2) * 0.02), '#fff8ec', () => 0.97);
        }
        for (const s of [-1, 1]) lantern(F, s * (DW + 0.38), 1.9, 0.66);
      } else if (!o.mill) for (let i = 0; i < 5; i++) {   // 民家：ひさしの下に、干し柿のひも
        const u = -W / 2 + 0.55 + i * 0.2, q = 0.72; G.geo('deco', new THREE.BoxGeometry(0.012, 0.56, 0.012), on(F, u, 1.96, q), '#c8b088'); for (let k = 0; k < 4; k++) { ball(u, 1.74 + k * 0.13, q, 0.052, k % 2 ? '#e0762e' : '#d2621f', F); }
      }
    }
    // 提灯：ひさしの先から下げる。紙はいつも灯りの色
    function lantern(F, u, v, q) {
      const g = new THREE.LatheGeometry([[0.075, -0.21], [0.135, -0.16], [0.168, -0.06], [0.168, 0.06], [0.135, 0.16], [0.075, 0.21]].map(a => new THREE.Vector2(...a)), 12), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 2.5 / 4, (night ? 0.1 : 0.36) + (night ? 0.14 : 0.24) * uv.getY(i));
      G.geo('glass', g, on(F, u, v - 0.12, q), '#fff3da'); for (const e of [-1, 1]) G.geo('deco', new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10), on(F, u, v - 0.12 + e * 0.225, q), '#2e2a2c');
      G.geo('deco', new THREE.BoxGeometry(0.015, 0.2, 0.015), on(F, u, v + 0.2, q), '#2e2a2c');
      G.geo('deco', new THREE.CircleGeometry(0.06, 10), on(F, u, v - 0.15, q + 0.172), '#b8442e'); for (const [du, dv] of [[-0.068, 0.05], [-0.024, 0.088], [0.024, 0.088], [0.068, 0.05]]) G.geo('deco', new THREE.CircleGeometry(0.022, 7), on(F, u + du, v - 0.15 + dv, q + 0.172), '#b8442e');
    }
    // しまの日よけ：布を 9 本のしまに分けて、ふちは丸い垂れ
    function awning(F, v, col) {
      const n = 9, AW = 3.1, c2 = '#fff6e6', prof = [[0.02, 0.42], [0.35, 0.34], [0.7, 0.18], [0.98, 0]], P = (u, y, q) => V3(u, v + y, q).applyMatrix4(F).toArray(), N = (y, q) => V3(0, y, q).transformDirection(F).toArray();
      for (let i = 0; i < n; i++) {
        const a = -AW / 2 + AW * i / n, b = a + AW / n, c = i % 2 ? c2 : col, m = (a + b) / 2;
        for (let k = 0; k < 3; k++) { const [q0, y0] = prof[k], [q1, y1] = prof[k + 1], pts = [P(a, y0, q0), P(b, y0, q0), P(b, y1, q1), P(a, y1, q1)]; G.poly('grain', pts, N(0.85, 0.5), c, [0.86, 0.86, 1, 1]); G.poly('deco', pts.map(p => [p[0], p[1] - 0.012, p[2]]), N(-0.85, -0.5), c, 0.62); }
        const arc = [[a, 0], [b, 0], [b, -0.12], [m + (b - m) * 0.7, -0.21], [m, -0.25], [m - (b - m) * 0.7, -0.21], [a, -0.12]].map(([u, y]) => P(u, y, 0.98));
        G.poly('deco', arc, N(0, 1), c, 0.97); G.poly('deco', arc, N(0, -1), c, 0.62);
      }
      for (const s of [-1, 1]) { G.geo('deco', new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6).rotateX(Math.PI / 2), on(F, s * (AW / 2 - 0.08), v - 0.03, 0.5), '#3c3a40'); G.geo('deco', new THREE.CylinderGeometry(0.02, 0.02, 0.75, 6), on(F, s * (AW / 2 - 0.08), v - 0.27, 0.28, 0.85), '#3c3a40'); }
    }
    // 看板：扉の上の壁に、木の台の板と鉄の金具でとめる
    if (o.sign) {
      const pvTop = o.mill ? 2.56 : 2.68, sw = Math.min(o.hood ? 2.9 : post ? 2.5 : 2.7, W - 1.6), sh = sw / 4, v = post ? Math.min(pvTop + sh / 2 + 0.14, tb + 0.06 - sh / 2) : Math.min(o.awning ? 2.92 : 2.62, tb - 0.1 - sh / 2) + (o.hood ? 0.34 : 0), F = faces.front;
      G.geo('wood', this.plankGeo(sw + 0.14, sh + 0.12, 0.1, plankN++, sw), on(F, 0, v, 0.17), '#a87a58'); for (const s of [-1, 1]) box('deco', 0.07, sh + 0.24, 0.2, on(F, s * (sw / 2 - 0.25), v, 0.1), '#3c3a40');
      const p = V3(0, 0, D / 2 + 0.235).applyAxisAngle(V3(0, 1, 0), ry); this.sign(x + p.x, z + p.z, ry, o.sign, o.sub, o.signCol || '#ffd27a', v, sw);
    }
    // 絵の吊り看板：正面のはしの柱から、鉄の腕で道のほうへ出す（頭の上）
    if (o.icon != null) {
      const F = faces.front, u = W / 2 - 0.1, v = Math.min(2.72, tb - 0.35), q = 0.68;
      G.geo('deco', new THREE.CylinderGeometry(0.028, 0.028, 1.0, 6).rotateX(Math.PI / 2), on(F, u, v + 0.42, 0.56), '#3c3a40'); G.geo('deco', new THREE.TorusGeometry(0.17, 0.02, 5, 12, Math.PI), on(F, u, v + 0.25, 0.25, 0, Math.PI / 2, Math.PI / 2), '#3c3a40');
      for (const s of [-1, 1]) { box('deco', 0.02, 0.14, 0.02, on(F, u, v + 0.36, q + s * 0.15), '#3c3a40'); const g = new THREE.CircleGeometry(0.33, 22), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (o.icon + uv.getX(i)) / 4); G.geo('icon', g, on(F, u + s * 0.05, v, q, 0, s * Math.PI / 2), '#ffffff'); }
      ring(on(F, u - 0.055, v, q, 0, Math.PI / 2), 0, 0, 0.32, 0.06, 0.11, '#a87a58', 22); ring(on(F, u + 0.055, v, q, 0, -Math.PI / 2), 0, 0, 0.32, 0.06, 0.02, '#a87a58', 22);
    }

    // ---------------- 屋根の上 ----------------
    for (let i = 0; i < (o.dormers || 0); i++) {   // 屋根窓：小さな切妻と丸窓
      const u = o.dormers === 1 ? 0 : (i ? 1 : -1) * W * 0.25, zf = D / 2 * 0.66, by = roofY(zf, u), hh = 0.98, dw = 0.72, F = m4(u, by, zf), n = [0, 0, 1], P = (a, b, c) => [u + a, by + b, c];
      const dr = 0.66, ty = a => hh + dr * (1 - Math.abs(a) / 0.98) - 0.1;
      G.poly('grain', [P(-dw, -0.25, zf), P(dw, -0.25, zf), P(dw, ty(dw), zf), P(0, ty(0), zf), P(-dw, ty(dw), zf)], n, wallC, [0.8, 0.8, 0.8, 0.9, 0.8]);
      for (const s of [-1, 1]) { G.poly('grain', [P(s * dw, -0.25, zf), P(s * dw, ty(dw), zf), P(s * dw, ty(dw), zf - 1.7), P(s * dw, -0.25, zf - 1.7)], [s, 0, 0], wallC, 0.78); beam(F, s * (dw - 0.06), -0.1, s * (dw - 0.06), ty(dw), 0.15, 0.09); }
      beam(F, -dw, 0.06, dw, 0.06, 0.14, 0.13); win(F, 0, 0.6, 0.34, { box: false, ears: false, lit: true });
      roof(m4(u, by + hh, zf - 0.72, 0, Math.PI / 2), 2.1, 0.98, dr, roofC, { tile: 0.34, row: 0.32, sway: 0, ridge: 0.12, barge: 0.19, th: 0.08 });
    }
    if (post) {
      for (const s of [-1, 1]) {   // 棟のはしの丸い飾り瓦に、肉球
        const M = m4(s * (RL / 2 + 0.06), h + RH + 0.1, 0, 0, s * Math.PI / 2); G.geo('grain', new THREE.CylinderGeometry(0.27, 0.27, 0.12, 14).rotateX(Math.PI / 2), M, new THREE.Color(roofC).multiplyScalar(0.72));
        for (const [a, b, r] of [[0, -0.05, 0.1], [-0.13, 0.05, 0.04], [-0.046, 0.12, 0.04], [0.046, 0.12, 0.04], [0.13, 0.05, 0.04]]) G.geo('deco', new THREE.CircleGeometry(r, 10), M.clone().multiply(m4(a, b, 0.065)), '#f2dfc0');
      }
      if (o.smoke) {   // 煙出し：棟の上の小さな屋根と、格子のすき間
        const cx = -W * 0.22, yb = h + RH - 0.1; box('deco', 1.1, 0.62, 0.62, m4(cx, yb + 0.25, 0), '#33241c');
        for (const s of [-1, 1]) { const F = m4(cx, 0, 0, 0, s > 0 ? 0 : Math.PI).multiply(m4(0, 0, 0.31)); for (let i = 0; i <= 6; i++) beam(F, -0.54 + i * 0.18, yb - 0.3, -0.54 + i * 0.18, yb + 0.56, 0.06, 0.06); beam(F, -0.6, yb + 0.1, 0.6, yb + 0.1, 0.08, 0.08); }
        roof(m4(cx, yb + 0.5, 0), 1.6, 0.72, 0.34, roofC, { tile: 0.27, row: 0.28, sway: 0, ridge: 0.1, barge: 0.13, th: 0.06 });
        const p = V3(cx, 0, 0).applyAxisAngle(V3(0, 1, 0), ry); this.smoke(x + p.x, yb + 0.95, z + p.z, '#e8e0d8', 2);
      }
    } else {   // 煙突：石積みの筒に、笠石と素焼きの口
      const cx = -W * 0.25, cz = -D * 0.13, yb = roofY(cz) - 0.5, yt = h + RH + 0.62, H = yt - yb, s = 0.74;
      for (let k = 0; k < 4; k++) { const F = m4(cx, 0, cz, 0, k * Math.PI / 2).multiply(m4(0, 0, s / 2)), P = (u, v) => V3(u, v, 0).applyMatrix4(F).toArray(); G.poly('stone', [P(-s / 2, yb), P(s / 2, yb), P(s / 2, yt), P(-s / 2, yt)], V3(0, 0, 1).transformDirection(F).toArray(), '#f0dcc6', [0.7, 0.7, 1, 1], [[k * 0.31, 0], [k * 0.31 + s / 2.4, 0], [k * 0.31 + s / 2.4, H / 1.2], [k * 0.31, H / 1.2]]); }
      box('grain', s + 0.2, 0.13, s + 0.2, m4(cx, yt + 0.05, cz), '#c4b79f'); box('grain', s + 0.08, 0.1, s + 0.08, m4(cx, yt - 0.07, cz), '#a89c88');
      G.geo('grain', new THREE.CylinderGeometry(0.19, 0.23, 0.36, 12, 1, true), m4(cx, yt + 0.28, cz), '#c9714e'); G.geo('grain', new THREE.CylinderGeometry(0.235, 0.235, 0.09, 12), m4(cx, yt + 0.44, cz), '#b8603f'); G.geo('deco', new THREE.CircleGeometry(0.16, 12).rotateX(-Math.PI / 2), m4(cx, yt + 0.49, cz), '#2a1c16');
      if (o.smoke) { const p = V3(cx, 0, cz).applyAxisAngle(V3(0, 1, 0), ry); this.smoke(x + p.x, yt + 0.6, z + p.z, '#e8e0d8', 2); }
    }
    if (o.vane) {   // 風見：鉄の棒の先に、猫か魚のうす板
      const vy = h + RH + RF.y(0) - RH, M = m4(W * 0.14, vy, 0), dk = '#4a464c', q = new THREE.Shape(), E = (g, MM) => G.geo('grain', g, M.clone().multiply(MM), dk);
      E(new THREE.CylinderGeometry(0.025, 0.035, 1.2, 6), m4(0, 0.6, 0)); E(new THREE.SphereGeometry(0.07, 8, 6), m4(0, 0.62, 0)); E(new THREE.BoxGeometry(0.9, 0.035, 0.035), m4(0, 1.0, 0)); E(new THREE.ConeGeometry(0.08, 0.2, 4).rotateZ(-Math.PI / 2), m4(0.52, 1.0, 0)); E(new THREE.BoxGeometry(0.2, 0.18, 0.025), m4(-0.45, 1.0, 0));
      if (o.vane === 'fish') { q.moveTo(0.36, 0); q.quadraticCurveTo(0.1, 0.26, -0.18, 0.05); q.lineTo(-0.4, 0.19); q.lineTo(-0.33, 0); q.lineTo(-0.4, -0.19); q.lineTo(-0.18, -0.05); q.quadraticCurveTo(0.1, -0.26, 0.36, 0); }
      else { q.moveTo(-0.2, -0.16); q.quadraticCurveTo(-0.24, 0.12, 0.0, 0.16); q.lineTo(0.08, 0.2); q.lineTo(0.08, 0.42); q.lineTo(0.17, 0.34); q.lineTo(0.27, 0.34); q.lineTo(0.35, 0.42); q.lineTo(0.35, 0.2); q.quadraticCurveTo(0.34, 0.09, 0.22, 0.07); q.lineTo(0.22, -0.16); q.lineTo(-0.16, -0.16); q.quadraticCurveTo(-0.46, -0.14, -0.42, 0.16); q.lineTo(-0.48, 0.16); q.quadraticCurveTo(-0.52, -0.2, -0.2, -0.16); }
      E(new THREE.ExtrudeGeometry(q, { depth: 0.03, bevelEnabled: false, curveSegments: 5 }), m4(0, o.vane === 'fish' ? 1.27 : 1.18, -0.015));
    }

    // ---------------- 根もと ----------------
    // つた：角の柱のわきから、枝分かれしながらのぼる。葉はまん中で少し折れた小さな板
    if (o.ivy) {
      const F = faces[o.ivy > 0 ? 'right' : 'left'], s = o.ivy, n = V3(0, 0, 1).transformDirection(F), ax = V3(1, 0, 0).transformDirection(F);
      // 葉は先を下へ向けて、上の葉が下の葉に少しかぶさる。根もとの側ほど濃い
      const leaf = (u, v) => {
        const a = Math.PI + (R() - 0.5) * 1.5, r = 0.095 + R() * 0.055, q = 0.04 + R() * 0.09, c = leafCols[Math.floor(R() * 4)], cs = Math.cos(a), sn = Math.sin(a), k0 = 0.78 + R() * 0.24;
        const P = (x1, y1, z1) => V3(u + x1 * cs - y1 * sn, v + x1 * sn + y1 * cs, q + z1).applyMatrix4(F).toArray(), t = P(0, r * 1.15, 0.05), b = P(0, -r * 0.7, 0);
        for (const e of [-1, 1]) { const k = e * cs * 0.5; G.poly('deco', [b, P(e * 0.62 * r, -0.72 * r, 0.03), P(e * 0.95 * r, 0.05 * r, 0.03), t], [n.x + ax.x * k, 0.4, n.z + ax.z * k], c, [0.62 * k0, 0.85 * k0, k0, 1.08 * k0]); }
      };
      for (let k = 0; k < 6; k++) {   // 正面の側の角に寄せる。角から離れるほど低い
        let u = -s * (D / 2 - 0.2 - k * 0.26), v = 0, a = Math.PI / 2; const top = (tb - 0.1) * (1 - k * 0.13) - R() * 0.4;
        while (v < top) {
          const u1 = clamp(u + Math.cos(a) * 0.17, -D / 2 + 0.06, D / 2 - 0.06), v1 = v + Math.sin(a) * 0.17, wd = 0.2 + 0.28 * (1 - v / top);
          G.geo('deco', new THREE.PlaneGeometry(0.2, 0.035), on(F, (u + u1) / 2, (v + v1) / 2, 0.03, 0, 0, a), '#7a5a3c');
          for (let j = 0; j < 5; j++) leaf(clamp(u + (R() - 0.5) * wd * 1.5, -D / 2 - 0.05, D / 2 + 0.05), v + 0.05 + R() * 0.2); u = u1; v = v1; a = clamp(a + (R() - 0.5) * 0.7, 1.1, 2.04);
        }
      }
    }
    // 薪の山：横の壁ぎわに、切り口をこちらへ向けて積む
    if (o.wood) {
      const F = faces[o.wood > 0 ? 'right' : 'left'];
      for (let r = 0; r < 4; r++) for (let i = 0; i < 8 - r; i++) { const q = 0.095 + R() * 0.02, u = -0.8 + r * 0.11 + i * 0.22 + (R() - 0.5) * 0.02, v = 0.12 + r * 0.19, L = 0.24 + R() * 0.06, M = on(F, u, v, 0.1 + L / 2, 0, 0, R() * 3); G.geo('grain', new THREE.CylinderGeometry(q, q, L, 8, 1, true).rotateX(Math.PI / 2), M, '#7d5838'); G.geo('deco', new THREE.CircleGeometry(q, 8), M.clone().multiply(m4(0, 0, L / 2)), R() < 0.5 ? '#e2b882' : '#d6a870'); G.geo('deco', new THREE.RingGeometry(q * 0.45, q * 0.56, 8), M.clone().multiply(m4(0, 0, L / 2 + 0.004)), '#b98850'); }
    }
    // 扉のわきの鉢植え（壁ぎわ）
    for (const s of o.pots === false ? [] : [-1]) {
      const F = faces.front, q = s * (post ? 1.42 : 1.2); G.geo('grain', new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.18, 0.24], [0.21, 0.25], [0.21, 0.31], [0.17, 0.31], [0.15, 0.27], [0, 0.27]].map(a => new THREE.Vector2(...a)), 12), on(F, q, 0, 0.32), '#cf7a54');
      for (let i = 0; i < 4; i++) bush(F, q + (R() - 0.5) * 0.18, 0.32 + i * 0.05, 0.32 + (R() - 0.5) * 0.16, 0.2, 8); for (let i = 0; i < 6; i++) bloom(F, q + (R() - 0.5) * 0.34, 0.46 + R() * 0.18, 0.42 + R() * 0.1, 0.08, fl[i % 2]);
    }
    // 壁ぎわの草：土台と地面の境目をかくす（扉の前はあける）
    for (const [k, len] of [['front', W], ['back', W], ['right', D], ['left', D]]) {
      const F = faces[k], b = G.bin('deco'), c0 = new THREE.Color(S.grass[0]), c1 = new THREE.Color(S.grass[1]), p = V3();
      for (let u = -len / 2 - 0.1; u < len / 2 + 0.1; u += 0.2 + R() * 0.34) {
        if (k === 'front' && Math.abs(u) < (post ? 1.25 : 1.0)) continue;
        for (let j = 0; j < 4; j++) { const a = u + (R() - 0.5) * 0.2, q = 0.14 + R() * 0.12, H = 0.13 + R() * 0.17, e = (R() - 0.5) * 0.16, id = [[a - 0.022, 0, q, c0], [a + 0.022, 0, q, c0], [a + e, H, q + 0.07 * R(), c1]].map(([x1, y1, z1, c]) => { p.set(x1, y1, z1).applyMatrix4(F); return G.vert(b, p.x, p.y, p.z, 0, 1, 0, c, 1, 0, 0); }); b.I.push(id[0], id[1], id[2], id[0], id[2], id[1]); }
      }
    }

    const grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = ry; for (const m of G.meshes(mats)) grp.add(m); this.scene.add(grp);
    this.boxCol(x, z, w, d, h);
    this.reserve(x, z, Math.max(w, d) / 2 + 1);
    return grp;
  },
  // 積んだ薪：切り口を ±x に向けて（x, z）に置く。板の片流れの屋根つき（街道の宿場の民家のわき）
  woodStack(x, z, w = 0.9, d = 2.2, h = 1.0) {
    const mats = villageMats(), G = new HouseGeo(), R = seeded(posHash(x, z)), M4 = (px, py, pz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1));
    const n = Math.floor((d - 0.2) / 0.21), top = h - 0.12;
    for (let r = 0; 0.11 + r * 0.185 < top; r++) for (let i = 0; i < n - (r % 2); i++) {
      const q = 0.095 + R() * 0.014, L = w - 0.06 + R() * 0.08, M = M4((R() - 0.5) * 0.04, 0.11 + r * 0.185, (i - (n - 1 - (r % 2)) / 2) * 0.21, R() * 3, 0, 0);
      G.geo('grain', new THREE.CylinderGeometry(q, q, L, 8, 1, true).rotateZ(Math.PI / 2), M, '#7d5838');
      for (const s of [-1, 1]) { const E = M.clone().multiply(M4(s * L / 2, 0, 0, 0, s * Math.PI / 2, 0)); G.geo('deco', new THREE.CircleGeometry(q, 8), E, R() < 0.5 ? '#e2b882' : '#d6a870'); G.geo('deco', new THREE.RingGeometry(q * 0.45, q * 0.56, 8), E.multiply(M4(0, 0, 0.004)), '#b98850'); }
    }
    const S = HOUSE_STYLE.post; for (const a of [-1, 1]) for (const b of [-1, 1]) G.geo('grain', new THREE.BoxGeometry(0.08, h + 0.3, 0.08), M4(a * (w / 2 - 0.1), (h + 0.3) / 2 + a * 0.07, b * (d / 2 - 0.04)), '#8a6848');
    for (let i = 0; i < 4; i++) G.geo('wood', this.plankGeo(d + 0.24, 0.33, 0.04, i, 1), M4((i - 1.5) * 0.29, h + 0.33 + (i - 1.5) * 0.06, 0, -Math.PI / 2, 0, 0).multiply(M4(0, 0, 0, 0, 0, Math.PI / 2)), S.board);
    const grp = new THREE.Group(); grp.position.set(x, this.gy(x, z), z); for (const m of G.meshes(mats)) grp.add(m); this.scene.add(grp); this.boxCol(x, z, w, d, h); return grp;
  },
});
