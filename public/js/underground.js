// v2.5 地下世界（4 层）：
//   B1 (-4m)  地下商业街 + 中央站厅 + 东/西地下街（6 个地面玻璃亭入口 · 27 级台阶/自动步梯）
//   v4.42：1/4 号口候梯厅直通 B1→B2 楼梯；B1 洞口加护栏；新增「东竖井」B1 东地下街 ⇄ B3 泵房（12m 双跑楼梯）
//   B2 (-10m) 地铁 1 号线（南北）/ 2 号线（东西）十字换乘：中央站 + 4 座中途站 + 4 座终点站 + 轨道隧道 + 停靠列车
//   B3 (-16m) 下水道环线（环抱黑箱研究所）+ 黑箱研究所（样本库 / 办公区 / 反应堆大厅）+ 泵房
//   B4 (-22m) 远古遗迹（主厅 + 墓室 + 祭坛 + 深渊裂缝 + 发光晶簇）
// 全部几何用「按材质合批的盒子」渲染（~20 个 draw call），碰撞全部走 map.colliders 的 AABB（与 collideXZ / floorHeight / Rapier 完全兼容）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildElevators, ELEV_DEFS } from './elevators.js';

export const UG_Y = { B1: -4.0, B2: -10.0, B2T: -10.3, B3: -16.0, B4: -22.0 };
export const UG_C = { B1: -0.55, B2: -4.6, B3: -10.9, B4: -16.6 };

/* ══════════════ 地面入口（玻璃亭 + 向下楼梯井）：坐标全部在探空脚本确认过的空地上 ══════════════ */
const KIOSKS = [
  { id: 'metro_nw', cx: -22, cz: 12, dir: '-z', accent: '#3ee6ff', name: '地铁 · 中央站 1号口', sub: 'METRO LINE 1 / 2 · 中央站', sideExit: false, toStair: [6.5, 8.2] },   // v4.42：候梯厅东墙开地下门洞 → 直通 B1→B2 北楼梯顶平台
  { id: 'metro_ne', cx: 18, cz: 12, dir: '-z', accent: '#3ee6ff', name: '地铁 · 中央站 2号口', sub: 'METRO LINE 1 / 2 · 中央站', sideExit: false },
  { id: 'metro_sw', cx: -22, cz: -14, dir: '+z', accent: '#3ee6ff', name: '地铁 · 中央站 3号口', sub: 'METRO LINE 1 / 2 · 中央站', sideExit: false },
  { id: 'metro_se', cx: 20, cz: -14, dir: '+z', accent: '#3ee6ff', name: '地铁 · 中央站 4号口', sub: 'METRO LINE 1 / 2 · 中央站', sideExit: false },
  { id: 'mall_east', cx: 67.6, cz: 16, dir: '-z', accent: '#ffb648', name: '东地下街 · 入口', sub: 'UNDERGROUND MARKET', sideExit: true },
  { id: 'mall_west', cx: -70, cz: -16, dir: '+z', accent: '#b86bff', name: '西地下街 · 入口', sub: 'UNDERGROUND ARENA', sideExit: true },
];
export const UG_KIOSKS = KIOSKS;

const SHAFT_LEN = 11.0, SHAFT_HW = 1.6, LAND = 1.4, STEP_RUN = 0.34, STEP_RISE = 0.25, N_STEPS = 16;
const VEST_START = LAND + N_STEPS * STEP_RUN;    // 6.84：台阶结束、底部候梯厅开始
// v4.47：入口电梯在 B1 层的连廊（东侧外挂电梯井 → 候梯厅 / 地下商业街）
const K_WING = {
  metro_nw: { x0: -20.1, x1: -18.2, z0: 9.0, z1: 14.6, wallX1: -18.2 },
  metro_ne: { x0: 19.9, x1: 21.8, z0: 9.0, z1: 14.6, wallX1: 21.8 },
  metro_sw: { x0: -20.1, x1: -18.2, z0: -16.6, z1: -9.0, wallX1: -18.2 },
  metro_se: { x0: 21.9, x1: 23.8, z0: -16.6, z1: -9.0, wallX1: 23.8 },
};

// 沿井道方向 s（0 = 顶平台外沿，11 = 底部尽头）取世界矩形
export function shaftRect(k, s0, s1, hw = SHAFT_HW) {
  const { cx, cz, dir } = k;
  if (dir === '-z') return { x0: cx - hw, x1: cx + hw, z0: cz + 5.5 - s1, z1: cz + 5.5 - s0 };
  if (dir === '+z') return { x0: cx - hw, x1: cx + hw, z0: cz - 5.5 + s0, z1: cz - 5.5 + s1 };
  if (dir === '-x') return { x0: cx + 5.5 - s1, x1: cx + 5.5 - s0, z0: cz - hw, z1: cz + hw };
  return { x0: cx - 5.5 + s0, x1: cx - 5.5 + s1, z0: cz - hw, z1: cz + hw };
}
// 地面（视觉贴图 + Rapier 大平板）需要挖掉的 6 个矩形
export const UG_HOLES = KIOSKS.map(k => shaftRect(k, 0, SHAFT_LEN));
// v4.47：6 座地面入口旁的无障碍电梯井也要在地面 / 岛体上挖洞（与 ELEV_DEFS 中 ks_* 井道内净矩形一致）
for (const d of ELEV_DEFS) if (d.id.startsWith('ks_')) UG_HOLES.push({ x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, wing: true });

/* ══════════════ 盒子合批：每个面 4 个顶点，UV 用世界坐标（贴图无限平铺，不依赖盒子尺寸） ══════════════ */
const FACES = [
  { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], v: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function subIntervals(gaps, a, b) {
  const g = (gaps || []).map(([x, y]) => [Math.max(a, Math.min(x, y)), Math.min(b, Math.max(x, y))]).filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]);
  const out = []; let cur = a;
  for (const [x, y] of g) { if (x > cur + 1e-6) out.push([cur, x]); cur = Math.max(cur, y); }
  if (cur < b - 1e-6) out.push([cur, b]);
  return out;
}

