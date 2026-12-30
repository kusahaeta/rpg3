'use strict';
// ============================================================
//  3D描画コア：レンダラー／ポストエフェクト／トゥイーン／パーティクル／VFX
// ============================================================
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const Ease = {
  linear: t => t,
  inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  back: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
// sRGB の16進色を HDR 強度付きのリニアカラーへ
const hdr = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// 光のにじみの前に、壊れた値（NaN・無限大）を 0 にし、明るすぎる値を 64 までに収める。
// 1 画素でも NaN があると、光のにじみのぼかしで画面全体に広がり、真っ黒（透明）になる（iPhone で起きた）。
// iPhone の GPU では min / max で NaN を消せないので、数値のビットを見て判定する（指数部がすべて 1 なら NaN か無限大）
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      highp vec4 c = texture2D(tDiffuse, vUv);
      bvec4 bad = equal(floatBitsToUint(c) & uvec4(0x7f800000u), uvec4(0x7f800000u));
      if (bad.x) c.x = 0.0; if (bad.y) c.y = 0.0; if (bad.z) c.z = 0.0; if (bad.w) c.w = 1.0;
      gl_FragColor = clamp(c, 0.0, 64.0);
    }`,
};

// 色の仕上げ：周辺減光・フラッシュ・彩度・色味・色収差・粒子。最後のトーンマッピング（OutputPass）の直前に、同じ処理の中で行う（fuseGrade）
const GRADE_PARS = `uniform float vignette, flash, desat, time, aberr; uniform vec3 flashColor, tint;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }`;
const GRADE_MAIN = `
      vec2 d = vUv - 0.5;
      vec4 c = texture2D(tDiffuse, vUv);
      if (aberr > 0.0) { c.r = texture2D(tDiffuse, vUv + d * aberr).r; c.b = texture2D(tDiffuse, vUv - d * aberr).b; }
      float v = 1.0 - dot(d, d) * vignette;
      c.rgb *= clamp(v, 0.0, 1.0) * tint;
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(c.rgb, vec3(l), desat);
      c.rgb = mix(c.rgb, flashColor, flash);
      c.rgb += (hash(vUv * 900.0 + time) - 0.5) * 0.012;
      gl_FragColor = c;`;
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, vignette: { value: 1.15 }, flash: { value: 0 }, flashColor: { value: new THREE.Color(1, 1, 1) },
    desat: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, aberr: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    ${GRADE_PARS}
    void main(){${GRADE_MAIN}
    }`,
};
// 色の仕上げを OutputPass のシェーダーに入れて、画面全体を読み書きする処理を 1 回減らす（非力なスマホで 1 コマ 3ms ほど）。
// uniforms は grade（composer には入れない）と同じものを使うので、GFX.grade.uniforms を書きかえればそのまま効く。
// three.js の OutputPass の中身が変わって入れられなかったときは false（grade を別の処理として残す）
function fuseGrade(output, grade) {
  const m = output.material, src = 'gl_FragColor = texture2D( tDiffuse, vUv );', head = 'uniform sampler2D tDiffuse;';
  if (!m || !m.fragmentShader.includes(src) || !m.fragmentShader.includes(head)) return false;
  m.fragmentShader = m.fragmentShader.replace(head, head + '\n' + GRADE_PARS).replace(src, GRADE_MAIN);
  for (const k in grade.uniforms) if (k !== 'tDiffuse') m.uniforms[k] = grade.uniforms[k];
  m.needsUpdate = true;
  return true;
}

// 画質の段階。スマホは省エネから始め、それでもコマ数が足りなければ軽量へ落とす（GFX.watchFps）
//   prMax：画面の細かさ（devicePixelRatio × 画面の縮み）の上限。shadow：影の画像の大きさ。bloom：光のにじみ。
//   trim：小さな部品（足・しっぽ・耳など）は影を落とさない（GFX.tierPass）。
//   cheap：金属でない MeshStandardMaterial のつや（光の照り返し）を省き、拡散光だけで照らす（cheapLight）。空の雲も粗くする（skyOctaves）
//   Galaxy A21 での確かめ（2026-10）：画面の細かさ・つや・空の計算が重く、光のにじみは 1 割ほど。影のふちのぼかしはほとんど変わらない
const GFX_TIERS = [
  { name: 'なめらか（60fps）', fps: 60, prMax: 2, smaa: true, shadow: 2048, bloom: true, trim: false, cheap: false },
  { name: '省エネ（30fps）', fps: 30, prMax: 1, smaa: false, shadow: 1024, bloom: true, trim: false, cheap: false },
  // 軽量の細かさ 0.65（832x468）：A21 のごろごろ切り通しの北向きで 0.75 の 16.6fps → 20.9fps。見た目は輪郭が少しやわらかくなる程度（2026-11）
  { name: '軽量（30fps・画面を粗く）', fps: 30, prMax: 0.65, smaa: false, shadow: 1024, bloom: false, trim: true, cheap: true },
];

