// ════════════════════════════════════════════════════════════════════════════════
// CS3D v4.8 · 屋顶系统 3.0 —— 屋顶可达（外挂楼梯 / 观光电梯）+ 屋顶防空炮
//   ① 外挂直跑楼梯：钢结构 + 防滑钢格栅踏步 + 斜梁 + 栏杆 + 顶部平台（越过女儿墙）+ 内侧 4 级下屋顶小梯
//      物理：踏步只保留 map.colliders(noRapier)，玩家胶囊走隐形斜坡碰撞板（写入 m.rampCols，与公寓楼梯同法）
//      同时登记 m.stairZones（脚步 / 室内外音效区）
//   ② 观光电梯：玻璃井道 + 钢角柱 + 横档 + 机房 + 首层对讲/呼叫盒 + 顶部连廊（越过女儿墙）+ 内侧 4 级下屋顶小梯；
//      F 键上/下楼（瞬移，由 roofpro.js 处理交互）
//   ③ 屋顶防空炮：八边形混凝土基座 + 钢制立柱 + 双联 37mm 高射炮（独立可旋转炮塔 group）+ 弹药箱 + 沙袋 + 弹药带
//      由 roofpro.js 处理 F 键操控 / 开火 / 散步弹着点爆炸
// 所有静态件按材质合批为少量网格。由 roofs.js buildQualityRoofs 末尾调用 buildRoofAccess(m)。
// ════════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

