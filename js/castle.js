// ============================================================
//  魔王城の見た目（ARCH_STYLES の gothic：城の中 castle・中庭 demoncourt。城の外観は gothicLite）
//   ・石組みと「光の地図」は古代遺跡と同じ仕組み（js/ruins.js の ruinMat・buildRuin・ruinPut）。遺跡の部品に変わらないよう、view.ruin でなく view.gothic に持つ
//   ・灯り（燭台・かがり火・シャンデリア・色ガラスの窓）は、点光源を足さずに床と壁へ焼きこむ（ruinGlow → ruinFinish）
//  道の形・当たり判定は地図のまま。区画の乱数（K.r）は使わない
// ============================================================
const GO = { wall: '#7c7080', wallB: '#9a8c9a', joint: '#332a38', trim: '#a89ca8', pale: '#b8acb6', dark: '#554a5c', shade: '#3c3244', slate: '#3d3a5c', warm: '#ffb890', gold: '#e0ae52', goldD: '#a87a34', iron: '#2c2734', ob: '#3a3048', pink: '#ff8ad8', velvet: '#7446c0', red: '#b83444' };

// ---------------- 絵 ----------------
const castleTex = (key, w, h, draw, o = {}) => {
  if (TexCache['castle_' + key]) return TexCache['castle_' + key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, seeded(key.length * 977 + w));
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return (TexCache['castle_' + key] = t);
};
// 床：2m の石の市松。角ごとに小さなひし形（R 明るさ・G 目地の高さ・B 色の別。ruinMat が読む）
const castleFloorTex = () => castleTex('floor', 1024, 1024, (g, S, _, rnd) => {
  const u = S / 4; g.fillStyle = 'rgb(70,0,128)'; g.fillRect(0, 0, S, S);
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
    const B = (a + b) % 2 ? 225 : 30, L = 118 + rnd() * 18, x = a * u, y = b * u, f = (i, l, h) => { g.fillStyle = `rgb(${l | 0},${h},${B})`; g.fillRect(x + i, y + i, u - i * 2, u - i * 2); };
    f(2, L + 26, 140); f(6, L - 12, 210); f(9, L, 255); f(26, L - 20, 220); f(29, L + 5, 255);   // ふち・面・内がわの細い溝
    g.save(); g.beginPath(); g.rect(x + 9, y + 9, u - 18, u - 18); g.clip();
    for (let i = 0; i < 5; i++) {   // 石の筋
      g.strokeStyle = `rgba(${L + (rnd() < 0.5 ? -34 : 40)},255,${B},.5)`; g.lineWidth = 0.8 + rnd() * 1.6; g.beginPath(); let p = x + rnd() * u, q = y + rnd() * u, an = rnd() * 6.3; g.moveTo(p, q);
      for (let k = 0; k < 9; k++) { an += (rnd() - 0.5) * 1.1; p += Math.cos(an) * 20; q += Math.sin(an) * 20; g.lineTo(p, q); } g.stroke();
    }
    g.restore();
  }
  for (let b = 0; b <= 4; b++) for (let a = 0; a <= 4; a++) for (const [r, l, B] of [[25, 60, 128], [22, 150, 255], [13, 104, 20]]) { g.fillStyle = `rgb(${l},255,${B})`; g.beginPath(); g.moveTo(a * u, b * u - r); g.lineTo(a * u + r, b * u); g.lineTo(a * u, b * u + r); g.lineTo(a * u - r, b * u); g.fill(); }
}, { data: true });
// 猫の顔の輪かく・肉球
const castleCat = (g, x, y, s) => { g.beginPath(); g.moveTo(x - 0.82 * s, y - 0.25 * s); g.lineTo(x - 0.86 * s, y - 1.12 * s); g.lineTo(x - 0.3 * s, y - 0.72 * s); g.quadraticCurveTo(x, y - 0.8 * s, x + 0.3 * s, y - 0.72 * s); g.lineTo(x + 0.86 * s, y - 1.12 * s); g.lineTo(x + 0.82 * s, y - 0.25 * s); g.bezierCurveTo(x + 1.12 * s, y + 0.5 * s, x + 0.5 * s, y + 0.8 * s, x, y + 0.8 * s); g.bezierCurveTo(x - 0.5 * s, y + 0.8 * s, x - 1.12 * s, y + 0.5 * s, x - 0.82 * s, y - 0.25 * s); g.closePath(); };
const castlePaw = (g, x, y, s) => { g.beginPath(); g.ellipse(x, y + s * 0.24, s * 0.44, s * 0.36, 0, 0, 6.3); for (const [a, b, r] of [[-0.52, -0.14, 0.16], [-0.19, -0.42, 0.18], [0.19, -0.42, 0.18], [0.52, -0.14, 0.16]]) { g.moveTo(x + (a + r) * s, y + b * s); g.ellipse(x + a * s, y + b * s, r * s, r * s * 1.2, 0, 0, 6.3); } };
// 色ガラスの窓（先のとがった縦長）：紫と桃色のガラスに鉛の桟。上に三日月、まん中に猫
const castleGlassTex = () => castleTex('glass', 256, 896, (g, W, H, rnd) => {
  const P = ['#5a2f9a', '#7a3fc0', '#9a4fc8', '#c85ab8', '#4a3aa8', '#8a48b8']; g.fillStyle = '#140c20'; g.fillRect(0, 0, W, H);
  for (let y = -32; y < H + 32; y += 64) for (let x = -32; x < W + 32; x += 64) for (const [dx, dy] of [[0, 0], [32, 32]]) { const c = P[(rnd() * P.length) | 0]; g.fillStyle = c; g.globalAlpha = 0.72 + rnd() * 0.28; g.beginPath(); g.moveTo(x + dx, y + dy - 29); g.lineTo(x + dx + 29, y + dy); g.lineTo(x + dx, y + dy + 29); g.lineTo(x + dx - 29, y + dy); g.fill(); }
  g.globalAlpha = 1;
  const disc = (y, r, bg) => { g.fillStyle = '#140c20'; g.beginPath(); g.arc(W / 2, y, r + 7, 0, 6.3); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(W / 2, y, r, 0, 6.3); g.fill(); };
  disc(212, 62, '#3a2a8a'); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(W / 2, 212, 42, 0, 6.3); g.fill(); g.fillStyle = '#3a2a8a'; g.beginPath(); g.arc(W / 2 + 20, 202, 38, 0, 6.3); g.fill();
  disc(478, 88, '#e070b8'); g.fillStyle = '#2a1640'; castleCat(g, W / 2, 490, 56); g.fill(); g.fillStyle = '#ffd98a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * 23, 492, 9, 13, 0, 0, 6.3); g.fill(); }
  disc(742, 58, '#4a3aa8'); g.fillStyle = '#ffb0e0'; castlePaw(g, W / 2, 744, 38); g.fill();
  g.strokeStyle = '#140c20'; g.lineWidth = 9; g.strokeRect(0, 0, W, H); g.lineWidth = 6; for (const y of [330, 612, 840]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
});
// 布の地：綾の織り目と、うすい肉球・つる草の模様（くり返し 2m）。じゅうたんの内がわ
const castleFieldTex = col => castleTex('field' + col, 512, 512, (g, S, _, rnd) => {
  const c = new THREE.Color(col), rgba = (k, a) => { const q = c.clone().multiplyScalar(k); return `rgba(${[q.r, q.g, q.b].map(v => Math.round(Math.pow(clamp(v, 0, 1), 1 / 2.2) * 255)).join()},${a})`; };
  g.fillStyle = rgba(1, 1); g.fillRect(0, 0, S, S); for (let i = 0; i < 5200; i++) { g.fillStyle = rgba(rnd() < 0.5 ? 0.72 : 1.3, 0.16); g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 5, 1.5); }
  const motif = (x, y) => { g.fillStyle = rgba(0.5, 0.75); g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.5) * 92, y + Math.sin(a + 0.5) * 92, x + Math.cos(a) * 118, y + Math.sin(a) * 118); g.quadraticCurveTo(x + Math.cos(a - 0.5) * 92, y + Math.sin(a - 0.5) * 92, x, y); } g.fill(); g.fillStyle = rgba(1, 1); g.beginPath(); g.arc(x, y, 50, 0, 6.3); g.fill(); g.fillStyle = rgba(1.75, 0.8); castlePaw(g, x, y, 34); g.fill(); };
  for (const [x, y] of [[S / 4, S / 4], [S * 0.75, S * 0.75], [-S / 4, S * 0.75], [S * 1.25, S / 4]]) motif(x, y);
});
// じゅうたんのふち（くり返し 1m × 幅 0.5m）：金の線にはさまれた、つながるひし形
const castleEdgeTex = col => castleTex('edge' + col, 256, 128, (g, W, H) => {
  const dk = '#' + new THREE.Color(col).multiplyScalar(0.36).getHexString(); g.fillStyle = dk; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d8a64c'; g.fillRect(0, 4, W, 13); g.fillRect(0, H - 15, W, 9); g.fillStyle = '#8a6028'; g.fillRect(0, 15, W, 3); g.fillRect(0, H - 7, W, 2);
  for (let i = 0; i < 4; i++) { const x = i * 64 + 32, y = 64; g.fillStyle = '#d8a64c'; g.beginPath(); g.moveTo(x, y - 30); g.lineTo(x + 26, y); g.lineTo(x, y + 30); g.lineTo(x - 26, y); g.fill(); g.fillStyle = dk; g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + 17, y); g.lineTo(x, y + 20); g.lineTo(x - 17, y); g.fill(); g.fillStyle = '#e8c070'; g.beginPath(); g.arc(x, y, 5.5, 0, 6.3); g.fill(); g.beginPath(); g.arc(i * 64, y, 4, 0, 6.3); g.arc(W, y, 4, 0, 6.3); g.fill(); }
});
// 壁の旗：ひだの陰、金のふち、冠をかぶった猫の紋と肉球
const castleBannerTex = col => castleTex('banner' + col, 256, 512, (g, W, H, rnd) => {
  g.fillStyle = col; g.fillRect(0, 0, W, H); for (let i = 0; i < 3000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; g.fillRect(rnd() * W, rnd() * H, 1, 3 + rnd() * 8); }
  g.strokeStyle = '#dca94e'; g.lineWidth = 9; g.strokeRect(13, 13, W - 26, H + 40); g.lineWidth = 2.5; g.strokeRect(25, 25, W - 50, H + 40);
  g.fillStyle = '#f2b8dc'; castleCat(g, W / 2, 196, 62); g.fill(); g.fillStyle = col; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * 25, 196, 9, 14, 0, 0, 6.3); g.fill(); }
  g.fillStyle = '#eec066'; g.beginPath(); g.moveTo(92, 124); g.lineTo(84, 84); g.lineTo(108, 104); g.lineTo(128, 72); g.lineTo(148, 104); g.lineTo(172, 84); g.lineTo(164, 124); g.fill();
  g.fillStyle = '#eec066'; castlePaw(g, W / 2, 338, 36); g.fill();
  for (const x of [0, 1, 2, 3]) { const q = g.createLinearGradient(x * 64, 0, x * 64 + 64, 0); q.addColorStop(0, 'rgba(0,0,0,.3)'); q.addColorStop(0.45, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(0,0,0,.24)'); g.fillStyle = q; g.fillRect(x * 64, 0, 64, H); }
});
const castleMat = (key, tex, o = {}) => TexCache['castleM_' + key] || (TexCache['castleM_' + key] = new THREE.MeshStandardMaterial({ map: tex(), roughness: 0.92, metalness: 0, ...o }));

