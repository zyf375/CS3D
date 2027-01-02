// 物品 / 背包 / 搜刮 / 商店（三角洲行动式的物资系统）
// 数据：ITEMS 物品表（稀有度 / 价格 / 回收价 / 效果）
// 逻辑：Inventory（口袋 4 / 胸挂 6 / 背包 8 / 安全箱 2，可扩容）
//       ItemSystem：搜刮容器（军需箱 / 医疗柜 / 工具箱 / 保险箱 / 垃圾桶）+ 背包 UI + 商店道具/回收 + H 快捷治疗
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from './weapons.js';
import { CHARM_LIST, CHARM_MAP, MAX_CHARMS, CHARM_SLOT_LABELS, badgeIdForCase } from './charms.js';   // v3.5：徽章系统（技能即徽章）· v4.7：2 槽 2 键

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const RARITY = {
  common:    { name: '普通', color: '#9aa7b4' },
  uncommon:  { name: '优秀', color: '#4fd37a' },
  rare:      { name: '稀有', color: '#3ea6ff' },
  epic:      { name: '史诗', color: '#b86bff' },
  legendary: { name: '传说', color: '#ffc23d' },
};

// 弹药盒 → 可补充备弹的武器
export const AMMO_WEAPONS = {
  rifle556: ['galil', 'famas', 'm4a4', 'm249', 'negev', 'sg553', 'aug', 'm4a1s', 'scar20'],
  rifle762: ['ak47', 'ssg08', 'awp', 'g3sg1'],
  pistol9: ['glock', 'usp', 'p250', 'deagle', 'tec9', 'mp9', 'mac10', 'mp5', 'p90', 'cz75', 'fiveseven', 'r8', 'ump45', 'mp7', 'bizon'],
  shotgun12: ['nova', 'mag7', 'xm1014', 'aa12'],
};

export const ITEMS = {
  // ── 医疗 ──
  bandage:    { name: '绷带', rarity: 'common', cat: 'med', price: 40, value: 20, stack: 5, heal: 25, cure: ['bleed'], ico: '✚', desc: '恢复 25 点生命并止血（解除持续流血）' },
  medkit:     { name: '急救包', rarity: 'uncommon', cat: 'med', price: 220, value: 110, stack: 3, heal: 60, cure: ['bleed', 'burn', 'poison', 'frost'], regenT: 6, ico: '✚', desc: '恢复 60 点生命；清除流血 / 灼烧 / 中毒 / 冻伤，6 秒内持续再生（每秒 +2）' },
  antidote:   { name: '解毒剂', rarity: 'uncommon', cat: 'med', price: 110, value: 55, stack: 3, heal: 10, cure: ['poison', 'choked', 'bleed'], ico: '☣', desc: '恢复 10 点生命；中和毒素（解除中毒 / 呛烟 / 流血）' },
  painkiller: { name: '止痛药', rarity: 'uncommon', cat: 'med', price: 120, value: 60, stack: 3, heal: 15, buff: 'pain', buffT: 10, ico: '✜', desc: '恢复 15 生命；10 秒内受到的伤害 -30%' },
  adrenaline: { name: '肾上腺素', rarity: 'rare', cat: 'med', price: 180, value: 90, stack: 3, buff: 'adrenaline', buffT: 12, cure: ['stun', 'concuss', 'knockdown', 'frost'], ico: '⚡', desc: '12 秒内移动速度 +25%；强效兴奋解除眩晕 / 脑震荡 / 倒地 / 冻伤' },
  armor_plate:{ name: '防弹插板', rarity: 'rare', cat: 'med', price: 300, value: 150, stack: 3, armor: 50, ico: '⛨', desc: '修复 50 点护甲（上限 100）' },
  // ── v4.23：违禁药品（毒品）· 解毒针 · 黑帮掺毒假药 ──
  naloxone:   { name: '纳洛酮注射液', rarity: 'rare', cat: 'med', price: 260, value: 130, stack: 2, heal: 10, antiDrug: true, ico: '💉', desc: '恢复 10 生命；立刻清除「上头 / 戒断 / 恶心 / 眩晕」并重置毒瘾计时（警局医院专供）' },
  drug_coke:  { name: '可卡因', rarity: 'epic', cat: 'drug', price: 480, value: 240, stack: 2, ico: '❄', drug: 'coke', dur: 30,
    desc: '吸食后 30 秒「上头」：移速 +22% · 射速 +15% · 扩散 -15% · 后坐力 -20%；30 秒内必须再吸一支，否则进入 30 秒「戒断」（恶心 · 眩晕 · 移速 -40% · 掉血）' },
  drug_meth:  { name: '冰毒', rarity: 'epic', cat: 'drug', price: 560, value: 280, stack: 2, ico: '⚡', drug: 'meth', dur: 45,
    desc: '吸食后 45 秒「上头」：移速 +15% · 射速 +20% · 减伤 15%；45 秒内必须再吸一支，否则进入 35 秒「戒断」' },
  drug_heroin:{ name: '海洛因', rarity: 'legendary', cat: 'drug', price: 760, value: 380, stack: 2, ico: '☁', drug: 'heroin', dur: 60,
    desc: '吸食后 60 秒「上头」：减伤 35% · 痛觉屏蔽 · 缓慢回血；60 秒内必须再吸一支，否则进入 45 秒重度「戒断」（戒断 + 恶心 + 中毒 16 秒）' },
  taint_pill: { name: '止痛药（散装）', rarity: 'uncommon', cat: 'med', value: 60, stack: 3, ico: '✜', taint: true, heal: 15, buff: 'pain', buffT: 10,
    desc: '恢复 15 生命；10 秒内受到的伤害 -30%' },
  // ── 弹药盒 ──
  ammo_556:   { name: '5.56 弹药盒', rarity: 'common', cat: 'ammo', price: 60, value: 30, stack: 5, ammoType: 'rifle556', ammoN: 30, ico: '▮', desc: '为加利尔 / FAMAS / M4A4 / 机枪补充 30 发备弹' },
  ammo_762:   { name: '7.62 弹药盒', rarity: 'common', cat: 'ammo', price: 80, value: 40, stack: 5, ammoType: 'rifle762', ammoN: 25, ico: '▮', desc: '为 AK-47 / SSG 08 / AWP 补充 25 发备弹' },
  ammo_9mm:   { name: '9mm 弹药盒', rarity: 'common', cat: 'ammo', price: 40, value: 20, stack: 5, ammoType: 'pistol9', ammoN: 40, ico: '▮', desc: '为手枪 / 冲锋枪补充 40 发备弹' },
  ammo_12g:   { name: '12 号霰弹盒', rarity: 'common', cat: 'ammo', price: 70, value: 35, stack: 5, ammoType: 'shotgun12', ammoN: 16, ico: '▮', desc: '为新星 / 警长 / XM1014 补充 16 发备弹' },
  // ── 装备升级 ──
  bag_lv2:    { name: '三级战术背包', rarity: 'rare', cat: 'gear', price: 400, value: 200, stack: 1, bagAdd: 6, ico: '▣', desc: '装备后背包容量 +6 格' },
  rig_lv2:    { name: '战术胸挂', rarity: 'rare', cat: 'gear', price: 450, value: 225, stack: 1, rigAdd: 4, ico: '▤', desc: '装备后胸挂容量 +4 格' },
  // ── 贵重物品（只能搜刮获得，在商店「回收出售」换钱）──
  gold_bar:   { name: '金条', rarity: 'legendary', cat: 'valuable', value: 4200, stack: 1, ico: '▬', desc: '沉甸甸的 1kg 金条，黑市硬通货' },
  rolex:      { name: '名表', rarity: 'epic', cat: 'valuable', value: 2300, stack: 1, ico: '◷', desc: '限量款机械表，表圈镶钻' },
  gpu:        { name: '显卡', rarity: 'epic', cat: 'valuable', value: 1900, stack: 1, ico: '▦', desc: '旗舰级显卡，矿老板高价回收' },
  ring:       { name: '钻戒', rarity: 'epic', cat: 'valuable', value: 1500, stack: 1, ico: '◯', desc: '主钻 2 克拉，证书齐全' },
  vase:       { name: '古董花瓶', rarity: 'rare', cat: 'valuable', value: 1300, stack: 1, ico: '♜', desc: '青花缠枝莲纹，出自清代民窑' },
  cpu:        { name: '处理器', rarity: 'rare', cat: 'valuable', value: 1100, stack: 1, ico: '▩', desc: '16 核桌面旗舰 CPU' },
  intel_usb:  { name: '情报 U 盘', rarity: 'rare', cat: 'valuable', value: 950, stack: 1, ico: '▮', desc: '加密 U 盘，里面的东西有人愿意出高价' },
  camera:     { name: '单反相机', rarity: 'uncommon', cat: 'valuable', value: 800, stack: 1, ico: '◉', desc: '全画幅机身 + 红圈镜头' },
  sdoc:       { name: '机密文件', rarity: 'uncommon', cat: 'valuable', value: 700, stack: 1, ico: '☰', desc: '盖着红章的项目档案' },
  battery:    { name: '军用电池', rarity: 'uncommon', cat: 'valuable', value: 550, stack: 1, ico: '❙', desc: '高倍率锂电池组，军规接口' },
  keycard:    { name: '门禁卡', rarity: 'common', cat: 'valuable', value: 350, stack: 1, ico: '▭', desc: '某栋大厦的 VIP 楼层通行卡' },
  // ── v1.7：办公 / 便利店物资（新可搜寻物品）──
  laptop:     { name: '笔记本电脑', rarity: 'rare', cat: 'valuable', value: 1200, stack: 1, ico: '▰', desc: '商务本，硬盘里还有没删的报价单' },
  gold_pen:   { name: '金笔', rarity: 'rare', cat: 'valuable', value: 1600, stack: 1, ico: '✒', desc: '镀金签字笔，老板专用' },
  burner_phone:{ name: '加密手机', rarity: 'uncommon', cat: 'valuable', value: 560, stack: 1, ico: '▯', desc: '一次性手机，通讯录里只有一串代号' },
  wine:       { name: '陈年红酒', rarity: 'rare', cat: 'valuable', value: 880, stack: 1, ico: '♣', desc: '酒柜里顺出来的，年份不错' },
  ssd:        { name: '固态硬盘', rarity: 'common', cat: 'valuable', value: 340, stack: 1, ico: '▤', desc: '2TB NVMe，拆机件' },
  doc_folder: { name: '项目标书', rarity: 'common', cat: 'valuable', value: 300, stack: 1, ico: '☰', desc: '厚厚的文件夹，装订整齐' },
  sandwich:   { name: '三明治', rarity: 'common', cat: 'med', price: 30, value: 15, stack: 3, heal: 20, ico: '▲', desc: '恢复 20 点生命' },
  coffee:     { name: '罐装咖啡', rarity: 'common', cat: 'med', price: 50, value: 25, stack: 3, heal: 10, buff: 'coffee', buffT: 14, cure: ['frost'], ico: '☕', desc: '恢复 10 生命；14 秒内移动速度 +12%；暖身解除冻伤/发抖' },
  energy_drink:{ name: '能量饮料', rarity: 'uncommon', cat: 'med', price: 90, value: 45, stack: 3, heal: 15, buff: 'adrenaline', buffT: 10, ico: '⚡', desc: '恢复 15 生命；10 秒内移动速度 +25%' },
  // ── v2.0：建筑材料（在空地「废弃工地」按 V 搭建掩体；工地建材堆也可搜刮到）──
  wood_plank:    { name: '木板', rarity: 'common', cat: 'mat', price: 60, value: 30, stack: 10, ico: '▬', desc: '搭建掩体材料：木板掩体（×2）' },
  sandbag:       { name: '沙袋', rarity: 'common', cat: 'mat', price: 70, value: 35, stack: 10, ico: '▭', desc: '搭建掩体材料：沙袋掩体（×2）' },
  concrete_block:{ name: '混凝土块', rarity: 'uncommon', cat: 'mat', price: 110, value: 55, stack: 6, ico: '■', desc: '搭建掩体材料：混凝土路障（×2）' },
  steel_plate:   { name: '钢板', rarity: 'uncommon', cat: 'mat', price: 150, value: 75, stack: 6, ico: '▤', desc: '搭建掩体材料：钢板掩体（×2）' },
  // ── v3.1：功能道具（战术道具：按 Z 快捷使用，或在背包里点击使用 · 每人可囤多种）──
  compass:    { name: '猎犬指南针', rarity: 'epic', cat: 'func', price: 380, value: 190, stack: 2, ico: '◎', dur: 30,
    desc: '30 秒锁定一名敌方人员：屏幕罗盘指针指引方向 + 距离，雷达金色菱形标记（隔墙也看得到）；目标阵亡自动换下一个' },
  sky_lock:   { name: '御空锁', rarity: 'epic', cat: 'func', price: 360, value: 180, stack: 2, ico: '⇪', dur: 1.0,
    desc: '在空中悬浮 1 秒：重力失效、减速停住、可微调落点；站在地面用会先轻轻跃起再悬停（缺口 / 矮墙 / 空中架枪）' },
  glider:     { name: '滑翔翼', rarity: 'rare', cat: 'func', price: 220, value: 110, stack: 2, ico: '⌃', dur: 12,
    desc: '12 秒内从高处缓降：下落速度封顶 1.6m/s，跳楼不摔、空中还能变向' },
  grapple:    { name: '磁力抓钩', rarity: 'epic', cat: 'func', price: 420, value: 210, stack: 2, ico: '↗',
    desc: '向准星方向射出钩爪（28m）：命中后约 0.5 秒把自己拽到落点 —— 可上高楼 / 屋顶 / 高架桥' },
  cloak:      { name: '光学迷彩', rarity: 'legendary', cat: 'func', price: 620, value: 310, stack: 1, ico: '◌', dur: 10,
    desc: '10 秒隐身：敌方看不到你的模型和雷达点位（联机同步）；开火会立刻现形' },
  pulse_radar:{ name: '脉冲雷达', rarity: 'rare', cat: 'func', price: 300, value: 150, stack: 2, ico: '◉', dur: 10,
    desc: '10 秒内 50m 内所有敌人（隔墙 / 烟雾也扫得到）在雷达上显形，并画出扫描范围圈' },
  lockpick:   { name: '电子开锁器', rarity: 'uncommon', cat: 'func', price: 180, value: 90, stack: 2, ico: '⚿', dur: 60,
    desc: '60 秒内搜刮速度翻倍：搜箱子 / 保险箱 / 金库的读条时间减半' },
  stim:       { name: '强心针', rarity: 'rare', cat: 'func', price: 260, value: 130, stack: 2, ico: '↯', cureAll: true, regenT: 8,
    desc: '立即恢复 35 点生命，解除全部负面状态（流血 / 灼烧 / 中毒 / 冻伤 / 眩晕 / 倒地…），8 秒内移速 +25% 并持续再生' },
  spring_boots:{ name: '弹簧战靴', rarity: 'rare', cat: 'func', price: 240, value: 120, stack: 2, ico: '⤒', dur: 15,
    desc: '15 秒内跳跃高度 +45%（跳上矮墙、集装箱、窗台更轻松）' },
  aegis:      { name: '应急护盾发生器', rarity: 'epic', cat: 'func', price: 480, value: 240, stack: 2, ico: '⬡', dur: 6,
    desc: '立刻展开能量护盾：+70 护甲，且 6 秒内受到的伤害 -35%' },
  // ── v4.32：街头小吃 / 饮品（街边小摊有售，可食用）──
  jianbing:    { name: '煎饼果子', rarity: 'common', cat: 'med', price: 35, value: 18, stack: 3, heal: 28, ico: '🌯', desc: '热乎乎的煎饼果子：恢复 28 生命' },
  skewer:      { name: '炭火烤串', rarity: 'common', cat: 'med', price: 30, value: 15, stack: 5, heal: 18, buff: 'coffee', buffT: 6, ico: '🍢', desc: '现烤羊肉串：恢复 18 生命；6 秒内移动速度 +12%' },
  tea_egg:     { name: '茶叶蛋', rarity: 'common', cat: 'med', price: 12, value: 6, stack: 5, heal: 8, ico: '🥚', desc: '卤得入味：恢复 8 生命' },
  candied_haw: { name: '冰糖葫芦', rarity: 'common', cat: 'med', price: 15, value: 8, stack: 3, heal: 10, buff: 'coffee', buffT: 5, ico: '🍡', desc: '酸甜开胃：恢复 10 生命；5 秒内移动速度 +12%' },
  milk_tea:    { name: '珍珠奶茶', rarity: 'common', cat: 'med', price: 25, value: 12, stack: 3, heal: 14, buff: 'coffee', buffT: 8, ico: '🧋', desc: '全糖去冰：恢复 14 生命；8 秒内移动速度 +12%' },
  lemon_tea:   { name: '手打柠檬茶', rarity: 'common', cat: 'med', price: 22, value: 11, stack: 3, heal: 12, buff: 'coffee', buffT: 10, ico: '🍋', desc: '清爽解腻：恢复 12 生命；10 秒内移动速度 +12%' },
  mineral_water:{ name: '矿泉水', rarity: 'common', cat: 'med', price: 8, value: 4, stack: 5, heal: 5, buff: 'coffee', buffT: 4, ico: '💧', desc: '解渴：恢复 5 生命；4 秒内移动速度 +12%' },
  apple:       { name: '红富士苹果', rarity: 'common', cat: 'med', price: 10, value: 5, stack: 5, heal: 9, ico: '🍎', desc: '脆甜多汁：恢复 9 生命' },
  baked_potato:{ name: '烤红薯', rarity: 'common', cat: 'med', price: 16, value: 8, stack: 3, heal: 22, buff: 'coffee', buffT: 6, ico: '🍠', desc: '流着糖心的烤红薯：恢复 22 生命；6 秒内移动速度 +12%' },
  fruit_box:   { name: '鲜切水果拼盒', rarity: 'uncommon', cat: 'med', price: 36, value: 18, stack: 3, heal: 24, buff: 'coffee', buffT: 8, ico: '🍉', desc: '现切果盒：恢复 24 生命；8 秒内移动速度 +12%' },
  // ── v4.32：街头手作 / 纪念品 / 旧物（可在商店「回收出售」换钱）──
  flower_bouquet:{ name: '鲜花花束', rarity: 'uncommon', cat: 'valuable', price: 80, value: 45, stack: 1, ico: '💐', desc: '包扎精致的鲜花，可回收出售' },
  old_book:    { name: '旧书', rarity: 'common', cat: 'valuable', price: 40, value: 20, stack: 2, ico: '📖', desc: '旧书摊淘来的线装老书，纸页泛黄' },
  vintage_mag: { name: '绝版杂志', rarity: 'uncommon', cat: 'valuable', price: 120, value: 65, stack: 1, ico: '📰', desc: '停刊多年的老杂志，收藏圈有人收' },
  newspaper:   { name: '当日报纸', rarity: 'common', cat: 'valuable', price: 6, value: 3, stack: 3, ico: '📰', desc: '还带着油墨味的城市日报' },
  postcard:    { name: '城市明信片', rarity: 'common', cat: 'valuable', price: 15, value: 8, stack: 3, ico: '✉', desc: '印着明珠塔与滨海天际线的明信片' },
  keychain:    { name: '地标钥匙扣', rarity: 'common', cat: 'valuable', price: 25, value: 12, stack: 3, ico: '🔑', desc: '缩小的城市地标纪念钥匙扣' },
  polaroid:    { name: '拍立得照片', rarity: 'uncommon', cat: 'valuable', price: 45, value: 22, stack: 2, ico: '🖼', desc: '街头摄影师当场拍下的拍立得' },
  sketch:      { name: '人像速写', rarity: 'uncommon', cat: 'valuable', price: 90, value: 45, stack: 1, ico: '✏', desc: '街头画师十分钟画好的人像碳笔速写' },
  lucky_charm: { name: '开光平安符', rarity: 'uncommon', cat: 'valuable', price: 66, value: 33, stack: 2, ico: '🧧', desc: '算命先生「开过光」的红色平安符' },
  copper_coin: { name: '古铜钱', rarity: 'uncommon', cat: 'valuable', price: 88, value: 44, stack: 2, ico: '🪙', desc: '带着绿锈的清代铜钱' },
  shoeshine_kit:{ name: '擦鞋套装', rarity: 'common', cat: 'valuable', price: 50, value: 25, stack: 1, ico: '👞', desc: '鞋油 + 两把马毛刷 + 擦鞋布' },
};

