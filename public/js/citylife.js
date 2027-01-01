// ═══════════════════════════════════════════════════════════════════════════
// v4.6 城市生活系统（citylife.js）—— 更多街道家具 · 可交互物件 · 水效果
//   · 沿道路两侧人行道程序化摆放大量精细街道道具（确定性种子，全图一致）
//   · 可交互（F）：
//       消防栓 —— 拧开 / 关上顶部阀门：高压水柱 + 侧向水枪 + 水雾 + 渐大的水洼 + 嘶嘶水声
//       长椅 / 咖啡椅 / 公交候车亭座椅 —— 坐下（视角降低、可自由转头，再按 F 或移动起身）
//       躺椅 —— 躺下（后仰贴合靠背，视角更低，可看天看海）
//       自动售货机 —— 掉出一罐冰镇饮料（+15 生命，20 秒冷却，屏幕闪烁/掉罐动画）
//       邮筒 —— 塞进一封信（投递口翻板动画 + 提示）
//       电话亭 —— 拿起听筒（随机彩蛋台词）
//   · 自动水景：草坪弹起式洒水器（旋转水雾）、车道洒水器
//   · 纯装饰：自行车 + 停放架、花箱、锥桶、停车计时器、交通信号灯（红黄绿循环）、井盖、
//     报箱、垃圾桶、路灯柱挂旗、消火栓箱、公交站牌……
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { dressMaterial } from './surfmaps.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
function lcg(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

/* ───────────────────────── 共享材质（全部程序化 PBR 参数） ───────────────────────── */
export function buildMats() {
  // v4.12：std(color, {rough, metal, tex}) —— tex 指定程序化表面贴图种类（brushed/wood/flake/concrete/rock/rubber/polymer）
  const std = (color, o = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0.05, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1 });
    if (o.tex) dressMaterial(m, o.tex, { normalScale: o.ns ?? (o.tex === 'concrete' || o.tex === 'rock' ? 0.5 : o.tex === 'wood' ? 0.38 : o.tex === 'flake' ? 0.12 : 0.24), map: o.tex !== 'brushed' });
    return m;
  };
  const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const M = {};
  M.hydrantRed = std(0xc6281c, { rough: 0.42, metal: 0.35, tex: 'flake' });
  M.hydrantCap = std(0xd9b23a, { rough: 0.35, metal: 0.7, tex: 'brushed' });
  M.iron = std(0x23272c, { rough: 0.52, metal: 0.65, tex: 'brushed' });
  M.steel = std(0x9aa3ac, { rough: 0.3, metal: 0.85, tex: 'brushed' });
  M.darkSteel = std(0x3a4048, { rough: 0.45, metal: 0.7, tex: 'brushed' });
  M.wood = std(0x8a5a32, { rough: 0.82, tex: 'wood' });
  M.woodDark = std(0x5e3d22, { rough: 0.85, tex: 'wood' });
  M.rubber = std(0x15171a, { rough: 0.92, tex: 'rubber' });
  M.white = std(0xe9ecef, { rough: 0.5, tex: 'flake' });
  M.concrete = std(0x9b9890, { rough: 0.95, tex: 'concrete', ns: 0.55 });
  M.soil = std(0x3d2b1d, { rough: 1, tex: 'rock' });
  M.leaf = std(0x2f7a40, { rough: 0.85 });
  M.leaf2 = std(0x3f9552, { rough: 0.85 });
  M.orange = std(0xff6a1a, { rough: 0.6, tex: 'flake' });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x9fd3e8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.36, depthWrite: false });
  M.emitWhite = std(0xf4f7ff, { emissive: 0xdfe9ff, ei: 1.4, rough: 0.4 });
  M.blue = std(0x1f5fa8, { rough: 0.45, metal: 0.25, tex: 'flake' });
  M.green = std(0x1f7a4a, { rough: 0.45, metal: 0.3, tex: 'flake' });
  M.yellow = std(0xe8b820, { rough: 0.45, metal: 0.2, tex: 'flake' });
  M.red = std(0xb3231e, { rough: 0.45, metal: 0.2, tex: 'flake' });
  M.cushion = std(0x2f8f8a, { rough: 0.9 });
  M.cushion2 = std(0xe0b24a, { rough: 0.9 });
  M.black = std(0x111316, { rough: 0.6, tex: 'polymer' });
  // 条纹遮阳伞布
  M.parasol = new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvas(128, 128, (g) => { g.fillStyle = '#f2ede0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c8452f'; for (let i = 0; i < 8; i++) g.fillRect(i * 16, 0, 8, 128); }) });
  // 售货机灯箱
  M.vendFront = new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.55, map: canvas(128, 256, (g) => {
    g.fillStyle = '#0b1420'; g.fillRect(0, 0, 128, 256);
    const cols = ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae', '#ff80ab', '#ffab40', '#b388ff'];
    for (let r = 0; r < 6; r++) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(6, 16 + r * 37, 116, 2); for (let c = 0; c < 6; c++) { g.fillStyle = cols[(r * 3 + c) % cols.length]; g.fillRect(10 + c * 18, 22 + r * 37, 12, 24); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(12 + c * 18, 24 + r * 37, 3, 18); } }
  }) });
  // 售货机侧贴
  M.vendSide = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, map: canvas(64, 128, (g) => { g.fillStyle = '#c8202a'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#ffffff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('冰', 32, 54); g.fillText('饮', 32, 96); }) });
  // 井盖
  M.manhole = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.6, map: canvas(128, 128, (g) => {
    g.fillStyle = '#3b3e42'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#23262a'; g.lineWidth = 5;
    for (let r = 12; r < 64; r += 12) { g.beginPath(); g.arc(64, 64, r, 0, 6.3); g.stroke(); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.beginPath(); g.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke(); }
  }) });
  M.trashBody = std(0x2c6e49, { rough: 0.7, metal: 0.2, tex: 'flake' });
  M.mailBody = std(0x1c4f8f, { rough: 0.45, metal: 0.3, tex: 'flake' });
  M.phoneRed = std(0xc2231c, { rough: 0.4, metal: 0.25, tex: 'flake' });
  M.bikeFrame = std(0x2b8fbf, { rough: 0.35, metal: 0.55, tex: 'flake' });
  M.bikeFrame2 = std(0xd23b2f, { rough: 0.35, metal: 0.55, tex: 'flake' });
  M.signalOff = std(0x1a1d20, { rough: 0.5 });
  M.signalR = std(0x330808, { emissive: 0xff2a1a, ei: 0.05 });
  M.signalY = std(0x332a08, { emissive: 0xffc21a, ei: 0.05 });
  M.signalG = std(0x083318, { emissive: 0x2aff66, ei: 0.05 });
  M.flower = [std(0xff5d8f, { rough: 0.7 }), std(0xffd23f, { rough: 0.7 }), std(0xffffff, { rough: 0.7 }), std(0xb388ff, { rough: 0.7 })];
  return M;
}

