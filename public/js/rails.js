// ═══════════════════════════════════════════════════════════════════════════
// v4.17：列车乘坐系统（RailsSystem）
//   · 全部列车都可乘坐：地铁 1 号线（B2 · 南北 · 青）/ 2 号线（B2 · 东西 · 橙）—— 站台候车 → F 上车 → 到站 F 下车
//   · 地面：外城环城路（±104）环形轨道 —— 有轨电车 T1「霓虹环线」（顺时针 · 现代低地板双节电车）
//                                        + 复古蒸汽观光火车 S1「星港号」（逆时针 · 蒸汽机车 + 煤水车 + 2 节敞开客车厢）
//     沿环城路 4 座站台：北站 (0,-104) / 东站 (104,0) / 南站 (0,104) / 西站 (-104,0)（自动选址，不压建筑）
//   · 乘车：列车停稳时靠近站台 / 车厢按 F 上车（玩家位置由列车驱动，可自由转头观察）
//          到站停稳后按 F 下车回到站台；行驶途中按 F 会提示「到站后再下车」
//   · 主循环顺序：G.rails.update(dt,t) 在 G.player.update 之前（电车 / 蒸汽火车推进 + 玩家位置由 rideWorld 计算）
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const LOOP_HALF = 104;          // 外城环城路中心线（±104）
const CORNER_R = 13;            // 环线转弯半径（路口内圆角）
const GAUGE = 0.76;             // 轨道半轨距
const B2_Y = -10.0;             // 地铁站台地面高度
const TR_GRP_Y = -10.3;         // 地铁列车组 y（UNDERGROUND UG_Y.B2T）
const METRO_CAR_STEP = 4.8;     // 地铁 3 节车厢间距（4.6 + 0.2）

const METRO_LINES = [
  { id: 'M1', trainIdx: 0, axis: 'z', name: '地铁 1 号线「霓虹线」', color: '#3ee6ff', stations: ['北终点站', '北站', '中央站', '南站', '南终点站'] },
  { id: 'M2', trainIdx: 1, axis: 'x', name: '地铁 2 号线「琥珀线」', color: '#ffb648', stations: ['西终点站', '西站', '中央站', '东站', '东终点站'] },
];
const LOOP_STOP_DEFS = [
  { key: 'N', name: '北站', sub: 'NORTH · 环城路北', tx: 0, tz: -LOOP_HALF },
  { key: 'E', name: '东站', sub: 'EAST · 环城路东', tx: LOOP_HALF, tz: 0 },
  { key: 'S', name: '南站', sub: 'SOUTH · 环城路南', tx: 0, tz: LOOP_HALF },
  { key: 'W', name: '西站', sub: 'WEST · 环城路西', tx: -LOOP_HALF, tz: 0 },
];

const _v3 = new THREE.Vector3();
const _DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ═══════════════════ 几何合批辅助（按材质合并） ═══════════════════ */
class GeoBag {
  constructor() { this.b = new Map(); }
  add(mat, g) { let a = this.b.get(mat); if (!a) this.b.set(mat, a = []); a.push(g); return this; }
  box(mat, w, h, d, x, y, z, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z); return this.add(mat, g);
  }
  cyl(mat, rt, rb, h, seg, x, y, z, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z); return this.add(mat, g);
  }
  sph(mat, r, x, y, z, ws = 14, hs = 10, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); g.translate(x, y, z); return this.add(mat, g);
  }
  build(name = 'mesh', mats = null) {
    const grp = new THREE.Group(); grp.name = name;
    for (const [matKey, geos] of this.b) {
      const mat = (mats && mats[matKey]) || matKey;           // v4.17 修复：bag 存的是材质「键名」（如 'bodyW'），必须换成 makeMats() 里的真实 THREE.Material，否则渲染器因 material.visible 未定义整批跳过 → 车体不显示
      const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.matrixAutoUpdate = false; mesh.updateMatrix(); grp.add(mesh);
    }
    grp.userData.bag = this.b.size;
    return grp;
  }
}

/* ═══════════════════ 车体材质工厂 ═══════════════════ */
function makeMats() {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const E = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c) });
  return {
    bodyW: S({ color: 0xe6ecf2, roughness: 0.34, metalness: 0.52 }),
    bodyC: S({ color: 0x1b5f78, roughness: 0.4, metalness: 0.5 }),
    gray: S({ color: 0x7e8996, roughness: 0.55, metalness: 0.55 }),
    dark: S({ color: 0x15191f, roughness: 0.72, metalness: 0.35 }),
    glass: S({ color: 0x12324a, roughness: 0.12, metalness: 0.35, emissive: 0x9fd8ff, emissiveIntensity: 0.55 }),
    neonC: E(0x3ee6ff),
    neonW: E(0xfff1c8),
    redL: E(0xff2f2f),
    black: S({ color: 0x1a1c20, roughness: 0.5, metalness: 0.55 }),
    black2: S({ color: 0x26282e, roughness: 0.62, metalness: 0.4 }),
    brass: S({ color: 0xd8a63e, roughness: 0.28, metalness: 0.92, emissive: 0x6b4a10, emissiveIntensity: 0.4 }),
    maroon: S({ color: 0x76242a, roughness: 0.48, metalness: 0.32 }),
    wood: S({ color: 0x9a6a3c, roughness: 0.72, metalness: 0.06 }),
    coal: S({ color: 0x0e0f12, roughness: 0.92, metalness: 0.05 }),
    steel: S({ color: 0x9aa3ad, roughness: 0.3, metalness: 0.85 }),
    red: S({ color: 0xb3262c, roughness: 0.45, metalness: 0.35 }),
    winW: S({ color: 0x3a2a16, emissive: 0xffd08a, emissiveIntensity: 1.35, roughness: 0.4 }),
  };
}

