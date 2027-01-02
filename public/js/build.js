/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.0 / v3.0 · build.js —— 搭建掩体 & 阵地工事系统（BuildSystem）
 *  · 空地 = 地图东侧「废弃工地」(map.lot)，只能在空地内搭掩体（4 种材料掩体：沙袋 / 木板 / 混凝土路障 / 钢板）
 *  · v3.0 阵地战 = 己方 27m 光圈内可修筑 16 项蓝图：4 材料掩体 + 10 种金币工事 + 野战商店 + 前线复活点
 *    （铁丝网拒马 / HESCO 防爆墙 / 钢铁路障 / 龙牙反坦克锥 / 混凝土碉堡 / 前沿哨卡 / 瞭望哨塔 / 战场雷达站 / 弹药补给箱 / 野战急救站）
 *  · 操作：V 开关建造模式 · 1-9 直选 · [ ] 翻选（阵地战 16 项）· R 旋转 45° · G 修筑（有施工耗时+升起动画）· V/Esc 退出
 *  · 预览幽灵：绿色=可放，红色=不可放（越界 / 重叠 / 材料不足 / 缺钱 / 达上限 / 离其他工事太近）
 *  · 搭好后注册进 destruct.addCover / addStructure（可被子弹/爆炸破坏），并联机广播 {t:'build'} / {t:'tb'}
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { TRENCH } from './modes.js';

/* ───────────── 蓝图（HP 与 destruct.js DMAT 抗性配套） ───────────── */
export const BLUEPRINTS = {
  sandbag:  { id: 'sandbag',  name: '沙袋掩体',   mat: 'sand',     mapMat: 'sand',     hp: 300, w: 2.4, d: 0.78, h: 1.15, cost: [['sandbag', 2]],        buildT: 0.9, desc: '快 · 耐爆' },
  wood:     { id: 'wood',     name: '木板掩体',   mat: 'wood',     mapMat: 'wood',     hp: 200, w: 2.4, d: 0.26, h: 1.9,  cost: [['wood_plank', 2]],     buildT: 0.8, desc: '轻便 · 视野遮挡' },
  concrete: { id: 'concrete', name: '混凝土路障', mat: 'concrete', mapMat: 'concrete', hp: 520, w: 2.0, d: 0.62, h: 1.0,  cost: [['concrete_block', 2]], buildT: 1.1, desc: '矮 · 非常结实' },
  steel:    { id: 'steel',    name: '钢板掩体',   mat: 'metal',    mapMat: 'metal',    hp: 750, w: 2.2, d: 0.2,  h: 1.8,  cost: [['steel_plate', 2]],    buildT: 1.25, desc: '最硬 · 防穿透' },
};
export const BUILD_ORDER = ['sandbag', 'wood', 'concrete', 'steel'];
// v3.0：阵地战 16 项蓝图 —— 4 种材料掩体 + 10 种金币工事 + 野战商店 / 前线复活点（4 个一行，正好 4×4 网格）
export const BUILD_ORDER_TRENCH = [
  'sandbag', 'wood', 'concrete', 'steel',
  'wire', 'hesco', 'barrier', 'dragon',
  'bunker', 'sentry', 'tower', 'radar',
  'ammo', 'med', 'shop', 'spawn',
];
// v3.0：阵地战专属工事 / 建筑（花金币而非材料；服务端权威 HP；可被摧毁；数值与 modes.js TRENCH / server.js TRENCH 同步）
// cw/cd/ch = 碰撞盒尺寸（不填则用 w/d/h）；mat = DMAT 抗性材质；desc 显示在面板里
export const TRENCH_BUILDS = {
  wire:    { id: 'wire',    name: '铁丝网拒马',     kind: 'tb', mat: 'wire',     mapMat: 'metal',    hp: 260,  w: 2.8, d: 1.1, h: 1.15, costMoney: 100, buildT: 1.0, desc: '便宜快建' },
  hesco:   { id: 'hesco',   name: 'HESCO 防爆墙',   kind: 'tb', mat: 'sand',     mapMat: 'sand',     hp: 640,  w: 2.6, d: 1.1, h: 1.95, costMoney: 140, buildT: 1.4, desc: '填土网箱 · 高掩体' },
  barrier: { id: 'barrier', name: '钢铁路障',       kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 820,  w: 2.6, d: 1.3, h: 1.35, costMoney: 160, buildT: 1.5, desc: '钢梁路闸 · 挡车' },
  dragon:  { id: 'dragon',  name: '龙牙反坦克锥',   kind: 'tb', mat: 'concrete', mapMat: 'concrete', hp: 1150, w: 2.8, d: 2.0, h: 1.15, costMoney: 180, buildT: 1.7, desc: '混凝土锥 · 极硬耐爆' },
  bunker:  { id: 'bunker',  name: '混凝土碉堡',     kind: 'tb', mat: 'concrete', mapMat: 'concrete', hp: 1700, w: 4.6, d: 3.8, h: 2.2,  costMoney: 380, buildT: 2.4, desc: '带射孔 · 最硬的掩体' },
  sentry:  { id: 'sentry',  name: '前沿哨卡',       kind: 'tb', mat: 'wood',     mapMat: 'wood',     hp: 900,  w: 3.8, d: 3.0, h: 3.0,  costMoney: 260, buildT: 1.9, desc: '岗亭 + 道闸 + 沙袋' },
  tower:   { id: 'tower',   name: '瞭望哨塔',       kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 950,  w: 2.8, d: 2.8, h: 7.6,  costMoney: 320, buildT: 2.2, desc: '旋转探照灯 · 照亮阵地' },
  radar:   { id: 'radar',   name: '战场雷达站',     kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 780,  w: 2.8, d: 2.8, h: 4.8,  costMoney: 420, buildT: 2.0, desc: '60m 内敌方显形' },
  ammo:    { id: 'ammo',    name: '弹药补给箱',     kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 550,  w: 1.9, d: 1.4, h: 1.1,  costMoney: 280, buildT: 1.4, desc: '3.5m 内补满备弹' },
  med:     { id: 'med',     name: '野战急救站',     kind: 'tb', mat: 'wood',     mapMat: 'wood',     hp: 650,  w: 3.4, d: 2.6, h: 2.5,  costMoney: 340, buildT: 1.6, desc: '4.5m 内持续回血' },
  shop:    { id: 'shop',    name: '野战商店',       kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 1400, w: 5.6, d: 3.7, h: 2.95, cw: 5.6, cd: 3.7, ch: 2.95, costMoney: 400, buildT: 1.8, desc: '9m 内按 B 补给' },
  spawn:   { id: 'spawn',   name: '前线复活点',     kind: 'tb', mat: 'metal',    mapMat: 'metal',    hp: 900,  w: 2.6, d: 2.6, h: 4.2,  cw: 1.0, cd: 1.0, ch: 3.0,  costMoney: 500, buildT: 1.8, desc: '阵亡后在此重生' },
};

const MAT_NAMES = { wood_plank: '木板', sandbag: '沙袋', concrete_block: '混凝土块', steel_plate: '钢板' };

/* ═══════════ v4.64：阵型预设（经典空地模式）—— 相对锚点/朝向生成多件同型掩体 ═══════════ */
export const PRESETS = [
  { id: 'single', name: '单件', n: 1 },
  { id: 'wall3',  name: '一字墙 ×3', n: 3, offs: (bp) => { const g = bp.w + 0.04; return [{ lx: -g, lz: 0, dy: 0 }, { lx: 0, lz: 0, dy: 0 }, { lx: g, lz: 0, dy: 0 }]; } },
  { id: 'corner', name: 'L 转角 ×3', n: 3, offs: (bp) => [{ lx: 0, lz: 0, dy: 0 }, { lx: bp.w + 0.04, lz: 0, dy: 0 }, { lx: 0, lz: bp.d / 2 + bp.w / 2 + 0.06, dy: Math.PI / 2 }] },
  { id: 'arc5',   name: '弧形阵 ×5', n: 5, offs: (bp) => {
      const R = 4.2, step = (bp.w + 0.06) / R, out = [];
      for (let i = 0; i < 5; i++) { const a = (i - 2) * step; out.push({ lx: Math.sin(a) * R, lz: Math.cos(a) * R - R, dy: -a }); }
      return out;
    } },
];

/* ───────────── 掩体程序化模型（同时给幽灵预览、施工动画、真实掩体用） ───────────── */
const _mc = (c, r = 0.8, m = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export function makeCoverMesh(bpId) {
  const bp = BLUEPRINTS[bpId]; if (!bp) return new THREE.Group();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

  if (bpId === 'sandbag') {
    // 4 列 × 5 层 交错堆叠的沙袋（压扁的圆角袋）
    const bagGeo = new THREE.SphereGeometry(1, 14, 10);
    const bagA = _mc(0xbfae7c, 0.98, 0.0), bagB = _mc(0xa89668, 0.98, 0.0), seam = _mc(0x6e6248, 0.95, 0.0);
    for (let l = 0; l < 5; l++) {
      const y = 0.115 + l * 0.228;
      const off = (l % 2) ? 0.3 : 0;
      for (let i = 0; i < 4; i++) {
        const x = -0.9 + i * 0.6 + off - (off ? 0 : 0.0);
        if (off && i === 3) continue;      // 交错层少一袋（贴边）
        const s = add(bagGeo, (l + i) % 2 ? bagA : bagB, x - (off ? 0 : 0), y, 0);
        s.scale.set(0.315, 0.13, 0.36);
        const t = add(new THREE.BoxGeometry(0.5, 0.03, 0.06), seam, x - (off ? 0 : 0), y + 0.05, 0.22); t.castShadow = false;
      }
    }
    // 两端木桩
    const post = _mc(0x7a5c38, 0.9, 0.0);
    for (const sx of [-1.12, 1.12]) add(new THREE.BoxGeometry(0.09, 1.1, 0.09), post, sx, 0.55, -0.2);
  } else if (bpId === 'wood') {
    const woodM = _mc(0xb08a55, 0.85, 0.0), woodD = _mc(0x7c5d36, 0.88, 0.0), nailM = _mc(0x54585e, 0.5, 0.7);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.44, 1.88, 0.075), woodM, -0.96 + i * 0.48, 0.95, (i % 2 ? 0.02 : -0.02), 0, 0, (i % 2 ? 0.012 : -0.01));
    for (const y of [0.42, 1.48]) add(new THREE.BoxGeometry(2.4, 0.14, 0.07), woodD, 0, y, 0.07);
    for (const sx of [-1.1, 1.1]) { add(new THREE.BoxGeometry(0.12, 1.92, 0.12), woodD, sx, 0.96, -0.08); for (const y of [0.42, 1.48]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), nailM, sx, y, 0.115, Math.PI / 2, 0, 0); }
  } else if (bpId === 'concrete') {
    const cM = _mc(0xa9a59a, 0.95, 0.02), cD = _mc(0x87837a, 0.95, 0.02), stripe = _mc(0xe8b422, 0.6, 0.1), refl = _mc(0xff5a3c, 0.4, 0.0);
    add(new THREE.BoxGeometry(2.0, 0.5, 0.62), cD, 0, 0.25, 0);                              // 底座
    add(new THREE.BoxGeometry(2.0, 0.46, 0.34), cM, 0, 0.73, 0);                              // 上段
    add(new THREE.BoxGeometry(2.02, 0.12, 0.635), stripe, 0, 0.62, 0);                        // 黄黑警示带
    for (const sx of [-0.66, 0, 0.66]) add(new THREE.BoxGeometry(0.3, 0.1, 0.03), refl, sx, 0.9, 0.18);
    add(new THREE.BoxGeometry(2.06, 0.08, 0.68), cD, 0, 0.04, 0);
  } else if (bpId === 'steel') {
    const stM = _mc(0x8d97a1, 0.42, 0.8), stD = _mc(0x5c656e, 0.5, 0.75), weld = _mc(0x3b4148, 0.6, 0.6), rivet = _mc(0xb9c2cb, 0.3, 0.9);
    add(new THREE.BoxGeometry(2.2, 1.72, 0.09), stM, 0, 0.92, 0.04);                          // 主钢板
    add(new THREE.BoxGeometry(2.24, 0.12, 0.12), stD, 0, 1.78, 0.04);                          // 上框
    add(new THREE.BoxGeometry(2.24, 0.12, 0.12), stD, 0, 0.08, 0.04);                          // 下框
    for (const sx of [-1.08, 1.08]) add(new THREE.BoxGeometry(0.12, 1.8, 0.14), stD, sx, 0.9, 0.04);
    for (const y of [0.45, 1.35]) add(new THREE.BoxGeometry(2.0, 0.09, 0.05), stD, 0, y, 0.1); // 加强筋
    for (const sx of [-1.0, -0.5, 0, 0.5, 1.0]) for (const y of [0.16, 0.9, 1.66]) add(new THREE.SphereGeometry(0.035, 8, 6), rivet, sx, y, 0.1);
    for (const sx of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.1, 0.1, 0.5), weld, sx, 0.05, -0.18);   // 支撑脚
    add(new THREE.BoxGeometry(0.16, 0.16, 0.05), weld, 0, 1.05, 0.1);                            // 提手
  }
  return g;
}

