// ═══════════════════════════════════════════════════════════
// v2.8：功能性建筑群（32 栋 · 全部可进入 · 每栋带 NPC 店员 / 顾客、搜刮容器与一项真实可用的「办事」功能）
//   · 派出所（消通缉）· 社区诊所 ×3（回满生命）· 药房（+40 HP + 绷带）· 自助银行（领现金）· 幸运彩站（$50 买彩票）
//   · 便利店 / 超市（领三明治 + 咖啡）· 快递驿站 / 邮局（领绷带 + 能量饮料）· 五金建材（领木板 ×2）
//   · 餐馆 / 食堂（+30 HP）· 修车行 / 抢修站（扶正检修附近载具）· 加油站（扶正载具 + 能量饮料）
//   · 网咖（+20 HP + 能量饮料）· 书店（领技术文档）
//   · 每栋：粗粝风化 EB 建筑 + 柜台 / 货架 / 桌椅 / 病床 / 保险柜等陈设 + 2 个搜刮容器 + 2~4 名 NPC（含 1 名店员 + 顾客 / 行人）
//   · 全部 32 栋建筑坐标经过 /tmp/v28_occ.json 全图碰撞体/道路/海岸线网格校验（不压任何既有物体）
// 由 districts.js 在 buildExpansion + buildElevated 之后、区域归属之前调用：buildServices(m, H)
// 运行时交互：export class ServiceSystem（main.js：G.services = new ServiceSystem(G)；F 键办事）
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';

