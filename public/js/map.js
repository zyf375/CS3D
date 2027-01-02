// 地图：霓虹城 Neon City · 大都会版（GTA 风城市 · 5×5 路网 / 16 个街区 · 8 栋可进入建筑 · 6 栋高楼 · 2 处包点广场 · 外围停车场 · 屋顶可达公寓）
// 坐标范围 ±82（164m × 164m），外围 12m 高墙。道路中心线 x/z = -60 / -30 / 0 / 30 / 60，半宽 4m。
// 建筑：程序化立面贴图（窗格 + 亮灯窗户）、底商橱窗、霓虹招牌、屋顶空调/水箱/天线/女儿墙。
// 碰撞：所有建筑/家具/台阶/女儿墙/路障 → this.colliders（AABB）；动态木箱/油桶 → this.dynamicProps（Rapier 刚体）
import * as THREE from 'three';
import { cullHideInstance } from './culling.js';   // v4.20：分块后的实例隐藏重定向
import { coastColliders } from './coastpro.js';   // v4.11：周边地标 2.0 碰撞盒（与 coastpro.js 外观一一对应）
import { ModelLib } from './models.js';
import { buildOuterWorld } from './districts.js';
import { buildUnderground, UG_HOLES } from './underground.js';   // v2.5：地下世界（B1 商业街 / B2 地铁 / B3 下水道+研究所 / B4 远古遗迹）
import { buildFleet } from './fleet.js';   // v2.9：城市车队扩充（公交 / 厢式货车 + 沿路网自动选址加车）
import { dressInterior } from './interiors.js';   // v2.9：室内装修（地板花纹 / 天花板 / 电灯 / 挂画挂钟等装饰，按材质合批）
import { addShopSignage, LEGACY_SHOP } from './shop_theme.js';   // v4.1：每店独立招牌（图标/配色/造型/竖招/橱窗贴）
import { buildShopProp, isShopProp } from './shop_props.js';
import { buildShapes } from './shapes.js';   // v4.17：异形建筑（明珠塔 / 三角大厦 / 圆柱塔 / 八棱塔 / 玻璃金字塔 / 扭转塔）
import { buildBridge, extraSDF } from './bridge.js';   // v4.18：星港跨海大桥 + 雾隐岛（第二座岛）
import { buildCityPlan } from './cityplan.js';   // v4.26：城市布局 3.0 —— 中环新城组团（自动净空选址 + 口袋广场 + 4 种新式楼宇）
import { buildCityLayout } from './citylayout.js';   // v4.40：城市布局 4.0 —— 空地再开发（剩余空地 → 社区公园 / 生态停车场 / 口袋广场）   // v4.26：城市布局 3.0 —— 中环新城组团（自动净空选址 + 口袋广场 + 4 种新式楼宇）
import { dressFacade3D } from './facade3d.js';
import { buildTowerFloors } from './towers.js';
import { buildHospital } from './hospital.js';
import { buildMunicipal } from './municipal.js';
import { buildSkybridges } from './skybridge.js';   // v4.55：天桥网络 + 交通系统 2.0（信号灯 / 绿波带 / AI 车流；roadNet 已就绪）
import { buildCityscape } from './cityscape.js';   // v4.56：城市布局 5.0 —— 街景秩序与路名导视（路名牌 / 指路牌 / 中央隔离护栏 / 地面导向箭头）
import { buildInfraPro } from './infrapro.js';   // v4.67：市政基础设施写实化 1.0（跨海大桥 / 高架 / 天桥 / 地铁口 / 桥头检查站）
import { buildZoneBld } from './zonebld.js';   // v4.71：新地图可进入建筑 2.0（星港港务货运站·冷链仓库 + 调度中心/加油站/航天四栋室内升级；雾隐岛由 bridge 调用）
import { buildCivicPro } from './civicpro.js';   // v4.68：公共服务建筑群 1.0（滨海实验学校 / 星城市民图书馆 / 公用电话亭×10）
import { buildRoomDress } from './roomdress.js';   // v4.57：全城房间陈设 2.0 —— 每间房再见缝插针摆满功能件 + 可搜刮容器 + 地毯/挂钟

