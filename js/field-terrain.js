'use strict';
// ============================================================
//  区画の地形（グリッド）：部屋・通路・高低差・階段・昇降機・自動扉、野外の木立・崖・川
//  zone.map の1文字が1マス（CELL m 四方）。1行目が北（-Z）。
//  凡例：
//   #  壁（屋外の区画では木立・崖）   W  窓            （空白） 奈落
//   0〜9  床（数字 = 床の高さ m。zone.hScale があれば、その倍）
//   ,  土の道（床。高さはとなりの床と同じ）   =  橋（床。下は川）   ~  川・池（通れない）
//   ^ v < >  階段（矢印の向きへ上る。両端の床の高さを結ぶ）
//   E  昇降機（となり合う床の高さのあいだを上下する）
//   D  自動扉（近づくと開く。扉の上は壁）
//   %  根の橋（樹の地下。根がしおれているあいだは奈落、元気なあいだは岸と同じ高さの床。setRootBridge で切りかえる）
//   a〜z  区画の出入口（zone.exits の key。門・階段・区画間エレベーターの籠）
//  部屋（扉で区切られた範囲）ごとに天井があり、高さは部屋の最も高い床 + wallH。
//  zone.floatBelow：その高さより低い床・階段は、奈落に浮かぶ岩盤（側面は板の厚みだけで、裏は岩肌）。それ以上の床は、奈落の底まで続く地面
//  zone.rootRamps：階段は段を作らず、区画の組み立てで根をはわせて、根の上を歩いて下る坂にする
// ============================================================
const CELL = 2, STEP = 0.6, ABYSS = -40, POND_STOP = 0.1;
const TK = { SOLID: 0, WINDOW: 1, VOID: 2, FLOOR: 3, STAIR: 4, LIFT: 5, DOOR: 6, EXIT: 7 };
const STAIR_DIR = { '^': ['z', -1], 'v': ['z', 1], '<': ['x', -1], '>': ['x', 1] };
const DIR4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // 北・東・南・西
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];

class Terrain {
  constructor(zone) {
    const rows = zone.map;
    this.zone = zone;
    this.rows = rows.length; this.cols = Math.max(...rows.map(r => r.length));
    this.hw = this.cols * CELL / 2; this.hd = this.rows * CELL / 2;
    this.wallH = zone.wallH || (ARCH_STYLES[zone.arch || 'station'] || {}).wallH || 6;
    const n = this.cols * this.rows;
    this.ch = new Array(n); this.kind = new Uint8Array(n); this.h = new Float32Array(n); this.fixed = new Uint8Array(n);
    this.water = new Uint8Array(n); this.paint = new Uint8Array(n); this.bridge = new Uint8Array(n); this.rootBridge = new Uint8Array(n); this.rbH = new Float32Array(n);
    this.stairs = new Map();
    this.liftOf = new Int16Array(n).fill(-1); this.doorOf = new Int16Array(n).fill(-1); this.roomOf = new Int16Array(n).fill(-1);
    this.locked = new Set();     // 封鎖中の出入口の key
    this.cabinKeys = new Set((zone.exits || []).filter(e => e.lift).map(e => e.key));
    // くぼみ（zone.dents）：床をすり鉢状に下げる（流れ星のクレーターなど）。depth を負にすると、なだらかな丘（top：平らな頂上の半径）
    this.dents = (zone.dents || []).map(d => { const [x, z] = zonePoint(zone, d.at); return { x, z, r: d.r, depth: d.depth || 0.8, rim: d.rim || 0, w: d.w || 1, top: d.top || 0 }; });
    // 池（zone.pond）：床をなだらかにへこませて水をはる。blobs：[x, z, r] のくぼみ（重なると深さが足されて、岸が丸くつながる）。
    //   depth：一つのくぼみのまん中の深さ、lv：水面の床からの深さ、h：まわりの床の高さ、shore：水ぎわの色 [乾いた所, ぬれた所]（なければ砂）。
    //   水ぎわ（水面から STOP 以内の地面）からは、水に入れない
    // 川（zone.river）：池と同じ作りで、折れ線にそってくぼませる。path：[x, z, r] の点（r：くぼみの半幅。水の幅はその約 0.67 倍）。
    //   点は、なめらかな曲線でつなぐ。流れは path の向き。橋（=）の床は、くぼまずに元の高さのまま渡れる。lv・depth・h・shore は池と同じ（池と川が両方あれば、池のほうを使う）。
    //   paths：path の代わりに、いくつかの線（中州のまわりで分かれる川など。重なるところは深いほうの深さ）
    if (zone.pond || zone.river) {
      const P = zone.pond || zone.river, lv = P.lv || 0.45;
      this.pond = { blobs: (zone.pond ? zone.pond.blobs : []).map(([x, z, r]) => [...zonePoint(zone, [x, z]), r]), lines: [], depth: P.depth || 1.5, lv, y: (P.h || 0) - lv, shore: P.shore };
      for (const [x, z, r] of this.pond.blobs) this.dents.push({ x, z, r, depth: this.pond.depth, rim: 0, w: 1, top: 0 });
      if (zone.river) for (const path of zone.river.paths || [zone.river.path]) this.pond.lines.push(riverLine(path.map(([x, z, r]) => [...zonePoint(zone, [x, z]), r ?? zone.river.r ?? 3])));
      // 水のある範囲（くぼみの外接矩形）
      const B = this.pond.box = [Infinity, Infinity, -Infinity, -Infinity];
      const grow = (x, z, r) => { B[0] = Math.min(B[0], x - r); B[1] = Math.min(B[1], z - r); B[2] = Math.max(B[2], x + r); B[3] = Math.max(B[3], z + r); };
      for (const [x, z, r] of this.pond.blobs) grow(x, z, r);
      for (const L of this.pond.lines) for (const [x, z, r] of L.pts) grow(x, z, r);
    }
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const i = r * this.cols + c, ch = rows[r][c] ?? '#';
      this.ch[i] = ch;
      if (ch === '#') this.kind[i] = TK.SOLID;
      else if (ch === 'W') this.kind[i] = TK.WINDOW;
      else if (ch === '~') { this.kind[i] = TK.SOLID; this.water[i] = 1; }
      else if (ch === ' ') { this.kind[i] = TK.VOID; this.h[i] = ABYSS; }
      else if (ch === '%') { this.kind[i] = TK.VOID; this.h[i] = ABYSS; this.rootBridge[i] = 1; }
      else if (ch >= '0' && ch <= '9') { this.kind[i] = TK.FLOOR; this.h[i] = +ch * (zone.hScale || 1); this.fixed[i] = 1; }
      else if (STAIR_DIR[ch]) this.kind[i] = TK.STAIR;
      else if (ch === 'E') this.kind[i] = TK.LIFT;
      else if (ch === 'D') this.kind[i] = TK.DOOR;
      else if (ch >= 'a' && ch <= 'z') this.kind[i] = TK.EXIT;
      else { this.kind[i] = TK.FLOOR; this.paint[i] = ch === ',' ? 1 : 0; this.bridge[i] = ch === '=' ? 1 : 0; }   // その他の記号は、となりの床と同じ高さの床
    }
    this.resolveHeights(); this.rootBridgeHeights(); this.buildStairs(); this.buildLifts(); this.buildDoors(); this.buildExits(); this.buildRooms();
    // 屋外の区画（天井なし）：壁の塊ごとに上端の高さを決める（町は建物の並び、崖は岩の起伏、木立は地面の高さ）
    this.style = ARCH_STYLES[zone.arch || 'station'] || ARCH_STYLES.station;
    this.open = this.style.roof === false;
    this.outdoor = this.style.outdoor || null;
    this.computeBase();
    if (this.open) this.computeTops();
  }
  // 歩けないマスの地面の高さ：いちばん近い床の高さ（同じ近さなら高いほう）。dist = 床からのマス数
  computeBase() {
    const n = this.kind.length, base = new Float32Array(n).fill(NaN), dist = new Int16Array(n).fill(-1), q = [];
    for (let i = 0; i < n; i++) if (this.isWalkKind(this.kind[i])) {
      const s = this.stairs.get(i);
      base[i] = s ? Math.max(s.h0, s.h1) : this.kind[i] === TK.LIFT ? this.lifts[this.liftOf[i]].levels[0] : this.h[i];
      dist[i] = 0; q.push(i);
    }
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi], c = this.colOf(i), r = this.rowOf(i);
      for (const [dc, dr] of DIR4) {
        const j = this.idx(c + dc, r + dr);
        if (j < 0 || this.isWalkKind(this.kind[j]) || this.kind[j] === TK.VOID) continue;
        if (dist[j] < 0) { dist[j] = dist[i] + 1; base[j] = base[i]; q.push(j); }
        else if (dist[j] === dist[i] + 1 && base[i] > base[j]) base[j] = base[i];
      }
    }
    for (let i = 0; i < n; i++) if (Number.isNaN(base[i])) base[i] = 0;
    // 水面の高さ（zone.waterLv：[c0, r0, c1, r1, 床の段] のマスの範囲）：段の下の滝つぼのように、高さのちがう床にはさまれた池を、どちらかの段にそろえる
    for (const [c0, r0, c1, r1, lv] of this.zone.waterLv || []) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = this.idx(c, r); if (i >= 0 && this.water[i]) base[i] = lv * (this.zone.hScale || 1);
    }
    this.base = base; this.dist = dist;
    // 川・池の水面
    this.cap = new Float32Array(n);
    for (let i = 0; i < n; i++) if (this.water[i]) this.cap[i] = base[i] - 0.45;
  }
  computeTops() {
    const n = this.kind.length, top = new Float32Array(n), S = this.style, wallH = this.zone.wallH || S.wallH || 7;
    const hi = k => this.kind[k] === TK.STAIR ? Math.max(this.stairs.get(k).h0, this.stairs.get(k).h1) : this.kind[k] === TK.LIFT ? Math.max(...this.lifts[this.liftOf[k]].levels) : this.h[k];
    let maxH = 0;
    for (let i = 0; i < n; i++) if (this.isWalkKind(this.kind[i])) maxH = Math.max(maxH, hi(i));
    const hash = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 1000 / 1000;
    for (let i = 0; i < n; i++) {
      if (this.kind[i] > TK.WINDOW) continue;
      if (this.water[i]) { top[i] = this.cap[i]; continue; }
      // 木立：地面はとなりの床と同じ高さ。カメラは木の高さより下に入れない
      if (S.outdoor === 'flora') { this.cap[i] = this.base[i]; top[i] = this.base[i] + (S.canopy || 3.2); continue; }
      // 町の敷地：地面はとなりの床と同じ高さ。建物（ZoneKit の townBlocks）が建つので、カメラは建物の高さより下に入れない
      if (S.outdoor === 'lots') { this.cap[i] = this.base[i]; top[i] = this.base[i] + (S.canopy || 7); continue; }
      const c = this.colOf(i), r = this.rowOf(i);
      let base = -1e9;
      for (let rad = 1; rad <= 3 && base < -1e8; rad++) for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        const k = this.idx(c + dc, r + dr); if (k >= 0 && this.isWalkKind(this.kind[k])) base = Math.max(base, hi(k));
      }
      if (base < -1e8) base = maxH;
      // 低い岩場（zone.lowRock：[c0, r0, c1, r1, 高さ, 上限] のマスの範囲）：建物の根もとなど、高い崖がめり込まないところ。
      //   上限（省略可）：岩のてっぺんの高さの上限（床から離れた岩は、区画でいちばん高い床を基準にするので、見晴らし台のまわりなどで使う）
      const low = (this.zone.lowRock || []).find(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1);
      if (low) { top[i] = Math.min(base + low[4], low[5] ?? Infinity); this.cap[i] = top[i]; continue; }
      const v = S.skyline === 'town' ? Math.floor(hash(Math.floor(c / 3), Math.floor(r / 3)) * 3) * 1.8
        : S.skyline === 'rock' ? hash(c, r) * 2.6 + hash(Math.floor(c / 2), Math.floor(r / 2)) * 2 : 0;
      top[i] = base + wallH + v;
      // zone.rockCap：崖のてっぺんの上限（見晴らし台より高い崖を作らない）。ぴったりそろわないよう、少しばらつかせる
      if (this.zone.rockCap != null) top[i] = Math.min(top[i], this.zone.rockCap - hash(c, r) * 1.5);
      this.cap[i] = top[i];
    }
    this.top = top;
  }

  // ---------------- 座標 ----------------
  idx(c, r) { return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c; }
  at(x, z) { return this.idx(Math.floor((x + this.hw) / CELL), Math.floor((z + this.hd) / CELL)); }
  cx(c) { return (c + 0.5) * CELL - this.hw; }
  cz(r) { return (r + 0.5) * CELL - this.hd; }
  colOf(i) { return i % this.cols; }
  rowOf(i) { return (i / this.cols) | 0; }
  // マス座標（小数可、整数 = マスの中心）→ ワールド座標
  point(c, r) { return [(c + 0.5) * CELL - this.hw, (r + 0.5) * CELL - this.hd]; }
  isFloorKind(k) { return k === TK.FLOOR || k === TK.DOOR || k === TK.EXIT; }
  isWalkKind(k) { return k >= TK.FLOOR; }

  // ---------------- 解析 ----------------
  // 扉・出入口・記号の床は、となりの床と同じ高さにする
  resolveHeights() {
    const q = [];
    for (let i = 0; i < this.kind.length; i++) if (this.fixed[i]) q.push(i);
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi], c = this.colOf(i), r = this.rowOf(i);
      for (const [dc, dr] of DIR4) {
        const j = this.idx(c + dc, r + dr);
        if (j < 0 || this.fixed[j] || !this.isFloorKind(this.kind[j])) continue;
        this.h[j] = this.h[i]; this.fixed[j] = 1; q.push(j);
      }
    }
  }
  // 根の橋（%）が元気なときの高さ：つながった根の橋のマスの、両岸の床のうち高いほう
  rootBridgeHeights() {
    const seen = new Uint8Array(this.kind.length);
    for (let i = 0; i < this.kind.length; i++) {
      if (!this.rootBridge[i] || seen[i]) continue;
      const cells = this.flood(i, k => this.rootBridge[k] && !seen[k], k => { seen[k] = 1; });
      let h = -1e9;
      for (const j of cells) for (const [dc, dr] of DIR4) { const k = this.idx(this.colOf(j) + dc, this.rowOf(j) + dr); if (k >= 0 && this.fixed[k]) h = Math.max(h, this.h[k]); }
      for (const j of cells) this.rbH[j] = h > -1e9 ? h : 0;
    }
  }
  // 根の橋のマスを、元気（床）としおれ（奈落）で切りかえる
  setRootBridge(i, on) {
    if (!this.rootBridge[i]) return;
    this.kind[i] = on ? TK.FLOOR : TK.VOID; this.h[i] = on ? this.rbH[i] : ABYSS;
  }
  buildStairs() {
    for (let i = 0; i < this.kind.length; i++) {
      if (this.kind[i] !== TK.STAIR) continue;
      const ch = this.ch[i], [axis, up] = STAIR_DIR[ch], c = this.colOf(i), r = this.rowOf(i);
      const dc = axis === 'x' ? up : 0, dr = axis === 'z' ? up : 0;
      let lo = 0, hi = 0;
      while (this.ch[this.idx(c - dc * (lo + 1), r - dr * (lo + 1))] === ch) lo++;
      while (this.ch[this.idx(c + dc * (hi + 1), r + dr * (hi + 1))] === ch) hi++;
      const below = this.idx(c - dc * (lo + 1), r - dr * (lo + 1)), above = this.idx(c + dc * (hi + 1), r + dr * (hi + 1));
      const h0 = below >= 0 && this.fixed[below] ? this.h[below] : 0, h1 = above >= 0 && this.fixed[above] ? this.h[above] : h0;
      const lowC = c - dc * lo, lowR = r - dr * lo;
      const start = axis === 'x' ? (up > 0 ? lowC : lowC + 1) * CELL - this.hw : (up > 0 ? lowR : lowR + 1) * CELL - this.hd;
      this.stairs.set(i, { axis, up, start, len: (lo + hi + 1) * CELL, h0, h1 });
      this.h[i] = Math.min(h0, h1);
    }
  }
  flood(i, same, visit) {
    const st = [i], out = []; visit(i);
    while (st.length) {
      const j = st.pop(); out.push(j);
      const c = this.colOf(j), r = this.rowOf(j);
      for (const [dc, dr] of DIR4) { const k = this.idx(c + dc, r + dr); if (k >= 0 && same(k)) { visit(k); st.push(k); } }
    }
    return out;
  }
  bounds(cells) {
    const b = { c0: 1e9, c1: -1, r0: 1e9, r1: -1 };
    for (const j of cells) { const c = this.colOf(j), r = this.rowOf(j); b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c); b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r); }
    b.x = (b.c0 + b.c1 + 1) * CELL / 2 - this.hw; b.z = (b.r0 + b.r1 + 1) * CELL / 2 - this.hd;
    b.w = (b.c1 - b.c0 + 1) * CELL; b.d = (b.r1 - b.r0 + 1) * CELL;
    return b;
  }
  buildLifts() {
    this.lifts = [];
    for (let i = 0; i < this.kind.length; i++) {
      if (this.kind[i] !== TK.LIFT || this.liftOf[i] >= 0) continue;
      const id = this.lifts.length;
      const cells = this.flood(i, k => this.kind[k] === TK.LIFT && this.liftOf[k] < 0, k => { this.liftOf[k] = id; });
      const levels = new Set();
      for (const j of cells) {
        const c = this.colOf(j), r = this.rowOf(j);
        for (const [dc, dr] of DIR4) { const k = this.idx(c + dc, r + dr); if (k >= 0 && this.isFloorKind(this.kind[k])) levels.add(Math.round(this.h[k] * 100) / 100); }
      }
      const lv = [...levels].sort((a, b) => a - b);
      const L = { id, cells, levels: lv.length ? lv : [0], ...this.bounds(cells), moving: false };
      L.y = L.levels[0];
      cells.forEach(j => { this.h[j] = L.levels[0]; });
      this.lifts.push(L);
    }
  }
  buildDoors() {
    this.doors = [];
    for (let i = 0; i < this.kind.length; i++) {
      if (this.kind[i] !== TK.DOOR || this.doorOf[i] >= 0) continue;
      const id = this.doors.length;
      const cells = this.flood(i, k => this.kind[k] === TK.DOOR && this.doorOf[k] < 0, k => { this.doorOf[k] = id; });
      const b = this.bounds(cells);
      let alongX = b.c1 - b.c0 > b.r1 - b.r0;
      if (b.c1 === b.c0 && b.r1 === b.r0) {
        const c = b.c0, r = b.r0, solid = j => j < 0 || this.kind[j] <= TK.WINDOW;
        alongX = solid(this.idx(c - 1, r)) && solid(this.idx(c + 1, r));
      }
      this.doors.push({ id, cells, ...b, alongX, h: this.h[i], open: 0 });
    }
  }
  // 出入口：in = 区画の内側を向く方向。outer = 外側の辺（隔壁扉の位置）、inner = 内側の辺（籠の入口）
  buildExits() {
    this.exits = {};
    const seen = new Uint8Array(this.kind.length);
    for (let i = 0; i < this.kind.length; i++) {
      if (this.kind[i] !== TK.EXIT || seen[i]) continue;
      const key = this.ch[i];
      const cells = this.flood(i, k => this.kind[k] === TK.EXIT && this.ch[k] === key && !seen[k], k => { seen[k] = 1; });
      const b = this.bounds(cells), count = [0, 0, 0, 0];
      for (const j of cells) {
        const c = this.colOf(j), r = this.rowOf(j);
        DIR4.forEach(([dc, dr], d) => { const k = this.idx(c + dc, r + dr); if (k >= 0 && this.isWalkKind(this.kind[k]) && this.kind[k] !== TK.EXIT) count[d]++; });
      }
      const d = count.indexOf(Math.max(...count)), [nx, nz] = DIR4[d];
      const x0 = b.c0 * CELL - this.hw, x1 = (b.c1 + 1) * CELL - this.hw, z0 = b.r0 * CELL - this.hd, z1 = (b.r1 + 1) * CELL - this.hd;
      const edge = s => nz ? { x: b.x, z: s > 0 === nz > 0 ? z1 : z0 } : { x: s > 0 === nx > 0 ? x1 : x0, z: b.z };
      this.exits[key] = { key, cells, ...b, h: this.h[i], nx, nz, outer: edge(-1), inner: edge(1), width: nz ? b.w : b.d, cabin: this.cabinKeys.has(key) };
    }
  }
  // 扉で区切られた部屋ごとの天井の高さ
  buildRooms() {
    this.rooms = [];
    // 地底湖などの水面の上にも天井を張る
    const roomy = j => { const k = this.kind[j]; return k === TK.FLOOR || k === TK.STAIR || k === TK.LIFT || k === TK.VOID || k === TK.EXIT || !!this.water[j]; };
    for (let i = 0; i < this.kind.length; i++) {
      if (!roomy(i) || this.roomOf[i] >= 0) continue;
      const id = this.rooms.length, cab = this.kind[i] === TK.EXIT && this.cabinKeys.has(this.ch[i]);
      const same = k => this.roomOf[k] < 0 && roomy(k) && (cab ? this.ch[k] === this.ch[i] : !(this.kind[k] === TK.EXIT && this.cabinKeys.has(this.ch[k])));
      const cells = this.flood(i, same, k => { this.roomOf[k] = id; });
      let top = -1e9;
      for (const j of cells) {
        const k = this.kind[j];
        if (k === TK.STAIR) { const s = this.stairs.get(j); top = Math.max(top, s.h0, s.h1); }
        else if (k === TK.LIFT) top = Math.max(top, ...this.lifts[this.liftOf[j]].levels);
        else if (k !== TK.VOID && !this.water[j]) top = Math.max(top, this.h[j]);
      }
      this.rooms.push({ id, cells, cabin: cab, ceil: cab ? top + 4 : Math.max(top, 0) + this.wallH });
    }
  }
  ceilOf(i) {
    if (i < 0) return 0;
    if (this.open && !(this.roomOf[i] >= 0 && this.rooms[this.roomOf[i]].cabin)) return 1e4;   // 屋外は空が見える
    if (this.roomOf[i] >= 0) return this.rooms[this.roomOf[i]].ceil;
    // 扉などは、となりの部屋の天井
    let top = 0; const c = this.colOf(i), r = this.rowOf(i);
    for (const [dc, dr] of DIR4) { const k = this.idx(c + dc, r + dr); if (k >= 0 && this.roomOf[k] >= 0) top = Math.max(top, this.rooms[this.roomOf[k]].ceil); }
    return top || this.h[i] + this.wallH;
  }

  // ---------------- 高さ・通行 ----------------
  groundAt(x, z) { const i = this.at(x, z); return i < 0 ? NaN : this.groundOf(i, x, z); }
  // くぼみの分の高さ：半径 r の内側はすり鉢状に depth まで下がり、縁（幅 w）は rim だけ盛り上がる。top の内側は平ら（丘の頂上）。川のくぼみも足す
  dentAt(x, z) {
    let y = -this.riverDepth(x, z);
    for (const d of this.dents) {
      const s = Math.hypot(x - d.x, z - d.z);
      if (s < d.r) { const u = 1 - (Math.max(0, s - d.top) / (d.r - d.top)) ** 2; y -= d.depth * u * u; }
      const e = (s - d.r) / d.w;
      if (Math.abs(e) < 1) { const u = 1 - e * e; y += d.rim * u * u; }
    }
    return y;
  }
  // 池の深さ（床から下へ。池のくぼみだけ）。水の深さは pondDepth - pond.lv
  pondDepth(x, z) {
    const P = this.pond; if (!P) return 0;
    let y = 0;
    for (const [bx, bz, r] of P.blobs) { const s = Math.hypot(x - bx, z - bz); if (s < r) { const u = 1 - (s / r) ** 2; y += P.depth * u * u; } }
    return y + this.riverDepth(x, z);
  }
  // 川のくぼみの深さ（池のくぼみと同じ断面を、折れ線にそってのばす。線が重なるところは、深いほう）
  riverDepth(x, z) {
    const P = this.pond; if (!P || !P.lines.length) return 0;
    let y = 0;
    for (const L of P.lines) { const [s, r] = lineNear(L, x, z); if (s < r) { const u = 1 - (s / r) ** 2; y = Math.max(y, P.depth * u * u); } }
    return y;
  }
  // 川のくぼみが (x, z) から pad m 以内にかかるか
  riverNear(x, z, pad) { return !!this.pond && this.pond.lines.some(L => { const [s, r] = lineNear(L, x, z, pad); return s < r + pad; }); }
  // 池の水ぎわより内側か（m：水面から上へ、どこまでを水ぎわとするか）
  inPond(x, z, m = 0) { return !!this.pond && this.pondDepth(x, z) > this.pond.lv - m; }
  // そのマスにくぼみがかかるか
  dentTouches(c, r) {
    const x0 = this.cx(c) - CELL / 2, z0 = this.cz(r) - CELL / 2;
    return this.dents.some(d => Math.hypot(clamp(d.x, x0, x0 + CELL) - d.x, clamp(d.z, z0, z0 + CELL) - d.z) < d.r + d.w) || this.riverNear(x0 + CELL / 2, z0 + CELL / 2, CELL * 0.71);
  }
  // くぼみ（池・川を含む）のある区画か
  get hasDents() { return this.dents.length > 0 || !!(this.pond && this.pond.lines.length); }
  // 地面（橋の床は、その下のくぼんだ地面。橋のはしの浅いところも、板の厚み 0.22m より下にして、板と重ならないようにする）
  soilOf(i, x, z) { return this.bridge[i] && this.hasDents ? this.h[i] + Math.min(this.dentAt(x, z), -0.22) : this.groundOf(i, x, z); }
  soilAt(x, z) { const i = this.at(x, z); return i < 0 ? NaN : this.soilOf(i, x, z); }
  groundOf(i, x, z) {
    switch (this.kind[i]) {
      case TK.STAIR: { const s = this.stairs.get(i), t = clamp(((s.axis === 'x' ? x : z) - s.start) * s.up / s.len, 0, 1); return s.h0 + (s.h1 - s.h0) * t; }
      case TK.LIFT: return this.lifts[this.liftOf[i]].y;
      case TK.SOLID: case TK.WINDOW: return NaN;
      case TK.FLOOR: return !this.bridge[i] && this.hasDents ? this.h[i] + this.dentAt(x, z) : this.h[i];
      default: return this.h[i];
    }
  }
  // 壁ぎわの小物などを置く高さ（歩けないマスでは、となりの床の高さ）
  baseAt(x, z) {
    const i = this.at(x, z);
    if (i >= 0 && this.isWalkKind(this.kind[i])) return this.groundOf(i, x, z);
    if (i < 0) return 0;
    if (this.outdoor || this.water[i]) return this.cap[i];   // 屋外の木立・崖・水面は、その上
    let best = -1e9; const c = this.colOf(i), r = this.rowOf(i);
    for (const [dc, dr] of DIR4) { const k = this.idx(c + dc, r + dr); if (k >= 0 && this.isWalkKind(this.kind[k])) best = Math.max(best, this.h[k]); }
    return best > -1e9 ? best : 0;
  }
  walkable(i, o = {}) {
    if (i < 0) return false;
    switch (this.kind[i]) {
      case TK.FLOOR: return this.ch[i] !== 'I' || !!o.small;   // キャンディの柵（zone.sizes）：小さくなった子だけ、すき間をくぐれる
      case TK.STAIR: return true;
      case TK.LIFT: return !o.noLift;
      case TK.DOOR: return !o.noDoor;
      case TK.EXIT: return !o.noExit && !this.locked.has(this.ch[i]);
      default: return false;
    }
  }
  // 半径 r の円を置いたとき、通れない・段差が大きすぎる点の数。
  //   o.up・o.down：上れる・下りられる段差（ふだんはどちらも STEP。大きさの変わる区画 zone.sizes では、大きい子は高い段にのぼれ、だれでも段から飛びおりられる）
  misfits(x, z, r, h0, o) {
    let bad = 0;
    for (const [dx, dz] of RING) {
      const px = x + dx * r, pz = z + dz * r, i = this.at(px, pz);
      if (!this.walkable(i, o) || !this.stepOk(this.groundOf(i, px, pz) - h0, o) || (this.pond && !this.bridge[i] && this.inPond(px, pz, POND_STOP))) bad++;
    }
    return bad;
  }
  stepOk(d, o) { return d <= (o && o.up != null ? o.up : STEP) && -d <= (o && o.down != null ? o.down : STEP); }
  fits(x, z, r, h0 = this.groundAt(x, z), o) { return this.misfits(x, z, r, h0, o) === 0; }
  // 円（半径 r）が、通れないマス・段差のあるマスに少しもかからないか（9 点だけでなく、かかるマスをすべて調べる。樹の地下の影）
  fitsCircle(x, z, r) {
    const h0 = this.groundAt(x, z);
    if (!Number.isFinite(h0)) return false;
    const c0 = Math.floor((x - r + this.hw) / CELL), c1 = Math.floor((x + r + this.hw) / CELL), r0 = Math.floor((z - r + this.hd) / CELL), r1 = Math.floor((z + r + this.hd) / CELL);
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      const i = this.idx(cc, rr);
      if (i >= 0 && this.walkable(i) && this.kind[i] !== TK.STAIR && Math.abs(this.h[i] - h0) <= STEP) continue;
      const x0 = cc * CELL - this.hw, z0 = rr * CELL - this.hd, nx = clamp(x, x0, x0 + CELL), nz = clamp(z, z0, z0 + CELL);
      if (Math.hypot(x - nx, z - nz) < r - 1e-6) return false;
    }
    return true;
  }
  // 円を (dx, dz) だけ動かす（fitsCircle で調べる。壁に沿って滑る。0.1m きざみ）
  moveCircle(pos, dx, dz, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let s = 0; s < n; s++) for (const ax of ['x', 'z']) {
      const d = (ax === 'x' ? dx : dz) / n; if (!d) continue;
      const nx = ax === 'x' ? pos.x + d : pos.x, nz = ax === 'z' ? pos.z + d : pos.z;
      if (this.fitsCircle(nx, nz, r)) { pos.x = nx; pos.z = nz; }
    }
  }
  // 円を (dx, dz) だけ動かす。壁に沿って滑り、段差は越えない
  move(pos, dx, dz, r, o) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    for (let s = 0; s < n; s++) {
      for (const ax of ['x', 'z']) {
        const d = (ax === 'x' ? dx : dz) / n; if (!d) continue;
        const h0 = this.groundAt(pos.x, pos.z), cur = this.misfits(pos.x, pos.z, r, h0, o);
        const nx = ax === 'x' ? pos.x + d : pos.x, nz = ax === 'z' ? pos.z + d : pos.z;
        const bad = this.misfits(nx, nz, r, h0, o);
        // めり込んでいるときは、少しでも抜け出せる向きなら動ける
        if (bad === 0 || (cur > 0 && bad <= cur && this.walkable(this.at(nx, nz), o) && this.stepOk(this.groundAt(nx, nz) - h0, o))) { pos.x = nx; pos.z = nz; }
      }
    }
  }
  // 見通し（敵が気づくかどうか）
  clearLine(ax, az, bx, bz, h) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.8);
    for (let s = 1; s < n; s++) {
      const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n, i = this.at(x, z);
      if (i < 0 || (this.kind[i] <= TK.WINDOW && !this.water[i])) return false;
      if (this.kind[i] !== TK.VOID && !this.water[i] && Math.abs(this.groundOf(i, x, z) - h) > 1.6) return false;
    }
    return true;
  }
  // カメラがその点に入れないか
  // 見た目の天井の高さ。洞窟（js/cave.js）は、場所ごとに高さのちがう丸天井
  roofAt(i, x, z) { return this.vault ? this.vault(x, z) : this.ceilOf(i); }
  blocksView(x, y, z) {
    const i = this.at(x, z);
    if (i < 0) return true;
    const k = this.kind[i];
    if (this.water[i]) return y < this.cap[i] + 0.15 || y > this.roofAt(i, x, z) - 0.35;
    if (this.pond && y < this.pond.y + 0.15 && this.inPond(x, z)) return true;
    if (k <= TK.WINDOW) return !this.open || y < (this.viewTop || this.top)[i] + 0.3;
    if (y > this.roofAt(i, x, z) - 0.35) return true;
    if (k === TK.DOOR) return y > this.h[i] + 3.7;
    if (k === TK.VOID) return false;
    return y < this.groundOf(i, x, z) + 0.25;
  }

  // ---------------- 到達できる範囲 ----------------
  // 起点から歩いて（階段・昇降機を使って）行けるマス
  computeReach(x, z) {
    // 根の橋（%）は、元気なときに通れる道として数える（敵・宝箱は、橋の上には置かない）
    const rb = [];
    for (let i = 0; i < this.kind.length; i++) if (this.rootBridge[i] && this.kind[i] === TK.VOID) { this.setRootBridge(i, true); rb.push(i); }
    this.reachOf(x, z);
    rb.forEach(i => this.setRootBridge(i, false));
  }
  reachOf(x, z) {
    const n = this.kind.length, reach = new Uint8Array(n), start = this.at(x, z);
    this.reach = reach;
    if (start < 0 || !this.isWalkKind(this.kind[start])) return;
    const q = [start]; reach[start] = 1;
    // 綿毛（zone.fluff）：つかまったマスから、降りる先のマスへつながる
    const jumps = new Map(), link = (i, j) => { if (i >= 0 && j >= 0) jumps.set(i, [...(jumps.get(i) || []), j]); };
    for (const B of this.zone.fluff || []) link(this.at(B.at[0], B.at[1]), this.at(B.to[0], B.to[1]));
    const edgeH = (i, j) => {
      const ci = this.colOf(i), ri = this.rowOf(i), cj = this.colOf(j), rj = this.rowOf(j);
      const mx = (this.cx(ci) + this.cx(cj)) / 2, mz = (this.cz(ri) + this.cz(rj)) / 2;
      const px = mx + (this.cx(ci) - mx) * 0.02, pz = mz + (this.cz(ri) - mz) * 0.02;
      return this.groundOf(i, px, pz);
    };
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi], c = this.colOf(i), r = this.rowOf(i);
      for (const j of jumps.get(i) || []) if (!reach[j]) { reach[j] = 1; q.push(j); }
      for (const [dc, dr] of DIR4) {
        const j = this.idx(c + dc, r + dr);
        if (j < 0 || reach[j] || !this.isWalkKind(this.kind[j])) continue;
        let ok;
        const li = this.liftOf[i], lj = this.liftOf[j];
        if (li >= 0 && lj >= 0) ok = li === lj;
        else if (li >= 0) ok = this.lifts[li].levels.some(v => Math.abs(v - edgeH(j, i)) <= STEP);
        else if (lj >= 0) ok = this.lifts[lj].levels.some(v => Math.abs(v - edgeH(i, j)) <= STEP);
        else ok = Math.abs(edgeH(i, j) - edgeH(j, i)) <= (this.zone.sizes ? this.zone.sizes.climb : STEP);   // 大きさの変わる区画は、大きくなればのぼれる段も行ける場所
        if (ok) { reach[j] = 1; q.push(j); }
      }
    }
    // 敵・宝箱を置けるマス（床のみ。扉・昇降機・出入口のとなりは避ける）
    this.spawnCells = [];
    for (let i = 0; i < n; i++) {
      if (!reach[i] || this.kind[i] !== TK.FLOOR || this.rootBridge[i] || this.ch[i] === 'I') continue;
      const c = this.colOf(i), r = this.rowOf(i);
      let ok = true;
      for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1; dc++) {
        const k = this.idx(c + dc, r + dr);
        if (k >= 0 && (this.kind[k] === TK.LIFT || this.kind[k] === TK.EXIT || this.kind[k] === TK.DOOR || this.kind[k] === TK.STAIR)) { ok = false; break; }
      }
      if (ok) this.spawnCells.push(i);
    }
  }
  // (x, z) の近くで立てる場所
  nearestStandable(x, z, r = 0.5, o) {
    for (let d = 0; d < 14; d += 0.5) for (let a = 0; a < Math.PI * 2; a += d ? 0.35 / Math.max(1, d / 2) : 7) {
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, i = this.at(px, pz);
      if (i >= 0 && (!this.reach || this.reach[i]) && this.fits(px, pz, r, this.groundAt(px, pz), o)) return { x: px, z: pz };
    }
    return { x, z };
  }
  // その高さの呼び名（ミニマップ用。区画が階を持つときはその名前、屋外は出さない）
  floorLabel(h) { return this.zone.floor || (this.outdoor || this.open ? null : h < 2.5 ? '1F' : h < 7.5 ? '2F' : '3F'); }
}