const GFX = {
  ok: false, renderer: null, composer: null, view: null, tweens: [], time: 0, timeScale: 1, pixelRatio: 1,
  // tier：画質の段階（GFX_TIERS の番号）。eco は省エネ以下（30fps）、low は軽量
  tier: 0, Q: GFX_TIERS[0], eco: false, low: false, appScale: 1, lastFrame: 0, frameNo: 0,
  // dimmed：メニューなどの窓を開いていて、3D が暗く隠れている（tick でときどき見る）。nextFrame：省エネで次に描く時刻
  dimmed: false, dimCheck: 0, nextFrame: 0,
  // 診断（?debug のとき画面に出す）：3D 描画が止められた・戻った・作り直した回数、描いたコマ数
  diag: { lost: 0, restored: 0, rebuilt: 0, rebuildFail: '', frames: 0 },
  shakeAmt: 0,

  init(app) {
    try {
      this.app = app;
      this.createRenderer();
      this.clock = new THREE.Clock();
      this.ok = true;
      this.setTier(this.savedTier());
      this.lazyPortraits();
      const tick = now => {
        requestAnimationFrame(tick);
        if (now - this.dimCheck > 250) { this.dimCheck = now; this.dimmed = !!this.app.querySelector('.overlay:not(.hidden) > .ov-box'); }
        // 省エネは 30fps（メニューの裏はもっと落とす。ecoFps）。決まった時刻ごとに描く：画面の書きかえの間隔は揺れるので
        // （iPhone 17 で 7〜32ms）、前のコマからの時間で決めると、すり抜けて 35fps ほど描いていた。4ms までの早めは許す
        if (this.eco) {
          const iv = 1000 / this.ecoFps();
          if (now < this.nextFrame - 4) return;
          this.nextFrame = now - this.nextFrame > iv ? now + iv : this.nextFrame + iv;
        }
        this.watchFps(now);
        this.lastFrame = now; this.diag.frames++;
        try { this.frame(); } finally { this.runWaiters(); }
        this.syncCssAnims(now);
      };
      requestAnimationFrame(tick);
    } catch (e) {
      console.warn('WebGL を初期化できませんでした。2D表示で動作します。', e);
      this.ok = false;
    }
  },

  // 描画の土台（canvas・renderer・仕上げの処理）を作る
  createRenderer() {
    const canvas = document.createElement('canvas');
    canvas.id = 'gl';
    this.app.prepend(canvas);
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    // 影は PCF（PCFSoft は three からなくなり、最初に影を描くときに黙って PCF に置きかわる）。
    //   PCFSoft のままだと、先にまとめて作るシェーダー（precompile）が置きかわる前の影の種類で作られ、
    //   最初のコマで全部作り直していた（タイトルで約 20 本。iPhone の初回で 7〜8 秒 → 直して 4 秒ほど）
    r.shadowMap.type = THREE.PCFShadowMap;
    // シェーダーのエラーを調べると、シェーダーができあがるまで 1 本ずつ待つことになり、場面の最初の描画が遅くなる（非力なスマホで 3〜4 割）。?debug のときだけ調べる
    r.debug.checkShaderErrors = typeof Debug !== 'undefined' && Debug.on;
    this.renderer = r; this.canvas = canvas;
    const X = THREEX;
    this.composer = new X.EffectComposer(r);
    this.renderPass = new X.RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.sanitize = new X.ShaderPass(SanitizeShader);
    this.bloom = new X.UnrealBloomPass(new THREE.Vector2(1280, 720), 0.85, 0.6, 0.82);
    this.grade = new X.ShaderPass(GradeShader);
    this.output = new X.OutputPass();
    this.smaa = new X.SMAAPass();
    const fused = fuseGrade(this.output, this.grade);
    [this.renderPass, this.sanitize, this.bloom, fused ? null : this.grade, this.output, this.smaa].forEach(p => p && this.composer.addPass(p));
    // スマホなどでメモリが足りなくなると、ブラウザが 3D 描画を止める（画面が消える）。
    // ブラウザが戻すのを少し待ち、戻らなければ作り直す
    canvas.addEventListener('webglcontextlost', () => { this.diag.lost++; clearTimeout(this.lostTimer); this.lostTimer = setTimeout(() => this.rebuild(), 2500); });
    canvas.addEventListener('webglcontextrestored', () => { this.diag.restored++; clearTimeout(this.lostTimer); });
  },
  rebuild() {
    console.warn('3D 描画が止まったので作り直します');
    const old = this.canvas, clip = this.renderer.localClippingEnabled;
    try { this.composer.dispose(); this.renderer.dispose(); } catch (e) { /* 止まった描画の後片付けは失敗してもよい */ }
    old.remove();
    try { this.createRenderer(); } catch (e) { this.diag.rebuildFail = String(e && e.message || e); console.warn('3D 描画を作り直せませんでした', e); return; }
    this.diag.rebuilt++;
    this.renderer.localClippingEnabled = clip;
    this.setTier(this.tier);
    if (this.view) {
      // 環境光の画像は前の描画で作ったものなので使えない（次の場面で作り直される）
      this.view.scene.environment = null;
      this.applyView(this.view);
    }
    this.canvas.style.opacity = this.view ? 1 : 0;
  },

  // 保存してある画質。Save.data.eco：null はおまかせ（スマホなら省エネ。遅ければ軽量へ落としたのを gfxAuto に覚える）、
  // false はなめらか、true は省エネ、'low' は軽量（メニューで選んだもの）
  savedTier() {
    const e = Save.data.eco;
    if (e === 'low') return 2;
    if (e != null) return e ? 1 : 0;
    return Save.data.gfxAuto ?? (matchMedia('(pointer: coarse)').matches ? 1 : 0);
  },
  setTier(n) {
    const prev = this.Q;
    this.tier = n; this.Q = GFX_TIERS[n]; this.eco = n >= 1; this.low = n >= 2;
    this.fpsWatch = null;
    if (!this.ok) return;
    const Q = this.Q;
    this.smaa.enabled = Q.smaa;
    // 光のにじみを省くときは、その前の壊れた値を消す処理もいらない（ぼかさなければ広がらない）
    this.bloom.enabled = this.sanitize.enabled = Q.bloom;
    if (!this.eco) this.syncCssAnims(0);
    if (this.view && prev !== Q) this.tierScene(this.view.scene);
    this.resize(this.appScale);
  },
  setEco(on) { this.setTier(on ? 1 : 0); },
  // 省エネのときに描くコマ数。メニューの窓を開いている間は 15fps（3D は暗く隠れていて、動きはほとんど見えない）。
  // 1 コマで進める時間は 0.05 秒までなので（frame）、15fps の間は動きが 4 分の 3 の速さになる（メニューの裏はかまわない）
  ecoFps() { return this.dimmed ? 15 : 30; },
  // 省エネ：止まらない CSS アニメ（点滅・上下のゆれ・光る枠など）を止めておき、3D を描くコマごとに進める。
  // iOS では CSS のアニメがあると、画面の書きかえ（60Hz）ごとに合成をやり直す。3D は 30fps なのに合成が 60 回になり、
  // iPhone 17 のほしふる森で GPU の 5%（全体の 1 割）ほどを使っていた。3D のコマに合わせれば、合成は 3D の分だけで済む。
  // 新しく出たアニメは 0.5 秒ごとに拾う。なめらかにもどしたら（eco でない）、CSS のアニメにもどす
  cssAnims: [], cssScan: -1e9,
  syncCssAnims(now) {
    if (!this.eco) {
      if (this.cssAnims.length) { this.cssAnims.forEach(a => { if (a.playState === 'paused') a.play(); }); this.cssAnims = []; }
      return;
    }
    if (now - this.cssScan > 500 && document.getAnimations) {
      this.cssScan = now;
      this.cssAnims = document.getAnimations().filter(a => a.animationName && a.effect && a.effect.getComputedTiming().iterations === Infinity);
      // 止めたときの進み具合から続ける（始まりの遅れ animation-delay も、そのまま守られる）
      const t = document.timeline.currentTime;
      this.cssAnims.forEach(a => { if (a.playState === 'running') { a.pause(); a.ecoBase = t - (a.currentTime || 0); } });
    }
    const t = document.timeline.currentTime;
    for (const a of this.cssAnims) if (a.playState === 'paused' && a.ecoBase != null) a.currentTime = t - a.ecoBase;
  },
  shadowSize() { return this.Q.shadow; },
  // いまの場面を画質に合わせる（影の画像の大きさ・空・小さな部品の影・つや）
  tierScene(scene) {
    const Q = this.Q;
    scene.traverse(o => {
      if (o.isLight && o.castShadow && o.shadow.mapSize.x !== Q.shadow) { o.shadow.mapSize.set(Q.shadow, Q.shadow); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } }
      if (o.userData.sky && o.material.defines.OCT !== skyOctaves()) { o.material.defines.OCT = skyOctaves(); o.material.needsUpdate = true; }
    });
    scene.traverse(o => {
      if (!Q.trim && o.userData.shadowTrim) o.castShadow = true;
      if (!Q.trim) delete o.userData.shadowTrim;
      if (!Q.cheap && o.material) [].concat(o.material).forEach(m => cheapLight(m, false));
    });
    if (Q.trim || Q.cheap) this.tierPass(scene);
  },
  // 軽量の画質で、場面のものを軽くする。あとから場面に入ったもの（戦闘の敵など）も拾えるよう、ときどき見なおす。
  //   trim：小さな部品は影を落とさない（影を描く回数が半分ほどになる。影の画像の上では数画素で、ほとんど見えない）。
  //   木や草の InstancedMesh は 1 本ずつ小さくても全体は大きいので除く
  tierPass(scene) {
    const Q = this.Q;
    scene.traverse(o => {
      if (!o.isMesh) return;
      if (Q.cheap && o.material) [].concat(o.material).forEach(m => cheapLight(m, true));
      if (!Q.trim || o.isInstancedMesh || !o.castShadow || o.userData.shadowTrim != null || !o.geometry) return;
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if ((o.userData.shadowTrim = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.1)) o.castShadow = false;
    });
  },
  // コマ数を見張る：おまかせの省エネで、場面を出してから少したっても 30fps に遠く届かなければ、軽量へ落として覚えておく。
  // 読みこみ・場面の切りかえの重いコマは数えない（3 秒ずつ区切って、中央値で見る）
  watchFps(now) {
    // メニューの裏は、わざとコマ数を落としているので数えない
    if (this.tier !== 1 || Save.data.eco != null || !this.view || document.hidden || this.dimmed) { this.fpsWatch = null; return; }
    let w = this.fpsWatch;
    if (!w || w.view !== this.view) w = this.fpsWatch = { view: this.view, t0: now + 2500, dts: [], bad: 0 };
    if (now < w.t0) return;
    if (this.lastFrame) w.dts.push(now - this.lastFrame);
    if (now - w.t0 < 3000) return;
    const d = w.dts.sort((a, b) => a - b)[w.dts.length >> 1];
    w.bad = d > 1000 / 20 ? w.bad + 1 : 0;
    w.t0 = now; w.dts = [];
    if (w.bad >= 2) { console.info(`コマ数が足りない（${(1000 / d).toFixed(1)}fps）ので、画質を軽量にします`); Save.data.gfxAuto = 2; Save.save(); this.setTier(2); }
  },

  resize(appScale) {
    this.appScale = appScale;
    if (!this.ok) return;
    const pr = Math.min(this.Q.prMax, Math.max(0.75, (window.devicePixelRatio || 1) * appScale));
    this.pixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(1280, 720, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(1280, 720);
  },

  setView(view) {
    if (!this.ok) return;
    // 前の画面は、新しい画面のシェーダーを作らせてから捨てる。先に捨てると、両方で使うシェーダー（猫・輪郭線など）まで
    //   いったん消えて、同じものを作り直す（タイトル → 第一章で 14 本）。
    //   新しい画面でも使う材質・形・画像（輪郭線・TexCache の絵など）は捨てない（捨てると、最初のコマで GPU に送りなおす）
    const old = this.view && this.view !== view && this.view.dispose && !this.view.persist ? this.view : null;
    if (old && old.unclip) old.unclip();   // ほかの画面と使い回す材質に付けたもの（戦闘の切り取り面）は、作らせる前に戻す
    this.view = view;
    this.tweens = [];
    this.timeScale = 1;
    this.grade.uniforms.flash.value = 0;
    this.grade.uniforms.desat.value = 0;
    this.grade.uniforms.vignette.value = 1.15;   // 技で画面のふちを落としたまま、戦いを抜けたとき
    this.grade.uniforms.aberr.value = 0;
    this.grade.uniforms.tint.value.setRGB(1, 1, 1);
    if (view) { this.applyView(view); this.precompile(view); }
    if (old) old.dispose(view ? sceneResources(view.scene) : null);
    this.canvas.style.opacity = view ? 1 : 0;
  },
  // 新しい画面のシェーダーを、最初に描く前にまとめて作らせる。描くときに 1 本ずつ作って待つと、はじめて遊ぶとき
  // （シェーダーがまだ覚えられていない）に長く止まる：タイトル → 第一章で 30 本・4.7 秒。まとめて頼むと、ブラウザが並べて作るので 1.6 秒。
  // 場面は画面の外の入れ物（composer）に描くので、同じように入れ物を向けて作らせる（向けないとトーンマッピングがちがう、別のシェーダーになる）
  precompile(view) {
    const r = this.renderer, rt = r.getRenderTarget();
    try { r.setRenderTarget(this.composer.readBuffer); r.compile(view.scene, view.camera); }
    catch (e) { console.warn('シェーダーを先に作れませんでした', e); }
    finally { r.setRenderTarget(rt); }
  },
  applyView(view) {
    // 軽量の画質は、最初に描く前に合わせる（あとで差しかえると、シェーダーを二度作ることになる）
    if (this.Q.trim || this.Q.cheap) { view.scene.updateMatrixWorld(); this.tierPass(view.scene); }
    this.renderPass.scene = view.scene;
    this.renderPass.camera = view.camera;
    this.bloom.strength = view.bloomStrength ?? 0.4;
    this.bloom.threshold = view.bloomThreshold ?? 1.6;
    this.renderer.toneMappingExposure = view.exposure ?? 1.0;
  },

  // n コマ描き終えたら fn を呼ぶ。画面を切りかえた最初のコマはシェーダーを作るので重く、はじめて遊ぶときは数秒止まる。それを待つのに使う
  waiters: [],
  afterFrames(n, fn) { if (this.ok) this.waiters.push({ n, fn }); else fn(); },
  runWaiters() {
    if (!this.waiters.length) return;
    const ws = this.waiters; this.waiters = [];
    ws.forEach(w => { if (--w.n > 0) this.waiters.push(w); else w.fn(); });
  },

  // 同じキーのビューなら再利用する
  show(key, factory) {
    if (!this.ok) return null;
    if (this.view && this.view.key === key) return this.view;
    const v = factory(); v.key = key; this.setView(v); return v;
  },

  frame() {
    this.frameNo++;   // 描いたコマの番号（場面の中で、このコマに何をしたかを覚えるのに使う。びっくり鏡など）
    const rdt = Math.min(0.05, this.clock.getDelta());
    const speed = (typeof Game !== 'undefined' ? Game.speed : 1);
    const dt = rdt * speed * this.timeScale;
    this.time += dt;
    this.grade.uniforms.time.value = this.time;
    // トゥイーン
    for (let i = 0; i < this.tweens.length; i++) {
      const tw = this.tweens[i];
      tw.t += tw.real ? rdt : dt;
      const p = Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(p), p);
      if (p >= 1) { this.tweens.splice(i--, 1); tw.res(); }
    }
    if (!this.view) return;
    this.view.update(dt, this.time, rdt);
    // カメラシェイク
    const cam = this.view.camera;
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
      this.shakeAmt *= Math.pow(0.02, rdt);
    }
    this.composer.render(rdt);
    if ((this.Q.trim || this.Q.cheap) && (this.diag.frames & 15) === 0) this.tierPass(this.view.scene);
  },

  tween(dur, fn, ease = Ease.inOut, real = false) {
    return new Promise(res => {
      if (!this.ok || dur <= 0) { fn(1, 1); res(); return; }
      this.tweens.push({ t: 0, dur, fn, ease, res, real });
    });
  },
  delay(sec) { return this.tween(sec, () => {}); },
  shake(amt) { this.shakeAmt = Math.max(this.shakeAmt, amt); },
  flash(color, amt = 0.6, dur = 0.35) {
    const u = this.grade.uniforms;
    u.flashColor.value.set(color);
    this.tween(dur, t => { u.flash.value = amt * (1 - t); }, Ease.out, true);
  },
  slowmo(scale, realDur) {
    this.timeScale = scale;
    this.tween(realDur, t => { this.timeScale = lerp(scale, 1, t * t); }, Ease.linear, true);
  },

  // ---------- キャラクター肖像（3Dモデルから描画） ----------
  // portraitsWide：戦闘の味方カードの横長の枠（150×52）用。耳の先からあごまで入るように引いて、
  // 右上の必殺技ボタンにかからないよう顔を少し左に寄せる
  // 起動を待たせないよう、はじめて使うとき（avatarSVG など）に描く。タイトルが出たあとの手のあいたときにも、先に描いておく
  // （非力なスマホでは 5 匹で 5 秒ほどかかり、起動がそのぶん遅れていた）
  portraits: {}, portraitsWide: {},
  lazyPortraits() {
    const sq = {}, wide = {}, self = this;
    this.portraitStore = { sq, wide };
    const lazy = o => new Proxy(o, { get(t, k) { if (typeof k === 'string' && !(k in t) && CHARS[k]) self.drawPortrait(k); return t[k]; } });
    this.portraits = lazy(sq); this.portraitsWide = lazy(wide);
    const keys = Object.keys(CHARS);
    const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 300));
    const next = () => { const k = keys.find(k => !(k in sq)); if (k) this.drawPortrait(k, true).then(() => idle(next)); };
    setTimeout(() => idle(next), 1500);
  },
  // 見た目が変わった（おしゃれを着がえた）ので、次に使うときに描き直す
  forgetPortrait(key) {
    if (!this.portraitStore) return;
    delete this.portraitStore.sq[key]; delete this.portraitStore.wide[key];
  },
  // wait：シェーダーができあがるのを待ってから描く（待つあいだ、画面を止めない）
  drawPortrait(key, wait = false) {
    const size = 256, WW = 300, WH = 104, { sq, wide } = this.portraitStore;
    const st = this.stamp();
    const scene = new THREE.Scene();
    const col = CHARS[key].color;
    addStudioLights(scene, '#fff0dc');
    const m = buildCharacter(key);
    m.group.rotation.y = -0.3;
    m.setPose(POSES.idle); m.face.set('smile'); m.update(0, 0.8);
    scene.add(m.group);
    const cam = catPortraitCam(m);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: radialTex(col, '#fff6ea'), toneMapped: false }));
    bg.position.copy(cam.position).add(cam.getWorldDirection(V3()).multiplyScalar(3)); bg.lookAt(cam.position);
    scene.add(bg);
    st.scenes.push(scene);
    const shoot = () => {
      if (key in sq) return;   // 待っているあいだに、使う場面で先に描かれた
      sq[key] = this.snap(scene, cam, size, size);
      // 横長：正方形の肖像の上 84% の高さを切り出し、横は枠の比率まで広げる（背景の板も広げる）
      const vh = 0.84 * size, vw = vh * WW / WH;
      cam.setViewOffset(size, size, size * 0.5 - vw * 0.4, -0.04 * size, vw, vh);
      bg.scale.setScalar(2.2);
      wide[key] = this.snap(scene, cam, WW, WH);
    };
    if (!wait) return shoot();
    return st.r.compileAsync(scene, cam).catch(() => {}).then(shoot);
  },
  // 肖像を描く小さな描画の土台。続けて描くあいだは使い回し、しばらく使わなければ手放す。
  // 描いた場面も手放すまでとっておく（材質を捨てると、同じシェーダーを 1 枚ごとに作りなおすことになり、1 枚 0.4 秒ほどかかる）
  stampR: null,
  stamp() {
    let s = this.stampR;
    if (!s) {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      r.setSize(300, 256);   // いちばん大きい肖像（横長の幅・正方形の高さ）が入る大きさ
      s = this.stampR = { r, scenes: [], cut: document.createElement('canvas') };
    }
    clearTimeout(s.timer); s.timer = setTimeout(() => this.releaseStamp(), 5000);
    return s;
  },
  // 1 枚ごとに描画の土台の大きさを変えると、そのたびに描画用のメモリを取りなおして遅い（非力なスマホで 1 回 0.1 秒ほど）。
  // 大きさは変えずに左下の w×h だけに描き、そこを切り出す
  snap(scene, cam, w, h) {
    const st = this.stamp(), r = st.r, c = r.domElement, out = st.cut;
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true);
    r.render(scene, cam);
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
    return out.toDataURL('image/png');
  },
  releaseStamp() {
    const s = this.stampR; if (!s) return;
    this.stampR = null; clearTimeout(s.timer);
    // 輪郭線の材質・顔などの画像は、ほかの場面と使い回しているので捨てない（描画の土台ごと手放せば GPU からは消える）
    const shared = new Set(Object.values(OutlineCache));
    for (const sc of s.scenes) sc.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach(m => { if (!shared.has(m)) m.dispose(); });
    });
    s.r.dispose(); s.r.forceContextLoss(); s.cut.width = s.cut.height = 0;
  },

  // 敵の肖像（戦闘の行動順のアイコン用）。出てきた敵の分だけ、その場で 3D モデルから描いて覚えておく
  enemyPortraits: {},
  buildEnemyPortraits(keys) {
    keys = [...new Set(keys)].filter(k => !this.enemyPortraits[k] && ENEMIES[k]);
    if (!this.ok || !keys.length) return;
    const size = 128, st = this.stamp();
    for (const key of keys) {
      const scene = new THREE.Scene();
      addStudioLights(scene, '#ffd8e0');
      const m = buildEnemy(key);
      m.update(0, 0);
      m.group.rotation.y = -0.3;
      scene.add(m.group);
      // 体の上のほう（顔のあたり）を正方形に入れる。大きい敵ほど上だけを切り取る
      m.group.updateMatrixWorld(true);
      // 大きさは見えているメッシュだけで測る（光の Sprite は体よりずっと大きい）
      const box = new THREE.Box3();
      m.inner.traverseVisible(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
      const sz = box.getSize(V3());
      const span = Math.min(Math.max(sz.x, sz.y), Math.max(sz.x * 0.75, sz.y * 0.55));
      const cx = (box.min.x + box.max.x) / 2, cy = box.max.y - span * 0.5, cz = (box.min.z + box.max.z) / 2;
      const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
      const dist = span / 2 / Math.tan(15 * Math.PI / 180) + sz.z / 2;
      cam.position.set(cx + dist * 0.18, cy + dist * 0.06, cz + dist);
      cam.lookAt(cx, cy, cz);
      // 影のような暗い敵は、背景の真ん中を明るくして形が見えるように
      const bc = new THREE.Color(m.color), hsl = bc.getHSL({});
      if (hsl.l < 0.35) bc.setHSL(hsl.h, Math.min(hsl.s, 0.5), 0.55);
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: radialTex('#' + bc.getHexString(), '#1a1220'), toneMapped: false }));
      bg.position.copy(cam.position).add(cam.getWorldDirection(V3()).multiplyScalar(dist * 1.6)); bg.lookAt(cam.position);
      bg.scale.setScalar(dist * 1.6 * Math.tan(15 * Math.PI / 180) * 2.4);
      scene.add(bg);
      this.enemyPortraits[key] = this.snap(scene, cam, size, size);
      st.scenes.push(scene);
    }
  },
};

