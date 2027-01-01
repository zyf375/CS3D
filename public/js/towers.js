// ════════════════════════════════════════════════════════════════════════════════
// CS3D v4.39 · 高楼 2.0 —— 高层塔楼逐层真实室内化
//   ① 拆除现代塔楼上层的整块假立面盒（upperMesh / upperBox），
//      按 facade3d 的同一窗格网格（colsX / colsZ / rows / fh）重建：
//      真墙（窗台带 / 窗楣带 / 窗间墙墩）+ 真窗洞 + 可打碎玻璃（合批进 windowGlass 实例，碎后可翻窗）
//   ② 楼板（含楼梯井洞口）、室内隔墙 / 门洞、功能房间（15 种模板：客房 / 套房 / 办公 / 会议 / 机房 /
//      健身房 / 金库 / 柜员区 / 街机厅 / 影厅 / VIP 影厅 / 仓库 / 酒廊 / 诊所 / 茶水间）、
//      吸顶灯板、搜刮容器（带碰撞）、常驻 NPC
//   ③ 竖直交通：直跑楼梯（逐级台阶 collider + 隐形斜坡 + stairZones）、多楼层电梯（m.towerLifts，F 键，由 towerpro.js 驱动）、
//      自动扶梯（2 栋：星际电玩城 / 天际中心 1F→2F 传送带，m.escalators）
// 由 map.js 构造函数在 buildCityPlan 之后、_finalizeWindows 之前调用 buildTowerFloors(this)。
// ════════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function _h(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mkRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function bg(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z); return g;
}
function cg(rt, rb, h, seg, x, y, z, rx = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z); return g;
}

/* ───────── 材质表 ───────── */
const STD = {
  slab: { c: 0x8f959d, r: 0.93, m: 0.04 },
  ceil: { c: 0xe9e5db, r: 0.96, m: 0.01 },
  wallIn: { c: 0xd8d1c2, r: 0.95, m: 0.02 },
  floorWood: { c: 0x8a6a48, r: 0.72, m: 0.05 },
  floorCarpetB: { c: 0x33435c, r: 0.98, m: 0.0 },
  floorCarpetR: { c: 0x6e2b30, r: 0.98, m: 0.0 },
  floorTile: { c: 0xb7bcc2, r: 0.42, m: 0.16 },
  floorDark: { c: 0x30353c, r: 0.62, m: 0.22 },
  floorGrey: { c: 0x6f767e, r: 0.8, m: 0.1 },
  stair: { c: 0x8d949d, r: 0.7, m: 0.28 },
  stepEdge: { c: 0xe0b43c, r: 0.5, m: 0.3, e: 0x4a3406, ei: 0.55 },
  wood: { c: 0x7a5a3a, r: 0.72, m: 0.05 },
  darkWood: { c: 0x3e2f23, r: 0.78, m: 0.05 },
  metal: { c: 0x9aa3ad, r: 0.42, m: 0.75 },
  steel: { c: 0x49515b, r: 0.45, m: 0.8 },
  dark: { c: 0x1f242b, r: 0.6, m: 0.45 },
  white: { c: 0xe2e6ea, r: 0.7, m: 0.05 },
  black: { c: 0x0d1013, r: 0.5, m: 0.3 },
  fabB: { c: 0x3b4a63, r: 0.9, m: 0.0 },
  fabR: { c: 0x7a2e33, r: 0.9, m: 0.0 },
  fabG: { c: 0x2c5346, r: 0.9, m: 0.0 },
  fabCream: { c: 0xd8ccb6, r: 0.92, m: 0.0 },
  fabY: { c: 0xc8a24a, r: 0.9, m: 0.0 },
  plant: { c: 0x2f7a4a, r: 0.85, m: 0.0 },
  pot: { c: 0x4a3a30, r: 0.88, m: 0.0 },
  gold: { c: 0xd9b24a, r: 0.3, m: 0.9, e: 0x3a2a05, ei: 0.4 },
  rug: { c: 0x5a3b52, r: 0.98, m: 0.0 },
  rug2: { c: 0x2a4a52, r: 0.98, m: 0.0 },
  red: { c: 0xa8322e, r: 0.6, m: 0.1 },
  blue: { c: 0x2a5a8a, r: 0.6, m: 0.1 },
  cabGlass: { c: 0x9fdcff, r: 0.08, m: 0.25, t: 0.3 },
};
const BASIC = {
  lightPanel: 0xfff4dd, scrCyan: 0x6fe8ff, scrBlue: 0x3a8fd0, scrWarm: 0xffd27a, scrPink: 0xff5f9e,
  scrGreen: 0x6bff9a, tv: 0x0a1016, amber: 0xffb347, neonC: 0x3ee6ff, neonP: 0xff3d81, scrRed: 0xff5050,
};
const matCache = {};
function t39Mat(key) {
  if (matCache[key]) return matCache[key];
  let m;
  if (BASIC[key] !== undefined) { m = new THREE.MeshBasicMaterial({ color: BASIC[key] }); matCache[key] = m; return m; }
  if (key.startsWith('out_')) { m = new THREE.MeshStandardMaterial({ color: parseInt(key.slice(4), 16), roughness: 0.9, metalness: 0.08 }); matCache[key] = m; return m; }
  const d = STD[key] || STD.metal;
  m = new THREE.MeshStandardMaterial({ color: d.c, roughness: d.r, metalness: d.m });
  if (d.e !== undefined) { m.emissive = new THREE.Color(d.e); m.emissiveIntensity = d.ei === undefined ? 0.6 : d.ei; }
  if (d.t !== undefined) { m.transparent = true; m.opacity = d.t; m.depthWrite = false; }
  matCache[key] = m; return m;
}

class Batch {
  constructor() { this.g = new Map(); }
  add(key, geo) { let a = this.g.get(key); if (!a) { a = []; this.g.set(key, a); } a.push(geo); }
  box(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { this.add(key, bg(w, h, d, x, y, z, rx, ry, rz)); }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, rz = 0) { this.add(key, cg(rt, rb, h, seg, x, y, z, rx, rz)); }
  flush(group, name) {
    let n = 0;
    for (const [k, arr] of this.g) {
      const flat = arr.map((q) => (q.index ? q.toNonIndexed() : q));
      const geo = flat.length === 1 ? flat[0] : BufferGeometryUtils.mergeGeometries(flat, false);
      if (flat.length > 1) { for (const q of arr) q.dispose(); for (const q of flat) if (!arr.includes(q)) q.dispose(); }
      const mesh = new THREE.Mesh(geo, t39Mat(k));
      mesh.name = name + '_' + k;
      const basic = BASIC[k] !== undefined;
      mesh.castShadow = !basic && k !== 'ceil' && !k.startsWith('floor') && k !== 'cabGlass';
      mesh.receiveShadow = !basic;
      group.add(mesh); n++;
    }
    this.g.clear();
    return n;
  }
}

/* v4.39：轴对齐隐形斜坡碰撞板（与 roofaccess.js 同实现，逐级台阶 collider 供玩家跨步，斜坡供实体/绊倒判定） */
function addRampCol(m, ax, ay, az, bx, by, bz, width, T2 = 0.42) {
  const dx = bx - ax, dz = bz - az;
  if (Math.abs(dz) >= Math.abs(dx)) {
    const Lh = dz, dy = by - ay, L3 = Math.hypot(Lh, dy);
    const th = Math.atan2(dy, Lh), phi = -th;
    const cT = Math.cos(th), sT = Math.sin(th);
    const y = (ay + by) / 2 - cT * T2 / 2, z = (az + bz) / 2 + sT * T2 / 2;
    m.rampCols.push({ x: ax, y, z, hx: width / 2 - 0.02, hy: T2 / 2, hz: L3 / 2, qx: Math.sin(phi / 2), qy: 0, qz: 0, qw: Math.cos(phi / 2) });
  } else {
    const Lh = dx, dy = by - ay, L3 = Math.hypot(Lh, dy);
    const th = Math.atan2(dy, Lh), psi = th;
    const cT = Math.cos(th), sT = Math.sin(th);
    const x = (ax + bx) / 2 + sT * T2 / 2, y = (ay + by) / 2 - cT * T2 / 2;
    m.rampCols.push({ x, y, z: az, hx: L3 / 2, hy: T2 / 2, hz: width / 2 - 0.02, qx: 0, qy: 0, qz: Math.sin(psi / 2), qw: Math.cos(psi / 2) });
  }
}

/* 容器碰撞高度表（与 map.js _buildLootColliders 对齐；上层容器需要自己补碰撞） */
const LCT_H = { military: 0.62, medcab: 1.14, toolbox: 0.58, safe: 0.74, trash: 0.9, vaultsafe: 1.36, drawer: 0.62, filecab: 1.36, matpile: 0.92, weaponcase: 0.68 };
const LCT_HX = { military: 0.4, medcab: 0.36, toolbox: 0.32, safe: 0.34, trash: 0.3, vaultsafe: 0.55, drawer: 0.3, filecab: 0.34, matpile: 0.55, weaponcase: 0.42 };
const LCT_HZ = { military: 0.28, medcab: 0.26, toolbox: 0.24, safe: 0.3, trash: 0.3, vaultsafe: 0.42, drawer: 0.26, filecab: 0.3, matpile: 0.45, weaponcase: 0.28 };

