// v4.51 地下城 3.0 —— B1 商业街 / B2 地铁枢纽 / B3 研究所 · 下水道 · 泵房 / B4 远古遗迹
//   ① 28 种可交互物件（抓娃娃机 / 街机 / 扭蛋机 / 自拍亭 / 按摩椅 / 直饮水 / 充电桩 / 许愿池 / 热食机 / 拳力机 /
//      AED / 紧急电话 / 研究所终端 / 样本柜 / 冷却阀 / 反应堆控制台 / 备用发电机 / 洗消通道 / 闸门阀轮 / 排水暗格 /
//      泵房控制台 / 火盆 / 符文石碑 / 祭坛 / 晶簇 / 石碑 / 宝箱 / 陶罐）共 50 个实物，全部 F 交互、有状态与贴图级反馈
//   ② 遗迹祭坛解谜：点亮主厅 4 座火盆 + 激活 4 块符文石碑 → 祭坛苏醒（地面符文环亮起，拜祭获得远古之力）
//   ③ 氛围升级：B1 顶部管线 / 导视地灯带 / 墙裙霓虹；B2 天花肋梁 / 立柱霓虹环 / 双向吊牌；B3 反应堆警戒地线 / 桥架；
//      下水道与泵房顶部主管道；B4 祭坛外圈八边形符文环
//   所有静态几何按材质合批成少量 Mesh；动态发光件（屏幕 / 火焰 / 符文 / 晶簇…）各自独立以便随状态闪烁变色
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Y = { B1: -4.0, B2: -10.0, B3: -16.0, B4: -22.0 };
const CEIL = { B1: -0.55, B2: -4.6, B3: -10.9, B4: -16.6 };

const PALETTE = {
  steel: { c: 0x8f9aa6, r: 0.38, m: 0.78 }, metal: { c: 0x5c6670, r: 0.5, m: 0.6 },
  dark: { c: 0x141920, r: 0.62, m: 0.35 }, body: { c: 0x2a313a, r: 0.5, m: 0.42 },
  white: { c: 0xd9e0e8, r: 0.5, m: 0.12 }, red: { c: 0xb8322a, r: 0.48, m: 0.28 },
  amber: { c: 0xd99a2b, r: 0.5, m: 0.25 }, green: { c: 0x2e9b5a, r: 0.52, m: 0.2 },
  cyan: { c: 0x2f9fb8, r: 0.42, m: 0.25 }, pink: { c: 0xd63f7a, r: 0.48, m: 0.2 },
  purple: { c: 0x6b45b8, r: 0.48, m: 0.22 }, yellow: { c: 0xe6c22e, r: 0.5, m: 0.22 },
  wood: { c: 0x6e4322, r: 0.82, m: 0.04 }, stone: { c: 0x655c50, r: 0.9, m: 0.05 },
  gold: { c: 0xd0a040, r: 0.34, m: 0.86 },
  glass: { c: 0xc4ecff, r: 0.08, m: 0.1, transparent: true, opacity: 0.22, depthWrite: false },
  // 合批发光色（装饰用 MeshBasicMaterial）
  gCyan: { basic: 0x3ee6ff }, gPink: { basic: 0xff5fa2 }, gAmber: { basic: 0xffb648 },
  gPurple: { basic: 0x9a5cff }, gGreen: { basic: 0x5dff8a }, gWhite: { basic: 0xdfeaf2 }, gOrange: { basic: 0xff8a3a },
};

/* ══════════ 小工具：以「底面中心」为原点的物件搭建器（静态件按材质合批，动态发光件独立成 mesh） ══════════ */
class PB {
  constructor() { this.items = []; this.dyn = []; }
  _a(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) { if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz); geo.translate(x, y, z); this.items.push({ mat, geo }); return this; }
  box(mat, w, h, d, x, y, z, ry = 0) { return this._a(mat, new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0); }
  cyl(mat, rt, rb, h, x, y, z, seg = 10, rx = 0, rz = 0) { return this._a(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, 0, rz); }
  sph(mat, r, x, y, z, seg = 8) { return this._a(mat, new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1)), x, y, z); }
  tor(mat, R, r, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14) { return this._a(mat, new THREE.TorusGeometry(R, r, 6, seg), x, y, z, rx, ry, rz); }
  glass(w, h, d, x, y, z) { return this.box('glass', w, h, d, x, y, z); }
  dbox(color, tag, w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); this.dyn.push({ color, tag, geo: g }); return this; }
  dcyl(color, tag, rt, rb, h, x, y, z, seg = 10, rx = 0, rz = 0) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); this.dyn.push({ color, tag, geo: g }); return this; }
}