// ============================================================
//  ジオメトリをまとめて作る（マテリアルごとに1メッシュ）
// ============================================================
// 重い扉板：厚い木の板に、浮き出た枠、帯と鋲、金の合わせ目、猫の顔の金具とノッカーの輪（光る目）。
//   蝶番が原点で、扉板は -s 側へ w のびる（高さ h）。金の合わせ目の端は w - 0.005（蝶番からまん中までの長さ + 0.004 を渡すと、左右がすき間なく合う）。表と裏の両面に飾りをつける。部品は材質ごとにひとつにまとめる
//   pal：配色。demon ＝ 魔王城（暗い赤紫の木に鉄の帯）、royal ＝ ニャハハ城（濃い樫の木に金の帯、目は青い宝石）
const HEAVY_DOOR_PAL = {
  demon: { wood: '#9a5a78', frame: '#5e3450', band: ['#4a4456', 0.45, 0.45], eye: '#ff8ad8' },
  royal: { wood: '#b07040', frame: '#6e4022', band: ['#d8a640', 0.55, 0.35], eye: '#6ad8ff' },
};
const HEAVY_DOOR_M = {};
function heavyDoorLeaf(w, h, s, glow, pal = 'demon') {
  const P = HEAVY_DOOR_PAL[pal] || HEAVY_DOOR_PAL.demon, M = HEAVY_DOOR_M[pal] || (HEAVY_DOOR_M[pal] = {
    wood: new THREE.MeshStandardMaterial({ color: P.wood, map: woodTex(), roughness: 0.7 }),
    frame: new THREE.MeshStandardMaterial({ color: P.frame, map: woodTex(), roughness: 0.75 }),
    iron: new THREE.MeshStandardMaterial({ color: P.band[0], metalness: P.band[1], roughness: P.band[2] }),
    gold: new THREE.MeshStandardMaterial({ color: '#f4c454', metalness: 0.4, roughness: 0.35, emissive: '#5a3a08', emissiveIntensity: 0.4 }),
  });
  glow = glow || P.eye;
  const parts = { wood: [], frame: [], iron: [], gold: [], eye: [] }, T = 0.34, cx = -s * w / 2;
  const put = (k, geo, x, y, z, rx = 0) => { if (rx) geo.rotateX(rx); geo.translate(x, y, z); const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); parts[k].push(g); };
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0);
  put('wood', B(w - 0.04, h, T), cx, h / 2, 0);
  put('gold', B(0.07, h, T + 0.04), -s * (w - 0.04), h / 2, 0);
  for (const f of [-1, 1]) {
    const zf = f * T / 2;
    // 浮き出た枠：両はしの縦の框と、上・中・下の横木（上下ふたつの鏡板に見える）
    for (const u of [0.1, w - 0.14]) put('frame', B(0.18, h, 0.06), -s * u, h / 2, zf + f * 0.03);
    for (const y of [0.1, h * 0.52, h - 0.1]) put('frame', B(w - 0.1, 0.18, 0.06), cx, y, zf + f * 0.03);
    // 鉄の帯（蝶番がわは広い板）と鋲
    for (const y of [h * 0.22, h * 0.8]) {
      put('iron', B(w - 0.2, 0.16, 0.05), cx, y, zf + f * 0.085);
      put('iron', B(0.42, 0.36, 0.05), -s * 0.26, y, zf + f * 0.085);
      for (let u = 0.2; u < w - 0.15; u += 0.32) put('iron', new THREE.SphereGeometry(0.04, 6, 4), -s * u, y, zf + f * 0.11);
    }
    // 鏡板の四すみの鋲
    for (const [y0, y1] of [[0.19, h * 0.52 - 0.09], [h * 0.52 + 0.09, h - 0.19]]) for (const y of [y0 + 0.12, y1 - 0.12]) for (const u of [0.32, w - 0.36]) put('iron', new THREE.SphereGeometry(0.05, 6, 4), -s * u, y, zf + f * 0.03);
    // 猫の顔の金具（耳と光る目）と、ノッカーの輪
    const kx = -s * (w - 0.5), ky = h * 0.46;
    put('gold', new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18), kx, ky, zf + f * 0.04, Math.PI / 2);
    for (const sd of [-1, 1]) { put('gold', new THREE.ConeGeometry(0.08, 0.16, 4), kx + sd * 0.12, ky + 0.2, zf + f * 0.04); put('eye', new THREE.SphereGeometry(0.035, 8, 6), kx + sd * 0.07, ky + 0.03, zf + f * 0.08); }
    put('gold', new THREE.TorusGeometry(0.2, 0.035, 8, 20), kx, ky - 0.24, zf + f * 0.1);
  }
  const g = new THREE.Group(), mats = { ...M, eye: glowMat(glow, 2.4) };
  for (const k of Object.keys(parts)) {
    if (!parts[k].length) continue;
    const m = new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(parts[k]), mats[k]);
    m.castShadow = k !== 'eye'; m.receiveShadow = true; g.add(m);
  }
  return g;
}

