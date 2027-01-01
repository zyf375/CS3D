// v4.53 滨海总医院（COASTAL GENERAL HOSPITAL）—— 西南海岬净空地块（x -324..-236, z 330..370，88×40m）
// 三甲综合医院 · 急诊 24H：大厅（分诊/挂号收费/候诊/输液/护士站/药房发药窗/自助机/导医牌）
//   + 10 个封闭房间：W 块 急诊抢救室 / 输液室 / 手术室 · E 块 药房 / 检验科 / 放射科 · 南块 门诊诊室①② / 住院病房(4 床) / 重症监护 ICU(3 床)
//   + 东西走廊（扶手 / 排椅 / 顶灯板 / 挂钟 / 灭火器 / 售货机 / 公告栏 / 吊牌）
// 家具全部自建程序化模型，按材质合批（每材质 1 个 Mesh）；每间房登记 items / loot / npcs（m.hospital = { info, rooms, stats }）
// 室外：沥青急救车道 + 标线 + 入口雨棚 + 红十字霓虹「24H 急诊」+ 导视牌 + 救护车/员工车 + 行道树/花坛/长椅/路灯
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const HOSP_INFO = { name: '滨海总医院', en: 'COASTAL GENERAL HOSPITAL', x0: -324, x1: -236, z0: 330, z1: 370, doorX: -280, region: 'hosp' };

const FY = 0.15, H1 = 3.65, YC = H1 - 0.02;
const X0 = -324, X1 = -236, Z0 = 330, Z1 = 370, HH = 13.8, DOOR_X = -280;
const T = 0.24, XL = X0 + T, XR = X1 - T, ZT = Z0 + T, ZB = Z1 - T;
const WXW = -306, WXE = -254;          // 西 / 东内隔墙中心 x
const ZC0 = 349.2, ZC1 = 353.2;        // 走廊北 / 南墙中心 z
const ZM = 340.0;                      // 西 / 东侧房间的中隔墙
const DH = 2.35;                       // 门洞净高
const ACCENT = '#5dff8a';
const RW = [XL, WXW - T / 2], RE = [WXE + T / 2, XR], RL = [WXW + T / 2, WXE - T / 2];
const RZN = [ZT, ZM - T / 2], RZM = [ZM + T / 2, ZC0 - T / 2], RZC = [ZC0 + T / 2, ZC1 - T / 2], RZS = [ZC1 + T / 2, ZB];

/* ═══════════════════════ 材质调色板（按 key 合批） ═══════════════════════ */
const PAL = {
  wall:      { c: 0xe6eeec, r: 0.9, m: 0.02 },
  wallBase:  { c: 0x6fa39f, r: 0.82, m: 0.04 },
  steel:     { c: 0xb8c2cc, r: 0.34, m: 0.82 },
  dsteel:    { c: 0x3b444e, r: 0.5, m: 0.68 },
  white:     { c: 0xf4f7f9, r: 0.55, m: 0.04 },
  cream:     { c: 0xe9e3d2, r: 0.82, m: 0.02 },
  wood:      { c: 0xa9855c, r: 0.72, m: 0.04 },
  dwood:     { c: 0x5c4632, r: 0.78, m: 0.04 },
  paper:     { c: 0xf1efe6, r: 0.92, m: 0.0 },
  mattress:  { c: 0xe9f0f4, r: 0.92, m: 0.0 },
  fabB:      { c: 0x3f7fa8, r: 0.92, m: 0.0 },
  fabG:      { c: 0x3c9384, r: 0.92, m: 0.0 },
  fabR:      { c: 0xb4554d, r: 0.92, m: 0.0 },
  fabY:      { c: 0xd9b04a, r: 0.92, m: 0.0 },
  fabGrey:   { c: 0x8b96a1, r: 0.92, m: 0.0 },
  rubber:    { c: 0x23272c, r: 0.9, m: 0.05 },
  red:       { c: 0xc4373c, r: 0.5, m: 0.12 },
  oxy:       { c: 0x2f9c6a, r: 0.5, m: 0.28 },
  blue:      { c: 0x2c6cb0, r: 0.55, m: 0.18 },
  yellow:    { c: 0xe2b73e, r: 0.5, m: 0.12 },
  black:     { c: 0x14171a, r: 0.55, m: 0.3 },
  teal:      { c: 0x2f8f8a, r: 0.5, m: 0.14 },
  glass:     { c: 0xbfe6ff, r: 0.06, m: 0.2, o: 0.26, tr: true },
  ivbag:     { c: 0xcdeee0, r: 0.2, m: 0.0, o: 0.72, tr: true },
  curtain:   { c: 0xa9d3c8, r: 0.9, m: 0.0, o: 0.86, tr: true },
  lead:      { c: 0x8fa5b6, r: 0.25, m: 0.3, o: 0.52, tr: true },
  asph:      { c: 0x2b2e33, r: 0.95, m: 0.02 },
  walk:      { c: 0x8d949b, r: 0.92, m: 0.02 },
  paintY:    { c: 0xe8c33a, r: 0.7, m: 0.0 },
  paintW:    { c: 0xe6e8ea, r: 0.7, m: 0.0 },
  concreteD: { c: 0x8b8478, r: 0.95, m: 0.02 },
  trunk:     { c: 0x5a4230, r: 0.95, m: 0.0 },
  leaf:      { c: 0x2f7a46, r: 0.9, m: 0.0 },
  bush:      { c: 0x3a8a52, r: 0.9, m: 0.0 },
  scrB:      { basic: 0x7fd8ff },
  scrG:      { basic: 0x6bff9a },
  scrR:      { basic: 0xff5a5a },
  scrA:      { basic: 0xffb347 },
  lampOn:    { basic: 0xfffdf4 },
  lampWarm:  { basic: 0xfff1c9 },
  redLight:  { basic: 0xff3242 },
  greenExit: { basic: 0x3dff88 },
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
  mat.name = 'hosp_' + key;
  _mats.set(key, mat);
  return mat;
}

/* ═══════════════════════ 合批构建器 ═══════════════════════ */
class Builder {
  constructor() { this.b = new Map(); this.n = 0; }
  add(key, g) { let a = this.b.get(key); if (!a) { a = []; this.b.set(key, a); } a.push(g); this.n++; }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.add(key, g);
  }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, rz = 0, ry = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 10);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.add(key, g);
  }
  torus(key, R, tube, x, y, z, rx = 0, ry = 0, seg = 8, tuSeg = 20) {
    const g = new THREE.TorusGeometry(R, tube, seg, tuSeg);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.add(key, g);
  }
  sphere(key, r, x, y, z, ws = 10, hs = 7, sy = 1) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    if (sy !== 1) g.scale(1, sy, 1);
    g.translate(x, y, z); this.add(key, g);
  }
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
      mesh.name = 'hosp_' + key; mesh.matrixAutoUpdate = false;
      m.group.add(mesh); meshes++;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
    this.b.clear();
    return { meshes, tris: Math.round(tris) };
  }
}

/* ═══════════════════════ 家具 / 设备套件 ═══════════════════════
 * 朝向约定：柜 / 冰箱 / 洗手池 / 桌的「背面 / 靠墙侧」= 局部 +z；正脸 = 局部 -z。
 *   → 靠西墙 rot=-π/2（正面朝东）· 靠东墙 rot=+π/2（正面朝西）· 靠北墙 rot=π（正面朝南）· 靠南墙 rot=0（正面朝北）
 * K.col / K.colR 直接写 m.addBox（Rapier + 物理同步由 map.addBox 负责）
 */
