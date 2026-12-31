// ═══════════════════════════════════════════════════════════════════════════
// v4.17：异形建筑 —— 城市不再只有方盒子
//   ① 明珠塔（东方明珠式电视塔）v4.26：三条大斜撑（脚墩外扩到 r=15.6 基座外 + 霓虹腰环 + 三角环梁）
//      + 三根立柱 + 下球 / 中球 / 上球 / 太空舱 + 天线桅杆 + 霓虹光环 —— 从任何角度看都是完整的三条腿
//   ② 三角大厦 ×3：三棱柱玻璃塔（三面幕墙 + 顶冠 + 霓虹环 + 尖塔）
//   ③ 圆柱塔 ×2：24 边圆柱玻璃塔（腰线灯带 + 观景层玻璃带 + 屋顶停机坪 + 桅杆）
//   ④ 八角塔 ×2：八面棱柱塔 + 八棱攒尖顶 + 转角霓虹立柱
//   ⑤ 玻璃金字塔 ×2：四棱玻璃金字塔 + 内部发光核心 + 发光棱线
//   ⑥ 扭转塔 ×2：16 层逐层旋转收分的扭转塔（每层独立窗格）
//   · 自动选址：全岛净空场（碰撞盒 + 道路网 + 海岸 + 既有空地/刷新点）里找最合适的净空地块，离市中心最近优先 + 彼此错开
//   · 碰撞：AABB 分层近似（三角塔 5 层 / 圆塔十字 3 块 / 明珠塔基座十字），玩家 / 子弹 / 物理全部有效
//   · 由 map.js 在 build() 末尾调用 buildShapes(this) → 返回 { update, sites, info }，存于 map.shapes
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const _G = 5;            // 净空场网格步长（米）
const _O = -700;         // 网格原点
const _N = 280;          // 280×5 = 1400m 见方（覆盖全岛 + 岬角）

function buildClearField(m) {
  const N = _N, G = _G, O = _O;
  const blk = new Uint8Array(N * N);
  const mark = (x, z, r) => {
    const i0 = Math.max(0, Math.floor((x - r - O) / G)), i1 = Math.min(N - 1, Math.floor((x + r - O) / G));
    const j0 = Math.max(0, Math.floor((z - r - O) / G)), j1 = Math.min(N - 1, Math.floor((z + r - O) / G));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) blk[i * N + j] = 1;
  };
  // 地面碰撞盒（忽略地下 & 高处 & 屋顶）
  for (const c of m.colliders) {
    if (c.minY > 2.9 || c.maxY < 0.45) continue;
    const i0 = Math.max(0, Math.floor((c.minX - O) / G)), i1 = Math.min(N - 1, Math.floor((c.maxX - O) / G));
    const j0 = Math.max(0, Math.floor((c.minZ - O) / G)), j1 = Math.min(N - 1, Math.floor((c.maxZ - O) / G));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) blk[i * N + j] = 1;
  }
  // 道路（roadNet 边，半宽 8m）
  if (m.roadNet && m.roadNet.nodes && m.roadNet.adj) {
    const nd = m.roadNet.nodes;
    for (let a = 0; a < nd.length; a++) for (const b of (m.roadNet.adj[a] || [])) {
      if (b < a) continue;
      const p = nd[a], q = nd[b]; if (!p || !q) continue;
      const len = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(len / 4));
      for (let k = 0; k <= n; k++) mark(p.x + (q.x - p.x) * k / n, p.z + (q.z - p.z) * k / n, 8.2);
    }
    for (const p of nd) mark(p.x, p.z, 10.5);
  }
  // 空地 / NPC 点 / 搜刮点
  for (const l of (m.lots || [])) { for (let i = 0; i <= Math.ceil((l.x1 - l.x0) / 4); i++) for (let j = 0; j <= Math.ceil((l.z1 - l.z0) / 4); j++) mark(l.x0 + i * 4, l.z0 + j * 4, 3); }
  for (const s of (m.npcSpots || [])) mark(s.x, s.z, 3);
  // 海 + 离岸 28m
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = O + i * G, z = O + j * G;
    if (blk[i * N + j]) continue;
    if (m.islandSDF(x, z) > -28) blk[i * N + j] = 1;
  }
  // 多源 BFS 距离变换（格数）
  const dist = new Int32Array(N * N).fill(9999);
  const q = new Int32Array(N * N); let h = 0, t = 0;
  for (let k = 0; k < N * N; k++) if (blk[k]) { dist[k] = 0; q[t++] = k; }
  while (h < t) {
    const k = q[h++], i = (k / N) | 0, j = k - i * N, d = dist[k] + 1;
    if (i > 0 && dist[k - N] > d) { dist[k - N] = d; q[t++] = k - N; }
    if (i < N - 1 && dist[k + N] > d) { dist[k + N] = d; q[t++] = k + N; }
    if (j > 0 && dist[k - 1] > d) { dist[k - 1] = d; q[t++] = k - 1; }
    if (j < N - 1 && dist[k + 1] > d) { dist[k + 1] = d; q[t++] = k + 1; }
  }
  return { dist, N, G, O };
}

