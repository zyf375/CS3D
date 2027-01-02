// ════════════════════════════════════════════════════════════════════════
// v4.56：城市布局 5.0 —— 街景秩序与路名导视系统（cityscape.js）
//   · 路名体系：内城 5 横 5 纵 + 内环四路统一命名（中山/学府/滨海大道/朝阳/金湾 …）
//   · 45 个信号路口：双向路名牌（绿底白字 + 英文 + 方向箭头，沿杆双层安装）
//   · 内环 20 个出入口：市区指路牌（蓝底白字 3 行：目的地 + 方向箭头 + 距离，双立柱）
//   · 明珠大道（x=0）/ 滨海大道（z=0）：中央隔离护栏（立柱 + 双横梁 + 反光片，分段避让路口/车辆）
//   · 内城 25 个信号路口：进口道地面导向箭头（直行 / 左转 / 直左合用，按行驶方向旋转）
//   · 全部物件先做净空校验（碰撞盒 / 载具点位 / NPC / 搜刮点），不压车、不挡路、不挡门
//   · map.js 在 buildSkybridges 之后调用 buildCityscape(this) → m.cityscape = api
// ════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const CITYSCAPE_INFO = { name: '滨海城市街景 · 路名导视 5.0', en: 'BINHAI STREETSCAPE & WAYFINDING', version: '4.56' };

const RC = [-60, -30, 0, 30, 60];
const RING = 104;

/* ───────────── 路名表 ───────────── */
const EW_NAMES = { '-60': ['北港路', 'BEIGANG RD'], '-30': ['学府路', 'XUEFU RD'], '0': ['滨海大道', 'BINHAI AVE'], '30': ['朝阳路', 'CHAOYANG RD'], '60': ['金湾路', 'JINWAN RD'] };
const NS_NAMES = { '-60': ['西城路', 'XICHENG RD'], '-30': ['青云路', 'QINGYUN RD'], '0': ['明珠大道', 'MINGZHU AVE'], '30': ['东港路', 'DONGGANG RD'], '60': ['望海路', 'WANGHAI RD'] };
const EW_DIR = { '-60': '北', '-30': '北', '0': '', '30': '南', '60': '南' };
const NS_DIR = { '-60': '西', '-30': '西', '0': '', '30': '东', '60': '东' };

function roadName(axis, c) {
  const k = String(Math.round(c));
  if (axis === 'ew') {   // 东西向道路（沿 x 走，z = c）
    if (Math.abs(c) === RING) return c < 0 ? ['内环北路', 'INNER RING N RD'] : ['内环南路', 'INNER RING S RD'];
    return EW_NAMES[k] || [`纬${Math.round(c / 30) + 1}路`, 'CITY RD'];
  }
  if (Math.abs(c) === RING) return c < 0 ? ['内环西路', 'INNER RING W RD'] : ['内环东路', 'INNER RING E RD'];
  return NS_NAMES[k] || [`经${Math.round(c / 30) + 1}路`, 'CITY RD'];
}

/* ───────────── 画布贴图 ───────────── */
const _texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (_texCache.has(key)) return _texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texCache.set(key, t); return t;
}
const FONT = '"Microsoft YaHei", system-ui, sans-serif';

/* 路名牌贴图（绿底白字 + 白边框 + 下方英文 + 端部方向箭头） */
function bladeTex(cn, en, dir) {
  return canvasTex('blade:' + cn + en + dir, 512, 112, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0e7a47'); g.addColorStop(1, '#0a5c36');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f2f7f3'; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
    // 端部箭头（指向路名延伸方向）
    x.fillStyle = '#ffffff';
    const ax = dir < 0 ? 34 : w - 34, s = dir < 0 ? -1 : 1;
    if (dir !== 0) { x.beginPath(); x.moveTo(ax + s * 20, h / 2); x.lineTo(ax - s * 12, h / 2 - 22); x.lineTo(ax - s * 12, h / 2 + 22); x.closePath(); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffffff'; x.font = `900 54px ${FONT}`; x.fillText(cn, w / 2, h * 0.38);
    x.fillStyle = '#c9f3d8'; x.font = `700 22px ${FONT}`; x.fillText(en, w / 2, h * 0.80);
  });
}