/* ───────── 塔楼主题表（6 栋现代高楼） ───────── */
const THEMES = {
  '霓虹酒店': {
    tint: 0x566170, glassTint: 0xbfe4ff, liftName: '观光客梯',
    floors: ['客房层', '客房层', '行政客房', '空中酒廊'],
    plan(r, rows) {
      if (r === rows - 1) return ['suite', 'suite', 'lounge', 'lounge'];
      return [['hotel', 'hotel', 'hotel', 'hotel'], ['hotel', 'hotel', 'gym', 'lounge'], ['hotel', 'suite', 'hotel', 'storage'], ['hotel', 'hotel', 'clinic', 'lounge']][r % 4];
    },
  },
  '格罗夫大厦': {
    tint: 0x646b7d, glassTint: 0xb8dcf5, liftName: '客梯',
    floors: ['办公区', '办公区', '会议层', '行政酒廊'],
    plan(r, rows) {
      if (r === rows - 1) return ['office', 'meeting', 'lounge', 'server'];
      return [['office', 'office', 'office', 'office'], ['office', 'meeting', 'office', 'server'], ['office', 'office', 'meeting', 'kitchen'], ['meeting', 'office', 'lounge', 'server']][r % 4];
    },
  },
  '星际电玩城': {
    tint: 0x5a5670, glassTint: 0xd7c8ff, liftName: '客梯', escalator: true,
    floors: ['电玩大厅', '街机区', '电竞包机', '休闲层'],
    plan(r, rows) {
      if (r === rows - 1) return ['arcade', 'arcade', 'lounge', 'server'];
      return [['arcade', 'arcade', 'arcade', 'arcade'], ['arcade', 'arcade', 'storage', 'office'], ['arcade', 'arcade', 'lounge', 'clinic']][r % 3];
    },
  },
  'OI 商业银行': {
    tint: 0x77808c, glassTint: 0xc6e8ff, liftName: '客梯',
    floors: ['营业厅', '办公区', '信贷部', '金库层'],
    plan(r, rows) {
      if (r === rows - 1) return ['vault', 'office', 'meeting', 'lounge'];
      return [['teller', 'office', 'office', 'meeting'], ['vault', 'office', 'meeting', 'office'], ['office', 'teller', 'server', 'meeting'], ['office', 'teller', 'meeting', 'storage']][r % 4];
    },
  },
  '霓虹影城': {
    tint: 0x746a60, glassTint: 0xbfe4ff, liftName: '客梯',
    floors: ['放映厅', '放映厅', '巨幕厅', 'VIP 层'],
    plan(r, rows) {
      if (r === rows - 1) return ['vipcinema', 'vipcinema', 'lounge', 'office'];
      return [['cinema', 'cinema', 'cinema', 'cinema'], ['cinema', 'cinema', 'storage', 'office'], ['cinema', 'cinema', 'kitchen', 'cinema']][r % 3];
    },
  },
  '天际中心': {
    tint: 0x5c6a7c, glassTint: 0xbfe6ff, liftName: '高速客梯', escalator: true,
    floors: ['大堂办公', '办公区', '会议层', '天空酒廊'],
    plan(r, rows) {
      if (r === rows - 1) return ['office', 'meeting', 'lounge', 'server'];
      return [['office', 'office', 'office', 'server'], ['office', 'meeting', 'gym', 'lounge'], ['office', 'meeting', 'kitchen', 'office'], ['office', 'office', 'meeting', 'server']][r % 4];
    },
  },
};

/* 模板地板/灯光色板 */
const PAL = {
  hotel: { floor: 'floorCarpetB' }, suite: { floor: 'floorWood' }, office: { floor: 'floorCarpetB' },
  meeting: { floor: 'floorWood' }, server: { floor: 'floorDark' }, gym: { floor: 'floorDark' },
  vault: { floor: 'floorTile' }, teller: { floor: 'floorTile' }, arcade: { floor: 'floorDark' },
  cinema: { floor: 'floorCarpetR' }, vipcinema: { floor: 'floorCarpetR' }, storage: { floor: 'floorGrey' },
  lounge: { floor: 'floorWood' }, clinic: { floor: 'floorTile' }, kitchen: { floor: 'floorTile' },
};

