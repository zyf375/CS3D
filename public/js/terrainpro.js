// CS3D v4.70 · terrainpro.js —— 新地图地形系统 2.0（Terrain Pro）
// ─────────────────────────────────────────────────────────────────────────────
// 给 v4.69 的三张战区地图加装「可玩的地形」：不是贴图，而是有高低差、能走上去、能当掩体的真实地形——
//   · 高台 platform：混凝土 / 钢构装卸平台（箱式碰撞 + 斜坡 rampCols + 护栏 / 警示条 / 夜灯）
//   · 台地 mesa：圆形多层岩台 / 草丘（Rapier 圆柱碰撞 cylCols + 放射斜坡）；悬崖侧面按角度扰动更自然
//   · 土丘 / 沙丘 berm：A 字形土脊（两侧斜坡都能走上去，山脊可架枪）
//   · 积水洼 pool：雨夜积水 / 湿地水塘（透明水面 + 涟漪 + 碎石 / 芦苇）
//   · 木栈道 boardwalk：湿地上架空木栈道（可走，自动上台阶；带灯柱 / 木桩）
//   · 乱石滩 rocks：礁石 / 陨石 / 防波堤石堆（真实碰撞，可作掩体）
//   · 地表贴花 decal：砾石 / 湿地 / 沙纹 / 草甸 / 焦痕（大块地面质感区分）
// 出口：TerrainPro.build(map, def)（在 MapManager.setup 里 _buildZone 之后、physics.init 之前调用）
//       TerrainPro.update(map, dt, t)（水面微光动画，由 MapRuntime.update 驱动）
//       TerrainPro.heightAt(map, x, z)（近似地形高度，供测试 / 摆放用）
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const TERRAIN_VERSION = '4.70';

/* ══════════════════════════════ 确定性随机 / 小工具 ══════════════════════════════ */
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ══════════════════════════════ 程序化地表贴图（CanvasTexture，零外部图片） ══════════════════════════════ */
const _texCache = {};
function canvasTex(key, w, h, draw, opts = {}) {
  if (_texCache[key]) return _texCache[key];
  let cv;
  try { cv = document.createElement('canvas'); } catch (e) { return null; }
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  draw(c, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.rep) t.repeat.set(opts.rep[0], opts.rep[1]);
  t.anisotropy = 4;
  _texCache[key] = t;
  return t;
}
function speckle(c, w, h, seed, n, colors, rMin = 0.6, rMax = 2.4, alpha = 0.5) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    c.globalAlpha = alpha * (0.35 + r() * 0.65);
    c.fillStyle = colors[(r() * colors.length) | 0];
    const rad = rMin + r() * (rMax - rMin);
    c.beginPath(); c.arc(r() * w, r() * h, rad, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
}
function blotches(c, w, h, seed, n, colors, rMin, rMax, alpha = 0.35) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rMin + r() * (rMax - rMin);
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const col = colors[(r() * colors.length) | 0];
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = alpha; c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  c.globalAlpha = 1;
}

