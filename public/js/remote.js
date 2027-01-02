// 远程玩家：人物模型（T/CT 配色）、快照插值与缓冲、命中盒射线检测、训练场假人
import * as THREE from 'three';
import { WEAPON_IDS, WEAPONS } from './weapons.js';
import { STATUS } from './status.js';   // v4.0：状态系统（远程人物状态粒子 / 姿态 / 单机 DoT）
import { ROLES } from './roles.js';

// v1.9：玩家名牌 = 昵称 + 职业（如「小明 · 狙击手」）
function tagName(info) {
  const r = info.role && ROLES[info.role];
  return (info.name || '玩家') + (r ? ' · ' + r.name : '');
}
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const T_COLORS = { body: 0xb3854f, pants: 0x5d4c38, vest: 0x7a5a35, head: 0x2a2622, accent: 0xffa040 };
const CT_COLORS = { body: 0x35526f, pants: 0x232f3d, vest: 0x1f2b38, head: 0xe2b48c, accent: 0x4fc3ff };
const POLICE_COLORS = { body: 0x27456f, pants: 0x16233a, vest: 0xe7c23a, head: 0xe2b48c, accent: 0x49b6ff };  // v1.4 警员：深蓝制服 + 荧光黄反光背心

function simpleMat(color, rough = 0.85, metal = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function makeTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,12,18,0.72)';
  g.beginPath(); g.roundRect(10, 12, 236, 40, 10); g.fill();
  g.strokeStyle = color; g.lineWidth = 3; g.stroke();
  g.fillStyle = color; g.font = 'bold 27px "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(name).slice(0, 10), 128, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat); s.scale.set(1.7, 0.425, 1); s.position.y = 2.22;
  return s;
}

/* ══════════════════════════════════════════════════════════════════════════════
 * v1.5 人物模型 2.0 —— 程序化 PBR 布料 / 皮肤 / 迷彩贴图 + 精细雕刻（头 / 五官 / 装备 / 手套 / 步枪）
 *   材质：Canvas 生成的编织法线感凹凸 + 颜色贴图（按队伍缓存共享，不重复建材质）
 *   几何：头部有头骨 / 下颌 / 颧骨 / 鼻 / 耳 / 眼球(眼白+虹膜+瞳孔) / 眉 / 嘴；
 *         躯干有插板背心 + MOLLE 织带 + 弹匣包 + 电台 + 背包 / 胸挂弹链 + 腰带腰包水壶；
 *         四肢有护膝(绑带) / 护肘 / 手套(掌 + 四指 + 拇指) / 战术靴(靴筒/鞋头/后跟/鞋底/鞋带) / 右腿枪套；
 *         头盔有盔沿包边 / 导轨 / NVG 底座 / 护目镜(镜片反光) / 耳机 + 麦克风杆 / 下巴带；
 *         步枪有上下机匣 / 导轨齿 / 散热护木 / 红点镜(发光镜片) / 枪灯 / 前握把 / 弹匣(加强肋) / 枪托腮托 / 后座垫。
 *   ⚠ pivot 约定保持不变（与 remote.update 的动画代码配套）：legs 髋 y=0.84、torso y=1.12、headG y=1.68、arms y=1.40。
 * ══════════════════════════════════════════════════════════════════════════════ */
