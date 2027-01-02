// ══════════════════════════════════════════════════════════════════════════════
// CS3D v4.72 · roadpro.js —— 新地图道路细节系统（RoadPro）
//   三张战区地图道路做全（全部走 ecTex / ecMat 统一缓存 + InstancedMesh / 合批，draw call 极少）：
//   ⚓ 星港 harbor（雨夜港区沥青路）：R1 北港大道 / R2 东堆场路 / R3 东港路 / R4 港区西路 / R5 港区南连接路 / W1 西港联络路
//         —— 湿沥青（轮迹磨损带 + 裂缝 + 水膜高光）· 路缘石（黄黑警示段）· 黄色虚线中线 · 白色边线 ·
//            斑马线 · 导向箭头 · 路面文字「堆场通道 / 慢行 SLOW / 港区」· 井盖 · 排水篦子 · 修补补丁 · 裂缝 ·
//            轮胎印 · 油渍 · 积水洼 · 减速带 · 高杆路灯（暖钠灯）· 防撞护栏 · 防撞柱 · 路名牌 · 入口龙门架「星港 · 北港大道」
//   🚀 星河·航天基地 space（戈壁混凝土路）：A 东干线 / B 西干线 / C 中部横路 / D 南横路
//         —— 混凝土伸缩缝路面 + 风沙覆盖 · 路缘石 · 中线 / 边线 · 斑马线 · 箭头 ·「基地通道 / 限速 30 / 警戒区」·
//            井盖 · 排水 · 修补 · 轮胎印 · 沙尘贴花 · 红白警示柱 · 探照路灯（冷白 + 黄罩）· 路名牌 · 入口龙门架「星河航天基地 · 中部通道」
//   🌫 雾隐岛·忘川镇 foghold（湿石板路）：改写 bridge.js 的 9 条 belt 条带（map.roadBelts）——
//         —— 湿鹅卵石 / 青石板贴图面（高于旧条带 15mm）· 不规则路缘石 · 木灯柱 + 暖光灯笼（部分真点光）·
//            木指路牌（忘川镇 / 潮汐修道院 / 沉没档案馆 / 试炼竞技场 / 观星台 / 忘川北丘 / 沼泽栈道，带距离）·
//            石墩 · 木栅栏 · 水洼 · 青苔 / 落叶贴花 · 桥头木门楼「忘川镇」
//   道路线位：harbor / space 为显式线位（离线用 roadcheck.py 对 29k 碰撞盒 / 掩体 / 载具 / 地形做过净空校验）；
//   运行时再做一次「碰撞体净空裁剪」：被静态碰撞体占用的区段自动断开（不铺路面 / 不摆道具），绝不与建筑穿插。
//   道具碰撞：路灯柱 / 路牌柱 / 护栏 / 防撞柱 / 门楼柱 通过 map.addBox 注册静态碰撞（physics.init 时统一进 Rapier）。
//   map.roadRt = { stats, roads, signs, lights } —— MapManager.info(G).road 与无头测试读取
// ══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { ecTex, ecMat } from './engcore.js';

export const ROADPRO_VERSION = '4.72';

/* ═══════════════════════════ 工具 ═══════════════════════════ */
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* 合批平面（+Y 法线）—— 一个 Batch = 一个 draw call */
class Batch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.n = 0; }
  quad(cx, cz, y, w, d, rot = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const hw = w / 2, hd = d / 2, cs = Math.cos(rot), sn = Math.sin(rot), b = this.n;
    const V = (lx, lz, u, v) => { this.pos.push(cx + lx * cs + lz * sn, y, cz - lx * sn + lz * cs); this.nor.push(0, 1, 0); this.uv.push(u, v); };
    V(-hw, -hd, u0, v1); V(hw, -hd, u1, v1); V(hw, hd, u1, v0); V(-hw, hd, u0, v0);
    this.idx.push(b, b + 2, b + 1, b, b + 3, b + 2); this.n += 4;
  }
  mesh(mat, name, receive = true) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = name || 'rp'; m.receiveShadow = receive; m.castShadow = false; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
/* 合批网格（非平面几何体，如灯笼芯 / 招牌面） */
class GeoBatch {
  constructor(geo) { this.geo = geo; this.mats = []; this.list = []; }
  add(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) { this.list.push([x, y, z, ry, sx, sy, sz]); }
  build(mat, name) {
    if (!this.list.length) return null;
    const m = new THREE.InstancedMesh(this.geo, mat, this.list.length); const d = new THREE.Object3D();
    for (let i = 0; i < this.list.length; i++) { const a = this.list[i]; d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[3], 0); d.scale.set(a[4], a[5], a[6]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.instanceMatrix.needsUpdate = true; m.name = name || 'rp_inst'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
/* 实例化工具箱：单位几何体（底面在 y=0），add(x,y,z, sx,sy,sz, ry, colorHex) */
class Inst {
  constructor(geo, mat, name, cast = false, receive = false) { this.geo = geo; this.mat = mat; this.name = name; this.cast = cast; this.receive = receive; this.list = []; }
  add(x, y, z, sx, sy, sz, ry = 0, col = null) { this.list.push([x, y, z, sx, sy, sz, ry, col]); }
  build(parent) {
    if (!this.list.length) return null;
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.list.length); const d = new THREE.Object3D(), cc = new THREE.Color();
    let hasC = false;
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i]; d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[6], 0); d.scale.set(a[3], a[4], a[5]); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
      if (a[7] != null) { cc.setHex(a[7]); m.setColorAt(i, cc); hasC = true; }
    }
    m.instanceMatrix.needsUpdate = true; if (hasC && m.instanceColor) m.instanceColor.needsUpdate = true;
    m.name = this.name; m.castShadow = this.cast; m.receiveShadow = this.receive; m.frustumCulled = false; m.matrixAutoUpdate = false; m.updateMatrix();
    parent.add(m); return m;
  }
}
const GEO = {
  box: (() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; })(),
  boxC: new THREE.BoxGeometry(1, 1, 1),
  cyl: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 10); g.translate(0, 0.5, 0); return g; })(),
  cylT: (() => { const g = new THREE.CylinderGeometry(0.72, 1, 1, 8); g.translate(0, 0.5, 0); return g; })(),
  ball: new THREE.SphereGeometry(1, 10, 8),
  lantern: (() => { const g = new THREE.CylinderGeometry(0.2, 0.17, 0.34, 8); return g; })(),
};