/* ═══════════════════ 现代有轨电车 T1「霓虹环线」（长约 18.4m · 宽 2.5m） ═══════════════════ */
function buildTramModel(mats, signTex) {
  const g = new GeoBag();
  const L = 18.4, W = 2.5;
  g.box('bodyW', W, 1.15, L, 0, 1.02, 0);                         // 下部车体
  g.box('dark', W - 0.08, 0.32, L, 0, 0.4, 0);                    // 底裙
  g.box('bodyC', W - 0.04, 1.06, L - 0.3, 0, 2.16, 0);            // 窗带上部
  g.box('neonC', W + 0.04, 0.15, L - 0.1, 0, 1.56, 0);            // 腰线灯带
  g.box('neonC', W + 0.04, 0.05, L - 0.4, 0, 1.66, 0);
  g.box('gray', W - 0.2, 0.26, L - 0.2, 0, 2.82, 0);              // 车顶
  for (const rz of [-5.0, 5.0]) g.box('gray', 1.45, 0.3, 2.4, 0, 3.08, rz);   // 空调机组
  // 侧窗（每侧 8 扇 · 发光）
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const z = -7.35 + k * 2.1;
      g.box('glass', 0.05, 0.72, 1.5, sx * (W / 2 - 0.02), 2.2, z);
    }
    // 3 扇塞拉门
    for (const z of [-6.1, 0, 6.1]) {
      g.box('dark', 0.06, 2.3, 1.45, sx * (W / 2 + 0.01), 1.72, z);
      g.box('glass', 0.075, 0.86, 0.52, sx * (W / 2 + 0.012), 2.2, z - 0.33);
      g.box('glass', 0.075, 0.86, 0.52, sx * (W / 2 + 0.012), 2.2, z + 0.33);
      g.box('neonC', 0.08, 0.1, 0.12, sx * (W / 2 + 0.016), 2.96, z);         // 门灯
    }
  }
  // 车头（+z 端）：流线鼻 + 风挡 + 前灯 + 线路牌
  g.box('bodyW', W - 0.1, 1.15, 0.9, 0, 1.02, L / 2 + 0.35, { rx: 0.16 });
  g.box('bodyC', W - 0.2, 1.0, 0.55, 0, 2.12, L / 2 + 0.28, { rx: -0.32 });
  g.box('glass', W - 0.5, 0.9, 0.07, 0, 2.12, L / 2 + 0.58, { rx: -0.32 });
  g.box('dark', W - 0.3, 0.4, 0.28, 0, 0.5, L / 2 + 0.5);
  for (const sx of [-0.78, 0.78]) { g.box('neonW', 0.36, 0.14, 0.06, sx, 0.98, L / 2 + 0.82); g.box('neonC', 0.1, 0.1, 0.05, sx * 0.55, 0.98, L / 2 + 0.83); }
  g.box('neonC', W - 0.6, 0.07, 0.05, 0, 2.92, L / 2 + 0.28, { rx: -0.32 });
  // 车尾（-z 端）
  g.box('bodyW', W - 0.1, 1.15, 0.9, 0, 1.02, -L / 2 - 0.35, { rx: -0.16 });
  g.box('bodyC', W - 0.2, 1.0, 0.55, 0, 2.12, -L / 2 - 0.28, { rx: 0.32 });
  g.box('glass', W - 0.5, 0.86, 0.07, 0, 2.12, -L / 2 - 0.58, { rx: 0.32 });
  g.box('dark', W - 0.3, 0.4, 0.28, 0, 0.5, -L / 2 - 0.5);
  for (const sx of [-0.78, 0.78]) g.box('redL', 0.36, 0.14, 0.06, sx, 0.98, -L / 2 - 0.82);
  // 转向架 + 轮
  for (const bz of [-6.3, 6.3]) {
    g.box('dark', W - 0.5, 0.34, 2.3, 0, 0.3, bz);
    for (const dz of [-0.72, 0.72]) for (const sx of [-1, 1]) g.cyl('steel', 0.33, 0.33, 0.16, 14, sx * 1.02, 0.33, bz + dz, { rz: Math.PI / 2 });
  }
  // 受电弓（车顶中段 · 菱形 + 横杆）
  g.box('dark', 1.3, 0.06, 1.5, 0, 2.98, 0);
  g.box('steel', 0.07, 0.07, 1.55, -0.32, 3.35, 0, { rx: 0.9 }); g.box('steel', 0.07, 0.07, 1.55, 0.32, 3.35, 0, { rx: 0.9 });
  g.box('steel', 0.07, 0.07, 1.3, -0.32, 4.08, 2.06, { rx: 2.25 }); g.box('steel', 0.07, 0.07, 1.3, 0.32, 4.08, 2.06, { rx: 2.25 });
  g.box('brass', 1.55, 0.07, 0.16, 0, 4.42, 2.5);
  g.box('neonC', 0.1, 0.1, 0.1, 0, 4.42, 2.5);
  const grp = g.build('tram', mats);
  if (signTex) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.42), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, depthWrite: false }));
    p.position.set(0, 2.62, -L / 2 - 0.62); p.rotation.y = Math.PI; grp.add(p);
    const p2 = p.clone(); p2.position.set(0, 2.7, L / 2 + 0.9); p2.rotation.set(-0.32, 0, 0); grp.add(p2);
  }
  grp.userData.len = L;
  return grp;
}

