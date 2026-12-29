'use strict';
// ============================================================
//  おりられない猫（第二章・ミャオ街道の丘の風車。会話シーン c2_01c〜c2_01e）
//    羽根の止まった風車の屋根に、粉ひき猫が取りのこされている。ミケが羽根を上って助けに行き、クロが下で綱をささえ、少しずつゆるめて、二匹をおろす
//    ここにあるのは、その姿勢と演出（fx）と、探索で屋根の上に見える粉ひき猫。操作する遊びはない
//  風車そのもの（羽根の角度 M.th・風車の中の座標 M.at / M.onArm）は ZoneKit.windmill（js/field-zones.js）
//  座標は、風車の中から見たもの：右 lx・上 ly・前 lz（正面から見ると、lx が大きいほど画面の右）
// ============================================================
// 屋根にしがみつく・羽根の格子を上る（二コマを行き来する）・羽根に腰かけてつかまる・綱を引いてふんばる
Object.assign(POSES, {
  cling:   { hipsY: -0.34, lean: 0.5, headX: -0.42, armLx: -1.5, armLz: 0.3, elbowL: -0.5, armRx: -1.5, armRz: -0.3, elbowR: -0.5, legLx: -1.5, legRx: -1.5, kneeL: 2.0, kneeR: 2.0 },
  climbA:  { hipsY: -0.02, lean: 0.12, headX: -0.3, armLx: -2.75, armLz: 0.1, elbowL: -0.2, armRx: -1.9, armRz: -0.1, elbowR: -0.7, legLx: -0.35, kneeL: 0.6, legRx: -1.1, kneeR: 1.5 },
  climbB:  { hipsY: -0.02, lean: 0.12, headX: -0.3, armLx: -1.9, armLz: 0.1, elbowL: -0.7, armRx: -2.75, armRz: -0.1, elbowR: -0.2, legLx: -1.1, kneeL: 1.5, legRx: -0.35, kneeR: 0.6 },
  hugArm:  { hipsY: -0.3, lean: 0.12, headX: -0.05, armLx: -1.5, armLz: -0.25, elbowL: -0.6, armRx: -1.5, armRz: 0.25, elbowR: -0.6, legLx: -1.45, legRx: -1.45, kneeL: 1.5, kneeR: 1.5 },
  ropePull: { hipsY: -0.1, lean: -0.1, headX: -0.3, armLx: -2.0, armLz: -0.12, elbowL: -0.35, armRx: -1.6, armRz: 0.12, elbowR: -0.6, legLx: -0.45, kneeL: 0.25, legRx: 0.35, kneeR: 0.45 },
  ropeHeave: { hipsY: -0.18, lean: -0.36, headX: -0.12, armLx: -1.7, armLz: -0.12, elbowL: -0.8, armRx: -1.3, armRz: 0.12, elbowR: -1.1, legLx: -0.8, kneeL: 0.3, legRx: 0.1, kneeR: 0.75 },
});
const MILL_ROOF = [0, 8.0, -0.25];       // 粉ひき猫のいる屋根の棟（風車の中の座標）
const MILL_ARM_LOW = 1, MILL_ARM_TOP = 3; // 十字に止まったとき、下に来る羽根・上に来る羽根（M.onArm の番号）

// 二匹をおろす綱：手もとから羽根の先へ、まっすぐ張った一本
function millRope(scene) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), toon('#d2a868')); m.castShadow = true; m.frustumCulled = false; scene.add(m);
  const up = V3(0, 1, 0);
  return { m, set(a, b) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(up, d.divideScalar(l || 1)); } };
}

// 羽根が止まっているあいだ：直すあいだ回らないように、下の羽根の先を、風車の前の杭へ綱でしばってある。off でほどく（杭は残る）
function millTie(v, M) {
  const at = M.at(1.7, 0, 3.9), top = V3(at.x, v.gy(at.x, at.z) + 0.5, at.z), R = millRope(v.scene), g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 8), toon('#8a5a34')); post.position.y = 0.3; post.castShadow = true; g.add(post);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 14), toon('#d2a868')); m.rotation.x = Math.PI / 2; m.position.y = 0.43 + i * 0.07; g.add(m); }
  g.position.set(at.x, top.y - 0.5, at.z); v.scene.add(g);
  v.zoneTicks.push(() => { if (R.m.visible) R.set(top, M.onArm(MILL_ARM_LOW, 4.2)); });
  M.tie = { off() { R.m.visible = false; g.children.slice(1).forEach(m => { m.visible = false; }); } };
}