// 省エネのときは画像を縦横半分にする（GPU のメモリが 4 分の 1）。
// 元の canvas はすぐ大きさを 0 にして手放す（iPhone は canvas のメモリの合計に上限がある）
function ecoShrink(c) {
  if (!GFX.eco) return c;
  const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1;
  s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
  c.width = c.height = 0;
  return s;
}

// 動かない部品をまとめて、描く回数を減らす（にゃんこ 1 匹で 1 割ほど。関節ごとに部品が分かれているので、それ以上はまとまらない）。
// 描く回数が多いと、非力なスマホでは CPU が追いつかない。
// 同じ親の子で、材質・影の設定・形の属性が同じメッシュを一つにする。輪郭線（outlined の子）は、まとめた本体の子として同じ形で描く。
// keep：ほかから直接さわる部品（位置を読む・動かす）。probe：動きを試しに進める関数。そのあいだに位置・見え方が変わった部品はまとめない
function mergeRigid(root, keep = [], probe = null) {
  const skip = new Set(keep), units = [], tmp = new THREE.Matrix4();
  const sig = g => (g.index ? 'i' : 'n') + Object.keys(g.attributes).sort().map(k => { const a = g.attributes[k]; return a.isInterleavedBufferAttribute ? '!' : k + a.itemSize + (a.normalized ? 'n' : '') + a.array.constructor.name; }).join(',') + Object.keys(g.morphAttributes).length;
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isSprite || skip.has(o) || !o.parent || o.parent.isMesh || !o.visible || Array.isArray(o.material) || o.userData.face) return;
    const ol = o.children;
    if (ol.length > 1 || (ol.length === 1 && !(ol[0].isMesh && ol[0].userData.outline && ol[0].geometry === o.geometry && !ol[0].children.length && ol[0].matrix.equals(tmp.identity()) && ol[0].visible))) return;
    if (sig(o.geometry).includes('!')) return;
    o.updateMatrix();
    if (o.matrix.determinant() < 0) return;   // 裏返し（scale が負）の部品は、まとめると面の向きが逆になる
    units.push({ o, ol: ol[0] || null, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  });
  if (probe) {
    probe();
    for (const u of units) u.moves = !u.o.visible || !u.o.position.equals(u.p) || !u.o.quaternion.equals(u.q) || !u.o.scale.equals(u.s);
  }
  const buckets = new Map();
  for (const u of units) {
    if (u.moves) continue;
    const o = u.o, k = [o.parent.uuid, o.material.uuid, u.ol ? u.ol.material.uuid : '-', o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, sig(o.geometry)].join('|');
    (buckets.get(k) || buckets.set(k, []).get(k)).push(u);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const merged = THREEX.BufferGeometryUtils.mergeGeometries(list.map(u => { u.o.updateMatrix(); return u.o.geometry.clone().applyMatrix4(u.o.matrix); }), false);
    if (!merged) continue;
    const a = list[0].o, parent = a.parent, m = new THREE.Mesh(merged, a.material);
    m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder; m.frustumCulled = a.frustumCulled;
    if (a.userData.outline) m.userData.outline = true;
    if (list[0].ol) { const o = new THREE.Mesh(merged, list[0].ol.material); o.userData.outline = true; o.castShadow = false; m.add(o); }
    for (const u of list) parent.remove(u.o);
    parent.add(m);
  }
}

