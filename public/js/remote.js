// 远程玩家：人物模型（T/CT 配色）、快照插值与缓冲、命中盒射线检测、训练场假人
import * as THREE from 'three';
import { WEAPON_IDS, WEAPONS } from './weapons.js';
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
      for (let i = 0; i < 700; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,225,205,0.05)' : 'rgba(90,50,35,0.05)'; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 4, 2 + rnd() * 4); }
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
    for (let i = 0; i < S * 14; i++) { const v = rnd() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.025 + rnd() * 0.045})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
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
];

// ══════════════════ v3.4：人物变体表（多套造型）══════════════════
// T（恐怖分子）5 套：t_hair / t_cap / t_beanie 三套「不戴头盔」（只露头发 / 棒球帽 / 冷帽），t_band 红头巾+面罩，t_shemagh 格纹头巾+墨镜
// CT（反恐精英）4 套：ct_helmet 战术头盔，ct_balaclava 头盔+巴拉克拉法面罩，ct_cap 棒球帽+耳机（不戴头盔），ct_beanie 冷帽+护目镜（不戴头盔）
// 警员 2 套：cop_hat 大檐帽+墨镜，cop_bare 大檐帽+胡须
export const CHAR_VARIANTS = {
  T:  ['t_hair', 't_cap', 't_band', 't_beanie', 't_shemagh'],
  CT: ['ct_helmet', 'ct_balaclava', 'ct_cap', 'ct_beanie'],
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
  if (isNpc) { const idx = (parseInt(style.slice(8), 10) || 0) % 8; return { key: 'npc' + idx, head: 'none', isNpc: true, ..._NPC_STYLES[idx] }; }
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
  const PAL = isNpc ? NPC_PALETTES[(parseInt(style.slice(8), 10) || 0) % NPC_PALETTES.length] : null;
  const C = isCop ? POLICE_COLORS : (isT ? T_COLORS : CT_COLORS);
  const F = (k, col, o) => clothMat(key + ':' + k, col, o);
  const D = V || {};
  const skinHex = isNpc ? PAL.skin : (D.skin !== undefined ? D.skin : (isT ? 0xc4906a : C.head));
  const shirtHex = isNpc ? PAL.shirt : (D.shirt !== undefined ? D.shirt : (isT ? 0xb3854f : C.body));
  const pantsHex = isNpc ? PAL.pants : (D.pants !== undefined ? D.pants : (isT ? 0x5d4c38 : C.pants));
  const plainTee = isT && D.shirt !== undefined;     // T 的非迷彩上衣（纯色衬衫 / 夹克）
  const hairHex = isNpc ? PAL.hair : (D.hairCol !== undefined ? D.hairCol : 0x1c1613);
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
    soleM:  plainMat(key + ':sole', 0x0c0d0f, 0.96, 0.0),
    strapM: F('strap', isT ? 0x3f3222 : 0x15181d, { kind: 'weave', weave: 4, contrast: 0.12, repeat: 3, rough: 0.86 }),
    rubberM: plainMat(key + ':rubber', 0x121418, 0.7, 0.1),
    skinM:  F('skin', skinHex, { kind: 'skin', weave: 6, repeat: 2, rough: 0.56, bumpScale: 0.004 }),
    skinShadeM: F('skinS', _shade(skinHex, 0.72), { kind: 'skin', weave: 6, repeat: 2, rough: 0.66, bumpScale: 0.003 }),
    helmM:  isCop ? F('cap', 0x1b3457, { kind: 'weave', weave: 4, repeat: 2, rough: 0.7 })
                  : (isT ? F('wrap', 0xa83a2c, { kind: 'weave', weave: 6, contrast: 0.09, repeat: 3, rough: 0.92 })
                         : F('helm', 0x2a3644, { kind: 'grid', weave: 4, repeat: 2, rough: 0.66 })),
    maskM:  F('mask', (D.balaclava ? 0x15161a : 0x232120), { kind: 'weave', weave: 6, contrast: 0.07, repeat: 3, rough: 0.93 }),
    hairM:  plainMat(key + ':hair', hairHex, 0.88, 0.0),
    beardM: F('beard', isNpc ? PAL.hair : (D.hairCol !== undefined ? D.hairCol : 0x1d1612), { kind: 'weave', weave: 2, contrast: 0.24, repeat: 6, rough: 0.96 }),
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
    accentM: plainMat(key + ':accent', isNpc ? PAL.accent : C.accent, 0.5, 0.2, { emissive: isNpc ? PAL.accent : C.accent, emissiveIntensity: isNpc ? 0.12 : 0.55 }),
    goldM:  plainMat('gold', 0xe7c23a, 0.28, 0.95, { emissive: 0x6b4f0a, emissiveIntensity: 0.35 }),
    eyeM:   plainMat('eyeWhite', 0xe9e5df, 0.25, 0.0),
    irisM:  plainMat(isT || isNpc ? 'iris:brown' : 'iris:blue', isT || isNpc ? 0x3a2415 : 0x2c4a63, 0.22, 0.1),
    pupilM: plainMat('pupil', 0x050505, 0.2, 0.0),
    glintM: plainMat('glint', 0xffffff, 0.1, 0.0, { emissive: 0xffffff, emissiveIntensity: 0.55 }),
    nostrilM: plainMat('nostril', 0x3a2018, 0.92, 0.0),
    mouthM: plainMat('mouthline', 0x3a1a16, 0.86, 0.0),
    browM:  plainMat(key + ':brow', hairHex, 0.9, 0.0),
    lipM:   plainMat(key + ':lip', (Math.min(255, ((skinHex >> 16) & 255) * 0.86 + 14) << 16) | (Math.min(255, ((skinHex >> 8) & 255) * 0.66) << 8) | Math.min(255, ((skinHex & 255) * 0.68 + 4) | 0), 0.6, 0.0),
    patchM: _patchMat(isNpc ? '访客' : (isCop ? '警察' : (isT ? 'T' : 'CT')), isNpc ? '#d8dde2' : (isCop ? '#7ab8ff' : (isT ? '#ffa040' : '#6fd3ff'))),
  };
  _charMat.set('SET:' + key, M); return M;
}

