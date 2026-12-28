// ═══════════════════════════════════════════════════════════════════════════
// v3.6 天际线升级（skyline36）—— 三件事：
//   ① 星耀广场 · 环球购物中心（全新旗舰商场：可进入 · 双层挑高大厅 / 专柜 / 休息区 / 屋顶花园）
//   ② 屋顶全面精修（每栋可进入建筑：屋面地坪 + 女儿墙压顶 + 霓虹灯带 + 空调机组风机 + 水箱 +
//        通风管 + 屋顶楼梯间 + 太阳能板 + 玻璃采光顶 + 广告牌 + 高楼直升机坪 + 卫星天线）
//   ③ 高楼天桥网络（楼与楼之间的玻璃钢结构天桥：近处 8 座带室外楼梯可真正走上去，远处高楼 10 座高空连廊点缀天际线）
// 由 districts.js 在 buildServices 之后、区域归属之前调用：buildSkyline36(m, H)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

const _h = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const _r = (s, i) => ((_h(s + '#' + i) % 10000) / 10000);

export function buildSkyline36(m, H) {
  const mall = buildGrandMall(m, H);
  const roofs = upgradeRoofs(m, H);
  const bridges = buildSkybridges(m, H, mall);
  m.skyline36 = {
    mall: mall ? { x0: mall.x0, z0: mall.z0, x1: mall.x1, z1: mall.z1, cx: (mall.x0 + mall.x1) / 2, cz: (mall.z0 + mall.z1) / 2 } : null,
    roofs, bridges,
  };
  return m.skyline36;
}

/* ───────────── 地面层空位检查（只看地面附近的碰撞盒 + 空地 + 已有容器 / NPC 点）───────────── */
function groundFree(m, x0, z0, x1, z1, margin = 1.2) {
  for (const b of m.colliders) {
    if (b.minY > 2.6) continue;                       // 屋顶 / 高处对象不挡地面
    if (b.maxX < x0 - margin || b.minX > x1 + margin || b.maxZ < z0 - margin || b.minZ > z1 + margin) continue;
    return false;
  }
  for (const l of (m.lots || [])) if (!(l.x1 < x0 - margin || l.x0 > x1 + margin || l.z1 < z0 - margin || l.z0 > z1 + margin)) return false;
  for (const s of (m.lootSpots || [])) if (s.x > x0 - 0.8 && s.x < x1 + 0.8 && s.z > z0 - 0.8 && s.z < z1 + 0.8) return false;
  for (const s of (m.npcSpots || [])) if (s.x > x0 - 0.8 && s.x < x1 + 0.8 && s.z > z0 - 0.8 && s.z < z1 + 0.8) return false;
  return true;
}