// 拡散光だけの照らし方：MeshStandardMaterial の光の計算から、照り返し（GGX）と環境光の画像の映りこみを除く。
// 1 画素ごとの計算がずっと軽くなる（Galaxy A21 の軽量の画質で、戦闘 8 → 10fps・探索 9 → 14fps）。環境光の画像の拡散光（まわりの明るさ）は残す。
// 材質はそのまま（ほかの処理が色や明るさを変えても効く）で、シェーダーだけを差しかえる。金属（metalness が大きい）は照り返しが見た目の大半なので除く
const CHEAP_LIGHT = `
#undef RE_Direct
#undef RE_IndirectSpecular
#define RE_Direct RE_Direct_Cheap
void RE_Direct_Cheap( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}`;
function cheapLight(m, on) {
  if (!m.isMeshStandardMaterial || m.metalness > 0.3 || on === !!m.userData.cheap) return;
  if (on) {
    const obc = m.onBeforeCompile, key = m.customProgramCacheKey;
    // もとのキー（ふつうは onBeforeCompile の中身）に印をつける。同じシェーダーの材質どうしは、差しかえたあとも同じプログラムを使う
    const base = key === THREE.Material.prototype.customProgramCacheKey ? obc.toString() : null;
    m.userData.cheap = { obc, key };
    m.onBeforeCompile = function (sh, r) {
      obc.call(this, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + CHEAP_LIGHT);
    };
    m.customProgramCacheKey = function () { return (base ?? key.call(this)) + '|cheap'; };
  } else {
    m.onBeforeCompile = m.userData.cheap.obc; m.customProgramCacheKey = m.userData.cheap.key;
    delete m.userData.cheap;
  }
  m.needsUpdate = true;
}

