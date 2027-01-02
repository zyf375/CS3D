// v4.54 滨海市政大楼（BINHAI CITY HALL / 市民服务中心）—— 西南城区净空地块（x -200..-120, z 315..359，80×44m）
// 一层布局优化：市民办事大厅（5 个服务窗口 / 取号机 ×2 / 自助终端 ×2 / 导询台 / 安检门 / 等候排椅 8 组 / 公示大屏 / 填单台）
//   + 10 个封闭功能房间：W 块 市长办公室（大班台+会客区+小会议桌）/ 城建规划科（城市沙盘+绘图桌+绘图仪）
//     · 南块 档案室（密集架×3+金库大保险柜）/ 机房（服务器机柜×10+精密空调+UPS）/ 应急指挥中心（视频墙+6 席操作台+态势沙盘）
//     · 南块 新闻发布厅（发布台+背景板+记者席 18 座+摄像机+补光灯）/ 安保监控室（CCTV 监控墙+4 席控制台+装备柜+枪支柜）
//     · E 块 市议会会议厅（主席台+议事长桌 10 席+旁听席 5 排）/ 行政审批科（受理柜台+6 工位）/ 财政税务科（税费征收柜台+金库+11 工位）
//   + 东西走廊（排椅 / 公告栏 / 挂钟 / 灭火器箱 / 顶灯板 / 吊牌导视）
// 家具全部自建程序化模型，按材质合批（每材质 1 个 Mesh）；每间房登记 items / loot / npcs（m.municipal = { info, rooms, stats }）
// 室外：北侧升旗广场（旗台/花坛/长椅/路灯/导视牌/红毯）+ 雨棚 + 金色楼名霓虹 + 西侧停车场（车位线 + 4 辆公务车）
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const MUNI_INFO = { name: '滨海市政大楼', en: 'BINHAI CITY HALL', x0: -200, x1: -120, z0: 315, z1: 359, doorX: -160, region: 'gov' };

const FY = 0.15, H1 = 3.65, YC = H1 - 0.02;
const X0 = -200, X1 = -120, Z0 = 315, Z1 = 359, HH = 15.6, DOOR_X = -160;
const T = 0.24, XL = X0 + T, XR = X1 - T, ZT = Z0 + T, ZB = Z1 - T;
const WXW = -179, WXE = -141;          // 西 / 东内隔墙中心 x
const ZC0 = 340, ZC1 = 344, ZM = 328;   // 走廊北 / 南墙 + 南北隔墙中心 z
const XW = -189.5, CX1 = -166.7, CX2 = -154.2;   // 南块隔墙中心 x（档案|机房 / 应急|新闻|安保）
const DH = 2.35, DOOR_W = 2.0, DW2 = DOOR_W / 2;
const ACCENT = '#ffd257';
const RW = [XL, WXW - T / 2], RE = [WXE + T / 2, XR], RL = [WXW + T / 2, WXE - T / 2];
const RZN = [ZT, ZM - T / 2], RZM = [ZM + T / 2, ZC0 - T / 2], RZC = [ZC0 + T / 2, ZC1 - T / 2], RZS = [ZC1 + T / 2, ZB];

/* ═══════════════════════ 材质调色板（按 key 合批） ═══════════════════════ */
const PAL = {
  wall:       { c: 0xe8ecf1, r: 0.9, m: 0.02 },
  wallBase:   { c: 0x6f8399, r: 0.82, m: 0.04 },
  steel:      { c: 0xb9c3ce, r: 0.34, m: 0.82 },
  dsteel:     { c: 0x333c46, r: 0.5, m: 0.68 },
  white:      { c: 0xf5f7f9, r: 0.55, m: 0.04 },
  cream:      { c: 0xeee8da, r: 0.82, m: 0.02 },
  wood:       { c: 0xb08a5e, r: 0.72, m: 0.04 },
  dwood:      { c: 0x4d3c2c, r: 0.78, m: 0.04 },
  marble:     { c: 0xe7e9e4, r: 0.3, m: 0.08 },
  paper:      { c: 0xf3f1e8, r: 0.92, m: 0.0 },
  cardboard:  { c: 0xb98f5e, r: 0.9, m: 0.0 },
  boxW:       { c: 0xe6e0d2, r: 0.9, m: 0.0 },
  navy:       { c: 0x2a3a55, r: 0.92, m: 0.0 },
  navyL:      { c: 0x3c5074, r: 0.92, m: 0.0 },
  navyD:      { c: 0x1a2638, r: 0.9, m: 0.02 },
  blackLeather: { c: 0x2b2118, r: 0.62, m: 0.06 },
  fabB:       { c: 0x2f6ea8, r: 0.92, m: 0.0 },
  fabG:       { c: 0x3a938a, r: 0.92, m: 0.0 },
  fabR:       { c: 0xb4554d, r: 0.92, m: 0.0 },
  fabY:       { c: 0xd9b04a, r: 0.92, m: 0.0 },
  fabGrey:    { c: 0x7d8894, r: 0.92, m: 0.0 },
  rubber:     { c: 0x23272c, r: 0.9, m: 0.05 },
  red:        { c: 0xc1282b, r: 0.5, m: 0.12 },
  gold:       { c: 0xd8b04a, r: 0.34, m: 0.78 },
  blue:       { c: 0x2c6cb0, r: 0.55, m: 0.18 },
  yellow:     { c: 0xe2b73e, r: 0.5, m: 0.12 },
  black:      { c: 0x14171a, r: 0.55, m: 0.3 },
  teal:       { c: 0x2a8a8f, r: 0.5, m: 0.14 },
  carpetRed:  { c: 0x8c2c2e, r: 0.96, m: 0.0 },
  glass:      { c: 0xbfe6ff, r: 0.06, m: 0.2, o: 0.26, tr: true },
  asph:       { c: 0x2b2e33, r: 0.95, m: 0.02 },
  walk:       { c: 0x9aa0a7, r: 0.92, m: 0.02 },
  paintY:     { c: 0xe8c33a, r: 0.7, m: 0.0 },
  paintW:     { c: 0xe6e8ea, r: 0.7, m: 0.0 },
  concreteD:  { c: 0x8b8478, r: 0.95, m: 0.02 },
  trunk:      { c: 0x5a4230, r: 0.95, m: 0.0 },
  leaf:       { c: 0x2f7a46, r: 0.9, m: 0.0 },
  bush:       { c: 0x3a8a52, r: 0.9, m: 0.0 },
  scrB:       { basic: 0x7fd8ff },
  scrG:       { basic: 0x6bff9a },
  scrR:       { basic: 0xff5a5a },
  scrA:       { basic: 0xffb347 },
  lampOn:     { basic: 0xfffdf4 },
  lampWarm:   { basic: 0xfff1c9 },
  redLight:   { basic: 0xff3242 },
  goldLight:  { basic: 0xffd257 },
  greenExit:  { basic: 0x3dff88 },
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
  mat.name = 'muni_' + key;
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
      mesh.name = 'muni_' + key; mesh.matrixAutoUpdate = false;
      m.group.add(mesh); meshes++;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
    this.b.clear();
    return { meshes, tris: Math.round(tris) };
  }
}

