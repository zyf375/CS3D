// 全部武器数据表 + 第一人称武器模型（程序化几何体拼装）
// 数值参考 CS 系列手感：伤害 / 穿甲 / 射速 / 弹匣 / 备弹 / 换弹 / 后坐力 / 扩散 / 穿墙 / 切枪 / 移速
import * as THREE from 'three';
import { ensureRig } from './reloadanim.js';   // v4.35：第一人称持枪手臂 + 换弹编排
import { hasGunModel, buildGunModel } from './gunmodels.js';   // v4.20：全枪械独立建模
import { dressMaterial } from './surfmaps.js';

const R = Math.PI / 180;

export const WEAPONS = {
  /* ------------------------------- 手枪 ------------------------------- */
  glock: {
    slot: 'secondary', type: 'pistol', name: 'Glock-18', cn: '格洛克 18 型', team: 'T', price: 200, killReward: 300,
    damage: 30, armorPen: 0.47, pen: 0.9, headMult: 4, rpm: 400, auto: false, mag: 20, reserve: 120, reload: 2.2, draw: 0.65,
    spread: 0.85, moveSpread: 1.6, airSpread: 5, shotSpread: 0.55, spreadRecover: 7, recoilV: 1.7, recoilH: 0.5, recovery: 8,
    rangeMod: 0.85, speed: 1.0, killTime: 0, sound: 'gs_glock', model: { style: 'pistol', len: 0.19, color: 0x1d1f22, slide: 0x2c2f33 },
  },
  usp: {
    slot: 'secondary', type: 'pistol', name: 'USP-S', cn: 'USP 消音版', team: 'CT', price: 200, killReward: 300,
    damage: 35, armorPen: 0.505, pen: 1.0, headMult: 4, rpm: 352, auto: false, mag: 12, reserve: 100, reload: 2.2, draw: 0.65,
    spread: 0.7, moveSpread: 1.5, airSpread: 5, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.45, recovery: 8,
    rangeMod: 0.91, speed: 1.0, sound: 'gs_usp', model: { style: 'pistol', len: 0.20, color: 0x1e2023, slide: 0x2a2d31, silencer: true },
  },
  p250: {
    slot: 'secondary', type: 'pistol', name: 'P250', cn: 'P250', price: 300, killReward: 300,
    damage: 38, armorPen: 0.64, pen: 1.0, headMult: 4, rpm: 400, auto: false, mag: 13, reserve: 78, reload: 2.2, draw: 0.65,
    spread: 0.8, moveSpread: 1.6, airSpread: 5, shotSpread: 0.55, spreadRecover: 7, recoilV: 2.1, recoilH: 0.5, recovery: 8,
    rangeMod: 0.85, speed: 1.0, sound: 'gs_p250', model: { style: 'pistol', len: 0.18, color: 0x232529, slide: 0xa9adb2 },
  },
  deagle: {
    slot: 'secondary', type: 'pistol', name: 'Desert Eagle', cn: '沙漠之鹰', price: 700, killReward: 300,
    damage: 63, armorPen: 0.93, pen: 1.9, headMult: 4, rpm: 267, auto: false, mag: 7, reserve: 35, reload: 2.2, draw: 0.7,
    spread: 0.55, moveSpread: 2.8, airSpread: 8, shotSpread: 1.7, spreadRecover: 5.5, recoilV: 4.8, recoilH: 1.3, recovery: 6,
    rangeMod: 0.81, speed: 1.0, sound: 'gs_deagle', model: { style: 'pistol', len: 0.25, color: 0x2a2c30, slide: 0xc9ccd1, big: true },
  },
  tec9: {
    slot: 'secondary', type: 'pistol', name: 'Tec-9', cn: 'Tec-9', team: 'T', price: 500, killReward: 300,
    damage: 33, armorPen: 0.905, pen: 1.5, headMult: 4, rpm: 500, auto: true, mag: 18, reserve: 90, reload: 2.0, draw: 0.65,
    spread: 1.1, moveSpread: 1.9, airSpread: 6, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.8, recovery: 8,
    rangeMod: 0.85, speed: 1.0, sound: 'gs_tec9', model: { style: 'pistol', len: 0.22, color: 0x24262a, slide: 0x34373c, magLong: true },
  },

  /* ----------------------------- 冲锋枪 ----------------------------- */
  mp9: {
    slot: 'primary', type: 'smg', name: 'MP9', cn: 'MP9 冲锋枪', team: 'CT', price: 1250, killReward: 600,
    damage: 26, armorPen: 0.60, pen: 1.0, headMult: 4, rpm: 857, auto: true, mag: 30, reserve: 120, reload: 2.1, draw: 0.75,
    spread: 0.5, moveSpread: 1.2, airSpread: 4, shotSpread: 0.35, spreadRecover: 8, recoilV: 1.15, recoilH: 0.65, recovery: 9,
    rangeMod: 0.87, speed: 1.04, sound: 'gs_mp9', model: { style: 'smg', len: 0.32, barrel: 0.16, stock: 'none', mag: 'straight', color: 0x25272b },
  },
  mac10: {
    slot: 'primary', type: 'smg', name: 'MAC-10', cn: 'MAC-10 冲锋枪', team: 'T', price: 1050, killReward: 600,
    damage: 29, armorPen: 0.575, pen: 1.0, headMult: 4, rpm: 800, auto: true, mag: 30, reserve: 100, reload: 2.2, draw: 0.75,
    spread: 0.7, moveSpread: 1.1, airSpread: 4, shotSpread: 0.4, spreadRecover: 8, recoilV: 1.3, recoilH: 0.8, recovery: 9,
    rangeMod: 0.84, speed: 1.04, sound: 'gs_mac10', model: { style: 'smg', len: 0.26, barrel: 0.10, stock: 'none', mag: 'straight', color: 0x2e3033 },
  },
  mp5: {
    slot: 'primary', type: 'smg', name: 'MP5', cn: 'MP5 冲锋枪', price: 1500, killReward: 600,
    damage: 27, armorPen: 0.625, pen: 1.1, headMult: 4, rpm: 750, auto: true, mag: 30, reserve: 120, reload: 2.3, draw: 0.8,
    spread: 0.45, moveSpread: 1.1, airSpread: 3.5, shotSpread: 0.32, spreadRecover: 8, recoilV: 1.2, recoilH: 0.55, recovery: 9,
    rangeMod: 0.91, speed: 1.02, sound: 'gs_mp5', model: { style: 'smg', len: 0.36, barrel: 0.22, stock: 'skel', mag: 'curved', color: 0x24262a },
  },
  p90: {
    slot: 'primary', type: 'smg', name: 'P90', cn: 'P90 冲锋枪', price: 2350, killReward: 300,
    damage: 26, armorPen: 0.69, pen: 1.1, headMult: 4, rpm: 857, auto: true, mag: 50, reserve: 100, reload: 3.3, draw: 0.9,
    spread: 0.55, moveSpread: 1.25, airSpread: 4, shotSpread: 0.3, spreadRecover: 8, recoilV: 1.05, recoilH: 0.6, recovery: 9,
    rangeMod: 0.90, speed: 1.04, sound: 'gs_p90', model: { style: 'smg', len: 0.40, barrel: 0.16, stock: 'solid', mag: 'p90', color: 0x2c2e33 },
  },

  /* ----------------------------- 霰弹枪 ----------------------------- */
  nova: {
    slot: 'primary', type: 'shotgun', name: 'Nova', cn: '新星霰弹枪', price: 1050, killReward: 900,
    damage: 26, pellets: 9, armorPen: 0.5, pen: 0.4, headMult: 2.2, rpm: 68, auto: false, mag: 8, reserve: 32, reload: 3.4, draw: 0.9,
    spread: 3.4, moveSpread: 1.8, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 5.0, recoilH: 1.0, recovery: 6,
    rangeMod: 0.70, speed: 0.98, sound: 'gs_nova', model: { style: 'shotgun', len: 0.64, barrel: 0.48, stock: 'solid', pump: true, wood: true, color: 0x2b2b2b },
  },
  mag7: {
    slot: 'primary', type: 'shotgun', name: 'MAG-7', cn: 'MAG-7 霰弹枪', team: 'CT', price: 1300, killReward: 900,
    damage: 30, pellets: 8, armorPen: 0.55, pen: 0.4, headMult: 2.2, rpm: 70, auto: false, mag: 5, reserve: 32, reload: 2.9, draw: 0.9,
    spread: 4.2, moveSpread: 1.9, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 5.2, recoilH: 1.1, recovery: 6,
    rangeMod: 0.62, speed: 0.98, sound: 'gs_mag7', model: { style: 'shotgun', len: 0.46, barrel: 0.30, stock: 'none', pump: false, color: 0x33363a },
  },
  xm1014: {
    slot: 'primary', type: 'shotgun', name: 'XM1014', cn: 'XM1014 连喷', price: 2000, killReward: 900,
    damage: 20, pellets: 6, armorPen: 0.5, pen: 0.4, headMult: 2.2, rpm: 171, auto: false, mag: 7, reserve: 32, reload: 4.0, draw: 0.95,
    spread: 3.8, moveSpread: 1.8, airSpread: 5, shotSpread: 0.3, spreadRecover: 8, recoilV: 3.8, recoilH: 1.2, recovery: 6.5,
    rangeMod: 0.68, speed: 0.98, sound: 'gs_xm1014', model: { style: 'shotgun', len: 0.60, barrel: 0.44, stock: 'solid', pump: false, color: 0x27292c },
  },

  /* --------------------------- 步枪 / 狙击 / 机枪 --------------------------- */
  galil: {
    slot: 'primary', type: 'rifle', name: 'Galil AR', cn: '加利尔 AR', team: 'T', price: 1800, killReward: 300,
    damage: 30, armorPen: 0.775, pen: 2.0, headMult: 4, rpm: 666, auto: true, mag: 35, reserve: 90, reload: 2.6, draw: 0.95,
    spread: 0.32, moveSpread: 2.3, airSpread: 6.5, shotSpread: 0.26, spreadRecover: 6.5, recoilV: 1.35, recoilH: 0.5, recovery: 7,
    rangeMod: 0.98, speed: 0.96, sound: 'gs_galil', model: { style: 'rifle', len: 0.50, barrel: 0.32, stock: 'skel', mag: 'straight', color: 0x3a3d35 },
  },
  famas: {
    slot: 'primary', type: 'rifle', name: 'FAMAS', cn: '法玛斯', team: 'CT', price: 2050, killReward: 300,
    damage: 30, armorPen: 0.70, pen: 2.0, headMult: 4, rpm: 666, auto: true, mag: 25, reserve: 90, reload: 2.6, draw: 0.95,
    spread: 0.3, moveSpread: 2.2, airSpread: 6.5, shotSpread: 0.25, spreadRecover: 6.5, recoilV: 1.35, recoilH: 0.45, recovery: 7,
    rangeMod: 0.96, speed: 0.96, sound: 'gs_famas', model: { style: 'rifle', len: 0.46, barrel: 0.26, stock: 'bullpup', mag: 'straight', color: 0x2c2f33 },
  },
  ak47: {
    slot: 'primary', type: 'rifle', name: 'AK-47', cn: 'AK-47', team: 'T', price: 2700, killReward: 300,
    damage: 36, armorPen: 0.775, pen: 2.0, headMult: 4, rpm: 600, auto: true, mag: 30, reserve: 90, reload: 2.45, draw: 0.95,
    spread: 0.3, moveSpread: 2.6, airSpread: 7, shotSpread: 0.3, spreadRecover: 6, recoilV: 1.6, recoilH: 0.62, recovery: 6.5,
    rangeMod: 0.98, speed: 0.96, sound: 'gs_ak47', model: { style: 'rifle', len: 0.52, barrel: 0.34, stock: 'solid', mag: 'curved', wood: true, color: 0x2b2e33 },
  },
  m4a4: {
    slot: 'primary', type: 'rifle', name: 'M4A4', cn: 'M4A4', team: 'CT', price: 3100, killReward: 300,
    damage: 33, armorPen: 0.70, pen: 1.9, headMult: 4, rpm: 666, auto: true, mag: 30, reserve: 90, reload: 2.9, draw: 0.95,
    spread: 0.26, moveSpread: 2.2, airSpread: 6, shotSpread: 0.24, spreadRecover: 7, recoilV: 1.35, recoilH: 0.42, recovery: 7.5,
    rangeMod: 0.97, speed: 0.96, sound: 'gs_m4a4', model: { style: 'rifle', len: 0.52, barrel: 0.32, stock: 'skel', mag: 'straight', color: 0x2a2c30, rail: true },
  },
  ssg08: {
    slot: 'primary', type: 'sniper', name: 'SSG 08', cn: 'SSG 08 轻狙', price: 1700, killReward: 300,
    damage: 88, armorPen: 0.85, pen: 3.0, headMult: 4, rpm: 48, auto: false, mag: 10, reserve: 90, reload: 3.3, draw: 1.05,
    spread: 1.4, scopedSpread: 0.06, moveSpread: 5, airSpread: 9, shotSpread: 0, spreadRecover: 8, recoilV: 5.6, recoilH: 0.8, recovery: 6,
    rangeMod: 0.995, speed: 0.94, scope: [2.8, 5.2], cycle: 1.25, sound: 'gs_ssg08', model: { style: 'sniper', len: 0.66, barrel: 0.42, stock: 'sniper', mag: 'short', scope: true, color: 0x4c5a48 },
  },
  awp: {
    slot: 'primary', type: 'sniper', name: 'AWP', cn: 'AWP 大狙', price: 4750, killReward: 100,
    damage: 115, armorPen: 0.975, pen: 3.6, headMult: 4, rpm: 41, auto: false, mag: 10, reserve: 30, reload: 3.7, draw: 1.2,
    spread: 1.8, scopedSpread: 0.02, moveSpread: 6.5, airSpread: 12, shotSpread: 0, spreadRecover: 8, recoilV: 6.5, recoilH: 0.9, recovery: 5.5,
    rangeMod: 0.995, speed: 0.87, scope: [3.5, 8.0], cycle: 1.45, sound: 'gs_awp', model: { style: 'sniper', len: 0.72, barrel: 0.46, stock: 'sniper', mag: 'short', scope: true, color: 0x41553a },
  },
  m249: {
    slot: 'primary', type: 'mg', name: 'M249', cn: 'M249 机枪', price: 5200, killReward: 300,
    damage: 32, armorPen: 0.80, pen: 2.4, headMult: 4, rpm: 750, auto: true, mag: 100, reserve: 200, reload: 5.2, draw: 1.3,
    spread: 0.55, moveSpread: 3.4, airSpread: 9, shotSpread: 0.28, spreadRecover: 5, recoilV: 1.7, recoilH: 0.85, recovery: 5.5,
    rangeMod: 0.97, speed: 0.90, sound: 'gs_m249', model: { style: 'mg', len: 0.62, barrel: 0.42, stock: 'solid', mag: 'box', color: 0x2b2d30 },
  },
  negev: {
    slot: 'primary', type: 'mg', name: 'Negev', cn: '内格夫机枪', price: 1700, killReward: 300,
    damage: 35, armorPen: 0.75, pen: 2.4, headMult: 4, rpm: 800, auto: true, mag: 150, reserve: 200, reload: 5.5, draw: 1.3,
    spread: 0.75, moveSpread: 3.8, airSpread: 10, shotSpread: 0.32, spreadRecover: 4.5, recoilV: 1.9, recoilH: 1.05, recovery: 5,
    rangeMod: 0.96, speed: 0.88, sound: 'gs_negev', model: { style: 'mg', len: 0.58, barrel: 0.38, stock: 'skel', mag: 'box', color: 0x33342f },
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

  /* ------------------- v2.9 新增 12 把枪（原 20 把 → 32 把） ------------------- */
  /* 新增一律追加在末尾：联机协议用 WEAPON_IDS 下标，不能改动旧枪顺序 */
  cz75: {
    slot: 'secondary', type: 'pistol', name: 'CZ75-Auto', cn: 'CZ75 全自动手枪', price: 500, killReward: 300,
    damage: 33, armorPen: 0.77, pen: 1.3, headMult: 4, rpm: 600, auto: true, mag: 12, reserve: 60, reload: 2.4, draw: 0.7,
    spread: 0.95, moveSpread: 1.9, airSpread: 6, shotSpread: 0.6, spreadRecover: 7, recoilV: 1.9, recoilH: 0.6, recovery: 8,
    rangeMod: 0.88, speed: 1.0, sound: 'gs_cz75', model: { style: 'pistol', len: 0.21, color: 0x23262a, slide: 0x9ea3a8, magLong: true },
  },
  fiveseven: {
    slot: 'secondary', type: 'pistol', name: 'Five-SeveN', cn: 'FN 57 手枪', price: 500, killReward: 300,
    damage: 32, armorPen: 0.91, pen: 1.5, headMult: 4, rpm: 400, auto: false, mag: 20, reserve: 100, reload: 2.2, draw: 0.65,
    spread: 0.8, moveSpread: 1.6, airSpread: 5, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.5, recovery: 8,
    rangeMod: 0.91, speed: 1.0, sound: 'gs_fiveseven', model: { style: 'pistol', len: 0.22, color: 0x2b2e33, slide: 0x52585f, magLong: true },
  },
  r8: {
    slot: 'secondary', type: 'pistol', name: 'R8 Revolver', cn: 'R8 左轮手枪', price: 600, killReward: 300,
    damage: 86, armorPen: 0.93, pen: 2.2, headMult: 4, rpm: 110, auto: false, mag: 8, reserve: 24, reload: 3.0, draw: 0.85,
    spread: 0.55, moveSpread: 3.0, airSpread: 9, shotSpread: 2.4, spreadRecover: 5, recoilV: 6.2, recoilH: 1.2, recovery: 5.5,
    rangeMod: 0.98, speed: 0.98, sound: 'gs_r8', model: { style: 'pistol', len: 0.30, color: 0x22252a, slide: 0xbfc4c9, revolver: true, big: true },
  },
  ump45: {
    slot: 'primary', type: 'smg', name: 'UMP-45', cn: 'UMP-45 冲锋枪', price: 1200, killReward: 600,
    damage: 35, armorPen: 0.65, pen: 1.2, headMult: 4, rpm: 666, auto: true, mag: 25, reserve: 100, reload: 3.1, draw: 0.85,
    spread: 0.4, moveSpread: 1.15, airSpread: 3.8, shotSpread: 0.3, spreadRecover: 8, recoilV: 1.5, recoilH: 0.6, recovery: 8.5,
    rangeMod: 0.9, speed: 1.0, sound: 'gs_ump45', model: { style: 'smg', len: 0.38, barrel: 0.22, stock: 'solid', mag: 'long', color: 0x2a2d32 },
  },
  mp7: {
    slot: 'primary', type: 'smg', name: 'MP7', cn: 'MP7 冲锋枪', price: 1500, killReward: 600,
    damage: 29, armorPen: 0.625, pen: 1.2, headMult: 4, rpm: 750, auto: true, mag: 30, reserve: 120, reload: 2.2, draw: 0.7,
    spread: 0.5, moveSpread: 1.15, airSpread: 3.6, shotSpread: 0.3, spreadRecover: 8, recoilV: 1.15, recoilH: 0.5, recovery: 9,
    rangeMod: 0.9, speed: 1.03, sound: 'gs_mp7', model: { style: 'smg', len: 0.34, barrel: 0.2, stock: 'skel', mag: 'long', color: 0x1f2226 },
  },
  bizon: {
    slot: 'primary', type: 'smg', name: 'PP-Bizon', cn: '野牛冲锋枪', price: 1400, killReward: 600,
    damage: 27, armorPen: 0.58, pen: 1.0, headMult: 4, rpm: 750, auto: true, mag: 64, reserve: 120, reload: 2.6, draw: 0.85,
    spread: 0.55, moveSpread: 1.2, airSpread: 4, shotSpread: 0.32, spreadRecover: 8, recoilV: 1.2, recoilH: 0.55, recovery: 9,
    rangeMod: 0.87, speed: 1.02, sound: 'gs_bizon', model: { style: 'smg', len: 0.38, barrel: 0.16, stock: 'solid', mag: 'drum', color: 0x2f3237 },
  },
  aa12: {
    slot: 'primary', type: 'shotgun', name: 'AA-12', cn: 'AA-12 自动霰弹枪', price: 2600, killReward: 900,
    damage: 17, pellets: 7, armorPen: 0.55, pen: 0.5, headMult: 2.2, rpm: 300, auto: true, mag: 8, reserve: 32, reload: 4.2, draw: 1.0,
    spread: 4.0, moveSpread: 2.0, airSpread: 5.5, shotSpread: 0.35, spreadRecover: 8, recoilV: 3.4, recoilH: 0.9, recovery: 7,
    rangeMod: 0.66, speed: 0.96, sound: 'gs_aa12', model: { style: 'shotgun', len: 0.56, barrel: 0.42, stock: 'solid', drum: true, color: 0x2b2e33 },
  },
  sg553: {
    slot: 'primary', type: 'rifle', name: 'SG 553', cn: 'SG 553 步枪', team: 'T', price: 3000, killReward: 300,
    damage: 30, armorPen: 0.80, pen: 2.2, headMult: 4, rpm: 545, auto: true, mag: 30, reserve: 90, reload: 3.0, draw: 1.0,
    spread: 0.22, scopedSpread: 0.06, moveSpread: 2.4, airSpread: 7, shotSpread: 0.24, spreadRecover: 7, recoilV: 1.4, recoilH: 0.45, recovery: 7,
    rangeMod: 0.98, speed: 0.93, scope: [1.8], sound: 'gs_sg553', model: { style: 'rifle', len: 0.5, barrel: 0.3, stock: 'skel', mag: 'straight', scope: true, color: 0x2c3034 },
  },
  aug: {
    slot: 'primary', type: 'rifle', name: 'AUG', cn: 'AUG 步枪', team: 'CT', price: 3300, killReward: 300,
    damage: 28, armorPen: 0.90, pen: 2.4, headMult: 4, rpm: 600, auto: true, mag: 30, reserve: 90, reload: 3.1, draw: 1.0,
    spread: 0.22, scopedSpread: 0.06, moveSpread: 2.3, airSpread: 6.5, shotSpread: 0.22, spreadRecover: 7.5, recoilV: 1.25, recoilH: 0.4, recovery: 7.5,
    rangeMod: 0.98, speed: 0.93, scope: [1.9], sound: 'gs_aug', model: { style: 'rifle', len: 0.48, barrel: 0.28, stock: 'bullpup', mag: 'short', scope: true, color: 0x3a443c },
  },
  m4a1s: {
    slot: 'primary', type: 'rifle', name: 'M4A1-S', cn: 'M4A1 消音版', team: 'CT', price: 2900, killReward: 300,
    damage: 38, armorPen: 0.70, pen: 1.9, headMult: 4, rpm: 600, auto: true, mag: 20, reserve: 80, reload: 3.1, draw: 0.95,
    spread: 0.22, moveSpread: 2.0, airSpread: 5.5, shotSpread: 0.2, spreadRecover: 7.5, recoilV: 1.15, recoilH: 0.35, recovery: 8,
    rangeMod: 0.99, speed: 0.95, sound: 'gs_m4a1s', model: { style: 'rifle', len: 0.5, barrel: 0.36, stock: 'skel', mag: 'straight', silencer: true, color: 0x23262a },
  },
  g3sg1: {
    slot: 'primary', type: 'sniper', name: 'G3SG1', cn: 'G3SG1 连狙', team: 'T', price: 5000, killReward: 300,
    damage: 80, armorPen: 0.86, pen: 2.8, headMult: 4, rpm: 240, auto: true, mag: 20, reserve: 40, reload: 4.1, draw: 1.25,
    spread: 2.2, scopedSpread: 0.045, moveSpread: 5.5, airSpread: 10, shotSpread: 0.05, spreadRecover: 8, recoilV: 4.2, recoilH: 0.7, recovery: 6,
    rangeMod: 0.99, speed: 0.86, scope: [3.2, 6.5], cycle: 0.26, sound: 'gs_g3sg1', model: { style: 'sniper', len: 0.72, barrel: 0.46, stock: 'sniper', mag: 'drum', scope: true, color: 0x2e3238 },
  },
  scar20: {
    slot: 'primary', type: 'sniper', name: 'SCAR-20', cn: 'SCAR-20 连狙', team: 'CT', price: 5000, killReward: 300,
    damage: 80, armorPen: 0.86, pen: 2.8, headMult: 4, rpm: 240, auto: true, mag: 20, reserve: 40, reload: 4.3, draw: 1.25,
    spread: 2.3, scopedSpread: 0.045, moveSpread: 5.5, airSpread: 10, shotSpread: 0.05, spreadRecover: 8, recoilV: 4.3, recoilH: 0.75, recovery: 6,
    rangeMod: 0.99, speed: 0.85, scope: [3.2, 6.5], cycle: 0.26, sound: 'gs_scar20', model: { style: 'sniper', len: 0.74, barrel: 0.48, stock: 'sniper', mag: 'drum', scope: true, color: 0x4a4e45 },
  },

  /* ------------------- v3.7 新增 10 把枪（32 → 42 把） ------------------- */
  dualberettas: {
    slot: 'secondary', type: 'pistol', name: 'Dual Berettas', cn: '双持贝瑞塔', price: 400, killReward: 300,
    damage: 32, armorPen: 0.57, pen: 1.2, headMult: 4, rpm: 400, auto: false, mag: 30, reserve: 120, reload: 3.0, draw: 0.85,
    spread: 1.05, moveSpread: 1.75, airSpread: 5.5, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.85, recovery: 8,
    rangeMod: 0.87, speed: 1.0, sound: 'gs_dualberettas', model: { style: 'pistol', len: 0.21, color: 0x22252a, slide: 0xb9bec4, dual: true, magLong: true, tac: true },
  },
  p92: {
    slot: 'secondary', type: 'pistol', name: 'QSZ-92G', cn: '92式手枪', price: 350, killReward: 300,
    damage: 35, armorPen: 0.60, pen: 1.2, headMult: 4, rpm: 400, auto: false, mag: 15, reserve: 90, reload: 2.3, draw: 0.65,
    spread: 0.75, moveSpread: 1.5, airSpread: 5, shotSpread: 0.5, spreadRecover: 7, recoilV: 1.9, recoilH: 0.5, recovery: 8,
    rangeMod: 0.89, speed: 1.0, sound: 'gs_p92', model: { style: 'pistol', len: 0.20, color: 0x1d2024, slide: 0x3a3f46, accent: 0x7a1e1e, magLong: true, tac: true },
  },
  vector: {
    slot: 'primary', type: 'smg', name: 'Vector', cn: '短剑冲锋枪', price: 1700, killReward: 600,
    damage: 22, armorPen: 0.62, pen: 1.1, headMult: 4, rpm: 1100, auto: true, mag: 25, reserve: 100, reload: 2.4, draw: 0.8,
    spread: 0.5, moveSpread: 1.1, airSpread: 3.5, shotSpread: 0.3, spreadRecover: 8.5, recoilV: 0.95, recoilH: 0.45, recovery: 9.5,
    rangeMod: 0.86, speed: 1.03, sound: 'gs_vector', model: { style: 'smg', kind: 'vector', len: 0.36, barrel: 0.14, stock: 'skel', mag: 'long', color: 0x202327, accent: 0x2e6f8a },
  },
  mp5sd: {
    slot: 'primary', type: 'smg', name: 'MP5SD', cn: 'MP5SD 消音冲锋枪', price: 1750, killReward: 600,
    damage: 28, armorPen: 0.63, pen: 1.1, headMult: 4, rpm: 750, auto: true, mag: 30, reserve: 120, reload: 2.4, draw: 0.8,
    spread: 0.42, moveSpread: 1.05, airSpread: 3.2, shotSpread: 0.28, spreadRecover: 8, recoilV: 1.1, recoilH: 0.5, recovery: 9,
    rangeMod: 0.9, speed: 1.02, sound: 'gs_mp5sd', model: { style: 'smg', len: 0.36, barrel: 0.26, stock: 'solid', mag: 'curved', silencer: true, color: 0x202327, accent: 0x33373d },
  },
  sawedoff: {
    slot: 'primary', type: 'shotgun', name: 'Sawed-Off', cn: '截短霰弹枪', team: 'T', price: 850, killReward: 900,
    damage: 28, pellets: 8, armorPen: 0.5, pen: 0.4, headMult: 2.2, rpm: 70, auto: false, mag: 2, reserve: 20, reload: 2.6, draw: 0.8,
    spread: 5.2, moveSpread: 1.9, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 5.6, recoilH: 1.2, recovery: 5.5,
    rangeMod: 0.52, speed: 1.0, sound: 'gs_sawedoff', model: { style: 'shotgun', kind: 'sawed', len: 0.34, barrel: 0.24, stock: 'none', pump: false, wood: true, color: 0x2b2b2b },
  },
  spas12: {
    slot: 'primary', type: 'shotgun', name: 'SPAS-12', cn: 'SPAS-12 霰弹枪', price: 1800, killReward: 900,
    damage: 26, pellets: 8, armorPen: 0.52, pen: 0.4, headMult: 2.2, rpm: 80, auto: false, mag: 7, reserve: 32, reload: 3.4, draw: 0.9,
    spread: 3.4, moveSpread: 1.8, airSpread: 5, shotSpread: 0, spreadRecover: 8, recoilV: 4.8, recoilH: 1.0, recovery: 6,
    rangeMod: 0.68, speed: 0.97, sound: 'gs_spas12', model: { style: 'shotgun', kind: 'spas', len: 0.6, barrel: 0.46, stock: 'skel', pump: true, color: 0x23262a },
  },
  hk416: {
    slot: 'primary', type: 'rifle', name: 'HK416', cn: 'HK416 战术步枪', team: 'CT', price: 3000, killReward: 300,
    damage: 33, armorPen: 0.73, pen: 2.0, headMult: 4, rpm: 700, auto: true, mag: 30, reserve: 90, reload: 2.7, draw: 0.95,
    spread: 0.25, moveSpread: 2.1, airSpread: 5.8, shotSpread: 0.23, spreadRecover: 7.2, recoilV: 1.3, recoilH: 0.4, recovery: 7.5,
    rangeMod: 0.98, speed: 0.96, sound: 'gs_hk416', model: { style: 'rifle', len: 0.52, barrel: 0.34, stock: 'skel', mag: 'straight', rail: true, tac: true, holo: true, color: 0x191c20, accent: 0x4a4f57 },
  },
  ak74m: {
    slot: 'primary', type: 'rifle', name: 'AK-74M', cn: 'AK-74M 步枪', team: 'T', price: 2500, killReward: 300,
    damage: 34, armorPen: 0.78, pen: 2.0, headMult: 4, rpm: 650, auto: true, mag: 30, reserve: 90, reload: 2.4, draw: 0.95,
    spread: 0.28, moveSpread: 2.4, airSpread: 6.8, shotSpread: 0.28, spreadRecover: 6.3, recoilV: 1.5, recoilH: 0.56, recovery: 6.8,
    rangeMod: 0.98, speed: 0.97, sound: 'gs_ak74m', model: { style: 'rifle', len: 0.52, barrel: 0.36, stock: 'skel', mag: 'curved', bakelite: true, color: 0x22262b, accent: 0x2c3137 },
  },
  m82: {
    slot: 'primary', type: 'sniper', name: 'M82', cn: 'M82 反器材步枪', price: 6500, killReward: 100,
    damage: 145, armorPen: 0.99, pen: 4.2, headMult: 4, rpm: 55, auto: false, mag: 10, reserve: 30, reload: 4.2, draw: 1.3,
    spread: 2.4, scopedSpread: 0.03, moveSpread: 7.5, airSpread: 13, shotSpread: 0, spreadRecover: 8, recoilV: 9.2, recoilH: 1.4, recovery: 5,
    rangeMod: 0.995, speed: 0.8, scope: [3.5, 8.0], cycle: 1.15, sound: 'gs_m82', model: { style: 'sniper', kind: 'm82', len: 0.78, barrel: 0.52, stock: 'sniper', mag: 'short', scope: true, bipod: true, color: 0x2a2c30, accent: 0x4b4f56 },
  },
  pkm: {
    slot: 'primary', type: 'mg', name: 'PKM', cn: 'PKM 通用机枪', team: 'T', price: 4600, killReward: 300,
    damage: 36, armorPen: 0.82, pen: 2.5, headMult: 4, rpm: 650, auto: true, mag: 100, reserve: 200, reload: 5.4, draw: 1.3,
    spread: 0.5, moveSpread: 3.3, airSpread: 9, shotSpread: 0.26, spreadRecover: 5, recoilV: 1.75, recoilH: 0.9, recovery: 5.5,
    rangeMod: 0.98, speed: 0.9, sound: 'gs_pkm', model: { style: 'mg', len: 0.62, barrel: 0.44, stock: 'solid', mag: 'box', bipod: true, wood: true, color: 0x2c2a28 },
  },

  /* ------------------- v3.7 新增 4 种投掷物 + C4 炸弹 ------------------- */
  frag: {
    slot: 'grenade', type: 'grenade', gtype: 'frag', name: 'Frag Grenade', cn: '破片手雷', price: 350, killReward: 300,
    damage: 118, radius: 10.5, fuse: 2.1, throwSpeed: 16, draw: 0.5, maxCarry: 1, sound: 'he', shrapnel: 18, model: { style: 'nade', gtype: 'frag' },
  },
  stun: {
    slot: 'grenade', type: 'grenade', gtype: 'stun', name: 'Stun Grenade', cn: '震撼弹', price: 250, killReward: 300,
    damage: 0, radius: 9, maxBlind: 2.4, stun: 2.8, fuse: 1.6, throwSpeed: 16, draw: 0.5, maxCarry: 2, sound: 'flash', model: { style: 'nade', gtype: 'stun' },
  },
  incendiary: {
    slot: 'grenade', type: 'grenade', gtype: 'incendiary', name: 'Incendiary', cn: '燃烧弹', price: 400, killReward: 300,
    damage: 24, radius: 3.8, duration: 8, dps: 26, fuse: 1.5, throwSpeed: 15, draw: 0.5, maxCarry: 1, sound: 'molotov', model: { style: 'nade', gtype: 'incendiary' },
  },
  decoy: {
    slot: 'grenade', type: 'grenade', gtype: 'decoy', name: 'Decoy', cn: '诱饵手雷', price: 150, killReward: 300,
    damage: 0, radius: 3, duration: 9, fuse: 0.7, throwSpeed: 15, draw: 0.5, maxCarry: 2, sound: 'flash', model: { style: 'nade', gtype: 'decoy' },
  },
  /* ---------- v4.0 状态手雷：毒气弹 / 冰霜弹 ---------- */
  gas: {
    slot: 'grenade', type: 'grenade', gtype: 'gas', name: 'Gas Grenade', cn: '毒气弹', price: 350, killReward: 300,
    damage: 0, radius: 4.6, duration: 12, fuse: 1.7, throwSpeed: 15, draw: 0.5, maxCarry: 1, sound: 'gas', model: { style: 'nade', gtype: 'gas' },
  },
  cryo: {
    slot: 'grenade', type: 'grenade', gtype: 'cryo', name: 'Cryo Grenade', cn: '冰霜弹', price: 350, killReward: 300,
    damage: 0, radius: 6.5, duration: 3, fuse: 1.5, throwSpeed: 16, draw: 0.5, maxCarry: 1, sound: 'flash', model: { style: 'nade', gtype: 'cryo' },
  },
  c4: {
    slot: 'c4', type: 'c4', gtype: 'c4', name: 'C4', cn: 'C4 炸弹', price: 800, killReward: 300,
    damage: 0, radius: 19, fuse: 35, draw: 0.6, maxCarry: 1, model: { style: 'c4' },
  },

  /* --------------------- v4.30 重武器 · 弹射物（真实弹道模拟） --------------------- */
  rpg7: {
    slot: 'primary', type: 'launcher', ptype: 'rocket', name: 'RPG-7', cn: 'RPG-7 火箭筒', team: 'T', price: 4200, killReward: 300,
    damage: 320, armorPen: 1.0, pen: 0, headMult: 1, rangeMod: 1, rpm: 42, auto: false, mag: 1, reserve: 5, reload: 3.4, draw: 1.15,
    spread: 0.22, moveSpread: 2.6, airSpread: 7, shotSpread: 2.4, spreadRecover: 3.5, recoilV: 8.5, recoilH: 1.6, recovery: 3.5,
    speed: 0.86, radius: 9.5, fuse: 3.0, cycle: 0.55, sound: 'rpg',
    model: { style: 'launcher', kind: 'rpg7' },
  },
  m79: {
    slot: 'primary', type: 'launcher', ptype: 'gl', name: 'M79', cn: 'M79 榴弹发射器', team: 'CT', price: 3400, killReward: 300,
    damage: 140, armorPen: 0.92, pen: 0, headMult: 1, rangeMod: 1, rpm: 50, auto: false, mag: 1, reserve: 8, reload: 2.6, draw: 1.0,
    spread: 0.42, moveSpread: 2.8, airSpread: 7, shotSpread: 2.0, spreadRecover: 4, recoilV: 5.2, recoilH: 1.0, recovery: 4.5,
    speed: 0.92, radius: 5.6, fuse: 2.0, cycle: 0.4, sound: 'gl',
    model: { style: 'launcher', kind: 'm79' },
  },
};

for (const k of Object.keys(WEAPONS)) WEAPONS[k].id = k;

export const NADE_ORDER = ['he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'];

export const BUY_CATEGORIES = [
  { id: 'pistol', name: '手枪', items: ['glock', 'usp', 'p250', 'deagle', 'tec9', 'cz75', 'fiveseven', 'r8', 'dualberettas', 'p92'] },
  { id: 'smg', name: '冲锋枪 · 霰弹枪', items: ['mp9', 'mac10', 'mp5', 'p90', 'ump45', 'mp7', 'bizon', 'vector', 'mp5sd', 'nova', 'mag7', 'xm1014', 'aa12', 'sawedoff', 'spas12'] },
  { id: 'rifle', name: '步枪 · 狙击 · 机枪', items: ['galil', 'famas', 'ak47', 'm4a4', 'sg553', 'aug', 'm4a1s', 'hk416', 'ak74m', 'ssg08', 'awp', 'g3sg1', 'scar20', 'm82', 'm249', 'negev', 'pkm'] },
  { id: 'launcher', name: '重武器 · 弹射物（火箭筒 / 榴弹发射器 · 真实弹道）', items: ['rpg7', 'm79'] },
  { id: 'nade', name: '投掷物（手雷 · 闪光 · 烟雾 · 燃烧 · 毒气 · 冰霜）', items: ['he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'] },
  { id: 'c4', name: '爆破装备（经典团战 · 埋设后 35 秒爆炸）', items: ['c4'] },
];

export const ARMOR_ITEMS = [
  { item: 'kevlar', name: '防弹衣', price: 650, desc: '护甲 +100' },
  { item: 'helmet', name: '防弹衣 + 头盔', price: 1000, desc: '护甲 +100，减免爆头' },
];

export const DEFAULT_PISTOL = { T: 'glock', CT: 'usp' };

/* ------------------------- 第一人称武器模型 v3.7 ------------------------- */
// 全部程序化拼装：机匣分层 / 皮卡汀尼导轨齿槽 / 散热孔 / 弹匣肋条 / 机瞄(带夜光点) /
// 枪口制退器·消音器 / 战术灯与激光 / 全息瞄具 / 两脚架 / 背带环 / 铭牌螺丝 等细节

const _matCache = {};
function mat(color, rough = 0.55, metal = 0.8, tex) {
  const k = color + '_' + rough + '_' + metal + (tex ? '_' + tex : '');
  if (!_matCache[k]) {
    const mm = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 1.0 });
    mm.fog = false;
    // v4.12 表面细节：按材质类型自动套用共享程序化 PBR 贴图（拉丝金属 / 聚合物颗粒 / 橡胶 / 木纹）
    let kind = tex;
    if (!kind && rough >= 0.15) kind = metal >= 0.78 ? 'brushed' : rough >= 0.86 ? 'rubber' : 'polymer';
    if (kind) {
      dressMaterial(mm, kind, { normalScale: kind === 'brushed' ? 0.30 : kind === 'wood' ? 0.42 : 0.26, map: true });
      if (kind === 'brushed') { mm.envMapIntensity = 1.15; }
    }
    _matCache[k] = mm;
  }
  return _matCache[k];
}
function emat(color, intensity = 1.6) {
  const k = 'e' + color + '_' + intensity;
  if (!_matCache[k]) {
    _matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2, emissive: color, emissiveIntensity: intensity });
    _matCache[k].fog = false;
  }
  return _matCache[k];
}
const WOOD = () => mat(0x7a4520, 0.72, 0.05, 'wood');
const WOOD_D = () => mat(0x4e2b14, 0.75, 0.05, 'wood');
const STEEL = (c = 0x3a3d42) => mat(c, 0.38, 0.92);
const DARK = (c = 0x1c1e21) => mat(c, 0.62, 0.45);
const BLK = () => mat(0x111214, 0.5, 0.5);
const SILVER = () => mat(0xc4c8cd, 0.3, 0.95);
const TAN = () => mat(0xb9a27a, 0.78, 0.08);
const RUBBER = () => mat(0x141518, 0.95, 0.02);
const GLASS = () => mat(0x1a2c40, 0.06, 0.92);
const LENS = () => mat(0x16283a, 0.04, 0.95);
const BAKELITE = () => mat(0x863f16, 0.5, 0.15, 'wood');
const RED = () => mat(0xb32222, 0.5, 0.2);
const YEL = () => mat(0xd9b43a, 0.55, 0.2);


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
function cylY(parent, r, len, material, x, y, z, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), material);
  m.position.set(x, y, z); parent.add(m); return m;
}
function coneZ(parent, rFront, rBack, len, material, x, y, z, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rFront, rBack, len, seg), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);       // 前端（-z）半径 = rFront
  parent.add(m); return m;
}
function sph(parent, r, material, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function tor(parent, Rr, tube, material, x, y, z, rx = Math.PI / 2, ry = 0, rz = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(Rr, tube, 8, seg), material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
// 皮卡汀尼导轨：底座 + 一排等距横齿
function picRail(parent, y, z0, z1, material, x = 0, w = 0.028) {
  const len = Math.abs(z1 - z0), zc = (z0 + z1) / 2;
  bx(parent, w, 0.010, len, material, x, y, zc);
  const n = Math.max(3, Math.floor(len / 0.016));
  for (let i = 0; i < n; i++) bx(parent, w + 0.006, 0.007, 0.008, material, x, y + 0.008, z0 + (i + 0.5) * (len / n) * Math.sign(z1 - z0));
}
// 机械瞄具（准星 + 照门），带夜光点
function ironSight(parent, y, zF, zR, material) {
  // 准星护翼
  bx(parent, 0.018, 0.012, 0.026, material, 0, y, zF);
  bx(parent, 0.006, 0.034, 0.008, material, -0.011, y + 0.021, zF);
  bx(parent, 0.006, 0.034, 0.008, material, 0.011, y + 0.021, zF);
  bx(parent, 0.004, 0.026, 0.005, STEEL(0x2a2d31), 0, y + 0.02, zF);
  bx(parent, 0.004, 0.006, 0.004, emat(0x39ffb0, 1.4), 0, y + 0.035, zF);
  // 照门（缺口 + 调节鼓）
  bx(parent, 0.026, 0.014, 0.03, material, 0, y + 0.004, zR);
  bx(parent, 0.006, 0.022, 0.008, material, -0.010, y + 0.019, zR);
  bx(parent, 0.006, 0.022, 0.008, material, 0.010, y + 0.019, zR);
  bx(parent, 0.004, 0.004, 0.004, emat(0x39ffb0, 1.4), 0, y + 0.018, zR);
  cyl(parent, 0.006, 0.016, material, 0.016, y + 0.004, zR, 8);
}
// 全息瞄具（方形护罩 + 镜片 + 准星点）
function holoSight(parent, y, z, material) {
  const g = new THREE.Group(); g.position.set(0, y, z); parent.add(g);
  bx(g, 0.04, 0.012, 0.07, material, 0, 0.005, 0);
  bx(g, 0.04, 0.01, 0.012, material, 0, 0.056, -0.024);
  bx(g, 0.006, 0.048, 0.012, material, -0.017, 0.03, -0.024);
  bx(g, 0.006, 0.048, 0.012, material, 0.017, 0.03, -0.024);
  bx(g, 0.03, 0.04, 0.006, GLASS(), 0, 0.032, -0.024);
  bx(g, 0.004, 0.004, 0.004, emat(0xff3b3b, 2.0), 0, 0.032, -0.028);
  bx(g, 0.006, 0.018, 0.02, material, 0.022, 0.016, 0.004);
  bx(g, 0.008, 0.008, 0.018, emat(0x58ff9a, 1.0), -0.022, 0.018, 0.012);
  return g;
}
// 战术灯 / 激光模块
function tacModule(parent, x, y, z, material, flip = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  bx(g, 0.022, 0.024, 0.06, material, 0, 0, 0);
  cyl(g, 0.011, 0.014, material, 0, 0, -0.034, 10);
  cyl(g, 0.0085, 0.004, emat(0xfff1c4, 1.8), 0, 0, -0.042, 10);
  bx(g, 0.006, 0.008, 0.012, material, 0.012 * flip, 0.004, 0.012);
  return g;
}
// 两脚架（收拢贴在护木下 / 展开）
function bipod(parent, y, z, material, spread = 0.0) {
  bx(parent, 0.036, 0.022, 0.04, material, 0, y + 0.012, z);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.018, y, z); parent.add(leg);
    leg.rotation.z = s * spread;
    bx(leg, 0.01, 0.008, 0.2, material, 0, 0, -0.1);
    bx(leg, 0.016, 0.01, 0.022, RUBBER(), 0, 0, -0.2);
  }
}
// 弹匣（步枪 / 冲锋枪通用）：带肋条 / 观察孔 / 底板
function rifleMag(parent, m, colorHint) {
  const mm = colorHint || DARK(0x25272a);
  const g = new THREE.Group(); parent.add(g);
  const magType = m.mag || 'straight';
  if (magType === 'curved') {
    const mc = m.bakelite ? BAKELITE() : mm;
    bx(g, 0.034, 0.15, 0.068, mc, 0, -0.09, 0.06, -0.12);
    bx(g, 0.034, 0.125, 0.064, mc, 0, -0.205, 0.012, -0.42);
    bx(g, 0.034, 0.10, 0.058, mc, 0, -0.30, -0.06, -0.85);
    bx(g, 0.038, 0.012, 0.064, BLK(), 0, -0.345, -0.108, -0.85);
    for (let i = 0; i < 3; i++) { bx(g, 0.037, 0.008, 0.062, mc, 0, -0.05 - i * 0.045, 0.075 - i * 0.018, -0.2 - i * 0.15); }
  } else if (magType === 'short') {
    bx(g, 0.038, 0.10, 0.078, mm, 0, -0.095, 0.055);
    bx(g, 0.042, 0.012, 0.084, BLK(), 0, -0.15, 0.055);
  } else {
    bx(g, 0.034, 0.21, 0.07, mm, 0, -0.155, 0.06, -0.06);
    bx(g, 0.038, 0.012, 0.076, BLK(), 0, -0.265, 0.052);
    // 肋条 + 侧面观察孔
    for (let i = 0; i < 5; i++) {
      bx(g, 0.036, 0.008, 0.012, mm, 0, -0.065 - i * 0.04, 0.03 - i * 0.002);
      bx(g, 0.039, 0.016, 0.008, mm, 0, -0.062 - i * 0.04, 0.075 - i * 0.002);
    }
  }
  return g;
}
// 全息/光学瞄准镜（高倍镜）
function scopeTube(parent, y, z, long, material, lensMat) {
  const g = new THREE.Group(); g.position.set(0, y, z); parent.add(g);
  cyl(g, 0.024, long * 0.62, material, 0, 0, 0, 18);
  coneZ(g, 0.032, 0.024, 0.06, material, 0, 0, -long * 0.5, 20);
  cyl(g, 0.034, 0.05, material, 0, 0, -long * 0.5 - 0.04, 20);        // 物镜遮光罩
  cyl(g, 0.0325, 0.004, lensMat, 0, 0, -long * 0.5 - 0.066, 20);      // 物镜镜片
  cyl(g, 0.028, 0.05, material, 0, 0, long * 0.42, 18);               // 目镜
  cyl(g, 0.024, 0.004, lensMat, 0, 0, long * 0.447, 18);
  // 调节旋钮（顶部 + 右侧）
  const tur1 = cylY(g, 0.011, 0.03, material, 0, 0.036, 0.0, 10);
  cyl(g, 0.011, 0.026, material, 0.03, 0, 0.0, 10);
  bx(g, 0.008, 0.008, 0.008, emat(0x66d9ff, 1.0), 0, 0.052, 0.0);
  // 镜环
  for (const dz of [-long * 0.24, long * 0.16]) {
    tor(g, 0.026, 0.008, material, 0, 0, dz, Math.PI / 2, 0, 0, 16);
    bx(g, 0.024, 0.036, 0.016, material, 0, -0.03, dz);
  }
  return g;
}