/* ═══════════════════════ 家具件模板（15 种功能房间） ═══════════════════════ */
const TPL = {
  /* 酒店标准客房：两张单人床 + 床头柜 + 衣柜 + 书桌 + 行李架 + 迷你吧 + 盆栽 + 地毯 */
  hotel(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    for (const off of [-0.92, 0.92]) {
      const bx = cxm + off;
      F.S('white', 1.08, 0.42, 1.92, bx, bz(0.98), 'wood');
      F.B('darkWood', 1.24, 1.02, 0.12, bx, 0.56, bz(0.06));
      F.B('fabCream', 1.0, 0.14, 1.22, bx, 0.5, bz(1.36));
      F.B('white', 0.68, 0.12, 0.36, bx, 0.54, bz(0.32));
    }
    F.S('darkWood', 0.5, 0.55, 0.5, cxm, bz(0.36), 'wood');
    F.B('gold', 0.05, 0.26, 0.05, cxm, 0.69, bz(0.36));
    F.B('scrWarm', 0.2, 0.18, 0.2, cxm, 0.93, bz(0.36));
    F.S('darkWood', 0.66, 2.05, 1.0, r.x0 + 0.55, bz(1.7), 'wood');          // 衣柜
    F.B('metal', 0.04, 0.3, 0.04, r.x0 + 0.86, 1.0, bz(1.7));
    F.S('wood', 0.58, 0.76, 1.4, r.x1 - 0.56, bz(1.25), 'wood');             // 书桌
    F.B('black', 0.1, 0.68, 1.1, r.x1 - 0.16, 1.45, bz(1.25));               // 壁挂电视
    F.B('tv', 0.04, 0.56, 0.96, r.x1 - 0.21, 1.45, bz(1.25));
    F.chair(r.x1 - 1.05, bz(1.25), Math.PI / 2, 'dark');
    F.S('wood', 0.58, 0.5, 0.62, r.x1 - 0.52, bz(3.0), 'wood');              // 行李架
    F.B('blue', 0.42, 0.3, 0.68, r.x1 - 0.52, 0.66, bz(3.0));
    F.S('darkWood', 0.6, 0.86, 0.92, r.x0 + 0.46, bz(3.4), 'wood');          // 迷你吧
    F.B('scrCyan', 0.04, 0.2, 0.5, r.x0 + 0.77, 0.95, bz(3.4));
    F.loot('drawer', r.x0 + 0.46, bz(3.4), 0);
    F.plant(r.x0 + 0.42, bz(4.6));
    F.rug(cxm, bz(2.9), 2.2, 2.1, 'rug');
  },
  /* 总统套房：特大床 + 沙发组 + 餐桌 + 吧台 + 保险箱 + 吊灯 */
  suite(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('white', 1.9, 0.46, 2.05, cxm, bz(1.05), 'wood');
    F.B('darkWood', 2.1, 1.25, 0.14, cxm, 0.65, bz(0.07));
    F.B('gold', 2.12, 0.06, 0.16, cxm, 1.3, bz(0.07));
    F.B('fabY', 1.76, 0.16, 1.3, cxm, 0.56, bz(1.45));
    F.B('white', 0.8, 0.13, 0.4, cxm - 0.45, 0.6, bz(0.36));
    F.B('white', 0.8, 0.13, 0.4, cxm + 0.45, 0.6, bz(0.36));
    for (const s of [-1, 1]) {
      F.S('darkWood', 0.46, 0.52, 0.46, cxm + s * 1.32, bz(0.4), 'wood');
      F.B('scrWarm', 0.2, 0.2, 0.2, cxm + s * 1.32, 0.9, bz(0.4));
    }
    F.sofa(r.x0 + 0.55, bz(2.55), false, 1.9, 'fabB');
    F.B('darkWood', 0.75, 0.42, 0.75, r.x0 + 1.35, 0.21, bz(2.55));
    F.B('gold', 0.3, 0.05, 0.3, r.x0 + 1.35, 0.45, bz(2.55));
    F.S('darkWood', 1.4, 0.76, 0.8, r.x1 - 1.0, bz(2.9), 'wood');
    F.chair(r.x1 - 1.0, bz(3.55), 0, 'fabR'); F.chair(r.x1 - 0.4, bz(2.2), Math.PI, 'fabR');
    F.S('gold', 2.0, 1.05, 0.55, cxm, bz(4.7), 'wood');                      // 吧台
    F.B('darkWood', 2.0, 0.06, 0.62, cxm, 1.08, bz(4.7));
    for (const s of [-0.6, 0, 0.6]) F.chair(cxm + s, bz(5.15), Math.PI, 'dark');
    F.S('darkWood', 0.55, 0.7, 0.55, r.x1 - 0.42, bz(4.6), 'metal');
    F.loot('safe', r.x1 - 0.42, bz(4.6), 0);
    F.B('cabGlass', 0.5, 0.5, 0.02, r.x1 - 0.42, 1.35, bz(4.2));
    F.B('scrWarm', 0.8, 0.08, 0.05, cxm, 2.75, bz(3.6));
    F.plant(r.x0 + 0.4, bz(4.9)); F.plant(r.x1 - 0.4, bz(3.6));
    F.rug(cxm, bz(2.6), 2.6, 2.4, 'rug');
  },
  /* 办公区：4 工位 + 隔断 + 显示器 + 文件柜 + 白板 + 饮水机 + 盆栽 */
  office(F, seedOff = 0) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    const rows = [bz(1.3), bz(2.75)];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const x = cxm - 1.25 + j * 2.5, z = rows[i];
        F.S('wood', 1.55, 0.06, 0.72, x, z, 'wood', 0.72);
        F.B('metal', 0.06, 0.72, 0.06, x - 0.68, 0.36, z - 0.28); F.B('metal', 0.06, 0.72, 0.06, x + 0.68, 0.36, z - 0.28);
        F.B('metal', 0.06, 0.72, 0.06, x - 0.68, 0.36, z + 0.28); F.B('metal', 0.06, 0.72, 0.06, x + 0.68, 0.36, z + 0.28);
        F.B('black', 0.62, 0.38, 0.05, x, 1.06, z - 0.16);
        F.B(i % 2 ? 'scrCyan' : 'scrBlue', 0.54, 0.3, 0.02, x, 1.06, z - 0.13);
        F.B('dark', 0.42, 0.03, 0.14, x, 0.8, z + 0.12);
        F.chair(x, z + 0.68, Math.PI, 'dark');
        F.B('fabB', 0.5, 0.62, 0.06, x, 1.05, z - 0.42);              // 隔断
      }
    }
    F.S('metal', 0.62, 1.36, 0.8, r.x0 + 0.5, bz(4.5), 'metal');      // 文件柜
    F.B('dark', 0.5, 0.05, 0.4, r.x0 + 0.5, 1.38, bz(4.5));
    F.loot('filecab', r.x0 + 0.5, bz(4.5), 0);
    F.B('white', 2.2, 0.9, 0.05, r.x1 - 0.12, 1.55, bz(4.6));         // 白板
    F.B('scrCyan', 1.6, 0.04, 0.02, r.x1 - 0.15, 1.95, bz(4.6));
    F.S('white', 0.36, 1.0, 0.36, r.x1 - 0.45, bz(4.4), 'metal');     // 饮水机
    F.B('blue', 0.24, 0.34, 0.24, r.x1 - 0.45, 1.18, bz(4.4));
    F.plant(r.x1 - 0.45, bz(0.45));
    F.rug(cxm, bz(2.4), 2.6, 2.2, 'rug2');
  },
  /* 会议室：长桌 + 8 椅 + 墙屏 + 音箱 + 盆栽 */
  meeting(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('darkWood', 1.35, 0.08, 3.5, cxm, bz(2.75), 'wood', 0.7);
    F.B('wood', 1.15, 0.7, 0.3, cxm, 0.35, bz(2.75));
    for (let i = 0; i < 4; i++) {
      const z = bz(1.45 + i * 0.78);
      F.chair(cxm - 1.05, z, Math.PI / 2, 'dark'); F.chair(cxm + 1.05, z, -Math.PI / 2, 'dark');
    }
    F.chair(cxm, bz(0.55), 0, 'fabR'); F.chair(cxm, bz(4.95), Math.PI, 'fabR');
    F.B('black', 2.6, 1.5, 0.08, cxm, 1.7, bz(0.1));                  // 墙屏
    F.B('scrBlue', 2.44, 1.34, 0.03, cxm, 1.7, bz(0.16));
    for (const s of [-1.3, 1.3]) { F.B('dark', 0.22, 0.85, 0.22, cxm + s, 1.6, bz(0.1)); }
    F.B('dark', 0.5, 0.06, 0.2, cxm, 0.86, bz(2.75));                 // 会议麦
    F.B('scrGreen', 0.1, 0.03, 0.1, cxm, 0.9, bz(2.75));
    F.plant(r.x0 + 0.42, bz(4.7)); F.plant(r.x1 - 0.42, bz(0.5));
    F.rug(cxm, bz(2.75), 3.2, 3.4, 'rug2');
  },
  /* 机房：机柜排 + LED 灯条 + 精密空调 + 工具柜 + 线槽 */
  server(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 3; j++) {
        const x = cxm - 1.6 + i * 3.2, z = bz(1.0 + j * 0.95);
        F.S('dark', 0.82, 2.1, 0.86, x, z, 'metal');
        F.B('steel', 0.7, 0.04, 0.02, x, 1.85, z + 0.44);
        for (let k = 0; k < 5; k++) {
          F.B(k % 2 ? 'scrGreen' : 'scrCyan', 0.09, 0.05, 0.02, x - 0.26 + k * 0.13, 1.75 - k * 0.04, z + 0.44);
          if (k % 2 === 0) F.B('scrRed', 0.05, 0.05, 0.02, x + 0.24, 1.6 - k * 0.08, z + 0.44);
        }
      }
    }
    F.S('white', 0.95, 1.95, 0.95, r.x1 - 0.62, bz(4.6), 'metal');     // 精密空调
    F.B('dark', 0.5, 0.5, 0.04, r.x1 - 0.62, 1.55, bz(4.1));
    F.cyl('metal', 0.22, 0.22, 0.06, 10, r.x1 - 0.62, 1.55, bz(4.1), Math.PI / 2);
    F.S('metal', 0.62, 0.58, 0.5, r.x0 + 0.5, bz(4.6), 'metal');
    F.loot('toolbox', r.x0 + 0.5, bz(4.6), 0);
    F.B('lightPanel', 3.4, 0.04, 0.2, cxm, 2.95, bz(2.2), 0, 0, 0);
    F.B('scrCyan', 0.1, 0.06, 3.4, r.x1 - 0.2, 2.5, bz(2.2));
  },
  /* 健身房：跑步机 + 哑铃架 + 卧推凳 + 镜墙 + 饮水机 + 抽屉 */
  gym(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    for (const off of [-1.15, 0.35]) {
      const x = cxm + off, z = bz(1.6);
      F.S('dark', 0.78, 0.2, 1.75, x, z, 'metal');
      F.B('black', 0.62, 0.04, 1.5, x, 0.21, z + 0.05);
      F.B('steel', 0.08, 1.15, 0.08, x, 0.75, z - 0.8);
      F.B('steel', 0.62, 0.08, 0.08, x, 1.3, z - 0.8);
      F.B('scrCyan', 0.5, 0.28, 0.04, x, 1.42, z - 0.85);
      F.B('steel', 0.05, 0.5, 0.05, x - 0.3, 0.55, z - 0.72); F.B('steel', 0.05, 0.5, 0.05, x + 0.3, 0.55, z - 0.72);
    }
    F.S('steel', 1.5, 0.95, 0.42, x0c(r), bz(3.4), 'metal');           // 哑铃架
    for (let i = 0; i < 4; i++) { F.B('dark', 0.22, 0.16, 0.22, r.x0 + 1.0 + i * 0.28, 0.55, bz(3.4)); F.B('metal', 0.04, 0.2, 0.04, r.x0 + 1.0 + i * 0.28, 0.55, bz(3.4)); }
    F.S('fabR', 0.5, 0.45, 1.35, x0c(r) + 1.9, bz(4.7), 'wood');        // 卧推凳
    for (const s of [-0.45, 0.45]) F.B('steel', 0.4, 0.06, 0.06, x0c(r) + 1.9, 0.62, bz(4.7) + s);
    F.B('white', 2.2, 1.25, 0.04, r.x1 - 0.1, 1.6, bz(4.4));            // 镜墙
    F.B('cabGlass', 2.1, 1.15, 0.02, r.x1 - 0.13, 1.6, bz(4.4));
    F.S('darkWood', 0.6, 0.86, 0.5, r.x1 - 0.5, bz(0.55), 'wood');
    F.loot('drawer', r.x1 - 0.5, bz(0.55), 0);
    F.S('white', 0.36, 1.0, 0.36, r.x0 + 0.45, bz(0.5), 'metal');
    F.B('blue', 0.24, 0.34, 0.24, r.x0 + 0.45, 1.18, bz(0.5));
    F.rug(cxm, bz(3.0), 2.8, 2.4, 'rug2');
  },
  /* 银行金库：保管箱墙 + 大保险柜 + 保险箱 + 押运桌 */
  vault(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('steel', 3.6, 2.1, 0.5, cxm, bz(0.4), 'metal');                 // 保管箱墙
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
      F.B('gold', 0.32, 0.36, 0.04, cxm - 1.52 + i * 0.38, 0.55 + j * 0.44, bz(0.68));
      F.B('dark', 0.05, 0.05, 0.03, cxm - 1.52 + i * 0.38, 0.55 + j * 0.44, bz(0.7));
    }
    F.S('dark', 1.25, 1.42, 1.0, cxm, bz(2.4), 'metal');                // 大保险柜
    F.B('gold', 0.9, 0.06, 0.04, cxm, 1.2, bz(2.92)); F.B('gold', 0.12, 0.12, 0.06, cxm, 0.8, bz(2.94));
    F.cyl('gold', 0.16, 0.16, 0.06, 12, cxm, 0.8, bz(2.96), Math.PI / 2);
    F.loot('vaultsafe', cxm, bz(2.4), 0);
    F.S('dark', 0.62, 0.74, 0.62, r.x0 + 0.55, bz(4.4), 'metal');
    F.loot('safe', r.x0 + 0.55, bz(4.4), 0);
    F.S('steel', 1.3, 0.76, 0.7, r.x1 - 0.85, bz(4.4), 'metal');
    F.B('scrRed', 0.5, 0.06, 0.02, r.x1 - 0.85, 1.0, bz(4.05));
    F.chair(r.x1 - 0.85, bz(4.95), 0, 'dark');
    F.B('lightPanel', 1.6, 0.04, 0.14, cxm, 2.9, bz(1.5));
  },
  /* 柜员区：柜台 + 防弹玻璃 + 工位 + 一米线立柱 + 抽屉 */
  teller(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('darkWood', 4.0, 1.08, 0.85, cxm, bz(2.4), 'wood');             // 柜台
    F.B('wood', 4.1, 0.07, 0.95, cxm, 1.12, bz(2.4));
    F.B('cabGlass', 3.9, 0.62, 0.04, cxm, 1.62, bz(2.4));
    F.B('metal', 4.0, 0.05, 0.06, cxm, 1.95, bz(2.4));
    for (const off of [-1.3, 0]) {
      const x = cxm + off;
      F.B('black', 0.55, 0.35, 0.05, x, 1.3, bz(2.0));
      F.B('scrCyan', 0.48, 0.28, 0.02, x, 1.3, bz(2.04));
      F.B('dark', 0.04, 0.22, 0.04, x, 1.19, bz(2.0));
      F.chair(x, bz(1.45), 0, 'dark');
    }
    F.B('steel', 0.6, 0.95, 0.6, cxm + 1.55, 0.5, bz(2.4));            // 点钞机/钱箱
    F.S('white', 1.5, 0.86, 0.8, cxm - 0.9, bz(4.5), 'metal');          // 后台工作台
    F.loot('drawer', cxm - 0.9, bz(4.5), 0);
    for (let i = 0; i < 3; i++) {
      const x = r.x0 + 0.7 + i * 1.1, z = bz(3.35);
      F.cyl('gold', 0.06, 0.06, 0.92, 8, x, 0.46, z); F.cyl('gold', 0.16, 0.16, 0.04, 10, x, 0.02, z);
      if (i < 2) F.B('fabR', 0.9, 0.04, 0.04, x + 0.55, 0.85, z);
    }
    F.B('scrWarm', 2.2, 0.5, 0.06, cxm, 2.2, bz(0.1));                 // 汇率牌
    F.plant(r.x0 + 0.4, bz(0.45)); F.plant(r.x1 - 0.4, bz(0.45));
  },
  /* 街机厅：街机柜 ×5 + 兑币机 + 长凳 + 工具柜 + 霓虹灯带 */
  arcade(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    const scr = ['scrPink', 'scrCyan', 'scrGreen', 'scrWarm', 'scrBlue'];
    for (let i = 0; i < 5; i++) {
      const x = r.x0 + 0.62 + i * 1.08, z = bz(0.62);
      F.S('dark', 0.82, 1.86, 0.78, x, z, 'metal');
      F.B('black', 0.68, 0.5, 0.04, x, 1.42, z + 0.4);
      F.B(scr[i % scr.length], 0.6, 0.42, 0.03, x, 1.42, z + 0.43);
      F.B('steel', 0.7, 0.06, 0.3, x, 1.0, z + 0.5);
      F.B('scrPink', 0.06, 1.7, 0.04, x - 0.42, 0.95, z + 0.4);
      F.B('scrCyan', 0.06, 1.7, 0.04, x + 0.42, 0.95, z + 0.4);
      F.B('scrWarm', 0.5, 0.16, 0.04, x, 1.9, z + 0.4);
    }
    F.S('red', 0.7, 1.5, 0.6, r.x1 - 0.55, bz(0.7), 'metal');          // 兑币机
    F.B('scrWarm', 0.45, 0.3, 0.03, r.x1 - 0.55, 1.35, bz(1.02));
    F.S('fabB', 0.8, 0.42, 1.9, cxm, bz(4.6), 'wood');                 // 长凳
    F.B('metal', 0.7, 0.06, 0.1, cxm, 0.6, bz(3.75)); F.B('metal', 0.7, 0.06, 0.1, cxm, 0.6, bz(5.45));
    F.S('dark', 0.6, 0.58, 0.5, r.x0 + 0.5, bz(4.6), 'metal');
    F.loot('toolbox', r.x0 + 0.5, bz(4.6), 0);
    F.B('scrPink', 2.8, 0.07, 0.05, cxm, 2.8, bz(2.6));
    F.B('scrCyan', 0.05, 0.07, 2.6, r.x0 + 0.16, 2.8, bz(2.6));
    F.plant(r.x1 - 0.45, bz(4.9));
  },
  /* 电影放映厅：大银幕 + 3 排座椅 + 放映机 + 音箱 + 垃圾桶 */
  cinema(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('black', 3.5, 1.75, 0.12, cxm, bz(0.32), 'wood');              // 银幕
    F.B('scrBlue', 3.3, 1.55, 0.04, cxm, 1.05, bz(0.26));
    F.B('scrCyan', 3.3, 0.08, 0.03, cxm, 0.34, bz(0.25));
    for (let row = 0; row < 3; row++) {
      const z = bz(2.15 + row * 1.15);
      for (let i = 0; i < 4; i++) F.seat(cxm - 1.5 + i * 1.0, z, 0, 'fabR');
    }
    F.S('dark', 0.7, 0.5, 0.7, cxm, bz(5.7), 'metal');                 // 放映机
    F.B('steel', 0.34, 0.34, 0.5, cxm, 0.95, bz(5.6));
    F.B('scrCyan', 0.2, 0.2, 0.04, cxm, 1.0, bz(5.32));
    for (const s of [-1.4, 1.4]) F.B('dark', 0.36, 1.5, 0.3, cxm + s, 1.4, bz(0.55));
    F.S('steel', 0.36, 0.9, 0.36, r.x1 - 0.45, bz(2.0), 'metal');      // 垃圾桶
    F.loot('trash', r.x1 - 0.45, bz(2.0), 0);
    F.plant(r.x0 + 0.42, bz(0.55));
    F.rug(cxm, bz(3.0), 2.4, 2.8, 'rug');
  },
  /* VIP 影厅：2 排沙发 + 茶几 + 银幕 + 抽屉柜 */
  vipcinema(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('black', 3.1, 1.6, 0.12, cxm, bz(0.3), 'wood');
    F.B('scrBlue', 2.9, 1.4, 0.04, cxm, 1.0, bz(0.24));
    F.sofa(cxm, bz(2.2), true, 2.8, 'fabR');
    F.sofa(cxm, bz(4.0), true, 2.8, 'fabR');
    F.S('darkWood', 1.2, 0.4, 0.5, cxm, bz(3.1), 'wood');
    F.B('gold', 0.06, 0.24, 0.06, cxm, 0.56, bz(3.1)); F.B('scrWarm', 0.22, 0.18, 0.22, cxm, 0.78, bz(3.1));
    F.S('dark', 0.7, 0.68, 0.55, r.x1 - 0.5, bz(5.4), 'metal');
    F.loot('drawer', r.x1 - 0.5, bz(5.4), 0);
    F.B('gold', 2.2, 0.05, 0.05, cxm, 2.85, bz(1.6));
    F.plant(r.x0 + 0.42, bz(0.5)); F.plant(r.x0 + 0.42, bz(5.5));
  },
  /* 仓库：货架 + 木箱 + 油桶 + 工具柜 + 建材堆 */
  storage(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    for (const x of [r.x0 + 0.45, r.x0 + 1.75]) {
      F.S('metal', 0.45, 2.0, 2.6, x, bz(1.7), 'metal');
      for (let k = 0; k < 3; k++) F.B('darkWood', 0.42, 0.05, 2.4, x, 0.5 + k * 0.6, bz(1.7));
    }
    F.S('wood', 0.9, 0.9, 0.9, cxm + 0.6, bz(4.4), 'wood');
    F.B('metal', 0.94, 0.06, 0.94, cxm + 0.6, 0.93, bz(4.4));
    F.S('wood', 0.8, 0.8, 0.8, cxm + 1.7, bz(4.35), 'wood');
    F.cyl('blue', 0.32, 0.32, 0.95, 12, r.x1 - 0.6, 0.475, bz(3.2));
    F.cyl('red', 0.32, 0.32, 0.95, 12, r.x1 - 0.6, 0.475, bz(4.2));
    F.S('dark', 0.6, 0.58, 0.5, r.x1 - 0.45, bz(1.2), 'metal');
    F.loot('toolbox', r.x1 - 0.45, bz(1.2), 0);
    F.S('wood', 1.2, 0.45, 0.9, cxm - 0.3, bz(5.4), 'wood');
    F.loot('matpile', cxm - 0.3, bz(5.4), 0);
    F.plant(r.x1 - 0.4, bz(5.5));
  },
  /* 酒廊 / 休息区：吧台 + 酒柜 + 高脚凳 + 沙发组 + 茶几 + 盆栽 */
  lounge(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('darkWood', 3.0, 1.05, 0.65, cxm - 0.4, bz(0.9), 'wood');       // 吧台
    F.B('gold', 3.05, 0.06, 0.72, cxm - 0.4, 1.08, bz(0.9));
    F.B('darkWood', 3.0, 1.5, 0.2, cxm - 0.4, 1.9, bz(0.2));            // 酒柜
    F.B('scrWarm', 2.8, 1.15, 0.04, cxm - 0.4, 1.9, bz(0.32));
    for (let i = 0; i < 4; i++) {
      const x = cxm - 1.55 + i * 0.78;
      F.cyl('dark', 0.18, 0.18, 0.06, 10, x, 0.76, bz(1.55));
      F.cyl('metal', 0.04, 0.06, 0.74, 8, x, 0.38, bz(1.55));
    }
    F.sofa(r.x0 + 0.55, bz(3.7), false, 1.9, 'fabB');
    F.sofa(r.x1 - 0.55, bz(3.7), false, 1.9, 'fabG');
    F.S('darkWood', 0.9, 0.42, 0.7, cxm, bz(3.7), 'wood');
    F.B('scrWarm', 0.26, 0.2, 0.26, cxm, 0.62, bz(3.6));
    F.S('darkWood', 0.6, 0.86, 0.55, r.x0 + 0.5, bz(5.7), 'wood');
    F.loot('drawer', r.x0 + 0.5, bz(5.7), 0);
    F.plant(r.x1 - 0.42, bz(5.65)); F.plant(r.x1 - 0.42, bz(0.5));
    F.rug(cxm, bz(3.7), 2.6, 2.2, 'rug');
  },
  /* 诊所：2 病床 + 药柜 + 办公桌 + 文件柜 */
  clinic(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    for (const off of [-1.1, 0.55]) {
      const x = cxm + off;
      F.S('white', 0.95, 0.55, 1.95, x, bz(1.35), 'metal');
      F.B('white', 0.85, 0.1, 0.42, x, 0.66, bz(0.55));
      F.B('blue', 0.9, 0.06, 1.2, x, 0.53, bz(1.65));
      F.B('metal', 0.06, 0.5, 0.06, x - 0.42, 0.25, bz(0.42)); F.B('metal', 0.06, 0.5, 0.06, x + 0.42, 0.25, bz(0.42));
    }
    F.S('white', 1.15, 1.14, 0.75, r.x0 + 0.62, bz(4.6), 'metal');      // 药柜
    F.B('red', 0.22, 0.06, 0.04, r.x0 + 0.62, 1.0, bz(4.2)); F.B('red', 0.06, 0.22, 0.04, r.x0 + 0.62, 1.0, bz(4.2));
    F.loot('medcab', r.x0 + 0.62, bz(4.6), 0);
    F.S('wood', 1.2, 0.76, 0.6, r.x1 - 0.9, bz(4.6), 'wood');
    F.B('black', 0.5, 0.34, 0.05, r.x1 - 0.9, 1.14, bz(4.95));
    F.B('scrCyan', 0.44, 0.28, 0.02, r.x1 - 0.9, 1.14, bz(4.92));
    F.chair(r.x1 - 0.9, bz(4.15), Math.PI, 'dark');
    F.B('white', 1.6, 0.9, 0.05, cxm, 1.55, bz(0.08));
    F.B('red', 0.2, 0.2, 0.03, cxm, 1.75, bz(0.12));
    F.plant(r.x1 - 0.42, bz(0.55));
  },
  /* 茶水间：橱柜台面 + 水槽 + 咖啡机 + 自动售货机 + 餐桌 + 椅 */
  kitchen(F) {
    const r = F.room, cxm = r.cxm, bz = F.bz;
    F.S('white', 2.8, 0.9, 0.62, cxm - 0.5, bz(0.4), 'wood');
    F.B('dark', 2.86, 0.06, 0.68, cxm - 0.5, 0.93, bz(0.4));
    F.B('metal', 0.62, 0.04, 0.4, cxm - 1.45, 0.95, bz(0.4));
    F.B('dark', 0.38, 0.46, 0.34, cxm - 0.1, 1.18, bz(0.38));          // 咖啡机
    F.B('scrWarm', 0.2, 0.07, 0.03, cxm - 0.1, 1.26, bz(0.57));
    F.B('white', 0.42, 0.32, 0.32, cxm + 0.55, 1.11, bz(0.38));
    F.S('blue', 0.9, 1.9, 0.72, r.x1 - 0.5, bz(1.2), 'metal');          // 自动售货机
    F.B('scrCyan', 0.62, 1.1, 0.04, r.x1 - 0.5, 1.15, bz(1.58));
    F.B('dark', 0.5, 0.16, 0.04, r.x1 - 0.5, 0.42, bz(1.58));
    F.S('wood', 1.3, 0.75, 0.8, cxm + 0.2, bz(3.7), 'wood');
    F.chair(cxm + 0.2, bz(3.05), 0, 'dark'); F.chair(cxm + 0.2, bz(4.35), Math.PI, 'dark');
    F.S('white', 0.62, 0.86, 0.55, cxm - 0.2 - 0.9, bz(4.8), 'metal');
    F.loot('drawer', cxm - 1.1, bz(4.8), 0);
    F.plant(r.x0 + 0.42, bz(5.4));
  },
};
function x0c(r) { return r.x0; }