/* ───────────── 32 栋功能建筑清单： [id, 名称, 副标题, 霓虹色, 类型, x0, z0, x1, z1, 高, 门朝向] ───────────── */
const BUILDINGS = [
  // —— 内城环线旁（人流最密）——
  ['svc_police',   '城东派出所',     'POLICE STATION · 消除通缉', '#3b82f6', 'police',   70, -90, 94, -76, 9.0, 'west'],
  ['svc_bank',     '城市商业银行',   '24H SELF-SERVICE · 自助银行', '#f2c531', 'bank',   -94, -90, -70, -76, 9.0, 'east'],
  ['svc_clinic0',  '仁济社区诊所',   'COMMUNITY CLINIC · 免费急救', '#22c55e', 'clinic', -94, 74, -70, 88, 8.0, 'east'],
  ['svc_market0',  '惠民超市',       'HUI MIN MARKET · 便利补给', '#f97316', 'market',  70, 74, 94, 88, 8.0, 'west'],
  ['svc_courier0', '极速快递驿站',   'EXPRESS STATION · 领补给', '#a855f7', 'courier',  25, -95, 41, -85, 6.5, 'south'],
  ['svc_lottery',  '幸运彩站',       'LUCKY LOTTERY · $50 一注', '#ef4444', 'lottery', -39, -95, -23, -85, 6.5, 'south'],
  ['svc_hardware0','老兵五金店',     'HARDWARE · 领建筑材料', '#eab308', 'hardware',  25, 84, 41, 94, 6.5, 'north'],
  ['svc_pharmacy', '康宁药房',       'PHARMACY · +40HP + 绷带', '#14b8a6', 'pharmacy', -39, 84, -23, 94, 6.5, 'north'],
  ['svc_food0',    '阿婆面馆',       'NOODLES · 热面 +30HP', '#f43f5e', 'food',   -93, 36, -71, 49, 7.0, 'east'],
  ['svc_netcafe',  '星辰网咖',       'NET CAFE · 休息充电', '#38bdf8', 'netcafe',  70, -51, 94, -37, 8.0, 'west'],
  // —— 航天基地 / 军区 ——
  ['svc_book',     '航天科普书店',   'BOOKSTORE · 领技术文档', '#818cf8', 'book',   -51, -129, -29, -116, 7.0, 'south'],
  ['svc_post0',    '航天城邮局',     'POST OFFICE · 领补给', '#22c55e', 'courier',  21, -129, 45, -115, 7.5, 'south'],
  ['svc_market1',  '军区军供服务社', 'PX STORE · 便利补给', '#f59e0b', 'market',  225, -174, 249, -160, 8.0, 'west'],
  ['svc_food1',    '军属食堂',       'MESS HALL · 热饭 +30HP', '#f97316', 'food',  209, -152, 233, -138, 8.0, 'south'],
  ['svc_post1',    '联合基地邮局',   'BASE POST · 领补给', '#22c55e', 'courier',  243, -148, 267, -134, 7.0, 'west'],
  ['svc_garage1',  '电力抢修站',     'POWER REPAIR · 检修载具', '#eab308', 'garage',  243, 146, 267, 160, 8.0, 'west'],
  ['svc_market2',  '基地军人服务社', 'SERVICE STORE · 便利补给', '#f59e0b', 'market',  257, 130, 281, 144, 8.0, 'west'],
  // —— 荒原遗迹 NW ——
  ['svc_clinic1',  '矿区急救站',     'MINE FIRST AID · 免费急救', '#22c55e', 'clinic', -369, -292, -345, -278, 7.0, 'east'],
  ['svc_garage0',  '荒野修车铺',     'JUNK GARAGE · 检修载具', '#eab308', 'garage', -227, -170, -203, -156, 7.0, 'east'],
  ['svc_courier1', '废土补给站',     'WASTELAND DEPOT · 领补给', '#a855f7', 'courier', -183, -158, -159, -144, 6.5, 'east'],
  ['svc_hardware1','荒原五金铺',     'SCRAP HARDWARE · 领建材', '#eab308', 'hardware', -197, -178, -173, -164, 6.5, 'east'],
  // —— 南湾滨海 ——
  ['svc_food2',    '南湾海鲜大排档', 'SEAFOOD · 海鲜 +30HP', '#f43f5e', 'food', -281, 352, -257, 366, 7.0, 'east'],
  ['svc_hardware2','南湾渔具五金',   'FISHING & TOOLS · 领建材', '#eab308', 'hardware', -265, 328, -241, 342, 6.5, 'east'],
  ['svc_market3',  '滨海便利店',     'SUPERMARKET · 便利补给', '#f97316', 'market',  77, 372, 101, 386, 7.0, 'north'],
  ['svc_market4',  '南湾冲浪装备店', 'SURF SHOP · 便利补给', '#0ea5e9', 'market',  35, 364, 59, 378, 6.5, 'north'],
  ['svc_clinic2',  '南湾社区诊所',   'BAY CLINIC · 免费急救', '#22c55e', 'clinic', -161, 348, -137, 362, 7.0, 'east'],
  // —— 西郊农场 / 湿地 / 港区 / 奥体 ——
  ['svc_garage2',  '西郊农机维修站', 'FARM REPAIR · 检修载具', '#eab308', 'garage', -353, 286, -329, 300, 7.0, 'east'],
  ['svc_courier2', '湿地生态驿站',   'ECO STATION · 领补给', '#22c55e', 'courier', -359, 310, -335, 324, 6.5, 'east'],
  ['svc_food3',    '港务食堂',       'DOCK CANTEEN · 热饭 +30HP', '#f97316', 'food',  107, 220, 131, 234, 7.0, 'north'],
  ['svc_fuel0',    '城南加油站',     'GAS STATION · 修车 + 续航', '#ef4444', 'fuel',  151, 240, 175, 254, 8.0, 'north'],
  ['svc_courier3', '奥体新城市民驿站', 'CITY SERVICE · 领补给', '#a855f7', 'courier',  165, 206, 189, 220, 6.5, 'north'],
  ['svc_hardware3','山脊五金建材店', 'BUILDING SUPPLY · 领建材', '#eab308', 'hardware', -247, 146, -223, 160, 7.5, 'east'],
];

