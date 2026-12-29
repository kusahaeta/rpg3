// ============================================================
//  黒影洞窟の見た目（ARCH_STYLES の cavern）
//   ・cavernShell：岩の壁・床・丸天井・水の底を、1m の格子の頂点から組み立てる。道の形と当たり判定は地図のまま
//   ・ZoneKit の cave…：石筍・つらら石・水晶・岩のふち・板の橋・地底湖の水面・奈落の霧
//   ・水晶などの光は、点光源を増やさず、まわりの岩と床の頂点の色に焼きこむ（caveFinish）
//  乱数は、区画の乱数（K.r）とは別に、位置だけで決まるもの（caveHash）を使う。区画の乱数を使うと、あとに置く物・敵の位置が変わる
// ============================================================
const CAVE_ROCK = '#8a82a2', CAVE_VIOLET = '#a07bff', CAVE_BLUE = '#54c0ff';
const CAVE_BAKE = 2.9;     // 焼きこむ光の強さ
const CAVE_DEEP = -30;   // 奈落に面した崖の下のはし
const caveHash = (x, z, k = 0) => (posHash(x + k * 1.37, z - k * 2.11) % 10007) / 10007;
const caveSS = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// ---------------- 絵 ----------------
// 岩肌（8m 四方で一枚。上下左右でつながる）。色は頂点の色でつけるので、明るさだけの絵
function cavernTex(kind) {
  const key = 'cavern' + kind; if (TexCache[key]) return TexCache[key];
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), rnd = seeded(kind === 'floor' ? 73 : 57), floor = kind === 'floor';
  g.fillStyle = floor ? '#aaa6b0' : '#a6a2b0'; g.fillRect(0, 0, S, S);
  // 上下左右にはみ出す分も描いて、つなぎ目をなくす
  const wrap = (x, y, r, fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) fn(x + ox, y + oy); };
  // 角ばった岩の面（明るい・暗い）
  for (let i = 0; i < (floor ? 150 : 230); i++) {
    const x = rnd() * S, y = rnd() * S, r = (floor ? 12 : 16) + rnd() * (floor ? 40 : 58), n = 4 + Math.floor(rnd() * 3), a0 = rnd() * 6, lit = rnd() < 0.5, k = (0.05 + rnd() * 0.12) * (floor ? 0.55 : 1);
    const pts = Array.from({ length: n }, (_, j) => { const a = a0 + j / n * Math.PI * 2, q = r * (0.6 + rnd() * 0.5); return [Math.cos(a) * q, Math.sin(a) * q * (floor ? 0.9 : 0.7)]; });
    g.fillStyle = lit ? `rgba(232,226,244,${k})` : `rgba(34,28,52,${k * 1.25})`;
    wrap(x, y, r * 1.2, (px, py) => { g.beginPath(); pts.forEach(([dx, dy], j) => j ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)); g.fill(); });
  }
  // ひび：影の線と、光の当たるふち
  for (let i = 0; i < (floor ? 13 : 22); i++) {
    let x = rnd() * S, y = rnd() * S, a = rnd() * 6.28; const seg = [[x, y]];
    for (let j = 0, n = 4 + Math.floor(rnd() * 8); j < n; j++) { a += (rnd() - 0.5) * 1.2; x += Math.cos(a) * (8 + rnd() * 18); y += Math.sin(a) * (8 + rnd() * 18); seg.push([x, y]); }
    const w = (0.8 + rnd() * 1.3) * (floor ? 0.6 : 1);
    for (const [d, col] of [[1.4, 'rgba(236,230,248,.22)'], [0, floor ? 'rgba(26,20,42,.34)' : 'rgba(26,20,42,.5)']]) {
      g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round';
      wrap(seg[0][0], seg[0][1], 300, (px, py) => { g.beginPath(); seg.forEach(([sx, sy], j) => { const X = px + sx - seg[0][0] + d, Y = py + sy - seg[0][1] + d; j ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); });
    }
  }
  // 砂つぶ・小石
  for (const [col, n] of [['rgba(28,22,44,.4)', floor ? 900 : 700], ['rgba(238,232,250,.34)', floor ? 760 : 520]]) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < n; i++) { const x = rnd() * S, y = rnd() * S, r = 0.5 + rnd() * rnd() * 1.8; g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.3); }
    g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return (TexCache[key] = t);
}
// 軽量の画質：影を落とさない光（点の光と、補助の平行な光）を、画素ごとでなく頂点（1m おき）で計算する。
//   床は画面の大半をしめる。A21 の地底湖では、床の光の計算をなくすだけで 19〜25fps → 27〜30fps だった。影を落とす光は、影の形がいるので画素ごとのまま
function caveVertexLights(sh) {
  const src = THREE.ShaderChunk.lights_fragment_begin, info = 'getDirectionalLightInfo( directionalLight, directLight );';
  const from = src.indexOf(info), end = src.indexOf('#pragma unroll_loop_end', from), brace = src.lastIndexOf('}', end), pt = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
  if (from < 0 || end < 0 || !src.includes(pt)) return;   // three.js の書き方が変わったら、もとの計算のまま（二重に光らせない）
  const begin = (src.slice(0, from) + '#if UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS\n' + src.slice(from, brace) + '\n#endif\n' + src.slice(brace)).replace(pt, '#if 0');
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#include <lights_pars_begin>\nvarying vec3 vCaveL;').replace('#include <fog_vertex>', `#include <fog_vertex>
    vCaveL = vec3(0.0);
    { vec3 cn = normalize(transformedNormal); IncidentLight cl;
      #if NUM_POINT_LIGHTS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
        getPointLightInfo( pointLights[ i ], mvPosition.xyz, cl ); vCaveL += cl.color * saturate( dot( cn, cl.direction ) );
      }
      #pragma unroll_loop_end
      #endif
      #if NUM_DIR_LIGHTS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
        #if UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS
        getDirectionalLightInfo( directionalLights[ i ], cl ); vCaveL += cl.color * saturate( dot( cn, cl.direction ) );
        #endif
      }
      #pragma unroll_loop_end
      #endif
    }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCaveL;')
    .replace('#include <lights_fragment_begin>', begin + '\nreflectedLight.directDiffuse += vCaveL * BRDF_Lambert( material.diffuseColor );\n');
}
// 床の材質：ところどころ、しみ出した水でぬれている（暗く、つやがある）
function cavernFloorMat() {
  // ななめから見た絵の読み方も、軽量では粗く（A21 の地底湖の入口で 25 → 28fps。粗い画面では、ほとんど見分けがつかない）
  const map = cavernTex('floor'), an = GFX.low ? 2 : 8; if (map.anisotropy !== an) { map.anisotropy = an; map.needsUpdate = true; }
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.caveNz = { value: lushNoiseTex() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCaveW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCaveW = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCaveW; uniform sampler2D caveNz;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cnz = texture2D(caveNz, vCaveW.xz * 0.011).rgb; float cnf = texture2D(caveNz, vCaveW.xz * 0.06).g;
        float caveWet = smoothstep(0.56, 0.72, cnz.r * 0.75 + cnf * 0.3);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.72, 0.86), caveWet) * (0.86 + 0.3 * cnz.b);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, caveWet);');
    if (m.userData.cheap) caveVertexLights(sh);
  };
  m.customProgramCacheKey = () => 'cavernFloor'; m.userData.caveNz = lushNoiseTex();
  return m;
}
// 自作のシェーダーに、霧と戦闘の切り取り（BattleView.initCutaway）を入れる
const CAVE_VS = `#include <common>
  #include <fog_pars_vertex>
  #include <clipping_planes_pars_vertex>
  varying vec3 vW;`;
const CAVE_VE = `vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
  #include <fog_vertex>
`;
const CAVE_FS = `#include <common>
  #include <fog_pars_fragment>
  #include <clipping_planes_pars_fragment>
  varying vec3 vW; uniform sampler2D nz; uniform float time;`;
