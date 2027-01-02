// ═══════════════════════════════════════════════════════════════════════════
// CS3D v4.55 · 天桥网络 + 城市交通系统 2.0（skybridge.js）
//   · 9 座造型各异的人行天桥（跨越内城—环路连接干道，避开高架 / 匝道 / 地下入口 / 停车位）：
//       ① truss 钢桁架天桥      x=-30 跨 z=-84（两侧直梯 S 形）
//       ② cable 帆塔斜拉天桥    z=-30 跨 x=-84
//       ③ arch  钢拱天桥        x=30  跨 z=-86
//       ④ glass 玻璃封闭廊桥    z=30  跨 x=88（玻璃幕墙 + 玻璃坡顶 + 廊灯）
//       ⑤ tower 观景塔梯天桥    x=60  跨 z=-88（玻璃梯井 + 塔顶雨棚 + LED 立柱）
//       ⑥ wood  风雨廊桥        z=-60 跨 x=86（木柱 + 瓦坡顶 + 红灯笼）
//       ⑦ ramp  坡道天桥        z=60  跨 x=86（无台阶推行坡道 · 轮椅/推车可上）
//       ⑧ box   钢箱梁下穿天桥  x=0   跨 z=80（从十字高架下方穿过 · 低净空钢箱梁）
//       ⑨ susp  悬索天桥        x=-60 跨 z=86（双塔门架 + 主缆 + 吊杆）
//     每座天桥 = 桥面板 + 护栏（按楼梯口开缺）+ 两端楼梯/坡道（22 级内 0.34~0.36m 级高，
//     踏步碰撞 + 隐形斜坡 rampCol 双轨：玩家 Rapier 胶囊走斜面、NPC/拾取走 floorHeight），
//     并登记 搜刮点 / 站立 NPC / 桥面行人路线 / 小地图雷达条；桥体每个材质合批 1 个网格。
//   · 城市交通系统 2.0：
//       ① 45 个路口信号灯（内城 5×5 + 环路 20 个交叉口）：每口 4 根悬臂灯杆 + 4 组三色灯头，
//          两相位配时（东西绿 11s → 黄 2.5s → 全红 0.5s → 南北绿 11s → 黄 2.5s → 全红 0.5s），
//          东西向按路口 x 坐标做 2.7s/街 的「绿波带」相位差；540 颗灯泡用 1 个 InstancedMesh
//          （instanceColor）刷新，1 次绘制调用。
//       ② 14 辆地面 AI 车流：沿 m.roadNet 节点-边行驶（右侧车道 1.9m 偏移），
//          红灯停（停在停止线 5.8m 外）/ 黄灯判断 / 跟车保距 / 玩家在前方 7.5m 内礼让停车 /
//          路口随机转向（不原地掉头）/ 位置航向平滑；轻量运动学车体（无物理刚体）。
// v4.60：buildTraffic 车流驾驶 2.0（26 辆 · 停止线红灯必停 · 路口互斥 · 跟车 · 礼让行人 · 鸣笛 · 转向/刹车灯 · 车身姿态）
// 接口：buildSkybridges(m) → m.traffic = { info, bridges, stats, update(dt,t,playerPos), signalStateAt(x,z,t) }  + signalInfoAt(x,z,t) 读秒

// 由 map.js 在 buildMunicipal 之后调用；main.js 主循环每帧调用 m.traffic.update(dt, t, player.pos)。
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const SKYBRIDGE_INFO = {
  name: '滨海城市天桥网络', en: 'BINHAI SKYBRIDGE NETWORK', version: '4.56',
  bridges: 9, signals: 45, aiCars: 14, cycle: 28, carKinds: ['sedan', 'suv', 'hatch'],
};

const RC = [-60, -30, 0, 30, 60];

/* 天桥清单（选址来自无头净空勘察：楼梯落脚点 3.0m×10m 内无任何碰撞 / NPC / 车辆 / 搜刮点） */
const BRIDGES = [
  { id: 'truss', kind: 'truss', name: '钢桁架天桥', en: 'STEEL TRUSS SKYWALK', axis: 'x', road: -30, c: -84, DY: 5.0, accent: '#3ee6ff', stairs: { '-1': { dir: 1 }, '1': { dir: -1 } }, npcRole: '上班族', walkRole: '过街行人' },
  { id: 'cable', kind: 'cable', name: '帆塔斜拉天桥', en: 'CABLE-STAYED FOOTBRIDGE', axis: 'z', road: -30, c: -84, DY: 5.6, accent: '#ffd257', stairs: { '-1': { dir: -1 }, '1': { dir: -1 } }, npcRole: '拍照游客', walkRole: '过街行人' },
  { id: 'arch', kind: 'arch', name: '钢拱天桥', en: 'STEEL ARCH SKYWALK', axis: 'x', road: 30, c: -86, DY: 5.0, accent: '#ff7a45', stairs: { '-1': { dir: -1 }, '1': { dir: -1 } }, npcRole: '学生', walkRole: '放学学生' },
  { id: 'glass', kind: 'glass', name: '玻璃廊桥', en: 'GLASS SKYBRIDGE', axis: 'z', road: 30, c: 88, DY: 5.2, accent: '#7dffb0', stairs: { '-1': { dir: 1 }, '1': { dir: -1 } }, npcRole: '白领', walkRole: '通勤白领' },
  { id: 'tower', kind: 'tower', name: '观景塔梯天桥', en: 'OBSERVATION TOWER BRIDGE', axis: 'x', road: 60, c: -88, DY: 5.0, accent: '#b86bff', stairs: { '-1': { dir: -1 }, '1': { dir: -1 } }, npcRole: '游客', walkRole: '观景游客' },
  { id: 'wood', kind: 'wood', name: '风雨廊桥', en: 'COVERED WOODEN BRIDGE', axis: 'z', road: -60, c: 86, DY: 5.0, accent: '#ffb347', stairs: { '-1': { dir: 1 }, '1': { dir: -1 } }, npcRole: '老人', walkRole: '散步市民' },
  { id: 'ramp', kind: 'ramp', name: '坡道天桥', en: 'BARRIER-FREE RAMP BRIDGE', axis: 'z', road: 60, c: 86, DY: 4.2, accent: '#3ee6ff', stairs: { '-1': { dir: -1, mode: 'ramp' }, '1': { dir: -1, mode: 'ramp' } }, npcRole: '推车市民', walkRole: '推婴儿车市民' },
  { id: 'box', kind: 'box', name: '钢箱梁下穿天桥', en: 'STEEL BOX GIRDER UNDERPASS BRIDGE', axis: 'x', road: 0, c: 80, DY: 4.8, accent: '#ffc23d', stairs: { '-1': { dir: -1 }, '1': { dir: 1 } }, npcRole: '外卖骑手', walkRole: '外卖骑手' },
  { id: 'susp', kind: 'susp', name: '悬索天桥', en: 'SUSPENSION FOOTBRIDGE', axis: 'x', road: -60, c: 86, DY: 5.2, accent: '#ff3d81', stairs: { '-1': { dir: 1 }, '1': { dir: 1 } }, npcRole: '情侣游客', walkRole: '游客' },
];

export const SKYBRIDGE_DEFS = BRIDGES;

/* ───────────────────────── 素材 / 合批 ───────────────────────── */
const UBOX = new THREE.BoxGeometry(1, 1, 1);
const UCYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const USPH = new THREE.SphereGeometry(0.5, 10, 8);
const _Y = new THREE.Vector3(0, 1, 0);

class Batch {
  constructor() { this.b = new Map(); }
  _push(mat, geo, m4) {
    const g = geo.clone(); g.applyMatrix4(m4);
    let a = this.b.get(mat); if (!a) { a = []; this.b.set(mat, a); } a.push(g);
  }
  box(mat, cx, cy, cz, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this._push(mat, UBOX, new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(sx, sy, sz)));
  }
  bar(mat, ax, ay, az, bx, by, bz, th = 0.12, th2 = null) {
    const A = new THREE.Vector3(ax, ay, az), B = new THREE.Vector3(bx, by, bz);
    const d = B.clone().sub(A), len = d.length(); if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(_Y, d.multiplyScalar(1 / len));
    const mid = A.add(B).multiplyScalar(0.5);
    this._push(mat, UBOX, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(th2 == null ? th : th2, len, th)));
  }
  cyl(mat, cx, cy, cz, r, h, rx = 0, ry = 0, rz = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this._push(mat, UCYL, new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(r * 2, h, r * 2)));
  }
  sph(mat, cx, cy, cz, rx, ry, rz) {
    this._push(mat, USPH, new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(rx, ry, rz)));
  }
  flush(group) {
    for (const [mat, geos] of this.b) {
      if (!geos.length) continue;
      const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
      if (geos.length > 1) geos.forEach(g => g.dispose());
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.b.clear();
  }
}