/* ═══════════════════ 复古蒸汽机车 S1「星港号」：机车 / 煤水车 / 敞开客车厢 ═══════════════════ */
function buildSteamLoco(mats) {
  const g = new GeoBag();
  // 锅炉（沿 +z 横放）+ 黄铜箍
  g.cyl('black', 1.05, 1.05, 4.9, 18, 0, 2.15, 0.55, { rx: Math.PI / 2 });
  for (const bz of [-0.9, 0.5, 1.85]) g.cyl('brass', 1.075, 1.075, 0.14, 18, 0, 2.15, bz, { rx: Math.PI / 2 });
  g.cyl('black2', 1.1, 1.1, 0.5, 18, 0, 2.15, 3.22, { rx: Math.PI / 2 });       // 烟箱
  g.cyl('dark', 0.86, 0.86, 0.1, 18, 0, 2.15, 3.5, { rx: Math.PI / 2 });        // 烟箱门
  g.cyl('dark', 0.2, 0.24, 0.1, 10, 0, 2.62, 3.56, { rx: Math.PI / 2 });
  // 烟囱 + 汽包 + 沙箱
  g.cyl('black', 0.33, 0.42, 1.35, 12, 0, 3.72, 2.5);
  g.cyl('brass', 0.5, 0.36, 0.2, 12, 0, 4.43, 2.5);
  g.cyl('brass', 0.44, 0.5, 0.72, 12, 0, 3.42, 0.85);
  g.sph('brass', 0.44, 0, 3.78, 0.85, 12, 8, 1, 0.6, 1);
  g.cyl('black', 0.3, 0.36, 0.5, 10, 0, 3.42, -0.35);
  // 司机室
  g.box('black2', 2.35, 2.35, 2.15, 0, 2.1, -1.8);
  g.box('black', 2.55, 0.16, 2.5, 0, 3.36, -1.8);
  g.box('brass', 2.45, 0.1, 2.2, 0, 3.24, -1.8);
  for (const sx of [-1, 1]) {
    g.box('winW', 0.06, 0.72, 0.95, sx * 1.18, 2.62, -1.5);
    g.box('brass', 0.07, 0.08, 1.05, sx * 1.19, 2.24, -1.5);
  }
  g.box('winW', 1.5, 0.66, 0.06, 0, 2.58, -0.7);                 // 前窗（看锅炉）
  g.box('winW', 1.1, 0.56, 0.06, 0, 2.62, -2.89);
  // 排障器（红色）+ 缓冲梁 + 缓冲器
  g.box('red', 2.5, 0.34, 0.2, 0, 1.02, 3.62);
  g.box('red', 2.0, 0.12, 0.95, 0, 0.78, 4.02, { rx: 0.52 });
  for (const sx of [-0.82, 0.82]) g.cyl('steel', 0.15, 0.15, 0.36, 10, sx, 1.02, 3.9, { rx: Math.PI / 2 });
  // 前照灯（暖光）
  g.box('brass', 0.46, 0.46, 0.34, 0, 3.38, 3.32);
  g.sph('winW', 0.2, 0, 3.38, 3.5, 10, 8);
  // 走台板
  g.box('dark', 2.55, 0.1, 5.3, 0, 1.16, 0.6);
  // 动轮（3 对大红轮）+ 连杆 + 导轮
  for (const sx of [-1, 1]) {
    for (const wz of [1.25, 0.0, -1.25]) {
      g.cyl('red', 0.84, 0.84, 0.17, 18, sx * 0.96, 0.84, wz, { rz: Math.PI / 2 });
      g.cyl('steel', 0.3, 0.3, 0.2, 12, sx * 0.96, 0.84, wz, { rz: Math.PI / 2 });
    }
    g.box('steel', 0.09, 0.15, 3.1, sx * 1.1, 0.84, 0.0);          // 连杆
    g.box('steel', 0.09, 0.12, 1.6, sx * 1.12, 1.02, 1.2);         // 活塞连杆
    g.cyl('steel', 0.42, 0.42, 0.14, 14, sx * 0.96, 0.46, 2.95, { rz: Math.PI / 2 });
    g.cyl('black', 0.2, 0.2, 0.9, 10, sx * 1.28, 1.52, 2.7, { rx: Math.PI / 2 });   // 汽缸
  }
  const grp = g.build('steamLoco', mats);
  grp.userData.chimney = new THREE.Vector3(0, 4.6, 2.5);
  return grp;
}
function buildSteamTender(mats) {
  const g = new GeoBag();
  g.box('dark', 2.3, 0.34, 4.3, 0, 1.02, 0);
  g.box('black2', 2.25, 1.45, 3.85, 0, 1.9, 0);
  g.box('brass', 2.3, 0.1, 3.9, 0, 2.64, 0);
  for (let i = 0; i < 9; i++) g.sph('coal', 0.34 + (i % 3) * 0.08, -0.7 + (i % 3) * 0.7, 2.72 + (i % 2) * 0.14, -1.2 + Math.floor(i / 3) * 1.1, 8, 6, 1, 0.7, 1);
  for (const sx of [-1, 1]) for (const wz of [-1.25, 1.25]) g.cyl('steel', 0.46, 0.46, 0.16, 14, sx * 0.96, 0.46, wz, { rz: Math.PI / 2 });
  g.box('red', 2.2, 0.26, 0.14, 0, 1.0, -2.2);
  return g.build('steamTender', mats);
}
function buildSteamCoach(mats) {
  const g = new GeoBag();
  g.box('dark', 2.35, 0.36, 6.5, 0, 0.88, 0);
  g.box('wood', 2.55, 0.2, 6.5, 0, 1.16, 0);                      // 地板
  // 侧裙板（酒红 + 黄铜腰线）
  for (const sx of [-1, 1]) {
    g.box('maroon', 0.1, 0.72, 6.3, sx * 1.22, 1.62, 0);
    g.box('brass', 0.13, 0.08, 6.34, sx * 1.22, 2.0, 0);
    g.box('brass', 0.11, 0.06, 6.34, sx * 1.22, 1.26, 0);
  }
  // 立柱（每侧 4 根）+ 车顶
  for (const sx of [-1, 1]) for (const pz of [-3.05, -1.02, 1.02, 3.05]) g.box('maroon', 0.14, 2.15, 0.14, sx * 1.2, 2.28, pz);
  g.box('maroon', 2.85, 0.14, 6.9, 0, 3.4, 0);
  g.box('black2', 1.2, 0.16, 6.9, 0, 3.54, 0);                    // 屋脊
  g.box('brass', 2.95, 0.06, 6.96, 0, 3.32, 0);
  // 长椅（2 排面对面）+ 靠背
  for (const bz of [-1.65, 1.65]) {
    g.box('wood', 2.0, 0.14, 0.6, 0, 1.78, bz);
    g.box('wood', 2.0, 0.55, 0.1, 0, 2.08, bz + Math.sign(bz) * 0.34);
  }
  // 顶灯（暖光）
  g.sph('winW', 0.2, 0, 3.14, 0, 10, 8, 1, 1.15, 1);
  g.cyl('brass', 0.14, 0.2, 0.14, 10, 0, 3.32, 0);
  g.sph('winW', 0.1, 0, 3.1, -2.2, 8, 6); g.sph('winW', 0.1, 0, 3.1, 2.2, 8, 6);
  // 轮
  for (const sx of [-1, 1]) for (const wz of [-2.1, 2.1]) g.cyl('steel', 0.4, 0.4, 0.15, 14, sx * 0.96, 0.4, wz, { rz: Math.PI / 2 });
  // 端部栏杆
  for (const ez of [-3.28, 3.28]) {
    g.box('brass', 2.4, 0.06, 0.06, 0, 2.08, ez);
    for (const sx of [-1.15, 0, 1.15]) g.box('brass', 0.06, 0.9, 0.06, sx, 1.66, ez);
  }
  return g.build('steamCoach', mats);
}

