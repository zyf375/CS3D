// 全部武器数据表 + 第一人称武器模型（程序化几何体拼装）
// 数值参考 CS 系列手感：伤害 / 穿甲 / 射速 / 弹匣 / 备弹 / 换弹 / 后坐力 / 扩散 / 穿墙 / 切枪 / 移速
import * as THREE from 'three';

const R = Math.PI / 180;

export const WEAPONS = {
  /* ------------------------------- 手枪 ------------------------------- */
  glock: {
    slot: 'secondary', type: 'pistol', name: 'Glock-18', cn: '格洛克 18 型', team: 'T', price: 200, killReward: 300,
    damage: 30, armorPen: 0.47, pen: 0.9, headMult: 4, rpm: 400, auto: false, mag: 20, reserve: 120, reload: 2.2, draw: 0.65,
    spread: 0.85, moveSpread: 1.6, airSpread: 5, shotSpread: 0.55, spreadRecover: 7, recoilV: 1.7, recoilH: 0.5, recovery: 8,
    rangeMod: 0.85, speed: 1.0, killTime: 0, sound: 'pistol', model: { style: 'pistol', len: 0.19, color: 0x1d1f22, slide: 0x2c2f33 },
  },
  usp: {
    slot: 'secondary', type: 'pistol', name: 'USP-S', cn: 'USP 消音版', team: 'CT', price: 200, killReward: 300,
    damage: 35, armorPen: 0.505, pen: 1.0, headMult: 4, rpm: 352, auto: false, mag: 12, reserve: 100, reload: 2.2, draw: 0.65,
    spread: 0.7, moveSpread: 1.5, airSpread: 5, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.45, recovery: 8,
    rangeMod: 0.91, speed: 1.0, sound: 'pistol_sd', model: { style: 'pistol', len: 0.20, color: 0x1e2023, slide: 0x2a2d31, silencer: true },
  },
  p250: {
    slot: 'secondary', type: 'pistol', name: 'P250', cn: 'P250', price: 300, killReward: 300,
    damage: 38, armorPen: 0.64, pen: 1.0, headMult: 4, rpm: 400, auto: false, mag: 13, reserve: 78, reload: 2.2, draw: 0.65,
    spread: 0.8, moveSpread: 1.6, airSpread: 5, shotSpread: 0.55, spreadRecover: 7, recoilV: 2.1, recoilH: 0.5, recovery: 8,
    rangeMod: 0.85, speed: 1.0, sound: 'pistol', model: { style: 'pistol', len: 0.18, color: 0x232529, slide: 0xa9adb2 },
  },
  deagle: {
    slot: 'secondary', type: 'pistol', name: 'Desert Eagle', cn: '沙漠之鹰', price: 700, killReward: 300,
    damage: 63, armorPen: 0.93, pen: 1.9, headMult: 4, rpm: 267, auto: false, mag: 7, reserve: 35, reload: 2.2, draw: 0.7,
    spread: 0.55, moveSpread: 2.8, airSpread: 8, shotSpread: 1.7, spreadRecover: 5.5, recoilV: 4.8, recoilH: 1.3, recovery: 6,
    rangeMod: 0.81, speed: 1.0, sound: 'deagle', model: { style: 'pistol', len: 0.25, color: 0x2a2c30, slide: 0xc9ccd1, big: true },
  },
  tec9: {
    slot: 'secondary', type: 'pistol', name: 'Tec-9', cn: 'Tec-9', team: 'T', price: 500, killReward: 300,
    damage: 33, armorPen: 0.905, pen: 1.5, headMult: 4, rpm: 500, auto: true, mag: 18, reserve: 90, reload: 2.0, draw: 0.65,
    spread: 1.1, moveSpread: 1.9, airSpread: 6, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.8, recovery: 8,
    rangeMod: 0.85, speed: 1.0, sound: 'pistol', model: { style: 'pistol', len: 0.22, color: 0x24262a, slide: 0x34373c, magLong: true },
  },

  /* ----------------------------- 冲锋枪 ----------------------------- */
  mp9: {
    slot: 'primary', type: 'smg', name: 'MP9', cn: 'MP9 冲锋枪', team: 'CT', price: 1250, killReward: 600,
    damage: 26, armorPen: 0.60, pen: 1.0, headMult: 4, rpm: 857, auto: true, mag: 30, reserve: 120, reload: 2.1, draw: 0.75,
    spread: 0.5, moveSpread: 1.2, airSpread: 4, shotSpread: 0.35, spreadRecover: 8, recoilV: 1.15, recoilH: 0.65, recovery: 9,
    rangeMod: 0.87, speed: 1.04, sound: 'smg', model: { style: 'smg', len: 0.32, barrel: 0.16, stock: 'none', mag: 'straight', color: 0x25272b },
  },
  mac10: {
    slot: 'primary', type: 'smg', name: 'MAC-10', cn: 'MAC-10 冲锋枪', team: 'T', price: 1050, killReward: 600,
    damage: 29, armorPen: 0.575, pen: 1.0, headMult: 4, rpm: 800, auto: true, mag: 30, reserve: 100, reload: 2.2, draw: 0.75,
    spread: 0.7, moveSpread: 1.1, airSpread: 4, shotSpread: 0.4, spreadRecover: 8, recoilV: 1.3, recoilH: 0.8, recovery: 9,
    rangeMod: 0.84, speed: 1.04, sound: 'smg', model: { style: 'smg', len: 0.26, barrel: 0.10, stock: 'none', mag: 'straight', color: 0x2e3033 },
  },
  mp5: {
    slot: 'primary', type: 'smg', name: 'MP5', cn: 'MP5 冲锋枪', price: 1500, killReward: 600,
    damage: 27, armorPen: 0.625, pen: 1.1, headMult: 4, rpm: 750, auto: true, mag: 30, reserve: 120, reload: 2.3, draw: 0.8,
    spread: 0.45, moveSpread: 1.1, airSpread: 3.5, shotSpread: 0.32, spreadRecover: 8, recoilV: 1.2, recoilH: 0.55, recovery: 9,
    rangeMod: 0.91, speed: 1.02, sound: 'smg', model: { style: 'smg', len: 0.36, barrel: 0.22, stock: 'skel', mag: 'curved', color: 0x24262a },
  },
  p90: {
    slot: 'primary', type: 'smg', name: 'P90', cn: 'P90 冲锋枪', price: 2350, killReward: 300,
    damage: 26, armorPen: 0.69, pen: 1.1, headMult: 4, rpm: 857, auto: true, mag: 50, reserve: 100, reload: 3.3, draw: 0.9,
    spread: 0.55, moveSpread: 1.25, airSpread: 4, shotSpread: 0.3, spreadRecover: 8, recoilV: 1.05, recoilH: 0.6, recovery: 9,
    rangeMod: 0.90, speed: 1.04, sound: 'smg', model: { style: 'smg', len: 0.40, barrel: 0.16, stock: 'solid', mag: 'p90', color: 0x2c2e33 },
  },

  /* ----------------------------- 霰弹枪 ----------------------------- */
  nova: {
    slot: 'primary', type: 'shotgun', name: 'Nova', cn: '新星霰弹枪', price: 1050, killReward: 900,
    damage: 26, pellets: 9, armorPen: 0.5, pen: 0.4, headMult: 2.2, rpm: 68, auto: false, mag: 8, reserve: 32, reload: 3.4, draw: 0.9,
    spread: 3.4, moveSpread: 1.8, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 5.0, recoilH: 1.0, recovery: 6,
    rangeMod: 0.70, speed: 0.98, sound: 'shotgun', model: { style: 'shotgun', len: 0.64, barrel: 0.48, stock: 'solid', pump: true, wood: true, color: 0x2b2b2b },
  },
  mag7: {
    slot: 'primary', type: 'shotgun', name: 'MAG-7', cn: 'MAG-7 霰弹枪', team: 'CT', price: 1300, killReward: 900,
    damage: 30, pellets: 8, armorPen: 0.55, pen: 0.4, headMult: 2.2, rpm: 70, auto: false, mag: 5, reserve: 32, reload: 2.9, draw: 0.9,
    spread: 4.2, moveSpread: 1.9, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 5.2, recoilH: 1.1, recovery: 6,
    rangeMod: 0.62, speed: 0.98, sound: 'shotgun', model: { style: 'shotgun', len: 0.46, barrel: 0.30, stock: 'none', pump: false, color: 0x33363a },
  },
  xm1014: {
    slot: 'primary', type: 'shotgun', name: 'XM1014', cn: 'XM1014 连喷', price: 2000, killReward: 900,
    damage: 20, pellets: 6, armorPen: 0.5, pen: 0.4, headMult: 2.2, rpm: 171, auto: false, mag: 7, reserve: 32, reload: 4.0, draw: 0.95,
    spread: 3.8, moveSpread: 1.8, airSpread: 5, shotSpread: 0.3, spreadRecover: 8, recoilV: 3.8, recoilH: 1.2, recovery: 6.5,
    rangeMod: 0.68, speed: 0.98, sound: 'shotgun', model: { style: 'shotgun', len: 0.60, barrel: 0.44, stock: 'solid', pump: false, color: 0x27292c },
  },

  /* --------------------------- 步枪 / 狙击 / 机枪 --------------------------- */
  galil: {
    slot: 'primary', type: 'rifle', name: 'Galil AR', cn: '加利尔 AR', team: 'T', price: 1800, killReward: 300,
    damage: 30, armorPen: 0.775, pen: 2.0, headMult: 4, rpm: 666, auto: true, mag: 35, reserve: 90, reload: 2.6, draw: 0.95,
    spread: 0.32, moveSpread: 2.3, airSpread: 6.5, shotSpread: 0.26, spreadRecover: 6.5, recoilV: 1.35, recoilH: 0.5, recovery: 7,
    rangeMod: 0.98, speed: 0.96, sound: 'rifle', model: { style: 'rifle', len: 0.50, barrel: 0.32, stock: 'skel', mag: 'straight', color: 0x3a3d35 },
  },
  famas: {
    slot: 'primary', type: 'rifle', name: 'FAMAS', cn: '法玛斯', team: 'CT', price: 2050, killReward: 300,
    damage: 30, armorPen: 0.70, pen: 2.0, headMult: 4, rpm: 666, auto: true, mag: 25, reserve: 90, reload: 2.6, draw: 0.95,
    spread: 0.3, moveSpread: 2.2, airSpread: 6.5, shotSpread: 0.25, spreadRecover: 6.5, recoilV: 1.35, recoilH: 0.45, recovery: 7,
    rangeMod: 0.96, speed: 0.96, sound: 'rifle', model: { style: 'rifle', len: 0.46, barrel: 0.26, stock: 'bullpup', mag: 'straight', color: 0x2c2f33 },
  },
  ak47: {
    slot: 'primary', type: 'rifle', name: 'AK-47', cn: 'AK-47', team: 'T', price: 2700, killReward: 300,
    damage: 36, armorPen: 0.775, pen: 2.0, headMult: 4, rpm: 600, auto: true, mag: 30, reserve: 90, reload: 2.45, draw: 0.95,
    spread: 0.3, moveSpread: 2.6, airSpread: 7, shotSpread: 0.3, spreadRecover: 6, recoilV: 1.6, recoilH: 0.62, recovery: 6.5,
    rangeMod: 0.98, speed: 0.96, sound: 'rifle', model: { style: 'rifle', len: 0.52, barrel: 0.34, stock: 'solid', mag: 'curved', wood: true, color: 0x2b2e33 },
  },
  m4a4: {
    slot: 'primary', type: 'rifle', name: 'M4A4', cn: 'M4A4', team: 'CT', price: 3100, killReward: 300,
    damage: 33, armorPen: 0.70, pen: 1.9, headMult: 4, rpm: 666, auto: true, mag: 30, reserve: 90, reload: 2.9, draw: 0.95,
    spread: 0.26, moveSpread: 2.2, airSpread: 6, shotSpread: 0.24, spreadRecover: 7, recoilV: 1.35, recoilH: 0.42, recovery: 7.5,
    rangeMod: 0.97, speed: 0.96, sound: 'rifle', model: { style: 'rifle', len: 0.52, barrel: 0.32, stock: 'skel', mag: 'straight', color: 0x2a2c30, rail: true },
  },
  ssg08: {
    slot: 'primary', type: 'sniper', name: 'SSG 08', cn: 'SSG 08 轻狙', price: 1700, killReward: 300,
    damage: 88, armorPen: 0.85, pen: 3.0, headMult: 4, rpm: 48, auto: false, mag: 10, reserve: 90, reload: 3.3, draw: 1.05,
    spread: 1.4, scopedSpread: 0.06, moveSpread: 5, airSpread: 9, shotSpread: 0, spreadRecover: 8, recoilV: 5.6, recoilH: 0.8, recovery: 6,
    rangeMod: 0.995, speed: 0.94, scope: [2.8, 5.2], cycle: 1.25, sound: 'sniper', model: { style: 'sniper', len: 0.66, barrel: 0.42, stock: 'sniper', mag: 'short', scope: true, color: 0x4c5a48 },
  },
  awp: {
    slot: 'primary', type: 'sniper', name: 'AWP', cn: 'AWP 大狙', price: 4750, killReward: 100,
    damage: 115, armorPen: 0.975, pen: 3.6, headMult: 4, rpm: 41, auto: false, mag: 10, reserve: 30, reload: 3.7, draw: 1.2,
    spread: 1.8, scopedSpread: 0.02, moveSpread: 6.5, airSpread: 12, shotSpread: 0, spreadRecover: 8, recoilV: 6.5, recoilH: 0.9, recovery: 5.5,
    rangeMod: 0.995, speed: 0.87, scope: [3.5, 8.0], cycle: 1.45, sound: 'sniper', model: { style: 'sniper', len: 0.72, barrel: 0.46, stock: 'sniper', mag: 'short', scope: true, color: 0x41553a },
  },
  m249: {
    slot: 'primary', type: 'mg', name: 'M249', cn: 'M249 机枪', price: 5200, killReward: 300,
    damage: 32, armorPen: 0.80, pen: 2.4, headMult: 4, rpm: 750, auto: true, mag: 100, reserve: 200, reload: 5.2, draw: 1.3,
    spread: 0.55, moveSpread: 3.4, airSpread: 9, shotSpread: 0.28, spreadRecover: 5, recoilV: 1.7, recoilH: 0.85, recovery: 5.5,
    rangeMod: 0.97, speed: 0.90, sound: 'mg', model: { style: 'mg', len: 0.62, barrel: 0.42, stock: 'solid', mag: 'box', color: 0x2b2d30 },
  },
  negev: {
    slot: 'primary', type: 'mg', name: 'Negev', cn: '内格夫机枪', price: 1700, killReward: 300,
    damage: 35, armorPen: 0.75, pen: 2.4, headMult: 4, rpm: 800, auto: true, mag: 150, reserve: 200, reload: 5.5, draw: 1.3,
    spread: 0.75, moveSpread: 3.8, airSpread: 10, shotSpread: 0.32, spreadRecover: 4.5, recoilV: 1.9, recoilH: 1.05, recovery: 5,
    rangeMod: 0.96, speed: 0.88, sound: 'mg', model: { style: 'mg', len: 0.58, barrel: 0.38, stock: 'skel', mag: 'box', color: 0x33342f },
  },

  /* ------------------------------- 近战 ------------------------------- */
  knife: {
    slot: 'knife', type: 'knife', name: 'Knife', cn: '默认匕首', price: 0, killReward: 1500,
    damage: 40, heavyDamage: 65, armorPen: 0.85, pen: 0, headMult: 1, rpm: 160, auto: false, mag: 0, reserve: 0, reload: 0, draw: 0.45,
    spread: 0, moveSpread: 0, airSpread: 0, shotSpread: 0, spreadRecover: 0, recoilV: 0, recoilH: 0, recovery: 0,
    rangeMod: 1, speed: 1.07, reach: 1.9, sound: 'knife', model: { style: 'knife' },
  },

  /* ------------------------------ 投掷物 ------------------------------ */
  he: {
    slot: 'grenade', type: 'grenade', gtype: 'he', name: 'HE Grenade', cn: '高爆手雷', price: 300, killReward: 300,
    damage: 98, radius: 8.5, fuse: 2.0, throwSpeed: 16, draw: 0.5, maxCarry: 1, sound: 'he', model: { style: 'nade', gtype: 'he' },
  },
  flash: {
    slot: 'grenade', type: 'grenade', gtype: 'flash', name: 'Flashbang', cn: '闪光弹', price: 200, killReward: 300,
    damage: 0, radius: 14, maxBlind: 4.2, fuse: 1.55, throwSpeed: 17, draw: 0.5, maxCarry: 2, sound: 'flash', model: { style: 'nade', gtype: 'flash' },
  },
  smoke: {
    slot: 'grenade', type: 'grenade', gtype: 'smoke', name: 'Smoke Grenade', cn: '烟雾弹', price: 300, killReward: 300,
    damage: 0, radius: 4.8, duration: 16, fuse: 1.8, throwSpeed: 15, draw: 0.5, maxCarry: 1, sound: 'smoke', model: { style: 'nade', gtype: 'smoke' },
  },
  molotov: {
    slot: 'grenade', type: 'grenade', gtype: 'molotov', name: 'Molotov', cn: '燃烧瓶', price: 400, killReward: 300,
    damage: 22, radius: 3.4, duration: 7, dps: 22, fuse: 1.6, throwSpeed: 14, draw: 0.5, maxCarry: 1, sound: 'molotov', model: { style: 'nade', gtype: 'molotov' },
  },
};