const _charTex = new Map();
const _charMat = new Map();
const _hex6 = (n) => '#' + ('000000' + (n >>> 0).toString(16)).slice(-6);
function _rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function _cTex(key, size, draw, srgb = true, repeat = 1) {
  if (_charTex.has(key)) return _charTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _charTex.set(key, t); return t;
}
// 布料：颜色贴图 + 凹凸贴图（kind: weave 帆布 / camo 迷彩 / grid 防撕裂尼龙 / skin 皮肤 / leather 皮革）
function _clothMaps(key, colorHex, { kind = 'weave', weave = 6, contrast = 0.09, repeat = 3 } = {}) {
  const base = _hex6(colorHex);
  const map = _cTex('m:' + key, 256, (g, S) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    const rnd = _rng(colorHex + key.length * 7717);
    if (kind === 'camo') {
      const cols = ['#8a6a45', '#a8834f', '#6b5638', '#c2a274', '#7d6a4a'];
      for (let i = 0; i < 100; i++) { g.globalAlpha = 0.72; g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 8 + rnd() * 26, 5 + rnd() * 14, rnd() * 3.14, 0, 6.3); g.fill(); }
      g.globalAlpha = 1;
    }
    if (kind === 'skin') {
      for (let i = 0; i < 520; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,225,205,0.035)' : 'rgba(90,50,35,0.03)'; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 4, 2 + rnd() * 4); }
      for (const [x, y] of [[0.5, 0.55], [0.3, 0.6], [0.7, 0.6]]) { g.fillStyle = 'rgba(200,110,90,0.06)'; g.beginPath(); g.arc(x * S, y * S, 46, 0, 6.3); g.fill(); }
    } else if (kind === 'grid') {
      g.globalAlpha = 0.5; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
      for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(rnd() * S, rnd() * S, 32, 32); }
    }
    if (kind === 'weave' || kind === 'camo') {
      g.globalAlpha = contrast;
      for (let i = 0; i < S; i += weave) {
        g.fillStyle = (i / weave) % 2 ? '#ffffff' : '#000000'; g.fillRect(i, 0, Math.max(1, weave * 0.4), S);
        g.fillStyle = ((i / weave) % 2) ? '#000000' : '#ffffff'; g.fillRect(0, i + weave * 0.5, S, Math.max(1, weave * 0.4));
      }
      g.globalAlpha = 1;
    }
    const spN = kind === 'skin' ? S * 5 : S * 14, spA = kind === 'skin' ? 0.022 : 0.052;
    for (let i = 0; i < spN; i++) { const v = rnd() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${(spA * 0.5 + rnd() * spA)})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
  }, true, repeat);
  const bump = _cTex('n:' + key, 256, (g, S) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    if (kind === 'weave' || kind === 'camo' || kind === 'leather') {
      for (let i = 0; i < S; i += weave) {
        g.fillStyle = '#b0b0b0'; g.fillRect(i, 0, Math.max(1, weave * 0.45), S);
        g.fillStyle = '#585858'; g.fillRect(0, i + weave * 0.5, S, Math.max(1, weave * 0.45));
      }
    } else if (kind === 'grid') {
      g.strokeStyle = '#a6a6a6'; g.lineWidth = 3;
      for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
    }
    const rnd = _rng(77 + colorHex + key.length);
    for (let i = 0; i < S * 9; i++) { const v = 105 + rnd() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},0.4)`; g.fillRect(rnd() * S, rnd() * S, 2, 2); }
  }, false, repeat);
  return { map, bump };
}
function clothMat(key, colorHex, opts = {}) {
  const k = 'c:' + key;
  if (_charMat.has(k)) return _charMat.get(k);
  const { map, bump } = _clothMaps(key, colorHex, opts);
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: opts.bumpScale !== undefined ? opts.bumpScale : 0.014, roughness: opts.rough !== undefined ? opts.rough : 0.9, metalness: opts.metal !== undefined ? opts.metal : 0.0 });
  _charMat.set(k, m); return m;
}
function plainMat(key, color, rough = 0.6, metal = 0.2, extra = {}) {
  const k = 'p:' + key;
  if (_charMat.has(k)) return _charMat.get(k);
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  _charMat.set(k, m); return m;
}
function _patchMat(text, fg) {
  const k = 'patch:' + text;
  if (_charMat.has(k)) return _charMat.get(k);
  const c = document.createElement('canvas'); c.width = 160; c.height = 72;
  const g = c.getContext('2d');
  g.fillStyle = '#10151c'; g.fillRect(0, 0, 160, 72);
  g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(4, 4, 152, 64);
  g.fillStyle = fg; g.font = 'bold 34px "Microsoft YaHei", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 80, 39);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  _charMat.set(k, m); return m;
}

// v1.7：市民（NPC）配色：衬衫 / 裤子 / 头发 / 肤色 / 强调色
export const NPC_PALETTES = [
  { shirt: 0xd8dde2, pants: 0x2b3340, hair: 0x1b1512, skin: 0xc99a78, accent: 0x3e6fb0 },   // 白衬衫 + 深裤（职员）
  { shirt: 0x9db7cf, pants: 0x3a3f4a, hair: 0x2a1d15, skin: 0xd2a583, accent: 0x2f5f96 },   // 浅蓝衬衫
  { shirt: 0xb04a3c, pants: 0x2e2e33, hair: 0x120f0d, skin: 0xb98663, accent: 0xe0b431 },   // 砖红上衣
  { shirt: 0x2f6a5a, pants: 0x4a3b2c, hair: 0x3a2a1c, skin: 0xe0b491, accent: 0x63c9a8 },   // 墨绿夹克
  { shirt: 0xe0b24a, pants: 0x333840, hair: 0x4a3320, skin: 0xcf9d7c, accent: 0xd97b2a },   // 黄色工装（外卖 / 工友）
  { shirt: 0x6b5b8a, pants: 0x2a2c30, hair: 0x1a1a1e, skin: 0xd8ab8c, accent: 0xb86bff },   // 紫色卫衣（路人）
  { shirt: 0xf0f0ea, pants: 0x4f5b66, hair: 0x5a4632, skin: 0xc4906a, accent: 0x2767a8 },   // 白大褂 / 教师
  { shirt: 0x3b5776, pants: 0x23262b, hair: 0x101010, skin: 0xbf8b66, accent: 0x5fb0ff },   // 深蓝 POLO（安保）
  // v4.1：扩展到 16 套（不同店铺 / 职业更易区分）
  { shirt: 0x2f8f5a, pants: 0x2a2f36, hair: 0x161210, skin: 0xd4a07c, accent: 0x7dffb0 },   // 绿色围裙（生鲜 / 超市）
  { shirt: 0xd97a2a, pants: 0x2e3138, hair: 0x1f1a16, skin: 0xe0b08a, accent: 0xffb648 },   // 橙色工装（五金 / 快递）
  { shirt: 0x1f6fa8, pants: 0x1e242c, hair: 0x11161c, skin: 0xcfa07a, accent: 0x3ee6ff },   // 蓝制服（网咖 / 电工）
  { shirt: 0x8a2f3a, pants: 0x2a2628, hair: 0x191310, skin: 0xd0a07c, accent: 0xff5a6a },   // 枣红围裙（餐饮）
  { shirt: 0x6a7a3a, pants: 0x2e3226, hair: 0x201810, skin: 0xc9946c, accent: 0xc8e070 },   // 军绿（军供 / 士兵）
  { shirt: 0x0f766e, pants: 0x2a3238, hair: 0x1a1512, skin: 0xd8ae88, accent: 0x5fffd0 },   // 青绿（药房 / 医护）
  { shirt: 0x7a5a3a, pants: 0x3a3630, hair: 0x241a12, skin: 0xc08a62, accent: 0xe8c080 },   // 卡其（书店 / 渔民）
  { shirt: 0xe8e2d8, pants: 0x404a55, hair: 0x3a2a1a, skin: 0xe4b894, accent: 0xffd27a },   // 米白（厨师 / 医生）
];

/* v4.1：解析 NPC 造型串 'civilian{idx}' 或 'civilian{idx}-u{HEX}'（制服色） */
function _npcInfo(style) {
  const idx = (parseInt(style.slice(8), 10) || 0) % 24;   // v4.20：NPC 造型扩到 24 套
  const m = /-u([0-9a-fA-F]{6})/.exec(style);
  const c = /-r([a-z]+)/.exec(style);
  return { idx, uni: m ? parseInt(m[1], 16) : null, cat: c ? c[1] : null };
}

// ══════════════════ v3.4：人物变体表（多套造型）══════════════════
// T（恐怖分子）5 套：t_hair / t_cap / t_beanie 三套「不戴头盔」（只露头发 / 棒球帽 / 冷帽），t_band 红头巾+面罩，t_shemagh 格纹头巾+墨镜
// CT（反恐精英）4 套：ct_helmet 战术头盔，ct_balaclava 头盔+巴拉克拉法面罩，ct_cap 棒球帽+耳机（不戴头盔），ct_beanie 冷帽+护目镜（不戴头盔）
// 警员 2 套：cop_hat 大檐帽+墨镜，cop_bare 大檐帽+胡须
// v4.20：T 8 套 / CT 8 套（原 5 / 4），NPC 平民 24 套（原 16）
export const CHAR_VARIANTS = {
  T:  ['t_hair', 't_cap', 't_band', 't_beanie', 't_shemagh', 't_buzz', 't_glasses', 't_cap_green'],
  CT: ['ct_helmet', 'ct_balaclava', 'ct_cap', 'ct_beanie', 'ct_helmet_v', 'ct_shemagh', 'ct_bandana', 'ct_beanie_d'],
};
export const VARIANT_DEFS = {
  t_hair:    { label: '红头带·短乱发（不戴头盔）', head: 'none',    hair: 'messy', hairCol: 0x19130f, beard: 'full', headband: 0xb23a2c, skin: 0xc08a62, shirt: 0xa9845a, pants: 0x56483a, shortSleeve: true, build: 1.0 },
  t_cap:     { label: '棒球帽·墨镜（不戴头盔）',   head: 'cap',     capCol: 0x24262b, hair: 'short', hairCol: 0x1b1512, beard: 'short', sunglasses: true, skin: 0xb98259, shirt: 0x56514b, pants: 0x3b3833, build: 1.02 },
  t_band:    { label: '红头巾 + 面罩',             head: 'bandana', mask: true, hair: 'short', hairCol: 0x1c1613, skin: 0xc4906a, shirt: 0xb3854f, pants: 0x5d4c38, build: 1.0 },
  t_beanie:  { label: '冷帽 + 围脖（不戴头盔）',   head: 'beanie',  beanieCol: 0x2f3338, hair: 'short', hairCol: 0x1a1512, beard: 'stubble', scarf: 0x9c8a6c, skin: 0xc9956d, shirt: 0x6f6a4e, pants: 0x4a4436, build: 0.99 },
  t_shemagh: { label: '格纹头巾 + 墨镜',           head: 'shemagh', hair: 'short', beard: 'short', sunglasses: true, scarf: 0xa8372c, skin: 0xb47e56, shirt: 0xb7a685, pants: 0x5a4a38, build: 1.0 },
  ct_helmet:    { label: '战术头盔 + 护目镜 + 耳机', head: 'helmet', goggles: true, headset: true, hair: 'short', skin: 0xe2b48c, build: 1.0 },
  ct_balaclava: { label: '头盔 + 巴拉克拉法面罩',   head: 'helmet', balaclava: true, gogglesUp: true, headset: true, skin: 0xe2b48c, build: 1.0 },
  ct_cap:       { label: '棒球帽 + 耳机（不戴头盔）', head: 'cap', capCol: 0x1e2c40, hair: 'short', beard: 'short', sunglasses: true, headset: true, skin: 0xe0b086, build: 1.01 },
  ct_beanie:    { label: '冷帽 + 护目镜（不戴头盔）', head: 'beanie', beanieCol: 0x1c242f, goggles: true, scarf: 0x232d3a, hair: 'short', skin: 0xe2b48c, build: 1.0 },
  cop_hat:  { label: '警员 · 大檐帽 + 墨镜', head: 'pcap', sunglasses: true, hair: 'short', skin: 0xe2b48c, build: 1.0 },
  cop_bare: { label: '警员 · 大檐帽 + 胡须', head: 'pcap', mustache: true, beard: 'stubble', hair: 'short', skin: 0xd9a67f, build: 1.0 },
  // v4.20 新增 3 套 T + 4 套 CT
  t_buzz:      { label: '寸头 · 墨镜 · 短袖背心', head: 'none', hair: 'buzz', hairCol: 0x120e0b, beard: 'stubble', sunglasses: true, skin: 0xa8734b, shirt: 0x4b5a3c, pants: 0x4a4034, shortSleeve: true, build: 1.04 },
  t_glasses:   { label: '短发 · 眼镜 · 格纹衬衫', head: 'none', hair: 'short', hairCol: 0x241a12, glasses: true, beard: 'short', skin: 0xd0a078, shirt: 0x8a5a3a, pants: 0x3c3a40, build: 1.0 },
  t_cap_green: { label: '军绿棒球帽 · 络腮胡', head: 'cap', capCol: 0x3c4a2c, hair: 'short', hairCol: 0x1a1410, beard: 'full', skin: 0xbb855c, shirt: 0x6e6248, pants: 0x4a4234, build: 1.03 },
  ct_helmet_v:  { label: '战术头盔 · 护目镜翻起 · 胡须', head: 'helmet', gogglesUp: true, headset: true, beard: 'short', hair: 'short', skin: 0xd8a67c, build: 1.02 },
  ct_shemagh:   { label: '沙色头巾 · 战术耳机', head: 'shemagh', headset: true, scarf: 0x7a6a4a, hair: 'short', hairCol: 0x201812, skin: 0xdcae84, shirt: 0x5a5f4a, pants: 0x3a3d34, build: 0.99 },
  ct_bandana:   { label: '战术头巾 + 面罩 · 耳机', head: 'bandana', mask: true, headset: true, hair: 'short', hairCol: 0x1c1612, skin: 0xdcb088, shirt: 0x4c5342, pants: 0x34372f, build: 1.01 },
  ct_beanie_d:  { label: '冷帽 · 墨镜 · 耳机（不戴头盔）', head: 'beanie', beanieCol: 0x3a2f26, sunglasses: true, headset: true, hair: 'short', hairCol: 0x1a1512, skin: 0xd9a87e, shirt: 0x2c3440, pants: 0x2a2d33, build: 1.03 },
};
const _NPC_STYLES = [
  { hair: 'short', glasses: true, build: 0.98 },
  { hair: 'long', build: 0.93 },
  { hair: 'bun', beard: 'stubble', build: 1.0 },
  { hair: 'short', capCol: 0x2f6a5a, build: 1.0 },
  { hair: 'short', capCol: 0xd9a531, mustache: true, build: 1.02 },
  { hair: 'ponytail', glasses: true, build: 0.93 },
  { hair: 'long', beard: 'full', build: 1.0 },
  { hair: 'buzz', beard: 'short', build: 1.04 },
  // v4.1：补充 8 套（帽子 / 围裙系 / 眼镜 / 发型 / 体型差异）
  { hair: 'bun', glasses: true, build: 0.95 },
  { hair: 'short', capCol: 0x7a3a2a, beard: 'stubble', build: 1.03 },
  { hair: 'messy', build: 0.92 },
  { hair: 'short', mustache: true, build: 0.99 },
  { hair: 'long', glasses: true, build: 0.97 },
  { hair: 'buzz', build: 1.05 },
  { hair: 'messy', capCol: 0x2a4a6a, build: 0.94 },
  { hair: 'short', beard: 'full', glasses: true, build: 1.01 },
  // v4.20：再补 8 套（体型 / 长发 / 胡型 / 帽子颜色各异）
  { hair: 'long', build: 1.02, beard: 'stubble' },
  { hair: 'bun', capCol: 0x8a3d4a, glasses: true, build: 0.92 },
  { hair: 'buzz', mustache: true, build: 1.06 },
  { hair: 'messy', glasses: true, build: 0.96 },
  { hair: 'ponytail', capCol: 0x3b5a7a, build: 0.94 },
  { hair: 'short', beard: 'full', build: 1.03 },
  { hair: 'long', glasses: true, mustache: true, build: 0.9 },
  { hair: 'bun', build: 1.0, beard: 'short' },
];
function _hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
// 按「名字」哈希选造型：同一名字在所有客户端看到的造型一致；换名字就换一套
export function pickVariant(team, info = {}) {
  const nm = String(info.name || info.id || 'player');
  if (info.cop) return (_hashStr(nm + '|cop') % 3 === 0) ? 'cop_bare' : 'cop_hat';
  const arr = team === 'T' ? CHAR_VARIANTS.T : CHAR_VARIANTS.CT;
  return arr[_hashStr(nm) % arr.length];
}
function _resolveV(team, style, vkey) {
  const isCop = style === 'police';
  const isNpc = typeof style === 'string' && style.indexOf('civilian') === 0;
  if (isNpc) { const { idx, uni, cat } = _npcInfo(style); return { key: 'npc' + idx + (uni ? 'u' + uni.toString(16) : '') + (cat ? 'r' + cat : ''), head: 'none', isNpc: true, idx, cat, shortSleeve: cat === 'fitness', ..._NPC_STYLES[idx] }; }
  if (isCop) { const k = vkey === 'cop_bare' ? 'cop_bare' : 'cop_hat'; return { key: k, ...VARIANT_DEFS[k], isCop: true }; }
  const k = (vkey && VARIANT_DEFS[vkey]) ? vkey : (team === 'T' ? 't_hair' : 'ct_helmet');
  return { key: k, ...VARIANT_DEFS[k] };
}
function _shade(hex, f) {
  const r = Math.min(255, ((hex >> 16) & 255) * f | 0), g = Math.min(255, ((hex >> 8) & 255) * f | 0), b = Math.min(255, (hex & 255) * f | 0);
  return (r << 16) | (g << 8) | b;
}
// 阿拉伯格纹头巾（红白格 + 织线 + 暗点）
function _checkMat(key) {
  const k = 'chk:' + key;
  if (_charMat.has(k)) return _charMat.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ddd2bb'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#9e2f27';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) g.fillRect(i * 32, j * 32, 32, 32);
  g.fillStyle = 'rgba(255,244,228,0.55)';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 1) { g.fillRect(i * 32 + 13, j * 32 + 13, 6, 6); g.fillRect(i * 32 + 6, j * 32 + 6, 3, 3); }
  g.fillStyle = 'rgba(22,12,10,0.45)';
  for (let i = 0; i < 8; i++) { g.fillRect(i * 16, 0, 2, 128); g.fillRect(0, i * 16, 128, 2); }
  g.fillStyle = 'rgba(255,250,240,0.10)';
  for (let i = 0; i < 300; i++) g.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 2.2); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.94, bumpMap: t, bumpScale: 0.012 });
  _charMat.set(k, m); return m;
}

// 每个队伍 / 造型一套共享材质（key 含变体，避免不同造型串材质）
function _charMats(team, style, V) {
  const vkey = V ? V.key : '';
  const key = team + '|' + (style || '') + '|' + vkey;
  if (_charMat.has('SET:' + key)) return _charMat.get('SET:' + key);
  const isCop = style === 'police', isT = team === 'T';
  const isNpc = typeof style === 'string' && style.indexOf('civilian') === 0;
  const _NI = isNpc ? _npcInfo(style) : null;
  const PAL = isNpc ? NPC_PALETTES[_NI.idx % NPC_PALETTES.length] : null;
  const C = isCop ? POLICE_COLORS : (isT ? T_COLORS : CT_COLORS);
  // v4.1：NPC 布料/纯色材质按「颜色 + 类型」共享缓存（不再按每个 NPC 的 style/uniform 串重复生成 256² 贴图，避免内存暴涨）
  const F = (k, col, o) => isNpc
    ? clothMat('npcm:' + k + ':' + col + ':' + (o ? [o.kind || '', o.weave || '', o.repeat || '', o.contrast || '', o.rough || '', o.bumpScale || ''].join('_') : ''), col, o)
    : clothMat(key + ':' + k, col, o);
  const PK = (k, col) => isNpc ? ('npcm:' + k + ':' + col) : (key + ':' + k);
  const D = V || {};
  const skinHex = isNpc ? PAL.skin : (D.skin !== undefined ? D.skin : (isT ? 0xc4906a : C.head));
  const shirtHex = isNpc ? (PAL && _NI.uni !== null ? _NI.uni : PAL.shirt) : (D.shirt !== undefined ? D.shirt : (isT ? 0xb3854f : C.body));
  const pantsHex = isNpc ? PAL.pants : (D.pants !== undefined ? D.pants : (isT ? 0x5d4c38 : C.pants));
  const plainTee = isT && D.shirt !== undefined;     // T 的非迷彩上衣（纯色衬衫 / 夹克）
  const hairHex = isNpc ? PAL.hair : (D.hairCol !== undefined ? D.hairCol : 0x1c1613);
  const lipHex = (Math.min(255, ((skinHex >> 16) & 255) * 0.82 + 6) << 16) | (Math.min(255, ((skinHex >> 8) & 255) * 0.68 + 2) << 8) | Math.min(255, ((skinHex & 255) * 0.66 + 2) | 0);   // v4.5：唇色更接近肤色（原来口红感过重）
  const M = {
    uniM:   isNpc ? F('uni', shirtHex, { kind: 'weave', weave: 5, contrast: 0.06, repeat: 3, rough: 0.84 })
                : isT ? (plainTee ? F('uni', shirtHex, { kind: 'weave', weave: 4, contrast: 0.1, repeat: 4, rough: 0.9 })
                                  : F('uni', shirtHex, { kind: 'camo', weave: 8, contrast: 0.05, repeat: 2 }))
                : F('uni', shirtHex, { kind: 'weave', weave: 5, contrast: 0.08, repeat: 3, rough: 0.86 }),
    pantsM: isNpc ? F('pants', pantsHex, { kind: 'weave', weave: 5, contrast: 0.07, repeat: 3, rough: 0.86 })
                : isT ? F('pants', pantsHex, { kind: plainTee ? 'weave' : 'camo', weave: 8, contrast: 0.05, repeat: 2 })
                : F('pants', pantsHex, { kind: 'weave', weave: 5, contrast: 0.08, repeat: 3 }),
    vestM:  isCop ? F('vest', 0xd8b030, { kind: 'grid', weave: 4, repeat: 2, rough: 0.72 })
                  : (isT ? F('vest', 0x7a5a35, { kind: 'weave', weave: 6, contrast: 0.08, repeat: 2 })
                         : F('vest', 0x1f2b38, { kind: 'grid', weave: 4, repeat: 2, rough: 0.8 })),
    pouchM: isCop ? F('pouch', 0xc9a52e, { kind: 'grid', weave: 4, repeat: 2, rough: 0.78 })
                  : (isT ? F('pouch', 0x6a4d2c, { kind: 'weave', weave: 6, contrast: 0.08, repeat: 2 })
                         : F('pouch', 0x161f29, { kind: 'grid', weave: 4, repeat: 2, rough: 0.82 })),
    beltM: isCop ? F('beltp', 0x1a2534, { kind: 'grid', weave: 4, repeat: 2, rough: 0.82 }) : null,
    gloveM: isT ? F('glove', 0x8a6f4a, { kind: 'leather', weave: 5, repeat: 2, rough: 0.78 })
                : F('glove', isCop ? 0x12161d : 0x22262c, { kind: 'leather', weave: 5, repeat: 2, rough: 0.74 }),
    bootM:  F('boot', 0x1a191b, { kind: 'leather', weave: 4, repeat: 2, rough: 0.52, bumpScale: 0.02 }),
    soleM:  plainMat(PK('sole', 0x0c0d0f), 0x0c0d0f, 0.96, 0.0),
    strapM: F('strap', isT ? 0x3f3222 : 0x15181d, { kind: 'weave', weave: 4, contrast: 0.12, repeat: 3, rough: 0.86 }),
    rubberM: plainMat(PK('rubber', 0x121418), 0x121418, 0.7, 0.1),
    skinM:  F('skin', skinHex, { kind: 'skin', weave: 6, repeat: 2, rough: 0.56, bumpScale: 0.004 }),
    skinShadeM: F('skinS', _shade(skinHex, 0.72), { kind: 'skin', weave: 6, repeat: 2, rough: 0.66, bumpScale: 0.003 }),
    helmM:  isCop ? F('cap', 0x1b3457, { kind: 'weave', weave: 4, repeat: 2, rough: 0.7 })
                  : (isT ? F('wrap', 0xa83a2c, { kind: 'weave', weave: 6, contrast: 0.09, repeat: 3, rough: 0.92 })
                         : F('helm', 0x2a3644, { kind: 'grid', weave: 4, repeat: 2, rough: 0.66 })),
    maskM:  F('mask', (D.balaclava ? 0x15161a : 0x232120), { kind: 'weave', weave: 6, contrast: 0.07, repeat: 3, rough: 0.93 }),
    hairM:  plainMat(PK('hair', hairHex), hairHex, 0.88, 0.0),
    beardM: F('beard', isNpc ? PAL.hair : (D.hairCol !== undefined ? D.hairCol : 0x1d1612), { kind: 'weave', weave: 3, contrast: 0.11, repeat: 3, rough: 0.96 }),
    capM:   F('capcloth', D.capCol !== undefined ? D.capCol : 0x24262b, { kind: 'weave', weave: 5, contrast: 0.08, repeat: 3, rough: 0.8 }),
    beanieM: F('beanie', D.beanieCol !== undefined ? D.beanieCol : 0x2c3036, { kind: 'weave', weave: 2, contrast: 0.26, repeat: 8, rough: 0.96 }),
    scarfM: F('scarf', D.scarf !== undefined ? D.scarf : 0x8f8068, { kind: 'weave', weave: 3, contrast: 0.14, repeat: 5, rough: 0.93 }),
    headbandM: F('hband', D.headband !== undefined ? D.headband : 0xb23a2c, { kind: 'weave', weave: 4, contrast: 0.1, repeat: 4, rough: 0.9 }),
    shemaghM: _checkMat('shemagh'),
    gunM:   plainMat('gun:steel', 0x23262b, 0.42, 0.85),
    gunM2:  plainMat(isT ? 'gun:tan' : 'gun:poly', isT ? 0x5a4a36 : 0x1a1c20, 0.72, 0.25),
    steelM: plainMat('gun:bright', 0xb8c0c9, 0.24, 1.0),
    brassM: plainMat('gun:brass', 0xd7a43a, 0.3, 1.0),
    lensM:  plainMat('lens', 0x0b1a2a, 0.06, 0.55, { emissive: 0x1d4a75, emissiveIntensity: 0.55 }),
    darkLensM: plainMat('lens:dark', 0x05070a, 0.05, 0.7, { emissive: 0x0a1622, emissiveIntensity: 0.3 }),
    accentM: plainMat(PK('accent', isNpc ? PAL.accent : C.accent), isNpc ? PAL.accent : C.accent, 0.5, 0.2, { emissive: isNpc ? PAL.accent : C.accent, emissiveIntensity: isNpc ? 0.12 : 0.55 }),
    goldM:  plainMat('gold', 0xe7c23a, 0.28, 0.95, { emissive: 0x6b4f0a, emissiveIntensity: 0.35 }),
    eyeM:   plainMat('eyeWhite', 0xe9e5df, 0.25, 0.0),
    irisM:  plainMat(isT || isNpc ? 'iris:brown' : 'iris:blue', isT || isNpc ? 0x3a2415 : 0x2c4a63, 0.22, 0.1),
    pupilM: plainMat('pupil', 0x050505, 0.2, 0.0),
    glintM: plainMat('glint', 0xffffff, 0.1, 0.0, { emissive: 0xffffff, emissiveIntensity: 0.55 }),
    nostrilM: plainMat('nostril', 0x3a2018, 0.92, 0.0),
    mouthM: plainMat('mouthline', 0x3a1a16, 0.86, 0.0),
    browM:  plainMat(PK('brow', hairHex), hairHex, 0.9, 0.0),
    lipM:   plainMat(PK('lip', lipHex), lipHex, 0.6, 0.0),
    patchM: _patchMat(isNpc ? '访客' : (isCop ? '警察' : (isT ? 'T' : 'CT')), isNpc ? '#d8dde2' : (isCop ? '#7ab8ff' : (isT ? '#ffa040' : '#6fd3ff'))),
  };
  _charMat.set('SET:' + key, M); return M;
}

/* ───────────── v3.4 写实头雕：发型 / 胡须 / 墨镜 / 头部装备 组件（v4.5 起全部按新头骨尺寸 0.95/1.05 重排） ───────────── */
// 头骨轮廓（与 _buildHeadG 共用）：[半径, y]，按 y 升序；实际网格 scale=(0.95, 1, 1.05)、z 偏移 0.008
const _SK = [[0.0006, -0.108], [0.026, -0.104], [0.046, -0.094], [0.060, -0.078], [0.074, -0.055], [0.084, -0.028], [0.093, 0.008], [0.100, 0.045], [0.100, 0.085], [0.091, 0.120], [0.070, 0.145], [0.042, 0.160], [0.0006, 0.168]];
const _SKX = 0.95, _SKZ = 1.05, _SKZ0 = 0.008;
function _skR(y) {
  let i = 0; while (i < _SK.length - 2 && _SK[i + 1][1] < y) i++;
  const [r0, y0] = _SK[i], [r1, y1] = _SK[i + 1]; const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
  return r0 + (r1 - r0) * t;
}
// 面部前表面 z（x,y 处）：给五官定位用
function _smoothPts(pts, per = 3) {   // Catmull-Rom 重采样：把 13 个折线点变成 ~40 点平滑轮廓，消除 Lathe 的竖向棱面
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([Math.max(0.0006, f(p0[0], p1[0], p2[0], p3[0])), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]); return out;
}
function _faceZ(x, y) { const r = _skR(y); const xx = Math.min(Math.abs(x) / _SKX, r * 0.985); return _SKZ0 - _SKZ * Math.sqrt(Math.max(0, r * r - xx * xx)); }

function _buildHair(headG, style, mat, add, RB) {
  if (!style || style === 'bald') return;
  const capMesh = (r, th, y, sx, sy, sz, z = 0.008) => add(headG, new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, Math.PI * th), mat, 0, y, z).scale.set(sx, sy, sz);
  if (style === 'buzz') {
    capMesh(0.1065, 0.45, 0.050, 0.945, 1.04, 1.02);
    for (const sx of [-1, 1]) add(headG, RB(0.012, 0.032, 0.024, 0.005), mat, sx * 0.091, 0.022, -0.026);
    return;
  }
  // short / messy / long / bun / ponytail 都有这一层短发底
  capMesh(0.118, 0.52, 0.050, 0.93, 1.05, 1.02);
  add(headG, new THREE.SphereGeometry(0.090, 18, 12), mat, 0, 0.016, 0.046).scale.set(0.96, 0.95, 0.82);
  add(headG, new THREE.SphereGeometry(0.036, 16, 10), mat, 0.004, 0.082, -0.079, 0.30, 0, 0.10).scale.set(2.0, 0.42, 0.45);   // 偏分刘海片（贴额）
  if (style === 'messy') {
    const tufts = [[-0.024, 0.150, -0.036, 0.016], [0.026, 0.154, -0.026, 0.017], [-0.006, 0.158, 0.004, 0.017], [0.030, 0.146, 0.022, 0.016], [-0.034, 0.140, 0.014, 0.016]];
    for (const [x, y, z, r] of tufts) add(headG, new THREE.SphereGeometry(r, 12, 8), mat, x, y, z).scale.set(1.1, 0.5, 1.1);
  } else if (style === 'long') {
    add(headG, RB(0.158, 0.21, 0.048, 0.022), mat, 0, -0.048, 0.078, 0.07, 0, 0);
    for (const sx of [-1, 1]) { add(headG, RB(0.028, 0.165, 0.046, 0.013), mat, sx * 0.086, -0.038, 0.022, 0, 0, sx * 0.05); add(headG, RB(0.058, 0.05, 0.042, 0.018), mat, sx * 0.045, 0.088, -0.074, 0.45, 0, -sx * 0.2); }
  } else if (style === 'bun') {
    add(headG, new THREE.SphereGeometry(0.044, 14, 10), mat, 0, 0.100, 0.098);
    add(headG, new THREE.TorusGeometry(0.031, 0.007, 6, 14), mmTie(), 0, 0.082, 0.084, 0.5, 0, 0);
  } else if (style === 'ponytail') {
    add(headG, RB(0.054, 0.20, 0.05, 0.022), mat, 0, -0.072, 0.106, -0.14, 0, 0);
    add(headG, new THREE.TorusGeometry(0.028, 0.008, 6, 14), mmTie(), 0, 0.030, 0.100, 0.25, 0, 0);
  }
}
let _tieMatCache = null;
function mmTie() { return _tieMatCache || (_tieMatCache = new THREE.MeshStandardMaterial({ color: 0xc23a2e, roughness: 0.6 })); }

function _buildBeard(headG, kind, mat, add, RB) {
  if (!kind) return;
  const full = kind === 'full';
  /* v4.5：胡须贴下颌曲面建模（前 115° 的 Lathe 壳体 + 两颊贴片 + 唇髭），上缘停在下唇下方，绝不遮嘴。
     不再用整颗大球/大圆角块 —— 那会变成漂浮在脸颊上的一排黑色长条。 */
  // v4.5b：胡须轮廓直接由头骨轮廓 _skR(y) 外扩 4mm 生成，紧贴下颌不再变成「围脖」；上缘止于下唇下方
  const yTop = full ? -0.061 : -0.070, yBot = full ? -0.119 : -0.116;
  const pts = [[0.0006, yBot]];
  for (let y = yBot; y <= yTop + 1e-6; y += 0.008) pts.push([_skR(y) + 0.0042, Math.min(y, yTop)]);
  pts.push([_skR(yTop) + 0.0028, yTop + 0.004]);
  add(headG, _latheGeo('beard|' + (full ? 'full' : 'short'), pts, 26, Math.PI * 0.58, Math.PI * 0.84), mat, 0, 0, 0.008).scale.set(0.95, 1.0, 1.05);
  // 鬓角 / 两颊胡须贴片（贴住颧骨外侧曲面，薄薄一层）
  // 鬓角（沿颞部贴片，细长一条，不再用圆片）
  for (const sx of [-1, 1]) add(headG, RB(0.010, full ? 0.062 : 0.044, 0.026, 0.004), mat, sx * 0.0855, full ? 0.004 : -0.012, 0.004, 0, 0, sx * -0.10);
  // 唇髭：左右两撇斜向下
  for (const sx of [-1, 1]) add(headG, new THREE.CapsuleGeometry(0.0038, 0.015, 4, 8), mat, sx * 0.012, full ? -0.042 : -0.043, _faceZ(0.012, -0.042) - 0.002, 0, sx * -0.28, Math.PI / 2 - sx * 0.26);
  if (full) add(headG, RB(0.016, 0.007, 0.009, 0.003), mat, 0, -0.0615, _faceZ(0, -0.0615) - 0.0005, 0.12, 0, 0);
}

function _buildShades(headG, add, RB, lensMat, frameMat) {
  // v4.5：镜框/镜片按面部前表面（眼位 z≈-0.085）贴合
  for (const sx of [-1, 1]) {
    add(headG, RB(0.054, 0.040, 0.022, 0.010), frameMat, sx * 0.043, 0.021, _faceZ(0.043, 0.021) - 0.0085);
    add(headG, RB(0.044, 0.028, 0.011, 0.008), lensMat, sx * 0.043, 0.022, _faceZ(0.043, 0.022) - 0.0195);
    add(headG, RB(0.007, 0.009, 0.105, 0.003), frameMat, sx * 0.0885, 0.027, -0.034, 0, sx * 0.12, 0);
  }
  add(headG, RB(0.024, 0.009, 0.011, 0.0035), frameMat, 0, 0.029, _faceZ(0, 0.029) - 0.016);
}

function _buildHeadset(headG, add, RB, rubberM, accentM) {
  for (const sx of [-1, 1]) {
    add(headG, new THREE.CylinderGeometry(0.030, 0.030, 0.028, 18), rubberM, sx * 0.100, 0.004, 0.012, 0, 0, Math.PI / 2);
    add(headG, new THREE.CylinderGeometry(0.018, 0.018, 0.034, 16), accentM, sx * 0.103, 0.004, 0.012, 0, 0, Math.PI / 2);
  }
  add(headG, new THREE.TorusGeometry(0.106, 0.007, 6, 22, Math.PI), rubberM, 0, 0.052, 0.010, 0, 0, 0).scale.set(1.0, 0.95, 1.05);
  add(headG, new THREE.CylinderGeometry(0.005, 0.005, 0.115, 6), rubberM, -0.090, -0.045, -0.058, 0.95, 0, 0.55);
  add(headG, new THREE.SphereGeometry(0.014, 8, 6), rubberM, -0.064, -0.074, -0.104);
}

/* ══════════════ v4.2：NPC 自然姿态 + 职业道具 + 职业帽饰 ══════════════ */
/* ══════════════ v4.57：市民外观 3.0 —— 街头便装层（帽饰 / 口罩 / 耳机 / 围巾 / 背包 / 斜挎包 / 托特包 / 挂伞 / 腰包） ══════════════ */
const _CW_BAG = [0x2f4a6a, 0x8a2f3a, 0x2f6a4a, 0xb07a2a, 0x4a4a55, 0x6a3a7a, 0x1f6f7a, 0x7a4a32, 0x3a3d42, 0xa85a2a];
const _CW_HAT = [0xd9c49a, 0x3a4a5e, 0x8a3d3a, 0x2f5a4a, 0xcaa15a, 0x444a55, 0x6a4a32, 0xa8322a, 0x2f6a8a, 0xe6e2d6];
const _CW_MASK = [0xe8eef4, 0x9fd0e8, 0x262a30, 0xf0d0d4, 0x3a7a5a];
const _CW_SCARF = [0xc23a2e, 0x3b5a7a, 0xd8b24a, 0x6a7a3a, 0x8a3d7a, 0xe8e2d8, 0x2f8a8a];

function _cwMat(prefix, hex, weave = 5, rough = 0.86) {
  return clothMat('cwh:' + prefix + ':' + hex.toString(16), hex, { kind: 'weave', weave, contrast: 0.07, repeat: 3, rough });
}

// 头部便装层：渔夫帽 / 空顶遮阳帽 / 贝雷帽 / 针织毛线帽 / 口罩 / 头戴式耳机 / 围巾（乘在 _buildHeadG 的头部坐标系里，脸部朝 -z）
function _citizenWardrobeHead(headG, o) {
  const { add, RB, V, cat, idx, hash, hasHeadgear } = o;
  if (!headG) return;
  const H = hash >>> 0;
  const faceZ = _faceZ;
  const hair = V.hair || 'short';
  const canHat = !hasHeadgear;
  const ht = H % 16;
  const tag = (c0, name) => { for (let i = c0; i < headG.children.length; i++) headG.children[i].userData.cw = name; };
  let c0 = headG.children.length;
  if (canHat && ht < 5 && hair !== 'bun') {
    // 渔夫帽（软帽冠 + 一圈下垂宽帽檐 + 帽带）
    const c = _CW_HAT[(H >>> 3) % _CW_HAT.length], hm = _cwMat('bucket', c);
    add(headG, new THREE.SphereGeometry(0.120, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), hm, 0, 0.058, 0.010).scale.set(0.98, 0.92, 1.04);
    add(headG, new THREE.CylinderGeometry(0.176, 0.208, 0.024, 26, 1, true), hm, 0, 0.048, 0.010, 0.10, 0, 0).scale.set(1, 1, 1.04);
    add(headG, new THREE.TorusGeometry(0.118, 0.012, 6, 24), _cwMat('bucketband', c), 0, 0.062, 0.010, Math.PI / 2, 0, 0).scale.set(0.98, 1.0, 1.04);
    add(headG, new THREE.SphereGeometry(0.012, 8, 6), _shadeMat(hm, 0.75), 0, 0.176, 0.010);
    tag(c0, 'hat:bucket'); c0 = headG.children.length;
  } else if (canHat && ht < 8) {
    // 空顶遮阳帽（发箍一圈 + 前伸帽舌 + 后部遮阳帘）
    const c = _CW_HAT[(H >>> 5) % _CW_HAT.length], hm = _cwMat('visor', c);
    add(headG, new THREE.TorusGeometry(0.104, 0.017, 8, 26), hm, 0, 0.080, 0.010, Math.PI / 2 + 0.06, 0, 0).scale.set(0.97, 1.0, 1.04);
    add(headG, RB(0.158, 0.014, 0.108, 0.015, 3), hm, 0, 0.090, -0.100, 0.22, 0, 0);
    add(headG, RB(0.14, 0.012, 0.06, 0.01), _shadeMat(hm, 0.84), 0, 0.076, 0.098, -0.3, 0, 0);
    tag(c0, 'hat:visor'); c0 = headG.children.length;
  } else if (canHat && ht < 11 && hair !== 'ponytail') {
    // 贝雷帽（歪戴扁帽 + 帽蒂 + 帽箍）
    const c = _CW_HAT[(H >>> 7) % _CW_HAT.length], hm = _cwMat('beret', c);
    add(headG, new THREE.SphereGeometry(0.130, 24, 12), hm, 0.012, 0.112, 0.012, 0, 0, -0.22).scale.set(0.96, 0.40, 1.02);
    add(headG, new THREE.CylinderGeometry(0.007, 0.010, 0.032, 8), _shadeMat(hm, 0.72), 0.012, 0.168, 0.012);
    add(headG, new THREE.TorusGeometry(0.106, 0.011, 6, 24), _shadeMat(hm, 0.82), 0, 0.086, 0.010, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.04);
    tag(c0, 'hat:beret'); c0 = headG.children.length;
  } else if (canHat && ht < 14 && (hair === 'short' || hair === 'buzz' || hair === 'messy')) {
    // 针织毛线帽（帽体 + 翻边 + 顶球）
    const c = _CW_HAT[(H >>> 9) % _CW_HAT.length], hm = _cwMat('knit', c, 4, 0.94);
    add(headG, new THREE.SphereGeometry(0.121, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), hm, 0, 0.052, 0.010).scale.set(0.96, 1.0, 1.04);
    add(headG, new THREE.TorusGeometry(0.110, 0.021, 8, 26), hm, 0, 0.050, 0.009, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.04);
    add(headG, new THREE.TorusGeometry(0.106, 0.008, 6, 24), _shadeMat(hm, 0.78), 0, 0.028, 0.009, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.04);
    add(headG, new THREE.SphereGeometry(0.020, 10, 8), _shadeMat(hm, 0.86), 0, 0.174, 0.010);
    tag(c0, 'hat:knit'); c0 = headG.children.length;
  }
  // 口罩（无胡须时；颜色随哈希）
  const mk = (H >>> 2) % 7;
  if (!V.beard && (mk === 0 || mk === 1)) {
    const c = _CW_MASK[(H >>> 4) % _CW_MASK.length], mm = _cwMat('mask', c, 6, 0.8);
    add(headG, RB(0.120, 0.084, 0.032, 0.016, 3), mm, 0, -0.044, faceZ(0, -0.044) - 0.016, 0.08, 0, 0);
    add(headG, RB(0.100, 0.012, 0.028, 0.006), _shadeMat(mm, 0.84), 0, -0.008, faceZ(0, -0.008) - 0.012);
    add(headG, RB(0.084, 0.006, 0.01, 0.003), _shadeMat(mm, 0.72), 0, -0.038, faceZ(0, -0.038) - 0.033);
    for (const sx of [-1, 1]) add(headG, new THREE.CylinderGeometry(0.0032, 0.0032, 0.118, 5), _cwMat('maskloops', 0xe8e8e8, 5, 0.9), sx * 0.092, -0.036, 0.004, 0, 0, sx * -0.62);
    tag(c0, 'mask'); c0 = headG.children.length;
  }
  // 头戴式耳机
  if (((H >>> 6) % 11) === 2) {
    const hc = [0x1c1f24, 0x2f4a6a, 0x8a2f3a, 0xe6e2d6][(H >>> 8) % 4];
    const cm = plainMat('cwh:ph:' + hc, hc, 0.45, 0.35);
    add(headG, new THREE.TorusGeometry(0.118, 0.012, 6, 24, Math.PI), cm, 0, 0.050, 0.008, 0, 0, 0);
    for (const sx of [-1, 1]) {
      add(headG, new THREE.CylinderGeometry(0.044, 0.044, 0.032, 14), cm, sx * 0.116, 0.012, 0.008, 0, 0, Math.PI / 2);
      add(headG, new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12), _cwMat('phear', 0x2a2d33, 5, 0.85), sx * 0.120, 0.012, 0.008, 0, 0, Math.PI / 2);
    }
    tag(c0, 'phones'); c0 = headG.children.length;
  }
  // 围巾（无口罩无大胡子时）
  if (((H >>> 11) % 5) === 0 && mk > 1 && !V.beard) {
    const c = _CW_SCARF[(H >>> 13) % _CW_SCARF.length], sm = _cwMat('scarf', c, 4, 0.94);
    add(headG, new THREE.TorusGeometry(0.072, 0.028, 8, 22), sm, 0, -0.108, 0.006, Math.PI / 2, 0, 0).scale.set(1.06, 1.0, 1.12);
    add(headG, RB(0.07, 0.20, 0.03, 0.01), sm, 0.058, -0.195, -0.078, 0.12, 0, 0.06);
    add(headG, RB(0.066, 0.16, 0.028, 0.01), sm, -0.045, -0.182, 0.072, -0.1, 0, -0.05);
    tag(c0, 'scarf'); c0 = headG.children.length;
  }
}

// 躯干便装层：双肩背包 / 斜挎包 / 单肩托特包 / 前置腰包 / 折叠挂伞 / 双联工具包
function _citizenWardrobeBody(torso, o) {
  const { add, RB, V, cat, idx, hash } = o;
  const H = hash >>> 0;
  const mode = (H >>> 3) % 12;
  const col = _CW_BAG[(H >>> 5) % _CW_BAG.length], bm = _cwMat('bag', col, 5, 0.85), bmD = _shadeMat(bm, 0.78);
  const skipBack = cat === 'student' || cat === 'medic';
  const tag = (c0, name) => { for (let i = c0; i < torso.children.length; i++) torso.children[i].userData.cw = name; };
  let c0 = torso.children.length;
  if (!skipBack && mode <= 2) {
    // 双肩背包（主袋 + 前袋 + 顶提手 + 两条肩带 + 侧袋水壶）
    add(torso, RB(0.27, 0.34, 0.14, 0.045, 3), bm, 0, 0.30, 0.215);
    add(torso, RB(0.2, 0.14, 0.05, 0.02, 3), bmD, 0, 0.24, 0.30);
    add(torso, RB(0.2, 0.016, 0.055, 0.006), _shadeMat(bmD, 0.8), 0, 0.30, 0.304);
    add(torso, RB(0.06, 0.03, 0.05, 0.012), bmD, 0, 0.482, 0.2);
    for (const sx of [-1, 1]) add(torso, RB(0.045, 0.34, 0.024, 0.01), bmD, sx * 0.1, 0.34, -0.160, 0.05, 0, sx * 0.08);
    add(torso, new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10), plainMat('cwh:bottle', 0x6fb8e0, 0.35, 0.15), 0.146, 0.22, 0.215);
    tag(c0, 'bag:backpack'); c0 = torso.children.length;
  } else if (mode <= 5) {
    // 斜挎包（前后斜带 + 胯侧包体 + 金属扣）
    const side = ((H >>> 7) & 1) ? 1 : -1;
    add(torso, RB(0.036, 0.64, 0.022, 0.008), bmD, 0, 0.27, -0.160, 0, 0, side * 0.72);
    add(torso, RB(0.036, 0.62, 0.022, 0.008), bmD, 0, 0.27, 0.205, 0, 0, -side * 0.72);
    add(torso, RB(0.17, 0.16, 0.10, 0.025, 3), bm, side * 0.155, -0.01, 0.055);
    add(torso, RB(0.18, 0.10, 0.105, 0.02, 3), bmD, side * 0.155, 0.08, 0.055);
    add(torso, new THREE.BoxGeometry(0.03, 0.04, 0.012), plainMat('cwh:buckle', 0xc8a23a, 0.3, 0.8), side * 0.035, 0.42, -0.172, 0, 0, side * 0.72);
    add(torso, new THREE.BoxGeometry(0.03, 0.03, 0.014), plainMat('cwh:buckle', 0xc8a23a, 0.3, 0.8), side * 0.155, 0.035, 0.108);
    tag(c0, 'bag:cross'); c0 = torso.children.length;
  } else if (mode <= 7) {
    // 单肩托特包（肩带 + 侧挂包身 + 包口提带）
    const side = ((H >>> 9) & 1) ? 1 : -1;
    add(torso, RB(0.04, 0.36, 0.05, 0.014), bmD, side * 0.17, 0.36, 0.02);
    add(torso, RB(0.085, 0.32, 0.27, 0.022, 3), bm, side * 0.245, 0.02, 0.03);
    add(torso, RB(0.095, 0.05, 0.2, 0.015), bmD, side * 0.245, 0.17, 0.03);
    add(torso, new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), plainMat('cwh:totehand', 0x2a211a, 0.7, 0.1), side * 0.245, 0.215, 0.03, Math.PI / 2, 0, 0);
    tag(c0, 'bag:tote'); c0 = torso.children.length;
  } else if (mode === 8) {
    // 前置腰包
    add(torso, RB(0.25, 0.11, 0.075, 0.03, 3), bm, 0.02, 0.0, -0.165);
    add(torso, RB(0.25, 0.028, 0.08, 0.01), bmD, 0.02, 0.058, -0.165);
    add(torso, new THREE.BoxGeometry(0.035, 0.03, 0.014), plainMat('cwh:buckle', 0xc8a23a, 0.3, 0.8), 0.02, 0.03, -0.205);
    tag(c0, 'bag:waist'); c0 = torso.children.length;
  } else if (mode === 9) {
    // 折叠长柄伞挂腰侧
    const side = ((H >>> 6) & 1) ? 1 : -1;
    const uc = _CW_HAT[(H >>> 12) % _CW_HAT.length];
    const woodM = plainMat('cwh:umbh', 0x2a211a, 0.6, 0.2);
    add(torso, new THREE.CylinderGeometry(0.026, 0.022, 0.56, 8), _cwMat('umb', uc, 6, 0.8), side * 0.185, 0.06, 0.06, 0.08, 0, side * 0.10);
    add(torso, new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6), woodM, side * 0.20, 0.36, 0.05);
    add(torso, new THREE.TorusGeometry(0.02, 0.006, 5, 10), woodM, side * 0.21, 0.39, 0.05, 0, 0, 0.4);
    tag(c0, 'bag:umb'); c0 = torso.children.length;
  } else if (mode === 10) {
    // 腰侧双联工具包
    for (const sx of [-1, 1]) {
      add(torso, RB(0.075, 0.10, 0.06, 0.018, 3), bm, sx * 0.16, 0.0, 0.0);
      add(torso, RB(0.08, 0.028, 0.065, 0.01), bmD, sx * 0.16, 0.052, 0.0);
    }
    tag(c0, 'bag:tool'); c0 = torso.children.length;
  }
}

function poseNpcArms(armL, armR, o) {
  const { cat, idx, M, add, RB, headG, V } = o;
  if (!armL || !armR || !armL.userData || !armR.userData) return;
  const { skinM, uniM, rubberM, steelM, accentM, goldM, gloveM } = M;
  const darkPl = plainMat('npcm:phone', 0x15181d, 0.35, 0.4);
  const screenPl = plainMat('npcm:screen', 0x7fd8ff, 0.2, 0.1, { emissive: 0x3aa8d8, emissiveIntensity: 0.6 });
  const paperPl = plainMat('npcm:paper', 0xf1eee4, 0.85, 0);
  const clipPl = plainMat('npcm:clip', 0x8a6a44, 0.75, 0.1);
  const bagHex = [0xc94a3a, 0x2f6f9e, 0x3f8a5a, 0xb08a2a, 0x7a4a9a][idx % 5];
  const bagPl = clothMat('npcm:bag:' + bagHex, bagHex, { kind: 'weave', weave: 5, contrast: 0.06, repeat: 3, rough: 0.85 });
  const trayPl = plainMat('npcm:tray', 0x9aa3ad, 0.35, 0.75);
  const porcelain = plainMat('npcm:porcelain', 0xf2f2ee, 0.25, 0.05);
  const broomWood = plainMat('npcm:bwood', 0x8a6a3e, 0.85, 0.05);
  const broomBristle = clothMat('npcm:bristle', 0xcaa85a, { kind: 'weave', weave: 2, contrast: 0.22, repeat: 6, rough: 0.95 });
  const toolPl = plainMat('npcm:toolred', 0xb83a2e, 0.6, 0.25);

  let pose = 'down';
  if (cat === 'waiter') pose = (idx % 3 === 0) ? 'tray' : 'down';
  else if (cat === 'clerk' || cat === 'medic') pose = (idx % 2 === 0) ? 'clip' : 'down';
  else if (cat === 'guard') pose = (idx % 2 === 0) ? 'guard' : 'down';
  else if (cat === 'worker') pose = idx % 3 === 0 ? 'toolbox' : (idx % 3 === 1 ? 'broom' : 'down');
  else if (cat === 'student') pose = (idx % 2 === 0) ? 'phone' : 'down';
  else if (cat === 'shopper') pose = ['phone', 'bag', 'takeaway', 'parcel', 'down'][idx % 5];
  else if (cat === 'chef') pose = 'down';
  else if (cat === 'fitness') pose = 'down';
  // v4.32：街头职业姿态
  else if (cat === 'vendor') pose = 'stall';
  else if (cat === 'beggar') pose = 'beg';
  else if (cat === 'artist') pose = 'guitar';
  else if (cat === 'craft') pose = (idx % 2 === 0) ? 'paper' : 'down';
  else if (cat === 'warden') pose = 'baton';
  else if (cat === 'photo') pose = 'camera';
  else pose = ['down', 'pockets', 'phone', 'bag', 'down', 'takeaway', 'umbrella', 'pockets', 'phone', 'parcel'][idx % 10];   // v4.57：新增外带杯 / 长柄伞 / 抱快递箱

  const set = (arm, rx, rz, frx, frz = 0) => {
    arm.rotation.set(rx, 0, rz);
    const f = arm.userData.fore; if (f) f.rotation.set(frx, 0, frz);
  };
  // 默认双臂自然下垂
  set(armL, 0.06, -0.075, 0.14); set(armR, 0.06, 0.075, 0.16);

  if (pose === 'pockets') {
    set(armL, 0.12, 0.22, 0.28); set(armR, 0.12, -0.22, 0.28);
    if (armL.userData.hand) armL.userData.hand.visible = false;
    if (armR.userData.hand) armR.userData.hand.visible = false;
  } else if (pose === 'phone') {
    const h = armR.userData.hand; if (h) {
      add(h, RB(0.036, 0.075, 0.012, 0.006), darkPl, 0, -0.035, -0.044, -0.5, 0.25, 0);
      add(h, RB(0.03, 0.062, 0.004, 0.003), screenPl, 0, -0.035, -0.051, -0.5, 0.25, 0);
    }
    set(armR, 0.52, -0.16, 1.12);
    set(armL, 0.08, -0.07, 0.16);
    if (headG) headG.userData.tilt = 0.24;
  } else if (pose === 'clip') {
    const h = armL.userData.hand; if (h) {
      add(h, RB(0.21, 0.29, 0.018, 0.008), clipPl, 0.02, -0.13, -0.055, 1.25, 0.18, 0.26);
      add(h, RB(0.185, 0.245, 0.006, 0.003), paperPl, 0.022, -0.13, -0.066, 1.25, 0.18, 0.26);
      add(h, RB(0.07, 0.03, 0.018, 0.006), steelM, 0.02, 0.004, -0.045, 1.25, 0.18, 0.26);
    }
    set(armL, 0.46, 0.2, 1.22);
    if (idx % 4 === 0) {
      const hr = armR.userData.hand;
      if (hr) add(hr, new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), accentM, 0, -0.05, -0.03, 0.4, 0, 0);
      set(armR, 0.42, -0.14, 1.0);
      if (headG) headG.userData.tilt = 0.2;
    }
  } else if (pose === 'tray') {
    const h = armR.userData.hand; if (h) {
      add(h, new THREE.CylinderGeometry(0.17, 0.15, 0.016, 20), trayPl, 0, -0.06, -0.02, -1.5, 0, 0);
      add(h, new THREE.CylinderGeometry(0.085, 0.07, 0.02, 16), porcelain, -0.02, -0.03, -0.04, -1.5, 0, 0);
      add(h, new THREE.CylinderGeometry(0.032, 0.028, 0.075, 12), porcelain, -0.07, -0.015, -0.01, -1.4, 0, 0);
    }
    set(armR, 0.34, -0.1, 1.34);
  } else if (pose === 'bag') {
    const h = armR.userData.hand; if (h) {
      add(h, RB(0.2, 0.24, 0.085, 0.02, 3), bagPl, 0.02, -0.2, 0);
      add(h, new THREE.TorusGeometry(0.045, 0.008, 5, 10, Math.PI), bagPl, 0.02, 0.042, 0, 0, 0, 0).scale.set(0.5, 1.6, 1);
    }
    set(armR, 0.03, 0.09, 0.08);
  } else if (pose === 'toolbox') {
    const h = armR.userData.hand; if (h) {
      add(h, RB(0.28, 0.17, 0.12, 0.014, 3), toolPl, 0.02, -0.19, 0);
      add(h, RB(0.28, 0.025, 0.125, 0.008), steelM, 0.02, -0.108, 0);
      add(h, new THREE.TorusGeometry(0.05, 0.012, 5, 12, Math.PI), rubberM, 0.02, -0.1, 0);
      add(h, RB(0.04, 0.045, 0.02, 0.006), steelM, 0.02, -0.115, -0.065);
    }
    set(armR, 0.02, 0.08, 0.06);
  } else if (pose === 'broom') {
    const a = armR;
    add(a, new THREE.CylinderGeometry(0.016, 0.018, 1.42, 8), broomWood, 0.03, -0.62, -0.15);
    add(a, new THREE.CylinderGeometry(0.13, 0.17, 0.12, 10), broomBristle, 0.03, -1.32, -0.15).scale.set(1.5, 1, 0.65);
    add(a, new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8), rubberM, 0.03, -1.24, -0.15);
    add(a, RB(0.24, 0.05, 0.05, 0.014), broomWood, 0.03, -1.315, -0.15, 0, 0, Math.PI / 2);
    set(armR, 0.26, -0.08, 0.5);
    set(armL, 0.2, 0.12, 0.7);
  } else if (pose === 'guard') {
    set(armL, 0.24, 0.1, 0.86); set(armR, 0.24, -0.1, 0.86);
  } else if (pose === 'stall') {
    // v4.32：摊主 —— 双手搭在摊台前（npc.js 的 stall 姿态在此基础上叠加挥手）
    set(armL, 0.86, 0.22, 0.55); set(armR, 0.86, -0.22, 0.55);
  } else if (pose === 'paper') {
    // 手艺人：左手举着一叠报纸 / 点单本
    const h = armL.userData.hand; if (h) {
      add(h, RB(0.02, 0.3, 0.22, 0.006), paperPl, 0.03, -0.15, 0);
      add(h, RB(0.022, 0.3, 0.05, 0.006), plainMat('npcm:papin', 0x3a3d42, 0.7, 0.05), 0.03, -0.15, -0.09);
    }
    set(armL, 0.5, 0.12, 1.1);
  } else if (pose === 'beg') {
    // 乞丐：右手端着一只豁口搪瓷碗
    const h = armR.userData.hand; if (h) {
      const tin = plainMat('npcm:bowl', 0x9aa3ad, 0.35, 0.8);
      add(h, new THREE.CylinderGeometry(0.065, 0.045, 0.075, 14), tin, 0.01, -0.17, 0);
      add(h, new THREE.TorusGeometry(0.064, 0.007, 6, 16), tin, 0.01, -0.133, 0, Math.PI / 2, 0, 0);
    }
    set(armR, 0.78, -0.25, 0.9); set(armL, 0.45, 0.25, 0.75);
  } else if (pose === 'guitar') {
    // 街头艺人：吉他挂在双臂组（肩部）上，木色琴身 + 音孔 + 琴颈 + 琴头 + 琴弦
    const ag = armL.parent;
    if (ag) {
      const gw = clothMat('npcm:gwood', 0xc98a3a, { kind: 'weave', weave: 6, contrast: 0.06, repeat: 2, rough: 0.55 });
      const gd = plainMat('npcm:gdark', 0x35200f, 0.55, 0.05);
      const gs = plainMat('npcm:gstring', 0xd9dde2, 0.3, 0.8);
      add(ag, RB(0.38, 0.46, 0.095, 0.048, 3), gw, 0.06, -0.4, -0.17, 0.1, 0, -0.5);
      add(ag, new THREE.CylinderGeometry(0.062, 0.062, 0.016, 18), gd, 0.105, -0.34, -0.221, Math.PI / 2, 0, 0);
      add(ag, RB(0.065, 0.56, 0.04, 0.012), gd, -0.17, -0.13, -0.185, 0.1, 0, 0.5);
      add(ag, RB(0.1, 0.17, 0.05, 0.014), gd, -0.31, 0.0, -0.2, 0.1, 0, 0.5);
      add(ag, RB(0.012, 0.62, 0.014, 0.004), gs, -0.1, -0.21, -0.226, 0.1, 0, 0.5);
      add(ag, RB(0.14, 0.03, 0.04, 0.008), gd, 0.19, -0.55, -0.2, 0, 0, -0.5);
    }
    set(armL, 0.95, 0.42, 1.15); set(armR, 0.82, -0.3, 0.95);
  } else if (pose === 'baton') {
    // 交通协管员：右手举着红头发光指挥棒
    const bh = plainMat('npcm:batonh', 0x1a1c20, 0.6, 0.15), bt = plainMat('npcm:batont', 0xff5a3a, 0.3, 0.1, { emissive: 0xff3a1a, emissiveIntensity: 0.7 });
    add(armR, new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), bh, 0.0, -0.26, 0);
    add(armR, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 8), bt, 0.0, -0.47, 0);
    set(armR, 1.75, -0.3, 0.2);
  } else if (pose === 'takeaway') {
    // v4.57：外带咖啡 / 奶茶杯（杯身 + 杯套 + 杯盖 + 吸管口）
    const h = armR.userData.hand;
    if (h) {
      const cupM = plainMat('npcm:cup', 0xf0ece0, 0.75, 0.02);
      const bandM = clothMat('npcm:cupband:' + (idx % 4), [0x8a5a3a, 0x3a6a5a, 0x2f4a6a, 0xa8462e][idx % 4], { kind: 'weave', weave: 4, contrast: 0.08, repeat: 2, rough: 0.86 });
      const lidM = plainMat('npcm:cuplid', 0x2a2622, 0.5, 0.1);
      add(h, new THREE.CylinderGeometry(0.038, 0.028, 0.12, 14), cupM, 0.0, -0.10, -0.03);
      add(h, new THREE.CylinderGeometry(0.040, 0.038, 0.05, 14), bandM, 0.0, -0.10, -0.03);
      add(h, new THREE.CylinderGeometry(0.042, 0.042, 0.016, 14), lidM, 0.0, -0.032, -0.03);
      add(h, new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8), lidM, 0.0, -0.016, -0.03);
    }
    set(armR, 0.34, -0.12, 1.12);
    set(armL, 0.08, -0.07, 0.16);
  } else if (pose === 'umbrella') {
    // v4.57：长柄伞当手杖（收拢伞布 + 伞杆 + 弯柄）
    const h = armR.userData.hand;
    const uc = [0x2f3a5a, 0x8a2f3a, 0x2f5a4a, 0x3a3a40, 0x6a4a8a][idx % 5];
    const cl = clothMat('npcm:umb:' + uc, uc, { kind: 'weave', weave: 5, contrast: 0.09, repeat: 3, rough: 0.8 });
    const woodM = plainMat('npcm:umbw', 0x6a4a2a, 0.7, 0.05);
    if (h) {
      add(h, new THREE.CylinderGeometry(0.022, 0.03, 0.8, 10), cl, 0.0, -0.14, -0.02);
      add(h, new THREE.CylinderGeometry(0.012, 0.012, 0.9, 8), woodM, 0.0, -0.1, -0.02);
      add(h, new THREE.CylinderGeometry(0.03, 0.03, 0.028, 10), woodM, 0.0, -0.55, -0.02);
      add(h, new THREE.TorusGeometry(0.04, 0.012, 6, 12, Math.PI * 1.2), woodM, 0.02, 0.3, -0.02, 0, 0, -0.4);
    }
    set(armR, 0.18, 0.08, 0.28);
    set(armL, 0.08, -0.07, 0.16);
  } else if (pose === 'parcel') {
    // v4.57：双手抱快递纸箱（箱体 + 封箱胶带 + 面单）
    const h = armL.userData.hand;
    const cardM = clothMat('npcm:parcelcard', 0xb98f5e, { kind: 'weave', weave: 4, contrast: 0.12, repeat: 3, rough: 0.92 });
    const tapeM = plainMat('npcm:tape', 0xd9cfae, 0.6, 0.02);
    if (h) {
      add(h, RB(0.34, 0.24, 0.28, 0.014, 3), cardM, 0.04, -0.12, -0.16);
      add(h, RB(0.34, 0.012, 0.06, 0.004), tapeM, 0.04, 0.002, -0.16);
      add(h, RB(0.09, 0.07, 0.012, 0.004), plainMat('npcm:label', 0xf1eee4, 0.85, 0), 0.12, -0.12, -0.305);
    }
    set(armL, 0.62, 0.2, 1.3); set(armR, 0.86, -0.22, 1.42);
  } else if (pose === 'camera') {
    // 街头摄影师：双手举相机贴脸，镜头朝前（-Z）
    const h = armR.userData.hand; if (h) {
      const camM = plainMat('npcm:cam', 0x1c1e22, 0.5, 0.3), lensS = plainMat('npcm:lens', 0x2a2e35, 0.3, 0.6);
      const camLens = plainMat('npcm:camlens', 0x14161a, 0.18, 0.6);
      add(h, RB(0.17, 0.11, 0.085, 0.02), camM, -0.09, -0.2, -0.02);
      add(h, new THREE.CylinderGeometry(0.044, 0.048, 0.09, 14), lensS, -0.09, -0.2, -0.1, Math.PI / 2, 0, 0);
      add(h, new THREE.CylinderGeometry(0.036, 0.036, 0.02, 14), camLens, -0.09, -0.2, -0.15, Math.PI / 2, 0, 0);
      add(h, RB(0.055, 0.035, 0.045, 0.008), camM, -0.05, -0.13, -0.03);
    }
    set(armL, 2.02, 0.32, 1.5); set(armR, 2.02, -0.32, 1.5);
  }
  // 记录基础姿态，供 npc.js 做呼吸 / 摆臂叠加（不覆盖道具手）
  for (const arm of [armL, armR]) {
    arm.userData.baseRX = arm.rotation.x;
    arm.userData.baseRZ = arm.rotation.z;
    arm.userData.baseFRX = arm.userData.fore ? arm.userData.fore.rotation.x : 0;
    arm.userData.holding = Math.abs(arm.rotation.x) > 0.28;
  }

  /* 职业帽饰（头雕已生成后叠加） */
  if (headG) {
    const hatCloth = clothMat('npcm:hatwhite', 0xf0f0ec, { kind: 'weave', weave: 4, contrast: 0.04, repeat: 3, rough: 0.85 });
    if (cat === 'chef' && idx % 2 === 0) {
      add(headG, new THREE.CylinderGeometry(0.088, 0.080, 0.125, 22), hatCloth, 0, 0.168, 0.008);
      add(headG, new THREE.SphereGeometry(0.110, 20, 12), hatCloth, 0, 0.258, 0.008).scale.set(1.0, 0.60, 1.0);
      add(headG, new THREE.TorusGeometry(0.084, 0.011, 6, 20), hatCloth, 0, 0.104, 0.008, Math.PI / 2, 0, 0);
    } else if (cat === 'worker' && idx % 3 === 0) {
      const hhM = clothMat('npcm:hardhat:' + (idx % 2 ? 'y' : 'w'), idx % 2 ? 0xe8c53a : 0xe8ecf0, { kind: 'weave', weave: 4, contrast: 0.03, repeat: 2, rough: 0.5 });
      add(headG, new THREE.SphereGeometry(0.115, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), hhM, 0, 0.052, 0.008).scale.set(0.97, 0.92, 1.03);
      add(headG, RB(0.136, 0.015, 0.10, 0.018, 3), hhM, 0, 0.078, -0.094, 0.14, 0, 0);
      add(headG, RB(0.024, 0.026, 0.17, 0.010), hhM, 0, 0.104, 0.008);
      add(headG, new THREE.TorusGeometry(0.107, 0.011, 6, 22), hhM, 0, 0.068, 0.008, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.03);
    } else if (cat === 'fitness') {
      add(headG, new THREE.TorusGeometry(0.108, 0.012, 6, 24), accentM, 0, 0.084, 0.010, Math.PI / 2 + 0.06, 0, 0).scale.set(0.98, 1.0, 1.02);
    } else if (cat === 'medic' && idx % 3 === 0) {
      const scr = clothMat('npcm:scrub:' + (idx % 2 ? 'b' : 'g'), idx % 2 ? 0x3a7aa8 : 0x3f8f78, { kind: 'weave', weave: 5, contrast: 0.04, repeat: 3, rough: 0.86 });
      add(headG, new THREE.SphereGeometry(0.110, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), scr, 0, 0.054, 0.010).scale.set(0.97, 1.02, 1.02);
    } else if (cat === 'vendor' && idx % 3 === 0) {
      // 摊主草帽（宽帽檐 + 帽顶）
      const straw = clothMat('npcm:straw:' + (idx % 2), idx % 2 ? 0xd9b96a : 0xc9a15a, { kind: 'weave', weave: 3, contrast: 0.18, repeat: 5, rough: 0.9 });
      add(headG, new THREE.SphereGeometry(0.12, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), straw, 0, 0.05, 0.008).scale.set(1.0, 0.78, 1.05);
      add(headG, new THREE.TorusGeometry(0.2, 0.014, 6, 26), straw, 0, 0.06, 0.008, Math.PI / 2 + 0.1, 0, 0).scale.set(1, 1, 1.05);
    } else if (cat === 'craft' && idx % 2 === 0) {
      // 手艺人旧布帽 + 帽檐
      const capC = clothMat('npcm:craftcap:' + (idx % 2), idx % 2 ? 0x3a3d42 : 0x5a4a32, { kind: 'weave', weave: 5, contrast: 0.06, repeat: 3, rough: 0.86 });
      add(headG, new THREE.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), capC, 0, 0.056, 0.010).scale.set(0.98, 0.86, 1.04);
      add(headG, RB(0.16, 0.016, 0.12, 0.016, 3), capC, 0, 0.07, -0.115, 0.2, 0, 0);
    } else if (cat === 'warden') {
      // 交通协管大檐帽 + 帽徽
      const capW = clothMat('npcm:wcap', 0x1f3f6a, { kind: 'weave', weave: 5, contrast: 0.05, repeat: 3, rough: 0.7 });
      add(headG, new THREE.CylinderGeometry(0.092, 0.084, 0.085, 22), capW, 0, 0.135, 0.008);
      add(headG, new THREE.CylinderGeometry(0.112, 0.112, 0.018, 22), capW, 0, 0.092, 0.006, 0.08, 0, 0);
      add(headG, RB(0.16, 0.022, 0.12, 0.01, 3), rubberM, 0, 0.1, -0.13, 0.18, 0, 0);
      add(headG, RB(0.04, 0.04, 0.012, 0.006), goldM, 0, 0.15, -0.088);
    }
    // v4.57：无职业帽饰的市民 → 便装帽饰 / 口罩 / 头戴式耳机 / 围巾（按造型 key 哈希稳定分配）
    const _occHat = (cat === 'chef' && idx % 2 === 0) || (cat === 'worker' && idx % 3 === 0) || cat === 'fitness' || (cat === 'medic' && idx % 3 === 0) || (cat === 'vendor' && idx % 3 === 0) || (cat === 'craft' && idx % 2 === 0) || cat === 'warden';
    if (!_occHat) {
      const _hk = 'cwh|' + ((V && V.key) ? V.key : ((cat || 'x') + idx));
      _citizenWardrobeHead(headG, { add, RB, V: V || {}, cat, idx, hash: _hashStr(_hk), hasHeadgear: !!(V && V.capCol !== undefined) });
    }
  }
}

/* ───────────── v3.4 写实头雕 + 多种头饰（v4.5 头像 6.0 重构） ───────────── */
const _HEAD_SCALE = 0.84;   // v4.5：头部整体比例（世界头宽≈17cm / 深≈19cm / 高≈23cm）
function _buildHeadG(headG, ctx) {
  const { isT, isCT, isCop, isNpc, V, M, add, RB } = ctx;
  const { skinM, skinShadeM, hairM, beardM, browM, lipM, eyeM, irisM, pupilM, glintM, nostrilM, mouthM, helmM, maskM, rubberM, strapM, pouchM, gunM, gunM2, goldM, lensM, darkLensM, accentM, capM, beanieM, scarfM, headbandM, shemaghM } = M;
  const head = V.head || 'none';
  const HS = _HEAD_SCALE, IH = 1 / HS;
  const maskFace = head === 'bandana' || (head === 'helmet' && V.balaclava);

  // ── 脖子：v4.3 Lathe 雕塑（颈根宽 → 喉部收 → 下颌托）；点坐标预乘 1/HS，抵消 headG 整体缩放，世界尺寸不变
  const _p = (pts) => pts.map(q => [q[0] * IH, q[1] * IH]);
  add(headG, _latheGeo('neck', _p([
    [0.0006, -0.238], [0.074, -0.232], [0.068, -0.210], [0.060, -0.170],
    [0.054, -0.130], [0.051, -0.095], [0.050, -0.072], [0.030, -0.060], [0.0006, -0.056],
  ]), 22), skinM, 0, 0, 0.012 * IH).scale.set(1, 1, 1.05);
  for (const sx of [-1, 1]) add(headG, _latheGeo('scm', _p([[0.0006, -0.045], [0.010, -0.040], [0.0115, 0.0], [0.010, 0.045], [0.0006, 0.050]]), 10), skinM, sx * 0.031 * IH, -0.142 * IH, -0.03 * IH, 0.16, 0, sx * 0.2);

  /* ── v4.5 头像 6.0：头骨 Lathe（_SK）是唯一的「面部基面」，五官全部按 _faceZ(x,y) 贴合。
     v4.3 额外叠的 额/面中/下颌 大球比头骨表面更靠前 1.5~2.5cm，把眼球、嘴、眉毛全埋进去只剩一张平板；
     鼻子又摆在大球最前点，看着像一根插在平板上的桩。这次去掉大球，只保留毫米级骨性起伏。 */
  add(headG, _latheGeo('skull', _smoothPts(_SK, 3), 40), skinM, 0, 0, _SKZ0).scale.set(_SKX, 1.0, _SKZ);
  for (const sx of [-1, 1]) {
    add(headG, new THREE.SphereGeometry(0.024, 14, 10), skinM, sx * 0.043, 0.048, _faceZ(0.043, 0.048) + 0.0125).scale.set(1.0, 0.42, 0.50);   // 眉弓（前凸 ≈1mm）
    add(headG, new THREE.SphereGeometry(0.020, 14, 10), skinM, sx * 0.058, -0.010, _faceZ(0.058, -0.010) + 0.0132).scale.set(0.58, 0.52, 0.30);  // 颧骨（前凸 ≈0.6mm，不再像脸上鼓包）
    add(headG, new THREE.SphereGeometry(0.022, 12, 10), skinM, sx * 0.050, -0.062, _faceZ(0.050, -0.062) + 0.0205).scale.set(0.50, 0.68, 0.38);   // 下颌角（前凸 ≈0.5mm）
  }
  add(headG, new THREE.SphereGeometry(0.027, 16, 12), skinM, 0, -0.094, _faceZ(0, -0.094) + 0.0215).scale.set(1.05, 0.85, 0.80);                     // 下巴（前凸 ≈1mm）

  // ── 五官
  for (const sx of [-1, 1]) {
    const ex = sx * 0.043, ey = 0.021, ez = _faceZ(ex, ey);
    // 眼窝（比肤色暗 1 档的淡淡阴影，贴骨面）
    add(headG, new THREE.SphereGeometry(0.0235, 16, 12), skinShadeM, ex, ey, ez + 0.0086).scale.set(1.02, 0.70, 0.30);
    // 眼球（前凸 0.9cm）+ 虹膜/瞳孔/高光（依次更靠前，避免和眼白穿插）
    add(headG, new THREE.SphereGeometry(0.0165, 18, 14), eyeM, ex, ey, ez + 0.0012).scale.set(1.02, 0.60, 0.62);
    add(headG, new THREE.SphereGeometry(0.0088, 14, 12), irisM, ex, ey - 0.0005, ez - 0.0070).scale.set(1, 1, 0.30);
    add(headG, new THREE.SphereGeometry(0.0044, 10, 8), pupilM, ex, ey - 0.0005, ez - 0.0090).scale.set(1, 1, 0.30);
    add(headG, new THREE.SphereGeometry(0.0016, 8, 6), glintM, ex - 0.0034, ey + 0.0040, ez - 0.0106);
    // 上下眼睑（同球心、略大半径，包住眼球上下缘留出眼裂）
    add(headG, new THREE.SphereGeometry(0.0188, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.40), skinM, ex, ey + 0.0002, ez + 0.0012).scale.set(1.05, 0.66, 0.64);
    add(headG, new THREE.SphereGeometry(0.0188, 16, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.18), skinM, ex, ey + 0.0002, ez + 0.0012).scale.set(1.05, 0.64, 0.62);
    // 眉毛
    add(headG, new THREE.CapsuleGeometry(0.0030, 0.030, 4, 8), browM, sx * 0.045, 0.0405, _faceZ(0.045, 0.0405) + 0.001, 0, sx * -0.22, Math.PI / 2 - sx * 0.10);
    // 耳朵（外耳轮 + 耳甲腔 + 耳垂），内缘嵌入颞部
    const earx = sx * (_skR(0.004) * _SKX + 0.003);
    add(headG, new THREE.SphereGeometry(0.024, 14, 12), skinM, earx, 0.004, 0.012).scale.set(0.30, 1.18, 0.60);
    add(headG, new THREE.TorusGeometry(0.0155, 0.0026, 6, 16), skinM, earx + sx * 0.003, 0.006, 0.012, 0, Math.PI / 2, 0).scale.set(1.0, 1.30, 1.0);
    add(headG, new THREE.SphereGeometry(0.010, 8, 8), skinShadeM, earx + sx * 0.003, 0.004, 0.006).scale.set(0.30, 0.95, 0.55);
    add(headG, new THREE.SphereGeometry(0.0075, 8, 6), skinM, earx - sx * 0.002, -0.021, 0.010);
  }
  if (!maskFace) {
    // 鼻子：鼻梁（上端埋进眉间、向下前方斜出）+ 鼻头 + 鼻翼 + 鼻孔
    const nTopY = 0.046, nBotY = -0.010, nr = 0.0076;
    const zTop = _faceZ(0, nTopY) + 0.0072, zBot = _faceZ(0, nBotY) - 0.0086;
    const nDist = Math.hypot(nTopY - nBotY, zTop - zBot);
    add(headG, new THREE.CapsuleGeometry(nr, Math.max(0.012, nDist - 2 * nr), 6, 12), skinM, 0, (nTopY + nBotY) / 2, (zTop + zBot) / 2, Math.atan2(zTop - zBot, nTopY - nBotY), 0, 0).scale.set(0.94, 1, 1.0);
    add(headG, new THREE.SphereGeometry(0.0128, 16, 12), skinM, 0, -0.0175, _faceZ(0, -0.0175) - 0.0064).scale.set(1.02, 0.90, 0.92);
    for (const sx of [-1, 1]) {
      add(headG, new THREE.SphereGeometry(0.0088, 10, 10), skinM, sx * 0.0118, -0.0215, _faceZ(0.0118, -0.0215) - 0.0015).scale.set(0.90, 0.80, 0.90);
      add(headG, new THREE.SphereGeometry(0.0028, 8, 6), nostrilM, sx * 0.0086, -0.0262, _faceZ(0.0086, -0.0262) - 0.0048).scale.set(1.0, 0.65, 0.65);
    }
    add(headG, RB(0.008, 0.013, 0.009, 0.003), skinShadeM, 0, -0.036, _faceZ(0, -0.036) + 0.001);     // 人中
    // 双唇（薄、贴骨面）+ 嘴线
    add(headG, new THREE.CapsuleGeometry(0.0050, 0.023, 4, 10), lipM, 0, -0.0500, _faceZ(0, -0.050) - 0.0028, 0, 0, Math.PI / 2).scale.set(1, 0.85, 0.70);
    add(headG, new THREE.CapsuleGeometry(0.0057, 0.018, 4, 10), lipM, 0, -0.0582, _faceZ(0, -0.058) - 0.0022, 0, 0, Math.PI / 2).scale.set(1, 0.90, 0.72);
    add(headG, RB(0.030, 0.0017, 0.005, 0.0008), mouthM, 0, -0.0540, _faceZ(0, -0.054) - 0.0076);
  }

  // ── 头饰
  if (head === 'none') {
    _buildHair(headG, V.hair, hairM, add, RB);
    if (V.capCol !== undefined) {
      add(headG, new THREE.SphereGeometry(0.122, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), capM, 0, 0.052, 0.008).scale.set(0.95, 0.98, 1.03);
      add(headG, RB(0.15, 0.013, 0.115, 0.016, 3), capM, 0, 0.070, -0.090, 0.16, 0, 0);
      add(headG, new THREE.SphereGeometry(0.014, 8, 6), capM, 0, 0.172, 0.008);
    }
    if (V.headband !== undefined) {
      add(headG, new THREE.TorusGeometry(0.105, 0.015, 8, 26), headbandM, 0, 0.088, 0.008, Math.PI / 2 + 0.08, 0, 0).scale.set(1.0, 1.04, 0.99);
      add(headG, new THREE.SphereGeometry(0.019, 8, 6), headbandM, 0.008, 0.087, 0.110);
      add(headG, RB(0.026, 0.098, 0.011, 0.004), headbandM, 0.022, 0.034, 0.112, -0.16, 0, 0.16);
      add(headG, RB(0.024, 0.086, 0.011, 0.004), headbandM, -0.010, 0.040, 0.115, -0.1, 0, -0.12);
    }
    if (V.glasses) {
      for (const sx of [-1, 1]) {
        add(headG, new THREE.TorusGeometry(0.026, 0.0045, 6, 18), gunM, sx * 0.043, 0.022, _faceZ(0.043, 0.022) - 0.004);
        add(headG, new THREE.BoxGeometry(0.009, 0.009, 0.09), gunM, sx * 0.086, 0.028, -0.048, 0, sx * 0.28, 0);
      }
      add(headG, new THREE.BoxGeometry(0.022, 0.007, 0.008), gunM, 0, 0.028, _faceZ(0, 0.028) - 0.006);
    }
  } else if (head === 'cap') {
    // 棒球帽（不戴头盔）：帽冠 + 帽檐 + 顶扣 + 后调节带
    add(headG, new THREE.SphereGeometry(0.122, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), capM, 0, 0.052, 0.008).scale.set(0.95, 0.98, 1.03);
    add(headG, RB(0.148, 0.012, 0.112, 0.016, 3), capM, 0, 0.068, -0.088, 0.15, 0, 0);
    add(headG, new THREE.SphereGeometry(0.014, 8, 6), capM, 0, 0.172, 0.008);
    add(headG, new THREE.TorusGeometry(0.094, 0.009, 6, 20, Math.PI * 0.7), rubberM, 0, 0.060, 0.012, Math.PI / 2, Math.PI * 0.15, 0);
    for (const sx of [-1, 1]) add(headG, RB(0.010, 0.012, 0.010, 0.003), gunM, sx * 0.018, 0.060, 0.104);
  } else if (head === 'beanie') {
    // 针织冷帽（不戴头盔）：帽体 + 翻边 + 顶球
    add(headG, new THREE.SphereGeometry(0.122, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), beanieM, 0, 0.050, 0.010).scale.set(0.95, 1.0, 1.03);
    add(headG, new THREE.TorusGeometry(0.110, 0.020, 10, 28), beanieM, 0, 0.050, 0.009, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.04);
    add(headG, new THREE.TorusGeometry(0.104, 0.009, 6, 24), _shadeMat(beanieM, 0.72), 0, 0.030, 0.008, Math.PI / 2, 0, 0).scale.set(0.97, 1.0, 1.04);
    add(headG, new THREE.SphereGeometry(0.017, 8, 6), _shadeMat(beanieM, 0.8), 0, 0.172, 0.010);
  } else if (head === 'bandana') {
    // 红头巾 + 蒙面（只露眼睛）
    add(headG, new THREE.SphereGeometry(0.123, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.50), helmM, 0, 0.046, 0.010).scale.set(0.95, 1.0, 1.03);
    add(headG, new THREE.TorusGeometry(0.112, 0.020, 8, 26), helmM, 0, 0.058, 0.006, Math.PI / 2 + 0.08, 0, 0).scale.set(0.98, 1.03, 1.0);
    add(headG, new THREE.SphereGeometry(0.021, 8, 6), helmM, 0.012, 0.050, 0.110);
    add(headG, RB(0.060, 0.165, 0.030, 0.012), helmM, 0.026, -0.058, 0.110, 0.16, 0, 0.12);
    add(headG, RB(0.048, 0.135, 0.030, 0.012), helmM, -0.010, -0.042, 0.116, 0.12, 0, -0.1);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.1105, 26, 16, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), maskM);
    mask.position.set(0, 0.034, 0.002); mask.scale.set(0.97, 1.03, 1.05); mask.castShadow = true; headG.add(mask);
    add(headG, new THREE.TorusGeometry(0.102, 0.010, 6, 22), strapM, 0, 0.030, 0.006, Math.PI / 2, 0, 0).scale.set(0.99, 1.02, 1.0);
    add(headG, new THREE.SphereGeometry(0.019, 10, 8), maskM, 0, -0.012, _faceZ(0, -0.012) - 0.012).scale.set(0.85, 1.15, 0.7);
    add(headG, RB(0.030, 0.034, 0.024, 0.008), pouchM, -0.112, -0.004, 0.004);
  } else if (head === 'shemagh') {
    // 格纹头巾（红白头巾披头 + 黑色头箍 agal + 两侧/背后垂布 + 颈围）
    for (const sx of [-1, 1]) add(headG, RB(0.032, 0.145, 0.058, 0.014), shemaghM, sx * 0.100, -0.034, 0.022, 0, 0, sx * 0.09);
    add(headG, RB(0.152, 0.195, 0.036, 0.015), shemaghM, 0, -0.050, 0.090, 0.1, 0, 0);
    add(headG, new THREE.SphereGeometry(0.124, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), shemaghM, 0, 0.050, 0.010).scale.set(0.96, 1.0, 1.03);
    add(headG, RB(0.170, 0.034, 0.042, 0.015), shemaghM, 0, 0.098, -0.080, 0.35, 0, 0);
    for (const yy of [0.096, 0.114]) add(headG, new THREE.TorusGeometry(0.107, 0.0095, 8, 26), rubberM, 0, yy, 0.010, Math.PI / 2, 0, 0).scale.set(1.0, 1.0, 1.04);
    add(headG, new THREE.TorusGeometry(0.073, 0.026, 10, 22), scarfM, 0, -0.106, 0.006, Math.PI / 2, 0, 0).scale.set(1.06, 1.0, 1.12);
  } else if (head === 'pcap') {
    // 警员藏青大檐帽（帽筒 / 帽顶 / 金帽带 / 黑漆帽檐 / 帽徽）
    add(headG, new THREE.SphereGeometry(0.110, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, 0, 0.046, 0.011).scale.set(0.95, 1.04, 1.03);
    add(headG, new THREE.CylinderGeometry(0.120, 0.126, 0.082, 26), helmM, 0, 0.112, 0.008);
    add(headG, new THREE.CylinderGeometry(0.134, 0.120, 0.022, 26), helmM, 0, 0.160, 0.010);
    add(headG, new THREE.CylinderGeometry(0.1275, 0.1275, 0.017, 26), goldM, 0, 0.080, 0.008);
    add(headG, new THREE.CylinderGeometry(0.138, 0.138, 0.011, 20, 1, false, Math.PI - 0.9, 1.8), plainMat('brim', 0x0d1118, 0.15, 0.5), 0, 0.060, -0.036, 0.14, 0, 0);
    add(headG, RB(0.040, 0.034, 0.014, 0.005), goldM, 0, 0.108, -0.122);
    add(headG, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8), goldM, 0, 0.108, -0.131, Math.PI / 2, 0, 0);
    if (!V.sunglasses) add(headG, new THREE.TorusGeometry(0.097, 0.007, 6, 24), strapM, 0, 0.046, 0.006, Math.PI / 2, 0, 0).scale.set(0.95, 0.9, 1.0);
  } else if (head === 'helmet') {
    // 战术头盔：盔体 + 包边 + 导轨 + NVG 底座 + 魔术贴 + 下巴带 + 护目镜（放下 / 翻起）+ 耳机麦克风
    if (V.balaclava) {
      add(headG, new THREE.SphereGeometry(0.1085, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), maskM, 0, 0.050, 0.010).scale.set(0.95, 1.05, 1.03);
      add(headG, new THREE.SphereGeometry(0.1115, 26, 16, 0, Math.PI * 2, Math.PI * 0.565, Math.PI * 0.435), maskM, 0, 0.034, 0.002).scale.set(0.97, 1.02, 1.04);
      for (const sx of [-1, 1]) add(headG, new THREE.SphereGeometry(0.027, 10, 8), maskM, sx * 0.086, 0.018, 0.004).scale.set(0.4, 1.1, 1.2);
    }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.122, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), helmM);
    helmet.position.set(0, 0.046, 0.008); helmet.scale.set(0.97, 1.02, 1.04); helmet.castShadow = true; headG.add(helmet);
    add(headG, new THREE.TorusGeometry(0.119, 0.012, 8, 28), rubberM, 0, 0.060, 0.008, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.04);
    for (const sx of [-1, 1]) add(headG, RB(0.018, 0.030, 0.100, 0.007), rubberM, sx * 0.118, 0.060, 0.0);
    add(headG, RB(0.044, 0.046, 0.026, 0.009), rubberM, 0, 0.124, -0.078, -0.4, 0, 0);
    add(headG, RB(0.026, 0.026, 0.020, 0.005), gunM2, 0, 0.137, -0.094, -0.4, 0, 0);
    add(headG, RB(0.080, 0.011, 0.095, 0.005), pouchM, 0, 0.153, 0.018);
    add(headG, RB(0.036, 0.012, 0.210, 0.005), pouchM, 0.050, 0.132, 0.028, 0, 0, -0.5);
    // 下巴带 + 后托
    add(headG, new THREE.TorusGeometry(0.057, 0.006, 6, 22), strapM, 0, -0.098, -0.018, Math.PI / 2 - 0.12, 0, 0).scale.set(1.05, 1.05, 1.2);
    for (const sx of [-1, 1]) add(headG, new THREE.CylinderGeometry(0.0055, 0.0055, 0.088, 6), strapM, sx * 0.088, -0.040, -0.018, 0.14, 0, sx * -0.26);
    add(headG, RB(0.036, 0.018, 0.020, 0.005), rubberM, 0, -0.113, -0.052, 0.35, 0, 0);
    if (V.goggles) {
      for (const sx of [-1, 1]) add(headG, RB(0.044, 0.036, 0.024, 0.010), rubberM, sx * 0.041, 0.022, _faceZ(0.041, 0.022) - 0.008);
      add(headG, RB(0.146, 0.044, 0.036, 0.015), rubberM, 0, 0.023, _faceZ(0, 0.023) - 0.014);
      add(headG, RB(0.126, 0.030, 0.016, 0.010), lensM, 0, 0.023, _faceZ(0, 0.023) - 0.031);
      add(headG, RB(0.170, 0.013, 0.040, 0.007), accentM, 0, 0.051, _faceZ(0, 0.051) - 0.016);
      add(headG, new THREE.TorusGeometry(0.117, 0.011, 6, 24, Math.PI), rubberM, 0, 0.050, 0.010, Math.PI / 2, 0, Math.PI);
    } else if (V.gogglesUp) {
      add(headG, RB(0.150, 0.048, 0.042, 0.015), rubberM, 0, 0.108, -0.070, 0.85, 0, 0);
      add(headG, RB(0.130, 0.032, 0.018, 0.010), lensM, 0, 0.118, -0.092, 0.85, 0, 0);
      add(headG, new THREE.TorusGeometry(0.116, 0.010, 6, 22), rubberM, 0, 0.106, 0.0, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.04);
    }
    if (V.headset) _buildHeadset(headG, add, RB, rubberM, accentM);
  }

  // ── 胡须 / 墨镜 / 围脖 / 小胡子
  if (V.beard && !(head === 'bandana') && !(head === 'helmet' && V.balaclava)) _buildBeard(headG, V.beard, beardM, add, RB);
  if (V.mustache && !V.beard) add(headG, RB(0.050, 0.013, 0.018, 0.006), beardM, 0, -0.043, _faceZ(0, -0.043) - 0.002, 0.12, 0, 0);
  if (V.sunglasses) {
    if (head !== 'helmet') _buildShades(headG, add, RB, darkLensM, gunM);
  }
  if (head === 'beanie' && V.goggles) {
    for (const sx of [-1, 1]) add(headG, RB(0.046, 0.040, 0.026, 0.010), rubberM, sx * 0.043, 0.022, _faceZ(0.043, 0.022) - 0.008);
    add(headG, RB(0.154, 0.048, 0.038, 0.015), rubberM, 0, 0.024, _faceZ(0, 0.024) - 0.014);
    add(headG, RB(0.134, 0.032, 0.018, 0.010), lensM, 0, 0.024, _faceZ(0, 0.024) - 0.031);
    add(headG, new THREE.TorusGeometry(0.113, 0.010, 6, 24), rubberM, 0, 0.048, 0.008, Math.PI / 2, 0, 0).scale.set(0.98, 1.0, 1.04);
  }
  if (head === 'beanie' && V.sunglasses) _buildShades(headG, add, RB, darkLensM, gunM);
  if (V.headset && head !== 'helmet') _buildHeadset(headG, add, RB, rubberM, accentM);
  if (V.scarf !== undefined && head !== 'shemagh') {
    add(headG, new THREE.TorusGeometry(0.073, 0.026, 10, 22), scarfM, 0, -0.106, 0.006, Math.PI / 2, 0, 0).scale.set(1.06, 1.0, 1.12);
    add(headG, RB(0.14, 0.09, 0.045, 0.018), scarfM, 0.018, -0.162, -0.070, 0.22, 0, 0.12);
  }
  headG.scale.setScalar(_HEAD_SCALE);   // v4.5：整头（含所有头饰/发型）统一按真人比例缩放；脖子已按 1/HS 预补偿
}

let _shadeCache = new Map();
function _shadeMat(mat, f) {
  const k = mat.uuid + '|' + f;
  if (_shadeCache.has(k)) return _shadeCache.get(k);
  const m = mat.clone(); m.color.multiplyScalar(f); _shadeCache.set(k, m); return m;
}

/* ══════════════════ v4.2：人物几何池 —— 所有角色共享同一份 BufferGeometry（800+ NPC 内存/加载大幅下降）
   通过 THREE 几何参数自动生成 key；同一造型的 Capsule / Sphere / Torus / Box 只创建一次 ══════════════════ */
const _geoPool = new Map();
export function _geoPoolSize() { return _geoPool.size; }
function _geoShare(geo) {
  // v4.5 修复：RoundedBoxGeometry 的 parameters 恒为 width=1/height=1/depth=1（子类未回写尺寸），
  // 按参数池化会把所有圆角盒压成同一个几何 → 脸/墨镜/装备/鼻子出现巨大的 1×1 块与长条。RB() 已自行按尺寸缓存，这里直接返回。
  if (geo.userData && geo.userData.noShare) return geo;
  const pr = geo.parameters;
  if (!pr) return geo;
  const k = geo.type + '|' + Object.values(pr).join(',');
  const hit = _geoPool.get(k);
  if (hit) return hit;
  _geoPool.set(k, geo);
  return geo;
}

/* v4.3 人体雕塑化：把 [半径, 高度] 控制点用 Catmull-Rom 平滑重采样后 LatheGeometry 旋转成形 ——
   取代「胶囊 + 小球」拼接，得到连续收放的肌肉 / 布料轮廓（大腿→膝→小腿→脚踝、三角肌→肱二头肌→肘、
   胸腔→腰→胯、颅骨→下颌），所有角色共享同一份几何。pts 需按 y 从小到大排列，两端 r≈0 自动封口。 */
function _latheGeo(key, pts, seg = 22, phiStart = 0, phiLength = Math.PI * 2) {
  const k = 'LAT|' + key + (phiLength < Math.PI * 2 ? '|P' + phiStart.toFixed(3) + ':' + phiLength.toFixed(3) : '');
  const hit = _geoPool.get(k);
  if (hit) return hit;
  const P = pts.map(q => new THREE.Vector2(Math.max(0, q[0]), q[1]));
  const out = [];
  const N = 6;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let j = 0; j < N; j++) {
      const t = j / N, t2 = t * t, t3 = t2 * t;
      const r = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push(new THREE.Vector2(Math.max(0.0006, r), y));
    }
  }
  out.push(P[P.length - 1].clone());
  const geo = new THREE.LatheGeometry(out, seg, phiStart, phiLength);
  geo.computeVertexNormals();
  geo.userData.noShare = true;   // v4.5：LatheGeometry.parameters.points 在 join(',') 时会变成 "[object Object]..."，
  _geoPool.set(k, geo);          // _geoShare 无法区分不同轮廓 → 会把腿/臂/躯干/胡须全部错误替换成同一个几何，必须跳过池化
  return geo;
}

/* ══════════════════ v5.0：解剖级手部建模（掌骨 / 大鱼际 / 四指三节关节 / 拇指两节 / 指甲 / 半指战术手套） ══════════════════
   局部坐标：原点 = 腕关节；-y = 指尖方向；-z = 掌心一侧（与旧版道具手 / 握枪手坐标约定一致，poseNpcArms 的贴掌道具无需改坐标）；
   +z = 手背方向。mode: 'relax' 自然垂手（指节微曲）/ 'grip' 抓握（指节蜷曲包握）。
   glove: 'none' 裸手 / 'fingerless' 半指战术手套（掌 + 近节覆手套，中远节露指 + 指甲）/ 'full' 全指手套。
   全部几何走 _geoPool 共享：CapsuleGeometry / SphereGeometry / BoxGeometry 按参数池化，手掌用 Lathe + 压扁椭圆截面。 */
const _NAIL_MAT = new THREE.MeshStandardMaterial({ color: 0xe9c6ae, roughness: 0.34, metalness: 0.02 });
function _capGeo(r, len) { return _geoShare(new THREE.CapsuleGeometry(r, Math.max(0.002, len), 4, 10)); }
function _unitSphere() { return _geoShare(new THREE.SphereGeometry(1, 12, 10)); }
function _buildHand(o) {
  const { sx, skinM, gloveM, rubberM, mode = 'relax', glove = 'none' } = o;
  const G = new THREE.Group();
  const handM = glove === 'none' ? skinM : gloveM;
  const grip = mode === 'grip';
  // ① 手掌：腕 → 掌根 → 掌心 → 掌指关节的连续 Lathe 轮廓，z 轴压到 0.44 得椭圆薄掌（厚约 3.4cm，旧版 8.5cm 方块）
  const palmGeo = _latheGeo('hand|palm', [
    [0.0006, 0.008], [0.022, 0.006], [0.0265, -0.003], [0.030, -0.014],
    [0.037, -0.026], [0.043, -0.042], [0.0445, -0.058], [0.0435, -0.072],
    [0.039, -0.085], [0.028, -0.092], [0.0006, -0.094],
  ], 22);
  const palm = new THREE.Mesh(palmGeo, handM); palm.scale.set(1, 1, 0.44); palm.castShadow = true; palm.receiveShadow = true; G.add(palm);
  // ② 大鱼际（拇指根部肌群）/ 小鱼际（小指侧肌群）→ 手掌不再是平板
  const thenar = new THREE.Mesh(_unitSphere(), handM);
  thenar.scale.set(0.0165, 0.027, 0.0090); thenar.position.set(-sx * 0.019, -0.031, -0.0075); thenar.castShadow = true; G.add(thenar);
  const hypot = new THREE.Mesh(_unitSphere(), handM);
  hypot.scale.set(0.0115, 0.027, 0.0080); hypot.position.set(sx * 0.026, -0.044, -0.0050); hypot.castShadow = true; G.add(hypot);
  // ③ 四指：食指 / 中指 / 无名指 / 小指 —— 每指三节（近节 / 中节 / 远节），关节球 + 渐细胶囊 + 指尖指甲
  //    x 位置按掌宽 8.6cm 排开；右手 (sx=+1) 拇指在 -x 侧
  const FD = [
    { x: -0.0315, l: [0.036, 0.024, 0.021], r: 0.0093, sp: -0.055 },   // 食指
    { x: -0.0105, l: [0.041, 0.027, 0.022], r: 0.0097, sp: 0.000 },    // 中指
    { x: 0.0108, l: [0.037, 0.025, 0.021], r: 0.0091, sp: 0.040 },     // 无名指
    { x: 0.0300, l: [0.028, 0.019, 0.017], r: 0.0081, sp: 0.090 },     // 小指
  ];
  const CURL_R = [[0.20, 0.32, 0.20], [0.24, 0.36, 0.22], [0.30, 0.42, 0.24], [0.36, 0.46, 0.26]];
  const CURL_G = [[0.95, 1.18, 0.52], [1.00, 1.24, 0.56], [1.04, 1.27, 0.58], [1.06, 1.28, 0.60]];
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const F = FD[i], CR = grip ? CURL_G[i] : CURL_R[i];
    const base = new THREE.Group();
    base.position.set(sx * F.x, -0.088, 0.004);
    base.rotation.set(CR[0], 0, sx * F.sp * (grip ? 0.25 : 1));
    G.add(base);
    // 掌指关节隆起（手背侧）
    const kn = new THREE.Mesh(_unitSphere(), handM);
    kn.scale.set(F.r * 1.12, F.r * 1.12, F.r * 1.02); kn.position.set(0, 0.001, 0.0045); base.add(kn);
    let prev = null;
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Group();
      if (k === 0) { base.add(seg); }
      else { seg.position.y = -F.l[k - 1]; seg.rotation.x = CR[k]; prev.add(seg); }
      const rr = F.r * (k === 2 ? 0.84 : k === 1 ? 0.95 : 1.0);
      const mat = glove === 'full' ? gloveM : (glove === 'fingerless' ? (k === 0 ? gloveM : skinM) : skinM);
      const mesh = new THREE.Mesh(_capGeo(rr, F.l[k] - 2 * rr), mat);
      mesh.position.y = -F.l[k] / 2; mesh.castShadow = true; mesh.receiveShadow = true; seg.add(mesh);
      // 指间关节球（中节起，让关节有骨节转折而不是直管）
      if (k > 0) { const jm = new THREE.Mesh(_unitSphere(), mat); jm.scale.set(rr * 1.06, rr * 1.06, rr * 1.02); seg.add(jm); }
      // 指甲（露出指尖时）
      if (k === 2 && mat === skinM) {
        const nl = new THREE.Mesh(_geoShare(new THREE.BoxGeometry(Math.max(0.008, rr * 1.25), F.l[2] * 0.60, 0.0028)), _NAIL_MAT);
        nl.position.set(0, -F.l[2] * 0.56, rr * 0.78); nl.rotation.x = -0.14; seg.add(nl);
      }
      prev = seg;
    }
    fingers.push(base);
  }
  // ④ 拇指：两节（近节 + 远节），从大鱼际侧斜向前下方伸出，抓握时内收包住握柄
  const th = new THREE.Group();
  th.position.set(-sx * 0.035, -0.024, -0.009);
  th.rotation.set(grip ? 0.66 : 0.30, 0, -sx * (grip ? 0.26 : 0.60));
  G.add(th);
  const TL = [0.036, 0.031], TR = [0.0124, 0.0106];
  {
    let prev = null;
    for (let k = 0; k < 2; k++) {
      const seg = new THREE.Group();
      if (k === 0) { seg.rotation.x = grip ? 0.18 : 0.22; th.add(seg); }
      else { seg.position.y = -TL[0]; seg.rotation.x = grip ? 0.72 : 0.30; prev.add(seg); }
      const rr = TR[k];
      const mat = glove === 'full' ? gloveM : (glove === 'fingerless' ? (k === 0 ? gloveM : skinM) : skinM);
      const mesh = new THREE.Mesh(_capGeo(rr, TL[k] - 2 * rr), mat);
      mesh.position.y = -TL[k] / 2; mesh.castShadow = true; mesh.receiveShadow = true; seg.add(mesh);
      const jm = new THREE.Mesh(_unitSphere(), k === 0 ? handM : mat); jm.scale.setScalar(rr * 1.08); seg.add(jm);
      if (k === 1 && mat === skinM) {
        const nl = new THREE.Mesh(_geoShare(new THREE.BoxGeometry(0.013, TL[1] * 0.56, 0.0028)), _NAIL_MAT);
        nl.position.set(0, -TL[1] * 0.54, rr * 0.78); nl.rotation.x = -0.14; seg.add(nl);
      }
      prev = seg;
    }
  }
  // ⑤ 手套细节：手背防撞护垫（横置胶囊压低）+ 腕口魔术贴束带
  if (glove !== 'none') {
    const guard = new THREE.Mesh(_capGeo(0.0068, 0.040), rubberM);
    guard.rotation.z = Math.PI / 2; guard.scale.z = 0.42; guard.position.set(0, -0.070, 0.0150); guard.castShadow = true; G.add(guard);
  }
  G.userData.fingers = fingers; G.userData.handMode = mode; G.userData.glove = glove;
  return G;
}

export function buildCharacter(team, style = null, variant = null) {
  const isCop = style === 'police', isCT = team === 'CT', isT = !isCT;
  const isNpc = typeof style === 'string' && style.indexOf('civilian') === 0;      // v1.7：市民 NPC（便装，无武器 / 无装具）
  const V = _resolveV(team, style, variant);                                      // v3.4：造型变体（发型 / 胡须 / 头饰 / 袖子 / 配色）
  const cat = isNpc ? V.cat : null;                                               // v4.2：NPC 职业分类（chef / clerk / guard / worker / medic / shopper / student / fitness）
  const idx = isNpc ? (V.idx || 0) : 0;                                          // v4.32：NPC 造型序号（街头职业服装 / 帽饰按 idx 做变体）
  const M = _charMats(team, style, V);
  const { uniM, pantsM, vestM, pouchM, beltM, gloveM, bootM, soleM, strapM, rubberM, skinM, skinShadeM, helmM, maskM, hairM, beardM, gunM, gunM2, steelM, brassM, lensM, darkLensM, accentM, goldM, eyeM, irisM, pupilM, glintM, nostrilM, mouthM, browM, lipM, patchM, capM, beanieM, scarfM, headbandM, shemaghM } = M;
  const g = new THREE.Group();
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(_geoShare(geo), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const beltP = beltM || pouchM;
  const RB = (w, h, d, r = 0.012, seg = 2) => {
    const rr = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
    const k = 'RB|' + w + '|' + h + '|' + d + '|' + rr + '|' + seg;
    let gg = _geoPool.get(k);
    if (!gg) { gg = new RoundedBoxGeometry(w, h, d, seg, rr); gg.userData.noShare = true; _geoPool.set(k, gg); }
    return gg;
  };

  /* ─────────────── 腿（髋部枢轴 y=0.84）：v4.3 整条裤腿用 Lathe 平滑雕塑（髋→大腿→膝→小腿→脚踝），不再胶囊拼球 ─────────────── */
  const mkLeg = (sx) => {
    const hip = new THREE.Group(); hip.position.set(sx * 0.096, 0.84, 0);
    // 连续裤腿：底(-0.71 裤脚) → 脚踝 → 小腿肚 → 膝 → 大腿 → 髋（封口）
    const legGeo = _latheGeo('leg|pants', [
      [0.0006, -0.706], [0.058, -0.702], [0.061, -0.685],
      [0.056, -0.64], [0.051, -0.59], [0.059, -0.53], [0.071, -0.45], [0.069, -0.39],
      [0.066, -0.34], [0.073, -0.275], [0.086, -0.20], [0.094, -0.12], [0.092, -0.045],
      [0.076, 0.005], [0.0006, 0.022],
    ], 22);
    add(hip, legGeo, pantsM, 0, 0, 0).scale.set(1, 1, 1.06);
    // 裤脚卷边 / 裤线（让布料有层次）
    add(hip, new THREE.TorusGeometry(0.060, 0.009, 6, 18), pantsM, 0, -0.686, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
    if (!isNpc) {
      add(hip, RB(0.045, 0.155, 0.115, 0.014), pantsM, sx * 0.086, -0.235, 0.005);           // 大腿侧袋
      add(hip, RB(0.05, 0.045, 0.12, 0.01), pouchM, sx * 0.082, -0.165, 0.005);               // 侧袋盖
      add(hip, RB(0.108, 0.135, 0.075, 0.03, 3), rubberM, 0, -0.405, -0.082);                 // 护膝（硬壳圆角板）
      add(hip, RB(0.085, 0.03, 0.045, 0.012), pouchM, 0, -0.34, -0.078, -0.2, 0, 0);
      for (const yy of [-0.365, -0.45]) add(hip, new THREE.TorusGeometry(0.074, 0.011, 6, 18), strapM, 0, yy, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
    } else {
      // 市民裤袋 + 裤缝
      add(hip, RB(0.012, 0.13, 0.092, 0.004), pantsM, sx * 0.090, -0.09, 0.004);
    }
    if (isNpc) {
      /* v4.3 市民休闲鞋 / 运动鞋（低帮，不再是战术长靴） */
      add(hip, new THREE.CylinderGeometry(0.050, 0.052, 0.075, 16), bootM, 0, -0.715, 0.004);            // 鞋帮 / 袜口
      add(hip, RB(0.132, 0.082, 0.255, 0.03, 3), bootM, 0, -0.776, -0.036);                              // 鞋身
      add(hip, RB(0.126, 0.062, 0.095, 0.026, 3), bootM, 0, -0.786, -0.145);                             // 鞋头（圆角）
      add(hip, RB(0.068, 0.052, 0.09, 0.02, 3), bootM, 0, -0.738, -0.012);                               // 鞋舌
      add(hip, RB(0.146, 0.036, 0.292, 0.014, 3), soleM, 0, -0.83, -0.05);                               // 鞋底
      add(hip, RB(0.138, 0.04, 0.06, 0.012), soleM, 0, -0.79, -0.175);                                   // 前包胶
      add(hip, RB(0.148, 0.03, 0.075, 0.012), soleM, 0, -0.80, 0.075);                                   // 后跟
      for (let i = 0; i < 3; i++) add(hip, RB(0.072, 0.010, 0.018, 0.004), soleM, 0, -0.752 - i * 0.021, -0.045 - i * 0.022, 0.35 + i * 0.15, 0, 0);
      add(hip, RB(0.012, 0.035, 0.11, 0.004), accentM, sx * 0.066, -0.79, -0.02);                       // 鞋侧装饰条
    } else {
      add(hip, new THREE.CylinderGeometry(0.058, 0.064, 0.15, 18), bootM, 0, -0.69, 0.004);              // 靴筒
      add(hip, new THREE.TorusGeometry(0.060, 0.012, 6, 16), rubberM, 0, -0.622, 0.004, Math.PI / 2, 0, 0);
      add(hip, RB(0.14, 0.105, 0.26, 0.03, 3), bootM, 0, -0.775, -0.042);                                // 靴面
      add(hip, RB(0.14, 0.082, 0.115, 0.032, 3), bootM, 0, -0.782, -0.15);                               // 钢头（圆角）
      add(hip, RB(0.15, 0.075, 0.075, 0.02), bootM, 0, -0.788, 0.075);                                   // 后跟
      add(hip, RB(0.156, 0.035, 0.31, 0.012), soleM, 0, -0.838, -0.04);                                  // 鞋底
      for (let i = 0; i < 3; i++) add(hip, new THREE.BoxGeometry(0.112, 0.012, 0.02), rubberM, 0, -0.706 - i * 0.028, -0.105 - i * 0.02, 0.3 + i * 0.2, 0, 0);
    }
    if (isNpc) { /* 市民：无枪套 / 匕首 */ } else if (sx > 0) {   // 右腿快拔枪套（腿挂板 + 手枪握把 + 两条绑带）
      add(hip, RB(0.03, 0.17, 0.11, 0.012), rubberM, 0.086, -0.255, -0.005);
      add(hip, RB(0.026, 0.055, 0.085, 0.008), gunM2, 0.106, -0.175, -0.02, 0, 0, 0.1);
      add(hip, RB(0.026, 0.03, 0.03, 0.006), gunM, 0.112, -0.145, 0.02, 0.3, 0, 0);
      for (const yy of [-0.19, -0.315]) add(hip, new THREE.TorusGeometry(0.081, 0.012, 5, 16), strapM, 0, yy, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
    } else {        // 左腿：止血带 + 战术匕首（刀鞘）
      add(hip, new THREE.TorusGeometry(0.072, 0.012, 5, 16), accentM, 0, -0.33, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
      add(hip, RB(0.03, 0.16, 0.06, 0.01), rubberM, -0.083, -0.14, 0.04, 0.1, 0, 0);
      add(hip, RB(0.028, 0.07, 0.032, 0.008), gunM2, -0.088, -0.045, 0.05, 0.1, 0, 0);
    }
    g.add(hip); return hip;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  /* ─────────────── 躯干（枢轴 y=1.12）：胸腔 + 背心 / 胸挂 + MOLLE + 弹匣包 + 电台 + 背包 + 腰带 ─────────────── */
  const torso = new THREE.Group(); torso.position.y = 1.12; torso.scale.x = 0.86; g.add(torso);
  /* v4.3：躯干整身 Lathe 雕塑 —— 胯→腰（收腰）→肋→胸（最宽）→肩斜方肌→颈根，连续曲面取代「腰筒 + 胸球 + 肩锥」 */
  add(torso, _latheGeo('torso|shirt', [
    [0.0006, -0.330], [0.120, -0.325], [0.150, -0.300], [0.168, -0.255], [0.182, -0.205], [0.186, -0.150], [0.174, -0.085],
    [0.156, -0.030], [0.152, 0.020], [0.162, 0.075], [0.180, 0.145], [0.198, 0.220],
    [0.212, 0.300], [0.214, 0.365], [0.204, 0.418], [0.176, 0.455], [0.128, 0.480],
    [0.086, 0.498], [0.066, 0.514], [0.060, 0.528], [0.030, 0.540], [0.0006, 0.543],
  ], 26), uniM, 0, 0, 0).scale.set(1, 1, 0.60);
  // 胸肌 / 肩胛的浅起伏 + 脊沟（穿衬衫时看得出人体结构）
  for (const sx of [-1, 1]) add(torso, RB(0.146, 0.115, 0.045, 0.028, 3), uniM, sx * 0.088, 0.325, -0.112, 0.08, 0, sx * -0.04);
  add(torso, RB(0.05, 0.3, 0.03, 0.02, 3), _shadeMat(uniM, 0.86), 0, 0.22, 0.118);
  add(torso, new THREE.TorusGeometry(0.060, 0.022, 8, 22), uniM, 0, 0.512, 0.004, Math.PI / 2, 0, 0);          // 领口罗纹
  if (isT) {
    // T：胸挂（前面板 + 弹匣袋 ×4 + 肩带）+ 背后帆布包 + 斜挎弹链
    add(torso, RB(0.32, 0.19, 0.07, 0.02, 3), vestM, 0, 0.235, -0.115);
    for (let i = 0; i < 4; i++) { const px = -0.115 + i * 0.077; add(torso, RB(0.066, 0.125, 0.055, 0.012), pouchM, px, 0.205, -0.16); add(torso, RB(0.07, 0.028, 0.06, 0.008), strapM, px, 0.262, -0.162); add(torso, RB(0.024, 0.07, 0.02, 0.006), gunM2, px, 0.275, -0.172, 0.15, 0, 0); }
    for (const sx of [-1, 1]) add(torso, RB(0.07, 0.03, 0.30, 0.012), vestM, sx * 0.105, 0.468, 0, 0.05, 0, sx * 0.1);
    add(torso, RB(0.27, 0.3, 0.13, 0.035, 3), pouchM, 0, 0.3, 0.2);                                           // 帆布背包
    add(torso, RB(0.19, 0.13, 0.05, 0.02), vestM, 0, 0.25, 0.275);
    add(torso, new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), strapM, 0.11, 0.45, 0.245, 0.55, 0, 0);      // 卷起的毯子
    for (const sx of [-1, 1]) add(torso, RB(0.05, 0.28, 0.025, 0.01), strapM, sx * 0.12, 0.33, -0.14, 0, 0, sx * 0.22);
    // 斜挎弹链 + 子弹
    add(torso, RB(0.045, 0.62, 0.022, 0.008), strapM, 0, 0.3, -0.162, 0, 0, 0.72);
    for (let i = 0; i < 6; i++) { const t = i / 5; add(torso, new THREE.CylinderGeometry(0.0095, 0.0095, 0.055, 8), brassM, 0.14 - t * 0.2, 0.38 - t * 0.17, -0.176, 0.25, 0, 0); add(torso, new THREE.SphereGeometry(0.0095, 6, 6), brassM, 0.14 - t * 0.2, 0.405 - t * 0.17, -0.176); }
  } else if (isNpc) {
    // v1.7 市民：便装衬衫 —— 门襟纽扣 + 领口翻领 + 左胸工牌（部分职业）/ 口袋 + 腰带
    add(torso, new THREE.BoxGeometry(0.022, 0.42, 0.012), strapM, 0, 0.25, -0.163);                      // 门襟
    for (let i = 0; i < 5; i++) add(torso, new THREE.SphereGeometry(0.011, 8, 6), accentM, 0, 0.44 - i * 0.085, -0.17);
    for (const sx of [-1, 1]) {
      add(torso, RB(0.075, 0.05, 0.02, 0.008), uniM, sx * 0.075, 0.488, -0.1, 0.3, 0, sx * 0.45);        // 翻领
      add(torso, RB(0.06, 0.1, 0.03, 0.01), strapM, sx * 0.105, 0.13, -0.152);                              // 低腰口袋（衬衫下摆）
    }
    add(torso, new THREE.CylinderGeometry(0.05, 0.062, 0.055, 14), uniM, 0, 0.498, 0.004);                 // 立起的衣领
    add(torso, RB(0.095, 0.065, 0.014, 0.006), accentM, 0.105, 0.36, -0.156);                              // 左胸工牌（彩色边框）
    add(torso, RB(0.07, 0.04, 0.018, 0.006), plainMat('npcbadge', 0xf2f4f6, 0.5, 0.1), 0.105, 0.36, -0.165); // 工牌白底
    add(torso, RB(0.1, 0.09, 0.03, 0.01), pantsM, -0.12, 0.2, -0.148);                                     // 胸袋
    add(torso, RB(0.012, 0.12, 0.012, 0.004), gunM2, -0.12, 0.26, -0.16);                                  // 插在胸袋的笔
    add(torso, new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8), goldM, -0.12, 0.33, -0.16);
    /* ───── v4.2：职业化服装层（围裙 / 白大褂 / 反光背心 / 制服 / 书包 / 工牌挂绳 / 工具腰带）───── */
    if (cat === 'chef') {
      const apronM = clothMat('npcm:apron:chef', 0xe9e4d6, { kind: 'weave', weave: 5, contrast: 0.05, repeat: 3, rough: 0.88 });
      add(torso, RB(0.28, 0.34, 0.03, 0.012), apronM, 0, 0.25, -0.17);
      add(torso, RB(0.34, 0.12, 0.04, 0.012), apronM, 0, 0.012, -0.168);
      for (const sx of [-1, 1]) add(torso, RB(0.032, 0.3, 0.035, 0.01), apronM, sx * 0.09, 0.4, -0.158, 0, 0, sx * 0.14);
      add(torso, RB(0.34, 0.035, 0.04, 0.01), apronM, 0, 0.04, 0.155);
      for (const sx of [-1, 1]) add(torso, RB(0.038, 0.22, 0.02, 0.008), apronM, sx * 0.055, -0.065, 0.176, 0.1, 0, sx * 0.15);
    } else if (cat === 'waiter') {
      const apronM = clothMat('npcm:apron:waiter', 0x262a30, { kind: 'weave', weave: 5, contrast: 0.05, repeat: 3, rough: 0.88 });
      add(torso, RB(0.35, 0.27, 0.035, 0.012), apronM, 0, -0.055, -0.163);
      add(torso, RB(0.37, 0.04, 0.04, 0.01), apronM, 0, 0.035, 0.145);
    } else if (cat === 'medic') {
      const coatM = clothMat('npcm:coat:white', 0xe8edf0, { kind: 'weave', weave: 5, contrast: 0.04, repeat: 3, rough: 0.86 });
      const tubeM = plainMat('npcm:tube', 0x22262c, 0.5, 0.3);
      add(torso, RB(0.355, 0.5, 0.045, 0.018), coatM, 0, -0.05, 0.14);
      for (const sx of [-1, 1]) {
        add(torso, RB(0.155, 0.5, 0.045, 0.016), coatM, sx * 0.096, -0.06, -0.16);
        add(torso, RB(0.085, 0.06, 0.026, 0.01), coatM, sx * 0.085, 0.452, -0.14, 0.2, 0, sx * 0.42);
      }
      add(torso, new THREE.TorusGeometry(0.092, 0.011, 6, 20), tubeM, 0, 0.445, -0.12, 0.25, 0, 0).scale.set(1.05, 0.6, 1.2);
      add(torso, RB(0.012, 0.23, 0.012, 0.004), tubeM, 0.075, 0.29, -0.178, 0, 0, 0.18);
      add(torso, new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), steelM, 0.04, 0.2, -0.192, Math.PI / 2, 0, 0);
      add(torso, RB(0.05, 0.4, 0.012, 0.004), plainMat('npcm:coatbtn', 0x8aa2b2, 0.4, 0.2), 0, -0.02, -0.186);
    } else if (cat === 'worker') {
      const hiM = clothMat('npcm:hivis:o', 0xe8752a, { kind: 'grid', weave: 4, repeat: 2, rough: 0.76 });
      const rfM = plainMat('npcm:refl', 0xe6eef4, 0.3, 0.1, { emissive: 0x8899a6, emissiveIntensity: 0.35 });
      add(torso, RB(0.37, 0.35, 0.03, 0.014), hiM, 0, 0.28, -0.152);
      for (const yy of [0.19, 0.36]) add(torso, RB(0.37, 0.045, 0.034, 0.008), rfM, 0, yy, -0.157);
      add(torso, RB(0.36, 0.35, 0.03, 0.014), hiM, 0, 0.28, 0.162);
      add(torso, RB(0.34, 0.045, 0.034, 0.008), rfM, 0, 0.3, 0.168);
      add(torso, RB(0.42, 0.075, 0.29, 0.02), strapM, 0, 0.0, 0);
      add(torso, RB(0.085, 0.14, 0.06, 0.012), rubberM, 0.17, -0.055, -0.1);
      add(torso, RB(0.05, 0.16, 0.05, 0.01), steelM, 0.17, -0.02, -0.1);
      add(torso, RB(0.09, 0.13, 0.06, 0.012), rubberM, -0.17, -0.06, 0.04);
    } else if (cat === 'guard') {
      const vM = plainMat('npcm:secv', 0x1b2634, 0.82, 0.05);
      add(torso, RB(0.36, 0.35, 0.028, 0.014), vM, 0, 0.28, -0.153);
      add(torso, RB(0.12, 0.045, 0.02, 0.006), goldM, 0.1, 0.39, -0.17);
      add(torso, RB(0.065, 0.12, 0.04, 0.012), rubberM, -0.15, 0.04, -0.13);
      add(torso, new THREE.CylinderGeometry(0.007, 0.007, 0.22, 6), rubberM, -0.155, 0.2, -0.12);
      add(torso, RB(0.14, 0.05, 0.02, 0.006), rubberM, 0, 0.16, -0.16);
    } else if (cat === 'student') {
      for (const sx of [-1, 1]) add(torso, RB(0.06, 0.3, 0.025, 0.01), strapM, sx * 0.1, 0.32, -0.158, 0.06, 0, sx * 0.1);
      add(torso, RB(0.26, 0.32, 0.13, 0.035, 3), pouchM, 0, 0.3, 0.215);
      add(torso, RB(0.18, 0.11, 0.045, 0.018), uniM, 0, 0.27, 0.288);
    } else if (cat === 'clerk') {
      add(torso, RB(0.032, 0.26, 0.02, 0.006), accentM, 0.028, 0.36, -0.158, 0, 0, 0.52);
      add(torso, RB(0.032, 0.26, 0.02, 0.006), accentM, -0.028, 0.36, -0.158, 0, 0, -0.52);
    } else if (cat === 'vendor') {
      // v4.32：摊主 —— 彩色围裙 + 围裙口袋（点单本）+ 后腰系带
      const ac = [0x9b2c22, 0x1f6a80, 0x2f6a3a, 0x8a5a2a, 0xb04a7a][idx % 5];
      const apronM = clothMat('npcm:apron:vendor:' + ac, ac, { kind: 'weave', weave: 5, contrast: 0.06, repeat: 3, rough: 0.86 });
      add(torso, RB(0.30, 0.42, 0.03, 0.012), apronM, 0, 0.16, -0.166);
      add(torso, RB(0.34, 0.14, 0.035, 0.012), apronM, 0, -0.12, -0.15);
      for (const sx of [-1, 1]) add(torso, RB(0.032, 0.34, 0.03, 0.01), apronM, sx * 0.095, 0.42, -0.156, 0, 0, sx * 0.12);
      add(torso, RB(0.34, 0.03, 0.035, 0.008), apronM, 0, -0.03, 0.15);
      add(torso, RB(0.13, 0.10, 0.02, 0.008), apronM, 0.0, 0.07, -0.182);
      add(torso, RB(0.10, 0.05, 0.018, 0.006), plainMat('npcm:orderpad', 0xf2efe4, 0.7, 0.05), 0.05, 0.14, -0.181);
    } else if (cat === 'beggar') {
      // v4.32：乞丐 —— 打补丁的破旧外套 + 肩上的旧毯子 + 腰间麻绳
      const ragM = clothMat('npcm:rag:' + (idx % 2 ? 'a' : 'b'), idx % 2 ? 0x4a4238 : 0x3f3a34, { kind: 'weave', weave: 3, contrast: 0.14, repeat: 4, rough: 0.95 });
      const ragP = clothMat('npcm:ragp', 0x6a5a44, { kind: 'weave', weave: 2, contrast: 0.2, repeat: 5, rough: 0.95 });
      const ropeM = plainMat('npcm:rope', 0x9a8a5a, 0.9, 0.02);
      for (const sx of [-1, 1]) add(torso, RB(0.16, 0.2, 0.03, 0.01), ragM, sx * 0.09, -0.1, -0.148, 0, 0, sx * 0.08);
      add(torso, RB(0.13, 0.12, 0.018, 0.008), ragP, -0.1, 0.26, -0.168, 0, 0, 0.3);
      add(torso, RB(0.1, 0.1, 0.018, 0.008), ragP, 0.11, 0.14, -0.166, 0, 0, -0.2);
      add(torso, RB(0.37, 0.14, 0.3, 0.03), ragM, 0, 0.455, 0.02, 0, 0, 0);
      add(torso, RB(0.36, 0.3, 0.04, 0.02), ragM, 0, 0.33, 0.172);
      add(torso, new THREE.TorusGeometry(0.2, 0.018, 6, 20), ropeM, 0, 0.02, 0).scale.set(1.0, 1, 0.72);
    } else if (cat === 'artist') {
      // v4.32：街头艺人 —— 敞开的花马甲 + 吉他挎带（吉他本体挂在 arms 组）
      const vestA = clothMat('npcm:artv:' + (idx % 3), [0x6a2a4a, 0x2a4a6a, 0x3a5a2a][idx % 3], { kind: 'weave', weave: 4, contrast: 0.1, repeat: 3, rough: 0.86 });
      add(torso, RB(0.13, 0.42, 0.03, 0.012), vestA, -0.1, 0.2, -0.162); add(torso, RB(0.13, 0.42, 0.03, 0.012), vestA, 0.1, 0.2, -0.162);
      add(torso, RB(0.045, 0.62, 0.022, 0.008), strapM, 0, 0.28, -0.166, 0, 0, -0.78);
      add(torso, RB(0.045, 0.5, 0.022, 0.008), strapM, 0, 0.3, 0.16, 0, 0, -0.78);
    } else if (cat === 'craft') {
      // v4.32：手艺人（擦鞋 / 算命 / 画师 / 卖报）—— 多口袋工作马甲
      const wvM = clothMat('npcm:craftv:' + (idx % 3), [0x6a5a3a, 0x2a2a3a, 0x4a5a68][idx % 3], { kind: 'weave', weave: 4, contrast: 0.09, repeat: 3, rough: 0.9 });
      add(torso, RB(0.3, 0.36, 0.03, 0.012), wvM, 0, 0.2, -0.16);
      for (const sx of [-1, 0, 1]) add(torso, RB(0.075, 0.075, 0.035, 0.008), wvM, sx * 0.1, 0.09, -0.176);
      add(torso, RB(0.2, 0.05, 0.03, 0.008), wvM, 0, 0.41, -0.155);
    } else if (cat === 'warden') {
      // v4.32：交通协管员 —— 橙黄反光背心 + 反光条 + 哨子
      const hiM = clothMat('npcm:hivis:w', 0xf2a01e, { kind: 'grid', weave: 4, repeat: 2, rough: 0.74 });
      const rfM = plainMat('npcm:refl', 0xe6eef4, 0.3, 0.1, { emissive: 0x8899a6, emissiveIntensity: 0.4 });
      add(torso, RB(0.37, 0.36, 0.03, 0.014), hiM, 0, 0.27, -0.152);
      for (const yy of [0.17, 0.34]) add(torso, RB(0.37, 0.05, 0.034, 0.008), rfM, 0, yy, -0.157);
      for (const sx of [-0.1, 0.1]) add(torso, RB(0.045, 0.36, 0.034, 0.008), rfM, sx, 0.27, -0.158);
      add(torso, RB(0.36, 0.36, 0.03, 0.014), hiM, 0, 0.27, 0.162);
      add(torso, RB(0.34, 0.05, 0.034, 0.008), rfM, 0, 0.3, 0.168);
      add(torso, RB(0.04, 0.045, 0.025, 0.008), steelM, 0.05, 0.44, -0.168);
    } else if (cat === 'photo') {
      // v4.32：街头摄影师 —— 多口袋摄影马甲 + 挂脖相机背带
      const pm = clothMat('npcm:photov:' + (idx % 2), idx % 2 ? 0x4a5a4a : 0x5a5348, { kind: 'weave', weave: 4, contrast: 0.09, repeat: 3, rough: 0.9 });
      add(torso, RB(0.3, 0.38, 0.03, 0.012), pm, 0, 0.2, -0.16);
      for (const sx of [-1, 1]) add(torso, RB(0.085, 0.09, 0.04, 0.01), pm, sx * 0.09, 0.12, -0.176);
      add(torso, new THREE.TorusGeometry(0.062, 0.011, 6, 20), plainMat('npcm:camsb', 0x1a1c20, 0.6, 0.1), 0, 0.47, 0.0, Math.PI / 2, 0, 0);
    }
  } else {
    // CT / 警员：插板背心（前后插板 + 肩带 + 腰封 + MOLLE + 弹匣袋 + 勤务包 + 电台）
    add(torso, RB(isCop ? 0.31 : 0.34, isCop ? 0.31 : 0.36, 0.075, 0.022, 3), vestM, 0, 0.3, -0.115);
    add(torso, RB(isCop ? 0.31 : 0.33, isCop ? 0.32 : 0.37, 0.07, 0.022, 3), vestM, 0, 0.3, 0.13);
    add(torso, RB(isCop ? 0.36 : 0.40, 0.15, 0.28, 0.03), beltP, 0, 0.115, 0);
    for (const sx of [-1, 1]) add(torso, RB(0.075, 0.035, 0.31, 0.012), vestM, sx * 0.112, 0.468, 0, 0.06, 0, sx * 0.12);
    for (let i = 0; i < 4; i++) add(torso, new THREE.BoxGeometry(0.28, 0.014, 0.01), strapM, 0, 0.205 + i * 0.058, -0.155);   // MOLLE 横带
    for (const sx of [-1, 0, 1]) { add(torso, RB(0.088, 0.13, 0.06, 0.014), pouchM, sx * 0.095, 0.15, -0.17); add(torso, RB(0.092, 0.03, 0.066, 0.01), strapM, sx * 0.095, 0.208, -0.172); }
    add(torso, RB(0.17, 0.095, 0.035, 0.01), pouchM, 0.02, 0.395, -0.15);                                      // 胸前面板（贴队章）
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.058), patchM); patch.position.set(0.02, 0.397, -0.169); torso.add(patch);
    add(torso, RB(0.058, 0.115, 0.04, 0.012), rubberM, -0.15, 0.37, -0.148);                                   // 电台
    add(torso, new THREE.BoxGeometry(0.03, 0.05, 0.008), accentM, -0.15, 0.405, -0.17);
    add(torso, new THREE.CylinderGeometry(0.007, 0.007, 0.24, 6), rubberM, -0.155, 0.53, -0.14);
    add(torso, new THREE.CylinderGeometry(0.012, 0.008, 0.03, 8), rubberM, -0.155, 0.65, -0.14);
    add(torso, RB(0.075, 0.105, 0.065, 0.016), beltP, 0.15, -0.005, 0.105);                                        // 腰包
    add(torso, RB(0.07, 0.095, 0.06, 0.014), beltP, -0.15, -0.005, 0.095);
    add(torso, new THREE.CylinderGeometry(0.04, 0.04, 0.14, 12), beltP, -0.04, -0.03, 0.15);                  // 水壶
    // 警员：荧光背心 + 反光条；CT：背包
    if (isCop) { for (const sx of [-1, 1]) { add(torso, RB(0.075, 0.022, 0.11, 0.008), plainMat('epau', 0x1b3457, 0.7, 0.05), sx * 0.125, 0.5, 0); add(torso, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8), goldM, sx * 0.15, 0.513, 0); } add(torso, RB(0.36, 0.05, 0.022, 0.008), plainMat('refl', 0xdfe8ef, 0.35, 0.1, { emissive: 0x6a7a85, emissiveIntensity: 0.35 }), 0, 0.4, -0.156); add(torso, RB(0.36, 0.05, 0.022, 0.008), plainMat('refl', 0xdfe8ef, 0.35, 0.1, { emissive: 0x6a7a85, emissiveIntensity: 0.35 }), 0, 0.2, -0.156); add(torso, RB(0.30, 0.05, 0.022, 0.008), plainMat('refl', 0xdfe8ef, 0.35, 0.1, { emissive: 0x6a7a85, emissiveIntensity: 0.35 }), 0, 0.3, 0.168); add(torso, RB(0.12, 0.09, 0.03, 0.01), rubberM, 0.12, 0.4, -0.15); }
    else { for (const sx of [-1, 1]) add(torso, new THREE.SphereGeometry(0.095, 14, 10), pouchM, sx * 0.245, 0.452, -0.01).scale.set(0.98, 0.45, 0.98); add(torso, RB(0.29, 0.31, 0.13, 0.035, 3), pouchM, 0, 0.31, 0.215); add(torso, RB(0.2, 0.14, 0.05, 0.02), vestM, 0, 0.25, 0.29); add(torso, RB(0.22, 0.018, 0.02, 0.006), accentM, 0, 0.345, 0.285); add(torso, new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), rubberM, 0.11, 0.52, 0.235); }
  }
  /* v4.3：躯干 Lathe 胸腔比旧版球体略薄（前表面 z≈-0.128），把原先贴在旧胸前的装饰件（背心面板 / 围裙 / 胸挂 /
     工牌 / 口袋 / 背包等）沿 Z 向躯干收拢 2cm，避免浮空；贴身层（腰包 / 肩带 / 胸肌）保持不变 */
  for (const ch of torso.children) {
    const z = ch.position.z;
    if (z < -0.137) ch.position.z = z + 0.020;
    else if (z > 0.135) ch.position.z = z - 0.020;
  }
  add(torso, RB(0.285, 0.13, 0.175, 0.045, 3), pantsM, 0, -0.150, 0);                                                  // 骨盆 / 胯（v4.5：缩小收薄，嵌进 Lathe 下摆）
  add(torso, RB(0.4, 0.065, 0.285, 0.025), strapM, 0, 0.0, 0);                                                  // 腰带
  add(torso, RB(0.08, 0.05, 0.022, 0.008), steelM, 0, 0.0, -0.148);                                             // 皮带扣
  if (isNpc) {   // v4.57：市民外观 3.0 —— 背包 / 斜挎包 / 托特包 / 腰包 / 挂伞（按造型 key 哈希稳定分配；在 z 向收拢之后叠加，不受旧位移影响）
    _citizenWardrobeBody(torso, { add, RB, V, cat, idx, hash: _hashStr('cwb|' + (V.key || ('npc' + idx))) });
  }

  /* ─────────────── 头（枢轴 y=1.68）：v3.4 写实头雕 + 多套头饰（不戴头盔的 T / 棒球帽 / 冷帽 / 格纹头巾 / 头盔）─────────────── */
  const headG = new THREE.Group(); headG.position.y = 1.74; g.add(headG);   // v4.5：头整体上移 6cm，原先下巴/嘴被躯干领口罗纹（world y≈1.63）盖住
  _buildHeadG(headG, { isT, isCT, isCop, isNpc, V, M, add, RB });

  /* ─────────────── 手臂（肩部枢轴 y=1.40）：三角肌 + 上臂 + 肘垫 + 前臂 + 手套(掌/四指/拇指) + 步枪 ─────────────── */
  const arms = new THREE.Group(); arms.position.set(0, 1.40, 0); g.add(arms);
  /* v4.3：NPC 袖子模式 —— short 短袖露前臂 / rolled 卷袖到手肘 / long 长袖 */
  const sleeveMode = isNpc
    ? ((cat === 'fitness' || cat === 'shopper' || cat === 'student' || cat === 'waiter') ? 'short' : ((cat === 'chef' || cat === 'worker' || cat === 'vendor' || cat === 'craft' || cat === 'artist') ? 'rolled' : 'long'))
    : (V.shortSleeve ? 'rolled' : 'long');
  const mkNpcArm = (sx) => {
    // v4.3：自然垂臂 —— 肩→三角肌→肱二头肌→肘→前臂→腕用 Lathe 连续雕塑，前臂再分节可弯
    const a = new THREE.Group(); a.position.set(sx * 0.221, 0, 0);
    const skinUpper = sleeveMode === 'short';
    const armGeo = _latheGeo('arm|upper', [
      [0.0006, -0.306], [0.038, -0.302], [0.043, -0.272], [0.045, -0.230],
      [0.049, -0.175], [0.054, -0.115], [0.053, -0.075], [0.058, -0.035],
      [0.061, 0.000], [0.053, 0.024], [0.030, 0.037], [0.0006, 0.039],
    ], 20);
    add(a, armGeo, skinUpper ? skinM : uniM, 0, 0.030, 0).scale.set(1, 1, 1.04);   // v4.5：上移 3cm 让肩头没入斜方肌，不再像一颗球搭在肩上
    if (sleeveMode === 'short') {
      // 短袖袖管（盖住肩与大臂上半 + 袖口卷边）
      add(a, _latheGeo('arm|sleeve', [
        [0.0006, -0.118], [0.047, -0.112], [0.055, -0.095], [0.062, -0.050],
        [0.067, -0.010], [0.067, 0.012], [0.056, 0.032], [0.032, 0.044], [0.0006, 0.046],
      ], 20), uniM, 0, 0, 0).scale.set(1, 1, 1.06);
      add(a, new THREE.TorusGeometry(0.050, 0.010, 6, 18), uniM, 0, -0.116, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.04);
    } else {
      // 袖口（卷袖到肘上 / 长袖到腕）
    }
    const foreSkin = sleeveMode === 'short' || sleeveMode === 'rolled';
    const foreM = foreSkin ? skinM : uniM;
    const fore = new THREE.Group(); fore.position.set(0, -0.285, 0); fore.rotation.x = 0.055; a.add(fore);
    const foreGeo = _latheGeo('arm|fore', [
      [0.0006, -0.276], [0.026, -0.272], [0.030, -0.246], [0.034, -0.215],
      [0.041, -0.160], [0.047, -0.105], [0.046, -0.050], [0.045, 0.000],
      [0.036, 0.019], [0.0006, 0.021],
    ], 20);
    add(fore, foreGeo, foreM, 0, -0.004, -0.004).scale.set(1, 1, 1.03);
    if (sleeveMode === 'rolled') add(fore, new THREE.TorusGeometry(0.047, 0.011, 6, 18), uniM, 0, -0.006, -0.004, Math.PI / 2, 0, 0);
    else if (sleeveMode === 'long') add(fore, new THREE.TorusGeometry(0.031, 0.010, 6, 18), uniM, 0, -0.246, -0.004, Math.PI / 2, 0, 0);
    // 腕表 / 手环（左手）
    if (sx < 0 && sleeveMode !== 'long') add(fore, new THREE.TorusGeometry(0.032, 0.008, 6, 18), cat === 'fitness' ? accentM : rubberM, 0, -0.232, -0.004, Math.PI / 2, 0, 0);
    // v5.0：解剖级手部（三节手指 + 两节拇指 + 手掌/大鱼际/指甲；工人 / 保安戴半指战术手套）
    const hand = _buildHand({ sx, skinM, gloveM, rubberM, mode: 'relax', glove: (cat === 'worker' || cat === 'guard') ? 'fingerless' : 'none' });
    hand.position.set(0, -0.289, -0.010); hand.rotation.set(-0.06, 0, 0); fore.add(hand);
    a.userData.fore = fore; a.userData.hand = hand;
    arms.add(a); return a;
  };
  const mkArm = (sx) => {
    if (isNpc) return mkNpcArm(sx);
    const a = new THREE.Group(); a.position.set(sx * 0.228, 0, 0);
    // 三角肌（Lathe 圆顶，不再是球）
    add(a, _latheGeo('arm|delt', [
      [0.0006, -0.086], [0.040, -0.080], [0.054, -0.056], [0.062, -0.028],
      [0.066, 0.000], [0.058, 0.028], [0.040, 0.048], [0.018, 0.058], [0.0006, 0.060],
    ], 20), uniM, 0, 0.020, -0.02).scale.set(0.95, 0.94, 0.92);   // v4.5：Lathe 不再被错误池化后三角肌恢复真实大小，整体再收 6% 避免像肩垫球
    // v4.2：肩章 / 肩垫 + 上臂绑带 + 袖口卷边
    if (isCT) add(a, RB(0.09, 0.05, 0.045, 0.016), rubberM, sx * 0.045, 0.042, -0.01, 0, 0, sx * 0.2);
    if (isT) add(a, new THREE.TorusGeometry(0.052, 0.011, 6, 14), accentM, 0, -0.13, -0.095, -0.78 + Math.PI / 2, 0, 0);
    // v5.0：两段式 IK 手臂（肩 S → 肘 E → 腕 W）：上臂 / 前臂 / 袖口 / 腕表 / 护肘 全部按真实手腕目标求解，袖子不再与手掌脱节
    const L1 = 0.306, L2 = 0.276;
    {
      const S = new THREE.Vector3(0, 0.035, -0.015);
      const W = sx > 0 ? new THREE.Vector3(0.084 - sx * 0.228, -0.222, -0.177)
                       : new THREE.Vector3(0.0 - sx * 0.228, -0.180, -0.450);
      const dv = W.clone().sub(S); let d = dv.length(); const maxD = L1 + L2 - 0.015;
      if (d > maxD) { dv.multiplyScalar(maxD / d); d = maxD; }
      const dir = dv.clone().normalize();
      const a1 = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const hh = Math.sqrt(Math.max(0.0004, L1 * L1 - a1 * a1));
      const pole = new THREE.Vector3(sx * 0.75, -0.95, 0.30);
      pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const E = S.clone().add(dir.clone().multiplyScalar(a1)).add(pole.clone().multiplyScalar(hh));
      const qU = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), E.clone().sub(S).normalize());
      const qF = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), W.clone().sub(E).normalize());
      const UG = new THREE.Group(); UG.position.copy(S); UG.quaternion.copy(qU); a.add(UG);
      add(UG, _latheGeo('arm|upper', [
        [0.0006, -0.306], [0.038, -0.302], [0.043, -0.272], [0.045, -0.230],
        [0.049, -0.175], [0.054, -0.115], [0.053, -0.075], [0.058, -0.035],
        [0.061, 0.000], [0.053, 0.024], [0.030, 0.037], [0.0006, 0.039],
      ], 20), uniM, 0, 0, 0).scale.set(1, 1, 1.04);
      const EG = new THREE.Group(); EG.position.copy(E); EG.quaternion.copy(qF); a.add(EG);
      add(EG, _unitSphere(), uniM, 0, 0, 0).scale.setScalar(0.043);                         // 肘关节球（遮接缝）
      add(EG, RB(0.082, 0.095, 0.084, 0.030, 3), isCT ? rubberM : pouchM, 0, 0.0, 0);       // 肘部护垫 / 硬壳
      const FG = new THREE.Group(); FG.position.copy(E); FG.quaternion.copy(qF); a.add(FG);
      add(FG, _latheGeo('arm|fore', [
        [0.0006, -0.276], [0.026, -0.272], [0.030, -0.246], [0.034, -0.215],
        [0.041, -0.160], [0.047, -0.105], [0.046, -0.050], [0.045, 0.000],
        [0.036, 0.019], [0.0006, 0.021],
      ], 20), V.shortSleeve ? skinM : uniM, 0, 0, 0).scale.set(1, 1, 1.03);
      add(FG, new THREE.TorusGeometry(0.0405, 0.0105, 6, 16), gloveM, 0, -0.243, 0, Math.PI / 2, 0, 0);   // 手套口 / 袖口束环
      add(FG, new THREE.TorusGeometry(0.0415, 0.0075, 5, 16), strapM, 0, -0.150, 0, Math.PI / 2, 0, 0);    // 前臂绑带
      if (sx < 0) add(FG, new THREE.CylinderGeometry(0.0315, 0.0315, 0.021, 14), rubberM, 0, -0.261, 0);   // 左腕战术手表
    }
    // v5.0：握枪手 —— 解剖级抓握手（半指战术手套 + 蜷曲三节手指包握枪柄 / 护木，指甲露出；不再是两个大黑方块拳套）
    const hand = _buildHand({ sx, skinM, gloveM, rubberM, mode: 'grip', glove: 'fingerless' });
    if (sx > 0) {
      // 右手：掌心朝 -x，四指向前（-z）绕握把左侧包握，腕在握把右侧后方
      hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
      hand.position.set(0.084 - sx * 0.228, -0.222, -0.189);
    } else {
      // 左手：掌心朝上（+y）托住护木后段 / 弹匣井，四指横过枪身向 +x，拇指朝后贴机匣左侧
      hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)));
      hand.position.set(0.0 - sx * 0.228, -0.185, -0.46);
    }
    a.add(hand); a.userData.hand = hand;
    arms.add(a); return a;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  if (isNpc) poseNpcArms(armL, armR, { cat, idx: V.idx || 0, M, add, RB, headG, V });

  /* ─────────────── 步枪（arms 局部坐标）：机匣 / 导轨 / 护木 / 红点镜 / 弹匣 / 枪托 / 枪灯 / 前握把 ─────────────── */
  const gun = new THREE.Group(); gun.position.set(0.05, -0.14, -0.36); arms.add(gun);
  add(gun, RB(0.05, 0.074, 0.3, 0.008), gunM, 0, 0, -0.02);
  add(gun, RB(0.058, 0.03, 0.2, 0.008), gunM, 0, 0.05, -0.02);
  for (let i = 0; i < 9; i++) add(gun, new THREE.BoxGeometry(0.036, 0.012, 0.016), gunM, 0, 0.072, -0.12 + i * 0.03);
  add(gun, RB(0.058, 0.066, 0.26, 0.014), gunM2, 0, 0.012, -0.31);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(gun, new THREE.BoxGeometry(0.008, 0.016, 0.04), rubberM, s * 0.028, 0.012, -0.24 - i * 0.05);
  add(gun, RB(0.046, 0.052, 0.11, 0.008), gunM, 0, 0.104, -0.03);
  add(gun, RB(0.03, 0.032, 0.012, 0.004), lensM, 0, 0.104, -0.088);
  add(gun, RB(0.03, 0.02, 0.05, 0.004), accentM, 0, 0.13, -0.03);
  const gunBarrel = add(gun, new THREE.BoxGeometry(0.026, 0.026, 0.42), gunM, 0, 0.018, -0.32);
  add(gunBarrel, new THREE.CylinderGeometry(0.019, 0.017, 0.07, 12), gunM, 0, 0, -0.245, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) add(gunBarrel, new THREE.BoxGeometry(0.008, 0.012, 0.04), rubberM, s * 0.017, 0, -0.245);
  const gunMag = add(gun, RB(0.036, 0.17, 0.06, 0.008), gunM2, 0, -0.115, -0.075, -0.16, 0, 0);
  for (const yy of [-0.05, 0.0, 0.05]) add(gunMag, new THREE.BoxGeometry(0.04, 0.008, 0.064), gunM, 0, yy, 0);
  add(gun, RB(0.036, 0.115, 0.056, 0.01), gunM2, 0, -0.085, 0.055, 0.28, 0, 0);
  add(gun, new THREE.TorusGeometry(0.024, 0.006, 6, 12, Math.PI), gunM, 0, -0.048, 0.012, 0, 0, Math.PI);
  add(gun, new THREE.BoxGeometry(0.008, 0.03, 0.01), gunM, 0, -0.04, 0.022, 0.3, 0, 0);
  add(gun, RB(0.03, 0.02, 0.04, 0.006), gunM, 0.038, 0.044, 0.02);
  add(gun, new THREE.BoxGeometry(0.006, 0.028, 0.07), rubberM, 0.027, 0.03, -0.02);
  add(gun, RB(0.042, 0.09, 0.19, 0.012), gunM2, 0, -0.015, 0.24);
  add(gun, RB(0.046, 0.03, 0.1, 0.01), gunM2, 0, 0.036, 0.22);
  add(gun, RB(0.044, 0.1, 0.022, 0.008), rubberM, 0, -0.02, 0.336);
  add(gun, RB(0.03, 0.03, 0.08, 0.008), gunM, -0.03, 0.032, -0.36);
  add(gun, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), lensM, -0.03, 0.032, -0.402, Math.PI / 2, 0, 0);
  add(gun, new THREE.CapsuleGeometry(0.016, 0.06, 4, 10), gunM2, 0, -0.046, -0.34);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.018, -0.56); gun.add(muzzle);

  if (isNpc) gun.visible = false;
  g.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  const heightScale = isNpc ? (0.97 + ((V.idx || 0) % 5) * 0.013) : 1;   // v4.2：NPC 身高差（±2.6cm 级别）
  return { group: g, legL, legR, torso, headG, arms, armL, armR, gun, muzzle, gunBarrel, isNpc, variant: V.key, variantLabel: V.label || '', bodyScale: V.build || 1, heightScale };
}

export class RemoteManager {
  constructor(scene, map, effects, sfx, physics = null) {
    this.scene = scene; this.map = map; this.effects = effects; this.sfx = sfx;
    this.physics = physics;        // Rapier 物理世界：远程玩家碰撞胶囊 + 阵亡布娃娃
    this.players = new Map();
    this.localTeam = 'T';
    this.solo = false;
    this.lodNear2 = 0; this._farSkip = 0;   // v4.36：距离 LOD 阈值平方（超过后跳过远处角色逐帧动画；0 = 关）
    this._tmp = new THREE.Vector3();
    this.onLimbSever = null;    // v3.9：断肢回调（main.js 用来播放提示 / 联机同步）
    this._stumpGeo = null; this._boneGeo = null; this._woundGeo = null;
    this._goreM = null; this._boneM = null;
  }

  setLocalTeam(t) { this.localTeam = t; }
  setSolo(v) { this.solo = v; }

  upsert(id, info) {
    let r = this.players.get(id);
    if (r) { const wasCop = r.cop; Object.assign(r.info, info); if (info.cop !== undefined) r.cop = !!info.cop; void wasCop; if (info.name || info.role) { r.tag.material.map.dispose(); r.group.remove(r.tag); r.tag = makeTag(r.cop ? info.name : tagName(r.info), r.cop ? '#7ab8ff' : (r.info.team === 'T' ? '#ffb060' : '#6fd3ff')); r.group.add(r.tag); r.tag.material.map.needsUpdate = true; } return r; }
    const team = info.team || 'T';
    const variant = info.cop ? pickVariant('CT', { name: info.name || '警员', cop: true })
      : (info.npc ? null : (info.variant || pickVariant(team, { name: info.name || id, id })));
    const model = buildCharacter(team, info.cop ? 'police' : (info.npcStyle || null), variant);
    const tag = makeTag(info.cop ? (info.name || '警员') : tagName(info), info.cop ? '#7ab8ff' : (team === 'T' ? '#ffb060' : '#6fd3ff'));
    model.group.add(tag);
    this.scene.add(model.group);
    const body = this.physics ? this.physics.createRemoteBody() : null;
    r = {
      id, body, info: { id, name: info.name || '玩家', team, kills: 0, deaths: 0, score: 0, money: 0 },
      ...model, tag, variant, buf: [], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: 100, armor: 0, helmet: 0, alive: true,
      flags: 0, weapon: 0, walkPhase: 0, lastShotFx: 0, fixed: false, respawnAt: 0, dummyHome: null, hitFlash: 0,
      npc: !!info.npc, npcStyle: info.npcStyle || null, npcSeat: null, inVehicle: false,
      cloakUntil: 0,   // v3.1：光学迷彩（fx 消息同步；未过期前模型与雷达均不可见）
      p2pAt: 0, p2pSrc: '',   // v3.2：最近一次收到该玩家的 P2P 直连状态时间（新鲜时优先用 P2P，服务器快照兜底）
      knock: { x: 0, z: 0, t: 0 },   // v3.5：徽章震地技能的击退冲量（本地短时位移，仅表现）
      // v3.9：疼痛 + 断肢系统
      severed: {}, painT: 0, painSide: 0, bleedT: 0, bleedPart: null, bleedAcc: 0,
      limbHp: { armL: 60, armR: 60, legL: 80, legR: 80 },
      stumpMeshes: [], woundMeshes: [],
      status: {}, stFxT: 0, stunK: 0, kdK: 0,   // v4.0：远程人物状态表 {id:{t,pow,acc}} / 眩晕 / 倒地姿态系数
    };
    this.players.set(id, r);
    return r;
  }

  remove(id) {
    const r = this.players.get(id);
    if (!r) return;
    this.scene.remove(r.group);
    if (r.body && this.physics) this.physics.removeRemoteBody(r.body);
    r.tag.material.map.dispose(); r.tag.material.dispose();
    this.players.delete(id);
  }

  clear() { for (const id of [...this.players.keys()]) this.remove(id); }

  // v3.1：功能道具状态（光学迷彩）—— 服务器 fx 广播 → 本地记录到期时间
  // v3.5：扩展为徽章主动技能视觉（震地冲击波 / 疾影冲刺 / 圣盾罩 / 贯日光束 / 血怒光环）
  onFx(m) {
    if (!m || !m.kind) return;
    const r = this.players.get(m.id);
    if (m.kind === 'cloak') { if (!r) return; r.cloakUntil = (m.dur > 0) ? (performance.now() + m.dur * 1000) : 0; return; }
    const fx = this.effects, sfx = this.sfx, num = (v) => Number.isFinite(+v) ? +v : 0;
    switch (m.kind) {
      case 'charm_quake': {
        const p = [num(m.x), num(m.y), num(m.z)], rad = Math.max(1.5, Math.min(12, num(m.r) || 4));
        if (fx && fx.shockwave) fx.shockwave([p[0], p[1] + 0.1, p[2]], rad, 0xffb347);
        if (sfx) sfx.play('charm_quake', { vol: Math.max(0.25, 0.9 - this._distToLocal(p) / 60) });
        if (this.onFxDist) this.onFxDist(p, rad);
        break;
      }
      case 'charm_blitz': {
        const p = [num(m.x), num(m.y), num(m.z)];
        if (fx && fx.dashBurst) fx.dashBurst(p, 0x5fd7ff);
        if (fx && fx.dashGhost) { const yaw = Math.atan2(-num(m.dx), -num(m.dz)); fx.dashGhost(p, yaw, 0x5fd7ff); }
        if (sfx) sfx.play('charm_blitz', { vol: 0.6 });
        break;
      }
      case 'charm_ward': {
        const p = [num(m.x), num(m.y), num(m.z)], dur = Math.max(1, Math.min(12, num(m.dur) || 5));
        if (fx && fx.wardBurst) fx.wardBurst(p, 0xffd86b, dur);
        if (sfx) sfx.play('charm_ward', { vol: 0.6 });
        break;
      }
      case 'charm_rail': {
        const a = [num(m.fx), num(m.fy), num(m.fz)], b = [num(m.tx), num(m.ty), num(m.tz)];
        if (fx && fx.beam) fx.beam(a, b, 0xff7a59, 0.32);
        if (sfx) sfx.play('charm_rail', { vol: 0.75 });
        break;
      }
      case 'charm_fury': {
        const p = [num(m.x), num(m.y), num(m.z)], dur = Math.max(1, Math.min(14, num(m.dur) || 6));
        if (fx && fx.furyAura) fx.furyAura(p, 0xff4d4d, dur);
        if (sfx) sfx.play('charm_fury', { vol: 0.6 });
        break;
      }
    }
  }
  _distToLocal(p) { const c = this.localPos; return c ? Math.hypot(p[0] - c.x, p[2] - c.z) : 0; }
  isCloaked(r, now = performance.now()) { return !!(r && r.cloakUntil && now < r.cloakUntil); }

  addDummy(id, x, z, yaw = 0) {
    const r = this.upsert(id, { name: '训练假人 ' + id, team: id % 2 ? 'T' : 'CT' });
    r.fixed = true; r.dummyHome = [x, 0.01, z, yaw];
    r.x = x; r.y = 0; r.z = z; r.yaw = yaw; r.alive = true; r.hp = 100; r.armor = 0; r.helmet = 0;
    r.group.position.set(x, 0, z); r.group.rotation.y = yaw;
    return r;
  }

  // v1.4 警员：固定实体（由 PoliceSystem 驱动位置/状态），警察配色 + 「巡警 07」名牌
  addCop(id, name, x, z, yaw = 0) {
    const r = this.upsert(id, { name, team: 'CT', cop: true });
    r.fixed = true; r.cop = true;
    r.x = x; r.y = 0; r.z = z; r.yaw = yaw; r.alive = true; r.hp = 100; r.armor = 0; r.helmet = 0; r.flags = 0;
    r.weapon = Math.max(0, WEAPON_IDS.indexOf('glock'));
    r.group.position.set(x, 0, z); r.group.rotation.y = yaw;
    return r;
  }

  // 服务端快照数组（v3.2：如果这个玩家最近 1.2 秒内有 P2P 直连状态，就跳过服务器快照 —— 避免两路数据打架）
  applySnapshot(arr, recvTime) {
    for (const p of arr) {
      const [id, x, y, z, yaw, pitch, hp, armor, helmet, alive, flags, weapon, teamFlag] = p;
      const r = this.players.get(id);
      if (!r || r.fixed) continue;
      if (r.p2pAt && recvTime - r.p2pAt < 1200) continue;
      r.buf.push({ t: recvTime, x, y, z, yaw, pitch, hp, armor, helmet, alive: !!alive, flags, weapon, teamFlag });
      if (r.buf.length > 16) r.buf.shift();
    }
  }

  // v3.2：P2P 直连状态（对等端通过 WebRTC DataChannel 直接发来的 20Hz 状态）—— 与服务器快照同一套插值缓冲
  applyP2PState(id, m, recvTime) {
    if (!m) return;
    const r = this.players.get(id || m.id);
    if (!r || r.fixed) return;
    const alive = m.alive !== undefined ? (m.alive ? 1 : 0) : (r.alive ? 1 : 0);
    r.buf.push({
      t: recvTime, x: +m.x, y: +m.y, z: +m.z, yaw: +m.yaw, pitch: +m.pitch,
      hp: m.hp, armor: m.armor, helmet: m.helmet, alive: !!alive, flags: m.f, weapon: m.w,
      teamFlag: m.team === 'T' ? 1 : 0,
    });
    if (r.buf.length > 24) r.buf.shift();
    r.p2pAt = recvTime; r.p2pSrc = m.id || id || '';
  }

  // v3.2：某玩家是否正走 P2P 直连（供网络面板显示）
  isP2P(id, now = performance.now()) {
    const r = this.players.get(id);
    return !!(r && r.p2pAt && now - r.p2pAt < 1200);
  }

  // 立即设置（本地玩家 / 初始）
  setInitial(id) {
    const r = this.players.get(id);
    if (r) r.initial = true;
  }

  update(dt, now, localPos, localYaw, time) {
    this.localPos = localPos || this.localPos;
    const renderT = now - 110;
    const _lpx = localPos ? localPos.x : 0, _lpz = localPos ? localPos.z : 0;
    for (const r of this.players.values()) {
      if (!r.fixed) {
        const buf = r.buf;
        if (buf.length === 0) { r.group.visible = false; continue; }
        let a = buf[0], b = buf[buf.length - 1];
        if (renderT <= a.t) { b = a; }
        else if (renderT >= b.t) { a = b; }
        else {
          for (let i = 0; i < buf.length - 1; i++) {
            if (buf[i].t <= renderT && buf[i + 1].t >= renderT) { a = buf[i]; b = buf[i + 1]; break; }
          }
        }
        const span = b.t - a.t;
        const k = span > 0 ? Math.max(0, Math.min(1, (renderT - a.t) / span)) : 1;
        r.x = a.x + (b.x - a.x) * k;
        r.y = a.y + (b.y - a.y) * k;
        r.z = a.z + (b.z - a.z) * k;
        let dy = b.yaw - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        r.yaw = a.yaw + dy * k;
        r.pitch = a.pitch + (b.pitch - a.pitch) * k;
        const wasAlive = r.alive;
        r.hp = b.hp; r.armor = b.armor; r.helmet = b.helmet; r.alive = b.alive; r.flags = b.flags; r.weapon = b.weapon;
        if (r.alive && !wasAlive) this.resetBody(r);   // v3.9：重生 → 恢复被打断的手脚 / 清除疼痛与血迹
        if (b.teamFlag !== undefined) { const tm = b.teamFlag ? 'T' : 'CT'; if (tm !== r.info.team) r.info.team = tm; }
        if (r.hitFlash > 0) r.hitFlash -= dt;
      } else {
        // 训练假人：死亡后自动复活
        if (!r.cop && !r.npc && !r.alive && now >= r.respawnAt) { r.alive = true; r.hp = 100; r.buf.length = 0; this.resetBody(r); }   // 警员阵亡由 PoliceSystem 调度复活；NPC 不自动复活
        if (r.hitFlash > 0) r.hitFlash -= dt;
      }
      if (r.painT > 0) r.painT = Math.max(0, r.painT - dt);   // v3.9：疼痛硬直衰减
      // v4.0：状态计时（服务器 status 同步 / 单机 NPC applyStatus）+ 单机 NPC 持续伤害
      if (r.status) {
        let stunK = 0, kdK = 0;
        for (const sid in r.status) {
          const st = r.status[sid]; if (!st) continue;
          st.t -= dt; if (st.t <= 0) { delete r.status[sid]; continue; }
          if (this.solo && r.alive && (sid === 'burn' || sid === 'poison' || sid === 'frost' || sid === 'bleed')) {
            const dps = (STATUS[sid] && STATUS[sid].dps) || 2;
            st.acc = (st.acc || 0) + dps * dt * 0.6;   // NPC 持续伤害略低（0.6×），避免秒杀
            if (st.acc >= 1 && r.hp > 1) { const amt = Math.floor(st.acc); st.acc -= amt; this.soloDamage(r.id, amt, { quietPain: true, noKnock: true, dot: sid }); }
          }
        }
        if (r.status.stun) stunK = Math.min(1, r.status.stun.t / 1.5);
        if (r.status.knockdown) kdK = Math.min(1, r.status.knockdown.t / 1.2);
        r.stunK = stunK; r.kdK = kdK;
      }

      // v3.5：震地击退冲量（短时位移，叠加在插值位置之上）
      if (r.knock && r.knock.t > 0 && r.alive && !r.inVehicle) {
        r.knock.t -= dt; r.x += r.knock.x * dt; r.z += r.knock.z * dt;
        const damp = Math.max(0, 1 - dt * 7); r.knock.x *= damp; r.knock.z *= damp;
      }
      // 位置与姿态（v1.8：在车里 → 隐藏步行模型与碰撞体，由同步的载具代表位置）
      r.inVehicle = !r.fixed && !!(r.flags & 16);
      r.group.position.set(r.x, r.y, r.z);
      r.group.rotation.y = r.yaw;
      r.group.visible = r.alive && !r.inVehicle && (r.cloakUntil ? now < r.cloakUntil : true);   // v3.1：光学迷彩 → 敌方看不到模型（v4.36：无隐身时不做函数调用）
      if (!r.alive || r.inVehicle) { if (this.physics && r.body) this.physics.syncRemoteBody(r.body, r.x, r.y, r.z, false); continue; }
      // v4.36：渲染加速 2.0 —— 距离 LOD：远处固定角色（NPC/警员/假人）的模型已被 fastworld 停放或替身化，
      //        跳过逐帧动画 / 疼痛姿态 / 状态粒子 / 物理碰撞体同步（上面的计时器与位置同步照常跑），近处再自动恢复。
      if (this.lodNear2 && r.fixed && r.alive) {
        const ldx = r.x - _lpx, ldz = r.z - _lpz;
        if (ldx * ldx + ldz * ldz > this.lodNear2) { this._farSkip = (this._farSkip | 0) + 1; continue; }
      }
      if (this.physics && r.body) this.physics.syncRemoteBody(r.body, r.x, r.y, r.z, true);
      // v4.35：第三人称人物动作 2.0（步态/冲刺/蹲/腾空落地/换弹/瞄准/后坐/转向侧倾/呼吸/头部俯仰）
      this._animateChar(r, dt, time);


      // v3.9：断肢持续喷血 / 滴血
      if (r.bleedT > 0) {
        r.bleedT -= dt; r.bleedAcc += dt;
        if (r.bleedAcc >= 0.032) {
          r.bleedAcc = 0;
          const bp = this._limbWorldPos(r, r.bleedPart || 'armR');
          if (this.effects && this.effects.bloodDrip) this.effects.bloodDrip(bp[0], bp[1], bp[2], r.bleedT > 1.2 ? 2 : 1);
        }
        if (r.bleedT <= 0) r.bleedPart = null;
      }
      // v3.9：疼痛姿态（受击后仰 / 歪身 / 抱臂 / 屈膝），在基础姿势之后叠加
      this.applyPainPose(r);
      // v4.0：状态粒子（燃烧 / 中毒 / 冻伤 / 眩晕金星 / 流血滴血 / 呛烟）
      this._statusFx(r, dt, time);

      // 名字标签：只给队友显示
      r.tag.visible = r.npc ? false : (r.cop ? true : ((r.info.team === this.localTeam) && !this.solo));
    }
  }

  getMuzzlePos(r) {
    r.muzzle.getWorldPosition(this._tmp);
    return [this._tmp.x, this._tmp.y, this._tmp.z];
  }

  // 射线 vs 所有存活远程玩家，返回最近命中
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 260) {
    let best = null;
    for (const r of this.players.values()) {
      if (!r.alive || r.inVehicle) continue;     // v1.8：坐在车里打不到
      const crouchS = (r.flags & 1) ? 0.72 : 1;
      // 粗筛：距离
      const cx = r.x - ox, cy = r.y + 1.0 - oy, cz = r.z - oz;
      const proj = cx * dx + cy * dy + cz * dz;
      if (proj < -1 || proj > maxDist + 2) continue;
      const px = ox + dx * proj - r.x, pz = oz + dz * proj - r.z;
      if (px * px + pz * pz > 2.2) continue;

      // 头部球
      const hy = r.y + 1.74 * crouchS;
      let tHead = raySphere(ox, oy, oz, dx, dy, dz, r.x, hy, r.z, 0.2);
      // 身体圆柱：脚到肩
      const tBody = rayCylinder(ox, oy, oz, dx, dy, dz, r.x, r.z, 0.34, r.y + 0.02, r.y + 1.5 * crouchS);
      let t = Infinity, part = 'body';
      if (tHead !== null && tHead < t) { t = tHead; part = 'head'; }
      if (tBody !== null && tBody < t) {
        t = tBody;
        // v3.9：把身体圆柱细分为 左/右臂、左/右腿、躯干（用于疼痛反应 + 打断手脚）
        const hyy = (oy + dy * tBody) - r.y, fy = hyy / crouchS;
        const hx = ox + dx * tBody - r.x, hz = oz + dz * tBody - r.z;
        const c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
        const lx = hx * c - hz * sn;               // 角色局部左右（-x = 角色左手侧）
        if (fy < 0.82) part = lx < 0 ? 'legL' : 'legR';
        else if (Math.abs(lx) > 0.205 && fy > 0.84 && fy < 1.52) part = lx < 0 ? 'armL' : 'armR';
        else part = 'body';
        if (r.severed[part]) part = 'body';        // 已经断掉的肢体打不到
      }
      if (t === Infinity || t > maxDist) continue;
      if (!best || t < best.t) {
        best = { id: r.id, t, part, remote: r, point: [ox + dx * t, oy + dy * t, oz + dz * t] };
      }
    }
    return best;
  }

  // 训练场 / NPC / 警员：造成伤害（v3.9：疼痛反应 + 血雾血泊 + 肢体耐久 → 打断手脚 + 布娃娃）
  soloDamage(id, dmg, opts = {}) {
    const r = this.players.get(id);
    if (!r || !r.alive) return null;
    r.hp = Math.max(0, r.hp - dmg);
    r.hitFlash = 0.12;
    const part = opts.part || 'body';
    this._applyPain(r, dmg, part, opts);
    let severed = null;
    if ((part === 'armL' || part === 'armR' || part === 'legL' || part === 'legR') && !r.severed[part]) {
      r.limbHp[part] -= dmg * (opts.limbMul || 1);
      if (r.limbHp[part] <= 0) severed = part;
    }
    if (opts && opts.ally) r._allyHitT = performance.now();   // v4.14：标记「友军打的」→ patrol 的 hpSeen 掉血检测别算成玩家袭警
    if (r.cop && this.onCopHurt && !opts.ally) this.onCopHurt(r, dmg);   // v4.14：T 援军 / 守卫 / 炮火打警察不记到玩家头上
    if (r.hp <= 0) {
      if (severed) this.severLimb(r, severed, opts.dir || null, { fromDeath: true, quietPain: true });
      r.alive = false;
      r.respawnAt = r.npc ? 0 : performance.now() + 2000;
      this._spawnRagdoll(r, opts.dir || null, part, opts.hs);
      if (r.cop && this.onCopKilled) this.onCopKilled(r, opts);
      else if (this.onKilled) this.onKilled(r, opts);
      return { killed: true, hp: 0, severed };
    }
    if (severed) { const ok = this.severLimb(r, severed, opts.dir || null, {}); return { killed: false, hp: r.hp, severed: ok ? severed : null }; }
    return { killed: false, hp: r.hp, severed: null };
  }

  /* ══════════════════════════ v4.0：远程人物状态（服务器 / 单机） ══════════════════════════ */
  // 服务器权威状态广播：list = [[id, t, pow], ...]
  setStatus(id, list) {
    const r = this.players.get(id); if (!r) return;
    const m = {};
    for (const it of (list || [])) { const sid = Array.isArray(it) ? it[0] : (it && it.id), t = Array.isArray(it) ? +it[1] : (it && +it.t); if (!sid || !(t > 0)) continue; m[sid] = { t, pow: (Array.isArray(it) ? +it[2] : +it.pow) || 1, acc: (r.status && r.status[sid] && r.status[sid].acc) || 0 }; }
    r.status = m;
  }
  // 单机 NPC / 警员：直接把状态写到本地角色（AI 火区 / 爆炸 / 毒气调用）
  applyStatus(id, sid, dur, pow = 1) {
    const r = this.players.get(id); if (!r || !r.alive || !(dur > 0) || !STATUS[sid]) return;
    if (!r.status) r.status = {};
    const prev = r.status[sid];
    r.status[sid] = { t: Math.max((prev && prev.t) || 0, dur), pow, acc: prev ? prev.acc || 0 : 0 };
  }
  // 每帧（仅存活可见人物）：按状态喷粒子 —— 燃烧火舌余烬 / 中毒绿雾 / 冻伤蓝白霜雾 / 眩晕头顶转金星 / 流血滴血 / 呛烟
  _statusFx(r, dt, time) {
    const st = r.status; if (!st) return;
    const burn = st.burn && st.burn.t > 0, poison = st.poison && st.poison.t > 0, frost = st.frost && st.frost.t > 0,
      stun = st.stun && st.stun.t > 0, bleed = st.bleed && st.bleed.t > 0, choke = st.choked && st.choked.t > 0;
    if (!(burn || poison || frost || stun || bleed || choke)) { r.stFxT = 0; return; }
    r.stFxT = (r.stFxT || 0) - dt; if (r.stFxT > 0) return;
    const fx = this.effects; if (!fx) return;
    const t = time || performance.now() / 1000;
    if (burn) {
      r.stFxT = 0.055;
      fx.embers([r.x + (Math.random() - 0.5) * 0.5, r.y + 0.7 + Math.random() * 0.9, r.z + (Math.random() - 0.5) * 0.5], 2, Math.random() < 0.5 ? 0xff8a30 : 0xffc040, 0.65);
      if (fx._puff && Math.random() < 0.6) fx._puff([r.x + (Math.random() - 0.5) * 0.4, r.y + 1.0 + Math.random() * 0.5, r.z + (Math.random() - 0.5) * 0.4], [0, 1, 0], 0xff6a20, 1, 0.65, 0.42);
    } else if (poison) {
      r.stFxT = 0.13;
      fx._puff([r.x + (Math.random() - 0.5) * 0.4, r.y + 1.15 + Math.random() * 0.4, r.z + (Math.random() - 0.5) * 0.4], [0, 0.6, 0], 0x8fdc3a, 1, 0.55, 0.42);
    } else if (frost) {
      r.stFxT = 0.11;
      fx._puff([r.x + (Math.random() - 0.5) * 0.5, r.y + 0.4 + Math.random() * 1.2, r.z + (Math.random() - 0.5) * 0.5], [0, -0.3, 0], 0xcfeeff, 1, 0.5, 0.4);
      fx._sparks([r.x, r.y + 1.0, r.z], [0, 1, 0], 1, 0xbfe8ff, 1.3, false);
    } else if (stun) {
      r.stFxT = 0.075;
      const a = t * 5.2;
      const sx = r.x + Math.cos(a) * 0.28, sz = r.z + Math.sin(a) * 0.28, sy = r.y + 1.86;
      fx._sparks([sx, sy, sz], [0, 1, 0], 1, 0xffe25a, 0.9, false);
      fx._puff([sx, sy, sz], [0, 0.4, 0], 0xffdf60, 1, 0.26, 0.55);
    } else if (bleed) {
      r.stFxT = 0.12;
      const bp = this._limbWorldPos(r, Math.random() < 0.5 ? 'legL' : 'legR');
      if (fx.bloodDrip) fx.bloodDrip(bp[0], bp[1] - 0.35, bp[2], 1);
    } else if (choke) {
      r.stFxT = 0.3;
      fx._puff([r.x, r.y + 1.55, r.z], [0, 0.5, 0], 0xb8b8b0, 1, 0.5, 0.32);
    }
  }

  /* ══════════════════════════ v3.9：人物疼痛 + 断肢 ══════════════════════════ */
  // 受击疼痛：后仰硬直 + 击退 + 闷哼 + 喷血 + 血雾 + 弹孔血渍
  _applyPain(r, dmg, part, opts = {}) {
    r.painT = 0.42; r.painSide = Math.random() < 0.5 ? -1 : 1;
    const dir = opts.dir || null;
    if (dir && r.knock && !opts.noKnock) {
      const l = Math.hypot(dir.x, dir.z) || 1, k = Math.min(3.2, 0.5 + dmg * 0.03);
      r.knock.x += dir.x / l * k; r.knock.z += dir.z / l * k; r.knock.t = 0.22;
    }
    const pt = opts.point || [r.x, r.y + (part === 'head' ? 1.62 : part === 'body' ? 1.25 : part === 'armL' || part === 'armR' ? 1.3 : 0.8), r.z];
    // 子弹 / 近战命中时 player.js 已在精确命中点喷过血；爆炸 / 技能等无命中点的伤害在这里补血雾
    if ((!opts.point || opts.extraBlood) && this.effects && this.effects.bloodSpray) {
      const heavy = dmg >= 80 || part === 'head';
      this.effects.bloodSpray(pt, dir || { x: 0, y: 0.2, z: 1 }, { part, hs: part === 'head', heavy, ground: [r.x, r.y + 0.012, r.z] });
    }
    if (!opts.quietPain) this._addWound(r, pt);
    if (this.sfx && !opts.quietPain) {
      const baseRate = (r.cop ? 1.05 : r.npc ? (r.info && r.info.female ? 1.35 : 1.0) : 0.94 + Math.random() * 0.22);
      if (opts.armor) this.sfx.spatial('armor_hit', pt[0], pt[1], pt[2], { vol: 0.55, maxDist: 45 });
      else this.sfx.spatial('flesh_hit', pt[0], pt[1], pt[2], { vol: 0.7, rate: 0.9 + Math.random() * 0.25, maxDist: 45 });
      if (dmg >= 9 || Math.random() < 0.5) this.sfx.spatial('pain', r.x, r.y + 1.45, r.z, { vol: Math.min(0.95, 0.45 + dmg * 0.006), rate: baseRate, maxDist: 55 });
    }
  }
  // 在人物身上留下弹孔血迹贴片（最多 7 处，重生清除）
  _addWound(r, point) {
    if (!point || !this.effects || !this.effects.tex || !this.effects.tex.bloodSplat) return;
    if (!this._woundGeo) this._woundGeo = new THREE.PlaneGeometry(0.21, 0.21);
    const dx = point[0] - r.x, dz = point[2] - r.z, c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
    let lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    const ly = Math.max(0.15, Math.min(1.85, point[1] - r.y));
    const d = Math.hypot(lx, lz) || 0.001;
    const ox = lx / d, oz = lz / d;
    const m = new THREE.Mesh(this._woundGeo, new THREE.MeshBasicMaterial({ map: this.effects.tex.bloodSplat, transparent: true, depthWrite: false, opacity: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.position.set(lx + ox * 0.045, ly, lz + oz * 0.045);
    m.lookAt(lx + ox * 1.2, ly, lz + oz * 1.2);
    m.rotateZ(Math.random() * Math.PI * 2);
    const sc = 0.65 + Math.random() * 0.75; m.scale.set(sc, sc, sc);
    m.renderOrder = 2; r.group.add(m); r.woundMeshes.push(m);
    while (r.woundMeshes.length > 7) { const old = r.woundMeshes.shift(); if (old.parent) old.parent.remove(old); old.material.dispose(); }
  }
  // 肢体在世界中的位置（用于喷血 / 断肢 / 断肢生成位置）
  _limbWorldPos(r, part) {
    const s = (r.flags & 1) ? 0.72 : 1;
    const c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
    let lx = 0, ly = 1.3 * s;
    if (part === 'armL') { lx = -0.24; ly = 1.36 * s; }
    else if (part === 'armR') { lx = 0.24; ly = 1.36 * s; }
    else if (part === 'legL') { lx = -0.1; ly = 0.84 * s; }
    else if (part === 'legR') { lx = 0.1; ly = 0.84 * s; }
    else if (part === 'head') { ly = 1.66 * s; }
    return [r.x + lx * c, r.y + ly, r.z - lx * sn];
  }
  // 打断手脚：隐藏模型肢体 + 断面血肉白骨 + 断肢刚体飞出 + 大量喷血 + 撕裂音 + 持续滴血
  severLimb(r, part, dir = null, opts = {}) {
    if (!r || r.severed[part]) return false;
    if (!this._stumpGeo) {
      this._stumpGeo = new THREE.SphereGeometry(0.075, 12, 9);
      this._boneGeo = new THREE.CylinderGeometry(0.021, 0.016, 0.13, 7);
      this._goreM = new THREE.MeshStandardMaterial({ color: 0x5e0a0a, roughness: 0.42 });
      this._boneM = new THREE.MeshStandardMaterial({ color: 0xe2d8c4, roughness: 0.6 });
    }
    r.severed[part] = true;
    const isArm = part === 'armL' || part === 'armR';
    const left = part === 'armL' || part === 'legL';
    const s = (r.flags & 1) ? 0.72 : 1;
    if (isArm) { r[part].visible = false; }
    else { r[part].visible = false; }
    // 断面（血肉球 + 露出的白骨）
    const parent = isArm ? r.arms : r.group;
    const sg = new THREE.Group();
    if (isArm) sg.position.set(left ? -0.24 : 0.24, 0, 0); else sg.position.set(left ? -0.096 : 0.096, 0.84 * s, 0);
    const f = new THREE.Mesh(this._stumpGeo, this._goreM); f.scale.set(isArm ? 0.92 : 1.15, 0.8, isArm ? 0.92 : 1.15); sg.add(f);
    const bn = new THREE.Mesh(this._boneGeo, this._boneM); bn.position.set(isArm ? 0 : (left ? -0.02 : 0.02), isArm ? -0.05 : -0.07, 0); bn.rotation.z = (Math.random() - 0.5) * 0.5; sg.add(bn);
    parent.add(sg); r.stumpMeshes.push(sg);

    const pos = this._limbWorldPos(r, part);
    const d = dir ? { x: dir.x || 0, y: dir.y || 0, z: dir.z || 0 } : { x: 0, y: 0.2, z: 1 };
    const dl = Math.hypot(d.x, d.y, d.z) || 1; d.x /= dl; d.y /= dl; d.z /= dl;
    if (this.effects && this.effects.goreBurst) this.effects.goreBurst(pos, d, [r.x, r.y + 0.012, r.z]);
    if (this.sfx) {
      this.sfx.spatial('limb_tear', pos[0], pos[1], pos[2], { vol: 0.95, rate: 0.92 + Math.random() * 0.2, maxDist: 65 });
      this.sfx.spatial('bone_snap', pos[0], pos[1], pos[2], { vol: 0.7, rate: 0.9 + Math.random() * 0.25, maxDist: 45 });
      if (!opts.quietPain) this.sfx.spatial('pain', r.x, r.y + 1.45, r.z, { vol: 1.0, rate: 0.78, maxDist: 65 });
    }
    if (this.physics && this.physics.spawnSeveredLimb) {
      this.physics.spawnSeveredLimb({ x: pos[0], y: pos[1], z: pos[2], part, team: r.info.team, cop: !!r.cop, npc: !!r.npc, variant: r.variant, dir: d, yaw: r.yaw });
    }
    r.bleedT = 3.0; r.bleedPart = part; r.bleedAcc = 0; r.painT = Math.max(r.painT, 0.52);
    if (r.knock) { r.knock.x += d.x * 2.6; r.knock.z += d.z * 2.6; r.knock.t = 0.24; }
    if (this.onLimbSever) this.onLimbSever(r, part, opts);
    return true;
  }
  // 联机收到别人的断肢广播 → 纯视觉同步（不重复生成断肢刚体以外的判定）
  severRemote(id, part, dir = null) {
    const r = this.players.get(id);
    if (!r) return false;
    return this.severLimb(r, part, dir, { quietPain: false });
  }
  // 联机：自己开枪命中远程玩家时，本地累计肢体耐久 → 打断并上报（联机由服务器权威再广播）
  applyNetLimbDamage(id, dmg, part, dir = null) {
    const r = this.players.get(id);
    if (!r || !r.alive || r.fixed) return null;
    if (!(part === 'armL' || part === 'armR' || part === 'legL' || part === 'legR')) return null;
    if (r.severed[part]) return null;
    r.limbHp[part] -= dmg;
    if (r.limbHp[part] <= 0) { this.severLimb(r, part, dir, {}); return part; }
    return null;
  }
  // 重生 / 换局：恢复被打断的手脚，清除断面、血迹、疼痛与持续流血
  resetBody(r) {
    for (const p of ['armL', 'armR', 'legL', 'legR']) if (r[p]) r[p].visible = true;
    for (const m of r.stumpMeshes) if (m.parent) m.parent.remove(m);
    r.stumpMeshes.length = 0;
    for (const m of r.woundMeshes) { if (m.parent) m.parent.remove(m); m.material.dispose(); }
    r.woundMeshes.length = 0;
    r.severed = {}; r.limbHp = { armL: 60, armR: 60, legL: 80, legR: 80 };
    r.painT = 0; r.bleedT = 0; r.bleedPart = null; r.bleedAcc = 0;
    r.status = {}; r.stunK = 0; r.kdK = 0; r.stFxT = 0;   // v4.0：重生清空状态
    r.torso.rotation.x = 0; r.torso.rotation.z = 0; r.headG.rotation.x = 0; r.group.rotation.z = 0; r.group.rotation.x = 0;
  }
  // 每帧在基础姿势之后调用：把疼痛后仰 / 歪身 / 护痛 / 屈膝叠加到人物上
  /* ══════════ v4.35：第三人称人物动作 2.0 ══════════
   *  基于位移速度的步态（步幅/步频/摆腿/身体起伏/躯干扭转）· 冲刺前倾 · 蹲姿 · 腾空/落地缓冲
   *  换弹（flags bit5）：左手摸匣→装匣→拉栓 + 枪身倾斜下压；瞄准（bit6）；开枪后坐 onShot()
   *  转向侧倾 · 待机呼吸 · 头部随俯仰 · 冲刺摆臂
   */
  onShot(r, def) {
    if (!r) return;
    if (!r.an) r.an = {};
    const t = def && def.type;
    r.an.kick = Math.min(1.5, (r.an.kick || 0) + (t === 'sniper' ? 1.0 : t === 'shotgun' ? 0.85 : t === 'pistol' ? 0.5 : 0.6));
    r.an.kickSide = (Math.random() * 2 - 1);
  }

  _animateChar(r, dt, time) {
    const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const an = r.an || (r.an = {});
    const flags = r.flags | 0;
    const isNpc = !!(r.fixed || r.npc || r.cop);
    const crouch = (flags & 1) ? 1 : 0;
    const movingF = !!(flags & 8);
    const sprintF = !!(flags & 2) && movingF;
    const onG = isNpc ? true : !!(flags & 4);
    const reloadingF = !!(flags & 32) && !isNpc;
    const adsF = !!(flags & 64) && !isNpc;

    // —— 速度估计（位移推算；flags bit3 兜底）——
    let inst = 0;
    if (an.px !== undefined && dt > 1e-4) {
      const d = Math.hypot(r.x - an.px, r.z - an.pz) / dt;
      if (d < 24) inst = d;
    }
    an.px = r.x; an.pz = r.z;
    an.spd = (an.spd || 0) + (inst - (an.spd || 0)) * Math.min(1, dt * 9);
    const spd = an.spd;
    const moving = (movingF || spd > 0.35) && onG;
    an.moveK = (an.moveK || 0) + ((moving ? 1 : 0) - (an.moveK || 0)) * Math.min(1, dt * 10);
    const gait = an.moveK;

    // —— 腾空 / 落地缓冲（仅联机真人）——
    if (!isNpc) {
      if (!onG) { an.airT = (an.airT || 0) + dt; an.airK = Math.min(1, (an.airK || 0) + dt * 6); }
      else {
        if ((an.airK || 0) > 0.15 && (an.airT || 0) > 0.08) an.landK = clamp(0.35 + an.airK * 0.6, 0, 1);
        an.airK = Math.max(0, (an.airK || 0) - dt * 8); an.airT = 0;
      }
      an.landK = Math.max(0, (an.landK || 0) - dt * 4.2);
    } else { an.airK = 0; an.landK = 0; }
    const airK = an.airK || 0, landK = an.landK || 0;

    // —— 步态相位 ——
    const s = crouch ? 0.72 : 1;
    const spdK = Math.min(1.25, spd / 5.4);                        // 0 站 · 0.55 走 · 0.9 跑 · 1.15 冲刺
    // v4.38：断腿 → 步频变慢、落地蹦跳更高、身体大幅左右晃（跛行）；双腿全断 → 侧倒在地只能挪
    const sevL = !!(r.severed && r.severed.legL), sevR = !!(r.severed && r.severed.legR);
    const oneLeg = sevL || sevR, noLegs = sevL && sevR;
    an.downK = (an.downK || 0) + ((noLegs ? 1 : 0) - (an.downK || 0)) * Math.min(1, dt * 3.5);
    const downK = an.downK;
    const freq = (3.1 + spd * 1.28) * (crouch ? 0.86 : 1) * (oneLeg ? 0.72 : 1);
    if (gait > 0.02) an.stride = (an.stride || 0) + dt * freq;
    const sw = Math.sin(an.stride || 0);
    r.walkPhase = an.stride || 0;
    const amp = (0.34 + 0.42 * Math.min(1, spdK)) * gait;
    an.sprintK = (an.sprintK || 0) + (((sprintF || spd > 5.6) && moving ? 1 : 0) - (an.sprintK || 0)) * Math.min(1, dt * 5);
    const spr = an.sprintK;
    // 髋部抬升补偿（无膝关节，用整体起伏避免摆动腿穿地）
    const lift = Math.min(0.075, 0.42 * 0.84 * s * (1 - Math.cos(amp * Math.abs(sw)))) * (oneLeg ? 1.65 : 1);   // v4.38：单腿蹦跳幅度更大
    let legLx = sw * amp * (1 + 0.22 * spr), legRx = -sw * amp * (1 + 0.22 * spr);
    legLx += airK * (0.42 - 0.16 * Math.cos(time * 2.0)) + landK * 0.34;
    legRx += airK * (-0.30 + 0.12 * Math.cos(time * 2.0)) - landK * 0.24;
    if (crouch) { legLx += 0.24; legRx -= 0.20; }

    // —— 上身 / 呼吸 / 换弹 / 瞄准 / 后坐 / 转向 ——
    if (r.animSeed === undefined) r.animSeed = Math.random() * 6.283;
    const breath = Math.sin(time * 1.55 + r.animSeed) * (1 - gait * 0.7);
    let torsoRx = spdK * 0.12 * gait + spr * 0.20 + crouch * 0.30 - landK * 0.26 - airK * 0.06 + breath * 0.012 + 0.02 + (oneLeg ? 0.15 * gait : 0);   // v4.38：断腿前倾代偿

    const wdef = WEAPONS[WEAPON_IDS[r.weapon | 0]];
    let hold = 0, grab = 0, insert = 0, charge = 0, relK = 0;
    if (reloadingF) {
      if (!an.wasRel) { an.wasRel = true; an.rlT = 0; an.rlDur = Math.max(0.5, (wdef && wdef.reload) || 2.4); an.rlK = 0; }
      an.rlT += dt;
      const rk = an.rlK = clamp(an.rlT / an.rlDur, 0, 1);
      hold = sstep(0.02, 0.10, rk) * (1 - sstep(0.90, 1.0, rk));
      grab = sstep(0.05, 0.14, rk) * (1 - sstep(0.24, 0.36, rk));
      insert = sstep(0.40, 0.50, rk) * (1 - sstep(0.62, 0.72, rk));
      charge = sstep(0.74, 0.81, rk) * (1 - sstep(0.88, 0.96, rk));
      relK = hold;
    } else if (!isNpc) { an.wasRel = false; an.rlT = 0; an.rlK = 0; }
    an.adsK = (an.adsK || 0) + ((adsF ? 1 : 0) - (an.adsK || 0)) * Math.min(1, dt * 10);
    const adsK = an.adsK;
    torsoRx += relK * 0.10 + insert * 0.05 - charge * 0.04 + adsK * 0.05;

    an.kick = Math.max(0, (an.kick || 0) - dt * (5.5 + (an.kick || 0) * 4.5));
    const kick = an.kick, kickS = an.kickSide || 0;

    let yr = 0;
    if (an.prevYaw !== undefined && dt > 1e-4) {
      let dy = r.yaw - an.prevYaw;
      while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      if (Math.abs(dy) < 1.2) yr = dy / dt;
    }
    an.prevYaw = r.yaw;
    an.lean = (an.lean || 0) + (clamp(-yr * 0.045, -0.16, 0.16) - (an.lean || 0)) * Math.min(1, dt * 7);
    const lean = an.lean;

    const headPitch = clamp(r.pitch || 0, -0.9, 0.9) * 0.55;
    const headScan = Math.sin(time * 0.55 + r.animSeed) * 0.10 * (1 - gait) * (1 - adsK);
    const torsoRy = -sw * amp * 0.16 * gait;
    const torsoRz = lean + kickS * 0.03 * kick + sw * 0.02 * gait;
    const headRx = headPitch + breath * 0.012 + relK * 0.16 + crouch * 0.10 - landK * 0.08 - kick * 0.05;
    const headRy = headScan - torsoRy * 0.4;

    // —— 应用到骨架 ——
    const bs = r.bodyScale || 1, hs = r.heightScale || 1;
    r.group.scale.set(bs, bs * hs, bs);
    r.legL.scale.y = s; r.legR.scale.y = s;
    const dyb = lift - landK * 0.06 * s;
    r.torso.position.y = 1.12 * s + dyb; r.torso.scale.y = s;
    r.headG.position.y = 1.74 * s + dyb;
    r.arms.position.y = 1.38 * s + dyb;
    r.arms.position.x = -0.06 * adsK;   // 开镜：双臂收向中线
    r.arms.rotation.x = clamp(r.pitch || 0, -1.2, 1.2) - 0.10 * kick - 0.08 * landK + 0.05 * spr + 0.08 * airK + 0.05 * adsK;
    if (!r.severed.legL) r.legL.rotation.x = legLx;
    if (!r.severed.legR) r.legR.rotation.x = legRx;
    r.torso.rotation.set(torsoRx, torsoRy, torsoRz);
    r.headG.rotation.set(headRx, headRy, 0);
    // v4.38：断腿跛行左右歪身；双腿全断侧倒贴地
    let groupRz = (oneLeg && gait > 0.02) ? sw * 0.13 * gait * (sevL ? 1 : -0.9) : 0;
    if (downK > 0.01) groupRz += (sevL ? 1 : -1) * 1.28 * downK;
    r.group.rotation.z = groupRz;
    r.basePose = { torsoRx, torsoRz, headRx, groupRz };   // 供 applyPainPose 复位时基准

    // 持枪手臂（仅联机真人，NPC 手臂姿态由 npc.js 管理）
    if (!isNpc && r.armL) {
      if (!an.armBase) an.armBase = {
        lx: r.armL.rotation.x, ly: r.armL.rotation.y, lz: r.armL.rotation.z,
        rx: r.armR ? r.armR.rotation.x : 0, ry: r.armR ? r.armR.rotation.y : 0, rz: r.armR ? r.armR.rotation.z : 0,
      };
      const ab = an.armBase;
      const armDown = -0.58 * grab - 0.12 * insert + 0.20 * charge - 0.12 * spr + 0.14 * airK - 0.14 * landK - 0.04 * kick;
      const armIn = 0.42 * grab + 0.40 * insert + 0.34 * charge;
      r.armL.rotation.x = ab.lx + armDown;
      r.armL.rotation.y = ab.ly + armIn;
      r.armL.rotation.z = ab.lz + 0.10 * insert - 0.05 * grab;
      if (r.armR) {
        r.armR.rotation.x = ab.rx + 0.10 * airK - 0.05 * kick;
        r.armR.rotation.y = ab.ry; r.armR.rotation.z = ab.rz;
      }
    }

    // 枪型随武器长度变化 + 换弹/瞄准/后坐偏移
    let len = 0.42;
    if (wdef) { if (wdef.type === 'launcher') len = 1.05; else if (wdef.type === 'sniper') len = 0.95; else if (wdef.type === 'rifle' || wdef.type === 'mg') len = 0.72; else if (wdef.type === 'smg' || wdef.type === 'shotgun') len = 0.55; else if (wdef.type === 'pistol') len = 0.22; else if (wdef.type === 'knife') len = 0.05; else len = 0.1; }
    r.gunBarrel.scale.z = Math.max(0.05, len / 0.42);
    r.gunBarrel.position.z = -(0.15 + len * 0.5);
    const pistolK = (wdef && wdef.type === 'pistol') ? 1 : 0.4;
    r.gun.position.set(0.05 - 0.035 * hold - 0.055 * adsK, -0.14 - 0.05 * hold + 0.012 * adsK + 0.015 * kick, -0.36 - 0.02 * adsK + 0.022 * charge + 0.03 * kick);
    r.gun.rotation.set(-0.10 * hold * pistolK + 0.10 * charge + 0.04 * kick, 0.30 * hold, 0.50 * hold - 0.10 * kickS * kick);
    r.gun.visible = !r.npc && !(wdef && wdef.type === 'knife') && !r.severed.armL && !r.severed.armR;   // v3.9：断臂 → 枪掉落
  }

  applyPainPose(r) {
    if (r.painT > 0) {
      const k = Math.min(1, r.painT / 0.42);                 // 刚受击 k=1 最大后仰，随后线性回落
      const side = r.painSide >= 0 ? 1 : -1;
      r.torso.rotation.x = -0.36 * k;
      r.torso.rotation.z = side * 0.24 * k;
      r.headG.rotation.x = -0.34 * k;
      r.arms.rotation.x += 0.36 * k;
      if (!r.severed.legL) r.legL.rotation.x += side * 0.22 * k;
      if (!r.severed.legR) r.legR.rotation.x -= side * 0.22 * k;
      r.group.rotation.z = side * 0.05 * k;
    } else {
      // v4.35：无疼痛时复位到动画基准姿态（保留前倾/前伸/侧倾等基础动作）
      const bp = r.basePose;
      r.torso.rotation.x = bp ? bp.torsoRx : 0; r.torso.rotation.z = bp ? bp.torsoRz : 0;
      r.headG.rotation.x = bp ? bp.headRx : 0; r.group.rotation.z = bp ? bp.groupRz : 0;
    }
    // v4.0：倒地（整个人向后仰倒贴地）/ 眩晕（左右摇晃 + 抱头）
    const kd = r.kdK || 0, sk = r.stunK || 0;
    r.group.rotation.x = -(kd * 1.35);
    if (kd > 0.01) {
      r.torso.rotation.x += 0.18 * kd; r.headG.rotation.x += 0.25 * kd;
      r.arms.rotation.x += 0.9 * kd;
      if (!r.severed.legL) r.legL.rotation.x += 0.35 * kd;
      if (!r.severed.legR) r.legR.rotation.x -= 0.55 * kd;
      r.group.position.y = r.y + 0.12 * kd;
    }
    if (sk > 0.01) {
      const tt = (performance.now() / 1000) * 5.5;
      r.group.rotation.z = Math.sin(tt) * 0.16 * sk;
      r.torso.rotation.z += Math.sin(tt + 0.6) * 0.12 * sk;
      r.headG.rotation.z = Math.sin(tt * 1.3) * 0.18 * sk;
      r.arms.rotation.x += 0.5 * sk;
    } else if (r.headG) r.headG.rotation.z = 0;
  }

  // 联机：收到击杀广播 → 在本地为阵亡的远程玩家生成布娃娃（冲量方向取击杀者→受害者）
  killRemote(id, dir = null, hs = false) {
    const r = this.players.get(id);
    if (!r) return;
    r.alive = false; r.hp = 0;
    this._spawnRagdoll(r, dir, hs ? 'head' : 'body', hs);
  }

  _spawnRagdoll(r, dir, part, hs) {
    if (!this.physics) return;
    let imp;
    if (dir) {
      const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
      const s = (hs ? 34 : 26);       // 冲量总量（N·s），换算成躯干约 2~4 m/s
      imp = { x: dir.x / l * s, y: Math.abs(dir.y / l) * s + 14, z: dir.z / l * s };
    } else {
      imp = { x: (Math.random() - 0.5) * 18, y: 14, z: (Math.random() - 0.5) * 18 };
    }
    this.physics.spawnRagdoll({ x: r.x, y: r.y, z: r.z, yaw: r.yaw, team: r.info.team, impulse: imp, part: part || 'body', variant: r.variant || r.npcStyle || null, npc: !!r.npc, cop: !!r.cop, missing: r.severed || {} });
  }

  // 雷达 / 击杀提示用
  forEach(cb) { for (const r of this.players.values()) cb(r); }
}

function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = ox - cx, ly = oy - cy, lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t >= 0 ? t : null;
}

function rayCylinder(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1) {
  const lx = ox - cx, lz = oz - cz;
  const a = dx * dx + dz * dz;
  const b = 2 * (lx * dx + lz * dz);
  const c = lx * lx + lz * lz - r * r;
  let t = null;
  if (a > 1e-8) {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      let t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
      if (t1 < 0) t1 = t2;
      if (t1 >= 0) {
        const y = oy + dy * t1;
        if (y >= y0 && y <= y1) t = t1;
      }
    }
  }
  // 顶盖
  if (Math.abs(dy) > 1e-6) {
    for (const yy of [y1]) {
      const tt = (yy - oy) / dy;
      if (tt >= 0 && (t === null || tt < t)) {
        const hx = ox + dx * tt - cx, hz = oz + dz * tt - cz;
        if (hx * hx + hz * hz <= r * r) t = tt;
      }
    }
  }
  return t;
}