function texConcrete() {
  return canvasTex('tp_concrete', 512, 512, (c, w, h) => {
    c.fillStyle = '#70757c'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, 11, 26, ['rgba(40,46,54,0.55)', 'rgba(120,128,136,0.5)', 'rgba(62,70,78,0.5)'], 40, 150, 0.4);
    speckle(c, w, h, 12, 4200, ['#4a5058', '#8a9199', '#5a6169', '#9aa1a8', '#3c424a'], 0.5, 2.0, 0.5);
    // 伸缩缝网格
    c.strokeStyle = 'rgba(24,28,34,0.85)'; c.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { const p = i * w / 2; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, h); c.stroke(); c.beginPath(); c.moveTo(0, p); c.lineTo(w, p); c.stroke(); }
    // 裂缝
    const r = rng(13); c.strokeStyle = 'rgba(20,24,30,0.55)'; c.lineWidth = 1.2;
    for (let k = 0; k < 5; k++) {
      let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 9; s++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; c.lineTo(x, y); }
      c.stroke();
    }
  });
}
function texRock(key, base, dark, light, strata = 'rgba(0,0,0,0.22)') {
  return canvasTex('tp_' + key, 512, 512, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    const r = rng(base.length * 977 + 5);
    // 横向地层条带（越靠下越暗）
    for (let i = 0; i < 26; i++) {
      const y = r() * h, bh = 4 + r() * 22;
      c.fillStyle = i % 2 ? strata : 'rgba(255,255,255,0.07)';
      c.globalAlpha = 0.25 + r() * 0.45;
      c.beginPath(); c.moveTo(0, y);
      let yy = y; for (let x = 0; x <= w; x += 32) { yy += (r() - 0.5) * 14; c.lineTo(x, yy); }
      c.lineTo(w, yy + bh); for (let x = w; x >= 0; x -= 32) c.lineTo(x, yy + bh + (r() - 0.5) * 8);
      c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    blotches(c, w, h, 21, 22, [dark, light], 30, 110, 0.4);
    speckle(c, w, h, 22, 2600, [dark, light, base, dark], 0.7, 3.2, 0.45);
    // 竖向裂隙
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.6;
    for (let k = 0; k < 9; k++) {
      let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (r() - 0.5) * 22; y += 20 + r() * 40; c.lineTo(x, y); }
      c.stroke();
    }
  });
}
function texGrass() {
  return canvasTex('tp_grass', 512, 512, (c, w, h) => {
    c.fillStyle = '#2f4a30'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, 31, 24, ['rgba(70,104,58,0.55)', 'rgba(26,40,28,0.6)', 'rgba(52,74,44,0.55)', 'rgba(94,110,62,0.4)'], 30, 120, 0.5);
    const r = rng(32);
    // 草叶短划
    for (let i = 0; i < 5200; i++) {
      const x = r() * w, y = r() * h, l = 2 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      c.strokeStyle = ['#3f6a3c', '#2a4229', '#557a44', '#1f3322', '#6b8a4c'][(r() * 5) | 0];
      c.globalAlpha = 0.55; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    c.globalAlpha = 1;
  });
}
function texSand() {
  return canvasTex('tp_sand', 512, 512, (c, w, h) => {
    c.fillStyle = '#b0683a'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, 41, 18, ['rgba(205,130,70,0.5)', 'rgba(120,62,30,0.55)', 'rgba(150,86,44,0.55)'], 40, 150, 0.5);
    // 风成沙纹（正弦波纹）
    c.globalAlpha = 0.4;
    for (let y = 0; y < h; y += 14) {
      c.strokeStyle = (y / 14) % 2 ? 'rgba(240,170,100,0.5)' : 'rgba(90,44,20,0.5)'; c.lineWidth = 4;
      c.beginPath();
      for (let x = 0; x <= w; x += 16) { const yy = y + Math.sin(x * 0.03 + y * 0.12) * 5; if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy); }
      c.stroke();
    }
    c.globalAlpha = 1;
    speckle(c, w, h, 42, 2400, ['#8a4a24', '#d08a52', '#6e3a1c', '#e0a068'], 0.5, 2.2, 0.45);
  });
}
function texPlank() {
  return canvasTex('tp_plank', 512, 512, (c, w, h) => {
    c.fillStyle = '#6e5334'; c.fillRect(0, 0, w, h);
    const r = rng(51), rows = 8, bh = h / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * bh;
      c.fillStyle = ['#75593a', '#63492d', '#7c5f3e', '#5a4228', '#806443'][(r() * 5) | 0];
      c.fillRect(0, y + 1, w, bh - 2);
      // 木纹
      c.strokeStyle = 'rgba(40,26,12,0.45)'; c.lineWidth = 1;
      for (let k = 0; k < 7; k++) { const yy = y + 3 + r() * (bh - 6); c.beginPath(); c.moveTo(0, yy); c.lineTo(w, yy + (r() - 0.5) * 6); c.stroke(); }
      // 板缝 + 钉子
      c.fillStyle = 'rgba(18,12,6,0.9)'; c.fillRect(0, y, w, 2);
      for (const nx of [12, w - 12]) { c.beginPath(); c.arc(nx + (r() - 0.5) * 6, y + bh / 2, 2.2, 0, Math.PI * 2); c.fill(); }
    }
  });
}
function texGravel() {
  return canvasTex('tp_gravel', 512, 512, (c, w, h) => {
    c.fillStyle = '#565e66'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, 61, 16, ['rgba(30,36,42,0.6)', 'rgba(110,118,126,0.45)'], 40, 130, 0.45);
    speckle(c, w, h, 62, 5200, ['#3c434b', '#7e868e', '#4c545c', '#9aa2aa', '#2e343a', '#626a72'], 1.0, 3.6, 0.7);
  });
}
function texMud() {
  return canvasTex('tp_mud', 512, 512, (c, w, h) => {
    c.fillStyle = '#2c2d24'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, 71, 30, ['rgba(18,20,14,0.7)', 'rgba(62,66,48,0.55)', 'rgba(40,48,36,0.6)'], 30, 120, 0.55);
    speckle(c, w, h, 72, 1600, ['#3a3d2c', '#1a1c14', '#4a4e38'], 0.6, 2.4, 0.5);
  });
}
function texPuddle() {
  return canvasTex('tp_puddle', 256, 256, (c, w, h) => {
    // 透明底 + 不规则水洼（多个重叠椭圆）
    c.clearRect(0, 0, w, h);
    const blobs = [[128, 128, 108], [86, 104, 62], [172, 116, 58], [118, 168, 64], [164, 160, 44], [74, 156, 40]];
    for (const [x, y, r] of blobs) {
      const g = c.createRadialGradient(x, y, r * 0.25, x, y, r);
      g.addColorStop(0, 'rgba(120,170,205,0.95)'); g.addColorStop(0.72, 'rgba(56,96,130,0.82)'); g.addColorStop(1, 'rgba(30,60,86,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // 高光水纹
    c.globalAlpha = 0.35; c.strokeStyle = '#d6ecff'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(110 + i * 14, 120 + (i % 2) * 22, 30 - i * 3, 7, -0.2, 0, Math.PI * 2); c.stroke(); }
    c.globalAlpha = 1;
  }, { clamp: true });
}
function texScorch() {
  return canvasTex('tp_scorch', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const g = c.createRadialGradient(128, 128, 8, 128, 128, 124);
    g.addColorStop(0, 'rgba(14,10,8,0.95)'); g.addColorStop(0.45, 'rgba(34,22,14,0.8)'); g.addColorStop(0.8, 'rgba(70,44,26,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // 放射状喷溅
    const r = rng(81); c.strokeStyle = 'rgba(20,14,10,0.65)';
    for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2, l = 50 + r() * 74; c.lineWidth = 1 + r() * 3; c.beginPath(); c.moveTo(128 + Math.cos(a) * 22, 128 + Math.sin(a) * 22); c.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); c.stroke(); }
  }, { clamp: true });
}
function texWet() {
  return canvasTex('tp_wet', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const r = rng(91);
    for (let i = 0; i < 26; i++) {
      const x = 30 + r() * (w - 60), y = 30 + r() * (h - 60), rr = 10 + r() * 34;
      const g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(18,28,40,0.6)'); g.addColorStop(1, 'rgba(18,28,40,0)');
      c.fillStyle = g; c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }, { clamp: true });
}