/* 类型 → 主题配置：门面色 / 室内地板色 / 店员称呼 / 搜刮容器 / 办事说明 / 办事冷却 / 台词 */
export const SVC_KIND = {
  police:   { facade: 0x4a6fa5, floor: 0x3d4654, clerk: '值班民警', loot: ['filecab', 'drawer'],   label: '派出所 · 消除通缉', cd: 20, tip: '已消除通缉 —— 警方撤回追捕' },
  clinic:   { facade: 0x9fb7ae, floor: 0x4b5c58, clerk: '值班医生', loot: ['medcab', 'drawer'],    label: '社区诊所 · 免费急救（回满生命）', cd: 20 },
  pharmacy: { facade: 0x6fb3a8, floor: 0x445a56, clerk: '驻店药师', loot: ['medcab', 'medcab'],    label: '药房 · 护理（+40 HP + 绷带）', cd: 25 },
  bank:     { facade: 0xb6a56a, floor: 0x4a463a, clerk: '银行柜员', loot: ['safe', 'drawer'],      label: '自助银行 · 领取现金 $150', cd: 45 },
  lottery:  { facade: 0xa85a5a, floor: 0x4a3b3b, clerk: '彩票店主', loot: ['drawer', 'trash'],     label: '幸运彩站 · 买一注彩票（$50）', cd: 2 },
  market:   { facade: 0xb58a5a, floor: 0x4f4a42, clerk: '便利店店员', loot: ['drawer', 'medcab'],  label: '便利店 · 免费补给（三明治 + 咖啡）', cd: 35 },
  courier:  { facade: 0x7a6ea8, floor: 0x45425a, clerk: '驿站站长', loot: ['filecab', 'toolbox'],  label: '驿站 · 领取补给（绷带 + 能量饮料）', cd: 40 },
  hardware: { facade: 0xa8935a, floor: 0x4a4638, clerk: '五金店主', loot: ['toolbox', 'matpile'],  label: '五金建材 · 领取木板 ×2', cd: 45 },
  food:     { facade: 0xb87a5a, floor: 0x4f4238, clerk: '餐馆老板', loot: ['drawer', 'trash'],     label: '餐馆 · 吃碗热面（+30 HP）', cd: 25 },
  garage:   { facade: 0x8a8a6a, floor: 0x45453c, clerk: '修车师傅', loot: ['toolbox', 'drawer'],   label: '修车行 · 扶正并检修附近载具', cd: 12 },
  fuel:     { facade: 0xa85a4a, floor: 0x4a403c, clerk: '加油员',   loot: ['toolbox', 'drawer'],   label: '加油站 · 扶正载具 + 能量饮料', cd: 25 },
  netcafe:  { facade: 0x5a7aa8, floor: 0x3d4552, clerk: '网管',     loot: ['drawer', 'filecab'],   label: '网咖 · 休息充电（+20 HP + 能量饮料）', cd: 25 },
  book:     { facade: 0x7a7aa8, floor: 0x44445a, clerk: '书店店员', loot: ['filecab', 'drawer'],   label: '书店 · 领取技术文档 ×1', cd: 50 },
};

