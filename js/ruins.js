// ============================================================
//  古代遺跡（第五章の 5 区画）の見た目（ARCH_STYLES の masonry）
//   ・切り石の壁・石畳・石肌は、明るさだけの絵（ruinTex）を、区画の座標から貼る（UV はいらない）。色は材質でつける
//   ・区画ごとの「光と影の地図」（buildRuin の map）：屋内は火・水晶・日ざしの色と壁ぎわの陰、屋外は草の濃さと木陰。点光源は増やさない
//   ・柱・像・台などは、材質ごと・24m 四方ごとに一つの形にまとめて描く（ruinPut → ruinFinish）
//  道の形・当たり判定は地図のまま。乱数は、区画の乱数（K.r）を使わず、位置で決まるもの（ruinHash）を使う。
//  もとの部品が区画の乱数を使っていた所は、同じ回数だけ進める（あとに置く物・敵の位置を変えない）
// ============================================================
const RUIN_COL = { stone: '#cdbf9c', pale: '#e2d6b4', dark: '#9c9078', shade: '#6f6758', bronze: '#6a8a74', gold: '#d8b25a', teal: '#8affe0', amber: '#ffc86a', sun: '#fff0c4' };
const ruinHash = (x, z, k = 0) => (posHash(x * 1.31 + k * 1.37, z * 1.17 - k * 2.11) % 10007) / 10007;
const ruinSS = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// ---------------- 絵 ----------------
// R：明るさ（128 が 1 倍）、G：石の高さ（目地 0〜石の上 255。草・土は低い所からかぶさる）、B：色のちがい。8m 四方で一枚、上下左右でつながる
function ruinTex(kind) {
  const key = 'ruin_' + kind; if (TexCache[key]) return TexCache[key];
  const S = 1024, M = S / 8, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), rnd = seeded(kind === 'flag' ? 311 : 173), flag = kind === 'flag';
  g.fillStyle = 'rgb(52,0,128)'; g.fillRect(0, 0, S, S);
  const wrap = (x, y, w, h, fn) => { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) if (x + ox < S + 8 && x + ox + w > -8 && y + oy < S + 8 && y + oy + h > -8) { g.save(); g.translate(x + ox, y + oy); fn(); g.restore(); } };
  // 石を一つ：角の欠けた四角。目地の側から、暗いふち → 明るい上のふち → 面
  const slab = (x, y, w, h) => {
    const L = 112 + rnd() * 34, B = Math.round(70 + rnd() * 116), seed = Math.floor(rnd() * 1e6), jit = flag ? 5 : 4;
    const poly = (inset, sd) => {
      const q = seeded(sd), P = [], n = 3;
      const cut = [0, 1, 2, 3].map(() => (q() < 0.18 ? 8 + q() * 14 : 2 + q() * 5));
      const side = (ax, ay, bx, by, nx, ny) => { for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? q() * jit : q() * 2; P.push([ax + (bx - ax) * t + nx * (j + inset), ay + (by - ay) * t + ny * (j + inset)]); } };
      side(cut[0], 0, w - cut[1], 0, 0, 1); side(w, cut[1], w, h - cut[2], -1, 0); side(w - cut[2], h, cut[3], h, 0, -1); side(0, h - cut[3], 0, cut[0], 1, 0);
      return P;
    };
    const path = P => { g.beginPath(); P.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); };
    const crack = rnd() < (flag ? 0.4 : 0.22) ? (() => { let a = rnd() * w, b = rnd() < 0.5 ? 0 : h, an = b ? -1.57 : 1.57; const p = [[a, b]]; for (let i = 0; i < 5 + rnd() * 4; i++) { an += (rnd() - 0.5) * 1.3; a += Math.cos(an) * 16; b += Math.sin(an) * 16; p.push([a, b]); if (rnd() < 0.25) break; } return p; })() : null;
    const marks = Array.from({ length: 7 }, () => [rnd() * w, rnd() * h, 6 + rnd() * 26, rnd() < 0.5 ? -1 : 1, rnd() * 3]), dots = Array.from({ length: Math.round(w * h / 420) }, () => [rnd() * w, rnd() * h, 0.6 + rnd() * rnd() * 2, rnd() < 0.62 ? -1 : 1]);
    const rgb = (l, h2) => `rgb(${Math.round(clamp(l, 0, 255))},${h2},${B})`;
    wrap(x, y, w, h, () => {
      path(poly(0, seed)); g.fillStyle = rgb(L - 34, 70); g.fill();
      path(poly(2, seed)); g.fillStyle = rgb(L + 26, 130); g.fill();
      g.save(); g.translate(1.5, 2.5); path(poly(4, seed)); g.fillStyle = rgb(L - 14, 190); g.fill(); g.restore();
      path(poly(5, seed)); g.fillStyle = rgb(L, 255); g.fill(); g.save(); g.clip();
      // うすいむら・のみの跡
      for (const [a, b, r, s, ro] of marks) { g.fillStyle = s < 0 ? `rgba(${L - 26},255,${B - 18},.32)` : `rgba(${L + 22},255,${B + 14},.3)`; g.beginPath(); g.ellipse(a, b, r, r * 0.55, ro, 0, 6.3); g.fill(); }
      for (const s of [-1, 1]) { g.fillStyle = s < 0 ? rgb(L - 34, 225) : rgb(L + 22, 255); g.beginPath(); for (const [a, b, r, q] of dots) if (q === s) { g.moveTo(a + r, b); g.arc(a, b, r, 0, 6.3); } g.fill(); }
      if (crack) for (const [d, col, lw] of [[1.6, rgb(L + 24, 240), 2], [0, rgb(L - 62, 40), 2.2]]) { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); crack.forEach(([a, b], i) => i ? g.lineTo(a + d, b + d) : g.moveTo(a + d, b + d)); g.stroke(); }
      g.restore();
    });
  };
  if (flag) {
    // 石畳：0.5m の升目（まわりとつながる 16 × 16）に、大きさのちがう石をすきまなく
    const N = 16, u = S / N, used = new Uint8Array(N * N), at = (a, b) => ((b + N) % N) * N + (a + N) % N, SZ = [[3, 3], [3, 2], [2, 3], [2, 2], [2, 2], [4, 2], [2, 1], [1, 2], [1, 1]];
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      if (used[at(a, b)]) continue;
      const list = SZ.slice(0, 6).sort(() => rnd() - 0.5).concat(SZ.slice(6));
      const [w, h] = list.find(([w0, h0]) => { for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) if (used[at(a + i, b + j)]) return false; return true; });
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used[at(a + i, b + j)] = 1;
      slab(a * u, b * u, w * u, h * u);
    }
  } else {
    // 切り石：段ごとに高さのちがう石積み
    const H = []; let sum = 0; while (sum < 7.55) { const h = 0.5 + rnd() * 0.42; H.push(h); sum += h; }
    let y = 0; for (const h0 of H) {
      const h = h0 / sum * S, W = []; let ws = 0; while (ws < 7.2) { const w = 0.75 + rnd() * 1.05; W.push(w); ws += w; }
      let x = rnd() * S; for (const w of W) { slab(x % S, y, w / ws * S, h); x += w / ws * S; } y += h;
    }
  }
  return (TexCache[key] = ruinData(c));
}
const ruinData = c => { const t = new THREE.CanvasTexture(ecoShrink(c)); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// 浮き彫り：形の、右下の影・左上の光・面の順に重ねる
function ruinRelief(g, L, fn, d = 3) { for (const [o, l, h] of [[d, L - 58, 120], [-d * 0.8, L + 52, 200], [0, L + 8, 255]]) { g.save(); g.translate(o, o); g.fillStyle = g.strokeStyle = `rgb(${l},${h},128)`; fn(g); g.restore(); } }
// 横を向いて座る猫の形（足もとのまん中が原点、耳の先までの高さ s。dir：1 で右向き）
function ruinCatSil(g, x, y, s, dir = 1) {
  g.save(); g.translate(x, y); g.scale(s * dir, s); g.beginPath();
  g.moveTo(-0.27, 0); g.bezierCurveTo(-0.42, -0.1, -0.36, -0.36, -0.16, -0.5); g.bezierCurveTo(-0.1, -0.56, -0.13, -0.6, -0.15, -0.68); g.lineTo(-0.14, -1); g.lineTo(0.01, -0.86); g.lineTo(0.1, -0.87); g.lineTo(0.24, -0.99); g.lineTo(0.24, -0.76);
  g.bezierCurveTo(0.34, -0.66, 0.3, -0.54, 0.17, -0.5); g.bezierCurveTo(0.2, -0.36, 0.18, -0.2, 0.17, -0.08); g.lineTo(0.27, -0.03); g.lineTo(0.27, 0); g.closePath(); g.fill();
  g.beginPath(); g.lineWidth = 0.075; g.lineCap = 'round'; g.moveTo(-0.24, -0.04); g.bezierCurveTo(-0.62, 0.02, -0.62, -0.34, -0.45, -0.42); g.stroke(); g.restore();
}
function ruinPaw(g, x, y, s) { g.beginPath(); g.ellipse(x, y + s * 0.22, s * 0.42, s * 0.34, 0, 0, 6.3); for (const [a, b, r] of [[-0.48, -0.16, 0.15], [-0.18, -0.42, 0.17], [0.18, -0.42, 0.17], [0.48, -0.16, 0.15]]) { g.moveTo(x + a * s + r * s, y + b * s); g.ellipse(x + a * s, y + b * s, r * s, r * s * 1.2, 0, 0, 6.3); } g.fill(); }
// 樹の形（根もとが原点、高さ s）
function ruinTreeSil(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; const L = (w, p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(...p.slice(2)); g.stroke(); };
  L(0.1, [0, 0, 0.02, -0.2, -0.02, -0.35, 0, -0.55]); for (const d of [-1, 1]) { L(0.055, [0, -0.36, d * 0.08, -0.5, d * 0.24, -0.48, d * 0.33, -0.62]); L(0.04, [0, -0.5, d * 0.05, -0.62, d * 0.14, -0.68, d * 0.16, -0.82]); L(0.055, [0, -0.04, d * 0.12, -0.02, d * 0.2, 0.02, d * 0.36, 0]); }
  g.beginPath(); for (const [a, b, r] of [[-0.36, -0.68, 0.13], [0.36, -0.68, 0.13], [-0.18, -0.87, 0.14], [0.18, -0.87, 0.14], [0, -0.74, 0.12], [0, -0.96, 0.1]]) { g.moveTo(a + r, b); g.arc(a, b, r, 0, 6.3); } g.fill(); g.restore();
}
// 壁の浮き彫りの帯（幅 8m × 高さ 1m で一枚）：座る猫・肉球・樹が並ぶ
function ruinFriezeTex() {
  if (TexCache.ruin_frieze) return TexCache.ruin_frieze;
  const W = 1024, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rnd = seeded(29);
  g.fillStyle = 'rgb(104,255,128)'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const v = 84 + rnd() * 44; g.fillStyle = `rgba(${v | 0},255,${100 + rnd() * 60 | 0},.35)`; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 4 + rnd() * 22, 3 + rnd() * 8, rnd() * 3, 0, 6.3); g.fill(); }
  g.fillStyle = 'rgb(150,255,128)'; g.fillRect(0, 6, W, 4); g.fillRect(0, H - 12, W, 4); g.fillStyle = 'rgb(50,60,128)'; g.fillRect(0, 10, W, 3); g.fillRect(0, H - 8, W, 3);
  for (let k = 0; k < 2; k++) {
    const x = k * 512;
    ruinRelief(g, 128, q => ruinCatSil(q, x + 74, 112, 94, 1)); ruinRelief(g, 128, q => ruinTreeSil(q, x + 176, 110, 92)); ruinRelief(g, 128, q => ruinCatSil(q, x + 280, 112, 94, -1));
    ruinRelief(g, 128, q => ruinPaw(q, x + 366, 64, 42)); ruinRelief(g, 128, q => { q.beginPath(); q.arc(x + 440, 62, 30, 0.5, 5.4); q.bezierCurveTo(x + 446, 40, x + 446, 84, x + 466, 77); q.fill(); });
  }
  // 欠け
  for (let i = 0; i < 16; i++) { const x = rnd() * W, y = rnd() < 0.5 ? 14 : H - 14; g.fillStyle = `rgb(${88 + rnd() * 20 | 0},90,128)`; g.beginPath(); for (let j = 0; j < 7; j++) g.lineTo(x + Math.cos(j * 0.9) * (6 + rnd() * 18), y + Math.sin(j * 0.9) * (4 + rnd() * 12)); g.fill(); }
  return (TexCache.ruin_frieze = ruinData(c));
}

// ---------------- 材質 ----------------
// kind：block 切り石・flag 石畳・stone 彫った石（石肌だけ、頂点の色）・frieze 浮き彫りの帯（UV）
//   a・b：石の色の二つのはし、j：目地の色、tex：絵の差しかえ、nz：色むらの強さ、top：高い所の暗さ（0 なし・1 よわい。なければ遺跡の濃さ）。out：屋外（草がかぶさり、こもれびが落ちる）
function ruinMat(R, kind, a, b = a, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: o.rough ?? 0.93, metalness: 0, vertexColors: !!o.vc });
  const tex = o.tex || (kind === 'stone' ? stoneGrainTex() : kind === 'frieze' ? ruinFriezeTex() : ruinTex(kind)), floor = kind === 'flag', out = R.out;
  const down = ' diffuseColor.rgb *= 1.0 + 1.5 * smoothstep(0.2, 0.9, -inverseTransformDirection(normalize(vNormal), viewMatrix).y);';   // 下を向く面（梁・軒の裏）が黒くつぶれないように
  if (kind === 'frieze') m.map = tex;   // UV を使うため（色は下で読みかえる）
  const U = { rTex: { value: tex }, rNz: { value: lushNoiseTex() }, rMap: { value: R.tex }, rRect: { value: R.rect }, rA: { value: new THREE.Color(a) }, rB: { value: new THREE.Color(b) }, rJ: { value: new THREE.Color(o.j || '#4a4436') } };
  const scale = kind === 'stone' ? 0.625 : 0.125;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); if (out) Object.assign(sh.uniforms, { lushTime: LUSH.time, lushDap: LUSH.dap, lushNz: U.rNz });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRP; uniform sampler2D rTex, rNz, rMap; uniform vec4 rRect; uniform vec3 rA, rB, rJ;
        ${out ? `uniform float lushTime; ${LUSH_GLSL}` : ''}`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = abs(normalize(cross(dFdx(vRP), dFdy(vRP))));
        vec2 ruv = ${floor ? 'vRP.xz' : 'rn.y > max(rn.x, rn.z) ? vRP.xz : rn.x > rn.z ? vRP.zy : vRP.xy'};
        vec4 rm = texture2D(rMap, (vRP.xz - rRect.xy) * rRect.zw);
        vec3 rq = texture2D(rNz, ruv * 0.017).rgb; float rf = texture2D(rNz, ruv * 0.09 + 0.3).g;
        ${kind === 'stone' ? `float rl = texture2D(rTex, ruv * ${scale.toFixed(4)}).r * 2.0; diffuseColor.rgb *= rA * (0.45 + 0.55 * rl) * (0.84 + 0.32 * rf);`
          : `vec4 rd = texture2D(rTex, ${kind === 'frieze' ? 'vMapUv' : `ruv * ${scale.toFixed(4)}`});
        vec3 rc = mix(rA, rB, clamp(rd.b * 1.4 - 0.2 + (rq.r - 0.5) * ${(o.nz ?? 0.9).toFixed(3)}, 0.0, 1.0)) * rd.r * 2.0 * (0.8 + 0.4 * rf);
        diffuseColor.rgb *= mix(rJ * (0.75 + 0.5 * rf), rc, smoothstep(0.04, 0.32, rd.g));`}
        ${out && floor ? `
        // 草と土：石の低い所（目地・ひび・ふち）から、草の濃さ（地図の g）に合わせてかぶさる
        float rg = rm.g * 1.5 - 0.28 + (rf - 0.5) * 0.55 + (texture2D(rNz, ruv * 0.45).b - 0.5) * 0.3, rk = smoothstep(rd.g * 0.92 - 0.14, rd.g * 0.92 + 0.1, rg);
        float rw = texture2D(rNz, ruv * 0.8).a;
        vec3 rgr = mix(vec3(0.115, 0.17, 0.045), vec3(0.235, 0.31, 0.08), rq.g * 0.55 + rw * 0.5); rgr = mix(rgr, vec3(0.21, 0.165, 0.09), smoothstep(0.52, 0.75, rq.b) * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.72, smoothstep(0.25, 0.0, rd.g - rg)), rgr, rk);` : ''}
        ${out ? 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.72, 0.68), rm.a);'
          : floor ? 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.3, 0.3, 0.36), smoothstep(0.02, 0.62, rm.a));'
          : o.top === 0 ? down : o.top ? 'diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.2, 1.5, vRP.y)) * mix(vec3(1.0), vec3(0.66, 0.62, 0.74), smoothstep(4.5, 9.0, vRP.y));' + down
          : 'diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(-0.2, 1.5, vRP.y)) * mix(vec3(1.0), vec3(0.42, 0.44, 0.52), smoothstep(3.6, 8.2, vRP.y));'}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${out ? 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.54, 1.0, 0.88) * rm.r * 2.2 / (1.0 + max(0.0, vRP.y - 4.0) * 0.2);'
          : 'totalEmissiveRadiance += diffuseColor.rgb * rm.rgb * 2.6 / (1.0 + 0.05 * (vRP.y - 1.4) * (vRP.y - 1.4));'}`);
    if (out) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= lushDapple(vRP.xz, rm.a, lushTime);');
  };
  m.customProgramCacheKey = () => 'ruin:' + kind + (out ? 'o' : 'i') + (o.vc ? 'c' : '') + (o.top == null ? '' : 't' + o.top) + (o.nz == null ? '' : 'n' + o.nz);
  m.userData.rMap = R.tex; m.userData.rTex = tex; if (o.double) m.side = THREE.DoubleSide;
  return m;
}

