// CS3D v4.57 · 全城房间陈设 2.0（ROOM DRESSING 2.0）
//   在 v4.39（塔楼 15 种房间模板）/ v4.53（滨海总医院 12 区）/ v4.54（滨海市政大楼 12 区）之后，
//   对全城每一间登记在册的房间（m.towerRooms / m.municipalRooms / m.hospitalRooms）做「二次陈设」：
//   ① 沿四面实墙扫描空闲墙段（自动识别门洞 / 开口 / 已有家具），避开已有碰撞盒 / 搜刮点 / NPC 站位 / 门洞
//   ② 每间房按房型主题（客房 / 办公 / 会议 / 机房 / 医疗 / 药房 / 化验 / 档案 / 仓库 / 休息 / 厨房 / 影院 / 街机 / 金库 …）
//      摆放 3–6 件「功能件」：饮水机 / 咖啡茶水柜 / 打印复印机 / 碎纸机 / 白板 / 书架 / 储物柜 / 保险柜 / 药品推车 / 输液架 /
//      轮椅 / 氧气瓶 / 医疗废物桶 / 屏风 / 机房机柜 / UPS / 工具车 / 纸箱堆 / 货架 / 托盘货架 / 卧推/哑铃架 / 零食柜 / 行李架 /
//      落地灯 / 沙发 / 长凳 / 衣帽架 / 伞架 / 落地扇 / 冰箱 / 微波炉柜 / 实验台 / 排队柱 …（40 余种程序化模型）
//   ③ 每间房至少 +1 个「可搜刮功能容器」（filecab 文件柜 / medcab 药柜 / toolbox 工具箱 / safe 保险箱 / trash 垃圾桶），
//      沿用 items.js 的容器系统（m.lootSpots），id 前缀 rd_，region 按建筑（gov / hosp / cbd）
//   ④ 每间房 + 1 块地毯（空闲时）+ 1 只挂钟；按材质合批（每材质 1 个 Mesh），碰撞盒 noRapier=true（同 towers 家具约定）
//   由 map.js 构造函数在 cityscape 之后、_clearHoleObstacles 之前调用 buildRoomDress(this)。
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const ROOMDRESS_INFO = { name: '全城房间陈设 2.0', version: '4.57' };

/* ═══════════════════════ 材质调色板（按 key 合批） ═══════════════════════ */
const PAL = {
  white:    { c: 0xf2f4f6, r: 0.55, m: 0.03 },
  offwhite: { c: 0xe6e2d6, r: 0.82, m: 0.02 },
  cream:    { c: 0xeee8da, r: 0.84, m: 0.02 },
  grey:     { c: 0x9aa3ad, r: 0.5, m: 0.35 },
  dgrey:    { c: 0x3a4048, r: 0.55, m: 0.4 },
  black:    { c: 0x14171b, r: 0.6, m: 0.2 },
  steel:    { c: 0xb4bdc7, r: 0.32, m: 0.85 },
  chrome:   { c: 0xd5dbe2, r: 0.15, m: 0.95 },
  wood:     { c: 0xb0885c, r: 0.72, m: 0.04 },
  dwood:    { c: 0x5a4330, r: 0.78, m: 0.04 },
  lwood:    { c: 0xd8b98a, r: 0.7, m: 0.04 },
  card:     { c: 0xb98f5e, r: 0.92, m: 0.0 },
  paper:    { c: 0xf3f1e8, r: 0.92, m: 0.0 },
  leaf:     { c: 0x3f8f4a, r: 0.85, m: 0.0 },
  leaf2:    { c: 0x2f6f3a, r: 0.86, m: 0.0 },
  pot:      { c: 0xa9573a, r: 0.88, m: 0.02 },
  soil:     { c: 0x3a2c20, r: 0.98, m: 0.0 },
  water:    { c: 0x5fc4e8, r: 0.2, m: 0.1 },
  blue:     { c: 0x2f6fb0, r: 0.6, m: 0.05 },
  lblue:    { c: 0x7fb8e0, r: 0.55, m: 0.05 },
  red:      { c: 0xc23a2e, r: 0.55, m: 0.05 },
  fire:     { c: 0xd83a2a, r: 0.42, m: 0.18 },
  yel:      { c: 0xe0b23a, r: 0.6, m: 0.05 },
  org:      { c: 0xe07a2a, r: 0.6, m: 0.05 },
  green:    { c: 0x2f8f5a, r: 0.6, m: 0.05 },
  teal:     { c: 0x2f8a8a, r: 0.55, m: 0.1 },
  purple:   { c: 0x7a5aa0, r: 0.6, m: 0.05 },
  fabBlue:  { c: 0x3b5a7a, r: 0.92, m: 0.0 },
  fabGrey:  { c: 0x707a86, r: 0.92, m: 0.0 },
  fabRed:   { c: 0x8a3d3d, r: 0.92, m: 0.0 },
  fabGreen: { c: 0x3f6a5a, r: 0.92, m: 0.0 },
  fabCream: { c: 0xd9cdb4, r: 0.92, m: 0.0 },
  coffee:   { c: 0x3a2418, r: 0.35, m: 0.2 },
  shade:    { c: 0xe8dcc0, r: 0.9, m: 0.0 },
  glass:    { c: 0xbfe4ee, r: 0.1, m: 0.1, tr: true, o: 0.32 },
  mirror:   { c: 0xcfd8e0, r: 0.08, m: 0.9 },
  bio:      { c: 0xe6c22e, r: 0.55, m: 0.04 },
  rugA:     { c: 0x6a4a3a, r: 0.96, m: 0.0 },
  rugB:     { c: 0x3a4a5e, r: 0.96, m: 0.0 },
  rugC:     { c: 0x5a6a4a, r: 0.96, m: 0.0 },
  rugD:     { c: 0x7a3a3a, r: 0.96, m: 0.0 },
  rugRim:   { c: 0xd8c9a0, r: 0.95, m: 0.0 },
  screen:   { basic: 0x6fd8ff },
  screenG:  { basic: 0x5dff9a },
  screenA:  { basic: 0xffc04a },
  ledG:     { basic: 0x52ff8a },
  ledR:     { basic: 0xff5460 },
  ledA:     { basic: 0xffc04a },
  ledC:     { basic: 0x64e8ff },
  lampW:    { basic: 0xfff2cf },
  crossR:   { basic: 0xe23a2e },
};

const _mats = new Map();
function matOf(key) {
  if (_mats.has(key)) return _mats.get(key);
  const p = PAL[key] || PAL.white;
  let mat;
  if (p.basic != null) mat = new THREE.MeshBasicMaterial({ color: p.basic });
  else {
    const opt = { color: p.c, roughness: p.r == null ? 0.8 : p.r, metalness: p.m || 0 };
    if (p.tr) { opt.transparent = true; opt.opacity = p.o == null ? 0.5 : p.o; opt.depthWrite = false; }
    mat = new THREE.MeshStandardMaterial(opt);
  }
  mat.name = 'rd_' + key;
  _mats.set(key, mat);
  return mat;
}

/* ═══════════════════════ 合批构建器 ═══════════════════════ */
class Builder {
  constructor() { this.b = new Map(); this.n = 0; }
  add(key, g) { let a = this.b.get(key); if (!a) { a = []; this.b.set(key, a); } a.push(g); this.n++; }
  flush(m) {
    let meshes = 0, tris = 0;
    for (const [key, list] of this.b) {
      if (!list.length) continue;
      let geo = null;
      try { geo = BufferGeometryUtils.mergeGeometries(list, false); } catch (e) { geo = null; }
      if (!geo) {
        for (const g of list) { const me = new THREE.Mesh(g, matOf(key)); me.castShadow = true; me.receiveShadow = true; m.group.add(me); meshes++; }
        continue;
      }
      const tr = (PAL[key] || {}).tr;
      const mesh = new THREE.Mesh(geo, matOf(key));
      mesh.castShadow = !tr; mesh.receiveShadow = !tr;
      mesh.name = 'roomdress_' + key; mesh.matrixAutoUpdate = false;
      m.group.add(mesh); meshes++;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
    this.b.clear();
    return { meshes, tris: Math.round(tris) };
  }
}

/* 单件家具局部坐标系构建器：原点=地面中心，正面朝 -z，背面 +z 靠墙 */
class IB {
  constructor() { this.l = []; }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.l.push([key, g]);
  }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, rz = 0, ry = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 10);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.l.push([key, g]);
  }
  sph(key, r, x, y, z, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, 10, 8); g.scale(sx, sy, sz); g.translate(x, y, z); this.l.push([key, g]);
  }
  tor(key, R, tube, x, y, z, rx = 0, ry = 0, rz = 0, ts = 6, rs = 16) {
    const g = new THREE.TorusGeometry(R, tube, ts, rs);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z); this.l.push([key, g]);
  }
  commit(B, wx, wy, wz, ry) {
    for (const [k, g] of this.l) {
      if (ry) g.rotateY(ry);
      g.translate(wx, wy, wz);
      B.add(k, g);
    }
    this.l.length = 0;
  }
}

/* ═══════════════════════ 功能件模型库（40+ 种） ═══════════════════════ */
const ITEMS = {};
const DEF = (w, d, h, build, o = {}) => ({ w, d, h, col: o.col === null ? null : (o.col || [w, h, d]), build, wall: !!o.wall, flat: !!o.flat });

/* —— 绿植 —— */
ITEMS.plantBig = DEF(0.6, 0.6, 1.5, (b, R) => {
  b.cyl('pot', 0.21, 0.15, 0.38, 12, 0, 0.19, 0);
  b.tor('white', 0.195, 0.02, 0, 0.375, 0, Math.PI / 2, 0, 0);
  b.cyl('soil', 0.18, 0.18, 0.03, 12, 0, 0.372, 0);
  b.cyl('dwood', 0.026, 0.034, 0.62, 7, 0, 0.68, 0);
  for (const [x, y, z, s] of [[0, 1.12, 0, 0.3], [0.17, 1.0, 0.08, 0.22], [-0.16, 1.0, -0.06, 0.21], [0.08, 1.3, -0.07, 0.2], [-0.07, 1.24, 0.13, 0.18], [0.03, 1.43, 0.02, 0.15]])
    b.sph(R() < 0.5 ? 'leaf' : 'leaf2', s, x, y, z, 1, 0.82, 1);
}, { col: [0.46, 1.2, 0.46] });

ITEMS.plantSmall = DEF(0.4, 0.4, 0.7, (b, R) => {
  b.cyl('cream', 0.14, 0.1, 0.24, 10, 0, 0.12, 0);
  b.tor('white', 0.135, 0.015, 0, 0.24, 0, Math.PI / 2, 0, 0);
  b.cyl('soil', 0.12, 0.12, 0.02, 10, 0, 0.24, 0);
  b.sph('leaf', 0.075, 0, 0.35, 0, 1, 1.25, 1); b.sph('leaf2', 0.06, 0.06, 0.32, 0.03, 1, 1.2, 1); b.sph('leaf', 0.055, -0.05, 0.31, -0.04, 1, 1.1, 1);
  b.sph('leaf2', 0.05, 0.01, 0.47, 0.01, 1, 1.3, 1);
});