/* ───────────────────────── 几何体缓存 ───────────────────────── */
const _geo = new Map();
const dc = (id, w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

export class CityLife {
  constructor(scene, map, physics, player, hud, sfx, effects) {
    this.scene = scene; this.map = map; this.physics = physics; this.player = player; this.hud = hud; this.sfx = sfx; this.effects = effects;
    this.M = buildMats();
    this.props = [];            // 所有物件 { type, g, x, z, yaw, r }
    this.inter = [];            // 可交互物件
    this.near = null;
    this._grid = new Map();
    this._rand = lcg(20261230);
    this._tmp = new THREE.Vector3();
    this.stats = {};
    this._buildWater();
    this._placeAll();
    this._outdoorFlags = [];
  }

  /* ═════════════════════ 小工具 ═════════════════════ */
  _mesh(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  _cy(g, r0, r1, h, mat, x = 0, y = 0, z = 0, seg = 14, rx = 0, ry = 0, rz = 0) { return this._mesh(g, new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z, rx, ry, rz); }
  _bx(g, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this._mesh(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); }
  _sp(g, r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) { return this._mesh(g, new THREE.SphereGeometry(r, ws, hs), mat, x, y, z, 0, 0, 0, sx, sy, sz); }
  _tor(g, R, r, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 18) { return this._mesh(g, new THREE.TorusGeometry(R, r, 8, seg), mat, x, y, z, rx, ry, rz); }
  _occ(x, z, rad) {
    const k = Math.floor(x / 8) + ',' + Math.floor(z / 8);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = this._grid.get((Math.floor(x / 8) + dx) + ',' + (Math.floor(z / 8) + dz));
      if (arr) for (const p of arr) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (rad + p.r) ** 2) return true;
    }
    return false;
  }
  _buildColGrid() {
    // 把「挡人」的碰撞盒（y 0.15~2.2 之间）按 8m 网格建索引；超大盒（地面/平台）单列，用顶面高度判断是否挡路
    this._cg = new Map(); this._bigCols = [];
    const cols = this.map.colliders || [];
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.maxY < 0.25 || b.minY > 2.2) continue;
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      if (w > 28 || d > 28) { this._bigCols.push(b); continue; }
      const x0 = Math.floor(b.minX / 8), x1 = Math.floor(b.maxX / 8), z0 = Math.floor(b.minZ / 8), z1 = Math.floor(b.maxZ / 8);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = gx + ',' + gz; if (!this._cg.has(k)) this._cg.set(k, []); this._cg.get(k).push(b);
      }
    }
  }
  _blocked(x, z, margin) {
    if (!this._cg) this._buildColGrid();
    if (this.map.inUgHole && this.map.inUgHole(x, z, (margin || 0) + 0.4)) return true;   // v4.47：地铁/地下街入口楼梯井内不摆任何街道物件
    const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    const test = (b) => b.maxY >= 0.35 && b.minY <= 1.2 && x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = this._cg.get((gx + dx) + ',' + (gz + dz));
      if (arr) for (let i = 0; i < arr.length; i++) if (test(arr[i])) return true;
    }
    for (let i = 0; i < this._bigCols.length; i++) { const b = this._bigCols[i]; if (b.maxY >= 0.35 && b.maxY <= 1.6 && test(b)) return true; }
    return false;
  }
  _add(type, g, x, z, yaw, r = 0.9, inter = null) {
    g.position.set(x, 0.02, z); g.rotation.y = yaw; this.scene.add(g);
    const p = { type, g, x, z, yaw, r, inter };
    this.props.push(p);
    const k = Math.floor(x / 8) + ',' + Math.floor(z / 8);
    if (!this._grid.has(k)) this._grid.set(k, []); this._grid.get(k).push(p);
    this.stats[type] = (this.stats[type] || 0) + 1;
    if (inter) { inter.p = p; this.inter.push(inter); }
    return p;
  }
  _colBox(x, z, hw, hd, h, yaw, mat = 'metal') {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd;
    this.map.addBox(x - ex, 0, z - ez, x + ex, h, z + ez, mat);
  }

  /* ═════════════════════ 水粒子系统（Points + 自定义着色器） ═════════════════════ */
  _buildWater() {
    const N = 520;
    this.wN = N;
    this.wPos = new Float32Array(N * 3);
    this.wVel = new Float32Array(N * 3);
    this.wLife = new Float32Array(N);
    this.wMax = new Float32Array(N);
    this.wA = new Float32Array(N);
    this.wS = new Float32Array(N);
    this.wKind = new Uint8Array(N);   // 0 dead, 1 hydrant, 2 sprinkler, 3 splash/mist
    this.wGrav = new Float32Array(N);
    for (let i = 0; i < N; i++) { this.wPos[i * 3 + 1] = -999; this.wA[i] = 0; this.wS[i] = 1; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.wPos, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.wA, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.wS, 1));
    const tex = dc('w', 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(215,240,255,0.85)'); gr.addColorStop(1, 'rgba(160,220,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aAlpha; attribute float aSize; varying float vA; void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * (420.0 / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(t.rgb * vec3(0.86,0.96,1.0), t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
    });
    this.wPoints = new THREE.Points(geo, mat);
    this.wPoints.frustumCulled = false; this.wPoints.renderOrder = 5;
    this.scene.add(this.wPoints);
    this._wIdx = 0;
    // 水洼池
    this.puddles = [];
    const pGeo = new THREE.CircleGeometry(1, 26);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: 0x3b86a6, roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.visible = false; m.renderOrder = 1; this.scene.add(m); this.puddles.push({ m, r: 0, target: 0, x: 0, z: 0, owner: null });
    }
    this._pIdx = 0;
  }
  _emit(x, y, z, vx, vy, vz, life, size, grav = 9.8) {
    const i = this._wIdx; this._wIdx = (this._wIdx + 1) % this.wN;
    this.wPos[i * 3] = x; this.wPos[i * 3 + 1] = y; this.wPos[i * 3 + 2] = z;
    this.wVel[i * 3] = vx; this.wVel[i * 3 + 1] = vy; this.wVel[i * 3 + 2] = vz;
    this.wLife[i] = life; this.wMax[i] = life; this.wA[i] = 0.95; this.wS[i] = size; this.wKind[i] = 1; this.wGrav[i] = grav;
  }
  _puddleFor(owner, x, z, r) {
    let pd = this.puddles.find(p => p.owner === owner);
    if (!pd) { pd = this.puddles.find(p => !p.owner) || (() => { const q = this.puddles[this._pIdx]; this._pIdx = (this._pIdx + 1) % this.puddles.length; return q; })(); pd.owner = owner; pd.x = x; pd.z = z; pd.r = 0; pd.target = 0; pd.m.position.set(x, 0.03, z); pd.m.visible = true; }
    pd.target = r; return pd;
  }
  _dropPuddle(owner) { const pd = this.puddles.find(p => p.owner === owner); if (pd) { pd.target = 0; pd.owner = null; } }

  /* ═════════════════════ 模型库 ═════════════════════ */
  mkHydrant() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.19, 0.21, 0.05, M.iron, 0, 0.025, 0, 16);                 // 底座法兰
    this._cy(g, 0.115, 0.125, 0.08, M.hydrantRed, 0, 0.09, 0, 16);          // 下阀体
    this._cy(g, 0.125, 0.125, 0.03, M.iron, 0, 0.145, 0, 16);               // 下法兰
    this._cy(g, 0.098, 0.105, 0.36, M.hydrantRed, 0, 0.34, 0, 16);          // 主筒
    this._tor(g, 0.100, 0.012, M.iron, 0, 0.52, 0, Math.PI / 2, 0, 0, 16);  // 上法兰
    this._cy(g, 0.108, 0.108, 0.035, M.iron, 0, 0.535, 0, 16);
    this._sp(g, 0.102, M.hydrantRed, 0, 0.565, 0, 1, 0.62, 1, 16, 10);      // 圆顶
    this._cy(g, 0.036, 0.042, 0.07, M.hydrantCap, 0, 0.635, 0, 10);          // 顶部阀杆座
    const nut = new THREE.Group(); nut.position.set(0, 0.69, 0); g.add(nut);
    const pent = new THREE.CylinderGeometry(0.046, 0.046, 0.05, 5); this._mesh(nut, pent, M.hydrantCap, 0, 0, 0);
    this._cy(nut, 0.012, 0.012, 0.09, M.iron, 0, 0.05, 0, 6);                 // 手轮杆
    this._tor(nut, 0.085, 0.014, M.hydrantRed, 0, 0.095, 0, Math.PI / 2, 0, 0, 18); // 顶部手轮
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; this._cy(nut, 0.010, 0.010, 0.17, M.iron, Math.cos(a) * 0.042, 0.095, Math.sin(a) * 0.042, 6); }
    // 两侧大口（朝 ±X）
    for (const sx of [-1, 1]) {
      this._cy(g, 0.058, 0.064, 0.12, M.hydrantRed, sx * 0.13, 0.39, 0, 14, 0, 0, Math.PI / 2);
      this._cy(g, 0.068, 0.068, 0.03, M.hydrantCap, sx * 0.185, 0.39, 0, 14, 0, 0, Math.PI / 2);
      this._cy(g, 0.016, 0.016, 0.03, M.iron, sx * 0.175, 0.44, 0, 6);
      this._tor(g, 0.03, 0.006, M.iron, sx * 0.10, 0.23, 0.02, 0, 0.4, 0, 10);  // 链条
    }
    // 朝前（-Z）小口
    this._cy(g, 0.046, 0.05, 0.10, M.hydrantRed, 0, 0.27, -0.12, 12, Math.PI / 2, 0, 0);
    this._cy(g, 0.054, 0.054, 0.028, M.hydrantCap, 0, 0.27, -0.175, 12, Math.PI / 2, 0, 0);
    g.userData.nut = nut;
    return g;
  }
  mkBench() {
    const g = new THREE.Group(), M = this.M;
    for (const sx of [-0.75, 0.75]) {
      this._bx(g, 0.07, 0.44, 0.07, M.darkSteel, sx, 0.22, -0.18);
      this._bx(g, 0.07, 0.44, 0.07, M.darkSteel, sx, 0.22, 0.18);
      this._bx(g, 0.07, 0.06, 0.52, M.darkSteel, sx, 0.46, 0);                 // 座框
      this._bx(g, 0.07, 0.52, 0.06, M.darkSteel, sx, 0.72, 0.225, -0.15, 0, 0); // 靠背框
      this._bx(g, 0.07, 0.05, 0.42, M.darkSteel, sx, 0.60, -0.03);            // 扶手
      this._bx(g, 0.07, 0.20, 0.05, M.darkSteel, sx, 0.52, -0.20);
    }
    for (let i = 0; i < 4; i++) this._bx(g, 1.7, 0.035, 0.095, M.wood, 0, 0.50, -0.165 + i * 0.11);
    for (let i = 0; i < 3; i++) this._bx(g, 1.7, 0.10, 0.035, M.wood, 0, 0.66 + i * 0.125, 0.255 - i * 0.018, -0.15, 0, 0);
    // 座板下横撑
    this._bx(g, 1.45, 0.035, 0.035, M.darkSteel, 0, 0.32, 0);
    return g;
  }
  mkLounge() {
    const g = new THREE.Group(), M = this.M;
    // 躺椅：前端平躺（靠腿）0.30 高 → 中段 → 后段靠背抬起 40°
    this._bx(g, 0.62, 0.045, 1.30, M.white, 0, 0.30, -0.15, 0.02, 0, 0);        // 躺面底板（朝 -Z 为脚）
    for (let i = 0; i < 8; i++) this._bx(g, 0.60, 0.045, 0.15, i % 2 ? M.cushion : M.cushion2, 0, 0.345, -0.72 + i * 0.155, 0.02, 0, 0); // 条纹软垫
    // 靠背（铰接在 z=+0.42 处，向后倾斜）
    const back = new THREE.Group(); back.position.set(0, 0.33, 0.42); back.rotation.x = 0.72; g.add(back);
    this._bx(back, 0.62, 0.04, 0.72, M.white, 0, 0, 0.36);
    for (let i = 0; i < 4; i++) this._bx(back, 0.60, 0.04, 0.16, i % 2 ? M.cushion : M.cushion2, 0, 0.035, 0.09 + i * 0.165);
    this._bx(back, 0.56, 0.05, 0.20, M.white, 0, 0.075, 0.62, 0.25, 0, 0);     // 枕头
    // 支架腿（铝管）
    for (const sx of [-0.28, 0.28]) {
      this._cy(g, 0.022, 0.022, 0.30, M.steel, sx, 0.15, -0.62, 8);
      this._cy(g, 0.022, 0.022, 0.30, M.steel, sx, 0.15, 0.05, 8);
      this._cy(g, 0.022, 0.022, 0.30, M.steel, sx, 0.15, 0.36, 8);
      this._bx(g, 0.04, 0.04, 1.05, M.steel, sx, 0.27, -0.15);
    }
    // 扶手
    for (const sx of [-0.33, 0.33]) { this._bx(g, 0.05, 0.035, 0.52, M.wood, sx, 0.52, -0.02); this._cy(g, 0.018, 0.018, 0.22, M.steel, sx, 0.41, -0.26, 6); this._cy(g, 0.018, 0.018, 0.22, M.steel, sx, 0.41, 0.20, 6); }
    return g;
  }
  mkVending() {
    const g = new THREE.Group(), M = this.M;
    this._bx(g, 1.10, 1.95, 0.78, M.red, 0, 0.975, 0);                          // 柜体
    this._bx(g, 1.16, 0.10, 0.84, M.darkSteel, 0, 0.05, 0);                     // 底座
    this._bx(g, 0.86, 1.05, 0.03, M.vendFront, -0.06, 1.32, -0.395);            // 玻璃展示面（发光贴图）
    this._bx(g, 0.90, 1.10, 0.02, M.glass, -0.06, 1.32, -0.415);
    this._bx(g, 1.10, 0.34, 0.03, new THREE.MeshStandardMaterial({ map: M.vendSide.map, roughness: 0.5 }), 0, 1.78, -0.40); // 顶部灯箱
    this._bx(g, 0.30, 0.16, 0.04, M.black, -0.30, 0.66, -0.40);                // 取物口
    this._bx(g, 0.30, 0.02, 0.06, M.darkSteel, -0.30, 0.75, -0.42);
    this._bx(g, 0.16, 0.26, 0.03, M.iron, 0.38, 1.05, -0.40);                  // 投币键盘区
    this._bx(g, 0.05, 0.02, 0.02, M.emitWhite, 0.38, 1.14, -0.42);
    for (let i = 0; i < 3; i++) this._bx(g, 0.05, 0.035, 0.02, M.steel, 0.33 + (i % 2) * 0.07, 1.06 - Math.floor(i / 2) * 0.055, -0.42);
    this._bx(g, 0.02, 1.90, 0.78, M.vendSide, -0.56, 0.975, 0);                // 侧贴
    this._bx(g, 0.02, 1.90, 0.78, M.vendSide, 0.56, 0.975, 0);
    g.userData.slot = new THREE.Vector3(-0.30, 0.62, -0.46);
    return g;
  }
  mkMailbox() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.11, 0.14, 0.05, M.iron, 0, 0.025, 0, 12);
    this._cy(g, 0.055, 0.065, 0.78, M.mailBody, 0, 0.43, 0, 12);
    this._bx(g, 0.50, 0.42, 0.44, M.mailBody, 0, 1.02, 0);
    this._cy(g, 0.25, 0.25, 0.44, M.mailBody, 0, 1.23, 0, 16, Math.PI / 2, 0, 0).scale.set(0.9, 1, 0.86);
    this._bx(g, 0.34, 0.035, 0.03, M.black, 0, 1.10, -0.222);                  // 投递口
    const flap = new THREE.Group(); flap.position.set(0, 1.12, -0.235); g.add(flap);
    this._bx(flap, 0.34, 0.10, 0.02, M.yellow, 0, -0.05, 0);
    this._bx(g, 0.22, 0.12, 0.01, M.white, 0, 0.94, -0.223);                   // 铭牌
    this._bx(g, 0.02, 0.05, 0.02, M.steel, 0.14, 0.90, -0.23);
    g.userData.flap = flap;
    return g;
  }
  mkTrash() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.27, 0.24, 0.82, M.trashBody, 0, 0.41, 0, 16);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; this._bx(g, 0.035, 0.78, 0.02, M.darkSteel, Math.cos(a) * 0.26, 0.41, Math.sin(a) * 0.26, 0, -a, 0); }
    this._tor(g, 0.27, 0.035, M.darkSteel, 0, 0.83, 0, Math.PI / 2, 0, 0, 18);
    this._cy(g, 0.23, 0.23, 0.04, M.black, 0, 0.78, 0, 16);
    this._cy(g, 0.28, 0.30, 0.05, M.iron, 0, 0.02, 0, 16);
    return g;
  }
  // v4.20：可踢翻的「回收垃圾桶」（圆桶 + 翻盖 + 分类标识 + 隐藏垃圾）
  mkTrashcan() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.31, 0.27, 0.86, M.trashBody, 0, 0.43, 0, 20);                 // 桶身（下窄上宽）
    this._cy(g, 0.33, 0.33, 0.035, M.darkSteel, 0, 0.86, 0, 20);                // 桶口加厚圈
    this._cy(g, 0.29, 0.29, 0.04, M.black, 0, 0.02, 0, 20);                     // 底座
    this._tor(g, 0.30, 0.022, M.darkSteel, 0, 0.30, 0, Math.PI / 2, 0, 0, 20);  // 中部箍
    this._tor(g, 0.295, 0.022, M.darkSteel, 0, 0.62, 0, Math.PI / 2, 0, 0, 20);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; this._bx(g, 0.028, 0.8, 0.03, M.darkSteel, Math.cos(a) * 0.30, 0.43, Math.sin(a) * 0.30, 0, -a + Math.PI / 2, 0); }
    // 正面分类标识（黄牌 + 可回收三角标）
    this._bx(g, 0.30, 0.20, 0.02, M.yellow, 0, 0.56, -0.305);
    this._bx(g, 0.16, 0.12, 0.012, M.black, 0, 0.56, -0.318);
    this._bx(g, 0.10, 0.05, 0.012, M.yellow, 0, 0.56, -0.326);
    this._bx(g, 0.22, 0.07, 0.012, M.white, 0, 0.34, -0.30);
    // 翻盖（单独子节点，踢翻时飞出）
    const lid = new THREE.Group(); lid.position.set(0, 0.92, 0); g.add(lid);
    this._cy(lid, 0.34, 0.33, 0.07, M.trashBody, 0, 0.02, 0, 20);
    this._tor(lid, 0.335, 0.025, M.darkSteel, 0, -0.01, 0, Math.PI / 2, 0, 0, 20);
    this._bx(lid, 0.26, 0.035, 0.05, M.steel, 0, 0.085, 0);                     // 提手
    for (const sx of [-1, 1]) this._bx(lid, 0.05, 0.06, 0.07, M.darkSteel, sx * 0.30, -0.02, 0);
    g.userData.lid = lid;
    // 隐藏垃圾（易拉罐 / 纸团 / 塑料袋 / 瓶子）
    const lit = [];
    const can = new THREE.Group(); this._cy(can, 0.033, 0.033, 0.12, M.steel, 0, 0, 0, 10, Math.PI / 2, 0, 0); lit.push(can);
    const can2 = new THREE.Group(); this._cy(can2, 0.033, 0.033, 0.12, M.trashBody, 0, 0, 0, 10, Math.PI / 2, 0, 0); lit.push(can2);
    const paper = new THREE.Group(); const pm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), M.white); paper.add(pm); lit.push(paper);
    const paper2 = new THREE.Group(); paper2.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), M.yellow)); lit.push(paper2);
    const bag = new THREE.Group(); bag.add(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.16), M.black)); lit.push(bag);
    const offs = [[-0.28, 0.03, 0.52], [0.24, 0.03, 0.68], [-0.05, 0.06, 0.78], [0.36, 0.05, 0.42], [-0.42, 0.07, 0.30]];
    for (let i = 0; i < lit.length; i++) { const l = lit[i]; l.position.set(offs[i][0], 0.06, offs[i][2]); l.visible = false; g.add(l); }
    g.userData.litter = lit;
    return g;
  }
  mkBikes() {
    const g = new THREE.Group(), M = this.M, r = this._rand;
    // 倒 U 形停放架 ×2
    for (const sx of [-0.75, 0.75]) {
      this._cy(g, 0.028, 0.028, 0.85, M.steel, sx, 0.425, -0.15, 8);
      this._cy(g, 0.028, 0.028, 0.85, M.steel, sx, 0.425, 0.15, 8);
      this._cy(g, 0.028, 0.028, 0.34, M.steel, sx, 0.85, 0, 8, Math.PI / 2, 0, 0);
    }
    // 两辆自行车（斜靠）
    for (const [bx, col, tilt] of [[-0.65, M.bikeFrame, 0.14], [0.72, M.bikeFrame2, -0.12]]) {
      const b = new THREE.Group(); b.position.set(bx, 0, 0.02); b.rotation.set(tilt, 0.22, 0.10); g.add(b);
      for (const wz of [-0.52, 0.52]) {
        this._tor(b, 0.33, 0.030, M.rubber, 0, 0.36, wz, 0, Math.PI / 2, 0, 22);
        this._tor(b, 0.30, 0.012, M.steel, 0, 0.36, wz, 0, Math.PI / 2, 0, 22);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; this._cy(b, 0.004, 0.004, 0.58, M.steel, 0, 0.36, wz, 4, a, 0, 0); }
        this._cy(b, 0.03, 0.03, 0.09, M.steel, 0, 0.36, wz, 8, 0, 0, Math.PI / 2);
      }
      const tube = (x, y, z, len, rx, rz) => this._cy(b, 0.016, 0.016, len, col, x, y, z, 8, rx, 0, rz);
      tube(0, 0.60, 0.20, 0.55, 1.05, 0);        // 立管
      tube(0, 0.62, -0.08, 0.62, 1.25, 0);       // 上管
      tube(0, 0.52, 0.34, 0.52, 1.75, 0);        // 下管
      tube(0, 0.55, -0.28, 0.55, 1.30, 0);       // 后叉
      tube(0, 0.72, -0.46, 0.62, 0.30, 0);       // 前叉
      this._cy(b, 0.012, 0.012, 0.46, M.steel, 0, 0.99, -0.52, 6, 0, 0, Math.PI / 2 - 0.15);  // 把立
      this._bx(b, 0.10, 0.04, 0.24, M.black, 0, 0.86, 0.30);   // 车座
      this._cy(b, 0.012, 0.012, 0.14, M.steel, 0, 0.86, 0.32, 6);
      this._cy(b, 0.045, 0.045, 0.03, M.steel, 0.02, 0.36, 0.12, 10, 0, 0, Math.PI / 2);       // 链轮
      this._bx(b, 0.22, 0.16, 0.02, M.steel, 0.10, 0.36, 0.12); // 曲柄/踏板位置
      if (r() > 0.4) this._bx(b, 0.26, 0.18, 0.20, M.woodDark, 0, 0.72, -0.42);  // 车篮
    }
    return g;
  }
  mkPlanter() {
    const g = new THREE.Group(), M = this.M, r = this._rand;
    this._bx(g, 1.35, 0.56, 0.62, M.concrete, 0, 0.28, 0);
    this._bx(g, 1.43, 0.07, 0.70, M.concrete, 0, 0.58, 0);
    this._bx(g, 1.20, 0.06, 0.48, M.soil, 0, 0.60, 0);
    for (let i = 0; i < 4; i++) {
      const x = -0.45 + i * 0.30;
      this._sp(g, 0.20 + r() * 0.05, i % 2 ? M.leaf : M.leaf2, x, 0.78, (r() - 0.5) * 0.14, 1, 0.85, 1, 9, 7);
      for (let k = 0; k < 3; k++) this._sp(g, 0.042, M.flower[(i + k) % 4], x + (r() - 0.5) * 0.26, 0.88 + r() * 0.10, (r() - 0.5) * 0.30, 1, 1, 1, 7, 5);
    }
    return g;
  }
  mkCafeSet() {
    const g = new THREE.Group(), M = this.M;
    // 圆桌
    this._cy(g, 0.06, 0.22, 0.04, M.iron, 0, 0.02, 0, 14);
    this._cy(g, 0.035, 0.035, 0.70, M.darkSteel, 0, 0.37, 0, 10);
    this._cy(g, 0.42, 0.42, 0.035, M.wood, 0, 0.73, 0, 22);
    this._cy(g, 0.43, 0.43, 0.02, M.iron, 0, 0.71, 0, 22);
    // 两把椅子（对坐）
    for (const sz of [-1, 1]) {
      const c = new THREE.Group(); c.position.set(0, 0, sz * 0.72); c.rotation.y = sz > 0 ? Math.PI : 0; g.add(c);
      this._bx(c, 0.40, 0.04, 0.40, M.wood, 0, 0.45, 0);
      this._bx(c, 0.40, 0.36, 0.035, M.wood, 0, 0.66, 0.19, -0.1, 0, 0);
      for (const [sx, zz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) this._cy(c, 0.018, 0.018, 0.45, M.iron, sx, 0.225, zz, 6);
      for (const sx of [-0.19, 0.19]) this._cy(c, 0.016, 0.016, 0.42, M.iron, sx, 0.66, 0.0, 6);
    }
    // 遮阳伞
    this._cy(g, 0.03, 0.035, 2.35, M.darkSteel, 0, 1.18, 0, 10);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.42, 14, 1, true), M.parasol); cone.position.set(0, 2.28, 0); cone.material.side = THREE.DoubleSide; cone.castShadow = true; g.add(cone);
    this._tor(g, 0.12, 0.025, M.darkSteel, 0, 2.48, 0, Math.PI / 2, 0, 0, 12);
    return g;
  }
  mkBusStop() {
    const g = new THREE.Group(), M = this.M;
    for (const sx of [-1.9, 1.9]) { this._cy(g, 0.05, 0.06, 2.55, M.darkSteel, sx, 1.275, 0.55, 10); this._cy(g, 0.05, 0.06, 2.55, M.darkSteel, sx, 1.275, -0.55, 10); }
    this._bx(g, 4.3, 0.08, 1.45, M.darkSteel, 0, 2.56, 0);
    this._bx(g, 4.0, 0.04, 1.2, new THREE.MeshStandardMaterial({ color: 0x88c4d8, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 }), 0, 2.51, 0);
    this._bx(g, 3.8, 1.45, 0.03, M.glass, 0, 1.55, 0.57);                      // 背玻璃
    this._bx(g, 0.04, 1.45, 1.0, M.glass, -1.9, 1.55, 0.0);                    // 侧玻璃
    // 长凳
    for (let i = 0; i < 3; i++) this._bx(g, 2.6, 0.04, 0.12, M.wood, 0, 0.47, 0.36 + i * 0.001 + i * 0);
    this._bx(g, 2.6, 0.05, 0.36, M.wood, 0, 0.46, 0.36);
    for (const sx of [-1.1, 1.1]) this._bx(g, 0.06, 0.44, 0.30, M.darkSteel, sx, 0.22, 0.36);
    // 灯箱路线牌
    this._bx(g, 0.62, 1.55, 0.12, M.darkSteel, 2.25, 1.3, -0.35);
    this._bx(g, 0.52, 1.30, 0.02, M.emitWhite, 2.25, 1.32, -0.42);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.26), new THREE.MeshStandardMaterial({ map: dc('bus', 128, 320, (g2) => { g2.fillStyle = '#f4f1e6'; g2.fillRect(0, 0, 128, 320); g2.fillStyle = '#1f5fa8'; g2.fillRect(0, 0, 128, 46); g2.fillStyle = '#fff'; g2.font = 'bold 26px sans-serif'; g2.textAlign = 'center'; g2.fillText('公交', 64, 33); g2.fillStyle = '#222'; g2.font = 'bold 18px sans-serif'; for (let i = 0; i < 7; i++) { g2.fillText((i + 1) + ' 路', 40, 82 + i * 32); g2.fillText('2' + i + '分', 94, 82 + i * 32); } }), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.25 }), 2.25, 1.32, -0.435, 0, Math.PI, 0);
    g.add(sign);
    // v4.12：背玻璃内侧的 LED 广告灯箱（发光海报 + 金属边框 + 底部灯条），夜间也清晰可见
    const adTex = dc('busad', 192, 288, (g2) => {
      const bg = g2.createLinearGradient(0, 0, 0, 288); bg.addColorStop(0, '#0b1330'); bg.addColorStop(0.55, '#3a1260'); bg.addColorStop(1, '#c22a6a');
      g2.fillStyle = bg; g2.fillRect(0, 0, 192, 288);
      g2.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 9; i++) g2.fillRect(0, 150 + i * 14, 192, 2);
      g2.fillStyle = '#7fe8ff'; g2.beginPath(); g2.arc(138, 84, 34, 0, 6.3); g2.fill();
      g2.fillStyle = '#0b1330'; g2.beginPath(); g2.arc(150, 74, 30, 0, 6.3); g2.fill();
      g2.fillStyle = '#ffffff'; g2.font = 'bold 34px "Microsoft YaHei", sans-serif'; g2.textAlign = 'center'; g2.fillText('夜航', 96, 232);
      g2.fillStyle = '#ffd76a'; g2.font = 'bold 17px "Microsoft YaHei", sans-serif'; g2.fillText('CYBER NIGHT · 12路直达', 96, 262);
    });
    this._bx(g, 0.94, 1.34, 0.06, M.darkSteel, -1.18, 1.42, 0.602);          // 灯箱外框（贴装于背玻璃外侧）
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.24), new THREE.MeshStandardMaterial({ map: adTex, roughness: 0.3, metalness: 0.1, emissive: 0xffffff, emissiveMap: adTex, emissiveIntensity: 0.42, side: THREE.DoubleSide }));
    ad.position.set(-1.18, 1.42, 0.635); g.add(ad);
    this._bx(g, 0.86, 0.03, 0.02, M.emitWhite, -1.18, 0.77, 0.64);
    return g;
  }
  mkTrafficLight() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.07, 0.10, 0.08, M.iron, 0, 0.04, 0, 12);
    this._cy(g, 0.055, 0.07, 4.6, M.darkSteel, 0, 2.34, 0, 10);
    this._cy(g, 0.045, 0.045, 2.2, M.darkSteel, 0.95, 4.55, 0, 8, 0, 0, Math.PI / 2);
    this._bx(g, 0.42, 1.25, 0.34, M.black, 1.95, 4.55, 0);
    const lamps = [];
    const cols = [0xff2a1a, 0xffc21a, 0x2aff66];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: cols[i], emissiveIntensity: 0.05, roughness: 0.4 });
      const m = this._mesh(g, new THREE.CircleGeometry(0.13, 16), mat, 1.95, 4.95 - i * 0.38, -0.176, 0, Math.PI, 0);
      this._cy(g, 0.145, 0.145, 0.10, M.black, 1.95, 4.98 - i * 0.38, -0.20, 14, Math.PI / 2, 0, 0);
      lamps.push(mat);
    }
    this._bx(g, 0.40, 0.05, 0.22, M.black, 1.95, 5.20, -0.14);
    g.userData.lamps = lamps; g.userData.phase = this._rand(); g.userData.isTL = true;
    return g;
  }
  mkMeter() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.05, 0.06, 0.07, M.iron, 0, 0.035, 0, 10);
    this._cy(g, 0.032, 0.032, 1.12, M.darkSteel, 0, 0.60, 0, 8);
    this._bx(g, 0.24, 0.32, 0.20, M.steel, 0, 1.30, 0);
    this._bx(g, 0.17, 0.10, 0.02, M.black, 0, 1.36, -0.105);
    this._bx(g, 0.12, 0.03, 0.02, std0(0x7dffb0), 0, 1.355, -0.11);
    this._cy(g, 0.035, 0.035, 0.04, M.hydrantCap, 0, 1.22, -0.11, 8, Math.PI / 2, 0, 0);
    return g;
  }
  mkCone() {
    const g = new THREE.Group(), M = this.M;
    this._bx(g, 0.36, 0.04, 0.36, M.rubber, 0, 0.02, 0);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.16, 0.62, 14), M.orange); c.position.y = 0.36; c.castShadow = true; g.add(c);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.11, 14, 1, true), M.white); b1.position.y = 0.42; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.08, 14, 1, true), M.white); b2.position.y = 0.54; g.add(b2);
    return g;
  }
  mkPhoneBooth() {
    const g = new THREE.Group(), M = this.M;
    this._bx(g, 0.95, 0.08, 0.95, M.iron, 0, 0.04, 0);
    this._bx(g, 0.90, 2.30, 0.06, M.phoneRed, 0, 1.23, 0.44);                 // 背板
    for (const sx of [-0.44, 0.44]) for (const sz of [-0.44, 0.44]) this._bx(g, 0.07, 2.30, 0.07, M.phoneRed, sx, 1.23, sz);
    this._bx(g, 0.95, 0.22, 0.95, M.phoneRed, 0, 2.47, 0);
    this._bx(g, 0.80, 0.16, 0.04, M.emitWhite, 0, 2.47, -0.46);               // 顶部灯箱
    this._bx(g, 0.72, 1.95, 0.02, M.glass, 0, 1.18, -0.45);
    this._bx(g, 0.02, 1.95, 0.72, M.glass, 0.45, 1.18, 0);
    this._bx(g, 0.02, 1.95, 0.72, M.glass, -0.45, 1.18, 0);
    // 电话机
    this._bx(g, 0.34, 0.44, 0.14, M.steel, 0, 1.35, 0.32);
    this._bx(g, 0.26, 0.10, 0.04, M.black, 0, 1.44, 0.24);
    const hand = new THREE.Group(); hand.position.set(-0.24, 1.36, 0.26); g.add(hand);
    this._bx(hand, 0.06, 0.24, 0.06, M.black, 0, 0, 0);
    this._bx(hand, 0.10, 0.08, 0.10, M.black, 0, 0.10, 0); this._bx(hand, 0.10, 0.08, 0.10, M.black, 0, -0.10, 0);
    g.userData.hand = hand;
    return g;
  }
  mkManhole() {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.40, 24), this.M.manhole); m.rotation.x = -Math.PI / 2; m.position.y = 0.01; m.receiveShadow = true; g.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.40, 0.46, 24), this.M.iron); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.011; g.add(ring);
    return g;
  }
  mkSprinkler() {
    const g = new THREE.Group(), M = this.M;
    this._cy(g, 0.10, 0.12, 0.04, M.iron, 0, 0.02, 0, 12);
    this._cy(g, 0.035, 0.045, 0.20, M.darkSteel, 0, 0.12, 0, 10);
    const head = new THREE.Group(); head.position.y = 0.24; g.add(head);
    this._cy(head, 0.03, 0.03, 0.07, M.steel, 0, 0, 0, 8);
    this._bx(head, 0.16, 0.025, 0.03, M.yellow, 0.06, 0.02, 0, 0, 0, 0.2);   // 摇臂
    this._mesh(head, new THREE.ConeGeometry(0.035, 0.09, 10), M.steel, 0, 0.03, 0.0);
    g.userData.head = head;
    return g;
  }

  /* ═════════════════════ 摆放 ═════════════════════ */
  _candidates() {
    const out = [];
    const roads = (this.map.radarRects || []).filter(r => r.type === 'road');
    for (const r of roads) {
      const w = r.x1 - r.x0, d = r.z1 - r.z0, horiz = w >= d;
      const len = horiz ? w : d, wid = horiz ? d : w;
      if (len < 10) continue;
      const step = 9.5;
      for (let s = 5; s < len - 4; s += step) {
        for (const side of [-1, 1]) {
          const off = wid / 2 + 1.7;
          const x = horiz ? r.x0 + s : (side < 0 ? r.x0 - off : r.x1 + off);
          const z = horiz ? (side < 0 ? r.z0 - off : r.z1 + off) : r.z0 + s;
          const yaw = horiz ? (side < 0 ? Math.PI / 2 : -Math.PI / 2) : (side < 0 ? 0 : Math.PI);   // 正面(局部 -Z)朝道路
          out.push({ x, z, yaw, tag: horiz ? 'h' + Math.round(r.z0) : 'v' + Math.round(r.x0) });
        }
      }
    }
    return out;
  }
  _placeAll() {
    const rnd = this._rand;
    const cand = this._candidates();
    // 打乱候选，让各类型沿全城分布
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    const alive = cand.filter(c => Math.abs(c.x) < 300 && Math.abs(c.z) < 300 && this.map.islandSDF(c.x, c.z) < -14 && !this._blocked(c.x, c.z, 0.9));
    // 按优先级分配类型
    const plan = [   // v4.32：城市物品扩容 —— 各类街道设施数量整体上调（+30%~+60%）
      ['hydrant', 56, 1.0], ['bench', 54, 1.7], ['trash', 50, 0.7], ['planter', 48, 1.4], ['lounge', 32, 1.4],
      ['vending', 30, 1.1], ['mailbox', 24, 0.7], ['bikes', 30, 1.2], ['cafe', 28, 2.2], ['busstop', 12, 2.6],
      ['trashcan', 26, 0.9],   // v4.20：可踢翻的回收垃圾桶
      ['traffic', 20, 0.6], ['meter', 28, 0.6], ['cone', 44, 0.6], ['phone', 8, 1.0], ['manhole', 32, 0.5], ['sprinkler', 20, 0.6],
    ];
    const need = {}; for (const [t, n] of plan) need[t] = n;
    const queue = [];
    for (const [t, n, r] of plan) for (let i = 0; i < n; i++) queue.push([t, r]);
    // 交错排列（按类型轮转）
    const order = []; const ptr = {}; for (const [t] of plan) ptr[t] = 0;
    let left = queue.length;
    while (left > 0) for (const [t, , rr] of plan) { if (ptr[t] < need[t]) { order.push([t, rr]); ptr[t]++; left--; } }   // v4.6 修复：之前误把数量当成半径
    const used = new Map();
    const N = alive.length;
    if (!N) { this.stats.placed = 0; return; }   // 调试页 / 空路网
    for (const [type, r] of order) {
      let placed = false;
      const start = Math.floor(rnd() * N);
      for (let tries = 0; tries < N; tries++) {
        const c = alive[(start + tries) % N];
        // 同类间隔：每种类型尽量别贴在一起
        const key = type + '@' + Math.round(c.x / 14) + ',' + Math.round(c.z / 14);
        if (used.get(key)) continue;
        if (this._blocked(c.x, c.z, r + 0.5)) continue;
        if (this._occ(c.x, c.z, r + 1.0)) continue;
        if (type === 'manhole') { /* 井盖可在路面上，不受阻塞影响 */ }
        const g = this['mk' + ({ hydrant: 'Hydrant', bench: 'Bench', lounge: 'Lounge', vending: 'Vending', mailbox: 'Mailbox', trash: 'Trash', trashcan: 'Trashcan', bikes: 'Bikes', planter: 'Planter', cafe: 'CafeSet', busstop: 'BusStop', traffic: 'TrafficLight', meter: 'Meter', cone: 'Cone', phone: 'PhoneBooth', manhole: 'Manhole', sprinkler: 'Sprinkler' }[type])]();
        const inter = { type };
        if (type === 'hydrant') { inter.radius = 2.4; inter.open = false; inter.emitAcc = 0; }
        else if (type === 'bench') { inter.radius = 2.2; inter.seatY = 0.52; inter.eyeH = 1.10; inter.kind = 'sit'; inter.lead = 0.12; }
        else if (type === 'lounge') { inter.radius = 2.3; inter.seatY = 0.40; inter.eyeH = 0.74; inter.kind = 'lounge'; inter.lead = 0.55; }
        else if (type === 'cafe') { inter.radius = 2.0; inter.seatY = 0.47; inter.eyeH = 1.05; inter.kind = 'sit'; inter.lead = 0.25; }
        else if (type === 'busstop') { inter.radius = 2.6; inter.seatY = 0.49; inter.eyeH = 1.07; inter.kind = 'sit'; inter.lead = 0.30; inter.sx = 0; }
        else if (type === 'vending') { inter.radius = 2.1; inter.cool = 0; }
        else if (type === 'mailbox') { inter.radius = 2.0; inter.anim = 0; }
        else if (type === 'phone') { inter.radius = 1.9; inter.anim = 0; }
        else if (type === 'trashcan') { inter.radius = 2.0; inter.anim = 0; inter.tipped = false; inter.animT = 0; }
        else if (type === 'traffic') { inter.radius = 0; }
        else if (type === 'sprinkler') { inter.radius = 0; inter.phase = rnd() * 6; inter.on = false; }
        else if (type === 'manhole') { inter.radius = 0; }
        else inter.radius = 0;
        const p = this._add(type, g, c.x, c.z, c.yaw, r, inter.radius > 0 ? inter : null);
        // 碰撞盒（小物件不挡路/井盖/锥桶/信号灯不挡）
        if (!['manhole', 'cone', 'traffic', 'sprinkler', 'meter', 'hydrant', 'mailbox', 'trash', 'trashcan', 'planter'].includes(type)) {
          if (type === 'bench') this._colBox(c.x, c.z, 1.0, 0.4, 0.95, c.yaw, 'metal');
          else if (type === 'lounge') this._colBox(c.x, c.z, 0.5, 1.0, 0.6, c.yaw, 'metal');
          else if (type === 'vending') this._colBox(c.x, c.z, 0.62, 0.45, 2.0, c.yaw, 'metal');
          else if (type === 'bikes') this._colBox(c.x, c.z, 1.1, 0.5, 1.1, c.yaw, 'metal');
          else if (type === 'busstop') this._colBox(c.x, c.z, 2.2, 0.8, 2.6, c.yaw, 'metal');
          else if (type === 'phone') this._colBox(c.x, c.z, 0.5, 0.5, 2.5, c.yaw, 'metal');
        }
        used.set(key, 1);
        placed = true;
        break;
      }
    }
    // 初始提示
    this.stats.placed = this.props.length;
  }

  /* ═════════════════════ 交互 ═════════════════════ */
  _nearest() {
    const p = this.player.pos; let best = null, bd = Infinity;
    for (const it of this.inter) {
      const dx = p.x - it.p.x, dz = p.z - it.p.z, d2 = dx * dx + dz * dz;
      if (d2 < it.radius * it.radius && d2 < bd && Math.abs(p.y - 0.02) < 1.5) { bd = d2; best = it; }
    }
    return best;
  }
  promptText() {
    if (this.player.sit) return '按 F 起身';
    const it = this.near; if (!it) return '';
    switch (it.type) {
      case 'hydrant': return it.open ? '按 F 关上消防栓阀门' : '按 F 拧开消防栓阀门 💧';
      case 'bench': return '按 F 坐下休息';
      case 'lounge': return '按 F 躺上躺椅';
      case 'cafe': return '按 F 坐下（露天咖啡座）';
      case 'busstop': return '按 F 坐下等车';
      case 'stool': return '按 F 在小摊塑料凳上坐一坐';   // v4.32：街边摊位配的塑料凳
      case 'vending': return it.cool > 0 ? `自动售货机（补货中 ${Math.ceil(it.cool)}s）` : '按 F 买一罐冰镇饮料（+15 生命）';
      case 'mailbox': return '按 F 投递一封信';
      case 'phone': return '按 F 拿起电话听筒';
      case 'trashcan': return it.tipped ? '按 F 把垃圾桶扶正' : '按 F 踢翻垃圾桶 🗑';
      default: return '';
    }
  }
  tryUse() {
    const pl = this.player;
    if (pl.sit) { pl.standUp(); return true; }
    const it = this.near; if (!it) return false;
    const p = it.p;
    switch (it.type) {
      case 'hydrant': {
        it.open = !it.open;
        this.sfx.init && this.sfx.ctx == null && this.sfx.init();
        if (it.open) {
          this._ensureHiss();
          if (this.hud) this.hud.notify('💧 消防栓阀门已拧开 —— 高压水柱喷涌而出！（再按 F 关上）', 'kill');
          this.stats.hydrantOpened = (this.stats.hydrantOpened || 0) + 1;
        } else {
          this._dropPuddle(it);
          if (this.hud) this.hud.notify('消防栓阀门已关上（水洼会在几秒内慢慢渗干）', '');
        }
        return true;
      }
      case 'bench': case 'lounge': case 'cafe': case 'busstop': case 'stool': {
        const type = it.type;
        const yaw = p.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw);
        // 局部坐标 (lx,lz) → 世界；椅子局部 -Z 为正面
        const W = (lx, lz) => [p.x + lx * cs + lz * sn, p.z - lx * sn + lz * cs];
        let lx = 0, lz = 0, seatYaw = yaw, exFwd = 0.85, eyeH = it.eyeH, kind = it.type;
        if (type === 'bench') { lz = 0.02; seatYaw = yaw + Math.PI; }
        else if (type === 'lounge') { lz = 0.06; seatYaw = yaw + Math.PI; }          // 头靠 +Z 靠背、脚朝 -Z
        else if (type === 'busstop') { lz = 0.36; seatYaw = yaw + Math.PI; exFwd = 0.6; }
        else if (type === 'stool') { lz = 0.0; seatYaw = yaw; exFwd = 0.55; eyeH = it.eyeH || 0.95; }   // v4.32：小摊塑料凳
        else if (type === 'cafe') {                                                   // 选离玩家近的那把椅子
          const [ax, az] = W(0, 0.72), [bx, bz] = W(0, -0.72);
          const da = (pl.pos.x - ax) ** 2 + (pl.pos.z - az) ** 2, db = (pl.pos.x - bx) ** 2 + (pl.pos.z - bz) ** 2;
          if (da <= db) { lz = 0.72; seatYaw = yaw + Math.PI; } else { lz = -0.72; seatYaw = yaw; }
          exFwd = 0.45; eyeH = 1.05;
        }
        const [sx, sz] = W(lx, lz);
        // 面向椅子正面（-Z）：玩家面向的方向 = -Z 旋转 yaw → yaw 本身；坐者朝桌子/前方
        // three.js 中玩家视线方向为 (-sin(yaw), -cos(yaw))：要朝世界 -Z 经 yaw 旋转后的方向，取 yaw
        pl.sit = { type: kind, item: it, x: sx, z: sz, y: it.seatY, eyeH, exit: { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw } };
        // 出座位时站到椅子正前方（-Z 方向 exFwd 米）
        const fx = -sn, fz = -cs;
        pl.sit.exit = { x: sx + fx * exFwd, z: sz + fz * exFwd, yaw };
        pl.pos.set(sx, 0.02, sz); pl.vel.set(0, 0, 0);
        // 坐姿朝向：与椅子正面相同（朝 -Z）→ 玩家 yaw = 椅子 yaw；躺椅头在 +Z 靠背 → 同样朝 -Z（脚为前方）
        pl.yaw = yaw; pl.pitch = 0;
        pl.eyeH = eyeH; pl.eyeH0 = eyeH;
        if (kind === 'lounge') pl.pitch = -0.25;   // 略微仰望
        if (this.hud) this.hud.notify(kind === 'lounge' ? '🛋 躺在了躺椅上 —— 再按 F 或按移动键起身' : kind === 'busstop' ? '🚏 坐在候车亭里等车 —— 按 F 起身' : kind === 'cafe' ? '☕ 坐在露天咖啡座上 —— 按 F 起身' : kind === 'stool' ? '🍢 坐在小摊的塑料凳上 —— 按 F 起身' : '🪑 坐下了 —— 按 F 或按移动键起身', 'kill');
        if (this.sfx && this.sfx.play) this.sfx.play('pickup', { vol: 0.35 });
        if (this.hud && this.hud.blurOff) { /* noop */ }
        return true;
      }
      case 'vending': {
        if (it.cool > 0) { this.sfx.play && this.sfx.play('deny', { vol: 0.6 }); return true; }
        it.cool = 20; it.anim = 1.0;
        const mh = pl.maxHp || 100;
        if (pl.hp < mh) pl.hp = Math.min(mh, pl.hp + 15);
        if (this.hud) { this.hud.notify('🥤 咣当——一罐冰镇可乐掉进取物口：+15 生命', 'kill'); if (this.hud.setVital) this.hud.setVital(pl.hp, pl.armor || 0, pl.helmet || false); }
        this.sfx.play && this.sfx.play('pickup', { vol: 0.7 });
        return true;
      }
      case 'mailbox': {
        it.anim = 0.6;
        const lines = ['✉ 信已投入邮筒，寄往：海角灯塔看守员', '✉ 信已投入邮筒，寄往：北岬望海台', '✉ 信已投入邮筒，寄往：风车街 7 号', '✉ 信已投入邮筒 —— 愿它漂过这片海'];
        if (this.hud) this.hud.notify(lines[Math.floor(Math.random() * lines.length)], '');
        this.sfx.play && this.sfx.play('pickup', { vol: 0.4 });
        return true;
      }
      case 'trashcan': {
        it.tipped = !it.tipped; it.anim = 1;
        const tips = ['🗑 哐当——垃圾桶被踢翻了，易拉罐和纸团滚了一地', '🗑 哗啦——垃圾撒了出来，一只流浪猫被吓得窜进巷子', '🗑 咣！桶盖飞出去转了三圈才停下'];
        if (it.tipped && this.hud) this.hud.notify(tips[Math.floor(Math.random() * tips.length)] + '（再按 F 扶正）', 'kill');
        if (!it.tipped && this.hud) this.hud.notify('🗑 垃圾桶扶正了', '');
        if (this.sfx && this.sfx.play) this.sfx.play(it.tipped ? 'explosion' : 'pickup', { vol: it.tipped ? 0.25 : 0.4 });
        return true;
      }
      case 'phone': {
        it.anim = 1;
        const lines = ['☎ 「……喂？是港务区调度中心吗？」', '☎ 「北岬起雾了，灯塔记得开灯。」', '☎ 「……你听见海的声音了吗？」', '☎ 听筒里只有嗡嗡的忙音。'];
        if (this.hud) this.hud.notify(lines[Math.floor(Math.random() * lines.length)], '');
        return true;
      }
    }
    return false;
  }

  /* ═════════════════════ 水声（噪声嘶嘶） ═════════════════════ */
  _ensureHiss() {
    if (this._hiss || !this.sfx || !this.sfx.ctx) return;
    try {
      const ctx = this.sfx.ctx;
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = b * 0.3 + w * 0.7; d[i] = b; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.55;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(this.sfx.master || ctx.destination);
      src.start();
      this._hiss = { g, bp };
    } catch (e) {}
  }

  /* ═════════════════════ 每帧更新 ═════════════════════ */
  update(dt, t) {
    dt = Math.max(0, Math.min(0.05, dt));   // v4.6：防御异常 dt（负值 / 超长帧），避免水洼半径被算成负数
    const pl = this.player, pos = pl.pos;
    this.near = pl.alive ? this._nearest() : null;

    // 交互小动画 & 冷却
    for (const it of this.inter) {
      if (it.type === 'vending' && it.cool > 0) it.cool = Math.max(0, it.cool - dt);
      if (it.type === 'mailbox' && it.anim > 0) { it.anim = Math.max(0, it.anim - dt); const f = it.p.g.userData.flap; if (f) f.rotation.x = Math.sin(Math.min(1, (0.6 - it.anim) / 0.3) * Math.PI) * 1.1; }
      if (it.type === 'phone' && it.anim > 0) { it.anim = Math.max(0, it.anim - dt * 0.35); const h = it.p.g.userData.hand; if (h) h.rotation.x = -Math.sin(Math.min(1, it.anim) * Math.PI) * 0.8; }
      if (it.type === 'trashcan') {
        const g = it.p.g, ud = g.userData, tgt = it.tipped ? 1 : 0;
        if (it.animT !== tgt) {
          it.animT += Math.sign(tgt - it.animT) * Math.min(0.08, dt * 3.2); if ((tgt - it.animT) * Math.sign(tgt - it.animT) <= 0) it.animT = tgt;
          const k = it.animT;
          const th = k * 1.50, rr = 0.30;                                  // 绕桶底外沿翻倒（倒地后躺平）
          g.rotation.x = th;
          g.position.y = 0.02 + rr * Math.sin(th);
          g.position.x = it.p.x + Math.sin(it.p.yaw) * rr * (1 - Math.cos(th));
          g.position.z = it.p.z + Math.cos(it.p.yaw) * rr * (1 - Math.cos(th));
          if (ud.lid) { ud.lid.position.y = 0.92 + Math.sin(k * Math.PI) * 0.5 - k * 0.78; ud.lid.position.z = k * 0.55; ud.lid.rotation.x = k * 2.6; }
          if (ud.lid) ud.lid.visible = k < 0.98 || true;
          if (ud.litter) for (let i = 0; i < ud.litter.length; i++) { const l = ud.litter[i]; l.visible = k > 0.45; l.position.y = 0.05 + Math.max(0, 1 - (k - 0.45) * 4) * 0.25; l.rotation.z = i * 1.3 + k * 3; }
        }
      }
      if (it.type === 'traffic') {
        const d2 = (pos.x - it.p.x) ** 2 + (pos.z - it.p.z) ** 2;
        if (d2 < 90 * 90) {
          const ph = (t * 0.09 + it.p.g.userData.phase) % 1, L = it.p.g.userData.lamps;
          const on = ph < 0.42 ? 0 : ph < 0.52 ? 1 : 2;
          if (it._lastOn !== on) { it._lastOn = on; for (let i = 0; i < 3; i++) L[i].emissiveIntensity = i === on ? 3.4 : 0.04; }
        }
      }
      if (it.type === 'hydrant') {
        if (it.open) {
          const g = it.p.g, nut = g.userData.nut; if (nut) nut.rotation.y += dt * 2.4;
          const c = Math.cos(it.p.yaw), s = Math.sin(it.p.yaw);
          const W = (lx, ly, lz) => [it.p.x + lx * c + lz * s, ly, it.p.z - lx * s + lz * c];
          const cs2 = c, sn2 = s;
          const dist2 = (pos.x - it.p.x) ** 2 + (pos.z - it.p.z) ** 2;
          if (dist2 < 120 * 120) {
            it.emitAcc += dt * 360;
            const n = Math.min(24, Math.floor(it.emitAcc)); it.emitAcc -= n;
            for (let k = 0; k < n; k++) {
              const rr = Math.random();
              if (rr < 0.56) {          // 顶部主水柱：细密、高压、略微前倾成扇形
                const [x, y, z] = W(0, 0.74, 0);
                const jx = (Math.random() - 0.5) * 0.035, jz = (Math.random() - 0.5) * 0.035;
                this._emit(x + jx, y, z + jz, jx * 14 + (Math.random() - 0.5) * 0.5, 6.2 + Math.random() * 1.8, jz * 14 + (Math.random() - 0.5) * 0.5, 1.25 + Math.random() * 0.45, 0.07 + Math.random() * 0.09);
              } else if (rr < 0.82) {   // 左右侧口：横向高压水枪
                const sx = Math.random() < 0.5 ? -1 : 1; const [x, y, z] = W(sx * 0.20, 0.39, 0);
                const sp = 3.2 + Math.random() * 1.4;
                this._emit(x, y, z, sx * sp * c + (Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.7, -sx * sp * s + (Math.random() - 0.5) * 0.3, 0.75 + Math.random() * 0.3, 0.06 + Math.random() * 0.07);
              } else {                  // 前口：朝正前方喷射
                const [x, y, z] = W(0, 0.27, -0.2);
                const sp = 2.0 + Math.random() * 1.0;
                this._emit(x, y, z, -sn2 * sp + (Math.random() - 0.5) * 0.25, 0.3 + Math.random() * 0.5, -cs2 * sp + (Math.random() - 0.5) * 0.25, 0.65, 0.06 + Math.random() * 0.06);
              }
            }
            this._puddleFor(it, it.p.x, it.p.z, 2.6);
          }
        } else {
          const pd = this.puddles.find(pp => pp.owner === it); if (pd) pd.target = Math.max(0, pd.r * 0.55);
        }
      }
      if (it.type === 'sprinkler') {
        const g = it.p.g, head = g.userData.head;
        const d2 = (pos.x - it.p.x) ** 2 + (pos.z - it.p.z) ** 2;
        const on = d2 < 70 * 70;
        if (head) head.rotation.y += dt * 1.6;
        if (on) {
          it.phase += dt * 1.6;
          const n = Math.random() < dt * 70 ? 1 + Math.floor(Math.random() * 2) : 0;
          for (let k = 0; k < n; k++) {
            const a = it.phase + Math.random() * 0.8 - 0.4;
            const sp = 2.2 + Math.random() * 0.8;
            this._emit(it.p.x + Math.cos(a) * 0.06, 0.30, it.p.z + Math.sin(a) * 0.06, Math.cos(a) * sp, 2.6 + Math.random() * 0.8, Math.sin(a) * sp, 1.05, 0.14 + Math.random() * 0.10, 9.8);
          }
          this._puddleFor(it, it.p.x, it.p.z, 1.5);
        }
      }
    }

    // 粒子更新
    const N = this.wN, P = this.wPos, V = this.wVel, Lf = this.wLife, A = this.wA;
    for (let i = 0; i < N; i++) {
      if (Lf[i] <= 0) continue;
      Lf[i] -= dt;
      if (Lf[i] <= 0) { A[i] = 0; P[i * 3 + 1] = -999; continue; }
      V[i * 3 + 1] -= this.wGrav[i] * dt;
      // 空气阻力
      const dr = Math.max(0, 1 - 0.35 * dt); V[i * 3] *= dr; V[i * 3 + 2] *= dr;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < 0.04) { P[i * 3 + 1] = 0.04; V[i * 3 + 1] *= -0.18; V[i * 3] *= 0.4; V[i * 3 + 2] *= 0.4; Lf[i] = Math.min(Lf[i], 0.18); }
      A[i] = Math.min(0.95, Lf[i] / this.wMax[i] * 1.6);
    }
    const geo = this.wPoints.geometry; geo.attributes.position.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;

    // 水洼渐变
    for (const pd of this.puddles) {
      if (!pd.m.visible) { if (pd.target > 0.01 && pd.r >= 0) { pd.m.visible = true; } else continue; }
      if (pd.target > pd.r) pd.r = Math.min(pd.target, Math.max(0, pd.r) + dt * 0.6);
      else pd.r = Math.max(pd.target, pd.r - dt * 0.12);
      pd.m.scale.setScalar(Math.max(0.001, pd.r));
      pd.m.material.opacity = Math.min(0.52, pd.r * 0.24);
      if (pd.r <= 0.002) { pd.m.visible = false; }
    }

    // 水声：离最近开启的水源越近越响
    if (this._hiss) {
      let best = Infinity;
      for (const it of this.inter) {
        if ((it.type === 'hydrant' && it.open) || it.type === 'sprinkler') {
          const isS = it.type === 'sprinkler'; const d2 = (pos.x - it.p.x) ** 2 + (pos.z - it.p.z) ** 2;
          if (isS && d2 > 70 * 70) continue;
          best = Math.min(best, Math.sqrt(d2) + (isS ? 6 : 0));
        }
      }
      const vol = best < 40 ? Math.max(0, 1 - best / 40) * 0.5 : 0;
      this._hiss.g.gain.setTargetAtTime(vol, this.sfx.ctx.currentTime, 0.08);
      if (this._hiss.bp) this._hiss.bp.frequency.setTargetAtTime(1500 + Math.sin(t * 3) * 180, this.sfx.ctx.currentTime, 0.2);
    }
  }
}
function std0(c) { return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, roughness: 0.4 }); }