/* ══════════ 物件造型（正面统一朝本地 +z，底面中心为原点，单位 m） ══════════ */
const BUILD = {
  // —— B1 商业街 / 娱乐 ——
  claw(B) {                                     // 抓娃娃机 1.02×0.94×2.3
    B.box('body', 1.02, 0.98, 0.92, 0, 0.5, 0); B.box('dark', 1.06, 0.1, 0.96, 0, 1.0, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('steel', 0.05, 0.95, 0.05, sx * 0.48, 1.52, sz * 0.42);
    B.glass(0.92, 0.9, 0.03, 0, 1.52, 0.44); B.glass(0.92, 0.9, 0.03, 0, 1.52, -0.44);
    B.glass(0.03, 0.9, 0.84, -0.48, 1.52, 0); B.glass(0.03, 0.9, 0.84, 0.48, 1.52, 0);
    for (const [px, pz, c] of [[-0.24, -0.1, 'pink'], [0.05, -0.2, 'cyan'], [0.27, 0.02, 'amber'], [-0.1, 0.16, 'white'], [0.18, 0.22, 'pink'], [-0.3, 0.12, 'green']]) B.sph(c, 0.13, px, 1.13, pz);
    B.cyl('steel', 0.02, 0.02, 0.4, 0, 1.78, 0); B.cyl('steel', 0.06, 0.06, 0.05, 0, 1.55, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283; B.box('steel', 0.03, 0.2, 0.03, Math.cos(a) * 0.09, 1.45, Math.sin(a) * 0.09); }
    B.box('body', 1.04, 0.3, 0.94, 0, 2.18, 0); B.dbox(0xff5fa2, 'pulse', 0.9, 0.22, 0.03, 0, 2.18, 0.47);
    B.box('dark', 0.52, 0.12, 0.05, 0, 0.84, 0.465); B.dbox(0x3ee6ff, 'pulse', 0.34, 0.06, 0.02, -0.18, 0.68, 0.47);
    B.cyl('red', 0.04, 0.04, 0.07, 0.3, 0.84, 0.48, 8, Math.PI / 2);
  },
  arcade(B) {                                   // 街机 0.9×0.74×2.15
    B.box('body', 0.86, 1.0, 0.7, 0, 0.5, 0); B.box('dark', 0.9, 0.12, 0.74, 0, 1.02, 0);
    B.box('body', 0.86, 0.78, 0.26, 0, 1.46, -0.2); B.dbox(0x7a5cff, 'pulse', 0.66, 0.52, 0.03, 0, 1.46, -0.06);
    B.box('dark', 0.72, 0.06, 0.3, 0, 1.1, 0.14); B.dbox(0xff5fa2, 'pulse', 0.2, 0.03, 0.1, -0.16, 1.135, 0.14); B.dbox(0x3ee6ff, 'pulse', 0.2, 0.03, 0.1, 0.16, 1.135, 0.14);
    B.sph('red', 0.035, 0.3, 1.16, 0.2); B.cyl('white', 0.02, 0.02, 0.1, -0.3, 1.17, 0.2);
    B.box('body', 0.9, 0.26, 0.74, 0, 1.98, -0.02); B.dbox(0xffb648, 'pulse', 0.78, 0.18, 0.03, 0, 1.98, 0.36); B.box('dark', 0.86, 0.06, 0.06, 0, 0.06, 0.36);
  },
  gacha(B) {                                    // 扭蛋机 0.74×0.7×1.65
    B.box('red', 0.72, 0.72, 0.68, 0, 0.36, 0); B.box('dark', 0.74, 0.06, 0.7, 0, 0.75, 0);
    B.cyl('steel', 0.34, 0.34, 0.08, 0, 0.82, 0, 12); B.cyl('glass', 0.3, 0.32, 0.6, 0, 1.15, 0, 14);
    B.cyl('red', 0.33, 0.33, 0.1, 0, 1.5, 0, 14); B.cyl('white', 0.15, 0.15, 0.06, 0, 1.58, 0, 10);
    for (const [px, py, pz, c] of [[-0.14, 0.98, 0.1, 'amber'], [0.12, 0.96, 0.12, 'cyan'], [0.02, 1.0, -0.12, 'pink'], [-0.08, 1.18, 0.04, 'green'], [0.1, 1.2, -0.06, 'white'], [0, 1.34, 0.06, 'amber']]) B.sph(c, 0.07, px, py, pz, 6);
    B.dbox(0xffb648, 'pulse', 0.5, 0.16, 0.03, 0, 0.56, 0.35); B.cyl('steel', 0.06, 0.06, 0.06, 0, 0.34, 0.35, 8, Math.PI / 2);
    B.box('dark', 0.3, 0.12, 0.05, 0, 0.14, 0.35);
  },
  photobooth(B) {                               // 自助自拍亭 1.4×1.3×2.5
    B.box('body', 1.4, 2.2, 1.26, 0, 1.1, -0.02); B.box('dark', 0.86, 1.85, 0.06, 0, 1.0, 0.61);
    for (let i = 0; i < 5; i++) B.box(i % 2 ? 'pink' : 'purple', 0.16, 1.8, 0.04, -0.32 + i * 0.16, 1.0, 0.655);
    B.box('pink', 1.44, 0.34, 1.3, 0, 2.34, 0); B.dbox(0xff5fa2, 'pulse', 1.24, 0.22, 0.03, 0, 2.34, 0.66);
    B.dbox(0xffffff, 'flash', 0.3, 0.2, 0.04, 0.5, 1.92, 0.64);
    B.box('dark', 0.5, 0.3, 0.05, 0, 1.72, 0.63); B.box('steel', 0.44, 0.08, 0.26, 0, 0.8, 0.5);
  },
  massage(B) {                                  // 按摩椅 1.0×1.05×1.55
    B.box('dark', 0.86, 0.34, 0.9, 0, 0.2, 0); B.box('body', 0.7, 0.16, 0.72, 0, 0.45, 0.02);
    B.box('body', 0.7, 0.95, 0.16, 0, 0.98, -0.36); B.box('dark', 0.76, 0.14, 0.18, 0, 1.48, -0.38);
    for (const sx of [-1, 1]) { B.box('dark', 0.14, 0.34, 0.72, sx * 0.42, 0.66, 0.02); B.dbox(0x3ee6ff, 'pulse', 0.03, 0.1, 0.34, sx * 0.5, 0.7, 0.02); }
    B.box('body', 0.62, 0.2, 0.34, 0, 0.5, 0.56); B.box('dark', 0.5, 0.1, 0.1, 0, 0.62, 0.44);
  },
  drink(B) {                                    // 直饮水台 0.8×0.5×1.15
    B.box('steel', 0.8, 1.0, 0.42, 0, 0.5, 0); B.box('dark', 0.82, 0.08, 0.46, 0, 1.04, 0);
    B.box('white', 0.56, 0.2, 0.36, 0, 0.9, 0.08); B.dbox(0x3ee6ff, 'water', 0.56, 0.1, 0.06, 0, 0.78, 0.22);
    B.cyl('steel', 0.03, 0.03, 0.12, 0, 0.78, 0.18, 8, 0.5); B.dbox(0x5dff8a, 'pulse', 0.1, 0.1, 0.02, 0.24, 1.04, 0.225);
  },
  charger(B) {                                  // 手机充电桩 0.5×0.4×1.35
    B.box('body', 0.46, 1.3, 0.34, 0, 0.65, 0); B.box('dark', 0.5, 0.1, 0.38, 0, 0.05, 0);
    B.dbox(0x3ee6ff, 'pulse', 0.36, 0.3, 0.03, 0, 1.02, 0.18); B.dbox(0xffb648, 'pulse', 0.3, 0.05, 0.03, 0, 1.26, 0.18);
    for (let i = 0; i < 3; i++) B.box('white', 0.03, 0.34, 0.02, -0.12 + i * 0.12, 0.62, 0.18);
    B.box('red', 0.1, 0.1, 0.06, 0.14, 0.8, 0.19); B.cyl('white', 0.02, 0.02, 0.1, -0.1, 0.8, 0.19, 6, Math.PI / 2);
  },
  fountain(B) {                                 // 许愿池 1.9×1.9×1.3
    B.box('stone', 1.9, 0.5, 1.9, 0, 0.25, 0); B.box('dark', 1.98, 0.1, 1.98, 0, 0.55, 0);
    B.dbox(0x3ee6ff, 'water', 1.7, 0.04, 1.7, 0, 0.61, 0); B.cyl('stone', 0.2, 0.28, 0.36, 0, 0.76, 0, 8);
    B.cyl('stone', 0.42, 0.3, 0.12, 0, 0.98, 0, 8); B.dcyl(0x9fe9ff, 'water', 0.06, 0.12, 0.2, 0, 1.1, 0, 8);
    for (const [cx, cz] of [[0.62, 0.5], [-0.55, 0.58], [0.58, -0.52], [-0.6, -0.4]]) B.sph('gold', 0.05, cx, 0.62, cz, 6);
  },
  hotfood(B) {                                  // 热食自助贩卖机 1.0×0.78×1.95
    B.box('red', 1.0, 1.9, 0.74, 0, 0.95, 0); B.box('dark', 1.04, 0.12, 0.78, 0, 0.06, 0);
    B.dbox(0xffb648, 'warm', 0.76, 0.86, 0.03, 0, 1.3, 0.375);
    for (let r = 0; r < 3; r++) { B.box('steel', 0.78, 0.03, 0.05, 0, 0.94 + r * 0.3, 0.4); for (let c = 0; c < 3; c++) B.box((r + c) % 2 ? 'amber' : 'white', 0.1, 0.12, 0.08, -0.26 + c * 0.26, 1.03 + r * 0.3, 0.35); }
    B.dbox(0xff5fa2, 'pulse', 0.84, 0.2, 0.03, 0, 1.82, 0.375); B.box('dark', 0.5, 0.14, 0.06, -0.18, 0.36, 0.375); B.box('white', 0.16, 0.24, 0.04, 0.3, 0.44, 0.38);
  },
  punch(B) {                                    // 拳力测试机 0.9×0.74×2.05
    B.box('body', 0.85, 0.5, 0.7, 0, 0.25, 0); B.box('steel', 0.6, 1.5, 0.34, 0, 1.25, -0.15);
    B.cyl('red', 0.27, 0.27, 0.16, 0, 1.3, 0.06, 12, Math.PI / 2); B.dbox(0xffb648, 'pulse', 0.36, 0.5, 0.03, 0, 1.78, 0.03);
    for (let i = 0; i < 4; i++) B.dbox(0x5dff8a, 'pulse', 0.06, 0.08, 0.03, -0.09 + i * 0.06, 1.6 + i * 0.1, 0.045);
    B.box('dark', 0.62, 0.12, 0.36, 0, 0.54, -0.14);
  },
  // —— 站厅 / 通用医疗 ——
  aed(B) {                                      // AED 急救站（壁挂，lift=0.85）0.6×0.3×0.7
    B.box('white', 0.56, 0.66, 0.28, 0, 0.33, 0); B.box('red', 0.3, 0.1, 0.02, 0, 0.48, 0.145); B.box('red', 0.1, 0.3, 0.02, 0, 0.48, 0.145);
    B.dbox(0x5dff8a, 'pulse', 0.12, 0.06, 0.02, 0.18, 0.56, 0.145); B.dbox(0x3ee6ff, 'pulse', 0.36, 0.14, 0.02, 0, 0.2, 0.145);
    B.box('steel', 0.58, 0.05, 0.3, 0, 0.02, 0);
  },
  phone(B) {                                    // 紧急求助电话 0.48×0.28×1.6
    B.box('amber', 0.46, 0.62, 0.24, 0, 1.24, 0); B.box('body', 0.46, 0.9, 0.2, 0, 0.48, -0.02);
    B.box('dark', 0.34, 0.4, 0.06, 0, 1.2, 0.13); B.dbox(0x3ee6ff, 'pulse', 0.2, 0.12, 0.03, 0, 1.12, 0.17);
    B.box('red', 0.36, 0.3, 0.1, 0, 1.38, 0.16); B.dbox(0x3ee6ff, 'pulse', 0.3, 0.06, 0.03, 0, 1.55, 0.13);
  },
  // —— B3 黑箱研究所 ——
  terminal(B) {                                 // 研究所终端 1.0×0.62×1.48
    B.box('body', 0.95, 0.78, 0.52, 0, 0.39, 0); B.box('steel', 1.0, 0.08, 0.6, 0, 0.82, 0.02);
    B.box('dark', 0.86, 0.5, 0.18, 0, 1.12, -0.12); B.dbox(0x5dff8a, 'term', 0.68, 0.36, 0.03, 0, 1.12, -0.02);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) B.box('dark', 0.08, 0.03, 0.06, -0.28 + c * 0.095, 0.88, 0.08 + r * 0.1);
    B.dbox(0xffb648, 'pulse', 0.2, 0.05, 0.03, 0, 1.42, -0.04);
  },
  sample(B) {                                   // 样本柜 1.3×0.56×2.1
    B.box('body', 1.25, 2.0, 0.5, 0, 1.0, 0); B.box('dark', 1.29, 0.12, 0.54, 0, 2.04, 0); B.glass(1.08, 1.62, 0.03, 0, 1.12, 0.245);
    for (let r = 0; r < 4; r++) { B.box('steel', 1.08, 0.03, 0.3, 0, 0.42 + r * 0.4, 0.16); for (let c = 0; c < 5; c++) B.cyl(['green', 'cyan', 'red', 'amber', 'pink'][(r + c) % 5], 0.035, 0.045, 0.16, -0.4 + c * 0.2, 0.52 + r * 0.4, 0.2, 6); }
    B.dbox(0x3ee6ff, 'pulse', 0.8, 0.08, 0.03, 0, 2.04, 0.27); B.box('red', 0.1, 0.1, 0.04, 0.54, 1.0, 0.27);
  },
  valve(B) {                                    // 冷却阀 0.64×0.5×1.55
    B.box('body', 0.5, 1.1, 0.36, 0, 0.55, 0); B.cyl('steel', 0.09, 0.09, 0.6, 0, 1.1, 0, 8, 0, Math.PI / 2);
    B.tor('red', 0.2, 0.035, 0, 0.82, 0.22); B.cyl('red', 0.04, 0.04, 0.2, 0, 0.82, 0.22, 6, Math.PI / 2);
    B.dbox(0xff5fa2, 'pulse', 0.3, 0.1, 0.03, 0, 1.44, 0.2); B.box('dark', 0.56, 0.1, 0.4, 0, 0.05, 0);
  },
  rex(B) {                                      // 反应堆控制台 1.36×0.76×1.42
    B.box('body', 1.3, 0.8, 0.62, 0, 0.4, 0); B.box('dark', 1.34, 0.14, 0.7, 0, 0.86, 0.05);
    B.box('body', 1.3, 0.5, 0.26, 0, 1.1, -0.22); B.dbox(0x3ee6ff, 'rex', 0.4, 0.3, 0.03, -0.36, 1.12, -0.08); B.dbox(0x5dff8a, 'rex', 0.4, 0.3, 0.03, 0.36, 1.12, -0.08);
    B.box('dark', 0.5, 0.1, 0.4, 0, 0.95, 0.12); B.cyl('red', 0.14, 0.14, 0.1, 0, 1.02, 0.12, 12); B.dbox(0xff3b3b, 'rex', 0.24, 0.03, 0.24, 0, 1.075, 0.12);
    B.box('yellow', 0.3, 0.08, 0.03, 0, 0.5, 0.315);
  },
  generator(B) {                                // 备用发电机 1.56×1.0×1.45
    B.box('dark', 1.5, 0.24, 0.95, 0, 0.12, 0); B.box('body', 1.3, 0.85, 0.8, -0.05, 0.67, 0);
    for (let i = 0; i < 6; i++) B.box('steel', 0.04, 0.7, 0.84, -0.5 + i * 0.16, 0.67, 0);
    B.cyl('steel', 0.12, 0.12, 0.9, 0.05, 1.22, 0.25, 10, 0, Math.PI / 2); B.cyl('steel', 0.05, 0.05, 0.6, 0.62, 1.2, 0.25, 8);
    B.dbox(0xffb648, 'gen', 0.34, 0.22, 0.03, -0.3, 0.86, 0.41); B.dcyl(0x5dff8a, 'gen', 0.1, 0.1, 0.05, 0.35, 0.86, 0.41, 10, Math.PI / 2);
    B.box('red', 0.18, 0.18, 0.08, 0.6, 0.4, 0.42);
  },
  decon(B) {                                    // 洗消通道（拱门，宽沿本地 x）2.3×0.7×2.5
    for (const sx of [-1, 1]) { B.box('steel', 0.22, 2.3, 0.6, sx * 0.95, 1.15, 0); B.dbox(0x3ee6ff, 'pulse', 0.08, 1.6, 0.04, sx * 0.83, 1.2, 0.31); }
    B.box('steel', 2.12, 0.24, 0.62, 0, 2.42, 0); B.dbox(0x9fefc0, 'pulse', 1.6, 0.06, 0.05, 0, 2.29, 0.3);
    for (let i = 0; i < 4; i++) B.cyl('steel', 0.04, 0.04, 0.12, -0.54 + i * 0.36, 2.26, 0.1, 6);
    B.box('dark', 1.7, 0.05, 0.5, 0, 0.025, 0); B.dbox(0x5dff8a, 'pulse', 0.36, 0.14, 0.03, 1.0, 1.7, 0.31);
  },
  // —— B3 下水道 / 泵房 ——
  sluice(B) {                                   // 闸门阀轮 0.86×0.46×1.25
    B.box('body', 0.8, 0.5, 0.4, 0, 0.25, 0); B.cyl('steel', 0.16, 0.16, 0.3, 0, 1.0, 0.05, 10, Math.PI / 2);
    B.tor('red', 0.3, 0.045, 0, 1.0, 0.25); B.cyl('red', 0.05, 0.05, 0.3, 0, 1.0, 0.25, 6, Math.PI / 2);
    for (let i = 0; i < 3; i++) B.box('steel', 0.05, 0.04, 0.05, -0.14 + i * 0.14, 1.0, 0.3);
    B.dbox(0xffb648, 'pulse', 0.56, 0.14, 0.03, 0, 0.42, 0.21); B.box('dark', 0.84, 0.08, 0.44, 0, 0.04, 0);
  },
  drain(B) {                                    // 排水格栅暗格（贴地）1.0×0.7×0.1
    B.box('dark', 1.0, 0.06, 0.7, 0, 0.03, 0);
    for (let i = 0; i < 6; i++) B.box('steel', 0.07, 0.05, 0.66, -0.4 + i * 0.16, 0.065, 0);
    B.dbox(0x5dff8a, 'pulse', 0.3, 0.02, 0.2, 0, 0.07, 0);
  },
  pumpctl(B) {                                  // 泵房控制台 0.96×0.5×1.36
    B.box('body', 0.9, 1.25, 0.42, 0, 0.63, 0); B.box('dark', 0.94, 0.1, 0.46, 0, 1.3, 0);
    B.dbox(0xffb648, 'pulse', 0.5, 0.3, 0.03, 0, 0.98, 0.22);
    for (let i = 0; i < 3; i++) { B.dbox(i ? 0x5dff8a : 0xff3b3b, 'pulse', 0.12, 0.08, 0.03, -0.26 + i * 0.26, 0.66, 0.22); B.cyl('steel', 0.05, 0.05, 0.08, -0.26 + i * 0.26, 0.44, 0.22, 8, Math.PI / 2); }
    B.box('dark', 0.94, 0.12, 0.46, 0, 0.06, 0);
  },
  // —— B4 远古遗迹 ——
  brazier(B) {                                  // 火盆 0.72×0.72×1.5
    B.box('stone', 0.7, 0.18, 0.7, 0, 0.09, 0); B.cyl('stone', 0.24, 0.32, 0.6, 0, 0.48, 0, 8);
    B.box('stone', 0.66, 0.14, 0.66, 0, 0.85, 0); B.cyl('dark', 0.3, 0.2, 0.18, 0, 1.0, 0, 8);
    B.dbox(0xff8a3a, 'flame', 0.44, 0.66, 0.44, 0, 1.38, 0); B.dbox(0xffe08a, 'flame2', 0.24, 0.5, 0.24, 0, 1.34, 0);
  },
  rune(B) {                                     // 符文石碑 0.9×0.56×1.7
    B.box('stone', 0.8, 0.2, 0.5, 0, 0.1, 0); B.box('stone', 0.74, 1.2, 0.3, 0, 0.8, 0); B.box('stone', 0.56, 0.2, 0.3, 0, 1.5, 0);
    B.dbox(0xb86bff, 'rune', 0.34, 0.8, 0.03, 0, 0.85, 0.16); B.dbox(0xb86bff, 'rune', 0.34, 0.8, 0.03, 0, 0.85, -0.16);
    B.dbox(0xb86bff, 'rune', 0.5, 0.06, 0.03, 0, 1.05, 0.175); B.dbox(0xb86bff, 'rune', 0.06, 0.56, 0.03, 0, 0.85, 0.18);
    B.dbox(0xb86bff, 'rune', 0.5, 0.06, 0.03, 0, 1.05, -0.175);
  },
  altar(B) {                                    // 祭坛顶圣火（建在祭坛顶，lift=1.5；苏醒后由暗转亮）
    B.cyl('dark', 0.32, 0.42, 0.24, 0, 0.12, 0, 10); B.tor('gold', 0.42, 0.05, 0, 0.24, 0, Math.PI / 2);
    B.dbox(0xff8a3a, 'altarglow', 0.66, 0.46, 0.66, 0, 0.46, 0); B.dbox(0xffd86b, 'altarglow', 0.4, 0.62, 0.4, 0, 0.52, 0); B.dbox(0xfff0c0, 'altarglow', 0.2, 0.8, 0.2, 0, 0.6, 0);
  },
  crystal(B) {                                  // 发光晶簇 0.92×0.92×1.45
    B.box('stone', 0.9, 0.24, 0.9, 0, 0.12, 0); B.cyl('purple', 0.14, 0.2, 0.7, -0.15, 0.6, 0.05, 6); B.cyl('cyan', 0.11, 0.16, 0.55, 0.2, 0.5, -0.12, 6); B.cyl('purple', 0.08, 0.12, 0.4, 0.05, 0.45, 0.24, 6);
    B.dbox(0xb86bff, 'crystal', 0.3, 0.86, 0.3, -0.15, 0.68, 0.05); B.dbox(0x3ee6ff, 'crystal2', 0.22, 0.68, 0.22, 0.2, 0.56, -0.12); B.dbox(0xb86bff, 'crystal2', 0.16, 0.5, 0.16, 0.05, 0.5, 0.24);
  },
  tablet(B) {                                   // 石碑铭文 1.14×0.5×1.94
    B.box('stone', 1.1, 0.2, 0.5, 0, 0.1, 0); B.box('stone', 1.0, 1.5, 0.28, 0, 0.95, 0); B.box('stone', 0.8, 0.18, 0.3, 0, 1.76, 0);
    for (let i = 0; i < 4; i++) B.dbox(0xffb648, 'pulse', 0.62 - i * 0.06, 0.06, 0.03, 0, 0.45 + i * 0.24, 0.145);
    B.dbox(0xff8a3a, 'pulse', 0.2, 0.2, 0.03, 0, 1.55, 0.15);
  },
  chest(B) {                                    // 遗迹宝箱 1.16×0.76×0.8
    B.box('wood', 1.1, 0.5, 0.7, 0, 0.25, 0); B.box('dark', 1.14, 0.08, 0.74, 0, 0.02, 0);
    B.box('wood', 1.1, 0.22, 0.7, 0, 0.62, -0.02);
    for (const sx of [-0.42, 0.42]) B.box('gold', 0.08, 0.74, 0.74, sx, 0.4, 0); B.box('gold', 0.14, 0.16, 0.06, 0, 0.56, 0.38);
    B.dbox(0xffd86b, 'chestglow', 0.9, 0.04, 0.04, 0, 0.52, 0.36); B.dbox(0xffd86b, 'chestglow', 0.4, 0.12, 0.03, 0, 0.34, 0.36);
  },
  pot(B) {                                      // 陶罐 0.56×0.56×0.8
    B.cyl('stone', 0.16, 0.24, 0.6, 0, 0.3, 0, 10); B.cyl('stone', 0.24, 0.16, 0.16, 0, 0.68, 0, 10);
    B.tor('gold', 0.19, 0.03, 0, 0.56, 0, Math.PI / 2); B.box('gold', 0.08, 0.78, 0.04, 0, 0.39, 0.22);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; B.dbox(0x655c50, 'shards', 0.18, 0.07, 0.13, Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28, a); }
  },
};