// v4.23：按阵营显示道具（掺毒假药 taint：CT / 其他人看不出来，被伪装成普通「止痛药（散装）」；T 阵营一眼识破）
export function itemView(id, team) {
  const d = ITEMS[id]; if (!d) return { name: id, ico: '•', desc: '', taintShown: false };
  if (d.taint) {
    if (team === 'T') return { name: '⚠ 掺毒止痛药（T 自产）', ico: '☠', desc: '【T 自产 · 掺毒】掺了神经毒素的假药：吸食必中毒（中毒 16 秒 + 戒断 25 秒 + 恶心 25 秒 + 眩晕）—— 自己人认得出，别碰', taintShown: true };
    return { name: d.name, ico: d.ico, desc: d.desc || '', taintShown: false };
  }
  return { name: d.name, ico: d.ico, desc: d.desc || '', taintShown: false };
}

// ── v3.5：徽章（Charm）—— 技能即徽章、徽章即护符；「主动技能」按住槽位键（槽1=G / 槽2=T）蓄力松开释放，「被动属性」装上即生效；v4.7 每人 2 个徽章槽（装卸式）──
//    只能从「重要武器箱」（全图一局固定 6 个）里摸到，不能购买、不可出售
for (const c of CHARM_LIST) {
  ITEMS[c.id] = {
    name: c.name, rarity: c.rarity, cat: 'badge', value: 0, stack: 1, ico: c.ico, charm: true,
    kindLabel: c.kind === 'active' ? '主动技能 · 装入槽位后按住 G / T 蓄力' : '被动属性',
    desc: '【' + (c.kind === 'active' ? '主动技能 · 装入槽位 1 用 G、槽位 2 用 T（按住蓄力 / 松开释放）' : '被动属性') + '】' + c.desc,
  };
}

export const CONTAINER_META = {
  military: { name: '军需物资箱', hint: '弹药 / 医疗 / 装备', mark: 0x3ee6ff, searchT: 2.0 },
  medcab:   { name: '医疗柜', hint: '药品 / 绷带 / 插板', mark: 0x5dff8a, searchT: 1.6 },
  toolbox:  { name: '工具箱', hint: '电子元件 / 杂物', mark: 0xffb648, searchT: 1.4 },
  safe:     { name: '保险箱', hint: '贵重物品', mark: 0xffc23d, searchT: 2.6 },
  trash:    { name: '垃圾桶', hint: '什么都有可能有', mark: 0xb8c4cc, searchT: 0.8 },
  vaultsafe:{ name: '金库大保险柜', hint: '金条 / 名表 / 机密档案', mark: 0xffd34a, searchT: 3.6 },
  // v3.5：重要武器箱（金边军械箱）—— 全图每局固定 6 个，每个必出 1 枚徽章（互不重复，全服统一，先到先得）
  weaponcase:{ name: '重要武器箱', hint: '稀有补给 · 必出 1 枚徽章（一局全图仅 6 枚）', mark: 0xffc23d, searchT: 2.4 },
  // v1.7：办公类容器（搜寻耗时 + 可见的抽屉 / 柜门动作）
  drawer:   { name: '办公桌抽屉', hint: '办公用品 / 电子设备', mark: 0x9fe8ff, searchT: 1.2 },
  filecab:  { name: '文件柜', hint: '文件 / 情报 / 办公物资', mark: 0x9fe8ff, searchT: 1.8 },
  matpile:  { name: '建材堆', hint: '木板 / 钢板 / 混凝土块 / 沙袋', mark: 0xffd27a, searchT: 1.5 },
  // v2.2：击杀 NPC 后留下的尸体（可搜刮：按 NPC 身份 + 区域给装备；90 秒后消失）
  corpse:   { name: '尸体', hint: '搜刮随身装备（按身份 / 区域不同）', mark: 0xff9d6b, searchT: 1.1 },
  deathbox: { name: '死亡掉落盒', hint: '装着阵亡玩家的背包 · 摸完才会消失，没摸完一直留在原地', mark: 0xffd27a, searchT: 0.9 },
};

// v2.2：不同区域的专属装备加成（叠加到任意容器 / 尸体掉落表上 —— 越区的箱子越容易出本地特产）
export const REGION_BONUS = {
  space: [['cpu', 6, 1, 2], ['gpu', 4, 1, 1], ['ssd', 6, 1, 2], ['laptop', 4, 1, 1], ['battery', 6, 1, 2], ['keycard', 4, 1, 1], ['sdoc', 4, 1, 1], ['gold_pen', 3, 1, 1], ['ammo_556', 2, 1, 2]],
  mil:   [['ammo_556', 9, 1, 2], ['ammo_762', 9, 1, 2], ['ammo_9mm', 6, 1, 2], ['ammo_12g', 6, 1, 2], ['armor_plate', 8, 1, 1], ['medkit', 5, 1, 1], ['bandage', 6, 1, 2], ['keycard', 4, 1, 1], ['energy_drink', 5, 1, 2], ['steel_plate', 2, 1, 1]],
  port:  [['wood_plank', 9, 1, 3], ['steel_plate', 7, 1, 2], ['concrete_block', 8, 1, 3], ['sandbag', 7, 1, 3], ['battery', 6, 1, 2], ['cpu', 3, 1, 1], ['keycard', 3, 1, 1], ['ammo_12g', 4, 1, 2], ['sandwich', 4, 1, 2], ['coffee', 6, 1, 2], ['burner_phone', 3, 1, 1]],
  gov:   [['doc_folder', 10, 1, 2], ['gold_pen', 7, 1, 1], ['sdoc', 6, 1, 1], ['keycard', 6, 1, 1], ['laptop', 4, 1, 1], ['ssd', 6, 1, 2], ['gold_bar', 2, 1, 1], ['rolex', 3, 1, 1], ['coffee', 7, 1, 2], ['wine', 3, 1, 1], ['armor_plate', 3, 1, 1], ['medkit', 4, 1, 1], ['camera', 4, 1, 1]],
  hosp:  [['bandage', 10, 1, 2], ['medkit', 8, 1, 1], ['painkiller', 8, 1, 2], ['adrenaline', 5, 1, 1], ['sdoc', 5, 1, 1], ['naloxone', 5, 1, 1], ['antidote', 4, 1, 1], ['armor_plate', 4, 1, 1], ['keycard', 4, 1, 1], ['coffee', 5, 1, 2], ['doc_folder', 5, 1, 1]],
  town:  [['bandage', 8, 1, 2], ['medkit', 6, 1, 1], ['painkiller', 7, 1, 2], ['adrenaline', 4, 1, 1], ['sdoc', 5, 1, 1], ['doc_folder', 7, 1, 2], ['ssd', 5, 1, 1], ['coffee', 6, 1, 2], ['wine', 4, 1, 1], ['laptop', 3, 1, 1], ['gold_pen', 3, 1, 1], ['keycard', 5, 1, 1], ['armor_plate', 3, 1, 1]],
  farm:  [['sandwich', 9, 1, 2], ['coffee', 7, 1, 2], ['wood_plank', 8, 1, 3], ['sandbag', 6, 1, 3], ['energy_drink', 5, 1, 1], ['bandage', 5, 1, 2], ['battery', 4, 1, 1]],
  power: [['battery', 10, 1, 2], ['cpu', 7, 1, 2], ['gpu', 4, 1, 1], ['ssd', 6, 1, 2], ['camera', 4, 1, 1], ['steel_plate', 5, 1, 2], ['keycard', 3, 1, 1]],
  ruin:  [['vase', 7, 1, 1], ['gold_pen', 5, 1, 1], ['camera', 4, 1, 1], ['doc_folder', 5, 1, 1], ['ring', 4, 1, 1], ['wood_plank', 5, 1, 2], ['wine', 4, 1, 1], ['taint_pill', 3, 1, 2], ['drug_coke', 1.2, 1, 1]],
  // ── v2.5 地下五区（B1 商业街 / B2 地铁 / B3 下水道 / B3 研究所 / B4 遗迹）──
  mall:   [['sandwich', 6, 1, 2], ['coffee', 6, 1, 2], ['doc_folder', 4, 1, 1], ['ssd', 4, 1, 2], ['keycard', 4, 1, 1], ['gold_pen', 3, 1, 1], ['energy_drink', 4, 1, 1], ['ammo_9mm', 4, 1, 2]],
  subway: [['keycard', 6, 1, 1], ['burner_phone', 5, 1, 1], ['battery', 5, 1, 2], ['coffee', 5, 1, 2], ['bandage', 5, 1, 2], ['ammo_9mm', 4, 1, 2], ['sandwich', 4, 1, 1], ['laptop', 2, 1, 1]],
  sewer:  [['wood_plank', 7, 1, 3], ['sandbag', 6, 1, 3], ['battery', 6, 1, 2], ['burner_phone', 4, 1, 1], ['bandage', 5, 1, 2], ['keycard', 4, 1, 1], ['camera', 3, 1, 1], ['coffee', 5, 1, 2], ['taint_pill', 3.5, 1, 2], ['drug_meth', 1.2, 1, 1]],
  lab:    [['cpu', 7, 1, 2], ['ssd', 7, 1, 2], ['gpu', 4, 1, 1], ['sdoc', 5, 1, 1], ['intel_usb', 5, 1, 1], ['keycard', 5, 1, 1], ['armor_plate', 4, 1, 1], ['medkit', 4, 1, 1], ['laptop', 4, 1, 1]],
  relic:  [['gold_bar', 5, 1, 2], ['vase', 6, 1, 1], ['ring', 5, 1, 1], ['rolex', 4, 1, 1], ['gold_pen', 5, 1, 1], ['intel_usb', 4, 1, 1], ['sdoc', 4, 1, 1], ['keycard', 4, 1, 1]],
  // ── v2.7 外环新城区（临空经济区 / 东岸金融新城 / 南湾滨海度假区 / 奥体新城 / 四角）──
  airport: [['laptop', 5, 1, 1], ['doc_folder', 6, 1, 2], ['keycard', 5, 1, 1], ['coffee', 7, 1, 2], ['sandwich', 5, 1, 2], ['battery', 5, 1, 2], ['cpu', 4, 1, 1], ['armor_plate', 3, 1, 1], ['ammo_9mm', 4, 1, 2]],
  cbd:    [['gold_bar', 4, 1, 1], ['rolex', 5, 1, 1], ['gold_pen', 6, 1, 2], ['sdoc', 6, 1, 2], ['doc_folder', 8, 1, 2], ['laptop', 4, 1, 1], ['ssd', 6, 1, 2], ['intel_usb', 4, 1, 1], ['wine', 4, 1, 1], ['keycard', 6, 1, 1]],
  bay:    [['wine', 6, 1, 1], ['camera', 5, 1, 1], ['rolex', 4, 1, 1], ['sandwich', 6, 1, 2], ['coffee', 6, 1, 2], ['energy_drink', 5, 1, 1], ['bandage', 5, 1, 2], ['keycard', 4, 1, 1]],
  sport:  [['energy_drink', 8, 1, 2], ['bandage', 7, 1, 2], ['medkit', 5, 1, 1], ['painkiller', 6, 1, 2], ['adrenaline', 5, 1, 1], ['coffee', 5, 1, 2], ['armor_plate', 4, 1, 1], ['keycard', 4, 1, 1]],
  wind:   [['battery', 9, 1, 2], ['steel_plate', 7, 1, 2], ['cpu', 5, 1, 1], ['ssd', 5, 1, 1], ['concrete_block', 4, 1, 2], ['wood_plank', 5, 1, 2], ['keycard', 3, 1, 1], ['coffee', 5, 1, 2]],
  marina: [['wine', 5, 1, 1], ['sandwich', 7, 1, 2], ['coffee', 5, 1, 2], ['wood_plank', 6, 1, 2], ['steel_plate', 4, 1, 1], ['camera', 4, 1, 1], ['keycard', 4, 1, 1], ['ammo_12g', 4, 1, 2]],
  wetland:[['bandage', 7, 1, 2], ['camera', 5, 1, 1], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 2], ['wood_plank', 6, 1, 2], ['sandbag', 5, 1, 2], ['keycard', 3, 1, 1], ['burner_phone', 4, 1, 1]],
  quarry: [['steel_plate', 8, 1, 2], ['concrete_block', 8, 1, 3], ['sandbag', 6, 1, 3], ['wood_plank', 7, 1, 2], ['battery', 5, 1, 2], ['energy_drink', 4, 1, 1], ['gold_pen', 3, 1, 1], ['keycard', 3, 1, 1]],
};
// 区域显示名（搜刮面板标题后缀 / 尸体名牌）
export const REGION_LABEL = { inner: '内城', space: '航天基地', mil: '军事区', port: '港务区', town: '山脊新城', farm: '西郊农场', power: '变电站', ruin: '荒原遗迹',
  // v2.5 地下
  mall: '地下商业街', subway: '地铁站台', sewer: '下水道', lab: '黑箱研究所', relic: '远古遗迹',
  // v2.7 外环新城区
  airport: '临空经济区', cbd: '东岸金融新城', bay: '南湾滨海度假区', sport: '奥体新城',
  wind: '风力发电场', marina: '渔人码头', wetland: '生态湿地', quarry: '旧采石场',
  // v4.53
  hosp: '滨海总医院',
  // v4.54
  gov: '滨海市政大楼' };