/* ═══════════════════ 几何小工具 ═══════════════════ */
function cylBetween(a, b, r0, r1, seg = 10) {
  const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z;
  const len = Math.hypot(ax, ay, az);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ax / len, ay / len, az / len));
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
function neonMat(hex, k = 1.6) { return new THREE.MeshStandardMaterial({ color: 0x0a0e14, emissive: new THREE.Color(hex), emissiveIntensity: k, roughness: 0.35, metalness: 0.2 }); }
function glowMat(hex) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }); }
function ringY(radius, tube, y, hex, seg = 40, k = 1.6, ry = 0) {
  const g = new THREE.TorusGeometry(radius, tube, 8, seg); g.rotateX(Math.PI / 2); if (ry) g.rotateY(ry); g.translate(0, y, 0);
  return new THREE.Mesh(g, neonMat(hex, k));
}

/* ═══════════════════════════════════════════════════════════════════════════
 *  buildShapes(m)
 * ═══════════════════════════════════════════════════════════════════════════ */
export function buildShapes(m) {
  const field = buildClearField(m);
  const { dist, N, G, O } = field;
  const scene = m.group;
  const placed = [];          // 已放置的异形建筑（用于彼此错开）
  const blinkers = [];        // 闪烁的航标灯
  const sites = [];

  const clearAt = (x, z) => {
    const i = Math.round((x - O) / G), j = Math.round((z - O) / G);
    if (i < 0 || j < 0 || i >= N || j >= N) return 0;
    return dist[i * N + j] * G;
  };

  // 选址：净空 ≥ radius，离 anchor 最近；与已放置的异形建筑至少间隔 minSep
  function pickSite(radius, opts = {}) {
    const ax = opts.anchor ? opts.anchor[0] : 0, az = opts.anchor ? opts.anchor[1] : 0;
    let best = null, bc = Infinity;
    for (let i = 2; i < N - 2; i++) for (let j = 2; j < N - 2; j++) {
      const d = dist[i * N + j] * G; if (d < radius) continue;
      const x = O + i * G, z = O + j * G;
      // 净空取周围 1 格最小值，避免落在窄缝里
      if (opts.minX !== undefined && x < opts.minX) continue;
      let ok = true;
      for (const p of placed) { if (Math.hypot(x - p.x, z - p.z) < (opts.minSep || 120)) { ok = false; break; } }
      if (!ok) continue;
      const c = Math.hypot(x - ax, z - az);
      if (c < bc) { bc = c; best = { x, z, clear: d }; }
    }
    if (best) { placed.push(best); sites.push({ kind: opts.kind, ...best }); }
    return best;
  }

  const addFlash = (mesh, phase = 0, speed = 2.6) => { blinkers.push({ mesh, phase, speed }); };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // 通用：把异形基地登记为碰撞盒（含 Rapier 由 physics 在 init 时统一读 map.colliders）
  const col = (minX, minY, minZ, maxX, maxY, maxZ, mat = 'concrete') => m.addBox(minX, minY, minZ, maxX, maxY, maxZ, mat);

  /* ═══════ ① 明珠塔（东方明珠式电视塔）v4.26：三条大斜撑 + 脚墩外扩到基座外，任何角度看都是三条腿 ═══════ */
  function buildPearlTower(site) {
    const { x, z } = site;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.name = 'pearlTower';
    const matShell = new THREE.MeshStandardMaterial({ color: 0xcfd9e6, roughness: 0.4, metalness: 0.45 });
    const matSphere = new THREE.MeshStandardMaterial({ color: 0xd9e2ee, roughness: 0.24, metalness: 0.5, emissive: 0x1b3b54, emissiveIntensity: 0.45 });
    const matGlass = new THREE.MeshStandardMaterial({ color: 0x2a5a78, roughness: 0.14, metalness: 0.5, emissive: 0x3ea8d8, emissiveIntensity: 0.55 });
    const matBase = new THREE.MeshStandardMaterial({ color: 0x8f9aa6, roughness: 0.7, metalness: 0.25 });
    const matMast = new THREE.MeshStandardMaterial({ color: 0xc8d0da, roughness: 0.35, metalness: 0.7 });
    const PINK = '#ff3d81', CYAN = '#3ee6ff', GOLD = '#ffc23d';
    const TAU = Math.PI * 2;

    // 基座（v4.26：半径收小到 14.2 / 9.6，让三条腿的脚墩落在基座外沿，任何角度都不被球体/立柱挡住）
    const base = new THREE.Mesh(new THREE.CylinderGeometry(13.4, 14.2, 1.2, 40), matBase); base.position.y = 0.6; base.receiveShadow = true; g.add(base);
    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 9.6, 2.4, 36), matBase); base2.position.y = 2.4; base2.receiveShadow = true; base2.castShadow = true; g.add(base2);
    g.add(ringY(14.1, 0.16, 1.22, CYAN, 56, 1.5));
    g.add(ringY(9.55, 0.14, 3.62, PINK, 48, 1.5));
    for (let k = 0; k < 24; k++) {                      // 基座四周的灯柱
      const a = k / 24 * TAU, px = Math.cos(a) * 12.6, pz = Math.sin(a) * 12.6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.5, 6), matMast); post.position.set(px, 1.95, pz); g.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), glowMat(k % 2 ? CYAN : PINK)); bulb.position.set(px, 2.8, pz); g.add(bulb);
    }

    // 三条巨型斜撑（v4.26 重做）：脚落在 r=15.6（基座外），顶接到 r=4.4 / y=26 的立柱根部；底 2.9m → 顶 1.85m
    const LEG_FOOT_R = 15.6, LEG_TOP_R = 4.4, LEG_FOOT_Y = 1.0, LEG_TOP_Y = 26.0, LEG_A0 = 0.5;
    const legTop = [];
    for (let k = 0; k < 3; k++) {
      const a = LEG_A0 + k / 3 * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const foot = V3(ca * LEG_FOOT_R, LEG_FOOT_Y, sa * LEG_FOOT_R), top = V3(ca * LEG_TOP_R, LEG_TOP_Y, sa * LEG_TOP_R);
      legTop.push(top);
      // 斜撑主体（下粗上细）
      const leg = new THREE.Mesh(cylBetween(foot, top, 2.9, 1.85, 14), matShell); leg.castShadow = true; g.add(leg);
      // 斜撑霓虹腰环（沿腿轴套 2 圈，夜里三条腿都醒目）
      const dir = top.clone().sub(foot).normalize();
      for (const [t, hex] of [[0.30, PINK], [0.64, CYAN]]) {
        const rr = 2.9 + (1.85 - 2.9) * t + 0.10;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.36, 14, 1, true), neonMat(hex, 1.7));
        band.material.side = THREE.DoubleSide;
        band.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone()); band.position.copy(foot).lerp(top, t); g.add(band);
      }
      // 脚墩（基座外 · 大号圆柱 + 顶盖 + 粉色霓虹环 + 四向地灯）
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.9, 2.6, 18), matBase); plinth.position.set(foot.x, 1.3, foot.z); plinth.castShadow = true; g.add(plinth);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.05, 0.4, 18), matShell); cap.position.set(foot.x, 2.8, foot.z); g.add(cap);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(3.46, 0.14, 8, 28), neonMat(PINK, 1.6)); collar.rotation.x = Math.PI / 2; collar.position.set(foot.x, 2.42, foot.z); g.add(collar);
      for (let j = 0; j < 4; j++) {
        const la = a + j * Math.PI / 2 + Math.PI / 4;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), glowMat(j % 2 ? CYAN : '#ffffff'));
        lamp.position.set(foot.x + Math.cos(la) * 4.35, 0.22, foot.z + Math.sin(la) * 4.35); g.add(lamp);
      }
    }
    // 三条腿顶端的三角环梁（把三根立柱在 y=26 处连成整体，结构更完整）
    for (let k = 0; k < 3; k++) {
      const p = legTop[k], q = legTop[(k + 1) % 3];
      const beam = new THREE.Mesh(cylBetween(p, q, 0.52, 0.52, 10), matShell); beam.castShadow = true; g.add(beam);
      g.add(new THREE.Mesh(cylBetween(V3(p.x, p.y - 0.66, p.z), V3(q.x, q.y - 0.66, q.z), 0.13, 0.13, 6), neonMat(CYAN, 1.5)));
    }
    // 三根垂直立柱（y 26 → 67, r=4.4）
    for (let k = 0; k < 3; k++) {
      const a = LEG_A0 + k / 3 * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const colm = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 41, 14), matShell); colm.position.set(ca * LEG_TOP_R, 46.5, sa * LEG_TOP_R); colm.castShadow = true; g.add(colm);
      // 立柱竖向霓虹灯带（朝外一侧）
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 39, 0.12), neonMat(CYAN, 1.4));
      strip.position.set(ca * (LEG_TOP_R + 1.66), 46.5, sa * (LEG_TOP_R + 1.66)); strip.rotation.y = Math.PI / 2 - a; g.add(strip);
    }
    // 球体：下球 / 腰球 / 中球 / 上球 / 太空舱
    const sphere = (r, y, mat, ringHex, glassBand) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 30, 20), mat); s.position.y = y; s.castShadow = true; g.add(s);
      if (glassBand) {        // 赤道玻璃观景带（一圈蓝玻璃窗）
        const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.995, r * 0.995, r * 0.34, 40, 1, true), matGlass); band.position.y = y; g.add(band);
        for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; const mull = new THREE.Mesh(new THREE.BoxGeometry(r * 0.05, r * 0.38, r * 0.05), matShell); mull.position.set(Math.cos(a) * r, y, Math.sin(a) * r); mull.rotation.y = -a; g.add(mull); }
      }
      if (ringHex) { g.add(ringY(r * 1.005, r * 0.035, y, ringHex, 56, 1.7)); g.add(ringY(r * 0.9, r * 0.02, y + r * 0.45, CYAN, 48, 1.1)); }
      return s;
    };
    sphere(8.6, 30.5, matSphere, PINK, true);          // 下球（最大）
    sphere(3.6, 39.5, matSphere, CYAN, false);         // 腰球（小）
    sphere(5.9, 52.0, matSphere, GOLD, true);          // 中球
    sphere(3.9, 63.0, matSphere, PINK, false);         // 上球
    sphere(1.8, 70.5, matSphere, null, false);         // 太空舱
    // 顶部桅杆 + 天线 + 十字横臂 + 航标灯
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.62, 30, 10), matMast); mast.position.y = 86; g.add(mast);
    const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 8, 8), matMast); mast2.position.y = 104; g.add(mast2);
    for (const [yy, ww] of [[84, 2.6], [89, 1.9], [94, 1.3]]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.14, 0.14), matMast); bar.position.y = yy; g.add(bar); }
    for (const yy of [76, 82, 90, 97, 108]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glowMat('#ff2b3c')); b.position.y = yy; g.add(b); addFlash(b, yy * 0.37, 2.4);
    }
    // 塔名牌（朝市中心方向 · 挂在脚墩外侧上方）
    const yaw = Math.atan2(-x, -z);
    const sign = m._signPlane('明珠塔', PINK, 9.0, 1.9, 'PEARL TOWER · 观景塔 468m');
    sign.position.set(Math.sin(yaw) * 17.8, 7.4, Math.cos(yaw) * 17.8); sign.rotation.y = yaw; g.add(sign);
    scene.add(g);
    // 碰撞：基座十字（r≈14.2，高 3.6）
    col(x - 14.0, 0, z - 7.9, x + 14.0, 3.6, z + 7.9); col(x - 7.9, 0, z - 14.0, x + 7.9, 3.6, z + 14.0); col(x - 10.2, 0, z - 10.2, x + 10.2, 3.6, z + 10.2);
    // 三个外扩脚墩（r=15.6 · 3.7×3.7 · 高 4.4）
    for (let k = 0; k < 3; k++) { const a = LEG_A0 + k / 3 * TAU, fx = x + Math.cos(a) * LEG_FOOT_R, fz = z + Math.sin(a) * LEG_FOOT_R; col(fx - 3.7, 0, fz - 3.7, fx + 3.7, 4.4, fz + 3.7); }
    return g;
  }

  /* ═══════ ② 三角大厦（三棱柱玻璃塔）═══════ */
  function buildTriangleTower(site, cfg) {
    const { x, z } = site; const R = cfg.R || 13, H = cfg.h || 36;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = cfg.yaw || 0;
    const floors = Math.max(6, Math.round(H / 3.4));
    const tex = m._facadeTexture(cfg.color || 0x5d6e86, 6, Math.min(12, floors), 0.3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.32, metalness: 0.42 });
    const bodyG = new THREE.CylinderGeometry(R, R * 1.02, H, 3, 1); bodyG.rotateY(Math.PI);   // 一条平边朝 +z
    const body = new THREE.Mesh(bodyG, mat); body.position.y = H / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    // 底商裙边（同形状略大 · 发光橱窗）
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.1, R * 1.12, 4.2, 3, 1).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 })); podium.position.y = 2.1; g.add(podium);
    // 顶冠 + 尖塔
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.16, R * 1.0, 4.2, 3, 1).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x222a36, roughness: 0.35, metalness: 0.7, emissive: 0x102a3a, emissiveIntensity: 0.5 })); crown.position.y = H + 2.1; g.add(crown);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.4, 11, 8), new THREE.MeshStandardMaterial({ color: 0xaab4c0, roughness: 0.3, metalness: 0.8 })); spire.position.y = H + 4.2 + 5.5; g.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), glowMat('#ff2b3c')); beacon.position.y = H + 4.2 + 11.2; g.add(beacon); addFlash(beacon, H, 2.8);
    // 霓虹：底环 + 顶环 + 三条转角灯柱
    g.add(ringY(R * 1.05, 0.2, 4.25, cfg.neon || CYAN_STR, 3, 1.6, Math.PI / 2));
    g.add(ringY(R * 0.99, 0.18, H - 0.25, cfg.neon || CYAN_STR, 3, 1.6, Math.PI / 2));
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + k * Math.PI * 2 / 3;               // 旋转后顶点位于 -z / +30° / +150°
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, H - 4, 0.2), neonMat(cfg.neon || CYAN_STR, 1.35));
      strip.position.set(Math.cos(a) * R * 0.99, 4 + (H - 4) / 2, Math.sin(a) * R * 0.99); strip.rotation.y = -a; g.add(strip);
    }
    // 招牌（朝 +z 平边）
    const sign = m._signPlane(cfg.name, cfg.accent || '#3ee6ff', Math.min(R * 0.9, 7.2), 1.35, cfg.sub || 'TRIANGLE TOWER');
    sign.position.set(0, 7.4, R * 0.5 + 0.75); g.add(sign);
    // 入口（平边正中）
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 0.5), new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.2, metalness: 0.4, emissive: 0x2a6a8a, emissiveIntensity: 0.6 })); door.position.set(0, 1.6, R * 0.5 + 0.35); g.add(door);
    scene.add(g);
    // 碰撞：沿 z 5 层 AABB 近似三角形（顶点 -z，平边 +z；随 yaw 旋转取包围盒）
    const halfW = R * Math.sqrt(3) / 2, cy = Math.cos(cfg.yaw || 0), sy = Math.sin(cfg.yaw || 0);
    for (let i = 0; i < 5; i++) {
      const z0 = -R + i * (1.5 * R / 5), z1 = z0 + (1.5 * R / 5);
      const hw = (((z1 + R) / (1.5 * R)) * halfW) * 0.94;
      const cs = [[-hw, z0], [hw, z0], [hw, z1], [-hw, z1]].map(([lx, lz]) => [x + lx * cy + lz * sy, z - lx * sy + lz * cy]);
      const xs = cs.map(c => c[0]), zs = cs.map(c => c[1]);
      col(Math.min(...xs), 0, Math.min(...zs), Math.max(...xs), H, Math.max(...zs));
    }
    return g;
  }

  /* ═══════ ③ 圆柱塔（24 边）═══════ */
  function buildRoundTower(site, cfg) {
    const { x, z } = site; const r = cfg.r || 10.5, H = cfg.h || 40;
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const floors = Math.max(6, Math.round(H / 3.4));
    const tex = m._facadeTexture(cfg.color || 0x62748c, 8, Math.min(12, floors), 0.3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.45 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.01, H, 24, 1), mat); body.position.y = H / 2; body.castShadow = true; g.add(body);
    // 裙楼（圆形）
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.28, 4.4, 24), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 })); pod.position.y = 2.2; g.add(pod);
    g.add(ringY(r * 1.29, 0.22, 4.45, cfg.neon || CYAN_STR, 48, 1.6));
    // 观景层玻璃带（近顶部）
    const glassBand = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.16, r + 0.16, 3.0, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a6a8c, roughness: 0.12, metalness: 0.5, emissive: 0x4fb8e8, emissiveIntensity: 0.8, side: THREE.DoubleSide })); glassBand.position.y = H - 3.4; g.add(glassBand);
    g.add(ringY(r + 0.2, 0.2, H - 1.8, cfg.neon || CYAN_STR, 48, 1.6));
    g.add(ringY(r + 0.2, 0.2, H - 5.0, PINK_STR, 48, 1.4));
    // 屋顶：停机坪 + 桅杆
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r, 0.4, 24), new THREE.MeshStandardMaterial({ color: 0x39414c, roughness: 0.6, metalness: 0.45 })); roof.position.y = H + 0.2; g.add(roof);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.8 })); pad.position.y = H + 0.55; g.add(pad);
    const padRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.42, 0.14, 6, 32), glowMat('#ffc23d')); padRing.rotation.x = Math.PI / 2; padRing.position.y = H + 0.72; g.add(padRing);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 9, 8), new THREE.MeshStandardMaterial({ color: 0xaab4c0, roughness: 0.3, metalness: 0.8 })); mast.position.y = H + 5.2; g.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glowMat('#ff2b3c')); beacon.position.y = H + 9.8; g.add(beacon); addFlash(beacon, x * 0.1, 2.6);
    // 竖招牌
    const sign = m._signPlane(cfg.name, cfg.accent || '#3ee6ff', Math.min(r * 1.1, 6.4), 1.25, cfg.sub || 'ROUND TOWER');
    const syaw = Math.atan2(-x, -z);
    sign.position.set(Math.sin(syaw) * (r * 1.29 + 0.1), 6.2, Math.cos(syaw) * (r * 1.29 + 0.1)); sign.rotation.y = syaw; g.add(sign);
    scene.add(g);
    // 碰撞：十字 3 块（高度 H）
    col(x - r * 0.62, 0, z - r * 0.62, x + r * 0.62, H, z + r * 0.62);
    col(x - r * 0.99, 0, z - r * 0.46, x + r * 0.99, H, z + r * 0.46);
    col(x - r * 0.46, 0, z - r * 0.99, x + r * 0.46, H, z + r * 0.99);
    return g;
  }

  /* ═══════ ④ 八角塔 ═══════ */
  function buildOctagonTower(site, cfg) {
    const { x, z } = site; const r = cfg.r || 9.5, H = cfg.h || 34;
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const floors = Math.max(6, Math.round(H / 3.3));
    const tex = m._facadeTexture(cfg.color || 0x56687e, 8, Math.min(12, floors), 0.3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.36, metalness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, H, 8, 1), mat); body.position.y = H / 2; body.castShadow = true; g.add(body);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.22, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 })); pod.position.y = 2.1; g.add(pod);
    // 八棱攒尖顶
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.06, r * 1.12, 7.5, 8, 1), new THREE.MeshStandardMaterial({ color: 0x1e5a5e, roughness: 0.4, metalness: 0.55, emissive: 0x0d2f33, emissiveIntensity: 0.6 })); roof.position.y = H + 3.75; g.add(roof);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.26, 5.5, 6), new THREE.MeshStandardMaterial({ color: 0xd8c070, roughness: 0.3, metalness: 0.9 })); spire.position.y = H + 7.5 + 2.75; g.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glowMat('#ff2b3c')); beacon.position.y = H + 13.3; g.add(beacon); addFlash(beacon, z * 0.1, 2.7);
    // 转角霓虹立柱（8 根）+ 底 / 顶环
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, H - 4.5, 0.18), neonMat(k % 2 ? (cfg.neon || '#ffc23d') : '#3ee6ff', 1.4));
      strip.position.set(Math.sin(a) * r * 0.985, 4.2 + (H - 4.5) / 2, Math.cos(a) * r * 0.985); strip.rotation.y = a; g.add(strip);
    }
    g.add(ringY(r * 1.17, 0.18, 4.25, cfg.neon || '#ffc23d', 8, 1.5, Math.PI / 2));
    g.add(ringY(r * 1.02, 0.16, H - 0.2, '#3ee6ff', 8, 1.5, Math.PI / 2));
    const sign = m._signPlane(cfg.name, cfg.accent || '#ffc23d', Math.min(r * 1.2, 6.6), 1.25, cfg.sub || 'OCTAGON TOWER');
    const syaw = Math.atan2(-x, -z);
    sign.position.set(Math.sin(syaw) * (r * 1.2 + 0.15), 6.2, Math.cos(syaw) * (r * 1.2 + 0.15)); sign.rotation.y = syaw; g.add(sign);
    scene.add(g);
    col(x - r * 0.68, 0, z - r * 0.68, x + r * 0.68, H, z + r * 0.68);
    col(x - r * 1.0, 0, z - r * 0.46, x + r * 1.0, H, z + r * 0.46);
    col(x - r * 0.46, 0, z - r * 1.0, x + r * 0.46, H, z + r * 1.0);
    return g;
  }

  /* ═══════ ⑤ 玻璃金字塔 ═══════ */
  function buildGlassPyramid(site, cfg) {
    const { x, z } = site; const r = cfg.r || 11, H = cfg.h || 15;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.PI / 4;
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fd2e8, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.42, emissive: 0x16475c, emissiveIntensity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(r, H, 4, 1), glass); pyr.position.y = H / 2; g.add(pyr);
    // 内部发光核心
    const core = new THREE.Mesh(new THREE.ConeGeometry(r * 0.34, H * 0.62, 4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.neon || '#3ee6ff'), transparent: true, opacity: 0.75 })); core.position.y = H * 0.36; g.add(core);
    // 发光棱线（4 条斜棱 + 4 条底边）
    const edge = neonMat(cfg.neon || '#3ee6ff', 1.8);
    const corners = [[0, r], [r, 0], [0, -r], [-r, 0]];     // 局部坐标：底面四角落在 ±x / ±z 轴上
    for (let k = 0; k < 4; k++) {
      const [bx, bz] = corners[k], [b2x, b2z] = corners[(k + 1) % 4];
      g.add(new THREE.Mesh(cylBetween(V3(bx, 0.05, bz), V3(0, H, 0), 0.09, 0.09, 6), edge));
      const e2 = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(b2x - bx, b2z - bz), 0.08, 0.08), edge);
      e2.position.set((bx + b2x) / 2, 0.06, (bz + b2z) / 2); e2.rotation.y = Math.atan2(-(b2z - bz), b2x - bx); g.add(e2);
    }
    // 基座（浅色石台）+ 入口门廊
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(r * 1.55, 0.5, r * 1.55), new THREE.MeshStandardMaterial({ color: 0x8f96a0, roughness: 0.75 })); plinth.position.y = 0.25; g.add(plinth);
    const sign = m._signPlane(cfg.name, cfg.accent || '#3ee6ff', 6.2, 1.15, cfg.sub || 'GLASS PYRAMID');
    const syaw = Math.atan2(-x, -z);
    sign.position.set(Math.sin(syaw) * (r * 0.55 + 2.2), 2.6, Math.cos(syaw) * (r * 0.55 + 2.2)); sign.rotation.y = syaw; g.add(sign);
    scene.add(g);
    // 碰撞：4 层台阶式方盒（金字塔）
    const half = r * 0.71;
    for (let i = 0; i < 4; i++) {
      const hw = half * (1 - i / 4) * 0.94, y0 = (H / 4) * i, y1 = (H / 4) * (i + 1);
      col(x - hw, y0, z - hw, x + hw, y1, z + hw);
    }
    return g;
  }

  /* ═══════ ⑥ 扭转塔 ═══════ */
  function buildTwistTower(site, cfg) {
    const { x, z } = site; const w = cfg.w || 15, H = cfg.h || 42, floors = Math.max(10, Math.round(H / 2.8)), fh = H / floors;
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const tex = m._facadeTexture(cfg.color || 0x5a6a80, 4, 1, 0.32);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.34, metalness: 0.42 });
    const geos = [];
    for (let i = 0; i < floors; i++) {
      const k = 1 - i / floors * 0.16;                       // 逐层收分
      const bg = new THREE.BoxGeometry(w * k, fh * 0.97, w * k);
      bg.rotateY(i * 0.075);                                 // 逐层扭转
      bg.translate(0, (i + 0.5) * fh, 0);
      geos.push(bg);
    }
    const body = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos, false), mat); body.castShadow = true; body.receiveShadow = true; g.add(body);
    // 裙楼（方形与扭转主体不同形）
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.86, w * 0.9, 4.4, 16), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 })); pod.position.y = 2.2; g.add(pod);
    g.add(ringY(w * 0.89, 0.2, 4.45, cfg.neon || '#b86bff', 32, 1.6));
    // 塔冠：发光玻璃盒 + 斜切顶 + 天线
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 3.2, w * 1.06), new THREE.MeshStandardMaterial({ color: 0x2a4a5e, roughness: 0.15, metalness: 0.5, emissive: cfg.neon || '#b86bff', emissiveIntensity: 0.55 })); crown.position.y = H + 1.6; crown.rotation.y = floors * 0.075; g.add(crown);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 6.5, 4), new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.4, metalness: 0.65 })); roof.position.y = H + 3.2 + 3.25; roof.rotation.y = Math.PI / 4 + floors * 0.075; g.add(roof);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 8, 8), new THREE.MeshStandardMaterial({ color: 0xaab4c0, roughness: 0.3, metalness: 0.8 })); mast.position.y = H + 9.7 + 4; g.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glowMat('#ff2b3c')); beacon.position.y = H + 17.8; g.add(beacon); addFlash(beacon, w, 2.9);
    const sign = m._signPlane(cfg.name, cfg.accent || '#b86bff', 6.4, 1.2, cfg.sub || 'TWIST TOWER');
    const syaw = Math.atan2(-x, -z);
    sign.position.set(Math.sin(syaw) * (w * 0.9 + 0.2), 6.2, Math.cos(syaw) * (w * 0.9 + 0.2)); sign.rotation.y = syaw; g.add(sign);
    scene.add(g);
    // 碰撞：下段 / 中段 / 上段 3 层 AABB（随扭转取包络）
    const h0 = w * 0.72, h1 = w * 0.66, h2 = w * 0.58;
    col(x - h0, 0, z - h0, x + h0, H * 0.4, z + h0);
    col(x - h1, H * 0.4, z - h1, x + h1, H * 0.75, z + h1);
    col(x - h2, H * 0.75, z - h2, x + h2, H + 1.0, z + h2);
    return g;
  }
  const CYAN_STR = '#3ee6ff', PINK_STR = '#ff3d81';

  /* ═══════ 逐个选址 + 建造 ═══════ */
  // ① 明珠塔：离市中心最近的大净空地（v4.26：脚墩外沿约 19.3m，需 ≥19.5m 净空）
  const sTower = pickSite(19.5, { kind: 'pearlTower', anchor: [0, 0], minSep: 0 });
  if (sTower) buildPearlTower(sTower);

  // ② 三角大厦 ×3（彼此和明珠塔错开 ≥130m）
  const triCfgs = [
    { R: 13, h: 40, color: 0x5b6f8a, neon: '#3ee6ff', accent: '#3ee6ff', name: '三角大厦 · 棱镜', sub: 'PRISM TRIANGLE · 40F' },
    { R: 12, h: 31, color: 0x6a5f7c, neon: '#ff3d81', accent: '#ff3d81', name: '三角大厦 · 星芒', sub: 'STAR TRIANGLE · 31F' },
    { R: 11, h: 26, color: 0x6c6a56, neon: '#ffc23d', accent: '#ffc23d', name: '三角大厦 · 琥珀', sub: 'AMBER TRIANGLE' },
  ];
  for (const cfg of triCfgs) {
    const s = pickSite(cfg.R + 2.5, { kind: 'triangle:' + cfg.name, anchor: [0, 0], minSep: 150 });
    if (s) buildTriangleTower(s, cfg);
  }
  // ③ 圆柱塔 ×2
  const roundCfgs = [
    { r: 10.5, h: 41, color: 0x647a94, accent: '#3ee6ff', name: '圆环大厦', sub: 'THE RING · 41F' },
    { r: 9.5, h: 33, color: 0x7c6a6a, accent: '#ff7a45', name: '月轮公寓', sub: 'MOONRING RESIDENCE' },
  ];
  for (const cfg of roundCfgs) {
    const s = pickSite(cfg.r + 3, { kind: 'round:' + cfg.name, anchor: [0, 0], minSep: 140 });
    if (s) buildRoundTower(s, cfg);
  }
  // ④ 八角塔 ×2
  const octCfgs = [
    { r: 9.6, h: 36, color: 0x556a76, accent: '#ffc23d', neon: '#ffc23d', name: '八棱大厦', sub: 'OCTAGON · 36F' },
    { r: 8.6, h: 27, color: 0x6c6076, accent: '#b86bff', neon: '#b86bff', name: '八棱公寓', sub: 'OCTAGON HOMES' },
  ];
  for (const cfg of octCfgs) {
    const s = pickSite(cfg.r + 3, { kind: 'octagon:' + cfg.name, anchor: [0, 0], minSep: 140 });
    if (s) buildOctagonTower(s, cfg);
  }
  // ⑤ 玻璃金字塔 ×2
  const pyrCfgs = [
    { r: 11.5, h: 15, neon: '#3ee6ff', accent: '#3ee6ff', name: '水晶金字塔', sub: 'CRYSTAL PYRAMID · 艺术馆' },
    { r: 9, h: 12, neon: '#ffc23d', accent: '#ffc23d', name: '琥珀金字塔', sub: 'AMBER PYRAMID · 展览馆' },
  ];
  for (const cfg of pyrCfgs) {
    const s = pickSite(cfg.r + 3, { kind: 'pyramid:' + cfg.name, anchor: [0, 0], minSep: 140 });
    if (s) buildGlassPyramid(s, cfg);
  }
  // ⑥ 扭转塔 ×2
  const twistCfgs = [
    { w: 15, h: 44, color: 0x5a6a86, neon: '#b86bff', accent: '#b86bff', name: '扭转塔', sub: 'TWIST TOWER · 44F' },
    { w: 12.5, h: 33, color: 0x6a7a6a, neon: '#7dffb0', accent: '#7dffb0', name: '螺旋塔', sub: 'HELIX TOWER' },
  ];
  for (const cfg of twistCfgs) {
    const s = pickSite(cfg.w * 0.9 + 3, { kind: 'twist:' + cfg.name, anchor: [0, 0], minSep: 140 });
    if (s) buildTwistTower(s, cfg);
  }

  const api = {
    sites,
    blinkers,
    update(dt, t) {
      for (const b of blinkers) { const on = Math.sin(t * b.speed + b.phase) > -0.25; b.mesh.visible = on; }
    },
    info() { return { count: sites.length, sites: sites.map(s => ({ kind: s.kind, x: Math.round(s.x), z: Math.round(s.z), clear: Math.round(s.clear) })) }; },
    clearAt,
  };
  return api;
}