for (const k of Object.keys(WEAPONS)) WEAPONS[k].id = k;

export const NADE_ORDER = ['he', 'flash', 'smoke', 'molotov'];

export const BUY_CATEGORIES = [
  { id: 'pistol', name: '手枪', items: ['glock', 'usp', 'p250', 'deagle', 'tec9'] },
  { id: 'smg', name: '冲锋枪 · 霰弹枪', items: ['mp9', 'mac10', 'mp5', 'p90', 'nova', 'mag7', 'xm1014'] },
  { id: 'rifle', name: '步枪 · 狙击 · 机枪', items: ['galil', 'famas', 'ak47', 'm4a4', 'ssg08', 'awp', 'm249', 'negev'] },
  { id: 'nade', name: '投掷物', items: ['he', 'flash', 'smoke', 'molotov'] },
];

export const ARMOR_ITEMS = [
  { item: 'kevlar', name: '防弹衣', price: 650, desc: '护甲 +100' },
  { item: 'helmet', name: '防弹衣 + 头盔', price: 1000, desc: '护甲 +100，减免爆头' },
];

export const DEFAULT_PISTOL = { T: 'glock', CT: 'usp' };

/* ------------------------- 第一人称武器模型 ------------------------- */

const _matCache = {};
function mat(color, rough = 0.55, metal = 0.8) {
  const k = color + '_' + rough + '_' + metal;
  if (!_matCache[k]) {
    _matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 0.9 });
    _matCache[k].fog = false;
  }
  return _matCache[k];
}
const WOOD = () => mat(0x7a4520, 0.72, 0.05);
const STEEL = (c = 0x3a3d42) => mat(c, 0.38, 0.92);
const DARK = (c = 0x1c1e21) => mat(c, 0.6, 0.45);
const SILVER = () => mat(0xc4c8cd, 0.3, 0.95);
const GREEN = () => mat(0x4a6240, 0.62, 0.15);

