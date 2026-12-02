'use strict';
// 起動・画面スケーリング・背景（ふわふわ舞う光の粒）

function fitStage() {
  const app = document.getElementById('app');
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  app.style.transform = `translate(-50%, -50%) scale(${s})`;
  if (typeof GFX !== 'undefined') GFX.resize(s);
}

// スマホ・タブレット：タッチで操作していれば body.touch を付ける（キーを押したらPC表示に戻す）
const Touch = {
  on: false,
  set(on) { if (on === this.on) return; this.on = on; document.body.classList.toggle('touch', on); },
  // 最初のタップで全画面＋横向き固定を試す（対応していないブラウザでは何もしない）
  fullscreen() {
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
    try {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
    } catch (e) { /* 全画面にできなくても遊べる */ }
  },
  init() {
    // 押せない所（aria-disabled="true"）は、もとの押せないボタンと同じく、クリックがどこにも届かないようにする
    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('[aria-disabled="true"]')) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
    this.set(matchMedia('(pointer: coarse)').matches);
    document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.set(true); }, true);
    document.addEventListener('keydown', () => this.set(false), true);
    const fs = e => { if (e.pointerType !== 'touch') return; document.removeEventListener('pointerup', fs); this.fullscreen(); };
    document.addEventListener('pointerup', fs);
    // ピンチでページが拡大されないようにする（iOS Safari は viewport の指定を無視する）
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('contextmenu', e => { if (this.on) e.preventDefault(); });
  },
};
// 文言の中の {PCの文言|タッチの文言} を、いまの操作に合わせて選ぶ（キーの説明は、タッチの側を空にして消す）
const forInput = s => typeof s === 'string' ? s.replace(/\{([^{}|]*)\|([^{}]*)\}/g, (_, pc, touch) => Touch.on ? touch : pc) : s;

// 診断表示（?debug のときだけ）：スマホで 3D 表示が消えたときに、何が起きているかをスクリーンショットで分かるように
function diagHud() {
  const el = document.createElement('div'); el.id = 'diag'; document.body.appendChild(el);
  const errs = [];
  const note = m => { errs.push(m); if (errs.length > 3) errs.shift(); };
  window.addEventListener('error', e => note(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', e => note(String(e.reason && e.reason.message || e.reason)));
  let last = 0, lastT = performance.now();
  setInterval(() => {
    const D = GFX.diag, now = performance.now(), fps = (D.frames - last) * 1000 / (now - lastT); last = D.frames; lastT = now;
    const R = GFX.renderer, c = GFX.canvas, f = Game.activeField, cam = GFX.view && GFX.view.camera && GFX.view.camera.position;
    let lost = '?'; try { lost = R.getContext().isContextLost() ? 'LOST' : 'ok'; } catch (e) { lost = 'err'; }
    const mem = performance.memory ? ` heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)}MB` : '';
    el.textContent = [
      `3D ${lost}  止まった ${D.lost} / 戻った ${D.restored} / 作り直し ${D.rebuilt}${D.rebuildFail ? ' 失敗:' + D.rebuildFail : ''}`,
      `fps ${fps.toFixed(0)}  画質 ${GFX.tier}${GFX.dimmed ? '  窓' : ''}  pr ${GFX.pixelRatio.toFixed(2)}  canvas ${c ? `${c.width}x${c.height} ${c.isConnected ? '' : '外れ'} 不透明度${c.style.opacity}` : 'なし'}`,
      R ? `画像 ${R.info.memory.textures}  形 ${R.info.memory.geometries}  シェーダー ${R.info.programs ? R.info.programs.length : '?'}  描画 ${R.info.render.calls}回${mem}` : '',
      `場所 ${f ? f.zoneId : '-'}  カメラ ${cam ? [cam.x, cam.y, cam.z].map(v => v.toFixed(1)).join(',') : '-'}  距離 ${f && f.curDist != null ? f.curDist.toFixed(1) : '-'}`,
      ...errs.map(m => 'エラー: ' + m),
    ].filter(Boolean).join('\n');
  }, 500);
}

function floaties() {
  const cv = document.getElementById('sky'), ctx = cv.getContext('2d');
  let w, h, dots;
  const resize = () => {
    w = cv.width = window.innerWidth; h = cv.height = window.innerHeight;
    dots = Array.from({ length: Math.floor(w * h / 9000) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: Math.random() * 2.2 + 0.6,
      p: Math.random() * Math.PI * 2, s: Math.random() * 0.02 + 0.005, v: Math.random() * 0.3 + 0.1, c: ['#fff4c8', '#ffd8e8', '#d8f0ff'][Math.floor(Math.random() * 3)],
    }));
  };
  resize(); window.addEventListener('resize', resize);
  let next = 0;
  const tick = now => {
    requestAnimationFrame(tick);
    // 省エネのときは、3D を出している間は止めておく（ほとんど隠れている）。出していないときも 30fps にする（GFX の tick と同じく決まった時刻ごと）
    if (GFX.eco) {
      if (GFX.view || now < next - 4) return;
      next = now - next > 1000 / 30 ? now + 1000 / 30 : next + 1000 / 30;
    }
    ctx.clearRect(0, 0, w, h);
    const k = GFX.eco ? 2 : 1;   // 30fps のときは 1 コマで 2 コマぶん動かす
    for (const d of dots) {
      d.p += d.s * k; d.y -= d.v * k; d.x += Math.sin(d.p) * 0.3 * k; if (d.y < -5) { d.y = h + 5; d.x = Math.random() * w; }
      ctx.globalAlpha = 0.35 + Math.sin(d.p) * 0.3;
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
  };
  tick(0);
}

window.addEventListener('DOMContentLoaded', () => {
  App.el = document.getElementById('app');
  Lang.apply();
  const rot = document.getElementById('rotate');
  rot.querySelector('b').textContent = Tx('スマホを横にしてね'); rot.querySelector('small').textContent = Tx('このゲームは横画面で遊べます');
  Save.load();
  GFX.init(App.el);
  Touch.init();
  fitStage(); window.addEventListener('resize', fitStage);
  // スマホを回したとき、アドレスバーが出入りしたときも合わせ直す
  window.addEventListener('orientationchange', () => setTimeout(fitStage, 200));
  if (window.visualViewport) visualViewport.addEventListener('resize', fitStage);
  floaties();
  if (Debug.on && GFX.ok) diagHud();
  document.addEventListener('pointerdown', () => Sfx.init(), { once: true });
  App.go(TitleScreen);
});