/* ───────────── v3.4 写实头雕：发型 / 胡须 / 墨镜 / 头部装备 组件 ───────────── */
function _buildHair(headG, style, mat, add, RB) {
  if (!style || style === 'bald') return;
  const capMesh = (r, th, y, sx, sy, sz, z = 0.01) => add(headG, new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, Math.PI * th), mat, 0, y, z).scale.set(sx, sy, sz);
  if (style === 'buzz') {
    capMesh(0.1215, 0.45, 0.052, 0.94, 1.04, 1.02);
    for (const sx of [-1, 1]) add(headG, RB(0.016, 0.036, 0.03, 0.006), mat, sx * 0.103, 0.025, -0.03);
    return;
  }
  // short / messy / long / bun / ponytail 都有这一层短发底
  capMesh(0.124, 0.50, 0.05, 0.95, 1.08, 1.04);
  add(headG, new THREE.SphereGeometry(0.096, 18, 12), mat, 0, 0.018, 0.058).scale.set(0.99, 0.95, 0.8);
  add(headG, new THREE.SphereGeometry(0.05, 18, 10), mat, 0.004, 0.076, -0.088, 0.25, 0, 0.1).scale.set(2.2, 0.5, 0.56);   // 偏分刘海片
  if (style === 'messy') {
    const tufts = [[-0.03, 0.146, -0.045, 0.026], [0.03, 0.15, -0.035, 0.028], [-0.01, 0.158, 0.01, 0.028], [0.038, 0.142, 0.03, 0.024], [-0.045, 0.135, 0.02, 0.024]];
    for (const [x, y, z, r] of tufts) add(headG, new THREE.SphereGeometry(r, 12, 8), mat, x, y, z).scale.set(1.1, 0.5, 1.1);
  } else if (style === 'long') {
    add(headG, RB(0.2, 0.27, 0.07, 0.03), mat, 0, -0.066, 0.086, 0.07, 0, 0);
    for (const sx of [-1, 1]) { add(headG, RB(0.046, 0.21, 0.078, 0.018), mat, sx * 0.099, -0.05, 0.022, 0, 0, sx * 0.04); add(headG, RB(0.07, 0.064, 0.052, 0.02), mat, sx * 0.048, 0.086, -0.094, 0.45, 0, -sx * 0.2); }
  } else if (style === 'bun') {
    add(headG, new THREE.SphereGeometry(0.05, 14, 10), mat, 0, 0.106, 0.112);
    add(headG, new THREE.TorusGeometry(0.036, 0.008, 6, 14), mmTie(headG, add), 0, 0.085, 0.095, 0.5, 0, 0);
  } else if (style === 'ponytail') {
    add(headG, RB(0.064, 0.23, 0.06, 0.026), mat, 0, -0.078, 0.12, -0.14, 0, 0);
    add(headG, new THREE.TorusGeometry(0.033, 0.009, 6, 14), mmTie(headG, add), 0, 0.032, 0.115, 0.25, 0, 0);
  }
}
let _tieMatCache = null;
function mmTie() { return _tieMatCache || (_tieMatCache = new THREE.MeshStandardMaterial({ color: 0xc23a2e, roughness: 0.6 })); }

function _buildBeard(headG, kind, mat, add, RB) {
  if (!kind) return;
  const full = kind === 'full';
  add(headG, new THREE.SphereGeometry(0.131, 28, 14, 0, Math.PI * 2, Math.PI * (full ? 0.765 : 0.80), Math.PI * 0.243), mat, 0, 0.03, -0.014).scale.set(0.88, 1.05, 1.12);
  for (const sx of [-1, 1]) add(headG, new THREE.SphereGeometry(0.03, 12, 8), mat, sx * 0.07, full ? -0.042 : -0.05, -0.058).scale.set(0.24, full ? 0.82 : 0.5, 0.6);
  add(headG, new THREE.SphereGeometry(0.04, 12, 8), mat, 0, full ? -0.112 : -0.104, -0.075).scale.set(1.0, full ? 0.98 : 0.5, 0.75);
  add(headG, RB(0.046, full ? 0.012 : 0.009, 0.016, 0.005), mat, 0, -0.0345, -0.119, 0.12, 0, 0);
  if (full) for (const sx of [-1, 1]) add(headG, RB(0.022, 0.012, 0.016, 0.005), mat, sx * 0.022, -0.039, -0.118, 0.25, 0, sx * 0.42);
}

function _buildShades(headG, add, RB, lensMat, frameMat) {
  for (const sx of [-1, 1]) {
    add(headG, RB(0.058, 0.044, 0.028, 0.013), frameMat, sx * 0.047, 0.023, -0.115);
    add(headG, RB(0.048, 0.032, 0.014, 0.01), lensMat, sx * 0.047, 0.024, -0.13);
    add(headG, RB(0.009, 0.012, 0.13, 0.004), frameMat, sx * 0.108, 0.03, -0.045, 0, sx * 0.16, 0);
  }
  add(headG, RB(0.03, 0.011, 0.014, 0.004), frameMat, 0, 0.032, -0.128);
}

function _buildHeadset(headG, add, RB, rubberM, accentM) {
  for (const sx of [-1, 1]) {
    add(headG, new THREE.CylinderGeometry(0.034, 0.034, 0.03, 18), rubberM, sx * 0.118, 0.006, 0.014, 0, 0, Math.PI / 2);
    add(headG, new THREE.CylinderGeometry(0.02, 0.02, 0.036, 16), accentM, sx * 0.122, 0.006, 0.014, 0, 0, Math.PI / 2);
  }
  add(headG, new THREE.TorusGeometry(0.123, 0.008, 6, 22, Math.PI), rubberM, 0, 0.055, 0.012, 0, 0, 0).scale.set(1.0, 0.95, 1.05);
  add(headG, new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), rubberM, -0.105, -0.05, -0.07, 0.95, 0, 0.55);
  add(headG, new THREE.SphereGeometry(0.016, 8, 6), rubberM, -0.075, -0.082, -0.126);
}