function bx(parent, w, h, d, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function cyl(parent, r, len, material, x, y, z, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), material);
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z);
  parent.add(m); return m;
}

function buildRifle(g, m, def) {
  const body = mat(m.color || 0x27292d, 0.45, 0.85);
  const wood = m.wood ? WOOD() : body;
  const L = m.len || 0.5, B = m.barrel || 0.34;
  // 机匣
  bx(g, 0.058, 0.085, L * 0.62, body, 0, 0, 0.02);
  bx(g, 0.052, 0.03, L * 0.5, body, 0, 0.06, -0.03);            // 上机匣/导轨
  if (m.rail) bx(g, 0.03, 0.018, L * 0.38, STEEL(0x2a2c30), 0, 0.085, -0.08);
  // 枪管
  cyl(g, 0.011, B, STEEL(0x232529), 0, 0.032, -L * 0.62 - B * 0.45);
  cyl(g, 0.015, 0.05, STEEL(0x1c1e21), 0, 0.032, -L * 0.62 - B * 0.94);   // 枪口制退器
  // 护木
  bx(g, 0.05, 0.062, B * 0.62, wood, 0, 0.012, -L * 0.62 - B * 0.24);
  // 准星
  bx(g, 0.012, 0.05, 0.014, STEEL(0x202226), 0, 0.07, -L * 0.62 - B * 0.85);
  // 细节：导气管 / 照门 / 抛壳口 / 拉机柄
  cyl(g, 0.007, B * 0.8, STEEL(0x2a2d31), 0, 0.062, -L * 0.62 - B * 0.36, 10);
  bx(g, 0.03, 0.022, 0.016, STEEL(0x2a2c30), 0, 0.088, 0.07);
  bx(g, 0.014, 0.022, 0.075, DARK(0x101214), 0.03, 0.022, -0.02);
  bx(g, 0.012, 0.014, 0.03, STEEL(0x63676c), 0.036, 0.032, 0.10);
  // 弹匣
  let mag;
  if (m.mag === 'curved') {
    mag = new THREE.Group();
    const s1 = bx(mag, 0.038, 0.15, 0.07, DARK(0x2a2c2e), 0, -0.075, 0);
    const s2 = bx(mag, 0.038, 0.13, 0.066, DARK(0x2a2c2e), 0, -0.175, -0.045, 0.5);
    const s3 = bx(mag, 0.038, 0.10, 0.06, DARK(0x2a2c2e), 0, -0.245, -0.115, 0.95);
  } else if (m.mag === 'short') {
    mag = bx(g, 0.04, 0.10, 0.075, DARK(0x2a2c2e), 0, -0.09, -0.02);
  } else if (m.mag === 'box') {
    mag = bx(g, 0.10, 0.16, 0.14, mat(0x3d4a35, 0.75, 0.25), 0.01, -0.12, -0.02);
  } else {
    mag = bx(g, 0.038, 0.20, 0.072, DARK(0x2a2c2e), 0, -0.135, -0.02);
  }
  if (mag) { mag.position.set(mag.position.x || 0, -0.05, -0.06); g.add(mag); mag.position.y = -0.05; }
  // 握把 + 扳机护圈
  bx(g, 0.04, 0.12, 0.055, m.wood ? WOOD() : DARK(0x1e2023), 0, -0.09, 0.14, 0.32);
  bx(g, 0.012, 0.012, 0.09, body, 0, -0.045, 0.07);
  // 枪托
  if (m.stock === 'solid') {
    bx(g, 0.042, 0.095, 0.26, m.wood ? WOOD() : body, 0, -0.012, 0.36, -0.06);
    bx(g, 0.046, 0.12, 0.03, DARK(0x1c1e21), 0, -0.03, 0.50);
  } else if (m.stock === 'skel') {
    bx(g, 0.03, 0.03, 0.24, body, 0, 0.03, 0.34);
    bx(g, 0.03, 0.028, 0.24, body, 0, -0.05, 0.34);
    bx(g, 0.045, 0.11, 0.028, DARK(0x1c1e21), 0, -0.01, 0.47);
  } else if (m.stock === 'bullpup') {
    bx(g, 0.05, 0.10, 0.16, body, 0, -0.02, 0.34);                // 无托：机匣后延
    bx(g, 0.05, 0.13, 0.03, DARK(0x1c1e21), 0, -0.03, 0.43);
  }
}