// 会話シーンの演出：
//   millGo：杭の綱がほどけて、羽根が、また回りだす ／ millClimb:役：その役が、下の羽根の格子を上っていく ／ millRope:役：杭の綱をほどいて、その役の手から羽根の先へ張る（役は、羽根の先のほうを向く）
//   millRide:度：ミケと粉ひき猫がつかまった羽根が、真上から左まわりにその角度まで、ゆっくり回る（180 で真下）
function millHooks(v, M) {
  const rest = a => { a.path = null; a.lift = 0; a.faceT = null; };
  v.hooks.millGo = () => { if (M.tie) M.tie.off(); M.want = 0.6; Sfx.wind(1.6, 0.09, 260, 620, 0.5); Sfx.lift(); };
  v.hooks.millClimb = key => {
    const a = v.actors[key]; if (!a) return;
    let r = 3.5, step = 0; rest(a);
    v.zoneTicks.push(d => {
      r = Math.max(1.5, r - d * 0.42); step += d;
      a.setStance(r > 1.5 && Math.floor(step / 0.36) % 2 ? 'climbB' : 'climbA');
      a.pos.copy(M.onArm(MILL_ARM_LOW, r + 0.35, 0.57, 0.24)); a.yaw = a.baseYaw = M.ry + Math.PI;
    });
  };
  v.hooks.millRope = key => {
    const a = v.actors[key]; if (!a) return;
    if (M.tie) M.tie.off();
    // 羽根の先 → 手 → 足もと。余った綱は、足もとに巻いて置いてある
    const R = millRope(v.scene), tail = millRope(v.scene), coil = new THREE.Group();
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.3 - i * 0.03, 0.04, 6, 20), toon('#d2a868')); m.rotation.x = Math.PI / 2; m.position.y = 0.04 + i * 0.07; m.castShadow = true; coil.add(m); }
    v.scene.add(coil);
    v.zoneTicks.push(() => {
      const tip = M.onArm(MILL_ARM_LOW, 4.2), h = a.m.handPos(), s = Math.sin(a.yaw), c = Math.cos(a.yaw);
      a.faceT = null; a.yaw = a.baseYaw = Math.atan2(tip.x - a.pos.x, tip.z - a.pos.z);
      const x = a.pos.x - c * 0.75 + s * 0.1, z = a.pos.z + s * 0.75 + c * 0.1; coil.position.set(x, v.gy(x, z), z);
      R.set(h, tip); tail.set(h, coil.position.clone().add(V3(0, 0.2, 0)));
    });
    Sfx.swing();
  };
  let ride = null;
  v.hooks.millRide = deg => {
    const to = deg * Math.PI / 180;
    Sfx.wind(1.6, 0.08, 220, 520, 0.5);
    if (ride) { ride.to = to; return; }
    ride = { a: 40 * Math.PI / 180, to, w: 0 }; M.held = true;
    const riders = [['mike', 3.75], ['konahiki', 2.75]].map(([k, r]) => [v.actors[k], r]).filter(([a]) => a);
    riders.forEach(([a]) => { rest(a); a.setStance('hugArm'); });
    v.zoneTicks.push((d, t) => {
      // 止まるところが近づくと、ゆるむ
      ride.w = lerp(ride.w, Math.min(0.42, (ride.to - ride.a) * 1.5), 1 - Math.exp(-3 * d)); ride.a = Math.min(ride.to, ride.a + Math.max(0, ride.w) * d);
      M.set(MILL_REST + ride.a);
      riders.forEach(([a, r]) => {   // 羽根が回っても、体はまっすぐのまま
        a.pos.copy(M.onArm(MILL_ARM_TOP, r, 1.02, 0.12)); a.pos.y += 0.1 * Math.sin(ride.a) - 0.12;
        a.yaw = a.baseYaw = M.ry + 0.25 + 1.1 * clamp((ride.a - 1.7) / 1, 0, 1);
      });
      if (v.actors.kuro) v.actors.kuro.setStance(Math.sin(t * 1.6) > 0.2 ? 'ropeHeave' : 'ropePull');
    });
  };
}

// 探索：粉ひき猫がおりるまでは、屋根の上に姿が見え、近づくと、どこからか声がする
class MillCaller {
  static make(v) { if (v.mill && millStopped(v)) v.millCaller = new MillCaller(v); }
  constructor(v) {
    this.v = v; this.M = v.mill; this.called = 0;
    this.m = buildCharacter('konahiki'); v.scene.add(this.m.group);
    this.m.group.position.copy(this.M.at(...MILL_ROOF)); this.m.group.rotation.y = this.M.ry;
    if (this.m.face) this.m.face.set('worry');
    if (this.m.armR) this.m.armR.grip.visible = false;
    if (this.m.extras && this.m.extras.offhand) this.m.extras.offhand.visible = false;
  }
  update(d, t) {
    const v = this.v, P = { ...POSES.idle, ...POSES.cling };
    for (const k of POSE_KEYS) this.m.pose[k] = P[k] || 0;
    this.m.update(d, t);
    if (v.busy) return;
    const far = Math.hypot(v.player.pos.x - this.M.x, v.player.pos.z - this.M.z);
    if (this.called === 0 && far < 62) { this.called = 1; v.toast('……お〜〜い……（どこからか、声がする）'); Sfx.meow('konahiki'); }
    else if (this.called === 1 && far < 34) { this.called = 2; v.toast('……お〜〜い……。……ここだよ〜〜……'); Sfx.meow('konahiki'); }
  }
}
