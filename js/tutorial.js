'use strict';
// ============================================================
//  戦闘のチュートリアル（ステージの tutorial。ほしふる森の入口の戦い 1-1 を、はじめて戦うとき）
//  戦いの流れに合わせて、操作をひとつずつ教える。教えている操作のあいだは、ほかの技・どうぐ・必殺技は選べない（lock）
//    basic        はじめの味方の番：通常攻撃
//    weak・sp     その攻撃のあと：弱点と弱点ゲージ、スキルポイント（SP）
//    skill        次の味方の番：戦闘スキル（SP を使う）
//    order        はじめての敵の番：行動の順番
//    ult          必殺技ゲージがたまったら：丸い必殺技のボタンを押して構え、発動（敵の番でも割りこめる）
//    bond・speed  2 ウェーブめ：友情ゲージ、戦いの速さ
//    break        はじめて弱点撃破したあと
//    item         HP が半分を切ったら：どうぐ
//  説明の札（.tut-card）は、指す所（光の輪）のそばのあいた所に置く。読むだけの説明（modal）のあいだは戦いを止め、
//  指す所のほかを暗くして、どこを押しても次へ。操作を教える説明は、その操作を待つあいだだけ出す
//  見た説明は Save.data.tutorial に残す（負けてやりなおしても、同じ説明はくりかえさない）。「説明をとばす」で全部見たことにする
//  文は PC もスマホも同じで、{クリック|タップ} だけを操作のしかたで出しわける（.pc-only・.touch-only。とちゅうで持ちかえても合う）
// ============================================================
const TUT_IDS = ['basic', 'weak', 'sp', 'skill', 'order', 'ult', 'bond', 'speed', 'break', 'item'];
// 〈〉でくくった名前（技・ひとっとび など）は、とちゅうで折り返さない
const tutInput = s => s.replace(/\{([^{}|]*)\|([^{}]*)\}/g, '<span class="pc-only">$1</span><span class="touch-only">$2</span>')
  .replace(/〈[^〈〉]*〉/g, '<span class="tut-nb">$&</span>');

// 説明の札：光の輪（指す所）・矢じるし・札（.tut-card）。root（#app の 1280×720 の画面）の上に重ねる。label：札の左上の見出し
// 戦闘のチュートリアル（BattleTutorial）と、探索のひとっとびの説明（WarpTutorial）で使う
class TutCard {
  constructor(root, label) {
    this.root = root;
    this.tip = null;       // 出している説明
    this.off = false;
    const el = this.el = document.createElement('div');
    el.className = 'tut';
    el.innerHTML = `<div class="tut-ring"></div><div class="tut-arrow"></div>
      <div class="tut-card"><div class="tut-head"><span class="tut-label">${label}</span><b></b><span role="button" class="tut-skip">${Tx('説明をとばす')}</span></div>
        <div class="tut-text"></div><div class="tut-keys"></div><div class="tut-next">${tutInput(Tx('{クリック|タップ}で次へ ▶'))}</div></div>`;
    root.appendChild(el);
    this.card = el.querySelector('.tut-card'); this.ring = el.querySelector('.tut-ring'); this.arrow = el.querySelector('.tut-arrow');
    el.querySelector('.tut-skip').addEventListener('click', e => { e.stopPropagation(); Sfx.click(); this.skip(); });
    this.track = this.track.bind(this);
  }

  get seen() { return Save.data.tutorial || (Save.data.tutorial = {}); }
  has(id) { return !!this.seen[id]; }
  mark(id) { if (!this.seen[id]) { this.seen[id] = 1; Save.save(); } }
  // ほかを押した：札をゆらす
  nudge() {
    const c = this.card; c.classList.remove('nudge'); void c.offsetWidth; c.classList.add('nudge');
    Sfx.click();
  }