// ---------------- 光と影の地図 ----------------
// 1 マス 4 画素。屋内：rgb ＝ 届いた光の色（2 まで）、a ＝ 壁ぎわの陰。屋外：r ＝ 青緑の火の光、g ＝ 草の濃さ、a ＝ 木陰
// o（魔王城。js/castle.js）：out：屋外あつかいにするか、mats(R)：材質の差しかえ
function buildRuin(view, T, S, o = {}) {
  const P = 4, W = T.cols * P, H = T.rows * P, cm = canopyMap(T), out = o.out ?? !!T.open, data = new Uint8Array(W * H * 4), Z = view.zone;
  cm.tex.dispose();
  const X = a => (a + 0.5) / P * CELL - T.hw, Zz = b => (b + 0.5) / P * CELL - T.hd, sol = i => i < 0 || (T.kind[i] <= TK.WINDOW && !T.water[i]);
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const R = { tex, rect: cm.rect, out, glows: [], pils: [], cm, W, H };
  const grass = new Float32Array(W * H);
  if (out) {
    // 草の濃さ：道（,）と、石畳の広場（zone.paved：[x, z, 半径]）はうすく、木立のそばは濃く
    let p = new Float32Array(W * H), q = new Float32Array(W * H);
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const i = T.idx((a / P) | 0, (b / P) | 0); p[b * W + a] = T.paint[i] || T.kind[i] === TK.STAIR ? 1 : 0; }
    for (let n = 0; n < 2; n++) for (const [st, len, m, sr] of [[1, W, H, W], [W, H, W, 1]]) { for (let j = 0; j < m; j++) for (let i = 0; i < len; i++) { let s = 0; for (let d = -3; d <= 3; d++) s += p[j * sr + clamp(i + d, 0, len - 1) * st]; q[j * sr + i * st] = s / 7; } [p, q] = [q, p]; }
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
      const n = b * W + a, x = X(a), z = Zz(b); let pv = p[n]; for (const [px, pz, r] of Z.paved || []) pv = Math.max(pv, 1 - ruinSS(r * 0.72, r * 1.15, Math.hypot(x - px, z - pz)));
      grass[n] = clamp(0.62 + (fnoise(x * 0.13 + 3, 1.5, z * 0.13) - 0.5) * 0.9 - pv * 0.62 + ruinSS(0.15, 0.6, cm.at(x, z)) * 0.55, 0, 1);
    }
  }
  R.grassAt = (x, z) => grass[clamp(((z + T.hd) / CELL * P) | 0, 0, H - 1) * W + clamp(((x + T.hw) / CELL * P) | 0, 0, W - 1)];
  // 光を焼きこむ：壁のうしろへは届かない。壁の中の画素は、となりの明るさを広げる（壁の面が照らされる）
  R.bake = (extra = []) => {
    const F = new Float32Array(W * H * 3), open = new Uint8Array(W * H); for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) open[b * W + a] = sol(T.idx((a / P) | 0, (b / P) | 0)) ? 0 : 1;
    for (const g of [...R.glows, ...extra]) {
      const ga = (g.x + T.hw) / CELL * P - 0.5, gb = (g.z + T.hd) / CELL * P - 0.5, r = g.R / CELL * P;
      for (let b = Math.max(0, Math.ceil(gb - r)); b <= Math.min(H - 1, gb + r); b++) for (let a = Math.max(0, Math.ceil(ga - r)); a <= Math.min(W - 1, ga + r); a++) {
        const n = b * W + a; if (!open[n]) continue; const d = Math.hypot(a - ga, b - gb) / r; if (d >= 1) continue;
        let hit = false; const N = Math.ceil(d * r / 2.2); for (let k = 1; k < N && !hit; k++) { const t = k / N; hit = !open[Math.round(gb + (b - gb) * t) * W + Math.round(ga + (a - ga) * t)]; } if (hit && d * r > 3) continue;
        const k = (1 - d) * (1 - d) * g.I; F[n * 3] += g.c.r * k; F[n * 3 + 1] += g.c.g * k; F[n * 3 + 2] += g.c.b * k;
      }
    }
    for (let s = 0; s < 3; s++) { const src = open.slice(); for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const n = b * W + a; if (src[n]) continue; let c = 0, x = 0, y = 0, z = 0; for (const m of [a ? n - 1 : -1, a < W - 1 ? n + 1 : -1, b ? n - W : -1, b < H - 1 ? n + W : -1]) if (m >= 0 && src[m]) { c++; x += F[m * 3]; y += F[m * 3 + 1]; z += F[m * 3 + 2]; } if (c) { F[n * 3] = x / c; F[n * 3 + 1] = y / c; F[n * 3 + 2] = z / c; open[n] = 1; } } }
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
      const n = b * W + a, o = n * 4, occ = cm.at(X(a), Zz(b));
      if (out) { data[o] = Math.min(255, F[n * 3 + 1] * 127); data[o + 1] = grass[n] * 255; data[o + 3] = occ * 255; }
      else { for (let k = 0; k < 3; k++) data[o + k] = Math.min(255, F[n * 3 + k] * 127); data[o + 3] = occ * 255; }
    }
    tex.needsUpdate = true;
  };
  R.rebake = () => R.bake(R.extra ? R.extra() : []);   // extra：つけ消しする明かり（時の水晶）
  const C = RUIN_COL;
  R.mats = o.mats ? o.mats(R) : out
    ? { floor: ruinMat(R, 'flag', '#b3a88a', '#c9bb98', { j: '#5a5238' }), rock: ruinMat(R, 'block', '#a89c7e', '#bdb08e', { j: '#544c38' }), step: ruinMat(R, 'stone', '#cfc3a0'), wall2: ruinMat(R, 'stone', '#e0d5b4') }
    : { floor: ruinMat(R, 'flag', '#aa9b78', '#c4b288', { j: '#6b614c' }), wall: ruinMat(R, 'block', '#b0a484', '#c9ba94', { j: '#5e5542' }), wall2: ruinMat(R, 'stone', '#d2c5a0'), rune: glowMat(C.teal, 0.6), cliff: ruinMat(R, 'block', '#b0a484', '#c9ba94', { j: '#5e5542' }), ceil: ruinMat(R, 'block', '#8c826a', '#9c9074', { j: '#26221c' }), step: ruinMat(R, 'stone', '#d6caa8'), frieze: ruinMat(R, 'frieze', '#b4a884', '#cbbd96') };
  R.bake();
  return (view.ruin = R);
}

// ---------------- 形 ----------------
// 角を落とした箱（まん中が原点）
function ruinBlockGeo(w, h, d, v = 0.05) {
  const key = 'b' + [w, h, d, v].map(q => q.toFixed(3)).join(); if (ruinBlockGeo.c.has(key)) return ruinBlockGeo.c.get(key);
  v = Math.min(v, w * 0.3, h * 0.3, d * 0.3); const p = [], n = [], ix = [], H = [w / 2, h / 2, d / 2], id = {};
  for (let s = 0; s < 8; s++) { const q = [s & 1 ? 1 : -1, s & 2 ? 1 : -1, s & 4 ? 1 : -1]; for (let a = 0; a < 3; a++) { id[s * 3 + a] = p.length / 3; for (let k = 0; k < 3; k++) { p.push(q[k] * (H[k] - (k === a ? 0 : v))); n.push(k === a ? q[k] : 0); } } }
  const tri = (a, b, c) => { const P = i => V3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), f = P(b).sub(P(a)).cross(P(c).sub(P(a))); f.dot(P(a).add(P(b)).add(P(c))) > 0 ? ix.push(a, b, c) : ix.push(a, c, b); };
  for (let a = 0; a < 3; a++) for (const s of [0, 1 << a]) { const [u, w0] = [1 << ((a + 1) % 3), 1 << ((a + 2) % 3)], q = [s, s | u, s | u | w0, s | w0].map(i => id[i * 3 + a]); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (let s = 0; s < 8; s++) if (!(s & (1 << a))) { const e = s | (1 << a), q = [id[s * 3 + b], id[e * 3 + b], id[e * 3 + c], id[s * 3 + c]]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } }
  for (let s = 0; s < 8; s++) tri(id[s * 3], id[s * 3 + 1], id[s * 3 + 2]);
  const G = { p, n, ix }; if (ruinBlockGeo.c.size > 400) ruinBlockGeo.c.clear(); ruinBlockGeo.c.set(key, G); return G;
}
ruinBlockGeo.c = new Map();
// 回して作る形：prof は [半径, 高さ, 濃さ] の列。seg 角。rad(a, y, r) で半径を変える（溝・欠け）。ふたは上だけ（cap）
function ruinLathe(prof, seg, rad, cap = true) {
  const p = [], c = [], ix = []; prof.forEach(([r, y, s = 1]) => { for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, q = rad ? rad(a, y, r, j) : r, R = Array.isArray(q) ? q[0] : q, k = Array.isArray(q) ? q[1] : 1, dy = Array.isArray(q) ? q[2] || 0 : 0; p.push(Math.cos(a) * R, y + dy, Math.sin(a) * R); c.push(s * k); } });
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; ix.push(a, a + seg, b, b, a + seg, b + seg); }
  if (cap) { const o = (prof.length - 1) * seg, t = prof[prof.length - 1]; let y = 0; for (let j = 0; j < seg; j++) y += p[(o + j) * 3 + 1] / seg; const m = p.length / 3; for (let j = 0; j < seg; j++) { p.push(p[(o + j) * 3], p[(o + j) * 3 + 1], p[(o + j) * 3 + 2]); c.push((t[2] ?? 1) * 0.86); } p.push(0, y - 0.03, 0); c.push(0.72); for (let j = 0; j < seg; j++) ix.push(m + j, m + seg, m + (j + 1) % seg); }
  return ruinNormals({ p, c, ix });
}
function ruinNormals(G) {
  const { p, ix } = G, n = new Float32Array(p.length);
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l > 1e-9) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } else n[i + 1] = 1; }
  G.n = n; return G;
}
// three.js の形を、まとめる形に
const ruinFrom = g => ({ p: g.attributes.position.array, n: g.attributes.normal.array, ix: g.index ? g.index.array : Array.from({ length: g.attributes.position.count }, (_, i) => i) });

// ---- 彫刻：距離の式（なめらかにつながる玉・筒）から形を起こす ----
const RS = {   // 部品：p の配列 [種類, 数…, つなぎのなめらかさ]
  ell: (x, y, z, a) => { const dx = (x - a[0]) / a[3], dy = (y - a[1]) / a[4], dz = (z - a[2]) / a[5], k = Math.sqrt(dx * dx + dy * dy + dz * dz), m = Math.min(a[3], a[4], a[5]); return k < 1e-5 ? -m : (k - 1) * Math.max(m, k > 0.5 ? 1 / Math.sqrt((dx * dx / (a[3] * a[3]) + dy * dy / (a[4] * a[4]) + dz * dz / (a[5] * a[5])) / (k * k)) : m); },
  cap: (x, y, z, a) => { const bx = a[3] - a[0], by = a[4] - a[1], bz = a[5] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))), dx = px - bx * t, dy = py - by * t, dz = (pz - bz * t) * (a[8] || 1); return Math.sqrt(dx * dx + dy * dy + dz * dz) - (a[6] + (a[7] - a[6]) * t); },
};
const RUIN_SCULPT = {};
function ruinSculpt(name, res) {
  const key = name + res; if (RUIN_SCULPT[key]) return RUIN_SCULPT[key];
  const D = RUIN_SDF[name], { lo, hi, parts } = D, cut = D.cut || [];
  const f = (x, y, z) => {
    let d = 9; for (const [t, k, ...a] of parts) { const e = RS[t](x, y, z, a), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    for (const [t, k, ...a] of cut) { const e = -RS[t](x, y, z, a), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.max(d, e) + h * h * k * 0.25; }
    return Math.max(d, lo[1] + res - y);   // 底は平ら
  };
  const N = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / res) + 1), [A, B, C] = N, V = new Float32Array(A * B * C), at = (a, b, c) => (c * B + b) * A + a;
  for (let c = 0; c < C; c++) for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) V[at(a, b, c)] = f(lo[0] + a * res, lo[1] + b * res, lo[2] + c * res);
  const id = new Int32Array(A * B * C).fill(-1), p = [], ix = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let c = 0; c < C - 1; c++) for (let b = 0; b < B - 1; b++) for (let a = 0; a < A - 1; a++) {
    const v = []; let m = 0; for (let k = 0; k < 8; k++) { v[k] = V[at(a + (k & 1), b + (k >> 1 & 1), c + (k >> 2))]; if (v[k] < 0) m++; } if (!m || m === 8) continue;
    let n = 0, x = 0, y = 0, z = 0; for (const [i, j] of E) if ((v[i] < 0) !== (v[j] < 0)) { const t = v[i] / (v[i] - v[j]); x += (i & 1) + ((j & 1) - (i & 1)) * t; y += (i >> 1 & 1) + ((j >> 1 & 1) - (i >> 1 & 1)) * t; z += (i >> 2) + ((j >> 2) - (i >> 2)) * t; n++; }
    id[at(a, b, c)] = p.length / 3; p.push(lo[0] + (a + x / n) * res, lo[1] + (b + y / n) * res, lo[2] + (c + z / n) * res);
  }
  const quad = (q, flip) => { if (q.some(i => i < 0)) return; flip ? ix.push(q[0], q[2], q[1], q[0], q[3], q[2]) : ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); };
  for (let c = 1; c < C - 1; c++) for (let b = 1; b < B - 1; b++) for (let a = 1; a < A - 1; a++) {
    const s = V[at(a, b, c)] < 0;
    if (s !== V[at(a + 1, b, c)] < 0) quad([id[at(a, b - 1, c - 1)], id[at(a, b, c - 1)], id[at(a, b, c)], id[at(a, b - 1, c)]], !s);
    if (s !== V[at(a, b + 1, c)] < 0) quad([id[at(a - 1, b, c - 1)], id[at(a - 1, b, c)], id[at(a, b, c)], id[at(a, b, c - 1)]], !s);
    if (s !== V[at(a, b, c + 1)] < 0) quad([id[at(a - 1, b - 1, c)], id[at(a, b - 1, c)], id[at(a, b, c)], id[at(a - 1, b, c)]], !s);
  }
  // 法線は式のかたむき。濃さは、まわりのふさがり具合（くぼみほど暗い）
  const n = new Float32Array(p.length), c = new Float32Array(p.length / 3), e = res * 0.6;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2]; let nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz;
    const o1 = clamp(f(x + nx * 0.09, y + ny * 0.09, z + nz * 0.09) / 0.09, 0, 1), o2 = clamp(f(x + nx * 0.24, y + ny * 0.24, z + nz * 0.24) / 0.24, 0, 1); c[i / 3] = (0.38 + 0.38 * o1 + 0.32 * o2) * (0.86 + 0.14 * ny) * (0.8 + 0.2 * ruinSS(lo[1], lo[1] + 0.35, y));
  }
  return (RUIN_SCULPT[key] = { p, n, c, ix });
}
const ruinMirror = L => L.flatMap(([t, k, x, ...r]) => t === 'cap' ? [[t, k, x, ...r], [t, k, -x, r[0], r[1], -r[2], ...r.slice(3)]] : [[t, k, x, ...r], [t, k, -x, ...r]]);
const RUIN_SDF = {
  // 前足をそろえて座る猫（2頭身。足もとが 0、耳の先が 1.64）。しっぽは右から前足の前へまわす
  sit: { lo: [-0.66, -0.06, -0.52], hi: [0.66, 1.78, 0.74],
    parts: [['ell', 0.1, 0, 0.46, -0.04, 0.35, 0.45, 0.33], ['ell', 0.12, 0, 0.62, 0.1, 0.26, 0.28, 0.24], ...ruinMirror([['ell', 0.08, 0.26, 0.2, 0.04, 0.17, 0.22, 0.28], ['cap', 0.05, 0.27, 0.06, 0.12, 0.29, 0.06, 0.34, 0.08, 0.085], ['cap', 0.05, 0.12, 0.56, 0.2, 0.105, 0.1, 0.33, 0.1, 0.078], ['ell', 0.04, 0.105, 0.065, 0.39, 0.1, 0.075, 0.13]]),
      ['ell', 0.07, 0, 1.15, 0.06, 0.45, 0.355, 0.37], ...ruinMirror([['ell', 0.1, 0.19, 1.05, 0.2, 0.2, 0.16, 0.2]]), ['ell', 0.05, 0, 1.06, 0.4, 0.125, 0.085, 0.07], ['ell', 0.02, 0, 1.115, 0.465, 0.04, 0.026, 0.03],
      ...ruinMirror([['cap', 0.05, 0.24, 1.36, 0.02, 0.325, 1.63, 0, 0.155, 0.028, 1.7]]),
      ['cap', 0.05, 0.16, 0.1, -0.3, 0.42, 0.08, -0.14, 0.08, 0.08], ['cap', 0.07, 0.42, 0.08, -0.14, 0.47, 0.08, 0.2, 0.08, 0.08], ['cap', 0.07, 0.47, 0.08, 0.2, 0.3, 0.075, 0.5, 0.08, 0.078], ['cap', 0.07, 0.3, 0.075, 0.5, -0.04, 0.07, 0.58, 0.078, 0.07]],
    cut: ruinMirror([['cap', 0.03, 0.265, 1.4, 0.13, 0.32, 1.56, 0.09, 0.07, 0.015, 1.5]]) },
  // すりへった猫（顔だちも足先も、雨風で丸い）
  worn: { lo: [-0.64, -0.06, -0.5], hi: [0.64, 1.66, 0.62],
    parts: [['ell', 0.2, 0, 0.46, -0.02, 0.38, 0.47, 0.34], ['ell', 0.2, 0, 0.6, 0.1, 0.28, 0.3, 0.24], ...ruinMirror([['ell', 0.16, 0.25, 0.18, 0.06, 0.18, 0.2, 0.28], ['cap', 0.14, 0.12, 0.5, 0.2, 0.1, 0.07, 0.32, 0.1, 0.09]]), ['ell', 0.14, 0, 1.13, 0.05, 0.43, 0.34, 0.35], ['ell', 0.12, 0, 1.03, 0.34, 0.12, 0.08, 0.06],
      ['cap', 0.07, 0.24, 1.33, 0.02, 0.32, 1.6, 0.01, 0.15, 0.045, 1.6], ['cap', 0.07, -0.24, 1.33, 0.02, -0.31, 1.54, 0.01, 0.15, 0.06, 1.6], ['cap', 0.12, 0.3, 0.07, -0.2, 0.44, 0.06, 0.16, 0.08, 0.07], ['cap', 0.12, 0.44, 0.06, 0.16, 0.2, 0.05, 0.5, 0.07, 0.06]] },
  // 丸くなって眠る猫（棺のふたの上。頭は +Z、長さ 1.5）
  sleep: { lo: [-0.56, -0.06, -0.86], hi: [0.6, 0.72, 0.92],
    parts: [['ell', 0.1, 0, 0.16, -0.12, 0.4, 0.3, 0.62], ['ell', 0.1, 0.1, 0.16, -0.5, 0.34, 0.27, 0.26], ['ell', 0.06, 0, 0.24, 0.5, 0.35, 0.28, 0.32], ['ell', 0.05, 0.02, 0.14, 0.78, 0.12, 0.08, 0.08], ...ruinMirror([['cap', 0.05, 0.2, 0.42, 0.38, 0.27, 0.63, 0.32, 0.13, 0.025, 1.5], ['cap', 0.05, 0.22, 0.08, 0.28, 0.2, 0.05, 0.7, 0.09, 0.075]]),
      ['cap', 0.06, -0.1, 0.09, -0.74, -0.42, 0.08, -0.5, 0.08, 0.08], ['cap', 0.06, -0.42, 0.08, -0.5, -0.47, 0.08, 0, 0.08, 0.075], ['cap', 0.06, -0.47, 0.08, 0, -0.36, 0.08, 0.36, 0.075, 0.06]] },
};