function makeMats() {
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({
    color: c, roughness: o.r ?? 0.85, metalness: o.m ?? 0.05,
    ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}),
  });
  const neon = {};
  const neonOf = (hex) => { if (!neon[hex]) neon[hex] = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }); return neon[hex]; };
  return {
    neonOf,
    conc: std(0x8f9398, { r: 0.92 }), concD: std(0x5e646c, { r: 0.9 }),
    dark: std(0x262c33, { r: 0.55, m: 0.6 }),
    steel: std(0xb9c2cb, { r: 0.4, m: 0.8 }), steelD: std(0x2f3944, { r: 0.45, m: 0.75 }), white: std(0xe4e8ec, { r: 0.5, m: 0.3 }),
    paint: std(0x3c4654, { r: 0.8, m: 0.1 }), walk: std(0x77808c, { r: 0.9, m: 0.03 }),
    wood: std(0x8d5a2b, { r: 0.85 }), woodD: std(0x5a381c, { r: 0.85 }), tile: std(0x2c3138, { r: 0.7, m: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa9dcff, roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.30, side: THREE.DoubleSide }),
    cable: std(0xcfd6dd, { r: 0.3, m: 0.85 }), gold: std(0xc9a24d, { r: 0.45, m: 0.75 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe2a0, emissiveIntensity: 2.4, roughness: 0.4 }),
    redL: new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff3a22, emissiveIntensity: 2.2, roughness: 0.5 }),
  };
}