/* ═══════════════════════════ 贴图（统一缓存） ═══════════════════════════ */
function texAsphalt(wet) {
  return ecTex(wet ? 'rp_asphalt_wet' : 'rp_asphalt', 512, 512, (c, w, h) => {
    const r = mulberry(wet ? 47211 : 47212);
    c.fillStyle = wet ? '#1d2127' : '#2a2e33'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, rad = 30 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, r() < 0.5 ? 'rgba(98,104,112,0.20)' : 'rgba(10,12,16,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    // 骨料
    for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * h, s = 0.8 + r() * 1.7; c.fillStyle = ['rgba(118,124,130,0.5)', 'rgba(58,62,68,0.6)', 'rgba(150,155,160,0.35)', 'rgba(30,34,40,0.6)'][(r() * 4) | 0]; c.fillRect(x, y, s, s); }
    // 轮迹磨损带（画布 y = 路面横向 v；两条行车道 v≈0.29 / 0.71）
    for (const yc of [0.29, 0.71]) {
      const g = c.createLinearGradient(0, (yc - 0.16) * h, 0, (yc + 0.16) * h);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, wet ? 'rgba(150,170,190,0.10)' : 'rgba(140,144,150,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, (yc - 0.16) * h, w, 0.32 * h);
    }
    // 湿路：水膜反光条纹
    if (wet) { for (let i = 0; i < 90; i++) { const y = r() * h, x = r() * w, l = 30 + r() * 120; c.strokeStyle = 'rgba(170,196,220,' + (0.03 + r() * 0.06).toFixed(3) + ')'; c.lineWidth = 1 + r() * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 4); c.stroke(); } }
    // 裂缝
    for (let k = 0; k < 5; k++) { let x = r() * w, y = r() * h; c.strokeStyle = 'rgba(6,8,10,0.75)'; c.lineWidth = 1.2 + r(); c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 10; s++) { x += 8 + r() * 26; y += (r() - 0.5) * 46; c.lineTo(x, y); } c.stroke(); }
  });
}
function texConcreteRd() {
  return ecTex('rp_concrete_rd', 512, 512, (c, w, h) => {
    const r = mulberry(47213);
    c.fillStyle = '#8b8371'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h, rad = 36 + r() * 96, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, r() < 0.5 ? 'rgba(178,120,74,0.30)' : 'rgba(70,66,58,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 7000; i++) { const x = r() * w, y = r() * h, s = 0.8 + r() * 1.8; c.fillStyle = ['rgba(190,140,92,0.45)', 'rgba(112,106,94,0.55)', 'rgba(210,170,120,0.35)', 'rgba(80,76,68,0.5)'][(r() * 4) | 0]; c.fillRect(x, y, s, s); }
    // 轮迹带（沙尘磨亮）
    for (const yc of [0.3, 0.7]) { const g = c.createLinearGradient(0, (yc - 0.14) * h, 0, (yc + 0.14) * h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(206,168,120,0.20)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, (yc - 0.14) * h, w, 0.28 * h); }
    // 伸缩缝（横向 + 纵向）
    c.strokeStyle = 'rgba(38,34,28,0.85)'; c.lineWidth = 4;
    for (const p of [0, w / 2]) { c.beginPath(); c.moveTo(0, p); c.lineTo(w, p); c.stroke(); }
    c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.5, 0); c.lineTo(w * 0.5, h); c.stroke();
    c.strokeStyle = 'rgba(230,196,140,0.25)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w * 0.5 + 3, 0); c.lineTo(w * 0.5 + 3, h); c.stroke();
    // 裂缝 + 边角崩缺
    for (let k = 0; k < 4; k++) { let x = r() * w, y = r() * h; c.strokeStyle = 'rgba(30,26,22,0.7)'; c.lineWidth = 1.2 + r(); c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 46; y += 8 + r() * 34; c.lineTo(x, y); } c.stroke(); }
  });
}
function texCobble() {
  return ecTex('rp_cobble', 512, 512, (c, w, h) => {
    const r = mulberry(47214);
    c.fillStyle = '#20261f'; c.fillRect(0, 0, w, h);       // 缝隙（湿苔藓）
    const rows = 8, cols = 8, cw = w / cols, ch = h / rows;
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
      const ox = (j % 2 ? cw * 0.5 : 0) + i * cw, oy = j * ch;
      const px = ox + cw * 0.5 + (r() - 0.5) * 6, py = oy + ch * 0.5 + (r() - 0.5) * 5, rw = cw * (0.40 + r() * 0.07), rh = ch * (0.36 + r() * 0.08);
      const base = 88 + ((r() * 42) | 0), tint = r() < 0.3 ? 1 : 0;
      c.fillStyle = `rgb(${base - 6 + tint * 6},${base + 2},${base - 4 + tint * 10})`;
      c.beginPath();
      const n = 7; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + r() * 0.2; const rr = 0.86 + r() * 0.2; const x = px + Math.cos(a) * rw * rr, y = py + Math.sin(a) * rh * rr; if (k === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      c.closePath(); c.fill();
      // 石面高光 / 暗面
      c.fillStyle = 'rgba(215,225,225,0.10)'; c.beginPath(); c.ellipse(px - rw * 0.2, py - rh * 0.25, rw * 0.5, rh * 0.36, -0.4, 0, 6.28); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.26)'; c.beginPath(); c.ellipse(px + rw * 0.2, py + rh * 0.3, rw * 0.55, rh * 0.3, -0.3, 0, 6.28); c.fill();
      if (r() < 0.3) { c.fillStyle = 'rgba(64,92,48,0.5)'; c.beginPath(); c.ellipse(px + (r() - 0.5) * rw, py + (r() - 0.5) * rh, rw * 0.4, rh * 0.3, r(), 0, 6.28); c.fill(); }
    }
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, rad = 10 + r() * 26, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 40; i++) { const y = r() * h, x = r() * w, l = 20 + r() * 70; c.strokeStyle = 'rgba(190,210,220,' + (0.04 + r() * 0.06).toFixed(3) + ')'; c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 6); c.stroke(); }
  });
}
function texDecal(key, w, h, draw, opts = {}) { return ecTex('rp_d_' + key, w, h, draw, Object.assign({ clamp: true }, opts)); }
const TEX = {
  manhole: () => texDecal('manhole', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); const cx = w / 2, cy = h / 2;
    c.fillStyle = '#3a3d40'; c.beginPath(); c.arc(cx, cy, 60, 0, 6.3); c.fill();
    c.strokeStyle = '#1b1d1f'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 58, 0, 6.3); c.stroke();
    c.strokeStyle = '#55595c'; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, cy, 50, 0, 6.3); c.stroke();
    c.fillStyle = 'rgba(20,22,24,0.85)';
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = cx + i * 11, y = cy + j * 11; if (Math.hypot(i, j) * 11 < 44) c.fillRect(x - 2, y - 2, 4, 4); }
    c.globalAlpha = 0.5; c.fillStyle = '#a8b0b8'; c.beginPath(); c.arc(cx - 14, cy - 16, 26, 0, 6.3); c.fill();
  }),
  drain: () => texDecal('drain', 128, 96, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#2c2f33'; c.fillRect(4, 4, w - 8, h - 8);
    c.strokeStyle = '#141618'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8);
    c.fillStyle = '#0a0b0c'; for (let i = 0; i < 7; i++) c.fillRect(14 + i * 15, 16, 8, h - 32);
    c.fillStyle = 'rgba(120,140,150,0.28)'; c.fillRect(8, 8, w - 16, 6);
  }),
  patch: () => texDecal('patch', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(16,18,21,0.82)'; c.beginPath();
    const r = mulberry(91); c.moveTo(8, 12); for (let i = 0; i <= 10; i++) c.lineTo(8 + i * 11.5, 10 + (r() - 0.5) * 14); for (let i = 0; i <= 10; i++) c.lineTo(w - 8 + (r() - 0.5) * 10, 12 + i * 10.4); for (let i = 0; i <= 10; i++) c.lineTo(w - 8 - i * 11.5, h - 10 + (r() - 0.5) * 12); for (let i = 0; i <= 10; i++) c.lineTo(8 + (r() - 0.5) * 10, h - 10 - i * 10.4); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(4,5,6,0.9)'; c.lineWidth = 4; c.stroke();
  }),
  crack: () => texDecal('crack', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); const r = mulberry(92);
    for (let k = 0; k < 2; k++) { let x = 20 + r() * 40, y = 20 + r() * 60; c.strokeStyle = 'rgba(6,8,10,0.8)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 14; s++) { x += 12 + r() * 10; y += (r() - 0.5) * 34; c.lineTo(x, y); } c.stroke(); }
  }),
  puddle: () => texDecal('puddle', 256, 160, (c, w, h) => {
    c.clearRect(0, 0, w, h); const g = c.createRadialGradient(w * 0.45, h * 0.45, 6, w * 0.5, h * 0.5, w * 0.5);
    g.addColorStop(0, 'rgba(120,160,196,0.62)'); g.addColorStop(0.55, 'rgba(52,84,120,0.5)'); g.addColorStop(0.86, 'rgba(24,38,58,0.42)'); g.addColorStop(1, 'rgba(20,30,46,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.46, h * 0.44, 0.2, 0, 6.3); c.fill();
    c.strokeStyle = 'rgba(210,235,250,0.5)'; c.lineWidth = 3; c.beginPath(); c.ellipse(w * 0.42, h * 0.42, w * 0.2, h * 0.1, 0.1, 0, 6.3); c.stroke();
  }),
  tire: () => texDecal('tire', 256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (const yy of [h * 0.3, h * 0.7]) { c.strokeStyle = 'rgba(8,9,11,0.62)'; c.lineWidth = 17; c.lineCap = 'round'; c.beginPath(); c.moveTo(8, yy - 6); c.bezierCurveTo(w * 0.3, yy + 8, w * 0.65, yy - 10, w - 8, yy + 4); c.stroke(); c.strokeStyle = 'rgba(8,9,11,0.35)'; c.lineWidth = 5; c.beginPath(); c.moveTo(8, yy - 16); c.bezierCurveTo(w * 0.3, yy - 2, w * 0.65, yy - 20, w - 8, yy - 6); c.stroke(); }
  }),
  arrow: () => texDecal('arrow', 96, 224, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(228,228,216,0.92)';
    c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w - 12, 78); c.lineTo(w / 2 + 13, 78); c.lineTo(w / 2 + 13, h - 10); c.lineTo(w / 2 - 13, h - 10); c.lineTo(w / 2 - 13, 78); c.lineTo(12, 78); c.closePath(); c.fill();
  }),
  oil: () => texDecal('oil', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); const r = mulberry(93);
    for (let i = 0; i < 9; i++) { const x = w / 2 + (r() - 0.5) * 44, y = h / 2 + (r() - 0.5) * 44, rad = 12 + r() * 26; const g = c.createRadialGradient(x, y, 2, x, y, rad); g.addColorStop(0, 'rgba(8,8,10,0.55)'); g.addColorStop(1, 'rgba(8,8,10,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    c.strokeStyle = 'rgba(90,100,120,0.35)'; c.lineWidth = 2; c.beginPath(); c.ellipse(w / 2, h / 2, 30, 20, 0.4, 0, 6.3); c.stroke();
  }),
  dust: () => texDecal('dust', 256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(186,124,72,0.0)'); g.addColorStop(0.28, 'rgba(186,124,72,0.42)'); g.addColorStop(1, 'rgba(168,104,58,0.62)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = mulberry(94); for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(120,70,36,' + (0.2 + r() * 0.3).toFixed(2) + ')'; c.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2); }
  }),
  bump: () => ecTex('rp_d_bump', 128, 128, (c, w, h) => {
    c.fillStyle = '#e8b820'; c.fillRect(0, 0, w, h); c.fillStyle = '#15161a';
    for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, h); c.lineTo(i * 32 + 16, h); c.lineTo(i * 32 + 32, 0); c.lineTo(i * 32 + 16, 0); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,0.30)'; c.fillRect(0, 0, w, 10); c.fillStyle = 'rgba(255,255,255,0.20)'; c.fillRect(0, h - 10, w, 10);
  }),
  leaf: () => texDecal('leaf', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); const r = mulberry(95);
    for (let i = 0; i < 16; i++) { const x = 8 + r() * (w - 16), y = 8 + r() * (h - 16), a = r() * 6.3; c.fillStyle = ['rgba(120,86,40,0.8)', 'rgba(88,64,30,0.8)', 'rgba(140,108,48,0.75)', 'rgba(70,96,44,0.8)'][(r() * 4) | 0]; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 7 + r() * 5, 3 + r() * 2, 0, 0, 6.3); c.fill(); c.restore(); }
  }),
  moss: () => texDecal('moss', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); const r = mulberry(96);
    for (let i = 0; i < 26; i++) { const x = w / 2 + (r() - 0.5) * 70, y = h / 2 + (r() - 0.5) * 70, rad = 10 + r() * 20; const g = c.createRadialGradient(x, y, 1, x, y, rad); g.addColorStop(0, 'rgba(66,96,48,0.55)'); g.addColorStop(1, 'rgba(40,60,30,0)'); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  }),
};
function texText(str, style) {   // 路面文字（沿道路方向书写，u 沿文字方向）
  const k = 'txt_' + style + '_' + str;
  return ecTex(k, 512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = '900 ' + (str.length > 4 ? 78 : 92) + 'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(226,222,200,0.90)'; c.fillText(str, w / 2, h / 2 + 4);
    c.fillStyle = 'rgba(0,0,0,0.30)'; c.fillText(str, w / 2 + 3, h / 2 + 7); c.fillStyle = 'rgba(226,222,200,0.88)'; c.fillText(str, w / 2, h / 2 + 4);
  }, { clamp: true });
}
function texSign(text, sub, style) {
  const k = 'sign_' + style + '_' + text + '|' + (sub || '');
  return ecTex(k, 512, 128, (c, w, h) => {
    const pal = style === 'harbor' ? { bg: '#0f3554', bd: '#e8edf2', fg: '#f2f5f8', sub: '#9fd0f0', ac: '#ffc23a' }
      : style === 'space' ? { bg: '#26261f', bd: '#e8b820', fg: '#f4cf4a', sub: '#c9b888', ac: '#e8b820' }
        : { bg: '#3d2c1c', bd: '#b89c6a', fg: '#f2e2c0', sub: '#c9b48a', ac: '#f0a850' };
    c.fillStyle = pal.bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = pal.bd; c.lineWidth = 7; c.strokeRect(5, 5, w - 10, h - 10);
    if (style === 'space') { c.fillStyle = pal.ac; for (let i = 0; i < 16; i++) { c.save(); c.translate(i * 34, 0); c.beginPath(); c.moveTo(0, 0); c.lineTo(14, 0); c.lineTo(0, 14); c.closePath(); c.fill(); c.restore(); } }
    c.fillStyle = pal.fg; c.font = ('900 ' + (text.length > 8 ? 50 : 62) + 'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, sub ? 52 : 66);
    if (sub) { c.fillStyle = pal.sub; c.font = '600 26px system-ui,sans-serif'; c.fillText(sub, w / 2, 100); }
  }, { clamp: true });
}

/* ═══════════════════════════ 材质 ═══════════════════════════ */
function matSurface(style) {
  return ecMat('rp_surf_' + style, () => {
    let map, rough = 0.9, metal = 0.02, col = 0xffffff, env = 0.4;
    if (style === 'harbor') { map = texAsphalt(true); rough = 0.62; metal = 0.12; env = 1.0; col = 0xc8d0d8; }
    else if (style === 'space') { map = texConcreteRd(); rough = 0.92; col = 0xf2e6d4; }
    else { map = texCobble(); rough = 0.58; metal = 0.10; col = 0xb8c0c0; env = 0.8; }
    const m = new THREE.MeshStandardMaterial({ map, color: col, roughness: rough, metalness: metal, envMapIntensity: env });
    m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
    return m;
  });
}
function matDecal(key, opts = {}) {
  return ecMat('rp_dec_' + key + (opts.o || ''), () => {
    const m = new THREE.MeshStandardMaterial({
      map: TEX[key](), transparent: true, depthWrite: false, opacity: opts.opacity ?? 1,
      roughness: opts.rough ?? 0.55, metalness: opts.metal ?? 0.25, color: opts.color ?? 0xffffff,
      polygonOffset: true, polygonOffsetFactor: -3 - (opts.layer || 0), polygonOffsetUnits: -3,
    });
    return m;
  });
}
function matPaint(hex) {
  return ecMat('rp_paint_' + hex.toString(16), () => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    return m;
  });
}
function matSolid(key, hex, opts = {}) {
  return ecMat('rp_solid_' + key, () => new THREE.MeshStandardMaterial({ color: hex, roughness: opts.rough ?? 0.78, metalness: opts.metal ?? 0.15, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 1 }));
}
function matBasicGlow(key, hex, opacity = 1) {
  return ecMat('rp_glow_' + key, () => new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity }));
}
/* 路名牌 / 招牌材质（每块牌子独立贴图 + 微弱自发光保证夜间可读） */
function signMat(key, tex, ei = 0.42) {
  return ecMat('rp_signm_' + key, () => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: ei, roughness: 0.55, metalness: 0.08 }));
}