function makeKit(m, B) {
  const K = { room: null };
  K.item = (name) => { if (K.room) K.room.items.push(name); };
  K.col = (x0, z0, x1, z1, h, mat = 'metal', y0 = FY) => m.addBox(x0, y0, z0, x1, y0 + h, z1, mat);
  K.colR = (x, z, hw, hd, rot, h, mat = 'metal', y0 = FY) => {
    const cs = Math.abs(Math.cos(rot)) > 0.7;
    const sw = cs ? hw : hd, sd = cs ? hd : hw;
    m.addBox(x - sw, y0, z - sd, x + sw, y0 + h, z + sd, mat);
  };
  K.loc = (x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }); };

  /* 病床（局部 +z 为床头；rot=π/2 → 床头朝 +x） */
  K.bed = (x, z, rot = Math.PI / 2, fab = 'fabB', opt = {}) => {
    const L = K.loc(x, z, rot), y0 = FY;
    const bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, y0 + ly, p.z, rot); };
    bx('steel', 0.86, 0.06, 1.9, 0, 0.36, 0);
    for (const [wx, wz] of [[-0.36, -0.8], [0.36, -0.8], [-0.36, 0.8], [0.36, 0.8]]) {
      const p = L(wx, wz); B.cyl('rubber', 0.055, 0.055, 0.05, 8, p.x, y0 + 0.055, p.z, 0, Math.PI / 2, rot);
      bx('steel', 0.05, 0.28, 0.05, wx, 0.2, wz);
    }
    bx('mattress', 0.84, 0.14, 1.86, 0, 0.56, 0);
    bx('white', 0.5, 0.09, 0.3, 0, 0.68, 0.72);
    bx(fab, 0.88, 0.07, opt.blanket ? 0.9 : 1.1, 0, 0.665, opt.blanket ? 0.02 : -0.24);
    bx('white', 0.9, 0.62, 0.06, 0, 0.72, -0.98);
    bx('white', 0.9, 0.72, 0.06, 0, 0.78, 0.98);
    for (const s of [-1, 1]) { bx('steel', 0.04, 0.05, 0.9, s * 0.45, 0.92, -0.18); bx('steel', 0.04, 0.32, 0.04, s * 0.45, 0.76, -0.6); bx('steel', 0.04, 0.32, 0.04, s * 0.45, 0.76, 0.24); }
    K.colR(x, z, 0.46, 1.02, rot, 0.98, 'metal');
    K.item('医用病床');
  };
  /* 床头柜 */
  K.sideTable = (x, z, rot = 0, lamp = true) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.46, 0.62, 0.42, 0, 0.31, 0);
    bx('cream', 0.5, 0.04, 0.46, 0, 0.64, 0);
    bx('dsteel', 0.22, 0.03, 0.02, 0, 0.48, -0.215); bx('dsteel', 0.22, 0.03, 0.02, 0, 0.24, -0.215);
    if (lamp) { const p = L(0.08, 0.05); B.cyl('steel', 0.04, 0.07, 0.03, 10, p.x, FY + 0.675, p.z); B.cyl('steel', 0.015, 0.015, 0.2, 8, p.x, FY + 0.78, p.z); B.cyl('lampWarm', 0.09, 0.13, 0.14, 10, p.x, FY + 0.92, p.z); }
    K.colR(x, z, 0.26, 0.23, rot, 0.66, 'wood');
    K.item('床头柜');
  };
  /* 输液架 */
  K.iv = (x, z, opt = {}) => {
    B.cyl('steel', 0.11, 0.14, 0.04, 10, x, FY + 0.02, z);
    B.cyl('steel', 0.016, 0.016, 1.85, 8, x, FY + 0.94, z);
    B.box('steel', 0.44, 0.025, 0.025, x, FY + 1.86, z);
    const dx = (opt.side || 1) * 0.18;
    B.box('ivbag', 0.12, 0.2, 0.05, x + dx, FY + 1.72, z);
    B.cyl('dsteel', 0.012, 0.012, 0.14, 6, x + dx, FY + 1.55, z);
    if (opt.pump) { B.box('white', 0.14, 0.2, 0.1, x - 0.08, FY + 1.18, z); B.box('scrG', 0.09, 0.05, 0.01, x - 0.08, FY + 1.23, z + 0.055); }
    K.col(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 1.86, 'metal');
    K.item('输液架');
  };
  /* 多参数监护仪（推车式） */
  K.monitor = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.4, 0.04, 0.34, 0, 0.78, 0);
    for (const [wx, wz] of [[-0.17, -0.14], [0.17, -0.14], [-0.17, 0.14], [0.17, 0.14]]) bx('steel', 0.03, 0.78, 0.03, wx, 0.39, wz);
    bx('dsteel', 0.3, 0.03, 0.24, 0, 0.25, 0);
    bx('dsteel', 0.06, 0.14, 0.06, 0, 0.86, 0);
    bx('white', 0.4, 0.3, 0.14, 0, 1.04, 0);
    bx('black', 0.34, 0.22, 0.02, 0, 1.06, -0.075);
    bx('scrG', 0.26, 0.16, 0.01, -0.01, 1.06, -0.088);
    bx('scrB', 0.05, 0.1, 0.012, 0.12, 1.06, -0.092);
    bx('scrR', 0.05, 0.05, 0.012, 0.05, 1.09, -0.092);
    K.colR(x, z, 0.22, 0.18, rot, 1.22, 'metal');
    K.item('多参数监护仪');
  };
  /* 急救车 */
  K.crashCart = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('red', 0.56, 0.74, 0.44, 0, 0.55, 0);
    bx('white', 0.6, 0.04, 0.48, 0, 0.94, 0);
    for (let i = 0; i < 4; i++) bx('white', 0.5, 0.012, 0.012, 0, 0.26 + i * 0.17, -0.228);
    for (const [wx, wz] of [[-0.22, -0.15], [0.22, -0.15], [-0.22, 0.15], [0.22, 0.15]]) { const p = L(wx, wz); B.cyl('rubber', 0.04, 0.04, 0.04, 8, p.x, FY + 0.04, p.z, 0, Math.PI / 2, rot); }
    bx('steel', 0.03, 0.5, 0.03, 0.3, 1.2, 0.18); const q = L(-0.08, 0.0); B.sphere('ivbag', 0.11, q.x, FY + 1.52, q.z, 8, 6);
    K.colR(x, z, 0.31, 0.25, rot, 0.97, 'metal');
    K.item('急救车');
  };
  /* 除颤仪 */
  K.defib = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('yellow', 0.46, 0.2, 0.34, 0, 0.94, 0);
    bx('black', 0.3, 0.14, 0.02, -0.05, 0.96, -0.178);
    bx('scrG', 0.2, 0.09, 0.01, -0.05, 0.96, -0.19);
    bx('dsteel', 0.1, 0.06, 0.12, 0.16, 0.99, -0.04);
    bx('dsteel', 0.42, 0.04, 0.3, 0, 0.82, 0); bx('steel', 0.05, 0.8, 0.05, 0, 0.41, 0); bx('dsteel', 0.36, 0.04, 0.3, 0, 0.03, 0);
    for (const [wx, wz] of [[-0.15, -0.11], [0.15, -0.11], [-0.15, 0.11], [0.15, 0.11]]) { const p = L(wx, wz); B.cyl('rubber', 0.035, 0.035, 0.035, 8, p.x, FY + 0.035, p.z, 0, Math.PI / 2, rot); }
    K.colR(x, z, 0.24, 0.18, rot, 1.05, 'metal');
    K.item('除颤仪');
  };
  /* 氧气瓶 */
  K.o2 = (x, z) => {
    B.cyl('oxy', 0.1, 0.1, 0.95, 12, x, FY + 0.49, z);
    B.sphere('oxy', 0.1, x, FY + 0.97, z, 10, 6, 0.55);
    B.cyl('steel', 0.03, 0.03, 0.1, 8, x, FY + 1.08, z);
    B.cyl('steel', 0.13, 0.13, 0.03, 12, x, FY + 0.02, z);
    B.cyl('scrB', 0.05, 0.05, 0.1, 8, x + 0.11, FY + 1.02, z);
    B.box('white', 0.04, 0.1, 0.02, x, FY + 0.62, z - 0.1);
    K.col(x - 0.13, z - 0.13, x + 0.13, z + 0.13, 1.1, 'metal');
    K.item('氧气瓶');
  };
  /* 手术台 */
  K.opTable = (x, z, rot = Math.PI / 2) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.56, 0.08, 1.0, 0, 0.05, 0);
    bx('steel', 0.3, 0.62, 0.44, 0, 0.42, 0);
    bx('steel', 0.74, 0.06, 1.94, 0, 0.76, 0);
    bx('mattress', 0.7, 0.08, 1.86, 0, 0.83, 0);
    bx('blue', 0.72, 0.03, 0.7, 0, 0.885, -0.45);
    bx('steel', 0.5, 0.05, 0.26, 0, 0.9, 0.62);
    const a = L(-0.42, -0.2); B.cyl('steel', 0.02, 0.02, 0.16, 8, a.x, FY + 0.86, a.z, 0, Math.PI / 2, rot);
    K.colR(x, z, 0.42, 1.0, rot, 0.9, 'metal');
    K.item('手术台');
  };
  /* 无影灯（吊装） */
  K.surgLight = (x, y, z, rot = 0, arm = 0.7) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    const ax = x + arm * c, az = z - arm * s;
    if (arm > 0.01) {
      B.cyl('white', 0.09, 0.09, 0.1, 12, x, YC - 0.05, z);
      B.cyl('steel', 0.035, 0.035, 0.26, 8, x + arm * 0.5 * c, YC - 0.2, z - arm * 0.5 * s, 0, Math.PI / 2 - 0.35, rot);
      B.cyl('steel', 0.03, 0.03, 0.24, 8, ax, y + 0.14, az);
    }
    B.cyl('white', 0.34, 0.4, 0.1, 18, ax, y, az);
    B.cyl('lampOn', 0.3, 0.3, 0.02, 18, ax, y - 0.06, az);
    B.cyl('steel', 0.09, 0.09, 0.04, 12, ax, y + 0.08, az);
    B.cyl('dsteel', 0.15, 0.2, 0.05, 12, x, y, z);
    B.cyl('lampOn', 0.13, 0.13, 0.02, 12, x, y - 0.035, z);
    K.item('无影灯');
  };
  /* 麻醉机 / 呼吸机 */
  K.anesthesia = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.56, 0.92, 0.5, 0, 0.56, 0.05);
    bx('dsteel', 0.6, 0.08, 0.54, 0, 0.06, 0.05);
    bx('dsteel', 0.4, 0.1, 0.4, 0, 1.08, 0.05);
    const q = L(-0.05, -0.02); B.box('black', 0.36, 0.26, 0.03, q.x, FY + 1.32, q.z, rot);
    const q2 = L(-0.05, -0.045); B.box('scrG', 0.28, 0.18, 0.012, q2.x, FY + 1.32, q2.z, rot);
    const c1 = L(0.2, 0.12); B.cyl('ivbag', 0.07, 0.07, 0.24, 10, c1.x, FY + 1.22, c1.z);
    const c2 = L(-0.12, 0.32); B.cyl('ivbag', 0.09, 0.09, 0.2, 10, c2.x, FY + 1.2, c2.z);
    bx('white', 0.14, 0.14, 0.1, 0.2, 0.86, -0.24);
    K.colR(x, z, 0.3, 0.29, rot, 1.45, 'metal');
    K.item('麻醉机/呼吸机');
  };
  /* 器械台 */
  K.instrTable = (x, z, rot = 0, h = 0.9) => {
    const L = K.loc(x, z, rot), bx = (k, w, hh, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, hh, d, p.x, FY + ly, p.z, rot); };
    bx('steel', 0.62, 0.04, 0.42, 0, h, 0);
    bx('dsteel', 0.56, 0.03, 0.36, 0, h - 0.28, 0);
    for (const [wx, wz] of [[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]]) bx('steel', 0.035, h, 0.035, wx, h / 2, wz);
    bx('blue', 0.52, 0.015, 0.32, 0, h + 0.03, 0);
    bx('steel', 0.2, 0.012, 0.03, -0.1, h + 0.045, 0.05); bx('steel', 0.24, 0.012, 0.025, 0.08, h + 0.045, -0.06); bx('dsteel', 0.04, 0.02, 0.14, 0.18, h + 0.05, 0.02);
    K.colR(x, z, 0.32, 0.22, rot, h + 0.05, 'metal');
    K.item('器械台');
  };
  /* 洗手池（rot：靠墙侧 = 局部 +z） */
  K.scrub = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const wide = opt.w || 1.1;
    bx('white', wide, 0.82, 0.5, 0, 0.41, 0);
    bx('steel', wide + 0.04, 0.05, 0.54, 0, 0.845, 0);
    bx('dsteel', wide - 0.16, 0.02, 0.36, 0, 0.856, 0);
    bx('steel', 0.04, 0.26, 0.04, 0, 0.97, 0.2);
    bx('steel', 0.04, 0.04, 0.2, 0, 1.08, 0.12);
    bx('white', 0.14, 0.2, 0.1, wide / 2 - 0.06, 0.96, 0.2);
    if (!opt.noMirror) bx('steel', wide - 0.2, 0.5, 0.03, 0, 1.55, 0.25);
    else bx('steel', wide - 0.2, 0.16, 0.03, 0, 1.28, 0.25);
    K.colR(x, z, wide / 2 + 0.02, 0.28, rot, 0.9, 'wood');
    K.item('洗手池');
  };
  /* 柜：opt { w, d, h, body, door, glass, doors, vents, name } */
  K.cabinet = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = opt.w || 0.95, d = opt.d || 0.42, h = opt.h || 1.95, body = opt.body || 'white', door = opt.door || 'white';
    bx(body, w, h, d, 0, h / 2, 0);
    if (opt.glass) {
      bx('dsteel', w - 0.1, h - 0.24, 0.02, 0, h / 2, -d / 2 - 0.006);
      for (let i = 1; i <= 4; i++) bx('steel', w - 0.16, 0.025, 0.05, 0, 0.25 + i * (h - 0.5) / 4.4, -d / 2 - 0.02);
      bx('glass', w - 0.14, h - 0.3, 0.012, 0, h / 2, -d / 2 - 0.03);
      bx('dsteel', 0.03, 0.16, 0.03, w / 2 - 0.12, h / 2, -d / 2 - 0.05);
    } else {
      const n = opt.doors || 2;
      for (let i = 0; i < n; i++) {
        const lx = -w / 2 + (i + 0.5) * w / n;
        bx(door, w / n - 0.03, h - 0.08, 0.02, lx, h / 2, -d / 2 - 0.008);
        bx('dsteel', 0.02, 0.14, 0.025, lx + w / n / 2 - 0.08, h / 2, -d / 2 - 0.03);
        if (opt.vents) { bx('dsteel', w / n - 0.16, 0.02, 0.015, lx, h - 0.16, -d / 2 - 0.02); bx('dsteel', w / n - 0.16, 0.02, 0.015, lx, h - 0.22, -d / 2 - 0.02); }
      }
    }
    K.colR(x, z, w / 2 + 0.01, d / 2 + 0.01, rot, h, 'metal');
    K.item(opt.name || (opt.glass ? '药品器械柜' : '储物柜'));
  };
  /* 白色双面药品货架（沿局部 z 长 len） */
  K.medShelf = (x, z, rot = 0, len = 4.4) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const rows = 5, H = 2.05, w = 0.5;
    bx('white', w, H, 0.06, 0, H / 2, len / 2 - 0.03); bx('white', w, H, 0.06, 0, H / 2, -len / 2 + 0.03);
    bx('white', 0.04, H, len - 0.1, 0, H / 2, 0);
    const cols = ['white', 'fabB', 'fabG', 'fabY', 'fabR', 'white', 'fabG', 'fabB'];
    const ci = Math.round(Math.abs(x * 13 + z * 7)) % 7;
    for (let i = 0; i < rows; i++) {
      const y = 0.16 + i * (H - 0.24) / (rows - 1);
      bx('steel', w, 0.03, len - 0.1, 0, y, 0);
      const n = Math.floor(len / 0.3);
      for (let j = 0; j < n; j++) {
        if ((i * 7 + j * 3 + ci) % 5 === 0) continue;
        const lz = -len / 2 + 0.2 + j * 0.29, s = 0.05 + ((i + j * 3 + ci) % 3) * 0.012;
        const hh = 0.1 + ((j + i * 2 + ci) % 4) * 0.03;
        bx(cols[(ci + i * 2 + j) % cols.length], 0.11, hh, s * 2, -0.16, y + 0.015 + hh / 2, lz);
        bx(cols[(ci + i + j * 2 + 3) % cols.length], 0.11, hh, s * 2, 0.16, y + 0.015 + hh / 2, lz);
      }
    }
    K.colR(x, z, w / 2 + 0.01, len / 2, rot, H, 'metal');
    K.item('药品货架');
  };
  /* 医用冷藏柜（玻璃门 + 发光内胆；靠墙侧 = 局部 +z） */
  K.fridge = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = opt.w || 0.72, h = opt.h || 1.9, d = 0.66;
    bx('white', w, h, d, 0, h / 2, 0);
    bx('scrB', w - 0.14, h - 0.36, 0.02, 0, h / 2 + 0.02, -d / 2 + 0.02);
    for (let i = 0; i < 4; i++) bx('steel', w - 0.16, 0.025, d - 0.12, 0, 0.32 + i * 0.38, 0);
    for (let i = 0; i < 4; i++) { const p = L(i % 2 ? 0.12 : -0.12, 0); B.box(i % 2 ? 'fabY' : 'ivbag', 0.12, 0.16, 0.3, p.x, FY + 0.42 + i * 0.38, p.z, rot); }
    bx('glass', w - 0.08, h - 0.2, 0.02, 0, h / 2, -d / 2 - 0.02);
    bx('dsteel', 0.03, 0.3, 0.03, w / 2 - 0.08, h / 2, -d / 2 - 0.05);
    bx('dsteel', w, 0.05, 0.03, 0, h - 0.14, -d / 2 - 0.012);
    bx('scrG', 0.14, 0.05, 0.01, 0, h - 0.14, -d / 2 - 0.03);
    K.colR(x, z, w / 2 + 0.01, d / 2 + 0.01, rot, h, 'metal');
    K.item(opt.name || '医用冷藏柜');
  };
  /* X 光机（拍片机 + 胸片架 + 检查床；局部 +z 为床方向） */
  K.xray = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.9, 0.16, 0.9, 0, 0.08, 0);
    bx('dsteel', 0.5, 0.5, 0.16, 0, 0.4, -0.32);
    bx('steel', 0.16, 1.9, 0.16, 0, 1.1, -0.36);
    bx('white', 0.66, 0.36, 0.24, 0, 1.74, -0.2);
    bx('glass', 0.44, 0.2, 0.02, 0, 1.7, -0.06);
    bx('scrA', 0.12, 0.06, 0.02, -0.2, 1.82, -0.065);
    bx('steel', 0.5, 0.05, 0.05, 0, 1.92, -0.12);
    bx('white', 0.62, 1.7, 0.14, 0, 0.9, 0.46);
    bx('dsteel', 0.5, 0.66, 0.02, 0, 1.2, 0.385);
    bx('steel', 0.5, 0.06, 0.04, 0, 0.08, 0.46);
    bx('white', 0.72, 0.1, 1.8, 0, 0.64, 1.42); bx('mattress', 0.66, 0.07, 1.72, 0, 0.72, 1.42);
    bx('dsteel', 0.4, 0.58, 0.3, 0, 0.3, 1.42); bx('dsteel', 0.5, 0.06, 0.9, 0, 0.03, 1.42);
    const pcol = L(0, 0.9);
    K.colR(x, z, 0.47, 0.5, rot, 1.0, 'metal');
    K.colR(pcol.x, pcol.z, 0.4, 0.92, rot, 0.78, 'metal');
    K.item('数字化 X 光机');
  };
  /* CT（环形机架 + 检查床；局部 +z 为床方向） */
  K.ct = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.5, 1.9, 1.0, 0, 0.95, -0.52);
    bx('dsteel', 0.86, 1.9, 0.4, 0, 0.95, -0.52);
    const ring = L(0, -0.52);
    B.torus('white', 0.6, 0.15, ring.x, FY + 1.05, ring.z, 0, 0, 10, 26);
    B.torus('scrB', 0.6, 0.03, ring.x, FY + 1.05, ring.z, 0, 0, 8, 26);
    bx('white', 0.7, 0.12, 2.0, 0, 0.62, 0.62);
    bx('mattress', 0.64, 0.06, 1.9, 0, 0.71, 0.62);
    bx('dsteel', 0.3, 0.56, 0.5, 0, 0.28, 0.3);
    bx('dsteel', 0.56, 0.05, 1.2, 0, 0.03, 0.6);
    K.colR(x, z, 0.5, 0.85, rot, 2.0, 'metal');
    const pc = L(0, 0.62);
    K.colR(pc.x, pc.z, 0.38, 1.02, rot, 0.78, 'metal');
    K.item('CT 断层扫描仪');
  };
  /* 铅屏风 */
  K.leadScreen = (x, z, rot = 0, w = 1.2, h = 1.9) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, d, p.x, FY + ly, p.z, rot); };
    bx('lead', w, h - 0.35, 0.03, 0, 0.35 + (h - 0.35) / 2, 0);
    bx('dsteel', w + 0.04, 0.05, 0.06, 0, 0.37, 0);
    for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) { bx('dsteel', 0.04, 0.36, 0.04, sx, 0.18, 0); bx('steel', 0.05, 0.05, 0.5, sx, 0.04, 0); }
    bx('red', 0.3, 0.12, 0.035, 0, 1.62, 0);
    K.colR(x, z, w / 2, 0.12, rot, h, 'metal');
    K.item('铅屏风');
  };
  /* 输液躺椅（靠背在局部 +z，人面朝 -z） */
  K.recliner = (x, z, rot = 0, fab = 'fabB') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    bx('dsteel', 0.56, 0.06, 0.6, 0, 0.08, 0);
    bx('steel', 0.12, 0.42, 0.12, 0, 0.3, -0.12);
    bx('dsteel', 0.5, 0.05, 0.8, 0, 0.46, -0.18);
    bx(fab, 0.56, 0.12, 0.82, 0, 0.55, -0.2);
    for (const s of [-1, 1]) {
      bx('steel', 0.06, 0.05, 0.66, s * 0.31, 0.72, -0.2);
      bx('steel', 0.04, 0.22, 0.04, s * 0.31, 0.62, -0.52); bx('steel', 0.04, 0.22, 0.04, s * 0.31, 0.62, 0.12);
      bx('steel', 0.04, 0.34, 0.04, s * 0.22, 0.34, -0.54);
    }
    const bp = L(0, 0.44); B.box(fab, 0.56, 0.86, 0.12, bp.x, FY + 0.92, bp.z, rot, 0.38);
    const hp = L(0, 0.6); B.box('mattress', 0.42, 0.2, 0.1, hp.x, FY + 1.34, hp.z, rot, 0.38);
    const lp = L(0, -0.72); B.box(fab, 0.52, 0.08, 0.4, lp.x, FY + 0.5, lp.z, rot, -0.28);
    K.colR(x, z, 0.33, 0.86, rot, 1.24, 'metal');
    K.item('输液躺椅');
  };
  /* 办公 / 诊桌（操作者坐局部 -z 侧；rot=0 → 桌后靠 +z） */
  K.desk = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = opt.w || 1.7, d = 0.72, h = 0.76;
    bx('cream', w, 0.05, d, 0, h, 0);
    bx('wood', w - 0.12, 0.66, 0.04, 0, 0.4, d / 2 - 0.06);
    bx('white', 0.42, 0.56, d - 0.1, -w / 2 + 0.28, 0.36, 0);
    bx('dsteel', 0.14, 0.03, 0.02, -w / 2 + 0.28, 0.5, -d / 2 + 0.06);
    bx('dsteel', 0.14, 0.03, 0.03, -w / 2 + 0.28, 0.36, -d / 2 + 0.06);
    bx('wood', 0.06, 0.7, d - 0.06, w / 2 - 0.06, 0.36, 0);
    if (!opt.noPC) {
      bx('dsteel', 0.52, 0.36, 0.03, 0.05, h + 0.22, 0.12); bx('black', 0.5, 0.32, 0.03, 0.05, h + 0.22, 0.1);
      bx('scrB', 0.42, 0.25, 0.012, 0.05, h + 0.22, 0.082);
      bx('dsteel', 0.1, 0.04, 0.08, 0.05, h + 0.04, 0.14);
      bx('black', 0.4, 0.02, 0.14, 0.05, h + 0.03, -0.12);
      bx('dsteel', 0.42, 0.015, 0.14, 0.05, h + 0.035, -0.1);
      bx('white', 0.16, 0.02, 0.22, -0.5 + w * 0.1, h + 0.035, -0.08); bx('white', 0.16, 0.015, 0.22, -0.48 + w * 0.1, h + 0.055, -0.07);
      bx('blue', 0.3, 0.05, 0.22, -w / 2 + 0.3, h + 0.05, 0.02); bx('fabY', 0.26, 0.03, 0.2, -w / 2 + 0.3, h + 0.085, 0.02);
    }
    if (opt.lamp) { const p = L(w / 2 - 0.2, 0.2); B.cyl('steel', 0.06, 0.07, 0.02, 10, p.x, FY + h + 0.035, p.z); B.cyl('steel', 0.015, 0.015, 0.3, 8, p.x, FY + h + 0.18, p.z); B.cyl('lampWarm', 0.08, 0.11, 0.1, 10, p.x, FY + h + 0.36, p.z); }
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h + 0.42, 'wood');
    K.item(opt.name || '医生诊桌');
  };
  /* 办公椅（面朝局部 -z） */
  K.officeChair = (x, z, rot = 0, fab = 'fabB') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.5, 0.05, 0.5, 0, 0.07, 0);
    B.cyl('steel', 0.04, 0.04, 0.36, 8, x, FY + 0.27, z);
    bx('dsteel', 0.5, 0.08, 0.48, 0, 0.48, -0.02);
    bx(fab, 0.46, 0.07, 0.44, 0, 0.54, -0.02);
    const bp = L(0, 0.24); B.box(fab, 0.44, 0.5, 0.08, bp.x, FY + 0.88, bp.z, rot, -0.14);
    for (const s of [-1, 1]) { const p = L(s * 0.28, 0); B.box('dsteel', 0.05, 0.04, 0.3, p.x, FY + 0.7, p.z, rot); }
    K.colR(x, z, 0.27, 0.27, rot, 0.9, 'metal');
    K.item('办公椅');
  };
  /* 轮椅 */
  K.wheelchair = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.48, 0.04, 0.46, 0, 0.5, 0);
    bx('fabB', 0.46, 0.06, 0.44, 0, 0.55, 0);
    const bp = L(0, 0.23); B.box('dsteel', 0.46, 0.44, 0.04, bp.x, FY + 0.86, bp.z, rot, -0.1);
    bx('fabB', 0.42, 0.36, 0.03, 0, 0.87, 0.21);
    for (const s of [-1, 1]) {
      const p = L(s * 0.29, 0.06);
      B.torus('rubber', 0.28, 0.035, p.x, FY + 0.31, p.z, 0, rot + Math.PI / 2, 8, 18);
      B.torus('steel', 0.2, 0.015, p.x, FY + 0.31, p.z, 0, rot + Math.PI / 2, 6, 14);
      const f = L(s * 0.24, -0.22); B.cyl('rubber', 0.075, 0.075, 0.04, 10, f.x, FY + 0.075, f.z, 0, Math.PI / 2, rot);
      const a = L(s * 0.3, 0.2); B.box('dsteel', 0.04, 0.04, 0.34, a.x, FY + 0.74, a.z, rot);
      const st = L(s * 0.24, -0.22); bx('steel', 0.03, 0.26, 0.03, s * 0.24, 0.22, -0.22);
      const ft = L(s * 0.17, -0.42); B.box('dsteel', 0.13, 0.025, 0.07, ft.x, FY + 0.14, ft.z, rot);
      bx('steel', 0.03, 0.03, 0.26, s * 0.24, 0.12, -0.3);
    }
    K.colR(x, z, 0.36, 0.42, rot, 1.0, 'metal');
    K.item('轮椅');
  };
  /* 饮水机 */
  K.water = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.36, 0.95, 0.34, 0, 0.48, 0);
    bx('dsteel', 0.3, 0.12, 0.03, 0, 0.84, -0.176); bx('scrR', 0.04, 0.04, 0.02, -0.07, 0.86, -0.2); bx('scrB', 0.04, 0.04, 0.02, 0.07, 0.86, -0.2);
    bx('dsteel', 0.3, 0.1, 0.06, 0, 0.7, -0.17);
    B.cyl('ivbag', 0.13, 0.13, 0.34, 12, x, FY + 1.15, z);
    K.colR(x, z, 0.2, 0.19, rot, 1.34, 'metal');
    K.item('饮水机');
  };
  /* 自动售货机（正面 = 局部 -z） */
  K.vending = (x, z, rot = 0, body = 'red') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx(body, 0.98, 1.92, 0.76, 0, 0.96, 0);
    bx('black', 0.8, 1.12, 0.03, -0.04, 1.18, -0.39);
    const cols = ['scrR', 'scrB', 'scrG', 'scrA', 'scrB', 'scrR'];
    for (let r = 0; r < 4; r++) { bx('glass', 0.78, 0.02, 0.03, -0.04, 0.68 + r * 0.28, -0.4); for (let c = 0; c < 6; c++) bx(cols[(r + c) % 6], 0.08, 0.19, 0.03, -0.35 + c * 0.125, 0.8 + r * 0.28, -0.395); }
    bx('scrB', 0.16, 0.1, 0.02, 0.32, 1.05, -0.392); bx('lampOn', 0.86, 0.05, 0.03, -0.04, 1.82, -0.39);
    bx('dsteel', 0.6, 0.18, 0.04, -0.06, 0.34, -0.38); bx('black', 0.5, 0.08, 0.05, -0.06, 0.36, -0.4);
    K.colR(x, z, 0.5, 0.4, rot, 1.94, 'metal');
    K.item('自动售货机');
  };
  /* 自助挂号缴费机（正面 = 局部 -z） */
  K.kiosk = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    bx('white', 0.62, 1.5, 0.42, 0, 0.75, 0);
    bx('teal', 0.66, 0.12, 0.46, 0, 1.5, 0);
    const sp = L(0, -0.28); B.box('dsteel', 0.54, 0.44, 0.08, sp.x, FY + 1.24, sp.z, rot, 0.42);
    const sp2 = L(0, -0.325); B.box('scrB', 0.46, 0.36, 0.02, sp2.x, FY + 1.26, sp2.z, rot, 0.42);
    bx('dsteel', 0.3, 0.04, 0.16, 0, 0.98, -0.24);
    bx('scrG', 0.14, 0.08, 0.02, 0.14, 1.36, -0.1);
    bx('black', 0.2, 0.03, 0.02, -0.14, 0.78, -0.215);
    K.colR(x, z, 0.34, 0.24, rot, 1.56, 'metal');
    K.item('自助挂号缴费机');
  };
  /* 壁挂电视（rot：屏幕朝向；rot 0 → 朝 +z 南） */
  K.tv = (x, y, z, rot = 0, w = 1.5) => {
    B.box('black', w + 0.06, w * 0.58 + 0.06, 0.07, x, y, z, rot);
    const c = Math.cos(rot), s = Math.sin(rot);
    const fx = x + s * 0.048, fz = z + c * 0.048;
    B.box('scrB', w * 0.94, w * 0.5, 0.012, fx, y, fz, rot);
    B.box('scrG', w * 0.3, w * 0.08, 0.014, fx, y - w * 0.16, fz, rot);
    B.box('white', w * 0.5, w * 0.1, 0.014, fx, y + w * 0.08, fz, rot);
    K.item('壁挂电视');
  };
  /* 隔帘（吊轨 + 半透明帘布；长 > 1.6m 时带碰撞） */
  K.curtain = (x0, z0, x1, z1, h = 2.75) => {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
    B.box('steel', 0.04, 0.04, len, mx, FY + h + 0.02, mz, ang);
    B.box('curtain', 0.03, h - 0.35, len - 0.06, mx, FY + 0.19 + (h - 0.35) / 2, mz, ang);
    B.box('white', 0.05, 0.1, len - 0.04, mx, FY + h - 0.02, mz, ang);
    if (len > 1.6) {
      const hw = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? len / 2 : 0.1, hd = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0.1 : len / 2;
      K.col(mx - hw, mz - hd, mx + hw, mz + hd, h, 'wood');
    }
    K.item('医用隔帘');
  };
  /* 壁挂观片灯（rot：朝外；rot 0 → 朝 +z） */
  K.viewBox = (x, y, z, rot = 0, w = 0.9) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    B.box('white', w + 0.06, 0.66, 0.07, x, y, z, rot);
    B.box('scrB', w, 0.54, 0.012, x + s * 0.042, y, z + c * 0.042, rot);
    B.box('black', w * 0.3, 0.36, 0.014, x + s * 0.048 - c * w * 0.22, y, z + c * 0.048 + s * w * 0.22, rot);
    K.item('观片灯');
  };
  /* 身高体重秤 */
  K.scale = (x, z, rot = 0) => {
    B.box('white', 0.44, 0.12, 0.5, x, FY + 0.06, z, rot);
    B.box('dsteel', 0.36, 0.03, 0.14, x, FY + 0.13, z, rot);
    B.cyl('steel', 0.12, 0.12, 0.02, 12, x, FY + 0.025, z);
    const c = Math.cos(rot), s = Math.sin(rot);
    B.cyl('steel', 0.02, 0.02, 1.3, 8, x - s * 0.24, FY + 0.65, z - c * 0.24);
    B.box('white', 0.34, 0.14, 0.05, x - s * 0.24, FY + 1.24, z - c * 0.24, rot);
    B.box('scrG', 0.26, 0.08, 0.012, x - s * 0.26, FY + 1.24, z - c * 0.26, rot);
    K.colR(x, z, 0.24, 0.27, rot, 0.16, 'metal');
    K.item('身高体重秤');
  };
  /* 绿植盆栽 */
  K.plant = (x, z, big = false) => {
    const s = big ? 1.25 : 0.9;
    B.cyl('concreteD', 0.24 * s, 0.18 * s, 0.42 * s, 12, x, FY + 0.21 * s, z);
    B.cyl('dwood', 0.22 * s, 0.22 * s, 0.04, 12, x, FY + 0.42 * s, z);
    B.cyl('trunk', 0.04 * s, 0.05 * s, 0.6 * s, 6, x, FY + 0.72 * s, z);
    B.sphere('leaf', 0.36 * s, x, FY + 1.2 * s, z, 8, 6, 1.15);
    B.sphere('bush', 0.26 * s, x + 0.18 * s, FY + 1.05 * s, z + 0.08, 7, 5);
    B.sphere('leaf', 0.24 * s, x - 0.16 * s, FY + 0.98 * s, z - 0.12, 7, 5);
    K.col(x - 0.24 * s, z - 0.24 * s, x + 0.24 * s, z + 0.24 * s, 0.5 * s, 'wood');
    K.item('绿植盆栽');
  };
  /* 医用废物桶 */
  K.bin = (x, z, rot = 0, col = 'fabY') => {
    B.box(col, 0.36, 0.56, 0.32, x, FY + 0.28, z, rot);
    B.box('dsteel', 0.38, 0.05, 0.34, x, FY + 0.58, z, rot);
    B.box('dsteel', 0.22, 0.03, 0.05, x, FY + 0.06, z, rot);
    B.box('red', 0.3, 0.12, 0.012, x + Math.sin(rot) * 0.165, FY + 0.4, z + Math.cos(rot) * 0.165, rot);
    K.colR(x, z, 0.2, 0.18, rot, 0.6, 'wood');
    K.item('医用废物桶');
  };
  /* 候诊排椅（沿局部 x 排 n 座，靠背在 +z） */
  K.bench = (x, z, rot = 0, n = 4, col = 'fabB') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const w = n * 0.62;
    bx('steel', w, 0.07, 0.1, 0, 0.36, 0);
    for (const s of [-1, 1]) { bx('dsteel', 0.07, 0.42, 0.44, s * (w / 2 - 0.14), 0.21, 0); bx('dsteel', 0.06, 0.5, 0.08, s * (w / 2 - 0.14), 0.62, 0.23); }
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + 0.31 + i * 0.62;
      bx(col, 0.54, 0.05, 0.44, lx, 0.44, -0.02);
      bx(col, 0.54, 0.44, 0.05, lx, 0.68, 0.22, -0.12);
    }
    K.colR(x, z, w / 2 + 0.03, 0.3, rot, 0.9, 'metal');
    K.item('候诊排椅');
  };
  /* 诊台 / 柜台（正面 = 局部 -z，操作者在 -z 侧） */
  K.counter = (x, z, rot = 0, w = 3.2, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, d, p.x, FY + ly, p.z, rot); };
    const d = opt.d || 0.8, h = opt.h || 1.08;
    bx(opt.body || 'cream', w, h, d, 0, h / 2, 0);
    bx(opt.top || 'wood', w + 0.1, 0.06, d + 0.14, 0, h + 0.03, 0);
    bx('teal', w - 0.1, 0.16, 0.03, 0, 0.72, -d / 2 - 0.016);
    if (opt.glass) {
      bx('steel', w - 0.1, 0.06, 0.06, 0, h + 0.42, 0.1);
      bx('glass', w - 0.16, 0.5, 0.03, 0, h + 0.22, 0.1);
      for (const sx of [-w / 2 + 0.1, w / 2 - 0.1, 0]) bx('steel', 0.05, 0.82, 0.05, sx, h + 0.45, 0.1);
      bx('glass', w - 0.1, 0.04, 0.6, 0, h + 0.05, -0.22);
    }
    if (opt.pc) { for (const sx of opt.pc) { bx('dsteel', 0.46, 0.32, 0.03, sx, h + 0.28, 0.12); bx('scrB', 0.38, 0.24, 0.014, sx, h + 0.28, 0.1); bx('dsteel', 0.1, 0.04, 0.08, sx, h + 0.09, 0.14); bx('black', 0.36, 0.02, 0.13, sx, h + 0.07, -0.08); } }
    if (opt.sign) { const p = L(0, 0.1); const yy = opt.signY || (h + 1.02); B.box('teal', w * 0.62, 0.4, 0.07, p.x, FY + yy, p.z, rot); B.box('white', w * 0.56, 0.3, 0.02, p.x, FY + yy, p.z - 0.04, rot); }
    K.colR(x, z, w / 2 + 0.05, d / 2 + 0.06, rot, h + 0.06, 'wood');
    K.item(opt.name || '诊台');
  };
  /* 病区治疗台（低柜 + 台面 + 药品筐；正面 = 局部 -z） */
  K.workTop = (x, z, rot = 0, w = 2.2) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, d, p.x, FY + ly, p.z, rot); };
    bx('white', w, 0.84, 0.56, 0, 0.42, 0);
    bx('steel', w + 0.04, 0.05, 0.6, 0, 0.865, 0);
    const n = Math.floor(w / 0.5);
    for (let i = 0; i < n; i++) { const lx = -w / 2 + 0.25 + i * 0.5; bx('dsteel', 0.44, 0.02, 0.02, lx, 0.6, -0.29); bx('dsteel', 0.44, 0.02, 0.02, lx, 0.36, -0.29); }
    bx('steel', 0.36, 0.04, 0.3, -w / 2 + 0.3, 0.91, 0.02); bx('steel', 0.36, 0.04, 0.3, -w / 2 + 0.74, 0.91, 0.02);
    bx('ivbag', 0.14, 0.16, 0.14, -w / 2 + 0.3, 1.01, 0.02); bx('fabY', 0.12, 0.14, 0.12, -w / 2 + 0.74, 1.0, 0.02);
    if (w > 1.9) { bx('white', 0.3, 0.26, 0.24, w / 2 - 0.3, 1.02, 0.04); bx('scrG', 0.16, 0.05, 0.012, w / 2 - 0.3, 1.09, -0.085); }
    K.colR(x, z, w / 2 + 0.02, 0.31, rot, 0.95, 'wood');
    K.item('治疗台');
  };
  /* 微量输液泵（立柱式） */
  K.pump = (x, z) => {
    B.cyl('steel', 0.1, 0.12, 0.03, 8, x, FY + 0.02, z);
    B.cyl('steel', 0.015, 0.015, 1.3, 6, x, FY + 0.66, z);
    B.box('white', 0.18, 0.22, 0.14, x, FY + 1.12, z);
    B.box('scrG', 0.11, 0.06, 0.012, x, FY + 1.17, z - 0.076);
    B.box('dsteel', 0.05, 0.04, 0.14, x, FY + 1.06, z - 0.02);
    K.col(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 1.3, 'metal');
    K.item('微量输液泵');
  };
  return K;
}

