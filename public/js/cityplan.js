// ═══════════════════════════════════════════════════════════════════════════
// v4.26：城市布局 3.0 —— 中环新城组团（cityplan.js）
//   · 现状：市中心核心区（±60m）与外围环带（r≈300m+）之间有一圈「空心环带」，西南 / 东北 / 东南等扇区大片空地
//   · 做法：全岛净空场（5m 栅格：地面碰撞盒 + 建筑矩形 + 空地 + 道路 9m 缓冲 + NPC 点 + 载具点 + 异形建筑 + 海岸线）
//           → 距离变换 → 环带 r∈[105,300] 内 clear ≥ 26m 的空白地块选出 6 个「组团中心」（彼此 ≥135m）
//           → 每个组团 = 1 座口袋广场（喷泉 / 霓虹环 / 长椅 / 树池 / 灯柱）+ 周围 2~4 栋新式楼宇（4 种造型）
//   · 楼宇造型：A 双子板楼（空中连廊）· B 退台公寓（三级收分）· C 转角 L 形楼 · D 裙楼 + 塔楼 + 屋顶设备
//   · 性能：同组团楼体按材质合并几何（每组团 1 立面 + 1 收边 + 1 玻璃 + 1 霓虹网格 + 招牌 ×N），
//           广场合并为 石材 / 青霓虹 / 粉霓虹 / 水面 / 发光 / 木 6 个网格；树用 2 个全局 InstancedMesh
//   · 全部新楼登记碰撞盒（m.addBox → physics / 射线 / 玩家移动全部有效）与雷达矩形（m.radarRects type:'bld'）
//   · 由 map.js 在 buildBridge 之后调用 buildCityPlan(this) → 返回 api { clusters, sites, info() }，存于 map.cityplan
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { roofSurfaceMat, roofDeckGeo } from './roofs.js';   // v4.29：屋面材质 / 屋面几何（真实屋面贴图，杜绝把窗户贴图铺到屋顶）

const G5 = 5, O = -470, N = 188;
/* v4.29：中环新城各楼型的屋面材质（全部来自 roofs.js 的真实屋面贴图，不再用立面窗户贴图） */
const ROOF_KINDS = {
  0: ['membrane', 'tech', 'gravel', 'asphalt'],     // 双子板楼：白色卷材 / 科技甲板 / 砾石 / 沥青
  1: ['paver', 'green', 'deck', 'checker'],          // 退台公寓：地砖 / 屋顶绿化 / 木平台 / 棋盘地砖
  2: ['gravel', 'slate', 'membrane', 'checker'],     // L 形楼
  3: ['tech', 'membrane', 'asphalt', 'gravel'],      // 裙楼 + 塔楼（裙楼露台固定地砖 paver）
};

/* ═══════════════ 净空场（与 shapes.js 同思路：额外把建筑内部 / 载具点 / NPC 点也算占用）═══════════════ */
export function buildClearField(m) {
  const blk = new Uint8Array(N * N);
  const rect = (x0, z0, x1, z1, pad = 0) => {
    x0 = Math.min(x0, x1) - pad; x1 = Math.max(x0, x1) + pad; z0 = Math.min(z0, z1) - pad; z1 = Math.max(z0, z1) + pad;
    const i0 = Math.max(0, Math.floor((x0 - O) / G5)), i1 = Math.min(N - 1, Math.floor((x1 - O) / G5));
    const j0 = Math.max(0, Math.floor((z0 - O) / G5)), j1 = Math.min(N - 1, Math.floor((z1 - O) / G5));
    for (let i = i0; i <= i1; i++) { const b = i * N; for (let j = j0; j <= j1; j++) blk[b + j] = 1; }
  };
  const disc = (x, z, r) => {
    const i0 = Math.max(0, Math.floor((x - r - O) / G5)), i1 = Math.min(N - 1, Math.floor((x + r - O) / G5));
    const j0 = Math.max(0, Math.floor((z - r - O) / G5)), j1 = Math.min(N - 1, Math.floor((z + r - O) / G5));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const dx = O + i * G5 - x, dz = O + j * G5 - z; if (dx * dx + dz * dz <= r * r) blk[i * N + j] = 1;
    }
  };
  // ① 地面碰撞盒（忽略地下 / 高处 / 屋顶）
  for (const c of m.colliders) { if (c.maxY < 1 || c.minY > 3.0) continue; rect(c.minX, c.minZ, c.maxX, c.maxZ); }
  // ② 可进入建筑整块（含室内，避免「空心墙」被误判为空地）
  for (const b of (m.buildings || [])) rect(b.x0, b.z0, b.x1, b.z1, 1.0);
  // ③ 空地 / 工地
  for (const l of (m.lots || [])) rect(l.x0, l.z0, l.x1, l.z1, 3);
  // ④ 道路网（边 9m / 路口 11m）
  if (m.roadNet && m.roadNet.nodes && m.roadNet.adj) {
    const nd = m.roadNet.nodes;
    for (let a = 0; a < nd.length; a++) for (const b of (m.roadNet.adj[a] || [])) {
      if (b < a) continue; const p = nd[a], q = nd[b]; if (!p || !q) continue;
      const len = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(len / 4));
      for (let k = 0; k <= n; k++) disc(p.x + (q.x - p.x) * k / n, p.z + (q.z - p.z) * k / n, 9.0);
    }
    for (const p of nd) disc(p.x, p.z, 11);
  }
  // ⑤ NPC 点 / 载具点
  for (const s of (m.npcSpots || [])) disc(s.x, s.z, 2);
  for (const v of (m.vehicleSpawns || [])) disc(v.x, v.z, 5);
  for (const v of (m.staticCars || [])) disc(v.x, v.z, 5);
  // ⑥ 异形建筑（明珠塔等）占位
  if (m.shapes && m.shapes.sites) for (const s of m.shapes.sites) disc(s.x, s.z, 19);
  // ⑦ 海岸线（离岸 16m 以内不可建）
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (blk[i * N + j]) continue;
    if (m.islandSDF(O + i * G5, O + j * G5) > -16) blk[i * N + j] = 1;
  }
  // 多源 BFS 距离变换（值 = 格数，米 = 格数 × 5）
  const dist = new Int32Array(N * N).fill(9999), q = new Int32Array(N * N); let h = 0, t = 0;
  for (let k = 0; k < N * N; k++) if (blk[k]) { dist[k] = 0; q[t++] = k; }
  while (h < t) {
    const k = q[h++], i = (k / N) | 0, j = k - i * N, d = dist[k] + 1;
    if (i > 0 && dist[k - N] > d) { dist[k - N] = d; q[t++] = k - N; }
    if (i < N - 1 && dist[k + N] > d) { dist[k + N] = d; q[t++] = k + N; }
    if (j > 0 && dist[k - 1] > d) { dist[k - 1] = d; q[t++] = k - 1; }
    if (j < N - 1 && dist[k + 1] > d) { dist[k + 1] = d; q[t++] = k + 1; }
  }
  return { dist };
}