/* ═══════════════════════════ 道路需求配置（离线校验过的线位） ═══════════════════════════ */
const NET = {
  harbor: {
    style: 'harbor', y: 0.036, seed: 4721, curbHex: 0x9a9c98, curbWarnHex: 0xd8a83a,
    centerHex: 0xe2b02c, edgeHex: 0xd8d8cc, lamp: { spacing: 24, h: 8.6, r: 0.11, poleHex: 0x4a4f55, headHex: 0xffc46a, light: 0xffb45a, int: 22, dist: 30, every: 2 },
    roads: [
      { id: 'R1', name: '北港大道', en: 'BEIGANG AVE', ax: 10, az: 160, bx: 148, bz: 160, w: 7.0, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 9, oil: 3, text: [{ s: 26, str: '堆场通道' }, { s: 82, str: '慢行 SLOW' }], arrows: [15, 50, 92, 128], cross: [21, 61, 116], patch: 6, tire: 4 },
      { id: 'R2', name: '东堆场路', en: 'EAST YARD RD', ax: 78, az: 204.6, bx: 141, bz: 204.6, w: 4.4, center: false, edge: true, lamps: true, manholes: true, drains: true, puddles: 5, oil: 3, text: [{ s: 34, str: '堆场通道' }], arrows: [8], cross: [], patch: 4, tire: 2 },
      { id: 'R3', name: '东港路', en: 'EAST PORT RD', ax: 108, az: 142, bx: 108, bz: 209, w: 4.6, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 4, oil: 2, text: [{ s: 40, str: '堆场通道' }], arrows: [10, 56], cross: [], patch: 4, tire: 2 },
      { id: 'R4', name: '港区西路', en: 'HARBOR WEST RD', ax: 30, az: 160, bx: 30, bz: 285, w: 5.4, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 7, oil: 2, text: [{ s: 52, str: '港区西路' }, { s: 106, str: '慢行 SLOW' }], arrows: [12, 70, 110], cross: [96], patch: 5, tire: 3 },
      { id: 'R5', name: '港区南连接路', en: 'SOUTH LINK', ax: -10, az: 292.5, bx: 38, bz: 292.5, w: 4.6, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 4, oil: 1, text: [], arrows: [36], cross: [], patch: 3, tire: 2, rail: [{ t: -1, s0: 4, s1: 22 }, { t: -1, s0: 32, s1: 46 }] },
      { id: 'W1', name: '西港联络路', en: 'WEST LINK', ax: -44, az: 210, bx: -8, bz: 210, w: 4.6, center: false, edge: true, lamps: true, manholes: true, drains: true, puddles: 3, oil: 1, text: [{ s: 14, str: '冷链仓库' }], arrows: [28], cross: [], patch: 2, tire: 1 },
    ],
    gates: [{ road: 'R1', s: 8.5, text: '星港 · 北港大道', sub: 'STARPORT HARBOR · NORTH DOCK AVE' }],
    bumps: [{ road: 'R1', s: 30 }, { road: 'R1', s: 110 }, { road: 'R4', s: 44 }, { road: 'R4', s: 104 }],
    signs: [
      { road: 'R1', s: 12, t: 1, text: '北港大道', sub: 'BEIGANG AVE → 堆场' },
      { road: 'R4', s: 8, t: -1, text: '港区西路', sub: 'HARBOR WEST RD' },
      { road: 'R4', s: 112, t: 1, text: '港区西路', sub: '→ 南堆场 · 三环路' },
      { road: 'R3', s: 6, t: 1, text: '东港路', sub: 'EAST PORT RD · 北堆场' },
      { road: 'R2', s: 2, t: -1, text: '东堆场路', sub: 'EAST YARD RD →' },
      { road: 'W1', s: 2, t: 1, text: '西港联络路', sub: '→ 冷链仓库 · 港区西路' },
      { road: 'R5', s: 4, t: 1, text: '港区南连接路', sub: 'SOUTH LINK → 三环路' },
    ],
    bollards: [   // 路口 / 加油站 / 入口 防撞柱 {x,z}
      { x: 33.2, z: 157.2 }, { x: 26.8, z: 157.2 }, { x: 33.2, z: 162.9 }, { x: 26.8, z: 162.9 },
      { x: 12.2, z: 156.4 }, { x: 12.2, z: 163.6 }, { x: 146.6, z: 156.4 }, { x: 146.6, z: 163.6 },
      { x: 105.4, z: 145.2 }, { x: 110.6, z: 145.2 }, { x: 104.4, z: 206.6 }, { x: 111.6, z: 206.6 },
      { x: 27.0, z: 283.4 }, { x: 33.0, z: 283.4 }, { x: -12.2, z: 290.2 }, { x: -12.2, z: 294.8 }, { x: 40.2, z: 290.2 }, { x: 40.2, z: 294.8 },
      { x: -46.2, z: 207.6 }, { x: -46.2, z: 212.4 }, { x: -6.2, z: 207.6 }, { x: -6.2, z: 212.4 },
    ],
  },
  space: {
    style: 'space', y: 0.036, seed: 4722, curbHex: 0xc8b89a, curbWarnHex: 0xc23a26,
    centerHex: 0xe8b820, edgeHex: 0xe6e2d2, lamp: { spacing: 30, h: 7.2, r: 0.10, poleHex: 0x3e3c36, headHex: 0xf2e2a8, light: 0xdcecff, int: 16, dist: 26, every: 2 },
    roads: [
      { id: 'A', name: '东干线', en: 'EAST TRUNK', ax: 22, az: -310, bx: 22, bz: -144, w: 4.8, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 1, oil: 2, text: [{ s: 70, str: '基地通道' }, { s: 132, str: '限速 30' }], arrows: [24, 92, 148], cross: [164], patch: 5, tire: 3, dust: true },
      { id: 'B', name: '西干线', en: 'WEST TRUNK', ax: -76, az: -236, bx: -76, bz: -118, w: 4.8, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 1, oil: 1, text: [{ s: 40, str: '警戒区' }, { s: 96, str: '基地通道' }], arrows: [16, 64, 108], cross: [30], patch: 4, tire: 2, dust: true },
      { id: 'C', name: '中部横路', en: 'CENTRAL CROSS', ax: -134, az: -164, bx: 92, bz: -164, w: 4.6, center: true, edge: true, lamps: true, manholes: true, drains: true, puddles: 1, oil: 2, text: [{ s: 40, str: '星河航天基地' }, { s: 150, str: '限速 30' }], arrows: [22, 70, 108, 190], cross: [104, 196], patch: 6, tire: 3, dust: true },
      { id: 'D', name: '南横路', en: 'SOUTH SPUR', ax: -76, az: -153, bx: -32, bz: -153, w: 4.4, center: false, edge: true, lamps: true, manholes: true, drains: true, puddles: 0, oil: 1, text: [], arrows: [], cross: [], patch: 2, tire: 1, dust: true },
    ],
    gates: [{ road: 'C', s: 112, text: '星河航天基地 · 中部通道', sub: 'GALACTIC AEROSPACE BASE · CENTRAL CORRIDOR' }],
    bumps: [{ road: 'C', s: 104 + 2 }, { road: 'A', s: 164 - 2 }],
    signs: [
      { road: 'A', s: 8, t: 1, text: '东干线', sub: 'EAST TRUNK → 指挥控制中心' },
      { road: 'A', s: 120, t: -1, text: '东干线', sub: 'EAST TRUNK · 中部横路' },
      { road: 'B', s: 8, t: 1, text: '西干线', sub: 'WEST TRUNK → 总装测试厂房' },
      { road: 'B', s: 88, t: -1, text: '西干线', sub: 'WEST TRUNK · 发射台 / 储罐区' },
      { road: 'C', s: 12, t: 1, text: '中部横路', sub: 'CENTRAL CROSS · 储罐区' },
      { road: 'C', s: 100, t: -1, text: '中部横路', sub: '→ 指挥控制中心 · 科普馆' },
      { road: 'D', s: 4, t: -1, text: '南横路', sub: 'SOUTH SPUR · 基地入口' },
    ],
    bollards: [
      { x: 24.7, z: -166.6 }, { x: 19.3, z: -166.6 }, { x: 24.7, z: -161.4 }, { x: 19.3, z: -161.4 },
      { x: -73.3, z: -166.6 }, { x: -78.7, z: -166.6 }, { x: -73.3, z: -161.4 }, { x: -78.7, z: -161.4 },
      { x: 24.7, z: -157.8 }, { x: 24.7, z: -150.2 }, { x: 19.3, z: -157.8 }, { x: 19.3, z: -150.2 },
      { x: 24.7, z: -146.6 }, { x: 19.3, z: -146.6 },
      { x: -73.3, z: -155.8 }, { x: -78.7, z: -155.8 }, { x: -73.3, z: -150.2 }, { x: -78.7, z: -150.2 },
      { x: -33.4, z: -155.9 }, { x: -33.4, z: -150.1 }, { x: -30.2, z: -156.2 }, { x: -30.2, z: -150.0 },
    ],
  },
};