/* ══════════════════════════════ 材质库（按地图配色） ══════════════════════════════ */
const _matCache = {};
function matLib(mapId) {
  if (_matCache[mapId]) return _matCache[mapId];
  const pal = {
    harbor: { rock: ['harbor', '#4e5a66', '#2a323c', '#788692'], grass: '#2c4a30', steel: 0x3a4653, lamp: 0xffd28a, water: 0x3f78a8, curb: 0xd8a83a },
    space:  { rock: ['red', '#9a5330', '#5a2a14', '#d08452'], grass: '#6a5a34', steel: 0x4a3a2c, lamp: 0xffd6a0, water: 0x3a6e80, curb: 0xe0b23a },
    foghold:{ rock: ['dark', '#3c4a48', '#1c2626', '#5e726c'], grass: '#2f4a30', steel: 0x2e3a3c, lamp: 0xffe2a8, water: 0x35707a, curb: 0x9a8a5a },
  }[mapId] || { rock: ['harbor', '#4e5a66', '#2a323c', '#788692'], grass: '#2c4a30', steel: 0x3a4653, lamp: 0xffd28a, water: 0x2a4a66, curb: 0xd8a83a };
  const mkRock = (rep) => { const t = texRock(pal.rock[0], pal.rock[1], pal.rock[2], pal.rock[3]); t.repeat.set(rep[0], rep[1]); return t; };
  const M = {
    pal,
    rockSide: new THREE.MeshStandardMaterial({ map: mkRock([3, 1]), roughness: 0.95, metalness: 0.03 }),
    rockTop: new THREE.MeshStandardMaterial({ map: mkRock([2, 2]), roughness: 0.96, metalness: 0.02 }),
    rockBoulder: new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.rock[1]), roughness: 0.93, metalness: 0.04, flatShading: true }),
    concrete: new THREE.MeshStandardMaterial({ map: texConcrete(), roughness: 0.88, metalness: 0.05 }),
    concreteSide: new THREE.MeshStandardMaterial({ map: texConcrete(), roughness: 0.92, metalness: 0.04 }),
    steel: new THREE.MeshStandardMaterial({ color: pal.steel, roughness: 0.45, metalness: 0.75 }),
    curb: new THREE.MeshStandardMaterial({ color: pal.curb, roughness: 0.6, metalness: 0.15, emissive: new THREE.Color(pal.curb).multiplyScalar(0.12) }),
    lamp: new THREE.MeshBasicMaterial({ color: pal.lamp }),
    lampPost: new THREE.MeshStandardMaterial({ color: 0x2c333a, roughness: 0.5, metalness: 0.6 }),
    plank: new THREE.MeshStandardMaterial({ map: texPlank(), roughness: 0.9, metalness: 0.02 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 0.95 }),
    gravel: new THREE.MeshStandardMaterial({ map: texGravel(), roughness: 1.0 }),
    mud: new THREE.MeshStandardMaterial({ map: texMud(), roughness: 0.75, metalness: 0.05 }),
    grassSide: new THREE.MeshStandardMaterial({ map: texGrass(), roughness: 0.98 }),
    grassTop: new THREE.MeshStandardMaterial({ map: texGrass(), roughness: 0.98 }),
    sand: new THREE.MeshStandardMaterial({ map: (() => { const t = texSand(); t.repeat.set(2, 2); return t; })(), roughness: 0.96 }),
    water: new THREE.MeshStandardMaterial({ map: texPuddle(), transparent: true, opacity: 0.9, roughness: 0.05, metalness: 0.35, color: pal.water, emissive: pal.water, emissiveIntensity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),   // v4.70：夜图可见的微自发光水面
    wet: new THREE.MeshStandardMaterial({ map: texWet(), transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    scorch: new THREE.MeshStandardMaterial({ map: texScorch(), transparent: true, opacity: 0.9, roughness: 1.0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    reed: new THREE.MeshStandardMaterial({ color: 0x4d6a3a, roughness: 0.95 }),
    reedTop: new THREE.MeshStandardMaterial({ color: 0x8a7a48, roughness: 0.9 }),
  };
  _matCache[mapId] = M;
  return M;
}

/* ══════════════════════════════ 斜坡 / 碰撞工具 ══════════════════════════════ */
// 两点之间的斜面板（视觉 + Rapier rampCols 旋转碰撞板）。p0=(x,z,y) 下端，p1=(x,z,y) 上端
function addSlope(map, group, p0, p1, width, thick, mat) {
  const dx = p1.x - p0.x, dz = p1.z - p0.z, dy = p1.y - p0.y;
  const run = Math.hypot(dx, dz), L = Math.hypot(run, dy);
  const ux = dx / run, uz = dz / run;
  const tilt = Math.atan2(dy, run);
  const yaw = Math.atan2(-uz, ux);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
  const nrm = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const cx = (p0.x + p1.x) / 2 - nrm.x * thick / 2, cy = (p0.y + p1.y) / 2 - nrm.y * thick / 2, cz = (p0.z + p1.z) / 2 - nrm.z * thick / 2;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(L, thick, width), mat);
  mesh.position.set(cx, cy, cz); mesh.quaternion.copy(q);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'tpSlope';
  group.add(mesh);
  map.rampCols.push({ x: cx, y: cy, z: cz, hx: L / 2 + 0.04, hy: thick / 2, hz: width / 2, qx: q.x, qy: q.y, qz: q.z, qw: q.w });
  return mesh;
}
function addBoxMesh(group, mat, x, y, z, w, h, d, ry = 0, name = '') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
  if (name) m.name = name;
  group.add(m); return m;
}

/* ══════════════════════════════ 地形特征构造器 ══════════════════════════════ */
const BUILDERS = {
  /* ── 高台：矩形混凝土 / 钢构平台 + 斜坡 + 护栏 / 警示条 / 夜灯 ── */
  platform(map, group, M, sp, acc) {
    const x0 = sp.x - sp.w / 2, x1 = sp.x + sp.w / 2, z0 = sp.z - sp.d / 2, z1 = sp.z + sp.d / 2, h = sp.h;
    const matTop = sp.style === 'rock' ? M.rockTop : M.concrete;
    const matSide = sp.style === 'rock' ? M.rockSide : M.concreteSide;
    // 顶面 + 侧壁（一个箱体，材质数组：侧面 / 顶面 / 底面）
    const slab = new THREE.Mesh(new THREE.BoxGeometry(sp.w, h, sp.d), [matSide, matSide, matTop, matSide, matSide, matSide]);
    slab.position.set(sp.x, h / 2, sp.z); slab.castShadow = true; slab.receiveShadow = true; slab.name = 'tpPlatform';
    group.add(slab);
    // 顶面加一层薄铺装（略亮的混凝土 / 警示边）
    const top = new THREE.Mesh(new THREE.PlaneGeometry(sp.w - 0.24, sp.d - 0.24), matTop);
    top.rotation.x = -Math.PI / 2; top.position.set(sp.x, h + 0.012, sp.z); top.receiveShadow = true; group.add(top);
    // 碰撞：整块 AABB（顶面可站，侧面挡人）
    map.addBox(x0, 0, z0, x1, h, z1, sp.style === 'rock' ? 'rock' : 'concrete');
    acc.boxes++;
    // 警示条（顶边一圈黄色 / 橙色边带）
    for (const [ex, ez, ew, ed] of [[sp.x, z0 + 0.11, sp.w, 0.2], [sp.x, z1 - 0.11, sp.w, 0.2], [x0 + 0.11, sp.z, 0.2, sp.d], [x1 - 0.11, sp.z, 0.2, sp.d]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.07, ed), M.curb); b.position.set(ex, h + 0.03, ez); group.add(b);
    }
    // 支撑肋板（沿长边外侧，每隔 5m 一个，视觉更像工程平台）
    if (sp.style !== 'rock') {
      for (let bx = x0 + 3; bx < x1 - 1; bx += 5) for (const sz of [z0 - 0.18, z1 + 0.18]) addBoxMesh(group, M.steel, bx, h * 0.42, sz, 0.5, h * 0.84, 0.32);
    }
    // 斜坡
    const ramps = sp.ramps || [];
    const openings = { N: [], S: [], E: [], W: [] };
    for (const rp of ramps) {
      const rw = rp.width || 5, off = rp.off || 0, slope = rp.slope || 13.2, len = rp.len || (h / Math.tan(THREE.MathUtils.degToRad(slope)));
      const rm = sp.style === 'rock' ? M.rockTop : M.concrete;
      if (rp.side === 'S' || rp.side === 'N') {
        const sgn = rp.side === 'S' ? 1 : -1;
        const zEdge = sgn > 0 ? z1 : z0, zOut = zEdge + sgn * len;
        addSlope(map, group, { x: sp.x + off, z: zOut, y: 0 }, { x: sp.x + off, z: zEdge - sgn * 0.25, y: h }, rw, 0.5, rm);
        openings[rp.side].push([sp.x + off - rw / 2, sp.x + off + rw / 2]);
        acc.ramps++;
      } else {
        const sgn = rp.side === 'E' ? 1 : -1;
        const xEdge = sgn > 0 ? x1 : x0, xOut = xEdge + sgn * len;
        addSlope(map, group, { x: xOut, z: sp.z + off, y: 0 }, { x: xEdge - sgn * 0.25, z: sp.z + off, y: h }, rw, 0.5, rm);
        openings[rp.side].push([sp.z + off - rw / 2, sp.z + off + rw / 2]);
        acc.ramps++;
      }
    }
    // 护栏（沿顶面周边，避开斜坡开口）
    if (sp.rails !== false && sp.style !== 'rock') {
      const postH = 1.02;
      const seg = (ax, az, bx, bz, side) => {
        // 由开口列表切成若干段
        const along = side === 'N' || side === 'S' ? 'x' : 'z';
        const a0 = along === 'x' ? Math.min(ax, bx) : Math.min(az, bz), a1 = along === 'x' ? Math.max(ax, bx) : Math.max(az, bz);
        const ops = (openings[side] || []).slice().sort((p, q) => p[0] - q[0]);
        const segs = []; let cur = a0;
        for (const [o0, o1] of ops) { if (o1 <= cur || o0 >= a1) continue; if (o0 > cur) segs.push([cur, Math.min(o0, a1)]); cur = Math.max(cur, o1); }
        if (cur < a1) segs.push([cur, a1]);
        for (const [s0, s1] of segs) {
          if (s1 - s0 < 0.6) continue;
          const mid = (s0 + s1) / 2, L = s1 - s0 - 0.16;
          if (along === 'x') {
            addBoxMesh(group, M.steel, mid, h + postH, az, L, 0.07, 0.07);
            addBoxMesh(group, M.steel, mid, h + postH * 0.55, az, L, 0.05, 0.05);
          } else {
            addBoxMesh(group, M.steel, ax, h + postH, mid, 0.07, 0.07, L);
            addBoxMesh(group, M.steel, ax, h + postH * 0.55, mid, 0.05, 0.05, L);
          }
        }
      };
      const ix0 = x0 + 0.12, ix1 = x1 - 0.12, iz0 = z0 + 0.12, iz1 = z1 - 0.12;
      seg(ix0, iz0, ix1, iz0, 'N'); seg(ix0, iz1, ix1, iz1, 'S'); seg(ix0, iz0, ix0, iz1, 'W'); seg(ix1, iz0, ix1, iz1, 'E');
      // 立柱
      const posts = [];
      for (let px = ix0; px <= ix1 + 0.01; px += 2.6) { posts.push([px, iz0, 'N']); posts.push([px, iz1, 'S']); }
      for (let pz = iz0; pz <= iz1 + 0.01; pz += 2.6) { posts.push([ix0, pz, 'W']); posts.push([ix1, pz, 'E']); }
      for (const [px, pz, side] of posts) {
        const inOpen = (openings[side] || []).some(([o0, o1]) => (px >= o0 - 0.2 && px <= o1 + 0.2 && (side === 'N' || side === 'S')) || (pz >= o0 - 0.2 && pz <= o1 + 0.2 && (side === 'E' || side === 'W')));
        if (inOpen) continue;
        addBoxMesh(group, M.steel, px, h + postH / 2, pz, 0.09, postH, 0.09);
      }
    }
    // 平台夜灯（四角灯柱：杆 + 发光灯头）
    if (sp.lights !== false) {
      for (const [lx, lz] of [[x0 + 0.9, z0 + 0.9], [x1 - 0.9, z0 + 0.9], [x0 + 0.9, z1 - 0.9], [x1 - 0.9, z1 - 0.9]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), M.lampPost); pole.position.set(lx, h + 1.7, lz); group.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.3), M.lamp); head.position.set(lx, h + 3.44, lz); group.add(head);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.42, depthWrite: false })); glow.position.set(lx, h + 3.4, lz); group.add(glow);
        acc.lamps++;
      }
    }
    acc.platforms++;
    acc.features.push(sp.name || '高台');
  },

  /* ── 台地 / 草丘：多层圆柱（侧面 + 顶面纹理不同），Rapier 圆柱碰撞 + 放射斜坡 ── */
  mesa(map, group, M, sp, acc) {
    const cx = sp.x, cz = sp.z, tiers = sp.tiers || [{ r: 14, h: 2 }];
    let prevH = 0;
    map.cylCols = map.cylCols || [];
    tiers.forEach((t, i) => {
      const side = sp.style === 'grass' ? M.grassSide : M.rockSide;
      const top = sp.style === 'grass' ? M.grassTop : M.rockTop;
      const geo = new THREE.CylinderGeometry(t.r * 0.96, t.r * 1.06, t.h - prevH, 22, 2);
      // 侧壁按角度 + 高度扰动（自然轮廓）：半径缩放
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
        const rad = Math.hypot(vx, vz);
        if (rad < 0.3) continue;
        const ang = Math.atan2(vz, vx);
        const ny = (vy + (t.h - prevH) / 2) / (t.h - prevH);       // 0 底 → 1 顶
        const wob = 1 + 0.075 * Math.sin(ang * 3 + i * 1.7) + 0.05 * Math.sin(ang * 7 + vy * 1.3 + i) - 0.05 * (1 - ny);
        pos.setX(k, vx * wob); pos.setZ(k, vz * wob);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
      const mats = sp.style === 'grass' ? [side, top, side] : [side, top, side];
      const mesh = new THREE.Mesh(geo, mats);
      mesh.position.set(cx, (prevH + t.h) / 2, cz); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'tpMesa';
      group.add(mesh);
      // 圆柱碰撞（Rapier cylinder，整段 0..h，顶面可站）
      map.cylCols.push({ x: cx, z: cz, r: t.r * 1.0, y0: 0, y1: t.h });
      acc.cyls++; acc.tiers++;
      // 台地顶缘碎石 / 草丛
      const r = rng((sp.x * 31 + sp.z * 17 + i * 101) | 0);
      const nRock = sp.style === 'grass' ? 10 : 8;
      // 上一层斜坡的坡道走廊（落在这一层顶面的那一段）—— 顶缘散石避开，免得堵住坡道口
      const upperRamps = (sp.ramps || []).filter((q) => (q.tier || 0) === i + 1).map((q) => {
        const ang = THREE.MathUtils.degToRad(q.angle || 0); return { ang, hw: (q.width || 3.6) / 2 + 1.6 };
      });
      for (let k = 0; k < nRock; k++) {
        const a = r() * Math.PI * 2, rr = t.r * (0.82 + r() * 0.12);
        const s = 0.3 + r() * 0.55;
        if (upperRamps.some((q) => { const da = Math.atan2(Math.sin(a - q.ang), Math.cos(a - q.ang)); return Math.abs(da) * rr < q.hw; })) continue;
        const rk = makeRock(M, s, 0.5);
        rk.position.set(cx + Math.cos(a) * rr, t.h + s * 0.3, cz + Math.sin(a) * rr);
        group.add(rk);
      }
      prevH = t.h;
    });
    // 放射斜坡：tier 1 从地面到第 1 层；tier 2 从第 1 层顶到第 2 层
    for (const rp of (sp.ramps || [])) {
      const ti = rp.tier || 0;
      const tier = tiers[ti]; if (!tier) continue;
      const baseY = ti === 0 ? 0 : tiers[ti - 1].h;
      const topY = tier.h;
      const ang = THREE.MathUtils.degToRad(rp.angle || 0);
      // v4.70：坡顶落在「圆柱外沿之外 0.35m、比顶面高 0.02m」—— 走完斜坡后只需跨 0.02m 台阶就上到台地顶（圆柱侧壁不会挡坡道）
      const rIn = tier.r + 0.35;
      const slope = rp.slope || 14.5;
      const run = (topY - baseY) / Math.tan(THREE.MathUtils.degToRad(slope));
      const rOut = rIn + run;
      const ux = Math.cos(ang), uz = Math.sin(ang);
      const mat = sp.style === 'grass' ? M.grassSide : M.rockTop;
      addSlope(map, group,
        { x: cx + ux * rOut, z: cz + uz * rOut, y: baseY - 0.02 },
        { x: cx + ux * rIn, z: cz + uz * rIn, y: topY + 0.02 }, rp.width || 3.6, 0.5, mat);
      acc.ramps++;
      // 坡底指示小灯（夜图）
      if (sp.lamps) {
        const lx = cx + ux * (rOut + 0.6) + (-uz) * ((rp.width || 3.6) / 2 + 0.5), lz = cz + uz * (rOut + 0.6) + ux * ((rp.width || 3.6) / 2 + 0.5);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 6), M.lampPost); post.position.set(lx, baseY + 1.1, lz); group.add(post);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M.lamp); lamp.position.set(lx, baseY + 2.28, lz); group.add(lamp);
        acc.lamps++;
      }
    }
    acc.platforms++;
    acc.features.push(sp.name || '台地');
  },

  /* ── 土丘 / 沙丘：A 字形土脊（两侧都能上，顶脊可架枪） ── */
  berm(map, group, M, sp, acc) {
    const yaw = sp.yaw || 0, ux = Math.cos(yaw), uz = Math.sin(yaw);       // 脊线方向
    const nx = -uz, nz = ux;                                                // 垂直方向
    const h = sp.h || 1.5, hw = (sp.width || 7) / 2, len = sp.len || 18;
    const mat = sp.style === 'grass' ? M.grassSide : sp.style === 'earth' ? M.mud : M.sand;
    const matCore = sp.style === 'grass' ? M.grassSide : M.rockTop;
    // 脊心一条矮箱（覆盖两坡相交处，防止从缝里掉下去）
    const core = new THREE.Mesh(new THREE.BoxGeometry(len, h * 0.5, 0.9), matCore);
    core.position.set(sp.x, h - h * 0.25, sp.z); core.rotation.y = yaw; core.castShadow = true; core.receiveShadow = true;
    core.name = 'tpBermCore'; group.add(core);
    map.addBox(...aabbRotRect(sp.x, sp.z, len / 2, 0.45, yaw), h * 0.5, h, 'concrete');
    // 两侧斜坡
    for (const s of [-1, 1]) {
      const ox = nx * s * hw, oz = nz * s * hw;
      addSlope(map, group, { x: sp.x + ox, z: sp.z + oz, y: 0 }, { x: sp.x - nx * s * 0.25, z: sp.z - nz * s * 0.25, y: h }, len, 0.5, mat);
      acc.ramps++;
    }
    // 脊线碎石 / 路缘
    const r = rng((sp.x * 13 + sp.z * 7) | 0);
    for (let i = 0; i < (sp.decor ?? 5); i++) {
      const t = (r() - 0.5) * (len - 2);
      const rk = makeRock(M, 0.28 + r() * 0.4, 0.12);
      rk.position.set(sp.x + ux * t + (r() - 0.5) * 0.5, h + 0.1, sp.z + uz * t + (r() - 0.5) * 0.5);
      group.add(rk);
    }
    acc.platforms++; acc.features.push(sp.name || '土丘');
  },

  /* ── 积水洼 / 水塘：透明水面 + 涟漪 + 可选芦苇 / 卵石圈 ── */
  pool(map, group, M, sp, acc) {
    const rx = sp.rx || 6, rz = sp.rz || rx;
    const geo = new THREE.CircleGeometry(1, 30);
    const mesh = new THREE.Mesh(geo, M.water);
    mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = sp.rot || 0;
    mesh.scale.set(rx, rz, 1); mesh.position.set(sp.x, sp.y ?? 0.035, sp.z); mesh.receiveShadow = true; mesh.name = 'tpWater';
    group.add(mesh);
    map.terrainRt.waters.push({ mesh, mat: M.water, baseOp: M.water.opacity, cx: sp.x, cz: sp.z, rx, rz });
    // 卵石 / 碎石圈
    if (sp.stones !== false) {
      const r = rng((sp.x * 7 + sp.z * 13) | 0);
      const ns = sp.stoneCount ?? 14;
      for (let i = 0; i < ns; i++) {
        const a = r() * Math.PI * 2, rr = 0.92 + r() * 0.12;
        const s = 0.16 + r() * 0.3;
        const st = makeRock(M, s, r() * 0.3);
        st.position.set(sp.x + Math.cos(a) * rx * rr, 0.06 + s * 0.25, sp.z + Math.sin(a) * rz * rr);
        group.add(st);
      }
    }
    // 芦苇丛（交叉细锥 + 穗头）
    if (sp.reeds) {
      const r = rng((sp.x * 3 + sp.z * 5 + 7) | 0);
      for (let i = 0; i < sp.reeds; i++) {
        const a = r() * Math.PI * 2, rr = 0.72 + r() * 0.34;
        const bx = sp.x + Math.cos(a) * rx * rr, bz = sp.z + Math.sin(a) * rz * rr;
        const hh = 0.9 + r() * 0.9;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, hh, 5), M.reed);
        blade.position.set(bx, hh / 2, bz); blade.rotation.z = (r() - 0.5) * 0.25; group.add(blade);
        if (r() < 0.6) { const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 5), M.reedTop); tip.position.set(bx, hh * 0.92, bz); group.add(tip); }
        acc.reeds++;
      }
    }
    acc.pools++; acc.features.push(sp.name || '积水洼');
  },

  /* ── 木栈道：沿折线（轴对齐段）架空的木板路 + 木桩 + 灯柱 ── */
  boardwalk(map, group, M, sp, acc) {
    const pts = sp.pts || []; if (pts.length < 2) return;
    const top = sp.top ?? 0.36, w = sp.width ?? 2.4;
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const horiz = Math.abs(dx) >= Math.abs(dz);
      const len = Math.hypot(dx, dz); total += len;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const W = horiz ? len : w, D = horiz ? w : len;
      // 桥面
      const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, D), M.plank);
      deck.position.set(mx, top - 0.05, mz); deck.castShadow = true; deck.receiveShadow = true; deck.name = 'tpBoardwalk'; group.add(deck);
      // 两侧纵梁
      for (const s of [-1, 1]) addBoxMesh(group, M.wood, mx + (horiz ? 0 : s * (w / 2 - 0.08)), top - 0.16, mz + (horiz ? s * (w / 2 - 0.08) : 0), horiz ? len : 0.14, 0.16, horiz ? 0.14 : len);
      // 碰撞：顶面 0.36（自动上台阶 ≤0.42），AABB 沿轴对齐
      map.addBox(mx - W / 2, 0, mz - D / 2, mx + W / 2, top, mz + D / 2, 'wood');
      acc.boxes++;
      // 木桩（每 2.4m 一对）
      const n = Math.max(2, Math.round(len / 2.4));
      for (let k = 0; k <= n; k++) {
        const t = k / n, px = ax + dx * t, pz = az + dz * t;
        for (const s of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, top + 0.75, 7), M.wood);
          post.position.set(px + (horiz ? 0 : s * (w / 2 - 0.06)), (top + 0.75) / 2 - 0.2, pz + (horiz ? s * (w / 2 - 0.06) : 0));
          post.castShadow = true; group.add(post);
        }
      }
      // 灯柱（沿桥面每 6m 一根，发光灯笼）
      if (sp.lamps !== false) {
        const nl = Math.max(1, Math.floor(len / 6));
        for (let k = 0; k <= nl; k++) {
          const t = (k + 0.5) / (nl + 1), px = ax + dx * t, pz = az + dz * t;
          const s = k % 2 ? 1 : -1;
          const lx = px + (horiz ? 0 : s * (w / 2 - 0.05)), lz = pz + (horiz ? s * (w / 2 - 0.05) : 0);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.1, 6), M.lampPost); pole.position.set(lx, top + 1.05, lz); group.add(pole);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), M.lamp); lamp.position.set(lx, top + 2.18, lz); group.add(lamp);
          const glow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.3, depthWrite: false })); glow.position.set(lx, top + 2.18, lz); group.add(glow);
          acc.lamps++;
        }
      }
    }
    acc.boardwalks++; acc.features.push(sp.name || '木栈道');
  },

  /* ── 乱石滩：礁石 / 陨石群（真实碰撞，可作掩体） ── */
  rocks(map, group, M, sp, acc) {
    const r = rng(sp.seed || ((sp.x * 19 + sp.z * 23) | 0));
    const n = sp.count || 12, R = sp.r || 8;
    let placed = 0;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * R * 0.92;
      const x = sp.x + Math.cos(a) * rr, z = sp.z + Math.sin(a) * rr;
      if (Math.hypot(x - sp.x, z - sp.z) < (sp.hole || 0)) continue;
      if (sp.avoid && sp.avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      const s = (sp.min || 0.55) + r() * ((sp.max || 1.5) - (sp.min || 0.55));
      const rk = makeRock(M, s, r());
      rk.position.set(x, s * (sp.sink ?? 0.28), z);
      rk.rotation.y = r() * Math.PI * 2;
      group.add(rk);
      // 大石加碰撞（AABB 近似）
      const hw = s * 0.72;
      if (s >= 0.85 && !sp.noCol) map.addBox(x - hw, 0, z - hw, x + hw, s * 1.05, z + hw, 'rock');
      placed++;
    }
    acc.rocks += placed; acc.features.push(sp.name || '乱石滩');
  },

  /* ── 地表贴花：大块地面质感（砾石 / 湿渍 / 沙纹 / 草甸 / 焦痕） ── */
  decal(map, group, M, sp, acc) {
    let mat = M.gravel, y = 0.025, op = 0.9;
    if (sp.style === 'wet') { mat = M.wet; y = 0.03; op = sp.opacity ?? 0.85; }
    else if (sp.style === 'grass') { mat = M.grassTop; y = 0.024; op = sp.opacity ?? 0.85; }
    else if (sp.style === 'sand') { mat = M.sand; y = 0.024; op = sp.opacity ?? 0.9; }
    else if (sp.style === 'mud') { mat = M.mud; y = 0.024; op = sp.opacity ?? 0.85; }
    else if (sp.style === 'scorch') { mat = M.scorch; y = 0.03; op = 1; }
    else if (sp.style === 'gravel') { mat = M.gravel; y = 0.024; op = sp.opacity ?? 0.92; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sp.w || 14, sp.d || 10), mat.clone());
    m.material = mat.clone(); m.material.transparent = true; m.material.opacity = op; m.material.depthWrite = false;
    m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -1;
    m.rotation.x = -Math.PI / 2; m.rotation.z = sp.rot || 0;
    m.position.set(sp.x, y, sp.z); m.receiveShadow = true; m.name = 'tpDecal';
    group.add(m);
    acc.decals++; acc.features.push(sp.name || '地表');
  },
};

