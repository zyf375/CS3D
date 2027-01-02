// CS3D v4.70 · mapmgr.js —— 多地图系统 + 地图管理器 2.0（Map Manager）
// ─────────────────────────────────────────────────────────────────────────────
// 本模块提供：
//   ① 地图注册表 MAPS：1 张完整世界地图「霓虹城 · 全域」+ 3 张新地图（战区）：
//        · 星港 · 集装箱码头（港区，夜港细雨）
//        · 星河 · 航天基地（北区，暮色发射日 · 沙尘）
//        · 雾隐岛 · 忘川镇（彼岸第二岛，雾夜阴雨）
//   ② 地图管理器 MapManager：主菜单地图选择条 + 「🗺 地图管理器」面板（卡片 / 预览图 / 详情）、
//      选择持久化（localStorage cs3d_map）+ URL 深链（?map=id）、联机房间地图同步（server.js 校验）。
//   ③ 战区系统 ZoneRuntime：圆形战区边界（constrainIsland 推回 + 警告）、战区指挥部（帐篷 / 沙袋 / 军旗 /
//      照明 / 战区告示牌）、战区补给箱（lootSpots）、掩体、载具、训练假人、边界警戒桩与警示牌、
//      环境（太阳 / 天空 / 雾 / 曝光 / 星空 / 雨丝 / 浮尘）、雷达边界环、位置条地图名。
//   ④ 与世界地图（neon）完全兼容：neon 不做任何战区限制，故事 / 任务 / 寻墓 / 阵地战只在 neon 可用。
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { extraSDF } from './bridge.js';
import TerrainPro, { TERRAIN_VERSION } from './terrainpro.js';
import { RoadPro, ROADPRO_VERSION } from './roadpro.js';   // v4.72：新地图道路细节系统（沥青 / 混凝土 / 湿石板路 + 标线 / 贴花 / 路灯 / 护栏 / 路牌）   // v4.70：新地图地形系统 2.0（高台 / 台地 / 沙丘 / 积水洼 / 木栈道 / 乱石滩 / 地表贴花）

export const MAP_VERSION = '4.73';
const LS_KEY = 'cs3d_map';