/* —— 饮水机 —— */
ITEMS.waterCooler = DEF(0.44, 0.44, 1.42, (b) => {
  b.box('offwhite', 0.38, 0.95, 0.38, 0, 0.475, 0);
  b.box('dgrey', 0.28, 0.16, 0.05, 0, 0.66, -0.19);
  b.box('red', 0.05, 0.05, 0.04, -0.07, 0.69, -0.225); b.box('blue', 0.05, 0.05, 0.04, 0.05, 0.69, -0.225);
  b.box('dgrey', 0.3, 0.025, 0.1, 0, 0.56, -0.22);
  b.tor('water', 0.075, 0.03, 0, 0.98, 0, 0, 0, 0, 5, 14);
  b.cyl('water', 0.145, 0.145, 0.34, 12, 0, 1.13, 0);
  b.cyl('water', 0.06, 0.1, 0.08, 12, 0, 0.98, 0);
  b.cyl('lblue', 0.148, 0.148, 0.045, 12, 0, 1.08, 0);
  b.box('ledG', 0.05, 0.02, 0.012, 0.11, 0.88, -0.191);
  b.box('paper', 0.06, 0.12, 0.06, -0.13, 0.78, -0.17);
}, { col: [0.36, 1.3, 0.36] });

/* —— 双桶分类垃圾桶 —— */
ITEMS.trashBin = DEF(0.66, 0.42, 0.66, (b, R) => {
  b.cyl('blue', 0.145, 0.125, 0.56, 14, -0.17, 0.28, 0);
  b.cyl('dgrey', 0.145, 0.125, 0.56, 14, 0.17, 0.28, 0);
  b.tor('black', 0.146, 0.018, -0.17, 0.555, 0, Math.PI / 2, 0, 0);
  b.tor('black', 0.146, 0.018, 0.17, 0.555, 0, Math.PI / 2, 0, 0);
  b.cyl('black', 0.142, 0.142, 0.03, 14, -0.17, 0.575, 0); b.cyl('black', 0.142, 0.142, 0.03, 14, 0.17, 0.575, 0);
  b.box('paper', 0.1, 0.07, 0.012, -0.17, 0.38, -0.132); b.box('paper', 0.1, 0.07, 0.012, 0.17, 0.38, -0.132);
});

/* —— 落地衣帽架 —— */
ITEMS.coatRack = DEF(0.62, 0.62, 1.78, (b, R) => {
  b.cyl('dwood', 0.17, 0.19, 0.04, 14, 0, 0.02, 0);
  b.cyl('dwood', 0.024, 0.03, 1.68, 8, 0, 0.86, 0);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    b.cyl('dwood', 0.012, 0.014, 0.17, 6, Math.cos(a) * 0.085, 1.6, Math.sin(a) * 0.085, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
  }
  const c = ['fabBlue', 'fabRed', 'fabGreen', 'fabCream'][Math.floor(R() * 4)];
  b.box(c, 0.3, 0.62, 0.12, 0.13, 1.22, 0.03, 0, 0, 0.04);
  b.box('dgrey', 0.26, 0.05, 0.1, 0.13, 1.52, 0.03);
  b.tor('fabGrey', 0.1, 0.03, -0.1, 1.66, 0, Math.PI / 2, 0, 0, 6, 14);
}, { col: [0.4, 1.74, 0.4] });

/* —— 伞架 + 长柄伞 —— */
ITEMS.umbrellaStand = DEF(0.4, 0.36, 0.86, (b, R) => {
  b.box('steel', 0.34, 0.48, 0.28, 0, 0.24, 0);
  b.tor('steel', 0.14, 0.016, 0, 0.48, 0, Math.PI / 2, 0, 0, 6, 16);
  b.box('dgrey', 0.3, 0.03, 0.24, 0, 0.015, 0);
  const col = ['purple', 'red', 'blue', 'green'][Math.floor(R() * 4)];
  for (const [x, z, rz, k] of [[-0.08, 0.03, 0.12, col], [0.06, -0.04, -0.08, 'dgrey'], [0.07, 0.06, 0.2, 'teal']]) {
    b.cyl(k, 0.028, 0.024, 0.78, 7, x, 0.42, z, 0, rz);
    b.tor('dwood', 0.042, 0.011, x + rz * 0.7, 0.82, z, Math.PI / 2, 0, 0, 6, 12);
  }
}, { col: [0.32, 0.7, 0.26] });

/* —— 纸箱堆 —— */
ITEMS.boxStack = DEF(0.86, 0.72, 1.05, (b, R) => {
  const n = 2 + Math.floor(R() * 2);
  const sizes = [[0.52, 0.38, 0.44], [0.44, 0.32, 0.38], [0.36, 0.28, 0.34]];
  let px = -0.16, pz = 0.08;
  for (let i = 0; i < n; i++) {
    const [w, h, d] = sizes[i];
    const x = px + (i === 0 ? 0 : 0.28), z = pz - (i === 0 ? 0 : 0.2);
    b.box('card', w, h, d, x, (i === 2 ? 0.38 + h / 2 : h / 2), z);
    b.box('offwhite', w * 0.9, 0.012, 0.05, x, (i === 2 ? 0.38 + h : h) - 0.006, z);
    b.box('paper', w * 0.34, 0.05, 0.016, x, (i === 2 ? 0.38 + h / 2 : h / 2), z - d / 2 - 0.006);
  }
  b.box('card', 0.4, 0.3, 0.38, 0.1, 0.38 + 0.15, 0.14);
  b.box('lwood', 0.34, 0.03, 0.32, 0.1, 0.38 + 0.3, 0.14);
}, { col: [0.8, 0.95, 0.68] });

/* —— 落地书架 / 置物架（带书 / 文件夹 / 摆件 / 收纳盒） —— */
ITEMS.shelfUnit = DEF(0.94, 0.38, 1.84, (b, R) => {
  b.box('lwood', 0.94, 0.035, 0.38, 0, 0.0175, 0);
  b.box('lwood', 0.94, 0.035, 0.38, 0, 1.805, 0);
  for (const sx of [-1, 1]) b.box('lwood', 0.035, 1.82, 0.38, sx * 0.4525, 0.91, 0);
  b.box('dwood', 0.9, 1.75, 0.015, 0, 0.9, 0.185);
  const ys = [0.42, 0.78, 1.14, 1.48];
  for (const y of ys) b.box('lwood', 0.9, 0.028, 0.36, 0, y, 0);
  const books = ['red', 'blue', 'green', 'yel', 'purple', 'teal', 'offwhite', 'org', 'fabBlue'];
  for (let s = 0; s < ys.length; s++) {
    const y0 = ys[s] + 0.014, hh = [0.27, 0.25, 0.28, 0.26][s];
    const mode = (s + Math.floor(R() * 3)) % 4;
    if (mode === 0) {   // 一排书
      let bx = -0.4;
      for (let i = 0; i < 12; i++) {
        const bw = 0.028 + R() * 0.026, bh = hh * (0.78 + R() * 0.22);
        if (bx + bw > 0.42) break;
        b.box(books[Math.floor(R() * books.length)], bw, bh, 0.2, bx + bw / 2, y0 + bh / 2, -0.02);
        bx += bw + 0.004;
      }
    } else if (mode === 1) {   // 文件夹 + 收纳盒
      for (let i = 0; i < 4; i++) b.box(['blue', 'red', 'green', 'yel'][i % 4], 0.05, hh * 0.95, 0.26, -0.36 + i * 0.07, y0 + hh * 0.475, -0.02);
      b.box('offwhite', 0.34, hh * 0.8, 0.3, 0.18, y0 + hh * 0.4, -0.01);
      b.box('dgrey', 0.12, 0.03, 0.02, 0.18, y0 + hh * 0.5, -0.165);
    } else if (mode === 2) {   // 摆件：小盆栽 + 相框 + 奖杯
      b.cyl('pot', 0.07, 0.055, 0.11, 10, -0.28, y0 + 0.055, -0.02);
      b.sph('leaf', 0.085, -0.28, y0 + 0.2, -0.02, 1, 1.2, 1);
      b.box('dwood', 0.2, 0.24, 0.02, 0.02, y0 + 0.125, 0.02, 0.16);
      b.box('paper', 0.16, 0.19, 0.012, 0.02, y0 + 0.125, 0.006, 0.16);
      b.cyl('yel', 0.035, 0.05, 0.06, 10, 0.3, y0 + 0.03, -0.04);
      b.cyl('yel', 0.012, 0.03, 0.16, 8, 0.3, y0 + 0.13, -0.04);
    } else {   // 叠放收纳筐
      for (let i = 0; i < 2; i++) { b.box(i ? 'teal' : 'org', 0.36, 0.2, 0.28, -0.18 + i * 0.4, y0 + 0.1, -0.01); b.box('paper', 0.12, 0.05, 0.012, -0.18 + i * 0.4, y0 + 0.12, -0.156); }
    }
  }
}, { col: [0.92, 1.82, 0.36] });

/* —— 矮柜 / 边柜 + 顶面杂物 —— */
ITEMS.cabinetLow = DEF(0.94, 0.44, 1.1, (b, R) => {
  b.box('lwood', 0.92, 0.62, 0.42, 0, 0.42, 0);            // 柜体
  b.box('dwood', 0.94, 0.035, 0.44, 0, 0.75, 0);           // 台面
  b.box('dwood', 0.92, 0.06, 0.42, 0, 0.09, 0);            // 踢脚
  for (const sx of [-1, 1]) {
    b.box('cream', 0.42, 0.56, 0.02, sx * 0.225, 0.42, -0.212);
    b.box('steel', 0.1, 0.02, 0.025, sx * 0.06, 0.45, -0.226);
  }
  b.box('cream', 0.86, 0.2, 0.34, 0, 0.84, 0.01);   // 上格抽屉
  // 顶面：文件叠 / 小盆 / 台灯
  b.box('paper', 0.26, 0.05, 0.2, -0.24, 0.795, -0.02);
  b.box('blue', 0.24, 0.035, 0.18, -0.24, 0.755, -0.02);
  if (R() < 0.6) { b.cyl('cream', 0.07, 0.055, 0.1, 10, 0.26, 0.82, 0.02); b.sph('leaf', 0.09, 0.26, 0.96, 0.02, 1, 1.15, 1); }
  else { b.cyl('dgrey', 0.08, 0.1, 0.025, 12, 0.25, 0.78, 0.02); b.cyl('steel', 0.011, 0.011, 0.26, 6, 0.25, 0.92, 0.02); b.cyl('shade', 0.07, 0.12, 0.16, 12, 0.25, 1.06, 0.02); }
}, { col: [0.92, 0.78, 0.42] });