// ---------------- 材質と光の地図 ----------------
function gothicMats(R, o = {}) {
  const sh = { top: o.lite ? 0 : 1 };
  return {
    wall: ruinMat(R, 'block', GO.wall, GO.wallB, { j: GO.joint, ...sh }), cliff: ruinMat(R, 'block', GO.wall, GO.wallB, { j: GO.joint, ...sh }), wall2: ruinMat(R, 'stone', GO.trim, GO.trim, sh),
    ceil: ruinMat(R, 'block', new THREE.Color('#6a5c6c').multiplyScalar(1.6), new THREE.Color('#7c6c7c').multiplyScalar(1.6), { j: '#4a3e50', top: 0 }), step: ruinMat(R, 'stone', GO.pale, GO.pale, sh),
    block: ruinMat(R, 'block', '#dcd6dc', '#ffffff', { vc: true, j: '#4a4250', ...sh }), stone: ruinMat(R, 'stone', '#ffffff', '#ffffff', { vc: true, ...sh }),
    gold: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.55, roughness: 0.38, emissive: '#7a4a14', emissiveIntensity: 0.3 }),
    iron: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.5, roughness: 0.5 }),
    gloss: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.25, roughness: 0.34 }),   // 磨いた黒い石
    cloth: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 0, roughness: 0.95, side: THREE.DoubleSide }),
    leaf: null,
  };
}
function buildGothic(view, T, S) {
  const R = buildRuin(view, T, S, { out: false, mats: gothicMats }); view.ruin = null; view.gothic = R;
  // 床：部屋は磨いた市松、中庭と地下（zone.flag）は大小の石だたみ
  R.mats.floor = T.open || view.zone.flag ? ruinMat(R, 'flag', '#6a6070', '#857a88', { j: '#332c3a' }) : ruinMat(R, 'flag', '#433a4a', '#7c707e', { j: '#1e1826', tex: castleFloorTex(), nz: 0.12, rough: 0.42 });
  // 中庭は空の色に沈むので、石の色を明るく
  if (T.open) { const up = c => new THREE.Color(c).multiplyScalar(1.45); R.mats.floor = ruinMat(R, 'flag', up('#6a6070'), up('#857a88'), { j: '#3c3444' }); R.mats.wall = ruinMat(R, 'block', up(GO.wall), up(GO.wallB), { j: '#3c3242', top: 1 }); R.mats.wall2 = ruinMat(R, 'stone', up(GO.trim), up(GO.trim), { top: 1 }); }
  R.mats.path = ruinMat(R, 'flag', '#a095a0', '#b4a8b0', { j: '#4a4250', nz: 0.5 });
  R.mats.bead = new THREE.MeshStandardMaterial({ color: GO.gold, metalness: 0.5, roughness: 0.4, emissive: '#7a4a14', emissiveIntensity: 0.3 });
  const gl = castleGlassTex(); R.mats.stain = TexCache.castleStain || (TexCache.castleStain = new THREE.MeshStandardMaterial({ map: gl, emissiveMap: gl, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.35 }));
  return R;
}

// ---------------- 壁（buildArchitecture の palace の壁のかわり） ----------------
// 幅木と金の細い線、持ち送りのならぶ軒。4 マスごとの付け柱（三本の束ね柱）から、天井の梁へ弓なりの腕がのびる
function gothicWallTrim(acc, ex, ez, nx, nz, y0, top, pil, open) {
  const W = acc('wall2'), rx = nz, rz = -nx, c = CELL;
  W.slab(ex, ez, nx, nz, c, y0, y0 + 0.36, 0.2); W.slab(ex, ez, nx, nz, c, y0 + 0.36, y0 + 0.62, 0.12); acc('bead').slab(ex, ez, nx, nz, c, y0 + 0.62, y0 + 0.67, 0.07);
  if (top - y0 < 5) return;
  const cy = Math.min(top - 1.5, y0 + 6.7);
  for (const u of [-0.75, -0.25, 0.25, 0.75]) W.slab(ex + rx * u * c / 2, ez + rz * u * c / 2, nx, nz, 0.2, cy - 0.3, cy, 0.17);
  W.slab(ex, ez, nx, nz, c, cy, cy + 0.2, 0.24); acc('bead').slab(ex, ez, nx, nz, c, cy + 0.2, cy + 0.25, 0.2); W.slab(ex, ez, nx, nz, c, cy + 0.25, cy + 0.42, 0.32);
  W.slab(ex, ez, nx, nz, c, top - 0.34, top, 0.22);
  if (open && top - cy > 3) {   // 中庭：壁の上の帯と凸凹の石
    W.slab(ex, ez, nx, nz, c, top - 2, top - 1.76, 0.14); acc('bead').slab(ex, ez, nx, nz, c, top - 2.06, top - 2, 0.1);
    const mx = ex - nx * 0.4, mz = ez - nz * 0.4; acc('wall', 4).box(mx - 0.5, top, mz - 0.5, mx + 0.5, top + 1, mz + 0.5, 'b'); W.box(mx - 0.58, top + 1, mz - 0.58, mx + 0.58, top + 1.16, mz + 0.58, '');
  }
  if (!pil) return;
  const [px, pz] = pil, y = cy + 0.42, P = (u, v, d) => [px + rx * u + nx * d, v, pz + rz * u + nz * d], up = open ? y : top - 0.3;
  W.slab(px, pz, nx, nz, 1.2, y0, y0 + 0.42, 0.48); W.slab(px, pz, nx, nz, 1.06, y0 + 0.42, y0 + 0.74, 0.4); acc('bead').slab(px, pz, nx, nz, 1.0, y0 + 0.74, y0 + 0.8, 0.38);
  for (const [u, r] of [[-0.34, 0.13], [0.34, 0.13], [0, 0.2]]) {   // 半円の柱（角 5 つ）
    const d0 = u ? 0.06 : 0.14, v0 = y0 + 0.8, N = 5, A = k => Math.PI * (1 - k / N);
    for (let k = 0; k < N; k++) { const a = A(k), b = A(k + 1), p = P(u + Math.cos(a) * r, v0, d0 + Math.sin(a) * r), q = P(u + Math.cos(b) * r, v0, d0 + Math.sin(b) * r); W.quad(p, q, [q[0], up, q[2]], [p[0], up, p[2]]); }
  }
  W.slab(px, pz, nx, nz, 0.94, cy - 0.32, cy, 0.38); W.slab(px, pz, nx, nz, 1.12, cy, y, 0.46);
  for (const s of [-1, 1]) { const a = P(s * 0.34 - 0.17, y, 0.42), b = P(s * 0.34 + 0.17, y, 0.42), t = P(s * 0.42, y + 0.42, 0.26); W.quad(a, b, t, t); W.quad(b, P(s * 0.34 + 0.17, y, 0.1), t, t); W.quad(P(s * 0.34 - 0.17, y, 0.1), a, t, t); }   // 猫の耳
  if (open || top - y < 1) return;
  const N = 6, H = top - 0.5 - y, L = 1.9, a = k => { const q = k / N * Math.PI / 2; return [0.3 + L * (1 - Math.cos(q)), y + H * Math.sin(q)]; }, w = 0.15;   // 腕
  for (let k = 0; k < N; k++) {
    const [d0, v0] = a(k), [d1, v1] = a(k + 1), t = top - 0.3; W.quad(P(-w, v0, d0), P(w, v0, d0), P(w, v1, d1), P(-w, v1, d1));
    W.quad(P(w, v0, d0), P(w, v0 + 0.3, Math.max(0, d0 - 0.3)), P(w, Math.min(t, v1 + 0.26), Math.max(0, d1 - 0.1)), P(w, v1, d1)); W.quad(P(-w, v0 + 0.3, Math.max(0, d0 - 0.3)), P(-w, v0, d0), P(-w, v1, d1), P(-w, Math.min(t, v1 + 0.26), Math.max(0, d1 - 0.1)));
  }
}
// 色ガラスの窓：先のとがった縦長の窓。石の抱き・ふち・窓台
function gothicWindow(acc, ex, ez, nx, nz, y0, top, R) {
  const W = acc('wall', 4), F = acc('wall2'), rx = nz, rz = -nx, c = CELL / 2, hw = 0.7, sill = y0 + 1.25, apex = Math.min(top - 1.2, y0 + 7), sp = apex - hw * 1.732, P = (u, v, d = 0) => [ex + rx * u + nx * d, v, ez + rz * u + nz * d];
  const at = u => sp + Math.sqrt(Math.max(0, 4 * hw * hw - (hw + Math.abs(u)) ** 2)), N = 10, U = Array.from({ length: N + 1 }, (_, i) => hw * (i / N * 2 - 1)), face = (G, u0, u1, a0, a1, b0, b1, d = 0, uv) => G.quad(P(u0, a0, d), P(u1, a1, d), P(u1, b1, d), P(u0, b0, d), uv);
  face(W, -c, c, y0, y0, sill, sill); for (const s of [-1, 1]) face(W, Math.min(s * c, s * hw), Math.max(s * c, s * hw), sill, sill, top, top);
  const tx = (u, v) => [u / hw / 2 + 0.5, (v - sill) / (apex - sill)];
  for (let i = 0; i < N; i++) {
    const u0 = U[i], u1 = U[i + 1], a = at(u0), b = at(u1); face(W, u0, u1, a, b, top, top);
    face(acc('stain'), u0, u1, sill, sill, a, b, -0.3, [tx(u0, sill), tx(u1, sill), tx(u1, b), tx(u0, a)]);
    F.quad(P(u0, a, -0.3), P(u1, b, -0.3), P(u1, b), P(u0, a));   // 抱き（アーチの内がわ）
    const o = u => [u * 1.24, u ? at(u) + 0.16 * (1 - Math.abs(u / hw)) : at(0) + 0.3], [p0, q0] = o(u0), [p1, q1] = o(u1); F.quad(P(u0, a, 0.1), P(u1, b, 0.1), P(p1, q1, 0.1), P(p0, q0, 0.1)); F.quad(P(p0, q0, 0.1), P(p1, q1, 0.1), P(p1, q1), P(p0, q0)); F.quad(P(u0, a), P(u1, b), P(u1, b, 0.1), P(u0, a, 0.1));
  }
  for (const s of [-1, 1]) { const a = [P(s * hw, sill, -0.3), P(s * hw, sill), P(s * hw, sp), P(s * hw, sp, -0.3)]; F.quad(...(s > 0 ? [a[1], a[0], a[3], a[2]] : a)); F.slab(ex + rx * s * (hw + 0.085), ez + rz * s * (hw + 0.085), nx, nz, 0.17, sill, sp, 0.1); }
  F.slab(ex, ez, nx, nz, CELL, sill - 0.22, sill, 0.28); acc('bead').slab(ex, ez, nx, nz, CELL, sill - 0.27, sill - 0.22, 0.2);
  F.quad(P(-hw, sill), P(hw, sill), P(hw, sill, -0.3), P(-hw, sill, -0.3));
  F.slab(ex, ez, nx, nz, CELL, y0, y0 + 0.36, 0.2); F.slab(ex, ez, nx, nz, CELL, y0 + 0.36, y0 + 0.62, 0.12); F.slab(ex, ez, nx, nz, CELL, top - 0.34, top, 0.22);
  R.glows.push({ x: ex + nx * 1.3, z: ez + nz * 1.3, c: new THREE.Color('#b070ff'), I: 0.75, R: 4.6 });
}

