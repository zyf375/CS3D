/* ══════════════════════════════════════════════════════════════════════
 *  v4.35 reloadanim.js —— 第一人称持枪手臂 + 分阶段换弹动作编排
 *
 *  挂在枪模（weapons.js createViewModel 产出的 vm）下面，全部使用枪身局部坐标：
 *    +x = 右   +y = 上   -z = 枪口方向（向前）   +z = 朝向镜头
 *
 *  每种枪按 reloadKind(def) 归类，走各自的动作：
 *    pistol  —— 套筒手枪：左手撤下，抽弹匣、取新匣、上匣、拍匣底、拉套筒
 *    rifle   —— 步枪 / 冲锋枪 / 机枪：倾枪，抽匣（有真实弹匣模型就抽真弹匣）、上匣、拍匣、拉机柄
 *    sniper  —— 狙击枪：同上，最后是拉枪机（转动手腕后拉）
 *    shotgun —— 管式霰弹枪：左手逐发塞弹（每一发一个循环），最后拉护木泵动
 *    rocket  —— RPG：左手从下方取火箭弹，从发射筒前端装填
 *    break   —— M79：撅把式，枪身下折、左手装填 40mm 榴弹、合膛
 *    dual    —— 双持手枪：双手同时下压抖动（不做双手交替）
 *    none    —— 刀 / 手雷 / C4 等不换弹
 * ══════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const band = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x));

/* ------------------------------ 材质 ------------------------------ */
let _M = null;
function mats() {
  if (_M) return _M;
  _M = {
    glove: new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.86, metalness: 0.04 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x2c333c, roughness: 0.6, metalness: 0.12 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.96, metalness: 0.0 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.42, metalness: 0.85 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.35, metalness: 0.9 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb22c24, roughness: 0.62, metalness: 0.05 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x55663f, roughness: 0.58, metalness: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.7, metalness: 0.3 }),
  };
  return _M;
}

/* --------------------------- 小工具：向量 / 四元数 --------------------------- */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m4 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _e1 = new THREE.Euler();

/** 由「手背朝向 yDir」和「手背 z 轴朝向 zDir（手指 = -z）」构造四元数 */
function basisQuat(yDir, zDir) {
  const Y = _v1.set(yDir[0], yDir[1], yDir[2]).normalize();
  const Z = _v2.set(zDir[0], zDir[1], zDir[2]).normalize();
  const X = _v3.crossVectors(Y, Z).normalize();
  Y.crossVectors(Z, X).normalize();
  _m4.makeBasis(X, Y, Z);
  return new THREE.Quaternion().setFromRotationMatrix(_m4);
}

/* ------------------------------ 手臂 / 手 ------------------------------ */
function makeViewArm(side) {
  const M = mats();
  const root = new THREE.Group();
  const hand = new THREE.Group(); root.add(hand);
  // 掌
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.03, 0.096), M.glove);
  palm.position.set(0, 0, -0.052); hand.add(palm);
  // 手背护具 + 指节护块
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.014, 0.066), M.pad);
  back.position.set(0, 0.018, -0.048); hand.add(back);
  const kn = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.012, 0.02), M.pad);
  kn.position.set(0, 0.013, -0.094); hand.add(kn);
  // 四指（两节，可在爪握与伸开之间摆）
  const fingers = [];
  const fx = [-0.03, -0.0105, 0.0105, 0.03];
  const fl = [0.04, 0.036];
  for (let i = 0; i < 4; i++) {
    const f1 = new THREE.Group(); f1.position.set(fx[i], 0.003, -0.096); hand.add(f1);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.018, fl[0]), M.glove);
    s1.position.set(0, 0, -fl[0] / 2); f1.add(s1);
    const f2 = new THREE.Group(); f2.position.set(0, 0, -fl[0]); f1.add(f2);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.017, fl[1]), M.glove);
    s2.position.set(0, -0.001, -fl[1] / 2); f2.add(s2);
    fingers.push({ f1, f2 });
  }
  // 拇指
  const t1 = new THREE.Group(); t1.position.set(side * 0.04, -0.002, -0.028); hand.add(t1);
  const ts1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.036), M.glove);
  ts1.position.set(0, 0, -0.018); t1.add(ts1);
  const t2 = new THREE.Group(); t2.position.set(0, 0, -0.036); t1.add(t2);
  const ts2 = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.019, 0.03), M.glove);
  ts2.position.set(0, 0, -0.015); t2.add(ts2);
  // 前臂 + 袖口（沿 +z 向镜头延伸）
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.043, 0.28, 10), M.sleeve);
  sleeve.rotation.x = Math.PI / 2; sleeve.position.set(0, -0.006, 0.175); root.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.037, 0.1, 10), M.glove);
  cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0, 0.045); root.add(cuff);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0405, 0.026, 10), M.pad);
  strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.001, 0.06); root.add(strap);
  root.userData.hand = hand;
  root.userData.fingers = fingers;
  root.userData.thumb = [t1, t2];
  root.userData.side = side;
  return root;
}