/* ═══════════════ v2.6：阵地战建筑模型（指挥所 / 野战商店 / 前线复活点）· 供 ghost 预览、真实建筑、拆除共用 ═══════════════ */
const TEAM_HEX = { T: 0xff8a4c, CT: 0x3ee6ff };
const _scTexCache = new Map();
function _signTex(text, color) {
  const key = text + '|' + color;
  if (_scTexCache.has(key)) return _scTexCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#0b1218'; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = color; x.lineWidth = 8; x.strokeRect(7, 7, 498, 114);
  x.fillStyle = color; x.font = 'bold 58px "Microsoft YaHei", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  _scTexCache.set(key, t); return t;
}
function _signMesh(text, color, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: _signTex(text, color), transparent: true, side: THREE.DoubleSide }));
  return m;
}

export function makeStructureMesh(kind, team = 'T') {
  const tc = TEAM_HEX[team] || TEAM_HEX.T;
  const tcss = team === 'T' ? '#ff8a4c' : '#3ee6ff';
  const g = new THREE.Group();
  const S = (c, r = 0.82, m = 0.08, e = null) => new THREE.MeshStandardMaterial(e ? { color: c, roughness: r, metalness: m, ...e } : { color: c, roughness: r, metalness: m });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };

  /* ══════ v3.0：10 种阵地工事模型（铁丝网 / HESCO / 钢铁路障 / 龙牙 / 碉堡 / 哨卡 / 哨塔 / 雷达站 / 弹药箱 / 急救站）══════ */
  if (kind === 'wire') {
    // 铁丝网拒马：两端 X 形木支架 + 3 圈螺旋刀刺铁丝（双环模拟盘绕）+ 横向拉紧铁丝 + 倒刺 + 警示牌
    const steel = S(0x8b949c, 0.4, 0.85), wireM = S(0xdfe6ec, 0.28, 0.95), wood = S(0x8a6a44, 0.9, 0.0), woodD = S(0x6b5031, 0.92, 0.0);
    const redW = S(0xc23a2c, 0.55, 0.15), teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.4 });
    for (const sx of [-1.18, 1.18]) {
      add(new THREE.BoxGeometry(0.1, 1.44, 0.1), wood, sx, 0.62, 0, 0.6, 0, 0);
      add(new THREE.BoxGeometry(0.1, 1.44, 0.1), woodD, sx, 0.62, 0, -0.6, 0, 0);
      add(new THREE.BoxGeometry(0.14, 0.09, 0.82), woodD, sx, 0.92, 0);
      add(new THREE.BoxGeometry(0.2, 0.08, 1.02), wood, sx, 0.04, 0);
    }
    const ringGeo = new THREE.TorusGeometry(0.4, 0.02, 6, 16);
    for (let i = 0; i < 3; i++) {
      const cx = -0.78 + i * 0.78;
      for (let k = 0; k < 2; k++) add(ringGeo, wireM, cx + (k ? 0.09 : -0.09), 0.52, 0, 0, Math.PI / 2, k ? 0.55 : 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + i * 0.4; add(new THREE.ConeGeometry(0.026, 0.15, 4), steel, cx, 0.52 + Math.sin(a) * 0.43, Math.cos(a) * 0.43, a, 0, 0); }
    }
    for (const yy of [0.26, 0.8]) {
      add(new THREE.CylinderGeometry(0.014, 0.014, 2.5, 5), wireM, 0, yy, 0.36, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.014, 0.014, 2.5, 5), wireM, 0, yy, -0.36, 0, 0, Math.PI / 2);
    }
    add(new THREE.BoxGeometry(0.9, 0.05, 0.04), redW, 0, 0.88, 0.44);
    const sg = _signMesh('铁丝网', tcss, 0.86, 0.24); sg.position.set(0, 0.74, 0.45); g.add(sg);
    add(new THREE.BoxGeometry(0.1, 0.14, 0.1), teamM, 1.3, 1.0, 0.28);
  } else if (kind === 'hesco') {
    // HESCO 防爆墙：3 个并排的钢丝网箱（内衬帆布 + 填土）+ 角柱 + 七道水平箍 + 交叉拉索 + 顶部土工布盖
    const steel = S(0x9aa3ab, 0.42, 0.85), steelD = S(0x5f676e, 0.5, 0.8), fabric = S(0xb8a37a, 0.96, 0.0), fabricD = S(0x9c8760, 0.97, 0.0);
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.35 });
    for (let i = 0; i < 3; i++) {
      const cx = -0.86 + i * 0.86;
      add(new THREE.BoxGeometry(0.8, 1.8, 0.98), fabric, cx, 0.93, 0);
      add(new THREE.BoxGeometry(0.82, 0.1, 1.0), fabricD, cx, 1.8, 0);
      for (const sx of [-0.42, 0.42]) for (const sz of [-0.52, 0.52]) add(new THREE.BoxGeometry(0.045, 1.9, 0.045), steel, cx + sx, 0.95, sz);
      for (let k = 0; k < 7; k++) {
        const y = 0.14 + k * 0.28;
        add(new THREE.BoxGeometry(0.86, 0.035, 0.035), steel, cx, y, 0.54);
        add(new THREE.BoxGeometry(0.86, 0.035, 0.035), steel, cx, y, -0.54);
      }
      add(new THREE.BoxGeometry(0.02, 2.1, 0.02), steelD, cx, 0.95, 0.56, 0, 0, 0.62);
      add(new THREE.BoxGeometry(0.02, 2.1, 0.02), steelD, cx, 0.95, -0.56, 0, 0, -0.62);
      add(new THREE.BoxGeometry(0.76, 0.06, 0.9), fabricD, cx, 1.9, 0);
    }
    for (const sx of [-1.3, 1.3]) add(new THREE.CylinderGeometry(0.035, 0.035, 1.95, 6), steelD, sx, 0.98, 0);
    add(new THREE.BoxGeometry(0.34, 0.2, 0.04), teamM, 0, 1.72, 0.5);
    const sg2 = _signMesh('HESCO', tcss, 0.8, 0.2); sg2.position.set(0, 1.42, 0.56); g.add(sg2);
  } else if (kind === 'barrier') {
    // 钢铁路障：两端混凝土墩 + 工字钢横梁（黄黑警示条）+ 斜撑 + 反光片 + 闪烁警示灯
    const conc = S(0x9a968c, 0.95, 0.02), concD = S(0x7d7a72, 0.95, 0.02);
    const steel = S(0x7e8892, 0.45, 0.8), steelD = S(0x4c545c, 0.5, 0.75), ylw = S(0xf2c01e, 0.55, 0.2), blk = S(0x1c1e21, 0.6, 0.3);
    const refl = S(0xff5a3c, 0.4, 0.0, { emissive: 0xff3a1c, emissiveIntensity: 0.9 });
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.5 });
    for (const sx of [-0.95, 0.95]) {
      add(new THREE.BoxGeometry(0.62, 0.36, 1.3), conc, sx, 0.18, 0);
      add(new THREE.BoxGeometry(0.66, 0.06, 1.34), concD, sx, 0.38, 0);
      add(new THREE.BoxGeometry(0.14, 0.86, 0.14), steel, sx, 0.8, 0);
      add(new THREE.BoxGeometry(0.1, 0.92, 0.1), steelD, sx, 0.76, 0.42, -0.6, 0, 0);
      add(new THREE.BoxGeometry(0.1, 0.92, 0.1), steelD, sx, 0.76, -0.42, 0.6, 0, 0);
    }
    add(new THREE.BoxGeometry(2.6, 0.05, 0.3), steel, 0, 1.18, 0);
    add(new THREE.BoxGeometry(2.6, 0.05, 0.3), steel, 0, 0.86, 0);
    add(new THREE.BoxGeometry(2.6, 0.34, 0.07), steelD, 0, 1.02, 0);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.3, 0.3, 0.03), i % 2 ? blk : ylw, -1.14 + i * 0.326, 1.02, 0.055, 0, 0, 0.32);
    for (const sx of [-0.9, 0.9]) add(new THREE.BoxGeometry(0.2, 0.12, 0.04), refl, sx, 0.68, 0.1);
    const lamp = add(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 10), S(0xffb020, 0.4, 0.1, { emissive: 0xff9a00, emissiveIntensity: 1.8 }), 0, 1.38, 0); lamp.name = 'beacon';
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 6), steelD, 0, 1.26, 0);
    add(new THREE.BoxGeometry(0.3, 0.06, 0.06), teamM, 1.28, 1.1, 0);
  } else if (kind === 'dragon') {
    // 龙牙反坦克锥：混凝土底板 + 5 个四棱锥（中央最高，四角略矮）+ 锥顶钢筋环
    const cM = S(0xa9a59a, 0.95, 0.02), cD = S(0x8a867c, 0.96, 0.02), cL = S(0xbdb9ae, 0.94, 0.02), rust = S(0x8a5a3a, 0.8, 0.3);
    add(new THREE.BoxGeometry(2.78, 0.12, 1.98), cD, 0, 0.06, 0);
    const cones = [[0, 0, 0.64, 1.15], [-0.92, -0.62, 0.48, 0.92], [0.92, -0.62, 0.48, 0.92], [-0.92, 0.62, 0.48, 0.92], [0.92, 0.62, 0.48, 0.92]];
    for (const [x, z, r, h] of cones) {
      add(new THREE.ConeGeometry(r, h, 4), cM, x, 0.12 + h / 2, z, 0, Math.PI / 4, 0);
      add(new THREE.TorusGeometry(0.07, 0.02, 5, 8), rust, x, 0.13 + h, z, Math.PI / 2, 0, 0);
      add(new THREE.BoxGeometry(r * 0.42, 0.05, r * 0.42), cL, x, 0.12 + h * 0.52, z);
    }
    // 前沿警示桩 + 团队色小旗
    add(new THREE.CylinderGeometry(0.035, 0.045, 1.0, 6), S(0x7c858e, 0.45, 0.75), 1.32, 0.5, 0.9);
    add(new THREE.BoxGeometry(0.26, 0.16, 0.03), S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.5 }), 1.32, 0.92, 0.9);
  } else if (kind === 'bunker') {
    // 混凝土碉堡：基座 + 厚墙（正面留 0.62m 射孔，内为暗腔 + 机枪剪影）+ 侧射孔 + 屋顶板 / 女儿墙 / 沙袋 / 天线 + 闪烁警示灯
    const base = S(0x8e8f8c, 0.95, 0.03), wall = S(0x7b8084, 0.9, 0.05), wallD = S(0x5c6165, 0.92, 0.05), wallL = S(0x9aa0a4, 0.88, 0.04);
    const dark = S(0x14181c, 0.95, 0.1), steel = S(0x78828c, 0.45, 0.78), bag = S(0xb0a070, 0.98, 0.0), bagD = S(0x99895e, 0.98, 0.0);
    const teamM = S(tc, 0.45, 0.25, { emissive: tc, emissiveIntensity: 0.8 });
    const lampR = S(0xff4030, 0.4, 0.1, { emissive: 0xff2a20, emissiveIntensity: 1.6 });
    add(new THREE.BoxGeometry(4.6, 0.22, 3.8), base, 0, 0.11, 0);
    add(new THREE.BoxGeometry(4.3, 1.8, 0.42), wall, 0, 1.12, -1.62);
    add(new THREE.BoxGeometry(0.42, 1.8, 3.3), wallD, -1.94, 1.12, 0);
    add(new THREE.BoxGeometry(0.42, 1.8, 3.3), wallD, 1.94, 1.12, 0);
    add(new THREE.BoxGeometry(4.3, 0.72, 0.5), wall, 0, 0.58, 1.58);
    add(new THREE.BoxGeometry(4.3, 0.34, 0.5), wallL, 0, 1.85, 1.58);
    add(new THREE.BoxGeometry(0.35, 0.7, 0.5), wallD, -1.97, 1.2, 1.58);
    add(new THREE.BoxGeometry(0.35, 0.7, 0.5), wallD, 1.97, 1.2, 1.58);
    add(new THREE.BoxGeometry(3.7, 0.06, 0.56), steel, 0, 1.52, 1.58);
    add(new THREE.BoxGeometry(3.7, 0.06, 0.56), steel, 0, 0.95, 1.58);
    add(new THREE.BoxGeometry(3.4, 0.62, 0.08), dark, 0, 1.23, 1.36);
    add(new THREE.BoxGeometry(0.08, 0.08, 0.7), steel, -0.5, 1.12, 1.5);
    add(new THREE.BoxGeometry(0.2, 0.16, 0.5), dark, -0.32, 1.14, 1.38);
    for (const sx of [-1.94, 1.94]) { add(new THREE.BoxGeometry(0.46, 0.34, 1.1), dark, sx, 1.32, 0.2); add(new THREE.BoxGeometry(0.5, 0.06, 1.2), steel, sx, 1.52, 0.2); }
    add(new THREE.BoxGeometry(4.74, 0.24, 3.94), wallD, 0, 2.14, 0);
    for (const [x, z, w, d] of [[0, 1.85, 4.74, 0.24], [0, -1.85, 4.74, 0.24], [2.25, 0, 0.24, 3.94], [-2.25, 0, 0.24, 3.94]]) add(new THREE.BoxGeometry(w, 0.28, d), wall, x, 2.4, z);
    const bagGeo = new THREE.SphereGeometry(1, 10, 7);
    for (let i = 0; i < 5; i++) for (let l = 0; l < 2; l++) { const b = add(bagGeo, (i + l) % 2 ? bag : bagD, -1.2 + i * 0.6 + (l ? 0.2 : 0), 2.36 + l * 0.26, -0.9); b.scale.set(0.32, 0.15, 0.36); }
    add(new THREE.BoxGeometry(0.6, 0.3, 0.6), wallD, 1.3, 2.4, 0.9);
    add(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), steel, -1.8, 3.6, -1.5);
    const bcn = add(new THREE.SphereGeometry(0.11, 10, 8), lampR, -1.8, 4.85, -1.5); bcn.name = 'beacon';
    add(new THREE.BoxGeometry(4.36, 0.09, 0.05), teamM, 0, 0.84, 1.85);
    const sf = _signMesh(`碉堡 · ${team === 'T' ? 'T' : 'CT'}`, tcss, 1.7, 0.42); sf.position.set(0, 2.6, 1.9); g.add(sf);
  } else if (kind === 'sentry') {
    // 前沿哨卡：岗亭（玻璃窗 + 顶棚 + 团队色灯带）+ 红白道闸（抬起）+ 弧形沙袋矮墙 + 招牌 + 警示灯
    const wall = S(0x8b8e86, 0.88, 0.06), wallD = S(0x565b5c, 0.9, 0.08), roof = S(0x3a4147, 0.8, 0.15);
    const glass = S(0x9fd8e8, 0.2, 0.2, { emissive: 0x6fc8e0, emissiveIntensity: 0.55 }), dark = S(0x191d21, 0.9, 0.1);
    const red = S(0xd8362a, 0.55, 0.15), white = S(0xf0efe8, 0.6, 0.1), bag = S(0xb7a678, 0.98, 0.0), bagD = S(0x9e8d62, 0.98, 0.0);
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.55 });
    const amber = S(0xffae20, 0.4, 0.1, { emissive: 0xff9500, emissiveIntensity: 1.5 });
    const bx = -1.05;
    add(new THREE.BoxGeometry(1.9, 0.16, 1.9), wallD, bx, 0.08, 0);
    add(new THREE.BoxGeometry(1.56, 1.05, 1.56), wall, bx, 0.69, 0);
    add(new THREE.BoxGeometry(1.6, 0.08, 1.6), wallD, bx, 1.24, 0);
    for (const [px, pz] of [[-0.74, -0.74], [0.74, -0.74], [-0.74, 0.74], [0.74, 0.74]]) add(new THREE.BoxGeometry(0.11, 1.15, 0.11), wallD, bx + px, 1.86, pz);
    for (const [px, pz, w, d] of [[0, 0.76, 1.36, 0.04], [0, -0.76, 1.36, 0.04], [0.76, 0, 0.04, 1.36], [-0.76, 0, 0.04, 1.36]]) add(new THREE.BoxGeometry(w, 1.05, d), glass, bx + px, 1.84, pz);
    add(new THREE.BoxGeometry(2.0, 0.14, 2.0), roof, bx, 2.5, 0);
    add(new THREE.BoxGeometry(2.1, 0.08, 2.1), teamM, bx, 2.6, 0);
    add(new THREE.BoxGeometry(0.8, 0.06, 0.5), S(0x7a5c38, 0.85, 0), bx, 1.36, 0.2);
    add(new THREE.BoxGeometry(0.16, 0.2, 0.16), amber, bx - 0.3, 1.5, 0.3);
    // 道闸
    add(new THREE.BoxGeometry(0.5, 0.86, 0.42), S(0xd9a51e, 0.6, 0.25), 1.3, 0.43, 0.55);
    add(new THREE.BoxGeometry(0.56, 0.1, 0.48), roof, 1.3, 0.9, 0.55);
    add(new THREE.BoxGeometry(0.14, 0.4, 0.14), dark, 1.3, 1.12, 0.55);
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.42, 0.11, 0.07), i % 2 ? white : red, 1.51 + i * 0.38, 1.29 + i * 0.166, 0.55);
    add(new THREE.SphereGeometry(0.07, 8, 6), amber, 4.22, 2.46, 0.55);
    // 沙袋弧墙
    const bagGeo2 = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 5; i++) {
      const a = -0.55 + i * 0.28, r = 1.35;
      for (let l = 0; l < 2; l++) { const b = add(bagGeo2, (i + l) % 2 ? bag : bagD, Math.sin(a) * r + 0.55, 0.16 + l * 0.22, Math.cos(a) * r + 0.2); b.scale.set(0.4, 0.16, 0.3); b.rotation.y = a; }
    }
    const sg3 = _signMesh(`哨卡 · ${team === 'T' ? 'T' : 'CT'}`, tcss, 1.4, 0.36); sg3.position.set(bx, 2.86, 0.92); g.add(sg3);
    const bc3 = add(new THREE.SphereGeometry(0.1, 10, 8), amber, bx + 0.7, 2.74, 0.7); bc3.name = 'beacon';
  } else if (kind === 'tower') {
    // 瞭望哨塔：4 独立基础墩 + 四柱钢架 + 双面 X 斜撑 + 爬梯 + 5.2m 平台 + 护栏 + 顶棚 + 旋转探照灯（'spot' 组：灯头 + 锥形光束）+ 红色信标
    const steel = S(0x7c858e, 0.45, 0.78), steelD = S(0x4a525a, 0.5, 0.75), deck = S(0x6f6a5e, 0.9, 0.05), wood = S(0x8a6a44, 0.88, 0.0);
    const concrete = S(0x9a968c, 0.95, 0.02), teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.55 });
    const red = S(0xff4030, 0.4, 0.1, { emissive: 0xff2a20, emissiveIntensity: 1.8 });
    const H = 5.2;
    for (const [px, pz] of [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0]]) {
      add(new THREE.BoxGeometry(0.56, 0.22, 0.56), concrete, px, 0.11, pz);
      add(new THREE.BoxGeometry(0.15, H, 0.15), steel, px, H / 2, pz);
      add(new THREE.BoxGeometry(0.2, 0.12, 0.2), steelD, px, H - 0.1, pz);
    }
    for (let lv = 0; lv < 2; lv++) {
      const yc = 1.35 + lv * 2.3, len = Math.hypot(2.0, 2.0), ang = Math.atan2(2.0, 2.0);
      for (const z of [-1.0, 1.0]) for (const s of [1, -1]) add(new THREE.BoxGeometry(0.055, len, 0.055), steelD, 0, yc, z, 0, 0, s * ang);
      for (const x of [-1.0, 1.0]) for (const s of [1, -1]) add(new THREE.BoxGeometry(0.055, len, 0.055), steelD, x, yc, 0, s * ang, 0, 0);
    }
    for (const sx of [-0.26, 0.26]) add(new THREE.CylinderGeometry(0.035, 0.035, H + 0.6, 6), steelD, sx, (H + 0.6) / 2, 1.18);
    for (let i = 0; i < 15; i++) add(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 5), steel, 0, 0.35 + i * 0.36, 1.18, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(3.3, 0.2, 3.3), deck, 0, H + 0.1, 0);
    add(new THREE.BoxGeometry(3.3, 0.04, 3.3), teamM, 0, H - 0.01, 0);
    for (const [px, pz] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55], [0, 1.55], [0, -1.55], [-1.55, 0], [1.55, 0]]) add(new THREE.BoxGeometry(0.07, 1.0, 0.07), steel, px, H + 0.62, pz);
    for (const [x, z, w, d] of [[0, 1.55, 3.2, 0.07], [0, -1.55, 3.2, 0.07], [1.55, 0, 0.07, 3.2], [-1.55, 0, 0.07, 3.2]]) { add(new THREE.BoxGeometry(w, 0.07, d), steelD, x, H + 1.1, z); add(new THREE.BoxGeometry(w * 0.98, 0.05, d * 0.98), steel, x, H + 0.62, z); }
    for (const [px, pz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) add(new THREE.BoxGeometry(0.1, 2.0, 0.1), steel, px, H + 1.8, pz);
    add(new THREE.BoxGeometry(3.5, 0.12, 3.6), steelD, 0, H + 2.82, 0);
    add(new THREE.BoxGeometry(3.1, 0.14, 3.3), wood, 0, H + 2.96, 0);
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.34, 0.05, 3.36), i % 2 ? steel : steelD, -1.42 + i * 0.475, H + 3.06, 0);
    // 旋转探照灯组
    const spot = new THREE.Group(); spot.position.set(0, H + 1.55, 0); spot.name = 'spot'; g.add(spot);
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 8), steelD); mount.position.y = -0.25; spot.add(mount);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.72), S(0x30373d, 0.5, 0.6)); housing.position.set(0, 0.05, 0.05); housing.castShadow = true; spot.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.21, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d0 })); lens.position.set(0, 0.05, 0.42); spot.add(lens);
    const beamLen = 17;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.0, beamLen, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.05, 0.46 + beamLen / 2); cone.castShadow = false; cone.receiveShadow = false; spot.add(cone);
    const bcn2 = add(new THREE.SphereGeometry(0.11, 10, 8), red, 1.5, H + 3.06, 1.5); bcn2.name = 'beacon';
    add(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 6), steel, -1.62, H + 3.5, -1.55);
    const fl = add(new THREE.BoxGeometry(0.9, 0.5, 0.03), teamM, -1.16, H + 4.0, -1.55); fl.name = 'flag';
    const sg4 = _signMesh('瞭望哨塔', tcss, 1.5, 0.38); sg4.position.set(0, H + 1.35, 1.62); g.add(sg4);
  } else if (kind === 'radar') {
    // 战场雷达站：混凝土基座 + 设备机柜（屏幕 / 指示灯）+ 立柱斜撑 + 旋转相控阵雷达（'radar' 组）+ 红色信标
    const base = S(0x8e8f8c, 0.95, 0.03), cab = S(0x4d5a52, 0.75, 0.3), cabD = S(0x2f3833, 0.8, 0.3), steel = S(0x8d97a1, 0.42, 0.8), steelD = S(0x59626a, 0.5, 0.75);
    const scr = S(0x38ff9a, 0.4, 0.1, { emissive: 0x28e07a, emissiveIntensity: 1.1 }), amber = S(0xffb020, 0.4, 0.1, { emissive: 0xff9000, emissiveIntensity: 1.4 });
    const red = S(0xff4030, 0.4, 0.1, { emissive: 0xff2a20, emissiveIntensity: 1.8 }), panel = S(0xc9d0d6, 0.5, 0.55);
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.6 });
    add(new THREE.BoxGeometry(2.6, 0.24, 2.6), base, 0, 0.12, 0);
    add(new THREE.BoxGeometry(2.3, 0.05, 2.3), teamM, 0, 0.27, 0);
    add(new THREE.BoxGeometry(1.25, 1.5, 0.72), cab, -0.42, 1.03, 0.5);
    add(new THREE.BoxGeometry(1.31, 0.08, 0.78), cabD, -0.42, 1.8, 0.5);
    add(new THREE.BoxGeometry(0.6, 0.36, 0.04), scr, -0.68, 1.36, 0.87);
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.08, 0.08, 0.04), i % 2 ? amber : scr, -0.36 + i * 0.15, 1.58, 0.87);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.8, 0.035, 0.03), cabD, -0.42, 0.62 + i * 0.13, 0.87);
    add(new THREE.BoxGeometry(0.72, 1.2, 0.72), cabD, 0.62, 0.88, -0.55);
    add(new THREE.CylinderGeometry(0.14, 0.19, 2.5, 10), steel, 0.2, 1.5, -0.1);
    for (const [ax, az] of [[-0.7, 0.3], [0.9, -0.5], [0.8, 0.5]]) add(new THREE.BoxGeometry(0.07, 1.9, 0.07), steelD, 0.2 + ax * 0.55, 0.95, -0.1 + az * 0.55, 0.5 * Math.sign(az), 0, -0.5 * Math.sign(ax));
    const rd = new THREE.Group(); rd.position.set(0.2, 2.92, -0.1); rd.name = 'radar'; g.add(rd);
    const tur = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 12), steelD); tur.castShadow = true; rd.add(tur);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.22), steel); fork.position.y = 0.24; fork.castShadow = true; rd.add(fork);
    for (const sx of [-0.4, 0.4]) { const armM = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.2), steel); armM.position.set(sx, 0.6, 0); armM.castShadow = true; rd.add(armM); }
    const arr = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 0.1), panel); arr.position.set(0, 1.08, 0.14); arr.rotation.x = -0.22; arr.castShadow = true; rd.add(arr);
    const arrBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 0.06), steelD); arrBack.position.set(0, 1.08, 0.06); arrBack.rotation.x = -0.22; rd.add(arrBack);
    for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.03), steelD); st.position.set(0, 0.66 + i * 0.21, 0.21 - (i - 2) * 0.045); st.rotation.x = -0.22; rd.add(st); }
    const feed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.5), cabD); feed.position.set(0, 1.08, -0.14); rd.add(feed);
    for (const sx of [-0.9, 0.9]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.16), teamM); tip.position.set(sx, 1.72, 0); rd.add(tip); }
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), steelD, 0.2, 4.4, -0.1);
    const bcn3 = add(new THREE.SphereGeometry(0.1, 10, 8), red, 0.2, 4.75, -0.1); bcn3.name = 'beacon';
    const sg5 = _signMesh('雷达站', tcss, 1.3, 0.34); sg5.position.set(-0.42, 2.06, 0.9); g.add(sg5);
  } else if (kind === 'ammo') {
    // 弹药补给箱：军绿弹药箱堆（掀开的箱盖 + 黄铜子弹 / 弹链 + 黄色色带 + 提手）+ 绿色指示灯 + 招牌
    const olv = S(0x4f5c3c, 0.82, 0.15), olvD = S(0x3a452c, 0.85, 0.15), olvL = S(0x64744b, 0.8, 0.15), ylw = S(0xf2c01e, 0.55, 0.2);
    const brass = S(0xd9a93c, 0.35, 0.85), dark = S(0x1c2022, 0.8, 0.2), led = S(0x4dff8a, 0.35, 0.1, { emissive: 0x2fe06a, emissiveIntensity: 1.8 });
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.55 });
    add(new THREE.BoxGeometry(1.86, 0.08, 1.34), olvD, 0, 0.04, 0);
    add(new THREE.BoxGeometry(1.32, 0.52, 0.86), olv, -0.2, 0.34, 0.05);
    add(new THREE.BoxGeometry(1.36, 0.07, 0.9), olvD, -0.2, 0.62, 0.05);
    for (const sx of [-0.75, 0.35]) add(new THREE.BoxGeometry(0.07, 0.32, 0.9), olvD, sx, 0.34, 0.05);
    for (const sz of [-0.18, 0.28]) add(new THREE.BoxGeometry(1.0, 0.05, 0.05), olvL, -0.2, 0.34, sz);
    add(new THREE.BoxGeometry(1.3, 0.06, 0.86), olvL, -0.2, 0.78, -0.28, -0.95, 0, 0);
    for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 6), brass, -0.78 + i * 0.14, 0.68, 0.3, Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(0.56, 0.4, 0.7), olvL, 0.64, 0.28, 0.22, 0, 0.18, 0);
    add(new THREE.BoxGeometry(0.58, 0.05, 0.72), olvD, 0.64, 0.49, 0.22, 0, 0.18, 0);
    for (let i = 0; i < 7; i++) { const b = add(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 5), brass, 0.28 + i * 0.06, 0.7 - i * 0.055, 0.5 + i * 0.035, 0.4, 0, 0.7); b.castShadow = false; }
    add(new THREE.BoxGeometry(0.78, 0.3, 0.52), olv, -0.32, 0.88, 0.02, 0, 0.1, 0);
    add(new THREE.BoxGeometry(0.82, 0.05, 0.56), olvD, -0.32, 1.05, 0.02, 0, 0.1, 0);
    add(new THREE.BoxGeometry(0.5, 0.07, 0.02), ylw, -0.32, 0.88, 0.3, 0, 0.1, 0);
    for (const sx of [-0.55, 0.15]) add(new THREE.BoxGeometry(0.05, 0.12, 0.12), dark, sx, 0.66, 0.5);
    const bc4 = add(new THREE.SphereGeometry(0.075, 10, 8), led, 0.64, 0.62, 0.5); bc4.name = 'beacon';
    add(new THREE.BoxGeometry(1.9, 0.05, 0.06), teamM, 0, 0.1, 0.69);
    const sg6 = _signMesh('弹药补给', tcss, 1.1, 0.3); sg6.position.set(-0.32, 1.2, 0.0); g.add(sg6);
  } else if (kind === 'med') {
    // 野战急救站：橄榄绿帆布帐篷（人字屋脊 + 侧墙 + 掀开的门帘）+ 屋顶大红十字 + 医疗箱 / 担架 / 输液架 + 帐篷内灯
    const canvas = S(0x6b7a52, 0.95, 0.0), canvasD = S(0x54623f, 0.96, 0.0), canvasL = S(0x849468, 0.94, 0.0);
    const white = S(0xf2f1ea, 0.75, 0.0), red = S(0xd8362a, 0.55, 0.1, { emissive: 0xc02010, emissiveIntensity: 0.5 });
    const dark = S(0x121712, 0.95, 0.05), steel = S(0x8d97a1, 0.42, 0.8), wood = S(0x8a6a44, 0.88, 0.0);
    const glow = S(0xfff0c0, 0.4, 0.1, { emissive: 0xffe099, emissiveIntensity: 1.2 }), teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.5 });
    const pulseM = S(0xff4a3a, 0.45, 0.1, { emissive: 0xff3020, emissiveIntensity: 1.2 });
    add(new THREE.BoxGeometry(3.3, 0.05, 2.5), canvasD, 0, 0.025, 0);
    add(new THREE.BoxGeometry(3.0, 1.25, 0.07), canvas, 0, 0.67, -1.12);
    add(new THREE.BoxGeometry(3.0, 1.25, 0.07), canvas, 0, 0.67, 1.12);
    add(new THREE.BoxGeometry(0.07, 1.25, 2.24), canvas, -1.5, 0.67, 0);
    add(new THREE.BoxGeometry(0.07, 1.25, 2.24), canvas, 1.5, 0.67, 0);
    add(new THREE.BoxGeometry(1.05, 1.2, 0.05), canvasD, 0.95, 0.64, 1.14);
    add(new THREE.BoxGeometry(1.0, 1.25, 0.05), canvasL, -0.95, 0.68, 1.14, 0, 0.35, 0);
    add(new THREE.BoxGeometry(0.9, 1.1, 0.05), dark, 0, 0.6, 1.05);
    const slope = Math.hypot(1.28, 1.0), ang = Math.atan2(1.0, 1.28);
    add(new THREE.BoxGeometry(3.16, 0.08, slope + 0.1), canvasL, 0, 1.8, 0.64, ang, 0, 0);
    add(new THREE.BoxGeometry(3.16, 0.08, slope + 0.1), canvas, 0, 1.8, -0.64, -ang, 0, 0);
    add(new THREE.BoxGeometry(3.2, 0.1, 0.16), canvasD, 0, 2.31, 0);
    for (const sx of [-1.5, 1.5]) add(new THREE.CylinderGeometry(0.05, 0.05, 2.36, 6), wood, sx, 1.18, 0);
    // 屋顶红十字（白底 + 红十，红十用 pulseM 放在前坡；平放略微倾斜贴合屋面）
    add(new THREE.BoxGeometry(1.0, 1.0, 0.05), white, 0, 1.82, 0.6, 0.66, 0, 0);
    add(new THREE.BoxGeometry(0.68, 0.22, 0.06), pulseM, 0, 1.83, 0.63, 0.66, 0, 0);
    const pv = add(new THREE.BoxGeometry(0.22, 0.68, 0.06), pulseM, 0, 1.83, 0.63, 0.66, 0, 0); pv.name = 'beacon';
    // 侧面小十字 + 内部灯 + 门楣牌
    add(new THREE.BoxGeometry(0.04, 0.5, 0.5), white, -1.56, 1.5, 0.4);
    add(new THREE.BoxGeometry(0.05, 0.32, 0.1), pulseM, -1.59, 1.5, 0.4);
    add(new THREE.BoxGeometry(0.05, 0.1, 0.32), pulseM, -1.59, 1.5, 0.4);
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), steel, 0.4, 2.0, 0.0);
    add(new THREE.SphereGeometry(0.13, 10, 8), glow, 0.4, 1.72, 0.0);
    // 担架 / 医疗箱 / 输液架
    add(new THREE.BoxGeometry(1.9, 0.07, 0.62), canvasL, 2.25, 0.5, 0.3, 0, 0.5, 0.42);
    add(new THREE.BoxGeometry(1.94, 0.05, 0.68), steel, 2.25, 0.47, 0.3, 0, 0.5, 0.42);
    add(new THREE.BoxGeometry(0.62, 0.4, 0.4), white, 1.95, 0.22, 0.75, 0, -0.3, 0);
    add(new THREE.BoxGeometry(0.3, 0.1, 0.42), red, 1.95, 0.24, 0.75, 0, -0.3, 0);
    add(new THREE.BoxGeometry(0.44, 0.3, 0.3), canvasD, 2.15, 0.17, 1.02, 0, 0.2, 0);
    add(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), steel, -1.9, 0.95, 0.95);
    add(new THREE.BoxGeometry(0.36, 0.03, 0.03), steel, -1.9, 1.9, 0.95);
    add(new THREE.BoxGeometry(0.16, 0.26, 0.06), S(0xd8eef8, 0.4, 0.05), -1.78, 1.7, 0.95);
    add(new THREE.BoxGeometry(3.3, 0.06, 0.06), teamM, 0, 0.05, 1.26);
    const sg7 = _signMesh('野战急救', tcss, 1.3, 0.34); sg7.position.set(-0.95, 1.56, 1.19); g.add(sg7);
  } else if (kind === 'shop') {
    // 野战商店：钢架棚 + 团队色条纹遮阳篷 + 柜台 + 补给箱 + 招牌灯箱
    const steel = S(0x6d7680, 0.5, 0.72), dark = S(0x2c3238, 0.7, 0.4), wood = S(0x8a6a44, 0.88, 0.0), crate = S(0x6f7a52, 0.85, 0.05);
    const teamM = S(tc, 0.5, 0.25, { emissive: tc, emissiveIntensity: 0.45 });
    const canvas = S(0xa79a7c, 0.95, 0.0);
    for (const sx of [-2.6, 2.6]) for (const sz of [-1.6, 1.6]) add(new THREE.BoxGeometry(0.14, 2.9, 0.14), steel, sx, 1.45, sz);
    // 条纹篷布（5 条，团队色 / 米白交替）
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(1.12, 0.12, 3.7), i % 2 ? canvas : teamM, -2.24 + i * 1.12, 2.96, 0, 0.0, 0, (i - 2) * 0.035);
    add(new THREE.BoxGeometry(5.72, 0.16, 0.16), steel, 0, 2.88, 1.72); add(new THREE.BoxGeometry(5.72, 0.16, 0.16), steel, 0, 2.88, -1.72);
    // 柜台
    add(new THREE.BoxGeometry(4.6, 1.02, 0.72), wood, 0, 0.51, 1.32);
    add(new THREE.BoxGeometry(4.76, 0.1, 0.86), dark, 0, 1.07, 1.32);
    add(new THREE.BoxGeometry(4.6, 0.06, 0.1), teamM, 0, 0.86, 1.70);
    // 背后货架 + 补给箱
    add(new THREE.BoxGeometry(4.8, 2.3, 0.24), dark, 0, 1.15, -1.52);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(4.5, 0.08, 0.56), steel, 0, 0.5 + i * 0.72, -1.28);
    for (let i = 0; i < 8; i++) { const w = 0.36 + (i % 3) * 0.1, h = 0.3 + (i % 2) * 0.12; add(new THREE.BoxGeometry(w, h, 0.34), i % 3 === 0 ? crate : (i % 3 === 1 ? teamM : wood), -1.7 + (i % 4) * 1.12 + (i > 3 ? 0.3 : 0), 0.7 + (i > 3 ? 0.72 : 0), -1.24); }
    for (const [bx, bz, s] of [[-2.9, 1.9, 0.7], [-3.65, 1.75, 0.55], [3.1, 1.92, 0.62]]) { add(new THREE.BoxGeometry(s, s, s), crate, bx, s / 2, bz, 0, 0.3, 0); add(new THREE.BoxGeometry(s * 1.02, 0.06, s * 0.2), dark, bx, s * 0.74, bz, 0, 0.3, 0); }
    // 招牌灯箱（正反面）+ 侧灯
    const signF = _signMesh(`野战商店 · ${team === 'T' ? 'T 阵营' : 'CT 阵营'}`, tcss, 3.4, 0.85); signF.position.set(0, 3.35, 1.78); g.add(signF);
    const signB = _signMesh('FIELD SUPPLY', tcss, 2.6, 0.62); signB.position.set(0, 3.35, -1.78); signB.rotation.y = Math.PI; g.add(signB);
    for (const sx of [-2.6, 2.6]) add(new THREE.BoxGeometry(0.16, 0.5, 0.16), teamM, sx, 3.5, 1.76);
  } else if (kind === 'spawn') {
    // 前线复活点：圆台底座 + 信标柱 + 团队色光柱 + 旗杆 + 沙袋 + 无线电天线
    const steel = S(0x7c858e, 0.45, 0.75), dark = S(0x272d33, 0.7, 0.4), bag = S(0xb7a678, 0.98, 0.0);
    const teamM = S(tc, 0.4, 0.25, { emissive: tc, emissiveIntensity: 0.9 });
    add(new THREE.CylinderGeometry(1.5, 1.7, 0.2, 20), dark, 0, 0.1, 0);
    add(new THREE.CylinderGeometry(1.28, 1.28, 0.05, 20), teamM, 0, 0.225, 0);
    add(new THREE.BoxGeometry(0.34, 2.7, 0.34), steel, 0, 1.55, 0);
    for (const y of [0.7, 1.4, 2.1]) add(new THREE.BoxGeometry(0.4, 0.1, 0.4), teamM, 0, y, 0);
    add(new THREE.BoxGeometry(0.62, 0.42, 0.62), dark, 0, 2.95, 0);
    add(new THREE.SphereGeometry(0.16, 12, 10), teamM, 0, 3.28, 0);
    // 光柱（加色透明，向上 28m）
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 28, 16, 1, true), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 14.1; beam.castShadow = false; beam.receiveShadow = false; beam.name = 'beam'; g.add(beam);
    // 旗杆 + 旗帜
    add(new THREE.CylinderGeometry(0.055, 0.07, 4.3, 8), steel, 1.1, 2.15, -0.9);
    const flag = add(new THREE.BoxGeometry(1.55, 0.95, 0.04), S(tc, 0.6, 0.1, { emissive: tc, emissiveIntensity: 0.35 }), 1.92, 3.72, -0.9);
    flag.rotation.y = 0.1; flag.name = 'flag';
    add(new THREE.BoxGeometry(0.5, 0.36, 0.05), dark, 1.72, 3.72, -0.9);
    // 沙袋三簇
    for (const [sx, sz] of [[-1.35, 0.95], [1.25, 1.2], [-0.2, -1.4]]) {
      for (let i = 0; i < 2; i++) { const b = add(new THREE.SphereGeometry(1, 12, 8), bag, sx + (i ? 0.22 : -0.22), 0.15 + i * 0.2, sz); b.scale.set(0.42, 0.17, 0.3); }
    }
    // 无线电天线 + 碟形天线
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 6), steel, -0.4, 3.7, -0.2);
    const dish = add(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), steel, -0.4, 4.5, -0.2);
    dish.rotation.x = Math.PI * 0.72; dish.rotation.z = 0.4;
    const sign = _signMesh('复活点', tcss, 1.5, 0.42); sign.position.set(0, 2.55, 0.19); g.add(sign);
  } else if (kind === 'hq') {
    // 指挥所：混凝土基座 + 主楼 + 女儿墙 + 沙袋掩体 + 天线塔 + 雷达 + 团队旗 + 招牌
    const base = S(0x77797a, 0.95, 0.02), wall = S(0x5b6368, 0.88, 0.06), wallD = S(0x444b50, 0.9, 0.05), steel = S(0x7c858e, 0.45, 0.75), dark = S(0x1c2126, 0.75, 0.3);
    const bag = S(0xb2a273, 0.98, 0.0), bagD = S(0x9c8c60, 0.98, 0.0);
    const teamM = S(tc, 0.45, 0.25, { emissive: tc, emissiveIntensity: 0.85 });
    const glow = S(0xffe7a0, 0.4, 0.1, { emissive: 0xffd27a, emissiveIntensity: 1.1 });
    add(new THREE.BoxGeometry(8.4, 0.4, 8.4), base, 0, 0.2, 0);                       // 基座
    add(new THREE.BoxGeometry(6.6, 3.3, 6.6), wall, 0, 2.05, 0);                      // 主楼
    add(new THREE.BoxGeometry(6.9, 0.35, 6.9), wallD, 0, 3.85, 0);                    // 屋顶
    for (const [x, z, w, d] of [[0, 3.3, 6.9, 0.3], [0, -3.3, 6.9, 0.3], [3.3, 0, 0.3, 6.9], [-3.3, 0, 0.3, 6.9]]) add(new THREE.BoxGeometry(w, 0.55, d), wallD, x, 4.25, z);
    // 团队色腰线 + 门框 + 窗
    add(new THREE.BoxGeometry(6.66, 0.16, 6.66), teamM, 0, 3.5, 0);
    add(new THREE.BoxGeometry(1.5, 2.25, 0.12), dark, 0, 1.52, 3.32);
    add(new THREE.BoxGeometry(1.9, 0.24, 0.2), teamM, 0, 2.76, 3.34);
    for (const sx of [-2.2, 2.2]) { add(new THREE.BoxGeometry(1.0, 0.62, 0.1), glow, sx, 2.5, 3.32); add(new THREE.BoxGeometry(1.0, 0.62, 0.1), glow, 3.32, 2.5, sx); add(new THREE.BoxGeometry(0.1, 0.62, 1.0), glow, -3.32, 2.5, sx); }
    add(new THREE.BoxGeometry(0.1, 0.62, 1.0), glow, 3.32, 2.5, -2.2);
    // 四周沙袋掩体（两层交错）
    const bagGeo = new THREE.SphereGeometry(1, 12, 8);
    for (const [ax, az, nx, nz] of [[0, 4.55, 1, 0], [0, -4.55, 1, 0], [4.55, 0, 0, 1], [-4.55, 0, 0, 1]]) {
      for (let i = 0; i < 7; i++) {
        const off = -3.3 + i * 1.1;
        if (Math.abs(off) < 1.05 && az > 0) continue;                               // 正面留门
        for (let l = 0; l < 2; l++) {
          const m = add(bagGeo, (i + l) % 2 ? bag : bagD, ax + nx * off + (l && !nx ? 0.25 : 0), 0.24 + l * 0.36, az + nz * off + (l && !nz ? 0.25 : 0));
          m.scale.set(nx ? 0.62 : 0.42, 0.2, nz ? 0.62 : 0.42);
        }
      }
    }
    // 天线塔 + 横撑 + 顶部信标
    add(new THREE.CylinderGeometry(0.1, 0.16, 4.6, 8), steel, -2.1, 6.2, -2.1);
    for (const y of [5.2, 6.2, 7.2]) add(new THREE.BoxGeometry(1.3, 0.07, 0.07), steel, -2.1, y, -2.1);
    const beacon = add(new THREE.SphereGeometry(0.22, 12, 10), S(0xff4040, 0.4, 0.1, { emissive: 0xff3030, emissiveIntensity: 2.2 }), -2.1, 8.62, -2.1);
    beacon.name = 'beacon';
    // 雷达碟
    const radar = add(new THREE.SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), S(0xb8c2cc, 0.5, 0.7), 2.0, 4.95, -2.0);
    radar.rotation.x = -Math.PI * 0.3; radar.rotation.z = 0.5; radar.name = 'radar';
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), steel, 2.0, 4.3, -2.0);
    // 旗杆 + 团队旗
    add(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 8), steel, 2.4, 5.5, 2.3);
    add(new THREE.BoxGeometry(1.9, 1.15, 0.05), S(tc, 0.6, 0.1, { emissive: tc, emissiveIntensity: 0.4 }), 3.4, 6.55, 2.3, 0, 0.12, 0);
    // 屋顶通风 / 空调箱
    add(new THREE.BoxGeometry(1.3, 0.6, 1.0), wallD, 0.6, 4.35, 1.2); add(new THREE.BoxGeometry(1.0, 0.4, 0.8), steel, -0.9, 4.25, 1.4);
    // 招牌（正面 + 背面）
    const sf = _signMesh(`指挥所 · ${team === 'T' ? 'T 阵营' : 'CT 阵营'}`, tcss, 3.8, 0.95); sf.position.set(0, 4.95, 3.52); g.add(sf);
    const sb = _signMesh(team === 'T' ? 'T · HQ' : 'CT · HQ', tcss, 2.4, 0.6); sb.position.set(0, 4.95, -3.52); sb.rotation.y = Math.PI; g.add(sb);
    // 团队色地面轮廓灯带
    for (const [x, z, w, d] of [[0, 4.36, 8.4, 0.12], [0, -4.36, 8.4, 0.12], [4.36, 0, 0.12, 8.4], [-4.36, 0, 0.12, 8.4]]) add(new THREE.BoxGeometry(w, 0.06, d), teamM, x, 0.43, z);
  }
  return g;
}