export function buildServices(m, H) {
  const { pad, EB, L } = H;
  const rnd = () => m.rnd();
  const st = { buildings: 0, npc: 0, loot: 0, points: 0 };
  const l0 = m.lootSpots.length, n0 = m.npcSpots.length;

  const P = (type, x, z, o = {}) => ({ type, x, z, ...o });

  for (const def of BUILDINGS) {
    const [id, name, sub, accent, kind, x0, z0, x1, z1, h, door] = def;
    const K = SVC_KIND[kind];
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const ns = door === 'north' || door === 'south';           // 门开在 z 边 → 进深沿 z
    const sT = (door === 'south' || door === 'east') ? 1 : -1;  // 沿进深轴「朝门」方向
    const doorAt = door === 'south' ? z1 : door === 'north' ? z0 : door === 'east' ? x1 : x0;   // 门所在墙面坐标
    const opp = door === 'south' ? z0 : door === 'north' ? z1 : door === 'east' ? x0 : x1;      // 对侧（里墙）坐标
    const cDep = ns ? cz : cx;                                  // 进深中心
    const latHalf = (ns ? w : d) / 2;                           // 横向半宽
    const dHalf = (ns ? d : w) / 2;                             // 进深半宽
    // 局部坐标（横向 a，进深轴绝对坐标 b）→ 世界坐标
    const M = (a, b) => ns ? [cx + a, b] : [b, cz + a];
    const rot = ns ? 0 : Math.PI / 2;
    const props = [];
    const addP = (type, a, b, o = {}) => { const [px, pz] = M(a, b); props.push(P(type, px, pz, { rot, ...o })); };

    /* —— 室外水泥场坪（让建筑有"地基"，不悬空） —— */
    pad(x0 - 2.4, z0 - 2.4, x1 + 2.4, z1 + 2.4, 0x8f8b82);

    /* —— 柜台（靠里墙 1.3m，正对门口；门口 → 通道 → 柜台前办事点）—— */
    const cw = Math.min(4.6, Math.max(2.2, latHalf * 2 - 6.4));
    const cDepth = opp + sT * 1.3;
    addP('counter', 0, cDepth, { w: cw, d: 1.0, h: 1.05, color: 0x6a4a2e, top: 0xd9dde4 });

    /* —— 两侧靠墙货架 ×4 —— */
    for (const sa of [-1, 1]) for (const off of [-2.5, 2.5]) {
      if (dHalf - Math.abs(off) - 1.6 < 0.3) continue;
      addP('shelf', sa * (latHalf - 0.82), cDep + off, { w: 1.0, d: 3.0, h: 2.05 });
    }

    /* —— 按类型的特色陈设（只放在前半区，远离门口通道与后区柜台） —— */
    const fDep = cDep + sT * Math.min(dHalf - 2.3, 3.4);
    if (kind === 'clinic') {
      for (const sa of [-1, 1]) addP('bed', sa * Math.min(latHalf - 2.6, 3.6), fDep, {});
    } else if (kind === 'police' || kind === 'netcafe') {
      for (const sa of [-1, 1]) addP('desk', sa * Math.min(latHalf - 2.6, 3.4), fDep, { w: 1.9, d: 0.9 });
    } else if (kind === 'bank') {
      // 里墙边金库门（仅进深沿 z 的楼；另一朝向则放在侧墙边）
      if (ns) addP('vault', Math.min(latHalf - 2.4, 4.2) * (rnd() > 0.5 ? 1 : -1), opp + sT * 0.72, { w: 2.4, h: Math.min(2.6, h - 3.4), rot: 0 });
      for (const sa of [-1, 1]) addP('plant', sa * (latHalf - 1.3), cDep + sT * (dHalf - 1.05));
    } else if (kind === 'food') {
      for (const sa of [-1, 1]) addP('desk', sa * Math.min(latHalf - 2.8, 3.4), fDep, { w: 1.7, d: 1.1, rot: ns ? 0 : Math.PI / 2 });
    } else if (kind === 'garage' || kind === 'fuel' || kind === 'hardware') {
      for (const sa of [-1, 1]) addP('box', sa * Math.min(latHalf - 2.2, 3.6), cDep + sT * (dHalf - 1.7), { w: 0.95, h: 0.85, d: 0.95, color: 0x7a5c34 });
    } else if (kind === 'market' || kind === 'courier') {
      for (const sa of [-1, 1]) addP('box', sa * Math.min(latHalf - 2.2, 3.8), cDep + sT * (dHalf - 1.6), { w: 0.8, h: 0.7, d: 0.8, color: 0x8a6a44 });
    }
    // 门内两侧盆栽（距离门口 1.85m，不挡 2m 门洞）
    for (const sa of [-1, 1]) addP('plant', sa * 1.85, doorAt - sT * 0.95);

    /* —— 建筑本体 —— */
    EB({
      x0, z0, x1, z1, h, name, sub, accent, facade: K.facade, doorSide: door, floorColor: K.floor,
      props, roof: { props: [P('ac', x0 + 2.6, z0 + 2.5, { w: 1.6, d: 1.2 }), P('tank', x1 - 2.4, z1 - 2.5)], antenna: [cx + 2.2, cz] },
    });
    st.buildings++;

    /* —— NPC：店员（柜台后） + 2 名顾客 / 办事群众（前半区两侧）—— */
    const [ckx, ckz] = M(0, opp + sT * 0.72);
    const clerkYaw = ns ? (sT > 0 ? 0 : Math.PI) : (sT > 0 ? Math.PI / 2 : -Math.PI / 2);
    m.npcSpots.push({ x: ckx, z: ckz, yaw: clerkYaw, kind: 'stand', y: 0.15, roleName: K.clerk });
    const GUESTS = {
      police: ['报案市民', '协勤队员'], clinic: ['候诊病人', '病人家属'], pharmacy: ['买药的居民', '老人'], bank: ['取钱的市民', '理财客户'],
      lottery: ['彩民', '老彩民'], market: ['购物的居民', '学生'], courier: ['取件的居民', '快递小哥'], hardware: ['装修工人', '包工头'],
      food: ['食客', '吃饱的工人'], garage: ['等修车的司机', '货车司机'], fuel: ['加油的司机', '过路司机'], netcafe: ['打游戏的青年', '上网的学生'],
      book: ['看书的工程师', '航天爱好者'],
    }[kind] || ['顾客', '路人'];
    const g1 = M(-(latHalf - 2.2), fDep + sT * 0.6), g2 = M(latHalf - 2.2, fDep - sT * 0.8);
    m.npcSpots.push({ x: g1[0], z: g1[1], yaw: ns ? (sT > 0 ? Math.PI : 0) : (sT > 0 ? -Math.PI / 2 : Math.PI / 2), kind: 'stand', y: 0.15, roleName: GUESTS[0] });
    m.npcSpots.push({ x: g2[0], z: g2[1], yaw: ns ? (sT > 0 ? Math.PI : 0) : (sT > 0 ? -Math.PI / 2 : Math.PI / 2), kind: 'stand', y: 0.15, roleName: GUESTS[1] });
    st.npc += 3;

    /* —— 搜刮容器 ×2（里墙两角，柜台两侧）—— */
    const lp1 = M(latHalf - 1.35, opp + sT * 0.85), lp2 = M(-(latHalf - 1.35), opp + sT * 0.85);
    L(`${id}_l1`, K.loot[0], lp1[0], lp1[1], ns ? 0 : Math.PI / 2, 0.15);
    L(`${id}_l2`, K.loot[1], lp2[0], lp2[1], ns ? 0 : Math.PI / 2, 0.15);
    st.loot += 2;

    /* —— 办事交互点（柜台前 0.9m）—— */
    const [px, pz] = M(0, opp + sT * 2.7);
    m.servicePoints = m.servicePoints || [];
    m.servicePoints.push({ id, kind, name, x: px, z: pz, y: 0.15, r: 3.2 });
    st.points++;

    /* —— 门外路灯 1 盏（纯装饰；重复利用 districts 的 lamp helper）—— */
    const [ox, oz] = M(latHalf + 1.6, doorAt - sT * 0.0);
    if (H.lamp) H.lamp(ox, oz);
  }

  st.loot = m.lootSpots.length - l0;
  st.npc = m.npcSpots.length - n0;
  m.servicesStats = st;
  return st;
}