/* ───────────── v3.4 写实头雕 + 多种头饰 ───────────── */
function _buildHeadG(headG, ctx) {
  const { isT, isCT, isCop, isNpc, V, M, add, RB } = ctx;
  const { skinM, skinShadeM, hairM, beardM, browM, lipM, eyeM, irisM, pupilM, glintM, nostrilM, mouthM, helmM, maskM, rubberM, strapM, pouchM, gunM, gunM2, goldM, lensM, darkLensM, accentM, capM, beanieM, scarfM, headbandM, shemaghM, steelM } = M;
  const head = V.head || 'none';

  // ── 脖子：胸锁乳突肌 + 喉结 + 颈根
  add(headG, new THREE.CylinderGeometry(0.049, 0.062, 0.155, 18), skinM, 0, -0.15, 0.014);
  for (const sx of [-1, 1]) add(headG, new THREE.CapsuleGeometry(0.011, 0.085, 4, 8), skinM, sx * 0.03, -0.142, -0.03, 0.16, 0, sx * 0.2);
  add(headG, new THREE.SphereGeometry(0.016, 8, 6), skinShadeM, 0, -0.138, -0.04).scale.set(1.0, 1.3, 0.8);
  add(headG, new THREE.SphereGeometry(0.07, 14, 10), skinM, 0, -0.195, 0.012).scale.set(1.3, 0.55, 0.9);

  // ── 头骨 / 额头 / 面中部 / 颧骨 / 下颌角 / 下颌 / 下巴（体积拼接出人脸的转折）
  add(headG, new THREE.SphereGeometry(0.118, 30, 22), skinM, 0, 0.05, 0.008).scale.set(0.925, 1.06, 1.02);
  add(headG, new THREE.SphereGeometry(0.084, 22, 14), skinM, 0, 0.052, -0.046).scale.set(1.02, 0.82, 0.9);
  add(headG, new THREE.SphereGeometry(0.084, 22, 14), skinM, 0, -0.014, -0.034).scale.set(0.95, 1.0, 0.92);
  for (const sx of [-1, 1]) {
    add(headG, new THREE.SphereGeometry(0.032, 12, 10), skinM, sx * 0.058, -0.068, -0.018).scale.set(0.7, 1.0, 0.85);
    add(headG, new THREE.SphereGeometry(0.03, 12, 10), skinM, sx * 0.076, 0.052, -0.06).scale.set(0.7, 0.7, 0.7);   // 眉弓外侧隆起
  }
  add(headG, new THREE.SphereGeometry(0.074, 22, 14), skinM, 0, -0.064, -0.026).scale.set(0.93, 0.84, 0.96);
  add(headG, new THREE.SphereGeometry(0.031, 14, 10), skinM, 0, -0.107, -0.084).scale.set(1.15, 0.92, 0.9);

  // ── 五官：眼窝 / 眼球(眼白·虹膜·瞳孔·高光) / 上下眼睑 / 眉毛 / 耳朵 / 鼻梁鼻头鼻翼鼻孔 / 人中 / 双唇 / 嘴线
  for (const sx of [-1, 1]) {
    add(headG, new THREE.SphereGeometry(0.026, 14, 10), skinShadeM, sx * 0.046, 0.0235, -0.1).scale.set(1.05, 0.74, 0.42);
    add(headG, new THREE.SphereGeometry(0.0178, 16, 12), eyeM, sx * 0.046, 0.022, -0.104).scale.set(1.08, 0.68, 0.6);
    add(headG, new THREE.SphereGeometry(0.0102, 12, 10), irisM, sx * 0.046, 0.0215, -0.1144).scale.set(1, 1, 0.34);
    add(headG, new THREE.SphereGeometry(0.005, 8, 8), pupilM, sx * 0.046, 0.0215, -0.1166).scale.set(1, 1, 0.32);
    add(headG, new THREE.SphereGeometry(0.0019, 6, 6), glintM, sx * 0.046 - 0.0038, 0.0258, -0.1182);
    add(headG, new THREE.SphereGeometry(0.0192, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), skinM, sx * 0.046, 0.022, -0.1042).scale.set(1.07, 0.7, 0.64);
    add(headG, new THREE.SphereGeometry(0.0192, 14, 8, 0, Math.PI * 2, Math.PI * 0.66, Math.PI * 0.2), skinM, sx * 0.046, 0.022, -0.1042).scale.set(1.07, 0.7, 0.64);
    add(headG, new THREE.CapsuleGeometry(0.0038, 0.032, 4, 8), browM, sx * 0.047, 0.047, -0.113, 0, sx * -0.18, Math.PI / 2 - sx * 0.12);
    // 耳朵（外耳轮 + 耳甲腔 + 耳垂）
    add(headG, new THREE.SphereGeometry(0.027, 12, 10), skinM, sx * 0.108, 0.008, 0.012).scale.set(0.36, 1.1, 0.64);
    add(headG, new THREE.SphereGeometry(0.015, 8, 8), skinShadeM, sx * 0.117, 0.008, 0.0).scale.set(0.32, 0.9, 0.5);
    add(headG, new THREE.SphereGeometry(0.009, 8, 6), skinM, sx * 0.105, -0.019, 0.004);
  }
  const maskFace = head === 'bandana' || (head === 'helmet' && V.balaclava);
  if (!maskFace) {
    add(headG, new THREE.CapsuleGeometry(0.0105, 0.04, 6, 10), skinM, 0, 0.018, -0.1215, 0.3, 0, 0).scale.set(0.92, 1, 1.05);
    add(headG, new THREE.SphereGeometry(0.0152, 12, 10), skinM, 0, -0.016, -0.1335).scale.set(1.05, 0.88, 0.95);
    for (const sx of [-1, 1]) {
      add(headG, new THREE.SphereGeometry(0.0098, 8, 8), skinM, sx * 0.013, -0.022, -0.126).scale.set(0.82, 0.8, 0.95);
      add(headG, new THREE.SphereGeometry(0.0036, 6, 6), nostrilM, sx * 0.0092, -0.0268, -0.1305).scale.set(1.0, 0.7, 0.7);
    }
    add(headG, RB(0.011, 0.016, 0.012, 0.004), skinShadeM, 0, -0.036, -0.1205);
    add(headG, new THREE.CapsuleGeometry(0.006, 0.03, 4, 8), lipM, 0, -0.048, -0.1175, 0, 0, Math.PI / 2).scale.set(1, 1, 0.7);
    add(headG, new THREE.CapsuleGeometry(0.0068, 0.024, 4, 8), lipM, 0, -0.06, -0.1155, 0, 0, Math.PI / 2).scale.set(1, 1, 0.72);
    add(headG, RB(0.036, 0.0028, 0.008, 0.001), mouthM, 0, -0.0542, -0.1225);
  }

  // ── 头饰
  if (head === 'none') {
    // 不戴头盔：头发全部/大部分露出来；可选红头带、眼镜、棒球帽（NPC）
    _buildHair(headG, V.hair, hairM, add, RB);
    if (V.capCol !== undefined) {
      add(headG, new THREE.SphereGeometry(0.131, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), capM, 0, 0.055, 0.008).scale.set(0.97, 1.0, 1.04);
      add(headG, RB(0.176, 0.018, 0.14, 0.02, 3), capM, 0, 0.08, -0.114, 0.16, 0, 0);
      add(headG, new THREE.SphereGeometry(0.017, 8, 6), capM, 0, 0.19, 0.008);
    }
    if (V.headband !== undefined) {
      add(headG, new THREE.TorusGeometry(0.129, 0.018, 8, 26), headbandM, 0, 0.082, 0.01, Math.PI / 2 + 0.08, 0, 0).scale.set(1.0, 1.05, 0.99);
      add(headG, new THREE.SphereGeometry(0.022, 8, 6), headbandM, 0.01, 0.08, 0.124);
      add(headG, RB(0.032, 0.115, 0.013, 0.005), headbandM, 0.028, 0.02, 0.128, -0.16, 0, 0.16);
      add(headG, RB(0.03, 0.1, 0.013, 0.005), headbandM, -0.012, 0.026, 0.132, -0.1, 0, -0.12);
    }
    if (V.glasses) {
      for (const sx of [-1, 1]) {
        add(headG, new THREE.TorusGeometry(0.031, 0.0055, 6, 18), gunM, sx * 0.048, 0.023, -0.13);
        add(headG, new THREE.BoxGeometry(0.011, 0.011, 0.11), gunM, sx * 0.112, 0.03, -0.082, 0, sx * 0.32, 0);
      }
      add(headG, new THREE.BoxGeometry(0.03, 0.009, 0.01), gunM, 0, 0.03, -0.134);
    }
  } else if (head === 'cap') {
    // 棒球帽（不戴头盔）：帽冠 + 帽檐 + 顶扣 + 后调节带 + 鬓角头发
    add(headG, new THREE.SphereGeometry(0.131, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), capM, 0, 0.052, 0.008).scale.set(0.97, 0.95, 1.05);
    add(headG, RB(0.172, 0.014, 0.135, 0.018, 3), capM, 0, 0.072, -0.108, 0.15, 0, 0);
    add(headG, new THREE.SphereGeometry(0.016, 8, 6), capM, 0, 0.178, 0.008);
    add(headG, new THREE.TorusGeometry(0.108, 0.01, 6, 20, Math.PI * 0.7), rubberM, 0, 0.062, 0.014, Math.PI / 2, Math.PI * 0.15, 0);
    for (const sx of [-1, 1]) add(headG, RB(0.012, 0.014, 0.012, 0.004), gunM, sx * 0.02, 0.062, 0.12);
  } else if (head === 'beanie') {
    // 针织冷帽（不戴头盔）：帽体 + 翻边 + 鬓角 + 可选护目镜/墨镜
    add(headG, new THREE.SphereGeometry(0.132, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), beanieM, 0, 0.05, 0.01).scale.set(0.97, 1.02, 1.05);
    add(headG, new THREE.TorusGeometry(0.128, 0.025, 10, 28), beanieM, 0, 0.052, 0.009, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.05);
    add(headG, new THREE.TorusGeometry(0.121, 0.011, 6, 24), _shadeMat(beanieM, 0.72), 0, 0.03, 0.008, Math.PI / 2, 0, 0).scale.set(0.98, 1.0, 1.05);
    add(headG, new THREE.SphereGeometry(0.02, 8, 6), _shadeMat(beanieM, 0.8), 0, 0.186, 0.01);
  } else if (head === 'bandana') {
    // 红头巾 + 蒙面（只露眼睛）
    add(headG, new THREE.SphereGeometry(0.133, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), helmM, 0, 0.044, 0.01).scale.set(0.965, 0.99, 1.04);
    add(headG, new THREE.TorusGeometry(0.131, 0.023, 8, 26), helmM, 0, 0.06, 0.006, Math.PI / 2 + 0.08, 0, 0).scale.set(0.98, 1.03, 1.0);
    add(headG, new THREE.SphereGeometry(0.024, 8, 6), helmM, 0.015, 0.05, 0.128);
    add(headG, RB(0.07, 0.19, 0.035, 0.014), helmM, 0.03, -0.05, 0.128, 0.16, 0, 0.12);
    add(headG, RB(0.055, 0.15, 0.035, 0.014), helmM, -0.012, -0.035, 0.136, 0.12, 0, -0.1);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.129, 26, 16, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), maskM);
    mask.position.set(0, 0.034, -0.006); mask.scale.set(0.97, 1.03, 1.07); mask.castShadow = true; headG.add(mask);
    add(headG, new THREE.TorusGeometry(0.119, 0.011, 6, 22), strapM, 0, 0.03, 0.004, Math.PI / 2, 0, 0).scale.set(0.99, 1.02, 1.0);
    add(headG, new THREE.SphereGeometry(0.021, 10, 8), maskM, 0, -0.012, -0.146).scale.set(0.85, 1.15, 0.7);
    add(headG, RB(0.06, 0.05, 0.04, 0.012), pouchM, -0.133, -0.006, 0.004);
  } else if (head === 'shemagh') {
    // 格纹头巾（红白头巾披头 + 黑色头箍 agal + 两侧/背后垂布 + 颈围）
    for (const sx of [-1, 1]) add(headG, RB(0.05, 0.2, 0.1, 0.022), shemaghM, sx * 0.118, -0.045, 0.022, 0, 0, sx * 0.08);
    add(headG, RB(0.2, 0.27, 0.05, 0.022), shemaghM, 0, -0.075, 0.102, 0.1, 0, 0);
    add(headG, new THREE.SphereGeometry(0.14, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), shemaghM, 0, 0.052, 0.01).scale.set(0.99, 0.99, 1.05);
    add(headG, RB(0.2, 0.042, 0.05, 0.018), shemaghM, 0, 0.108, -0.098, 0.35, 0, 0);
    for (const yy of [0.108, 0.128]) add(headG, new THREE.TorusGeometry(0.127, 0.011, 8, 26), rubberM, 0, yy, 0.01, Math.PI / 2, 0, 0).scale.set(1.0, 1.0, 1.05);
    add(headG, new THREE.TorusGeometry(0.082, 0.03, 10, 22), scarfM, 0, -0.115, 0.006, Math.PI / 2, 0, 0).scale.set(1.06, 1.0, 1.12);
  } else if (head === 'pcap') {
    // 警员藏青大檐帽（帽筒 / 帽顶 / 金帽带 / 黑漆帽檐 / 帽徽）
    add(headG, new THREE.SphereGeometry(0.126, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, 0, 0.05, 0.012).scale.set(0.95, 1.04, 1.04);
    add(headG, new THREE.CylinderGeometry(0.14, 0.146, 0.064, 26), helmM, 0, 0.103, 0.008);
    add(headG, new THREE.CylinderGeometry(0.158, 0.141, 0.026, 26), helmM, 0, 0.146, 0.01);
    add(headG, new THREE.CylinderGeometry(0.147, 0.147, 0.02, 26), goldM, 0, 0.082, 0.008);
    add(headG, new THREE.CylinderGeometry(0.162, 0.162, 0.013, 20, 1, false, Math.PI - 0.9, 1.8), plainMat('brim', 0x0d1118, 0.15, 0.5), 0, 0.062, -0.042, 0.14, 0, 0);
    add(headG, RB(0.05, 0.04, 0.016, 0.006), goldM, 0, 0.112, -0.14);
    add(headG, new THREE.CylinderGeometry(0.013, 0.013, 0.014, 8), goldM, 0, 0.112, -0.15, Math.PI / 2, 0, 0);
    if (!V.sunglasses) add(headG, new THREE.TorusGeometry(0.112, 0.008, 6, 24), strapM, 0, 0.046, 0.006, Math.PI / 2, 0, 0).scale.set(0.95, 0.9, 1.0);
  } else if (head === 'helmet') {
    // 战术头盔：盔体 + 包边 + 导轨 + NVG 底座 + 魔术贴 + 下巴带 + 护目镜（放下 / 翻起）+ 耳机麦克风
    if (V.balaclava) {
      add(headG, new THREE.SphereGeometry(0.126, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), maskM, 0, 0.05, 0.012).scale.set(0.95, 1.05, 1.03);
      add(headG, new THREE.SphereGeometry(0.129, 26, 16, 0, Math.PI * 2, Math.PI * 0.565, Math.PI * 0.435), maskM, 0, 0.034, -0.006).scale.set(0.97, 1.02, 1.07);
      for (const sx of [-1, 1]) add(headG, new THREE.SphereGeometry(0.03, 10, 8), maskM, sx * 0.1, 0.02, 0.0).scale.set(0.4, 1.1, 1.2);
    }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.139, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), helmM);
    helmet.position.set(0, 0.046, 0.008); helmet.scale.set(0.97, 1.02, 1.06); helmet.castShadow = true; headG.add(helmet);
    add(headG, new THREE.TorusGeometry(0.136, 0.013, 8, 28), rubberM, 0, 0.06, 0.008, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.06);
    for (const sx of [-1, 1]) add(headG, RB(0.02, 0.032, 0.115, 0.008), rubberM, sx * 0.137, 0.062, 0.0);
    add(headG, RB(0.05, 0.054, 0.03, 0.01), rubberM, 0, 0.138, -0.092, -0.4, 0, 0);
    add(headG, RB(0.03, 0.03, 0.022, 0.006), gunM2, 0, 0.152, -0.11, -0.4, 0, 0);
    add(headG, RB(0.09, 0.012, 0.11, 0.006), pouchM, 0, 0.168, 0.02);
    add(headG, RB(0.04, 0.014, 0.24, 0.006), pouchM, 0.058, 0.146, 0.03, 0, 0, -0.5);
    // 下巴带 + 后托
    add(headG, new THREE.TorusGeometry(0.064, 0.007, 6, 22), strapM, 0, -0.112, -0.02, Math.PI / 2 - 0.12, 0, 0).scale.set(1.05, 1.05, 1.2);
    for (const sx of [-1, 1]) add(headG, new THREE.CylinderGeometry(0.006, 0.006, 0.1, 6), strapM, sx * 0.1, -0.045, -0.02, 0.14, 0, sx * -0.28);
    add(headG, RB(0.042, 0.02, 0.022, 0.006), rubberM, 0, -0.13, -0.062, 0.35, 0, 0);
    if (V.goggles) {
      for (const sx of [-1, 1]) add(headG, RB(0.054, 0.042, 0.028, 0.012), rubberM, sx * 0.046, 0.024, -0.106);
      add(headG, RB(0.186, 0.054, 0.044, 0.018), rubberM, 0, 0.026, -0.102);
      add(headG, RB(0.158, 0.036, 0.018, 0.011), lensM, 0, 0.026, -0.127);
      add(headG, RB(0.226, 0.016, 0.05, 0.008), accentM, 0, 0.058, -0.106);
      add(headG, new THREE.TorusGeometry(0.133, 0.012, 6, 24, Math.PI), rubberM, 0, 0.05, 0.01, Math.PI / 2, 0, Math.PI);
    } else if (V.gogglesUp) {
      add(headG, RB(0.19, 0.06, 0.05, 0.018), rubberM, 0, 0.118, -0.092, 0.85, 0, 0);
      add(headG, RB(0.165, 0.04, 0.02, 0.012), lensM, 0, 0.128, -0.115, 0.85, 0, 0);
      add(headG, new THREE.TorusGeometry(0.133, 0.012, 6, 22), rubberM, 0, 0.118, 0.0, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.06);
    }
    if (V.headset) _buildHeadset(headG, add, RB, rubberM, accentM);
  }

  // ── 胡须 / 墨镜 / 围脖 / 小胡子
  if (V.beard && !(head === 'bandana') && !(head === 'helmet' && V.balaclava)) _buildBeard(headG, V.beard, beardM, add, RB);
  if (V.mustache && !V.beard) add(headG, RB(0.06, 0.016, 0.022, 0.007), beardM, 0, -0.044, -0.119, 0.12, 0, 0);
  if (V.sunglasses) {
    const underHelmet = head === 'helmet';
    if (!underHelmet) _buildShades(headG, add, RB, darkLensM, gunM);
  }
  if (head === 'beanie' && V.goggles) {
    for (const sx of [-1, 1]) add(headG, RB(0.058, 0.048, 0.03, 0.012), rubberM, sx * 0.048, 0.023, -0.106);
    add(headG, RB(0.196, 0.06, 0.048, 0.018), rubberM, 0, 0.026, -0.101);
    add(headG, RB(0.168, 0.04, 0.02, 0.012), lensM, 0, 0.026, -0.127);
    add(headG, new THREE.TorusGeometry(0.131, 0.012, 6, 24), rubberM, 0, 0.05, 0.008, Math.PI / 2, 0, 0).scale.set(0.99, 1.0, 1.05);
  }
  if (head === 'beanie' && V.sunglasses) _buildShades(headG, add, RB, darkLensM, gunM);
  if (V.headset && head !== 'helmet') _buildHeadset(headG, add, RB, rubberM, accentM);
  if (V.scarf !== undefined && head !== 'shemagh') {
    add(headG, new THREE.TorusGeometry(0.082, 0.03, 10, 22), scarfM, 0, -0.112, 0.006, Math.PI / 2, 0, 0).scale.set(1.06, 1.0, 1.12);
    add(headG, RB(0.16, 0.1, 0.05, 0.02), scarfM, 0.02, -0.175, -0.082, 0.22, 0, 0.12);
  }
}
let _shadeCache = new Map();
function _shadeMat(mat, f) {
  const k = mat.uuid + '|' + f;
  if (_shadeCache.has(k)) return _shadeCache.get(k);
  const m = mat.clone(); m.color.multiplyScalar(f); _shadeCache.set(k, m); return m;
}

