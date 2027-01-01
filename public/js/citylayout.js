// ═══════════════════════════════════════════════════════════════════════════
// v4.40：城市布局 4.0 —— 空地再开发（citylayout.js）
//   · 现状：v4.26 中环新城 6 组团 + v4.39 塔楼之后，全岛 r<335 内仍有 1600+ 个 5m 净空格
//           （clear ≥ 15m 的空白地块 40 余处），夹在原有建筑 / 道路 / 海岸之间长期荒着
//   · 做法：复用 cityplan.js 的 buildClearField（含全部已有碰撞 / 建筑 / 空地 / 路网 / 载具点 / 海岸线）
//           → 选出与已有组团 / 新地块互不冲突（≥52m）的剩余空地，按净空半径自动匹配用地类型：
//             clear ≥ 27m → 社区公园（草坪 + 环形步道 + 中央花坛花境 + 长椅 + 树池 + 路灯 + 入口招牌）
//             clear ≥ 17m → 生态停车场（沥青地台 + 双排车位线 + 随机关联静态车 + 充电桩 + 路灯 + 招牌）
//             clear ≥ 13m → 口袋广场（铺装圆场 + 花坛 + 长椅 + 树 + 路灯 + 垃圾桶）
//   · 全部登记碰撞盒（m.addBox → 物理 / 射线 / 玩家移动 / 防重叠全部有效）与雷达矩形（park / parking / pocket）
//   · 停车场的静态车写入 m.staticCars（vehicles.js init 时与其它静态车一并生成，自带物理碰撞）
//   · 树用 2 个全局 InstancedMesh（树干 + 树冠），所有小件按图元材质合并（每个场地 ≤ 8 个网格）
//   · 由 map.js 在 buildCityPlan 之后调用 buildCityLayout(this) → 返回 api { sites, info() }，存于 map.citylayout
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { buildClearField } from './cityplan.js';

const O = -470, G5 = 5, N = 188;
const fl5 = (x) => Math.round(x / G5) * G5;

/* ───────────── 几何小工具（局部坐标，统一并入合并几何） ───────────── */
function boxG(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
function cylG(rt, rb, h, seg, x, y, z) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return g; }
function sphG(r, x, y, z, seg = 10) { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)); g.translate(x, y, z); return g; }
function icoG(r, x, y, z, detail = 1) { const g = BufferGeometryUtils.mergeVertices(new THREE.IcosahedronGeometry(r, detail)); g.translate(x, y, z); return g; }
function torG(r, tube, x, y, z, seg = 28, tseg = 6) { const g = new THREE.TorusGeometry(r, tube, tseg, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; }
function discG(r, x, y, z, seg = 30) { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; }
function ringG(ri, ro, x, y, z, seg = 32) { const g = new THREE.RingGeometry(ri, ro, seg); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; }
function rotBoxG(w, h, d, ry, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, y, z); return g; }

/* ───────────── 长椅（local：面向 -z，靠背在 +z 侧） ───────────── */
function benchGeos(x, z, yaw, out) {
  const f = (g) => { g.rotateY(yaw); g.translate(x, 0, z); out.push(g); };
  f(boxG(2.2, 0.13, 0.6, 0, 0.50, 0));                 // 坐板
  f(boxG(2.2, 0.52, 0.09, 0, 0.86, 0.32));             // 靠背
  f(boxG(0.12, 0.50, 0.52, -0.98, 0.25, 0));           // 左腿
  f(boxG(0.12, 0.50, 0.52, 0.98, 0.25, 0));            // 右腿
}
/* ───────────── 路灯（local） ───────────── */
function lampGeos(x, z, outPole, outGlow) {
  outPole.push(cylG(0.07, 0.12, 3.7, 8, x, 1.85, z));
  outPole.push(cylG(0.24, 0.28, 0.16, 10, x, 0.08, z));
  outGlow.push(sphG(0.24, x, 3.86, z, 10));
}
/* ───────────── 树池（石框 + 绿篱球；树本身进全局 InstancedMesh） ───────────── */
function treePitGeos(x, z, outStone, outGreen, treePos, wx, wz) {
  outStone.push(boxG(1.5, 0.42, 1.5, x, 0.21, z));
  outGreen.push(boxG(1.2, 0.08, 1.2, x, 0.43, z));
  for (const [dx, dz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) outGreen.push(icoG(0.26, x + dx, 0.56, z + dz, 0));
  treePos.push([wx + x, wz + z]);
}
/* ───────────── 花坛花境（石圈 + 绿篱 + 三色花簇） ───────────── */
function flowerBedGeos(x, z, r, outStone, outGreen, outFlowers, outCollider, m) {
  outStone.push(cylG(r, r + 0.12, 0.56, 20, x, 0.28, z));
  outGreen.push(cylG(r - 0.24, r - 0.24, 0.12, 18, x, 0.58, z));
  const n = Math.max(5, Math.round(r * 5));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, rr = (r - 0.7) * (0.25 + 0.65 * ((i * 0.37) % 1));
    const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
    const arr = outFlowers[i % outFlowers.length];
    arr.push(icoG(0.16 + (i % 3) * 0.03, px, 0.74 + (i % 2) * 0.06, pz, 0));
    outGreen.push(icoG(0.2, px + 0.12, 0.66, pz + 0.1, 0));
  }
  if (outCollider) outCollider.push({ x, z, hw: r + 0.15, h: 0.95 });
}