  open(tip, modal) {
    const c = this.card, fresh = !this.tip;
    this.tip = tip;
    this.el.classList.add('show');
    this.el.classList.toggle('modal', modal);
    c.querySelector('.tut-head b').textContent = tip.title;
    c.querySelector('.tut-text').innerHTML = tutInput(tip.text);
    const k = c.querySelector('.tut-keys'); k.innerHTML = tip.keys ? tutInput(tip.keys) : ''; k.hidden = !tip.keys;
    c.querySelector('.tut-next').hidden = !modal;
    this.ring.classList.toggle('circle', !!tip.circle);
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    this.place(fresh || modal);
    if (!this.raf) this.raf = requestAnimationFrame(this.track);
  }
  close() { this.tip = null; this.el.classList.remove('show', 'modal'); }

  // 輪と矢じるしは毎コマ指す所に合わせる（3D の敵の名札はカメラで動く）。札はなめらかに追う
  track() {
    this.raf = 0;
    if (this.off || !this.tip || !this.root.isConnected) return;
    this.place(false);
    this.raf = requestAnimationFrame(this.track);
  }
  // 位置は画面（#app の 1280×720。縮めて映していても）の座標で
  place(snap) {
    const tip = this.tip, root = this.root, sp = [].concat(tip.spot()).filter(e => e && e.isConnected);
    if (!sp.length) return;
    const box = root.getBoundingClientRect(), s = box.width / root.offsetWidth || 1;
    const rel = els => {
      const rs = [].concat(els).map(e => e.getBoundingClientRect()), l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top));
      return { x: (l - box.left) / s, y: (t - box.top) / s, w: (Math.max(...rs.map(r => r.right)) - l) / s, h: (Math.max(...rs.map(r => r.bottom)) - t) / s };
    };
    const r = rel(sp), P = 9, rs = this.ring.style;
    rs.left = r.x - P + 'px'; rs.top = r.y - P + 'px'; rs.width = r.w + P * 2 + 'px'; rs.height = r.h + P * 2 + 'px';
    // 札：指す所の上・下・右・左の順に、画面に収まる所（戦闘では、左は行動順の列、上は WAVE の文字をよける）。あいだに矢じるしが入る
    const n = tip.near ? rel(tip.near()) : r, c = this.card;
    const W = root.offsetWidth, H = root.offsetHeight, cw = c.offsetWidth, ch = c.offsetHeight, G = 38, X0 = 104, Y0 = 60, M = 14;
    const cx = clamp(n.x + n.w / 2 - cw / 2, X0, W - cw - M), cy = clamp(n.y + n.h / 2 - ch / 2, Y0, H - ch - M);
    const at = { above: { x: cx, y: n.y - ch - G }, below: { x: cx, y: n.y + n.h + G }, right: { x: n.x + n.w + G, y: cy }, left: { x: n.x - cw - G, y: cy } };
    const order = [tip.side, 'above', 'below', 'right', 'left'].filter(Boolean);
    const fits = p => p.x >= X0 - 0.5 && p.x + cw <= W - M + 0.5 && p.y >= Y0 - 0.5 && p.y + ch <= H - M + 0.5;
    const side = order.find(k => fits(at[k])), p = side ? at[side] : { x: (W - cw) / 2, y: Y0 };
    // 矢じるし：札のある側から、指す所を指す（札が置けずに上のまん中へ逃げたときは、上から）
    const A = 22, D = P + 5, as = this.arrow.style, dir = side || 'above';
    this.arrow.className = 'tut-arrow ' + dir;
    const ax = dir === 'right' ? r.x + r.w + D : dir === 'left' ? r.x - D - A : r.x + r.w / 2 - A / 2;
    const ay = dir === 'below' ? r.y + r.h + D : dir === 'above' ? r.y - D - A : r.y + r.h / 2 - A / 2;
    as.left = Math.round(ax) + 'px'; as.top = Math.round(ay) + 'px';
    const k = snap || this.cx == null ? 1 : 0.25;
    this.cx = this.cx == null ? p.x : this.cx + (p.x - this.cx) * k;
    this.cy = this.cy == null ? p.y : this.cy + (p.y - this.cy) * k;
    c.style.left = Math.round(this.cx) + 'px'; c.style.top = Math.round(this.cy) + 'px';
  }
}