/* 雾隐岛：指路牌 / 灯柱密度 */
const FOG_CFG = {
  style: 'foghold', y: 0.045, seed: 4723, curbHex: 0x6f6a5c, curbWarnHex: 0x8a7a52,
  lampSpacing: 13, lanternEvery: 5, // 每 5 根灯笼柱 1 盏真实点光
  signs: [
    { belt: 0, s: 0.38, t: 1, items: [['忘川镇', 'town'], ['潮汐修道院', 'abbey'], ['沉没档案馆', 'archive'], ['试炼竞技场', 'arena']] },
    { belt: 1, s: 0.22, t: -1, items: [['潮汐修道院', 'abbey'], ['试炼竞技场', 'arena'], ['忘川镇', 'town']] },
    { belt: 2, s: 0.2, t: 1, items: [['沉没档案馆', 'archive'], ['观星台', 'observatory'], ['忘川镇', 'town']] },
    { belt: 3, s: 0.42, t: 1, items: [['试炼竞技场', 'arena'], ['沉没档案馆', 'archive']] },
    { belt: 5, s: 0.45, t: -1, items: [['观星台', 'observatory'], ['沉没档案馆', 'archive']] },
    { belt: 7, s: 0.5, t: 1, items: [['忘川北丘', 'north'], ['沼泽栈道', 'pool'], ['忘川镇', 'town']] },
    { belt: 8, s: 0.5, t: 1, items: [['忘川镇', 'town'], ['沼泽栈道', 'pool']] },
  ],
  places: { town: [1040, -222], abbey: [1118, -392], archive: [1258, -232], arena: [1245, -362], observatory: [1348, -286], pool: [1178, -300], north: [1208, -450] },
};

/* ═══════════════════════════ 空间索引（碰撞体净空查询） ═══════════════════════════ */
function makeColQuery(map) {
  const cols = map.colliders || []; const CELL = 8, grid = new Map(); const key = (ix, iz) => ix * 100003 + iz;
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i]; if (c.maxY <= 0.12) continue;           // 地面 / 贴地薄板不算阻挡
    const ix0 = Math.floor(c.minX / CELL), ix1 = Math.floor(c.maxX / CELL), iz0 = Math.floor(c.minZ / CELL), iz1 = Math.floor(c.maxZ / CELL);
    if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > 400) continue;
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) { const k = key(ix, iz); let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(c); }
  }
  const placed = [];   // 本模块已摆放的道具（圆 / 矩形）
  const hit = (c, x, z, hx, hz, y0, y1) => c.maxY > y0 && c.minY < y1 && c.maxX > x - hx && c.minX < x + hx && c.maxZ > z - hz && c.minZ < z + hz;
  function query(x, z, hx, hz, y0 = 0.2, y1 = 2.6) {
    const ix0 = Math.floor((x - hx) / CELL), ix1 = Math.floor((x + hx) / CELL), iz0 = Math.floor((z - hz) / CELL), iz1 = Math.floor((z + hz) / CELL);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const a = grid.get(key(ix, iz)); if (!a) continue;
      for (let i = 0; i < a.length; i++) if (hit(a[i], x, z, hx, hz, y0, y1)) return a[i];
    }
    for (let i = 0; i < placed.length; i++) { const p = placed[i]; if (hit(p, x, z, hx, hz, y0, y1)) return p; }
    return null;
  }
  function addPlaced(minX, minZ, maxX, maxZ, maxY = 3) { placed.push({ minX, minZ, maxX, maxZ, minY: 0, maxY }); }
  return { query, addPlaced, cols };
}

/* 线段 s 区间集合运算 */
function subtractIntervals(base, cuts) {
  let out = base.slice();
  for (const [c0, c1] of cuts) {
    const next = [];
    for (const [a, b] of out) {
      if (c1 <= a || c0 >= b) { next.push([a, b]); continue; }
      if (c0 > a) next.push([a, Math.min(b, c0)]);
      if (c1 < b) next.push([Math.max(a, c1), b]);
    }
    out = next;
  }
  return out.filter(([a, b]) => b - a > 0.4);
}
const inIntervals = (ivs, s) => { for (const [a, b] of ivs) if (s >= a && s <= b) return true; return false; };
const nearIntervals = (ivs, s, m) => { for (const [a, b] of ivs) if (s >= a - m && s <= b + m) return true; return false; };