/* ═══════════════════════ ① 星耀广场 · 环球购物中心 ═══════════════════════ */
function buildGrandMall(m, H) {
  const g = m.group;
  const W = 30, D = 22;
  // v3.6.1：自动选址 —— 先在新旧城交界环带（x 64..98 的东/西空带，避开 ±104 环城路）网格扫描，
  // 找不到再放宽到整张岛（步长 6m），按「离市中心最近」排序取第一个地面净空的地块。
  const fitsRoad = (x0, z0, x1, z1) => {
    for (const c of [-60, -30, 0, 30, 60]) {                  // 旧城 5×5 路（半宽 4）
      if (z0 < 64 && z1 > -64) { if (x0 < c + 5.2 && x1 > c - 5.2) return false; }
      if (x0 < 64 && x1 > -64) { if (z0 < c + 5.2 && z1 > c - 5.2) return false; }
    }
    for (const s of [-104, 104]) {                            // 外城环城路（99..109）
      if (x0 < s + 6.2 && x1 > s - 6.2) return false;
      if (z0 < s + 6.2 && z1 > s - 6.2) return false;
    }
    return true;
  };
  const cands = [];
  for (let x0 = -98; x0 <= -68; x0 += 3) for (let z0 = -94; z0 <= 94 - D; z0 += 4) cands.push({ x0, z0, score: Math.hypot(x0 + W / 2, z0 + D / 2) });
  for (let x0 = 65; x0 <= 69; x0 += 2) for (let z0 = -94; z0 <= 94 - D; z0 += 4) cands.push({ x0, z0, score: Math.hypot(x0 + W / 2, z0 + D / 2) });
  cands.sort((a, b) => a.score - b.score);
  let site = null;
  for (const c of cands) {
    const x0 = c.x0, z0 = c.z0, x1 = x0 + W, z1 = z0 + D;
    if (!fitsRoad(x0, z0, x1, z1)) continue;
    if (groundFree(m, x0, z0, x1, z1, 1.2)) { site = { x0, z0, x1, z1 }; break; }
  }
  if (!site) {                                               // 兜底：全岛扫描（步长 6m）
    for (let x0 = -270; x0 <= 270; x0 += 6) {
      for (let z0 = -270; z0 <= 270; z0 += 6) {
        const x1 = x0 + W, z1 = z0 + D;
        if (!fitsRoad(x0, z0, x1, z1)) continue;
        if (groundFree(m, x0, z0, x1, z1, 1.2)) { site = { x0, z0, x1, z1 }; break; }
      }
      if (site) break;
    }
  }
  if (!site) { console.warn('[skyline36] 未找到商场空地，跳过商场'); return null; }
  const { x0, z0, x1, z1 } = site;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const west = cx > 0;                      // 东侧环带 → 门朝西（朝内城）；西侧环带 → 门朝东
  const doorSide = west ? 'west' : 'east';
  const doorX = west ? x0 : x1;
  const accent = '#ff5ad5';

  // 商场主楼（精装：非粗粝 + 檐口霓虹带）
  const props = [
    // 中央中庭：环形休息区（沙发四面 + 绿植 + 展示台）
    { type: 'sofa', x: cx, z: cz - 3.2, rot: 0, color: 0xd94a8a }, { type: 'sofa', x: cx, z: cz + 3.2, rot: Math.PI, color: 0xd94a8a },
    { type: 'sofa', x: cx - 3.6, z: cz, rot: Math.PI / 2, color: 0x4a8ad9 }, { type: 'sofa', x: cx + 3.6, z: cz, rot: -Math.PI / 2, color: 0x4a8ad9 },
    { type: 'box', x: cx, z: cz, w: 2.2, h: 1.05, d: 2.2, color: 0xffd27a },
    { type: 'plant', x: cx - 5.4, z: cz - 5.4 }, { type: 'plant', x: cx + 5.4, z: cz - 5.4 }, { type: 'plant', x: cx - 5.4, z: cz + 5.4 }, { type: 'plant', x: cx + 5.4, z: cz + 5.4 },
    // 入口两侧：总服务台 + 礼宾台
    { type: 'counter', x: doorX + (west ? 3.2 : -3.2), z: cz - 4.2, w: 4.6, d: 1.0, color: 0x3a2f4a, top: 0xff9ad5 },
    { type: 'counter', x: doorX + (west ? 3.2 : -3.2), z: cz + 4.2, w: 4.6, d: 1.0, color: 0x2f3a4a, top: 0x9fd8ff },
    // 北翼：品牌专柜货架 ×6（两排）
    { type: 'shelf', x: cx - 8.5, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 }, { type: 'shelf', x: cx - 5.6, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 },
    { type: 'shelf', x: cx - 2.7, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 },
    { type: 'shelf', x: cx + 2.7, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 }, { type: 'shelf', x: cx + 5.6, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 },
    { type: 'shelf', x: cx + 8.5, z: z0 + 4.2, w: 1.0, d: 5.2, h: 2.5, rot: 0 },
    // 南翼：超市货架 ×5 + 生鲜冷柜箱
    { type: 'shelf', x: cx - 8.5, z: z1 - 4.2, w: 1.0, d: 5.2, h: 2.3, rot: 0 }, { type: 'shelf', x: cx - 5.6, z: z1 - 4.2, w: 1.0, d: 5.2, h: 2.3, rot: 0 },
    { type: 'shelf', x: cx - 2.7, z: z1 - 4.2, w: 1.0, d: 5.2, h: 2.3, rot: 0 },
    { type: 'shelf', x: cx + 5.6, z: z1 - 4.2, w: 1.0, d: 5.2, h: 2.3, rot: 0 }, { type: 'shelf', x: cx + 8.5, z: z1 - 4.2, w: 1.0, d: 5.2, h: 2.3, rot: 0 },
    { type: 'box', x: cx + 2.2, z: z1 - 6.0, w: 2.6, h: 1.5, d: 1.3, color: 0x9fd8ff }, { type: 'box', x: cx + 2.2, z: z1 - 4.2, w: 2.6, h: 1.5, d: 1.3, color: 0xffd27a },
    // 大屏 + 收银台
    { type: 'screen', x: cx, z: z0 + 1.2, rot: 0, w: 6.4, h: 2.6 }, { type: 'desk', x: cx + (west ? -9.2 : 9.2), z: cz - 7.2, rot: Math.PI / 2, color: 0x3a3226 },
  ];
  m._enterableBuilding({
    x0, z0, x1, z1, h: 13.8, name: '星耀广场 · 环球购物中心', sub: 'STARLIGHT MALL · 1F 百货 / 专柜 / 超市 · 屋顶花园',
    accent, facade: 0x8e97b8, doorSide, doorPos: cz, floorColor: 0x4c4660, cornice: true, props,
  });

  // 门头雨棚 + 巨型霓虹字 + 两侧竖幅灯箱
  const matNeon = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff77e0') });
  const matNeon2 = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5fe6ff') });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(west ? 3.4 : 3.4, 0.22, 8.0), new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.4, metalness: 0.6 }));
  canopy.position.set(doorX + (west ? -1.7 : 1.7), 4.35, cz); canopy.castShadow = true; g.add(canopy);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 7.6), matNeon);
  strip.position.set(doorX + (west ? -3.42 : 3.42), 4.23, cz); g.add(strip);
  for (const s of [-1, 1]) {   // 门柱灯箱
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x1c1a26, roughness: 0.4, metalness: 0.7 }));
    col.position.set(doorX + (west ? -3.9 : 3.9), 2.1, cz + s * 4.6); col.castShadow = true; g.add(col);
    const lt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.4, 0.52), s > 0 ? matNeon : matNeon2);
    lt.position.set(doorX + (west ? -3.9 : 3.9), 3.6, cz + s * 4.6); g.add(lt);
    m.addBox(col.position.x - 0.25, 0, col.position.z - 0.25, col.position.x + 0.25, 4.2, col.position.z + 0.25, 'metal');
  }
  // 大招牌（门头正上方）
  const sign = m._signPlane('星耀广场', accent, 11.5, 1.75, 'STARLIGHT MALL · 环球购物中心', false);
  sign.position.set(doorX + (west ? -0.12 : 0.12), 6.35, cz);
  sign.rotation.y = west ? -Math.PI / 2 : Math.PI / 2; g.add(sign);

  // 室内外搜刮容器（货架旁 / 收银台 / 保险柜 / 服务台）
  const L = (id, kind, x, z, yaw = 0) => m.lootSpots.push({ id, kind, x, z, y: 0.15, yaw, region: 'mall' });
  L('sky_mall_safe1', 'safe', cx - 13.2, cz - 9.4, 0); L('sky_mall_safe2', 'safe', cx + 13.2, cz + 9.4, Math.PI);
  L('sky_mall_vault', 'vaultsafe', cx + 13.0, cz - 9.2, -Math.PI / 2);
  L('sky_mall_tool1', 'toolbox', cx - 12.6, z0 + 2.2, Math.PI / 2); L('sky_mall_tool2', 'toolbox', cx + 12.6, z1 - 2.2, -Math.PI / 2);
  L('sky_mall_drawer1', 'drawer', cx - 6.2, cz - 8.6, 0); L('sky_mall_drawer2', 'drawer', cx + 6.2, cz + 8.6, Math.PI);
  L('sky_mall_med1', 'medcab', cx - 12.8, z0 + 8.5, Math.PI / 2); L('sky_mall_trash1', 'trash', cx + 12.8, z0 + 8.2, -Math.PI / 2); L('sky_mall_trash2', 'trash', cx - 12.6, z1 - 8.2, Math.PI / 2);

  // 商场 NPC（顾客 + 导购 + 收银员 + 保安）
  const N = (x, z, yaw, roleName) => m.npcSpots.push({ x, z, yaw, kind: 'stand', y: 0.15, roleName });
  N(cx, cz + 5.6, Math.PI, '商场导购'); N(cx - 4.2, cz - 5.2, 0.8, '顾客'); N(cx + 4.2, cz - 5.2, -0.8, '顾客');
  N(cx - 9.6, z0 + 5.2, Math.PI / 2, '专柜导购'); N(cx + 9.6, z1 - 5.2, -Math.PI / 2, '超市理货员');
  N(cx - 6.2, cz + 8.2, 0.4, '顾客'); N(cx + 6.4, cz + 8.2, -0.4, '顾客'); N(cx + 3.2, cz - 2.4, 0.1, '收银员'); N(cx - 10.4, cz - 2.0, 1.2, '商场保安');

  // 商场门前小广场：地砖 + 花坛 + 路灯
  const H2 = H || {};
  const padFn = H2.pad;
  if (padFn) padFn(Math.min(doorX, doorX + (west ? -9 : 9)), cz - 9, Math.max(doorX, doorX + (west ? -9 : 9)), cz + 9, 0x6a6478, { y: 0.022 });
  return { x0, z0, x1, z1, cx, cz, doorSide };
}