// 笑顔の塔の扉：サーカス小屋の扉。扉板は上が紅白のしま、下が道化の菱形の模様で、金の枠と取っ手。
//   合わせ目の金の顔は左右の扉に半分ずつで、閉じるとひとつの笑顔になる。まわりは電球の並ぶ柱と横木、上に紅白の扇（circusDoorFrame）
//   楽屋の階は、裏方の木の扉（backstageDoorLeaf・backstageDoorFrame）。材質はどちらも TOWER_DOOR_M
//   材質は区画をまたいで使い回す（戦闘の壁の切り取りで付く面は、戦闘のあとに戻る）
const TOWER_DOOR_M = {};
function towerDoorMats() {
  if (TOWER_DOOR_M.gold) return TOWER_DOOR_M;
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
  return Object.assign(TOWER_DOOR_M, {
    paint: std('#ffffff', { map: circusDoorTex() }),
    gold: std('#f4c454', { metalness: 0.45, roughness: 0.3, emissive: '#5a3a08', emissiveIntensity: 0.45 }),
    ink: std('#4a1838', { roughness: 0.6 }),
    red: std('#d0446e', { roughness: 0.5 }),
    cream: std('#fff0dc'),
    plank: std('#ffffff', { map: backstageDoorTex(), roughness: 0.75 }),
    wood: std('#c08a64', { map: woodTex(), roughness: 0.85 }),
    lamp: glowMat('#ffe2a8', 2),
    bulbA: glowMat('#fff0b0', 2.2), bulbB: glowMat('#fff0b0', 2.2),
  });
}
// 部品をまとめる前の形をそろえる（索引なし・uv あり）
function flatGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
// 扉板 1 枚：蝶番が原点で、-s 側へ w のびる（高さ h）。表と裏の両面に飾りをつける
function circusDoorLeaf(w, h, s) {
  const M = towerDoorMats(), parts = { paint: [], gold: [], ink: [] }, T = 0.2, cx = -s * w / 2, ex = -s * w;   // ex：合わせ目
  const put = (k, geo, x, y, z, rx = 0) => { if (rx) geo.rotateX(rx); geo.translate(x, y, z); parts[k].push(flatGeo(geo)); };
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0);
  put('paint', B(w, h, T), cx, h / 2, 0);
  for (const f of [-1, 1]) {
    const zf = f * T / 2;
    // 金の枠：両はしの框と、上・中・下の横木（上下ふたつの鏡板）
    for (const u of [0.07, w - 0.07]) put('gold', B(0.14, h, 0.05), -s * u, h / 2, zf + f * 0.025);
    for (const [y, t] of [[0.1, 0.2], [h * 0.53, 0.16], [h - 0.1, 0.16]]) put('gold', B(w - 0.1, t, 0.05), cx, y, zf + f * 0.025);
    // 取っ手：合わせ目の近くの金の握り
    const hx = ex + s * 0.3, hy = h * 0.4;
    put('gold', new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), hx, hy, zf + f * 0.13);
    for (const dy of [-0.28, 0.28]) put('gold', B(0.07, 0.07, 0.13), hx, hy + dy, zf + f * 0.07);
  }
  // 笑顔の金具：合わせ目を中心にした金の半円に、目と口を半分ずつ
  const r = Math.min(0.6, w * 0.32), cy = h * 0.76, D = T + 0.14, th0 = s > 0 ? 0 : Math.PI;
  put('gold', new THREE.CylinderGeometry(r, r, D, 20, 1, false, th0, Math.PI), ex, cy, 0, Math.PI / 2);
  put('gold', B(0.02, r * 2, D), ex + s * 0.01, cy, 0);   // 切り口をふさぐ（開いたとき、横から中が見えないように）
  for (const f of [-1, 1]) {
    const z = f * D / 2;
    put('ink', new THREE.SphereGeometry(r * 0.12, 10, 8).scale(1, 1.45, 0.45), ex + s * r * 0.36, cy + r * 0.2, z);
    // 口：下向きの弧の半分（s が正なら 270°〜340°、負なら 200°〜270°）
    put('ink', new THREE.TorusGeometry(r * 0.56, r * 0.07, 6, 10, Math.PI * 0.39).rotateZ(s > 0 ? -Math.PI / 2 : Math.PI * 1.11), ex, cy - r * 0.04, z);
    put('ink', new THREE.SphereGeometry(r * 0.08, 8, 6), ex + s * r * 0.53, cy - r * 0.19, z);   // 口のはしのえくぼ
  }
  const g = new THREE.Group();
  for (const k of Object.keys(parts)) {
    const m = new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(parts[k]), M[k]);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  return g;
}
// 扉のまわりの動かない飾り。区画の座標にして out（材質ごとの形の配列）へ足す（あとで区画の扉ぜんぶを、材質ごとにひとつにまとめる）
//   g：扉の置き場所（位置と向き）、w：扉の幅、thick：扉のマスの厚み、dh：扉板の高さ、room：扉の上から天井までの高さ
//   柱は、扉の横がその面から見える壁のときだけ立てる（通路のつきあたりの扉では、横の壁が奥へ向いているので立てない）
function doorFrameKit(out, g, w, thick, T) {
  g.updateMatrix();
  const mx = g.matrix, v = new THREE.Vector3();
  const put = (k, geo, x, y, z) => { geo.translate(x, y, z).applyMatrix4(mx); (out[k] || (out[k] = [])).push(flatGeo(geo)); };
  const solid = (x, z) => { v.set(x, 0, z).applyMatrix4(mx); const i = T.at(v.x, v.z); return i < 0 || T.kind[i] < TK.FLOOR; };
  // 面 f（扉の表 +1・裏 -1）から見える、扉の横の壁（-1 左・1 右）
  const sides = f => [-1, 1].filter(sx => solid(sx * (w / 2 + 0.6), f * (thick / 2 - 0.6)) && !solid(sx * (w / 2 + 0.6), f * (thick / 2 + 0.6)));
  return { put, sides, B: (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0) };
}
function circusDoorFrame(out, g, w, thick, dh, room, T) {
  const { put, sides } = doorFrameKit(out, g, w, thick, T);
  for (const f of [-1, 1]) circusFrameFace(put, f, f * thick / 2, w, dh, room, sides(f));
}
// サーカスの扉の飾りの片面：面 f（+1 は +Z、-1 は -Z を向く）を、壁の面 z = zf に貼る。w：扉の幅、sides：柱を立てる側（-1 左・1 右）
//   区画の出入口の門（FieldView.makeGate）でも使う。戻り値は扇の中心の高さと半径（扇がなければ null）
function circusFrameFace(put, f, zf, w, dh, room, sides) {
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0);
  let n = 0;
  const bulb = (x, y, z) => put(n++ % 2 ? 'bulbB' : 'bulbA', new THREE.SphereGeometry(0.075, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(f * Math.PI / 2), x, y, z);
  const BH = 0.34, PW = 0.38, zb = zf + f * 0.05;   // 横木の高さ、柱の幅
  // 柱：赤い板に金のふちと電球
  for (const sx of sides) {
    const px = sx * (w / 2 + PW / 2);
    put('red', B(PW, dh + BH, 0.1), px, (dh + BH) / 2, zb);
    for (const e of [-1, 1]) put('gold', B(0.05, dh + BH, 0.13), px + e * (PW / 2 - 0.025), (dh + BH) / 2, zf + f * 0.065);
    n = 0; for (let y = 0.4; y < dh - 0.1; y += 0.42) bulb(px, y, zf + f * 0.1);
  }
  // 横木：扉の上の赤い帯に、金のふちと電球
  const xl = -w / 2 - (sides.includes(-1) ? PW : 0), xr = w / 2 + (sides.includes(1) ? PW : 0), bw = xr - xl, bx = (xl + xr) / 2;
  put('red', B(bw, BH, 0.1), bx, dh + BH / 2, zb);
  for (const y of [dh + 0.025, dh + BH - 0.025]) put('gold', B(bw, 0.05, 0.13), bx, y, zf + f * 0.065);
  const nb = Math.max(2, Math.round(bw / 0.42)); n = 0;
  for (let i = 0; i < nb; i++) bulb(xl + (i + 0.5) * bw / nb, dh + BH / 2, zf + f * 0.1);
  // 扇：横木の上の半円。紅白の光の筋と金の芯、ふちに金の輪と電球
  const R = Math.min(w / 2 - 0.1, room - BH - 0.25), cy = dh + BH;
  if (R < 0.6) return null;
  const ray = (r, a0, a1) => new THREE.CircleGeometry(r, 3, a0, a1 - a0).rotateY(f > 0 ? 0 : Math.PI);
  for (let i = 0; i < 10; i++) put(i % 2 ? 'cream' : 'red', ray(R - 0.04, Math.PI * i / 10, Math.PI * (i + 1) / 10), 0, cy, zf + f * 0.03);
  put('gold', ray(R * 0.3, 0, Math.PI), 0, cy, zf + f * 0.04);
  put('gold', new THREE.TorusGeometry(R * 0.3, 0.04, 6, 12, Math.PI), 0, cy, zf + f * 0.04);
  put('gold', new THREE.TorusGeometry(R, 0.06, 6, 24, Math.PI), 0, cy, zf + f * 0.05);
  n = 0;
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; bulb(Math.cos(a) * (R - 0.16), cy + Math.sin(a) * (R - 0.16), zf + f * 0.04); }
  return { cy, R };
}
// 楽屋の扉板 1 枚：塗りのはげかけた板の扉に、真鍮の蹴り板・取っ手・名札入れ。star なら名札の上に金の星（楽屋の入口のしるし）
//   名札と鏡板のふちは、板の絵（backstageDoorTex）に描いてある。蝶番が原点で、-s 側へ w のびる（高さ h）
function backstageDoorLeaf(w, h, s, star) {
  const M = towerDoorMats(), parts = { plank: [], gold: [] }, T = 0.16, cx = -s * w / 2, ex = -s * w;
  const put = (k, geo, x, y, z) => { geo.translate(x, y, z); parts[k].push(flatGeo(geo)); };
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0);
  put('plank', B(w, h, T), cx, h / 2, 0);
  const star5 = new THREE.Shape(), R = Math.min(0.36, w * 0.19);
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R; star5[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  for (const f of [-1, 1]) {
    const zf = f * T / 2;
    put('gold', B(w - 0.12, 0.3, 0.02), cx, 0.18, zf + f * 0.01);                          // 蹴り板
    put('gold', new THREE.SphereGeometry(0.075, 10, 8), ex + s * 0.24, h * 0.42, zf + f * 0.1);   // 取っ手
    put('gold', new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8).rotateX(Math.PI / 2), ex + s * 0.24, h * 0.42, zf + f * 0.04);
    // 名札入れ：名札（絵）のまわりの真鍮のふち
    const ny = h * 0.565, nw = w * 0.31, nh = h * 0.055;
    for (const e of [-1, 1]) { put('gold', B(nw + 0.06, 0.03, 0.025), cx, ny + e * (nh / 2 + 0.015), zf + f * 0.012); put('gold', B(0.03, nh, 0.025), cx + e * (nw / 2 + 0.015), ny, zf + f * 0.012); }
    if (star) put('gold', new THREE.ExtrudeGeometry(star5, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }).rotateY(f > 0 ? 0 : Math.PI), cx, h * 0.73, zf + f * 0.005);
  }
  // 蝶番
  for (const y of [0.5, h - 0.5]) put('gold', B(0.08, 0.3, T + 0.04), -s * 0.04, y, 0);
  const g = new THREE.Group();
  for (const k of Object.keys(parts)) {
    const m = new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(parts[k]), M[k]);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  return g;
}
// 楽屋の扉のまわり：木の額縁と、扉の上の網をかぶせた小さな灯り（まとめ方は circusDoorFrame と同じ）
function backstageDoorFrame(out, g, w, thick, dh, room, T) {
  const { put, sides: sidesOf, B } = doorFrameKit(out, g, w, thick, T), FW = 0.26;
  for (const f of [-1, 1]) {
    const zf = f * thick / 2, sides = sidesOf(f);
    for (const sx of sides) put('wood', B(FW, dh + FW, 0.08), sx * (w / 2 + FW / 2), (dh + FW) / 2, zf + f * 0.04);
    const xl = -w / 2 - (sides.includes(-1) ? FW : 0), xr = w / 2 + (sides.includes(1) ? FW : 0);
    put('wood', B(xr - xl, FW, 0.08), (xl + xr) / 2, dh + FW / 2, zf + f * 0.04);
    put('wood', B(xr - xl + 0.12, 0.08, 0.16), (xl + xr) / 2, dh + FW + 0.04, zf + f * 0.08);   // 額縁の上の笠木
    if (room < FW + 1) continue;
    const ly = dh + FW + 0.62;
    put('gold', B(0.24, 0.34, 0.04), 0, ly, zf + f * 0.02);
    put('lamp', new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(f * Math.PI / 2), 0, ly, zf + f * 0.04);
    // 網：灯りの丸みにかぶせた、十文字の金の針金
    for (const a of [0, Math.PI / 2]) { const t = new THREE.TorusGeometry(0.13, 0.012, 4, 12, Math.PI).rotateX(Math.PI / 2).rotateZ(a); if (f < 0) t.rotateY(Math.PI); put('gold', t, 0, ly, zf + f * 0.04); }
  }
}
// 古代遺跡の扉：砂色の一枚石の扉板に、浮き彫りの枠と青銅の帯。鏡板には光る線で彫った世界樹（幹は合わせ目、枝と根は左右へ、梢の弧）。
//   閉じると左右の彫りがそろって一本の樹になる。まわりは猫の耳の柱頭をのせた石の柱と、光る宝石のかなめ石のまぐさ（ruinFrameFace）
//   封印の扉（ZoneKit.sealDoor）と同じ一族の、ふだんの扉。封印の間（ruins_seal）の口は、両側とも封印の扉
const RUIN_DOOR_M = {};
function ruinDoorMats() {
  if (RUIN_DOOR_M.slab) return RUIN_DOOR_M;
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.02, ...o });
  return Object.assign(RUIN_DOOR_M, {
    // 暗い迷宮でも黒くつぶれないよう、石はほんのり明るくしておく（封印の扉と同じ）
    slab: std('#ffffff', { map: ruinSlabTex(), emissive: '#5a5442', emissiveIntensity: 0.55 }),
    panel: std('#9a927a', { map: ruinSlabTex(), emissive: '#3a3a30', emissiveIntensity: 0.5 }),
    stone: std('#e4dcc0', { map: ruinSlabTex(), emissive: '#5a5442', emissiveIntensity: 0.55 }),
    bronze: std('#5e8a76', { metalness: 0.45, roughness: 0.55 }),
    moss: std('#5e7a3e', { roughness: 1, flatShading: true }),
    rune: glowMat('#8affe0', 1.4),
  });
}
// 扉板 1 枚：蝶番が原点で、-s 側へ w のびる（高さ h）。表と裏の両面に彫る
function ruinDoorLeaf(w, h, s) {
  const M = ruinDoorMats(), parts = { slab: [], panel: [], stone: [], bronze: [], rune: [] }, T = 0.34, cx = -s * w / 2, ex = -s * w;   // ex：合わせ目
  const put = (k, geo, x, y, z) => { geo.translate(x, y, z); parts[k].push(flatGeo(geo)); };
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0);
  put('slab', B(w, h, T), cx, h / 2, 0);
  const k = Math.min(w, h * 0.42, 2.2);   // 樹の大きさ
  for (const f of [-1, 1]) {
    const zf = f * T / 2;
    // 浮き彫りの枠と、くぼんだ鏡板（暗い石）
    for (const u of [0.11, w - 0.11]) put('stone', B(0.22, h, 0.06), -s * u, h / 2, zf + f * 0.03);
    for (const [y, t] of [[0.14, 0.28], [h - 0.14, 0.28]]) put('stone', B(w - 0.1, t, 0.06), cx, y, zf + f * 0.03);
    put('panel', B(w - 0.44, h - 0.56, 0.02), cx, h / 2, zf + f * 0.01);
    // 青銅の帯と鋲
    for (const y of [0.62, h - 0.62]) {
      put('bronze', B(w - 0.06, 0.18, 0.05), cx, y, zf + f * 0.045);
      for (let u = 0.25; u < w - 0.15; u += 0.36) put('bronze', new THREE.SphereGeometry(0.045, 6, 4), -s * u, y, zf + f * 0.075);
    }
    // 光る世界樹：幹（合わせ目に半分）、枝、根、梢の弧と実
    const zr = zf + f * 0.026, bar = (len, x0, y0, a) => put('rune', B(len, 0.055, 0.012).rotateZ(s * a), ex + s * Math.cos(a) * len / 2 + s * x0, y0 + Math.sin(a) * len / 2, zr);
    const y0 = h * 0.24, y1 = h * 0.6;
    put('rune', B(0.05, y1 - y0, 0.012), ex + s * 0.025, (y0 + y1) / 2, zr);
    for (const [y, L, a] of [[0.4, 0.5, 0.55], [0.48, 0.42, 0.75], [0.55, 0.3, 0.95]]) bar(L * k, 0, h * y, a);
    for (const [L, a] of [[0.36, -0.5], [0.24, -1.0]]) bar(L * k, 0, y0, a);
    const side = s * f > 0, R = 0.48 * k;
    put('rune', new THREE.RingGeometry(R - 0.03, R + 0.03, 10, 1, side ? 0 : Math.PI / 2, Math.PI / 2).rotateY(f > 0 ? 0 : Math.PI), ex, y1 - 0.05, zr);
    for (const [a, r] of [[0.35, 0.8], [0.9, 0.62], [1.25, 0.9]]) put('rune', new THREE.CircleGeometry(0.06, 8).rotateY(f > 0 ? 0 : Math.PI), ex + s * Math.cos(a) * R * r, y1 - 0.05 + Math.sin(a) * R * r, zr + f * 0.008);
  }
  const g = new THREE.Group();
  for (const key of Object.keys(parts)) {
    const m = new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(parts[key]), M[key]);
    m.castShadow = key !== 'rune'; m.receiveShadow = true; g.add(m);
  }
  return g;
}
function ruinDoorFrame(out, g, w, thick, dh, room, T) {
  const { put, sides } = doorFrameKit(out, g, w, thick, T);
  for (const f of [-1, 1]) ruinFrameFace(put, f, f * thick / 2, w, dh, room, sides(f));
}
// 遺跡の扉の飾りの片面（引数は circusFrameFace と同じ）：猫の耳の柱頭の石の柱（光るルーン）、まぐさとかなめ石（光る宝石）、苔
function ruinFrameFace(put, f, zf, w, dh, room, sides) {
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0), PW = 0.5, LH = 0.46;
  let seed = Math.round((w * 7 + dh * 13 + zf * 31) * 100) | 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0x10000;
  const moss = (x, y, r) => put('moss', new THREE.IcosahedronGeometry(r, 0).scale(1.3, 0.45, 0.9), x, y, zf + f * (0.12 + rnd() * 0.08));
  for (const sx of sides) {
    const px = sx * (w / 2 + PW / 2);
    put('stone', B(PW + 0.16, 0.32, 0.26), px, 0.16, zf + f * 0.13);                // 台座
    put('stone', B(PW, dh, 0.16), px, dh / 2, zf + f * 0.08);                       // 柱
    put('stone', B(PW + 0.16, 0.28, 0.26), px, dh + 0.14, zf + f * 0.13);           // 柱頭
    for (const e of [-1, 1]) put('stone', new THREE.ConeGeometry(0.11, 0.3, 4).rotateY(Math.PI / 4).rotateZ(-e * 0.15), px + e * 0.15, dh + 0.43, zf + f * 0.13);   // 猫の耳
    for (const y of [0.32, 0.5, 0.68]) put('rune', B(0.06, 0.34, 0.012), px, dh * y, zf + f * 0.166);
    moss(px + sx * 0.2, 0.34, 0.16);
  }
  // まぐさ（扉の上の横石）と、光るルーンの線
  put('stone', B(w + 0.1, LH, 0.2), 0, dh + LH / 2, zf + f * 0.1);
  for (const sx of [-1, 1]) put('rune', B(Math.max(0.1, w / 2 - 0.75), 0.04, 0.012), sx * (w / 4 + 0.2), dh + LH / 2, zf + f * 0.206);
  // かなめ石と、光る宝石
  if (room > LH + 0.5) {
    put('stone', B(0.62, 0.78, 0.3), 0, dh + 0.39, zf + f * 0.15);
    put('rune', new THREE.OctahedronGeometry(0.13, 0).scale(1, 1.4, 0.7), 0, dh + 0.42, zf + f * 0.31);
  }
  for (let i = 0; i < 4; i++) moss((rnd() * 2 - 1) * (w / 2), dh + LH + 0.02, 0.14 + rnd() * 0.1);
}
// まとめた飾りを、材質ごとに 1 メッシュにして置く（M：材質。ふだんは塔の扉）。電球は A と B が、かわりばんこにまたたく
function placeDoorFrames(out, scene, M = towerDoorMats()) {
  const hi = hdr('#fff0b0', 2.4), lo = hdr('#ffa868', 0.7);
  for (const k of Object.keys(out)) {
    if (!out[k].length) continue;
    const m = new THREE.Mesh(THREEX.BufferGeometryUtils.mergeGeometries(out[k]), M[k]);
    m.receiveShadow = !k.startsWith('bulb') && k !== 'rune'; scene.add(m);
    if (k === 'bulbA') m.onBeforeRender = () => { const on = (performance.now() / 420 | 0) % 2; M.bulbA.color.copy(on ? hi : lo); M.bulbB.color.copy(on ? lo : hi); };
  }
}

class GeoAcc {
  constructor(uvScale = 4) { this.p = []; this.n = []; this.u = []; this.ix = []; this.s = uvScale; }
  // 表から見て反時計回りの4点
  quad(a, b, c, d, uv) {
    const i0 = this.p.length / 3;
    // 法線は対角線どうしから求める（片側の高さが 0 の壁など、三角形の片方がつぶれていても向きが出る）
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    // 面積のない面は作らない（長さ 0 の法線は、iPhone の GPU で光の計算が NaN になり、光のにじみで画面全体に広がる）
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    if (this.share && !uv) return this.sharedQuad(a, b, c, d, nx, ny, nz);
    for (const q of [a, b, c, d]) {
      this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz);
      if (!uv) {
        if (Math.abs(ny) > 0.5) this.u.push(q[0] / this.s, -q[2] / this.s);
        else if (Math.abs(nx) > Math.abs(nz)) this.u.push(-q[2] * Math.sign(nx) / this.s, q[1] / this.s);
        else this.u.push(q[0] * Math.sign(nz) / this.s, q[1] / this.s);
      }
    }
    if (uv) for (const t of uv) this.u.push(t[0], t[1]);
    this.ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  // 頂点を共有する面（share を Map にした束。彫る岩山の岩肌と上面）：同じ位置・同じ向きの種類（上・下・±x・±z。絵の貼り方が同じ）の頂点は一つにする。
  //   面ごとに 4 頂点を持つと、同じ位置の頂点が 4 倍ほどになり、頂点を動かす計算や区切りが重かった。法線は最初の面のもの（材質は flatShading）
  sharedQuad(a, b, c, d, nx, ny, nz) {
    const cls = Math.abs(ny) > 0.5 ? (ny > 0 ? 0 : 5) : Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 1 : 2) : (nz > 0 ? 3 : 4);
    const ia = this.vid(a, cls, nx, ny, nz), ib = this.vid(b, cls, nx, ny, nz), ic = this.vid(c, cls, nx, ny, nz), id = this.vid(d, cls, nx, ny, nz);
    this.ix.push(ia, ib, ic, ia, ic, id);
  }
  // 頂点の番号：頂点は 0.5m の格子の上にあるので、格子の柱（小さな整数）ごとに、[高さと向きの種類, 番号] の短い一覧から探す
  //   （位置をまるごと一つの大きな数のキーにすると、Map が遅かった）
  vid(q, cls, nx, ny, nz) {
    const col = (Math.round(q[0] * 2) + 2048) * 4096 + Math.round(q[2] * 2) + 2048, yk = Math.round(q[1] * 64) * 8 + cls;
    let L = this.share.get(col);
    if (!L) { L = []; this.share.set(col, L); }
    for (let k = 0; k < L.length; k += 2) if (L[k] === yk) return L[k + 1];
    const i = this.p.length / 3; L.push(yk, i);
    this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz);
    if (cls === 0 || cls === 5) this.u.push(q[0] / this.s, -q[2] / this.s);
    else if (cls < 3) this.u.push(-q[2] * Math.sign(nx) / this.s, q[1] / this.s);
    else this.u.push(q[0] * Math.sign(nz) / this.s, q[1] / this.s);
    return i;
  }
  // 軸平行の箱。skip = 省く面（'b' 底, 't' 上, 'n' 's' 'e' 'w'）
  box(x0, y0, z0, x1, y1, z1, skip = 'b') {
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  }
  // 法線 (nx, nz) を向く縦の面。中心 (x, z)、幅 w、高さ y0〜y1（左右で高さが違う場合は ya, yb で指定）
  wall(x, z, nx, nz, w, y0, y1, off = 0, ya, yb) {
    const rx = nz, rz = -nx, hx = rx * w / 2, hz = rz * w / 2, ox = x + nx * off, oz = z + nz * off;
    const [a0, a1] = ya || [y0, y1], [b0, b1] = yb || [y0, y1];
    this.quad([ox - hx, a0, oz - hz], [ox + hx, b0, oz + hz], [ox + hx, b1, oz + hz], [ox - hx, a1, oz - hz]);
  }
  // 壁から法線方向に厚み depth だけ張り出す板（正面・上・下・両端）
  slab(x, z, nx, nz, w, y0, y1, depth, off = 0) {
    const rx = nz, rz = -nx, hx = rx * w / 2, hz = rz * w / 2;
    const bx = x + nx * off, bz = z + nz * off, fx = bx + nx * depth, fz = bz + nz * depth;
    this.quad([fx - hx, y0, fz - hz], [fx + hx, y0, fz + hz], [fx + hx, y1, fz + hz], [fx - hx, y1, fz - hz]);
    this.quad([fx - hx, y1, fz - hz], [fx + hx, y1, fz + hz], [bx + hx, y1, bz + hz], [bx - hx, y1, bz - hz]);
    this.quad([bx - hx, y0, bz - hz], [bx + hx, y0, bz + hz], [fx + hx, y0, fz + hz], [fx - hx, y0, fz - hz]);
    this.quad([bx - hx, y0, bz - hz], [fx - hx, y0, fz - hz], [fx - hx, y1, fz - hz], [bx - hx, y1, bz - hz]);
    this.quad([fx + hx, y0, fz + hz], [bx + hx, y0, bz + hz], [bx + hx, y1, bz + hz], [fx + hx, y1, fz + hz]);
  }
  // tile m 四方ごとに分けた形（面のまん中の位置で分ける）。大きな形を一つにすると、画面の外の分まで描き、
  //   光線の当たり（会話シーンのカメラ選び StageView.sceneryBlocks）も全部の三角形を調べることになる
  meshes(mat, o = {}, tile = 24) {
    const p = this.p, n = this.n, u = this.u, c = this.c, ix = this.ix, nq = ix.length / 6, nv = p.length / 3, keyOf = new Map(), bin = new Int32Array(nq), quads = [];
    for (let q = 0; q < nq; q++) {   // 面ごとの区切り（面の 1 番目と 3 番目の頂点は向かい合う角）
      const v0 = ix[q * 6], v2 = ix[q * 6 + 2], k = Math.floor((p[v0 * 3] + p[v2 * 3]) / 2 / tile) * 4096 + Math.floor((p[v0 * 3 + 2] + p[v2 * 3 + 2]) / 2 / tile);
      let b = keyOf.get(k); if (b === undefined) { b = quads.length; keyOf.set(k, b); quads.push([]); }
      quads[b].push(q);
    }
    // 区切りごとに、使う頂点だけを番号をつけなおして、型つき配列へじかに書く
    const stamp = new Int32Array(nv).fill(-1), remap = new Int32Array(nv);
    return quads.map((qs, t) => {
      const used = [];
      for (const q of qs) for (let e = 0; e < 6; e++) { const v = ix[q * 6 + e]; if (stamp[v] !== t) { stamp[v] = t; remap[v] = used.length; used.push(v); } }
      const m = used.length, P = new Float32Array(m * 3), N = new Float32Array(m * 3), U = new Float32Array(m * 2), C = c ? new Float32Array(m * 3) : null, I = new Uint32Array(qs.length * 6);
      used.forEach((v, w) => { for (let k = 0; k < 3; k++) { P[w * 3 + k] = p[v * 3 + k]; N[w * 3 + k] = n[v * 3 + k]; if (C) C[w * 3 + k] = c[v * 3 + k]; } U[w * 2] = u[v * 2]; U[w * 2 + 1] = u[v * 2 + 1]; });
      qs.forEach((q, j) => { for (let e = 0; e < 6; e++) I[j * 6 + e] = remap[ix[q * 6 + e]]; });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = o.receive !== false; mesh.castShadow = !!o.cast;
      return mesh;
    });
  }
  mesh(mat, o = {}) {
    if (!this.ix.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = o.receive !== false; m.castShadow = !!o.cast;
    return m;
  }
}