class BattleTutorial extends TutCard {
  // 見ていない説明があれば作る（オートで戦っているときは出さない）
  static make(B) {
    const seen = Save.data.tutorial || {};
    return !Game.auto && TUT_IDS.some(id => !seen[id]) ? new BattleTutorial(B) : null;
  }

  constructor(B) {
    super(B.root, Tx('たたかいかた'));
    this.B = B;
    this.lock = null;      // 教えている操作：{ kind: 'basic' | 'skill' | 'ult', u }
    this.pending = [];     // 次の区切り（味方・敵の番のはじめ、ウェーブのはじめ）で見せる説明：{ id, x }
    this.modal = null;     // 読むだけの説明を出しているあいだ：{ id, resolve, at }
    this.el.addEventListener('click', () => this.next());
  }

  later(id, x = {}) { if (!this.has(id) && !this.pending.some(p => p.id === id)) this.pending.push({ id, x }); }

  // ---------------- 説明の中身 ----------------
  // spot：光の輪で指す所（並びなら、それをまとめて囲む）。near：札をそのそばに置く所（ないときは spot）。side：札を置きたい向き
  def(id, x = {}) {
    const B = this.B, $ = s => B.$(s), u = x.u;
    const foe = () => { const t = [x.t, B.lastTarget].find(e => e && e.alive && B.enemies.includes(e)) || B.aliveEnemies()[0]; return t && t.el.querySelector('.e-info'); };
    switch (id) {
      case 'basic': return { title: Tx('通常攻撃'), text: Tx('{0}の番！　まずは通常攻撃の〈{1}〉で、敵をたたいてみよう。', u.name, u.def.basic.name),
        keys: Tx('光っているボタンを{クリック|タップ}すると攻撃。先に敵を{クリック|タップ}すると、ねらう敵を変えられる。'),
        spot: () => $('[data-ab=basic]'), near: () => $('.panel') };
      case 'weak': return { title: Tx('弱点と弱点ゲージ'), modal: true, side: 'above', spot: foe,
        text: Tx('敵の名前の下のしるしは、弱点の属性。弱点の属性の技で攻撃すると、白い「弱点ゲージ」が減る。0 にすると〈弱点撃破〉！　大きなダメージをあたえて、敵の番をおくらせる。'),
        keys: Tx('技の属性は、技のボタンの左上のしるしで見られる。') };
      case 'sp': return { title: Tx('スキルポイント（SP）'), modal: true, spot: () => [$('.sp-gems'), $('.sp-num')], near: () => $('.panel'),
        text: Tx('通常攻撃をすると、スキルポイント（SP）が 1 たまる。戦闘スキルを使うと 1 へる。SP は、なかまみんなで使う。') };
      case 'skill': return { title: Tx('戦闘スキル'), text: Tx('{0}の番。こんどは戦闘スキルの〈{1}〉を使ってみよう。SP を 1 使う、とっておきの技だ。', u.name, u.def.skill.name),
        keys: Tx('光っているボタンを{クリック|タップ}して選び、もう一度{クリック|タップ}で決定。'),
        spot: () => $('[data-ab=skill]'), near: () => $('.panel') };
      case 'order': return { title: Tx('行動の順番'), modal: true, side: 'right', spot: () => $('.order'),
        text: Tx('左の列は、これから動く順番。いちばん上が、いま動いているもの。いまは敵の番だ。すばやい子ほど、早く番が回ってくる。') };
      case 'ult': return { title: Tx('必殺技'), circle: true, spot: () => u.el.querySelector('.ult'), near: () => u.el,
        text: Tx('{0}の必殺技ゲージがたまった！　丸い必殺技のボタンのまわりのゲージがいっぱいになると、必殺技〈{1}〉が撃てる。', u.name, u.def.ult.name),
        keys: Tx('光っている必殺技のボタンを{クリック|タップ}して構える。敵の番でも、割りこんで撃てる。') };
      case 'ultGo': return { title: Tx('必殺技'), spot: () => $('.ult-go'), near: () => $('.panel'), text: Tx('ねらいを決めて、発動！'),
        keys: NEEDS_TARGET.has(u.def.ult.target) ? Tx('ねらう敵を{クリック|タップ}して選び、〈発動〉を{クリック|タップ}。') : Tx('〈発動〉を{クリック|タップ}。') };
      case 'bond': return { title: Tx('友情ゲージ'), modal: true, spot: () => $('.bond'),
        text: Tx('いっしょに戦うと、友情ゲージがたまる。もっとなかよくなると（友情 Lv.3）、満タンのゲージで、ふたりの〈コンボスキル〉が撃てるようになる。') };
      case 'speed': return { title: Tx('戦いの速さ'), modal: true, spot: () => $('[data-c=speed]'),
        text: Tx('右上の光っているボタンを{クリック|タップ}すると、戦いを速くできる（×1.5・×2）。') };
      case 'break': return { title: Tx('弱点撃破！'), modal: true, side: 'above', spot: foe,
        text: Tx('弱点ゲージが 0 になって、〈弱点撃破〉！　撃破した敵は大きなダメージを受けて、番がおくれる。ゲージは、その敵の次の番でもとにもどる。') };
      case 'item': return { title: Tx('どうぐ'), modal: true, spot: () => $('[data-ab=item]'), near: () => $('.panel'),
        text: Tx('HP がへってきたら〈どうぐ〉。〈{0}〉で HP を回復できる。どうぐを使うと、その子の番は終わる。', ITEMS[x.item].name),
        keys: Tx('ボタンを{クリック|タップ}して開く。') };
    }
    return null;
  }