/* —— 储物柜（双门，带编号牌） —— */
ITEMS.locker = DEF(0.92, 0.46, 1.86, (b, R) => {
  b.box('teal', 0.9, 1.82, 0.44, 0, 0.93, 0);
  b.box('dgrey', 0.9, 0.05, 0.44, 0, 0.025, 0);
  b.box('dgrey', 0.92, 0.04, 0.46, 0, 1.86, 0);
  for (const sx of [-1, 1]) {
    b.box('teal', 0.42, 1.72, 0.02, sx * 0.222, 0.94, -0.222);
    for (let i = 0; i < 3; i++) b.box('dgrey', 0.22, 0.012, 0.012, sx * 0.222, 1.62 - i * 0.03, -0.232);   // 通风百叶
    b.box('steel', 0.03, 0.14, 0.03, sx * 0.06, 0.95, -0.232);   // 把手
    b.box('paper', 0.09, 0.05, 0.012, sx * 0.222, 1.3, -0.232);
  }
  b.box('paper', 0.3, 0.06, 0.012, 0, 1.74, -0.228);
}, { col: [0.9, 1.84, 0.44] });

/* —— 小冰箱 —— */
ITEMS.fridge = DEF(0.58, 0.58, 1.02, (b, R) => {
  b.box('offwhite', 0.55, 0.96, 0.55, 0, 0.5, 0);
  b.box('dgrey', 0.55, 0.05, 0.55, 0, 0.025, 0);
  b.box('white', 0.5, 0.58, 0.02, 0, 0.64, -0.282);
  b.box('white', 0.5, 0.3, 0.02, 0, 0.22, -0.282);
  b.box('steel', 0.025, 0.2, 0.03, 0.2, 0.66, -0.296); b.box('steel', 0.025, 0.12, 0.03, 0.2, 0.24, -0.296);
  b.box('ledC', 0.04, 0.04, 0.012, -0.19, 0.44, -0.292);
  b.box('card', 0.3, 0.2, 0.28, 0.06, 1.09, 0.06);   // 顶上放个纸盒
  b.box('red', 0.07, 0.07, 0.012, -0.08, 0.75, -0.298); b.box('yel', 0.07, 0.07, 0.012, 0.03, 0.62, -0.298);   // 冰箱贴
}, { col: [0.55, 1.0, 0.55] });

/* —— 落地电风扇 —— */
ITEMS.fan = DEF(0.52, 0.5, 1.36, (b) => {
  b.cyl('dgrey', 0.2, 0.22, 0.04, 16, 0, 0.02, 0);
  b.cyl('steel', 0.018, 0.022, 0.95, 8, 0, 0.5, 0);
  b.cyl('dgrey', 0.05, 0.06, 0.16, 12, 0, 1.0, 0);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    b.box('lblue', 0.09, 0.24, 0.016, Math.cos(a) * 0.1, 1.1 + Math.sin(a) * 0.1, -0.02, 0, 0, a);
  }
  b.tor('steel', 0.19, 0.012, 0, 1.1, -0.07, 0, 0, 0, 6, 20);
  for (let i = 0; i < 4; i++) b.box('steel', 0.012, 0.012, 0.12, 0, 1.1, -0.02, i * Math.PI / 4);
  b.tor('steel', 0.19, 0.012, 0, 1.1, -0.03, 0, 0, 0, 6, 20);
  b.cyl('steel', 0.075, 0.075, 0.03, 12, 0, 1.1, -0.08, Math.PI / 2, 0, 0);
}, { col: [0.36, 1.3, 0.3] });

/* —— 落地灯 —— */
ITEMS.floorLamp = DEF(0.44, 0.44, 1.68, (b) => {
  b.cyl('dgrey', 0.16, 0.18, 0.03, 14, 0, 0.015, 0);
  b.cyl('steel', 0.014, 0.014, 1.36, 8, 0, 0.7, 0);
  b.cyl('shade', 0.14, 0.21, 0.3, 14, 0, 1.44, 0);
  b.cyl('lampW', 0.13, 0.13, 0.02, 12, 0, 1.3, 0);
  b.sph('lampW', 0.05, 0, 1.34, 0);
}, { col: [0.3, 1.64, 0.3] });