// 旋转矩形的 AABB（把中心 (cx,cz)、半长 hl、半宽 hw、朝向 yaw 的旋转矩形包成 AABB），返回 [x0,z0,x1,z1]
function aabbRotRect(cx, cz, hl, hw, yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const ex = c * hl + s * hw, ez = s * hl + c * hw;
  return [cx - ex, cz - ez, cx + ex, cz + ez];
}
function makeRock(M, s, tint = 0) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  // 岩石不规则：随机拉伸每个顶点
  const pos = g.attributes.position, seed = (s * 9973) | 0;
  const r = rng(seed + 1);
  for (let i = 0; i < pos.count; i++) {
    const k = 0.82 + r() * 0.36;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  pos.needsUpdate = true; g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.rockBoulder);
  m.scale.set(s * (0.9 + (tint - 0.5) * 0.4), s * (0.62 + (tint) * 0.5), s * (0.95 + (tint - 0.5) * 0.2));
  m.rotation.set((tint - 0.5) * 0.35, tint * 6.28, (tint - 0.5) * 0.3);
  m.castShadow = true; m.receiveShadow = true; m.name = 'tpRock';
  return m;
}

/* ══════════════════════════════ 三张新地图的地形设计（坐标来自 v4.69 空闲地块扫描） ══════════════════════════════ */
export const TERRAIN_DEFS = {
  /* ⚓ 星港 · 集装箱码头：潮汐装卸高台（东港） + 防波堤乱石（南岸） + 雨夜积水 + 砾石滩 */
  harbor: [
    { type: 'decal', name: '港区砾石滩', style: 'gravel', x: 96, z: 298, w: 64, d: 30, rot: 0.06 },
    { type: 'platform', name: '潮汐装卸高台', x: 128, z: 225, w: 22, d: 16, h: 1.8, style: 'concrete',
      ramps: [{ side: 'N', width: 5.2 }, { side: 'S', width: 5.2 }], lights: true },
    { type: 'rocks', name: '防波堤乱石堆', x: 46, z: 301, r: 10, count: 16, min: 0.8, max: 1.9, seed: 4701 },
    { type: 'rocks', name: '南岸礁石', x: 104, z: 306, r: 7, count: 8, min: 0.6, max: 1.3, seed: 4702, avoid: [[96, 298, 3]] },
    { type: 'pool', name: '东港积水洼', x: 147, z: 204, rx: 5.2, rz: 3.6, rot: 0.3, stones: true, stoneCount: 8 },
    { type: 'pool', name: '南岸积水洼', x: 82, z: 297, rx: 4.4, rz: 2.8, rot: -0.2, stones: true, stoneCount: 6 },
    { type: 'pool', name: '堆场西积水', x: 99, z: 306, rx: 3.4, rz: 2.2, rot: 0.1, stones: false },
    { type: 'decal', name: '港区雨渍', style: 'wet', x: 132, z: 248, w: 44, d: 30, opacity: 0.8 },
    { type: 'decal', name: '码头湿渍', style: 'wet', x: 20, z: 222, w: 34, d: 28, opacity: 0.7 },
  ],

  /* 🚀 星河 · 航天基地：红岩台地（南戈壁） + 沙丘 ×2 + 陨石坑缘 + 焦痕 */
  space: [
    { type: 'decal', name: '南戈壁沙地', style: 'sand', x: -20, z: -312, w: 112, d: 46, rot: 0.02 },
    // v4.70：主坡道朝北（angle 90）—— 战区边界半径 126（南缘在 z≈-336.2），朝南的坡脚会落在战区外被边界推回，所以把盘山主道放到北侧
    { type: 'mesa', name: '红岩台地', x: -12, z: -314, tiers: [{ r: 15, h: 2.3 }], style: 'rock', lamps: true,
      ramps: [{ tier: 0, angle: 90, width: 4.6, slope: 14 }, { tier: 0, angle: 18, width: 4, slope: 15 }] },
    { type: 'berm', name: '西沙丘', x: -60, z: -320, len: 22, width: 8, h: 1.55, yaw: 0.1, style: 'sand', decor: 6 },
    { type: 'berm', name: '东沙丘', x: 40, z: -222, len: 20, width: 6.5, h: 1.45, yaw: 0.04, style: 'sand', decor: 5 },
    { type: 'decal', name: '陨石焦痕', style: 'scorch', x: -48, z: -297, w: 22, d: 20 },
    { type: 'rocks', name: '陨石坑缘', x: -48, z: -297, r: 10.5, count: 20, min: 0.45, max: 1.4, seed: 4711, hole: 5.2, sink: 0.2 },
    { type: 'rocks', name: '台地散石', x: -12, z: -314, r: 21, count: 12, min: 0.5, max: 1.15, seed: 4712, hole: 15.5, avoid: [[-12, -290, 6], [-12, -284, 4], [10.2, -305, 6], [7.6, -310, 4]] },
    { type: 'decal', name: '戈壁砾石', style: 'gravel', x: 40, z: -222, w: 30, d: 18, opacity: 0.75 },
  ],

  /* 🌫 雾隐岛 · 忘川镇：忘川北丘（两层草丘） + 沼泽栈道 + 礁石丘 + 草甸 / 泥沼 */
  foghold: [
    { type: 'decal', name: '北原草甸', style: 'grass', x: 1205, z: -448, w: 86, d: 44, rot: 0 },
    { type: 'mesa', name: '忘川北丘', x: 1208, z: -450, tiers: [{ r: 17, h: 1.6 }, { r: 9.5, h: 3.0 }], style: 'grass', lamps: true,
      ramps: [{ tier: 0, angle: 90, width: 4.2, slope: 13.5 }, { tier: 1, angle: 0, width: 3.6, slope: 15 }] },
    { type: 'decal', name: '忘川沼泽', style: 'mud', x: 1178, z: -300, w: 40, d: 26, opacity: 0.9 },
    { type: 'pool', name: '沼泽水塘', x: 1178, z: -300, rx: 17, rz: 10, rot: 0.08, stones: true, stoneCount: 16, reeds: 46 },
    { type: 'boardwalk', name: '沼泽木栈道', pts: [[1152, -300], [1204, -300]], width: 2.4, top: 0.36, lamps: true },
    { type: 'boardwalk', name: '栈道观景台', pts: [[1180, -300], [1180, -288]], width: 2.2, top: 0.36, lamps: false },
    { type: 'decal', name: '南丘草甸', style: 'grass', x: 1150, z: -196, w: 56, d: 44, rot: -0.1 },
    { type: 'mesa', name: '南岸草丘', x: 1148, z: -196, tiers: [{ r: 15, h: 1.7 }, { r: 8.5, h: 3.1 }], style: 'grass', lamps: true,
      ramps: [{ tier: 0, angle: -90, width: 4.2, slope: 13.5 }, { tier: 1, angle: 180, width: 3.4, slope: 15 }] },
    { type: 'rocks', name: '南岸礁石群', x: 1212, z: -190, r: 9, count: 14, min: 0.7, max: 1.8, seed: 4721, avoid: [[1148, -196, 15.5]] },
    { type: 'rocks', name: '北丘乱石', x: 1252, z: -438, r: 6, count: 7, min: 0.5, max: 1.1, seed: 4722 },
  ],
};

