// ═══════════════════════════════════════════════════════════════════════════
// v4.66：城市布局 7.0 —— 社区运动场 / 社区健身角 / 便民服务亭与快递柜（citylayout7.js）
//   · 复用 cityscape.makeTester 做净空校验（碰撞盒 / 载具点位 / NPC / 搜刮点 / 道路距离）
//   · 在建成区（r 90~320 · 避开机场 z<-306 / 空地 lot / 海岸）的剩余缝隙里按尺寸降级选址：
//       15m×9m → 社区篮球半场（铺装场地 + 场线 + 双篮架 + 三面围网 + 长椅 + 灯柱）
//       8m×6m  → 社区健身角（橡胶软垫 + 漫步机 / 单杠 / 太极揉轮 / 拉伸架 + 长椅 + 灯柱）
//       4.6m×3.4m 临街 → 便民服务亭 + 快递柜（临路 9.5~26m）
//   · 全部登记碰撞盒（m.addBox）与雷达矩形（type: sport / gym / kiosk）
//   · main.js 在 buildCityUpgrade 之后调用 buildCityLayout7(G.map) → map.citylayout7
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTester } from './cityscape.js';

export const CITYLAYOUT7_INFO = { name: '滨海城市布局 7.0 · 社区运动场与便民服务亭', en: 'BINHAI CITY LAYOUT 7.0', version: '4.66' };