/* ═══════════════════════════════════════════════════════════════════════════
 *  buildCityLayout(m)
 * ═══════════════════════════════════════════════════════════════════════════ */
export function buildCityLayout(m) {
  const stats = { sites: 0, parks: 0, parking: 0, pocket: 0, cars: 0, trees: 0, benches: 0, lamps: 0, cols: 0, meshes: 0 };
  let field;
  try { field = buildClearField(m); } catch (e) { return { sites: [], stats, info: () => ({ ...stats, list: [] }) }; }
  const { dist } = field;
  const clearCell = (ix, j) => (ix < 0 || j < 0 || ix >= N || j >= N) ? 0 : dist[ix * N + j] * G5;

  /* ── ① 候选空地：r∈[70,336] · clear≥13m ── */
  const cands = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = O + i * G5, z = O + j * G5, r = Math.hypot(x, z);
    if (r < 70 || r > 336) continue;
    const c = dist[i * N + j] * G5; if (c < 13) continue;
    cands.push({ x: fl5(x), z: fl5(z), c, score: c * 1.0 - 0.02 * Math.abs(r - 195) + ((i * 7 + j * 13) % 5) * 0.35 });
  }
  cands.sort((a, b) => b.score - a.score);

  /* ── ② 选址：与已有中环组团 / 已选场地保持 ≥52m；按净空匹配用地类型 ── */
  const taken = [];
  for (const s of ((m.cityplan && m.cityplan.sites) || [])) taken.push({ x: s.x, z: s.z });
  for (const cl of ((m.cityplan && m.cityplan.clusters) || [])) taken.push({ x: cl.x, z: cl.z });
  const sites = [];
  const MAX_SITES = 12, QUOTA = { park: 4, parking: 5 };     // 三类用地均衡：4 社区公园 + 5 生态停车场 + 其余口袋广场
  let nPark = 0, nLot = 0;
  for (const s of cands) {
    if (sites.length >= MAX_SITES) break;
    let ok = true;
    for (const p of taken) if (Math.hypot(p.x - s.x, p.z - s.z) < 52) { ok = false; break; }
    if (!ok) continue;
    let kind;
    if (s.c >= 27) kind = nPark < QUOTA.park ? 'park' : (nLot < QUOTA.parking ? 'parking' : 'pocket');
    else if (s.c >= 17) kind = nLot < QUOTA.parking ? 'parking' : 'pocket';
    else kind = 'pocket';
    if (kind === 'park') nPark++; else if (kind === 'parking') nLot++;
    sites.push({ x: s.x, z: s.z, c: s.c, kind });
    taken.push({ x: s.x, z: s.z });
  }
  if (!sites.length) return { sites: [], stats, info: () => ({ ...stats, list: [] }) };

  /* ── 共享材质（实例各一份） ── */
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.92, metalness: o.metal ?? 0.03, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0 });
  const MAT = {
    grass: std(0x3c7843, { rough: 1 }), grassDk: std(0x2a5a33, { rough: 1 }),
    paving: std(0x8b9199, { rough: 0.95 }), pavingDk: std(0x6c727a, { rough: 0.95 }),
    curb: std(0x9aa1aa, { rough: 0.88 }),
    stone: std(0x6e747d, { rough: 0.85 }),
    wood: std(0x7d5a38, { rough: 0.8 }),
    metal: std(0x8e98a4, { rough: 0.42, metal: 0.72 }),
    asphalt: std(0x2b2f36, { rough: 0.98 }),
    line: new THREE.MeshBasicMaterial({ color: 0xd8dde4 }),
    trash: std(0x30363e, { rough: 0.7, metal: 0.4 }),
    green: std(0x3e6f41, { rough: 0.98 }),
    flowers: [std(0xff5d7c, { rough: 0.75, ei: 0xff2a55, ei: 0.08 }), std(0xffd44d, { rough: 0.75, ei: 0xffb400, ei: 0.08 }), std(0xb389ff, { rough: 0.75, ei: 0x8a55ff, ei: 0.08 })],
    glow: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
    neonC: std(0x0a0e14, { emissive: 0x3ee6ff, ei: 1.6, rough: 0.4, metal: 0.2 }),
    neonG: std(0x0a140c, { emissive: 0x4dff8a, ei: 1.5, rough: 0.4, metal: 0.2 }),
    trunk: std(0x5a4632, { rough: 0.92 }), leaf: std(0x2f6b42, { rough: 0.88, emissive: 0x0a1f12, ei: 0.35 }),
    charge: std(0x1b2026, { rough: 0.5, metal: 0.5 }),
  };
  const merge = (arr) => { if (!arr || !arr.length) return null; const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose(); return g; };
  const addMesh = (grp, geos, mat, cast = false, recv = true) => { const g = merge(geos); if (!g) return null; const me = new THREE.Mesh(g, mat); me.castShadow = cast; me.receiveShadow = recv; grp.add(me); stats.meshes++; return me; };
  const col = (grp, x, z, hw, h, hz = hw, mat = 'concrete') => { m.addBox(grp.x + x - hw, 0, grp.z + z - hz, grp.x + x + hw, h, grp.z + z + hz, mat); stats.cols++; };

  const treePos = [];
  const CAR_KINDS = ['suv', 'taxi', 'van', 'pickup', 'sports', 'pickup', 'suv'];
  const CAR_COLORS = [0xd8dbe2, 0x7fd6c2, 0x5a2b2b, 0x6b6f75, 0x2a9d8f, 0x9b5de5, 0xd97706, 0x3a6ea5, 0xc9c2b6, 0x2d3436];

  sites.forEach((site, si) => {
    const g = new THREE.Group(); g.name = 'layout_' + site.kind + '_' + si; g.position.set(site.x, 0, site.z);
    const S = { x: site.x, z: site.z };   // 世界坐标（碰撞盒 / 树 / 车）

    /* ═══════════ A. 社区公园 ═══════════ */
    if (site.kind === 'park') {
      const R = Math.min(site.c - 2.2, 11.5);
      const G_GRASS = [discG(R - 1.1, 0, 0.055, 0, 36)];
      const G_PAVE = [ringG(R - 2.9, R - 1.1, 0, 0.066, 0, 40)];
      for (let k = 0; k < 4; k++) {   // 4 条径向步道（中心花坛 → 环形步道）
        const a = k * Math.PI / 2 + 0.35;
        const len = (R - 2.9) - 2.3; if (len > 0.8) G_PAVE.push(rotBoxG(1.0, 0.02, len, a, Math.cos(a) * (2.3 + len / 2), 0.07, Math.sin(a) * (2.3 + len / 2)));
      }
      const G_CURB = [torG(R - 0.28, 0.16, 0, 0.10, 0, 46), torG(R - 2.95, 0.09, 0, 0.085, 0, 40)];
      const G_STONE = [], G_GREEN = [], G_WOOD = [], G_POLE = [], G_GLOW = [], G_TRASH = [], COLS = [];
      const F = [[], [], []];
      flowerBedGeos(0, 0, 2.25, G_STONE, G_GREEN, F, COLS, m);
      // 4 张长椅 + 4 根路灯 + 6 个树池 + 2 个垃圾桶
      const rb = R - 3.9;
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        const bx = Math.cos(a) * rb, bz = Math.sin(a) * rb, yaw = Math.PI / 2 - a;
        benchGeos(bx, bz, yaw, G_WOOD); stats.benches++;
        COLS.push({ x: bx, z: bz, hw: (k % 2 === 0) ? 0.42 : 1.22, hz: (k % 2 === 0) ? 1.22 : 0.42, h: 1.05 });
        const la = a + Math.PI / 4, lx = Math.cos(la) * (R - 0.9), lz = Math.sin(la) * (R - 0.9);
        lampGeos(lx, lz, G_POLE, G_GLOW); stats.lamps++;
        COLS.push({ x: lx, z: lz, hw: 0.24, h: 3.8 });
      }
      const nTree = R > 10 ? 6 : 4;
      for (let k = 0; k < nTree; k++) {
        const a = k * Math.PI * 2 / nTree + 0.25 + si * 0.3, tr = R - 4.6;
        treePitGeos(Math.cos(a) * tr, Math.sin(a) * tr, G_STONE, G_GREEN, treePos, S.x, S.z); stats.trees++;
        COLS.push({ x: Math.cos(a) * tr, z: Math.sin(a) * tr, hw: 0.8, h: 0.6 });
      }
      for (const sgn of [-1, 1]) { G_TRASH.push(cylG(0.28, 0.24, 0.86, 10, sgn * (R - 1.9), 0.43, -1.9)); COLS.push({ x: sgn * (R - 1.9), z: -1.9, hw: 0.3, h: 0.9 }); }
      addMesh(g, G_GRASS, MAT.grass, false, true);
      addMesh(g, G_PAVE, MAT.paving, false, true);
      addMesh(g, G_CURB, MAT.curb, false, true);
      addMesh(g, G_STONE, MAT.stone, true, true);
      addMesh(g, G_GREEN, MAT.green, true, false);
      addMesh(g, G_WOOD, MAT.wood, true, true);
      addMesh(g, G_POLE, MAT.metal, true, false);
      addMesh(g, G_GLOW, MAT.glow, false, false);
      addMesh(g, G_TRASH, MAT.trash, true, false);
      addMesh(g, F[0], MAT.flowers[0], false, false); addMesh(g, F[1], MAT.flowers[1], false, false); addMesh(g, F[2], MAT.flowers[2], false, false);
      for (const c of COLS) col(S, c.x, c.z, c.hw, c.h, c.hz ?? c.hw, 'concrete');
      // 入口招牌（朝 +z 的南侧）
      const sg = m._signPlane('社区公园', '#5dff8a', 3.4, 0.72, 'COMMUNITY PARK · OPEN 24H');
      sg.position.set(0, 2.35, R + 0.22); g.add(sg);
      const G_POST = [cylG(0.07, 0.07, 2.3, 6, -1.45, 1.15, R + 0.18), cylG(0.07, 0.07, 2.3, 6, 1.45, 1.15, R + 0.18)];
      addMesh(g, G_POST, MAT.metal, true, false);
      COLS.push({ x: -1.45, z: R + 0.18, hw: 0.2, h: 2.3 }); COLS.push({ x: 1.45, z: R + 0.18, hw: 0.2, h: 2.3 });
      for (const c of COLS.slice(-2)) col(S, c.x, c.z, c.hw, c.h, c.hz ?? c.hw, 'metal');
      m.radarRects.push({ x0: S.x - R, z0: S.z - R, x1: S.x + R, z1: S.z + R, type: 'park', accent: 'rgba(80,190,120,0.5)' });
      stats.parks++; site.r = R;
    }

    /* ═══════════ B. 生态停车场 ═══════════ */
    else if (site.kind === 'parking') {
      const hw = Math.min(9.5, Math.max(6.5, site.c * 0.48)), hd = 7.0;
      // 沥青地台
      const pad = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.08, hd * 2), MAT.asphalt);
      pad.position.y = 0.04; pad.receiveShadow = true; g.add(pad); stats.meshes++;
      const G_LINE = [], G_POLE = [], G_GLOW = [], G_CHARGE = [], G_NEON = [], COLS = [];
      // 两排垂直车位：每格 2.75m 宽；北排中心 z=-4.35，南排 z=+4.35（中间 4.2m 通道）
      const bayW = 2.75, bayD = 4.5, n = Math.floor((hw * 2 - 1.0) / bayW);
      const x0 = -n * bayW / 2;
      for (const [zr, yaw] of [[-4.35, Math.PI], [4.35, 0]]) {
        for (let k = 0; k <= n; k++) G_LINE.push(boxG(0.12, 0.016, bayD, x0 + k * bayW, 0.088, zr));
        G_LINE.push(boxG(n * bayW + 0.12, 0.016, 0.1, 0, 0.088, zr - (zr < 0 ? 1 : -1) * (bayD / 2)));
        // 停 2~4 辆车（确定性随机）
        let parked = 0, want = Math.max(1, Math.min(n - 1, Math.round(n * 0.42)));
        const idx = [];
        for (let k = 0; k < n; k++) idx.push(k);
        for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(m.rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        for (const k of idx) {
          if (parked >= want) break;
          const kind = CAR_KINDS[Math.floor(m.rnd() * CAR_KINDS.length)];
          const spec = kind === 'sports' ? 2.05 : kind === 'taxi' ? 2.10 : kind === 'van' ? 2.40 : kind === 'pickup' ? 2.35 : 2.20;
          const cx = x0 + (k + 0.5) * bayW, cz = zr + (zr < 0 ? -0.12 : 0.12);
          const color = CAR_COLORS[Math.floor(m.rnd() * CAR_COLORS.length)];
          m.staticCars.push({ kind, x: S.x + cx, z: S.z + cz, yaw, color });
          parked++; stats.cars++;
        }
      }
      // 通道两端：2 根路灯 + 2 台充电桩
      for (const sgn of [-1, 1]) {
        lampGeos(sgn * (hw - 0.45), 0, G_POLE, G_GLOW); stats.lamps++;
        COLS.push({ x: sgn * (hw - 0.45), z: 0, hw: 0.24, h: 3.8 });
        const px = sgn * (hw - 1.4), pz = sgn * 2.5;
        G_CHARGE.push(boxG(0.42, 1.35, 0.34, px, 0.68, pz));
        G_NEON.push(boxG(0.34, 0.12, 0.38, px, 1.32, pz));
        COLS.push({ x: px, z: pz, hw: 0.3, h: 1.45 });
      }
      addMesh(g, G_LINE, MAT.line, false, false);
      addMesh(g, G_POLE, MAT.metal, true, false);
      addMesh(g, G_GLOW, MAT.glow, false, false);
      addMesh(g, G_CHARGE, MAT.charge, true, true);
      addMesh(g, G_NEON, MAT.neonC, false, false);
      for (const c of COLS) col(S, c.x, c.z, c.hw, c.h, c.hw, 'metal');
      // 入口招牌
      const sg = m._signPlane('生态停车场', '#7fd6ff', 3.6, 0.78, 'ECO PARKING · EV CHARGE');
      sg.position.set(0, 2.45, hd + 0.32); g.add(sg);
      const G_POST = [cylG(0.07, 0.07, 2.4, 6, -1.55, 1.2, hd + 0.28), cylG(0.07, 0.07, 2.4, 6, 1.55, 1.2, hd + 0.28)];
      addMesh(g, G_POST, MAT.metal, true, false);
      col(S, -1.55, hd + 0.28, 0.2, 2.4, 0.2, 'metal'); col(S, 1.55, hd + 0.28, 0.2, 2.4, 0.2, 'metal');
      m.radarRects.push({ x0: S.x - hw, z0: S.z - hd, x1: S.x + hw, z1: S.z + hd, type: 'parking', accent: 'rgba(150,165,185,0.5)' });
      stats.parking++; site.r = hd;
    }

    /* ═══════════ C. 口袋广场 ═══════════ */
    else {
      const R = Math.min(site.c - 1.9, 7.4);
      const G_PAVE = [discG(R, 0, 0.06, 0, 28), ringG(R - 1.5, R - 0.75, 0, 0.07, 0, 28)];
      const G_CURB = [torG(R - 0.18, 0.13, 0, 0.075, 0, 34)];
      const G_STONE = [], G_GREEN = [], G_WOOD = [], G_POLE = [], G_GLOW = [], G_TRASH = [], COLS = [];
      const F = [[], [], []];
      flowerBedGeos(0, 0, 1.55, G_STONE, G_GREEN, F, COLS, m);
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI - 0.5, bx = Math.cos(a) * (R - 2.2), bz = Math.sin(a) * (R - 2.2);
        benchGeos(bx, bz, Math.PI / 2 - a, G_WOOD); stats.benches++;
        COLS.push({ x: bx, z: bz, hw: 1.15, h: 1.05 });
      }
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI + Math.PI / 2;
        const lx = Math.cos(a) * (R - 0.65), lz = Math.sin(a) * (R - 0.65);
        lampGeos(lx, lz, G_POLE, G_GLOW); stats.lamps++;
        COLS.push({ x: lx, z: lz, hw: 0.24, h: 3.8 });
        const ta = a + 0.9, tr = R - 2.6;
        treePitGeos(Math.cos(ta) * tr, Math.sin(ta) * tr, G_STONE, G_GREEN, treePos, S.x, S.z); stats.trees++;
        COLS.push({ x: Math.cos(ta) * tr, z: Math.sin(ta) * tr, hw: 0.8, h: 0.6 });
      }
      G_TRASH.push(cylG(0.26, 0.22, 0.8, 10, R * 0.62, 0.4, R * 0.62));
      COLS.push({ x: R * 0.62, z: R * 0.62, hw: 0.28, h: 0.85 });
      addMesh(g, G_PAVE, MAT.paving, false, true);
      addMesh(g, G_CURB, MAT.curb, false, true);
      addMesh(g, G_STONE, MAT.stone, true, true);
      addMesh(g, G_GREEN, MAT.green, true, false);
      addMesh(g, G_WOOD, MAT.wood, true, true);
      addMesh(g, G_POLE, MAT.metal, true, false);
      addMesh(g, G_GLOW, MAT.glow, false, false);
      addMesh(g, G_TRASH, MAT.trash, true, false);
      addMesh(g, F[0], MAT.flowers[0], false, false); addMesh(g, F[1], MAT.flowers[1], false, false); addMesh(g, F[2], MAT.flowers[2], false, false);
      for (const c of COLS) col(S, c.x, c.z, c.hw, c.h, c.hw, 'concrete');
      m.radarRects.push({ x0: S.x - R, z0: S.z - R, x1: S.x + R, z1: S.z + R, type: 'pocket', accent: 'rgba(255,194,61,0.45)' });
      stats.pocket++; site.r = R;
    }
    m.group.add(g);
    stats.sites++;
  });

  /* ── ③ 全局树（2 个 InstancedMesh：树干 + 树冠） ── */
  if (treePos.length) {
    const trunkG = new THREE.CylinderGeometry(0.17, 0.27, 2.7, 7); trunkG.translate(0, 1.35, 0);
    const leafG = new THREE.IcosahedronGeometry(1.6, 1); leafG.scale(1, 1.15, 1); leafG.translate(0, 3.55, 0);
    const tIM = new THREE.InstancedMesh(trunkG, MAT.trunk, treePos.length);
    const lIM = new THREE.InstancedMesh(leafG, MAT.leaf, treePos.length);
    const mat4 = new THREE.Matrix4();
    treePos.forEach(([x, z], i) => { mat4.makeTranslation(x, 0.36, z); tIM.setMatrixAt(i, mat4); lIM.setMatrixAt(i, mat4); });
    tIM.instanceMatrix.needsUpdate = true; lIM.instanceMatrix.needsUpdate = true;
    tIM.frustumCulled = false; lIM.frustumCulled = false;
    m.group.add(tIM); m.group.add(lIM);
    stats.trees = treePos.length;
  }

  const api = {
    sites: sites.map((s) => ({ kind: s.kind, x: s.x, z: s.z, c: s.c, r: s.r })),
    stats,
    info: () => ({
      ...stats,
      list: sites.map((s) => ({ kind: s.kind, x: Math.round(s.x), z: Math.round(s.z), c: Math.round(s.c), r: s.r ? +s.r.toFixed(1) : 0 })),
    }),
  };
  return api;
}