/** 手型：curl 0 伸开 … 1 握紧；thumbCurl 0 伸直 … 1 扣紧 */
function poseHand(arm, curl, thumbCurl) {
  const ud = arm.userData, side = ud.side;
  const fs = ud.fingers;
  for (let i = 0; i < fs.length; i++) {
    const k = 1 + (i === 0 ? -0.12 : i === 3 ? 0.1 : 0);
    fs[i].f1.rotation.x = -curl * 1.05 * k;
    fs[i].f2.rotation.x = -curl * 1.15 * k;
  }
  const t1 = ud.thumb[0], t2 = ud.thumb[1];
  t1.rotation.set(-0.2 - 0.4 * thumbCurl, side * (0.62 + 0.28 * thumbCurl), -side * 0.15 * thumbCurl);
  t2.rotation.x = -0.5 * thumbCurl;
}

/* ------------------------------ 弹匣 / 弹壳 几何 ------------------------------ */
function makeGenericMag(size) {
  const M = mats();
  const w = size[0], h = size[1], d = size[2];
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.88, d), M.steel);
  body.position.set(0, -h * 0.44, 0); g.add(body);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.014, d + 0.01), M.dark);
  floor.position.set(0, -h * 0.9, 0); g.add(floor);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.002, 0.012, d + 0.002), M.brass);
  top.position.set(0, 0.002, 0); g.add(top);
  g.visible = false;
  return g;
}
function makeShell() {
  const M = mats();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.055, 8), M.red);
  body.position.set(0, 0.0275, 0); g.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.012, 8), M.brass);
  base.position.set(0, -0.004, 0); g.add(base);
  g.visible = false;
  return g;
}
function makeRound() {
  const M = mats();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.08, 10), M.olive);
  body.position.set(0, 0.04, 0); g.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.014, 10), M.brass);
  base.position.set(0, -0.004, 0); g.add(base);
  g.visible = false;
  return g;
}
function makeRocket() {
  const M = mats();
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 12), M.olive);
  cone.rotation.x = Math.PI; cone.position.set(0, 0.1, 0); g.add(cone);
  const war = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.075, 12), M.olive);
  war.position.set(0, 0.02, 0); g.add(war);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.012, 12), M.brass);
  band.position.set(0, 0.05, 0); g.add(band);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.2, 10), M.steel);
  tube.position.set(0, -0.1, 0); g.add(tube);
  g.visible = false;
  return g;
}

/* ------------------------------ 换弹类别 ------------------------------ */
export function reloadKind(def) {
  if (!def) return 'none';
  const m = def.model || {};
  if (m.dual) return 'dual';
  switch (def.type) {
    case 'pistol': return 'pistol';
    case 'smg': case 'rifle': case 'mg': return 'rifle';
    case 'sniper': return 'sniper';
    case 'shotgun': return 'shotgun';
    case 'launcher': return m.kind === 'rpg7' ? 'rocket' : 'break';
    default: return 'none';
  }
}