// ---------------- 形 ----------------
const CASTLE_G = {}, castleMemo = (k, fn) => CASTLE_G[k] || (CASTLE_G[k] = fn());
// 折れ線 path [[u, v]…] にそって、断面 prof [[外へ, 手前へ]…] を引きのばす（面ごとに角を立てる）
function castleSweep(path, prof, closed) {
  const G = { p: [], ix: [] }, n = path.length, nm = path.map((q, i) => { const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t) || 1; return [-t[1] / l, t[0] / l]; });
  const cu = prof.reduce((s, q) => s + q[0], 0) / prof.length, cd = prof.reduce((s, q) => s + q[1], 0) / prof.length;
  for (let k = 0; k < prof.length - 1; k++) {
    const A = prof[k], B = prof[k + 1], flip = (B[1] - A[1]) * ((A[0] + B[0]) / 2 - cu) - (B[0] - A[0]) * ((A[1] + B[1]) / 2 - cd) > 0, o = G.p.length / 3;
    path.forEach((q, i) => { for (const [a, d] of [A, B]) G.p.push(q[0] + nm[i][0] * a, q[1] + nm[i][1] * a, d); });
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = o + i * 2, b = o + (i + 1) % n * 2; flip ? G.ix.push(a, a + 1, b, b, a + 1, b + 1) : G.ix.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  return ruinNormals(G);
}
const castleFlat = (shape, z = 0, seg = 10) => { const g = new THREE.ShapeGeometry(shape, seg); if (z) g.translate(0, 0, z); return ruinFrom(g); };
// 先のとがったアーチの道（左の足もと → 頂点 → 右の足もと）
const castleArch = (hw, sp, v0 = 0, n = 7) => { const L = [[-hw, v0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 3; L.push([hw - 2 * hw * Math.cos(a), sp + 2 * hw * Math.sin(a)]); } return [...L, ...L.slice(0, -1).reverse().map(([u, v]) => [-u, v])]; };
const castleShape = L => { const s = new THREE.Shape(); L.forEach(([u, v], i) => i ? s.lineTo(u, v) : s.moveTo(u, v)); s.closePath(); return s; };
// 束ね柱の断面：太い丸 4 本と細い丸 4 本。rows は [高さ, 外へふくらむ量, 濃さ]。丸と丸の境目は角を立てる（頂点を分ける）
function castleCluster(r, rows, seg) {
  const big = [0.68 * r, 0.36 * r], sm = [0.8 * r, 0.2 * r], ray = ([d, q], a) => { const k = d * Math.sin(a); return Math.abs(k) >= q ? 0 : d * Math.cos(a) + Math.sqrt(q * q - k * k); };   // 中心からの線が丸から出る所
  let cr = 0; while (cr < Math.PI / 4 && ray(big, cr) > ray(sm, Math.PI / 4 - cr)) cr += 0.002;
  const G = { p: [], c: [], ix: [] };
  for (let i = 0; i < 8; i++) {
    const B = i % 2 ? sm : big, half = i % 2 ? Math.PI / 4 - cr : cr, mid = i * Math.PI / 4, o = G.p.length / 3, w = seg + 1;
    for (const [y, off, k] of rows) for (let j = 0; j <= seg; j++) { const u = j / seg * 2 - 1, a = u * half, q = Math.max(ray(B, a), r * 0.5) + off; G.p.push(Math.cos(mid + a) * q, y, Math.sin(mid + a) * q); G.c.push(k * (1 - 0.42 * Math.pow(Math.abs(u), 5))); }
    for (let n = 0; n < rows.length - 1; n++) for (let j = 0; j < seg; j++) { const a = o + n * w + j; G.ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  }
  return ruinNormals(G);
}
// 炎：しずく形
const castleFlame = s => new THREE.LatheGeometry([[0, 0], [0.07, 0.04], [0.1, 0.12], [0.07, 0.24], [0.025, 0.36], [0, 0.42]].map(([r, y]) => new THREE.Vector2(r * s, y * s)), 7);

Object.assign(ZoneKit.prototype, {
  // ---- 壁の飾り：四マスおきに、先のとがったアーチのくぼみ。中に旗と燭台を交互に（もとの demonDecor と同じ所） ----
  gothicDecor(o) {
    const col = o.flame || GO.pink, cloth = '#' + new THREE.Color(o.cloth ? ZMAT[o.cloth][0] : '#b02a4a').lerp(new THREE.Color('#5a1a50'), 0.25).getHexString(), flame = this.glow(col, 2.4), core = this.glow('#fff0f8', 2.2), halo = new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 0.42), blending: THREE.AdditiveBlending, depthWrite: false });
    const bm = castleMat('banner' + cloth, () => castleBannerTex(cloth), { side: THREE.DoubleSide }), open = this.T.open, notes = this.zone.notes || [];
    this.wallSpots((f, along) => {
      if (along % 4 !== 2 || (o.skip && o.skip(f))) return;
      const H = f.top - f.y, ry = f.rot[1], put = (kind, G, u, v, d, c, q = {}) => this.ruinPut(kind, G, ...f.P(u, v, d), c, { ...q, r: [0, ry, 0] });
      const tall = H > 7 && !notes.some(n => Math.hypot(n.at[0] + (n.mark ? n.mark[0] : 0) - f.x, n.at[1] + (n.mark ? n.mark[2] : 0) - f.z) < 2.2);
      if (tall) {
        put('stone', castleMemo('arch', () => castleSweep(castleArch(1.5, 3.5, 0.67), [[-0.12, 0.02], [-0.12, 0.1], [-0.02, 0.2], [0.1, 0.2], [0.16, 0.12], [0.16, 0]])), 0, 0, 0, GO.pale);
        put('stone', castleMemo('niche', () => castleFlat(castleShape(castleArch(1.42, 3.5, 0.67)), 0.02)), 0, 0, 0, '#463c4c');
        for (const s of [-1, 1]) this.ruinPut('stone', ruinBlockGeo(0.46, 0.2, 0.34, 0.04), ...f.P(s * 1.53, 3.5, 0.12), GO.trim, { r: [0, ry, 0] });
      }
      if (o.banners !== false && Math.floor(along / 4) % 2 === 0 && H > 7) {
        const y = 4.95; this.ruinPut('gold', castleMemo('rod', () => ruinFrom(new THREE.CylinderGeometry(0.045, 0.045, 2, 8).rotateZ(Math.PI / 2))), ...f.P(0, y, 0.3), GO.gold, { r: [0, ry, 0] });
        for (const s of [-1, 1]) { this.ruinPut('gold', castleMemo('knob', () => ruinFrom(new THREE.SphereGeometry(0.1, 8, 6))), ...f.P(s * 1.02, y, 0.3), GO.gold); this.ruinPut('gold', ruinBlockGeo(0.07, 0.07, 0.3, 0.01), ...f.P(s * 0.8, y, 0.15), GO.goldD, { r: [0, ry, 0] }); }
        const g = new THREE.PlaneGeometry(1.5, 3.3, 8, 6), p = g.attributes.position;   // ひだのある布。すそは二またに切れこむ
        for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.75, t = 0.5 - p.getY(i) / 3.3; p.setZ(i, Math.sin(u * 7 + 0.6) * 0.045 * (0.25 + t)); if (t > 0.8) p.setY(i, p.getY(i) + (1 - Math.abs(u)) * 0.45 * (t - 0.8) * 5); }
        g.computeVertexNormals(); this.mg(bm, g, ...f.P(0, y - 1.66, 0.28), f.rot);
      } else {
        const y = 2.75; this.ruinPut('iron', ruinBlockGeo(0.24, 0.7, 0.07, 0.03), ...f.P(0, y - 0.15, 0.06), GO.iron, { r: [0, ry, 0] }); this.ruinPut('iron', ruinBlockGeo(0.07, 0.07, 0.36, 0.01), ...f.P(0, y - 0.1, 0.22), GO.iron, { r: [0, ry, 0] });
        this.ruinPut('gold', castleMemo('cup', () => ruinLathe([[0.02, -0.2, 0.6], [0.06, -0.14], [0.05, -0.08, 0.7], [0.16, 0.02], [0.2, 0.12], [0.17, 0.12, 0.5], [0.1, 0.04, 0.4]], 12)), ...f.P(0, y, 0.42), GO.gold);
        this.mg(flame, castleFlame(1.15), ...f.P(0, y + 0.06, 0.42)); this.mg(core, castleFlame(0.55), ...f.P(0, y + 0.07, 0.44));
        const sp = new THREE.Sprite(halo); sp.scale.setScalar(1.3); sp.position.set(...f.P(0, y + 0.28, 0.46)); this.scene.add(sp);
        const q = f.P(0, 0, 0.9); this.ruinGlow(q[0], q[2], castleWarm(col), open ? 0.8 : 0.9, 5);
      }
    });
  },
  // ---- 柱：束ね柱。壁の付け柱と同じ高さの柱頭から、朝顔の形に広がって天井を受ける（h は元の高さ＝当たり判定だけに使う） ----
  gothicPillar(x, z, h, r) {
    this.boxCol(x, z, r * 2.6, r * 2.6, 0.5); this.col(x, z, r * 1.3, h);
    const y = this.gy(x, z), top = this.T.ceilOf(this.T.at(x, z)) - y, cap = Math.min(top - 1.5, 6.7) + 0.42, low = GFX.low ? 4 : 6, P = (G, v, c, o) => this.ruinPut('stone', G, x, y + v, z, c, o);
    // 足もと：四角い台、八角の台、くり形
    this.ruinBlk(x, y, z, r * 2.6, 0.16, r * 2.6, GO.trim, { base: y, v: 0.03 });
    P(castleMemo('pfoot' + r, () => { const n = ruinLathe([[r * 1.36, 0], [r * 1.36, 0.3], [r * 1.28, 0.36]], 8), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(n.p, 3)); g.setIndex([...n.ix]); const f = g.toNonIndexed(); f.computeVertexNormals(); return ruinFrom(f); }), 0.16, GO.trim, { r: [0, Math.PI / 8, 0] });
    // 柱：石の継ぎ目・まん中の細い帯・柱頭まで、同じ束の断面でつなぐ
    const rows = [[0.52, 0.12, 0.7], [0.58, 0.16, 1], [0.66, 0.16, 1], [0.72, 0.06, 0.62], [0.78, 0.09, 1], [0.84, 0.09, 1], [0.9, 0, 0.7], [0.96, 0, 1]], mid = cap * 0.55, joint = v => rows.push([v - 0.05, 0, 1], [v - 0.012, 0, 1], [v, -0.012, 0.5], [v + 0.012, 0, 1], [v + 0.05, 0, 1]);
    joint(1.85); joint(2.8); rows.push([mid - 0.16, 0, 0.95], [mid - 0.13, 0.05, 0.75], [mid - 0.09, 0.075, 1], [mid + 0.09, 0.075, 1], [mid + 0.13, 0.05, 1], [mid + 0.16, 0, 0.75]); joint(mid + 0.95); joint(mid + 1.8);
    rows.push([cap - 1.0, 0, 1], [cap - 0.97, 0.06, 0.72], [cap - 0.9, 0.06, 1], [cap - 0.87, 0, 0.66], [cap - 0.6, 0.02, 0.9], [cap - 0.38, 0.1 * r + 0.06, 1], [cap - 0.24, 0.34 * r, 1]);
    P(castleMemo('pclu' + [r, cap, low], () => castleCluster(r, rows, low)), 0, GO.pale, { base: y });
    for (const v of [mid, cap - 0.935]) this.ruinPut('gold', castleMemo('pline' + [r, low], () => castleCluster(r, [[-0.022, 0.06, 0.7], [-0.018, 0.088, 1], [0.018, 0.088, 1], [0.022, 0.06, 0.8]], low)), x, y + v, z, GO.gold);
    this.ruinBlk(x, y + cap - 0.24, z, r * 2.5, 0.12, r * 2.5, GO.trim, { v: 0.03 }); this.ruinBlk(x, y + cap - 0.12, z, r * 2.8, 0.14, r * 2.8, GO.pale, { v: 0.03 });
    // 柱頭の上：朝顔の形に広がる石の面と、その上を走る 8 本の筋。天井ぎわはふちの輪で受ける
    const H = top - cap, L = r * 0.62 + 1.25, fan = (n, o = 0) => Array.from({ length: n }, (_, k) => { const q = k / (n - 1) * Math.PI / 2; return [r * 0.62 + (L - r * 0.62) * (1 - Math.cos(q)) + o, (H - 0.1) * Math.sin(q)]; });
    P(castleMemo('pfan' + [r, H, low], () => ruinLathe(fan(low + 3).map(([q, v], k) => [q, v, 0.6 + 0.35 * k / (low + 2)]), low * 8, null, false)), cap, GO.trim);
    P(castleMemo('prim' + [r, H, low], () => ruinLathe([[L - 0.06, H - 0.2, 0.6], [L + 0.05, H - 0.2, 0.8], [L + 0.1, H - 0.13], [L + 0.1, H - 0.05], [L + 0.18, H + 0.02, 0.8]], low * 8, null, false)), cap, GO.pale);
    for (let i = 0; i < 8; i++) { const w = i % 2 ? 0.045 : 0.07; P(castleMemo('prib' + [r, H, low, w], () => castleSweep(fan(low + 3), [[0.03, -w], [-0.05, -w * 0.6], [-0.05, w * 0.6], [0.03, w], [0.03, -w]])), cap, GO.pale, { r: [0, i * Math.PI / 4, 0] }); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 2; this.ruinPut('stone', RUIN_EAR(), x + Math.sin(a) * r * 1.22 + Math.cos(a) * s * r * 0.86, y + cap + 0.01, z + Math.cos(a) * r * 1.22 - Math.sin(a) * s * r * 0.86, GO.pale, { s: [r * 0.4, r * 0.72, r * 0.2], r: [0, a, -s * 0.1] }); }
  },
  // ---- シャンデリア：鉄の輪二段、ろうそく、まん中に猫の頭 ----
  gothicChandelier(x, z, s, col) {
    const top = this.T.ceilOf(this.T.at(x, z)), y = top - 2.6 * s, flame = this.glow(col, 2.4), core = this.glow('#fff0f8', 2), hoop = (r0, k) => castleMemo('hoop' + r0.toFixed(2), () => ruinLathe([[r0 * 0.965, -0.1, 0.5], [r0, -0.12], [r0 * 1.03, 0], [r0, 0.12], [r0 * 0.965, 0.1, 0.6], [r0 * 0.965, -0.1, 0.5]], 32, null, false));
    const link = castleMemo('link', () => ruinFrom(new THREE.TorusGeometry(0.07, 0.02, 5, 10).scale(1, 1.5, 1))), N = Math.max(2, Math.round((top - y - 1.2 * s) / 0.17));
    for (let i = 0; i < N; i++) this.ruinPut('iron', link, x, y + 1.2 * s + (i + 0.5) * (top - y - 1.2 * s) / N, z, GO.iron, { r: [0, i % 2 * Math.PI / 2, 0] });
    for (const [r0, dy, n] of [[1.45 * s, 0, 8], [0.8 * s, 0.62 * s, 5]]) {
      this.ruinPut('iron', hoop(r0), x, y + dy, z, GO.iron); this.ruinPut('gold', castleMemo('hoopg' + r0.toFixed(2), () => ruinLathe([[r0 * 1.03, -0.03, 0.8], [r0 * 1.045, 0], [r0 * 1.03, 0.03]], 32, null, false)), x, y + dy, z, GO.gold);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + dy, cx = x + Math.cos(a) * r0, cz = z + Math.sin(a) * r0; this.ruinPut('gold', castleMemo('dish', () => ruinLathe([[0.02, -0.16, 0.5], [0.04, -0.1], [0.14, 0], [0.16, 0.04], [0.1, 0.02, 0.6]], 10)), cx, y + dy + 0.16, cz, GO.gold);
        this.ruinPut('cloth', castleMemo('wax', () => ruinLathe([[0.055, 0], [0.05, 0.3]], 8)), cx, y + dy + 0.17, cz, '#f4e6e0'); this.mg(flame, castleFlame(0.62), cx, y + dy + 0.46, cz); this.mg(core, castleFlame(0.3), cx, y + dy + 0.47, cz);
      }
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, L = Math.hypot(r0, 1.0 * s - dy * 0.3); this.ruinPut('iron', castleMemo('arm' + L.toFixed(2), () => ruinFrom(new THREE.CylinderGeometry(0.03, 0.03, L, 5))), x + Math.cos(a) * r0 / 2, y + dy + (1.0 * s - dy * 0.3) / 2, z + Math.sin(a) * r0 / 2, GO.iron, { r: [0, -a, Math.atan2(r0, 1.0 * s - dy * 0.3)] }); }
    }
    this.ruinPut('iron', castleMemo('chead', () => ruinFrom(new THREE.SphereGeometry(0.32, 16, 12).scale(1.12, 0.92, 1))), x, y + 0.95 * s, z, GO.ob, { s });
    for (const d of [-1, 1]) { this.ruinPut('iron', RUIN_EAR(), x + d * 0.2 * s, y + 1.14 * s, z, GO.ob, { s: [0.17 * s, 0.34 * s, 0.1 * s], r: [0, 0, -d * 0.22] }); this.mg(this.glow('#ffcf4a', 2.2), new THREE.SphereGeometry(0.055 * s, 8, 6), x + d * 0.13 * s, y + 0.98 * s, z + 0.3 * s, null, [1, 1.35, 0.5]); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(col, 0.24), blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(4.2 * s); sp.position.set(x, y + 0.5, z); this.scene.add(sp);
    this.ruinGlow(x, z, castleWarm(col), 1, 9.5 * s);
  },
  // ---- じゅうたん：織り模様の地と、金のふちどり、みじかい辺の房 ----
  gothicRug(x, z, w, d, col, y0) {
    const c = '#' + new THREE.Color(ZMAT[col] ? ZMAT[col][0] : col).lerp(new THREE.Color(col === 'clothRed' ? '#7a1428' : '#3a1a58'), col === 'clothRed' ? 0.5 : 0.62).getHexString(), y = (y0 ?? this.gy(x, z)) + 0.03, e = 0.5;
    const flat = (mat, w2, d2, ox, oz, uw, ud, rot = 0) => { const g = new THREE.PlaneGeometry(w2, d2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * uw, uv.getY(i) * ud); g.rotateX(-Math.PI / 2); this.mg(mat, g, x + ox, y, z + oz, [0, rot, 0]); };
    const nS = o => ({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...o }), F = castleMat('field' + c, () => castleFieldTex(c), nS()), E = castleMat('edge' + c, () => castleEdgeTex(c), nS()); F.userData.noShadow = E.userData.noShadow = true;
    flat(F, w - e * 2, d - e * 2, 0, 0, Math.max(1, Math.round((w - 1) / 2 * 2) / 2), Math.max(1, Math.round((d - 1) / 2 * 2) / 2));
    for (const s of [-1, 1]) { flat(E, w, e, 0, s * (d / 2 - e / 2), Math.round(w), 1, s > 0 ? Math.PI : 0); flat(E, d - e * 2, e, s * (w / 2 - e / 2), 0, Math.round(d - 1), 1, -s * Math.PI / 2); }
    const G = castleMemo('fringe', () => ruinFrom(new THREE.BoxGeometry(0.05, 0.02, 0.24)));
    const ew = w < d; for (const s of [-1, 1]) for (let i = 0, n = Math.round((ew ? w : d) / 0.16); i < n; i++) { const u = ((i + 0.5) / n - 0.5) * (ew ? w : d), v = s * ((ew ? d : w) / 2 + 0.1); this.ruinPut('gold', G, x + (ew ? u : v), y - 0.01, z + (ew ? v : u), GO.goldD, { r: [0, (ew ? 0 : Math.PI / 2) + (ruinHash(x + i, z + s) - 0.5) * 0.5, 0] }); }
  },
  // ---- 魔王さまの像：黒く磨いた石の猫。金の冠とマント、桃色の目 ----
  gothicStatue(x, z, ry, s, eye) {
    this.boxCol(x, z, 1.1 * s, 1.1 * s, 0.5 * s, ry); const y = this.gy(x, z), c = Math.cos(ry), n = Math.sin(ry), at = (a, b, d) => [x + (c * a + n * d) * s, y + b * s, z + (-n * a + c * d) * s], r = [0, ry, 0];
    for (const [w, h, v, col] of [[1.2, 0.14, 0, GO.dark], [1.02, 0.26, 0.14, GO.trim], [1.14, 0.1, 0.4, GO.pale]]) this.ruinBlk(x, y + v * s, z, w * s, h * s, w * s, col, { r, base: y, v: 0.03 });
    this.ruinPut('gold', ruinBlockGeo(0.56, 0.15, 0.02, 0.01), ...at(0, 0.27, 0.52), GO.gold, { r, s });
    this.ruinPut('gloss', ruinSculpt('sit', GFX.low ? 0.08 : 0.062), ...at(0, 0.5, 0), GO.ob, { r, s });
    for (const d of [-1, 1]) this.mg(this.glow(eye || GO.pink, 2), new THREE.SphereGeometry(1, 10, 8), ...at(d * 0.165, 1.7, 0.395), [0, ry + d * 0.32, 0], [0.058 * s, 0.078 * s, 0.026 * s]);
    // 冠
    this.ruinPut('gold', castleMemo('crown', () => ruinLathe([[0.16, 0, 0.7], [0.175, 0.03], [0.17, 0.07], [0.2, 0.2], [0.17, 0.19, 0.5], [0.15, 0.06, 0.4]], 20, (a, v, q) => [q, 1, v > 0.15 ? (Math.abs(Math.sin(a * 2.5)) - 0.5) * 0.13 : 0], false)), ...at(0, 1.98, 0.02), GO.gold, { r, s });
    // マント：肩からうしろへ広がる布と、毛皮のえり
    const G = castleMemo('cape', () => { const p = [], ix = [], N = 14, M = 6; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const t = j / M, a = Math.PI * (0.06 + 0.88 * i / N), R = 0.31 + 0.27 * t + Math.sin(i * 1.9) * 0.03 * t; p.push(Math.cos(a) * R * 1.08, 0.82 - 0.76 * t, -Math.sin(a) * R * 0.98 + 0.06); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } return ruinNormals({ p, ix }); });
    this.ruinPut('cloth', G, ...at(0, 0.5, 0), '#5a1f38', { r, s }); this.ruinPut('stone', castleMemo('collar', () => ruinFrom(new THREE.TorusGeometry(0.3, 0.065, 7, 18, Math.PI * 1.3).rotateZ(-Math.PI * 0.15).rotateX(-Math.PI / 2))), ...at(0, 1.33, 0.05), '#d8cce0', { r, s });
  },
});