// ============================================================
//  建物の見た目（区画のスタイルごとの色）
// ============================================================
// roof：天井があるか（false は屋外）。skyline：屋外の壁の上端の起伏。rail：手すり。door：扉の開き方。lift：昇降機の作り
const ARCH_STYLES = {
  station: { roof: true, wall: '#d6dae8', wall2: '#aeb4c8', trim: '#262b48', cliff: '#6a7294', ceil: '#23283e', step: '#7a8198', glass: '#9fdcff', light: '#eaf4ff', rail: 'glass', door: 'slide', lift: 'tech', exit: 'bulkhead' },
  // 雪の町：石と漆喰の建物が並ぶ（窓に灯り）、屋根の上に雪
  town: { roof: false, skyline: 'town', wallH: 8, wall: '#e2d8cc', wall2: '#cfc4b6', trim: '#5c5660', cliff: '#9aa0ae', step: '#aab0bc', glass: '#bfe8ff', glow: '#ffd27a', rail: 'iron', door: 'swing', lift: 'cage', exit: 'gate' },
  // 雪原の崖：ごつごつした岩肌に雪が積もる
  cliff: { roof: false, skyline: 'rock', wallH: 6, rock: '#7c8498', trim: '#5c5660', cliff: '#8a90a2', step: '#a4aab6', glass: '#bfe8ff', glow: '#9fd8ff', rail: 'wood', door: 'swing', lift: 'cage', exit: 'gate' },
  // 坑道：岩の天井と坑木、ランタンの灯り
  mine: { roof: true, wallH: 7, rock: '#8a8290', trim: '#5a3a22', cliff: '#8a8290', ceil: '#4a444c', step: '#6a4a30', glass: '#bfe8ff', glow: '#ffb04a', rail: 'wood', door: 'swing', lift: 'cage', exit: 'tunnel' },
  // 氷晶の宮殿：大理石と氷、青く光る縁取り
  palace: { roof: true, wallH: 9, wall: '#dfe8f4', wall2: '#c4d2e4', trim: '#6c84a8', cliff: '#b4c4d8', ceil: '#c8d6e8', step: '#d8e2ee', glass: '#bfeaff', glow: '#9fd8ff', light: '#dff4ff', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // 宮殿の庭：大理石の壁に囲まれた、空の見える庭
  // 城塞：窓のない切り石の城壁（上端に狭間）
  fort: { look: 'town', facade: 'stone', roof: false, wallH: 11, wall: '#c4c8d2', wall2: '#a4aab8', trim: '#5c5660', cliff: '#9aa0ae', step: '#aab0bc', glass: '#bfe8ff', glow: '#ffd27a', rail: 'iron', door: 'swing', lift: 'cage', exit: 'gate' },
  // にゃんこファンタジー：笑顔の塔（ピンクの大理石と金の灯り）・黒影洞窟（紫の水晶）・魔王城（暗い紫の石）
  tower: { look: 'palace', roof: true, wallH: 7, wall: '#f6d6e8', wall2: '#eab8d6', trim: '#8a4a7a', cliff: '#e8c0da', ceil: '#6a3a6a', step: '#f4d8e6', glass: '#ffd8f0', glow: '#ffd27a', light: '#fff0f8', rail: 'ice', door: 'circus', lift: 'cage', exit: 'gate' },
  //   cavern：岩の壁・床・丸天井・水面を js/cave.js（buildCavern）で作る。坑木・手すり・四角い灯りは置かない（ふちの岩・水晶は ZoneKit の caveDressing）
  cave: { look: 'mine', roof: true, cavern: true, wallH: 7, rock: '#6a5a7e', trim: '#3a2a4a', cliff: '#6a5a7e', ceil: '#3a3048', step: '#a294c0', glass: '#bfe8ff', glow: '#a07bff', light: '#b89aff', rail: 'none', door: 'swing', lift: 'cage', exit: 'tunnel' },
  //   gothic：切り石の壁・色ガラスの窓・梁の天井・市松の床を js/castle.js で作る
  castle: { look: 'palace', gothic: true, heavy: true, roof: true, wallH: 9, wall: '#6a5a80', wall2: '#54466a', trim: '#2a1a3a', cliff: '#5a4a70', ceil: '#2e2240', step: '#7a6a90', glass: '#d8b0ff', glow: '#ff8ad8', light: '#ffd8f8', rail: 'stone', door: 'swing', lift: 'cage', exit: 'gate' },
  court: { look: 'palace', roof: false, skyline: 'town', wallH: 10, wall: '#dfe8f4', wall2: '#c4d2e4', trim: '#6c84a8', cliff: '#b4c4d8', step: '#d8e2ee', glass: '#bfeaff', glow: '#9fd8ff', light: '#dff4ff', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // にゃんこファンタジーの野外：木立（# は木の茂る地面。ZoneKit の flora で木を植える）と、岩の崖（# は切り立った岩）
  // outdoor：flora ＝ 木立、cliff ＝ 岩の崖。cap ＝ 崖の上端の草の色、path ＝ 土の道の色、exit: arch ＝ 木のアーチの門
  woods: { look: 'cliff', outdoor: 'flora', roof: false, canopy: 3.2, rock: '#8a7458', cap: '#6aa048', path: '#c2a070', trim: '#5a3a22', step: '#b0a288', glass: '#bfe8ff', glow: '#ffd27a', rail: 'wood', door: 'swing', lift: 'cage', exit: 'arch' },
  // 古代遺跡の外（外庭・石畳の丘）：形は木立と同じ。masonry：石畳・切り石の擁壁・遺跡の部品を js/ruins.js で作る
  ruinwoods: { look: 'cliff', outdoor: 'flora', masonry: true, roof: false, canopy: 3.2, rock: '#8a7458', cap: '#6aa048', path: '#c2a070', trim: '#5a3a22', step: '#b0a288', glass: '#bfe8ff', glow: '#ffd27a', rail: 'wood', door: 'swing', lift: 'cage', exit: 'arch' },
  // capFloor：崖のてっぺんを、歩ける地面と同じ床の模様に（単色の緑だと、地面のそばで浮いて見える）。崖のふちの緑の縁（snowLip）もつけない
  crag: { look: 'cliff', outdoor: 'cliff', roof: false, skyline: 'rock', wallH: 5, rock: '#8a8478', cap: '#7aa858', capFloor: true, path: '#b89a70', trim: '#5a3a22', step: '#aaa294', glass: '#bfe8ff', glow: '#ffd27a', rail: 'wood', door: 'swing', lift: 'cage', exit: 'arch' },
  // 地層の岩山（ごろごろ切り通し）：明るい砂岩の地層の岩肌（strata）。崖の面を岩の中へでこぼこにへこませ、角を丸める（carve：へこみの最大 m。carveStep・carveRow：面を横・縦に割る間隔 m。細かいほど重い）。崖の上は草
  canyon: { look: 'cliff', outdoor: 'cliff', roof: false, skyline: 'rock', wallH: 5, rock: '#ffffff', strata: true, carve: 1.3, carveRow: 2, carveStep: 1, zmat: { rock: '#c49c78', rockDark: '#8a6648' }, cap: '#7aa858', capFloor: true, path: '#a8865e', trim: '#5a3a22', step: '#e0c49c', glass: '#bfe8ff', glow: '#ffd27a', rail: 'wood', door: 'swing', lift: 'cage', exit: 'arch' },
  // 世界の果て：奈落に浮かぶ石の道（手すりなし）。# は浮かぶ岩
  // 魔王領：紫の岩の崖に、暗い紫の苔
  demoncrag: { look: 'cliff', outdoor: 'cliff', roof: false, skyline: 'rock', wallH: 5, rock: '#5e5072', cap: '#4a3a5e', path: '#8a7090', trim: '#2a1a3a', step: '#7a6a90', glass: '#d8b0ff', glow: '#ff8ad8', rail: 'iron', door: 'swing', lift: 'cage', exit: 'arch' },
  //   noGround：地図の外の地面（環境の床）を出さない。下は霧の海（ZONE_BUILD.worldEnd）
  abyss: { look: 'cliff', outdoor: 'cliff', roof: false, skyline: 'rock', wallH: 3, noGround: true, rock: '#9a84bc', cap: '#4a3a5a', capFloor: true, path: '#8a7ab0', trim: '#2a1a3a', step: '#5a4a6a', glass: '#bfe8ff', glow: '#b8a8ff', rail: 'none', door: 'swing', lift: 'cage', exit: 'arch' },
  // ねこ神の夢：お菓子の木立
  sweets: { look: 'cliff', outdoor: 'flora', roof: false, canopy: 3, rock: '#e8b8d8', cap: '#ffd8e8', path: '#fff0c8', trim: '#c88ab8', step: '#ffe8f0', glass: '#bfe8ff', glow: '#ff9ad8', rail: 'wood', door: 'swing', lift: 'cage', exit: 'arch' },
  // ニャハハ王国の城下町：# は建物の敷地（outdoor: lots。ZoneKit の townBlocks で家を建てる）。石畳と石の擁壁、鉄の手すり
  kingdom: { look: 'town', outdoor: 'lots', roof: false, canopy: 7, rock: '#9a948a', cap: '#d8cfc0', cliff: '#b8b0a4', trim: '#5a4a42', step: '#c8c0b2', glass: '#bfe8ff', glow: '#ffd27a', rail: 'iron', door: 'swing', lift: 'cage', exit: 'gate' },
  // ニャハハ城：空の見える前庭を、白い大理石の城壁（金の縁取り、窓に灯り）が囲む
  nyacastle: { look: 'palace', heavy: 'royal', roof: false, skyline: 'town', wallH: 11, wall: '#f4ece0', wall2: '#e2d4c0', trim: '#8a6a3a', cliff: '#e8dccb', cap: '#e8c878', step: '#efe6d8', glass: '#ffe8c0', glow: '#ffd27a', light: '#fff4dc', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // 魔王城の中庭：空の見える庭を、紫の石の城壁（桃色の灯り）が囲む
  demoncourt: { look: 'palace', gothic: true, heavy: true, roof: false, skyline: 'town', wallH: 12, wall: '#6a5a80', wall2: '#54466a', trim: '#2a1a3a', cliff: '#5a4a70', cap: '#8a6aa8', step: '#7a6a90', glass: '#d8b0ff', glow: '#ff8ad8', light: '#ffd8f8', rail: 'stone', door: 'swing', lift: 'cage', exit: 'gate' },
  // ニャハハ城の中：クリーム色の大理石、金の縁取りと灯り、格天井
  nyapalace: { look: 'palace', heavy: 'royal', roof: true, wallH: 8, wall: '#f6eee2', wall2: '#e6d6c0', trim: '#8a6a3a', cliff: '#eadfce', ceil: '#f2e6d4', step: '#efe6d8', glass: '#ffe8c0', glow: '#ffd27a', light: '#fff4dc', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // ニャハハ城・王家の書庫：くるみ色の板張りの壁、金の縁取り、夜空の色の天井
  nyaarchive: { look: 'palace', heavy: 'royal', roof: true, wallH: 8, wall: '#8a684e', wall2: '#6a4c38', trim: '#3a2618', cliff: '#7a5a44', ceil: '#2e2440', step: '#9a7a5e', glass: '#ffe8c0', glow: '#ffd27a', light: '#ffe8c8', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // 古代遺跡の中（壁画の大広間・崩れた迷宮・封印の間）：苔むした古い石の壁（天井あり、青緑に光る縁取り）
  ruin: { look: 'palace', masonry: true, roof: true, wallH: 8, wall: '#c8c0a4', wall2: '#a8a088', trim: '#5a5a48', cliff: '#b0aa90', ceil: '#6a6a58', step: '#b8b098', glass: '#bfffe8', glow: '#8affe0', light: '#e8fff4', rail: 'ice', door: 'ruin', lift: 'cage', exit: 'gate' },
  // ねこ神の夢・うとうとの庭：お菓子の木立と、ケーキの段（cake：段の側面はスポンジとクリームの層で、なめらか。柵は立てない）
  dreamgarden: { look: 'cliff', outdoor: 'flora', roof: false, canopy: 3, cake: true, rock: '#e8b8d8', cap: '#ffd8e8', path: '#fff0c8', trim: '#c88ab8', cliff: '#ffffff', step: '#ffe8f0', glass: '#bfe8ff', glow: '#ff9ad8', rail: 'none', door: 'swing', lift: 'cage', exit: 'arch' },
  // ねこ神の夢・へんてこ回廊とねこ神の寝所：うす紫の壁と、夜空の色の天井（ゆめかわいい宮殿）
  dreamhall: { look: 'palace', roof: true, wallH: 8, wall: '#efe4ff', wall2: '#d8c8f4', trim: '#8a6ab8', cliff: '#e0d4f8', ceil: '#3a2a62', step: '#ece2fc', glass: '#ffe0f8', glow: '#ffb8ec', light: '#fff0fc', rail: 'ice', door: 'swing', lift: 'cage', exit: 'gate' },
  // 樹の地下・黒影洞窟の奥：根と土の洞窟
  roots: { look: 'mine', roof: true, wallH: 7, rock: '#5a4a38', trim: '#4a3420', cliff: '#5a4a38', ceil: '#2a2218', step: '#6a5238', glass: '#bfe8ff', glow: '#b8ff8a', light: '#d8ffc8', rail: 'wood', door: 'swing', lift: 'cage', exit: 'tunnel', water: '#4ac88a', waterGlow: '#2a9a5a', waterBed: '#10241a' },
};

// 壁パネルのテクスチャ（4m 四方）
function panelTex(style) {
  const k = 'panel' + style; if (TexCache[k]) return TexCache[k];
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#f4f5fa'); gr.addColorStop(1, '#e2e5ee');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,100,130'},${Math.random() * 0.05})`; g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 10, 1 + Math.random() * 2); }
  g.strokeStyle = 'rgba(70,80,110,.55)'; g.lineWidth = 3;
  for (const x of [2, 256]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  for (const y of [2, 150, 362]) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.strokeStyle = 'rgba(70,80,110,.25)'; g.lineWidth = 2;
  for (const [x, y, w, h] of [[40, 190, 170, 120], [300, 40, 170, 80], [296, 400, 60, 90]]) { g.strokeRect(x, y, w, h); }
  g.fillStyle = 'rgba(60,70,100,.35)';
  for (let i = 0; i < 6; i++) g.fillRect(300, 410 + i * 12, 50, 5);   // 通気口
  for (const [x, y] of [[14, 14], [242, 14], [270, 14], [498, 14], [14, 164], [242, 164], [270, 374], [498, 374]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return (TexCache[k] = t);
}
// 天井のテクスチャ（格子）
function ceilTex() {
  if (TexCache.ceil) return TexCache.ceil;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#9aa0b8'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(20,24,40,.7)'; g.lineWidth = 4;
  for (const v of [2, 128]) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.stroke(); g.beginPath(); g.moveTo(0, v); g.lineTo(S, v); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (TexCache.ceil = t);
}
// モニターの画面（グラフ・見取り図・棒グラフ）
function screenTex(kind = 0, col = '#56c8ff') {
  const k = 'scr' + kind + col; if (TexCache[k]) return TexCache[k];
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  g.fillStyle = '#050c1c'; g.fillRect(0, 0, 512, 288);
  g.strokeStyle = col; g.globalAlpha = 0.18; g.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 288); g.stroke(); }
  for (let y = 0; y < 288; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.globalAlpha = 0.9; g.lineWidth = 3; g.fillStyle = col;
  switch (kind % 3) {
    case 0: for (let k2 = 0; k2 < 2; k2++) { g.globalAlpha = k2 ? 0.45 : 0.9; g.beginPath(); for (let x = 0; x <= 512; x += 12) { const y = 170 - Math.sin(x * 0.018 + kind + k2 * 2) * 50 - Math.sin(x * 0.07) * 14; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } break;
    case 1: for (const r of [40, 78, 116]) { g.beginPath(); g.arc(300, 150, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + kind; g.beginPath(); g.moveTo(300, 150); g.lineTo(300 + Math.cos(a) * 126, 150 + Math.sin(a) * 126); g.stroke(); }
      g.beginPath(); g.arc(300 + Math.cos(kind) * 78, 150 + Math.sin(kind) * 78, 10, 0, 7); g.fillStyle = '#ff6a7a'; g.fill(); g.fillStyle = col; break;
    default: for (let i = 0; i < 10; i++) { const h = 40 + Math.abs(Math.sin(i * 1.7 + kind)) * 150; g.globalAlpha = 0.75; g.fillRect(150 + i * 34, 260 - h, 22, h); }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 7; i++) g.fillRect(18, 18 + i * 16, 40 + ((i * 37 + kind * 13) % 80), 6);
  g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(3, 3, 506, 282);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache[k] = t);
}
// 深淵の底でうごめくエネルギー（加算合成で重ねる）
function abyssTex() {
  if (TexCache.abyss) return TexCache.abyss;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 40;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(255,${120 + Math.random() * 80 | 0},${150 + Math.random() * 60 | 0},${0.12 + Math.random() * 0.25})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  g.strokeStyle = 'rgba(255,200,220,.55)'; g.lineWidth = 1.5;
  for (let k = 0; k < 14; k++) { let x = Math.random() * S, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (TexCache.abyss = t);
}
// 隔壁扉の板（警戒色の帯と矢羽根）
function bulkheadTex() {
  if (TexCache.bulk) return TexCache.bulk;
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#8a90a8'; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = 'rgba(30,34,50,.6)'; g.lineWidth = 4; g.strokeRect(10, 10, 236, 492);
  for (const y of [120, 260]) { g.beginPath(); g.moveTo(10, y); g.lineTo(246, y); g.stroke(); }
  g.save(); g.beginPath(); g.rect(0, 420, 256, 92); g.clip();
  for (let x = -120; x < 300; x += 40) { g.fillStyle = '#e8b83a'; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 20, 512); g.lineTo(x + 112, 420); g.lineTo(x + 92, 420); g.fill(); }
  g.fillStyle = 'rgba(20,20,30,.85)';
  for (let x = -100; x < 300; x += 40) { g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 20, 512); g.lineTo(x + 112, 420); g.lineTo(x + 92, 420); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(40,44,64,.7)';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(90, 300 + i * 34); g.lineTo(128, 280 + i * 34); g.lineTo(166, 300 + i * 34); g.lineTo(166, 312 + i * 34); g.lineTo(128, 292 + i * 34); g.lineTo(90, 312 + i * 34); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache.bulk = t);
}
// 看板（ホログラムの文字）
//   TexCache にはためない（文字は区画ごとにちがい、1 枚 0.3MB の canvas が回った区画の数だけたまる）。区画を作るときに描くだけで、
//   出るときに disposeTree で手放す
function signTex(text, sub, color = '#ffd27a') {
  text = Tx(text); sub = Tx(sub);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  // 木の看板
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#9a6a40'); gr.addColorStop(1, '#6a4428');
  g.fillStyle = gr; g.beginPath(); g.roundRect(4, 4, 504, 120, 18); g.fill();
  g.strokeStyle = 'rgba(60,34,18,.5)'; g.lineWidth = 2; for (let y = 22; y < 120; y += 22) { g.beginPath(); g.moveTo(14, y + Math.sin(y) * 3); g.bezierCurveTo(180, y - 4, 330, y + 5, 498, y); g.stroke(); }
  g.strokeStyle = '#4a2c18'; g.lineWidth = 6; g.beginPath(); g.roundRect(4, 4, 504, 120, 18); g.stroke();
  g.fillStyle = color; g.beginPath(); g.arc(34, 64, 12, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff6e0'; g.strokeStyle = '#3a200e'; g.lineWidth = 7; g.lineJoin = 'round'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = `900 ${sub ? 44 : 52}px "Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic",sans-serif`;
  g.strokeText(text, 60, sub ? 50 : 66, 430); g.fillText(text, 60, sub ? 50 : 66, 430);
  if (sub) { g.fillStyle = color; g.font = '800 24px "Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif'; g.lineWidth = 5; g.strokeText(sub, 62, 96, 430); g.fillText(sub, 62, 96, 430); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 影の壁：うずまく闇のもや（白黒のノイズ。材質の色とかさねて使う）
function shadowWallTex() {
  if (TexCache.shadowWall) return TexCache.shadowWall;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { const x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${0.25 + Math.random() * 0.35})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); } }
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (let k = 0; k < 14; k++) { let x = Math.random() * S, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (Math.random() - 0.5) * 50; y -= 10 + Math.random() * 20; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache.shadowWall = t);
}
// むすっと幕：赤いビロードのひだに、大きな顔（smile = 笑った顔）
function curtainTex(smile) {
  const k = 'curtain' + (smile ? 1 : 0);
  if (TexCache[k]) return TexCache[k];
  const W = 512, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  for (let x = 0; x < W; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, '#6a1020'); gr.addColorStop(0.5, '#c8304a'); gr.addColorStop(1, '#6a1020'); g.fillStyle = gr; g.fillRect(x, 0, 32, H); }
  g.fillStyle = '#ffd27a'; g.fillRect(0, H - 22, W, 22); for (let x = 8; x < W; x += 24) { g.beginPath(); g.arc(x, H - 22, 7, 0, Math.PI); g.fill(); }
  const cx = W / 2, cy = H * 0.46;
  g.fillStyle = '#fff4e8'; g.beginPath(); g.ellipse(cx, cy, 120, 104, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a1a2a'; g.lineWidth = 12; g.lineCap = 'round'; g.fillStyle = '#3a1a2a';
  if (smile) {
    for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 44, cy - 16, 20, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    g.beginPath(); g.moveTo(cx - 70, cy + 20); g.quadraticCurveTo(cx, cy + 110, cx + 70, cy + 20); g.closePath(); g.fill();
    g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(cx, cy + 58, 30, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,120,150,.5)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 78, cy + 16, 18, 11, 0, 0, Math.PI * 2); g.fill(); }
  } else {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 70, cy - 44); g.lineTo(cx + s * 22, cy - 30); g.stroke(); g.beginPath(); g.arc(cx + s * 44, cy - 10, 9, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.moveTo(cx - 56, cy + 58); g.quadraticCurveTo(cx, cy + 20, cx + 56, cy + 58); g.stroke();
    g.fillStyle = '#e05a6a'; g.beginPath(); g.arc(cx, cy + 16, 14, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache[k] = t);
}
// ---------- 雪の町・坑道・宮殿のテクスチャ ----------
const noiseCanvas = (g, S, n, a, dark = '0,0,0') => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : dark},${Math.random() * a})`; g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 12, 1 + Math.random() * 3); } };
const texOf = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (rep) t.repeat.set(...rep); return t; };
// 建物の外壁（幅4m × 高さ8m）：石の土台、漆喰、2階分の窓（灯りは発光マップ）
function facadeTex() {
  if (TexCache.facade) return TexCache.facade;
  const W = 512, H = 1024, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const c = mk(), e = mk(), g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#ece4da'; g.fillRect(0, 0, W, H); noiseCanvas(g, W, 2500, 0.05, '90,80,70');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const Y = m => H - m / 8 * H, X = m => m / 4 * W;   // m：床からの高さ／左端からの距離（m）
  // 土台の石積み
  g.fillStyle = '#8a8490'; g.fillRect(0, Y(0.9), W, Y(0) - Y(0.9));
  g.strokeStyle = 'rgba(40,36,48,.6)'; g.lineWidth = 3;
  for (let row = 0; row < 3; row++) { const y = Y(0.3 * row); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (row % 2) * 48; x < W; x += 96) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, Y(0.3 * row + 0.3)); g.stroke(); } }
  // 階を分ける蛇腹
  for (const m of [3.6, 7.4]) { g.fillStyle = '#bdb2a4'; g.fillRect(0, Y(m + 0.25), W, Y(m) - Y(m + 0.25)); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Y(m), W, 5); }
  // 窓（木枠・十字の桟・灯り）
  for (const [x0, y0] of [[0.55, 1.4], [2.35, 1.4], [0.55, 4.9], [2.35, 4.9]]) {
    const x = X(x0), y = Y(y0 + 1.7), w = X(1.1), h = Y(y0) - Y(y0 + 1.7);
    g.fillStyle = '#4a3428'; g.fillRect(x - 8, y - 8, w + 16, h + 16);
    g.fillStyle = '#2a3446'; g.fillRect(x, y, w, h);
    const lit = Math.random() < 0.75;
    if (lit) { const gr = ge.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#ffb45a'); gr.addColorStop(1, '#ffdf9a'); ge.fillStyle = gr; ge.fillRect(x, y, w, h); }
    for (const t of [g, ge]) { t.fillStyle = t === g ? '#4a3428' : '#000'; t.fillRect(x + w / 2 - 4, y, 8, h); t.fillRect(x, y + h * 0.42, w, 8); }
    g.fillStyle = '#eef4ff'; g.fillRect(x - 12, y + h + 6, w + 24, 12);   // 窓台の雪
  }
  const t1 = texOf(c, [1, 0.5]), t2 = texOf(e, [1, 0.5]);
  return (TexCache.facade = [t1, t2]);
}
// 石積み（段差の擁壁・階段の側面）
function stoneTex() {
  if (TexCache.stone) return TexCache.stone;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#9ea2ae'; g.fillRect(0, 0, S, S);
  for (let row = 0; row < 8; row++) for (let x = -(row % 2) * 64; x < S; x += 128) {
    const v = 150 + Math.random() * 40 | 0; g.fillStyle = `rgb(${v},${v + 4},${v + 14})`; g.fillRect(x + 3, row * 64 + 3, 122, 58);
  }
  noiseCanvas(g, S, 2500, 0.08, '40,40,60');
  return (TexCache.stone = texOf(c));
}
// 岩肌
function rockTex() {
  if (TexCache.rock) return TexCache.rock;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#8a8e9a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) { const v = 100 + Math.random() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v + 12},.5)`; g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, 20 + Math.random() * 60, 8 + Math.random() * 20, Math.random() * 0.4, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(30,30,40,.35)'; g.lineWidth = 2;
  for (let k = 0; k < 18; k++) { let x = Math.random() * S, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (Math.random() - 0.3) * 60; y += (Math.random() - 0.5) * 20; g.lineTo(x, y); } g.stroke(); }
  noiseCanvas(g, S, 3000, 0.1, '20,20,30');
  return (TexCache.rock = texOf(c));
}
// 地層の岩肌（ARCH_STYLES の strata。ごろごろ切り通し）：幅 16m × 高さ 16m で一枚（1m = 32px × 64px）。
//   厚い層（0.6〜2.6m）。層の上のふちは明るく張り出し、下のふちは影。層の中は、角ばった欠けのかたまり（明るい面・暗い面）と、短いひび。
//   細い横すじは描かない（木目に見える）。横（u）と縦（v）のどちらも、ふちでつながる
function strataTex() {
  if (TexCache.strata) return TexCache.strata;
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rnd = seeded(41);
  const pal = ['#d6b08a', '#caa07a', '#dfbf98', '#c2946e', '#d2aa82', '#b98c68', '#e2c6a0'];
  const wrap = (fn) => { for (const ox of [0, -W, W]) for (const oy of [0, -H, H]) fn(ox, oy); };
  // 層：下から上へ（canvas の y は上が 0）
  const bands = []; let y = 0, last = -1;
  while (y < H - 30) { let k; do k = Math.floor(rnd() * pal.length); while (k === last); last = k; const t = 40 + rnd() * 125; bands.push([y, Math.min(H, y + t), pal[k]]); y += t; }
  bands[bands.length - 1][1] = H;
  const wave = (x, k) => Math.sin(x / W * Math.PI * 2 * (1 + k % 3) + k * 1.7) * (4 + k % 5) + Math.sin(x / W * Math.PI * 2 * 5 + k) * 2;
  const edge = (k, off = 0) => { g.beginPath(); for (let x = 0; x <= W; x += 8) g[x ? 'lineTo' : 'moveTo'](x, H - bands[k][0] - (k ? wave(x, k) : 0) + off); };
  for (let k = bands.length - 1; k >= 0; k--) { edge(k); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = bands[k][2]; g.fill(); }
  // 層の中：角ばった欠け（4〜6 角形）。明るい欠けは上の面、暗い欠けは影
  //   図形は、色と濃さ（3 段）ごとに一つの path にまとめて描く（一つずつ fill すると重い）
  const chips = Array.from({ length: 6 }, () => []);
  for (let i = 0; i < 420; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 6 + rnd() * rnd() * 30, n = 4 + Math.floor(rnd() * 3), a0 = rnd() * 6, flat = 0.45 + rnd() * 0.4;
    const pts = []; for (let j = 0; j < n; j++) { const a = a0 + j / n * Math.PI * 2 + (rnd() - 0.5) * 0.6, rr = r * (0.6 + rnd() * 0.5); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * flat]); }
    chips[(rnd() < 0.5 ? 0 : 3) + Math.floor(rnd() * 3)].push(pts);
  }
  chips.forEach((list, b) => {
    g.fillStyle = b < 3 ? `rgba(255,236,205,${0.12 + b % 3 * 0.05})` : `rgba(95,60,38,${0.1 + b % 3 * 0.05})`; g.beginPath();
    for (const pts of list) wrap((ox, oy) => { pts.forEach(([px, py], j) => g[j ? 'lineTo' : 'moveTo'](px + ox, py + oy)); g.closePath(); });
    g.fill();
  });
  // ぼかす絵は、別の canvas にまとめて描いてから、一度だけぼかして重ねる（図形ごとに filter をかけると、とても重い）
  const layer = (px, draw) => {
    const lc = document.createElement('canvas'); lc.width = W; lc.height = H; draw(lc.getContext('2d'));
    g.filter = `blur(${px}px)`; g.drawImage(lc, 0, 0); g.filter = 'none'; lc.width = lc.height = 0;
  };
  // 層の上のふち（明るい張り出し）と、下のふちの影：ぼかして
  const edgeOn = (lg, k, off) => { lg.beginPath(); for (let x = 0; x <= W; x += 8) lg[x ? 'lineTo' : 'moveTo'](x, H - bands[k][0] - (k ? wave(x, k) : 0) + off); };
  layer(3, lg => {
    for (let k = 1; k < bands.length; k++) {
      lg.lineWidth = 7; lg.strokeStyle = 'rgba(110,70,45,.32)'; edgeOn(lg, k, 4); lg.stroke();   // 上の層の、下のふちの影
      lg.lineWidth = 4; lg.strokeStyle = 'rgba(255,240,215,.35)'; edgeOn(lg, k, -3); lg.stroke();   // 下の層の、上のふち（日の当たる張り出し）
    }
  });
  // 大きな明暗のむら（風化）
  layer(14, lg => {
    for (let i = 0; i < 40; i++) { const x = rnd() * W, yy = rnd() * H, rx = 30 + rnd() * 70, ry = 20 + rnd() * 60; lg.fillStyle = rnd() < 0.5 ? 'rgba(255,232,200,.14)' : 'rgba(100,62,40,.12)'; wrap((ox, oy) => { lg.beginPath(); lg.ellipse(x + ox, yy + oy, rx, ry, 0, 0, 7); lg.fill(); }); }
  });
  // 短いひび：角ばって折れる 2〜4 本の線（暗い線と、その横の明るい線）
  const cracks = [];
  for (let k = 0; k < 34; k++) {
    let x = rnd() * W, yy = rnd() * H; const pts = [[x, yy]], n = 2 + Math.floor(rnd() * 3), vert = rnd() < 0.7;
    for (let j = 0; j < n; j++) { x += vert ? (rnd() - 0.5) * 16 : (rnd() - 0.5) * 40; yy += vert ? 12 + rnd() * 24 : (rnd() - 0.5) * 14; pts.push([x, yy]); }
    cracks.push([pts, rnd() < 0.5 ? 0 : 1]);
  }
  const crackPath = (sel, dx, dy) => { g.beginPath(); for (const [pts, w] of cracks) if (sel(w)) wrap((ox, oy) => pts.forEach(([px, py], j) => g[j ? 'lineTo' : 'moveTo'](px + ox + dx, py + oy + dy))); };
  g.strokeStyle = 'rgba(80,48,30,.42)';
  for (const w of [0, 1]) { g.lineWidth = w ? 2 : 1.3; crackPath(v => v === w, 0, 0); g.stroke(); }
  g.strokeStyle = 'rgba(255,238,212,.3)'; g.lineWidth = 1; crackPath(() => true, 1.5, 1); g.stroke();
  // こまかい粒
  for (let b = 0; b < 8; b++) {
    g.fillStyle = b < 4 ? `rgba(255,245,225,${0.03 + b * 0.05})` : `rgba(70,42,26,${0.03 + (b - 4) * 0.05})`; g.beginPath();
    for (let i = 0; i < 1100; i++) g.rect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
    g.fill();
  }
  return (TexCache.strata = texOf(ecoShrink(c), [0.25, 0.25]));
}
// 大理石（宮殿の壁）
function marbleTex() {
  if (TexCache.marble) return TexCache.marble;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#f2f6fb'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,140,170,.28)'; g.lineWidth = 1.5;
  for (let k = 0; k < 26; k++) { let x = Math.random() * S, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (Math.random() - 0.5) * 70; y += Math.random() * 40; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = 'rgba(90,110,150,.45)'; g.lineWidth = 3;
  for (const v of [2, 256]) { g.beginPath(); g.moveTo(0, v); g.lineTo(S, v); g.stroke(); g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.stroke(); }
  return (TexCache.marble = texOf(c));
}
// 板材（坑木・足場）
function woodTex() {
  if (TexCache.wood) return TexCache.wood;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#7a5236'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.12)' : 'rgba(255,220,180,.06)'; g.fillRect(0, i * 32, S, 30); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * 32 + 30, S, 2); }
  g.strokeStyle = 'rgba(40,24,12,.25)'; for (let k = 0; k < 40; k++) { const y = Math.random() * S; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 4, 160, y - 4, S, y + 2); g.stroke(); }
  return (TexCache.wood = texOf(c));
}
// 笑顔の塔の扉板（1 枚の表。上の鏡板は紅白のしまに、垂れ幕のふち。下の鏡板は道化の菱形。金の枠の下は濃い紫）
//   扉板の高さに合わせて、上から 0〜4.5% と 45〜49% と 96〜100% が金の横木にかくれる
function circusDoorTex() {
  if (TexCache.circusDoor) return TexCache.circusDoor;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#5a2450'; g.fillRect(0, 0, W, H);
  const panel = (y0, y1, draw) => { g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); draw(y0, y1); g.restore(); };
  panel(H * 0.04, H * 0.46, (y0, y1) => {
    for (let x = 0, i = 0; x < W; x += 32, i++) { g.fillStyle = i % 2 ? '#fff1dc' : '#d8436f'; g.fillRect(x, y0, 32, y1 - y0); }
    // 上のふち：濃い紫の垂れ幕の波と、金の糸
    g.fillStyle = '#7a2a62'; g.fillRect(0, y0, W, 10);
    for (let x = 0; x < W; x += 32) { g.beginPath(); g.arc(x + 16, y0 + 10, 16, 0, Math.PI); g.fill(); }
    g.strokeStyle = '#ffd27a'; g.lineWidth = 3;
    g.beginPath(); for (let x = 0; x < W; x += 32) g.arc(x + 16, y0 + 10, 16, Math.PI, 0, true); g.stroke();
    // 両はしを暗くして、へこんだ鏡板に見せる
    const sh = g.createLinearGradient(0, 0, W, 0);
    sh.addColorStop(0, 'rgba(60,0,40,.35)'); sh.addColorStop(0.2, 'rgba(60,0,40,0)'); sh.addColorStop(0.8, 'rgba(60,0,40,0)'); sh.addColorStop(1, 'rgba(60,0,40,.35)');
    g.fillStyle = sh; g.fillRect(0, y0, W, y1 - y0);
  });
  panel(H * 0.49, H * 0.96, (y0, y1) => {
    const dw = 64, dv = 84;
    for (let i = -1; y0 + i * dv / 2 < y1 + dv; i++) for (let j = -1; j * dw < W + dw; j++) {
      const x = j * dw + (i & 1 ? dw / 2 : 0), y = y0 + i * dv / 2;
      g.fillStyle = i & 1 ? '#7a3a8e' : '#c8407a';
      g.beginPath(); g.moveTo(x, y - dv / 2); g.lineTo(x + dw / 2, y); g.lineTo(x, y + dv / 2); g.lineTo(x - dw / 2, y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,210,122,.75)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(x, y - dv / 2, 3.5, 0, 7); g.fill();
    }
    const sh = g.createLinearGradient(0, y0, 0, y1);
    sh.addColorStop(0, 'rgba(60,0,40,.3)'); sh.addColorStop(0.15, 'rgba(60,0,40,0)'); sh.addColorStop(0.85, 'rgba(60,0,40,0)'); sh.addColorStop(1, 'rgba(60,0,40,.3)');
    g.fillStyle = sh; g.fillRect(0, y0, W, y1 - y0);
  });
  noiseCanvas(g, H, 900, 0.06, '60,0,40');
  return (TexCache.circusDoor = texOf(c));
}
// 楽屋の扉板（1 枚の表）：縦の板を濃い葡萄色に塗った扉。上下の鏡板のふち、塗りのはげ、まん中に手書きの名札
//   扉板の高さ 4m・幅 2m ほどで描く（名札は上から 43.5% の高さ。名札入れの真鍮のふちは backstageDoorLeaf）
function backstageDoorTex() {
  if (TexCache.backstageDoor) return TexCache.backstageDoor;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    const v = Math.random() * 14 - 7 | 0; g.fillStyle = `rgb(${128 + v},${52 + v},${74 + v})`; g.fillRect(i * 64, 0, 64, H);
    g.fillStyle = 'rgba(40,10,24,.55)'; g.fillRect(i * 64, 0, 2, H);
    g.fillStyle = 'rgba(255,220,230,.08)'; g.fillRect(i * 64 + 2, 0, 3, H);
  }
  g.strokeStyle = 'rgba(50,14,30,.22)'; g.lineWidth = 1;
  for (let k = 0; k < 60; k++) { const x = Math.random() * W; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 3, H * 0.3, x - 3, H * 0.7, x + 2, H); g.stroke(); }
  // 鏡板のふち（上は明るく、下は暗く）
  for (const [y0, y1] of [[34, 250], [276, 462]]) {
    g.fillStyle = 'rgba(40,10,24,.12)'; g.fillRect(30, y0, W - 60, y1 - y0);
    g.lineWidth = 5; g.strokeStyle = 'rgba(255,215,225,.22)'; g.beginPath(); g.moveTo(30, y1); g.lineTo(30, y0); g.lineTo(W - 30, y0); g.stroke();
    g.strokeStyle = 'rgba(30,6,18,.5)'; g.beginPath(); g.moveTo(W - 30, y0); g.lineTo(W - 30, y1); g.lineTo(30, y1); g.stroke();
  }
  // 塗りのはげ（下の方と、まわりの角に木の地が見える）
  for (let k = 0; k < 26; k++) {
    const x = Math.random() * W, y = H * (0.75 + Math.random() * 0.2) * (k % 3 ? 1 : Math.random());
    g.fillStyle = `rgba(${150 + Math.random() * 30 | 0},100,64,${0.25 + Math.random() * 0.3})`; g.beginPath(); g.ellipse(x, y, 2 + Math.random() * 7, 1 + Math.random() * 3, Math.random(), 0, 7); g.fill();
  }
  // 名札：クリーム色のカードに、手書きの名前（読めない走り書き）
  const ny = H * 0.435, nw = W * 0.31, nh = H * 0.055;
  g.fillStyle = '#f4ead4'; g.fillRect(W / 2 - nw / 2, ny - nh / 2, nw, nh);
  g.strokeStyle = '#3a2440'; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath(); let x = W / 2 - nw / 2 + 9; g.moveTo(x, ny + 2);
  while (x < W / 2 + nw / 2 - 12) { x += 4 + Math.random() * 5; g.quadraticCurveTo(x - 2, ny - 7 - Math.random() * 3, x, ny + 3 + Math.random() * 2); }
  g.stroke();
  noiseCanvas(g, H, 700, 0.05, '40,10,24');
  return (TexCache.backstageDoor = texOf(c));
}
// 遺跡の扉の一枚石（砂色の石に、まだらの風化・細いひび・上からの雨のすじ・足もとの苔のしみ）
function ruinSlabTex() {
  if (TexCache.ruinSlab) return TexCache.ruinSlab;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#c4bc9e'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { const v = 150 + Math.random() * 60 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 30},.35)`; g.beginPath(); g.ellipse(Math.random() * W, Math.random() * H, 8 + Math.random() * 30, 6 + Math.random() * 18, Math.random() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 26; i++) { const x = Math.random() * W, l = 40 + Math.random() * 160; const gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(60,56,40,.22)'); gr.addColorStop(1, 'rgba(60,56,40,0)'); g.fillStyle = gr; g.fillRect(x, 0, 3 + Math.random() * 8, l); }
  g.strokeStyle = 'rgba(50,46,34,.45)'; g.lineWidth = 1.2;
  for (let k = 0; k < 7; k++) { let x = Math.random() * W, y = Math.random() * H; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (Math.random() - 0.5) * 30; y += 8 + Math.random() * 18; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(80,110,50,${0.15 + Math.random() * 0.25})`; g.beginPath(); g.ellipse(Math.random() * W, H - Math.random() * Math.random() * 120, 4 + Math.random() * 14, 3 + Math.random() * 8, 0, 0, 7); g.fill(); }
  noiseCanvas(g, H, 1500, 0.08, '50,46,34');
  return (TexCache.ruinSlab = texOf(c));
}
// ケーキの段の側面（幅4m × 高さ4m。2m ごとに、下からスポンジ・クリーム・いちごジャム・スポンジ・てっぺんの白いクリーム）
function cakeTex() {
  if (TexCache.cake) return TexCache.cake;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const Y = m => S - (m % 2) / 4 * S - (m >= 2 ? S / 2 : 0);   // 床からの高さ m（0〜4）→ 画像の y
  for (const base of [0, 2]) {
    const band = (a, b, col) => { g.fillStyle = col; g.fillRect(0, Y(base + b), S, Y(base + a) - Y(base + b)); };
    band(0, 0.8, '#f2cf8e'); band(0.8, 0.94, '#fff6ea'); band(0.94, 1.06, '#e8566e'); band(1.06, 1.74, '#f2cf8e'); band(1.74, 1.999, '#fffaf4');
    // スポンジの気泡
    for (let i = 0; i < 260; i++) { const y = Y(base + (Math.random() < 0.55 ? Math.random() * 0.8 : 1.06 + Math.random() * 0.68)); g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,200' : '190,140,70'},${0.25 + Math.random() * 0.3})`; g.beginPath(); g.arc(Math.random() * S, y, 1 + Math.random() * 3, 0, 7); g.fill(); }
    // てっぺんのクリームのたれ
    g.fillStyle = '#fffaf4';
    for (let x = 0; x < S; x += 32) { const h = 10 + ((x * 37) % 23); g.beginPath(); g.ellipse(x + 16, Y(base + 1.74), 14, h, 0, 0, 7); g.fill(); }
  }
  return (TexCache.cake = texOf(c));
}
// 値ノイズ（岩肌の凹凸に使う。ワールド座標の関数なので隣り合う面がつながる）
const hash3 = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), L = (a, b, t) => a + (b - a) * t;
  const h = (a, b, c) => hash3(xi + a, yi + b, zi + c);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