// ---------------- 壁（buildArchitecture の palace の壁のかわり） ----------------
// 二段の幅木・浮き彫りの帯・軒の張り出しと、4 マスごとの付け柱（猫の耳の柱頭、光る文様）
const RUIN_FZ = 4.3;   // 浮き彫りの帯の下のはしの高さ
function ruinWallTrim(acc, ex, ez, nx, nz, y0, top, pil, R) {
  const W = acc('wall2'), rx = nz, rz = -nx, c = CELL;
  W.slab(ex, ez, nx, nz, c, y0, y0 + 0.34, 0.2); W.slab(ex, ez, nx, nz, c, y0 + 0.34, y0 + 0.6, 0.12);
  if (top - y0 < RUIN_FZ + 1.6) return;
  const f = y0 + RUIN_FZ, F = acc('frieze'), hx = rx * c / 2, hz = rz * c / 2, ox = ex + nx * 0.07, oz = ez + nz * 0.07, u0 = ((ex - hx) * rx + (ez - hz) * rz) / 8, u1 = u0 + c / 8;
  W.slab(ex, ez, nx, nz, c, f - 0.14, f, 0.16);
  F.quad([ox - hx, f, oz - hz], [ox + hx, f, oz + hz], [ox + hx, f + 0.95, oz + hz], [ox - hx, f + 0.95, oz - hz], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  W.slab(ex, ez, nx, nz, c, f + 0.95, f + 1.15, 0.18); W.slab(ex, ez, nx, nz, c, f + 1.15, f + 1.35, 0.32);
  if (!pil) return;
  const [px, pz] = pil, y = f + 1.35; R.pils.push([px + nx * 0.21, pz + nz * 0.21, nz ? 0.58 : 0.21, nz ? 0.21 : 0.58]);   // 付け柱の台の場所（ruinClear）
  W.slab(px, pz, nx, nz, 1.16, y0, y0 + 0.5, 0.42); W.slab(px, pz, nx, nz, 0.86, y0 + 0.5, y, 0.3); W.slab(px, pz, nx, nz, 1.12, y, y + 0.4, 0.44);
  for (const s of [-1, 1]) {   // 猫の耳
    const P = (u, v, d) => [px + rx * u + nx * d, v, pz + rz * u + nz * d], a = P(s * 0.3 - 0.2, y + 0.4, 0.38), b = P(s * 0.3 + 0.2, y + 0.4, 0.38), t = P(s * 0.4, y + 0.86, 0.2);
    W.quad(a, b, t, t); W.quad(b, P(s * 0.3 + 0.2, y + 0.4, 0), t, t); W.quad(P(s * 0.3 - 0.2, y + 0.4, 0), a, t, t);
  }
  // 光る文様：小さなひし形が三つ
  for (const [v, h] of [[1.75, 0.13], [2.25, 0.2], [2.75, 0.13]]) { const P = (u, w) => [px + rx * u + nx * 0.315, y0 + w, pz + rz * u + nz * 0.315]; acc('rune').quad(P(0, v - h), P(h * 0.6, v), P(0, v + h), P(-h * 0.6, v)); }
}

// ---------------- 壁画 ----------------
// 風化したしっくいに、土の絵の具で描いた絵。kind：0 樹を抱く巨大な猫、1 樹のまわりで手をつなぐ四匹、2 古代文字と、枯れた樹・光る小さな猫
function ruinMuralTex(kind) {
  const W = 1024, H = 656, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rnd = seeded(907 + kind * 31);
  const INK = '#452b20', RED = '#a9523a', OCH = '#cf9743', IND = '#35506a', TEA = '#43877f', CRM = '#ecdcb6', OLI = '#74803e', GLD = '#e3bd62', PLA = '#cdb98e';
  g.fillStyle = PLA; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
  const ell = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 6.3); }, fs = (f, lw = 6, s = INK) => { if (f) { g.fillStyle = f; g.fill(); } if (lw) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(); } };
  const curve = (p, lw, s) => { g.strokeStyle = s; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
  // 上下の文様の帯
  const border = (y, a, b) => { g.fillStyle = a; g.fillRect(0, y, W, 40); g.fillStyle = b; for (let x = -20; x < W; x += 64) { g.beginPath(); g.moveTo(x, y + 36); g.lineTo(x + 14, y + 6); g.lineTo(x + 26, y + 20); g.lineTo(x + 38, y + 20); g.lineTo(x + 50, y + 6); g.lineTo(x + 64, y + 36); g.fill(); } g.fillStyle = INK; g.fillRect(0, y - 3, W, 5); g.fillRect(0, y + 38, W, 5); };
  const canopy = (x, y, R, n, cols) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = R * Math.sqrt((n - i) / n) * 0.86, r = R * (0.3 + 0.12 * ((i * 7) % 5) / 5); ell(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.66, r, r * 0.86); fs(cols[i % cols.length], 5); } for (let i = 0; i < n * 2; i++) { const a = i * 1.7 + 1, d = R * 0.9 * ((i * 13 % 17) / 17), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.64; g.strokeStyle = i % 3 ? 'rgba(236,220,182,.75)' : GLD; g.lineWidth = 4; g.beginPath(); g.arc(px, py, 9, a, a + 2.4); g.stroke(); } };
  const eyes = (x, y, s, lw = 5) => { g.strokeStyle = INK; g.lineWidth = lw; for (const d of [-1, 1]) { g.beginPath(); g.arc(x + d * s, y, s * 0.42, 0.15, 2.99); g.stroke(); } g.fillStyle = INK; g.beginPath(); g.moveTo(x - s * 0.18, y + s * 0.55); g.lineTo(x + s * 0.18, y + s * 0.55); g.lineTo(x, y + s * 0.78); g.fill(); };
  const head = (x, y, r, f, inn) => { for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + d * r * 0.25, y - r * 0.72); g.lineTo(x + d * r * 0.78, y - r * 1.42); g.lineTo(x + d * r * 0.98, y - r * 0.3); g.closePath(); fs(f); g.beginPath(); g.moveTo(x + d * r * 0.48, y - r * 0.78); g.lineTo(x + d * r * 0.74, y - r * 1.12); g.lineTo(x + d * r * 0.82, y - r * 0.55); g.closePath(); fs(inn, 0); } ell(x, y, r * 1.12, r * 0.92); fs(f); };
  if (kind === 0) {
    const sky = g.createLinearGradient(0, 40, 0, 430); sky.addColorStop(0, IND); sky.addColorStop(1, 'rgba(53,80,106,0)'); g.fillStyle = sky; g.fillRect(0, 40, W, 400);
    g.fillStyle = 'rgba(169,82,58,.28)'; g.beginPath(); g.moveTo(0, 560); g.quadraticCurveTo(480, 505, W, 556); g.lineTo(W, 620); g.lineTo(0, 620); g.fill();
    // 三日月と星
    g.fillStyle = GLD; g.beginPath(); g.arc(168, 158, 58, 0.9, 5.4); g.quadraticCurveTo(140, 152, 168 + Math.cos(0.9) * 58, 158 + Math.sin(0.9) * 58); g.fill();
    for (const [x, y, s] of [[300, 104, 15], [352, 196, 11], [258, 232, 10], [456, 120, 12], [90, 268, 11], [560, 88, 9]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.38 : s, a = i * Math.PI / 4; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
    // 樹：幹と枝、葉のかたまり
    g.beginPath(); g.moveTo(744, 566); g.quadraticCurveTo(786, 440, 768, 250); g.lineTo(836, 250); g.quadraticCurveTo(826, 440, 884, 566); g.closePath(); fs('#8a5c38', 7);
    for (const p of [[790, 330, 700, 280, 660, 200], [812, 300, 900, 270, 938, 196]]) { curve(p, 26, INK); curve(p, 15, '#8a5c38'); }
    canopy(800, 172, 196, 17, [OLI, TEA, '#5d7442', '#8c9448']);
    // 眠る巨大な猫：胴・後ろ足・しっぽ
    g.beginPath(); g.moveTo(120, 536); g.bezierCurveTo(70, 380, 250, 300, 430, 336); g.bezierCurveTo(560, 350, 660, 380, 700, 470); g.bezierCurveTo(710, 536, 640, 560, 520, 556); g.lineTo(190, 560); g.closePath(); fs(OCH, 8);
    g.save(); g.clip(); for (let i = 0; i < 8; i++) curve([190 + i * 56, 318, 214 + i * 54, 372, 200 + i * 58, 428], 15, RED); ell(330, 560, 190, 46); fs(CRM, 0); g.restore();
    ell(236, 500, 92, 62, -0.2); fs(OCH, 7); ell(300, 548, 52, 20); fs(CRM, 6);
    // 頭は幹に寄せ、前足で幹をかかえる
    head(638, 408, 84, OCH, RED); for (const d of [-1, 0, 1]) curve([638 + d * 26, 338, 638 + d * 22, 352, 638 + d * 18, 372], 9, RED); ell(638, 444, 40, 26); fs(CRM, 0); eyes(638, 410, 34, 7);
    curve([628, 504, 740, 556, 852, 482], 54, INK); curve([628, 504, 740, 556, 852, 482], 40, OCH); ell(858, 478, 28, 22); fs(CRM, 6);
    // しっぽは根になって、樹の根もとへのびる
    const tail = [128, 520, 40, 500, 48, 566, 54, 612, 170, 588, 330, 560, 470, 592, 620, 618, 790, 566];
    curve(tail, 34, INK); curve(tail, 22, OCH); curve([470, 592, 620, 618, 790, 566], 22, '#8a5c38'); for (const [x, y, a, b] of [[240, 584, 214, 612], [360, 578, 392, 610], [480, 596, 462, 616], [560, 602, 592, 618], [680, 596, 664, 616]]) curve([x, y, (x + a) / 2 + 6, y + 6, a, b], 8, INK);
  } else if (kind === 1) {
    g.fillStyle = 'rgba(207,151,67,.35)'; ell(512, 330, 440, 250); g.fill(); g.strokeStyle = 'rgba(169,82,58,.6)'; g.lineWidth = 5; for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; g.beginPath(); g.moveTo(512 + Math.cos(a) * 452, 330 + Math.sin(a) * 256); g.lineTo(512 + Math.cos(a) * 492, 330 + Math.sin(a) * 280); g.stroke(); }
    g.fillStyle = 'rgba(116,128,62,.55)'; g.beginPath(); g.moveTo(0, 576); g.quadraticCurveTo(512, 530, W, 576); g.lineTo(W, 620); g.lineTo(0, 620); g.fill();
    g.beginPath(); g.moveTo(462, 566); g.quadraticCurveTo(500, 420, 480, 280); g.lineTo(544, 280); g.quadraticCurveTo(526, 420, 564, 566); g.closePath(); fs('#8a5c38', 7);
    canopy(512, 190, 186, 17, [TEA, OLI, '#5d7442', '#8c9448']);
    // 手をつなぐ四匹（右はしの一匹は、とても小さい）
    const cat = (x, y, s, f, inn, bib) => { g.beginPath(); g.moveTo(x - 46 * s, y); g.bezierCurveTo(x - 74 * s, y - 74 * s, x - 48 * s, y - 128 * s, x, y - 132 * s); g.bezierCurveTo(x + 48 * s, y - 128 * s, x + 74 * s, y - 74 * s, x + 46 * s, y); g.closePath(); fs(f); ell(x, y - 56 * s, 27 * s, 40 * s); fs(bib, 0); for (const d of [-1, 1]) { ell(x + d * 27 * s, y - 2, 23 * s, 13 * s); fs(f, 5); } head(x, y - 176 * s, 62 * s, f, inn); eyes(x, y - 176 * s, 24 * s, 5 * Math.max(0.8, s)); };
    const C = [[142, 572, 1, OCH, RED, CRM], [328, 578, 1.02, '#4c4350', RED, CRM], [694, 578, 1.02, CRM, RED, '#d9b98a'], [872, 574, 0.6, '#f3e8c8', GLD, OCH]];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3]]) { const A = C[a], B = C[b], p = [A[0] + 48 * A[2], A[1] - 92 * A[2], (A[0] + B[0]) / 2, Math.max(A[1] - 92 * A[2], B[1] - 92 * B[2]) + 38, B[0] - 48 * B[2], B[1] - 92 * B[2]]; curve(p, 28, INK); curve(p, 17, a === 1 ? GLD : A[3]); }
    g.fillStyle = 'rgba(243,232,200,.5)'; ell(872, 500, 104, 112); g.fill(); C.forEach(q => cat(...q));
    for (let i = 0; i < 9; i++) { const x = 60 + i * 113, y = 598 - Math.sin(i * 1.3) * 6; g.fillStyle = i % 2 ? RED : GLD; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 8, y + Math.sin(k * 1.257) * 8, 5, 0, 6.3); g.fill(); } }
  } else {
    const gl = g.createRadialGradient(512, 500, 20, 512, 470, 260); gl.addColorStop(0, 'rgba(245,222,150,.95)'); gl.addColorStop(1, 'rgba(245,222,150,0)'); g.fillStyle = gl; g.fillRect(200, 180, 624, 440);
    g.fillStyle = 'rgba(69,43,32,.3)'; g.beginPath(); g.moveTo(230, 590); g.quadraticCurveTo(512, 556, 800, 590); g.lineTo(800, 614); g.lineTo(230, 614); g.fill();
    // 枯れた樹
    for (const [lw, s] of [[1.7, INK], [1, '#7a6350']]) { curve([512, 420, 500, 330, 512, 236], 26 * lw, s); for (const p of [[510, 330, 450, 300, 396, 214], [512, 300, 580, 280, 634, 206], [430, 262, 396, 262, 352, 232], [596, 254, 640, 262, 676, 232], [512, 250, 494, 210, 470, 176], [514, 250, 540, 206, 560, 170]]) curve(p, 12 * lw, s); }
    // 光る小さな猫
    g.strokeStyle = GLD; g.lineWidth = 7; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; g.beginPath(); g.moveTo(512 + Math.cos(a) * 96, 498 + Math.sin(a) * 90); g.lineTo(512 + Math.cos(a) * (i % 2 ? 122 : 140), 498 + Math.sin(a) * (i % 2 ? 114 : 130)); g.stroke(); }
    g.beginPath(); g.moveTo(478, 566); g.bezierCurveTo(458, 516, 484, 490, 512, 490); g.bezierCurveTo(540, 490, 566, 516, 546, 566); g.closePath(); fs('#fbf0cc', 5); head(512, 470, 42, '#fbf0cc', GLD); eyes(512, 470, 16, 4);
    // 古代の文字（丸・線・猫の耳・肉球）。ほった字に、黒と赤の絵の具
    const glyph = (x, y, s) => { const n = 2 + (rnd() < 0.5); for (let k = 0; k < n; k++) { const t = Math.floor(rnd() * 6), ox = (rnd() - 0.5) * s * 0.4, oy = (k - (n - 1) / 2) * s * 0.44; for (const [d, col] of [[2, 'rgba(255,244,214,.8)'], [0, rnd() < 0.2 ? RED : INK]]) { g.strokeStyle = g.fillStyle = col; g.lineWidth = 5; g.save(); g.translate(d, d); g.beginPath(); if (t === 0) g.arc(x + ox, y + oy, s * 0.17, 0, 6.3); else if (t === 1) { g.moveTo(x - s * 0.32, y + oy); g.lineTo(x + s * 0.32, y + oy); } else if (t === 2) { g.moveTo(x - s * 0.26, y + oy + s * 0.15); g.lineTo(x - s * 0.13, y + oy - s * 0.17); g.lineTo(x, y + oy + s * 0.04); g.lineTo(x + s * 0.13, y + oy - s * 0.17); g.lineTo(x + s * 0.26, y + oy + s * 0.15); } else if (t === 3) { g.moveTo(x + ox, y + oy - s * 0.2); g.lineTo(x + ox, y + oy + s * 0.2); } else if (t === 4) { g.arc(x, y + oy, s * 0.22, 0.4, 2.8); } if (t === 5) ruinPaw(g, x, y + oy, s * 0.3); else g.stroke(); g.restore(); } } };
    for (let i = 0; i < 13; i++) glyph(84 + i * 71, 98, 52); for (const x of [70, 146, 222, 802, 878, 954]) for (let j = 0; j < (x > 700 ? 5 : 6); j++) glyph(x, 180 + j * 74, 52);
    g.fillStyle = RED; for (const x of [108, 184, 840, 916]) g.fillRect(x - 1, 150, 3, 450);
  }
  border(4, RED, CRM); border(H - 44, IND, OCH);
  // 風化：絵の具のかすれ → はがれたしっくい → ひび → すす
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.7 ? '205,185,142' : '60,44,30'},${0.08 + rnd() * 0.24})`; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 16, 1 + rnd() * 3); }
  const flake = (x, y, r) => { const n = 9 + Math.floor(rnd() * 5), pts = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, q = r * (0.55 + rnd() * 0.6); return [x + Math.cos(a) * q * 1.25, y + Math.sin(a) * q]; }), path = d => { g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a + d, b + d) : g.moveTo(a + d, b + d)); g.closePath(); }; path(-2); g.fillStyle = 'rgba(58,42,30,.75)'; g.fill(); path(2); g.fillStyle = '#e2d2a8'; g.fill(); path(1); g.fillStyle = '#a8987a'; g.fill(); g.save(); g.clip(); for (let i = 0; i < r * 0.8; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '230,214,176' : '80,64,46'},.3)`; g.fillRect(x + (rnd() - 0.5) * r * 3, y + (rnd() - 0.5) * r * 2.4, 3 + rnd() * 8, 2 + rnd() * 3); } g.restore(); };
  const face = [[[638, 420, 150]], [[142, 400, 90], [328, 400, 90], [694, 400, 90], [872, 470, 80]], [[512, 490, 100]]][kind];   // 顔の上は、はがれていない
  for (let i = 0; i < 22; i++) { const e = rnd() < 0.72, sx = rnd() * W, sy = rnd() * H; if (!e && face.some(f => Math.hypot(f[0] - sx, f[1] - sy) < f[2])) continue; flake(e && rnd() < 0.5 ? (rnd() < 0.5 ? rnd() * 60 : W - rnd() * 60) : sx, e ? (rnd() < 0.4 ? rnd() * 40 : H - rnd() * 36) : sy, e ? 14 + rnd() * 34 : 5 + rnd() * 12); }
  if (kind === 2) for (const [x, y, r] of [[980, 560, 110], [896, 610, 84], [1010, 440, 60], [820, 640, 56]]) flake(x, y, r);   // 「やがて、樹へ——」の先は、崩れて読めない
  for (let k = 0; k < 7; k++) { let x = rnd() * W, y = rnd() < 0.5 ? 0 : H, a = y ? -1.57 : 1.57; const P = [[x, y]]; for (let i = 0; i < 9 + rnd() * 9; i++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; P.push([x, y]); } for (const [d, s, w] of [[1.6, 'rgba(240,226,190,.6)', 2], [0, 'rgba(50,36,26,.75)', 2.2]]) { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); P.forEach(([a0, b0], i) => i ? g.lineTo(a0 + d, b0 + d) : g.moveTo(a0 + d, b0 + d)); g.stroke(); } }
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(50,36,24,0)'); v.addColorStop(1, 'rgba(50,36,24,.42)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(ecoShrink(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// 大広間の床のモザイク（直径 12m）：まん中に樹、まわりに四匹の猫と肉球。ところどころ、はがれている
function ruinMosaicTex() {
  if (TexCache.ruin_mosaic) return TexCache.ruin_mosaic;
  const S = 1024, h = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), rnd = seeded(77);
  const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(h, h, r, 0, 6.3); g.fill(); };
  ring(508, '#8d7f62'); ring(488, '#7f4a38'); ring(470, '#d6c294'); ring(400, '#c7a05a'); ring(388, '#3f5b66'); ring(236, '#c7a05a'); ring(224, '#dccb9c');
  for (let i = 0; i < 32; i++) { g.save(); g.translate(h, h); g.rotate(i / 32 * 6.283); g.fillStyle = i % 2 ? '#7f4a38' : '#4f7a70'; g.beginPath(); g.moveTo(-26, -410); g.lineTo(0, -462); g.lineTo(26, -410); g.fill(); g.restore(); }
  for (let i = 0; i < 4; i++) { g.save(); g.translate(h, h); g.rotate(i * Math.PI / 2); g.fillStyle = g.strokeStyle = ['#e2b566', '#e9dcb8', '#c98a56', '#f4ead0'][i]; ruinCatSil(g, 0, -252, 118, i % 2 ? -1 : 1); g.fillStyle = '#c7a05a'; g.rotate(Math.PI / 4); ruinPaw(g, 0, -312, 46); g.restore(); }
  g.fillStyle = g.strokeStyle = '#5e4630'; ruinTreeSil(g, h, h + 168, 330); g.fillStyle = '#5f7d4c'; for (const [x, y, r] of [[-104, -52, 46], [104, -52, 46], [-52, -118, 48], [52, -118, 48], [0, -74, 44], [0, -150, 36]]) { g.beginPath(); g.arc(h + x, h + y, r, 0, 6.3); g.fill(); }
  // 小さな四角い石の目地と、石ごとの色むら
  for (let y = 0; y < S; y += 13) for (let x = 0; x < S; x += 13) { const v = rnd(); g.fillStyle = v < 0.5 ? `rgba(40,28,20,${v * 0.36})` : `rgba(255,244,214,${(v - 0.5) * 0.36})`; g.fillRect(x, y, 13, 13); }
  g.strokeStyle = 'rgba(48,38,28,.55)'; g.lineWidth = 1.8; g.beginPath(); for (let v = 0; v <= S; v += 13) { g.moveTo(v, 0); g.lineTo(v, S); g.moveTo(0, v); g.lineTo(S, v); } g.stroke();
  // はがれた所（下の石畳が見える）
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, d = h * Math.sqrt(rnd()), x = h + Math.cos(a) * d, y = h + Math.sin(a) * d, n = 4 + Math.floor(rnd() * (d > h * 0.7 ? 60 : 22)); for (let k = 0; k < n; k++) g.fillRect(Math.floor((x + (rnd() + rnd() - 1) * n * 2.4) / 13) * 13, Math.floor((y + (rnd() + rnd() - 1) * n * 2.4) / 13) * 13, 13.5, 13.5); }
  g.beginPath(); g.rect(0, 0, S, S); g.arc(h, h, 507, 0, 6.3, true); g.fill();
  const t = new THREE.CanvasTexture(ecoShrink(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (TexCache.ruin_mosaic = t);
}

// ---------------- 区画の部品 ----------------
const RUIN_M4 = new THREE.Matrix4(), RUIN_Q = new THREE.Quaternion(), RUIN_E = new THREE.Euler();
Object.assign(ZoneKit.prototype, {
  // 形 G を、位置・向き・大きさを決めて束に加える。kind：stone・block・leaf。o：{ r: [x, y, z] の回り, s：大きさ（数か配列）, base：足もとの高さ（根もとを暗く）, k：濃さ, into：別の束（動く・消える物） }
  ruinPut(kind, G, x, y, z, col = RUIN_COL.stone, o = {}) {
    const into = o.into || (this.ruinB = this.ruinB || new Map()), key = kind + ',' + Math.floor(x / INST_CELL) + ',' + Math.floor(z / INST_CELL);
    const b = into.get(key) || into.set(key, { kind, P: [], N: [], C: [], I: [] }).get(key), n0 = b.P.length / 3, r = o.r || [0, 0, 0], s = o.s == null ? [1, 1, 1] : Array.isArray(o.s) ? o.s : [o.s, o.s, o.s];
    const m = RUIN_M4.compose(V3(x, y, z), RUIN_Q.setFromEuler(RUIN_E.set(r[0], r[1], r[2])), V3(...s)).elements, c = col.isColor ? col : (ruinCol[col] || (ruinCol[col] = new THREE.Color(col))), k0 = (o.k ?? 1) * (0.93 + 0.14 * ruinHash(x * 3.1, z * 3.1 + y, 1)), { p, n } = G;
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i], d = p[i + 1], e = p[i + 2], py = m[1] * a + m[5] * d + m[9] * e + m[13]; b.P.push(m[0] * a + m[4] * d + m[8] * e + m[12], py, m[2] * a + m[6] * d + m[10] * e + m[14]);
      let nx = n[i] / s[0], ny = n[i + 1] / s[1], nz = n[i + 2] / s[2]; const X = m[0] / s[0] * nx + m[4] / s[1] * ny + m[8] / s[2] * nz, Y = m[1] / s[0] * nx + m[5] / s[1] * ny + m[9] / s[2] * nz, Zn = m[2] / s[0] * nx + m[6] / s[1] * ny + m[10] / s[2] * nz, l = Math.hypot(X, Y, Zn) || 1; b.N.push(X / l, Y / l, Zn / l);
      const v = k0 * (G.c ? G.c[i / 3] : 1) * (o.base == null ? 1 : 0.62 + 0.38 * ruinSS(0, 0.55, py - o.base)); b.C.push(c.r * v, c.g * v, c.b * v);
    }
    for (const i of G.ix) b.I.push(n0 + i);
  },
  ruinBlk(x, y, z, w, h, d, col, o = {}) { this.ruinPut(o.kind || 'stone', ruinBlockGeo(w, h, d, o.v ?? 0.05), x, y + h / 2, z, col, o); },
  // 束を Mesh に
  ruinMeshes(B, parent) {
    const M = (this.v.ruin || this.v.gothic).mats; M.stone = M.stone || ruinMat(this.v.ruin, 'stone', '#ffffff', '#ffffff', { vc: true }); M.block = M.block || ruinMat(this.v.ruin, 'block', '#cbbd98', '#e8dcb8', { vc: true, j: '#5e5542' });
    M.amber = M.amber || glowMat(RUIN_COL.amber, 1.5);
    M.leaf = M.leaf || new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    for (const b of B.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.C, 3)); g.setIndex(b.I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, M[b.kind]); m.castShadow = b.kind !== 'leaf' && b.kind !== 'amber'; m.receiveShadow = true; parent.add(m);
    }
  },
  // 区画の組み立ての終わり（flush）：ためた形をまとめ、光を焼きこむ
  ruinFinish() { if (this.ruinB) this.ruinMeshes(this.ruinB, this.scene); this.ruinB = null; (this.v.ruin || this.v.gothic).rebake(); },
  ruinGlow(x, z, col, I = 1, R = 6) { (this.v.ruin || this.v.gothic).glows.push({ x, z, c: new THREE.Color(col), I, R }); },
  // 散らばる石のかけら（当たり判定なし。まわりより低く）
  ruinChips(x, z, r, n, s = 0.2) { for (let i = 0; i < n; i++) { const a = ruinHash(x + i, z, 20) * 6.28, d = r * (0.75 + 0.5 * ruinHash(x, z + i, 21)), q = ruinHash(x + i, z - i, 22), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, i2 = this.T.at(px, pz), k = s * (0.5 + q); if (i2 < 0 || !this.T.isWalkKind(this.T.kind[i2]) || this.T.kind[i2] === TK.STAIR) continue; this.ruinPut('stone', ruinBlockGeo(1, 0.7, 0.8, 0.12), px, this.gy(px, pz) + k * 0.2, pz, q < 0.5 ? RUIN_COL.stone : RUIN_COL.dark, { r: [q - 0.5, q * 9, (ruinHash(x, z, i) - 0.5)], s: k, k: 0.85 }); } },

  // ---- 柱 ----
  // 溝を彫った円柱の、y0 から y1 まで（1.15m ごとに石の継ぎ目）。jag：てっぺんが折れている
  ruinShaft_(x, z, y0, y1, r0, r1, H, o = {}) {
    const seg = GFX.low ? 18 : 30, L = y1 - y0, n = Math.max(1, Math.round(L / 1.15)), prof = [], ph = ruinHash(x, z, 30) * 40, R = t => r0 + (r1 - r0) * ((y0 - o.g + L * t) / H);
    for (let i = 0; i < n; i++) { const a = i / n, e = 0.05 / L; for (const [t, k, s] of [[i ? a + e : 0, 1, 1], [a + 0.5 / n, 1, 1], [a + 1 / n - e, 1, 0.98], [a + 1 / n, 0.955, 0.6]]) prof.push([R(t) * k, L * t, s]); }
    const G = ruinLathe(prof, seg, (a, y, r, j) => {
      const fl = j % 3 ? 0.93 : 1, ch = Math.max(0, fnoise(Math.cos(a) * 1.7 + ph, y * 0.9 + ph, Math.sin(a) * 1.7) - 0.68) * 0.75, top = o.jag && y > L - 0.01 ? (fnoise(Math.cos(a) * 1.3 + ph, 3, Math.sin(a) * 1.3) - 0.5) * 1.5 - 0.25 : o.jag && y > L - 0.7 ? -0.12 : 0;
      return [r * (fl - ch), (j % 3 ? 0.86 : 1.04) * (1 - ch * 1.3) * (0.88 + 0.24 * fnoise(ph, y * 0.8, a)), top];
    });
    this.ruinPut('stone', G, x, y0, z, o.c || RUIN_COL.stone, { base: o.g, r: [o.tx || 0, 0, o.tz || 0] });
  },
  ruinColBase(x, z, y, r) { this.ruinBlk(x, y, z, r * 2.6, 0.26, r * 2.6, RUIN_COL.dark, { base: y }); this.ruinPut('stone', ruinLathe([[r * 1.2, 0, 0.7], [r * 1.27, 0.07], [r * 1.24, 0.16], [r * 1.08, 0.2, 0.7], [r * 1.12, 0.25], [r * 1.0, 0.3, 0.7]], 24, null, false), x, y + 0.26, z, RUIN_COL.stone); },
  ruinColumn(x, z, h, r, o = {}) {
    this.boxCol(x, z, r * 2.6, r * 2.6, 0.5); this.col(x, z, r * 1.3, h);
    const y = this.gy(x, z); this.ruinColBase(x, z, y, r); this.ruinShaft_(x, z, y + 0.55, y + h - 0.95, r, r * 0.86, h, { g: y });
    // 柱頭：輪・花のように開く鉢・四角い板・猫の耳
    this.ruinPut('stone', ruinLathe([[r * 0.86, 0, 0.6], [r * 0.98, 0.05], [r * 0.98, 0.12], [r * 0.88, 0.16, 0.65], [r * 0.95, 0.28, 0.9], [r * 1.24, 0.5], [r * 1.26, 0.56]], 24, (a, yy, q) => yy > 0.2 ? q * (1 + 0.05 * Math.cos(a * 8)) : q, false), x, y + h - 0.97, z, RUIN_COL.pale);
    this.ruinBlk(x, y + h - 0.42, z, r * 2.6, 0.42, r * 2.6, RUIN_COL.pale);
    if (o.ears !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.ruinPut('stone', RUIN_EAR(), x + sx * r * 0.82, y + h - 0.02, z + sz * r * 0.82, RUIN_COL.pale, { s: [r * 0.62, r * 1.05, r * 0.62], r: [sz * 0.12, Math.PI / 4, -sx * 0.12] });
  },
  ruinBrokenCol(x, z, h, fallen) {
    if (this.inBattleView(x, z, fallen ? Math.min(h / 2, 2) : 0.75)) { this.r(); return; }
    const y = this.gy(x, z), q = ruinHash(x, z, 31);
    if (fallen) {
      // 倒れて、石ごとにばらけた柱（向きと当たり判定は、もとの柱と同じ）
      const ry = this.r() * 3, ax = -Math.cos(ry), az = Math.sin(ry), n = Math.max(2, Math.round(h / 1.1)), L = h / n; this.col(x, z, Math.min(h / 2, 2));
      for (let i = 0; i < n; i++) { const e = ruinHash(x + i, z, 32) - 0.5, t = (i + 0.5) * L - h / 2 + e * 0.12, seg = GFX.low ? 20 : 30, G = ruinDrum(L * (0.9 + e * 0.08), 0.57 - i * 0.012, seg, Math.floor(q * 9) + i); this.ruinPut('stone', G, x + ax * t - az * e * 0.24, y + 0.47 - (i === n - 1 ? 0.06 : 0), z + az * t + ax * e * 0.24, RUIN_COL.stone, { base: y, r: [0, ry + e * 0.22, Math.PI / 2 + e * 0.05] }); }
      this.ruinChips(x, z, Math.min(h / 2, 2) * 0.95, 5, 0.22); return;
    }
    this.col(x, z, 0.6, h); this.r(); this.ruinColBase(x, z, y, 0.58);
    const lean = (q - 0.5) * 0.05; this.ruinShaft_(x, z, y + 0.5, y + h, 0.58, 0.52, h, { g: y, jag: true, tx: lean, tz: -lean });
    this.ruinChips(x, z, 1.0, 4 + Math.floor(q * 4), 0.24);
    if (q < 0.45 && h > 2 && this.v.ruin.out) this.ruinIvyAround(x, z, y + h * (0.55 + q), 0.6, h * 0.5);
  },

  // ---- 猫の像 ----
  ruinCat(x, y, z, ry, s, o = {}) {
    const G = ruinSculpt(o.pose || 'sit', s < 0.4 ? 0.105 : s < 0.8 ? 0.085 : GFX.low ? 0.075 : 0.058),   // 小さい像ほど粗く
       c = Math.cos(ry), n = Math.sin(ry), at = (a, b, d) => [x + (c * a + n * d) * s, y + b * s, z + (-n * a + c * d) * s];
    this.ruinPut('stone', G, x, y, z, o.c || RUIN_COL.pale, { r: [o.tx || 0, ry, o.tz || 0], s: o.sc ? o.sc.map(q => q * s) : s });
    if (o.pose && o.pose !== 'sit') return;
    if (o.eye) for (const d of [-1, 1]) { const [a, b, e] = at(d * 0.165, 1.2, 0.395); this.mg(this.glow(o.eye, 2.2), new THREE.SphereGeometry(1, 10, 8), a, b, e, [0, ry + d * 0.32, 0], [0.056 * s, 0.075 * s, 0.026 * s]); }
    else for (const d of [-1, 1]) { const [a, b, e] = at(d * 0.17, 1.2, 0.402); this.ruinPut('stone', ruinArc(), a, b, e, RUIN_COL.shade, { r: [0, ry + d * 0.34, 0], s, k: 0.6 }); }
    if (o.collar) { const [a, b, e] = at(0, 0.83, 0.075); this.ruinPut('stone', ruinTorus(), a, b, e, RUIN_COL.bronze, { r: [0.16, ry, 0], s: [0.3 * s, 0.3 * s, 0.27 * s] }); const [u, v, w] = at(0, 0.755, 0.37); this.mg(this.glow(o.collar, 1.5), new THREE.OctahedronGeometry(1, 0), u, v, w, [0, ry, 0], [0.05 * s, 0.075 * s, 0.035 * s]); }
  },
  ruinCatStatue(x, z, ry, s, eye, o = {}) {
    this.boxCol(x, z, 1.1 * s, 1.1 * s, 0.5 * s, ry); const y = this.gy(x, z);
    this.ruinBlk(x, y, z, 1.18 * s, 0.17 * s, 1.18 * s, RUIN_COL.dark, { r: [0, ry, 0], base: y }); this.ruinBlk(x, y + 0.17 * s, z, 1.0 * s, 0.24 * s, 1.0 * s, RUIN_COL.stone, { r: [0, ry, 0], base: y }); this.ruinBlk(x, y + 0.41 * s, z, 1.14 * s, 0.1 * s, 1.14 * s, RUIN_COL.pale, { r: [0, ry, 0], v: 0.03 });
    this.ruinCat(x, y + 0.505 * s, z, ry, s * 0.99, { eye, collar: eye && RUIN_COL.teal, ...o });
  },

  // ---- つた：(x, y, z) から、外向き (nx, nz) の面にそって L 垂れる ----
  ruinVine(x, y, z, nx, nz, L, o = {}) {
    const rx = nz, rz = -nx, ph = ruinHash(x, z + y, 40) * 6.28, n = Math.ceil(L / (GFX.low ? 0.16 : 0.075)), out = o.out ?? 0.05, G = ruinLeaf(); let px = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n * L, sw = Math.sin(t * 1.9 + ph) * 0.12 * Math.min(1, t), q = ruinHash(x + i * 0.37, z + i, 41), X = x + rx * sw, Zz = z + rz * sw, e = (i % 2 ? 1 : -1) * (0.03 + q * 0.11), s = (0.07 + q * 0.075) * (1 - 0.5 * i / n);
      this.ruinPut('leaf', G, X + rx * e + nx * (out + q * 0.05), y - t, Zz + rz * e + nz * (out + q * 0.05), ['#5c8a3a', '#74a24a', '#46702e', '#86ac52'][i % 4], { r: [0.5 - q * 0.7, Math.atan2(nx, nz) + (q - 0.5) * 1.2, (q - 0.5) * 2.4], s, k: 0.72 + 0.4 * q });
      if (px) { const d = [X - px[0], -L / n, Zz - px[1]], l = Math.hypot(...d); this.ruinPut('leaf', ruinTwig(), (X + px[0]) / 2 + nx * out * 0.5, y - t + L / n / 2, (Zz + px[1]) / 2 + nz * out * 0.5, '#5a4a2c', { r: [0, 0, (d[0] * rx + d[2] * rz) / l * 0.6], s: [1, l, 1] }); } px = [X, Zz];
    }
  },
  ruinIvyAround(x, z, y, r, L) { for (let i = 0; i < 5; i++) { const a = ruinHash(x + i, z, 42) * 6.28, c = Math.cos(a), s = Math.sin(a); this.ruinVine(x + c * r * 0.97, y - i * 0.13, z + s * r * 0.97, c, s, L * (0.5 + 0.5 * ruinHash(x, z + i, 43)), { out: 0.03 }); } },

  // ---- 神殿の正面（位置と当たり判定・扉口の大きさは、もとの ruinsTemple と同じ） ----
  ruinTemple(x0, z0) {
    const y = this.gy(x0, z0 + 1), W = 36, H = 12, D = 14, door = 6, dh = 7, side = (W - door) / 2, C = RUIN_COL, B = (x, yy, z, w, h, d, c, o) => this.ruinBlk(x0 + x, y + yy, z0 + z, w, h, d, c, o), T = '#e0dccf';
    for (const s of [-1, 1]) {
      const cx = s * (door / 2 + side / 2); this.colBox(x0 + cx, z0 - D / 2, side / 2, D / 2, H + 6);
      B(cx, 0, -D / 2, side, H, D, T, { kind: 'block', v: 0.02 }); B(cx + s * 0.05, 0, -D / 2 + 0.1, side + 0.1, 0.7, D + 0.36, C.stone, { base: y }); B(cx + s * 0.03, 0.7, -D / 2 + 0.05, side + 0.06, 0.3, D + 0.2, C.dark);
      B(cx, H - 2.1, 0.05, side, 0.22, 0.3, C.pale); this.ruinBand(x0 + cx, y + H - 1.9, z0 + 0.09, side, 1.25); B(cx, H - 0.62, 0.05, side, 0.24, 0.34, C.pale);
      // 角の付け柱と、壁のくぼみに立つ猫
      for (const u of [door / 2 + 0.95, W / 2 - 0.7]) { B(s * u, 1, 0.12, 1.15, H - 3.1, 0.34, C.stone, { base: y }); B(s * u, H - 2.5, 0.16, 1.4, 0.45, 0.5, C.pale); }
      for (const u of [8, 13]) { B(s * u, 1.9, 0.02, 2.0, 3.5, 0.12, C.shade, { k: 0.75 }); for (const e of [-1, 1]) B(s * u + e * 1.05, 1.6, 0.14, 0.32, 4, 0.36, C.pale); B(s * u, 1.5, 0.25, 2.5, 0.3, 0.7, C.stone); B(s * u, 5.45, 0.16, 2.7, 0.36, 0.44, C.pale); this.ruinCat(x0 + s * u, y + 1.8, z0 + 0.42, 0, 1.25, { sc: [1, 1.12, 0.62] }); }
    }
    B(0, dh, -D / 2, door, H - dh, D, T, { kind: 'block', v: 0.02 });
    // 扉の奥の通路（暗い石）と、突き当たりの光
    const inn = '#6a6050'; B(0, 0, -D + 2.5, door, 0.03, 5, inn, { v: 0 }); B(0, 0, -D + 0.3, door, dh, 0.6, inn, { kind: 'block', v: 0 }); B(0, dh - 0.02, -D / 2, door, 0.3, D, C.shade, { v: 0 });
    for (const s of [-1, 1]) for (const zz of [-3, -7, -11]) { B(s * (door / 2 - 0.14), 0, zz, 0.3, dh, 0.7, C.dark, { base: y }); B(0, dh - 0.55, zz, door, 0.5, 0.7, C.dark); }
    this.mg(this.glow(C.teal, 0.55), new THREE.PlaneGeometry(1.5, dh * 0.66), x0, y + dh * 0.42, z0 - D + 0.63);
    // 敷石（足がうまらないよう、ごく薄く）
    for (let k = 0; k < 2; k++) B(0, 0, 1.2 - k * 0.5, W + 2 - k * 2, 0.04 + k * 0.04, 1.6, k ? C.stone : C.dark, { v: 0.02, kind: 'block' });
    // 前の六本の柱と、柱の上のけた・浮き彫りの帯・軒
    for (const cx of [-15.5, -10.5, -5.5, 5.5, 10.5, 15.5]) this.ruinColumn(x0 + cx, z0 + 1.6, H, 0.85, { ears: false });
    const F = 2.75, dp = D + F, mz = (F - D) / 2; B(0, H, mz, W + 1.6, 0.55, dp, C.stone); B(0, H + 0.55, mz, W + 1.2, 1.15, dp - 0.4, C.dark, { v: 0.02 }); this.ruinBand(x0, y + H + 0.58, z0 + F - 0.18, W + 1.2, 1.1);
    B(0, H + 1.7, mz + 0.1, W + 2.4, 0.26, dp + 0.5, C.pale); B(0, H + 1.96, mz + 0.15, W + 3, 0.24, dp + 0.8, C.stone);
    // 三角の破風：くぼんだ面に樹と猫の浮き彫り、ふちどり、両はしと頂の飾り（猫の耳のような形）
    const yb = H + 2.2, hw = (W + 2.6) / 2, ph = 5.4, sl = Math.hypot(hw, ph), an = Math.atan2(ph, hw), zf = F + 0.1;
    { const sh = new THREE.Shape(); sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(0, ph); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: dp - 1, bevelEnabled: false }); g.translate(0, 0, -(dp - 1)); this.ruinPut('block', ruinFrom(g), x0, y + yb, z0 + zf - 0.4, T);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26 * 0.2), new THREE.MeshStandardMaterial({ map: ruinGableTex(), transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x0, y + yb + 0.1 + 2.6 * 0.98, z0 + zf - 0.38); m.receiveShadow = true; this.scene.add(m); }
    for (const s of [-1, 1]) {
      for (const [dz, th, w, c] of [[0, 0.5, 0.9, C.pale], [0.1, 0.24, 1.2, C.stone]]) this.ruinPut('stone', ruinBlockGeo(sl + 0.7, th, w, 0.06), x0 + s * hw / 2 + s * -0.05, y + yb + ph / 2 + 0.2 + (dz ? 0.36 : 0), z0 + zf - 0.2 + dz, c, { r: [0, 0, -s * an] });
      // 屋根の石板（段ごとに重なる）
      for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; this.ruinPut('stone', ruinBlockGeo(sl / 7 + 0.22, 0.2, dp - 0.3, 0.05), x0 + s * hw * (1 - t), y + yb + ph * t + 0.42, z0 + mz - 0.2, i % 2 ? C.dark : C.stone, { r: [0, 0, -s * (an - 0.05)], k: 0.9 }); }
      this.ruinPut('stone', RUIN_EAR(), x0 + s * (hw - 0.7), y + yb + 0.3, z0 + zf - 0.3, C.pale, { s: [1.5, 2.7, 1.0], r: [0, Math.PI / 4, -s * 0.16] });
    }
    this.ruinBlk(x0, y + yb + ph + 0.1, z0 + zf - 0.5, 1.5, 0.7, 1.2, C.pale); this.ruinCat(x0, y + yb + ph + 0.78, z0 + zf - 0.5, 0, 1.55, { collar: C.teal });
    // 扉のまわり：段のついた枠・猫の耳のまぐさ・紋章の円盤
    for (const s of [-1, 1]) { B(s * (door / 2 + 0.24), 0, 0.2, 0.5, dh + 0.2, 0.5, C.pale, { base: y }); this.mg(this.glow(C.teal, 1.3), new THREE.BoxGeometry(0.08, dh - 0.9, 0.04), x0 + s * (door / 2 + 0.24), y + dh / 2 + 0.1, z0 + 0.46); }
    B(0, dh + 0.2, 0.22, door + 1.7, 0.62, 0.66, C.pale); B(0, dh + 0.82, 0.24, door + 2.1, 0.22, 0.82, C.stone); this.mg(this.glow(C.teal, 1.3), new THREE.BoxGeometry(door - 0.4, 0.08, 0.04), x0, y + dh + 0.5, z0 + 0.56);
    for (const s of [-1, 1]) this.ruinPut('stone', RUIN_EAR(), x0 + s * 3.3, y + dh + 1.02, z0 + 0.24, C.pale, { s: [0.75, 1.2, 0.5], r: [0, Math.PI / 4, -s * 0.12] });
    { const G = ruinLathe([[1.62, 0, 0.7], [1.66, 0.2], [1.5, 0.3], [1.42, 0.22, 0.7], [0.01, 0.2]], 40, null, false); this.ruinPut('stone', G, x0, y + dh + 2.95, z0, C.pale, { r: [Math.PI / 2, 0, 0] });
      const m = new THREE.Mesh(new THREE.CircleGeometry(1.36, 40), ruinCrestMat()); m.position.set(x0, y + dh + 2.95, z0 + 0.225); this.scene.add(m); }
    // つたと、落ちた石
    for (const [u, L] of [[-17.6, 5], [-16.6, 3.2], [-13.2, 2.1], [-3.8, 1.6], [6.9, 2.4], [12.1, 3.4], [13, 2.2], [17.1, 5.6], [17.8, 4]]) for (const e of [0, 0.34]) this.ruinVine(x0 + u + e, y + H + 1.9 - e, z0 + F + 0.42, 0, 1, L * (1 - e), { out: 0.02 });
    for (const [u, s] of [[-17, 0.5], [-13, 0.3], [13.2, 0.36], [16.8, 0.6]]) this.ruinChips(x0 + u, z0 + 0.9, 0.5, 4, s);
    for (const s of [-1, 1]) this.ruinGlow(x0 + s * 2.6, z0 + 1.2, C.teal, 0.8, 4.5);
  },
  // 浮き彫りの帯（正面が +Z。左のはしからの長さを絵に合わせる）
  ruinBand(x, y, z, w, h) {
    const M = this.v.ruin.mats; M.band = M.band || ruinMat(this.v.ruin, 'frieze', '#b4a884', '#cbbd96'); const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, k = w / (h * 8.4); for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * k); this.mg(M.band, g, x, y + h / 2, z);
  },

  // ---- 壁画：彫った石の枠に、しっくいの絵 ----
  ruinMural(x, z, ry, kind) {
    const nx = Math.sin(ry), nz = Math.cos(ry), rx = nz, rz = -nx, w = 6, h = 3.85, y0 = this.gy(x, z) + 0.62, C = RUIN_COL, B = (u, y, w0, h0, d, c, out = 0) => this.ruinBlk(x + rx * u + nx * out, y0 + y, z + rz * u + nz * out, w0, h0, d, c, { r: [0, ry, 0], v: 0.04 });
    this.boxCol(x, z, 5.5, 0.3, 4.05, ry);
    B(0, -0.62, w + 1.5, 0.32, 0.72, C.dark, 0.06); B(0, -0.3, w + 1.1, 0.3, 0.52, C.stone, 0.06);
    for (const s of [-1, 1]) { B(s * (w / 2 + 0.24), 0, 0.46, h, 0.4, C.pale, 0.02); B(s * (w / 2 + 0.24), h, 0.62, 0.26, 0.5, C.stone, 0.03); this.ruinPut('stone', RUIN_EAR(), x + rx * s * (w / 2 + 0.24) + nx * 0.05, y0 + h + 0.55, z + rz * s * (w / 2 + 0.24) + nz * 0.05, C.pale, { s: [0.42, 0.62, 0.3], r: [0, ry + Math.PI / 4, 0] }); }
    B(0, h, w, 0.24, 0.3, C.pale, 0.02); B(0, h + 0.24, w + 1.1, 0.16, 0.56, C.stone, 0.03);
    const tex = ruinMuralTex(kind), m = this.mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.16, roughness: 0.95 }), x + nx * 0.1, y0 - this.gy(x, z) + h / 2, z + nz * 0.1, { ry, noShadow: true }); m.receiveShadow = true;
    // 両わきの火皿の明かりが、絵を照らす
    for (const s of [-1, 1]) this.ruinCandle(x + rx * s * (w / 2 + 0.95) + nx * 0.2, z + rz * s * (w / 2 + 0.95) + nz * 0.2, 1.75, nx, nz, 1.05, 6.5);
  },
  // 壁の火皿：石のうで木と、小さな炎
  ruinCandle(x, z, y, nx, nz, I = 1, R = 5) {
    const g = this.gy(x, z), ry = Math.atan2(nx, nz); this.ruinBlk(x - nx * 0.06, g + y - 0.3, z - nz * 0.06, 0.2, 0.26, 0.34, RUIN_COL.dark, { r: [0, ry, 0], v: 0.04 });
    this.ruinPut('stone', ruinLathe([[0.06, 0, 0.6], [0.2, 0.08], [0.24, 0.16], [0.2, 0.15, 0.6], [0.02, 0.1, 0.5]], 14, null, false), x, g + y - 0.06, z, RUIN_COL.bronze);
    this.mg(this.glow(RUIN_COL.amber, 1.9), new THREE.LatheGeometry([[0, 0], [0.055, 0.05], [0.05, 0.13], [0, 0.32]].map(p => new THREE.Vector2(...p)), 8), x, g + y + 0.03, z);
    this.ruinGlow(x + nx * 0.5, z + nz * 0.5, '#ffb45e', I, R);
  },
  // 壁のほこら：二本の付け柱・猫の耳のまぐさ・暗いくぼみに、小さな猫の像と火
  ruinNiche(x, z, nx, nz, o = {}) {
    const g = this.gy(x, z), ry = Math.atan2(nx, nz), rx = nz, rz = -nx, C = RUIN_COL, B = (u, y, w, h, d, c, k) => this.ruinBlk(x + rx * u + nx * d / 2, g + y, z + rz * u + nz * d / 2, w, h, d, c, { r: [0, ry, 0], v: 0.03, k });
    B(0, 1.1, 1.0, 1.55, 0.05, C.shade, 0.6); for (const s of [-1, 1]) B(s * 0.6, 0.95, 0.22, 1.75, 0.26, C.pale); B(0, 0.78, 1.7, 0.2, 0.42, C.stone); B(0, 2.68, 1.6, 0.2, 0.34, C.pale);
    for (const s of [-1, 1]) this.ruinPut('stone', RUIN_EAR(), x + rx * s * 0.55 + nx * 0.17, g + 2.86, z + rz * s * 0.55 + nz * 0.17, C.pale, { s: [0.3, 0.42, 0.2], r: [0, ry + Math.PI / 4, 0] });
    this.ruinCat(x + nx * 0.22, g + 0.98, z + nz * 0.22, ry, 0.66, { sc: [1, 1, 0.5] });
    if (o.fire !== false) { for (const s of [-1, 1]) { const px = x + rx * s * 0.4 + nx * 0.32, pz = z + rz * s * 0.4 + nz * 0.32; this.ruinBlk(px, g + 0.98, pz, 0.09, 0.12, 0.09, '#f0e2c0', { v: 0.02 }); this.mg(this.glow(C.amber, 1.9), new THREE.LatheGeometry([[0, 0], [0.028, 0.025], [0.026, 0.07], [0, 0.17]].map(p => new THREE.Vector2(...p)), 6), px, g + 1.11, pz); } this.ruinGlow(x + nx * 0.6, z + nz * 0.6, '#ffb45e', 0.95, 4.6); }
  },
  // つぼ：壁ぎわに、大きさのちがう二〜三個
  ruinUrns(x, z, nx, nz) {
    const rx = nz, rz = -nx, n = 2 + Math.floor(ruinHash(x, z, 50) * 2), put = this.ruinUrnAt = this.ruinUrnAt || []; let u = -0.45;
    if (put.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.7)) return;   // 角の両側から、二組はつめこまない
    for (let i = 0; i < n; i++) {
      const q = ruinHash(x + i, z, 51), s = 0.55 + q * 0.42, dn = i === n - 1 && q < 0.4, r = (dn ? 0.62 : i % 2 ? 0.44 : 0.33) * s;   // 倒れたつぼは、長さの半分をとる
      const [px, pz] = this.ruinClear(x + rx * u + nx * (0.24 + r), z + rz * u + nz * (0.24 + r), r + 0.03, put); u += 0.36 + s * 0.16; put.push([px, pz, r]);
      const g = this.gy(px, pz), c = ['#b0704a', '#9c8a66', '#7d6a58', '#5f8078'][Math.floor(q * 4)], G = i % 2 ? RUIN_URN[0]() : RUIN_URN[1]();
      if (!dn) { this.ruinPut('stone', G, px, g, pz, c, { s, r: [0, q * 6, 0], base: g }); continue; }
      // 倒れたつぼ：壁にそって、口を外へ向けてころがる
      const a = Math.atan2(rx, rz) + (q - 0.2) * 1.2, e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.1, a, 0, 'YXZ')));
      this.ruinPut('stone', G, px - Math.sin(a) * 0.55 * s, g + (i % 2 ? 0.37 : 0.29) * s, pz - Math.cos(a) * 0.55 * s, c, { s, r: [e.x, e.y, e.z], base: g });
    }
  },
  // 半径 r の物が、壁の足もとの石・付け柱・ほかの物（put：[x, z, r]）にもぐらない所まで、押し出す
  ruinClear(x, z, r, put = []) {
    const T = this.T, h = CELL / 2, pils = this.v.ruin.pils;
    const box = (bx, bz, hw, hd, m) => {
      const cx = Math.max(bx - hw, Math.min(bx + hw, x)), cz = Math.max(bz - hd, Math.min(bz + hd, z)), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= m) return;
      if (d > 1e-4) { x = cx + dx / d * m; z = cz + dz / d * m; return; }
      const ox = hw - Math.abs(x - bx), oz = hd - Math.abs(z - bz); if (ox < oz) x += Math.sign(x - bx || 1) * (ox + m); else z += Math.sign(z - bz || 1) * (oz + m);
    };
    for (let k = 0; k < 6; k++) {
      for (const [a, b, q] of put) { const d = Math.hypot(x - a, z - b) || 1e-3; if (d < q + r) { x = a + (x - a) / d * (q + r); z = b + (z - b) / d * (q + r); } }
      for (const [a, b, hw, hd] of pils) if (Math.abs(a - x) < 2 && Math.abs(b - z) < 2) box(a, b, hw, hd, r);
      const i = T.at(x, z), c0 = T.colOf(i), r0 = T.rowOf(i);
      for (let c = c0 - 1; c <= c0 + 1; c++) for (let w = r0 - 1; w <= r0 + 1; w++) { const j = T.idx(c, w); if (j < 0 || T.kind[j] <= TK.WINDOW) box(T.cx(c), T.cz(w), h, h, r + 0.2); }
    }
    return [x, z];
  },
  // 天井の割れ目からさしこむ日ざし：床に光だまり、割れ目からつた、光の下に草と、落ちた石
  ruinSun(x, z, w = 1.5, o = {}) {
    const g = this.gy(x, z), top = this.T.ceilOf(this.T.at(x, z)) - 0.04, dx = o.dx ?? 1.6, dz = o.dz ?? -1.1, mat = this.mc.ruinSun || (this.mc.ruinSun = (() => { const m = lightShaftMat(RUIN_COL.sun, 1); m.uniforms.op.value = 0.17; return m; })()), P = [], N = [], U = [], I = [];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4 + 0.3, c = Math.cos(a), s = Math.sin(a), n0 = P.length / 3; for (const [e, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const r = w * (v ? 0.5 : 0.95) * e; P.push(x + c * r + (v ? -dx : 0), v ? top - g : 0.02, z + s * r + (v ? -dz : 0)); N.push(-s, 0, c); U.push((e + 1) / 2, v); } I.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); const m = new THREE.Mesh(geo, mat); m.position.y = g; m.renderOrder = 4; if (!this.inBattleView(x, z, w)) this.scene.add(m);   // 戦闘の背景では、敵や味方にかかる光の筋は出さない
    // 天井の割れ目（空の明るさ）
    const hx = x - dx, hz = z - dz, sh = new THREE.Shape(); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, r = w * (0.42 + 0.3 * ruinHash(x + i, z, 60)); sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } sh.closePath(); this.mg(this.glow('#eaf4e4', 1.5), new THREE.ShapeGeometry(sh), hx, top, hz, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4, c = Math.cos(a), s = Math.sin(a); this.ruinVine(hx + c * w * 0.55, top, hz + s * w * 0.55, c, s, 0.7 + 1.9 * ruinHash(x, z + i, 61), { out: 0 }); }
    this.ruinGlow(x, z, RUIN_COL.sun, 1.15, w * 2.6); this.ruinGlow(x, z, RUIN_COL.sun, 0.35, w * 6);
    if (o.bare) return; this.ruinChips(x, z, w * 0.7, 6, 0.24);
    for (let i = 0; i < (GFX.low ? 6 : 14); i++) { const a = ruinHash(x + i, z, 62) * 6.28, d = w * Math.sqrt(ruinHash(x, z + i, 63)) * 0.95, q = ruinHash(x + i, z + i, 64); this.put('tuft', x + Math.cos(a) * d, g - 0.02, z + Math.sin(a) * d, [0.7 + q * 0.4, 0.45 + q * 0.5, 0.7 + q * 0.4], [0, q * 6, 0], ['#7d9a4a', '#94ac58', '#668840'][i % 3]); }
  },
  // 壁や天井を破って下りてくる、にゃんだーの樹の根：壁の (x, z)・内向き (nx, nz)。上 y1 から床へ
  ruinRoot(x, z, nx, nz, r, o = {}) {
    const g = this.gy(x, z), rx = nz, rz = -nx, ph = ruinHash(x, z, 70) * 6.28, y1 = o.y1 ?? 7.9, side = o.side ?? (ruinHash(x, z, 71) - 0.5) * 3.4, foot = o.foot ?? 0.5, C = (t, q) => { const e = t * t, u = side * e + Math.sin(t * 8 + ph) * 0.24 * (1 - t * 0.4), d = 0.06 + r * 0.55 + Math.sin(t * 6 + ph * 2) * r * 0.35 + Math.max(0, t - 0.86) * foot * 6; q[0] = x + rx * u + nx * d; q[1] = g + y1 * (1 - t) - Math.max(0, t - 0.9) * 2.5 * r * 2; q[2] = z + rz * u + nz * d; return q; };
    const n = Math.max(8, Math.round(y1 * (GFX.low ? 1.4 : 2.4))), ts = Array.from({ length: n + 1 }, (_, i) => i / n), rs = GFX.low ? 7 : 10;
    this.rootTube(C, (t, j) => { const f = j / rs * 6.283, lob = 1 + 0.12 * Math.sin(3 * f + ph) + 0.05 * Math.sin(5 * f); return { r: r * (1.05 - 0.45 * t) * lob * (0.92 + 0.16 * Math.sin(t * 13 + ph)), lob }; }, ts, rs, { twist: 0.22, uRep: 2, vLen: 2.6, tint: 1.05, r, open: true });
  },

  // 屋内の壁ぎわのしたく：ほこら・つぼ・根・つた・くずれた石。壁から 0.5m の中だけに置く（当たり判定はなし）。keep：[x, z, 半径]
  ruinDressing(o = {}) {
    const T = this.T, Z = this.zone, H = ruinHash, keep = [...(o.keep || []), ...(Z.notes || []).map(n => [...n.at, 3.2]), ...(Z.chestAt || []).map(c => [...c, 1.5]), [...Z.anchor, 1.8], ...((Z.timeShift || {}).crystals || []).map(c => [c[0], c[1], 1.4]), ...Object.values(T.exits).map(E => [E.inner.x, E.inner.z, 4.2])];
    const cols = this.v.colliders.map(c => c.box ? [c.x, c.z, Math.max(c.hw, c.hd)] : [c.x, c.z, c.r]), free = (x, z, r) => !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + r) && !cols.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + r), solid = i => i < 0 || T.kind[i] <= TK.WINDOW, last = [];
    for (let i = 0; i < T.kind.length; i++) {
      if (T.kind[i] !== TK.FLOOR || T.ch[i] === 'R' || T.ch[i] === 'A') continue; const c = T.colOf(i), r = T.rowOf(i), cx = T.cx(c), cz = T.cz(r), y = T.h[i];
      for (const [dc, dr] of DIR4) {
        if (!solid(T.idx(c + dc, r + dr))) continue; const ex = cx + dc, ez = cz + dr, nx = -dc, nz = -dr, along = dr ? c : r, q = H(ex, ez, 80), flat = [-1, 1].every(s => { const a = T.idx(c + (dr ? s : 0), r + (dc ? s : 0)), b = T.idx(c + dc + (dr ? s : 0), r + dr + (dc ? s : 0)); return !solid(a) && T.kind[a] === TK.FLOOR && solid(b); });
        const nearL = d => last.some(p => Math.hypot(p[0] - ex, p[1] - ez) < d);
        // 付け柱（4 の倍数の辺のはし）のあいだに、ほこら
        if (flat && along % 4 === 1 && q < 0.42 && free(ex, ez, 1) && !nearL(6.5)) { const u = 1; this.ruinNiche(ex + (dr ? u : 0) * 1, ez + (dc ? u : 0) * 1, nx, nz); last.push([ex, ez]); }
        else if (!flat && q < 0.24 && free(ex, ez, 0.7)) this.ruinUrns(ex, ez, nx, nz);
        else if (q > 0.93 && free(ex, ez, 1.2) && !nearL(3)) { this.ruinRoot(ex, ez, nx, nz, 0.13 + H(ex, ez, 81) * 0.13); if (H(ex, ez, 82) < 0.6) this.ruinRoot(ex + (dr ? 0.5 : 0), ez + (dc ? 0.5 : 0), nx, nz, 0.07 + H(ex, ez, 83) * 0.05); last.push([ex, ez]); }
        else if (q > 0.84 && free(ex, ez, 1.4)) for (let k = 0; k < 3; k++) this.ruinVine(ex + (dr ? 1 : 0) * (k - 1) * 0.5, y + RUIN_FZ + 1.36, ez + (dc ? 1 : 0) * (k - 1) * 0.5, nx, nz, 1.2 + 2.2 * H(ex + k, ez, 84), { out: 0.34 - 0.02 * k });
        if (H(ex, ez, 85) < 0.34) for (let k = 0; k < 2; k++) { const e = H(ex + k, ez, 86), s = 0.1 + e * e * 0.3, u = (H(ex, ez + k, 87) - 0.5) * 1.7, x = ex + (dr ? u : 0) + nx * (0.22 + s * 0.4), z = ez + (dc ? u : 0) + nz * (0.22 + s * 0.4); if (free(x, z, 0.1)) this.ruinPut('stone', ruinBlockGeo(1, 0.7, 0.8, 0.12), x, y + s * 0.24, z, e < 0.5 ? RUIN_COL.stone : RUIN_COL.dark, { s, r: [(e - 0.5) * 0.7, e * 9, (u) * 0.4], base: y - 0.2 }); }
      }
    }
  },
  // 屋外の草の束（草の濃い所だけ）
  ruinGrass(o = {}) { const R = this.v.ruin, r = seeded(hashStr((this.v.zoneId || '') + ':rg')); this.lushGrass({ cm: R.cm, dens: o.dens ?? 0.34, cols: ['#6f8f3e', '#86a24c', '#5d7f38', '#a0ac5a'].map(c => new THREE.Color(c)), skip: (x, z) => R.grassAt(x, z) < 0.42 + r() * 0.3 || (o.skip && o.skip(x, z)) }); },
});
const ruinCol = {}, RUIN_G = {}, ruinMemo = (k, fn) => () => RUIN_G[k] || (RUIN_G[k] = fn());
// 猫の耳（四角錐。底が 0、高さ 1）・つたの葉・つたの茎・閉じた目・首輪・つぼ・折れた柱の一段
const RUIN_EAR = ruinMemo('ear', () => { const g = new THREE.ConeGeometry(0.7, 1, 4, 1).toNonIndexed(); g.translate(0, 0.5, 0); g.computeVertexNormals(); return ruinFrom(g); });
const ruinLeaf = ruinMemo('leaf', () => ({ p: [0, 0.9, 0, -0.95, 0.5, 0.16, -0.62, -0.5, 0.1, 0, -1.1, -0.1, 0.62, -0.5, 0.1, 0.95, 0.5, 0.16], n: [0, 0.4, 0.9, -0.4, 0.4, 0.8, -0.4, 0.2, 0.9, 0, 0.1, 1, 0.4, 0.2, 0.9, 0.4, 0.4, 0.8], c: [0.8, 1.1, 1, 0.9, 1, 1.1], ix: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5] }));
const ruinTwig = ruinMemo('twig', () => ruinFrom(new THREE.CylinderGeometry(0.014, 0.014, 1.1, 3, 1, true)));
const ruinArc = ruinMemo('arc', () => { const g = new THREE.TorusGeometry(0.066, 0.014, 5, 9, Math.PI * 0.86); g.rotateZ(Math.PI * 1.07); return ruinFrom(g); });
const ruinTorus = ruinMemo('torus', () => { const g = new THREE.TorusGeometry(1, 0.16, 7, 26); g.rotateX(Math.PI / 2); return ruinFrom(g); });
const RUIN_URN = [ruinMemo('urn0', () => ruinLathe([[0.01, 0, 0.6], [0.2, 0, 0.6], [0.24, 0.03], [0.4, 0.3], [0.42, 0.48], [0.3, 0.72], [0.17, 0.82, 0.8], [0.16, 0.9], [0.24, 0.97], [0.18, 0.97, 0.5], [0.12, 0.86, 0.25]], 11)), ruinMemo('urn1', () => ruinLathe([[0.01, 0, 0.6], [0.16, 0, 0.6], [0.26, 0.12], [0.31, 0.4], [0.29, 0.44, 0.65], [0.31, 0.48], [0.27, 0.8], [0.15, 1.02, 0.85], [0.14, 1.12], [0.21, 1.18], [0.15, 1.18, 0.5], [0.1, 1.06, 0.25]], 11))];
const ruinDrum = (L, r, seg, k) => { const key = 'dr' + [L.toFixed(2), r.toFixed(3), seg, k].join(); return RUIN_G[key] || (RUIN_G[key] = (() => { const e = ruinLathe([[0.01, -L / 2, 0.7], [r * 0.93, -L / 2, 0.8], [r, -L / 2 + 0.06], [r, 0], [r, L / 2 - 0.06], [r * 0.93, L / 2, 0.85]], seg, (a, y, q, j) => { const ch = Math.max(0, fnoise(Math.cos(a) * 1.8 + k * 3.3, y * 1.4 + k, Math.sin(a) * 1.8) - 0.64) * 0.8; return q < 0.1 ? q : [q * ((j % 3 ? 0.93 : 1) - ch), (j % 3 ? 0.86 : 1.04) * (1 - ch)]; }); return e; })()); };
// 神殿の破風の浮き彫り：まん中に大きな樹、左右に、だんだん小さくなる猫たち
function ruinGableTex() {
  if (TexCache.ruin_gable) return TexCache.ruin_gable;
  const W = 1024, H = 205, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), h = W / 2;
  for (const [d, col] of [[3, 'rgba(58,48,34,.85)'], [-2.4, 'rgba(255,246,216,.95)'], [0, '#cfc19c']]) { g.save(); g.translate(d, d); g.fillStyle = g.strokeStyle = col; ruinTreeSil(g, h, H - 8, 186); [[96, 122], [190, 98], [272, 76], [342, 56], [398, 38]].forEach(([x, s]) => { ruinCatSil(g, h - x, H - 8, s, 1); ruinCatSil(g, h + x, H - 8, s, -1); }); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (TexCache.ruin_gable = t);
}
// 扉の上の紋章：石に彫った、枝が猫の顔をかこむ樹。溝がほのかに光る
function ruinCrestMat() {
  const mk = (bg, st, w) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 256); g.lineCap = g.lineJoin = 'round'; for (const [col, lw, d] of w) { g.strokeStyle = g.fillStyle = col; g.lineWidth = lw; g.save(); g.translate(d, d);
    g.beginPath(); g.arc(128, 128, 108, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(78, 92); g.lineTo(82, 50); g.lineTo(112, 72); g.quadraticCurveTo(128, 68, 144, 72); g.lineTo(174, 50); g.lineTo(178, 92); g.bezierCurveTo(192, 132, 164, 156, 128, 156); g.bezierCurveTo(92, 156, 64, 132, 78, 92); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 24, 108, 9, 0.2, 2.94); g.stroke(); g.beginPath(); g.moveTo(128, 200); g.quadraticCurveTo(128 + s * 44, 192, 128 + s * 78, 158); g.stroke(); g.beginPath(); g.moveTo(128, 232); g.quadraticCurveTo(128 + s * 18, 226, 128 + s * 40, 222); g.stroke(); } g.beginPath(); g.moveTo(128, 158); g.lineTo(128, 232); g.stroke(); g.restore(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial({ map: mk('#c4b691', 0, [['#efe3be', 10, 2], ['#5c5140', 9, 0]]), emissiveMap: mk('#000', 0, [['#8affe0', 5, 0]]), emissive: '#ffffff', emissiveIntensity: 1.1, roughness: 0.95 });
}

