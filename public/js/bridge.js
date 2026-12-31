/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v4.18 · bridge.js —— 「星港跨海大桥」 + 彼岸岛 · 雾隐岛（Far Island）
 *  · 320m 双塔斜拉跨海大桥：东岬灯塔旁引桥 → 双塔斜拉桥面（y=8m）→ 彼岸岛桥头
 *  · 第二座岛「雾隐岛」：椭圆有机岛形 + 自带 SDF（farSDF）→ 可站立的岛面碰撞盒
 *  · 岛上 7 处剧情地标：桥头哨所 / 忘川镇（渔村）/ 潮汐修道院 / 沉没档案馆 / 试炼竞技场 / 断桥试炼 / 观星台 / 深渊之门（隐藏）
 *  · 导出给 map.js：farSDF / extraSDF（约束玩家活动范围：主岛 ∪ 桥廊 ∪ 雾隐岛）
 *  · 导出给 quest.js：PLACES（各地标坐标）/ BRIDGE / FAR
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const _smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };

/* ─────────────── 几何参数 ─────────────── */
export const BRIDGE = { z: -266, x0: 650, x1: 980, ramp: 56, yTop: 8.0, halfW: 8.25, towers: [760, 880], pylonH: 56 };
BRIDGE.deckX0 = BRIDGE.x0 + BRIDGE.ramp;        // 706
BRIDGE.deckX1 = BRIDGE.x1 - BRIDGE.ramp;        // 924
BRIDGE.landX0 = 486;                            // 主岛一侧引桥起点（主岛地面碰撞盒边缘 500 附近）

// 雾隐岛（第二座岛）：椭圆 + 2 岬角 + 2 海湾（有机轮廓）
export const FAR = {
  cx: 1180, cz: -300, rx: 220, rz: 170, water: -0.75,
  capes: [{ x: 1250, z: -402, r: 70 }, { x: 1296, z: -206, r: 62 }],
  bays: [{ x: 1010, z: -356, r: 46 }, { x: 1108, z: -146, r: 40 }],
};

export function farSDF(x, z) {
  const qx = (x - FAR.cx) / FAR.rx, qz = (z - FAR.cz) / FAR.rz;
  const q = Math.hypot(qx, qz);
  let d = (q - 1) * Math.min(FAR.rx, FAR.rz);
  for (const c of FAR.capes) d = _smin(d, Math.hypot(x - c.x, z - c.z) - c.r, 34);
  for (const b of FAR.bays) d = Math.max(d, -(Math.hypot(x - b.x, z - b.z) - b.r) * 0.9);   // 海湾（只做轮廓凹湾）
  return d;
}

// 桥廊（引桥 + 桥面 + 桥头）允许区：矩形 SDF（<0 在廊内）
export function corridorSDF(x, z) {
  const minX = BRIDGE.landX0, maxX = BRIDGE.x1 + 10, minZ = BRIDGE.z - 15, maxZ = BRIDGE.z + 15;
  const dx = Math.max(minX - x, x - maxX), dz = Math.max(minZ - z, z - maxZ);
  return Math.max(dx, dz);
}

// 主岛之外「额外允许活动区」的 SDF = min(桥廊, 雾隐岛)
export function extraSDF(x, z) { return Math.min(corridorSDF(x, z), farSDF(x, z)); }

/* ─────────────── 雾隐岛地标坐标（quest.js 复用） ─────────────── */
export const PLACES = {
  bridgeStart: { x: 650, y: 0, z: BRIDGE.z },                 // 主岛桥头引桥
  bridgeMid: { x: 815, y: 8, z: BRIDGE.z },                   // 桥面中点（封锁线）
  gate: { x: 990, y: 0, z: BRIDGE.z + 4 },                    // 桥头哨所
  town: { x: 1040, y: 0, z: -222 },                           // 忘川镇（渔村）
  townPier: { x: 1004, y: 0, z: -268 },                       // 渔港栈桥
  abbey: { x: 1118, y: 0, z: -392 },                          // 潮汐修道院（正门）
  abbeyRoof: { x: 1118, y: 3.4, z: -392 },                    // 修道院屋顶祭坛
  abbeyStep: { x: 1118, y: 1.7, z: -376 },                    // 修道院前石阶（二段跳才能上）
  abbeyCrypt: { x: 1118, y: 0, z: -410 },                     // 修道院后侧地宫入口（影步奖励）
  archive: { x: 1258, y: 0, z: -232 },                        // 沉没档案馆
  arena: { x: 1245, y: 0, z: -362 },                          // 试炼竞技场（中心）
  arenaGate: { x: 1245, y: 0, z: -334 },                      // 竞技场入口
  gapA: { x: 1325, y: 8, z: -345 },                           // 断桥试炼 · 起跳台
  gapB: { x: 1349, y: 8, z: -345 },                           // 断桥试炼 · 对岸（需冲刺）
  star: { x: 1348, y: 8, z: -286 },                           // 观星台（顶）
  starBase: { x: 1348, y: 0, z: -286 },                       // 观星台（地面）
  abyss: { x: 1180, y: 0, z: -166 },                          // 深渊之门（隐藏）
  hermit: { x: 1016, y: 0, z: -296 },                         // 无名守桥人的窝棚（隐藏 NPC）
};