// 速い値ノイズ（彫る岩山用）：32 × 32 × 32 の乱数の表を、くり返して引く（Math.sin を使わない）。値は 0〜1
const FNOISE = (() => { let h = 97; const a = new Float32Array(32768); for (let i = 0; i < a.length; i++) { h = (h * 16807) % 2147483647; a[i] = (h - 1) / 2147483646; } return a; })();   // 決まった乱数（seeded は、あとで読む field.js にある）
function fnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const x0 = xi & 31, x1 = (xi + 1) & 31, y0 = (yi & 31) << 5, y1 = ((yi + 1) & 31) << 5, z0 = (zi & 31) << 10, z1 = ((zi + 1) & 31) << 10, A = FNOISE;
  const a = A[x0 + y0 + z0] + (A[x1 + y0 + z0] - A[x0 + y0 + z0]) * u, b = A[x0 + y1 + z0] + (A[x1 + y1 + z0] - A[x0 + y1 + z0]) * u;
  const c = A[x0 + y0 + z1] + (A[x1 + y0 + z1] - A[x0 + y0 + z1]) * u, d = A[x0 + y1 + z1] + (A[x1 + y1 + z1] - A[x0 + y1 + z1]) * u;
  const e = a + (b - a) * v, f = c + (d - c) * v;
  return e + (f - e) * w;
}