/* ── 步枪 ── */
function buildRifle(g, m, def) {
  const body = mat(m.color || 0x25282c, 0.46, 0.82);
  const accent = m.accent !== undefined ? mat(m.accent, 0.55, 0.45) : body;
  const wood = m.wood ? WOOD() : accent;
  const metal = STEEL(0x24272b);
  const dark = DARK(0x17191c);
  const L = m.len || 0.5, B = m.barrel || 0.34;
  // 上 / 下机匣
  bx(g, 0.054, 0.056, L * 0.62, body, 0, 0.022, 0.03);
  bx(g, 0.05, 0.046, L * 0.46, accent, 0, -0.026, 0.055);
  bx(g, 0.058, 0.012, L * 0.64, body, 0, 0.048, 0.03);               // 机匣盖
  bx(g, 0.02, 0.02, 0.05, body, 0, 0.052, 0.15);                    // 机匣尾
  // 抛壳口 + 挡壳块 + 拉机柄
  bx(g, 0.006, 0.022, 0.085, dark, 0.028, 0.03, -0.012);
  bx(g, 0.008, 0.028, 0.016, metal, 0.03, 0.028, 0.045);
  bx(g, 0.018, 0.012, 0.018, metal, 0.036, 0.038, 0.105);
  bx(g, 0.012, 0.008, 0.07, metal, 0.03, 0.038, 0.07);
  // 快慢机 / 弹匣卡笋 / 销钉
  cyl(g, 0.008, 0.008, metal, -0.03, -0.01, 0.075, 8);
  bx(g, 0.008, 0.012, 0.03, metal, -0.03, -0.014, 0.06, 0, 0, 0.5);
  bx(g, 0.008, 0.02, 0.012, metal, 0.028, -0.02, 0.035);
  for (const z of [-0.08, 0.11]) bx(g, 0.058, 0.008, 0.008, metal, 0, -0.012, z);
  // 护木 / 导轨
  const hgZ = -L * 0.58 - B * 0.26;
  bx(g, 0.054, 0.068, B * 0.74, wood, 0, 0.014, hgZ);
  bx(g, 0.05, 0.012, B * 0.7, dark, 0, -0.026, hgZ);
  if (m.rail) picRail(g, 0.052, hgZ - B * 0.34, hgZ + B * 0.32, dark);
  else bx(g, 0.03, 0.01, B * 0.66, dark, 0, 0.051, hgZ);
  // 散热孔（护木两侧）
  for (let i = 0; i < 5; i++) {
    const z = hgZ - B * 0.28 + i * B * 0.14;
    bx(g, 0.056, 0.016, 0.026, dark, 0, 0.016, z);
  }
  // 侧导轨 / 握把片
  bx(g, 0.008, 0.02, B * 0.5, dark, 0.03, 0.012, hgZ);
  // 枪管 + 导气箍 + 导气管
  cyl(g, 0.011, B, metal, 0, 0.032, -L * 0.6 - B * 0.42, 16);
  bx(g, 0.03, 0.034, 0.03, metal, 0, 0.042, -L * 0.6 - B * 0.76);
  cyl(g, 0.006, B * 0.58, metal, 0, 0.054, -L * 0.6 - B * 0.40, 8);
  // 枪口
  if (m.silencer) {
    cyl(g, 0.026, 0.22, mat(0x17191c, 0.5, 0.62), 0, 0.032, -L * 0.6 - B - 0.09, 18);
    for (let i = 0; i < 3; i++) cyl(g, 0.028, 0.008, mat(0x2b2e33, 0.4, 0.85), 0, 0.032, -L * 0.6 - B - 0.02 - i * 0.07, 18);
    cyl(g, 0.02, 0.006, BLK(), 0, 0.032, -L * 0.6 - B - 0.203, 16);
  } else {
    coneZ(g, 0.016, 0.013, 0.06, metal, 0, 0.032, -L * 0.6 - B * 0.96 - 0.03);
    for (let i = 0; i < 3; i++) bx(g, 0.036, 0.005, 0.008, dark, 0, 0.032, -L * 0.6 - B * 0.96 - 0.018 - i * 0.016);
  }
  // 机瞄 / 瞄具
  ironSight(g, 0.058, -L * 0.6 - B * 0.86, 0.115, dark);
  if (m.scope) scopeTube(g, 0.118, -0.055, 0.22, mat(0x15171a, 0.35, 0.85), LENS());
  if (m.holo) holoSight(g, 0.06, 0.01, dark);
  if (m.tac) { tacModule(g, 0.04, 0.014, hgZ - 0.05, dark, 1); }
  // 弹匣
  rifleMag(g, m, m.mag === 'curved' && m.bakelite ? BAKELITE() : null);
  // 握把（带防滑纹 + 底盖）
  const grip = new THREE.Group(); g.add(grip);
  bx(grip, 0.04, 0.125, 0.056, m.wood ? WOOD_D() : dark, 0, -0.108, 0.145, 0.30);
  for (let i = 0; i < 4; i++) bx(grip, 0.042, 0.012, 0.058, RUBBER(), 0, -0.075 - i * 0.026, 0.138 - i * 0.008, 0.30);
  bx(grip, 0.042, 0.012, 0.058, dark, 0, -0.172, 0.163, 0.30);
  // 扳机护圈 + 扳机
  bx(g, 0.008, 0.008, 0.085, metal, 0, -0.078, 0.075);
  bx(g, 0.008, 0.032, 0.008, metal, 0, -0.062, 0.035);
  bx(g, 0.007, 0.028, 0.007, metal, 0, -0.056, 0.075, 0.3);
  // 枪托
  if (m.stock === 'solid') {
    bx(g, 0.042, 0.092, 0.25, m.wood ? WOOD() : accent, 0, -0.012, 0.36, -0.05);
    bx(g, 0.046, 0.122, 0.032, RUBBER(), 0, -0.03, 0.498);
    bx(g, 0.03, 0.02, 0.12, dark, 0, 0.04, 0.37);
  } else if (m.stock === 'skel') {
    bx(g, 0.026, 0.026, 0.24, body, 0, 0.032, 0.34);
    bx(g, 0.026, 0.022, 0.22, body, 0, -0.048, 0.33);
    bx(g, 0.032, 0.03, 0.03, body, 0, -0.008, 0.3);
    bx(g, 0.046, 0.118, 0.03, RUBBER(), 0, -0.006, 0.474);
    bx(g, 0.034, 0.03, 0.1, accent, 0, 0.05, 0.385);                // 贴腮
  } else if (m.stock === 'bullpup') {
    bx(g, 0.05, 0.10, 0.17, body, 0, -0.006, 0.33);
    bx(g, 0.05, 0.034, 0.16, accent, 0, 0.052, 0.33);
    bx(g, 0.05, 0.13, 0.03, RUBBER(), 0, -0.012, 0.43);
    bx(g, 0.02, 0.05, 0.08, dark, 0.026, -0.01, 0.34);
  } else {
    bx(g, 0.02, 0.02, 0.06, body, 0, 0.02, 0.27);
  }
  // 背带环
  tor(g, 0.012, 0.003, metal, 0.032, 0.02, 0.42, 0, Math.PI / 2, 0, 10);
  tor(g, 0.012, 0.003, metal, -0.032, 0.01, hgZ, 0, Math.PI / 2, 0, 10);
}