/* ═══════════════════════════ 通用道具几何（跨道路共用 batch） ═══════════════════════════ */
function makeKit(style) {
  const K = {
    style,
    white: new Batch(), yellow: new Batch(), surface: new Batch(),
    decals: {},                                         // key → Batch（材质 = matDecal(key)）
    curbs: new Inst(GEO.box, matSolid(style + '_curb', style === 'harbor' ? 0x9a9c98 : style === 'space' ? 0xc8b89a : 0x6f6a5c, { rough: 0.85 }), 'rp_curbs', false, true),
    curbWarn: new Inst(GEO.box, matSolid(style + '_curbw', style === 'harbor' ? 0xd8a83a : style === 'space' ? 0xb83424 : 0x8a7a52, { rough: 0.8 }), 'rp_curb_warn', false, true),
    poles: new Inst(GEO.cyl, matSolid(style + '_pole', style === 'harbor' ? 0x4a4f55 : style === 'space' ? 0x3e3c36 : 0x4a3524, { rough: 0.6, metal: style === 'foghold' ? 0.02 : 0.55 }), 'rp_poles', true, false),
    arms: new Inst(GEO.box, matSolid(style + '_arm', style === 'harbor' ? 0x4a4f55 : style === 'space' ? 0x3e3c36 : 0x4a3524, { rough: 0.6, metal: style === 'foghold' ? 0.02 : 0.55 }), 'rp_arms', false, false),
    heads: new Inst(GEO.boxC, matBasicGlow(style + '_head', style === 'harbor' ? 0xffd28a : style === 'space' ? 0xfff0c0 : 0xffb45a), 'rp_lamp_heads', false, false),
    lanterns: new Inst(GEO.lantern, matBasicGlow('lantern', 0xff9a48), 'rp_lanterns', false, false),
    bollards: new Inst(GEO.cyl, matSolid(style + '_boll', 0xffffff, { rough: 0.62 }), 'rp_bollards', true, false),
    signPoles: new Inst(GEO.cyl, matSolid(style + '_spole', style === 'harbor' ? 0x8a9096 : style === 'space' ? 0x55524a : 0x4a3524, { rough: 0.6, metal: style === 'foghold' ? 0.02 : 0.6 }), 'rp_sign_poles', false, false),
    signs: [],                                          // { batch(GeoBatch boxC), tex, w,h }
    rails: new Inst(GEO.boxC, matSolid(style + '_rail', style === 'harbor' ? 0x9aa2a8 : 0xb8b8b0, { rough: 0.5, metal: 0.6 }), 'rp_rails', false, false),
    signMesh: [], lights: [],
  };
  K.x = (batchName, ...args) => { if (!K[batchName]) K[batchName] = new Batch(); K[batchName].quad(...args); };
  K.decal = (key, cx, cz, y, w, d, rot, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { let b = K.decals[key]; if (!b) { b = K.decals[key] = new Batch(); } b.quad(cx, cz, y, w, d, rot, u0, v0, u1, v1); };
  return K;
}

/* 路名牌：立杆 + 双面板（合批按贴图分组） */
function addSign(K, map, st, x, z, ry, text, sub, poleH = 2.5, boardW = 2.0, boardH = 0.5) {
  K.signPoles.add(x, 0, z, 0.055, poleH + 0.1, 0.055, 0);
  const key = 'sign_' + st + '_' + text + '|' + (sub || '');
  let s = K.signs.find(v => v.key === key);
  if (!s) { const tex = texSign(text, sub, st); s = { key, tex, batch: new GeoBatch(GEO.boxC), mat: signMat(key, tex, 0.42) }; K.signs.push(s); }
  // 双面板（绕 Y 旋转 ry，法线朝 ±local Z）：板心 (x, poleH-0.05, z) 沿本地 X 展开 boardW
  s.batch.add(x, poleH - 0.05, z, ry, boardW, boardH, 0.045);
  map.addBox(x - 0.09, 0, z - 0.09, x + 0.09, poleH, z + 0.09, st === 'foghold' ? 'wood' : 'metal');
  return { x, z, text };
}

/* ═══════════════════════════ 单个矩形道路的细节铺设（harbor / space 共用） ═══════════════════════════ */
function buildRoad(K, map, cq, cfg, road, excl, stats) {
  const style = cfg.style, y0 = cfg.y, seed = cfg.seed + road.id.charCodeAt(0) * 97 + road.id.length * 13;
  const rnd = mulberry(seed);
  const dx = road.bx - road.ax, dz = road.bz - road.az, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
  const w = road.w, rot = Math.atan2(-uz, ux);
  const P = (s, t) => [road.ax + ux * s + nx * t, road.az + uz * s + nz * t];
  // ① 路面（按净空区间分段）
  for (const [a, b] of excl) {
    const seg = b - a; if (seg < 0.5) continue;
    const [cx, cz] = P((a + b) / 2, 0);
    const ua = a / 6, ub = b / 6;
    K.surface.quad(cx, cz, y0, seg, w, rot, ua, 0, ub, 1);
    stats.roadLen += seg;
  }
  // gaps = 净空区间之外的「断口」（路口 / 被占区段）；nearCut = 离断口 m 米内
  const gaps = []; { let cur = 0; for (const [a, b] of excl) { if (a > cur + 1e-3) gaps.push([cur, a]); cur = b; } if (cur < len - 1e-3) gaps.push([cur, len]); }
  const nearCut = (s, m) => { for (const [a, b] of gaps) if (s >= a - m && s <= b + m) return true; return false; };
  const free = (s, t, hx = 0.16, hz = 0.16, y1 = 2.2) => { const [x, z] = P(s, t); return !cq.query(x, z, hx, hz, 0.25, y1) && inIntervals(excl, s); };
  const noCenter = [...road.cross.map(v => [v - 3.4, v + 3.4])];
  // ② 标线：边线（白）、中线虚线（黄）
  if (road.edge) for (const [a, b] of excl) {
    if (b - a < 1.2) continue;
    for (const sg of [-1, 1]) {
      const t = sg * (w / 2 - 0.30); const [cx, cz] = P((a + b) / 2, t);
      K.x('white', cx, cz, y0 + 0.005, b - a - 0.4, 0.13, rot);
    }
  }
  if (road.center) {
    const cuts = [...noCenter, ...gaps.map(([a, b]) => [a - 1.2, b + 1.2])];
    const ivs = subtractIntervals([[0, len]], cuts);
    for (const [a, b] of ivs) {
      for (let s = a + 1.5; s + 2.6 <= b; s += 5.2) {
        const [cx, cz] = P(s + 1.3, 0);
        K.x('yellow', cx, cz, y0 + 0.005, 2.6, 0.15, rot);
        stats.dashes++;
      }
    }
  }
  // ③ 路缘石（两侧，跳过路口 / 被占位置；间隔 1.0m 段；每 9 段 1 段警示黄）
  for (const sg of [-1, 1]) {
    let i = 0;
    for (let s = 0.6; s < len - 0.4; s += 1.0, i++) {
      if (nearCut(s, 2.6)) continue;
      const [x, z] = P(s, sg * (w / 2 + 0.13));
      if (cq.query(x, z, 0.22, 0.22, 0.02, 0.4)) continue;
      const warn = ((i + (sg > 0 ? 3 : 0)) % 9) === 0;
      const inst = warn ? K.curbWarn : K.curbs;
      inst.add(x, 0.0, z, 0.26, 0.17, 0.97, rot + Math.PI / 2, null);
      stats.curbs++;
    }
  }
  // ④ 随机细节：井盖 / 排水篦 / 修补 / 裂缝 / 积水 / 油渍 / 轮胎印
  const nMan = Math.floor(len / (road.id === 'R1' ? 18 : 15));
  for (let i = 0; i < nMan; i++) {
    const s = (i + 0.35 + rnd() * 0.3) * len / nMan, t = (i % 2 ? 1 : -1) * w * 0.2;
    if (nearCut(s, 3.5) || !free(s, t, 0.4, 0.4)) continue;
    const [x, z] = P(s, t); K.decal('manhole', x, z, y0 + 0.006, 0.74, 0.74, rnd() * 6.3); stats.manholes++;
  }
  const nDr = Math.floor(len / 17);
  for (let i = 0; i < nDr; i++) {
    const s = (i + 0.55 + rnd() * 0.25) * len / nDr, sg = i % 2 ? 1 : -1, t = sg * (w / 2 - 0.42);
    if (nearCut(s, 2.8)) continue;
    const [x, z] = P(s, t); K.decal('drain', x, z, y0 + 0.006, 0.62, 0.40, rot + (sg > 0 ? 0 : 0)); stats.drains++;
  }
  for (let i = 0; i < (road.patch || 0); i++) {
    const s = 4 + rnd() * (len - 8), sw = 1.6 + rnd() * 2.2, sd = 1.1 + rnd() * 1.3, t = (rnd() - 0.5) * (w - sd - 1.2);
    if (nearCut(s, 3.2)) continue;
    const [x, z] = P(s, t); K.decal('patch', x, z, y0 + 0.006, sw, sd, rot + (rnd() < 0.25 ? 0.3 : 0)); stats.patches++;
  }
  for (let i = 0; i < Math.max(2, (road.patch || 0)); i++) {
    const s = 3 + rnd() * (len - 6), t = (rnd() - 0.5) * (w - 1.4);
    if (nearCut(s, 2.5)) continue;
    const [x, z] = P(s, t); K.decal('crack', x, z, y0 + 0.006, 1.5 + rnd() * 1.2, 1.2 + rnd() * 1.0, rot + (rnd() < 0.5 ? Math.PI / 2 : 0)); stats.cracks++;
  }
  const wetHeavy = style === 'harbor';
  for (let i = 0; i < (road.puddles || 0); i++) {
    const s = 3 + rnd() * (len - 6), sg = rnd() < 0.5 ? -1 : 1, t = sg * (w * 0.25 + rnd() * w * 0.18), rw = (1.5 + rnd() * 2.2) * (wetHeavy ? 1.15 : 0.8), rd = rw * (0.42 + rnd() * 0.2);
    if (nearCut(s, 2.2)) continue;
    const [x, z] = P(s, t); K.decal('puddle', x, z, y0 + 0.008, rw, rd, rot + (rnd() < 0.5 ? 0 : 0.6)); stats.puddles++;
  }
  for (let i = 0; i < (road.oil || 0); i++) {
    const s = 4 + rnd() * (len - 8), t = (rnd() < 0.5 ? -1 : 1) * w * 0.2;
    if (nearCut(s, 2.5)) continue;
    const [x, z] = P(s, t); K.decal('oil', x, z, y0 + 0.007, 1.1 + rnd() * 0.9, 0.9 + rnd() * 0.6, rnd() * 6.3); stats.oil++;
  }
  for (let i = 0; i < (road.tire || 0); i++) {
    const s = 6 + rnd() * (len - 12), t = (rnd() < 0.5 ? -1 : 1) * w * 0.18;
    if (nearCut(s, 3)) continue;
    const [x, z] = P(s, t); K.decal('tire', x, z, y0 + 0.007, 4.6, 2.3, rot + (rnd() - 0.5) * 0.3); stats.tires++;
  }
  // ⑤ 导向箭头 + 路面文字（沿行车方向）
  for (const a of (road.arrows || [])) {
    if (nearCut(a, 1.0) || nearCut(a + 2, 1.0)) continue;
    const [x, z] = P(a, w * 0.22); K.decal('arrow', x, z, y0 + 0.006, 0.85, 2.0, rot - Math.PI / 2); stats.arrows++;
  }
  for (const tx of (road.text || [])) {
    const [x, z] = P(tx.s, 0);
    if (nearCut(tx.s, 3.2)) continue;
    const key = tx.str;   // 动态贴图 key
    let b = K.decals[key]; if (!b) { b = K.decals[key] = new Batch(); }
    const tw = Math.min(w - 1.2, 4.6), td = tx.str.length > 4 ? 1.2 : 1.0;
    b.quad(x, z, y0 + 0.006, tw, td, rot);
    stats.texts++;
  }
  // ⑥ 斑马线（白条）+ 停止线
  for (const cs of (road.cross || [])) {
    if (nearCut(cs, 2.2)) continue;
    const bars = Math.floor((w - 0.8) / 0.9);
    for (let i = 0; i < bars; i++) {
      const t = -w / 2 + 0.7 + (i + 0.5) * (w - 1.4) / bars; const [x, z] = P(cs, t);
      K.x('white', x, z, y0 + 0.006, 2.6, 0.42, rot);
    }
    const [sx, sz] = P(cs - 2.1, w * 0.25); K.x('white', sx, sz, y0 + 0.006, 0.36, w * 0.46, rot);
    stats.cross++;
  }
  // ⑦ 减速带
  for (const bp of (cfg.bumps || [])) if (bp.road === road.id) {
    if (nearCut(bp.s, 1.5)) continue;
    const [x, z] = P(bp.s, 0); K.decal('bump', x, z, y0 + 0.012, 0.42, w - 1.0, rot, 0, 0, 1, (w - 1.0) / 0.42);
    stats.bumps++;
  }
  // ⑧ 沙尘覆盖（space：路肩两侧的半透明风沙）
  if (road.dust) {
    for (const [a, b] of excl) {
      if (b - a < 3) continue;
      for (const sg of [-1, 1]) {
        const t = sg * (w / 2 - 0.5), [cx, cz] = P((a + b) / 2, t);
        K.decal('dust', cx, cz, y0 + 0.0045, 1.05, b - a - 0.8, rot - Math.PI / 2, sg > 0 ? 0 : 1, 0, sg > 0 ? 1 : 0, (b - a - 0.8) / 4.5);
      }
    }
  }
  // ⑨ 路灯（两侧交替；每 every 盏 1 个真实点光）—— 位置先做净空查询，被占跳过；越出路口跳过
  if (road.lamps) {
    const L = cfg.lamp; let idx = 0;
    for (let s = 3 + (road.id.charCodeAt(0) % 3) * 2; s < len - 2; s += L.spacing, idx++) {
      const sg = idx % 2 ? 1 : -1, t = sg * (w / 2 + 0.72);
      if (nearCut(s, 2.8)) continue;
      const [x, z] = P(s, t);
      if (cq.query(x, z, 0.42, 0.42, 0.4, L.h)) continue;
      cq.addPlaced(x - 0.22, z - 0.22, x + 0.22, z + 0.22, L.h);
      if (style === 'harbor') {
        // 高杆双挑臂：主杆 + 顶臂（朝路面 1.9m）+ 灯头
        K.poles.add(x, 0, z, L.r, L.h, L.r, 0, L.poleHex);
        K.arms.add(x - nx * sg * 0.95, L.h - 0.12, z - nz * sg * 0.95, 1.9, 0.11, 0.13, rot + Math.PI / 2, null);
        K.heads.add(x - nx * sg * 1.75, L.h - 0.2, z - nz * sg * 1.75, 0.62, 0.14, 0.30, rot + Math.PI / 2);
        K.arms.add(x, L.h * 0.62, z, 0.34, 0.09, 0.09, rot);   // 杆身接线盒
      } else {
        K.poles.add(x, 0, z, L.r, L.h, L.r, 0, L.poleHex);
        K.arms.add(x - nx * sg * 0.72, L.h - 0.08, z - nz * sg * 0.72, 1.45, 0.1, 0.12, rot + Math.PI / 2, null);
        K.heads.add(x - nx * sg * 1.35, L.h - 0.16, z - nz * sg * 1.35, 0.52, 0.12, 0.26, rot + Math.PI / 2);
      }
      map.addBox(x - 0.15, 0, z - 0.15, x + 0.15, 3.2, z + 0.15, 'metal');
      stats.lamps++;
      if (idx % L.every === 1) {
        const pl = new THREE.PointLight(L.light, L.int, L.dist, 2); pl.position.set(x - nx * sg * 1.6, L.h - 0.35, z - nz * sg * 1.6);
        pl.castShadow = false;   // 本模块自己统一管理，不走 engcore 静态灯光预算
        map.scene.add(pl); K.lights.push(pl);
      }
    }
  }
  // ⑩ 护栏（W 形护栏：立柱 + 横梁 + 碰撞薄盒）
  for (const rl of (road.rail || [])) {
    const t = rl.t * (w / 2 + 0.42), s0 = rl.s0, s1 = rl.s1;
    let runStart = -1;
    for (let s = s0; s <= s1 + 0.01; s += 2) {
      const [x, z] = P(s, t);
      const blk = cq.query(x, z, 0.16, 0.16, 0.2, 1.0);
      const ok = !blk && inIntervals(excl, s);
      if (ok) {
        if (runStart < 0) runStart = s;
        K.rails.add(x, 0.39, z, 0.10, 0.78, 0.12, rot + Math.PI / 2);                      // 立柱
        const [x2, z2] = P(s + 1, t); K.rails.add((x + x2) / 2, 0.58, (z + z2) / 2, 2.0, 0.3, 0.09, rot + Math.PI / 2);  // 波形梁
        stats.railPosts++;
      } else if (runStart >= 0) {
        // 一段护栏结束 → 注册一条薄碰撞盒
        const [ax, az] = P(runStart, t), [bx, bz] = P(s - 2 + 0.0, t);
        map.addBox(Math.min(ax, bx) - 0.14, 0, Math.min(az, bz) - 0.14, Math.max(ax, bx) + 0.14, 0.95, Math.max(az, bz) + 0.14, 'metal');
        cq.addPlaced(Math.min(ax, bx) - 0.14, Math.min(az, bz) - 0.14, Math.max(ax, bx) + 0.14, Math.max(az, bz) + 0.14, 0.95);
        runStart = -1; stats.rails++;
      }
    }
    if (runStart >= 0) {
      const [ax, az] = P(runStart, t), [bx, bz] = P(s1, t);
      map.addBox(Math.min(ax, bx) - 0.14, 0, Math.min(az, bz) - 0.14, Math.max(ax, bx) + 0.14, 0.95, Math.max(az, bz) + 0.14, 'metal');
      cq.addPlaced(Math.min(ax, bx) - 0.14, Math.min(az, bz) - 0.14, Math.max(ax, bx) + 0.14, Math.max(az, bz) + 0.14, 0.95);
      stats.rails++;
    }
  }
  // ⑪ 路名牌（贴在路侧 + 净空检查）
  for (const sg of (cfg.signs || [])) if (sg.road === road.id) {
    const s = clamp(sg.s, 1.5, len - 1.5), t = sg.t * (w / 2 + 0.95);
    const [x, z] = P(s, t);
    if (cq.query(x, z, 0.45, 0.45, 0.4, 2.6) || nearCut(s, 1.8)) { stats.signSkips++; continue; }
    cq.addPlaced(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 2.6);
    addSign(K, map, style, x, z, rot + (sg.t > 0 ? 0 : Math.PI), sg.text, sg.sub, 2.5);
    stats.signs++;
  }
  return { P, len, rot, w, ux, uz };
}

/* 入口龙门架（横跨道路的门楼 + 大招牌） */
function buildGate(K, map, cq, cfg, frame, gate, stats) {
  const style = cfg.style, { P, w, rot, len } = frame, s = gate.s;
  const dx = frame.ux, dz = frame.uz;
  const hgt = style === 'foghold' ? 3.9 : 5.6, side = w / 2 + 0.55;
  const worldSide = [-dz, dx];   // nx,nz
  const A = P(s, -side), B = P(s, side);
  const postM = style === 'foghold' ? 'wood' : 'metal';
  for (const [x, z] of [A, B]) {
    if (cq.query(x, z, 0.30, 0.30, 0.4, hgt)) { stats.gateSkips++; return; }
    cq.addPlaced(x - 0.28, z - 0.28, x + 0.28, z + 0.28, hgt);
    map.addBox(x - 0.22, 0, z - 0.22, x + 0.22, hgt, z + 0.22, postM);
  }
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  // 立柱 + 横梁（Inst 盒）
  for (const [x, z] of [A, B]) K.poles.add(x, 0, z, 0.22, hgt, 0.22, 0, style === 'foghold' ? 0x4a3524 : (style === 'harbor' ? 0x3c444c : 0x3a382f));
  K.arms.add(mid[0], hgt - 0.05, mid[1], w + side * 2 + 0.8, 0.34, 0.30, rot + Math.PI / 2, null);
  if (style !== 'foghold') K.arms.add(mid[0], hgt - 0.42, mid[1], w + side * 2 + 0.2, 0.14, 0.22, rot + Math.PI / 2, null);
  // 招牌
  const bw = style === 'foghold' ? Math.min(w + 0.8, 6.4) : Math.min(7.4, w + 2.2), bh = style === 'foghold' ? 0.86 : 1.15;
  const yb = hgt - 0.35 - bh / 2 - (style === 'foghold' ? 0.15 : 0.0);
  const key = 'sign_' + style + '_' + gate.text + '|' + (gate.sub || '');
  let sg = K.signs.find(v => v.key === key);
  if (!sg) { const tex = texSign(gate.text, gate.sub, style); sg = { key, tex, batch: new GeoBatch(GEO.boxC), mat: signMat(key, tex, 0.5) }; K.signs.push(sg); }
  sg.batch.add(mid[0], yb + (style === 'foghold' ? 0.1 : 0.25), mid[1], rot, bw, bh, 0.10);
  if (style === 'foghold') {   // 木门楼挂两盏灯笼
    for (const t of [-bw * 0.34, bw * 0.34]) { const [x, z] = P(s, t); K.lanterns.add(x, yb - 0.35, z, 0.22, 0.26, 0.22, 0); }
    const pl = new THREE.PointLight(0xff9a48, 10, 16, 2); pl.position.set(mid[0], yb - 0.3, mid[1]); map.scene.add(pl); K.lights.push(pl);
  }
  stats.gates++;
}

/* ═══════════════════════════ 雾隐岛：石板条带（belts）细节 ═══════════════════════════ */
function buildFog(K, map, cq, stats) {
  const belts = map.roadBelts || []; if (!belts.length) return;
  const cfg = FOG_CFG, y0 = cfg.y, rnd = mulberry(cfg.seed);
  const frames = [];
  const terrainBlock = [{ x: 1178, z: -300, rx: 17.6, rz: 10.6 }];   // 水塘（不铺/不摆）
  const inPool = (x, z) => { for (const p of terrainBlock) { const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz; if (dx * dx + dz * dz < 1) return true; } return false; };
  stats.belts = belts.length;
  for (let bi = 0; bi < belts.length; bi++) {
    const b = belts[bi];
    const dx = b.bx - b.ax, dz = b.bz - b.az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
    const w = b.w, rot = Math.atan2(-uz, ux);
    const P = (s, t) => [b.ax + ux * s + nx * t, b.az + uz * s + nz * t];
    // 与更早条带的重叠区段（交叉口）交给更早条带铺面
    const cuts = [];
    for (let j = 0; j < bi; j++) {
      const o = frames[j];
      // 把本条的 s 采样到 0.6m 精度，判断是否落在 j 的扩大矩形内
      let st = -1;
      for (let s = 0; s <= len + 0.01; s += 0.6) {
        const [x, z] = P(s, 0); const rx = x - o.ax, rz = z - o.az;
        const so = rx * o.ux + rz * o.uz, to = rx * o.nx + rz * o.nz;
        const hit = so > -o.w * 0.45 && so < o.len + o.w * 0.45 && Math.abs(to) < (o.w + w) * 0.42;
        if (hit && st < 0) st = s; if (!hit && st >= 0) { cuts.push([st, s]); st = -1; }
      }
      if (st >= 0) cuts.push([st, len]);
    }
    // 水塘裁剪
    { let st = -1; for (let s = 0; s <= len + 0.01; s += 0.8) { const [x, z] = P(s, 0); const hit = inPool(x, z); if (hit && st < 0) st = s; if (!hit && st >= 0) { cuts.push([st, s]); st = -1; } } if (st >= 0) cuts.push([st, len]); }
    const excl = subtractIntervals([[0, len]], cuts);
    frames.push({ ax: b.ax, az: b.az, ux, uz, nx, nz, len, w, rot, P });
    stats.fogCut = (stats.fogCut || 0) + (len - excl.reduce((a, [p, q]) => a + q - p, 0));
    // ① 湿石板路面（比旧条带高 15mm、宽 +0.6m 盖边）
    for (const [a, bb] of excl) {
      const seg = bb - a; if (seg < 0.5) continue;
      const [cx, cz] = P((a + bb) / 2, 0);
      K.surface.quad(cx, cz, y0, seg, w + 0.6, rot, a / 3.2, 0, bb / 3.2, (w + 0.6) / 3.2);
      stats.roadLen += seg;
    }
    const gapsF = []; { let cur = 0; for (const [a, bb] of excl) { if (a > cur + 1e-3) gapsF.push([cur, a]); cur = bb; } if (cur < len - 1e-3) gapsF.push([cur, len]); }
    const nearCut = (s, m) => { for (const [a, bb] of gapsF) if (s >= a - m && s <= bb + m) return true; return false; };
    const free = (s, t, hx = 0.2, hz = 0.2) => { const [x, z] = P(s, t); return !cq.query(x, z, hx, hz, 0.25, 2.2) && inIntervals(excl, s) && !inPool(x, z); };
    // ② 不规则石路缘（两侧，每 0.8~1.2m 一块，尺寸/角度随机，避开路口）
    for (const sg of [-1, 1]) {
      for (let s = 1.0 + rnd() * 0.5; s < len - 0.5; s += 0.82 + rnd() * 0.35) {
        if (nearCut(s, 2.2)) continue;
        const t = sg * (w / 2 + 0.42 + rnd() * 0.06), [x, z] = P(s, t);
        if (cq.query(x, z, 0.25, 0.25, 0.02, 0.35) || inPool(x, z)) continue;
        K.curbs.add(x, 0, z, 0.34, 0.13 + rnd() * 0.05, 0.62 + rnd() * 0.3, rot + Math.PI / 2 + (rnd() - 0.5) * 0.12, rnd() < 0.35 ? 0x6f6a5c : 0x83806f);
        stats.curbs++;
      }
    }
    // ③ 木灯柱 + 灯笼（两侧交替，间距 ~13m；每 lanternEvery 根 1 盏真实点光）
    let idx = 0;
    for (let s = 5 + (bi % 3) * 2; s < len - 2.5; s += cfg.lampSpacing + (rnd() - 0.5) * 2, idx++) {
      const sg = idx % 2 ? 1 : -1, t = sg * (w / 2 + 0.62);
      if (nearCut(s, 3.0)) continue;
      const [x, z] = P(s, t);
      if (cq.query(x, z, 0.35, 0.35, 0.3, 2.6) || inPool(x, z)) continue;
      cq.addPlaced(x - 0.16, z - 0.16, x + 0.16, z + 0.16, 2.8);
      const ph = 2.55 + rnd() * 0.25;
      K.poles.add(x, 0, z, 0.075, ph, 0.075, 0, null);
      K.arms.add(x - nx * sg * 0.24, ph - 0.07, z - nz * sg * 0.24, 0.62, 0.075, 0.075, rot + Math.PI / 2, null);   // 挑臂
      K.lanterns.add(x - nx * sg * 0.52, ph - 0.36, z - nz * sg * 0.52, 1, 1, 1, 0);   // 灯笼（自发光）
      map.addBox(x - 0.11, 0, z - 0.11, x + 0.11, 2.0, z + 0.11, 'wood');
      stats.lamps++;
      if (idx % cfg.lanternEvery === 2) {
        const pl = new THREE.PointLight(0xff9c4c, 9, 15, 2); pl.position.set(x - nx * sg * 0.55, ph - 0.3, z - nz * sg * 0.55);
        map.scene.add(pl); K.lights.push(pl); stats.lanternLights++;
      }
    }
    // ④ 水洼 / 青苔 / 落叶
    const nPud = Math.max(2, Math.floor(len / 28));
    for (let i = 0; i < nPud; i++) {
      const s = 3 + rnd() * (len - 6), sg = rnd() < 0.5 ? -1 : 1, t = sg * (w * 0.16 + rnd() * w * 0.16);
      if (nearCut(s, 1.6)) continue; const [x, z] = P(s, t); if (inPool(x, z)) continue;
      const rw = 1.4 + rnd() * 1.8; K.decal('puddle', x, z, y0 + 0.006, rw, rw * (0.45 + rnd() * 0.2), rot + rnd() * 0.8); stats.puddles++;
    }
    for (let i = 0; i < Math.max(2, Math.floor(len / 22)); i++) {
      const s = 2 + rnd() * (len - 4), sg = rnd() < 0.5 ? -1 : 1, t = sg * (w / 2 - 0.35 - rnd() * 0.4);
      if (nearCut(s, 1.2)) continue; const [x, z] = P(s, t); if (inPool(x, z)) continue;
      K.decal('moss', x, z, y0 + 0.005, 1.3 + rnd(), 0.9 + rnd() * 0.6, rnd() * 6.3); stats.moss++;
    }
    for (let i = 0; i < Math.max(2, Math.floor(len / 26)); i++) {
      const s = 2 + rnd() * (len - 4), t = (rnd() - 0.5) * (w - 0.8);
      if (nearCut(s, 1.2)) continue; const [x, z] = P(s, t); if (inPool(x, z)) continue;
      K.decal('leaf', x, z, y0 + 0.0055, 1.0 + rnd() * 0.6, 0.8 + rnd() * 0.5, rnd() * 6.3); stats.leaves++;
    }
    // ⑤ 指路牌（木牌 + 3~4 块指路板，带距离）
    for (const sg of (cfg.signs || [])) if (sg.belt === bi) {
      const s = clamp(sg.s * len, 3, len - 3), t = sg.t * (w / 2 + 0.85);
      const [x, z] = P(s, t);
      if (cq.query(x, z, 0.5, 0.5, 0.3, 2.8) || inPool(x, z)) { stats.signSkips++; continue; }
      cq.addPlaced(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 2.8);
      K.signPoles.add(x, 0, z, 0.085, 2.75, 0.085, 0, null);
      const dirR = rot + (sg.t > 0 ? 0 : Math.PI);
      for (let k = 0; k < sg.items.length; k++) {
        const [nm, pid] = sg.items[k], pl = cfg.places[pid] || [0, 0], d = Math.round(Math.hypot(pl[0] - x, pl[1] - z));
        const txt = nm + ' ' + d + 'm';
        const key = 'sign_foghold_' + txt + '|';
        let sn = K.signs.find(v => v.key === key);
        if (!sn) { const tex = texSign(txt, '', 'foghold'); sn = { key, tex, batch: new GeoBatch(GEO.boxC), mat: signMat(key, tex, 0.28) }; K.signs.push(sn); }
        const yy = 2.38 - k * 0.34, sideOff = (k % 2 ? 1 : -1) * 0.42;
        // 指路板沿道路方向伸出（本地 X = 路向），上下错开
        sn.batch.add(x + ux * sideOff, yy, z + uz * sideOff, dirR, 1.5, 0.30, 0.05);
      }
      map.addBox(x - 0.12, 0, z - 0.12, x + 0.12, 2.8, z + 0.12, 'wood');
      stats.signs++;
    }
    // ⑥ 石墩（桥头 / 条带起点两侧）
    if (bi === 0 || bi === 8) {
      for (const tt of [-(w / 2 + 0.75), w / 2 + 0.75]) {
        const s = bi === 0 ? 1.6 : len - 1.6; const [x, z] = P(s, tt);
        if (cq.query(x, z, 0.3, 0.3, 0.2, 0.9)) continue;
        cq.addPlaced(x - 0.26, z - 0.26, x + 0.26, z + 0.26, 0.9);
        K.bollards.add(x, 0, z, 0.28, 0.62, 0.28, rnd() * 3, 0x8a8676);
        map.addBox(x - 0.24, 0, z - 0.24, x + 0.24, 0.62, z + 0.24, 'stone');
        stats.bollards++;
      }
    }
    // ⑦ 木栅栏（沼泽栈道前的引道两侧，短段）
    if (bi === 6) {
      for (const sg of [-1, 1]) {
        for (let s = len - 16; s < len - 2; s += 1.6) {
          const t = sg * (w / 2 + 0.55), [x, z] = P(s, t);
          if (cq.query(x, z, 0.16, 0.16, 0.2, 1.0) || !inIntervals(excl, s)) continue;
          K.rails.add(x, 0.425, z, 0.09, 0.85, 0.09, rot + Math.PI / 2, 0x5a4530);
          const [x2, z2] = P(s + 0.8, t); K.rails.add((x + x2) / 2, 0.55, (z + z2) / 2, 1.62, 0.07, 0.06, rot + Math.PI / 2, 0x5a4530);
          K.rails.add((x + x2) / 2, 0.26, (z + z2) / 2, 1.62, 0.07, 0.06, rot + Math.PI / 2, 0x5a4530);
          stats.railPosts += 0.5;
        }
      }
    }
  }
  // 桥头木门楼「忘川镇」
  if (frames.length) {
    const f0 = frames[0], s = 16, side = f0.w / 2 + 0.6;
    const A = f0.P(s, -side), B = f0.P(s, side), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], hgt = 3.9;
    let ok = true; for (const [x, z] of [A, B]) if (cq.query(x, z, 0.32, 0.32, 0.4, hgt)) ok = false;
    if (!ok) stats.gateSkips++;
    if (ok) {
      for (const [x, z] of [A, B]) { map.addBox(x - 0.2, 0, z - 0.2, x + 0.2, hgt, z + 0.2, 'wood'); cq.addPlaced(x - 0.2, z - 0.2, x + 0.2, z + 0.2, hgt); K.poles.add(x, 0, z, 0.2, hgt, 0.2, 0, 0x4a3524); }
      K.arms.add(mid[0], hgt - 0.02, mid[1], f0.w + side * 2 + 1.0, 0.3, 0.28, f0.rot + Math.PI / 2, null);
      const key = 'sign_foghold_忘川镇|FORGOTTEN RIVER TOWN';
      let sn = K.signs.find(v => v.key === key);
      if (!sn) { const tex = texSign('忘川镇', 'FORGOTTEN RIVER TOWN', 'foghold'); sn = { key, tex, batch: new GeoBatch(GEO.boxC), mat: signMat(key, tex, 0.4) }; K.signs.push(sn); }
      sn.batch.add(mid[0], hgt - 0.72, mid[1], f0.rot, 3.6, 0.78, 0.1);
      for (const t of [-1.15, 1.15]) { const [x, z] = f0.P(s, t); K.lanterns.add(x, hgt - 1.25, z, 1.15, 1.2, 1.15, 0); }
      const pl = new THREE.PointLight(0xff9a48, 11, 17, 2); pl.position.set(mid[0], hgt - 1.1, mid[1]); map.scene.add(pl); K.lights.push(pl);
      stats.gates++;
    }
  }
}