/* ═══════════════════════════════════════════════════════════════════════════
 *  RailsSystem —— 列车乘坐系统
 * ═══════════════════════════════════════════════════════════════════════════ */
export class RailsSystem {
  constructor({ scene, map, player, hud, sfx, physics, effects }) {
    this.scene = scene; this.map = map; this.player = player; this.hud = hud; this.sfx = sfx; this.physics = physics; this.effects = effects;
    this.initialized = false;
    this.metro = [];               // 地铁线路（包装 map.subway.trains）
    this.loops = [];               // 环线列车（有轨电车 / 蒸汽火车）
    this.stops = [];               // 环线站台
    this.parts = [];               // 蒸汽火车各段
    this._smokeT = 0; this._t = 0;
    this.stats = { boarded: 0, exits: 0, metroRides: 0, tramRides: 0, steamRides: 0 };
    this.sites = { loopLen: 0, platforms: 0, stops: 0 };
  }

  init() {
    if (this.initialized) return;
    const m = this.map, sub = m.subway;
    if (sub && sub.trains) {
      for (const ln of METRO_LINES) {
        const tr = sub.trains[ln.trainIdx];
        if (!tr) continue;
        tr.dwell = tr.dwell || 3.0;
        this.metro.push({ ...ln, train: tr, stopsS: tr.stops });
      }
    }
    this._buildLoopPath();
    this._buildTrackVisual();
    this._buildLoopStops();
    this._buildLoopTrains();
    this.initialized = true;
    m.rails = this;
  }