function buildSniper(g, m) {
  const body = mat(m.color || 0x41553a, 0.55, 0.35);
  const L = m.len || 0.7, B = m.barrel || 0.45;
  bx(g, 0.058, 0.085, L * 0.5, body, 0, 0, 0.04);
  bx(g, 0.052, 0.075, 0.34, body, 0, -0.035, 0.34, -0.08);        // 枪托
  bx(g, 0.05, 0.11, 0.03, DARK(0x1b1d1f), 0, -0.05, 0.52);
  bx(g, 0.045, 0.05, 0.12, body, 0, -0.07, 0.20);                 // 拇指孔握把区
  bx(g, 0.04, 0.12, 0.055, DARK(0x1e2023), 0, -0.10, 0.16, 0.3);
  cyl(g, 0.013, B, mat(0x24262a, 0.35, 0.95), 0, 0.035, -L * 0.5 - B * 0.4);
  cyl(g, 0.018, 0.06, mat(0x1c1e21, 0.35, 0.95), 0, 0.035, -L * 0.5 - B * 0.9);
  bx(g, 0.046, 0.055, B * 0.5, body, 0, 0.02, -L * 0.5 - B * 0.2);
  // 弹匣
  bx(g, 0.04, 0.10, 0.09, DARK(0x24262a), 0, -0.095, -0.06);
  // 瞄准镜
  const scopeMat = mat(0x15171a, 0.35, 0.85);
  cyl(g, 0.030, 0.30, scopeMat, 0, 0.125, -0.06, 18);
  cyl(g, 0.036, 0.06, scopeMat, 0, 0.125, -0.23, 18);
  cyl(g, 0.034, 0.05, scopeMat, 0, 0.125, 0.10, 18);
  bx(g, 0.02, 0.05, 0.025, STEEL(0x2a2c30), 0, 0.085, -0.15);
  bx(g, 0.02, 0.05, 0.025, STEEL(0x2a2c30), 0, 0.085, 0.03);
  // 细节：物镜镜片 / 高低调节旋钮 / 贴腮垫
  cyl(g, 0.0315, 0.004, mat(0x16283a, 0.05, 0.9), 0, 0.125, -0.2615, 18);
  const turret = cyl(g, 0.012, 0.042, mat(0x1c1e21, 0.4, 0.9), 0, 0.152, -0.06, 10); turret.rotation.x = 0;
  bx(g, 0.05, 0.014, 0.14, DARK(0x2a2d30), 0, 0.012, 0.36, -0.08);
  // 拉栓
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10), STEEL(0xb0b4b8));
  bolt.rotation.z = Math.PI / 2; bolt.position.set(0.055, 0.045, 0.12); g.add(bolt);
  g.userData.bolt = bolt;
  // 脚架收拢
  bx(g, 0.012, 0.012, 0.22, STEEL(0x22252a), -0.03, -0.025, -L * 0.5 - B * 0.5, 0.1, 0, 0.2);
  bx(g, 0.012, 0.012, 0.22, STEEL(0x22252a), 0.03, -0.025, -L * 0.5 - B * 0.5, 0.1, 0, -0.2);
}

