// ═══════════════════════════════════════════════════════════════════════════
// v3.5 徽章系统（Charm）—— 「技能即徽章，徽章即护符」
//   · 灵感来自《空洞骑士》的护符（徽章）：最多同时佩戴 2 枚（2 个徽章槽）
//   · v4.7：徽章改「装卸」制 —— 只有 2 个槽位、2 个驱动键：槽1 = G，槽2 = T
//     任意主动徽章装进哪个槽位就用哪个键驱动（别再占 U / J / K / L 的键位）；被动徽章装上即生效
//   · 两类徽章：
//       主动技能徽章（kind:'active'）—— 按住指定按键蓄力，松开释放（可蓄力，有冷却）
//       被动属性徽章（kind:'passive'）—— 直接提升整体属性（移速 / 换弹 / 扩散 / 减伤 / 赏金…）
//   · 徽章只能从「重要武器箱」里摸到：全图一局固定 6 个重要武器箱 → 最多 6 枚徽章
//     （全服统一：同一局所有客户端看到同一个箱子里是同一枚徽章，先到先得；新一局重新刷新）
//   · 已佩戴的徽章不占背包、死亡也不会掉进死亡盒；未佩戴的徽章会随背包一起掉
//   · 徽章不可出售、商店不出售（只能摸箱子获得）
// ═══════════════════════════════════════════════════════════════════════════

export const MAX_CHARMS = 2;

// v4.7：徽章驱动键只保留 2 个 —— 槽位 1 = G，槽位 2 = T（装到哪个槽就用哪个键；避开了 U/J/K/L）
export const CHARM_SLOT_KEYS = ['KeyG', 'KeyT'];
export const CHARM_SLOT_LABELS = ['G', 'T'];
export function charmSlotOfCode(code) { return CHARM_SLOT_KEYS.indexOf(code); }
export function charmAtSlot(ids, slot) {
  const id = (ids || [])[slot];
  const c = id && CHARM_MAP[id];
  return c && c.kind === 'active' ? c : null;
}
export function charmSlotLabel(ids, id) {
  const i = (ids || []).indexOf(id);
  return i >= 0 && i < CHARM_SLOT_LABELS.length ? CHARM_SLOT_LABELS[i] : '—';
}

