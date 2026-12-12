// 攻略動画：探索の仕掛けを解くところを、字幕と道すじの点つきで撮って、BGM・効果音といっしょに mp4 にする。
//   node tools/promo/guide.mjs <場面> [出力のフォルダ]     （出力の既定は promo/guide/<場面>/）
//   --rec で撮るだけ、--make で撮ったコマから音と mp4 だけ。PROMO_SCALE=0.5 で下見（960×540）
// 撮り方は tools/promo/rec.mjs と同じ（仮の時計で 1/30 秒ずつ進めては撮る）。画面はゲームの 1280×720 を 1.5 倍（1920×1080）。
// 字幕・見出し・道すじの点はページの中に出して、ゲームの画面といっしょに撮る（ゲームの会話のウィンドウは出さず、すぐ送る）。
//   字幕の <b> は自分（金の輪）の色、<i> は影（紫の輪）の色
// 先にサーバーを動かしておく（`PORT=8937 node .claude/serve.js`。プレビューなら PROMO_URL=http://127.0.0.1:<port>/index.html?debug）。
// 場面は下の GUIDES：
//   shadow  第七章 樹の地下 B2「影の回廊」：はじめに B1 の根の橋のおしらせ（外から入りなおすと橋がかからない → 古い石碑で実をもどす）、
//           そのあと影の部屋三つ（ひだまりをよける・柱で影をずらす・前後も逆の影）を縦横だけの最短の道すじで（宝箱には寄らない）
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session, FPS } from './rec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), [NAME, outArg] = args.filter(a => !a.startsWith('--'));
const ONLY_REC = args.includes('--rec'), ONLY_MAKE = args.includes('--make');

