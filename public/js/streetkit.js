// ═══════════════════════════════════════════════════════════════════════════
// v4.32 街头模型构建套件（streetkit.js）—— 顶点色合并器 + 招牌画布贴图
//   · Kit：把摊位 / 杂物拆成几十个基础几何（盒 / 柱 / 球 / 锥 / 环），按顶点色合并成 1 个网格（+1 个自发光网格）
//     → 一个整摊位只占 1~2 次 draw call（CPU 渲染也轻）；招牌等带文字的部件单独用 canvas 贴图小平面
//   · makeSignTex(text, opts)：中文招牌 / 纸牌画布贴图（带缓存）
//   · 给 streetfolk.js（新职业摊位）与 streetprops.js（城市杂物 InstancedMesh）共用
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const FONT = '"Noto Sans CJK SC","Microsoft YaHei","PingFang SC",system-ui,sans-serif';

/* 顶点色材质：整个合并网格共用（CPU 极速档会被 CpuFast 自动降级成 Lambert，vertexColors 保留） */
export const KIT_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.14 });
/* 自发光部件（炭火 / 灯泡 / 灯箱 / 屏幕）：不受光照影响，夜里也亮 */
export const KIT_GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const _col = new THREE.Color();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

/* 把一个几何体烘成带顶点色的非索引几何（统一属性：position / normal / color） */
export function bake(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv'); g.deleteAttribute('uv1'); g.deleteAttribute('uv2'); g.deleteAttribute('tangent');
  if (!g.attributes.normal) g.computeVertexNormals();
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(sx, sy, sz);
  g.applyMatrix4(_m.compose(_v, _q, _s));
  const n = g.attributes.position.count, arr = new Float32Array(n * 3);
  _col.set(color);
  const r = _col.r, gg = _col.g, b = _col.b;
  for (let i = 0; i < n; i++) { arr[i * 3] = r; arr[i * 3 + 1] = gg; arr[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/* 合并一组「带顶点色几何」→ 单个 BufferGeometry（失败返回 null） */
export function mergeColored(list) {
  if (!list.length) return null;
  const merged = BufferGeometryUtils.mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged || null;
}

/* ═════════════════════ 模型构建器 ═════════════════════ */
export class Kit {
  constructor() { this.parts = []; this.glows = []; this.extras = []; this.n = 0; }
  _push(arr, geo, color, x, y, z, rx, ry, rz, sx, sy, sz) { arr.push(bake(geo, color, x, y, z, rx, ry, rz, sx, sy, sz)); this.n++; return this; }
  box(w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this._push(this.parts, new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(rt, rb, h, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 10) { return this._push(this.parts, new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz); }
  sph(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 8) { return this._push(this.parts, new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  cone(r, h, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) { return this._push(this.parts, new THREE.ConeGeometry(r, h, seg), color, x, y, z, rx, ry, rz); }
  torus(R, r, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 12) { return this._push(this.parts, new THREE.TorusGeometry(R, r, 6, seg), color, x, y, z, rx, ry, rz); }
  // 自发光部件
  gbox(w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this._push(this.glows, new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  gcyl(rt, rb, h, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) { return this._push(this.glows, new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz); }
  gsph(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 8) { return this._push(this.glows, new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  // 带贴图的招牌小平面（默认面朝 -Z，即摊位正面）
  sign(tex, w, h, x = 0, y = 1.5, z = -0.6, ry = Math.PI, rx = 0, opts = {}) {
    const mat = opts.glow
      ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!opts.alpha, side: opts.single ? THREE.FrontSide : THREE.DoubleSide, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.02, transparent: !!opts.alpha, side: opts.single ? THREE.FrontSide : THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    this.extras.push(m); return m;
  }
  // 直接加入外部网格（不合并）
  add(obj) { this.extras.push(obj); return this; }
  build(opts = {}) {
    const g = new THREE.Group();
    const body = mergeColored(this.parts); this.parts = [];
    if (body) { const m = new THREE.Mesh(body, opts.mat || KIT_MAT); m.castShadow = false; m.receiveShadow = true; g.add(m); }
    const glow = mergeColored(this.glows); this.glows = [];
    if (glow) { const m = new THREE.Mesh(glow, opts.glowMat || KIT_GLOW); m.frustumCulled = true; g.add(m); }
    for (const e of this.extras) g.add(e);
    this.extras = [];
    return g;
  }
}

/* 一次性把 Kit 构建成「单几何」（给 InstancedMesh 用：不含贴图招牌） */
export function buildGeo(fn, mat = KIT_MAT) {
  const k = new Kit(); fn(k);
  const body = mergeColored(k.parts), glow = mergeColored(k.glows);
  return { body, glow, mat };
}

/* ═════════════════════ 招牌 / 纸板牌 canvas 贴图 ═════════════════════ */
const _texCache = new Map();
export function makeSignTex(text, opts = {}) {
  const key = text + '|' + JSON.stringify(opts);
  if (_texCache.has(key)) return _texCache.get(key);
  const vertical = !!opts.vertical;
  const w = opts.w || (vertical ? 160 : 512), h = opts.h || (vertical ? 640 : 160);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const bg = opts.bg || '#9b1c1c', fg = opts.fg || '#fff6e0', accent = opts.accent || '#ffd34a';
  const paper = opts.paper;
  if (paper === 'cardboard') {
    g.fillStyle = '#b58a56'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${90 + Math.random() * 50},${60 + Math.random() * 36},${30 + Math.random() * 18},${0.05 + Math.random() * 0.1})`; g.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 30, 2 + Math.random() * 4); }
    g.strokeStyle = 'rgba(60,38,18,0.55)'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
  } else if (paper === 'paper') {
    g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9bda4'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
  } else if (paper === 'dark') {
    g.fillStyle = '#14171c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = accent; g.lineWidth = Math.max(4, h * 0.05); g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
  } else {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, opts.bg2 || bg); gr.addColorStop(1, bg);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = accent; g.lineWidth = Math.max(4, h * 0.05); g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
    g.fillStyle = accent; g.fillRect(h * 0.08, h - h * 0.15, w - h * 0.16, h * 0.03);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (paper === 'paper' || paper === 'cardboard') {
    const chars = String(text).split('');
    g.fillStyle = opts.fg || (paper === 'cardboard' ? '#24160c' : '#1d1d1d');
    if (opts.wrap && chars.length > opts.wrap) {
      const per = opts.wrap, lines = []; for (let i = 0; i < chars.length; i += per) lines.push(chars.slice(i, i + per).join(''));
      let fs = Math.floor(Math.min(h * 0.84 / lines.length, w * 0.84 / per));
      fs = Math.max(10, Math.round(fs * 0.92));
      g.font = `800 ${fs}px ${FONT}`;
      const lh = fs * 1.14, y0 = h / 2 - (lines.length - 1) * lh / 2;
      lines.forEach((ln, i) => g.fillText(ln, w / 2, y0 + i * lh));
    } else {
      let fs = Math.floor(h * (opts.fs || 0.5));
      g.font = `800 ${fs}px ${FONT}`;
      while (g.measureText(text).width > w * 0.86 && fs > 10) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; }
      g.fillText(text, w / 2, h / 2 + 2);
    }
  } else if (vertical) {
    const chars = String(text).replace(/[ ·]/g, '').split('');
    const fs = Math.min(Math.floor(w * 0.82), Math.floor((h - 60) / Math.max(1, chars.length) * 1.02));
    g.font = `900 ${fs}px ${FONT}`;
    const lh = (h - 60) / Math.max(1, chars.length);
    g.shadowColor = accent; g.shadowBlur = 10;
    chars.forEach((ch, i) => { g.fillStyle = i === chars.length - 1 ? accent : fg; g.fillText(ch, w / 2, 30 + lh * (i + 0.5)); });
    g.shadowBlur = 0;
  } else {
    // 霓虹招牌：主文字 + 下方副标题（如果有）
    const fs = Math.floor(h * (opts.fs || 0.58));
    g.font = `900 ${fs}px ${FONT}`;
    g.shadowColor = accent; g.shadowBlur = h * 0.1;
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 - (opts.sub ? h * 0.07 : 0) + 2);
    g.shadowBlur = 0;
    if (opts.sub) { g.font = `700 ${Math.floor(h * 0.19)}px ${FONT}`; g.fillStyle = accent; g.fillText(opts.sub, w / 2, h * 0.84); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texCache.set(key, t);
  return t;
}

/* 伪随机（确定性摆放） */
export function lcg(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