  // ---------------- 戦いの区切り（Battle から呼ぶ） ----------------
  // 味方の番：入力を待つ前（必殺技を撃ったあと・構えをやめたあとも、ここにもどる）
  async ally(u) {
    if (this.off) return;
    await this.flush();
    if (this.off) return;
    const B = this.B, ready = B.aliveAllies().find(a => a.energy >= a.energyMax);
    this.lock = null;
    if (!this.has('basic')) this.lock = { kind: 'basic', u };
    else if (!this.has('skill')) { if (B.sp >= 1) this.lock = { kind: 'skill', u }; }
    else if (!this.has('ult') && ready) this.lock = { kind: 'ult', u: ready };
    else if (!this.has('item') && B.aliveAllies().some(a => a.hp < a.maxHp * 0.5)) {
      const item = ['onigiri', 'katsuo'].find(id => B.itemReady(u, id));
      if (item) await this.show('item', { item });
    }
  }
  // 敵の番のはじめ
  async enemy() {
    if (this.off) return;
    await this.flush();
    if (!this.off && !this.has('order')) await this.show('order');
  }
  // 2 ウェーブめからのはじめ（敵が出そろったあと）
  async wave(i) {
    if (this.off || i < 1) return;
    await this.flush();
    if (!this.off && this.B.bondOn()) await this.show('bond');
    if (!this.off) await this.show('speed');
  }
  // 入力が決まった（必殺技は撃ったときに used で）
  chose(c) {
    const L = this.lock;
    if (this.off || !L || c.kind !== L.kind || L.kind === 'ult') return;
    this.mark(L.kind); this.lock = null;
    if (L.kind === 'basic') { this.later('weak', { t: c.target }); this.later('sp'); }
  }
  used(kind) {
    if (this.off) return;
    this.mark(kind);
    if (this.lock && this.lock.kind === kind) this.lock = null;
  }
  note(id, x) { if (!this.off) this.later(id, x); }

  // ---------------- 入力のしばり ----------------
  // 読むだけの説明のあいだは何も選べない。操作を教えているあいだは、その操作だけ（ほかを押すと札をゆらす）
  allow(kind) {
    if (this.off) return true;
    if (this.modal) return false;
    if (!this.lock || kind === this.lock.kind) return true;
    this.nudge(); return false;
  }
  // キー：読むだけの説明のあいだは Space・Enter で次へ。ほかのキーも戦いには渡さない（Esc の一時停止だけ通す）
  key(k, e) {
    if (this.off || !this.modal) return false;
    if (k === ' ' || k === 'enter') { e.preventDefault(); this.next(); }
    return k !== 'escape';
  }