export function buildUnderground(m) {
  const g = new THREE.Group(); g.name = 'underground'; m.group.add(g);
  // v2.5：地下招牌一律双面 —— 绕到背面也是正字（单面 DoubleSide 贴图从背后看是左右镜像的反字）
  const _origSign = m._signPlane.bind(m);
  m._signPlane = (text, accent, w, h, sub, rough) => {
    const grp = new THREE.Group();
    const a = _origSign(text, accent, w, h, sub, rough);
    const b = _origSign(text, accent, w, h, sub, rough);
    b.rotation.y = Math.PI; b.position.z = -0.025;
    grp.add(a); grp.add(b);
    return grp;
  };
  const ug = {
    holes: UG_HOLES, kiosks: KIOSKS, rooms: [], colliders0: m.colliders.length,
    npcAdded: 0, lootAdded: 0, pathsAdded: 0, levels: UG_Y,
  };
  ug.inter = []; ug.benches = [];   // v4.47：站内可交互物件注册表（由 stationlife.js 接管 F 交互）
  const regInter = (kind, x, y, z, r = 1.9, data = null) => { ug.inter.push({ kind, x, y, z, r, data }); };
  const benchSeat = (x, z, w, d2, y, faceYaw) => {
    block('bench', x, z, w, 0.4, d2, y, true);
    ug.benches.push({ x, z, y });
    regInter('seat', x, y, z, 2.15, { sx: x, sz: z, sy: y + 0.43, yaw: faceYaw, w, d: d2 });
  };
  m.underground = ug;

  /* ─────────────── 贴图 & 材质 ─────────────── */
  const ctex = (size, draw) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    draw(cv.getContext('2d'), size);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  };
  const speck = (x, S, n, a = 0.08) => { for (let i = 0; i < n; i++) { const v = 90 + Math.random() * 150 | 0; x.fillStyle = `rgba(${v},${v},${v},${a})`; x.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 3, 2 + Math.random() * 3); } };
  const grid = (x, S, n, col) => { x.strokeStyle = col; x.lineWidth = Math.max(1.5, S / 128); for (let i = 0; i <= n; i++) { const p = i * S / n; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, S); x.stroke(); x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); } };

  const TEX = {
    floorStation: ctex(256, (x, S) => { x.fillStyle = '#7d858f'; x.fillRect(0, 0, S, S); grid(x, S, 4, 'rgba(30,34,40,0.55)'); speck(x, S, 900, 0.10); }),
    floorPlaza: ctex(256, (x, S) => { x.fillStyle = '#262d38'; x.fillRect(0, 0, S, S); grid(x, S, 4, 'rgba(70,190,230,0.30)'); grid(x, S, 8, 'rgba(16,20,26,0.7)'); speck(x, S, 700, 0.08); }),
    wallTile: ctex(256, (x, S) => { x.fillStyle = '#5d666e'; x.fillRect(0, 0, S, S); grid(x, S, 8, 'rgba(24,28,34,0.62)'); grid(x, S, 2, 'rgba(24,28,34,0.85)'); speck(x, S, 600, 0.09); for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(12,14,18,${0.06 + Math.random() * 0.10})`; x.fillRect(Math.random() * S, 0, 4 + Math.random() * 14, S); } }),
    wallConc: ctex(256, (x, S) => { x.fillStyle = '#5a5e64'; x.fillRect(0, 0, S, S); speck(x, S, 1400, 0.10); x.strokeStyle = 'rgba(22,24,28,0.55)'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { x.beginPath(); let px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - 0.5) * 40; py += (Math.random() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } }),
    track: ctex(256, (x, S) => { x.fillStyle = '#26282d'; x.fillRect(0, 0, S, S); speck(x, S, 2200, 0.16); x.fillStyle = 'rgba(90,76,58,0.55)'; for (let i = 0; i < 4; i++) x.fillRect(0, i * S / 4 + 6, S, S / 12); }),
    labWall: ctex(256, (x, S) => { x.fillStyle = '#1f2c33'; x.fillRect(0, 0, S, S); grid(x, S, 4, 'rgba(60,220,235,0.28)'); x.fillStyle = 'rgba(62,230,255,0.55)'; x.fillRect(0, S * 0.47, S, 3); speck(x, S, 400, 0.06); }),
    labFloor: ctex(256, (x, S) => { x.fillStyle = '#232f36'; x.fillRect(0, 0, S, S); grid(x, S, 4, 'rgba(10,14,18,0.8)'); grid(x, S, 2, 'rgba(62,230,255,0.18)'); speck(x, S, 500, 0.05); }),
    sewer: ctex(256, (x, S) => { x.fillStyle = '#3c4238'; x.fillRect(0, 0, S, S); grid(x, S, 8, 'rgba(16,20,14,0.65)'); speck(x, S, 900, 0.12); for (let i = 0; i < 20; i++) { x.fillStyle = `rgba(70,110,60,${0.05 + Math.random() * 0.12})`; x.beginPath(); x.arc(Math.random() * S, Math.random() * S, 6 + Math.random() * 22, 0, 7); x.fill(); } }),
    ruin: ctex(256, (x, S) => { x.fillStyle = '#4a433a'; x.fillRect(0, 0, S, S); grid(x, S, 4, 'rgba(16,12,8,0.7)'); speck(x, S, 1300, 0.12); x.strokeStyle = 'rgba(180,120,60,0.22)'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.strokeRect(10 + i * 62, 10, 40, 40); } }),
    ceil: ctex(128, (x, S) => { x.fillStyle = '#2c3036'; x.fillRect(0, 0, S, S); grid(x, S, 2, 'rgba(12,14,18,0.8)'); speck(x, S, 200, 0.05); }),
    train: ctex(256, (x, S) => { x.fillStyle = '#b9c2c9'; x.fillRect(0, 0, S, S); x.fillStyle = '#2a8fa8'; x.fillRect(0, S * 0.58, S, S * 0.12); x.fillStyle = 'rgba(20,26,32,0.25)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * S, Math.random() * S, 2, 2); }),
  };

  const mkMat = (key) => {
    switch (key) {
      case 'floorStation': return { map: TEX.floorStation, rough: 0.55, metal: 0.18, emi: 0.20, uvS: 1 / 2.4 };
      case 'floorPlaza': return { map: TEX.floorPlaza, rough: 0.62, metal: 0.12, emi: 0.38, uvS: 1 / 2.4 };
      case 'wallTile': return { map: TEX.wallTile, rough: 0.82, metal: 0.06, emi: 0.30, uvS: 1 / 2.2 };
      case 'wallConc': return { map: TEX.wallConc, rough: 0.95, metal: 0.02, emi: 0.30, uvS: 1 / 2.8 };
      case 'track': return { map: TEX.track, rough: 0.96, metal: 0.02, emi: 0.34, uvS: 1 / 2.6 };
      case 'labWall': return { map: TEX.labWall, rough: 0.6, metal: 0.3, emi: 0.42, uvS: 1 / 2.6 };
      case 'labFloor': return { map: TEX.labFloor, rough: 0.42, metal: 0.3, emi: 0.34, uvS: 1 / 2.8 };
      case 'sewer': return { map: TEX.sewer, rough: 0.9, metal: 0.02, emi: 0.40, uvS: 1 / 2.6 };
      case 'ruin': return { map: TEX.ruin, rough: 0.95, metal: 0.02, emi: 0.34, uvS: 1 / 3.2 };
      case 'ceil': return { map: TEX.ceil, rough: 0.9, metal: 0.05, emi: 0.22, uvS: 1 / 3 };
      case 'train': return { map: TEX.train, rough: 0.42, metal: 0.55, emi: 0.28, uvS: 1 / 3.2 };
      case 'step': return { map: TEX.wallConc, rough: 0.9, metal: 0.03, emi: 0.34, uvS: 1 / 1.8 };
      case 'metal': return { color: 0x8b949c, rough: 0.38, metal: 0.85, emi: 0.10, uvS: 0.5 };
      case 'dark': return { color: 0x1c2026, rough: 0.8, metal: 0.2, emi: 0.22, uvS: 0.5 };
      case 'crate': return { color: 0x6a5438, rough: 0.86, metal: 0.04, emi: 0.26, uvS: 0.5 };
      case 'bench': return { color: 0x3d5a6a, rough: 0.6, metal: 0.3, emi: 0.28, uvS: 0.5 };
      case 'glass': return { color: 0x8fd6ff, rough: 0.08, metal: 0.1, emi: 0.55, uvS: 0.5, transparent: true, opacity: 0.22, depthWrite: false };
      case 'water': return { color: 0x1f6b58, rough: 0.12, metal: 0.5, emi: 0.55, uvS: 0.3, transparent: true, opacity: 0.72, depthWrite: false, emiColor: 0x0d4a3a };
      case 'eWhite': return { basic: 0xeaf6ff };
      case 'eCyan': return { basic: 0x3ee6ff };
      case 'eAmber': return { basic: 0xffb648 };
      case 'eRed': return { basic: 0xff3b30 };
      case 'eGreen': return { basic: 0x5dff8a };
      case 'ePurple': return { basic: 0xb86bff };
      case 'eOrange': return { basic: 0xff6a1a };
      case 'ePink': return { basic: 0xff3d81 };
      default: return { color: 0x888888, rough: 0.8, metal: 0.1, emi: 0.2, uvS: 0.25 };
    }
  };
  const MAT = {};
  const bucketGeo = (key) => {
    let b = ug._buckets && ug._buckets.get(key);
    if (!b) { if (!ug._buckets) ug._buckets = new Map(); b = { pos: [], nor: [], uv: [], idx: [] }; ug._buckets.set(key, b); }
    return b;
  };
  const boxGeo = (key, x0, y0, z0, x1, y1, z1) => {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
    if (!MAT[key]) MAT[key] = mkMat(key);
    const uvS = MAT[key].uvS || 0.5;
    const b = bucketGeo(key); const I = b.idx, P = b.pos, N = b.nor, U = b.uv;
    for (const f of FACES) {
      const base = P.length / 3;
      for (const c of f.v) {
        const px = c[0] ? x1 : x0, py = c[1] ? y1 : y0, pz = c[2] ? z1 : z0;
        P.push(px, py, pz); N.push(f.n[0], f.n[1], f.n[2]);
        if (f.n[0] !== 0) U.push(pz * uvS, py * uvS);
        else if (f.n[1] !== 0) U.push(px * uvS, pz * uvS);
        else U.push(px * uvS, py * uvS);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  // 加一个盒子：视觉（合批）+ 可选碰撞盒（v3.8：返回碰撞盒，楼梯踏步可标记 noRapier）
  const solid = (key, x0, y0, z0, x1, y1, z1, collide = true, colMat = 'concrete') => {
    boxGeo(key, x0, y0, z0, x1, y1, z1);
    if (collide) return m.addBox(x0, y0, z0, x1, y1, z1, colMat);
    return null;
  };
  // v3.8：隐形斜坡碰撞板（与 elevated.js 同一套公式）—— 踏步踏步高 0.25~0.30m，玩家胶囊由 45° 内的连续斜面平滑上下
  // alongZ：轴沿 z；lat=另一轴中心；topC=台阶顶部坐标（yTop）；dir=下行方向（±1 沿轴）；n 级 × rise × run
  const addRamp = (alongZ, lat, hw, topC, dir, yTop, n, rise, run) => {
    const DY = n * rise, runAll = n * run;
    const L = Math.hypot(runAll, DY), th = Math.atan2(DY, runAll), cT = Math.cos(th), sT = Math.sin(th);
    const T2 = 0.42, asc = -dir, cBot = topC + dir * runAll;
    const sMid = cBot + asc * runAll / 2 + asc * sT * T2 / 2;
    const yMid = yTop - DY / 2 - cT * T2 / 2;
    m.rampCols = m.rampCols || [];
    if (alongZ) {
      const phi = -th * asc;
      m.rampCols.push({ x: lat, y: yMid, z: sMid, hx: hw, hy: T2 / 2, hz: L / 2, qx: Math.sin(phi / 2), qy: 0, qz: 0, qw: Math.cos(phi / 2) });
    } else {
      const psi = asc > 0 ? th : Math.PI - th;
      m.rampCols.push({ x: sMid, y: yMid, z: lat, hx: L / 2, hy: T2 / 2, hz: hw, qx: 0, qy: 0, qz: Math.sin(psi / 2), qw: Math.cos(psi / 2) });
    }
  };
  // 发光灯条（不碰撞）
  const strip = (key, x0, y, z0, x1, z1) => boxGeo(key, x0, y - 0.05, z0, x1, y + 0.05, z1);

  /* ─────────────── 通用墙体（可留门洞） ─────────────── */
  const wallZof = (key, z, xa, xb, y, cy, gaps = [], t = 0.15, collide = true) => {   // 沿 x 方向的墙（在 z 处）
    for (const [a, b] of subIntervals(gaps, xa, xb)) solid(key, a, y, z - t, b, cy, z + t, collide);
  };
  const wallXof = (key, x, za, zb, y, cy, gaps = [], t = 0.15, collide = true) => {   // 沿 z 方向的墙（在 x 处）
    for (const [a, b] of subIntervals(gaps, za, zb)) solid(key, x - t, y, a, x + t, cy, b, collide);
  };
  // 矩形区域铺板（可挖洞）—— 网格切分
  const fillRect = (key, x0, x1, z0, z1, ya, yb, holes = [], collide = true, colMat = 'concrete') => {
    const xs = new Set([x0, x1]), zs = new Set([z0, z1]);
    for (const h of holes) { xs.add(Math.max(x0, Math.min(x1, h.x0))); xs.add(Math.max(x0, Math.min(x1, h.x1))); zs.add(Math.max(z0, Math.min(z1, h.z0))); zs.add(Math.max(z0, Math.min(z1, h.z1))); }
    const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
      if (X[i + 1] - X[i] < 1e-4 || Z[j + 1] - Z[j] < 1e-4) continue;
      const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2;
      if (holes.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) continue;
      solid(key, X[i], ya, Z[j], X[i + 1], yb, Z[j + 1], collide, colMat);
    }
  };

  /* ─────────────── 房间（地板 + 四面墙带门洞 + 天花板） ─────────────── */
  const buildRoom = (d) => {
    ug.rooms.push(d.id);
    const { x0, x1, z0, z1, y, cy } = d;
    fillRect(d.floor, x0, x1, z0, z1, y - 0.35, y, d.floorHoles || [], true);
    const gs = d.gaps || {};
    wallZof(d.wall, z1, x0, x1, y, cy, gs.n || [], d.wt || 0.15);
    wallZof(d.wall, z0, x0, x1, y, cy, gs.s || [], d.wt || 0.15);
    wallXof(d.wall, x0, z0, z1, y, cy, gs.w || [], d.wt || 0.15);
    wallXof(d.wall, x1, z0, z1, y, cy, gs.e || [], d.wt || 0.15);
    if (!d.noCeil) {
      const cl = d.ceil || 'ceil';
      if ((d.ceilHoles || []).length) fillRect(cl, x0, x1, z0, z1, cy, cy + 0.14, d.ceilHoles, false);
      else boxGeo(cl, x0, cy, z0, x1, cy + 0.14, z1);
    }
  };
  // 房间内的隔断 / 柱子 / 家具（只加视觉+碰撞，不加地板天花板）
  const pillar = (key, x, z, w, y, cy) => solid(key, x - w / 2, y, z - w / 2, x + w / 2, cy, z + w / 2, true);
  const block = (key, x, z, w, h, d2, y, collide = true) => solid(key, x - w / 2, y, z - d2 / 2, x + w / 2, y + h, z + d2 / 2, collide);

  /* ─────────────── 台阶（沿 x 或 z 下降；每级 rise/run，厚 0.34 互相咬合）─────────────── */
  // v3.8：踏步碰撞盒保留（NPC floorHeight / 拾取判定用）但标记 noRapier，玩家胶囊改走隐形斜坡 → 上下楼顺滑不卡脚
  const stepsAlongZ = (key, cx, hw, zStart, dirZ, yTop, n, rise, run) => {
    for (let i = 0; i < n; i++) {
      const a = zStart + dirZ * i * run, b = a + dirZ * run;
      const top = yTop - (i + 1) * rise;
      const cb = solid(key, cx - hw, top - 0.34, Math.min(a, b), cx + hw, top, Math.max(a, b), true);
      if (cb) cb.noRapier = true;
    }
    addRamp(true, cx, hw - 0.02, zStart, dirZ, yTop, n, rise, run);
  };
  const stepsAlongX = (key, cz, hw, xStart, dirX, yTop, n, rise, run) => {
    for (let i = 0; i < n; i++) {
      const a = xStart + dirX * i * run, b = a + dirX * run;
      const top = yTop - (i + 1) * rise;
      const cb = solid(key, Math.min(a, b), top - 0.34, cz - hw, Math.max(a, b), top, cz + hw, true);
      if (cb) cb.noRapier = true;
    }
    addRamp(false, cz, hw - 0.02, xStart, dirX, yTop, n, rise, run);
  };

  /* ─────────────── 地面入口：玻璃亭 + 向下的楼梯井（4m 深 → B1） ─────────────── */
  const buildKiosk = (k) => {
    const Y = UG_Y.B1, H = 2.9;
    // ① 井道内部：顶平台 / 16 级台阶 / 底部候梯厅
    let r = shaftRect(k, 0, LAND);
    solid('step', r.x0, -0.34, r.z0, r.x1, 0, r.z1, true);
    for (let i = 0; i < N_STEPS; i++) {
      const rr = shaftRect(k, LAND + i * STEP_RUN, LAND + (i + 1) * STEP_RUN);
      const top = -(i + 1) * STEP_RISE;
      const cb = solid('step', rr.x0, top - 0.34, rr.z0, rr.x1, top, rr.z1, true);
      if (cb) cb.noRapier = true;    // v3.8：物理走隐形斜坡
    }
    // v3.8：入口 16 级台阶隐形斜坡（顶部 s=LAND / y=0 → 底部 s=VEST_START / y=-4，坡度 36.3°）
    {
      const alongZ = k.dir === '-z' || k.dir === '+z';
      const sign = k.dir[0] === '+' ? 1 : -1;
      const lat = alongZ ? k.cx : k.cz;                 // 横轴中心（沿 z 走时是 x，沿 x 走时是 z）
      const axisC = alongZ ? k.cz : k.cx;               // 行进轴中心
      addRamp(alongZ, lat, SHAFT_HW - 0.05, axisC - 5.5 * sign + sign * LAND, sign, 0, N_STEPS, STEP_RISE, STEP_RUN);
    }
    r = shaftRect(k, VEST_START, SHAFT_LEN);
    solid('floorPlaza', r.x0, Y - 0.35, r.z0, r.x1, Y, r.z1, true);
    // ② 井道侧墙（地下段：混凝土；地上段：玻璃 + 金属框）
    const full = shaftRect(k, 0, SHAFT_LEN);
    const isZ = k.dir === '-z' || k.dir === '+z';
    if (isZ) {
      // 行进沿 z：两侧墙在 x ∈ [x0-0.3, x0] 与 [x1, x1+0.3]
      let gapW = null, gapE = null;
      if (k.sideExit) { const v = shaftRect(k, VEST_START, SHAFT_LEN); if (k.dir === '-z') gapW = [v.z0, v.z1 + 0.05]; else gapE = [v.z0 - 0.05, v.z1]; }
      if (k.toStair) { if (k.dir === '-z') gapE = [k.toStair[0], k.toStair[1]]; else gapW = [k.toStair[0], k.toStair[1]]; }   // v4.42：地下段侧墙留门洞直通 B1→B2 楼梯
      // 地下段（-4.35 .. 0）
      for (const [gx0, gx1, gap] of [[full.x0 - 0.3, full.x0, gapW], [full.x1, full.x1 + 0.3, gapE]]) {
        for (const [a, b] of subIntervals(gap ? [gap] : [], full.z0, full.z1)) solid('wallConc', gx0, Y - 0.35, a, gx1, 0, b, true);
        solid('glass', gx0, 0, full.z0, gx1, H, full.z1, true, 'glass');
      }
      // 地上清水混凝土矮墙（0..0.45 防踩）+ 玻璃
      // 顶部背墙（底部尽头，立在地面完好土上）
      if (k.dir === '-z') solid('glass', full.x0 - 0.3, 0, full.z0 - 0.3, full.x1 + 0.3, H, full.z0, true, 'glass');
      else solid('glass', full.x0 - 0.3, 0, full.z1, full.x1 + 0.3, H, full.z1 + 0.3, true, 'glass');
    } else {
      // 行进沿 x（未使用，保留通用）
      for (const [gz0, gz1] of [[full.z0 - 0.3, full.z0], [full.z1, full.z1 + 0.3]]) solid('wallConc', full.x0, Y - 0.35, gz0, full.x1, 0, gz1, true);
      for (const [gz0, gz1] of [[full.z0 - 0.3, full.z0], [full.z1, full.z1 + 0.3]]) solid('glass', full.x0, 0, gz0, full.x1, H, gz1, true, 'glass');
      if (k.dir === '-x') solid('glass', full.x0 - 0.3, 0, full.z0 - 0.3, full.x0, H, full.z1 + 0.3, true, 'glass');
      else solid('glass', full.x1, 0, full.z0 - 0.3, full.x1 + 0.3, H, full.z1 + 0.3, true, 'glass');
    }
    // ③ 亭顶雨棚（金属 + 霓虹灯带）
    const cx = (full.x0 + full.x1) / 2, cz = (full.z0 + full.z1) / 2;
    const rx0 = full.x0 - 0.55, rx1 = full.x1 + 0.55, rz0 = full.z0 - 0.55, rz1 = full.z1 + 0.55;
    solid('metal', rx0, H, rz0, rx1, H + 0.18, rz1, false);
    solid('dark', rx0 + 0.2, H - 0.06, rz0 + 0.2, rx1 - 0.2, H, rz1 - 0.2, false);
    const ac = k.accent;
    const eKey = ac === '#ffb648' ? 'eAmber' : ac === '#b86bff' ? 'ePurple' : 'eCyan';
    strip(eKey, rx0, H + 0.21, rz0 + 0.05, rx1, rz0 + 0.2);
    strip(eKey, rx0, H + 0.21, rz1 - 0.2, rx1, rz1 - 0.05);
    strip(eKey, rx0 + 0.05, H + 0.21, rz0, rx0 + 0.2, rz1);
    strip(eKey, rx1 - 0.2, H + 0.21, rz0, rx1 - 0.05, rz1);
    // 四角立柱（金属）
    for (const [qx, qz] of [[rx0, rz0], [rx1, rz0], [rx0, rz1], [rx1, rz1]]) solid('metal', qx - 0.09, 0, qz - 0.09, qx + 0.09, H, qz + 0.09, true, 'metal');
    // ④ 招牌：立在入口正面（面向来人方向），双面可见
    const sign = m._signPlane(k.name, ac, 5.8, 1.05, k.sub);
    // 入口在 s<0 一侧
    if (k.dir === '-z') { sign.position.set(cx, H + 0.78, full.z1 + 0.35); sign.rotation.y = 0; }
    else if (k.dir === '+z') { sign.position.set(cx, H + 0.78, full.z0 - 0.35); sign.rotation.y = Math.PI; }
    else if (k.dir === '-x') { sign.position.set(full.x1 + 0.35, H + 0.78, cz); sign.rotation.y = Math.PI / 2; }
    else { sign.position.set(full.x0 - 0.35, H + 0.78, cz); sign.rotation.y = -Math.PI / 2; }
    g.add(sign);
    solid('metal', cx - 0.06, H, (k.dir === '-z' ? full.z1 + 0.3 : k.dir === '+z' ? full.z0 - 0.38 : cz - 0.06), cx + 0.06, H + 1.3, (k.dir === '-z' ? full.z1 + 0.42 : k.dir === '+z' ? full.z0 - 0.26 : cz + 0.06), false);
    // ⑤ 入口台阶警示黄线（地面装饰条）
    const ly = 0.02;
    if (isZ) strip('eAmber', full.x0, ly, (k.dir === '-z' ? full.z1 - 0.12 : full.z0 + 0.06), full.x1, (k.dir === '-z' ? full.z1 - 0.06 : full.z0 + 0.12));
    // ⑥ v4.42：候梯厅直通 B1→B2 楼梯的地下单门洞（门楣指示牌 + 地面引导灯带）
    if (k.toStair && k.dir === '-z') {
      const zc = (k.toStair[0] + k.toStair[1]) / 2;
      const sg = m._signPlane('↓ B2 中央站 · 地铁 1/2 号线', '#3ee6ff', 2.6, 0.58, 'METRO CONCOURSE');
      sg.position.set(full.x1 - 0.02, Y + 2.95, zc); sg.rotation.y = -Math.PI / 2; g.add(sg);
      // 从梯脚到门洞的青色引导灯带（贴地）
      strip('eCyan', k.cx - 1.2, Y + 0.02, 9.6, k.cx + 0.6, 9.82);
      strip('eCyan', k.cx - 0.12, Y + 0.02, zc - 0.1, full.x1 + 0.15, zc + 0.12);
    }
    /* v4.47：玻璃亭模型优化 —— 入口门廊横梁 / 盲道警示带 / 每级踏步防滑条 + 夜间踏步灯 / 入口立式线路图导览屏（可交互）*/
    {
      // 入口门廊横梁（深色金属 + 灯带）
      if (k.dir === '-z') { solid('dark', full.x0, 2.34, full.z1 - 0.06, full.x1, 2.62, full.z1 + 0.02, false); boxGeo(eKey, full.x0 + 0.1, 2.35, full.z1 - 0.07, full.x1 - 0.1, 2.39, full.z1 + 0.03); }
      else { solid('dark', full.x0, 2.34, full.z0 - 0.02, full.x1, 2.62, full.z0 + 0.06, false); boxGeo(eKey, full.x0 + 0.1, 2.35, full.z0 - 0.03, full.x1 - 0.1, 2.39, full.z0 + 0.07); }
      // 顶平台盲道警示带（琥珀色）
      const tr = shaftRect(k, 0.14, 0.46);
      boxGeo('eAmber', tr.x0 + 0.14, 0.004, tr.z0, tr.x1 - 0.14, 0.026, tr.z1);
      const tr2 = shaftRect(k, 0.5, 0.58);
      boxGeo('eAmber', tr2.x0 + 0.2, 0.004, tr2.z0, tr2.x1 - 0.2, 0.022, tr2.z1);
      // 每级踏步防滑条（黄）+ 每 4 级嵌一条踏步灯（白）
      for (let i = 0; i < N_STEPS; i++) {
        const top = -(i + 1) * STEP_RISE;
        const nose = shaftRect(k, LAND + (i + 1) * STEP_RUN - 0.055, LAND + (i + 1) * STEP_RUN);
        boxGeo('eAmber', nose.x0 + 0.05, top - 0.01, nose.z0, nose.x1 - 0.05, top + 0.016, nose.z1);
        if (i % 4 === 0) { const lr = shaftRect(k, LAND + i * STEP_RUN + 0.12, LAND + i * STEP_RUN + 0.2); boxGeo('eWhite', lr.x0 + 0.3, top + 0.004, lr.z0, lr.x1 - 0.3, top + 0.02, lr.z1); }
      }
      // 入口立式线路图导览屏（靠西侧玻璃墙，不挡路；可交互）
      const pr = shaftRect(k, 0.58, 1.18);
      const px0 = pr.x0 + 0.05, px1 = pr.x0 + 0.36, pz0 = pr.z0 + 0.08, pz1 = pr.z1 - 0.08, pzc = (pz0 + pz1) / 2;
      solid('dark', px0, 0, pz0, px1, 2.04, pz1, true);
      solid('metal', px0 - 0.02, 2.04, pz0 - 0.02, px1 + 0.02, 2.12, pz1 + 0.02, false);
      boxGeo(eKey, px1, 1.14, pzc - 0.2, px1 + 0.015, 1.82, pzc + 0.2);
      boxGeo('eWhite', px1, 0.98, pzc - 0.16, px1 + 0.015, 1.03, pzc + 0.16);
      regInter('board', px0 + 1.05, 0, pzc, 2.05, { kiosk: k.id, name: k.name, lines: k.id.startsWith('mall') ? ['B1 地下街导览', '♿ 无障碍电梯', '↑ 地面出口'] : ['1 号线 · 南北向', '2 号线 · 东西向', 'B2 中央站 · 换乘'] });
    }
    /* v4.47：入口无障碍电梯 B1 连廊（东侧外挂电梯井 ↔ 地下商业街；玻璃亭侧壁外再挂一条 1.9m 宽地下走廊）*/
    const kw = K_WING[k.id];
    if (kw) {
      const eKey2 = ac === '#ffb648' ? 'eAmber' : ac === '#b86bff' ? 'ePurple' : 'eCyan';
      solid('floorPlaza', kw.x0, Y - 0.35, kw.z0, kw.x1, Y, kw.z1, true);
      solid('wallTile', kw.x1, Y, kw.z0, kw.x1 + 0.3, UG_C.B1, kw.z1, true);
      boxGeo('ceil', kw.x0, UG_C.B1, kw.z0, kw.x1 + 0.3, UG_C.B1 + 0.14, kw.z1);
      // 地面导向灯带 + 墙面导向牌
      const zc = (kw.z0 + kw.z1) / 2;
      strip(eKey2, kw.x0 + 0.25, Y + 0.02, kw.z0 + 0.3, kw.x0 + 0.45, kw.z1 - 0.3);
      strip('eWhite', (kw.x0 + kw.x1) / 2 - 0.12, Y + 0.02, kw.z0 + 0.2, (kw.x0 + kw.x1) / 2 + 0.12, kw.z1 - 0.2);
      const wx = (kw.x0 + kw.x1) / 2;
      const sgn = m._signPlane('♿ 无障碍电梯 · 地面 ⇄ B1', ac, 2.6, 0.56, 'ELEVATOR · METRO EXIT');
      sgn.position.set(kw.x1 - 0.03, Y + 2.25, zc); sgn.rotation.y = -Math.PI / 2; g.add(sgn);
      // 连廊侧壁灯带（吸顶）
      strip(eKey2, kw.x0 + 0.4, UG_C.B1 + 0.02, kw.z0 + 0.8, kw.x1 - 0.4, kw.z1 - 0.8);
    }
    /* v4.47：东/西地下街入口的无障碍电梯衔接（mall 入口侧挂井道）*/
    if (k.id === 'mall_west') {
      // 电梯井（-68.1..-66.2, -19.9..-17.6）→ B1 连廊（-17.6..-14.66）→ 原连接段（-14.66..-10.5）
      solid('floorPlaza', -68.4, Y - 0.35, -17.6, -65.85, Y, -14.66, true);
      solid('wallTile', -68.4, Y, -17.6, -68.1, UG_C.B1, -14.66, true);
      boxGeo('ceil', -68.4, UG_C.B1, -17.6, -65.85, UG_C.B1 + 0.14, -14.66);
      strip('ePurple', -68.0, Y + 0.02, -17.3, -66.4, -16.9);
    }
  };
  KIOSKS.forEach(buildKiosk);

  /* ══════════════════════════════════════════════════════════════════════════
   *  B1（y = -4）：中央地下商业街 + 东/西地下街
   * ══════════════════════════════════════════════════════════════════════════ */
  const B1 = UG_Y.B1, B1C = UG_C.B1;
  // 西入口（-70,-16）候梯厅 → 西地下街 连接段（x∈[-68.4,-66] · z∈[-14.66,-10.5]）
  {
    const lz0 = -14.66, lz1 = -10.5;
    solid('floorPlaza', -68.4, B1 - 0.35, lz0, -66.0, B1, lz1, true);
    solid('wallTile', -68.4, B1, lz0 - 0.3, -68.1, B1C, lz0, true);   // v4.47：留出 x -68.1..-66 开口接通入口无障碍电梯连廊
    solid('wallTile', -68.4, B1, lz1, -66.0, B1C, lz1 + 0.3, true);
    boxGeo('ceil', -68.4, B1C, lz0 - 0.3, -66.0, B1C + 0.14, lz1 + 0.3);
    strip('eCyan', -68.0, B1C + 0.02, -13.0, -66.4, -12.2);
  }
  // 中央商业街（东西向 x∈[-40,40] · z∈[-9,9]），北/南墙留 4 个地铁口门洞，东/西墙通向东/西地下街
  buildRoom({
    id: 'b1_plaza', x0: -40, x1: 40, z0: -9, z1: 9, y: B1, cy: B1C, floor: 'floorPlaza', wall: 'wallTile',
    // v4.47：北/南墙门洞向东延伸，接通 4 座入口无障碍电梯的 B1 连廊
    gaps: { n: [[-23.8, -18.0], [16.2, 21.9]], s: [[-23.8, -18.0], [18.2, 23.9]], e: [[6.2, 8.8]], w: [[-8.8, -6.2]] },
    floorHoles: [{ x0: 12.6, x1: 20.0, z0: -8.2, z1: -5.0 }, { x0: -20.0, x1: -12.6, z0: 5.0, z1: 8.2 }, { x0: 9.9, x1: 12.15, z0: -7.55, z1: -5.3 }],   // B1→B2 两座楼梯 + B1⇄B2 换乘电梯的楼板洞
  });
  // 东地下街（小吃街）x∈[40,66] z∈[6,20]：西墙门洞接商业街，东墙门洞接东入口候梯厅
  // v4.42：南墙开 x∈[52.6,55.8] 门洞 → 东竖井（直下 B3 泵房）
  buildRoom({ id: 'b1_east', x0: 40, x1: 66, z0: 6, z1: 20, y: B1, cy: B1C, floor: 'floorPlaza', wall: 'wallTile', gaps: { w: [[6.2, 8.8]], e: [[10.5, 14.66]], n: [[52.6, 55.8]] }, floorHoles: [{ x0: 61.85, x1: 63.75, z0: 13.5, z1: 15.4 }] });   // v4.47：井道洞（东地下街 ⇄ B3 泵房 深井电梯）
  // 西地下街（地下拳场 / 仓库）x∈[-66,-40] z∈[-20,-6]：东墙接商业街，西墙接西入口候梯厅
  buildRoom({ id: 'b1_west', x0: -66, x1: -40, z0: -20, z1: -6, y: B1, cy: B1C, floor: 'floorPlaza', wall: 'wallTile', gaps: { e: [[-8.8, -6.2]], w: [[-14.66, -10.5]] } });

  // —— B1→B2 楼梯（2 座，6m 落差，20 级 × 0.30）——
  const STAIR2_N = 20, STAIR2_RUN = 0.30, STAIR2_RISE = 0.30;
  // ① 商业街南侧（贴南墙）：顶平台 x∈[20.0,21.4] → 向西下到 x∈[12.6,14.0]（B2 中央站）
  {
    const z0 = -8.2, z1 = -5.0;
    stepsAlongX('step', (z0 + z1) / 2, 1.6, 20.0, -1, B1, STAIR2_N, STAIR2_RISE, STAIR2_RUN);
    solid('floorStation', 12.6, UG_Y.B2 - 0.35, z0, 14.0, UG_Y.B2, z1, true);            // 底部平台（B2 层）
    // 两侧栏板（从 B2 到 B1 上方 1.05m 当护栏）
    // v4.42：北侧栏板只到 x=20.0（在 x 20.0..21.4 留出 4 号口候梯厅 → 楼梯顶平台的门洞，落地即楼梯口）
    solid('wallTile', 12.6, UG_Y.B2, z0 - 0.25, 20.0, B1 + 1.05, z0, true);
    solid('wallTile', 12.6, UG_Y.B2, z1, 21.4, B1 + 1.05, z1 + 0.25, true);
    solid('wallTile', 12.35, B1, -8.45, 12.6, B1 + 1.05, -4.75, true);                   // v4.42：B1 广场侧洞口西缘护栏（防误坠）
    { const sg = m._signPlane('↓ 中央站 站厅 · B2 地铁 1/2 号线', '#3ee6ff', 2.8, 0.62, 'METRO CONCOURSE'); sg.position.set(20.7, B1 + 2.35, -8.0); sg.rotation.y = Math.PI; g.add(sg); }
    // 台阶上方的斜向灯带（每 4 级一条）
    for (let i = 0; i < 5; i++) strip('eWhite', 14.2 + i * 1.5, B1 - 0.62, z0 + 0.5, 15.0 + i * 1.5, z1 - 0.5);
    const sg = m._signPlane('中央站 站厅 ↓', '#3ee6ff', 3.4, 0.72, 'B2 · METRO CONCOURSE'); sg.position.set(21.8, B1 + 2.0, -6.6); sg.rotation.y = -Math.PI / 2; g.add(sg);
  }
  // ② 商业街北侧（贴北墙）：顶平台 x∈[-21.4,-20.0] → 向东下到 x∈[-14.0,-12.6]（B2 中央站）
  {
    const z0 = 5.0, z1 = 8.2;
    stepsAlongX('step', (z0 + z1) / 2, 1.6, -20.0, 1, B1, STAIR2_N, STAIR2_RISE, STAIR2_RUN);
    solid('floorStation', -14.0, UG_Y.B2 - 0.35, z0, -12.6, UG_Y.B2, z1, true);
    for (const zz of [z0 - 0.25, z1]) solid('wallTile', -21.4, UG_Y.B2, zz, -12.6, B1 + 1.05, zz + 0.25, true);
    solid('wallTile', -12.6, B1, 4.75, -12.35, B1 + 1.05, 8.45, true);                   // v4.42：B1 广场侧洞口东缘护栏（防误坠）
    { const sg = m._signPlane('↓ 中央站 站厅 · B2 地铁 1/2 号线', '#3ee6ff', 2.8, 0.62, 'METRO CONCOURSE'); sg.position.set(-19.75, B1 + 2.6, 7.35); sg.rotation.y = Math.PI / 2; g.add(sg); }
    for (let i = 0; i < 5; i++) strip('eWhite', -15.0 - i * 1.5, B1 - 0.62, z0 + 0.5, -14.2 - i * 1.5, z1 - 0.5);
    const sg = m._signPlane('中央站 站厅 ↓', '#3ee6ff', 3.4, 0.72, 'B2 · METRO CONCOURSE'); sg.position.set(-21.8, B1 + 2.0, 6.6); sg.rotation.y = Math.PI / 2; g.add(sg);
  }

  // —— 商业街陈设：立柱 / 吸顶灯带 / 店铺柜台 + 霓虹招牌 / 长椅 ——
  for (const px of [-34, -24, -12, 12, 24, 34]) pillar('wallTile', px, 0, 1.0, B1, B1C);
  for (let x = -36; x <= 36; x += 9) { strip('eWhite', x - 2.2, B1C + 0.02, -0.35, x + 2.2, 0.35); strip('eCyan', x - 1.2, B1C + 0.02, 2.2, x + 1.2, 2.5); }
  // v4.1：地下商业街每家摊位独立招牌图标 / 专属陈设 / 专属店员（NPC）
  const stallDecor = (sx, side, t) => {   // side: -1 = 北侧摊位（面朝 -z），+1 = 南侧摊位（面朝 +z）
    const zc = side < 0 ? 8.15 : -8.15, zf = side < 0 ? 7.68 : -7.68, ry = side < 0 ? Math.PI : 0, by = B1 + 1.06;
    const F = (type, dx, dz, o = {}) => m._furniture({ type, x: sx + dx, z: (side < 0 ? dz : -dz), rot: ry, y: o.y !== undefined ? o.y : B1 + 0.15, ...o });
    const signs = { shop: 0 };
    // 台面小物 + 摊位前脸海报
    if (t === 'conv') { F('cashReg', 1.4, zc, { y: by, rot: ry }); F('fridge', -2.9, side < 0 ? 7.6 : 7.6, { rot: Math.PI / 2 * 0 + (side < 0 ? Math.PI / 2 : -Math.PI / 2), w: 0.7, d: 0.6, h: 1.95 }); }
    else if (t === 'tea') { F('coffeeBar', 0, 7.35, { rot: ry, w: 2.0, d: 0.6 }); F('cashReg', 1.4, zc, { y: by, rot: ry }); }
    else if (t === 'arcade') { F('arc', 1.2, zc, { y: by, color: 0x2a1f4a, scr: 0xb86bff }); }
    else if (t === 'army') { F('equipLocker', -1.2, zc, { y: by, w: 1.0, d: 0.3, h: 0.62 }); F('cashReg', 1.5, zc, { y: by, rot: ry }); }
    else if (t === 'pharm') { F('crossSign', 1.3, side < 0 ? 7.7 : 7.7, { y: B1 + 2.1, rot: ry }); F('cashReg', -1.4, zc, { y: by, rot: ry }); }
    else if (t === 'net') { F('pcStation', 0, 7.28, { rot: ry, w: 1.4, d: 0.65 }); }
    else if (t === 'ramen') { F('stove', -1.1, 7.25, { rot: ry, w: 1.4, d: 0.55 }); F('steamer', 1.5, zc, { y: by - 0.15 }); }
    else if (t === 'hw') { F('toolWall', 0, side < 0 ? 7.35 : 7.35, { rot: ry, y: B1 + 1.15, w: 2.6, h: 0.8 }); F('hardwareShelf', -2.9, 7.6, { rot: side < 0 ? Math.PI / 2 : -Math.PI / 2, w: 1.6, h: 1.9 }); }
    else if (t === 'digital') { F('displayCase', 0, 7.25, { rot: ry, w: 2.0, d: 0.5, h: 0.85, color: 0x1a2a3a }); }
    else if (t === 'bbq') { F('stove', 0, 7.25, { rot: ry, w: 1.8, d: 0.6 }); F('steamer', 1.7, zc, { y: by - 0.15 }); }
    else if (t === 'pawn') { F('displayCase', 0, 7.25, { rot: ry, w: 2.0, d: 0.5, h: 0.85, color: 0x3a2e14, seed: 3 }); }
    // 店员（站柜台旁，面朝街心）
    m.npcSpots.push({ x: sx + 1.7, z: side < 0 ? 7.25 : -7.25, yaw: side < 0 ? Math.PI : 0, kind: 'stand', y: B1 + 0.15, roleName: t === 'tea' ? '奶茶店员' : t === 'ramen' ? '拉面师傅' : t === 'bbq' ? '烧烤师傅' : t === 'pharm' ? '药房店员' : t === 'hw' ? '五金店员' : t === 'digital' ? '数码店店主' : t === 'pawn' ? '典当行掌柜' : t === 'arcade' ? '电玩城店员' : t === 'army' ? '军品店店主' : t === 'net' ? '咖啡师' : '便利店员' });
  };
  const SHOPS_N = [[-36, '24H 便利店', '#7dffb0', '🏪', 'conv'], [-30, '奶茶 · 咖啡', '#ff8fb8', '🧋', 'tea'], [-8, '电玩城', '#b86bff', '🕹', 'arcade'], [8, '老兵军品', '#ff7a45', '🎖', 'army'], [27, '地下药房', '#5dff8a', '💊', 'pharm'], [33, '数字咖啡', '#3ee6ff', '☕', 'net']];
  const SHOPS_S = [[-36, '拉面 · 盖饭', '#ffb648', '🍜', 'ramen'], [-30, '五金店', '#ffd27a', '🔧', 'hw'], [-8, '二手数码', '#7fe8ff', '📱', 'digital'], [8, '便利店', '#7dffb0', '🏪', 'conv'], [27, '烧烤 · 夜宵', '#ff6a1a', '🍢', 'bbq'], [33, '典当行', '#ffd34a', '💎', 'pawn']];
  for (const [sx, name, col, icon, theme] of SHOPS_N) {
    solid('crate', sx - 2.4, B1, 7.7, sx + 2.4, B1 + 1.05, 8.6, true);
    solid('dark', sx - 2.4, B1 + 0.9, 7.9, sx + 2.4, B1 + 1.0, 8.5, false);
    const sg = m._signPlane(icon + ' ' + name, col, 3.6, 0.8, ''); sg.position.set(sx, B1 + 2.55, 8.72); sg.rotation.y = Math.PI; g.add(sg);
    strip(col === '#7dffb0' ? 'eGreen' : col === '#ffb648' || col === '#ffd27a' || col === '#ffd34a' ? 'eAmber' : col === '#ff7a45' ? 'eOrange' : col === '#ff8fb8' ? 'ePink' : col === '#b86bff' ? 'ePurple' : 'eCyan', sx - 2.2, B1 + 1.12, 7.9, sx + 2.2, 8.1);
    stallDecor(sx, -1, theme);
  }
  for (const [sx, name, col, icon, theme] of SHOPS_S) {
    solid('crate', sx - 2.4, B1, -8.6, sx + 2.4, B1 + 1.05, -7.7, true);
    solid('dark', sx - 2.4, B1 + 0.9, -8.5, sx + 2.4, B1 + 1.0, -7.9, false);
    const sg = m._signPlane(icon + ' ' + name, col, 3.6, 0.8, ''); sg.position.set(sx, B1 + 2.55, -8.72); sg.rotation.y = 0; g.add(sg);
    strip(col === '#7dffb0' ? 'eGreen' : col === '#ffb648' || col === '#ffd27a' || col === '#ffd34a' ? 'eAmber' : col === '#ff6a1a' ? 'eOrange' : col === '#ffd27a' ? 'eAmber' : 'eCyan', sx - 2.2, B1 + 1.12, -8.1, sx + 2.2, -7.9);
    stallDecor(sx, 1, theme);
  }
  for (const bx of [-27, 27]) { block('bench', bx, 6.6, 2.2, 0.4, 0.6, B1); block('bench', bx, -6.6, 2.2, 0.4, 0.6, B1); }
  // 中央客服台（圆形信息岛 → 用方台代替）
  block('dark', 0, 2.6, 3.6, 1.05, 1.4, B1); solid('metal', -1.8, B1 + 1.05, 1.9, 1.8, B1 + 1.12, 3.3, false);
  { const sg = m._signPlane('中央商业街', '#3ee6ff', 6.4, 1.15, 'CENTRAL UNDERGROUND · B1'); sg.position.set(0, B1 + 2.55, 6.0); sg.rotation.y = Math.PI; g.add(sg); }

  // 东地下街：小吃档口 + 桌椅
  const EAST_STALLS = [42.5, 47.5, 60.5];   // v4.42：档口避开 b1_east 南墙 x 52.6..55.8 的「东竖井」入口
  for (let idx = 0; idx < EAST_STALLS.length; idx++) {
    const sx = EAST_STALLS[idx];
    solid('crate', sx - 2.2, B1, 17.9, sx + 2.2, B1 + 1.05, 18.8, true);
    const sg = m._signPlane(['🥙 烤冷面', '🍢 炸串', '🌯 手抓饼'][idx], '#ffb648', 3.2, 0.75, ''); sg.position.set(sx, B1 + 2.4, 18.95); sg.rotation.y = Math.PI; g.add(sg);
    strip('eAmber', sx - 2.0, B1 + 1.12, 18.0, sx + 2.0, 18.2);
    // v4.1：小吃档口专属灶具 + 摊主
    m._furniture({ type: 'stove', x: sx - 0.4, z: 17.3, rot: Math.PI, y: B1 + 0.15, w: 1.8, d: 0.55 });
    m._furniture({ type: 'steamer', x: sx + 1.4, z: 17.6, rot: 0, y: B1 + 0.15 });
    m.npcSpots.push({ x: sx + 1.5, z: 17.2, yaw: Math.PI, kind: 'stand', y: B1 + 0.15, roleName: ['烤冷面师傅', '炸串师傅', '手抓饼师傅'][idx] });
  }
  for (const [tx, tz] of [[47, 10.4], [53, 10.4], [59, 10.4], [48.5, 14.2]]) { block('bench', tx, tz, 1.6, 0.4, 1.0, B1); block('dark', tx, tz, 1.0, 0.66, 0.8, B1); }
  pillar('wallTile', 43, 13, 0.9, B1, B1C); pillar('wallTile', 63.5, 13, 0.9, B1, B1C);
  for (const lx of [46, 55, 62]) strip('eWhite', lx - 2, B1C + 0.02, 12.2, lx + 2, 14.2);
  // 西地下街：拳台 + 木箱堆
  {
    const rx = -53, rz = -13;
    solid('bench', rx - 4, B1, rz - 4, rx + 4, B1 + 0.4, rz + 4, true);             // 拳台（0.4 可直接跨上）
    for (const [qx, qz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) block('metal', rx + qx, rz + qz, 0.28, 1.5, 0.28, B1 + 0.4);
    for (const h of [0.75, 1.25]) { strip('eRed', rx - 4, B1 + 0.4 + h, rz - 4, rx + 4, rz - 3.94); strip('eRed', rx - 4, B1 + 0.4 + h, rz + 3.94, rx + 4, rz + 4); }
    const sg = m._signPlane('地下拳场', '#ff3d81', 5.2, 1.0, 'UNDERGROUND FIGHT CLUB'); sg.position.set(rx, B1 + 2.5, rz + 4.5); sg.rotation.y = Math.PI; g.add(sg);
    for (const [cx2, cz2, s] of [[-63.5, -18.5, 1.3], [-62, -18.4, 1.1], [-42.5, -7.6, 1.2], [-63, -7.5, 1.0], [-42.8, -18.2, 1.4], [-45.2, -8.0, 0.9]]) block('crate', cx2, cz2, s, s, s, B1);
    for (const lx of [-62, -53, -44]) strip('ePurple', lx - 2, B1C + 0.02, -15, lx + 2, -11);
  }

  /* ══════════════════════════════════════════════════════════════════════════
   *  B2（y = -10）：地铁 1 号线（南北）/ 2 号线（东西）
   * ══════════════════════════════════════════════════════════════════════════ */
  const B2 = UG_Y.B2, B2T = UG_Y.B2T, B2C = UG_C.B2;
  // 中央换乘站
  buildRoom({
    id: 'b2_central', x0: -14, x1: 14, z0: -16, z1: 16, y: B2, cy: B2C, floor: 'floorStation', wall: 'wallTile',
    gaps: { n: [[-3.2, 3.2]], s: [[-3.2, 3.2], [-8.2, -5.0]], e: [[-3.2, 3.2], [-8.2, -5.0]], w: [[-3.2, 3.2], [5.0, 8.2]] },
    ceilHoles: [{ x0: 12.6, x1: 14.0, z0: -8.2, z1: -5.0 }, { x0: -14.0, x1: -12.6, z0: 5.0, z1: 8.2 }, { x0: 9.9, x1: 12.15, z0: -7.55, z1: -5.3 }],
    floorHoles: [{ x0: -12.5, x1: -10.1, z0: -15.2, z1: -12.8 }],   // v4.47：B2⇄B3 实验电梯井道洞
  });
  for (const [px, pz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) pillar('wallTile', px, pz, 0.9, B2, B2C);
  // 检票闸机（北口一排 3 台，留 1.2m 过道）
  for (const gx of [-1.6, 0, 1.6]) { block('metal', gx, 11.0, 0.28, 0.95, 1.3, B2); strip('eGreen', gx - 0.1, B2 + 0.96, 10.42, gx + 0.1, 10.55); }
  for (const gx of [-1.6, 0, 1.6]) regInter('gate', gx, B2, 11.0, 1.7, { gx });
  strip('eWhite', -10, B2C + 0.02, -1.2, 10, -0.2); strip('eWhite', -10, B2C + 0.02, 0.2, 10, 1.2); strip('eCyan', -11, B2C + 0.02, 3, 11, 5.5);
  benchSeat(6.0, -6, 2.4, 0.6, B2, Math.PI); benchSeat(10.6, 6, 2.4, 0.6, B2, 0); benchSeat(-10.6, -6, 2.4, 0.6, B2, Math.PI); benchSeat(-10.6, 6, 2.4, 0.6, B2, 0);   // v4.47：东南长椅西移，让位给 B1⇄B2 换乘电梯厅；全部可坐
  benchSeat(-6.0, -6.0, 2.4, 0.6, B2, Math.PI); benchSeat(6.0, 6.0, 2.4, 0.6, B2, 0);
  { const sg = m._signPlane('中央站', '#3ee6ff', 6.0, 1.5, 'CENTRAL · 1 号线 ⇄ 2 号线 换乘站'); sg.position.set(0, B2 + 3.1, 8.6); sg.rotation.y = Math.PI; g.add(sg); }
  { const sg = m._signPlane('1 号线 南北 · 2 号线 东西', '#ffb648', 6.4, 1.05, 'LINE 1 N-S ⇄ LINE 2 W-E'); sg.position.set(0, B2 + 3.3, -11.5); sg.rotation.y = 0; g.add(sg); }
  // 中央站台：轨道装饰（两条发光导轨 + 站台黄线）
  for (const rx of [-1.05, 1.05]) solid('metal', rx - 0.07, B2, -16, rx + 0.07, B2 + 0.1, 16, false);
  strip('eAmber', -3.1, B2 + 0.03, -15.8, -2.9, 15.8); strip('eAmber', 2.9, B2 + 0.03, -15.8, 3.1, 15.8);

  // —— 中途站（4 座）：北站 (0,-60) 南站 (0,60) 西站 (-60,0) 东站 (60,0) ——
  const STATIONS = [
    { key: 'b2_n', name: '北站', axis: 'z', cx: 0, cz: -60, accent: '#3ee6ff', sub: 'NORTH STATION · 1 号线' },
    { key: 'b2_s', name: '南站', axis: 'z', cx: 0, cz: 60, accent: '#3ee6ff', sub: 'SOUTH STATION · 1 号线' },
    { key: 'b2_w', name: '西站', axis: 'x', cx: -60, cz: 0, accent: '#ffb648', sub: 'WEST STATION · 2 号线' },
    { key: 'b2_e', name: '东站', axis: 'x', cx: 60, cz: 0, accent: '#ffb648', sub: 'EAST STATION · 2 号线' },
  ];
  for (const st of STATIONS) {
    const hx = st.axis === 'z' ? 9 : 10, hz = st.axis === 'z' ? 10 : 9;
    st.x0 = st.cx - hx; st.x1 = st.cx + hx; st.z0 = st.cz - hz; st.z1 = st.cz + hz;
    st.gaps = st.axis === 'z' ? { n: [[-3.2, 3.2]], s: [[-3.2, 3.2]] } : { e: [[-3.2, 3.2]], w: [[-3.2, 3.2]] };
    buildRoom({ id: st.key, x0: st.x0, x1: st.x1, z0: st.z0, z1: st.z1, y: B2, cy: B2C, floor: 'floorStation', wall: 'wallTile', gaps: st.gaps });
    // 柱子 / 灯带 / 长椅 / 招牌 / 售货机
    if (st.axis === 'z') {
      pillar('wallTile', st.cx - 6.6, st.cz, 0.9, B2, B2C); pillar('wallTile', st.cx + 6.6, st.cz, 0.9, B2, B2C);
      for (const lz of [st.cz - 6, st.cz, st.cz + 6]) strip('eWhite', st.cx - 4, B2C + 0.02, lz - 0.6, st.cx + 4, lz + 0.6);
      benchSeat(st.cx - 7.8, st.cz - 5, 0.6, 2.2, B2, -Math.PI / 2); benchSeat(st.cx + 7.8, st.cz + 5, 0.6, 2.2, B2, Math.PI / 2);
      block('metal', st.cx + 7.9, st.cz - 6.5, 0.8, 1.9, 0.8, B2);
      for (const rx of [-1.05, 1.05]) solid('metal', st.cx + rx - 0.07, B2, st.z0 + 0.3, st.cx + rx + 0.07, B2 + 0.1, st.z1 - 0.3, false);
      strip('eAmber', st.cx - 3.1, B2 + 0.03, st.z0 + 0.2, st.cx - 2.9, st.z1 - 0.2); strip('eAmber', st.cx + 2.9, B2 + 0.03, st.z0 + 0.2, st.cx + 3.1, st.z1 - 0.2);
      const sg = m._signPlane(st.name, st.accent, 4.6, 1.15, st.sub); sg.position.set(st.cx, B2 + 3.1, st.cz + (st.cz < 0 ? 6 : -6)); sg.rotation.y = st.cz < 0 ? Math.PI : 0; g.add(sg);
    } else {
      pillar('wallTile', st.cx, st.cz - 6.6, 0.9, B2, B2C); pillar('wallTile', st.cx, st.cz + 6.6, 0.9, B2, B2C);
      for (const lx of [st.cx - 6, st.cx, st.cx + 6]) strip('eWhite', lx - 0.6, B2C + 0.02, st.cz - 4, lx + 0.6, st.cz + 4);
      benchSeat(st.cx - 5, st.cz - 7.8, 2.2, 0.6, B2, Math.PI); benchSeat(st.cx + 5, st.cz + 7.8, 2.2, 0.6, B2, 0);
      block('metal', st.cx - 6.5, st.cz + 7.9, 0.8, 1.9, 0.8, B2);
      for (const rz of [-1.05, 1.05]) solid('metal', st.x0 + 0.3, B2, st.cz + rz - 0.07, st.x1 - 0.3, B2 + 0.1, st.cz + rz + 0.07, false);
      strip('eAmber', st.x0 + 0.2, B2 + 0.03, st.cz - 3.1, st.x1 - 0.2, st.cz - 2.9); strip('eAmber', st.x0 + 0.2, B2 + 0.03, st.cz + 2.9, st.x1 - 0.2, st.cz + 3.1);
      const sg = m._signPlane(st.name, st.accent, 4.6, 1.15, st.sub); sg.position.set(st.cx + (st.cx < 0 ? 6 : -6), B2 + 3.1, st.cz); sg.rotation.y = st.cx < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(sg);
    }
  }

  // —— 终点站（4 座，线路尽头，带施工围挡）——
  const TERMINI = [
    { key: 'b2_tn', name: '北终点站', axis: 'z', cx: 0, cz: -138, dir: -1, accent: '#3ee6ff', sub: 'LINE 1 北端 · 前方施工' },
    { key: 'b2_ts', name: '南终点站', axis: 'z', cx: 0, cz: 138, dir: 1, accent: '#3ee6ff', sub: 'LINE 1 南端 · 前方施工' },
    { key: 'b2_tw', name: '西终点站', axis: 'x', cx: -138, cz: 0, dir: -1, accent: '#ffb648', sub: 'LINE 2 西端 · 前方施工' },
    { key: 'b2_te', name: '东终点站', axis: 'x', cx: 138, cz: 0, dir: 1, accent: '#ffb648', sub: 'LINE 2 东端 · 前方施工' },
  ];
  for (const st of TERMINI) {
    const hx = st.axis === 'z' ? 9 : 10, hz = st.axis === 'z' ? 10 : 9;
    st.x0 = st.cx - hx; st.x1 = st.cx + hx; st.z0 = st.cz - hz; st.z1 = st.cz + hz;
    // 只有来车方向留隧道门洞
    if (st.axis === 'z') st.gaps = st.dir < 0 ? { n: [[-3.2, 3.2]] } : { s: [[-3.2, 3.2]] };
    else st.gaps = st.dir < 0 ? { e: [[-3.2, 3.2]] } : { w: [[-3.2, 3.2]] };
    buildRoom({ id: st.key, x0: st.x0, x1: st.x1, z0: st.z0, z1: st.z1, y: B2, cy: B2C, floor: 'floorStation', wall: 'wallTile', gaps: st.gaps });
    // 尽头施工围挡（挡在隧道口另一端）
    if (st.axis === 'z') {
      const wz = st.dir < 0 ? st.z0 + 1.2 : st.z1 - 1.2;
      for (const wx of [-2.2, 0, 2.2]) block('crate', st.cx + wx, wz, 1.6, 1.6, 0.5, B2);
      strip('eAmber', st.cx - 3, B2C + 0.02, st.cz - 5, st.cx + 3, st.cz - 3.5);
      strip('eAmber', st.cx - 3, B2C + 0.02, st.cz + 3.5, st.cx + 3, st.cz + 5);
    } else {
      const wx = st.dir < 0 ? st.x0 + 1.2 : st.x1 - 1.2;
      for (const wz2 of [-2.2, 0, 2.2]) block('crate', wx, st.cz + wz2, 0.5, 1.6, 1.6, B2);
      strip('eAmber', st.cx - 5, B2C + 0.02, st.cz - 3, st.cx - 3.5, st.cz + 3);
      strip('eAmber', st.cx + 3.5, B2C + 0.02, st.cz - 3, st.cx + 5, st.cz + 3);
    }
    const sg = m._signPlane(st.name, st.accent, 4.6, 1.15, st.sub); g.add(sg);
    if (st.axis === 'z') { sg.position.set(st.cx, B2 + 3.1, st.cz + (st.dir < 0 ? 5 : -5)); sg.rotation.y = st.dir < 0 ? 0 : Math.PI; }
    else { sg.position.set(st.cx + (st.dir < 0 ? 5 : -5), B2 + 3.1, st.cz); sg.rotation.y = st.dir < 0 ? -Math.PI / 2 : Math.PI / 2; }
  }

  // —— 隧道（轨道层：地坪 y=-10.3，宽 6.4，高 5.7；含钢轨 / 轨枕 / 灯带）——
  const tunnel = (axis, a0, a1, line) => {
    const w = 3.2, x0 = axis === 'z' ? -w : a0, x1 = axis === 'z' ? w : a1, z0 = axis === 'z' ? a0 : -w, z1 = axis === 'z' ? a1 : w;
    // 道床 + 墙 + 顶
    solid('track', x0, B2T - 0.35, z0, x1, B2T, z1, true);
    if (axis === 'z') {
      solid('wallConc', -w - 0.3, B2T - 0.35, z0, -w, B2C, z1, true);
      solid('wallConc', w, B2T - 0.35, z0, w + 0.3, B2C, z1, true);
      boxGeo('ceil', -w - 0.3, B2C, z0, w + 0.3, B2C + 0.14, z1);
      // 钢轨（两条）
      for (const rx of [-1.05, 1.05]) solid('metal', rx - 0.07, B2T, z0, rx + 0.07, B2T + 0.12, z1, false);
      // 轨枕
      for (let z = z0 + 1; z < z1 - 0.5; z += 2.0) solid('dark', -1.5, B2T, z, 1.5, B2T + 0.06, z + 0.28, false);
      // 侧壁灯带 + 顶灯
      for (let z = z0 + 3; z < z1 - 2; z += 11) {
        strip(line === 1 ? 'eCyan' : 'eAmber', -w + 0.05, B2 + 1.9, z, -w + 0.18, z + 2.6);
        strip(line === 1 ? 'eCyan' : 'eAmber', w - 0.18, B2 + 1.9, z + 3, w - 0.05, z + 5.6);
        strip('eWhite', -1.0, B2C + 0.02, z + 1, 1.0, z + 2.2);
      }
    } else {
      solid('wallConc', x0, B2T - 0.35, -w - 0.3, x1, B2C, -w, true);
      solid('wallConc', x0, B2T - 0.35, w, x1, B2C, w + 0.3, true);
      boxGeo('ceil', x0, B2C, -w - 0.3, x1, B2C + 0.14, w + 0.3);
      for (const rz of [-1.05, 1.05]) solid('metal', x0, B2T, rz - 0.07, x1, B2T + 0.12, rz + 0.07, false);
      for (let x = x0 + 1; x < x1 - 0.5; x += 2.0) solid('dark', x, B2T, -1.5, x + 0.28, B2T + 0.06, 1.5, false);
      for (let x = x0 + 3; x < x1 - 2; x += 11) {
        strip(line === 1 ? 'eCyan' : 'eAmber', x, B2 + 1.9, -w + 0.05, x + 2.6, -w + 0.18);
        strip(line === 1 ? 'eCyan' : 'eAmber', x + 3, B2 + 1.9, w - 0.18, x + 5.6, w - 0.05);
        strip('eWhite', x + 1, B2C + 0.02, -1.0, x + 2.2, 1.0);
      }
    }
  };
  // 1 号线（沿 z）
  tunnel('z', -50, -16, 1); tunnel('z', 16, 50, 1); tunnel('z', -128, -70, 1); tunnel('z', 70, 128, 1);
  // 2 号线（沿 x）
  tunnel('x', -50, -14, 2); tunnel('x', 14, 50, 2); tunnel('x', -128, -70, 2); tunnel('x', 70, 128, 2);
  // 隧道方向指示牌（挂在隧道口内侧）
  {
    const s1 = m._signPlane('1 号线 · 北 ↑ 北站 / 北终点站', '#3ee6ff', 5.2, 0.8, ''); s1.position.set(0, B2 + 2.9, -17.2); s1.rotation.y = 0; g.add(s1);
    const s2 = m._signPlane('1 号线 · 南 ↓ 南站 / 南终点站', '#3ee6ff', 5.2, 0.8, ''); s2.position.set(0, B2 + 2.9, 17.2); s2.rotation.y = Math.PI; g.add(s2);
    const s3 = m._signPlane('2 号线 · 西 ← 西站 / 西终点站', '#ffb648', 5.2, 0.8, ''); s3.position.set(-15.2, B2 + 2.9, 0); s3.rotation.y = Math.PI / 2; g.add(s3);
    const s4 = m._signPlane('2 号线 · 东 → 东站 / 东终点站', '#ffb648', 5.2, 0.8, ''); s4.position.set(15.2, B2 + 2.9, 0); s4.rotation.y = -Math.PI / 2; g.add(s4);
  }
  /* ══════════════════════════════════════════════════════════════════════════
   *  v2.9：地铁「运行列车」系统 —— 1 号线（南北 · 青）/ 2 号线（东西 · 橙）各 1 列在线路上往返运行：
   *        北/西终点站 ⇄ 北/西站 ⇄ 中央站 ⇄ 南/东站 ⇄ 南/东终点站，进站减速、停靠 5 秒再发车（纯视觉，不设碰撞）
   *        每列 3 节车厢程序化建模（车身 / 车窗灯 / 色带 / 车门 / 转向架 / 车顶空调 / 车头灯 / 尾灯），按材质合批 ≈ 8 mesh
   * ══════════════════════════════════════════════════════════════════════════ */
  const TR_LEN = 14.6, TR_CAR_LEN = 4.6, TR_CAR_GAP = 0.2, TR_W = 2.7;
  const makeTrain = (hexLine) => {
    const grp = new THREE.Group();
    const mats = {
      body: new THREE.MeshStandardMaterial({ color: 0xcdd6de, roughness: 0.34, metalness: 0.62 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x808b96, roughness: 0.5, metalness: 0.55 }),
      under: new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.78, metalness: 0.42 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.7, metalness: 0.3 }),
      line: new THREE.MeshBasicMaterial({ color: new THREE.Color(hexLine) }),
      win: new THREE.MeshBasicMaterial({ color: 0xe9f6ff }),
      winDim: new THREE.MeshBasicMaterial({ color: 0x93bccf }),
      red: new THREE.MeshBasicMaterial({ color: 0xff2e2e }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xfff6d6 }),
    };
    const parts = new Map();
    const put = (k, w, h, d, x, y, z) => { const gg = new THREE.BoxGeometry(w, h, d); gg.translate(x, y, z); let a = parts.get(k); if (!a) parts.set(k, a = []); a.push(gg); };
    const half = TR_CAR_LEN / 2, hw = TR_W / 2;
    for (let c = -1; c <= 1; c++) {
      const zc = c * (TR_CAR_LEN + TR_CAR_GAP);
      put('body', TR_W, 2.52, TR_CAR_LEN, 0, 1.75, zc);                    // 车体（0.49 → 3.01）
      put('under', TR_W - 0.14, 0.36, TR_CAR_LEN - 0.08, 0, 0.3, zc);      // 底裙
      put('roof', TR_W - 0.3, 0.16, TR_CAR_LEN - 0.06, 0, 3.08, zc);       // 车顶
      put('roof', 1.45, 0.16, 0.95, 0, 3.22, zc - 1.25);                   // 空调机组 1
      put('roof', 1.45, 0.16, 0.95, 0, 3.22, zc + 1.25);                   // 空调机组 2
      for (const sx of [-1, 1]) {
        put('line', 0.025, 0.2, TR_CAR_LEN - 0.04, sx * (hw + 0.008), 1.28, zc);         // 腰线色带
        put('win', 0.03, 0.64, 0.98, sx * (hw + 0.006), 2.02, zc - 1.55);                 // 车窗 ×2
        put('win', 0.03, 0.64, 0.98, sx * (hw + 0.006), 2.02, zc + 1.55);
        put('dark', 0.03, 1.92, 0.62, sx * (hw + 0.004), 1.44, zc - 0.42);                // 车门 ×2
        put('dark', 0.03, 1.92, 0.62, sx * (hw + 0.004), 1.44, zc + 0.42);
        put('winDim', 0.032, 0.55, 0.2, sx * (hw + 0.006), 2.02, zc - 0.42);              // 车门玻璃
        put('winDim', 0.032, 0.55, 0.2, sx * (hw + 0.006), 2.02, zc + 0.42);
      }
      put('under', TR_W - 0.55, 0.3, 0.9, 0, 0.16, zc - 1.5);              // 转向架
      put('under', TR_W - 0.55, 0.3, 0.9, 0, 0.16, zc + 1.5);
      if (c < 1) put('dark', 1.95, 2.25, 0.24, 0, 1.72, zc + half + 0.1);  // 车厢连接风挡
    }
    // 车头（+z 端）
    const zf = 1.5 * TR_CAR_LEN + TR_CAR_GAP + 0.02;
    put('winDim', 1.95, 0.78, 0.05, 0, 2.2, zf);
    put('line', 2.2, 0.16, 0.05, 0, 1.28, zf);
    put('lamp', 0.3, 0.16, 0.05, -0.86, 0.92, zf + 0.01); put('lamp', 0.3, 0.16, 0.05, 0.86, 0.92, zf + 0.01);
    put('dark', 2.5, 0.34, 0.2, 0, 0.34, zf);
    put('lamp', 0.9, 0.2, 0.04, 0, 2.82, zf + 0.01);                       // 车头方向灯板
    // 车尾（-z 端）尾灯
    const zr = -zf;
    put('winDim', 1.8, 0.66, 0.05, 0, 2.2, zr);
    put('red', 0.3, 0.16, 0.05, -0.86, 0.92, zr - 0.01); put('red', 0.3, 0.16, 0.05, 0.86, 0.92, zr - 0.01);
    put('dark', 2.5, 0.34, 0.2, 0, 0.34, zr);
    for (const [k, geos] of parts) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, mats[k]);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
      grp.add(mesh);
    }
    grp.userData.mats = mats;
    return grp;
  };
  const subway = { trains: [] };
  const makeRun = (axis, hex, stops, startIdx, dir, dwell) => {
    const grp = makeTrain(hex); g.add(grp);
    grp.rotation.y = axis === 'x' ? Math.PI / 2 : 0;
    const tr = { axis, grp, stops, i: startIdx, next: startIdx, dir, s: stops[startIdx], dwell, moving: false, v: 0 };
    if (axis === 'x') grp.position.set(tr.s, B2T, 0); else grp.position.set(0, B2T, tr.s);
    subway.trains.push(tr);
  };
  makeRun('z', '#3ee6ff', [-138, -60, 0, 60, 138], 1, 1, 1.5);    // 1 号线：北站 → 中央站 → 南站 …
  makeRun('x', '#ffb648', [-138, -60, 0, 60, 138], 1, 1, 7.5);    // 2 号线：西站 → 中央站 → 东站 …（错开换乘时间）
  const SW_VMAX = 13.0, SW_ACC = 4.6, SW_DWELL = 5.0;
  subway.update = (dt) => {
    for (const tr of subway.trains) {
      if (tr.dwell > 0) { tr.dwell -= dt; if (tr.dwell > 0) continue; }
      if (!tr.moving) { let ni = tr.i + tr.dir; if (ni < 0 || ni >= tr.stops.length) { tr.dir = -tr.dir; ni = tr.i + tr.dir; } tr.next = ni; tr.moving = true; }
      const target = tr.stops[tr.next], dist = target - tr.s, sg = Math.sign(dist) || 1, ad = Math.abs(dist);
      const v = Math.min(SW_VMAX, Math.sqrt(2 * SW_ACC * ad) + 1.0);
      tr.v = v;
      const step = Math.min(ad, v * dt);
      tr.s += sg * step;
      if (ad - step < 0.03) { tr.s = target; tr.i = tr.next; tr.moving = false; tr.dwell = SW_DWELL; tr.v = 0; }
      if (tr.axis === 'x') tr.grp.position.x = tr.s; else tr.grp.position.z = tr.s;
    }
  };
  m.subway = subway;
  m.subway.info = () => subway.trains.map(t => ({ axis: t.axis, s: +t.s.toFixed(2), moving: t.moving, dwell: +t.dwell.toFixed(2), next: t.next, dir: t.dir }));
  // 中央站十字交叉：补画 2 号线（东西向）钢轨 + 站台黄线（原来是 1 号线南北向的）
  for (const rz of [-1.05, 1.05]) solid('metal', -14, B2, rz - 0.07, 14, B2 + 0.1, rz + 0.07, false);
  strip('eAmber', -13.8, B2 + 0.03, -3.1, 13.8, -2.9); strip('eAmber', -13.8, B2 + 0.03, 2.9, 13.8, 3.1);

  /* ══════════════════════════════════════════════════════════════════════════
   *  v2.9：B2 站厅装饰 —— 自动售票机 TVM / 售货机 / 垃圾桶 / 消火栓箱 / 墙裙色带 / 广告灯箱 / 出发信息屏 / 站台大钟 / 问询台
   *  （全部并入原有合批桶 → 几乎零额外 draw call；TVM/售货机/问询台带碰撞）
   * ══════════════════════════════════════════════════════════════════════════ */
  const clockFaceTex = ctex(256, (x, S) => {
    x.fillStyle = '#0e141b'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#f2f6fa'; x.beginPath(); x.arc(S / 2, S / 2, S * 0.44, 0, 7); x.fill();
    x.strokeStyle = '#0e141b'; x.lineWidth = 10; x.beginPath(); x.arc(S / 2, S / 2, S * 0.44, 0, 7); x.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.lineWidth = i % 3 === 0 ? 9 : 4; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * S * 0.33, S / 2 + Math.sin(a) * S * 0.33); x.lineTo(S / 2 + Math.cos(a) * S * 0.41, S / 2 + Math.sin(a) * S * 0.41); x.stroke(); }
    x.lineCap = 'round'; x.lineWidth = 11; x.beginPath(); x.moveTo(S / 2, S / 2); x.lineTo(S / 2 + Math.cos(-Math.PI * 0.66) * S * 0.22, S / 2 + Math.sin(-Math.PI * 0.66) * S * 0.22); x.stroke();
    x.lineWidth = 7; x.beginPath(); x.moveTo(S / 2, S / 2); x.lineTo(S / 2 + Math.cos(-Math.PI * 0.08) * S * 0.32, S / 2 + Math.sin(-Math.PI * 0.08) * S * 0.32); x.stroke();
    x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(S / 2, S / 2, S * 0.035, 0, 7); x.fill();
  });
  const clockFaceMat = new THREE.MeshBasicMaterial({ map: clockFaceTex });
  const clockRimMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.5, metalness: 0.7 });
  const hangClock = (x, y, z, s = 1.2) => {
    const grp = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CircleGeometry(s * 0.5, 28), clockFaceMat); face.position.z = 0.076;
    const back = new THREE.Mesh(new THREE.CircleGeometry(s * 0.5, 28), clockFaceMat); back.rotation.y = Math.PI; back.position.z = -0.076;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.55, s * 0.55, 0.14, 28), clockRimMat); rim.rotation.x = Math.PI / 2;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), clockRimMat); rod.position.y = s * 0.55 + 0.3;
    grp.add(face, back, rim, rod); grp.position.set(x, y, z); g.add(grp);
    regInter('clock', x, y - 3.95, z, 1.9, { x, y, z });
  };
  // face = 墙/机器朝外的方向：'e' 朝 +x · 'w' 朝 -x · 's' 朝 +z · 'n' 朝 -z；wallCoord = 墙面坐标，along = 沿墙坐标
  const faceBox = (key, face, wallCoord, along, o0, o1, y0, y1, half) => {
    if (face === 'e') boxGeo(key, wallCoord + o0, y0, along - half, wallCoord + o1, y1, along + half);
    else if (face === 'w') boxGeo(key, wallCoord - o1, y0, along - half, wallCoord - o0, y1, along + half);
    else if (face === 's') boxGeo(key, along - half, y0, wallCoord + o0, along + half, y1, wallCoord + o1);
    else boxGeo(key, along - half, y0, wallCoord - o1, along + half, y1, wallCoord - o0);
  };
  const faceCol = (face, wallCoord, along, o0, o1, y0, y1, half) => {
    if (face === 'e') m.addBox(wallCoord + o0, y0, along - half, wallCoord + o1, y1, along + half, 'metal');
    else if (face === 'w') m.addBox(wallCoord - o1, y0, along - half, wallCoord - o0, y1, along + half, 'metal');
    else if (face === 's') m.addBox(along - half, y0, wallCoord + o0, along + half, y1, wallCoord + o1, 'metal');
    else m.addBox(along - half, y0, wallCoord - o1, along + half, y1, wallCoord - o0, 'metal');
  };
  const faceStand = (face, wallCoord, along, dist = 1.0) => face === 'e' ? [wallCoord + dist, along] : face === 'w' ? [wallCoord - dist, along] : face === 's' ? [along, wallCoord + dist] : [along, wallCoord - dist];
  const tvmAt = (face, wallCoord, along, y) => {
    { const sp = faceStand(face, wallCoord, along, 1.02); regInter('tvm', sp[0], y, sp[1], 1.95, { face, along }); }
    faceCol(face, wallCoord, along, 0, 0.62, y, y + 1.84, 0.39);
    faceBox('metal', face, wallCoord, along, 0.004, 0.62, y, y + 1.84, 0.39);
    faceBox('dark', face, wallCoord, along, 0.62, 0.645, y + 1.0, y + 1.74, 0.34);
    faceBox('eCyan', face, wallCoord, along, 0.645, 0.66, y + 1.2, y + 1.62, 0.28);
    faceBox('eWhite', face, wallCoord, along, 0.645, 0.665, y + 1.0, y + 1.08, 0.25);
    faceBox('eAmber', face, wallCoord, along, 0.645, 0.665, y + 0.8, y + 0.87, 0.15);
    faceBox('dark', face, wallCoord, along, 0.645, 0.675, y + 0.44, y + 0.54, 0.2);
    faceBox('eGreen', face, wallCoord, along, 0.6, 0.68, y + 1.84, y + 1.96, 0.34);
  };
  const vendingAt = (face, wallCoord, along, y, glow = 'eCyan') => {
    { const sp = faceStand(face, wallCoord, along, 1.02); regInter('vending', sp[0], y, sp[1], 1.95, { face, along }); }
    faceCol(face, wallCoord, along, 0, 0.78, y, y + 1.96, 0.47);
    faceBox('dark', face, wallCoord, along, 0.004, 0.78, y, y + 1.96, 0.47);
    faceBox(glow, face, wallCoord, along, 0.78, 0.80, y + 0.96, y + 1.8, 0.38);       // 发光橱窗
    faceBox('eWhite', face, wallCoord, along, 0.78, 0.81, y + 0.86, y + 0.92, 0.32);
    faceBox('eGreen', face, wallCoord, along, 0.78, 0.81, y + 0.66, y + 0.74, 0.12);
    faceBox('dark', face, wallCoord, along, 0.78, 0.82, y + 0.26, y + 0.42, 0.3);   // 取货口
  };
  const trashAt = (x, z, y) => { boxGeo('dark', x - 0.2, y, z - 0.2, x + 0.2, y + 0.8, z + 0.2); boxGeo('metal', x - 0.22, y + 0.8, z - 0.22, x + 0.22, y + 0.87, z + 0.22); regInter('trash', x, y, z, 1.8, { x, z, y }); };

  const fireBoxAt = (face, wallCoord, along, y) => {
    { const sp = faceStand(face, wallCoord, along, 0.95); regInter('firebox', sp[0], y, sp[1], 1.75, { face, along }); }
    faceBox('eRed', face, wallCoord, along, 0.005, 0.13, y + 0.65, y + 1.45, 0.3);
    faceBox('eWhite', face, wallCoord, along, 0.13, 0.15, y + 1.02, y + 1.34, 0.22);
  };
  const wallBand = (key, x0b, y0b, z0b, x1b, y1b, z1b) => boxGeo(key, x0b, y0b, z0b, x1b, y1b, z1b);

  // —— 4 座中途站 ——
  for (const st of STATIONS) {
    const wx0 = st.x0 + 0.075, wx1 = st.x1 - 0.075, wz0 = st.z0 + 0.075, wz1 = st.z1 - 0.075;
    const c = st.axis === 'z' ? '#3ee6ff' : '#ffb648', ck = st.axis === 'z' ? 'eCyan' : 'eAmber', ck2 = st.axis === 'z' ? 'eAmber' : 'eCyan';
    if (st.axis === 'z') {
      tvmAt('e', wx0, st.cz + 3.0, B2); tvmAt('e', wx0, st.cz + 3.9, B2);
      vendingAt('e', wx0, st.cz - 1.3, B2, 'ePink');
      trashAt(wx0 + 0.42, st.cz + 5.6, B2);
      fireBoxAt('w', wx1, st.cz + 1.2, B2);
      wallBand(ck, wx0 + 0.004, B2 + 0.96, wz0 + 1.2, wx0 + 0.02, B2 + 1.14, wz1 - 1.2);
      wallBand(ck2, wx1 - 0.02, B2 + 0.96, wz0 + 1.2, wx1 - 0.004, B2 + 1.14, wz1 - 1.2);
      const ad1 = m._signPlane('安全出行 · 文明乘车', c, 2.6, 1.05, 'METRO SAFETY'); ad1.position.set(wx1 - 0.03, B2 + 2.15, st.cz + 6.2); ad1.rotation.y = -Math.PI / 2; g.add(ad1);
      const ad2 = m._signPlane('霓虹城地铁', c, 2.6, 1.05, 'NEON CITY METRO · B2'); ad2.position.set(wx0 + 0.03, B2 + 2.15, st.cz - 6.0); ad2.rotation.y = Math.PI / 2; g.add(ad2);
      const ex1 = m._signPlane(st.name + ' · 出口', c, 3.0, 0.7, 'EXIT ↑ · 1 号线站台'); ex1.position.set(st.cx, B2 + 4.1, st.cz - 7.0); ex1.rotation.y = 0; g.add(ex1);
      regInter('ad', wx1 - 1.05, B2, st.cz + 6.2, 2.0, { msg: '安全出行 · 文明乘车' }); regInter('ad', wx0 + 1.05, B2, st.cz - 6.0, 2.0, { msg: '霓虹城地铁 · 1 号线' });
      { const sgT = m._signPlane('自动售票 TVM', c, 1.8, 0.42, 'TICKETS'); sgT.position.set(wx0 + 0.14, B2 + 2.5, st.cz + 3.45); sgT.rotation.y = Math.PI / 2; g.add(sgT); }
      { const sgV = m._signPlane('自动售货', c, 1.6, 0.4, 'VENDING'); sgV.position.set(wx0 + 0.14, B2 + 2.58, st.cz - 1.3); sgV.rotation.y = Math.PI / 2; g.add(sgV); }
    } else {
      tvmAt('s', wz0, st.cx - 2.6, B2); tvmAt('s', wz0, st.cx - 1.75, B2);
      vendingAt('s', wz0, st.cx + 0.7, B2, 'ePink');
      trashAt(st.cx + 7.2, wz0 + 0.42, B2);
      fireBoxAt('n', wz1, st.cx + 1.6, B2);
      wallBand(ck, wx0 + 1.2, B2 + 0.96, wz0 + 0.004, wx1 - 1.2, B2 + 1.14, wz0 + 0.02);
      wallBand(ck2, wx0 + 1.2, B2 + 0.96, wz1 - 0.02, wx1 - 1.2, B2 + 1.14, wz1 - 0.004);
      const ad1 = m._signPlane('安全出行 · 文明乘车', c, 2.6, 1.05, 'METRO SAFETY'); ad1.position.set(st.cx + 2.6, B2 + 2.15, wz1 - 0.03); ad1.rotation.y = Math.PI; g.add(ad1);
      const ad2 = m._signPlane('霓虹城地铁', c, 2.6, 1.05, 'NEON CITY METRO · B2'); ad2.position.set(st.cx - 2.2, B2 + 2.15, wz0 + 0.03); ad2.rotation.y = 0; g.add(ad2);
      const ex1 = m._signPlane(st.name + ' · 出口', c, 3.0, 0.7, 'EXIT ↑ · 2 号线站台'); ex1.position.set(st.cx - 7.0, B2 + 4.1, st.cz); ex1.rotation.y = Math.PI / 2; g.add(ex1);
      regInter('ad', st.cx + 2.6, B2, wz1 - 1.05, 2.0, { msg: '安全出行 · 文明乘车' }); regInter('ad', st.cx - 2.2, B2, wz0 + 1.05, 2.0, { msg: '霓虹城地铁 · 2 号线' });
      { const sgT = m._signPlane('自动售票 TVM', c, 1.8, 0.42, 'TICKETS'); sgT.position.set(st.cx - 2.17, B2 + 2.5, wz0 + 0.14); sgT.rotation.y = 0; g.add(sgT); }
      { const sgV = m._signPlane('自动售货', c, 1.6, 0.4, 'VENDING'); sgV.position.set(st.cx + 0.7, B2 + 2.58, wz0 + 0.14); sgV.rotation.y = 0; g.add(sgV); }
    }
    hangClock(st.cx, B2 + 3.95, st.cz, 1.2);
  }

  // —— 中央换乘站（x∈[-14,14] · z∈[-16,16]）——
  {
    const wx0 = -14 + 0.075, wx1 = 14 - 0.075, wz0 = -16 + 0.075, wz1 = 16 - 0.075;
    tvmAt('e', wx0, 3.4, B2); tvmAt('e', wx0, 4.3, B2);
    tvmAt('w', wx1, 3.4, B2); tvmAt('w', wx1, 4.3, B2);
    vendingAt('e', wx0, -10.2, B2, 'eCyan');
    vendingAt('w', wx1, 8.4, B2, 'ePink');
    trashAt(12.9, 13.6, B2); trashAt(-12.7, -8.6, B2);
    fireBoxAt('n', wz1, 5.6, B2); fireBoxAt('n', wz1, -9.8, B2);
    // 墙裙色带：南北墙青色（1 号线）· 东西墙橙色（2 号线）—— 避开门洞分段
    const bY0 = B2 + 0.96, bY1 = B2 + 1.14;
    for (const [a, b] of [[-12.7, -3.6], [3.6, 12.7]]) wallBand('eCyan', a, bY0, wz1 - 0.02, b, bY1, wz1 - 0.004);       // 南墙（z=16，门洞 x∈[-3.2,3.2]）
    for (const [a, b] of [[-12.7, -8.6], [3.6, 12.7]]) wallBand('eCyan', a, bY0, wz0 + 0.004, b, bY1, wz0 + 0.02);       // 北墙（z=-16，门洞 x∈[-3.2,3.2]∪[-8.2,-5.0]）
    for (const [a, b] of [[-14.7, -3.6], [8.6, 14.7]]) wallBand('eAmber', wx0 + 0.004, bY0, a, wx0 + 0.02, bY1, b);       // 西墙（x=-14，门洞 z∈[-3.2,3.2]∪[5.0,8.2]）
    for (const [a, b] of [[-14.7, -8.6], [3.6, 14.7]]) wallBand('eAmber', wx1 - 0.02, bY0, a, wx1 - 0.004, bY1, b);       // 东墙（x=14，门洞 z∈[-3.2,3.2]∪[-8.2,-5.0]）
    // 问询台（左南角）
    solid('dark', -9.9, B2, 13.4, -7.5, B2 + 1.02, 14.25, true);
    solid('metal', -10.0, B2 + 1.02, 13.32, -7.4, B2 + 1.09, 14.33, false);
    strip('eCyan', -9.6, B2 + 1.12, 13.42, -7.8, 14.2);
    const info = m._signPlane('问询处', '#3ee6ff', 1.9, 0.5, 'INFORMATION'); info.position.set(-8.7, B2 + 1.62, 13.37); info.rotation.y = Math.PI; g.add(info);
    regInter('info', -8.7, B2, 12.75, 2.2, { x: -8.7, z: 13.8 });
    // 广告灯箱
    const a1 = m._signPlane('霓虹城地铁 · 中央换乘站', '#3ee6ff', 3.4, 1.2, 'CENTRAL INTERCHANGE · LINE 1 ⇄ LINE 2'); a1.position.set(7.6, B2 + 2.2, wz0 + 0.03); a1.rotation.y = 0; g.add(a1);
    const a2 = m._signPlane('文明乘车 · 先下后上', '#ffb648', 3.2, 1.15, 'MIND THE GAP'); a2.position.set(9.2, B2 + 2.2, wz1 - 0.03); a2.rotation.y = Math.PI; g.add(a2);
    regInter('ad', 7.6, B2, wz0 + 1.1, 2.0, { msg: '霓虹城地铁 · 中央换乘站' }); regInter('ad', 9.2, B2, wz1 - 1.1, 2.0, { msg: '文明乘车 · 先下后上' });
    // 吊挂发车信息屏（南门口上方）
    const dep = m._signPlane('1 号线 往南终点站 · 即将进站 ｜ 2 号线 往东终点站 · 约 3 分钟', '#7dffb0', 6.6, 0.72, 'DEPARTURES'); dep.position.set(0, B2 + 2.55, wz1 - 0.06); dep.rotation.y = Math.PI; g.add(dep);
    regInter('dep', 0, B2, 14.6, 2.3, {});
    // 吊挂大钟 ×2
    hangClock(0, B2 + 3.95, 11.0, 1.35);
    hangClock(0, B2 + 3.95, -11.4, 1.35);
    /* v4.47：候车厅模型优化 —— 自动售票/售货吊牌 · 行李寄存柜 · 天花格栅灯阵 · 站台引导地灯 */
    { const sT1 = m._signPlane('自动售票 TVM', '#3ee6ff', 2.0, 0.44, 'TICKETS'); sT1.position.set(-13.15, B2 + 2.5, 3.85); sT1.rotation.y = Math.PI / 2; g.add(sT1); }
    { const sT2 = m._signPlane('自动售票 TVM', '#3ee6ff', 2.0, 0.44, 'TICKETS'); sT2.position.set(13.15, B2 + 2.5, 3.85); sT2.rotation.y = -Math.PI / 2; g.add(sT2); }
    { const sV1 = m._signPlane('自动售货', '#ff7ab8', 1.7, 0.4, 'VENDING'); sV1.position.set(-13.15, B2 + 2.6, -10.2); sV1.rotation.y = Math.PI / 2; g.add(sV1); }
    { const sV2 = m._signPlane('自动售货', '#ff7ab8', 1.7, 0.4, 'VENDING'); sV2.position.set(13.15, B2 + 2.6, 8.4); sV2.rotation.y = -Math.PI / 2; g.add(sV2); }
    // 行李寄存柜（北墙东段，3 门）
    for (let li = 0; li < 3; li++) {
      const lx = 8.6 + li * 1.02;
      solid('metal', lx, B2, -15.6, lx + 0.96, B2 + 1.86, -15.05, true);
      boxGeo('eCyan', lx + 0.1, B2 + 1.5, -15.045, lx + 0.86, B2 + 1.56, -15.03);
      boxGeo('dark', lx + 0.42, B2 + 1.02, -15.045, lx + 0.54, B2 + 1.16, -15.02);
      boxGeo('eGreen', lx + 0.14, B2 + 0.78, -15.045, lx + 0.24, B2 + 0.9, -15.03);
    }
    regInter('locker', 10.1, B2, -14.35, 2.1, { x: 10.1, z: -15.3 });
    // 天花格栅灯阵（中央厅 3×4）
    for (const lx of [-9, -3, 3, 9]) for (const lz of [-11, -4, 4, 11]) strip('eWhite', lx - 0.22, B2C + 0.025, lz - 1.6, lx + 0.22, lz + 1.6);
    // 站台边缘引导地灯
    for (const lx of [-10, -5, 5, 10]) { strip('eCyan', lx - 0.8, B2 + 0.02, -1.9, lx + 0.8, -1.55); strip('eCyan', lx - 0.8, B2 + 0.02, 1.55, lx + 0.8, 1.9); }
  }

  /* —— v2.9：B1 商业街补充装饰（导向牌 / 垃圾桶 / 消火栓箱 / 线路总览）—— */
  {
    trashAt(-18.4, -6.6, B1); trashAt(18.4, 6.6, B1);
    fireBoxAt('n', 9 - 0.075, -20, B1); fireBoxAt('s', -9 + 0.075, 18.5, B1);
    const s1 = m._signPlane('↓ 地铁 1 号线 / 2 号线 · 中央站', '#3ee6ff', 4.2, 0.8, 'METRO LINE 1 / 2 · B2'); s1.position.set(0, B1 + 2.95, -3.6); s1.rotation.y = 0; g.add(s1);
    const s2 = m._signPlane('↓ 地铁 1 号线 / 2 号线 · 中央站', '#3ee6ff', 4.2, 0.8, 'METRO LINE 1 / 2 · B2'); s2.position.set(0, B1 + 2.95, 3.6); s2.rotation.y = Math.PI; g.add(s2);
    // 商业街中段悬挂彩灯串（暖光小球）
    for (let x = -32; x <= 32; x += 8) { strip('eAmber', x - 1.6, B1C + 0.02, 0, x + 1.6, 0.4); }
  }

  /* ══════════════════════════════════════════════════════════════════════════
   *  B3（y = -16）：下水道环线 + 黑箱研究所 + 泵房
   * ══════════════════════════════════════════════════════════════════════════ */
  const B3 = UG_Y.B3, B3C = UG_C.B3, SWC = -13.1;      // 下水道净高 2.9m
  // ① 黑箱研究所（x∈[-36,-8] · z∈[-26,8]）
  buildRoom({
    id: 'b3_lab', x0: -36, x1: -8, z0: -26, z1: 8, y: B3, cy: B3C, floor: 'labFloor', wall: 'labWall',
    gaps: { e: [[-26.0, -23.5], [-2, 2]], w: [[-2, 2]] },      // 东墙：北侧接 B2→B3 楼梯候梯厅；中段接下水道主干；西墙：接下水道西连接段
    ceilHoles: [{ x0: -12.5, x1: -10.1, z0: -15.2, z1: -12.8 }],   // v4.47：B2⇄B3 实验电梯穿顶洞
  });
  // 样本库（西北角 x∈[-36,-27] · z∈[-8,8]）
  wallXof('labWall', -27, -8, 8, B3, B3C, [[-2.5, 0.5]]);
  wallZof('labWall', -8, -36, -27, B3, B3C, [[-32.0, -29.5]]);
  // 办公区（西南角 x∈[-27,-14] · z∈[-26,-14]，半开放）
  wallXof('labWall', -27, -26, -14, B3, B3C, [[-22.0, -19.0]]);
  wallZof('labWall', -14, -27, -14, B3, B3C, [[-21.5, -18.5]]);
  // 柱子 + 灯带
  for (const [px, pz] of [[-24, -4], [-16, -4], [-24, 4], [-16, 4], [-15, -12]]) pillar('labWall', px, pz, 0.7, B3, B3C);
  for (const lx of [-31, -22, -13]) for (const lz of [-20, -10, 0]) strip('eWhite', lx - 1.6, B3C + 0.02, lz - 0.5, lx + 1.6, lz + 0.5);
  // 中央反应堆（发光核心 + 环形护栏）
  {
    const RX = -21.5, RZ = -6;
    solid('dark', RX - 1.9, B3, RZ - 1.9, RX + 1.9, B3 + 0.45, RZ + 1.9, true);
    solid('metal', RX - 1.1, B3 + 0.45, RZ - 1.1, RX + 1.1, B3 + 2.9, RZ + 1.1, true, 'metal');
    strip('eCyan', RX - 1.14, B3 + 1.4, RZ - 0.9, RX - 1.1, RZ + 0.9); strip('eCyan', RX + 1.1, B3 + 1.4, RZ - 0.9, RX + 1.14, RZ + 0.9);
    strip('eCyan', RX - 1.1, B3 + 2.95, RZ - 1.1, RX + 1.1, RZ + 1.1);
    for (const [qx, qz] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) pillar('metal', RX + qx, RZ + qz, 0.18, B3, B3 + 1.05);
    const sg = m._signPlane('黑箱研究所', '#5dff8a', 6.2, 1.2, 'BLACKBOX LAB · B3 · 管制区域'); sg.position.set(-13.5, B3 + 3.3, 6.8); sg.rotation.y = Math.PI; g.add(sg);
  }
  // 实验台 / 服务器机柜 / 样本罐
  for (const [bx, bz, w, d2] of [[-31, -1.5, 3.6, 1.0], [-30, 5.0, 3.6, 1.0], [-31, -4.5, 3.6, 1.0], [-16, 1.5, 3.6, 1.0], [-12, -4.0, 1.2, 3.6]]) {
    solid('metal', bx - w / 2, B3, bz - d2 / 2, bx + w / 2, B3 + 0.92, bz + d2 / 2, true, 'metal');
    strip('eCyan', bx - w / 2 + 0.2, B3 + 0.94, bz - 0.12, bx + w / 2 - 0.2, bz + 0.12);
  }
  for (const sz of [-9.5, -11.5]) { solid('dark', -9.4, B3, sz - 0.5, -8.55, B3 + 2.2, sz + 0.5, true, 'metal'); strip('eGreen', -9.42, B3 + 1.2, sz - 0.3, -9.36, sz + 0.3); }
  for (const [tx, tz] of [[-12.5, 4.2], [-12.5, -1.2], [-29, -10.5], [-29, -22]]) {
    solid('metal', tx - 0.55, B3, tz - 0.55, tx + 0.55, B3 + 1.35, tz + 0.55, true, 'metal');
    strip('eGreen', tx - 0.42, B3 + 1.37, tz - 0.42, tx + 0.42, tz + 0.42);
  }
  // 办公区桌椅（3 张办公桌）
  for (const [dx2, dz2] of [[-23.5, -20.5], [-18.0, -20.5], [-23.5, -16.5]]) {
    solid('crate', dx2 - 0.8, B3, dz2 - 0.45, dx2 + 0.8, B3 + 0.76, dz2 + 0.45, true);
    solid('dark', dx2 - 0.35, B3 + 0.76, dz2 - 0.06, dx2 + 0.35, B3 + 1.16, dz2 + 0.06, false);
    strip('eCyan', dx2 - 0.36, B3 + 1.17, dz2 - 0.08, dx2 + 0.36, dz2 + 0.08);
  }

  // ② 下水道环线（净高 2.9，中央毒水渠 + 两侧步道）：S1 主干 / S2 东竖 / S3 北支 / S4 南支 / S5 西竖 / L 西连接
  const sewerRoom = (id, x0, x1, z0, z1, gaps) => {
    buildRoom({ id, x0, x1, z0, z1, y: B3, cy: SWC, floor: 'sewer', wall: 'sewer', gaps, ceil: 'ceil' });
    // 中央污水渠（发光绿水面 + 两侧渠沿灯带，贴地装饰，不挡路）
    if (x1 - x0 >= z1 - z0) {   // 东西向
      const zc = (z0 + z1) / 2;
      boxGeo('water', x0 + 0.9, B3 + 0.005, zc - 0.95, x1 - 0.9, B3 + 0.045, zc + 0.95);
      strip('eGreen', x0 + 0.6, B3 + 0.03, zc - 0.98, x1 - 0.6, zc - 0.9);
      strip('eGreen', x0 + 0.6, B3 + 0.03, zc + 0.9, x1 - 0.6, zc + 0.98);
      for (let x = x0 + 4; x < x1 - 3; x += 9) strip('eWhite', x, SWC + 0.02, zc - 0.25, x + 2.4, zc + 0.25);
    } else {
      const xc = (x0 + x1) / 2;
      boxGeo('water', xc - 0.95, B3 + 0.005, z0 + 0.9, xc + 0.95, B3 + 0.045, z1 - 0.9);
      strip('eGreen', xc - 0.98, B3 + 0.03, z0 + 0.6, xc - 0.9, z1 - 0.6);
      strip('eGreen', xc + 0.9, B3 + 0.03, z0 + 0.6, xc + 0.98, z1 - 0.6);
      for (let z = z0 + 4; z < z1 - 3; z += 9) strip('eWhite', xc - 0.25, SWC + 0.02, z, xc + 0.25, z + 2.4);
    }
  };
  sewerRoom('sw_main', -8, 48, -2, 2, { w: [[-2, 2]], e: [[-2, 2]] });
  sewerRoom('sw_east', 48, 52, -28, 28, { w: [[-2, 2]], n: [[48, 52]], s: [[48, 52]], e: [[13, 17]] });
  sewerRoom('sw_north', -46, 52, 28, 32, { s: [[48, 52]], w: [[28, 32]] });
  sewerRoom('sw_south', -46, 52, -32, -28, { n: [[48, 52]], w: [[-32, -28]] });
  sewerRoom('sw_west', -50, -46, -28, 28, { n: [[-50, -46]], s: [[-50, -46]], e: [[-2, 2]] });
  sewerRoom('sw_link', -46, -36, -2, 2, { w: [[-2, 2]], e: [[-2, 2]] });
  // ③ 泵房（x∈[52,64] · z∈[10,22]，净高 2.9）：接东竖井（西墙 z∈[13,17]）+ 通往 B4 的楼梯（东墙 z∈[14.2,17.4]）
  buildRoom({ id: 'sw_pump', x0: 52, x1: 64, z0: 10, z1: 22, y: B3, cy: SWC, floor: 'sewer', wall: 'sewer', gaps: { w: [[13, 17]], e: [[10.5, 12.5], [14.2, 17.4]], n: [[54.2, 55.9]] }, ceilHoles: [{ x0: 61.85, x1: 63.75, z0: 13.5, z1: 15.4 }] });   // v4.47：东墙加开 B3→B4 电梯通廊门洞；天花板挖深井电梯洞   // v4.42：n 门洞接东竖井底部候梯厅
  for (const [px, pz] of [[56.5, 15.2], [60.5, 15.2]]) { block('metal', px, pz, 2.4, 1.5, 1.6, B3); strip('eAmber', px - 0.9, B3 + 1.52, pz - 0.1, px + 0.9, pz + 0.1); }
  solid('metal', 53.2, B3 + 1.9, 19.5, 63.4, B3 + 2.15, 19.9, false);
  strip('eWhite', 54, SWC + 0.02, 12.5, 57.5, 13.1);
  { const sg = m._signPlane('泵房 · 通往地底深处', '#ffb648', 4.6, 0.95, 'PUMP ROOM · ↓ 远古遗迹 B4'); sg.position.set(58, B3 + 2.2, 14.9); sg.rotation.y = 0; g.add(sg); }

  // ④ B2 中央站 → B3 研究所 的楼梯（沿 z 下降 6m：顶 z∈[-16,-17.4]，台阶到 z=-23.4，候梯厅 z∈[-23.4,-27.0]）
  {
    const sx0 = -8.2, sx1 = -5.0, scx = (sx0 + sx1) / 2;
    stepsAlongZ('step', scx, 1.6, -17.4, -1, B2, 20, 0.30, 0.30);
    solid('labFloor', sx0, B3 - 0.35, -27.0, sx1, B3, -23.4, true);
    solid('floorStation', sx0, B2 - 0.35, -17.4, sx1, B2, -16.0, true);     // 顶平台（B2 大厅南墙外，需自带楼板）
    // 竖井四壁（x 两侧：西侧在候梯厅段留门洞 → 进研究所；东侧整条）
    wallXof('wallConc', sx0 - 0.15, -27.15, -16.0, B3 - 0.35, B2C, [[-26.0, -23.6]], 0.15);
    wallXof('wallConc', sx1 + 0.15, -27.15, -16.0, B3 - 0.35, B2C, [], 0.15);
    wallZof('wallConc', -27.15, sx0 - 0.3, sx1 + 0.3, B3 - 0.35, B2C, [], 0.15);
    boxGeo('ceil', sx0 - 0.3, B2C, -27.3, sx1 + 0.3, B2C + 0.14, -16.0);
    for (let i = 0; i < 4; i++) strip('eCyan', sx0 + 0.5, B2C + 0.02, -19.5 - i * 1.6, sx1 - 0.5, -18.7 - i * 1.6);
    const sg = m._signPlane('↓ 黑箱研究所 B3', '#5dff8a', 3.0, 0.7, 'BLACKBOX LAB'); sg.position.set(scx, B2 + 2.4, -16.2); sg.rotation.y = 0; g.add(sg);
  }

  /* ── v4.47：B3 泵房 → B4 升降机 通廊（x 64→76.2 · z 10.2..12.8，B3 层）── */
  {
    const cz0 = 9.9, cz1 = 13.1, cyc = SWC;
    solid('sewer', 63.85, B3 - 0.35, cz0, 76.2, B3, cz1, true);
    solid('sewer', 63.85, B3, cz0 - 0.3, 76.4, cyc, cz0, true);
    solid('sewer', 63.85, B3, cz1, 76.4, cyc, cz1 + 0.3, true);
    boxGeo('ceil', 63.85, cyc, cz0 - 0.3, 79.1, cyc + 0.14, cz1 + 0.3);
    strip('eOrange', 65.2, B3 + 0.03, 11.36, 75.8, 11.64);
    strip('eWhite', 66.5, cyc + 0.02, 11.0, 74.5, 11.5);
    const sg = m._signPlane('升降机 · 远古遗迹 B4', '#ff6a1a', 3.0, 0.66, 'ELEVATOR · ANCIENT RELIC'); sg.position.set(72.0, B3 + 1.75, cz0 + 0.34); sg.rotation.y = 0; g.add(sg);
  }

  /* ══════════════════════════════════════════════════════════════════════════
   *  B4（y = -22）：远古遗迹（主厅 + 墓室）
   * ══════════════════════════════════════════════════════════════════════════ */
  const B4 = UG_Y.B4, B4C = UG_C.B4;
  buildRoom({ id: 'b4_hall', x0: 75, x1: 105, z0: 2, z1: 32, y: B4, cy: B4C, floor: 'ruin', wall: 'ruin', gaps: { w: [[14.2, 17.4]] }, ceilHoles: [{ x0: 76.2, x1: 78.8, z0: 10.2, z1: 12.8 }] });   // v4.47：升降机穿顶洞
  buildRoom({ id: 'b4_crypt', x0: 105, x1: 119, z0: 10, z1: 24, y: B4, cy: B4C, floor: 'ruin', wall: 'ruin', gaps: { w: [[15, 19]] } });
  // 泵房 → B4 楼梯（沿 x 下降 6m：顶平台 x∈[64,65.4]，台阶到 x=71.4，候梯厅 x∈[71.4,75.0]）
  {
    const sz0 = 14.2, sz1 = 17.4, scz = (sz0 + sz1) / 2;
    stepsAlongX('step', scz, 1.6, 65.4, 1, B3, 20, 0.30, 0.30);
    solid('ruin', 64.0, B3 - 0.35, sz0, 65.4, B3, sz1, true);                // 顶平台（泵房内）
    solid('ruin', 71.4, B4 - 0.35, sz0, 75.0, B4, sz1, true);                 // 底部候梯厅
    wallZof('wallConc', sz0 - 0.15, 64.0, 75.0, B4 - 0.35, SWC, [], 0.15);
    wallZof('wallConc', sz1 + 0.15, 64.0, 75.0, B4 - 0.35, SWC, [], 0.15);
    boxGeo('ceil', 64.0, SWC, sz0 - 0.3, 75.0, SWC + 0.14, sz1 + 0.3);
    for (let i = 0; i < 4; i++) strip('eOrange', 66.2 + i * 1.7, SWC + 0.02, sz0 + 0.5, 67.0 + i * 1.7, sz1 - 0.5);
    const sg = m._signPlane('远古遗迹 · B4', '#ff6a1a', 3.6, 0.8, 'ANCIENT RELIC · 危险'); sg.position.set(75.4, B4 + 2.6, scz); sg.rotation.y = -Math.PI / 2; g.add(sg);
  }
  // ⑤ v4.42：东竖井 —— 东地下街 B1（y=-4）⇄ 泵房 B3（y=-16）12m 双跑楼梯：把「东地下街入口」真正接到泵房 / B4 遗迹
  //    井道 x∈[52.2,56.2] · z∈[22.0,33.6]；B1 入口：b1_east 南墙门洞 x∈[52.6,55.8] + 短廊 z∈[20,22]
  {
    const X0 = 52.2, X1 = 56.2, Z0 = 22.0, Z1 = 33.6, WT = 0.3, SX = 52.6, SX1 = 55.8;
    // 短廊（B1）：地板 + 侧墙 + 顶
    solid('floorPlaza', X0, B1 - 0.35, 20.0, X1, B1, Z0, true);
    solid('wallConc', X0 - WT, B1, 20.0, X0, B1C, Z0, true);
    solid('wallConc', X1, B1, 20.0, X1 + WT, B1C, Z0, true);
    boxGeo('ceil', X0 - WT, B1C, 19.85, X1 + WT, B1C + 0.14, Z0 + 0.02);
    // 井道外壳墙（B3 → B1 上方 1.05m 护栏高）
    solid('wallConc', X0 - WT, B3, Z0, X0, B1 + 1.05, Z1 + WT, true);
    solid('wallConc', X1, B3, Z0, X1 + WT, B1 + 1.05, Z1 + WT, true);
    solid('wallConc', X0 - WT, B3, Z1, X1 + WT, B1 + 1.05, Z1 + WT, true);
    // 北侧（z=22 平面）：-13.1→-4.35 整墙（压在泵房顶以上）；B1 短廊门洞两侧墙垛
    solid('wallConc', X0, -13.1, Z0 - 0.15, X1, B1 - 0.35, Z0 + 0.15, true);
    solid('wallConc', X0, B1 - 0.35, Z0 - 0.15, SX, B1C, Z0 + 0.15, true);
    solid('wallConc', SX1, B1 - 0.35, Z0 - 0.15, X1, B1C, Z0 + 0.15, true);
    boxGeo('ceil', X0 - WT, B1C, Z0, X1 + WT, B1C + 0.14, Z1 + WT + 0.05);
    // 顶平台（B1, z 22→23.8）→ 梯段 A（西道，向 +z 下到 -10，z 23.8→29.8）→ 中间平台（y=-10, z 29.8→30.6 全宽）→ 梯段 B（东道，向 -z 下到 -16，z 29.8→23.8）→ 底部候梯厅（B3, z 22→23.8，门洞接泵房）
    solid('floorPlaza', X0, B1 - 0.35, Z0, X1, B1, 23.8, true);
    stepsAlongZ('step', 53.22, 0.78, 23.8, 1, B1, 20, 0.30, 0.30);
    solid('floorPlaza', X0, -10.35, 29.8, X1, -10, 30.6, true);
    stepsAlongZ('step', 55.08, 0.78, 29.8, -1, -10, 20, 0.30, 0.30);
    solid('floorPlaza', X0, B3 - 0.35, Z0, X1, B3, 23.8, true);
    // 井道南端实体填充（z 30.6..33.6）：-16→-10 实心块 + -10→B1 上方墙体，消除落坑
    solid('wallConc', X0, B3, 30.6, X1, -10, 31.4, true);
    solid('wallConc', X0, -10, 31.4, X1, B1 + 1.05, Z1 + WT, true);
    // 中央隔墙（两梯段之间，z 23.8..29.8，中间平台处断开）
    solid('wallConc', 54.0, B3, 23.8, 54.3, B1 + 1.05, 29.8, true);
    // 护栏：顶平台南缘（x 54.0..56.2 一侧是梯段 B 井道）、底部候梯厅南缘（x 52.2..54.3 一侧是梯段 B 井道）
    solid('wallTile', 54.0, B1, 23.65, X1, B1 + 1.05, 23.8, true);
    solid('wallTile', X0, B3, 23.8, 54.3, B3 + 1.05, 24.05, true);
    // 灯带 / 指示牌
    strip('eCyan', X0 + 0.25, B1 + 0.03, Z0 + 0.3, X0 + 0.45, 23.6);
    strip('eCyan', X1 - 0.45, B1 + 0.03, Z0 + 0.3, X1 - 0.25, 23.6);
    strip('eCyan', X0 + 0.3, -9.97, 30.0, X1 - 0.3, 30.15);
    strip('eCyan', X0 + 0.3, B3 + 0.03, Z0 + 0.3, 54.0, Z0 + 0.5);
    for (let i = 0; i < 4; i++) strip('eWhite', 55.35, B1 - 0.9 - i * 0.6, 24.2 + i * 1.4, 55.45, 24.35 + i * 1.4);
    const sg1 = m._signPlane('东竖井 · ↓ 泵房 B3', '#ffb648', 3.2, 0.72, 'EAST SHAFT · B1 ⇄ B3'); sg1.position.set(54.2, B1 + 2.3, 19.8); sg1.rotation.y = Math.PI; g.add(sg1);
    const sg2 = m._signPlane('↑ 东竖井 · 东地下街 B1', '#ffb648', 3.2, 0.72, 'EAST SHAFT · B1'); sg2.position.set(54.2, B3 + 2.45, 22.35); sg2.rotation.y = Math.PI; g.add(sg2);
  }
  // 主厅：石柱 ×6 + 祭坛 + 深渊裂缝 + 晶簇 + 石棺（墓室）
  for (const [px, pz] of [[83, 10], [83, 17], [83, 24], [97, 10], [97, 17], [97, 24]]) pillar('ruin', px, pz, 1.7, B4, B4C);
  {
    const AX = 90, AZ = 17;
    solid('ruin', AX - 3.2, B4, AZ - 3.2, AX + 3.2, B4 + 0.4, AZ + 3.2, true);            // 祭坛台基（0.4 可跨上）
    solid('dark', AX - 1.3, B4 + 0.4, AZ - 0.7, AX + 1.3, B4 + 1.5, AZ + 0.7, true);     // 祭坛
    strip('eOrange', AX - 1.0, B4 + 1.52, AZ - 0.3, AX + 1.0, AZ + 0.3);
    for (const [qx, qz] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) { block('ruin', AX + qx, AZ + qz, 0.5, 2.2, 0.5, B4); strip('ePurple', AX + qx - 0.18, B4 + 2.22, AZ + qz - 0.18, AX + qx + 0.18, AZ + qz + 0.18); }
  }
  // 深渊裂缝（发光岩浆面，纯装饰）
  solid('eOrange', 85, B4 - 0.02, 26.5, 95, B4 + 0.04, 30.0, false);
  solid('eRed', 87.5, B4 - 0.02, 27.2, 92.5, B4 + 0.06, 29.3, false);
  // 墓室：4 具石棺
  for (const [nx, nz] of [[109, 13], [115, 13], [109, 21], [115, 21]]) { block('ruin', nx, nz, 2.4, 0.95, 1.15, B4); strip('ePurple', nx - 0.9, B4 + 0.97, nz - 0.3, nx + 0.9, nz + 0.3); }
  // 破陶罐 / 碎石堆
  for (const [ux, uz, s] of [[78, 5, 0.8], [79.4, 5.4, 0.6], [102, 5.2, 0.8], [78.2, 29, 0.7], [102.4, 29.2, 0.9], [100.6, 12.4, 0.6], [86, 4.4, 0.7], [95, 4.6, 0.6]]) block('crate', ux, uz, s, s * 1.15, s, B4);
  { const sg = m._signPlane('远古遗迹 · 祭坛', '#ff6a1a', 5.2, 1.05, 'ANCIENT RELIC · B4'); sg.position.set(90, B4 + 3.2, 22.2); sg.rotation.y = Math.PI; g.add(sg); }

  /* ══════════════════════════════════════════════════════════════════════════
   *  合批网格 → 场景（每种材质 1 个 mesh）+ 点光源 + 晶簇
   * ══════════════════════════════════════════════════════════════════════════ */
  let meshCount = 0;
  for (const [key, b] of ug._buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setIndex(b.idx);
    geo.computeBoundingSphere();
    const cfg = MAT[key];
    let mat;
    if (cfg.basic !== undefined) mat = new THREE.MeshBasicMaterial({ color: cfg.basic });
    else {
      mat = new THREE.MeshStandardMaterial({
        map: cfg.map || null, color: cfg.color !== undefined ? cfg.color : 0xffffff,
        roughness: cfg.rough ?? 0.8, metalness: cfg.metal ?? 0.05,
        emissive: cfg.emiColor !== undefined ? cfg.emiColor : 0xffffff, emissiveMap: cfg.emiColor !== undefined ? null : (cfg.map || null), emissiveIntensity: cfg.emi ?? 0,
        transparent: !!cfg.transparent, opacity: cfg.opacity ?? 1, depthWrite: cfg.depthWrite !== false,
      });
    }
    const mesh = new THREE.Mesh(geo, mat);
    const lit = cfg.basic !== undefined || key === 'glass' || key === 'water';
    mesh.castShadow = !lit; mesh.receiveShadow = !lit;
    mesh.matrixAutoUpdate = false;
    g.add(mesh); meshCount++;
  }
  delete ug._buckets;
  ug.meshCount = meshCount;

  // 点光源（每层少量，控制着色器开销）
  const addLight = (x, y, z, color, intensity = 16, dist = 24) => { const l = new THREE.PointLight(color, intensity, dist, 1.7); l.position.set(x, y, z); g.add(l); return l; };
  ug.lights = [
    addLight(0, B1 + 2.2, 0, 0xbfe9ff, 22, 30), addLight(-26, B1 + 2.0, 0, 0xffd6a0, 14, 22), addLight(26, B1 + 2.0, 0, 0x9fe8ff, 14, 22),
    addLight(53, B1 + 2.0, 13, 0xffc070, 16, 24), addLight(-53, B1 + 2.0, -13, 0xc08bff, 16, 24),
    addLight(0, B2 + 3.4, 0, 0x7fdcff, 24, 34), addLight(0, B2 + 3.2, -60, 0x7fdcff, 16, 26), addLight(0, B2 + 3.2, 60, 0x7fdcff, 16, 26),
    addLight(-60, B2 + 3.2, 0, 0xffcf80, 16, 26), addLight(60, B2 + 3.2, 0, 0xffcf80, 16, 26),
    addLight(-21.5, B3 + 2.6, -6, 0x5dffb0, 20, 26), addLight(-12, B3 + 3.0, -20, 0x8fe0ff, 14, 22), addLight(-31, B3 + 2.6, 0, 0x8fe0ff, 14, 20),
    addLight(50, B3 + 2.2, 0, 0x7dff9a, 12, 22), addLight(58, B3 + 2.0, 16, 0xffb060, 12, 20),
    addLight(54.2, B1 + 2.2, 21.0, 0xffd08a, 12, 18), addLight(54.2, -7.2, 27.8, 0xbfe9ff, 12, 18), addLight(54.2, B3 + 2.3, 24.0, 0xffb060, 12, 18),   // v4.42：东竖井三层照明
    addLight(90, B4 + 3.4, 17, 0xb07bff, 26, 34), addLight(80, B4 + 3.0, 8, 0xffa050, 16, 24), addLight(99, B4 + 3.0, 26, 0xff6a30, 18, 24), addLight(112, B4 + 3.0, 17, 0xc08bff, 14, 22),
  ];
  // 发光晶簇（遗迹 & 研究所装饰；纯视觉）
  const crystalMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  for (const [cx2, cy2, cz2, s, c] of [[77.2, B4 + 1.0, 30.2, 1.2, 0xb86bff], [103.2, B4 + 1.1, 3.2, 1.3, 0x9a6bff], [76.4, B4 + 0.8, 3.4, 0.9, 0x7fe0ff], [103.4, B4 + 0.9, 30.4, 1.0, 0x3ee6ff], [117.5, B4 + 1.0, 11.4, 1.1, 0xb86bff], [117.0, B4 + 0.9, 22.4, 0.9, 0x9a6bff], [88.4, B4 + 0.6, 28.4, 0.7, 0xff8a30], [92.6, B4 + 0.6, 28.2, 0.6, 0xff6a1a]]) {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.55 * s, 0), crystalMat(c));
    cr.position.set(cx2, cy2 + 0.55, cz2); cr.scale.set(1, 1.9, 1); cr.rotation.y = Math.random() * 3; g.add(cr);
  }
  for (let i = 0; i < 5; i++) { const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat(i % 2 ? 0x5dffb0 : 0x3ee6ff)); cr.position.set(-34 + i * 1.2, B4 + 0.4, 0); cr.visible = false; g.add(cr); }

  /* ══════════════════════════════════════════════════════════════════════════
   *  NPC 点位（npcSpots，带 y）· 步行路线（walkPaths，带 y）· 搜刮容器（lootSpots，带 y / region）
   * ══════════════════════════════════════════════════════════════════════════ */
  const addNpc = (x, z, y, yaw, region, roleName, kind = 'stand') => { m.npcSpots.push({ x, z, y, yaw, kind, region, roleName }); ug.npcAdded++; };
  const addLoot = (id, kind, x, z, y, yaw, region, extra = null) => { m.lootSpots.push({ id, kind, x, y, z, yaw, region, ...(extra ? { items: extra } : {}) }); ug.lootAdded++; };
  const addPath = (name, y, region, pts) => { m.walkPaths.push({ name, y, region, pts }); ug.pathsAdded++; };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // —— B1 中央商业街 ——
  for (let i = 0; i < 14; i++) { const sx = i % 2 ? 1 : -1; addNpc(sx * rnd(14, 38), sx * rnd(3.2, 7.0), B1, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 'mall', '路人'); }
  for (let i = 0; i < 6; i++) { addNpc(rnd(-10, 10), (i % 2 ? 1 : -1) * rnd(2.4, 6.5), B1, rnd(0, 6.28), 'mall', '路人'); }
  addNpc(0, 3.6, B1, Math.PI, 'mall', '前台接待');
  addNpc(-21.8, 10.2, B1, Math.PI, 'mall', '路人'); addNpc(17.8, 10.2, B1, Math.PI, 'mall', '路人');
  addNpc(-21.8, -12.2, B1, 0, 'mall', '路人'); addNpc(19.8, -12.2, B1, 0, 'mall', '路人');
  for (const [lx, lz, k2, yaw, nm] of [[-33, 7.2, 'toolbox', 0, 'ug_tool1'], [-24.5, 7.2, 'safe', Math.PI, 'ug_safe1'], [-8, -7.2, 'trash', 0, 'ug_trash1'], [8, 7.2, 'military', Math.PI, 'ug_mil1'],
  [25, -7.2, 'medcab', 0, 'ug_med1'], [33, 7.2, 'safe', Math.PI, 'ug_safe2'], [-36, -7.2, 'filecab', 0, 'ug_file1'], [36, -7.2, 'toolbox', 0, 'ug_tool2'], [0, 6.9, 'vaultsafe', Math.PI, 'ug_vault1'], [-12, 2.6, 'trash', 0, 'ug_trash2'], [20, -3.0, 'drawer', 0, 'ug_draw1']])
    addLoot(nm, k2, lx, lz, B1, yaw, 'mall');
  addPath('B1 商业街 A', B1, 'mall', [[-36, 3.6], [36, 3.6]]);
  addPath('B1 商业街 B', B1, 'mall', [[36, -3.6], [-36, -3.6]]);
  addPath('B1 商业街 C', B1, 'mall', [[-33, 1.6], [33, 1.6]]);
  // —— B1 东地下街 ——
  for (let i = 0; i < 8; i++) addNpc(rnd(43, 62), i % 2 ? rnd(15.6, 17.2) : rnd(8, 12), B1, i % 2 ? Math.PI : 0, 'mall', i < 3 ? '前台接待' : '路人');
  addLoot('east_tool', 'toolbox', 44, 17.0, B1, 0, 'mall'); addLoot('east_safe', 'safe', 60.5, 17.2, B1, Math.PI, 'mall');
  addLoot('east_trash', 'trash', 62.5, 7.4, B1, 0, 'mall'); addLoot('east_med', 'medcab', 42.2, 7.4, B1, 0, 'mall');
  addPath('B1 东街', B1, 'mall', [[43.5, 13.2], [62.5, 13.2]]);
  // —— B1 西地下街 ——
  for (let i = 0; i < 8; i++) addNpc(rnd(-63, -44), i % 2 ? rnd(-18.2, -16.4) : rnd(-11.6, -9.4), B1, i % 2 ? 0 : Math.PI, 'mall', i < 5 ? '地下拳手' : '拾荒者');
  addLoot('west_mil', 'military', -43.2, -8.2, B1, 0, 'mall'); addLoot('west_safe', 'safe', -63.6, -18.0, B1, 0, 'mall');
  addLoot('west_tool', 'toolbox', -63.8, -8.2, B1, 0, 'mall'); addLoot('west_file', 'filecab', -43.0, -18.0, B1, 0, 'mall');
  addLoot('west_vault', 'vaultsafe', -53, -17.2, B1, 0, 'mall');
  addPath('B1 西街', B1, 'mall', [[-62.5, -13.2], [-43.5, -13.2]]);

  // —— B2 中央站 ——
  for (let i = 0; i < 8; i++) { addNpc(i % 2 ? rnd(4.6, 6.4) : rnd(-6.4, -4.6), rnd(-13, 13), B2, i % 2 ? Math.PI / 2 : -Math.PI / 2, 'subway', i < 3 ? '地铁职员' : '路人'); }
  addNpc(-11.6, 13.6, B2, 0, 'subway', '地铁职员'); addNpc(11.6, -13.6, B2, Math.PI, 'subway', '保安');
  addNpc(-4.0, 9.2, B2, Math.PI, 'subway', '地铁职员'); addNpc(4.2, 9.4, B2, Math.PI, 'subway', '路人'); addNpc(0, -12.5, B2, 0, 'subway', '保安');
  addLoot('cen_trash', 'trash', -12.4, -13.4, B2, 0, 'subway'); addLoot('cen_tool', 'toolbox', -12.4, 12.6, B2, 0, 'subway');
  addLoot('cen_safe', 'safe', 12.4, -12.8, B2, 0, 'subway'); addLoot('cen_med', 'medcab', 10.0, 11.4, B2, 0, 'subway');
  addLoot('cen_mil', 'military', -11.6, -1.2, B2, Math.PI / 2, 'subway');
  addPath('B2 中央站 A', B2, 'subway', [[-5.6, -12], [-5.6, 13.5]]); addPath('B2 中央站 B', B2, 'subway', [[5.6, 13.5], [5.6, -12]]);

  // —— B2 中途站（4 座）——
  STATIONS.forEach((st, si) => {
    const c = st.axis === 'z' ? [st.cx, st.cz] : [st.cx, st.cz];
    for (let i = 0; i < 4; i++) {
      if (st.axis === 'z') addNpc(st.cx + (i % 2 ? 4.0 : -4.0), st.cz + rnd(-7, 7), B2, i % 2 ? Math.PI / 2 : -Math.PI / 2, 'subway', i === 0 ? '地铁职员' : '路人');
      else addNpc(st.cx + rnd(-7, 7), st.cz + (i % 2 ? 4.0 : -4.0), B2, i % 2 ? 0 : Math.PI, 'subway', i === 0 ? '地铁职员' : '路人');
    }
    if (st.axis === 'z') {
      addPath(st.name + ' A', B2, 'subway', [[st.cx - 4.2, st.cz - 7.5], [st.cx - 4.2, st.cz + 7.5]]);
      addPath(st.name + ' B', B2, 'subway', [[st.cx + 4.2, st.cz + 7.5], [st.cx + 4.2, st.cz - 7.5]]);
      addNpc(st.cx - 7.6, st.cz + 6.8, B2, Math.PI / 2, 'subway', '保安');
      addLoot(st.key + '_tool', 'toolbox', st.cx - 7.2, st.cz - 4.0, B2, 0, 'subway');
      addLoot(st.key + '_trash', 'trash', st.cx + 7.2, st.cz + 4.2, B2, 0, 'subway');
      addLoot(st.key + (si % 2 ? '_med' : '_mil'), si % 2 ? 'medcab' : 'military', st.cx + 6.0, st.cz - 8.0, B2, 0, 'subway');
      if (si === 0) addLoot(st.key + '_safe', 'safe', st.cx - 8.2, st.cz + 8.6, B2, 0, 'subway');
    } else {
      addPath(st.name + ' A', B2, 'subway', [[st.cx - 7.5, st.cz - 4.2], [st.cx + 7.5, st.cz - 4.2]]);
      addPath(st.name + ' B', B2, 'subway', [[st.cx + 7.5, st.cz + 4.2], [st.cx - 7.5, st.cz + 4.2]]);
      addNpc(st.cx + 6.8, st.cz - 7.6, B2, 0, 'subway', '保安');
      addLoot(st.key + '_tool', 'toolbox', st.cx - 4.0, st.cz - 7.2, B2, 0, 'subway');
      addLoot(st.key + '_trash', 'trash', st.cx + 4.2, st.cz + 7.2, B2, 0, 'subway');
      addLoot(st.key + (si % 2 ? '_med' : '_mil'), si % 2 ? 'medcab' : 'military', st.cx - 8.0, st.cz + 6.0, B2, 0, 'subway');
      if (si === 1) addLoot(st.key + '_safe', 'safe', st.cx + 8.6, st.cz - 8.2, B2, 0, 'subway');
    }
  });
  // —— B2 终点站（4 座）——
  TERMINI.forEach((st, si) => {
    if (st.axis === 'z') {
      addNpc(st.cx - 3.0, st.cz + (st.dir < 0 ? 4 : -4), B2, 0, 'subway', '拾荒者'); addNpc(st.cx + 3.4, st.cz + (st.dir < 0 ? -3.5 : 3.5), B2, Math.PI, 'subway', '路人');
      addLoot(st.key + '_trash', 'trash', st.cx - 7.6, st.cz - 5.6 * st.dir, B2, 0, 'subway');
      if (si === 0) addLoot(st.key + '_safe', 'safe', st.cx + 7.6, st.cz + 6.4, B2, 0, 'subway');
      if (si === 1) addLoot(st.key + '_mil', 'military', st.cx - 7.6, st.cz - 6.4, B2, 0, 'subway');
    } else {
      addNpc(st.cx + (st.dir < 0 ? 4 : -4), st.cz - 3.0, B2, Math.PI / 2, 'subway', '拾荒者'); addNpc(st.cx + (st.dir < 0 ? -3.5 : 3.5), st.cz + 3.4, B2, -Math.PI / 2, 'subway', '路人');
      addLoot(st.key + '_trash', 'trash', st.cx - 5.6 * st.dir, st.cz + 7.6, B2, 0, 'subway');
      if (si === 2) addLoot(st.key + '_safe', 'safe', st.cx + 6.4, st.cz - 7.6, B2, 0, 'subway');
      if (si === 3) addLoot(st.key + '_mil', 'military', st.cx - 6.4, st.cz + 7.6, B2, 0, 'subway');
    }
  });
  // —— 隧道里的拾荒者 / 巡逻路人 + 隧道补给箱 ——
  addNpc(2.6, -30, B2T, Math.PI / 2, 'subway', '拾荒者'); addNpc(-2.6, 30, B2T, -Math.PI / 2, 'subway', '拾荒者');
  addNpc(30, 2.6, B2T, 0, 'subway', '拾荒者'); addNpc(-30, -2.6, B2T, Math.PI, 'subway', '拾荒者');
  addNpc(1.8, -96, B2T, 0, 'subway', '拾荒者'); addNpc(-1.8, 96, B2T, Math.PI, 'subway', '拾荒者');
  addNpc(96, -1.8, B2T, Math.PI / 2, 'subway', '拾荒者'); addNpc(-96, 1.8, B2T, -Math.PI / 2, 'subway', '拾荒者');
  addLoot('tun_tool1', 'toolbox', 2.7, -36, B2T, Math.PI / 2, 'subway'); addLoot('tun_med1', 'medcab', -2.7, 36, B2T, -Math.PI / 2, 'subway');
  addLoot('tun_mil1', 'military', 36, 2.7, B2T, 0, 'subway'); addLoot('tun_trash1', 'trash', -36, -2.7, B2T, Math.PI, 'subway');
  addLoot('tun_tool2', 'toolbox', 2.7, 100, B2T, Math.PI / 2, 'subway'); addLoot('tun_mil2', 'military', -2.7, -100, B2T, Math.PI / 2, 'subway');
  addLoot('tun_safe1', 'safe', 100, 2.7, B2T, Math.PI / 2, 'subway'); addLoot('tun_trash2', 'trash', -100, -2.7, B2T, Math.PI / 2, 'subway');
  addPath('1号线 北段', B2T, 'subway', [[0.8, -49], [0.8, -17]]);
  addPath('1号线 南段', B2T, 'subway', [[0.8, 17], [0.8, 49]]);
  addPath('2号线 西段', B2T, 'subway', [[-49, 0.8], [-15, 0.8]]);
  addPath('2号线 东段', B2T, 'subway', [[15, 0.8], [49, 0.8]]);
  addPath('1号线 北延', B2T, 'subway', [[0.8, -127], [0.8, -71]]);
  addPath('1号线 南延', B2T, 'subway', [[0.8, 71], [0.8, 127]]);
  addPath('2号线 西延', B2T, 'subway', [[-127, 0.8], [-71, 0.8]]);
  addPath('2号线 东延', B2T, 'subway', [[71, 0.8], [127, 0.8]]);

  // —— B3 黑箱研究所 ——
  for (let i = 0; i < 6; i++) addNpc(rnd(-25, -10.5), rnd(-2, 5.5), B3, rnd(0, 6.28), 'lab', '研究员');
  addNpc(-12.2, 2.4, B3, Math.PI / 2, 'lab', '保安'); addNpc(-6.4, -22.6, B3, 0, 'lab', '保安'); addNpc(-16.5, -11.5, B3, Math.PI, 'lab', '保安');
  for (let i = 0; i < 3; i++) addNpc(rnd(-24.5, -16.5), rnd(-24.5, -15.5), B3, rnd(0, 6.28), 'lab', '研究员');
  addNpc(-29.5, -2.0, B3, 0, 'lab', '保安'); addNpc(-33.5, 3.0, B3, Math.PI / 2, 'lab', '保安');
  addNpc(-12.5, -8.2, B3, Math.PI / 2, 'lab', '研究员'); addNpc(-12.5, 6.2, B3, -Math.PI / 2, 'lab', '研究员');
  addPath('研究所 大厅 A', B3, 'lab', [[-25.5, 0.5], [-11.2, 0.5]]);
  addPath('研究所 大厅 B', B3, 'lab', [[-11.4, -12.5], [-11.4, 5.5]]);
  addPath('研究所 办公区', B3, 'lab', [[-25.5, -23.2], [-15.5, -23.2]]);
  addLoot('lab_vault1', 'vaultsafe', -34.4, 4.2, B3, 0, 'lab'); addLoot('lab_vault2', 'vaultsafe', -34.4, -5.6, B3, 0, 'lab');
  addLoot('lab_safe1', 'safe', -29.0, 6.8, B3, 0, 'lab'); addLoot('lab_safe2', 'safe', -8.9, -12.6, B3, -Math.PI / 2, 'lab');
  addLoot('lab_tool1', 'toolbox', -33.4, 0.4, B3, 0, 'lab'); addLoot('lab_tool2', 'toolbox', -8.8, -22.4, B3, -Math.PI / 2, 'lab');
  addLoot('lab_file1', 'filecab', -26.4, 6.6, B3, Math.PI / 2, 'lab'); addLoot('lab_file2', 'filecab', -26.4, -10.4, B3, Math.PI / 2, 'lab');
  addLoot('lab_draw1', 'drawer', -23.5, -21.4, B3, 0, 'lab'); addLoot('lab_draw2', 'drawer', -18.0, -21.4, B3, 0, 'lab');
  addLoot('lab_mil1', 'military', -26.2, -24.8, B3, 0, 'lab'); addLoot('lab_med1', 'medcab', -15.0, 7.0, B3, Math.PI, 'lab');
  addLoot('lab_trash1', 'trash', -10.2, 6.6, B3, Math.PI / 2, 'lab'); addLoot('lab_trash2', 'trash', -9.0, -15.2, B3, -Math.PI / 2, 'lab');

  // —— B3 下水道（环线 4 条 + 主干 2 条步行路线）+ NPC / 补给 ——
  addPath('下水道 环线 1', B3, 'sewer', [[-48, 0], [-48, 30], [50, 30], [50, -30], [-48, -30]]);
  addPath('下水道 环线 2', B3, 'sewer', [[50, 0], [50, 30], [-48, 30], [-48, -30], [50, -30]]);
  addPath('下水道 环线 3', B3, 'sewer', [[-48, -14], [-48, 30], [50, 30], [50, -30], [-48, -30], [-48, -10]]);
  addPath('下水道 主干', B3, 'sewer', [[-6, 0], [47, 0]]);
  addPath('下水道 西连接', B3, 'sewer', [[-45, 0], [-37, 0]]);
  for (const [nx2, nz2, nm2] of [[20, 0.6, '下水道工人'], [-30, 30.6, '下水道工人'], [50.6, 10, '下水道工人'], [-48.6, -12, '拾荒者'], [50.4, 24, '拾荒者'], [-20, -30.6, '拾荒者'], [-48.7, 20, '下水道工人'], [10, -30.7, '下水道工人'], [30, 30.7, '拾荒者']])
    addNpc(nx2, nz2, B3, rnd(0, 6.28), 'sewer', nm2);
  addLoot('sw_tool1', 'toolbox', -44.8, 0.9, B3, 0, 'sewer'); addLoot('sw_tool2', 'toolbox', 50.9, -20, B3, -Math.PI / 2, 'sewer');
  addLoot('sw_safe1', 'safe', 46.8, 30.9, B3, Math.PI, 'sewer'); addLoot('sw_trash1', 'trash', -48.8, 26, B3, Math.PI / 2, 'sewer');
  addLoot('sw_trash2', 'trash', 20, -30.9, B3, 0, 'sewer'); addLoot('sw_med1', 'medcab', -46.0, -27.4, B3, 0, 'sewer');
  addLoot('sw_mil1', 'military', 51.0, 2.0, B3, -Math.PI / 2, 'sewer'); addLoot('sw_file1', 'filecab', -30, 31.0, B3, Math.PI, 'sewer');
  addLoot('sw_pump_tool', 'toolbox', 61.6, 11.2, B3, 0, 'sewer'); addLoot('sw_pump_safe', 'safe', 62.6, 20.6, B3, 0, 'sewer'); addLoot('sw_pump_mil', 'military', 53.2, 20.6, B3, 0, 'sewer');
  addNpc(54.0, 18.0, B3, 0, 'sewer', '下水道工人'); addNpc(58.5, 20.8, B3, Math.PI, 'sewer', '下水道工人'); addNpc(62.6, 12.6, B3, -Math.PI / 2, 'sewer', '下水道工人');

  // —— B4 远古遗迹（主厅 + 墓室）——
  for (let i = 0; i < 10; i++) addNpc(rnd(77.5, 103), rnd(4.4, 30), B4, rnd(0, 6.28), 'relic', '守墓人');
  addNpc(88.2, 15.2, B4 + 0.4, 0, 'relic', '守墓人'); addNpc(91.8, 18.8, B4 + 0.4, Math.PI, 'relic', '守墓人');
  addNpc(78.6, 16.2, B4, Math.PI / 2, 'relic', '守墓人');
  for (const [qx, qz] of [[108, 15.4], [116, 15.4], [108, 22.6], [116, 22.6], [112, 17]]) addNpc(qx, qz, B4, rnd(0, 6.28), 'relic', '守墓人');
  addPath('遗迹 西道', B4, 'relic', [[79, 6], [79, 28]]);
  addPath('遗迹 东道', B4, 'relic', [[101, 28], [101, 6]]);
  addPath('遗迹 南道', B4, 'relic', [[84, 5], [96, 5]]);
  addPath('遗迹 北道', B4, 'relic', [[96, 29], [84, 29]]);
  addLoot('b4_vault1', 'vaultsafe', 88.5, 17.6, B4 + 0.4, 0, 'relic'); addLoot('b4_vault2', 'vaultsafe', 91.5, 17.6, B4 + 0.4, 0, 'relic');
  addLoot('b4_safe1', 'safe', 90, 19.4, B4 + 0.4, 0, 'relic');
  addLoot('b4_mil1', 'military', 78.6, 4.6, B4, 0, 'relic'); addLoot('b4_mil2', 'military', 101.4, 12.2, B4, 0, 'relic');
  addLoot('b4_trash1', 'trash', 103.4, 4.6, B4, 0, 'relic'); addLoot('b4_tool1', 'toolbox', 78.4, 29.4, B4, 0, 'relic');
  addLoot('b4_safe2', 'safe', 103.4, 29.4, B4, 0, 'relic'); addLoot('b4_med1', 'medcab', 79.6, 21.8, B4, 0, 'relic');
  addLoot('b4_crypt_safe', 'safe', 110.6, 13.4, B4, 0, 'relic'); addLoot('b4_crypt_mil', 'military', 110.6, 21.6, B4, 0, 'relic');
  addLoot('b4_crypt_vault', 'vaultsafe', 116.8, 13.4, B4, 0, 'relic'); addLoot('b4_crypt_vault2', 'vaultsafe', 116.8, 21.6, B4, 0, 'relic');

  /* ══════════════════════════════════════════════════════════════════════════
   *  地面 NPC / 容器增补：在「停车带 + 广场 + 空地」随机撒点（自动避开所有碰撞盒、容器、载具、井口）
   * ══════════════════════════════════════════════════════════════════════════ */
  const holesAll = UG_HOLES;
  const freeGround = (x, z, r = 0.5) => {
    if (Math.abs(x) > 84 || Math.abs(z) > 84) return false;
    for (const h of holesAll) if (x > h.x0 - 1.2 && x < h.x1 + 1.2 && z > h.z0 - 1.2 && z < h.z1 + 1.2) return false;
    for (const c of [-60, -30, 0, 30, 60]) { if (Math.abs(x - c) < 4.6) return false; if (Math.abs(z - c) < 4.6) return false; }   // 不长在马路中间
    for (const b of m.colliders) {
      if (b.maxY < 0.35 || b.minY > 1.6) continue;
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
    }
    for (const s of m.npcSpots) if (Math.abs(s.x - x) < 2.0 && Math.abs(s.z - z) < 2.0) return false;
    for (const s of m.lootSpots) if (Math.abs(s.x - x) < 2.0 && Math.abs(s.z - z) < 2.0) return false;
    for (const c of (m.staticCars || [])) if (Math.hypot(c.x - x, c.z - z) < 3.0) return false;
    for (const c of (m.vehicleSpawns || [])) if (Math.hypot(c.x - x, c.z - z) < 3.0) return false;
    for (const l of (m.lots || [])) if (x > l.x0 - 1 && x < l.x1 + 1 && z > l.z0 - 1 && z < l.z1 + 1) return false;
    return true;
  };
  const okOut = (x, z) => { const qx = Math.abs(x), qz = Math.abs(z); return Math.max(qx, qz) > 66; };   // 只撒在外围停车带
  let placedN = 0, guard = 0;
  while (placedN < 46 && guard++ < 4000) {
    const alongX = Math.random() < 0.5, sgn = Math.random() < 0.5 ? 1 : -1, sgn2 = Math.random() < 0.5 ? 1 : -1;
    const off = 68.5 + Math.random() * 10.5, al = 8 + Math.random() * 72;
    const x = alongX ? sgn2 * al : sgn * off, z = alongX ? sgn * off : sgn2 * al;
    if (!okOut(x, z) || !freeGround(x, z, 0.55)) continue;
    const region = Math.abs(x) > 110 || Math.abs(z) > 110 ? 'outer' : 'inner';
    addNpc(x, z, 0, rnd(0, 6.28), region, region === 'inner' ? '路人' : '游客');
    placedN++;
  }
  let placedL = 0; guard = 0;
  while (placedL < 22 && guard++ < 3000) {
    const alongX = Math.random() < 0.5, sgn = Math.random() < 0.5 ? 1 : -1, sgn2 = Math.random() < 0.5 ? 1 : -1;
    const off = 68.5 + Math.random() * 9.5, al = 10 + Math.random() * 68;
    const x = alongX ? sgn2 * al : sgn * off, z = alongX ? sgn * off : sgn2 * al;
    if (!okOut(x, z) || !freeGround(x, z, 0.8)) continue;
    const kinds = ['trash', 'toolbox', 'military', 'medcab', 'safe'];
    addLoot('g_' + placedL, kinds[placedL % kinds.length], x, z, 0, rnd(0, 6.28), 'inner');
    placedL++;
  }

  for (let i = ug.colliders0; i < m.colliders.length; i++) m.colliders[i].ug = true;   // v4.47：地下/入口自带碰撞盒标记，地面洞口清理不误删
  /* ══════════════════════════════════════════════════════════════════════════
   *  v4.47：垂直交通 2.0 —— 电梯系统（6 地面入口 ⇄ B1 · B1⇄B2 · B2⇄B3 · B1⇄B3 · B3⇄B4）
   * ══════════════════════════════════════════════════════════════════════════ */
  ug.elevators = buildElevators(m, g);
  m.elevators = ug.elevators;
  m._signPlane = _origSign;     // 还原，别影响地下以外的地图代码
  ug.stats = { rooms: ug.rooms.length, collidersAdded: m.colliders.length - ug.colliders0, npcAdded: ug.npcAdded, lootAdded: ug.lootAdded, pathsAdded: ug.pathsAdded, drawCalls: ug.meshCount, lights: ug.lights.length };
  return ug;
}