function _h(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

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
function tg(r, tube, x, y, z, rx = 0, ry = 0) {
  const g = new THREE.TorusGeometry(r, tube, 6, 12);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry);
  g.translate(x, y, z); return g;
}
function mergeAll(list, mat, parent, shadows = true) {
  if (!list || !list.length) return null;
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const geo = BufferGeometryUtils.mergeGeometries(flat, false);
  if (!geo) return null;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = shadows; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/* 轴对齐隐形斜坡碰撞板：从 A(x,y,z) 到 B(x,y,z)，宽度 w，厚度 T2（与 map.js _buildApartmentStairs 同参数约定） */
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

export function buildRoofAccess(m) {
  const g = m.group;
  const roofs = (m._flatRoofs || []).slice();
  const stats = { stairs: 0, lifts: 0, aa: 0, beams: 0, sfail: { len: 0, gnd: 0, roof: 0, in: 0 } };
  m.roofStairs = []; m.roofLifts = []; m.aaGuns = [];
  m.rampCols = m.rampCols || []; m.stairZones = m.stairZones || [];

  const MAT = {
    steel: new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.45, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.6, metalness: 0.55 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x8d8f90, roughness: 0.92, metalness: 0.03 }),
    tread: new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.62, metalness: 0.55 }),
    edge: new THREE.MeshStandardMaterial({ color: 0xe2b63c, roughness: 0.5, metalness: 0.3, emissive: 0x4a3406, emissiveIntensity: 0.6 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x2c323a, roughness: 0.4, metalness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.26, depthWrite: false }),
    glow: new THREE.MeshStandardMaterial({ color: 0x38e8ff, roughness: 0.4, metalness: 0.2, emissive: 0x1aaaee, emissiveIntensity: 1.5 }),
    red: new THREE.MeshStandardMaterial({ color: 0xff3030, roughness: 0.4, emissive: 0xbb1010, emissiveIntensity: 1.2 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.86, metalness: 0.05 }),
    gun: new THREE.MeshStandardMaterial({ color: 0x4a5340, roughness: 0.55, metalness: 0.65 }),
    gunDark: new THREE.MeshStandardMaterial({ color: 0x22261f, roughness: 0.5, metalness: 0.75 }),
    ammo: new THREE.MeshStandardMaterial({ color: 0x6b6238, roughness: 0.7, metalness: 0.35 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xb59f74, roughness: 0.96, metalness: 0.0 }),
  };

  // 碰撞检测：矩形内 [y0,y1] 是否被占（跳过 noRapier 的踏步盒）；scanCols 为当前楼栋周边预筛后的碰撞体表（加速）
  let scanCols = [];
  const pickCols = (r) => { scanCols = m.colliders.filter((c) => !c.noRapier && c.maxX > r.x0 - 6 && c.minX < r.x1 + 6 && c.maxZ > r.z0 - 6 && c.minZ < r.z1 + 6 && c.minY < r.h + 3.2); };
  const blocked = (x0, z0, x1, z1, y0 = 0.3, y1 = 2.4, skipBelow = -1e9) => {
    for (const c of scanCols) {
      if (c.maxY <= skipBelow) continue;   // 屋顶检查时跳过女儿墙 / 矮构件（平台从它们上方越过）
      if (c.maxY <= y0 || c.minY >= y1) continue;
      if (c.maxX <= x0 || c.minX >= x1 || c.maxZ <= z0 || c.minZ >= z1) continue;
      return true;
    }
    return false;
  };
  const blockedRoof = (x0, z0, x1, z1, h) => blocked(x0, z0, x1, z1, h + 0.12, h + 2.3, h + 1.0);

  /* ───────── 侧边坐标系：wall 中心 C，切向 t，外法向 n；P(s,q) = C + t*s + n*q ───────── */
  const sidesOf = (r) => {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
    return [
      { id: 'N', Cx: cx, Cz: r.z0, tx: 1, tz: 0, nx: 0, nz: -1, len: w },
      { id: 'S', Cx: cx, Cz: r.z1, tx: -1, tz: 0, nx: 0, nz: 1, len: w },
      { id: 'W', Cx: r.x0, Cz: cz, tx: 0, tz: -1, nx: -1, nz: 0, len: d },
      { id: 'E', Cx: r.x1, Cz: cz, tx: 0, tz: 1, nx: 1, nz: 0, len: d },
    ];
  };
  const wp = (sd, s, q) => ({ x: sd.Cx + sd.tx * s + sd.nx * q, z: sd.Cz + sd.tz * s + sd.nz * q });
  const rectOf = (sd, s0, s1, q0, q1) => {
    const a = wp(sd, s0, q0), b = wp(sd, s0, q1), c = wp(sd, s1, q0), e = wp(sd, s1, q1);
    return { x0: Math.min(a.x, b.x, c.x, e.x), x1: Math.max(a.x, b.x, c.x, e.x), z0: Math.min(a.z, b.z, c.z, e.z), z1: Math.max(a.z, b.z, c.z, e.z) };
  };
  // 局部(s,q)轴对齐件 → 世界 AABB 尺寸
  const boxLocal = (sd, s0, s1, q0, q1, y0, y1) => {
    const r = rectOf(sd, s0, s1, q0, q1);
    return bg(r.x1 - r.x0, y1 - y0, r.z1 - r.z0, (r.x0 + r.x1) / 2, (y0 + y1) / 2, (r.z0 + r.z1) / 2);
  };
  const aabbAdd = (sd, s0, s1, q0, q1, y0, y1, mat = 'metal', noRap = false) => {
    const r = rectOf(sd, s0, s1, q0, q1);
    const c = m.addBox(r.x0, y0, r.z0, r.x1, y1, r.z1, mat);
    if (noRap) c.noRapier = true;
    return c;
  };

  /* 8×2 小栏杆 helpers（沿 s 方向或 q 方向的栏杆，合批用） */
  const railAlongS = (sd, s, q, y0, y1, len) => {
    const p = wp(sd, s, q);
    const gs = [];
    const alongX = Math.abs(sd.tx) > 0.5;
    gs.push(alongX ? bg(len, 0.05, 0.05, p.x, y1, p.z) : bg(0.05, 0.05, len, p.x, y1, p.z));
    gs.push(alongX ? bg(len, 0.04, 0.04, p.x, (y0 + y1) / 2, p.z) : bg(0.04, 0.04, len, p.x, (y0 + y1) / 2, p.z));
    const n = Math.max(2, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + (len * i) / n, pt = wp(sd, s + t, q);
      gs.push(bg(0.055, y1 - y0, 0.055, pt.x, (y0 + y1) / 2, pt.z));
    }
    return gs;
  };
  const railAlongQ = (sd, s, q0, q1, y0, y1) => {
    const p0 = wp(sd, s, q0), p1 = wp(sd, s, q1);
    const cx = (p0.x + p1.x) / 2, cz = (p0.z + p1.z) / 2, len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const alongX = Math.abs(sd.nx) > 0.5;
    const gs = [];
    gs.push(alongX ? bg(len, 0.05, 0.05, cx, y1, cz) : bg(0.05, 0.05, len, cx, y1, cz));
    gs.push(alongX ? bg(len, 0.04, 0.04, cx, (y0 + y1) / 2, cz) : bg(0.04, 0.04, len, cx, (y0 + y1) / 2, cz));
    const n = Math.max(2, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const q = q0 + ((q1 - q0) * i) / n, pt = wp(sd, s, q);
      gs.push(bg(0.055, y1 - y0, 0.055, pt.x, (y0 + y1) / 2, pt.z));
    }
    return gs;
  };

  /* ═════════════ ① 外挂直跑楼梯（屋顶直达） ═════════════ */
  const tryStair = (r, sd, sStart) => {
    const H = r.h + 1.06;                               // 爬升到女儿墙顶上方（女儿墙 0.9 + 压顶 0.1 + 余量）
    const NSTEP = Math.max(8, Math.ceil(H / 0.30));
    const rise = H / NSTEP, tread = 0.27, run = NSTEP * tread;
    const W = 1.45;                                     // 楼梯宽（q: 0 → W，q>0 为墙外）
    const landLen = 2.0, landIn = 1.02;                 // 平台伸入屋面 1.02m
    if (run + landLen + 0.5 > sd.len) { stats.sfail.len++; return null; }
    const s0 = sStart, s1 = s0 + run, sTop = s1, sLand = s1 + landLen;
    if (sLand > sd.len / 2 - 0.15 || s0 < -sd.len / 2 + 0.15) { stats.sfail.len++; return null; }
    // ① 墙外地面占地不被占；② 屋面越过女儿墙的区域 & 内侧下屋顶小梯区域不被占
    const gf = rectOf(sd, s0 - 0.25, sLand + 0.25, 0.04, W + 0.4);
    if (blocked(gf.x0, gf.z0, gf.x1, gf.z1, 0.35, Math.min(H - 0.5, r.h))) { stats.sfail.gnd++; return null; }
    const topR = rectOf(sd, s0 + run - 0.4, sLand + 0.2, -landIn - 0.2, W + 0.45);
    if (blockedRoof(topR.x0, topR.z0, topR.x1, topR.z1, r.h)) { stats.sfail.roof++; return null; }
    const inR = rectOf(sd, sTop + 0.35, sLand - 0.35, -landIn - 1.45, -landIn);
    if (blockedRoof(inR.x0, inR.z0, inR.x1, inR.z1, r.h)) { stats.sfail.in++; return null; }

    const G = { tread: [], steel: [], edge: [], rail: [], deck: [] };
    for (let i = 0; i < NSTEP; i++) {
      const topY = (i + 1) * rise;
      const a = s0 + i * tread, b = a + tread;
      G.tread.push(boxLocal(sd, a, b, 0.0, W, topY - 0.045, topY));
      G.edge.push(boxLocal(sd, b - 0.055, b - 0.01, 0.05, W - 0.05, topY, topY + 0.025));
      aabbAdd(sd, a, b, 0.0, W, 0, topY, 'metal', true);
    }
    // 斜梁（两侧钢弦）+ 支撑柱
    {
      const len = Math.hypot(run, H), th = Math.atan2(H, run);
      const midS = (s0 + s1) / 2, midY = H / 2;
      const alongX = Math.abs(sd.tx) > 0.5;
      for (const q of [W - 0.06, 0.06]) {
        const p = wp(sd, midS, q);
        if (alongX) G.steel.push(bg(len, 0.26, 0.1, p.x, midY, p.z, 0, 0, th * Math.sign(sd.tx)));
        else G.steel.push(bg(0.1, 0.26, len, p.x, midY, p.z, -th * Math.sign(sd.tz), 0, 0));
      }
      for (let s = s0 + 1.2; s < s1 - 0.5; s += 2.4) {
        const yy = ((s - s0) / run) * H;
        const p = wp(sd, s, W - 0.08);
        G.steel.push(bg(0.14, yy, 0.14, p.x, yy / 2, p.z));
        const p2 = wp(sd, s, 0.08);
        G.steel.push(bg(0.14, yy, 0.14, p2.x, yy / 2, p2.z));
        aabbAdd(sd, s - 0.09, s + 0.09, W - 0.2, W + 0.03, 0, yy, 'metal', true);
      }
    }
    // 楼梯外侧栏杆（沿 s，位于 q=W-0.04）
    {
      const len = Math.hypot(run, H), th = Math.atan2(H, run);
      const alongX = Math.abs(sd.tx) > 0.5;
      for (const hy of [0.55, 1.0]) {
        const p = wp(sd, (s0 + s1) / 2, W - 0.04);
        const y = H / 2 + hy;
        if (alongX) G.rail.push(bg(len, 0.05, 0.05, p.x, y, p.z, 0, 0, th * Math.sign(sd.tx)));
        else G.rail.push(bg(0.05, 0.05, len, p.x, y, p.z, -th * Math.sign(sd.tz), 0, 0));
      }
      for (let i = 0; i <= NSTEP; i += 4) {
        const s = s0 + i * tread, yy = ((s - s0) / run) * H;
        const p = wp(sd, s, W - 0.04);
        G.rail.push(bg(0.05, 1.05, 0.05, p.x, yy + 0.52, p.z));
      }
      // 楼梯靠墙侧栏杆（低护栏）
      for (const hy of [1.0]) {
        const p = wp(sd, (s0 + s1) / 2, 0.03);
        const y = H / 2 + hy;
        if (alongX) G.rail.push(bg(len, 0.045, 0.045, p.x, y, p.z, 0, 0, th * Math.sign(sd.tx)));
        else G.rail.push(bg(0.045, 0.045, len, p.x, y, p.z, -th * Math.sign(sd.tz), 0, 0));
      }
    }
    // 顶部平台（越过女儿墙）：实心结构板 + 木面 + 平台栏杆
    const yT = H;
    aabbAdd(sd, sTop, sLand, -landIn, W + 0.18, 0, yT, 'metal');
    G.steel.push(boxLocal(sd, sTop, sLand, -landIn, W + 0.18, yT - 0.14, yT));
    G.deck.push(boxLocal(sd, sTop + 0.04, sLand - 0.04, -landIn + 0.04, W + 0.12, yT, yT + 0.035));
    G.rail.push(...railAlongS(sd, (sTop + sLand) / 2, W + 0.14, yT, yT + 1.05, sLand - sTop));
    G.rail.push(...railAlongQ(sd, sLand - 0.08, -landIn, W + 0.14, yT, yT + 1.05));
    G.rail.push(...railAlongQ(sd, sTop + 0.06, -landIn, -0.02, yT, yT + 1.05));
    const pSign = wp(sd, sLand + 0.02, 0.4);
    G.edge.push(bg(0.06, 0.14, 1.2, pSign.x, yT + 0.9, pSign.z));
    // 入口地面警示条 + 立杆灯
    const pBot = wp(sd, s0 - 0.05, W / 2);
    G.edge.push(bg(Math.abs(sd.tx) > 0.5 ? 0.08 : W, 0.03, Math.abs(sd.tx) > 0.5 ? W : 0.08, pBot.x, 0.035, pBot.z));
    { const p = wp(sd, s0 - 0.35, W + 0.15); G.steel.push(bg(0.07, 2.3, 0.07, p.x, 1.15, p.z)); G.edge.push(bg(0.16, 0.16, 0.16, p.x, 2.36, p.z)); }

    // 内侧 4 级下屋顶小梯（从平台内侧 q=-landIn 降回屋面 h）
    const drop = yT - r.h, nIn = 4, rIn = drop / nIn, tIn = 0.30, runIn = nIn * tIn;
    for (let k = 0; k < nIn; k++) {
      const qa = -landIn - k * tIn, qb = qa - tIn;          // 向屋面内侧（q 变负）
      const topY = yT - (k + 1) * rIn;
      G.tread.push(boxLocal(sd, sTop + 0.35, sLand - 0.35, qb, qa, topY - 0.045, topY));
      G.edge.push(boxLocal(sd, sTop + 0.4, sLand - 0.4, qb + 0.01, qb + 0.055, topY, topY + 0.02));
      aabbAdd(sd, sTop + 0.35, sLand - 0.35, qb, qa, 0, topY, 'metal', true);
    }
    {
      const pa = wp(sd, sTop + 1.0, -landIn), pb = wp(sd, sTop + 1.0, -landIn - runIn);
      addRampCol(m, pa.x, yT + 0.02, pa.z, pb.x, r.h + 0.02, pb.z, landLen - 0.75);
    }
    // 主楼梯隐形斜坡碰撞板
    {
      const pa = wp(sd, s0, W / 2), pb = wp(sd, s1, W / 2);
      addRampCol(m, pa.x, 0.02, pa.z, pb.x, yT + 0.02, pb.z, W);
    }
    // 登记
    const botP = wp(sd, s0 - 0.9, W / 2), topP = wp(sd, sTop + 1.0, -landIn - runIn - 0.55);
    m.roofStairs.push({
      x: botP.x, z: botP.z, bottom: { x: botP.x, z: botP.z },
      top: { x: topP.x, y: r.h + 0.04, z: topP.z },
      roofTop: { x: topP.x, z: topP.z, y: r.h + 0.04 },
      h: r.h, name: r.name, side: sd.id, H: yT,
    });
    const sz = rectOf(sd, s0 - 0.5, sLand + 0.4, -landIn - runIn - 0.4, W + 0.45);
    m.stairZones.push({ x0: sz.x0, x1: sz.x1, z0: sz.z0, z1: sz.z1, y0: -0.1, y1: yT + 1.9 });

    mergeAll(G.tread, MAT.tread, g);
    mergeAll(G.steel, MAT.steel, g);
    mergeAll(G.edge, MAT.edge, g);
    mergeAll(G.rail, MAT.rail, g);
    mergeAll(G.deck, MAT.deck, g);
    stats.stairs++; stats.beams += 5;
    return true;
  };

  /* ═════════════ ② 观光电梯（玻璃井道 + 顶部连廊，直达屋顶） ═════════════ */
  const tryLift = (r, sd) => {
    const h = r.h, yT = h + 1.06, yTop = h + 3.3;
    if (sd.len < 6.4) return null;
    const SW = 2.35;                 // 井道宽（s）
    const D = 2.5;                   // 进深（q：0.05 → 2.55）
    const q0 = 0.06, q1 = q0 + D;
    const qBridgeIn = -1.35, qBridgeOut = q1 + 0.1;
    const brW = 1.7;                 // 连廊宽（s）
    const qStepEnd = qBridgeIn - 1.2; // 内侧 4 级小梯终点
    // 地面井道占地
    const gf = rectOf(sd, -SW / 2 - 0.1, SW / 2 + 0.1, 0.0, q1 + 0.15);
    if (blocked(gf.x0, gf.z0, gf.x1, gf.z1, 0.35, Math.min(3.0, h))) return null;
    // 屋顶：连廊 + 内侧小梯 + 落脚点
    const tr = rectOf(sd, -brW / 2 - 0.15, brW / 2 + 0.15, qStepEnd - 0.45, qBridgeOut + 0.05);
    if (blockedRoof(tr.x0, tr.z0, tr.x1, tr.z1, h)) return null;

    const G = { steel: [], glass: [], dark: [], concrete: [], glow: [], deck: [], rail: [], red: [] };
    // 混凝土基础 + 角柱
    G.concrete.push(boxLocal(sd, -SW / 2 - 0.12, SW / 2 + 0.12, q0 - 0.05, q1 + 0.12, 0, 0.22));
    const corners = [[-SW / 2, q0 + 0.08], [SW / 2, q0 + 0.08], [-SW / 2, q1 - 0.08], [SW / 2, q1 - 0.08]];
    for (const [cs, cq] of corners) { const p = wp(sd, cs, cq); G.steel.push(bg(0.16, yTop, 0.16, p.x, yTop / 2, p.z)); }
    // 横档（每 2m 一圈）
    for (let y = 2.0; y < yTop; y += 2.0) {
      G.steel.push(boxLocal(sd, -SW / 2, SW / 2, q0 + 0.02, q0 + 0.1, y - 0.05, y + 0.05));
      G.steel.push(boxLocal(sd, -SW / 2, SW / 2, q1 - 0.1, q1 - 0.02, y - 0.05, y + 0.05));
      G.steel.push(boxLocal(sd, -SW / 2, -SW / 2 + 0.08, q0 + 0.1, q1 - 0.1, y - 0.05, y + 0.05));
      G.steel.push(boxLocal(sd, SW / 2 - 0.08, SW / 2, q0 + 0.1, q1 - 0.1, y - 0.05, y + 0.05));
    }
    // 玻璃面板（四面）
    const gh = yTop - 1.1;
    G.glass.push(boxLocal(sd, -SW / 2 + 0.06, SW / 2 - 0.06, q0 + 0.04, q0 + 0.09, 0.5, yTop - 0.15));
    G.glass.push(boxLocal(sd, -SW / 2 + 0.06, SW / 2 - 0.06, q1 - 0.09, q1 - 0.04, 0.5, yTop - 0.15));
    G.glass.push(boxLocal(sd, -SW / 2 + 0.04, -SW / 2 + 0.09, q0 + 0.06, q1 - 0.06, 0.5, yTop - 0.15));
    G.glass.push(boxLocal(sd, SW / 2 - 0.09, SW / 2 - 0.04, q0 + 0.06, q1 - 0.06, 0.5, yTop - 0.15));
    // 机房顶盖 + 通风百叶 + 红色航空灯
    G.dark.push(boxLocal(sd, -SW / 2 - 0.08, SW / 2 + 0.08, q0 - 0.06, q1 + 0.06, yTop, yTop + 0.16));
    G.steel.push(boxLocal(sd, -SW / 2 + 0.2, SW / 2 - 0.2, q0 + 0.3, q1 - 0.3, yTop + 0.16, yTop + 0.6));
    for (let k = 0; k < 4; k++) G.dark.push(boxLocal(sd, -SW / 2 + 0.32, SW / 2 - 0.32, q0 + 0.38, q0 + 0.42, yTop + 0.2 + k * 0.1, yTop + 0.25 + k * 0.1));
    { const p = wp(sd, 0, (q0 + q1) / 2); G.red.push(bg(0.1, 0.1, 0.1, p.x, yTop + 0.72, p.z)); }
    // 首层门套（朝外一侧 q=q1）+ 呼叫盒
    G.dark.push(boxLocal(sd, -0.6, 0.6, q1 - 0.06, q1 + 0.02, 0.15, 2.35));
    G.dark.push(boxLocal(sd, -0.72, -0.58, q1 - 0.1, q1 + 0.06, 0.15, 2.45));
    G.dark.push(boxLocal(sd, 0.58, 0.72, q1 - 0.1, q1 + 0.06, 0.15, 2.45));
    G.dark.push(boxLocal(sd, -0.72, 0.72, q1 - 0.1, q1 + 0.06, 2.35, 2.5));
    G.glow.push(boxLocal(sd, 0.8, 0.98, q1 + 0.0, q1 + 0.09, 1.25, 1.55));
    G.glow.push(boxLocal(sd, -0.58, 0.58, q1 + 0.0, q1 + 0.03, 2.38, 2.43));
    G.glow.push(boxLocal(sd, -SW / 2, SW / 2, q0 + 0.09, q0 + 0.11, yT + 0.9, yT + 1.05));
    // 井道碰撞
    aabbAdd(sd, -SW / 2 - 0.1, SW / 2 + 0.1, q0 - 0.02, q1 + 0.02, 0, yTop);
    // 顶部连廊（越过女儿墙）：实心盒 + 木面 + 栏杆 + 内侧小梯
    aabbAdd(sd, -brW / 2, brW / 2, qBridgeIn, qBridgeOut, 0, yT);
    G.steel.push(boxLocal(sd, -brW / 2, brW / 2, qBridgeIn, qBridgeOut, yT - 0.14, yT));
    G.deck.push(boxLocal(sd, -brW / 2 + 0.04, brW / 2 - 0.04, qBridgeIn, qBridgeOut - 0.04, yT, yT + 0.035));
    G.rail.push(...railAlongQ(sd, -brW / 2 + 0.03, qBridgeIn, qBridgeOut - 0.1, yT, yT + 1.05));
    G.rail.push(...railAlongQ(sd, brW / 2 - 0.03, qBridgeIn, qBridgeOut - 0.1, yT, yT + 1.05));
    // 内侧 4 级小梯
    const drop = yT - h, nIn = 4, rIn = drop / nIn, tIn = 0.30, runIn = nIn * tIn;
    for (let k = 0; k < nIn; k++) {
      const qa = qBridgeIn - (k + 1) * tIn, qb = qBridgeIn - k * tIn;
      const topY = yT - (k + 1) * rIn;
      G.deck.push(boxLocal(sd, -brW / 2 + 0.08, brW / 2 - 0.08, qa, qb, topY - 0.045, topY));
      G.glow.push(boxLocal(sd, -brW / 2 + 0.1, brW / 2 - 0.1, qa + 0.01, qa + 0.035, topY + 0.005, topY + 0.022));
      aabbAdd(sd, -brW / 2 + 0.08, brW / 2 - 0.08, qa, qb, 0, topY, 'wood', true);
    }
    {
      const pa = wp(sd, 0, qBridgeIn), pb = wp(sd, 0, qBridgeIn - runIn);
      addRampCol(m, pa.x, yT + 0.02, pa.z, pb.x, h + 0.02, pb.z, brW - 0.2);
    }
    // 屋顶落脚点（小梯外 0.55m）
    const rp = wp(sd, 0, qBridgeIn - runIn - 0.6);
    const door = wp(sd, 0, q1 + 0.95);
    m.roofLifts.push({
      id: 'lift_' + m.roofLifts.length, name: r.name || '观光电梯',
      x: door.x, z: door.z, h,
      base: { x: door.x, z: door.z },
      roof: { x: rp.x, y: h + 0.06, z: rp.z },
      roofTop: { x: rp.x, z: rp.z, y: h + 0.06 },
    });
    const sz = rectOf(sd, -SW / 2 - 0.3, SW / 2 + 0.3, q0 - 0.2, q1 + 0.6);
    m.stairZones.push({ x0: sz.x0, x1: sz.x1, z0: sz.z0, z1: sz.z1, y0: -0.1, y1: 3.2 });

    mergeAll(G.steel, MAT.steel, g);
    mergeAll(G.glass, MAT.glass, g, false);
    mergeAll(G.dark, MAT.dark, g);
    mergeAll(G.concrete, MAT.concrete, g);
    mergeAll(G.glow, MAT.glow, g, false);
    mergeAll(G.deck, MAT.deck, g);
    mergeAll(G.rail, MAT.rail, g);
    mergeAll(G.red, MAT.red, g, false);
    stats.lifts++; stats.beams += 7;
    return true;
  };

  /* ═════════════ ③ 屋顶防空炮（双联 37mm 高射炮，可操控） ═════════════ */
  const addAA = (r, x, z) => {
    const h = r.h;
    const base = new THREE.Group(); base.position.set(x, h, z);
    const yaw0 = _h((r.name || '') + 'aa') % 628 / 100;   // 初始朝向（写在 pivot 上，base 不旋转，便于世界朝向对齐）
    const S = { concrete: [], steel: [], dark: [], gun: [], ammo: [], sand: [], glow: [] };
    // 八边形混凝土基座（在局部坐标建，再整体搬到 base）
    const pad = new THREE.CylinderGeometry(1.85, 2.0, 0.28, 8); pad.translate(0, 0.14, 0);
    S.concrete.push(pad);
    S.steel.push(cg(0.52, 0.6, 0.1, 16, 0, 0.33, 0));
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; S.steel.push(bg(0.1, 0.09, 0.34, Math.cos(a) * 1.72, 0.31, Math.sin(a) * 1.72, 0, -a, 0)); }
    // 弹药箱（三只）+ 黄铜弹链示意
    for (let k = 0; k < 3; k++) S.ammo.push(bg(0.62, 0.34, 0.38, -1.25 + k * 0.66, 0.45, 1.28, 0, k % 2 ? 0.12 : -0.08, 0));
    S.gun.push(bg(0.5, 0.05, 0.32, -1.25, 0.64, 1.28));
    S.gun.push(bg(0.5, 0.05, 0.32, -0.59, 0.64, 1.28));
    // 沙袋（3 层弧形掩体，位于朝外一侧 sin 正）
    for (let L = 0; L < 3; L++) {
      const n = 7 - L;
      for (let k = 0; k < n; k++) {
        const a = (k - (n - 1) / 2) * 0.3 + Math.PI / 2;
        const rad = 1.55 - L * 0.05;
        S.sand.push(bg(0.46, 0.16, 0.28, Math.cos(a) * rad, 0.36 + L * 0.155, Math.sin(a) * rad, 0, -a + Math.PI / 2, 0));
      }
    }
    // 操控位（炮尾后方）警示灯
    S.glow.push(bg(0.9, 0.03, 0.06, 0, 0.30, -0.75));
    for (const nm of Object.keys(S)) { const mm = mergeAll(S[nm], MAT[nm], base); if (mm) { mm.castShadow = true; mm.receiveShadow = true; } }
    // ── 可旋转炮塔 ──
    const pivot = new THREE.Group(); pivot.position.set(0, 0.38, 0); pivot.rotation.y = yaw0; base.add(pivot);
    const T = { steel: [], dark: [], gun: [], ammo: [], glow: [] };
    T.dark.push(cg(0.34, 0.42, 0.34, 16, 0, 0.17, 0));
    T.steel.push(cg(0.3, 0.3, 0.08, 16, 0, 0.37, 0));
    // 炮身（仰角由 tilt group 控制）
    const tilt = new THREE.Group(); tilt.position.set(0, 0.62, 0); pivot.add(tilt);
    T.gun.push(bg(0.78, 0.34, 0.6, 0, 0, 0));                       // 机匣
    T.dark.push(bg(0.52, 0.12, 0.9, 0, -0.19, 0.25));               // 座板
    T.gun.push(bg(0.56, 0.2, 0.42, 0, 0.08, -0.48));                // 炮尾
    for (const bx of [-0.21, 0.21]) {                                // 双联炮管（-Z 朝前）
      T.dark.push(cg(0.065, 0.075, 2.9, 12, bx, 0.02, -1.85, -Math.PI / 2, 0));
      T.dark.push(cg(0.1, 0.1, 0.3, 12, bx, 0.02, -3.2, -Math.PI / 2, 0));   // 制退器
      T.gun.push(cg(0.09, 0.09, 0.5, 12, bx, 0.02, -0.7, -Math.PI / 2, 0));   // 冷却套
    }
    T.gun.push(bg(0.9, 0.08, 0.12, 0, 0.02, -0.95));                 // 炮箍
    T.ammo.push(bg(0.5, 0.22, 0.34, -0.56, 0.08, 0.05));             // 左侧弹箱
    T.ammo.push(bg(0.5, 0.22, 0.34, 0.56, 0.08, 0.05));
    T.gun.push(cg(0.07, 0.07, 0.26, 12, 0.46, 0.32, 0.1));           // 瞄准镜
    T.dark.push(bg(0.14, 0.1, 0.3, 0.46, 0.24, 0.1));
    T.gun.push(bg(0.1, 0.5, 0.1, -0.42, -0.35, 0.85));               // 座椅
    T.gun.push(bg(0.52, 0.08, 0.4, -0.42, -0.62, 0.95));
    T.dark.push(bg(0.08, 0.5, 0.08, 0.42, -0.35, 0.85));
    T.dark.push(bg(0.06, 0.06, 0.3, 0.42, -0.08, 1.05));             // 双把操纵杆
    T.dark.push(bg(0.06, 0.06, 0.3, -0.42, -0.08, 1.05));
    T.glow.push(bg(0.06, 0.06, 0.06, -0.46, 0.26, 0.0));             // 侧指示灯
    for (const nm of Object.keys(T)) { const list = T[nm]; const flat = list.map((q) => (q.index ? q.toNonIndexed() : q)); const geo = BufferGeometryUtils.mergeGeometries(flat, false); const mesh = new THREE.Mesh(geo, nm === 'gun' ? MAT.gun : nm === 'dark' ? MAT.gunDark : MAT[nm]); mesh.castShadow = true; mesh.receiveShadow = true; tilt.add(mesh); }
    g.add(base);
    // 碰撞：基座（低矮，可挡子弹/站立）+ 必须落在楼面内
    m.addBox(x - 1.85, h, z - 1.85, x + 1.85, h + 0.45, z + 1.85, 'metal');
    const def = {
      x, y: h, z, h, name: r.name || '屋顶防空炮',
      yaw0, base, pivot, tilt,
      seat: { x, z, yaw: yaw0, eyeH: 1.55 },
      yaw: yaw0, elev: 0.5,
      cooldown: 0, recoil: 0,
    };
    m.aaGuns.push(def);
    stats.aa++;
    return def;
  };

  /* ═════════════ 选址：确定性排序（按楼名+坐标哈希），屋高限制 ═════════════ */
  const cands = roofs
    .filter((r) => { const w = r.x1 - r.x0, d = r.z1 - r.z0; return w >= 6.2 && d >= 6.2 && r.h >= 4.5; })
    .map((r) => ({ r, score: _h((r.name || '') + '@' + Math.round(r.x0) + ',' + Math.round(r.z0)) }))
    .sort((a, b) => a.score - b.score);

  // 先楼梯（低层 / 中层楼，h <= 12.2），最多 14 部
  for (const { r } of cands) {
    if (stats.stairs >= 16) break;
    if (r.h > 12.2) continue;
    pickCols(r);
    const sds = sidesOf(r);
    const start = _h((r.name || '') + 'sd') % 4;
    let done = false;
    for (let k = 0; k < 4 && !done; k++) {
      const sd = sds[(start + k) % 4];
      const H = r.h + 1.06, NSTEP = Math.max(8, Math.ceil(H / 0.30)), run = NSTEP * 0.27, landLen = 2.0;
      const maxS0 = sd.len / 2 - 0.15 - run - landLen, minS0 = -sd.len / 2 + 0.15;
      if (maxS0 < minS0) continue;
      const mid = (minS0 + maxS0) / 2;
      const candS = [mid, minS0, maxS0];
      for (let t = minS0; t <= maxS0; t += 0.5) candS.push(t);
      for (const s0 of candS) { if (tryStair(r, sd, s0)) { done = true; break; } }
    }
  }
  // 再电梯（高层 h >= 12.2 优先，6~12.2 楼也可作为补充），最多 10 部
  for (const hiOnly of [true, false]) {
    for (const { r } of cands) {
      if (stats.lifts >= 10) break;
      if (hiOnly ? (r.h < 12.2) : (r.h < 5.5 || r.h >= 12.2)) continue;
      pickCols(r);
      const sds = sidesOf(r);
      const start = _h((r.name || '') + 'lf') % 4;
      for (let k = 0; k < 4; k++) {
        if (tryLift(r, sds[(start + k) % 4])) break;
      }
    }
  }
  // 防空炮：屋高 >= 13 且楼面 >= 12×12 的平屋顶，最多 5 座（按哈希取楼，放置在屋面空地）
  const aaCands = roofs.filter((r) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    return r.h >= 13 && w >= 12 && d >= 12;
  }).map((r) => ({ r, score: _h((r.name || '') + 'gun') })).sort((a, b) => a.score - b.score);
  for (const { r } of aaCands) {
    if (stats.aa >= 5) break;
    pickCols(r);
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const tries = [[cx, cz], [cx + 3, cz], [cx - 3, cz], [cx, cz + 3], [cx, cz - 3], [cx + 3, cz + 3], [cx - 3, cz - 3]];
    for (const [ax, az] of tries) {
      if (ax - 2.2 < r.x0 + 0.9 || ax + 2.2 > r.x1 - 0.9 || az - 2.2 < r.z0 + 0.9 || az + 2.2 > r.z1 - 0.9) continue;
      if (blockedRoof(ax - 2.05, az - 2.05, ax + 2.05, az + 2.05, r.h)) continue;
      addAA(r, ax, az);
      break;
    }
  }
  return stats;
}