  // ---------------- 札の出し入れ ----------------
  async flush() {
    while (this.pending.length && !this.off) {
      const p = this.pending.shift();
      await this.show(p.id, p.x);
    }
  }
  // 読むだけの説明：次へ進むまで待つ
  show(id, x) {
    if (this.has(id)) return Promise.resolve();
    const tip = this.def(id, x), sp = tip && [].concat(tip.spot()).filter(Boolean);
    if (!sp || !sp.some(e => e.offsetWidth)) return Promise.resolve();   // 指す所が出ていない（仲間がひとりで友情ゲージがない など）
    return new Promise(resolve => {
      this.modal = { id, resolve, at: performance.now() };
      this.open(tip, true);
      Sfx.select();
    });
  }
  next() {
    const m = this.modal;
    if (!m || performance.now() - m.at < 350) return;   // 出た直後の連打では閉じない
    this.modal = null; this.mark(m.id); this.close(); Sfx.click();
    m.resolve();
  }
  // 操作を教える札：入力を待っているあいだだけ（Battle.renderInput から呼ぶ）
  render() {
    if (this.off || this.modal) return;
    const inp = this.B.input, L = this.lock;
    let id = null, u = null;
    if (L && inp && L.kind === 'ult') { id = inp.mode === 'ult' ? 'ultGo' : 'ult'; u = inp.mode === 'ult' ? inp.unit : L.u; }
    else if (L && inp && inp.mode === 'turn') { id = L.kind; u = inp.unit; }
    if (!id) { this.close(); return; }
    if (this.tip && this.tip.key === id + u.uid) return;
    this.open({ ...this.def(id, { u }), key: id + u.uid }, false);
  }
  skip() {
    TUT_IDS.forEach(id => { this.seen[id] = 1; });
    Save.save();
    this.end();
  }
  end() {
    if (this.off) return;
    this.off = true; this.lock = null; this.pending = [];
    this.close();
    const m = this.modal; this.modal = null;
    if (m) m.resolve();
    this.el.remove();
  }
}

// ============================================================
//  探索のひとっとびの説明（物語の段階に tip: 'warp' があるとき。第一章のボスのあと、ネズミの王国から村へ帰るとき）
//    map   探索の画面：右上の MAP のボタンを指す（PC は M のキーでも開ける）
//    go    ワールドマップ：その段階の目的地を指す。押すとひとっとび。地図を閉じたら map にもどる
//  指す所のほかは暗くして、探索の操作はとめる（ほかを押すと札をゆらす。とめているあいだは busy なので、敵も寄ってこない）
//  会話・メニューなど、ほかのものが開いているあいだは出さずに待つ
//  ひとっとびしたとき・「説明をとばす」で、見たことにする（Save.data.tutorial.warp）
// ============================================================
class WarpTutorial extends TutCard {
  // いまいる区画から、その段階の目的地へひとっとびできるときに作る（区画の名前が消えかけるころに出す）
  static make(v) {
    const cur = typeof Story !== 'undefined' && Story.current(), st = cur && cur.step;
    if (!st || st.t !== 'field' || st.tip !== 'warp' || (Save.data.tutorial || {}).warp) return;
    const top = id => FIELD_ZONES[id].parent || id, to = top(st.zone);
    if (top(v.zoneId) === to || !zoneOpen(to) || FIELD_ZONES[to].noAnchor || !(Save.data.fieldVisited || {})[to]) return;
    setTimeout(() => { if (Game.activeField === v && !v.moving && !v.tut && !(Save.data.tutorial || {}).warp) v.tut = new WarpTutorial(v, to); }, 2400);
  }