function buildShotgun(g, m) {
  const body = mat(m.color || 0x2b2b2b, 0.45, 0.85);
  const stockMat = m.wood ? WOOD() : body;
  const L = m.len || 0.6, B = m.barrel || 0.45;
  bx(g, 0.056, 0.08, L * 0.45, body, 0, 0, 0.06);
  cyl(g, 0.016, B, STEEL(0x262a2e), 0, 0.04, -L * 0.45 - B * 0.42, 16);
  cyl(g, 0.015, B * 0.85, STEEL(0x2e3236), 0, 0.008, -L * 0.45 - B * 0.38, 16);     // 管式弹仓
  const pump = bx(g, 0.052, 0.05, 0.16, stockMat, 0, 0.01, -L * 0.45 - B * 0.42);
  for (let i = 0; i < 5; i++) bx(pump, 0.054, 0.054, 0.008, mat(0x14161a, 0.7, 0.2), 0, 0, -0.06 + i * 0.03);   // 泵动护木防滑肋
  g.userData.pump = pump;
  // 细节：枪管散热肋 / 机匣侧面弹壳架
  bx(g, 0.006, 0.004, B * 0.9, STEEL(0x1f2225), 0, 0.0575, -L * 0.45 - B * 0.42);
  for (let i = 0; i < 4; i++) bx(g, 0.02, 0.036, 0.024, mat(0x8f2f2a, 0.55, 0.25), 0.035, -0.008, 0.06 - i * 0.036);
  if (m.stock === 'solid') {
    bx(g, 0.044, 0.085, 0.28, stockMat, 0, -0.02, 0.38, -0.1);
    bx(g, 0.048, 0.115, 0.03, DARK(0x1b1d1f), 0, -0.045, 0.53);
  } else {
    bx(g, 0.04, 0.12, 0.06, DARK(0x1e2023), 0, -0.08, 0.22, 0.3);
  }
  bx(g, 0.04, 0.11, 0.055, DARK(0x1e2023), 0, -0.085, 0.10, 0.3);
  if (m.mag === 'straight') bx(g, 0.04, 0.14, 0.08, DARK(0x24262a), 0, -0.10, -0.02);
  bx(g, 0.014, 0.045, 0.014, STEEL(0x202226), 0, 0.07, -L * 0.45 - B * 0.86);
}