/* ── 冲锋枪 ── */
function buildSmg(g, m) {
  const body = mat(m.color || 0x25272b, 0.46, 0.8);
  const accent = m.accent !== undefined ? mat(m.accent, 0.55, 0.45) : body;
  const metal = STEEL(0x24272b), dark = DARK(0x15171b);
  const L = m.len || 0.34, B = m.barrel || 0.18;
  if (m.kind === 'vector') {
    // 短剑（KRISS Vector）：方厚机匣 + 斜置超级 V 弹匣井 + 顶部导轨
    bx(g, 0.06, 0.062, L * 0.78, body, 0, 0.03, 0.02);
    bx(g, 0.054, 0.07, L * 0.62, accent, 0, -0.036, 0.04);
    bx(g, 0.048, 0.034, L * 0.74, body, 0, 0.068, -0.02);
    picRail(g, 0.088, -L * 0.82, L * 0.3, dark);
    // 弹匣井（前倾）
    bx(g, 0.044, 0.15, 0.08, dark, 0, -0.13, 0.0, 0.18);
    bx(g, 0.036, 0.2, 0.066, DARK(0x26282b), 0, -0.24, 0.035, 0.24);
    for (let i = 0; i < 4; i++) bx(g, 0.038, 0.008, 0.07, dark, 0, -0.17 - i * 0.035, 0.015 + i * 0.008, 0.24);
    bx(g, 0.04, 0.014, 0.072, BLK(), 0, -0.335, 0.052, 0.24);
    // 短枪管 + 方形补偿器
    cyl(g, 0.011, B, metal, 0, 0.036, -L * 0.5 - B * 0.4, 14);
    bx(g, 0.03, 0.03, 0.055, metal, 0, 0.036, -L * 0.5 - B - 0.02);
    for (let i = 0; i < 3; i++) bx(g, 0.034, 0.006, 0.008, dark, 0, 0.036, -L * 0.5 - B - 0.005 - i * 0.014);
    // 护木两侧导轨 + 灯
    bx(g, 0.07, 0.024, L * 0.42, body, 0, 0.018, -L * 0.36);
    tacModule(g, 0.04, 0.016, -L * 0.42, dark, 1);
    // 握把 / 扳机
    bx(g, 0.04, 0.12, 0.055, dark, 0, -0.1, 0.135, 0.28);
    for (let i = 0; i < 4; i++) bx(g, 0.042, 0.01, 0.058, RUBBER(), 0, -0.07 - i * 0.026, 0.13 - i * 0.008, 0.28);
    bx(g, 0.008, 0.008, 0.08, metal, 0, -0.075, 0.06);
    bx(g, 0.008, 0.03, 0.008, metal, 0, -0.06, 0.02);
    bx(g, 0.007, 0.026, 0.007, metal, 0, -0.055, 0.06, 0.3);
    // 导轨式折叠托（展开）
    bx(g, 0.022, 0.022, 0.22, body, 0, 0.036, 0.29);
    bx(g, 0.022, 0.018, 0.2, body, 0, -0.03, 0.28);
    bx(g, 0.044, 0.1, 0.026, RUBBER(), 0, 0.0, 0.4);
    ironSight(g, 0.095, -L * 0.72, 0.11, dark);
    return;
  }
  if (m.mag === 'p90') {
    // P90：无托一体枪身 + 顶部水平弹匣 + 下部扳机护圈
    bx(g, 0.064, 0.085, L, body, 0, 0.012, 0.02);
    bx(g, 0.05, 0.03, L * 0.7, accent, 0, 0.062, 0.0);
    bx(g, 0.03, 0.014, L * 0.62, mat(0x8a8f96, 0.55, 0.35), 0, 0.084, 0.0);      // 顶部弹匣
    bx(g, 0.046, 0.05, 0.12, dark, 0, -0.05, -0.08);
    bx(g, 0.036, 0.11, 0.05, dark, 0, -0.095, 0.085, 0.3);
    bx(g, 0.03, 0.04, 0.1, body, 0, -0.075, 0.02);
    cyl(g, 0.011, 0.05, metal, 0, 0.012, -L * 0.5 - 0.02, 12);
    cyl(g, 0.018, 0.04, metal, 0, 0.012, -L * 0.5 - 0.045, 12);
    picRail(g, 0.098, -L * 0.36, 0.12, dark);
    ironSight(g, 0.105, -L * 0.42, 0.1, dark);
    for (const s of [-1, 1]) bx(g, 0.006, 0.05, L * 0.3, accent, s * 0.034, 0.02, 0.04);
    return;
  }
  // 通用冲锋枪
  bx(g, 0.05, 0.07, L * 0.9, body, 0, 0.026, 0.03);
  bx(g, 0.046, 0.034, L * 0.74, accent, 0, -0.022, 0.03);
  bx(g, 0.03, 0.01, L * 0.78, dark, 0, 0.066, 0.0);
  picRail(g, 0.068, -L * 0.4, L * 0.2, dark, 0, 0.028);
  // 抛壳口 / 拉机柄
  bx(g, 0.006, 0.018, 0.06, dark, 0.026, 0.03, -0.035);
  bx(g, 0.014, 0.012, 0.02, metal, 0.032, 0.034, 0.045);
  bx(g, 0.008, 0.008, 0.05, metal, 0.03, 0.034, 0.015);
  // 枪管 + 护木 / 散热槽
  cyl(g, 0.011, B, metal, 0, 0.03, -L * 0.5 - B * 0.42, 14);
  bx(g, 0.04, 0.05, B * 0.55, accent, 0, 0.014, -L * 0.5 - B * 0.22);
  for (let i = 0; i < 3; i++) bx(g, 0.043, 0.012, 0.02, dark, 0, 0.016, -L * 0.5 - B * 0.1 - i * B * 0.14);
  if (m.silencer) {
    cyl(g, 0.025, 0.21, mat(0x17191c, 0.5, 0.6), 0, 0.03, -L * 0.5 - B - 0.085, 18);
    cyl(g, 0.027, 0.01, mat(0x2b2e33, 0.4, 0.85), 0, 0.03, -L * 0.5 - B - 0.195, 18);
  } else {
    coneZ(g, 0.013, 0.011, 0.045, metal, 0, 0.03, -L * 0.5 - B * 0.96 - 0.02);
  }
  // 握把 + 扳机
  bx(g, 0.04, 0.115, 0.052, dark, 0, -0.095, 0.125, 0.3);
  for (let i = 0; i < 4; i++) bx(g, 0.042, 0.01, 0.054, RUBBER(), 0, -0.07 - i * 0.024, 0.12 - i * 0.007, 0.3);
  bx(g, 0.008, 0.008, 0.07, metal, 0, -0.07, 0.06);
  bx(g, 0.008, 0.028, 0.008, metal, 0, -0.056, 0.028);
  bx(g, 0.007, 0.024, 0.007, metal, 0, -0.052, 0.06, 0.3);
  // 弹匣
  rifleMag(g, m);
  // 枪托
  if (m.stock === 'skel') {
    bx(g, 0.022, 0.022, 0.2, body, 0, 0.03, 0.28);
    bx(g, 0.022, 0.018, 0.18, body, 0, -0.04, 0.27);
    bx(g, 0.04, 0.1, 0.026, RUBBER(), 0, -0.004, 0.385);
  } else if (m.stock === 'solid') {
    bx(g, 0.044, 0.085, 0.21, body, 0, -0.004, 0.3);
    bx(g, 0.046, 0.1, 0.026, RUBBER(), 0, -0.008, 0.42);
    bx(g, 0.03, 0.018, 0.1, accent, 0, 0.046, 0.3);
  }
  // 机瞄 / 前握把
  ironSight(g, 0.078, -L * 0.42, 0.105, dark);
  if (m.foregrip) bx(g, 0.03, 0.09, 0.035, dark, 0, -0.04, -L * 0.5 - B * 0.2, 0.12);
}