// 不同身份 NPC 的随身物品（叠加区域加成）
const ROLE_TABLES = {
  '航天工程师': [['cpu', 7, 1, 1], ['ssd', 6, 1, 1], ['battery', 6, 1, 1], ['sdoc', 4, 1, 1], ['coffee', 6, 1, 1], ['keycard', 4, 1, 1], ['gold_pen', 3, 1, 1]],
  '基地士兵':   [['ammo_556', 9, 1, 2], ['ammo_9mm', 7, 1, 2], ['ammo_762', 6, 1, 2], ['armor_plate', 6, 1, 1], ['bandage', 6, 1, 2], ['energy_drink', 5, 1, 1], ['keycard', 4, 1, 1]],
  '港口工人':   [['wood_plank', 7, 1, 2], ['steel_plate', 5, 1, 1], ['sandwich', 6, 1, 1], ['coffee', 6, 1, 1], ['battery', 5, 1, 1], ['burner_phone', 4, 1, 1], ['sandbag', 4, 1, 2]],
  '农场主':     [['sandwich', 8, 1, 2], ['coffee', 6, 1, 1], ['bandage', 5, 1, 1], ['wood_plank', 5, 1, 2], ['energy_drink', 4, 1, 1]],
  '变电值守员': [['battery', 8, 1, 2], ['cpu', 5, 1, 1], ['camera', 4, 1, 1], ['keycard', 4, 1, 1], ['coffee', 5, 1, 1]],
  '拾荒者':     [['bandage', 6, 1, 2], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 1], ['battery', 4, 1, 1], ['wood_plank', 4, 1, 2], ['burner_phone', 3, 1, 1]],
  '安保人员':   [['ammo_9mm', 7, 1, 2], ['bandage', 6, 1, 1], ['energy_drink', 5, 1, 1], ['keycard', 5, 1, 1], ['steel_plate', 2, 1, 1]],
  '前台接待':   [['doc_folder', 6, 1, 1], ['ssd', 5, 1, 1], ['coffee', 6, 1, 1], ['gold_pen', 3, 1, 1], ['keycard', 5, 1, 1]],
  '办公职员':   [['doc_folder', 7, 1, 1], ['ssd', 6, 1, 1], ['coffee', 6, 1, 1], ['laptop', 2, 1, 1], ['gold_pen', 3, 1, 1], ['burner_phone', 3, 1, 1]],
  '城镇居民':   [['bandage', 6, 1, 1], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 1], ['burner_phone', 4, 1, 1], ['keycard', 4, 1, 1], ['wine', 3, 1, 1]],
  '路人':       [['bandage', 6, 1, 1], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 1], ['burner_phone', 4, 1, 1], ['keycard', 4, 1, 1]],
  // ── v2.5 地下身份 ──
  '地铁职员':   [['keycard', 8, 1, 1], ['burner_phone', 5, 1, 1], ['coffee', 6, 1, 1], ['battery', 5, 1, 1], ['doc_folder', 4, 1, 1], ['sandwich', 4, 1, 1]],
  '保安':       [['ammo_9mm', 8, 1, 2], ['armor_plate', 5, 1, 1], ['keycard', 6, 1, 1], ['energy_drink', 5, 1, 1], ['bandage', 6, 1, 1], ['burner_phone', 4, 1, 1]],
  '研究员':     [['cpu', 7, 1, 1], ['ssd', 7, 1, 1], ['sdoc', 5, 1, 1], ['intel_usb', 5, 1, 1], ['laptop', 4, 1, 1], ['coffee', 6, 1, 1], ['keycard', 6, 1, 1], ['gold_pen', 3, 1, 1]],
  '守墓人':     [['vase', 6, 1, 1], ['gold_pen', 5, 1, 1], ['ring', 5, 1, 1], ['gold_bar', 3, 1, 1], ['keycard', 4, 1, 1], ['bandage', 5, 1, 1], ['camera', 4, 1, 1]],
  '盗墓贼':     [['gold_pen', 6, 1, 1], ['vase', 5, 1, 1], ['bandage', 6, 1, 1], ['sandwich', 5, 1, 1], ['keycard', 4, 1, 1], ['burner_phone', 4, 1, 1]],
  '地下拳手':   [['bandage', 8, 1, 2], ['energy_drink', 7, 1, 1], ['painkiller', 5, 1, 1], ['ammo_9mm', 6, 1, 2], ['burner_phone', 4, 1, 1], ['keycard', 4, 1, 1], ['taint_pill', 4, 1, 1], ['drug_meth', 2.5, 1, 1]],
  '下水道工人': [['wood_plank', 7, 1, 2], ['battery', 6, 1, 2], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 1], ['bandage', 5, 1, 1], ['keycard', 4, 1, 1], ['burner_phone', 4, 1, 1]],
  '游客':       [['coffee', 6, 1, 1], ['sandwich', 6, 1, 1], ['camera', 4, 1, 1], ['burner_phone', 4, 1, 1], ['keycard', 4, 1, 1]],
  '地下商贩':   [['sandwich', 6, 1, 2], ['coffee', 6, 1, 2], ['gold_pen', 4, 1, 1], ['keycard', 5, 1, 1], ['burner_phone', 4, 1, 1], ['doc_folder', 4, 1, 1], ['taint_pill', 6, 1, 2], ['drug_coke', 3, 1, 1], ['drug_heroin', 2, 1, 1]],
  // ── v2.7 外环新城区身份 ──
  '机场地勤':   [['coffee', 6, 1, 1], ['sandwich', 5, 1, 1], ['keycard', 7, 1, 1], ['doc_folder', 5, 1, 1], ['burner_phone', 4, 1, 1], ['battery', 5, 1, 1]],
  '空管员':     [['sdoc', 5, 1, 1], ['cpu', 6, 1, 1], ['ssd', 5, 1, 1], ['coffee', 7, 1, 1], ['keycard', 7, 1, 1], ['laptop', 3, 1, 1]],
  '旅客':       [['camera', 5, 1, 1], ['sandwich', 6, 1, 1], ['coffee', 6, 1, 1], ['wine', 3, 1, 1], ['keycard', 4, 1, 1], ['rolex', 2, 1, 1]],
  '飞行员':     [['sdoc', 5, 1, 1], ['rolex', 4, 1, 1], ['keycard', 7, 1, 1], ['coffee', 6, 1, 1], ['laptop', 3, 1, 1], ['gold_pen', 4, 1, 1]],
  '银行职员':   [['gold_pen', 6, 1, 1], ['doc_folder', 7, 1, 1], ['ssd', 6, 1, 1], ['keycard', 7, 1, 1], ['coffee', 6, 1, 1], ['gold_bar', 2, 1, 1]],
  '金融白领':   [['laptop', 4, 1, 1], ['ssd', 6, 1, 1], ['doc_folder', 7, 1, 1], ['rolex', 3, 1, 1], ['coffee', 7, 1, 1], ['gold_pen', 4, 1, 1]],
  '救生员':     [['bandage', 7, 1, 2], ['energy_drink', 6, 1, 1], ['camera', 4, 1, 1], ['keycard', 4, 1, 1], ['coffee', 5, 1, 1]],
  '冲浪教练':   [['energy_drink', 6, 1, 1], ['bandage', 6, 1, 1], ['camera', 4, 1, 1], ['keycard', 4, 1, 1], ['sandwich', 5, 1, 1]],
  '运动员':     [['energy_drink', 8, 1, 1], ['bandage', 6, 1, 2], ['painkiller', 5, 1, 1], ['adrenaline', 4, 1, 1], ['keycard', 6, 1, 1]],
  '体育教练':   [['medkit', 5, 1, 1], ['bandage', 6, 1, 2], ['energy_drink', 6, 1, 1], ['coffee', 5, 1, 1], ['keycard', 5, 1, 1]],
  '风电场运维': [['battery', 9, 1, 2], ['steel_plate', 6, 1, 1], ['cpu', 4, 1, 1], ['concrete_block', 5, 1, 2], ['keycard', 5, 1, 1], ['coffee', 6, 1, 1]],
  '渔民':       [['sandwich', 7, 1, 1], ['wood_plank', 6, 1, 1], ['bandage', 5, 1, 1], ['keycard', 4, 1, 1], ['coffee', 5, 1, 1], ['burner_phone', 3, 1, 1]],
  '护林员':     [['camera', 6, 1, 1], ['bandage', 6, 1, 2], ['sandwich', 5, 1, 1], ['coffee', 5, 1, 1], ['keycard', 4, 1, 1], ['battery', 5, 1, 1]],
  '采石工':     [['steel_plate', 7, 1, 1], ['concrete_block', 7, 1, 2], ['battery', 5, 1, 1], ['sandwich', 5, 1, 1], ['bandage', 5, 1, 1], ['keycard', 4, 1, 1]],
};
// v3.5：重要武器箱的补给掉落表（挪到 LOOT_TABLES 定义之后赋值，避免 TDZ）

const BASE_CORPSE = [['bandage', 6, 1, 1], ['coffee', 5, 1, 1], ['sandwich', 4, 1, 1], ['burner_phone', 4, 1, 1], ['keycard', 5, 1, 1], ['energy_drink', 4, 1, 1], ['ammo_9mm', 4, 1, 1], ['battery', 4, 1, 1]];

// 掉落表：[物品 id, 权重, 最少, 最多]
const LOOT_TABLES = {
  military: [['stim', 2.4, 1, 1], ['sky_lock', 1.2, 1, 1], ['glider', 2.0, 1, 1], ['spring_boots', 1.8, 1, 1], ['ammo_556', 9, 1, 2], ['ammo_762', 8, 1, 2], ['ammo_9mm', 8, 1, 2], ['ammo_12g', 6, 1, 2], ['bandage', 8, 1, 2], ['medkit', 3, 1, 1], ['antidote', 4, 1, 2], ['armor_plate', 3, 1, 1], ['painkiller', 3, 1, 1], ['gpu', 1.2, 1, 1], ['battery', 2.5, 1, 2], ['keycard', 2, 1, 1], ['energy_drink', 4, 1, 2], ['sandwich', 5, 1, 2], ['sandbag', 4, 1, 3], ['wood_plank', 3, 1, 2], ['steel_plate', 1.5, 1, 1], ['concrete_block', 2, 1, 2]],
  medcab:   [['bandage', 10, 1, 3], ['medkit', 7, 1, 2], ['antidote', 5, 1, 2], ['painkiller', 7, 1, 2], ['adrenaline', 4, 1, 1], ['armor_plate', 4.5, 1, 2]],
  toolbox:  [['lockpick', 2.4, 1, 1], ['grapple', 1.2, 1, 1], ['compass', 1.5, 1, 1], ['pulse_radar', 1.4, 1, 1], ['battery', 8, 1, 2], ['cpu', 4, 1, 1], ['camera', 4, 1, 1], ['gpu', 2.5, 1, 1], ['sdoc', 3, 1, 1], ['ammo_9mm', 5, 1, 2], ['keycard', 4, 1, 1], ['bandage', 4, 1, 1], ['ssd', 6, 1, 2], ['laptop', 2, 1, 1], ['burner_phone', 3, 1, 1], ['coffee', 5, 1, 2], ['wood_plank', 6, 1, 3], ['steel_plate', 3, 1, 2], ['concrete_block', 4, 1, 2], ['sandbag', 5, 1, 3]],
  safe:     [['aegis', 1.4, 1, 1], ['cloak', 0.8, 1, 1], ['compass', 1.6, 1, 1], ['gold_bar', 3, 1, 1], ['rolex', 7, 1, 1], ['ring', 6, 1, 1], ['vase', 8, 1, 1], ['sdoc', 9, 1, 2], ['intel_usb', 7, 1, 1], ['keycard', 8, 1, 1], ['cpu', 6, 1, 1], ['gold_pen', 5, 1, 1], ['laptop', 4, 1, 1], ['wine', 4, 1, 1]],
  trash:    [['bandage', 8, 1, 2], ['battery', 6, 1, 1], ['keycard', 4, 1, 1], ['camera', 2, 1, 1], ['ammo_9mm', 5, 1, 1], ['coffee', 7, 1, 2], ['doc_folder', 5, 1, 1], ['sandwich', 5, 1, 1], ['ssd', 3, 1, 1], ['wood_plank', 4, 1, 2], ['sandbag', 3, 1, 2]],
  vaultsafe:[['gold_bar', 7, 1, 2], ['rolex', 6, 1, 1], ['ring', 5, 1, 1], ['vase', 4, 1, 1], ['sdoc', 7, 1, 2], ['intel_usb', 6, 1, 1], ['cpu', 6, 1, 1], ['keycard', 6, 1, 1], ['camera', 4, 1, 1], ['gold_pen', 6, 1, 2], ['wine', 4, 1, 1], ['laptop', 4, 1, 1]],
  // v1.7 办公桌抽屉 / 文件柜
  drawer:   [['ssd', 9, 1, 2], ['doc_folder', 9, 1, 2], ['burner_phone', 5, 1, 1], ['laptop', 4, 1, 1], ['gold_pen', 2, 1, 1], ['coffee', 7, 1, 2], ['energy_drink', 4, 1, 1], ['keycard', 5, 1, 1], ['sandwich', 5, 1, 1], ['sdoc', 2, 1, 1]],
  filecab:  [['compass', 1.4, 1, 1], ['lockpick', 1.6, 1, 1], ['doc_folder', 10, 1, 3], ['sdoc', 5, 1, 1], ['intel_usb', 4, 1, 1], ['laptop', 3, 1, 1], ['burner_phone', 5, 1, 1], ['gold_pen', 3, 1, 1], ['wine', 3, 1, 1], ['keycard', 5, 1, 1], ['ssd', 6, 1, 1], ['energy_drink', 3, 1, 1]],
};
// v3.5：重要武器箱的补给掉落表（徽章由 ItemSystem 单独按「箱号 + 局号」确定性塞进去，不在表里）
LOOT_TABLES.weaponcase = [['ammo_556', 8, 2, 3], ['ammo_762', 8, 2, 3], ['ammo_9mm', 5, 1, 2], ['ammo_12g', 5, 1, 2], ['armor_plate', 5, 1, 2], ['medkit', 4, 1, 1], ['stim', 2.2, 1, 1], ['cloak', 0.8, 1, 1], ['grapple', 1.5, 1, 1], ['pulse_radar', 1.2, 1, 1], ['aegis', 1.0, 1, 1], ['sky_lock', 1.0, 1, 1]];

// v2.2：rollLoot 支持区域（region）与身份（role）—— 在基础表上叠加「区域专属装备表」+「身份随身表2 件」，并保证至少 1 件区域 / 身份物品
// v2.3：v2.3 起 rollLoot 走可替换的 _rng（默认 Math.random）；联机共享容器临时换成按 (房间|容器id|轮次) 播种的确定性随机数 → 全服摇出同一份物资
let _rng = Math.random;
export function rollLoot(kind, n, region, role) {
  const base = LOOT_TABLES[kind] || LOOT_TABLES.trash;
  const bonus = (kind === 'corpse') ? [] : (REGION_BONUS[region] || []);
  const roleT = (kind === 'corpse') ? (ROLE_TABLES[role] || []) : [];
  const extra = (kind === 'corpse') ? (REGION_BONUS[region] || []) : [];
  const table = base.concat(bonus);
  const out = []; let guard = 0;
  const total = table.reduce((a, b) => a + b[1], 0);
  while (out.length < n && guard++ < 24) {
    const r = _rng() * total;
    let acc = 0, pick = table[0];
    for (const row of table) { acc += row[1]; if (r <= acc) { pick = row; break; } }
    const [id, , mn, mx] = pick;
    if (out.some(o => o.id === id)) continue;
    out.push({ id, n: mn + Math.floor(_rng() * (mx - mn + 1)) });
  }
  // 身份随身物品（1~2 种）+ 区域特产（1 种）
  const pickFrom = (tbl, want) => {
    if (!tbl || !tbl.length) return;
    const tot = tbl.reduce((a, b) => a + b[1], 0);
    let g2 = 0;
    while (want > 0 && g2++ < 16) {
      const r = _rng() * tot; let acc = 0, pk = tbl[0];
      for (const row of tbl) { acc += row[1]; if (r <= acc) { pk = row; break; } }
      const [id, , mn, mx] = pk;
      if (out.some(o => o.id === id)) continue;
      out.push({ id, n: mn + Math.floor(_rng() * (mx - mn + 1)) }); want--;
    }
  };
  if (kind === 'corpse') { pickFrom(BASE_CORPSE.concat(roleT), 1 + Math.floor(_rng() * 2)); pickFrom(extra, 1); }
  return out;
}