/* 模板补充方法（挂在 F 上，mkF 里实现） */
function mkF(m, bt, stats, bld, R, rng, room, floorIdx, towerIdx, th) {
  const fy = room.fy;
  const F = {
    room, fy, rng, th,
    bz(v) { return room.doorSide === 'S' ? room.z0 + v : room.z1 - v; },
    B(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { bt.box(key, w, h, d, x, fy + y, z, rx, ry, rz); },
    S(key, w, h, d, x, z, mat = 'wood', yOff = 0) {
      bt.box(key, w, h, d, x, fy + yOff + h / 2, z);
      const c = m.addBox(x - w / 2, fy + yOff, z - d / 2, x + w / 2, fy + yOff + h, z + d / 2, mat); c.noRapier = true; stats.cols++;
    },
    cyl(key, rt, rb, h, seg, x, y, z, rx = 0) { bt.cyl(key, rt, rb, h, seg, x, fy + y, z, rx); },
    rug(x, z, w, d, key = 'rug') { bt.box(key, w, 0.02, d, x, fy + 0.028, z); },
    plant(x, z, s = 1) {
      bt.cyl('pot', 0.2 * s, 0.14 * s, 0.34 * s, 8, x, fy + 0.17 * s, z);
      bt.box('plant', 0.42 * s, 0.55 * s, 0.42 * s, x, fy + 0.62 * s, z);
    },
    chair(x, z, ry = 0, key = 'dark') {
      bt.box(key, 0.46, 0.06, 0.46, x, fy + 0.46, z, 0, ry, 0);
      const ox = Math.sin(ry), oz = Math.cos(ry);
      bt.box(key, 0.46, 0.52, 0.06, x + ox * 0.2, fy + 0.74, z + oz * 0.2, 0, ry, 0);
      bt.box('metal', 0.06, 0.44, 0.06, x, fy + 0.22, z, 0, ry, 0);
    },
    seat(x, z, ry = 0, key = 'fabR') {
      bt.box(key, 0.52, 0.1, 0.5, x, fy + 0.44, z);
      bt.box(key, 0.52, 0.55, 0.1, x + Math.sin(ry) * 0.24, fy + 0.72, z + Math.cos(ry) * 0.24, 0, ry, 0);
      bt.box('dark', 0.2, 0.4, 0.2, x, fy + 0.2, z);
    },
    sofa(x, z, alongX, len = 1.8, key = 'fabB') {
      if (alongX) {
        bt.box(key, len, 0.38, 0.8, x, fy + 0.19, z); bt.box(key, len, 0.5, 0.2, x, fy + 0.6, z - 0.3);
        bt.box(key, 0.2, 0.52, 0.8, x - len / 2 + 0.1, fy + 0.45, z); bt.box(key, 0.2, 0.52, 0.8, x + len / 2 - 0.1, fy + 0.45, z);
        const c = m.addBox(x - len / 2, fy, z - 0.4, x + len / 2, fy + 0.6, z + 0.4, 'wood'); c.noRapier = true; stats.cols++;
      } else {
        bt.box(key, 0.8, 0.38, len, x, fy + 0.19, z); bt.box(key, 0.2, 0.5, len, x - 0.3, fy + 0.6, z);
        bt.box(key, 0.8, 0.52, 0.2, x, fy + 0.45, z - len / 2 + 0.1); bt.box(key, 0.8, 0.52, 0.2, x, fy + 0.45, z + len / 2 - 0.1);
        const c = m.addBox(x - 0.4, fy, z - len / 2, x + 0.4, fy + 0.6, z + len / 2, 'wood'); c.noRapier = true; stats.cols++;
      }
    },
    loot(kind, x, z, yaw = 0) {
      const id = `t39_${towerIdx}_${floorIdx}_${stats.loot}`;
      m.lootSpots.push({ id, kind, x, z, y: fy, yaw });
      const H = LCT_H[kind] || 0.8, hx = LCT_HX[kind] || 0.34, hz = LCT_HZ[kind] || 0.28;
      const c = m.addBox(x - hx, fy, z - hz, x + hx, fy + H, z + hz, 'metal'); c.noRapier = true; stats.cols++;
      stats.loot++;
    },
    npc(name, x, z, yaw = 0) {
      m.npcSpots.push({ x, z, yaw, kind: 'stand', y: fy + 0.02, roleName: name });
      stats.npc++;
    },
  };
  return F;
}

/* 各模板常驻 NPC 身份 */
const NPC_ROLE = {
  hotel: ['酒店保洁', '房客'], suite: ['VIP 房客'], office: ['公司职员', '程序员'], meeting: ['部门经理'],
  server: ['机房运维'], gym: ['健身教练'], vault: ['押运保安'], teller: ['银行柜员'], arcade: ['网管', '玩家'],
  cinema: ['影院检票员'], vipcinema: ['VIP 接待'], storage: ['仓管'], lounge: ['调酒师', '服务员'],
  clinic: ['值班医生'], kitchen: ['茶水间阿姨'],
};

/* ═══════════════════════ 单栋塔楼构建 ═══════════════════════ */
function buildHero(m, bld, stats, towerIdx) {
  const th = THEMES[bld.name];
  if (!th) return;
  const { x0, z0, x1, z1, h, H1 } = bld;
  const w = x1 - x0, d = z1 - z0, upH = h - H1;
  const colsX = clamp(Math.max(3, Math.round(w / 2.6)), 2, 8);
  const colsZ = clamp(Math.max(3, Math.round(d / 2.6)), 2, 8);
  const rows = clamp(Math.max(1, Math.round(upH / 3.1)), 1, 12);
  const fh = upH / rows;
  const FY = (r) => H1 + (r + 0.3) * fh - 0.42;
  const ceilU = (r) => (r < rows - 1 ? FY(r + 1) - 0.20 : h - 0.12);

  const WALL_T = 0.30, SLAB_T = 0.20, IT = 0.16, DOOR_H = 2.12;
  const ix0 = x0 + WALL_T, ix1 = x1 - WALL_T, iz0 = z0 + WALL_T, iz1 = z1 - WALL_T;
  const iw = ix1 - ix0, id = iz1 - iz0;

  /* 楼层级：梯段参数（第 r 段 = 从 r-1 层到 r 层） */
  const flights = [];
  for (let r = 0; r < rows; r++) {
    const fyTop = FY(r), fyBot = r === 0 ? 0.15 : FY(r - 1);
    const dy = fyTop - fyBot;
    const n = Math.max(6, Math.ceil(dy / 0.33));
    flights.push({ r, fyBot, fyTop, n, rise: dy / n, run: n * 0.31, esc: r === 0 && !!th.escalator });
  }
  const maxRun = Math.max(...flights.map((f) => f.run));
  const STAIR_U = 3.0, CORE_U = 4.4;
  const LS = 0.55 + maxRun + 1.05;
  const vE0 = LS + 0.08, vE1 = vE0 + 2.4;

  /* 四个角选冲突最少的一个放核心筒（楼梯 + 电梯 + 大堂走廊） */
  let sx = 1, sz = 1, best = Infinity;
  for (const csx of [1, -1]) for (const csz of [1, -1]) {
    const fx = (u) => (csx > 0 ? ix0 + u : ix1 - u), fz = (v) => (csz > 0 ? iz0 + v : iz1 - v);
    const xa = Math.min(fx(0), fx(CORE_U)), xb = Math.max(fx(0), fx(CORE_U));
    const za = Math.min(fz(0), fz(vE1)), zb = Math.max(fz(0), fz(vE1));
    let cnt = 0;
    for (const c of m.colliders) {
      if (c.minY > 3.4 || c.maxY < 0.2) continue;
      if (c.maxX <= xa + 0.05 || c.minX >= xb - 0.05 || c.maxZ <= za + 0.05 || c.minZ >= zb - 0.05) continue;
      cnt++;
    }
    if (cnt < best) { best = cnt; sx = csx; sz = csz; }
  }
  const fx = (u) => (sx > 0 ? ix0 + u : ix1 - u), fz = (v) => (sz > 0 ? iz0 + v : iz1 - v);
  const R = (u0, u1, v0, v1) => {
    const xa = fx(u0), xb = fx(u1), za = fz(v0), zb = fz(v1);
    return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb) };
  };
  /* 清除核心筒首层范围内的既有碰撞（原有柜台/装饰门等），避免堵住楼梯与电梯门 */
  {
    const core = R(-0.02, CORE_U + 0.05, -0.02, vE1 + 0.08);
    const before = m.colliders.length;
    m.colliders = m.colliders.filter((c) => {
      if (c.destr) return true;
      if (c.minY > 3.4 || c.maxY < 0.2) return true;
      if (c.maxX <= core.x0 + 0.02 || c.minX >= core.x1 - 0.02 || c.maxZ <= core.z0 + 0.02 || c.minZ >= core.z1 - 0.02) return true;
      return false;
    });
    stats.purged += before - m.colliders.length;
  }

  /* 拆除旧上层壳（整块假立面 + 整块碰撞盒） */
  if (bld.upperMesh) { m.group.remove(bld.upperMesh); if (bld.upperMesh.geometry) bld.upperMesh.geometry.dispose(); bld.upperMesh = null; }
  if (bld.upperBox) { const i = m.colliders.indexOf(bld.upperBox); if (i >= 0) m.colliders.splice(i, 1); bld.upperBox = null; }
  if (bld.ceilMesh) { m.group.remove(bld.ceilMesh); if (bld.ceilMesh.geometry) bld.ceilMesh.geometry.dispose(); bld.ceilMesh = null; }

  m.towerCores = m.towerCores || [];
  m.towerRooms = m.towerRooms || [];
  const bt = new Batch();
  const tg = new THREE.Group(); tg.name = 'tower39_' + towerIdx; m.group.add(tg);
  const outKey = 'out_' + th.tint.toString(16);
  const wallInKey = 'wallIn';
  const glassTint = th.glassTint || 0xbfe4ff;

  const addCol = (minX, minY, minZ, maxX, maxY, maxZ, mat = 'concrete', noRap = true) => {
    const c = m.addBox(minX, minY, minZ, maxX, maxY, maxZ, mat);
    if (noRap) c.noRapier = true;
    stats.cols++;
    return c;
  };

  /* ───────── 墙体辅助（局部 u/v 坐标）：wallV=沿 v 固定 u；wallU=沿 u 固定 v ───────── */
  const wallV = (u, v0, v1, gaps, y0, y1, key = wallInKey, thick = IT) => {
    const gs = (gaps || []).slice().sort((a, b) => a[0] - b[0]);
    const segs = []; let cur = v0;
    for (const [g0, g1] of gs) {
      const a = Math.max(g0, v0), b = Math.min(g1, v1);
      if (a > cur + 0.01) segs.push([cur, a]);
      if (b > a && y0 + DOOR_H < y1 - 0.06) {
        const rr = R(u - thick / 2, u + thick / 2, a, b);
        bt.box(key, rr.x1 - rr.x0, y1 - (y0 + DOOR_H), rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, (y0 + DOOR_H + y1) / 2, (rr.z0 + rr.z1) / 2);
        addCol(rr.x0, y0 + DOOR_H, rr.z0, rr.x1, y1, rr.z1);
      }
      cur = Math.max(cur, b);
    }
    if (v1 > cur + 0.01) segs.push([cur, v1]);
    for (const [a, b] of segs) {
      const rr = R(u - thick / 2, u + thick / 2, a, b);
      bt.box(key, rr.x1 - rr.x0, y1 - y0, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, (y0 + y1) / 2, (rr.z0 + rr.z1) / 2);
      addCol(rr.x0, Math.max(y0, 0.05), rr.z0, rr.x1, y1, rr.z1);
    }
  };
  const wallU = (v, u0, u1, gaps, y0, y1, key = wallInKey, thick = IT) => {
    const gs = (gaps || []).slice().sort((a, b) => a[0] - b[0]);
    const segs = []; let cur = u0;
    for (const [g0, g1] of gs) {
      const a = Math.max(g0, u0), b = Math.min(g1, u1);
      if (a > cur + 0.01) segs.push([cur, a]);
      if (b > a && y0 + DOOR_H < y1 - 0.06) {
        const rr = R(a, b, v - thick / 2, v + thick / 2);
        bt.box(key, rr.x1 - rr.x0, y1 - (y0 + DOOR_H), rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, (y0 + DOOR_H + y1) / 2, (rr.z0 + rr.z1) / 2);
        addCol(rr.x0, y0 + DOOR_H, rr.z0, rr.x1, y1, rr.z1);
      }
      cur = Math.max(cur, b);
    }
    if (u1 > cur + 0.01) segs.push([cur, u1]);
    for (const [a, b] of segs) {
      const rr = R(a, b, v - thick / 2, v + thick / 2);
      bt.box(key, rr.x1 - rr.x0, y1 - y0, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, (y0 + y1) / 2, (rr.z0 + rr.z1) / 2);
      addCol(rr.x0, Math.max(y0, 0.05), rr.z0, rr.x1, y1, rr.z1);
    }
  };

  /* ═════════ ① 地面层改造：重做天花板（留楼梯井洞口）+ 楼梯间/电梯井首层围墙 ═════════ */
  const gCeilY = H1 - 0.02;
  const hole0End = 0.55 + flights[0].run;
  for (const [u0, u1, v0, v1] of [[STAIR_U, iw, 0, id], [0, STAIR_U, 0, 0.55], [0, STAIR_U, hole0End, id]]) {
    if (u1 - u0 < 0.03 || v1 - v0 < 0.03) continue;
    const rr = R(u0, u1, v0, v1);
    bt.box('ceil', rr.x1 - rr.x0, 0.03, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, gCeilY, (rr.z0 + rr.z1) / 2);
  }
  wallV(STAIR_U, 0, LS, [[0.03, 1.08], [LS - 1.08, LS - 0.06]], 0.15, FY(0));
  wallV(STAIR_U, vE1, id, [], 0.15, FY(0));
  wallU(vE0, 0, 2.4, [], 0.15, FY(0));
  wallU(vE1, 0, 2.4, [], 0.15, FY(0));
  wallV(2.4, vE0, vE1, [[vE0 + 0.62, vE0 + 1.78]], 0.15, FY(0));

  /* ═════════ ② 逐层：楼板 / 幕墙真窗 / 房间 / 楼梯 / 电梯门 / 灯 ═════════ */
  const vMid = id / 2, vCorN = vMid - 1.0, vCorS = vMid + 1.0;
  const uMid = (CORE_U + iw) / 2;
  const uA1 = uMid - 1.25, uA2 = uMid + 1.35, uB1 = uMid - 1.25, uB2 = uMid + 1.35;
  const ez = vE0 + 1.2;

  /* 电梯停靠点：1F 大堂 + 每层 */
  const yawTo = (px2, pz2, tx, tz) => Math.atan2(tx - px2, tz - pz2);
  const stops = [];
  const spotU = 3.3;
  stops.push({ label: '1F 大堂', fy: 0.15, y: 0.15, x: fx(spotU), z: fz(ez), yaw: yawTo(fx(spotU), fz(ez), fx(1.2), fz(ez)) });
  for (let r = 0; r < rows; r++) {
    stops.push({
      label: `${r + 2}F ${th.floors[Math.min(r, th.floors.length - 1)]}`, fy: FY(r), y: FY(r),
      x: fx(spotU + 0.15), z: fz(ez), yaw: yawTo(fx(spotU + 0.15), fz(ez), fx(iw - 1.5), fz(vMid)),
    });
  }
  stats.floors += rows; stats.towers++;

  for (let r = 0; r < rows; r++) {
    const fy = FY(r), cu = ceilU(r), fl = flights[r];
    const holeEnd = 0.55 + fl.run;
    /* —— 楼板（留洞 A/B/C 三块）+ 下层天花板 —— */
    for (const [u0, u1, v0, v1] of [[STAIR_U, iw, 0, id], [0, STAIR_U, 0, 0.55], [0, STAIR_U, holeEnd, id]]) {
      if (u1 - u0 < 0.03 || v1 - v0 < 0.03) continue;
      const rr = R(u0, u1, v0, v1);
      bt.box('slab', rr.x1 - rr.x0, SLAB_T, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, fy - SLAB_T / 2, (rr.z0 + rr.z1) / 2);
      addCol(rr.x0, fy - SLAB_T, rr.z0, rr.x1, fy, rr.z1, 'concrete', false);
      bt.box('ceil', rr.x1 - rr.x0, 0.025, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, fy - SLAB_T - 0.013, (rr.z0 + rr.z1) / 2);
    }
    if (r === rows - 1) {
      const rr = R(0, iw, 0, id);
      bt.box('ceil', rr.x1 - rr.x0, 0.03, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, h - 0.135, (rr.z0 + rr.z1) / 2);
    }

    /* —— 幕墙：四面 每格 窗台带 / 窗楣带 / 窗间墙墩 + 可碎玻璃 —— */
    const yW0 = fy + 0.42, yW1 = yW0 + 0.54 * fh;
    const yLow = r === 0 ? H1 - 0.06 : fy - SLAB_T - 0.02;
    const yHi = r < rows - 1 ? FY(r + 1) : h;
    for (const face of ['N', 'S', 'W', 'E']) {
      const alongX = face === 'N' || face === 'S';
      const cols = alongX ? colsX : colsZ;
      const span = alongX ? w : d;
      const cw = span / cols, ww = 0.6 * cw;
      const base = alongX ? x0 : z0;
      const p0 = alongX ? (face === 'N' ? z0 : z1 - WALL_T) : (face === 'W' ? x0 : x1 - WALL_T);
      const p1 = p0 + WALL_T, pc = (p0 + p1) / 2;
      const bandR = alongX ? { x0, x1, z0: p0, z1: p1 } : { x0: p0, x1: p1, z0, z1 };
      // 窗台带 + 窗楣带
      for (const [ya, yb] of [[yLow, yW0], [yW1, yHi]]) {
        if (yb - ya < 0.02) continue;
        bt.box(outKey, bandR.x1 - bandR.x0, yb - ya, bandR.z1 - bandR.z0, (bandR.x0 + bandR.x1) / 2, (ya + yb) / 2, (bandR.z0 + bandR.z1) / 2);
        addCol(bandR.x0, ya, bandR.z0, bandR.x1, yb, bandR.z1);
      }
      // 窗间墙墩
      for (let c = 0; c <= cols; c++) {
        const s = c === 0 ? 0 : (c - 1) * cw + (cw + ww) / 2;
        const e = c === cols ? span : c * cw + (cw - ww) / 2;
        if (e - s < 0.02) continue;
        const pierR = alongX ? { x0: base + s, x1: base + e, z0: p0, z1: p1 } : { x0: p0, x1: p1, z0: base + s, z1: base + e };
        bt.box(outKey, pierR.x1 - pierR.x0, yW1 - yW0, pierR.z1 - pierR.z0, (pierR.x0 + pierR.x1) / 2, (yW0 + yW1) / 2, (pierR.z0 + pierR.z1) / 2);
        addCol(pierR.x0, yW0, pierR.z0, pierR.x1, yW1, pierR.z1);
      }
      // 玻璃 + 窗格
      for (let c = 0; c < cols; c++) {
        const wc = base + (c + 0.5) * cw;
        const gx = alongX ? wc : pc, gz = alongX ? pc : wc;
        const sx2 = alongX ? ww : 0.035, sz2 = alongX ? 0.035 : ww;
        m._winPanes.push({ x: gx, y: (yW0 + yW1) / 2, z: gz, sx: sx2, sy: yW1 - yW0, sz: sz2, c: glassTint });
        const instIdx = m._winPanes.length - 1;
        const bx0 = alongX ? wc - ww / 2 : pc - 0.07, bx1 = alongX ? wc + ww / 2 : pc + 0.07;
        const bz0 = alongX ? pc - 0.07 : wc - ww / 2, bz1 = alongX ? pc + 0.07 : wc + ww / 2;
        const box = m.addBox(bx0, yW0, bz0, bx1, yW1, bz1, 'glass'); stats.cols++;
        const piece = m._regDestruct({ mat: 'glass', hp: 6, box, mesh: null, bld: null, kind: 'glass', instIdx });
        m.windowOpenings.push({
          alongX, a: base + c * cw + (cw - ww) / 2, b: base + c * cw + (cw + ww) / 2, c: wc, p: pc,
          y0: yW0, y1: yW1, piece, bld, rough: false,
        });
        stats.panes++;
      }
    }

    /* —— 室内隔墙（每层 4 间功能房 + 走廊 + 大堂走廊 + 电梯井） —— */
    wallV(STAIR_U, 0, LS, [[0.03, 1.08], [LS - 1.08, LS - 0.06]], fy, cu);
    wallV(STAIR_U, vE1, id, [], fy, cu);
    wallU(vE0, 0, 2.4, [], fy, cu);
    wallU(vE1, 0, 2.4, [], fy, cu);
    wallV(2.4, vE0, vE1, [[vE0 + 0.62, vE0 + 1.78]], fy, cu);
    wallV(CORE_U, 0, vCorN, [], fy, cu);
    wallV(CORE_U, vCorS, id, [], fy, cu);
    wallU(vCorN, CORE_U, iw, [[uA1 - 0.55, uA1 + 0.55], [uA2 - 0.55, uA2 + 0.55]], fy, cu);
    wallU(vCorS, CORE_U, iw, [[uB1 - 0.55, uB1 + 0.55], [uB2 - 0.55, uB2 + 0.55]], fy, cu);
    wallV(uMid, 0, vCorN, [], fy, cu);
    wallV(uMid, vCorS, id, [], fy, cu);

    /* —— 公共区地面面层 + 灯板 —— */
    for (const [u0, u1, v0, v1, mk] of [
      [CORE_U, iw, vCorN, vCorS, 'floorTile'],
      [STAIR_U, CORE_U, 0, id, 'floorTile'],
      [2.4, STAIR_U, vE0, vE1, 'floorTile'],
      [0, STAIR_U, 0, 0.55, 'floorGrey'],
      [0, STAIR_U, holeEnd, LS, 'floorGrey'],
    ]) {
      const rr = R(u0, u1, v0, v1);
      bt.box(mk, rr.x1 - rr.x0, 0.02, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, fy + 0.01, (rr.z0 + rr.z1) / 2);
    }
    // 走廊灯板（沿 u）
    for (let u = CORE_U + 1.6; u < iw - 0.8; u += 2.8) {
      const rr = R(u - 0.5, u + 0.5, vMid - 0.25, vMid + 0.25);
      bt.box('lightPanel', rr.x1 - rr.x0, 0.05, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, cu - 0.035, (rr.z0 + rr.z1) / 2);
    }
    // 大堂走廊灯板（沿 v）
    for (let v = 1.2; v < id - 0.6; v += 3.4) {
      const rr = R(3.12, 3.28, v - 0.35, v + 0.35);
      bt.box('lightPanel', rr.x1 - rr.x0, 0.05, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, cu - 0.035, (rr.z0 + rr.z1) / 2, 0, 0, 0);
    }
    // 楼梯间灯
    for (const v of [0.3, LS - 0.55]) {
      const rr = R(1.0, 2.0, v - 0.2, v + 0.2);
      bt.box('lightPanel', rr.x1 - rr.x0, 0.05, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, cu - 0.035, (rr.z0 + rr.z1) / 2);
    }
    // 电梯门框 + 指示灯 + 呼叫按钮 + 停靠点地贴
    {
      const lx = (v) => R(2.40, 2.50, v, v); // 门框位置
      for (const gv of [vE0 + 0.62, vE0 + 1.78]) {
        const rr = R(2.36, 2.48, gv - 0.05, gv + 0.05);
        bt.box('steel', rr.x1 - rr.x0, 2.2, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, fy + 1.1, (rr.z0 + rr.z1) / 2);
      }
      const ind = R(2.42, 2.5, ez - 0.22, ez + 0.22);
      bt.box('scrCyan', ind.x1 - ind.x0, 0.14, ind.z1 - ind.z0, (ind.x0 + ind.x1) / 2, fy + 2.32, (ind.z0 + ind.z1) / 2);
      const pad = R(3.0, 3.55, ez - 0.28, ez + 0.28);
      bt.box('amber', pad.x1 - pad.x0, 0.012, pad.z1 - pad.z0, (pad.x0 + pad.x1) / 2, fy + 0.03, (pad.z0 + pad.z1) / 2);
    }

    /* —— 4 间功能房：地面 / 灯 / 家具 / 搜刮 / NPC —— */
    const plan = th.plan(r, rows);
    const defs = [
      { u0: CORE_U, u1: uMid, v0: 0, v1: vCorN, doorAt: vCorN, doorU: uA1, tpl: plan[0] },
      { u0: uMid, u1: iw, v0: 0, v1: vCorN, doorAt: vCorN, doorU: uA2, tpl: plan[1] },
      { u0: CORE_U, u1: uMid, v0: vCorS, v1: id, doorAt: vCorS, doorU: uB1, tpl: plan[2] },
      { u0: uMid, u1: iw, v0: vCorS, v1: id, doorAt: vCorS, doorU: uB2, tpl: plan[3] },
    ];
    const rngFloor = mkRng((_h(bld.name) ^ ((r + 1) * 7919)) >>> 0);
    for (const rd of defs) {
      const rr = R(rd.u0, rd.u1, rd.v0, rd.v1);
      const dwx = fx(rd.doorU), dwz = fz(rd.doorAt);
      const room = {
        x0: rr.x0, x1: rr.x1, z0: rr.z0, z1: rr.z1, fy, cu,
        cxm: (rr.x0 + rr.x1) / 2, czm: (rr.z0 + rr.z1) / 2, W: rr.x1 - rr.x0, D: rr.z1 - rr.z0,
        doorX: dwx, doorZ: dwz, doorSide: dwz > (rr.z0 + rr.z1) / 2 ? 'S' : 'N',
      };
      const pal = PAL[rd.tpl] || PAL.office;
      bt.box(pal.floor, rr.x1 - rr.x0, 0.02, rr.z1 - rr.z0, room.cxm, fy + 0.01, room.czm);
      bt.box('lightPanel', 1.0, 0.05, 0.5, room.cxm - 0.9, cu - 0.035, room.czm);
      bt.box('lightPanel', 1.0, 0.05, 0.5, room.cxm + 0.9, cu - 0.035, room.czm);
      const F = mkF(m, bt, stats, bld, R, rngFloor, room, r, towerIdx, th);
      (TPL[rd.tpl] || TPL.office)(F, rngFloor);
      stats.rooms++;
      m.towerRooms.push({ tower: bld.name, r, tpl: rd.tpl, x0: room.x0, x1: room.x1, z0: room.z0, z1: room.z1, cx: room.cxm, cz: room.czm, fy, doorSide: room.doorSide, doorX: room.doorX, doorZ: room.doorZ });
      // 房间 NPC
      if (rngFloor() < 0.45) {
        const roles = NPC_ROLE[rd.tpl] || ['公司职员'];
        const role = roles[Math.floor(rngFloor() * roles.length) % roles.length];
        const nx = room.cxm + (rngFloor() - 0.5) * Math.max(0.5, room.W - 2.6);
        const nz = room.czm + (rngFloor() - 0.5) * Math.max(0.5, room.D - 2.6);
        F.npc(role, nx, nz, rngFloor() * 6.28);
      }
      // 门口地垫
      const dx0 = Math.min(dwx - 0.6, dwx + 0.6);
      bt.box('dark', 1.1, 0.012, 0.5, dwx, fy + 0.03, dwz + (room.doorSide === 'S' ? 0.6 : -0.6));
    }

    /* —— 灯光登记（InteriorLights 接 towerLights） —— */
    const rrAll = R(0, iw, 0, id);
    const lampA = R(uMid - 1.0, uMid + 1.0, vCorN * 0.5, vCorN * 0.5);
    m.towerLights.push({
      __tower: true, collapsed: false, x0: ix0, x1: ix1, z0: iz0, z1: iz1, fy, H1: cu + 0.3,
      interior: {
        lightColor: th.lightColor || 0xffe9c4, lampStyle: 'panel',
        lamps: [[fx(1.5), cu - 0.45, fz(vMid)], [fx(6.5), cu - 0.45, fz(vMid)], [fx(iw - 2.0), cu - 0.45, fz(vMid)]],
      },
    });
    m.towerFloors.push({
      tower: bld.name, r, fy, y1: cu, x0: ix0, x1: ix1, z0: iz0, z1: iz1,
      x2: 0, stairs: false,
      sx0: Math.min(fx(0), fx(STAIR_U)), sx1: Math.max(fx(0), fx(STAIR_U)),
      sz0: Math.min(fz(0), fz(LS)), sz1: Math.max(fz(0), fz(LS)),
    });
  }

  /* ═════════ ③ 竖直交通：每段梯段（第 r 段：r-1 层 → r 层，r=0 即 1F → 2F） ═════════ */
  for (let r = 0; r < rows; r++) {
    const f = flights[r];
    const n = f.n, rise = f.rise, run = f.run, isEsc = !!f.esc;
    const uA = isEsc ? 0.45 : 0.06, uB = isEsc ? 2.55 : 2.94;
    const vBot = 0.55 + run, vTop = 0.55;
    for (let k = 0; k < n; k++) {
      const vb = vBot - (k + 1) * 0.31, ve = vb + 0.31;
      const top = f.fyBot + (k + 1) * rise;
      const rr = R(uA, uB, vb, ve);
      if (!isEsc) {
        bt.box('stair', rr.x1 - rr.x0, 0.15, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, top - 0.075, (rr.z0 + rr.z1) / 2);
        const rv = R(uA, uB, vb, vb + 0.04);
        bt.box('stair', rv.x1 - rv.x0, f.rise + 0.12, rv.z1 - rv.z0, (rv.x0 + rv.x1) / 2, top - f.rise / 2 - 0.06, (rv.z0 + rv.z1) / 2);
      } else {
        bt.box('metal', rr.x1 - rr.x0, 0.075, rr.z1 - rr.z0, (rr.x0 + rr.x1) / 2, top - 0.038, (rr.z0 + rr.z1) / 2);
      }
      const re = isEsc ? R(uA, uB, vb + 0.01, vb + 0.06) : R(uA + 0.06, uB - 0.06, vb + 0.02, vb + 0.08);
      bt.box('stepEdge', re.x1 - re.x0, 0.025, re.z1 - re.z0, (re.x0 + re.x1) / 2, top + 0.012, (re.z0 + re.z1) / 2);
      addCol(rr.x0, top - 0.15, rr.z0, rr.x1, top, rr.z1);
      stats.steps++;
    }
    // 隐形斜坡（Rapier / 物理）
    addRampCol(m, fx((uA + uB) / 2), f.fyBot + 0.02, fz(vBot), fx((uA + uB) / 2), f.fyTop + 0.02, fz(vTop), (uB - uA) - 0.25);
    stats.stairs++;
    if (!isEsc) {
      const zr = R(0, STAIR_U, 0.45, LS);
      m.stairZones.push({ x0: zr.x0, x1: zr.x1, z0: zr.z0, z1: zr.z1, y0: f.fyBot - 0.4, y1: f.fyTop + 0.4 });
    } else {
      // 扶梯：玻璃栏板 + 橡胶扶手 + 梳齿板 + 传送带数据
      const dyT = f.fyTop - f.fyBot;
      const Lz = Math.hypot(run, dyT);
      const zMidLocal = 0.55 + run / 2;
      const topTowardPlusZ = fz(0.55) > fz(0.55 + run);
      const rx = (topTowardPlusZ ? -1 : 1) * Math.atan2(dyT, run);
      const midY = (f.fyBot + f.fyTop) / 2;
      for (const uu of [0.44, 2.56]) {
        const pr = R(uu - 0.035, uu + 0.035, zMidLocal - Lz / 2, zMidLocal + Lz / 2);
        bt.box('cabGlass', pr.x1 - pr.x0, 0.92, pr.z1 - pr.z0, (pr.x0 + pr.x1) / 2, midY + 0.58, (pr.z0 + pr.z1) / 2, rx);
        bt.box('steel', Math.max(0.09, 0.1), 0.09, pr.z1 - pr.z0, (pr.x0 + pr.x1) / 2, midY + 1.1, (pr.z0 + pr.z1) / 2, rx);
      }
      const cp0 = R(0.45, 2.55, vBot - 0.32, vBot);
      bt.box('metal', cp0.x1 - cp0.x0, 0.08, cp0.z1 - cp0.z0, (cp0.x0 + cp0.x1) / 2, f.fyBot + 0.05, (cp0.z0 + cp0.z1) / 2);
      const cp1 = R(0.45, 2.55, 0.55, 0.87);
      bt.box('metal', cp1.x1 - cp1.x0, 0.08, cp1.z1 - cp1.z0, (cp1.x0 + cp1.x1) / 2, f.fyTop + 0.05, (cp1.z0 + cp1.z1) / 2);
      const zone = R(0.4, 2.6, 0.55, 0.55 + run);
      m.escalators.push({
        tower: bld.name, x0: zone.x0, x1: zone.x1, z0: zone.z0, z1: zone.z1,
        y0: f.fyBot, y1: f.fyTop, dirZ: sz > 0 ? -1 : 1, dirX: 0, speed: 1.45,
      });
      stats.escalators++;
      const zr = R(0, STAIR_U, 0.4, LS);
      m.stairZones.push({ x0: zr.x0, x1: zr.x1, z0: zr.z0, z1: zr.z1, y0: 0.15, y1: f.fyTop + 0.3 });
    }
  }

  /* ═════════ ④ 电梯（轿厢动态网格 + 停靠数据） ═════════ */
  {
    const cab = new THREE.Group(); cab.name = 'liftCab_' + towerIdx;
    const cm = t39Mat('steel'), cgM = t39Mat('cabGlass'), cl = t39Mat('lightPanel');
    const cb = (mat, w, h, d, x, y, z) => { const msh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); msh.position.set(x, y, z); cab.add(msh); return msh; };
    cb(cm, 1.96, 0.08, 1.96, 0, -0.04, 0);
    cb(cm, 1.96, 0.08, 1.96, 0, 2.34, 0);
    cb(cgM, 0.05, 2.3, 1.9, -0.95, 1.15, 0);
    cb(cgM, 1.9, 2.3, 0.05, 0, 1.15, -0.95);
    cb(cgM, 1.9, 2.3, 0.05, 0, 1.15, 0.95);
    for (const p of [[-0.94, -0.94], [-0.94, 0.94], [0.94, -0.55], [0.94, 0.55]]) cb(cm, 0.08, 2.36, 0.08, p[0], 1.18, p[1]);
    cb(cm, 0.08, 2.36, 0.16, 0.94, 1.18, -0.9); cb(cm, 0.08, 2.36, 0.16, 0.94, 1.18, 0.9);
    cb(cl, 0.7, 0.04, 0.7, -0.2, 2.29, 0);
    cb(t39Mat('scrCyan'), 0.3, 0.08, 0.02, -0.94, 1.7, -0.5);
    cab.rotation.y = sx > 0 ? 0 : Math.PI;
    cab.position.set(fx(1.2), stops[0].fy + 0.02, fz(ez));
    m.group.add(cab);
    m.towerCores.push({ name: bld.name, sx, sz, LS, ix0, ix1, iz0, iz1, vMid, vCorN, vCorS, uMid, rows, fh, h, H1, vE0, vE1, ez });
    m.towerLifts.push({
      id: 'lift_' + towerIdx, name: th.liftName || '客梯', tower: bld.name, stops, cab,
      cabX: fx(1.2), cabZ: fz(ez), targetY: stops[0].fy + 0.02, speed: 2.6,
    });
    stats.lifts++;
  }

  /* ═════════ ⑤ 合批出网格 ═════════ */
  stats.meshes += bt.flush(tg, 't39_' + towerIdx);
  stats.towerInfo.push({
    name: bld.name, w: +w.toFixed(1), d: +d.toFixed(1), h, rows, fh: +fh.toFixed(2), colsX, colsZ,
    panesPerHero: rows * (2 * (colsX + colsZ)), corner: [sx, sz], conflictsPurged: best,
    escalator: !!th.escalator, stops: stops.length,
  });
}