/* ══════════════════════════════ 地图注册表 ══════════════════════════════ */
export const MAPS = [
  {
    id: 'neon', name: '霓虹城 · 全域', sub: 'NEON CITY · FULL ISLAND', icon: '🏙', tag: '默认 · 完整世界', kind: 'world',
    desc: '完整的 960m 滨海都市岛：内城 5×5 街区（医院 / 市政厅 / 学校 / 图书馆 / 地铁）、外城八区（航天基地 / 军区 / 港区 / 山脊新城 …）、跨海大桥与彼岸雾隐岛。故事、任务、寻墓、阵地战全部在此地图。',
    features: ['内城 16 街区 + 全部可进入建筑', '外城八区 + 星港跨海大桥 + 雾隐岛', '故事 / 任务 / 寻墓 / 阵地战 / 联机全模式'],
    meta: { size: '960 × 960 m', weather: '晴 · 微雾', time: '午后' },
    theme: { accent: '#3ee6ff', bg: ['#0b2233', '#123a4f'], env: null, stars: false, weather: null },
    zone: null,
  },
  {
    id: 'harbor', name: '星港 · 集装箱码头', sub: 'HARBOR WARZONE', icon: '⚓', tag: '新地图 · 战区', kind: 'zone',
    desc: '港区 216m 圆形战区：七排集装箱堆场与两座塔吊、港务调度中心、港务货运站·冷链仓库（可进入）、港区加油站。入夜细雨，霓虹倒映在湿漉的码头上；战区指挥部设在堆场中路的空地。',
    features: ['潮汐装卸高台（双侧斜坡可登）· 防波堤乱石堆 · 雨夜积水洼', '集装箱堆场迷宫（可翻越 / 可作掩体）· 塔吊 · 港务调度中心（调度大屏 / 沙盘 / 终端）· 加油站', 'v4.71 可进入建筑：港务货运站·冷链仓库（货检大厅 + -18℃ 冷藏库）· 调度终端 / 冷链温控台', '夜港细雨 + 星空 + 战区补给 5 处 + 2 辆载具'],
    meta: { size: '直径 216 m', weather: '夜 · 细雨', time: '深夜', terrain: '装卸高台 · 防波堤乱石 · 积水洼' },
    theme: {
      accent: '#ffb648', bg: ['#08111f', '#16324a'], stars: true,
      weather: { type: 'rain', color: 0x9fc4e8, count: 900, size: 0.06, opacity: 0.55, vy: -24, wind: 3.2 },
      env: {
        sun: { elev: 16, azim: 212, color: 0x9fb4ff, int: 0.9 }, hemi: { sky: 0x33507a, ground: 0x0c1220, int: 0.62 },
        fog: { color: 0x0a1522, mul: 1.5 }, expMul: 1.35, envInt: 0.34,
        sky: { turbidity: 7.5, rayleigh: 1.5, mie: 0.02 },
      },
    },
    zone: { cx: 58, cz: 212, r: 108, label: '星港港区' },
    spawn: { x: 60, z: 236, face: [58, 196] },
    spawns: { T: { x: 52, z: 218 }, CT: { x: 64, z: 190 } },
    base: { x: 46, z: 206 },
    vehicles: [{ id: 'zn_hb_v1', kind: 'pickup', x: 42, z: 198, yaw: Math.PI / 2 }, { id: 'zn_hb_v2', kind: 'suv', x: 72, z: 208, yaw: -Math.PI / 2 }],
    crates: [
      { id: 'zn_hb_mil1', kind: 'military', name: '港区军需箱 · 调度中心', x: 53, z: 138, yaw: 0 },
      { id: 'zn_hb_tool1', kind: 'toolbox', name: '港区工具箱 · 加油站', x: 110, z: 140, yaw: 0.4 },
      { id: 'zn_hb_mil2', kind: 'military', name: '港区军需箱 · 堆场', x: 66, z: 196, yaw: 0.2 },
      { id: 'zn_hb_med1', kind: 'medcab', name: '港区医疗柜 · 调度中心', x: 31, z: 137, yaw: -0.3 },
      { id: 'zn_hb_tool2', kind: 'toolbox', name: '港区工具箱 · 南堆场', x: 100, z: 264, yaw: 0.5 },
    ],
    cover: [
      [40, 228, 0], [82, 228, 0], [58, 206, 0], [84, 198, Math.PI / 2],
      [36, 212, 0.3], [62, 250, -0.2], [86, 246, 0], [44, 244, 0.1],
    ],
    dummies: [[-6, -4, 0], [6, -4, 0], [-3, -9, 0], [3, -9, 0], [0, -14, 0], [-9, -12, 0]],
    landmarks: [
      { x: 53, z: 140, w: 50, d: 30, n: '港务调度中心' }, { x: 78, z: 176, w: 84, d: 22, n: '集装箱堆场' },
      { x: 78, z: 264, w: 72, d: 24, n: '南堆场' }, { x: 111, z: 138, w: 26, d: 16, n: '港区加油站' },
      { x: -32, z: 229, w: 26, d: 18, n: '港务货运站·冷链仓库' }, { x: 52, z: 278, w: 8, d: 8, n: '塔吊' }, { x: 100, z: 278, w: 8, d: 8, n: '塔吊' },
    ],
  },
  {
    id: 'space', name: '星河 · 航天基地', sub: 'AEROSPACE BASE WARZONE', icon: '🚀', tag: '新地图 · 战区', kind: 'zone',
    desc: '航天基地 250m 圆形战区：74m 总装测试厂房、发射台火箭与发射塔、推进剂储罐区、指挥控制中心、航天科普馆。暮色发射日，橙色沙尘笼罩发射坪。',
    features: ['红岩台地（245m 高 · 双斜坡可登）· 东西沙丘 · 陨石坑缘', '火箭发射台 · 总装测试厂房（芯级模型 / 总装检测终端）· 燃料储罐区 · 指挥控制中心（主控大屏 / 任务终端）· 科普馆（返回舱 / 火箭 / 航天服 / 导览屏）· 安检岗', '暮色沙尘 + 受光橙色天穹 + 战区补给 5 处 + 2 辆载具'],
    meta: { size: '直径 250 m', weather: '暮色 · 沙尘', time: '黄昏', terrain: '红岩台地 · 沙丘 · 陨石坑' },
    theme: {
      accent: '#ff7a45', bg: ['#2b1608', '#7a3a12'], stars: false,
      weather: { type: 'dust', color: 0xe6b077, count: 700, size: 0.1, opacity: 0.34, vy: -0.35, wind: 2.6 },
      env: {
        sun: { elev: 10, azim: 258, color: 0xffa258, int: 2.7 }, hemi: { sky: 0xffb27a, ground: 0x4b3424, int: 0.55 },
        fog: { color: 0xc98a55, mul: 1.15 }, expMul: 1.05, envInt: 0.45,
        sky: { turbidity: 13, rayleigh: 3.0, mie: 0.014 },
      },
    },
    zone: { cx: -22, cz: -212, r: 126, label: '航天基地' },
    spawn: { x: -18, z: -150, face: [-80, -190] },
    spawns: { T: { x: -18, z: -138 }, CT: { x: -14, z: -172 } },
    base: { x: -24, z: -152 },
    vehicles: [{ id: 'zn_sp_v1', kind: 'pickup', x: -10, z: -150, yaw: 0 }, { id: 'zn_sp_v2', kind: 'suv', x: -36, z: -146, yaw: Math.PI }],
    crates: [
      { id: 'zn_sp_mil1', kind: 'military', name: '航天军需箱 · 总装厂房', x: -63.5, z: -262, yaw: 0 },
      { id: 'zn_sp_tool1', kind: 'toolbox', name: '发射台工具箱', x: -62, z: -171, yaw: 0.5 },
      { id: 'zn_sp_med1', kind: 'medcab', name: '指挥中心医疗柜', x: 26.5, z: -252, yaw: -Math.PI / 2 },
      { id: 'zn_sp_mil2', kind: 'military', name: '科普馆军需箱', x: 26.5, z: -190, yaw: -Math.PI / 2 },
      { id: 'zn_sp_tool2', kind: 'toolbox', name: '储罐区工具箱', x: -101, z: -140, yaw: 0.3 },
    ],
    cover: [
      [-22, -196, 0], [-22, -228, 0], [-46, -212, Math.PI / 2], [2, -212, Math.PI / 2],
      [8, -186, 0.2], [-52, -184, 0.1], [4, -238, -0.2], [-48, -238, 0],
    ],
    dummies: [[-6, -4, 0], [6, -4, 0], [-3, -9, 0], [3, -9, 0], [0, -14, 0], [-9, -12, 0]],
    landmarks: [
      { x: -103, z: -262, w: 74, d: 48, n: '总装测试厂房' }, { x: -96, z: -195, w: 46, d: 46, n: '发射台 · 火箭' },
      { x: -120, z: -139, w: 40, d: 28, n: '推进剂储罐区' }, { x: 62, z: -252, w: 65, d: 40, n: '指挥控制中心' },
      { x: 59, z: -189, w: 58, d: 38, n: '航天科普馆' }, { x: -19, z: -120, w: 10, d: 8, n: '安检岗' },
    ],
  },
  {
    id: 'foghold', name: '雾隐岛 · 忘川镇', sub: 'FOGHOLD ISLE WARZONE', icon: '🌫', tag: '新地图 · 战区', kind: 'zone',
    desc: '跨海大桥彼岸的雾隐岛 410m 圆形战区：桥头检查站、忘川渔镇、潮汐修道院、沉没档案馆、试炼竞技场与观星台。雾夜阴雨，海雾压城。',
    features: ['忘川北丘 / 南岸草丘（双层草丘 · 斜坡可登）· 礁石群', '沼泽水塘 + 架空木栈道（可走）· 忘川镇 · 修道院 · 档案馆 · 观星台', 'v4.71 可进入建筑：忘川镇 6 间民居（酒馆 / 渔具铺 / 渔夫家 / 守夜人小屋 / 杂货铺 / 渔市仓）· 潮汐修道院主堂 · 沉没档案馆 · 检查站岗亭', '雾夜浓雾 + 阴雨 + 战区补给 6 处（岛上无公路，无载具）'],
    meta: { size: '直径 410 m', weather: '雾夜 · 阴雨', time: '深夜', terrain: '双层草丘 · 沼泽木栈道 · 礁石群' },
    theme: {
      accent: '#a98bff', bg: ['#0a0d1c', '#1f2440'], stars: true,
      weather: { type: 'rain', color: 0xb8c8e8, count: 900, size: 0.06, opacity: 0.5, vy: -21, wind: 2.2 },
      env: {
        sun: { elev: 17, azim: 190, color: 0xb9c6ff, int: 1.05 }, hemi: { sky: 0x42527a, ground: 0x10151f, int: 0.8 },
        fog: { color: 0x1a2433, mul: 2.0 }, expMul: 1.46, envInt: 0.32,
        sky: { turbidity: 6, rayleigh: 2.0, mie: 0.024 },
      },
    },
    zone: { cx: 1160, cz: -300, r: 205, label: '雾隐岛' },
    spawn: { x: 1008, z: -292, face: [1040, -222] },
    spawns: { T: { x: 1010, z: -286 }, CT: { x: 1024, z: -304 } },
    base: { x: 1012, z: -308 },
    vehicles: [],
    crates: [
      { id: 'zn_fg_mil1', kind: 'military', name: '忘川镇军需箱', x: 1030, z: -226, yaw: 0.3 },
      { id: 'zn_fg_tool1', kind: 'toolbox', name: '栈桥工具箱', x: 1006, z: -262, yaw: -0.4 },
      { id: 'zn_fg_mil2', kind: 'military', name: '修道院军需箱', x: 1114, z: -372, yaw: 0 },
      { id: 'zn_fg_med1', kind: 'medcab', name: '档案馆医疗柜', x: 1252, z: -238, yaw: 0.2 },
      { id: 'zn_fg_tool2', kind: 'toolbox', name: '竞技场工具箱', x: 1242, z: -330, yaw: 0 },
      { id: 'zn_fg_mil3', kind: 'military', name: '观星台军需箱', x: 1340, z: -290, yaw: 0.1 },
    ],
    cover: [
      [1016, -296, 0], [1020, -284, Math.PI / 2], [1004, -300, 0], [1024, -276, 0.3],
      [1000, -284, 0.1], [1032, -296, -0.2],
    ],
    dummies: [[8, 6, 0], [14, 0, 0], [18, -8, 0], [22, 4, 0], [10, -4, 0], [26, -2, 0]],
    landmarks: [
      { x: 1040, z: -222, w: 46, d: 34, n: '忘川镇' }, { x: 1118, z: -392, w: 42, d: 34, n: '潮汐修道院' },
      { x: 1258, z: -232, w: 34, d: 28, n: '沉没档案馆' }, { x: 1245, z: -362, w: 34, d: 34, n: '试炼竞技场' },
      { x: 1348, z: -286, w: 12, d: 12, n: '观星台' }, { x: 990, z: -296, w: 16, d: 16, n: '桥头检查站' },
    ],
  },
];