// ページの中の補助（G）：道すじどおりに歩かせる・カメラ・字幕・道すじの点
const GUIDE_JS = `(() => {
  const FV = FieldView.prototype, upd = FV.update;
  const G = window.G = { route: null, run: false, stop: null, cam: null, cur: null, dots: [], capOn: false };
  // 歩かせる：update の前に、道すじの次の点へ向けて「前へ」を押す。曲がり角は 1 コマで向きを変え、最後の点の手前で手をはなして止まる
  FV.update = function (...a) { if (this === Game.activeField) G.steer(this); return upd.apply(this, a); };
  //   turn（0〜1）を 1 より小さくすると、向きを 1 コマにその割合ずつ変える（プレイしているときのカメラで撮るとき。カメラがぱっと回らない）
  G.go = (pts, run, turn = 1) => { G.route = pts.length ? pts.map(([x, z]) => ({ x, z })) : null; G.run = !!run; G.turn = turn; return true; };
  // その場で (x, z) のほうへふり向く（カメラごと。1 コマに turn の割合ずつ）
  G.face = (x, z, turn = 0.1) => { G.faceTo = { x, z, turn }; return true; };
  G.steer = v => {
    if (G.faceTo) {
      const f = G.faceTo, p = v.player.pos, yaw = Math.atan2(-(f.x - p.x), -(f.z - p.z)), diff = Math.atan2(Math.sin(yaw - v.camYaw), Math.cos(yaw - v.camYaw));
      v.keys.clear(); v.camYaw += diff * f.turn; v.player.yaw = lerpAngle(v.player.yaw, Math.atan2(f.x - p.x, f.z - p.z), f.turn);
      if (Math.abs(diff) < 0.02) G.faceTo = null;
      return;
    }
    if (!G.route) return;
    if (G.stop && G.stop(v)) { G.route = null; G.stop = null; v.keys.clear(); return; }
    const p = v.player.pos, step = G.turn < 1 ? 0.7 : Math.max(v.player.speed, 1) / 30;
    let w = G.route[0], dist = Math.hypot(w.x - p.x, w.z - p.z);
    while (G.route.length > 1 && dist < step) { G.route.shift(); w = G.route[0]; dist = Math.hypot(w.x - p.x, w.z - p.z); }
    // 手をはなしてから止まるまでに進む道のり（速さ × 0.084）
    if (G.route.length === 1 && dist < v.player.speed * 0.084 + 0.02) { G.route = null; v.keys.clear(); return; }
    const yaw = Math.atan2(-(w.x - p.x), -(w.z - p.z));
    if (G.turn < 1) {
      // 向きのずれが大きいうちは、足を止めてふり向く（歩きながらだと、点のまわりを回ってしまう）
      const diff = Math.atan2(Math.sin(yaw - v.camYaw), Math.cos(yaw - v.camYaw));
      v.camYaw += diff * G.turn;
      if (Math.abs(diff) > 0.45) { v.keys.delete('w'); v.keys.delete('shift'); return; }
    } else v.camYaw = yaw;
    v.keys.add('w'); if (G.run) v.keys.add('shift'); else v.keys.delete('shift');
  };
  G.state = () => { const v = Game.activeField; return JSON.stringify([v.talk ? 'talk' : G.route || G.faceTo || v.player.speed > 0.15 ? 'walk' : 'done', G.route ? G.route.length : 0]); };
  // カメラ：{ pos, look } で固定、{ look: [x, z], h } でその点を上から（南へ h × tilt ずらした所から、北を向いて見下ろす）、look がなければ先頭の子を。k はなめらかさ。
  //   null ならゲームのカメラ（プレイしているときの、先頭の子のうしろから）
  P.cam = v => {
    const c = G.cam; if (!c) return;
    const p = v.player.pos; let pos, look;
    if (c.pos) { pos = V3(...c.pos); look = V3(...c.look); }
    else { const [x, z] = c.look || [p.x, p.z], y = c.look ? 0 : p.y; look = V3(x, y, z); pos = V3(x, y + c.h, z + c.h * (c.tilt ?? 0.32)); }
    if (!G.cur || c.snap) { G.cur = { pos: pos.clone(), look: look.clone() }; c.snap = false; }
    const k = c.k ?? 0.05; G.cur.pos.lerp(pos, k); G.cur.look.lerp(look, k);
    v.camera.position.copy(G.cur.pos); v.camera.lookAt(G.cur.look);
    if (c.fov && v.camera.fov !== c.fov) { v.camera.fov = c.fov; v.camera.updateProjectionMatrix(); }
  };
  // 字幕（下）と見出し（左上）。null で消す
  G.cap = html => { const e = document.getElementById('gd-cap'); e.classList.toggle('on', !!html); if (html) { e.querySelector('div').innerHTML = html; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } return true; };
  G.step = html => { const e = document.getElementById('gd-step'); e.classList.toggle('on', !!html); if (html) { e.innerHTML = html; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } return true; };
  // 道すじの点（床に、金か紫の小さな丸を 0.55m おきに）。終わりの点は大きめ
  G.path = (pts, col) => {
    const v = Game.activeField, grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: hdr(col, 1.6), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const dot = (x, z, r) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, v.gy(x, z) + 0.07, z); m.renderOrder = 5; grp.add(m); };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.55));
      for (let j = i ? 1 : 0; j <= n; j++) dot(ax + (bx - ax) * j / n, az + (bz - az) * j / n, 0.14);
    }
    const [ex, ez] = pts[pts.length - 1]; dot(ex, ez, 0.3);
    v.scene.add(grp); G.dots.push(grp); return true;
  };
  // 見下ろすと、天井をまたぐ根（壁の根といっしょの一つの形。高さ 0〜7、区画の長さいっぱい）が、部屋を横切る黒い筋に見える。上から見るあいだだけ隠す
  G.roof = show => {
    const v = Game.activeField, b = new THREE.Box3();
    for (const o of v.scene.children) if (o.isMesh && o.material && o.material.color && o.material.color.getHexString() === '8a6040') {
      b.setFromObject(o); if (b.max.y > 6.5 && b.min.y < 0.5 && b.max.z - b.min.z > 60) o.visible = show;
    }
    return true;
  };
  // お知らせ（画面のはしに出る短い文）を出すか
  G.toasts = show => { document.body.classList.toggle('gd-notoast', !show); return true; };
  G.clearPath = () => { G.dots.forEach(g => Game.activeField.scene.remove(g)); G.dots = []; return true; };
  // 字幕・見出しの見た目。探索の画面の部品は、地名・お知らせ・調べるの札（石碑など）だけ残す。会話のウィンドウは出さない（会話はすぐ送る）
  const st = document.createElement('style');
  st.textContent = \`
    .fd-quest, .fd-qd, .fd-qmark, .fd-team, .fd-tr, .fd-map, .fd-zone, .fd-actions, .fd-stick, .fd-pad, .fd-help, .fd-talk, .fd-key, #touch, .touch-ui, .tc { display: none !important; }
    #gd-cap { position: fixed; left: 0; right: 0; bottom: 26px; display: flex; justify-content: center; pointer-events: none; z-index: 50; opacity: 0; transition: opacity .25s; }
    #gd-cap.on { opacity: 1; }
    #gd-cap > div { max-width: 1060px; padding: 12px 34px 14px; border-radius: 18px; background: rgba(22, 14, 34, .82); border: 2px solid rgba(255, 214, 107, .55);
      box-shadow: 0 6px 24px rgba(0, 0, 0, .45); color: #fff8ea; font-size: 27px; font-weight: 700; line-height: 1.5; letter-spacing: .04em; text-align: center; }
    #gd-cap.pop > div { animation: gdPop .35s ease-out; }
    #gd-cap b { color: #ffd66b; } #gd-cap i { color: #d2a8ff; font-style: normal; } #gd-cap small { display: block; font-size: 20px; font-weight: 600; opacity: .8; }
    #gd-step { position: fixed; left: 26px; top: 22px; padding: 8px 20px 9px; border-radius: 12px; background: rgba(22, 14, 34, .78); border-left: 5px solid #ffd66b;
      color: #fff8ea; font-size: 23px; font-weight: 800; letter-spacing: .06em; z-index: 50; opacity: 0; transition: opacity .3s; pointer-events: none; }
    #gd-step.on { opacity: 1; } #gd-step.pop { animation: gdPop .35s ease-out; } #gd-step small { color: #ffd66b; font-size: 16px; margin-right: 10px; letter-spacing: .1em; }
    body.gd-notoast .fd-toasts { display: none !important; }
    #gd-fade { position: fixed; inset: 0; background: #000; opacity: 0; z-index: 60; pointer-events: none; }
    @keyframes gdPop { from { transform: translateY(10px); } to { transform: none; } }\`;
  document.head.appendChild(st);
  document.body.insertAdjacentHTML('beforeend', '<div id="gd-cap"><div></div></div><div id="gd-step"></div><div id="gd-fade"></div>');
  return true;
})()`;