/* ══════════════════════════════ 地形主类 ══════════════════════════════ */
export const TerrainPro = {
  defs: TERRAIN_DEFS,
  version: TERRAIN_VERSION,
  /** 给某张地图构建全部地形（在 MapManager.setup → _buildZone 之后调用；此时 physics 尚未 init，colliders / rampCols / cylCols 会被 physics.init 一并注册） */
  build(map, def) {
    const rt = { mapId: def && def.id, group: null, features: [], waters: [], stats: {}, list: [] };
    if (!def || def.kind !== 'zone') { map.terrainRt = rt; return rt; }
    const defs = TERRAIN_DEFS[def.id] || [];
    if (!defs.length) { map.terrainRt = rt; return rt; }
    const M = matLib(def.id);
    const group = new THREE.Group(); group.name = 'terrain_' + def.id; map.group.add(group); rt.group = group;
    const acc = { features: [], platforms: 0, ramps: 0, cyls: 0, boxes: 0, tiers: 0, rocks: 0, pools: 0, reeds: 0, boardwalks: 0, decals: 0, lamps: 0, skipped: [] };
    const cols0 = map.colliders.length, ramps0 = (map.rampCols || []).length;
    map.cylCols = map.cylCols || [];
    map.terrainRt = rt;   // pool 构建器要往 rt.waters 里登记
    for (const sp of defs) {
      const fn = BUILDERS[sp.type];
      if (!fn) { acc.skipped.push(sp.name || sp.type); continue; }
      try {
        const before = { c: map.colliders.length, r: (map.rampCols || []).length, y: map.cylCols.length };
        fn(map, group, M, sp, acc);
        rt.list.push({ type: sp.type, name: sp.name || sp.type, x: sp.x ?? null, z: sp.z ?? null, colliders: map.colliders.length - before.c, ramps: (map.rampCols || []).length - before.r, cyls: map.cylCols.length - before.y });
      } catch (e) { acc.skipped.push((sp.name || sp.type) + ': ' + (e && e.message)); }
    }
    // 地形三角面统计
    let tris = 0, meshes = 0;
    group.traverse((o) => { if (o.isMesh && o.geometry) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3; } });
    rt.stats = {
      features: acc.features.length, platforms: acc.platforms, ramps: acc.ramps, cylinders: map.cylCols.length, cylColliders: acc.cyls,
      boxes: acc.boxes, tiers: acc.tiers, rocks: acc.rocks, pools: acc.pools, reeds: acc.reeds, boardwalks: acc.boardwalks, decals: acc.decals, lamps: acc.lamps,
      colliders: map.colliders.length - cols0, rampCols: (map.rampCols || []).length - ramps0, meshes, tris: Math.round(tris),
      skipped: acc.skipped, names: acc.features,
    };
    return rt;
  },

  /** 水面微光（由 MapRuntime.update 每帧调用） */
  update(map, dt, t) {
    const rt = map && map.terrainRt; if (!rt || !rt.waters || !rt.waters.length) return;
    for (let i = 0; i < rt.waters.length; i++) {
      const w = rt.waters[i];
      try {
        w.mat.opacity = clamp(w.baseOp + Math.sin(t * 1.3 + i * 1.7) * 0.05, 0.6, 0.98);
        w.mat.emissiveIntensity = 0.7 + Math.sin(t * 2.1 + i * 0.9) * 0.12;
      } catch (e) {}
    }
  },

  /** 近似地形高度：给测试 / 摆放用（矩形高台、圆形台地、坡道、土脊的解析高度） */
  heightAt(map, x, z) {
    const def = map && map.mapDef; if (!map.terrainRt) return 0;
    const defs = TERRAIN_DEFS[(map.terrainRt && map.terrainRt.mapId) || (def && def.id)] || [];
    let best = 0;
    for (const sp of defs) {
      if (sp.type === 'platform') {
        const x0 = sp.x - sp.w / 2, x1 = sp.x + sp.w / 2, z0 = sp.z - sp.d / 2, z1 = sp.z + sp.d / 2;
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) best = Math.max(best, sp.h);
        for (const rp of (sp.ramps || [])) {
          const rw = rp.width || 5, off = rp.off || 0, slope = rp.slope || 13.2, len = rp.len || (sp.h / Math.tan(THREE.MathUtils.degToRad(slope)));
          if (rp.side === 'S' || rp.side === 'N') {
            const sgn = rp.side === 'S' ? 1 : -1, zEdge = sgn > 0 ? z1 : z0, zOut = zEdge + sgn * len;
            if (Math.abs(x - (sp.x + off)) <= rw / 2 && (z - zEdge) * sgn >= 0 && (z - zOut) * sgn <= 0) best = Math.max(best, sp.h * clamp(1 - Math.abs(z - zEdge) / len, 0, 1));
          } else {
            const sgn = rp.side === 'E' ? 1 : -1, xEdge = sgn > 0 ? x1 : x0, xOut = xEdge + sgn * len;
            if (Math.abs(z - (sp.z + off)) <= rw / 2 && (x - xEdge) * sgn >= 0 && (x - xOut) * sgn <= 0) best = Math.max(best, sp.h * clamp(1 - Math.abs(x - xEdge) / len, 0, 1));
          }
        }
      } else if (sp.type === 'mesa') {
        const d = Math.hypot(x - sp.x, z - sp.z);
        for (const t of sp.tiers) if (d <= t.r) best = Math.max(best, t.h);
        for (const rp of (sp.ramps || [])) {
          const ti = rp.tier || 0, tier = sp.tiers[ti]; if (!tier) continue;
          const baseY = ti === 0 ? 0 : sp.tiers[ti - 1].h, topY = tier.h, slope = rp.slope || 14.5;
          const rIn = tier.r + 0.35, rOut = rIn + (topY - baseY) / Math.tan(THREE.MathUtils.degToRad(slope));
          const ang = THREE.MathUtils.degToRad(rp.angle || 0);
          const ux = Math.cos(ang), uz = Math.sin(ang);
          const along = (x - sp.x) * ux + (z - sp.z) * uz, side = Math.abs(-(x - sp.x) * uz + (z - sp.z) * ux);
          if (side <= (rp.width || 3.6) / 2 && along >= rIn && along <= rOut) best = Math.max(best, lerp(topY, baseY, clamp((along - rIn) / (rOut - rIn), 0, 1)));
        }
      } else if (sp.type === 'berm') {
        const yaw = sp.yaw || 0, ux = Math.cos(yaw), uz = Math.sin(yaw), nx = -uz, nz = ux;
        const along = (x - sp.x) * ux + (z - sp.z) * uz, side = Math.abs((x - sp.x) * nx + (z - sp.z) * nz);
        const hl = (sp.len || 18) / 2, hw = (sp.width || 7) / 2, h = sp.h || 1.5;
        if (Math.abs(along) <= hl && side <= hw) best = Math.max(best, h * clamp(1 - side / hw, 0, 1));
      }
    }
    return best;
  },
};

export default TerrainPro;
