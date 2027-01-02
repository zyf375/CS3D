/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 · modes.js —— 联机玩法模式共享常量（客户端；server.js 内有同一份）
 *   · classic —— 经典团战（默认：T vs CT · 5 条命 · 团灭判负）
 *   · tomb    —— 寻墓模式：进入地下 B4 远古遗迹争夺 7 件圣物，送回祭坛交付，先交 5 件的一方获胜
 *   · trench  —— 阵地战（v4.65 夺旗战场 2.0）：两队在各自阵地修筑工事争夺阵地旗 —— 夺敌方旗回己方阵地交付，先夺 3 分（或打光对方命数）获胜
 *   · story   —— 故事模式（单机剧情战役，见 story.js）
 * ═══════════════════════════════════════════════════════════════════════════ */

export const MODE_INFO = {
  classic: { id: 'classic', name: '经典团战', icon: '⚔', color: '#3ee6ff', desc: 'T vs CT · 每人 5 条命 · 阵亡 30 秒重生 · 全队命数耗尽判负（默认模式）' },
  tomb:    { id: 'tomb',    name: '寻墓模式', icon: '⚰', color: '#ffc23d', desc: '深入地下 B4 远古遗迹争夺 7 件圣物 · 携圣物回祭坛交付 · 先交 5 件（或打光对方命数）获胜' },
  trench:  { id: 'trench',  name: '阵地战',   icon: '🛡', color: '#ff7a45', desc: '夺旗战场：深入敌方阵地夺旗并带回己方指挥所交付 · 先夺 3 分（或打光对方命数）获胜 · 可修筑 16 种工事/掩体（全部可拆可碎）· 拆毁敌方指挥所移除旗杆护盾、夺旗加速' },
  story:   { id: 'story',   name: '故事模式', icon: '📖', color: '#b58cff', desc: '单机剧情战役《黑箱档案》共 9 章 · 跟随任务目标与对话推进完整故事（前往 / 击杀 / 交互 / 坚守 / 破译）' },
};
export const MP_MODES = ['classic', 'tomb', 'trench'];

/* ───────────── 寻墓模式：圣物 & 祭坛 ───────────── */
// 坐标与 underground.js 的 B4 远古遗迹完全一致（主厅 x 75..105 / z 2..32，墓室 x 105..119 / z 10..24，地面 y = -22）
export const TOMB = {
  need: 5,                                  // 先交够 5 件圣物的一方赢下这一局
  deposit: { x: 90, y: -21.6, z: 17, r: 5.0 },   // 祭坛（台基顶面 y=-21.6）
  pickupR: 3.0,                             // 距离圣物多近才能按 F 拾取
  carrySlow: 0.88,                          // 抱着圣物时的移速倍率
  pickT: 1.5, depositT: 1.1,                // 拾取 / 交付耗时（秒，有手臂动作）
  relics: [
    { id: 'mask',    name: '黄金面具',     x: 80.5,  y: -22.0, z: 7.5,  color: 0xffc23d },
    { id: 'scepter', name: '法老权杖',     x: 99.5,  y: -22.0, z: 8.0,  color: 0x9fe8ff },
    { id: 'chalice', name: '亡灵圣杯',     x: 80.0,  y: -22.0, z: 27.5, color: 0xe0e6ee },
    { id: 'sunwheel',name: '太阳金轮',     x: 100.0, y: -22.0, z: 27.5, color: 0xffd34a },
    { id: 'scarab',  name: '黑曜石圣甲虫', x: 110.0, y: -22.0, z: 17.0, color: 0x8a7bff },
    { id: 'crown',   name: '诅咒王冠',     x: 112.5, y: -22.0, z: 11.6, color: 0xff7a45 },
    { id: 'eye',     name: '深渊之眼',     x: 112.5, y: -22.0, z: 22.4, color: 0x5dffb0 },
  ],
};