// GPU に載せたものを手放す。画像は模様（map）だけでなく、光る模様・凹凸なども全部。
// 使い回している画像を手放しても、次に使うときにまた GPU に載る
//   keep：手放さない形・材質・画像（sceneResources。画面を切りかえるとき、次の画面でも使うもの）
function disposeTree(obj, keep = null) {
  const texs = new Set();
  obj.traverse(o => {
    if (o.geometry && !(keep && keep.has(o.geometry))) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (keep && keep.has(m)) return;
      matTextures(m, t => texs.add(t));
      m.dispose();
    });
    // 影の画像（ライトごとに 1024〜2048 四方）
    if (o.isLight && o.shadow && o.shadow.map) o.shadow.dispose();
  });
  texs.forEach(t => { if (!t.isRenderTargetTexture && !(keep && keep.has(t))) t.dispose(); });
}
// 材質の使う画像ひとつずつに fn を呼ぶ（模様・光る模様・凹凸など、uniforms の画像も）
function matTextures(m, fn) {
  for (const k in m) if (m[k] && m[k].isTexture) fn(m[k]);
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture && !v.isRenderTargetTexture) fn(v); }
  for (const k in m.userData) if (m.userData[k] && m.userData[k].isTexture) fn(m.userData[k]);   // onBeforeCompile で渡す画像（森の木立の濃さの地図など）
}
// 場面が使う形・材質・画像の Set（前の画面を捨てるとき、これは手放さない）
function sceneResources(scene) {
  const s = new Set();
  if (scene.environment) s.add(scene.environment);
  scene.traverse(o => {
    if (o.geometry) s.add(o.geometry);
    if (o.material) for (const m of [].concat(o.material)) { s.add(m); matTextures(m, t => s.add(t)); }
  });
  return s;
}