/* ═══════════════════════════════════════ BuildSystem ═══════════════════════════════════════ */
export class BuildSystem {
  constructor(scene, map, physics, destruct, player, items, hud, sfx) {
    this.scene = scene; this.map = map; this.physics = physics; this.destruct = destruct;
    this.player = player; this.items = items; this.hud = hud; this.sfx = sfx;
    this.active = false; this.sel = 0; this.rot = 0;
    this.ghost = null; this.ghostBp = null;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x5dff8a, transparent: true, opacity: 0.5, depthWrite: false });
    this.ghostMatBad = new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.45, depthWrite: false });
    this.ghostMatWork = new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.8, depthWrite: false });
    this.netSend = null;
    this.mode = 'classic';    // v2.6：classic（空地掩体）/ trench（己方阵地内：掩体 + 野战商店 + 前线复活点）
    this.trench = null;       // v2.6：TrenchSystem（由 main 注入）
    this.team = 'T';
    this.valid = false; this.why = '';
    this.target = { x: 0, z: 0, yaw: 0 };
    this._outline = null; this._snapTxt = ''; this._focus = null; this._focusT = 0;   // v4.63：占地轮廓 / 吸附提示 / 待拆除目标
    this.presetIdx = 0; this.extraGhosts = [];   // v4.64：阵型预设 / 多件预览幽灵
    this.building = null;     // 施工中：{ t, dur, bp, x, z, yaw, px, pz }
    this.cooldown = 0; this._domT = 0; this._lastSel = -1;
    this.dom = document.getElementById('build-hud');
    this.listEl = document.getElementById('build-list');
    this.msgEl = document.getElementById('build-msg');
    this._tmp = new THREE.Vector3(); this._dir = new THREE.Vector3();
    this._bind();
  }

  // v2.6：按模式切换蓝图顺序
  setMode(mode, team) {
    this.mode = mode === 'trench' ? 'trench' : 'classic';
    if (team) this.team = team;
    this.sel = 0; this.rot = 0; this.presetIdx = 0;
    // v4.64：恢复上次选中的蓝图 / 阵型预设（localStorage 记忆，按模式分开）
    if (this.mode === 'trench') {
      const s = this._lsGet('cs3d_build_sel_t', 0) | 0;
      this.sel = (s >= 0 && s < BUILD_ORDER_TRENCH.length) ? s : 0;
    } else {
      const s = this._lsGet('cs3d_build_sel_c', 0) | 0;
      this.sel = (s >= 0 && s < BUILD_ORDER.length) ? s : 0;
      const pi = this._lsGet('cs3d_build_preset', 0) | 0;
      this.presetIdx = (pi >= 0 && pi < PRESETS.length) ? pi : 0;
    }
    this._removeGhostMesh();
    if (this.active) this.toggle(false);
    this._refreshList();
  }
  _lsGet(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  _lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  _preset() { return this.mode === 'trench' ? PRESETS[0] : (PRESETS[this.presetIdx] || PRESETS[0]); }
  _select(i) {
    if (this.building) return;
    const n = this._order().length; if (!(i >= 0 && i < n)) return;
    this.sel = i; this._refreshList(); this._lsSet(this.mode === 'trench' ? 'cs3d_build_sel_t' : 'cs3d_build_sel_c', i);
    this.sfx.play('click', { vol: 0.5 });
  }
  _cyclePreset(d = 1) {
    if (this.mode === 'trench' || this.building) return;
    this.presetIdx = (this.presetIdx + d + PRESETS.length) % PRESETS.length;
    this._lsSet('cs3d_build_preset', this.presetIdx);
    this._removeGhostMesh();   // 强制重建预览幽灵（阵型件数变化）
    this._refreshList();
    this._msg(`阵型预设：${PRESETS[this.presetIdx].name}`, '');
    this.sfx.play('click', { vol: 0.5 });
  }
  // v4.64：按阵型生成世界坐标件（锚点 x,z + 朝向 yaw）
  _layout(bp, preset, x, z, yaw) {
    if (!preset || !preset.offs) return [{ x, z, yaw }];
    const ax = Math.cos(yaw), az = -Math.sin(yaw), zx = Math.sin(yaw), zz = Math.cos(yaw);
    return preset.offs(bp).map(o => {
      let py = yaw + o.dy; py = ((py % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return { x: +(x + ax * o.lx + zx * o.lz).toFixed(2), z: +(z + az * o.lx + zz * o.lz).toFixed(2), yaw: +py.toFixed(3) };
    });
  }
  _order() { return this.mode === 'trench' ? BUILD_ORDER_TRENCH : BUILD_ORDER; }
  _bpById(id) { return BLUEPRINTS[id] || TRENCH_BUILDS[id] || null; }
  _bp() { return this._bpById(this._order()[this.sel]) || BLUEPRINTS.sandbag; }

  /* ───────────── DOM / 键位 ───────────── */
  _bind() {
    window.addEventListener('keydown', (e) => {
      const tg = e.target;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
      if (this.player.blocked && this.player.blocked() && !this.active) return;
      if (e.code === 'KeyV') {
        if (this.building) return;
        if (this.active) { this.toggle(false); e.preventDefault(); return; }
        if (this._canOpen()) { this.toggle(true); e.preventDefault(); }
        return;
      }
      if (!this.active) return;
      if (e.code === 'Escape') {
        if (this.building) { this.building = null; this._hideGhost(); this._msg('已取消施工', ''); }   // v4.63：施工中可按 Esc 取消（未结算材料）
        else this.toggle(false);
        e.preventDefault(); return;
      }
      // v4.63：F 拆除准星对准的掩体 / 己方阵地工事（掩体全额返还材料，工事返还 50% 资金）
      if (e.code === 'KeyF') { if (!this.building) this._tryDismantle(); e.preventDefault(); return; }
      if (e.code === 'KeyG') { this.tryPlace(); e.preventDefault(); return; }
      if (e.code === 'KeyR') { if (!this.building) this.rot = (this.rot + Math.PI / 4) % (Math.PI * 2); e.preventDefault(); return; }
      const m = /^Digit([1-9])$/.exec(e.code);
      if (m && !this.building) { this._select(+m[1] - 1); e.preventDefault(); return; }
      // v3.0：16 项蓝图超过 9 个 → [ / ] 循环翻选上一项 / 下一项
      if ((e.code === 'BracketLeft' || e.code === 'BracketRight') && !this.building) {
        const n = this._order().length;
        this._select((this.sel + (e.code === 'BracketRight' ? 1 : n - 1)) % n); e.preventDefault();
      }
      // v4.64：T 循环阵型预设（仅经典空地模式：单件 / 一字墙×3 / L 转角×3 / 弧形阵×5）
      if (e.code === 'KeyT' && !this.building && this.mode === 'classic') { this._cyclePreset(1); e.preventDefault(); return; }
    });
    // v4.64：建造模式滚轮切换蓝图（经典 4 项 / 阵地 16 项）
    window.addEventListener('wheel', (e) => {
      if (!this.active || this.building || this.player.blocked && this.player.blocked()) return;
      const n = this._order().length; if (n <= 1) return;
      this._select((this.sel + (e.deltaY > 0 ? 1 : n - 1)) % n);
      e.preventDefault();
    }, { passive: false });
    // v4.64：点击面板蓝图项直接选中
    if (this.listEl) this.listEl.addEventListener('click', (e) => {
      const it = e.target && e.target.closest ? e.target.closest('.bp-item') : null;
      if (it && !this.building) this._select(+it.dataset.i | 0);
    });
  }

  _canOpen() {
    const p = this.player;
    if (!p.alive || p.inVehicle || p.frozen) return false;
    if (this.hud && (this.hud.buyOpen || this.hud.chatOpen)) return false;
    if (this.items && this.items.anyOpen()) return false;
    return true;
  }

  toggle(force) {
    const on = force != null ? force : !this.active;
    if (on === this.active) return;
    if (on && !this._canOpen()) return;
    this.active = on;
    this.player.buildActive = on;
    if (this.dom) this.dom.classList.toggle('on', on);
    if (on) {
      const bt = document.getElementById('build-title');   // v2.6：阵地战面板标题
      if (bt) bt.textContent = this.mode === 'trench' ? '🏗 修筑阵地工事 · 阵地战' : '🏗 搭建掩体 · 空地';
      this._makeGhost();
      this._refreshList();
      this.why = '';
      this._msg(this.mode === 'trench' ? '移动准星选位置 · 1-9 / [ ] / 滚轮 选工事 · R 旋转 · G 修筑 · F 拆除己方工事' : `移动准星选位置（0.5m 网格 · 邻座自动吸附）· 1-4 / [ ] / 滚轮 选蓝图 · T 阵型（当前：${this._preset().name}）· R 旋转 · G 搭建 · F 拆除`, '');
      this.sfx.play('click', { vol: 0.6 });
    } else {
      this._hideGhost(); for (const g of this.extraGhosts) g.visible = false;
      if (this._outline) this._outline.visible = false; this._focus = null;
      this.building = null;
      if (this.msgEl) this.msgEl.textContent = '';
    }
  }

  _makeGhost() {
    const bp = this._bp();
    if (this.ghostBp === bp.id && this.ghost) return;
    this._removeGhostMesh();
    if (this.mode === 'trench' && bp.kind === 'tb') this.ghost = makeStructureMesh(bp.id, this.team);
    else this.ghost = makeCoverMesh(bp.id);
    this.ghost.traverse(o => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; o.receiveShadow = false; } });
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    // v4.64：阵型预设的额外预览幽灵（最多 extraMax 件，按需显示）
    const extraMax = this._ghostExtraNeed(bp);
    for (let i = 0; i < extraMax; i++) {
      const eg = makeCoverMesh(bp.id);
      eg.traverse(o => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; o.receiveShadow = false; } });
      eg.visible = false; this.scene.add(eg); this.extraGhosts.push(eg);
    }
    this.ghostBp = bp.id;
  }

  _ghostExtraNeed(bp) { return (this.mode === 'trench' && bp && bp.kind === 'tb') ? 0 : Math.max(0, (this._preset().n || 1) - 1); }

  _removeGhostMesh() {
    if (this.ghost) {
      if (this.ghost.parent) this.ghost.parent.remove(this.ghost);
      this.ghost.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    this.ghost = null; this.ghostBp = null;
    for (const eg of this.extraGhosts) {
      if (eg.parent) eg.parent.remove(eg);
      eg.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      eg.visible = false;
    }
    this.extraGhosts = [];
  }

  _hideGhost() { if (this.ghost) this.ghost.visible = false; for (const g of this.extraGhosts) g.visible = false; }
  _setExtraGhosts(pieces, from, mat, scY = 1) {
    for (let i = 0; i < this.extraGhosts.length; i++) {
      const eg = this.extraGhosts[i], pc = pieces[i + from];
      if (!pc) { eg.visible = false; continue; }
      eg.visible = true; eg.scale.set(1, scY, 1);
      eg.position.set(pc.x, 0.02, pc.z); eg.rotation.set(0, pc.yaw, 0);
      if (mat) eg.traverse(o => { if (o.isMesh) o.material = mat; });
    }
  }

  _msg(t, cls = '') { if (this.msgEl) { this.msgEl.textContent = t; this.msgEl.className = cls; } }

  _owned(id) { return this.items && this.items.inv ? this.items.inv.count(id) : 0; }

  _refreshList() {
    const bt0 = document.getElementById('build-title');   // v4.64：标题实时显示当前阵型
    if (bt0) bt0.textContent = this.mode === 'trench' ? '🏗 修筑阵地工事 · 阵地战' : `🏗 搭建掩体 · 空地 · 阵型：${this._preset().name}（T 切换）`;
    if (!this.listEl) return;
    this._lastSel = this.sel;
    const order = this._order();
    this.listEl.innerHTML = order.map((id, i) => {
      const bp = this._bpById(id);
      let costTxt = '', ok = false;
      if (bp.kind === 'tb') {
        const have = this.player.money | 0;
        ok = have >= bp.costMoney && (!this.trench || this.trench.canAdd(this.team, bp.id));
        costTxt = `$${bp.costMoney} <em>持有 $${have}${this.trench ? ` · 己方 ${this.trench.aliveCount(this.team, bp.id)}/${(TRENCH[bp.id] && TRENCH[bp.id].limit) || 2}` : ''}</em>`;
      } else {
        const [mid, need] = bp.cost[0];
        const have = this._owned(mid);
        ok = have >= need;
        costTxt = `${MAT_NAMES[mid] || mid} ×${need} <em>持有 ${have}</em>`;
      }
      const cat = bp.kind === 'tb' ? ((bp.id === 'shop' || bp.id === 'spawn') ? 'cat-bldg' : 'cat-fort') : 'cat-cover';
      return `<div class="bp-item ${cat} ${i === this.sel ? 'on' : ''} ${ok ? '' : 'lack'}" data-i="${i}">
        <span class="bp-key">${i < 9 ? (i + 1) : '·'}</span><b>${bp.name}</b>
        <span class="bp-cost">${costTxt}</span>
        <span class="bp-hp">HP ${bp.hp} · ${bp.desc}</span></div>`;
    }).join('');
  }

  /* ───────────── 目标点 & 合法性 ───────────── */
  _aimTarget() {
    const cam = this.player.camera;
    cam.getWorldDirection(this._dir);
    const o = cam.position;
    let x = this.player.pos.x + this._dir.x * 4, z = this.player.pos.z + this._dir.z * 4, yHit = true;
    if (this._dir.y < -0.03) {
      const t = -o.y / this._dir.y;
      if (t > 0.5 && t < 14) { x = o.x + this._dir.x * t; z = o.z + this._dir.z * t; yHit = true; }
    }
    // 距离玩家太远 → 拉到 9m 内
    const dx = x - this.player.pos.x, dz = z - this.player.pos.z, dist = Math.hypot(dx, dz);
    if (dist > 9) { const k = 9 / dist; x = this.player.pos.x + dx * k; z = this.player.pos.z + dz * k; }
    return { x, z, onGround: yHit };
  }

  _aabbOf(bp, x, z, yaw) {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = c * bp.w / 2 + s * bp.d / 2, hz = s * bp.w / 2 + c * bp.d / 2;
    return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
  }

  // v2.2：多块空地（map.lots：内城废弃工地 + 外城各区空地，错落分布）—— 落在任意一块内即可搭建
  _inLot(box) {
    const lots = this.map.lots || (this.map.lot ? [this.map.lot] : []);
    for (const L of lots) {
      if (box.minX >= L.x0 + 0.15 && box.maxX <= L.x1 - 0.15 && box.minZ >= L.z0 + 0.15 && box.maxZ <= L.z1 - 0.15) return true;
    }
    return false;
  }

  _overlaps(box, h) {
    // ① 地图静态碰撞体（跳过地面薄台 maxY<=0.32）
    for (const c of this.map.colliders) {
      if (c.dyn) continue;
      if (c.maxY <= 0.32) continue;
      if (c.minY >= h) continue;
      if (box.minX < c.maxX - 0.02 && box.maxX > c.minX + 0.02 && box.minZ < c.maxZ - 0.02 && box.maxZ > c.minZ + 0.02) return true;
    }
    // ② 玩家自己 / 其他玩家 / 载具（别把掩体扣在人身上）
    const p = this.player.pos;
    if (p.x > box.minX - 0.5 && p.x < box.maxX + 0.5 && p.z > box.minZ - 0.5 && p.z < box.maxZ + 0.5) return true;
    const rm = this.player.remote;
    if (rm && rm.players) for (const rp of rm.players.values()) { const r = rp.pos || rp.root && rp.root.position; if (r && r.x > box.minX - 0.4 && r.x < box.maxX + 0.4 && r.z > box.minZ - 0.4 && r.z < box.maxZ + 0.4) return true; }
    return false;
  }

  _eval(bp, x, z, yaw, n = 1) {
    const box = this._aabbOf(bp, x, z, yaw);
    if (this.mode === 'trench') return this._evalTrench(bp, x, z, box);
    if (!this._inLot(box)) return { ok: false, why: '只能在空地（内城废弃工地或外城空地）里搭建掩体', box };
    if (this._overlaps(box, bp.h)) return { ok: false, why: '这里被挡住了，换个位置', box };
    const [mid, need] = bp.cost[0];
    const tot = need * Math.max(1, n | 0);
    if (this._owned(mid) < tot) return { ok: false, why: n > 1 ? `材料不足：${MAT_NAMES[mid] || mid} ${n} 件共需 ×${tot}（持有 ${this._owned(mid)}）` : `材料不足：${MAT_NAMES[mid] || mid} ×${tot}（持有 ${this._owned(mid)}）`, box };
    return { ok: true, why: '按 G 搭建', box };
  }

  // v2.6：阵地战 —— 只能在己方阵地光圈内搭建；指挥所周围 7m 内不放；商店 / 复活点花金币 + 数量上限 + 间距
  _evalTrench(bp, x, z, box) {
    const base = TRENCH.base[this.team];
    const R = TRENCH.r;
    const corners = [[box.minX, box.minZ], [box.maxX, box.minZ], [box.minX, box.maxZ], [box.maxX, box.maxZ]];
    if (!base || corners.some(([cx, cz]) => Math.hypot(cx - base.x, cz - base.z) > R)) return { ok: false, why: '只能在自己阵营的阵地光圈内搭建', box };
    if (Math.hypot(x - base.x, z - base.z) < 7.0) return { ok: false, why: '离指挥所太近了（指挥所周围 7m 内不能搭建）', box };   // 与服务端一致：中心距 ≥ 7m（HQ 半宽 4.2 + 建筑半宽 ≤2.8，刚好不穿插）
    if (this._overlaps(box, bp.h)) return { ok: false, why: '这里被挡住了，换个位置', box };
    if (bp.kind === 'tb') {
      if (this.player.money < bp.costMoney) return { ok: false, why: `余额不足：${bp.name} 需要 $${bp.costMoney}（持有 $${this.player.money | 0}）`, box };
      const gap = (TRENCH[bp.id] && TRENCH[bp.id].gap) || 5.5;   // v3.0：不同工事的最小间距不同（铁丝网 2.4m / 碉堡 6m）
      if (this.trench) {
        if (!this.trench.canAdd(this.team, bp.id)) return { ok: false, why: `己方最多同时存在 ${(TRENCH[bp.id] && TRENCH[bp.id].limit) || 2} 座「${bp.name}」`, box };
        if (this.trench.tooClose(x, z, gap)) return { ok: false, why: `离其他工事太近了（至少相距 ${gap}m）`, box };
      }
      return { ok: true, why: `按 G 搭建「${bp.name}」（-$${bp.costMoney}）`, box };
    }
    const [mid, need] = bp.cost[0];
    if (this._owned(mid) < need) return { ok: false, why: `材料不足：${MAT_NAMES[mid] || mid} ×${need}（持有 ${this._owned(mid)}）`, box };
    return { ok: true, why: '按 G 搭建', box };
  }

  /* ───────────── v4.63：占地轮廓（贴地矩形，绿=可放 / 红=不可放） ───────────── */
  _ensureOutline() {
    if (this._outline) return this._outline;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3));
    const m = new THREE.LineBasicMaterial({ color: 0x5dff8a, transparent: true, opacity: 0.95, depthTest: false });
    const o = new THREE.LineLoop(g, m); o.renderOrder = 3; o.visible = false; o.frustumCulled = false;
    this.scene.add(o); this._outline = o; return o;
  }

  /* ───────────── v4.63：智能吸附（0.5m 网格 + 邻近掩体端到端 / 并排对齐） ───────────── */
  _snap(bp, x, z, yaw, presetId = 'single') {
    if (this.mode === 'trench') {       // 阵地战：1/4m 轻网格（保持与其它工事的间距规则）
      return { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, yaw, txt: '网格 0.25m' };
    }
    if (presetId !== 'single') {        // v4.64：多件阵型只做网格对齐（锚点 = 阵型中心）
      return { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, yaw, txt: '阵型锚点 · 网格 0.5m' };
    }
    let best = null, bd = 1.45;
    const D = this.destruct, pieces = D ? D.pieces : null;
    if (pieces) for (const p of pieces.values()) {
      if (!p || p.destroyed || !p.cover || !p.bp) continue;
      const nbp = BLUEPRINTS[p.bp]; if (!nbp) continue;
      const dx0 = x - p.x, dz0 = z - p.z; if (dx0 * dx0 + dz0 * dz0 > 36) continue;
      const ny = p.yaw || 0;
      const ax = Math.cos(ny), az = -Math.sin(ny);      // 邻近掩体宽度方向
      const zx = Math.sin(ny), zz = Math.cos(ny);       // 邻近掩体厚度方向
      const wGap = nbp.w / 2 + bp.w / 2;                    // 接续：延宽度方向首尾相接
      const dGap = nbp.d / 2 + bp.w / 2 + 0.06;            // 并排：旋转 90° 后新件宽度落在邻座厚度方向上（不重叠）
      const cands = [
        { x: p.x + ax * wGap, z: p.z + az * wGap, yaw: ny, k: '接续' },
        { x: p.x - ax * wGap, z: p.z - az * wGap, yaw: ny, k: '接续' },
        { x: p.x + zx * dGap, z: p.z + zz * dGap, yaw: ny + Math.PI / 2, k: '并排' },
        { x: p.x - zx * dGap, z: p.z - zz * dGap, yaw: ny + Math.PI / 2, k: '并排' },
      ];
      for (const c of cands) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (d < bd) { bd = d; best = c; }
      }
    }
    if (best) {
      const ny2 = ((best.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return { x: +best.x.toFixed(2), z: +best.z.toFixed(2), yaw: +ny2.toFixed(3), txt: `已吸附：与相邻掩体${best.k}对齐` };
    }
    return { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, yaw, txt: '网格 0.5m 对齐' };
  }

  // 吸附后的目标点 + 合法性（update 与 tryPlace 共用；v4.64 支持阵型多件）
  _resolve(bp) {
    const t = this._aimTarget();
    const preset = this._preset();
    const s = this._snap(bp, t.x, t.z, this.rot, preset.id);
    const yaw = preset.id === 'single' ? s.yaw : (((this.rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const pieces = this._layout(bp, preset, s.x, s.z, yaw);
    let ev = this._eval(bp, pieces[0].x, pieces[0].z, pieces[0].yaw, pieces.length);
    if (ev.ok) for (let i = 1; i < pieces.length; i++) {
      const e2 = this._eval(bp, pieces[i].x, pieces[i].z, pieces[i].yaw, pieces.length);
      if (!e2.ok) { ev = e2; break; }
    }
    return { x: s.x, z: s.z, yaw, txt: s.txt, ev, pieces, n: pieces.length, preset };
  }

  /* ───────────── v4.63：拾取准星对准的可拆除件（掩体 / 己方阵地工事，6.5m 内） ───────────── */
  _pickPiece() {
    const D = this.destruct; if (!D) return null;
    const cam = this.player.camera; cam.getWorldDirection(this._dir);
    const o = cam.position, dx = this._dir.x, dy = this._dir.y, dz = this._dir.z;
    let best = null, bt = 1e9;
    for (const p of D.pieces.values()) {
      if (!p || p.destroyed || !p.box) continue;
      if (!p.cover) {
        if (!p.tb || p.tbKind === 'hq' || p.team !== this.team) continue;
      }
      const b = p.box;
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
      const vx = cx - o.x, vy = cy - o.y, vz = cz - o.z;
      const t = vx * dx + vy * dy + vz * dz;
      if (t < 0.2 || t > 7.0) continue;
      const l2 = vx * vx + vy * vy + vz * vz - t * t;
      const rad = Math.max(0.85, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.52);
      if (l2 > rad * rad) continue;
      if (t < bt) { bt = t; best = p; }
    }
    return best;
  }

  _tryDismantle() {
    if (!this.active || this.building) return false;
    const piece = this._pickPiece();
    if (!piece) { this._msg('准星对准 6.5m 内要拆除的掩体或己方工事，再按 F', 'bad'); this.sfx.play('deny', { vol: 0.5 }); return false; }
    const b = piece.box, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    if (piece.tb) {
      const cn = (TRENCH_BUILDS[piece.tbKind] && TRENCH_BUILDS[piece.tbKind].name) || piece.tbKind;
      if (!this.netSend) { this._msg('离线模式不能拆除阵地工事', 'bad'); return false; }
      this.netSend({ t: 'tbSell', id: piece.id });
      this._msg(`正在拆除己方「${cn}」（返还 50% 资金）…`, 'work');
      this.sfx.play('click', { vol: 0.6 });
      return true;
    }
    const bp = BLUEPRINTS[piece.bp]; if (!bp) return false;
    // 全额返还材料
    if (this.items && this.items.inv) for (const [mid, need] of (bp.cost || [])) this.items.inv.add(mid, need);
    if (this.destruct) this.destruct.destroy(piece, { remote: true, silentNet: true, dismantle: true });
    if (this.effects && this.effects.smokeCloud) { try { this.effects.smokeCloud([cx, 0.5, cz], 1.3, 3); } catch (e) {} }
    if (this.netSend) this.netSend({ t: 'unbuild', id: piece.id });
    this.sfx.play('click', { vol: 0.65 });
    this._msg(`已拆除「${bp.name}」，全额返还材料（${bp.cost.map(([m, n]) => `${MAT_NAMES[m] || m} ×${n}`).join('、')}）`, 'ok');
    this._focus = null; this._refreshList();
    return true;
  }

  /* ───────────── 主循环 ───────────── */
  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    // 死亡 / 上车 / 开菜单 → 自动退出建造模式
    if (this.active && (!this.player.alive || this.player.inVehicle || this.player.frozen)) { if (!this.building) this.toggle(false); }
    if (!this.active) return;

    // DOM 刷新（0.2s 一次）
    this._domT -= dt;
    if (this._domT <= 0) { this._domT = 0.2; this._refreshList(); }

    const bp = this._bp();
    if (this.ghostBp !== bp.id || this.extraGhosts.length !== this._ghostExtraNeed(bp)) this._makeGhost();

    // —— 施工中 ——
    if (this.building) {
      const b = this.building;
      const pd = Math.hypot(this.player.pos.x - b.px, this.player.pos.z - b.pz);
      if (!this.player.alive || pd > 0.9) {
        this.building = null; this._hideGhost(); this._msg('施工中断：移动太远了', 'bad'); return;
      }
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      const items = b.items || [{ x: b.x, z: b.z, yaw: b.yaw }];
      if (this.ghost) {
        this.ghost.visible = true;
        this.ghost.position.set(items[0].x, 0, items[0].z); this.ghost.rotation.set(0, items[0].yaw, 0);
        this.ghost.scale.set(1, Math.max(0.12, k), 1);
        this.ghost.traverse(o => { if (o.isMesh) o.material = this.ghostMatWork; });
      }
      this._setExtraGhosts(items, 1, this.ghostMatWork, Math.max(0.12, k));
      if (b.t >= b.dur) this._finish();
      return;
    }

    // —— 预览（v4.63：智能吸附 + 占地轮廓 + 拆除焦点） ——
    const res = this._resolve(bp);
    const t = { x: res.x, z: res.z, yaw: res.yaw }, ev = res.ev;
    const pcs = res.pieces || [{ x: t.x, z: t.z, yaw: t.yaw }];
    this.valid = ev.ok; this.why = ev.why; this._snapTxt = res.txt;
    this.target.x = res.x; this.target.z = res.z; this.target.yaw = res.yaw;
    if (this.ghost) {
      this.ghost.visible = true;
      this.ghost.scale.set(1, 1, 1);
      this.ghost.position.set(pcs[0].x, 0.02, pcs[0].z); this.ghost.rotation.set(0, pcs[0].yaw, 0);
      const mat = ev.ok ? this.ghostMat : this.ghostMatBad;
      this.ghost.traverse(o => { if (o.isMesh) o.material = mat; });
      this._setExtraGhosts(pcs, 1, mat, 1);
    }
    const ol = this._ensureOutline();
    ol.visible = true;
    ol.position.set(pcs[0].x, 0.07, pcs[0].z); ol.rotation.set(0, pcs[0].yaw, 0); ol.scale.set(bp.w + 0.12, 1, bp.d + 0.12);
    ol.material.color.setHex(ev.ok ? 0x5dff8a : 0xff4d4d);
    this._focusT -= dt;
    if (this._focusT <= 0) { this._focusT = 0.1; this._focus = this._pickPiece(); }
    let tail = '';
    if (this._focus) {
      const fo = this._focus;
      const fn = fo.tb ? ((TRENCH_BUILDS[fo.tbKind] && TRENCH_BUILDS[fo.tbKind].name) || fo.tbKind) : ((BLUEPRINTS[fo.bp] || {}).name || '掩体');
      tail = ` ｜ F 拆除「${fn}」${fo.tb ? '（返还 50% 资金）' : '（返还材料）'}`;
    }
    if (ev.ok) {
      const n = res.n || 1;
      const costTxt = n > 1 && bp.cost ? ` · 共消耗 ${MAT_NAMES[bp.cost[0][0]] || bp.cost[0][0]} ×${bp.cost[0][1] * n}` : '';
      const pTxt = n > 1 ? ` · 阵型「${res.preset.name}」` : '';
      this._msg(`G ${this.mode === 'trench' ? '修筑' : '搭建'}「${bp.name}」${n > 1 ? '×' + n : ''}（${res.txt}${pTxt}${costTxt}）· R 旋转 · V 退出${tail}`, 'ok');
    } else this._msg(ev.why + tail, 'bad');
  }

  /* ───────────── 按 G 开始搭建（消耗材料在完成时结算） ───────────── */
  tryPlace() {
    if (!this.active || this.building || this.cooldown > 0) return;
    const bp = this._bp();
    const res = this._resolve(bp);
    const t = { x: res.x, z: res.z, yaw: res.yaw }, ev = res.ev;
    if (!ev.ok) { this._msg(ev.why, 'bad'); this.sfx.play('deny', { vol: 0.6 }); return; }
    const items = res.pieces || [{ x: t.x, z: t.z, yaw: t.yaw }];
    const n = items.length;
    // 施工期间玩家不能移动太多，锁定以当前点为准；阵型多件施工时长随件数增加（每件 +55%）
    this.building = { t: 0, dur: (bp.buildT || 1.2) * (n > 1 ? 1 + 0.55 * (n - 1) : 1), bp, x: t.x, z: t.z, yaw: t.yaw, items, px: this.player.pos.x, pz: this.player.pos.z };
    this.sfx.play('draw', { vol: 0.7 });
    this._msg(n > 1 ? `正在修筑「${bp.name}」×${n}（${res.preset.name}）…（别走开）` : `正在修筑「${bp.name}」…（别走开）`, 'work');
  }

  _finish() {
    const b = this.building; this.building = null; this.cooldown = 0.25;
    const bp = b.bp;
    if (this.ghost) this.ghost.visible = false;
    // v2.6 / v3.0：阵地战工事 & 建筑（10 种工事 + 野战商店 + 前线复活点）—— 花金币，服务端校验 + 扣款 + 广播，客户端等 'tb add' 再真正落成
    if (bp.kind === 'tb') {
      if (!this.netSend) { this._msg('离线模式不能搭建阵地建筑', 'bad'); return; }
      this.netSend({ t: 'tb', kind: bp.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(3) });
      this.sfx.play('buy', { vol: 0.8 });
      this._msg(`正在向阵地请求修筑「${bp.name}」（-$${bp.costMoney}）…`, 'work');
      this._refreshList();
      return;
    }
    const items = b.items && b.items.length ? b.items : [{ x: b.x, z: b.z, yaw: b.yaw }];
    for (const [mid, need] of bp.cost) this.items.inv.remove(mid, need * items.length);
    const by = (this.player && this.player.id) || '';
    for (const it of items) {
      const id = 'c' + Math.random().toString(36).slice(2, 10);
      if (this.destruct) this.destruct.addCover({ id, bp: bp.id, x: it.x, z: it.z, yaw: it.yaw, by });
      if (this.netSend) this.netSend({ t: 'build', id, bp: bp.id, x: +it.x.toFixed(2), z: +it.z.toFixed(2), yaw: +it.yaw.toFixed(3) });
    }
    this.sfx.play('buy', { vol: 0.8 });
    this._msg(items.length > 1 ? `阵型「${bp.name}」×${items.length} 修筑完成！每件耐久 ${bp.hp}` : `「${bp.name}」修筑完成！耐久 ${bp.hp}`, 'ok');
    this._refreshList();
  }

  /* ───────────── v4.64：单人存档导出 / 恢复玩家自建掩体 ───────────── */
  exportBuilds() {
    const D = this.destruct; if (!D) return [];
    const out = [];
    for (const p of D.pieces.values()) {
      if (!p || p.destroyed || !p.cover || !p.bp) continue;
      out.push({ id: p.id, bp: p.bp, x: +(p.x != null ? p.x : (p.box.minX + p.box.maxX) / 2).toFixed(2), z: +(p.z != null ? p.z : (p.box.minZ + p.box.maxZ) / 2).toFixed(2), yaw: +(p.yaw || 0).toFixed(3), hp: Math.max(1, Math.round(p.hp)) });
    }
    return out;
  }
  restoreBuilds(list) {
    const D = this.destruct; if (!D) return 0;
    // 清掉现有自建掩体（切档/读档覆盖）
    for (const p of [...D.pieces.values()]) {
      if (p && p.cover && !p.destroyed) D.destroy(p, { remote: true, silentNet: true, dismantle: true });
    }
    let n = 0;
    for (const r of (list || [])) {
      if (!r || !BLUEPRINTS[r.bp] || !Number.isFinite(+r.x) || !Number.isFinite(+r.z)) continue;
      let id = String(r.id || '');   // 新 id：旧件可能仍在 pieces 表内（destroyed 标记），同 id 会被 addCover 直接返回旧件
      if (!id || (D.pieces.has(id) && D.pieces.get(id).destroyed)) id = 'c' + Math.random().toString(36).slice(2, 10);
      const piece = D.addCover({ id, bp: r.bp, x: +r.x, z: +r.z, yaw: +r.yaw || 0, by: r.by || '' }, { remote: true });
      if (piece) {
        if (piece.maxHp == null) piece.maxHp = BLUEPRINTS[r.bp].hp;
        piece.hp = Math.max(1, Math.min(piece.maxHp, Math.round(+r.hp || piece.maxHp)));
        if (piece.hp < piece.maxHp && D.applyDamageVisual) D.applyDamageVisual(piece);
        n++;
      }
    }
    return n;
  }

  /* ───────────── 联机 ───────────── */
  onNet(msg) {
    if (!msg || !msg.id || !BLUEPRINTS[msg.bp]) return;
    if (this.destruct) this.destruct.addCover({ id: String(msg.id), bp: msg.bp, x: +msg.x, z: +msg.z, yaw: +msg.yaw || 0, by: msg.by || '' }, { remote: true });
  }

  // v4.63：其他玩家拆除了掩体
  onNetRemove(msg) {
    if (!msg || !msg.id || !this.destruct) return;
    const p = this.destruct.pieces.get(String(msg.id));
    if (!p || p.destroyed) return;
    const b = p.box;
    this.destruct.destroy(p, { remote: true, silentNet: true, dismantle: true });
    if (this.effects && this.effects.smokeCloud) { try { this.effects.smokeCloud([(b.minX + b.maxX) / 2, 0.5, (b.minZ + b.maxZ) / 2], 1.2, 3); } catch (e) {} }
    if (this.hud) this.hud.notify(`${msg.byName || '玩家'} 拆除了一个掩体`, '');
  }

  applyWelcome(builds) {
    for (const b of builds || []) this.onNet(b);
  }
}