// ---------------- 扉のまわり ----------------
const castleWarm = c => '#' + new THREE.Color(c).lerp(new THREE.Color(GO.warm), 0.62).getHexString();
// 扉のわきの柱とまぐさ、まぐさの上の猫の耳。上の壁には、両どなりの壁とつながる持ち送りと軒
function gothicDoorTrim(acc, d, X0, Z0, X1, Z1, dh, top, open) {
  const W = acc('wall2'), B = acc('bead'), y0 = d.h, w = d.alongX ? d.w : d.d;
  for (const s of [-1, 1]) {
    const nx = d.alongX ? 0 : s, nz = d.alongX ? s : 0, ex = d.alongX ? d.x : s < 0 ? X0 : X1, ez = d.alongX ? (s < 0 ? Z0 : Z1) : d.z, rx = nz, rz = -nx, at = u => [ex + rx * u, ez + rz * u];
    for (const q of [-1, 1]) { const [x, z] = at(q * (w / 2 + 0.2)); W.slab(x, z, nx, nz, 0.44, y0, y0 + 0.5, 0.36); W.slab(x, z, nx, nz, 0.36, y0 + 0.5, y0 + dh, 0.26); B.slab(x, z, nx, nz, 0.4, y0 + 0.5, y0 + 0.56, 0.3); B.slab(x, z, nx, nz, 0.4, y0 + dh - 0.16, y0 + dh - 0.1, 0.3); }
    W.slab(ex, ez, nx, nz, w + 1, y0 + dh - 0.06, y0 + dh + 0.34, 0.34); W.slab(ex, ez, nx, nz, w + 1.2, y0 + dh + 0.34, y0 + dh + 0.46, 0.42); B.slab(ex, ez, nx, nz, w + 0.9, y0 + dh + 0.1, y0 + dh + 0.16, 0.36);
    const cy = Math.min(top - 1.5, y0 + 6.7); if (cy < y0 + dh + 0.9 || top - y0 < 5) continue;
    for (let u = -w / 2 + 0.25; u < w / 2; u += 0.5) W.slab(...at(u), nx, nz, 0.2, cy - 0.3, cy, 0.17);
    W.slab(ex, ez, nx, nz, w, cy, cy + 0.2, 0.24); B.slab(ex, ez, nx, nz, w, cy + 0.2, cy + 0.25, 0.2); W.slab(ex, ez, nx, nz, w, cy + 0.25, cy + 0.42, 0.32); if (!open) W.slab(ex, ez, nx, nz, w, top - 0.34, top, 0.22);
  }
}