function addStudioLights(scene, rimColor) {
  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x8a7a6a, 1.1));
  const key = new THREE.DirectionalLight(0xfff4e6, 1.8); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(rimColor || 0x9fb4ff, 2.2); rim.position.set(-3, 2, -3); scene.add(rim);
}

// ---------- 共通テクスチャ ----------
const TexCache = {};
// 一色で描いた、すけるグラデーションの絵（光・筋・もやなど）の色を、描いた色にそろえる（すけ具合はそのまま）。描きおえた canvas を返す。
// iOS 27 の canvas は、グラデーションに色ごとの細かなゆらぎ（ディザ）をかける。ほとんどすけた画素では、WebGL へ送るときにすけ具合で割りもどすので、
// そのゆらぎが桃・青・緑の大きな色のずれになる。絵を大きく広げて描くと、となりの画素とまざって色の点々に見えた（タイトルの樹のうしろの光、のろし台の火の光）
function evenTint(c, rgb = [255, 255, 255]) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
  g.putImageData(im, 0, 0);
  return c;
}
function radialTex(inner, outer) {
  const k = 'rad' + inner + outer; if (TexCache[k]) return TexCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 110, 10, 128, 128, 180);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TexCache[k] = t);
}
function glowTex() {
  if (TexCache.glow) return TexCache.glow;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,.7)');
  gr.addColorStop(0.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (TexCache.glow = new THREE.CanvasTexture(evenTint(c)));
}
function streakTex() {
  if (TexCache.streak) return TexCache.streak;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 256, 64);
  return (TexCache.streak = new THREE.CanvasTexture(evenTint(c)));
}
// きらりの十字の一本（streakTex と同じ形で、いちばん明るいところを真ん中に。十字の交わりが光の中心にくる）
function flareTex() {
  if (TexCache.flare) return TexCache.flare;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 256, 64);
  return (TexCache.flare = new THREE.CanvasTexture(evenTint(c)));
}

// 雪の結晶の魔法陣（白、アルファ付き）
function snowTex() {
  if (TexCache.snow) return TexCache.snow;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.translate(S / 2, S / 2);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
  const circ = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  const hex = (r, w, rot = 0) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = rot + i * Math.PI / 3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); };
  circ(246, 5); circ(232, 2); circ(150, 3);
  hex(226, 3, Math.PI / 6); hex(150, 2); hex(70, 4, Math.PI / 6);
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; g.lineWidth = i % 6 ? 1.5 : 4; g.beginPath(); g.moveTo(Math.cos(a) * 234, Math.sin(a) * 234); g.lineTo(Math.cos(a) * (i % 6 ? 244 : 248), Math.sin(a) * (i % 6 ? 244 : 248)); g.stroke(); }
  for (let k = 0; k < 6; k++) {   // 結晶の枝
    g.save(); g.rotate(k * Math.PI / 3);
    g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -210); g.stroke();
    for (const [y, l] of [[-70, 44], [-120, 56], [-170, 36]]) {
      g.lineWidth = 4; g.beginPath(); g.moveTo(0, y); g.lineTo(-l, y - l * 0.8); g.moveTo(0, y); g.lineTo(l, y - l * 0.8); g.stroke();
    }
    g.beginPath(); g.moveTo(0, -224); g.lineTo(-10, -206); g.lineTo(0, -196); g.lineTo(10, -206); g.closePath(); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return (TexCache.snow = t);
}