const boxG = (w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const cylG = (rt, rb, h, seg, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx || rz) { g.rotateX(rx); g.rotateZ(rz); } g.translate(x, y, z); return g; };
const torG = (R, r, x, y, z, rx = Math.PI / 2, ry = 0) => { const g = new THREE.TorusGeometry(R, r, 8, 22); g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const merge = (arr) => { if (!arr || !arr.length) return null; const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose(); return g; };
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

export function buildCityLayout7(m) {
  const root = m.group || m.scene;
  const stats = { courts: 0, gyms: 0, kiosks: 0, hoops: 0, lockers: 0, colliders: 0, meshes: 0 };
  const col0 = m.colliders.length;
  let T;
  try { T = makeTester(m); } catch (e) { T = null; }
  if (!T) return { sites: [], stats, info: () => ({ ...stats, version: '4.66' }) };
  const grp = new THREE.Group(); grp.name = 'citylayout7'; root.add(grp);

  const M = {
    slab: new THREE.MeshStandardMaterial({ color: 0x7e848c, roughness: 0.95 }),
    court: new THREE.MeshStandardMaterial({ color: 0x2b5f7d, roughness: 0.9 }),
    court2: new THREE.MeshStandardMaterial({ color: 0xb5482e, roughness: 0.9 }),
    line: new THREE.MeshBasicMaterial({ color: 0xf2f4f6 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.98 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.4, metalness: 0.75 }),
    steelD: new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.5, metalness: 0.6 }),
    board: new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.4, metalness: 0.1 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xff7a2a, roughness: 0.35, metalness: 0.7 }),
    fence: new THREE.MeshStandardMaterial({ color: 0x35546b, roughness: 0.55, metalness: 0.45 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7d5a38, roughness: 0.82 }),
    green: new THREE.MeshStandardMaterial({ color: 0x2f7a4c, roughness: 0.8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc23a2e, roughness: 0.6 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x2a5fa8, roughness: 0.55, metalness: 0.25 }),
    kiosk: new THREE.MeshStandardMaterial({ color: 0x3d4a57, roughness: 0.55, metalness: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
    cyan: new THREE.MeshBasicMaterial({ color: 0x6fe6ff }),
    greenLed: new THREE.MeshBasicMaterial({ color: 0x6dff9a }),
  };
  const G = {};
  const push = (k, geo) => { (G[k] || (G[k] = [])).push(geo); };
  const flush = () => {
    for (const k of Object.keys(G)) {
      const g = merge(G[k]); G[k] = [];
      if (!g) continue;
      const me = new THREE.Mesh(g, M[k]); me.receiveShadow = true; grp.add(me); stats.meshes++;
    }
  };

  /* ── 选址净空：矩形区域采样 ── */
  const sites = [];
  const areaFree = (x, z, w, d) => {
    const hw = w / 2, hd = d / 2, hd2 = Math.hypot(hw, hd) + 2;
    if (z < -304) return false;                                    // 不占机场
    if (m.inIsland && !m.inIsland(x, z, hd2 + 4)) return false;
    if (m.inUgHole && m.inUgHole(x, z, hd2 + 1)) return false;
    for (const l of (m.lots || [])) if (x + hw + 2 > l.x0 && x - hw - 2 < l.x1 && z + hd + 2 > l.z0 && z - hd - 2 < l.z1) return false;
    for (const s of sites) { const need = Math.max(s.r + Math.max(hw, hd) + 5, 18); if ((s.x - x) ** 2 + (s.z - z) ** 2 < need * need) return false; }
    // 采样点：碰撞盒 / 载具 / NPC / 搜刮点
    for (let ix = -Math.floor(hw / 1.4); ix <= Math.floor(hw / 1.4); ix++) {
      for (let iz = -Math.floor(hd / 1.4); iz <= Math.floor(hd / 1.4); iz++) {
        const px = x + ix * 1.4, pz = z + iz * 1.4;
        if (!T.free(px, pz, 0.55, 0.55, 0.12, 3.0)) return false;
      }
    }
    if (!T.free(x, z, hw, hd, 0.12, 3.0)) return false;
    return true;
  };
  const hashAt = (x, z) => hash(x, z);

  /* ── ① 社区篮球半场 15×9 ── */
  const addCourt = (x, z) => {
    const W = 15, D = 9;
    push('slab', boxG(W + 1.6, 0.1, D + 1.6, x, 0.05, z));
    push('court', boxG(W, 0.12, D, x, 0.08, z));                 // 场地
    push('court2', boxG(3.2, 0.13, D - 0.3, x, 0.085, z));       // 三秒区红漆带
    push('line', boxG(W, 0.02, 0.08, x, 0.15, z - D / 2 + 0.06)); push('line', boxG(W, 0.02, 0.08, x, 0.15, z + D / 2 - 0.06));
    push('line', boxG(0.08, 0.02, D, x - W / 2 + 0.06, 0.15, z)); push('line', boxG(0.08, 0.02, D, x + W / 2 - 0.06, 0.15, z));
    push('line', boxG(0.08, 0.02, D - 0.2, x, 0.15, z));
    push('line', torG(1.8, 0.05, x, 0.16, z));
    for (const sx of [-1, 1]) {
      const hx = x + sx * (W / 2 - 0.55);
      push('steelD', boxG(0.22, 0.18, 0.22, hx, 0.15, z));
      push('metal', cylG(0.12, 0.14, 3.15, 10, hx, 1.58, z));
      push('metal', boxG(1.25, 0.12, 0.12, hx - sx * 0.55, 3.1, z));
      push('board', boxG(0.07, 1.05, 1.8, hx - sx * 1.15, 3.35, z));
      push('rim', torG(0.26, 0.035, hx - sx * 1.55, 3.05, z));
      push('line', boxG(0.05, 0.05, 0.5, hx - sx * 1.15, 2.86, z));
      push('line', boxG(0.05, 0.05, 0.5, hx - sx * 1.15, 3.84, z));
      m.addBox(hx + sx * 0.25 - 0.18 > hx - 0.18 ? hx - 0.2 : hx - 0.3, 0, z - 0.2, hx + 0.3, 3.2, z + 0.2, 'metal');
      stats.hoops++;
    }
    // 三面围网（入口在 +z 侧中部，宽 4m），碰撞按段登记
    const FH = 2.7, fy = 0.12;
    const fenceSeg = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      push('fence', boxG(len, 0.07, 0.07, mx, FH, mz, ang));
      push('fence', boxG(len, 0.07, 0.07, mx, 1.0, mz, ang));
      push('fence', boxG(len, 0.07, 0.07, mx, 1.85, mz, ang));
      const n = Math.max(1, Math.round(len / 3.2));
      for (let i = 0; i <= n; i++) { const t = i / n; push('steelD', cylG(0.07, 0.08, FH + 0.15, 8, x0 + (x1 - x0) * t, fy + (FH + 0.15) / 2, z0 + (z1 - z0) * t)); }
      const cx1 = mx + Math.cos(ang) * len / 2, sx0 = mx - Math.cos(ang) * len / 2;
      m.addBox(Math.min(x0, x1) - 0.09, 0, Math.min(z0, z1) - 0.09, Math.max(x0, x1) + 0.09, FH, Math.max(z0, z1) + 0.09, 'metal');
    };
    const X0 = x - W / 2 - 0.5, X1 = x + W / 2 + 0.5, Z0 = z - D / 2 - 0.5, Z1 = z + D / 2 + 0.5;
    fenceSeg(X0, Z0, X1, Z0); fenceSeg(X0, Z0, X0, Z1); fenceSeg(X1, Z0, X1, Z1);
    fenceSeg(X0, Z1, x - 2.2, Z1); fenceSeg(x + 2.2, Z1, X1, Z1);
    // 长椅 ×2 + 灯柱 ×2
    for (const bx of [x - 4.6, x + 4.6]) benchAt(bx, z + D / 2 + 0.9, 0);
    for (const lx of [X0 + 0.9, X1 - 0.9]) lampAt(lx, Z0 + 0.4, 0);
    sites.push({ x, z, r: 9, type: 'sport' });
    m.radarRects.push({ x0: x - W / 2 - 0.6, z0: z - D / 2 - 0.6, x1: x + W / 2 + 0.6, z1: z + D / 2 + 0.6, type: 'sport' });
    stats.courts++;
  };

  /* ── ② 社区健身角 8×6 ── */
  const addGym = (x, z) => {
    push('slab', boxG(8.8, 0.08, 6.8, x, 0.04, z));
    push('pad', boxG(8.0, 0.1, 6.0, x, 0.09, z));
    // 漫步机 ×2（左下）
    for (const gx of [x - 2.6, x - 1.5]) {
      push('metal', cylG(0.06, 0.07, 1.55, 8, gx, 0.9, z + 0.8)); push('steelD', boxG(0.09, 0.09, 0.9, gx, 1.62, z + 0.8));
      for (const s of [-1, 1]) { push('steelD', boxG(0.06, 0.7, 0.06, gx, 1.2, z + 0.8 + s * 0.35)); push('red', boxG(0.24, 0.06, 0.34, gx, 0.82, z + 0.8 + s * 0.35)); }
      m.addBox(gx - 0.3, 0, z + 0.3, gx + 0.3, 1.65, z + 1.35, 'metal');
    }
    // 单杠（上方，两根立柱 + 横杆）
    for (const s of [-1, 1]) push('metal', cylG(0.075, 0.09, 2.35, 10, x + 1.7, 1.25, z - 1.4 + s * 1.2));
    push('metal', cylG(0.05, 0.05, 2.5, 10, x + 1.7, 2.42, z - 1.4, Math.PI / 2));
    m.addBox(x + 1.55, 0, z - 2.7, x + 1.85, 2.45, z - 0.1, 'metal');
    // 太极揉推轮（右上）
    push('metal', cylG(0.07, 0.08, 1.45, 8, x + 2.7, 0.85, z + 1.2));
    for (const s of [-1, 1]) {
      push('blue', cylG(0.04, 0.04, 0.12, 8, x + 2.7 + s * 0.36, 1.35, z + 1.2, 0, Math.PI / 2));
      push('rim', torG(0.34, 0.045, x + 2.7 + s * 0.44, 1.35, z + 1.2, 0, Math.PI / 2));
    }
    m.addBox(x + 2.2, 0, z + 0.8, x + 3.2, 1.75, z + 1.6, 'metal');
    // 拉伸架（左上）
    for (const s of [-1, 1]) push('steelD', boxG(0.1, 1.9, 0.1, x - 3.1, 1.05, z - 1.2 + s * 0.7));
    for (const yy of [1.4, 1.9]) push('metal', boxG(0.07, 0.07, 1.5, x - 3.1, yy, z - 1.2));
    m.addBox(x - 3.3, 0, z - 2.1, x - 2.9, 1.95, z - 0.3, 'metal');
    // 长椅 + 灯柱 + 宣传牌
    benchAt(x + 0.2, z + 2.9, 0);
    lampAt(x - 3.9, z + 2.9, 0);
    push('steelD', boxG(0.1, 1.9, 0.1, x + 3.9, 1.05, z - 2.7)); push('glow', boxG(1.5, 0.9, 0.07, x + 3.55, 1.75, z - 2.7, 0.5));
    m.addBox(x + 3.6, 0, z - 2.95, x + 4.1, 2.2, z - 2.45, 'metal');
    sites.push({ x, z, r: 6, type: 'gym' });
    m.radarRects.push({ x0: x - 4.4, z0: z - 3.4, x1: x + 4.4, z1: z + 3.4, type: 'gym' });
    stats.gyms++;
  };

  /* ── ③ 便民服务亭 + 快递柜 4.6×3.4 ── */
  const addKiosk = (x, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const L = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    // 亭体（背面/两侧墙 + 顶 + 柜台 + 灯带）
    const K = (w, h, d, dx, y, dz, k, geoRy) => { const [px, pz] = L(dx, dz); push(k, boxG(w, h, d, px, y, pz, ry + geoRy)); };
    K(3.2, 2.5, 0.12, 0, 1.35, -1.1, 'kiosk');
    K(0.12, 2.5, 2.2, -1.54, 1.35, 0, 'kiosk'); K(0.12, 2.5, 2.2, 1.54, 1.35, 0, 'kiosk');
    K(3.5, 0.18, 2.7, 0, 2.65, 0, 'steelD');
    K(3.3, 0.28, 0.14, 0, 2.42, 1.2, 'cyan');
    K(3.0, 1.02, 0.55, 0, 0.6, 0.85, 'metal');
    K(3.1, 0.06, 0.65, 0, 1.14, 0.85, 'board');
    K(2.9, 0.05, 0.6, 0, 2.55, 0.6, 'glow');
    const [kx, kz] = L(0, -0.2);
    m.addBox(x - 1.9, 0, z - 1.55, x + 1.9, 2.75, z + 1.55, 'metal');
    // 快递柜（右侧）
    const [lx, lz] = L(2.65, 0.2);
    push('steelD', boxG(2.3, 2.05, 0.62, lx, 1.12, lz, ry));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const [dx2, dz2] = L(2.65 - 0.84 + i * 0.56, 0.53);
      push((i + j) % 5 === 0 ? 'greenLed' : 'board', boxG(0.44, 0.52, 0.05, dx2, 0.45 + j * 0.62, dz2 + 0.02 * c, ry + Math.PI / 2 * 0));
    }
    const [sx, sz] = L(2.65, 0.56);
    push('cyan', boxG(0.5, 0.3, 0.04, sx, 1.86, sz, ry));
    m.addBox(lx - 1.25, 0, lz - 0.45, lx + 1.25, 2.2, lz + 0.45, 'metal');
    m.radarRects.push({ x0: x - 4.2, z0: z - 2.4, x1: x + 4.2, z1: z + 2.4, type: 'kiosk' });
    sites.push({ x, z, r: 5, type: 'kiosk' });
    stats.kiosks++; stats.lockers++;
  };

  function benchAt(x, z, ry) { push('wood', boxG(2.2, 0.13, 0.6, x, 0.55, z)); push('wood', boxG(2.2, 0.5, 0.09, x, 0.9, z + 0.3)); push('steelD', boxG(0.12, 0.5, 0.54, x - 0.95, 0.28, z)); push('steelD', boxG(0.12, 0.5, 0.54, x + 0.95, 0.28, z)); m.addBox(x - 1.15, 0, z - 0.35, x + 1.15, 0.95, z + 0.4, 'wood'); }
  function lampAt(x, z, ry) { push('steelD', cylG(0.07, 0.11, 4.2, 8, x, 2.1, z)); push('glow', boxG(0.5, 0.16, 0.3, x, 4.26, z)); m.addBox(x - 0.14, 0, z - 0.14, x + 0.14, 4.3, z + 0.14, 'metal'); }

  /* ── 候选格网扫描（确定性哈希排序） ── */
  const cands = [];
  for (let gx = -316; gx <= 316; gx += 14) for (let gz = -300; gz <= 316; gz += 14) {
    const x = gx + (hash(gx, gz) - 0.5) * 6, z = gz + (hash(gz, gx) - 0.5) * 6;
    const r = Math.hypot(x, z);
    if (r < 88 || r > 322) continue;
    cands.push({ x, z, k: hash(gx * 1.7 + 3, gz * 2.3 - 5) });
  }
  cands.sort((a, b) => a.k - b.k);
  const MAX_COURT = 4, MAX_GYM = 6, MAX_KIOSK = 7;
  for (const c of cands) {
    if (stats.courts >= MAX_COURT && stats.gyms >= MAX_GYM && stats.kiosks >= MAX_KIOSK) break;
    const rd = T.roadDist(c.x, c.z);
    if (stats.courts < MAX_COURT && rd > 13 && areaFree(c.x, c.z, 15.4, 9.4)) { addCourt(c.x, c.z); continue; }
    if (stats.gyms < MAX_GYM && rd > 10.5 && areaFree(c.x, c.z, 8.8, 6.8)) { addGym(c.x, c.z); continue; }
    if (stats.kiosks < MAX_KIOSK && rd > 9.5 && rd < 26 && areaFree(c.x, c.z, 5.2, 3.8)) {
      // 亭面朝最近道路方向
      const ry = Math.abs(c.x) > Math.abs(c.z) ? (c.x > 0 ? -Math.PI / 2 : Math.PI / 2) : (c.z > 0 ? Math.PI : 0);
      addKiosk(c.x, c.z, ry); continue;
    }
  }
  flush();
  stats.colliders = m.colliders.length - col0;
  try { if (window.G && window.G.fast && window.G.fast.addSmallGroup) window.G.fast.addSmallGroup(grp, true); } catch (e) {}
  const api = { sites, stats, info: () => ({ ...CITYLAYOUT7_INFO, ...stats, sites: sites.length }) };
  m.citylayout7 = api;
  return api;
}