export const CHARM_LIST = [
  /* ───────────── 主动技能徽章（6 枚 · 蓄力释放） ───────────── */
  {
    id: 'ch_quake', name: '震地徽章', kind: 'active', rarity: 'legendary',
    ico: '🌋', color: '#ffb347', cd: 14, charge: 1.8, minFrac: 0.15,
    short: '按住槽位键蓄力 · 松开释放震地冲击波',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住蓄力（最长 1.8 秒），松开以自身为中心引爆震地冲击波：半径 3.2 → 7.8 米，伤害 20 → 90 + 击退，能震裂墙体与掩体。蓄力时移速 -35%。冷却 14 秒。',
    fx: 'quake', chargeSlow: 0.65, cdMin: 2.5,
  },
  {
    id: 'ch_blitz', name: '疾影徽章', kind: 'active', rarity: 'epic',
    ico: '⚡', color: '#5fd7ff', cd: 12, charge: 1.2, minFrac: 0.15,
    short: '按住槽位键蓄力 · 松开向前瞬闪冲刺',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住蓄力（最长 1.2 秒），松开向准星方向瞬闪冲刺 4.5 → 15.5 米，冲刺途中无敌 0.3 秒并留下蓝色残影，穿过的敌人受到 25 → 45 伤害。冷却 12 秒。',
    fx: 'blitz', chargeSlow: 0.8, cdMin: 3,
  },
  {
    id: 'ch_mend', name: '回春徽章', kind: 'active', rarity: 'rare',
    ico: '💚', color: '#6cf59a', cd: 16, charge: 2.0, minFrac: 0.1, channel: true,
    short: '按住槽位键引导治疗 · 每秒回复 24 生命',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住持续引导生命能量（最多 2 秒）：每秒回复 24 点生命值，松开即停止并进入冷却（至少引导 0.2 秒才消耗冷却）。引导时移速 -45%。冷却 16 秒。',
    fx: 'mend', chargeSlow: 0.55, cdMin: 2,
  },
  {
    id: 'ch_ward', name: '圣盾徽章', kind: 'active', rarity: 'rare',
    ico: '🛡', color: '#ffd86b', cd: 18, charge: 1.5, minFrac: 0.15,
    short: '按住槽位键蓄力 · 松开获得护盾与减伤',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住蓄力（最长 1.5 秒），松开立刻获得 20 → 65 点护甲护盾，并在 5 → 7 秒内受到的伤害 -25%，身边展开金色护盾罩。冷却 18 秒。',
    fx: 'ward', chargeSlow: 0.7, cdMin: 2.5,
  },
  {
    id: 'ch_rail', name: '贯日徽章', kind: 'active', rarity: 'legendary',
    ico: '☀', color: '#ff7a59', cd: 16, charge: 2.0, minFrac: 0.2,
    short: '按住槽位键蓄力 · 松开射出贯日高能光束',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住蓄力（最长 2 秒），松开射出一道 70 米长的高能光束：穿透沿途所有敌人，伤害 30 → 120，并在终点爆开；可熔断墙体与掩体。冷却 16 秒。',
    fx: 'rail', chargeSlow: 0.6, cdMin: 3,
  },
  {
    id: 'ch_fury', name: '血怒徽章', kind: 'active', rarity: 'epic',
    ico: '🔥', color: '#ff4d4d', cd: 22, charge: 1.0, minFrac: 0.3,
    short: '按住槽位键蓄力 · 松开进入 6~9 秒血怒',
    desc: '装在哪个徽章槽就用哪个键（槽1 = G / 槽2 = T）。按住蓄力（最长 1 秒），松开后进入 6 → 9 秒的血怒状态：移速 +22%、射速 +30%、换弹速度 +30%，全身泛起红色怒气。冷却 22 秒。',
    fx: 'fury', chargeSlow: 0.75, cdMin: 3,
  },

  /* ───────────── 被动属性徽章（9 枚 · 佩戴即生效） ───────────── */
  {
    id: 'ch_iron', name: '铁壁徽章', kind: 'passive', rarity: 'rare', ico: '🪨', color: '#a8b4c2',
    short: '受到的所有伤害 -12%',
    desc: '佩戴后受到的所有伤害（子弹 / 爆炸 / 警察 / NPC 等）降低 12%。佩戴即生效，联机由服务器结算。',
    passive: { dmgTaken: 0.88 },
  },
  {
    id: 'ch_vital', name: '血玉徽章', kind: 'passive', rarity: 'epic', ico: '❤', color: '#ff5f7e',
    short: '击杀敌人回复 25 点生命',
    desc: '每击杀一名敌人（玩家 / NPC / 警员均可）立即回复 25 点生命值（不超过生命上限）。',
    passive: { killHeal: 25 },
  },
  {
    id: 'ch_swift', name: '疾风徽章', kind: 'passive', rarity: 'common', ico: '🌪', color: '#7fe7c4',
    short: '移动速度 +8%',
    desc: '佩戴后奔跑 / 行走移动速度 +8%（蹲下行走不计）。适合抢点、搜刮与走位。',
    passive: { move: 1.08 },
  },
  {
    id: 'ch_hunter', name: '猎手徽章', kind: 'passive', rarity: 'common', ico: '🎯', color: '#ffd27a',
    short: '换弹速度 +25% · 切枪速度 +20%',
    desc: '所有枪械的换弹速度提升 25%，切换武器 / 掏枪速度提升 20%。',
    passive: { reload: 0.8, draw: 0.8333 },
  },
  {
    id: 'ch_eagle', name: '鹰眼徽章', kind: 'passive', rarity: 'uncommon', ico: '🦅', color: '#9fd0ff',
    short: '子弹扩散 -25%',
    desc: '所有武器的子弹扩散降低 25%（移动射击、跳跃射击、连发扩散都降低），中远距离更准。',
    passive: { spread: 0.75 },
  },
  {
    id: 'ch_greed', name: '贪婪徽章', kind: 'passive', rarity: 'rare', ico: '🪙', color: '#ffcf40',
    short: '出售回收价 +30% · 击杀赏金 +15%',
    desc: '在商店出售物品的回收金额 +30%；击杀敌人的赏金 +15%。',
    passive: { sellMul: 1.3, killMul: 1.15 },
  },
  {
    id: 'ch_scav', name: '拾荒徽章', kind: 'passive', rarity: 'uncommon', ico: '🔍', color: '#b8e986',
    short: '搜刮速度 +35%',
    desc: '翻找容器 / 开保险柜 / 拿取物品 / 开尸体的耗时缩短 35%，搜刮更快更安全。',
    passive: { searchMul: 1.35 },
  },
  {
    id: 'ch_ammo', name: '弹药徽章', kind: 'passive', rarity: 'uncommon', ico: '📦', color: '#c9a26b',
    short: '备弹上限 +40%',
    desc: '主武器与副武器的备弹上限提升 40%，补给与开局都会按新上限发放备弹。',
    passive: { reserveMul: 1.4 },
  },
  {
    id: 'ch_focus', name: '专注徽章', kind: 'passive', rarity: 'rare', ico: '🧠', color: '#c8a2ff',
    short: '职业技能冷却 -25% · 徽章技能冷却 -20%',
    desc: 'X 键职业技能的冷却时间缩短 25%，所有主动徽章技能的冷却时间缩短 20%。',
    passive: { skillCdMul: 0.75, cdMul: 0.8 },
  },
  /* ───────────── v4.6 新增 6 枚被动徽章（6 主动 + 15 被动 = 21 枚） ───────────── */
  {
    id: 'ch_steady', name: '沉稳徽章', kind: 'passive', rarity: 'rare', ico: '🎖', color: '#8fb8ff',
    short: '扩散 -12% · 换弹速度 +8%',
    desc: '所有武器子弹扩散降低 12%，换弹时间缩短 8%。佩戴即生效，中远距离点射更稳。',
    passive: { spread: 0.88, reload: 0.92 },
  },
  {
    id: 'ch_medic', name: '战地医师徽章', kind: 'passive', rarity: 'uncommon', ico: '⚕', color: '#7dffb0',
    short: '击杀回复 10 生命 · 受伤 -5%',
    desc: '每击杀一名敌人回复 10 点生命，同时受到的所有伤害降低 5%。',
    passive: { killHeal: 10, dmgTaken: 0.95 },
  },
  {
    id: 'ch_miser', name: '勤俭徽章', kind: 'passive', rarity: 'common', ico: '🧾', color: '#e6c46a',
    short: '出售回收 +15% · 搜刮快 15%',
    desc: '商店出售物品的回收价 +15%，翻找容器与尸体耗时缩短 15%。',
    passive: { sellMul: 1.15, searchMul: 1.15 },
  },
  {
    id: 'ch_jugg', name: '重装徽章', kind: 'passive', rarity: 'epic', ico: '🛡', color: '#9aa8b8',
    short: '受伤 -10% · 移速 -4%',
    desc: '沉甸甸的钢板护符：受到的所有伤害降低 10%，但移动速度略降 4%。适合硬扛正面火力的重装打法。',
    passive: { dmgTaken: 0.90, move: 0.96 },
  },
  {
    id: 'ch_rapid', name: '快手徽章', kind: 'passive', rarity: 'rare', ico: '⚡', color: '#ffd166',
    short: '换弹快 15% · 切枪快 12%',
    desc: '换弹速度提升 15%，切枪 / 掏枪速度提升 12%。',
    passive: { reload: 0.85, draw: 0.88 },
  },
  {
    id: 'ch_luck', name: '幸运徽章', kind: 'passive', rarity: 'uncommon', ico: '🍀', color: '#6ee7a8',
    short: '击杀赏金 +10% · 搜刮快 20%',
    desc: '击杀敌人的赏金 +10%，翻找容器 / 开保险柜 / 拿取物品的耗时缩短 20%。',
    passive: { killMul: 1.10, searchMul: 1.20 },
  },
];