const caveUniforms = o => { const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { nz: { value: null }, time: { value: 0 } }]); u.nz.value = lushNoiseTex(); u.time = LUSH.time; return Object.assign(u, o); };
// 水晶：面ごとに明るさがちがい、ふちが光り、中ににごりが見える。aH：根もと 0・先 1、aP：またたきの位相
//   tint・gain：ひとつの水晶（光の水晶・大水晶）の、灯る前と後の材質を分けるため
function caveCrystalMat(tint = '#ffffff', gain = 1, lit = 0) {
  return new THREE.ShaderMaterial({
    uniforms: caveUniforms({ tint: { value: new THREE.Color(tint) }, gain: { value: gain }, lit: { value: lit } }), fog: true, clipping: true, vertexColors: true,
    vertexShader: `${CAVE_VS} attribute vec2 aH; varying vec2 vH; varying vec3 vC; void main(){ vH = aH; vC = color; ${CAVE_VE} }`,
    fragmentShader: `${CAVE_FS} uniform vec3 tint; uniform float gain, lit; varying vec2 vH; varying vec3 vC;
      void main(){
        #include <clipping_planes_fragment>
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.0) n = -n;
        float nv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - nv, 2.2), face = 0.5 + 0.5 * dot(n, normalize(vec3(0.45, 0.75, 0.5)));
        vec3 rf = refract(-v, n, 0.64);
        float cl = texture2D(nz, vec2(vW.x + vW.z, vW.y * 0.6) * 0.16 + rf.xy * 0.22).g, vein = smoothstep(0.62, 0.8, cl);
        vec3 c = vC * tint, dp = c * c * vec3(0.8, 0.7, 0.9);
        float core = pow(nv, 1.6) * (0.35 + 0.65 * vH.x);
        vec3 o = mix(dp * 0.45, c * 0.95, face * face * (0.25 + 0.6 * vH.x)) + c * core * 0.42 + c * vein * 0.28 + mix(c, vec3(0.8, 0.8, 1.0), 0.3) * rim * 0.5;
        o = mix(o, c * (0.95 + 0.5 * face) + rim * 0.5, lit);
        o *= gain * (0.94 + 0.08 * sin(time * 0.9 + vH.y * 6.28));
        gl_FragColor = vec4(o, 1.0);
        #include <fog_fragment>
      }`,
  });
}
// 地底湖の水面：岸は底が透け、沖ほど深い色。さざ波に、まわりの水晶の光（lamps：位置と強さ・色）が長くのびて映る
const CAVE_LAMPS = 8;
function caveWaterMat(deep, shallow) {
  const pad = fn => Array.from({ length: CAVE_LAMPS }, fn);
  return new THREE.ShaderMaterial({
    uniforms: caveUniforms({ deep: { value: new THREE.Color(deep) }, shal: { value: new THREE.Color(shallow) }, lamps: { value: pad(() => new THREE.Vector4(0, 0, 0, 0)) }, lampC: { value: pad(() => new THREE.Color(0)) } }),
    fog: true, clipping: true, transparent: true, depthWrite: false, vertexColors: true, defines: { NL: GFX.low ? 4 : CAVE_LAMPS },
    vertexShader: `${CAVE_VS} attribute float aD; varying float vD; varying vec3 vC; void main(){ vD = aD; vC = color; ${CAVE_VE} }`,
    fragmentShader: `${CAVE_FS} uniform vec3 deep, shal; uniform vec4 lamps[${CAVE_LAMPS}]; uniform vec3 lampC[${CAVE_LAMPS}]; varying float vD; varying vec3 vC;
      void main(){
        #include <clipping_planes_fragment>
        vec2 p = vW.xz;
        vec2 a = texture2D(nz, p * 0.045 + vec2(time * 0.006, time * 0.004)).rg - 0.5, b = texture2D(nz, p * 0.13 - vec2(time * 0.011, time * -0.008)).gb - 0.5;
        vec3 v = cameraPosition - vW; float dist = length(v); v /= dist;
        float calm = 1.0 / (1.0 + dist * 0.03);
        vec3 n = normalize(vec3((a.x * 0.1 + b.x * 0.09) * calm, 1.0, (a.y * 0.1 + b.y * 0.09) * calm));
        float fr = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0), d = smoothstep(0.0, 6.0, vD);
        vec3 r = reflect(-v, n), c = mix(shal, deep, d) * (0.8 + 0.7 * (a.x + b.y + 0.5));
        c += vC * (0.22 + 0.3 * smoothstep(0.1, 0.35, a.x + b.x));
        c += vec3(0.10, 0.09, 0.24) * fr;
        // 水ぎわの、ゆれる細い光のすじ
        float edge = vD + (a.x + b.y) * 0.9; c += shal * 1.5 * smoothstep(0.16, 0.0, abs(edge - 0.42 - 0.1 * sin(time * 0.7 + p.x * 0.4 + p.y * 0.3)));
        for (int i = 0; i < NL; i++) {
          vec3 l = lamps[i].xyz - vW; float ld = length(l); l /= ld;
          // 横にはせまく、奥ゆきには長い、水面の光のすじ
          vec3 q = r - l; vec2 h = normalize(v.xz + 1e-4); float side = dot(q.xz, vec2(-h.y, h.x));
          c += lampC[i] * lamps[i].w * exp(-side * side * 90.0 - q.y * q.y * 5.0) * (0.35 + 0.65 * fr) / (1.0 + ld * 0.06);
        }
        gl_FragColor = vec4(c, mix(0.5, 0.94, d) + fr * 0.05);
        #include <fog_fragment>
      }`,
  });
}
// 奈落の霧：ゆっくり流れる、むらのある層。いちばん下は、すけない闇
function caveMistMat(col, alpha, k) {
  return new THREE.ShaderMaterial({
    uniforms: caveUniforms({ col: { value: new THREE.Color(col) }, al: { value: alpha }, k: { value: k } }), fog: true, clipping: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `${CAVE_VS} void main(){ ${CAVE_VE} }`,
    fragmentShader: `${CAVE_FS} uniform vec3 col; uniform float al, k;
      void main(){
        #include <clipping_planes_fragment>
        vec2 p = vW.xz * 0.018 + k; float a = texture2D(nz, p + vec2(time * 0.0022, time * 0.0012) * (1.0 + k)).r, b = texture2D(nz, p * 2.7 + a * 0.16 - time * 0.0021).g;
        float m = a * 0.62 + b * 0.38;
        gl_FragColor = vec4(col * (0.55 + 0.9 * m), al >= 1.0 ? 1.0 : al * smoothstep(0.34, 0.74, m));
        #include <fog_fragment>
      }`,
  });
}