  constructor(v, to) {
    super(v.root, Tx('ぼうけんのこつ'));
    this.v = v; this.to = to;
    this.phase = null;     // いま指している所：'map' | 'go'（null：ほかのものが開いているので待つ）
    this.held = false;     // 探索の操作をとめている（v.busy を立てたのは、この説明）
    this.el.classList.add('fd-tut');
    // 光の輪の中を押したら、その操作。ほかを押したら札をゆらす。押した指は、探索の画面（スティック・視点・攻撃）に渡さない
    this.el.addEventListener('pointerdown', e => e.stopPropagation());
    this.el.addEventListener('click', e => {
      const r = this.ring.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.nudge();
      else if (this.phase === 'map') { Sfx.click(); this.openMap(); }
      else if (this.phase === 'go') this.go();
    });
    this.tick = this.tick.bind(this);
    this.tick();
  }

  // spot：光の輪で指す所（地図では、目的地のしるし ◆ もいっしょに囲む）
  def(ph) {
    const v = this.v, Z = FIELD_ZONES[this.to], name = Z.mapName || Z.name;
    return ph === 'map'
      ? { title: Tx('ひとっとび'), spot: () => v.root.querySelector('.fd-tr [data-map]'),
        text: Tx('ワールドマップから、行ったことのある場所へ〈ひとっとび〉できる。{0}へも、すぐに帰れる！', name),
        keys: Tx('光っている MAP のボタンを{クリック|タップ}して、地図を開こう。') }
      : { title: Tx('ひとっとび'), spot: () => { const b = v.root.querySelector(`.overlay .wm-node[data-z="${this.to}"]`); return b && [b, b.querySelector('.qm')]; },
        text: Tx('◆ のしるしが、いまの目的地。{0}を{クリック|タップ}すると、ひとっとび！', name),
        keys: Tx('ワールドマップは、いつでも MAP のボタンから開ける。') };
  }
  // 読むだけの説明と同じく、まわりを暗くする。進むのは指す所を押したときだけなので「次へ」は出さない
  open(tip) {
    super.open(tip, true);
    this.card.querySelector('.tut-next').hidden = true;
  }

  // 毎コマ：いま開いているものに合わせて、指す所を変える（地図は M のキー・メニューからも開け閉めできる）
  tick() {
    this.loop = 0;
    if (this.off) return;
    const v = this.v;
    // ほかの区画・画面へ移った（見たことにはしない。段階が同じなら、次の探索の画面でまた出る）
    if (!v.root.isConnected || v.moving || Game.activeField !== v) { this.end(); return; }
    const ph = v.overlayOpen ? (v.root.querySelector('.overlay .wm-box') ? 'go' : null)
      : this.held || !(v.busy || v.talk || v.flight) ? 'map' : null;
    if (ph === 'map') { if (!this.held) v.keys.clear(); v.busy = this.held = true; }
    if (ph !== this.phase) {
      this.phase = ph;
      if (ph) { this.open(this.def(ph)); Sfx.select(); } else this.close();
    }
    this.loop = requestAnimationFrame(this.tick);
  }
  openMap() {
    if (this.held) { this.held = false; this.v.busy = false; }
    this.v.mapMenu();
  }
  // 目的地を押した：見たことにして、地図のそのボタンを押す（ひとっとび）
  go() {
    const b = this.v.root.querySelector(`.overlay .wm-node[data-z="${this.to}"]`);
    this.mark('warp'); this.end();
    if (b) b.click();
  }
  // キー（FieldView.onKey から）：MAP のボタンを指しているあいだは、M で地図を開く。ほかのキーは探索に渡さない
  key(k, isDown) {
    if (this.off || this.phase !== 'map') return false;
    if (isDown && k === 'm') this.openMap();
    return true;
  }
  skip() { this.mark('warp'); this.end(); }
  end() {
    if (this.off) return;
    this.off = true; this.close(); this.el.remove();
    cancelAnimationFrame(this.loop);
    if (this.held) { this.held = false; if (!this.v.moving) this.v.busy = false; }
    if (this.v.tut === this) this.v.tut = null;
  }
}