/* ═══════════════════════════════════════════════════════════
   运行时：ServiceSystem —— F 键在柜台前办事（回血 / 消星 / 领补给 / 买彩票 / 修车 …）
   ═══════════════════════════════════════════════════════════ */
export class ServiceSystem {
  constructor(G) {
    this.G = G; this.map = G.map; this.player = G.player; this.hud = G.hud; this.sfx = G.sfx;
    this.items = G.items; this.police = G.police; this.vehicles = G.vehicles;
    this.points = (G.map && G.map.servicePoints) || [];
    this.near = null; this.t = 0; this.cd = new Map(); this.used = 0;
  }
  reset() { this.cd.clear(); this.near = null; }

  update(dt) {
    this.t += dt;
    const p = this.player; this.near = null;
    if (!p || !p.alive || !p.pos) return;
    let best = null, bd = 1e9;
    for (const s of this.points) {
      const dx = p.pos.x - s.x, dz = p.pos.z - s.z;
      if (Math.abs(p.pos.y - s.y) > 2.2) continue;             // 不在同一层（如在高架桥面上）不触发
      const d2 = dx * dx + dz * dz;
      if (d2 < s.r * s.r && d2 < bd) { bd = d2; best = s; }
    }
    this.near = best;
  }

  promptText() {
    const s = this.near; if (!s) return '';
    const K = SVC_KIND[s.kind] || {};
    const until = this.cd.get(s.id) || 0;
    if (this.t < until) return `${s.name} · ${Math.ceil(until - this.t)} 秒后可再次办理`;
    return `${s.name} · ${K.label || '办事'}（F）`;
  }