/* —— 单人沙发 + 小几 —— */
ITEMS.armchair = DEF(0.95, 0.86, 0.92, (b, R) => {
  const c = ['fabBlue', 'fabGrey', 'fabRed', 'fabGreen'][Math.floor(R() * 4)];
  b.box(c, 0.72, 0.24, 0.68, -0.08, 0.32, 0);
  b.box(c, 0.72, 0.5, 0.14, -0.08, 0.66, 0.3, 0, -0.12, 0);
  for (const sx of [-1, 1]) b.box(c, 0.14, 0.42, 0.68, -0.08 + sx * 0.36, 0.44, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('dwood', 0.05, 0.2, 0.05, -0.08 + sx * 0.32, 0.1, sz * 0.26);
  b.box('lwood', 0.3, 0.04, 0.42, 0.36, 0.46, -0.02);
  b.cyl('dwood', 0.025, 0.025, 0.42, 8, 0.36, 0.23, -0.02);
  b.box('paper', 0.18, 0.02, 0.24, 0.36, 0.49, -0.02, 0.2);
}, { col: [0.95, 0.86, 0.84] });

/* —— 长凳 / 等候椅（2 人） —— */
ITEMS.benchSeat = DEF(1.36, 0.56, 0.86, (b, R) => {
  const c = ['fabGrey', 'fabBlue', 'fabGreen', 'fabCream'][Math.floor(R() * 4)];
  b.box(c, 1.3, 0.1, 0.48, 0, 0.44, 0);
  for (const sx of [-1, 1]) b.box(c, 0.6, 0.14, 0.46, sx * 0.32, 0.52, -0.01);
  b.box(c, 1.3, 0.44, 0.08, 0, 0.72, 0.22, 0, -0.1, 0);
  for (const sx of [-0.58, 0.58]) b.box('steel', 0.05, 0.42, 0.5, sx, 0.21, 0);
  b.box('steel', 1.24, 0.05, 0.05, 0, 0.2, 0.2);
}, { col: [1.3, 0.8, 0.5] });

/* —— 打印复印一体机 + 机柜 —— */
ITEMS.printerStand = DEF(0.68, 0.6, 1.16, (b) => {
  b.box('offwhite', 0.62, 0.72, 0.56, 0, 0.39, 0);
  b.box('dgrey', 0.62, 0.04, 0.56, 0, 0.04, 0);
  for (const sx of [-1, 1]) b.box('paper', 0.28, 0.52, 0.02, sx * 0.155, 0.4, -0.282);
  b.box('steel', 0.1, 0.02, 0.025, 0, 0.45, -0.296);
  b.box('offwhite', 0.54, 0.32, 0.5, 0, 0.94, 0);
  b.box('dgrey', 0.5, 0.07, 0.44, 0, 1.14, -0.02);
  b.box('paper', 0.42, 0.02, 0.3, 0, 1.19, -0.06);
  b.box('paper', 0.3, 0.014, 0.2, 0, 1.21, -0.06);
  b.box('dgrey', 0.3, 0.07, 0.05, 0, 0.86, -0.26);
  b.box('ledG', 0.05, 0.025, 0.012, 0.2, 1.03, -0.252);
  b.box('screen', 0.14, 0.08, 0.012, -0.13, 1.0, -0.252, 0, -0.25, 0);
}, { col: [0.62, 1.15, 0.56] });

/* —— 碎纸机 —— */
ITEMS.shredder = DEF(0.42, 0.38, 0.78, (b) => {
  b.box('dgrey', 0.36, 0.42, 0.34, 0, 0.21, 0);
  b.box('glass', 0.28, 0.3, 0.02, 0, 0.22, -0.176);
  b.box('black', 0.36, 0.12, 0.32, 0, 0.5, 0);
  b.box('black', 0.2, 0.02, 0.05, 0, 0.565, -0.02);
  b.box('paper', 0.18, 0.14, 0.01, 0, 0.66, -0.01);
  b.box('ledG', 0.03, 0.02, 0.01, 0.13, 0.5, -0.166);
  b.box('red', 0.03, 0.02, 0.01, 0.08, 0.5, -0.166);
}, { col: [0.36, 0.56, 0.34] });

/* —— 立式白板 / 告示板 —— */
ITEMS.whiteboard = DEF(1.16, 0.5, 1.72, (b, R) => {
  b.box('dgrey', 1.0, 0.72, 0.04, 0, 1.22, 0);
  b.box('paper', 0.94, 0.66, 0.012, 0, 1.22, -0.02);
  b.box('steel', 1.02, 0.03, 0.08, 0, 0.86, -0.05);
  b.box('blue', 0.14, 0.02, 0.02, -0.24, 0.885, -0.05); b.box('red', 0.14, 0.02, 0.02, 0.1, 0.885, -0.05);
  b.box('red', 0.2, 0.02, 0.02, -0.22, 0.885, -0.03);
  // 板面内容：便签 + 红线 + 饼图
  const cs = ['yel', 'lblue', 'org', 'green', 'purple'];
  for (let i = 0; i < 6; i++) b.box(cs[i % 5], 0.09, 0.09, 0.008, -0.34 + (i % 3) * 0.13, 1.44 - Math.floor(i / 3) * 0.12, -0.03);
  b.box('red', 0.34, 0.018, 0.008, 0.2, 1.42, -0.03); b.box('blue', 0.28, 0.018, 0.008, 0.17, 1.34, -0.03); b.box('dgrey', 0.24, 0.018, 0.008, 0.15, 1.06, -0.03);
  b.cyl('blue', 0.09, 0.09, 0.008, 16, 0.27, 1.15, -0.032, Math.PI / 2, 0, 0);
  for (const sx of [-1, 1]) { b.cyl('dgrey', 0.018, 0.018, 1.7, 8, sx * 0.46, 0.85, 0.06); b.box('dgrey', 0.08, 0.03, 0.44, sx * 0.46, 0.015, 0.06); }
}, { col: [1.04, 1.66, 0.3] });

/* —— 茶水柜（咖啡机 + 电热水壶 + 杯架） —— */
ITEMS.teaCabinet = DEF(0.96, 0.46, 1.24, (b) => {
  b.box('lwood', 0.94, 0.74, 0.44, 0, 0.48, 0);
  b.box('white', 0.96, 0.04, 0.46, 0, 0.87, 0);
  b.box('dgrey', 0.94, 0.07, 0.44, 0, 0.07, 0);
  for (const sx of [-1, 1]) { b.box('cream', 0.44, 0.64, 0.02, sx * 0.23, 0.48, -0.222); b.box('steel', 0.1, 0.02, 0.025, sx * 0.07, 0.53, -0.236); }
  // 咖啡机
  b.box('dgrey', 0.24, 0.34, 0.26, -0.27, 1.06, 0.03);
  b.box('black', 0.2, 0.08, 0.22, -0.27, 1.25, 0.02);
  b.box('glass', 0.16, 0.12, 0.06, -0.27, 1.0, -0.095);
  b.box('ledR', 0.03, 0.02, 0.012, -0.33, 1.16, -0.104);
  // 电热水壶
  b.cyl('steel', 0.075, 0.095, 0.22, 12, 0.03, 1.0, 0.02);
  b.cyl('black', 0.04, 0.04, 0.02, 10, 0.03, 1.11, 0.02);
  b.tor('black', 0.05, 0.012, 0.14, 1.0, 0.02, 0, 0, 0, 6, 12);
  // 纸杯架 + 杯子
  for (let i = 0; i < 3; i++) b.cyl('paper', 0.035, 0.028, 0.09, 10, 0.32, 0.94 + i * 0.05, 0.04);
  b.box('paper', 0.12, 0.06, 0.08, 0.32, 0.92, -0.1);
  // 上柜
  b.box('lwood', 0.9, 0.24, 0.34, 0, 1.48, 0.05);
  b.box('cream', 0.42, 0.2, 0.02, -0.225, 1.48, -0.125); b.box('cream', 0.42, 0.2, 0.02, 0.225, 1.48, -0.125);
}, { col: [0.94, 1.6, 0.44] });

/* —— 机房服务器机柜 —— */
ITEMS.serverRack = DEF(0.66, 0.8, 2.02, (b, R) => {
  b.box('black', 0.6, 1.94, 0.76, 0, 1.0, 0);
  b.box('dgrey', 0.64, 0.06, 0.8, 0, 0.03, 0);
  b.box('dgrey', 0.64, 0.06, 0.8, 0, 1.99, 0);
  b.box('dgrey', 0.54, 1.88, 0.02, 0, 1.0, -0.385);
  for (let r = 0; r < 11; r++) {
    const y = 0.22 + r * 0.165;
    b.box('dgrey', 0.5, 0.12, 0.02, 0, y, -0.395);
    for (let i = 0; i < 4; i++) b.box(R() < 0.5 ? 'ledG' : 'ledC', 0.022, 0.022, 0.012, -0.19 + i * 0.055, y + 0.025, -0.407);
    b.box('ledA', 0.022, 0.022, 0.012, 0.18, y + 0.025, -0.407);
    b.box('black', 0.44, 0.012, 0.012, 0, y - 0.04, -0.4);
  }
  b.box('steel', 0.03, 0.9, 0.03, 0.26, 1.1, -0.4);
  b.box('ledG', 0.05, 0.03, 0.012, -0.2, 1.9, -0.39);
}, { col: [0.6, 1.98, 0.76] });

/* —— UPS 不间断电源 —— */
ITEMS.upsUnit = DEF(0.46, 0.52, 0.72, (b) => {
  b.box('black', 0.4, 0.64, 0.46, 0, 0.34, 0);
  b.box('dgrey', 0.4, 0.05, 0.46, 0, 0.025, 0);
  b.box('screenG', 0.2, 0.07, 0.012, 0, 0.6, -0.232);
  b.box('ledA', 0.04, 0.03, 0.012, -0.12, 0.5, -0.232); b.box('ledG', 0.04, 0.03, 0.012, -0.06, 0.5, -0.232);
  for (let i = 0; i < 3; i++) b.box('black', 0.3, 0.02, 0.012, 0, 0.42 - i * 0.055, -0.232);
  b.cyl('red', 0.02, 0.02, 0.04, 8, 0.13, 0.42, -0.232, Math.PI / 2, 0, 0);
}, { col: [0.4, 0.66, 0.46] });

/* —— 工具推车 —— */
ITEMS.toolCart = DEF(0.74, 0.52, 0.94, (b, R) => {
  b.box('red', 0.66, 0.05, 0.44, 0, 0.36, 0);
  b.box('red', 0.66, 0.05, 0.44, 0, 0.62, 0);
  b.box('red', 0.66, 0.16, 0.44, 0, 0.8, 0);
  b.box('steel', 0.66, 0.025, 0.025, 0, 0.95, 0.2);
  for (const sx of [-1, 1]) b.box('steel', 0.03, 0.9, 0.03, sx * 0.3, 0.5, 0.19);
  b.cyl('steel', 0.03, 0.03, 0.62, 8, 0, 0.955, 0.2, 0, Math.PI / 2, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.cyl('black', 0.055, 0.055, 0.04, 10, sx * 0.27, 0.055, sz * 0.17, 0, Math.PI / 2, 0);
  // 工具
  b.box('steel', 0.05, 0.05, 0.28, -0.2, 0.41, 0); b.box('yel', 0.05, 0.05, 0.14, -0.2, 0.41, -0.16);
  b.cyl('steel', 0.012, 0.012, 0.3, 6, -0.08, 0.44, 0.02, Math.PI / 2, 0, 0);
  b.box('org', 0.2, 0.1, 0.14, 0.16, 0.42, 0.02);
  b.box('blue', 0.24, 0.12, 0.16, 0.1, 0.86, 0.02); b.box('black', 0.08, 0.08, 0.03, 0.1, 0.86, -0.07);
}, { col: [0.66, 0.92, 0.46] });

/* —— 小保险箱（带转盘） —— */
ITEMS.safeSmall = DEF(0.5, 0.5, 0.56, (b) => {
  b.box('dgrey', 0.44, 0.48, 0.42, 0, 0.24, 0);
  b.box('steel', 0.36, 0.38, 0.025, 0, 0.24, -0.216);
  b.cyl('chrome', 0.06, 0.06, 0.03, 14, -0.05, 0.28, -0.24, Math.PI / 2, 0, 0);
  b.box('chrome', 0.03, 0.14, 0.03, 0.1, 0.26, -0.235);
  b.box('steel', 0.44, 0.03, 0.42, 0, 0.015, 0);
}, { col: [0.44, 0.5, 0.42] });

/* —— 金库保管箱柜 —— */
ITEMS.depositBox = DEF(1.06, 0.5, 1.92, (b, R) => {
  b.box('dgrey', 1.0, 1.86, 0.44, 0, 0.96, 0);
  b.box('steel', 1.02, 0.05, 0.46, 0, 1.9, 0);
  b.box('dgrey', 1.0, 0.05, 0.44, 0, 0.03, 0);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
    const x = -0.36 + c * 0.24, y = 0.26 + r * 0.215;
    b.box('steel', 0.2, 0.17, 0.02, x, y, -0.226);
    b.box('chrome', 0.035, 0.035, 0.03, x + 0.06, y, -0.24, 0, Math.PI / 2, 0);
    b.box('paper', 0.08, 0.03, 0.012, x - 0.03, y + 0.045, -0.24);
    if (R() < 0.12) b.box('ledA', 0.025, 0.025, 0.012, x - 0.07, y - 0.04, -0.238);
  }
}, { col: [1.0, 1.88, 0.44] });

/* —— 行李架 + 行李箱 —— */
ITEMS.luggageRack = DEF(0.88, 0.54, 0.86, (b, R) => {
  for (const sx of [-1, 1]) {
    b.box('dwood', 0.05, 0.5, 0.05, sx * 0.38, 0.25, -0.2); b.box('dwood', 0.05, 0.5, 0.05, sx * 0.38, 0.25, 0.2);
    b.box('dwood', 0.05, 0.05, 0.48, sx * 0.38, 0.52, 0);
  }
  for (const sz of [-0.14, 0.02, 0.16]) b.box('steel', 0.82, 0.03, 0.05, 0, 0.53, sz);
  const c = ['fabBlue', 'fabRed', 'teal', 'dgrey'][Math.floor(R() * 4)];
  b.box(c, 0.56, 0.26, 0.38, 0, 0.69, 0.02);
  b.box('black', 0.56, 0.03, 0.38, 0, 0.57, 0.02);
  b.box('steel', 0.3, 0.025, 0.025, 0, 0.84, 0.1);
  for (const sx of [-1, 1]) b.box('steel', 0.025, 0.06, 0.025, sx * 0.14, 0.82, 0.1);
  b.box('paper', 0.12, 0.06, 0.012, 0.15, 0.72, -0.175);
}, { col: [0.84, 0.8, 0.46] });

/* —— 医疗推车 —— */
ITEMS.medCart = DEF(0.62, 0.48, 0.98, (b) => {
  b.box('white', 0.54, 0.05, 0.4, 0, 0.82, 0);
  b.box('white', 0.54, 0.05, 0.4, 0, 0.56, 0);
  b.box('lblue', 0.5, 0.18, 0.38, 0, 0.66, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.cyl('steel', 0.018, 0.018, 0.78, 8, sx * 0.24, 0.42, sz * 0.16); b.cyl('black', 0.045, 0.045, 0.03, 10, sx * 0.24, 0.04, sz * 0.16, 0, Math.PI / 2, 0); }
  // 托盘上的药瓶 / 药盒 / 注射器
  b.cyl('org', 0.03, 0.03, 0.11, 10, -0.18, 0.9, 0.02); b.cyl('white', 0.032, 0.032, 0.025, 10, -0.18, 0.96, 0.02);
  b.cyl('red', 0.03, 0.03, 0.1, 10, -0.08, 0.895, -0.06);
  b.box('lblue', 0.12, 0.07, 0.1, 0.1, 0.87, 0.04); b.box('paper', 0.1, 0.02, 0.08, 0.1, 0.91, 0.04);
  b.box('green', 0.1, 0.05, 0.08, 0.2, 0.86, -0.08);
  b.cyl('steel', 0.01, 0.01, 0.2, 6, 0.04, 0.94, 0.12, 0, Math.PI / 2, 0);
  b.box('red', 0.04, 0.055, 0.02, -0.226, 0.66, -0.196);
  b.box('paper', 0.05, 0.04, 0.012, -0.226, 0.66, -0.212);
}, { col: [0.56, 0.92, 0.42] });

/* —— 输液架 —— */
ITEMS.ivStand = DEF(0.48, 0.48, 1.94, (b) => {
  b.cyl('steel', 0.02, 0.02, 1.84, 8, 0, 0.94, 0);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; b.cyl('steel', 0.014, 0.014, 0.24, 6, Math.cos(a) * 0.11, 0.05, Math.sin(a) * 0.11, 0, 0, 0, 0); b.cyl('black', 0.03, 0.03, 0.025, 8, Math.cos(a) * 0.22, 0.025, Math.sin(a) * 0.22); }
  b.box('steel', 0.3, 0.02, 0.02, 0, 1.87, 0);
  for (const sx of [-0.13, 0.13]) { b.tor('steel', 0.012, 0.005, sx, 1.82, 0, 0, 0, Math.PI / 2, 5, 10); }
  b.box('glass', 0.11, 0.18, 0.035, -0.13, 1.68, 0);
  b.box('paper', 0.06, 0.07, 0.008, -0.13, 1.7, -0.021);
  b.cyl('glass', 0.012, 0.012, 0.1, 8, -0.13, 1.56, 0, Math.PI / 2, 0, 0);
  b.box('glass', 0.11, 0.17, 0.035, 0.13, 1.68, 0.02);
  b.cyl('lblue', 0.01, 0.01, 0.5, 6, -0.13, 1.32, 0.02);
  b.box('chrome', 0.04, 0.06, 0.02, -0.13, 1.15, 0.02);
}, { col: [0.3, 1.86, 0.3] });

