// ═══════════════════════════════════════════════════════════════════════════
// v4.62：城市布局 6.0 —— 街角口袋花园 · 人行道林荫树阵 · 路口黄色网格禁停区（cityupgrade.js）
//   · 林荫树阵：内城 5 横 5 纵道路两侧人行道（距中线 5.6m），每 17m 一株，避让路口 / 出入口楼梯井 / 既有物件
//   · 街角口袋花园：45 个信号路口的空闲街角（先内城 25 个，再内环 20 个），最多 12 处：
//       圆形铺装小广场 + 中央石圈花坛（绿篱 + 三色花）+ 长椅 + 路灯 + 小树（全部登记碰撞）
//   · 路口黄色网格禁停区：内城 25 个信号路口中心 6.4m×6.4m 黄色网格标线（透明贴花）
//   · 净空校验复用 cityscape.makeTester（碰撞盒 / 载具点位 / NPC / 搜刮点 / 道路中线）
//   · main.js 在 streetprops 之后调用 buildCityUpgrade(map) → map.cityupgrade = api
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTester } from './cityscape.js';

export const CITYUPGRADE_INFO = { name: '滨海城市布局 6.0 · 街角口袋花园与林荫树阵', en: 'BINHAI CITY LAYOUT 6.0', version: '4.62' };
const RC = [-60, -30, 0, 30, 60];

const boxG = (w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const cylG = (rt, rb, h, seg, x, y, z) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return g; };
const icoG = (r, x, y, z, detail = 0) => { const g = BufferGeometryUtils.mergeVertices(new THREE.IcosahedronGeometry(r, detail)); g.translate(x, y, z); return g; };
const discG = (r, x, y, z, seg = 24) => { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; };
const merge = (arr) => { if (!arr || !arr.length) return null; const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose(); return g; };

function boxJunctionTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.strokeStyle = '#e6bf34'; x.lineWidth = 7; x.strokeRect(4, 4, 120, 120);
  x.lineWidth = 5; x.save(); x.beginPath(); x.rect(7, 7, 114, 114); x.clip();
  for (let k = -128; k <= 256; k += 26) {
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 128, 128); x.stroke();
    x.beginPath(); x.moveTo(k + 128, 0); x.lineTo(k, 128); x.stroke();
  }
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildCityUpgrade(m) {
  const root = m.group || m.scene;
  const stats = { trees: 0, treePits: 0, gardens: 0, benches: 0, lamps: 0, boxJunctions: 0, colliders: 0, meshes: 0 };
  const col0 = m.colliders.length;
  let T;
  try { T = makeTester(m); } catch (e) { T = null; }
  if (!T) return { stats, trees: [], gardens: [], info: () => ({ ...stats, version: '4.62' }) };
  const grp = new THREE.Group(); grp.name = 'cityupgrade'; root.add(grp);
  const blocked = (x, z, r) => (m.inUgHole && m.inUgHole(x, z, r + 0.6));

  const M = {
    paving: new THREE.MeshStandardMaterial({ color: 0x777d86, roughness: 0.95 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x6e747d, roughness: 0.86 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x3d2b1d, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.92 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x2f6b42, roughness: 0.88, emissive: 0x0a1f12, emissiveIntensity: 0.35 }),
    leaf2: new THREE.MeshStandardMaterial({ color: 0x3c7c48, roughness: 0.88, emissive: 0x0a1f12, emissiveIntensity: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7d5a38, roughness: 0.82 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8e98a4, roughness: 0.42, metalness: 0.72 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
    flowers: [0xff5d7c, 0xffd44d, 0xb389ff].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, emissive: c, emissiveIntensity: 0.1 })),
  };
  const G = { paving: [], stone: [], soil: [], trunk: [], leaf: [], leaf2: [], wood: [], metal: [], glow: [], fl0: [], fl1: [], fl2: [] };
  const addMesh = (geos, mat, cast = false, recv = true) => {
    const g = merge(geos); if (!g) return;
    const me = new THREE.Mesh(g, mat); me.castShadow = cast; me.receiveShadow = recv; grp.add(me); stats.meshes++;
  };

  /* ── ① 人行道林荫树阵：内城 5 横 5 纵两侧 ── */
  const trees = [];
  const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  const addTree = (x, z, scale = 1, withPit = true) => {
    const h = hash(x, z), s = scale * (0.9 + h * 0.22);
    G.trunk.push(cylG(0.11 * s, 0.19 * s, 2.5 * s, 8, x, 1.25 * s, z));
    G.leaf.push(icoG((1.05 + h * 0.25) * s, x, (3.05 + h * 0.25) * s, z, 1));
    G.leaf2.push(icoG(0.72 * s, x + 0.55 * s, (2.72 + h * 0.2) * s, z + 0.3 * s, 1), icoG(0.66 * s, x - 0.5 * s, (2.82 + h * 0.2) * s, z - 0.35 * s, 1));
    if (withPit) {
      G.stone.push(boxG(1.15, 0.18, 1.15, x, 0.09, z));
      G.soil.push(boxG(0.86, 0.06, 0.86, x, 0.19, z));
      stats.treePits++;
    }
    m.addBox(x - 0.2, 0, z - 0.2, x + 0.2, 2.2 * s, z + 0.2, 'wood');
    trees.push({ x, z });
    stats.trees++;
  };
  const TREE_MAX = 96;
  outer:
  for (const step of [17, 13]) {
    for (const c of RC) for (const axis of ['ns', 'ew']) {
      for (let t = -98; t <= 98; t += step) {
        // 路口附近留空（停止线 + 斑马线 + 路名牌区）
        if (RC.some(v => Math.abs(t - v) < 12.5)) continue;
        for (const side of [-1, 1]) {
          if (stats.trees >= TREE_MAX) break outer;
          const off = 5.55 + side * 0;   // 距道路中线 5.55m
          const x = axis === 'ns' ? c + side * off : t;
          const z = axis === 'ns' ? t : c + side * off;
          const rd = T.roadDist(x, z);
          if (rd < 5.15 || rd > 6.35) continue;
          if (blocked(x, z, 0.9)) continue;
          if (!T.free(x, z, 0.78, 0.78, 0.2, 3.6, 0.18)) continue;
          addTree(x, z, 1, true);
        }
      }
    }
  }

  /* ── ② 街角口袋花园 ── */
  const gardens = [];
  const sigs = ((m.traffic && m.traffic.signals) || []).slice().sort((a, b) => (Math.abs(a.x) + Math.abs(a.z)) - (Math.abs(b.x) + Math.abs(b.z)));
  const MAX_GARDENS = 12;
  for (const s of sigs) {
    if (gardens.length >= MAX_GARDENS) break;
    if (Math.abs(s.x) > 105 || Math.abs(s.z) > 105) continue;
    let placed = null;
    const cands = [];
    for (const ox of [-1, 1]) for (const oz of [-1, 1]) {
      cands.push([s.x + ox * 9.4, s.z + oz * 9.4], [s.x + ox * 10.8, s.z + oz * 9.2], [s.x + ox * 9.2, s.z + oz * 10.8], [s.x + ox * 11.6, s.z + oz * 11.6]);
    }
    for (const [x, z] of cands) {
      if (T.roadDist(x, z) < 6.3) continue;
      if (blocked(x, z, 2.6)) continue;
      if (!T.free(x, z, 2.35, 2.35, 0.2, 3.6, 0.16)) continue;
      placed = { x, z }; break;
    }
    if (!placed) continue;
    const { x, z } = placed;
    // 圆形铺装小广场
    G.paving.push(discG(2.25, x, 0.055, z, 26));
    G.stone.push(cylG(2.28, 2.36, 0.1, 24, x, 0.05, z));
    // 中央花坛：石圈 + 土 + 绿篱 + 三色花
    G.stone.push(cylG(0.92, 0.98, 0.56, 18, x, 0.28, z));
    G.soil.push(cylG(0.8, 0.8, 0.1, 16, x, 0.55, z));
    for (let i = 0; i < 10; i++) {
      const a = i * 2.39996, rr = 0.18 + 0.5 * ((i * 0.37) % 1);
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      G['fl' + (i % 3)].push(icoG(0.15 + (i % 3) * 0.03, px, 0.7 + (i % 2) * 0.05, pz, 0));
      G.leaf2.push(icoG(0.18, px + 0.1, 0.63, pz + 0.08, 0));
    }
    m.addBox(x - 0.98, 0, z - 0.98, x + 0.98, 0.62, z + 0.98, 'concrete');
    // 长椅（放在广场北侧，面向花坛中心）
    {
      const bx = x, bz = z + 1.62;
      G.wood.push(boxG(2.1, 0.12, 0.58, bx, 0.52, bz), boxG(2.1, 0.5, 0.09, bx, 0.88, bz + 0.32));
      G.metal.push(boxG(0.1, 0.5, 0.5, bx - 0.92, 0.27, bz), boxG(0.1, 0.5, 0.5, bx + 0.92, 0.27, bz));
      m.addBox(bx - 1.1, 0, bz - 0.34, bx + 1.1, 0.95, bz + 0.38, 'wood');
      stats.benches++;
    }
    // 路灯（广场西前侧）
    {
      const lx = x - 1.6, lz = z - 1.2;
      G.metal.push(cylG(0.06, 0.1, 3.1, 8, lx, 1.55, lz), cylG(0.22, 0.25, 0.14, 10, lx, 0.07, lz));
      G.glow.push(icoG(0.22, lx, 3.22, lz, 1));
      m.addBox(lx - 0.12, 0, lz - 0.12, lx + 0.12, 2.6, lz + 0.12, 'metal');
      stats.lamps++;
    }
    // 小树（广场东后侧）
    addTree(x + 1.3, z - 0.95, 0.8, true);
    gardens.push({ x, z });
    stats.gardens++;
  }

  /* ── ③ 路口黄色网格禁停区（内城 25 个信号路口中心） ── */
  const boxGeo = [];
  const bjTex = boxJunctionTex();
  for (const x of RC) for (const z of RC) {
    const g = new THREE.PlaneGeometry(6.4, 6.4); g.rotateX(-Math.PI / 2); g.translate(x, 0.041, z);
    boxGeo.push(g); stats.boxJunctions++;
  }
  if (boxGeo.length) {
    const bg = merge(boxGeo);
    const mat = new THREE.MeshBasicMaterial({ map: bjTex, transparent: true, alphaTest: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mat.name = 'box_junction_mat';
    const mesh = new THREE.Mesh(bg, mat); mesh.renderOrder = 1; mesh.name = 'box_junctions'; grp.add(mesh); stats.meshes++;
  }

  /* ── 合并出网格 ── */
  addMesh(G.paving, M.paving, false, true);
  addMesh(G.stone, M.stone, true, true);
  addMesh(G.soil, M.soil, false, true);
  addMesh(G.trunk, M.trunk, true, true);
  addMesh(G.leaf, M.leaf, true, true);
  addMesh(G.leaf2, M.leaf2, true, true);
  addMesh(G.wood, M.wood, true, true);
  addMesh(G.metal, M.metal, true, true);
  addMesh(G.glow, M.glow, false, false);
  addMesh(G.fl0, M.flowers[0], false, true); addMesh(G.fl1, M.flowers[1], false, true); addMesh(G.fl2, M.flowers[2], false, true);

  stats.colliders = m.colliders.length - col0;
  const api = { info: { ...CITYUPGRADE_INFO, stats }, stats, trees, gardens };
  m.cityupgrade = api;
  return api;
}