/* ═══════════════ 几何小工具 ═══════════════ */
const fl5 = (x) => Math.round(x / G5) * G5;       // 吸附到 5m 网格，保持街区秩序感

function boxGeo(w, h, d, x, y, z, uv = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uv) {                                      // 立面 UV 按真实尺寸缩放（1 重复 = 8m 宽 × 12m 高）
    const n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const uu = u.getX(i), vv = u.getY(i);
      if (ny > 0.5) u.setXY(i, uu * (w / 8), vv * (d / 8));
      else if (nx > 0.5) u.setXY(i, uu * (d / 8), vv * (h / 12));
      else u.setXY(i, uu * (w / 8), vv * (h / 12));
    }
  }
  g.translate(x, y, z);
  return g;
}
function cylGeo(rt, rb, h, seg, x, y, z) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return g; }
function torusY(r, tube, y, x, z, seg = 32, tubeSeg = 6) { const g = new THREE.TorusGeometry(r, tube, tubeSeg, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; }

/* ═══════════════ v4.29：立面盒与屋面彻底分离 ═══════════════
 *   旧版：立面盒（贴窗户贴图）直接当楼体，BoxGeometry 的 +Y 顶面也带窗户 → 从上方看整片屋顶都是窗户
 *   新版：facadeBox() 生成楼体时剔除 +Y 顶面三角；另生成一块真实屋面（roofs.js 的屋面材质：沥青 / 地砖 / 砾石 / 卷材 / 科技甲板 / 棋盘地砖 …）
 *        屋顶再用 parapet / hvacBox / roofTank / ventStack / skylight / solarRow / planter / mastAnt 做立体化细部 */
function facadeBox(w, h, d, x, y, z, out, roofKind = 'asphalt') {
  const g = new THREE.BoxGeometry(w, h, d);
  const n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) {            // 立面 UV：1 重复 = 8m 宽 × 12m 高
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) continue;
    const uu = u.getX(i), vv = u.getY(i);
    if (nx > 0.5) u.setXY(i, uu * (d / 8), vv * (h / 12));
    else u.setXY(i, uu * (w / 8), vv * (h / 12));
  }
  const idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) { if (n.getY(idx[t]) > 0.5) continue; keep.push(idx[t], idx[t + 1], idx[t + 2]); }
  g.setIndex(keep); g.clearGroups();
  g.translate(x, y, z);
  // 真实屋面（同一套屋面贴图 · 平面 UV 按米）
  const top = y + h / 2;
  const rf = roofDeckGeo(w, d, roofKind); rf.translate(x, top, z);
  out.roof.push({ g: rf, kind: roofKind, w, d, x, z, top });
  return g;
}