/* ───────────────────────── 单座天桥 ───────────────────────── */
function buildBridge(m, root, M, def, stats) {
  const grp = new THREE.Group(); grp.name = 'skybridge_' + def.id; root.add(grp);
  const b = new Batch();
  // u = 沿桥方向（axis 'x' → 世界 X，横跨竖向道路 x=def.road；axis 'z' → 世界 Z，横跨横向道路 z=def.road）
  // c = 桥中心 u = def.road（路中）；r = 桥中心 v = def.c（沿路位置）—— 与 probe 净空勘察坐标一致
  const ux = def.axis === 'x', c = def.road, r = def.c, DY = def.DY, S = 8.6, hw = 1.7, TH = 0.42, hwS = (w) => w / 2;
  const stairIn = 5.6, stairW = 3.0;                 // 楼梯带 u ∈ [c+side*5.6, c+side*8.6]（沿路两侧人行道）
  const neon = M.neonOf(def.accent);
  const W = (u, v) => (ux ? [u, v] : [v, u]);
  const ubox = (mat, u0, u1, v0, v1, y0, y1, col = false, noRap = false) => {
    if (typeof mat === 'string') mat = M[mat];
    let [x0, z0] = W(Math.min(u0, u1), Math.min(v0, v1)), [x1, z1] = W(Math.max(u0, u1), Math.max(v0, v1));
    b.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    if (col) { const cb = m.addBox(x0, y0, z0, x1, y1, z1, 'concrete'); if (noRap) cb.noRapier = true; stats.colliders++; return cb; }
  };
  const ubar = (mat, uA, vA, yA, uB, vB, yB, th = 0.12) => { const A = W(uA, vA), B = W(uB, vB); b.bar(mat, A[0], yA, A[1], B[0], yB, B[1], th); };
  // 斜面板（屋面板）：vSign ±1 向该侧倾斜下降；yRidge 脊高 / yEave 檐高
  const slopePanel = (mat, uC, uLen, vC, vSign, halfSpan, yRidge, yEave, th) => {
    const tilt = Math.atan2(yRidge - yEave, halfSpan), sl = Math.hypot(yRidge - yEave, halfSpan);
    const [x, z] = ux ? [uC, vC + vSign * halfSpan / 2] : [vC + vSign * halfSpan / 2, uC];
    if (ux) b.box(mat, x, (yRidge + yEave) / 2, z, uLen, th, sl, 0, vSign * tilt, 0);
    else b.box(mat, x, (yRidge + yEave) / 2, z, sl, th, uLen, 0, 0, -vSign * tilt);
  };

  /* ① 桥面板 + 铺装 + 灯带 */
  ubox('paint', c - S, c + S, r - hw, r + hw, DY - TH, DY, true);
  ubox('walk', c - S + 0.25, c + S - 0.25, r - hw + 0.3, r + hw - 0.3, DY, DY + 0.03);
  ubox('steelD', c - S, c + S, r - 0.5, r + 0.5, DY - TH - 0.3, DY - TH);
  for (const sd of [-1, 1]) {
    ubox(neon, c - S + 0.15, c + S - 0.15, r + sd * (hw - 0.03) - 0.04, r + sd * (hw - 0.03) + 0.04, DY - 0.16, DY - 0.04);  // 桥底侧沿灯带
    ubox(neon, c - S + 0.3, c + S - 0.3, r + sd * (hw - 0.34) - 0.03, r + sd * (hw - 0.34) + 0.03, DY + 0.03, DY + 0.075);     // 桥面导引灯带
  }
  { const [x0, z0] = W(c - S, r - hw), [x1, z1] = W(c + S, r + hw); m.radarRects.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), type: 'bridge', name: def.name, accent: 'rgba(62,230,255,0.78)' }); }

  /* ② 桥面护栏（楼梯口按 dir 开缺） */
  const glassRail = def.kind === 'glass' || def.kind === 'tower';
  for (const sd of [-1, 1]) {
    let cur = c - S; const segs = [];
    for (const sk of Object.keys(def.stairs)) { const st = def.stairs[sk]; if (st.dir !== sd) continue; const side = +sk; const a = c + side * stairIn, bq = c + side * (stairIn + stairW); segs.push([Math.min(a, bq), Math.max(a, bq)]); }
    segs.sort((a, bq) => a[0] - bq[0]);
    const parts = [];
    for (const [ga, gb] of segs) { if (ga > cur) parts.push([cur, ga]); cur = Math.max(cur, gb); }
    if (cur < c + S) parts.push([cur, c + S]);
    for (const [a, bq] of parts) {
      if (bq - a < 0.3) continue;
      ubox(glassRail ? 'concD' : 'steelD', a, bq, r + sd * (hw - 0.14), r + sd * hw, DY, DY + 1.16, true);
      ubox('steel', a - 0.02, bq + 0.02, r + sd * (hw - 0.18), r + sd * hw + sd * 0.02, DY + 1.16, DY + 1.24);
      for (let u = a + 0.55; u < bq - 0.2; u += 1.7) ubox('steelD', u - 0.05, u + 0.05, r + sd * (hw - 0.18), r + sd * (hw - 0.08), DY + 0.1, DY + 1.16);
      if (glassRail) ubox(M.glass, a + 0.05, bq - 0.05, r + sd * (hw - 0.13), r + sd * (hw - 0.09), DY + 1.24, DY + 2.45);
    }
  }
  for (const side of [-1, 1]) {   // 桥两端封口护栏
    const ue = c + side * S;
    ubox('steelD', ue - 0.08, ue + 0.08, r - hw, r + hw, DY, DY + 1.16, true);
    ubox('steel', ue - 0.1, ue + 0.1, r - hw, r + hw, DY + 1.16, DY + 1.24);
  }

  /* ③ 两端楼梯 / 坡道 */
  const stairList = [];
  for (const sk of Object.keys(def.stairs)) {
    const side = +sk, st = def.stairs[sk], dir = st.dir, mode = st.mode || 'stair';
    const u0 = Math.min(c + side * stairIn, c + side * (stairIn + stairW)), u1 = Math.max(c + side * stairIn, c + side * (stairIn + stairW));
    const uc = (u0 + u1) / 2, hwS2 = stairW / 2;
    const run = mode === 'ramp' ? 8.0 : 8.3;
    const N = mode === 'ramp' ? 20 : Math.max(10, Math.round(DY / 0.355));
    const tr = run / N, RISE = DY / N;
    const wallMat = glassRail ? M.glass : (def.kind === 'wood' ? M.woodD : M.steelD);
    const stepMat = def.kind === 'wood' ? M.wood : M.concD;
    const wallTop = (topY) => topY + (mode === 'ramp' ? 0.92 : 0.96);
    for (let j = 0; j < N; j++) {
      const vA = r + dir * (hw + j * tr), vB = r + dir * (hw + (j + 1) * tr), topY = DY - j * RISE;
      ubox(stepMat, u0 + 0.16, u1 - 0.16, vA, vB, 0, topY, true, true);                     // 踏步 / 坡道条（物理交给 rampCol）
      if (topY > 0.05) ubox('gold', u0 + 0.22, u1 - 0.22, vB - dir * 0.07 - 0.025, vB - dir * 0.07 + 0.025, topY, topY + 0.016); // 防滑警示条
      for (const [w0, w1] of [[u0, u0 + 0.16], [u1 - 0.16, u1]]) {
        ubox(wallMat, w0, w1, vA, vB, 0, wallTop(topY), true);
        ubox('steel', w0 - 0.01, w1 + 0.01, vA, vB, wallTop(topY), wallTop(topY) + 0.07);
      }
    }
    if (mode === 'ramp') {   // 平滑坡面（纯视觉，盖在条带之上）
      const hyp = Math.hypot(run, DY), tilt = Math.atan2(DY, run), vm = r + dir * (hw + run / 2);
      const [x, z] = W(uc, vm);
      if (ux) b.box(M.walk, x, DY / 2 + 0.04, z, stairW - 0.4, 0.07, hyp, 0, dir * tilt, 0);
      else b.box(M.walk, x, DY / 2 + 0.04, z, hyp, 0.07, stairW - 0.4, 0, 0, -dir * tilt);
    }
    // 隐形斜坡碰撞板（Rapier 胶囊平滑上下；NPC / floorHeight 用上面的条带盒）
    {
      const L = Math.hypot(run, DY), th = Math.atan2(DY, run), cT = Math.cos(th), sT = Math.sin(th), T2 = 0.42, hwR = hwS2 - 0.2;
      const asc = -dir, cBot = r + dir * (hw + run);
      const sMid = cBot + asc * run / 2 + asc * sT * T2 / 2, yMid = DY / 2 - cT * T2 / 2;
      let rp;
      if (ux) { const phi = -th * asc; rp = { x: uc, y: yMid, z: sMid, hx: hwR, hy: T2 / 2, hz: L / 2, qx: Math.sin(phi / 2), qy: 0, qz: 0, qw: Math.cos(phi / 2) }; }
      else { const psi = asc > 0 ? th : Math.PI - th; rp = { x: sMid, y: yMid, z: uc, hx: L / 2, hy: T2 / 2, hz: hwR, qx: 0, qy: 0, qz: Math.sin(psi / 2), qw: Math.cos(psi / 2) }; }
      m.rampCols = m.rampCols || []; m.rampCols.push(rp); stats.ramps++;
    }
    // 台阶声效区
    {
      const vLo = Math.min(r, r + dir * (hw + run)) - 0.3, vHi = Math.max(r, r + dir * (hw + run)) + 0.3;
      const [x0, z0] = W(u0 - 0.25, vLo), [x1, z1] = W(u1 + 0.25, vHi);
      m.stairZones = m.stairZones || [];
      m.stairZones.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0: -0.2, y1: DY + 1.8 });
    }
    // 桥名牌（挂在楼梯外侧墙）
    try {
      const sg = m._signPlane(def.name, def.accent, 2.9, 0.62, def.en, true);
      const [sx, sz] = W(c + side * (stairIn + stairW + 0.08), r + dir * (hw + run * 0.52));
      sg.position.set(sx, 1.72, sz);
      sg.rotation.y = ux ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side > 0 ? 0 : Math.PI);
      grp.add(sg);
    } catch (e) {}
    stairList.push({ side, dir, mode, uc });
    stats.stairs += 1; if (mode === 'ramp') stats.rampBridges++;
  }

  /* ④ 造型上层结构 */
  const K = def.kind;
  if (K === 'truss') {
    const yB = DY - 0.12, yT = DY + 3.6, NP = 10, du = (2 * S) / NP;
    for (const sd of [-1, 1]) {
      const v = r + sd * (hw + 0.1);
      ubox(M.steel, c - S, c + S, v - 0.09, v + 0.09, yB - 0.09, yB + 0.09);
      ubox(M.steel, c - S, c + S, v - 0.09, v + 0.09, yT - 0.09, yT + 0.09);
      ubox(neon, c - S + 0.1, c + S - 0.1, v - 0.04, v + 0.04, yT + 0.1, yT + 0.17);
      for (let i = 0; i <= NP; i++) { const u = c - S + i * du; ubox(M.steel, u - 0.06, u + 0.06, v - 0.06, v + 0.06, yB, yT); }
      for (let i = 0; i < NP; i++) {
        const ua = c - S + i * du, ub2 = ua + du;
        if (i % 2 === 0) ubar(M.steel, ua, v, yB, ub2, v, yT, 0.085); else ubar(M.steel, ua, v, yT, ub2, v, yB, 0.085);
      }
    }
    for (let i = 0; i <= NP; i += 2) { const u = c - S + i * du; ubar(M.steel, u, r - hw - 0.1, yT, u, r + hw + 0.1, yT, 0.08); }
  } else if (K === 'arch') {
    const span = 5.2, yBase = DY + 0.15, rise = 3.9, NS = 8;
    for (const sd of [-1, 1]) {
      const v = r + sd * (hw + 0.08);
      let pu = 0, py = 0;
      for (let i = 0; i <= NS; i++) {
        const u = c - span + (2 * span) * i / NS, t = (u - c) / span, y = yBase + rise * (1 - t * t);
        if (i > 0) { ubar(M.steel, pu, v, py, u, v, y, 0.24); ubar(neon, pu, v, py + 0.16, u, v, y + 0.16, 0.055); }
        if (i > 0 && i < NS && i !== NS / 2) ubar(M.cable, u, v, y, u, v, DY + 0.12, 0.06);
        if (i === 0 || i === NS) ubox(M.conc, u - 0.3, u + 0.3, v - 0.22, v + 0.22, DY - TH, DY + 0.2);
        pu = u; py = y;
      }
    }
    for (const u of [c - span, c + span]) { const t = (u - c) / span, y = yBase + rise * (1 - t * t); ubar(M.steel, u, r - hw - 0.08, y, u, r + hw + 0.08, y, 0.14); }
  } else if (K === 'cable') {
    const Hp = 6.6;
    for (const sd of [-1, 1]) {
      ubar(M.white, c, r + sd * (hw - 0.12), DY, c, r + sd * 0.22, DY + Hp, 0.34);
      ubar(neon, c, r + sd * (hw - 0.3), DY + 0.4, c, r + sd * 0.12, DY + Hp - 0.3, 0.06);
      ubox('concD', c - 0.3, c + 0.3, r + sd * (hw - 0.4), r + sd * (hw + 0.16), DY, DY + 0.6, true);
      for (const k of [2.0, 3.6, 5.2, 6.8, 7.9]) for (const su of [-1, 1]) {
        ubar(M.cable, c, r + sd * 0.22, DY + Hp - 0.1, c + su * k, r + sd * (hw - 0.08), DY + 0.16, 0.05);
      }
    }
    ubox(M.white, c - 0.18, c + 0.18, r - 0.3, r + 0.3, DY + Hp - 0.22, DY + Hp + 0.12);
    ubox(neon, c - 0.1, c + 0.1, r - 0.12, r + 0.12, DY + Hp + 0.12, DY + Hp + 0.3);
  } else if (K === 'susp') {
    const tu = 4.6, Ht = 5.9;
    for (const su of [-1, 1]) {
      const u = c + su * tu;
      for (const sd of [-1, 1]) {
        ubar(M.steel, u, r + sd * (hw - 0.12), DY, u, r + sd * (hw - 0.12), DY + Ht, 0.3);
        ubox('concD', u - 0.28, u + 0.28, r + sd * (hw - 0.38), r + sd * (hw + 0.14), DY, DY + 0.55, true);
      }
      ubar(M.steel, u, r - hw, DY + 3.0, u, r + hw, DY + 3.0, 0.18);
      ubar(M.steel, u, r - hw, DY + Ht - 0.1, u, r + hw, DY + Ht - 0.1, 0.24);
      ubox(neon, u - 0.05, u + 0.05, r - hw + 0.1, r + hw - 0.1, DY + Ht + 0.03, DY + Ht + 0.1);
    }
    for (const sd of [-1, 1]) {
      const v = r + sd * (hw - 0.06);
      const pts = [[c - 8.0, DY + 0.25], [c - tu, DY + Ht], [c - 2.9, DY + 3.35], [c - 1.5, DY + 2.3], [c, DY + 2.0], [c + 1.5, DY + 2.3], [c + 2.9, DY + 3.35], [c + tu, DY + Ht], [c + 8.0, DY + 0.25]];
      for (let i = 0; i + 1 < pts.length; i++) ubar(M.cable, pts[i][0], v, pts[i][1], pts[i + 1][0], v, pts[i + 1][1], 0.12);
      for (let u = c - 3.6; u <= c + 3.6; u += 0.9) { if (Math.abs(Math.abs(u - c) - tu) < 0.25) continue; const yy = Math.abs(u - c) <= tu ? DY + Ht - (Ht - 2.0) * (1 - ((u - c) / tu) ** 2) : DY + 2.0; ubar(M.cable, u, v, yy, u, v, DY + 0.12, 0.045); }
    }
  } else if (K === 'glass') {
    const yE = DY + 2.45, yR = DY + 3.15;
    for (const sd of [-1, 1]) { ubox(neon, c - S + 0.2, c + S - 0.2, r + sd * (hw - 0.1) - 0.03, r + sd * (hw - 0.1) + 0.03, yE - 0.08, yE + 0.02); slopePanel(M.glass, c, 2 * S, r, sd, hw, yR, yE, 0.06); }
    for (let u = c - S + 0.86; u <= c + S; u += 1.72) { ubar(M.steel, u, r - hw, yR, u, r, yR + 0.1, 0.08, 0.1); ubar(M.steel, u, r + hw, yR, u, r, yR + 0.1, 0.08, 0.1); }
    ubox(M.steel, c - S, c + S, r - 0.07, r + 0.07, yR + 0.02, yR + 0.16);
    for (let u = c - 6.4; u <= c + 6.4; u += 3.2) ubox(M.lamp, u - 0.26, u + 0.26, r - 0.1, r + 0.1, yR - 0.2, yR - 0.08);
    for (const side of [-1, 1]) ubox(M.steel, c + side * S - 0.07, c + side * S + 0.07, r - hw, r + hw, DY + 1.24, yR);
  } else if (K === 'wood') {
    const yE = DY + 2.55, yR = DY + 3.65;
    ubox(M.wood, c - S + 0.1, c + S - 0.1, r - hw + 0.3, r + hw - 0.3, DY + 0.03, DY + 0.075);      // 木桥面板
    const postU = [-6.4, -3.84, -1.28, 1.28, 3.84, 6.4];
    for (const pu of postU) for (const sd of [-1, 1]) {
      const v = r + sd * (hw - 0.22), u = c + pu;
      ubox(M.woodD, u - 0.11, u + 0.11, v - 0.11, v + 0.11, DY, yE, true);
      ubox(M.wood, u - 0.15, u + 0.15, v - 0.15, v + 0.15, yE - 0.14, yE + 0.04);
      if (sd === 1) ubox('steelD', u - 0.08, u + 0.08, r - hw + 0.15, r + hw - 0.15, yE - 0.06, yE + 0.08);  // 横梁
    }
    for (const sd of [-1, 1]) {
      const v = r + sd * (hw - 0.22);
      ubox(M.woodD, c - 6.6, c + 6.6, v - 0.09, v + 0.09, yE + 0.06, yE + 0.24);
      slopePanel(M.tile, c, 15.2, r, sd, hw + 0.72, yR, yE + 0.12, 0.16);
      ubox(M.woodD, c - 7.6, c + 7.6, r + sd * (hw + 0.78) - 0.08, r + sd * (hw + 0.78) + 0.08, yE + 0.02, yE + 0.2);
      for (const lu of [-5.1, 0, 5.1]) {
        const vv = r + sd * (hw + 0.45), u = c + lu;
        ubar(M.woodD, u, vv, yE - 0.02, u, vv, yE - 0.42, 0.035);
        const [sx, sz] = W(u, vv); b.sph(M.redL, sx, yE - 0.62, sz, 0.46, 0.56, 0.46);
        b.cyl(M.gold, sx, yE - 0.34, sz, 0.09, 0.1); b.cyl(M.gold, sx, yE - 0.9, sz, 0.06, 0.08);
      }
    }
    ubox(M.woodD, c - 7.7, c + 7.7, r - 0.11, r + 0.11, yR - 0.04, yR + 0.2);
    for (const su of [-1, 1]) { const u = c + su * 7.62; ubox(M.gold, u - 0.08, u + 0.08, r - 0.22, r + 0.22, yR + 0.16, yR + 0.46); }
  } else if (K === 'tower') {
    for (const st of stairList) {
      const uc = st.uc, side = st.side, dir = st.dir;
      const u0 = uc - hwS(stairW), u1 = uc + hwS(stairW);
      for (const [cu, cv] of [[u0 + 0.06, r + dir * (hw + 0.25)], [u1 - 0.06, r + dir * (hw + 0.25)]]) {
        const [sx, sz] = W(cu, cv); b.cyl(neon, sx, (DY + 1.2) / 2, sz, 0.05, DY + 1.2);
      }
      // 梯口玻璃雨棚（单坡）
      const vc = r + dir * (hw + 1.5), yR0 = DY + 3.25, tilt = 0.2;
      const [sx, sz] = W(uc, vc);
      if (ux) b.box(M.glass, sx, yR0, sz, stairW + 0.7, 0.07, 3.3, 0, dir * tilt, 0);
      else b.box(M.glass, sx, yR0, sz, 3.3, 0.07, stairW + 0.7, 0, 0, -dir * tilt);
      for (const su of [-1, 1]) ubar(M.steel, uc + su * (hwS(stairW) + 0.2), r + dir * (hw - 0.1), DY + 2.75, uc + su * (hwS(stairW) + 0.2), r + dir * (hw + 2.95), DY + 2.55, 0.09);
      ubox(neon, uc - hwS(stairW) - 0.15, uc + hwS(stairW) + 0.15, r + dir * (hw + 2.95) - 0.04, r + dir * (hw + 2.95) + 0.04, DY + 2.46, DY + 2.56);
    }
  } else if (K === 'box') {
    for (const sd of [-1, 1]) {
      ubox(M.steelD, c - S, c + S, r + sd * hw, r + sd * (hw + 0.16), DY - TH - 0.1, DY + 0.98);
      ubox(neon, c - S + 0.2, c + S - 0.2, r + sd * (hw + 0.16) - 0.03, r + sd * (hw + 0.16) + 0.03, DY + 0.52, DY + 0.64);
    }
    ubox(M.steelD, c - S, c + S, r - 1.15, r + 1.15, DY - TH - 0.5, DY - TH);
    for (const su of [-1, 1]) ubox(M.steel, c + su * S - 0.1, c + su * S + 0.1, r - hw, r + hw, DY - TH - 0.56, DY + 1.0);
  } else if (K === 'ramp') {
    for (const sd of [-1, 1]) ubox(M.steel, c - S + 0.2, c + S - 0.2, r + sd * (hw - 0.24), r + sd * (hw - 0.18), DY + 0.9, DY + 0.98);
  }

  b.flush(grp);

  /* ⑤ 桥面内容：搜刮点 / NPC / 行人路线 */
  { const [x, z] = W(c - 6.9, r + 0.95); m.lootSpots.push({ id: 'sb_' + def.id + '_tool', kind: 'toolbox', x, z, y: DY, yaw: 0 }); stats.loot++; }
  { const [x, z] = W(c + 1.7, r - 0.82);
    m.npcSpots.push({ x, z, y: DY, yaw: ux ? (def.stairs['1'].dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (def.stairs['1'].dir > 0 ? 0 : Math.PI), kind: 'stand', roleName: def.npcRole, region: 'inner' }); stats.npc++; }
  { const pts = []; for (const su of [-6.4, -2.6, 1.2, 5.2, 6.4]) { const vv = r + (su < 0 ? -0.45 : 0.45); const [x, z] = W(c + su, vv); pts.push([x, z]); }
    m.walkPaths.push({ name: 'skybridge_' + def.id, pts, y: DY + 0.05, roleName: def.walkRole, region: 'inner' }); stats.walkPaths++; }

  return { id: def.id, kind: def.kind, name: def.name, en: def.en, axis: def.axis, road: def.road, c: def.c, DY: def.DY, stairs: stairList.length, accent: def.accent };
}