// ---------------- 玉座・燭台・紋・毛糸玉 ----------------
const castleQuiltTex = () => castleTex('quilt', 512, 512, (g, S) => {
  const u = S / 4, im = g.createImageData(S, S), c = new THREE.Color('#9a1f3c'); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = ((x + y) / u % 1 + 1) % 1, b = ((x - y) / u % 1 + 1) % 1, h = Math.pow(Math.sin(Math.PI * a) * Math.sin(Math.PI * b), 0.45), l = 0.34 + 0.72 * h + (a - b) * 0.16, n = (y * S + x) * 4;
    [c.r, c.g, c.b].forEach((v, k) => { im.data[n + k] = 255 * Math.pow(clamp(v * l, 0, 1), 1 / 2.2); }); im.data[n + 3] = 255;
  } g.putImageData(im, 0, 0);
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if ((i + j) % 2 === 0) { g.fillStyle = '#5a3a14'; g.beginPath(); g.arc(i * u / 2, j * u / 2 + 2, 9, 0, 6.3); g.fill(); g.fillStyle = '#eec066'; g.beginPath(); g.arc(i * u / 2, j * u / 2, 7.5, 0, 6.3); g.fill(); }
});
const castleYarnTex = () => castleTex('yarn', 256, 256, (g, S, _, rnd) => {
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 4; k++) { const a = k * 0.8 + 0.3; for (let i = -20; i < 44; i++) { if (rnd() < 0.3) continue; g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '90,90,90'},${0.3 + rnd() * 0.45})`; g.lineWidth = 3.4; g.beginPath(); const o = i * 8; g.moveTo(o, 0); g.quadraticCurveTo(o + S * Math.cos(a) * 0.5 + 22, S / 2, o + S * Math.cos(a), S); g.stroke(); } }
});
const castleYarn = col => castleMat('yarn' + col, castleYarnTex, { color: col });
// 稽古場の砂：ほうきの目と、小さな足あと
const castleSandTex = () => castleTex('sand', 512, 512, (g, S, _, rnd) => {
  g.fillStyle = '#a98a66'; g.fillRect(0, 0, S, S); for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,48,34,.16)' : 'rgba(255,236,200,.14)'; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (let y = 0; y < S; y += 16) { g.strokeStyle = 'rgba(80,54,38,.2)'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + 8 + Math.sin(x / S * Math.PI * 4) * 7); g.stroke(); }
  for (let i = 0; i < 9; i++) { g.save(); g.translate(40 + rnd() * (S - 80), 40 + rnd() * (S - 80)); g.rotate(rnd() * 6.3); g.fillStyle = 'rgba(66,44,32,.34)'; castlePaw(g, 0, 0, 13); g.fill(); g.restore(); }
});
const castleMedalTex = () => castleTex('medal', 1024, 1024, (g, S, _, rnd) => {
  const C = S / 2, disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(C, C, r, 0, 6.3); g.fill(); };
  disc(510, '#c8983f'); disc(494, '#2e1638'); disc(430, '#c8983f'); disc(420, '#541a3e'); disc(316, '#c8983f'); disc(308, '#2e1638');
  for (let i = 0; i < 32; i++) { g.save(); g.translate(C, C); g.rotate(i / 32 * Math.PI * 2); g.fillStyle = '#d8a64c'; g.beginPath(); g.moveTo(0, -486); g.lineTo(26, -462); g.lineTo(0, -438); g.lineTo(-26, -462); g.fill(); g.restore(); }
  for (let i = 0; i < 12; i++) { g.save(); g.translate(C, C); g.rotate(i / 12 * Math.PI * 2); g.fillStyle = i % 2 ? '#d8a64c' : '#e89ac8'; castlePaw(g, 0, -368, 34); g.fill(); g.restore(); }
  g.fillStyle = '#e89ac8'; castleCat(g, C, C + 52, 172); g.fill(); g.fillStyle = '#2e1638'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(C + s * 70, C + 50, 24, 38, 0, 0, 6.3); g.fill(); }
  g.beginPath(); g.moveTo(C - 15, C + 100); g.lineTo(C + 15, C + 100); g.lineTo(C, C + 118); g.fill(); g.strokeStyle = '#2e1638'; g.lineWidth = 7; g.beginPath(); g.arc(C - 17, C + 118, 17, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(C + 17, C + 118, 17, 0, Math.PI); g.stroke();
  g.fillStyle = '#e8b654'; g.beginPath(); g.moveTo(C - 92, C - 92); g.lineTo(C - 112, C - 206); g.lineTo(C - 50, C - 148); g.lineTo(C, C - 236); g.lineTo(C + 50, C - 148); g.lineTo(C + 112, C - 206); g.lineTo(C + 92, C - 92); g.fill();
  for (let i = 0; i < 14000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.07)'; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 5, 1.5); }
});
// 玉座の背の輪かく（猫の頭。下は腰かけのうしろまで）
const castleHead = s => { const b = new THREE.Shape(); b.moveTo(-0.84, 0.25); b.lineTo(-0.88, 1.14); b.quadraticCurveTo(-0.6, 1.0, -0.34, 0.74); b.quadraticCurveTo(0, 0.82, 0.34, 0.74); b.quadraticCurveTo(0.6, 1.0, 0.88, 1.14); b.lineTo(0.84, 0.25); b.bezierCurveTo(1.08, -0.42, 0.74, -0.72, 0.66, -1.1); b.lineTo(-0.66, -1.1); b.bezierCurveTo(-0.74, -0.72, -1.08, -0.42, -0.84, 0.25); return b.getPoints(8).filter((p, i, A) => !i || p.distanceTo(A[i - 1]) > 0.01).slice(0, -1).map(p => [p.x * s, p.y * s]); };
const castleTube = (r, n = 8) => Array.from({ length: n + 1 }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]);
const castlePad = (w, h, d, e = 0.42) => { const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v), e); for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * w / 2, f(p.getY(i)) * h / 2, f(p.getZ(i)) * d / 2); g.computeVertexNormals(); return g; };

Object.assign(ZoneKit.prototype, {
  castleThrone(x, z) {
    // 当たり判定：段 9×3.2（高さ 0.35）と腰かけ 4.4×2.2
    this.boxCol(x, z + 0.3, 9, 3.2, 0.35); this.boxCol(x, z + 0.4, 4.4, 2.2, 1.55); const P = (k, G, u, v, w, c, o) => this.ruinPut(k, G, x + u, v, z + w, c, o), q = castleMat('quilt', castleQuiltTex, { side: THREE.DoubleSide, roughness: 0.8 });
    this.ruinBlk(x, 0, z + 0.3, 9, 0.35, 3.2, GO.pale); P('gold', ruinBlockGeo(9.04, 0.06, 3.24, 0.01), 0, 0.26, 0.3, GO.gold); this.ruinBlk(x, 0.35, z + 0.15, 5.6, 0.06, 2.7, GO.dark);
    // 背：ふくらんだ布ばりに、金の枠
    const L = castleHead(2.25), n = L.length, N = 8, p = [], uv = [], ix = [], cy = 3.5, bz = -0.85;
    for (let j = 0; j <= N; j++) for (const [a, b] of L) { const t = j / N; p.push(a * t, b * t, 0.34 * (1 - t * t)); uv.push(a * t * 0.42, b * t * 0.42); } for (let j = 0; j < N; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix.reverse()); g.computeVertexNormals(); this.mg(q, g, x, cy, z + bz);
    P('gold', castleSweep(L, castleTube(0.17), true), 0, cy, bz, GO.gold); P('gold', castleSweep(castleHead(2.06), castleTube(0.05, 6), true), 0, cy, bz + 0.1, GO.gold);
    P('gloss', castleFlat(castleShape(L)), 0, cy, bz - 0.06, GO.ob, { r: [0, Math.PI, 0] });
    for (const s of [-1, 1]) { P('gold', castleMemo('ball', () => ruinFrom(new THREE.SphereGeometry(0.17, 12, 10))), s * 1.98, cy + 2.62, bz, GO.gold);
      P('gold', castleMemo('eyeRim', () => ruinFrom(new THREE.SphereGeometry(1, 16, 12))), s * 0.8, cy + 0.42, bz + 0.25, GO.gold, { s: [0.3, 0.38, 0.1], r: [0, 0, s * 0.18] }); this.mg(this.glow(GO.pink, 1.9), new THREE.SphereGeometry(1, 16, 12), x + s * 0.8, cy + 0.42, z + bz + 0.29, [0, 0, s * 0.18], [0.23, 0.31, 0.1]); P('gloss', CASTLE_G.eyeRim, s * 0.8, cy + 0.42, bz + 0.36, '#1a1020', { s: [0.05, 0.22, 0.04] }); }
    // 耳のあいだの冠
    P('gold', castleMemo('crownB', () => ruinLathe([[0.5, 0, 0.7], [0.56, 0.06], [0.54, 0.16], [0.53, 0.2, 0.7], [0.64, 0.62], [0.6, 0.6, 0.5], [0.48, 0.16, 0.4]], 30, (a, v, r) => [r, 1, v > 0.5 ? (Math.abs(Math.sin(a * 2.5)) - 0.5) * 0.42 : 0], false)), 0, cy + 1.74, bz, GO.gold);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 2; this.mg(this.glow(i % 2 ? '#6ad8ff' : GO.pink, 1.2), new THREE.OctahedronGeometry(0.07), x + Math.cos(a) * 0.56, cy + 1.86, z + bz + Math.sin(a) * 0.56); }
    // 腰かけ：石の台に金のふち、大きなクッション
    this.ruinBlk(x, 0.4, z + 0.4, 4.3, 0.56, 2.1, GO.ob, { kind: 'gloss' }); for (const v of [0.44, 0.9]) P('gold', ruinBlockGeo(4.36, 0.07, 2.16, 0.02), 0, v, 0.4, GO.gold);
    for (let i = -2; i <= 2; i++) P('gold', castleMemo('toe', () => { const s = new THREE.Shape(); for (const [a, b, r] of [[0, -0.05, 0.1], [-0.12, 0.05, 0.04], [-0.045, 0.11, 0.045], [0.045, 0.11, 0.045], [0.12, 0.05, 0.04]]) { const h = new THREE.Shape(); h.absarc(a, b, r, 0, Math.PI * 2); s.extra = [...(s.extra || []), h]; } return ruinFrom(THREEX.BufferGeometryUtils.mergeGeometries(s.extra.map(h => new THREE.ExtrudeGeometry(h, { depth: 0.04, bevelEnabled: false, curveSegments: 8 })))); }), i * 0.78, 0.67, 1.45, GO.gold);
    P('cloth', castleMemo('seat', () => ruinFrom(castlePad(3.5, 0.66, 2.1))), 0, 1.24, 0.42, '#a02244'); for (const s of [-1, 1]) for (const w of [-0.5, 1.36]) { P('gold', CASTLE_G.ball, s * 1.66, 1.22, w, GO.gold, { s: 0.6 }); P('gold', castleMemo('tassel', () => ruinLathe([[0.03, 0], [0.07, -0.05], [0.04, -0.1, 0.6], [0.09, -0.32]].reverse(), 8)), s * 1.68, 1.18, w, GO.goldD); }
    // 肘掛け：先は猫の前足
    for (const s of [-1, 1]) {
      this.ruinBlk(x + s * 2.02, 0.4, z + 0.3, 0.46, 1.38, 1.8, GO.ob, { kind: 'gloss' }); P('gold', ruinBlockGeo(0.5, 0.07, 1.84, 0.02), s * 2.02, 1.7, 0.3, GO.gold); P('cloth', castleMemo('armPad', () => ruinFrom(castlePad(0.52, 0.26, 1.7))), s * 2.02, 1.86, 0.2, '#a02244');
      P('gold', castleMemo('paw', () => ruinFrom(new THREE.SphereGeometry(0.3, 16, 12).scale(1.05, 0.8, 1.05))), s * 2.02, 1.84, 1.18, GO.gold); for (const u of [-0.17, 0, 0.17]) P('gold', castleMemo('digit', () => ruinFrom(new THREE.SphereGeometry(0.115, 10, 8))), s * 2.02 + u, 1.78, 1.42 - Math.abs(u) * 0.4, GO.gold);
    }
    // うしろの垂れ幕：天井の金の輪から左右へ分かれ、途中でたばねる
    const top = 8.1, cz = -1.15, lerpK = (v, K) => { for (let i = 1; i < K.length; i++) if (v <= K[i][0]) { const t = (v - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), e = t * t * (3 - 2 * t); return K[i - 1].map((c, k) => c + (K[i][k] - c) * e); } return K[K.length - 1]; };
    for (const s of [-1, 1]) { const G = { p: [], c: [], ix: [] }, M = 22, V = 16; for (let j = 0; j <= V; j++) for (let i = 0; i <= M; i++) { const v = j / V, t = i / M, [, a, b, f] = lerpK(v, [[0, 0.02, 1.3, 0.5], [0.62, 2.75, 3.3, 0.5], [1, 2.6, 4.2, 1]]), w = Math.sin(t * 26 + v * 2); G.p.push(s * (a + (b - a) * t), top - v * (top - 0.37), w * 0.09 * f - Math.sin(v * Math.PI) * 0.05); G.c.push(0.72 + 0.34 * w); }
      for (let j = 0; j < V; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; s > 0 ? G.ix.push(a, b, a + 1, a + 1, b, b + 1) : G.ix.push(a, a + 1, b, b, a + 1, b + 1); } P('cloth', ruinNormals(G), 0, 0, cz, '#8a2040'); P('gold', castleMemo('tie', () => ruinFrom(new THREE.TorusGeometry(0.3, 0.05, 7, 18).rotateX(Math.PI / 2).scale(1.1, 1, 0.5))), s * 3.02, top - 0.62 * (top - 0.37), cz, GO.gold); }
    { const G = { p: [], c: [], ix: [] }; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 16; i++) { const v = j / 10, h = 0.15 + 2.75 * ruinSS(0, 1, v), t = i / 8 - 1, w = Math.sin(i * 1.6); G.p.push(t * h, top - v * 5, -0.12 + w * 0.03); G.c.push(0.8 + 0.25 * w); } for (let j = 0; j < 10; j++) for (let i = 0; i < 16; i++) { const a = j * 17 + i, b = a + 17; G.ix.push(a, b, a + 1, a + 1, b, b + 1); } P('cloth', ruinNormals(G), 0, 0, cz, '#4a2a5c'); }
    P('gold', castleMemo('canopy', () => ruinLathe([[1.34, -0.14, 0.7], [1.4, -0.1], [1.36, 0.1], [1.44, 0.16], [1.3, 0.2, 0.7]], 36, null, false)), 0, top + 0.02, cz + 0.05, GO.gold, { s: [1, 1, 0.3] });
    this.ruinGlow(x, z + 2, castleWarm(GO.pink), 0.9, 7);
  },
  // 背の高い燭台：石の台、金の幹と五本の枝
  castleCandelabra(x, z, y = this.gy(x, z)) {
    const flame = this.glow(GO.pink, 2.4), core = this.glow('#fff0f8', 2); this.ruinBlk(x, y, z, 0.9, 0.22, 0.9, GO.dark, { base: y }); this.ruinBlk(x, y + 0.22, z, 0.66, 0.8, 0.66, GO.trim); this.ruinBlk(x, y + 1.02, z, 0.8, 0.14, 0.8, GO.pale);
    this.ruinPut('gold', castleMemo('ctrunk', () => ruinLathe([[0.24, 0, 0.7], [0.2, 0.1], [0.07, 0.3], [0.06, 0.9], [0.14, 1.0], [0.14, 1.08], [0.06, 1.18], [0.05, 2.1], [0.1, 2.2], [0.05, 2.3], [0.04, 2.5]], 12)), x, y + 1.16, z, GO.gold);
    const arm = castleMemo('carm', () => ruinFrom(THREEX.BufferGeometryUtils.mergeGeometries([0.62, 0.34].map((r, i) => { const c = new THREE.CatmullRomCurve3([V3(0, 1.7 + i * 0.35, 0), V3(r * 0.6, 1.55 + i * 0.42, 0), V3(r, 1.85 + i * 0.4, 0), V3(r, 2.1 + i * 0.32, 0)]); return new THREE.TubeGeometry(c, 12, 0.03, 6); }))));
    for (const ry of [0, Math.PI]) this.ruinPut('gold', arm, x, y + 1.16, z, GO.gold, { r: [0, ry, 0] });
    for (const [u, v] of [[-0.62, 2.1], [-0.34, 2.42], [0, 2.55], [0.34, 2.42], [0.62, 2.1]]) { this.ruinPut('gold', castleMemo('dish', () => ruinLathe([[0.02, -0.16, 0.5], [0.04, -0.1], [0.14, 0], [0.16, 0.04], [0.1, 0.02, 0.6]], 10)), x + u, y + 1.16 + v, z, GO.gold, { s: 0.8 }); this.ruinPut('cloth', castleMemo('wax', () => ruinLathe([[0.055, 0], [0.05, 0.3]], 8)), x + u, y + 1.17 + v, z, '#f4e6e0'); this.mg(flame, castleFlame(0.62), x + u, y + 1.46 + v, z); this.mg(core, castleFlame(0.3), x + u, y + 1.47 + v, z); }
    this.ruinGlow(x, z + 0.9, castleWarm(GO.pink), 1.1, 5);
  },
  castleMedallion(x, z, r) { const m = castleMat('medal', castleMedalTex, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); m.userData.noShadow = true; this.mg(m, new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), x, this.gy(x, z) + 0.045, z); },

  // ---------------- 城の外観 ----------------
  // 胸壁：持ち送り・張り出し・凸凹の石。a〜b（alongZ なら z の範囲）、y は張り出しの下、c は壁の厚みのまん中、d は厚み
  castleParapet(a, b, y, c, d, alongZ) {
    if (a > b) [a, b] = [b, a]; const L = b - a, put = (k, u, v, w, su, sv, sw, col) => alongZ ? this.ruinPut(k, ruinBlockGeo(sw, sv, su, 0.06), c + w, v, u, col) : this.ruinPut(k, ruinBlockGeo(su, sv, sw, 0.06), u, v, c + w, col);
    for (let i = 0, n = Math.round(L / 1.1); i < n; i++) for (const s of [-1, 1]) put('stone', a + (i + 0.5) * L / n, y - 0.26, s * (d / 2 + 0.1), 0.42, 0.52, 0.34, GO.trim);
    put('stone', (a + b) / 2, y + 0.14, 0, L + 0.2, 0.28, d + 0.7, GO.pale); put('block', (a + b) / 2, y + 0.68, 0, L, 0.8, d + 0.4, GO.trim);
    for (let i = 0, n = Math.round(L / 2.3); i < n; i++) { const u = a + (i + 0.5) * L / n; put('block', u, y + 1.6, 0, L / n * 0.58, 1.1, d + 0.4, GO.trim); put('stone', u, y + 2.22, 0, L / n * 0.58 + 0.16, 0.16, d + 0.56, GO.pale); }
  },
  // アーチの石のふち（段になった二重の輪）と、両わきの細い柱
  castlePortal(x, y, z, R, ah) {
    const path = r => [[-r, 0], [-r, ah], ...Array.from({ length: 15 }, (_, i) => [-Math.cos((i + 1) / 16 * Math.PI) * r, ah + Math.sin((i + 1) / 16 * Math.PI) * r]), [r, ah], [r, 0]];
    this.ruinPut('stone', castleSweep(path(R + 0.72), [[-0.3, 0], [-0.3, 0.3], [0.05, 0.42], [0.3, 0.3], [0.3, 0]]), x, y, z, GO.trim); this.ruinPut('stone', castleSweep(path(R + 1.24), [[-0.22, 0], [-0.22, 0.16], [0.22, 0.24], [0.26, 0]]), x, y, z, GO.pale);
    for (const s of [-1, 1]) this.ruinBlk(x + s * (R + 0.95), y, z + 0.22, 1.1, 0.7, 0.5, GO.dark);
  },
  // 先のとがった窓：石のふちと、灯りのともるガラス・桟。hw は幅の半分、h は高さ
  castleLancet(x, y, z, hw, h, ry = 0, k = 1.5) {
    const sp = h - hw * 1.732, key = hw + ',' + h, r = [0, ry, 0]; this.ruinPut('stone', castleMemo('lanF' + key, () => castleSweep(castleArch(hw + 0.14, sp, 0), [[-0.16, 0], [-0.16, 0.16], [0.14, 0.2], [0.16, 0]])), x, y, z, GO.pale, { r });
    this.mg(this.glow('#ffc860', k), new THREE.ShapeGeometry(castleShape(castleArch(hw, sp, 0))), x + Math.sin(ry) * 0.04, y, z + Math.cos(ry) * 0.04, r);
    for (const [w, t, v] of [[0.08, h * 0.94, h * 0.47], [hw * 2, 0.08, h * 0.34], [hw * 2, 0.08, h * 0.64]]) this.ruinPut('iron', ruinBlockGeo(w, t, 0.08, 0.01), x + Math.sin(ry) * 0.08, y + v, z + Math.cos(ry) * 0.08, GO.iron, { r }); this.ruinPut('stone', ruinBlockGeo(hw * 2 + 0.7, 0.2, 0.4, 0.04), x + Math.sin(ry) * 0.1, y - 0.1, z + Math.cos(ry) * 0.1, GO.trim, { r });
  },
  // 鉢植え：石の鉢と、小さな猫の頭の形の木。当たり判定は鉢の丸（半径 0.45）
  castlePlanter(x, z) { this.col(x, z, 0.45, 0.7); this.castleTopiary(x, this.gy(x, z), z, 0, 0.46); },
  // 魔王のベッド：まるい猫のベッド。ふちはもこもこの布、片がわに耳
  castleBed(x, z) {
    const P = (k, G, u, v, w, c, o) => this.ruinPut(k, G, x + u, v, z + w, c, o); this.col(x, z, 2.2, 0.6);
    P('gold', castleMemo('bedF', () => ruinLathe([[2.1, 0, 0.5], [2.3, 0.05], [2.3, 0.16], [2.2, 0.2, 0.7]], 40, null, false)), 0, 0, 0, GO.gold);
    P('cloth', castleMemo('bedR', () => { const g = new THREE.TorusGeometry(2.06, 0.46, 14, 72).rotateX(Math.PI / 2), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = Math.abs(Math.sin(a * 9)), q = 0.93 + 0.1 * Math.sqrt(k); p.setY(i, p.getY(i) * q); c.push(0.62 + 0.45 * k); } g.computeVertexNormals(); const G = ruinFrom(g); G.c = c; return G; }), 0, 0.62, 0, '#7a4aa8');
    P('cloth', castleMemo('bedM', () => ruinFrom(castlePad(3.5, 0.5, 3.5, 0.75))), 0, 0.56, 0, '#f2c8dc'); for (const s of [-1, 1]) { P('cloth', RUIN_EAR(), s * 1.25, 0.86, 1.75, '#7a4aa8', { s: [0.72, 1.25, 0.34], r: [0.12, -s * 0.5, -s * 0.2] }); P('cloth', RUIN_EAR(), s * 1.22, 0.92, 1.66, '#f0a8c8', { s: [0.46, 0.9, 0.24], r: [0.12, -s * 0.5, -s * 0.2] }); }
    P('cloth', castleMemo('bedP', () => ruinFrom(castlePad(1.5, 0.36, 0.8, 0.6))), 0, 0.96, 1.05, '#fff2f6'); P('cloth', castleMemo('bedB', () => ruinFrom(castlePad(2.9, 0.2, 1.7, 0.5))), 0, 0.84, -0.6, '#a02a4c'); P('gold', ruinBlockGeo(2.7, 0.03, 0.12, 0.01), 0, 0.93, 0.1, GO.gold);
  },
  // 玄関の扉の奥にのぞく、大広間の入口（城壁のうしろ、天守との間。歩いては入れない）。z：城壁の裏の面
  castleEntry(y, z, R, ah) {
    const M = this.v.gothic.mats, D = 4.8, W = R + 2.2, H = ah + R + 0.6, b = z - D, lit = new THREE.Color('#ffe2d4').multiplyScalar(1.5), G = { p: [], n: [], ix: [] };
    const quad = (n, ...q) => { const o = G.p.length / 3; q.forEach(v => { G.p.push(...v); G.n.push(...n); }); G.ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    quad([0, 0, 1], [-W, 0, -D], [W, 0, -D], [W, H, -D], [-W, H, -D]); quad([1, 0, 0], [-W, 0, 0], [-W, 0, -D], [-W, H, -D], [-W, H, 0]); quad([-1, 0, 0], [W, 0, -D], [W, 0, 0], [W, H, 0], [W, H, -D]); quad([0, -1, 0], [-W, H, -D], [W, H, -D], [W, H, 0], [-W, H, 0]);
    this.ruinPut('block', G, 0, y, z, lit); this.mg(M.tile, new THREE.PlaneGeometry(W * 2, D + 4).rotateX(-Math.PI / 2), 0, y + 0.015, z - D / 2 + 2);
    this.ruinBlk(0, y + H + 0.02, z - D / 2, W * 2 + 0.8, 0.4, D + 0.3, GO.dark); for (const s of [-1, 1]) this.ruinBlk(s * (W + 0.25), y, z - D / 2, 0.4, H, D, GO.dark);   // 屋根と外がわ（外の日ざしが差しこまないように）
    this.gothicRug(0, z - D / 2 + 1.6, 3.2, D + 2.4, 'clothRed', y);
    // 奥の壁：色ガラスの窓をはさんで旗、燭台
    const sh = castleShape(castleArch(0.95, 4.4, 0)), g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.9 + 0.5, p.getY(i) / (4.4 + 0.95 * 1.732));
    const gl = castleGlassTex(), stain = TexCache.castleStain || (TexCache.castleStain = new THREE.MeshStandardMaterial({ map: gl, emissiveMap: gl, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.35 }));
    this.mg(stain, g, 0, y + 2, b + 0.05); this.ruinPut('stone', castleMemo('entryF', () => castleSweep(castleArch(1.09, 4.4, 0), [[-0.16, 0], [-0.16, 0.2], [0.2, 0.26], [0.24, 0]])), 0, y + 2, b, lit); this.ruinPut('stone', ruinBlockGeo(2.9, 0.24, 0.5, 0.05), 0, y + 1.9, b + 0.15, lit);
    for (const s of [-1, 1]) { this.castleBanner(s * 2.35, y + 6.6, b + 0.2, 1.5, 3.8); this.castleCandelabra(s * 2.3, b + 0.9, y); this.ruinPut('stone', ruinBlockGeo(W - 0.4, 0.34, 0.3, 0.05), s * W / 2, y + 0.17, b + 0.1, lit); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ffb890', 0.3), blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.set(8, 7, 1); sp.position.set(0, y + 4, b + 1.2); this.scene.add(sp);
  },
  castleBanner(x, y, z, w, h) { const m = castleMat('bannerOut', () => castleBannerTex('#96284c'), { side: THREE.DoubleSide }), g = new THREE.PlaneGeometry(w, h, 8, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, t = 0.5 - p.getY(i) / h; p.setZ(i, Math.sin(u * 7) * 0.06 * (0.3 + t)); if (t > 0.85) p.setY(i, p.getY(i) + (1 - Math.abs(u)) * h * 0.12 * (t - 0.85) / 0.15); } g.computeVertexNormals(); this.mg(m, g, x, y - h / 2, z); },
  // 塔：すその広がり・帯・持ち送りの張り出し・凸凹・そりのある屋根・金の玉と三角の旗。win は [高さ, 向き] の窓
  castleTower(x, y, z, r, h, o = {}) {
    const S = 28, n = Math.round(r * 5), P = (k, G, v, c, q) => this.ruinPut(k, G, x, y + v, z, c, q), key = r + ',' + h;
    P('block', ruinLathe([[r * 1.16, 0, 0.7], [r * 1.14, 1.2], [r * 1.02, 1.9], [r, 2], [r * 0.97, h - 0.9], [r * 1.02, h - 0.5, 0.8]], S, null, false), 0, GO.trim);
    for (const v of [1.9, h * 0.38, h * 0.68]) P('stone', castleMemo('band' + r, () => ruinLathe([[r * 0.98, -0.16, 0.7], [r * 1.07, -0.12], [r * 1.07, 0.12], [r * 0.98, 0.18]], S, null, false)), v, GO.pale);
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; this.ruinPut('stone', ruinBlockGeo(r * 0.24, 0.7, r * 0.3, 0.05), x + Math.sin(a) * r * 1.06, y + h - 0.45, z + Math.cos(a) * r * 1.06, GO.trim, { r: [0, a, 0] }); }
    P('stone', ruinLathe([[r * 1.0, 0, 0.5], [r * 1.24, 0.02], [r * 1.26, 0.3], [r * 1.2, 0.34]], S, null, false), h - 0.1, GO.pale); P('block', ruinLathe([[r * 1.2, 0], [r * 1.2, 1], [r * 1.0, 1]], S, null), h + 0.2, GO.trim);
    for (let i = 0; i < n * 0.7; i++) { const a = i / Math.round(n * 0.7) * Math.PI * 2; if (a < 6.28) this.ruinPut('block', ruinBlockGeo(r * 0.42, 0.95, r * 0.2, 0.05), x + Math.sin(a) * r * 1.1, y + h + 1.6, z + Math.cos(a) * r * 1.1, GO.trim, { r: [0, a, 0] }); }
    const R = r * 1.02, H = r * 3, prof = []; for (let i = 0; i <= 9; i++) { const t = i / 9, q = R * (1.16 * Math.pow(1 - t, 1.25) + 0.02); prof.push([q + R * 0.05 * (1 - t), t * H, 0.72]); if (i < 9) prof.push([q - R * 0.02 * (1 - t), t * H + 0.1, 1]); }   // 屋根：段になった石板
    P('stone', ruinLathe([[R, -0.4, 0.5], ...prof], 20, (a, v, q) => [q, 0.86 + 0.2 * ruinHash(Math.round(a * 20), Math.round(v * 3))]), h + 1.9, o.roof || GO.slate); P('block', ruinLathe([[R * 0.94, 0], [R * 0.94, 1.1]], 20, null, false), h + 0.9, GO.trim);
    const ty = h + 1.9 + H; P('gold', castleMemo('finial', () => ruinLathe([[0.16, -0.3, 0.6], [0.1, 0], [0.32, 0.25], [0.36, 0.45], [0.26, 0.7], [0.07, 0.85], [0.05, 2.6], [0, 2.7]], 12)), ty, GO.gold, { s: r / 3 });
    { const k = r / 3, G = castleMemo('pennant', () => { const q = { p: [], ix: [] }; for (let i = 0; i <= 8; i++) for (const s of [1, -1]) q.p.push(0.05 + i * 0.27, s * 0.5 * (1 - i / 8), Math.sin(i * 0.9) * 0.14 * i / 8); for (let i = 0; i < 8; i++) { const a = i * 2; q.ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } return ruinNormals(q); }); this.ruinPut('cloth', G, x, y + ty + 2 * k, z, '#c03058', { s: k }); }
    for (const [v, a, s = 1] of o.win || []) this.castleLancet(x + Math.sin(a) * r * 1.0, y + v, z + Math.cos(a) * r * 1.0, 0.36 * s, 1.9 * s, a);
  },
  // 植えこみ：石の鉢と、猫の頭の形に刈りこんだ木
  castleTopiary(x, y, z, ry, k = 1) {
    this.ruinPut('stone', castleMemo('urn', () => ruinLathe([[0.9, 0, 0.6], [0.95, 0.14], [0.8, 0.22], [1.1, 0.5], [1.4, 0.82], [1.46, 0.96], [1.3, 0.96, 0.7], [1.2, 0.86, 0.4]], 20)), x, y, z, GO.trim, { s: k });
    this.ruinPut('leaf', castleMemo('topT', () => ruinLathe([[0.2, 0, 0.6], [0.14, 0.9], [0.13, 1.8]], 8)), x, y + 0.8 * k, z, '#5a4038', { s: k });
    const ball = castleMemo('topB', () => { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)), k = fnoise(v.x * 7 + 20, v.y * 7, v.z * 7), e = 0.9 + k * 0.2; p.setXYZ(i, v.x * e, v.y * e, v.z * e); c.push(0.5 + k * 0.8); } const m = ruinFrom(g); if (m.p.length === c.length * 3) m.c = c; return m; });
    const P = (u, v, w, s) => this.ruinPut('leaf', ball, x, y + v * k, z, '#8a4fc0', { s: s.map(q => q * k), r: [0, ry, 0] });
    P(0, 3.5, 0, [1.42, 1.2, 1.2]); P(0, 1.95, 0, [0.85, 0.34, 0.85]); for (const s of [-1, 1]) this.ruinPut('leaf', RUIN_EAR(), x + Math.cos(ry) * s * 0.86 * k, y + 4.15 * k, z - Math.sin(ry) * s * 0.86 * k, '#8a4fc0', { s: [0.55 * k, 1.05 * k, 0.36 * k], r: [0, ry, -s * 0.24] });
  },
  // 城門の奥にそびえる城。城壁と四本の塔、奥の天守。まん中の大塔は、冠をかぶった猫の頭の形
  castleFar(z0, tz, th) {
    const K = this, M = K.v.gothic.mats, y0 = K.gy(0, -36), fz = z0 + 2, R = 3, ah = 6.6, blk = (k, u, v, w, a, b, d, c) => K.ruinPut(k, ruinBlockGeo(a, b, d, 0.06), u, v, w, c);
    { const sh = new THREE.Shape(), hole = new THREE.Path(); sh.moveTo(-23, 0); sh.lineTo(23, 0); sh.lineTo(23, 20); sh.lineTo(-23, 20); sh.closePath();   // 城壁。まん中に玄関のアーチ
      hole.moveTo(-R, y0); hole.lineTo(R, y0); hole.lineTo(R, y0 + ah); hole.absarc(0, y0 + ah, R, 0, Math.PI, false); hole.closePath(); sh.holes.push(hole);
      const w = new THREE.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: false, curveSegments: 16 }); w.translate(0, 0, z0 - 2); K.mg(M.wall, w, 0, 0, 0); }
    K.castlePortal(0, y0, fz, R, ah); K.castleParapet(-21, 21, 19.2, z0, 4);
    blk('stone', -12.9, y0 + 0.4, fz, 16.6, 0.8, 0.5, GO.dark); blk('stone', 12.9, y0 + 0.4, fz, 16.6, 0.8, 0.5, GO.dark); for (const s of [-1, 1]) blk('stone', s * 12.9, y0 + 7.6, fz, 16.2, 0.3, 0.3, GO.pale);
    for (const s of [-1, 1]) {
      for (const u of [7.6, 16.4]) { blk('block', s * u, (y0 + 15) / 2, fz + 0.1, 1.5, 15 - y0, 0.9, GO.trim); blk('block', s * u, 16, fz, 1.2, 2.4, 0.6, GO.trim); blk('stone', s * u, 15.05, fz + 0.14, 1.66, 0.24, 1, GO.pale); blk('stone', s * u, 17.3, fz, 1.36, 0.22, 0.8, GO.pale); }   // 控え壁
      K.ruinPut('gold', ruinFrom(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 8).rotateZ(Math.PI / 2)), s * 12, 18.1, fz + 0.4, GO.gold); K.castleBanner(s * 12, 18, fz + 0.36, 2.9, 7.6);
      for (const u of [9.4, 14.6]) K.castleLancet(s * u, y0 + 3, fz + 0.02, 0.42, 3);
      K.castleTower(s * 23, 0, z0, 3.6, 26, { win: [[11, 0, 1.3], [16, 0, 1.3], [21, 0, 1.3]] }); K.castleTower(s * 15, 0, z0 - 22, 3.2, 30, { win: [[23, 0, 1.3]] }); K.castleTower(s * 12.6, 0, z0 - 7.6, 1.7, 30, { win: [[24.5, 0, 1]] });
    }
    K.mg(M.wall, new THREE.BoxGeometry(26, 28, 18), 0, 14, z0 - 16); K.castleParapet(-12, 12, 27.4, z0 - 7.6, 1.2); blk('stone', 0, 21.6, z0 - 6.9, 26, 0.4, 0.5, GO.pale); for (const u of [-9.4, -6.6, 6.6, 9.4]) K.castleLancet(u, 22.6, z0 - 6.95, 0.55, 3.6);
    // 大塔
    K.ruinPut('block', ruinLathe([[5.7, 0], [5.3, th * 0.6], [5.1, th - 2], [5.9, th - 0.6, 0.7], [6.0, th]], 32, null, false), 0, 0, tz, GO.trim); for (const v of [24, 29]) K.ruinPut('stone', ruinLathe([[5.1, -0.2, 0.7], [5.55, -0.15], [5.55, 0.15], [5.1, 0.25]], 32, null, false), 0, v, tz, GO.pale);
    for (const a of [-0.5, 0, 0.5]) K.castleLancet(Math.sin(a) * 5.25, 25, tz + Math.cos(a) * 5.25, 0.55, 3.2, a);
    const H = th + 3.4, prof = []; for (let i = 0; i <= 14; i++) { const a = -1.15 + i / 14 * (Math.PI / 2 + 1.15), r = Math.cos(a) * 6.6, v = Math.sin(a) * 5.5; prof.push([r, v, 0.74]); if (i < 14) prof.push([r * 0.985, v + 0.12, 1]); }   // 猫の頭：石板の段
    K.ruinPut('stone', ruinLathe(prof, 36, (a, v, r) => [r, 0.86 + 0.2 * ruinHash(Math.round(a * 20), Math.round(v * 3))]), 0, H, tz, GO.slate);
    for (const s of [-1, 1]) {
      K.ruinPut('stone', RUIN_EAR(), s * 3.9, H + 3.5, tz, GO.slate, { s: [2.7, 5.6, 1.7], r: [0, 0, -s * 0.24] }); K.ruinPut('stone', RUIN_EAR(), s * 3.95, H + 3.6, tz + 0.75, '#c86a9a', { s: [1.7, 3.9, 1.1], r: [0, 0, -s * 0.24] });
      const ex = s * 2.5, ez = tz + 5.95; K.ruinPut('gold', castleMemo('eyeRim', () => ruinFrom(new THREE.SphereGeometry(1, 16, 12))), ex, H + 0.8, ez - 0.12, GO.gold, { s: [1.42, 1.72, 0.5], r: [0, s * 0.35, s * 0.16] }); K.mg(K.glow('#ffcf4a', 1.9), new THREE.SphereGeometry(1, 20, 14), ex + s * 0.03, H + 0.8, ez + 0.12, [0, s * 0.35, s * 0.16], [1.18, 1.46, 0.46]); K.ruinPut('gloss', CASTLE_G.eyeRim, ex + s * 0.14, H + 0.8, ez + 0.5, '#140c1c', { s: [0.2, 1.05, 0.14], r: [0, s * 0.35, 0] });
    }
    K.ruinPut('stone', CASTLE_G.eyeRim, 0, H - 1.1, tz + 6.35, '#e07ab0', { s: [0.55, 0.36, 0.3] });
    K.ruinPut('gold', castleMemo('crownB', () => ruinLathe([[0.5, 0, 0.7], [0.56, 0.06], [0.54, 0.16], [0.53, 0.2, 0.7], [0.64, 0.62], [0.6, 0.6, 0.5], [0.48, 0.16, 0.4]], 30, (a, v, r) => [r, 1, v > 0.5 ? (Math.abs(Math.sin(a * 2.5)) - 0.5) * 0.42 : 0], false)), 0, H + 4.9, tz, GO.gold, { s: 3.6 });
  },
});
// 外（魔王領）の城の石：光の地図のない材質の一式。view.gothic に持たせ、像・じゅうたんも城の中と同じ形にする
function castleOutside(K) {
  const Z = TexCache.castleZero || (TexCache.castleZero = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat)); Z.needsUpdate = true;
  const R = { tex: Z, rect: new THREE.Vector4(0, 0, 0, 0), out: false, glows: [], rebake() {} }; R.mats = gothicMats(R, { lite: true }); R.mats.tile = ruinMat(R, 'flag', '#5c5060', '#b0a0ac', { j: '#2a2232', tex: castleFloorTex(), nz: 0.12, rough: 0.42 }); K.v.gothic = R;
}