  _ok(msg, cls = 'kill') { this.hud.notify(msg, cls); this.sfx && this.sfx.play('pickup', { vol: 0.8 }); }
  _deny(msg) { this.hud.notify(msg, 'warn'); this.sfx && this.sfx.play('deny', { vol: 0.6 }); return true; }
  _give(inv, id, n) { const r = inv.add(id, n); return r.added; }
  _heal(p, n) { if (p.hp >= 100) return 0; const h = Math.min(n, 100 - p.hp); p.applyHeal(h, 0); return h; }
  _fixNearestVehicle(p) {
    const vs = (this.vehicles && this.vehicles.vehicles) || [];
    let best = null, bd = 30 * 30;
    for (const v of vs) {
      if (!v.rb || v.net && v.net.mode === 'remote') continue;
      const t = v.rb.translation(); const dx = t.x - p.pos.x, dz = t.z - p.pos.z; const d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; best = v; }
    }
    if (!best) return null;
    const t = best.rb.translation(); const yaw = best.yaw || 0;
    const y = Math.max(t.y + 0.55, (best.restY || 0) + 0.55);
    best.rb.setTranslation({ x: t.x, y, z: t.z }, true);
    best.rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    best.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); best.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return best;
  }

  tryUse() {
    const s = this.near; if (!s) return false;
    const p = this.player, K = SVC_KIND[s.kind] || {}, inv = this.items.inv, now = this.t;
    const until = this.cd.get(s.id) || 0;
    if (now < until) return this._deny(`${s.name}：业务刚办完，请 ${Math.ceil(until - now)} 秒后再来`);
    const done = (msg, cd) => { this.cd.set(s.id, now + (cd || K.cd || 20)); this.used++; this._ok(msg); return true; };
    switch (s.kind) {
      case 'police': {
        const was = this.police && this.police.wanted > 0;
        if (this.police && this.police.resetWanted) this.police.resetWanted();
        return done(was ? '👮 民警：「这次算了，下不为例。」—— 通缉已消除' : '👮 民警：「辖区治安良好，请遵纪守法。」—— 当前无通缉');
      }
      case 'clinic': {
        const h = this._heal(p, 100);
        if (!h && inv.count('bandage') > 0 && inv.add('bandage', 1).added) return done('🩺 诊所护士给你包扎了一下，又塞了 1 卷绷带');
        if (!h) return this._deny('🩺 你的生命值已满，不需要急救');
        return done(`🩺 社区诊所免费急救：生命值回满（+${h} HP）`);
      }
      case 'pharmacy': {
        const h = this._heal(p, 40); const g = this._give(inv, 'bandage', 1);
        if (!h && !g) return this._deny('💊 你满血且背包放不下绷带了');
        return done(`💊 药房护理：${h ? `+${h} HP ` : ''}${g ? '· 绷带 ×1' : ''}`);
      }
      case 'bank': {
        if (p.money !== undefined) { p.money += 150; this.hud.setMoney(p.money); }
        return done('🏦 自助银行取现：+$150（账户已记入你的钱包）');
      }
      case 'lottery': {
        if ((p.money || 0) < 50) return this._deny('🎟 彩票 $50 一注 —— 你的现金不够');
        p.money -= 50; this.hud.setMoney(p.money);
        const r = Math.random(); const prize = r < 0.02 ? 800 : r < 0.10 ? 300 : r < 0.40 ? 100 : 0;
        if (prize > 0) { p.money += prize; this.hud.setMoney(p.money); }
        return done(prize > 0 ? `🎟 刮开彩票：中奖 $${prize}！（成本 $50，净赚 $${prize - 50}）` : '🎟 刮开彩票：「谢谢惠顾」—— 成本 $50', 2);
      }
      case 'market': {
        const a = this._give(inv, 'sandwich', 1), b = this._give(inv, 'coffee', 1);
        if (!a && !b) return this._deny('🛒 你的背包满了，放不下补给');
        this.cd.set(s.id, now + (K.cd || 35)); this.used++;
        this._ok(`🛒 便利店补给：${a ? '三明治 ×1 ' : ''}${b ? '咖啡 ×1' : ''}`);
        return true;
      }
      case 'courier': {
        const a = this._give(inv, 'bandage', 1), b = this._give(inv, 'energy_drink', 1);
        if (!a && !b) return this._deny('📦 你的背包满了，放不下补给');
        this.cd.set(s.id, now + (K.cd || 40)); this.used++;
        this._ok(`📦 驿站补给：${a ? '绷带 ×1 ' : ''}${b ? '能量饮料 ×1' : ''}`);
        return true;
      }
      case 'hardware': {
        const a = this._give(inv, 'wood_plank', 2);
        if (!a) return this._deny('🔧 你的背包满了，放不下木板');
        return done(`🔧 五金建材：领到木板 ×${a}（按 V 可在空地上搭掩体）`);
      }
      case 'food': {
        const h = this._heal(p, 30);
        if (!h) return this._deny('🍜 你还不饿（生命值已满）');
        return done(`🍜 热腾腾一碗下肚：+${h} HP`);
      }
      case 'garage': {
        const v = this._fixNearestVehicle(p);
        if (!v) return this._deny('🔧 30m 内没有需要检修的载具（先把车开到门口）');
        return done(`🔧 修车师傅把「${v.name || '载具'}」扶正并熄火检修完毕`);
      }
      case 'fuel': {
        const v = this._fixNearestVehicle(p);
        const a = this._give(inv, 'energy_drink', 1);
        if (!v && !a) return this._deny('⛽ 附近没有载具，背包也满了');
        return done(`⛽ 加油站：${v ? `「${v.name || '载具'}」已扶正检修 ` : ''}${a ? '· 能量饮料 ×1' : ''}`);
      }
      case 'netcafe': {
        const h = this._heal(p, 20), a = this._give(inv, 'energy_drink', 1);
        if (!h && !a) return this._deny('💻 你精力充沛，背包也满了');
        this.cd.set(s.id, now + (K.cd || 25)); this.used++;
        this._ok(`💻 网咖休息充电：${h ? `+${h} HP ` : ''}${a ? '· 能量饮料 ×1' : ''}`);
        return true;
      }
      case 'book': {
        const a = this._give(inv, 'doc_folder', 1);
        if (!a) return this._deny('📚 你的背包满了');
        return done('📚 书店店员送你 1 份《航天技术文档》（可卖钱）');
      }
      default: return false;
    }
  }
}