/* ══════════ 物件清单：kind / 楼层 y / 坐标 / 朝向 yaw（正面朝向） / 交互半径 / 碰撞 / 造型 ══════════ */
// solid: [halfW, halfD, height, mat] 或数组多块；mesh 默认用 KIND→BUILD；lift 抬高整机（壁挂）；ix/iz 单独指定交互点
const DEFS = [
  // —— B1 中央商业街 · 北排（z≈5.1，面朝 −z）——
  { kind: 'claw', x: -4.4, z: 5.1, y: Y.B1, yaw: Math.PI, r: 2.1, solid: [0.52, 0.48, 2.3, 'metal'] },
  { kind: 'arcade', x: -1.9, z: 5.1, y: Y.B1, yaw: Math.PI, r: 2.1, solid: [0.46, 0.38, 2.15, 'metal'] },
  { kind: 'gacha', x: 0.5, z: 5.1, y: Y.B1, yaw: Math.PI, r: 2.0, solid: [0.38, 0.36, 1.65, 'metal'] },
  { kind: 'photobooth', x: 3.2, z: 5.2, y: Y.B1, yaw: Math.PI, r: 2.2, solid: [0.72, 0.66, 2.5, 'metal'] },
  { kind: 'massage', x: -7.4, z: 5.0, y: Y.B1, yaw: Math.PI, r: 2.1, solid: [0.44, 0.5, 1.1, 'metal'] },
  { kind: 'charger', x: -9.6, z: 5.3, y: Y.B1, yaw: Math.PI, r: 1.9, solid: [0.25, 0.2, 1.35, 'metal'] },
  { kind: 'drink', x: 8.9, z: 5.3, y: Y.B1, yaw: Math.PI, r: 2.0, solid: [0.42, 0.24, 1.15, 'metal'] },
  // —— B1 中央商业街 · 南排（z≈-5.1，面朝 +z）——
  { kind: 'fountain', x: -4.6, z: -5.4, y: Y.B1, yaw: 0, r: 2.3, solid: [0.96, 0.96, 0.62, 'stone'] },
  { kind: 'hotfood', x: -0.4, z: -5.1, y: Y.B1, yaw: 0, r: 2.1, solid: [0.52, 0.4, 1.95, 'metal'] },
  { kind: 'aed', x: 2.2, z: -5.15, y: Y.B1, yaw: 0, r: 1.9, lift: 0.85, solid: null },
  { kind: 'charger', x: 4.9, z: -5.15, y: Y.B1, yaw: 0, r: 1.9, solid: [0.25, 0.2, 1.35, 'metal'] },
  // —— B1 东地下街（小吃街，z≈8.1 面朝 +z）——
  { kind: 'arcade', x: 44.8, z: 8.1, y: Y.B1, yaw: 0, r: 2.1, solid: [0.46, 0.38, 2.15, 'metal'] },
  { kind: 'gacha', x: 46.6, z: 8.1, y: Y.B1, yaw: 0, r: 2.0, solid: [0.38, 0.36, 1.65, 'metal'] },
  { kind: 'claw', x: 59.2, z: 8.1, y: Y.B1, yaw: 0, r: 2.1, solid: [0.52, 0.48, 2.3, 'metal'] },
  { kind: 'hotfood', x: 57.0, z: 8.1, y: Y.B1, yaw: 0, r: 2.1, solid: [0.52, 0.4, 1.95, 'metal'] },
  { kind: 'drink', x: 61.3, z: 8.05, y: Y.B1, yaw: 0, r: 2.0, solid: [0.42, 0.24, 1.15, 'metal'] },
  { kind: 'photobooth', x: 48.6, z: 8.2, y: Y.B1, yaw: 0, r: 2.2, solid: [0.72, 0.66, 2.5, 'metal'] },
  // —— B1 西地下街（拳场 / 仓库）——
  { kind: 'punch', x: -47.4, z: -17.4, y: Y.B1, yaw: 0, r: 2.1, solid: [0.46, 0.38, 2.05, 'metal'] },
  { kind: 'charger', x: -42.4, z: -12.2, y: Y.B1, yaw: -Math.PI / 2, r: 1.9, solid: [0.25, 0.2, 1.35, 'metal'] },
  { kind: 'aed', x: -62.2, z: -16.4, y: Y.B1, yaw: Math.PI / 2, r: 1.9, lift: 0.85, solid: null },
  // —— B2 中央站厅 ——
  { kind: 'aed', x: 12.2, z: 12.6, y: Y.B2, yaw: -Math.PI / 2, r: 2.0, lift: 0.85, solid: null },
  { kind: 'phone', x: -12.2, z: 12.4, y: Y.B2, yaw: Math.PI / 2, r: 2.0, solid: [0.24, 0.15, 1.6, 'metal'] },
  { kind: 'drink', x: 11.2, z: 3.4, y: Y.B2, yaw: -Math.PI / 2, r: 2.0, solid: [0.42, 0.24, 1.15, 'metal'] },
  { kind: 'charger', x: -11.2, z: 3.6, y: Y.B2, yaw: Math.PI / 2, r: 1.9, solid: [0.25, 0.2, 1.35, 'metal'] },
  // —— B3 黑箱研究所 ——
  { kind: 'terminal', x: -10.6, z: -10.5, y: Y.B3, yaw: -Math.PI / 2, r: 2.1, solid: [0.5, 0.32, 1.48, 'metal'] },
  { kind: 'terminal', x: -20.8, z: -20.5, y: Y.B3, yaw: 0, r: 2.1, solid: [0.5, 0.32, 1.48, 'metal'] },
  { kind: 'sample', x: -33.8, z: 1.6, y: Y.B3, yaw: Math.PI / 2, r: 2.2, solid: [0.66, 0.28, 2.1, 'metal'] },
  { kind: 'valve', x: -13.4, z: -6.0, y: Y.B3, yaw: -Math.PI / 2, r: 2.0, solid: [0.33, 0.25, 1.55, 'metal'] },
  { kind: 'rex', x: -18.2, z: -6.0, y: Y.B3, yaw: -Math.PI / 2, r: 2.2, solid: [0.7, 0.38, 1.42, 'metal'] },
  { kind: 'generator', x: -33.6, z: -6.6, y: Y.B3, yaw: Math.PI / 2, r: 2.3, solid: [0.8, 0.5, 1.45, 'metal'] },
  { kind: 'decon', x: -10.2, z: 0.0, y: Y.B3, yaw: Math.PI / 2, r: 2.2, solid: null, extraSolids: [[-0.95, 0, 0, 0.12, 0.3, 2.3, 'metal'], [0.95, 0, 0, 0.12, 0.3, 2.3, 'metal']] },   // 只挡两侧立柱，门洞净宽 1.66m
  // —— B3 下水道 / 泵房 ——
  { kind: 'sluice', x: 20.0, z: 1.86, y: Y.B3, yaw: Math.PI, r: 2.1, lift: 0.72, solid: null },   // 下水道步道仅 0.85m 宽：壁挂阀轮，不设落地碰撞
  { kind: 'drain', x: 32.0, z: 1.45, y: Y.B3, yaw: 0, r: 1.9, solid: null },
  { kind: 'pumpctl', x: 58.0, z: 18.5, y: Y.B3, yaw: Math.PI, r: 2.1, solid: [0.5, 0.26, 1.36, 'metal'] },
  // —— B4 远古遗迹主厅 ——
  { kind: 'brazier', x: 85.4, z: 12.4, y: Y.B4, yaw: 0, r: 2.1, solid: [0.36, 0.36, 1.0, 'stone'] },
  { kind: 'brazier', x: 94.6, z: 12.4, y: Y.B4, yaw: 0, r: 2.1, solid: [0.36, 0.36, 1.0, 'stone'] },
  { kind: 'brazier', x: 85.4, z: 22.6, y: Y.B4, yaw: 0, r: 2.1, solid: [0.36, 0.36, 1.0, 'stone'] },
  { kind: 'brazier', x: 94.6, z: 22.6, y: Y.B4, yaw: 0, r: 2.1, solid: [0.36, 0.36, 1.0, 'stone'] },
  { kind: 'rune', x: 80.6, z: 11.6, y: Y.B4, yaw: Math.PI, r: 2.1, solid: [0.4, 0.28, 1.7, 'stone'] },
  { kind: 'rune', x: 99.4, z: 11.6, y: Y.B4, yaw: Math.PI, r: 2.1, solid: [0.4, 0.28, 1.7, 'stone'] },
  { kind: 'rune', x: 80.6, z: 22.4, y: Y.B4, yaw: 0, r: 2.1, solid: [0.4, 0.28, 1.7, 'stone'] },
  { kind: 'rune', x: 99.4, z: 22.4, y: Y.B4, yaw: 0, r: 2.1, solid: [0.4, 0.28, 1.7, 'stone'] },
  { kind: 'altar', x: 90, z: 17.0, y: Y.B4, yaw: 0, ix: 90, iz: 20.9, r: 2.6, lift: 1.5, solid: null },
  { kind: 'crystal', x: 101.8, z: 15.2, y: Y.B4, yaw: 0.6, r: 2.0, solid: [0.46, 0.46, 1.2, 'stone'] },
  { kind: 'crystal', x: 77.6, z: 24.4, y: Y.B4, yaw: 2.1, r: 2.0, solid: [0.46, 0.46, 1.2, 'stone'] },
  { kind: 'tablet', x: 90, z: 5.0, y: Y.B4, yaw: 0, r: 2.2, solid: [0.56, 0.28, 1.94, 'stone'] },
  { kind: 'pot', x: 82.2, z: 28.4, y: Y.B4, yaw: 0, r: 1.8, solid: [0.26, 0.26, 0.74, 'stone'] },
  { kind: 'pot', x: 98.6, z: 5.6, y: Y.B4, yaw: 0.8, r: 1.8, solid: [0.26, 0.26, 0.74, 'stone'] },
  { kind: 'pot', x: 110.4, z: 22.6, y: Y.B4, yaw: 2.2, r: 1.8, solid: [0.26, 0.26, 0.74, 'stone'] },
  // —— B4 墓室 ——
  { kind: 'chest', x: 112, z: 11.7, y: Y.B4, yaw: 0, r: 2.1, solid: [0.58, 0.38, 0.8, 'wood'] },
];