// ---------- トゥーンマテリアル／アウトライン ----------
const TOON_GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([105, 200, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
// トゥーン＋リムライト（輪郭光）
const RIM_CHUNK = `#include <emissivemap_fragment>
  float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += vec3(0.55, 0.6, 0.9) * rimF * 0.45;`;
function toon(color, extra = {}, faceBoost = 0) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: TOON_GRAD, ...extra });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      RIM_CHUNK + (faceBoost ? `\n totalEmissiveRadiance += diffuseColor.rgb * ${faceBoost.toFixed(2)};` : ''));
  };
  m.customProgramCacheKey = () => 'toonrim' + faceBoost;
  return m;
}
// 色の明るさをそろえる倍率：ピンクや青のように暗い色ほど強く光らせて、黄や緑と同じくらいにじませる（最大 2.4 倍）
function lumaBoost(color, ref = 0.75) { const c = new THREE.Color(color); return Math.min(2.4, Math.max(1, ref / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b))); }
function glowMat(color, k = 3, extra = {}) {
  return new THREE.MeshBasicMaterial({ color: hdr(color, k), toneMapped: true, ...extra });
}
const OutlineCache = {};
function outlineMat(color = '#10101a', thick = 0.0022) {
  const k = color + thick; if (OutlineCache[k]) return OutlineCache[k];
  return (OutlineCache[k] = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, thickness: { value: thick } },
    vertexShader: `uniform float thickness;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal);
        mv.xyz += n * thickness * max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color,1.0); }',
    side: THREE.BackSide,
  }));
}
function outlined(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.shadow !== false; m.receiveShadow = !!opts.receive;
  if (opts.outline !== false) {
    const col = opts.oc || '#' + new THREE.Color(mat.color || '#000').multiplyScalar(0.22).getHexString();
    const o = new THREE.Mesh(geo, outlineMat(col, opts.thick || 0.0022));
    o.castShadow = false; o.userData.outline = true;
    m.add(o);
  }
  return m;
}

// ---------- パーティクル ----------
class Particles {
  constructor(scene, max = 3000) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.age = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glowTex() }, scale: { value: 380 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.a * vA, 1.0); }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }
  emit(p, v, color, { life = 0.8, size = 0.12, grav = 0, drag = 1.5 } = {}) {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.vel[i3] = v.x; this.vel[i3 + 1] = v.y; this.vel[i3 + 2] = v.z;
    this.col[i3] = color.r; this.col[i3 + 1] = color.g; this.col[i3 + 2] = color.b;
    this.life[i] = life * (0.7 + Math.random() * 0.6); this.age[i] = 0; this.s0[i] = size * (0.6 + Math.random() * 0.8);
    this.grav[i] = grav; this.drag[i] = drag;
  }
  burst(p, color, n = 30, { speed = 3, life = 0.7, size = 0.12, grav = 0, drag = 2.5, up = 0, spread = 1 } = {}) {
    const c = color.isColor ? color : hdr(color, 3);
    for (let i = 0; i < n; i++) {
      const d = V3(Math.random() - 0.5, (Math.random() - 0.5) * spread + up, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random()));
      this.emit(p, d, c, { life, size, grav, drag });
    }
  }
  update(dt) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const i3 = i * 3;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) continue;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= k; this.vel[i3 + 1] = this.vel[i3 + 1] * k - this.grav[i] * dt; this.vel[i3 + 2] *= k;
      const j3 = j * 3;
      this.pos[j3] = this.pos[i3] + this.vel[i3] * dt; this.pos[j3 + 1] = this.pos[i3 + 1] + this.vel[i3 + 1] * dt; this.pos[j3 + 2] = this.pos[i3 + 2] + this.vel[i3 + 2] * dt;
      this.vel[j3] = this.vel[i3]; this.vel[j3 + 1] = this.vel[i3 + 1]; this.vel[j3 + 2] = this.vel[i3 + 2];
      this.col[j3] = this.col[i3]; this.col[j3 + 1] = this.col[i3 + 1]; this.col[j3 + 2] = this.col[i3 + 2];
      this.age[j] = this.age[i]; this.life[j] = this.life[i]; this.s0[j] = this.s0[i]; this.grav[j] = this.grav[i]; this.drag[j] = this.drag[i];
      const t = this.age[j] / this.life[j];
      this.alpha[j] = t < 0.1 ? t * 10 : 1 - (t - 0.1) / 0.9;
      this.size[j] = this.s0[j] * (1 - t * 0.5);
      j++;
    }
    this.n = j;
    this.geo.setDrawRange(0, j);
    for (const a of ['position', 'color', 'size', 'alpha']) this.geo.attributes[a].needsUpdate = true;
  }
}

// ---------- VFX（使い捨てメッシュ） ----------
class FX {
  constructor(scene, particles) { this.scene = scene; this.p = particles; this.items = []; }
  add(obj, life, fn) { this.scene.add(obj); this.items.push({ obj, life, age: 0, fn }); return obj; }
  update(dt, cam) {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]; it.age += dt;
      const t = Math.min(1, it.age / it.life);
      it.fn && it.fn(t, it.obj, dt, cam);
      if (t >= 1) { this.scene.remove(it.obj); disposeTree(it.obj); this.items.splice(i--, 1); }
    }
  }
  // top：地面や体にかくれず、いつも手前に描く（切っ先のきらりなど、地面すれすれに出る小さな光）
  sprite(pos, color, size, life, { k = 3, grow = 1.5, top = false } = {}) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr(color, k), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !top, transparent: true }));
    m.position.copy(pos); m.scale.setScalar(size); m.renderOrder = 11;
    return this.add(m, life, t => { m.material.opacity = 1 - t; m.scale.setScalar(size * (1 + (grow - 1) * Ease.out(t))); });
  }
  ring(pos, color, { r = 1.5, life = 0.6, k = 3, width = 0.12, vertical = false, face = null } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: hdr(color, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), mat);
    m.position.copy(pos);
    if (face) m.lookAt(face); else if (!vertical) m.rotation.x = -Math.PI / 2;
    m.renderOrder = 11;
    return this.add(m, life, t => {
      const s = r * Ease.out(t) + 0.05;
      m.scale.setScalar(s);
      m.geometry.dispose(); m.geometry = new THREE.RingGeometry(Math.max(0, 1 - width / s), 1, 64);
      mat.opacity = 1 - t;
    });
  }
  // sym：光を真ん中に（十字のきらり）。ないときは斬撃らしく、進む先の側が明るい。top は sprite と同じ
  // solid：光の足し算でなく、その色のまま描く（明るい草原でも見える）。bolt・swirl も同じ
  slash(pos, color, { size = 2.2, angle = Math.random() * Math.PI, life = 0.32, cam, sym = false, top = false, solid = false } = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: sym ? flareTex() : streakTex(), color: solid ? color : hdr(color, 4), blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: !top, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.14), mat);
    m.position.copy(pos);
    if (cam) m.quaternion.copy(cam.quaternion);
    m.rotateZ(angle);
    m.renderOrder = 12;
    return this.add(m, life, t => { mat.opacity = 1 - t * t; m.scale.set(0.3 + Ease.out(t) * 1.2, 1 - t * 0.6, 1); });
  }
  pillar(pos, color, { h = 8, r = 0.6, life = 0.7, k = 3 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: hdr(color, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.2, h, 24, 1, true), mat);
    m.position.set(pos.x, pos.y + h / 2, pos.z);
    return this.add(m, life, t => { mat.opacity = (1 - t) * 0.8; m.scale.set(1 - t * 0.8, 1, 1 - t * 0.8); });
  }
  shards(pos, color, n = 14, speed = 5) {
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hdr(color, 2.5), transparent: true });
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.08 + Math.random() * 0.1), mat);
      m.position.copy(pos);
      const v = V3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      const spin = V3(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      this.add(m, 1.0 + Math.random() * 0.4, (t, o, dt) => {
        v.y -= 9 * dt; o.position.addScaledVector(v, dt);
        o.rotation.x += spin.x * dt; o.rotation.y += spin.y * dt;
        mat.opacity = 1 - t * t;
      });
    }
  }
  beam(from, to, color, { life = 0.35, r = 0.12 } = {}) {
    const len = from.distanceTo(to);
    const mat = new THREE.MeshBasicMaterial({ color: hdr(color, 4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12, 1, true), mat);
    m.position.copy(from).lerp(to, 0.5);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), to.clone().sub(from).normalize());
    return this.add(m, life, t => { mat.opacity = 1 - t; m.scale.set(1 - t, 1, 1 - t); });
  }
  // 稲妻：a→b をギザギザの管で結ぶ（a・b は関数でもよい＝動く武器に沿わせる）
  bolt(a, b, color, { life = 0.2, segs = 9, jag = 0.08, r = 0.012, k = 5, refresh = 0.045, solid = false } = {}) {
    const A = typeof a === 'function' ? a : () => a, B = typeof b === 'function' ? b : () => b;
    const mat = new THREE.MeshBasicMaterial({ color: solid ? color : hdr(color, k), blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    const make = () => {
      const p0 = A(), p1 = B(), pts = [];
      for (let i = 0; i <= segs; i++) {
        const p = p0.clone().lerp(p1, i / segs);
        if (i && i < segs) p.add(V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(jag * 2));
        pts.push(p);
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), segs * 3, r, 4, false);
    };
    const m = new THREE.Mesh(make(), mat); m.renderOrder = 12; m.frustumCulled = false;
    let acc = 0;
    return this.add(m, life, (t, o, dt) => {
      acc += dt;
      if (acc > refresh) { acc = 0; o.geometry.dispose(); o.geometry = make(); }
      mat.opacity = t < 0.8 ? 1 : (1 - t) * 5;
    });
  }
  // 渦：中心のまわりを回る光の帯
  swirl(center, color, { r = 0.8, life = 0.8, tilt = 0.3, speed = 9, arc = 2.2, width = 0.035, k = 4, y0 = 0, y1 = 0, solid = false } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: solid ? color : hdr(color, k), blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, width, 6, 48, arc), mat);
    const g = new THREE.Group(); g.add(m); g.position.copy(center); g.rotation.x = Math.PI / 2 + tilt; g.rotation.y = (Math.random() - 0.5) * 0.6;
    m.rotation.z = Math.random() * Math.PI * 2; m.renderOrder = 12;
    return this.add(g, life, (t, o, dt) => {
      m.rotation.z += speed * dt;
      o.position.y = center.y + lerp(y0, y1, t);
      o.scale.setScalar(0.7 + Ease.out(t) * 0.5);
      mat.opacity = Math.sin(t * Math.PI);
    });
  }
  // 雪の結晶の魔法陣（face なしなら床に水平）
  sigil(pos, color, { r = 1.5, life = 1.0, face = null, spin = 1, k = 2.5 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: snowTex(), color: hdr(color, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    const g = new THREE.Group(); g.add(m); g.position.copy(pos);
    if (face) g.lookAt(face); else g.rotation.x = -Math.PI / 2;
    m.renderOrder = 11;
    return this.add(g, life, (t, o, dt) => {
      m.rotation.z += spin * dt;
      m.scale.setScalar(r * (0.3 + 0.7 * Ease.back(Math.min(1, t * 4))));
      mat.opacity = Math.min(1, t * 8) * (t > 0.7 ? (1 - t) / 0.3 : 1);
    });
  }
  // 地面から突き出す氷柱。最後に砕けて破片になる
  iceSpike(base, { h = 2, r = 0.3, life = 1.6, tilt = 0.25, dir = Math.random() * Math.PI * 2, color = '#6fd6f5', grow = 0.12 } = {}) {
    const geo = new THREE.ConeGeometry(r, h, 5, 1); geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#dff7ff', emissive: color, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.9, flatShading: true });
    const m = new THREE.Mesh(geo, mat); m.position.copy(base); m.position.y = Math.max(0, base.y);
    m.rotation.set(Math.cos(dir) * tilt, Math.random() * Math.PI, Math.sin(dir) * tilt);
    m.scale.set(1, 0.001, 1);
    let broke = false;
    return this.add(m, life, (t, o) => {
      const gt = Math.min(1, (t * life) / grow), br = t > 0.85 ? (t - 0.85) / 0.15 : 0;
      o.scale.set(1 - br, Math.max(0.001, Ease.back(gt) * (1 - br)), 1 - br);
      mat.opacity = 0.9 * (1 - br);
      if (br > 0 && !broke) { broke = true; this.shards(o.position.clone().add(V3(0, h * 0.4, 0)), color, 6 + Math.round(h * 3), 3 + h); }
    });
  }
  // 弾：命中時に resolve
  projectile(from, to, color, { dur = 0.28, size = 0.35, arc = 0.6, trail = true } = {}) {
    return new Promise(res => {
      const c = hdr(color, 4);
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      m.scale.setScalar(size); m.position.copy(from); m.renderOrder = 12;
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hdr('#ffffff', 5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      core.scale.setScalar(0.4); m.add(core);
      let done = false;
      this.add(m, dur, (t, o) => {
        o.position.lerpVectors(from, to, t);
        o.position.y += Math.sin(t * Math.PI) * arc;
        if (trail) for (let i = 0; i < 3; i++) this.p.emit(o.position, V3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6), c, { life: 0.35, size: size * 0.5 });
        if (t >= 1 && !done) { done = true; res(); }
      });
    });
  }
}