export const CHARM_MAP = Object.fromEntries(CHARM_LIST.map(c => [c.id, c]));
export const CHARM_IDS = CHARM_LIST.map(c => c.id);

export function getCharm(id) { return CHARM_MAP[id] || null; }

export const DEFAULT_PASSIVES = {
  dmgTaken: 1, move: 1, reload: 1, draw: 1, spread: 1, sellMul: 1, killMul: 1,
  searchMul: 1, reserveMul: 1, skillCdMul: 1, cdMul: 1, killHeal: 0,
};

// 把已佩戴徽章列表聚合成属性倍率（被动叠加：倍率相乘）
export function computePassives(ids) {
  const p = { ...DEFAULT_PASSIVES };
  for (const id of ids || []) {
    const c = CHARM_MAP[id];
    if (!c || c.kind !== 'passive' || !c.passive) continue;
    for (const k of Object.keys(c.passive)) {
      const v = c.passive[k];
      if (k === 'killHeal') p.killHeal += v;
      else p[k] *= v;
    }
  }
  return p;
}

// 校验徽章列表（服务器 / 客户端共用逻辑）：最多 MAX_CHARMS 枚、去重、只留白名单 id
export function validateCharmList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list) {
    if (typeof id !== 'string' || !CHARM_MAP[id] || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_CHARMS) break;
  }
  return out;
}

// 主动技能徽章用：已佩戴的主动技能列表（按佩戴顺序 → HUD 显示用）
export function activeCharms(ids) {
  return (ids || []).filter(id => CHARM_MAP[id] && CHARM_MAP[id].kind === 'active');
}


/* ───────────── 全图徽章分配（确定性 · 全服统一） ─────────────
 * 重要武器箱 id 形如 wcase_1 … wcase_6（slot 1..6）。
 * 每局（round 为回合号，单机用 1）用同一套置换：6 个箱子分到 6 枚互不相同的徽章。
 * 只要 round 相同，所有客户端算出来的结果完全一致 → 共享容器里是同一枚徽章。
 */
export const WEAPON_CASE_COUNT = 6;

export function badgeIdForCase(cid, round = 1) {
  const m = /^wcase_(\d+)$/.exec(String(cid || ''));
  if (!m) return null;
  const slot = Math.min(WEAPON_CASE_COUNT, Math.max(1, parseInt(m[1], 10))) - 1;
  const N = CHARM_LIST.length;
  const r = Number.isFinite(+round) ? (Math.floor(+round) >>> 0) : 1;
  const offset = (r * 4 + 3) % N;
  const idx = (offset + slot * 4) % N;      // 步长 4 与 15 互质 → 6 个箱子互不重复
  return CHARM_LIST[idx].id;
}