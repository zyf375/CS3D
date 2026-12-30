// v4.0：人物状态系统（Status / Condition）—— 影响「运动状态」+「画面状态」+「持续伤害」
//   debuff（负面）：bleed 流血 / burn 燃烧 / poison 中毒 / frost 冻伤 / stun 眩晕 / concuss 脑震荡 / knockdown 倒地 / choked 呛烟 / flash 致盲
//   buff（正面）：adrenaline 兴奋 / painkiller 镇痛 / coffee 咖啡因 / aegis 应急护盾 / cloak 光学迷彩 / regen 再生 / fury 血怒 / ward 圣盾
//   所有数值集中在这里：玩家运动（移速倍率 / 禁跳 / 禁冲 / 禁射 / 跳跃倍率 / 扩散倍率）、持续伤害 dps、镜头晃动幅度、屏幕层名称。
export const STATUS = {
  // ── 负面状态（debuff）──
  bleed:     { name: '流血',     ico: '🩸', color: '#ff3d33', debuff: true, max: 24, dps: 2.0, move: 1.00, screen: 'bleed',
    desc: '伤口持续失血（每秒掉血）；用绷带 / 急救包止血，强心针可立刻清除' },
  burn:      { name: '燃烧',     ico: '🔥', color: '#ff8a1e', debuff: true, max: 8,  dps: 7.0, move: 0.90, screen: 'burn', blocksDash: true, jitter: 0.02,
    desc: '全身着火持续掉血、移速 -10%、无法冲刺；急救包 / 强心针可灭火' },
  poison:    { name: '中毒',     ico: '☠',  color: '#7dff5a', debuff: true, max: 12, dps: 3.0, move: 0.85, screen: 'poison', sway: 0.07, spread: 1.12,
    desc: '神经毒素持续掉血、移速 -15%、视野摇晃模糊；解毒剂 / 急救包可解' },
  frost:     { name: '冻伤',     ico: '❄',  color: '#9fe8ff', debuff: true, max: 8,  dps: 1.2, move: 0.65, screen: 'frost', blocksDash: true, jump: 0.65, shiver: 0.012, spread: 1.15,
    desc: '寒冷持续冻伤、移速 -35%、无法冲刺、跳跃变矮、镜头发抖；肾上腺素 / 咖啡 / 急救包可解除' },
  stun:      { name: '眩晕',     ico: '💫', color: '#ffd84a', debuff: true, max: 5,  dps: 0,   move: 0.50, screen: 'stun', blocksDash: true, blocksJump: true, spread: 1.55, wobble: 0.30,
    desc: '被震撼弹震晕：移速 -50%、无法跳跃 / 冲刺、瞄准扩散 +55%、视野剧烈晃动' },
  concuss:   { name: '脑震荡',   ico: '🌀', color: '#8ab4ff', debuff: true, max: 9,  dps: 0,   move: 0.85, screen: 'concuss', blocksDash: true, spread: 1.35, wobble: 0.10, blur: 2.2,
    desc: '爆炸震波造成脑震荡：视野模糊去色、耳鸣、移速 -15%、无法冲刺、扩散 +35%' },
  knockdown: { name: '倒地',     ico: '⤓',  color: '#ff7a59', debuff: true, max: 4,  dps: 0,   move: 0.28, screen: 'knockdown', blocksDash: true, blocksJump: true, blocksShoot: true, lie: true, blur: 2.4,
    desc: '被爆炸掀翻倒地：只能慢速爬行、无法开枪 / 跳跃 / 冲刺，镜头贴地倾斜' },
  choked:    { name: '呛烟',     ico: '💨', color: '#cfd6dd', debuff: true, max: 2,  dps: 0,   move: 0.88, screen: 'choked', spread: 1.15,
    desc: '身处烟雾中：视野灰蒙、移速 -12%、扩散 +15%、不停咳嗽' },
  flash:     { name: '致盲',     ico: '✦',  color: '#ffffff', debuff: true, max: 5,  dps: 0,   move: 0.80, screen: 'flash', blocksDash: true,
    desc: '闪光弹致盲：白屏期间移速 -20%、无法冲刺' },
  // ── 正面状态（buff）──
  adrenaline:{ name: '兴奋',     ico: '⚡', color: '#ffb23d', buff: true, max: 14, screen: 'adrenaline', move: 1.25,
    desc: '肾上腺素生效：移速 +25%、视野边缘速度线；服用瞬间解除眩晕 / 脑震荡 / 冻伤 / 倒地' },
  painkiller:{ name: '镇痛',     ico: '💊', color: '#6fb8ff', buff: true, max: 12, screen: 'painkiller',
    desc: '止痛药生效：受到的伤害 -30%、镜头刺痛被压制' },
  coffee:    { name: '咖啡因',   ico: '☕', color: '#ffd27a', buff: true, max: 15, screen: 'coffee', move: 1.12,
    desc: '咖啡因生效：移速 +12%，并解除冻伤' },
  aegis:     { name: '应急护盾', ico: '⬡',  color: '#54e7ff', buff: true, max: 7,  screen: 'aegis',
    desc: '能量护盾展开：受到的伤害 -35%' },
  cloak:     { name: '光学迷彩', ico: '◌',  color: '#9df6ff', buff: true, max: 12, screen: 'cloak',
    desc: '隐身中：敌方看不到你的模型与雷达点位' },
  regen:     { name: '再生',     ico: '✚',  color: '#5dff8a', buff: true, max: 8,  hps: 2.0, screen: 'regen',
    desc: '生命持续回复（每秒 +2）' },
  fury:      { name: '血怒',     ico: '🩸', color: '#ff5a4a', buff: true, max: 10, screen: 'fury', move: 1.22,
    desc: '血怒：移速 +22%、射速 +30%' },
  ward:      { name: '圣盾',     ico: '🛡',  color: '#ffe27a', buff: true, max: 8,  screen: 'ward',
    desc: '圣盾护罩：受到的伤害 -25%' },
};

// 会产生持续伤害（DoT）的状态
export const DOT_IDS = ['bleed', 'burn', 'poison', 'frost'];
// 可被治疗道具清除的负面状态总表
export const DEBUFF_IDS = ['bleed', 'burn', 'poison', 'frost', 'stun', 'concuss', 'knockdown', 'choked', 'flash'];
// 会写进 HUD 屏幕层的 id（与 index.html #fx-<id> 对应）
export const SCREEN_IDS = ['bleed', 'burn', 'poison', 'frost', 'stun', 'concuss', 'knockdown', 'choked', 'adrenaline', 'painkiller', 'coffee', 'aegis', 'cloak', 'regen', 'fury', 'ward'];

export function statusDef(id) { return STATUS[id] || null; }
export function statusName(id) { const d = STATUS[id]; return d ? d.name : id; }
export function statusIcon(id) { const d = STATUS[id]; return d ? d.ico : '•'; }