/* ── 屋顶立体细部（建筑局部坐标；y 均从屋面顶 top 起算）── */
function parapet(out, x, z, w, d, top, ph = 0.9, neon = true) {
  // 四面女儿墙（0.24 厚）+ 压顶石 + 屋顶霓虹轮廓线
  const t = 0.24, t2 = t / 2, yy = top + ph / 2;
  out.parapet.push(boxGeo(w, ph, t, x, yy, z - d / 2 + t2));
  out.parapet.push(boxGeo(w, ph, t, x, yy, z + d / 2 - t2));
  out.parapet.push(boxGeo(t, ph, d - t * 2, x - w / 2 + t2, yy, z));
  out.parapet.push(boxGeo(t, ph, d - t * 2, x + w / 2 - t2, yy, z));
  const c = 0.32, ch = 0.08, cy = top + ph + ch / 2;
  out.trim.push(boxGeo(w + 0.12, ch, c, x, cy, z - d / 2 + c / 2));
  out.trim.push(boxGeo(w + 0.12, ch, c, x, cy, z + d / 2 - c / 2));
  out.trim.push(boxGeo(c, ch, d + 0.12 - c * 2, x - w / 2 + c / 2, cy, z));
  out.trim.push(boxGeo(c, ch, d + 0.12 - c * 2, x + w / 2 - c / 2, cy, z));
  if (neon) {
    const ny = top + ph - 0.14, nw = 0.07, nd = 0.05;
    out.neon.push(boxGeo(w - 0.6, nw, nd, x, ny, z + d / 2 + 0.012));
    out.neon.push(boxGeo(w - 0.6, nw, nd, x, ny, z - d / 2 - 0.012));
    out.neon.push(boxGeo(nd, nw, d - 0.6, x + w / 2 + 0.012, ny, z));
    out.neon.push(boxGeo(nd, nw, d - 0.6, x - w / 2 - 0.012, ny, z));
  }
}
function hvacBox(out, x, y, z, rot = 0, s = 1) {         // 屋顶空调机组：机身 + 双风扇 + 底座
  const w = 1.9 * s, h = 0.85 * s, d = 1.25 * s;
  const parts = [
    [out.ac, boxGeo(w, h, d, 0, h / 2, 0)],
    [out.steel, boxGeo(w + 0.1, 0.07, d + 0.1, 0, 0.035, 0)],
    [out.steel, cylGeo(0.48 * s, 0.48 * s, 0.1, 12, -w * 0.2, h + 0.05, 0)],
    [out.steel, cylGeo(0.48 * s, 0.48 * s, 0.1, 12, w * 0.22, h + 0.05, 0)],
  ];
  for (const [arr, g] of parts) { if (rot) g.rotateY(rot); g.translate(x, y, z); arr.push(g); }
}
function roofTank(out, x, y, z, r = 0.8, h = 1.5) {      // 屋顶水箱：圆罐 + 锥帽 + 四条支腿
  out.ac.push(cylGeo(r, r, h, 12, x, y + 0.55 + h / 2, z));
  out.steel.push(cylGeo(r * 0.35, r * 1.05, 0.34, 12, x, y + 0.55 + h + 0.17, z));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.steel.push(cylGeo(0.06, 0.06, 0.55, 6, x + sx * r * 0.62, y + 0.275, z + sz * r * 0.62));
}
function ventStack(out, x, y, z, h = 0.8) {              // 通风帽 / 排气管
  out.steel.push(cylGeo(0.12, 0.14, h, 8, x, y + h / 2, z));
  out.steel.push(cylGeo(0.25, 0.2, 0.1, 8, x, y + h + 0.05, z));
}
function skylight(out, x, y, z, w = 1.8, d = 1.2) {      // 采光天窗：矮井壁 + 发光玻璃顶
  out.parapet.push(boxGeo(w + 0.26, 0.26, d + 0.26, x, y + 0.13, z));
  out.glass.push(boxGeo(w, 0.1, d, x, y + 0.29, z));
}
function solarRow(out, x, y, z, n = 3, alongX = true) {  // 太阳能板阵列（倾斜 + 支架）
  for (let i = 0; i < n; i++) {
    const p = new THREE.BoxGeometry(alongX ? 1.7 : 1.1, 0.06, alongX ? 1.1 : 1.7);
    if (alongX) p.rotateX(-0.3); else p.rotateZ(0.3);
    const o = (i - (n - 1) / 2) * 2.15;
    p.translate(alongX ? x + o : x, y + 0.46, alongX ? z : z + o);
    out.solar.push(p);
    for (const s of [-0.6, 0.6]) out.steel.push(boxGeo(0.08, 0.4, 0.08, alongX ? x + o + s : x, y + 0.2, alongX ? z : z + o + s));
  }
}
function planter(out, x, y, z, w, d) {                   // 屋顶绿化花池（池壁 + 绿篱 + 灌木球）
  out.parapet.push(boxGeo(w, 0.46, d, x, y + 0.23, z));
  out.green.push(boxGeo(w - 0.24, 0.3, d - 0.24, x, y + 0.56, z));
  const n = Math.max(2, Math.round(Math.max(w, d) / 1.15));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    const px = x + (w >= d ? t * (w - 0.85) : 0), pz = z + (w >= d ? 0 : t * (d - 0.85));
    const sh = BufferGeometryUtils.mergeVertices(new THREE.IcosahedronGeometry(0.3 + (i % 2) * 0.07, 1));   // 合并顶点→带索引，才能与花池盒体合并
    sh.translate(px, y + 0.88, pz); out.green.push(sh);
  }
}
function mastAnt(out, x, y, z, h = 4.2) {                // 屋顶天线桅杆 + 航空障碍灯
  out.steel.push(cylGeo(0.06, 0.12, h, 6, x, y + h / 2, z));
  for (let i = 0; i < 3; i++) out.steel.push(boxGeo(0.75 - i * 0.16, 0.04, 0.04, x, y + h * 0.72 + i * 0.28, z));
  const b = new THREE.SphereGeometry(0.09, 8, 6); b.translate(x, y + h + 0.07, z); out.beacon.push(b);
}

/* ═══════════════ 立面材质（3 套共享 · RepeatWrapping 让任意尺寸楼体窗格密度一致）═══════════════ */
function makeFacadeMats(m) {
  const defs = [
    { base: 0x5b6f8a, lit: 0.42, accent: '#3ee6ff' },   // 冷青玻璃
    { base: 0x6a5f7e, lit: 0.40, accent: '#ff3d81' },   // 紫调住宅
    { base: 0x6b6650, lit: 0.38, accent: '#ffc23d' },   // 暖金老城
  ];
  return defs.map((d) => {
    const tex = m._facadeTexture(d.base, 4, 4, d.lit);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.36, metalness: 0.4 });
    return { mat, accent: d.accent };
  });
}

/* ═══════════════ 楼体造型（局部坐标 · 原点为楼心）
 *   返回 { facade, roof:[{g,kind,w,d,x,z,top}], trim, glass, neon, parapet, ac, steel, solar, green, beacon, cols, h, signY, signW, halfX, halfZ } ═══════════════ */