const MAT_RESIST = { brick: 1.0, wood: 0.55, metal: 1.6, concrete: 1.2, container: 1.45, sand: 0.9, glass: 0.35 };
const CITY = 82;                           // 内城（霓虹城）半径：±82 → 164m × 164m（v2.1 起是 720m 世界的中心城区）
const WORLD = 480;                         // v2.7：世界半边长 → 960m × 960m（v2.1~v2.6 为 720m）
// v2.2：整座城市搬上一座「小岛」—— 圆角方形岛；v2.7 扩容 half 470 r 128；v4.4「蝶岛」：不再是方形，改自然有机轮廓
// v4.4：在旧圆角方形核心（保证全部既有街区/建筑/三环道路完整在岛内）之外，向外生长出 5 个岬角（海角）+ 海湾 + 离岛，
//       海岸线成为一条不规则的自然海岛轮廓（南北东西半径 470~700m 不等，带凹湾与凸角）。
const D2R = Math.PI / 180;
export const ISLAND = {
  half: 470, r: 128, water: -0.75,
  // 岬角（圆形隆起）：a=方位角(度, x=cos, z=sin), d=离中心距离, r=半径；尖端 = d + r
  capes: [
    { name: '北岬望海台', a: -98, d: 548, r: 152 },   // 北岬：观景平台
    { name: '东岬灯塔',   a: -22, d: 560, r: 142 },   // 东北偏东：灯塔岬
    { name: '东南礁岬',   a:  68, d: 548, r: 130 },   // 东南：礁石岬
    { name: '西南海角',   a: 143, d: 555, r: 140 },   // 西南：松林海角
    { name: '西岬观海亭', a: 203, d: 555, r: 138 },   // 西偏北：观海亭
  ].map(c => ({ ...c, x: Math.cos(c.a * D2R) * c.d, z: Math.sin(c.a * D2R) * c.d })),
  // 海湾（圆形挖除）：只削平岬角之间的外侧连线（内缘 ≥ 640m，绝不侵入 470m 核心）
  bays: [
    { a: -128, d: 750, r: 105 }, { a: -62, d: 750, r: 105 }, { a: 30, d: 750, r: 110 },
    { a: 105, d: 750, r: 105 }, { a: 173, d: 750, r: 105 },
  ].map(b => ({ ...b, x: Math.cos(b.a * D2R) * b.d, z: Math.sin(b.a * D2R) * b.d })),
  // 近岸离岛（纯装饰礁岛）
  islets: [[658, 486, 26], [508, -636, 30], [-392, 742, 22], [-704, 250, 18]],
};
const _smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
const _smax = (a, b, k) => -_smin(-a, -b, k);
// 岛屿「核心」SDF（旧圆角方形）：返回点到岛边界的有向距离（<0 在岛内，>0 在海里）
export function islandCoreSDF(x, z, half = ISLAND.half, r = ISLAND.r) {
  const qx = Math.abs(x) - (half - r), qz = Math.abs(z) - (half - r);
  const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - r;
}
// v4.4 岛屿 SDF：核心圆角方形 ⊕ 5 个岬角（平滑并集）⊖ 5 个海湾（平滑差集）→ 自然不规则海岛
export function islandSDF(x, z, half = ISLAND.half, r = ISLAND.r) {
  let d = islandCoreSDF(x, z, half, r);
  for (const c of ISLAND.capes) d = _smin(d, Math.hypot(x - c.x, z - c.z) - c.r, 46);
  for (const b of ISLAND.bays) d = _smax(d, -(Math.hypot(x - b.x, z - b.z) - b.r), 28);
  return d;
}
const ROAD_C = [-60, -30, 0, 30, 60];      // 道路中心线（5×5 路网，16 个街区）
const ROAD_HW = 4;                         // 道路半宽
// 第 col 列 / 第 row 行的街区矩形（22m × 22m）
const blockRect = (col, row) => ({ x0: ROAD_C[col] + ROAD_HW, z0: ROAD_C[row] + ROAD_HW, x1: ROAD_C[col + 1] - ROAD_HW, z1: ROAD_C[row + 1] - ROAD_HW });
const SPAWN_T = { x0: -10, x1: 10, z0: 21, z1: 30 };      // 服务器 T 出生点区域（保持空旷）
const SPAWN_CT = { x0: -9, x1: 9, z0: -30, z1: -21 };     // 服务器 CT 出生点区域（保持空旷）

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export class GameMap {
  constructor(scene, textures) {
    this.scene = scene; this.textures = textures;
    this.colliders = [];
    this.dynamicProps = [];
    this.radarRects = [];
    this.lootSpots = [];
    this.npcSpots = [];          // v1.7：办公室职员（坐 / 站）点位
    // v2.0：可破坏模块（建筑外墙分块 / 路障 / 工地围挡 / 残墙）· 可坍塌建筑 · 空地（搭建掩体的工地）
    this.destructibles = []; this.buildings = []; this._wid = 0; this._bid = 0;
    // v2.2：多块空地（错落分布在城内与外城各区，都能按 V 搭建掩体）；lot = 第一块（内城废弃工地，兼容旧逻辑）
    this.lots = [{ x0: 65.5, x1: 80.0, z0: -9.0, z1: 8.0, name: '废弃工地', region: 'inner' }];
    this.lot = this.lots[0];
    this.lockedDoors = [];       // v2.3：门禁卡才能刷开的锁门 [{ id, name, x, z, yaw, panel, slide, box, led, open, k }]
    // v3.8：真实窗户系统 —— 窗洞 / 可打碎玻璃（InstancedMesh 合批）/ 隐形斜坡（楼梯）/ 楼梯声效区
    this.windowOpenings = []; this._winBars = []; this._winPanes = []; this.stairZones = [];
    this.rampCols = this.rampCols || [];
    this.walkPaths = [];         // v2.2：外城街头行人路线（districts.js 追加）[{ name, pts: [[x,z],...] }]
    this.island = ISLAND;        // v2.2：岛屿参数（v4.4 有机形状）
    this.islandSDF = (x, z) => islandSDF(x, z);   // v4.4：供 fleet.js 等外部模块复用有机岛屿 SDF
    this.models = new ModelLib(scene);   // v1.7：外部 CC0 家具模型库（GLB）
    this.models.load();
    this.cityHalf = WORLD;       // v2.1：世界半径（雷达 / 玩家边界限制用）
    this.innerHalf = CITY;       // 内城半径
    this.roadNet = null;         // v2.1：给 police.js 的路网 { nodes:[{x,z}], adj:[[...]] }（前 25 个节点为内城 5×5）
    this.siteA = { x: -45, z: -45, r: 6.5 };   // 西北角包点广场
    this.siteB = { x: 45, z: -45, r: 6.5 };    // 东北角包点广场
    this.dummySpawns = [
      [-25, -10, Math.PI / 2], [25, -10, -Math.PI / 2], [-25, 10, Math.PI / 2], [25, 10, -Math.PI / 2],
      [-19.5, -35, 0], [19.5, -35, 0], [-35, 15, Math.PI / 2], [35, 15, -Math.PI / 2],
      [-45, -38.5, 0], [45, -38.5, 0], [-45, 34.9, Math.PI], [45, 34.9, Math.PI],
    ];
    // 可驾驶载具（9 辆，分布在 5×5 路网的各条街上）+ 静态停放车（8 辆）
    this.vehicleSpawns = [
      { id: 'sports', kind: 'sports', x: -8.0, z: 31.6, yaw: Math.PI / 2 },
      { id: 'taxi', kind: 'taxi', x: -1.5, z: 15.6, yaw: Math.PI },
      { id: 'suv', kind: 'suv', x: 31.6, z: 10.5, yaw: 0 },
      { id: 'pickup', kind: 'pickup', x: -31.6, z: -8.5, yaw: Math.PI },
      { id: 'van', kind: 'van', x: 12.5, z: -31.6, yaw: -Math.PI / 2 },
      { id: 'suv2', kind: 'suv', x: -1.0, z: -15.0, yaw: 0 },
      { id: 'sports2', kind: 'sports', x: 58.4, z: -20.0, yaw: 0 },
      { id: 'pickup2', kind: 'pickup', x: -45.0, z: 28.4, yaw: Math.PI / 2 },
      { id: 'van2', kind: 'van', x: 10.0, z: 58.4, yaw: -Math.PI / 2 },
      { id: 'muscle', kind: 'muscle', x: -58.4, z: -20.0, yaw: 0 },   // v4.41 新车型：肌肉车「蛮牛」
    ];
    this.staticCars = [
      { kind: 'taxi', x: -31.6, z: 14.0, yaw: Math.PI, color: 0x7fd6c2 },
      { kind: 'suv', x: 31.6, z: -14.0, yaw: 0, color: 0x5a2b2b },
      { kind: 'pickup', x: -10.2, z: -33.3, yaw: Math.PI / 2, color: 0x6b6f75 },
      { kind: 'van', x: 13.5, z: 33.4, yaw: -Math.PI / 2, color: 0xd8dbe2 },
      { kind: 'sports', x: -58.4, z: 20.0, yaw: 0, color: 0x2a9d8f },
      { kind: 'suv', x: 58.4, z: 25.0, yaw: Math.PI, color: 0x6a3fb5 },
      { kind: 'taxi', x: -20.0, z: 61.7, yaw: Math.PI / 2, color: 0x9b5de5 },
      { kind: 'pickup', x: 40.0, z: -61.7, yaw: -Math.PI / 2, color: 0xd97706 },
    ];
    this._seed = 20261226;
    this.group = new THREE.Group(); this.group.name = 'map'; scene.add(this.group);

    this._groundHoles = UG_HOLES;      // v2.5：地面要挖的洞（入口楼梯井）→ buildUnderground 建完后会给 m.underground.holes 同一份
    this._buildGround();
    this._buildBoundary();
    this._buildInnerBlocks();
    this._buildOuterTowers();
    this._buildPlazas();
    this._buildStreetFurniture();
    this._buildLot();            // v2.0：空地 · 废弃工地（围挡 / 建材堆 / 残墙）
    this._buildDynamicProps();
    buildOuterWorld(this);       // v2.1：外城（航天基地 / 军区 / 港区 / 山脊新城 / 四角荒野）+ 环路 + roadNet
    this._buildWeaponCases();    // v3.5：重要武器箱 ×6（每个必出 1 枚徽章 · 一局全图最多 6 枚）
    this._buildLootColliders();
    this.islandDef = ISLAND;   // v4.11：供 coastpro 读取岬角 / 离岛定义
    this._buildSkyline();
    buildUnderground(this);      // v2.5：地下世界（全部地面碰撞盒已就绪后，再挖井口 / 撒地下 NPC 与容器 / 地面补点）
    this.fleet = buildFleet(this);   // v2.9：新车型（公交 / 货车）+ 15 辆沿路网自动选址加车（不压碰撞盒）
    this.shapes = buildShapes(this);   // v4.17：异形建筑群（全岛净空场自动选址 + 碰撞盒）
    this.bridge = buildBridge(this);   // v4.18：星港跨海大桥 + 雾隐岛（碰撞盒 / 斜坡 / 地标建筑 / 岛面）
    this.cityplan = buildCityPlan(this);
    this.citylayout = buildCityLayout(this);   // v4.40：城市布局 4.0 —— 空置地块再开发（公园 / 带静态车的停车场 / 口袋广场）
    this.towers39 = buildTowerFloors(this);   // v4.39：现代塔楼逐层真实室内化（需在 _finalizeWindows 之前合批玻璃）
    this.hospital = buildHospital(this);   // v4.53：西南海岬 滨海总医院（需在 towers39 之后：要用 towerLights / 且在 _finalizeWindows 之前）
    this.municipal = buildMunicipal(this);   // v4.54：西南城区 滨海市政大楼（需在 hospital 之后、_clearHoleObstacles 之前）
    this.skybridge = buildSkybridges(this);   // v4.55：天桥网络 + 交通系统 2.0（信号灯 / 绿波带 / AI 车流；roadNet 已就绪）
    this.cityscape = buildCityscape(this);   // v4.56：城市布局 5.0 —— 路名牌 / 指路牌 / 中央隔离护栏 / 地面导向箭头（需在 skybridge 之后：读取 45 个信号路口）
    this.infrapro = buildInfraPro(this);     // v4.67：市政基础设施写实化 1.0（需在 bridge / elevated / skybridge 之后）
    this.civic = buildCivicPro(this);        // v4.68：公共服务建筑群 1.0（学校 / 图书馆 / 电话亭；需在全部建筑碰撞盒就绪后、房间陈设之前）
    this.zonebld = buildZoneBld(this);       // v4.71：新地图可进入建筑 2.0（星港货运站 / 调度中心 / 加油站 / 总装厂房 / 指挥中心 / 科普馆 / 安检岗 + 交互终端）
    this.roomdress = buildRoomDress(this);   // v4.57：全城房间陈设 2.0（塔楼 / 医院 / 市政 每间房补功能件 + 可搜刮容器；需在全部建筑碰撞盒与 lootSpots 就绪之后）
    this._clearHoleObstacles();      // v4.47：清掉压在 6 个地下入口楼梯井上的路灯/杂物/碰撞盒（否则会挡住下地阶梯）   // v4.26：城市布局 3.0 —— 中环新城 6 组团（广场 + 新式楼宇，自动避开既有建筑 / 道路 / 海岸）
    this._finalizeWindows();         // v3.8：全部建筑的窗框 / 玻璃实例合批（InstancedMesh），并把玻璃可破坏件绑定到实例
  }

  /* ═══════════════════════ v3.8：窗户实例合批（窗框 + 玻璃） ═══════════════════════ */
  _finalizeWindows() {
    const g = this.group, bars = this._winBars, panes = this._winPanes;
    this.winStats = { windows: this.windowOpenings.length, panes: panes.length, bars: bars.length };
    if (!bars.length && !panes.length) return;
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    // ① 窗框 / 中梃 / 横梃 / 窗台板（金属或木质，按建筑着色）
    const fGeo = new THREE.BoxGeometry(1, 1, 1);
    const fMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.62 });
    const fInst = new THREE.InstancedMesh(fGeo, fMat, bars.length);
    fInst.name = 'windowFrames'; fInst.castShadow = true; fInst.receiveShadow = true;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(b.sx, b.sy, b.sz); dummy.updateMatrix();
      fInst.setMatrixAt(i, dummy.matrix); col.setHex(b.c); fInst.setColorAt(i, col);
    }
    fInst.instanceMatrix.needsUpdate = true; if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
    g.add(fInst); this._winFrameInst = fInst;
    // ② 玻璃（整扇 1 块 → 一枪 / 一刀 / 一炸整扇碎；碎后窗洞可翻越）
    const gGeo = new THREE.BoxGeometry(1, 1, 1);
    const gMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.34, roughness: 0.06, metalness: 0.5,
      emissive: 0x13384c, emissiveIntensity: 0.42, depthWrite: false, side: THREE.DoubleSide,
    });
    const gInst = new THREE.InstancedMesh(gGeo, gMat, panes.length);
    gInst.name = 'windowGlass'; gInst.renderOrder = 3; gInst.frustumCulled = false;
    for (let i = 0; i < panes.length; i++) {
      const p = panes[i];
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(p.sx, p.sy, p.sz); dummy.updateMatrix();
      gInst.setMatrixAt(i, dummy.matrix); col.setHex(p.c); gInst.setColorAt(i, col);
    }
    gInst.instanceMatrix.needsUpdate = true; if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
    g.add(gInst); this._winGlassInst = gInst;
  }

  // v3.8：把某块玻璃的实例矩阵缩放清零（已碎 → 不可见）
  hideGlassInstance(idx) {
    const im = this._winGlassInst; if (!im || idx === undefined || idx < 0) return;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    if (im.userData.chunked) { cullHideInstance(im, idx, z); return; }   // v4.20：玻璃实例已按空间分块 → 隐藏分块里的对应实例
    if (idx >= im.count) return;
    im.setMatrixAt(idx, z); im.instanceMatrix.needsUpdate = true;
  }

  // v3.8：空间类型判定（用于声效：室外 / 室内 / 地下 / 楼梯 / 高架桥面）
  spaceAt(x, y, z) {
    if (y < -1.2) return 'underground';
    if (this.towerFloors) { for (const f of this.towerFloors) { if (x > f.sx0 && x < f.sx1 && z > f.sz0 && z < f.sz1 && y > f.fy - 0.4 && y < f.y1 + 0.6) return 'stairs'; if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && y > f.fy - 0.35 && y < f.y1 + 0.2) return 'indoor'; } }
    // 楼梯区（外挂楼梯 / 高架楼梯塔）
    for (const s of this.stairZones) {
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && y >= s.y0 && y <= s.y1) return 'stairs';
    }
    // 建筑室内（内城 + 外城 + 功能建筑；未坍塌）
    for (const b of this.buildings) {
      if (b.collapsed) continue;
      if (x > b.x0 + 0.12 && x < b.x1 - 0.12 && z > b.z0 + 0.12 && z < b.z1 - 0.12 && y < b.H1 - 0.25 && y > -0.6) return 'indoor';
    }
    if (y > 6.0) return 'elevated';   // 高架 / 天桥 / 屋顶：开阔带回声
    return 'outdoor';
  }

  rnd() { this._seed = (this._seed * 16807) % 2147483647; return this._seed / 2147483647; }
  addBox(minX, minY, minZ, maxX, maxY, maxZ, mat, dyn = false) {
    // v4.49：非法碰撞盒防护（NaN / 字符串 / 反向边界）—— 忽略并留一条带调用栈的告警，避免污染 collideXZ / raycast / 空间网格
    if (!(typeof minX === 'number' && typeof minY === 'number' && typeof minZ === 'number' && typeof maxX === 'number' && typeof maxY === 'number' && typeof maxZ === 'number')
        || !isFinite(minX + minY + minZ + maxX + maxY + maxZ) || minX > maxX || minY > maxY || minZ > maxZ) {
      if ((this._badBoxWarn = (this._badBoxWarn || 0) + 1) <= 6) console.warn('[map] 非法碰撞盒已忽略', minX, minY, minZ, maxX, maxY, maxZ, mat, new Error('badbox').stack);
      return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, mat, resist: 1, dyn, invalid: true, noRapier: true };
    }
    const b = { minX, minY, minZ, maxX, maxY, maxZ, mat, resist: MAT_RESIST[mat] || 1, dyn };
    this.colliders.push(b);
    this._colDirty = true;       // v4.49：碰撞盒空间网格失效，下次查询时重建
    // v4.50：物理世界就绪后，新加的碰撞盒立刻注册进 Rapier（玩家 / 刚体 / 可破坏物 与 NPC 的 collideXZ 用同一套碰撞数据）
    if (this._physics && this._physics.ready && this._physics.addStaticBox) this._physics.addStaticBox(b);
    return b;                    // v2.0：返回碰撞盒引用（可破坏模块要记住它）
  }

  /* ═══════════════ v4.49：碰撞盒空间网格加速（25k+ 碰撞盒 → 只测附近格子）═══════════════ */
  _ensureColGrid() {
    const g = this._colGrid;
    if (g && !this._colDirty && g.len === this.colliders.length) return g;
    const CELL = 6;
    const ng = { cell: CELL, cells: new Map(), big: [], len: this.colliders.length, stamp: 0 };
    const cols = this.colliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      if (w > 30 || d > 30) { ng.big.push(b); continue; }       // 巨型盒（地面 / 长桥）单独列，每次查询都测
      const cx0 = Math.floor(b.minX / CELL), cx1 = Math.floor(b.maxX / CELL);
      const cz0 = Math.floor(b.minZ / CELL), cz1 = Math.floor(b.maxZ / CELL);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const k = (cx + 512) * 1024 + (cz + 512); let a = ng.cells.get(k);
        if (!a) { a = []; ng.cells.set(k, a); }
        a.push(b);
      }
    }
    this._colGrid = ng; this._colDirty = false;
    return ng;
  }
  _pushXZ(pos, radius, height, stepUp, b) {       // 单个碰撞盒的水平推出（原 collideXZ 内循环）
    if (b.maxY <= pos.y + stepUp) return;         // 可踩上去的矮台阶
    if (b.minY >= pos.y + height) return;         // 头顶上方
    if (pos.x < b.minX - radius || pos.x > b.maxX + radius || pos.z < b.minZ - radius || pos.z > b.maxZ + radius) return;
    const cx = pos.x < b.minX ? b.minX : (pos.x > b.maxX ? b.maxX : pos.x);
    const cz = pos.z < b.minZ ? b.minZ : (pos.z > b.maxZ ? b.maxZ : pos.z);
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) return;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = radius - d;
      pos.x += dx / d * push; pos.z += dz / d * push;
    } else {
      const pxl = pos.x - b.minX, pxr = b.maxX - pos.x, pzl = pos.z - b.minZ, pzr = b.maxZ - pos.z;
      const m = Math.min(pxl, pxr, pzl, pzr);
      if (m === pxl) pos.x = b.minX - radius; else if (m === pxr) pos.x = b.maxX + radius;
      else if (m === pzl) pos.z = b.minZ - radius; else pos.z = b.maxZ + radius;
    }
  }
  // v4.49：镜头防穿墙 —— 把镜头（眼睛）从附近静态碰撞盒中沿最短方向推出（含上下），留出半径余量
  cameraPushOut(x, y, z, radius = 0.42) {
    const g = this._ensureColGrid(), CELL = g.cell;
    for (let iter = 0; iter < 2; iter++) {
      const st = ++g.stamp;
      const cx0 = Math.floor((x - radius) / CELL), cx1 = Math.floor((x + radius) / CELL);
      const cz0 = Math.floor((z - radius) / CELL), cz1 = Math.floor((z + radius) / CELL);
      const apply = (b) => {
        if (b._qs === st) return; b._qs = st;
        if (x < b.minX - radius || x > b.maxX + radius || z < b.minZ - radius || z > b.maxZ + radius) return;
        if (y < b.minY - radius || y > b.maxY + radius) return;
        const pxl = x - (b.minX - radius), pxr = (b.maxX + radius) - x;
        const pzl = z - (b.minZ - radius), pzr = (b.maxZ + radius) - z;
        const pyu = (b.maxY + radius) - y, pyd = y - (b.minY - radius);
        const m = Math.min(pxl, pxr, pzl, pzr, pyu, pyd);
        if (m === pxl) x = b.minX - radius; else if (m === pxr) x = b.maxX + radius;
        else if (m === pzl) z = b.minZ - radius; else if (m === pzr) z = b.maxZ + radius;
        else if (m === pyu) y = b.maxY + radius; else y = b.minY - radius;
      };
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const cell = g.cells.get((cx + 512) * 1024 + (cz + 512)); if (!cell) continue;
        for (let j = 0; j < cell.length; j++) apply(cell[j]);
      }
      for (let j = 0; j < g.big.length; j++) apply(g.big[j]);
    }
    return { x, y, z };
  }

  // v2.0：登记一个可破坏模块（box 碰撞盒、mesh 视觉、mat 材质、hp 生命）
  _regDestruct(p) {
    p.id = 'w' + (this._wid++);
    p.destroyed = false; p.box.destr = p;
    this.destructibles.push(p);
    return p;
  }

  /* ═══════════════════════ 贴图辅助 ═══════════════════════ */
  _repeat(texSet, r) {
    const map = texSet.map.clone(); map.repeat.set(r, r); map.needsUpdate = true;
    const normalMap = texSet.normalMap ? (() => { const n = texSet.normalMap.clone(); n.repeat.set(r, r); n.needsUpdate = true; return n; })() : null;
    const roughnessMap = texSet.roughnessMap ? (() => { const n = texSet.roughnessMap.clone(); n.repeat.set(r, r); n.needsUpdate = true; return n; })() : null;
    return { map, normalMap, roughnessMap };
  }
  _std(texSet, repeat, extra = {}) {
    const t = repeat && repeat !== 1 ? this._repeat(texSet, repeat) : texSet;
    return new THREE.MeshStandardMaterial({
      map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap,
      roughness: 1.0, metalness: 0.0, ...extra,
    });
  }
  _canvasTex(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  // 立面窗格贴图（cols 列 × floors 层，随机亮灯）；v2.2：rough=true → 粗粝风化（雨渍 / 锈斑 / 破玻璃钉木板 / 墙根污垢）
  _facadeTexture(base, cols, floors, lit = 0.2, rough = false) {
    const cw = 96, ch = 96;
    cols = clamp(Math.round(cols), 2, 8); floors = clamp(Math.round(floors), 1, 12);
    const css = '#' + new THREE.Color(base).getHexString();
    return this._canvasTex(cols * cw, floors * ch, (ctx, W, H) => {
      ctx.fillStyle = css; ctx.fillRect(0, 0, W, H);
      // 墙面竖纹（混凝土板缝）
      for (let x = 0; x < W; x += cw) { ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(x, 0, 3, H); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + 3, 0, 2, H); }
      for (let r = 0; r < floors; r++) {
        const y = r * ch;
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, y + ch - 6, W, 6);
        for (let c = 0; c < cols; c++) {
          const x = c * cw, mx = cw * 0.2, my = ch * 0.16, ww = cw - mx * 2, hh = ch * 0.54;
          ctx.fillStyle = 'rgba(14,17,22,0.95)'; ctx.fillRect(x + mx - 4, y + my - 4, ww + 8, hh + 8);
          const g = ctx.createLinearGradient(x + mx, y + my, x + mx + ww, y + my + hh);
          const boarded = rough && this.rnd() < 0.22;             // v2.2：破窗钉木板
          if (boarded) {
            ctx.fillStyle = '#1a1512'; ctx.fillRect(x + mx, y + my, ww, hh);
            ctx.fillStyle = '#6b4e2e';
            for (let b2 = 0; b2 < 3; b2++) ctx.fillRect(x + mx + 2, y + my + hh * (0.16 + b2 * 0.3), ww - 4, hh * 0.16);
            ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + mx, y + my, ww, hh);
          } else {
            if (this.rnd() < lit) { g.addColorStop(0, '#ffe8a6'); g.addColorStop(1, '#ffac40'); }
            else if (rough) { g.addColorStop(0, '#2d4453'); g.addColorStop(0.5, '#16222b'); g.addColorStop(1, '#1c3340'); }
            else { g.addColorStop(0, '#39628c'); g.addColorStop(0.45, '#10243c'); g.addColorStop(1, '#21456b'); }
            ctx.fillStyle = g; ctx.fillRect(x + mx, y + my, ww, hh);
          }
          ctx.fillStyle = 'rgba(12,15,20,0.85)';
          ctx.fillRect(x + cw / 2 - 2, y + my, 4, hh);
          if (this.rnd() < 0.6) ctx.fillRect(x + mx, y + my + hh * 0.5 - 2, ww, 4);
          // 窗台
          ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + mx - 4, y + my + hh + 4, ww + 8, 3);
        }
      }
      if (rough) {
        // 雨渍 / 锈水（从窗台往下挂的深色竖条）
        for (let i = 0; i < cols * floors * 3; i++) {
          const sx = this.rnd() * W, sw = 5 + this.rnd() * 26, sh = 40 + this.rnd() * H * 0.45;
          const g2 = ctx.createLinearGradient(0, 0, 0, sh);
          g2.addColorStop(0, `rgba(34,26,18,${0.14 + this.rnd() * 0.26})`); g2.addColorStop(1, 'rgba(34,26,18,0)');
          ctx.fillStyle = g2; ctx.fillRect(sx, this.rnd() * H * 0.5, sw, sh);
        }
        // 锈斑
        for (let i = 0; i < 46; i++) { ctx.fillStyle = `rgba(${112 + this.rnd() * 46 | 0},${52 + this.rnd() * 26 | 0},24,${0.07 + this.rnd() * 0.14})`; ctx.beginPath(); ctx.arc(this.rnd() * W, this.rnd() * H, 4 + this.rnd() * 24, 0, 7); ctx.fill(); }
        // 墙根积灰
        const gr = ctx.createLinearGradient(0, H - 72, 0, H); gr.addColorStop(0, 'rgba(16,14,10,0)'); gr.addColorStop(1, 'rgba(16,14,10,0.5)'); ctx.fillStyle = gr; ctx.fillRect(0, H - 72, W, 72);
        // 裂缝
        ctx.strokeStyle = 'rgba(12,10,8,0.5)'; ctx.lineWidth = 1.6;
        for (let i = 0; i < 5; i++) { let fx = this.rnd() * W, fy = this.rnd() * H * 0.7; ctx.beginPath(); ctx.moveTo(fx, fy); for (let k = 0; k < 6; k++) { fx += (this.rnd() - 0.5) * 26; fy += 10 + this.rnd() * 26; ctx.lineTo(fx, fy); } ctx.stroke(); }
      }
    });
  }

  // 底商橱窗贴图（大玻璃 + 门 + 灯带）
  _shopTexture(tint = '#ffd27a') {
    return this._canvasTex(512, 256, (ctx, W, H) => {
      ctx.fillStyle = '#232830'; ctx.fillRect(0, 0, W, H);
      // 顶部灯带
      ctx.fillStyle = tint; ctx.globalAlpha = 0.9; ctx.fillRect(0, 10, W, 7); ctx.globalAlpha = 1;
      // 4 扇橱窗
      for (let i = 0; i < 4; i++) {
        const x = 16 + i * 124, w = 100, y = 40, h = 190;
        ctx.fillStyle = '#12151a'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
        const g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, '#ffd98a'); g.addColorStop(0.35, '#7a5a2e'); g.addColorStop(1, '#2c2f4a');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
        // 货架剪影
        ctx.fillStyle = 'rgba(10,12,16,0.55)';
        for (let s = 0; s < 3; s++) ctx.fillRect(x + 6, y + 60 + s * 42, w - 12, 6);
        ctx.fillStyle = 'rgba(20,24,30,0.9)'; ctx.fillRect(x + w / 2 - 2, y, 4, h);
      }
      ctx.fillStyle = '#1a1e25'; ctx.fillRect(0, 238, W, 18);
    });
  }

  // 霓虹招牌（Canvas 平面）
  _signPlane(text, accent = '#3ee6ff', w = 5.6, h = 1.05, sub = '', rough = false) {
    const tex = this._canvasTex(768, Math.round(768 * h / w), (ctx, W, H) => {
      ctx.clearRect(0, 0, W, H);
      const r = H * 0.14;
      if (rough) {
        // v2.2 粗粝招牌：掉漆铁皮底板 + 手刷大字 + 锈迹（不发光的旧喷漆牌）
        ctx.fillStyle = 'rgba(22,20,17,0.94)'; ctx.fillRect(4, 4, W - 8, H - 8);
        ctx.strokeStyle = 'rgba(120,104,78,0.85)'; ctx.lineWidth = Math.max(3, H * 0.035); ctx.strokeRect(8, 8, W - 16, H - 16);
        for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(${110 + Math.random() * 50 | 0},${58 + Math.random() * 24 | 0},26,${0.10 + Math.random() * 0.22})`; ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, 3 + Math.random() * 16, 0, 7); ctx.fill(); }
        for (let i = 0; i < 10; i++) { const sx = Math.random() * W; const g3 = ctx.createLinearGradient(0, 0, 0, H); g3.addColorStop(0, 'rgba(40,30,18,0.30)'); g3.addColorStop(1, 'rgba(40,30,18,0)'); ctx.fillStyle = g3; ctx.fillRect(sx, 0, 6 + Math.random() * 18, H * (0.4 + Math.random() * 0.6)); }
        ctx.fillStyle = '#e9dcc0'; ctx.font = `900 ${Math.floor(H * (sub ? 0.46 : 0.56))}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, W / 2, H * (sub ? 0.42 : 0.52));
        if (sub) { ctx.fillStyle = accent; ctx.globalAlpha = 0.85; ctx.font = `700 ${Math.floor(H * 0.2)}px system-ui,sans-serif`; ctx.fillText(sub, W / 2, H * 0.79); ctx.globalAlpha = 1; }
        // 掉漆斑块
        for (let i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(22,20,17,0.5)'; ctx.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 10, 1 + Math.random() * 4); }
        return;
      }
      ctx.fillStyle = 'rgba(6,10,18,0.88)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(4, 4, W - 8, H - 8, r) : ctx.rect(4, 4, W - 8, H - 8); ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = Math.max(4, H * 0.045); ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, 8, W - 16, H - 16, r) : ctx.rect(8, 8, W - 16, H - 16); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowColor = accent; ctx.shadowBlur = H * 0.16;
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.floor(H * (sub ? 0.46 : 0.56))}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, H * (sub ? 0.42 : 0.52));
      if (sub) { ctx.shadowBlur = 0; ctx.fillStyle = accent; ctx.font = `700 ${Math.floor(H * 0.2)}px system-ui,sans-serif`; ctx.fillText(sub, W / 2, H * 0.79); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    return m;
  }

  /* ═══════════════════════ 地面（整城一张 canvas 贴图） ═══════════════════════ */
  /* ═══════════════ v4.47：地下入口洞口工具（地面/岛体挖洞 + 洞口避让） ═══════════════ */
  _addGroundHolePaths(shape, holes) {
    for (const h of holes) {
      const p = new THREE.Path();
      p.moveTo(h.x0, -h.z0); p.lineTo(h.x0, -h.z1); p.lineTo(h.x1, -h.z1); p.lineTo(h.x1, -h.z0); p.closePath();   // 顺时针（洞）
      shape.holes.push(p);
    }
    return shape;
  }
  // 点是否落在任意地下入口洞口内（margin 为向外扩的边距）
  inUgHole(x, z, margin = 0) {
    const hs = (this.underground && this.underground.holes) || this._groundHoles || [];
    for (const h of hs) if (x > h.x0 - margin && x < h.x1 + margin && z > h.z0 - margin && z < h.z1 + margin) return h;
    return null;
  }
  // v4.47：清掉压在地下入口楼梯井上的小型地面摆设与碰撞盒（地下世界自己的碰撞盒带 ug 标记，保留）
  _clearHoleObstacles() {
    const hs = (this.underground && this.underground.holes) || this._groundHoles || [];
    if (!hs.length) return;
    const inHole = (x, z, m) => hs.some(h => x > h.x0 - m && x < h.x1 + m && z > h.z0 - m && z < h.z1 + m);
    // ① 碰撞盒
    let rmCol = 0;
    for (let i = this.colliders.length - 1; i >= 0; i--) {
      const b = this.colliders[i]; if (b.ug || b.dyn) continue;
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      if (w > 14 || d > 14) continue;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      if (inHole(cx, cz, 0.2) && b.maxY > -0.15 && b.minY < 2.8) { this.colliders.splice(i, 1); rmCol++; }
    }
    // ② 地图组里的小型摆设（跳过低矮/巨大的地面/岛屿/建筑网格与 underground 子树）
    const rmObjs = [];
    const box = new THREE.Box3(), sz = new THREE.Vector3(), ct = new THREE.Vector3();
    const scan = (root) => {
      root.updateMatrixWorld(true);
      for (const ch of [...root.children]) {
        if (!ch.visible) continue;
        if (ch.name === 'underground') continue;
        if (ch.userData && (ch.userData.ug || ch.userData.keep)) continue;
        if (ch.isInstancedMesh) continue;
        const isGrp = ch.isGroup, isMesh = ch.isMesh;
        if (!isGrp && !isMesh) continue;
        box.setFromObject(ch); if (box.isEmpty()) continue;
        box.getSize(sz); box.getCenter(ct);
        if (sz.x > 16 || sz.z > 16 || sz.y > 12) { if (isGrp) scan(ch); continue; }   // 大东西（建筑/道路段）不整块删，继续往子节点找
        if (sz.y < 0.05) continue;
        if (inHole(ct.x, ct.z, 0.15) && box.max.y > -0.2 && box.min.y < 3.0) {
          // 小摆设完全压在洞口上 → 摘除
          if (ch.parent) ch.parent.remove(ch);
          rmObjs.push(ch.uuid);
        } else if (isGrp) scan(ch);
      }
    };
    scan(this.group);
    this.holeCleanup = { colliders: rmCol, objects: rmObjs.length };
  }

  _buildGround() {
    const HALF = CITY + 4, SPAN = HALF * 2, S = 2048;
    const P = (v) => (v + HALF) / SPAN * S, L = (len) => len / SPAN * S;
    // 路口之间的路段区间（按 ROAD_C 自动生成）
    const spans = [];
    { let prev = -HALF; for (const c of ROAD_C) { spans.push([prev, c - ROAD_HW]); prev = c + ROAD_HW; } spans.push([prev, HALF]); }
    // 外围环形停车带：外环路外侧 66..80
    const PB0 = ROAD_C[ROAD_C.length - 1] + ROAD_HW + 2, PB1 = CITY - 2;
    const tex = this._canvasTex(S, S, (ctx) => {
      // 人行道 / 街区底面
      ctx.fillStyle = '#747a82'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 34000; i++) { const g = 100 + Math.random() * 70 | 0; ctx.fillStyle = `rgba(${g},${g},${g + 4},0.10)`; ctx.fillRect(Math.random() * S, Math.random() * S, 2.2, 2.2); }
      // 街区铺砖格线
      ctx.strokeStyle = 'rgba(40,44,50,0.35)'; ctx.lineWidth = 1.4;
      for (let v = -CITY; v <= CITY; v += 2.5) { ctx.beginPath(); ctx.moveTo(P(v), 0); ctx.lineTo(P(v), S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, P(v)); ctx.lineTo(S, P(v)); ctx.stroke(); }
      // 外围停车场（深色沥青 + 白色车位线）
      ctx.fillStyle = '#383c44';
      ctx.fillRect(P(-PB1), P(-PB1), L(PB1 * 2), L(PB1 - PB0));     // 北带
      ctx.fillRect(P(-PB1), P(PB0), L(PB1 * 2), L(PB1 - PB0));      // 南带
      ctx.fillRect(P(-PB1), P(-PB0), L(PB1 - PB0), L(PB0 * 2));     // 西带
      ctx.fillRect(P(PB0), P(-PB0), L(PB1 - PB0), L(PB0 * 2));      // 东带
      ctx.strokeStyle = 'rgba(230,235,242,0.42)'; ctx.lineWidth = Math.max(1.5, L(0.1));
      for (let k = -PB1 + 2; k < PB1; k += 3.2) {
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(P(k), P(s * PB1)); ctx.lineTo(P(k), P(s * (PB1 - 4.8))); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(P(s * PB1), P(k)); ctx.lineTo(P(s * (PB1 - 4.8)), P(k)); ctx.stroke();
        }
      }
      // 道路
      ctx.fillStyle = '#23262c';
      for (const c of ROAD_C) { ctx.fillRect(P(c - ROAD_HW), 0, L(ROAD_HW * 2), S); ctx.fillRect(0, P(c - ROAD_HW), S, L(ROAD_HW * 2)); }
      for (let i = 0; i < 30000; i++) { ctx.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.05})`; ctx.fillRect(Math.random() * S, Math.random() * S, 1.8, 1.8); }
      // 路段标线
      const line = (x0, z0, x1, z1, style, width, dash, gap) => {
        ctx.strokeStyle = style; ctx.lineWidth = width;
        const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
        if (!dash) { ctx.beginPath(); ctx.moveTo(P(x0), P(z0)); ctx.lineTo(P(x1), P(z1)); ctx.stroke(); return; }
        for (let d = 0; d < len; d += dash + gap) {
          const e = Math.min(len, d + dash);
          ctx.beginPath(); ctx.moveTo(P(x0 + ux * d), P(z0 + uz * d)); ctx.lineTo(P(x0 + ux * e), P(z0 + uz * e)); ctx.stroke();
        }
      };
      for (const c of ROAD_C) {
        for (const [a, b] of spans) {
          // 竖向路（沿 z）
          line(c, a, c, b, 'rgba(240,200,60,0.88)', Math.max(2, L(0.16)), L(2.0), L(1.6));       // 黄色中线（虚）
          line(c - 3.55, a, c - 3.55, b, 'rgba(225,232,240,0.6)', Math.max(1.5, L(0.12)));      // 白色边线
          line(c + 3.55, a, c + 3.55, b, 'rgba(225,232,240,0.6)', Math.max(1.5, L(0.12)));
          // 横向路（沿 x）
          line(a, c, b, c, 'rgba(240,200,60,0.88)', Math.max(2, L(0.16)), L(2.0), L(1.6));
          line(a, c - 3.55, b, c - 3.55, 'rgba(225,232,240,0.6)', Math.max(1.5, L(0.12)));
          line(a, c + 3.55, b, c + 3.55, 'rgba(225,232,240,0.6)', Math.max(1.5, L(0.12)));
        }
      }
      // 斑马线（每个路口四侧）
      ctx.fillStyle = 'rgba(232,236,242,0.82)';
      const zebra = (cx, cz, dir, span) => {
        for (let k = -3; k <= 3; k++) {
          const off = k * 1.05;
          if (dir === 'v') ctx.fillRect(P(cx + off - 0.24), P(cz), L(0.48), L(span));
          else ctx.fillRect(P(cx), P(cz + off - 0.24), L(span), L(0.48));
        }
      };
      for (const cx of ROAD_C) for (const cz of ROAD_C) {
        zebra(cx, cz - 5.5, 'v', 1.5); zebra(cx, cz + 4.0, 'v', 1.5);     // 南北两侧（横跨竖向路）
        zebra(cx - 5.5, cz, 'h', 1.5); zebra(cx + 4.0, cz, 'h', 1.5);     // 东西两侧（横跨横向路）
      }
      // 南北集合区（略亮的铺地）
      ctx.fillStyle = 'rgba(120,128,138,0.35)';
      ctx.fillRect(P(-17), P(19), L(34), L(9)); ctx.fillRect(P(-17), P(-28), L(34), L(9));
      // 两处包点广场
      ctx.fillStyle = 'rgba(120,128,138,0.24)';
      ctx.fillRect(P(-56), P(-56), L(22), L(22)); ctx.fillRect(P(34), P(-56), L(22), L(22));
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93, metalness: 0.02 });
    let ground;
    if (this._groundHoles && this._groundHoles.length) {
      // v2.5：地面挖洞（6 个地铁 / 地下街入口的楼梯井）—— ShapeGeometry + holes，UV 与 PlaneGeometry 完全一致
      const shape = new THREE.Shape();
      shape.moveTo(-HALF, -HALF); shape.lineTo(HALF, -HALF); shape.lineTo(HALF, HALF); shape.lineTo(-HALF, HALF); shape.closePath();
      this._addGroundHolePaths(shape, this._groundHoles);
      const geo = new THREE.ShapeGeometry(shape);
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + HALF) / SPAN, (-pos.getY(i) + HALF) / SPAN);
      uv.needsUpdate = true;
      ground = new THREE.Mesh(geo, mat);
    } else {
      ground = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), mat);
    }
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.001; ground.receiveShadow = true;
    this.group.add(ground);
    // 雷达：道路
    for (const c of ROAD_C) {
      this.radarRects.push({ x0: c - ROAD_HW, z0: -CITY, x1: c + ROAD_HW, z1: CITY, type: 'road' });
      this.radarRects.push({ x0: -CITY, z0: c - ROAD_HW, x1: CITY, z1: c + ROAD_HW, type: 'road' });
    }
  }

  /* ═══════════════════════ v2.2：小岛四周 —— 海洋 / 沙滩 / 护岸 / 礁石（取代 ±360 围墙） ═══════════════════════ */
  _buildBoundary() {
    const T = this.textures, I = ISLAND, WY = I.water;
    // ① 海面（3400m 见方，程序化波纹贴图，低粗糙 + 金属感模拟反光）
    const seaTex = this._canvasTex(512, 512, (ctx, Wd, H) => {
      ctx.fillStyle = '#124a6e'; ctx.fillRect(0, 0, Wd, H);
      for (let i = 0; i < 900; i++) { const x = this.rnd() * Wd, y = this.rnd() * H, r = 4 + this.rnd() * 26; ctx.fillStyle = `rgba(${24 + this.rnd() * 44 | 0},${104 + this.rnd() * 66 | 0},${146 + this.rnd() * 70 | 0},${0.05 + this.rnd() * 0.10})`; ctx.beginPath(); ctx.ellipse(x, y, r * 2.2, r * 0.5, 0.1, 0, 6.3); ctx.fill(); }
      for (let i = 0; i < 260; i++) { const x = this.rnd() * Wd, y = this.rnd() * H; ctx.strokeStyle = `rgba(214,238,246,${0.05 + this.rnd() * 0.12})`; ctx.lineWidth = 1 + this.rnd() * 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10 + this.rnd() * 14, y - 2, x + 24 + this.rnd() * 22, y + (this.rnd() - 0.5) * 3); ctx.stroke(); }
    });
    seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping; seaTex.repeat.set(26, 26);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3400, 3400), new THREE.MeshStandardMaterial({ map: seaTex, color: 0xa6d4e2, roughness: 0.16, metalness: 0.38 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = WY; this.group.add(sea); this.sea = sea;
    // ② 浅滩泡沫圈（比岛大 2.8m 的白色半透明带）
    const foam = new THREE.Mesh(new THREE.ShapeGeometry(this.islandShape(3.0), 20), new THREE.MeshBasicMaterial({ color: 0xcdeef5, transparent: true, opacity: 0.5, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.y = WY + 0.04; this.group.add(foam);
    // ③ 沙滩（比岛面大 6m，低 0.55m，湿沙色）
    const sandTex = T.sand.map.clone(); sandTex.needsUpdate = true; sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.repeat.set(1 / 9, 1 / 9);
    const beach = new THREE.Mesh(new THREE.ShapeGeometry(this.islandShape(6.0), 24), new THREE.MeshStandardMaterial({ map: sandTex, color: 0xd9c592, roughness: 1.0 }));
    beach.rotation.x = -Math.PI / 2; beach.position.y = WY + 0.14; beach.receiveShadow = true; this.group.add(beach);
    // ④ 岛体：圆角矩形挤出 0.9m（顶面 = 沙地地形，侧面 = 护岸悬崖伸进海里）
    const landTex = T.sand.map.clone(); landTex.needsUpdate = true; landTex.wrapS = landTex.wrapT = THREE.RepeatWrapping; landTex.repeat.set(1 / 11, 1 / 11);
    const topMat = new THREE.MeshStandardMaterial({ map: landTex, color: 0x84775d, roughness: 1.0 });
    const sideMat = new THREE.MeshStandardMaterial({ map: T.concrete.map, color: 0x5f5a50, roughness: 0.98 });
    // v4.47：岛体挤出顶面 y=0 必须与地面板一样挖掉 6 个楼梯井洞口（此前只挖了 0.001 高的地面板，0 高的岛体顶面把洞口整个盖住 → 「阶梯被地面挡住」）
    const landShape = this.islandShape(0);
    if (this._groundHoles && this._groundHoles.length) this._addGroundHolePaths(landShape, this._groundHoles);
    const land = new THREE.Mesh(new THREE.ExtrudeGeometry(landShape, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }), [topMat, sideMat]);
    land.rotation.x = -Math.PI / 2; land.position.y = -0.9; land.receiveShadow = true; this.group.add(land);
    // ⑤ 环岛礁石（半沉在海里，纯装饰）—— v2.7：按岛屿 SDF 沿整条海岸线自动布点（岛扩容到 ±470 后一共 30 块）
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5d5b55, roughness: 0.95, flatShading: true });
    const rocks = [];
    {
      const N = 46;
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2 + (this.rnd() - 0.5) * 0.12;
        const cx = Math.cos(ang), cz = Math.sin(ang);
        // 沿方向二分找海岸线（islandSDF=0）
        let lo = 100, hi = 900;
        for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; if (islandSDF(cx * mid, cz * mid) < 0) lo = mid; else hi = mid; }
        const rr = lo + 2 + this.rnd() * 5;
        rocks.push([cx * rr, cz * rr, 3.4 + this.rnd() * 3.4]);
      }
    }
    for (const [rx, rz, rs] of rocks) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      m.position.set(rx, WY + rs * 0.15, rz); m.rotation.set(this.rnd() * 2, this.rnd() * 6, this.rnd() * 2); m.scale.set(1.3, 0.7 + this.rnd() * 0.4, 1); m.castShadow = false; this.group.add(m);
    }
    this._buildCoastExtras();       // v4.4：环岛木栈道 / 五岬角地标 / 近岸离岛
  }

  /* ═══════════════════════ v4.4：新海岸线配套 —— 环岛滨海木栈道 + 五岬角地标 + 近岸离岛 ═══════════════════════ */
  _buildCoastExtras() {
    const g = this.group, WY = ISLAND.water;
    // ① 环岛滨海木栈道：沿新海岸线内缩 13m 的一圈木板步道（168 段 InstancedMesh 合批）
    const N = 168, pts = [];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = Math.max(40, this.islandRadius(a) - 13); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    // v4.4：深色防腐木主道 + 两侧浅色封边木 + 栈道桩基 + 临海侧护栏（全部 InstancedMesh 合批，颜色与土黄地面明显区分）
    const wood = new THREE.MeshStandardMaterial({ color: 0x5e3b1f, roughness: 0.86, metalness: 0.03 });
    const woodEdge = new THREE.MeshStandardMaterial({ color: 0xb58752, roughness: 0.9 });
    const woodDeep = new THREE.MeshStandardMaterial({ color: 0x3d2715, roughness: 0.95 });
    const deck = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wood, N); deck.receiveShadow = true;
    const edge = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), woodEdge, N * 2); edge.receiveShadow = true;
    const railPost = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), woodDeep, N); railPost.castShadow = true;
    const railBar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), woodEdge, N);
    const pile = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 6), woodDeep, Math.ceil(N / 3));
    const o3 = new THREE.Object3D();
    let ei = 0, pi = 0;
    for (let i = 0; i < N; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % N];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], len = Math.hypot(dx, dz), ang = -Math.atan2(dz, dx);
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
      const nx = Math.cos(i / N * Math.PI * 2), nz = Math.sin(i / N * Math.PI * 2);   // 向外法线（大致）
      o3.rotation.set(0, ang, 0);
      o3.position.set(mx, 0.06, mz); o3.scale.set(len + 0.55, 0.12, 2.4);
      o3.updateMatrix(); deck.setMatrixAt(i, o3.matrix);
      for (const sd of [-1, 1]) {     // 两侧封边木条
        o3.position.set(mx + nx * sd * 1.28, 0.085, mz + nz * sd * 1.28); o3.scale.set(len + 0.55, 0.14, 0.22);
        o3.updateMatrix(); edge.setMatrixAt(ei++, o3.matrix);
      }
      // 临海侧护栏：立柱 + 上横杆
      o3.position.set(mx + nx * 1.32, 0.62, mz + nz * 1.32); o3.scale.set(0.11, 1.15, 0.11);
      o3.updateMatrix(); railPost.setMatrixAt(i, o3.matrix);
      o3.position.set(mx + nx * 1.32, 1.16, mz + nz * 1.32); o3.scale.set(len + 0.55, 0.09, 0.13);
      o3.updateMatrix(); railBar.setMatrixAt(i, o3.matrix);
      // 每 3 段一根栈道桩
      if (i % 3 === 0) { o3.rotation.set(0, 0, 0); o3.position.set(mx, 0.2, mz); o3.scale.set(1, 1, 1); o3.updateMatrix(); pile.setMatrixAt(pi++, o3.matrix); }
    }
    deck.instanceMatrix.needsUpdate = true; edge.instanceMatrix.needsUpdate = true; railPost.instanceMatrix.needsUpdate = true; railBar.instanceMatrix.needsUpdate = true; pile.instanceMatrix.needsUpdate = true; pile.count = pi;
    g.add(deck, edge, railPost, railBar, pile);
    // 栈道沿线：观景路灯 + 长椅
    const poleM = new THREE.MeshStandardMaterial({ color: 0x2e343c, roughness: 0.5, metalness: 0.7 });
    const lampM = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe2a0, emissiveIntensity: 1.6, roughness: 0.4 });
    const benchM = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.85 });
    for (let i = 0; i < N; i += 7) {
      const [x, z] = pts[i], a = i / N * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
      const lx = x - nx * 1.3, lz = z - nz * 1.3;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 6), poleM); pole.position.set(lx, 2.3, lz); g.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lampM); head.position.set(lx, 4.68, lz); g.add(head);
      const bx = x + nx * 0.5, bz = z + nz * 0.5, bary = -Math.atan2(nz, nx) + Math.PI / 2;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.48), benchM); seat.position.set(bx, 0.48, bz); seat.rotation.y = bary; g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.07), benchM); back.position.set(bx - nx * 0.22, 0.76, bz - nz * 0.22); back.rotation.y = bary; g.add(back);
    }
    // ② / ③ v4.11：五岬角地标 + 近岸离岛改为 coastpro.js 精细模型（灯塔旋转光束 / 望海台罗盘与飘旗 / 重檐观海亭 / 松林瞭望塔 / 海蚀柱沉船）；
    //        这里只负责按 coastColliders() 注册与外观一致的碰撞盒（map 构造期 → 进入 Rapier 静态世界）
    for (const [x0, z0, x1, z1, y0, y1] of coastColliders(ISLAND)) this.addBox(x0, y0, z0, x1, y1, z1, 'concrete');
  }

  /* ═══════════════════════ 可进入建筑（中空一层 + 室内 + 上层楼体 + 招牌） ═══════════════════════ */
  // cfg: {x0,z0,x1,z1,h,name,sub,accent,facade,doorSide,doorPos,floorColor,props:[],roof:{...}}
  _enterableBuilding(cfg) {
    const g = this.group, T = this.textures;
    const { x0, z0, x1, z1, h, name, sub = '', accent = '#3ee6ff', facade = 0x8b93a0, doorSide = 'south', doorPos } = cfg;
    const ROUGH = !!cfg.rough;                              // v2.2：粗粝风化风格（外城）
    const H1 = ROUGH ? Math.min(3.65, Math.max(2.75, h - 0.3)) : 3.65, FT = 0.3, FY = 0.15;   // 一层墙高（矮房自动压到 h-0.3）/ 墙厚 / 室内地板高
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const doorW = 2.0;
    const wallMat = ROUGH
      ? this._std(T.concrete, 2, { color: 0x8a8377, roughness: 0.99, normalScale: new THREE.Vector2(1.4, 1.4) })      // v2.2：脏旧水泥墙
      : this._std(T.concrete, 2, { color: 0xb4b0a6, roughness: 0.92, normalScale: new THREE.Vector2(0.9, 0.9) });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c2129, roughness: 0.5, metalness: 0.7 });
    // v2.0：这栋楼的可破坏记录（承重墙被拆够多 → 上层坍塌）
    const bld = { id: 'B' + (this._bid++), name, x0, z0, x1, z1, h, H1, walls: [], upperMesh: null, upperBox: null, collapsed: false, hasRoofDress: !!cfg.roof, rough: !!ROUGH, accent: accent || null };   // v3.6：补充 h；v4.2：屋顶系统 2.0 需要 hasRoofDress / rough / accent

    // —— 底层四面墙（带门洞 + v3.8 真实窗户：窗洞 / 窗台 / 窗楣 / 窗框 / 可打碎玻璃）——
    const SILL = 0.42, WIN_TOP = Math.min(2.55, H1 - 0.38), WIN_W = 1.55;      // 窗台高（≤ 自动上台阶 0.42）/ 窗顶 / 窗宽
    const WIN_H = WIN_TOP - SILL;
    const winTint = ROUGH ? 0x8fb0a4 : 0xbfe4ff;
    const frameTint = ROUGH ? 0x6a4a33 : 0x252b33;
    const addWallPiece = (sx0, sy0, sz0, sx1, sy1, sz1, hp, kind = 'wall') => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx1 - sx0, sy1 - sy0, sz1 - sz0), wallMat);
      m.position.set((sx0 + sx1) / 2, (sy0 + sy1) / 2, (sz0 + sz1) / 2); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const box = this.addBox(sx0, sy0, sz0, sx1, sy1, sz1, 'brick');
      bld.walls.push(this._regDestruct({ mat: 'brick', hp, box, mesh: m, bld, kind }));
    };
    const bar = (sx, sy, sz, x, y, z, c2 = frameTint) => this._winBars.push({ x, y, z, sx, sy, sz, c: c2 });
    const addWindow = (alongX, a, b, p0, p1) => {   // 窗洞：[a,b] 沿墙方向；[p0,p1] 为墙厚（另一轴）
      const c = (a + b) / 2, ww = b - a, pc = (p0 + p1) / 2, FTv = p1 - p0, midY = (SILL + WIN_TOP) / 2;
      // 窗台 / 窗楣（仍是可破坏砖墙件；窗台高 0.42m 可踩 / 自动跨上）
      if (alongX) {
        addWallPiece(a, 0, p0, b, SILL, p1, 130, 'sill');
        if (H1 - WIN_TOP > 0.1) addWallPiece(a, WIN_TOP, p0, b, H1, p1, 170, 'lintel');
        bar(ww, 0.07, 0.16, c, SILL + 0.035, pc);
        bar(ww, 0.07, 0.16, c, WIN_TOP - 0.035, pc);
        bar(0.07, WIN_H, 0.16, a + 0.035, midY, pc);
        bar(0.07, WIN_H, 0.16, b - 0.035, midY, pc);
        bar(0.05, WIN_H - 0.14, 0.09, c, midY, pc);                                 // 竖中梃
        bar(ww - 0.14, 0.05, 0.09, c, SILL + WIN_H * 0.66, pc);                      // 横梃
        bar(ww + 0.18, 0.07, FTv + 0.24, c, SILL - 0.03, pc, ROUGH ? 0x77716a : 0xa7a299);   // 外窗台板
      } else {
        addWallPiece(p0, 0, a, p1, SILL, b, 130, 'sill');
        if (H1 - WIN_TOP > 0.1) addWallPiece(p0, WIN_TOP, a, p1, H1, b, 170, 'lintel');
        bar(0.16, 0.07, ww, pc, SILL + 0.035, c);
        bar(0.16, 0.07, ww, pc, WIN_TOP - 0.035, c);
        bar(0.16, WIN_H, 0.07, pc, midY, a + 0.035);
        bar(0.16, WIN_H, 0.07, pc, midY, b - 0.035);
        bar(0.09, WIN_H - 0.14, 0.05, pc, midY, c);
        bar(0.09, 0.05, ww - 0.14, pc, SILL + WIN_H * 0.66, c);
        bar(FTv + 0.24, 0.07, ww + 0.18, pc, SILL - 0.03, c, ROUGH ? 0x77716a : 0xa7a299);
      }
      // 玻璃：整扇 1 块可破坏件（mat 'glass'，一枪即可碎）→ 加入可破坏清单并绑定实例索引
      const ci = this._winPanes.length;
      const gsx = alongX ? ww - 0.14 : 0.035, gsz = alongX ? 0.035 : ww - 0.14;
      this._winPanes.push({ x: c, y: midY, z: pc, sx: gsx, sy: WIN_H - 0.1, sz: gsz, c: winTint });
      const box = alongX
        ? this.addBox(a + 0.07, SILL + 0.02, pc - 0.075, b - 0.07, WIN_TOP - 0.02, pc + 0.075, 'glass')
        : this.addBox(pc - 0.075, SILL + 0.02, a + 0.07, pc + 0.075, WIN_TOP - 0.02, b - 0.07, 'glass');
      const piece = this._regDestruct({ mat: 'glass', hp: 6, box, mesh: null, bld: null, kind: 'glass', instIdx: ci });
      this.windowOpenings.push({ alongX, a, b, c, p: pc, y0: SILL, y1: WIN_TOP, piece, bld, rough: ROUGH });
    };
    const wallSeg = (ax0, az0, ax1, az1) => {
      const alongX = (ax1 - ax0) >= (az1 - az0);
      const A0 = alongX ? ax0 : az0, A1 = alongX ? ax1 : az1, span = A1 - A0;
      if (span <= 0.02) return;
      const P0 = alongX ? az0 : ax0, P1 = alongX ? az1 : ax1;
      // 规划窗洞：墙段 ≥ 3.4m 才开窗；每扇窗间留 ≥ 2m 实墙
      let ww = 0, nw = 0;
      if (span >= 3.4 && WIN_H >= 1.5) {
        nw = Math.max(1, Math.round(span / 4.6));
        ww = Math.min(WIN_W, span / nw - 2.0);
        if (ww < 1.05) { nw = 0; ww = 0; }
      }
      const wins = [];
      if (nw > 0) { const sp = span / nw; for (let i = 0; i < nw; i++) { const c = A0 + sp * (i + 0.5); wins.push([c - ww / 2, c + ww / 2]); } }
      // 实心墙段：沿长边切 ≤2.35m 可破坏砖墙块
      const buildSolid = (s0, s1) => {
        const len = s1 - s0; if (len <= 0.02) return;
        const n = Math.max(1, Math.ceil(len / 2.35));
        for (let i = 0; i < n; i++) {
          const u0 = s0 + len * i / n, u1 = s0 + len * (i + 1) / n;
          if (alongX) addWallPiece(u0, 0, P0, u1, H1, P1, 260, 'wall');
          else addWallPiece(P0, 0, u0, P1, H1, u1, 260, 'wall');
        }
      };
      let cur = A0;
      for (const [a, b] of wins) { buildSolid(cur, a); addWindow(alongX, a, b, P0, P1); cur = b; }
      buildSolid(cur, A1);
      if (wins.length) { bld.winSpans = bld.winSpans || []; for (const [a, b] of wins) bld.winSpans.push({ alongX, a, b, p: (P0 + P1) / 2 }); }
    };
    const dj = doorPos === undefined ? (doorSide === 'north' || doorSide === 'south' ? cx : cz) : doorPos;
    const half = doorW / 2;
    if (doorSide === 'south') { wallSeg(x0, z1 - FT, dj - half, z1); wallSeg(dj + half, z1 - FT, x1, z1); wallSeg(x0, z0, x1, z0 + FT); wallSeg(x0, z0, x0 + FT, z1); wallSeg(x1 - FT, z0, x1, z1); }
    else if (doorSide === 'north') { wallSeg(x0, z0, dj - half, z0 + FT); wallSeg(dj + half, z0, x1, z0 + FT); wallSeg(x0, z1 - FT, x1, z1); wallSeg(x0, z0, x0 + FT, z1); wallSeg(x1 - FT, z0, x1, z1); }
    else if (doorSide === 'east') { wallSeg(x1 - FT, z0, x1, dj - half); wallSeg(x1 - FT, dj + half, x1, z1); wallSeg(x0, z0, x0 + FT, z1); wallSeg(x0, z1 - FT, x1, z1); wallSeg(x0, z0, x1, z0 + FT); }
    else { wallSeg(x0, z0, x0 + FT, dj - half); wallSeg(x0, dj + half, x0 + FT, z1); wallSeg(x1 - FT, z0, x1, z1); wallSeg(x0, z1 - FT, x1, z1); wallSeg(x0, z0, x1, z0 + FT); }
    // 门框（顶梁 + 两侧立柱，纯装饰）
    const lintel = (bx, bz, bw, bd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.22, bd), trimMat); m.position.set(bx, H1 - 0.3, bz); m.castShadow = true; g.add(m); };
    const doorWorld = doorSide === 'south' ? { x: dj, z: z1 } : doorSide === 'north' ? { x: dj, z: z0 } : doorSide === 'east' ? { x: x1, z: dj } : { x: x0, z: dj };
    // v4.50：记录门洞信息（供审计 / NPC 寻路 / 室内提示使用）：doorSide / doorPos / doorWorld / FY / FT
    bld.doorSide = doorSide; bld.doorPos = dj; bld.doorWorld = doorWorld; bld.FY = FY; bld.FT = FT; bld.doorW = doorW;
    const jh = H1 - 0.4;
    if (doorSide === 'south' || doorSide === 'north') { lintel(dj, doorWorld.z, doorW + 0.5, 0.42); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, jh, 0.42), trimMat); m.position.set(dj + s * (half + 0.13), jh / 2, doorWorld.z); m.castShadow = true; g.add(m); } }
    else { lintel(doorWorld.x, dj, 0.42, doorW + 0.5); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, jh, 0.26), trimMat); m.position.set(doorWorld.x, jh / 2, dj + s * (half + 0.13)); m.castShadow = true; g.add(m); } }
    // 门口地垫（装饰）
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(doorW, 1.0), new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.95 }));
    mat.rotation.x = -Math.PI / 2; mat.rotation.z = (doorSide === 'east' || doorSide === 'west') ? Math.PI / 2 : 0;
    mat.position.set(doorWorld.x + (doorSide === 'east' ? 0.7 : doorSide === 'west' ? -0.7 : 0), 0.02, doorWorld.z + (doorSide === 'south' ? 0.7 : doorSide === 'north' ? -0.7 : 0));
    g.add(mat);

    // —— 上层楼体（含室内天花板）——
    const upH = h - H1;
    if (upH > 0.25) {
      const cols = Math.max(3, Math.round(w / 2.6)), rows = Math.max(1, Math.round(upH / 3.1));
      const tex = this._facadeTexture(facade, cols, rows, ROUGH ? 0.08 : 0.18, ROUGH);
      const fm = ROUGH
        ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0.04 })
        : new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.72, metalness: 0.08 });
      const up = new THREE.Mesh(new THREE.BoxGeometry(w, upH, d), fm);
      up.position.set(cx, H1 + upH / 2, cz); up.castShadow = true; up.receiveShadow = true; g.add(up);
      bld.upperMesh = up; bld.upperBox = this.addBox(x0, H1, z0, x1, h, z1, 'concrete');
    }
    // —— 室内：地板（碰撞 + 视觉）、天花板、电灯、各式装饰（v2.9：统一由 interiors.js 生成）——
    this.addBox(x0, 0, z0, x1, FY, z1, 'concrete');
    const deco = dressInterior(this, { bld, x0, z0, x1, z1, h, H1, FT, FY, cx, cz, w, d, doorSide, doorPos: dj, doorWorld, accent, ROUGH, name, floorColor: cfg.floorColor, shopStyle: cfg.shopStyle });
    const flGeo = new THREE.PlaneGeometry(w - FT * 2, d - FT * 2);
    { const uv = flGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w - FT * 2) / deco.floorTW, uv.getY(i) * (d - FT * 2) / deco.floorTH); }
    const fl = new THREE.Mesh(flGeo, deco.floorMat);
    fl.rotation.x = -Math.PI / 2; fl.position.set(cx, FY + 0.006, cz); fl.receiveShadow = true; g.add(fl);
    const clGeo = new THREE.PlaneGeometry(w - FT * 2, d - FT * 2);
    { const uv = clGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w - FT * 2) / deco.ceilTW, uv.getY(i) * (d - FT * 2) / deco.ceilTH); }
    const ceil = new THREE.Mesh(clGeo, deco.ceilMat);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, H1 - 0.02, cz); ceil.receiveShadow = true; g.add(ceil);
    bld.ceilMesh = ceil;   // v4.39：塔楼改造时可移除首层天花板（重做留楼梯井洞口的版本）
    bld.interior = { floor: deco.floorStyle, ceil: deco.ceilStyle, lamp: deco.lampStyle, lightColor: deco.lightColor, lamps: deco.lamps, meshes: deco.meshes };
    if (cfg.light !== false) { const pl = new THREE.PointLight(deco.lightColor, 22, Math.max(w, d) * 1.5, 1.7); pl.position.set(cx, H1 - 0.5, cz); g.add(pl); }

    // —— 招牌（门上方）：v4.1 每店独立招牌（cfg.shop）——
    if (cfg.shop) {
      addShopSignage(this, { x0, z0, x1, z1, H1, h, doorSide, doorPos: dj, doorWorld, name, spec: cfg.shop });
    } else {
      const sign = this._signPlane(name, accent, Math.min(w * 0.62, 6.2), 1.05, sub, ROUGH);
      const signY = H1 + (ROUGH ? 0.7 : 0.62);
      if (doorSide === 'south') sign.position.set(dj, signY, z1 + (ROUGH ? 0.12 : 0.07));
      else if (doorSide === 'north') { sign.position.set(dj, signY, z0 - (ROUGH ? 0.12 : 0.07)); sign.rotation.y = Math.PI; }
      else if (doorSide === 'east') { sign.position.set(x1 + (ROUGH ? 0.12 : 0.07), signY, dj); sign.rotation.y = Math.PI / 2; }
      else { sign.position.set(x0 - (ROUGH ? 0.12 : 0.07), signY, dj); sign.rotation.y = -Math.PI / 2; }
      g.add(sign);
    }
    // 遮阳棚
    const awn = new THREE.Mesh(new THREE.BoxGeometry(doorSide === 'east' || doorSide === 'west' ? 1.1 : doorW + 1.6, 0.08, doorSide === 'east' || doorSide === 'west' ? doorW + 1.6 : 1.1), new THREE.MeshStandardMaterial({ color: Math.floor(new THREE.Color(accent).getHex() * 0.55 + 0x111111), roughness: 0.6 }));
    const awnY = ROUGH ? H1 - 0.18 : 2.95;
    awn.position.set(doorWorld.x + (doorSide === 'east' ? 0.55 : doorSide === 'west' ? -0.55 : 0), awnY, doorWorld.z + (doorSide === 'south' ? 0.55 : doorSide === 'north' ? -0.55 : 0));
    awn.castShadow = true; g.add(awn);
    if (ROUGH && cfg.noDress !== true) this._roughDress({ x0, z0, x1, z1, h, H1, cx, cz, w, d, doorSide, doorWorld, accent });   // v2.2：粗粝外立面细节
    else if (!ROUGH && upH > 0.5) {   // v4.2：现代 / 高层立面 3D 精修
      try { bld.facade3d = dressFacade3D(this, { x0, z0, x1, z1, h, H1, upH, w, d, cx, cz, facade, accent, name }); }
      catch (e) { console.warn('facade3d', e); }
    }

    // —— 塔楼装饰：檐口 + 下沿霓虹灯带（四边）——
    if (cfg.cornice) {
      const cornMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.5, metalness: 0.55 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.32, d + 0.5), cornMat); c1.position.set(cx, H1 + 0.14, cz); c1.castShadow = true; g.add(c1);
      const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent) });
      const ring = (sw, sd, px, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.07, sd), neonMat); m.position.set(px, H1 - 0.03, pz); g.add(m); };
      ring(w + 0.56, 0.06, cx, z0 - 0.26); ring(w + 0.56, 0.06, cx, z1 + 0.26); ring(0.06, d + 0.56, x0 - 0.26, cz); ring(0.06, d + 0.56, x1 + 0.26, cz);
    }
    // —— 室内家具 ——
    for (const p of (cfg.props || [])) this._furniture(p);
    // —— 屋顶（女儿墙 / 设备），仅当 h 较低（可到达）或装饰用 ——
    if (cfg.roof) this._roofDressing({ x0, z0, x1, z1, h, ...cfg.roof });

    // —— 雷达 ——
    this.radarRects.push({ x0, z0, x1, z1, type: 'bld' });
    this._blds = this._blds || []; this._blds.push([x0, z0, x1, z1, h]);
    this.buildings.push(bld);   // v2.0：可坍塌建筑
  }

  // v2.2：粗粝外立面装饰 —— 转角壁柱 / 屋顶女儿墙 / 腰线 / 落水管 / 外墙空调 / 门头铁皮雨棚立柱 / 门灯（全部纯装饰，不加碰撞）
  _roughDress(o) {
    const g = this.group, T = this.textures, { x0, z0, x1, z1, h, H1, cx, cz, w, d, accent } = o;
    const pilMat = this._std(T.concrete, 1, { color: 0x6f695e, roughness: 0.99 });
    const bandMat = this._std(T.concrete, 1, { color: 0x5d584f, roughness: 0.99 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x35322d, roughness: 0.8, metalness: 0.35 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c4c2e, roughness: 0.85, metalness: 0.3 });
    const acMat = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.7, metalness: 0.4 });
    const add = (mesh, shadow = true) => { if (shadow) mesh.castShadow = true; g.add(mesh); return mesh; };
    // ① 四角壁柱（外凸 0.28m，从地到顶）
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.85, h + 0.15, 0.85), pilMat); m.position.set(px, (h + 0.15) / 2, pz); add(m);
    }
    // ② 屋顶女儿墙（四边矮墙，高 0.55）
    const ph = 0.55, pt = 0.32;
    let m = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, ph, pt), bandMat); m.position.set(cx, h + ph / 2, z0); add(m);
    m = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, ph, pt), bandMat); m.position.set(cx, h + ph / 2, z1); add(m);
    m = new THREE.Mesh(new THREE.BoxGeometry(pt, ph, d), bandMat); m.position.set(x0, h + ph / 2, cz); add(m);
    m = new THREE.Mesh(new THREE.BoxGeometry(pt, ph, d), bandMat); m.position.set(x1, h + ph / 2, cz); add(m);
    // ③ 腰线（一层顶 + 楼身中部）
    if (h > H1 + 2.5) {
      for (const yy of [H1 - 0.05, H1 + (h - H1) * 0.55]) {
        m = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.26, d + 0.22), bandMat); m.position.set(cx, yy, cz); add(m, false);
      }
    }
    // ④ 落水管（两个外角，从屋顶到地面）
    for (const [px, pz] of [[x0 - 0.42, z1 - 1.2], [x1 + 0.42, z0 + 1.2]]) {
      const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h + 0.3, 6), rustMat); m2.position.set(px, (h + 0.3) / 2, pz); add(m2, false);
    }
    // ⑤ 外墙空调外机 / 通风管（贴在两面墙上，避开招牌高度）
    const acs = [[x0 - 0.28, H1 + 1.6, z0 + d * 0.28], [x1 + 0.28, H1 + 2.6, z1 - d * 0.3]];
    if (h > H1 + 2.2) for (const [ax, ay, az] of acs) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.85, 1.5), acMat); ac.position.set(ax, ay, az); add(ac, false);
      const gr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.62), darkMat); gr.position.set(ax + Math.sign(ax - cx) * 0.26, ay, az); add(gr, false);
    }
    // ⑥ 门灯（门头上面一个小灯罩 + 暖光点；不发光源，省性能 —— 用自发光材质）
    const lampM = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffd890, emissiveIntensity: 1.6 });
    const out = o.doorSide === 'south' ? [0, 1] : o.doorSide === 'north' ? [0, -1] : o.doorSide === 'east' ? [1, 0] : [-1, 0];
    const lm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), lampM);
    lm.position.set(o.doorWorld.x + out[0] * 0.35, H1 - 0.62, o.doorWorld.z + out[1] * 0.35); add(lm, false);
  }

  // 室内外家具（视觉 + 碰撞）
  _furniture(p) {
    if (isShopProp(p.type)) return buildShopProp(this, p);   // v4.1：店铺专用陈设（灶台 / 菜单牌 / 冷藏柜 / 网咖机位 / 货架 …）
    const g = this.group;
    const solid = p.solid !== false;
    const col = p.color !== undefined ? p.color : 0x5a4632;
    if (p.type === 'counter') {
      const w = p.w || 3, d = p.d || 1, h = p.h || 1.05;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.1 }));
      m.position.set(p.x, 0.15 + h / 2, p.z); m.rotation.y = p.rot || 0; m.castShadow = true; m.receiveShadow = true; g.add(m);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.07, d + 0.16), new THREE.MeshStandardMaterial({ color: p.top !== undefined ? p.top : 0xd9dde4, roughness: 0.3, metalness: 0.4 }));
      top.position.set(p.x, 0.15 + h + 0.035, p.z); top.rotation.y = p.rot || 0; g.add(top);
      if (solid) { const rw = Math.abs(Math.cos(p.rot || 0)) > 0.7 ? w / 2 + 0.08 : d / 2 + 0.08, rd = Math.abs(Math.cos(p.rot || 0)) > 0.7 ? d / 2 + 0.08 : w / 2 + 0.08; this.addBox(p.x - rw, 0, p.z - rd, p.x + rw, 0.15 + h + 0.05, p.z + rd, 'wood'); }
    } else if (p.type === 'shelf') {
      const w = p.w || 1.0, d = p.d || 3.0, h = p.h || 2.05;
      const rot = p.rot || 0, swapped = Math.abs(Math.sin(rot)) > 0.7;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.55, metalness: 0.55 }));
      m.position.set(p.x, 0.15 + h / 2, p.z); m.rotation.y = rot; m.castShadow = true; m.receiveShadow = true; g.add(m);
      // 层板 + 货品色块
      for (let s = 0; s < 4; s++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.05, d * 0.92), new THREE.MeshStandardMaterial({ color: 0x8f98a4, roughness: 0.4, metalness: 0.6 }));
        b.position.set(p.x, 0.15 + 0.38 + s * 0.42, p.z); b.rotation.y = rot; g.add(b);
        for (let k = 0; k < 3; k++) {
          const hh = 0.16 + this.rnd() * 0.16;
          const bx = new THREE.Mesh(new THREE.BoxGeometry(0.32 + this.rnd() * 0.2, hh, 0.3), new THREE.MeshStandardMaterial({ color: [0xd03a3a, 0x3a7bd0, 0x3ab06a, 0xe0a030, 0x8a56c8, 0xd0d3d8][Math.floor(this.rnd() * 6)], roughness: 0.6 }));
          const off = (k - 1) * (d * 0.29);
          bx.position.set(p.x + (swapped ? off : 0), 0.15 + 0.42 + s * 0.42 + hh / 2, p.z + (swapped ? 0 : off)); bx.rotation.y = rot; g.add(bx);
        }
      }
      if (solid) { const hw = swapped ? d / 2 : w / 2, hd = swapped ? w / 2 : d / 2; this.addBox(p.x - hw, 0, p.z - hd, p.x + hw, 0.15 + h, p.z + hd, 'metal'); }
    } else if (p.type === 'vault') {
      // 银行金库门（装饰 + 碰撞）
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w || 2.8, p.h || 2.7, 0.45), new THREE.MeshStandardMaterial({ color: 0x4a525d, roughness: 0.3, metalness: 0.9 }));
      m.position.set(p.x, 0.15 + (p.h || 2.7) / 2, p.z); m.castShadow = true; g.add(m);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 10, 26), new THREE.MeshStandardMaterial({ color: 0xffc23d, roughness: 0.25, metalness: 1.0, emissive: 0x7a5a10, emissiveIntensity: 0.5 }));
      wheel.position.set(p.x, 0.15 + (p.h || 2.7) * 0.55, p.z + 0.28); g.add(wheel);
      for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0xffc23d, metalness: 1, roughness: 0.3 })); sp.position.set(p.x, 0.15 + (p.h || 2.7) * 0.55, p.z + 0.28); sp.rotation.z = i * Math.PI / 3; g.add(sp); }
      this.addBox(p.x - (p.w || 2.8) / 2, 0, p.z - 0.28, p.x + (p.w || 2.8) / 2, 0.15 + (p.h || 2.7), p.z + 0.28, 'metal');
    } else if (p.type === 'bed') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 2.0), new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.8 }));
      m.position.set(p.x, 0.15 + 0.28, p.z); m.castShadow = true; g.add(m);
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.35), new THREE.MeshStandardMaterial({ color: 0xf3f5f8, roughness: 0.9 }));
      pil.position.set(p.x, 0.15 + 0.6, p.z - 0.75); g.add(pil);
      this.addBox(p.x - 0.55, 0, p.z - 1.05, p.x + 0.55, 0.15 + 0.58, p.z + 1.05, 'wood');
    } else if (p.type === 'ac') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w || 1.2, 0.85, p.d || 1.0), new THREE.MeshStandardMaterial({ color: 0x9aa2ac, roughness: 0.6, metalness: 0.5 }));
      m.position.set(p.x, (p.y || 0) + 0.45, p.z); m.castShadow = true; g.add(m);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 }));
      fan.rotation.x = Math.PI / 2; fan.position.set(p.x, (p.y || 0) + 0.45, p.z + (p.d || 1.0) / 2 + 0.02); g.add(fan);
      if (solid) this.addBox(p.x - (p.w || 1.2) / 2, p.y || 0, p.z - (p.d || 1.0) / 2, p.x + (p.w || 1.2) / 2, (p.y || 0) + 0.88, p.z + (p.d || 1.0) / 2, 'metal');
    } else if (p.type === 'tank') {
      const y0 = p.y || 0;
      for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.7, roughness: 0.5 })); leg.position.set(p.x + ox, y0 + 0.45, p.z + oz); g.add(leg); }
      const tk = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.5, 20), new THREE.MeshStandardMaterial({ color: 0x6d7b88, roughness: 0.5, metalness: 0.55 }));
      tk.position.set(p.x, y0 + 1.65, p.z); tk.castShadow = true; g.add(tk);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.4, 20), new THREE.MeshStandardMaterial({ color: 0x5b6875, roughness: 0.5, metalness: 0.55 })); cap.position.set(p.x, y0 + 2.6, p.z); g.add(cap);
      if (solid) this.addBox(p.x - 1.0, y0, p.z - 1.0, p.x + 1.0, y0 + 2.85, p.z + 1.0, 'metal');
    } else if (p.type === 'box') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w || 1, p.h || 1, p.d || 1), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, metalness: 0.2 }));
      m.position.set(p.x, (p.y || 0) + (p.h || 1) / 2, p.z); m.castShadow = true; m.receiveShadow = true; g.add(m);
      if (solid) this.addBox(p.x - (p.w || 1) / 2, p.y || 0, p.z - (p.d || 1) / 2, p.x + (p.w || 1) / 2, (p.y || 0) + (p.h || 1), p.z + (p.d || 1) / 2, 'concrete');
    } else if (p.type === 'sofa') {
      // 沙发 / 影院座椅（靠背在 +z 侧；rot=π 时朝向 +z）
      const w = p.w || 2.0, d = p.d || 0.9, rot = p.rot || 0;
      const fab = new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, metalness: 0.02 });
      const legM = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.5, metalness: 0.6 });
      const grp = new THREE.Group(); grp.position.set(p.x, 0.15, p.z); grp.rotation.y = rot; g.add(grp);
      const mk = (sw, sh, sd, m2, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), m2); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
      mk(w, 0.2, d, fab, 0, 0.22, 0);
      const n = Math.max(1, Math.round(w / 0.72)), cw = w / n - 0.05;
      for (let i = 0; i < n; i++) mk(cw, 0.14, d - 0.24, fab, -w / 2 + cw / 2 + 0.025 + i * (w / n), 0.38, -0.05);
      mk(w, 0.54, 0.2, fab, 0, 0.51, d / 2 - 0.1);
      for (const sgn of [-1, 1]) mk(0.18, 0.42, d, fab, sgn * (w / 2 - 0.09), 0.4, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(0.08, 0.12, 0.08, legM, sx * (w / 2 - 0.08), 0.06, sz * (d / 2 - 0.08));
      if (solid) { const sw = Math.abs(Math.cos(rot)) > 0.7 ? w / 2 : d / 2, sd = Math.abs(Math.cos(rot)) > 0.7 ? d / 2 : w / 2; this.addBox(p.x - sw, 0, p.z - sd, p.x + sw, 0.15 + 0.74, p.z + sd, 'wood'); }
    } else if (p.type === 'plant') {
      // 盆栽：花盆 + 树干 + 低多边形叶团
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.85 })); pot.position.set(p.x, 0.15 + 0.25, p.z); pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 })); trunk.position.set(p.x, 0.15 + 0.95, p.z); trunk.castShadow = true; g.add(trunk);
      const leaf = new THREE.MeshStandardMaterial({ color: 0x2f7a4a, roughness: 0.8, flatShading: true });
      for (const [ox, oy, oz, rr] of [[0, 1.78, 0, 0.55], [0.32, 1.5, 0.14, 0.4], [-0.3, 1.56, -0.1, 0.42], [0.04, 1.46, -0.32, 0.38]]) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 0), leaf); l.position.set(p.x + ox, 0.15 + oy, p.z + oz); l.castShadow = true; g.add(l); }
      if (solid) this.addBox(p.x - 0.32, 0, p.z - 0.32, p.x + 0.32, 0.15 + 0.55, p.z + 0.32, 'wood');
    } else if (p.type === 'desk') {
      // 办公桌 + 抽屉柜 + 显示器（发光屏）+ 键盘 + 办公椅
      const w = p.w || 1.8, d = p.d || 0.8, rot = p.rot || 0;
      const topM = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.1 });
      const legM = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.6 });
      const grp = new THREE.Group(); grp.position.set(p.x, 0.15, p.z); grp.rotation.y = rot; g.add(grp);
      const mk = (sw, sh, sd, m2, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), m2); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
      mk(w, 0.06, d, topM, 0, 0.76, 0);
      for (const sx of [-1, 1]) mk(0.07, 0.74, d - 0.08, legM, sx * (w / 2 - 0.07), 0.37, 0);
      mk(0.46, 0.5, d - 0.16, legM, w / 2 - 0.32, 0.42, 0);
      mk(0.58, 0.36, 0.035, new THREE.MeshStandardMaterial({ color: 0x101317, roughness: 0.4 }), -0.2, 1.02, 0.16);
      mk(0.08, 0.14, 0.08, legM, -0.2, 0.83, 0.16);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), new THREE.MeshStandardMaterial({ color: 0x8fd3ff, emissive: 0x3a8fd0, emissiveIntensity: 0.9, roughness: 0.4 }));
      scr.position.set(-0.2, 1.02, 0.138); scr.rotation.y = Math.PI; grp.add(scr);
      mk(0.44, 0.025, 0.15, legM, -0.2, 0.8, -0.12);   // 键盘
      // 办公椅
      mk(0.48, 0.08, 0.46, legM, -0.2, 0.5, -0.62); mk(0.46, 0.5, 0.07, legM, -0.2, 0.78, -0.84); mk(0.06, 0.46, 0.06, legM, -0.2, 0.26, -0.62);
      if (solid) { const sw = Math.abs(Math.cos(rot)) > 0.7 ? w / 2 : d / 2, sd = Math.abs(Math.cos(rot)) > 0.7 ? d / 2 : w / 2; this.addBox(p.x - sw, 0, p.z - sd, p.x + sw, 0.15 + 0.82, p.z + sd, 'wood'); }
    } else if (p.type === 'arc') {
      // 街机 / 网吧机（发光屏幕 + 摇杆 + 灯箱）
      const rot = p.rot || 0;
      const grp = new THREE.Group(); grp.position.set(p.x, 0.15, p.z); grp.rotation.y = rot; g.add(grp);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.7, 0.82), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.25 })); body.position.y = 0.85; body.castShadow = true; body.receiveShadow = true; grp.add(body);
      const ctrl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5, metalness: 0.3 })); ctrl.position.set(0, 0.93, -0.46); grp.add(ctrl);
      const sc = p.scr || 0x3ee6ff;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.54), new THREE.MeshStandardMaterial({ color: sc, emissive: sc, emissiveIntensity: 1.3, roughness: 0.3 }));
      scr.position.set(0, 1.3, -0.414); scr.rotation.y = Math.PI; grp.add(scr);
      // 两侧霓虹灯条 + 投币门 + 投币口
      const neonMat = new THREE.MeshStandardMaterial({ color: sc, emissive: sc, emissiveIntensity: 1.4, roughness: 0.4 });
      for (const sgn of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.42, 0.06), neonMat); st.position.set(sgn * 0.395, 0.9, -0.12); grp.add(st); }
      const coin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.035), new THREE.MeshStandardMaterial({ color: 0x2b3038, metalness: 0.7, roughness: 0.4 })); coin.position.set(0, 0.42, -0.42); grp.add(coin);
      for (const sgn of [-1, 1]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.02), new THREE.MeshStandardMaterial({ color: 0xffd34a, emissive: 0xffc23d, emissiveIntensity: 0.9 })); sl.position.set(sgn * 0.08, 0.44, -0.442); grp.add(sl); }
      const kick = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.86), new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.6 })); kick.position.set(0, 0.06, 0); grp.add(kick);
      const marq = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.15), new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc23d, emissiveIntensity: 1.2 })); marq.position.set(0, 1.645, -0.414); marq.rotation.y = Math.PI; grp.add(marq);
      for (const sgn of [-1, 1]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 6), new THREE.MeshStandardMaterial({ color: 0xcfd6e0, metalness: 0.8, roughness: 0.3 })); st.position.set(sgn * 0.2, 1.0, -0.48); grp.add(st);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe23a3a, roughness: 0.4 })); ball.position.set(sgn * 0.2, 1.055, -0.48); grp.add(ball);
      }
      for (let i = 0; i < 3; i++) { const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 8), new THREE.MeshStandardMaterial({ color: [0xffd34a, 0x4fd6ff, 0x6bff9a][i], emissive: [0xffd34a, 0x4fd6ff, 0x6bff9a][i], emissiveIntensity: 0.8 })); bt.position.set(0.06 + i * 0.075, 1.01, -0.52); grp.add(bt); }
      if (solid) { const sw = Math.abs(Math.cos(rot)) > 0.7 ? 0.4 : 0.44, sd = Math.abs(Math.cos(rot)) > 0.7 ? 0.44 : 0.4; this.addBox(p.x - sw, 0, p.z - sd, p.x + sw, 0.15 + 1.72, p.z + sd, 'metal'); }
    } else if (p.type === 'screen') {
      // 影院银幕（面向 -z）
      const w = p.w || 8, h = Math.min(p.h || 3.2, 2.5), by = 0.15 + 0.55 + h / 2;   // v1.5：限制在层高内（顶 3.2m）
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.16), new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.6 })); frame.position.set(p.x, by, p.z); g.add(frame);
      const tex = this._decalTex('cinescr', 512, 192, (x) => { const gr = x.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#2a4a7a'); gr.addColorStop(0.5, '#c46a3a'); gr.addColorStop(1, '#131c2c'); x.fillStyle = gr; x.fillRect(0, 0, 512, 192); x.fillStyle = '#ffe9b0'; x.font = 'bold 50px "Microsoft YaHei", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NEON 影城 · 正在放映', 256, 96); });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.5 }));
      scr.position.set(p.x, by, p.z - 0.09); scr.rotation.y = Math.PI; g.add(scr);
      if (solid) this.addBox(p.x - w / 2, 0, p.z - 0.14, p.x + w / 2, by + h / 2 + 0.1, p.z + 0.14, 'concrete');
    } else if (p.type === 'glb') {
      // v1.7：外部模型（Kenney Furniture Kit · CC0，GLB 在 public/models/furniture/）
      // p.model = 模型 slug；p.h / p.w / p.scale = 目标高度 / 最大水平边 / 直接缩放；p.y 为基准面（默认室内地面 0.15）
      this.models.request(p.model, { x: p.x, y: (p.y !== undefined ? p.y : 0.15), z: p.z, rot: p.rot || 0, h: p.h, w: p.w, scale: p.scale });
      if (solid && p.col) this.addBox(p.x - p.col[0] / 2, 0, p.z - p.col[1] / 2, p.x + p.col[0] / 2, 0.15 + (p.colH || 0.8), p.z + p.col[1] / 2, p.colMat || 'wood');
    }
  }

  // v1.7：办公工位（GLB：办公桌 + 椅子 + 显示器 + 键盘 + 鼠标 / 笔记本），rot=0 时椅子在 -z 侧（人坐 -z 朝 +z）
  _workstation(x, z, rot = 0, opt = {}) {
    const g = this.models, y = 0.15;
    const c = Math.cos(rot), sn = Math.sin(rot);
    // 局部偏移 (lx, lz) → 世界坐标（绕 y 旋转 rot）
    const lx = (ox, oz) => ({ x: x + ox * c + oz * sn, z: z - ox * sn + oz * c });
    const top = y + (opt.deskH || 0.76);
    g.request('desk', { x, y, z, rot, h: opt.deskH || 0.76 });
    this.addBox(x - 0.68, 0, z - 0.34, x + 0.68, top + 0.04, z + 0.34, 'wood');
    const p1 = lx(-0.22, 0.02);
    g.request(opt.laptop ? 'laptop' : 'computer-screen-furniture-kit', { x: p1.x, y: top + 0.01, z: p1.z, rot, h: opt.laptop ? 0.2 : 0.42 });
    if (!opt.laptop) {
      const p2 = lx(-0.22, -0.2), p3 = lx(0.05, -0.2);
      g.request('computer-keyboard', { x: p2.x, y: top + 0.01, z: p2.z, rot, w: 0.42 });
      g.request('computer-mouse', { x: p3.x, y: top + 0.01, z: p3.z, rot, w: 0.09 });
    }
    // 办公椅（放在桌前）
    const ch = lx(-0.18, -0.62);
    g.request('chair-desk', { x: ch.x, y, z: ch.z, rot: rot + Math.PI, h: 0.96 });
    // 职员座位（NPC 坐这里）
    if (!opt.empty) {
      const sp = lx(-0.18, -0.55);
      this.npcSpots.push({ x: sp.x, z: sp.z, yaw: rot + Math.PI, kind: 'sit', desk: { x, z, rot } });
    }
  }

  // v1.7：办公区陈设（文件柜容器位由调用方 push 到 lootSpots）
  _office(ox, oz, rot, cols = 2) {
    const c = Math.cos(rot), sn = Math.sin(rot);
    const L = (dx, dz) => ({ x: ox + dx * c + dz * sn, z: oz - dx * sn + dz * c });
    for (let i = 0; i < cols; i++) { const p = L((i - (cols - 1) / 2) * 2.3, 0); this._workstation(p.x, p.z, rot, { laptop: i === cols - 1 }); }
    // 角落陈设：书架 + 盆栽 + 饮水机 / 咖啡机 / 微波炉（GLB；无碰撞或小碰撞）
    const p1 = L(-1.0 - cols * 0.4, 2.3), p2 = L(1.0 + cols * 0.4, 2.3);
    this._furniture({ type: 'glb', model: 'bookcase-closed-wide', x: p1.x, z: p1.z, rot: rot + Math.PI, h: 1.95, col: [1.6, 0.42], colH: 1.95 });
    this._furniture({ type: 'glb', model: 'potted-plant', x: p2.x, z: p2.z, rot, h: 1.1, col: [0.45, 0.45], colH: 1.0, colMat: 'wood' });
    const p3 = L(cols * 0.5, 2.5);
    this._furniture({ type: 'glb', model: 'kitchen-coffee-machine', x: p3.x, z: p3.z, rot: rot + Math.PI, h: 0.42 });
  }

  // 屋顶装饰：女儿墙（可碰撞）+ 空调 / 水箱 / 天线
  _roofDressing(o) {
    const { x0, z0, x1, z1, h } = o;
    const g = this.group;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8d939c, roughness: 0.85, metalness: 0.05 });
    const gaps = o.gaps || [];   // [{side:'east', a, b}] 女儿墙缺口（楼梯入口）
    const H = 0.95, T = 0.28;
    const seg = (ax0, az0, ax1, az1) => {
      const ww = ax1 - ax0, dd = az1 - az0;
      const m = new THREE.Mesh(new THREE.BoxGeometry(ww, H, dd), wallMat); m.position.set((ax0 + ax1) / 2, h + H / 2, (az0 + az1) / 2); m.castShadow = true; g.add(m);
      if (o.parapetSolid !== false) this.addBox(ax0, h, az0, ax1, h + H, az1, 'concrete');
    };
    const hasGap = (side) => gaps.filter(gp => gp.side === side);
    // 各边（按缺口切分）
    const line = (side, a0, a1, mk) => { const gs = hasGap(side).sort((p, q) => p.a - q.a); let cur = a0; for (const gp of gs) { if (gp.a > cur) mk(cur, gp.a); cur = Math.max(cur, gp.b); } if (a1 > cur) mk(cur, a1); };
    line('south', x0, x1, (a, b) => seg(a, z1 - T, b, z1));
    line('north', x0, x1, (a, b) => seg(a, z0, b, z0 + T));
    line('west', z0, z1, (a, b) => seg(x0, a, x0 + T, b));
    line('east', z0, z1, (a, b) => seg(x1 - T, a, x1, b));
    // 设备（v4.2：登记占位，供屋顶系统 2.0 避让，避免新旧屋顶物件重叠）
    this._roofOcc = this._roofOcc || [];
    for (const gp of gaps) {
      const mid = (gp.a + gp.b) / 2, half = Math.abs(gp.b - gp.a) / 2 + 0.5;
      const px = gp.side === 'east' ? x1 - 1.2 : gp.side === 'west' ? x0 + 1.2 : mid;
      const pz = gp.side === 'south' ? z1 - 1.2 : gp.side === 'north' ? z0 + 1.2 : mid;
      this._roofOcc.push({ x: px, z: pz, r: half });
    }
    for (const p of (o.props || [])) {
      const rr = p.type === 'tank' ? 1.55 : Math.hypot((p.w || 1.5) / 2, (p.d || 1.3) / 2) + 0.25;
      this._roofOcc.push({ x: p.x, z: p.z, r: rr });
      this._furniture({ ...p, y: p.y !== undefined ? h + p.y : h });
    }
    if (o.antenna) this._roofOcc.push({ x: o.antenna[0], z: o.antenna[1], r: 1.0 });
    // 天线
    if (o.antenna) {
      const ax = o.antenna[0], az = o.antenna[1];
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.5, 8), new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.8, roughness: 0.4 }));
      mast.position.set(ax, h + 2.25, az); g.add(mast);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3d5a })); tip.position.set(ax, h + 4.55, az); g.add(tip);
      for (let i = 0; i < 3; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1 - i * 0.25, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.8, roughness: 0.4 })); bar.position.set(ax, h + 3.1 + i * 0.42, az); g.add(bar); }
    }
  }

  /* ═══════════════════════ 四个内街区（可进入） ═══════════════════════ */
  _buildInnerBlocks() {
    // NW ── OI 银行
    this._enterableBuilding({
      x0: -17, z0: -17, x1: -5, z1: -5, h: 11.2, name: 'OI 银行', sub: 'OI BANK · 24H ATM', accent: '#ffc23d', facade: 0x8a93a1,
      doorSide: 'east', doorPos: -11.2, floorColor: 0x4a4034,
      props: [
        { type: 'counter', x: -11.0, z: -7.6, w: 5.2, d: 1.0, color: 0x5a4632, top: 0xcaa24a },
        { type: 'vault', x: -11.0, z: -16.35, w: 2.8, h: 2.75 },
        { type: 'shelf', x: -6.0, z: -13.6, w: 0.9, d: 3.0, h: 2.0, rot: 0 },
        { type: 'box', x: -15.6, z: -16.2, w: 1.0, h: 0.8, d: 0.8, color: 0x3a4450 },
      ],
      roof: { props: [{ type: 'ac', x: -12.5, z: -12.5, w: 1.6, d: 1.2 }, { type: 'ac', x: -8.0, z: -8.0, w: 1.2, d: 1.0 }, { type: 'tank', x: -8.5, z: -14.0 }], antenna: [-14.0, -7.5] },
    });
    this.lootSpots.push(
      { id: 'bank_safe', kind: 'safe', x: -14.4, z: -14.9, y: 0.15, yaw: 0.5 },
      { id: 'bank_tool', kind: 'toolbox', x: -6.5, z: -15.9, y: 0.15, yaw: 0 },
      { id: 'bank_trash', kind: 'trash', x: -15.6, z: -9.5, y: 0.15, yaw: 0 },
    );

    // NE ── 仁和医院
    this._enterableBuilding({
      x0: 5, z0: -17, x1: 17, z1: -5, h: 9.4, name: '仁和医院', sub: 'RENHE HOSPITAL · 急诊', accent: '#5dff8a', facade: 0xc9d3dc,
      doorSide: 'south', doorPos: 11, floorColor: 0x76828c,
      props: [
        { type: 'bed', x: 7.6, z: -13.6 }, { type: 'bed', x: 7.6, z: -10.2 },
        { type: 'counter', x: 13.4, z: -7.9, w: 2.8, d: 1.0, color: 0xdfe6ea, top: 0x7cc7a2 },
        { type: 'shelf', x: 16.1, z: -12.0, w: 0.9, d: 2.8, h: 2.0 },
        { type: 'box', x: 15.8, z: -16.2, w: 0.9, h: 0.9, d: 0.7, color: 0xdde2e8 },
      ],
      roof: { props: [{ type: 'ac', x: 8.0, z: -9.0, w: 1.5, d: 1.1 }, { type: 'ac', x: 14.0, z: -13.5, w: 1.3, d: 1.0 }], antenna: [15.2, -6.4] },
    });
    this.lootSpots.push(
      { id: 'hosp_med1', kind: 'medcab', x: 9.2, z: -16.35, y: 0.15, yaw: 0 },
      { id: 'hosp_med2', kind: 'medcab', x: 13.6, z: -16.35, y: 0.15, yaw: 0 },
      { id: 'hosp_trash', kind: 'trash', x: 5.9, z: -6.3, y: 0.15, yaw: 0 },
      { id: 'hosp_safe', kind: 'safe', x: 5.95, z: -16.2, y: 0.15, yaw: 0 },          // v1.5 药房保险箱
    );

    // SW ── 黑鹰军械
    this._enterableBuilding({
      x0: -17, z0: 5, x1: -5, z1: 17, h: 8.6, name: '黑鹰军械', sub: 'BLACKHAWK ARMS · 弹药 / 护甲', accent: '#ff7a45', facade: 0x6e6a62,
      doorSide: 'north', doorPos: -11, floorColor: 0x3e4440,
      props: [
        { type: 'shelf', x: -15.9, z: 11.4, w: 0.95, d: 3.4, h: 2.05 },
        { type: 'shelf', x: -6.1, z: 11.4, w: 0.95, d: 3.4, h: 2.05 },
        { type: 'counter', x: -11.0, z: 15.3, w: 4.4, d: 1.0, color: 0x3a4136, top: 0x5c6b4b },
        { type: 'box', x: -14.6, z: 6.6, w: 0.9, h: 0.55, d: 0.7, color: 0x4a4f3a },
      ],
      roof: { props: [{ type: 'ac', x: -12.8, z: 10.5, w: 1.5, d: 1.1 }, { type: 'tank', x: -7.6, z: 8.4 }] },
    });
    this.lootSpots.push(
      { id: 'arms_mil1', kind: 'military', x: -14.6, z: 16.3, y: 0.15, yaw: 0 },
      { id: 'arms_mil2', kind: 'military', x: -7.4, z: 16.3, y: 0.15, yaw: 0 },
      { id: 'arms_show', kind: 'military', x: -13.2, z: 9.4, y: 0.15, yaw: 0.6, preset: true, items: [{ id: 'ammo_9mm', n: 1 }, { id: 'bandage', n: 1 }, { id: 'keycard', n: 1 }] },
      { id: 'arms_safe', kind: 'safe', x: -5.95, z: 16.1, y: 0.15, yaw: 0 },          // v1.5 枪柜保险箱
    );

    // SE ── 霓虹公寓（可进入大堂 + 外挂楼梯上屋顶）
    this._enterableBuilding({
      x0: 4.6, z0: 4.6, x1: 13.5, z1: 17.4, h: 7.0, name: '霓虹公寓', sub: 'NEON APARTMENTS · 屋顶可达', accent: '#ff3d81', facade: 0x7c6a90,
      doorSide: 'west', doorPos: 11.0, floorColor: 0x54505e,
      props: [
        { type: 'counter', x: 8.2, z: 7.4, w: 2.4, d: 1.0, color: 0x453b4f, top: 0xd7c4e6 },
        { type: 'shelf', x: 12.9, z: 11.0, w: 0.85, d: 2.6, h: 2.0 },
      ],
      roof: { gaps: [{ side: 'east', a: 8.15, b: 9.55 }], props: [{ type: 'tank', x: 7.2, z: 6.2 }, { type: 'ac', x: 12.2, z: 15.6, w: 1.1, d: 1.0 }, { type: 'ac', x: 5.8, z: 12.4, w: 1.0, d: 0.9 }], antenna: [5.5, 16.4] },
    });
    this.lootSpots.push(
      { id: 'apt_trash', kind: 'trash', x: 5.6, z: 16.4, y: 0.15, yaw: 0 },
      { id: 'apt_tool', kind: 'toolbox', x: 12.4, z: 15.9, y: 0.15, yaw: 0 },
      { id: 'roof_safe', kind: 'safe', x: 10.4, z: 7.2, y: 7.0, yaw: 0.4 },
      { id: 'roof_mil', kind: 'military', x: 12.6, z: 12.4, y: 7.0, yaw: -0.5 },
    );
    this._buildApartmentStairs();

    // ══════════ v1.3 新增：外围环街区的 4 栋可进入建筑（便利店 / 拉面 / 汽修 / 健身房） ══════════

    // 北·西块 (−26..−4, −56..−34) ── 24H 便利店
    this._enterableBuilding({
      x0: -23, z0: -53, x1: -7, z1: -37, h: 6.4, name: '24H 便利店', sub: 'CONVENIENCE STORE · 24H', accent: '#7dffb0', facade: 0x9a7b5c,
      doorSide: 'south', doorPos: -15, floorColor: 0x5a5348,
      shop: LEGACY_SHOP['24H 便利店'], shopStyle: { floor: 'tileCheck', ceil: 'panelBar', lamp: 'panel', light: 0xfff6e8 },
      props: [
        { type: 'counter', x: -9.6, z: -40.4, w: 3.0, d: 1.0, color: 0x5a4632, top: 0xd9dde4 },
        { type: 'cashReg', x: -10.4, z: -40.4, y: 1.36, rot: 0 },
        { type: 'shelf', x: -19.6, z: -47.0, w: 0.9, d: 3.0, h: 2.0 },
        { type: 'shelf', x: -19.6, z: -41.6, w: 0.9, d: 3.0, h: 2.0 },
        { type: 'shelf', x: -12.2, z: -48.6, w: 0.9, d: 3.0, h: 2.0 },
        { type: 'box', x: -20.4, z: -51.0, w: 1.0, h: 0.9, d: 1.0, color: 0x4a4f3a },
        { type: 'fridge', x: -22.15, z: -50.0, rot: Math.PI / 2, w: 1.3, d: 0.72, h: 2.05 },
        { type: 'freezer', x: -21.6, z: -39.6, rot: Math.PI / 2, w: 1.5, d: 0.8 },
        { type: 'poster', x: -15, z: -52.55, rot: 0, y: 2.75, key: '24h', w: 2.4, h: 0.8, title: '24H 便利店', text: ['热食 · 冷饮 · 日用品', '全天营业 欢迎光临'], bg: '#0d2a1a', accent: '#7dffb0', emoji: '🏪' },
        { type: 'waterCooler', x: -8.3, z: -52.0, rot: 0 },
      ],
      roof: { props: [{ type: 'ac', x: -20.0, z: -50.0, w: 1.5, d: 1.1 }, { type: 'ac', x: -10.0, z: -51.0, w: 1.2, d: 1.0 }], antenna: [-8.5, -39.5] },
    });
    this.lootSpots.push(
      { id: 'conv_safe', kind: 'safe', x: -8.6, z: -50.8, y: 0.15, yaw: -0.4 },
      { id: 'conv_trash', kind: 'trash', x: -21.8, z: -38.6, y: 0.15, yaw: 0 },
      { id: 'conv_tool', kind: 'toolbox', x: -14.2, z: -44.8, y: 0.15, yaw: 0.4 },
    );

    // 北·东块 (4..26, −56..−34) ── 一乐拉面
    this._enterableBuilding({
      x0: 7, z0: -53, x1: 23, z1: -37, h: 6.0, name: '一乐拉面', sub: 'RAMEN · 营业中', accent: '#ff5a3c', facade: 0x8a6a55,
      doorSide: 'south', doorPos: 13.5, floorColor: 0x5a4638,
      shop: LEGACY_SHOP['一乐拉面'], shopStyle: { floor: 'plankOak', ceil: 'tin', lamp: 'pendant', light: 0xffd2a0 },
      props: [
        { type: 'counter', x: 18.6, z: -46.0, w: 1.0, d: 6.5, color: 0x5a3c2a, top: 0xd9b382 },
        { type: 'shelf', x: 21.9, z: -47.0, w: 0.9, d: 3.2, h: 2.0 },
        { type: 'stove', x: 21.2, z: -51.0, rot: Math.PI / 2, w: 2.0, d: 0.85 },
        { type: 'steamer', x: 21.1, z: -41.2, rot: Math.PI / 2 },
        { type: 'menuBoard', x: 22.58, z: -46.0, rot: -Math.PI / 2, y: 2.55, w: 2.8, h: 1.0, title: '一乐拉面 · 菜单', text: ['豚骨拉面 $20   叉烧拉面 $28', '味噌汤 $8   溏心蛋 $3'], bg: '#7a1414', accent: '#ffd34a', emoji: '🍜' },
        { type: 'diningTable', x: 10.6, z: -45.2, rot: 0, w: 1.1, color: 0x7a5232, stool: 0x9a3a2e },
        { type: 'diningTable', x: 10.6, z: -49.4, rot: 0, w: 1.1, color: 0x7a5232, stool: 0x9a3a2e },
        { type: 'diningTable', x: 14.8, z: -49.8, rot: 0, w: 1.1, color: 0x7a5232, stool: 0x9a3a2e },
        { type: 'poster', x: 13.5, z: -52.55, rot: 0, y: 2.6, key: 'ramen', w: 1.4, h: 1.1, title: '一乐拉面', text: ['秘制豚骨', '现熬 12 小时', '招牌叉烧'], bg: '#7a1414', accent: '#ffd34a', emoji: '🍜' },
        { type: 'box', x: 10.6, z: -39.3, w: 1.6, h: 0.9, d: 0.8, color: 0x3f3a33 },
      ],
      roof: { props: [{ type: 'ac', x: 10.0, z: -50.0, w: 1.5, d: 1.1 }, { type: 'ac', x: 19.0, z: -40.0, w: 1.2, d: 1.0 }], antenna: [21.8, -51.5] },
    });
    this.lootSpots.push(
      { id: 'ramen_trash', kind: 'trash', x: 8.2, z: -51.8, y: 0.15, yaw: 0 },
      { id: 'ramen_tool', kind: 'toolbox', x: 21.0, z: -40.4, y: 0.15, yaw: 0.3 },
      { id: 'ramen_safe', kind: 'safe', x: 21.9, z: -52.0, y: 0.15, yaw: 0 },         // v1.5 收银保险箱
    );

    // 西块 (−56..−34, 4..26) ── 阿强汽修
    this._enterableBuilding({
      x0: -53, z0: 7, x1: -37, z1: 23, h: 7.2, name: '阿强汽修', sub: 'AUTO REPAIR · 修车 / 改装', accent: '#ffb648', facade: 0x6b6e73,
      doorSide: 'east', doorPos: 15, floorColor: 0x474b50,
      shop: LEGACY_SHOP['阿强汽修'], shopStyle: { floor: 'diamond', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
      props: [
        { type: 'shelf', x: -51.9, z: 11.0, w: 0.9, d: 3.4, h: 2.05 },
        { type: 'shelf', x: -51.9, z: 18.6, w: 0.9, d: 3.4, h: 2.05 },
        { type: 'counter', x: -49.0, z: 20.8, w: 3.4, d: 1.0, color: 0x3b4046, top: 0x8a9099 },
        { type: 'carLift', x: -43.0, z: 14.5, rot: 0, w: 2.8, h: 2.6 },
        { type: 'tireStack', x: -51.6, z: 14.8, rot: 0, r: 0.42, n: 4 },
        { type: 'oilBarrel', x: -38.6, z: 9.0, rot: 0, n: 3, seed: 1 },
        { type: 'toolWall', x: -52.55, z: 15.0, rot: Math.PI / 2, w: 2.4, h: 1.4 },
        { type: 'poster', x: -45.0, z: 7.45, rot: 0, y: 2.55, key: 'aq', w: 2.4, h: 0.8, title: '阿强汽修', text: ['修车 · 钣金 · 喷漆', '轮胎 · 电瓶 · 道路救援'], bg: '#1c1f24', accent: '#ffb648', emoji: '🛠' },
        { type: 'box', x: -44.6, z: 10.6, w: 1.6, h: 1.0, d: 1.2, color: 0x30353b },
        { type: 'box', x: -44.2, z: 20.0, w: 1.2, h: 1.2, d: 1.2, color: 0x1e2126 },
      ],
      roof: { props: [{ type: 'tank', x: -49.0, z: 10.5 }, { type: 'ac', x: -40.5, z: 19.5, w: 1.5, d: 1.1 }], antenna: [-40.0, 9.5] },
    });
    this.lootSpots.push(
      { id: 'repair_tool1', kind: 'toolbox', x: -46.6, z: 13.4, y: 0.15, yaw: 0 },
      { id: 'repair_tool2', kind: 'toolbox', x: -46.6, z: 17.0, y: 0.15, yaw: 0 },
      { id: 'repair_mil', kind: 'military', x: -51.6, z: 21.8, y: 0.15, yaw: 1.57 },
      { id: 'repair_trash', kind: 'trash', x: -45.0, z: 8.2, y: 0.15, yaw: 0 },
      { id: 'repair_safe', kind: 'safe', x: -37.95, z: 21.9, y: 0.15, yaw: 0 },       // v1.5 汽修店保险箱
    );

    // 东块 (34..56, 4..26) ── 铁馆健身
    this._enterableBuilding({
      x0: 37, z0: 7, x1: 53, z1: 23, h: 8.2, name: '铁馆健身', sub: 'IRON GYM · 24H', accent: '#3ee6ff', facade: 0x59636e,
      doorSide: 'west', doorPos: 15, floorColor: 0x4b4f55,
      shop: LEGACY_SHOP['铁馆健身'], shopStyle: { floor: 'slab', ceil: 'exposed', lamp: 'tube', light: 0xe4f1ff },
      props: [
        { type: 'counter', x: 40.2, z: 19.6, w: 3.0, d: 1.0, color: 0x2f343b, top: 0x9aa4ae },
        { type: 'cashReg', x: 40.0, z: 19.6, y: 1.32, rot: 0 },
        { type: 'box', x: 49.5, z: 10.6, w: 3.6, h: 1.5, d: 0.8, color: 0x23272d },
        { type: 'box', x: 44.4, z: 11.4, w: 2.2, h: 0.6, d: 0.9, color: 0x3a3038 },
        { type: 'shelf', x: 52.1, z: 17.0, w: 0.8, d: 4.0, h: 2.1 },
        { type: 'gymRack', x: 48.2, z: 14.2, rot: Math.PI / 2, w: 2.2 },
        { type: 'gymRack', x: 48.2, z: 19.0, rot: Math.PI / 2, w: 2.2 },
        { type: 'gymRack', x: 40.6, z: 10.6, rot: Math.PI / 2, w: 2.2 },
        { type: 'waterCooler', x: 52.0, z: 12.6, rot: 0 },
        { type: 'poster', x: 52.55, z: 14.5, rot: -Math.PI / 2, y: 2.7, key: 'gym', w: 2.4, h: 1.2, title: '铁馆健身 · 24H', text: ['月卡 $99', '私教课程', '免费体验'], bg: '#1a0d0d', accent: '#ff4a4a', emoji: '🏋' },
        { type: 'box', x: 44.6, z: 20.8, w: 1.4, h: 0.9, d: 1.4, color: 0x2c3138 },
      ],
      roof: { props: [{ type: 'ac', x: 40.0, z: 10.0, w: 1.5, d: 1.1 }, { type: 'ac', x: 49.0, z: 19.0, w: 1.2, d: 1.0 }, { type: 'tank', x: 45.0, z: 21.0 }], antenna: [51.5, 8.5] },
    });
    this.lootSpots.push(
      { id: 'gym_safe', kind: 'safe', x: 51.0, z: 21.6, y: 0.15, yaw: -0.3 },
      { id: 'gym_tool', kind: 'toolbox', x: 39.6, z: 9.2, y: 0.15, yaw: 0 },
      { id: 'gym_trash', kind: 'trash', x: 50.9, z: 8.4, y: 0.15, yaw: 0 },
    );

    // v4.1：环街 4 店专属 NPC（店员制服 + 各店顾客，均带身份供掉落/造型区分）
    const ringNpc = (x, z, yaw, roleName) => this.npcSpots.push({ x, z, yaw, kind: 'stand', y: 0.15, roleName });
    ringNpc(-9.6, -41.7, 0, '便利店收银员'); ringNpc(-18.6, -44.4, Math.PI / 2, '夜班理货员'); ringNpc(-12.6, -44.2, -0.6, '买夜宵的居民'); ringNpc(-16.2, -39.8, 2.6, '上班族');
    ringNpc(19.0, -46.0, -Math.PI / 2, '拉面师傅'); ringNpc(18.6, -42.4, -Math.PI / 2, '拉面学徒'); ringNpc(10.6, -44.4, 0.4, '吃面的食客'); ringNpc(10.6, -48.6, 0.4, '学生');
    ringNpc(-48.4, 20.4, Math.PI / 2, '汽修师傅'); ringNpc(-47.4, 18.8, 0.8, '汽修学徒'); ringNpc(-40.6, 12.2, -0.8, '等修车的司机'); ringNpc(-46.0, 15.4, 1.6, '货车司机');
    ringNpc(40.2, 20.8, Math.PI, '健身教练'); ringNpc(48.2, 13.2, -1.2, '撸铁的壮汉'); ringNpc(45.6, 15.2, 1.2, '健身的女生'); ringNpc(41.0, 16.2, 0.6, '前台接待');

    // 包点广场（A：西北角 −45,−45 / B：东北角 45,−45）、街角与外围停车场搜刮点（露天）
    this.lootSpots.push(
      { id: 'siteA_mil', kind: 'military', x: -40.6, z: -46.6, y: 0, yaw: 0.5 },
      { id: 'siteA_tool', kind: 'toolbox', x: -48.7, z: -46.4, y: 0, yaw: 0 },
      { id: 'siteB_mil', kind: 'military', x: 49.5, z: -46.6, y: 0, yaw: -0.5 },
      { id: 'siteB_trash', kind: 'trash', x: 48.7, z: -46.4, y: 0, yaw: 0 },
      { id: 'plaza_s_trash', kind: 'trash', x: 11.2, z: 34.8, y: 0, yaw: 0.3 },
      { id: 'plaza_n_trash', kind: 'trash', x: -10.6, z: -35.4, y: 0, yaw: 0 },
      { id: 'plaza_sw_tool', kind: 'toolbox', x: -24.8, z: 35.6, y: 0, yaw: 1.57 },
      { id: 'plaza_ne_mil', kind: 'military', x: 24.6, z: -35.6, y: 0, yaw: 1.57 },
      { id: 'perim_mil', kind: 'military', x: -68.6, z: -30.0, y: 0, yaw: 1.57 },
      { id: 'perim_tool', kind: 'toolbox', x: 68.6, z: 30.0, y: 0, yaw: 1.57 },
      { id: 'perim_trash', kind: 'trash', x: 30.0, z: 69.0, y: 0, yaw: 0 },
    );
  }

  // 公寓东侧外挂楼梯（v3.8 重建）：28 级 × 0.25m 级高 × 0.314m 踏面，上到 7.0m 屋顶
  // —— 踏步只留 map.colliders（NPC / 拾取用）并标记 noRapier，玩家胶囊由隐形斜坡碰撞板（38.5°）平滑行走
  _buildApartmentStairs() {
    const g = this.group;
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a8088, roughness: 0.8, metalness: 0.25 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.4, metalness: 0.8 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.5, metalness: 0.3, emissive: 0x3a2c08, emissiveIntensity: 0.5 });
    const xa = 13.5, xb = 14.95, zTop = 9.4, steps = 28, rise = 7.0 / steps, run = 0.3143;   // 楼梯顶（接平台）z=9.4，底 z=9.4+8.8=18.2
    const zBot = zTop + steps * run;
    for (let i = 0; i < steps; i++) {
      const top = rise * (i + 1);
      const z1 = zBot - i * run, z0 = z1 - run;
      const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, top, z1 - z0), mat);
      m.position.set((xa + xb) / 2, top / 2, (z0 + z1) / 2); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const cb = this.addBox(xa, 0, z0, xb, top, z1, 'concrete'); cb.noRapier = true;   // 物理交给隐形斜坡板
      // 防滑踏步前缘条（黄黑警示）
      const ed = new THREE.Mesh(new THREE.BoxGeometry(xb - xa - 0.1, 0.025, 0.06), edgeMat); ed.position.set((xa + xb) / 2, top + 0.012, z1 - 0.04); g.add(ed);
    }
    // 隐形斜坡碰撞板（物理引擎专用：顶面沿踏步鼻线 0（z=18.2）→ 7.0m（z=9.4））
    {
      const DY = 7.0, runAll = steps * run, L = Math.hypot(runAll, DY), th = Math.atan2(DY, runAll), cT = Math.cos(th), sT = Math.sin(th);
      const T2 = 0.42, hw = (xb - xa) / 2 - 0.02, cBot = zBot, asc = -1;     // 沿 -z 上行
      const sMid = cBot + asc * runAll / 2 + asc * sT * T2 / 2;
      const yMid = DY / 2 - cT * T2 / 2;
      const phi = -th * asc;
      this.rampCols.push({ x: (xa + xb) / 2, y: yMid, z: sMid, hx: hw, hy: T2 / 2, hz: L / 2, qx: Math.sin(phi / 2), qy: 0, qz: 0, qw: Math.cos(phi / 2) });
    }
    // 顶部平台（搭到屋顶）
    const L = { x0: 12.0, x1: xb, z0: 8.2, z1: zTop, y: 7.0 };
    const lm = new THREE.Mesh(new THREE.BoxGeometry(L.x1 - L.x0, L.y, L.z1 - L.z0), mat);
    lm.position.set((L.x0 + L.x1) / 2, L.y / 2, (L.z0 + L.z1) / 2); lm.castShadow = true; lm.receiveShadow = true; g.add(lm);
    this.addBox(L.x0, 0, L.z0, L.x1, L.y, L.z1, 'concrete');
    // 楼梯外侧扶手（装饰）：立柱 + 斜扶手
    const nPost = 8;
    for (let i = 0; i <= nPost; i++) {
      const zz = zBot - i * (steps * run / nPost), yy = rise * Math.min(steps, Math.round(i * steps / nPost));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6), railMat); post.position.set(xb - 0.06, yy + 0.52, zz); g.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, Math.hypot(steps * run, steps * rise) + 0.2), railMat);
    rail.position.set(xb - 0.06, steps * rise / 2 + 1.02, (zBot + zTop) / 2);
    rail.rotation.x = Math.atan2(steps * rise, steps * run); g.add(rail);
    const rail2 = rail.clone(); rail2.position.y -= 0.42; rail2.position.x = xb - 0.06; g.add(rail2);
    // 楼梯声效区（金属/混凝土楼梯脚步声 + 室内外混音切换）
    this.stairZones.push({ x0: xa - 0.05, x1: xb + 0.25, z0: zTop - 0.3, z1: zBot + 0.3, y0: -0.1, y1: 7.0 + 1.8 });
  }

  /* ═══════════════════════ 外围 8 栋高楼（不可进入，底商橱窗 + 霓虹招牌 + 屋顶设备） ═══════════════════════ */
  _towerBuilding(cfg) {
    const g = this.group, T = this.textures;
    const { x0, z0, x1, z1, h, name, accent = '#3ee6ff', color = 0x7a8492, sub = '' } = cfg;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const HB = 3.9;
    // 底商
    const shopTex = this._shopTexture(accent);
    const shopMat = new THREE.MeshStandardMaterial({ map: shopTex, emissiveMap: shopTex, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.55, metalness: 0.25 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, HB, d), shopMat);
    base.position.set(cx, HB / 2, cz); base.castShadow = true; base.receiveShadow = true; g.add(base);
    this.addBox(x0, 0, z0, x1, HB, z1, 'concrete');
    // 檐口
    const corn = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.5 }));
    corn.position.set(cx, HB + 0.12, cz); corn.castShadow = true; g.add(corn);
    // 上层
    const upH = h - HB;
    const cols = Math.max(3, Math.round(w / 2.5)), rows = Math.max(2, Math.round(upH / 3.1));
    const tex = this._facadeTexture(color, cols, rows, 0.22);
    const fm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.24, roughness: 0.75, metalness: 0.08 });
    const up = new THREE.Mesh(new THREE.BoxGeometry(w, upH, d), fm);
    up.position.set(cx, HB + 0.3 + upH / 2, cz); up.castShadow = true; up.receiveShadow = true; g.add(up);
    this.addBox(x0, HB, z0, x1, h, z1, 'concrete');
    // 屋顶压顶 + 设备
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.25, d + 0.24), new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: 0.8 }));
    cap.position.set(cx, h - 0.02, cz); g.add(cap);
    // 招牌（面向城内方向 + 面向横街）
    const facingX = cx < 0 ? 1 : -1;     // 朝城内（+X / -X）
    const s1 = this._signPlane(name, accent, Math.min(d * 0.66, 6.4), 1.05, sub);
    s1.position.set(facingX > 0 ? x1 + 0.09 : x0 - 0.09, HB - 0.62, cz); s1.rotation.y = facingX > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(s1);
    const facingZ = cz < 0 ? 1 : -1;
    const s2 = this._signPlane(name, accent, Math.min(w * 0.66, 6.4), 1.05, sub);
    s2.position.set(cx, HB - 0.62, facingZ > 0 ? z1 + 0.09 : z0 - 0.09); s2.rotation.y = facingZ > 0 ? 0 : Math.PI; g.add(s2);
    // 屋顶设备（纯装饰，无碰撞）
    const acNum = 1 + Math.floor(this.rnd() * 2);
    for (let i = 0; i < acNum; i++) {
      const ax = x0 + 2 + this.rnd() * (w - 4), az = z0 + 2 + this.rnd() * (d - 4);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 1.1), new THREE.MeshStandardMaterial({ color: 0x99a1ab, roughness: 0.6, metalness: 0.5 }));
      m.position.set(ax, h + 0.55, az); g.add(m);
    }
    if (h >= 18) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 5.5, 8), new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.8, roughness: 0.4 }));
      mast.position.set(cx + w * 0.2, h + 2.8, cz - d * 0.2); g.add(mast);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3d5a })); tip.position.set(cx + w * 0.2, h + 5.6, cz - d * 0.2); g.add(tip);
    } else {
      const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 18), new THREE.MeshStandardMaterial({ color: 0x6d7b88, roughness: 0.5, metalness: 0.55 }));
      tk.position.set(cx - w * 0.2, h + 0.9, cz + d * 0.15); g.add(tk);
    }
    this.radarRects.push({ x0, z0, x1, z1, type: 'bld' });
    this._blds = this._blds || []; this._blds.push([x0, z0, x1, z1, h]);
  }

  // v1.5：6 栋外围高楼全部改为可进入（一层大堂 + 室内陈设 + 每栋都有保险柜/金库大保险柜）+ 檐口霓虹 + 屋顶设备
  _buildOuterTowers() {
    const P2 = Math.PI / 2;

    // ① 霓虹酒店（西门大堂）—— 前台 + 沙发休息区 + 行李 + 金库大保险柜
    this._enterableBuilding({
      x0: -53, z0: -23, x1: -37, z1: -7, h: 20, name: '霓虹酒店', sub: 'NEON HOTEL · 24H', accent: '#3ee6ff', facade: 0x4f5a66,
      doorSide: 'east', doorPos: -15, floorColor: 0x4b3f38, cornice: true,
      props: [
        { type: 'counter', x: -49.6, z: -19.4, w: 4.4, d: 1.0, rot: P2, color: 0x3a2f2a, top: 0xd9c49a },
        { type: 'shelf', x: -51.9, z: -16.8, w: 0.8, d: 2.2, h: 2.1 },
        { type: 'sofa', x: -46.4, z: -10.4, w: 2.6, color: 0x3b4a63, rot: Math.PI },
        { type: 'sofa', x: -51.6, z: -11.6, w: 2.4, color: 0x3b4a63, rot: P2 },
        { type: 'box', x: -46.4, z: -12.3, w: 1.4, h: 0.42, d: 0.8, color: 0x3a2e26 },
        { type: 'plant', x: -51.9, z: -21.6 }, { type: 'plant', x: -38.4, z: -21.6 }, { type: 'plant', x: -38.4, z: -8.4 },
        { type: 'box', x: -40.4, z: -20.6, w: 1.2, h: 0.7, d: 0.9, color: 0x4a3b2c },
        { type: 'box', x: -41.9, z: -20.4, w: 0.9, h: 0.55, d: 0.7, color: 0x3c3c44 },
        { type: 'box', x: -50.9, z: -15.0, w: 0.22, h: 2.4, d: 2.0, color: 0x2c323b },     // 电梯门（装饰）
      ],
      roof: { props: [{ type: 'tank', x: -49.5, z: -11.0 }, { type: 'ac', x: -42.0, z: -19.5, w: 1.6, d: 1.2 }], antenna: [-42.5, -10.5] },
    });
    this.lootSpots.push(
      { id: 'hotel_vault', kind: 'vaultsafe', x: -45.0, z: -21.6, y: 0.15, yaw: 0, items: [{ id: 'gold_bar', n: 2 }, { id: 'rolex', n: 1 }, { id: 'sdoc', n: 1 }] },
      { id: 'hotel_tool', kind: 'toolbox', x: -39.2, z: -8.8, y: 0.15, yaw: 0 },
      { id: 'hotel_trash', kind: 'trash', x: -52.1, z: -7.8, y: 0.15, yaw: 0 },
    );

    // ② 格罗夫大厦（东门大堂）—— 接待台 + 办公区 + 会客沙发 + 金库大保险柜 + 保险箱
    this._enterableBuilding({
      x0: -54, z0: 36, x1: -36, z1: 54, h: 26, name: '格罗夫大厦', sub: 'GROVE TOWER', accent: '#b86bff', facade: 0x6a6f82,
      doorSide: 'east', doorPos: 45, floorColor: 0x444a54, cornice: true,
      props: [
        { type: 'counter', x: -50.0, z: 37.3, w: 4.2, d: 1.0, color: 0x2f3640, top: 0xc9d1da },
        { type: 'desk', x: -44.6, z: 50.4, rot: Math.PI }, { type: 'desk', x: -41.2, z: 50.4, rot: Math.PI },
        { type: 'sofa', x: -47.6, z: 43.4, w: 2.6, color: 0x4a3b63, rot: P2 },
        { type: 'sofa', x: -47.6, z: 46.6, w: 2.6, color: 0x4a3b63, rot: P2 },
        { type: 'box', x: -45.6, z: 45.0, w: 0.9, h: 0.42, d: 1.8, color: 0x2a3038 },
        { type: 'plant', x: -52.6, z: 52.9 }, { type: 'plant', x: -37.4, z: 52.9 }, { type: 'plant', x: -37.4, z: 37.2 },
        { type: 'shelf', x: -38.6, z: 40.2, w: 0.8, d: 2.4, h: 2.05 },
        { type: 'box', x: -52.2, z: 39.4, w: 0.24, h: 2.4, d: 2.0, color: 0x2c323b },       // 电梯门
      ],
      roof: { props: [{ type: 'tank', x: -50.0, z: 49.0 }, { type: 'ac', x: -41.0, z: 40.0, w: 1.6, d: 1.2 }, { type: 'ac', x: -43.0, z: 50.0, w: 1.2, d: 1.0 }], antenna: [-49.5, 39.5] },
    });
    this.lootSpots.push(
      { id: 'grove_vault', kind: 'vaultsafe', x: -52.1, z: 47.4, y: 0.15, yaw: P2, items: [{ id: 'gold_bar', n: 2 }, { id: 'rolex', n: 1 }, { id: 'intel_usb', n: 1 }] },
      { id: 'grove_safe', kind: 'safe', x: -44.0, z: 36.95, y: 0.15, yaw: 0 },
      { id: 'grove_trash', kind: 'trash', x: -37.2, z: 51.6, y: 0.15, yaw: 0 },
      { id: 'grove_tool', kind: 'toolbox', x: -48.6, z: 52.4, y: 0.15, yaw: 0 },
    );
    // v1.7 开放办公区（GLB 工位 + 文件柜 + 抽屉）
    this._office(-42.2, 41.8, 0, 2);
    this.lootSpots.push(
      { id: 'grove_drawer', kind: 'drawer', x: -39.95, z: 41.8, y: 0.15, yaw: 0, items: [{ id: 'laptop', n: 1 }, { id: 'doc_folder', n: 2 }] },
      { id: 'grove_filecab', kind: 'filecab', x: -37.05, z: 49.0, y: 0.15, yaw: -P2 },
    );
    this.npcSpots.push({ x: -40.6, z: 46.1, yaw: 0.9, kind: 'stand' }, { x: -50.2, z: 38.6, yaw: Math.PI, kind: 'stand', role: 'reception' });

    // ③ 星际电玩城（西门）—— 街机两排 + 吧台 + 沙发 + 金库大保险柜
    this._enterableBuilding({
      x0: 37, z0: -23, x1: 53, z1: -7, h: 17, name: '星际电玩城', sub: 'ARCADE · 电玩 / 网吧', accent: '#ff3d81', facade: 0x5d5870,
      doorSide: 'west', doorPos: -15, floorColor: 0x3a3348, cornice: true,
      props: [
        { type: 'arc', x: 40.0, z: -21.2, color: 0x2a3350, scr: 0x3ee6ff, rot: Math.PI }, { type: 'arc', x: 42.2, z: -21.2, color: 0x4a2a4e, scr: 0xff5aa8, rot: Math.PI }, { type: 'arc', x: 44.4, z: -21.2, color: 0x2a4a44, scr: 0x6bff9a, rot: Math.PI },
        { type: 'arc', x: 40.0, z: -8.6, color: 0x4a3a2a, scr: 0xffc23d }, { type: 'arc', x: 42.2, z: -8.6, color: 0x2a3a55, scr: 0x3ee6ff }, { type: 'arc', x: 44.4, z: -8.6, color: 0x4a2a3a, scr: 0xff5a8a },
        { type: 'counter', x: 51.0, z: -15.0, w: 4.4, d: 1.0, rot: P2, color: 0x262b3a, top: 0xff7ab8 },
        { type: 'sofa', x: 47.6, z: -10.6, w: 2.4, color: 0x5a2a5a, rot: Math.PI },
        { type: 'box', x: 47.6, z: -12.4, w: 1.2, h: 0.42, d: 0.7, color: 0x2a2f3c },
        { type: 'plant', x: 52.3, z: -21.8 }, { type: 'plant', x: 38.4, z: -21.8 }, { type: 'plant', x: 38.4, z: -8.2 },
        { type: 'shelf', x: 48.8, z: -21.4, w: 2.2, d: 0.7, h: 2.0 },                      // 奖品货架
      ],
      roof: { props: [{ type: 'ac', x: 41.0, z: -19.0, w: 1.6, d: 1.2 }, { type: 'tank', x: 49.0, z: -12.0 }], antenna: [49.5, -19.5] },
    });
    this.lootSpots.push(
      { id: 'arcade_vault', kind: 'vaultsafe', x: 51.9, z: -8.6, y: 0.15, yaw: 0, items: [{ id: 'gold_bar', n: 1 }, { id: 'rolex', n: 1 }, { id: 'cpu', n: 1 }] },
      { id: 'arcade_tool', kind: 'toolbox', x: 46.6, z: -21.5, y: 0.15, yaw: 0 },
      { id: 'arcade_trash', kind: 'trash', x: 37.9, z: -21.6, y: 0.15, yaw: 0 },
    );

    // ④ OI 商业银行（西门）—— 柜台 + 金库门 + 两台金库大保险柜 + 保险箱
    this._enterableBuilding({
      x0: 37, z0: 36, x1: 53, z1: 54, h: 22, name: 'OI 商业银行', sub: 'OI MERCHANT BANK', accent: '#ffc23d', facade: 0x77808c,
      doorSide: 'west', doorPos: 45, floorColor: 0x4a4338, cornice: true,
      props: [
        { type: 'counter', x: 45.6, z: 38.4, w: 6.4, d: 1.0, color: 0x3a3226, top: 0xd6b24a },
        { type: 'desk', x: 41.6, z: 39.2, rot: 0, color: 0x3a3226 }, { type: 'desk', x: 49.6, z: 39.2, rot: 0, color: 0x3a3226 },
        { type: 'vault', x: 44.4, z: 53.3, w: 2.8, h: 2.7 },
        { type: 'sofa', x: 40.2, z: 46.2, w: 2.4, color: 0x2e3a4c, rot: P2 },
        { type: 'sofa', x: 40.2, z: 49.4, w: 2.4, color: 0x2e3a4c, rot: P2 },
        { type: 'box', x: 42.2, z: 47.8, w: 0.8, h: 0.42, d: 1.6, color: 0x2a3038 },
        { type: 'plant', x: 52.4, z: 52.9 }, { type: 'plant', x: 37.6, z: 52.9 }, { type: 'plant', x: 52.4, z: 36.9 },
        { type: 'shelf', x: 51.6, z: 42.0, w: 0.8, d: 2.6, h: 2.05 },
      ],
      roof: { props: [{ type: 'tank', x: 41.5, z: 50.0 }, { type: 'ac', x: 48.5, z: 41.0, w: 1.6, d: 1.2 }, { type: 'ac', x: 48.0, z: 50.0, w: 1.2, d: 1.0 }], antenna: [49.5, 38.0] },
    });
    this.lootSpots.push(
      { id: 'mbank_vault1', kind: 'vaultsafe', x: 48.6, z: 52.6, y: 0.15, yaw: Math.PI, items: [{ id: 'gold_bar', n: 2 }, { id: 'rolex', n: 1 }] },
      { id: 'mbank_vault2', kind: 'vaultsafe', x: 50.9, z: 52.6, y: 0.15, yaw: Math.PI, items: [{ id: 'gold_bar', n: 2 }, { id: 'sdoc', n: 2 }] },
      { id: 'mbank_safe', kind: 'safe', x: 37.95, z: 51.9, y: 0.15, yaw: 0 },
      { id: 'mbank_trash', kind: 'trash', x: 52.2, z: 36.6, y: 0.15, yaw: 0 },
    );
    // v1.7 银行后勤办公区
    this._office(46.6, 46.4, Math.PI, 2);
    this.lootSpots.push(
      { id: 'mbank_drawer', kind: 'drawer', x: 49.15, z: 46.4, y: 0.15, yaw: 0 },
      { id: 'mbank_filecab', kind: 'filecab', x: 50.6, z: 46.8, y: 0.15, yaw: -P2 },
    );
    this.npcSpots.push({ x: 48.9, z: 47.6, yaw: -0.6, kind: 'stand' });

    // ⑤ 霓虹影城（北门）—— 售票台 + 5 排座椅 + 银幕 + 金库大保险柜
    this._enterableBuilding({
      x0: -23, z0: 37, x1: -7, z1: 53, h: 19, name: '霓虹影城', sub: 'NEON CINEMA', accent: '#ff5a3c', facade: 0x7a6a5c,
      doorSide: 'north', doorPos: -15, floorColor: 0x3a2f34, cornice: true,
      props: [
        { type: 'screen', x: -15, z: 52.3, w: 8.6, h: 2.5 },
        { type: 'sofa', x: -18.4, z: 51.2, w: 4.4, color: 0x7a1f2a, rot: Math.PI }, { type: 'sofa', x: -11.6, z: 51.2, w: 4.4, color: 0x7a1f2a, rot: Math.PI },
        { type: 'sofa', x: -18.4, z: 49.3, w: 4.4, color: 0x7a1f2a, rot: Math.PI }, { type: 'sofa', x: -11.6, z: 49.3, w: 4.4, color: 0x7a1f2a, rot: Math.PI },
        { type: 'sofa', x: -18.4, z: 47.4, w: 4.4, color: 0x7a1f2a, rot: Math.PI }, { type: 'sofa', x: -11.6, z: 47.4, w: 4.4, color: 0x7a1f2a, rot: Math.PI },
        { type: 'sofa', x: -18.4, z: 45.5, w: 4.4, color: 0x7a1f2a, rot: Math.PI }, { type: 'sofa', x: -11.6, z: 45.5, w: 4.4, color: 0x7a1f2a, rot: Math.PI },
        { type: 'sofa', x: -18.4, z: 43.6, w: 4.4, color: 0x7a1f2a, rot: Math.PI }, { type: 'sofa', x: -11.6, z: 43.6, w: 4.4, color: 0x7a1f2a, rot: Math.PI },
        { type: 'counter', x: -9.6, z: 39.4, w: 3.0, d: 1.0, color: 0x3a2a30, top: 0xe0b45a },
        { type: 'shelf', x: -21.9, z: 41.2, w: 0.8, d: 2.4, h: 2.0 },
        { type: 'plant', x: -22.2, z: 52.6 }, { type: 'plant', x: -7.9, z: 52.4 }, { type: 'plant', x: -7.9, z: 37.9 },
      ],
      roof: { props: [{ type: 'ac', x: -20.0, z: 50.0, w: 1.6, d: 1.2 }, { type: 'tank', x: -10.0, z: 50.5 }], antenna: [-10.0, 39.5] },
    });
    this.lootSpots.push(
      { id: 'cinema_vault', kind: 'vaultsafe', x: -21.4, z: 38.9, y: 0.15, yaw: 0, items: [{ id: 'gold_bar', n: 1 }, { id: 'rolex', n: 1 }, { id: 'sdoc', n: 1 }] },
      { id: 'cinema_tool', kind: 'toolbox', x: -8.4, z: 52.2, y: 0.15, yaw: 0 },
      { id: 'cinema_trash', kind: 'trash', x: -7.9, z: 41.6, y: 0.15, yaw: 0 },
    );

    // ⑥ 天际中心（北门）—— 前台 + 办公工位 + 会客区 + 金库大保险柜 + 保险箱 + 军需箱
    this._enterableBuilding({
      x0: 7, z0: 37, x1: 23, z1: 53, h: 24, name: '天际中心', sub: 'SKYLINE CENTER', accent: '#3ee6ff', facade: 0x5f6c7c,
      doorSide: 'north', doorPos: 15, floorColor: 0x414852, cornice: true,
      props: [
        { type: 'counter', x: 19.6, z: 51.2, w: 4.4, d: 1.0, color: 0x2c343e, top: 0xcfd8e2 },
        { type: 'desk', x: 10.2, z: 40.2, rot: 0, color: 0x2c343e }, { type: 'desk', x: 10.2, z: 43.4, rot: 0, color: 0x2c343e },
        { type: 'desk', x: 20.2, z: 42.6, rot: Math.PI, color: 0x2c343e },
        { type: 'sofa', x: 12.4, z: 51.4, w: 2.6, color: 0x2f4a5c, rot: Math.PI },
        { type: 'sofa', x: 8.6, z: 46.6, w: 2.4, color: 0x2f4a5c, rot: -P2 },
        { type: 'box', x: 12.4, z: 49.6, w: 1.4, h: 0.42, d: 0.8, color: 0x2a3038 },
        { type: 'plant', x: 22.4, z: 38.0 }, { type: 'plant', x: 8.0, z: 52.5 }, { type: 'plant', x: 22.4, z: 45.6 },
        { type: 'shelf', x: 18.6, z: 40.2, w: 2.2, d: 0.72, h: 2.05 },
      ],
      roof: { props: [{ type: 'tank', x: 10.0, z: 49.0 }, { type: 'ac', x: 19.5, z: 40.5, w: 1.6, d: 1.2 }, { type: 'ac', x: 20.0, z: 49.0, w: 1.2, d: 1.0 }], antenna: [9.5, 39.0] },
    });
    this.lootSpots.push(
      { id: 'sky_vault', kind: 'vaultsafe', x: 21.9, z: 48.6, y: 0.15, yaw: -P2, items: [{ id: 'gold_bar', n: 2 }, { id: 'intel_usb', n: 1 }, { id: 'cpu', n: 1 }] },
      { id: 'sky_safe', kind: 'safe', x: 8.2, z: 51.9, y: 0.15, yaw: -0.2 },
      { id: 'sky_mil', kind: 'military', x: 21.9, z: 38.3, y: 0.15, yaw: 0 },
      { id: 'sky_trash', kind: 'trash', x: 7.9, z: 43.6, y: 0.15, yaw: 0 },
    );
    // v1.7 天际中心开放办公区（2 工位 + 文件柜 + 抽屉 + 站立职员）
    this._office(15.9, 45.0, Math.PI, 2);
    this.lootSpots.push(
      { id: 'sky_drawer', kind: 'drawer', x: 18.45, z: 45.0, y: 0.15, yaw: 0 },
      { id: 'sky_filecab', kind: 'filecab', x: 8.2, z: 49.3, y: 0.15, yaw: -P2 },
    );
    this.npcSpots.push({ x: 13.6, z: 47.6, yaw: 2.1, kind: 'stand' }, { x: 17.8, z: 50.2, yaw: -2.4, kind: 'stand' });
  }

  /* ═══════════════════════ 南北广场（出生区外圈 + 集装箱掩体 + 树池） ═══════════════════════ */
  _buildPlazas() {
    const g = this.group, T = this.textures;
    // 集装箱（包点广场 / 外围停车场 / 街角）
    this._container(-52.4, -50.6, 2.5, 2.6, 5.2, 0x2f6f9e);
    this._container(52.4, -50.6, 2.5, 2.6, 5.2, 0x9e4633);
    this._container(-70.0, -69.5, 5.2, 2.6, 2.5, 0x3f8f5a);
    this._container(70.0, 69.5, 5.2, 2.6, 2.5, 0xc79a2a);
    this._container(-26.0, 70.6, 5.2, 2.6, 2.5, 0x2f6f9e);
    this._container(26.0, -70.6, 5.2, 2.6, 2.5, 0x9e4633);
    // 树池（混凝土花坛 + 树）：包点广场四角 / 出生街 / 中央四角
    const planters = [
      [-53.6, -37.6], [-37.4, -53.6], [53.6, -37.6], [37.4, -53.6],
      [-13.4, -23.2], [13.4, -23.2], [-13.4, 23.2], [13.4, 23.2],
      [-22.6, -22.6], [22.6, 22.6], [-22.6, 22.6], [22.6, -22.6],
    ];
    const conc = this._std(T.concrete, 1, { color: 0xb9b3a6, roughness: 0.95 });
    for (const [px, pz] of planters) {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 1.8), conc); pot.position.set(px, 0.275, pz); pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.5), new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 1 })); soil.position.set(px, 0.58, pz); g.add(soil);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.9 })); trunk.position.set(px, 1.65, pz); trunk.castShadow = true; g.add(trunk);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7a46, roughness: 0.85 });
      for (const [ox, oy, oz, r] of [[0, 0.4, 0, 1.15], [0.5, 0, 0.3, 0.8], [-0.45, 0.1, -0.35, 0.85]]) { const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat); lf.position.set(px + ox, 2.9 + oy, pz + oz); lf.castShadow = true; g.add(lf); }
      this.addBox(px - 0.9, 0, pz - 0.9, px + 0.9, 0.9, pz + 0.9, 'concrete');
    }
  }

  /* ═══════════════════════ v2.0：空地 · 废弃工地（可搭建掩体的工地） ═══════════════════════ */
  _buildLot() {
    const g = this.group, T = this.textures, L = this.lot;
    const cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2, w = L.x1 - L.x0, d = L.z1 - L.z0;

    // ① 地面：土黄色泥地（略高于路面，不挡脚）+ 中央混凝土基础（8cm 矮台）
    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this._std(T.concrete, 5, { color: 0x9c8a6a, roughness: 1.0 }));
    dirt.rotation.x = -Math.PI / 2; dirt.position.set(cx, 0.015, cz); dirt.receiveShadow = true; g.add(dirt);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.09, 5.2), this._std(T.concrete, 2, { color: 0x8d9197, roughness: 0.95 }));
    slab.position.set(cx + 1.2, 0.045, cz + 1.2); slab.receiveShadow = true; g.add(slab);
    this.addBox(cx + 1.2 - 3.3, 0, cz + 1.2 - 2.6, cx + 1.2 + 3.3, 0.09, cz + 1.2 + 2.6, 'concrete');

    // ② 工地围挡（木板 + 立柱，西侧正中留 3.4m 大门）—— 每块围挡都是可破坏的（木板 140 HP）
    const fenceMat = this._std(T.wood, 1, { color: 0x8f6f45, roughness: 0.9, normalScale: new THREE.Vector2(0.8, 0.8) });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.6, metalness: 0.4 });
    const FH = 1.7, FT = 0.14;
    const fenceRun = (ax0, az0, ax1, az1) => {
      const alongX = Math.abs(ax1 - ax0) >= Math.abs(az1 - az0);
      const span = alongX ? Math.abs(ax1 - ax0) : Math.abs(az1 - az0);
      const n = Math.max(1, Math.ceil(span / 2.4));
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n;
        const sx0 = alongX ? Math.min(ax0, ax1) + span * a : ax0 - FT / 2, sx1 = alongX ? Math.min(ax0, ax1) + span * b : ax0 + FT / 2;
        const sz0 = alongX ? az0 - FT / 2 : Math.min(az0, az1) + span * a, sz1 = alongX ? az0 + FT / 2 : Math.min(az0, az1) + span * b;
        const grp = new THREE.Group(); grp.position.set((sx0 + sx1) / 2, 0, (sz0 + sz1) / 2); g.add(grp);
        const pw = (sx1 - sx0), pd = (sz1 - sz0);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(pw, FH, pd), fenceMat); panel.position.y = FH / 2; panel.castShadow = true; panel.receiveShadow = true; grp.add(panel);
        // 立柱 + 顶部横杆
        const post = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.12 : 0.2, FH + 0.3, alongX ? 0.2 : 0.12), postMat); post.position.set(alongX ? -pw / 2 + 0.06 : 0, (FH + 0.3) / 2, alongX ? 0 : -pd / 2 + 0.06); grp.add(post);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? pw : 0.05, 0.1, alongX ? 0.05 : pd), postMat); rail.position.y = FH + 0.12; grp.add(rail);
        const box = this.addBox(sx0, 0, sz0, sx1, FH, sz1, 'wood');
        this._regDestruct({ mat: 'wood', hp: 140, box, mesh: grp, kind: 'fence' });
      }
    };
    const gate = 1.7;
    fenceRun(L.x0, L.z0, L.x1, L.z0);          // 北
    fenceRun(L.x0, L.z1, L.x1, L.z1);          // 南
    fenceRun(L.x1, L.z0, L.x1, L.z1);          // 东
    fenceRun(L.x0, L.z0, L.x0, cz - gate);     // 西（门洞北段）
    fenceRun(L.x0, cz + gate, L.x0, L.z1);     // 西（门洞南段）

    // ③ 工地大门招牌（朝西，面向街道）
    const sign = this._signPlane('废弃工地 · 空地', '#ffd27a', 5.4, 1.05, 'CONSTRUCTION LOT · 按 V 搭建掩体');
    sign.position.set(L.x0 - 0.25, 2.55, cz); sign.rotation.y = -Math.PI / 2; g.add(sign);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.0, 8), postMat); p.position.set(L.x0 - 0.25, 1.5, cz + s * 2.5); p.castShadow = true; g.add(p);
    }

    // ④ 半截残墙（可破坏混凝土，能当现成掩体）
    const remMat = this._std(T.concrete, 1, { color: 0xa9a397, roughness: 0.95 });
    const remnants = [[L.x0 + 3.6, L.z0 + 4.2, 3.2, 2.2, 0], [L.x1 - 4.2, L.z1 - 4.4, 3.6, 2.4, Math.PI / 2]];
    for (const [rx, rz, rw, rh, ry] of remnants) {
      const grp = new THREE.Group(); grp.position.set(rx, 0, rz); grp.rotation.y = ry; g.add(grp);
      const m = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, 0.34), remMat); m.position.y = rh / 2; m.castShadow = true; m.receiveShadow = true; grp.add(m);
      const hw = ry ? 0.17 : rw / 2, hd = ry ? rw / 2 : 0.17;
      const box = this.addBox(rx - hw, 0, rz - hd, rx + hw, rh, rz + hd, 'brick');
      this._regDestruct({ mat: 'brick', hp: 300, box, mesh: grp, kind: 'remnant' });
    }

    // ⑤ 建材堆（纯装饰 + 碰撞：木板 / 钢板 / 混凝土块 / 沙袋）
    const woodMat = this._std(T.wood, 1, { color: 0xb08a55, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8a949e, roughness: 0.42, metalness: 0.75 });
    const concMat = this._std(T.concrete, 1, { color: 0xb2ada2, roughness: 0.95 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xb8a878, roughness: 0.95 });
    const stack = (x, z, ry, list) => { const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0; g.add(grp); for (const it of list) { const m = new THREE.Mesh(new THREE.BoxGeometry(it[0], it[1], it[2]), it[3]); m.position.set(it[4] || 0, it[5] || 0, it[6] || 0); m.castShadow = true; m.receiveShadow = true; grp.add(m); } return grp; };
    // 木板堆
    stack(L.x0 + 6.4, L.z1 - 2.6, 0.1, [0, 1, 2, 3, 4].map(i => [2.6, 0.07, 0.42, woodMat, (i % 2) * 0.03, 0.04 + i * 0.075, (i % 2 ? 0.08 : -0.06)]));
    this.addBox(L.x0 + 5.1, 0, L.z1 - 2.9, L.x0 + 7.7, 0.42, L.z1 - 2.3, 'wood');
    // 混凝土块堆
    stack(L.x0 + 2.6, L.z1 - 2.2, 0, [[0.9, 0.42, 0.6, concMat, -0.5, 0.21, 0], [0.9, 0.42, 0.6, concMat, 0.5, 0.21, 0.02], [0.9, 0.42, 0.6, concMat, 0, 0.63, 0], [0.9, 0.42, 0.6, concMat, -0.45, 0.63, 0.04]]);
    this.addBox(L.x0 + 1.6, 0, L.z1 - 2.6, L.x0 + 3.6, 0.86, L.z1 - 1.8, 'concrete');
    // 钢板堆
    stack(L.x1 - 2.2, L.z0 + 2.6, 0.25, [0, 1, 2, 3].map(i => [2.4, 0.04, 1.1, steelMat, 0, 0.03 + i * 0.05, 0]));
    this.addBox(L.x1 - 3.5, 0, L.z0 + 1.9, L.x1 - 0.9, 0.24, L.z0 + 3.3, 'metal');
    // 沙袋堆（3 层）
    stack(cx - 1.6, L.z0 + 2.4, 0, [
      [1.0, 0.3, 0.5, sandMat, -0.52, 0.15, 0], [1.0, 0.3, 0.5, sandMat, 0.52, 0.15, 0], [1.0, 0.3, 0.5, sandMat, 0, 0.15, 0.5],
      [1.0, 0.3, 0.5, sandMat, -0.5, 0.45, 0.05], [1.0, 0.3, 0.5, sandMat, 0.5, 0.45, 0.05], [1.0, 0.3, 0.5, sandMat, 0, 0.75, 0.02],
    ]);
    this.addBox(cx - 1.6 - 1.05, 0, L.z0 + 2.1, cx - 1.6 + 1.05, 0.95, L.z0 + 3.2, 'sand');

    // ⑥ 可搜刮的建材堆（预设物品，不刷新）+ 1 个工具箱 + 1 个垃圾桶
    this.lootSpots.push(
      { id: 'lot_mat1', kind: 'matpile', x: L.x0 + 1.2, z: L.z0 + 6.6, y: 0, yaw: 0.3, preset: true, items: [{ id: 'wood_plank', n: 4 }, { id: 'sandbag', n: 3 }] },
      { id: 'lot_mat2', kind: 'matpile', x: L.x1 - 1.4, z: L.z1 - 6.6, y: 0, yaw: -0.4, preset: true, items: [{ id: 'steel_plate', n: 2 }, { id: 'concrete_block', n: 2 }] },
      { id: 'lot_mat3', kind: 'matpile', x: L.x1 - 1.6, z: L.z0 + 5.2, y: 0, yaw: 0.15, preset: true, items: [{ id: 'wood_plank', n: 3 }, { id: 'steel_plate', n: 1 }, { id: 'concrete_block', n: 1 }] },
      { id: 'lot_tool', kind: 'toolbox', x: L.x0 + 4.4, z: L.z0 + 1.4, y: 0, yaw: 0.2 },
      { id: 'lot_trash', kind: 'trash', x: L.x0 + 1.0, z: cz + 3.4, y: 0, yaw: 0 },
    );
    // 工地照明（两盏高杆灯）
    for (const [lx, lz] of [[L.x0 + 1.0, L.z0 + 1.0], [L.x1 - 1.0, L.z1 - 1.0]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.2, 8), postMat); pole.position.set(lx, 3.1, lz); g.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.3), new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe7a8, emissiveIntensity: 2.2 })); head.position.set(lx, 6.15, lz); g.add(head);
      const pl = new THREE.PointLight(0xffe2b0, 22, 22, 1.8); pl.position.set(lx, 5.8, lz); g.add(pl);
    }
  }

  /* ═══════════════════════ 街具：路灯 + 路障 + 消防栓 ═══════════════════════ */
  _buildStreetFurniture() {
    const g = this.group, T = this.textures;
    // 路障（14 个：包点 A / B 广场 + 南街 / 北街出生点掩体）
    const barrierMat = this._std(T.concrete, 1, { color: 0xcfc6b6 });
    const barrierGeo = new THREE.BoxGeometry(2.5, 1.05, 0.62);
    const barriers = [
      // 包点 A（西北广场 −45, −45）
      [-47.9, -48.1, 0], [-42.1, -48.1, 0], [-48.2, -42.3, Math.PI / 2], [-41.9, -42.3, Math.PI / 2], [-45.0, -48.35, 0],
      // 包点 B（东北广场 45, −45）
      [47.9, -48.1, 0], [42.1, -48.1, 0], [48.2, -42.3, Math.PI / 2], [41.9, -42.3, Math.PI / 2], [45.0, -48.35, 0],
      // 南街（T 出生点掩体）/ 北街（CT 出生点掩体）
      [-12.2, 21.4, 0], [12.2, 21.4, 0], [-11.8, -21.5, 0], [11.8, -21.5, 0],
    ];
    const stripeGeo = new THREE.BoxGeometry(2.52, 0.16, 0.64), stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8b422, roughness: 0.6 });
    for (const [x, z, ry] of barriers) {
      // v2.0：路障 = 可破坏掩体（混凝土，260 HP 打碎后变成碎块）
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; g.add(grp);
      const m = new THREE.Mesh(barrierGeo, barrierMat); m.position.set(0, 0.525, 0); m.castShadow = true; m.receiveShadow = true; grp.add(m);
      const stripe = new THREE.Mesh(stripeGeo, stripeMat); stripe.position.set(0, 0.86, 0); grp.add(stripe);
      const hw = ry ? 0.31 : 1.25, hd = ry ? 1.25 : 0.31;
      const box = this.addBox(x - hw, 0, z - hd, x + hw, 1.05, z + hd, 'concrete');
      this._regDestruct({ mat: 'concrete', hp: 320, box, mesh: grp, kind: 'barrier' });
    }
    // 路灯：16 个街区 × 4 个街角 = 64 盏（灯臂指向相邻的马路）
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c323a, roughness: 0.45, metalness: 0.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe7a8, emissiveIntensity: 2.0 });
    const lampPos = [];
    for (let ci = 0; ci < ROAD_C.length - 1; ci++) for (let ri = 0; ri < ROAD_C.length - 1; ri++) {
      const b = blockRect(ci, ri);
      lampPos.push([b.x0 + 0.75, b.z0 + 0.75, -1], [b.x1 - 0.75, b.z0 + 0.75, 1], [b.x0 + 0.75, b.z1 - 0.75, -1], [b.x1 - 0.75, b.z1 - 0.75, 1]);
    }
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 5.2, 8);
    const armGeo = new THREE.BoxGeometry(0.08, 0.08, 1.3);
    const headGeo = new THREE.BoxGeometry(0.34, 0.12, 0.62);
    for (const [lx, lz, dirX] of lampPos) {
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.set(lx, 2.6, lz); g.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat); arm.position.set(lx + dirX * 0.65, 5.15, lz); arm.rotation.y = Math.PI / 2; g.add(arm);
      const head = new THREE.Mesh(headGeo, headMat); head.position.set(lx + dirX * 1.15, 5.05, lz); g.add(head);
    }
    // 消防栓（8 个：新建筑门口人行道 + 两栋大厦前）
    const hydMat = new THREE.MeshStandardMaterial({ color: 0xc63a2c, roughness: 0.6, metalness: 0.3 });
    for (const [hx, hz] of [[-20.0, -35.2], [19.0, -35.2], [-35.2, 20.5], [35.2, 10.2], [-18.8, 35.2], [18.8, 35.2], [-35.3, -18.6], [35.3, -11.4]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.62, 10), hydMat); b.position.set(hx, 0.31, hz); b.castShadow = true; g.add(b);
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), hydMat); t.position.set(hx, 0.66, hz); g.add(t);
      this.addBox(hx - 0.17, 0, hz - 0.17, hx + 0.17, 0.78, hz + 0.17, 'metal');
    }
  }

  /* ═══════════════════════ 集装箱（静态碰撞 + 门条） ═══════════════════════ */
  _decalTex(key, W, H, draw) {
    this._decals = this._decals || {};
    if (this._decals[key]) return this._decals[key];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    draw(c.getContext('2d'), W, H);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    this._decals[key] = t; return t;
  }
  _container(x, z, w, h, d, tint) {
    const T = this.textures;
    const mat = this._std(T.container, 1, { roughness: 0.62, metalness: 0.55, color: tint, normalScale: new THREE.Vector2(1.6, 1.6) });
    mat.map = T.container.map.clone(); mat.map.repeat.set(2, 1); mat.map.needsUpdate = true;
    const g = new THREE.Group(); g.position.set(x, 0, z); this.group.add(g);
    const box = (sw, sh, sd, m2, px, py, pz) => { const q = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), m2); q.position.set(px, py, pz); q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = h / 2; m.castShadow = true; m.receiveShadow = true; g.add(m);
    const steel = new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.5, metalness: 0.72 });
    const steelD = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.55, metalness: 0.7 });
    // 上下框梁 + 四角立柱 + 8 个角件
    for (const sy of [0, 1]) {
      for (const sx of [-1, 1]) box(0.13, 0.16, d + 0.05, steel, sx * (w / 2 - 0.015), sy ? h - 0.06 : 0.06, 0);
      for (const sz of [-1, 1]) box(w + 0.05, 0.16, 0.13, steel, 0, sy ? h - 0.06 : 0.06, sz * (d / 2 - 0.015));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [0, 1]) box(0.22, 0.2, 0.22, steel, sx * (w / 2 - 0.05), sy ? h - 0.07 : 0.07, sz * (d / 2 - 0.05));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.09, h - 0.3, 0.09, steel, sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03));
    // 箱门：长轴端面（长边沿 z 则门在 -z 端；长边沿 x 则门在 -x 端）
    const alongZ = d >= w, dW = alongZ ? w : d, dD = alongZ ? d : w;
    const zs = -1, halfW = dW / 2 - 0.12, dh = h - 0.34, dy = h / 2;
    const doorMat = new THREE.MeshStandardMaterial({ map: mat.map, normalMap: T.container.normalMap, roughness: 0.6, metalness: 0.55, color: tint });
    for (const sgn of [-1, 1]) {
      // 门板（左右两扇）
      const panel = new THREE.Mesh(new THREE.BoxGeometry(halfW, dh, 0.045), doorMat);
      if (alongZ) panel.position.set(sgn * (halfW / 2 + 0.03), dy, zs * (dD / 2 + 0.012)); else { panel.position.set(zs * (dD / 2 + 0.012), dy, -sgn * (halfW / 2 + 0.03)); panel.rotation.y = Math.PI / 2; }
      panel.castShadow = true; g.add(panel);
      // 4 根锁杆 + 把手 + 铰链
      for (let k = 0; k < 2; k++) {
        const off = sgn * (0.2 + k * 0.45) * halfW;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, dh + 0.06, 8), steel);
        if (alongZ) rod.position.set(off, dy, zs * (dD / 2 + 0.055)); else rod.position.set(zs * (dD / 2 + 0.055), dy, -off);
        rod.castShadow = true; g.add(rod);
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.2), steelD);
        if (alongZ) hd.position.set(off, dy - 0.16, zs * (dD / 2 + 0.13)); else { hd.rotation.y = Math.PI / 2; hd.position.set(zs * (dD / 2 + 0.13), dy - 0.16, -off); }
        g.add(hd);
      }
      for (let k = -1; k <= 1; k++) {
        const hg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.09), steelD);
        if (alongZ) hg.position.set(sgn * (halfW + 0.02), dy + k * dh * 0.36, zs * (dD / 2 + 0.01)); else hg.position.set(zs * (dD / 2 + 0.01), dy + k * dh * 0.36, -sgn * (halfW + 0.02));
        g.add(hg);
      }
    }
    // 箱侧编号贴字
    const tex = this._decalTex('ctn' + Math.round(tint), 256, 96, (x2) => {
      x2.fillStyle = 'rgba(0,0,0,0)'; x2.clearRect(0, 0, 256, 96);
      x2.fillStyle = '#e8e8e8'; x2.font = 'bold 46px "Microsoft YaHei", system-ui, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
      x2.fillText('OI-CARGO', 128, 34); x2.font = 'bold 28px monospace'; x2.fillText('C' + (Math.round(tint) % 977).toString().padStart(4, '0') + ' · 22G1', 128, 74);
    });
    const dm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 });
    for (const sgn of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), dm);
      if (alongZ) { pl.position.set(sgn * (w / 2 + 0.012), h * 0.62, 0.6 * zs); pl.rotation.y = sgn * Math.PI / 2; } else { pl.position.set(0.6 * zs, h * 0.62, sgn * (d / 2 + 0.012)); if (sgn < 0) pl.rotation.y = Math.PI; }
      g.add(pl);
    }
    this.addBox(x - w / 2, 0, z - d / 2, x + w / 2, h + 0.1, z + d / 2, 'container');
  }

  /* ═══════════════════════ 动态刚体道具（Rapier：可推 / 可炸飞 / 可翻滚） ═══════════════════════ */
  _buildDynamicProps() {
    const g = this.group;
    const crates = [
      [-2.8, 11.5], [2.9, -11.0], [-12.6, 3.3], [12.5, -3.3],
      [-19.8, 28.6], [19.6, -28.4], [11.8, -11.6], [8.4, -46.6],
      [-34.6, 12.5], [34.4, -12.5], [-46.5, 3.2], [46.4, -3.2],
      [-3.1, 44.5], [3.2, -44.6], [27.8, 45.5], [-28.0, -45.5],
      [45.6, 27.6], [-45.4, -27.4], [7.6, -69.6], [-69.4, 33.5],
    ];
    for (const [x, z] of crates) {
      const mesh = this._crateMesh(1.32, 1.3, 1.32);
      mesh.position.set(x, 0.65 + 0.15 * (this._indoorAt(x, z) ? 1 : 0), z); g.add(mesh);
      const y = 0.65 + 0.15 * (this._indoorAt(x, z) ? 1 : 0);
      this.addBox(x - 0.68, y - 0.65, z - 0.68, x + 0.68, y + 0.65, z + 0.68, 'wood', true);
      this.dynamicProps.push({ kind: 'crate', mat: 'wood', shape: 'box', hx: 0.68, hy: 0.65, hz: 0.68, x, y, z, mass: 24, mesh });
    }
    const talls = [[-15.5, 30.6], [15.5, -30.6], [2.9, 5.0], [-33.2, -45.0], [33.2, 45.0], [-45.0, 33.2], [45.0, -33.2]];
    for (const [x, z] of talls) {
      const mesh = this._crateMesh(1.5, 2.6, 1.5, 0.86);
      mesh.position.set(x, 1.3, z); g.add(mesh);
      this.addBox(x - 0.77, 0, z - 0.77, x + 0.77, 2.6, z + 0.77, 'wood', true);
      this.dynamicProps.push({ kind: 'tall', mat: 'wood', shape: 'box', hx: 0.77, hy: 1.3, hz: 0.77, x, y: 1.3, z, mass: 62, mesh });
    }
    const barrels = [[-3.1, -8.6], [3.1, 9.2], [-19.4, 25.0], [19.4, -25.0], [-31.5, 21.5], [31.5, -21.5], [-3.1, 41.0], [3.1, -41.0], [-58.6, 31.5], [58.6, -31.5], [-31.5, -58.5], [31.5, 58.5]];
    for (const [x, z] of barrels) {
      const mesh = this._barrelMesh();
      mesh.position.set(x, 0.475, z); g.add(mesh);
      this.addBox(x - 0.38, 0, z - 0.38, x + 0.38, 0.95, z + 0.38, 'metal', true);
      this.dynamicProps.push({ kind: 'barrel', mat: 'metal', shape: 'cyl', hx: 0.38, hy: 0.475, hz: 0.38, x, y: 0.475, z, mass: 16, friction: 0.55, restitution: 0.18, mesh });
    }
  }
  _indoorAt(x, z) {
    for (const [x0, z0, x1, z1] of [
      [-17, -17, -5, -5], [5, -17, 17, -5], [-17, 5, -5, 17], [4.6, 4.6, 13.5, 17.4],
      [-23, -53, -7, -37], [7, -53, 23, -37], [-53, 7, -37, 23], [37, 7, 53, 23],
      [-53, -23, -37, -7], [-54, 36, -36, 54], [37, -23, 53, -7], [37, 36, 53, 54], [-23, 37, -7, 53], [7, 37, 23, 53],
    ]) {
      if (x > x0 + 0.5 && x < x1 - 0.5 && z > z0 + 0.5 && z < z1 - 0.5) return true;
    }
    return false;
  }

  // v3.5：重要武器箱（全图一局固定 6 个 · 分别藏在军械库 / 银行金库 / 金融大厦 / 环球金融中心 / 酒店金库 / 地下研究所）
  _buildWeaponCases() {
    const cases = [
      { id: 'wcase_1', x: 262.6, z: 58.4, yaw: 0, y: 0.15, region: 'mil' },          // 西南军械库金库
      { id: 'wcase_2', x: 46.0, z: 52.6, yaw: Math.PI, y: 0.15, region: 'inner' },    // 主银行金库
      { id: 'wcase_3', x: 400.8, z: -192.6, yaw: Math.PI, y: 0.15, region: 'cbd' },   // 东岸保险大厦金库
      { id: 'wcase_4', x: 345.4, z: -262.4, yaw: 0, y: 0.15, region: 'cbd' },         // 环球金融中心金库
      { id: 'wcase_5', x: -48.4, z: -21.6, yaw: Math.PI, y: 0.15, region: 'inner' },  // 酒店金库
      { id: 'wcase_6', x: -32.2, z: 2.2, yaw: Math.PI / 2, y: -16.0, region: 'lab' }, // 地下 B3 研究所金库
    ];
    for (const c of cases) this.lootSpots.push({ ...c, kind: 'weaponcase' });
    this.weaponCases = cases.map(c => c.id);
  }

  // 搜刮容器 → 静态碰撞小盒（高度按容器类型）
  _buildLootColliders() {
    const H = { military: 0.62, medcab: 1.14, toolbox: 0.58, safe: 0.74, trash: 0.9, vaultsafe: 1.36, drawer: 0.62, filecab: 1.36, matpile: 0.92, weaponcase: 0.68 };
    for (const sp of this.lootSpots) {
      const h = H[sp.kind] || 0.7, y = sp.y || 0;
      let hx = 0.46, hz = 0.32;
      if (sp.kind === 'vaultsafe') { hx = 0.64; hz = 0.5; }
      if (sp.kind === 'weaponcase') { hx = 0.6; hz = 0.36; }
      if (sp.kind === 'drawer') { hx = 0.3; hz = 0.27; }
      if (sp.kind === 'filecab') { hx = 0.32; hz = 0.3; }
      if (sp.kind === 'matpile') { hx = 0.9; hz = 0.6; }
      if (Math.abs(Math.sin(sp.yaw || 0)) > 0.7) { const t = hx; hx = hz; hz = t; }
      this.addBox(sp.x - hx, y, sp.z - hz, sp.x + hx, y + h, sp.z + hz, 'metal');
    }
  }

  /* ---- 细化建模：带边框木条 / 金属包角 / 斜撑的木箱 ---- */
  _crateMesh(w, h, d, tone = 1) {
    const T = this.textures;
    if (!this._crateMats) {
      this._crateMats = {
        wood: this._std(T.wood, 1, { roughness: 0.88, normalScale: new THREE.Vector2(1.15, 1.15) }),
        frame: new THREE.MeshStandardMaterial({ map: T.wood.map, normalMap: T.wood.normalMap, roughness: 0.93, color: 0x8a6242 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x3a4046, metalness: 0.78, roughness: 0.42 }),
      };
      this._crateMats.wood.color.setScalar(tone);
      this._crateMats.frame.color.multiplyScalar(tone);
    }
    const M = this._crateMats, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.wood);
    body.castShadow = true; body.receiveShadow = true; g.add(body);
    const t = 0.075;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(t * 1.4, h + 0.03, t * 1.4), M.frame);
      post.position.set(sx * (w / 2 - t * 0.45), 0, sz * (d / 2 - t * 0.45)); post.castShadow = true; g.add(post);
    }
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, t, t), M.frame);
        rail.position.set(0, sy * (h / 2 - t * 0.45), sz * (d / 2 - t * 0.42)); rail.castShadow = true; g.add(rail);
      }
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(t, t, d + 0.02), M.frame);
        rail.position.set(sx * (w / 2 - t * 0.42), sy * (h / 2 - t * 0.45), 0); rail.castShadow = true; g.add(rail);
      }
    }
    const diag = Math.hypot(w, h) - 0.12;
    for (const sz of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(diag, 0.06, 0.028), M.frame);
      brace.position.set(0, 0, sz * (d / 2 + 0.012));
      brace.rotation.z = Math.atan2(h, w) * sz; brace.castShadow = true; g.add(brace);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), M.steel);
      cap.position.set(sx * (w / 2 - 0.03), sy * (h / 2 - 0.03), sz * (d / 2 - 0.03)); g.add(cap);
    }
    // 侧板木板缝 + 喷漆编号（左右两面）
    if (!this._crateLabel) {
      this._crateLabel = new THREE.MeshStandardMaterial({ map: this._decalTex('crateLbl', 256, 160, (x) => {
        x.clearRect(0, 0, 256, 160);
        x.fillStyle = '#e6d8b8'; x.fillRect(6, 6, 244, 148);
        x.strokeStyle = '#6b2a1c'; x.lineWidth = 6; x.strokeRect(6, 6, 244, 148);
        x.fillStyle = '#6b2a1c'; x.font = 'bold 54px "Microsoft YaHei", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('军需物资', 128, 56); x.font = 'bold 30px monospace'; x.fillText('FRAGILE ▲▲', 128, 112);
      }), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 });
    }
    if (Math.abs(w - 0.9) > 0.2 || true) {
      for (const sx of [-1, 1]) {
        const lbl = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.72, d * 0.6), Math.min(0.44, d * 0.36)), this._crateLabel);
        lbl.position.set(sx * (w / 2 + 0.006), 0.05, 0); lbl.rotation.y = sx * Math.PI / 2; g.add(lbl);
      }
    }
    return g;
  }

  /* ---- 细化建模：带加强筋 / 顶盖 / 桶口 / 底盖的钢制油桶 ---- */
  _barrelMesh() {
    const T = this.textures;
    if (!this._barrelMats) {
      this._barrelMats = {
        body: new THREE.MeshStandardMaterial({ map: T.metal.map, normalMap: T.metal.normalMap, roughnessMap: T.metal.roughnessMap, roughness: 0.52, metalness: 0.78, color: 0x8a5a3a }),
        rib: new THREE.MeshStandardMaterial({ map: T.metal.map, roughness: 0.42, metalness: 0.86, color: 0x6e4a30 }),
        top: new THREE.MeshStandardMaterial({ map: T.metal.map, roughness: 0.38, metalness: 0.88, color: 0x9a6a44 }),
      };
    }
    const M = this._barrelMats, g = new THREE.Group();
    const H = 0.95, R = 0.38;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 22, 1, true), M.body);
    body.castShadow = true; body.receiveShadow = true; g.add(body);
    for (const y of [-0.25, 0.25]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(R + 0.008, 0.026, 8, 26), M.rib);
      rib.rotation.x = Math.PI / 2; rib.position.y = y; rib.castShadow = true; g.add(rib);
    }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.018, R - 0.018, 0.03, 22), M.top);
    top.position.y = H / 2 - 0.012; top.castShadow = true; g.add(top);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.018, R - 0.018, 0.03, 22), M.rib);
    bottom.position.y = -H / 2 + 0.012; g.add(bottom);
    const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12), M.rib);
    bung.position.set(0.2, H / 2 + 0.014, 0.12); g.add(bung);
    const bung2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), M.rib);
    bung2.position.set(0.24, H / 2 + 0.014, -0.06); g.add(bung2);
    for (const y of [-H / 2 + 0.03, H / 2 - 0.03]) { const ch = new THREE.Mesh(new THREE.TorusGeometry(R + 0.004, 0.014, 6, 26), M.rib); ch.rotation.x = Math.PI / 2; ch.position.y = y; g.add(ch); }
    // 危险品警示带（黄黑斜纹 + 易燃字样）
    if (!this._barrelMats.band) {
      this._barrelMats.band = new THREE.MeshStandardMaterial({ map: this._decalTex('hazband', 512, 64, (x) => {
        x.fillStyle = '#d7b21e'; x.fillRect(0, 0, 512, 64);
        x.fillStyle = '#16161a'; for (let i = -1; i < 26; i++) { x.beginPath(); x.moveTo(i * 22, 64); x.lineTo(i * 22 + 12, 64); x.lineTo(i * 22 + 34, 0); x.lineTo(i * 22 + 22, 0); x.closePath(); x.fill(); }
        x.fillStyle = '#d7b21e'; x.fillRect(90, 8, 332, 48);
        x.fillStyle = '#16161a'; x.font = 'bold 34px "Microsoft YaHei", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('⚠ 易燃 FLAMMABLE', 256, 34);
      }), roughness: 0.6, metalness: 0.2 });
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.2, 26, 1, true), this._barrelMats.band);
    band.position.y = 0.0; g.add(band);
    return g;
  }

  /* ═══════════════════════ 场外远景天际线 ═══════════════════════ */
  // v2.2：原来的「墙外天际线高楼」换成远海小岛屿 / 礁石 / 灯塔（岛上看出去是海和远岛）
  _buildSkyline() {
    // v4.11：远海岛屿群 / 灯塔 / 钻井平台 / 货轮 / 浮标 全部迁移到 coastpro.js（带旋转光束 / 风机 / 火山烟 / 闪烁航标）
  }

  /* ------------------------------- 物理 / 射线 ------------------------------- */

  // 返回最近命中：{t, point:[x,y,z], normal:[x,y,z], mat, thickness, resist, box}
  raycast(origin, dir, maxDist = 260) {
    let best = Infinity, hit = null;
    // 地面 y=0
    if (dir.y < -1e-6 && origin.y > 0.01) {      // v2.5：地下（y<0）不再误命中 y=0 的地面
      const t = -origin.y / dir.y;
      if (t > 0.001 && t < maxDist) {
        best = t; hit = { t, point: [origin.x + dir.x * t, 0.15, origin.z + dir.z * t], normal: [0, 1, 0], mat: 'concrete', thickness: 0.4, resist: MAT_RESIST.concrete, box: null };
        hit.point[1] = 0;
      }
    }
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const idx = dir.x !== 0 ? 1 / dir.x : 1e30;
    const idy = dir.y !== 0 ? 1 / dir.y : 1e30;
    const idz = dir.z !== 0 ? 1 / dir.z : 1e30;
    // v4.49：空间网格 DDA 遍历 —— 25k+ 碰撞盒只测射线经过的格子（+ 巨型盒），LOS / 子弹检测 CPU 大幅下降
    const g = this._ensureColGrid(), CELL = g.cell;
    const st = ++g.stamp;
    const test = (b) => {
      if (b.dyn || b._qs === st) return; b._qs = st;
      let t1 = (b.minX - ox) * idx, t2 = (b.maxX - ox) * idx;
      let tmin = t1 < t2 ? t1 : t2, tmax = t1 < t2 ? t2 : t1;
      let axis = 0;
      t1 = (b.minY - oy) * idy; t2 = (b.maxY - oy) * idy;
      let a = t1 < t2 ? t1 : t2, c = t1 < t2 ? t2 : t1;
      if (a > tmin) { tmin = a; axis = 1; }
      if (c < tmax) tmax = c;
      t1 = (b.minZ - oz) * idz; t2 = (b.maxZ - oz) * idz;
      a = t1 < t2 ? t1 : t2; c = t1 < t2 ? t2 : t1;
      if (a > tmin) { tmin = a; axis = 2; }
      if (c < tmax) tmax = c;
      if (tmax < tmin || tmin < 0.0005) return;       // 不相交，或起点在盒内（忽略自身所在盒）
      if (tmin < best && tmin < maxDist) {
        best = tmin;
        const n = [0, 0, 0];
        n[axis] = axis === 0 ? -Math.sign(dir.x) : axis === 1 ? -Math.sign(dir.y) : -Math.sign(dir.z);
        hit = {
          t: tmin, point: [ox + dir.x * tmin, oy + dir.y * tmin, oz + dir.z * tmin], normal: n,
          mat: b.mat, thickness: Math.max(0.05, tmax - tmin), resist: b.resist, box: b,
        };
      }
    };
    for (let i = 0; i < g.big.length; i++) test(g.big[i]);
    let cx = Math.floor(ox / CELL), cz = Math.floor(oz / CELL);
    const stepX = dir.x > 0 ? 1 : (dir.x < 0 ? -1 : 0), stepZ = dir.z > 0 ? 1 : (dir.z < 0 ? -1 : 0);
    const tDeltaX = dir.x !== 0 ? Math.abs(CELL * idx) : Infinity;
    const tDeltaZ = dir.z !== 0 ? Math.abs(CELL * idz) : Infinity;
    // 到下一格边界的射线参数（浮点误差 +1e-9 防止重复访问同一格）
    let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? (cx + 1) * CELL - ox : ox - cx * CELL) / Math.abs(dir.x)) : Infinity;
    let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? (cz + 1) * CELL - oz : oz - cz * CELL) / Math.abs(dir.z)) : Infinity;
    let tCur = 0, guard = 0;
    const tStop = Math.min(maxDist, best);
    while (tCur <= tStop && guard++ < 600) {
      const cell = g.cells.get((cx + 512) * 1024 + (cz + 512));
      if (cell) for (let j = 0; j < cell.length; j++) test(cell[j]);
      if (best <= tCur + 1e-6) break;
      if (tMaxX < tMaxZ) { tCur = tMaxX; tMaxX += tDeltaX; cx += stepX; }
      else if (tMaxZ < Infinity) { tCur = tMaxZ; tMaxZ += tDeltaZ; cz += stepZ; }
      else break;
      if (stepX === 0 && stepZ === 0) break;
    }
    return hit;
  }

  // 把玩家（竖直圆柱半径 r）从墙体里推出来（修改并返回 pos）
  // v2.2：把点约束在岛内（margin = 距离海岸线的最小留白；负数 = 允许稍微出界）
  constrainIsland(pos, margin = 0.8) {
    // v4.4：任意有机岛屿轮廓 —— 用 SDF + 数值梯度把越界点沿法线推回岛内（留出 margin 米岸线缓冲）
    // v4.18：活动区 = 主岛 ∪ 桥廊（星港跨海大桥）∪ 雾隐岛（第二座岛）→ 取三者 SDF 的最小值做统一边界
    const F = (x, z) => Math.min(islandSDF(x, z), extraSDF(x, z));
    let d = F(pos.x, pos.z) + margin;
    if (d <= 0) return false;
    const e = 0.5, gx = (F(pos.x + e, pos.z) - F(pos.x - e, pos.z)) / (2 * e), gz = (F(pos.x, pos.z + e) - F(pos.x, pos.z - e)) / (2 * e);
    const gl = Math.hypot(gx, gz) || 1;
    for (let it = 0; it < 3 && d > 0; it++) {
      pos.x -= (gx / gl) * d; pos.z -= (gz / gl) * d;
      d = F(pos.x, pos.z) + margin;
    }
    return true;
  }
  inIsland(x, z, margin = 0) { return islandSDF(x, z) <= -margin; }
  // v4.4：沿方位角二分求岛岸线半径（岛屿对中心星形，适用于全部岬角/海湾）
  islandRadius(ang) { const cx = Math.cos(ang), cz = Math.sin(ang); let lo = 100, hi = 900; for (let k = 0; k < 26; k++) { const mid = (lo + hi) / 2; if (islandSDF(cx * mid, cz * mid) < 0) lo = mid; else hi = mid; } return lo; }
  // v4.4：有机岛屿轮廓（Shape 采样多边形，delta>0 向外扩一圈：沙滩 / 浪花带）
  islandShape(delta = 0) {
    const N = 240, s = new THREE.Shape();
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, r = this.islandRadius(a) + delta;
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      if (i === 0) s.moveTo(px, -pz); else s.lineTo(px, -pz);       // 形状 Y = -世界 Z（绕 X 旋转 -90° 后回到世界 Z）
    }
    s.closePath(); return s;
  }
  collideXZ(pos, radius, height, stepUp = 0.42) {
    const g = this._ensureColGrid(), CELL = g.cell;
    for (let iter = 0; iter < 2; iter++) {
      const st = ++g.stamp;
      const cx0 = Math.floor((pos.x - radius) / CELL), cx1 = Math.floor((pos.x + radius) / CELL);
      const cz0 = Math.floor((pos.z - radius) / CELL), cz1 = Math.floor((pos.z + radius) / CELL);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const cell = g.cells.get((cx + 512) * 1024 + (cz + 512)); if (!cell) continue;
        for (let j = 0; j < cell.length; j++) {
          const b = cell[j]; if (b._qs === st) continue; b._qs = st;
          this._pushXZ(pos, radius, height, stepUp, b);
        }
      }
      for (let j = 0; j < g.big.length; j++) {
        const b = g.big[j]; if (b._qs === st) continue; b._qs = st;
        this._pushXZ(pos, radius, height, stepUp, b);
      }
    }
    if (this.island) this.constrainIsland(pos, 0.8);   // v2.2：岛屿边界（SDF 推回岛内），取代 v2.1 的 ±cityHalf 方形 clamp
    return pos;
  }

  // 玩家脚下（x,z,r 范围内）不高于 feetY+step 的最高平面高度
  floorHeight(x, z, radius, feetY, step = 0.45) {
    // v2.5：地上（脚底 y ≥ -1.5）以地面 y=0 为底；地下（B1 及更深）以 -1e4 为底，只取碰撞盒顶面（地下楼板 / 台阶 / 平台都是碰撞盒）
    let floor = feetY > -1.5 ? 0 : -1e4;
    const limit = feetY + step;
    const g = this._ensureColGrid(), CELL = g.cell;
    const st = ++g.stamp;
    const cx0 = Math.floor((x - radius) / CELL), cx1 = Math.floor((x + radius) / CELL);
    const cz0 = Math.floor((z - radius) / CELL), cz1 = Math.floor((z + radius) / CELL);
    const test = (b) => {
      if (b._qs === st) return; b._qs = st;
      if (b.maxY > limit || b.maxY <= floor) return;
      const cx = x < b.minX ? b.minX : (x > b.maxX ? b.maxX : x);
      const cz = z < b.minZ ? b.minZ : (z > b.maxZ ? b.maxZ : z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) floor = b.maxY;
    };
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const cell = g.cells.get((cx + 512) * 1024 + (cz + 512)); if (!cell) continue;
      for (let j = 0; j < cell.length; j++) test(cell[j]);
    }
    for (let j = 0; j < g.big.length; j++) test(g.big[j]);
    return floor;
  }

  // 视线检测（返回 true 表示两点之间无遮挡）
  hasLOS(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    const h = this.raycast({ x: ax, y: ay, z: az }, dir, len - 0.05);
    return !h;
  }
}