  /* ───────────── 环线路径（方形圆角 · 顺时针 A→B→C→D）───────────── */
  _buildLoopPath() {
    const H = LOOP_HALF, R = CORNER_R;
    const corners = [[H, -H], [H, H], [-H, H], [-H, -H]];
    const pts = [];
    for (let k = 0; k < 4; k++) {
      const [cx, cz] = corners[k];
      const sx = Math.sign(cx), sz = Math.sign(cz);
      const ox = cx - R * sx, oz = cz - R * sz;
      const a0 = (-90 + k * 90) * _DEG;
      const N = 10;
      for (let i = 0; i <= N; i++) { const a = a0 + (i / N) * 90 * _DEG; pts.push([ox + Math.cos(a) * R, oz + Math.sin(a) * R]); }
    }
    this._px = pts.map(p => p[0]); this._pz = pts.map(p => p[1]);
    const cum = [0]; const n = pts.length;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    this._cum = cum; this._L = cum[n];
    this.sites.loopLen = +this._L.toFixed(1);
  }
  posAt(s) {
    const L = this._L; s = ((s % L) + L) % L;
    const cum = this._cum; let lo = 0, hi = this._px.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid - 1; }
    const i = lo, j = (i + 1) % this._px.length;
    const seg = cum[i + 1] - cum[i] || 1e-6, f = (s - cum[i]) / seg;
    const x0 = this._px[i], z0 = this._pz[i], x1 = this._px[j], z1 = this._pz[j];
    const dx = (x1 - x0) / seg, dz = (z1 - z0) / seg;
    return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, dx, dz, yaw: Math.atan2(dx, dz) };
  }
  _nearestS(tx, tz) {
    let best = 0, bd = 1e9;
    for (let i = 0; i <= 200; i++) { const s = this._L * i / 200, p = this.posAt(s), d = (p.x - tx) ** 2 + (p.z - tz) ** 2; if (d < bd) { bd = d; best = s; } }
    return { s: best, d: Math.sqrt(bd) };
  }

  /* ───────────── 轨道视觉（路基 + 两条钢轨 + 夜光道钉）───────────── */
  _buildTrackVisual() {
    const grp = new THREE.Group(); grp.name = 'tramTrack';
    const matBase = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.86, metalness: 0.15 });
    const matRail = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.26, metalness: 0.92, emissive: 0x0c1216, emissiveIntensity: 0.5 });
    const matGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#3ee6ff') });
    const bases = [], rails = [], glows = [];
    const n = this._px.length;
    const STEP = 1.6;
    const total = Math.floor(this._L / STEP);
    for (let i = 0; i < total; i++) {
      const s0 = i * STEP, s1 = s0 + STEP + 0.12;
      const a = this.posAt(s0), b = this.posAt(s1);
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, ex = b.x - a.x, ez = b.z - a.z;
      const len = Math.hypot(ex, ez) + 0.06, yaw = Math.atan2(ex, ez);
      const rx = -a.dz, rz = a.dx;                       // 行进方向右侧
      const g = new THREE.BoxGeometry(3.0, 0.05, len); g.rotateY(yaw); g.translate(mx, 0.028, mz); bases.push(g);
      for (const sg of [-1, 1]) {
        const ga = new THREE.BoxGeometry(0.10, 0.045, len); ga.rotateY(yaw); ga.translate(mx + rx * GAUGE * sg, 0.062, mz + rz * GAUGE * sg); rails.push(ga);
      }
      if (i % 5 === 0) {   // 夜光道钉（轨道中心发光条）
        const g2 = new THREE.BoxGeometry(0.14, 0.05, 0.5); g2.rotateY(a.yaw); g2.translate(a.x, 0.07, a.z); glows.push(g2);
      }
    }
    const addMerged = (arr, mat, ro = 0) => {
      if (!arr.length) return;
      const geo = arr.length === 1 ? arr[0] : BufferGeometryUtils.mergeGeometries(arr, false);
      const mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; grp.add(mesh);
    };
    addMerged(bases, matBase); addMerged(rails, matRail); addMerged(glows, matGlow);
    this.scene.add(grp);
    this.trackGroup = grp;
  }

  /* ───────────── 环线 4 座站台（自动选址：优先路外侧人行道，避开碰撞盒 / 海）───────────── */
  _siteFree(x0, z0, x1, z1, margin = 0.25) {
    for (const b of this.map.colliders) {
      if (b.maxY <= 0.26 || b.minY > 2.9) continue;
      if (b.maxX < x0 - margin || b.minX > x1 + margin || b.maxZ < z0 - margin || b.minZ > z1 + margin) continue;
      return false;
    }
    return true;
  }
  _buildLoopStops() {
    const m = this.map, g = this.scene;
    for (const def of LOOP_STOP_DEFS) {
      const ns = this._nearestS(def.tx, def.tz);
      const p = this.posAt(ns.s);
      const nx = -p.dz, nz = p.dx;                    // 行进方向右侧（顺时针：外环一侧）
      // 平台尺寸：沿轨 13m × 宽 3.0m，平台面高 0.30
      const stop = { key: def.key, name: def.name, sub: def.sub, s: ns.s, x: p.x, z: p.z, dx: p.dx, dz: p.dz, yaw: p.yaw, plat: null };
      const alongX = Math.abs(p.dz) < 0.5;            // 轨道沿 x 行走 → 站台沿 x 方向加长
      const halfAlong = 6.5, halfAcross = 1.5;
      let plat = null;
      outer:
      for (const side of [1, -1]) {
        for (const sh of [0, 3, -3, 6, -6, 9, -9]) {
          const ox = p.x + p.dx * sh + nx * side * 6.3, oz = p.z + p.dz * sh + nz * side * 6.3;
          const x0 = alongX ? ox - halfAlong : ox - halfAcross, x1 = alongX ? ox + halfAlong : ox + halfAcross;
          const z0 = alongX ? oz - halfAcross : oz - halfAlong, z1 = alongX ? oz + halfAcross : oz + halfAlong;
          if (m.islandSDF(ox, oz) > -8) continue;
          if (!this._siteFree(x0, z0, x1, z1, 0.3)) continue;
          plat = { cx: ox, cz: oz, x0, x1, z0, z1, side, alongX, sh }; break outer;
        }
      }
      stop.plat = plat;
      if (plat) {
        this._makePlatformVisual(stop, plat);
        const b = m.addBox(plat.x0, 0, plat.z0, plat.x1, 0.30, plat.z1, 'concrete');
        if (this.physics && this.physics.addStaticCollider) { try { this.physics.addStaticCollider(b); } catch (e) {} }
        this.sites.platforms++;
      }
      stop.boardX = plat ? plat.cx : p.x + nx * 4.0; stop.boardZ = plat ? plat.cz : p.z + nz * 4.0;
      this.stops.push(stop);
      this.sites.stops++;
    }
    this.stops.sort((a, b) => a.s - b.s);
  }
  _makePlatformVisual(stop, plat) {
    const m = this.map, g = this.scene;
    const w = plat.x1 - plat.x0, d = plat.z1 - plat.z0, cx = plat.cx, cz = plat.cz;
    const grp = new THREE.Group(); grp.name = 'tramStop_' + stop.key;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.30, d), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.82, metalness: 0.1 }));
    slab.position.set(cx, 0.15, cz); grp.add(slab);
    if (plat.alongX) { const s2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.015, 0.32), new THREE.MeshBasicMaterial({ color: 0xffc23d })); s2.position.set(cx, 0.305, cz - 1.28); grp.add(s2); }
    else { const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, d), new THREE.MeshBasicMaterial({ color: 0xffc23d })); s2.position.set(cx - 1.28, 0.305, cz); grp.add(s2); }
    // 候车亭（4 立柱 + 顶棚 + 长椅）
    const postM = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.5, metalness: 0.6 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x1c2a3a, roughness: 0.4, metalness: 0.55, emissive: 0x0d2a3a, emissiveIntensity: 0.6 });
    const postAt = (px, pz2) => { const pm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), postM); pm.position.set(px, 1.67, pz2); grp.add(pm); };
    if (plat.alongX) { for (const sx of [-4.2, 4.2]) for (const sz2 of [-0.9, 0.9]) postAt(cx + sx, cz + sz2); }
    else { for (const sz2 of [-4.2, 4.2]) for (const sx of [-0.9, 0.9]) postAt(cx + sx, cz + sz2); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(plat.alongX ? 9.6 : 2.8, 0.14, plat.alongX ? 2.8 : 9.6), roofM);
    roof.position.set(cx, 3.12, cz); grp.add(roof);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(plat.alongX ? 8.6 : 0.22, 0.06, plat.alongX ? 0.22 : 8.6), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }));
    lamp.position.set(cx, 3.03, cz); grp.add(lamp);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(plat.alongX ? 2.6 : 0.5, 0.12, plat.alongX ? 0.5 : 2.6), new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.75 }));
    bench.position.set(cx + (plat.alongX ? -2.6 : 0.85), 0.72, cz + (plat.alongX ? 0.85 : -2.6)); grp.add(bench);
    // 站名牌（面向轨道）
    const sg = m._signPlane(`有轨电车 T1 · ${stop.name}`, '#3ee6ff', 6.0, 1.05, `${stop.sub} · 环线 TRAM LOOP`);
    const toTrackX = stop.x - cx, toTrackZ = stop.z - cz, tl = Math.hypot(toTrackX, toTrackZ) || 1;
    sg.position.set(cx + toTrackX / tl * (plat.alongX ? 0 : 1.65), 3.7, cz + toTrackZ / tl * (plat.alongX ? 1.65 : 0));
    sg.rotation.y = Math.atan2(toTrackX, toTrackZ);
    grp.add(sg);
    g.add(grp);
  }

  /* ───────────── 环线列车（T1 现代电车顺时针 / S1 蒸汽观光火车逆时针）───────────── */
  _buildLoopTrains() {
    const mats = makeMats();
    // 电车线路牌纹理
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 104;
    const c = cv.getContext('2d');
    c.fillStyle = '#061018'; c.fillRect(0, 0, 512, 104);
    c.strokeStyle = '#3ee6ff'; c.lineWidth = 6; c.strokeRect(5, 5, 502, 94);
    c.fillStyle = '#ffffff'; c.font = '900 54px "Microsoft YaHei","PingFang SC",system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('T1 霓虹环线', 256, 46);
    c.fillStyle = '#3ee6ff'; c.font = '700 20px system-ui,sans-serif'; c.fillText('NEON LOOP · 环城路', 256, 86);
    const signTex = new THREE.CanvasTexture(cv); signTex.colorSpace = THREE.SRGBColorSpace;

    // ① 现代有轨电车
    const tramGrp = buildTramModel(mats, signTex);
    this.scene.add(tramGrp);
    const n = this.stops.length;
    const tram = {
      id: 'T1', kind: 'tram', name: '有轨电车 T1「霓虹环线」', short: '有轨电车 T1', emoji: '🚋', dir: 1, s: this.stops[0].s, speed: 0,
      vmax: 10.5, acc: 3.2, dwell: 4.0, dwellMax: 6.0, stopIdx: 0, nextIdx: n > 1 ? 1 : 0, lane: 0.85,
      cars: [{ grp: tramGrp, off: 0 }], rideY: 0.56, rideX: 0.55, len: 9.0, color: '#3ee6ff', stations: this.stops.map(s => s.name),
    };
    this.loops.push(tram);

    // ② 复古蒸汽观光火车（机车 + 煤水车 + 2 节客车厢）
    const loco = buildSteamLoco(mats), tender = buildSteamTender(mats), c1 = buildSteamCoach(mats), c2 = buildSteamCoach(mats);
    for (const p of [loco, tender, c1, c2]) this.scene.add(p);
    const n2 = this.stops.length;
    const steam = {
      id: 'S1', kind: 'steam', name: '复古蒸汽观光火车 S1「星港号」', short: '蒸汽火车 S1', emoji: '🚂', dir: -1, s: this.stops[0].s, speed: 0,
      vmax: 8.6, acc: 2.3, dwell: 5.0, dwellMax: 7.5, stopIdx: 0, nextIdx: (n2 - 1 + n2) % n2, lane: 0.9,
      cars: [{ grp: loco, off: 0 }, { grp: tender, off: 7.1 }, { grp: c1, off: 14.4 }, { grp: c2, off: 21.3 }],
      rideY: 1.12, rideX: 0.55, len: 3.4, color: '#ffb648', stations: this.stops.map(s => s.name),
      chimney: new THREE.Vector3(0, 4.7, 2.5),
    };
    this.loops.push(steam);
    for (const tr of this.loops) this._placeLoopTrain(tr);
  }

  _placeLoopTrain(tr) {
    for (const car of tr.cars) {
      const p = this.posAt(tr.s - car.off * tr.dir);
      const rx = -p.dz * tr.dir, rz = p.dx * tr.dir;         // 行进方向右侧
      car.grp.position.set(p.x + rx * tr.lane, 0.0, p.z + rz * tr.lane);
      car.grp.rotation.y = tr.dir > 0 ? p.yaw : p.yaw + Math.PI;
    }
  }

  /* ═══════════════ 每帧更新（在 player.update 之前调用）═══════════════ */
  update(dt, t) {
    if (!this.initialized) return;
    this._t = t;
    // 玩家死亡 / 非激活 → 清除乘坐
    const p = this.player;
    if (p && p.ride && !p.alive) { p.ride = null; }
    for (const tr of this.loops) this._stepLoop(tr, dt);
    // 蒸汽火车的烟
    const steam = this.loops.find(x => x.kind === 'steam');
    if (steam && this.effects && this.effects._puff) {
      this._smokeT -= dt;
      const spd = Math.abs(steam.speed);
      if (this._smokeT <= 0) {
        this._smokeT = spd > 0.6 ? 0.085 : 0.42;
        const loco = steam.cars[0].grp; loco.updateMatrixWorld(true);
        _v3.copy(steam.chimney).applyMatrix4(loco.matrixWorld);
        const drift = spd > 0.6 ? -0.6 : 0.1;
        this.effects._puff([_v3.x, _v3.y, _v3.z], [drift, 1.1, drift], spd > 0.6 ? 0xd9d6cf : 0x8f8c86, spd > 0.6 ? 2 : 1, spd > 0.6 ? 1.15 : 0.7, spd > 0.6 ? 0.42 : 0.25);
      }
    }
  }

  _stepLoop(tr, dt) {
    const n = this.stops.length; if (!n) return;
    if (tr.dwell > 0) {
      tr.dwell -= dt; tr.speed = 0;
      if (tr.dwell <= 0) { tr.dwell = 0; this._onLoopDepart(tr); }
      this._placeLoopTrain(tr); return;
    }
    const tgt = this.stops[tr.nextIdx];
    let ds = (tgt.s - tr.s) * tr.dir; ds = ((ds % this._L) + this._L) % this._L;
    if (ds > this._L - 0.5) ds = 0;
    const vAllow = Math.min(tr.vmax, Math.sqrt(2 * tr.acc * Math.max(0, ds - 0.02)) + 0.35);
    tr.speed = clamp(vAllow, Math.max(0, tr.speed - tr.acc * 2.2 * dt), tr.speed + tr.acc * dt);
    const step = tr.speed * dt;
    if (step >= ds) {
      tr.s = tgt.s; tr.speed = 0; tr.stopIdx = tr.nextIdx; tr.nextIdx = (tr.nextIdx + tr.dir + n) % n; tr.dwell = tr.dwellMax;
      this._onLoopArrive(tr);
    } else tr.s += tr.dir * step;
    this._placeLoopTrain(tr);
  }
  _onLoopArrive(tr) {
    const st = this.stops[tr.stopIdx], p = this.player;
    if (p && p.ride && p.ride.train === tr) {
      if (this.hud) this.hud.notify(`${tr.emoji} 到达「${st.name}」—— 按 F 下车`, 'info');
      if (this.sfx) this.sfx.play('click', { vol: 0.5 });
    }
  }
  _onLoopDepart(tr) {
    const st = this.stops[tr.nextIdx], p = this.player;
    if (p && p.ride && p.ride.train === tr) {
      if (this.hud) this.hud.notify(`${tr.emoji} ${tr.short} 发车 —— 下一站「${st.name}」`, 'info');
    }
  }

  /* ═══════════════ 乘坐（上下车） ═══════════════ */
  _nearestStopOf(train) {
    // 当前停靠的环线站（仅当 dwell > 0）
    if (train.dwell <= 0) return null;
    const st = this.stops[train.stopIdx]; return st || null;
  }

  // 找到最近的可上车候选：{ kind, line, train, prompt, dist }
  findBoard() {
    const p = this.player; if (!p || !p.alive || p.inVehicle || p.ride) return null;
    let best = null;
    // 地铁：站在 B2 站台，列车停稳（dwell > 0）
    for (const ln of this.metro) {
      const tr = ln.train; if (tr.dwell <= 0) continue;
      if (Math.abs(p.pos.y - B2_Y) > 2.6) continue;
      const coord = ln.axis === 'x' ? p.pos.x : p.pos.z, perp = ln.axis === 'x' ? p.pos.z : p.pos.x;
      const along = Math.abs(coord - tr.s);
      const ap = Math.abs(perp);
      if (along > 8.2 || ap < 1.75 || ap > 12.5) continue;
      const station = ln.stations[tr.i] || '车站';
      const nb = (tr.moving || !tr.v) ? this._metroNextStation(tr, ln) : null;
      const d = along + Math.abs(ap - 2.8);
      const cand = { kind: 'metro', line: ln, train: tr, station, car: clamp(Math.round((coord - tr.s) / METRO_CAR_STEP), -1, 1), dist: d,
        prompt: `🚇 上${ln.name}（${station}）→ 开往 ${nb}（F）` };
      if (!best || d < best.dist) best = cand;
    }
    // 环线电车 / 蒸汽火车：站在站台附近，列车停稳
    const py = p.pos.y;
    for (const tr of this.loops) {
      const st = this._nearestStopOf(tr); if (!st) continue;
      const d = Math.hypot(p.pos.x - st.boardX, p.pos.z - st.boardZ);
      if (d > 9.0 || Math.abs(py - 0.3) > 3.2) continue;
      const nb = this.stops[tr.nextIdx] ? this.stops[tr.nextIdx].name : '下一站';
      const cand = { kind: tr.kind, train: tr, line: null, station: st.name, stop: st, dist: d,
        prompt: `${tr.emoji} 上${tr.name}（${st.name}）→ 开往 ${nb}（F）` };
      if (!best || d < best.dist) best = cand;
    }
    return best;
  }
  _metroNextStation(tr, ln) {
    // 下一站（若停靠中 → 下一站；若行驶中 → 目标站）
    if (tr.dwell > 0) { let ni = tr.i + tr.dir; if (ni < 0 || ni >= tr.stops.length) ni = tr.i - tr.dir; return ln.stations[ni] || '终点站'; }
    return ln.stations[tr.next] || '下一站';
  }

  promptText() {
    const p = this.player; if (!p) return '';
    if (p.ride) {
      const r = p.ride; const tr = r.train;
      if (r.kind === 'metro') {
        const tr2 = tr;
        if (tr2.dwell > 0) return `🚇 到站「${r.line.stations[tr2.i]}」—— 按 F 下车`;
        return `🚇 ${r.line.name} 行驶中 → 下一站「${this._metroNextStation(tr2, r.line)}」（到站后 F 下车）`;
      }
      const st = this._nearestStopOf(tr);
      if (st) return `${tr.emoji} 到站「${st.name}」—— 按 F 下车`;
      const nb = this.stops[tr.nextIdx] ? this.stops[tr.nextIdx].name : '下一站';
      return `${tr.emoji} ${tr.short} 行驶中 → 下一站「${nb}」（到站后 F 下车）`;
    }
    const c = this.findBoard();
    return c ? c.prompt : '';
  }

  // F 键：乘车时 = 下车；候车时 = 上车。返回 true 表示已消费该按键
  tryUse() {
    const p = this.player;
    if (p.ride) { this.exit(); return true; }
    const c = this.findBoard();
    if (!c) return false;
    this.board(c); return true;
  }

  board(c) {
    const p = this.player;
    if (p.inVehicle || p.ride) return false;
    if (p.sit) p.standUp();
    let ride;
    if (c.kind === 'metro') {
      const tr = c.train, ln = c.line;
      const lz = c.car * METRO_CAR_STEP + 0.6;
      ride = { sys: this, kind: 'metro', train: tr, line: ln, lx: -0.55, ly: 0.52, lz, carOff: c.car * METRO_CAR_STEP };
      // 面向车头方向
      p.yaw = ln.axis === 'z' ? (tr.dir > 0 ? 0 : Math.PI) : (tr.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      this.stats.metroRides++;
    } else {
      const tr = c.train, carIdx = tr.kind === 'steam' ? 2 : 0;     // 蒸汽火车：上第 1 节客车厢；电车：单体
      const car = tr.cars[carIdx];
      const lz = tr.kind === 'steam' ? (Math.random() * 1.6 - 0.8) : (Math.random() * 8 - 4);
      ride = { sys: this, kind: tr.kind, train: tr, line: null, car: car.grp, carIdx, lx: tr.rideX, ly: tr.rideY, lz };
      const pth = this.posAt(tr.s - car.off * tr.dir);
      p.yaw = tr.dir > 0 ? pth.yaw : pth.yaw + Math.PI;
      if (tr.kind === 'tram') this.stats.tramRides++; else this.stats.steamRides++;
    }
    p.pitch = 0; p.vel.set(0, 0, 0);
    p.ride = ride;
    this.stats.boarded++;
    const nm = c.kind === 'metro' ? c.line.name : c.train.name;
    const nb = c.kind === 'metro' ? this._metroNextStation(c.train, c.line) : (this.stops[c.train.nextIdx] ? this.stops[c.train.nextIdx].name : '下一站');
    if (this.hud) this.hud.notify(`已上车 · ${nm} → 下一站「${nb}」· 到站停稳后按 F 下车`, 'info');
    if (this.sfx) this.sfx.play('click', { vol: 0.6 });
    return true;
  }

  exit() {
    const p = this.player, r = p.ride; if (!r) return false;
    const deny = (msg) => { if (this.hud) this.hud.notify(msg, 'warn'); if (this.sfx) this.sfx.play('deny', { vol: 0.5 }); return false; };
    if (r.kind === 'metro') {
      const tr = r.train, ln = r.line;
      if (tr.dwell <= 0) { deny('🚇 列车行驶中 —— 到站停稳后再按 F 下车'); return false; }
      const grp = tr.grp; grp.updateMatrixWorld(true);
      let best = null;
      for (const side of [1, -1]) {
        for (const lat of [2.75, 3.5]) {
          _v3.set(side * lat, 0.0, r.lz).applyMatrix4(grp.matrixWorld);
          const fl = this.map.floorHeight ? this.map.floorHeight(_v3.x, _v3.z, 0.3, B2_Y + 0.9, 1.0) : B2_Y;
          if (fl > B2_Y - 0.45 && fl < B2_Y + 1.2) { best = { x: _v3.x, y: fl, z: _v3.z }; break; }
        }
        if (best) break;
      }
      if (!best) return deny('这一侧没有站台 —— 换一节车厢（往前后走几步）再按 F 下车');
      this._dismount(best.x, best.y + 0.03, best.z, `已下车 · ${ln.name} · ${ln.stations[tr.i]}`);
      return true;
    }
    // 环线电车 / 蒸汽火车
    const tr = r.train, st = this._nearestStopOf(tr);
    if (!st) { deny(`${tr.emoji} 列车行驶中 —— 到站停稳后再按 F 下车`); return false; }
    let ex = null;
    if (st.plat) ex = { x: st.plat.cx, y: 0.30, z: st.plat.cz };
    else {
      const side = 1;
      const ox = st.x + (-st.dz) * side * 3.9, oz = st.z + (st.dx) * side * 3.9;
      const fl = this.map.floorHeight ? Math.max(0, this.map.floorHeight(ox, oz, 0.3, 1.0, 0.8)) : 0;
      ex = { x: ox, y: fl + 0.03, z: oz };
    }
    // 站台中央可能被候车亭立柱/长椅占位 → 轻推一下：用 collideXZ 解算
    const pos = { x: ex.x, y: ex.y, z: ex.z };
    if (this.map.collideXZ) this.map.collideXZ(pos, 0.4, 1.7, 0.42);
    this._dismount(pos.x, Math.max(ex.y, (this.map.floorHeight ? this.map.floorHeight(pos.x, pos.z, 0.3, ex.y + 0.4, 0.6) : ex.y) || ex.y), pos.z, `已下车 · ${tr.short} · ${st.name}`);
    return true;
  }
  _dismount(x, y, z, msg) {
    const p = this.player;
    p.ride = null; p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.onGround = true;
    if (this.physics && this.physics.teleportCharacter && p.char) { try { this.physics.teleportCharacter(p.char, x, y, z); } catch (e) {} }
    this.stats.exits++;
    if (this.hud) this.hud.notify(msg, 'info');
    if (this.sfx) this.sfx.play('click', { vol: 0.5 });
  }

  // 玩家在列车内的世界坐标（玩家 Player.update 的 ride 分支每帧调用）
  rideWorld(ride, out) {
    let g;
    if (ride.kind === 'metro') g = ride.train.grp; else g = ride.car;
    g.updateMatrixWorld(true);
    _v3.set(ride.lx, ride.ly, ride.lz).applyMatrix4(g.matrixWorld);
    out.x = _v3.x; out.y = _v3.y; out.z = _v3.z;
    const sp = this.rideSpeed(ride);
    out.roll = Math.sin(this._t * 7.3) * 0.005 * (0.35 + Math.min(1, sp / 8));
    return out;
  }
  rideSpeed(ride) {
    const tr = ride.train;
    if (ride.kind === 'metro') return Math.abs(tr.v || 0);
    return Math.abs(tr.speed || 0);
  }

  /* 调试 / 测试信息 */
  info() {
    return {
      loopLen: this.sites.loopLen, stops: this.stops.map(s => ({ name: s.name, s: +s.s.toFixed(1), plat: !!s.plat, bx: +(s.boardX || 0).toFixed(1), bz: +(s.boardZ || 0).toFixed(1) })),
      loops: this.loops.map(t => ({ id: t.id, kind: t.kind, s: +t.s.toFixed(1), speed: +t.speed.toFixed(2), dwell: +t.dwell.toFixed(1), stopIdx: t.stopIdx, nextIdx: t.nextIdx, next: this.stops[t.nextIdx] && this.stops[t.nextIdx].name })),
      metro: this.metro.map(l => ({ id: l.id, axis: l.axis, s: +l.train.s.toFixed(1), dwell: +l.train.dwell.toFixed(2), i: l.train.i, moving: !!l.train.moving })),
      stats: { ...this.stats },
    };
  }
}