/* ═══════════════════════ 主入口 ═══════════════════════ */
export function buildHospital(m) {
  if (!m || m.hospital) return m && m.hospital;
  const group = m.group || m.scene;

  /* ── 外壳：可进入建筑（外墙 / 地板 / 天花 / 室内灯配置 / 北门 / 招牌 / 碰撞 / 雷达） ── */
  m._enterableBuilding({
    x0: X0, z0: Z0, x1: X1, z1: Z1, h: HH, name: HOSP_INFO.name, sub: 'COASTAL GENERAL HOSPITAL · 三甲 · 急诊 24H',
    accent: ACCENT, facade: 0xdde6ec, doorSide: 'north', doorPos: DOOR_X, light: false,
    shopStyle: { floor: 'linoleum', ceil: 'acoustic', lamp: 'panel', light: 0xeaf6ff },
    props: [],
  });
  const bld = m.buildings[m.buildings.length - 1] || { x0: X0, z0: Z0, x1: X1, z1: Z1, h: HH, name: HOSP_INFO.name };

  const B = new Builder();
  const K = makeKit(m, B);

  /* ── 房间登记 ── */
  const rooms = [];
  const mkRoom = (id, name, en, x0, x1, z0, z1) => { const r = { id, name, en, x0, x1, z0, z1, items: [], loot: [], npcs: [] }; rooms.push(r); return r; };
  const R = {
    lobby:     mkRoom('lobby', '门诊大厅', 'OUTPATIENT HALL', RL[0], RL[1], RZM[0], RZM[1]),
    er:        mkRoom('er', '急诊抢救室', 'EMERGENCY RESUS', RW[0], RW[1], RZN[0], RZN[1]),
    infusion:  mkRoom('infusion', '输液室', 'INFUSION ROOM', RW[0], RW[1], RZM[0], RZM[1]),
    or:        mkRoom('or', '手术室', 'OPERATING ROOM', RW[0], RW[1], RZS[0], RZS[1]),
    pharmacy:  mkRoom('pharmacy', '药房', 'PHARMACY', RE[0], RE[1], RZN[0], RZN[1]),
    lab:       mkRoom('lab', '检验科', 'CLINICAL LAB', RE[0], RE[1], RZM[0], RZM[1]),
    radiology: mkRoom('radiology', '放射科', 'RADIOLOGY', RE[0], RE[1], RZS[0], RZS[1]),
    clinic1:   mkRoom('clinic1', '门诊诊室①', 'CONSULT ROOM 1', -305.88, -293.11, RZS[0], RZS[1]),
    clinic2:   mkRoom('clinic2', '门诊诊室②', 'CONSULT ROOM 2', -292.89, -280.11, RZS[0], RZS[1]),
    ward:      mkRoom('ward', '住院病房', 'INPATIENT WARD', -279.89, -267.11, RZS[0], RZS[1]),
    icu:       mkRoom('icu', '重症监护室', 'INTENSIVE CARE UNIT', -266.89, -254.12, RZS[0], RZS[1]),
    corridor:  mkRoom('corridor', '门诊走廊', 'MAIN CORRIDOR', RW[0], RE[1], RZC[0], RZC[1]),
  };
  R.lobby.z1 = RZM[1]; R.lobby.z0 = RZN[0];

  /* ── 室内隔墙（含门洞过梁 + 碰撞） ── */
  const wallRun = (axis, pos, a0, a1, openings, Tw = T) => {
    const half = Tw / 2;
    const ops = openings.slice().sort((p, q) => p.a - q.a);
    let cur = a0; const segs = [];
    for (const o of ops) { if (o.a > cur + 0.01) segs.push([cur, o.a]); cur = Math.max(cur, o.b); }
    if (a1 > cur + 0.01) segs.push([cur, a1]);
    const put = (s, e, y0, y1, key) => {
      if (e - s < 0.02 || y1 - y0 < 0.02) return;
      const w = axis === 'x' ? Tw : e - s, d = axis === 'x' ? e - s : Tw;
      const cxp = axis === 'x' ? pos : (s + e) / 2, czp = axis === 'x' ? (s + e) / 2 : pos;
      B.box(key, w, y1 - y0, d, cxp, (y0 + y1) / 2, czp);
    };
    for (const [s, e] of segs) {
      put(s, e, FY, FY + 1.05, 'wallBase');
      put(s, e, FY + 1.05, YC, 'wall');
      if (axis === 'x') m.addBox(pos - half, FY, s, pos + half, YC, e, 'concrete');
      else m.addBox(s, FY, pos - half, e, YC, pos + half, 'concrete');
    }
    for (const o of ops) {
      const top = o.pass ? (o.top || FY + 2.85) : FY + DH;
      put(o.a, o.b, top, YC, 'wall');
      if (axis === 'x') m.addBox(pos - half, top, o.a, pos + half, YC, o.b, 'concrete');
      else m.addBox(o.a, top, pos - half, o.b, YC, pos + half, 'concrete');
    }
  };
  const DOOR_W = 2.0, DW2 = DOOR_W / 2;
  const corrGap = { a: ZC0 - T / 2, b: ZC1 + T / 2, pass: true, top: FY + 2.85 };
  wallRun('x', WXW, ZT, ZB, [corrGap, { a: 337.3 - DW2, b: 337.3 + DW2 }, { a: 346.5 - DW2, b: 346.5 + DW2 }]);
  wallRun('x', WXE, ZT, ZB, [corrGap, { a: 337.3 - DW2, b: 337.3 + DW2 }, { a: 346.5 - DW2, b: 346.5 + DW2 }]);
  wallRun('z', ZM, XL, WXW - T / 2, []);
  wallRun('z', ZM, WXE + T / 2, XR, []);
  wallRun('z', ZC0, XL, WXW - T / 2, []);
  wallRun('z', ZC0, WXE + T / 2, XR, []);
  const southDoors = [[-314.5, 'or'], [-299.5, 'clinic1'], [-286.5, 'clinic2'], [-273.5, 'ward'], [-260.5, 'icu'], [-245.5, 'radiology']];
  wallRun('z', ZC1, XL, XR, southDoors.map(d => ({ a: d[0] - DW2, b: d[0] + DW2 })));
  for (const sx of [-293, -280, -267]) wallRun('x', sx, ZC1 + T / 2, ZB, [], 0.22);

  /* ── 门：钢门框 + 滑到一旁的玻璃门扇 + 门牌 ── */
  const plaque = (text, x, y, z, rot, sub = '', acc = ACCENT) => {
    try { const p = m._signPlane(text, acc, 2.5, 0.56, sub, false); p.position.set(x, y, z); p.rotation.y = rot; group.add(p); } catch (e) {}
  };
  const doorSet = (axis, pos, c, slid = 1) => {
    const Tw = T + 0.06;
    if (axis === 'x') {
      for (const s of [-1, 1]) B.box('dsteel', Tw, DH + 0.08, 0.09, pos, FY + (DH + 0.08) / 2, c + s * (DW2 + 0.035));
      B.box('dsteel', Tw, 0.1, DOOR_W + 0.16, pos, FY + DH + 0.05, c);
      B.box('glass', 0.04, DH - 0.1, DOOR_W - 0.06, pos + 0.15, FY + 0.03 + (DH - 0.1) / 2, c + slid * (DOOR_W + 0.12));
      B.box('dsteel', 0.05, 0.5, 0.04, pos + 0.15, FY + 1.15, c + slid * (DOOR_W / 2 + 0.2));
      B.box('greenExit', 0.03, 0.14, 0.34, pos - Tw / 2 - 0.02, FY + DH + 0.24, c);
    } else {
      for (const s of [-1, 1]) B.box('dsteel', 0.09, DH + 0.08, Tw, c + s * (DW2 + 0.035), FY + (DH + 0.08) / 2, pos);
      B.box('dsteel', DOOR_W + 0.16, 0.1, Tw, c, FY + DH + 0.05, pos);
      B.box('glass', DOOR_W - 0.06, DH - 0.1, 0.04, c + slid * (DOOR_W + 0.12), FY + 0.03 + (DH - 0.1) / 2, pos - 0.15);
      B.box('dsteel', 0.04, 0.5, 0.05, c + slid * (DOOR_W / 2 + 0.2), FY + 1.15, pos - 0.15);
      B.box('greenExit', 0.34, 0.14, 0.03, c, FY + DH + 0.24, pos + Tw / 2 + 0.02);
    }
  };
  doorSet('x', WXW, 337.3, 1); doorSet('x', WXW, 346.5, 1);
  doorSet('x', WXE, 337.3, -1); doorSet('x', WXE, 346.5, -1);
  plaque('急诊抢救室', WXW + T / 2 + 0.035, 2.9, 337.3, Math.PI / 2, 'EMERGENCY · RESUSCITATION');
  plaque('输液室', WXW + T / 2 + 0.035, 2.9, 346.5, Math.PI / 2, 'INFUSION · 输液治疗中心');
  plaque('药房', WXE - T / 2 - 0.035, 2.9, 337.3, -Math.PI / 2, 'PHARMACY · 24H 发药窗口');
  plaque('检验科', WXE - T / 2 - 0.035, 2.9, 346.5, -Math.PI / 2, 'CLINICAL LABORATORY');
  const doorName = { or: ['手术室', 'OPERATING THEATRE · 洁净区'], clinic1: ['门诊诊室①', 'CONSULTATION 1 · 内科'], clinic2: ['门诊诊室②', 'CONSULTATION 2 · 外科'],
    ward: ['住院病房', 'INPATIENT WARD · 4 床'], icu: ['重症监护室', 'ICU · 重症医学科'], radiology: ['放射科', 'RADIOLOGY · X-RAY / CT'] };
  for (const [dx, id] of southDoors) {
    doorSet('z', ZC1, dx, -1);
    plaque(doorName[id][0], dx, 2.9, ZC1 - T / 2 - 0.035, Math.PI, doorName[id][1]);
  }

  /* ══════════════════════════════════════════════════════════════
   *  ① 门诊大厅
   * ══════════════════════════════════════════════════════════════ */
  {
    const r = R.lobby; K.room = r;
    // 分诊台（正面朝北 = 患者方向；护士在南侧）
    K.counter(-287.4, 336.2, Math.PI, 4.4, { body: 'white', top: 'teal', pc: [-1.5, 0.2], sign: true, name: '分诊台', h: 1.08 });
    B.box('red', 0.5, 0.5, 0.04, -287.4, FY + 1.06, 335.77); B.box('white', 0.34, 0.09, 0.04, -287.4, FY + 1.06, 335.74); B.box('white', 0.09, 0.34, 0.04, -287.4, FY + 1.06, 335.74);
    K.item('分诊台红十字');
    // 挂号收费柜台（靠北墙，玻璃窗，财务在后）
    K.counter(-300.4, 331.9, 0, 5.6, { body: 'cream', top: 'wood', glass: true, pc: [-1.8, 0.2, 1.7], name: '挂号收费处', h: 1.08 });
    K.cabinet(-305.62, 335.2, -Math.PI / 2, { name: '财务档案柜', glass: false, doors: 2, w: 0.95, h: 1.9 });
    // 候诊排椅 3 排 × 5 座（朝北面向分诊台）
    K.bench(-301.6, 339.8, Math.PI, 5, 'fabB');
    K.bench(-301.6, 341.6, Math.PI, 5, 'fabB');
    K.bench(-301.6, 343.4, Math.PI, 5, 'fabB');
    // 输液区（大厅东侧 3 列 × 2 排 = 6 张躺椅 + 输液架）
    for (const cx of [-272.6, -268.8, -265.0]) {
      K.recliner(cx, 341.5, Math.PI, 'fabG'); K.iv(cx + 0.56, 341.4, { side: -1 });
      K.recliner(cx, 344.5, Math.PI, 'fabB'); K.iv(cx + 0.56, 344.4, { side: -1, pump: cx > -266 });
    }
    // 护士站（朝南面向大厅）
    K.counter(-261.0, 347.9, Math.PI, 3.0, { body: 'white', top: 'teal', pc: [-0.8], name: '护士站', h: 1.08 });
    B.box('teal', 1.8, 0.36, 0.05, -261.0, FY + 2.55, 347.9); B.box('white', 1.5, 0.24, 0.02, -261.0, FY + 2.55, 347.86);
    r.items.push('护士站吊牌');
    // 药房发药窗口（东墙大厅侧）
    K.counter(-255.02, 333.8, Math.PI / 2, 4.2, { body: 'cream', top: 'white', glass: true, name: '药房发药窗', h: 1.06, d: 0.6 });
    B.box('teal', 0.08, 0.46, 3.6, -254.05, FY + 2.55, 333.8); B.box('white', 0.02, 0.3, 3.2, -254.0, FY + 2.55, 333.8);
    r.items.push('药房窗口招牌');
    // 自助挂号缴费机 ×2（入口两侧）
    K.kiosk(-276.4, 330.72, Math.PI); K.kiosk(-273.9, 330.72, Math.PI);
    // 饮水机 / 垃圾桶 / 盆栽 / 轮椅 / 导医指示牌
    K.water(-297.0, 330.86, Math.PI);
    K.bin(-297.0, 348.3, 0); K.bin(-305.2, 339.0, Math.PI / 2, 'fabG');
    K.plant(-305.1, 331.15, true); K.plant(-254.85, 348.35, true); K.plant(-288.2, 348.5); K.plant(-259.6, 336.4); K.plant(-259.6, 340.2);
    K.wheelchair(-283.6, 331.6, Math.PI / 2);
    B.cyl('steel', 0.03, 0.03, 1.5, 8, -271.6, FY + 0.75, 331.5); B.box('teal', 0.9, 0.56, 0.05, -271.6, FY + 1.55, 331.5); B.box('white', 0.78, 0.42, 0.02, -271.6, FY + 1.55, 331.47);
    K.col(-272.1, 331.3, -271.1, 331.7, 1.85, 'metal'); K.item('导医指示牌');
    // 挂号台前隔离带
    for (const bx of [-303.4, -300.4, -297.4]) { B.cyl('steel', 0.03, 0.04, 0.92, 8, bx, FY + 0.46, 335.0); B.cyl('dsteel', 0.14, 0.16, 0.04, 10, bx, FY + 0.02, 335.0); }
    B.box('red', 2.9, 0.03, 0.03, -300.4, FY + 0.88, 335.0); K.item('排队隔离带');
    // 地面红十字标识（贴花）
    try {
      const tex = m._decalTex('hosp_redcross', 512, 512, (g) => {
        g.clearRect(0, 0, 512, 512);
        g.fillStyle = 'rgba(196,55,60,0.85)'; g.fillRect(206, 86, 100, 340); g.fillRect(86, 206, 340, 100);
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 10; g.strokeRect(86, 206, 340, 100); g.strokeRect(206, 86, 100, 340);
      });
      const mm = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      mm.rotation.x = -Math.PI / 2; mm.position.set(-280, FY + 0.012, 336.6); group.add(mm);
      r.items.push('地面红十字标识');
    } catch (e) {}
    // 大厅↔走廊交界吊挂导视牌
    B.box('dsteel', 0.06, 0.34, 0.06, -280, YC - 0.17, 349.2);
    B.box('teal', 1.9, 0.34, 0.06, -280, YC - 0.5, 349.2); B.box('white', 1.6, 0.22, 0.02, -280, YC - 0.5, 349.16);
    r.items.push('吊挂导视牌');
  }

  /* ── ② 急诊抢救室 ── */
  {
    const r = R.er; K.room = r;
    K.bed(-320.6, 332.7, Math.PI / 2, 'fabR'); K.monitor(-319.0, 331.3, 0.5); K.iv(-319.2, 334.2, { pump: true }); K.sideTable(-321.6, 331.3, 0);
    K.bed(-315.4, 332.7, Math.PI / 2, 'fabR'); K.monitor(-313.9, 331.3, -0.3); K.iv(-314.2, 334.2, { pump: true }); K.sideTable(-316.5, 331.3, 0);
    K.bed(-321.0, 337.3, Math.PI / 2, 'fabB'); K.monitor(-319.3, 338.7, 0.4);
    K.crashCart(-309.2, 331.5, 0); K.defib(-311.7, 331.5, 0);
    K.o2(-322.6, 335.3); K.o2(-322.6, 336.1); K.o2(-307.2, 335.6);
    K.cabinet(-307.1, 331.6, Math.PI / 2, { name: '抢救室器械柜', glass: true, w: 1.1, h: 1.9 });
    K.cabinet(-307.1, 338.95, Math.PI / 2, { name: '抢救药品柜', glass: false, vents: true, w: 0.9, h: 1.9, body: 'white' });
    K.scrub(-311.6, 339.6, 0, { w: 1.0 });
    K.bin(-309.2, 333.2, 0, 'fabY');
    K.tv(-318.0, FY + 2.45, 330.44, 0, 1.4);
    K.leadScreen(-311.5, 335.5, Math.PI / 2, 1.4, 1.9);
    B.box('white', 11.0, 0.16, 0.06, -315.4, FY + 1.55, 330.36); K.item('床头医疗设备带');
  }

  /* ── ③ 输液室 ── */
  {
    const r = R.infusion; K.room = r;
    for (const cx of [-320.8, -317.8, -314.8, -311.8]) {
      K.recliner(cx, 342.2, Math.PI, 'fabG'); K.iv(cx + 0.62, 342.1, { side: -1 });
      K.recliner(cx, 345.4, Math.PI, 'fabB'); K.iv(cx + 0.62, 345.3, { side: -1, pump: cx > -315 });
    }
    K.workTop(-309.2, 340.8, 0, 2.0);
    K.scrub(-306.45, 342.6, Math.PI / 2, { w: 0.9, noMirror: true });
    K.cabinet(-307.2, 344.6, Math.PI / 2, { name: '输液药品柜', glass: true, w: 1.0 });
    K.cabinet(-307.2, 348.3, Math.PI / 2, { name: '被服柜', vents: true, doors: 2, w: 1.0, h: 1.9 });
    K.bin(-309.0, 341.9, 0, 'fabR');
    K.water(-308.6, 348.7, 0);
    K.plant(-322.9, 348.4); K.plant(-310.6, 340.4);
    K.tv(-316.4, FY + 2.6, 340.18, Math.PI, 1.6);
    K.curtain(-322.6, 343.8, -311.0, 343.8, 2.7);
    B.box('white', 9.5, 0.08, 0.05, -316.2, FY + 1.35, 340.16); B.box('scrG', 0.05, 0.05, 0.02, -316.2, FY + 1.35, 340.13);
    K.item('床头呼叫条');
  }

  /* ── ④ 手术室 ── */
  {
    const r = R.or; K.room = r;
    K.opTable(-315.2, 361.6, Math.PI / 2);
    K.surgLight(-315.2, FY + 2.52, 361.6, 0, 0);
    K.surgLight(-315.2, FY + 2.62, 361.6, Math.PI, 0.95);
    K.anesthesia(-312.9, 357.4, 0);
    K.instrTable(-311.4, 361.0, Math.PI / 2, 0.92);
    K.instrTable(-318.6, 362.6, 0, 0.9);
    K.instrTable(-318.8, 364.4, 0, 0.98);
    K.cabinet(-307.1, 363.3, Math.PI / 2, { name: '手术器械柜', glass: true, w: 1.3, h: 1.95 });
    K.cabinet(-307.1, 366.6, Math.PI / 2, { name: '敷料柜', vents: true, doors: 2, w: 1.1, h: 1.95 });
    K.scrub(-311.6, 353.61, Math.PI, { w: 0.95 }); K.scrub(-309.2, 353.61, Math.PI, { w: 0.95 });
    K.o2(-322.9, 355.6); K.o2(-322.9, 358.4);
    K.defib(-311.4, 365.4, 0);
    K.crashCart(-321.6, 368.6, Math.PI);
    K.viewBox(-319.6, FY + 1.95, 353.39, 0, 0.9);
    K.bin(-309.6, 363.6, 0, 'fabR'); K.bin(-309.6, 365.0, 0, 'fabY');
    K.cabinet(-322.4, 367.4, -Math.PI / 2, { name: '麻醉药品保险柜', doors: 1, body: 'dsteel', door: 'dsteel', w: 0.7, h: 1.3, d: 0.55 });
    B.box('scrA', 0.02, 0.06, 0.16, -322.09, FY + 1.1, 367.4); r.items.push('保险柜密码屏');
    K.viewBox(-323.62, FY + 1.9, 361.0, Math.PI / 2, 1.0);
    B.cyl('dsteel', 0.26, 0.26, 0.06, 18, -309.0, FY + 2.75, 353.41, Math.PI / 2);
    B.cyl('white', 0.22, 0.22, 0.02, 18, -309.0, FY + 2.75, 353.45, Math.PI / 2);
    B.box('black', 0.02, 0.15, 0.014, -309.0, FY + 2.81, 353.47); B.box('black', 0.1, 0.02, 0.014, -308.96, FY + 2.75, 353.47);
    K.item('挂钟');
    B.cyl('steel', 0.1, 0.1, 0.3, 10, -315.2, YC - 0.16, 361.6);
    K.item('无影灯吊臂');
  }

  /* ── ⑤ 药房 ── */
  {
    const r = R.pharmacy; K.room = r;
    for (const sx of [-250.6, -247.4, -244.2, -241.0]) K.medShelf(sx, 333.9, 0, 4.6);
    K.counter(-252.85, 334.2, -Math.PI / 2, 3.6, { body: 'white', top: 'white', name: '发药台', h: 1.06, d: 0.7 });
    B.box('dsteel', 0.05, 0.6, 1.0, -252.4, FY + 1.42, 334.2); B.box('scrB', 0.02, 0.3, 0.5, -252.36, FY + 1.46, 334.2);
    K.item('发药台电脑');
    K.fridge(-252.6, 331.2, Math.PI, { name: '疫苗冷藏柜' }); K.fridge(-251.5, 331.2, Math.PI, { name: '疫苗冷藏柜' }); K.fridge(-242.3, 331.2, Math.PI, { name: '药品冷藏柜' });
    // 南侧横廊（z 336.2..339.8）保持 ≥1.4m 通行：办公桌 / 治疗台 / 档案柜全部贴南墙
    K.desk(-248.9, 339.45, 0, { name: '药师办公桌', lamp: true, w: 1.5 });
    K.officeChair(-248.9, 338.05, Math.PI, 'fabG');
    K.cabinet(-237.1, 335.2, Math.PI / 2, { name: '药品账册柜', w: 0.9 });
    K.cabinet(-237.0, 337.9, Math.PI / 2, { name: '贵重药品保险柜', body: 'dsteel', door: 'dsteel', doors: 1, w: 0.75, h: 1.2, d: 0.55 });
    B.box('scrA', 0.02, 0.06, 0.16, -236.70, FY + 1.02, 337.9); r.items.push('保险柜密码屏');
    K.cabinet(-239.6, 339.65, 0, { name: '处方档案柜', w: 1.4, doors: 3, h: 1.9 });
    K.bin(-253.5, 331.0, 0, 'fabY');
    K.workTop(-245.4, 339.55, 0, 2.0);
    K.plant(-237.2, 332.0);
  }

  /* ── ⑥ 检验科 ── */
  {
    const r = R.lab; K.room = r;
    K.workTop(-245.2, 344.4, 0, 9.0);
    B.box('white', 8.6, 0.1, 0.9, -245.2, FY + 1.48, 344.4); B.box('scrB', 8.4, 0.03, 0.24, -245.2, FY + 1.42, 344.4);
    K.item('中央实验台吊柜');
    for (const mx of [-248.6, -246.2]) { B.box('white', 0.24, 0.1, 0.3, mx, FY + 0.94, 344.5); B.box('white', 0.18, 0.1, 0.24, mx, FY + 1.0, 344.46); B.cyl('dsteel', 0.03, 0.03, 0.22, 8, mx, FY + 1.14, 344.56); B.box('dsteel', 0.05, 0.06, 0.1, mx, FY + 1.24, 344.58); }
    K.item('双目光学显微镜');
    B.box('white', 0.8, 0.42, 0.56, -243.4, FY + 1.09, 344.4); B.box('dsteel', 0.62, 0.2, 0.03, -243.4, FY + 1.14, 344.11);
    B.box('scrG', 0.4, 0.1, 0.014, -243.4, FY + 1.15, 344.095); B.box('scrB', 0.1, 0.05, 0.014, -243.16, FY + 1.19, 344.095); B.box('scrR', 0.1, 0.05, 0.014, -242.98, FY + 1.13, 344.095);
    K.item('全自动生化分析仪');
    B.box('white', 0.5, 0.36, 0.5, -241.3, FY + 1.06, 344.4); B.cyl('dsteel', 0.16, 0.16, 0.12, 14, -241.3, FY + 1.3, 344.4); B.cyl('scrB', 0.1, 0.1, 0.02, 12, -241.3, FY + 1.37, 344.4);
    K.item('离心机');
    for (const tx of [-244.7, -242.2, -240.9]) { for (let i = 0; i < 5; i++) B.cyl('white', 0.025, 0.025, 0.16, 6, tx - 0.1 + i * 0.05, FY + 0.98, 344.25); B.box('steel', 0.3, 0.04, 0.12, tx, FY + 0.9, 344.25); }
    K.item('试管架');
    K.workTop(-247.6, 348.76, 0, 2.4); K.workTop(-242.2, 348.76, 0, 3.0);
    K.cabinet(-252.8, 341.6, -Math.PI / 2, { name: '通风柜', glass: false, body: 'white', w: 1.7, h: 2.1, d: 0.8, doors: 2 });
    B.box('dsteel', 0.06, 0.9, 1.5, -252.34, FY + 1.35, 341.6); B.box('glass', 0.03, 0.8, 1.4, -252.3, FY + 1.36, 341.6);
    K.fridge(-238.3, 341.3, Math.PI, { name: '试剂冷藏冰箱' }); K.fridge(-239.6, 341.3, Math.PI, { name: '试剂冷藏冰箱' });
    K.scrub(-251.0, 348.79, 0, { w: 0.95 });
    K.desk(-238.6, 346.4, 0, { name: '检验科医师办公桌', lamp: true });
    K.officeChair(-238.6, 345.3, Math.PI, 'fabB');
    K.cabinet(-237.15, 348.5, Math.PI / 2, { name: '标本柜', glass: true, w: 1.0, h: 1.9 });
    K.bin(-236.9, 343.4, -Math.PI / 2, 'fabY'); K.bin(-250.4, 341.4, 0, 'fabR');
    K.plant(-236.9, 340.5);
    K.tv(-245.6, FY + 2.55, 349.02, Math.PI, 1.3);
  }

  /* ── ⑦ 放射科 ── */
  {
    const r = R.radiology; K.room = r;
    K.xray(-247.4, 358.4, Math.PI / 2);
    K.leadScreen(-249.9, 356.2, Math.PI / 2, 1.3, 1.9); K.leadScreen(-243.2, 355.2, 0, 1.3, 1.9);
    K.ct(-242.8, 364.4, -Math.PI / 2);
    K.desk(-238.0, 359.2, Math.PI / 2, { name: '影像操作台', w: 2.0 });
    B.box('dsteel', 0.03, 0.36, 0.56, -237.86, FY + 1.32, 358.4); B.box('scrB', 0.012, 0.3, 0.5, -237.89, FY + 1.32, 358.4);
    B.box('dsteel', 0.03, 0.36, 0.56, -237.86, FY + 1.32, 360.0); B.box('scrG', 0.012, 0.3, 0.5, -237.89, FY + 1.32, 360.0);
    K.item('双联影像显示屏');
    K.officeChair(-239.3, 359.2, -Math.PI / 2, 'fabB');
    B.cyl('steel', 0.04, 0.04, 1.7, 8, -252.6, FY + 0.85, 355.4); B.box('steel', 0.7, 0.04, 0.04, -252.6, FY + 1.66, 355.4);
    B.box('lead', 0.3, 0.9, 0.12, -252.8, FY + 1.15, 355.4); B.box('lead', 0.3, 0.9, 0.12, -252.36, FY + 1.15, 355.4);
    K.col(-252.95, 355.2, -252.25, 355.6, 1.75, 'metal'); K.item('铅衣架');
    K.cabinet(-252.9, 363.4, Math.PI / 2, { name: '影像设备柜', glass: false, vents: true, w: 1.5, h: 1.95, doors: 2 });
    K.cabinet(-252.9, 366.6, Math.PI / 2, { name: '片库档案柜', glass: false, w: 1.4, h: 1.95, doors: 2 });
    K.scrub(-238.2, 369.4, 0, { w: 0.9 });
    K.viewBox(-245.4, FY + 1.9, 369.62, Math.PI, 1.1);
    K.bin(-237.0, 356.6, -Math.PI / 2, 'fabY');
    K.plant(-236.9, 368.6);
    B.box('redLight', 0.26, 0.14, 0.08, -245.5, FY + 2.86, 353.5); K.item('射线警示灯');
    B.box('white', 2.4, 0.34, 0.05, -245.5, FY + 3.1, 353.38); B.box('scrA', 2.1, 0.22, 0.02, -245.5, FY + 3.1, 353.35);
    K.item('放射科警示牌');
  }

  /* ── ⑧ / ⑨ 门诊诊室 ①② ── */
  const clinic = (r, cx, kind) => {
    K.room = r;
    const x0 = r.x0, x1 = r.x1, cz = r.z1 - 0.45, fab = kind === 'med' ? 'fabB' : 'fabG';
    K.desk(cx + 0.4, cz - 0.38, 0, { name: '医生诊桌', lamp: true, w: 1.7 });
    K.officeChair(cx + 0.4, cz - 1.45, Math.PI, fab);
    // 患者圆凳
    B.cyl('dsteel', 0.22, 0.24, 0.04, 12, cx + 0.4, FY + 0.04, cz - 2.2); B.cyl('steel', 0.04, 0.04, 0.44, 8, cx + 0.4, FY + 0.26, cz - 2.2);
    B.cyl(fab, 0.24, 0.22, 0.07, 12, cx + 0.4, FY + 0.5, cz - 2.2);
    B.cyl(fab, 0.22, 0.22, 0.44, 12, cx + 0.4, FY + 0.76, cz - 2.42, -0.14);
    K.col(cx + 0.14, cz - 2.45, cx + 0.66, cz - 1.95, 0.95, 'wood'); K.item('患者圆凳');
    K.bed(cx + 2.5, cz - 0.62, Math.PI / 2, 'fabB', { blanket: true });
    K.curtain(cx + 1.3, cz - 0.6, cx + 1.3, cz - 2.55, 2.7);
    K.cabinet(x0 + 0.22, r.z0 + 2.4, -Math.PI / 2, { name: '诊室器械柜', glass: true, w: 1.0, h: 1.9 });
    K.scrub(x0 + 1.5, 353.61, Math.PI, { w: 0.95 });
    K.viewBox(cx - 1.2, FY + 1.85, 353.39, 0, 0.95);
    K.scale(x1 - 1.0, 353.82);
    K.bin(cx - 1.9, 368.6, 0, 'fabY');
    K.plant(x1 - 0.45, r.z1 - 0.55);
    K.sideTable(cx + 4.0, cz - 0.4, Math.PI, true);
    K.tv(cx, FY + 2.5, 353.4, 0, 1.1);
    B.box('white', 0.34, 0.26, 0.08, cx - 1.4, FY + 1.25, r.z1 - 0.07); K.item('壁挂血压计');
  };
  clinic(R.clinic1, -299.5, 'med');
  clinic(R.clinic2, -286.5, 'surg');

  /* ── ⑩ 住院病房（4 床）── */
  {
    const r = R.ward; K.room = r;
    const bedX = r.x0 + 1.05, zs = [356.4, 359.2, 362.0, 364.8];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      K.bed(bedX, z, Math.PI / 2, i % 2 ? 'fabG' : 'fabB', { blanket: true });
      K.sideTable(r.x0 + 0.28, z - 1.32, Math.PI / 2, i % 2 === 0);
      K.iv(r.x0 + 0.28, z + 0.95, { side: 1, pump: i === 0 || i === 2 });
      K.curtain(r.x0 + 1.9, z + 1.38, r.x0 + 3.0, z + 1.38, 2.65);
    }
    K.bench(r.x1 - 0.42, 357.2, Math.PI / 2, 2, 'fabGrey'); K.bench(r.x1 - 0.42, 359.4, Math.PI / 2, 2, 'fabGrey');
    K.wheelchair(r.x1 - 0.55, 362.4, Math.PI);
    K.cabinet(r.x1 - 0.3, 364.6, Math.PI / 2, { name: '病房被服柜', vents: true, doors: 2, w: 1.1, h: 1.95 });
    K.workTop(r.x1 - 0.92, r.z1 - 0.30, 0, 1.8);
    K.scrub(r.x0 + 1.2, 369.4, 0, { w: 1.0 });
    K.bin(bedX + 0.9, 368.6, 0, 'fabY');
    K.plant(r.x1 - 0.4, 355.6);
    K.tv(r.x0 + 2.3, FY + 2.6, r.z1 - 0.05, Math.PI, 1.4);
    B.box('white', 0.3, 0.4, 0.05, r.x0 + 0.07, FY + 1.5, 357.4); K.item('床头呼叫对讲');
  }

  /* ── ⑪ 重症监护室 ICU（3 床 + 中央监护站）── */
  {
    const r = R.icu; K.room = r;
    const zs = [357.4, 361.2, 365.0], bx = -262.0;
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      K.bed(bx, z, Math.PI / 2, 'fabB');
      K.sideTable(r.x0 + 0.30, z - 1.1, Math.PI / 2, false);
      K.iv(bx + 0.95, z + 0.85, { side: -1, pump: true });
      K.monitor(bx + 1.25, z - 0.62, 0.6);
      K.anesthesia(bx + 1.3, z + 0.62, Math.PI);
      K.pump(bx + 1.85, z + 0.05);
      B.cyl('white', 0.13, 0.13, 0.5, 12, bx + 0.15, YC - 0.25, z);
      B.box('white', 0.34, 0.3, 0.8, bx + 0.15, FY + 2.65, z);
      B.box('scrB', 0.12, 0.1, 0.02, bx + 0.15, FY + 2.68, z - 0.41);
      K.item('ICU 吊塔');
      K.curtain(bx + 1.75, z + 1.85, bx + 3.05, z + 1.85, 2.7);
    }
    K.desk(r.x1 - 0.75, 357.4, Math.PI / 2, { name: '中央监护站', w: 1.9 });
    B.box('black', 0.04, 0.5, 1.7, r.x1 - 1.28, FY + 1.62, 357.4); B.box('scrG', 0.014, 0.42, 1.56, r.x1 - 1.305, FY + 1.62, 357.4);
    B.box('scrB', 0.016, 0.1, 1.4, r.x1 - 1.31, FY + 1.72, 357.4);
    K.item('中央监护大屏');
    K.officeChair(r.x1 - 1.62, 357.4, Math.PI / 2, 'fabB');
    K.workTop(r.x1 - 1.02, r.z1 - 0.30, 0, 2.0);
    K.cabinet(r.x1 - 0.32, 354.0, Math.PI / 2, { name: 'ICU 耗材柜', glass: true, w: 1.0, h: 1.9 });
    K.scrub(r.x0 + 1.3, 369.4, 0, { w: 1.0 });
    K.defib(r.x1 - 0.6, 366.0, 0);
    K.crashCart(r.x0 + 0.6, 367.6, Math.PI);
    K.o2(r.x0 + 0.25, 369.15);
    K.bin(r.x1 - 0.4, 363.6, Math.PI / 2, 'fabR'); K.bin(r.x1 - 0.4, 364.6, Math.PI / 2, 'fabY');
    K.plant(r.x0 + 0.4, 354.2);
    K.tv(r.x0 + 1.6, FY + 2.62, r.z1 - 0.05, Math.PI, 1.3);
    B.cyl('white', 0.16, 0.16, 0.9, 12, r.x1 - 0.45, FY + 0.55, 355.2); B.cyl('dsteel', 0.2, 0.2, 0.08, 12, r.x1 - 0.45, FY + 0.04, 355.2); B.box('scrG', 0.08, 0.05, 0.02, r.x1 - 0.45, FY + 0.86, 354.99);
    K.col(r.x1 - 0.64, 355.0, r.x1 - 0.26, 355.4, 1.0, 'metal'); K.item('空气消毒机');
  }

  /* ── ⑫ 走廊 ── */
  {
    const r = R.corridor; K.room = r;
    // 扶手（北墙两段）
    for (const [a, b] of [[XL + 0.05, WXW - T / 2 - 0.3], [WXE + T / 2 + 0.3, XR - 0.05]]) {
      B.cyl('steel', 0.03, 0.03, b - a, 8, (a + b) / 2, FY + 1.05, ZC0 + T / 2 + 0.09, 0, Math.PI / 2);
      for (let x = a + 0.4; x < b; x += 1.6) B.box('steel', 0.05, 0.05, 0.1, x, FY + 1.05, ZC0 + T / 2 + 0.05);
    }
    K.item('走廊扶手');
    // 南墙排椅 ×5
    for (const bx of [-311.6, -293.0, -280.0, -266.8, -250.6]) K.bench(bx, ZC1 - T / 2 - 0.3, Math.PI, 4, 'fabB');
    K.bin(-305.4, ZC1 - T / 2 - 0.3, Math.PI, 'fabY'); K.bin(-262.4, ZC1 - T / 2 - 0.3, Math.PI, 'fabG');
    // 灭火器箱 ×3
    for (const fx of [-316.6, -276.4, -240.6]) {
      B.box('red', 0.5, 0.66, 0.24, fx, FY + 0.33, ZC1 - T / 2 - 0.14);
      B.cyl('white', 0.07, 0.07, 0.34, 8, fx - 0.1, FY + 0.36, ZC1 - T / 2 - 0.21); B.cyl('red', 0.07, 0.07, 0.34, 8, fx + 0.1, FY + 0.36, ZC1 - T / 2 - 0.21);
      B.box('white', 0.3, 0.1, 0.02, fx, FY + 0.42, ZC1 - T / 2 - 0.265);
      K.col(fx - 0.26, ZC1 - T / 2 - 0.27, fx + 0.26, ZC1 - T / 2 - 0.02, 0.68, 'metal'); K.item('灭火器箱');
    }
    // 西端：自动售货机 ×2
    K.vending(XL + 0.45, 350.4, -Math.PI / 2, 'blue');
    K.vending(XL + 0.45, 352.0, -Math.PI / 2, 'red');
    // 东端：公告栏 + 轮椅
    B.box('dwood', 0.08, 1.15, 2.4, XR - 0.06, FY + 1.55, 351.2); B.box('paper', 0.04, 0.95, 2.1, XR - 0.11, FY + 1.55, 351.2);
    B.box('white', 0.02, 0.24, 0.3, XR - 0.13, FY + 1.86, 350.6); B.box('scrB', 0.014, 0.2, 0.24, XR - 0.14, FY + 1.86, 350.6);
    for (let i = 0; i < 7; i++) B.box(i % 3 ? 'white' : 'fabY', 0.012, 0.2 + (i % 2) * 0.05, 0.2, XR - 0.135, FY + 1.25 + (i % 3) * 0.28, 350.4 + i * 0.26);
    K.col(XR - 0.15, 350.0, XR - 0.02, 352.4, 2.15, 'wood'); K.item('走廊公告栏');
    K.wheelchair(XR - 0.62, 349.78, Math.PI / 2);
    // 挂钟 ×2
    for (const cx of [-300.0, -262.0]) {
      B.cyl('dsteel', 0.26, 0.26, 0.06, 18, cx, FY + 2.9, ZC1 - T / 2 - 0.04, Math.PI / 2);
      B.cyl('white', 0.22, 0.22, 0.02, 18, cx, FY + 2.9, ZC1 - T / 2 - 0.075, Math.PI / 2);
      B.box('black', 0.02, 0.15, 0.014, cx, FY + 2.96, ZC1 - T / 2 - 0.09); B.box('black', 0.1, 0.02, 0.014, cx + 0.04, FY + 2.9, ZC1 - T / 2 - 0.09);
      K.item('挂钟');
    }
    // 顶灯板
    for (let x = XL + 2.4; x < XR - 1; x += 4.5) { B.box('dsteel', 1.5, 0.05, 0.6, x, YC - 0.09, 351.2); B.box('lampOn', 1.36, 0.03, 0.48, x, YC - 0.115, 351.2); }
    K.item('走廊顶灯板');
    // 导视吊牌 ×3
    for (const px of [-300.5, -258.5, -242.0]) {
      B.box('dsteel', 0.05, 0.36, 0.05, px, YC - 0.2, 351.2);
      B.box('teal', 1.9, 0.32, 0.06, px, FY + 2.86, 351.2); B.box('white', 1.6, 0.2, 0.07, px, FY + 2.86, 351.2);
      K.item('吊挂导视牌');
    }
    K.plant(XL + 0.4, ZC0 + T / 2 + 0.38); K.plant(XR - 0.4, ZC0 + T / 2 + 0.38);
  }

  /* ── 地面导引箭头 ── */
  try {
    const drawArrow = (g) => { g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(60,147,132,0.75)'; g.beginPath(); g.moveTo(30, 22); g.lineTo(160, 22); g.lineTo(160, 8); g.lineTo(236, 32); g.lineTo(160, 56); g.lineTo(160, 42); g.lineTo(30, 42); g.closePath(); g.fill(); };
    const t1 = m._decalTex('hosp_arrow_g', 256, 64, drawArrow);
    for (const [ax, rot] of [[-296, Math.PI / 2], [-266, -Math.PI / 2]]) {
      const ma = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: t1, transparent: true, depthWrite: false }));
      ma.rotation.x = -Math.PI / 2; ma.rotation.z = rot; ma.position.set(ax, FY + 0.012, 351.2); group.add(ma);
    }
    R.corridor.items.push('地面导引箭头');
  } catch (e) {}

  /* ══════════════ 室内灯光登记（每间房 2 盏点光跟随 + 天花板灯板） ══════════════ */
  const addLight = (r, n = 2) => {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0, pts = [];
    if (w >= d) { for (let i = 0; i < n; i++) pts.push([r.x0 + w * (i + 0.5) / n, 3.1, cz]); }
    else { for (let i = 0; i < n; i++) pts.push([cx, 3.1, r.z0 + d * (i + 0.5) / n]); }
    for (const p of pts) { B.box('dsteel', 1.3, 0.05, 0.62, p[0], YC - 0.09, p[2]); B.box('lampOn', 1.16, 0.03, 0.5, p[0], YC - 0.115, p[2]); }
    m.towerLights.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, fy: FY, H1, interior: { lightColor: 0xeaf6ff, lampStyle: 'panel', lamps: pts } });
  };
  for (const key of ['lobby', 'er', 'infusion', 'or', 'pharmacy', 'lab', 'radiology', 'clinic1', 'clinic2', 'ward', 'icu', 'corridor']) addLight(R[key], key === 'lobby' ? 3 : key === 'corridor' ? 4 : 2);

  /* ══════════════ 医疗容器（lootSpots + 碰撞 + 可见模型） ══════════════ */
  const LOOT_DIM = { medcab: { h: 1.14, hx: 0.46, hz: 0.32 }, drawer: { h: 0.62, hx: 0.3, hz: 0.27 }, safe: { h: 0.74, hx: 0.4, hz: 0.4 },
    filecab: { h: 1.36, hx: 0.32, hz: 0.3 }, toolbox: { h: 0.58, hx: 0.4, hz: 0.28 }, trash: { h: 0.9, hx: 0.3, hz: 0.3 } };
  const addLoot = (r, kind, x, z, yaw = 0) => {
    const id = 'hosp_' + r.id + '_' + (r.loot.length + 1);
    m.lootSpots.push({ id, kind, x, z, y: FY, yaw, region: 'hosp' });
    const D = LOOT_DIM[kind] || LOOT_DIM.medcab;
    const sw = Math.abs(Math.sin(yaw)) > 0.7 ? D.hz : D.hx, sd = Math.abs(Math.sin(yaw)) > 0.7 ? D.hx : D.hz;
    m.addBox(x - sw, FY, z - sd, x + sw, FY + D.h, z + sd, 'metal', false);
    const L = K.loc(x, z, yaw), y0 = FY;
    if (kind === 'medcab') {
      B.box('white', 0.9, 1.08, 0.6, x, y0 + 0.56, z, yaw);
      B.box('dsteel', 0.92, 0.03, 0.62, x, y0 + 1.11, z, yaw);
      for (let i = 0; i < 3; i++) { const p = L(0, -0.31); B.box('glass', 0.7, 0.22, 0.02, p.x, y0 + 0.3 + i * 0.3, p.z, yaw); const q = L(i === 1 ? -0.14 : 0.16, -0.33); B.box(i === 1 ? 'fabY' : 'ivbag', 0.16, 0.14, 0.02, q.x, y0 + 0.3 + i * 0.3, q.z, yaw); }
      const c = L(-0.2, -0.315); B.box('red', 0.14, 0.05, 0.02, c.x, y0 + 0.92, c.z, yaw); const c2 = L(-0.2, -0.32); B.box('red', 0.05, 0.14, 0.02, c2.x, y0 + 0.92, c2.z, yaw);
    } else if (kind === 'drawer') {
      B.box('white', 0.56, 0.6, 0.5, x, y0 + 0.3, z, yaw); B.box('cream', 0.6, 0.04, 0.54, x, y0 + 0.62, z, yaw);
      for (let i = 0; i < 2; i++) { const p = L(0, -0.26); B.box('dsteel', 0.2, 0.025, 0.02, p.x, y0 + 0.24 + i * 0.2, p.z, yaw); }
    } else if (kind === 'safe') {
      B.box('dsteel', 0.72, 0.7, 0.72, x, y0 + 0.36, z, yaw);
      const p = L(0, -0.37); B.box('steel', 0.3, 0.3, 0.03, p.x, y0 + 0.42, p.z, yaw);
      const q = L(0.12, -0.39); B.box('scrA', 0.16, 0.08, 0.015, q.x, y0 + 0.55, q.z, yaw);
    } else if (kind === 'filecab') {
      B.box('steel', 0.6, 1.3, 0.56, x, y0 + 0.65, z, yaw);
      for (let i = 0; i < 4; i++) { const p = L(0, -0.29); B.box('dsteel', 0.5, 0.26, 0.02, p.x, y0 + 0.2 + i * 0.31, p.z, yaw); const q = L(0, -0.31); B.box('dsteel', 0.14, 0.03, 0.02, q.x, y0 + 0.2 + i * 0.31, q.z, yaw); }
    } else if (kind === 'trash') {
      B.cyl('fabG', 0.28, 0.24, 0.86, 12, x, y0 + 0.43, z); B.cyl('dsteel', 0.3, 0.3, 0.05, 12, x, y0 + 0.88, z);
    } else if (kind === 'toolbox') {
      B.box('red', 0.76, 0.5, 0.5, x, y0 + 0.26, z, yaw); B.box('dsteel', 0.5, 0.05, 0.08, x, y0 + 0.55, z, yaw);
    }
    r.loot.push(kind); r.items.push('医疗容器:' + kind);
  };
  addLoot(R.er, 'medcab', -308.2, 335.5, Math.PI / 2);
  addLoot(R.er, 'drawer', -312.6, 331.4, 0);
  addLoot(R.er, 'toolbox', -307.2, 333.8, Math.PI / 2);
  addLoot(R.er, 'safe', -308.4, 339.1, 0);
  addLoot(R.infusion, 'medcab', -308.3, 344.2, Math.PI / 2);
  addLoot(R.infusion, 'drawer', -309.4, 344.3, 0);
  addLoot(R.infusion, 'trash', -309.5, 348.7, 0);
  addLoot(R.or, 'medcab', -307.4, 360.4, Math.PI / 2);
  addLoot(R.or, 'drawer', -311.2, 368.7, Math.PI);
  addLoot(R.or, 'trash', -309.2, 366.6, 0);
  addLoot(R.pharmacy, 'safe', -237.0, 338.85, 0);
  addLoot(R.pharmacy, 'medcab', -242.4, 338.9, 0);
  addLoot(R.pharmacy, 'filecab', -237.0, 333.6, Math.PI / 2);
  addLoot(R.pharmacy, 'drawer', -240.6, 339.25, 0);
  addLoot(R.lab, 'medcab', -238.3, 343.4, 0);
  addLoot(R.lab, 'filecab', -237.1, 347.6, Math.PI / 2);
  addLoot(R.lab, 'drawer', -237.2, 346.9, 0);
  addLoot(R.lab, 'trash', -240.6, 341.4, 0);
  addLoot(R.radiology, 'medcab', -239.0, 366.6, 0);
  addLoot(R.radiology, 'drawer', -239.4, 356.2, 0);
  addLoot(R.radiology, 'filecab', -252.9, 361.4, Math.PI / 2);
  addLoot(R.radiology, 'trash', -236.9, 355.0, -Math.PI / 2);
  addLoot(R.clinic1, 'medcab', -301.7, 365.4, 0);
  addLoot(R.clinic1, 'drawer', -305.52, 369.3, 0);
  addLoot(R.clinic1, 'trash', -302.8, 366.4, 0);
  addLoot(R.clinic2, 'medcab', -288.7, 365.4, 0);
  addLoot(R.clinic2, 'drawer', -292.52, 369.3, 0);
  addLoot(R.clinic2, 'trash', -289.8, 366.4, 0);
  addLoot(R.ward, 'medcab', -269.2, 366.0, -Math.PI / 2);
  addLoot(R.ward, 'trash', -269.2, 367.2, -Math.PI / 2);
  addLoot(R.ward, 'drawer', -275.4, 367.8, 0);
  addLoot(R.icu, 'medcab', -255.0, 362.0, 0);
  addLoot(R.icu, 'drawer', -255.0, 367.4, 0);
  addLoot(R.icu, 'trash', -255.2, 364.2, -Math.PI / 2);
  addLoot(R.icu, 'trash', -257.4, 354.0, 0);
  addLoot(R.lobby, 'trash', -260.2, 348.4, Math.PI);
  addLoot(R.corridor, 'trash', -318.6, 349.6, 0);

  /* ══════════════ NPC（医护 / 患者 / 家属 / 安保） ══════════════ */
  const addNpc = (r, role, x, z, yaw, kind = 'stand') => {
    m.npcSpots.push({ x, z, y: FY, yaw, kind, roleName: role, region: 'town', seatY: FY + 0.42, reach: 0.8 });
    r.npcs.push(role);
  };
  addNpc(R.lobby, '分诊护士', -287.4, 337.1, Math.PI);
  addNpc(R.lobby, '挂号员', -301.2, 330.98, Math.PI);
  addNpc(R.lobby, '挂号员', -298.6, 330.98, Math.PI);
  addNpc(R.lobby, '护士', -261.0, 348.72, Math.PI);
  addNpc(R.lobby, '输液患者', -272.6, 341.56, Math.PI, 'sit');
  addNpc(R.lobby, '输液患者', -268.8, 344.56, Math.PI, 'sit');
  addNpc(R.lobby, '候诊患者', -300.36, 339.84, 0, 'sit');
  addNpc(R.lobby, '候诊家属', -302.22, 341.64, 0, 'sit');
  addNpc(R.lobby, '保安', -284.2, 333.0, Math.PI * 0.5);
  addNpc(R.er, '急诊医生', -313.4, 334.0, Math.PI);
  addNpc(R.er, '护士', -316.4, 335.2, Math.PI / 2);
  addNpc(R.infusion, '护士', -309.3, 346.0, 0);
  addNpc(R.or, '外科医生', -313.0, 362.6, Math.PI / 2);
  addNpc(R.or, '外科医生', -317.2, 360.2, -Math.PI / 2);
  addNpc(R.or, '手术护士', -310.4, 359.0, Math.PI / 2);
  addNpc(R.pharmacy, '药师', -251.6, 333.6, Math.PI / 2);
  addNpc(R.pharmacy, '药师', -245.0, 338.2, Math.PI / 2);
  addNpc(R.lab, '检验科医生', -245.2, 342.8, Math.PI);
  addNpc(R.lab, '检验科医生', -241.0, 342.8, Math.PI);
  addNpc(R.radiology, '放射科医生', -239.3, 359.2, -Math.PI / 2, 'sit');
  addNpc(R.radiology, '放射技师', -246.0, 356.2, Math.PI / 2);
  addNpc(R.clinic1, '内科医生', -299.1, 367.8, Math.PI, 'sit');
  addNpc(R.clinic1, '患者', -299.1, 366.2, Math.PI);
  addNpc(R.clinic2, '外科医生', -286.1, 367.8, Math.PI, 'sit');
  addNpc(R.clinic2, '患者', -286.1, 366.2, Math.PI);
  addNpc(R.ward, '病房护士', -270.4, 361.2, -Math.PI / 2);
  addNpc(R.ward, '住院患者', -267.5, 357.55, Math.PI / 2, 'sit');
  addNpc(R.ward, '陪护家属', -267.5, 356.9, Math.PI / 2, 'sit');
  addNpc(R.ward, '住院患者', -275.0, 368.4, Math.PI);
  addNpc(R.icu, 'ICU 主治医师', -258.8, 357.4, -Math.PI / 2);
  addNpc(R.icu, '护士', -259.6, 363.1, 0);
  addNpc(R.corridor, '护士', -292.0, 352.1, Math.PI * 0.5);
  addNpc(R.corridor, '患者', -264.0, 352.1, -Math.PI * 0.5);

  /* ══════════════ 室内步行路线（走廊 / 大厅 各 1 名行人） ══════════════ */
  m.walkPaths.push({ name: 'hospital_corridor', pts: [[-317.5, 350.0], [-245.5, 350.0], [-245.5, 351.0], [-317.5, 351.0]], y: FY + 0.02, roleName: '患者', region: 'town' });
  m.walkPaths.push({ name: 'hospital_lobby', pts: [[-284.4, 333.4], [-284.4, 347.6], [-274.6, 347.6], [-274.6, 333.4]], y: FY + 0.02, roleName: '家属', region: 'town' });

  /* ══════════════ 室外：急救车道 + 雨棚 + 霓虹 + 车辆 + 绿化 ══════════════ */
  {
    B.box('asph', 72, 0.04, 24.2, -280, 0.02, 318.3);
    B.box('walk', 12.4, 0.05, 10.2, -280, 0.045, 325.2);
    for (let z = 308.5; z < 318; z += 2.6) B.box('paintY', 0.22, 0.012, 1.3, -280, 0.046, z);
    for (const lx of [-317.2, -308.2, -260.2, -251.2]) B.box('paintW', 0.1, 0.012, 4.6, lx, 0.046, 314.5);
    for (const zz of [312.2, 316.8]) { B.box('paintW', 25, 0.012, 0.1, -308.5, 0.046, zz); B.box('paintW', 25, 0.012, 0.1, -251.5, 0.046, zz); }
    for (let i = 0; i < 5; i++) { B.box('paintY', 0.7, 0.012, 0.16, -280, 0.047, 321.5 + i * 1.6); B.box('paintY', 0.18, 0.012, 0.5, -280 - 0.26, 0.047, 321.9 + i * 1.6, 0.62); B.box('paintY', 0.18, 0.012, 0.5, -280 + 0.26, 0.047, 321.9 + i * 1.6, -0.62); }
    // 入口雨棚
    B.box('dsteel', 14, 0.22, 4.3, -280, 3.55, 327.95);
    B.box('teal', 14.2, 0.46, 0.3, -280, 3.72, 325.82);
    B.box('white', 9.5, 0.24, 0.06, -280, 3.72, 325.66);
    for (const cx of [-286.2, -273.8]) { B.cyl('dsteel', 0.17, 0.2, 3.4, 12, cx, 1.72, 326.2); B.cyl('steel', 0.3, 0.34, 0.16, 12, cx, 0.08, 326.2); m.addBox(cx - 0.2, 0, 326.0, cx + 0.2, 3.4, 326.4, 'metal'); }
    for (const lx of [-284.5, -280, -275.5]) { B.box('dsteel', 1.4, 0.05, 0.5, lx, 3.42, 328.2); B.box('lampOn', 1.24, 0.03, 0.4, lx, 3.39, 328.2); }
    for (const lx of [-286.6, -273.4]) { B.cyl('dsteel', 0.1, 0.12, 3.4, 10, lx, 1.7, 329.2); m.addBox(lx - 0.14, 0, 329.05, lx + 0.14, 3.4, 329.35, 'metal'); }
    // 立面红十字霓虹 + 文字
    B.box('redLight', 1.5, 0.44, 0.14, -280, 8.6, Z0 - 0.12); B.box('redLight', 0.44, 1.5, 0.14, -280, 8.6, Z0 - 0.12);
    B.box('dsteel', 4.2, 1.0, 0.1, -280, 8.6, Z0 - 0.04);
    B.box('dsteel', 5.6, 1.4, 0.1, -280, 9.9, Z0 - 0.04); B.box('redLight', 5.4, 1.2, 0.06, -280, 9.9, Z0 - 0.1);
    B.box('dsteel', 5.4, 1.3, 0.1, -280, 6.9, Z0 - 0.04);
    m.addBox(-286, 6.2, Z0 - 0.18, -274, 10.7, Z0 - 0.02, 'metal', false);
    try {
      const t2 = m._canvasTex(512, 128, (g) => { g.fillStyle = '#10161c'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#ff4a55'; g.font = 'bold 76px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24H 急诊', 256, 68); });
      const m2 = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 1.2), new THREE.MeshBasicMaterial({ map: t2 })); m2.position.set(-280, 9.9, Z0 - 0.14); m2.rotation.y = Math.PI; group.add(m2);
      const t3 = m._canvasTex(512, 128, (g) => { g.fillStyle = '#0d1318'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#ff4a55'; g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EMERGENCY', 256, 68); });
      const m3 = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.1), new THREE.MeshBasicMaterial({ map: t3 })); m3.position.set(-280, 6.9, Z0 - 0.1); m3.rotation.y = Math.PI; group.add(m3);
      const m4 = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshBasicMaterial({ color: 0xbfe6ff })); m4.position.set(-280, 8.6, Z0 - 0.095); m4.rotation.y = Math.PI; group.add(m4);
    } catch (e) {}
    // 道路导视牌（路南侧，朝北）
    B.cyl('steel', 0.09, 0.11, 4.2, 10, -300.5, 2.1, 308.2); B.cyl('steel', 0.09, 0.11, 4.2, 10, -296.5, 2.1, 308.2);
    B.box('teal', 4.6, 1.5, 0.16, -298.5, 3.6, 308.2);
    try {
      const t4 = m._canvasTex(512, 168, (g) => { g.fillStyle = '#0f5f5c'; g.fillRect(0, 0, 512, 168); g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.fillText('滨海总医院', 26, 62); g.font = '28px sans-serif'; g.fillStyle = '#aef7e8'; g.fillText('COASTAL GENERAL HOSPITAL', 26, 104); g.fillStyle = '#ff5a63'; g.font = 'bold 28px sans-serif'; g.fillText('急诊 24H  →  北门进入', 26, 146); });
      const m5 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.4), new THREE.MeshBasicMaterial({ map: t4 })); m5.position.set(-298.5, 3.6, 308.11); m5.rotation.y = Math.PI; group.add(m5);
    } catch (e) {}
    m.addBox(-300.7, 0, 308.0, -296.3, 4.4, 308.4, 'metal');
    // 行道树 / 花坛 / 长椅 / 路灯 / 垃圾桶
    const tree = (x, z) => {
      B.box('concreteD', 1.5, 0.26, 1.5, x, 0.13, z); B.box('dwood', 1.3, 0.06, 1.3, x, 0.28, z);
      B.cyl('trunk', 0.12, 0.16, 3.1, 8, x, 1.8, z);
      B.sphere('leaf', 1.55, x, 4.35, z, 10, 7, 0.9); B.sphere('bush', 1.1, x + 0.7, 3.8, z + 0.4, 8, 6, 0.9); B.sphere('leaf', 1.0, x - 0.65, 3.9, z - 0.5, 8, 6, 0.9);
      m.addBox(x - 0.22, 0, z - 0.22, x + 0.22, 2.6, z + 0.22, 'wood');
    };
    for (const [tx, tz] of [[-314.5, 311.0], [-314.5, 321.5], [-245.5, 311.0], [-245.5, 321.5], [-290.0, 328.6], [-270.0, 328.6]]) tree(tx, tz);
    const planter = (x, z, w = 3.2) => { B.box('concreteD', w, 0.56, 1.1, x, 0.3, z); B.box('dwood', w - 0.12, 0.06, 0.98, x, 0.6, z); B.sphere('bush', 0.5, x - w * 0.3, 0.86, z, 7, 5, 0.8); B.sphere('leaf', 0.52, x, 0.9, z, 7, 5, 0.8); B.sphere('bush', 0.48, x + w * 0.3, 0.86, z, 7, 5, 0.8); m.addBox(x - w / 2, 0, z - 0.55, x + w / 2, 0.7, z + 0.55, 'concrete'); };
    planter(-309.6, 328.4); planter(-250.4, 328.4);
    K.room = null;
    K.bench(-294.6, 327.9, 0, 3, 'fabGrey'); K.bench(-265.4, 327.9, 0, 3, 'fabGrey');
    for (const lx of [-306.5, -253.5]) { B.cyl('dsteel', 0.1, 0.14, 5.4, 10, lx, 2.7, 307.2); B.box('dsteel', 0.1, 0.1, 1.5, lx, 5.38, 307.9); B.box('lampOn', 0.42, 0.08, 0.7, lx, 5.3, 308.3); m.addBox(lx - 0.15, 0, 307.05, lx + 0.15, 5.4, 307.35, 'metal'); }
    B.cyl('fabG', 0.3, 0.26, 0.86, 12, -291.8, 0.45, 328.9); B.cyl('dsteel', 0.32, 0.32, 0.05, 12, -291.8, 0.92, 328.9); m.addBox(-292.1, 0, 328.6, -291.5, 0.95, 329.2, 'metal');
    try {
      const t6 = m._decalTex('hosp_amb', 512, 128, (g) => { g.clearRect(0, 0, 512, 128); g.fillStyle = 'rgba(240,205,70,0.92)'; g.font = 'bold 86px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('急救通道', 256, 68); });
      const m6 = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshBasicMaterial({ map: t6, transparent: true, depthWrite: false }));
      m6.rotation.x = -Math.PI / 2; m6.position.set(-280, 0.055, 311.2); group.add(m6);
    } catch (e) {}
    // 车辆：救护车 + 2 辆员工车
    m.staticCars.push({ kind: 'van', x: -311.0, z: 314.5, yaw: Math.PI / 2, color: 0xf4f6f8 });
    m.staticCars.push({ kind: 'sedan', x: -257.2, z: 314.5, yaw: -Math.PI / 2, color: 0x4d6f8c });
    m.staticCars.push({ kind: 'suv', x: -253.4, z: 314.5, yaw: -Math.PI / 2, color: 0x8a8f96 });
  }

  /* ══════════════ 汇总 · 合批 · 登记 ══════════════ */
  const info = B.flush(m);
  const roomsOut = rooms.map(r => ({ id: r.id, name: r.name, en: r.en, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, items: r.items.slice(), loot: r.loot.slice(), npcs: r.npcs.slice(), counts: { items: r.items.length, loot: r.loot.length, npcs: r.npcs.length } }));
  const stats = { rooms: roomsOut.length, meshes: info.meshes, tris: info.tris, loot: rooms.reduce((a, r) => a + r.loot.length, 0), npcs: rooms.reduce((a, r) => a + r.npcs.length, 0), items: rooms.reduce((a, r) => a + r.items.length, 0), walkers: 2, staticCars: 3 };
  m.hospital = { info: HOSP_INFO, bld, rooms: roomsOut, stats };
  m.hospitalRooms = roomsOut;
  try { m.radarRects.push({ x0: X0, z0: Z0, x1: X1, z1: Z1, type: 'hospital', name: HOSP_INFO.name }); } catch (e) {}
  return m.hospital;
}