/* ───────────── 阵地战：两座阵地 & 可搭建建筑 / 工事（v3.0：10 种新工事 + 2 种阵地建筑）───────────── */
// 说明：vp = 在阵地战建造面板里的排序（1 起）；gap = 与其它工事/建筑的最小间距（米）；limit = 己方同时存在上限；cost = 金币
export const TRENCH = {
  // T 阵地：南·港务工业区「港区西空地」中心；CT 阵地：东南「变电站西空地」中心（相距约 218m）
  base: { T: { x: -27, z: 256 }, CT: { x: 191, z: 247 } },
  r: 27,                 // 阵地半径（只能在己方阵地内搭建）；HQ 周围 7m 内不放建筑
  hq:  { hp: 4000, w: 8.4, d: 8.4, h: 4.4, name: '指挥所', desc: '被拆掉 → 该队旗杆失去护盾（夺旗 4s → 1.5s）' },
  // —— v3.0：防御工事（可被摧毁 · 服务端权威 HP）——
  wire:   { hp: 260,  w: 2.8, d: 1.1, h: 1.15, cost: 100, buildT: 1.0, limit: 6, gap: 2.4, name: '铁丝网拒马',   desc: '便宜快建 · 缠住步兵' },
  hesco:  { hp: 640,  w: 2.6, d: 1.1, h: 1.95, cost: 140, buildT: 1.4, limit: 6, gap: 2.6, name: 'HESCO 防爆墙', desc: '填土网箱 · 高掩体' },
  barrier:{ hp: 820,  w: 2.6, d: 1.3, h: 1.35, cost: 160, buildT: 1.5, limit: 4, gap: 2.8, name: '钢铁路障',     desc: '钢梁路闸 · 挡车挡人' },
  dragon: { hp: 1150, w: 2.8, d: 2.0, h: 1.15, cost: 180, buildT: 1.7, limit: 4, gap: 3.0, name: '龙牙反坦克锥', desc: '混凝土锥 · 极硬耐爆' },
  bunker: { hp: 1700, w: 4.6, d: 3.8, h: 2.2,  cost: 380, buildT: 2.4, limit: 2, gap: 6.0, name: '混凝土碉堡',   desc: '带射孔 · 最硬的掩体' },
  sentry: { hp: 900,  w: 3.8, d: 3.0, h: 3.0,  cost: 260, buildT: 1.9, limit: 2, gap: 5.0, name: '前沿哨卡',     desc: '岗亭 + 道闸 + 沙袋' },
  tower:  { hp: 950,  w: 2.8, d: 2.8, h: 7.6,  cost: 320, buildT: 2.2, limit: 2, gap: 4.6, name: '瞭望哨塔',     desc: '旋转探照灯 · 照亮阵地' },
  radar:  { hp: 780,  w: 2.8, d: 2.8, h: 4.8,  cost: 420, buildT: 2.0, limit: 1, gap: 5.0, name: '战场雷达站',   desc: '60m 内敌方在雷达上显形' },
  ammo:   { hp: 550,  w: 1.9, d: 1.4, h: 1.1,  cost: 280, buildT: 1.4, limit: 2, gap: 4.0, name: '弹药补给箱',   desc: '3.5m 内自动补满备弹' },
  med:    { hp: 650,  w: 3.4, d: 2.6, h: 2.5,  cost: 340, buildT: 1.6, limit: 1, gap: 4.6, name: '野战急救站',   desc: '4.5m 内持续回血' },
  // —— 阵地功能建筑 ——
  shop:  { hp: 1400, w: 5.6, d: 3.6, h: 3.1, cost: 400, buildT: 1.8, limit: 2, gap: 5.5, buyR: 9,  name: '野战商店',   desc: '己方玩家站在 9m 内即可按 B 购买装备 / 道具' },
  spawn:{ hp: 900,  w: 3.2, d: 3.2, h: 4.2, cost: 500, buildT: 1.8, limit: 2, gap: 5.5, spawnR: 2.2, name: '前线复活点', desc: '己方阵亡后优先在这座信标旁重生' },
  spawnRing: 7.2,        // 无复活点时在指挥所周围 7.2m 的一圈出生
  ammoR: 3.5,            // 弹药补给箱作用半径
  medR: 4.5,             // 野战急救站作用半径
  radarR: 60,            // 战场雷达站侦测半径
};
/* ───────────── v4.65：阵地战「夺旗」规则（与服务端 TRENCH_FLAG 一致）───────────── */
export const TRENCH_FLAG = {
  need: 3,               // 先向己方阵地交付 3 面敌方旗帜的一方获胜
  home: { T: { x: -18, z: 256 }, CT: { x: 182, z: 247 } },   // 双方旗杆位置：各自指挥所面向战场方向 9m（避开指挥所建筑）
  pickupR: 3.4,          // 夺旗 / 归位交互半径
  takeT: 4.0,            // 旗杆护盾中（敌方指挥所存活）的夺旗读条秒数
  exposedT: 1.5,         // 指挥所被摧毁 / 旗面掉落在地时的读条秒数
  returnT: 1.2,          // 己方掉落旗归位读条
  dropMs: 15000,         // 掉落旗 15 秒无人拾取自动归位
  depositR: 8.0,         // 携旗进入己方指挥所 8m 内自动交付
  scoreMoney: 150,       // 每次夺旗交付奖励军费
  carrySlow: 0.88,       // 携旗移速倍率
};