/* ------------------------------ 锚点计算 ------------------------------ */
function computeAnchors(vm, def, kind) {
  const ud = vm.userData || {};
  const mz = ud.muzzleZ !== undefined ? ud.muzzleZ : (def && def.model && def.model.len ? -def.model.len : -0.4);
  const A = { kind };
  // 右手（始终握着握把）：手背朝右偏上，指节朝前下
  A.wr = [0.05, -0.07, 0.118];
  A.wrQ = basisQuat([0.94, 0.12, 0.3], [0.12, 0.24, 0.96]);
  A.rCurl = 0.96;
  A.belt = [-0.06, -0.4, 0.22];
  if (kind === 'pistol') {
    A.wl = [-0.046, -0.08, 0.1];
    A.wlQ = basisQuat([-0.92, -0.16, 0.34], [0.14, 0.28, 0.95]);
    A.lCurl = 0.82;
    A.mag = [0, -0.082, 0.082];
    A.magSize = [0.028, 0.125, 0.046];
    A.bolt = [0.022, 0.078, 0.02];
    A.magTilt = 0.28;
    A.belt = [-0.07, -0.36, 0.18];
  } else if (kind === 'rifle' || kind === 'sniper') {
    const fz = kind === 'sniper' ? clamp(mz * 0.42, -0.34, -0.2) : clamp(mz * 0.52, -0.3, -0.15);
    A.wl = [-0.03, -0.028, fz + 0.052];
    A.wlQ = basisQuat([-0.04, -0.98, 0.12], [0.86, 0.2, -0.46]);
    A.lCurl = 0.5;
    const mg = ud.mag;
    if (mg && mg.grp) {
      A.realMag = mg;
      A.mag = [mg.x || 0, (mg.y || -0.05) - 0.012, mg.z || 0.02];
      A.magSize = [clamp(mg.w || 0.026, 0.02, 0.04), clamp(mg.h || 0.16, 0.08, 0.26), clamp(mg.d || 0.055, 0.035, 0.1)];
      A.magTilt = mg.tilt || 0;
    } else {
      A.mag = [0, -0.062, 0.0];
      A.magSize = [0.026, 0.155, 0.055];
      A.magTilt = 0.08;
    }
    A.bolt = kind === 'sniper' ? [0.055, 0.045, 0.068] : [0.035, 0.058, 0.035];
    A.belt = [-0.075, -0.4, 0.2];
  } else if (kind === 'shotgun') {
    const pz = clamp(mz * 0.5, -0.27, -0.14);
    A.wl = [-0.03, -0.04, pz + 0.05];
    A.wlQ = basisQuat([-0.04, -0.98, 0.1], [0.9, 0.18, -0.38]);
    A.lCurl = 0.5;
    A.pump = [0, 0.012, pz];
    A.port = [0, -0.045, 0.01];
    A.magSize = [0.021, 0.06, 0.021];
    A.belt = [-0.075, -0.4, 0.2];
  } else if (kind === 'rocket') {
    A.wl = [-0.03, -0.03, -0.06];
    A.wlQ = basisQuat([-0.04, -0.98, 0.1], [0.86, 0.2, -0.46]);
    A.lCurl = 0.5;
    A.port = [0, 0.04, -0.56];      // 战斗部位置（筒前段）
    A.bolt = [0, 0.04, -0.42];
    A.belt = [-0.075, -0.38, 0.15];
  } else if (kind === 'break') {
    A.wl = [-0.035, -0.03, -0.08];
    A.wlQ = basisQuat([-0.04, -0.98, 0.1], [0.86, 0.2, -0.46]);
    A.lCurl = 0.5;
    A.port = [0, 0.045, -0.03];
    A.bolt = [0, 0.045, 0.0];
    A.belt = [-0.075, -0.38, 0.15];
  }
  return A;
}

/* ------------------------------ 装配 rig ------------------------------ */
export function ensureRig(vm, def) {
  if (!vm) return null;
  if (vm.userData.rig) return vm.userData.rig;
  const kind = reloadKind(def);
  const rig = { kind, def, dirty: false };
  vm.userData.rig = rig;
  if (kind === 'none') return rig;
  const A = computeAnchors(vm, def, kind);
  rig.A = A;
  if (kind === 'dual') {
    // 双持：只做整体抖动，不装手臂
    rig.oldMag = makeGenericMag(A.magSize || [0.028, 0.125, 0.046]);
    rig.oldMag.position.set(0, 0, 0); rig.oldMag.visible = false; vm.add(rig.oldMag);
    return rig;
  }
  const right = makeViewArm(1), left = makeViewArm(-1);
  right.position.set(A.wr[0], A.wr[1], A.wr[2]);
  right.quaternion.copy(A.wrQ);
  poseHand(right, A.rCurl, 0.85);
  left.position.set(A.wl[0], A.wl[1], A.wl[2]);
  left.quaternion.copy(A.wlQ);
  poseHand(left, A.lCurl, 0.35);
  vm.add(right); vm.add(left);
  rig.right = right; rig.left = left;
  rig.lHome = A.wl.slice();
  rig.lHomeQ = A.wlQ.clone();
  rig.lCurl = A.lCurl;
  // 弹匣 / 弹种道具
  if (kind === 'shotgun' || kind === 'break') {
    rig.shell = makeShell(); vm.add(rig.shell);
  }
  if (kind === 'shotgun') rig.shells = [];       // 每发一个（最多 12 个）池
  if (kind === 'rifle' || kind === 'sniper' || kind === 'pistol') {
    if (!A.realMag) { rig.oldMag = makeGenericMag(A.magSize); rig.oldMag.position.set(A.mag[0], A.mag[1], A.mag[2]); vm.add(rig.oldMag); }
    else { rig.oldMag = null; }
    rig.newMag = makeGenericMag(A.magSize); vm.add(rig.newMag);
  }
  if (kind === 'rocket') { rig.rocket = makeRocket(); vm.add(rig.rocket); }
  return rig;
}