/* 指路牌贴图（蓝底白字：标题 + 三行 箭头 / 目的地 / 距离） */
function guideTex(side, rows) {
  return canvasTex('guide:' + side + rows.map(r => r[0] + r[1]).join('|'), 640, 320, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1758b8'); g.addColorStop(1, '#0f3f8c');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#eef4ff'; x.lineWidth = 8; x.strokeRect(7, 7, w - 14, h - 14);
    x.fillStyle = '#ffffff'; x.textBaseline = 'middle';
    x.font = `900 34px ${FONT}`; x.textAlign = 'left'; x.fillText('滨海市区', 30, 42);
    x.font = `700 20px ${FONT}`; x.fillStyle = '#bcd7ff'; x.textAlign = 'right'; x.fillText('BINHAI CITY', w - 30, 44);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(24, 68); x.lineTo(w - 24, 68); x.stroke();
    rows.forEach(([arrow, name, dist], i) => {
      const cy = 116 + i * 66;
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = `900 46px ${FONT}`; x.fillText(arrow, 64, cy);
      x.textAlign = 'left'; x.font = `800 38px ${FONT}`; x.fillText(name, 118, cy);
      x.textAlign = 'right'; x.font = `700 28px ${FONT}`; x.fillStyle = '#cfe2ff'; x.fillText(dist, w - 32, cy);
    });
  });
}

/* 地面导向箭头贴图（透明底 + 白色箭头） */
function arrowTex(kind) {
  return canvasTex('arrow:' + kind, 128, 384, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.fillStyle = '#f2f4f6';
    const head = (cx, cy, ww, hh) => { x.beginPath(); x.moveTo(cx, cy - hh); x.lineTo(cx - ww, cy); x.lineTo(cx + ww, cy); x.closePath(); x.fill(); };
    const stem = (cx, y0, y1, ww) => { x.fillRect(cx - ww, y0, ww * 2, y1 - y0); };
    if (kind === 'straight' || kind === 'both') { stem(w * 0.62, 170, h - 8, 15); head(w * 0.62, 160, 38, 62); }
    if (kind === 'left' || kind === 'both') {
      const cx = kind === 'left' ? 70 : 34;
      // 左转：竖杆 + 弯折 + 向左箭头
      x.fillRect(cx - 14, 200, 28, h - 208);
      x.fillRect(cx - 70, 200 - 12, 70, 28);
      x.beginPath(); x.moveTo(cx - 112, 208); x.lineTo(cx - 66, 166); x.lineTo(cx - 66, 250); x.closePath(); x.fill();
    }
  });
}

/* ───────────── 净空校验 ───────────── */
export function makeTester(m) {
  const cols = m.colliders;
  const pts = [];
  const push = (a, r) => { if (!a) return; for (const p of a) if (p && typeof p.x === 'number' && typeof p.z === 'number') pts.push({ x: p.x, z: p.z, r }); };
  push(m.vehicleSpawns, 3.0); push(m.staticCars, 3.0); push(m.npcSpots, 0.85); push(m.lootSpots, 0.75);
  // 道路线段（避免把街牌 / 设施立到车道上）
  const segs = [];
  const net = m.roadNet;
  if (net && net.nodes && net.adj) {
    for (let a = 0; a < net.nodes.length; a++) for (const b of (net.adj[a] || [])) { if (b < a) continue; const p = net.nodes[a], q = net.nodes[b]; if (p && q) segs.push([p.x, p.z, q.x, q.z]); }
  }
  function roadDist(x, z) {
    let best = 1e9;
    for (const [ax, az, bx, bz] of segs) {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t)); if (d < best) best = d;
    }
    return best;
  }
  function free(x, z, rx, rz, yMin = 0.22, yMax = 2.6, pad = 0.12) {
    if (!isFinite(x + z)) return false;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]; if (c.maxY <= yMin || c.minY >= yMax) continue;
      if (c.minX < x + rx + pad && c.maxX > x - rx - pad && c.minZ < z + rz + pad && c.maxZ > z - rz - pad) return false;
    }
    for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (Math.abs(p.x - x) < rx + p.r && Math.abs(p.z - z) < rz + p.r) return false; }
    return true;
  }
  return { free, roadDist, cols, pts };
}