/* ── 霰弹枪 ── */
function buildShotgun(g, m) {
  const body = mat(m.color || 0x2b2b2b, 0.46, 0.82);
  const furniture = m.wood ? WOOD() : body;
  const metal = STEEL(0x24272b), dark = DARK(0x17191c);
  const L = m.len || 0.6, B = m.barrel || 0.45;
  if (m.kind === 'sawed') {
    // 截短双管霰弹枪：两根并列枪管 + 木握把
    cyl(g, 0.014, B, metal, -0.012, 0.03, -L * 0.5 - B * 0.35, 14);
    cyl(g, 0.014, B, metal, 0.012, 0.03, -L * 0.5 - B * 0.35, 14);
    for (let i = 0; i < 3; i++) bx(g, 0.056, 0.006, 0.014, dark, 0, 0.03, -L * 0.5 - B * 0.12 - i * B * 0.24);   // 箍带
    bx(g, 0.05, 0.05, 0.1, metal, 0, 0.01, -L * 0.14);                  // 机匣
    bx(g, 0.058, 0.012, 0.04, metal, 0, 0.042, -L * 0.14);
    bx(g, 0.04, 0.14, 0.06, WOOD_D(), 0, -0.085, 0.055, 0.42);         // 握把
    bx(g, 0.042, 0.012, 0.06, RUBBER(), 0, -0.155, 0.068, 0.42);
    bx(g, 0.04, 0.035, 0.1, WOOD(), 0, -0.035, 0.03, -0.12);           // 护木
    bx(g, 0.008, 0.03, 0.03, metal, 0, -0.04, 0.075, 0.3);             // 扳机
    tor(g, 0.016, 0.003, metal, 0, -0.07, 0.06, 0, 0, Math.PI / 2, 10);
    bx(g, 0.008, 0.02, 0.008, metal, 0, 0.05, -L * 0.5 - B * 0.94);    // 准星珠
    return;
  }
  if (m.kind === 'spas') {
    // SPAS-12：钢制枪管 + 带孔隔热罩 + 折叠托 + 下挂管式弹仓
    bx(g, 0.056, 0.08, L * 0.42, body, 0, 0.006, 0.04);
    bx(g, 0.05, 0.022, L * 0.36, body, 0, 0.052, 0.02);
    cyl(g, 0.015, B, metal, 0, 0.035, -L * 0.2 - B * 0.42, 16);
    cyl(g, 0.013, B * 0.82, metal, 0, 0.0, -L * 0.2 - B * 0.36, 14);
    // 隔热罩（带一排圆孔）
    bx(g, 0.046, 0.016, B * 0.72, metal, 0, 0.062, -L * 0.2 - B * 0.42);
    for (let i = 0; i < 6; i++) cyl(g, 0.008, 0.044, dark, 0, 0.058, -L * 0.2 - B * 0.16 - i * B * 0.11, 10).rotation.set(0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) cyl(g, 0.0065, 0.006, dark, s * 0.024, 0.048, -L * 0.2 - B * 0.2 - i * B * 0.12, 8).rotation.set(0, 0, Math.PI / 2);
    }
    // 泵动护木
    const pump = bx(g, 0.05, 0.052, 0.17, dark, 0, 0.0, -L * 0.2 - B * 0.36);
    for (let i = 0; i < 6; i++) bx(pump, 0.052, 0.054, 0.008, RUBBER(), 0, 0, -0.07 + i * 0.028);
    g.userData.pump = pump;
    // 折叠托（展开骨架）
    bx(g, 0.026, 0.03, 0.26, body, 0, 0.028, 0.32);
    bx(g, 0.026, 0.022, 0.24, body, 0, -0.048, 0.31);
    bx(g, 0.03, 0.06, 0.03, body, 0, -0.01, 0.45);
    bx(g, 0.044, 0.11, 0.026, RUBBER(), 0, -0.01, 0.47);
    bx(g, 0.042, 0.018, 0.14, dark, 0, 0.04, 0.3);
    // 握把 + 扳机
    bx(g, 0.04, 0.115, 0.055, dark, 0, -0.085, 0.115, 0.3);
    for (let i = 0; i < 4; i++) bx(g, 0.042, 0.01, 0.057, RUBBER(), 0, -0.06 - i * 0.025, 0.11 - i * 0.007, 0.3);
    bx(g, 0.008, 0.008, 0.08, metal, 0, -0.07, 0.045);
    bx(g, 0.008, 0.03, 0.008, metal, 0, -0.055, 0.015);
    bx(g, 0.007, 0.026, 0.007, metal, 0, -0.052, 0.05, 0.3);
    // 顶部导轨 / 机瞄
    picRail(g, 0.066, -L * 0.15, L * 0.16, dark);
    ironSight(g, 0.08, -L * 0.2 - B * 0.9, 0.09, dark);
    return;
  }
  // 通用泵动/半自动霰弹枪
  bx(g, 0.056, 0.082, L * 0.45, body, 0, 0.016, 0.06);
  bx(g, 0.05, 0.016, L * 0.32, body, 0, 0.058, 0.035);
  bx(g, 0.006, 0.02, 0.07, dark, 0.028, 0.02, 0.02);
  cyl(g, 0.015, B, metal, 0, 0.038, -L * 0.28 - B * 0.4, 16);
  cyl(g, 0.0135, B * 0.82, metal, 0, 0.004, -L * 0.28 - B * 0.36, 14);      // 管式弹仓
  cyl(g, 0.016, 0.02, metal, 0, 0.004, -L * 0.28 - B * 0.78, 14);            // 弹仓帽
  const pump = bx(g, 0.05, 0.05, 0.16, furniture, 0, 0.002, -L * 0.28 - B * 0.38);
  for (let i = 0; i < 6; i++) bx(pump, 0.052, 0.054, 0.008, RUBBER(), 0, 0, -0.065 + i * 0.026);
  g.userData.pump = pump;
  // 散热肋条
  bx(g, 0.006, 0.006, B * 0.86, STEEL(0x1f2225), 0, 0.0575, -L * 0.28 - B * 0.42);
  for (let i = 0; i < 5; i++) bx(g, 0.04, 0.008, 0.012, dark, 0, 0.045, -L * 0.28 - B * 0.1 - i * B * 0.14);
  // 机匣侧面弹壳架
  for (let i = 0; i < 4; i++) {
    bx(g, 0.022, 0.034, 0.022, RED(), 0.036, -0.008, 0.07 - i * 0.034);
    bx(g, 0.022, 0.008, 0.022, YEL(), 0.036, 0.012, 0.07 - i * 0.034);
  }
  // 握把 / 扳机
  bx(g, 0.04, 0.11, 0.055, dark, 0, -0.085, 0.12, 0.3);
  for (let i = 0; i < 4; i++) bx(g, 0.042, 0.01, 0.057, RUBBER(), 0, -0.06 - i * 0.025, 0.115 - i * 0.007, 0.3);
  bx(g, 0.008, 0.008, 0.075, metal, 0, -0.07, 0.05);
  bx(g, 0.008, 0.03, 0.008, metal, 0, -0.055, 0.02);
  bx(g, 0.007, 0.026, 0.007, metal, 0, -0.052, 0.055, 0.3);
  if (m.drum) {
    const dm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 20), mat(0x1e2023, 0.45, 0.8));
    dm.rotation.z = Math.PI / 2; dm.position.set(0, -0.1, -0.04); g.add(dm);
    cylY(g, 0.03, 0.08, dark, 0, -0.06, -0.04, 12);
  }
  if (m.mag === 'straight') bx(g, 0.04, 0.14, 0.08, dark, 0, -0.10, -0.02);
  // 枪托
  if (m.stock === 'solid') {
    bx(g, 0.044, 0.088, 0.28, furniture, 0, -0.018, 0.39, -0.08);
    bx(g, 0.048, 0.118, 0.032, RUBBER(), 0, -0.042, 0.535);
  } else {
    bx(g, 0.04, 0.115, 0.056, dark, 0, -0.08, 0.23, 0.3);
    bx(g, 0.042, 0.012, 0.06, RUBBER(), 0, -0.145, 0.24, 0.3);
  }
  // 准星珠 + 顶部导轨
  bx(g, 0.008, 0.022, 0.008, metal, 0, 0.072, -L * 0.28 - B * 0.88);
  bx(g, 0.005, 0.006, 0.005, emat(0xfff0a0, 1.4), 0, 0.085, -L * 0.28 - B * 0.88);
  picRail(g, 0.064, -L * 0.2, L * 0.2, dark, 0, 0.026);
}