// ---------------- 仕掛けと、区画の目玉 ----------------
Object.assign(ZoneKit.prototype, {
  // 時の水晶で切りかわる口（地図の R・A）。形は「今」「昔」の二つの束にまとめる（切りかえは、どの口もいっしょ）
  //   R：今は、くずれ落ちた切り石と柱の山／昔は、開いた口。A：昔は、金の文様の石の門／今は、床と同じ高さの割れた石板。上のまぐさは、いつもある
  ruinTimeCell(ch, x, z, B) {
    const T = this.T, y = this.gy(x, z), h = (a, b) => ruinHash(x + a * 0.37, z - a * 0.21, 90 + b), at = (dx, dz) => T.ch[T.at(x + dx, z + dz)], solid = (dx, dz) => { const i = T.at(x + dx, z + dz); return i < 0 || T.kind[i] <= TK.WINDOW; };
    const alongX = at(2, 0) === ch || at(-2, 0) === ch, ry = alongX ? 0 : Math.PI / 2, C = RUIN_COL, P = (u, d) => alongX ? [x + u, z + d] : [x + d, z - u], top = T.ceilOf(T.at(x, z)) - y;
    const put = (into, u, yy, d, w, hh, dd, c, o = {}) => { const [a, b] = P(u, d); this.ruinBlk(a, y + yy, b, w, hh, dd, c, { r: [0, ry, 0], into, ...o }); };
    // まぐさと、その上の壁（部屋の側に少し張り出す）。口のわきの石の枠
    put(null, 0, 5, 0, 2, top - 5, 1.98, '#d6ccb0', { kind: 'block', v: 0 }); put(null, 0, 4.72, 0, 2, 0.5, 2.34, C.pale, { v: 0.03 });
    for (const s of [-1, 1]) if (alongX ? solid(s * 2, 0) : solid(0, -s * 2)) for (const f of [-1, 1]) { put(null, s * 1.16, 0, f * 1.08, 0.52, 4.72, 0.2, C.pale, { base: y }); put(null, s * 1.16, 4.62, f * 1.1, 0.72, 0.5, 0.34, C.stone); const [a, b] = P(s * 1.16, f * 1.1); this.ruinPut('stone', RUIN_EAR(), a, y + 5.1, b, C.pale, { s: [0.32, 0.5, 0.22], r: [0, ry + Math.PI / 4, 0] }); }
    if (ch === 'R') {
      // くずれ落ちた石の山：下ほど大きく、ひとつひとつかたむいて積みかさなる
      for (let k = 0; k < 13; k++) { const lay = k < 6 ? 0 : k < 10 ? 1 : 2, s = [0.95, 0.74, 0.55][lay] * (0.8 + 0.4 * h(k, 1)), u = (h(k, 2) - 0.5) * (1.7 - lay * 0.4), d = (h(k, 3) - 0.5) * (1.7 - lay * 0.45), [a, b] = P(u, d); this.ruinPut('stone', ruinBlockGeo(1, 0.66, 0.74, 0.07), a, y + [0.26, 0.86, 1.4][lay] + h(k, 4) * 0.2, b, [C.stone, C.pale, C.dark][k % 3], { s, r: [(h(k, 5) - 0.5) * 0.9, h(k, 6) * 6, (h(k, 7) - 0.5) * 0.9], base: y, into: B.now }); }
      if (h(0, 8) < 0.6) { const [a, b] = P(0.1, 0); this.ruinPut('stone', ruinDrum(1.3, 0.42, 24, 3), a, y + 1.5, b, C.stone, { r: [0.5, h(1, 8) * 6, 1.1], base: y, into: B.now }); }
      for (let k = 0; k < 6; k++) { const [a, b] = P((h(k, 9) - 0.5) * 2, (k % 2 ? 1 : -1) * (1 + h(k, 10) * 0.45)), s = 0.12 + h(k, 11) * 0.2; this.ruinPut('stone', ruinBlockGeo(1, 0.7, 0.8, 0.12), a, y + s * 0.25, b, C.dark, { s, r: [h(k, 12) - 0.5, k, h(k, 13) - 0.5], into: B.now }); }
      return;
    }
    // 昔：石の門の片側。わくと面の段、金の文様（樹の枝と、猫の耳）
    const end = alongX ? (at(2, 0) === ch ? 1 : -1) : (at(0, -2) === ch ? 1 : -1), G = (u, yy, d, w, hh, rz = 0) => { const [a, b] = P(u, d); this.ruinPut('amber', ruinBlockGeo(w, hh, 0.05, 0.01), a, y + yy, b, '#ffffff', { r: [0, ry, rz], into: B.past }); };
    put(B.past, 0, 0, 0, 1.97, 4.72, 1.3, '#b9ab86', { v: 0.02, base: y });
    for (const f of [-1, 1]) {
      for (const s of [-1, 1]) put(B.past, s * 0.84, 0, f * 0.68, 0.28, 4.72, 0.14, C.pale, { base: y, v: 0.03 }); for (const q of [0, 2.2, 4.36]) put(B.past, 0, q, f * 0.68, 1.5, 0.34, 0.14, C.pale, { v: 0.03 });
      const u = end * 0.6, e = f * 0.66; G(u, 3.3, e, 0.05, 1.5); for (const [q, a, l] of [[2.9, 0.9, 0.5], [3.3, 0.7, 0.62], [3.75, 0.9, 0.4]]) G(u - end * Math.sin(a) * l * 0.5, q + Math.cos(a) * l * 0.5, e, 0.045, l, end * a * f);
      (B.tiles = B.tiles || []).push([...P(0, f * 0.665), y + 1.28, ry + (f < 0 ? Math.PI : 0)]);
    }
    // 今：根もとだけ残った、割れた石板（上を歩くので、床とほぼ同じ高さ）と、わきに残った折れ口
    for (let k = 0; k < 4; k++) { const a = k % 2 ? 0.5 : -0.5, b = k > 1 ? 0.5 : -0.5; put(B.now, a * 0.98, 0.0, b * 0.98, 0.9 + h(k, 14) * 0.06, 0.035 + h(k, 15) * 0.02, 0.9 + h(k, 16) * 0.06, k % 3 ? C.stone : C.dark, { r: [0, ry + (h(k, 17) - 0.5) * 0.1, 0], v: 0.02 }); }
    for (let k = 0; k < 3; k++) { const q = 0.9 - k * 0.3; put(B.now, -end * 0.86, k * 0.42, (h(k, 18) - 0.5) * 0.2, 0.24, 0.42, q * 1.2, k % 2 ? C.stone : C.pale, { base: y }); }
    for (let k = 0; k < 4; k++) { const [a, b] = P(-end * (0.55 + h(k, 19) * 0.3), (h(k, 20) - 0.5) * 1.9), s = 0.1 + h(k, 21) * 0.13; this.ruinPut('stone', ruinBlockGeo(1, 0.7, 0.8, 0.12), a, y + s * 0.3, b, C.dark, { s, r: [h(k, 22), k * 2, 0.2], into: B.now }); }
  },
  // 昔の門の、金の猫の紋
  ruinGateTiles(list, parent) {
    if (!list || !list.length) return; const gs = list.map(([x, z, y, ry]) => { const g = new THREE.PlaneGeometry(1.36, 1.36); g.rotateY(ry); g.translate(x, y, z); return g; });
    parent.add(new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(gs), new THREE.MeshBasicMaterial({ map: ruinTileTex(0), color: hdr(RUIN_COL.amber, 1.2), transparent: true, depthWrite: false, toneMapped: false })));
  },
  // 時の水晶：段のついた石の台に、爪のような三本の石に抱かれた水晶（光は床と壁に焼きこむ）
  ruinTimeCrystal(x, z, k, col) {
    const y = this.gy(x, z), C = RUIN_COL; this.col(x, z, 0.7, 0.6);
    this.ruinPut('stone', ruinLathe([[0.66, 0, 0.7], [0.68, 0.06], [0.68, 0.16], [0.54, 0.2, 0.7], [0.52, 0.3], [0.34, 0.4, 0.75], [0.33, 0.5], [0.5, 0.62], [0.52, 0.7], [0.3, 0.68, 0.6]], 8), x, y, z, C.pale, { r: [0, Math.PI / 8, 0] });
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; for (const [d, h, l, t] of [[0.44, 0.84, 0.34, -0.3], [0.45, 1.12, 0.3, 0.25]]) this.ruinPut('stone', ruinBlockGeo(0.13, l, 0.16, 0.03), x + Math.cos(a) * d, y + h, z + Math.sin(a) * d, C.stone, { r: [0, -a, t] }); }
    const mat = caveCrystalMat(col, 1.5, 0.75), c = this.mesh(caveGemOne(1.45, 0.3, true, ruinHash(x, z, 95)), mat, x, 1.55, z, { noShadow: true });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 0.9), blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(3); sp.position.copy(c.position); this.scene.add(sp);
    // 見え方：f は 1 で使える（光る）、0 で使えない（暗く沈む）。白はいつも使えるので、会話で顔がかすまないよう控えめに
    const [gn, gl] = { W: [1.35, 0.36], P: [1.8, 0.9], N: [1.6, 1.9] }[k], full = new THREE.Color(col), dull = full.clone().lerp(new THREE.Color('#6a6a68'), k === 'N' ? 0.45 : 0);
    const show = f => { mat.uniforms.tint.value.lerpColors(dull, full, f); mat.uniforms.gain.value = 0.19 + (gn - 0.19) * f; mat.uniforms.lit.value = 0.7 * f; sp.visible = f > 0.01; sp.material.color.copy(hdr(col, gl * f)); };
    return { pos: V3(x, y, z), c, mat, sp, k, col, show };
  },
  // つながりの石畳の石。光る文様は、石に彫った輪（猫の顔）・肉球（始まり）・星（終わり）
  ruinStrokeTile(x, z, isS, isG) {
    this.ruinBlk(x, this.gy(x, z), z, 1.86, 0.1, 1.86, RUIN_COL.pale, { v: 0.045 }); this.ruinBlk(x, this.gy(x, z), z, 1.98, 0.03, 1.98, RUIN_COL.shade, { v: 0.01 });
    const mat = new THREE.MeshBasicMaterial({ map: ruinTileTex(isS ? 1 : isG ? 2 : 0), color: hdr('#8affe0', 0.25), transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false });
    return [mat, this.mesh(new THREE.PlaneGeometry(1.6, 1.6), mat, x, 0.112, z, { rx: -Math.PI / 2, noShadow: true })];
  },
  // 石の棺：段の台座・浮き彫りの胴・ふたの上で眠る猫
  ruinCoffin(x, z) {
    const w = 1.4, d = 2.6, y = this.gy(x, z), C = RUIN_COL; this.boxCol(x, z, w, d, 0.8);
    this.ruinBlk(x, y, z, w, 0.14, d, C.dark, { base: y }); this.ruinBlk(x, y + 0.14, z, w - 0.2, 0.44, d - 0.2, C.stone, { base: y }); this.ruinBlk(x, y + 0.58, z, w, 0.16, d, C.pale);
    for (const s of [-1, 1]) for (const q of [-0.92, -0.3, 0.3, 0.92]) this.ruinBlk(x + s * (w / 2 - 0.08), y + 0.14, z + q, 0.08, 0.44, 0.12, C.pale, { v: 0.02 });
    if (!this.inBattleView(x, z, 1.2)) this.ruinCat(x, y + 0.76, z, Math.PI, 1.12, { pose: 'sleep', c: C.pale });
    // 手向けの小さな灯り
    for (const s of [-1, 1]) { const px = x + s * 0.5, pz = z - 1.62; this.ruinPut('stone', ruinLathe([[0.05, 0], [0.12, 0.03], [0.14, 0.08], [0.02, 0.05, 0.5]], 10, null, false), px, y, pz, C.bronze); this.mg(this.glow(C.amber, 1.9), new THREE.LatheGeometry([[0, 0], [0.028, 0.03], [0.025, 0.08], [0, 0.18]].map(p => new THREE.Vector2(...p)), 6), px, y + 0.06, pz); }
    this.ruinGlow(x, z - 1.8, '#ffb45e', 0.8, 3.8);
  },
  // 宝物庫の台座：四隅に小さな猫、上に光る玉石。まわりに、昔のつぼ
  ruinTreasure(x, z) {
    const y = this.gy(x, z), C = RUIN_COL; this.boxCol(x, z, 1.2, 1.2, 1);
    this.ruinBlk(x, y, z, 1.24, 0.2, 1.24, C.dark, { base: y }); this.ruinBlk(x, y + 0.2, z, 0.92, 0.62, 0.92, C.stone, { base: y }); this.ruinBlk(x, y + 0.82, z, 1.2, 0.18, 1.2, C.pale); this.ruinBlk(x, y + 1, z, 0.6, 0.06, 0.6, C.gold);
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.ruinCat(x + a * 0.44, y + 1, z + b * 0.44, Math.atan2(a, b), 0.26);
    const g = this.mesh(caveGemOne(0.72, 0.24, true, 0.3), caveCrystalMat(C.teal, 1.5, 0.8), x, 1.5, z, { noShadow: true }); this.tick((dt, t) => { g.rotation.y += dt * 0.5; g.position.y = y + 1.5 + Math.sin(t * 1.3) * 0.03; }); this.ruinGlow(x, z, C.teal, 0.6, 5.5);
  },
  // 墓守の寝台：石の台に、わらと毛布、枕もとに小さな猫
  ruinBed(x, z) {
    const y = this.gy(x, z), C = RUIN_COL; this.boxCol(x, z, 1.4, 2.4, 0.7);
    this.ruinBlk(x, y, z, 1.4, 0.3, 2.4, C.dark, { base: y }); this.ruinBlk(x, y + 0.3, z, 1.3, 0.2, 2.3, C.stone); this.ruinBlk(x, y + 0.5, z + 0.1, 1.16, 0.12, 2.0, '#b89a5c', { v: 0.05 }); this.ruinBlk(x, y + 0.56, z + 0.42, 1.24, 0.12, 1.4, '#8a4a3a', { v: 0.05 }); this.ruinBlk(x, y + 0.57, z - 0.24, 1.25, 0.125, 0.16, '#d8b25a', { v: 0.04 }); this.ruinBlk(x, y + 0.6, z - 0.78, 0.86, 0.18, 0.42, '#d6ccb0', { v: 0.07 });
  },
  // 封印の祭壇：三段の円い壇・からみあう根の台・根に抱かれて浮かぶ玉石
  ruinAltar(x, z) {
    const y = this.gy(x, z), C = RUIN_COL; this.boxCol(x, z, 3.4, 2.2, 1.2);
    this.ruinBlk(x, y, z, 3.4, 0.24, 2.2, C.dark, { base: y }); this.ruinBlk(x, y + 0.24, z, 3.0, 0.22, 1.84, C.stone); this.ruinBlk(x, y + 0.46, z, 2.3, 0.5, 1.2, C.stone, { kind: 'stone' }); this.ruinBlk(x, y + 0.96, z, 2.9, 0.22, 1.6, C.pale);
    this.ruinBand(x, y + 0.5, z + 0.61, 2.26, 0.42); for (const s of [-1, 1]) { this.ruinCat(x + s * 1.16, y + 1.18, z + 0.36, s * 0.24, 0.5); this.mg(this.glow(C.teal, 1.3), new THREE.BoxGeometry(0.05, 0.5, 0.03), x + s * 1.2, y + 0.7, z + 0.6); }
    // 根：台のうしろから立ちあがり、玉石を抱く。床へも広がる
    const S = (P, r0, r1, n = 26) => { const c = new THREE.CatmullRomCurve3(P.map(p => V3(x + p[0], y + p[1], z + p[2]))), q = V3(); this.rootTube((t, o) => { c.getPoint(Math.min(1, Math.max(0, t)), q); o[0] = q.x; o[1] = q.y; o[2] = q.z; return o; }, (t, j) => { const lob = 1 + 0.13 * Math.sin(j * 1.9 + r0 * 40); return { r: (r0 + (r1 - r0) * t) * lob, lob }; }, Array.from({ length: n + 1 }, (_, i) => i / n), 10, { twist: 0.3, uRep: 2, vLen: 2, tint: 1.1, r: r0, open: true }); };
    for (const s of [-1, 1]) {
      S([[s * 2.6, -0.2, -0.9], [s * 1.7, 0.5, -0.75], [s * 1.25, 1.5, -0.45], [s * 1.2, 2.4, -0.2], [s * 0.72, 3.15, 0], [s * 0.2, 3.3, 0.05]], 0.3, 0.05); S([[s * 1.5, -0.2, -1.3], [s * 0.9, 0.9, -0.9], [s * 0.5, 1.8, -0.62], [s * 0.86, 2.7, -0.4], [s * 0.4, 3.6, -0.3]], 0.22, 0.04);
      S([[s * 0.5, 1.2, 0.1], [s * 0.62, 1.5, 0.2], [s * 0.46, 1.86, 0.16]], 0.1, 0.025, 12); S([[s * 1.6, 0.1, 0.3], [s * 2.6, 0.12, 1.1], [s * 3.7, 0.02, 1.4], [s * 4.6, -0.2, 2.4]], 0.17, 0.05);
      S([[s * 2.2, -0.1, -1], [s * 3.6, 0.2, -1.3], [s * 4.6, 0.5, -2.4], [s * 5.2, 1.6, -3.6]], 0.24, 0.1);
    }
    this.ruinGlow(x, z + 1.6, C.teal, 0.8, 8); this.ruinGlow(x, z + 4, C.teal, 0.25, 12);
  },
  // 床に広がる、光る根（石畳のあいだにもぐりこんだ、根の光）。line：[x, z] の列
  ruinFloorRoot(line, w = 0.11) {
    const c = new THREE.CatmullRomCurve3(line.map(([a, b]) => V3(a, 0, b))), n = line.length * 8, p = [], ix = [], q = V3(), t = V3();
    for (let i = 0; i <= n; i++) { c.getPoint(i / n, q); c.getTangent(i / n, t); const k = w * (1 - 0.75 * i / n) * (0.8 + 0.4 * Math.sin(i * 1.7)), y = this.gy(q.x, q.z) + 0.018; p.push(q.x - t.z * k, y, q.z + t.x * k, q.x + t.z * k, y, q.z - t.x * k); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); const m = this.glow(RUIN_COL.teal, 1.0); if (!m.userData.ruin2) { m.userData.ruin2 = true; m.side = THREE.DoubleSide; } this.mg(m, g, 0, 0, 0);
  },
  // 床にはめこんだ、肉球の文様（道しるべ）
  ruinPawInlay(x, z, s = 1, ry = 0) { const m = this.mc.ruinPaw || (this.mc.ruinPaw = new THREE.MeshBasicMaterial({ map: ruinTileTex(1), color: hdr(RUIN_COL.teal, 0.62), transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false })), g = new THREE.PlaneGeometry(1.25 * s, 1.25 * s); g.rotateX(-Math.PI / 2); m.userData.noShadow = true; this.mg(m, g, x, this.gy(x, z) + 0.02, z, [0, ry, 0]); },
  // 大広間の床のモザイク
  ruinMosaic(x, z, r) { const R = this.v.ruin, m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: ruinMosaicTex(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(x, this.gy(x, z) + 0.012, z); m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m); },
  // 見張り台：切り石の二段の台。上に、四匹ぶんの肉球の跡
  ruinWatch(x, z) {
    const y = this.gy(x, z), C = RUIN_COL; this.boxCol(x, z, 4, 4, 0.8); this.boxCol(x, z, 2.4, 2.4, 1.3);
    this.ruinBlk(x, y, z, 4, 0.36, 4, C.dark, { base: y, kind: 'block', v: 0.04 }); this.ruinBlk(x, y + 0.36, z, 3.7, 0.44, 3.7, C.stone, { base: y, kind: 'block', v: 0.04 }); this.ruinBlk(x, y + 0.8, z, 2.4, 0.36, 2.4, C.stone); this.ruinBlk(x, y + 1.16, z, 2.56, 0.14, 2.56, C.pale);
    const m = new THREE.MeshStandardMaterial({ map: ruinTileTex(3), color: '#4a4232', transparent: true, opacity: 0.85, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [a, b, s, r] of [[-0.55, -0.5, 0.86, 0.1], [0.52, -0.55, 0.9, -0.15], [-0.5, 0.52, 0.84, 0.2], [0.5, 0.5, 0.56, -0.05]]) { const g = new THREE.PlaneGeometry(s, s); g.rotateX(-Math.PI / 2); this.mesh(g, m, x + a, 1.304, z + b, { ry: r, noShadow: true }); }
    // くずれた隅の壁
    for (const [a, b, n] of [[-1.62, -1.62, 4], [1.62, -1.62, 2], [-1.62, 1.62, 1]]) for (let k = 0; k < n; k++) this.ruinBlk(x + a, y + 0.8 + k * 0.42, z + b, 0.62 - k * 0.05, 0.42, 0.62 - k * 0.04, k % 2 ? C.pale : C.stone, { r: [0, ruinHash(x + a, z + k, 96) * 0.24, 0] });
    this.ruinChips(x, z, 2.5, 12, 0.34); this.ruinVine(x - 1.85, y + 0.8, z + 0.4, -1, 0, 0.7, {}); for (const u of [-0.9, 0.2, 1.1]) this.ruinVine(x + u, y + 0.8, z + 1.86, 0, 1, 0.6 + u * 0.1, {});
  },
  // くずれた円い塔（もとは 9 つの箱。向き・高さ・当たり判定はそのまま）。hs：それぞれの高さ
  ruinTower(cx, cz, R, hs, a0, da) {
    const y = this.gy(cx, cz), C = RUIN_COL;
    hs.forEach((h, k) => {
      const a = a0 + k * da, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; this.boxCol(x, z, 1.6, 1.0, h, -a);
      // 弧にそって、段ごとに互いちがいの切り石。上ほど欠ける
      let yy = 0, r = 0; while (yy < h - 0.12) { const hh = 0.34 + 0.12 * ruinHash(r, 3, 97), off = r % 2 ? 0.5 : 0; for (let j = -1; j < 2; j++) { const u = (j + off) * da / 2.4, q = ruinHash(x + j, z + r, 98); if (yy > h - 0.8 && q < 0.42) continue; const b = a + u, w = R * da / 2.4 * 1.02, f = (q - 0.5) * 0.05; this.ruinBlk(cx + Math.cos(b) * (R + f), y + yy, cz + Math.sin(b) * (R + f), 0.98, hh, w, q < 0.4 ? C.stone : q < 0.7 ? C.pale : C.dark, { r: [0, -b, 0], base: y, k: 0.92 + q * 0.12 }); } yy += hh; r++; }
      if (k % 3 === 1) for (const e of [-0.12, 0.05, 0.16]) { const b = a + e; this.ruinVine(cx + Math.cos(b) * (R + 0.5), y + h * 0.86, cz + Math.sin(b) * (R + 0.5), Math.cos(b), Math.sin(b), h * (0.5 + ruinHash(x, e, 99) * 0.4), {}); }
    });
    this.ruinChips(cx, cz, R + 1.1, 16, 0.42); this.ruinChips(cx, cz, 1.6, 7, 0.36);
  },
});
// 石畳の文様（白。色は材質でつける）：0 猫の顔の輪・1 肉球・2 四つの角の星・3 肉球だけ
function ruinTileTex(k) {
  const key = 'ruin_tile' + k; if (TexCache[key]) return TexCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  if (k < 3) {
    g.lineWidth = 9; g.beginPath(); g.moveTo(66, 92); g.lineTo(62, 34); g.lineTo(104, 58); g.quadraticCurveTo(128, 50, 152, 58); g.lineTo(194, 34); g.lineTo(190, 92); g.bezierCurveTo(226, 150, 190, 208, 128, 208); g.bezierCurveTo(66, 208, 30, 150, 66, 92); g.closePath(); g.stroke();
    g.lineWidth = 4; for (const [x, y] of [[14, 14], [242, 14], [242, 242], [14, 242]]) { const a = x < 128 ? 1 : -1, b = y < 128 ? 1 : -1; g.beginPath(); g.moveTo(x + a * 34, y); g.lineTo(x, y); g.lineTo(x, y + b * 34); g.stroke(); }
  }
  if (k === 0) { g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 34, 122, 13, 0.2, 2.94); g.stroke(); } }
  if (k === 1) ruinPaw(g, 128, 132, 84); if (k === 3) ruinPaw(g, 128, 132, 200);
  if (k === 2) { g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 18 : 54, a = i * Math.PI / 4 - Math.PI / 2; g.lineTo(128 + Math.cos(a) * r, 132 + Math.sin(a) * r); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (TexCache[key] = t);
}