function buildSmg(g, m) {
  const body = mat(m.color || 0x25272b, 0.45, 0.8);
  const L = m.len || 0.34, B = m.barrel || 0.18;
  bx(g, 0.05, 0.075, L, body, 0, 0, 0.04);
  bx(g, 0.045, 0.02, L * 0.8, body, 0, 0.05, -0.01);
  cyl(g, 0.011, B, STEEL(0x26292d), 0, 0.03, -L * 0.5 - B * 0.45);
  bx(g, 0.04, 0.05, B * 0.55, body, 0, 0.012, -L * 0.5 - B * 0.25);
  bx(g, 0.04, 0.12, 0.055, DARK(0x1e2023), 0, -0.085, 0.14, 0.3);
  bx(g, 0.036, 0.2, 0.07, DARK(0x2a2c2e), 0, -0.13, 0.02);
  if (m.stock === 'skel') { bx(g, 0.028, 0.03, 0.2, body, 0, 0.025, 0.3); bx(g, 0.03, 0.09, 0.025, DARK(0x1c1e21), 0, 0, 0.4); }
  if (m.stock === 'solid') { bx(g, 0.046, 0.085, 0.2, body, 0, -0.005, 0.32); bx(g, 0.048, 0.1, 0.025, DARK(0x1c1e21), 0, -0.01, 0.43); }
  if (m.mag === 'p90') { bx(g, 0.064, 0.035, 0.32, mat(0x3a3d42, 0.6, 0.3), 0, -0.065, 0.02); bx(g, 0.03, 0.06, 0.05, DARK(0x1e2023), 0, -0.08, 0.18, 0.3); }
  bx(g, 0.012, 0.04, 0.012, STEEL(0x202226), 0, 0.068, -L * 0.35);
  // 细节：抛壳口 / 拉机柄 / 侧导轨
  bx(g, 0.012, 0.02, 0.055, DARK(0x101214), 0.026, 0.03, -0.01);
  bx(g, 0.014, 0.012, 0.022, STEEL(0x63676c), 0.032, 0.034, 0.06);
  bx(g, 0.008, 0.014, L * 0.5, STEEL(0x2a2d31), -0.027, 0.022, -0.02);
}