/* ═══════════════════════ ② 屋顶全面精修 ═══════════════════════ */
function upgradeRoofs(m, H) {
  const g = m.group;
  const M = {
    slab: new THREE.MeshStandardMaterial({ color: 0x3f454d, roughness: 0.96, metalness: 0.05 }),
    seam: new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.9 }),
    cap: new THREE.MeshStandardMaterial({ color: 0xaab1bb, roughness: 0.6, metalness: 0.25 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8d96a2, roughness: 0.42, metalness: 0.72 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.55, metalness: 0.55 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fe2ff, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.42, emissive: 0x1b4a63, emissiveIntensity: 0.6 }),
    solar: new THREE.MeshStandardMaterial({ color: 0x14284a, roughness: 0.2, metalness: 0.6, emissive: 0x0d2a55, emissiveIntensity: 0.45 }),
    green: new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.95 }),
    heli: new THREE.MeshStandardMaterial({ color: 0x24382c, roughness: 0.85 }),
    white: new THREE.MeshBasicMaterial({ color: 0xf2f6ff }),
  };
  const NEON = ['#3ee6ff', '#ff5ad5', '#ffb648', '#7dffb0', '#b86bff'].map(c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c) }));
  const add = (geo, mat, x, y, z, ry = 0) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(x, y, z); mm.rotation.y = ry; mm.castShadow = true; g.add(mm); return mm; };
  let count = 0, props = 0;

  for (const b of m.buildings) {
    const { x0, z0, x1, z1, h, name = 'b' } = b;
    const w = x1 - x0, d = z1 - z0;
    if (w < 4.2 || d < 4.2 || b.collapsed) continue;
    count++;
    const key = name + '@' + Math.round(x0) + ',' + Math.round(z0);
    const neon = NEON[_h(key) % NEON.length];
    const top = h + 0.03;

    // ① 屋面地坪（碎石防水层）+ 接缝压条
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), M.slab);
    slab.rotation.x = -Math.PI / 2; slab.position.set(x0 + w / 2, top, z0 + d / 2); slab.receiveShadow = true; g.add(slab);
    const seamN = Math.max(2, Math.round(w / 3.2));
    for (let i = 1; i < seamN; i++) { const mm = add(new THREE.BoxGeometry(0.06, 0.03, d - 0.5), M.seam, x0 + (w * i) / seamN, top + 0.015, z0 + d / 2); mm.castShadow = false; }

    // ② 女儿墙压顶 + 霓虹灯带（四面）
    const cop = (sx, sz, px, pz) => { add(new THREE.BoxGeometry(sx, 0.12, sz), M.cap, px, h + 0.98, pz); add(new THREE.BoxGeometry(sx * 0.92, 0.05, sz * 0.92), neon, px, h + 0.9, pz); };
    cop(w + 0.12, 0.44, x0 + w / 2, z1 - 0.14); cop(w + 0.12, 0.44, x0 + w / 2, z0 + 0.14);
    cop(0.44, d + 0.12, x0 + 0.14, z0 + d / 2); cop(0.44, d + 0.12, x1 - 0.14, z0 + d / 2);

    // ③ 空调机组（带顶部风扇格栅）—— 最多 2 台，靠角放置（内置 1.4m 内缩）
    const acN = w >= 8 && d >= 8 ? 1 + (_h(key + 'ac') % 2) : 1;
    for (let i = 0; i < acN; i++) {
      const corner = (i + _h(key + 'c')) % 4;
      const ax = (corner & 1) ? x1 - 1.9 : x0 + 1.9, az = (corner & 2) ? z1 - 1.9 : z0 + 1.9;
      if (w < 7) continue;
      const u = new THREE.Group(); u.position.set(ax, h, az); g.add(u);
      const bx = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.82, 1.1), M.metal); bx.position.y = 0.55; bx.castShadow = true; u.add(bx);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 16), M.dark); fan.position.y = 0.99; u.add(fan);
      for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 0.14), M.cap); bl.position.y = 1.02; bl.rotation.y = (k * Math.PI) / 3; u.add(bl); }
      for (const sx of [-0.6, 0.6]) for (const sz of [-0.4, 0.4]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), M.dark); lg.position.set(sx, 0.08, sz); u.add(lg); }
      m.addBox(ax - 0.78, h, az - 0.58, ax + 0.78, h + 1.02, az + 0.58, 'metal');
      props++;
    }

    // ④ 水箱（四腿 + 锥顶 + 箍带）
    if (w >= 10 && d >= 10 && _r(key, 1) > 0.35) {
      const tx = x0 + 2.4 + _r(key, 2) * (w - 4.8), tz = z0 + 2.4 + _r(key, 3) * (d - 4.8);
      const t = new THREE.Group(); t.position.set(tx, h, tz); g.add(t);
      for (const sx of [-0.55, 0.55]) for (const sz of [-0.55, 0.55]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), M.dark); lg.position.set(sx, 0.275, sz); t.add(lg); }
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.45, 18), M.metal); body.position.y = 1.28; body.castShadow = true; t.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.4, 18), M.dark); roof.position.y = 2.2; t.add(roof);
      for (const yy of [0.9, 1.5]) { const bd = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 18), M.dark); bd.position.y = yy; t.add(bd); }
      m.addBox(tx - 0.9, h, tz - 0.9, tx + 0.9, h + 2.3, tz + 0.9, 'metal');
      props++;
    }

    // ⑤ 通风管（屋顶边缘一条折管 + 两个出风口）
    if (w >= 9) {
      const vx = x0 + 3 + _r(key, 4) * Math.max(1, w - 6), vz = z0 + 1.1;
      add(new THREE.BoxGeometry(2.4, 0.36, 0.36), M.metal, vx, h + 0.32, vz);
      add(new THREE.BoxGeometry(0.4, 0.55, 0.4), M.dark, vx - 1.1, h + 0.42, vz);
      add(new THREE.BoxGeometry(0.4, 0.55, 0.4), M.dark, vx + 1.1, h + 0.42, vz);
    }

    // ⑥ 屋顶楼梯间 / 设备间（带门 + 门灯）
    if (w >= 8.4 && d >= 7.6) {
      const hx = (x1 - x0) > 12 ? x1 - 2.8 : x0 + 2.8, hz = z1 - 2.6;
      if (_r(key, 5) > 0.25) {
        add(new THREE.BoxGeometry(2.4, 2.3, 2.2), M.cap, hx, h + 1.15, hz);
        add(new THREE.BoxGeometry(2.6, 0.16, 2.4), M.dark, hx, h + 2.36, hz);
        add(new THREE.BoxGeometry(0.9, 1.9, 0.08), M.dark, hx, h + 0.98, hz + 1.12);
        add(new THREE.BoxGeometry(0.28, 0.12, 0.22), neon, hx, h + 2.12, hz + 1.15);
        m.addBox(hx - 1.2, h, hz - 1.1, hx + 1.2, h + 2.4, hz + 1.1, 'concrete');
        props++;
      }
    }

    // ⑦ 太阳能板阵（斜四十五度，3 块一排）
    if (w >= 14 && d >= 11 && _r(key, 6) > 0.3) {
      const sx0 = x0 + 3.5, sz0 = z0 + d - 3.6;
      for (let k = 0; k < 3; k++) {
        const p = add(new THREE.BoxGeometry(1.9, 0.07, 1.15), M.solar, sx0 + k * 2.15, h + 0.68, sz0);
        p.rotation.x = 0.48;
        add(new THREE.BoxGeometry(0.08, 0.62, 0.08), M.dark, sx0 + k * 2.15 - 0.6, h + 0.31, sz0);
        add(new THREE.BoxGeometry(0.08, 0.62, 0.08), M.dark, sx0 + k * 2.15 + 0.6, h + 0.31, sz0);
      }
      props++;
    }

    // ⑧ 玻璃采光顶（四棱玻璃锥 + 基座）
    if (w >= 12 && d >= 11 && _r(key, 7) > 0.42) {
      const gx = x0 + 3.8 + _r(key, 8) * (w - 7.6), gz = z0 + 3.8 + _r(key, 9) * (d - 7.6);
      add(new THREE.BoxGeometry(2.6, 0.3, 2.6), M.cap, gx, h + 0.15, gz);
      const py = new THREE.Mesh(new THREE.ConeGeometry(1.72, 1.1, 4), M.glass); py.position.set(gx, h + 0.86, gz); py.rotation.y = Math.PI / 4; g.add(py);
      props++;
    }

    // ⑨ 屋顶广告牌（较高建筑，朝向城外 / 低处方向）
    if (h >= 13 && w >= 10 && _r(key, 10) > 0.5) {
      const bx = x0 + w / 2, bz = (cxOut(x0, x1) < 0 ? z0 + 1.2 : z1 - 1.2), face = bz < (z0 + z1) / 2 ? -1 : 1;
      const bw = Math.min(w * 0.62, 7.4);
      add(new THREE.BoxGeometry(bw, 2.4, 0.16), M.dark, bx, h + 3.0, bz);
      const q = m._signPlane('NEON CITY', ['#ff5ad5', '#3ee6ff', '#ffb648', '#b86bff'][_h(key) % 4], bw - 0.4, 2.0, '', false); q.position.set(bx, h + 3.0, bz + face * 0.1); q.rotation.y = face > 0 ? 0 : Math.PI; g.add(q);
      for (const s of [-0.36, 0.36]) { add(new THREE.BoxGeometry(0.14, 1.9, 0.14), M.metal, bx + bw * s, h + 0.95, bz - face * 0.35); }
      m.addBox(bx - bw / 2, h, bz - 0.25, bx + bw / 2, h + 4.2, bz + 0.25, 'metal');
      props++;
    }

    // ⑩ 高楼直升机坪（h ≥ 26：圆盘 + 白圈 + H）
    if (h >= 26 && w >= 13 && d >= 13) {
      const px = x0 + w / 2, pz = z0 + d / 2;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.14, 28), M.heli); disc.position.set(px, h + 0.1, pz); disc.receiveShadow = true; g.add(disc);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.85, 3.15, 32), M.white); ring.rotation.x = -Math.PI / 2; ring.position.set(px, h + 0.18, pz); g.add(ring);
      add(new THREE.BoxGeometry(0.32, 0.04, 2.6), M.white, px - 0.55, h + 0.18, pz); add(new THREE.BoxGeometry(0.32, 0.04, 2.6), M.white, px + 0.55, h + 0.18, pz);
      add(new THREE.BoxGeometry(1.42, 0.04, 0.32), M.white, px, h + 0.18, pz);
      for (const a of [0, 2.09, 4.19]) add(new THREE.BoxGeometry(0.26, 0.06, 0.26), neon, px + Math.cos(a) * 3.3, h + 0.2, pz + Math.sin(a) * 3.3);
      props++;
    } else if (h >= 18 && _r(key, 11) > 0.5) {
      // 卫星天线（抛物面）
      const dx = x0 + 2.2, dz = z1 - 2.2;
      add(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 8), M.metal, dx, h + 0.65, dz);
      const dsh = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), M.cap); dsh.position.set(dx, h + 1.55, dz); dsh.rotation.set(2.2, 0.4, 0); dsh.castShadow = true; g.add(dsh);
      props++;
    }
  }
  return { buildings: count, props };
}
function cxOut(x0, x1) { return (x0 + x1) / 2; }