// ---------------- 岩の壁・床・天井 ----------------
// 地図ごとの形の取りおき（最近の二区画ぶん。戦闘の背景・会話・行き来で使い回す）
const CAVERN_CACHE = new Map();
// 戻り値 { rock, floor, water：形の一覧, vault(x, z)：天井の高さ, push(x, y, z)：岩肌の頂点を動かす量 }
function cavernShell(T, zone) {
  const key = zone.name, hit = CAVERN_CACHE.get(key);   // 洞窟の地図は、物語で変わらない
  if (hit) { CAVERN_CACHE.delete(key); CAVERN_CACHE.set(key, hit); return hit; }
  const K = TK, { cols, rows, kind } = T, NX = cols * 2 + 1, NZ = rows * 2 + 1, NN = NX * NZ, QX = cols * 2, QZ = rows * 2;
  const wet = i => !!T.water[i] || !!T.bridge[i], solid = i => i < 0 || (kind[i] <= K.WINDOW && !T.water[i]), walk = i => i >= 0 && kind[i] >= K.FLOOR;
  const waterY = i => T.bridge[i] ? T.h[i] - 0.45 : T.cap[i];
  const wx = a => a - T.hw, wz = b => b - T.hd;
  const qCell = (a, b) => a < 0 || b < 0 || a >= QX || b >= QZ ? -1 : (b >> 1) * cols + (a >> 1);   // 1m の升 (a, b) のマス
  const hiOf = i => { const s = T.stairs.get(i); return s ? Math.max(s.h0, s.h1) : T.h[i]; };
  // 頂点の升ごとの値
  const touch = (a, b, fn) => { for (const [x, z] of [[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]]) fn(qCell(x, z)); };
  const sol = new Uint8Array(NN), wf = new Float32Array(NN).fill(-1e9), low = new Uint8Array(NN), F = new Float32Array(NN), H = new Float32Array(NN);
  let TOP = 0; for (const R of T.rooms) if (!R.cabin) TOP = Math.max(TOP, R.ceil);
  for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) {
    const n = b * NX + a; let f = -1e9, sum = 0, cnt = 0, wl = 1e9;
    touch(a, b, i => {
      if (solid(i)) { sol[n] = 1; return; }
      if (walk(i) && !T.bridge[i]) { wf[n] = Math.max(wf[n], hiOf(i)); wl = Math.min(wl, T.h[i]); }
      f = Math.max(f, walk(i) ? hiOf(i) : 0);
      sum += wet(i) ? waterY(i) - 1.5 : kind[i] === K.VOID ? -9 : T.h[i]; cnt++;
    });
    low[n] = wl < wf[n] - 0.7 ? 1 : 0; F[n] = f; H[n] = cnt ? sum / cnt : NaN;
  }
  // 歩ける所から遠い岩の中：となりの値を広げる
  for (let k = 0; k < 6; k++) for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) {
    const n = b * NX + a; if (F[n] > -1e8 && !Number.isNaN(H[n])) continue;
    for (const m of [a ? n - 1 : -1, a < NX - 1 ? n + 1 : -1, b ? n - NX : -1, b < NZ - 1 ? n + NX : -1]) if (m >= 0) { if (F[n] < -1e8 && F[m] > -1e8) F[n] = F[m]; if (Number.isNaN(H[n]) && !Number.isNaN(H[m])) H[n] = H[m]; }
  }
  for (let n = 0; n < NN; n++) { if (F[n] < -1e8) F[n] = 0; if (Number.isNaN(H[n])) H[n] = 0; }
  const pass = (src, r, op) => {   // 横・縦に分けた、半径 r の平均（op なし）か最大
    const tmp = new Float32Array(NN), out = new Float32Array(NN);
    const run = (S, D, L, M, st, sr) => { for (let j = 0; j < M; j++) for (let i = 0; i < L; i++) { let v = op ? -1e9 : 0; for (let k = -r; k <= r; k++) { const q = S[j * sr + clamp(i + k, 0, L - 1) * st]; v = op ? Math.max(v, q) : v + q; } D[j * sr + i * st] = op ? v : v / (2 * r + 1); } };
    run(src, tmp, NX, NZ, 1, NX); run(tmp, out, NZ, NX, NX, 1); return out;
  };
  // 距離（m）：from[n] が真の頂点から
  const distance = from => {
    const D = new Float32Array(NN); for (let n = 0; n < NN; n++) D[n] = from(n) ? 0 : 99;
    const rel = (n, m, w) => { if (D[m] + w < D[n]) D[n] = D[m] + w; };
    for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { const n = b * NX + a; if (a) rel(n, n - 1, 1); if (b) { rel(n, n - NX, 1); if (a) rel(n, n - NX - 1, 1.41); if (a < NX - 1) rel(n, n - NX + 1, 1.41); } }
    for (let b = NZ - 1; b >= 0; b--) for (let a = NX - 1; a >= 0; a--) { const n = b * NX + a; if (a < NX - 1) rel(n, n + 1, 1); if (b < NZ - 1) { rel(n, n + NX, 1); if (a < NX - 1) rel(n, n + NX + 1, 1.41); if (a) rel(n, n + NX - 1, 1.41); } }
    return D;
  };
  const clear = distance(n => sol[n]), Fs = pass(pass(F, 3, true), 2);
  const wetN = new Uint8Array(NN); for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { let w = 1; touch(a, b, i => { if (i < 0 || !wet(i)) w = 0; }); wetN[b * NX + a] = w; }
  const shore = distance(n => !wetN[n]);
  // 出入口のそば：門の形に合わせて、岩肌をまっすぐのままに
  const exN = distance(n => { let e = 0; touch(n % NX, (n / NX) | 0, i => { if (i >= 0 && kind[i] === K.EXIT) e = 1; }); return e; });
  // 天井：まわりの岩から遠いほど高い。坑道は低く、広間は高い
  const V = new Float32Array(NN), c2 = pass(clear, 1);
  for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) {
    const n = b * NX + a, x = wx(a), z = wz(b), s = caveSS(-1.5, 10, c2[n]), lo = Fs[n] + 4.9;
    V[n] = Math.min(TOP, lo + (TOP - lo) * s + (fnoise(x * 0.23 + 5.1, 3.3, z * 0.23) - 0.55) * (0.8 + 2.2 * s) + (fnoise(x * 0.8, 9.1, z * 0.8) - 0.5) * 0.5);
  }
  const at = (A, x, z) => { const fa = clamp(x + T.hw, 0, NX - 1.001), fb = clamp(z + T.hd, 0, NZ - 1.001), a = Math.floor(fa), b = Math.floor(fb), n = b * NX + a; return lerp(lerp(A[n], A[n + 1], fa - a), lerp(A[n + NX], A[n + NX + 1], fa - a), fb - b); };
  // 岩肌をへこませる向き（岩の中へ）と、崖をふくらませる向き（低い側へ）
  const sr = new Float32Array(NN); for (let n = 0; n < NN; n++) sr[n] = sol[n] && clear[n] === 0 ? 0.5 : 0;
  for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { let c = 0; touch(a, b, i => { if (solid(i)) c++; }); sr[b * NX + a] = c / 4; }
  const Sb = pass(pass(sr, 1), 2), Hb = pass(H, 1);
  // 岩の厚み（マス。うすい仕切りは、へこませすぎない）
  const thin = i => { if (i < 0) return 1; const c = i % cols, r = (i / cols) | 0, run = (dc, dr) => { let k = 0; while (k < 3 && solid(T.idx(c + dc * (k + 1), r + dr * (k + 1)))) k++; return k; }; return Math.min(1, (Math.min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) + 1) * 2 * 0.3); };
  const TH = new Float32Array(NN).fill(1); for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) touch(a, b, i => { if (i >= 0 && solid(i)) TH[b * NX + a] = Math.min(TH[b * NX + a], thin(i)); });
  const grad = (A, a, b) => { const n = b * NX + a, x = A[a < NX - 1 ? n + 1 : n] - A[a ? n - 1 : n], z = A[b < NZ - 1 ? n + NX : n] - A[b ? n - NX : n], l = Math.hypot(x, z); return l > 1e-4 ? [x / l, z / l, l] : [0, 0, 0]; };
  // 頂点を動かす量 [dx, dz, へこみ（0〜1）]。位置だけで決まるので、となりの面とすきまができない
  const pushN = (a, b, y) => {
    const n = b * NX + a, x = wx(a), z = wz(b); let dx = 0, dz = 0, rel = 0.5;
    const n1 = fnoise(x * 0.31 + 7.3, y * 0.27, z * 0.31), n2 = fnoise(x * 0.95, y * 0.85 + 11.1, z * 0.95);
    if (sol[n]) {
      const [gx, gz, l] = grad(Sb, a, b), m = 0.95 * TH[n] * caveSS(0.5, 4, exN[n]) * clamp(0.02 + 0.75 * n1 + 0.42 * n2 - 0.1, 0, 1);
      if (l) { dx += gx * m; dz += gz * m; const t = (fnoise(x * 0.5 + 31.7, y * 0.4, z * 0.5) - 0.5) * 0.35 * m; dx -= gz * t; dz += gx * t; }
      rel = m;
    }
    if (y < wf[n] - 0.03 && H[n] < wf[n] - 0.3) {   // 崖：ふちより下がふくらむ。下を歩ける所へは、ほとんど出さない
      const [gx, gz, l] = grad(Hb, a, b), m = (low[n] ? 0.2 : 0.95) * caveSS(0, 1.3, wf[n] - y) * (0.2 + 0.9 * n2 + 0.3 * n1);
      if (l) { dx -= gx * m; dz -= gz * m; } rel = 0.75 - m * 0.5;
    }
    return [dx, dz, rel];
  };
  const squash = (n, y) => { const k = Fs[n] + 2.6; return y <= k ? y : k + (y - k) / (TOP - k) * (V[n] + 0.25 - k); };   // 壁の上のほうを、天井の高さに合わせてちぢめる

  // 面をためる（頂点は、格子の点・高さ・向きの種類で共有）
  const mk = () => Object.assign(new GeoAcc(8), { map: new Map(), c: [], d: [] });
  const R = mk(), G = mk(), W = mk(), base = new THREE.Color(CAVE_ROCK), fc = new THREE.Color((zone.th || {}).caveFloor || '#7a7192');
  const vert = (A, a, b, y, cls, fn) => {
    const k = ((b * NX + a) * 4096 + Math.round((y + 50) * 32)) * 8 + cls; let i = A.map.get(k);
    if (i === undefined) { i = A.p.length / 3; A.map.set(k, i); fn(i); }
    return i;
  };
  const tri = (A, q) => A.ix.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  const rockCol = (x, y, z, f, rel, up) => {
    const hue = fnoise(x * 0.07 + 3.3, y * 0.06, z * 0.07) - 0.5, br = 0.86 + 0.28 * fnoise(x * 0.24, y * 0.4 + 5.5, z * 0.24);
    let v = br * (1.18 - 0.62 * rel) * (0.52 + 0.48 * caveSS(-0.2, 2.2, y - f));   // へこんだ所・根もとは暗い
    v *= up ? 4.2 : lerp(1, 0.72, caveSS(3.5, 9, y - f));                          // 高い所は闇にとける
    if (y < f - 0.5) v = br * (1.1 - 0.5 * rel) * lerp(0.95, 0.12, caveSS(0.5, 15, f - y));   // 奈落の下も
    return [base.r * v * (1 + hue * 0.34), base.g * v * (1 + hue * 0.06), base.b * v * (1 - hue * 0.2)];
  };
  const wallV = (a, b, y, cls) => vert(R, a, b, y, cls, () => {
    const n = b * NX + a, x = wx(a), z = wz(b), [dx, dz, rel] = pushN(a, b, y), yy = squash(n, y);
    R.p.push(x + dx, yy, z + dz); R.u.push((cls < 2 ? z : x) / 8 * (cls % 2 ? 1 : -1), yy / 8); R.n.push(0, 0, 0); R.c.push(...rockCol(x, yy, z, wf[n] > -1e8 ? wf[n] : Fs[n], rel));
  });
  const LV = []; for (const y of [CAVE_DEEP, -21, -15, -11, -8, -5.8, -4, -2.6, -1.4, 0]) LV.push(y); for (let y = 1; y < TOP; y++) LV.push(y);
  // 辺（格子の点 A → B の 2m）に、下 ya・yb から上 ta・tb までの面。cls：向き（0・1 は ±x、2・3 は ±z）
  const face = (A, B, lo, hi, cls) => {
    const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], P = [A, M, B], L = [lo[0], (lo[0] + lo[1]) / 2, lo[1]], U = [hi[0], (hi[0] + hi[1]) / 2, hi[1]];
    const same = Math.abs(lo[0] - lo[1]) < 0.01 && Math.abs(hi[0] - hi[1]) < 0.01;
    const lev = same ? [lo[0], ...LV.filter(y => y > lo[0] + 0.25 && y < hi[0] - 0.25), hi[0]] : null, nv = same ? lev.length - 1 : Math.max(1, Math.ceil(Math.max(hi[0] - lo[0], hi[1] - lo[1])));
    const Y = (s, v) => same ? lev[v] : lerp(L[s], U[s], v / nv);
    for (let s = 0; s < 2; s++) for (let v = 0; v < nv; v++) {
      if (Y(s, v + 1) - Y(s, v) < 0.01 && Y(s + 1, v + 1) - Y(s + 1, v) < 0.01) continue;
      tri(R, [wallV(...P[s], Y(s, v), cls), wallV(...P[s + 1], Y(s + 1, v), cls), wallV(...P[s + 1], Y(s + 1, v + 1), cls), wallV(...P[s], Y(s, v + 1), cls)]);
    }
  };
  const flatV = (A, a, b, y, kindOf) => vert(A, a, b, y, kindOf, () => {
    const n = b * NX + a, x = wx(a), z = wz(b), m = fnoise(x * 0.16 + 2, 1.7, z * 0.16), hue = fnoise(x * 0.06 + 8, 4.4, z * 0.06) - 0.5;
    A.n.push(0, 1, 0); A.u.push(x / 8, -z / 8);
    if (A === W) { A.p.push(x, y, z); A.c.push(0, 0, 0); A.d.push(shore[n]); return; }
    if (kindOf === 6) {   // 水の底：岸から沖へ深くなる
      const d = shore[n], yy = y - 0.3 - 2.3 * caveSS(0, 7, d) - 0.25 * m, v = 0.95 - 0.6 * caveSS(0, 6, d); A.p.push(x, yy, z); A.c.push(base.r * v * 0.8, base.g * v, base.b * v * 1.1); return;
    }
    const ao = 0.5 + 0.5 * caveSS(-0.5, 2.4, clear[n]), v = ao * (0.84 + 0.34 * m); A.p.push(x, y, z); A.c.push(fc.r * v * (1 + hue * 0.3), fc.g * v, fc.b * v * (1 - hue * 0.16));
  });
  const flat = (A, a, b, y, k) => tri(A, [flatV(A, a, b + 1, y, k), flatV(A, a + 1, b + 1, y, k), flatV(A, a + 1, b, y, k), flatV(A, a, b, y, k)]);
  const ceilV = (a, b) => vert(R, a, b, TOP + 5, 5, () => { const n = b * NX + a, x = wx(a), z = wz(b); R.p.push(x, V[n], z); R.u.push(x / 8, z / 8); R.n.push(0, 0, 0); R.c.push(...rockCol(x, V[n], z, Fs[n], 0.35 + 0.5 * fnoise(x * 0.4, 2, z * 0.4), true)); });
  const waterQ = (a, b, y) => { flat(W, a, b, y, 7); flat(G, a, b, y, 6); };

  for (let i = 0; i < kind.length; i++) {
    const c = i % cols, r = (i / cols) | 0, a = c * 2, b = r * 2, k = kind[i];
    if (solid(i)) {
      // 岩の中へのばす床・水面・天井（へこんだ岩肌の根もと・上のはしの、すきまをふさぐ）
      let any = false;
      for (const [sx, sz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const ox = sx ? 1 : -1, oz = sz ? 1 : -1; let best = null;
        for (const [dc, dr] of [[ox, 0], [0, oz], [ox, oz]]) {
          const j = T.idx(c + dc, r + dr); if (solid(j)) continue; any = true;
          if (kind[j] === K.VOID || kind[j] === K.STAIR) continue;
          const y = wet(j) ? waterY(j) : T.h[j]; if (!best || y < best.y) best = { y, w: wet(j) };
        }
        if (best) best.w ? waterQ(a + sx, b + sz, best.y) : flat(G, a + sx, b + sz, best.y, 4);
      }
      if (any) tri(R, [ceilV(a, b), ceilV(a + 2, b), ceilV(a + 2, b + 2), ceilV(a, b + 2)]);
      continue;
    }
    for (let q = 0; q < 4; q++) { if (wet(i)) waterQ(a + (q & 1), b + (q >> 1), waterY(i)); else if (k === K.FLOOR || k === K.EXIT) flat(G, a + (q & 1), b + (q >> 1), T.h[i], 4); }
    tri(R, [ceilV(a, b), ceilV(a + 2, b), ceilV(a + 2, b + 2), ceilV(a, b + 2)]);
    const X = T.cx(c), Z = T.cz(r), hAt = (p, dx, dz) => T.groundOf(i, wx(p[0]) + dx * 0.03, wz(p[1]) + dz * 0.03);
    for (const [dc, dr] of DIR4) {
      const j = T.idx(c + dc, r + dr), nx = -dc, nz = -dr, rx = nz, rz = -nx, ea = a + 1 + dc, eb = b + 1 + dr;
      const A = [ea - rx, eb - rz], B = [ea + rx, eb + rz], cls = dc ? (nx > 0 ? 0 : 1) : (nz > 0 ? 2 : 3);
      const own = wet(i) ? [waterY(i) - 2.9, waterY(i) - 2.9] : k === K.VOID ? [CAVE_DEEP, CAVE_DEEP] : null;
      if (solid(j)) {
        if (k === K.EXIT) { const E = T.exits[T.ch[i]]; if (E && E.nx === nx && E.nz === nz) continue; }   // 出入口の外側（門は別に作る）
        const lo = own ? own[0] : (k === K.STAIR ? T.h[i] : Math.min(hAt(A, nx, nz), hAt(B, nx, nz))) - 0.3;
        face(A, B, [lo, lo], [TOP, TOP], cls); continue;
      }
      // 段差：自分が高い側。面は低い側（j）を向く
      if (own) continue;
      const toC = p => { const dx = Math.sign(X - wx(p[0])), dz = Math.sign(Z - wz(p[1])); return hAt(p, dc ? nx : dx, dr ? nz : dz); };
      const hi = [toC(B), toC(A)]; let lo;
      if (wet(j)) lo = [waterY(j) - 0.9, waterY(j) - 0.9]; else if (kind[j] === K.VOID) lo = [CAVE_DEEP, CAVE_DEEP];
      else if (kind[j] === K.STAIR) lo = [T.h[j] - 0.02, T.h[j] - 0.02];
      else lo = [T.h[j] - 0.05, T.h[j] - 0.05];
      if (Math.max(hi[0] - lo[0], hi[1] - lo[1]) < 0.3) continue;
      face(B, A, lo, [Math.max(hi[0], lo[0]), Math.max(hi[1], lo[1])], dc ? (dc > 0 ? 0 : 1) : (dr > 0 ? 2 : 3));
    }
  }
  // 法線（光の焼きこみに使う。見た目の向きは flatShading）
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(R.p, 3)); g.setIndex(R.ix); g.computeVertexNormals(); R.n = Array.from(g.attributes.normal.array);
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); f.setIndex(G.ix); f.computeVertexNormals(); G.n = Array.from(f.attributes.normal.array);
  }
  const geosOf = A => A.ix.length ? A.meshes(null).map(m => m.geometry) : [];
  const out = { rock: geosOf(R), floor: geosOf(G), water: [], vault: (x, z) => at(V, x, z), floorNear: (x, z) => at(Fs, x, z), shore: (x, z) => at(shore, x, z), clear: (x, z) => at(clear, x, z),
    push: (x, y, z) => pushN(clamp(Math.round(x + T.hw), 0, NX - 1), clamp(Math.round(z + T.hd), 0, NZ - 1), y) };
  if (W.ix.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(W.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(W.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(W.c, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(W.d, 1)); g.setIndex(W.ix); g.computeBoundingSphere(); out.water.push(g);
  }
  for (const g of [...out.rock, ...out.floor, ...out.water]) g.userData.base = g.attributes.color.array.slice();
  CAVERN_CACHE.set(key, out); while (CAVERN_CACHE.size > 2) CAVERN_CACHE.delete(CAVERN_CACHE.keys().next().value);
  return out;
}
// 組み立て（buildArchitecture の終わりに呼ぶ）
function buildCavern(view, T, mats) {
  const S = cavernShell(T, view.zone), th = { ...THEMES[view.ch.bg], ...(view.zone.th || {}) }, add = (geos, mat, order) => geos.map(g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; if (order) m.renderOrder = order; view.scene.add(m); return m; });
  mats.water = caveWaterMat(th.waterDeep || '#0a0c34', th.waterShal || '#2c4690');
  view.cavern = { S, meshes: [...add(S.rock, mats.rock), ...add(S.floor, mats.floor)], water: add(S.water, mats.water, 2) };
  view.cavern.water.forEach(m => { m.receiveShadow = false; });
  T.vault = S.vault;
}