function buildMg(g, m) {
  const body = mat(m.color || 0x2b2d30, 0.45, 0.85);
  const L = m.len || 0.6, B = m.barrel || 0.4;
  bx(g, 0.07, 0.095, L * 0.5, body, 0, 0, 0.05);
  cyl(g, 0.014, B, STEEL(0x232529), 0, 0.035, -L * 0.5 - B * 0.42);
  cyl(g, 0.022, 0.2, STEEL(0x3a3d42), 0, 0.035, -L * 0.5 - B * 0.55);    // 散热筒
  bx(g, 0.04, 0.05, 0.24, body, 0, 0.02, -L * 0.5 - B * 0.25);
  bx(g, 0.11, 0.17, 0.15, mat(0x44503c, 0.75, 0.25), -0.01, -0.13, 0.0);  // 弹箱
  bx(g, 0.04, 0.12, 0.055, DARK(0x1e2023), 0, -0.09, 0.15, 0.3);
  if (m.stock === 'solid') bx(g, 0.045, 0.1, 0.26, body, 0, -0.01, 0.37, -0.05);
  else { bx(g, 0.03, 0.03, 0.24, body, 0, 0.03, 0.35); bx(g, 0.03, 0.03, 0.24, body, 0, -0.05, 0.35); bx(g, 0.045, 0.11, 0.03, DARK(0x1c1e21), 0, -0.01, 0.48); }
  bx(g, 0.01, 0.05, 0.01, STEEL(0x202226), -0.045, -0.035, -L * 0.62 - B * 0.2, 0, 0, 0.35);
  bx(g, 0.01, 0.05, 0.01, STEEL(0x202226), 0.045, -0.035, -L * 0.62 - B * 0.2, 0, 0, -0.35);
}

function buildPistol(g, m) {
  const frame = mat(m.color || 0x1f2124, 0.55, 0.4);
  const slide = mat(m.slide || 0x2c2f33, 0.32, 0.92);
  const L = m.len || 0.2;
  bx(g, 0.036, 0.046, L * 0.78, slide, 0, 0.045, -0.03);                 // 套筒
  bx(g, 0.034, 0.03, L * 0.7, frame, 0, 0.012, -0.02);                   // 下机匣
  bx(g, 0.034, 0.13, 0.05, frame, 0, -0.055, 0.05, 0.24);                // 握把
  bx(g, 0.036, 0.02, 0.06, slide, 0, 0.045 + 0.0, 0.0);                  // 抛壳口
  bx(g, 0.01, 0.01, 0.08, frame, 0, -0.005, -0.01);                      // 扳机护圈
  if (m.silencer) cyl(g, 0.022, 0.17, mat(0x1a1c1f, 0.5, 0.6), 0, 0.045, -L * 0.62 - 0.085, 16);
  else cyl(g, 0.008, 0.04, STEEL(0x202226), 0, 0.045, -L * 0.62 - 0.02);
  if (m.big) bx(g, 0.038, 0.02, L * 0.34, slide, 0, 0.03, -0.07);        // 大威力枪身加厚
  if (m.magLong) bx(g, 0.03, 0.16, 0.04, mat(0x2a2c2e, 0.5, 0.7), 0, -0.14, 0.045, 0.24);
  bx(g, 0.008, 0.022, 0.01, slide, 0, 0.078, -L * 0.42);
  for (let i = 0; i < 4; i++) bx(g, 0.039, 0.038, 0.005, mat(m.slide || 0x2c2f33, 0.25, 0.95), 0, 0.045, 0.028 + i * 0.012); // 套筒防滑纹
}