/* ───────────── 小工具 ───────────── */
function boxGeo(w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
function cylGeo(rt, rb, h, seg, x, y, z) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return g; }
const mergeGeo = (arr) => { if (!arr.length) return null; const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose(); return g; };

/* ════════════════════════════════════════════════════════════════════════ */
export function buildCityscape(m) {
  const root = m.group || m.scene;
  const stats = { signs: 0, signBlades: 0, gaps: 0, guideSigns: 0, guideRows: 0, barrierSegs: 0, barrierMeters: 0, arrows: 0, colliders: 0, meshes: 0 };
  const info = { ...CITYSCAPE_INFO, names: { ew: {}, ns: {}, ring: ['内环北路', '内环南路', '内环西路', '内环东路'] } };
  for (const k of Object.keys(EW_NAMES)) info.names.ew[k] = EW_NAMES[k][0];
  for (const k of Object.keys(NS_NAMES)) info.names.ns[k] = NS_NAMES[k][0];
  const T = makeTester(m);
  const col0 = m.colliders.length;
  const grp = new THREE.Group(); grp.name = 'cityscape'; root.add(grp);

  const M = {
    pole: new THREE.MeshStandardMaterial({ color: 0x59626c, roughness: 0.42, metalness: 0.78 }),
    poleDk: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.6 }),
    bladeFrame: new THREE.MeshStandardMaterial({ color: 0x0b4a2d, roughness: 0.5, metalness: 0.3 }),
    boardFrame: new THREE.MeshStandardMaterial({ color: 0x103a78, roughness: 0.45, metalness: 0.4 }),
    rail: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.35, metalness: 0.72 }),
    railBase: new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.7, metalness: 0.4 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff8a00, emissiveIntensity: 1.2, roughness: 0.35 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x9097a0, roughness: 0.92 }),
  };

  /* ══════════ ① 45 个信号路口：双向路名牌 ══════════ */
  const signs = [];
  const sigs = (m.traffic && m.traffic.signals) || [];
  for (const s of sigs) {
    const ew = roadName('ew', s.z), ns = roadName('ns', s.x);
    let placed = null;
    const offs = [[7.4, 7.4], [-7.4, 7.4], [7.4, -7.4], [-7.4, -7.4], [8.6, 8.6], [-8.6, 8.6], [8.6, -8.6], [-8.6, -8.6], [10.2, 7.2], [-10.2, 7.2], [10.2, -7.2], [-10.2, -7.2], [7.2, 10.2], [-7.2, 10.2], [7.2, -10.2], [-7.2, -10.2]];
    for (const [dx, dz] of offs) {
      const px = s.x + dx, pz = s.z + dz;
      if (T.roadDist(px, pz) < 5.6) continue;
      if (!T.free(px, pz, 1.05, 1.05, 0.22, 3.4)) continue;
      placed = { x: px, z: pz }; break;
    }
    if (!placed) { stats.gaps++; continue; }
    const sg = new THREE.Group(); sg.position.set(placed.x, 0, placed.z);
    // 立柱 + 底座 + 柱帽
    const poleParts = [cylGeo(0.055, 0.068, 3.3, 10, 0, 1.65, 0), cylGeo(0.13, 0.15, 0.22, 12, 0, 0.11, 0), cylGeo(0.085, 0.085, 0.06, 10, 0, 3.32, 0)];
    const poleMesh = new THREE.Mesh(mergeGeo(poleParts), M.pole); poleMesh.castShadow = true; sg.add(poleMesh);
    // 路名方向：东西向路名的箭头指向 +x/-x，南北向指向 +z/-z
    const mkBlade = (obj, y, yaw, dir) => {
      const b = new THREE.Group(); b.position.y = y; b.rotation.y = yaw;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.42, 0.055), M.bladeFrame); frame.castShadow = true; b.add(frame);
      const mat = new THREE.MeshStandardMaterial({ map: bladeTex(obj[0], obj[1], dir), roughness: 0.42, metalness: 0.15, emissive: 0xffffff, emissiveMap: bladeTex(obj[0], obj[1], dir), emissiveIntensity: 0.16 });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.84, 0.36), mat); f.position.z = 0.030; b.add(f);
      const bk = new THREE.Mesh(new THREE.PlaneGeometry(1.84, 0.36), mat); bk.position.z = -0.030; bk.rotation.y = Math.PI; b.add(bk);
      sg.add(b); stats.signBlades++;
    };
    // 上层：东西向路名（沿 x 方向摆放，朝向 ±z）；下层：南北向路名（旋转 90°）
    mkBlade(ew, 3.02, 0, Math.abs(s.x) > 90 ? 0 : 1);
    mkBlade(ns, 2.54, Math.PI / 2, Math.abs(s.z) > 90 ? 0 : 1);
    grp.add(sg);
    m.addBox(placed.x - 0.1, 0, placed.z - 0.1, placed.x + 0.1, 2.6, placed.z + 0.1, 'metal');
    signs.push({ x: placed.x, z: placed.z, ew: ew[0], ns: ns[0] });
  }
  stats.signs = signs.length;

  /* ══════════ ② 内环出入口：市区指路牌 ══════════ */
  const gates = [];
  const ringNodes = [];
  if (m.roadNet && m.roadNet.nodes) for (const n of m.roadNet.nodes) {
    const ax = Math.abs(n.x), az = Math.abs(n.z);
    if ((ax === RING && RC.includes(n.z)) || (az === RING && RC.includes(n.x))) ringNodes.push(n);
  }
  // 每个进入内城的通道只立 1 块（= 同一条路的内环两个方向各 1 块，共 20 个节点 → 最多 18 块）
  for (const n of ringNodes) {
    const sx = n.x === 0 ? 1 : Math.sign(n.x), sz = n.z === 0 ? 1 : Math.sign(n.z);
    let placed = null, yaw = 0;
    const cands = [];
    for (const ox of [-1, 1]) for (const oz of [-1, 1]) {
      cands.push([n.x + ox * 8.4, n.z + oz * 8.4, ox, oz], [n.x + ox * 9.8, n.z + oz * 9.8, ox, oz]);
    }
    for (const [px, pz, ox, oz] of cands) {
      if (T.roadDist(px, pz) < 5.8) continue;
      if (!T.free(px, pz, 1.9, 1.9, 0.22, 4.2)) continue;
      placed = { x: px, z: pz };
      // 牌面朝向路口（从入口方向看过来可读）
      yaw = Math.atan2(n.x - px, n.z - pz);
      break;
    }
    if (!placed) continue;
    gates.push({ x: placed.x, z: placed.z, yaw });
  }
  const gateRows = (gx, gz) => {
    // 根据方位生成三行目的地（朝市中心方向的指引）
    const inCity = Math.abs(gx) >= Math.abs(gz);
    const north = gz > 0, east = gx > 0;
    if (north) return [['↑', '市中心', '1.4km'], ['←', '市政大楼', '0.8km'], ['→', '滨海总医院', '2.1km']];
    if (!north && gz < 0) return [['↓', '市中心', '1.4km'], ['→', '东港金融街', '1.1km'], ['←', '滨海总医院', '1.9km']];
    return inCity ? (east ? [['←', '市中心', '1.4km'], ['↑', '市政大楼', '1.2km'], ['↓', '滨海水族馆', '2.4km']] : [['→', '市中心', '1.4km'], ['↑', '市政大楼', '1.2km'], ['↓', '奥体中心', '2.6km']])
      : [['→', '市中心', '1.4km'], ['↑', '市政大楼', '1.2km'], ['↓', '滨海码头', '2.2km']];
  };
  for (const g of gates) {
    const gg = new THREE.Group(); gg.position.set(g.x, 0, g.z); gg.rotation.y = g.yaw;
    const parts = [];
    for (const sxx of [-1.55, 1.55]) { parts.push(cylGeo(0.07, 0.085, 3.7, 10, sxx, 1.85, 0), cylGeo(0.16, 0.19, 0.22, 12, sxx, 0.11, 0)); }
    const pm = new THREE.Mesh(mergeGeo(parts), M.pole); pm.castShadow = true; gg.add(pm);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.92, 1.96, 0.09), M.boardFrame); frame.position.set(0, 3.5, 0); frame.castShadow = true; gg.add(frame);
    const rows = gateRows(g.x, g.z);
    const tex = guideTex(g.x + ',' + g.z, rows);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.12, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.86), mat); f.position.set(0, 3.5, 0.047); gg.add(f);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.86, 0.01), M.boardFrame); bk.position.set(0, 3.5, -0.05); gg.add(bk);
    grp.add(gg);
    const c = Math.abs(Math.cos(g.yaw)), s2 = Math.abs(Math.sin(g.yaw));
    for (const sxx of [-1.55, 1.55]) { // 两根立柱的局部 x 变换到世界
      const wx = g.x + sxx * Math.cos(g.yaw), wz = g.z - sxx * Math.sin(g.yaw);
      m.addBox(wx - 0.11, 0, wz - 0.11, wx + 0.11, 2.7, wz + 0.11, 'metal');
    }
    gates[gates.indexOf(g)] = { ...g, rows: rows.map(r => r[1]) };
    stats.guideSigns++; stats.guideRows += 3;
  }

  /* ══════════ ③ 明珠大道 / 滨海大道：中央隔离护栏 ══════════ */
  const railGeos = [], baseGeos = [], amberGeos = [];
  const segsInfo = [];
  const blocks = [[-104, -60], [-60, -30], [-30, 0], [0, 30], [30, 60], [60, 104]];
  const addBarrier = (axis, c, a, b) => {
    // axis='ns' → 沿 z 方向的道路 x=c，从 a 到 b；axis='ew' → 沿 x 方向的道路 z=c
    let t = a + 5.6; const end = b - 5.6;
    while (t + 6.2 <= end) {
      const len = 6.4, tc = t + len / 2;
      const cx = axis === 'ns' ? c : tc, cz = axis === 'ns' ? tc : c;
      const rx = axis === 'ns' ? 0.16 : len / 2, rz = axis === 'ns' ? len / 2 : 0.16;
      if (!T.free(cx, cz, rx, rz, 0.22, 1.4)) { t += len + 0.8; continue; }
      // 立柱（两端 + 中间）
      for (const o of [-len / 2 + 0.1, -len / 6, len / 6, len / 2 - 0.1]) {
        const px = axis === 'ns' ? c : tc + o, pz = axis === 'ns' ? tc + o : c;
        railGeos.push(cylGeo(0.038, 0.042, 0.86, 8, px, 0.43, pz));
      }
      // 底座 + 两道横梁
      if (axis === 'ns') {
        baseGeos.push(boxGeo(0.34, 0.1, len, c, 0.05, tc));
        railGeos.push(boxGeo(0.06, 0.09, len, c, 0.84, tc), boxGeo(0.045, 0.07, len, c, 0.52, tc));
        amberGeos.push(boxGeo(0.075, 0.055, 0.34, c, 0.72, tc));
      } else {
        baseGeos.push(boxGeo(len, 0.1, 0.34, tc, 0.05, c));
        railGeos.push(boxGeo(len, 0.09, 0.06, tc, 0.84, c), boxGeo(len, 0.07, 0.045, tc, 0.52, c));
        amberGeos.push(boxGeo(0.34, 0.055, 0.075, tc, 0.72, c));
      }
      m.addBox(cx - rx, 0, cz - rz, cx + rx, 0.92, cz + rz, 'metal');
      segsInfo.push({ axis, c, x: cx, z: cz, len });
      stats.barrierSegs++; stats.barrierMeters += len;
      t += len + 0.7;
    }
  };
  for (const [a, b] of blocks) { addBarrier('ns', 0, a, b); addBarrier('ew', 0, a, b); }
  if (railGeos.length) {
    const mr = new THREE.Mesh(mergeGeo(railGeos), M.rail); mr.castShadow = true; grp.add(mr); stats.meshes++;
    const mb = new THREE.Mesh(mergeGeo(baseGeos), M.railBase); mb.castShadow = true; mb.receiveShadow = true; grp.add(mb); stats.meshes++;
    const ma = new THREE.Mesh(mergeGeo(amberGeos), M.amber); grp.add(ma); stats.meshes++;
  }

  /* ══════════ ④ 内城 25 个信号路口：进口道地面导向箭头 ══════════ */
  const arrowBuckets = { straight: [], left: [], both: [] };
  const ARROW_Y = 0.045;
  const addArrow = (kind, x, z, yaw) => {
    const hw = kind === 'both' ? 0.46 : 0.28, hl = 0.88;
    const horiz = Math.abs(Math.sin(yaw)) > 0.5;
    if (!T.free(x, z, horiz ? hl : hw, horiz ? hw : hl, 0.22, 2.4, 0.05)) { /* 有静止物：跳过 */ return; }
    const g = new THREE.PlaneGeometry(kind === 'both' ? 0.92 : 0.56, 1.75);
    g.rotateX(-Math.PI / 2);
    g.rotateY(yaw);
    g.translate(x, ARROW_Y + (arrowBuckets[kind].length % 7) * 0.0008, z);
    arrowBuckets[kind].push(g); stats.arrows++;
  };
  for (const x of RC) for (const z of RC) {
    // 4 个进口方向（右侧通行）：0 从北来向 -z 驶 / 1 从南来向 +z 驶 / 2 从西来向 +x 驶 / 3 从东来向 -x 驶
    const DIST = 10.4;   // 距路口中心（停止线 5.8m 之外）
    // 贴图"上方"经 rotateX(-90°) 后指向 -z：yaw=0 → -z，yaw=π → +z，yaw=-π/2 → +x，yaw=+π/2 → -x
    // 内侧车道 = 左转道，外侧车道 = 直行道
    addArrow('left', x + 1.9, z + DIST, 0);
    addArrow('straight', x - 1.9, z + DIST, 0);
    addArrow('left', x - 1.9, z - DIST, Math.PI);
    addArrow('straight', x + 1.9, z - DIST, Math.PI);
    addArrow('left', x - DIST, z - 1.9, -Math.PI / 2);
    addArrow('straight', x - DIST, z + 1.9, -Math.PI / 2);
    addArrow('left', x + DIST, z + 1.9, Math.PI / 2);
    addArrow('straight', x + DIST, z - 1.9, Math.PI / 2);
  }
  for (const kind of Object.keys(arrowBuckets)) {
    const arr = arrowBuckets[kind]; if (!arr.length) continue;
    const g = BufferGeometryUtils.mergeGeometries(arr, false); for (const x of arr) x.dispose();
    const mat = new THREE.MeshBasicMaterial({ map: arrowTex(kind), transparent: true, alphaTest: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 2; mesh.name = 'road_arrows_' + kind; grp.add(mesh); stats.meshes++;
  }

  stats.colliders = m.colliders.length - col0;
  const api = { info, stats, signs, gates, barriers: segsInfo, names: info.names, roadName };
  m.cityscape = api;
  return api;
}