// 直に呼ばれた Sfx.tone・Sfx.noise も記録する（影があらわれる・ひだまりでもどる・影がもどる音など。rec.mjs の記録は Sfx の関数だけ）。
//   ほかの Sfx の関数の中から呼ばれたものは、その関数ごと記録されているので数えない
const TONE_LOG = `(() => {
  let depth = 0;
  for (const k of Object.keys(Sfx)) {
    if (typeof Sfx[k] !== 'function' || ['init', 'setVol'].includes(k)) continue;
    const f = Sfx[k], raw = k === 'tone' || k === 'noise';
    Sfx[k] = function (...a) {
      if (raw && !depth && window.__sfxT0 != null) __sfx.push({ t: (__vt() - __sfxT0) / 1000, k, a });
      depth++; try { return f.apply(this, a); } finally { depth--; }
    };
  }
  return true;
})()`;

// 撮るときの道具（Node の側）
function tools(api) {
  const frame = () => api.rec(1 / FPS);
  const T = {
    ev: api.ev,
    rec: sec => api.rec(sec),
    cap: html => api.ev(`G.cap(${JSON.stringify(html)})`),
    step: html => api.ev(`G.step(${JSON.stringify(html)})`),
    cam: c => api.ev(`G.cam = ${JSON.stringify(c)}; true`),
    path: (pts, col) => api.ev(`G.path(${JSON.stringify(pts)}, ${JSON.stringify(col)})`),
    clearPath: () => api.ev(`G.clearPath()`),
    // 字幕と道すじの点を消す
    quiet: () => api.ev(`G.cap(null); G.clearPath()`),
    // 黒へ溶ける・黒から出る（sec 秒）
    fade: sec => api.ev(`{ const e = document.getElementById('gd-fade'); e.style.transition = 'opacity ${sec}s linear'; e.style.opacity = 1; } true`),
    unfade: sec => api.ev(`{ const e = document.getElementById('gd-fade'); e.style.transition = 'opacity ${sec}s linear'; e.style.opacity = 0; } true`),
    // 撮らずに時間を進める（区画の読みこみなど）。効果音の記録は、そのあいだのぶんを捨てて、時計をコマにそろえなおす
    skip: async sec => {
      const a = await api.ev(`__vt()`);
      await api.run(sec);
      await api.ev(`{ const t = (${a} - __sfxT0) / 1000; for (let i = __sfx.length - 1; i >= 0; i--) if (__sfx[i].t > t) __sfx.splice(i, 1); __sfxT0 += __vt() - ${a}; } true`);
    },
    mark: api.mark,
    // 条件が真になるまで撮る
    until: async (cond, max = 30) => { for (let i = 0; i < max * FPS; i++) { if (await api.ev(cond)) return true; await frame(); } console.warn('待ちきれなかった:', cond); return false; },
    // 会話は出さずに、すぐ送る。影がもどる演出のあいだ（busy）は撮る。メニュー（overlayOpen）が開いたら、そこで返る
    talk: async () => {
      for (let n = 0; n < 9000; n++) {
        const s = await api.ev(`{ const v = Game.activeField; for (let k = 0; v.talk && k < 20; k++) v.advanceTalk(); v.busy && !v.overlayOpen ? 1 : 0 }`);
        if (!s) return;
        await frame();
      }
    },
    // i 番目の影の部屋が解けて、影がもどりおわるまで撮る（輪の中で 0.35 秒待つ → 影の言葉（送る）→ 影がもどる → いばらが消える）
    merge: async i => {
      for (let n = 0; n < 30 * FPS; n++) {
        if (await api.ev(`{ const v = Game.activeField, o = v.shadowObjs[${i}]; for (let k = 0; v.talk && k < 20; k++) v.advanceTalk(); o.solved && !o.merging && !v.talk && !v.busy ? 1 : 0 }`)) return;
        await frame();
      }
      console.warn('影がもどらなかった:', i);
    },
    // 道すじ（[[x, z], …]）どおりに歩く。とちゅうの会話は送ってから続ける（会話の前に onTalk を呼ぶ。字幕と道すじの点を消すなど）。
    //   stop（ページの中の式。v は探索の画面）が真になったら、そこで止まる。at[k] は k 番目の点へ向かいはじめたときに呼ぶ（字幕を変えるなど）
    walk: async (pts, { run = false, stop = null, onTalk = null, turn = 1, at = {} } = {}) => {
      await api.ev(`G.go(${JSON.stringify(pts)}, ${run}, ${turn}); G.stop = ${stop ? `v => (${stop})` : 'null'}; true`);
      let seen = 0;
      for (let i = 0; i < 90 * FPS; i++) {
        const [s, left] = JSON.parse(await api.ev(`G.state()`));
        const k = s === 'done' || !left ? pts.length : pts.length - left;
        while (seen < k && seen < pts.length - 1) { seen++; if (at[seen]) await at[seen](); }
        if (s === 'done') return;
        if (s === 'talk') { if (onTalk) { await onTalk(); onTalk = null; } await T.talk(); } else await frame();
      }
      console.warn('歩ききれなかった:', JSON.stringify(pts));
    },
    // その場でふり向く
    face: async (x, z, turn = 0.1) => { await api.ev(`G.face(${x}, ${z}, ${turn})`); await T.walk([]); },
    // 先頭の子の位置（たしかめ用）
    where: () => api.ev(`{ const v = Game.activeField, p = v.player.pos, o = (v.shadowObjs || []).find(o => o.active); JSON.stringify({ p: [+p.x.toFixed(2), +p.z.toFixed(2)], sh: o && o.sh ? [+o.sh.pos.x.toFixed(2), +o.sh.pos.z.toFixed(2)] : null }) }`),
  };
  return T;
}