/* ------------------------------ 重置到持枪姿势 ------------------------------ */
export function resetRig(vm) {
  const rig = vm && vm.userData.rig;
  if (!rig || !rig.dirty) return;
  rig.dirty = false;
  const A = rig.A;
  if (rig.left) {
    rig.left.position.set(A.wl[0], A.wl[1], A.wl[2]);
    rig.left.quaternion.copy(rig.lHomeQ);
    poseHand(rig.left, rig.lCurl, 0.35);
  }
  if (rig.right) {
    rig.right.position.set(A.wr[0], A.wr[1], A.wr[2]);
    rig.right.quaternion.copy(A.wrQ);
    poseHand(rig.right, rig.rCurl, 0.85);
  }
  if (rig.oldMag) rig.oldMag.visible = false;
  if (rig.newMag) rig.newMag.visible = false;
  if (rig.shell) rig.shell.visible = false;
  if (rig.shells) for (const s of rig.shells) s.visible = false;
  if (rig.rocket) rig.rocket.visible = false;
  if (A && A.realMag && A.realMag.grp) { A.realMag.grp.visible = true; A.realMag.grp.position.set(0, 0, 0); A.realMag.grp.rotation.set(0, 0, 0); }
}

/* ------------------------------ 关键帧引擎（左手位置 + 姿态） ------------------------------ */
// keys: [{ t, p:[x,y,z]（枪身局部坐标）, r:[rx,ry,rz]（相对初始姿态的偏移）, c:curl, th:thumb }]
function evalKeys(keys, k, outP, outR, outCurl, outThumb) {
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const span = Math.max(1e-4, b.t - a.t);
  let e = clamp((k - a.t) / span, 0, 1);
  e = e * e * (3 - 2 * e);
  outP[0] = lerp(a.p[0], b.p[0], e);
  outP[1] = lerp(a.p[1], b.p[1], e);
  outP[2] = lerp(a.p[2], b.p[2], e);
  outR[0] = lerp(a.r[0], b.r[0], e);
  outR[1] = lerp(a.r[1], b.r[1], e);
  outR[2] = lerp(a.r[2], b.r[2], e);
  outCurl[0] = lerp(a.c, b.c, e);
  outThumb[0] = lerp(a.th, b.th, e);
}

const _kp = [0, 0, 0], _kr = [0, 0, 0], _kc = [0], _kt = [0];

function applyLeft(rig, keys, k) {
  evalKeys(keys, k, _kp, _kr, _kc, _kt);
  const left = rig.left;
  left.position.set(_kp[0], _kp[1], _kp[2]);
  _e1.set(_kr[0], _kr[1], _kr[2], 'XYZ');
  _q1.setFromEuler(_e1);
  left.quaternion.copy(rig.lHomeQ).multiply(_q1);
  poseHand(left, _kc[0], _kt[0]);
}