/* ══════════ 祭坛符文环（地面发光八边形，随祭坛苏醒点亮） ══════════ */
const RING = { x: 90, z: 17.0, y: Y.B4, radius: 4.4 };

/* ══════════ 交互文本素材 ══════════ */
const LOGS = [
  '【样本库 · 研究员手记 #042】B4 遗迹里的青铜器不属于任何已知文明，碳测年却只有三百年……把它们从 -22m 抬上来之后，反应堆的冷却曲线就开始不对劲。',
  '【工程部 · 邮件】泵房 2 号排水泵每 90 分钟要手动重启一次，不然东竖井会倒灌。谁再乱拧闸门阀轮，自己下去捞。',
  '【安保部 · 警告】紧急停堆按钮（SCRAM）在反应堆控制台上，红色大按钮。按下后堆芯要冷却 20 秒才允许重启——别当玩具。',
  '【主管 · 备忘】洗消通道能清掉所有实验性负面状态；样本柜里的血清可以急救，但每支要 30 秒配给。通往遗迹的升降机在泵房东侧走廊尽头。',
];
const TABLETS = [
  '「当四火同燃、四符共鸣，沉睡者将睁开眼睛。」——石碑上刻满看不懂的楔形文字，可你偏偏读懂了这一句。',
  '「地底之下的城不是监狱，而是过滤器——胆怯者止步于阶梯，贪婪者止步于祭坛，唯有清醒者得见深渊。」',
  '「献上你的疲惫，换我一次苏醒。」——祭坛的铭文在微光里缓缓亮起。',
];
const WISHES = [
  '愿下一班地铁永远准点。', '愿霓虹城再无战火。', '愿打中每一个爆头。', '愿队友永远不挂机。',
  '愿背包永远装得下。', '愿敌人永远背对你。', '愿下一发子弹长眼睛。', '愿这条路一直通到 B4。',
];
const PHONE_TIPS = [
  '「中央站 1–4 号口都有楼梯与无障碍电梯直通 B1 商业街；去 B2 站厅走商业街南北两侧的楼梯。」',
  '「去黑箱研究所：B2 中央站厅西南角的实验电梯直达 B3，或者从下水道主干道一直往东走。」',
  '「去远古遗迹：东地下街南口进东竖井下到泵房，再坐泵房东侧的升降机……注意安全，那边失联三天了。」',
  '「研究所的备用发电机在样本库西墙，拉响后应急照明能撑十分钟；洗消通道在研究所东门内侧。」',
];
const ALTAR_FAIL = '⛩ 祭坛沉寂无光——点亮主厅的 4 座火盆并激活 4 块符文石碑，才能唤醒祭坛';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