// 場面
const GUIDES = {
  // 第七章 樹の地下 B2「影の回廊」。物語は B2 に下りてきたところ（c7_02b のあと）。敵は消しておく（戦いは攻略に関係しない）。
  //   部屋（area）は北から ①(0, -25) ②(0, -5) ③(0, 19)。影の部屋の作りは js/field-zones.js の tree_under_2、解き方は tools/check-maps.js の shadows
  shadow: {
    bgm: 'root',
    async run(g, api) {
      // はじめに、おしらせ：B1「しおれた根の洞」を抜けたあと（実は奥の根の扉にそなえたまま）に外から入りなおすと、実が谷の向こうにあって、
      //   入口の正面の根の橋がかからない。石段を下りた正面の古い石碑で、実をはじめのゆりかごへもどすと、橋がまたかかる（FieldView.fruitResetMenu）。
      //   ここはプレイしているときのカメラ（先頭の子のうしろから）で撮る。石段の上から下りてきて、橋のない谷を見て、石碑を調べて、かかった橋を渡る
      await api.ev(`P.prep(6, 4); Object.assign(Save.data.flags, { tree_under_fruit: [5, 9, 10], tree_under_lit: 7, treeKnot1: true, treeKnot2: true }); Save.save();
        P.field('tree_under', 0, -28.6, 0)`);
      await api.run(2.5);
      // カメラは少し上から・少し引いて（プレイ中にドラッグ・ホイールでできる範囲）。谷と橋が、子たちのかげにかくれないように
      await api.ev(`P.noFoes(); { const v = Game.activeField; v.camPitch = 0.72; v.camDist = 6.2; } true`);
      await api.ev(GUIDE_JS);
      await api.ev(TONE_LOG);
      await api.run(0.4);
      await api.start(g.out);
      await api.ev(`Game.activeField.showZoneTitle(); true`);
      await g.rec(0.6);
      await g.step('<small>はじめに</small>B1の根の橋が渡れないとき');
      await g.cap('一度ダンジョンの外に出てからもどると、<br>B1「しおれた根の洞」の<b>根の橋</b>がかからず、渡れないことがある');
      await g.rec(0.8);
      await g.walk([[0, -23.2]], { turn: 0.12 });
      await g.rec(2.6);
      await g.cap('そんなときは、石段を下りた正面の<b>古い石碑</b>を調べる');
      // 石碑は西がわから調べる（北がわに立つと、うしろの壁でカメラが寄って、リセットの光で画面が白くとぶ）
      await g.face(1.3, -23.2, 0.1);
      await g.walk([[1.3, -23.2]], { turn: 0.12 });
      await g.rec(0.6);
      await g.cap(null);
      await api.ev(`{ const v = Game.activeField, it = v.nearestInteract(); if (it && it.type === 'note') v.interact(); } true`);
      await g.talk();   // 石碑の言葉（出さずに送る）→ 実をもどすメニュー
      await g.rec(2.2);
      await api.ev(`document.querySelector('.overlay [data-reset]').click(); true`);
      await g.rec(0.6);
      await g.cap('実がはじめの場所にもどり（リセット）、<br><b>根の橋</b>がまたかかって、渡れるようになる<small>光った実と、ほどけた根の扉は、そのまま</small>');
      await g.face(-1, -23.2, 0.1);
      await g.walk([[-1, -23.2]], { turn: 0.1 });
      await g.face(-1, -20, 0.1);
      await g.rec(0.8);
      await g.walk([[-1, -18.8]], { turn: 0.1 });
      await g.rec(1.6);
      if (process.env.GUIDE_PART === 'notice') return;
      // B2 へ。ここからは、お知らせ（影のことば）も出さない
      await g.fade(0.7);
      await g.rec(0.8);
      await g.quiet(); await g.step(null);
      await api.ev(`P.field('tree_under_2', 0, -40, 0)`);
      await g.skip(2.5);
      await api.ev(`P.noFoes(); G.toasts(false)`);
      // 影の回廊のはじめ：石段を下りてきた 4 匹を前から
      await g.cam({ pos: [0.5, 1.75, -36.6], look: [0, 0.8, -40.7], snap: true });
      await g.skip(0.3);
      await g.unfade(0.6);
      await api.ev(`Game.activeField.showZoneTitle(); true`);
      await g.rec(1);
      await g.step('<small>第七章</small>影の回廊　攻略');
      await g.rec(1);
      await g.cap('影の部屋は<b>3つ</b>。はなれた<i>影</i>をつれもどすと、<br>部屋の出口をふさぐ<i>影のいばら</i>が消える');
      await g.rec(2.6);
      // 道すじは縦横だけ（斜めはわかりにくい）。手順は tools/check-maps.js の最短（0.5m 刻みの縦横）に、柱・出っぱりから余裕をとったもの
      // 部屋①：ひだまりをよける。影は左右が逆。先に西へ 6.5m 行ってから南へ下りると、影はひだまり（3.5, -26）の東を通る
      await api.ev(`G.roof(false)`);
      await g.cam({ look: [0, -24.5], h: 20, k: 0.035 });
      await g.cap(null);
      await g.walk([[0, -33.4]]);
      await g.step('<small>部屋①</small>ひだまりをよける');
      await g.cap('<b>自分は金の輪</b>へ、<i>影は紫の輪</i>へ。<i>影</i>は左右が逆に動き、<br>ひだまり（光）に入ると入口へもどされる');
      await g.path([[0, -31.2], [-6.5, -31.2], [-6.5, -21.4]], '#ffd66b');
      await g.path([[0, -31.2], [6.5, -31.2], [6.5, -21.4]], '#b07aff');
      await g.rec(3.4);
      await g.cap('先に<b>西へ</b>行ってから<b>南へ</b>下りれば、<br><i>影</i>はひだまりの横を通る');
      await g.walk([[0, -31.2], [-6.5, -31.2], [-6.5, -21.4]]);
      await g.merge(0);   // 影がもどる（会話は送る）。いばらが消える
      await g.quiet();
      console.log('部屋①', await g.where());
      // 部屋②：柱で影をずらす。輪は左右対称の位置にないので、影を柱の西の面に押しつけて、自分だけ西へ 4m 進む
      await g.cam({ look: [0, -4.3], h: 23.5, k: 0.035 });
      await g.walk([[0, -21.4], [0, -14.6]]);
      await g.step('<small>部屋②</small>柱で影をずらす');
      await g.cap('<b>金の輪</b>と<i>紫の輪</i>は、左右対称の位置にない。<br><b>柱</b>で<i>影</i>を止めて、自分と影の位置をずらす');
      await g.path([[0, -12.8], [-3.4, -12.8], [-3.4, -5], [-7.6, -5], [-7.6, 1], [-9, 1]], '#ffd66b');
      await g.path([[0, -12.8], [3.4, -12.8], [3.4, -5]], '#b07aff');
      await g.path([[3.6, -5], [3.6, 1], [5, 1]], '#b07aff');
      await g.rec(3.4);
      await g.walk([[0, -12.8], [-3.4, -12.8], [-3.4, -5], [-7.6, -5], [-7.6, 1], [-9, 1]], { at: {
        3: () => g.cap('<b>西へ</b>。<i>影</i>は柱にぶつかって止まり、自分だけが進む'),
        4: () => g.cap('ずれができた。あとは輪へ'),
      } });
      console.log('部屋② 終わり', await g.where());
      await g.merge(1);
      await g.quiet();
      console.log('部屋②', await g.where());
      // 部屋③：前後も逆の影（部屋のまんなか (0, 19) をはさんで反対がわ）。影を南西の壁の出っぱりの北の面に押しつけて、自分だけ北へ 6m 進む
      await g.cam({ look: [0, 21], h: 27.5, k: 0.035 });
      await g.walk([[0, 1], [0, 7.4]]);
      await g.step('<small>部屋③</small>前後も逆の影');
      await g.cap('この部屋の<i>影</i>は、<b>前後も逆</b>。<br>南西の<b>壁の出っぱり</b>で<i>影</i>を止めて、前後をずらす');
      await g.path([[0, 9.2], [3.2, 9.2], [3.2, 16.8], [9, 16.8], [9, 11.5], [1, 11.5]], '#ffd66b');
      await g.path([[0, 28.8], [-3.2, 28.8], [-3.2, 21.2], [-9, 21.2]], '#b07aff');
      await g.path([[-9, 21.6], [-1, 21.6]], '#b07aff');
      await g.rec(3.6);
      await g.walk([[0, 9.2], [3.2, 9.2], [3.2, 16.8], [9, 16.8], [9, 11.5], [1, 11.5]], { at: {
        4: () => g.cap('<b>北へ</b>。<i>影</i>は南へ動こうとして、出っぱりにぶつかって止まる'),
        5: () => g.cap('あとは<b>西へ</b>。自分と影が、そろって輪の中へ'),
      } });
      console.log('部屋③ 終わり', await g.where());
      await g.merge(2);
      await g.quiet();
      console.log('部屋③', await g.where());
      // 出口：南の石段から B3 へ
      await g.step('<small>B3へ</small>樹の心臓の間');
      await g.cam({ look: null, h: 13, k: 0.04 });
      await g.walk([[1, 37.2]]);
      await g.rec(0.4);
      await g.fade(1.2);
      await g.rec(1.6);
    },
  },
};