/* —— 轮椅 —— */
ITEMS.wheelchair = DEF(0.7, 0.92, 0.96, (b) => {
  b.box('fabBlue', 0.46, 0.07, 0.44, 0, 0.5, 0);
  b.box('fabBlue', 0.46, 0.46, 0.06, 0, 0.76, 0.24, 0, -0.1, 0);
  for (const sx of [-1, 1]) {
    b.box('steel', 0.03, 0.03, 0.5, sx * 0.25, 0.62, 0);
    b.box('steel', 0.03, 0.5, 0.03, sx * 0.25, 0.34, -0.2);
    b.box('steel', 0.03, 0.5, 0.03, sx * 0.25, 0.34, 0.22);
    b.tor('black', 0.29, 0.028, sx * 0.31, 0.31, 0.08, 0, 0, 0, 6, 22);
    b.tor('steel', 0.25, 0.01, sx * 0.31, 0.31, 0.08, 0, 0, 0, 5, 18);
    b.cyl('black', 0.06, 0.06, 0.04, 10, sx * 0.25, 0.07, -0.3, 0, Math.PI / 2, 0);
    b.box('steel', 0.03, 0.025, 0.12, sx * 0.25, 0.07, -0.24);
    b.box('steel', 0.03, 0.05, 0.03, sx * 0.25, 0.72, -0.01);
    b.tor('black', 0.035, 0.012, sx * 0.25, 0.94, 0.3, 0, 0, 0, 5, 12);   // 推手
    b.box('steel', 0.025, 0.28, 0.025, sx * 0.25, 0.84, 0.28, 0, -0.12, 0);
    b.box('steel', 0.04, 0.03, 0.2, sx * 0.25, 0.6, -0.16);
  }
  b.box('steel', 0.04, 0.25, 0.03, 0, 0.3, -0.34); b.box('steel', 0.36, 0.03, 0.03, 0, 0.16, -0.34);
  b.box('dgrey', 0.4, 0.03, 0.34, 0, 0.4, 0.02);
}, { col: [0.68, 0.92, 0.84] });

/* —— 氧气瓶 —— */
ITEMS.oxygenTank = DEF(0.34, 0.34, 1.36, (b) => {
  b.cyl('teal', 0.115, 0.115, 1.02, 14, 0, 0.55, 0);
  b.sph('teal', 0.115, 0, 1.06, 0, 1, 0.6, 1);
  b.cyl('dgrey', 0.04, 0.05, 0.1, 10, 0, 1.17, 0);
  b.cyl('steel', 0.028, 0.028, 0.08, 8, 0.07, 1.16, 0, 0, Math.PI / 2, 0);
  b.cyl('chrome', 0.022, 0.022, 0.02, 10, 0.12, 1.16, 0, 0, Math.PI / 2, 0);
  b.box('paper', 0.1, 0.11, 0.012, 0, 0.72, -0.117);
  b.cyl('dgrey', 0.125, 0.125, 0.03, 14, 0, 0.02, 0);
  b.tor('black', 0.12, 0.02, 0, 0.82, 0, Math.PI / 2, 0, 0, 5, 14);
}, { col: [0.26, 1.3, 0.26] });

/* —— 医疗废物桶（黄） —— */
ITEMS.bioBin = DEF(0.38, 0.38, 0.68, (b) => {
  b.cyl('bio', 0.165, 0.14, 0.52, 14, 0, 0.28, 0);
  b.cyl('bio', 0.175, 0.175, 0.03, 14, 0, 0.545, 0);
  b.cyl('black', 0.13, 0.13, 0.02, 12, 0, 0.562, 0);
  b.tor('black', 0.168, 0.016, 0, 0.52, 0, Math.PI / 2, 0, 0, 5, 14);
  b.box('red', 0.11, 0.11, 0.012, 0, 0.3, -0.153, 0, 0, 0.785);
  b.box('paper', 0.13, 0.05, 0.012, 0, 0.18, -0.148);
  b.box('dgrey', 0.1, 0.025, 0.07, 0, 0.025, -0.12);
}, { col: [0.34, 0.58, 0.34] });

/* —— 医用屏风（3 折） —— */
ITEMS.privacyScreen = DEF(1.42, 0.62, 1.76, (b) => {
  for (const [x, ry] of [[-0.48, 0.42], [0, 0], [0.48, -0.42]]) {
    const z = Math.abs(x) * 0.42;
    b.box('steel', 0.6, 1.66, 0.035, x, 0.9, z, ry);
    b.box('lblue', 0.52, 1.48, 0.02, x, 0.94, z - 0.02 * Math.cos(ry), ry);
    b.cyl('steel', 0.016, 0.016, 1.62, 6, x - 0.22 * Math.cos(ry), 0.84, z + 0.22 * Math.sin(ry));
    b.box('dgrey', 0.08, 0.03, 0.3, x - 0.22 * Math.cos(ry), 0.02, z + 0.22 * Math.sin(ry), ry);
  }
}, { col: [1.4, 1.68, 0.55] });

/* —— 托盘货架（仓储） —— */
ITEMS.palletRack = DEF(1.3, 0.86, 2.1, (b, R) => {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) b.box('blue', 0.07, 2.0, 0.07, sx * 0.6, 1.0, sz * 0.36);
    for (const y of [0.35, 0.85, 1.35, 1.85]) b.box('org', 0.07, 0.05, 0.78, sx * 0.6, y, 0);
  }
  for (const y of [0.42, 0.92, 1.42]) {
    b.box('lwood', 1.16, 0.04, 0.72, 0, y, 0);
  }
  b.box('card', 0.5, 0.34, 0.5, -0.28, 0.61, 0); b.box('card', 0.4, 0.28, 0.42, 0.26, 0.58, 0.04);
  b.box('card', 0.46, 0.3, 0.44, -0.24, 1.13, -0.02); b.box('offwhite', 0.34, 0.24, 0.34, 0.28, 1.08, 0.02);
  b.box('card', 0.5, 0.32, 0.48, 0.12, 1.6, 0);
  b.box('paper', 0.12, 0.05, 0.012, -0.28, 0.66, -0.256);
}, { col: [1.24, 2.0, 0.8] });

/* —— 哑铃架 + 瑜伽垫筐 —— */
ITEMS.dumbbellRack = DEF(0.96, 0.56, 1.02, (b, R) => {
  for (const sx of [-1, 1]) {
    b.box('dgrey', 0.05, 0.94, 0.05, sx * 0.42, 0.47, -0.18, 0, 0.16, 0);
    b.box('dgrey', 0.05, 0.94, 0.05, sx * 0.42, 0.47, 0.18, 0, -0.16, 0);
    b.box('dgrey', 0.05, 0.05, 0.42, sx * 0.42, 0.03, 0);
  }
  for (const [y, z] of [[0.42, -0.1], [0.74, 0], [0.98, 0.08]]) {
    b.box('steel', 0.9, 0.03, 0.05, 0, y, z);
    for (let i = 0; i < 4; i++) {
      b.cyl('black', 0.075, 0.075, 0.07, 12, -0.32 + i * 0.2, y + 0.1, z, 0, 0, Math.PI / 2, );
      b.cyl('black', 0.075, 0.075, 0.07, 12, -0.32 + i * 0.2, y + 0.1, z, Math.PI / 2, Math.PI / 2, 0);
      b.cyl('steel', 0.022, 0.022, 0.2, 8, -0.32 + i * 0.2, y + 0.1, z);
    }
  }
}, { col: [0.94, 1.0, 0.5] });

/* —— 瑜伽垫 / 泡沫轴收纳筐 —— */
ITEMS.matBin = DEF(0.62, 0.5, 0.92, (b, R) => {
  b.box('dgrey', 0.54, 0.5, 0.42, 0, 0.25, 0);
  b.box('black', 0.54, 0.04, 0.42, 0, 0.02, 0);
  const cs = ['purple', 'green', 'lblue', 'red', 'org'];
  for (let i = 0; i < 4; i++) b.cyl(cs[i % cs.length], 0.055, 0.055, 0.86, 10, -0.18 + i * 0.12, 0.5, 0.02, 0, R() * 0.14 - 0.07);
  b.box('purple', 0.44, 0.03, 0.3, 0.04, 0.53, -0.19);
}, { col: [0.54, 0.86, 0.42] });

/* —— 不锈钢排队柱（一柱一带） —— */
ITEMS.queuePost = DEF(0.62, 0.44, 0.98, (b) => {
  b.cyl('chrome', 0.17, 0.18, 0.035, 16, -0.2, 0.02, 0);
  b.cyl('chrome', 0.032, 0.032, 0.92, 12, -0.2, 0.5, 0);
  b.sph('chrome', 0.045, -0.2, 0.96, 0);
  b.cyl('chrome', 0.17, 0.18, 0.035, 16, 0.22, 0.02, 0);
  b.cyl('chrome', 0.032, 0.032, 0.92, 12, 0.22, 0.5, 0);
  b.sph('chrome', 0.045, 0.22, 0.96, 0);
  b.box('red', 0.4, 0.06, 0.012, 0.01, 0.84, 0.0);
}, { col: [0.56, 0.94, 0.3] });

/* —— 零食展示柜（影院 / 街机厅） —— */
ITEMS.snackCabinet = DEF(1.04, 0.5, 1.5, (b, R) => {
  b.box('dgrey', 0.98, 0.62, 0.46, 0, 0.33, 0);
  b.box('red', 0.98, 0.04, 0.46, 0, 0.65, 0);
  b.box('black', 0.98, 0.03, 0.46, 0, 1.48, 0);
  b.box('glass', 0.94, 0.76, 0.03, 0, 1.06, -0.216);
  for (const sx of [-1, 1]) b.box('dgrey', 0.04, 0.8, 0.42, sx * 0.47, 1.06, 0);
  for (const y of [0.85, 1.12]) b.box('steel', 0.92, 0.02, 0.4, 0, y, 0);
  const cs = ['red', 'yel', 'blue', 'org', 'green', 'purple', 'lblue'];
  for (const y of [0.87, 1.14]) for (let i = 0; i < 7; i++) b.box(cs[Math.floor(R() * cs.length)], 0.09, 0.14 + R() * 0.06, 0.1, -0.37 + i * 0.125, y + 0.09, -0.08);
  b.box('ledA', 0.5, 0.06, 0.02, 0, 1.42, -0.226);
  b.box('screen', 0.14, 0.09, 0.02, -0.34, 1.44, -0.226);
  b.box('paper', 0.12, 0.05, 0.012, 0.3, 0.42, -0.236);
}, { col: [0.96, 1.46, 0.46] });