/* ═══════════════════════ 家具 / 设备套件 ═══════════════════════
 * 朝向约定（Three.js 绕 Y 旋转）：柜 / 柜台 / 桌的「背面·靠墙侧」= 局部 +z，正面 = 局部 -z。
 *   → 靠西墙 rot=-π/2（正面朝东）· 靠东墙 rot=+π/2（正面朝西）· 靠北墙 rot=π（正面朝南）· 靠南墙 rot=0（正面朝北）
 * 柜台：办事人在局部 +z 侧，群众在局部 -z 侧；办公桌：坐人的在局部 -z 侧；椅子 / 排椅 / 沙发面朝局部 -z；
 * 电视 / 监控屏 / 挂钟屏幕朝局部 +z（rot=0 → 朝南）。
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

  /* 柜：opt { w, d, h, body, door, glass, doors, vents, name } */
  K.cabinet = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = opt.w || 0.95, d = opt.d || 0.42, h = opt.h || 1.95, body = opt.body || 'white', door = opt.door || 'white';
    bx(body, w, h, d, 0, h / 2, 0);
    bx('dsteel', w, 0.07, d, 0, 0.035, 0);
    if (opt.glass) {
      bx('dsteel', w - 0.1, h - 0.24, 0.02, 0, h / 2, -d / 2 - 0.006);
      for (let i = 1; i <= 4; i++) bx('steel', w - 0.16, 0.025, 0.05, 0, 0.25 + i * (h - 0.5) / 4.4, -d / 2 - 0.02);
      bx('glass', w - 0.14, h - 0.3, 0.012, 0, h / 2, -d / 2 - 0.03);
      bx('gold', w - 0.5, 0.05, 0.04, 0, h - 0.16, -d / 2 - 0.04);
      // 柜内陈列
      const cols = ['gold', 'fabR', 'gold', 'fabB', 'gold'];
      for (let i = 0; i < 4; i++) bx(cols[i % 5], 0.16, 0.2 + (i % 2) * 0.08, 0.12, -w / 2 + 0.28 + i * ((w - 0.5) / 3), 0.3 + i * (h - 0.5) / 4.4, 0);
      bx('dsteel', 0.03, 0.16, 0.03, w / 2 - 0.12, h / 2, -d / 2 - 0.05);
    } else {
      const n = opt.doors || 2;
      for (let i = 0; i < n; i++) {
        const lx = -w / 2 + (i + 0.5) * w / n;
        bx(door, w / n - 0.03, h - 0.08, 0.02, lx, h / 2, -d / 2 - 0.008);
        bx('dsteel', 0.02, 0.14, 0.025, lx + w / n / 2 - 0.07, h / 2, -d / 2 - 0.03);
        if (opt.vents) { bx('dsteel', w / n - 0.16, 0.025, 0.015, lx, h - 0.16, -d / 2 - 0.02); bx('dsteel', w / n - 0.16, 0.025, 0.015, lx, h - 0.23, -d / 2 - 0.02); bx('dsteel', w / n - 0.16, 0.025, 0.015, lx, h - 0.3, -d / 2 - 0.02); }
        if (opt.tags) bx('white', w / n - 0.2, 0.1, 0.012, lx, h - 0.42, -d / 2 - 0.02);
      }
    }
    K.colR(x, z, w / 2 + 0.01, d / 2 + 0.01, rot, h, 'metal');
    K.item(opt.name || (opt.glass ? '玻璃陈列柜' : '储物柜'));
  };
  /* 更衣柜（一列 n 门） */
  K.lockers = (x, z, rot = 0, n = 3, opt = {}) => K.cabinet(x, z, rot, { w: opt.w || 1.6, d: 0.46, h: 1.9, body: 'dsteel', door: 'steel', doors: n, vents: true, tags: true, name: opt.name || '更衣柜' });

  /* 书柜 / 荣誉柜（开放式书架，靠墙侧 = 局部 +z） */
  K.bookshelf = (x, z, rot = 0, w = 2.2, h = 2.15, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    const d = 0.4, body = opt.body || 'dwood';
    bx(body, w, 0.07, d, 0, h - 0.035, 0); bx(body, w, 0.08, d, 0, 0.04, 0);
    for (const s of [-1, 1]) bx(body, 0.06, h, d, s * (w / 2 - 0.03), h / 2, 0);
    bx(body, w - 0.1, h - 0.1, 0.03, 0, h / 2, d / 2 - 0.025);
    const rows = 5, cols = ['fabB', 'red', 'fabG', 'fabY', 'navy', 'paper', 'fabGrey', 'teal', 'white'];
    const seed = Math.round(Math.abs(x * 7 + z * 3));
    for (let i = 0; i < rows; i++) {
      const y = 0.12 + i * (h - 0.18) / (rows - 1);
      bx(body, w - 0.1, 0.04, d - 0.06, 0, y, 0);
      for (let j = 0; j < Math.floor((w - 0.16) / 0.09); j++) {
        if ((i * 5 + j * 3 + seed) % 8 === 0) continue;
        const hh = 0.24 + ((i + j * 2 + seed) % 3) * 0.045;
        bx(cols[(seed + i * 3 + j) % cols.length], 0.062, hh, 0.24, -w / 2 + 0.13 + j * 0.09, y + 0.025 + hh / 2, -0.02);
      }
    }
    K.colR(x, z, w / 2 + 0.01, d / 2 + 0.01, rot, h, 'wood');
    K.item(opt.name || '书柜');
  };

  /* 档案密集架（沿局部 z 长 len，宽 0.62） */
  K.archiveRack = (x, z, rot = 0, len = 4.4) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    const H = 2.1, w = 0.62, rows = 4, seed = Math.round(Math.abs(x * 5 + z * 11));
    for (const sx of [-w / 2 + 0.035, w / 2 - 0.035]) for (const sz of [-len / 2 + 0.04, 0, len / 2 - 0.04]) bx('steel', 0.06, H, 0.06, sx, H / 2, sz);
    bx('steel', w, 0.05, len, 0, 0.08, 0);
    const cols = ['cardboard', 'boxW', 'cardboard', 'boxW', 'fabGrey'];
    for (let i = 0; i < rows; i++) {
      const y = 0.16 + i * (H - 0.34) / (rows - 1);
      bx('steel', w, 0.04, len - 0.04, 0, y, 0);
      for (let j = 0; j < Math.floor((len - 0.24) / 0.5); j++) {
        const lz = -len / 2 + 0.3 + j * 0.5;
        for (const sx of [-0.15, 0.15]) {
          if (((seed + i * 3 + j * 2 + (sx > 0 ? 1 : 0)) % 11) === 0) continue;
          bx(cols[(seed + i + j + (sx > 0 ? 1 : 0)) % cols.length], 0.26, 0.28, 0.3, sx, y + 0.045 + 0.14, lz);
          bx('paper', 0.13, 0.06, 0.014, sx, y + 0.2, lz - 0.157);
        }
      }
    }
    K.colR(x, z, w / 2 + 0.02, len / 2 + 0.01, rot, H, 'metal');
    K.item('档案密集架');
  };

  /* 服务柜台 / 受理窗口（办事人在局部 +z 侧，群众在 -z 侧）opt { body, top, band, d, h, glass, pc[], sign, signY, name } */
  K.counter = (x, z, rot = 0, w = 3.2, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    const d = opt.d || 0.8, h = opt.h || 1.08, body = opt.body || 'white', top = opt.top || 'marble', band = opt.band || 'gold';
    bx(body, w, h, d, 0, h / 2, 0);
    bx('dsteel', w - 0.05, 0.1, 0.03, 0, 0.06, -d / 2 - 0.012);
    bx(top, w + 0.1, 0.06, d + 0.14, 0, h + 0.03, 0);
    bx(band, w - 0.1, 0.14, 0.03, 0, 0.74, -d / 2 - 0.016);
    if (opt.glass) {
      bx('steel', w - 0.1, 0.06, 0.07, 0, h + 0.42, 0.08);
      bx('glass', w - 0.16, 0.5, 0.03, 0, h + 0.22, 0.08);
      for (const sx of [-w / 2 + 0.1, w / 2 - 0.1, 0]) bx('steel', 0.05, 0.84, 0.05, sx, h + 0.45, 0.08);
      bx('glass', w - 0.12, 0.04, 0.62, 0, h + 0.055, -0.2);
      bx('dsteel', 0.44, 0.05, 0.34, 0, h + 0.07, -0.2);
      bx('dsteel', 0.7, 0.06, 0.2, -w / 2 + 0.5, h + 0.4, 0.02);
    }
    if (opt.pc) for (const sx of opt.pc) { bx('dsteel', 0.46, 0.32, 0.03, sx, h + 0.28, 0.14); bx('black', 0.42, 0.28, 0.03, sx, h + 0.28, 0.115); bx('scrB', 0.36, 0.22, 0.012, sx, h + 0.28, 0.096); bx('dsteel', 0.1, 0.04, 0.08, sx, h + 0.09, 0.16); bx('black', 0.36, 0.02, 0.13, sx, h + 0.07, -0.06); bx('dsteel', 0.38, 0.015, 0.13, sx, h + 0.075, -0.05); }
    // 台面杂物：文件堆 / 笔筒 / 电话
    bx('paper', 0.24, 0.03, 0.32, -w / 2 + 0.24, h + 0.075, 0.1); bx('paper', 0.22, 0.025, 0.3, -w / 2 + 0.26, h + 0.1, 0.12);
    bx('black', 0.16, 0.06, 0.22, w / 2 - 0.28, h + 0.09, 0.16); bx('dsteel', 0.12, 0.03, 0.06, w / 2 - 0.28, h + 0.13, 0.06);
    B.cyl('dsteel', 0.04, 0.04, 0.1, 8, L(w / 2 - 0.5, 0.16).x, FY + h + 0.11, L(w / 2 - 0.5, 0.16).z);
    if (opt.sign) { const p = L(0, 0.14); const yy = opt.signY || (h + 1.02); B.box(band, w * 0.4, 0.36, 0.07, p.x, FY + yy, p.z, rot); B.box('white', w * 0.35, 0.25, 0.02, p.x, FY + yy, p.z - 0.04, rot); }
    K.colR(x, z, w / 2 + 0.05, d / 2 + 0.06, rot, h + 0.06, 'wood');
    K.item(opt.name || '服务柜台');
  };

  /* 办公桌（坐着的人在局部 -z 侧；rot=0 → 桌后靠 +z 墙） opt { w, noPC, lamp, name, plate } */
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
    bx('paper', 0.22, 0.02, 0.3, w / 2 - 0.34, h + 0.03, -0.12);
    if (opt.lamp) { const p = L(w / 2 - 0.2, 0.2); B.cyl('steel', 0.06, 0.07, 0.02, 10, p.x, FY + h + 0.035, p.z); B.cyl('steel', 0.015, 0.015, 0.3, 8, p.x, FY + h + 0.18, p.z); B.cyl('lampWarm', 0.08, 0.11, 0.1, 10, p.x, FY + h + 0.36, p.z); }
    if (opt.plate) bx('gold', 0.44, 0.11, 0.03, 0, h + 0.085, -d / 2 + 0.06);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h + 0.42, 'wood');
    K.item(opt.name || '办公桌');
  };

  /* 大班台（市长办公室） */
  K.execDesk = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = opt.w || 2.4, d = 1.02, h = 0.78;
    bx('dwood', w, h - 0.08, d, 0, (h - 0.08) / 2, 0);
    bx('dwood', w + 0.14, 0.08, d + 0.16, 0, h - 0.02, 0);
    bx('blackLeather', w - 0.54, 0.02, d - 0.36, 0, h + 0.035, -0.06);
    bx('gold', w + 0.15, 0.03, 0.04, 0, h - 0.07, -d / 2 - 0.085);
    for (const sx of [-w / 2 + 0.1, w / 2 - 0.1]) bx('dwood', 0.16, h - 0.12, d - 0.2, sx, (h - 0.12) / 2, 0.04);
    for (const sx of [-w / 2 + 0.42, w / 2 - 0.42]) { bx('gold', 0.2, 0.04, 0.03, sx, 0.56, -d / 2 - 0.02); bx('gold', 0.2, 0.04, 0.03, sx, 0.34, -d / 2 - 0.02); }
    // 主显示器 + 键鼠
    bx('dsteel', 0.64, 0.42, 0.04, 0.36, h + 0.26, 0.24); bx('black', 0.6, 0.38, 0.03, 0.36, h + 0.26, 0.22); bx('scrB', 0.52, 0.3, 0.012, 0.36, h + 0.26, 0.2);
    bx('dsteel', 0.14, 0.06, 0.12, 0.36, h + 0.05, 0.26); bx('black', 0.46, 0.02, 0.15, 0.36, h + 0.055, -0.22);
    // 台灯 / 电话 / 文件 / 笔筒 / 小国旗
    const p1 = L(-w / 2 + 0.34, 0.2); B.cyl('gold', 0.07, 0.08, 0.02, 10, p1.x, FY + h + 0.045, p1.z); B.cyl('gold', 0.015, 0.015, 0.32, 8, p1.x, FY + h + 0.2, p1.z); B.cyl('lampWarm', 0.09, 0.12, 0.11, 10, p1.x, FY + h + 0.4, p1.z);
    bx('black', 0.2, 0.07, 0.26, w / 2 - 0.3, h + 0.1, -0.16); bx('dsteel', 0.14, 0.03, 0.07, w / 2 - 0.3, h + 0.15, -0.28);
    bx('paper', 0.26, 0.03, 0.34, -0.4, h + 0.08, -0.14); bx('paper', 0.24, 0.025, 0.32, -0.37, h + 0.11, -0.12);
    bx('gold', 0.5, 0.12, 0.04, 0, h + 0.1, -d / 2 + 0.12); bx('navy', 0.44, 0.06, 0.015, 0, h + 0.1, -d / 2 + 0.095);
    const p2 = L(w / 2 - 0.22, 0.14); B.cyl('gold', 0.02, 0.02, 0.34, 6, p2.x, FY + h + 0.2, p2.z); B.box('red', 0.16, 0.1, 0.02, p2.x + 0.08, FY + h + 0.32, p2.z);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h + 0.05, 'wood');
    K.item(opt.name || '市长办公大班台');
  };

  /* 椅子（面朝局部 -z）kind: exec 高背皮椅 / staff 办公椅 / guest 会客椅 / stool 圆凳 */
  K.chair = (x, z, rot = 0, kind = 'staff', fab = 'navyL') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    if (kind === 'stool') {
      B.cyl('dsteel', 0.2, 0.22, 0.04, 12, x, FY + 0.04, z); B.cyl('steel', 0.035, 0.035, 0.42, 8, x, FY + 0.25, z);
      B.cyl(fab, 0.21, 0.2, 0.07, 12, x, FY + 0.48, z);
      K.colR(x, z, 0.22, 0.22, rot, 0.55, 'metal'); K.item('圆凳'); return;
    }
    if (kind === 'guest') {
      for (const [wx, wz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) bx('dsteel', 0.04, 0.46, 0.04, wx, 0.23, wz);
      bx('dwood', 0.46, 0.05, 0.46, 0, 0.47, 0); bx(fab, 0.4, 0.05, 0.4, 0, 0.52, 0);
      const bp = L(0, 0.22); B.box('dwood', 0.44, 0.38, 0.05, bp.x, FY + 0.75, bp.z, rot, -0.12);
      bx(fab, 0.38, 0.28, 0.025, 0, 0.75, 0.19, -0.12);
      K.colR(x, z, 0.25, 0.25, rot, 0.9, 'wood'); K.item('会客椅'); return;
    }
    const exec = kind === 'exec';
    bx('dsteel', 0.5, 0.05, 0.5, 0, 0.07, 0); B.cyl('steel', 0.04, 0.04, 0.36, 8, x, FY + 0.27, z);
    bx('dsteel', 0.5, 0.08, 0.48, 0, 0.48, -0.02); bx(fab, 0.46, 0.07, 0.44, 0, 0.54, -0.02);
    const bp = L(0, 0.24); B.box(fab, exec ? 0.5 : 0.44, exec ? 0.78 : 0.5, exec ? 0.1 : 0.08, bp.x, FY + (exec ? 1.0 : 0.88), bp.z, rot, -0.14);
    if (exec) { const hp = L(0, 0.3); B.box(fab, 0.34, 0.2, 0.1, hp.x, FY + 1.42, hp.z, rot, -0.16); }
    for (const s of [-1, 1]) { const p = L(s * 0.28, 0); B.box('dsteel', 0.05, 0.04, 0.3, p.x, FY + 0.7, p.z, rot); if (exec) bx('dsteel', 0.05, 0.16, 0.05, s * 0.28, 0.6, -0.12); }
    K.colR(x, z, 0.27, 0.27, rot, 0.9, 'metal');
    K.item(exec ? '高背皮椅' : '办公椅');
  };

  /* 沙发（靠背在局部 +z，坐面朝 -z） */
  K.sofa = (x, z, rot = 0, n = 3, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const fab = opt.fab || 'blackLeather', w = n * 0.72 + 0.34, d = 0.86;
    bx('dwood', w - 0.12, 0.12, d - 0.16, 0, 0.09, 0.02);
    bx(fab, w, 0.2, d - 0.12, 0, 0.27, -0.02);
    for (let i = 0; i < n; i++) { const lx = -w / 2 + 0.17 + 0.36 + i * 0.72; bx(fab, 0.66, 0.14, 0.62, lx, 0.44, -0.06); bx((opt.acc || 'fabY'), 0.36, 0.11, 0.1, lx + 0.12, 0.56, 0.16, -0.2); }
    const bp = L(0, 0.37); B.box(fab, w, 0.62, 0.2, bp.x, FY + 0.68, bp.z, rot, -0.1);
    for (let i = 0; i < n; i++) { const lx = -w / 2 + 0.17 + 0.36 + i * 0.72; const cp = L(lx, 0.3); B.box(fab, 0.64, 0.42, 0.14, cp.x, FY + 0.66, cp.z, rot, -0.1); }
    for (const s of [-1, 1]) bx(fab, 0.2, 0.52, d, s * (w / 2 - 0.1), 0.4, 0);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, 0.86, 'wood');
    K.item(opt.name || '会客沙发');
  };

  /* 茶几（带茶具 / 杂志） */
  K.coffeeTable = (x, z, rot = 0, w = 1.3, d = 0.7) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    bx('dwood', w, 0.06, d, 0, 0.42, 0); bx('glass', w - 0.12, 0.02, d - 0.12, 0, 0.46, 0);
    for (const sx of [-w / 2 + 0.07, w / 2 - 0.07]) for (const sz of [-d / 2 + 0.07, d / 2 - 0.07]) bx('dsteel', 0.05, 0.42, 0.05, sx, 0.21, sz);
    bx('dsteel', w - 0.2, 0.03, d - 0.2, 0, 0.18, 0);
    const t = L(-w * 0.2, 0.02); B.cyl('white', 0.07, 0.085, 0.11, 10, t.x, FY + 0.53, t.z); B.cyl('gold', 0.03, 0.03, 0.03, 8, t.x, FY + 0.6, t.z); B.cyl('white', 0.05, 0.05, 0.02, 8, t.x + 0.12, FY + 0.53, t.z);
    B.cyl('white', 0.04, 0.04, 0.06, 8, t.x - 0.12, FY + 0.5, t.z + 0.06);
    bx('paper', 0.22, 0.015, 0.3, w * 0.2, 0.48, 0.02); bx('fabY', 0.2, 0.015, 0.28, w * 0.22, 0.49, 0.04);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, 0.46, 'wood');
    K.item('茶几');
  };

  /* 服务器机柜（正面 = 局部 -z，带 LED 灯组 + 玻璃门） */
  K.serverRack = (x, z, rot = 0, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = 0.8, d = 0.95, h = 2.06;
    bx('black', w, h, d, 0, h / 2, 0);
    bx('dsteel', w + 0.05, 0.09, d + 0.05, 0, 0.045, 0); bx('dsteel', w + 0.05, 0.07, d + 0.05, 0, h - 0.035, 0);
    bx('dsteel', w - 0.08, h - 0.3, 0.02, 0, h / 2, -d / 2 - 0.008);
    bx('glass', w - 0.16, h - 0.42, 0.014, 0, h / 2, -d / 2 - 0.022);
    bx('dsteel', 0.03, 0.2, 0.03, w / 2 - 0.13, h / 2, -d / 2 - 0.04);
    const leds = ['scrB', 'scrG', 'scrA', 'scrR'], sd = Math.round(Math.abs(x * 11 + z * 5));
    for (let i = 0; i < 9; i++) {
      const y = 0.24 + i * 0.19;
      bx('dsteel', w - 0.18, 0.13, 0.03, 0, y, -d / 2 + 0.014);
      for (let k = 0; k < 4; k++) { if ((i + k + sd) % 4 === 0) continue; bx(leds[(i + k + sd) % 4], 0.03, 0.03, 0.014, -w / 2 + 0.17 + k * 0.075, y + 0.02, -d / 2 - 0.002); }
      if (i % 3 === 0) bx('scrB', 0.15, 0.035, 0.014, w / 2 - 0.24, y - 0.01, -d / 2 - 0.002);
    }
    for (let i = 0; i < 5; i++) { bx('dsteel', 0.02, 0.03, d - 0.26, -w / 2 - 0.006, 0.5 + i * 0.32, 0); bx('dsteel', 0.02, 0.03, d - 0.26, w / 2 + 0.006, 0.5 + i * 0.32, 0); }
    K.colR(x, z, w / 2 + 0.03, d / 2 + 0.03, rot, h, 'metal');
    K.item(opt.name || '服务器机柜');
  };
  /* UPS 电池柜 */
  K.upsCab = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = 0.85, d = 0.65, h = 1.9;
    bx('dsteel', w, h, d, 0, h / 2, 0);
    bx('steel', w - 0.1, 1.0, 0.02, 0, 0.62, -d / 2 - 0.008);
    for (let i = 0; i < 4; i++) bx('dsteel', w - 0.16, 0.04, 0.02, 0, 0.28 + i * 0.22, -d / 2 - 0.022);
    bx('black', 0.34, 0.16, 0.03, -w / 2 + 0.26, h - 0.2, -d / 2 - 0.014); bx('scrG', 0.22, 0.09, 0.014, -w / 2 + 0.26, h - 0.2, -d / 2 - 0.034);
    bx('scrA', 0.05, 0.05, 0.02, w / 2 - 0.24, h - 0.16, -d / 2 - 0.02); bx('scrR', 0.05, 0.05, 0.02, w / 2 - 0.16, h - 0.16, -d / 2 - 0.02);
    for (let i = 0; i < 6; i++) bx('dsteel', w - 0.16, 0.03, 0.02, 0, h - 0.42 - i * 0.05, -d / 2 - 0.02);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h, 'metal');
    K.item('UPS 电源柜');
  };
  /* 机房精密空调 */
  K.crac = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const w = 1.1, d = 0.72, h = 1.95;
    bx('white', w, h, d, 0, h / 2, 0);
    bx('dsteel', w, 0.08, d, 0, 0.04, 0);
    for (let i = 0; i < 8; i++) bx('dsteel', w - 0.2, 0.045, 0.02, 0, 0.3 + i * 0.085, -d / 2 - 0.01);
    bx('steel', w - 0.14, 0.5, 0.02, 0, 1.34, -d / 2 - 0.008);
    bx('dsteel', 0.5, 0.16, 0.03, 0, 1.78, -d / 2 - 0.014); bx('scrG', 0.34, 0.09, 0.014, 0, 1.78, -d / 2 - 0.034);
    bx('scrB', 0.05, 0.05, 0.02, 0.34, 1.78, -d / 2 - 0.02); bx('scrA', 0.05, 0.05, 0.02, 0.42, 1.78, -d / 2 - 0.02);
    B.cyl('dsteel', 0.24, 0.24, 0.06, 14, x, FY + h + 0.02, z);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h + 0.04, 'metal');
    K.item('机房精密空调');
  };

  /* 指挥 / 监控操作台（操作员坐局部 -z 侧，显示器屏朝 -z；带键盘 / 电台 / 电话） */
  K.console = (x, z, rot = 0, w = 2.2, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot, rx); };
    const d = 0.86, h = 0.74;
    bx('dsteel', w, h, d * 0.6, 0, h / 2, 0.18);
    bx('dsteel', w, 0.08, d, 0, 0.04, 0);
    bx('dsteel', w - 0.1, 0.03, 0.02, 0, h * 0.55, -d * 0.3 - 0.012);
    bx('dsteel', w, 0.06, d * 0.78, 0, h + 0.02, -0.04, -0.14);
    bx('black', w - 0.16, 0.03, d * 0.46, 0, h + 0.075, -0.14, -0.14);
    bx('black', w * 0.36, 0.025, 0.2, -w * 0.23, h + 0.105, -0.14, -0.14); bx('black', w * 0.36, 0.025, 0.2, w * 0.2, h + 0.105, -0.14, -0.14);
    for (const [sx, sw2] of [[-w * 0.23, w * 0.34], [w * 0.2, w * 0.34]]) bx('dsteel', sw2, 0.012, 0.18, sx, h + 0.115, -0.14, -0.14);
    const n = w > 2.0 ? 3 : 2, mw = (w - 0.24) / n, sks = ['scrB', 'scrG', 'scrB', 'scrA', 'scrR'];
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + 0.12 + mw * (i + 0.5);
      bx('dsteel', 0.07, 0.24, 0.07, lx, h + 0.16, 0.26);
      bx('black', mw - 0.06, 0.42, 0.04, lx, h + 0.48, 0.2);
      const q = L(lx, 0.172), q2 = L(lx - mw * 0.16, 0.164), q3 = L(lx + mw * 0.2, 0.164);
      B.box(sks[(i + (opt.bank || 0)) % 5], mw - 0.18, 0.3, 0.012, q.x, FY + h + 0.5, q.z, rot);
      B.box('scrG', mw * 0.3, 0.05, 0.014, q2.x, FY + h + 0.38, q2.z, rot);
      B.box('white', mw * 0.22, 0.04, 0.014, q3.x, FY + h + 0.6, q3.z, rot);
    }
    // 电台 + 话筒 + 电话
    const r1 = L(w / 2 - 0.24, -0.1); B.box('black', 0.2, 0.1, 0.16, r1.x, FY + h + 0.14, r1.z, rot); B.cyl('dsteel', 0.012, 0.012, 0.36, 6, r1.x, FY + h + 0.36, r1.z); B.box('scrG', 0.08, 0.04, 0.02, r1.x, FY + h + 0.16, r1.z - 0.09, rot);
    const r2 = L(-w / 2 + 0.26, -0.12); B.box('black', 0.14, 0.06, 0.2, r2.x, FY + h + 0.12, r2.z, rot); B.box('dsteel', 0.1, 0.03, 0.07, r2.x, FY + h + 0.16, r2.z - 0.02, rot);
    const j1 = L(0.5, -0.16); B.cyl('rubber', 0.03, 0.04, 0.08, 8, j1.x, FY + h + 0.12, j1.z); B.cyl('black', 0.018, 0.018, 0.14, 6, j1.x, FY + h + 0.2, j1.z);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.06, rot, h + 0.16, 'metal');
    K.item(opt.name || '操作台');
  };

  /* 大屏视频墙（贴墙，屏幕朝局部 +z；无碰撞） */
  K.videoWall = (x, y, z, rot = 0, cols = 4, rows = 3, w = 4.4, h = 2.1) => {
    const L = K.loc(x, z, rot), cw = (w - 0.08 * (cols - 1)) / cols, ch = (h - 0.08 * (rows - 1)) / rows;
    B.box('black', w + 0.2, h + 0.2, 0.12, x, y, z, rot);
    B.box('dsteel', w + 0.34, 0.09, 0.22, x, y - h / 2 - 0.14, z, rot);
    const sks = ['scrB', 'scrG', 'scrB', 'scrA', 'scrB', 'scrR', 'scrG', 'scrB'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lx = -w / 2 + cw / 2 + c * (cw + 0.08), ly = h / 2 - ch / 2 - r * (ch + 0.08);
      const q = L(lx, 0.066);
      B.box(sks[(r * 3 + c * 5) % sks.length], cw, ch, 0.014, q.x, y + ly, q.z, rot);
      const q2 = L(lx - cw * 0.2, 0.076);
      B.box('black', cw * 0.5, ch * 0.1, 0.01, q2.x, y + ly - ch * 0.32, q2.z, rot);
      if ((r + c) % 3 === 0) { const q3 = L(lx + cw * 0.24, 0.078); B.box('white', cw * 0.24, ch * 0.22, 0.01, q3.x, y + ly + ch * 0.16, q3.z, rot); }
    }
    for (const sx of [-w / 2 + 0.3, w / 2 - 0.3]) { const q = L(sx, 0.09); B.box('scrR', 0.05, 0.05, 0.02, q.x, y - h / 2 - 0.02, q.z, rot); B.box('scrG', 0.05, 0.05, 0.02, q.x, y - h / 2 - 0.02, q.z, rot); }
    K.item('指挥中心视频墙');
  };

  /* 壁挂电视 / 大屏（屏幕朝局部 +z；rot 0 → 朝南） */
  K.tv = (x, y, z, rot = 0, w = 1.5, opt = {}) => {
    B.box('black', w + 0.06, w * 0.58 + 0.06, 0.07, x, y, z, rot);
    const c = Math.cos(rot), s = Math.sin(rot);
    const fx = x + s * 0.048, fz = z + c * 0.048;
    B.box(opt.col || 'scrB', w * 0.94, w * 0.5, 0.012, fx, y, fz, rot);
    B.box('scrG', w * 0.3, w * 0.08, 0.014, fx + c * w * 0.2, y - w * 0.16, fz - s * w * 0.2, rot);
    B.box('white', w * 0.5, w * 0.1, 0.014, fx - c * w * 0.14, y + w * 0.08, fz + s * w * 0.14, rot);
    B.box('scrA', w * 0.14, w * 0.06, 0.016, fx + c * w * 0.26, y + w * 0.16, fz - s * w * 0.26, rot);
    K.item(opt.name || '壁挂大屏');
  };
  /* 挂钟（表盘朝局部 +z） */
  K.clock = (x, y, z, rot = 0, r = 0.26) => {
    B.cyl('dsteel', r, r, 0.06, 18, x, y, z, Math.PI / 2, 0, rot);
    const s = Math.sin(rot), c = Math.cos(rot), fx = x + s * 0.036, fz = z + c * 0.036;
    B.cyl('white', r - 0.04, r - 0.04, 0.02, 18, fx, y, fz, Math.PI / 2, 0, rot);
    B.box('black', 0.02, r * 0.55, 0.014, fx + s * 0.012, y + r * 0.2, fz + c * 0.012, rot);
    B.box('black', 0.11, 0.02, 0.014, fx + 0.05 * c + s * 0.014, y, fz - 0.05 * s + c * 0.014, rot);
    K.item('挂钟');
  };

  /* 会议长桌（两侧麦克风 + 席位牌） */
  K.boardTable = (x, z, rot = 0, L0 = 8.2, W0 = 1.9, opt = {}) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const h = 0.78;
    bx('wood', L0, 0.07, W0, 0, h, 0);
    bx('dwood', L0 - 0.6, 0.06, W0 - 0.5, 0, h - 0.065, 0);
    bx('navy', L0 - 1.4, 0.02, 0.5, 0, h + 0.04, 0);
    for (const sx of [-L0 / 2 + 0.7, 0, L0 / 2 - 0.7]) bx('dwood', 0.42, 0.66, W0 - 0.7, sx, 0.38, 0);
    bx('dwood', L0 - 2.6, 0.09, 0.24, 0, 0.09, 0);
    const n = Math.floor(L0 / 1.5);
    for (let i = 0; i < n; i++) {
      const lx = -L0 / 2 + 0.78 + i * ((L0 - 1.56) / Math.max(1, n - 1));
      for (const sz of [-1, 1]) {
        const p = L(lx, sz * (W0 / 2 - 0.44)), q = L(lx, sz * (W0 / 2 - 0.3));
        B.cyl('dsteel', 0.07, 0.1, 0.03, 8, p.x, FY + h + 0.05, p.z);
        B.cyl('dsteel', 0.014, 0.014, 0.14, 6, p.x, FY + h + 0.12, p.z);
        B.box('black', 0.03, 0.045, 0.11, p.x, FY + h + 0.2, p.z, rot);
        B.box('white', 0.34, 0.09, 0.02, q.x, FY + h + 0.08, q.z, rot);
        B.box('navyD', 0.1, 0.045, 0.02, q.x - Math.cos(rot) * 0.1, FY + h + 0.085, q.z + Math.sin(rot) * 0.1, rot);
      }
    }
    bx('paper', 0.42, 0.02, 0.3, 0, h + 0.05, 0); bx('paper', 0.36, 0.02, 0.28, 0.5, h + 0.05, 0.04);
    K.colR(x, z, L0 / 2 + 0.02, W0 / 2 + 0.02, rot, h + 0.06, 'wood');
    K.item(opt.name || '会议长桌');
  };

  /* 演讲台（带话筒 + 徽标） */
  K.podium = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    bx('dwood', 0.96, 0.09, 0.66, 0, 0.045, 0);
    bx('dwood', 0.26, 1.02, 0.22, 0, 0.56, 0.03);
    bx('dwood', 0.76, 0.07, 0.54, 0, 1.07, 0);
    bx('dwood', 0.8, 0.07, 0.52, 0, 1.3, 0.02, -0.42);
    bx('gold', 0.5, 0.24, 0.02, 0, 0.78, -0.125);
    bx('red', 0.16, 0.16, 0.03, 0, 0.78, -0.14);
    const p1 = L(-0.2, 0.16); B.cyl('dsteel', 0.016, 0.016, 0.34, 6, p1.x, FY + 1.42, p1.z);
    const p2 = L(-0.2, 0.06); B.box('black', 0.045, 0.05, 0.1, p2.x, FY + 1.58, p2.z, rot);
    bx('paper', 0.3, 0.015, 0.22, 0.12, 1.4, 0.02, -0.42);
    K.colR(x, z, 0.44, 0.3, rot, 1.3, 'wood');
    K.item('演讲台');
  };

  /* 旁听 / 记者席排椅（靠背在局部 +z，面朝 -z） */
  K.rowSeat = (x, z, rot = 0, n = 6, col = 'navy') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const w = n * 0.6 + 0.08;
    bx('dsteel', w, 0.05, 0.14, 0, 0.34, 0.1);
    for (const s of [-1, 1]) bx('dsteel', 0.07, 0.5, 0.5, s * (w / 2 - 0.1), 0.25, 0);
    bx('dsteel', w, 0.05, 0.08, 0, 0.9, 0.31);
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + 0.34 + i * 0.6;
      bx(col, 0.5, 0.07, 0.42, lx, 0.47, -0.03);
      bx(col, 0.5, 0.52, 0.06, lx, 0.72, 0.28, -0.12);
      for (const s of [-1, 1]) bx('dsteel', 0.035, 0.03, 0.34, lx + s * 0.27, 0.6, -0.02);
    }
    K.colR(x, z, w / 2 + 0.02, 0.32, rot, 0.92, 'metal');
    K.item('旁听席排椅');
  };
  /* 等候排椅（金属框 + 座板，靠背在 +z，面朝 -z） */
  K.bench = (x, z, rot = 0, n = 4, col = 'navyL') => {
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
    K.item('等候排椅');
  };

  /* 室内旗架（kind 'cn' 国旗 / 'city' 市旗） */
  K.flag = (x, z, rot = 0, h = 2.7, kind = 'cn') => {
    const L = K.loc(x, z, rot), bx = (k, w, hh, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, hh, d, p.x, FY + ly, p.z, rot); };
    B.cyl('dsteel', 0.24, 0.28, 0.05, 12, x, FY + 0.03, z); B.cyl('gold', 0.05, 0.05, 0.1, 10, x, FY + 0.1, z);
    B.cyl('gold', 0.022, 0.022, h, 8, x, FY + 0.12 + h / 2, z);
    B.sphere('gold', 0.055, x, FY + 0.14 + h, z, 8, 6);
    const cloth = kind === 'cn' ? 'red' : 'navyL', cw = 0.5, ch = 0.78;
    const cp = L(0.27, 0); B.box(cloth, cw, ch, 0.03, cp.x, FY + 0.12 + h - ch / 2 - 0.08, cp.z, rot);
    if (kind === 'cn') {
      const s1 = L(0.1, 0); B.box('goldLight', 0.1, 0.1, 0.04, s1.x, FY + 0.12 + h - 0.2, s1.z, rot);
      for (const [sx, sy2] of [[0.24, 0.07], [0.3, 0.02], [0.3, -0.05], [0.24, -0.1]]) { const s = L(sx, 0); B.box('goldLight', 0.045, 0.045, 0.04, s.x, FY + 0.12 + h - 0.2 + sy2, s.z, rot); }
    } else {
      const s1 = L(0.27, 0); B.box('gold', 0.3, 0.1, 0.04, s1.x, FY + 0.12 + h - 0.32, s1.z, rot); B.box('goldLight', 0.12, 0.12, 0.04, s1.x - 0.07, FY + 0.12 + h - 0.24, s1.z, rot);
    }
    K.colR(x, z, 0.24, 0.24, rot, 0.5, 'metal');
    K.item(kind === 'cn' ? '国旗旗架' : '市旗旗架');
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
  /* 饮水机 */
  K.water = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('white', 0.36, 0.95, 0.34, 0, 0.48, 0);
    bx('dsteel', 0.3, 0.12, 0.03, 0, 0.84, -0.176); bx('scrR', 0.04, 0.04, 0.02, -0.07, 0.86, -0.2); bx('scrB', 0.04, 0.04, 0.02, 0.07, 0.86, -0.2);
    bx('dsteel', 0.3, 0.1, 0.06, 0, 0.7, -0.17);
    B.cyl('glass', 0.13, 0.13, 0.34, 12, x, FY + 1.15, z);
    K.colR(x, z, 0.2, 0.19, rot, 1.34, 'metal');
    K.item('饮水机');
  };
  /* 分类垃圾桶（装饰 / 可交互摆件，非容器） */
  K.bin = (x, z, rot = 0, col = 'fabG') => {
    B.box(col, 0.38, 0.58, 0.34, x, FY + 0.29, z, rot);
    B.box('dsteel', 0.4, 0.05, 0.36, x, FY + 0.6, z, rot);
    B.box('dsteel', 0.22, 0.03, 0.05, x, FY + 0.06, z, rot);
    B.box('white', 0.22, 0.1, 0.012, x + Math.sin(rot) * 0.175, FY + 0.42, z + Math.cos(rot) * 0.175, rot);
    K.colR(x, z, 0.2, 0.18, rot, 0.62, 'wood');
    K.item('分类垃圾桶');
  };
  /* 轮椅 */
  K.wheelchair = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.48, 0.04, 0.46, 0, 0.5, 0); bx('navyL', 0.46, 0.06, 0.44, 0, 0.55, 0);
    const bp = L(0, 0.23); B.box('dsteel', 0.46, 0.44, 0.04, bp.x, FY + 0.86, bp.z, rot, -0.1);
    bx('navyL', 0.42, 0.36, 0.03, 0, 0.87, 0.21);
    for (const s of [-1, 1]) {
      const p = L(s * 0.29, 0.06);
      B.torus('rubber', 0.28, 0.035, p.x, FY + 0.31, p.z, 0, rot + Math.PI / 2, 8, 18);
      B.torus('steel', 0.2, 0.015, p.x, FY + 0.31, p.z, 0, rot + Math.PI / 2, 6, 14);
      const f = L(s * 0.24, -0.22); B.cyl('rubber', 0.075, 0.075, 0.04, 10, f.x, FY + 0.075, f.z, 0, Math.PI / 2, rot);
      const a = L(s * 0.3, 0.2); B.box('dsteel', 0.04, 0.04, 0.34, a.x, FY + 0.74, a.z, rot);
      bx('steel', 0.03, 0.26, 0.03, s * 0.24, 0.22, -0.22);
      const ft = L(s * 0.17, -0.42); B.box('dsteel', 0.13, 0.025, 0.07, ft.x, FY + 0.14, ft.z, rot);
      bx('steel', 0.03, 0.03, 0.26, s * 0.24, 0.12, -0.3);
    }
    K.colR(x, z, 0.36, 0.42, rot, 1.0, 'metal');
    K.item('轮椅');
  };

  /* 取号机（kind 'ticket'）/ 政务服务自助终端（kind 'self'）；正面 = 局部 -z */
  K.kiosk = (x, z, rot = 0, kind = 'ticket') => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    if (kind === 'ticket') {
      bx('white', 0.62, 1.48, 0.42, 0, 0.74, 0);
      bx('teal', 0.68, 0.14, 0.46, 0, 1.52, 0);
      const sp = L(0, -0.28); B.box('dsteel', 0.54, 0.46, 0.08, sp.x, FY + 1.22, sp.z, rot, 0.42);
      const sp2 = L(0, -0.327); B.box('scrB', 0.46, 0.38, 0.02, sp2.x, FY + 1.24, sp2.z, rot, 0.42);
      bx('dsteel', 0.32, 0.05, 0.16, 0, 0.96, -0.25); bx('black', 0.2, 0.03, 0.03, 0, 0.86, -0.215);
      bx('scrG', 0.2, 0.06, 0.02, 0, 1.06, -0.215); bx('scrA', 0.5, 0.05, 0.02, 0, 1.6, -0.232);
      bx('dsteel', 0.1, 0.1, 0.03, 0.24, 1.56, -0.23);
      K.colR(x, z, 0.34, 0.24, rot, 1.6, 'metal');
      K.item('排队取号机');
    } else {
      bx('white', 0.7, 1.5, 0.44, 0, 0.75, 0);
      bx('teal', 0.74, 0.2, 0.48, 0, 1.6, 0);
      bx('dsteel', 0.58, 0.66, 0.06, 0, 1.22, -0.24); bx('black', 0.56, 0.62, 0.03, 0, 1.22, -0.26);
      const sc = L(0, -0.285); B.box('scrB', 0.5, 0.56, 0.016, sc.x, FY + 1.22, sc.z, rot);
      bx('scrG', 0.36, 0.07, 0.02, 0, 1.36, -0.297); bx('white', 0.3, 0.05, 0.02, 0, 1.46, -0.297); bx('scrA', 0.16, 0.06, 0.02, -0.1, 1.06, -0.297);
      bx('dsteel', 0.56, 0.05, 0.26, 0, 0.9, -0.33); bx('black', 0.46, 0.02, 0.18, 0, 0.93, -0.33);
      bx('glass', 0.3, 0.02, 0.2, 0.14, 1.52, -0.24); bx('black', 0.16, 0.02, 0.08, -0.22, 0.98, -0.22);
      bx('dsteel', 0.2, 0.14, 0.03, 0.24, 1.6, -0.245); bx('scrR', 0.1, 0.06, 0.014, 0.24, 1.6, -0.265);
      K.colR(x, z, 0.37, 0.26, rot, 1.7, 'metal');
      K.item('政务服务自助终端');
    }
  };

  /* 数码复合机 / 复印机 */
  K.copier = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const w = 0.94, d = 0.66, h = 1.12;
    bx('white', w, 0.76, d, 0, 0.38, 0);
    bx('dsteel', w + 0.02, 0.24, d - 0.06, 0, 0.88, 0.02);
    bx('white', w, 0.1, d, 0, 1.05, 0); bx('dsteel', w - 0.1, 0.03, d - 0.12, 0, 1.115, 0);
    bx('dsteel', w - 0.14, 0.05, d * 0.46, 0, 0.99, -d / 2 - 0.08, 0.4);
    for (let i = 0; i < 3; i++) { bx('cream', w - 0.14, 0.2, 0.03, 0, 0.17 + i * 0.23, -d / 2 - 0.012); bx('dsteel', w - 0.36, 0.03, 0.03, 0, 0.21 + i * 0.23, -d / 2 - 0.03); }
    bx('black', 0.26, 0.12, 0.03, w / 2 - 0.2, 0.84, -d / 2 - 0.02); bx('scrG', 0.18, 0.06, 0.014, w / 2 - 0.2, 0.85, -d / 2 - 0.038);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.03, rot, h, 'metal');
    K.item('数码复合机');
  };

  /* 大幅面绘图仪（带脚架 / 纸卷 / 出图台） */
  K.plotter = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const w = 1.5, d = 0.62;
    for (const sx of [-w / 2 + 0.1, w / 2 - 0.1]) { bx('dsteel', 0.07, 0.86, 0.07, sx, 0.43, 0.18); bx('dsteel', 0.07, 0.86, 0.07, sx, 0.43, -0.18); bx('steel', 0.05, 0.05, 0.5, sx, 0.04, 0); }
    bx('white', w, 0.4, d, 0, 1.06, 0);
    bx('dsteel', w - 0.06, 0.06, 0.04, 0, 1.0, -d / 2 - 0.02);
    bx('paper', w - 0.3, 0.02, 0.32, 0, 1.0, -d / 2 - 0.16, 0.5);
    bx('scrB', w - 0.2, 0.05, 0.02, 0, 1.18, -d / 2 - 0.02);
    const r1 = L(0, 0.16); B.cyl('paper', 0.085, 0.085, w - 0.24, 10, r1.x, FY + 1.34, r1.z, 0, Math.PI / 2, rot);
    bx('dsteel', w, 0.05, 0.03, 0, 1.3, 0.24);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.1, rot, 1.2, 'metal');
    K.item('大幅面绘图仪');
  };

  /* 绘图桌（倾斜图板 + 蓝图 + 台灯） */
  K.draftTable = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz, rx = 0) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot, rx); };
    const w = 1.32, d = 0.74, h = 0.86;
    for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) for (const sz of [-d / 2 + 0.14, d / 2 - 0.1]) bx('dsteel', 0.06, h - 0.06, 0.06, sx, (h - 0.06) / 2, sz);
    bx('steel', w - 0.1, 0.04, 0.08, 0, 0.32, 0.14);
    bx('dwood', w, 0.06, d, 0, h, 0.02, -0.28);
    bx('paper', w - 0.24, 0.012, d - 0.24, 0.02, h + 0.04, -0.02, -0.28);
    bx('blue', w - 0.5, 0.012, d - 0.42, 0, h + 0.05, 0.0, -0.28);
    bx('white', w - 0.6, 0.008, 0.05, 0, h + 0.06, -0.1, -0.28); bx('white', w - 0.7, 0.008, 0.04, -0.04, h + 0.06, 0.04, -0.28);
    const l1 = L(w / 2 - 0.16, 0.22); B.cyl('steel', 0.05, 0.06, 0.02, 8, l1.x, FY + h - 0.02, l1.z); B.cyl('steel', 0.014, 0.014, 0.4, 6, l1.x, FY + h + 0.16, l1.z); B.cyl('lampWarm', 0.08, 0.11, 0.1, 10, l1.x - 0.05, FY + h + 0.36, l1.z);
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.06, rot, h + 0.06, 'wood');
    K.item('绘图桌');
  };

  /* 城市规划沙盘（5.0 × 3.0m 展示台 + 微缩城市） */
  K.cityModel = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    const W = 5.0, D = 3.0, H = 0.78;
    bx('dwood', W - 0.12, 0.66, D - 0.12, 0, 0.37, 0);
    bx('dwood', W, 0.1, D, 0, H - 0.02, 0);
    bx('gold', W + 0.04, 0.05, D + 0.04, 0, H - 0.06, 0);
    bx('dsteel', W - 0.3, 0.08, D - 0.3, 0, 0.04, 0);
    for (const sx of [-W / 2 + 0.2, 0, W / 2 - 0.2]) bx('dwood', 0.14, 0.7, 0.14, sx, 0.35, -D / 2 + 0.2);
    bx('dsteel', W - 0.3, 0.04, D - 0.3, 0, H + 0.05, 0);
    // 海湾 / 河流
    bx('blue', 1.5, 0.03, 1.05, 1.28, H + 0.085, 0.68); bx('blue', 0.55, 0.03, 1.5, 1.8, H + 0.085, -0.1); bx('blue', 0.4, 0.03, 0.7, 1.34, H + 0.085, -0.42);
    // 主干道 + 环路
    bx('walk', 4.4, 0.02, 0.2, 0, H + 0.08, 0.02); bx('walk', 0.18, 0.02, 2.4, -0.92, H + 0.08, 0); bx('walk', 0.16, 0.02, 2.4, 0.5, H + 0.08, 0);
    bx('walk', 2.9, 0.02, 0.16, -0.4, H + 0.08, -1.02); bx('paintW', 4.3, 0.012, 0.03, 0, H + 0.095, 0.02);
    // 微缩楼群（伪随机但确定）
    let seed = Math.round(Math.abs(x * 3 + z * 7)) % 97 + 13;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const cols = ['white', 'cream', 'steel', 'fabGrey', 'teal', 'fabB', 'white', 'fabY', 'navyL'];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const lx = -2.08 + i * 0.76 + rnd() * 0.1, lz = -0.98 + j * 0.68 + rnd() * 0.1;
      if (lx > 0.62 && lz > 0.12) continue;
      if (Math.abs(lz - 0.02) < 0.18 || Math.abs(lx + 0.92) < 0.12 || Math.abs(lx - 0.5) < 0.11 || Math.abs(lz + 1.02) < 0.14) continue;
      if (rnd() < 0.14) continue;
      const hh = 0.1 + Math.floor(rnd() * 5) * 0.1, bw = 0.26 + rnd() * 0.18, bd = 0.24 + rnd() * 0.16;
      bx(cols[Math.floor(rnd() * cols.length)], bw, hh, bd, lx, H + 0.09 + hh / 2, lz);
      if (rnd() < 0.45) bx('scrA', 0.035, 0.035, 0.035, lx, H + 0.1 + hh, lz);
      if (rnd() < 0.3) bx('scrB', bw * 0.5, 0.03, 0.02, lx, H + 0.09 + hh * 0.6, lz - bd / 2 - 0.005);
    }
    // 地标：明珠塔 / 市政大楼 / 体育场 / 港口吊机
    const t1 = L(-1.3, -0.72); B.cyl('steel', 0.035, 0.06, 0.72, 8, t1.x, FY + H + 0.44, t1.z); B.sphere('scrR', 0.09, t1.x, FY + H + 0.62, t1.z, 8, 6); B.sphere('scrB', 0.07, t1.x, FY + H + 0.82, t1.z, 8, 6); B.cyl('steel', 0.012, 0.02, 0.2, 6, t1.x, FY + H + 0.93, t1.z);
    const t2 = L(-0.32, -0.62); bx('white', 0.42, 0.3, 0.3, -0.32, H + 0.26, -0.62); bx('gold', 0.44, 0.05, 0.32, -0.32, H + 0.42, -0.62); bx('redLight', 0.1, 0.12, 0.06, -0.32, H + 0.5, -0.74);
    const t3 = L(1.05, -0.92); B.torus('white', 0.2, 0.05, t3.x, FY + H + 0.16, t3.z, 0, 0, 8, 18); bx('leaf', 0.22, 0.02, 0.18, 1.05, H + 0.14, -0.92);
    const t4 = L(2.02, 0.86); B.cyl('red', 0.03, 0.03, 0.4, 6, t4.x, FY + H + 0.3, t4.z); B.box('red', 0.5, 0.04, 0.04, t4.x - 0.2, FY + H + 0.48, t4.z, 0.5); B.box('fabB', 0.16, 0.1, 0.12, t4.x - 0.4, FY + H + 0.3, t4.z);
    // 微缩绿植
    for (let k = 0; k < 16; k++) { const lx = -2.3 + rnd() * 4.5, lz = -1.15 + rnd() * 2.3; if (lx > 0.55 && lz > 0.05) continue; const p = L(lx, lz); B.cyl('trunk', 0.012, 0.016, 0.08, 5, p.x, FY + H + 0.13, p.z); B.sphere('leaf', 0.06, p.x, FY + H + 0.2, p.z, 6, 4); }
    // 标记针
    for (const [px, pz] of [[-1.75, 0.86], [0.3, -0.42], [0.86, 1.04], [-0.2, 1.06]]) { const p = L(px, pz); B.cyl('red', 0.012, 0.012, 0.18, 5, p.x, FY + H + 0.18, p.z); B.box('red', 0.09, 0.07, 0.03, p.x, FY + H + 0.29, p.z); }
    // 前侧标题牌
    bx('gold', 2.2, 0.18, 0.03, 0, 0.62, -D / 2 - 0.02);
    K.colR(x, z, W / 2 + 0.02, D / 2 + 0.02, rot, 1.05, 'wood');
    K.item('滨海市规划沙盘');
  };

  /* 墙面公示栏 / 展板 / 蓝图（挂墙，无碰撞；rot：版面朝局部 +z） */
  K.wallBoard = (x, y, z, rot = 0, w = 2.2, h = 1.1, opt = {}) => {
    const s = Math.sin(rot), c = Math.cos(rot), L = K.loc(x, z, rot);
    B.box(opt.frame || 'dwood', w + 0.1, h + 0.1, 0.05, x, y, z, rot);
    const fx = x + s * 0.032, fz = z + c * 0.032;
    B.box(opt.bg || 'paper', w - 0.06, h - 0.06, 0.02, fx, y, fz, rot);
    const cols = opt.cols || ['white', 'scrB', 'fabR', 'fabY', 'white', 'fabG', 'white', 'scrA'];
    for (let i = 0; i < 6; i++) {
      const lx = -w / 2 + w / 6 + (i % 3) * (w / 3), ly = (i < 3 ? 0.26 : -0.24) * h;
      const p = L(lx, 0.048);
      B.box(cols[(i + (opt.seed || 0)) % cols.length], w / 6.6, h * 0.3, 0.012, p.x, y + ly, p.z, rot);
      const q = L(lx, 0.056);
      if (i % 2 === 0) B.box('white', w / 8.5, h * 0.06, 0.01, q.x, y + ly - h * 0.1, q.z, rot);
    }
    K.item(opt.name || '公示栏');
  };
  /* 展板（立式，正面 = 局部 -z） */
  K.standBoard = (x, z, rot = 0, w = 1.4, h = 2.0) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    bx('dsteel', w + 0.2, 0.08, 0.6, 0, 0.04, 0.02);
    for (const s of [-1, 1]) bx('dsteel', 0.07, h, 0.07, s * (w / 2 - 0.04), h / 2 + 0.06, 0);
    bx('dsteel', w, h, 0.08, 0, h / 2 + 0.1, 0);
    bx('white', w - 0.14, h - 0.2, 0.02, 0, h / 2 + 0.1, -0.052);
    bx('scrB', w - 0.3, (h - 0.4) * 0.52, 0.014, -0.02, h * 0.68, -0.066);
    bx('scrG', w - 0.3, (h - 0.4) * 0.2, 0.014, -0.02, h * 0.36, -0.066);
    bx('fabY', w * 0.4, (h - 0.4) * 0.1, 0.014, -w * 0.16, h * 0.25, -0.066);
    K.colR(x, z, w / 2 + 0.1, 0.32, rot, h + 0.1, 'metal');
    K.item('规划展板');
  };

  /* 摄像机三脚架（镜头朝局部 -z） */
  K.pressCamera = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    for (const a of [0, 2.094, 4.189]) { const px = x + Math.cos(a + rot) * 0.2, pz = z - Math.sin(a + rot) * 0.2; B.box('dsteel', 0.035, 1.22, 0.035, px, FY + 0.6, pz, a + rot, 0, 0.3); }
    B.cyl('dsteel', 0.05, 0.05, 0.14, 8, x, FY + 1.24, z);
    bx('dsteel', 0.12, 0.06, 0.2, 0, 1.34, 0);
    bx('black', 0.34, 0.28, 0.56, 0, 1.52, -0.04);
    const p1 = L(0, -0.38); B.cyl('dsteel', 0.1, 0.095, 0.32, 12, p1.x, FY + 1.52, p1.z, Math.PI / 2, 0, rot);
    const p2 = L(0, -0.55); B.cyl('glass', 0.085, 0.085, 0.03, 12, p2.x, FY + 1.52, p2.z, Math.PI / 2, 0, rot);
    bx('dsteel', 0.3, 0.08, 0.3, 0, 1.72, -0.04);
    bx('black', 0.2, 0.14, 0.04, 0, 1.5, 0.26); bx('scrB', 0.16, 0.1, 0.014, 0, 1.5, 0.284);
    bx('redLight', 0.05, 0.05, 0.03, 0.13, 1.7, -0.1);
    bx('dsteel', 0.03, 1.1, 0.03, 0.24, 1.25, 0.1, -0.3, 0, 0); // 云台手柄
    K.col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.7, 'metal');
    K.item('摄像机三脚架');
  };
  /* 摄影补光灯（三脚灯架 + 柔光箱） */
  K.lightStand = (x, z, rot = 0) => {
    for (const a of [0, 2.094, 4.189]) { const px = x + Math.cos(a + rot) * 0.18, pz = z - Math.sin(a + rot) * 0.18; B.box('dsteel', 0.03, 1.2, 0.03, px, FY + 0.6, pz, a + rot, 0, 0.26); }
    B.cyl('steel', 0.022, 0.022, 1.1, 6, x, FY + 1.6, z);
    const L = K.loc(x, z, rot), p = L(0, 0);
    B.box('black', 0.56, 0.62, 0.14, p.x, FY + 2.34, p.z, rot);
    const q = L(0, -0.08); B.box('lampOn', 0.48, 0.54, 0.02, q.x, FY + 2.34, q.z, rot);
    const f = L(0, -0.14); B.box('white', 0.6, 0.16, 0.08, f.x, FY + 2.06, f.z, rot);
    K.col(x - 0.26, z - 0.26, x + 0.26, z + 0.26, 1.9, 'metal');
    K.item('摄影补光灯');
  };

  /* 态势沙盘台（应急指挥用：地形 + 标记 + 侧屏） */
  K.situTable = (x, z, rot = 0, w = 3.6, d = 1.0) => {
    const L = K.loc(x, z, rot), bx = (k, ww, hh, dd, lx, ly, lz) => { const p = L(lx, lz); B.box(k, ww, hh, dd, p.x, FY + ly, p.z, rot); };
    const h = 0.9;
    bx('dsteel', w - 0.2, 0.68, d - 0.2, 0, 0.36, 0);
    bx('dsteel', w, 0.08, d, 0, h - 0.02, 0);
    bx('walk', w - 0.24, 0.03, d - 0.24, 0, h + 0.03, 0);
    bx('blue', w * 0.3, 0.035, d * 0.42, -w * 0.2, h + 0.035, 0.12);
    bx('leaf', w * 0.22, 0.04, d * 0.34, w * 0.16, h + 0.035, -0.1);
    bx('paintY', w * 0.36, 0.04, 0.05, 0, h + 0.04, -0.16);
    for (const [px, pz, col] of [[-0.9, 0.2, 'red'], [-0.3, -0.18, 'scrA'], [0.4, 0.14, 'red'], [0.95, -0.12, 'fabB'], [-1.35, -0.1, 'scrG']]) {
      const p = L(px, pz); B.cyl('dsteel', 0.012, 0.012, 0.12, 5, p.x, FY + h + 0.12, p.z); B.box(col, 0.07, 0.06, 0.07, p.x, FY + h + 0.2, p.z);
    }
    for (let i = 0; i < 4; i++) { const p = L(-w / 2 + 0.5 + i * (w - 1.0) / 3, 0.34); B.box(i % 2 ? 'black' : 'dsteel', 0.4, 0.24, 0.03, p.x, FY + h + 0.26, p.z, rot, -0.3); const q = L(-w / 2 + 0.5 + i * (w - 1.0) / 3, 0.323); B.box(['scrB', 'scrG', 'scrA', 'scrB'][i], 0.34, 0.18, 0.012, q.x, FY + h + 0.26, q.z, rot, -0.3); }
    K.colR(x, z, w / 2 + 0.02, d / 2 + 0.02, rot, h + 0.12, 'metal');
    K.item('态势沙盘台');
  };

  /* 茶水台（咖啡机 + 杯架 + 净水） */
  K.coffee = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('dsteel', 0.92, 0.86, 0.58, 0, 0.43, 0); bx('marble', 0.98, 0.05, 0.62, 0, 0.885, 0);
    bx('dsteel', 0.34, 0.42, 0.3, -0.22, 1.12, 0.1); bx('black', 0.28, 0.14, 0.02, -0.22, 1.26, -0.055); bx('scrR', 0.06, 0.04, 0.014, -0.14, 1.28, -0.07); bx('scrB', 0.06, 0.04, 0.014, -0.24, 1.28, -0.07);
    bx('black', 0.12, 0.02, 0.14, -0.22, 0.98, -0.08); bx('white', 0.1, 0.1, 0.1, -0.22, 0.96, -0.08);
    for (let i = 0; i < 4; i++) B.cyl('white', 0.04, 0.035, 0.09, 8, L(0.12 + (i % 2) * 0.12, -0.06 - Math.floor(i / 2) * 0.13).x, FY + 0.96, L(0.12 + (i % 2) * 0.12, -0.06 - Math.floor(i / 2) * 0.13).z);
    bx('steel', 0.3, 0.18, 0.26, 0.3, 1.0, 0.12); bx('glass', 0.26, 0.02, 0.22, 0.3, 1.1, 0.12);
    K.colR(x, z, 0.5, 0.32, rot, 0.92, 'metal');
    K.item('茶水台');
  };

  /* 安检门（沿世界 x 摆放：立柱 x±1.65，中间净宽 2.9m；只给立柱碰撞） */
  K.securityGate = (x, z) => {
    const px = [-1.65, 1.65];
    for (const s of px) {
      B.box('steel', 0.36, 2.2, 0.34, x + s, FY + 1.1, z);
      B.box('dsteel', 0.4, 0.14, 0.38, x + s, FY + 0.07, z);
      B.box('scrG', 0.04, 0.9, 0.03, x + s - Math.sign(s) * 0.185, FY + 1.1, z);
      m.addBox(x + s - 0.19, FY, z - 0.18, x + s + 0.19, FY + 2.25, z + 0.18, 'metal');
    }
    B.box('dsteel', 3.7, 0.2, 0.34, x, FY + 2.32, z);
    B.box('teal', 0.8, 0.26, 0.06, x, FY + 2.32, z - 0.2); B.box('white', 0.66, 0.16, 0.02, x, FY + 2.32, z - 0.235);
    K.item('安检门');
  };

  /* 灭火器箱（贴墙，带碰撞） */
  K.fireBox = (x, z, rot = 0) => {
    const L = K.loc(x, z, rot), bx = (k, w, h, d, lx, ly, lz) => { const p = L(lx, lz); B.box(k, w, h, d, p.x, FY + ly, p.z, rot); };
    bx('red', 0.52, 0.66, 0.24, 0, 0.34, 0);
    B.cyl('white', 0.07, 0.07, 0.36, 8, L(-0.11, 0).x, FY + 0.37, L(-0.11, 0).z);
    B.cyl('red', 0.07, 0.07, 0.36, 8, L(0.11, 0).x, FY + 0.37, L(0.11, 0).z);
    bx('white', 0.34, 0.12, 0.02, 0, 0.5, -0.13);
    K.colR(x, z, 0.27, 0.14, rot, 0.7, 'metal');
    K.item('灭火器箱');
  };
  return K;
}