/* ═══════════════════════════ 总入口 ═══════════════════════════ */
export const RoadPro = {
  version: ROADPRO_VERSION,
  /** 在 MapManager.setup 中 TerrainPro.build 之后调用（physics.init 之前）：道路面 / 标线 / 贴花 / 道具 / 碰撞盒全部就位 */
  build(map, def) {
    const id = def && def.id;
    const style = id === 'harbor' ? 'harbor' : id === 'space' ? 'space' : id === 'foghold' ? 'foghold' : null;
    const stats = { style, roads: 0, roadLen: 0, curbs: 0, dashes: 0, manholes: 0, drains: 0, patches: 0, cracks: 0, puddles: 0, oil: 0, tires: 0, arrows: 0, texts: 0, cross: 0, bumps: 0, lamps: 0, lights: 0, lanternLights: 0, signs: 0, signSkips: 0, gateSkips: 0, gates: 0, bollards: 0, railPosts: 0, rails: 0, moss: 0, leaves: 0, belts: 0, fogCut: 0 };
    if (!style) return { stats, group: null };
    const group = new THREE.Group(); group.name = 'roadpro_' + id;
    const K = makeKit(style), cq = makeColQuery(map);
    map.scene.add(group);
    try {
      if (style === 'foghold') {
        buildFog(K, map, cq, stats);
      } else {
        const cfg = NET[style];
        const mkFrame = (rd) => { const dx = rd.bx - rd.ax, dz = rd.bz - rd.az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len; return { P: (s, t) => [rd.ax + ux * s - uz * t, rd.az + uz * s + ux * t], len, w: rd.w, rot: Math.atan2(-uz, ux), ux, uz }; };
        const frames = cfg.roads.map(r => mkFrame(r));
        // 逐条建：路面 = 自身区间 减去（与更早道路的交叉口矩形）；更早道路在交叉口处已铺满
        for (let i = 0; i < cfg.roads.length; i++) {
          const rd = cfg.roads[i];
          const cuts = [];
          for (let j = 0; j < i; j++) {
            const o = cfg.roads[j];   // 轴对齐：两矩形相交 = 交叉口
            const ax0 = Math.min(rd.ax, rd.bx) - rd.w / 2, ax1 = Math.max(rd.ax, rd.bx) + rd.w / 2, az0 = Math.min(rd.az, rd.bz) - rd.w / 2, az1 = Math.max(rd.az, rd.bz) + rd.w / 2;
            const ox0 = Math.min(o.ax, o.bx) - o.w / 2, ox1 = Math.max(o.ax, o.bx) + o.w / 2, oz0 = Math.min(o.az, o.bz) - o.w / 2, oz1 = Math.max(o.az, o.bz) + o.w / 2;
            const ix0 = Math.max(ax0, ox0), ix1 = Math.min(ax1, ox1), iz0 = Math.max(az0, oz0), iz1 = Math.min(az1, oz1);
            if (ix1 <= ix0 || iz1 <= iz0) continue;
            if (rd.az === rd.bz) cuts.push([ix0 - rd.ax, ix1 - rd.ax]);   // 横向路：按 x
            else cuts.push([iz0 - rd.az, iz1 - rd.az]);                   // 纵向路：按 z
          }
          // 碰撞体净空裁剪：在 1.0m 网格上检查「路面中心带」是否被占（占 → 断开）
          const f = frames[i], band = rd.w * 0.5 - 0.25; let st = -1;
          for (let s = 0; s <= f.len + 0.01; s += 1.0) {
            const [x, z] = f.P(s, 0);
            const hx = Math.abs(f.ux) > 0.5 ? 0.5 : band, hz = Math.abs(f.uz) > 0.5 ? 0.5 : band;
            const blk = !!cq.query(x, z, hx, hz, 0.45, 2.4) && s > 0 && s < f.len;
            if (blk && st < 0) st = s; if (!blk && st >= 0) { cuts.push([st - 0.5, s - 0.5]); st = -1; }
          }
          if (st >= 0) cuts.push([st - 0.5, f.len]);
          const excl = subtractIntervals([[0, f.len]], cuts);
          stats.cut = (stats.cut || 0) + (f.len - excl.reduce((a, [p, q]) => a + q - p, 0));
          const frame = buildRoad(K, map, cq, cfg, rd, excl, stats);
          frame.excl = excl; frames[i] = frame; stats.roads++;
        }
        // 入口龙门架
        for (const gt of (cfg.gates || [])) {
          const rd = cfg.roads.find(r => r.id === gt.road); if (!rd) continue;
          const fi = cfg.roads.indexOf(rd);
          if (frames[fi] && inIntervals(frames[fi].excl, gt.s)) buildGate(K, map, cq, cfg, frames[fi], gt, stats);
        }
        // 防撞柱（黄黑 / 红白相间：单实例色）
        const bcol = style === 'harbor' ? 0xd8a83a : 0xdcdcd4, bcol2 = style === 'harbor' ? 0x2e3136 : 0xc23a26;
        for (let i = 0; i < (cfg.bollards || []).length; i++) {
          const b = cfg.bollards[i];
          if (cq.query(b.x, b.z, 0.34, 0.34, 0.3, 1.1)) continue;
          cq.addPlaced(b.x - 0.17, b.z - 0.17, b.x + 0.17, b.z + 0.17, 1.0);
          const hex = i % 2 ? bcol : bcol2;
          K.bollards.add(b.x, 0, b.z, 0.17, 0.92, 0.17, 0, hex);
          K.bollards.add(b.x, 0.62, b.z, 0.175, 0.12, 0.175, 0, style === 'harbor' ? 0x1b1c1e : 0xf0f0ea);
          map.addBox(b.x - 0.16, 0, b.z - 0.16, b.x + 0.16, 0.95, b.z + 0.16, style === 'harbor' ? 'metal' : 'concrete');
          stats.bollards++;
        }
      }
    } catch (e) { console.error('[roadpro] build error', e && e.stack || e); }
    // ────────── 合批 → 场景 ──────────
    const add = (m) => { if (m) { group.add(m); } return m; };
    add(K.surface.mesh(matSurface(style), 'rp_surface'));
    add(K.white.mesh(matPaint(style === 'harbor' ? 0xd8d8cc : 0xe4dec8), 'rp_paint_white'));
    add(K.yellow.mesh(matPaint(style === 'harbor' ? 0xdcae2c : 0xe4b41a), 'rp_paint_yellow'));
    for (const key in K.decals) {
      const op = key === 'puddle' ? 0.92 : key === 'dust' ? 0.9 : key === 'tire' ? 0.8 : key === 'patch' ? 0.9 : 1;
      const mat = TEX[key] ? matDecal(key, { opacity: op }) : (() => { const m = ecMat('rp_dec_txt_' + style + '_' + key, () => new THREE.MeshStandardMaterial({ map: texText(key, style), transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); return m; })();
      add(K.decals[key].mesh(mat, 'rp_dec_' + key, false));
    }
    add(K.curbs.build(group)); add(K.curbWarn.build(group)); add(K.poles.build(group)); add(K.arms.build(group)); add(K.heads.build(group)); add(K.lanterns.build(group)); add(K.bollards.build(group)); add(K.signPoles.build(group)); add(K.rails.build(group));
    for (const s of K.signs) add(s.batch.build(s.mat, 'rp_sign'));
    stats.lights = K.lights.length;
    stats.signsTex = K.signs.length;
    // 统计修正：护栏 rails 计数已在 buildRoad 处理；三角面 / draw call 估算
    const r = { stats, group, lights: K.lights, version: ROADPRO_VERSION };
    map.roadRt = r;
    return r;
  },
};

export default RoadPro;