/* ── 狙击步枪 ── */
function buildSniper(g, m) {
  const body = mat(m.color || 0x41553a, 0.55, 0.35);
  const accent = m.accent !== undefined ? mat(m.accent, 0.5, 0.5) : body;
  const metal = STEEL(0x23262a), dark = DARK(0x16181b);
  const L = m.len || 0.7, B = m.barrel || 0.45;
  if (m.kind === 'm82') {
    // M82 反器材步枪：巨大方机匣 + 粗长开槽枪管 + 巨型制退器 + 弹匣 + 展开脚架
    bx(g, 0.07, 0.095, L * 0.56, body, 0, 0.01, 0.03);
    bx(g, 0.06, 0.035, L * 0.5, accent, 0, 0.062, 0.02);
    bx(g, 0.06, 0.05, 0.26, body, 0, -0.03, 0.32, -0.06);
    bx(g, 0.066, 0.125, 0.03, RUBBER(), 0, -0.045, 0.46);
    bx(g, 0.05, 0.03, 0.14, dark, 0, 0.058, 0.3);                    // 贴腮
    bx(g, 0.04, 0.12, 0.06, dark, 0, -0.1, 0.15, 0.3);               // 握把
    bx(g, 0.008, 0.008, 0.09, metal, 0, -0.088, 0.085);
    bx(g, 0.007, 0.028, 0.007, metal, 0, -0.07, 0.095, 0.3);
    // 粗枪管 + 散热槽
    cyl(g, 0.017, B, metal, 0, 0.032, -L * 0.52 - B * 0.42, 18);
    for (let i = 0; i < 6; i++) cyl(g, 0.0185, 0.014, dark, 0, 0.032, -L * 0.52 - B * 0.2 - i * B * 0.12, 16);
    bx(g, 0.05, 0.05, 0.1, body, 0, 0.03, -L * 0.52 - B * 0.1);      // 枪管护套
    // 巨型多室制退器
    bx(g, 0.05, 0.042, 0.15, metal, 0, 0.032, -L * 0.52 - B * 0.96 - 0.07);
    for (let i = 0; i < 3; i++) bx(g, 0.056, 0.034, 0.018, dark, 0, 0.032, -L * 0.52 - B * 0.96 - 0.02 - i * 0.045);
    bx(g, 0.056, 0.048, 0.026, metal, 0, 0.032, -L * 0.52 - B * 0.96 - 0.14);
    // 盒式弹匣
    bx(g, 0.05, 0.14, 0.12, dark, 0, -0.115, 0.0);
    bx(g, 0.054, 0.014, 0.128, metal, 0, -0.19, 0.0);
    for (let i = 0; i < 3; i++) bx(g, 0.054, 0.01, 0.124, dark, 0, -0.06 - i * 0.04, 0.0);
    // 提把
    bx(g, 0.01, 0.03, 0.02, metal, 0, 0.095, -L * 0.18);
    bx(g, 0.01, 0.03, 0.02, metal, 0, 0.095, -L * 0.34);
    bx(g, 0.014, 0.012, 0.18, dark, 0, 0.108, -L * 0.26);
    // 瞄准镜
    scopeTube(g, 0.135, -0.06, 0.3, mat(0x14161a, 0.35, 0.85), LENS());
    // 脚架（展开）
    bipod(g, -0.045, -L * 0.52 - B * 0.52, metal, 0.42);
    return;
  }
  // 通用栓动狙击枪
  bx(g, 0.058, 0.078, L * 0.46, body, 0, 0.008, 0.06);
  bx(g, 0.05, 0.05, L * 0.4, accent, 0, 0.058, 0.02);
  bx(g, 0.052, 0.088, 0.32, body, 0, -0.035, 0.33, -0.08);
  bx(g, 0.054, 0.12, 0.03, RUBBER(), 0, -0.05, 0.505);
  bx(g, 0.046, 0.05, 0.14, body, 0, -0.07, 0.2);
  bx(g, 0.042, 0.12, 0.056, dark, 0, -0.098, 0.16, 0.3);
  for (let i = 0; i < 4; i++) bx(g, 0.044, 0.01, 0.058, RUBBER(), 0, -0.072 - i * 0.025, 0.152 - i * 0.008, 0.3);
  bx(g, 0.008, 0.008, 0.08, metal, 0, -0.078, 0.08);
  bx(g, 0.007, 0.026, 0.007, metal, 0, -0.058, 0.088, 0.3);
  // 枪管 + 枪口制退器
  cyl(g, 0.013, B, metal, 0, 0.035, -L * 0.5 - B * 0.38, 16);
  for (let i = 0; i < 4; i++) cyl(g, 0.0145, 0.012, dark, 0, 0.035, -L * 0.5 - B * 0.1 - i * B * 0.16, 12);
  bx(g, 0.032, 0.032, 0.075, metal, 0, 0.035, -L * 0.5 - B * 0.9 - 0.025);
  for (let i = 0; i < 2; i++) bx(g, 0.036, 0.026, 0.012, dark, 0, 0.035, -L * 0.5 - B * 0.9 - 0.01 - i * 0.025);
  bx(g, 0.046, 0.055, B * 0.5, body, 0, 0.022, -L * 0.5 - B * 0.2);
  bx(g, 0.006, 0.012, B * 0.42, dark, 0.026, 0.03, -L * 0.5 - B * 0.2);
  // 弹匣
  if (m.mag === 'drum') bx(g, 0.046, 0.16, 0.11, dark, 0, -0.125, -0.06);
  else bx(g, 0.038, 0.10, 0.086, dark, 0, -0.092, -0.055);
  bx(g, 0.042, 0.012, 0.09, metal, 0, -0.144, -0.055);
  // 瞄准镜
  scopeTube(g, 0.128, -0.06, 0.3, mat(0x14161a, 0.35, 0.85), LENS());
  // 拉栓 + 枪机球头
  const bolt = cyl(g, 0.009, 0.09, STEEL(0xc8ccd0), 0.062, 0.048, 0.115, 10); g.userData.bolt = bolt;
  sph(g, 0.014, STEEL(0x2a2d31), 0.11, 0.04, 0.115, 1, 1, 1, 10);
  bx(g, 0.004, 0.004, 0.08, metal, 0.033, 0.03, 0.05);               // 抛壳口导轨
  // 脚架（收拢）
  bipod(g, -0.03, -L * 0.5 - B * 0.55, metal, 0.0);
  // 背带环
  tor(g, 0.013, 0.003, metal, 0.03, -0.01, 0.42, 0, Math.PI / 2, 0, 10);
}