/* —— 实验台（化验 / 检验科） —— */
ITEMS.labBench = DEF(1.36, 0.62, 1.0, (b, R) => {
  b.box('offwhite', 1.3, 0.82, 0.58, 0, 0.43, 0);
  b.box('dwood', 1.34, 0.05, 0.62, 0, 0.865, 0);
  b.box('dgrey', 1.3, 0.08, 0.58, 0, 0.04, 0);
  for (let i = 0; i < 3; i++) { b.box('white', 0.38, 0.62, 0.02, -0.42 + i * 0.42, 0.48, -0.292); b.box('steel', 0.12, 0.025, 0.025, -0.42 + i * 0.42, 0.68, -0.306); }
  b.box('lwood', 0.5, 0.04, 0.42, 0, 1.12, 0.03); b.box('dwood', 0.04, 0.24, 0.04, -0.2, 0.98, 0.2); b.box('dwood', 0.04, 0.24, 0.04, 0.2, 0.98, 0.2); b.box('dwood', 0.04, 0.24, 0.04, -0.2, 0.98, -0.14); b.box('dwood', 0.04, 0.24, 0.04, 0.2, 0.98, -0.14);
  // 显微镜 + 试管架 + 烧瓶
  b.box('white', 0.16, 0.06, 0.18, -0.44, 0.92, -0.04); b.box('white', 0.06, 0.22, 0.06, -0.47, 1.04, 0.02, 0, 0, 0.0); b.cyl('black', 0.035, 0.03, 0.12, 10, -0.42, 1.08, -0.07, 0.5, 0, 0); b.cyl('chrome', 0.015, 0.015, 0.06, 8, -0.42, 1.15, -0.11, 0.5, 0, 0);
  b.box('lwood', 0.3, 0.04, 0.1, -0.02, 0.92, 0.02);
  for (let i = 0; i < 4; i++) { b.cyl('glass', 0.016, 0.016, 0.16, 8, -0.12 + i * 0.065, 1.01, 0.02); b.cyl(['red', 'blue', 'green', 'yel'][i], 0.014, 0.014, 0.07, 8, -0.12 + i * 0.065, 0.975, 0.02); }
  b.cyl('glass', 0.07, 0.085, 0.12, 10, 0.3, 0.95, -0.04); b.cyl('lblue', 0.065, 0.078, 0.05, 10, 0.3, 0.92, -0.04); b.cyl('glass', 0.02, 0.02, 0.12, 8, 0.3, 1.06, -0.04);
  b.box('paper', 0.22, 0.02, 0.16, 0.42, 0.9, 0.1, 0.2);
  b.box('glass', 0.5, 0.42, 0.02, 0, 1.34, 0.1);
}, { col: [1.3, 0.92, 0.58] });

/* —— 微波炉柜 + 电水壶 —— */
ITEMS.microwaveStand = DEF(0.86, 0.48, 1.28, (b) => {
  b.box('lwood', 0.84, 0.78, 0.46, 0, 0.43, 0);
  b.box('white', 0.86, 0.04, 0.48, 0, 0.84, 0);
  b.box('dgrey', 0.84, 0.06, 0.46, 0, 0.03, 0);
  b.box('steel', 0.1, 0.025, 0.025, 0, 0.52, -0.24);
  // 微波炉
  b.box('white', 0.5, 0.3, 0.38, -0.15, 1.01, 0.02);
  b.box('glass', 0.3, 0.2, 0.02, -0.22, 1.01, -0.176);
  b.box('dgrey', 0.08, 0.24, 0.02, 0.03, 1.01, -0.176);
  b.box('ledG', 0.04, 0.02, 0.012, 0.03, 1.1, -0.19);
  // 电水壶 + 杯子
  b.cyl('steel', 0.075, 0.09, 0.2, 12, 0.28, 0.96, 0.02);
  b.tor('black', 0.05, 0.012, 0.38, 0.96, 0.02, 0, 0, 0, 6, 12);
  b.cyl('paper', 0.03, 0.025, 0.08, 10, 0.24, 0.9, -0.14);
  b.box('offwhite', 0.84, 0.3, 0.34, 0, 1.48, 0.06);
  b.box('cream', 0.4, 0.26, 0.02, -0.21, 1.48, -0.116); b.box('cream', 0.4, 0.26, 0.02, 0.21, 1.48, -0.116);
}, { col: [0.84, 1.6, 0.46] });

/* —— 灭火器 —— */
ITEMS.fireExt = DEF(0.34, 0.36, 0.78, (b) => {
  b.cyl('dgrey', 0.12, 0.13, 0.04, 12, 0, 0.02, 0);
  b.cyl('fire', 0.085, 0.085, 0.46, 14, 0, 0.28, 0);
  b.sph('fire', 0.085, 0, 0.51, 0, 1, 0.55, 1);
  b.cyl('steel', 0.032, 0.04, 0.08, 10, 0, 0.59, 0);
  b.box('black', 0.1, 0.03, 0.05, 0, 0.645, -0.02);
  b.tor('black', 0.07, 0.013, -0.09, 0.4, 0, 0, 0, 0.3, 6, 14);
  b.box('paper', 0.1, 0.12, 0.012, 0, 0.34, -0.087);
  b.box('green', 0.16, 0.1, 0.02, 0, 0.72, 0.14);
}, { col: [0.26, 0.66, 0.26] });

/* —— 墙上挂钟（无碰撞，挂高 2.3m） —— */
ITEMS.wallClock = DEF(0.44, 0.1, 0.44, (b, R) => {
  b.cyl('dgrey', 0.21, 0.21, 0.05, 22, 0, 0, -0.03, Math.PI / 2, 0, 0);
  b.cyl('paper', 0.185, 0.185, 0.02, 22, 0, 0, -0.052, Math.PI / 2, 0, 0);
  b.box('black', 0.014, 0.14, 0.012, 0, 0.055, -0.064, 0, 0, R() * 0.6 - 0.3);
  b.box('black', 0.014, 0.1, 0.012, 0.035, -0.02, -0.066, 0, 0, 1.2 + R() * 0.8);
  b.cyl('red', 0.014, 0.014, 0.02, 10, 0, 0, -0.07, Math.PI / 2, 0, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box('dgrey', 0.014, 0.03, 0.008, Math.sin(a) * 0.155, Math.cos(a) * 0.155, -0.064, 0, 0, -a); }
}, { col: null, wall: true });

/* —— 地毯（平铺无碰撞） —— */
ITEMS.rug = DEF(2.4, 1.6, 0.02, (b, R) => {
  const k = ['rugA', 'rugB', 'rugC', 'rugD'][Math.floor(R() * 4)];
  b.box(k, 2.2, 0.012, 1.4, 0, 0.012, 0);
  b.box('rugRim', 2.3, 0.008, 1.5, 0, 0.008, 0);
  b.box(k, 1.5, 0.014, 1.0, 0, 0.016, 0);
  b.box('rugRim', 0.9, 0.016, 0.2, 0, 0.018, 0);
}, { col: null, flat: true });

/* ═══════════════════════ 房间主题池 ═══════════════════════ */
const POOLS = {
  generic:   ['plantBig', 'plantSmall', 'waterCooler', 'trashBin', 'coatRack', 'umbrellaStand', 'cabinetLow', 'shelfUnit', 'boxStack', 'floorLamp', 'fan', 'armchair', 'fireExt', 'benchSeat'],
  office:    ['printerStand', 'shredder', 'whiteboard', 'waterCooler', 'plantBig', 'shelfUnit', 'cabinetLow', 'trashBin', 'coatRack', 'fan', 'fireExt', 'floorLamp', 'locker', 'armchair', 'boxStack', 'plantSmall'],
  meeting:   ['whiteboard', 'waterCooler', 'plantBig', 'coatRack', 'cabinetLow', 'floorLamp', 'trashBin', 'boxStack', 'fireExt', 'fan', 'armchair', 'shelfUnit'],
  server:    ['serverRack', 'upsUnit', 'toolCart', 'fireExt', 'trashBin', 'waterCooler', 'fan', 'boxStack', 'cabinetLow', 'shelfUnit'],
  gym:       ['waterCooler', 'dumbbellRack', 'matBin', 'trashBin', 'benchSeat', 'fan', 'plantBig', 'locker', 'cabinetLow'],
  vault:     ['depositBox', 'safeSmall', 'toolCart', 'fireExt', 'trashBin', 'boxStack', 'cabinetLow'],
  teller:    ['queuePost', 'cabinetLow', 'whiteboard', 'waterCooler', 'trashBin', 'plantBig', 'printerStand', 'shredder', 'fireExt'],
  arcade:    ['snackCabinet', 'trashBin', 'benchSeat', 'waterCooler', 'plantBig', 'boxStack', 'fan', 'cabinetLow'],
  cinema:    ['snackCabinet', 'trashBin', 'waterCooler', 'plantBig', 'benchSeat', 'queuePost', 'cabinetLow', 'boxStack'],
  storage:   ['palletRack', 'boxStack', 'shelfUnit', 'toolCart', 'trashBin', 'fireExt', 'locker'],
  lounge:    ['armchair', 'floorLamp', 'teaCabinet', 'fridge', 'plantBig', 'shelfUnit', 'trashBin', 'waterCooler', 'cabinetLow', 'fan'],
  clinic:    ['medCart', 'ivStand', 'wheelchair', 'oxygenTank', 'bioBin', 'privacyScreen', 'waterCooler', 'plantSmall', 'cabinetLow', 'trashBin', 'benchSeat', 'fireExt'],
  kitchen:   ['fridge', 'teaCabinet', 'trashBin', 'shelfUnit', 'plantSmall', 'waterCooler', 'cabinetLow', 'microwaveStand', 'boxStack'],
  hotel:     ['luggageRack', 'floorLamp', 'armchair', 'teaCabinet', 'plantBig', 'trashBin', 'coatRack', 'fridge', 'cabinetLow', 'shelfUnit'],
  suite:     ['luggageRack', 'floorLamp', 'armchair', 'teaCabinet', 'plantBig', 'fridge', 'safeSmall', 'trashBin', 'shelfUnit', 'cabinetLow'],
  archive:   ['shelfUnit', 'cabinetLow', 'boxStack', 'privacyScreen', 'fireExt', 'fan', 'trashBin', 'waterCooler'],
  pharmacy:  ['medCart', 'bioBin', 'shelfUnit', 'fridge', 'cabinetLow', 'trashBin', 'plantSmall', 'waterCooler', 'safeSmall'],
  lab:       ['labBench', 'medCart', 'bioBin', 'fridge', 'upsUnit', 'cabinetLow', 'trashBin', 'waterCooler', 'plantSmall'],
  ward:      ['ivStand', 'wheelchair', 'medCart', 'privacyScreen', 'cabinetLow', 'waterCooler', 'trashBin', 'plantSmall', 'bioBin', 'benchSeat'],
  public:    ['queuePost', 'plantBig', 'waterCooler', 'trashBin', 'cabinetLow', 'shelfUnit', 'armchair', 'benchSeat', 'umbrellaStand', 'plantSmall'],
};
const TPL_TYPE = { hotel: 'hotel', suite: 'suite', office: 'office', meeting: 'meeting', server: 'server', gym: 'gym', vault: 'vault', teller: 'teller', arcade: 'arcade', cinema: 'cinema', vipcinema: 'cinema', storage: 'storage', lounge: 'lounge', clinic: 'clinic', kitchen: 'kitchen' };
const GOV_TYPE = { lobby: 'public', mayor: 'office', planning: 'office', archive: 'archive', server: 'server', council: 'meeting', permits: 'office', finance: 'office', command: 'server', press: 'meeting', security: 'office' };
const HOSP_TYPE = { lobby: 'public', er: 'clinic', infusion: 'clinic', or: 'clinic', pharmacy: 'pharmacy', lab: 'lab', radiology: 'clinic', clinic1: 'clinic', clinic2: 'clinic', ward: 'ward', icu: 'clinic' };
/* 每类房型可搜刮容器种类（每房 +1） */
const LOOT_KIND = { office: 'filecab', meeting: 'filecab', archive: 'filecab', teller: 'filecab', public: 'filecab', server: 'toolbox', lab: 'toolbox', vault: 'safe', pharmacy: 'medcab', clinic: 'medcab', ward: 'medcab', storage: 'toolbox', hotel: 'trash', suite: 'trash', lounge: 'trash', kitchen: 'trash', arcade: 'trash', cinema: 'trash', gym: 'trash' };
const LOOT_DIM = { safe: { h: 0.74, hx: 0.4, hz: 0.4 }, filecab: { h: 1.36, hx: 0.32, hz: 0.3 }, toolbox: { h: 0.58, hx: 0.4, hz: 0.28 }, trash: { h: 0.9, hx: 0.3, hz: 0.3 }, medcab: { h: 1.14, hx: 0.46, hz: 0.32 } };

