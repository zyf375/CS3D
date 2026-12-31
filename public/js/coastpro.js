// v4.11 周边地标 2.0 —— 小岛五岬角地标 / 近岸离岛 / 远海岛屿群 / 海上设施（灯塔光束 · 旗帜飘动 · 风力机 · 货轮 · 钻井平台 · 浮标）
// 纯视觉 + 动画层（buildCoastPro），碰撞盒由 coastColliders() 在 map 构造期注册（保证进入 Rapier 静态世界）
import * as THREE from 'three';
import { dressMaterial } from './surfmaps.js';

const D2R = Math.PI / 180;
const PI = Math.PI;

export function coastLayout(ISLAND) {
  const capes = ISLAND.capes.map((c, i) => {
    const a = c.a * D2R, R = c.d + c.r - 44;
    return { i, name: c.name, a, x: Math.cos(a) * R, z: Math.sin(a) * R };
  });
  return { capes, islets: ISLAND.islets || [], water: ISLAND.water ?? -0.75 };
}

// 西南松林瞭望塔与楼梯的确定性参数（碰撞与外观共用）
const PINE_TOWER = { ox: 7, oz: -9, half: 2.2, topY: 7.2, legR: 0.22 };
const PINE_STEP = { n: 18, rise: 0.4, run: 0.45, halfW: 0.75 };
function pineStairs(cape) {
  const tx = cape.x + PINE_TOWER.ox, tz = cape.z + PINE_TOWER.oz;
  const x0 = tx - PINE_TOWER.half - PINE_STEP.n * PINE_STEP.run;     // 最低一级的起点
  const out = [];
  for (let k = 0; k < PINE_STEP.n; k++) {
    out.push({ k, x0: x0 + k * PINE_STEP.run, x1: x0 + (k + 1) * PINE_STEP.run, z0: tz - PINE_STEP.halfW, z1: tz + PINE_STEP.halfW, top: PINE_STEP.rise * (k + 1) });
  }
  return out;
}

// 返回给 map.addBox 的碰撞盒列表：[x0, z0, x1, z1, y0, y1]
export function coastColliders(ISLAND) {
  const L = coastLayout(ISLAND), out = [];
  const box = (cx, cz, sx, sz, y0, y1) => out.push([cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2, y0, y1]);
  // ① 东岬灯塔：基座 / 塔身 / 看守小屋
  { const c = L.capes[1];
    box(c.x, c.z, 10.4, 10.4, 0, 1.6); box(c.x, c.z, 5.0, 5.0, 1.6, 30);
    box(c.x + 10, c.z + 5, 8.2, 6.4, 0, 4.2); }
  // ② 北岬望海台：双层平台
  { const c = L.capes[0]; box(c.x, c.z, 21, 21, 0, 1.7); }
  // ③ 西岬观海亭：八角台基
  { const c = L.capes[4]; box(c.x, c.z, 14.2, 14.2, 0, 0.85); }
  // ④ 西南海角：瞭望塔四条腿 / 平台 / 楼梯
  { const c = L.capes[3], T = PINE_TOWER, tx = c.x + T.ox, tz = c.z + T.oz, h = T.half - 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(tx + sx * h, tz + sz * h, 0.5, 0.5, 0, T.topY);
    box(tx, tz, T.half * 2, T.half * 2, T.topY, T.topY + 0.28);
    for (const s of pineStairs(c)) box((s.x0 + s.x1) / 2, tz, s.x1 - s.x0, PINE_STEP.halfW * 2, 0, s.top); }
  // ⑤ 东南礁岬：海蚀柱 / 沉船 / 木栈桥
  { const c = L.capes[2];
    for (const [ox, oz, r, h] of [[-6, 3, 3.2, 11], [9, -5, 2.6, 8], [14, 9, 3.8, 15], [-14, 12, 2.4, 6], [3, 16, 2.0, 5]]) box(c.x + ox, c.z + oz, r * 1.5, r * 1.5, 0, h * 0.85);
    box(c.x - 10, c.z - 6, 9, 4, 0, 3.2);
    box(c.x + 2, c.z + 12, 2.6, 14, 0.5, 0.95); }
  return out;
}