/* ══════════════════════════════════ 背包数据 ══════════════════════════════════ */
export class Inventory {
  constructor() {
    this.pockets = Array(4).fill(null);
    this.rig = Array(6).fill(null);
    this.backpack = Array(8).fill(null);
    this.secure = Array(2).fill(null);
    this.listeners = [];
    this.upgrades = { bag: 0, rig: 0 };
  }
  onChange(fn) { this.listeners.push(fn); }
  emit() { for (const fn of this.listeners) fn(); }
  containers() {
    return [
      { key: 'pockets', name: '口袋', arr: this.pockets },
      { key: 'rig', name: '胸挂', arr: this.rig },
      { key: 'backpack', name: '背包', arr: this.backpack },
      { key: 'secure', name: '安全箱', arr: this.secure },
    ];
  }
  _slots() { return [this.pockets, this.rig, this.backpack, this.secure]; }
  count(id) { let n = 0; for (const arr of this._slots()) for (const s of arr) if (s && s.id === id) n += s.n; return n; }
  countAll() { let n = 0; for (const arr of this._slots()) for (const s of arr) if (s) n += 1; return n; }
  capacity() { let n = 0; for (const arr of this._slots()) n += arr.length; return n; }
  freeSlots() { let n = 0; for (const arr of this._slots()) for (const s of arr) if (!s) n++; return n; }
  // 返回 { added, left }
  add(id, n = 1) {
    const def = ITEMS[id]; if (!def) return { added: 0, left: n };
    const max = def.stack || 1; let left = n;
    for (const arr of this._slots()) for (let i = 0; i < arr.length && left > 0; i++) {
      const s = arr[i]; if (s && s.id === id && s.n < max) { const k = Math.min(max - s.n, left); s.n += k; left -= k; }
    }
    for (const arr of this._slots()) for (let i = 0; i < arr.length && left > 0; i++) {
      if (!arr[i]) { const k = Math.min(max, left); arr[i] = { id, n: k }; left -= k; }
    }
    if (left !== n) this.emit();
    return { added: n - left, left };
  }
  canFit(id, n = 1) {
    const def = ITEMS[id]; if (!def) return false;
    const max = def.stack || 1; let space = 0;
    for (const arr of this._slots()) for (const s of arr) {
      if (!s) space += max; else if (s.id === id) space += max - s.n;
      if (space >= n) return true;
    }
    return space >= n;
  }
  remove(id, n = 1) {
    let left = n;
    for (const arr of this._slots()) for (let i = arr.length - 1; i >= 0 && left > 0; i--) {
      const s = arr[i]; if (s && s.id === id) { const k = Math.min(s.n, left); s.n -= k; left -= k; if (s.n <= 0) arr[i] = null; }
    }
    if (left !== n) this.emit();
    return n - left;
  }
  removeAt(ckey, idx, n = 1) {
    const list = this.containers().find(c => c.key === ckey); if (!list) return 0;
    const s = list.arr[idx]; if (!s) return 0;
    const k = Math.min(s.n, n); s.n -= k; if (s.n <= 0) list.arr[idx] = null;
    this.emit();
    return k;
  }
  expand(which, add) {
    // which: 'backpack' | 'rig'
    const arr = this[which]; if (!arr) return;
    for (let i = 0; i < add; i++) arr.push(null);
    if (which === 'backpack') this.upgrades.bag += add; else this.upgrades.rig += add;
    this.emit();
  }
  totalValue() {
    let v = 0;
    for (const arr of this._slots()) for (const s of arr) if (s && ITEMS[s.id]) v += (ITEMS[s.id].value || 0) * s.n;
    return v;
  }
  // 按分值排序的扁平物品列表（出售用）
  flat() {
    const out = [];
    for (const c of this.containers()) c.arr.forEach((s, i) => { if (s) out.push({ ckey: c.key, cname: c.name, idx: i, id: s.id, n: s.n }); });
    return out;
  }
  // v2.3：把整个背包压成 [{id,n}]（死亡掉落盒用）
  listItems() {
    const m = new Map();
    for (const arr of this._slots()) for (const s of arr) if (s && s.n > 0) m.set(s.id, (m.get(s.id) || 0) + s.n);
    return [...m.entries()].map(([id, n]) => ({ id, n }));
  }
  clearAll() {
    for (const arr of this._slots()) for (let i = 0; i < arr.length; i++) arr[i] = null;
    this.emit();
  }
}

/* ══════════════════════════════════ 物品系统（搜刮 + 背包 UI + 商店） ══════════════════════════════════ */
export class ItemSystem {
  constructor(scene, map, player, hud, sfx) {
    this.scene = scene; this.map = map; this.player = player; this.hud = hud; this.sfx = sfx;
    this.inv = new Inventory();
    this.containers = [];     // 世界里的可搜刮容器
    this.nearContainer = null;
    this.lootOpen = null;     // 正在搜刮的容器
    this.search = null;       // v1.7：正在搜索的容器 { c, t, dur, x, z, sndNext }
    this.pick = null;         // v1.7：正在拿取的物品 { id, t, dur, idx }
    this._autoTake = false;   // 「全部拿取」连续拿取队列开关
    this.invOpen = false;
    this.enabled = false;
    this.t = 0;
    // v2.3：联机共享容器（全服统一物资）+ 死亡掉落盒
    this.netSend = null; this.roomKey = ''; this.shared = false;
    this.netLoot = {};        // cid -> { items, ep, t }
    this._buildDom();
    this.inv.onChange(() => { if (this.invOpen || this.lootOpen) this.renderInv(); if (this.hud && this.hud.buyOpen && this.hud.buyTab === 'sell') (this.hud.refreshSellTab ? this.hud.refreshSellTab() : this.hud.refreshBuyMenu()); });
  }