function buildKnife(g) {
  const blade = bx(g, 0.012, 0.05, 0.24, SILVER(), 0, 0.01, -0.16);
  bx(g, 0.01, 0.028, 0.09, SILVER(), 0, -0.012, -0.30, 0.25);
  bx(g, 0.026, 0.06, 0.012, mat(0x2e3238, 0.5, 0.8), 0, 0.0, -0.05);
  bx(g, 0.034, 0.042, 0.14, mat(0x25282c, 0.8, 0.15), 0, 0.0, 0.04);
  bx(g, 0.03, 0.036, 0.02, mat(0x15171a, 0.8, 0.2), 0, 0.0, 0.115);
}

function buildNade(g, m) {
  const t = m.gtype;
  if (t === 'he') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 14), mat(0x39423a, 0.6, 0.35)); b.scale.y = 1.18; g.add(b);
    bx(g, 0.03, 0.028, 0.03, mat(0x555b56, 0.4, 0.85), 0, 0.06, 0);
    bx(g, 0.036, 0.008, 0.012, SILVER(), 0.03, 0.052, 0.0, 0, 0, 0.3);
  } else if (t === 'flash') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.13, 16), mat(0x8f9296, 0.45, 0.85)); g.add(b);
    cyl(g, 0.012, 0.15, mat(0x9a9da1, 0.5, 0.85), 0, 0.008, 0.0).rotation.z = 0;
    bx(g, 0.02, 0.02, 0.02, DARK(0x1c1e21), 0, 0.075, 0);
  } else if (t === 'smoke') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 16), mat(0x4b5a52, 0.6, 0.35)); g.add(b);
    bx(g, 0.024, 0.028, 0.024, mat(0x2c3330, 0.5, 0.7), 0, 0.082, 0);
    bx(g, 0.03, 0.008, 0.012, SILVER(), 0.028, 0.072, 0, 0, 0, 0.3);
  } else {
    // 莫洛托夫：玻璃瓶 + 布条
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.16, 16), mat(0x5a7a4a, 0.12, 0.25)); b.position.y = -0.02; g.add(b);
    const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.07, 12), mat(0x5a7a4a, 0.12, 0.25)); nk.position.y = 0.095; g.add(nk);
    bx(g, 0.014, 0.06, 0.014, mat(0xd8cbb0, 0.95, 0.0), 0, 0.15, 0, 0, 0, 0.3);
  }
}

// 模型桶：开局时把摄像机换到对应位置
export function createViewModel(id) {
  const def = WEAPONS[id];
  const g = new THREE.Group();
  const m = def.model || {};
  const style = m.style || 'rifle';
  if (style === 'rifle') buildRifle(g, m, def);
  else if (style === 'sniper') buildSniper(g, m);
  else if (style === 'shotgun') buildShotgun(g, m);
  else if (style === 'smg') buildSmg(g, m);
  else if (style === 'mg') buildMg(g, m);
  else if (style === 'pistol') buildPistol(g, m);
  else if (style === 'knife') buildKnife(g);
  else if (style === 'nade') buildNade(g, m);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });

  // 枪口位置
  const muzzle = new THREE.Object3D();
  let mz = -0.5;
  if (style === 'pistol') mz = -(m.len || 0.2) * 0.62 - (m.silencer ? 0.19 : 0.05);
  else if (style === 'knife') mz = -0.28;
  else if (style === 'rifle' || style === 'smg') mz = -(m.len || 0.5) * 0.5 - (m.barrel || 0.3) * 0.95;
  else if (style === 'sniper' || style === 'shotgun' || style === 'mg') mz = -(m.len || 0.6) * 0.5 - (m.barrel || 0.4) * 0.95;
  muzzle.position.set(0, style === 'pistol' ? 0.045 : 0.035, mz);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.id = id;
  g.userData.style = style;
  // 基准持枪姿势（相机局部坐标）
  const hx = style === 'pistol' ? 0.20 : style === 'knife' ? 0.24 : style === 'nade' ? 0.22 : 0.23;
  const hy = style === 'pistol' ? -0.20 : style === 'knife' ? -0.22 : style === 'nade' ? -0.24 : -0.24;
  const hz = style === 'pistol' ? -0.46 : style === 'knife' ? -0.42 : style === 'nade' ? -0.44 : -0.5;
  g.userData.basePos = new THREE.Vector3(hx, hy, hz);
  g.userData.baseRot = new THREE.Euler(0, style === 'pistol' ? 0.04 : 0.045, 0);
  g.position.copy(g.userData.basePos);
  g.rotation.copy(g.userData.baseRot);
  return g;
}

export const WEAPON_IDS = Object.keys(WEAPONS);