/* ═══════════════════════════ 程序化贴图 ═══════════════════════════ */
function canvasTex(w, h, draw, repX = 1, repY = 1) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repX !== 1 || repY !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY); }
  return t;
}
function speckle(x, w, h, n, alpha, light = true) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * alpha * (light ? 1 : -1);
    x.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${Math.abs(a).toFixed(3)})`;
    x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

/* ═══════════════════════════ 主构建 ═══════════════════════════ */
export function buildCoastPro(map, scene, engine) {
  const ISLAND = map.islandDef || { capes: [], islets: [], water: -0.75 };
  const L = coastLayout(ISLAND), WY = L.water;
  const root = new THREE.Group(); root.name = 'coastpro';
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), sph: new THREE.SphereGeometry(1, 12, 10) };

  // 材质
  const stoneTex = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#8d8779'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const off = (r % 2) * 16; x.fillStyle = `hsl(38,12%,${44 + ((r * 7 + c * 13) % 12)}%)`;
      x.fillRect(c * 32 + off + 1, r * 16 + 1, 30, 14);
    }
    speckle(x, w, h, 500, 0.08); speckle(x, w, h, 300, 0.10, false);
  }, 2, 2);
  const MAT = {
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xc9c2b2, roughness: 0.96 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x5e5a52, roughness: 1, flatShading: true }),
    rock: new THREE.MeshStandardMaterial({ color: 0x4a4840, roughness: 1, flatShading: true }),
    rockWet: new THREE.MeshStandardMaterial({ color: 0x35322c, roughness: 0.75, flatShading: true }),
    white: new THREE.MeshStandardMaterial({ color: 0xe9e3d4, roughness: 0.8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb0332a, roughness: 0.72 }),
    redLacquer: new THREE.MeshStandardMaterial({ color: 0x9c2a1e, roughness: 0.55 }),
    roofTile: new THREE.MeshStandardMaterial({ color: 0x3d4a4f, roughness: 0.8 }),
    roofRust: new THREE.MeshStandardMaterial({ color: 0x7a3b2c, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6a4526, roughness: 0.88 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x3f2a17, roughness: 0.92 }),
    woodPale: new THREE.MeshStandardMaterial({ color: 0xa07a4a, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2b3139, roughness: 0.45, metalness: 0.8 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x6e4a33, roughness: 0.8, metalness: 0.45 }),
    glassLit: new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffd27a, emissiveIntensity: 1.5, roughness: 0.3 }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d2b36, roughness: 0.15, metalness: 0.4 }),
    beam: new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
    grass: new THREE.MeshStandardMaterial({ color: 0x4f6e44, roughness: 1, flatShading: true }),
    grassDark: new THREE.MeshStandardMaterial({ color: 0x39583a, roughness: 1, flatShading: true }),
    pine: new THREE.MeshStandardMaterial({ color: 0x2b5a3c, roughness: 0.9, flatShading: true }),
    pine2: new THREE.MeshStandardMaterial({ color: 0x386b46, roughness: 0.9, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x55402c, roughness: 0.95 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xc2b08a, roughness: 1 }),
    foam: new THREE.MeshBasicMaterial({ color: 0xcfe2f0, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    buoyRed: new THREE.MeshStandardMaterial({ color: 0xc23a2c, roughness: 0.6, emissive: 0x501008, emissiveIntensity: 0.6 }),
    buoyGreen: new THREE.MeshStandardMaterial({ color: 0x2f8a54, roughness: 0.6, emissive: 0x0a3a1c, emissiveIntensity: 0.6 }),
  };
  // v4.12 建模精修：给地标材质补上程序化微观表面（拉丝金属 / 木纹 / 灰泥 / 岩石 / 混凝土 / 车漆）
  { const D = (m, k, ns, map) => dressMaterial(m, k, { normalScale: ns, map });
    D(MAT.stone, 'concrete', 0.55, false); D(MAT.stoneDark, 'rock', 0.6, false);
    D(MAT.rock, 'rock', 0.65, true); D(MAT.rockWet, 'rock', 0.5, false);
    D(MAT.white, 'stucco', 0.3, true); D(MAT.red, 'stucco', 0.3, true); D(MAT.redLacquer, 'flake', 0.18, false);
    D(MAT.roofTile, 'rock', 0.6, true); D(MAT.roofRust, 'concrete', 0.5, true);
    D(MAT.wood, 'wood', 0.45, true); D(MAT.woodDark, 'wood', 0.45, true); D(MAT.woodPale, 'wood', 0.45, true);
    D(MAT.metal, 'brushed', 0.28, true); D(MAT.rust, 'concrete', 0.5, true);
    D(MAT.grass, 'rock', 0.5, false); D(MAT.grassDark, 'rock', 0.5, false);
    D(MAT.pine, 'rock', 0.4, false); D(MAT.pine2, 'rock', 0.4, false); D(MAT.trunk, 'wood', 0.4, true);
    D(MAT.sand, 'rock', 0.45, true);
  }
  const M = {
    add, G, MAT, root, scene, engine,
    // 高效实例化辅助
    inst(geo, mat, items, ox = 0, oz = 0) {   // items: [x,y,z, rx,ry,rz, sx,sy,sz]；ox/oz = 局部坐标系原点（世界偏移）
      const im = new THREE.InstancedMesh(geo, mat, items.length); const o = new THREE.Object3D();
      items.forEach((it, i) => { o.position.set(it[0] + ox, it[1], it[2] + oz); o.rotation.set(it[3] || 0, it[4] || 0, it[5] || 0); o.scale.set(it[6] ?? 1, it[7] ?? 1, it[8] ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; root.add(im); return im;   // 实例分布在整圈海岸，不能按单位几何包围球被视锥剔除
    },
  };
  const anim = {
    beams: [], flags: [], rotors: [], buoys: [], foams: [], flares: [], ships: [], smokes: [],
  };

  const cape = (i) => L.capes[i];

  /* ═══════════ ① 东岬灯塔 2.0（30m 红白塔 + 旋转光束 + 看守小屋 + 石墙院 + 灯窗） ═══════════ */
  {
    const c = cape(1), g = new THREE.Group(); g.position.set(c.x, 0, c.z); root.add(g);
    // 八角石基 + 台阶
    add(g, new THREE.CylinderGeometry(6.4, 7.0, 1.6, 8), MAT.stone, 0, 0.8, 0, 0, PI / 8, 0);
    for (let k = 0; k < 3; k++) add(g, G.box, MAT.stone, 0, 0.27 + k * 0.4, -7.4 + k * 0.5, 0, 0, 0, 3.2 - k * 0.2, 0.4, 0.9);
    // 塔身：6 段交替 白/红 的 Lathe 圆台（带风化贴图感）
    const rad = (y) => 3.15 - (y / 27) * 1.25;
    const bands = [[0, 6, MAT.white], [6, 10.5, MAT.red], [10.5, 17, MAT.white], [17, 20.5, MAT.red], [20.5, 27, MAT.white]];
    for (const [y0, y1, mat] of bands) {
      const pts = [[rad(y0) - 0.05, y0], [rad(y0 + 0.15), y0 + 0.15], [rad(y1), y1], [rad(y1) - 0.05, y1]];
      add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 18), mat, 0, 1.6, 0);
    }
    add(g, new THREE.CylinderGeometry(3.0, 3.25, 1.2, 18), MAT.stone, 0, 1.6 + 0.6, 0);
    // 门窗（贴塔身的深色小拱窗 + 发光），四面交替
    for (let lv = 0; lv < 4; lv++) {
      const y = 6.5 + lv * 6.4, r = rad(y) + 0.03;
      for (let s = 0; s < 4; s++) { const a = s * PI / 2 + (lv % 2) * PI / 4; add(g, G.box, lv === 1 ? MAT.glassLit : MAT.glassDark, Math.sin(a) * r, 1.6 + y, Math.cos(a) * r, 0, a, 0, 0.66, 1.15, 0.14); }
    }
    // 大门（朝岛内 -z 方向）
    add(g, G.box, MAT.woodDark, 0, 1.6 + 1.2, 3.05, 0.16, 0, 0, 1.3, 2.5, 0.25);
    add(g, new THREE.TorusGeometry(0.68, 0.09, 6, 12, PI), MAT.stone, 0, 1.6 + 2.45, 3.12, 0.16, 0, 0);
    // 外廊（gallery）：平台 + 栏杆 16 柱 + 扶手环
    const gy = 1.6 + 27;
    add(g, new THREE.CylinderGeometry(3.5, 2.5, 0.4, 20), MAT.stoneDark, 0, gy, 0);
    const posts = [];
    for (let k = 0; k < 18; k++) { const a = k / 18 * PI * 2; posts.push([Math.sin(a) * 3.3, gy + 0.85, Math.cos(a) * 3.3, 0, 0, 0, 0.09, 1.1, 0.09]); }
    M.inst(G.box, MAT.metal, posts);
    add(g, new THREE.TorusGeometry(3.3, 0.06, 6, 40), MAT.metal, 0, gy + 1.42, 0, PI / 2, 0, 0);
    add(g, new THREE.TorusGeometry(3.3, 0.04, 6, 40), MAT.metal, 0, gy + 1.0, 0, PI / 2, 0, 0);
    // 灯室：玻璃筒 + 8 根框柱 + 穹顶 + 顶针 + 暖光灯芯
    const ly = gy + 0.2;
    add(g, new THREE.CylinderGeometry(2.0, 2.0, 2.6, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.35, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide, emissive: 0xffe08a, emissiveIntensity: 0.55 }), 0, ly + 1.3, 0);
    const muls = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; muls.push([Math.sin(a) * 2.02, ly + 1.3, Math.cos(a) * 2.02, 0, 0, 0, 0.1, 2.62, 0.1]); }
    M.inst(G.box, MAT.metal, muls);
    add(g, new THREE.CylinderGeometry(2.25, 2.25, 0.16, 16), MAT.metal, 0, ly + 2.62, 0);
    add(g, new THREE.SphereGeometry(2.15, 16, 8, 0, PI * 2, 0, PI / 2), MAT.red, 0, ly + 2.68, 0, 0, 0, 0, 1, 0.62, 1);
    add(g, new THREE.ConeGeometry(0.22, 1.2, 8), MAT.metal, 0, ly + 4.2, 0);
    add(g, new THREE.SphereGeometry(0.34, 10, 8), MAT.glassLit, 0, ly + 4.7, 0);
    const lampCore = add(g, new THREE.SphereGeometry(0.85, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff0b8, toneMapped: false, fog: false }), 0, ly + 1.35, 0);
    lampCore.castShadow = false;
    // 旋转光束（两条反向锥体，加法混合）
    const beamPivot = new THREE.Group(); beamPivot.position.set(0, ly + 1.35, 0); g.add(beamPivot);
    for (const s of [1, -1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(13, 150, 14, 1, true), MAT.beam);
      cone.rotation.z = s * PI / 2; cone.position.x = s * 76; cone.renderOrder = 5; cone.castShadow = false; beamPivot.add(cone);
    }
    anim.beams.push({ g: beamPivot, speed: 0.55, world: new THREE.Vector3(c.x, 0, c.z) });
    // 看守小屋（红瓦坡顶 + 烟囱 + 暖光窗 + 门）
    const hg = new THREE.Group(); hg.position.set(10, 0, 5); hg.rotation.y = -0.35; g.add(hg);
    add(hg, G.box, MAT.white, 0, 2.0, 0, 0, 0, 0, 7.2, 4.0, 5.4);
    add(hg, new THREE.CylinderGeometry(0.01, 5.1, 2.2, 4), MAT.roofRust, 0, 5.05, 0, 0, PI / 4, 0, 1.02, 1, 0.78);
    add(hg, G.box, MAT.stone, 2.2, 5.7, 0.7, 0, 0, 0, 0.65, 2.4, 0.65);
    add(hg, G.box, MAT.woodDark, -2.0, 1.25, 2.74, 0, 0, 0, 1.15, 2.3, 0.12);
    for (const wx of [-0.2, 1.6]) for (const wz of [2.72, -2.72]) add(hg, G.box, MAT.glassLit, wx, 2.35, wz, 0, 0, 0, 0.95, 1.05, 0.1);
    // 石墙院（留口）
    for (let k = 0; k < 16; k++) {
      const a0 = k / 16 * PI * 2; if (Math.abs(a0 - PI * 1.5) < 0.35 || (a0 > 4.9 && a0 < 5.9)) continue;
      const wx = Math.sin(a0) * 12.5, wz = Math.cos(a0) * 12.5;
      add(g, G.box, MAT.stone, wx, 0.55, wz, 0, a0, 0, 0.42, 1.1, 5.2);
    }
  }

  /* ═══════════ ② 北岬望海台 2.0（双层圆台 + 罗盘镶嵌 + 飘动大旗 + 投币望远镜 + 导览牌 + 崖边礁石） ═══════════ */
  {
    const c = cape(0), g = new THREE.Group(); g.position.set(c.x, 0, c.z); root.add(g);
    add(g, new THREE.CylinderGeometry(11.5, 12.3, 1.0, 28), MAT.stone, 0, 0.5, 0);
    add(g, new THREE.CylinderGeometry(8.6, 9.0, 0.7, 28), MAT.stone, 0, 1.35, 0);
    // 罗盘马赛克
    const compassTex = canvasTex(256, 256, (x, w, h) => {
      x.fillStyle = '#242a33'; x.fillRect(0, 0, w, h);
      x.translate(128, 128);
      x.strokeStyle = '#e8c96a'; x.lineWidth = 3;
      for (let r = 30; r <= 118; r += 29) { x.beginPath(); x.arc(0, 0, r, 0, PI * 2); x.stroke(); }
      for (let k = 0; k < 16; k++) { x.save(); x.rotate(k * PI / 8); x.beginPath(); x.moveTo(0, -r0(k)); x.lineTo(k % 4 === 0 ? 11 : 6, 0); x.lineTo(0, r0(k)); x.lineTo(k % 4 === 0 ? -11 : -6, 0); x.closePath(); x.fillStyle = k % 4 === 0 ? (k % 8 === 0 ? '#d9483b' : '#e8c96a') : '#8fa3b8'; x.fill(); x.restore(); }
      function r0(k) { return k % 4 === 0 ? 112 : 70; }
      x.fillStyle = '#e8e2d4'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('N', 0, -104);
    });
    const rose = new THREE.Mesh(new THREE.CircleGeometry(6.2, 40), new THREE.MeshStandardMaterial({ map: compassTex, roughness: 0.6 }));
    rose.rotation.x = -PI / 2; rose.rotation.z = c.a + PI; rose.position.y = 1.705; g.add(rose);
    // 栏杆：26 柱 + 双环扶手
    const posts = [];
    for (let k = 0; k < 28; k++) { const a = k / 28 * PI * 2; posts.push([Math.sin(a) * 11.1, 1.55, Math.cos(a) * 11.1, 0, 0, 0, 0.1, 1.15, 0.1]); }
    M.inst(G.box, MAT.metal, posts);
    add(g, new THREE.TorusGeometry(11.1, 0.07, 6, 56), MAT.metal, 0, 2.1, 0, PI / 2, 0, 0);
    add(g, new THREE.TorusGeometry(11.1, 0.04, 6, 56), MAT.metal, 0, 1.5, 0, PI / 2, 0, 0);
    // 旗杆 + 飘动旗帜（顶点动画）
    add(g, new THREE.CylinderGeometry(0.1, 0.16, 13, 8), MAT.metal, 0, 7.4, 0);
    add(g, new THREE.SphereGeometry(0.22, 10, 8), MAT.glassLit, 0, 14.0, 0);
    const flagGeo = new THREE.PlaneGeometry(3.4, 2.0, 14, 6);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xc23a2c, roughness: 0.8, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagGeo, flagMat); flag.position.set(1.75, 12.1, 0); g.add(flag);
    anim.flags.push({ geo: flagGeo, base: flagGeo.attributes.position.array.slice(), phase: c.x * 0.01 });
    // 投币望远镜 ×2
    for (const [ox, oz, ry] of [[-7.6, 7.6, -0.6], [7.6, -7.6, 2.4]]) {
      const tg = new THREE.Group(); tg.position.set(ox, 1.7, oz); tg.rotation.y = ry; g.add(tg);
      add(tg, new THREE.CylinderGeometry(0.14, 0.24, 1.15, 10), MAT.metal, 0, 0.58, 0);
      add(tg, new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10), MAT.red, 0, 1.32, 0.05, 1.05, 0, 0);
      add(tg, new THREE.CylinderGeometry(0.09, 0.13, 0.55, 10), MAT.metal, 0, 1.36, -0.32, 1.15, 0, 0);
      add(tg, new THREE.CylinderGeometry(0.12, 0.1, 0.1, 10), MAT.glassLit, 0, 1.58, -0.55, 1.15, 0, 0);
    }
    // 导览牌「北岬望海台」
    const signTex = canvasTex(512, 256, (x, w, h) => {
      x.fillStyle = '#17323f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3ee6ff'; x.lineWidth = 10; x.strokeRect(8, 8, w - 16, h - 16);
      x.fillStyle = '#e9f6ff'; x.textAlign = 'center'; x.font = 'bold 66px "Microsoft YaHei", sans-serif'; x.fillText('北岬望海台', w / 2, 104);
      x.fillStyle = '#7fd8ff'; x.font = 'bold 28px sans-serif'; x.fillText('NORTH CAPE · OVERLOOK', w / 2, 160);
      x.fillStyle = '#e8c96a'; x.font = '24px "Microsoft YaHei", sans-serif'; x.fillText('海拔 18m · 环岛木栈道由此起始', w / 2, 208);
    });
    const sb = new THREE.Group(); sb.position.set(8.8, 1.7, 7.2); sb.rotation.y = -0.78; g.add(sb);
    add(sb, G.box, MAT.metal, -0.85, 0.85, 0, 0, 0, 0, 0.1, 1.9, 0.1); add(sb, G.box, MAT.metal, 0.85, 0.85, 0, 0, 0, 0, 0.1, 1.9, 0.1);
    const board = add(sb, new THREE.BoxGeometry(2.5, 1.3, 0.08), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5, emissive: 0x0d2733, emissiveIntensity: 0.6 }), 0, 1.9, 0);
    // 崖边礁石裙
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2 + 0.3, r = 15.6 + (k % 3) * 2.0; add(g, new THREE.DodecahedronGeometry(1.8 + (k % 3) * 0.7, 0), MAT.stoneDark, Math.sin(a) * r, -1.1 - (k % 2) * 0.7, Math.cos(a) * r, k, k * 2, 0, 1.3, 0.75, 1); }
  }

  /* ═══════════ ③ 西岬观海亭 2.0（八角重檐亭 · 翘角 · 红柱 · 灯笼 · 匾额） ═══════════ */
  {
    const c = cape(4), g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = -c.a + PI; root.add(g);
    add(g, new THREE.CylinderGeometry(7.2, 7.6, 0.75, 8), MAT.stone, 0, 0.375, 0);
    add(g, new THREE.CylinderGeometry(6.4, 6.6, 0.12, 8), MAT.stoneDark, 0, 0.79, 0);
    // 台阶（四面各 3 级）
    for (let s = 0; s < 4; s++) { const a = s * PI / 2; for (let k = 0; k < 3; k++) add(g, G.box, MAT.stone, Math.sin(a) * (8.0 + k * 0.5), 0.75 - (k + 1) * 0.24, Math.cos(a) * (8.0 + k * 0.5), 0, a, 0, 2.2, 0.24, 0.52); }
    // 8 根红柱 + 柱础 + 梁环
    const R = 5.0, H = 3.7;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2, px = Math.sin(a) * R, pz = Math.cos(a) * R;
      add(g, new THREE.CylinderGeometry(0.42, 0.5, 0.35, 10), MAT.stone, px, 0.95, pz);
      add(g, new THREE.CylinderGeometry(0.21, 0.25, H, 10), MAT.redLacquer, px, 0.85 + H / 2, pz);
      const a2 = (k + 1) / 8 * PI * 2, qx = Math.sin(a2) * R, qz = Math.cos(a2) * R;
      const mx = (px + qx) / 2, mz = (pz + qz) / 2, len = Math.hypot(qx - px, qz - pz), ry = Math.atan2(qx - px, qz - pz);
      add(g, G.box, MAT.redLacquer, mx, 0.85 + H - 0.18, mz, 0, ry, 0, 0.24, 0.36, len + 0.3);       // 额枋
      add(g, G.box, MAT.woodPale, mx, 0.85 + H - 0.55, mz, 0, ry, 0, 0.14, 0.2, len + 0.1);           // 花格枋
      add(g, G.box, MAT.stoneDark, mx, 0.85 + H - 0.02, mz, 0, ry, 0, 0.32, 0.12, len + 0.4);         // 檐椽
    }
    // 下层屋檐（八角攒尖 + 8 翘角）
    const eave1Y = 0.85 + H + 0.25;
    add(g, new THREE.ConeGeometry(8.2, 1.55, 8, 1, false), MAT.roofTile, 0, eave1Y + 0.45, 0, 0, PI / 8, 0);
    add(g, new THREE.CylinderGeometry(4.9, 5.2, 0.5, 8, 1, true), MAT.woodDark, 0, eave1Y + 0.9, 0, 0, PI / 8, 0).material = new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.85, side: THREE.DoubleSide });
    // 上层小檐 + 宝顶
    add(g, G.box, MAT.redLacquer, 0, eave1Y + 1.1, 0, 0, 0, 0, 4.4, 0.5, 4.4);
    add(g, new THREE.ConeGeometry(5.0, 1.5, 8), MAT.roofTile, 0, eave1Y + 2.05, 0, 0, PI / 8, 0);
    add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8), MAT.metal, 0, eave1Y + 2.9, 0);
    add(g, new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc9a13c, roughness: 0.35, metalness: 0.85 }), 0, eave1Y + 3.35, 0);
    add(g, new THREE.ConeGeometry(0.2, 0.9, 8), MAT.metal, 0, eave1Y + 4.0, 0);
    // 匾额「观海亭」
    const plaTex = canvasTex(512, 160, (x, w, h) => {
      x.fillStyle = '#22140c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a13c'; x.lineWidth = 10; x.strokeRect(8, 8, w - 16, h - 16);
      x.fillStyle = '#f0d27a'; x.font = 'bold 96px "KaiTi", "Microsoft YaHei", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('观 海 亭', w / 2, h / 2 + 4);
    });
    add(g, new THREE.BoxGeometry(2.6, 0.85, 0.1), new THREE.MeshStandardMaterial({ map: plaTex, roughness: 0.5, emissive: 0x2a1c08, emissiveIntensity: 0.5 }), 0, 0.85 + H - 0.05, R + 0.18);
    // 悬挂灯笼 ×4（暖光灯球 + 红罩）
    for (let k = 0; k < 4; k++) {
      const a = (k * 2 + 1) / 8 * PI * 2, r = 3.6, lx = Math.sin(a) * r, lz = Math.cos(a) * r, ly2 = eave1Y - 0.55;
      add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), MAT.metal, lx, ly2 + 0.45, lz);
      add(g, new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8402e, emissive: 0xff8a3c, emissiveIntensity: 2.2, roughness: 0.6 }), lx, ly2, lz, 0, 0, 0, 1, 0.85, 1).castShadow = false;
    }
    // 亭内石桌石凳
    add(g, new THREE.CylinderGeometry(0.85, 0.95, 0.78, 12), MAT.stone, 0, 0.85 + 0.39, 0);
    for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + PI / 4; add(g, new THREE.CylinderGeometry(0.34, 0.38, 0.46, 8), MAT.stone, Math.sin(a) * 1.7, 0.85 + 0.23, Math.cos(a) * 1.7); }
  }

  /* ═══════════ ④ 西南海角松林 2.0（30 棵松树 Instanced + 18 级木梯瞭望塔 + 营地营火 + 土路） ═══════════ */
  {
    const c = cape(3), g = new THREE.Group(); g.position.set(c.x, 0, c.z); root.add(g);
    // 土丘
    add(g, new THREE.CylinderGeometry(15.5, 20.5, 2.4, 24), MAT.grass, 0, 1.0, 0, 0, 0, 0, 1, 1, 1);
    // 松树：三色三层锥 + 树干，全部实例化
    let seed = 1337; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const trunks = [], c1 = [], c2 = [], c3 = [];
    for (let i = 0; i < 34; i++) {
      const a = rnd() * PI * 2, rr = 4 + rnd() * 14, tx = Math.sin(a) * rr, tz = Math.cos(a) * rr;
      if (Math.abs(tx - PINE_TOWER.ox) < 3.2 && Math.abs(tz - PINE_TOWER.oz) < 3.2) continue;
      const h = 4.5 + rnd() * 4.5, baseY = 1.0 + Math.max(0, 1 - rr / 20) * 1.2;
      trunks.push([tx, baseY + h * 0.25, tz, 0, 0, 0, h * 0.045, h * 0.5, h * 0.045]);
      c1.push([tx, baseY + h * 0.48, tz, 0, rnd() * 3, 0, h * 0.30, h * 0.46, h * 0.30]);
      c2.push([tx, baseY + h * 0.72, tz, 0, rnd() * 3, 0, h * 0.23, h * 0.40, h * 0.23]);
      c3.push([tx, baseY + h * 0.95, tz, 0, rnd() * 3, 0, h * 0.15, h * 0.34, h * 0.15]);
    }
    M.inst(new THREE.CylinderGeometry(1, 1.2, 1, 6), MAT.trunk, trunks, c.x, c.z);
    M.inst(new THREE.ConeGeometry(1, 1, 8), MAT.pine, c1, c.x, c.z);
    M.inst(new THREE.ConeGeometry(1, 1, 8), MAT.pine2, c2, c.x, c.z);
    M.inst(new THREE.ConeGeometry(1, 1, 8), MAT.pine, c3, c.x, c.z);
    // 瞭望塔（与 coastColliders 参数一致）
    const T = PINE_TOWER, tower = new THREE.Group(); tower.position.set(T.ox, 0, T.oz); g.add(tower);
    const hh = T.half - 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      add(tower, G.box, MAT.woodDark, sx * hh, T.topY / 2, sz * hh, 0, 0, sx * -0.065, 0.26, T.topY + 0.9, 0.26);
    }
    for (const y of [1.6, 3.4, 5.2]) {      // 交叉斜撑
      for (let s = 0; s < 4; s++) {
        const a = s * PI / 2, px = Math.sin(a) * hh, pz = Math.cos(a) * hh;
        add(tower, G.box, MAT.wood, px, y, pz, 0, a, 0, 0.12, 0.12, hh * 2.1).rotation.z = 0.55 * (s % 2 ? 1 : -1);
      }
    }
    add(tower, G.box, MAT.woodPale, 0, T.topY + 0.12, 0, 0, 0, 0, T.half * 2, 0.24, T.half * 2);
    for (let s = 0; s < 4; s++) {      // 平台栏杆
      const a = s * PI / 2, px = Math.sin(a) * (T.half - 0.1), pz = Math.cos(a) * (T.half - 0.1);
      add(tower, G.box, MAT.wood, px, T.topY + 0.75, pz, 0, a, 0, 0.09, 0.09, T.half * 2);
      add(tower, G.box, MAT.wood, px, T.topY + 0.45, pz, 0, a, 0, 0.07, 0.07, T.half * 2);
    }
    add(tower, new THREE.ConeGeometry(T.half * 1.55, 1.6, 4), MAT.roofRust, 0, T.topY + 3.1, 0, 0, PI / 4, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(tower, G.box, MAT.woodDark, sx * (T.half - 0.15), T.topY + 1.65, sz * (T.half - 0.15), 0, 0, 0, 0.12, 1.8, 0.12);
    const stairs = pineStairs(c);
    for (const s of stairs) {      // 台阶（每级 0.4m，可自动走上）
      const cx = (s.x0 + s.x1) / 2;
      add(tower, G.box, MAT.woodPale, cx - c.x, s.top - 0.06, 0, 0, 0, 0, s.x1 - s.x0 - 0.02, 0.12, 1.5);
      add(tower, G.box, MAT.woodDark, cx - c.x, s.top / 2 - 0.06, 0.62, 0, 0, 0, 0.1, s.top, 0.1);
      add(tower, G.box, MAT.woodDark, cx - c.x, s.top / 2 - 0.06, -0.62, 0, 0, 0, 0.1, s.top, 0.1);
    }
    add(tower, G.box, MAT.wood, (stairs[0].x0 - c.x) - 0.1, 3.4, 0, 0, 0, 0.62, 0.12, 0.12, 7.8);     // 楼梯扶手斜梁
    // 营地：石圈营火 + 原木凳 + 帐篷
    const camp = new THREE.Group(); camp.position.set(-7, 0, 7); g.add(camp);
    for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; add(camp, new THREE.DodecahedronGeometry(0.28, 0), MAT.stoneDark, Math.cos(a) * 0.85, 0.18, Math.sin(a) * 0.85); }
    for (let k = 0; k < 4; k++) add(camp, new THREE.CylinderGeometry(0.09, 0.09, 1.0, 6), MAT.woodDark, (k - 1.5) * 0.12, 0.24, 0, 0, k * 0.5, 1.15);
    const ember = add(camp, new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff5a14, emissiveIntensity: 2.6, roughness: 0.8 }), 0, 0.18, 0, 0, 0, 0, 1, 0.55, 1);
    anim.flares.push({ m: ember, base: 2.6, sp: 9, seed: 1.3 });
    for (const [ox, oz, ry] of [[1.9, 0.5, 0.5], [-1.8, -0.7, 2.2]]) add(camp, new THREE.CylinderGeometry(0.22, 0.26, 1.6, 8), MAT.trunk, ox, 0.26, oz, PI / 2, ry, 0);
    const tent = new THREE.Group(); tent.position.set(-4.5, 0, -6); tent.rotation.y = 0.6; g.add(tent);
    add(tent, new THREE.CylinderGeometry(0.02, 1.8, 2.1, 4), new THREE.MeshStandardMaterial({ color: 0x3c6e58, roughness: 0.9 }), 0, 1.05, 0, 0, PI / 4, 0, 1.25, 1, 1.55);
    add(tent, G.box, MAT.woodDark, 0, 0.06, 0, 0, 0, 0, 2.5, 0.1, 3.1);
    // 土路（沿地面从塔底延伸到营地的深色路段）
    for (let k = 0; k < 8; k++) { const t = k / 7, px = -3 + t * -6, pz = 1 + t * 5; add(g, G.box, MAT.sand, px, 0.22, pz, 0, 0.6, 0, 2.0, 0.06, 1.2); }
  }

  /* ═══════════ ⑤ 东南礁岬 2.0（海蚀柱群 + 海蚀拱门 + 沉船 + 木栈桥 + 小艇 + 浪花环） ═══════════ */
  {
    const c = cape(2), g = new THREE.Group(); g.position.set(c.x, WY, c.z); root.add(g);
    // 海蚀柱（顶窄底宽 + 一层顶石）
    for (const [ox, oz, r, h] of [[-6, 3, 3.2, 11], [9, -5, 2.6, 8], [14, 9, 3.8, 15], [-14, 12, 2.4, 6], [3, 16, 2.0, 5], [-2, 24, 1.6, 4]]) {
      add(g, new THREE.CylinderGeometry(r * 0.55, r * 1.15, h, 7), MAT.rockWet, ox, h / 2 - 0.5, oz, 0, ox * 0.7, 0);
      add(g, new THREE.DodecahedronGeometry(r * 0.75, 0), MAT.rock, ox + 0.3, h - 0.4, oz, ox, oz, 0, 1.1, 0.6, 1);
      const foam = add(g, new THREE.TorusGeometry(r * 1.45, 0.32, 6, 20), MAT.foam, ox, 0.35, oz, PI / 2, 0, 0);
      anim.foams.push({ m: foam, base: 0.34, sp: 0.9 + (ox % 3) * 0.2, seed: ox });
    }
    // 海蚀拱门（半环拱跨在两块礁石之间）
    const arch = new THREE.Group(); arch.position.set(16, 0, -14); arch.rotation.y = 0.5; g.add(arch);
    add(arch, new THREE.TorusGeometry(5.2, 1.35, 8, 18, PI), MAT.rockWet, 0, 0.2, 0, 0, 0, 0);
    add(arch, new THREE.DodecahedronGeometry(2.4, 0), MAT.rock, -5.4, 0.4, 0, 1, 2, 0, 1, 1.2, 1);
    add(arch, new THREE.DodecahedronGeometry(2.4, 0), MAT.rock, 5.4, 0.4, 0, 2, 1, 0, 1, 1.2, 1);
    // 沉船残骸（倾斜的木质船肋 + 断桅 + 破帆）
    const wreck = new THREE.Group(); wreck.position.set(-10, 0.2, -6); wreck.rotation.set(0.16, 0.7, -0.24); g.add(wreck);
    add(wreck, new THREE.CylinderGeometry(2.2, 0.6, 11, 8, 1, true, 0, PI), MAT.woodDark, 0, 1.5, 0, 0, 0, PI / 2, 1, 1, 0.62)
      .material = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.95, side: THREE.DoubleSide });
    for (let k = 0; k < 6; k++) { const zz = -4 + k * 1.6; add(wreck, new THREE.TorusGeometry(2.0 - Math.abs(k - 2.5) * 0.22, 0.1, 5, 12, PI), MAT.wood, 0, 1.7, zz, 0, PI / 2, 0); }
    add(wreck, G.box, MAT.woodDark, 0, 0.35, 0, 0, 0, 0, 3.4, 0.16, 10.4);
    add(wreck, new THREE.CylinderGeometry(0.14, 0.2, 8.5, 8), MAT.woodDark, 1.2, 4.6, -1.5, 0.3, 0, 0.42);
    add(wreck, new THREE.CylinderGeometry(0.09, 0.09, 4.2, 6), MAT.wood, 2.6, 5.6, -1.5, 0, 0, 0.9);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2, 5, 4), new THREE.MeshStandardMaterial({ color: 0xcfc5aa, roughness: 1, side: THREE.DoubleSide }));
    sail.position.set(3.5, 5.0, -1.45); sail.rotation.y = PI / 2; sail.rotation.z = -0.25; wreck.add(sail);
    anim.flags.push({ geo: sail.geometry, base: sail.geometry.attributes.position.array.slice(), phase: 2.1 });
    // 木栈桥（沿 +z 方向，与 collider 对齐）
    const jet = new THREE.Group(); jet.position.set(2, 0, 0); g.add(jet);
    for (let k = 0; k < 28; k++) add(jet, G.box, k % 2 ? MAT.wood : MAT.woodPale, 0, 0.92 - WY, 5 + k * 0.5, 0, 0, 0, 2.4, 0.1, 0.46);
    const piles = [];
    for (let k = 0; k < 6; k++) for (const sx of [-1, 1]) piles.push([sx * 1.1, 0.35, 5.4 + k * 2.5, 0, 0, 0, 0.18, 2.6, 0.18]);
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), MAT.woodDark, piles.length); const o = new THREE.Object3D();
    piles.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.scale.set(p[6], p[7], p[8]); o.rotation.set(0, 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; jet.add(im);
    // 小艇系在栈桥旁
    const boat = new THREE.Group(); boat.position.set(-2.6, 0.7 - WY, 15); boat.rotation.y = 0.2; jet.add(boat);
    add(boat, new THREE.SphereGeometry(1, 12, 8, 0, PI * 2, PI / 2, PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, 0.75, 0.5, 1.8);
    add(boat, G.box, MAT.wood, 0, 0.24, 0, 0, 0, 0, 1.15, 0.08, 0.34);
    anim.buoys.push({ g: boat, y0: boat.position.y, phase: 1.2, amp: 0.07 });
    // 潮汐警示牌
    add(g, new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), MAT.metal, -4, 1.1, -10);
    const warnTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#e8b71e'; x.fillRect(0, 0, w, h); x.fillStyle = '#15161a'; x.beginPath(); x.moveTo(128, 26); x.lineTo(226, 208); x.lineTo(30, 208); x.closePath(); x.fill(); x.fillStyle = '#e8b71e'; x.fillRect(120, 84, 16, 74); x.fillRect(120, 170, 16, 16); });
    add(g, new THREE.CircleGeometry(0.62, 3), new THREE.MeshStandardMaterial({ map: warnTex, roughness: 0.6, side: THREE.DoubleSide }), -4, 2.5, -10, 0, 0, 0);
  }

  /* ═══════════ ⑥ 近岸离岛 2.0（4 座各具特色 + 浪花环） ═══════════ */
  {
    const feats = ['ruin', 'chapel', 'arch', 'cairn'];
    L.islets.forEach(([ix, iz, ir], idx) => {
      const g = new THREE.Group(); g.position.set(ix, WY, iz); root.add(g);
      add(g, new THREE.CylinderGeometry(ir * 1.06, ir * 1.5, 15, 11), MAT.rockWet, 0, 1.0, 0, 0, ix * 0.01, 0);
      add(g, new THREE.CylinderGeometry(ir * 0.84, ir * 1.04, 2.4, 11), MAT.grass, 0, 8.0, 0);
      const foam = add(g, new THREE.TorusGeometry(ir * 1.62, 0.55, 6, 28), MAT.foam, 0, 0.3, 0, PI / 2, 0, 0);
      anim.foams.push({ m: foam, base: 0.36, sp: 0.7 + idx * 0.15, seed: idx * 2.1 });
      const topY = 9.2;
      // 岛上树木（3~6 棵）
      const nt = 3 + (idx % 3) * 2, tr = [], cs = [];
      let sd = 91 + idx * 37; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let k = 0; k < nt; k++) { const a = rnd() * PI * 2, r = rnd() * ir * 0.62; const px = Math.cos(a) * r, pz = Math.sin(a) * r, h = 6 + rnd() * 5; tr.push([px, topY + h * 0.25, pz, 0, 0, 0, 0.45, h * 0.5, 0.45]); cs.push([px, topY + h * 0.72, pz, 0, rnd() * 3, 0, h * 0.32, h * 0.6, h * 0.32]); }
      M.inst(new THREE.CylinderGeometry(1, 1.2, 1, 6), MAT.trunk, tr, ix, iz); M.inst(new THREE.ConeGeometry(1, 1, 7), idx % 2 ? MAT.pine : MAT.pine2, cs, ix, iz);
      if (feats[idx] === 'ruin') {         // 灯塔废墟 + 信标
        for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2, rr = 2.6; if (k === 1 || k === 5) continue; add(g, G.box, MAT.stone, Math.cos(a) * rr, topY + 2.6 + (k % 3) * 0.7, Math.sin(a) * rr, 0, -a, 0, 0.8, 5.2 + (k % 3) * 1.4, 0.6); }
        add(g, new THREE.CylinderGeometry(0.08, 0.1, 9, 6), MAT.metal, 0, topY + 4.5, 0);
        const b = add(g, new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a4a, toneMapped: false, fog: false }), 0, topY + 9.2, 0); b.castShadow = false;
        anim.flares.push({ m: b, base: 1.0, sp: 2.4, seed: 0.7, blink: true });
      } else if (feats[idx] === 'chapel') { // 白墙红顶小教堂 + 小码头
        const ch = new THREE.Group(); ch.position.set(ir * 0.1, topY, -ir * 0.05); ch.rotation.y = 0.4; g.add(ch);
        add(ch, G.box, MAT.white, 0, 2.2, 0, 0, 0, 0, 4.4, 4.4, 6.6);
        add(ch, new THREE.CylinderGeometry(0.02, 3.4, 1.9, 4), MAT.roofRust, 0, 5.35, 0, 0, PI / 4, 0, 0.95, 1, 1.4);
        add(ch, G.box, MAT.white, 0, 5.8, -3.6, 0, 0, 0, 1.2, 4.2, 1.2);
        add(ch, new THREE.ConeGeometry(1, 1.5, 4), MAT.roofRust, 0, 8.5, -3.6, 0, PI / 4, 0);
        for (const wz of [-1, 1.8]) add(ch, G.box, MAT.glassLit, 0.0, 2.6, wz, 0, 0, 0, 4.5, 0.95, 0.9);
        add(g, G.box, MAT.woodPale, ir * 0.4, 7.6 - WY, ir * 0.9, 0, 0.4, 0, 1.8, 0.14, 10);
      } else if (feats[idx] === 'arch') { // 海蚀拱门 + 巢杆
        const a = new THREE.Group(); a.position.set(0, topY - 1, 0); a.rotation.y = 0.7; g.add(a);
        add(a, new THREE.TorusGeometry(4.2, 1.1, 8, 16, PI), MAT.rockWet, 0, 0, 0);
        add(a, new THREE.DodecahedronGeometry(1.9, 0), MAT.rock, -4.4, 0.2, 0, 1, 1, 0, 1, 1.2, 1);
        add(a, new THREE.DodecahedronGeometry(1.9, 0), MAT.rock, 4.4, 0.2, 0, 2, 1, 0, 1, 1.2, 1);
        for (const [px, pz] of [[-3, 4], [2, -4]]) { add(g, new THREE.CylinderGeometry(0.06, 0.09, 3.4, 6), MAT.woodDark, px, topY + 1.7, pz); add(g, G.box, MAT.wood, px, topY + 3.1, pz, 0, 0.5, 0, 1.1, 0.08, 0.08); }
      } else {                            // 石堆玛尼堆 + 小旗 + 小木屋
        for (let k = 0; k < 5; k++) add(g, new THREE.DodecahedronGeometry(1.1 - k * 0.16, 0), MAT.stoneDark, 0, topY + 0.5 + k * 0.62, 0, k, k * 2, 0, 1.1, 0.62, 1);
        add(g, new THREE.CylinderGeometry(0.05, 0.07, 4.4, 6), MAT.wood, 0, topY + 4.2, 0);
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5, 6, 2), new THREE.MeshStandardMaterial({ color: 0x3e7fd6, roughness: 0.8, side: THREE.DoubleSide }));
        fl.position.set(0.72, topY + 5.9, 0); g.add(fl); anim.flags.push({ geo: fl.geometry, base: fl.geometry.attributes.position.array.slice(), phase: 0.9 });
        add(g, G.box, MAT.woodDark, ir * 0.35, topY + 1.3, -ir * 0.2, 0, 0.5, 0, 3.2, 2.6, 2.6);
        add(g, new THREE.CylinderGeometry(0.02, 2.5, 1.3, 4), MAT.roofRust, ir * 0.35, topY + 3.25, -ir * 0.2, 0, 0.5 + PI / 4, 0, 1, 1, 0.9);
      }
    });
  }

  /* ═══════════ ⑦ 远海岛屿群 2.0（灯塔 / 火山 / 工业冷却塔 / 远城天际线 / 风电场 / 拱门岛 + 钻井平台 + 货轮 + 浮标） ═══════════ */
  {
    const isles = [[760, -560, 60], [-840, -300, 80], [-720, 700, 50], [860, 600, 66], [200, 960, 76], [-200, -930, 56], [1010, -90, 44], [-1060, 240, 48]];
    const kinds = ['lighthouse', 'volcano', 'ridge', 'industry', 'city', 'windfarm', 'beacon', 'arch'];
    const farG = new THREE.Group(); farG.name = 'far-isles'; root.add(farG);
    const rockFar = new THREE.MeshStandardMaterial({ color: 0x3a3b40, roughness: 1, flatShading: true }); dressMaterial(rockFar, 'rock', { normalScale: 0.7, map: false });
    const hillFar = new THREE.MeshStandardMaterial({ color: 0x2e3a34, roughness: 1, flatShading: true }); dressMaterial(hillFar, 'rock', { normalScale: 0.6, map: false });
    const darkFar = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.85 });
    const winFar = new THREE.MeshStandardMaterial({ color: 0x1a1d24, emissive: 0x7fd8ff, emissiveIntensity: 1.2, roughness: 0.4 });
    const winWarm = new THREE.MeshStandardMaterial({ color: 0x241c14, emissive: 0xffc46a, emissiveIntensity: 1.3, roughness: 0.4 });
    isles.forEach(([ix, iz, r], i) => {
      const g = new THREE.Group(); g.position.set(ix, WY, iz); farG.add(g);
      const kind = kinds[i];
      // 岩基底 + 主山体
      add(g, new THREE.CylinderGeometry(r, r * 1.32, 26, 10), rockFar, 0, 3, 0, 0, i * 1.1, 0);
      if (kind === 'volcano') {
        add(g, new THREE.CylinderGeometry(r * 0.2, r * 0.72, 52, 12), hillFar, 0, 40, 0);
        const crater = add(g, new THREE.CylinderGeometry(r * 0.24, r * 0.2, 3, 12), new THREE.MeshStandardMaterial({ color: 0x1a1410, emissive: 0xff5a1e, emissiveIntensity: 2.4, roughness: 0.9 }), 0, 65, 0);
        const smoke = add(g, new THREE.ConeGeometry(8, 34, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x5a5560, transparent: true, opacity: 0.28, depthWrite: false }), 0, 84, 0);
        anim.smokes.push({ m: smoke, y0: 84, h: 34 });
        anim.flares.push({ m: crater, base: 2.4, sp: 1.8, seed: 0.4 });
      } else if (kind === 'ridge') {
        add(g, new THREE.ConeGeometry(r * 0.62, 46, 7), hillFar, -r * 0.2, 34, 0);
        add(g, new THREE.ConeGeometry(r * 0.5, 36, 7), hillFar, r * 0.3, 30, -r * 0.15);
        add(g, G.box, darkFar, 0, 62, 0, 0, 0.4, 0, 1.2, 0.4, 1.2);
      } else if (kind === 'industry') {
        for (const sx of [-1, 1]) {     // 双曲线冷却塔（Lathe）
          const pts = [[14, 0], [12.5, 10], [10.5, 22], [11, 30], [13, 38], [13.6, 40]].map(p => new THREE.Vector2(p[0], p[1]));
          add(g, new THREE.LatheGeometry(pts, 16), new THREE.MeshStandardMaterial({ color: 0x4a4d54, roughness: 0.9, side: THREE.DoubleSide }), sx * 22, 16, 0);
          const pl = add(g, new THREE.ConeGeometry(10.5, 30, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.22, depthWrite: false }), sx * 22, 70, 0);
          anim.smokes.push({ m: pl, y0: 70, h: 30 });
        }
        add(g, G.box, darkFar, 0, 30, 8, 0, 0, 0, 46, 22, 12);
        for (let k = 0; k < 6; k++) add(g, G.box, k % 2 ? winWarm : winFar, -18 + k * 7.2, 34, 14.2, 0, 0, 0, 3.2, 2.0, 0.2);
        for (const sx of [-14, 0, 14]) { add(g, new THREE.CylinderGeometry(1.8, 2.4, 30, 8), darkFar, sx, 56, -2); const bl = add(g, new THREE.SphereGeometry(0.9, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false, fog: false }), sx, 72, -2); bl.castShadow = false; anim.flares.push({ m: bl, base: 1, sp: 1.3 + Math.abs(sx) * 0.05, seed: sx, blink: true }); }
      } else if (kind === 'city') {
        let sd = 4242; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        for (let k = 0; k < 18; k++) {
          const bx = (rnd() - 0.5) * r * 1.35, bz = (rnd() - 0.5) * r * 0.7, bh = 26 + rnd() * 58, bw = 6 + rnd() * 9;
          add(g, G.box, darkFar, bx, 16 + bh / 2, bz, 0, rnd() * 0.6, 0, bw, bh, bw);
          for (let w = 0; w < 4; w++) add(g, G.box, (k + w) % 2 ? winFar : winWarm, bx + (rnd() - 0.5) * bw * 0.5, 20 + w * (bh / 5), bz + bw * 0.51, 0, 0, 0, bw * 0.5, 1.4, 0.2);
        }
        const lsp = add(g, new THREE.ConeGeometry(3, 50, 6), darkFar, 0, 75, 0); lsp.castShadow = false;
        const bl = add(g, new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false, fog: false }), 0, 101, 0); bl.castShadow = false; anim.flares.push({ m: bl, base: 1, sp: 1.1, seed: 5, blink: true });
      } else if (kind === 'windfarm') {
        add(g, new THREE.ConeGeometry(r * 0.5, 24, 8), hillFar, 0, 28, 0);
        for (const [tx, tz, th] of [[-18, 4, 40], [2, -8, 46], [20, 6, 38], [8, 16, 34]]) {
          add(g, new THREE.CylinderGeometry(1.0, 1.8, th, 8), new THREE.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.6 }), tx, 16 + th / 2, tz);
          const hub = new THREE.Group(); hub.position.set(tx, 16 + th, tz - 2.0); g.add(hub);
          add(hub, new THREE.SphereGeometry(1.3, 8, 6), darkFar, 0, 0, 0);
          for (let b = 0; b < 3; b++) { const bl = add(hub, G.box, new THREE.MeshStandardMaterial({ color: 0xd8dadf, roughness: 0.6 }), 0, 0, 0, 0, 0, b * PI * 2 / 3, 1.0, 30, 0.4); bl.geometry = bl.geometry; }
          anim.rotors.push({ g: hub, speed: 0.5 + th * 0.004 });
        }
      } else {
        add(g, new THREE.ConeGeometry(r * 0.6, 30 + (i % 3) * 10, 8), hillFar, r * 0.12, 28, -r * 0.08);
        if (kind === 'arch') { const a = new THREE.Group(); a.position.set(-14, 30, 14); a.rotation.y = 0.6; g.add(a); add(a, new THREE.TorusGeometry(7, 1.9, 7, 14, PI), rockFar, 0, 0, 0); }
      }
      // 灯塔类（主灯塔 + 旋转光束）
      if (kind === 'lighthouse') {
        const lh = new THREE.Group(); lh.position.set(r * 0.3, 16 + 20, r * 0.12); g.add(lh);
        add(lh, new THREE.CylinderGeometry(1.9, 3.4, 34, 12), MAT.white, 0, 17, 0);
        add(lh, new THREE.CylinderGeometry(2.7, 3.0, 6, 12), MAT.red, 0, 16, 0);
        add(lh, new THREE.CylinderGeometry(2.9, 2.9, 0.8, 12), MAT.metal, 0, 34.4, 0);
        add(lh, new THREE.CylinderGeometry(2.1, 2.1, 3.4, 12), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0xffe08a, emissiveIntensity: 1.6, roughness: 0.2 }), 0, 36.5, 0);
        add(lh, new THREE.ConeGeometry(2.7, 3.2, 12), MAT.red, 0, 39.8, 0);
        const bp = new THREE.Group(); bp.position.set(0, 36.5, 0); lh.add(bp);
        for (const s of [1, -1]) { const cn = new THREE.Mesh(new THREE.ConeGeometry(11, 120, 10, 1, true), MAT.beam); cn.rotation.z = s * PI / 2; cn.position.x = s * 62; cn.castShadow = false; cn.renderOrder = 5; bp.add(cn); }
        anim.beams.push({ g: bp, speed: 0.42, world: new THREE.Vector3(ix, 0, iz) });
      }
      if (kind === 'beacon') {
        add(g, new THREE.CylinderGeometry(1.0, 1.6, 16, 8), darkFar, 0, 24, 0);
        const bl = add(g, new THREE.SphereGeometry(1.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false, fog: false }), 0, 33.5, 0); bl.castShadow = false; anim.flares.push({ m: bl, base: 1, sp: 1.5, seed: 2, blink: true });
      }
      // 近岸小礁
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + i, rr = r * 1.3 + 6; add(g, new THREE.DodecahedronGeometry(5 + (k % 2) * 3, 0), rockFar, Math.cos(a) * rr, 2, Math.sin(a) * rr, a, a * 2, 0, 1.2, 0.8, 1); }
    });

    // 海上钻井平台（东北海面）
    const rig = new THREE.Group(); rig.position.set(560, WY, -130); root.add(rig);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(rig, new THREE.CylinderGeometry(1.6, 1.8, 34, 8), MAT.rust, sx * 15, 6, sz * 15, 0, 0, 0);
    add(rig, G.box, MAT.rust, 0, 25, 0, 0, 0, 0, 40, 4, 40);
    add(rig, G.box, MAT.metal, 0, 29, 0, 0, 0, 0, 38, 0.4, 38);
    for (let k = 0; k < 4; k++) add(rig, G.box, k % 2 ? winWarm : MAT.metal, -12 + k * 8, 29.5, 19.2, 0, 0, 0, 4.2, 2.4, 0.3);
    add(rig, new THREE.CylinderGeometry(2.2, 2.6, 44, 10), MAT.rust, -10, 54, -6);   // 井架
    add(rig, G.box, MAT.metal, -10, 78, -6, 0, 0, 0, 5, 3, 5);
    add(rig, new THREE.CylinderGeometry(0.6, 0.6, 30, 6), MAT.rust, 14, 45, 10, 0, 0, 0.5);   // 火炬臂
    const flame = add(rig, new THREE.ConeGeometry(1.5, 6, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false, transparent: true, opacity: 0.85, fog: false }), 21.5, 62.5, 10); flame.castShadow = false;
    anim.flares.push({ m: flame, base: 1.0, sp: 7, seed: 3.3, scaleY: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(rig, new THREE.DodecahedronGeometry(1.2, 0), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb040, emissiveIntensity: 1.8, roughness: 0.5 }), sx * 15, 23, sz * 15);

    // 远海货轮（沿航线缓慢移动）
    const ship = new THREE.Group(); ship.position.set(-260, WY, 858); ship.rotation.y = PI / 2; root.add(ship);
    add(ship, new THREE.BoxGeometry(10, 6, 46), darkFar, 0, 3, 0);
    add(ship, new THREE.ConeGeometry(5, 9, 4), darkFar, 0, 3, -27.4, PI / 2, PI / 4, 0, 1, 1, 1);
    add(ship, G.box, MAT.red, 0, 0.6, 0, 0, 0, 0, 10.4, 2.2, 47);
    for (let k = 0; k < 5; k++) add(ship, G.box, k % 2 ? new THREE.MeshStandardMaterial({ color: 0x8a3a2c, roughness: 0.8 }) : new THREE.MeshStandardMaterial({ color: 0x2f5a7a, roughness: 0.8 }), 0, 9.6, -14 + k * 8, 0, 0, 0, 6.4, 5.2, 6.8);
    add(ship, G.box, MAT.white, 0, 9.5, 19, 0, 0, 0, 8, 8, 8);
    add(ship, G.box, winWarm, 0, 11.5, 23.2, 0, 0, 0, 6.5, 1.2, 0.3);
    add(ship, G.box, darkFar, 0, 15, 20, 0, 0, 0, 2.2, 4, 2.2);
    for (const lx of [-1, 1]) add(ship, new THREE.CylinderGeometry(0.12, 0.12, 7, 6), MAT.metal, lx * 3, 17, 20);
    const sl = add(ship, new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0a8, toneMapped: false }), 0, 20.6, 20);
    anim.ships.push({ g: ship, x0: -420, x1: 420, speed: 3.2, z: 858 });

    // 航标浮标 ×6（环岛外圈，随波起伏 + 闪灯）
    const buoyAngles = [-150, -95, -40, 20, 80, 150];
    buoyAngles.forEach((deg, k) => {
      const a = deg * D2R;
      const r = 760 + (k % 3) * 24, bx = Math.cos(a) * r, bz = Math.sin(a) * r;
      const g = new THREE.Group(); g.position.set(bx, WY + 0.4, bz); root.add(g);
      add(g, new THREE.CylinderGeometry(1.5, 1.9, 3.4, 10), k % 2 ? MAT.buoyRed : MAT.buoyGreen, 0, 1.2, 0);
      add(g, new THREE.CylinderGeometry(0.5, 0.9, 3.2, 8), MAT.metal, 0, 4.4, 0);
      add(g, new THREE.CylinderGeometry(0.7, 0.7, 0.3, 8), k % 2 ? MAT.buoyRed : MAT.buoyGreen, 0, 6.1, 0);
      const bl = add(g, new THREE.SphereGeometry(0.36, 8, 6), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xff5a4a : 0x6aff9a, toneMapped: false, fog: false }), 0, 6.6, 0); bl.castShadow = false;
      anim.flares.push({ m: bl, base: 1, sp: 1.9, seed: k * 1.3, blink: true });
      anim.buoys.push({ g, y0: WY + 0.4, phase: k * 1.1, amp: 0.28 });
    });
  }

  root.traverse(o => { if (o.isMesh) o.receiveShadow = o.receiveShadow || false; });
  scene.add(root);

  const stats = { capes: 5, islets: L.islets.length, farIsles: 8, beams: 2, buoys: 6 };
  // 收集实际统计
  root.traverse(o => { if (o.isMesh) stats.meshes = (stats.meshes || 0) + 1; if (o.isInstancedMesh) stats.instanced = (stats.instanced || 0) + 1; });

  return {
    root, stats,
    update(dt, t, camera) {
      // 灯塔光束旋转
      for (const b of anim.beams) b.g.rotation.y += b.speed * dt;
      // 旗帜 / 破帆 顶点波动
      for (const f of anim.flags) {
        const pos = f.geo.attributes.position, base = f.base;
        const w = f.geo.parameters ? f.geo.parameters.width : 3.4;
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3], y = base[i * 3 + 1];
          const u = (x + w / 2) / w;
          pos.array[i * 3 + 2] = Math.sin(u * 7 - t * 5 + f.phase + y * 1.2) * 0.26 * u + Math.sin(u * 3.1 - t * 2.3 + f.phase) * 0.1 * u;
        }
        pos.needsUpdate = true; f.geo.computeVertexNormals();
      }
      // 风机旋转
      for (const r of anim.rotors) r.g.rotation.z += r.speed * dt;
      // 浮标 / 小艇起伏
      for (const b of anim.buoys) { b.g.position.y = b.y0 + Math.sin(t * 1.4 + b.phase) * b.amp; b.g.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.08; b.g.rotation.x = Math.cos(t * 0.9 + b.phase) * 0.06; }
      // 浪花呼吸
      for (const f of anim.foams) { f.m.material.opacity = f.base + Math.sin(t * f.sp + f.seed) * 0.14; }
      // 火焰 / 信号灯闪烁（blink 为方形波）
      for (const fl of anim.flares) {
        const v = fl.blink ? (Math.sin(t * fl.sp + fl.seed) > 0.55 ? 1 : 0.08) : (0.75 + 0.25 * Math.sin(t * fl.sp + fl.seed));
        if (fl.m.material.emissiveIntensity !== undefined) fl.m.material.emissiveIntensity = (fl.base || 2) * (fl.blink ? v * 2.2 : v);
        if (fl.scaleY) fl.m.scale.set(1, 0.7 + 0.5 * v, 1);
        if (fl.m.material.opacity !== undefined && fl.m.material.blending === THREE.NormalBlending && fl.blink) fl.m.material.opacity = 0.3 + 0.7 * v;
      }
      // 货轮航行
      for (const s of anim.ships) { s.g.position.x += s.speed * dt; if (s.g.position.x > s.x1) s.g.position.x = s.x0; s.g.position.y = WY + Math.sin(t * 0.7) * 0.15; }
      // 烟柱缓慢上升（缩放呼吸）
      for (const sm of anim.smokes) { sm.m.scale.y = 1 + Math.sin(t * 0.4) * 0.08; sm.m.position.y = sm.y0 + sm.h / 2 + Math.sin(t * 0.4) * 0.6; }
      // 灯塔灯芯随光束的明暗
      // （无操作：光核保持常亮）
    },
  };
}