/* ------------------------------ 各类换弹动作 ------------------------------ */
function magExchangeKeys(A, h) {
  // 弹匣底相对匣顶：
  const mx = A.mag[0], my = A.mag[1], mz = A.mag[2];
  const below = [mx - 0.05, my - h - 0.05, mz + 0.07];       // 托着弹匣底的手腕位
  const belt = A.belt;
  const bolt = A.bolt;
  return [
    { t: 0.00, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
    { t: 0.09, p: below, r: [0.1, -0.2, -0.3], c: 0.85, th: 0.8 },              // 摸到弹匣
    { t: 0.20, p: [below[0], below[1] - 0.085, below[2] + 0.02], r: [0.22, -0.25, -0.4], c: 0.95, th: 0.9 }, // 抽出并下移
    { t: 0.30, p: belt, r: [0.6, 0.35, -0.25], c: 0.4, th: 0.4 },              // 旧匣顺手丢下（屏幕外）
    { t: 0.40, p: [belt[0], belt[1] + 0.02, belt[2] - 0.01], r: [0.55, 0.3, -0.2], c: 0.9, th: 0.75 }, // 腰间取新匣
    { t: 0.50, p: [below[0], below[1] - 0.02, below[2] - 0.02], r: [0.2, -0.24, -0.36], c: 0.95, th: 0.9 }, // 新匣到匣口下方
    { t: 0.60, p: [below[0], below[1] + 0.075, below[2] - 0.04], r: [0.06, -0.2, -0.3], c: 0.95, th: 0.9 },  // 推入匣井
    { t: 0.64, p: [below[0], below[1] + 0.095, below[2] - 0.045], r: [0.02, -0.18, -0.3], c: 1, th: 0.95 },   // 拍匣底
    { t: 0.70, p: [below[0], below[1] + 0.085, below[2] - 0.04], r: [0.02, -0.18, -0.3], c: 0.7, th: 0.5 },
    { t: 0.78, p: [bolt[0] - 0.042, bolt[1] - 0.05, bolt[2] + 0.075], r: [0.34, -0.5, 0.62], c: 0.9, th: 0.85 },  // 抓套筒 / 拉机柄
    { t: 0.84, p: [bolt[0] - 0.046, bolt[1] - 0.045, bolt[2] + 0.125], r: [0.4, -0.55, 0.7], c: 1, th: 0.95 },      // 拉到底
    { t: 0.89, p: [bolt[0] - 0.042, bolt[1] - 0.05, bolt[2] + 0.07], r: [0.32, -0.48, 0.58], c: 0.7, th: 0.55 },   // 松手复进
    { t: 1.00, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
  ];
}

function shotgunKeys(A, shells) {
  const n = Math.max(1, shells | 0);
  const port = [A.port[0], A.port[1], A.port[2]];
  const keys = [];
  keys.push({ t: 0.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 });
  // 0.06 ~ 0.74 逐发装填
  const t0 = 0.07, t1 = 0.72, per = (t1 - t0) / n;
  for (let i = 0; i < n; i++) {
    const a = t0 + i * per;
    keys.push({ t: a, p: [port[0] - 0.055, port[1] - 0.085, port[2] + 0.08], r: [0.5, 0.2, -0.35], c: 0.8, th: 0.75 });
    keys.push({ t: a + per * 0.45, p: [port[0] - 0.045, port[1] - 0.05, port[2] + 0.035], r: [0.35, 0.05, -0.25], c: 0.9, th: 0.85 });
    keys.push({ t: a + per * 0.72, p: [port[0] - 0.045, port[1] - 0.04, port[2] + 0.02], r: [0.25, 0.0, -0.2], c: 1, th: 0.95 });
    keys.push({ t: a + per * 0.98, p: [port[0] - 0.06, port[1] - 0.095, port[2] + 0.085], r: [0.55, 0.25, -0.35], c: 0.55, th: 0.4 });
  }
  // 拉泵动护木
  const pk = A.pump;
  keys.push({ t: 0.78, p: [pk[0] - 0.03, pk[1] - 0.045, pk[2] + 0.05], r: [0.0, 0.0, 0.0], c: 0.92, th: 0.85 });
  keys.push({ t: 0.85, p: [pk[0] - 0.03, pk[1] - 0.045, pk[2] + 0.135], r: [0.1, 0.0, 0.05], c: 0.95, th: 0.9 });   // 往后拉
  keys.push({ t: 0.90, p: [pk[0] - 0.03, pk[1] - 0.045, pk[2] + 0.045], r: [0.0, 0.0, 0.0], c: 0.8, th: 0.6 });    // 推回
  keys.push({ t: 1.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 });
  return keys;
}

function rocketKeys(A) {
  const port = A.port;
  const belt = A.belt;
  return [
    { t: 0.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
    { t: 0.26, p: belt, r: [0.5, 0.3, -0.2], c: 0.8, th: 0.7 },                        // 取火箭弹
    { t: 0.44, p: [port[0] - 0.03, port[1] - 0.13, port[2] + 0.18], r: [0.2, -0.15, -0.25], c: 0.9, th: 0.85 }, // 举到筒口
    { t: 0.56, p: [port[0] - 0.01, port[1] - 0.06, port[2] + 0.06], r: [0.1, -0.1, -0.15], c: 0.9, th: 0.85 },   // 对准装填口
    { t: 0.68, p: [port[0], port[1] - 0.01, port[2]], r: [0.05, -0.05, -0.1], c: 0.95, th: 0.9 },                 // 推进去
    { t: 0.80, p: [port[0] + 0.0, port[1] - 0.02, port[2] - 0.02], r: [0.0, 0.0, -0.05], c: 0.5, th: 0.4 },       // 松手
    { t: 0.86, p: [port[0], port[1] - 0.02, port[2] - 0.02], r: [0.0, 0.0, -0.05], c: 0.5, th: 0.4 },
    { t: 1.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
  ];
}

function breakKeys(A) {
  const port = A.port;
  const belt = A.belt;
  return [
    { t: 0.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
    { t: 0.16, p: [A.wl[0], A.wl[1] - 0.02, A.wl[2] + 0.08], r: [0, 0, 0], c: 0.6, th: 0.4 }, // 让开膛口
    { t: 0.30, p: belt, r: [0.5, 0.3, -0.2], c: 0.85, th: 0.75 },                               // 取榴弹
    { t: 0.48, p: [port[0] - 0.04, port[1] + 0.03, port[2] + 0.11], r: [0.1, -0.2, -0.3], c: 0.9, th: 0.85 },  // 举到膛口
    { t: 0.58, p: [port[0] - 0.01, port[1] + 0.0, port[2] + 0.03], r: [0.05, -0.1, -0.15], c: 0.95, th: 0.9 },  // 装入
    { t: 0.66, p: [port[0] - 0.005, port[1] - 0.01, port[2] + 0.0], r: [0, -0.05, -0.1], c: 0.95, th: 0.9 },    // 推到底
    { t: 0.74, p: [A.wl[0], A.wl[1] - 0.02, A.wl[2] + 0.07], r: [0, 0, 0], c: 0.55, th: 0.4 }, // 撤手
    { t: 0.86, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
    { t: 1.0, p: A.wl.slice(), r: [0, 0, 0], c: A.lCurl, th: 0.35 },
  ];
}

/* ------------------------------ 主入口 ------------------------------ */
/**
 * 计算并写入换弹过程中的全部动作。
 * @param {THREE.Group} vm  第一人称枪模
 * @param {object} def      武器定义 WEAPONS[id]
 * @param {number} k        换弹进度 0 → 1
 * @param {object} info     { need: 本次要装的弹数/发数, total: 换弹总秒数, elapsed }
 * @returns {{px:number,py:number,pz:number,rx:number,ry:number,rz:number}} 枪身附加偏移（叠加到 basePos/baseRot）
 */
export function applyReload(vm, def, k, info) {
  const rig = ensureRig(vm, def);
  const out = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };
  if (!rig || rig.kind === 'none') return out;
  rig.dirty = true;
  const A = rig.A;
  const kind = rig.kind;
  k = clamp(k, 0, 1);
  const total = info && info.total ? info.total : 1;
  const t = k * total;

  if (kind === 'dual') {
    // 双枪：两把一起抖一下（枪模本身就是两把）
    const j = band(0.08, 0.16, 0.78, 0.92, k);
    out.py = -0.035 * j + 0.012 * band(0.5, 0.54, 0.58, 0.64, k);
    out.rx = 0.28 * j;
    out.rz = 0.18 * j;
    return out;
  }

  /* ---------- 枪身整体动作 ---------- */
  const hold = sstep(0.0, 0.11, k) * (1 - sstep(0.89, 1.0, k));
  const seat = band(0.585, 0.615, 0.63, 0.70, k);      // 拍匣底
  const charge = band(0.76, 0.80, 0.84, 0.90, k);       // 拉机柄 / 套筒
  const grab = band(0.07, 0.10, 0.15, 0.20, k);         // 抽匣的顿挫

  if (kind === 'pistol') {
    out.rz = 0.62 * hold; out.ry = 0.22 * hold; out.rx = 0.34 * hold;
    out.px = -0.022 * hold; out.py = 0.035 * hold; out.pz = 0.03 * hold;
    // 拉套筒：枪向右上轻甩
    out.rx += 0.12 * charge; out.pz += 0.02 * charge; out.rz -= 0.12 * charge;
  } else if (kind === 'rifle' || kind === 'sniper') {
    out.rz = 0.64 * hold; out.ry = 0.24 * hold; out.rx = 0.16 * hold;
    out.px = -0.05 * hold; out.py = 0.02 * hold; out.pz = 0.025 * hold;
    out.rx += 0.07 * charge; out.pz += 0.025 * charge; out.ry -= 0.04 * charge;
    if (kind === 'sniper') { out.rz += 0.1 * charge; out.ry += 0.05 * charge; }
  } else if (kind === 'shotgun') {
    out.rz = 0.5 * hold; out.ry = 0.18 * hold; out.rx = 0.12 * hold;
    out.px = -0.045 * hold; out.py = 0.03 * hold; out.pz = 0.025 * hold;
    // 泵动：护木前后拉动时枪身跟着微动
    const pk = band(0.80, 0.84, 0.86, 0.90, k);
    out.pz += 0.042 * pk; out.rx += 0.05 * pk;
    // 每发塞弹的小顿挫（0.07~0.72 之间均匀）
    const n = Math.max(1, (info && info.need) | 0);
    const ph = (k - 0.07) / 0.65;
    if (ph > 0 && ph < 1) { const f = (ph * n) % 1; out.py += 0.008 * Math.sin(Math.PI * 4 * Math.min(1, f * 4) / 4) * (f > 0.6 ? Math.sin(Math.PI * (f - 0.6) / 0.4) : 0); }
  } else if (kind === 'rocket') {
    out.rz = 0.42 * hold; out.ry = 0.14 * hold; out.rx = 0.2 * hold;
    out.px = -0.03 * hold; out.py = 0.045 * hold; out.pz = 0.03 * hold;
    const push = band(0.58, 0.66, 0.72, 0.8, k);
    out.pz += 0.03 * push; out.rx += 0.05 * push;
  } else if (kind === 'break') {
    // 撅开式：枪口向下折（rx 正 = 枪口向下低头？ 绕 x 正旋转会把 -z 转向 +y 即枪口上抬；所以用负值让枪口下折）
    const open = sstep(0.06, 0.24, k) * (1 - sstep(0.62, 0.78, k));
    out.rx = -0.52 * open; out.ry = 0.16 * hold; out.rz = 0.3 * hold;
    out.px = -0.02 * hold; out.py = 0.02 * hold + 0.02 * open; out.pz = 0.02 * hold;
    out.rx -= 0.09 * seat;           // 合膛顿挫
    out.py += 0.012 * seat;
  }
  out.py += 0.011 * seat + 0.006 * charge - 0.008 * grab;
  out.rx -= 0.025 * seat;

  /* ---------- 左手动作 ---------- */
  let keys;
  if (kind === 'shotgun') keys = shotgunKeys(A, info && info.need ? info.need : 1);
  else if (kind === 'rocket') keys = rocketKeys(A);
  else if (kind === 'break') keys = breakKeys(A);
  else keys = magExchangeKeys(A, A.magSize[1]);
  applyLeft(rig, keys, k);
  // 右手在拍匣 / 拉栓时轻轻一顶
  if (rig.right) {
    rig.right.position.set(A.wr[0], A.wr[1] + 0.004 * seat - 0.003 * charge, A.wr[2] - 0.004 * charge);
  }

  /* ---------- 弹匣 / 弹药道具 ---------- */
  const h = A.magSize ? A.magSize[1] : 0.12;
  if (kind === 'pistol' || kind === 'rifle' || kind === 'sniper') {
    const real = A.realMag && A.realMag.grp;
    // 真弹匣 / 通用弹匣在 0.10 被抽出 → 沿匣轴向下拉出（0.10~0.21）→ 掉落（0.21~0.33）→ 消失
    if (real || rig.oldMag) {
      const target = real || rig.oldMag;
      if (k >= 0.10 && k < 0.33) {
        target.visible = true;
        let dy = 0, dz = 0, rx = 0;
        if (k < 0.21) { const e = sstep(0.10, 0.21, k); dy = -0.085 * e; dz = 0.018 * e; rx = 0.25 * e; }
        else { const e = sstep(0.21, 0.33, k); dy = -0.085 - 0.5 * e * e; dz = 0.018 + 0.05 * e; rx = 0.25 + 1.1 * e; }
        if (real) { real.position.set(0, dy, dz); real.rotation.set(rx, 0, 0); }
        else { target.position.set(A.mag[0], A.mag[1] + dy, A.mag[2] + dz); target.rotation.set(rx, 0, 0); }
      } else if (k >= 0.33 && k < 0.60) {
        target.visible = false;
      } else {
        // 复位：新匣已在 0.60 推入
        if (real) { real.visible = true; real.position.set(0, 0, 0); real.rotation.set(0, 0, 0); }
        else { target.visible = true; target.position.set(A.mag[0], A.mag[1], A.mag[2]); target.rotation.set(0, 0, 0); }
      }
      if (real && k >= 0.33 && k < 0.60) real.visible = false;
    }
    if (real && k < 0.10) { real.visible = true; real.position.set(0, 0, 0); real.rotation.set(0, 0, 0); }
    // 新匣：由左手从腰间带到匣口下方（0.40 出现），0.50→0.60 推入匣井，0.60 消失
    const nm = rig.newMag;
    if (nm) {
      if (k >= 0.40 && k < 0.60) {
        nm.visible = true;
        const t0 = [A.mag[0] - 0.04, A.belt[1] + 0.05 - A.mag[1] + 0.02, A.belt[2] + 0.06];
        let dx, dy, dz, rx;
        if (k < 0.50) { const e = sstep(0.40, 0.50, k); dx = lerp(t0[0], 0, e); dy = lerp(A.belt[1] + 0.04 - A.mag[1] + 0.1, -h - 0.03, e); dz = lerp(t0[2], 0.05, e); rx = lerp(0.55, 0.08, e); }
        else { const e = sstep(0.50, 0.60, k); dx = 0; dy = lerp(-h - 0.03, 0, e); dz = lerp(0.05, 0, e); rx = lerp(0.08, 0, e); }
        nm.position.set(A.mag[0] + dx, A.mag[1] + dy, A.mag[2] + dz);
        nm.rotation.set(rx, 0, 0);
      } else nm.visible = false;
    }
  } else if (kind === 'shotgun') {
    // 逐发弹壳：每发对应 0.07~0.72 的一个循环，0→0.35 由腰间举到装填口，0.35→0.5 塞入消失
    const n = Math.max(1, (info && info.need) ? info.need : 1);
    if (!rig.shells) rig.shells = [];
    while (rig.shells.length < n) { const g = makeShell(); vm.add(g); rig.shells.push(g); }
    const t0 = 0.07, per = 0.65 / n;
    for (let i = 0; i < rig.shells.length; i++) {
      const sh = rig.shells[i];
      if (i >= n) { sh.visible = false; continue; }
      const a = t0 + i * per, b = a + per;
      if (k >= a && k < b) {
        sh.visible = true;
        const u = (k - a) / per;
        let px, py, pz, rx;
        if (u < 0.45) { const e = sstep(0, 0.45, u); px = lerp(A.port[0] - 0.055, A.port[0] - 0.045, e); py = lerp(A.belt[1] + 0.08 - A.port[1], -0.085, e); pz = lerp(A.belt[2] - A.port[2] + 0.03, 0.03, e); rx = lerp(0.9, 0.15, e); }
        else if (u < 0.72) { const e = sstep(0.45, 0.72, u); px = A.port[0] - 0.045; py = lerp(-0.085, 0.01, e); pz = lerp(0.03, 0.0, e); rx = lerp(0.15, 0.0, e); }
        else { sh.visible = false; continue; }
        sh.position.set(A.port[0] + px, A.port[1] + py, A.port[2] + pz);
        sh.rotation.set(Math.PI + rx, 0, 0);
      } else sh.visible = false;
    }
  } else if (kind === 'rocket') {
    const rk = rig.rocket;
    if (rk) {
      if (k >= 0.20 && k < 0.74) {
        rk.visible = true;
        let dy, dz, rx;
        if (k < 0.30) { const e = sstep(0.20, 0.30, k); dy = lerp(-0.52, -0.2, e); dz = lerp(0.42, 0.24, e); rx = lerp(0.9, 0.5, e); }
        else if (k < 0.44) { const e = sstep(0.30, 0.44, k); dy = lerp(-0.2, -0.12, e); dz = lerp(0.24, 0.18, e); rx = lerp(0.5, 0.1, e); }
        else if (k < 0.56) { const e = sstep(0.44, 0.56, k); dy = lerp(-0.12, -0.05, e); dz = lerp(0.18, 0.06, e); rx = lerp(0.1, 0.0, e); }
        else { const e = sstep(0.56, 0.72, k); dy = lerp(-0.05, 0.0, e); dz = lerp(0.06, 0.0, e); rx = 0; }
        rk.position.set(A.port[0], A.port[1] + dy, A.port[2] + dz);
        rk.rotation.set(0, 0, rx);
      } else rk.visible = false;
    }
  } else if (kind === 'break') {
    const sh = rig.shell;
    if (sh) {
      if (k >= 0.26 && k < 0.68) {
        sh.visible = true;
        let dy, dz;
        if (k < 0.40) { const e = sstep(0.26, 0.40, k); dy = lerp(-0.38, -0.1, e); dz = lerp(0.3, 0.11, e); }
        else if (k < 0.50) { const e = sstep(0.40, 0.50, k); dy = lerp(-0.1, 0.02, e); dz = lerp(0.11, 0.055, e); }
        else if (k < 0.60) { const e = sstep(0.50, 0.60, k); dy = lerp(0.02, 0.0, e); dz = lerp(0.055, 0.0, e); }
        else { const e = sstep(0.60, 0.68, k); dy = 0; dz = lerp(0.0, -0.12, e); }  // 推进膛内
        sh.position.set(A.port[0], A.port[1] + dy, A.port[2] + dz);
        sh.rotation.set(0, 0, 0);
        sh.scale.setScalar(1.6);
      } else sh.visible = false;
    }
  }
  return out;
}

export const _dbg = { band, lerp };