// ============================================================
//  地形から建物（床・壁・窓・天井・段差・手すり・階段）を組み立てる
//  戻り値：動く部品（扉・昇降機）
// ============================================================
function buildArchitecture(view, T) {
  const zone = view.zone, S = ARCH_STYLES[zone.arch || 'station'], style = S.look || zone.arch || 'station', th = { ...THEMES[view.ch.bg], ...(zone.th || {}) };
  const line = S.glow || th.line, scene = view.scene, open = T.open, wallH = zone.wallH || S.wallH || 6;
  const A = {};                       // マテリアルごとの GeoAcc
  const acc = (k, s) => A[k] || (A[k] = new GeoAcc(s));
  // 彫る岩山の岩肌と上面は、頂点を共有する（GeoAcc.sharedQuad）
  if (S.carve) for (const [k, sc] of [['rock', 4], ['top', 16]]) { A[k] = new GeoAcc(sc); A[k].share = new Map(); }
  // 彫った形は地図だけで決まるので、取っておいたものがあれば、作らずに使う（CARVE_CACHE。戦闘の背景・区画の行き来）
  const carveKey = S.carve ? carveSig(T, S) : null, carveHit = carveKey && CARVE_CACHE.get(carveKey);
  if (carveHit) { CARVE_CACHE.delete(carveKey); CARVE_CACHE.set(carveKey, carveHit); }   // 最近使ったものを、うしろへ
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.15, roughness: 0.75, ...o });
  const rockM = S.strata ? std(S.rock, { map: strataTex(), vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true })
    : S.cavern ? std('#ffffff', { map: cavernTex('rock'), vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true })
    : std(S.rock || '#8a8e9a', { map: rockTex(), roughness: 0.95, metalness: 0.03, flatShading: true });
  const [fac, facE] = style === 'town' && !S.facade ? facadeTex() : [null, null];
  const mats = {
    wall: style === 'station' ? std(S.wall, { map: panelTex('station'), metalness: 0.2, roughness: 0.55 })
      : S.facade === 'stone' ? std(S.wall, { map: stoneTex(), roughness: 0.9, metalness: 0.02 })
      : style === 'town' ? std(S.wall, { map: fac, emissiveMap: facE, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.2, roughness: 0.85, metalness: 0.02 })
      : style === 'palace' ? std(S.wall, { map: marbleTex(), metalness: 0.12, roughness: 0.35 }) : rockM,
    wall2: style === 'station' ? std(S.wall2, { map: panelTex('station'), metalness: 0.25, roughness: 0.5 }) : std(S.wall2 || S.wall || '#aaa', { map: style === 'palace' ? marbleTex() : stoneTex(), metalness: 0.15, roughness: 0.4 }),
    trim: style === 'station' ? std(S.trim, { metalness: 0.6, roughness: 0.35 }) : style === 'mine' ? std(S.trim, { map: woodTex(), roughness: 0.9, metalness: 0 }) : std(S.trim, { metalness: 0.35, roughness: 0.55 }),
    cliff: S.cake ? std(S.cliff, { map: cakeTex(), roughness: 0.75, metalness: 0 })
      : style === 'station' ? std(S.cliff, { map: panelTex('station'), metalness: 0.35, roughness: 0.5 })
      : style === 'palace' ? std(S.cliff, { map: marbleTex(), metalness: 0.12, roughness: 0.4 }) : style === 'town' ? std(S.cliff, { map: stoneTex(), roughness: 0.9, metalness: 0.02 }) : rockM,
    rock: rockM,
    stone: std('#a4a8b4', { map: stoneTex(), roughness: 0.9, metalness: 0.02 }),
    ceil: style === 'mine' ? std(S.ceil, { map: rockTex(), roughness: 0.95, metalness: 0, flatShading: true })
      : style === 'palace' ? std(S.ceil, { map: marbleTex(), roughness: 0.4, metalness: 0.1 }) : std(S.ceil || '#23283e', { map: ceilTex(), metalness: 0.3, roughness: 0.7 }),
    step: style === 'station' ? std(S.step, { metalness: 0.35, roughness: 0.45 }) : S.cavern ? std(S.step, { map: cavernTex('rock'), roughness: 0.92, metalness: 0 }) : style === 'mine' ? std(S.step, { map: woodTex(), roughness: 0.9, metalness: 0 })
      : style === 'palace' ? std(S.step, { map: marbleTex(), roughness: 0.35, metalness: 0.12 }) : std(S.step, { map: stoneTex(), roughness: 0.9, metalness: 0.02 }),
    cap: std(S.cap || '#f2f6ff', { roughness: 0.95, metalness: 0 }),
    wood: std('#8a6040', { map: woodTex(), roughness: 0.9, metalness: 0 }),
    iron: std('#2e3038', { metalness: 0.7, roughness: 0.45 }),
    pit: std('#0c0e1a', { metalness: 0.4, roughness: 0.6 }),
    glow: glowMat(line, 1.6),
    glowSoft: glowMat(line, 0.8),
    lamp: glowMat(S.light || line, 1.6),
    glass: new THREE.MeshStandardMaterial({ color: S.glass, transparent: true, opacity: 0.16, metalness: 0.9, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    rail: new THREE.MeshStandardMaterial({ color: S.glass, transparent: true, opacity: style === 'palace' ? 0.35 : 0.22, metalness: 0.6, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    // 川・池・地底湖の水面と底
    water: new THREE.MeshStandardMaterial({ color: th.water || S.water || '#5ab8e8', transparent: true, opacity: 0.8, roughness: 0.06, metalness: 0.25, emissive: th.waterGlow || S.waterGlow || '#2a78b8', emissiveIntensity: 0.3, depthWrite: false }),
    bed: std(th.waterBed || S.waterBed || '#23404a', { roughness: 1, metalness: 0 }),
  };
  // 床：区画のテーマの模様（1マス = 1タイル）
  const [fmap, femap] = S.cavern || S.masonry || S.gothic ? [] : floorTextures(th, view.ch.bg);
  if (fmap) for (const t of [fmap, femap]) t.repeat.set(1, 1);
  mats.floor = S.cavern ? cavernFloorMat() : new THREE.MeshStandardMaterial({ map: fmap, emissiveMap: femap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: th.floorGlow ?? 0.9, metalness: style === 'station' ? 0.3 : 0.05, roughness: style === 'station' ? 0.5 : 0.85 });
  // 豊かな森（テーマの lush）：地面に色むら・木立のきわの影だまり・こもれび。木立の濃さの地図は、草むら（ZoneKit.lushGrass）でも使う
  // 地層の岩山の、塊の上面：床と同じ土の模様に、頂点の色で、崖のふちから離れるほど草の色をかける（carveRock）
  if (S.strata) mats.top = new THREE.MeshStandardMaterial({ map: fmap, vertexColors: true, metalness: 0, roughness: 0.95, flatShading: true });
  // 古代遺跡（masonry）：石畳・切り石の材質と、光と影の地図（js/ruins.js）
  view.ruin = view.gothic = null; if (S.masonry) Object.assign(mats, buildRuin(view, T, S).mats);
  if (S.gothic) { const m = buildGothic(view, T, S).mats; for (const k of ['floor', 'wall', 'wall2', 'cliff', 'ceil', 'step', 'bead', 'stain', 'path']) mats[k] = m[k]; }   // 魔王城（js/castle.js）
  view.canopy = lushZone(view) ? canopyMap(T) : null;
  if (view.canopy) lushGround(mats.floor, view.canopy);
  const { cols, rows, kind } = T, K = TK;
  const X = c => c * CELL - T.hw, Zc = r => r * CELL - T.hd;
  const walk = i => i >= 0 && kind[i] >= K.FLOOR;
  // マス i の、辺の端点での高さ（階段は傾き、昇降機はいちばん低い階）
  const hAt = (i, x, z) => kind[i] === K.LIFT ? T.lifts[T.liftOf[i]].levels[0] : kind[i] === K.VOID ? ABYSS : T.groundOf(i, x, z);
  // くぼみにかかる床：細かく分けて、くぼみの曲面に沿わせる
  const dented = (c, r) => T.hasDents && T.dentTouches(c, r);
  // くぼみの面：マスを n × n に割る（小さなくぼみは細かく。大きな丘は 4 × 4 で十分）
  const dentN = (x0, z0) => T.dents.some(d => d.r - d.top < 10 && Math.hypot(clamp(d.x, x0, x0 + CELL) - d.x, clamp(d.z, z0, z0 + CELL) - d.z) < d.r + d.w) || T.riverNear(x0 + CELL / 2, z0 + CELL / 2, CELL * 0.71) ? 8 : 4;
  const dentSurf = (G, i, x0, z0, x1, z1, lift = 0, uvf) => {
    const n = dentN(Math.min(x0, x1), Math.min(z0, z1)), P = (a, b) => { const x = x0 + (x1 - x0) * a / n, z = z0 + (z1 - z0) * b / n; return [x, T.soilOf(i, x, z) + lift, z]; };
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const q = [P(a, b + 1), P(a + 1, b + 1), P(a + 1, b), P(a, b)];
      G.quad(...q, uvf && q.map(p => uvf(p[0], p[2])));
    }
  };
  const cabinRoom = i => T.roomOf[i] >= 0 && T.rooms[T.roomOf[i]].cabin;
  const hasRoof = i => !open || cabinRoom(i);
  const flora = T.outdoor === 'flora', lots = T.outdoor === 'lots', EDGE = -1.3;   // 屋外の区画の外側の地面（環境の床）の高さ
  const flat = (key, y, x0, z0, x1, z1, s = 4) => acc(key, s).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
  // 根の坂（zone.rootRamps）：階段（^ v < >）の段を作らない。区画の組み立てで、その上に太い根をはわせて、根の上を歩いて下る
  const rootRamp = i => zone.rootRamps && kind[i] === K.STAIR;
  // 浮かぶ岩盤（zone.floatBelow より低い床・階段）：奈落へ下まで続く崖ではなく、厚み FLOAT_D の岩の板。
  // 裏は、ふちから離れるほど深い、逆さの山のような岩肌（マスごとにまん中が下へとがり、となりのマスとは角の高さでつながる）
  const FLOAT_D = 2.4, floats = i => zone.floatBelow != null && !rootRamp(i) && (kind[i] === K.FLOOR || kind[i] === K.STAIR) && T.h[i] < zone.floatBelow;
  function underside(i, x0, z0, x1, z1) {
    const G = acc('rock', 4), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, e = 0.02;
    // 角 (x, z) から奈落までのマスの数（0：岩盤のふち。5 まで）
    const inner = (x, z) => { const c = Math.round((x + T.hw) / CELL), r = Math.round((z + T.hd) / CELL); for (let d = 1; d <= 5; d++) for (let b = -d; b < d; b++) for (let a = -d; a < d; a++) { const j = T.idx(c + a, r + b); if (j < 0 || kind[j] === K.VOID) return d - 1; } return 5; };
    const P = (x, z) => { const d = inner(x, z); return [x, T.groundOf(i, x + Math.sign(cx - x) * e, z + Math.sign(cz - z) * e) - FLOAT_D - d * 1.7 - (d ? vnoise(x * 0.31, 7.7, z * 0.31) * 3.4 : 0), z]; };
    const ring = [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)];
    const C = [cx, ring.reduce((s, p) => s + p[1], 0) / 4 - 0.6 - vnoise(cx * 0.7, 3.1, cz * 0.7) * 2.4, cz];
    for (let n = 0; n < 4; n++) G.quad(ring[n], ring[(n + 1) % 4], C, C);
  }

  // 岩肌：面を細かく割り、ワールド座標のノイズで内側の頂点を凹凸させる（隣の面とつながる）
  function rockFace(key, ex, ez, nx, nz, w, ya, yb, amp = 0.4) {
    // 彫る岩山（carve）：あとで頂点を位置の関数で動かすので、となりの面と頂点がそろうように、横は carveStep m ごと、縦は世界の高さ carveRow m ごとの段に割る（面の中の凹凸はつけない）
    if (S.carve && key === 'rock') return carvedFace(ex, ez, nx, nz, w, ya, yb);
    const G = acc(key, 4), rx = nz, rz = -nx, nu = 3, h = Math.max(ya[1] - ya[0], yb[1] - yb[0]), nv = Math.max(1, Math.ceil(h / 1.3));
    const P = (u, v) => {
      const f = u / nu, y0 = lerp(ya[0], yb[0], f), y1 = lerp(ya[1], yb[1], f), y = lerp(y0, y1, v / nv);
      const x = ex + rx * (f - 0.5) * w, z = ez + rz * (f - 0.5) * w;
      const d = u > 0 && u < nu && v > 0 && v < nv ? (vnoise(x * 0.9, y * 0.8, z * 0.9) - 0.35) * amp * 2 : 0;
      return [x + nx * d, y, z + nz * d];
    };
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) G.quad(P(u, v), P(u + 1, v), P(u + 1, v + 1), P(u, v + 1));
  }
  function carvedFace(ex, ez, nx, nz, w, ya, yb) {
    if (carveHit) return;
    const G = acc('rock', 4), rx = nz, rz = -nx, nu = Math.max(1, Math.round(w / (S.carveStep || 0.5))), ROW = S.carveRow || 1;
    const level = (y0, y1) => { const v = [y0]; for (let y = Math.floor(y0 / ROW) * ROW + ROW; y < y1 - 0.2; y += ROW) if (y > y0 + 0.2) v.push(y); v.push(y1); return v; };
    const same = Math.abs(ya[0] - yb[0]) < 0.01 && Math.abs(ya[1] - yb[1]) < 0.01;
    // 左右で高さが同じ面は、世界の高さ ROW m ごとの段（となりの面とそろう）。斜めの面（階段のわき）は、等分
    const rows = same ? level(ya[0], ya[1]).map(y => [y, y]) : (() => { const n = Math.max(1, Math.ceil(Math.max(ya[1] - ya[0], yb[1] - yb[0]) / 1)); return Array.from({ length: n + 1 }, (_, v) => [lerp(ya[0], ya[1], v / n), lerp(yb[0], yb[1], v / n)]); })();
    const P = (u, v) => { const f = u / nu, x = ex + rx * (f - 0.5) * w, z = ez + rz * (f - 0.5) * w; return [x, lerp(rows[v][0], rows[v][1], f), z]; };
    for (let u = 0; u < nu; u++) for (let v = 0; v < rows.length - 1; v++) G.quad(P(u, v), P(u + 1, v), P(u + 1, v + 1), P(u, v + 1));
  }
  // 彫る岩山の、塊の上面（carveStep m ごとに割る。ふちは崖の面の頂点とそろう）
  //   まわり 2 マスがみな同じ高さの塊のマス（ふちから遠く、ほとんど動かない）は、割らずに 1 枚
  const plainTop = (c, r, y) => { for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const j = T.idx(c + dc, r + dr); if (j >= 0 && (kind[j] > K.WINDOW || Math.abs(T.top[j] - y) > 0.01)) return false; } return true; };
  const carvedTop = (y, x0, z0, x1, z1, c, r) => {
    if (carveHit) return;
    const st = S.carveStep || 0.5, G = acc('top', 16), one = plainTop(c, r, y), n = one ? 1 : Math.round((x1 - x0) / st), m = one ? 1 : Math.round((z1 - z0) / st);
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) {
      const xa = lerp(x0, x1, a / n), xb = lerp(x0, x1, (a + 1) / n), za = lerp(z0, z1, b / m), zb = lerp(z0, z1, (b + 1) / m);
      G.quad([xa, y, zb], [xb, y, zb], [xb, y, za], [xa, y, za]);
    }
  };
  // 屋外の壁の上端：雪が張り出す
  const snowLip = (ex, ez, nx, nz, w, y) => acc('cap').slab(ex, ez, nx, nz, w, y - 0.08, y + 0.14, 0.26);

  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, k = kind[i];
    const x0 = X(c), x1 = X(c + 1), z0 = Zc(r), z1 = Zc(r + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // 床（橋は板張り。下に川が流れる）
    if (T.bridge[i] && S.cavern) { /* 洞窟の橋は ZoneKit.caveBridge */ } else if (T.bridge[i]) {
      const y = T.h[i];
      acc('wood', 4).box(x0, y - 0.22, z0, x1, y, z1, 'b');
      // 川（zone.river）の橋：下は、くぼんだ地面（水面は川の水面）
      if (T.pond && dented(c, r)) dentSurf(acc('floor', 16), i, x0, z0, x1, z1);
      else { flat('water', y - 0.45, x0, z0, x1, z1, 8); flat('bed', y - 1.25, x0, z0, x1, z1, 8); }
    } else if (k === K.FLOOR && dented(c, r)) dentSurf(acc('floor', lots ? 5 : 16), i, x0, z0, x1, z1);
    else if (k === K.FLOOR || k === K.DOOR || k === K.EXIT) acc('floor', lots ? 5 : 16).quad([x0, T.h[i], z1], [x1, T.h[i], z1], [x1, T.h[i], z0], [x0, T.h[i], z0]);
    if (k === K.LIFT) { const y = T.lifts[T.liftOf[i]].levels[0] - 0.45; acc('pit').quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]); }
    if (floats(i)) underside(i, x0, z0, x1, z1);
    // 水面：底と、壁・地図の端に面した側面（屋内は天井も）
    if (T.water[i]) {
      const y = T.cap[i];
      flat('water', y, x0, z0, x1, z1, 8); flat('bed', y - 0.8, x0, z0, x1, z1, 8);
      DIR4.forEach(([dc, dr]) => {
        const j = T.idx(c + dc, r + dr), ex = cx + dc * CELL / 2, ez = cz + dr * CELL / 2;
        if (j < 0) { if (open) rockFace('rock', ex, ez, dc, dr, CELL, [EDGE, y], [EDGE, y], 0); }
        else if (!open && kind[j] <= K.WINDOW && !T.water[j]) rockFace('rock', ex, ez, -dc, -dr, CELL, [y - 0.9, T.ceilOf(i)], [y - 0.9, T.ceilOf(i)], 0.4);
      });
      if (hasRoof(i)) acc('ceil', 4).quad([x0, T.ceilOf(i), z0], [x1, T.ceilOf(i), z0], [x1, T.ceilOf(i), z1], [x0, T.ceilOf(i), z1]);
      continue;
    }
    // 木立：地面は床と同じ草地。低いとなり（道・水面・別の高さ）に向いた土の崖
    if (flora && k <= K.WINDOW) {
      const y = T.cap[i];
      acc('floor', 16).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
      DIR4.forEach(([dc, dr]) => {
        const j = T.idx(c + dc, r + dr), ex = cx + dc * CELL / 2, ez = cz + dr * CELL / 2;
        const A = [ex - dr * CELL / 2, ez + dc * CELL / 2], B = [ex + dr * CELL / 2, ez - dc * CELL / 2];
        const low = p => j < 0 ? EDGE : walk(j) ? hAt(j, p[0] + dc * 0.02, p[1] + dr * 0.02) : kind[j] === K.VOID ? ABYSS : T.cap[j];
        // くぼんだ床（川・池）に向いた面は、床の面と同じ 8 つに割って、くぼみの形にそって下ろす（1 枚だと、まん中に床との隙間ができる）
        const n = j >= 0 && kind[j] === K.FLOOR && dented(c + dc, r + dr) ? 8 : 1;
        let drawn = false;
        for (let s = 0; s < n; s++) {
          const pa = [lerp(A[0], B[0], s / n), lerp(A[1], B[1], s / n)], pb = [lerp(A[0], B[0], (s + 1) / n), lerp(A[1], B[1], (s + 1) / n)];
          let la = low(pa), lb = low(pb);
          // 階段のわき：面は階段のいちばん下まで下ろす。段は箱で斜面より低いところがあり、
          // また上の段は片方の端が崖の上と同じ高さになるので、斜面に合わせると隙間や面の抜けができる
          if (j >= 0 && kind[j] === K.STAIR) la = lb = T.h[j] - 0.02;
          if (Math.max(la, lb) > y - 0.05) continue;
          rockFace('rock', (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, dc, dr, CELL / n, [la, y], [lb, y], j < 0 ? 0 : 0.3); drawn = true;
        }
        if (drawn && j >= 0 && walk(j)) snowLip(ex, ez, dc, dr, CELL, y);
      });
      continue;
    }
    // 町の敷地：石敷きの地面と、低いとなりに向いた石の擁壁（上端に笠石）。建物は区画の組み立てで建てる
    if (lots && k <= K.WINDOW) {
      const y = T.cap[i];
      acc('stone', 4).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
      DIR4.forEach(([dc, dr]) => {
        const j = T.idx(c + dc, r + dr), ex = cx + dc * CELL / 2, ez = cz + dr * CELL / 2;
        const lo = j < 0 ? EDGE : walk(j) ? Math.min(hAt(j, ex - dr * 0.9 + dc * 0.02, ez + dc * 0.9 + dr * 0.02), hAt(j, ex + dr * 0.9 + dc * 0.02, ez - dc * 0.9 + dr * 0.02)) : kind[j] === K.VOID ? ABYSS : T.water[j] ? T.cap[j] - 0.8 : T.cap[j];
        if (lo > y - 0.05) return;
        acc('stone', 4).wall(ex, ez, dc, dr, CELL, lo, y);
        if (j >= 0 && walk(j)) snowLip(ex, ez, dc, dr, CELL, y);
      });
      continue;
    }
    // 屋外の壁の塊：上面の雪と、隣の塊より高い部分の側面
    if (open && k <= K.WINDOW) {
      const y = T.top[i];
      if (S.carve) carvedTop(y, x0, z0, x1, z1, c, r);
      else (S.capFloor ? acc('floor', 16) : acc('cap', 4)).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
      DIR4.forEach(([dc, dr]) => {
        const j = T.idx(c + dc, r + dr), lo = j < 0 ? y - wallH - 6 : T.top[j];   // 地図の外側は下まで
        if (j >= 0 && (kind[j] > K.WINDOW || lo >= y - 0.01)) return;
        const ex = cx + dc * CELL / 2, ez = cz + dr * CELL / 2;
        if (style === 'town' || style === 'palace') { acc('wall', 4).wall(ex, ez, dc, dr, CELL, lo, y); snowLip(ex, ez, dc, dr, CELL, y); }
        else rockFace('rock', ex, ez, dc, dr, CELL, [lo, y], [lo, y], 0.35);
      });
      continue;
    }
    // 天井（屋内・区画間の籠）
    if (hasRoof(i) && (walk(i) && k !== K.DOOR || k === K.VOID)) {
      const y = T.ceilOf(i);
      acc('ceil', 4).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
      if (style === 'station') {
        if (c % 3 === 1 && r % 3 === 1) acc('lamp').quad([cx - 0.7, y - 0.05, cz - 0.7], [cx + 0.7, y - 0.05, cz - 0.7], [cx + 0.7, y - 0.05, cz + 0.7], [cx - 0.7, y - 0.05, cz + 0.7]);
        if (r % 4 === 0) acc('trim').box(x0, y - 0.45, z0 - 0.15, x1, y, z0 + 0.15, 't');
      } else if (style === 'mine' && !cabinRoom(i) && !S.cavern) {
        if (r % 3 === 0) acc('wood').box(x0, y - 0.55, z0 - 0.22, x1, y, z0 + 0.22, 't');   // 坑木の梁
        if (c % 4 === 2 && r % 4 === 2) { acc('iron').box(cx - 0.02, y - 1.1, cz - 0.02, cx + 0.02, y, cz + 0.02, 't'); acc('lamp').box(cx - 0.16, y - 1.5, cz - 0.16, cx + 0.16, y - 1.1, cz + 0.16, ''); }
      } else if (style === 'palace' && !cabinRoom(i)) {
        if (r % 4 === 0) acc('wall2', 4).box(x0, y - 0.6, z0 - 0.25, x1, y, z0 + 0.25, 't');   // 格天井の梁
        if (S.masonry || S.gothic) { if (c % 4 === 0) acc('wall2', 4).box(x0 - 0.2, y - 0.42, z0, x0 + 0.2, y, z1, 't'); }
        else if (c % 4 === 2 && r % 4 === 2) acc('glowSoft').quad([cx - 0.9, y - 0.03, cz - 0.9], [cx + 0.9, y - 0.03, cz - 0.9], [cx + 0.9, y - 0.03, cz + 0.9], [cx - 0.9, y - 0.03, cz + 0.9]);
      }
    }
    if (!walk(i) && k !== K.VOID) continue;
    if (rootRamp(i)) continue;
    // 四方の辺
    DIR4.forEach(([dc, dr]) => {
      const j = T.idx(c + dc, r + dr), nk = j < 0 ? K.SOLID : kind[j];
      // 辺の中心と両端（法線は i の内側を向く）
      const ex = cx + dc * CELL / 2, ez = cz + dr * CELL / 2, nx = -dc, nz = -dr;
      const rx = nz, rz = -nx, pa = [ex - rx * CELL / 2, ez - rz * CELL / 2], pb = [ex + rx * CELL / 2, ez + rz * CELL / 2];
      const pull = (p, s = 0.02) => [p[0] + nx * s, p[1] + nz * s];
      const wallTop = j2 => open && j2 >= 0 && kind[j2] <= K.WINDOW ? T.top[j2] : open ? T.h[i] + wallH : T.ceilOf(i);
      if (k === K.VOID) {
        if (nk <= K.WINDOW) { const tp = wallTop(j); if (style === 'station' || style === 'palace' || style === 'town') acc('cliff', 4).wall(ex, ez, nx, nz, CELL, ABYSS, tp); else rockFace('rock', ex, ez, nx, nz, CELL, [ABYSS, tp], [ABYSS, tp], 0.5); }
        return;
      }
      const yA = hAt(i, ...pull(pa)), yB = hAt(i, ...pull(pb)), top = wallTop(j);
      let base = Math.min(yA, yB);
      // くぼんだ床（川・池）：辺のまん中のほうが低いことがあるので、壁は辺のいちばん低いところから立てる（床より下は地面にかくれる）
      if (nk <= K.WINDOW && T.hasDents && dented(c, r)) for (let s = 1; s < 8; s++) base = Math.min(base, hAt(i, ...pull([lerp(pa[0], pb[0], s / 8), lerp(pa[1], pb[1], s / 8)])));
      if (nk <= K.WINDOW) {
        // 出入口の外側（隔壁扉）とエレベーターの籠の内壁は別に作る
        if (k === K.EXIT && !T.exits[T.ch[i]].cabin && T.exits[T.ch[i]].nx === dc * -1 && T.exits[T.ch[i]].nz === dr * -1) return;
        // 水辺：橋は欄干、岸は水面の下まで続く土の斜面
        if (j >= 0 && T.water[j]) {
          if (T.bridge[i]) railing(pa, pb, yA, yB, nx, nz, lots ? 'iron' : 'wood');
          else if (lots) { acc('stone', 4).wall(ex, ez, dc, dr, CELL, T.cap[j] - 0.8, Math.min(yA, yB)); snowLip(ex, ez, -nx, -nz, CELL, Math.min(yA, yB)); railing(pa, pb, yA, yB, nx, nz); }   // 町の運河：石の護岸と手すり
          else rockFace('rock', ex, ez, dc, dr, CELL, [T.cap[j] - 0.8, yB], [T.cap[j] - 0.8, yA], 0.15);
          return;
        }
        // 地図の端までくぼんだ床（川の流れ出るところ）：くぼみの断面を土の面でふさぐ
        if (j < 0 && open && T.hasDents && dented(c, r)) {
          const N = 8, w = CELL / N;
          for (let s = 0; s < N; s++) {
            const fa = s / N - 0.5, fb = fa + 1 / N, mx = ex + rx * (fa + fb) / 2 * CELL, mz = ez + rz * (fa + fb) / 2 * CELL;
            const ya = hAt(i, ...pull([ex + rx * fa * CELL, ez + rz * fa * CELL])), yb = hAt(i, ...pull([ex + rx * fb * CELL, ez + rz * fb * CELL]));
            if (Math.min(ya, yb) < T.h[i] - 0.02) rockFace('rock', mx, mz, nx, nz, w, [EDGE - 1, ya], [EDGE - 1, yb], 0);
          }
          return;
        }
        if (flora || lots) return;   // 木立の側（崖）は木立のマスで、町の敷地の側は建物で作る
        if (nk === K.WINDOW) wallWindow(ex, ez, nx, nz, base, top, c, r, dc, dr);
        else wallFace(ex, ez, nx, nz, base, top, c, r, dc, dr, k, yA, yB);
        return;
      }
      if (nk === K.DOOR || k === K.DOOR) return;
      let yA2 = hAt(j, pa[0] - nx * 0.02, pa[1] - nz * 0.02), yB2 = hAt(j, pb[0] - nx * 0.02, pb[1] - nz * 0.02);
      // 川（zone.river）の橋のわき：下は川なので壁を作らず、くぼんだ側に木の欄干と、川底に立てた杭（辺のまん中に一本）
      if (T.bridge[i] && !T.bridge[j] && T.pond && T.pond.lines.length) {
        if (Math.min(yA2, yB2) >= Math.min(yA, yB) - 0.3) return;
        railing(pa, pb, yA, yB, nx, nz, 'wood');
        const px = ex + nx * 0.16, pz = ez + nz * 0.16, bed = T.soilAt(px, pz);
        if (bed < T.h[i] - 0.3) acc('wood', 4).box(px - 0.11, bed - 0.3, pz - 0.11, px + 0.11, T.h[i] - 0.2, pz + 0.11);
        return;
      }
      if (rootRamp(j)) { yA2 = yB2 = ABYSS; }   // 根の坂は段を作らないので、坂のつけ根の崖も、奈落のふちと同じに下まで
      if ((nk === K.VOID || rootRamp(j)) && floats(i)) { yA2 = yA - FLOAT_D; yB2 = yB - FLOAT_D; }   // 浮かぶ岩盤の側面は、板の厚みだけ
      // 部屋の境目（天井の高さが違う）：高い部屋の側に下がり壁
      if (hasRoof(i) || hasRoof(j)) {
        const ti = hasRoof(i) ? T.ceilOf(i) : 1e4, tj = hasRoof(j) ? T.ceilOf(j) : 1e4;
        if (tj < ti - 0.05) acc({ station: 'wall', town: 'wall', palace: 'wall2' }[style] || 'rock', 4).wall(ex, ez, nx, nz, CELL, tj, Math.min(ti, tj + wallH));
      }
      // 段差：高い側から低い側を見下ろす面と、高い側の手すり
      const dA = yA - yA2, dB = yB - yB2;
      if (Math.max(dA, dB) <= STEP) return;
      if (k === K.LIFT || nk === K.LIFT) return;                 // 昇降機のまわりは別に作る
      if (k === K.STAIR && nk !== K.VOID && Math.min(yA2, yB2) >= T.h[i] - 0.01) { railing(pa, pb, yA, yB, nx, nz); return; }
      cliffFace(ex, ez, nx, nz, yA, yB, yA2, yB2);
      // 根の橋のたもとには柵を立てない。zone.voidRail === false の区画（樹の地下）は、奈落のふちにも立てない
      if (nk === K.VOID && (T.rootBridge[j] || zone.voidRail === false)) return;
      railing(pa, pb, yA, yB, nx, nz);
    });
  }

  // 彫る岩山：崖の根もとの床を、崖の中へ 1.4m のばす（崖の面がへこんでも、根もとに地面が見える）。法線 (nx, nz) は床の側
  function skirt(ex, ez, nx, nz, yA, yB) {
    const rx = nz, rz = -nx, h = CELL / 2, d = 1.4;
    const a = [ex - rx * h, yA - 0.01, ez - rz * h], b = [ex + rx * h, yB - 0.01, ez + rz * h];
    const b2 = [b[0] - nx * d, yB - 0.01, b[2] - nz * d], a2 = [a[0] - nx * d, yA - 0.01, a[2] - nz * d];
    // 上向きになる順に（quad の法線は対角線どうしの外積）
    const ny = (b2[2] - a[2]) * (a2[0] - b[0]) - (b2[0] - a[0]) * (a2[2] - b[2]);
    if (ny > 0) acc('floor', 16).quad(a, b, b2, a2); else acc('floor', 16).quad(a2, b2, b, a);
  }
  // 段差の面（低い側を向く）と上端の縁
  function cliffFace(ex, ez, nx, nz, yA, yB, yA2, yB2) {
    const flat = Math.abs(yA - yB) < 0.01, top = Math.max(yA, yB);
    if ((style === 'cliff' || style === 'mine') && !S.cake) rockFace('rock', ex, ez, -nx, -nz, CELL, [yB2, yB], [yA2, yA], 0.3);
    else acc(style === 'town' ? 'stone' : 'cliff', 4).wall(ex, ez, -nx, -nz, CELL, 0, 0, 0, [yB2, yB], [yA2, yA]);
    if (style === 'station') {
      if (flat) { acc('trim').slab(ex, ez, -nx, -nz, CELL, yA - 0.45, yA, 0.08); acc('glow').slab(ex, ez, -nx, -nz, CELL, yA - 0.62, yA - 0.54, 0.04); }
      else acc('glow').wall(ex, ez, -nx, -nz, CELL, 0, 0, 0.03, [yB - 0.16, yB - 0.08], [yA - 0.16, yA - 0.08]);
    } else if (style === 'palace') {
      if (flat && (S.masonry || S.gothic)) { acc('wall2', 4).slab(ex, ez, -nx, -nz, CELL, yA - 0.4, yA, 0.12); if (S.gothic) acc('bead').slab(ex, ez, -nx, -nz, CELL, yA - 0.47, yA - 0.42, 0.07); }
      else if (flat) { acc('wall2', 4).slab(ex, ez, -nx, -nz, CELL, yA - 0.5, yA, 0.12); acc('glow').slab(ex, ez, -nx, -nz, CELL, yA - 0.62, yA - 0.56, 0.06); }
    } else if (style === 'mine') {
      if (flat && !S.cavern) acc('wood').slab(ex, ez, -nx, -nz, CELL, yA - 0.35, yA, 0.12);
    } else if (flat && !S.capFloor) snowLip(ex, ez, -nx, -nz, CELL, top);   // 崖の上が床の模様の区画（capFloor）は、緑の縁をつけない
  }
  // 壁の面
  function wallFace(ex, ez, nx, nz, y0, top, c, r, dc, dr, k, yA, yB) {
    const along = dr ? c : r, slope = k === K.STAIR && Math.abs(yA - yB) > 0.01;
    const px = dr ? X(c) : ex, pz = dr ? ez : Zc(r);   // 付け柱の位置（辺の端）
    const pc = c - (dr ? 1 : 0), pr = r - (dc ? 1 : 0), pi = T.idx(pc, pr), pj = T.idx(pc + dc, pr + dr);
    const straight = walk(pi) && pj >= 0 && kind[pj] <= K.WINDOW && Math.abs(T.h[pi] - y0) < 0.05 && k !== K.LIFT;
    if (style === 'station') return wallPanel(ex, ez, nx, nz, y0, top, c, r, dc, dr, k, yA, yB);
    const lo = slope ? T.h[T.idx(c, r)] - 0.02 : y0;
    if (style === 'cliff' || style === 'mine') {
      // 彫る岩山で、となりの岩が床より低いとき（見晴らし台のふちなど）：床のふちから下の岩の上まで、外を向いた崖の面
      if (S.carve && top < Math.min(yA, yB) - 0.05) { rockFace('rock', ex, ez, -nx, -nz, CELL, [top, yB], [top, yA]); return; }
      rockFace('rock', ex, ez, nx, nz, CELL, [lo - 0.3, top], [lo - 0.3, top], style === 'mine' ? 0.45 : 0.55);
      if (S.carve && !slope && top > Math.max(yA, yB) + 0.3) skirt(ex, ez, nx, nz, yA, yB);   // 床より低い岩（見晴らし台のふちなど）にはのばさない（浮いた板になる）
      if (style === 'cliff' && !S.capFloor) snowLip(ex, ez, nx, nz, CELL, top);
      if (style === 'mine' && straight && along % 3 === 0 && !S.cavern) {      // 坑木の柱と、壁のランタン
        acc('wood').slab(px, pz, nx, nz, 0.4, y0, top, 0.42);
        if (along % 6 === 0) { acc('iron').slab(ex, ez, nx, nz, 0.06, y0 + 2.6, y0 + 2.7, 0.45); acc('lamp').slab(ex, ez, nx, nz, 0.26, y0 + 2.15, y0 + 2.55, 0.5, 0.2); }
      }
      return;
    }
    // 町（石の土台＋漆喰の外壁）と宮殿（大理石）
    acc('wall', 4).wall(ex, ez, nx, nz, CELL, lo, top);
    if (slope) { acc(style === 'town' ? 'stone' : 'wall2', 4).wall(ex, ez, nx, nz, CELL, 0, 0, 0.05, [yA - 0.05, yA + 0.5], [yB - 0.05, yB + 0.5]); return; }
    if (style === 'town') {
      acc('stone', 4).slab(ex, ez, nx, nz, CELL, y0, y0 + 0.9, 0.1);
      acc('trim').slab(ex, ez, nx, nz, CELL, top - 0.4, top - 0.05, 0.22);
      snowLip(ex, ez, nx, nz, CELL, top);
      if (S.facade === 'stone' && along % 2 === 0) {   // 城壁の狭間
        const mx = ex - nx * 0.5, mz = ez - nz * 0.5;
        acc('wall', 4).box(mx - 0.5, top, mz - 0.5, mx + 0.5, top + 1.1, mz + 0.5, 'b');
        acc('cap').box(mx - 0.55, top + 1.1, mz - 0.55, mx + 0.55, top + 1.22, mz + 0.55, 'b');
      }
      if (straight && along % 5 === 2) { acc('iron').slab(ex, ez, nx, nz, 0.06, y0 + 3.3, y0 + 3.4, 0.5); acc('lamp').slab(ex, ez, nx, nz, 0.3, y0 + 2.9, y0 + 3.3, 0.55, 0.15); }
    } else if (S.masonry) ruinWallTrim(acc, ex, ez, nx, nz, y0, top, straight && along % 4 === 0 && !(zone.notes || []).some(n => Math.hypot(n.at[0] - px, n.at[1] - pz) < 4.6) ? [px, pz] : null, view.ruin);   // 壁画のうしろには、付け柱を立てない
    else if (S.gothic) gothicWallTrim(acc, ex, ez, nx, nz, y0, top, straight && along % 4 === 0 && !(zone.notes || []).some(n => Math.hypot(n.at[0] - px, n.at[1] - pz) < 2.4) ? [px, pz] : null, open);
    else {   // palace
      acc('wall2', 4).slab(ex, ez, nx, nz, CELL, y0, y0 + 0.55, 0.12);
      acc('glow').slab(ex, ez, nx, nz, CELL, y0 + 0.55, y0 + 0.6, 0.08);
      const cy = Math.min(top - 0.6, y0 + 6.2);
      acc('wall2', 4).slab(ex, ez, nx, nz, CELL, cy, cy + 0.45, 0.18);
      acc('glowSoft').slab(ex, ez, nx, nz, CELL, cy - 0.06, cy, 0.1);
      if (straight && along % 4 === 0) { acc('wall2', 4).slab(px, pz, nx, nz, 0.9, y0, cy, 0.34); acc('glow').slab(px, pz, nx, nz, 0.12, y0 + 0.9, cy - 0.5, 0.36); }
    }
  }
  // 宇宙ステーションの壁パネル：幅木・光の帯・付け柱
  function wallPanel(ex, ez, nx, nz, y0, top, c, r, dc, dr, k, yA, yB) {
    const W = acc('wall', 4), trim = acc('trim'), glow = acc('glow');
    if (k === K.STAIR && Math.abs(yA - yB) > 0.01) {
      W.wall(ex, ez, nx, nz, CELL, T.h[T.idx(c, r)] - 0.02, top);
      trim.wall(ex, ez, nx, nz, CELL, 0, 0, 0.04, [yA - 0.05, yA + 0.3], [yB - 0.05, yB + 0.3]);
      glow.wall(ex, ez, nx, nz, CELL, 0, 0, 0.05, [yA + 0.3, yA + 0.36], [yB + 0.3, yB + 0.36]);
      return;
    }
    W.wall(ex, ez, nx, nz, CELL, y0, top);
    trim.slab(ex, ez, nx, nz, CELL, y0, y0 + 0.32, 0.08);
    glow.slab(ex, ez, nx, nz, CELL, y0 + 0.32, y0 + 0.38, 0.05);
    glow.slab(ex, ez, nx, nz, CELL, y0 + 3.0, y0 + 3.07, 0.04);
    if (top - y0 > 5.5) {
      trim.slab(ex, ez, nx, nz, CELL, y0 + 4.4, y0 + 4.9, 0.14);
      acc('wall2', 4).wall(ex, ez, nx, nz, CELL, y0 + 4.9, top, 0.01);
    }
    if (k !== K.STAIR && k !== K.LIFT) {
      const rx = nz, rz = -nx, fx = ex + nx * 0.42, fz = ez + nz * 0.42, gx = ex + nx * 0.5, gz = ez + nz * 0.5;
      acc('glowSoft').quad([fx - rx, y0 + 0.02, fz - rz], [gx - rx, y0 + 0.02, gz - rz], [gx + rx, y0 + 0.02, gz + rz], [fx + rx, y0 + 0.02, fz + rz]);
    }
    const along = dr ? c : r;
    if (along % 4 === 0 && k !== K.LIFT) {
      const px = dr ? X(c) : ex, pz = dr ? ez : Zc(r);
      const pc = c - (dr ? 1 : 0), pr = r - (dc ? 1 : 0), pi = T.idx(pc, pr), pj = T.idx(pc + dc, pr + dr);
      if (walk(pi) && pj >= 0 && kind[pj] === K.SOLID && Math.abs(T.h[pi] - y0) < 0.05) {
        trim.slab(px, pz, nx, nz, 0.7, y0, top, 0.32);
        glow.slab(px, pz, nx, nz, 0.1, y0 + 0.6, top - 0.6, 0.34);
      }
    }
  }
  // 窓：腰壁・ガラス・縦桟・欄間
  function wallWindow(ex, ez, nx, nz, y0, top, c, r) {
    if (S.gothic) return gothicWindow(acc, ex, ez, nx, nz, y0, top, view.gothic);
    const winTop = Math.min(top - 0.9, y0 + 7.5), W = acc('wall', 4), trim = acc(style === 'palace' ? 'wall2' : 'trim', 4);
    W.wall(ex, ez, nx, nz, CELL, y0, y0 + 0.75);
    trim.slab(ex, ez, nx, nz, CELL, y0 + 0.75, y0 + 0.85, 0.25);
    acc('glow').slab(ex, ez, nx, nz, CELL, y0 + 0.85, y0 + 0.9, 0.2);
    acc('glass').wall(ex, ez, nx, nz, CELL, y0 + 0.85, winTop, -0.3);
    W.wall(ex, ez, nx, nz, CELL, winTop, top);
    trim.slab(ex, ez, nx, nz, CELL, winTop - 0.12, winTop, 0.2);
    const rx = nz, rz = -nx;
    for (const s of [-1, 1]) trim.slab(ex + rx * s * (CELL / 2 - 0.08), ez + rz * s * (CELL / 2 - 0.08), nx, nz, 0.16, y0 + 0.85, winTop, 0.12, -0.3);
  }
  // 手すり：ガラス（ステーション）／氷の欄干（宮殿）／鉄柵（町）／木の柵（崖・坑道）
  function railing(pa, pb, ya, yb, nx, nz, kindOf = S.rail) {
    if (kindOf === 'none' || S.cavern) return;
    const ins = 0.12, a = [pa[0] + nx * ins, pa[1] + nz * ins], b = [pb[0] + nx * ins, pb[1] + nz * ins];
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const bar = (key, h0, h1) => { acc(key, 4).wall(mx, mz, nx, nz, CELL, 0, 0, 0.03, [ya + h0, ya + h1], [yb + h0, yb + h1]); acc(key, 4).wall(mx, mz, -nx, -nz, CELL, 0, 0, 0.03, [yb + h0, yb + h1], [ya + h0, ya + h1]); };
    const post = (key, p, y, w, h) => acc(key, 4).box(p[0] - w, y, p[1] - w, p[0] + w, y + h, p[1] + w);
    if (kindOf === 'glass' || kindOf === 'ice') {
      acc('rail').wall(mx, mz, nx, nz, CELL, 0, 0, 0, [ya + 0.05, ya + 1.0], [yb + 0.05, yb + 1.0]);
      bar('glow', 1.0, 1.08);
      for (const [p, y] of [[a, ya], [b, yb]]) post(kindOf === 'ice' ? 'wall2' : 'trim', p, y, kindOf === 'ice' ? 0.09 : 0.05, 1.1);
    } else if (kindOf === 'stone') {   // 石の柱と手すりに、鉄の細い縦棒（魔王城）
      bar('wall2', 0.92, 1); bar('bead', 0.9, 0.92); bar('wall2', 0.02, 0.14);
      for (let k = 0; k < 7; k++) post(k ? 'iron' : 'wall2', [lerp(a[0], b[0], k / 7), lerp(a[1], b[1], k / 7)], lerp(ya, yb, k / 7), k ? 0.018 : 0.09, k ? 0.92 : 1.08);
    } else if (kindOf === 'iron') {
      bar('iron', 1.0, 1.07); bar('iron', 0.12, 0.18);
      for (const f of [0, 0.25, 0.5, 0.75]) { const y = lerp(ya, yb, f); post('iron', [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], y, f ? 0.02 : 0.05, 1.05); }
      bar('cap', 1.07, 1.12);
    } else {   // 木の柵
      bar('wood', 0.95, 1.08); bar('wood', 0.45, 0.56);
      for (const [p, y] of [[a, ya], [b, yb]]) post('wood', p, y - 0.1, 0.07, 1.2);
    }
  }

  // 階段：段ごとの箱（ステーションと宮殿は光る段鼻）
  const stairSeen = new Uint8Array(kind.length);
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] !== K.STAIR || stairSeen[i] || rootRamp(i)) continue;
    const ch = T.ch[i], cells = T.flood(i, k => kind[k] === K.STAIR && T.ch[k] === ch && !stairSeen[k], k => { stairSeen[k] = 1; });
    const b = T.bounds(cells), s = T.stairs.get(i), steps = Math.max(2, Math.round(Math.abs(s.h1 - s.h0) / 0.3));
    const base = Math.min(s.h0, s.h1) - 0.02, nose = !S.masonry && !S.gothic && (style === 'station' || style === 'palace');
    for (let n = 0; n < steps; n++) {
      const t0 = n / steps, t1 = (n + 1) / steps, y = s.h0 + (s.h1 - s.h0) * (n + 0.5) / steps;
      const a0 = s.start + s.up * s.len * t0, a1 = s.start + s.up * s.len * t1;
      const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      const X0 = b.c0 * CELL - T.hw, X1 = (b.c1 + 1) * CELL - T.hw, Z0 = b.r0 * CELL - T.hd, Z1 = (b.r1 + 1) * CELL - T.hd;
      const f = s.up < 0 ? hi : lo;   // 段鼻（下の段の側）
      if (s.axis === 'z') {
        acc('step', 4).box(X0, base, lo, X1, y, hi);
        if (S.masonry || S.gothic) acc('wall2', 4).box(X0, y - 0.09, f - 0.07, X1, y + 0.004, f + 0.07, 'b');   // 段のふちの石
        if (nose) acc('glowSoft').box(X0 + 0.1, y - 0.04, f - 0.03, X1 - 0.1, y + 0.005, f + 0.03, 'b');
      } else {
        acc('step', 4).box(lo, base, Z0, hi, y, Z1);
        if (S.masonry || S.gothic) acc('wall2', 4).box(f - 0.07, y - 0.09, Z0, f + 0.07, y + 0.004, Z1, 'b');
        if (nose) acc('glowSoft').box(f - 0.03, y - 0.04, Z0 + 0.1, f + 0.03, y + 0.005, Z1 - 0.1, 'b');
      }
    }
  }

  // 扉（D）：上の壁と扉板。ステーションは左右に滑り、それ以外は観音開き
  //   笑顔の塔はサーカス小屋の扉（circus）、楽屋の階は裏方の木の扉（backstage。区画の door で決める）。まわりの飾りは towerFrame にまとめる
  //   区画の starDoors（扉のまん中の [x, z]）は楽屋の入口で、扉に金の星をつける
  //   古代遺跡は世界樹を彫った石の扉（ruin）
  const doorLook = zone.door || S.door, circus = doorLook === 'circus', backstage = doorLook === 'backstage', ruin = doorLook === 'ruin', towerFrame = {};
  const starDoor = d => (zone.starDoors || []).some(([x, z]) => Math.abs(x - d.x) < 1.5 && Math.abs(z - d.z) < 1.5);
  const doorMat = style === 'station' ? new THREE.MeshStandardMaterial({ color: '#3a4266', metalness: 0.7, roughness: 0.3 })
    : style === 'palace' ? new THREE.MeshStandardMaterial({ color: '#e8eef8', map: marbleTex(), metalness: 0.2, roughness: 0.35 })
    : new THREE.MeshStandardMaterial({ color: '#8a6040', map: woodTex(), metalness: 0, roughness: 0.85 });
  const doors = T.doors.map(d => {
    const X0 = d.c0 * CELL - T.hw, X1 = (d.c1 + 1) * CELL - T.hw, Z0 = d.r0 * CELL - T.hd, Z1 = (d.r1 + 1) * CELL - T.hd;
    let top = 0;
    if (open) d.cells.forEach(i => { const c = T.colOf(i), r = T.rowOf(i); DIR4.forEach(([dc, dr]) => { const j = T.idx(c + dc, r + dr); if (j >= 0 && kind[j] <= K.WINDOW) top = Math.max(top, T.top[j]); }); });
    else d.cells.forEach(i => { top = Math.max(top, T.ceilOf(i)); });
    if (!top) top = d.h + wallH;
    const dh = Math.min(style === 'station' ? 4 : circus ? 4.4 : backstage ? 4 : ruin ? 5.2 : style === 'palace' ? 5.5 : 4.2, top - d.h - 0.5);
    acc(style === 'station' || style === 'palace' || style === 'town' ? 'wall' : 'rock', 4).box(X0, d.h + dh, Z0, X1, top, Z1, 't');
    if (open) { acc('cap', 4).box(X0, top, Z0, X1, top + 0.12, Z1, 'b'); }
    if (S.gothic) gothicDoorTrim(acc, d, X0, Z0, X1, Z1, dh, top, open);
    else if (!circus && !backstage && !ruin) acc(style === 'mine' ? 'wood' : style === 'palace' ? 'wall2' : 'trim', 4).box(X0 - 0.02, d.h + dh - 0.25, Z0 - 0.02, X1 + 0.02, d.h + dh, Z1 + 0.02, 't');
    const g = new THREE.Group(); g.position.set(d.x, d.h, d.z); if (!d.alongX) g.rotation.y = Math.PI / 2;
    scene.add(g);
    const w = d.alongX ? d.w : d.d;
    if (circus || backstage || ruin) (circus ? circusDoorFrame : backstage ? backstageDoorFrame : ruinDoorFrame)(towerFrame, g, w, d.alongX ? d.d : d.w, dh, top - d.h - dh, T);
    let panels, apply;
    if (S.door === 'slide') {
      panels = [-1, 1].map(s => {
        const p = new THREE.Group(); g.add(p);
        const m = new THREE.Mesh(new THREE.BoxGeometry(w / 2, dh, 0.22), doorMat); m.position.set(s * w / 4, dh / 2, 0); p.add(m);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, dh * 0.8, 0.24), mats.glow); strip.position.set(s * 0.12, dh / 2, 0); p.add(strip);
        const band = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.4, 0.1, 0.24), mats.glowSoft); band.position.set(s * w / 4, dh * 0.62, 0); p.add(band);
        return { p, s };
      });
      apply = o => panels.forEach(q => { q.p.position.x = q.s * o * (w / 2 - 0.1); });
    } else {
      // 観音開き：蝶番は両端、扉は奥（-Z）へ開く
      const band = style === 'palace' ? glowMat(line, 1.2) : mats.iron;
      panels = [-1, 1].map(s => {
        const p = new THREE.Group(); p.position.x = s * w / 2; g.add(p);
        if (circus) { p.add(circusDoorLeaf(w / 2 - 0.04, dh, s)); return { p, s }; }
        if (backstage) { p.add(backstageDoorLeaf(w / 2 - 0.04, dh, s, starDoor(d))); return { p, s }; }
        if (ruin) { p.add(ruinDoorLeaf(w / 2 - 0.04, dh, s)); return { p, s }; }
        if (S.heavy) { p.add(heavyDoorLeaf(w / 2 + 0.004, dh, s, null, S.heavy === true ? 'demon' : S.heavy)); return { p, s }; }
        const m = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.04, dh, 0.16), doorMat); m.position.set(-s * w / 4, dh / 2, 0); m.castShadow = true; p.add(m);
        for (const y of [0.25, 0.75]) { const bnd = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.1, 0.1, 0.19), band); bnd.position.set(-s * w / 4, dh * y, 0); p.add(bnd); }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 12), mats.iron); ring.position.set(-s * (w / 2 - 0.35), dh * 0.45, 0.1); p.add(ring);
        return { p, s };
      });
      apply = o => panels.forEach(q => { q.p.rotation.y = q.s * o * 1.5; });
    }
    return { ...d, g, panels, w, dh, apply };
  });
  placeDoorFrames(towerFrame, scene, ruin ? ruinDoorMats() : undefined);

  // 昇降機：床板・柱・枠・乗り場の柵（ステーションは光る近未来の昇降機、それ以外は鉄の籠と鎖）
  const cage = S.lift === 'cage';
  const lifts = T.lifts.map(L => {
    const lo = L.levels[0], hi = L.levels[L.levels.length - 1];
    const X0 = L.c0 * CELL - T.hw, X1 = (L.c1 + 1) * CELL - T.hw, Z0 = L.r0 * CELL - T.hd, Z1 = (L.r1 + 1) * CELL - T.hd;
    const tr = acc(cage ? 'iron' : 'trim', 4), gl = acc('glow');
    for (const [px, pz] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) {
      tr.box(px - 0.16, lo - 0.45, pz - 0.16, px + 0.16, hi + 3.6, pz + 0.16);
      if (!cage) { acc('glowSoft').box(px - 0.03, lo, pz - 0.17, px + 0.03, hi + 3.4, pz + 0.17, 'bt'); acc('glowSoft').box(px - 0.17, lo, pz - 0.03, px + 0.17, hi + 3.4, pz + 0.03, 'bt'); }
    }
    tr.box(X0 - 0.2, hi + 3.4, Z0 - 0.2, X1 + 0.2, hi + 3.8, Z1 + 0.2, '');
    if (!cage) gl.box(X0 + 0.2, hi + 3.35, Z0 + 0.2, X1 - 0.2, hi + 3.4, Z1 - 0.2, 't');
    else { tr.box(L.x - 0.12, hi + 3.8, Z0 - 0.2, L.x + 0.12, hi + 4.3, Z1 + 0.2, ''); }
    const shaft = acc(style === 'station' ? 'cliff' : style === 'palace' ? 'wall2' : style === 'town' ? 'stone' : 'rock', 4);
    const plat = new THREE.Group(); scene.add(plat);
    const pm = cage ? new THREE.MeshStandardMaterial({ color: '#8a6040', map: woodTex(), metalness: 0, roughness: 0.85 }) : new THREE.MeshStandardMaterial({ color: '#3d4466', metalness: 0.7, roughness: 0.3 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L.w - 0.08, 0.35, L.d - 0.08), pm); deck.position.y = -0.175; deck.receiveShadow = true; plat.add(deck);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(L.w - 0.3, 0.03, L.d - 0.3), cage ? mats.iron : mats.glowSoft); ring.position.y = 0.01; plat.add(ring);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(L.w - 0.5, 0.035, L.d - 0.5), pm); inner.position.y = 0.015; plat.add(inner);
    const arrows = [], chains = [];
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 3), mats.glow); a.rotation.set(-Math.PI / 2, 0, s > 0 ? 0 : Math.PI); a.scale.z = 0.15; a.position.set(0, 0.05, s * 0.4); plat.add(a); arrows.push(a);
    }
    if (cage) {
      // 鎖（床板から上の枠まで、長さは毎フレーム合わせる）と、隅のランタン
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), mats.iron); m.position.set(dx * (L.w / 2 - 0.3), 0.5, dz * (L.d / 2 - 0.3)); plat.add(m);
        chains.push({ m, top: hi + 3.4 });
      }
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), mats.lamp); lamp.position.set(L.w / 2 - 0.35, 1.3, -(L.d / 2 - 0.35)); plat.add(lamp);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), mats.iron); pole.position.set(L.w / 2 - 0.35, 0.65, -(L.d / 2 - 0.35)); plat.add(pole);
    }
    plat.position.set(L.x, L.y, L.z);
    const gates = [];
    const gateMat = cage ? mats.iron : mats.rail;
    for (const j of L.cells) {
      const c = T.colOf(j), r = T.rowOf(j);
      DIR4.forEach(([dc, dr]) => {
        const k = T.idx(c + dc, r + dr); if (k < 0 || !T.isFloorKind(kind[k]) && kind[k] !== K.STAIR) return;
        const hk = T.h[k], ex = T.cx(c) + dc * CELL / 2, ez = T.cz(r) + dr * CELL / 2;
        if (hk > lo + 0.05) shaft.wall(ex, ez, -dc, -dr, CELL, lo - 0.45, hk);
        let gm;
        if (cage) {   // 鉄格子の柵
          gm = new THREE.Group();
          for (const y of [-0.5, 0.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(CELL - 0.1, 0.06, 0.06), gateMat); b.position.y = y; gm.add(b); }
          for (let n = 0; n < 7; n++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 0.04), gateMat); b.position.x = -CELL / 2 + 0.15 + n * (CELL - 0.3) / 6; gm.add(b); }
        } else {
          gm = new THREE.Mesh(new THREE.BoxGeometry(CELL - 0.1, 1.05, 0.06), gateMat);
          const gt = new THREE.Mesh(new THREE.BoxGeometry(CELL - 0.1, 0.07, 0.1), mats.glow); gt.position.y = 0.55; gm.add(gt);
        }
        gm.position.set(ex + dc * 0.05, hk + 0.55, ez + dr * 0.05); if (dc) gm.rotation.y = Math.PI / 2;
        scene.add(gm); gates.push({ m: gm, y: hk });
      });
    }
    const update = () => chains.forEach(ch => { const len = Math.max(0.1, ch.top - L.y); ch.m.scale.y = len; ch.m.position.y = len / 2; });
    update();
    return { L, plat, arrows, gates, update };
  });

  // 土の道（,）：マスの形がそのまま出ないよう、ぼかした塗り絵を床に重ねる
  if (T.paint.some(v => v) && !S.masonry) {   // 遺跡の道は、石畳の草のうすさで見せる（buildRuin）
    const P = 16, cv = document.createElement('canvas'); cv.width = cols * P; cv.height = rows * P;
    const g = cv.getContext('2d'), col = th.path || S.path || '#b8946a', rnd = seeded(cols * 31 + rows);
    // 道のマスの円をひとつの形にまとめて、ぼかしは一度だけ（マスごとにぼかすと、長い道で数秒かかる）
    g.filter = `blur(${P * 0.32}px)`; g.fillStyle = col; g.beginPath();
    for (let i = 0; i < kind.length; i++) if (T.paint[i]) {
      const c = T.colOf(i), r = T.rowOf(i), x = (c + 0.5) * P + (rnd() - 0.5) * P * 0.3, y = (r + 0.5) * P + (rnd() - 0.5) * P * 0.3;
      g.moveTo(x + P * 0.72, y); g.ellipse(x, y, P * 0.72, P * 0.72, 0, 0, Math.PI * 2);
    }
    g.fill(); g.filter = 'none';
    // 小石とわだち
    for (let i = 0; i < kind.length; i++) if (T.paint[i]) for (let n = 0; n < 5; n++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,245,220,.35)' : 'rgba(70,50,30,.3)';
      g.beginPath(); g.arc((T.colOf(i) + rnd()) * P, (T.rowOf(i) + rnd()) * P, 0.6 + rnd() * 1.2, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const pm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (view.canopy) lushGround(pm, view.canopy);
    const G = new GeoAcc(), W = cols * CELL, D = rows * CELL, uv = (x, z) => [(x + T.hw) / W, 1 - (z + T.hd) / D];
    for (let i = 0; i < kind.length; i++) {
      if (!(kind[i] === K.FLOOR || kind[i] === K.EXIT) || T.bridge[i]) continue;
      const c = T.colOf(i), r = T.rowOf(i);
      let near = false;
      for (let dr = -1; dr <= 1 && !near; dr++) for (let dc = -1; dc <= 1; dc++) { const j = T.idx(c + dc, r + dr); if (j >= 0 && T.paint[j] && Math.abs(T.h[j] - T.h[i]) < 0.05) { near = true; break; } }
      if (!near) continue;
      const x0 = X(c), x1 = X(c + 1), z0 = Zc(r), z1 = Zc(r + 1), y = T.h[i] + 0.01;
      if (kind[i] === K.FLOOR && dented(c, r)) dentSurf(G, i, x0, z0, x1, z1, 0.01, uv);
      else G.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [uv(x0, z1), uv(x1, z1), uv(x1, z0), uv(x0, z0)]);
    }
    const pmesh = G.mesh(pm); if (pmesh) { pmesh.renderOrder = 1; scene.add(pmesh); }
  }
  if (T.pond) buildPond(view, T);
  // 洞窟：岩・床・天井・水は、ここまでの角ばった面のかわりに、なめらかに続く岩肌で作る
  if (S.cavern) { for (const k of ['rock', 'floor', 'ceil', 'water', 'bed']) delete A[k]; buildCavern(view, T, mats); }
  // 水面のきらめき
  if (A.water && view.zoneTicks) view.zoneTicks.push((dt, t) => { mats.water.emissiveIntensity = 0.26 + Math.sin(t * 1.3) * 0.06; });

  // 彫る岩山：岩肌と上面の頂点を動かし、色（根もとのかげり・層のむら）をつける
  if (S.carve && !carveHit) carveRock(T, [A.rock, A.top], S.carve);

  // まとめて追加
  const noRecv = ['glow', 'glowSoft', 'lamp', 'glass', 'rail', 'water'];
  for (const [k, G] of Object.entries(A)) {
    if (S.carve && (k === 'rock' || k === 'top')) continue;
    const m = G.mesh(mats[k], { receive: !noRecv.includes(k) }); if (m) { if (k === 'glass' || k === 'rail' || k === 'water') m.renderOrder = 2; scene.add(m); } }
  // 彫る岩山の岩肌と上面は、細かいので 24m 四方ごとに区切って（GeoAcc.meshes）。形は取っておく
  if (S.carve) {
    let hit = carveHit;
    if (!hit) {
      hit = { carve: T.carve, geos: ['rock', 'top'].flatMap(k => A[k].meshes(null).map(m => [k, m.geometry])) };
      CARVE_CACHE.set(carveKey, hit);
      while (CARVE_CACHE.size > 2) CARVE_CACHE.delete(CARVE_CACHE.keys().next().value);
    }
    T.carve = hit.carve;
    //   形は使い回すので、場面を片付けて GPU から消えても（disposeTree）、次に描くときにまた載る
    for (const [k, geo] of hit.geos) { const m = new THREE.Mesh(geo, mats[k]); m.receiveShadow = true; scene.add(m); }
  }
  return { doors, lifts, mats };
}
// 彫る岩山の形の取りおき：地図の署名 → { carve：頂点を動かす関数（崖の上の木の高さに使う）, geos：[[材質の名前, 形], …] }。最近の二区画ぶん
const CARVE_CACHE = new Map();
function carveSig(T, S) {
  let h = 2166136261;
  const mix = v => { h = Math.imul(h ^ v, 16777619); };
  mix(T.cols); mix(T.rows); mix(Math.round(S.carve * 100)); mix(S.carveRow || 1);
  for (let i = 0; i < T.kind.length; i++) { mix(T.kind[i]); mix(Math.round(T.top[i] * 16)); mix(Math.round(T.h[i] * 16)); mix(T.water[i] ? 1 : 0); }
  return (h >>> 0).toString(36) + ':' + T.kind.length;
}