/* ═══════════════════════ 主入口 ═══════════════════════ */
export function buildMunicipal(m) {
  if (!m || m.municipal) return m && m.municipal;
  const group = m.group || m.scene;

  /* ── 外壳：可进入建筑（外墙 / 地板 / 天花 / 北门 / 招牌 / 碰撞 / 雷达） ── */
  m._enterableBuilding({
    x0: X0, z0: Z0, x1: X1, z1: Z1, h: HH, name: MUNI_INFO.name, sub: 'BINHAI CITY HALL · 市民服务中心 · 政务服务',
    accent: ACCENT, facade: 0xd3d9e2, doorSide: 'north', doorPos: DOOR_X, light: false,
    shopStyle: { floor: 'tileIvory', ceil: 'coffer', lamp: 'panel', light: 0xfff3dd },
    props: [],
  });
  const bld = m.buildings[m.buildings.length - 1] || { x0: X0, z0: Z0, x1: X1, z1: Z1, h: HH, name: MUNI_INFO.name };

  const B = new Builder();
  const K = makeKit(m, B);

  /* ── 房间登记（12 个区域：大厅 + 走廊 + 10 个封闭功能房间） ── */
  const rooms = [];
  const mkRoom = (id, name, en, x0, x1, z0, z1) => { const r = { id, name, en, x0, x1, z0, z1, items: [], loot: [], npcs: [] }; rooms.push(r); return r; };
  const R = {
    lobby:    mkRoom('lobby', '市民办事大厅', 'CITIZEN SERVICE HALL', RL[0], RL[1], RZN[0], RZM[1]),
    mayor:    mkRoom('mayor', '市长办公室', "MAYOR'S OFFICE", RW[0], RW[1], RZN[0], RZN[1]),
    planning: mkRoom('planning', '城建规划科', 'URBAN PLANNING', RW[0], RW[1], RZM[0], RZM[1]),
    archive:  mkRoom('archive', '档案室', 'CITY ARCHIVES', RW[0], XW - T / 2, RZS[0], RZS[1]),
    server:   mkRoom('server', '机房', 'DATA CENTER', XW + T / 2, RW[1], RZS[0], RZS[1]),
    council:  mkRoom('council', '市议会会议厅', 'CITY COUNCIL CHAMBER', RE[0], RE[1], RZN[0], RZN[1]),
    permits:  mkRoom('permits', '行政审批科', 'ADMIN APPROVALS', RE[0], RE[1], RZM[0], RZM[1]),
    finance:  mkRoom('finance', '财政税务科', 'FINANCE & TAXATION', RE[0], RE[1], RZS[0], RZS[1]),
    command:  mkRoom('command', '应急指挥中心', 'EMERGENCY COMMAND', RL[0], CX1 - T / 2, RZS[0], RZS[1]),
    press:    mkRoom('press', '新闻发布厅', 'PRESS BRIEFING HALL', CX1 + T / 2, CX2 - T / 2, RZS[0], RZS[1]),
    security: mkRoom('security', '安保监控室', 'SECURITY & CCTV', CX2 + T / 2, RL[1], RZS[0], RZS[1]),
    corridor: mkRoom('corridor', '一层走廊', 'MAIN CORRIDOR', RW[0], RE[1], RZC[0], RZC[1]),
  };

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
  const corrGap = { a: ZC0 - T / 2, b: ZC1 + T / 2, pass: true, top: FY + 2.85 };
  wallRun('x', WXW, ZT, ZB, [corrGap, { a: 321.56 - DW2, b: 321.56 + DW2 }, { a: 334.0 - DW2, b: 334.0 + DW2 }]);
  wallRun('x', WXE, ZT, ZB, [corrGap, { a: 321.56 - DW2, b: 321.56 + DW2 }, { a: 334.0 - DW2, b: 334.0 + DW2 }]);
  wallRun('z', ZM, XL, WXW - T / 2, []);
  wallRun('z', ZM, WXE + T / 2, XR, []);
  wallRun('z', ZC0, XL, WXW - T / 2, []);
  wallRun('z', ZC0, WXE + T / 2, XR, []);
  const southDoors = [[-194.69, 'archive'], [-184.25, 'server'], [-172.85, 'command'], [-160.45, 'press'], [-147.6, 'security'], [-130.56, 'finance']];
  wallRun('z', ZC1, XL, XR, southDoors.map(d => ({ a: d[0] - DW2, b: d[0] + DW2 })));
  wallRun('x', XW, ZC1 + T / 2, ZB, []);
  wallRun('x', CX1, ZC1 + T / 2, ZB, []);
  wallRun('x', CX2, ZC1 + T / 2, ZB, []);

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
  doorSet('x', WXW, 321.56, 1); doorSet('x', WXW, 334.0, 1);
  doorSet('x', WXE, 321.56, -1); doorSet('x', WXE, 334.0, -1);
  plaque('市长办公室', WXW + T / 2 + 0.035, 2.9, 321.56, Math.PI / 2, "MAYOR'S OFFICE · 接待室");
  plaque('城建规划科', WXW + T / 2 + 0.035, 2.9, 334.0, Math.PI / 2, 'URBAN PLANNING · 规划成果展示');
  plaque('市议会会议厅', WXE - T / 2 - 0.035, 2.9, 321.56, -Math.PI / 2, 'CITY COUNCIL CHAMBER · 旁听席');
  plaque('行政审批科', WXE - T / 2 - 0.035, 2.9, 334.0, -Math.PI / 2, 'ADMIN APPROVALS · 受理窗口');
  const doorName = {
    archive: ['档案室', 'CITY ARCHIVES · 密集架库房'],
    server: ['机房', 'DATA CENTER · 网络核心机房'],
    command: ['应急指挥中心', 'EMERGENCY COMMAND CENTER'],
    press: ['新闻发布厅', 'PRESS BRIEFING HALL · 记者席'],
    security: ['安保监控室', 'SECURITY & CCTV · 监控中心'],
    finance: ['财政税务科', 'FINANCE & TAXATION · 税费征收'],
  };
  for (const [dx, id] of southDoors) {
    doorSet('z', ZC1, dx, -1);
    plaque(doorName[id][0], dx, 2.9, ZC1 - T / 2 - 0.035, Math.PI, doorName[id][1]);
  }

  /* 画布文字牌（室内背景板 / 室外导视） */
  const textPlate = (text, sub, x, y, z, ry, w, h, opt = {}) => {
    try {
      const bg = opt.bg || '#12233b', fg = opt.fg || '#ffe9b0', acc = opt.acc || '#ffd257';
      const tex = m._canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.strokeStyle = acc; g.lineWidth = Math.max(4, H * 0.035); g.strokeRect(H * 0.05, H * 0.07, W - H * 0.1, H - H * 0.14);
        let tx = W / 2;
        if (opt.emblem) {
          const ex = H * 0.46, cy = H * 0.5, r = H * 0.27;
          g.fillStyle = '#c1282b'; g.beginPath(); g.arc(ex, cy, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = acc; g.beginPath(); g.arc(ex, cy, r * 0.78, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#c1282b'; g.beginPath();
          for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.2 : r * 0.46, a = -Math.PI / 2 + i * Math.PI / 5; const px = ex + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
          g.closePath(); g.fill();
          tx = W * 0.58;
        }
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = fg; g.font = `900 ${Math.floor(H * (sub ? 0.4 : 0.5))}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
        g.fillText(text, tx, H * (sub ? 0.4 : 0.52));
        if (sub) { g.fillStyle = acc; g.font = `700 ${Math.floor(H * 0.17)}px system-ui,sans-serif`; g.fillText(sub, tx, H * 0.76); }
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
      mesh.position.set(x, y, z); mesh.rotation.y = ry; group.add(mesh);
    } catch (e) {}
  };
  /* 地面贴花（canvas 纹理朝上平铺） */
  const floorDecal = (tex, x, z, w, h, rotZ = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = rotZ; mesh.position.set(x, FY + 0.014, z); group.add(mesh);
  };

  /* ══════════════════════════════════════════════════════════════
   *  ① 市民办事大厅（中块北侧，24.6m 深）
   * ══════════════════════════════════════════════════════════════ */
  {
    const r = R.lobby; K.room = r;
    const WIN = [['公安户政', 'PUBLIC SECURITY'], ['社保医保', 'SOCIAL SECURITY'], ['税务登记', 'TAXATION'], ['不动产登记', 'REAL ESTATE'], ['综合受理', 'GENERAL SERVICE']];
    // 东侧 5 个服务窗口联排柜台（办事员在东侧，群众在西侧）
    K.counter(-145.4, 325.15, Math.PI / 2, 12.0, { body: 'white', top: 'marble', band: 'gold', h: 1.08, glass: true, pc: [4.8, 2.4, 0, -2.4, -4.8], name: '政务服务窗口柜台' });
    // 窗口门楣横梁 + 吊杆 + 各窗口招牌背板
    B.box('dsteel', 0.12, 0.12, 12.1, -145.32, 2.98, 325.15);
    for (const hz of [319.6, 325.15, 330.7]) B.box('dsteel', 0.06, YC - 2.98, 0.06, -145.32, (YC + 2.98) / 2, hz);
    r.items.push('窗口门楣招牌');
    for (let i = 0; i < 5; i++) {
      const wz = 320.35 + i * 2.4;
      B.box('teal', 0.08, 0.52, 2.16, -145.34, 2.62, wz);
      B.box('gold', 0.09, 0.06, 2.16, -145.34, 2.34, wz);
      B.box('dsteel', 0.04, 0.36, 0.04, -145.34, 2.78, wz - 0.7); B.box('dsteel', 0.04, 0.36, 0.04, -145.34, 2.78, wz + 0.7);
      plaque(`${i + 1} 号窗口 · ${WIN[i][0]}`, -145.26, 2.62, wz, -Math.PI / 2, WIN[i][1]);
      K.chair(-144.3, wz, Math.PI / 2, 'staff', 'navyL');
      // 台面小件：评价器 / 指示牌
      B.box('black', 0.06, 0.14, 0.12, -143.2, FY + 1.16, wz + 0.2);
      B.box('scrG', 0.05, 0.06, 0.02, -143.16, FY + 1.2, wz + 0.2);
    }
    r.items.push('窗口评价器');
    // 挂钟（西墙上方）与叫号屏（东墙）
    K.clock(-178.7, FY + 3.05, 326.2, Math.PI / 2, 0.28);
    K.tv(-141.06, FY + 2.5, 337.2, -Math.PI / 2, 1.6, { col: 'scrG', name: '排队叫号屏' });
    // 取号机 ×2 + 自助终端 ×2（北墙门两侧）
    K.kiosk(-163.9, 315.74, Math.PI, 'ticket'); K.kiosk(-162.5, 315.74, Math.PI, 'ticket');
    K.kiosk(-157.5, 315.74, Math.PI, 'self'); K.kiosk(-156.1, 315.74, Math.PI, 'self');
    // 导询台（正面朝北，引导员在南侧）
    K.counter(-166.2, 320.6, 0, 3.0, { body: 'white', top: 'teal', band: 'gold', pc: [-0.7, 0.5], sign: true, name: '导询台', h: 1.08, d: 0.72 });
    B.box('red', 0.5, 0.5, 0.04, -166.2, FY + 1.06, 320.17); B.box('white', 0.34, 0.09, 0.04, -166.2, FY + 1.06, 320.14); B.box('white', 0.09, 0.34, 0.04, -166.2, FY + 1.06, 320.14);
    r.items.push('导询台市政徽标');
    // 安检门 + 保安岗
    K.securityGate(-160, 318.4);
    B.box('teal', 0.6, 0.5, 0.4, -155.8, FY + 0.25, 318.4); K.col(-156.15, 318.15, -155.45, 318.65, 0.55, 'wood'); K.item('保安值勤台');
    // 西墙公示大屏 + 公告栏 + 填单台 ×2 + 饮水机 + 灭火器箱
    K.tv(-178.7, FY + 2.5, 323.5, Math.PI / 2, 2.8, { name: '政务公示大屏' });
    K.wallBoard(-178.84, FY + 1.34, 323.5, Math.PI / 2, 2.6, 1.0, { name: '政务公开公告栏', seed: 2 });
    K.counter(-176.1, 329.6, Math.PI / 2, 1.4, { body: 'white', top: 'wood', band: 'teal', h: 1.02, d: 0.45, noGlass: true, name: '便民填单台' });
    B.box('paper', 0.3, 0.02, 0.36, -176.1, FY + 1.06, 329.4); B.box('paper', 0.28, 0.02, 0.34, -176.1, FY + 1.06, 329.85);
    B.cyl('dsteel', 0.035, 0.035, 0.1, 8, -176.1, FY + 1.1, 330.14);
    r.items.push('填单表格');
    K.counter(-176.1, 332.4, Math.PI / 2, 1.4, { body: 'white', top: 'wood', band: 'teal', h: 1.02, d: 0.45, name: '便民填单台②' });
    B.box('paper', 0.3, 0.02, 0.36, -176.1, FY + 1.06, 332.2); B.cyl('dsteel', 0.035, 0.035, 0.1, 8, -176.1, FY + 1.1, 332.94);
    K.water(-178.52, 327.0, -Math.PI / 2);
    K.fireBox(-178.5, 336.8, -Math.PI / 2);
    // 等候排椅 4 列 × 2 排（朝东面向窗口）
    for (const cx of [-172.4, -170.2, -168.0, -165.8]) { K.bench(cx, 325.2, -Math.PI / 2, 4, 'navyL'); K.bench(cx, 328.6, -Math.PI / 2, 4, 'navyL'); }
    // 窗口前排队隔离带（5 段）
    for (let i = 0; i < 6; i++) { const pz = 319.3 + i * 2.4; B.cyl('steel', 0.03, 0.04, 0.92, 8, -148.2, FY + 0.46, pz); B.cyl('dsteel', 0.14, 0.16, 0.04, 10, -148.2, FY + 0.02, pz); }
    for (let i = 0; i < 5; i++) B.box('red', 0.03, 0.03, 2.34, -148.2, FY + 0.88, 320.5 + i * 2.4);
    r.items.push('排队隔离带');
    // 便民轮椅 ×2 / 绿植 / 垃圾桶
    K.wheelchair(-175.9, 316.5, -Math.PI / 2); K.wheelchair(-152.6, 316.5, 0);
    K.plant(-178.3, 316.05, true); K.plant(-178.3, 339.3, true); K.plant(-141.7, 339.2, true); K.plant(-152.2, 323.8); K.plant(-152.2, 331.0);
    K.bin(-152.4, 338.9, 0, 'fabG');
    // 大厅→走廊 吊挂导视牌
    B.box('dsteel', 0.06, 0.34, 0.06, -160, YC - 0.17, 339.86);
    B.box('navy', 2.4, 0.34, 0.06, -160, YC - 0.5, 339.86); B.box('white', 2.1, 0.22, 0.02, -160, YC - 0.5, 339.82);
    r.items.push('吊挂导视牌');
    // 地面徽标 + 导向箭头
    try {
      const tEmb = m._decalTex('gov_emblem', 512, 512, (g) => {
        g.clearRect(0, 0, 512, 512);
        g.fillStyle = 'rgba(193,40,43,0.9)'; g.beginPath(); g.arc(256, 256, 196, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,210,87,0.95)'; g.beginPath(); g.arc(256, 256, 152, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(193,40,43,0.95)'; g.beginPath();
        for (let i = 0; i < 10; i++) { const rr = i % 2 ? 38 : 92, a = -Math.PI / 2 + i * Math.PI / 5; const px = 256 + Math.cos(a) * rr, py = 256 + Math.sin(a) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,210,87,0.8)'; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 224, 0, Math.PI * 2); g.stroke();
      });
      floorDecal(tEmb, -160.0, 323.0, 2.5, 2.5);
      const tArr = m._decalTex('gov_arrow', 256, 64, (g) => { g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(216,176,74,0.8)'; g.beginPath(); g.moveTo(30, 22); g.lineTo(160, 22); g.lineTo(160, 8); g.lineTo(236, 32); g.lineTo(160, 56); g.lineTo(160, 42); g.lineTo(30, 42); g.closePath(); g.fill(); });
      for (const [ax, az, rz] of [[-152.6, 329.0, 0], [-152.6, 323.2, 0], [-160.0, 335.4, -Math.PI / 2]]) floorDecal(tArr, ax, az, 2.4, 0.6, rz);
      r.items.push('地面市政徽标/导向箭头');
    } catch (e) {}
  }

  /* ── ② 市长办公室（NW） ── */
  {
    const r = R.mayor; K.room = r;
    // 大班台 + 高背皮椅 + 会客椅 ×2（正对门口）
    K.execDesk(-190.0, 321.56, Math.PI / 2, { name: '市长办公大班台' });
    K.chair(-191.4, 321.56, -Math.PI / 2, 'exec', 'blackLeather');
    K.chair(-188.4, 320.6, Math.PI / 2, 'guest', 'navyL'); K.chair(-188.4, 322.5, Math.PI / 2, 'guest', 'navyL');
    // 地毯
    try {
      const tCar = m._canvasTex(512, 384, (g, W, H) => {
        g.fillStyle = '#1e2c44'; g.fillRect(0, 0, W, H);
        g.strokeStyle = '#c9a44a'; g.lineWidth = 14; g.strokeRect(18, 18, W - 36, H - 36);
        g.strokeStyle = '#3c5074'; g.lineWidth = 4; g.strokeRect(44, 44, W - 88, H - 88);
        for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { g.fillStyle = 'rgba(201,164,74,0.22)'; g.beginPath(); g.arc(90 + i * 42, 84 + j * 42, 5, 0, Math.PI * 2); g.fill(); }
      });
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.2), new THREE.MeshStandardMaterial({ map: tCar, roughness: 0.96 }));
      rug.rotation.x = -Math.PI / 2; rug.position.set(-190.0, FY + 0.012, 321.56); group.add(rug);
      r.items.push('市长办公室地毯');
    } catch (e) {}
    // 西墙：书柜 ×2 / 金库大保险柜 / 目录柜 / 落地灯 / 盆栽
    K.bookshelf(-199.3, 316.6, -Math.PI / 2, 2.2, 2.2, { name: '市长书柜' });
    K.bookshelf(-199.3, 319.0, -Math.PI / 2, 2.2, 2.2, { name: '市长书柜' });
    K.cabinet(-199.3, 325.0, -Math.PI / 2, { name: '政务资料柜', w: 1.5, doors: 3, body: 'dwood', door: 'wood' });
    B.cyl('dsteel', 0.05, 0.05, 1.6, 8, -198.7, FY + 0.8, 326.5); B.cyl('dsteel', 0.24, 0.24, 0.05, 10, -198.7, FY + 0.03, 326.5); B.cyl('lampWarm', 0.2, 0.26, 0.24, 12, -198.7, FY + 1.68, 326.5);
    K.col(-198.92, 326.28, -198.48, 326.72, 1.8, 'metal'); K.item('落地灯');
    K.plant(-199.35, 327.35, true);
    // 北墙：荣誉陈列柜 / 照片墙 / 国旗 + 市旗 / 饮水机 / 挂钟 / 大屏
    K.cabinet(-196.3, 315.74, Math.PI, { name: '荣誉奖杯陈列柜', glass: true, w: 1.9, h: 1.95, body: 'dwood' });
    K.wallBoard(-193.2, FY + 1.95, 315.3, 0, 2.4, 1.1, { name: '政务照片墙', bg: 'paper', seed: 1, cols: ['white', 'scrB', 'white', 'scrA', 'white', 'fabG'] });
    K.flag(-191.4, 316.4, 0, 2.7, 'cn'); K.flag(-190.4, 316.4, 0, 2.7, 'city');
    K.water(-181.6, 315.74, Math.PI);
    K.tv(-187.4, FY + 2.42, 315.36, 0, 1.9, { name: '新闻资讯屏' });
    K.clock(-184.6, FY + 2.5, 315.34, 0, 0.24);
    // 小型会议桌 + 4 椅（西侧中部）
    K.counter(-194.2, 324.8, 0, 1.8, { body: 'dwood', top: 'wood', band: 'gold', h: 0.76, d: 0.9, name: '小型会议桌' });
    K.chair(-194.2, 323.75, Math.PI, 'guest', 'navyL'); K.chair(-194.2, 325.85, 0, 'guest', 'navyL');
    K.chair(-195.65, 324.8, -Math.PI / 2, 'guest', 'navyL'); K.chair(-192.75, 324.8, Math.PI / 2, 'guest', 'navyL');
    B.box('paper', 0.3, 0.02, 0.24, -194.2, FY + 0.82, 324.8); B.box('white', 0.26, 0.03, 0.2, -194.15, FY + 0.85, 324.84);
    // 会客区（南侧）：三人沙发 + 双人沙发 + 茶几 + 衣帽架
    K.sofa(-184.4, 327.3, 0, 3, { fab: 'blackLeather', acc: 'gold', name: '三人会客沙发' });
    K.sofa(-180.0, 325.1, Math.PI / 2, 2, { fab: 'blackLeather', acc: 'gold', name: '双人会客沙发' });
    K.coffeeTable(-184.6, 325.6, 0, 1.3, 0.7);
    B.cyl('dsteel', 0.2, 0.22, 0.04, 10, -180.0, FY + 0.02, 317.2); B.cyl('dwood', 0.03, 0.03, 1.75, 8, -180.0, FY + 0.9, 317.2);
    for (const a of [0.5, 2.1, 3.6]) { B.box('dwood', 0.34, 0.03, 0.04, -180.0 + Math.cos(a) * 0.1, FY + 1.72, 317.2 + Math.sin(a) * 0.1, a); }
    K.col(-180.22, 316.98, -179.78, 317.42, 1.8, 'wood'); K.item('落地衣帽架');
  }

  /* ── ③ 城建规划科（WM） ── */
  {
    const r = R.planning; K.room = r;
    // 城市沙盘（核心展项）
    K.cityModel(-190.6, 334.2, 0);
    // 北墙：绘图桌 ×4 + 圆凳
    for (const dx of [-196.6, -193.9, -186.4, -183.7]) { K.draftTable(dx, 328.95, Math.PI); K.chair(dx, 329.95, 0, 'stool', 'navyL'); }
    // 西墙：图纸档案柜 ×2 / 大幅面绘图仪 / 规划成果柜 / 图纸筒
    K.cabinet(-199.3, 329.4, -Math.PI / 2, { name: '图纸档案柜', w: 1.5, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-199.3, 331.1, -Math.PI / 2, { name: '规划底图柜', w: 1.5, doors: 3, body: 'white', door: 'cream' });
    K.plotter(-199.4, 333.4, -Math.PI / 2);
    K.cabinet(-199.3, 336.2, -Math.PI / 2, { name: '规划成果柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    B.cyl('dwood', 0.26, 0.28, 1.0, 12, -199.3, FY + 0.5, 338.2);
    for (let i = 0; i < 5; i++) B.cyl(['paper', 'blue', 'paper', 'fabY', 'paper'][i], 0.04, 0.04, 0.7, 6, -199.3 + (i - 2) * 0.08, FY + 1.1, 338.2 + (i % 2) * 0.04);
    K.col(-199.6, 337.9, -199.0, 338.5, 1.1, 'wood'); K.item('图纸卷筒');
    // 南侧：办公桌 ×2 + 办公椅 / 复合机
    K.desk(-193.4, 338.92, 0, { name: '规划师办公桌', lamp: true, w: 1.7 });
    K.chair(-193.4, 337.85, Math.PI, 'staff', 'navyL');
    K.desk(-190.2, 338.92, 0, { name: '规划师办公桌', lamp: true, w: 1.7 });
    K.chair(-190.2, 337.85, Math.PI, 'staff', 'navyL');
    K.copier(-187.9, 338.9, 0);
    // 立式规划展板 ×2（面向北） / 盆栽 / 图纸推车
    K.standBoard(-184.6, 337.6, 0, 1.4, 2.0); K.standBoard(-182.4, 337.6, 0, 1.4, 2.0);
    K.plant(-187.4, 336.5); K.plant(-199.2, 328.4, true);
    K.tv(-190.6, FY + 2.62, 334.2, Math.PI, 1.6, { name: '规划宣传屏' });
  }

  /* ── ④ 档案室（SW 西） ── */
  {
    const r = R.archive; K.room = r;
    // 三排密集架（南北向）
    K.archiveRack(-198.55, 352.8, 0, 4.4); K.archiveRack(-194.75, 353.2, 0, 4.8); K.archiveRack(-190.95, 352.8, 0, 4.4);
    // 北区：阅档桌 + 2 椅 / 检索柜 ×2 / 图纸柜 / 温湿度屏
    K.desk(-192.6, 347.2, 0, { name: '阅档桌', w: 1.9, noPC: true, lamp: true });
    K.chair(-193.3, 348.3, 0, 'guest', 'navyL'); K.chair(-191.9, 348.3, 0, 'guest', 'navyL');
    B.box('paper', 0.3, 0.02, 0.24, -192.5, FY + 0.8, 347.2); B.box('cardboard', 0.26, 0.2, 0.2, -193.0, FY + 0.9, 347.0); B.box('boxW', 0.26, 0.18, 0.2, -192.1, FY + 0.89, 347.3);
    K.cabinet(-199.3, 345.6, -Math.PI / 2, { name: '目录检索柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-199.3, 347.4, -Math.PI / 2, { name: '历年市志柜', glass: true, w: 1.4, body: 'dwood' });
    K.cabinet(-190.05, 345.4, Math.PI / 2, { name: '城建图纸柜', w: 1.2, doors: 3, body: 'white', door: 'cream' });
    K.tv(-191.6, FY + 2.3, 344.34, 0, 0.9, { col: 'scrG', name: '库房温湿度屏' });
    // 南区：整理台 / 档案推车 / 除湿机 / 碎纸机
    K.counter(-194.2, 358.15, 0, 3.0, { body: 'white', top: 'cream', band: 'teal', h: 0.86, d: 0.6, name: '档案整理台' });
    for (let i = 0; i < 4; i++) B.box(i % 2 ? 'cardboard' : 'boxW', 0.36, 0.26, 0.3, -195.35 + i * 0.76, FY + 1.05, 358.14);
    B.box('paper', 0.28, 0.02, 0.22, -193.3, FY + 0.92, 358.05); B.box('dsteel', 0.08, 0.1, 0.3, -193.0, FY + 0.95, 358.05);
    // 档案推车
    B.box('dsteel', 0.62, 0.04, 0.94, -197.3, FY + 0.86, 357.95); B.box('steel', 0.6, 0.04, 0.92, -197.3, FY + 0.5, 357.95);
    for (const [wx, wz] of [[-0.25, -0.4], [0.25, -0.4], [-0.25, 0.4], [0.25, 0.4]]) { B.cyl('rubber', 0.06, 0.06, 0.04, 8, -197.3 + wx, FY + 0.06, 357.95 + wz); B.box('steel', 0.04, 0.82, 0.04, -197.3 + wx, FY + 0.45, 357.95 + wz); }
    for (let i = 0; i < 3; i++) B.box(i % 2 ? 'cardboard' : 'boxW', 0.28, 0.26, 0.36, -197.42 + (i % 2) * 0.24, FY + 1.02, 357.62 + Math.floor(i / 2) * 0.4);
    K.col(-197.62, 357.48, -196.98, 358.42, 1.05, 'metal'); K.item('档案推车');
    // 除湿机
    B.box('white', 0.42, 0.92, 0.34, -198.95, FY + 0.47, 357.9); B.box('dsteel', 0.44, 0.06, 0.36, -198.95, FY + 0.95, 357.9); B.box('scrG', 0.16, 0.06, 0.014, -198.95, FY + 0.8, 357.72); B.box('dsteel', 0.3, 0.04, 0.02, -198.95, FY + 0.3, 357.72);
    K.col(-199.18, 357.72, -198.72, 358.08, 0.98, 'metal'); K.item('库房除湿机');
    K.plant(-190.1, 356.2);
    // 标语牌
    plaque('档案重地 · 严禁烟火', -196.0, FY + 2.9, 344.16, 0, 'ARCHIVES · NO SMOKING');
  }

  /* ── ⑤ 机房（SW 东） ── */
  {
    const r = R.server; K.room = r;
    // 服务器机柜：西墙 3 + 中央背靠背 4 + 东墙 3 = 10 台
    for (const z of [350.6, 351.5, 352.4]) K.serverRack(-188.85, z, -Math.PI / 2, { name: '服务器机柜' });
    for (const z of [350.6, 351.5]) { K.serverRack(-185.5, z, -Math.PI / 2, { name: '核心交换柜' }); K.serverRack(-184.5, z, Math.PI / 2, { name: '存储机柜' }); }
    for (const z of [350.6, 351.5, 352.4]) K.serverRack(-179.66, z, Math.PI / 2, { name: '网络机柜' });
    // 顶部线缆桥架（沿 z 走三列 + 沿 x 一条）
    for (const cx of [-188.85, -185.0, -179.66]) { B.box('dsteel', 0.42, 0.1, 4.4, cx, YC - 0.24, 351.5); for (let i = 0; i < 4; i++) B.box(['rubber', 'steel', 'fabB', 'fabY'][i], 0.05, 0.06, 4.3, cx - 0.14 + i * 0.09, YC - 0.17, 351.5); }
    B.box('dsteel', 9.2, 0.1, 0.36, -184.4, YC - 0.24, 350.0);
    r.items.push('线缆桥架');
    // 北墙：UPS ×3 / 管理终端
    K.upsCab(-188.6, 344.48, Math.PI); K.upsCab(-187.5, 344.48, Math.PI); K.upsCab(-180.5, 344.48, Math.PI);
    K.desk(-179.55, 347.0, Math.PI / 2, { name: '机房管理终端', w: 1.7 });
    K.chair(-181.1, 347.0, -Math.PI / 2, 'staff', 'navyL');
    // 南墙：精密空调 ×2 / 气体灭火气瓶组
    K.crac(-187.6, 357.95, 0); K.crac(-181.4, 357.95, 0);
    for (let i = 0; i < 3; i++) { B.cyl('red', 0.14, 0.14, 1.1, 12, -189.05, FY + 0.56, 356.55 + i * 0.5); B.sphere('red', 0.14, -189.05, FY + 1.12, 356.55 + i * 0.5, 10, 6, 0.6); B.cyl('dsteel', 0.04, 0.04, 0.16, 8, -189.05, FY + 1.26, 356.55 + i * 0.5); }
    K.col(-189.22, 356.35, -188.88, 357.68, 1.32, 'metal'); K.item('气体灭火气瓶组');
    // 监控屏 / 警示牌 / 温度探头
    K.tv(-182.2, FY + 2.6, 344.32, 0, 1.2, { col: 'scrG', name: '机房环控屏' });
    B.box('white', 1.7, 0.36, 0.05, -184.25, FY + 2.95, 344.32); B.box('scrR', 1.4, 0.24, 0.02, -184.25, FY + 2.95, 344.29);
    r.items.push('机房警示牌');
    K.plant(-179.5, 357.9);
  }

  /* ── ⑥ 市议会会议厅（NE） ── */
  {
    const r = R.council; K.room = r;
    // 主席台（背靠东墙，委员面向西）
    K.counter(-125.2, 321.56, Math.PI / 2, 5.6, { body: 'dwood', top: 'wood', band: 'gold', h: 1.04, d: 0.8, pc: [2.0, 1.0, 0, -1.0, -2.0], name: '主席台' });
    for (const z of [319.4, 320.48, 321.56, 322.64, 323.72]) K.chair(-123.2, z, Math.PI / 2, 'exec', 'navy');
    // 市徽 + 会标背景板（东墙）
    B.box('navyD', 0.1, 2.9, 5.9, -120.62, FY + 2.3, 321.56);
    B.box('gold', 0.06, 2.96, 0.1, -120.56, FY + 2.3, 318.66); B.box('gold', 0.06, 2.96, 0.1, -120.56, FY + 2.3, 324.46);
    textPlate('滨海市人民代表大会', 'BINHAI MUNICIPAL PEOPLE\'S CONGRESS', -120.5, FY + 2.35, 321.56, -Math.PI / 2, 5.4, 1.5, { bg: '#8c1f22', fg: '#ffe9b0', acc: '#ffd257', emblem: true });
    // 议事长桌 + 10 委员席（南北各 5）
    K.boardTable(-131.4, 321.56, 0, 8.2, 1.9, { name: '议事长桌' });
    for (const x of [-135.0, -133.4, -131.8, -130.2, -128.6]) {
      K.chair(x, 319.7, Math.PI, 'exec', 'navy'); K.chair(x, 323.4, 0, 'exec', 'navy');
    }
    // 演讲台
    K.podium(-126.2, 321.56, Math.PI / 2);
    // 旁听席：北墙 2 排 + 南墙 2 排（每排 8 座）
    K.rowSeat(-132.0, 316.3, Math.PI, 8, 'navyL'); K.rowSeat(-132.0, 318.0, Math.PI, 8, 'navyL');
    K.rowSeat(-132.0, 325.2, 0, 8, 'navyL'); K.rowSeat(-132.0, 326.9, 0, 8, 'navyL');
    // 北墙东段大屏
    K.tv(-124.4, FY + 2.56, 315.36, 0, 3.0, { name: '会议议程大屏' });
    // 西墙：会务资料柜 ×2 / 音响调音台 / 绿植 / 挂钟
    K.cabinet(-140.45, 316.9, -Math.PI / 2, { name: '会务资料柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-140.45, 326.6, -Math.PI / 2, { name: '会务资料柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.counter(-139.75, 326.0, -Math.PI / 2, 1.0, { body: 'dsteel', band: 'teal', top: 'dsteel', h: 0.92, d: 0.6, noGlass: true, name: '会议音响调音台' });
    for (let i = 0; i < 6; i++) B.cyl(['steel', 'black', 'scrG', 'steel', 'black', 'scrA'][i], 0.03, 0.03, 0.035, 8, -139.95 + (i % 3) * 0.16, FY + 0.99, 325.78 + Math.floor(i / 3) * 0.3);
    K.plant(-138.9, 327.3, true); K.plant(-121.2, 326.9, true);
    K.clock(-138.4, FY + 2.85, 315.32, 0, 0.3);
    // 发言席会后文件 / 名牌
    B.box('paper', 0.3, 0.02, 0.24, -123.9, FY + 1.1, 319.4); B.box('paper', 0.3, 0.02, 0.24, -123.9, FY + 1.1, 321.56);
  }

  /* ── ⑦ 行政审批科（EM） ── */
  {
    const r = R.permits; K.room = r;
    // 4 个工位（北排，面对大厅方向）+ 2 个工位（南排背靠背）
    for (const cx of [-138.0, -135.5, -133.0, -130.5]) {
      K.desk(cx, 331.3, 0, { name: '审批工位', lamp: cx === -135.5, w: 1.5 });
      K.chair(cx, 330.25, Math.PI, 'staff', 'navyL');
      // 工位隔断（两侧）
      B.box('fabGrey', 0.05, 0.62, 0.72, cx + 0.78, FY + 1.04, 331.3); B.box('steel', 0.07, 0.05, 0.76, cx + 0.78, FY + 1.36, 331.3);
      B.box('white', 0.42, 0.16, 0.03, cx, FY + 0.95, 331.3 - 0.37);
      K.col(cx + 0.755, 330.94, cx + 0.805, 331.66, 1.05, 'wood');
    }
    r.items.push('工位隔断/工位牌');
    for (const cx of [-138.0, -135.5]) {
      K.desk(cx, 336.0, Math.PI, { name: '审批工位', w: 1.5 });
      K.chair(cx, 337.05, 0, 'staff', 'navyL');
      B.box('fabGrey', 0.05, 0.62, 0.72, cx + 0.78, FY + 1.04, 336.0); B.box('steel', 0.07, 0.05, 0.76, cx + 0.78, FY + 1.36, 336.0);
      K.col(cx + 0.755, 335.64, cx + 0.805, 336.36, 1.05, 'wood');
    }
    // 南墙东段：受理窗口柜台（玻璃 + 3 席）
    K.counter(-126.4, 338.35, 0, 6.0, { body: 'white', top: 'marble', band: 'gold', h: 1.08, glass: true, pc: [2.0, 0, -2.0], name: '行政审批受理柜台' });
    for (const cx of [-128.2, -124.6]) K.chair(cx, 339.25, 0, 'staff', 'navyL');
    plaque('行政审批 · 综合受理', -126.4, FY + 2.95, 339.68, Math.PI, 'ADMINISTRATIVE APPROVALS · 一窗受理');
    // 北墙：卷宗柜 ×2 + 流程图展板 + 复印机 + 饮水机
    K.cabinet(-139.9, 328.52, Math.PI, { name: '审批卷宗柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-124.6, 328.52, Math.PI, { name: '证照档案柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-122.8, 328.52, Math.PI, { name: '证照档案柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.wallBoard(-131.8, FY + 1.9, 328.18, 0, 2.8, 1.25, { name: '行政审批流程图', seed: 3 });
    K.copier(-120.62, 330.6, Math.PI / 2);
    K.water(-120.75, 338.6, Math.PI / 2);
    // 填单台 / 排队叫号屏 / 等候椅（西侧）
    K.counter(-139.9, 331.9, -Math.PI / 2, 1.3, { body: 'white', top: 'wood', band: 'teal', h: 1.02, d: 0.45, noGlass: true, name: '填单台' });
    B.box('paper', 0.3, 0.02, 0.34, -139.9, FY + 1.06, 331.7);
    K.tv(-129.2, FY + 2.6, 336.9, 0, 1.7, { col: 'scrG', name: '叫号显示屏' });
    K.plant(-140.3, 338.8, true); K.plant(-121.1, 334.4);
    K.clock(-134.4, FY + 2.9, 328.24, 0, 0.24);
  }

  /* ── ⑧ 财政税务科（SE） ── */
  {
    const r = R.finance; K.room = r;
    // 北墙：办公桌 ×4（门两侧）
    for (const cx of [-138.8, -136.2, -126.0, -123.2]) {
      K.desk(cx, 345.4, Math.PI, { name: '税务员办公桌', lamp: cx === -136.2, w: 1.5, plate: true });
      K.chair(cx, 344.62, 0, 'staff', 'navyL');
    }
    // 中部两排对坐工位（各 4 席）
    for (const cx of [-137.4, -134.8, -127.6, -125.0]) {
      K.desk(cx, 350.6, 0, { name: '税务办公桌', w: 1.5, plate: true });
      K.chair(cx, 349.55, Math.PI, 'staff', 'navyL');
      K.desk(cx, 353.2, Math.PI, { name: '税务办公桌', w: 1.5, plate: true });
      K.chair(cx, 354.25, 0, 'staff', 'navyL');
    }
    // 南墙：税费征收柜台（玻璃 + 3 席）
    K.counter(-132.6, 356.9, 0, 5.4, { body: 'white', top: 'marble', band: 'gold', h: 1.08, glass: true, pc: [1.7, 0, -1.7], name: '税费征收柜台' });
    for (const cx of [-134.4, -130.6]) K.chair(cx, 357.65, 0, 'staff', 'navyL');
    plaque('税费征收 · 现金业务', -132.6, FY + 2.95, 358.68, Math.PI, 'TAX & FEE COLLECTION');
    // 西墙：复合机 / 票据档案柜 ×2 / 贵重物品保管柜 / 盆栽
    K.copier(-140.45, 347.1, -Math.PI / 2);
    K.cabinet(-140.45, 348.6, -Math.PI / 2, { name: '票据档案柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-140.45, 350.2, -Math.PI / 2, { name: '票据档案柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-140.45, 353.0, -Math.PI / 2, { name: '贵重物品保管柜', glass: true, w: 1.4, body: 'dwood' });
    K.plant(-140.3, 355.4, true);
    // 东墙：点钞工作台 + 饮水机
    K.counter(-120.58, 351.0, Math.PI / 2, 1.8, { body: 'white', top: 'cream', band: 'teal', h: 0.88, d: 0.56, noGlass: true, name: '点钞验钞台' });
    B.box('dsteel', 0.3, 0.2, 0.3, -120.62, FY + 0.99, 351.3); B.box('black', 0.2, 0.08, 0.2, -120.62, FY + 1.13, 351.3); B.box('scrG', 0.14, 0.05, 0.014, -120.8, FY + 1.14, 351.3);
    B.box('paper', 0.2, 0.04, 0.14, -120.62, FY + 0.95, 350.5); B.box('fabG', 0.22, 0.06, 0.14, -120.62, FY + 0.96, 350.75);
    r.items.push('点钞机');
    K.water(-120.6, 346.2, Math.PI / 2);
    K.bin(-120.6, 348.4, Math.PI / 2, 'fabG');
    K.tv(-134.6, FY + 2.56, 344.34, 0, 2.0, { col: 'scrG', name: '排号与税率公示屏' });
    K.clock(-122.6, FY + 2.9, 344.3, 0, 0.24);
  }

  /* ── ⑨ 应急指挥中心（CS1） ── */
  {
    const r = R.command; K.room = r;
    // 南墙：指挥中心视频墙（6×3 拼接）
    K.videoWall(-172.85, FY + 2.42, 358.56, Math.PI, 6, 3, 5.6, 2.3);
    // 两排操作台（每排 3 席，面向视频墙）
    for (const row of [[351.6, 0], [354.8, 1]]) {
      for (const cx of [-175.6, -172.85, -170.1]) {
        K.console(cx, row[0], Math.PI, 2.2, { bank: row[1] + Math.round(Math.abs(cx)), name: '指挥操作台' });
        K.chair(cx, row[0] + 1.0, Math.PI, 'staff', 'navyD');
      }
    }
    // 态势沙盘台（视频墙前）
    K.situTable(-172.85, 357.86, 0, 3.6, 1.0);
    // 西墙：指挥通讯机柜 ×2 / UPS / 应急广播机柜
    K.serverRack(-178.4, 346.4, -Math.PI / 2, { name: '指挥通讯机柜' });
    K.serverRack(-178.4, 347.4, -Math.PI / 2, { name: '指挥通讯机柜' });
    K.upsCab(-178.45, 348.8, -Math.PI / 2);
    // 东墙：值班储物柜 / 应急物资柜 / 饮水机 / 绿植
    K.cabinet(-167.3, 345.4, Math.PI / 2, { name: '值班储物柜', w: 1.4, doors: 3, body: 'white', door: 'cream' });
    K.cabinet(-167.3, 347.0, Math.PI / 2, { name: '应急物资柜', w: 1.4, doors: 2, vents: true, body: 'fabY', door: 'fabY' });
    K.water(-167.35, 349.8, Math.PI / 2);
    K.plant(-167.4, 357.9, true);
    // 挂钟 / 应急警报灯 / 标语
    K.clock(-169.6, FY + 2.2, 344.16, 0, 0.26);
    B.box('redLight', 0.26, 0.14, 0.08, -176.8, FY + 2.88, 344.2); K.item('应急警报灯');
    plaque('滨海市应急指挥中心', -172.85, FY + 2.95, 344.16, 0, 'EMERGENCY COMMAND · 24H 值守');
  }

  /* ── ⑩ 新闻发布厅（CS2） ── */
  {
    const r = R.press; K.room = r;
    // 南墙：发布台 + 背景板（含大屏）
    K.counter(-160.45, 354.2, 0, 5.6, { body: 'navyD', top: 'dwood', band: 'gold', h: 1.04, d: 0.72, pc: [1.8, 0.6, -0.6, -1.8], name: '新闻发布台' });
    for (const cx of [-162.7, -160.45, -158.2]) K.chair(cx, 354.95, 0, 'exec', 'navy');
    for (const cx of [-162.7, -160.45, -158.2]) B.box('black', 0.03, 0.26, 0.03, cx, FY + 1.32, 353.86);
    B.box('navyD', 6.0, 2.7, 0.1, -160.45, FY + 2.35, 358.62);
    B.box('gold', 6.08, 0.08, 0.14, -160.45, FY + 3.72, 358.6); B.box('gold', 6.08, 0.08, 0.14, -160.45, FY + 0.98, 358.6);
    textPlate('滨海市人民政府新闻发布会', 'BINHAI MUNICIPALITY · PRESS CONFERENCE', -160.45, FY + 2.55, 358.55, Math.PI, 5.5, 1.55, { bg: '#12233b', fg: '#ffe9b0', acc: '#ffd257', emblem: true });
    // 记者席：左右两区 × 3 排（每排 3 座，中间留 3.6m 通道）
    for (const z of [348.4, 350.2, 352.0]) { K.rowSeat(-163.2, z, Math.PI, 3, 'navyL'); K.rowSeat(-157.7, z, Math.PI, 3, 'navyL'); }
    // 摄像位 ×2 + 补光灯 ×2
    K.pressCamera(-165.7, 351.6, 0); K.pressCamera(-155.2, 351.6, 0);
    K.lightStand(-165.0, 353.3, 0.4); K.lightStand(-155.9, 353.3, -0.4);
    // 西侧：媒体签到台 + 资料柜 + 盆栽；东侧：资料柜 + 饮水机；北墙会标
    K.desk(-164.9, 346.2, Math.PI / 2, { name: '媒体签到台', w: 1.5, noPC: true, plate: true });
    K.chair(-165.75, 346.2, -Math.PI / 2, 'staff', 'navyL');
    B.box('paper', 0.26, 0.03, 0.2, -164.9, FY + 0.82, 346.0); B.box('white', 0.16, 0.14, 0.04, -164.9, FY + 0.9, 346.42); B.box('red', 0.12, 0.03, 0.045, -164.9, FY + 0.95, 346.42);
    K.cabinet(-154.82, 346.2, Math.PI / 2, { name: '媒体资料柜', glass: true, w: 1.4, body: 'dwood' });
    K.water(-154.85, 347.9, Math.PI / 2);
    K.plant(-165.9, 357.9, true); K.plant(-155.1, 357.9, true);
    K.wallBoard(-160.45, FY + 2.95, 344.3, 0, 3.0, 0.9, { name: '发布会议程展板', bg: '#12233b', cols: ['gold', 'white', 'gold', 'white', 'gold', 'white'], frame: 'dsteel', seed: 4 });
  }

  /* ── ⑪ 安保监控室（CS3） ── */
  {
    const r = R.security; K.room = r;
    // 南墙：CCTV 监控墙（5×3 拼接）
    K.videoWall(-147.6, FY + 2.3, 358.56, Math.PI, 5, 3, 5.2, 2.2);
    // 监控控制台 ×2 + 座椅 ×2（中间留 2m 通道）
    K.console(-149.8, 355.2, Math.PI, 2.4, { bank: 2, name: 'CCTV 监控控制台' });
    K.console(-145.4, 355.2, Math.PI, 2.4, { bank: 1, name: 'CCTV 监控控制台' });
    K.chair(-149.8, 356.25, Math.PI, 'staff', 'navyD'); K.chair(-145.4, 356.25, Math.PI, 'staff', 'navyD');
    // 西墙：更衣柜 ×2 / 防暴装备架 / 警械枪支柜 / 盆栽
    K.lockers(-153.55, 346.0, -Math.PI / 2, 4, { w: 1.6, name: '保安更衣柜' });
    K.lockers(-153.55, 347.9, -Math.PI / 2, 4, { w: 1.6, name: '保安更衣柜' });
    // 防暴装备架（盾牌 / 头盔 / 防刺服 / 警棍）
    B.box('dsteel', 0.5, 0.06, 1.8, -153.55, FY + 1.5, 349.8); B.box('dsteel', 0.5, 0.06, 1.8, -153.55, FY + 0.6, 349.8);
    for (const s of [-1, 1]) B.box('dsteel', 0.06, 1.85, 0.06, -153.55, FY + 0.94, 349.8 + s * 0.87);
    for (let i = 0; i < 4; i++) { const zz = 349.05 + i * 0.5; B.box('black', 0.1, 0.62, 0.4, -153.62, FY + 0.95, zz); B.box('glass', 0.03, 0.5, 0.3, -153.55, FY + 1.02, zz); B.sphere('navyD', 0.13, -153.5, FY + 1.58, zz, 8, 6, 0.8); B.box('dsteel', 0.04, 0.7, 0.05, -153.42, FY + 1.0, zz + 0.18); }
    K.col(-153.82, 348.88, -153.28, 350.72, 1.75, 'metal'); K.item('防暴装备架');
    K.cabinet(-153.55, 352.0, -Math.PI / 2, { name: '警械枪支柜', body: 'dsteel', door: 'dsteel', doors: 1, w: 1.2, h: 1.9, d: 0.5 });
    B.box('black', 0.2, 0.14, 0.03, -153.29, FY + 1.3, 352.0); B.box('scrG', 0.1, 0.05, 0.014, -153.27, FY + 1.32, 352.0);
    K.plant(-153.5, 357.9, true);
    // 东墙：值班登记台 / NVR 存储机柜 ×2 / 饮水机 / 茶水角
    K.desk(-141.52, 347.0, Math.PI / 2, { name: '值班登记台', w: 1.6, plate: true });
    K.chair(-142.65, 347.0, -Math.PI / 2, 'staff', 'navyL');
    K.serverRack(-141.75, 352.3, Math.PI / 2, { name: 'NVR 视频存储机柜' });
    K.serverRack(-141.75, 353.3, Math.PI / 2, { name: 'NVR 视频存储机柜' });
    K.water(-141.55, 354.9, Math.PI / 2);
    K.coffee(-141.62, 358.0, 0);
    // 门禁 / 一键报警按钮 / 挂钟
    B.box('redLight', 0.2, 0.2, 0.07, -150.4, FY + 1.4, 344.2); K.item('一键报警按钮');
    K.clock(-144.6, FY + 2.6, 344.16, 0, 0.24);
    K.wallBoard(-141.06, FY + 1.95, 349.6, -Math.PI / 2, 1.8, 0.9, { name: '值班制度/排班表', seed: 5 });
    r.items.push('监控室电视墙标语');
  }

  /* ── ⑫ 一层走廊（东西贯通，中段敞开接大厅） ── */
  {
    const r = R.corridor; K.room = r;
    // 北墙排椅 ×4（西段 2 组 + 东段 2 组）
    for (const bx of [-194.8, -186.2, -135.4, -126.4]) K.bench(bx, 340.5, Math.PI, 4, 'navyL');
    // 公告栏（东段北墙）
    K.wallBoard(-122.2, FY + 1.55, 340.34, 0, 2.4, 1.1, { name: '政务公开栏', seed: 1 });
    // 挂钟 ×2（走廊两端北墙）
    K.clock(-190.0, FY + 2.8, 340.16, 0, 0.24); K.clock(-131.0, FY + 2.8, 340.16, 0, 0.24);
    // 灭火器箱 ×5（南墙门垛之间）
    for (const fx of [-197.6, -188.0, -168.0, -155.8, -137.5]) K.fireBox(fx, 343.74, Math.PI);
    // 饮水机（西端）/ 盆栽 ×2
    K.water(-199.35, 342.5, -Math.PI / 2);
    K.plant(-199.3, 340.62, true); K.plant(-120.66, 340.62, true);
    // 顶灯板（走廊吊顶整排）
    for (let x = XL + 2.6; x < XR - 1; x += 4.6) { B.box('dsteel', 1.5, 0.05, 0.6, x, YC - 0.09, 342.0); B.box('lampOn', 1.36, 0.03, 0.48, x, YC - 0.115, 342.0); }
    r.items.push('走廊顶灯板');
    // 吊挂导视牌 ×4
    for (const px of [-190.0, -166.0, -152.0, -131.0]) {
      B.box('dsteel', 0.05, 0.36, 0.05, px, YC - 0.2, 342.0);
      B.box('navy', 2.0, 0.32, 0.06, px, FY + 2.86, 342.0); B.box('white', 1.7, 0.2, 0.07, px, FY + 2.86, 342.0);
      r.items.push('吊挂导视牌');
    }
    // 地面导向箭头
    try {
      const tArr = m._decalTex('gov_arrow', 256, 64, (g) => { g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(216,176,74,0.8)'; g.beginPath(); g.moveTo(30, 22); g.lineTo(160, 22); g.lineTo(160, 8); g.lineTo(236, 32); g.lineTo(160, 56); g.lineTo(160, 42); g.lineTo(30, 42); g.closePath(); g.fill(); });
      floorDecal(tArr, -188.0, 342.0, 2.2, 0.55, 0); floorDecal(tArr, -132.0, 342.0, 2.2, 0.55, Math.PI);
    } catch (e) {}
  }

  /* ══════════════ 室内灯光登记（每间房天花板灯板 + 点光跟随） ══════════════ */
  const addLight = (r, n = 2) => {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0, pts = [];
    if (w >= d) { for (let i = 0; i < n; i++) pts.push([r.x0 + w * (i + 0.5) / n, 3.1, cz]); }
    else { for (let i = 0; i < n; i++) pts.push([cx, 3.1, r.z0 + d * (i + 0.5) / n]); }
    for (const p of pts) { B.box('dsteel', 1.3, 0.05, 0.62, p[0], YC - 0.09, p[2]); B.box('lampOn', 1.16, 0.03, 0.5, p[0], YC - 0.115, p[2]); }
    m.towerLights.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, fy: FY, H1, interior: { lightColor: 0xfff3dd, lampStyle: 'panel', lamps: pts } });
  };
  addLight(R.lobby, 6); addLight(R.mayor, 3); addLight(R.planning, 3); addLight(R.archive, 2); addLight(R.server, 3);
  addLight(R.council, 4); addLight(R.permits, 4); addLight(R.finance, 3); addLight(R.command, 2); addLight(R.press, 2);
  addLight(R.security, 2); addLight(R.corridor, 6);

  /* ══════════════ 政务 / 办公容器（lootSpots + 碰撞 + 可见模型） ══════════════ */
  const LOOT_DIM = { drawer: { h: 0.62, hx: 0.3, hz: 0.27 }, safe: { h: 0.74, hx: 0.4, hz: 0.4 }, vaultsafe: { h: 1.86, hx: 0.75, hz: 0.6 },
    filecab: { h: 1.36, hx: 0.32, hz: 0.3 }, toolbox: { h: 0.58, hx: 0.4, hz: 0.28 }, trash: { h: 0.9, hx: 0.3, hz: 0.3 }, medcab: { h: 1.14, hx: 0.46, hz: 0.32 } };
  const addLoot = (r, kind, x, z, yaw = 0) => {
    const id = 'gov_' + r.id + '_' + (r.loot.length + 1);
    m.lootSpots.push({ id, kind, x, z, y: FY, yaw, region: 'gov' });
    const D = LOOT_DIM[kind] || LOOT_DIM.filecab;
    const sw = Math.abs(Math.sin(yaw)) > 0.7 ? D.hz : D.hx, sd = Math.abs(Math.sin(yaw)) > 0.7 ? D.hx : D.hz;
    m.addBox(x - sw, FY, z - sd, x + sw, FY + D.h, z + sd, 'metal', false);
    const L = K.loc(x, z, yaw), y0 = FY;
    if (kind === 'vaultsafe') {
      B.box('dsteel', 1.46, 1.8, 1.16, x, y0 + 0.92, z, yaw);
      B.box('black', 1.5, 0.08, 1.2, x, y0 + 0.04, z, yaw); B.box('gold', 1.5, 0.06, 1.2, x, y0 + 1.84, z, yaw);
      const p = L(0, -0.59); B.box('steel', 0.94, 1.3, 0.04, p.x, y0 + 1.0, p.z, yaw);
      const q = L(0.2, -0.62); B.cyl('gold', 0.15, 0.15, 0.06, 14, q.x, y0 + 1.08, q.z, Math.PI / 2, 0, yaw);
      const q2 = L(-0.16, -0.63); B.box('scrA', 0.3, 0.12, 0.02, q2.x, y0 + 1.32, q2.z, yaw);
      for (let i = 0; i < 3; i++) { const h1 = L(-0.3 + i * 0.3, -0.63); B.cyl('steel', 0.035, 0.035, 0.1, 8, h1.x, y0 + 0.62, h1.z, Math.PI / 2, 0, yaw); }
      const g1 = L(-0.55, -0.58); B.box('gold', 0.16, 0.3, 0.05, g1.x, y0 + 1.62, g1.z, yaw);
    } else if (kind === 'safe') {
      B.box('dsteel', 0.72, 0.7, 0.72, x, y0 + 0.36, z, yaw);
      const p = L(0, -0.37); B.box('steel', 0.3, 0.3, 0.03, p.x, y0 + 0.42, p.z, yaw);
      const q = L(0.12, -0.39); B.box('scrA', 0.16, 0.08, 0.015, q.x, y0 + 0.55, q.z, yaw);
    } else if (kind === 'drawer') {
      B.box('white', 0.56, 0.6, 0.5, x, y0 + 0.3, z, yaw); B.box('cream', 0.6, 0.04, 0.54, x, y0 + 0.62, z, yaw);
      for (let i = 0; i < 2; i++) { const p = L(0, -0.26); B.box('dsteel', 0.2, 0.025, 0.02, p.x, y0 + 0.24 + i * 0.2, p.z, yaw); }
    } else if (kind === 'filecab') {
      B.box('steel', 0.6, 1.3, 0.56, x, y0 + 0.65, z, yaw);
      for (let i = 0; i < 4; i++) { const p = L(0, -0.29); B.box('dsteel', 0.5, 0.26, 0.02, p.x, y0 + 0.2 + i * 0.31, p.z, yaw); const q = L(0, -0.31); B.box('dsteel', 0.14, 0.03, 0.02, q.x, y0 + 0.2 + i * 0.31, q.z, yaw); }
      const t = L(0, -0.3); B.box('white', 0.24, 0.08, 0.014, t.x, y0 + 1.16, t.z, yaw);
    } else if (kind === 'trash') {
      B.cyl('fabG', 0.28, 0.24, 0.86, 12, x, y0 + 0.43, z); B.cyl('dsteel', 0.3, 0.3, 0.05, 12, x, y0 + 0.88, z);
    } else if (kind === 'toolbox') {
      B.box('red', 0.76, 0.5, 0.5, x, y0 + 0.26, z, yaw); B.box('dsteel', 0.5, 0.05, 0.08, x, y0 + 0.55, z, yaw);
    } else if (kind === 'medcab') {
      B.box('white', 0.9, 1.08, 0.6, x, y0 + 0.56, z, yaw); B.box('dsteel', 0.92, 0.03, 0.62, x, y0 + 1.11, z, yaw);
      for (let i = 0; i < 3; i++) { const p = L(0, -0.31); B.box('glass', 0.7, 0.22, 0.02, p.x, y0 + 0.3 + i * 0.3, p.z, yaw); }
    }
    r.loot.push(kind); r.items.push('政务容器:' + kind);
  };
  addLoot(R.lobby, 'trash', -151.8, 338.6, 0); addLoot(R.lobby, 'trash', -175.4, 336.4, 0);
  addLoot(R.lobby, 'filecab', -141.75, 326.0, Math.PI / 2); addLoot(R.lobby, 'drawer', -141.72, 327.0, Math.PI / 2);
  addLoot(R.mayor, 'vaultsafe', -199.1, 321.3, -Math.PI / 2); addLoot(R.mayor, 'filecab', -199.45, 322.9, -Math.PI / 2);
  addLoot(R.mayor, 'drawer', -188.8, 323.3, 0); addLoot(R.mayor, 'trash', -196.0, 326.9, 0);
  addLoot(R.planning, 'filecab', -179.45, 338.4, Math.PI / 2); addLoot(R.planning, 'drawer', -194.6, 337.75, 0); addLoot(R.planning, 'trash', -197.6, 338.8, 0);
  addLoot(R.archive, 'vaultsafe', -190.9, 357.8, 0); addLoot(R.archive, 'filecab', -190.05, 346.9, Math.PI / 2);
  addLoot(R.archive, 'trash', -190.05, 349.8, Math.PI / 2); addLoot(R.archive, 'filecab', -199.45, 349.6, -Math.PI / 2);
  addLoot(R.server, 'filecab', -189.05, 346.6, -Math.PI / 2); addLoot(R.server, 'toolbox', -179.95, 349.2, Math.PI / 2); addLoot(R.server, 'trash', -184.7, 358.2, 0);
  addLoot(R.council, 'drawer', -120.75, 320.4, Math.PI / 2); addLoot(R.council, 'filecab', -120.75, 318.4, Math.PI / 2); addLoot(R.council, 'trash', -140.4, 325.0, -Math.PI / 2);
  addLoot(R.permits, 'filecab', -139.4, 337.2, -Math.PI / 2); addLoot(R.permits, 'drawer', -122.2, 339.25, 0); addLoot(R.permits, 'trash', -134.4, 338.9, 0);
  addLoot(R.finance, 'vaultsafe', -121.1, 358.1, 0); addLoot(R.finance, 'safe', -138.6, 358.15, 0); addLoot(R.finance, 'filecab', -140.55, 351.4, -Math.PI / 2);
  addLoot(R.finance, 'drawer', -132.8, 358.42, 0); addLoot(R.finance, 'trash', -120.6, 348.4, Math.PI / 2);
  addLoot(R.command, 'filecab', -167.35, 348.6, Math.PI / 2); addLoot(R.command, 'drawer', -178.5, 350.2, -Math.PI / 2); addLoot(R.command, 'trash', -167.4, 351.2, Math.PI / 2);
  addLoot(R.press, 'filecab', -166.2, 347.9, -Math.PI / 2); addLoot(R.press, 'drawer', -154.85, 349.2, Math.PI / 2);
  addLoot(R.press, 'trash', -154.9, 350.1, Math.PI / 2); addLoot(R.press, 'trash', -166.2, 349.6, -Math.PI / 2);
  addLoot(R.security, 'safe', -141.65, 349.4, Math.PI / 2); addLoot(R.security, 'toolbox', -141.6, 356.6, Math.PI / 2);
  addLoot(R.security, 'drawer', -146.4, 358.3, 0); addLoot(R.security, 'trash', -153.45, 354.4, -Math.PI / 2);
  addLoot(R.corridor, 'trash', -192.0, 343.55, 0); addLoot(R.corridor, 'trash', -153.5, 343.55, 0);

  /* ══════════════ NPC（公务人员 / 议员 / 市民 / 安保 / 媒体） ══════════════ */
  const addNpc = (r, role, x, z, yaw, kind = 'stand') => {
    m.npcSpots.push({ x, z, y: FY, yaw, kind, roleName: role, region: 'town', seatY: FY + 0.42, reach: 0.8 });
    r.npcs.push(role);
  };
  // 大厅
  addNpc(R.lobby, '前台引导员', -166.2, 321.55, Math.PI);
  for (let i = 0; i < 5; i++) addNpc(R.lobby, ['公安户政窗口营业员', '社保医保窗口营业员', '税务登记窗口营业员', '不动产登记窗口营业员', '综合受理窗口营业员'][i], -144.3, 320.35 + i * 2.4, -Math.PI / 2, 'sit');
  addNpc(R.lobby, '保安', -156.6, 318.4, -Math.PI / 2);
  addNpc(R.lobby, '办事群众', -168.0, 324.89, Math.PI / 2, 'sit');
  addNpc(R.lobby, '办事群众', -170.2, 328.91, Math.PI / 2, 'sit');
  addNpc(R.lobby, '办事群众', -165.8, 325.51, Math.PI / 2, 'sit');
  addNpc(R.lobby, '市民', -177.4, 323.5, -Math.PI / 2);
  // 市长办公室
  addNpc(R.mayor, '市长', -191.4, 321.56, Math.PI / 2, 'sit');
  addNpc(R.mayor, '访客', -184.4, 327.0, Math.PI, 'sit');
  addNpc(R.mayor, '市长秘书', -183.4, 323.3, -Math.PI / 2);
  // 城建规划科
  addNpc(R.planning, '城市规划工程师', -193.4, 337.85, 0, 'sit');
  addNpc(R.planning, '城市规划工程师', -190.6, 332.1, 0);
  addNpc(R.planning, '测绘工程师', -182.8, 335.6, -Math.PI / 2);
  addNpc(R.planning, '规划讲解员', -198.2, 331.2, Math.PI / 2);
  // 档案室
  addNpc(R.archive, '档案管理员', -193.3, 348.3, Math.PI, 'sit');
  addNpc(R.archive, '档案管理员', -196.6, 356.2, Math.PI / 2);
  // 机房
  addNpc(R.server, '网络工程师', -181.1, 347.0, Math.PI / 2, 'sit');
  addNpc(R.server, '机房管理员', -184.6, 348.8, 0);
  // 市议会会议厅
  addNpc(R.council, '市议会议长', -123.2, 321.56, -Math.PI / 2, 'sit');
  addNpc(R.council, '市议员', -133.4, 319.7, 0, 'sit');
  addNpc(R.council, '市议员', -130.2, 323.4, Math.PI, 'sit');
  addNpc(R.council, '旁听市民', -132.9, 316.35, 0, 'sit');
  addNpc(R.council, '旁听市民', -131.1, 318.05, 0, 'sit');
  addNpc(R.council, '新闻记者', -137.6, 320.2, Math.PI / 2);
  // 行政审批科
  addNpc(R.permits, '审批科办事员', -135.5, 330.25, 0, 'sit');
  addNpc(R.permits, '审批科办事员', -130.5, 330.25, 0, 'sit');
  addNpc(R.permits, '政务接待员', -128.2, 339.25, Math.PI, 'sit');
  addNpc(R.permits, '政务接待员', -124.6, 339.25, Math.PI, 'sit');
  addNpc(R.permits, '办事群众', -126.4, 336.9, 0);
  // 财政税务科
  addNpc(R.finance, '税务员', -136.2, 344.62, Math.PI, 'sit');
  addNpc(R.finance, '税务员', -123.2, 344.62, Math.PI, 'sit');
  addNpc(R.finance, '税务员', -134.8, 349.55, 0, 'sit');
  addNpc(R.finance, '出纳员', -130.6, 357.65, Math.PI, 'sit');
  addNpc(R.finance, '办事群众', -132.6, 355.9, 0);
  // 应急指挥中心
  addNpc(R.command, '应急指挥长', -172.85, 349.8, 0);
  addNpc(R.command, '调度员', -175.6, 352.6, 0, 'sit');
  addNpc(R.command, '调度员', -170.1, 352.6, 0, 'sit');
  addNpc(R.command, '值班员', -172.85, 355.8, 0, 'sit');
  addNpc(R.command, '通讯工程师', -177.4, 346.4, Math.PI / 2);
  // 新闻发布厅
  addNpc(R.press, '新闻发言人', -160.45, 354.95, Math.PI, 'sit');
  addNpc(R.press, '主持人', -162.7, 354.95, Math.PI, 'sit');
  addNpc(R.press, '新闻记者', -163.2, 350.25, 0, 'sit');
  addNpc(R.press, '新闻记者', -157.7, 348.45, 0, 'sit');
  addNpc(R.press, '摄像师', -165.0, 351.6, -Math.PI / 2);
  // 安保监控室
  addNpc(R.security, '保安队长', -147.6, 352.4, 0);
  addNpc(R.security, '监控员', -149.8, 356.25, 0, 'sit');
  addNpc(R.security, '监控员', -145.4, 356.25, 0, 'sit');
  addNpc(R.security, '值班保安', -142.65, 347.0, Math.PI / 2, 'sit');
  // 走廊
  addNpc(R.corridor, '保洁员', -184.0, 342.2, Math.PI / 2);
  addNpc(R.corridor, '办事员', -143.2, 342.0, -Math.PI / 2);

  /* ══════════════ 室内步行路线（走廊 / 大厅 各 1 名行人） ══════════════ */
  m.walkPaths.push({ name: 'cityhall_corridor', pts: [[-196.0, 341.7], [-124.0, 341.7], [-124.0, 342.7], [-196.0, 342.7]], y: FY + 0.02, roleName: '办事群众', region: 'town' });
  m.walkPaths.push({ name: 'cityhall_lobby', pts: [[-160.0, 317.6], [-160.0, 335.6], [-155.6, 335.6], [-155.6, 317.6]], y: FY + 0.02, roleName: '市民', region: 'town' });

  /* ══════════════ 室外：北侧升旗广场 + 雨棚 + 金色楼名 + 西侧停车场 ══════════════ */
  {
    K.room = null;   // 室外构件不记入任何房间
    // 广场铺装（x -206..-119, z 306.4..315）与红毯
    B.box('walk', 87, 0.05, 8.6, -162.5, 0.045, 310.7);
    B.box('carpetRed', 3.4, 0.02, 5.2, -160, 0.082, 312.3);
    B.box('gold', 3.5, 0.012, 0.12, -160, 0.092, 309.66); B.box('gold', 3.5, 0.012, 0.12, -160, 0.092, 314.94);
    // 广场收边条石
    B.box('concreteD', 87, 0.06, 0.3, -162.5, 0.04, 306.3); B.box('concreteD', 87, 0.06, 0.24, -162.5, 0.04, 314.98);
    // 西侧停车场（x -236..-208, z 306..352）：沥青 + 车位线 + 入口划线
    B.box('asph', 28, 0.04, 46, -222, 0.02, 329.0);
    for (let i = 0; i < 11; i++) B.box('paintW', 5.4, 0.012, 0.1, -231.4, 0.046, 313.2 + i * 2.9);
    B.box('paintW', 0.1, 0.012, 29.1, -234.1, 0.046, 327.7); B.box('paintY', 0.3, 0.012, 4.2, -222.0, 0.046, 308.4);
    for (let i = 0; i < 4; i++) B.box('paintY', 1.4, 0.012, 0.22, -222.0, 0.046, 309.4 + i * 0.9);
    try {
      const tP = m._decalTex('gov_park', 512, 160, (g) => { g.clearRect(0, 0, 512, 160); g.fillStyle = 'rgba(60,140,230,0.92)'; g.font = '900 132px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 90, 84); g.fillStyle = 'rgba(240,240,240,0.92)'; g.font = 'bold 58px "Microsoft YaHei",sans-serif'; g.fillText('停车场', 300, 60); g.font = 'bold 30px sans-serif'; g.fillText('CITY HALL PARKING', 300, 116); });
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.75), new THREE.MeshBasicMaterial({ map: tP, transparent: true, depthWrite: false }));
      pm.rotation.x = -Math.PI / 2; pm.position.set(-231.4, 0.052, 311.6); group.add(pm);
    } catch (e) {}
    // 停车场路灯 ×2 + 广场路灯 ×2
    const lampPost = (lx, lz) => {
      B.cyl('dsteel', 0.1, 0.14, 6.2, 10, lx, 3.1, lz);
      B.cyl('dsteel', 0.1, 0.14, 0.5, 10, lx, 0.25, lz);
      for (const s of [-1, 1]) { B.box('dsteel', 1.5, 0.09, 0.09, lx + s * 0.75, 6.18, lz); B.box('dsteel', 0.5, 0.12, 0.34, lx + s * 1.4, 6.08, lz); B.box('lampOn', 0.42, 0.05, 0.26, lx + s * 1.4, 6.0, lz); }
      m.addBox(lx - 0.16, 0, lz - 0.16, lx + 0.16, 6.2, lz + 0.16, 'metal');
    };
    lampPost(-205.2, 307.5); lampPost(-119.9, 307.5); lampPost(-207.4, 343.5); lampPost(-222.0, 307.3);
    // 升旗台（石台 + 旗杆 + 红旗）
    {
      const fx = -172.0, fz = 311.4;
      B.box('concreteD', 3.4, 0.24, 3.4, fx, 0.19, fz); B.box('marble', 3.0, 0.08, 3.0, fx, 0.35, fz);
      B.box('concreteD', 1.8, 0.12, 1.8, fx, 0.45, fz);
      B.cyl('steel', 0.1, 0.13, 10.2, 12, fx, 5.4, fz);
      B.sphere('gold', 0.16, fx, 10.56, fz, 10, 7);
      B.cyl('dsteel', 0.2, 0.24, 0.3, 12, fx, 0.62, fz);
      B.box('red', 2.5, 1.66, 0.06, fx + 1.3, 9.1, fz);
      B.box('goldLight', 0.4, 0.4, 0.08, fx + 0.36, 9.52, fz + 0.02);
      for (const [sx, sy2] of [[0.86, 9.68], [1.08, 9.56], [1.08, 9.36], [0.86, 9.26]]) B.box('goldLight', 0.14, 0.14, 0.08, fx + sx, sy2, fz + 0.02);
      B.box('navy', 2.5, 0.1, 0.08, fx + 1.3, 8.24, fz);
      m.addBox(fx - 1.7, 0, fz - 1.7, fx + 1.7, 0.42, fz + 1.7, 'concrete');
      m.addBox(fx - 0.2, 0.42, fz - 0.2, fx + 0.2, 10.2, fz + 0.2, 'metal');
    }
    // 入口雨棚（16m 宽）+ 立柱 + 檐口字牌 + 筒灯
    B.box('dsteel', 16, 0.24, 4.2, -160, 3.56, 312.9);
    B.box('navy', 16.4, 0.62, 0.34, -160, 3.74, 310.78);
    B.box('gold', 16.44, 0.08, 0.06, -160, 3.4, 310.6);
    textPlate('滨海市政大楼', 'CITY HALL · 政务服务 · 市民服务中心', -160, 3.76, 310.6, Math.PI, 9.6, 0.54, { bg: '#12233b', fg: '#ffe9b0', acc: '#ffd257' });
    for (const cx of [-167.6, -152.4]) { B.cyl('dsteel', 0.2, 0.24, 3.46, 12, cx, 1.73, 311.2); B.cyl('steel', 0.34, 0.38, 0.16, 12, cx, 0.08, 311.2); m.addBox(cx - 0.26, 0, 310.94, cx + 0.26, 3.46, 311.46, 'metal'); }
    for (const lx of [-165.4, -160, -154.6]) { B.box('dsteel', 1.4, 0.05, 0.5, lx, 3.42, 312.6); B.box('lampOn', 1.24, 0.03, 0.4, lx, 3.39, 312.6); }
    // 立面：巨型金色楼名 + 金边 + 市政徽标霓虹 + 两侧竖灯带
    B.box('dsteel', 22.8, 2.0, 0.2, -160, 10.7, Z0 - 0.1);
    B.box('goldLight', 22.9, 0.1, 0.1, -160, 9.66, Z0 - 0.14); B.box('goldLight', 22.9, 0.1, 0.1, -160, 11.74, Z0 - 0.14);
    textPlate('滨海市政大楼', 'BINHAI MUNICIPALITY · CITY HALL', -160, 10.7, Z0 - 0.22, Math.PI, 21.0, 1.66, { bg: '#0d1a2c', fg: '#ffe9b0', acc: '#ffd257' });
    B.torus('redLight', 0.95, 0.15, -146.2, 10.7, Z0 - 0.18, 0, 0, 8, 26);
    B.cyl('goldLight', 0.8, 0.8, 0.08, 20, -146.2, 10.7, Z0 - 0.18, Math.PI / 2);
    B.box('redLight', 0.5, 0.5, 0.06, -146.2, 10.7, Z0 - 0.24, 0, 0, Math.PI / 4);
    m.addBox(-172.2, 9.6, Z0 - 0.3, -148.0, 11.8, Z0 - 0.02, 'metal', false);
    for (const vx of [-186.0, -134.0]) B.box('goldLight', 0.16, 7.4, 0.12, vx, 6.4, Z0 - 0.08);
    // 花坛 ×3（广场南缘）+ 入口小花坛 ×2
    const planter = (px, pz, pw = 3.0, pd = 0.95) => { B.box('concreteD', pw, 0.56, pd, px, 0.3, pz); B.box('dwood', pw - 0.12, 0.06, pd - 0.1, px, 0.6, pz); B.sphere('bush', 0.5, px - pw * 0.3, 0.86, pz, 7, 5, 0.8); B.sphere('leaf', 0.52, px, 0.9, pz, 7, 5, 0.8); B.sphere('bush', 0.48, px + pw * 0.3, 0.86, pz, 7, 5, 0.8); m.addBox(px - pw / 2, 0, pz - pd / 2, px + pw / 2, 0.7, pz + pd / 2, 'concrete'); };
    planter(-197.5, 308.3, 3.0); planter(-145.5, 308.3, 3.0); planter(-131.5, 308.3, 3.0);
    planter(-165.6, 313.6, 1.6, 0.8); planter(-154.4, 313.6, 1.6, 0.8);
    // 广场长椅 ×3（朝北） + 垃圾桶 ×2
    K.bench(-190.5, 308.9, 0, 3, 'fabGrey'); K.bench(-183.5, 308.9, 0, 3, 'fabGrey'); K.bench(-137.5, 308.9, 0, 3, 'fabGrey');
    K.bin(-193.6, 309.2, 0, 'fabG'); K.bin(-135.2, 309.2, 0, 'fabG');
    // 道路侧导视牌（朝北）
    B.cyl('steel', 0.09, 0.11, 4.3, 10, -205.4, 2.15, 308.4); B.cyl('steel', 0.09, 0.11, 4.3, 10, -201.8, 2.15, 308.4);
    B.box('teal', 4.7, 1.7, 0.16, -203.6, 3.72, 308.4);
    textPlate('滨海市政大楼', 'CITY HALL · 政务服务 / 停车场 →', -203.6, 3.72, 308.31, Math.PI, 4.3, 1.5, { bg: '#0e2a4a', fg: '#ffe9b0', acc: '#ffd257' });
    m.addBox(-205.6, 0, 308.2, -201.6, 4.5, 308.6, 'metal');
    // 行道树 ×2（广场两端）
    const tree = (tx, tz) => { B.box('concreteD', 1.4, 0.26, 1.4, tx, 0.13, tz); B.box('dwood', 1.2, 0.06, 1.2, tx, 0.28, tz); B.cyl('trunk', 0.12, 0.16, 3.1, 8, tx, 1.8, tz); B.sphere('leaf', 1.5, tx, 4.3, tz, 10, 7, 0.9); B.sphere('bush', 1.05, tx + 0.65, 3.75, tz + 0.4, 8, 6, 0.9); B.sphere('leaf', 0.95, tx - 0.6, 3.85, tz - 0.45, 8, 6, 0.9); m.addBox(tx - 0.22, 0, tz - 0.22, tx + 0.22, 2.6, tz + 0.22, 'wood'); };
    tree(-204.9, 313.1); tree(-119.8, 313.1);
    // 广场地面导向贴花（→ 入口）
    try {
      const tArr = m._decalTex('gov_arrow', 256, 64, (g) => { g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(216,176,74,0.8)'; g.beginPath(); g.moveTo(30, 22); g.lineTo(160, 22); g.lineTo(160, 8); g.lineTo(236, 32); g.lineTo(160, 56); g.lineTo(160, 42); g.lineTo(30, 42); g.closePath(); g.fill(); });
      for (const [ax, az, rz] of [[-160, 309.0, -Math.PI / 2], [-160, 311.0, -Math.PI / 2]]) { const ma = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: tArr, transparent: true, depthWrite: false })); ma.rotation.x = -Math.PI / 2; ma.rotation.z = rz; ma.position.set(ax, 0.076, az); group.add(ma); }
      const tLbl = m._decalTex('gov_entry', 512, 128, (g) => { g.clearRect(0, 0, 512, 128); g.fillStyle = 'rgba(255,210,87,0.92)'; g.font = 'bold 78px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('人民城市 人民建', 256, 66); });
      const ml = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35), new THREE.MeshBasicMaterial({ map: tLbl, transparent: true, depthWrite: false })); ml.rotation.x = -Math.PI / 2; ml.position.set(-160, 0.075, 312.6); group.add(ml);
    } catch (e) {}
    // 公务车（停车场内 4 辆）
    m.staticCars.push({ kind: 'sedan', x: -231.4, z: 314.65, yaw: Math.PI / 2, color: 0x1a1d22 });
    m.staticCars.push({ kind: 'sedan', x: -231.4, z: 320.45, yaw: Math.PI / 2, color: 0xe6e8ea });
    m.staticCars.push({ kind: 'suv', x: -231.4, z: 326.25, yaw: Math.PI / 2, color: 0x243a5a });
    m.staticCars.push({ kind: 'van', x: -231.4, z: 337.85, yaw: Math.PI / 2, color: 0xd8dde3 });
  }

  /* ══════════════ 汇总 · 合批 · 登记 ══════════════ */
  const info = B.flush(m);
  const roomsOut = rooms.map(r => ({ id: r.id, name: r.name, en: r.en, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, items: r.items.slice(), loot: r.loot.slice(), npcs: r.npcs.slice(), counts: { items: r.items.length, loot: r.loot.length, npcs: r.npcs.length } }));
  const stats = { rooms: roomsOut.length, meshes: info.meshes, tris: info.tris, loot: rooms.reduce((a, r) => a + r.loot.length, 0), npcs: rooms.reduce((a, r) => a + r.npcs.length, 0), items: rooms.reduce((a, r) => a + r.items.length, 0), walkers: 2, staticCars: 4 };
  m.municipal = { info: MUNI_INFO, bld, rooms: roomsOut, stats };
  m.municipalRooms = roomsOut;
  try { m.radarRects.push({ x0: X0, z0: Z0, x1: X1, z1: Z1, type: 'cityhall', name: MUNI_INFO.name }); } catch (e) {}
  return m.municipal;
}