export const MAP_IDS = MAPS.map(m => m.id);
export function mapDef(id) { return MAPS.find(m => m.id === id) || null; }
export function mapName(id) { const d = mapDef(id); return d ? d.name : '霓虹城 · 全域'; }
export function mapShortName(id) { const d = mapDef(id); return d ? (d.name.split(' · ')[0] || d.name) : '霓虹城'; }

/* ══════════════════════════════ 选择持久化 / URL 深链 ══════════════════════════════ */
function readSaved() { try { const v = localStorage.getItem(LS_KEY); return mapDef(v) ? v : null; } catch (e) { return null; } }
function writeSaved(id) { try { localStorage.setItem(LS_KEY, id); } catch (e) {} }
function urlMap() { try { const u = new URLSearchParams(location.search).get('map'); return mapDef(u) ? u : null; } catch (e) { return null; } }
function syncUrl(id) { try { const u = new URL(location.href); if (id && id !== 'neon') u.searchParams.set('map', id); else u.searchParams.delete('map'); history.replaceState(null, '', u.toString()); } catch (e) {} }

/* ══════════════════════════════ 地图管理器 ══════════════════════════════ */
export const MapManager = {
  MAPS, version: MAP_VERSION,
  _sel: null,
  _panelEl: null, _cardsEl: null, _detailEl: null, _pillsEl: null,
  _mounted: false,

  /** 启动时解析当前地图：URL ?map= 优先（深链 / 联机换图），其次本地保存，最后默认 neon */
  resolve() { return urlMap() || readSaved() || 'neon'; },
  get currentId() { if (!this._sel) this._sel = this.resolve(); return this._sel; },
  get currentDef() { return mapDef(this.currentId) || MAPS[0]; },
  set currentId(id) { this._sel = mapDef(id) ? id : 'neon'; },

  select(id, opts = {}) {
    if (!mapDef(id)) return false;
    this._sel = id; writeSaved(id); if (!opts.silentUrl) syncUrl(id);
    try { localStorage.setItem('cs3d_map_id', id); } catch (e) {}
    this.renderPicker();
    return true;
  },

  /** 取某张地图在地图管理器里的运行态信息（测试 / 调试用） */
  info(G) {
    const def = (G && G.mapDef) || this.currentDef;
    const out = {
      version: MAP_VERSION, id: def.id, name: def.name, kind: def.kind, total: MAPS.length, ids: MAP_IDS.slice(),
      selected: this.currentId, env: !!def.theme.env, weather: def.theme.weather ? def.theme.weather.type : null,
    };
    if (def.kind === 'zone' && G && G.maprt) {
      const rt = G.maprt; const z = def.zone;
      out.zone = { cx: z.cx, cz: z.cz, r: z.r };
      out.spawn = rt.spawn ? { x: +rt.spawn.x.toFixed(1), z: +rt.spawn.z.toFixed(1) } : null;
      out.spawns = rt.spawns ? { T: { x: +rt.spawns.T.x.toFixed(1), z: +rt.spawns.T.z.toFixed(1) }, CT: { x: +rt.spawns.CT.x.toFixed(1), z: +rt.spawns.CT.z.toFixed(1) } } : null;
      out.base = rt.base ? { x: +rt.base.x.toFixed(1), z: +rt.base.z.toFixed(1) } : null;
      out.built = rt.built || null;
      out.crates = rt.crates || 0; out.cover = rt.cover || 0; out.vehicles = rt.vehicles || 0; out.posts = rt.posts || 0;
      const tr = G.map && G.map.terrainRt;
      out.terrain = (tr && tr.stats) ? tr.stats : null;
      const rd = G.map && G.map.roadRt;   // v4.72：道路细节统计
      if (rd) out.road = Object.assign({ version: ROADPRO_VERSION }, rd.stats);
    }
    // v4.71：新地图可进入建筑 + 交互终端（雾隐岛 / 星港 / 航天；任意地图都可查询）
    const zb = G && G.map && G.map.zbData;
    if (zb) out.zb = { stats: zb.stats, buildings: zb.buildings.map(b => ({ id: b.id, name: b.name, zone: b.zone, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, door: b.door, inside: b.inside, cold: b.cold || null, coldInside: b.coldInside || null })), points: zb.points.map(p => ({ id: p.id, name: p.name, x: p.x, z: p.z, r: p.r, zone: p.zone })) };
    return out;
  },

  /* ───────────── 世界接线：地图刚 new GameMap 之后调用（物理 / 物品初始化之前） ───────────── */
  setup(G) {
    const def = this.currentDef;
    G.mapDef = def; G.map.mapId = def.id;
    const map = G.map;
    const orig = map.constrainIsland.bind(map);
    if (def.kind === 'zone' && def.zone) {
      const z = def.zone;
      // 战区边界：先走岛屿 / 大桥 / 雾隐岛边界，再按圆形战区边界推回
      map.constrainIsland = (pos, margin = 0.8) => {
        const r = orig(pos, margin);
        const dx = pos.x - z.cx, dz = pos.z - z.cz, d = Math.hypot(dx, dz);
        const R = z.r - 1.4;
        if (d > R) { pos.x = z.cx + (dx / d) * R; pos.z = z.cz + (dz / d) * R; return true; }
        return r;
      };
      const rt = this._buildZone(map, def);
      rt.terrain = TerrainPro.build(map, def);   // v4.70：地形系统 2.0（高台 / 台地 / 沙丘 / 水塘 / 栈道 / 乱石 / 贴花；colliders / rampCols / cylCols 在 physics.init 时统一注册）
      rt.road = RoadPro.build(map, def);   // v4.72：道路细节系统（在 TerrainPro 之后、physics.init 之前；护栏 / 灯柱 / 路牌碰撞盒同步 addBox）
      G.maprtData = rt;
      map.zoneInfo = rt;
    } else {
      G.maprtData = null;
    }
    return def;
  },

  /* ───────────── 玩家 / HUD 创建之后调用：出生点重定向、雷达边界环、位置条、环境、天气 ───────────── */
  attach(G) {
    const def = this.currentDef;
    const rt = new MapRuntime(G, def);
    G.maprt = rt;
    this.applyEnv(G, def);
    rt.makeWeather();
    rt.wrapPlayer();
    rt.wrapHud();
    return rt;
  },

  /* ───────────── 环境（太阳 / 天空 / 雾 / 曝光 / 半球光 / IBL 强度） ───────────── */
  // 注意：整座城市自带赛博朋克黄昏氛围（cyberpunk.js 在 map 构建后、boot 后段 applyMood：紫红雾 + 紫红日 + 紫天穹顶 cyber-sky + 隐藏引擎 Sky），
  //       因此 applyEnv 必须在 buildCyberpunk 之后调用（main.js 在 G.cyber = buildCyberpunk(...) 之后会再次调用本函数）。
  applyEnv(G, def = this.currentDef) {
    const eng = G && G.engine; if (!eng) return;
    const sc = eng.scene, e = def && def.theme && def.theme.env;
    const u = eng.sky && eng.sky.material && eng.sky.material.uniforms;
    const dome = sc.getObjectByName('cyber-sky');
    if (!e) {   // 霓虹城 · 全域：恢复游戏原版赛博朋克黄昏氛围
      eng.envFogMul = 1; eng.envExpMul = 1;
      if (sc.fog) { sc.fog.color.setHex(0x2a1440); sc.fog.density = 0.00155; }
      eng._fogDensity = 0.00155;
      eng.sun.color.setHex(0xff7a55); eng.sun.intensity = 1.85;
      eng.hemi.color.setHex(0x6f63ff); eng.hemi.groundColor.setHex(0x2a1438); eng.hemi.intensity = 0.78;
      sc.environmentIntensity = 0.42;
      sc.background = new THREE.Color(0x05030e);
      if (eng.sky) eng.sky.visible = false;
      if (dome) dome.visible = true;
      eng.renderer.toneMappingExposure = 1.06;
      return;
    }
    const R = THREE.MathUtils.degToRad;
    const phi = R(90 - e.sun.elev), theta = R(e.sun.azim);
    eng.sunDir.setFromSphericalCoords(1, phi, theta);
    // 天空：夜港 / 雾隐岛 沿用赛博夜空穹顶（自带星点）；航天基地 用引擎 Sky 渲染暮色沙尘苍穹
    const useSky = def.id === 'space';
    if (useSky) {
      if (dome) dome.visible = false;
      if (eng.sky) eng.sky.visible = true;
      sc.background = null;
      if (u) {
        u.sunPosition.value.copy(eng.sunDir);
        u.turbidity.value = e.sky.turbidity; u.rayleigh.value = e.sky.rayleigh;
        u.mieCoefficient.value = e.sky.mie; u.mieDirectionalG.value = 0.82;
        if (eng.sky) eng.sky.material.needsUpdate = true;
      }
    } else {
      if (dome) dome.visible = true;
      if (eng.sky) eng.sky.visible = false;
      sc.background = new THREE.Color(0x05030e);
    }
    eng.sun.color.setHex(e.sun.color); eng.sun.intensity = e.sun.int;
    eng.sun.position.copy(eng.sunDir).multiplyScalar(85);
    eng.hemi.color.setHex(e.hemi.sky); eng.hemi.groundColor.setHex(e.hemi.ground); eng.hemi.intensity = e.hemi.int;
    if (sc.fog) sc.fog.color.setHex(e.fog.color);
    sc.environmentIntensity = e.envInt;
    eng.envFogMul = e.fog.mul || 1; eng.envExpMul = e.expMul || 1;
    eng.setQuality(eng.qualityKey);   // 重算雾密度 / 曝光（倍率在 engine.js 内相乘，换画质档后仍生效）
    eng._forceShadow = true;
    const p = (G.player && G.player.pos) || { x: 0, z: 0 };
    eng._shadowFocus.x = 1e9; eng.setShadowFocus(p.x, p.z);
  },

  /* ───────────── 战区建造：指挥部 / 补给 / 掩体 / 载具 / 警戒桩 / 警示牌 ───────────── */
  _buildZone(map, def) {
    const z = def.zone;
    const accent = def.theme.accent || '#ffb648';
    const rt = { def, zone: z, built: { posts: 0, signs: 0, tent: 0, sandbags: 0, flag: 0, lights: 0 }, crates: 0, cover: 0, vehicles: 0, posts: 0 };
    const group = new THREE.Group(); group.name = 'zone_' + def.id; map.group.add(group);
    const mats = {
      tent: new THREE.MeshStandardMaterial({ color: 0x4e5a3a, roughness: 0.92, metalness: 0.03 }),
      tentDark: new THREE.MeshStandardMaterial({ color: 0x353f28, roughness: 0.94 }),
      sand: new THREE.MeshStandardMaterial({ color: 0xb09a6e, roughness: 0.95 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x39424c, roughness: 0.5, metalness: 0.7 }),
      concrete: new THREE.MeshStandardMaterial({ color: 0x8c8f93, roughness: 0.9 }),
      stripe: new THREE.MeshStandardMaterial({ color: 0xe0b23a, roughness: 0.6, metalness: 0.1 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1c222a, roughness: 0.6, metalness: 0.5 }),
      post: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.7, metalness: 0.4 }),
      band: new THREE.MeshBasicMaterial({ color: new THREE.Color(accent) }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffe6b0 }),
      flag: new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), side: THREE.DoubleSide }),
    };
    const addBoxMesh = (w, h, d, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
    };
    rt.group = group; rt.mats = mats;

    // 出生点 / 指挥所 / 训练假人：在提示点附近自动找净空（半径内无碰撞盒、在陆地 / 岛内、在战区内）
    const inz = (x, zz, pad = 4) => Math.hypot(x - z.cx, zz - z.cz) < z.r - pad;
    const land = (x, zz) => Math.min(map.islandSDF(x, zz), extraSDF(x, zz)) < -4;
    let spawn = this._findClear(map, def.spawn.x, def.spawn.z, 2.2, inz, land);
    if (!spawn) spawn = { x: def.spawn.x, z: def.spawn.z };
    const face = def.spawn.face;
    spawn.yaw = face ? Math.atan2(-(face[0] - spawn.x), -(face[1] - spawn.z)) : 0;
    const fwdX = -Math.sin(spawn.yaw), fwdZ = -Math.cos(spawn.yaw);
    const spT = spawn;
    const spC = this._findClear(map, spawn.x + fwdX * 30, spawn.z + fwdZ * 30, 2.2, (x, zz) => inz(x, zz) && Math.hypot(x - spawn.x, zz - spawn.z) > 12, land) || spawn;
    spT.yaw = spawn.yaw; spC.yaw = spawn.yaw + Math.PI;
    rt.spawn = spawn; rt.spawns = { T: spT, CT: spC };

    // 战区指挥部：正对出生视线前方 10.5m（自动找 3.4m 净空，放不下就原地）
    const bx = spawn.x + fwdX * 10.5, bz = spawn.z + fwdZ * 10.5;
    const base = this._findClear(map, bx, bz, 3.4, inz, land) || { x: bx, z: bz };
    rt.base = base;
    this._buildBase(map, group, mats, base, def, rt, addBoxMesh);
    this._buildRing(map, group, mats, def, rt, addBoxMesh);

    // 训练假人（单机）：围绕出生点
    map.dummySpawns = (def.dummies || []).map(([dx, dz, yaw]) => {
      const p = this._findClear(map, spawn.x + dx, spawn.z + dz, 0.8, inz, land) || { x: spawn.x + dx, z: spawn.z + dz };
      return [p.x, p.z, yaw];
    });

    // 战区补给箱 → lootSpots（ItemSystem.init 时自动生成可搜刮容器）
    rt.crates = 0;
    for (const c of (def.crates || [])) {
      if ((map.lootSpots || []).some(s => s.id === c.id)) continue;
      const p = this._findClear(map, c.x, c.z, 0.9, inz, land, 4) || { x: c.x, z: c.z };
      map.lootSpots.push({ id: c.id, kind: c.kind, name: c.name, x: p.x, y: 0.15, z: p.z, yaw: c.yaw || 0, region: def.id, zone: true });
      rt.crates++;
      // 补给箱旁的小型发光标识（彩色灯条，便于在雨雾中辨认）
      const col = c.kind === 'medcab' ? 0x5dff8a : c.kind === 'toolbox' ? 0xffb648 : 0x3ee6ff;
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.1), new THREE.MeshBasicMaterial({ color: col }));
      bm.position.set(p.x, 0.68, p.z); bm.rotation.y = (c.yaw || 0) + Math.PI / 2; group.add(bm);
    }

    // 战区掩体（混凝土隔离墩，带碰撞）
    rt.cover = 0;
    for (const [cx, cz, ry] of (def.cover || [])) {
      const p = this._findClear(map, cx, cz, 1.9, inz, land, 3);
      if (!p) continue;
      const yaw = ry || 0;
      addBoxMesh(2.2, 0.86, 0.5, mats.concrete, p.x, 0.43, p.z, yaw);
      addBoxMesh(2.22, 0.16, 0.52, mats.stripe, p.x, 0.95, p.z, yaw);
      const hw = Math.abs(Math.cos(yaw)) * 1.1 + Math.abs(Math.sin(yaw)) * 0.25, hd = Math.abs(Math.sin(yaw)) * 1.1 + Math.abs(Math.cos(yaw)) * 0.25;
      map.addBox(p.x - hw, 0, p.z - hd, p.x + hw, 0.9, p.z + hd, 'concrete');
      rt.cover++;
    }

    // 战区载具（载具点：交给 VehicleManager.init 生成）
    rt.vehicles = 0;
    for (const v of (def.vehicles || [])) {
      if ((map.vehicleSpawns || []).some(s => s.id === v.id)) continue;
      const p = this._findClear(map, v.x, v.z, 3.0, inz, land, 5);
      if (!p) continue;
      map.vehicleSpawns.push({ id: v.id, kind: v.kind, x: p.x, z: p.z, yaw: v.yaw || 0 });
      rt.vehicles++;
    }

    // 战区内的可搭建空地（V 搭掩体）：选指挥部附近一块 16×12m 的净空
    const lotC = this._findClear(map, base.x + 10, base.z + 9, 9.5, inz, land, 12);
    if (lotC) {
      map.lots.push({ x0: lotC.x - 9, x1: lotC.x + 9, z0: lotC.z - 7, z1: lotC.z + 7, name: def.name + ' · 战区工地', region: def.id, zone: true });
    }
    return rt;
  },

  _buildBase(map, group, mats, base, def, rt, addBoxMesh) {
    const x = base.x, z = base.z, yaw = rt.spawn.yaw || 0;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    // 局部坐标：+x 为面向方向时的右手侧，+z 为朝向出生点（来路）方向
    const at = (lx, lz) => ({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs });
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    // ① 指挥帐篷（局部 (0,-1.2)：帆布墙 3.8×2.0×3.2 + 双坡顶（四分之一旋转拼合）+ 深色门帘 + 顶灯）
    {
      const p = at(0, -1.2);
      addBoxMesh(3.8, 2.0, 3.2, mats.tent, p.x, 1.0, p.z, yaw);
      const roofGeo = new THREE.BoxGeometry(2.34, 0.1, 3.5);
      for (const side of [1, -1]) {
        const slab = new THREE.Mesh(roofGeo, mats.tentDark);
        const lp = at(side * 0.955, -1.2);
        slab.position.set(lp.x, 2.67, lp.z);
        slab.quaternion.copy(qYaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * 0.62));
        slab.castShadow = true; slab.receiveShadow = true; group.add(slab);
      }
      const ridge = addBoxMesh(0.16, 0.14, 3.56, mats.tentDark, p.x, 3.36, p.z, yaw); ridge.name = 'tentRidge';
      const hw = Math.abs(cs) * 1.9 + Math.abs(sn) * 1.6, hd = Math.abs(sn) * 1.9 + Math.abs(cs) * 1.6;
      map.addBox(p.x - hw, 0, p.z - hd, p.x + hw, 2.3, p.z + hd, 'concrete');
      rt.built.tent++;
      const door = at(0, 0.42);
      addBoxMesh(0.9, 1.5, 0.06, mats.dark, door.x, 0.78, door.z, yaw);
      const dl = at(0, 0.5);
      addBoxMesh(0.5, 0.08, 0.14, mats.lamp, dl.x, 2.02, dl.z, yaw);
    }
    // ② 前线沙袋（帐篷两翼各 2 只，带碰撞）
    for (const [lx, lz, ry] of [[-3.05, 0.9, 0.08], [-3.85, 1.35, 0.2], [3.05, 0.9, -0.08], [3.85, 1.35, -0.2]]) {
      const p = at(lx, lz);
      addBoxMesh(0.95, 0.44, 0.46, mats.sand, p.x, 0.22, p.z, yaw + ry);
      map.addBox(p.x - 0.42, 0, p.z - 0.36, p.x + 0.42, 0.46, p.z + 0.36, 'sand');
      rt.built.sandbags++;
    }
    // ③ 战区旗杆（8m 钢管 + 双面军旗 + 发光旗顶，在帐篷右前）
    {
      const p = at(3.0, -1.4);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 8, 8), mats.steel); pole.position.set(p.x, 4, p.z); group.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05), mats.flag); flag.position.set(p.x + 0.9 * cs, 7.2, p.z - 0.9 * sn); flag.rotation.y = yaw; group.add(flag);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mats.band); cap.position.set(p.x, 8.05, p.z); group.add(cap);
      map.addBox(p.x - 0.12, 0, p.z - 0.12, p.x + 0.12, 6.5, p.z + 0.12, 'metal');
      rt.built.flag++;
    }
    // ④ 照明灯柱 ×2（4.2m 杆 + 发光灯头，在帐篷左右两侧）
    for (const [lx, lz] of [[-2.75, -1.2], [3.9, 0.1]]) {
      const p = at(lx, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6), mats.post); pole.position.set(p.x, 2.1, p.z); group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.32), mats.lamp); head.position.set(p.x, 4.24, p.z); head.rotation.y = yaw; group.add(head);
      map.addBox(p.x - 0.08, 0, p.z - 0.08, p.x + 0.08, 4.0, p.z + 0.08, 'metal');
      rt.built.lights++;
    }
    // ⑤ 战区告示牌（在帐篷前方 2.6m，正对出生来路方向）+ 两根立柱 + 规则小牌
    {
      const p = at(0, 2.6);
      if (map._signPlane) {
        const s1 = map._signPlane(def.name, def.theme.accent, 6.4, 1.25, 'WARZONE · ' + def.sub);
        s1.position.set(p.x, 3.15, p.z); s1.rotation.y = yaw; group.add(s1);
        const s2 = map._signPlane('战区禁区 · 越界自动拉回', '#ffd27a', 4.6, 0.86, 'ZONE RADIUS ' + def.zone.r + 'm · 战区补给 / 掩体 / 工地按 F · V 使用');
        const p2 = at(0, 2.58);
        s2.position.set(p2.x, 2.0, p2.z); s2.rotation.y = yaw; group.add(s2);
      }
      for (const sx of [-2.7, 2.7]) {
        const p2 = at(sx, 2.64);
        addBoxMesh(0.12, 3.7, 0.12, mats.post, p2.x, 1.85, p2.z, yaw);
      }
      rt.built.signs += 2;
    }
  },

  _buildRing(map, group, mats, def, rt, addBoxMesh) {
    const z = def.zone, accent = new THREE.Color(def.theme.accent || '#ffb648');
    const N = 28;
    const postGeo = new THREE.CylinderGeometry(0.075, 0.1, 1.5, 6);
    const bandGeo = new THREE.BoxGeometry(0.2, 0.14, 0.2);
    const pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = z.cx + Math.cos(a) * (z.r - 1.6), zz = z.cz + Math.sin(a) * (z.r - 1.6);
      if (Math.min(map.islandSDF(x, zz), extraSDF(x, zz)) > -3) continue;   // 落在海上 / 岛外的桩不放
      if (this._blocked(map, x, zz, 0.35)) continue;
      pts.push([x, zz, a]);
    }
    if (pts.length) {
      const inst = new THREE.InstancedMesh(postGeo, mats.post, pts.length);
      const instB = new THREE.InstancedMesh(bandGeo, new THREE.MeshBasicMaterial({ color: accent }), pts.length);
      const dm = new THREE.Object3D();
      pts.forEach(([x, zz], i) => {
        dm.position.set(x, 0.75, zz); dm.rotation.set(0, 0, 0); dm.updateMatrix(); inst.setMatrixAt(i, dm.matrix);
        dm.position.set(x, 1.55, zz); dm.updateMatrix(); instB.setMatrixAt(i, dm.matrix);
      });
      inst.instanceMatrix.needsUpdate = true; instB.instanceMatrix.needsUpdate = true;
      inst.castShadow = false; inst.name = 'zonePosts';
      group.add(inst); group.add(instB);
      rt.built.posts = pts.length; rt.posts = pts.length;
    }
    // 四面边界警示牌（东 / 南 / 西 / 北，落在陆地上才立）
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const x = z.cx + Math.cos(a) * (z.r - 2.4), zz = z.cz + Math.sin(a) * (z.r - 2.4);
      if (Math.min(map.islandSDF(x, zz), extraSDF(x, zz)) > -4) continue;
      if (this._blocked(map, x, zz, 0.9)) continue;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 6), mats.post); pole.position.set(x, 1.3, zz); group.add(pole);
      if (map._signPlane) {
        const sg = map._signPlane('⛔ 战区边界', '#ff6b4a', 3.2, 0.78, 'ZONE BOUNDARY · 前方禁止通行');
        sg.position.set(x, 2.75, zz); sg.rotation.y = a + Math.PI / 2; group.add(sg);
      }
      map.addBox(x - 0.09, 0, zz - 0.09, x + 0.09, 2.5, zz + 0.09, 'metal');
      rt.built.signs++;
    }
  },

  /** 是否被已有碰撞盒挡住（AABB 与半径 r 的圆相交即算挡住） */
  _blocked(map, x, z, r) {
    const cs = map.colliders; if (!cs) return false;
    for (let i = 0; i < cs.length; i++) {
      const b = cs[i];
      if (b.maxY !== undefined && b.maxY < 0.25) continue;       // 低于脚踝的地毯 / 标线不算
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) {
        // 圆 vs AABB 精确判定
        const nx = Math.max(b.minX, Math.min(x, b.maxX)), nz = Math.max(b.minZ, Math.min(z, b.maxZ));
        if ((x - nx) * (x - nx) + (z - nz) * (z - nz) < r * r) return true;
      }
    }
    return false;
  },

  /** 在 (x,z) 附近按环形搜索找一块净空（半径 r），最多外扩 maxRing 米 */
  _findClear(map, x, z, r, inz, land, maxRing = 40) {
    const ok = (px, pz) => (!inz || inz(px, pz)) && (!land || land(px, pz)) && !this._blocked(map, px, pz, r);
    if (ok(x, z)) return { x, z };
    for (let ring = 2; ring <= maxRing; ring += 2) {
      const n = Math.max(6, Math.round(ring * 1.6));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + (ring % 4) * 0.4;
        const px = x + Math.cos(a) * ring, pz = z + Math.sin(a) * ring;
        if (ok(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  },

  /* ───────────── 主菜单：地图选择条 + 「地图管理器」面板 ───────────── */
  mountMenu() {
    if (this._mounted) return; this._mounted = true;
    const host = document.getElementById('map-btns');
    if (host) {
      host.innerHTML = '';
      for (const m of MAPS) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.map = m.id;
        b.innerHTML = `${m.icon} ${m.name.split(' · ')[0]}${m.kind === 'zone' ? ' <em style="font-style:normal;opacity:.75">·战区</em>' : ''}`;
        b.title = m.name + ' —— ' + m.desc;
        b.addEventListener('click', () => {
          const live = (typeof window !== 'undefined' && window.__CS3D && window.__CS3D.mapDef) ? window.__CS3D.mapDef.id : this.currentId;
          if (m.id === this.currentId && m.id === live) return;
          this.select(m.id); syncUrl(m.id); this.renderPicker();
          // v4.70：主菜单选图 → 直接重建世界（世界模型按所选地图生成；在局内时只记录，不打断对局）
          if (typeof window !== 'undefined' && window.__CS3D && !window.__CS3D.active) this._reloadForMap(m.id, `🗺 正在载入地图「${m.name}」并重建世界…`);
        });
        host.appendChild(b);
      }
    }
    const btn = document.getElementById('btn-open-maps');
    if (btn) btn.addEventListener('click', (e) => { e.preventDefault(); this.openPanel(); });
    // v4.70：跨刷新的提示信息先暂存到 window，由 main.js 在菜单显示完毕后再写进 #menu-error（避免被启动流程清空）
    try { const mm = sessionStorage.getItem('cs3d_menu_msg'); if (mm) { sessionStorage.removeItem('cs3d_menu_msg'); window.__cs3dMenuMsg = mm; const me = document.getElementById('menu-error'); if (me) { me.textContent = mm; } } } catch (e) {}
    this._ensurePanel();
    this.renderPicker();
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this._panelEl && !this._panelEl.classList.contains('hidden')) { e.stopPropagation(); this.closePanel(); } }, true);
  },

  _ensurePanel() {
    if (this._panelEl) return;
    const el = document.createElement('div'); el.id = 'map-mgr'; el.className = 'hidden';
    el.innerHTML = `
      <div class="mm-box" role="dialog" aria-label="地图管理器">
        <div class="mm-head">
          <div class="mm-title">🗺 地图管理器 <span class="mm-ver">v${MAP_VERSION}</span></div>
          <div class="mm-sub">选择世界地图 · 战区地图拥有独立边界 / 出生点 / 环境天气 / 战区指挥部与补给</div>
          <button type="button" class="mm-x" id="mm-close" title="关闭">✕</button>
        </div>
        <div class="mm-cards" id="mm-cards"></div>
        <div class="mm-foot">
          <div id="mm-note" class="mm-note"></div>
          <div class="mm-acts">
            <button type="button" class="btn tiny ghost" id="mm-reset">↺ 恢复默认（霓虹城 · 全域）</button>
            <button type="button" class="btn tiny primary" id="mm-apply">✔ 应用并关闭</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    this._panelEl = el; this._cardsEl = el.querySelector('#mm-cards'); this._noteEl = el.querySelector('#mm-note');
    el.querySelector('#mm-close').addEventListener('click', () => this.closePanel());
    el.addEventListener('click', (e) => { if (e.target === el) this.closePanel(); });
    el.querySelector('#mm-apply').addEventListener('click', () => this.closePanel());
    el.querySelector('#mm-reset').addEventListener('click', () => {
      this.select('neon'); syncUrl('neon'); this.renderPicker();
      if (typeof window !== 'undefined' && window.__CS3D && !window.__CS3D.active) this._reloadForMap('neon', '🗺 已切回默认地图「霓虹城 · 全域」并重建世界…');
    });
    this._cardsEl.addEventListener('click', (e) => {
      const card = e.target.closest('.mm-card'); if (!card) return;
      const id = card.dataset.map; if (!id) return;
      const live = (typeof window !== 'undefined' && window.__CS3D && window.__CS3D.mapDef) ? window.__CS3D.mapDef.id : this.currentId;
      if (id === this.currentId && id === live) return;
      this.select(id); syncUrl(id); this.renderPicker();
      // v4.70：点卡片选图 → 关闭面板并重建世界（所选地图 = 实际可玩世界）
      if (typeof window !== 'undefined' && window.__CS3D && !window.__CS3D.active) { this.closePanel(); this._reloadForMap(id, `🗺 正在载入地图「${mapName(id)}」并重建世界…`); }
    });
  },

  /** v4.70：切换地图后重建世界（记住当前在联机大厅子页则刷新后回到大厅） */
  _reloadForMap(id, msg) {
    try {
      if (msg) sessionStorage.setItem('cs3d_menu_msg', msg);
      const lv = document.getElementById('lan-view');
      if (lv && !lv.classList.contains('hidden')) sessionStorage.setItem('cs3d_menu_view', 'lan');
    } catch (e) {}
    try { location.reload(); } catch (e) {}
  },

  openPanel() {
    this._ensurePanel();
    // 若当前页面的世界已按另一张地图构建（在游戏里 / URL 深链），提示需要重载
    this.renderPicker();
    this._panelEl.classList.remove('hidden');
  },
  closePanel() { if (this._panelEl) this._panelEl.classList.add('hidden'); },

  /** 刷新：主菜单选择条高亮 + 描述 + 管理器卡片 */
  renderPicker() {
    const def = this.currentDef;
    document.querySelectorAll('#map-btns button').forEach(b => b.classList.toggle('on', b.dataset.map === def.id));
    const d = document.getElementById('map-desc');
    if (d) d.innerHTML = `<b style="color:${def.theme.accent}">${def.icon} ${def.name}</b> · ${def.desc} <em style="opacity:.8">（${def.meta.size} · ${def.meta.time} · ${def.meta.weather}）</em>`;
    const btn = document.getElementById('btn-open-maps');
    if (btn) { btn.innerHTML = '🗺 地图管理器'; btn.title = `打开地图管理器 · 当前：${def.name}`; }
    if (!this._cardsEl) return;
    this._cardsEl.innerHTML = '';
    for (const m of MAPS) this._cardsEl.appendChild(this._card(m));
    if (this._noteEl) {
      const live = (typeof window !== 'undefined' && window.__CS3D && window.__CS3D.mapDef) ? window.__CS3D.mapDef.id : null;
      this._noteEl.textContent = live && live !== this.currentId
        ? `已选择「${def.name}」——当前游戏世界仍是「${mapName(live)}」（在局内不会打断对局，回到主菜单切换地图会自动重建世界）。`
        : `当前世界地图：${def.icon} ${def.name}（${def.kind === 'zone' ? '战区 · 半径 ' + def.zone.r + 'm · 地形：' + (def.meta.terrain || '—') : '完整世界'}）· 联机房间地图由房主决定：加入时自动匹配 / 房主可在等待期切图。`;
    }
  },

  _card(m) {
    const el = document.createElement('div'); el.className = 'mm-card' + (m.id === this.currentId ? ' on' : '');
    el.dataset.map = m.id; el.style.setProperty('--mc', m.theme.accent);
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 172; cv.className = 'mm-cv';
    this._drawPreview(cv, m);
    el.appendChild(cv);
    const tag = document.createElement('div'); tag.className = 'mm-tag ' + (m.kind === 'zone' ? 'zone' : 'world');
    tag.textContent = (m.id === this.currentId ? '✔ 已选 · ' : '') + m.icon + ' ' + m.tag; el.appendChild(tag);
    const nm = document.createElement('div'); nm.className = 'mm-name'; nm.textContent = m.name; el.appendChild(nm);
    const sb = document.createElement('div'); sb.className = 'mm-sub2'; sb.textContent = m.sub + ' · ' + m.meta.size; el.appendChild(sb);
    const ds = document.createElement('div'); ds.className = 'mm-desc'; ds.textContent = m.desc; el.appendChild(ds);
    const ft = document.createElement('div'); ft.className = 'mm-feat';
    ft.innerHTML = m.features.map(f => `<span>· ${f}</span>`).join(''); el.appendChild(ft);
    const mt = document.createElement('div'); mt.className = 'mm-meta';
    mt.textContent = `🕒 ${m.meta.time} · 🌧 ${m.meta.weather}` + (m.meta.terrain ? ` · ⛰ ${m.meta.terrain}` : '') + (m.zone ? ` · 🎯 战区半径 ${m.zone.r}m · 📦 补给 ${m.crates.length} · 🚗 载具 ${m.vehicles.length}` : ' · 全模式开放');
    el.appendChild(mt);
    return el;
  },

  _drawPreview(cv, m) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, m.theme.bg[0]); g.addColorStop(1, m.theme.bg[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 网格
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1;
    for (let x = 0; x <= W; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    if (m.kind === 'world') {
      // 岛屿轮廓 + 主城街区 + 桥 + 雾隐岛
      c.fillStyle = 'rgba(62,230,255,0.08)'; c.strokeStyle = m.theme.accent; c.lineWidth = 1.4;
      c.beginPath(); c.ellipse(W * 0.42, H * 0.52, W * 0.33, H * 0.34, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = 'rgba(62,230,255,0.26)';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.fillRect(W * 0.30 + i * 7, H * 0.38 + j * 7, 5, 5);
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(W * 0.70, H * 0.55); c.lineTo(W * 0.86, H * 0.5); c.stroke();
      c.fillStyle = m.theme.accent; c.beginPath(); c.ellipse(W * 0.89, H * 0.48, 14, 10, 0, 0, Math.PI * 2); c.fill();
      c.font = 'bold 11px system-ui,sans-serif'; c.fillStyle = '#bff3ff'; c.fillText('霓虹城', W * 0.33, H * 0.24); c.fillText('雾隐岛', W * 0.82, H * 0.34);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillText('航天基地', W * 0.12, H * 0.16); c.fillText('港区', W * 0.36, H * 0.88); c.fillText('山脊新城', W * 0.05, H * 0.62);
      return;
    }
    const z = m.zone, S = (Math.min(W, H) * 0.44) / z.r, ox = W / 2, oz = H / 2;
    const X = (x) => ox + (x - z.cx) * S, Z = (zz) => oz + (zz - z.cz) * S;
    c.save(); c.beginPath(); c.arc(ox, oz, z.r * S, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, W, H);
    for (const l of m.landmarks) {
      c.fillStyle = l.n.indexOf('堆场') >= 0 ? 'rgba(255,182,72,0.5)' : 'rgba(160,220,255,0.42)';
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1;
      const w = Math.max(4, l.w * S), d = Math.max(4, l.d * S);
      c.fillRect(X(l.x) - w / 2, Z(l.z) - d / 2, w, d);
      c.strokeRect(X(l.x) - w / 2, Z(l.z) - d / 2, w, d);
    }
    // 补给点
    c.fillStyle = '#ffd84d';
    for (const cr of m.crates) { c.beginPath(); c.arc(X(cr.x), Z(cr.z), 2.4, 0, Math.PI * 2); c.fill(); }
    c.restore();
    c.strokeStyle = m.theme.accent; c.lineWidth = 2; c.setLineDash([6, 4]);
    c.beginPath(); c.arc(ox, oz, z.r * S, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    // 出生点 / 指挥部
    if (m.base) { c.fillStyle = '#ffffff'; c.fillRect(X(m.base.x) - 3, Z(m.base.z) - 3, 6, 6); }
    c.font = 'bold 11px system-ui,sans-serif'; c.fillStyle = '#fff';
    c.shadowColor = '#000'; c.shadowBlur = 4;
    c.fillText(m.icon + ' ' + m.zone.label, 8, 16);
    c.fillText('▫ 战区边界 ' + z.r + 'm', 8, H - 10);
    c.shadowBlur = 0;
  },
};

/* ══════════════════════════════ 运行时：出生点 / HUD / 天气 / 越界提示 ══════════════════════════════ */
class MapRuntime {
  constructor(G, def) {
    this.G = G; this.def = def; this.zone = def.zone || null;
    const d = G.maprtData || {};
    this.spawn = d.spawn || null; this.spawns = d.spawns || null; this.base = d.base || null;
    this.crates = d.crates || 0; this.cover = d.cover || 0; this.vehicles = d.vehicles || 0; this.posts = d.posts || 0; this.built = d.built || null;
    this.weather = null; this.stars = null; this._warnT = 0; this._lastWarn = 0; this._wasOutside = false;
  }

  inZone(x, z) {
    const zn = this.zone; if (!zn) return true;
    return Math.hypot(x - zn.cx, z - zn.cz) < zn.r - 1.0;
  }

  /* 出生点重定向：任何越出战区的出生坐标（单机 T 家 / 联机服务器 T·CT 家 / 死亡重生）→ 战区对应队伍出生点 */
  wrapPlayer() {
    const G = this.G, self = this, zn = this.zone;
    if (!zn || !G.player) return;
    const orig = G.player.spawnAt.bind(G.player);
    G.player.spawnAt = (x, y, z, yaw, reset, respawn) => {
      if (!self.inZone(x, z)) {
        const team = (G.player.team === 'CT') ? 'CT' : 'T';
        const sp = (self.spawns && self.spawns[team]) || self.spawn;
        if (sp) { x = sp.x; z = sp.z; yaw = (team === 'CT' ? (sp.yaw || 0) : (self.spawn ? self.spawn.yaw : 0)); }
      }
      return orig(x, y, z, yaw, reset, respawn);
    };
  }

  wrapHud() {
    const G = this.G, self = this, hud = G.hud, zn = this.zone, def = this.def;
    if (!hud) return;
    // ① 雷达：在岛屿海岸线之上再画一圈「战区边界」
    if (hud._drawRadar) {
      const origR = hud._drawRadar.bind(hud);
      hud._drawRadar = (time) => {
        origR(time);
        if (!zn) return;
        try {
          const ctx = hud.radarCtx, W = hud.cw, H = hud.ch; if (!ctx || !W) return;
          const p0 = (hud.player && hud.player.pos) || { x: 0, z: 0 };
          const R = (hud.player && hud.player.inVehicle) ? 110 : 72, sc = (W / 2 - 6) / R;
          const sx = W / 2 + (zn.cx - p0.x) * sc, sz = H / 2 + (zn.cz - p0.z) * sc, sr = zn.r * sc;
          ctx.save(); ctx.beginPath(); ctx.rect(5, 5, W - 10, H - 10); ctx.clip();
          ctx.strokeStyle = 'rgba(255,190,70,0.92)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(sx, sz, sr, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,190,70,0.9)'; ctx.font = 'bold 9px system-ui,sans-serif';
          ctx.fillText('战区', sx - 10, sz - sr - 3);
          ctx.restore();
        } catch (e) {}
      };
    }
    // ② 位置条：战区地图显示地图名 + 距边界剩余距离
    if (hud._locText) {
      const origL = hud._locText.bind(hud);
      hud._locText = (pos) => {
        if (zn) {
          const d = Math.hypot(pos.x - zn.cx, pos.z - zn.cz), rem = Math.max(0, zn.r - d);
          return `${def.icon} ${def.name} · 距边界 ${rem.toFixed(0)}m`;
        }
        return origL(pos);
      };
      hud._locT = '';
    }
  }

  /* 天气粒子（雨丝 / 浮尘）+ 星空 */
  makeWeather() {
    const G = this.G, def = this.def, w = def.theme && def.theme.weather;
    const scene = G.engine.scene;
    const q = G.quality || (G.engine && G.engine.qualityKey) || 'high';
    if (def.theme.stars) {
      const N = q === 'cpu' ? 260 : 720;
      const pos = new Float32Array(N * 3);
      let s = 12345;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2, el = 0.25 + rnd() * 1.15, r = 3600;
        pos[i * 3] = Math.cos(a) * Math.cos(el) * r; pos[i * 3 + 1] = Math.sin(el) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
      this.stars = new THREE.Points(geo, mat); this.stars.frustumCulled = false; this.stars.name = 'mapStars';
      scene.add(this.stars);
    }
    if (!w) return;
    const N = q === 'cpu' ? Math.max(60, Math.floor(w.count * 0.18)) : w.count;
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 2);
    const A = 18, B = 13, C = 18, H = 14;
    let s = 4242; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rnd() - 0.5) * 2 * A; pos[i * 3 + 1] = rnd() * H; pos[i * 3 + 2] = (rnd() - 0.5) * 2 * C;
      vel[i * 2] = (w.wind || 0) * (0.6 + rnd() * 0.8); vel[i * 2 + 1] = (w.vy || -18) * (0.8 + rnd() * 0.45);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: w.color, size: w.size, sizeAttenuation: true, transparent: true, opacity: w.opacity, depthWrite: false });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.name = 'mapWeather_' + w.type;
    scene.add(pts);
    this.weather = { pts, pos, vel, N, A, B, C, H, type: w.type, geo };
  }

  update(dt, t) {
    const G = this.G, zn = this.zone;
    if (zn) {
      // 越界 / 贴近边界提示（constrainIsland 已物理推回，这里只做 HUD 提醒）
      const p = G.player && G.player.pos;
      if (p && G.active) {
        const d = Math.hypot(p.x - zn.cx, p.z - zn.cz), rem = zn.r - d;
        if (rem < 14 && t - this._lastWarn > 6) {
          this._lastWarn = t;
          if (G.hud && G.hud.notify) G.hud.notify(`⛔ 已接近战区边界（剩余 ${Math.max(0, rem).toFixed(0)}m）——越界会被自动拉回`, 'warn');
          if (G.sfx) G.sfx.play('deny', { vol: 0.35 });
        }
      }
    }
    if (G.map && G.map.terrainRt) TerrainPro.update(G.map, dt, t);   // v4.70：地形水面微光
    // 天气粒子：本地坐标围绕镜头循环（雨丝下落 / 浮尘漂移 + 摇摆）
    const w = this.weather; if (!w) return;
    const cam = G.engine.camera.position;
    w.pts.position.set(cam.x, cam.y - w.H * 0.55, cam.z);
    const arr = w.pos; const sub = Math.min(dt, 0.1);
    for (let i = 0; i < w.N; i++) {
      const ix = i * 3;
      arr[ix] += w.vel[i * 2] * sub;
      arr[ix + 1] += w.vel[i * 2 + 1] * sub;
      arr[ix + 2] += (w.type === 'rain' ? 0 : Math.sin((t + i) * 0.7) * 0.25 * sub);
      if (arr[ix + 1] < 0) arr[ix + 1] += w.H; else if (arr[ix + 1] > w.H) arr[ix + 1] -= w.H;
      if (arr[ix] > w.A) arr[ix] -= 2 * w.A; else if (arr[ix] < -w.A) arr[ix] += 2 * w.A;
      if (arr[ix + 2] > w.C) arr[ix + 2] -= 2 * w.C; else if (arr[ix + 2] < -w.C) arr[ix + 2] += 2 * w.C;
    }
    w.geo.attributes.position.needsUpdate = true;
  }
}

export default MapManager;