// 彫る岩山（ARCH_STYLES の carve）：崖の面と塊の上面の頂点を、位置だけで決まる量だけ動かす（同じ位置の頂点は同じだけ動くので、面と面のあいだにすきまができない）。
//   向き：マスの高さ（壁の塊は上面・歩ける所は床）を 0.5m の格子でぼかした地図の、高い側＝岩の中へ。ぼかすので、出っぱった角は丸く、へこんだ角は深くなる。
//   量：ぼかした地図の傾き（崖の高さ）に比例し、ノイズでばらつく（最大 amp）。低い出っぱり（1.8m）は少しだけ。岩の中へしか動かさないので、歩ける所へははみ出さない。
//   崖のふち（まわりの床より 0.6m 以上高い所）は、上下にもでこぼこ。
//   色：根もとほど暗く（まわりの床からの高さ）、低い周波数のノイズで、少し赤い・黄色い所をまぜる
function carveRock(T, accs, amp) {
  const K = TK, R = 4, s = CELL / R, NX = T.cols * R, NZ = T.rows * R, N = NX * NZ, kind = T.kind;
  const cellH = i => kind[i] <= K.WINDOW ? T.top[i] : T.water[i] ? T.cap[i] - 0.8 : T.h[i];
  // 0.5m の格子の地図：高さ（raw）と岩らしさ（sraw：壁のマス 1・歩ける所 0）
  const raw = new Float32Array(N), sraw = new Float32Array(N);
  for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { const i = Math.floor(b / R) * T.cols + Math.floor(a / R); raw[b * NX + a] = cellH(i); sraw[b * NX + a] = kind[i] <= K.WINDOW ? 1 : 0; }
  // 横・縦に分けた平均のぼかし（半径 r。窓を引きずって足していく。地図のはしは、はしの値をくり返す）
  const blur = (src, r) => {
    const tmp = new Float32Array(N), out = new Float32Array(N), n = 2 * r + 1;
    for (let b = 0; b < NZ; b++) {
      const o = b * NX; let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[o + clamp(k, 0, NX - 1)];
      for (let a = 0; a < NX; a++) { tmp[o + a] = acc / n; acc += src[o + Math.min(a + r + 1, NX - 1)] - src[o + Math.max(a - r, 0)]; }
    }
    for (let a = 0; a < NX; a++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += tmp[clamp(k, 0, NZ - 1) * NX + a];
      for (let b = 0; b < NZ; b++) { out[b * NX + a] = acc / n; acc += tmp[Math.min(b + r + 1, NZ - 1) * NX + a] - tmp[Math.max(b - r, 0) * NX + a]; }
    }
    return out;
  };
  // 横・縦に分けた、半径 r の中の最小・最大
  const extreme = (src, r, max) => {
    const tmp = new Float32Array(N), out = new Float32Array(N), pick = max ? Math.max : Math.min;
    for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { let v = src[b * NX + a]; for (let k = 1; k <= r; k++) v = pick(v, src[b * NX + Math.max(a - k, 0)], src[b * NX + Math.min(a + k, NX - 1)]); tmp[b * NX + a] = v; }
    for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { let v = tmp[b * NX + a]; for (let k = 1; k <= r; k++) v = pick(v, tmp[Math.max(b - k, 0) * NX + a], tmp[Math.min(b + k, NZ - 1) * NX + a]); out[b * NX + a] = v; }
    return out;
  };
  const Hs = blur(blur(raw, 3), 3), Hlo = blur(extreme(raw, 3, false), 2), Hhi = extreme(raw, 1, true);
  // へこませる向きは、岩らしさのぼかしの傾き（歩ける所から離れる向き）を強く。高さの傾きだけだと、床より低い岩（見晴らし台のふちの下）では、床の下へ向いてしまう
  const Ss = blur(blur(sraw, 3), 3);
  // 岩の塊の幅（マスごと：横と縦に続く壁のマスの数の、少ないほう × 2m）。細い出っぱり・柱は、へこませすぎない（幅の 3 割まで）
  const solid = i => i >= 0 && kind[i] <= K.WINDOW, wid = new Float32Array(kind.length);
  for (let i = 0; i < kind.length; i++) if (solid(i)) {
    const c = i % T.cols, r = Math.floor(i / T.cols), run = (dc, dr) => { let n = 0; for (let k = 1; k < 8 && solid(T.idx(c + dc * k, r + dr * k)); k++) n++; return n; };
    wid[i] = (Math.min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) + 1) * CELL;
  }
  const widAt = (x, z) => { const i = T.idx(Math.floor((x + T.hw) / CELL), Math.floor((z + T.hd) / CELL)); return i >= 0 && solid(i) ? wid[i] : 99; };
  const samp = (F, x, z) => {
    const fa = clamp((x + T.hw) / s - 0.5, 0, NX - 1.001), fb = clamp((z + T.hd) / s - 0.5, 0, NZ - 1.001), a = Math.floor(fa), b = Math.floor(fb), u = fa - a, v = fb - b;
    const a1 = Math.min(a + 1, NX - 1), b1 = Math.min(b + 1, NZ - 1);
    return lerp(lerp(F[b * NX + a], F[b * NX + a1], u), lerp(F[b1 * NX + a], F[b1 * NX + a1], u), v);
  };
  const ss = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  // 柱（同じ x, z の頂点）ごとに決まる値は、0.5m の格子の点ごとに一度だけ計算する（崖の面は、同じ柱に高さ 1m ごとの頂点が並ぶ）。
  //   格子の外の点（崖の上に置く木など）は、最後の空きに毎回計算する
  const LX = NX + 1, LZ = NZ + 1, LN = LX * LZ + 1, SCR = LN - 1;
  // 格子の点での地図の値は、地図全体で一度に出しておく（点は 4 つの標本のまん中なので、その平均。samp と同じ値）
  const nodes = F => {
    const out = new Float32Array(LX * LZ);
    for (let ib = 0; ib < LZ; ib++) {
      const b0 = Math.max(ib - 1, 0) * NX, b1 = Math.min(ib, NZ - 1) * NX;
      for (let ia = 0; ia < LX; ia++) { const a0 = Math.max(ia - 1, 0), a1 = Math.min(ia, NX - 1); out[ib * LX + ia] = (F[b0 + a0] + F[b0 + a1] + F[b1 + a0] + F[b1 + a1]) * 0.25; }
    }
    return out;
  };
  const NHs = nodes(Hs), NSs = nodes(Ss), NHlo = nodes(Hlo), NHhi = nodes(Hhi);
  const cDone = new Uint8Array(LN), cWm = new Float32Array(LN), cLo = new Float32Array(LN), cHi = new Float32Array(LN), cDx = new Float32Array(LN), cDz = new Float32Array(LN), cF = new Float32Array(LN);
  const cBev = new Float32Array(LN), cSy = new Float32Array(LN), cGn = new Float32Array(LN);
  const column = (x, z) => {
    const fa = (x + T.hw) * 2, fb = (z + T.hd) * 2, ia = Math.round(fa), ib = Math.round(fb);
    const j = Math.abs(fa - ia) < 1e-3 && Math.abs(fb - ib) < 1e-3 && ia >= 0 && ib >= 0 && ia < LX && ib < LZ ? ib * LX + ia : SCR;
    if (j !== SCR && cDone[j]) return j;
    // そばの（0.3m 以内にかかる）歩ける床のいちばん高い所。床のふちより低い頂点は動かさない：
    //   床より低い岩に面した面（見晴らし台のふちの下）を動かすと、床の下へもぐって、台のふちが浮いた板に見えた
    let wm = -1e9, hx, hz, sx, sz;
    for (const ox of [-0.3, 0.3]) for (const oz of [-0.3, 0.3]) { const i = T.at(x + ox, z + oz); if (i >= 0 && T.isWalkKind(kind[i]) && !T.water[i]) wm = Math.max(wm, T.h[i]); }
    if (j !== SCR) {   // 格子の点：となりの点（0.5m 先）との差が傾き
      const L = ia > 0 ? j - 1 : j, Rr = ia < LX - 1 ? j + 1 : j, U = ib > 0 ? j - LX : j, D = ib < LZ - 1 ? j + LX : j;
      hx = NHs[Rr] - NHs[L]; hz = NHs[D] - NHs[U]; sx = NSs[Rr] - NSs[L]; sz = NSs[D] - NSs[U];
      cLo[j] = NHlo[j]; cHi[j] = NHhi[j];
    } else {
      hx = samp(Hs, x + 0.5, z) - samp(Hs, x - 0.5, z); hz = samp(Hs, x, z + 0.5) - samp(Hs, x, z - 0.5); sx = samp(Ss, x + 0.5, z) - samp(Ss, x - 0.5, z); sz = samp(Ss, x, z + 0.5) - samp(Ss, x, z - 0.5);
      cLo[j] = samp(Hlo, x, z); cHi[j] = samp(Hhi, x, z);
    }
    const gl = Math.hypot(hx, hz), gx = hx + 20 * sx, gz = hz + 20 * sz, gn = Math.hypot(gx, gz);
    cWm[j] = wm; cF[j] = 0;
    if (gl > 1e-4 && gn > 1e-4) { const dx = gx / gn, dz = gz / gn; cDx[j] = dx; cDz[j] = dz; cF[j] = Math.min(1, gl / 0.7, widAt(x + dx * 0.3, z + dz * 0.3) * 0.3 / amp); }
    cBev[j] = fnoise(x * 0.6 + 71.3, 1.3, z * 0.6); cSy[j] = fnoise(x * 0.42 + 53.1, 2.7, z * 0.42); cGn[j] = fnoise(x * 0.4 + 9.1, 0.5, z * 0.4);
    if (j !== SCR) cDone[j] = 1;
    return j;
  };
  // 位置 (x, y, z) の頂点を動かす量 [dx, dy, dz, まわりの床からの高さ]（区画の組み立てでも使う：崖の上に置く木・岩の高さ。T.carve）
  const shiftAt = (j, x, y, z) => {
    const rise = y - cLo[j];
    if (y <= cWm[j] + 0.05) return [0, 0, 0, rise];
    let sx = 0, sz = 0, sy = 0;
    const f = cF[j];
    // 横：岩の中へ（歩ける所から離れる向き）と、それに直角に少し
    if (f > 0) {
      const dx = cDx[j], dz = cDz[j], nearTop = ss(-1.6, 0, y - cHi[j]);   // nearTop：その塊のてっぺんから 1.6m の中ほど 1
      // 大きなうねり（3m ほど）・こまかな欠け（1m ほど）・地層の張り出し（高さだけで変わる。横に長くつづく）
      const m = amp * f * (0.08 + 0.42 * fnoise(x * 0.3 + 7.3, y * 0.24, z * 0.3) + 0.3 * fnoise(x * 1.1, y * 0.9 + 11.1, z * 1.1) + 0.2 * fnoise(x * 0.05 + 2.1, y * 0.85, z * 0.05));
      const t = amp * f * 0.35 * (fnoise(x * 0.38 + 31.7, y * 0.3, z * 0.38) - 0.5);
      // てっぺんのふち：もう少し中へ、下へ（角を丸める）
      const bev = amp * f * nearTop * ss(0.6, 2.2, rise) * (0.35 + 0.4 * cBev[j]);
      sx = dx * (m + bev * 0.7) - dz * t; sz = dz * (m + bev * 0.7) + dx * t; sy = -bev * 0.8;
    }
    // 縦：崖のふちだけ（位置の x, z だけで決める。同じ柱の頂点は同じだけ動くので、段が入れかわらない）
    sy += (cSy[j] - 0.42) * 0.9 * ss(0.6, 2.2, rise);
    return [sx, sy, sz, rise];
  };
  T.carve = (x, y, z) => shiftAt(column(x, z), x, y, z);
  // 同じ位置の頂点（面の角は 4〜8 枚で共有）は一度だけ計算する。値：[dx, dy, dz, 高さ, 色のむら, 明るさ]
  const memo = new Map();
  accs.forEach((G, gi) => {
    if (!G) return;
    const p = G.p, col = G.c = new Array(p.length);
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1], z = p[k + 2], j = column(x, z), key = j * 8192 + Math.round((y + 40) * 16);
      let e = j !== SCR && memo.get(key);
      if (!e) { e = shiftAt(j, x, y, z); e.push(fnoise(x * 0.07 + 3.3, y * 0.05, z * 0.07) - 0.5, 0.92 + 0.16 * fnoise(x * 0.21, y * 0.17 + 5.5, z * 0.21)); if (j !== SCR) memo.set(key, e); }
      const [sx, sy, sz, rise, hue, br] = e;
      p[k] += sx; p[k + 1] += sy; p[k + 2] += sz;
      // 色：根もとのかげり（床から 3m で消える）と、むら
      if (gi) {   // 上面：ふち（まわりの床より高い所）は土と岩のまま、内側ほど草の色
        const gr = (1 - ss(0.4, 2.2, rise)) * (0.75 + 0.5 * cGn[j]);
        col[k] = br * lerp(1.02, 0.6, gr); col[k + 1] = br * lerp(0.98, 0.84, gr); col[k + 2] = br * lerp(0.93, 0.42, gr);
        continue;
      }
      const ao = 0.58 + 0.42 * ss(-0.3, 3.2, rise);
      col[k] = ao * br * (1 + hue * 0.12); col[k + 1] = ao * br; col[k + 2] = ao * br * (1 - hue * 0.16);
    }
  });
}