/* ── 机枪 ── */
function buildMg(g, m) {
  const body = mat(m.color || 0x2b2d30, 0.46, 0.82);
  const wood = m.wood ? WOOD() : body;
  const metal = STEEL(0x24272b), dark = DARK(0x17191c);
  const L = m.len || 0.6, B = m.barrel || 0.4;
  bx(g, 0.07, 0.095, L * 0.5, body, 0, 0.012, 0.05);
  bx(g, 0.062, 0.024, L * 0.46, body, 0, 0.07, 0.04);
  bx(g, 0.006, 0.022, 0.09, dark, 0.036, 0.02, 0.0);                  // 抛壳口
  bx(g, 0.014, 0.012, 0.03, metal, 0.042, 0.03, 0.08);                // 拉机柄
  // 枪管 + 散热片 / 散热筒
  cyl(g, 0.014, B, metal, 0, 0.035, -L * 0.5 - B * 0.42, 16);
  if (m.wood) {
    for (let i = 0; i < 7; i++) cyl(g, 0.018, 0.016, metal, 0, 0.035, -L * 0.5 - B * 0.1 - i * B * 0.11, 14);
  } else {
    cyl(g, 0.022, 0.2, STEEL(0x3a3d42), 0, 0.035, -L * 0.5 - B * 0.55);
    for (let i = 0; i < 5; i++) cyl(g, 0.0235, 0.01, dark, 0, 0.035, -L * 0.5 - B * 0.42 - i * B * 0.1, 14);
  }
  bx(g, 0.04, 0.05, 0.24, body, 0, 0.02, -L * 0.5 - B * 0.25);
  // 提把
  bx(g, 0.01, 0.035, 0.02, metal, 0, 0.095, -L * 0.5 - B * 0.45);
  bx(g, 0.01, 0.035, 0.02, metal, 0, 0.095, -L * 0.5 - B * 0.25);
  bx(g, 0.014, 0.012, 0.2, dark, 0, 0.112, -L * 0.5 - B * 0.35);
  // 弹箱 + 弹链
  bx(g, 0.11, 0.17, 0.15, mat(0x3d4a35, 0.75, 0.25), -0.015, -0.13, 0.0);
  bx(g, 0.114, 0.016, 0.154, mat(0x2f3a29, 0.7, 0.25), -0.015, -0.05, 0.0);
  for (let i = 0; i < 5; i++) {
    bx(g, 0.022, 0.014, 0.012, mat(0xc9a43a, 0.35, 0.95), -0.03 + (i % 2) * 0.045, -0.035 - i * 0.02, -0.06 + i * 0.01);
  }
  // 握把 / 扳机
  bx(g, 0.04, 0.12, 0.056, m.wood ? WOOD_D() : dark, 0, -0.092, 0.15, 0.3);
  for (let i = 0; i < 4; i++) bx(g, 0.042, 0.01, 0.058, RUBBER(), 0, -0.065 - i * 0.025, 0.143 - i * 0.008, 0.3);
  bx(g, 0.008, 0.008, 0.08, metal, 0, -0.07, 0.07);
  bx(g, 0.007, 0.026, 0.007, metal, 0, -0.052, 0.078, 0.3);
  // 枪托
  if (m.stock === 'solid') {
    bx(g, 0.045, 0.1, 0.26, wood, 0, -0.01, 0.37, -0.05);
    bx(g, 0.05, 0.125, 0.03, RUBBER(), 0, -0.03, 0.505);
    bx(g, 0.03, 0.022, 0.12, dark, 0, 0.05, 0.35);
  } else {
    bx(g, 0.028, 0.028, 0.24, body, 0, 0.03, 0.35);
    bx(g, 0.028, 0.024, 0.22, body, 0, -0.05, 0.34);
    bx(g, 0.045, 0.115, 0.03, RUBBER(), 0, -0.01, 0.48);
  }
  // 两脚架 + 消焰器
  if (m.bipod) bipod(g, -0.02, -L * 0.5 - B * 0.5, metal, 0.36);
  else {
    bx(g, 0.01, 0.05, 0.01, metal, -0.045, -0.035, -L * 0.62 - B * 0.2, 0, 0, 0.35);
    bx(g, 0.01, 0.05, 0.01, metal, 0.045, -0.035, -L * 0.62 - B * 0.2, 0, 0, -0.35);
  }
  coneZ(g, 0.018, 0.014, 0.07, metal, 0, 0.035, -L * 0.5 - B * 0.92 - 0.035);
  ironSight(g, 0.064, -L * 0.5 - B * 0.87, 0.11, dark);
}