const G0 = GUIDES[NAME];
if (!G0) { console.error('場面:', Object.keys(GUIDES).join(' ')); process.exit(1); }
const OUT = resolve(outArg || join(ROOT, 'promo/guide', NAME)), FRAMES = join(OUT, 'frames');

if (!ONLY_MAKE) {
  const t = Date.now();
  rmSync(FRAMES, { recursive: true, force: true });
  const view = { w: 1280, h: 720, scale: +(process.env.PROMO_SCALE || 1.5) };
  await session(async api => {
    const g = tools(api); g.out = FRAMES;
    await G0.run(g, api);
    const n = await api.stop();
    console.log(`${NAME}: ${n} コマ（${(n / FPS).toFixed(1)} 秒）を ${FRAMES} へ。${((Date.now() - t) / 1000).toFixed(0)} 秒かかった`);
  }, view);
}
if (ONLY_REC) process.exit(0);

// 音：BGM（区画の曲を頭から）と、撮ったときの効果音を、ゲームの audio.js でオフラインに書き出す（make.mjs と同じ通り道）
const N = readdirSync(FRAMES).filter(f => f.endsWith('.jpg')).length, DUR = N / FPS;
const events = JSON.parse(readFileSync(join(FRAMES, 'sfx.json'), 'utf8')).map(e => ({ ...e, t: Math.max(0, e.t - 1 / FPS) }));
const wav = join(OUT, 'audio.wav');
await session(async api => {
  const b64 = await api.ev(`(async () => {
    const SR = 48000, DUR = ${DUR}, events = ${JSON.stringify(events)};
    const mctx = new OfflineAudioContext(2, Math.ceil(SR * (DUR + 1)), SR);
    const mp = new MusicPlayer(mctx, mctx.destination, TRACKS[${JSON.stringify(G0.bgm)}]); mp.schedule(DUR + 1);
    const music = await mctx.startRendering();
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * DUR), SR);
    const master = ctx.createGain(); master.gain.value = 2.5;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    master.connect(lim); lim.connect(ctx.destination);
    const bgm = ctx.createGain(), se = ctx.createGain(); bgm.connect(master); se.connect(master);
    const g = ctx.createGain(), v = 0.16 * Music.vol; g.connect(bgm);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(v, 0.6); g.gain.setValueAtTime(v, DUR - 2); g.gain.linearRampToValueAtTime(0, DUR);
    const src = ctx.createBufferSource(); src.buffer = music; src.connect(g); src.start(0, 0.1);
    let now = 0;
    const px = new Proxy(ctx, { get(t, k) { if (k === 'currentTime') return now; const x = Reflect.get(t, k, t); return typeof x === 'function' ? x.bind(t) : x; } });
    const S = Object.create(Sfx); S.ctx = px; S.se = se; S.on = true;
    for (const e of events) { now = e.t; try { S[e.k](...e.a); } catch (err) { console.error(e.k, err); } }
    const buf = await ctx.startRendering();
    const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1), dv = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) for (const [c, d] of [[0, L], [1, R]]) dv.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
    const u8 = new Uint8Array(dv.buffer); let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  })()`);
  writeFileSync(wav, Buffer.from(b64, 'base64'));
});

// mp4（1920×1080・30fps・H.264 は 10Mbps まで・AAC）。ゲームの音量のままだと小さいので、YouTube のふつう（-14〜-16 LUFS）まで上げる
const mp4 = join(OUT, `${NAME}.mp4`);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(FRAMES, '%05d.jpg'), '-i', wav,
  '-af', 'volume=10.5dB,alimiter=limit=0.85:level=false', '-vf', 'scale=1920:1080:flags=lanczos,setsar=1',
  '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-crf', '20', '-maxrate', '10M', '-bufsize', '20M', '-preset', 'slow',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest', mp4], { stdio: 'inherit' });
console.log(`書き出した：${mp4}（${DUR.toFixed(1)} 秒）`);