// 屋内：空の映り込みを弱め、環境光を明るく白っぽく（探索と会話シーンで共用）
function interiorLighting(view, zone) {
  const th = zone.th || {}, S = ARCH_STYLES[zone.arch || 'station'] || {};
  view.env.floor.visible = false;
  // 屋外（雪の町・崖・木立）は空とテーマの光のまま。野外の区画は地図の外にも地面が続く（少し低く）
  if (S.roof === false) {
    if (S.outdoor && !S.noGround) { view.env.floor.visible = true; view.env.floor.position.y = -1.3; }
    if (th.fog) view.scene.fog.color.set(th.fog); if (th.fogD) view.scene.fog.density = th.fogD; return;
  }
  view.scene.environmentIntensity = 0.12;
  view.env.root.traverse(o => {
    if (o.isHemisphereLight) { o.color.set(th.sky || '#dfe6ff'); o.groundColor.set(th.ground || '#3a3a58'); o.intensity = 1.25 * (th.light || 1); }
    else if (o.isDirectionalLight && o !== view.env.key) { o.color.set('#b8c6ff'); o.intensity *= 0.35; }
  });
  view.scene.fog.color.set(th.fog || '#141a2e'); view.scene.fog.density = th.fogD || 0.012;
}

// ------------------------------------------------------------
//  川（zone.river）の折れ線：点をなめらかな曲線（Catmull-Rom）でつなぎ、0.5m ごとの点にする。s：始めからの長さ
// ------------------------------------------------------------
function riverLine(ctrl) {
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), pts = [];
  for (let k = 0; k < ctrl.length - 1; k++) {
    const p0 = ctrl[Math.max(0, k - 1)], p1 = ctrl[k], p2 = ctrl[k + 1], p3 = ctrl[Math.min(ctrl.length - 1, k + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.5));
    for (let s = 0; s < n; s++) pts.push([0, 1, 2].map(d => cr(p0[d], p1[d], p2[d], p3[d], s / n)));
  }
  pts.push(ctrl[ctrl.length - 1].slice());
  let s = 0; pts.forEach((p, k) => { if (k) s += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]); p[3] = s; });
  const rMax = Math.max(...pts.map(p => p[2]));
  // 2m 四方の升目ごとに、半幅 + 2m 以内にかかる線分の番号を覚えておく（近さを調べるときに、遠い線分を見ない）
  const grid = new Map(), G = 2, reach = rMax + 2, key = (i, j) => i * 100003 + j;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    for (let i = Math.floor((Math.min(a[0], b[0]) - reach) / G); i <= Math.floor((Math.max(a[0], b[0]) + reach) / G); i++)
      for (let j = Math.floor((Math.min(a[1], b[1]) - reach) / G); j <= Math.floor((Math.max(a[1], b[1]) + reach) / G); j++) {
        const q = key(i, j); (grid.get(q) || grid.set(q, []).get(q)).push(k);
      }
  }
  return { pts, len: s, rMax, grid, G, gridPad: 2, key };
}
// 折れ線にいちばん近い点：[距離, その点の半幅, 始めからの長さ, 線分の番号, 線分の中の位置]。pad：これより遠い線分は細かく調べない
function lineNear(L, x, z, pad = 0) {
  const P = L.pts, lim = L.rMax + pad, list = pad <= L.gridPad ? L.grid.get(L.key(Math.floor(x / L.G), Math.floor(z / L.G))) : null;
  let best = Infinity, br = 0, bs = 0, bk = 0, bt = 0;
  if (pad <= L.gridPad && !list) return [best, br, bs, bk, bt];   // 近くに線分がない
  for (let n = 0, N = list ? list.length : P.length - 1; n < N; n++) {
    const k = list ? list[n] : n, a = P[k], b = P[k + 1];
    if (Math.min(a[0], b[0]) - lim > x || Math.max(a[0], b[0]) + lim < x || Math.min(a[1], b[1]) - lim > z || Math.max(a[1], b[1]) + lim < z) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (d < best) { best = d; br = a[2] + (b[2] - a[2]) * t; bs = a[3] + (b[3] - a[3]) * t; bk = k; bt = t; }
  }
  return [best, br, bs, bk, bt];
}
// 折れ線の、始めから s m の点と向き：[x, z, 半幅, 向きの x, 向きの z]
function linePoint(L, s) {
  const P = L.pts; s = clamp(s, 0, L.len);
  let lo = 0, hi = P.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][3] <= s) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], t = (s - a[3]) / (b[3] - a[3] || 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [a[0] + dx * t, a[1] + dz * t, a[2] + (b[2] - a[2]) * t, dx / l, dz / l];
}

// ------------------------------------------------------------
//  池（zone.pond）の水面と水ぎわ。水面はくぼみより少し広く張り、はみ出したところは、まわりの地面にかくれる
//   水面：深いところほど濃い青で透けにくく、浅い岸ぎわは底が透ける。水ぎわ：水の中から岸の少し上まで、ぬれた砂の帯
// ------------------------------------------------------------
function buildPond(view, T) {
  const P = T.pond, S = CELL / 8;   // くぼみの床（dentSurf）と同じ細かさ・同じ格子点にそろえる
  let [x0, z0, x1, z1] = P.box;
  // 川は地図の外までのびる。水面は地図の端から 3m 先まで張って、外の木立の下へ流れこませる（水ぎわの砂は地図の中だけ）
  x0 = Math.max(x0, -T.hw - 3); z0 = Math.max(z0, -T.hd - 3); x1 = Math.min(x1, T.hw + 3); z1 = Math.min(z1, T.hd + 3);
  x0 = Math.floor((x0 + T.hw) / S) * S - T.hw; z0 = Math.floor((z0 + T.hd) / S) * S - T.hd;
  const nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // 格子点ごとの池の深さ（水面と水ぎわで同じものを使う）
  const PD = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) PD[k] = T.pondDepth(x0 + i * S, z0 + j * S);
  // vert(x, z, 池の深さ) → [y, r, g, b, a] か null。四隅のどれかの a が 0 より大きいマスだけ作る
  const sheet = (vert, mat) => {
    const V = [];
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) V.push(vert(x0 + i * S, z0 + j * S, PD[k]));
    const pos = [], col = [], idx = [], at = new Int32Array(V.length).fill(-1);
    const use = k => { if (at[k] < 0) { const v = V[k], i = k % (nx + 1), j = (k / (nx + 1)) | 0; at[k] = pos.length / 3; pos.push(x0 + i * S, v[0], z0 + j * S); col.push(v[1], v[2], v[3], v[4]); } return at[k]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = [(j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1, j * (nx + 1) + i];
      if (q.some(k => !V[k]) || !q.some(k => V[k][4] > 0)) continue;
      const [a, b, c, d] = q.map(use); idx.push(a, b, c, a, c, d);
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); view.scene.add(m); return m;
  };
  const C = h => new THREE.Color(h), lerpC = (a, b, t) => a.clone().lerp(b, t);
  // 水ぎわの砂（zone.pond.shore で色を変えられる）：岸の上（水面から 0.28m）から水の中（0.6m）まで。水ぎわはぬれて濃く、上は乾いて白っぽい
  const dry = C(P.shore ? P.shore[0] : '#d8c79c'), wet = C(P.shore ? P.shore[1] : '#a8916a'), under = C('#8a8a62');
  // 水ぎわの砂の高さ：格子点のまわりの床のマスの地面（木立・壁の上には敷かない。崖のきわでは、崖の上ではなく床にそわせる）
  const floorSoil = (x, z) => {
    for (const [dx, dz] of [[0.01, 0.01], [-0.01, 0.01], [0.01, -0.01], [-0.01, -0.01]]) { const i = T.at(x + dx, z + dz); if (i >= 0 && T.kind[i] > TK.WINDOW) return T.soilOf(i, x + dx, z + dz); }
    return NaN;
  };
  const sand = sheet((x, z, pd) => {
    const y = floorSoil(x, z); if (!Number.isFinite(y)) return null;
    const hgt = P.lv - pd, a = hgt > 0 ? 1 - smooth(0.06, 0.3, hgt) : 1 - smooth(-0.35, -0.65, hgt) * 0.6;
    const c = hgt > 0 ? lerpC(wet, dry, smooth(0, 0.2, hgt)) : lerpC(wet, under, smooth(0, -0.4, hgt));
    return [y + 0.012, c.r, c.g, c.b, a];
  }, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  if (sand) { sand.receiveShadow = true; sand.renderOrder = 1; }
  // 水面：岸ぎわは明るい浅葱色で底が透け、深いところは濃い青
  const shallow = C('#a6ecdc'), mid = C('#5cc0e4'), deep = C('#2c74bc');
  const waterM = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.3, metalness: 0.08, emissive: '#2a78b8', emissiveIntensity: 0.2 });
  const water = sheet((x, z, pd) => {
    const w = pd - P.lv; if (w < -0.3) return [P.y, 0, 0, 0, 0];
    const t = clamp(w / 1.0, 0, 1), c = t < 0.35 ? lerpC(shallow, mid, t / 0.35) : lerpC(mid, deep, (t - 0.35) / 0.65);
    return [P.y, c.r, c.g, c.b, 0.42 + 0.48 * smooth(0, 0.8, w)];
  }, waterM);
  if (water) water.renderOrder = 2;
  if (view.zoneTicks) view.zoneTicks.push((dt, t) => { waterM.emissiveIntensity = 0.18 + Math.sin(t * 1.3) * 0.05; });
}

// ------------------------------------------------------------
//  区画データの整理：マップのある区画は寸法を決め、マス座標をワールド座標に直す
// ------------------------------------------------------------
// world：地図があっても座標はワールド（m）で書く区画（野外の区画）
function zonePoint(zone, p) {
  if (!zone.map || !p || zone.world) return p;
  const w = zone.map[0].length * CELL, d = zone.map.length * CELL;
  return [(p[0] + 0.5) * CELL - w / 2, (p[1] + 0.5) * CELL - d / 2];
}
function prepareMapZones(zones) {
  for (const Z of Object.values(zones)) {
    if (!Z.map || Z.prepared) continue;
    Z.prepared = true;
    Z.w = Z.map[0].length * CELL; Z.d = Z.map.length * CELL;
    for (const k of ['anchor', 'spawn', 'portal']) if (Z[k]) Z[k] = zonePoint(Z, Z[k]);
    for (const list of [Z.npcs, Z.notes, Z.safe]) (list || []).forEach(o => { o.at = zonePoint(Z, o.at); });
    if (Z.chestAt) Z.chestAt = Z.chestAt.map(p => zonePoint(Z, p));
    // エレベーターの行き先ごとに出口を分ける（区画の経路探索・区画マップ用）
    Z.exits = Z.exits.flatMap(e => e.lift ? e.lift.map(to => ({ key: e.key, to, lift: e.lift, name: e.name })) : [e]);
  }
}