/* ══════════ 主入口 ══════════ */
export function createUndergroundLife({ map, scene, player, hud, sfx, effects }) {
  if (!map || !map.underground) return null;
  const root = new THREE.Group(); root.name = 'uglife'; scene.add(root);

  // —— 材质 ——
  const M = {};
  for (const [k, c] of Object.entries(PALETTE)) {
    if (c.basic !== undefined) { M[k] = new THREE.MeshBasicMaterial({ color: c.basic, toneMapped: false }); continue; }
    M[k] = new THREE.MeshStandardMaterial({ color: c.c, roughness: c.r, metalness: c.m, transparent: !!c.transparent, opacity: c.opacity ?? 1, depthWrite: c.depthWrite !== false });
  }

  // —— 放置合法性检查（新物件不压旧碰撞盒 / 不互相压） ——
  const colliders = map.colliders;
  const overlap = (x, z, hw, hd, y0, y1) => {
    for (const b of colliders) {
      if (b.maxY <= y0 + 0.02 || b.minY >= y1 - 0.02) continue;
      if (x + hw > b.minX - 0.03 && x - hw < b.maxX + 0.03 && z + hd > b.minZ - 0.03 && z - hd < b.maxZ + 0.03) return b;
    }
    return null;
  };
  const placed = [];
  return _create();

  function _create() {
    const S = { map, player, hud, sfx, effects, items: [], near: null, time: 0, altarReady: false, photos: 0, wishes: 0, stats: { used: 0, placed: 0, nudged: 0, skipped: 0, byKind: {} }, root };
    const notify = (text, cls = '') => { if (hud && hud.notify) hud.notify(text, cls); };
    const play = (name, o = {}) => { if (sfx && sfx.play) sfx.play(name, o); };
    const _v = new THREE.Vector3();

    /* ── ① 放置全部交互物件 ── */
    const buildProp = (def, x, z, y, yaw, lift) => {
      const B = new PB();
      (BUILD[def.kind] || (() => { B.box('body', 0.6, 0.6, 0.6, 0, 0.3, 0); }))(B);
      const grp = new THREE.Group(); grp.name = 'ugl_' + def.kind;
      grp.position.set(x, y + (lift || 0), z); grp.rotation.y = yaw;
      const byMat = new Map();
      for (const it of B.items) { let a = byMat.get(it.mat); if (!a) byMat.set(it.mat, a = []); a.push(it.geo); }
      const meshes = [];
      for (const [mat, geos] of byMat) {
        let g; try { g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false); } catch (e) { continue; }
        if (!g) continue;
        const mesh = new THREE.Mesh(g, M[mat] || M.body);
        const lit = mat === 'glass' || /^g[A-Z]/.test(mat);
        mesh.castShadow = !lit; mesh.receiveShadow = !lit;
        grp.add(mesh); meshes.push(mesh);
      }
      const dyn = [];
      for (const d of B.dyn) {
        const mat = new THREE.MeshBasicMaterial({ color: d.color, toneMapped: false });
        const mesh = new THREE.Mesh(d.geo, mat);
        mesh.visible = !(d.tag === 'flash' || d.tag === 'shards');
        grp.add(mesh);
        dyn.push({ mesh, mat, base: new THREE.Color(d.color), color: d.color, tag: d.tag, ph: Math.random() * 6.283 });
      }
      root.add(grp);
      return { grp, meshes, dyn };
    };
    const addCollider = (x, z, ox, oz, hw, hd, y, h, mat, yaw) => {
      // 本地偏移 (ox, oz) → 世界（支持 0 / π / ±π/2 轴向摆放）
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const wx = x + c * ox + s * oz, wz = z - s * ox + c * oz;
      const swap = Math.abs(s) > 0.7;
      const ax = swap ? hd : hw, az = swap ? hw : hd;
      map.addBox(wx - ax, y, wz - az, wx + ax, y + h, wz + az, mat);
    };

    for (const def of DEFS) {
      // 碰撞块列表：[dx, dy, dz, hw, hd, h, mat]
      let boxes = [];
      if (Array.isArray(def.solid)) {
        if (typeof def.solid[0] === 'number') boxes.push([0, 0, 0, ...def.solid]);
        else for (const s of def.solid) boxes.push([0, 0, 0, ...s]);
      }
      if (def.extraSolids) for (const e of def.extraSolids) boxes.push(e);   // [dx, dy, dz, hw, hd, h, mat]
      // 找不被占用的位置（原位优先；被占则 8 方向 × 0.5..3.0m 螺旋微调；仍不行跳过）
      let px = def.x, pz = def.z, moved = 0;
      const fits = (cx, cz) => {
        for (const b of boxes) {
          const s = Math.sin(def.yaw), c = Math.cos(def.yaw);
          const wx = cx + c * b[0] + s * b[2], wz = cz - s * b[0] + c * b[2];
          const swap = Math.abs(s) > 0.7;
          const ax = swap ? b[4] : b[3], az = swap ? b[3] : b[4];
          if (overlap(wx, wz, ax, az, def.y + b[1], def.y + b[1] + b[5])) return false;
        }
        // 交互点不被别的物件占用太近
        for (const p of placed) { if (Math.hypot(p.ix - (def.ix ?? cx), p.iz - (def.iz ?? cz)) < 1.25 && Math.abs(p.y - def.y) < 1) return false; }
        return true;
      };
      let ok = fits(px, pz);
      if (!ok) {
        outer: for (const rr of [0.6, 1.1, 1.6, 2.2, 2.8, 3.4]) {
          for (let a = 0; a < 8; a++) { const ang = a / 8 * 6.283; const tx = def.x + Math.cos(ang) * rr, tz = def.z + Math.sin(ang) * rr; if (fits(tx, tz)) { px = tx; pz = tz; moved = rr; ok = true; break outer; } }
        }
      }
      if (!ok) { S.stats.skipped++; console.warn('[uglife] 跳过（位置不足）', def.kind, def.x, def.z); continue; }
      const lift = def.lift || 0;
      const built = buildProp(def, px, pz, def.y, def.yaw, lift);
      for (const b of boxes) addCollider(px, pz, b[0], b[2], b[3], b[4], def.y + b[1], b[5], b[6] || 'metal', def.yaw);
      const it = {
        kind: def.kind, x: px, z: pz, y: def.y, yaw: def.yaw,
        ix: def.ix !== undefined ? def.ix : px, iz: def.iz !== undefined ? def.iz : pz,
        r: def.r || 2.0, cool: 0, anim: 0, state: 0, regen: 0, scramT: 0, prop: built, dyn: built.dyn, meshes: built.meshes,
      };
      S.items.push(it);
      placed.push({ ix: it.ix, iz: it.iz, y: def.y });
      S.stats.placed++; if (moved) S.stats.nudged++;
      S.stats.byKind[def.kind] = (S.stats.byKind[def.kind] || 0) + 1;
    }

    // 祭坛符文环（非交互装饰件，随 altarReady 点亮）
    const ringBuilt = (() => {
      const B = new PB(); const n = 8, R = RING.radius, seg = 2 * R * Math.sin(Math.PI / n), ry0 = RING.y + 0.015;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + Math.PI / n, x = RING.x + Math.cos(a) * R * Math.cos(Math.PI / n), z = RING.z + Math.sin(a) * R * Math.cos(Math.PI / n);
        const th = a + Math.PI / 2;   // 切向
        B.dbox(0x9a5cff, 'ring', seg, 0.02, 0.14, x, ry0, z, -th);
      }
      // 四角小符印
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; B.dbox(0x9a5cff, 'ring', 0.5, 0.02, 0.5, RING.x + Math.cos(a) * (R - 0.6), ry0, RING.z + Math.sin(a) * (R - 0.6), -a); }
      const grp = new THREE.Group(); grp.name = 'ugl_altar_ring';
      const dyn = [];
      for (const d of B.dyn) { const mat = new THREE.MeshBasicMaterial({ color: 0x9a5cff, toneMapped: false }); const mesh = new THREE.Mesh(d.geo, mat); grp.add(mesh); dyn.push({ mesh, mat, base: new THREE.Color(d.color), color: d.color, tag: d.tag, ph: 0 }); }
      root.add(grp);
      return { dyn };
    })();

    // B4 远景补光两盏（CPU 档只保留最近 3 盏点光，远离玩家时自动被引擎限流关掉；祭坛苏醒后增亮）
    const b4Lights = [];
    try {
      const l1 = new THREE.PointLight(0xffa25a, 16, 17, 2); l1.position.set(90, Y.B4 + 2.7, 21.0); root.add(l1); b4Lights.push({ l: l1, base: 16 });
      const l2 = new THREE.PointLight(0x8a5cff, 12, 19, 2); l2.position.set(90, Y.B4 + 3.0, 16.2); root.add(l2); b4Lights.push({ l: l2, base: 12 });
    } catch (e) {}

    /* ── ② 氛围装饰（按材质合批，静态件仅 ~10 个 draw call） ── */
    const D = new PB();
    // B1 商业街：顶部两根主管 + 两根细管 + 吊架 + 地面导视灯带 + 墙裙霓虹 + 立柱灯环
    { const y1 = CEIL.B1 - 0.22;
      D.cyl('steel', 0.07, 0.07, 78, 0, y1, 7.1, 8, 0, Math.PI / 2); D.cyl('amber', 0.045, 0.045, 78, 0, y1 - 0.04, 7.42, 8, 0, Math.PI / 2);
      D.cyl('steel', 0.07, 0.07, 78, 0, y1, -7.1, 8, 0, Math.PI / 2); D.cyl('purple', 0.045, 0.045, 78, 0, y1 - 0.04, -7.42, 8, 0, Math.PI / 2);
      for (let x = -36; x <= 36; x += 8) { D.box('dark', 0.14, 0.36, 0.72, x, y1 + 0.06, 7.26); D.box('dark', 0.14, 0.36, 0.72, x, y1 + 0.06, -7.26); }
      D.box('gCyan', 74, 0.014, 0.12, 0, Y.B1 + 0.012, 4.95); D.box('gAmber', 74, 0.014, 0.1, 0, Y.B1 + 0.012, -4.95);
      D.box('gPink', 76, 0.05, 0.05, 0, Y.B1 + 2.95, 8.88); D.box('gCyan', 76, 0.05, 0.05, 0, Y.B1 + 2.95, -8.88);
      for (const px of [-34, -24, -12, 12, 24, 34]) D.box('gCyan', 1.06, 0.06, 1.06, px, Y.B1 + 2.6, 0);
      for (let x = -36; x <= 36; x += 9) D.box('gWhite', 3.2, 0.03, 0.5, x, CEIL.B1 - 0.02, 3.8);   // 顶灯盘
      // 东地下街 & 西地下街灯带
      D.box('gAmber', 24, 0.014, 0.1, 53, Y.B1 + 0.012, 16.6); D.box('gPurple', 22, 0.014, 0.1, -53, Y.B1 + 0.012, -8.4);
      D.cyl('steel', 0.06, 0.06, 24, 53, CEIL.B1 - 0.2, 18.4, 8, 0, Math.PI / 2); D.cyl('steel', 0.06, 0.06, 24, -53, CEIL.B1 - 0.2, -18.4, 8, 0, Math.PI / 2);
    }
    // B2 中央站厅：天花肋梁 + 立柱霓虹环 + 站台导视灯带
    { for (const x of [-12, -6, 0, 6, 12]) D.box('dark', 0.45, 0.34, 31.6, x, CEIL.B2 - 0.17, 0);
      for (const [px, pz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) { D.box('gCyan', 1.04, 0.07, 1.04, px, Y.B2 + 2.5, pz); D.box('gCyan', 1.04, 0.07, 1.04, px, Y.B2 + 3.6, pz); }
      D.box('gCyan', 26, 0.014, 0.1, 0, Y.B2 + 0.012, -4.4); D.box('gAmber', 26, 0.014, 0.1, 0, Y.B2 + 0.012, 4.4);
      D.box('gWhite', 12, 0.03, 0.6, 0, CEIL.B2 - 0.03, -10); D.box('gWhite', 12, 0.03, 0.6, 0, CEIL.B2 - 0.03, 10);
    }
    // B3 研究所：反应堆警戒地线 + 顶部桥架；下水道 / 泵房：顶部主管道
    { const RX = -21.5, RZ = -6, Rr = 3.5;
      D.box('gAmber', Rr * 2, 0.014, 0.12, RX, Y.B3 + 0.012, RZ - Rr); D.box('gAmber', Rr * 2, 0.014, 0.12, RX, Y.B3 + 0.012, RZ + Rr);
      D.box('gAmber', 0.12, 0.014, Rr * 2, RX - Rr, Y.B3 + 0.012, RZ); D.box('gAmber', 0.12, 0.014, Rr * 2, RX + Rr, Y.B3 + 0.012, RZ);
      D.box('dark', 26, 0.14, 0.5, -22, CEIL.B3 - 0.1, -6); D.box('dark', 0.5, 0.14, 30, -22, CEIL.B3 - 0.1, -16);
      D.cyl('steel', 0.07, 0.07, 56, 20, Y.B3 + 2.56, 1.72, 8, 0, Math.PI / 2); D.cyl('steel', 0.07, 0.07, 56, 20, Y.B3 + 2.56, -1.72, 8, 0, Math.PI / 2);
      D.cyl('steel', 0.07, 0.07, 56, 51.72, Y.B3 + 2.56, 0, 8, Math.PI / 2, 0); D.cyl('steel', 0.07, 0.07, 56, 48.28, Y.B3 + 2.56, 0, 8, Math.PI / 2, 0);
      D.box('steel', 11, 0.26, 0.26, 58, Y.B3 + 2.5, 10.7); D.box('steel', 0.26, 2.3, 0.26, 52.6, Y.B3 + 1.3, 10.7);
      D.box('steel', 9.2, 0.24, 0.24, 60, Y.B3 + 2.45, 21.4);
    }
    // B4 遗迹：祭坛外圈地面台阶灯带 + 顶部垂挂石环
    { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = 90 + sx * 7.6, pz = 17 + sz * 7.6;
        D.box('stone', 0.5, 0.2, 0.5, px, Y.B4 + 0.1, pz); D.box('stone', 0.34, 0.7, 0.34, px, Y.B4 + 0.55, pz); D.box('stone', 0.52, 0.12, 0.52, px, Y.B4 + 0.96, pz);
        D.box('gOrange', 0.3, 0.26, 0.3, px, Y.B4 + 1.16, pz); D.box('gAmber', 0.14, 0.2, 0.14, px, Y.B4 + 1.34, pz);
      }
      for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) D.box('gPurple', sx ? 0.14 : 3.6, 0.02, sz ? 0.14 : 3.6, 90 + sx * 5.2, Y.B4 + 0.015, 17 + sz * 5.2);
    }
    { const byMat = new Map();
      for (const it of D.items) { let a = byMat.get(it.mat); if (!a) byMat.set(it.mat, a = []); a.push(it.geo); }
      const deco = new THREE.Group(); deco.name = 'uglife_decor';
      for (const [mat, geos] of byMat) { let g; try { g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false); } catch (e) { continue; } if (!g) continue; const mesh = new THREE.Mesh(g, M[mat] || M.body); mesh.matrixAutoUpdate = false; deco.add(mesh); }
      root.add(deco);
    }
    // 吊挂双向导视牌（用地图既有招牌绘制）
    const addSign = (text, color, w, h, sub, x, y, z, ry = 0) => {
      try {
        if (!map._signPlane) return null;
        const a = map._signPlane(text, color, w, h, sub || ''); a.position.set(x, y, z); a.rotation.y = ry;
        const b = map._signPlane(text, color, w, h, sub || ''); b.position.set(x, y, z - Math.sin(ry) * 0.03); b.rotation.y = ry + Math.PI;   // 背面同字
        root.add(a); root.add(b);
      } catch (e) { /* 仅装饰，失败不影响交互 */ }
    };
    addSign('↑ 检票闸机 · 出口 1–4 号口 ｜ 1 号线站台 →', '#3ee6ff', 6.2, 0.72, 'CONCOURSE', 0, Y.B2 + 2.8, 6.2);
    addSign('← 2 号线 · 西 ｜ 2 号线 · 东 →', '#ffb648', 5.6, 0.68, 'LINE 2', 0, Y.B2 + 2.8, -6.2);
    addSign('黑箱研究所 · 样本库 →  ｜  ← 办公区', '#5dff8a', 4.6, 0.6, 'BLACKBOX LAB · B3', -12, Y.B3 + 2.9, -6.0);
    addSign('↓ 升降机 · 远古遗迹 B4  ｜  ↑ 东竖井 · B1 东地下街', '#ffb648', 4.8, 0.62, 'PUMP ROOM', 58, Y.B3 + 2.35, 14.0, Math.PI);

    /* ── ③ 交互逻辑 ── */
    const pay = (n) => {
      const p = player;
      if ((p.money || 0) < n) { notify(`💸 余额不足（需要 ￥${n}）`, 'warn'); play('deny', { vol: 0.5 }); return false; }
      p.payMoney(n); return true;
    };
    const heal = (n) => {
      const p = player, mh = p.maxHp || 100, hp = p.hp;
      if (p.hp >= mh) return 0;
      if (p.applyHeal) p.applyHeal(n, 0); else { p.hp = Math.min(mh, p.hp + n); if (hud && hud.setVital) hud.setVital(p.hp, p.armor || 0, p.helmet || false); }
      return Math.round(p.hp - hp);
    };
    const fxAt = (it, dy = 1.0) => { _v.set(it.x, it.y + dy, it.z); };
    const checkPuzzle = () => {
      if (S.altarReady) return;
      const br = S.items.filter(i => i.kind === 'brazier' && i.state === 1).length;
      const ru = S.items.filter(i => i.kind === 'rune' && i.state === 1).length;
      if (br >= 4 && ru >= 4) {
        S.altarReady = true;
        _v.set(RING.x, Y.B4 + 1.4, RING.z);
        if (effects && effects.wardBurst) try { effects.wardBurst(_v, 0xffd86b, 8); } catch (e) {}
        play('charm_ward', { vol: 0.9 });
        notify('⛩ 四座火盆与四块符文石碑同时亮起——远古祭坛苏醒了！地面符文环逐一点亮，去祭坛前汲取力量吧', 'kill');
      }
    };
    const P = {
      claw(it) {
        if (it.cool > 0) { notify(`🧸 抓娃娃机正在复位机械爪（${Math.ceil(it.cool)} 秒）`, ''); play('deny', { vol: 0.4 }); return; }
        if (!pay(2)) return;
        it.cool = 3; it.anim = 1; S.stats.used++;
        if (Math.random() < 0.42) { player.earnMoney(8); play('pickup', { vol: 0.7 }); notify('🧸 抓娃娃机：钢爪稳稳抓起一只玩偶！回收给店家换得 ￥8', 'kill'); }
        else { play('bounce', { vol: 0.45 }); notify('🧸 抓娃娃机：抓起来了——爪子一松，玩偶又滚回堆里（差一点点！）', ''); }
      },
      arcade(it) {
        if (it.cool > 0) { notify(`🕹 街机：等待下一局（${Math.ceil(it.cool)} 秒）`, ''); return; }
        if (!pay(1)) return;
        it.cool = 8; it.anim = 1; S.stats.used++;
        const score = Math.floor(120 + Math.random() * 880);
        if (score >= 650) { const bonus = Math.round(score / 45); player.earnMoney(bonus); play('win', { vol: 0.6 }); notify(`🕹 街机：《霓虹快打》一命通关得分 ${score}！围观群众叫好，机主请你喝汽水——奖金 ￥${bonus}`, 'kill'); }
        else { play('beep', { vol: 0.45 }); notify(`🕹 街机：得分 ${score}（BOSS 还剩一丝血……再来一局？）`, ''); }
      },
      gacha(it) {
        if (it.cool > 0) return;
        if (!pay(2)) return;
        it.cool = 2; it.anim = 1; S.stats.used++;
        const r = Math.random();
        if (r < 0.3) { const h = heal(20); play('pickup', { vol: 0.6 }); notify(`🥚 扭蛋机：开出「能量胶囊」——${h ? '+' + h + ' 生命' : '状态已满，收进口袋备用'}`, h ? 'kill' : ''); }
        else if (r < 0.5) { player.earnMoney(10); play('pickup', { vol: 0.6 }); notify('🥚 扭蛋机：开出「金币袋」——+￥10', 'kill'); }
        else if (r < 0.68) { player.adrenT = Math.max(player.adrenT || 0, 14); play('charge_full', { vol: 0.5 }); notify('🥚 扭蛋机：开出「肾上腺素笔」——移速 +25% · 14 秒', 'kill'); }
        else if (r < 0.86) { player.coffeeT = Math.max(player.coffeeT || 0, 18); play('pickup', { vol: 0.5 }); notify('🥚 扭蛋机：开出「速溶咖啡」——移速 +12% · 18 秒', 'kill'); }
        else { play('bounce', { vol: 0.4 }); notify('🥚 扭蛋机：噗——一颗空蛋壳滚了出来', ''); }
      },
      photobooth(it) {
        if (it.cool > 0) return;
        it.cool = 3; it.anim = 0.35; S.stats.used++;
        S.photos++;
        fxAt(it, 1.9);
        if (effects && effects.flashBurst) try { effects.flashBurst(_v); } catch (e) {}
        play('flash', { vol: 0.45 });
        notify(`📸 自助自拍亭：咔嚓——第 ${S.photos} 张「霓虹城地下街」限定拍立得已打印（背景：B1 商业街）`, 'kill');
      },
      massage(it) {
        if (it.cool > 0) { notify(`💆 按摩椅正在为你服务（还剩 ${Math.ceil(it.cool)} 秒）`, ''); return; }
        it.cool = 30; it.anim = 1; S.stats.used++;
        const h = heal(25); fxAt(it, 0.8);
        if (effects && effects.healPuff) try { effects.healPuff(_v); } catch (e) {}
        play('charge_tick', { vol: 0.5 });
        notify(`💆 按摩椅启动：肩颈腰背推拿 3 分钟——${h ? '+' + h + ' 生命' : '全身舒坦'}，浑身轻松`, 'kill');
      },
      drink(it) {
        if (it.cool > 0) return;
        it.cool = 8; S.stats.used++;
        const h = heal(6); play('pickup', { vol: 0.35 });
        notify(`🚰 咕咚咕咚——直饮水清凉甘甜${h ? '：+' + h + ' 生命' : ''}`, '');
      },
      charger(it) {
        if (it.cool > 0) { notify(`⚡ 手机已充满（${Math.ceil(it.cool)} 秒后可再充）`, ''); return; }
        it.cool = 45; S.stats.used++;
        player.adrenT = Math.max(player.adrenT || 0, 18);
        play('charge_full', { vol: 0.6 });
        notify('⚡ 充电桩：5 分钟快充完成——电量满格，精神百倍！肾上腺素 18 秒（移速 +25%）', 'kill');
      },
      fountain(it) {
        if (!pay(1)) return;
        S.wishes++; S.stats.used++; it.anim = 1;
        fxAt(it, 1.0);
        if (effects && effects.embers) try { effects.embers(_v, 10, 0x9fe9ff, 0.5); } catch (e) {}
        play('bounce', { vol: 0.45, rate: 1.3 });
        notify(`⛲ 许愿池：叮咚——你抛下一枚硬币（累计 ${S.wishes} 枚）。${WISHES[Math.floor(Math.random() * WISHES.length)]}`, '');
      },
      hotfood(it) {
        if (it.cool > 0) { notify(`🍢 热食机正在加热下一份（${Math.ceil(it.cool)} 秒）`, ''); return; }
        if (!pay(4)) return;
        it.cool = 6; it.anim = 1; S.stats.used++;
        const h = heal(35); player.coffeeT = Math.max(player.coffeeT || 0, 25);
        play('pickup', { vol: 0.6 });
        notify(`🍢 热食贩卖机：叮——一份热腾腾的关东煮/盒饭出炉${h ? '：+' + h + ' 生命' : ''}，身上暖和了（移速 +12% · 25 秒）`, 'kill');
      },
      punch(it) {
        if (it.cool > 0) return;
        it.cool = 4; it.anim = 1; S.stats.used++;
        const power = Math.floor(90 + Math.random() * 910);
        if (power >= 700) { player.earnMoney(10); play('hit', { vol: 0.8 }); notify(`🥊 拳力机：${power} kg！重拳破纪录，老板认输赔你 ￥10`, 'kill'); }
        else { play('hit', { vol: 0.55 }); notify(`🥊 拳力机：${power} kg（破纪录线 700 kg——调整姿势再来一拳）`, ''); }
      },
      aed(it) {
        if (it.cool > 0) { notify(`⚡ AED 电极片更换中（${Math.ceil(it.cool)} 秒）`, ''); return; }
        const mh = player.maxHp || 100;
        if (player.hp >= mh) { notify('⚡ AED 急救站：你状态好得很，把电极片留给需要的人', ''); play('click', { vol: 0.4 }); return; }
        it.cool = 60; it.anim = 1; S.stats.used++;
        const h = heal(60); fxAt(it, 0.5);
        if (effects && effects.healPuff) try { effects.healPuff(_v); } catch (e) {}
        play('charge_full', { vol: 0.7 });
        notify(`⚡ AED 急救站：贴上电极片——分析心律——除颤！+${h} 生命（电极片 60 秒后更换）`, 'kill');
      },
      phone(it) {
        if (it.cool > 0) return;
        it.cool = 4; S.stats.used++;
        play('beep', { vol: 0.5 }); play('click', { vol: 0.3 });
        notify('☎ 紧急求助电话接通地铁控制中心：' + PHONE_TIPS[Math.floor(Math.random() * PHONE_TIPS.length)], '');
      },
      terminal(it) {
        if (it.cool > 0) return;
        it.cool = 1; S.stats.used++; it.anim = 1;
        play('click', { vol: 0.5 }); play('beep', { vol: 0.3 });
        const idx = it.state % LOGS.length;
        it.state++;
        notify('💻 黑箱研究所终端 · 日志 ' + (idx + 1) + '/' + LOGS.length + '：' + LOGS[idx], 'kill');
        if (it.state >= LOGS.length && !it.bonus) { it.bonus = true; player.earnMoney(50); notify('💻 已读完全部 4 份日志——终端解锁「数据备份」任务奖励：+￥50', 'kill'); }
      },
      sample(it) {
        if (it.cool > 0) { notify(`🧪 样本柜配给冷却中（${Math.ceil(it.cool)} 秒）`, ''); return; }
        it.cool = 30; it.anim = 1; S.stats.used++;
        const h = heal(20);
        let cleared = 0; if (player.cureDebuffs) { try { cleared = player.cureDebuffs() || 0; } catch (e) {} }
        fxAt(it, 1.1);
        if (effects && effects.healPuff) try { effects.healPuff(_v); } catch (e) {}
        play('pickup', { vol: 0.6 });
        notify(`🧪 样本柜：取出一支实验血清注射——${h ? '+' + h + ' 生命 · ' : ''}${cleared ? '清除了 ' + cleared + ' 项负面状态' : '负面状态已清空'}（30 秒后才可再取）`, 'kill');
      },
      valve(it) {
        if (it.cool > 0) return;
        it.cool = 1; it.state = it.state ? 0 : 1; S.stats.used++;
        fxAt(it, 1.35);
        if (it.state && effects && effects.embers) try { effects.embers(_v, 12, 0xcfd8e0, 0.6); } catch (e) {}
        play('gas', { vol: 0.5 });
        notify(it.state ? '🔧 冷却阀已打开：嘶——高压蒸汽喷涌而出，反应堆温度迅速下降' : '🔧 冷却阀已关闭：蒸汽渐止', '');
      },
      rex(it) {
        if (it.cool > 0) return;
        it.cool = 1; S.stats.used++;
        if (it.scramT > 0) { it.scramT = 0; play('charge', { vol: 0.6 }); notify('☢ 反应堆重启：控制棒缓缓提升，堆芯恢复运转（指示灯转回青色）', 'kill'); }
        else { it.scramT = 20; play('siren', { vol: 0.55 }); notify('☢ 紧急停堆（SCRAM）已触发！控制棒插入堆芯——反应堆进入 20 秒冷却，指示灯转红', 'warn'); }
      },
      generator(it) {
        if (it.cool > 0) return;
        it.cool = 1; it.state = it.state ? 0 : 1; S.stats.used++;
        fxAt(it, 1.5);
        if (it.state) { play('charge', { vol: 0.6 }); if (effects && effects.embers) try { effects.embers(_v, 14, 0x8fa0a8, 0.6); } catch (e) {} notify('⚙ 备用发电机启动：轰隆隆——排气管喷出青烟，实验室应急照明上线', 'kill'); }
        else { play('door', { vol: 0.4, rate: 0.7 }); notify('⚙ 备用发电机已关闭，轰鸣声渐息', ''); }
      },
      decon(it) {
        if (it.cool > 0) { notify(`🚿 洗消通道喷淋中（${Math.ceil(it.cool)} 秒）`, ''); return; }
        it.cool = 25; it.anim = 1; S.stats.used++;
        const h = heal(10);
        let cleared = 0; if (player.cureDebuffs) { try { cleared = player.cureDebuffs() || 0; } catch (e) {} }
        fxAt(it, 1.4);
        if (effects && effects.embers) try { effects.embers(_v, 16, 0x9fefc0, 0.6); } catch (e) {}
        play('gas', { vol: 0.55 });
        notify(`🚿 洗消通道：喷淋 5 秒——全身消杀完成${h ? ' · +' + h + ' 生命' : ''}${cleared ? ' · 清除 ' + cleared + ' 项负面状态' : ' · 负面状态已清空'}`, 'kill');
      },
      sluice(it) {
        if (it.cool > 0) return;
        it.cool = 1.5; it.state = it.state ? 0 : 1; S.stats.used++;
        fxAt(it, 0.6);
        if (it.state && effects && effects.embers) try { effects.embers(_v, 12, 0x7dff9a, 0.5); } catch (e) {}
        play('door', { vol: 0.55, rate: 0.65 });
        notify(it.state ? '🌊 闸门阀轮咔咔旋转——污水闸缓缓升起，黑水哗哗冲过闸口' : '🌊 闸门阀轮反转——闸门落下，水流被截断', '');
      },
      drain(it) {
        if (it.cool > 0) return;
        it.cool = 2; S.stats.used++;
        if (!it.state) { it.state = 1; player.earnMoney(35); play('pickup', { vol: 0.65 }); notify('🕸 撬开排水格栅：油纸里裹着一个防水袋——￥35 和一张泛黄的旧地铁票', 'kill'); }
        else { play('deny', { vol: 0.35 }); notify('🕸 排水格栅里只剩下淤泥和一股腥味', ''); }
      },
      pumpctl(it) {
        if (it.cool > 0) return;
        it.cool = 1; it.state = it.state ? 0 : 1; S.stats.used++;
        play('charge_tick', { vol: 0.55 });
        notify(it.state ? '⚙ 泵房控制台：2 号排水泵启动——轰鸣声响起，水位开始下降，红色警报灯熄灭' : '⚙ 泵房控制台：排水泵待机，只听见滴水声', '');
      },
      brazier(it) {
        if (it.cool > 0) return;
        it.cool = 0.4; it.state = it.state ? 0 : 1; S.stats.used++;
        if (it.state) { play('fire', { vol: 0.55 }); fxAt(it, 1.2); if (effects && effects.embers) try { effects.embers(_v, 16, 0xffa040, 0.7); } catch (e) {} notify('🔥 火盆点燃：火焰腾起，暖光驱散了遗迹的阴冷', 'kill'); }
        else { play('cough', { vol: 0.3 }); notify('🔥 火盆熄灭，只剩一缕青烟', ''); }
        checkPuzzle();
      },
      rune(it) {
        if (it.cool > 0) return;
        it.cool = 0.5; it.state = it.state ? 0 : 1; S.stats.used++;
        play(it.state ? 'unlock' : 'click', { vol: 0.5 });
        notify(it.state ? '🔮 符文石碑亮起：紫色符纹流转，与祭坛隐隐共鸣' : '🔮 符文石碑暗了下去', '');
        checkPuzzle();
      },
      altar(it) {
        if (!S.altarReady) { play('deny', { vol: 0.5 }); notify(ALTAR_FAIL, 'warn'); return; }
        if (it.cool > 0) { notify(`⛩ 祭坛正在积蓄能量（${Math.ceil(it.cool)} 秒）`, ''); return; }
        it.cool = 90; S.stats.used++;
        const h = heal(40);
        player.adrenT = Math.max(player.adrenT || 0, 30);
        if (player.addRegen) { try { player.addRegen(12); } catch (e) {} }
        fxAt(it, 1.2);
        if (effects && effects.wardBurst) try { effects.wardBurst(_v, 0xffd86b, 6); } catch (e) {}
        play('charm_ward', { vol: 0.85 });
        notify(`⛩ 祭坛回应了你：远古之力涌入体内——${h ? '+' + h + ' 生命 · ' : ''}肾上腺素 30 秒 · 持续再生 12 秒`, 'kill');
      },
      crystal(it) {
        if (it.state) { notify(`💎 晶簇正在重新结晶（${Math.ceil(it.regen)} 秒）`, ''); return; }
        it.state = 1; it.regen = 120; S.stats.used++;
        player.earnMoney(20);
        const h = heal(10);
        fxAt(it, 0.9);
        if (effects && effects.embers) try { effects.embers(_v, 18, 0xb86bff, 0.7); } catch (e) {}
        play('glass', { vol: 0.5 });
        notify(`💎 采集发光晶簇：敲下几块晶石——+￥20${h ? ' · +' + h + ' 生命' : ''}（2 分钟后重新结晶）`, 'kill');
      },
      tablet(it) {
        if (it.cool > 0) return;
        it.cool = 0.6; S.stats.used++;
        const i = it.state % TABLETS.length; it.state++;
        play('click', { vol: 0.45 });
        notify('📜 石碑铭文（' + (i + 1) + '/' + TABLETS.length + '）：' + TABLETS[i], 'kill');
      },
      chest(it) {
        if (it.cool > 0) { notify(`📦 宝箱已空（重新封存 ${Math.ceil(it.cool)} 秒）`, ''); return; }
        it.cool = 180; it.state = 1; S.stats.used++;
        player.earnMoney(60);
        const h = heal(25);
        fxAt(it, 0.7);
        if (effects && effects.embers) try { effects.embers(_v, 24, 0xffd86b, 0.85); } catch (e) {}
        play('pickup', { vol: 0.75 });
        notify(`📦 打开遗迹宝箱：￥60 + 一瓶远古药剂${h ? '（+' + h + ' 生命）' : ''}（3 分钟后重新封存）`, 'kill');
      },
      pot(it) {
        if (it.state) { notify('🏺 只剩一地碎片', ''); return; }
        it.state = 1; it.regen = 75; S.stats.used++;
        for (const m of it.meshes) m.visible = false;
        const gain = Math.floor(Math.random() * 16);
        if (gain > 0) player.earnMoney(gain);
        fxAt(it, 0.4);
        if (effects && effects.embers) try { effects.embers(_v, 10, 0xc9b18a, 0.5); } catch (e) {}
        play('break_wood', { vol: 0.5 });
        notify(`🏺 哗啦——陶罐被你打碎${gain ? '，掉出 ' + gain + ' 枚旧金币' : '，里面空空如也'}`, gain ? 'kill' : '');
      },
    };

    S.promptText = () => {
      const it = S.near; if (!it) return '';
      switch (it.kind) {
        case 'claw': return it.cool > 0 ? `抓娃娃机（机械爪复位 ${Math.ceil(it.cool)}s）` : '按 F 抓娃娃机投币（￥2 · 有几率抓中换￥8）';
        case 'arcade': return it.cool > 0 ? `街机（下一局 ${Math.ceil(it.cool)}s）` : '按 F 街机投币开打（￥1 · 高分有奖金）';
        case 'gacha': return '按 F 扭蛋机（￥2 · 随机胶囊：补给 / 金币 / 增益）';
        case 'photobooth': return it.cool > 0 ? '自拍亭冲印中…' : '按 F 在自拍亭拍一张限定拍立得 📸';
        case 'massage': return it.cool > 0 ? `按摩椅服务中（${Math.ceil(it.cool)}s）` : '按 F 躺上按摩椅（+25 生命 · 冷却 30s）';
        case 'drink': return it.cool > 0 ? '直饮水台（稍等片刻）' : '按 F 喝一口直饮水（+6 生命）';
        case 'charger': return it.cool > 0 ? `充电桩（已充满 · ${Math.ceil(it.cool)}s）` : '按 F 免费快充（肾上腺素 18s · 移速 +25%）';
        case 'fountain': return '按 F 向许愿池投一枚硬币（￥1）并许愿 ⛲';
        case 'hotfood': return it.cool > 0 ? `热食贩卖机（加热中 ${Math.ceil(it.cool)}s）` : '按 F 热食贩卖机（￥4 · +35 生命 · 暖和 25s）';
        case 'punch': return it.cool > 0 ? '拳力机复位中…' : '按 F 砸拳力测试机（破 700 kg 赢￥10）🥊';
        case 'aed': return it.cool > 0 ? `AED 电极片更换中（${Math.ceil(it.cool)}s）` : '按 F 使用 AED 急救站（+60 生命 · 冷却 60s）';
        case 'phone': return '按 F 拿起紧急求助电话 ☎（地铁求助 / 地下城导览）';
        case 'terminal': return '按 F 查看研究所终端日志 💻';
        case 'sample': return it.cool > 0 ? `样本柜配给冷却（${Math.ceil(it.cool)}s）` : '按 F 从样本柜取一支实验血清（+20 生命 · 清负面状态）';
        case 'valve': return it.state ? '按 F 关闭冷却阀' : '按 F 拧开冷却阀（蒸汽喷出 · 反应堆降温）';
        case 'rex': return it.scramT > 0 ? `反应堆停堆冷却中（${Math.ceil(it.scramT)}s）· 按 F 重启` : '按 F 拍下 SCRAM 紧急停堆按钮 ☢';
        case 'generator': return it.state ? '按 F 关闭备用发电机' : '按 F 启动备用发电机 ⚙';
        case 'decon': return it.cool > 0 ? `洗消通道喷淋中（${Math.ceil(it.cool)}s）` : '按 F 走进洗消通道（清负面状态 · +10 生命）🚿';
        case 'sluice': return it.state ? '按 F 关上下水道闸门' : '按 F 拧开下水道闸门阀轮 🌊';
        case 'drain': return it.state ? '按 F 看看排水格栅' : '按 F 撬开排水格栅 🕸';
        case 'pumpctl': return it.state ? '按 F 停掉 2 号排水泵' : '按 F 启动 2 号排水泵 ⚙';
        case 'brazier': return it.state ? '按 F 熄灭这盆火' : '按 F 点燃火盆 🔥（集齐 4 盆 + 4 符文唤醒祭坛）';
        case 'rune': return it.state ? '按 F 让符文石碑熄灭' : '按 F 激活符文石碑 🔮';
        case 'altar': return S.altarReady ? (it.cool > 0 ? `祭坛积蓄能量中（${Math.ceil(it.cool)}s）` : '按 F 拜祭远古祭坛（+40 生命 · 肾上腺素 / 再生）⛩') : '按 F 触摸祭坛（需要点亮 4 火盆 + 4 符文）';
        case 'crystal': return it.state ? `晶簇重新结晶中（${Math.ceil(it.regen)}s）` : '按 F 采集发光晶簇（+￥20 · +10 生命）💎';
        case 'tablet': return '按 F 阅读石碑铭文 📜';
        case 'chest': return it.cool > 0 ? `宝箱已空（重新封存 ${Math.ceil(it.cool)}s）` : '按 F 打开遗迹宝箱 📦';
        case 'pot': return it.state ? '陶罐碎片' : '按 F 打碎陶罐 🏺';
        default: return '';
      }
    };

    S.tryUse = () => {
      const it = S.near; if (!it) return false;
      const p = player; if (!p || !p.alive || p.sit || p.inVehicle) return false;
      const fn = P[it.kind]; if (!fn) return false;
      try { fn(it); } catch (e) { console.warn('[uglife] use error', it.kind, e); }
      return true;
    };

    /* ── ④ 每帧更新：冷却 / 就近 / 动态发光件 / 粒子 ── */
    const tickDyn = (it, d, t) => {
      const tm = t + d.ph;
      switch (d.tag) {
        case 'flame': case 'flame2':
          d.mesh.visible = !!it.state;
          if (it.state) { d.mat.color.copy(d.base).multiplyScalar(0.78 + 0.22 * Math.sin(tm * (d.tag === 'flame2' ? 11 : 7.5))); d.mesh.scale.y = 0.9 + 0.1 * Math.sin(tm * 9); }
          break;
        case 'rune': d.mat.color.copy(d.base).multiplyScalar(it.state ? 0.85 + 0.15 * Math.sin(tm * 3) : 0.2); break;
        case 'crystal': case 'crystal2': d.mat.color.copy(d.base).multiplyScalar(it.state ? 0.16 : 0.82 + 0.18 * Math.sin(tm * 2.2)); break;
        case 'rex': d.mat.color.setHex(it.scramT > 0 ? 0xff3b3b : d.color).multiplyScalar(0.72 + 0.28 * Math.sin(tm * (it.scramT > 0 ? 9 : 3.4))); break;
        case 'gen': d.mat.color.copy(d.base).multiplyScalar(it.state ? 0.78 + 0.22 * Math.sin(tm * 9) : 0.22); break;
        case 'flash': d.mesh.visible = it.anim > 0; d.mat.color.setHex(0xffffff).multiplyScalar(it.anim > 0 ? 1 : 0.12); break;
        case 'shards': d.mesh.visible = !!it.state; break;
        case 'chestglow': d.mat.color.copy(d.base).multiplyScalar(it.cool > 0 ? 0.22 : 0.8 + 0.2 * Math.sin(tm * 2)); break;
        case 'altarglow': d.mat.color.copy(d.base).multiplyScalar(S.altarReady ? 0.85 + 0.15 * Math.sin(tm * 2.6) : 0.16); break;
        case 'water': d.mat.color.copy(d.base).multiplyScalar(0.76 + 0.24 * Math.sin(tm * 2.4)); break;
        case 'warm': d.mat.color.copy(d.base).multiplyScalar(0.84 + 0.16 * Math.sin(tm * 1.6)); break;
        case 'term': d.mat.color.copy(d.base).multiplyScalar(Math.sin(tm * 1.7) > -0.93 ? 0.86 + 0.14 * Math.sin(tm * 31) : 0.35); break;
        default: d.mat.color.copy(d.base).multiplyScalar(0.8 + 0.2 * Math.sin(tm * 2.6));
      }
    };

    S.update = (dt, t) => {
      S.time = t || 0;
      const p = player, px = p.pos.x, py = p.pos.y, pz = p.pos.z;
      const can = p.alive && !p.sit && !p.inVehicle && !p.ride && !p.elevator;
      let near = null, bd = 1e9;
      for (const it of S.items) {
        if (it.cool > 0) it.cool = Math.max(0, it.cool - dt);
        if (it.anim > 0) it.anim = Math.max(0, it.anim - dt);
        if (it.regen > 0) { it.regen -= dt; if (it.regen <= 0) { it.regen = 0; if (it.kind === 'pot' && it.state) { it.state = 0; for (const m of it.meshes) m.visible = true; } else if (it.kind === 'crystal') it.state = 0; } }
        if (it.scramT > 0) { it.scramT -= dt; if (it.scramT <= 0) { it.scramT = 0; notify('☢ 反应堆冷却完成：堆芯恢复稳定运转', 'kill'); play('beep', { vol: 0.4 }); } }
        const d2 = (px - it.ix) ** 2 + (pz - it.iz) ** 2;
        // 动态发光件（只更新玩家附近的，远处保持静态，省 CPU）
        if (d2 < 900) for (const d of it.dyn) tickDyn(it, d, S.time);
        if (can && Math.abs(py - it.y) < 1.9 && d2 < it.r * it.r && d2 < bd) { bd = d2; near = it; }
      }
      for (const d of ringBuilt.dyn) d.mat.color.copy(d.base).multiplyScalar(S.altarReady ? 0.85 + 0.15 * Math.sin(S.time * 2.2 + d.ph) : 0.14);
      if (b4Lights.length && py < -17.5) { const k = S.altarReady ? 1.7 : 1.0; for (const o of b4Lights) o.l.intensity = o.base * k * (0.94 + 0.06 * Math.sin(S.time * 3.1 + o.base)); }
      S.near = near;
      // 粒子氛围（每 0.14s 一次，只对 20m 内且同楼层的物件）
      if (p.alive && effects && effects.embers && (S.time - (S._pt || -1)) > 0.14) {
        S._pt = S.time;
        for (const it of S.items) {
          const d2 = (px - it.x) ** 2 + (pz - it.z) ** 2; if (d2 > 400 || Math.abs(py - it.y) > 9) continue;
          if (it.kind === 'brazier' && it.state) { _v.set(it.x, it.y + 1.15, it.z); effects.embers(_v, 1, 0xffa040, 0.4); }
          else if (it.kind === 'fountain' && Math.random() < 0.5) { _v.set(it.x, it.y + 0.95, it.z); effects.embers(_v, 1, 0x9fe9ff, 0.32); }
          else if (it.kind === 'hotfood' && Math.random() < 0.3) { _v.set(it.x, it.y + 1.75, it.z); effects.embers(_v, 1, 0xffe0a0, 0.16); }
          else if (it.kind === 'valve' && it.state && Math.random() < 0.6) { _v.set(it.x, it.y + 1.35, it.z); effects.embers(_v, 1, 0xcfd8e0, 0.45); }
          else if (it.kind === 'generator' && it.state && Math.random() < 0.6) { _v.set(it.x, it.y + 1.45, it.z); effects.embers(_v, 1, 0x8fa0a8, 0.4); }
          else if (it.kind === 'decon' && it.anim > 0) { _v.set(it.x, it.y + 1.6, it.z); effects.embers(_v, 2, 0x9fefc0, 0.4); }
          else if (it.kind === 'crystal' && !it.state && Math.random() < 0.2) { _v.set(it.x, it.y + 0.8, it.z); effects.embers(_v, 1, 0xb86bff, 0.28); }
        }
      }
    };

    S.info = () => ({
      total: S.items.length, placed: S.stats.placed, nudged: S.stats.nudged, skipped: S.stats.skipped,
      byKind: S.stats.byKind, used: S.stats.used, photos: S.photos, wishes: S.wishes, altarReady: S.altarReady,
      items: S.items.map(i => ({ kind: i.kind, x: +i.x.toFixed(2), z: +i.z.toFixed(2), y: i.y, state: i.state, cool: +i.cool.toFixed(1) })),
    });
    return S;
  }
}