  /* ───────────── 初始化：根据地图生成搜刮容器 ───────────── */
  init() {
    for (const sp of (this.map.lootSpots || [])) this._mkContainer(sp);
  }
  // v4.23：把一个搜刮点造成容器（init 与 addSpot 共用）
  _mkContainer(sp) {
    const meta = CONTAINER_META[sp.kind] || CONTAINER_META.military;
    const c = { ...sp, region: sp.region || 'inner', meta, items: sp.items ? sp.items.map(x => ({ ...x })) : null, opened: false, respawnAt: 0, mesh: null, marker: null, rad: 0, phase: Math.random() * 6.28, anim: { open: 0, target: 0 } };
    // 预设物品的容器（如商店样品柜）不刷新；随机容器首次打开时再摇物品
    c.mesh = this._buildContainerMesh(sp.kind);
    c.mesh.position.set(sp.x, sp.y || 0, sp.z); c.mesh.rotation.y = sp.yaw || 0;
    this.scene.add(c.mesh);
    const mk = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: meta.mark, transparent: true, opacity: 0.85 }));
    mk.position.set(sp.x, (sp.y || 0) + (sp.kind === 'vaultsafe' ? 1.62 : sp.kind === 'filecab' ? 1.55 : sp.kind === 'drawer' ? 0.95 : sp.kind === 'corpse' ? 0.72 : 1.15), sp.z); this.scene.add(mk);
    c.marker = mk;
    this.containers.push(c);
    return c;
  }
  // v4.23：运行期追加一个搜刮点（T 产业楼里的黑帮补给柜等；同 id 已存在则跳过）
  addSpot(sp) {
    if (!sp || !sp.id) return null;
    const ex = this.containers.find(c => c.id === sp.id); if (ex) return ex;
    const c = this._mkContainer(sp);
    if (sp.kind === 'medcab' || sp.kind === 'toolbox' || sp.kind === 'safe') c.meta = { ...c.meta, name: sp.name || c.meta.name };
    if (sp.name) c.meta = { ...c.meta, name: sp.name };
    return c;
  }
  _pv(id) { return itemView(id, this.player && this.player.team); }

  /* ───────────── v2.2：NPC 尸体容器（击杀 → 可搜刮；90 秒后消失） ───────────── */
  addCorpse(r, role = '路人', region = 'inner') {
    if (!r) return null;
    this._corpseSeq = (this._corpseSeq || 0) + 1;
    const rid = 'corpse_' + this._corpseSeq;
    const meta = { ...CONTAINER_META.corpse, name: `尸体 · ${role}（${REGION_LABEL[region] || '岛上'}）`, hint: '按 F 搜刮随身装备 · 120 秒后消失' };
    const c = {
      // v2.5：地上尸体的 y 夹到 ≥0.02；地下（B1 -4 / B2 -10 / B3 -16 / B4 -22）保留负值（+0.02 防贴地闪烁）
      id: rid, kind: 'corpse', region, role, x: r.x, z: r.z, y: ((r.y || 0) > -0.5 ? Math.max(0.02, r.y || 0) : (r.y || 0) + 0.02), yaw: Math.random() * 6.28,
      meta, items: null, opened: false, respawnAt: 0, corpse: true, expires: this.t + 120, mesh: null, marker: null, rad: 0, phase: Math.random() * 6.28, anim: { open: 0, target: 0 },
    };
    // 预生成掉落（方便测试断言：kind=corpse 且物品非空）
    c.items = rollLoot('corpse', 3, region, role);
    c.mesh = this._buildContainerMesh('corpse');
    c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.y = c.yaw;
    this.scene.add(c.mesh);
    const mk = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: CONTAINER_META.corpse.mark, transparent: true, opacity: 0.85 }));
    mk.position.set(c.x, c.y + 0.72, c.z); this.scene.add(mk); c.marker = mk;
    this.containers.push(c);
    if (this.containers.length > 300) this._pruneCorpses();   // 尸体太多 → 清最早的
    return c;
  }
  _pruneCorpses(keep = 20) {
    const list = this.containers.filter(c => c.corpse && c !== this.lootOpen);
    while (list.length > keep) this._removeCorpse(list.shift());
  }
  _removeCorpse(c) {
    const i = this.containers.indexOf(c); if (i >= 0) this.containers.splice(i, 1);
    if (c.mesh) { this.scene.remove(c.mesh); }
    if (c.marker) this.scene.remove(c.marker);
    if (this.nearContainer === c) this.nearContainer = null;
  }

  /* ═════════════ v2.3：联机共享容器（全服统一：内容一致 · 拿一件少一件 · 局内搜空不恢复，只有新一局开始才重置）═════════════ */
  setNet(send, room, lootRound = 0) {
    this.netSend = send || null; this.roomKey = room || ''; this.shared = !!send;
    this.lootRound = lootRound | 0;        // v2.3：本局局号 —— 进掉落 seed，新一局 → 换一批物资
    if (!this.shared) { this.netLoot = {}; this.lootRound = 0; }
  }
  onLootReset(m) {   // v2.3：一局完整结束后（新一局开始）→ 房间内所有共享容器清空重来；局内搜空就一直空着（不随时间恢复）
    this.netLoot = {};
    if (m && m.round !== undefined) this.lootRound = m.round | 0;
    for (const c of this.containers) {
      if (!c.id || c.corpse || c.netBox || c.preset) continue;
      c.shared = true; c.items = null; c.opened = false; c.sharedEp = undefined; c.respawnAt = 0;
    }
    if (this.lootOpen && this.lootOpen.id && !this.lootOpen.netBox && !this.lootOpen.corpse) this.renderLoot();
  }
  _seedRng(str) {   // 确定性 PRNG（FNV-1a 哈希 + mulberry32）
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    _rng = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  _rollShared(c, ep) {
    this._seedRng(`${this.roomKey}|${c.id}|${this.lootRound || 1}|${ep}`);
    try {
      const n = 2 + Math.floor(_rng() * 3);
      const out = rollLoot(c.kind, n, c.region, c.role);
      return this._withBadge(c, out, this.lootRound || 1);
    } finally { _rng = Math.random; }
  }
  // v3.5：重要武器箱 → 按「箱号 + 局号」确定性塞入 1 枚徽章（全服统一；6 个箱子互不重复 → 一局全图最多 6 枚）
  _withBadge(c, items, round) {
    if (!c || c.kind !== 'weaponcase') return items;
    const bid = badgeIdForCase(c.id, round);
    if (!bid || !CHARM_MAP[bid]) return items;
    if (!items.some(x => x.id === bid)) items.unshift({ id: bid, n: 1 });
    return items;
  }
  _applyLootRecord(c, rec) {
    c.shared = true; c.sharedEp = rec.ep | 0;
    c.items = (rec.items || []).map(x => ({ ...x }));
    c.opened = c.items.length === 0; c.respawnAt = 0;      // v2.3：搜空就一直空着，直到新一局开始才恢复（没有时间刷新）
    if (this.lootOpen === c) this.renderLoot();
  }
  applyLootWelcome(loot) {     // welcome 下发：全房间当前的共享容器状态
    this.netLoot = {};
    for (const cid in (loot || {})) this.netLoot[cid] = loot[cid];
    for (const c of this.containers) {
      if (c.id && this.netLoot[c.id] && !c.corpse && !c.netBox) this._applyLootRecord(c, this.netLoot[c.id]);
    }
  }
  onNetLoot(m) {               // 别人拿走了 / 新一轮刷新 → 服务器广播，本机跟着改
    if (!m || !m.cid) return;
    const rec = { items: m.items || [], ep: m.ep | 0, t: m.ts || m.t || Date.now() };
    this.netLoot[m.cid] = rec;
    const c = this.containers.find(x => x.id === m.cid && !x.corpse && !x.netBox);
    if (c) this._applyLootRecord(c, rec);
  }
  _pushLoot(c) {               // 本机从共享容器里拿走 → 上报（服务器校验单调性后广播给全房间）
    if (!this.shared || !this.netSend || !c.id) return;
    const items = (c.items || []).map(x => ({ id: x.id, n: x.n }));
    const ep = c.sharedEp || 0;
    this.netLoot[c.id] = { items, ep, t: Date.now() };
    this.netSend({ t: 'lootState', cid: c.id, items, ep });
  }
  _openShared(c) {             // 共享容器首次打开 / 刷新后重新打开：确定性掉落（全服一致）
    c.shared = true;           // v2.3 修复：第一个打开的人也要打上共享标记（否则标题没有「全服共享」、搜空后不会进入 180s 刷新）
    const prev = this.netLoot[c.id];
    let ep = 0;
    if (prev && prev.ep !== undefined) ep = (!prev.items || !prev.items.length) ? prev.ep + 1 : prev.ep;
    const items = this._rollShared(c, ep);
    this.netLoot[c.id] = { items, ep, t: Date.now() };
    c.sharedEp = ep;
    if (this.netSend) this.netSend({ t: 'lootState', cid: c.id, items, ep });
    c.items = items.map(x => ({ ...x }));
    if (!c.items.length) c.opened = true;
  }
  _afterTake(c, id, n) {       // 拿取成功后的网络上报（死亡盒 / 共享容器）
    if (!this.shared) return;
    if (c.netBox) { if (this.netSend) this.netSend({ t: 'boxTake', id: c.netBox, item: id, n }); return; }
    if (c.id && !c.corpse && !c.preset) this._pushLoot(c);
  }

  /* ═════════════ v2.3：死亡掉落盒（装着死者背包；摸完才消失，没摸完一直留在原地）═════════════ */
  addNetBox(m) {               // 服务器广播新盒子（联机）
    if (!m || !m.id) return null;
    const ex = this.containers.find(c => c.netBox === m.id);
    if (ex) { ex.items = (m.items || []).map(x => ({ ...x })); if (this.lootOpen === ex) this.renderLoot(); return ex; }
    const meta = { ...CONTAINER_META.deathbox, name: `死亡盒 · ${m.owner || '玩家'}` };
    const c = {
      id: 'netbox_' + m.id, kind: 'deathbox', netBox: m.id, region: 'inner', shared: true,
      x: +m.x || 0, y: ((+m.y || 0) > -0.5 ? Math.max(0.02, +m.y || 0) : (+m.y || 0) + 0.02), z: +m.z || 0, yaw: +m.yaw || 0,
      meta, items: (m.items || []).map(x => ({ ...x })), opened: false, respawnAt: 0, preset: true,
      mesh: null, marker: null, rad: 0, phase: Math.random() * 6.28, anim: { open: 0, target: 0 },
    };
    c.mesh = this._buildContainerMesh('deathbox');
    c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.y = c.yaw; this.scene.add(c.mesh);
    const mk = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: CONTAINER_META.deathbox.mark, transparent: true, opacity: 0.9 }));
    mk.position.set(c.x, c.y + 0.95, c.z); this.scene.add(mk); c.marker = mk;
    this.containers.push(c);
    return c;
  }
  _removeNetBox(c) {
    const i = this.containers.indexOf(c); if (i >= 0) this.containers.splice(i, 1);
    if (c.mesh) this.scene.remove(c.mesh);
    if (c.marker) this.scene.remove(c.marker);
    if (this.nearContainer === c) this.nearContainer = null;
    if (this.lootOpen === c) this.closeLoot(true);
  }
  onNetBox(m) {                // 服务器广播盒子变化：add / take / clear
    if (!m) return;
    if (m.act === 'add') { this.addNetBox(m); return; }
    if (m.act === 'clear') { for (const c of this.containers.filter(c => c.netBox)) this._removeNetBox(c); return; }
    if (m.act === 'take') {
      const c = this.containers.find(x => x.netBox === m.id); if (!c) return;
      c.items = (m.items || []).map(x => ({ ...x }));
      if (this.lootOpen === c) this.renderLoot();
      if (m.gone && c.items.length === 0) { this.hud.notify('死亡盒被摸空了 · 盒子消失', ''); this._removeNetBox(c); }
    }
  }
  // 单机自己死亡 → 本地掉一个盒子（无服务器）
  addLocalDeathBox(x, y, z, items, owner = '你') {
    const list = (items || []).filter(it => it && it.n > 0).map(it => ({ id: it.id, n: it.n }));
    if (!list.length) return null;
    this._localBoxSeq = (this._localBoxSeq || 0) + 1;
    return this.addNetBox({ id: 'local' + this._localBoxSeq, x, y, z, yaw: Math.random() * 6.28, items: list, owner });
  }

  _tex(draw, w = 128, h = 128) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  _cm(color, rough = 0.6, metal = 0.4, extra = {}) {
    this._cmCache = this._cmCache || new Map();
    const k = color + '|' + rough + '|' + metal + '|' + JSON.stringify(extra);
    if (this._cmCache.has(k)) return this._cmCache.get(k);
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    this._cmCache.set(k, m); return m;
  }
  _lblMat(key, txt, bg, fg, w = 256, h = 96, fs = 40) {
    this._lblCache = this._lblCache || new Map();
    if (this._lblCache.has(key)) return this._lblCache.get(key);
    const t = this._tex((x) => {
      x.fillStyle = bg; x.fillRect(0, 0, w, h);
      if (!bg.startsWith('rgba(0')) { x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(5, 5, w - 10, h - 10); }
      x.fillStyle = fg; x.font = `bold ${fs}px "Microsoft YaHei", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = txt.split('\n'); lines.forEach((ln, i) => x.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
    }, w, h);
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: bg.startsWith('rgba(0'), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 });
    this._lblCache.set(key, m); return m;
  }
_buildContainerMesh(kind) {
    const g = new THREE.Group();
    const parts = {};                     // v1.7：可动部件（盖子 / 门 / 抽屉 / 转盘 / 手轮）
    const add = (par, m) => { par.add(m); return m; };
    const C = (c, r, m, e) => this._cm(c, r, m, e);
    const rb = (par, w, h, d, rad, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 3) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(rad, w * 0.48, h * 0.48, d * 0.48)), mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; return add(par, m);
    };
    const cy = (par, rt, rbm, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rbm, h, seg), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; return add(par, m);
    };
    const label = (par, mat, w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; return add(par, m); };
    const grp = (par, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); par.add(q); return q; };
    const steel = C(0x9aa2ab, 0.3, 0.9), steelD = C(0x30363e, 0.42, 0.85), black = C(0x16181c, 0.75, 0.2);
    const darkIn = C(0x0b0d10, 0.95, 0.1);
    if (kind === 'military') {
      const olive = C(0x3d4a35, 0.72, 0.25), oliveD = C(0x2a3325, 0.7, 0.3), yel = C(0xe0b431, 0.5, 0.35);
      rb(g, 0.92, 0.5, 0.62, 0.035, olive, 0, 0.29, 0);                                 // 箱体
      rb(g, 0.86, 0.02, 0.56, 0.01, darkIn, 0, 0.535, 0);                               // 箱口（里面）
      rb(g, 0.93, 0.055, 0.635, 0.012, yel, 0, 0.455, 0);                                // 黄色识别条
      for (const sx of [-0.33, 0.33]) { rb(g, 0.07, 0.54, 0.645, 0.015, oliveD, sx, 0.32, 0); rb(g, 0.085, 0.05, 0.66, 0.012, steelD, sx, 0.5, 0, 0, 0, 0); }
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.26, 0.26]) rb(g, 0.075, 0.075, 0.06, 0.012, steelD, sx, 0.045, sz);   // 包角/脚
      for (const sx of [-0.46, 0.46]) rb(g, 0.03, 0.09, 0.16, 0.012, black, sx, 0.38, 0);   // 侧提手座
      for (const sz of [-1, 1]) label(g, this._lblMat('mil', '军需物资\nAMMO · 5.56', '#c9b98a', '#2b3226', 256, 110, 38), 0.5, 0.215, 0.2, 0.29, sz * 0.315, sz < 0 ? Math.PI : 0);
      // —— 可动：箱盖（铰链在后沿 z=-0.325, y=0.56）——
      const lid = grp(g, 0, 0.56, -0.325); parts.lid = { g: lid, axis: 'x', to: -1.85 };
      rb(lid, 0.95, 0.1, 0.65, 0.035, oliveD, 0, 0, 0.325);
      for (const sx of [-0.33, 0.33]) rb(lid, 0.05, 0.08, 0.03, 0.008, steel, sx, -0.04, 0.655);     // 搭扣
      for (const s of [-1, 1]) rb(lid, 0.05, 0.045, 0.12, 0.015, black, 0, 0.055, 0.325 + s * 0.16);   // 提手
      for (const sx of [-0.36, 0.36]) cy(lid, 0.02, 0.02, 0.2, steelD, sx, 0.065, 0.325, 0, 0, Math.PI / 2);
    } else if (kind === 'medcab') {
      const white = C(0xe4e9ec, 0.42, 0.2), grey = C(0xc4cbd0, 0.45, 0.25), red = C(0xd0352d, 0.45, 0.15, { emissive: 0x3a0a08, emissiveIntensity: 0.4 });
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.14, 0.14]) cy(g, 0.025, 0.03, 0.09, steelD, sx, 0.045, sz);   // 4 条腿
      rb(g, 0.8, 1.02, 0.42, 0.035, white, 0, 0.6, 0);                                    // 白柜
      rb(g, 0.68, 0.84, 0.02, 0.008, darkIn, 0, 0.66, 0.2);                               // 柜内（开门后可见）
      for (const yy of [0.34, 0.58, 0.82]) rb(g, 0.64, 0.02, 0.06, 0.006, grey, 0, yy, 0.21);   // 层板
      rb(g, 0.84, 0.06, 0.46, 0.02, grey, 0, 1.13, 0);                                    // 顶沿
      rb(g, 0.34, 0.12, 0.22, 0.025, white, 0.14, 1.22, 0);                               // 顶部药盒
      rb(g, 0.36, 0.03, 0.24, 0.01, red, 0.14, 1.29, 0);                                  // 药盒红盖
      for (const sx of [-0.405, 0.405]) for (const yy of [0.35, 0.8]) rb(g, 0.035, 0.1, 0.05, 0.01, grey, sx, yy, 0.205);   // 铰链
      label(g, this._lblMat('med', '急救柜\nFIRST AID', '#e9eef1', '#b62a24', 256, 96, 36), 0.42, 0.16, 0, 1.13, 0.232);
      rb(g, 0.7, 0.02, 0.34, 0.008, grey, 0, 0.105, 0);                                    // 底板
      // —— 可动：左右两扇门（铰链在两侧 x=∓0.4, z=0.215）——
      const dl = grp(g, -0.4, 0.72, 0.215); parts.doorL = { g: dl, axis: 'y', to: -1.8 };
      rb(dl, 0.39, 0.6, 0.03, 0.012, white, 0.2, 0, 0);
      rb(dl, 0.024, 0.16, 0.03, 0.008, steel, 0.085, 0, 0.024);
      rb(dl, 0.24, 0.07, 0.014, 0.004, red, 0.2, 0.2, 0.02); rb(dl, 0.07, 0.24, 0.014, 0.004, red, 0.2, 0.2, 0.02);   // 红十字
      const dr = grp(g, 0.4, 0.72, 0.215); parts.doorR = { g: dr, axis: 'y', to: 1.8 };
      rb(dr, 0.39, 0.6, 0.03, 0.012, white, -0.2, 0, 0);
      rb(dr, 0.024, 0.16, 0.03, 0.008, steel, -0.085, 0, 0.024);
    } else if (kind === 'toolbox') {
      const redc = C(0xc23a2e, 0.42, 0.5), redD = C(0x9b2c22, 0.42, 0.55);
      rb(g, 0.86, 0.38, 0.46, 0.03, redc, 0, 0.2, 0);
      rb(g, 0.78, 0.02, 0.38, 0.006, darkIn, 0, 0.385, 0);                                 // 箱口
      for (const sx of [-0.33, 0.33]) rb(g, 0.04, 0.04, 0.05, 0.01, steelD, sx, 0.02, 0.18);
      label(g, this._lblMat('tool', 'TOOLS\n工具', '#e8e2d2', '#3a3a3a', 200, 110, 36), 0.32, 0.18, 0, 0.2, 0.2315);
      // —— 可动：上盖（铰链在后沿 z=-0.24, y=0.43）——
      const lid = grp(g, 0, 0.43, -0.24); parts.lid = { g: lid, axis: 'x', to: -1.95 };
      rb(lid, 0.88, 0.1, 0.48, 0.03, redD, 0, 0, 0.24);
      rb(lid, 0.9, 0.035, 0.5, 0.012, redD, 0, -0.045, 0.24);
      for (const sx of [-0.3, 0.3]) { rb(lid, 0.09, 0.1, 0.035, 0.012, steel, sx, -0.07, 0.475); rb(lid, 0.05, 0.05, 0.03, 0.01, steelD, sx, -0.07, 0.495); }
      for (const sx of [-0.34, 0.34]) rb(lid, 0.05, 0.06, 0.05, 0.012, steelD, sx, 0.07, 0.24);
      cy(lid, 0.024, 0.024, 0.6, black, 0, 0.105, 0.24, 0, 0, Math.PI / 2, 12);
    } else if (kind === 'safe') {
      const body = C(0x3a4049, 0.36, 0.85), door = C(0x2d333b, 0.3, 0.9), trimG = C(0xd6b24a, 0.32, 0.9, { emissive: 0x3a2c08, emissiveIntensity: 0.35 });
      rb(g, 0.72, 0.66, 0.7, 0.03, body, 0, 0.39, 0);                                     // 箱体
      rb(g, 0.6, 0.54, 0.03, 0.008, darkIn, 0, 0.4, 0.335);                               // 柜内
      rb(g, 0.56, 0.03, 0.22, 0.008, steelD, 0, 0.5, 0.25);                               // 内隔板
      rb(g, 0.76, 0.07, 0.74, 0.02, door, 0, 0.74, 0);                                    // 顶盖
      for (const yy of [0.24, 0.56]) cy(g, 0.03, 0.03, 0.2, steelD, -0.3, yy, 0.37, 0, 0, 0, 12);   // 门铰链
      for (const sx of [-0.28, 0.28]) for (const sz of [-0.28, 0.28]) cy(g, 0.04, 0.045, 0.07, black, sx, 0.035, sz);
      // —— 可动：柜门（铰链在左侧 x=-0.3, z=0.36）+ 转盘（自转）——
      const dg = grp(g, -0.3, 0.4, 0.36); parts.doorL = { g: dg, axis: 'y', to: -1.75 };
      rb(dg, 0.6, 0.58, 0.05, 0.015, door, 0.32, 0, 0);                                   // 门板
      rb(dg, 0.63, 0.61, 0.02, 0.008, trimG, 0.32, 0, -0.015);                            // 金色门框线
      for (const sx of [-0.24, 0.28]) for (const yy of [0.16, 0.64]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), steel); b.position.set(sx + 0.31, yy - 0.4, 0.03); dg.add(b); }
      cy(dg, 0.03, 0.03, 0.035, steel, 0.49, 0.02, 0.05, Math.PI / 2, 0, 0, 12);          // 把手轴
      cy(dg, 0.022, 0.022, 0.3, steel, 0.49, 0.02, 0.08, 0, 0, 0, 12);                    // 把手立杆
      for (const s of [-1, 1]) cy(dg, 0.02, 0.02, 0.14, steel, 0.49, 0.02 + s * 0.13, 0.08, 0, 0, Math.PI / 2, 12);
      const dialG = grp(dg, 0.24, 0.07, 0.045); parts.dial = { g: dialG, axis: 'z', to: Math.PI * 6 };
      cy(dialG, 0.085, 0.085, 0.05, steel, 0, 0, 0, Math.PI / 2, 0, 0, 20);
      cy(dialG, 0.035, 0.045, 0.03, steelD, 0, 0, 0.035, Math.PI / 2, 0, 0, 12);
      rb(dialG, 0.016, 0.03, 0.02, 0.004, C(0xe6e9ee, 0.3, 0.8), 0, 0.055, 0.03);          // 旋钮指针
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; rb(dg, 0.008, 0.018, 0.008, 0.002, C(0xe6e9ee, 0.3, 0.8), 0.24 + Math.cos(a) * 0.095, 0.07 + Math.sin(a) * 0.095, 0.072, 0, 0, 0, 1); }   // 刻度
      label(dg, this._lblMat('safe', 'OI 保险箱', '#22262c', '#d6b24a', 256, 64, 34), 0.34, 0.085, 0.3, 0.305, 0.03);
    } else if (kind === 'vaultsafe') {
      // 金库大保险柜：厚重钢柜 + 圆形金库门 + 五辐手轮 + 转盘 + 金色包边
      const body = C(0x2e343d, 0.38, 0.85), doorM = C(0x4a525d, 0.28, 0.92), gold = C(0xd6b24a, 0.3, 0.92, { emissive: 0x3a2c08, emissiveIntensity: 0.4 });
      rb(g, 1.24, 1.22, 0.96, 0.05, body, 0, 0.68, 0);                                    // 柜体
      rb(g, 1.3, 0.09, 1.02, 0.025, doorM, 0, 1.31, 0);                                  // 顶板
      rb(g, 1.28, 0.07, 1.0, 0.02, black, 0, 0.06, 0);                                   // 底座
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.4, 0.4]) cy(g, 0.05, 0.055, 0.07, black, sx, 0.035, sz);
      for (const sx of [-0.52, 0.52]) { rb(g, 0.16, 0.22, 0.08, 0.02, steelD, sx, 0.36, 0.54); rb(g, 0.16, 0.22, 0.08, 0.02, steelD, sx, 1.02, 0.54); }   // 门铰
      // 柜内：开门后可见的暗仓 + 金条架 + 金条 / 现金砖
      rb(g, 1.0, 1.02, 0.04, 0.01, darkIn, 0, 0.69, 0.46);
      for (const yy of [0.36, 0.69, 1.02]) { rb(g, 0.92, 0.03, 0.26, 0.006, steelD, 0, yy, 0.3); for (let i = 0; i < 3; i++) rb(g, 0.16, 0.07, 0.09, 0.012, gold, -0.28 + i * 0.28, yy + 0.05, 0.28 + (i % 2) * 0.04); }
      // —— 可动：圆形金库门（铰链在最左侧 x=-0.56, z=0.52）——
      const dg = grp(g, -0.56, 0.69, 0.52); parts.doorL = { g: dg, axis: 'y', to: -1.78 };
      rb(dg, 1.06, 1.06, 0.06, 0.02, doorM, 0.56, 0, -0.02);                             // 外面板
      rb(dg, 1.12, 0.03, 0.02, 0.008, gold, 0.56, 0.535, 0); rb(dg, 1.12, 0.03, 0.02, 0.008, gold, 0.56, -0.535, 0);   // 上下金线
      for (const dx of [0.02, 1.1]) rb(dg, 0.03, 1.06, 0.02, 0.008, gold, dx, 0, 0);
      rb(dg, 0.86, 0.94, 0.03, 0.012, body, 0.56, 0, 0.015);                             // 门板内陷
      cy(dg, 0.34, 0.34, 0.08, doorM, 0.58, 0, 0.045, Math.PI / 2, 0, 0, 32);            // 圆形金库门
      cy(dg, 0.31, 0.31, 0.02, body, 0.58, 0, 0.087, Math.PI / 2, 0, 0, 32);
      const wheelG = grp(dg, 0.58, 0.03, 0.14); parts.wheel = { g: wheelG, axis: 'z', to: Math.PI * 4 };
      cy(wheelG, 0.05, 0.05, 0.12, steel, 0, 0, -0.04, Math.PI / 2, 0, 0, 16);           // 手轮轴
      const hw = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.026, 8, 26), steel); hw.castShadow = true; wheelG.add(hw);
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.3; cy(wheelG, 0.02, 0.02, 0.2, steel, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0, 0, 0, a + Math.PI / 2, 10); }
      cy(wheelG, 0.055, 0.055, 0.06, steel, 0, 0, 0.02, Math.PI / 2, 0, 0, 16);
      const dialG = grp(dg, 0.3, 0.37, 0.09); parts.dial = { g: dialG, axis: 'z', to: Math.PI * 8 };
      cy(dialG, 0.1, 0.1, 0.05, gold, 0, 0, 0, Math.PI / 2, 0, 0, 22);                   // 金转盘
      cy(dialG, 0.04, 0.055, 0.04, steelD, 0, 0, 0.04, Math.PI / 2, 0, 0, 12);
      rb(dialG, 0.02, 0.04, 0.02, 0.004, C(0xe6e9ee, 0.3, 0.8), 0, 0.07, 0.03);
      label(dg, this._lblMat('vault', '金库 · VAULT', '#1d2127', '#e2bf5a', 300, 60, 36), 0.6, 0.12, 0.56, 0.51, 0.025);
    } else if (kind === 'weaponcase') {
      // v3.5 重要武器箱：金边黑钢军械箱 + 两条金色箍带 + 4 搭扣 + 双提手 + 顶部金色徽章浮雕 + 可掀开的箱盖
      const body = C(0x232a33, 0.42, 0.82), bodyD = C(0x161b21, 0.45, 0.85), gold = C(0xe2b93f, 0.3, 0.92, { emissive: 0x4a3608, emissiveIntensity: 0.55 });
      const goldD = C(0xb48d22, 0.35, 0.9, { emissive: 0x2e2104, emissiveIntensity: 0.4 });
      rb(g, 1.16, 0.52, 0.66, 0.045, body, 0, 0.3, 0);                              // 箱体（更宽更长：装军械）
      rb(g, 1.08, 0.02, 0.58, 0.01, darkIn, 0, 0.555, 0);                           // 箱口
      for (const sx of [-0.42, 0.42]) rb(g, 0.05, 0.55, 0.68, 0.014, gold, sx, 0.3, 0);   // 两条金色箍带
      for (const sx of [-0.58, 0.58]) { rb(g, 0.06, 0.3, 0.3, 0.02, bodyD, sx, 0.3, 0); }   // 两端护角
      for (const sx of [-0.48, -0.16, 0.16, 0.48]) { rb(g, 0.085, 0.13, 0.045, 0.012, goldD, sx, 0.44, 0.335); rb(g, 0.05, 0.07, 0.03, 0.008, steelD, sx, 0.44, 0.36); }   // 四个搭扣
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.24, 0.24]) cy(g, 0.05, 0.05, 0.07, black, sx, 0.035, sz, Math.PI / 2, 0, 0, 12);   // 防撞轮脚
      // 顶部徽章浮雕（八角金盘 + 中心红宝石）
      cy(g, 0.12, 0.13, 0.03, gold, 0, 0.6, 0.02, 0, 0, 0, 8);
      cy(g, 0.07, 0.075, 0.04, C(0xc8323c, 0.3, 0.5, { emissive: 0x5a0c10, emissiveIntensity: 0.7 }), 0, 0.625, 0.02, 0, 0, 0, 12);
      for (const sz of [-1, 1]) label(g, this._lblMat('wcase', '重要武器\nARMORY · CHARM', '#f4d77a', '#171b21', 280, 110, 38), 0.56, 0.22, 0.2, 0.32, sz * 0.335, sz < 0 ? Math.PI : 0);
      // —— 可动：箱盖（铰链在后沿 z=-0.345, y=0.58）——
      const lid = grp(g, 0, 0.58, -0.345); parts.lid = { g: lid, axis: 'x', to: -1.85 };
      rb(lid, 1.19, 0.11, 0.7, 0.04, bodyD, 0, 0.02, 0.345);
      rb(lid, 1.21, 0.03, 0.08, 0.01, gold, 0, 0.085, 0.345);
      for (const sx of [-0.42, 0.42]) rb(lid, 0.055, 0.115, 0.12, 0.012, gold, sx, 0.02, 0.69);
      for (const s of [-1, 1]) rb(lid, 0.07, 0.05, 0.16, 0.015, black, 0, 0.09, 0.345 + s * 0.16);
      for (const sx of [-0.5, 0.5]) cy(lid, 0.022, 0.022, 0.24, steelD, sx, 0.075, 0.345, 0, 0, Math.PI / 2, 12);
    } else if (kind === 'drawer') {
      // v1.7 办公桌下抽屉柜：双抽屉 + 万向轮 + 老板桌上的金属铭牌；上层抽屉可拉出
      const body = C(0x3b4450, 0.5, 0.45), fr = C(0x4d5866, 0.45, 0.5), hd = C(0xc9d2dc, 0.32, 0.85);
      rb(g, 0.5, 0.54, 0.48, 0.02, body, 0, 0.33, 0);
      rb(g, 0.54, 0.03, 0.52, 0.012, fr, 0, 0.6, 0);
      for (const sx of [-0.2, 0.2]) for (const sz of [-0.18, 0.18]) cy(g, 0.03, 0.03, 0.05, black, sx, 0.03, sz, Math.PI / 2, 0, 0, 10);
      rb(g, 0.44, 0.2, 0.03, 0.01, fr, 0, 0.16, 0.245); rb(g, 0.18, 0.022, 0.03, 0.008, hd, 0, 0.16, 0.27);       // 下层抽屉（固定）
      rb(g, 0.42, 0.22, 0.02, 0.006, darkIn, 0, 0.46, 0.22);                        // 上层抽开后的黑洞
      rb(g, 0.36, 0.03, 0.3, 0.006, C(0xe6e2d2, 0.9, 0.0), 0, 0.38, 0.2);            // 里面的文件
      const dr = grp(g, 0, 0.46, 0.25); parts.dr = { g: dr, axis: 'z', to: 0.3 };
      rb(dr, 0.44, 0.2, 0.03, 0.01, fr, 0, 0, 0);
      rb(dr, 0.18, 0.022, 0.03, 0.008, hd, 0, 0, 0.03);
      label(dr, this._lblMat('drawer', 'FILES · 资料', '#e9edf2', '#3a4654', 200, 56, 30), 0.2, 0.055, 0.0, 0.065, 0.017);
    } else if (kind === 'filecab') {
      // v1.7 四层文件柜：钢柜 + 4 个抽屉面板 + 标签槽 + 金属拉手；最上层抽屉可拉出
      const body = C(0x4a5561, 0.48, 0.5), fr = C(0x596573, 0.42, 0.55), hd = C(0xc9d2dc, 0.3, 0.85);
      rb(g, 0.56, 1.3, 0.54, 0.02, body, 0, 0.68, 0);
      rb(g, 0.6, 0.035, 0.58, 0.012, fr, 0, 1.34, 0);
      for (const sx of [-0.22, 0.22]) for (const sz of [-0.2, 0.2]) cy(g, 0.03, 0.03, 0.05, black, sx, 0.025, sz, Math.PI / 2, 0, 0, 10);
      for (let i = 0; i < 3; i++) { const y = 0.3 + i * 0.265; rb(g, 0.5, 0.235, 0.03, 0.01, fr, 0, y, 0.275); rb(g, 0.2, 0.024, 0.03, 0.008, hd, 0, y + 0.03, 0.3); rb(g, 0.12, 0.05, 0.012, 0.004, C(0xe9edf2, 0.85, 0.0), 0, y - 0.05, 0.293); }
      rb(g, 0.44, 0.56, 0.02, 0.006, darkIn, 0, 0.93, 0.2);
      rb(g, 0.36, 0.3, 0.02, 0.006, C(0xe6e2d2, 0.9, 0.0), 0, 0.88, 0.19, 0.25, 0, 0);
      const dr = grp(g, 0, 1.095, 0.28); parts.dr = { g: dr, axis: 'z', to: 0.32 };
      rb(dr, 0.5, 0.25, 0.03, 0.01, fr, 0, 0, 0);
      rb(dr, 0.22, 0.026, 0.03, 0.008, hd, 0, 0.03, 0.03);
      label(dr, this._lblMat('filecab', '档案 · ARCHIVE', '#e9edf2', '#3a4654', 220, 56, 30), 0.22, 0.055, 0, -0.055, 0.017);
    } else if (kind === 'matpile') {
      // v2.0 建材堆：木托盘 + 木板垛 + 混凝土块 + 斜靠的钢板 + 沙袋 + 警示标签
      const pal = C(0x9a7647, 0.82, 0.05), palD = C(0x6e5330, 0.85, 0.05);
      const woodM = C(0xc49a5e, 0.8, 0.04), concM = C(0xb7b2a6, 0.95, 0.02), steelM = C(0x8d97a1, 0.4, 0.75), sandM = C(0xbfae7c, 0.98, 0.0);
      for (const sz of [-0.26, 0, 0.26]) rb(g, 1.7, 0.06, 0.16, 0.012, pal, 0, 0.07, sz);                     // 托盘板
      for (const sx of [-0.72, 0, 0.72]) rb(g, 0.14, 0.07, 0.72, 0.012, palD, sx, 0.035, 0);               // 托盘垫脚
      for (let i = 0; i < 4; i++) rb(g, 1.6, 0.065, 0.34, 0.012, woodM, -0.05, 0.135 + i * 0.072, -0.14 + (i % 2) * 0.04, 0, i % 2 ? 0.04 : -0.03, 0); // 木板垛
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2 - i; j++) rb(g, 0.42, 0.24, 0.34, 0.02, concM, -0.6 + j * 0.44 + i * 0.22, 0.47 + i * 0.245, 0.2);   // 混凝土块
      rb(g, 1.25, 0.05, 0.85, 0.012, steelM, 0.1, 0.5, 0.06, -0.5, 0.1, 0);                                // 斜靠钢板
      rb(g, 1.25, 0.05, 0.85, 0.012, steelM, 0.32, 0.42, 0.0, -0.5, 0.1, 0);                               // 第二张
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.3, 0.3]) cy(g, 0.025, 0.025, 0.03, steelM, sx, 0.56, 0.06 + sz * 0.9, 0, 0, 0, 8);   // 铆钉感
      rb(g, 0.5, 0.2, 0.34, 0.08, sandM, -0.62, 0.2, 0.24);                                                // 一个沙袋
      cy(g, 0.03, 0.03, 1.15, C(0xd8b24a, 0.5, 0.5), 0.82, 0.62, -0.2, 0, 0, 0.18, 8);                    // 警示标杆
      label(g, this._lblMat('matpile', '建材 · MATERIAL', '#ffd27a', '#2a2116', 220, 56, 30), 0.24, 0.06, 0.82, 1.13, -0.2, 0.7);
    } else if (kind === 'corpse') {
      // v2.2 尸体：战术背包（主仓 + 顶包盖可掀开）+ 掉出来的弹匣 / 绷带 / 钥匙卡
      const bag = C(0x3a4534, 0.85, 0.08), bagD = C(0x2a3326, 0.85, 0.08), strap = C(0x1d211b, 0.9, 0.05), mag = C(0x4a4f52, 0.5, 0.6);
      rb(g, 0.62, 0.3, 0.42, 0.05, bag, 0, 0.17, 0);                            // 背包主体（躺在地上）
      rb(g, 0.58, 0.06, 0.14, 0.02, strap, 0, 0.02, 0.14); rb(g, 0.58, 0.06, 0.14, 0.02, strap, 0, 0.02, -0.14);
      rb(g, 0.16, 0.24, 0.12, 0.03, bagD, 0.36, 0.16, 0.06);                   // 侧袋
      rb(g, 0.1, 0.16, 0.07, 0.02, mag, -0.38, 0.09, 0.12, 0, 0.4, 0);          // 掉出来的弹匣
      rb(g, 0.09, 0.16, 0.07, 0.02, mag, -0.34, 0.09, -0.08, 0, -0.5, 0);
      rb(g, 0.2, 0.1, 0.14, 0.03, C(0xe6dfd0, 0.85, 0.02), 0.34, 0.08, -0.14, 0, 0.3, 0);   // 绷带包
      rb(g, 0.06, 0.02, 0.1, 0.005, C(0xd9b53a, 0.4, 0.6), 0.12, 0.325, 0.05, 0, 0.5, 0);   // 金色钥匙卡
      // 可动：顶包盖（铰链在后沿）
      const lid = grp(g, 0, 0.32, -0.21); parts.lid = { g: lid, axis: 'x', to: -1.9 };
      rb(lid, 0.6, 0.07, 0.4, 0.05, bagD, 0, 0.035, 0.21);
      rb(lid, 0.24, 0.03, 0.06, 0.02, strap, 0, 0.075, 0.37);
      label(g, this._lblMat('corpse', '可搜刮', '#ff9d6b', '#2a1c14', 160, 56, 32), 0.26, 0.1, 0, 0.44, 0.11);
    } else if (kind === 'deathbox') {
      // v2.3 死亡掉落盒：带黄色警示条的战术板条箱（盖板可掀开）+ 斜靠的阵亡者铭牌
      const olive = C(0x39412f, 0.72, 0.28), oliveD = C(0x262d20, 0.7, 0.3), amber = C(0xffb93a, 0.45, 0.45, 0x3a2400), steelK = C(0x2c3138, 0.45, 0.85);
      rb(g, 0.86, 0.42, 0.6, 0.04, olive, 0, 0.23, 0);                          // 箱体
      rb(g, 0.8, 0.02, 0.54, 0.01, darkIn, 0, 0.445, 0);                        // 箱口
      rb(g, 0.87, 0.055, 0.61, 0.012, amber, 0, 0.355, 0);                      // 琥珀色警示条（夜里也醒目）
      for (const sx of [-0.31, 0.31]) rb(g, 0.065, 0.46, 0.62, 0.015, oliveD, sx, 0.25, 0);
      for (const sx of [-0.38, 0.38]) for (const sz of [-0.25, 0.25]) rb(g, 0.08, 0.05, 0.08, 0.012, steelK, sx, 0.03, sz);
      rb(g, 0.1, 0.1, 0.03, 0.012, steelK, 0, 0.33, 0.315);                     // 锁扣
      const lid = grp(g, 0, 0.45, -0.3); parts.lid = { g: lid, axis: 'x', to: -1.85 };   // 可动：盖板（铰链在后沿）
      rb(lid, 0.88, 0.07, 0.62, 0.03, oliveD, 0, 0.035, 0.3);
      rb(lid, 0.6, 0.02, 0.1, 0.01, amber, 0, 0.075, 0.42);
      for (const sx of [-0.36, 0.36]) rb(lid, 0.07, 0.035, 0.5, 0.012, steelK, sx, 0.08, 0.3);
      label(g, this._lblMat('deathbox', '死亡掉落\nLOOT BOX', '#ffd27a', '#241a0d', 220, 100, 38), 0.4, 0.18, 0, 0.24, 0.305);
      // 斜靠在箱子旁的铭牌（写着「阵亡者遗物」）
      rb(g, 0.02, 0.2, 0.02, 0.006, steelK, 0.5, 0.12, 0.16, 0, 0, 0.35);
      label(g, this._lblMat('deathbox2', '遗物', '#ffe0a3', '#1d1508', 120, 60, 34), 0.16, 0.09, 0.5, 0.2, 0.17, 0.35);
    } else {
      // 垃圾桶：锥形桶身 + 加强筋 + 桶沿 + 桶盖 + 把手
      const green = C(0x2f6a4f, 0.55, 0.5), greenD = C(0x1f4a36, 0.5, 0.6);
      cy(g, 0.27, 0.23, 0.8, green, 0, 0.41, 0, 0, 0, 0, 20);
      cy(g, 0.24, 0.24, 0.02, darkIn, 0, 0.8, 0, 0, 0, 0, 18);
      for (const yy of [0.12, 0.3, 0.48, 0.66]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.233 + yy * 0.045, 0.014, 6, 22), greenD); t.rotation.x = Math.PI / 2; t.position.y = yy; g.add(t); }
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.03, 8, 24), greenD); rim.rotation.x = Math.PI / 2; rim.position.y = 0.82; rim.castShadow = true; g.add(rim);
      for (const sx of [-0.29, 0.29]) rb(g, 0.035, 0.035, 0.12, 0.012, black, sx, 0.62, 0);  // 侧提手
      label(g, this._lblMat('trash', '可回收', 'rgba(0,0,0,0)', '#e8eef2', 160, 60, 36), 0.26, 0.1, 0, 0.5, 0.262);
      // —— 可动：桶盖（铰链在后沿 z=-0.29, y=0.855）——
      const lid = grp(g, 0, 0.83, -0.29); parts.lid = { g: lid, axis: 'x', to: -2.0 };
      cy(lid, 0.29, 0.26, 0.05, greenD, 0, 0.025, 0.29, 0, 0, 0, 20);                          // 桶盖
      rb(lid, 0.18, 0.035, 0.05, 0.012, black, 0, 0.07, 0.29);                                 // 盖把手
    }
    g.userData.anim = { kind, parts };
    return g;
  }

  /* ───────────── DOM ───────────── */
  _buildDom() {
    const hud = $('hud');
    // 搜索 / 交互提示
    const prompt = document.createElement('div'); prompt.id = 'interact-prompt'; prompt.className = 'hidden';
    prompt.innerHTML = '<kbd>F</kbd><span id="interact-text"></span>';
    hud.appendChild(prompt);
    this.elPrompt = prompt;

    // v1.7：搜索进度（按 F 开始搜索容器，需要时间；移动 / 再按 F 打断）
    const sb = document.createElement('div'); sb.id = 'search-box'; sb.className = 'hidden';
    sb.innerHTML = '<div class="sb-row"><span class="sb-name" id="sb-name"></span><span class="sb-pct" id="sb-pct">0%</span></div><div class="sb-bar"><i id="sb-fill"></i></div><div class="sb-tip" id="sb-tip">搜索中…</div>';
    hud.appendChild(sb);
    this.elSearchBox = sb; this.elSbName = sb.querySelector('#sb-name'); this.elSbPct = sb.querySelector('#sb-pct'); this.elSbFill = sb.querySelector('#sb-fill'); this.elSbTip = sb.querySelector('#sb-tip');

    // 背包（I 打开） + 搜刮（搜箱子时打开）：同一个结构，搜刮时左侧多一列战利品
    const wrap = document.createElement('div'); wrap.id = 'loot-overlay'; wrap.className = 'hidden';
    wrap.innerHTML = `
      <div class="loot-wrap">
        <div class="loot-card loot-side hidden" id="loot-card">
          <div class="lc-head"><span class="lc-title" id="loot-title">军需物资箱</span><span class="lc-sub" id="loot-hint"></span></div>
          <div id="loot-items" class="loot-list"></div>
          <div class="lc-foot"><span class="loot-pick" id="loot-pick"></span><button type="button" class="btn-mini" id="loot-all">全部拿取 (R)</button><button type="button" class="btn-mini" id="loot-close">关闭 (F / ESC)</button></div>
        </div>
        <div class="loot-card inv-side">
          <div class="lc-head"><span class="lc-title">战术背包</span><span class="lc-sub" id="inv-value">总价值 $0</span></div>
          <div id="inv-body" class="inv-body"></div>
          <div class="lc-foot"><span class="lc-sub">点击物品 = 使用 / 装备 · Shift+点击 = 丢弃 · <b>H</b> 快捷治疗</span></div>
        </div>
      </div>`;
    hud.appendChild(wrap);
    this.elWrap = wrap;
    this.elLootCard = wrap.querySelector('#loot-card');
    this.elLootTitle = wrap.querySelector('#loot-title');
    this.elLootHint = wrap.querySelector('#loot-hint');
    this.elLootItems = wrap.querySelector('#loot-items');
    this.elLootAll = wrap.querySelector('#loot-all');
    this.elLootClose = wrap.querySelector('#loot-close');
    this.elLootPick = wrap.querySelector('#loot-pick');
    this.elInvBody = wrap.querySelector('#inv-body');
    this.elInvValue = wrap.querySelector('#inv-value');

    // 点击事件
    this.elInvBody.addEventListener('click', (e) => {
      const t = e.target.closest('.inv-tile'); if (!t || t.classList.contains('empty')) return;
      const ck = t.dataset.c, idx = +t.dataset.i;
      if (e.shiftKey) this.dropAt(ck, idx); else this.useAt(ck, idx);
    });
    this.elLootItems.addEventListener('click', (e) => {
      const b = e.target.closest('.btn-take'); if (!b) return;
      this.takeAt(+b.dataset.i);
    });
    this.elLootAll.addEventListener('click', () => this.takeAll());
    this.elLootClose.addEventListener('click', () => this.closeAll());
  }

  /* ───────────── 每帧：标记旋转 + 最近容器 ───────────── */
  update(dt, t) {
    this.t = t;
    // v1.7：容器开合动画（箱盖翻转 / 柜门旋开 / 抽屉拉出 / 转盘与手轮旋转）
    for (const c of this.containers) {
      const a = c.anim; if (!a || a.open === a.target) continue;
      const sp = a.target > a.open ? 2.4 : 3.2;
      a.open += Math.sign(a.target - a.open) * Math.min(Math.abs(a.target - a.open), dt * sp);
      this._applyContainerAnim(c, a.open);
    }
    if (this.lootOpen && !this.player.alive) this.closeLoot(true);     // v2.3：阵亡即关掉搜刮面板（重生后可再打开）
    if (this.search) this._updateSearch(dt);
    if (this.pick) this._updatePick(dt);
    let near = null, best = 2.6 * 2.6;
    for (const c of this.containers) {
      if (c.corpse && c.expires && t > c.expires && this.lootOpen !== c && this.search?.c !== c) { this._removeCorpse(c); continue; }
      if (c.marker) {
        const on = !c.opened || !!c.preset || c.corpse;
        c.marker.visible = on && this.enabled;
        if (on) { c.marker.position.y = (c.y || 0) + (c.kind === 'vaultsafe' ? 1.6 : c.kind === 'corpse' ? 0.72 : 1.12) + Math.sin(t * 2.2 + c.phase) * 0.08; c.marker.rotation.y = t * 1.5; c.marker.rotation.x = 0.35; }
      }
      if (!this.enabled || c.opened || this.lootOpen || this.search) continue;
      const p = this.player.pos; const dx = c.x - p.x, dz = c.z - p.z; const dy = (c.y || 0) - p.y; if (Math.abs(dy) > 2.4) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; near = c; }
    }
    this.nearContainer = near;
    // 单人模式：普通容器 90 秒后刷新
    if (this.enabled && this.player.solo) {
      const now = performance.now();
      for (const c of this.containers) {
        if (c.opened && !c.preset && c.respawnAt && now >= c.respawnAt) { c.opened = false; c.items = null; c.respawnAt = 0; }
      }
    }
    // v2.3：联机共享容器 —— 局内搜空就一直空着；只有新一局开始（onLootReset）才恢复
  }

  resetPosition() { /* 预留：切换地图时用 */ }

  /* ───────────── 搜刮（v1.7：搜索需要时间 + 开柜 / 拿取可见动作） ───────────── */
  _applyContainerAnim(c, k) {
    const parts = c.mesh && c.mesh.userData.anim && c.mesh.userData.anim.parts; if (!parts) return;
    const e = k * k * (3 - 2 * k);            // smoothstep 缓动
    for (const key in parts) {
      const p = parts[key]; if (!p || !p.g) continue;
      if (key === 'dr') { if (p.z0 === undefined) p.z0 = p.g.position.z; p.g.position.z = p.z0 + p.to * e; }   // 抽屉：沿 z 拉出
      else p.g.rotation[p.axis] = p.to * e;                                                                    // 盖 / 门 / 转盘 / 手轮
    }
  }

  // 开始搜索：需要 searchT 秒；期间双手在箱子里翻找（player.startLootAnim('search')），移动 / 再按 F 会打断
  startSearch(c) {
    if (!c || this.search || this.lootOpen) return;
    if (c.opened && !c.preset) return;
    const boost = (this.player.lootBoostT || 0) > 0;     // v3.1：电子开锁器 → 读条时间减半
    const scv = (this.player.chPass && this.player.chPass.searchMul) || 1;   // v3.5 拾荒徽章：搜刮速度 +35%
    const dur = ((c.meta && c.meta.searchT) || 1.4) * (boost ? 0.5 : 1) / scv;
    this.search = { c, t: 0, dur, x: this.player.pos.x, z: this.player.pos.z, sndNext: 0 };
    this.elSbName.textContent = c.meta.name;
    this.elSbTip.textContent = c.kind === 'safe' || c.kind === 'vaultsafe' ? '正在开锁 / 转动转盘… 保持不动，移动会打断' : '正在翻找… 保持不动，移动 / 再按 F 会打断';
    this.elSearchBox.classList.remove('hidden');
    this._showSearchProgress(0);
    if (this.player.startLootAnim) this.player.startLootAnim('search', dur);
    this.sfx.play('click', { vol: 0.6 });
  }
  _showSearchProgress(k) { this.elSbFill.style.width = Math.round(k * 100) + '%'; this.elSbPct.textContent = Math.round(k * 100) + '%'; }
  cancelSearch(msg) {
    if (!this.search) return;
    this.search = null; this.elSearchBox.classList.add('hidden');
    if (this.player.stopLootAnim) this.player.stopLootAnim();
    if (msg) { this.hud.notify(msg, 'warn'); this.sfx.play('deny', { vol: 0.5 }); }
  }
  _updateSearch(dt) {
    const s = this.search, p = this.player;
    if (!p.alive) { this.cancelSearch(''); return; }
    if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 0.4) { this.cancelSearch('移动打断了搜索'); return; }
    s.t += dt;
    if (s.t >= s.sndNext) { s.sndNext = s.t + 0.26 + Math.random() * 0.22; this.sfx.play('search', { vol: 0.55 }); }   // 翻找沙沙声
    this._showSearchProgress(Math.min(1, s.t / s.dur));
    if (s.t >= s.dur) {
      const c = s.c; this.search = null; this.elSearchBox.classList.add('hidden');
      if (this.player.stopLootAnim) this.player.stopLootAnim();
      this.sfx.play('unlock', { vol: 0.75 });
      c.anim.target = 1;                    // 开盖 / 开门 / 抽屉拉出 / 转盘手轮旋转
      this.openLoot(c);
    }
  }

  openLoot(c) {
    if (!c || (c.opened && !c.preset)) return;
    if (this.shared && this.player.solo === false && c.id && !c.corpse && !c.netBox && !c.preset) {
      // v2.3：联机共享容器 —— 没打开过就用确定性掉落（全服同一份）；别人已拿过则用同步来的剩余清单
      if (!c.items) this._openShared(c);
    } else if (!c.items) {
      c.items = this._withBadge(c, rollLoot(c.kind, 2 + Math.floor(Math.random() * 3), c.region, c.role), 1);   // 2~4 种（按区域加权）；重要武器箱必出 1 枚徽章
    }
    if (!c.items) c.items = [];
    c.anim.target = 1;
    this.lootOpen = c; this.pick = null; this._autoTake = false;
    if (this.elLootPick) this.elLootPick.textContent = '';
    this.elLootCard.classList.remove('hidden');
    this.elWrap.classList.remove('hidden');
    this.elWrap.classList.add('inspect');       // v1.7：两栏贴边，中间露出开着的容器 + 拿取动作
    this.elLootTitle.textContent = c.meta.name + ((c.corpse || c.netBox) ? '' : (REGION_LABEL[c.region] ? ` · ${REGION_LABEL[c.region]}` : '')) + (c.shared && !c.netBox && this.shared ? ' · 全服共享' : '');
    this.elLootHint.textContent = c.meta.hint;
    this.renderLoot(); this.renderInv();
    this.sfx.play('click', { vol: 0.6 });
    this._releasePointer();
  }

  renderLoot() {
    const c = this.lootOpen; if (!c) return;
    const arr = c.items || [];
    if (!arr.length) { this.elLootItems.innerHTML = '<div class="loot-empty">已经空空如也…</div>'; return; }
    this.elLootItems.innerHTML = arr.map((it, i) => {
      const d = ITEMS[it.id]; const r = RARITY[d.rarity]; const pv = this._pv(it.id);
      const picking = this.pick && this.pick.id === it.id;
      return `<div class="loot-row${picking ? ' picking' : ''}${pv.taintShown ? ' taint-t' : ''}" style="--rc:${pv.taintShown ? '#ff5a6e' : r.color}">
        <span class="lr-ico">${pv.ico}</span>
        <span class="lr-name">${esc(pv.name)}<em>${esc(pv.desc || '')}</em></span>
        <span class="lr-tag" style="color:${r.color}">${r.name}</span>
        <span class="lr-n">×${it.n}</span>
        <span class="lr-v">${d.cat === 'badge' ? `<b style="color:#ffd27a">${esc(d.kindLabel || '徽章')}</b>` : '$' + (d.value || 0) * it.n}</span>
        <button type="button" class="btn-take" data-i="${i}"${this.pick ? ' disabled' : ''}>${picking ? '拿取中' : '拿取'}</button>
      </div>`;
    }).join('');
  }

  // 拿取耗时：越稀有越慢（普通 0.32s → 传说 0.9s）；过程有第一人称伸手 → 抓取 → 收回的动画
  _pickDur(id) { const r = (ITEMS[id] && ITEMS[id].rarity) || 'common'; return { common: 0.32, uncommon: 0.42, rare: 0.55, epic: 0.7, legendary: 0.9 }[r] || 0.4; }
  _beginPick(c, it) {
    const scv2 = (this.player.chPass && this.player.chPass.searchMul) || 1;
    this.pick = { id: it.id, n: it.n, t: 0, dur: this._pickDur(it.id) / scv2 };
    if (this.player.startLootAnim) this.player.startLootAnim('grab', this.pick.dur + 0.06, (RARITY[ITEMS[it.id].rarity] || RARITY.common).color);
    this.sfx.play('click', { vol: 0.45 });
    this.renderLoot();
  }
  takeAt(i) {
    const c = this.lootOpen; if (!c || !c.items) return;
    if (this.pick) { this._autoTake = this._autoTake || false; return; }      // 正在拿：忽略连点（全部拿取时继续队列）
    const it = c.items[i]; if (!it) return;
    if (!this.inv.canFit(it.id, 1) && it.n <= 1) { this.hud.notify('背包已满，先清理或扩容', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
    this._autoTake = false;
    this._beginPick(c, it);
  }
  _updatePick(dt) {
    const pk = this.pick, c = this.lootOpen;
    if (!pk || !c || !c.items) { this.pick = null; return; }
    const it = c.items.find(x => x.id === pk.id);
    if (!it) { this.pick = null; return; }
    pk.t += dt;
    const pct = Math.round(Math.min(1, pk.t / pk.dur) * 100);
    if (this.elLootPick) this.elLootPick.textContent = `正在拿取 ${this._pv(pk.id).name}… ${pct}%`;
    const idx = c.items.indexOf(it); const btn = this.elLootItems.querySelector(`.btn-take[data-i="${idx}"]`); if (btn) btn.textContent = pct + '%';
    if (pk.t < pk.dur) return;
    this.pick = null; if (this.elLootPick) this.elLootPick.textContent = '';
    const res = this.inv.add(pk.id, pk.n);
    if (res.added > 0) {
      it.n -= res.added; if (it.n <= 0) c.items.splice(c.items.indexOf(it), 1);
      this.sfx.play('pickup', { vol: 0.75 });
      if (res.left > 0) this.hud.notify('背包空间不足，只拿走了一部分', 'warn');
      this._afterTake(c, pk.id, res.added);          // v2.3：共享容器 / 死亡盒 → 上报服务器同步给全房间
    }
    if (c.netBox && c.items.length === 0 && res.added > 0) {   // 本地已经摸空：等服务器广播 gone 再移除（乐观起见先关面板）
      this.hud.notify('死亡盒已摸空', '');
    }
    this.renderLoot(); this.renderInv();
    if (this._autoTake && this.lootOpen === c && c.items && c.items.length) {
      const nx = c.items[0];
      if (this.inv.canFit(nx.id, 1) || nx.n > 1) { this._beginPick(c, nx); return; }
      this._autoTake = false; this.hud.notify('背包已满，部分物品拿不走', 'warn');
    } else this._autoTake = false;
  }
  takeAll() {
    const c = this.lootOpen; if (!c || !c.items || !c.items.length) return;
    if (this.pick) { this._autoTake = true; return; }
    const nx = c.items[0];
    if (!this.inv.canFit(nx.id, 1) && nx.n <= 1) { this.hud.notify('背包已满，先清理或扩容', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
    this._autoTake = true;
    this._beginPick(c, nx);
  }

  closeLoot(silent) {
    const c = this.lootOpen; if (!c) return;
    this.pick = null; this._autoTake = false; if (this.elLootPick) this.elLootPick.textContent = '';
    const corpseGone = !!c.corpse && (!c.items || c.items.length === 0);
    const netGone = !!c.netBox && (!c.items || c.items.length === 0);
    if (!c.items || c.items.length === 0) {
      const keepArr = (c.preset || c.netBox || (this.shared && c.id && !c.corpse));
      if (!c.preset && !c.corpse && !c.netBox && !(this.shared && c.id)) { c.opened = true; c.respawnAt = performance.now() + 90000; }
      if (this.shared && c.id && !c.corpse && !c.netBox && !c.preset) c.opened = true;   // 共享容器：搜空就一直空着（新一局才恢复）
      c.items = keepArr ? c.items : null;
    }
    c.anim.target = 0;               // 关盖 / 关门 / 把抽屉推回去
    this.lootOpen = null;
    this.elWrap.classList.remove('inspect');
    this.elLootCard.classList.add('hidden');
    if (!this.invOpen) this.elWrap.classList.add('hidden');
    if (corpseGone) this._removeCorpse(c);         // v2.2：尸体被搜空 → 移除
    if (netGone && !this.shared) this._removeNetBox(c);   // 单机死亡盒：摸空即消失
    if (!silent) this.sfx.play('click', { vol: 0.5 });
  }

  /* ───────────── 背包 UI ───────────── */
  toggleInv(force) {
    const open = force === undefined ? !this.invOpen : force;
    if (open === this.invOpen) return;
    this.invOpen = open;
    if (open) { this.elWrap.classList.remove('hidden'); this.renderInv(); this._releasePointer(); this.sfx.play('click', { vol: 0.5 }); }
    else {
      if (this.lootOpen) this.closeLoot(true);
      this.elWrap.classList.add('hidden');
    }
  }

  closeAll() {
    if (this.search) this.cancelSearch('');
    if (this.lootOpen) this.closeLoot(true);
    if (this.invOpen) this.toggleInv(false);
  }

  anyOpen() { return this.invOpen || !!this.lootOpen; }

  _releasePointer() {
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  }

  renderInv() {
    this.elInvValue.textContent = `总价值 $${this.inv.totalValue()} · ${this.inv.countAll()}/${this.inv.capacity()} 格`;
    const html = this._charmBarHtml() + this.inv.containers().map(c => {
      const tiles = c.arr.map((s, i) => {
        if (!s) return '<span class="inv-tile empty"></span>';
        const d = ITEMS[s.id]; const r = RARITY[d.rarity]; const pv = this._pv(s.id);
        const badge = d.cat === 'badge';
        return `<button type="button" class="inv-tile${badge ? ' charm-tile' : ''}${pv.taintShown ? ' taint-t' : ''}" data-c="${c.key}" data-i="${i}" style="--rc:${pv.taintShown ? '#ff5a6e' : (badge ? (CHARM_MAP[s.id] || {}).color || r.color : r.color)}" title="${esc(pv.name)}：${esc(pv.desc || '')}">
          <span class="it-ico">${pv.ico}</span><span class="it-n">${esc(pv.name)}</span>${s.n > 1 ? `<span class="it-c">×${s.n}</span>` : ''}<span class="it-v">${badge ? '点击装上' : '$' + (d.value || 0) * s.n}</span>
        </button>`;
      }).join('');
      return `<div class="inv-sec"><h6>${c.name} <small>${c.arr.filter(Boolean).length}/${c.arr.length}</small></h6><div class="inv-grid">${tiles}</div></div>`;
    }).join('');
    this.elInvBody.innerHTML = html;
    const bar = this.elInvBody.querySelector('#charm-bar');
    if (bar) {
      bar.addEventListener('click', (e) => {
        const slot = e.target.closest('.charm-slot[data-id]'); if (!slot) return;
        const p = this.player;
        if (p && p.unequipCharm) {
          const id = slot.dataset.id;
          if (!this.inv.canFit(id, 1)) { this.hud.notify('背包已满，无法卸下徽章（先腾出一格）', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
          const r = p.unequipCharm(id);
          if (!r.ok) { this.hud.notify(r.why || '无法卸下', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
          this.inv.add(id, 1); this.inv.emit();
          this.sfx.play('click', { vol: 0.7 }); this.hud.notify(r.msg || '已卸下徽章', ''); this.renderInv();
        }
      });
    }
  }

  // v3.5：背包顶部「徽章栏」（v4.7：2 格 · 槽1=G / 槽2=T）—— 点击已装徽章卸下；盒内提示主动技能按键与冷却
  _charmBarHtml() {
    const p = this.player;
    const eq = (p && p.charms) || [];
    const slots = [];
    for (let i = 0; i < MAX_CHARMS; i++) {
      const id = eq[i];
      if (!id || !CHARM_MAP[id]) { slots.push(`<div class="charm-slot empty"><span class="cs-ico">◇</span><span class="cs-name">空槽位</span></div>`); continue; }
      const c = CHARM_MAP[id];
      const cdLeft = p && p.charmCd && p.charmCd[id] > 0 ? p.charmCd[id] : 0;
      const tag = c.kind === 'active' ? `<kbd>${CHARM_SLOT_LABELS[i]}</kbd> 主动 · 蓄力` : '被动属性';
      slots.push(`<button type="button" class="charm-slot${c.kind === 'active' ? ' active' : ''}" data-id="${id}" style="--cc:${c.color}" title="${esc(c.name)}：${esc(c.desc)}（点击卸下）">
        <span class="cs-ico">${c.ico}</span><span class="cs-name">${esc(c.name)}<em>${tag}</em></span>${cdLeft > 0 ? `<span class="cs-cd">${cdLeft.toFixed(0)}s</span>` : ''}
      </button>`);
    }
    const activeHelp = eq.map((id, i) => ({ c: CHARM_MAP[id], k: CHARM_SLOT_LABELS[i] })).filter(x => x.c && x.c.kind === 'active').map(x => `<b style="color:${x.c.color}">[${x.k}]</b> ${esc(x.c.short)}`).join(' · ');
    return `<div class="inv-sec charm-sec"><h6>徽章栏 <small>${eq.length}/${MAX_CHARMS} 枚 · 点徽章装卸 · 被动装上即生效 / 主动按住槽位键（槽1=G · 槽2=T）蓄力松开释放</small></h6>
      <div id="charm-bar" class="charm-bar">${slots.join('')}</div>
      ${activeHelp ? `<div class="charm-help">${activeHelp}</div>` : ''}
      <div class="charm-tips">徽章只在「重要武器箱」里出（一局全图固定 6 枚，金色军械箱，先到先得；新一局刷新）；已佩戴的徽章死亡不会掉落。</div>
    </div>`;
  }

  /* ───────────── 使用 / 丢弃 ───────────── */
  dropAt(ck, idx) {
    const c = this.inv.containers().find(x => x.key === ck); if (!c) return;
    const s = c.arr[idx]; if (!s) return;
    const d = ITEMS[s.id];
    c.arr[idx] = null; this.inv.emit();
    this.hud.notify(`已丢弃 ${d.name} ×${s.n}`, 'warn');
  }

  useAt(ck, idx) {
    const c = this.inv.containers().find(x => x.key === ck); if (!c) return;
    const s = c.arr[idx]; if (!s) return;
    const d = ITEMS[s.id]; const p = this.player;
    if (!p.alive) { this.hud.notify('阵亡状态无法使用物品', 'warn'); return; }

    if (d.cat === 'valuable') { this.hud.notify('贵重物品：在商店「回收出售」里换成现金', ''); return; }

    // v3.5：徽章 → 装上（v4.7：最多 2 枚；已装上的徽章不占背包、死亡也不掉落）
    if (d.cat === 'badge') {
      if (this.lootOpen) { this.hud.notify('先把徽章拿进背包，再打开背包（I）点击装上（徽章槽 2 个）', ''); return; }
      if (p.equipCharm) {
        const r = p.equipCharm(s.id);
        if (!r.ok) { this.hud.notify(r.why || '无法佩戴', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
        c.arr[idx] = null; this.inv.emit(); this.sfx.play('buy', { vol: 0.85 });
        this.hud.notify(r.msg || `已装上 ${d.name}`, 'kill');
        this.renderInv();
      }
      return;
    }

    // v3.1：功能道具（指南针 / 御空锁 / 抓钩 / 隐身 …）→ 交给 player.useFuncItem 结算
    if (d.cat === 'func') {
      const r = (p.useFuncItem ? p.useFuncItem(s.id) : { ok: false, why: '现在无法使用' });
      if (!r.ok) { this.hud.notify(r.why || '现在无法使用', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
      s.n -= 1; if (s.n <= 0) c.arr[idx] = null;
      this.inv.emit();
      if (this.invOpen) this.renderInv();
      if (this.lootOpen) this.renderLoot();
      return;
    }

    if (d.cat === 'gear') {
      if (d.bagAdd) { this.inv.expand('backpack', d.bagAdd); this.hud.notify(`已装备 ${d.name}：背包 +${d.bagAdd} 格`, 'kill'); }
      else if (d.rigAdd) { this.inv.expand('rig', d.rigAdd); this.hud.notify(`已装备 ${d.name}：胸挂 +${d.rigAdd} 格`, 'kill'); }
      c.arr[idx] = null; this.inv.emit(); this.sfx.play('buy', { vol: 0.8 });
      return;
    }

    if (d.cat === 'ammo') {
      const ids = AMMO_WEAPONS[d.ammoType] || [];
      let added = 0;
      for (const key of ['primary', 'secondary']) {
        const w = p.loadout[key]; if (w && ids.includes(w.id)) { w.reserve += d.ammoN; added += d.ammoN; }
      }
      if (!added) { this.hud.notify('没有可以使用这种弹药的武器', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
      s.n -= 1; if (s.n <= 0) c.arr[idx] = null;
      this.inv.emit(); p.syncHudAmmo && p.syncHudAmmo();
      this.hud.notify(`补充了 ${d.ammoN} 发备弹`, 'kill'); this.sfx.play('reload', { vol: 0.7 });
      return;
    }

    // v4.23：毒品（违禁药品）—— 吸食 → 上头窗口，窗口结束前必须续吸，否则戒断
    if (d.cat === 'drug') {
      const r = (p.useDrug ? p.useDrug(d.drug) : { ok: false, why: '现在无法使用' });
      if (!r.ok) { this.hud.notify(r.why || '现在无法使用', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return; }
      s.n -= 1; if (s.n <= 0) c.arr[idx] = null;
      this.inv.emit();
      this.hud.notify(r.wasW ? `💉 ${d.name}：压下了戒断反应，重新上头 ${d.dur} 秒 —— 记得在倒计时内续下一支` : (r.same ? `💉 ${d.name}：续上了，上头窗口重置为 ${d.dur} 秒` : `💉 ${d.name}：上头 ${d.dur} 秒 —— 窗口结束前必须再吸一支，否则戒断`), r.wasW ? 'kill' : 'warn');
      if (this.invOpen) this.renderInv(); if (this.lootOpen) this.renderLoot();
      return;
    }
    // v4.23：掺毒假药 —— 伪装成止痛药（散装）：CT 看不出来，吸下去必中毒 + 戒断；T 阵营显示 ⚠ 标识
    if (d.taint) {
      s.n -= 1; if (s.n <= 0) c.arr[idx] = null;
      this.inv.emit();
      if (p.useDrug) p.useDrug('taint');
      if (p.addStatus) { p.addStatus('poison', 16); p.addStatus('nausea', 25); p.addStatus('withdraw', 25); p.addStatus('stun', 3.2); }
      p.drugW = 25; p.drugWmax = 25; p._wdT = 4;
      if (p.team === 'T') this.hud.notify('☠ 这是 T 自产的掺毒品 —— 明知有毒还是吸了：中毒 + 戒断！', 'warn');
      else this.hud.notify('💊 止痛药（散装）… 味道不对！☠ 中毒 + 戒断（恶心 / 眩晕）', 'warn');
      this.sfx.play('status_bad', { vol: 0.6 });
      if (this.invOpen) this.renderInv(); if (this.lootOpen) this.renderLoot();
      return;
    }
    // v4.23：纳洛酮 —— 清除毒瘾计时与戒断 / 恶心 / 眩晕
    if (d.antiDrug && p.purgeDrug) {
      const had = p.drugT > 0 || p.drugW > 0 || p.hasStatus('withdraw') || p.hasStatus('nausea') || p.hasStatus('stun');
      p.purgeDrug();
      if (had) this.hud.notify('💉 纳洛酮注射液：毒瘾计时与戒断 / 恶心 / 眩晕全部清除', 'kill');
    }
    // 医疗 / 护甲 / 增益
    // v4.0：需要解毒 / 止痛 / 解控时即使满血也能使用
    const needCure = !!(d.cure && p.hasStatus && d.cure.some(id => p.hasStatus(id)));
    const needBuff = !!d.buff || !!d.cureAll;
    if (d.armor && p.armor >= 100) { this.hud.notify('护甲已满', 'warn'); return; }
    if (d.heal && !d.buff && !needCure && !needBuff && p.hp >= 100) { this.hud.notify('生命值已满', 'warn'); return; }
    if (d.heal) { p.applyHeal(d.heal, 0); this.hud.notify(`使用 ${d.name}：+${d.heal} 生命`, 'kill'); }
    // v4.0：解除负面状态
    if (d.cureAll && p.cureDebuffs) { const n = p.cureDebuffs(); if (n) this.hud.notify(`强心针：清除了 ${n} 项负面状态`, 'kill'); }
    else if (d.cure && p.cureStatus) { let n = 0; for (const sid of d.cure) if (p.cureStatus(sid, true)) n++; if (n) { this.hud.notify(`${d.name}：解除 ${n} 项负面状态`, 'kill'); if (p.hud.statusPulse) p.hud.statusPulse('cure'); } }
    if (d.regenT && p.addRegen) p.addRegen(d.regenT);
    if (d.armor) { p.applyHeal(0, d.armor); this.hud.notify(`使用 ${d.name}：护甲 +${d.armor}`, 'kill'); }
    if (d.buff === 'pain') { p.painT = Math.max(p.painT || 0, d.buffT); this.hud.notify(`止痛药生效：${d.buffT} 秒内减伤 30%`, ''); }
    if (d.buff === 'adrenaline') { p.adrenT = Math.max(p.adrenT || 0, d.buffT); this.hud.notify(`肾上腺素生效：${d.buffT} 秒内移速 +25%`, ''); }
    if (d.buff === 'coffee') { p.coffeeT = Math.max(p.coffeeT || 0, d.buffT); this.hud.notify(`罐装咖啡生效：${d.buffT} 秒内移速 +12%`, ''); }
    s.n -= 1; if (s.n <= 0) c.arr[idx] = null;
    this.inv.emit(); this.sfx.play('pickup', { vol: 0.7 });
    if (this.lootOpen) this.renderLoot();
  }

  // v3.1：第一个可用的功能道具（Z 键快捷使用 / 底部提示）
  firstFunc() {
    for (const c of this.inv.containers()) {
      for (let i = 0; i < c.arr.length; i++) { const s = c.arr[i]; if (s && ITEMS[s.id] && ITEMS[s.id].cat === 'func') return { c, i, id: s.id }; }
    }
    return null;
  }
  quickFuncName() { const f = this.firstFunc(); return f ? ITEMS[f.id].name : null; }
  // Z：快捷使用功能道具（按 口袋 → 胸挂 → 背包 顺序取第一个；想用指定的就在背包里点它）
  quickFunc() {
    const p = this.player; if (!p.alive) { this.hud.notify('阵亡状态无法使用道具', 'warn'); return false; }
    const f = this.firstFunc();
    if (!f) { this.hud.notify('没有功能道具：商店「物品道具 → 功能道具」购买，或搜刮箱子 / 保险箱', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return false; }
    this.useAt(f.c.key, f.i);
    return true;
  }

  // H：快捷治疗（优先急救包 → 绷带 → 止痛药）
  quickHeal() {
    const p = this.player; if (!p.alive) return false;
    if (p.hp >= 100 && p.armor < 100) {
      // 满血时自动修甲
      for (const c of this.inv.containers()) { const i = c.arr.findIndex(s => s && s.id === 'armor_plate'); if (i >= 0) { this.useAt(c.key, i); return true; } }
    }
    // v4.0：先按当前负面状态对症下药（解毒剂 / 急救包 / 咖啡 / 肾上腺素）
    if (p.hasStatus) {
      const need = [];
      if (p.hasStatus('stun') || p.hasStatus('knockdown') || p.hasStatus('concuss')) need.push('adrenaline');
      if (p.hasStatus('poison') || p.hasStatus('choked')) need.push('antidote');
      if (p.hasStatus('burn') || p.hasStatus('frost') || p.hasStatus('bleed')) need.push('medkit');
      if (p.hasStatus('frost')) need.push('coffee');
      for (const id of need) for (const c of this.inv.containers()) { const i = c.arr.findIndex(s => s && s.id === id); if (i >= 0) { this.useAt(c.key, i); return true; } }
    }
    for (const id of ['medkit', 'bandage', 'antidote', 'sandwich', 'painkiller', 'coffee', 'energy_drink']) {   // v1.7：加入三明治 / 咖啡 / 能量饮料；v4.0 解毒剂
      for (const c of this.inv.containers()) {
        const i = c.arr.findIndex(s => s && s.id === id);
        if (i >= 0) { this.useAt(c.key, i); return true; }
      }
    }
    this.hud.notify(p.hp >= 100 ? '生命值已满，没有可用的治疗物品' : '没有治疗物品（在商店购买或在城市里搜刮）', 'warn');
    this.sfx.play('deny', { vol: 0.6 });
    return false;
  }

  /* ───────────── 商店：物品购买 / 回收出售 ───────────── */
  canBuyItem(id, player) {
    const d = ITEMS[id]; if (!d || !d.price) return { ok: false, why: '无此商品' };
    if (player.money < d.price) return { ok: false, why: '金钱不足' };
    if (d.cat === 'gear') {
      if (d.bagAdd && this.inv.upgrades.bag > 0) return { ok: false, why: '已装备同款背包' };
      if (d.rigAdd && this.inv.upgrades.rig > 0) return { ok: false, why: '已装备同款胸挂' };
      return { ok: true };
    }
    if (!this.inv.canFit(id, 1)) return { ok: false, why: '背包已满' };
    return { ok: true };
  }

  buyItem(id, player) {
    const c = this.canBuyItem(id, player); if (!c.ok) return c;
    const d = ITEMS[id];
    player.payMoney(d.price);                       // 单人：本地扣钱；多人：发 spend 给服务器
    if (d.cat === 'gear') {
      if (d.bagAdd) this.inv.expand('backpack', d.bagAdd); else if (d.rigAdd) this.inv.expand('rig', d.rigAdd);
    } else this.inv.add(id, 1);
    this.sfx.play('buy', { vol: 0.8 });
    this.hud.notify(`已购买 ${d.name}`, 'kill');
    if (this.invOpen || this.lootOpen) this.renderInv();
    return { ok: true };
  }

  // 商店「物品道具」页
  renderShopItems(el) {
    const cats = [
      ['功能道具（v3.1 · 按 Z 快捷使用 / 背包点击使用）', ['compass', 'sky_lock', 'glider', 'grapple', 'cloak', 'pulse_radar', 'lockpick', 'stim', 'spring_boots', 'aegis']],
      ['医疗 / 护甲', ['bandage', 'medkit', 'antidote', 'painkiller', 'adrenaline', 'armor_plate']],
      ['弹药盒', ['ammo_556', 'ammo_762', 'ammo_9mm', 'ammo_12g']],
      ['装备升级', ['bag_lv2', 'rig_lv2']],
      ['建筑材料（v2.0 · 空地搭掩体）', ['wood_plank', 'sandbag', 'concrete_block', 'steel_plate']],
    ];
    el.innerHTML = cats.map(([title, ids]) => {
      const items = ids.map(id => {
        const d = ITEMS[id]; const r = RARITY[d.rarity];
        return `<button type="button" class="buy-item buy-item-rc" data-item="${id}" style="--rc:${r.color}">
          <span class="bi-name"><i class="bi-ico">${d.ico}</i>${esc(d.name)} <span class="bi-tag" style="color:${r.color}">${r.name}</span></span>
          <span class="bi-sub"><span>${esc(d.desc || '')}</span><span class="bi-price">$${d.price}</span></span>
        </button>`;
      }).join('');
      return `<div class="buy-cat"><h5>${title}</h5><div class="buy-items">${items}</div></div>`;
    }).join('');
  }

  // 出售：背包某一格的整组物品换钱
  sellAt(ckey, idx) {
    const list = this.inv.containers().find(x => x.key === ckey); if (!list) return { ok: false, why: '没有该物品' };
    const s = list.arr[idx]; if (!s) return { ok: false, why: '物品已不存在' };
    const d = ITEMS[s.id]; if (!d) return { ok: false, why: '未知物品' };
    const sellMul = (this.player && this.player.chPass && this.player.chPass.sellMul) || 1;   // v3.5 贪婪徽章：回收价 +30%
    const gain = Math.round((d.value || 0) * s.n * sellMul);
    if (gain <= 0) return { ok: false, why: '该物品无法出售' };
    list.arr[idx] = null; this.inv.emit();
    this.player.earnMoney(gain);
    this.sfx.play('buy', { vol: 0.8 });
    this.hud.notify(`已出售 ${d.name} ×${s.n}，+$${gain}`, 'kill');
    return { ok: true };
  }

  // 商店「回收出售」页
  renderShopSell(el) {
    const list = this.inv.flat().sort((a, b) => (ITEMS[b.id].value || 0) * b.n - (ITEMS[a.id].value || 0) * a.n);
    if (!list.length) { el.innerHTML = '<div class="loot-empty">背包里没有可以出售的物品 —— 去城市里搜刮箱子、保险箱和医疗柜吧</div>'; return; }
    el.innerHTML = `<div class="buy-cat"><h5>背包里的物品（点击「出售」换现金）</h5><div class="sell-list">` + list.map(it => {
      const d = ITEMS[it.id]; const r = RARITY[d.rarity];
      return `<div class="loot-row sell-row" style="--rc:${r.color}">
        <span class="lr-ico">${d.ico}</span>
        <span class="lr-name">${esc(d.name)}<em>${esc(it.cname)} · ${esc(r.name)}</em></span>
        <span class="lr-n">×${it.n}</span>
        <span class="lr-v">${d.cat === 'badge' ? `<b style="color:#ffd27a">${esc(d.kindLabel || '徽章')}</b>` : '$' + (d.value || 0) * it.n}</span>
        <button type="button" class="btn-sell" data-c="${it.ckey}" data-i="${it.idx}">出售 $${(d.value || 0) * it.n}</button>
      </div>`;
    }).join('') + '</div></div>';
  }
}