function _h(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function mkRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function roomTypeOf(rm) {
  if (rm.src === 'tower') return TPL_TYPE[rm.tpl] || 'office';
  if (rm.src === 'gov') return GOV_TYPE[rm.id] || 'office';
  if (rm.src === 'hosp') return HOSP_TYPE[rm.id] || 'clinic';
  return 'generic';
}

function collectRooms(m) {
  const out = [];
  for (const r of (m.towerRooms || [])) {
    if (!r || r.x1 - r.x0 < 3.2 || r.z1 - r.z0 < 3.2) continue;
    out.push({ src: 'tower', id: r.tpl, tpl: r.tpl, tower: r.tower, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, fy: r.fy == null ? 0.15 : r.fy, doorX: r.doorX, doorZ: r.doorZ, key: 'tw|' + r.tower + '|' + r.r + '|' + r.tpl + '|' + Math.round(r.x0) + '|' + Math.round(r.z0) + '|' + Math.round(r.fy * 10) });
  }
  for (const r of (m.municipalRooms || (m.municipal && m.municipal.rooms) || [])) {
    if (!r || r.id === 'corridor') continue;
    out.push({ src: 'gov', id: r.id, tpl: r.id, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, fy: 0.15, key: 'gov|' + r.id });
  }
  for (const r of (m.hospitalRooms || (m.hospital && m.hospital.rooms) || [])) {
    if (!r || r.id === 'corridor') continue;
    out.push({ src: 'hosp', id: r.id, tpl: r.id, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, fy: 0.15, key: 'hosp|' + r.id });
  }
  return out;
}

/* ═══════════════════════ 主入口 ═══════════════════════ */
export function buildRoomDress(m) {
  const B = new Builder();
  const stats = { version: '4.57', rooms: 0, bySrc: { tower: 0, gov: 0, hosp: 0 }, furniture: 0, loot: 0, rugs: 0, clocks: 0, colliders: 0, meshes: 0, tris: 0, empty: 0, perRoomMin: 99, perRoomMax: 0, byType: {}, byItem: {} };
  const rooms = collectRooms(m);
  const ctx = { m, B, stats, spots: (m.lootSpots || []), npcs: (m.npcSpots || []), seq: 0 };
  for (let i = 0; i < rooms.length; i++) {
    try { dressRoom(ctx, rooms[i], i); } catch (e) { if ((ctx.warns = (ctx.warns || 0) + 1) <= 3) console.warn('[roomdress]', rooms[i].key, e); }
  }
  const f = B.flush(m);
  stats.meshes = f.meshes; stats.tris = f.tris;
  m.roomdress = { info: ROOMDRESS_INFO, stats };
  console.log('[roomdress]', JSON.stringify({ rooms: stats.rooms, tower: stats.bySrc.tower, gov: stats.bySrc.gov, hosp: stats.bySrc.hosp, furniture: stats.furniture, loot: stats.loot, rugs: stats.rugs, clocks: stats.clocks, colliders: stats.colliders, meshes: stats.meshes, tris: stats.tris, empty: stats.empty, min: stats.perRoomMin, max: stats.perRoomMax }));
  return m.roomdress;
}

function dressRoom(ctx, room, ridx) {
  const { m, B, stats, spots, npcs } = ctx;
  const fy = room.fy;
  const type = roomTypeOf(room);
  const R = mkRng(_h(room.key));
  const W = room.x1 - room.x0, D = room.z1 - room.z0;
  if (W < 2.2 || D < 2.2) return;

  /* —— 候选碰撞盒（房间附近，纵向上与家具高度带重叠） —— */
  const ex0 = room.x0 - 1.2, ex1 = room.x1 + 1.2, ez0 = room.z0 - 1.2, ez1 = room.z1 + 1.2;
  const cols = [];
  for (const c of (m.colliders || [])) {
    if (c.maxX < ex0 || c.minX > ex1 || c.maxZ < ez0 || c.minZ > ez1) continue;
    if (c.maxY <= fy + 0.05 || c.minY >= fy + 2.5) continue;
    cols.push(c);
  }
  const thinWalls = cols.filter(c => (c.maxX - c.minX < 0.55 || c.maxZ - c.minZ < 0.55) && c.maxY > fy + 1.2 && c.minY < fy + 0.9);

  /* —— 四面墙的内表面坐标（塔楼房间边界=墙中线，市政/医院边界=墙内皮，统一向内探测） —— */
  const near = (v, t) => Math.abs(v - t) < 0.36;
  let faceW = room.x0, faceE = room.x1, faceN = room.z0, faceS = room.z1;
  for (const c of thinWalls) {
    if (near(c.maxX, room.x0) && c.maxX > faceW) faceW = c.maxX;
    if (near(c.minX, room.x1) && c.minX < faceE) faceE = c.minX;
    if (near(c.maxZ, room.z0) && c.maxZ > faceN) faceN = c.maxZ;
    if (near(c.minZ, room.z1) && c.minZ < faceS) faceS = c.minZ;
  }
  const IX0 = faceW, IX1 = faceE, IZ0 = faceN, IZ1 = faceS;
  const wallSolid = (x, z) => {
    for (const c of thinWalls) {
      if (x >= c.minX - 0.03 && x <= c.maxX + 0.03 && z >= c.minZ - 0.03 && z <= c.maxZ + 0.03) return true;
    }
    return false;
  };
  // 沿某面墙扫描实体墙段：side N/S 沿 x；W/E 沿 z
  const runsOf = (side) => {
    const runs = []; const step = 0.2;
    let a0, a1, sx, sz;   // 采样线：稍微压进墙体内 0.05
    if (side === 'N') { a0 = IX0 + 0.2; a1 = IX1 - 0.2; sx = (a) => a; sz = () => IZ0 - 0.05; }
    else if (side === 'S') { a0 = IX0 + 0.2; a1 = IX1 - 0.2; sx = (a) => a; sz = () => IZ1 + 0.05; }
    else if (side === 'W') { a0 = IZ0 + 0.2; a1 = IZ1 - 0.2; sx = () => IX0 - 0.05; sz = (a) => a; }
    else { a0 = IZ0 + 0.2; a1 = IZ1 - 0.2; sx = () => IX1 + 0.05; sz = (a) => a; }
    let start = null;
    for (let a = a0; a <= a1 + 0.001; a += step) {
      const ok = wallSolid(sx(a), sz(a));
      if (ok && start === null) start = a;
      if (!ok && start !== null) { if (a - step - start >= 1.0) runs.push([start + 0.3, a - step - 0.3]); start = null; }
    }
    if (start !== null && a1 - start >= 1.0) runs.push([start + 0.3, a1 - 0.3]);
    return runs.filter(s => s[1] - s[0] >= 0.85);
  };
  const sides = ['N', 'S', 'W', 'E'];
  const runs = {}; for (const s of sides) runs[s] = runsOf(s);

  /* —— 已占用矩形（本房新摆的家具 / 地毯）与排除圆 —— */
  const occ = [];   // {x0,x1,z0,z1}
  const exclusions = [];
  for (const sp of spots) { if (sp && Math.abs((sp.y == null ? 0 : sp.y) - fy) < 1.6 && sp.x > ex0 && sp.x < ex1 && sp.z > ez0 && sp.z < ez1) exclusions.push([sp.x, sp.z, 0.95]); }
  for (const n of npcs) { if (n && Math.abs((n.y == null ? 0 : n.y) - fy) < 1.6 && n.x > ex0 && n.x < ex1 && n.z > ez0 && n.z < ez1) exclusions.push([n.x, n.z, 0.9]); }
  if (room.doorX != null && room.doorZ != null) exclusions.push([room.doorX, room.doorZ, 1.45]);

  const overlapRect = (a, b, m0 = 0.06) => a.x0 < b.x1 + m0 && a.x1 > b.x0 - m0 && a.z0 < b.z1 + m0 && a.z1 > b.z0 - m0;
  const hitsCol = (a, y0, y1) => {
    for (const c of cols) {
      if (c.maxX < a.x0 + 0.02 || c.minX > a.x1 - 0.02 || c.maxZ < a.z0 + 0.02 || c.minZ > a.z1 - 0.02) continue;
      if (c.maxY > y0 && c.minY < y1) return true;
    }
    return false;
  };
  const hitsEx = (a) => {
    for (const [x, z, r] of exclusions) {
      const nx = Math.max(a.x0, Math.min(x, a.x1)), nz = Math.max(a.z0, Math.min(z, a.z1));
      if ((nx - x) * (nx - x) + (nz - z) * (nz - z) < r * r) return true;
    }
    return false;
  };

  /* 尝试沿某面墙在指定物品尺寸 (w,h,d) 处找一个空位；返回 null 或 { x, z, ry, rect } */
  const findSpot = (Wm, Hm, Dm, opts = {}) => {
    const inset = opts.inset == null ? 0.05 : opts.inset;
    const order = sides.slice().sort(() => R() - 0.5);
    for (const s of order) {
      const rr = runs[s]; if (!rr.length) { if (opts.dbg) opts.dbg.norun++; continue; }
      for (let k = rr.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); [rr[k], rr[j]] = [rr[j], rr[k]]; }
      for (const [ra, rb] of rr) {
        if (rb - ra < Wm + 0.24) { if (opts.dbg) opts.dbg.run++; continue; }
        for (let att = 0; att < 3; att++) {
          const c = att === 0 ? (ra + rb) / 2 : ra + Wm / 2 + 0.12 + R() * (rb - ra - Wm - 0.24);
          let x, z, rect, ry;
          if (s === 'N') { z = IZ0 + inset + Dm / 2; x = c; ry = Math.PI; rect = { x0: x - Wm / 2, x1: x + Wm / 2, z0: z - Dm / 2, z1: z + Dm / 2 }; }
          else if (s === 'S') { z = IZ1 - inset - Dm / 2; x = c; ry = 0; rect = { x0: x - Wm / 2, x1: x + Wm / 2, z0: z - Dm / 2, z1: z + Dm / 2 }; }
          else if (s === 'W') { x = IX0 + inset + Dm / 2; z = c; ry = -Math.PI / 2; rect = { x0: x - Dm / 2, x1: x + Dm / 2, z0: z - Wm / 2, z1: z + Wm / 2 }; }
          else { x = IX1 - inset - Dm / 2; z = c; ry = Math.PI / 2; rect = { x0: x - Dm / 2, x1: x + Dm / 2, z0: z - Wm / 2, z1: z + Wm / 2 }; }
          // 必须完全落在房内（留 0.1 边距）
          if (rect.x0 < IX0 + 0.012 || rect.x1 > IX1 - 0.012 || rect.z0 < IZ0 + 0.012 || rect.z1 > IZ1 - 0.012) { if (opts.dbg) opts.dbg.bounds++; continue; }
          if (opts.narrow) {   // 容器 / 墙饰：只用外墙侧检查碰撞
            const r2 = s === 'N' ? { x0: rect.x0, x1: rect.x1, z0: rect.z0 + 0.06, z1: rect.z1 } : s === 'S' ? { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z1 - 0.06 }
              : s === 'W' ? { x0: rect.x0 + 0.06, x1: rect.x1, z0: rect.z0, z1: rect.z1 } : { x0: rect.x0, x1: rect.x1 - 0.06, z0: rect.z0, z1: rect.z1 };
            if (hitsCol(r2, fy + 0.1, fy + Hm)) { if (opts.dbg) opts.dbg.col++; continue; }
          } else if (hitsCol(rect, fy + 0.12, fy + Math.min(Hm, 2.1))) { if (opts.dbg) opts.dbg.col++; continue; }
          if (hitsEx(rect)) { if (opts.dbg) opts.dbg.ex++; continue; }
          if (occ.some(o => overlapRect(o, rect, 0.1))) { if (opts.dbg) opts.dbg.occ++; continue; }
          if (opts.maxArea && rect.x0 < opts.maxArea.x0 && rect.z0 < opts.maxArea.z0) continue;
          return { x, z, ry, rect };
        }
      }
    }
    return null;
  };

  /* —— ① 可搜刮功能容器（每房 +1，优先占墙位） —— */
  const lkind = LOOT_KIND[type] || 'filecab';
  const LD = LOOT_DIM[lkind] || LOOT_DIM.filecab;
  const lsp = findSpot(LD.hz * 2 + 0.04, LD.h, LD.hx * 2 + 0.04, { narrow: true, inset: 0.05 });
  if (lsp) {
    const id = 'rd_' + ridx + '_' + lkind;
    const region = room.src === 'gov' ? 'gov' : room.src === 'hosp' ? 'hosp' : 'cbd';
    spots.push({ id, kind: lkind, x: lsp.x, z: lsp.z, y: fy, yaw: lsp.ry, region });
    const rot = Math.abs(Math.sin(lsp.ry)) > 0.7;
    const hw = rot ? LD.hz : LD.hx, hd = rot ? LD.hx : LD.hz;
    const c = m.addBox(lsp.x - hw, fy, lsp.z - hd, lsp.x + hw, fy + LD.h, lsp.z + hd, 'metal'); c.noRapier = true;
    stats.colliders++; stats.loot++;
    occ.push(lsp.rect);
    if (room.loot && room.loot.push) room.loot.push(lkind);
  }

  /* 房间任意空闲位（靠墙实在没位置时的兜底） */
  const findAnywhere = (Wm, Hm, Dm) => {
    const xs = IX1 - IX0 - Wm - 0.16, zs = IZ1 - IZ0 - Dm - 0.16;
    if (xs < 0 || zs < 0) return null;
    for (let att = 0; att < 24; att++) {
      const x = IX0 + 0.08 + Wm / 2 + R() * xs, z = IZ0 + 0.08 + Dm / 2 + R() * zs;
      const rect = { x0: x - Wm / 2, x1: x + Wm / 2, z0: z - Dm / 2, z1: z + Dm / 2 };
      if (hitsCol(rect, fy + 0.12, fy + Math.min(Hm, 2.1))) continue;
      if (hitsEx(rect)) continue;
      if (occ.some(o => overlapRect(o, rect, 0.12))) continue;
      return { x, z, ry: [0, Math.PI / 2, Math.PI, -Math.PI / 2][Math.floor(R() * 4)], rect };
    }
    return null;
  };

  /* —— ② 功能件（主题池，3–6 件；不足 2 件时再用自由位补） —— */
  const pool = (POOLS[type] || POOLS.generic).slice();
  const want = Math.max(3, Math.min(6, Math.round((Math.min(W, D) >= 5.2 ? 5 : 4) + (R() < 0.5 ? 1 : 0))));
  let placed = 0, typedPlaced = 0;
  const guard = new Set();
  for (let t = 0; t < want * 3 && placed < want; t++) {
    let name = pool[Math.floor(R() * pool.length)];
    if (guard.has(name) && guard.size < pool.length) { let g2 = 0; while (guard.has(name) && g2++ < 12) name = pool[Math.floor(R() * pool.length)]; }
    guard.add(name);
    if (name === 'serverRack' || name === 'palletRack' || name === 'depositBox') { if (typedPlaced >= 2) continue; typedPlaced++; }
    const def = ITEMS[name]; if (!def) continue;
    const sp = findSpot(def.w, def.h, def.d);
    if (!sp) continue;
    const ib = new IB(); def.build(ib, R);
    ib.commit(B, sp.x, fy, sp.z, sp.ry);
    if (def.col) {
      const [cw, ch, cd] = def.col;
      const rot = Math.abs(Math.sin(sp.ry)) > 0.7;
      const hw = (rot ? cd : cw) / 2, hd = (rot ? cw : cd) / 2;
      const c = m.addBox(sp.x - hw, fy, sp.z - hd, sp.x + hw, fy + ch, sp.z + hd, 'wood'); c.noRapier = true;
      stats.colliders++;
    }
    occ.push(sp.rect);
    placed++; stats.furniture++;
    stats.byItem[name] = (stats.byItem[name] || 0) + 1;
    if (room.items && room.items.push) room.items.push(name);
  }
  // 保底：每间房至少补到 2 件新家具（小房间用自由位 findAnywhere）
  for (const fbName of ['plantSmall', 'fireExt', 'trashBin', 'umbrellaStand', 'boxStack', 'cabinetLow']) {
    if (placed >= 2) break;
    const def = ITEMS[fbName]; if (!def) continue;
    let sp = findSpot(def.w, def.h, def.d, { inset: 0.03 });
    if (!sp) sp = findAnywhere(def.w, def.h, def.d);
    if (!sp) continue;
    const ib = new IB(); def.build(ib, R); ib.commit(B, sp.x, fy, sp.z, sp.ry);
    if (def.col) {
      const [cw, ch, cd] = def.col; const rot = Math.abs(Math.sin(sp.ry)) > 0.7;
      const hw = (rot ? cd : cw) / 2, hd = (rot ? cw : cd) / 2;
      const c = m.addBox(sp.x - hw, fy, sp.z - hd, sp.x + hw, fy + ch, sp.z + hd, 'wood'); c.noRapier = true; stats.colliders++;
    }
    occ.push(sp.rect); placed++; stats.furniture++; stats.byItem[fbName] = (stats.byItem[fbName] || 0) + 1;
    if (room.items && room.items.push) room.items.push(fbName);
  }

  /* —— ③ 地毯（房中央空闲时） —— */
  if (Math.min(W, D) >= 3.4) {
    const rw = Math.min(2.4, W - 1.6), rd = Math.min(1.6, D - 1.6);
    for (let att = 0; att < 3; att++) {
      const cx = (IX0 + IX1) / 2 + (R() - 0.5) * Math.max(0.2, W - rw - 1.4);
      const cz = (IZ0 + IZ1) / 2 + (R() - 0.5) * Math.max(0.2, D - rd - 1.4);
      const rect = { x0: cx - rw / 2, x1: cx + rw / 2, z0: cz - rd / 2, z1: cz + rd / 2 };
      if (rect.x0 < IX0 + 0.4 || rect.x1 > IX1 - 0.4 || rect.z0 < IZ0 + 0.4 || rect.z1 > IZ1 - 0.4) continue;
      if (hitsCol(rect, fy + 0.05, fy + 0.5)) continue;
      if (occ.some(o => overlapRect(o, rect, 0.15))) continue;
      if (hitsEx(rect)) continue;
      const ib = new IB();
      const k = ['rugA', 'rugB', 'rugC', 'rugD'][Math.floor(R() * 4)];
      ib.box('rugRim', rw + 0.1, 0.008, rd + 0.1, 0, 0.006, 0);
      ib.box(k, rw, 0.012, rd, 0, 0.01, 0);
      ib.box(k, rw * 0.68, 0.014, rd * 0.66, 0, 0.012, 0);
      ib.box('rugRim', rw * 0.4, 0.016, rd * 0.14, 0, 0.014, 0);
      ib.commit(B, cx, fy, cz, 0);
      occ.push(rect); stats.rugs++;
      break;
    }
  }

  /* —— ④ 挂钟（选一面最长实体墙段） —— */
  {
    let best = null;
    for (const s of sides) for (const [a, b] of runs[s]) if (!best || b - a > best.b - best.a) best = { s, a, b };
    if (best && best.b - best.a >= 0.95) {
      const c = (best.a + best.b) / 2;
      const d = ITEMS.wallClock;
      let x, z, ry;
      if (best.s === 'N') { x = c; z = IZ0 + 0.07; ry = Math.PI; }
      else if (best.s === 'S') { x = c; z = IZ1 - 0.07; ry = 0; }
      else if (best.s === 'W') { x = IX0 + 0.07; z = c; ry = -Math.PI / 2; }
      else { x = IX1 - 0.07; z = c; ry = Math.PI / 2; }
      const ib = new IB(); d.build(ib, R); ib.commit(B, x, fy + 2.32, z, ry);
      stats.clocks++;
    }
  }

  /* —— 统计 —— */
  stats.rooms++; stats.bySrc[room.src] = (stats.bySrc[room.src] || 0) + 1;
  stats.byType[type] = (stats.byType[type] || 0) + 1;
  if (placed === 0) stats.empty++;
  stats.perRoomMin = Math.min(stats.perRoomMin, placed);
  stats.perRoomMax = Math.max(stats.perRoomMax, placed);
}
