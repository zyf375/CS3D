// ═══════════════════════════════════════════════════════════════════════════
// v3.6 天际线升级（skyline36）—— 三件事：
//   ① 星耀广场 · 环球购物中心（全新旗舰商场：可进入 · 双层挑高大厅 / 专柜 / 休息区 / 屋顶花园）
//   ② 屋顶全面精修（每栋可进入建筑：屋面地坪 + 女儿墙压顶 + 霓虹灯带 + 空调机组风机 + 水箱 +
//        通风管 + 屋顶楼梯间 + 太阳能板 + 玻璃采光顶 + 广告牌 + 高楼直升机坪 + 卫星天线）
//   ③ 高楼天桥网络（楼与楼之间的玻璃钢结构天桥：近处 8 座带室外楼梯可真正走上去，远处高楼 10 座高空连廊点缀天际线）
// 由 districts.js 在 buildServices 之后、区域归属之前调用：buildSkyline36(m, H)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { buildQualityRoofs } from './roofs.js';   // v4.2：屋顶系统 2.0（程序化屋面贴图 + 坡屋顶 + 立体屋顶结构 + 合批）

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
    // v4.1：各楼层分区专属陈设（专柜 / 超市生鲜 / 服装 / 美妆 / 收银）
    { type: 'displayCase', x: cx - 7.0, z: z0 + 8.2, rot: 0, w: 1.8, d: 0.6, h: 1.0, color: 0x3a2a4a, seed: 1 }, { type: 'displayCase', x: cx - 4.0, z: z0 + 8.2, rot: 0, w: 1.8, d: 0.6, h: 1.0, color: 0x2a3a4a, seed: 2 },
    { type: 'displayCase', x: cx + 4.0, z: z0 + 8.2, rot: 0, w: 1.8, d: 0.6, h: 1.0, color: 0x4a2a3a, seed: 3 },
    { type: 'mannequin', x: cx - 11.2, z: z0 + 8.6, rot: Math.PI / 2, color: 0xff5a9a, pants: 0x2a2f3a }, { type: 'mannequin', x: cx - 11.2, z: z0 + 10.2, rot: Math.PI / 2, color: 0x5fa8ff, pants: 0x2a2f3a },
    { type: 'mannequin', x: cx + 11.2, z: z0 + 9.4, rot: -Math.PI / 2, color: 0xffd27a, pants: 0x3a3036 },
    { type: 'freezer', x: cx - 8.4, z: z1 - 8.4, rot: 0, w: 1.7, d: 0.85 }, { type: 'freezer', x: cx - 5.4, z: z1 - 8.4, rot: 0, w: 1.7, d: 0.85 },
    { type: 'fridge', x: cx + 8.6, z: z1 - 7.0, rot: Math.PI, w: 1.3, d: 0.72, h: 2.05 }, { type: 'fridge', x: cx + 10.2, z: z1 - 7.0, rot: Math.PI, w: 1.3, d: 0.72, h: 2.05 },
    { type: 'cashReg', x: cx + (west ? -3.2 : 3.2), y: 1.36, z: cz - 4.2, rot: west ? -Math.PI / 2 : Math.PI / 2 },
    { type: 'poster', x: cx - 12.8, z: z0 + 8.4, rot: Math.PI / 2, y: 2.9, key: 'mall1', w: 3.0, h: 1.0, title: '1F 品牌专柜', text: ['美妆 · 数码 · 服饰', '新品上市 会员 9 折'], bg: '#1a0d26', accent: '#ff5ad5', emoji: '🛍' },
    { type: 'poster', x: cx + 12.8, z: z1 - 8.4, rot: -Math.PI / 2, y: 2.9, key: 'mall2', w: 3.0, h: 1.0, title: '1F 精品超市', text: ['生鲜 · 烘焙 · 日用百货', '每日现烤 新鲜直达'], bg: '#0d1a2a', accent: '#5fe6ff', emoji: '🛒' },
    { type: 'neonSign', x: cx - 7.0, z: z0 + 8.4, rot: 0, y: 3.1, w: 2.4, h: 0.42, text: 'SKYBEAUTY · 美妆', color: '#ff77e0' },
    { type: 'neonSign', x: cx - 6.0, z: z1 - 8.4, rot: Math.PI, y: 3.1, w: 2.6, h: 0.42, text: 'FRESH MARKET · 生鲜', color: '#5fe6ff' },
  ];
  m._enterableBuilding({
    x0, z0, x1, z1, h: 13.8, name: '星耀广场 · 环球购物中心', sub: 'STARLIGHT MALL · 1F 百货 / 专柜 / 超市 · 屋顶花园',
    accent, facade: 0x8e97b8, doorSide, doorPos: cz, floorColor: 0x4c4660, cornice: true, props,
    shopStyle: { floor: 'tileIvory', ceil: 'coffer', lamp: 'chandelier', light: 0xffe2f0 },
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
  // v4.1：各分区专属店员与顾客
  N(cx - 7.0, z0 + 9.2, Math.PI, '美妆专柜导购'); N(cx + 7.0, z0 + 8.4, Math.PI, '数码专柜导购'); N(cx - 11.2, z0 + 11.4, -1.2, '服装导购');
  N(cx - 6.8, z1 - 9.4, 0, '生鲜理货员'); N(cx + 8.8, z1 - 8.2, Math.PI, '超市收银员'); N(cx - 3.0, z1 - 6.2, 0.5, '挑水果的阿姨');
  N(cx + 2.4, z0 + 5.6, -0.4, '逛街的情侣'); N(cx - 2.8, cz + 1.6, 2.2, '试妆的顾客');

  // 商场门前小广场：地砖 + 花坛 + 路灯
  const H2 = H || {};
  const padFn = H2.pad;
  if (padFn) padFn(Math.min(doorX, doorX + (west ? -9 : 9)), cz - 9, Math.max(doorX, doorX + (west ? -9 : 9)), cz + 9, 0x6a6478, { y: 0.022 });
  return { x0, z0, x1, z1, cx, cz, doorSide };
}

/* ═══════════════════════ ② 屋顶全面精修 ═══════════════════════ */
function upgradeRoofs(m, H) {
  // v4.2：整体交由 roofs.js「屋顶系统 2.0」处理（旧版纯色 slab + 简单摆件已全部淘汰）
  return buildQualityRoofs(m);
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
