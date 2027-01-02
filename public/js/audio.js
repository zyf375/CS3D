// WebAudio 程序化音效：所有枪声 / 换弹 / 脚步 / 爆炸 / 提示音都用振荡器 + 噪声实时合成，不依赖任何音频文件
// v4.46：枪械专属枪声引擎 —— 42 把枪各有一套独立音色配置（爆裂层 / 低频冲击 / 锐度瞬态 / 余响 / 金属泛音 / 机械回弹），
//        加上逐发随机微扰（±1.5% 音高 + 立体声抖动）与消音器专用「噗」声，不同枪听感区分明显、层次更饱满。
export const GUN_ALIAS = {
  rifle: 'ak47', smg: 'mp5', pistol: 'p92', pistol_sd: 'usp', deagle: 'deagle',
  shotgun: 'nova', sniper: 'awp', mg: 'm249', rifle_sd: 'm4a1s', smg_sd: 'mp5sd',
};
export const GUN_PROFILES = {
  /* ── 手枪 ── */
  glock:  { crack: { f: 3400, e: 760, d: 0.08, g: 0.82, q: 0.9 }, low: { f: 240, e: 86, d: 0.07, g: 0.56 }, snap: { f: 5200, d: 0.02, g: 0.48 }, body: { f: 560, d: 0.16, g: 0.28 }, tail: { f: 340, d: 0.22, g: 0.12 }, mech: { at: 0.05, f: 2400, g: 0.15 } },
  usp:    { sd: true, crack: { t: 'bp', f: 1250, e: 360, d: 0.11, g: 0.52, q: 1.3 }, low: { f: 170, e: 70, d: 0.08, g: 0.44 }, body: { f: 420, d: 0.18, g: 0.22 }, tail: { f: 300, d: 0.3, g: 0.1 }, mech: { at: 0.07, f: 1900, g: 0.12 } },
  p250:   { crack: { f: 2800, e: 560, d: 0.09, g: 0.86, q: 0.8 }, low: { f: 225, e: 78, d: 0.08, g: 0.6 }, snap: { f: 4600, d: 0.022, g: 0.4 }, body: { f: 520, d: 0.18, g: 0.3 }, tail: { f: 330, d: 0.26, g: 0.13 }, mech: { at: 0.055, f: 2100, g: 0.16 } },
  deagle: { crack: { f: 2000, e: 240, d: 0.16, g: 1.0, q: 0.65 }, low: { f: 150, e: 40, d: 0.17, g: 1.02 }, sub: { f: 85, e: 30, d: 0.22, g: 0.35 }, snap: { f: 3900, d: 0.03, g: 0.55 }, body: { f: 360, d: 0.3, g: 0.42 }, tail: { f: 240, d: 0.55, g: 0.3 }, ring: { f: 2150, d: 0.16, g: 0.09 }, mech: { at: 0.08, f: 1700, g: 0.2 } },
  tec9:   { crack: { f: 3000, e: 680, d: 0.065, g: 0.72, q: 1.0 }, low: { f: 220, e: 90, d: 0.06, g: 0.48 }, snap: { f: 4700, d: 0.02, g: 0.4 }, body: { f: 600, d: 0.14, g: 0.26 }, tail: { f: 360, d: 0.2, g: 0.1 }, mech: { at: 0.045, f: 2500, g: 0.18 } },
  cz75:   { crack: { f: 3200, e: 700, d: 0.07, g: 0.8, q: 0.9 }, low: { f: 230, e: 85, d: 0.065, g: 0.52 }, snap: { f: 4900, d: 0.018, g: 0.45 }, body: { f: 580, d: 0.14, g: 0.26 }, tail: { f: 350, d: 0.2, g: 0.11 }, mech: { at: 0.045, f: 2450, g: 0.16 } },
  fiveseven: { crack: { f: 3700, e: 820, d: 0.07, g: 0.82, q: 1.0 }, low: { f: 235, e: 92, d: 0.06, g: 0.5 }, snap: { f: 5600, d: 0.02, g: 0.52 }, body: { f: 660, d: 0.13, g: 0.24 }, tail: { f: 380, d: 0.18, g: 0.1 }, mech: { at: 0.042, f: 2700, g: 0.14 } },
  r8:     { crack: { f: 1850, e: 220, d: 0.18, g: 1.0, q: 0.6 }, low: { f: 140, e: 38, d: 0.19, g: 1.05 }, sub: { f: 80, e: 28, d: 0.25, g: 0.42 }, snap: { f: 3600, d: 0.03, g: 0.5 }, body: { f: 340, d: 0.3, g: 0.4 }, tail: { f: 220, d: 0.6, g: 0.32 }, ring: { f: 1620, d: 0.24, g: 0.14 }, mech: { at: 0.07, f: 1500, g: 0.22 } },
  dualberettas: { wide: true, crack: { f: 3300, e: 720, d: 0.075, g: 0.8, q: 0.9 }, low: { f: 232, e: 84, d: 0.065, g: 0.5 }, snap: { f: 5000, d: 0.018, g: 0.44 }, body: { f: 590, d: 0.14, g: 0.25 }, tail: { f: 350, d: 0.2, g: 0.1 }, mech: { at: 0.048, f: 2350, g: 0.15 } },
  p92:    { crack: { f: 3000, e: 560, d: 0.085, g: 0.84, q: 0.8 }, low: { f: 228, e: 80, d: 0.075, g: 0.56 }, snap: { f: 4800, d: 0.02, g: 0.4 }, body: { f: 540, d: 0.16, g: 0.28 }, tail: { f: 330, d: 0.24, g: 0.12 }, mech: { at: 0.055, f: 2250, g: 0.15 } },
  /* ── 冲锋枪 ── */
  mp9:    { crack: { f: 3500, e: 900, d: 0.06, g: 0.72, q: 1.0 }, low: { f: 238, e: 98, d: 0.055, g: 0.45 }, snap: { f: 5400, d: 0.016, g: 0.4 }, body: { f: 640, d: 0.12, g: 0.22 }, tail: { f: 400, d: 0.16, g: 0.08 }, mech: { at: 0.035, f: 2700, g: 0.14 } },
  mac10:  { crack: { f: 2500, e: 620, d: 0.075, g: 0.8, q: 1.5 }, low: { f: 205, e: 82, d: 0.07, g: 0.55 }, snap: { f: 4200, d: 0.02, g: 0.3 }, body: { f: 480, d: 0.16, g: 0.32 }, tail: { f: 300, d: 0.22, g: 0.1 }, mech: { at: 0.045, f: 2000, g: 0.2 } },
  mp5:    { crack: { f: 2850, e: 540, d: 0.095, g: 0.84, q: 0.85 }, low: { f: 215, e: 78, d: 0.08, g: 0.56 }, snap: { f: 4600, d: 0.02, g: 0.38 }, body: { f: 540, d: 0.18, g: 0.28 }, tail: { f: 320, d: 0.26, g: 0.13 }, mech: { at: 0.06, f: 2200, g: 0.16 } },
  p90:    { crack: { f: 3300, e: 780, d: 0.065, g: 0.78, q: 1.1 }, low: { f: 242, e: 96, d: 0.06, g: 0.5 }, snap: { f: 5100, d: 0.018, g: 0.42 }, body: { f: 630, d: 0.13, g: 0.24 }, tail: { f: 380, d: 0.18, g: 0.1 }, mech: { at: 0.04, f: 2600, g: 0.14 } },
  ump45:  { crack: { f: 2250, e: 460, d: 0.11, g: 0.86, q: 0.8 }, low: { f: 178, e: 58, d: 0.105, g: 0.95 }, sub: { f: 90, e: 34, d: 0.16, g: 0.28 }, snap: { f: 4000, d: 0.022, g: 0.32 }, body: { f: 420, d: 0.2, g: 0.34 }, tail: { f: 280, d: 0.3, g: 0.16 }, mech: { at: 0.065, f: 1900, g: 0.17 } },
  mp7:    { crack: { f: 3150, e: 720, d: 0.07, g: 0.78, q: 1.0 }, low: { f: 238, e: 94, d: 0.06, g: 0.5 }, snap: { f: 5000, d: 0.018, g: 0.42 }, body: { f: 610, d: 0.13, g: 0.24 }, tail: { f: 360, d: 0.18, g: 0.1 }, mech: { at: 0.042, f: 2550, g: 0.15 } },
  bizon:  { crack: { f: 2400, e: 520, d: 0.085, g: 0.78, q: 1.25 }, low: { f: 208, e: 76, d: 0.075, g: 0.52 }, snap: { f: 4100, d: 0.02, g: 0.32 }, body: { f: 500, d: 0.17, g: 0.3 }, tail: { f: 300, d: 0.22, g: 0.11 }, mech: { at: 0.055, f: 2050, g: 0.17 } },
  vector: { crack: { f: 3450, e: 900, d: 0.05, g: 0.74, q: 1.15 }, low: { f: 248, e: 108, d: 0.05, g: 0.46 }, snap: { f: 5400, d: 0.014, g: 0.42 }, body: { f: 640, d: 0.1, g: 0.2 }, tail: { f: 400, d: 0.14, g: 0.08 }, mech: { at: 0.032, f: 2800, g: 0.14 } },
  mp5sd:  { sd: true, crack: { t: 'bp', f: 1150, e: 320, d: 0.13, g: 0.5, q: 1.2 }, low: { f: 162, e: 68, d: 0.09, g: 0.44 }, body: { f: 430, d: 0.2, g: 0.24 }, tail: { f: 300, d: 0.34, g: 0.11 }, mech: { at: 0.075, f: 1850, g: 0.16 } },
  /* ── 霰弹枪 ── */
  nova:   { crack: { f: 1550, e: 190, d: 0.3, g: 1.0, q: 0.6 }, low: { f: 122, e: 36, d: 0.23, g: 1.04 }, sub: { f: 70, e: 26, d: 0.3, g: 0.36 }, snap: { f: 3600, d: 0.028, g: 0.5 }, body: { f: 330, d: 0.4, g: 0.5 }, tail: { f: 220, d: 0.62, g: 0.34 }, mech: { at: 0.34, f: 1400, g: 0.2, at2: 0.43, f2: 1650, g2: 0.16 } },
  mag7:   { crack: { f: 1750, e: 240, d: 0.22, g: 0.98, q: 0.7 }, low: { f: 132, e: 42, d: 0.18, g: 0.95 }, sub: { f: 78, e: 30, d: 0.24, g: 0.3 }, snap: { f: 3900, d: 0.025, g: 0.5 }, body: { f: 360, d: 0.32, g: 0.42 }, tail: { f: 240, d: 0.45, g: 0.26 }, mech: { at: 0.1, f: 1800, g: 0.2 } },
  xm1014: { crack: { f: 1650, e: 220, d: 0.24, g: 0.98, q: 0.7 }, low: { f: 138, e: 42, d: 0.19, g: 0.92 }, sub: { f: 80, e: 30, d: 0.24, g: 0.3 }, snap: { f: 3800, d: 0.024, g: 0.46 }, body: { f: 350, d: 0.34, g: 0.4 }, tail: { f: 240, d: 0.46, g: 0.26 }, mech: { at: 0.09, f: 1700, g: 0.2 } },
  aa12:   { crack: { f: 1500, e: 260, d: 0.18, g: 0.96, q: 0.9 }, low: { f: 142, e: 46, d: 0.16, g: 0.9 }, sub: { f: 82, e: 31, d: 0.2, g: 0.26 }, snap: { f: 3600, d: 0.022, g: 0.42 }, body: { f: 380, d: 0.28, g: 0.38 }, tail: { f: 260, d: 0.38, g: 0.22 }, mech: { at: 0.075, f: 1900, g: 0.18 } },
  sawedoff: { crack: { f: 1300, e: 160, d: 0.32, g: 1.06, q: 0.55 }, low: { f: 112, e: 32, d: 0.25, g: 1.1 }, sub: { f: 64, e: 24, d: 0.34, g: 0.42 }, snap: { f: 3300, d: 0.03, g: 0.48 }, body: { f: 300, d: 0.42, g: 0.52 }, tail: { f: 200, d: 0.6, g: 0.38 }, mech: { at: 0.3, f: 1200, g: 0.16 } },
  spas12: { crack: { f: 1600, e: 200, d: 0.25, g: 1.0, q: 0.65 }, low: { f: 126, e: 38, d: 0.21, g: 1.0 }, sub: { f: 72, e: 27, d: 0.27, g: 0.34 }, snap: { f: 3700, d: 0.026, g: 0.46 }, body: { f: 340, d: 0.36, g: 0.44 }, tail: { f: 230, d: 0.5, g: 0.28 }, mech: { at: 0.36, f: 1350, g: 0.18, at2: 0.45, f2: 1600, g2: 0.14 } },
  /* ── 步枪 ── */
  galil:  { crack: { f: 2550, e: 450, d: 0.13, g: 0.9, q: 0.85 }, low: { f: 185, e: 62, d: 0.11, g: 0.78 }, snap: { f: 4400, d: 0.022, g: 0.4 }, body: { f: 480, d: 0.24, g: 0.34 }, tail: { f: 290, d: 0.34, g: 0.17 }, mech: { at: 0.065, f: 2150, g: 0.18 } },
  famas:  { crack: { f: 2900, e: 560, d: 0.105, g: 0.86, q: 0.9 }, low: { f: 200, e: 74, d: 0.085, g: 0.66 }, snap: { f: 4800, d: 0.018, g: 0.42 }, body: { f: 560, d: 0.18, g: 0.28 }, tail: { f: 320, d: 0.24, g: 0.13 }, mech: { at: 0.05, f: 2450, g: 0.16 } },
  ak47:   { crack: { f: 1950, e: 350, d: 0.16, g: 1.0, q: 0.75 }, low: { f: 160, e: 46, d: 0.15, g: 1.04 }, sub: { f: 82, e: 30, d: 0.2, g: 0.32 }, snap: { f: 3800, d: 0.025, g: 0.46 }, body: { f: 410, d: 0.3, g: 0.46 }, tail: { f: 250, d: 0.46, g: 0.26 }, mech: { at: 0.075, f: 1750, g: 0.22 } },
  m4a4:   { crack: { f: 2950, e: 480, d: 0.115, g: 0.92, q: 0.85 }, low: { f: 195, e: 70, d: 0.095, g: 0.74 }, snap: { f: 4900, d: 0.02, g: 0.46 }, body: { f: 560, d: 0.2, g: 0.3 }, tail: { f: 320, d: 0.28, g: 0.15 }, mech: { at: 0.055, f: 2350, g: 0.17 } },
  sg553:  { crack: { f: 2700, e: 420, d: 0.13, g: 0.92, q: 0.8 }, low: { f: 180, e: 58, d: 0.11, g: 0.8 }, snap: { f: 4600, d: 0.022, g: 0.44 }, body: { f: 500, d: 0.24, g: 0.34 }, tail: { f: 280, d: 0.34, g: 0.17 }, mech: { at: 0.065, f: 2100, g: 0.18 } },
  aug:    { crack: { f: 2550, e: 450, d: 0.12, g: 0.88, q: 0.9 }, low: { f: 190, e: 66, d: 0.095, g: 0.72 }, snap: { f: 4300, d: 0.02, g: 0.38 }, body: { f: 520, d: 0.2, g: 0.3 }, tail: { f: 300, d: 0.28, g: 0.14 }, mech: { at: 0.06, f: 2050, g: 0.17 } },
  m4a1s:  { sd: true, crack: { t: 'bp', f: 1500, e: 380, d: 0.13, g: 0.52, q: 1.1 }, low: { f: 170, e: 64, d: 0.1, g: 0.5 }, body: { f: 470, d: 0.22, g: 0.26 }, tail: { f: 300, d: 0.36, g: 0.13 }, mech: { at: 0.08, f: 1950, g: 0.18 } },
  hk416:  { crack: { f: 2850, e: 460, d: 0.115, g: 0.92, q: 0.85 }, low: { f: 192, e: 66, d: 0.095, g: 0.78 }, snap: { f: 4800, d: 0.02, g: 0.46 }, body: { f: 545, d: 0.21, g: 0.32 }, tail: { f: 310, d: 0.3, g: 0.16 }, mech: { at: 0.055, f: 2400, g: 0.18 } },
  ak74m:  { crack: { f: 2250, e: 390, d: 0.15, g: 0.96, q: 0.75 }, low: { f: 172, e: 52, d: 0.13, g: 0.92 }, sub: { f: 86, e: 32, d: 0.18, g: 0.26 }, snap: { f: 4200, d: 0.022, g: 0.46 }, body: { f: 440, d: 0.27, g: 0.4 }, tail: { f: 260, d: 0.4, g: 0.22 }, mech: { at: 0.07, f: 1850, g: 0.2 } },
  /* ── 狙击步枪 ── */
  ssg08:  { crack: { f: 2300, e: 250, d: 0.32, g: 1.0, q: 0.65 }, low: { f: 142, e: 40, d: 0.2, g: 0.92 }, sub: { f: 76, e: 28, d: 0.26, g: 0.28 }, snap: { f: 3900, d: 0.028, g: 0.5 }, body: { f: 360, d: 0.4, g: 0.46 }, tail: { f: 230, d: 0.7, g: 0.32 }, ring: { f: 2300, d: 0.12, g: 0.05 }, mech: { at: 0.5, f: 1650, g: 0.2 } },
  awp:    { crack: { f: 1750, e: 170, d: 0.42, g: 1.08, q: 0.55 }, low: { f: 116, e: 32, d: 0.28, g: 1.12 }, sub: { f: 62, e: 24, d: 0.38, g: 0.42 }, snap: { f: 3600, d: 0.032, g: 0.54 }, body: { f: 300, d: 0.5, g: 0.52 }, tail: { f: 200, d: 0.95, g: 0.44 }, ring: { f: 1900, d: 0.2, g: 0.08 }, mech: { at: 0.46, f: 1450, g: 0.22 } },
  g3sg1:  { crack: { f: 2000, e: 280, d: 0.3, g: 1.0, q: 0.65 }, low: { f: 148, e: 42, d: 0.18, g: 0.86 }, sub: { f: 78, e: 29, d: 0.24, g: 0.24 }, snap: { f: 3900, d: 0.026, g: 0.46 }, body: { f: 350, d: 0.36, g: 0.42 }, tail: { f: 240, d: 0.6, g: 0.28 }, mech: { at: 0.1, f: 1750, g: 0.2 } },
  scar20: { crack: { f: 2100, e: 300, d: 0.28, g: 0.96, q: 0.7 }, low: { f: 152, e: 45, d: 0.17, g: 0.82 }, snap: { f: 4100, d: 0.024, g: 0.46 }, body: { f: 370, d: 0.32, g: 0.38 }, tail: { f: 250, d: 0.52, g: 0.24 }, mech: { at: 0.095, f: 1850, g: 0.2 } },
  m82:    { crack: { f: 1500, e: 130, d: 0.55, g: 1.15, q: 0.5 }, low: { f: 95, e: 26, d: 0.4, g: 1.2 }, sub: { f: 52, e: 20, d: 0.5, g: 0.52 }, snap: { f: 3300, d: 0.04, g: 0.58 }, body: { f: 260, d: 0.68, g: 0.58 }, tail: { f: 170, d: 1.1, g: 0.52 }, ring: { f: 1350, d: 0.28, g: 0.1 }, mech: { at: 0.55, f: 1300, g: 0.24 } },
  /* ── 机枪 ── */
  m249:   { crack: { f: 2300, e: 380, d: 0.13, g: 0.94, q: 0.8 }, low: { f: 165, e: 50, d: 0.13, g: 0.9 }, sub: { f: 80, e: 30, d: 0.18, g: 0.26 }, snap: { f: 4300, d: 0.022, g: 0.44 }, body: { f: 450, d: 0.26, g: 0.4 }, tail: { f: 270, d: 0.38, g: 0.2 }, mech: { at: 0.065, f: 1850, g: 0.22 } },
  negev:  { crack: { f: 2200, e: 370, d: 0.11, g: 0.9, q: 1.0 }, low: { f: 160, e: 48, d: 0.11, g: 0.84 }, snap: { f: 4200, d: 0.02, g: 0.4 }, body: { f: 460, d: 0.22, g: 0.36 }, tail: { f: 270, d: 0.32, g: 0.18 }, mech: { at: 0.055, f: 1900, g: 0.22 } },
  pkm:    { crack: { f: 1800, e: 300, d: 0.17, g: 1.02, q: 0.7 }, low: { f: 140, e: 42, d: 0.16, g: 1.04 }, sub: { f: 68, e: 26, d: 0.22, g: 0.38 }, snap: { f: 3800, d: 0.026, g: 0.48 }, body: { f: 380, d: 0.34, g: 0.52 }, tail: { f: 230, d: 0.5, g: 0.3 }, mech: { at: 0.08, f: 1600, g: 0.24 } },
};
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.noiseBuf = null;
    this.listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
    this._fireLoopNode = null;
    // v3.8：空间声学总线（干声低通 / 卷积混响 / 地下延迟回声）
    this.input = null; this.lp = null; this.dry = null; this.wet = null; this.echo = null; this.space = 'outdoor';
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 9; comp.attack.value = 0.003; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // v3.8：声学总线 —— 所有音效先过 input → 低通 lp（室内 / 地下被闷住）→ dry → master；干声再分两路送到混响 / 回声
    this.input = this.ctx.createGain(); this.input.gain.value = 1;
    this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.4;
    this.dry = this.ctx.createGain(); this.dry.gain.value = 1;
    this.input.connect(this.lp); this.lp.connect(this.dry); this.dry.connect(this.master);
    // 卷积混响（程序生成衰减噪声 IR）：室内 / 地下才有湿润声场
    this.wet = this.ctx.createGain(); this.wet.gain.value = 0.06;
    const conv = this.ctx.createConvolver(); conv.buffer = this._makeIR(2.3, 2.6);
    this.input.connect(conv); conv.connect(this.wet); this.wet.connect(this.master);
    // 地下延迟回声（0.26s 反馈滤波延迟）
    this.echo = this.ctx.createGain(); this.echo.gain.value = 0.0;
    const dly = this.ctx.createDelay(1.0); dly.delayTime.value = 0.26;
    const fb = this.ctx.createGain(); fb.gain.value = 0.36;
    const ef = this.ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 1400;
    this.input.connect(dly); dly.connect(ef); ef.connect(fb); fb.connect(dly);
    ef.connect(this.echo); this.echo.connect(this.master);
    // 噪声缓冲（2 秒白噪声）
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  // v3.8：程序生成混响脉冲响应（立体声衰减噪声）
  _makeIR(dur = 2.2, decay = 2.8) {
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * dur);
    const buf = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (0.6 + 0.4 * Math.sin(t * 60 + ch));
      }
    }
    return buf;
  }

  // v3.8：切换听者所处空间（室外 / 室内 / 地下 / 楼梯 / 高架桥面）→ 平滑调整闷响低通 + 混响 + 回声
  setSpace(space) {
    if (!this.ctx || space === this.space) return;
    this.space = space;
    const c = this.ctx, t = c.currentTime;
    const P = {
      outdoor:     { lp: 20000, wet: 0.05, echo: 0.00 },
      indoor:      { lp: 6200,  wet: 0.30, echo: 0.10 },
      underground: { lp: 3000,  wet: 0.45, echo: 0.22 },
      stairs:      { lp: 12000, wet: 0.20, echo: 0.06 },
      elevated:    { lp: 16000, wet: 0.10, echo: 0.02 },
    }[space] || { lp: 20000, wet: 0.05, echo: 0 };
    this.lp.frequency.setTargetAtTime(P.lp, t, 0.12);
    this.wet.gain.setTargetAtTime(P.wet, t, 0.18);
    this.echo.gain.setTargetAtTime(P.echo, t, 0.18);
  }

  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  setListener(x, y, z, yaw) { this.listener.x = x; this.listener.y = y; this.listener.z = z; this.listener.yaw = yaw; }

  _noise(t0, dur, { type = 'lowpass', freq = 1000, q = 0.8, gain = 0.5, freqEnd = null, attack = 0.002, pan = 0 }) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + attack + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    let out = g;
    if (pan !== 0 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    src.connect(f); f.connect(g); out.connect(this.input || this.master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + attack + dur + 0.05);
  }

  _tone(t0, { freq = 200, freqEnd = null, dur = 0.1, type = 'sine', gain = 0.4, attack = 0.002, pan = 0 }) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + attack + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    let out = g;
    if (pan !== 0 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(this.input || this.master);
    o.start(t0); o.stop(t0 + attack + dur + 0.05);
  }

  /* v4.46：枪械专属枪声合成 —— 按 GUN_PROFILES 分层发声：锐度瞬态 / 爆裂噪声 / 中频枪身 / 低频冲击 / 超低频 / 余响 / 金属泛音 / 机械回弹 */
  _gun(id, t, v, pan, rate) {
    const P = GUN_PROFILES[id]; if (!P) return;
    const c = this.ctx;
    const pj = (rate || 1) * (1 + (Math.random() - 0.5) * 0.03);       // 逐发音高微扰 ±1.5%，连发不呆板
    const cp = (x) => Math.max(-0.95, Math.min(0.95, x));
    const pn = pan + (Math.random() - 0.5) * (P.wide ? 0.3 : 0.06);     // 立体声抖动
    const pn2 = cp(pn + (P.wide ? 0.14 : 0.03));
    const sn = P.snap || {};
    // 亮度校准：高通噪声能量集中在高频，给足增益与 24ms 以上时长；爆裂层整体上移 1.45 倍频点；中频枪身少一些闷感
    if (sn.f && !P.sd) this._noise(t, Math.max(sn.d || 0.02, 0.024), { type: 'highpass', freq: sn.f * pj, q: 0.7, gain: (sn.g || 0.4) * v * 2.4, attack: 0.0008, pan: cp(pn) });
    const cr = P.crack;
    if (cr) this._noise(t, cr.d, { type: cr.t === 'bp' ? 'bandpass' : 'lowpass', freq: cr.f * 1.45 * pj, freqEnd: cr.e * 1.5 * pj, q: cr.q || 0.8, gain: cr.g * v * 1.12, attack: 0.0012, pan: cp(pn) });
    const bd = P.body;
    if (bd) this._noise(t + 0.004, bd.d, { type: 'lowpass', freq: bd.f * 1.6 * pj, freqEnd: (bd.e || bd.f * 0.42) * 1.5 * pj, q: 0.7, gain: bd.g * v * 1.15, attack: 0.006, pan: pn2 });
    const lo = P.low;
    if (lo) this._tone(t, { freq: lo.f * pj, freqEnd: lo.e * pj, dur: lo.d, type: lo.type || 'sine', gain: lo.g * v, attack: 0.0018, pan: cp(pn) });
    if (P.sub) this._tone(t + 0.004, { freq: P.sub.f * pj, freqEnd: P.sub.e * pj, dur: P.sub.d, type: 'sine', gain: P.sub.g * v, attack: 0.006, pan: 0 });
    const tl = P.tail;
    if (tl) {
      // 低频余响（土壤/建筑反射的隆隆声）+ 中频空气尾音：低通 200Hz 的白噪声能量太低，按 2.3 倍频点 + 2.5 倍增益补偿，让余响在听感上真正存在
      this._noise(t + 0.014, tl.d, { type: 'lowpass', freq: tl.f * 2.3 * pj, freqEnd: tl.f * 0.9 * pj, q: 0.6, gain: tl.g * v * 2.5, attack: P.sd ? 0.03 : 0.02, pan: pn2 });
      if (cr) this._noise(t + 0.01, tl.d * 0.72, { type: 'bandpass', freq: Math.max(520, cr.e * 2.2) * pj, freqEnd: Math.max(260, cr.e * 1.1) * pj, q: 0.45, gain: tl.g * v * 2.0, attack: 0.025, pan: cp(-pn) });
    }
    if (P.ring) {
      this._tone(t + 0.004, { freq: P.ring.f * pj, dur: P.ring.d, type: 'triangle', gain: P.ring.g * v, pan: pn2 });
      this._tone(t + 0.004, { freq: P.ring.f * 1.58 * pj, dur: P.ring.d * 0.72, type: 'sine', gain: P.ring.g * 0.55 * v, pan: cp(-pn) });
    }
    const mc = P.mech;
    if (mc) {
      const tick = (at, f, g) => this._noise(t + at, 0.03, { type: 'bandpass', freq: f * pj, q: 3.2, gain: g * v, attack: 0.001, pan: cp(pn + 0.04) });
      tick(mc.at, mc.f, mc.g);
      if (mc.at2) tick(mc.at2, mc.f2 || mc.f * 1.15, mc.g2 || mc.g * 0.8);
    }
  }

  // 主入口：name 为音效名，opts {vol, pan, rate}
  play(name, opts = {}) {
    if (!this.ctx) { if (!opts.lazy) this.init(); if (!this.ctx) return; }
    if (this.ctx.state === 'suspended' && this.ctx.resume) { try { const pr = this.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
    const t = this.ctx.currentTime + 0.001;
    const v = (opts.vol === undefined ? 1 : opts.vol);
    const pan = opts.pan || 0;
    const rate = opts.rate || 1;
    // v4.46：枪械专属枪声（gs_<武器id>）与旧版分类名统一路由到 GUN_PROFILES 引擎
    const gk = name.indexOf('gs_') === 0 ? name.slice(3) : GUN_ALIAS[name];
    if (gk && GUN_PROFILES[gk]) { this._gun(gk, t, v, pan, rate); return; }
    switch (name) {
      case 'rifle': this._noise(t, 0.16, { freq: 1500, freqEnd: 300, gain: 0.85 * v, q: 0.9, pan }); this._noise(t, 0.35, { freq: 500, gain: 0.35 * v, pan }); this._tone(t, { freq: 190 * rate, freqEnd: 52, dur: 0.13, gain: 0.75 * v, pan }); break;
      case 'rifle_sd': this._noise(t, 0.09, { type: 'bandpass', freq: 1600, q: 1.4, gain: 0.5 * v, pan }); this._tone(t, { freq: 200 * rate, freqEnd: 70, dur: 0.08, gain: 0.35 * v, pan }); break;
      case 'mg': this._noise(t, 0.14, { freq: 1100, freqEnd: 240, gain: 0.85 * v, q: 0.8, pan }); this._noise(t, 0.3, { freq: 380, gain: 0.35 * v, pan }); this._tone(t, { freq: 150 * rate, freqEnd: 45, dur: 0.12, gain: 0.7 * v, pan }); break;
      case 'smg': this._noise(t, 0.11, { freq: 2000, freqEnd: 500, gain: 0.7 * v, q: 0.9, pan }); this._tone(t, { freq: 230 * rate, freqEnd: 80, dur: 0.07, gain: 0.5 * v, pan }); break;
      case 'pistol': this._noise(t, 0.10, { freq: 2400, freqEnd: 700, gain: 0.7 * v, q: 0.8, pan }); this._noise(t, 0.22, { freq: 700, gain: 0.22 * v, pan }); this._tone(t, { freq: 260 * rate, freqEnd: 90, dur: 0.07, gain: 0.55 * v, pan }); break;
      case 'pistol_sd': this._noise(t, 0.07, { type: 'bandpass', freq: 1700, q: 1.6, gain: 0.5 * v, pan }); this._tone(t, { freq: 180, freqEnd: 90, dur: 0.05, gain: 0.25 * v, pan }); break;
      case 'deagle': this._noise(t, 0.18, { freq: 1800, freqEnd: 350, gain: 0.95 * v, q: 0.8, pan }); this._noise(t, 0.45, { freq: 420, gain: 0.4 * v, pan }); this._tone(t, { freq: 170 * rate, freqEnd: 42, dur: 0.16, gain: 0.85 * v, pan }); break;
      case 'shotgun': this._noise(t, 0.32, { freq: 1400, freqEnd: 180, gain: 1.0 * v, q: 0.7, pan }); this._noise(t, 0.5, { freq: 300, gain: 0.45 * v, pan }); this._tone(t, { freq: 130 * rate, freqEnd: 38, dur: 0.22, gain: 0.95 * v, pan }); break;
      case 'sniper': this._noise(t, 0.5, { freq: 1800, freqEnd: 160, gain: 1.0 * v, q: 0.6, pan }); this._noise(t, 0.9, { freq: 260, gain: 0.5 * v, pan }); this._noise(t, 0.05, { type: 'highpass', freq: 3500, gain: 0.6 * v, pan }); this._tone(t, { freq: 140 * rate, freqEnd: 32, dur: 0.35, gain: 1.0 * v, pan }); break;
      case 'knife': this._noise(t, 0.12, { type: 'bandpass', freq: 900, freqEnd: 2600, q: 2.0, gain: 0.45 * v, pan }); break;
      case 'knife_hit': this._noise(t, 0.09, { freq: 900, gain: 0.7 * v, pan }); this._tone(t, { freq: 320, freqEnd: 120, dur: 0.08, gain: 0.5 * v, pan }); break;
      case 'draw': this._noise(t, 0.05, { type: 'bandpass', freq: 2600, q: 2, gain: 0.3 * v, pan }); this._noise(t + 0.06, 0.04, { type: 'bandpass', freq: 1500, q: 2, gain: 0.3 * v, pan }); break;
      case 'reload_mag': this._noise(t, 0.05, { type: 'bandpass', freq: 1200, q: 2, gain: 0.4 * v, pan }); this._noise(t + 0.05, 0.08, { freq: 420, gain: 0.35 * v, pan }); break;
      case 'reload_in': this._noise(t, 0.06, { freq: 700, gain: 0.45 * v, pan }); this._noise(t + 0.07, 0.05, { type: 'bandpass', freq: 2100, q: 2.5, gain: 0.4 * v, pan }); break;
      case 'reload_bolt': this._noise(t, 0.07, { type: 'bandpass', freq: 1700, q: 3, gain: 0.5 * v, pan }); this._noise(t + 0.11, 0.07, { type: 'bandpass', freq: 1200, q: 3, gain: 0.5 * v, pan }); break;
      // v4.47：电梯到站提示音（双音叮咚）与曳引机低频
      case 'elev_ding': this._tone(t, { freq: 988 * rate, dur: 0.16, type: 'triangle', gain: 0.32 * v, pan }); this._tone(t + 0.16, { freq: 784 * rate, dur: 0.34, type: 'triangle', gain: 0.3 * v, pan }); this._tone(t, { freq: 1976 * rate, dur: 0.1, type: 'sine', gain: 0.07 * v, pan }); break;
      case 'elev_hum': this._tone(t, { freq: 64 * rate, freqEnd: 52 * rate, dur: 1.9, type: 'sawtooth', gain: 0.11 * v, attack: 0.22, pan }); this._noise(t, 1.7, { type: 'lowpass', freq: 140, gain: 0.16 * v, pan }); break;
      case 'shell': this._tone(t, { freq: 2400 + Math.random() * 800, freqEnd: 1600, dur: 0.06, type: 'triangle', gain: 0.12 * v, pan }); break;
      case 'horn': {   // v4.60：AI 车鸣笛（双音喇叭 392Hz + 494Hz，短促两声）
        for (const dl of [0, 0.20]) { this._tone(t + dl, { freq: 392 * rate, dur: 0.16, type: 'sawtooth', gain: 0.22 * v, attack: 0.01, pan }); this._tone(t + dl, { freq: 494 * rate, dur: 0.16, type: 'square', gain: 0.07 * v, attack: 0.01, pan }); }
        break;
      }
      case 'step': this._noise(t, 0.06, { freq: 380 + Math.random() * 120, gain: 0.22 * v, pan }); this._tone(t, { freq: 90, freqEnd: 50, dur: 0.04, gain: 0.12 * v, pan }); break;
      case 'land': this._noise(t, 0.1, { freq: 260, gain: 0.35 * v, pan }); this._tone(t, { freq: 80, freqEnd: 40, dur: 0.08, gain: 0.3 * v, pan }); break;
      case 'jump': this._noise(t, 0.06, { type: 'bandpass', freq: 600, q: 1.2, gain: 0.14 * v, pan }); break;
      case 'hit': this._tone(t, { freq: 1500, freqEnd: 1100, dur: 0.035, type: 'square', gain: 0.14 * v }); this._noise(t, 0.03, { freq: 2500, gain: 0.22 * v }); break;
      case 'hit_armor': this._tone(t, { freq: 900, freqEnd: 700, dur: 0.05, type: 'triangle', gain: 0.2 * v }); break;
      case 'headshot': this._tone(t, { freq: 2300, freqEnd: 1700, dur: 0.09, type: 'triangle', gain: 0.32 * v }); this._noise(t, 0.04, { type: 'highpass', freq: 3000, gain: 0.3 * v }); break;
      case 'kill': this._tone(t, { freq: 880, dur: 0.07, type: 'triangle', gain: 0.26 * v }); this._tone(t + 0.07, { freq: 1320, dur: 0.12, type: 'triangle', gain: 0.26 * v }); break;
      case 'hitmarker_armor': this._tone(t, { freq: 600, dur: 0.03, type: 'square', gain: 0.1 * v }); break;
      case 'hurt': this._tone(t, { freq: 190, freqEnd: 90, dur: 0.15, type: 'sawtooth', gain: 0.3 * v }); this._noise(t, 0.12, { freq: 500, gain: 0.35 * v }); break;
      case 'death': this._tone(t, { freq: 300, freqEnd: 60, dur: 0.6, type: 'sawtooth', gain: 0.3 * v }); break;
      case 'explosion': this._noise(t, 1.1, { freq: 1600, freqEnd: 90, gain: 1.0 * v, q: 0.6, pan }); this._noise(t, 0.45, { type: 'highpass', freq: 1800, gain: 0.5 * v, pan }); this._tone(t, { freq: 95, freqEnd: 26, dur: 0.7, gain: 1.0 * v, pan }); break;
      // v4.30：弹射物武器音效（RPG 火箭发射 / 榴弹发射器 / 子弹跳弹）
      case 'rpg': this._noise(t, 0.75, { freq: 950, freqEnd: 110, gain: 1.0 * v, q: 0.7, pan }); this._tone(t, { freq: 95, freqEnd: 45, dur: 0.55, type: 'sawtooth', gain: 0.55 * v, pan }); this._noise(t + 0.08, 0.9, { freq: 600, freqEnd: 140, gain: 0.55 * v, q: 0.6, pan }); break;
      case 'gl': this._tone(t, { freq: 170, freqEnd: 62, dur: 0.26, type: 'triangle', gain: 0.85 * v, pan }); this._noise(t, 0.3, { freq: 850, freqEnd: 170, gain: 0.65 * v, pan }); break;
      case 'ricochet': this._tone(t, { freq: 2800 + Math.random() * 900, freqEnd: 1150, dur: 0.18, type: 'triangle', gain: 0.3 * v, pan }); this._noise(t, 0.08, { type: 'highpass', freq: 2400, gain: 0.22 * v, pan }); break;
      case 'flash': this._noise(t, 0.3, { type: 'highpass', freq: 2200, gain: 0.9 * v, pan }); this._tone(t, { freq: 3600, freqEnd: 2800, dur: 0.25, gain: 0.25 * v, pan }); break;
      case 'smoke': this._noise(t, 1.6, { type: 'highpass', freq: 1200, gain: 0.5 * v, attack: 0.15, pan }); this._tone(t, { freq: 220, freqEnd: 120, dur: 0.2, gain: 0.3 * v, pan }); break;
      case 'fire': this._noise(t, 0.45, { freq: 520, gain: 0.5 * v, pan }); this._noise(t + 0.1, 0.4, { type: 'highpass', freq: 900, gain: 0.22 * v, pan }); break;
      case 'glass': this._tone(t, { freq: 3200, freqEnd: 2400, dur: 0.08, type: 'triangle', gain: 0.3 * v, pan }); this._noise(t + 0.03, 0.12, { type: 'highpass', freq: 4000, gain: 0.3 * v, pan }); break;
      // ── v3.8：玻璃窗碎裂 / 玻璃受击 / 材质脚步 / 道具破碎 / 翻窗 ──
      case 'glass_hit': {
        const f0 = 2600 + Math.random() * 1800;
        this._tone(t, { freq: f0, freqEnd: f0 * 0.72, dur: 0.06, type: 'triangle', gain: 0.22 * v, pan });
        this._noise(t, 0.05, { type: 'highpass', freq: 4200, gain: 0.26 * v, pan });
        break;
      }
      case 'glass_break': {
        // 主破片 + 一串高频玻璃雨（随机音高 / 随机时间，像整扇窗哗啦碎落）
        this._noise(t, 0.16, { type: 'highpass', freq: 2800, gain: 0.75 * v, pan });
        this._noise(t, 0.22, { freq: 650, freqEnd: 180, gain: 0.45 * v, pan });
        const n = 11 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) {
          const tt = t + 0.015 + Math.random() * 0.55, f = 2300 + Math.random() * 3600;
          this._tone(tt, { freq: f, freqEnd: f * 0.86, dur: 0.03 + Math.random() * 0.07, type: 'triangle', gain: (0.12 + Math.random() * 0.16) * v * (1 - i * 0.035), pan: Math.max(-0.9, Math.min(0.9, pan + (Math.random() - 0.5) * 0.4)) });
        }
        this._noise(t + 0.05, 0.5, { type: 'highpass', freq: 5200, gain: 0.2 * v, attack: 0.02, pan });   // 碎片落地沙沙声
        break;
      }
      case 'break_wood': this._noise(t, 0.17, { freq: 900, freqEnd: 220, gain: 0.8 * v, q: 0.7, pan }); this._noise(t + 0.03, 0.22, { type: 'bandpass', freq: 450, q: 1.4, gain: 0.5 * v, pan }); this._tone(t, { freq: 150, freqEnd: 60, dur: 0.12, type: 'triangle', gain: 0.5 * v, pan }); for (let i = 0; i < 3; i++) this._tone(t + 0.04 + Math.random() * 0.16, { freq: 700 + Math.random() * 700, freqEnd: 420, dur: 0.035, type: 'square', gain: 0.1 * v, pan }); break;
      case 'break_metal': this._noise(t, 0.22, { type: 'bandpass', freq: 1500, freqEnd: 500, q: 2.4, gain: 0.6 * v, pan }); this._tone(t, { freq: 320, freqEnd: 120, dur: 0.35, type: 'sawtooth', gain: 0.25 * v, pan }); this._tone(t + 0.02, { freq: 1720, freqEnd: 1580, dur: 0.25, type: 'triangle', gain: 0.18 * v, pan }); this._noise(t + 0.05, 0.35, { freq: 380, gain: 0.4 * v, pan }); break;
      case 'step_wood': this._noise(t, 0.055, { type: 'bandpass', freq: 430 + Math.random() * 90, q: 1.3, gain: 0.26 * v, pan }); this._tone(t, { freq: 155 + Math.random() * 25, freqEnd: 96, dur: 0.05, type: 'triangle', gain: 0.16 * v, pan }); break;
      case 'step_tile': this._noise(t, 0.035, { type: 'bandpass', freq: 2200 + Math.random() * 500, q: 2.2, gain: 0.2 * v, pan }); this._tone(t, { freq: 1700 + Math.random() * 300, freqEnd: 1100, dur: 0.028, type: 'triangle', gain: 0.1 * v, pan }); this._noise(t, 0.05, { freq: 350, gain: 0.14 * v, pan }); break;
      case 'step_concrete': this._noise(t, 0.055, { type: 'bandpass', freq: 720 + Math.random() * 200, q: 1.2, gain: 0.25 * v, pan }); this._noise(t, 0.04, { freq: 300, gain: 0.16 * v, pan }); break;
      case 'step_carpet': this._noise(t, 0.07, { type: 'lowpass', freq: 230 + Math.random() * 60, gain: 0.3 * v, pan }); this._tone(t, { freq: 70, freqEnd: 46, dur: 0.05, gain: 0.12 * v, pan }); break;
      case 'step_metal': this._noise(t, 0.04, { type: 'bandpass', freq: 1300 + Math.random() * 300, q: 3, gain: 0.24 * v, pan }); this._tone(t, { freq: 235 + Math.random() * 40, freqEnd: 170, dur: 0.1, type: 'triangle', gain: 0.1 * v, pan }); this._noise(t, 0.05, { freq: 260, gain: 0.16 * v, pan }); break;
      case 'step_stair': this._noise(t, 0.05, { type: 'bandpass', freq: 640 + Math.random() * 180, q: 1.6, gain: 0.26 * v, pan }); this._tone(t, { freq: 128 + Math.random() * 20, freqEnd: 82, dur: 0.055, type: 'triangle', gain: 0.15 * v, pan }); break;
      case 'vault': this._noise(t, 0.09, { type: 'bandpass', freq: 520, freqEnd: 900, q: 1.1, gain: 0.26 * v, pan }); this._tone(t, { freq: 140, freqEnd: 190, dur: 0.08, type: 'triangle', gain: 0.12 * v, pan }); this._noise(t + 0.07, 0.06, { freq: 300, gain: 0.18 * v, pan }); break;
      case 'bounce': this._noise(t, 0.04, { type: 'bandpass', freq: 1400, q: 4, gain: 0.25 * v, pan }); break;
      // ── v3.9：人物疼痛（惨叫 / 闷哼 / 肉声中弹 / 骨折 / 断肢撕裂 / 血溅 / 心跳）──
      case 'pain': {
        // 受击闷哼：低频喉音（锯齿波快速下滑）+ 胸腔噪声，rate 随机改变音高形成多人差异
        const f = (150 + Math.random() * 40) * rate;
        this._tone(t, { freq: f, freqEnd: f * 0.55, dur: 0.16 + Math.random() * 0.08, type: 'sawtooth', gain: 0.24 * v, attack: 0.015, pan });
        this._tone(t, { freq: f * 2.1, freqEnd: f * 1.1, dur: 0.12, type: 'triangle', gain: 0.1 * v, attack: 0.02, pan });
        this._noise(t, 0.14, { type: 'bandpass', freq: 620 + Math.random() * 200, q: 2.2, gain: 0.26 * v, attack: 0.02, pan });
        break;
      }
      case 'pain_self': {
        // 自己受伤：更近更沉的闷哼 + 呼吸抽气
        this._tone(t, { freq: 120 * rate, freqEnd: 70 * rate, dur: 0.22, type: 'sawtooth', gain: 0.3 * v, attack: 0.01, pan });
        this._noise(t, 0.2, { type: 'bandpass', freq: 520, freqEnd: 340, q: 2.4, gain: 0.32 * v, attack: 0.015, pan });
        this._noise(t + 0.06, 0.14, { type: 'highpass', freq: 1600, gain: 0.12 * v, attack: 0.03, pan });   // 倒抽凉气
        break;
      }
      case 'flesh_hit': {
        // 子弹打进肉里：低频湿闷 "噗" + 软组织撕裂
        this._noise(t, 0.09, { type: 'lowpass', freq: 520, freqEnd: 180, q: 1.6, gain: 0.55 * v, pan });
        this._tone(t, { freq: 120 * rate, freqEnd: 48, dur: 0.08, type: 'triangle', gain: 0.32 * v, pan });
        this._noise(t + 0.015, 0.08, { type: 'bandpass', freq: 1300, freqEnd: 500, q: 1.8, gain: 0.18 * v, pan });
        break;
      }
      case 'armor_hit': {
        // 防弹衣 / 头盔挡住子弹：金属闷响 + 叮
        this._tone(t, { freq: 760 + Math.random() * 200, freqEnd: 420, dur: 0.07, type: 'triangle', gain: 0.28 * v, pan });
        this._tone(t, { freq: 2300 + Math.random() * 500, dur: 0.1, type: 'sine', gain: 0.1 * v, pan });
        this._noise(t, 0.05, { type: 'highpass', freq: 2600, gain: 0.26 * v, pan });
        this._tone(t, { freq: 130, freqEnd: 62, dur: 0.09, type: 'sine', gain: 0.3 * v, pan });
        break;
      }
      case 'bone_snap': {
        // 骨折：干脆的 "咔嚓" 两声 + 高频碎响
        this._noise(t, 0.035, { type: 'bandpass', freq: 2100, q: 3.5, gain: 0.6 * v, pan });
        this._tone(t, { freq: 900, freqEnd: 320, dur: 0.03, type: 'square', gain: 0.22 * v, pan });
        this._noise(t + 0.055, 0.045, { type: 'bandpass', freq: 1500, q: 3.2, gain: 0.5 * v, pan });
        this._tone(t + 0.055, { freq: 640, freqEnd: 260, dur: 0.04, type: 'square', gain: 0.16 * v, pan });
        break;
      }
      case 'limb_tear': {
        // 手脚被打断：骨头碎裂 + 肌肉撕裂湿响 + 血喷
        this._noise(t, 0.035, { type: 'bandpass', freq: 2000, q: 3.4, gain: 0.6 * v, pan });
        this._noise(t + 0.04, 0.22, { type: 'bandpass', freq: 520, freqEnd: 1900, q: 1.3, gain: 0.62 * v, pan });
        this._tone(t + 0.04, { freq: 210 * rate, freqEnd: 70, dur: 0.2, type: 'sawtooth', gain: 0.34 * v, pan });
        this._noise(t + 0.16, 0.26, { type: 'lowpass', freq: 480, freqEnd: 150, gain: 0.55 * v, pan });
        this._tone(t + 0.2, { freq: 78, freqEnd: 34, dur: 0.2, type: 'sine', gain: 0.5 * v, pan });
        break;
      }
      case 'gore_splat': {
        // 血肉 / 断肢落地：湿重的一摊
        this._noise(t, 0.16, { type: 'lowpass', freq: 620, freqEnd: 160, q: 1.4, gain: 0.6 * v, pan });
        this._noise(t + 0.02, 0.12, { type: 'bandpass', freq: 1100, freqEnd: 380, q: 1.6, gain: 0.3 * v, pan });
        this._tone(t, { freq: 95, freqEnd: 40, dur: 0.14, type: 'sine', gain: 0.45 * v, pan });
        break;
      }
      case 'heartbeat': {
        // 濒死心跳：咚—咚 两下低频
        this._tone(t, { freq: 66, freqEnd: 40, dur: 0.13, type: 'sine', gain: 0.55 * v });
        this._tone(t + 0.19, { freq: 58, freqEnd: 34, dur: 0.16, type: 'sine', gain: 0.42 * v });
        break;
      }
      case 'pain_breath': {
        // 疼痛喘息：带通噪声两段一吸一呼
        this._noise(t, 0.24, { type: 'bandpass', freq: 700, freqEnd: 1100, q: 1.8, gain: 0.22 * v, attack: 0.06, pan });
        this._noise(t + 0.34, 0.3, { type: 'bandpass', freq: 560, freqEnd: 380, q: 1.8, gain: 0.18 * v, attack: 0.03, pan });
        break;
      }
      // v4.0：状态音效
      case 'status_bad': {
        // 中了负面状态：两声下行方波提示
        this._tone(t, { freq: 420, freqEnd: 300, dur: 0.11, type: 'square', gain: 0.14 * v });
        this._tone(t + 0.12, { freq: 300, freqEnd: 190, dur: 0.16, type: 'square', gain: 0.13 * v });
        break;
      }
      case 'cough': {
        // 呛烟咳嗽：短促带通噪声 两声
        this._noise(t, 0.1, { type: 'bandpass', freq: 900, freqEnd: 500, q: 2.2, gain: 0.3 * v, attack: 0.015, pan });
        this._noise(t + 0.16, 0.13, { type: 'bandpass', freq: 760, freqEnd: 420, q: 2.4, gain: 0.24 * v, attack: 0.015, pan });
        break;
      }
      case 'gas': {
        // 毒气弹：嘶嘶泄气声
        this._noise(t, 0.5, { type: 'highpass', freq: 2400, freqEnd: 5200, q: 0.9, gain: 0.35 * v, attack: 0.04 });
        this._noise(t + 0.12, 0.6, { type: 'bandpass', freq: 3000, q: 1.2, gain: 0.22 * v, attack: 0.1 });
        break;
      }
      case 'burn': {
        // 火焰灼烧：低频噪声 + 噼啪
        this._noise(t, 0.3, { type: 'lowpass', freq: 520, freqEnd: 360, q: 0.7, gain: 0.22 * v, attack: 0.03 });
        this._noise(t + 0.05, 0.04, { type: 'highpass', freq: 2600, gain: 0.12 * v });
        this._noise(t + 0.18, 0.03, { type: 'highpass', freq: 3200, gain: 0.09 * v });
        break;
      }
      case 'frost': {
        // 冰霜：高频晶莹下行
        this._tone(t, { freq: 2100, freqEnd: 900, dur: 0.24, type: 'sine', gain: 0.16 * v });
        this._tone(t + 0.05, { freq: 3100, freqEnd: 1500, dur: 0.18, type: 'triangle', gain: 0.08 * v });
        break;
      }
      case 'buy': this._tone(t, { freq: 1400, dur: 0.05, type: 'triangle', gain: 0.22 * v }); this._tone(t + 0.06, { freq: 1900, dur: 0.09, type: 'triangle', gain: 0.22 * v }); this._noise(t, 0.06, { freq: 900, gain: 0.2 * v }); break;
      case 'click': this._tone(t, { freq: 1100, dur: 0.025, type: 'square', gain: 0.12 * v }); break;
      case 'deny': this._tone(t, { freq: 220, dur: 0.12, type: 'square', gain: 0.18 * v }); break;
      case 'beep': this._tone(t, { freq: 880, dur: 0.12, type: 'sine', gain: 0.3 * v }); break;
      case 'go': this._tone(t, { freq: 660, dur: 0.1, type: 'square', gain: 0.25 * v }); this._tone(t + 0.12, { freq: 990, dur: 0.22, type: 'square', gain: 0.25 * v }); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * 0.11, { freq: f, dur: 0.2, type: 'triangle', gain: 0.24 * v })); break;
      case 'lose': [523, 466, 392, 311].forEach((f, i) => this._tone(t + i * 0.13, { freq: f, dur: 0.24, type: 'sine', gain: 0.24 * v })); break;
      case 'scope': this._noise(t, 0.04, { type: 'bandpass', freq: 2800, q: 3, gain: 0.2 * v }); break;
      case 'siren': this._tone(t, { freq: 520 * rate, freqEnd: 1060 * rate, dur: 0.52, type: 'sawtooth', gain: 0.15 * v, attack: 0.05, pan }); this._tone(t, { freq: 262 * rate, freqEnd: 530 * rate, dur: 0.52, type: 'square', gain: 0.045 * v, attack: 0.05, pan }); break;   // v1.4 警笛
      // ── v1.7：搜刮 / 开锁 / 开柜 音效 ──
      case 'pickup': this._tone(t, { freq: 620 + Math.random() * 80, freqEnd: 900, dur: 0.07, type: 'triangle', gain: 0.24 * v, pan }); this._noise(t, 0.05, { type: 'bandpass', freq: 2400, q: 2.5, gain: 0.2 * v, pan }); break;
      case 'search': this._noise(t, 0.16 + Math.random() * 0.08, { type: 'bandpass', freq: 1700 + Math.random() * 900, freqEnd: 1200, q: 1.4, gain: 0.3 * v, pan }); this._tone(t + 0.05, { freq: 300 + Math.random() * 140, dur: 0.05, type: 'triangle', gain: 0.08 * v, pan }); break;
      case 'unlock': this._tone(t, { freq: 1900, dur: 0.02, type: 'square', gain: 0.14 * v, pan }); this._tone(t + 0.07, { freq: 2300, dur: 0.02, type: 'square', gain: 0.14 * v, pan }); this._tone(t + 0.14, { freq: 1500, dur: 0.03, type: 'square', gain: 0.18 * v, pan }); this._tone(t + 0.2, { freq: 420, freqEnd: 240, dur: 0.16, type: 'triangle', gain: 0.26 * v, pan }); break;
      case 'door': this._noise(t, 0.42, { type: 'bandpass', freq: 520 + Math.random() * 160, freqEnd: 260, q: 3.2, gain: 0.3 * v, attack: 0.05, pan }); this._tone(t + 0.05, { freq: 150, freqEnd: 82, dur: 0.3, type: 'sawtooth', gain: 0.1 * v, pan }); this._tone(t + 0.4, { freq: 210, dur: 0.05, type: 'triangle', gain: 0.2 * v, pan }); break;
      // ── v3.5：徽章技能（蓄力 / 震地 / 疾影 / 圣盾 / 贯日炮 / 血怒）──
      case 'charge': this._tone(t, { freq: 220 * rate, freqEnd: 440 * rate, dur: 0.22, type: 'triangle', gain: 0.22 * v, attack: 0.04 }); break;
      case 'charge_tick': this._tone(t, { freq: 520 * rate, dur: 0.04, type: 'triangle', gain: 0.16 * v }); this._tone(t, { freq: 780 * rate, dur: 0.03, type: 'sine', gain: 0.08 * v }); break;
      case 'charge_full': this._tone(t, { freq: 880, dur: 0.07, type: 'triangle', gain: 0.26 * v }); this._tone(t + 0.07, { freq: 1320, dur: 0.12, type: 'triangle', gain: 0.26 * v }); break;
      case 'charm_quake': this._noise(t, 0.7, { freq: 480, freqEnd: 60, gain: 1.0 * v, q: 0.5, pan }); this._tone(t, { freq: 110 * rate, freqEnd: 28, dur: 0.55, type: 'sine', gain: 0.95 * v, pan }); this._noise(t + 0.02, 0.3, { freq: 1800, freqEnd: 300, gain: 0.4 * v, pan }); break;
      case 'charm_blitz': this._noise(t, 0.22, { type: 'bandpass', freq: 900, freqEnd: 3200, q: 1.6, gain: 0.55 * v, pan }); this._tone(t, { freq: 300 * rate, freqEnd: 900 * rate, dur: 0.16, type: 'sawtooth', gain: 0.22 * v, pan }); break;
      case 'charm_ward': [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * 0.05, { freq: f, dur: 0.22, type: 'sine', gain: 0.2 * v, pan })); this._noise(t, 0.3, { type: 'highpass', freq: 2400, gain: 0.24 * v, pan }); break;
      case 'charm_rail': this._tone(t, { freq: 1800 * rate, freqEnd: 120, dur: 0.42, type: 'sawtooth', gain: 0.42 * v, pan }); this._noise(t, 0.5, { freq: 2200, freqEnd: 160, gain: 0.8 * v, q: 0.7, pan }); this._tone(t + 0.05, { freq: 70, freqEnd: 30, dur: 0.4, type: 'sine', gain: 0.7 * v, pan }); break;
      case 'charm_fury': this._tone(t, { freq: 130 * rate, freqEnd: 260 * rate, dur: 0.45, type: 'sawtooth', gain: 0.32 * v, attack: 0.06, pan }); this._noise(t, 0.35, { freq: 380, gain: 0.4 * v, pan }); this._tone(t + 0.18, { freq: 390 * rate, dur: 0.16, type: 'square', gain: 0.14 * v, pan }); break;
      case 'charm_pick': [660, 880, 1320].forEach((f, i) => this._tone(t + i * 0.06, { freq: f, dur: 0.18, type: 'triangle', gain: 0.22 * v })); break;
      default: this._tone(t, { freq: 700, dur: 0.04, gain: 0.15 * v });
    }
  }

  // 3D 空间音效：根据听者位置与朝向计算音量与左右声道
  spatial(name, x, y, z, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const L = this.listener;
    const dx = x - L.x, dy = y - L.y, dz = z - L.z;
    const dist = Math.hypot(dx, dy, dz);
    const base = opts.vol === undefined ? 1 : opts.vol;
    const maxD = opts.maxDist || 70;
    if (dist > maxD) return;
    const vol = base * Math.max(0.04, 1 / (1 + dist * 0.085));
    const ang = Math.atan2(-dx, -dz) - L.yaw;   // 相对朝向
    const pan = Math.max(-0.85, Math.min(0.85, Math.sin(ang)));
    this.play(name, { vol, pan, rate: opts.rate });
  }

  // 环境风声（低频噪声，循环）
  startAmbient() {
    this.init();
    if (!this.ctx || this._amb) return;
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.3;
    const g = c.createGain(); g.gain.value = (this._ambGain !== undefined ? this._ambGain : 0.05);   // v4.58：环境风声增益可调（参数台）
    const lfo = c.createOscillator(); lfo.frequency.value = 0.11;
    const lfoG = c.createGain(); lfoG.gain.value = 0.025;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(this.input || this.master);
    src.start(); lfo.start();
    this._amb = { src, g };
  }
  setAmbient(v) { this._ambGain = v; if (this._amb) this._amb.g.gain.value = v; }
}