/* ── 手枪（支持双持） ── */
function buildPistolSingle(g, m, mirror = 1) {
  const frame = mat(m.color || 0x1f2124, 0.55, 0.4);
  const accent = m.accent !== undefined ? mat(m.accent, 0.5, 0.4) : frame;
  const slide = mat(m.slide || 0x2c2f33, 0.3, 0.94);
  const dark = DARK(0x14161a), metal = STEEL(0x23262a);
  const L = m.len || 0.2;
  const p = new THREE.Group(); g.add(p);
  // 套筒 / 下机匣
  bx(p, 0.034, 0.044, L * 0.8, slide, 0, 0.046, -0.03);
  bx(p, 0.03, 0.028, L * 0.72, frame, 0, 0.012, -0.02);
  bx(p, 0.034, 0.012, L * 0.5, slide, 0, 0.07, -0.03);                // 套筒顶脊
  // 抛壳口 + 枪管
  bx(p, 0.02, 0.006, 0.036, dark, 0, 0.069, -0.025);
  cyl(p, 0.008, 0.05, metal, 0, 0.048, -L * 0.62 - 0.015, 12);
  if (m.silencer) {
    cyl(p, 0.021, 0.17, mat(0x181a1d, 0.5, 0.62), 0, 0.048, -L * 0.62 - 0.095, 16);
    for (let i = 0; i < 2; i++) cyl(p, 0.023, 0.008, mat(0x2b2e33, 0.4, 0.85), 0, 0.048, -L * 0.62 - 0.04 - i * 0.09, 16);
  } else if (m.revolver) {
    const cylm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.078, 14), frame);
    cylm.rotation.x = Math.PI / 2; cylm.position.set(0, 0.042, -0.045); p.add(cylm);
    for (let i = 0; i < 6; i++) bx(p, 0.006, 0.008, 0.078, dark, -0.022 + i * 0.009, 0.06, -0.045);
    cyl(p, 0.013, 0.16, slide, 0, 0.052, -L * 0.62 - 0.065, 12);
    bx(p, 0.012, 0.02, 0.02, slide, 0, 0.076, -L * 0.62 - 0.13);
    bx(p, 0.02, 0.024, 0.02, dark, 0, 0.072, 0.045, -0.3);
  } else {
    // 准星 + 照门（带夜光点）
    bx(p, 0.006, 0.012, 0.012, dark, 0, 0.076, -L * 0.64);
    bx(p, 0.004, 0.005, 0.004, emat(0x39ffb0, 1.4), 0, 0.08, -L * 0.64 + 0.006);
    bx(p, 0.018, 0.012, 0.012, dark, 0, 0.076, L * 0.24);
    bx(p, 0.004, 0.005, 0.004, emat(0x39ffb0, 1.4), -0.007, 0.08, L * 0.24 + 0.004);
    bx(p, 0.004, 0.005, 0.004, emat(0x39ffb0, 1.4), 0.007, 0.08, L * 0.24 + 0.004);
  }
  // 套筒前后防滑纹
  for (let i = 0; i < 5; i++) bx(p, 0.0355, 0.038, 0.004, dark, 0, 0.046, 0.018 + i * 0.01);
  for (let i = 0; i < 3; i++) bx(p, 0.0355, 0.034, 0.004, dark, 0, 0.046, -L * 0.66 + i * 0.01);
  // 握把 + 防滑纹 + 弹匣底盖
  bx(p, 0.032, 0.125, 0.048, accent, 0, -0.055, 0.045, 0.26);
  bx(p, 0.034, 0.012, 0.05, dark, 0, -0.118, 0.06, 0.26);
  for (let i = 0; i < 4; i++) { bx(p, 0.034, 0.036, 0.006, RUBBER(), 0, -0.02 - i * 0.025, 0.035 + i * 0.006, 0.26); }
  if (m.magLong) bx(p, 0.028, 0.05, 0.036, dark, 0, -0.14, 0.062, 0.26);
  // 扳机护圈 + 扳机 + 击锤
  bx(p, 0.008, 0.007, 0.075, frame, 0, -0.006, -0.012);
  bx(p, 0.008, 0.026, 0.007, frame, 0, 0.006, -0.048);
  bx(p, 0.006, 0.026, 0.006, metal, 0, 0.004, -0.012, 0.35);
  bx(p, 0.012, 0.022, 0.012, metal, 0, 0.062, 0.06, -0.35);
  // 下导轨 + 战术灯（枪灯）
  if (m.tac) tacModule(p, 0, -0.006, -L * 0.58, dark, mirror);
  else bx(p, 0.02, 0.008, 0.06, dark, 0, -0.006, -L * 0.5);
  if (m.big) bx(p, 0.036, 0.016, L * 0.4, slide, 0, 0.026, -0.075);
  // 侧面小螺丝 / 分解杆
  cyl(p, 0.006, 0.006, metal, 0.017, 0.016, L * 0.12, 8).rotation.set(0, 0, Math.PI / 2);
  bx(p, 0.006, 0.012, 0.026, metal, 0.017, 0.018, 0.01);
  return p;
}
function buildPistol(g, m) {
  if (m.dual) {
    const a = buildPistolSingle(g, m, 1); a.position.set(0.048, 0, 0.0); a.rotation.y = -0.06;
    const b = buildPistolSingle(g, m, -1); b.position.set(-0.048, 0.004, 0.01); b.rotation.y = 0.06;
    g.userData.dual = true;
  } else buildPistolSingle(g, m, 1);
}

/* ── 匕首 ── */
function buildKnife(g) {
  const steel = mat(0xc9ced4, 0.24, 0.96), edge = mat(0xe8edf2, 0.12, 0.98);
  const dark = DARK(0x1a1c1f), gripM = mat(0x24272b, 0.86, 0.1);
  // 刀身（clip point）+ 假刃 + 血槽 + 锯齿
  bx(g, 0.011, 0.044, 0.24, steel, 0, 0.012, -0.17);
  bx(g, 0.009, 0.018, 0.13, steel, 0, 0.004, -0.295, 0.22);
  bx(g, 0.012, 0.006, 0.23, edge, 0, -0.012, -0.17);                 // 刃口高光
  bx(g, 0.0125, 0.005, 0.15, dark, 0, 0.018, -0.15);                 // 血槽
  for (let i = 0; i < 7; i++) bx(g, 0.0125, 0.008, 0.006, edge, 0, 0.032, -0.06 - i * 0.012);   // 背部锯齿
  // 护手 + 刀柄（缠绕纹）+ 尾环
  bx(g, 0.028, 0.07, 0.014, dark, 0, 0.006, -0.052);
  bx(g, 0.03, 0.044, 0.14, gripM, 0, 0.0, 0.045);
  for (let i = 0; i < 6; i++) bx(g, 0.032, 0.046, 0.008, mat(0x14161a, 0.95, 0.02), 0, 0, -0.005 + i * 0.02);
  bx(g, 0.032, 0.04, 0.02, dark, 0, 0, 0.12);
  tor(g, 0.014, 0.004, steel, 0, 0, 0.142, 0, 0, 0, 12);
  bx(g, 0.012, 0.012, 0.012, mat(0x8f2a2a, 0.6, 0.3), 0, 0.0, -0.058);
}