/* ───────────────────────── 信号灯 + AI 车流 ───────────────────────── */
function buildTraffic(m, root, M, stats) {
  const gSig = new THREE.Group(); gSig.name = 'traffic_signals'; root.add(gSig);
  const b = new Batch();
  const SIGS = []; const seen = new Set();
  const addSig = (x, z) => { const k = x + ',' + z; if (seen.has(k)) return; seen.add(k); SIGS.push({ x, z, offset: ((x + 60) / 30) * 2.7 }); };
  for (const x of RC) for (const z of RC) addSig(x, z);
  for (const r of RC) { addSig(104, r); addSig(-104, r); addSig(r, 104); addSig(r, -104); }
  const CORNERS = [[5.0, 5.0, 0, -1], [-5.0, -5.0, 0, 1], [-5.0, 5.0, 1, 0], [5.0, -5.0, -1, 0]];   // dx, dz, faceX, faceZ（前 2 个灯头管南北，后 2 个管东西）
  const sigIndex = new Map(); SIGS.forEach((s, i) => sigIndex.set(Math.round(s.x) + ',' + Math.round(s.z), i));
  const totalLamps = SIGS.length * 12;
  const lampMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), totalLamps);
  lampMesh.name = 'trafficLamps'; lampMesh.frustumCulled = false; lampMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lampMesh.userData.noChunk = true;   // 540 颗灯泡保持单次绘制调用（cull.chunkAll 不拆它；否则原网格 count 会被置 0、刷新颜色失效）
  gSig.add(lampMesh);
  const offCol = [new THREE.Color(0.06, 0.075, 0.09), new THREE.Color(0.06, 0.075, 0.09), new THREE.Color(0.06, 0.075, 0.09)];
  const onCols = [new THREE.Color(1.0, 0.15, 0.10), new THREE.Color(1.0, 0.72, 0.08), new THREE.Color(0.12, 1.0, 0.36)];
  const dummy = new THREE.Object3D();
  SIGS.forEach((s, i) => {
    CORNERS.forEach(([dx, dz, fx, fz], k) => {
      const px = s.x + dx, pz = s.z + dz, yaw = Math.atan2(fx, fz);
      b.cyl(M.steelD, px, 2.75, pz, 0.085, 5.5);
      b.cyl(M.dark, px, 0.14, pz, 0.2, 0.28);
      const hx = px + fx * 0.62, hz = pz + fz * 0.62, hy = 5.12;
      const ox = hx - px, oz = hz - pz;
      b.bar(M.steelD, px, 5.5, pz, hx, 5.5 + 0.2, hz, 0.07, 0.07);
      b.box(M.dark, hx, hy, hz, 0.4, 1.08, 0.24, yaw);
      b.box(M.gold, hx - fx * 0.02, hy + 0.62, hz - fz * 0.02, 0.46, 0.06, 0.26, yaw);
      for (let mI = 0; mI < 3; mI++) {
        dummy.position.set(hx + fx * 0.135, hy + 0.30 - mI * 0.31, hz + fz * 0.135);
        dummy.rotation.set(0, yaw, 0); dummy.scale.set(0.24, 0.25, 0.06); dummy.updateMatrix();
        const idx = i * 12 + k * 3 + mI;
        lampMesh.setMatrixAt(idx, dummy.matrix);
        lampMesh.setColorAt(idx, offCol[mI]);
      }
    });
  });
  lampMesh.instanceMatrix.needsUpdate = true; if (lampMesh.instanceColor) lampMesh.instanceColor.needsUpdate = true;
  b.flush(gSig);
  stats.signals = SIGS.length; stats.lamps = totalLamps;

  const CYCLE = 28, G_T = 11, Y_T = 13.5, HALF = 14;
  const axisState = (p, axis) => { const q = axis === 'ns' ? (p + CYCLE - HALF) % CYCLE : p; return q < G_T ? 2 : q < Y_T ? 1 : 0; };
  const sigCache = SIGS.map(() => ({ ew: -1, ns: -1 }));
  function refreshSignals(t) {
    let dirty = false;
    for (let i = 0; i < SIGS.length; i++) {
      const p = ((t + SIGS[i].offset) % CYCLE + CYCLE) % CYCLE;
      const ew = axisState(p, 'ew'), ns = axisState(p, 'ns'), cc = sigCache[i];
      if (ew === cc.ew && ns === cc.ns) continue;
      dirty = true;
      if (ew !== cc.ew) { cc.ew = ew; for (const k of [2, 3]) for (let mI = 0; mI < 3; mI++) { const idx = i * 12 + k * 3 + mI; lampMesh.setColorAt(idx, mI === ew ? onCols[mI] : offCol[mI]); } }
      if (ns !== cc.ns) { cc.ns = ns; for (const k of [0, 1]) for (let mI = 0; mI < 3; mI++) { const idx = i * 12 + k * 3 + mI; lampMesh.setColorAt(idx, mI === ns ? onCols[mI] : offCol[mI]); } }
    }
    if (dirty && lampMesh.instanceColor) lampMesh.instanceColor.needsUpdate = true;
    return dirty;
  }
  refreshSignals(0);

  /* AI 地面车流 */
  const net = m.roadNet, cars = [];
  const carCols = [0xd94f4f, 0x4f7fd9, 0xe8e8ea, 0x353a42, 0x2fa38a, 0xe0a63a, 0x8c5ad9];
  const carDark = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.7, metalness: 0.3 });
  const carGlass = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.15, metalness: 0.5 });
  const carHead = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  const carTail = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const gCars = new THREE.Group(); gCars.name = 'traffic_cars'; root.add(gCars);
  /* ───────────── v4.56 AI 车流外观 2.0：3 种车身（三厢轿车 / SUV / 两厢小车）× 7 色 ───────────── */
  const carRim = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.26, metalness: 0.92 });
  const carAmber = new THREE.MeshBasicMaterial({ color: 0xffb020 });
  const carPlate = new THREE.MeshStandardMaterial({ color: 0xe9eef3, roughness: 0.5, metalness: 0.1 });
  const carStyles = ['sedan', 'suv', 'hatch'];
  const CAR_DIMS = {
    sedan: { W: 1.82, L: 4.50, r: 0.33, hx: 0.79, wbF: 1.38, wbR: 1.38 },
    suv:   { W: 1.92, L: 4.60, r: 0.37, hx: 0.84, wbF: 1.42, wbR: 1.42 },
    hatch: { W: 1.70, L: 3.88, r: 0.30, hx: 0.74, wbF: 1.22, wbR: 1.18 },
  };
  function buildSedan(bb, M, D) {
    const { W, L, r, hx, wbF, wbR } = D, hW = W / 2;
    bb.box(M.dark, 0, 0.34, 0, W + 0.02, 0.14, 2.9);                               // 侧裙
    bb.box(M.body, 0, 0.63, 0, W, 0.46, L * 0.985);                               // 下车身
    bb.box(M.dark, 0, 0.875, 0, W + 0.012, 0.035, L * 0.80);                      // 腰线饰条
    bb.box(M.body, 0, 0.905, 1.52, W * 0.92, 0.10, 1.26, 0, -0.05);               // 引擎盖
    bb.box(M.body, 0, 0.905, -1.60, W * 0.90, 0.10, 0.86, 0, 0.045);              // 后备箱盖
    bb.box(M.glass, 0, 1.15, -0.16, W * 0.86, 0.46, 2.16);                        // 座舱玻璃
    bb.box(M.body, 0, 1.41, -0.28, W * 0.80, 0.075, 1.60);                        // 车顶
    for (const sx of [-1, 1]) {
      bb.box(M.body, sx * W * 0.42, 1.15, 0.86, 0.075, 0.56, 0.08, 0, 0.50);      // A 柱
      bb.box(M.body, sx * W * 0.42, 1.15, -1.14, 0.09, 0.52, 0.10, 0, -0.42);     // C 柱
      bb.box(M.dark, sx * (hW - 0.004), 1.13, -0.22, 0.05, 0.46, 0.09);           // B 柱
      bb.box(M.body, sx * (hW + 0.085), 1.045, 0.60, 0.17, 0.085, 0.12);          // 后视镜壳
      bb.box(M.glass, sx * (hW + 0.10), 1.045, 0.665, 0.13, 0.06, 0.02);          // 镜片
      bb.box(M.rim, sx * (hW + 0.008), 0.845, 0.12, 0.02, 0.03, 0.15);            // 门把手（前）
      bb.box(M.rim, sx * (hW + 0.008), 0.845, -0.76, 0.02, 0.03, 0.15);           // 门把手（后）
      bb.box(M.dark, sx * (hW + 0.002), 0.63, 0.36, 0.012, 0.44, 0.014);          // 门缝
      bb.box(M.dark, sx * (hW + 0.002), 0.63, -0.60, 0.012, 0.44, 0.014);
      for (const zz of [wbF, -wbR]) bb.box(M.dark, sx * (hW + 0.006), 0.46, zz, 0.065, 0.11, r * 2.52, 0, 0, 0);   // 轮眉
      bb.cyl(M.dark, sx * hx, r, wbF, r, 0.24, 0, 0, Math.PI / 2);                // 前轮胎
      bb.cyl(M.dark, sx * hx, r, -wbR, r, 0.24, 0, 0, Math.PI / 2);               // 后轮胎
      bb.cyl(M.rim, sx * (hx + 0.012), r, wbF, r * 0.60, 0.248, 0, 0, Math.PI / 2);
      bb.cyl(M.rim, sx * (hx + 0.012), r, -wbR, r * 0.60, 0.248, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.02), r, wbF, r * 0.20, 0.252, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.02), r, -wbR, r * 0.20, 0.252, 0, 0, Math.PI / 2);
      bb.box(M.head, sx * W * 0.32, 0.74, L / 2 - 0.01, W * 0.21, 0.10, 0.06);     // 大灯
      bb.box(M.head, sx * W * 0.32, 0.655, L / 2 - 0.005, W * 0.23, 0.028, 0.03);  // 日行灯
      bb.box((sx < 0 ? M.amberR : M.amberL), sx * W * 0.435, 0.53, L / 2 - 0.02, 0.10, 0.055, 0.04);      // 转向灯
      bb.box(M.tail, sx * W * 0.31, 0.82, -L / 2 + 0.005, W * 0.25, 0.10, 0.055);  // 尾灯
      bb.cyl(M.rim, sx * 0.42, 0.25, -L / 2 + 0.02, 0.045, 0.12, Math.PI / 2, 0, 0); // 排气
    }
    bb.box(M.glass, 0, 1.15, 0.80, W * 0.80, 0.42, 0.06, 0, 0.55);                // 前挡风斜面
    bb.box(M.glass, 0, 1.15, -1.20, W * 0.79, 0.40, 0.06, 0, -0.50);              // 后挡风斜面
    bb.box(M.dark, 0, 0.44, L / 2 - 0.03, W * 0.99, 0.30, 0.16);                  // 前保险杠
    bb.box(M.dark, 0, 0.44, -L / 2 + 0.03, W * 0.99, 0.28, 0.16);                 // 后保险杠
    bb.box(M.dark, 0, 0.67, L / 2 - 0.02, W * 0.46, 0.15, 0.06);                  // 进气格栅
    bb.box(M.rim, 0, 0.715, L / 2 + 0.005, W * 0.44, 0.028, 0.025);               // 格栅镀铬条
    bb.box(M.tail, 0, 0.82, -L / 2 + 0.008, W * 0.40, 0.032, 0.03);               // 贯穿尾灯
    bb.box(M.plate, 0, 0.50, L / 2 + 0.008, 0.44, 0.11, 0.02);                    // 前牌照
    bb.box(M.plate, 0, 0.62, -L / 2 - 0.008, 0.44, 0.11, 0.02);                   // 后牌照
    bb.box(M.body, 0, 1.465, -1.02, 0.05, 0.075, 0.17);                           // 鲨鱼鳍天线
    bb.box(M.body, 0, 1.43, -1.10, W * 0.74, 0.045, 0.16);                        // 尾翼
  }
  function buildSuv(bb, M, D) {
    const { W, L, r, hx, wbF, wbR } = D, hW = W / 2;
    bb.box(M.dark, 0, 0.42, 0, W + 0.03, 0.13, 3.3);                              // 侧裙
    bb.box(M.body, 0, 0.74, 0, W, 0.62, L * 0.985);                               // 车身
    bb.box(M.body, 0, 1.045, 1.50, W * 0.92, 0.12, 1.28, 0, -0.04);               // 引擎盖
    bb.box(M.glass, 0, 1.39, -0.42, W * 0.88, 0.50, 2.70);                        // 座舱玻璃
    bb.box(M.body, 0, 1.675, -0.48, W * 0.84, 0.095, 2.52);                       // 车顶
    bb.box(M.body, 0, 1.61, -1.70, W * 0.80, 0.055, 0.26);                        // 后扰流板
    for (const sx of [-1, 1]) {
      bb.box(M.body, sx * W * 0.42, 1.39, 0.88, 0.085, 0.60, 0.10, 0, 0.46);      // A 柱
      bb.box(M.body, sx * W * 0.43, 1.39, -1.42, 0.10, 0.55, 0.12, 0, -0.18);     // C 柱
      bb.box(M.body, sx * W * 0.435, 1.39, -1.76, 0.10, 0.55, 0.10);              // D 柱
      bb.box(M.dark, sx * (hW - 0.004), 1.37, -0.26, 0.05, 0.50, 0.10);           // B 柱
      bb.box(M.dark, sx * (hW - 0.004), 1.37, -1.02, 0.05, 0.50, 0.08);           // 中柱
      bb.box(M.rim, sx * W * 0.36, 1.775, -0.48, 0.06, 0.06, 2.30);               // 车顶行李架
      bb.box(M.dark, sx * (hW + 0.06), 0.375, 0, 0.13, 0.05, 2.45);               // 侧踏板
      bb.box(M.body, sx * (hW + 0.095), 1.24, 0.66, 0.19, 0.10, 0.13);            // 后视镜
      bb.box(M.glass, sx * (hW + 0.115), 1.24, 0.73, 0.14, 0.07, 0.02);
      bb.box(M.rim, sx * (hW + 0.008), 1.00, 0.14, 0.02, 0.035, 0.16);            // 门把手
      bb.box(M.rim, sx * (hW + 0.008), 1.00, -0.74, 0.02, 0.035, 0.16);
      bb.box(M.dark, sx * (hW + 0.002), 0.76, 0.40, 0.012, 0.56, 0.016);          // 门缝
      bb.box(M.dark, sx * (hW + 0.002), 0.76, -0.50, 0.012, 0.56, 0.016);
      bb.box(M.dark, sx * (hW + 0.002), 0.76, -1.32, 0.012, 0.56, 0.016);
      for (const zz of [wbF, -wbR]) bb.box(M.dark, sx * (hW + 0.006), 0.52, zz, 0.075, 0.13, r * 2.46);
      bb.cyl(M.dark, sx * hx, r, wbF, r, 0.28, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * hx, r, -wbR, r, 0.28, 0, 0, Math.PI / 2);
      bb.cyl(M.rim, sx * (hx + 0.014), r, wbF, r * 0.58, 0.288, 0, 0, Math.PI / 2);
      bb.cyl(M.rim, sx * (hx + 0.014), r, -wbR, r * 0.58, 0.288, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.022), r, wbF, r * 0.20, 0.292, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.022), r, -wbR, r * 0.20, 0.292, 0, 0, Math.PI / 2);
      bb.box(M.head, sx * W * 0.32, 0.86, L / 2 - 0.01, W * 0.22, 0.12, 0.06);
      bb.box(M.head, sx * W * 0.32, 0.765, L / 2 - 0.005, W * 0.24, 0.03, 0.03);
      bb.box((sx < 0 ? M.amberR : M.amberL), sx * W * 0.44, 0.66, L / 2 - 0.02, 0.11, 0.06, 0.04);
      bb.box(M.tail, sx * W * 0.34, 0.98, -L / 2 + 0.005, W * 0.22, 0.13, 0.06);
      bb.cyl(M.rim, sx * 0.46, 0.28, -L / 2 + 0.02, 0.05, 0.12, Math.PI / 2, 0, 0);
    }
    bb.box(M.glass, 0, 1.39, 0.80, W * 0.82, 0.50, 0.06, 0, 0.50);                // 前挡风
    bb.box(M.glass, 0, 1.40, -1.74, W * 0.80, 0.46, 0.06, 0, -0.16);              // 后窗
    bb.box(M.dark, 0, 0.50, L / 2 - 0.03, W * 0.99, 0.36, 0.17);                  // 前保险杠
    bb.box(M.rim, 0, 0.32, L / 2 - 0.02, W * 0.62, 0.08, 0.10);                   // 前银色护板
    bb.box(M.dark, 0, 0.50, -L / 2 + 0.03, W * 0.99, 0.34, 0.17);                 // 后保险杠
    bb.box(M.rim, 0, 0.33, -L / 2 + 0.02, W * 0.60, 0.08, 0.10);                  // 后护板
    bb.box(M.dark, 0, 0.86, L / 2 - 0.02, W * 0.50, 0.20, 0.07);                  // 进气格栅
    for (const yy of [-0.06, 0, 0.06]) bb.box(M.rim, 0, 0.86 + yy, L / 2 + 0.008, W * 0.46, 0.025, 0.025);  // 格栅镀铬条
    bb.box(M.plate, 0, 0.56, L / 2 + 0.012, 0.44, 0.11, 0.02);
    bb.box(M.plate, 0, 0.66, -L / 2 - 0.012, 0.44, 0.11, 0.02);
    bb.box(M.dark, 0, 1.76, -1.42, 0.05, 0.08, 0.18);                             // 天线
  }
  function buildHatch(bb, M, D) {
    const { W, L, r, hx, wbF, wbR } = D, hW = W / 2;
    bb.box(M.dark, 0, 0.32, 0, W + 0.02, 0.13, 2.5);
    bb.box(M.body, 0, 0.61, 0, W, 0.44, L * 0.985);
    bb.box(M.dark, 0, 0.845, 0, W + 0.012, 0.032, L * 0.80);
    bb.box(M.body, 0, 0.87, 1.24, W * 0.92, 0.10, 1.05, 0, -0.06);                // 短引擎盖
    bb.box(M.glass, 0, 1.15, -0.22, W * 0.86, 0.46, 2.10);
    bb.box(M.body, 0, 1.405, -0.42, W * 0.81, 0.075, 1.86);                       // 车顶（延伸到尾门）
    bb.box(M.body, 0, 1.425, -1.34, W * 0.78, 0.05, 0.20);                        // 尾门小扰流
    for (const sx of [-1, 1]) {
      bb.box(M.body, sx * W * 0.42, 1.15, 0.66, 0.075, 0.56, 0.09, 0, 0.58);      // A 柱
      bb.box(M.body, sx * W * 0.42, 1.15, -1.30, 0.095, 0.55, 0.12, 0, -0.22);    // C 柱
      bb.box(M.dark, sx * (hW - 0.004), 1.13, -0.24, 0.05, 0.46, 0.09);
      bb.box(M.body, sx * (hW + 0.08), 1.04, 0.48, 0.16, 0.08, 0.11);
      bb.box(M.glass, sx * (hW + 0.095), 1.04, 0.535, 0.12, 0.055, 0.02);
      bb.box(M.rim, sx * (hW + 0.008), 0.835, 0.02, 0.02, 0.03, 0.14);
      bb.box(M.dark, sx * (hW + 0.002), 0.61, 0.28, 0.012, 0.42, 0.014);
      bb.box(M.dark, sx * (hW + 0.002), 0.61, -0.66, 0.012, 0.42, 0.014);
      for (const zz of [wbF, -wbR]) bb.box(M.dark, sx * (hW + 0.006), 0.43, zz, 0.065, 0.10, r * 2.52);
      bb.cyl(M.dark, sx * hx, r, wbF, r, 0.22, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * hx, r, -wbR, r, 0.22, 0, 0, Math.PI / 2);
      bb.cyl(M.rim, sx * (hx + 0.012), r, wbF, r * 0.62, 0.228, 0, 0, Math.PI / 2);
      bb.cyl(M.rim, sx * (hx + 0.012), r, -wbR, r * 0.62, 0.228, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.02), r, wbF, r * 0.20, 0.232, 0, 0, Math.PI / 2);
      bb.cyl(M.dark, sx * (hx + 0.02), r, -wbR, r * 0.20, 0.232, 0, 0, Math.PI / 2);
      bb.box(M.head, sx * W * 0.33, 0.72, L / 2 - 0.01, W * 0.22, 0.10, 0.06);
      bb.box(M.head, sx * W * 0.33, 0.635, L / 2 - 0.005, W * 0.24, 0.028, 0.03);
      bb.box((sx < 0 ? M.amberR : M.amberL), sx * W * 0.44, 0.52, L / 2 - 0.02, 0.10, 0.055, 0.04);
      bb.box(M.tail, sx * W * 0.34, 0.80, -L / 2 + 0.005, W * 0.20, 0.14, 0.055);
      bb.cyl(M.rim, sx * 0.40, 0.24, -L / 2 + 0.02, 0.042, 0.11, Math.PI / 2, 0, 0);
    }
    bb.box(M.glass, 0, 1.15, 0.60, W * 0.80, 0.44, 0.06, 0, 0.60);                // 前挡风
    bb.box(M.glass, 0, 1.15, -1.33, W * 0.79, 0.44, 0.06, 0, -0.22);              // 尾门玻璃
    bb.box(M.dark, 0, 0.42, L / 2 - 0.03, W * 0.99, 0.28, 0.15);
    bb.box(M.dark, 0, 0.42, -L / 2 + 0.03, W * 0.99, 0.26, 0.15);
    bb.box(M.dark, 0, 0.65, L / 2 - 0.02, W * 0.46, 0.15, 0.06);
    bb.box(M.rim, 0, 0.695, L / 2 + 0.005, W * 0.44, 0.028, 0.025);
    bb.box(M.tail, 0, 0.80, -L / 2 + 0.008, W * 0.40, 0.032, 0.03);
    bb.box(M.plate, 0, 0.50, L / 2 + 0.008, 0.42, 0.10, 0.02);
    bb.box(M.plate, 0, 0.58, -L / 2 - 0.008, 0.42, 0.10, 0.02);
  }
  function makeCarMesh(col, style) {
    const g = new THREE.Group(), bb = new Batch();
    const bodyM = new THREE.MeshStandardMaterial({ color: col, roughness: 0.34, metalness: 0.62 });
    /* v4.60：每辆车独立尾灯 / 左右转向灯材质（可单独切换亮度，不再全车流共用） */
    const amberL = carAmber.clone(), amberR = carAmber.clone(), tailM = carTail.clone();
    amberL.color.setRGB(0.16, 0.10, 0.03); amberR.color.setRGB(0.16, 0.10, 0.03); tailM.color.setRGB(0.42, 0.045, 0.035);
    const M = { body: bodyM, dark: carDark, glass: carGlass, head: carHead, tail: tailM, rim: carRim, amber: carAmber, amberL, amberR, plate: carPlate };
    const D = CAR_DIMS[style] || CAR_DIMS.sedan;
    if (style === 'suv') buildSuv(bb, M, D); else if (style === 'hatch') buildHatch(bb, M, D); else buildSedan(bb, M, D);
    bb.flush(g);
    g.userData.carStyle = style || 'sedan';
    g.userData.mats = { tail: tailM, amberL, amberR };
    return g;
  }
  /* ═══════════════════ v4.60 NPC 车流驾驶 2.0 ═══════════════════
     信号灯停止线 → 红灯必停（不再出现停进 5.8m 内直接闯灯）；黄灯能停则停；
     路口通行权（同轴并行 / 异轴互斥 / 出口阻塞不进路口）；自适应跟车（2s 车距）；
     礼让行人（玩家 + NPC 路人 + 远程玩家 + 玩家载具）；持续被挡鸣笛；
     刹车灯 / 左右转向灯 / 车身俯仰侧倾；按道路限速（内城 31 / 环路 49 / 高速 75 km/h）；
     卡死 6s 自动重新投放。 */
  const STOP = 8.2;                 // 停止线：路口中心外 8.2m（车头不探入 10m 路口盒）
  const CAR_LEN = 4.8;
  const lockAxis = []; for (let i = 0; i < SIGS.length; i++) lockAxis.push({ axis: null, n: 0 });
  const segLimit = (na, nb) => {
    const m = Math.max(Math.abs(na.x), Math.abs(na.z), Math.abs(nb.x), Math.abs(nb.z));
    if (m >= 180) return 21.0;      // 外环高速 ~75 km/h
    if (m >= 104) return 13.6;      // 环城路 ~49 km/h
    return 8.6;                     // 内城街道 ~31 km/h
  };
  const stopVFor = (d) => (d <= 0.05 ? 0 : Math.sqrt(5.2 * Math.max(0, d)));
  function releaseLock(c) {
    if (c.hold < 0) return;
    const lk = lockAxis[c.hold];
    if (lk) { lk.n = Math.max(0, lk.n - 1); if (lk.n === 0) lk.axis = null; }
    c.hold = -1; c.holdNode = -1;
  }
  function pickNext(prev, cur) {
    const adj = net.adj[cur]; if (!adj || !adj.length) return prev;
    const cands = adj.filter(n => n !== prev); const arr = cands.length ? cands : adj;
    return arr[(Math.random() * arr.length) | 0];
  }
  function placeCar(car, kind) {
    const NN = net.nodes.length;
    for (let tr = 0; tr < 160; tr++) {
      const ai = (Math.random() * NN) | 0, na0 = net.nodes[ai], adj = net.adj[ai];
      if (!adj || !adj.length) continue;
      const bi = adj[(Math.random() * adj.length) | 0], nb0 = net.nodes[bi];
      const ring = Math.max(Math.abs(na0.x), Math.abs(na0.z), Math.abs(nb0.x), Math.abs(nb0.z));
      if (kind === 'city' && ring > 80) continue;
      if (kind === 'mid' && (ring < 80 || ring > 180)) continue;
      if (kind === 'hi' && ring < 120) continue;
      const u = 0.2 + Math.random() * 0.62;
      if (cars.some(o => o !== car && ((o.a === ai && o.b === bi) || (o.a === bi && o.b === ai)) && Math.abs(o.u - u) < 0.36)) continue;
      const dx = nb0.x - na0.x, dz = nb0.z - na0.z, L = Math.hypot(dx, dz) || 1;
      car.a = ai; car.b = bi; car.cand = pickNext(ai, bi); car.u = u; car.speed = 0; car.limit = segLimit(na0, nb0);
      car.vmax = car.limit * (0.88 + car.skill * 0.2);
      car.x = na0.x + dx * u + (-dz / L) * car.r; car.z = na0.z + dz * u + (dx / L) * car.r; car.yaw = Math.atan2(dx, dz);
      car._pitch = 0; car._roll = 0; car._brake = 0; car._bl = 0; car.waitT = 0; car.blockT = 0;
      car.grp.position.set(car.x, 0.03, car.z); car.grp.rotation.set(0, car.yaw, 0);
      return true;
    }
    return false;
  }
  function initCars(n) {
    if (!net || !net.nodes || net.nodes.length < 2) return;
    for (let i = 0; i < n; i++) {
      const style = carStyles[(i * 2 + ((i / 4) | 0)) % carStyles.length];
      const grp = makeCarMesh(carCols[i % carCols.length], style); grp.rotation.order = 'YXZ'; gCars.add(grp);
      const car = { a: 0, b: 1, cand: 0, u: 0, speed: 0, r: 1.9, grp, style, skill: Math.random(), limit: 8.6, vmax: 8.6,
        x: 0, z: 0, yaw: 0, _brake: 0, _pitch: 0, _roll: 0, blockT: 0, hornCd: 0, waitT: 0, hold: -1, holdNode: -1, holdT: 0, _bl: 0 };
      const kind = i < Math.round(n * 0.58) ? 'city' : i < Math.round(n * 0.82) ? 'mid' : 'hi';
      if (!placeCar(car, kind)) placeCar(car, '');
      cars.push(car);
    }
    stats.aiCars = cars.length; stats.carStyles = carStyles; stats.carModels = cars.map(c => c.style || 'sedan');
  }
  initCars(26);
  stats.aiRespawns = 0; stats.aiHonks = 0;

  /* 行人 / 载具位置提供器（main.js 注入：NPC 路人 + 远程玩家 + 玩家载具） */
  const peds = [];
  let pedProvider = null, apiOnHonk = null;
  function refillPeds(ppos) {
    peds.length = 0;
    if (ppos) peds.push({ x: ppos.x, z: ppos.z, r: 1.35 });
    if (pedProvider) {
      try {
        const arr = pedProvider();
        if (arr) for (let i = 0; i < arr.length; i++) { const q = arr[i]; if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) peds.push({ x: q.x, z: q.z, r: q.r || 1.2 }); }
      } catch (e) { /* 单个提供器异常不影响车流 */ }
    }
  }
  let lastSec = -1;
  function updateCars(dt, t, ppos) {
    dt = Math.min(dt, 0.05);
    refillPeds(ppos);
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci];
      let na = net.nodes[c.a], nb = net.nodes[c.b];
      let dx = nb.x - na.x, dz = nb.z - na.z, L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      let rx = -dz, rz = dx;                                    // 右侧车道方向
      const distEnd = (1 - c.u) * L;
      let target = c.vmax, atRed = false, atLock = false, carBlock = false, pedBlock = false;
      const si = sigIndex.get(Math.round(nb.x) + ',' + Math.round(nb.z));
      const dStop = distEnd - STOP;

      /* ① 释放已通过的路口通行权 */
      if (c.hold >= 0) {
        /* holdNode 才是路口节点 id（hold 是信号灯下标，两者含义不同） */
        if (c.holdNode >= 0 && c.a === c.holdNode) {
          const jn = net.nodes[c.holdNode];
          if (c.u > 0.36 || Math.hypot(c.x - jn.x, c.z - jn.z) > 11) releaseLock(c);
        } else if (si !== c.hold && c.b !== c.holdNode) releaseLock(c);
      }
      /* ② 前方信号灯 + 路口通行权 */
      if (si != null && c.hold < 0 && dStop > -0.5) {
        const axis = Math.abs(dx) > Math.abs(dz) ? 'ew' : 'ns';
        const p = ((t + SIGS[si].offset) % CYCLE + CYCLE) % CYCLE;
        const q = axis === 'ns' ? (p + CYCLE - HALF) % CYCLE : p;
        const stt = q < G_T ? 2 : q < Y_T ? 1 : 0;
        let mustStop = false;
        if (stt === 0) mustStop = true;
        else if (stt === 1) mustStop = dStop > 0.2 && (c.speed * c.speed) / 6.8 + 1.2 < dStop;
        const stopV = dStop <= 0.05 ? 0 : Math.sqrt(5.2 * Math.max(0, dStop));
        if (mustStop) { atRed = true; target = Math.min(target, stopV); }
        else {
          const reqD = 4.5 + c.speed * 0.7;                 // 接近停止线的申请窗口（随车速）
          if (dStop < reqD) {
            const lk = lockAxis[si];
            const free = lk.n <= 0;   // v4.60：路口盒同一时刻只放行一辆（含转弯车），彻底杜绝路口内互穿
            const exitClear = !cars.some(o => o !== c && o.a === c.b && o.u < 0.40);   // 出口被堵不进路口
            if (free && exitClear) { lk.axis = axis; lk.n++; c.hold = si; c.holdNode = c.b; c.holdT = 0; }
            else { atLock = true; target = Math.min(target, stopV); }
          }
        }
      } else if (si != null && c.hold === si) {
        /* 已持有通行权：出口堵塞时在停止线前等；超时 4s 释放，避免横向车流被饿死 */
        c.holdT = (c.holdT || 0) + dt;
        const exitClear = !cars.some(o => o !== c && o.a === c.b && o.u < 0.40);
        if (!exitClear && dStop > 0.1 && c.a !== c.holdNode) {
          atLock = true; target = Math.min(target, stopVFor(dStop));
          if (c.holdT > 4) releaseLock(c);
        }
      }
      /* ③ 自适应跟车（同向同路段前车；约 2s 安全车距） */
      for (let oi = 0; oi < cars.length; oi++) {
        const o = cars[oi]; if (o === c || o.a !== c.a || o.b !== c.b || o.u <= c.u) continue;
        const gap = (o.u - c.u) * L - CAR_LEN - 0.8;
        if (gap < 28) {
          const need = 1.6 + c.speed * 1.35;
          if (gap < need + 5.5) { const vt = Math.max(0, o.speed + (gap - need) * 1.15); if (vt < target) { target = vt; if (gap < need) carBlock = true; } }
        }
      }
      /* ④ 礼让行人：玩家 / NPC 路人 / 远程玩家 / 玩家载具（在车头前方本车道内 → 刹停） */
      for (let pi = 0; pi < peds.length; pi++) {
        const pd = peds[pi];
        const ex = pd.x - c.x, ez = pd.z - c.z, fwd = ex * dx + ez * dz, lat = ex * rx + ez * rz;
        const reach = 3.2 + c.speed * 1.9 + pd.r;
        if (fwd > 0.3 && fwd < reach && lat > -pd.r && lat < c.r + 1.9) {
          const vt = Math.max(0, (fwd - 3.4 - pd.r * 0.4) * 1.0);
          if (vt < target) { target = vt; if (fwd < 6.8 + pd.r) pedBlock = true; }
        }
      }
      /* ⑤ 纵向运动：油门 3.0（高速 4.2）/ 刹车 8.0 */
      const dv = target - c.speed;
      const acc = dv > 0 ? (c.limit > 15 ? 4.2 : 3.0) : 8.0;
      c.speed = Math.min(c.vmax, Math.max(0, c.speed + Math.max(-acc * dt, Math.min(acc * dt, dv))));
      c.u += c.speed * dt / L;

      /* ⑥ 被行人挡住持续鸣笛（1.5s 起，冷却 5.5s）*/
      if (c.hornCd > 0) c.hornCd -= dt;
      if (pedBlock && c.speed < 0.25) c.blockT += dt; else c.blockT = Math.max(0, c.blockT - dt * 2);
      if (c.blockT > 1.5 && c.hornCd <= 0) {
        c.hornCd = 5.5; c.blockT = 0.5; stats.aiHonks = (stats.aiHonks || 0) + 1;
        if (apiOnHonk) { try { apiOnHonk({ x: c.x, z: c.z, i: ci, speed: c.speed }); } catch (e) { /* 忽略回调异常 */ } }
      }
      /* ⑦ 卡死恢复：非红灯 / 非等通行权 / 非排队 / 非让行，静止 6s → 重新投放 */
      if (c.speed < 0.12 && !atRed && !atLock && !carBlock && !pedBlock) c.waitT += dt; else c.waitT = 0;
      if (c.waitT > 6) { c.waitT = 0; releaseLock(c); c.speed = 0; stats.aiRespawns = (stats.aiRespawns || 0) + 1; if (placeCar(c, '')) continue; }

      /* ⑧ 到达路口 → 选择出口路段（转向灯依据） */
      if (c.u >= 1) {
        const nxt = c.cand && c.cand !== c.a ? c.cand : pickNext(c.a, c.b);
        c.a = c.b; c.b = nxt; c.cand = pickNext(c.a, c.b); c.u -= 1; if (c.u < 0) c.u = 0;
        na = net.nodes[c.a]; nb = net.nodes[c.b]; dx = nb.x - na.x; dz = nb.z - na.z; L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        rx = -dz; rz = dx;
        c.limit = segLimit(na, nb); c.vmax = c.limit * (0.88 + c.skill * 0.2);
      }
      /* ⑨ 位置朝向（投放/复位位置跳变不插值） */
      const tx = na.x + dx * (c.u * L) + rx * c.r, tz = na.z + dz * (c.u * L) + rz * c.r;
      if (Math.abs(tx - c.x) > 25 || Math.abs(tz - c.z) > 25) { c.x = tx; c.z = tz; }
      else { const k = 1 - Math.exp(-dt * 9); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; }
      const yawT = Math.atan2(dx, dz); let dyaw = yawT - c.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      c.yaw += dyaw * Math.min(1, dt * 5.2);
      /* ⑩ 车身姿态：加速抬头 / 刹车点头 / 转弯外倾 */
      const pk = Math.min(1, dt * 6);
      c._pitch += ((dv < -0.25 ? 0.030 : dv > 0.25 ? -0.018 : 0) * Math.min(1, Math.abs(dv) / 3) - c._pitch) * pk;
      c._roll += (Math.max(-1, Math.min(1, dyaw * c.speed * 0.10)) - c._roll) * Math.min(1, dt * 5);
      c.grp.position.set(c.x, 0.03, c.z);
      c.grp.rotation.set(c._pitch, c.yaw, c._roll);

      /* ⑪ 灯光：刹车灯（减速 / 停车时高亮）；转向灯（距路口 15m 内按方向闪烁） */
      const braking = (dv < -0.25 || (c.speed < 0.08 && target < 0.2)) ? 1 : 0;
      if (braking !== c._brake) {
        c._brake = braking; const m = c.grp.userData.mats;
        if (m && m.tail) m.tail.color.setRGB(braking ? 1.0 : 0.42, braking ? 0.12 : 0.045, braking ? 0.06 : 0.035);
      }
      let turn = 0;
      if (c.cand && c.cand !== c.a && c.cand !== c.b) {
        const nc = net.nodes[c.cand], ndx = nc.x - nb.x, ndz = nc.z - nb.z;
        const cross = dx * ndz - dz * ndx;                       // >0 右转 / <0 左转
        if (cross > 0.25) turn = 1; else if (cross < -0.25) turn = -1;
      }
      const wantBlink = turn !== 0 && distEnd < 15 + c.speed * 1.2 && c.speed > 0.25;
      const bl = wantBlink && ((t * 2.4) % 1) < 0.5 ? turn : 0;
      if (bl !== c._bl) {
        c._bl = bl; const m = c.grp.userData.mats;
        if (m) {
          m.amberL.color.setRGB(bl === -1 ? 1.0 : 0.16, bl === -1 ? 0.62 : 0.10, bl === -1 ? 0.06 : 0.03);
          m.amberR.color.setRGB(bl === 1 ? 1.0 : 0.16, bl === 1 ? 0.62 : 0.10, bl === 1 ? 0.06 : 0.03);
        }
      }
    }
  }
  function signalStateAt(x, z, t) {
    const i = sigIndex.get(Math.round(x) + ',' + Math.round(z)); if (i == null) return null;
    const p = ((t + SIGS[i].offset) % CYCLE + CYCLE) % CYCLE;
    const nm = (s) => (s === 2 ? 'G' : s === 1 ? 'Y' : 'R');
    return { ew: nm(axisState(p, 'ew')), ns: nm(axisState(p, 'ns')), offset: SIGS[i].offset };
  }
  /* v4.60：信号灯读秒（当前相位剩余秒数，给 HUD 驾驶提示用） */
  function signalInfoAt(x, z, t) {
    const i = sigIndex.get(Math.round(x) + ',' + Math.round(z)); if (i == null) return null;
    const p = ((t + SIGS[i].offset) % CYCLE + CYCLE) % CYCLE, qn = (p + CYCLE - HALF) % CYCLE;
    const st = (q) => (q < G_T ? 'G' : q < Y_T ? 'Y' : 'R');
    const rem = (q) => Math.max(0.1, q < G_T ? G_T - q : q < Y_T ? Y_T - q : CYCLE - q);
    return { ew: st(p), ns: st(qn), ewRem: rem(p), nsRem: rem(qn) };
  }
  function update(dt, t, ppos) {
    const sec = Math.floor(t * 4);
    if (sec !== lastSec) { lastSec = sec; refreshSignals(t); }
    updateCars(dt, t, ppos);
  }
  return { update, signalStateAt, signalInfoAt, setPedProvider: (fn) => { pedProvider = fn; }, onHonk: (fn) => { apiOnHonk = fn; }, SIGS, cars, lampMesh, stats: { signals: SIGS.length, lamps: totalLamps, cars: cars.length } };

}