/* ─────────────── 材质 ─────────────── */
function makeMats() {
  return {
    deck: new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.92, metalness: 0.06 }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.95, metalness: 0.02 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8d98a6, roughness: 0.42, metalness: 0.75 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x3a434f, roughness: 0.5, metalness: 0.7 }),
    cable: new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.72 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffe6ae }),
    neonC: new THREE.MeshBasicMaterial({ color: 0x4be6ff }),
    neonP: new THREE.MeshBasicMaterial({ color: 0xff3d9a }),
    beacon: new THREE.MeshBasicMaterial({ color: 0xff4a3d }),
    stone: new THREE.MeshStandardMaterial({ color: 0x4b5568, roughness: 0.86, metalness: 0.05 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x2c3342, roughness: 0.9, metalness: 0.04 }),
    stoneWet: new THREE.MeshStandardMaterial({ color: 0x3a4756, roughness: 0.6, metalness: 0.1 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.88, metalness: 0.02 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x2f4a56, roughness: 0.7, metalness: 0.15 }),
    roofRed: new THREE.MeshStandardMaterial({ color: 0x6b2f2a, roughness: 0.75, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0d1a24, roughness: 0.2, metalness: 0.6, emissive: 0x0b3d55, emissiveIntensity: 0.9 }),
    win: new THREE.MeshBasicMaterial({ color: 0x8fe3ff }),
    winWarm: new THREE.MeshBasicMaterial({ color: 0xffc77a }),
    ground: new THREE.MeshStandardMaterial({ color: 0x26352f, roughness: 1.0, metalness: 0.0 }),
    sand: new THREE.MeshStandardMaterial({ color: 0x8b8163, roughness: 1.0, metalness: 0.0 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x2c333c, roughness: 0.95, metalness: 0.02 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x1f3a2c, roughness: 0.95 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a44a, roughness: 0.3, metalness: 0.85, emissive: 0x3a2a08, emissiveIntensity: 0.6 }),
    portal: new THREE.MeshBasicMaterial({ color: 0x7b4bff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  };
}