// ---------------- 区画の部品 ----------------
Object.assign(ZoneKit.prototype, {
  // 光の置き場所を一つ足す（caveFinish で、まわりの岩・床・石・石筍の色に焼きこむ）
  caveGlow(x, y, z, col, I = 1.6, R = 7) { const c = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.16); (this.glows = this.glows || []).push({ x, y, z, r: c.r * I, g: c.g * I, b: c.b * I, R, I, col }); },
  // 点 (x, y, z)・向き (nx, ny, nz) に届く光。向きなし（nx が null）は、どの向きにも
  caveLit(x, y, z, nx, ny, nz, out) {
    out[0] = out[1] = out[2] = 0;
    const L = this.glowGrid.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (!L) return out;
    for (const g of L) {
      const dx = g.x - x, dy = g.y - y, dz = g.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= g.R) continue;
      const k = 1 - d / g.R, n = nx == null ? 0.7 : Math.max(0, 0.22 + 0.78 * (dx * nx + dy * ny + dz * nz) / (d + 0.3)), a = k * k * n;
      out[0] += g.r * a; out[1] += g.g * a; out[2] += g.b * a;
    }
    return out;
  },
  // 水晶を一本（根もと x, y, z から向き d へ、長さ h・太さ r）。caveFinish でまとめて描く
  caveCrystal(x, y, z, h, r, d = [0, 1, 0], col = CAVE_VIOLET, gain = 1) { (this.crysL = this.crysL || []).push([x, y, z, h, r, d, col, gain]); },
  // 水晶のかたまり：まん中の一本と、まわりへ広がる小さな水晶。up：かたまりの向き
  caveCluster(x, y, z, s, col, o = {}) {
    const n = o.n || 5, up = o.up || [0, 1, 0], ph = caveHash(x, z, 3) * 6.28, t = V3(...up).normalize(), a = Math.abs(t.y) > 0.8 ? V3(1, 0, 0) : V3(0, 1, 0), u = V3().crossVectors(t, a).normalize(), w = V3().crossVectors(t, u);
    const one = (ang, lean, off, h, r, k) => { const c = Math.cos(ang), q = Math.sin(ang), dir = t.clone().addScaledVector(u, c * lean).addScaledVector(w, q * lean).normalize(); this.caveCrystal(x + (u.x * c + w.x * q) * off - t.x * 0.1, y + (u.y * c + w.y * q) * off - t.y * 0.1, z + (u.z * c + w.z * q) * off - t.z * 0.1, h, r, [dir.x, dir.y, dir.z], col, k); };
    one(ph, 0.1 + caveHash(x, z, 4) * 0.14, 0, s, s * 0.17, 1.05);
    for (let i = 0; i < n; i++) { const q = caveHash(x + i, z, 5), e = caveHash(x, z + i, 6); one(ph + i / n * 6.28 + q * 0.7, 0.35 + e * 0.6, s * (0.16 + q * 0.12), s * (0.34 + e * 0.38), s * (0.075 + q * 0.055), 0.72 + e * 0.35); }
  },
  // 石筍（up）・つらら石（up = -1）：(x, y, z) から長さ h。先ほど細く、鍾乳石らしい輪のふくらみ。cast：影を落とす
  caveSpike(x, y, z, h, r, up = 1, o = {}) { (this.spikes = this.spikes || []).push([x, y, z, h, r, up, o]); },
  // 流れ石の柱：床から天井まで（両はしが太く、まん中が細い）
  cavePillar(x, z, r, o = {}) { const y0 = o.y0 ?? this.gy(x, z), S = this.v.cavern.S, y1 = S.vault(x, z) + 0.4; (this.spikes = this.spikes || []).push([x, y0 - 0.2, z, y1 - y0 + 0.2, r, 1, { ...o, pillar: true }]); },

  // 石筍（区画の組み立てから。乱数と当たり判定は、もとの円すいと同じ）
  caveStalag(x, z, h) {
    this.r(); this.col(x, z, 0.4 + h * 0.1, h);
    const y = this.gy(x, z); this.caveSpike(x, y, z, h, 0.36 + h * 0.09, 1, { cast: true });
    const n = 2 + Math.floor(caveHash(x, z, 1) * 3), ph = caveHash(x, z, 2) * 6.28;
    for (let i = 0; i < n; i++) { const a = ph + i * 2.2, q = caveHash(x + i, z, 7), d = 0.42 + h * 0.1 + q * 0.18; this.caveSpike(x + Math.cos(a) * d, y, z + Math.sin(a) * d, h * (0.16 + q * 0.26), 0.13 + q * 0.09, 1, { cast: true }); }
    if (caveHash(x, z, 8) < 0.5) { const px = x + Math.cos(ph + 1) * 0.6, pz = z + Math.sin(ph + 1) * 0.6; this.caveCluster(px, y, pz, 0.42, CAVE_VIOLET, { n: 3 }); this.caveGlow(px, y + 0.4, pz, CAVE_VIOLET, 1.1, 4.5); }
  },
  // 光る水晶の群れ（乱数と当たり判定は、もとの小さな水晶と同じ）
  caveOre(x, z, n, col, s) {
    this.burn(1 + (n + 2) * 6); this.col(x, z, 0.4 * s, 0.8 * s);
    const y = this.gy(x, z), blue = caveHash(x, z, 9) < 0.35, c = blue ? CAVE_BLUE : col, h = (1.25 + caveHash(x, z, 10) * 0.95) * s;
    this.stone(x, y + 0.08, z, [0.62 * s, 0.26 * s, 0.56 * s], [0, caveHash(x, z, 11) * 6, 0], CAVE_ROCK);
    this.caveCluster(x, y + 0.12, z, h, c, { n: n + 3 });
    for (let i = 0; i < 3; i++) { const a = caveHash(x, z, 12 + i) * 6.28, d = 0.75 + caveHash(x, z, 15 + i) * 0.7; const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, i2 = this.T.at(px, pz); if (this.T.isWalkKind(this.T.kind[i2])) this.caveCluster(px, this.gy(px, pz), pz, h * 0.28, c, { n: 2 }); }
    this.caveGlow(x, y + h * 0.7, z, c, 2.8, 11);
  },

  // 壁ぎわ・ふち・天井のしたく。o.keep：[x, z, 半径] 置かない所
  caveDressing(o = {}) {
    const T = this.T, S = this.v.cavern.S, Z = this.zone, H = caveHash, rock = new THREE.Color(CAVE_ROCK), dens = GFX.low ? 0.6 : 1;
    const keep = [...(o.keep || []), ...(Z.notes || []).map(n => [...n.at, 1.5]), ...(Z.chestAt || []).map(c => [...c, 1.6]), ...(Z.seals || []).flatMap(s => s.lamps.map(l => [...l, 1.3])), ...Object.values(T.exits).map(E => [E.inner.x, E.inner.z, 3.6])];
    const free = (x, z, r = 0) => !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + r);
    const tone = q => rock.clone().multiplyScalar(0.34 + q * 0.24);
    const st = (x, y, z, s, q, sq = 0.75) => this.stone(x, y, z, [s * (0.9 + q * 0.5), s * sq, s * (1.2 - q * 0.4)], [0, q * 6.28, (q - 0.5) * 0.5], tone(H(z, x, 3)));
    const wet = i => T.water[i] || T.bridge[i];
    for (let i = 0; i < T.kind.length; i++) {
      const k = T.kind[i], void_ = k === TK.VOID, floor = k === TK.FLOOR && !T.bridge[i]; if (k <= TK.WINDOW && !T.water[i]) continue;
      const c = T.colOf(i), r = T.rowOf(i), cx = T.cx(c), cz = T.cz(r), y = void_ ? 0 : wet(i) ? T.base[i] : T.h[i];
      // 天井：つらら石の群れ（まばらな所と、かたまった所がある）
      const cl = fnoise(cx * 0.11 + 4.4, 6.6, cz * 0.11);
      if (H(cx, cz, 20) < (cl > 0.52 ? 0.34 : 0.07) * dens) for (let n = 0, m = 1 + Math.floor(H(cx, cz, 21) * 3.4); n < m; n++) {
        const x = cx + (H(cx, cz, 22 + n) - 0.5) * 2, z = cz + (H(cz, cx, 26 + n) - 0.5) * 2, vy = S.vault(x, z), room = vy - S.floorNear(x, z) - (floor ? 4.7 : 3.4), q = H(x, z, 30);
        const h = Math.min(0.5 + q * q * 3.6, room); if (h > 0.4) this.caveSpike(x, vy + 0.25, z, h, 0.11 + h * 0.085, -1);
      }
      if (!floor && k !== TK.STAIR && !wet(i) && !void_) continue;
      for (const [dc, dr] of DIR4) {
        const j = T.idx(c + dc, r + dr), sol = j < 0 || (T.kind[j] <= TK.WINDOW && !T.water[j]), ex = cx + dc, ez = cz + dr, ax = -dr, az = dc;
        if (sol) {
          if (void_ || T.bridge[i]) continue;
          const q = H(ex, ez, 40);
          // 流れ石の柱：半分は壁にうまる
          if (q < 0.09 && free(ex, ez, 1)) this.cavePillar(ex + dc * 0.45, ez + dr * 0.45, 0.42 + H(ex, ez, 41) * 0.34, { y0: wet(i) ? T.cap[i] - 0.9 : y });
          // 壁からのびる水晶。ぽつぽつと、道の目じるしのように
          else if (q > 0.87 && free(ex, ez, 1)) {
            const h = 0.5 + H(ex, ez, 42) * (wet(i) ? 1.6 : 2.4), [px, pz] = S.push(ex, y + h, ez), s = 0.6 + H(ex, ez, 43) * 0.7, col = wet(i) || H(ex, ez, 44) < 0.42 ? CAVE_BLUE : CAVE_VIOLET;
            this.stone(ex + px + dc * 0.1, y + h - 0.05, ez + pz + dr * 0.1, [s * 0.5, s * 0.36, s * 0.5], [0, H(ex, ez, 39) * 6, 0], tone(0.6)); this.caveCluster(ex + px + dc * 0.08, y + h, ez + pz + dr * 0.08, s, col, { n: 5, up: [-dc * 0.62, 0.8, -dr * 0.62] }); this.caveGlow(ex + px - dc * 0.7, y + h + 0.3, ez + pz - dr * 0.7, col, 1.9, 7.5);
          }
          // 根もとに崩れた石
          if (floor && H(ex, ez, 45) < 0.62 * dens) for (let n = 0, m = 1 + Math.floor(H(ex, ez, 46) * 3); n < m; n++) {
            const p = H(ex + n, ez, 47), t = (p - 0.5) * 1.8, d = 0.02 + H(ex, ez + n, 48) * 0.4, s = 0.12 + p * p * 0.42, x = ex + ax * t - dc * d, z = ez + az * t - dr * d; if (free(x, z, s)) st(x, y + s * 0.18, z, s, H(x, z, 49));
          }
          continue;
        }
        if (!floor && k !== TK.STAIR) continue;
        // 岩のふち：奈落・水・低い床に面した辺（木の柵のかわり）。橋・階段の口はあける
        if (T.bridge[j] || (k === TK.STAIR && T.kind[j] === TK.STAIR)) continue;
        const drop = T.kind[j] === TK.VOID ? 9 : wet(j) ? 0.5 : T.groundOf(i, ex - dc * 0.05, ez - dr * 0.05) - T.groundOf(j, ex + dc * 0.05, ez + dr * 0.05);
        if (drop < 0.45) continue;
        for (const s of wet(j) ? [(H(ex, ez, 50) - 0.5) * 1.4] : [-0.62, 0.02, 0.6]) {
          const q = H(ex + s * 3.1, ez - s, 51), sz = wet(j) ? 0.16 + q * 0.26 : 0.15 + q * q * 0.5, off = wet(j) ? 0.12 + q * 0.3 : 0.02 + q * 0.16, x = ex + dc * off + ax * (s + (q - 0.5) * 0.3), z = ez + dr * off + az * (s + (q - 0.5) * 0.3);
          const gy = T.groundOf(i, clamp(x, cx - 0.95, cx + 0.95), clamp(z, cz - 0.95, cz + 0.95));
          st(x, gy + sz * 0.12, z, sz, H(x, z, 52), 0.95);
          if (!wet(j) && q > 0.86) this.caveSpike(x, gy, z, 0.7 + H(x, z, 53) * 0.6, 0.17, 1, { cast: true });
          if (!wet(j) && q < 0.07) { this.caveCluster(x, gy + 0.1, z, 0.5, CAVE_VIOLET, { n: 3 }); this.caveGlow(x, gy + 0.6, z, CAVE_VIOLET, 1.5, 6); }
        }
      }
      // 床に散る小石
      if (floor && H(cx, cz, 60) < 0.22 * dens) { const x = cx + (H(cx, cz, 61) - 0.5) * 1.8, z = cz + (H(cx, cz, 62) - 0.5) * 1.8, s = 0.05 + H(cx, cz, 63) * 0.1; if (free(x, z)) st(x, y + s * 0.25, z, s, H(x, z, 64)); }
    }
  },
  // 板の橋（地図の =）：一枚ずつ幅と高さのちがう古い板、杭と、たるんだ縄。lamp：何本おきの杭に、水晶のかけらの灯りをつけるか
  caveBridge(o = {}) {
    const T = this.T, seen = new Uint8Array(T.kind.length), W = [this.stdM('#6e6070'), this.stdM('#5c5062'), this.stdM('#7c6c78')], rope = this.stdM('#8a7c86');
    for (let i = 0; i < T.kind.length; i++) {
      if (!T.bridge[i] || seen[i]) continue;
      const b = T.bounds(T.flood(i, k => T.bridge[k] && !seen[k], k => { seen[k] = 1; })), x0 = b.c0 * CELL - T.hw, x1 = (b.c1 + 1) * CELL - T.hw, z0 = b.r0 * CELL - T.hd, z1 = (b.r1 + 1) * CELL - T.hd, y = T.h[i], xm = (x0 + x1) / 2, w = x1 - x0;
      let n = 0;
      for (let z = z0 - 0.35; z < z1 + 0.3; z += 0.38, n++) {
        const q = caveHash(xm, z, 1), e = caveHash(xm, z, 2);
        this.mg(W[Math.floor(q * 3)], new THREE.BoxGeometry(w - 0.12 + q * 0.22, 0.09, 0.32 + e * 0.035), xm + (e - 0.5) * 0.1, y - 0.045 + (q - 0.5) * 0.014, z + 0.19, [0, (e - 0.5) * 0.035, (q - 0.5) * 0.006]);
      }
      for (const s of [-1, 1]) {
        const px = xm + s * (w / 2 - 0.14), m = Math.max(1, Math.round((z1 - z0) / 2.4)), at = k => z0 + (z1 - z0) * k / m;
        this.mg(W[1], new THREE.BoxGeometry(0.16, 0.2, z1 - z0 + 0.6), xm + s * w * 0.32, y - 0.19, (z0 + z1) / 2);
        for (let k = 0; k <= m; k++) {
          const z = at(k), q = caveHash(px, z, 3);
          this.mg(W[Math.floor(q * 3)], new THREE.CylinderGeometry(0.065, 0.085, 2.3, 7), px, y - 0.1, z, [(q - 0.5) * 0.09, q * 6, s * (0.02 + q * 0.04)]);
          this.mg(rope, new THREE.TorusGeometry(0.085, 0.022, 5, 9), px, y + 0.84, z, [Math.PI / 2, 0, 0]);
          if (o.lamp && k % o.lamp === (s > 0 ? 0 : Math.floor(o.lamp / 2))) { this.caveCluster(px, y + 1.02, z, 0.3, CAVE_BLUE, { n: 2 }); this.caveGlow(px, y + 1.3, z, CAVE_BLUE, 1.6, 5.5); }
          if (k === m) continue;
          // 縄：杭から杭へ、まん中がたるむ
          for (const [hy, sag] of [[0.84, 0.17], [0.45, 0.13]]) {
            const cv = new THREE.QuadraticBezierCurve3(V3(px, y + hy, z), V3(px, y + hy - sag * 2 * (0.7 + q * 0.6), (z + at(k + 1)) / 2), V3(px, y + hy, at(k + 1)));
            this.mg(rope, new THREE.TubeGeometry(cv, 6, 0.024, 4), 0, 0, 0);
          }
        }
      }
    }
  },
  // 古い坑木の枠：坑道の両わきの柱と、上の横木（むかし、だれかが道を支えた跡）。(x, z)：道のまん中、w：道の幅
  caveTimber(x, z, w, h = 4) {
    const y = this.gy(x, z), a = this.stdM('#5e4c54'), b = this.stdM('#6c5860'), q = caveHash(x, z, 1) - 0.5;
    for (const s of [-1, 1]) {
      this.mg(s > 0 ? a : b, new THREE.BoxGeometry(0.3, h + 0.5, 0.3), x + s * (w / 2 + 0.05), y + h / 2 - 0.2, z, [q * 0.05, s * 0.1 + q * 0.2, s * 0.05]);
      this.mg(b, new THREE.BoxGeometry(0.18, 1.5, 0.2), x + s * (w / 2 - 0.5), y + h - 0.55, z, [0, 0, s * -0.78]);
      this.stone(x + s * (w / 2 - 0.1), y + 0.08, z + 0.22, [0.3, 0.2, 0.26], [0, q * 6, 0], CAVE_ROCK);
    }
    this.mg(a, new THREE.BoxGeometry(w + 1, 0.32, 0.34), x, y + h + 0.05, z, [0, q * 0.03, q * 0.05]);
  },
  // 奈落：下に霧の層と、闇からそびえる岩の塔（at：[x, z, てっぺんの高さ, 太さ]）
  caveAbyss(at = []) {
    const T = this.T; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < T.kind.length; i++) if (T.kind[i] === TK.VOID) { const x = T.cx(T.colOf(i)), z = T.cz(T.rowOf(i)); x0 = Math.min(x0, x - 2); x1 = Math.max(x1, x + 2); z0 = Math.min(z0, z - 2); z1 = Math.max(z1, z + 2); }
    [[-24, '#120c2c', 1], [-13, '#4a35a0', 0.75], [-9, '#4a3596', 0.55], [-5.5, '#3c2c7c', 0.34]].forEach(([y, col, al], k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), caveMistMat(col, al, k * 0.37)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.renderOrder = al < 1 ? 1 + k * 0.1 : 0; this.scene.add(m);
    });
    for (const [x, z, y, r] of at) { this.caveSpike(x, -25, z, y + 25, r, 1, { tower: true }); this.caveCluster(x + r * 0.35, y - 3.2, z + r * 0.3, 1.2, CAVE_VIOLET, { n: 5, up: [0.6, 0.6, 0.5] }); this.caveGlow(x + r * 0.8, y - 2.4, z + r * 0.8, CAVE_VIOLET, 2.4, 9); }
  },

  // 組み立ての終わりに：光を焼きこみ、ためた石筍・水晶をまとめて描く
  caveFinish() {
    const cav = this.v.cavern; if (!cav) return;
    const L = this.glows || [], grid = this.glowGrid = new Map(), o = [0, 0, 0];
    for (const g of L) for (let a = Math.floor((g.x - g.R) / 8); a <= Math.floor((g.x + g.R) / 8); a++) for (let b = Math.floor((g.z - g.R) / 8); b <= Math.floor((g.z + g.R) / 8); b++) { const k = a * 4096 + b; (grid.get(k) || grid.set(k, []).get(k)).push(g); }
    // 岩・床・水面：形は取りおきなので、光の置き方が同じなら、焼いた色もそのまま使う
    const sig = L.reduce((h, g) => (Math.imul(h, 31) + Math.round(g.x * 7 + g.y * 13 + g.z * 17 + g.I * 100)) | 0, L.length);
    if (cav.S.baked !== sig) {
      cav.S.baked = sig;
      for (const m of [...cav.meshes, ...cav.water]) {
        const g = m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, B = g.userData.base, w = !!g.attributes.aD;
        for (let i = 0; i < P.length; i += 3) { this.caveLit(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], o); for (let k = 0; k < 3; k++) C[i + k] = w ? o[k] : B[i + k] * (1 + o[k] * CAVE_BAKE); }
        g.attributes.color.needsUpdate = true;
      }
    }
    // 置いた石にも
    for (const p of this.stones || []) { this.caveLit(p[0], p[1] + 0.3, p[2], null, 0, 0, o); const c = this.stoneCol(p[5]).clone(); c.r *= 1 + o[0] * 1.7; c.g *= 1 + o[1] * 1.7; c.b *= 1 + o[2] * 1.7; p[5] = c; }
    this.caveFlushSpikes(); this.caveFlushCrystals();
    // 水面に映る光：水に近い、強い光から
    if (cav.water.length) {
      const S = cav.S, near = L.map(g => ({ g, w: g.I * (S.shore(g.x, g.z) > 0 ? 1.5 : 1 / (1 + this.caveWaterDist(g.x, g.z) * 0.25)) })).sort((a, b) => b.w - a.w), pick_ = [];
      for (const q of near) { if (pick_.length >= CAVE_LAMPS) break; if (!pick_.some(p => Math.hypot(p.g.x - q.g.x, p.g.z - q.g.z) < 7)) pick_.push(q); }
      const u = cav.water[0].material.uniforms; pick_.forEach(({ g }, i) => { u.lamps.value[i].w = Math.min(1.5, g.I * 0.6); u.lampC.value[i].set(g.col); });
      // 戦闘・会話の背景では区画ごと回して置くので、光の位置は描くときの置き方に合わせる
      const at = pick_.map(({ g }) => V3(g.x, g.y + 0.5, g.z)), q = V3(); cav.water.forEach(m => { m.onBeforeRender = () => at.forEach((p, i) => { q.copy(p).applyMatrix4(m.matrixWorld); u.lamps.value[i].set(q.x, q.y, q.z, u.lamps.value[i].w); }); });
    }
    // 主人公のまわりにただよう、小さな光のちり
    const v = this.v; v.emitters.push(dt => { const c = v.player && v.player.pos; if (c && v.p && Math.random() < dt * 5) v.p.emit(V3(c.x + (Math.random() - 0.5) * 16, c.y + 0.4 + Math.random() * 3.4, c.z - 4 + (Math.random() - 0.5) * 16), V3((Math.random() - 0.5) * 0.2, 0.06 + Math.random() * 0.1, (Math.random() - 0.5) * 0.2), hdr(Math.random() < 0.7 ? '#a88cff' : '#9cc4ff', 0.9), { life: 4.5, size: 0.035, drag: 0 }); });
  },
  caveWaterDist(x, z) { let d = 99; const T = this.T; for (let r = 1; r < 12 && d > 90; r += 1.5) for (let a = 0; a < 6.28; a += 0.8) { const i = T.at(x + Math.cos(a) * r, z + Math.sin(a) * r); if (i >= 0 && T.water[i]) { d = r; break; } } return d; },
  caveFlushSpikes() {
    const cells = new Map(); for (const s of this.spikes || []) { const k = (s[6].cast ? 'c' : 'n') + Math.floor(s[0] / INST_CELL) + ',' + Math.floor(s[2] / INST_CELL); (cells.get(k) || cells.set(k, []).get(k)).push(s); } this.spikes = [];
    const c0 = new THREE.Color(CAVE_ROCK), o = [0, 0, 0];
    for (const [key, list] of cells) {
      const P = [], C = [], I = [];
      for (const [x, y, z, h, r, up, op] of list) {
        const big = op.tower || op.pillar, sd = op.tower ? 11 : op.pillar ? 10 : r > 0.3 ? 10 : 6, sg = clamp(Math.round(h / (big ? 0.6 : 0.24)), 3, big ? 20 : 12), ph = caveHash(x, z, 70) * 20, lx = (caveHash(x, z, 71) - 0.5) * (op.pillar ? 0 : 0.16) * h * (up < 0 ? 0.35 : 1), lz = (caveHash(x, z, 72) - 0.5) * (op.pillar ? 0 : 0.16) * h * (up < 0 ? 0.35 : 1), v0 = P.length / 3;
        for (let q = 0; q <= sg; q++) {
          const t = q / sg, e = Math.abs(t * 2 - 1);
          let w = op.pillar ? 0.62 + 0.75 * e * e * e : op.tower ? 0.35 + 1.1 * Math.pow(1 - t, 0.7) : Math.pow(1 - t, 0.85) * (1 + 0.55 * Math.pow(1 - t, 6)) + 0.03;
          w *= 0.9 + 0.26 * fnoise(ph, t * h * (big ? 1.3 : 3.4) + ph, 2.2) + 0.04 * Math.sin(t * h * (big ? 3.1 : 9) + ph);   // 鍾乳石の、ふぞろいな輪のふくらみ
          for (let a = 0; a < sd; a++) {
            const an = a / sd * 6.283 + ph, rr = r * w * (0.82 + 0.36 * fnoise(Math.cos(an) * 1.4 + ph, t * h * 0.8, Math.sin(an) * 1.4)), px = x + Math.cos(an) * rr + lx * t * t, py = y + up * h * t, pz = z + Math.sin(an) * rr + lz * t * t;
            P.push(px, py, pz); this.caveLit(px, py, pz, Math.cos(an), 0.1, Math.sin(an), o);
            let b = (0.9 + 0.3 * fnoise(an * 2, t * h * 2.1, ph)) * (up > 0 ? 0.42 + 0.42 * Math.min(1, t * h * 0.8) : 0.34 + 0.6 * t); if (op.tower) b *= lerp(0.12, 1, caveSS(-18, -2, py));
            C.push(c0.r * b * (1 + o[0] * CAVE_BAKE), c0.g * b * (1 + o[1] * CAVE_BAKE), c0.b * b * (1 + o[2] * CAVE_BAKE));
          }
          if (q) for (let a = 0; a < sd; a++) { const A = v0 + (q - 1) * sd + a, B = v0 + (q - 1) * sd + (a + 1) % sd; up > 0 ? I.push(A, A + sd, B, B, A + sd, B + sd) : I.push(A, B, A + sd, B, B + sd, A + sd); }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.stoneMat()); m.castShadow = key[0] === 'c'; m.receiveShadow = true; this.scene.add(m);
    }
  },
  caveFlushCrystals() {
    const cells = new Map(); for (const s of this.crysL || []) { const k = Math.floor(s[0] / INST_CELL) + ',' + Math.floor(s[2] / INST_CELL); (cells.get(k) || cells.set(k, []).get(k)).push(s); } this.crysL = [];
    const mat = this.mc.caveCrys || (this.mc.caveCrys = caveCrystalMat());
    for (const list of cells.values()) {
      const b = { P: [], C: [], H: [], I: [] };
      for (const [x, y, z, h, r, d, col, gain] of list) caveGem(b, x, y, z, h, r, d, new THREE.Color(col).multiplyScalar(gain), caveHash(x * 3.3, z * 3.3 + y));
      this.scene.add(new THREE.Mesh(caveGemGeo(b), mat));
    }
  },
});
// 六角の水晶一本を b に足す：根もとより少し先が太く、先は中心からずれてとがる。both：下もとがる（宙に浮く水晶）
function caveGem(b, x, y, z, h, r, d, col, q, both) {
  const t = V3(...d).normalize(), u = V3().crossVectors(t, Math.abs(t.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize(), w = V3().crossVectors(t, u), v0 = b.P.length / 3, sk = 0.66 + q * 0.14, ph = q * 6.28;
  const put = (l, a, rr, e) => { b.P.push(x + t.x * l + (u.x * Math.cos(a) + w.x * Math.sin(a)) * rr, y + t.y * l + (u.y * Math.cos(a) + w.y * Math.sin(a)) * rr, z + t.z * l + (u.z * Math.cos(a) + w.z * Math.sin(a)) * rr); b.C.push(col.r, col.g, col.b); b.H.push(e, q); };
  const rad = i => r * (0.84 + 0.32 * (((q * 97 + i * 37) % 10) / 10));
  if (both) { put(-h * 0.5, 0, 0, 0.6); for (const [l, k, e] of [[-h * 0.14, 1, 0.45], [h * 0.1, 0.96, 0.7]]) for (let i = 0; i < 6; i++) put(l + (i % 3 - 1) * h * 0.025, ph + i * 1.0472, rad(i) * k, e); put(h * 0.5, ph, r * 0.1, 1); }
  else { put(0, 0, 0, 0); for (const [l, k, e] of [[0, 0.8, 0], [h * sk, 1, 0.7]]) for (let i = 0; i < 6; i++) put(l + (l ? (((q * 53 + i * 29) % 10) / 10 - 0.5) * h * 0.09 : 0), ph + i * 1.0472, rad(i) * k, e); put(h, ph, r * 0.22, 1); }
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, a = v0 + 1 + i, c = v0 + 1 + j; b.I.push(a, c, a + 6, c, c + 6, a + 6, a + 6, c + 6, v0 + 13); if (both) b.I.push(v0, c, a); }
}
function caveGemGeo(b) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.C, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(b.H, 2)); g.setIndex(b.I);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// ひとつだけの水晶の形（光の水晶・大水晶）。まん中が原点。both：上下ともとがる
function caveGemOne(h, r, both = true, q = 0.37) { const b = { P: [], C: [], H: [], I: [] }; caveGem(b, 0, both ? 0 : -h / 2, 0, h, r, [0, 1, 0], new THREE.Color('#ffffff'), q, both); return caveGemGeo(b); }
// 光の水晶の台・大水晶の台・湖の水晶
Object.assign(ZoneKit.prototype, {
  // 光の水晶の台：割れた岩から生えたように（当たり判定は、もとの台と同じ）
  caveLampBase(x, z) {
    this.col(x, z, 0.5, 0.8); const y = this.gy(x, z), q = caveHash(x, z, 80) * 6.28;
    this.stone(x, y + 0.32, z, [0.52, 0.48, 0.48], [0, q, 0], CAVE_ROCK);
    for (let i = 0; i < 5; i++) { const a = q + i * 1.257, e = caveHash(x + i, z, 81), px = x + Math.cos(a) * 0.52, pz = z + Math.sin(a) * 0.52; this.stone(px, y + 0.06, pz, 0.17 + e * 0.13, [0, e * 6, 0], CAVE_ROCK); if (i % 2 === 0) this.caveCrystal(px, y + 0.08, pz, 0.36 + e * 0.25, 0.07, [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], CAVE_VIOLET, 0.8); }
    this.caveGlow(x, y + 1.3, z, '#b49cff', 1.8, 7);
  },
  caveBigBase(x, z) {
    this.col(x, z, 1.5, 0.9); const y = this.gy(x, z);
    this.stone(x, y + 0.35, z, [1.35, 0.7, 1.3], [0, 0.6, 0], CAVE_ROCK, 2);
    for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, e = caveHash(x + i, z, 82); this.stone(x + Math.cos(a) * (1.25 + e * 0.25), y + 0.12, z + Math.sin(a) * (1.25 + e * 0.25), 0.26 + e * 0.26, [0, e * 6, 0], CAVE_ROCK); }
    this.caveGlow(x, y + 3, z, '#b49cff', 3, 12);
  },
  // 湖の中からつき出た、水晶の岩（at：[x, z, 大きさ]）。水は歩けないので、当たり判定はいらない
  caveLakeCrystals(at) {
    for (const [x, z, s] of at) {
      const i = this.T.at(x, z), y = this.T.cap[i]; if (!this.T.water[i]) continue;
      this.stone(x, y - 0.25, z, [s * 0.95, s * 0.42, s * 0.85], [0, caveHash(x, z, 83) * 6, 0], CAVE_ROCK, 2); this.stone(x + s * 0.8, y - 0.2, z + s * 0.3, s * 0.36, [0, 1, 0], CAVE_ROCK);
      this.caveCluster(x, y + s * 0.02, z, s, caveHash(x, z, 84) < 0.6 ? CAVE_BLUE : CAVE_VIOLET, { n: 7 }); this.caveGlow(x, y + s * 0.8, z, caveHash(x, z, 84) < 0.6 ? CAVE_BLUE : CAVE_VIOLET, 3, 12);
    }
  },
  // 光の鏡と、大水晶のまわり（caveDressing の keep）
  caveBeamKeep() { return (this.zone.seals || []).flatMap(S => S.beam ? [[...S.beam.from, 3], ...S.beam.mirrors.map(m => [m[0], m[1], 1.4])] : []); },
});