/* ───────────────────────── 入口 ───────────────────────── */
export function buildSkybridges(m) {
  const root = m.group || m.scene || m.threeScene;
  const M = makeMats();
  const stats = { bridges: 0, kinds: [], colliders: 0, ramps: 0, stairs: 0, rampBridges: 0, loot: 0, npc: 0, walkPaths: 0, signals: 0, lamps: 0, aiCars: 0 };
  const c0 = m.colliders.length, l0 = m.lootSpots.length, n0 = m.npcSpots.length, w0 = m.walkPaths.length;
  const list = [];
  for (const def of BRIDGES) { const info = buildBridge(m, root, M, def, stats); list.push(info); stats.kinds.push(info.kind); }
  stats.bridges = list.length;
  stats.colliders = m.colliders.length - c0; stats.loot = m.lootSpots.length - l0; stats.npc = m.npcSpots.length - n0; stats.walkPaths = m.walkPaths.length - w0;
  const traffic = buildTraffic(m, root, M, stats);
  const api = {
    info: SKYBRIDGE_INFO, bridges: list, stats, traffic,
    update: traffic.update, signalStateAt: traffic.signalStateAt, signalInfoAt: traffic.signalInfoAt, setPedProvider: traffic.setPedProvider, onHonk: traffic.onHonk, signals: traffic.SIGS, cars: traffic.cars, lampMesh: traffic.lampMesh,
  };
  m.skybridge = api;
  m.traffic = api;
  return api;
}