/* ═══════════════════════ ③ 高楼天桥网络 ═══════════════════════ */
function buildSkybridges(m, H) {
  const g = m.group;
  const mat = {
    deck: new THREE.MeshStandardMaterial({ color: 0x4a5361, roughness: 0.6, metalness: 0.35 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.42, metalness: 0.78 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fe2ff, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.34, emissive: 0x1b4a63, emissiveIntensity: 0.55, side: THREE.DoubleSide }),
    neon: new THREE.MeshBasicMaterial({ color: 0xffb648 }),
    neonC: new THREE.MeshBasicMaterial({ color: 0x3ee6ff }),
    roof: new THREE.MeshStandardMaterial({ color: 0x9fc8de, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
    step: new THREE.MeshStandardMaterial({ color: 0x7b838d, roughness: 0.8, metalness: 0.25 }),
    railM: new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.4, metalness: 0.8 }),
  };

  // 候选楼：所有可进入建筑（宽 ≥ 6 长 ≥ 6 且够高）
  const blds = m.buildings.filter(b => !b.collapsed && (b.x1 - b.x0) >= 6 && (b.z1 - b.z0) >= 6 && b.h >= 8.5);
  const pairs = [];
  for (let i = 0; i < blds.length; i++) {
    for (let j = i + 1; j < blds.length; j++) {
      const a = blds[i], b = blds[j];
      const ovZ0 = Math.max(a.z0, b.z0), ovZ1 = Math.min(a.z1, b.z1), ovX0 = Math.max(a.x0, b.x0), ovX1 = Math.min(a.x1, b.x1);
      if (ovZ1 - ovZ0 >= 2.6) {
        const gap = a.x0 > b.x0 ? a.x0 - b.x1 : b.x0 - a.x1;
        if (gap >= 2.4 && gap <= 30) pairs.push({ a: a.x0 > b.x0 ? b : a, b: a.x0 > b.x0 ? a : b, axis: 'x', gap, c: (ovZ0 + ovZ1) / 2, minH: Math.min(a.h, b.h) });
      }
      if (ovX1 - ovX0 >= 2.6) {
        const gap = a.z0 > b.z0 ? a.z0 - b.z1 : b.z0 - a.z1;
        if (gap >= 2.4 && gap <= 30) pairs.push({ a: a.z0 > b.z0 ? b : a, b: a.z0 > b.z0 ? a : b, axis: 'z', gap, c: (ovX0 + ovX1) / 2, minH: Math.min(a.h, b.h) });
      }
    }
  }
  // 桥跨中段净空检查（离开两端建筑各 0.5m 的空中不能有别的碰撞体）
  const clearSpan = (p, y) => {
    const y0 = y - 0.6, y1 = y + 3.1;
    let x0, z0, x1, z1;
    if (p.axis === 'x') { x0 = p.a.x1 + 0.2; x1 = p.b.x0 - 0.2; z0 = p.c - 1.5; z1 = p.c + 1.5; }
    else { z0 = p.a.z1 + 0.2; z1 = p.b.z0 - 0.2; x0 = p.c - 1.5; x1 = p.c + 1.5; }
    if (x1 <= x0 || z1 <= z0) return false;
    for (const b of m.colliders) {
      if (b.maxY < y0 || b.minY > y1) continue;
      if (b.maxX < x0 || b.minX > x1 || b.maxZ < z0 || b.minZ > z1) continue;
      // 端点建筑自身的碰撞盒（位于桥两端外侧）不算
      for (const own of [p.a, p.b]) {
        if (b.minX >= own.x0 - 0.05 && b.maxX <= own.x1 + 0.05 && b.minZ >= own.z0 - 0.05 && b.maxZ <= own.z1 + 0.05) continue;
      }
      return false;
    }
    return true;
  };
  pairs.sort((p, q) => p.gap - q.gap);
  const chosen = [], highChosen = [];
  const usedCnt = new Map();
  for (const p of pairs) {
    if (chosen.length >= 12) break;
    const y = 7.2;
    if (p.minH < y + 2.5 || p.gap > 16) continue;
    if ((usedCnt.get(p.a) || 0) >= 3 || (usedCnt.get(p.b) || 0) >= 3) continue;
    if (!clearSpan(p, y)) continue;
    chosen.push({ ...p, y }); usedCnt.set(p.a, (usedCnt.get(p.a) || 0) + 1); usedCnt.set(p.b, (usedCnt.get(p.b) || 0) + 1);
  }
  const tallCnt = new Map();
  for (const p of pairs) {
    if (highChosen.length >= 14) break;
    const mh = Math.min(p.a.h, p.b.h);
    if (mh < 17) continue;
    if ((tallCnt.get(p.a) || 0) >= 3 || (tallCnt.get(p.b) || 0) >= 3) continue;
    const y = Math.max(10, Math.min(18, mh - 5.2));
    if (p.gap > 30) continue;
    if (chosen.some(c => c.a === p.a && c.b === p.b)) continue;
    if (!clearSpan(p, y)) continue;
    highChosen.push({ ...p, y, high: true }); tallCnt.set(p.a, (tallCnt.get(p.a) || 0) + 1); tallCnt.set(p.b, (tallCnt.get(p.b) || 0) + 1);
  }

  let built = 0, walkable = 0;
  const makeBridge = (p, withStairs) => {
    const hor = p.axis === 'x';
    const y = p.y, half = 1.3;
    const U = (u, v) => hor ? [u, v] : [v, u];             // (沿桥方向 u, 垂直桥方向 v) → 世界 (x, z)
    const boxUV = (u0, v0, u1, v1, y0, y1, mt, shadow = true) => {
      const A = U(Math.min(u0, u1), Math.min(v0, v1)), B = U(Math.max(u0, u1), Math.max(v0, v1));
      const x0 = Math.min(A[0], B[0]), x1 = Math.max(A[0], B[0]), z0 = Math.min(A[1], B[1]), z1 = Math.max(A[1], B[1]);
      const mm = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mt);
      mm.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); mm.castShadow = shadow; mm.receiveShadow = true; g.add(mm); return mm;
    };
    const colUV = (u0, v0, u1, v1, y0, y1) => {
      const A = U(Math.min(u0, u1), Math.min(v0, v1)), B = U(Math.max(u0, u1), Math.max(v0, v1));
      m.addBox(Math.min(A[0], B[0]), y0, Math.min(A[1], B[1]), Math.max(A[0], B[0]), y1, Math.max(A[1], B[1]), 'metal');
    };
    const uS = hor ? p.a.x1 : p.a.z1, uE = hor ? p.b.x0 : p.b.z0, c = p.c, len = uE - uS;
    if (len < 1.8) return false;
    const L0 = uS - 0.5, L1 = uE + 0.5, L = L1 - L0, mid = (L0 + L1) / 2;

    // ① 桥面 + 底梁 + 边梁
    boxUV(L0, c - half, L1, c + half, y - 0.26, y + 0.04, mat.deck);
    boxUV(L0, c - half, L1, c - half + 0.22, y - 0.62, y - 0.26, mat.frame);
    boxUV(L0, c + half - 0.22, L1, c + half, y - 0.62, y - 0.26, mat.frame);
    boxUV(L0 + 0.3, c - 0.55, L1 - 0.3, c + 0.55, y - 0.34, y - 0.26, mat.frame, false);
    // ② 拱肋立柱（每 ~2.6m 一榀）+ 顶梁
    const nRib = Math.max(2, Math.round(len / 2.6));
    for (let k = 0; k <= nRib; k++) {
      const u = L0 + (L * k) / nRib;
      boxUV(u - 0.08, c - half, u + 0.08, c - half + 0.14, y, y + 2.62, mat.frame);
      boxUV(u - 0.08, c + half - 0.14, u + 0.08, c + half, y, y + 2.62, mat.frame);
      boxUV(u - 0.07, c - half, u + 0.07, c + half, y + 2.56, y + 2.68, mat.frame);
    }
    // ③ 顶部纵向檩条 + 灯带
    boxUV(L0, c - 0.06, L1, c + 0.06, y + 2.86, y + 2.94, mat.frame);
    boxUV(L0 + 0.4, c - 0.05, L1 - 0.4, c + 0.05, y + 2.5, y + 2.56, p.high ? mat.neonC : mat.neon, false);
    // ④ 玻璃双坡屋顶（两片斜玻璃）
    const wP = half + 0.22, rise = 0.34, ang = Math.atan2(rise, wP), paneL = Math.hypot(wP, rise) + 0.06;
    for (const s of [-1, 1]) {
      const geo = hor ? new THREE.BoxGeometry(L + 0.3, 0.05, paneL) : new THREE.BoxGeometry(paneL, 0.05, L + 0.3);
      const pane = new THREE.Mesh(geo, mat.roof);
      const cc = c + s * wP / 2, yy = y + 2.68 + rise - rise / 2;
      // 说明：s=+1 片中心在 v=c+wP/2，靠脊（-v 方向）抬高；s=-1 片相反
      if (hor) { pane.position.set(mid, yy, cc); pane.rotation.x = s > 0 ? ang : -ang; }
      else { pane.position.set(cc, yy, mid); pane.rotation.z = s > 0 ? ang : -ang; }
      pane.castShadow = false; g.add(pane);
    }

    // ⑤ 先试做两端室外楼梯（成功了就在对应一侧护栏留出开口）
    const openings = { '-1': [], '1': [] };       // side → [[u0,u1], ...]（开口：v = c + side*half 这侧）
    const stairOK = [];
    if (withStairs) {
      const ends = [{ b: p.a, uWall: uS, du: 1 }, { b: p.b, uWall: uE, du: -1 }];   // a 在左：出墙方向 +u；b 在右：出墙方向 -u
      for (const en of ends) {
        let done = false;
        for (const side of [1, -1]) {
          const steps = Math.round(y / 0.34); if (steps < 4) continue;
          const run = 0.34, rise = y / steps, land = 1.35;
          const vA = c + side * (half + 0.02), vB = vA + side * land, vEnd = vB + side * steps * run;
          const vLo = Math.min(vA, vEnd), vHi = Math.max(vA, vEnd);
          const wallLo = hor ? en.b.z0 : en.b.x0, wallHi = hor ? en.b.z1 : en.b.x1;
          if (vLo < wallLo + 0.05 || vHi > wallHi - 0.05) continue;
          // 地面投影（梯段在墙外 1.4m）
          const sA = hor ? [en.du < 0 ? en.uWall - 1.42 : en.uWall, vLo] : [vLo, en.du < 0 ? en.uWall - 1.42 : en.uWall];
          const sB = hor ? [en.du < 0 ? en.uWall : en.uWall + 1.42, vHi] : [vHi, en.du < 0 ? en.uWall : en.uWall + 1.42];
          if (!groundFree(m, Math.min(sA[0], sB[0]), Math.min(sA[1], sB[1]), Math.max(sA[0], sB[0]), Math.max(sA[1], sB[1]), 0.25)) continue;
          const uO0 = en.du < 0 ? en.uWall - 1.4 : en.uWall, uO1 = en.du < 0 ? en.uWall : en.uWall + 1.4;
          // 顶部平台（实心柱到桥面高度，顶面 y+0.04 与桥面平齐）
          boxUV(uO0, vA, uO1, vB, 0, y + 0.04, mat.frame);
          colUV(uO0, vA, uO1, vB, 0, y + 0.04);
          // 台阶（从平台外沿逐级下降）
          for (let i = 0; i < steps; i++) {
            const topY = y * (steps - i - 1) / steps + rise * 0.5;
            const s0 = vB + side * i * run, s1 = s0 + side * run;
            const hh = Math.min(y, rise * (steps - i));
            boxUV(uO0, s0, uO1, s1, 0, hh, mat.step);
            colUV(uO0, s0, uO1, s1, 0, hh);
          }
          // 外沿立柱扶手（平台 2 根 + 梯段 3 根，逐级降低）
          const uEdge = en.du < 0 ? uO0 + 0.06 : uO1 - 0.06;
          const post = (v, topY) => boxUV(uEdge - 0.04, v - 0.04, uEdge + 0.04, v + 0.04, topY, topY + 1.0, mat.railM);
          post((vA + vB) / 2, y + 0.04); post(vB + side * 0.05, y + 0.04);
          for (let i = 0; i < steps; i += Math.max(1, Math.floor(steps / 3))) post(vB + side * (i + 0.5) * run, Math.min(y, rise * (steps - i)));
          // 平台外侧横杆
          boxUV(uEdge - 0.04, vA, uEdge + 0.04, vB, y + 1.0, y + 1.08, mat.railM);
          // 开口：桥侧护栏（v = c + side*half 那侧）在 u∈[max(L0,uO0), min(L1,uO1)] 断开
          openings[String(side)].push([Math.min(uO0, uO1), Math.max(uO0, uO1)]);
          stairOK.push({ side, en: en.du });
          done = true; break;
        }
        if (!done) stairOK.push(null);
      }
    }

    // ⑥ 玻璃护栏 + 钢扶手（按开口切段）+ 碰撞
    const railSegs = (side, ua, ub) => {
      // ua..ub 区间去掉 openings[side] 后剩下的连续段
      let segs = [[ua, ub]];
      for (const [o0, o1] of openings[String(side)]) {
        const out = [];
        for (const [a0, a1] of segs) {
          if (o1 <= a0 || o0 >= a1) { out.push([a0, a1]); continue; }
          if (o0 > a0) out.push([a0, o0]);
          if (o1 < a1) out.push([o1, a1]);
        }
        segs = out;
      }
      const v0 = side > 0 ? c + half - 0.09 : c - half + 0.02, v1 = v0 + 0.07;
      const vr0 = side > 0 ? c + half - 0.11 : c - half, vr1 = vr0 + 0.11;
      for (const [a0, a1] of segs) {
        if (a1 - a0 < 0.12) continue;
        boxUV(a0, v0, a1, v1, y + 0.04, y + 1.0, mat.glass, false);
        boxUV(a0, vr0, a1, vr1, y + 1.0, y + 1.08, mat.frame);
        colUV(a0, vr0, a1, vr1, y + 0.04, y + 1.08);
      }
    };
    railSegs(-1, L0, L1); railSegs(1, L0, L1);
    // 桥面碰撞
    colUV(L0, c - half, L1, c + half, y - 0.26, y + 0.04);
    // 两端楼体入口门洞装饰（玻璃门框）
    for (const side of [-1, 1]) {
      const v0 = side > 0 ? c + half - 0.09 : c - half + 0.02;
      boxUV(L0, v0, uS, v0 + 0.07, y + 0.04, y + 2.5, mat.glass, false);
      boxUV(uE, v0, L1, v0 + 0.07, y + 0.04, y + 2.5, mat.glass, false);
    }

    m.skybridges = m.skybridges || [];
    const A = U(Math.min(L0, L1), c - half), B = U(Math.max(L0, L1), c + half);
    m.skybridges.push({ axis: p.axis, x0: Math.min(A[0], B[0]), x1: Math.max(A[0], B[0]), z0: Math.min(A[1], B[1]), z1: Math.max(A[1], B[1]), y, high: !!p.high, stairs: withStairs, a: p.a.name, b: p.b.name });
    return true;
  };
  for (const p of chosen) { if (makeBridge(p, true)) { built++; walkable++; } }
  for (const p of highChosen) { if (makeBridge(p, false)) built++; }
  return { total: built, walkable, high: highChosen.length };
}