/* ─────────────── 小工具 ─────────────── */
function boxMesh(g, mat, x0, x1, y0, y1, z0, z1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
function signTexture(text, color = '#4be6ff', bg = 'rgba(6,12,22,.92)', w = 512, h = 96) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = color; x.lineWidth = 4; x.strokeRect(4, 4, w - 8, h - 8);
  x.font = `bold ${Math.floor(h * 0.56)}px "Noto Sans SC","Microsoft YaHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 18; x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signMesh(g, text, x, y, z, ry, w = 10, h = 1.9, color = '#4be6ff') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(text, color), transparent: true, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m;
}
// 沿 X 方向的斜坡（视觉 + Rapier rampCol）：从 (x0,y0) 到 (x1,y1)，z 中心 zc，半宽(hz) hw，厚 T
function rampX(map, g, mat, x0, y0, x1, y1, zc, hw, T = 0.5) {
  const L = Math.hypot(x1 - x0, y1 - y0), th = Math.atan2(y1 - y0, x1 - x0);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const nx = -Math.sin(th), ny = Math.cos(th);      // 法线
  const cx = mx - nx * T / 2, cy = my - ny * T / 2;
  const qz = Math.sin(th / 2), qw = Math.cos(th / 2);
  map.rampCols.push({ x: cx, y: cy, z: zc, hx: L / 2, hy: T / 2, hz: hw, qx: 0, qy: 0, qz, qw });
  const m = new THREE.Mesh(new THREE.BoxGeometry(L, T, hw * 2), mat);
  m.position.set(cx, cy, zc); m.rotation.z = th; m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
// 沿 Z 方向的斜坡：从 (z0,y0) 到 (z1,y1)，x 中心 xc，半宽 hw
function rampZ(map, g, mat, z0, y0, z1, y1, xc, hw, T = 0.5) {
  // 沿 Z 方向的斜坡（z0→z1 可上可下）：绕 X 轴旋转 a，Rx(a)·(0,1,0)=(0,cos a,sin a) 为法线
  const dz = z1 - z0, L = Math.hypot(dz, y1 - y0), th = Math.atan2(y1 - y0, Math.abs(dz));
  const sgn = dz >= 0 ? 1 : -1;                    // 上升方向：朝 +z（sgn=1）则 a=-th；朝 -z（sgn=-1）则 a=+th
  const a = -sgn * th, ny = Math.cos(a), nz = Math.sin(a);
  const mz = (z0 + z1) / 2, my = (y0 + y1) / 2;
  const cz = mz - nz * T / 2, cy = my - ny * T / 2;
  const qx = Math.sin(a / 2), qw = Math.cos(a / 2);
  map.rampCols.push({ x: xc, y: cy, z: cz, hx: hw, hy: T / 2, hz: L / 2, qx, qy: 0, qz: 0, qw });
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, T, L), mat);
  m.position.set(xc, cy, cz); m.rotation.x = a; m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
function tree(g, M, x, z, s = 1) {
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.32 * s, 2.6 * s, 6), M.wood); tr.position.set(x, 1.3 * s, z); g.add(tr);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry((1.9 - i * 0.42) * s, 2.2 * s, 7), M.leaf);
    c.position.set(x, (2.8 + i * 1.25) * s, z); c.castShadow = true; g.add(c);
  }
}
// 雾隐岛上的「哥特/潮汐」小楼：实体碰撞盒 + 屋顶 + 发光窗带
function gothHouse(map, g, M, cx, cz, w, d, h, opt = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const wallM = opt.wall || M.stone;
  boxMesh(g, wallM, x0, x1, 0, h, z0, z1);
  map.addBox(x0, 0, z0, x1, h, z1, 'concrete');
  // 屋顶（四坡：金字塔 / 双坡）
  const roofM = opt.roof || M.roof;
  if (opt.flat) { boxMesh(g, M.stoneDark, x0 - 0.3, x1 + 0.3, h, h + 0.35, z0 - 0.3, z1 + 0.3); }
  else {
    const c = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * 1.06, opt.roofH || 3.2, 4), roofM);
    c.position.set(cx, h + (opt.roofH || 3.2) / 2, cz); c.rotation.y = Math.PI / 4; c.castShadow = true; g.add(c);
  }
  // 发光窗（两面）
  const rows = Math.max(1, Math.floor(h / 3));
  for (let r = 0; r < rows; r++) for (let k = 0; k < Math.max(2, Math.floor(w / 3.2)); k++) {
    const wx = x0 + (k + 0.5) * (w / Math.max(2, Math.floor(w / 3.2)));
    const wy = 1.8 + r * 2.6;
    if (wy > h - 1) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.5, 0.08), (k + r) % 3 === 0 ? M.winWarm : M.win);
    m.position.set(wx, wy, z1 + 0.05); g.add(m);
    const m2 = m.clone(); m2.position.z = z0 - 0.05; g.add(m2);
  }
}

/* ══════════════════════════ 主构建 ══════════════════════════ */
export function buildBridge(map) {
  const scene = map.scene;
  const g = new THREE.Group(); g.name = 'bridge_far'; scene.add(g);
  const M = makeMats();
  const blinkers = [];
  const B = BRIDGE, ZC = B.z, HW = B.halfW;

  /* ───────── 1. 主岛一侧：引桥地面（把东岬纳入可站立区，一路铺到桥头） ───────── */
  for (const [xa, xb] of [[486, 540], [540, 596], [596, B.x0 + 6]]) {
    map.addBox(xa, -1.2, ZC - 16, xb, 0, ZC + 16, 'concrete');
    boxMesh(g, M.asphalt, xa, xb, -0.02, 0.02, ZC - 10, ZC + 10);
    boxMesh(g, M.rock, xa, xb, -3.5, -0.4, ZC - 16, ZC - 12);
    boxMesh(g, M.rock, xa, xb, -3.5, -0.4, ZC + 12, ZC + 16);
  }
  // 引桥两侧护栏（矮墙）
  for (const sz of [-1, 1]) {
    map.addBox(486, 0, ZC + sz * 10.6 - 0.25, B.x0, 0.95, ZC + sz * 10.6 + 0.25, 'concrete');
    boxMesh(g, M.steelDark, 486, B.x0, 0, 0.95, ZC + sz * 10.6 - 0.25, ZC + sz * 10.6 + 0.25);
  }
  signMesh(g, '星港跨海大桥  ✦  STAR HARBOR BRIDGE', 560, 4.2, ZC - 10.2, 0, 15, 2.2, '#4be6ff');

  /* ───────── 2. 跨海大桥主体 ───────── */
  // 上桥斜坡（0 → 8m）
  rampX(map, g, M.deck, B.x0, 0, B.deckX0, B.yTop, ZC, HW, 1.1);
  // 平直桥面（706 → 924，y=8）
  map.addBox(B.deckX0, B.yTop - 1.1, ZC - HW, B.deckX1, B.yTop, ZC + HW, 'metal');
  boxMesh(g, M.deck, B.deckX0, B.deckX1, B.yTop - 1.1, B.yTop - 0.04, ZC - HW, ZC + HW);
  boxMesh(g, M.asphalt, B.deckX0, B.deckX1, B.yTop - 0.04, B.yTop + 0.01, ZC - 6.6, ZC + 6.6);
  // 车道虚线 + 中央双黄线（InstancedMesh）
  { const n = 26, im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: 0xdfe8f2 }), n * 2);
    const o = new THREE.Object3D(); let k = 0;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { o.position.set(B.deckX0 + 4 + i * ((B.deckX1 - B.deckX0 - 8) / (n - 1)), B.yTop + 0.03, ZC + s * 2.6); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); }
    g.add(im);
    boxMesh(g, new THREE.MeshBasicMaterial({ color: 0xf2c14a }), B.deckX0, B.deckX1, B.yTop + 0.012, B.yTop + 0.03, ZC - 0.09, ZC + 0.09);
    boxMesh(g, new THREE.MeshBasicMaterial({ color: 0xf2c14a }), B.deckX0, B.deckX1, B.yTop + 0.012, B.yTop + 0.03, ZC - 0.36, ZC - 0.2);
  }
  // 下桥斜坡（8 → 0）
  rampX(map, g, M.deck, B.deckX1, B.yTop, B.x1, 0, ZC, HW, 1.1);
  // 桥面两侧护栏（矮墙 1.15m，防坠落）
  for (const sz of [-1, 1]) {
    const z0 = ZC + sz * HW - 0.22, z1 = ZC + sz * HW + 0.22;
    map.addBox(B.deckX0, B.yTop, z0, B.deckX1, B.yTop + 1.15, z1, 'metal');
    boxMesh(g, M.steel, B.deckX0, B.deckX1, B.yTop, B.yTop + 1.15, z0, z1);
    boxMesh(g, sz < 0 ? M.neonC : M.neonP, B.deckX0, B.deckX1, B.yTop + 1.08, B.yTop + 1.16, z0 - 0.02, z1 + 0.02);
    // 坡道护栏（斜坡碰撞板：与桥面同斜率、抬高 0.9m）
    for (const [xa, ya, xb, yb] of [[B.x0, 0, B.deckX0, B.yTop], [B.deckX1, B.yTop, B.x1, 0]]) {
      const L = Math.hypot(xb - xa, yb - ya), th = Math.atan2(yb - ya, xb - xa), T = 0.22, h = 0.62;
      const mx = (xa + xb) / 2, my = (ya + yb) / 2 - Math.cos(th) * (-h), zc = ZC + sz * (HW + 0.2);
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, 1.15, T), M.steel);
      m.position.set(mx + Math.sin(th) * h, my, zc); m.rotation.z = th; g.add(m);
      map.rampCols.push({ x: mx + Math.sin(th) * h, y: my, z: zc, hx: L / 2, hy: 0.575, hz: T / 2, qx: 0, qy: 0, qz: Math.sin(th / 2), qw: Math.cos(th / 2) });
    }
  }
  // 桥塔（双塔斜拉）+ 斜拉索 + 桥墩
  for (const tx of B.towers) {
    for (const sz of [-1, 1]) {
      const zc = ZC + sz * (HW + 1.4);
      map.addBox(tx - 1.5, B.yTop - 1.2, zc - 1.5, tx + 1.5, B.pylonH, zc + 1.5, 'metal');
      boxMesh(g, M.steel, tx - 1.3, tx + 1.3, B.yTop - 1.2, B.pylonH, zc - 1.3, zc + 1.3);
      boxMesh(g, M.steelDark, tx - 1.5, tx + 1.5, B.yTop - 1.4, B.yTop, zc - 1.5, zc + 1.5);
      // 航标灯
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), M.beacon); b.position.set(tx, B.pylonH + 0.8, zc); g.add(b);
    }
    // 横梁
    for (const by of [B.pylonH - 4, B.pylonH * 0.62, B.yTop + 14]) {
      boxMesh(g, M.steelDark, tx - 1.1, tx + 1.1, by, by + 2.2, ZC - HW - 1.4, ZC + HW + 1.4);
    }
    // 斜拉索（两侧扇形）
    { const pts = []; const top = B.pylonH - 5;
      for (const sz of [-1, 1]) { const zt = ZC + sz * (HW + 1.4);
        for (const off of [-72, -54, -36, -18, 18, 36, 54, 72]) {
          const ax = clamp(tx + off, B.deckX0 + 1, B.deckX1 - 1);
          pts.push(new THREE.Vector3(tx, top, zt), new THREE.Vector3(ax, B.yTop + 1.2, ZC + sz * (HW - 0.2)));
          pts.push(new THREE.Vector3(tx, top, zt), new THREE.Vector3(ax, B.yTop + 1.2, ZC + sz * (HW - 0.2)));
          pts.push(new THREE.Vector3(tx, top - 0.01, zt), new THREE.Vector3(ax, B.yTop + 1.2, ZC + sz * (HW - 0.2)));
        } }
      const geo = new THREE.BufferGeometry().setFromPoints(pts); g.add(new THREE.LineSegments(geo, M.cable));
    }
    // 桥墩（伸到海面下）
    for (const sz of [-1, 1]) boxMesh(g, M.stone, tx - 2.6, tx + 2.6, -4, B.yTop - 1.1, ZC + sz * (HW - 1.6) - 2.6, ZC + sz * (HW - 1.6) + 2.6);
    boxMesh(g, M.stone, tx - 2.2, tx + 2.2, -4, B.yTop - 1.1, ZC - 2.4, ZC + 2.4);
  }
  // 引桥/桥面路灯（发光球 + 杆）
  { const poleM = M.steelDark;
    for (let x = B.x0 + 14; x < B.x1 - 6; x += 26) {
      let y = 0;
      if (x >= B.deckX0 && x <= B.deckX1) y = B.yTop; else if (x > B.x0 && x < B.deckX0) y = B.yTop * (x - B.x0) / B.ramp; else if (x > B.deckX1) y = B.yTop * (B.x1 - x) / B.ramp;
      for (const sz of [-1, 1]) {
        const zc = ZC + sz * (HW - 0.5);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.4, 6), poleM); pole.position.set(x, y + 2.7, zc); g.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.2), poleM); arm.position.set(x, y + 5.4, zc - sz * 1.0); g.add(arm);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M.lamp); lamp.position.set(x, y + 5.25, zc - sz * 2.0); g.add(lamp);
      }
    }
  }
  // 桥头牌楼（桥中点：黑曜封锁线「检查站」）+ 霓虹招牌
  signMesh(g, '星港跨海大桥', 760, B.yTop + 12.5, ZC - 2, 0, 12, 1.8, '#4be6ff');
  signMesh(g, '彼岸 · 雾隐岛  FOGHOLD', 930, B.yTop + 10.5, ZC + 2, Math.PI, 12, 1.8, '#ff3d9a');

  /* ───────── 3. 雾隐岛地面 ───────── */
  // 岛面碰撞（顶面 y=0）+ 视觉多边形（farSDF 采样，外扩沙滩/礁石裙边）
  map.addBox(952, -2, -478, 1412, 0, -122, 'sand');
  {
    const poly = (delta) => { const pts = []; const N = 200;
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; let r = 0;
        // 沿极角二分求边界（以椭圆参数化近似）
        let lo = 0, hi = 600; const cx = FOR_RAY(a).x, cz = FOR_RAY(a).z;
        for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; if (farSDF(FAR.cx + cx * m, FAR.cz + cz * m) < 0) lo = m; else hi = m; }
        r = lo + delta; pts.push(new THREE.Vector2(FAR.cx + cx * r, -(FAR.cz + cz * r))); }
      return pts; };
    const mk = (pts, mat, y) => { const sh = new THREE.Shape(pts); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; g.add(m); return m; };
    mk(poly(40), M.rock, -0.55);
    mk(poly(14), M.sand, -0.08);
    const gm = mk(poly(0), M.ground, 0.01);
    // 岛内道路（石板路：桥头 → 镇 → 修道院 / 档案馆 / 竞技场，装饰用平面条带）
    const belt = (ax, az, bx, bz, w, mat = M.stoneWet) => {
      const L = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.PlaneGeometry(L, w), mat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(bz - az, bx - ax); m.position.set((ax + bx) / 2, 0.03, (az + bz) / 2); g.add(m);
    };
    belt(990, -262, 1040, -222, 6); belt(1040, -222, 1118, -392, 5); belt(1040, -222, 1258, -232, 5);
    belt(1258, -232, 1245, -334, 5); belt(1245, -334, 1245, -362, 8);
    belt(1258, -232, 1348, -286, 4.5); belt(1245, -362, 1325, -345, 4.5);
    belt(1118, -392, 1180, -166, 4); belt(1040, -222, 1016, -296, 4);
  }

  /* ───────── 4. 地标建筑 ───────── */
  // 4.1 桥头哨所（收费亭 + 关卡门 + 探照灯）
  {
    const zc = ZC, x = 990;
    for (const sz of [-1, 1]) { boxMesh(g, M.stone, x - 1.2, x + 1.2, 0, 7.5, zc + sz * 10 - 1.2, zc + sz * 10 + 1.2); map.addBox(x - 1.2, 0, zc + sz * 10 - 1.2, x + 1.2, 7.5, zc + sz * 10 + 1.2, 'concrete'); }
    boxMesh(g, M.steelDark, x - 1.5, x + 1.5, 7.5, 9.2, zc - 11.4, zc + 11.4);
    boxMesh(g, M.neonC, x - 1.6, x + 1.6, 7.4, 7.62, zc - 11.2, zc + 11.2);
    boxMesh(g, M.stone, x + 2.5, x + 7.5, 0, 3.4, zc + 11.2, zc + 16); map.addBox(x + 2.5, 0, zc + 11.2, x + 7.5, 3.4, zc + 16, 'concrete');
    boxMesh(g, M.winWarm, x + 4.2, x + 6.8, 1.1, 2.2, zc + 11.12, zc + 11.3);
    signMesh(g, '雾隐岛检查站', x - 1.7, 5.0, zc + 1, -Math.PI / 2, 7, 1.4, '#ffd84d');
    // 闸杆（红白）—— 装饰
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 13), new THREE.MeshStandardMaterial({ color: 0xd94a3d, roughness: 0.6 }));
    bar.position.set(x + 3, 1.15, zc - 4.5); g.add(bar);
  }
  // 4.2 忘川镇（渔村：6 间屋 + 栈桥 + 码头灯）
  {
    const t = PLACES.town;
    gothHouse(map, g, M, t.x - 18, t.z - 4, 10, 8, 5.4, { roof: M.roofRed, roofH: 2.8 });
    gothHouse(map, g, M, t.x - 4, t.z + 14, 9, 9, 6.2, { roof: M.roof });
    gothHouse(map, g, M, t.x + 16, t.z + 6, 11, 8, 5.0, { roof: M.roofRed, roofH: 3.0 });
    gothHouse(map, g, M, t.x + 20, t.z - 14, 8, 8, 6.8, { roof: M.roof });
    gothHouse(map, g, M, t.x - 20, t.z + 16, 8, 7, 4.6, { roof: M.roof, roofH: 2.6 });
    gothHouse(map, g, M, t.x + 2, t.z - 18, 12, 7, 6.0, { roof: M.roofRed, flat: true });
    // 栈桥（伸进海湾）
    boxMesh(g, M.wood, t.x - 32, t.x - 26, 0.2, 0.5, -280, -252); map.addBox(t.x - 32, 0, -280, t.x - 26, 0.5, -252, 'wood');
    for (let z = -278; z <= -254; z += 6) { boxMesh(g, M.wood, t.x - 33, t.x - 25.6, 0.5, 1.15, z - 0.2, z + 0.2); }
    signMesh(g, '忘川镇', t.x + 2, 5.2, t.z - 22, 0, 6, 1.5, '#ffd84d');
    for (let i = 0; i < 4; i++) tree(g, M, t.x - 34 + i * 22, t.z + 22 - (i % 2) * 40, 0.9 + (i % 2) * 0.25);
  }
  // 4.3 潮汐修道院（主堂 3.4m 平顶 + 前石阶 1.7m + 钟楼 18m + 后侧地宫入口）
  {
    const A = PLACES.abbey;
    const x0 = A.x - 13, x1 = A.x + 13, z0 = A.z - 9, z1 = A.z + 9;
    boxMesh(g, M.stone, x0, x1, 0, 3.4, z0, z1); map.addBox(x0, 0, z0, x1, 3.4, z1, 'concrete');
    boxMesh(g, M.stoneDark, x0 - 0.5, x1 + 0.5, 3.4, 3.75, z0 - 0.5, z1 + 0.5);   // 女儿墙
    map.addBox(x0 - 0.5, 3.4, z0 - 0.5, x1 + 0.5, 3.75, z0, 'concrete');
    map.addBox(x0 - 0.5, 3.4, z1, x1 + 0.5, 3.75, z1 + 0.5, 'concrete');
    map.addBox(x0 - 0.5, 3.4, z0, x0, 3.75, z1, 'concrete');
    map.addBox(x1, 3.4, z0, x1 + 0.5, 3.75, z1, 'concrete');
    // 前石阶（1.7m —— 需要二段跳）
    boxMesh(g, M.stoneWet, A.x - 4, A.x + 4, 0, 1.7, z1 + 0.6, z1 + 7.6); map.addBox(A.x - 4, 0, z1 + 0.6, A.x + 4, 1.7, z1 + 7.6, 'concrete');
    // 钟楼（实心塔）
    boxMesh(g, M.stone, x1 - 6, x1, 0, 18, z0, z0 + 6); map.addBox(x1 - 6, 0, z0, x1, 18, z0 + 6, 'concrete');
    boxMesh(g, M.stoneDark, x1 - 6.8, x1 + 0.8, 18, 19.2, z0 - 0.8, z0 + 6.8);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.8, 7, 4), M.roof); cone.position.set(x1 - 3, 22.5, z0 + 3); cone.rotation.y = Math.PI / 4; g.add(cone);
    // 钟（铜色 + 发光钟面）
    const bell = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), M.gold); bell.position.set(x1 - 3, 17.4, z0 + 3); g.add(bell);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.9, 20), M.win); clock.position.set(x1 - 3, 20.2, z0 - 0.85); g.add(clock);
    // 主堂哥特窗 + 正门
    for (let k = 0; k < 5; k++) { const wx = x0 + 3 + k * 5.2; boxMesh(g, M.win, wx - 0.6, wx + 0.6, 1.1, 2.9, z1 + 0.05, z1 + 0.12); boxMesh(g, M.win, wx - 0.6, wx + 0.6, 1.1, 2.9, z0 - 0.12, z0 - 0.05); }
    boxMesh(g, M.wood, A.x - 1.8, A.x + 1.8, 0, 2.9, z1 + 0.06, z1 + 0.16);
    signMesh(g, '潮汐修道院', A.x, 3.1, z1 + 0.3, 0, 7, 1.3, '#7be0ff');
    // 屋顶祭坛（任务目标：潮汐之钥·上）
    boxMesh(g, M.stoneDark, A.x - 1.2, A.x + 1.2, 3.75, 4.6, A.z - 1.2, A.z + 1.2); map.addBox(A.x - 1.2, 3.75, A.z - 1.2, A.x + 1.2, 4.6, A.z + 1.2, 'concrete');
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), M.neonC); orb.position.set(A.x, 5.4, A.z); g.add(orb);
    // 后侧地宫入口（一个小石屋 + 暗门门框）
    boxMesh(g, M.stoneDark, A.x - 4, A.x + 4, 0, 3.0, A.z - 22, A.z - 14); map.addBox(A.x - 4, 0, A.z - 22, A.x + 4, 3.0, A.z - 14, 'concrete');
    boxMesh(g, new THREE.MeshBasicMaterial({ color: 0x0a0e14 }), A.x - 1.3, A.x + 1.3, 0, 2.3, A.z - 14.06, A.z - 13.98);
    signMesh(g, '地宫', A.x, 2.6, A.z - 13.9, 0, 2.4, 0.8, '#9a7bff');
  }
  // 4.4 沉没档案馆（半沉石楼 + 列柱门廊 + 招牌）
  {
    const R = PLACES.archive;
    const x0 = R.x - 11, x1 = R.x + 11, z0 = R.z - 8, z1 = R.z + 8;
    boxMesh(g, M.stoneWet, x0, x1, 0, 9.5, z0, z1); map.addBox(x0, 0, z0, x1, 9.5, z1, 'concrete');
    boxMesh(g, M.stoneDark, x0 - 0.4, x1 + 0.4, 9.5, 10.1, z0 - 0.4, z1 + 0.4);
    for (let k = 0; k < 4; k++) { const cx = x0 + 2 + k * 5.6; boxMesh(g, M.stone, cx - 0.5, cx + 0.5, 0, 3.4, z1 + 6, z1 + 7); map.addBox(cx - 0.5, 0, z1 + 6, cx + 0.5, 3.4, z1 + 7, 'concrete'); }
    boxMesh(g, M.stone, x0, x1, 3.4, 4.2, z1 + 5.6, z1 + 7.4);
    for (let k = 0; k < 6; k++) { const wx = x0 + 2 + k * 3.6; boxMesh(g, M.winWarm, wx - 0.7, wx + 0.7, 1.2, 3.0, z1 + 0.04, z1 + 0.12); }
    boxMesh(g, M.win, x0 + 4, x0 + 9, 6.2, 8.0, z1 + 0.04, z1 + 0.10);
    signMesh(g, '沉没档案馆', R.x, 5.0, z1 + 7.5, 0, 7, 1.3, '#ffd84d');
  }
  // 4.5 试炼竞技场（圆形，24 根石柱 + 矮墙 + 火盆，入口朝北）
  {
    const C = PLACES.arena, R = 22;
    const ring = new THREE.Mesh(new THREE.CircleGeometry(R, 48), M.stoneWet); ring.rotation.x = -Math.PI / 2; ring.position.set(C.x, 0.04, C.z); g.add(ring);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2; const px = C.x + Math.cos(a) * R, pz = C.z + Math.sin(a) * R;
      if (Math.abs(px - C.x) < 5 && pz > C.z) continue;     // 北侧入口留口
      if (i % 2 === 0) { boxMesh(g, M.stone, px - 0.7, px + 0.7, 0, 8.5, pz - 0.7, pz + 0.7); map.addBox(px - 0.7, 0, pz - 0.7, px + 0.7, 8.5, pz + 0.7, 'concrete'); }
      else { /* 矮墙段（沿切线） */ const nx = -Math.sin(a), nz = Math.cos(a); const bx0 = px - Math.abs(nx) * 1.4 - 0.35, bx1 = px + Math.abs(nx) * 1.4 + 0.35, bz0 = pz - Math.abs(nz) * 1.4 - 0.35, bz1 = pz + Math.abs(nz) * 1.4 + 0.35; boxMesh(g, M.stoneDark, bx0, bx1, 0, 1.25, bz0, bz1); map.addBox(bx0, 0, bz0, bx1, 1.25, bz1, 'concrete'); }
    }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; const fx = C.x + Math.cos(a) * 14, fz = C.z + Math.sin(a) * 14;
      boxMesh(g, M.steelDark, fx - 0.4, fx + 0.4, 0, 1.2, fz - 0.4, fz + 0.4); const fm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa53d })); fm.position.set(fx, 1.45, fz); g.add(fm); blinkers.push({ m: fm.material, ph: i * 1.7 }); }
    signMesh(g, '试炼竞技场 · 细胞回廊', C.x, 9.6, C.z + R - 0.5, Math.PI, 9, 1.5, '#ff3d9a');
  }
  // 4.6 断桥试炼（起跳台 + 8.5m 缺口 + 对岸）+ 坡道
  {
    const A = PLACES.gapA, Bp = PLACES.gapB;
    // 上行坡道（z: -310 → -338，0 → 8m）
    rampZ(map, g, M.stone, -310, 0, -338, 8, A.x, 5, 0.8);
    boxMesh(g, M.stoneDark, A.x - 5.2, A.x - 4.6, 0, 8, -352, -338); boxMesh(g, M.stoneDark, A.x + 4.6, A.x + 5.2, 0, 8, -352, -338);
    map.addBox(A.x - 5.4, 0, -352, A.x - 4.4, 8.8, -338, 'concrete'); map.addBox(A.x + 4.4, 0, -352, A.x + 5.4, 8.8, -338, 'concrete');
    // 起跳台（x: 1318..1332）
    boxMesh(g, M.stone, 1318, 1332, 7.0, 8, -352, -338); map.addBox(1318, 0, -352, 1332, 8, -338, 'concrete');
    // 对岸（x: 1341..1356）
    boxMesh(g, M.stone, 1341, 1356, 7.0, 8, -352, -338); map.addBox(1341, 0, -352, 1356, 8, -338, 'concrete');
    boxMesh(g, M.stoneDark, 1341, 1356, 0, 7.0, -352, -338);
    // 对岸霓虹标记
    const bm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 10), M.neonP); bm.position.set(1341.5, 8.3, -345); g.add(bm);
    signMesh(g, '断桥 · 影步可渡', 1325, 9.6, -338.4, 0, 6, 1.2, '#ff3d9a');
  }
  // 4.7 观星台（石塔 + 坡道 + 望远镜）
  {
    const S = PLACES.star;
    rampZ(map, g, M.stone, S.z + 30, 0, S.z + 8, 8, S.x, 4.4, 0.8);
    boxMesh(g, M.stone, S.x - 6, S.x + 6, 0, 8, S.z - 6, S.z + 6); map.addBox(S.x - 6, 0, S.z - 6, S.x + 6, 8, S.z + 6, 'concrete');
    boxMesh(g, M.stoneDark, S.x - 6.4, S.x + 6.4, 8, 8.7, S.z - 6.4, S.z - 3.2);
    boxMesh(g, M.stoneDark, S.x - 6.4, S.x + 6.4, 8, 8.7, S.z + 3.2, S.z + 6.4);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 4.6, 12), M.steel); tube.position.set(S.x, 10.1, S.z); tube.rotation.x = Math.PI / 2.6; g.add(tube);
    boxMesh(g, M.steelDark, S.x - 0.3, S.x + 0.3, 8.7, 9.4, S.z - 0.3, S.z + 0.3);
    signMesh(g, '观星台', S.x, 9.2, S.z + 6.2, 0, 4, 1.0, '#7be0ff');
  }
  // 4.8 深渊之门（隐藏 · 大拱门 + 封印门）
  {
    const D = PLACES.abyss;
    for (const sx of [-1, 1]) { boxMesh(g, M.stoneDark, D.x + sx * 7 - 1.6, D.x + sx * 7 + 1.6, 0, 12, D.z - 1.6, D.z + 1.6); map.addBox(D.x + sx * 7 - 1.6, 0, D.z - 1.6, D.x + sx * 7 + 1.6, 12, D.z + 1.6, 'concrete'); }
    boxMesh(g, M.stoneDark, D.x - 9, D.x + 9, 12, 14.4, D.z - 1.8, D.z + 1.8);
    const seal = boxMesh(g, M.portal, D.x - 6, D.x + 6, 0, 12, D.z - 0.25, D.z + 0.25);
    const sealCol = map.addBox(D.x - 6, 0, D.z - 0.4, D.x + 6, 12, D.z + 0.4, 'glass');
    blinkers.push({ m: M.portal, ph: 2.2 });
    signMesh(g, '深渊之门 · 五片黑箱可启', D.x, 13.2, D.z - 1.9, 0, 10, 1.4, '#b07bff');
    map._abyssSeal = { mesh: seal, col: sealCol, open: false };
  }

  /* ───────── 5. 岛内散点：树 / 石 / 路灯 ───────── */
  { const rnd = (() => { let s = 20261231; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
    for (let i = 0; i < 44; i++) {
      const a = rnd() * Math.PI * 2, r = 60 + rnd() * 140; const x = FAR.cx + Math.cos(a) * r * 0.95, z = FAR.cz + Math.sin(a) * r * 0.82;
      if (farSDF(x, z) > -12) continue;
      // 避开地标
      const P = Object.values(PLACES); let bad = false;
      for (const p of P) if (Math.hypot(p.x - x, p.z - z) < 26) { bad = true; break; }
      if (bad) continue;
      if (i % 4 === 0) boxMesh(g, M.rock, x - 1.2, x + 1.2, 0, 0.9 + rnd() * 1.8, z - 1.2, z + 1.2);
      else tree(g, M, x, z, 0.8 + rnd() * 0.6);
    }
  }

  return {
    group: g, places: PLACES, bridge: BRIDGE, far: FAR,
    update(dt, t) {
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      M.beacon.color.setRGB(1, 0.22 + 0.25 * k, 0.18);
      if (!map._abyssSeal || !map._abyssSeal.open) M.portal.opacity = 0.45 + 0.18 * Math.sin(t * 1.8);
      void dt;
    },
    info() {
      return { bridge: { x0: B.x0, x1: B.x1, z: ZC, top: B.yTop, len: B.x1 - B.x0, towers: B.towers.length },
        far: { cx: FAR.cx, cz: FAR.cz, rx: FAR.rx, rz: FAR.rz }, places: Object.keys(PLACES),
        colliders: map.colliders.length, ramps: map.rampCols.length };
    },
    openAbyss(physics) {
      const s = map._abyssSeal; if (!s || s.open) return false; s.open = true; s.mesh.visible = false;
      if (s.col._rcol && physics && physics.world) { try { physics.world.removeCollider(s.col._rcol, true); } catch (e) {} s.col._rcol = null; }
      s.col.noRapier = true; return true;
    },
  };
}
// 极角方向向量（单位椭圆参数化）：返回 {x,z} 归一化后的方向
function FOR_RAY(a) { return { x: Math.cos(a), z: Math.sin(a) }; }