/* ── 投掷物 ── */
function buildNade(g, m) {
  const t = m.gtype;
  if (t === 'he') {
    // 高爆手雷：菠萝纹弹体 + 引信头 + 握片 + 拉环
    const tm = mat(0x3c463c, 0.62, 0.32);
    sph(g, 0.05, tm, 0, 0, 0, 1, 1.16, 1);
    for (const y of [-0.032, -0.01, 0.012, 0.034]) tor(g, 0.049, 0.004, mat(0x2b332c, 0.7, 0.3), 0, y, 0, Math.PI / 2, 0, 0, 14);
    for (let i = 0; i < 4; i++) bx(g, 0.008, 0.11, 0.008, mat(0x2b332c, 0.7, 0.3), Math.cos(i * 0.785) * 0.049, 0, Math.sin(i * 0.785) * 0.049, 0, -i * 0.785, 0);
    cylY(g, 0.018, 0.03, mat(0x555b56, 0.4, 0.85), 0, 0.068, 0, 12);
    bx(g, 0.036, 0.008, 0.014, SILVER(), 0.028, 0.062, 0, 0, 0, 0.3);
    tor(g, 0.014, 0.003, SILVER(), -0.03, 0.07, 0, 0, 0, 0.5, 12);
  } else if (t === 'frag') {
    // 破片手雷：方形预制破片外壳 + 醒目橙红标识带
    const tm = mat(0x4a5240, 0.58, 0.35);
    bx(g, 0.085, 0.105, 0.085, tm, 0, 0, 0);
    for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
      bx(g, 0.024, 0.028, 0.09, mat(0x363d30, 0.65, 0.3), ix * 0.028, iy * 0.034, 0);
      bx(g, 0.09, 0.028, 0.024, mat(0x363d30, 0.65, 0.3), 0, iy * 0.034, ix * 0.028);
    }
    bx(g, 0.09, 0.016, 0.09, mat(0xd36a24, 0.5, 0.3), 0, 0.018, 0);
    cylY(g, 0.019, 0.032, mat(0x555b56, 0.4, 0.85), 0, 0.072, 0, 12);
    bx(g, 0.038, 0.009, 0.016, SILVER(), -0.03, 0.066, 0, 0, 0, -0.3);
    tor(g, 0.015, 0.0035, SILVER(), 0.034, 0.074, 0, 0, 0, 0.4, 12);
  } else if (t === 'flash' || t === 'stun') {
    // 闪光弹 / 震撼弹：带泄爆孔的金属筒 + 色环
    const base = t === 'stun' ? mat(0x2f3d52, 0.4, 0.82) : mat(0x8f9296, 0.42, 0.85);
    const band = t === 'stun' ? mat(0x3aa6ff, 0.35, 0.5) : mat(0xd9c24a, 0.5, 0.4);
    cylY(g, 0.032, 0.13, base, 0, -0.005, 0, 18);
    for (let i = 0; i < 3; i++) tor(g, 0.0325, 0.004, band, 0, -0.045 + i * 0.04, 0, Math.PI / 2, 0, 0, 18);
    // 泄爆孔
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      cylY(g, 0.006, 0.006, BLK(), Math.cos(a) * 0.03, 0.028, Math.sin(a) * 0.03, 8);
    }
    cylY(g, 0.014, 0.03, mat(0x555b56, 0.4, 0.85), 0, 0.082, 0, 12);
    bx(g, 0.024, 0.012, 0.018, mat(0x23272c, 0.45, 0.7), 0, 0.08, 0.03);
    bx(g, 0.02, 0.01, 0.01, SILVER(), 0.026, 0.076, 0, 0, 0, 0.3);
    if (t === 'stun') cylY(g, 0.012, 0.006, emat(0x6fd6ff, 1.6), 0, 0.098, 0, 10);
  } else if (t === 'smoke') {
    const base = mat(0x4b5a52, 0.6, 0.35);
    cylY(g, 0.031, 0.14, base, 0, -0.005, 0, 18);
    tor(g, 0.0315, 0.004, mat(0x9aa59c, 0.5, 0.4), 0, 0.03, 0, Math.PI / 2, 0, 0, 18);
    tor(g, 0.0315, 0.004, mat(0x9aa59c, 0.5, 0.4), 0, -0.04, 0, Math.PI / 2, 0, 0, 18);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; cylY(g, 0.006, 0.006, BLK(), Math.cos(a) * 0.029, 0.0, Math.sin(a) * 0.029, 8); }
    cylY(g, 0.016, 0.03, mat(0x2c3330, 0.5, 0.7), 0, 0.082, 0, 12);
    bx(g, 0.026, 0.008, 0.014, SILVER(), 0.026, 0.074, 0, 0, 0, 0.3);
  } else if (t === 'gas') {
    // v4.0 毒气弹：黄绿色毒气罐 + 骷髅/警示环 + 顶部释放阀
    const base = mat(0x55682a, 0.5, 0.45);
    cylY(g, 0.032, 0.135, base, 0, -0.005, 0, 18);
    for (let i = 0; i < 3; i++) tor(g, 0.0325, 0.0045, mat(0xb8f23a, 0.35, 0.3), 0, -0.04 + i * 0.04, 0, Math.PI / 2, 0, 0, 18);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; cylY(g, 0.0055, 0.006, BLK(), Math.cos(a) * 0.03, 0.026, Math.sin(a) * 0.03, 8); }
    cylY(g, 0.015, 0.032, mat(0x3b4030, 0.4, 0.8), 0, 0.08, 0, 12);
    tor(g, 0.013, 0.003, SILVER(), 0.026, 0.078, 0, 0, 0, 0.4, 12);
    // 毒气警示灯（黄绿发光）
    cylY(g, 0.011, 0.007, emat(0xb8ff3a, 1.8), 0, 0.102, 0, 10);
    bx(g, 0.05, 0.012, 0.006, mat(0x1c2110, 0.6, 0.2), 0, -0.002, -0.031);
  } else if (t === 'cryo') {
    // v4.0 冰霜弹：银白冷冻罐 + 冰蓝发光环 + 顶部冷凝阀
    const base = mat(0xb9c7d4, 0.28, 0.85);
    cylY(g, 0.032, 0.13, base, 0, -0.005, 0, 18);
    for (let i = 0; i < 3; i++) tor(g, 0.0325, 0.0045, emat(0x5fd8ff, 1.25), 0, -0.04 + i * 0.04, 0, Math.PI / 2, 0, 0, 18);
    // 六角冰晶浮雕
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; bx(g, 0.013, 0.02, 0.008, mat(0xe6f6ff, 0.2, 0.4), Math.cos(a) * 0.033, 0.0, Math.sin(a) * 0.033, 0, -a, 0); }
    cylY(g, 0.014, 0.032, mat(0x4a5a6a, 0.35, 0.85), 0, 0.08, 0, 12);
    cylY(g, 0.019, 0.01, mat(0xdfefff, 0.2, 0.6), 0, 0.066, 0, 14);
    cylY(g, 0.01, 0.008, emat(0x8fe8ff, 1.8), 0, 0.103, 0, 10);
    bx(g, 0.028, 0.008, 0.012, SILVER(), 0.026, 0.078, 0, 0, 0, 0.3);
  } else if (t === 'decoy') {
    // 诱饵弹：圆柱弹体 + 扬声器格栅 + 绿色指示灯
    cylY(g, 0.031, 0.135, mat(0x33363b, 0.5, 0.6), 0, -0.005, 0, 16);
    for (let i = 0; i < 4; i++) tor(g, 0.0315, 0.004, mat(0x8b8f95, 0.45, 0.7), 0, -0.045 + i * 0.028, 0, Math.PI / 2, 0, 0, 16);
    for (let i = 0; i < 4; i++) bx(g, 0.03, 0.008, 0.004, BLK(), 0, -0.03 + i * 0.018, -0.031);
    cylY(g, 0.012, 0.008, emat(0x4dff8b, 1.8), 0, 0.066, 0, 10);
    cylY(g, 0.014, 0.028, mat(0x555b56, 0.4, 0.85), 0, 0.082, 0, 12);
    bx(g, 0.022, 0.008, 0.014, SILVER(), 0.024, 0.076, 0, 0, 0, 0.3);
  } else {
    // 莫洛托夫 / 燃烧弹：玻璃瓶 + 布条 / 金属燃烧罐
    if (t === 'incendiary') {
      const tm = mat(0x7a2320, 0.42, 0.5);
      cylY(g, 0.036, 0.14, tm, 0, -0.02, 0, 16);
      tor(g, 0.0365, 0.004, mat(0xe8c24a, 0.45, 0.4), 0, -0.02, 0, Math.PI / 2, 0, 0, 16);
      for (let i = 0; i < 4; i++) cylY(g, 0.006, 0.006, BLK(), Math.cos(i * 1.57) * 0.034, 0.02, Math.sin(i * 1.57) * 0.034, 8);
      cylY(g, 0.016, 0.06, mat(0x3a3c40, 0.45, 0.8), 0, 0.075, 0, 12);
      bx(g, 0.012, 0.03, 0.012, emat(0xff6a24, 1.8), 0, 0.115, 0);
    } else {
      const gm = mat(0x5a7a4a, 0.1, 0.3);
      cylY(g, 0.04, 0.16, gm, 0, -0.02, 0, 18);
      tor(g, 0.0405, 0.004, mat(0x2f4b2a, 0.2, 0.4), 0, 0.03, 0, Math.PI / 2, 0, 0, 18);
      bx(g, 0.05, 0.055, 0.006, mat(0xd8c9a6, 0.9, 0.02), 0, -0.015, -0.04);
      cylY(g, 0.016, 0.05, gm, 0, 0.078, 0, 12);
      bx(g, 0.014, 0.075, 0.014, mat(0xd8cbb0, 0.95, 0.0), 0, 0.135, 0, 0.1, 0, 0.3);
      bx(g, 0.012, 0.02, 0.012, emat(0xff8a2a, 1.2), 0, 0.168, 0.006, 0, 0, 0.3);
    }
  }
}

/* ── C4 炸弹 ── */
function buildC4(g) {
  const tape = mat(0x17181b, 0.85, 0.1);
  const brick = mat(0xc8b98f, 0.8, 0.05);
  const brick2 = mat(0xb7a67e, 0.82, 0.05);
  const panel = mat(0x2a2e33, 0.45, 0.6);
  // 三块炸药（交错叠放）
  bx(g, 0.15, 0.045, 0.095, brick, -0.012, 0.0, 0.0);
  bx(g, 0.15, 0.045, 0.095, brick2, -0.012, -0.048, 0.004);
  bx(g, 0.15, 0.045, 0.095, brick, -0.012, -0.096, -0.002);
  // 黑色胶带两道
  bx(g, 0.03, 0.15, 0.102, tape, -0.055, -0.048, 0);
  bx(g, 0.03, 0.15, 0.102, tape, 0.03, -0.048, 0);
  bx(g, 0.155, 0.02, 0.03, tape, -0.012, -0.048, -0.04);
  // 起爆器面板（钥匙开关 + 小屏 + 按钮）
  bx(g, 0.105, 0.012, 0.075, panel, 0.0, 0.03, 0.0);
  bx(g, 0.048, 0.012, 0.03, mat(0x101215, 0.3, 0.4), 0.02, 0.04, -0.015);
  bx(g, 0.04, 0.006, 0.02, emat(0x6dff9a, 1.5), 0.02, 0.045, -0.015);      // 绿色小屏
  for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 2; iz++) bx(g, 0.014, 0.01, 0.012, mat(0x8a9098, 0.5, 0.7), -0.035 + ix * 0.022, 0.04, 0.012 + iz * 0.018);
  cylY(g, 0.008, 0.02, SILVER(), -0.04, 0.045, -0.02, 8);
  // 红色指示灯（单独材质，c4.js 可闪烁）
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1a1a, emissiveIntensity: 2.0, roughness: 0.3, metalness: 0.1 });
  ledMat.fog = false;
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), ledMat);
  led.position.set(-0.01, 0.042, 0.028); g.add(led);
  // 电线（红 / 蓝 / 黄）
  const wires = [[0xff2e2e, -0.06], [0x2e7bff, 0.0], [0xffd23a, 0.06]];
  for (const [col, ox] of wires) {
    const wm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.2 });
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0045, 6, 14, Math.PI * 1.2), wm);
    w.position.set(ox * 0.9, 0.012, -0.06); w.rotation.set(0.4, 0.2, 0.6); g.add(w);
  }
  bx(g, 0.03, 0.02, 0.04, mat(0x3a3f45, 0.5, 0.6), 0.075, -0.03, 0.03);      // 电池
  bx(g, 0.004, 0.06, 0.004, SILVER(), 0.085, 0.02, 0.045, 0.2, 0, -0.3);      // 天线
  tor(g, 0.018, 0.004, mat(0xff5a2a, 0.6, 0.2), 0.08, 0.042, -0.02, Math.PI / 2, 0, 0, 12);   // 橙色标签环
  g.userData.ledMat = ledMat;
  g.userData.led = led;
  return g;
}

export function createC4WorldModel() {
  const g = new THREE.Group();
  buildC4(g);
  g.scale.setScalar(1.55);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// 模型桶：开局时把摄像机换到对应位置
export function createViewModel(id) {
  const def = WEAPONS[id];
  const g = new THREE.Group();
  const m = def.model || {};
  const style = m.style || 'rifle';
  if (hasGunModel(id)) buildGunModel(g, id, def);   // v4.20：42 把枪全部改用独立真枪建模（gunmodels.js），每把外形/零件各不相同
  else if (style === 'rifle') buildRifle(g, m, def);
  else if (style === 'sniper') buildSniper(g, m);
  else if (style === 'shotgun') buildShotgun(g, m);
  else if (style === 'smg') buildSmg(g, m);
  else if (style === 'mg') buildMg(g, m);
  else if (style === 'pistol') buildPistol(g, m);
  else if (style === 'knife') buildKnife(g);
  else if (style === 'nade') buildNade(g, m);
  else if (style === 'c4') buildC4(g);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });

  // 枪口位置
  const muzzle = new THREE.Object3D();
  let mz = -0.5;
  if (style === 'pistol') mz = -(m.len || 0.2) * 0.62 - (m.silencer ? 0.19 : 0.06);
  else if (style === 'knife') mz = -0.28;
  else if (style === 'c4') mz = -0.1;
  else if (style === 'nade') mz = -0.1;
  else if (style === 'rifle' || style === 'smg') mz = -(m.len || 0.5) * 0.6 - (m.barrel || 0.3) * 0.95 - (m.silencer ? 0.1 : 0.02);
  else if (style === 'sniper' || style === 'shotgun' || style === 'mg') mz = -(m.len || 0.6) * 0.5 - (m.barrel || 0.4) * 0.95 - (m.kind === 'm82' ? 0.12 : 0.04);
  if (typeof g.userData.muzzleZ === 'number') mz = g.userData.muzzleZ;   // v4.20：独立枪模精确枪口位置（枪口焰 / 弹壳抛出点）
  muzzle.position.set(0, g.userData.muzzleY !== undefined ? g.userData.muzzleY : (style === 'pistol' ? 0.048 : 0.034), mz);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.id = id;
  g.userData.style = style;
  // 基准持枪姿势（相机局部坐标）
  const dual = !!m.dual;
  const hx = style === 'c4' ? 0.22 : dual ? 0.15 : style === 'pistol' ? 0.20 : style === 'knife' ? 0.24 : style === 'nade' ? 0.22 : 0.23;
  const hy = style === 'c4' ? -0.26 : style === 'pistol' ? -0.20 : style === 'knife' ? -0.22 : style === 'nade' ? -0.24 : -0.24;
  const hz = style === 'c4' ? -0.42 : style === 'pistol' ? -0.46 : style === 'knife' ? -0.42 : style === 'nade' ? -0.44 : -0.5;
  g.userData.basePos = new THREE.Vector3(hx, hy, hz);
  g.userData.baseRot = new THREE.Euler(0, style === 'c4' ? 0.16 : style === 'pistol' ? 0.04 : 0.045, 0);
  g.position.copy(g.userData.basePos);
  g.rotation.copy(g.userData.baseRot);
  // v4.35：给枪模装上一双手（持枪姿势）+ 换弹用到的弹匣 / 弹壳 / 火箭弹道具
  try { ensureRig(g, def); } catch (e) { console.warn('[viewarms]', e); }
  return g;
}

export const WEAPON_IDS = Object.keys(WEAPONS);