/* ═══════════════════════ 入口 ═══════════════════════ */
export function buildTowerFloors(m) {
  const stats = {
    towers: 0, floors: 0, rooms: 0, panes: 0, cols: 0, stairs: 0, escalators: 0, lifts: 0,
    loot: 0, npc: 0, steps: 0, meshes: 0, purged: 0, towerInfo: [],
  };
  m.towerFloors = []; m.towerLights = []; m.towerLifts = []; m.escalators = []; m.towerRooms = []; m.towerCores = [];
  m.rampCols = m.rampCols || []; m.stairZones = m.stairZones || [];
  const heroes = (m.buildings || []).filter((b) => b && b.upperMesh && !b.rough && THEMES[b.name]);
  let idx = 0;
  for (const bld of heroes) {
    try { buildHero(m, bld, stats, idx++); }
    catch (e) { console.warn('[towers39]', bld.name, e); }
  }
  m.towerStats = stats;
  console.log('[towers39]', JSON.stringify({
    towers: stats.towers, floors: stats.floors, rooms: stats.rooms, panes: stats.panes,
    cols: stats.cols, stairs: stats.stairs, lifts: stats.lifts, escalators: stats.escalators,
    loot: stats.loot, npc: stats.npc, meshes: stats.meshes, purged: stats.purged,
  }));
  return stats;
}