export function buildCharacter(team, style = null, variant = null) {
  const isCop = style === 'police', isCT = team === 'CT', isT = !isCT;
  const isNpc = typeof style === 'string' && style.indexOf('civilian') === 0;      // v1.7：市民 NPC（便装，无武器 / 无装具）
  const V = _resolveV(team, style, variant);                                      // v3.4：造型变体（发型 / 胡须 / 头饰 / 袖子 / 配色）
  const M = _charMats(team, style, V);
  const { uniM, pantsM, vestM, pouchM, beltM, gloveM, bootM, soleM, strapM, rubberM, skinM, skinShadeM, helmM, maskM, hairM, beardM, gunM, gunM2, steelM, brassM, lensM, darkLensM, accentM, goldM, eyeM, irisM, pupilM, glintM, nostrilM, mouthM, browM, lipM, patchM, capM, beanieM, scarfM, headbandM, shemaghM } = M;
  const g = new THREE.Group();
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const beltP = beltM || pouchM;
  const RB = (w, h, d, r = 0.012, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.45, h * 0.45, d * 0.45));

  /* ─────────────── 腿（髋部枢轴 y=0.84）：大腿 + 侧袋 + 护膝(绑带) + 小腿 + 战术靴 ─────────────── */
  const mkLeg = (sx) => {
    const hip = new THREE.Group(); hip.position.set(sx * 0.096, 0.84, 0);
    add(hip, new THREE.CapsuleGeometry(0.082, 0.22, 6, 14), pantsM, 0, -0.2, 0).scale.set(1, 1, 1.06);
    if (!isNpc) {
    add(hip, RB(0.045, 0.155, 0.115, 0.014), pantsM, sx * 0.078, -0.235, 0.005);           // 大腿侧袋
    add(hip, RB(0.05, 0.045, 0.12, 0.01), pouchM, sx * 0.082, -0.165, 0.005);               // 侧袋盖
    add(hip, new THREE.SphereGeometry(0.084, 14, 10), pouchM, 0, -0.415, -0.04).scale.set(0.9, 1.02, 0.72);   // 护膝
    add(hip, RB(0.1, 0.035, 0.06, 0.012), rubberM, 0, -0.415, -0.098);                      // 护膝硬壳
    for (const yy of [-0.375, -0.455]) add(hip, new THREE.TorusGeometry(0.086, 0.011, 5, 16), strapM, 0, yy, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
    }
    add(hip, new THREE.CapsuleGeometry(0.064, 0.22, 6, 14), pantsM, 0, -0.565, 0);           // 小腿
    add(hip, new THREE.CylinderGeometry(0.074, 0.068, 0.16, 14), bootM, 0, -0.7, 0.004);     // 靴筒
    add(hip, new THREE.TorusGeometry(0.078, 0.012, 6, 14), rubberM, 0, -0.628, 0.004, Math.PI / 2, 0, 0);   // 靴口皮圈
    add(hip, RB(0.142, 0.11, 0.27, 0.03, 3), bootM, 0, -0.775, -0.045);                      // 靴面
    add(hip, new THREE.SphereGeometry(0.076, 14, 10), bootM, 0, -0.782, -0.155).scale.set(1.0, 0.7, 1.12);  // 钢头
    add(hip, RB(0.15, 0.075, 0.075, 0.02), bootM, 0, -0.788, 0.075);                         // 后跟
    add(hip, RB(0.156, 0.035, 0.31, 0.012), soleM, 0, -0.838, -0.04);                         // 鞋底
    for (let i = 0; i < 3; i++) add(hip, new THREE.BoxGeometry(0.115, 0.012, 0.02), rubberM, 0, -0.708 - i * 0.028, -0.105 - i * 0.02, 0.3 + i * 0.2, 0, 0); // 鞋带
    if (isNpc) { /* 市民：无枪套 / 匕首 */ } else if (sx > 0) {   // 右腿快拔枪套（腿挂板 + 手枪握把 + 两条绑带）
      add(hip, RB(0.03, 0.17, 0.11, 0.012), rubberM, 0.086, -0.255, -0.005);
      add(hip, RB(0.026, 0.055, 0.085, 0.008), gunM2, 0.106, -0.175, -0.02, 0, 0, 0.1);
      add(hip, RB(0.026, 0.03, 0.03, 0.006), gunM, 0.112, -0.145, 0.02, 0.3, 0, 0);
      for (const yy of [-0.19, -0.315]) add(hip, new THREE.TorusGeometry(0.085, 0.012, 5, 16), strapM, 0, yy, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
    } else {        // 左腿：止血带 + 战术匕首（刀鞘）
      add(hip, new THREE.TorusGeometry(0.088, 0.012, 5, 16), accentM, 0, -0.33, 0, Math.PI / 2, 0, 0).scale.set(1, 1, 1.06);
      add(hip, RB(0.03, 0.16, 0.06, 0.01), rubberM, -0.085, -0.14, 0.04, 0.1, 0, 0);
      add(hip, RB(0.028, 0.07, 0.032, 0.008), gunM2, -0.09, -0.045, 0.05, 0.1, 0, 0);
    }
    g.add(hip); return hip;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  /* ─────────────── 躯干（枢轴 y=1.12）：胸腔 + 背心 / 胸挂 + MOLLE + 弹匣包 + 电台 + 背包 + 腰带 ─────────────── */
  const torso = new THREE.Group(); torso.position.y = 1.12; torso.scale.x = 0.86; g.add(torso);
  add(torso, new THREE.CylinderGeometry(0.19, 0.168, 0.28, 18), uniM, 0, 0.06, 0).scale.z = 0.74;              // 腰腹
  add(torso, new THREE.SphereGeometry(0.226, 22, 16), uniM, 0, 0.33, 0).scale.set(1.0, 0.8, 0.68);           // 胸腔
  add(torso, new THREE.CylinderGeometry(0.1, 0.2, 0.08, 18), uniM, 0, 0.452, 0).scale.z = 0.64;                // 肩线 / 斜方肌
  add(torso, new THREE.TorusGeometry(0.056, 0.02, 8, 20), uniM, 0, 0.492, 0.004, Math.PI / 2, 0, 0);          // 领口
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
  add(torso, RB(0.335, 0.2, 0.255, 0.06, 3), pantsM, 0, -0.185, 0);                                                  // 骨盆 / 胯
  add(torso, RB(0.4, 0.065, 0.285, 0.025), strapM, 0, 0.0, 0);                                                  // 腰带
  add(torso, RB(0.08, 0.05, 0.022, 0.008), steelM, 0, 0.0, -0.148);                                             // 皮带扣

  /* ─────────────── 头（枢轴 y=1.68）：v3.4 写实头雕 + 多套头饰（不戴头盔的 T / 棒球帽 / 冷帽 / 格纹头巾 / 头盔）─────────────── */
  const headG = new THREE.Group(); headG.position.y = 1.68; g.add(headG);
  _buildHeadG(headG, { isT, isCT, isCop, isNpc, V, M, add, RB });

  /* ─────────────── 手臂（肩部枢轴 y=1.40）：三角肌 + 上臂 + 肘垫 + 前臂 + 手套(掌/四指/拇指) + 步枪 ─────────────── */
  const arms = new THREE.Group(); arms.position.set(0, 1.40, 0); g.add(arms);
  const mkArm = (sx) => {
    const a = new THREE.Group(); a.position.set(sx * 0.240, 0, 0);
    add(a, new THREE.SphereGeometry(0.074, 16, 12), uniM, 0, -0.004, -0.02).scale.set(1.06, 0.86, 1.0);
    add(a, new THREE.CapsuleGeometry(0.05, 0.2, 6, 12), uniM, 0, -0.08, -0.13, -0.78, 0, 0);
    add(a, new THREE.SphereGeometry(0.052, 12, 9), V.shortSleeve ? skinM : pouchM, -sx * 0.02, -0.19, -0.245).scale.set(0.88, 1.08, 0.9);
    const foreM = V.shortSleeve ? skinM : uniM;                       // v3.4：卷袖 / 短袖 → 前臂露出皮肤
    const fingerM = V.shortSleeve ? skinM : gloveM;                  // 无指手套（露指）
    add(a, new THREE.CapsuleGeometry(0.046, 0.19, 6, 12), foreM, -sx * 0.13, -0.19, -0.39, -1.25, sx * 0.45, 0);
    add(a, new THREE.TorusGeometry(0.046, 0.012, 6, 14), gloveM, -sx * 0.158, -0.215, -0.452, -1.25 - Math.PI / 2, sx * 0.45, 0).scale.set(1.0, 1.0, 1.9);
    if (sx < 0 && !isNpc) add(a, new THREE.CylinderGeometry(0.049, 0.049, 0.022, 14), rubberM, -sx * 0.168, -0.222, -0.478, -1.25, sx * 0.45, 0);   // 左腕战术手表
    const hand = new THREE.Group(); hand.position.set(-sx * 0.19, -0.226, -0.528); hand.rotation.set(-0.9, sx * 0.3, sx * 0.2); a.add(hand);
    add(hand, RB(0.07, 0.085, 0.085, 0.022, 3), gloveM, 0, 0, 0);
    for (let i = 0; i < 4; i++) add(hand, new THREE.CapsuleGeometry(0.0115, 0.052, 4, 8), fingerM, (i - 1.5) * 0.0175, -0.047, -0.028, 1.2, 0, 0);
    add(hand, new THREE.CapsuleGeometry(0.013, 0.046, 4, 8), fingerM, -sx * 0.043, -0.012, -0.02, 0.65, 0, -sx * 0.95);
    add(hand, RB(0.048, 0.032, 0.06, 0.012), rubberM, 0, 0.036, 0.006);
    arms.add(a); return a;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  /* ─────────────── 步枪（arms 局部坐标）：机匣 / 导轨 / 护木 / 红点镜 / 弹匣 / 枪托 / 枪灯 / 前握把 ─────────────── */
  const gun = new THREE.Group(); gun.position.set(0.07, -0.17, -0.54); arms.add(gun);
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
  return { group: g, legL, legR, torso, headG, arms, armL, armR, gun, muzzle, gunBarrel, isNpc, variant: V.key, variantLabel: V.label || '', bodyScale: V.build || 1 };
}

export class RemoteManager {
  constructor(scene, map, effects, sfx, physics = null) {
    this.scene = scene; this.map = map; this.effects = effects; this.sfx = sfx;
    this.physics = physics;        // Rapier 物理世界：远程玩家碰撞胶囊 + 阵亡布娃娃
    this.players = new Map();
    this.localTeam = 'T';
    this.solo = false;
    this._tmp = new THREE.Vector3();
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
        r.hp = b.hp; r.armor = b.armor; r.helmet = b.helmet; r.alive = b.alive; r.flags = b.flags; r.weapon = b.weapon;
        if (b.teamFlag !== undefined) { const tm = b.teamFlag ? 'T' : 'CT'; if (tm !== r.info.team) r.info.team = tm; }
        if (r.hitFlash > 0) r.hitFlash -= dt;
      } else {
        // 训练假人：死亡后自动复活
        if (!r.cop && !r.npc && !r.alive && now >= r.respawnAt) { r.alive = true; r.hp = 100; r.buf.length = 0; }   // 警员阵亡由 PoliceSystem 调度复活；NPC 不自动复活
        if (r.hitFlash > 0) r.hitFlash -= dt;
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
      r.group.visible = r.alive && !r.inVehicle && !this.isCloaked(r, now);   // v3.1：光学迷彩 → 敌方看不到模型
      if (this.physics && r.body) this.physics.syncRemoteBody(r.body, r.x, r.y, r.z, r.alive && !r.inVehicle);
      if (!r.alive || r.inVehicle) continue;
      const crouch = (r.flags & 1) ? 1 : 0;
      const s = crouch ? 0.72 : 1;
      r.group.scale.set(r.bodyScale || 1, r.bodyScale || 1, r.bodyScale || 1);
      r.legL.scale.y = s; r.legR.scale.y = s;
      r.torso.position.y = 1.12 * s; r.torso.scale.y = s;
      r.headG.position.y = 1.68 * s;
      r.arms.position.y = 1.38 * s;
      r.arms.rotation.x = Math.max(-1.2, Math.min(1.2, r.pitch));

      // 走路摆腿
      const moving = (r.flags & 8) ? 1 : 0;
      r.walkPhase += dt * (moving ? 11 : 0);
      const swing = moving ? Math.sin(r.walkPhase) * 0.62 : 0;
      r.legL.rotation.x = swing; r.legR.rotation.x = -swing;
      r.torso.position.y += moving ? Math.abs(Math.sin(r.walkPhase)) * 0.03 : 0;

      // 枪型随武器长度变化
      const wdef = WEAPONS[WEAPON_IDS[r.weapon | 0]];
      let len = 0.42;
      if (wdef) { if (wdef.type === 'sniper') len = 0.95; else if (wdef.type === 'rifle' || wdef.type === 'mg') len = 0.72; else if (wdef.type === 'smg' || wdef.type === 'shotgun') len = 0.55; else if (wdef.type === 'pistol') len = 0.22; else if (wdef.type === 'knife') len = 0.05; else len = 0.1; }
      r.gunBarrel.scale.z = Math.max(0.05, len / 0.42);
      r.gunBarrel.position.z = -(0.15 + len * 0.5);
      r.gun.visible = !r.npc && !(wdef && wdef.type === 'knife');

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
      const hy = r.y + 1.68 * crouchS;
      let tHead = raySphere(ox, oy, oz, dx, dy, dz, r.x, hy, r.z, 0.2);
      // 身体圆柱：脚到肩
      const tBody = rayCylinder(ox, oy, oz, dx, dy, dz, r.x, r.z, 0.34, r.y + 0.02, r.y + 1.5 * crouchS);
      let t = Infinity, part = 'body';
      if (tHead !== null && tHead < t) { t = tHead; part = 'head'; }
      if (tBody !== null && tBody < t) { t = tBody; part = (oy + dy * tBody) < r.y + 0.74 * crouchS ? 'legs' : 'body'; }
      if (t === Infinity || t > maxDist) continue;
      if (!best || t < best.t) {
        best = { id: r.id, t, part, remote: r, point: [ox + dx * t, oy + dy * t, oz + dz * t] };
      }
    }
    return best;
  }

  // 训练场：对假人造成伤害（击杀时生成关节布娃娃，子弹冲量把身体打飞）
  soloDamage(id, dmg, opts = {}) {
    const r = this.players.get(id);
    if (!r || !r.alive) return null;
    r.hp = Math.max(0, r.hp - dmg);
    r.hitFlash = 0.12;
    if (r.cop && this.onCopHurt) this.onCopHurt(r, dmg);
    if (r.hp <= 0) {
      r.alive = false;
      r.respawnAt = r.npc ? 0 : performance.now() + 2000;
      this._spawnRagdoll(r, opts.dir || null, opts.part || 'body', opts.hs);
      if (r.cop && this.onCopKilled) this.onCopKilled(r, opts);
      else if (this.onKilled) this.onKilled(r, opts);
      return { killed: true, hp: 0 };
    }
    return { killed: false, hp: r.hp };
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
    this.physics.spawnRagdoll({ x: r.x, y: r.y, z: r.z, yaw: r.yaw, team: r.info.team, impulse: imp, part: part || 'body', variant: r.variant || r.npcStyle || null, npc: !!r.npc, cop: !!r.cop });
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