function shapeGeo(style, h, roofKind = 'asphalt') {
  const out = { facade: [], roof: [], trim: [], glass: [], neon: [], parapet: [], ac: [], steel: [], solar: [], green: [], beacon: [], cols: [], h, signY: 5.6, signW: 7.4, halfX: 10, halfZ: 10 };
  const add = (arr, g) => arr.push(g);
  if (style === 0) {
    // A 双子板楼 + 空中连廊
    const w1 = 11, d1 = 9.5, w2 = 10, d2 = 9.5, off = 6.6, h2 = h * 0.82;
    add(out.facade, facadeBox(w1, h, d1, -off, h / 2, 0, out, roofKind));       // 主楼（顶面已剔除 → 由真实屋面承担）
    add(out.facade, facadeBox(w2, h2, d2, off, h2 / 2, 0, out, roofKind));     // 副楼（略矮）
    add(out.trim, boxGeo(3.2, 2.2, 4.2, 0, h * 0.5, 0));                  // 空中连廊
    add(out.glass, boxGeo(3.4, 1.2, 3.6, 0, h * 0.5, 0));
    add(out.trim, boxGeo(4.2, 2.2, 4.0, -off, h + 1.1, 0));               // 屋顶设备间（坐落在屋面上）
    add(out.trim, boxGeo(3.6, 1.8, 3.4, off, h2 + 0.9, 0));
    add(out.steel, cylGeo(0.08, 0.2, 7, 6, -off, h + 2.2 + 3.5, 0));      // 设备间顶天线
    // 主楼屋面：女儿墙 + 空调 + 水箱 + 排气管
    parapet(out, -off, 0, w1, d1, h, 0.95, true);
    hvacBox(out, -off - 3.0, h, 2.7, Math.PI / 2, 0.95);
    roofTank(out, -off + 3.1, h, 3.0, 0.62, 1.2);
    ventStack(out, -off + 3.7, h, -3.4, 0.75); ventStack(out, -off + 2.6, h, -3.9, 0.6);
    // 副楼屋面：女儿墙 + 空调 + 天窗 + 排气管
    parapet(out, off, 0, w2, d2, h2, 0.9, true);
    hvacBox(out, off - 2.9, h2, 3.0, 0, 0.95);
    skylight(out, off + 2.7, h2, -2.9, 1.6, 1.1);
    ventStack(out, off + 3.6, h2, 3.5, 0.7);
    add(out.glass, boxGeo(w1 + 0.3, 2.4, d1 + 0.3, -off, 2.6, 0));        // 裙楼橱窗
    add(out.glass, boxGeo(w2 + 0.3, 2.4, d2 + 0.3, off, 2.6, 0));
    add(out.neon, boxGeo(w1 + w2 + off * 2 + 1, 0.16, 0.28, 0, 4.0, d1 / 2 + 0.15));
    add(out.neon, boxGeo(w1 + w2 + off * 2 + 1, 0.16, 0.28, 0, 4.0, -d1 / 2 - 0.15));
    out.cols.push([-off - w1 / 2 - 0.4, -d1 / 2 - 0.3, -off + w1 / 2 + 0.4, d1 / 2 + 0.3, h]);
    out.cols.push([off - w2 / 2 - 0.4, -d2 / 2 - 0.3, off + w2 / 2 + 0.4, d2 / 2 + 0.3, h2]);
    out.signY = 5.6; out.signW = 7.4; out.halfX = off + w1 / 2 + 0.4; out.halfZ = d1 / 2 + 0.3;
  } else if (style === 1) {
    // B 退台公寓（三级收分 · 逐级屋顶花园 / 露台）
    const y1 = h * 0.45, y2 = h * 0.78;
    add(out.facade, facadeBox(19, y1, 19, 0, y1 / 2, 0, out, roofKind));
    add(out.facade, facadeBox(15, h * 0.33, 15, 0, y1 + h * 0.165, 0, out, roofKind));
    add(out.facade, facadeBox(11, h * 0.22, 11, 0, y2 + h * 0.11, 0, out, roofKind));
    add(out.trim, boxGeo(3.8, 1.9, 3.6, 2.4, h + 0.95, -2.2));            // 顶层设备间
    add(out.steel, cylGeo(0.07, 0.16, 5.5, 6, -3.4, h + 2.75, 3.4));       // 天线
    // 一级退台大露台：女儿墙 + 四边绿化花池
    parapet(out, 0, 0, 19, 19, y1, 0.85, true);
    planter(out, -8.55, y1, 0, 0.95, 5.2); planter(out, 8.55, y1, 0, 0.95, 5.2);
    planter(out, 0, y1, -8.55, 5.2, 0.95); planter(out, 0, y1, 8.55, 5.2, 0.95);
    // 二级退台：女儿墙 + 绿化花池
    parapet(out, 0, 0, 15, 15, y2, 0.8, true);
    planter(out, -6.65, y2, 0, 0.8, 4.2); planter(out, 6.65, y2, 0, 0.8, 4.2);
    planter(out, 0, y2, -6.65, 4.2, 0.8); planter(out, 0, y2, 6.65, 4.2, 0.8);
    // 顶层屋面：女儿墙 + 空调 + 天窗 + 排气管
    parapet(out, 0, 0, 11, 11, h, 0.9, true);
    hvacBox(out, -2.7, h, -2.6, 0, 0.9);
    skylight(out, -2.6, h, 2.9, 1.6, 1.1);
    ventStack(out, 3.5, h, 3.2, 0.7); ventStack(out, 2.4, h, 3.6, 0.55);
    add(out.glass, boxGeo(19.3, 2.4, 19.3, 0, 2.6, 0));
    for (const [y, s, half] of [[y1 + 0.08, 15.4, 7.5], [y2 + 0.08, 11.4, 5.5]]) {
      add(out.neon, boxGeo(s, 0.16, 0.3, 0, y, half)); add(out.neon, boxGeo(s, 0.16, 0.3, 0, y, -half));
      add(out.neon, boxGeo(0.3, 0.16, s, half, y, 0)); add(out.neon, boxGeo(0.3, 0.16, s, -half, y, 0));
    }
    add(out.neon, boxGeo(19.5, 0.16, 0.28, 0, 4.0, 9.65));
    add(out.neon, boxGeo(19.5, 0.16, 0.28, 0, 4.0, -9.65));
    out.cols.push([-9.6, -9.6, 9.6, 9.6, h]);
    out.signY = 5.7; out.signW = 8.0; out.halfX = 9.7; out.halfZ = 9.7;
  } else if (style === 2) {
    // C 转角 L 形楼
    const h1 = h, h2 = h * 0.78;
    add(out.facade, facadeBox(20, h1, 9, 0, h1 / 2, -5.5, out, roofKind));
    add(out.facade, facadeBox(9, h2, 20, 5.5, h2 / 2, 0, out, roofKind));
    add(out.trim, boxGeo(4.4, 2.0, 3.6, -4.6, h1 + 1.0, -5.5));           // 设备间（落在屋面 A 上）
    add(out.trim, boxGeo(3.6, 1.8, 3.8, 5.5, h2 + 0.9, 3.4));             // 设备间（落在屋面 B 上）
    // 屋面 A（20×9 @ z=-5.5，高 h1）：女儿墙 + 空调 + 水箱 + 排气管
    parapet(out, 0, -5.5, 20, 9, h1, 0.95, true);
    hvacBox(out, 5.0, h1, -5.5, 0, 0.95);
    roofTank(out, 7.9, h1, -7.6, 0.65, 1.25);
    ventStack(out, 6.4, h1, -3.2, 0.75); ventStack(out, 5.3, h1, -3.1, 0.6);
    // 屋面 B（9×20 @ x=5.5，高 h2）：女儿墙 + 空调 + 天窗 + 排气管（靠外一侧，避开高楼遮压区）
    parapet(out, 5.5, 0, 9, 20, h2, 0.85, true);
    hvacBox(out, 7.4, h2, 7.4, Math.PI / 2, 0.9);
    skylight(out, 4.4, h2, 7.6, 1.6, 1.1);
    ventStack(out, 2.3, h2, 5.4, 0.7); ventStack(out, 2.3, h2, 4.3, 0.55);
    add(out.glass, boxGeo(20.3, 2.4, 9.3, 0, 2.6, -5.5));
    add(out.glass, boxGeo(9.3, 2.4, 20.3, 5.5, 2.6, 0));
    add(out.neon, boxGeo(0.3, 0.18, 9.4, -10, h1 + 0.1, -5.5));
    add(out.neon, boxGeo(0.3, 0.18, 9.4, 10, h1 + 0.1, -5.5));
    add(out.neon, boxGeo(9.4, 0.18, 0.3, 5.5, h2 + 0.1, 10));
    add(out.neon, boxGeo(0.3, 0.18, 20.4, 10, h2 + 0.1, 0));
    out.cols.push([-10.3, -10.3, 10.3, -0.7, h1]);
    out.cols.push([0.7, -10.3, 10.3, 10.3, h2]);
    out.signY = 5.7; out.signW = 7.2; out.halfX = 10.1; out.halfZ = 10.1;
  } else {
    // D 裙楼 + 塔楼 + 屋顶设备（裙楼露台花园 / 塔楼设备层）
    const TH = h - 6.0;
    add(out.facade, facadeBox(20, 6.0, 20, 0, 3.0, 0, out, 'paver'));           // 裙楼（顶面 = 露台地砖）
    add(out.facade, facadeBox(12.5, TH, 12.5, 0, 6.0 + TH / 2, 0, out, roofKind)); // 塔楼
    for (const s of [-1, 1]) {                                               // 塔顶檐口圈（环形，不遮屋面）
      add(out.trim, boxGeo(13.4, 0.6, 0.75, 0, h + 0.3, s * 6.32));
      add(out.trim, boxGeo(0.75, 0.6, 11.9, s * 6.32, h + 0.3, 0));
    }
    add(out.trim, boxGeo(6.4, 2.4, 5.4, 0, h + 1.2, -2.6));                // 屋顶设备间
    add(out.trim, boxGeo(4.6, 1.8, 4.2, 0, h + 3.3, -2.6));
    add(out.steel, cylGeo(0.09, 0.22, 8.5, 6, 0, h + 6.75, -2.6));         // 桅杆
    // 塔顶屋面：女儿墙霓虹 + 空调 + 水箱 + 排气管
    hvacBox(out, 1.6, h, 3.6, 0, 0.9);
    roofTank(out, 4.6, h, 4.2, 0.6, 1.15);
    ventStack(out, -1.8, h, 4.2, 0.7); ventStack(out, -2.7, h, 4.6, 0.55);
    add(out.neon, boxGeo(13.54, 0.09, 0.08, 0, h + 0.45, 6.72));
    add(out.neon, boxGeo(13.54, 0.09, 0.08, 0, h + 0.45, -6.72));
    add(out.neon, boxGeo(0.08, 0.09, 13.54, 6.72, h + 0.45, 0));
    add(out.neon, boxGeo(0.08, 0.09, 13.54, -6.72, h + 0.45, 0));
    // 裙楼屋面露台（y=6）：女儿墙 + 绿化花池 + 天窗 + 空调
    parapet(out, 0, 0, 20, 20, 6.0, 0.8, true);
    planter(out, -8.6, 6.0, 0, 1.0, 7.6); planter(out, 8.6, 6.0, 0, 1.0, 7.6);
    planter(out, 0, 6.0, 8.6, 6.4, 1.0);
    skylight(out, -3.4, 6.0, -8.55, 2.4, 1.3); skylight(out, 3.4, 6.0, -8.55, 2.4, 1.3);
    hvacBox(out, 8.6, 6.0, 7.9, 0, 0.85); hvacBox(out, -8.6, 6.0, 7.9, 0, 0.85);
    add(out.glass, boxGeo(20.4, 3.0, 20.4, 0, 2.8, 0));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(out.neon, boxGeo(0.22, h - 6, 0.22, sx * 6.3, 6 + (h - 6) / 2, sz * 6.3));
    add(out.neon, boxGeo(20.5, 0.2, 0.3, 0, 6.1, 10.1)); add(out.neon, boxGeo(20.5, 0.2, 0.3, 0, 6.1, -10.1));
    add(out.neon, boxGeo(0.3, 0.2, 20.5, 10.1, 6.1, 0)); add(out.neon, boxGeo(0.3, 0.2, 20.5, -10.1, 6.1, 0));
    out.cols.push([-10.3, -10.3, 10.3, 10.3, h]);
    out.signY = 3.9; out.signW = 8.0; out.halfX = 10.2; out.halfZ = 10.2;
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════════════════
 *  buildCityPlan(m)
 * ═══════════════════════════════════════════════════════════════════════════ */
export function buildCityPlan(m) {
  const stats = { clusters: 0, buildings: 0, plazas: 0, trees: 0, cols: 0, roofs: 0 };
  let field;
  try { field = buildClearField(m); } catch (e) { return { clusters: [], sites: [], info: () => stats }; }
  const { dist } = field;
  const clearAt = (x, z) => {
    const i = Math.round((x - O) / G5), j = Math.round((z - O) / G5);
    if (i < 0 || j < 0 || i >= N || j >= N) return 0;
    return dist[i * N + j] * G5;
  };

  /* ── ① 选组团中心：中环环带 r∈[105,300] · clear≥26m · 两两 ≥135m ── */
  const cands = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = O + i * G5, z = O + j * G5, r = Math.hypot(x, z);
    if (r < 105 || r > 300) continue;
    const c = dist[i * N + j] * G5; if (c < 26) continue;
    cands.push({ c, x, z, score: c - 0.02 * Math.abs(r - 215) });       // 净空越大越好 · 轻微偏好 r≈215m
  }
  cands.sort((a, b) => b.score - a.score);
  const centers = [];
  for (const s of cands) {
    if (centers.every((p) => Math.hypot(s.x - p.x, s.z - p.z) >= 135)) { centers.push(s); if (centers.length >= 6) break; }
  }
  if (!centers.length) return { clusters: [], sites: [], info: () => stats };

  /* ── 共享材质 / 贴图 ── */
  const facMats = makeFacadeMats(m);
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.62, metalness: 0.38 });
  // v4.29：屋顶细部材质（女儿墙 / 设备钢 / 空调 / 太阳能 / 屋顶绿化 / 航空障碍灯）
  const matParapet = new THREE.MeshStandardMaterial({ color: 0x8a919c, roughness: 0.9, metalness: 0.05 });
  const matSteel = new THREE.MeshStandardMaterial({ color: 0x8e98a4, roughness: 0.42, metalness: 0.7 });
  const matAC = new THREE.MeshStandardMaterial({ color: 0xb6bcc4, roughness: 0.55, metalness: 0.35 });
  const matSolar = new THREE.MeshStandardMaterial({ color: 0x112544, roughness: 0.2, metalness: 0.6, emissive: 0x0d2a55, emissiveIntensity: 0.35 });
  const matGreen = new THREE.MeshStandardMaterial({ color: 0x3d6b3e, roughness: 0.95 });
  const matBeacon = new THREE.MeshBasicMaterial({ color: 0xff3d4d });
  const matStone = new THREE.MeshStandardMaterial({ color: 0x70757f, roughness: 0.78, metalness: 0.12 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.78, metalness: 0.05 });
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x2f6b42, roughness: 0.85, emissive: 0x0a1f12, emissiveIntensity: 0.4 });
  const neonC = new THREE.MeshStandardMaterial({ color: 0x0a0e14, emissive: new THREE.Color('#3ee6ff'), emissiveIntensity: 1.7, roughness: 0.35, metalness: 0.2 });
  const neonP = new THREE.MeshStandardMaterial({ color: 0x0a0e14, emissive: new THREE.Color('#ff3d81'), emissiveIntensity: 1.7, roughness: 0.35, metalness: 0.2 });
  const matGlass = new THREE.MeshStandardMaterial({ color: 0x16323f, roughness: 0.16, metalness: 0.5, emissive: 0x2f7fa8, emissiveIntensity: 0.7 });
  const matGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff4ff') });
  const matWater = new THREE.MeshBasicMaterial({ color: new THREE.Color('#39c8e6'), transparent: true, opacity: 0.72 });

  const merge = (arr) => { if (!arr.length) return null; const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose(); return g; };
  const addMesh = (parent, geos, mat, cast = true, recv = false) => { const g = merge(geos); if (!g) return null; const me = new THREE.Mesh(g, mat); me.castShadow = cast; me.receiveShadow = recv; parent.add(me); return me; };

  const names = ['星汇公寓', '澜庭公馆', '云栖大厦', '星河广场', '天御台', '翠湖公寓', '创智坊', '金阙楼', '望海阁', '云顶公寓', '东篱雅居', '澜湾公馆', '星岸大厦', '天澜公寓', '云璟台', '碧湾公馆', '御景湾', '星耀里', '云筑', '澜庭里', '星辰里', '云栖里', '望江楼', '青岚公寓'];
  const subs = ['RING NEW TOWN · 中环新城', 'NEON DISTRICT · 霓虹街区', 'CYBER RESIDENCE · 赛博住宅'];
  const OFFS = [[28, 0], [-28, 0], [0, 28], [0, -28], [21, 21], [-21, 21], [21, -21], [-21, -21], [38, 0], [-38, 0], [0, 38], [0, -38]];

  const clusters = [], sites = [], treePos = [];
  let nmIdx = 0;

  centers.forEach((ct, ci) => {
    const cx = ct.x, cz = ct.z;
    const cg = new THREE.Group(); cg.name = 'ringCluster' + ci; cg.position.set(cx, 0, cz);
    const fm = facMats[ci % facMats.length];
    const G_F = [], G_T = [], G_GL = [], G_NC = [], G_P = [], G_AC = [], G_ST = [], G_SL = [], G_GR = [], G_BC = [], G_RF = {};
    const blds = [];

    // ② 楼宇选址：从 12 个偏移里按 clear≥13m 选，彼此 ≥23m、离广场中心 ≥20m，最多 4 栋
    const order = [];
    for (let k = 0; k < 4; k++) order.push(OFFS[(k + ci) % 4]);
    for (let k = 0; k < 4; k++) order.push(OFFS[4 + (k + ci) % 4]);
    for (let k = 8; k < 12; k++) order.push(OFFS[k]);
    const picked = [];
    for (const [dx, dz] of order) {
      if (picked.length >= 4) break;
      const bx = fl5(cx + dx), bz = fl5(cz + dz);
      if (clearAt(bx, bz) < 13) continue;
      if (picked.some((p) => Math.hypot(bx - p.x, bz - p.z) < 23)) continue;
      if (Math.hypot(bx - cx, bz - cz) < 20) continue;
      picked.push({ x: bx, z: bz });
    }
    if (!picked.length) return;

    picked.forEach((p, bi) => {
      const style = (ci + bi) % 4;
      const h = [23, 28, 33, 39][style] + [0, 3, 6][(ci + bi) % 3];        // 每栋略有高差，形成错落天际线
      const sg = shapeGeo(style, h, ROOF_KINDS[style][(ci * 3 + bi) % ROOF_KINDS[style].length]);
      const lx = p.x - cx, lz = p.z - cz;
      for (const g of sg.facade) { g.translate(lx, 0, lz); G_F.push(g); }
      for (const r of sg.roof) { r.g.translate(lx, 0, lz); (G_RF[r.kind] = G_RF[r.kind] || []).push(r.g); stats.roofs++; }
      for (const g of sg.trim) { g.translate(lx, 0, lz); G_T.push(g); }
      for (const g of sg.glass) { g.translate(lx, 0, lz); G_GL.push(g); }
      for (const g of sg.neon) { g.translate(lx, 0, lz); G_NC.push(g); }
      for (const g of sg.parapet) { g.translate(lx, 0, lz); G_P.push(g); }
      for (const g of sg.ac) { g.translate(lx, 0, lz); G_AC.push(g); }
      for (const g of sg.steel) { g.translate(lx, 0, lz); G_ST.push(g); }
      for (const g of sg.solar) { g.translate(lx, 0, lz); G_SL.push(g); }
      for (const g of sg.green) { g.translate(lx, 0, lz); G_GR.push(g); }
      for (const g of sg.beacon) { g.translate(lx, 0, lz); G_BC.push(g); }
      // 碰撞盒（世界坐标） + 雷达矩形
      let rx0 = 1e9, rz0 = 1e9, rx1 = -1e9, rz1 = -1e9;
      for (const c of sg.cols) {
        m.addBox(cx + lx + c[0], 0, cz + lz + c[1], cx + lx + c[2], c[4], cz + lz + c[3], 'concrete'); stats.cols++;
        rx0 = Math.min(rx0, cx + lx + c[0]); rz0 = Math.min(rz0, cz + lz + c[1]); rx1 = Math.max(rx1, cx + lx + c[2]); rz1 = Math.max(rz1, cz + lz + c[3]);
      }
      m.radarRects.push({ x0: rx0, z0: rz0, x1: rx1, z1: rz1, type: 'bld', accent: 'rgba(120,180,230,0.55)' });
      // 招牌：贴在朝向广场的那一面（按主轴吸附到立面）
      const nm = '中环·' + names[nmIdx % names.length];
      const dxp = -lx, dzp = -lz;
      const sign = m._signPlane(nm, fm.accent, Math.min(sg.signW, 7.8), 1.5, subs[(ci + bi) % subs.length]);
      if (Math.abs(dxp) >= Math.abs(dzp)) {
        const s = dxp >= 0 ? 1 : -1;
        sign.position.set(lx + s * (sg.halfX + 0.42), sg.signY, lz); sign.rotation.y = s * Math.PI / 2;
      } else {
        const s = dzp >= 0 ? 1 : -1;
        sign.position.set(lx, sg.signY, lz + s * (sg.halfZ + 0.42)); sign.rotation.y = s > 0 ? 0 : Math.PI;
      }
      cg.add(sign);
      blds.push({ style, x: cx + lx, z: cz + lz, h, name: nm });
      sites.push({ kind: 'ringBldg:' + style, x: cx + lx, z: cz + lz, c: clearAt(cx + lx, cz + lz) });
      nmIdx++; stats.buildings++;
    });

    /* ── ③ 口袋广场（半径 13m）：铺装 + 喷泉 + 霓虹环 + 长椅 + 树池 + 灯柱 ── */
    const pStone = [], pNeonC = [], pNeonP = [], pWater = [], pGlow = [], pWood = [];
    // 铺装 + 中心台
    pStone.push(cylGeo(13, 13.3, 0.18, 36, 0, 0.09, 0));
    pStone.push(cylGeo(5.6, 5.9, 0.22, 28, 0, 0.11, 0));
    // 喷泉池壁 / 立柱 / 顶球
    pStone.push(torusY(3.05, 0.34, 0.5, 0, 0, 30, 8));
    pStone.push(cylGeo(0.95, 1.1, 0.42, 16, 0, 0.34, 0));
    pStone.push(cylGeo(0.42, 0.52, 1.4, 10, 0, 1.5, 0));
    pStone.push(cylGeo(0.96, 1.06, 0.34, 14, 0, 2.05, 0));
    pStone.push(cylGeo(0.06, 0.12, 0.5, 6, 0, 2.95, 0));
    pWater.push(cylGeo(2.82, 2.82, 0.05, 26, 0, 0.8, 0));
    { const s = new THREE.SphereGeometry(0.7, 12, 9); s.translate(0, 2.62, 0); pGlow.push(s); }
    pNeonC.push(torusY(12.4, 0.11, 0.2, 0, 0, 40)); pNeonC.push(torusY(5.35, 0.09, 0.24, 0, 0, 30));
    pNeonP.push(torusY(3.05, 0.12, 0.86, 0, 0, 28));
    let cCols = 0;
    m.addBox(cx - 3.3, 0, cz - 3.3, cx + 3.3, 1.6, cz + 3.3, 'concrete'); stats.cols++; cCols++;
    // 4 张长椅（木 · 面向中心） + 4 个树池 + 4 根灯柱
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4 + ci * 0.35;
      const bx = Math.cos(a) * 8.8, bz = Math.sin(a) * 8.8, yaw = -a + Math.PI / 2;
      const seat = boxGeo(2.6, 0.16, 0.72, 0, 0.52, 0), back = boxGeo(2.6, 0.62, 0.12, 0, 0.92, -0.34), l1 = boxGeo(0.14, 0.52, 0.6, -1.05, 0.26, 0), l2 = boxGeo(0.14, 0.52, 0.6, 1.05, 0.26, 0);
      for (const g of [seat, back, l1, l2]) { g.rotateY(yaw); g.translate(bx, 0, bz); pWood.push(g); }
      m.addBox(cx + bx - 1.5, 0, cz + bz - 0.7, cx + bx + 1.5, 1.1, cz + bz + 0.7, 'wood'); stats.cols++; cCols++;
    }
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + ci * 0.5;
      const tx = Math.cos(a) * 9.8, tz = Math.sin(a) * 9.8;
      pStone.push(boxGeo(2.2, 0.62, 2.2, tx, 0.31, tz));
      pStone.push(boxGeo(1.8, 0.1, 1.8, tx, 0.64, tz));
      treePos.push([cx + tx, cz + tz]); stats.trees++;
      m.addBox(cx + tx - 1.15, 0, cz + tz - 1.15, cx + tx + 1.15, 0.9, cz + tz + 1.15, 'concrete'); stats.cols++; cCols++;
      const la = a + Math.PI / 4, lx2 = Math.cos(la) * 11.7, lz2 = Math.sin(la) * 11.7;
      pStone.push(cylGeo(0.1, 0.16, 4.2, 8, lx2, 2.1, lz2));
      const bg = new THREE.SphereGeometry(0.26, 10, 8); bg.translate(lx2, 4.36, lz2); pGlow.push(bg);
    }
    addMesh(cg, pStone, matStone, false, true);
    addMesh(cg, pNeonC, neonC, false);
    addMesh(cg, pNeonP, neonP, false);
    addMesh(cg, pWater, matWater, false);
    addMesh(cg, pGlow, matGlow, false);
    addMesh(cg, pWood, matWood, true);
    // 楼体网格（按材质合并 → 每组团 4 个网格）
    addMesh(cg, G_F, fm.mat, true, true);
    // v4.29：真实屋面（按屋面材质分组合并 → 每组团最多 4 个屋面料网格）+ 屋顶立体细部
    for (const k in G_RF) addMesh(cg, G_RF[k], roofSurfaceMat(k), false, true);
    addMesh(cg, G_T, matTrim, true, true);
    addMesh(cg, G_GL, matGlass, false);
    addMesh(cg, G_NC, neonC, false);
    addMesh(cg, G_P, matParapet, true, true);
    addMesh(cg, G_AC, matAC, true, false);
    addMesh(cg, G_ST, matSteel, true, false);
    addMesh(cg, G_SL, matSolar, false, false);
    addMesh(cg, G_GR, matGreen, true, false);
    addMesh(cg, G_BC, matBeacon, false, false);
    m.group.add(cg);
    clusters.push({ x: cx, z: cz, clear: ct.c, buildings: blds, group: cg });
    sites.push({ kind: 'ringPlaza', x: cx, z: cz, c: ct.c });
    stats.clusters++; stats.plazas++;
  });

  /* ── ④ 树（全局 2 个 InstancedMesh：树干 + 树冠）── */
  if (treePos.length) {
    const trunkG = new THREE.CylinderGeometry(0.2, 0.32, 2.9, 7); trunkG.translate(0, 1.45, 0);
    const leafG = new THREE.IcosahedronGeometry(2.05, 1); leafG.scale(1, 1.12, 1); leafG.translate(0, 4.35, 0);
    const tIM = new THREE.InstancedMesh(trunkG, matTrunk, treePos.length);
    const lIM = new THREE.InstancedMesh(leafG, matLeaf, treePos.length);
    const mat4 = new THREE.Matrix4();
    treePos.forEach(([x, z], i) => { mat4.makeTranslation(x, 0.62, z); tIM.setMatrixAt(i, mat4); lIM.setMatrixAt(i, mat4); });
    tIM.instanceMatrix.needsUpdate = true; lIM.instanceMatrix.needsUpdate = true;
    tIM.frustumCulled = false; lIM.frustumCulled = false;
    m.group.add(tIM); m.group.add(lIM);
  }

  stats.sites = sites.length;
  return {
    clusters, sites,
    info: () => ({ clusters: stats.clusters, buildings: stats.buildings, plazas: stats.plazas, trees: stats.trees, cols: stats.cols, roofs: stats.roofs, list: sites.map((s) => ({ kind: s.kind, x: Math.round(s.x), z: Math.round(s.z), c: Math.round(s.c) })) }),
  };
}
