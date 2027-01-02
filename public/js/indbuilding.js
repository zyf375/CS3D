// ═══════════════════════════════════════════════════════════
// v4.21：T 组织 8 处产业据点 → 真正的产业楼房（可进入 · 有碰撞 · 室内陈设 · 屋顶造型）
// v4.66：产业扩充到 14 个行业（新增 6 种专属建筑：拆解场 / 铸造厂 / 赌场 / 黑诊所 / 中继站 / 温室种植场）
//   buildIndustryBuilding(ctx) → refs { signMats, beacons, rings, coreMats, core, coreL }
//   ctx: { ind, mat, signTex, bannerMat, solid, col }
//   局部坐标：正面（大门）= +Z；占地 13m(x) × 10m(z)；一层通顶 + 屋顶专属造型；核心终端在室内后墙正中
//   全部静态几何按材质合并（每种材质 1 个 Mesh），8 栋楼合计 ~100 draw call
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const W = 13, D = 10, T = 0.36, FY = 0.18;
export const IND_CORE_L = [0, -4.05];

/* 材质库（标准 PBR 色板；'b:RRGGBB' = 自发光 Basic 材质） */
const MD = {
  concrete:  { c: 0x74777d, r: 0.92, m: 0.05 },
  concreteD: { c: 0x3d4148, r: 0.9,  m: 0.08 },
  concreteL: { c: 0xa4a8ae, r: 0.88, m: 0.04 },
  brick:     { c: 0x7c4a3b, r: 0.92, m: 0.03 },
  brickD:    { c: 0x55312a, r: 0.92, m: 0.03 },
  steel:     { c: 0x555c66, r: 0.42, m: 0.75 },
  steelD:    { c: 0x24282e, r: 0.5,  m: 0.7 },
  steelL:    { c: 0x9aa3ad, r: 0.32, m: 0.85 },
  steelB:    { c: 0x41546b, r: 0.5,  m: 0.65 },
  white:     { c: 0xd9dde3, r: 0.55, m: 0.1 },
  gold:      { c: 0xd8a441, r: 0.3,  m: 0.88 },
  wood:      { c: 0x6e4e30, r: 0.85, m: 0.03 },
  woodD:     { c: 0x3c2a1a, r: 0.85, m: 0.03 },
  corr:      { c: 0x5d6875, r: 0.5,  m: 0.55 },
  corrR:     { c: 0x7a3a30, r: 0.55, m: 0.45 },
  roof:      { c: 0x2b2f36, r: 0.88, m: 0.1 },
  glass:     { c: 0x8ecdf0, r: 0.08, m: 0.55, t: 1, o: 0.34 },
  glassD:    { c: 0x14202b, r: 0.12, m: 0.6, t: 1, o: 0.82 },
  rubber:    { c: 0x15171a, r: 0.95, m: 0.02 },
  green:     { c: 0x2f9462, r: 0.5,  m: 0.25 },
  red:       { c: 0xa62d2d, r: 0.55, m: 0.3 },
  orange:    { c: 0xd06a22, r: 0.6,  m: 0.2 },
  blue:      { c: 0x2b5c9e, r: 0.6,  m: 0.25 },
  yellow:    { c: 0xd9b52c, r: 0.6,  m: 0.2 },
  copper:    { c: 0xb36b3c, r: 0.4,  m: 0.8 },
  paper:     { c: 0xe9e3d3, r: 0.9,  m: 0.0 },
  marble:    { c: 0xcfd3d8, r: 0.22, m: 0.15 },
  chemical:  { c: 3, r: 0.3, m: 0.0, t: 1, o: 0.6, e: 0x1b9a5c, ei: 0.8, cc: 0x3ee08a },
  tire:      { c: 0x141518, r: 0.96, m: 0.0 },
  soil:      { c: 0x3d2b1d, r: 1.0,  m: 0.0 },
};

/* ───────────── 几何合并套件 ───────────── */
class Kit {
  constructor() { this.buckets = new Map(); this.mats = new Map(); this.raws = []; }
  m(key) {
    let mm = this.mats.get(key); if (mm) return mm;
    if (key.startsWith('b:')) { mm = new THREE.MeshBasicMaterial({ color: parseInt(key.slice(2), 16), toneMapped: false }); }
    else {
      const d = MD[key]; if (!d) throw new Error('indbuilding mat ' + key);
      mm = new THREE.MeshStandardMaterial({ color: d.cc || d.c, roughness: d.r, metalness: d.m, ...(d.e ? { emissive: d.e, emissiveIntensity: d.ei ?? 1 } : {}) });
      if (d.t) { mm.transparent = true; mm.opacity = d.o; mm.depthWrite = false; }
    }
    this.mats.set(key, mm); return mm;
  }
  put(key, geo, mtx) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.applyMatrix4(mtx);
    const mm = this.m(key); let a = this.buckets.get(mm); if (!a) { a = []; this.buckets.set(mm, a); }
    a.push(geo);
  }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')); mtx.setPosition(x, y, z);
    this.put(key, new THREE.BoxGeometry(w, h, d), mtx);
  }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')); mtx.setPosition(x, y, z);
    this.put(key, new THREE.CylinderGeometry(rt, rb, h, seg), mtx);
  }
  cone(key, r, h, seg, x, y, z, ry = 0) {
    const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, 0, 'YXZ')); mtx.setPosition(x, y, z);
    this.put(key, new THREE.ConeGeometry(r, h, seg), mtx);
  }
  sph(key, r, x, y, z, sx = 1, sy = 1, sz = 1, cut = 0) {
    const geo = cut ? new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, cut) : new THREE.SphereGeometry(r, 12, 9);
    this.put(key, geo, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
  }
  torus(key, R, r, x, y, z, rx = Math.PI / 2, ry = 0) {
    const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')); mtx.setPosition(x, y, z);
    this.put(key, new THREE.TorusGeometry(R, r, 8, 18), mtx);
  }
  pipe(key, x0, y0, z0, x1, y1, z1, r, seg = 8) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const dir = b.clone().sub(a); const len = dir.length(); if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5);
    this.put(key, new THREE.CylinderGeometry(r, r, len, seg), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  }
  prism(key, pts, depth, x, y, z, ry = 0) {
    const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); geo.translate(0, 0, -depth / 2);
    const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, 0, 'YXZ')); mtx.setPosition(x, y, z);
    this.put(key, geo, mtx);
  }
  raw(mesh) { this.raws.push(mesh); return mesh; }
  flush(group) {
    for (const [mat, arr] of this.buckets) {
      if (!arr.length) continue;
      let mesh = null;
      if (arr.length === 1) mesh = new THREE.Mesh(arr[0], mat);
      else { const mg = mergeGeometries(arr, false); if (mg) mesh = new THREE.Mesh(mg, mat); }
      if (mesh) { mesh.castShadow = false; mesh.receiveShadow = false; group.add(mesh); if (arr.length > 1) for (const g of arr) g.dispose(); }
      else for (const g of arr) { const ms = new THREE.Mesh(g, mat); ms.castShadow = false; group.add(ms); }
    }
    for (const m of this.raws) { m.castShadow = false; group.add(m); }
    this.buckets.clear();
  }
}

/* ───────────── 通用小部件 ───────────── */
function win(k, x, y, z, w, h, axis, frame = 'steelD', glass = 'glass', mullion = true) {
  const t = 0.08, f = 0.1;
  if (axis === 'z') {
    k.box(glass, w, h, t, x, y, z);
    k.box(frame, w + f * 2, f, t + 0.06, x, y + h / 2 + f / 2, z);
    k.box(frame, w + f * 2, f, t + 0.06, x, y - h / 2 - f / 2, z);
    k.box(frame, f, h, t + 0.06, x - w / 2 - f / 2, y, z);
    k.box(frame, f, h, t + 0.06, x + w / 2 + f / 2, y, z);
    if (mullion) k.box(frame, 0.05, h, t + 0.04, x, y, z);
  } else {
    k.box(glass, t, h, w, x, y, z);
    k.box(frame, t + 0.06, f, w + f * 2, x, y + h / 2 + f / 2, z);
    k.box(frame, t + 0.06, f, w + f * 2, x, y - h / 2 - f / 2, z);
    k.box(frame, t + 0.06, h, f, x, y, z - w / 2 - f / 2);
    k.box(frame, t + 0.06, h, f, x, y, z + w / 2 + f / 2);
    if (mullion) k.box(frame, t + 0.04, h, 0.05, x, y, z);
  }
}
function lamp(k, x, y, z, w = 1.4, d = 0.34, col = 'b:fff0d2') {
  k.box('steelD', w + 0.12, 0.12, d + 0.12, x, y + 0.08, z);
  k.box(col, w, 0.06, d, x, y - 0.01, z);
}
function crate(k, x, y, z, w, h, d, mat = 'wood', ry = 0) {
  k.box(mat, w, h, d, x, y + h / 2, z, ry);
  k.box('steelD', w + 0.04, 0.06, d + 0.04, x, y + h - 0.04, z, ry);
  k.box('steelD', w + 0.04, 0.06, d + 0.04, x, y + 0.04, z, ry);
}
function barrel(k, x, y, z, mat = 'red', h = 0.92, r = 0.32) {
  k.cyl(mat, r, r, h, 14, x, y + h / 2, z);
  k.cyl('steelD', r + 0.015, r + 0.015, 0.06, 14, x, y + h * 0.78, z);
  k.cyl('steelD', r + 0.015, r + 0.015, 0.06, 14, x, y + h * 0.25, z);
}
function table(k, x, y, z, w, d, h = 0.88, mat = 'steel', ry = 0) {
  k.box(mat, w, 0.08, d, x, y + h, z, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const lx = sx * (w / 2 - 0.09), lz = sz * (d / 2 - 0.09);
    k.box('steelD', 0.08, h, 0.08, x + lx * c + lz * s, y + h / 2, z - lx * s + lz * c, ry);
  }
}
function shelf(k, x, y, z, w, h, d, levels, mat = 'steel', ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const sx of [-1, 1]) { const lx = sx * (w / 2 - 0.04); k.box(mat, 0.07, h, d, x + lx * c, y + h / 2, z - lx * s, ry); }
  for (let i = 0; i <= levels; i++) { const yy = y + 0.1 + (h - 0.16) * i / levels; k.box(mat, w, 0.05, d, x, yy, z, ry); }
}
function weaponRack(k, x, y, z, w, ry) {
  const N = 'b:ff8a3c';
  k.box('steelD', w + 0.2, 2.1, 0.14, x, y + 1.15, z, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let r = 0; r < 3; r++) {
    const yy = y + 0.75 + r * 0.58;
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * (w / 3);
      const px = x + lx * c + 0.16 * s, pz = z - lx * s + 0.16 * c;
      k.box('steelL', 0.06, 0.07, 0.62, px, yy, pz, ry);            // 枪身
      k.box('steelD', 0.045, 0.26, 0.09, px, yy - 0.14, pz + 0.05 * c, ry);  // 弹匣
      k.box('woodD', 0.055, 0.1, 0.28, px, yy, pz - 0.08, ry);
    }
    k.box(N, w, 0.035, 0.03, x + 0.08 * s, y + 0.42 + r * 0.58, z + 0.08 * c, ry);
  }
}
function serverRack(k, x, y, z, ry, led = 'b:7be7ff') {
  k.box('steelD', 0.85, 2.1, 0.8, x, y + 1.05, z, ry);
  k.box('steel', 0.9, 0.08, 0.85, x, y + 2.12, z, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let r = 0; r < 7; r++) {
    const lz = 0.42;
    k.box(led, 0.5, 0.035, 0.03, x + lz * s, y + 0.35 + r * 0.24, z + lz * c, ry);
    k.box(r % 3 ? 'b:ff5a3c' : led, 0.05, 0.05, 0.03, x + (0.3 * (r % 2 ? 1 : -1)) + lz * s, y + 0.35 + r * 0.24, z + lz * c, ry);
  }
}
function monitor(k, x, y, z, ry, screen = 'b:6be0ff', w = 0.86, h = 0.5) {
  const c = Math.cos(ry), s = Math.sin(ry);
  k.box('steelD', w, h, 0.07, x, y, z, ry);
  k.box(screen, w - 0.1, h - 0.1, 0.03, x + 0.045 * s, y, z + 0.045 * c, ry);
  k.box('steelD', 0.1, 0.1, 0.1, x, y - h / 2 - 0.04, z, ry);
}
function chair(k, x, y, z, ry, mat = 'steelD') {
  k.box(mat, 0.48, 0.07, 0.48, x, y + 0.46, z, ry);
  k.box(mat, 0.46, 0.5, 0.07, x - 0.22 * Math.sin(ry), y + 0.75, z - 0.22 * Math.cos(ry), ry);
  k.box('steelD', 0.07, 0.44, 0.07, x, y + 0.22, z);
}
function tire(k, x, y, z, rx = Math.PI / 2, R = 0.34) { k.torus('tire', R, 0.15, x, y, z, rx); k.torus('steelL', R * 0.55, 0.04, x, y, z, rx); }

/* ───────────── 楼体基础：地坪 / 墙 / 室内地板 ───────────── */
function baseGround(k, solid, ringKey, N) {
  k.box('concreteD', 17.6, 0.7, 14.6, 0, -0.25, 0.8);                   // 场地地坪（含裙边）
  solid(-8.8, -6.5, 8.8, 8.1, -0.7, 0.10, 'concrete');
  k.box('concreteL', 17.3, 0.03, 14.3, 0, 0.105, 0.8);                 // 地坪压光面
  // 场地发光边条 + 入口步道
  k.box(ringKey, 17.4, 0.035, 0.16, 0, 0.115, 7.95);
  k.box(ringKey, 17.4, 0.035, 0.16, 0, 0.115, -6.35);
  k.box(ringKey, 0.16, 0.035, 14.3, -8.62, 0.115, 0.8);
  k.box(ringKey, 0.16, 0.035, 14.3, 8.62, 0.115, 0.8);
  k.box(N, 2.2, 0.02, 2.6, 0, 0.125, 6.7);
  // 室内地台
  k.box('concreteL', W - T * 2, 0.08, D - T * 2, 0, FY - 0.04, 0);
  solid(-W / 2 + T, -D / 2 + T, W / 2 - T, D / 2 - T, 0.02, FY, 'concrete');
  // 门槛踏步
  k.box('concreteL', 3.4, 0.08, 0.9, 0, 0.13, D / 2 + 0.5);
}
function shell(k, solid, o) {
  const { H, wall, doorW = 2.8, doorH = 3.0, colMat = 'concrete' } = o;
  const hw = W / 2, hd = D / 2, th = T;
  k.box(wall, W, H - FY, th, 0, (FY + H) / 2, -(hd - th / 2));
  solid(-hw, -hd, hw, -(hd - th), FY, H, colMat);
  for (const sx of [-1, 1]) {
    k.box(wall, th, H - FY, D, sx * (hw - th / 2), (FY + H) / 2, 0);
    solid(sx < 0 ? -hw : hw - th, -hd, sx < 0 ? -hw + th : hw, hd, FY, H, colMat);
  }
  k.box(wall, hw - doorW / 2, H - FY, th, -(hw + doorW / 2) / 2, (FY + H) / 2, hd - th / 2);
  k.box(wall, hw - doorW / 2, H - FY, th, (hw + doorW / 2) / 2, (FY + H) / 2, hd - th / 2);
  k.box(wall, doorW, H - FY - doorH, th, 0, FY + doorH + (H - FY - doorH) / 2, hd - th / 2);
  solid(-hw, hd - th, -doorW / 2, hd, FY, H, colMat);
  solid(doorW / 2, hd - th, hw, hd, FY, H, colMat);
  solid(-doorW / 2, hd - th, doorW / 2, hd, FY + doorH, H, colMat);
  // 屋顶板（兼室内天花板）
  k.box('roof', W + 0.36, 0.3, D + 0.36, 0, H + 0.15, 0);
  // 门框 + 门套
  const fw = 0.16;
  k.box('steelD', doorW + fw * 2, fw, th + 0.12, 0, FY + doorH + fw / 2, hd - th / 2);
  for (const sx of [-1, 1]) k.box('steelD', fw, doorH, th + 0.12, sx * (doorW / 2 + fw / 2), FY + doorH / 2, hd - th / 2);
}
function glassDoors(k, doorW, doorH, open = 0.62) {
  // 双开玻璃门（向外敞开）：铰链在门框两侧，门扇绕 Y 旋出
  for (const sx of [-1, 1]) {
    const lw = doorW / 2 - 0.04, a = sx * open, hx = sx * (doorW / 2), hz = D / 2 - 0.12;
    const px = hx - sx * (lw / 2) * Math.cos(a), pz = hz + (lw / 2) * Math.sin(open);
    k.box('glass', lw, doorH - 0.2, 0.05, px, FY + doorH / 2 - 0.02, pz, a);
    k.box('steelD', lw + 0.06, 0.09, 0.08, px, FY + doorH - 0.12, pz, a);
    k.box('steelD', lw + 0.06, 0.09, 0.08, px, FY + 0.1, pz, a);
    const hx2 = hx - sx * lw * Math.cos(a), hz2 = hz + lw * Math.sin(open);
    k.box('steelL', 0.05, 0.5, 0.1, hx2, FY + 1.25, hz2, a);
  }
}
function facadeSign(k, refs, matF, matB, y, sw, zOff = 0.24, back = true) {
  const sh = sw / 4;
  k.box('steelD', sw + 0.3, sh + 0.24, 0.24, 0, y, D / 2 + zOff - 0.1);
  k.box('b:' + refs.hex, sw + 0.44, 0.07, 0.3, 0, y + sh / 2 + 0.22, D / 2 + zOff - 0.06);
  k.box('b:' + refs.hex, sw + 0.44, 0.07, 0.3, 0, y - sh / 2 - 0.22, D / 2 + zOff - 0.06);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), matF); pf.position.set(0, y, D / 2 + zOff + 0.03); k.raw(pf);
  if (back) { const pb = new THREE.Mesh(new THREE.PlaneGeometry(sw * 0.82, sh * 0.82), matB); pb.position.set(0, y, -(D / 2 + 0.2)); pb.rotation.y = Math.PI; k.raw(pb); }
  return { y, sh };
}
function roofBillboard(k, mat, N, yBase, yOff = 2.1, z = D / 2 - 1.2) {
  const sw = 8.8, sh = 2.2, by = yBase + yOff + sh / 2;
  for (const sx of [-3.5, 3.5]) k.box('steelD', 0.16, yOff + sh, 0.16, sx, yBase + (yOff + sh) / 2, z);
  k.box('steelD', 0.1, 0.1, 4.2, -3.5, yBase + yOff + 0.5, z - 1.7, 0, -0.55, 0);
  k.box('steelD', 0.1, 0.1, 4.2, 3.5, yBase + yOff + 0.5, z - 1.7, 0, -0.55, 0);
  k.box('steelD', sw + 0.26, sh + 0.22, 0.16, 0, by, z);
  k.box(N, sw + 0.36, 0.08, 0.2, 0, by + sh / 2 + 0.16, z);
  k.box(N, sw + 0.36, 0.08, 0.2, 0, by - sh / 2 - 0.16, z);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat); pf.position.set(0, by, z + 0.1); k.raw(pf);
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat); pb.position.set(0, by, z - 0.1); pb.rotation.y = Math.PI; k.raw(pb);
}
function banners(k, refs, bannerMat, xs = [-5.4, 5.4], z = 6.6, h = 4.6, bw = 1.0, bh = 2.6) {
  for (const bx of xs) {
    k.cyl('steelD', 0.06, 0.08, h, 10, bx, 0.1 + h / 2, z);
    k.cyl('gold', 0.11, 0.11, 0.14, 10, bx, 0.12, z);
    k.sph('gold', 0.11, bx, 0.1 + h + 0.06, z);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bannerMat);
    b.position.set(bx + (bx < 0 ? 0.55 : -0.55), 0.1 + h - bh / 2 - 0.25, z + 0.06); b.rotation.y = bx < 0 ? 0.22 : -0.22;
    k.raw(b);
  }
}
function beacons(k, refs, N, roofY) {
  for (const lx of [-(W / 2 - 0.9), W / 2 - 0.9]) {
    const m = new THREE.MeshBasicMaterial({ color: refs.col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.62, 50, 10, 1, true), m);
    beam.position.set(lx, roofY + 25, -(D / 2 - 0.9)); k.raw(beam);
    refs.beacons.push(beam, m);
    k.box('steelD', 0.7, 0.4, 0.7, lx, roofY + 0.2, -(D / 2 - 0.9));
    k.box(N, 0.5, 0.1, 0.5, lx, roofY + 0.42, -(D / 2 - 0.9));
  }
}
function parapet(k, mat, y, h = 0.7, t = 0.28) {
  k.box(mat, W + 0.4, h, t, 0, y + h / 2, D / 2 + 0.04);
  k.box(mat, W + 0.4, h, t, 0, y + h / 2, -(D / 2 + 0.04));
  k.box(mat, t, h, D + 0.4, W / 2 + 0.04, y + h / 2, 0);
  k.box(mat, t, h, D + 0.4, -(W / 2 + 0.04), y + h / 2, 0);
}
function acUnit(k, x, y, z, ry = 0) {
  k.box('steelL', 1.5, 0.95, 0.95, x, y + 0.55, z, ry);
  k.box('steelD', 1.56, 0.08, 1.0, x, y + 1.05, z, ry);
  k.cyl('steelD', 0.36, 0.36, 0.06, 14, x, y + 0.58, z, Math.PI / 2, ry);
  k.box('steelD', 0.12, 0.16, 0.9, x - 0.55, y + 0.08, z, ry);
  k.box('steelD', 0.12, 0.16, 0.9, x + 0.55, y + 0.08, z, ry);
}
function gableRoofX(k, mat, H, rise = 1.8, ov = 0.5) {
  // 屋脊沿 x 方向：前后两片坡面 + 两端山墙三角
  const hd = D / 2 + ov, len = Math.hypot(hd, rise), ang = Math.atan2(rise, hd);
  k.box(mat, W + 0.7, 0.14, len, 0, H + rise / 2 - 0.02, hd / 2, 0, ang);
  k.box(mat, W + 0.7, 0.14, len, 0, H + rise / 2 - 0.02, -hd / 2, 0, -ang);
  k.box('steelD', W + 0.8, 0.16, 0.34, 0, H + rise + 0.04, 0);
  for (const sx of [-1, 1]) k.prism('roof', [[-D / 2, 0], [D / 2, 0], [0, rise]], T, sx * (W / 2 - T / 2), H, 0, Math.PI / 2);
}
function gableRoofZ(k, mat, H, rise = 1.9, ov = 0.5) {
  const hw = W / 2 + ov, len = Math.hypot(hw, rise), ang = Math.atan2(rise, hw);
  k.box(mat, len, 0.14, D + 0.7, hw / 2, H + rise / 2 - 0.02, 0, 0, 0, -ang);
  k.box(mat, len, 0.14, D + 0.7, -hw / 2, H + rise / 2 - 0.02, 0, 0, 0, ang);
  k.box('steelD', 0.34, 0.16, D + 0.8, 0, H + rise + 0.04, 0);
  for (const sz of [-1, 1]) k.prism('roof', [[-W / 2, 0], [W / 2, 0], [0, rise]], T, 0, H, sz * (D / 2 - T / 2), 0);
}

/* ═══════════════════════ 8 种产业楼 ═══════════════════════ */
const KINDS = {};

/* 1. 黑火兵工厂 —— 锯齿天窗钢构厂房 + 双烟囱 */
KINDS.arms = (k, ctx, refs, N) => {
  const H = 6.4, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'steel', doorW: 3.2, doorH: 3.2, colMat: 'metal' });
  glassDoors(k, 3.2, 3.2, 0.7);
  // 钢结构立柱 + 腰线
  for (const x of [-5.2, -2.6, 2.6, 5.2]) { k.box('steelD', 0.34, H + 0.1, 0.12, x, H / 2, D / 2 + 0.02); k.box('steelD', 0.34, H + 0.1, 0.12, x, H / 2, -(D / 2 + 0.02)); }
  for (const sx of [-1, 1]) for (const z of [-3, 0, 3]) k.box('steelD', 0.12, H + 0.1, 0.34, sx * (W / 2 + 0.02), H / 2, z);
  k.box('concreteD', W + 0.16, 0.9, D + 0.16, 0, 0.55, 0);
  k.box(N, W + 0.2, 0.07, 0.1, 0, 1.05, D / 2 + 0.1);
  // 高窗
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), H - 1.5, -2.7, 2.0, 1.1, 'x'); win(k, sx * (W / 2 + 0.03), H - 1.5, 0, 2.0, 1.1, 'x'); win(k, sx * (W / 2 + 0.03), H - 1.5, 2.7, 2.0, 1.1, 'x'); }
  win(k, -3.7, H - 1.5, -(D / 2 + 0.03), 2.4, 1.1, 'z'); win(k, 3.7, H - 1.5, -(D / 2 + 0.03), 2.4, 1.1, 'z');
  // 锯齿天窗屋顶（3 齿 · 后高前低 + 竖向采光带）
  for (const cx of [-4.35, 0, 4.35]) {
    k.box('corr', 4.3, 0.14, 10.7, cx, H + 0.3 + 0.65, 0, 0, 0.125);
    k.box('glassD', 4.3, 1.3, 0.1, cx, H + 0.3 + 0.65, -5.3);
    k.box(N, 4.3, 0.08, 0.12, cx, H + 0.3 + 1.32, -5.3);
    k.box('steelD', 0.16, 1.4, 0.16, cx - 2.1, H + 0.95, -5.3);
  }
  // 双烟囱 + 排风
  for (const [cx, cz, ch] of [[-4.9, -3.6, 3.4], [-3.4, -4.2, 2.4]]) {
    k.cyl('brickD', 0.5, 0.62, ch, 12, cx, H + 0.3 + ch / 2, cz);
    k.cyl('red', 0.56, 0.56, 0.3, 12, cx, H + 0.3 + ch - 0.55, cz);
    k.cyl('steelD', 0.56, 0.56, 0.14, 12, cx, H + 0.3 + ch, cz);
  }
  acUnit(k, 3.4, H + 0.3, 1.2); k.cyl('steelD', 0.5, 0.5, 1.6, 12, 4.9, H + 1.1, -1.0); k.cyl('steelL', 0.72, 0.72, 0.12, 12, 4.9, H + 1.95, -1.0);
  facadeSign(k, refs, refs.matF, refs.matB, H - 1.55, 8.0);
  roofBillboard(k, refs.matF, N, H + 0.3);
  // 室外：木箱 / 油桶 / 托盘
  crate(k, -6.4, 0.10, 6.4, 1.1, 0.9, 1.0, 'wood', 0.2); crate(k, -6.3, 1.0, 6.5, 0.8, 0.7, 0.8, 'steelD', -0.15);
  crate(k, 6.5, 0.10, 6.2, 1.0, 0.8, 1.1, 'wood', -0.25); crate(k, 6.6, 0.10, 4.9, 0.8, 0.6, 0.8, 'steelD', 0.3);
  barrel(k, -7.2, 0.10, 4.4, 'red'); barrel(k, -7.9, 0.10, 5.1, 'steelB'); barrel(k, 7.4, 0.10, 7.2, 'red');
  banners(k, refs, ctx.bannerMat);
  beacons(k, refs, N, H + 1.6);
  // ── 室内：工作台 / 枪架 / 弹药箱 / 钢柱 ──
  for (const sx of [-1, 1]) { k.box('steelD', 0.28, H - FY, 0.28, sx * 3.3, (FY + H) / 2, -0.4); k.box('steelD', 0.08, H - FY, 0.5, sx * 3.3, (FY + H) / 2, -0.4); }
  k.box('steelD', 6.8, 0.3, 0.3, 0, H - 0.4, -0.4);
  table(k, -5.0, FY, -0.8, 1.4, 4.4, 0.92, 'steel');
  for (let i = 0; i < 4; i++) { k.box('steelD', 0.5, 0.3, 0.36, -4.9, FY + 1.12, -2.5 + i * 1.05); k.box('orange', 0.3, 0.08, 0.2, -4.9, FY + 1.3, -2.5 + i * 0.5 + 0.5); }
  k.cyl('steelL', 0.09, 0.09, 0.6, 10, -5.4, FY + 1.25, 1.2, 0, 0, Math.PI / 2);
  weaponRack(k, 6.1, FY, -2.2, 2.6, -Math.PI / 2); weaponRack(k, 6.1, FY, 1.4, 2.6, -Math.PI / 2);
  crate(k, -4.9, FY, 3.4, 1.0, 0.75, 0.9, 'wood', 0.1); crate(k, -5.0, FY + 0.75, 3.5, 0.8, 0.6, 0.7, 'steelD', -0.2);
  crate(k, 4.9, FY, 3.9, 1.1, 0.7, 0.9, 'wood', -0.15); barrel(k, 5.5, FY, 3.0, 'orange'); barrel(k, 4.3, FY, 3.0, 'steelB');
  table(k, 4.7, FY, -0.6, 1.2, 2.2, 0.9, 'steelB');   // 装配台
  monitor(k, 4.6, FY + 1.35, -0.6, -Math.PI / 2, N, 0.8, 0.45);
  lamp(k, -2.4, H - 0.12, -2.2); lamp(k, 2.4, H - 0.12, -2.2); lamp(k, 0, H - 0.12, 1.6); lamp(k, -2.4, H - 0.12, 2.6, 1.0, 0.3); lamp(k, 2.4, H - 0.12, 2.6, 1.0, 0.3);
};

/* 2. 灰烬制药实验室 —— 白色洁净实验楼 + 屋顶储罐 / 天窗 */
KINDS.chem = (k, ctx, refs, N) => {
  const H = 6.0, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  k.box('marble', W - T * 2, 0.03, D - T * 2, 0, FY + 0.005, 0);      // 抛光地面
  shell(k, solid, { H, wall: 'white', doorW: 3.0, doorH: 3.0 });
  glassDoors(k, 3.0, 3.0, 0.62);
  k.box('concreteL', W + 0.18, 0.7, D + 0.18, 0, 0.5, 0);            // 勒脚
  k.box('green', W + 0.2, 0.1, 0.1, 0, 0.92, D / 2 + 0.12);
  // 正面玻璃带（左右各 3 格）
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) win(k, sx * (2.2 + i * 1.55), 3.8, D / 2 + 0.02, 1.34, 1.0, 'z', 'steelL', 'glass');
  // 侧墙：下层 2 窗 + 上层长窗；背面长窗
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), 2.2, -2.5, 2.2, 1.5, 'x', 'steelL'); win(k, sx * (W / 2 + 0.03), 2.2, 2.5, 2.2, 1.5, 'x', 'steelL'); win(k, sx * (W / 2 + 0.03), 4.6, 0, 5.0, 0.9, 'x', 'steelL'); }
  win(k, 0, 2.4, -(D / 2 + 0.03), 4.0, 1.6, 'z', 'steelL');
  // 屋顶：女儿墙 + 2 储罐 + 天窗 + 空调 + 管线
  parapet(k, 'white', H + 0.3, 0.85); k.box('green', W + 0.44, 0.08, 0.3, 0, H + 1.16, D / 2 + 0.04);
  for (const [tx, tz] of [[-4.2, -2.2], [-2.4, -3.2]]) {
    k.cyl('white', 0.95, 0.95, 2.5, 18, tx, H + 0.3 + 1.25, tz);
    k.cyl('green', 0.97, 0.97, 0.32, 18, tx, H + 0.3 + 1.5, tz);
    k.sph('white', 0.95, tx, H + 0.3 + 2.5, tz, 1, 0.36, 1);
    k.pipe('steelL', tx, H + 0.3 + 0.4, tz, tx + 1.2, H + 0.3 + 0.25, tz + 1.4, 0.09);
  }
  k.box('glass', 3.2, 0.2, 2.0, 1.8, H + 0.42, 1.2); k.box('steelL', 3.4, 0.14, 0.14, 1.8, H + 0.44, 1.2); k.box('steelL', 0.14, 0.14, 2.2, 1.8, H + 0.44, 1.2);
  acUnit(k, 4.4, H + 0.3, 2.2); acUnit(k, 4.4, H + 0.3, -2.2, 0.0);
  k.pipe('steelL', -5.2, H + 0.9, 3.0, 5.2, H + 0.9, 3.0, 0.1); k.cyl('green', 0.16, 0.16, 1.4, 10, 3.2, H + 1.0, 3.0);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.62, 7.6);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.0, -1.6);
  // 室外：试剂桶 / 管线
  for (const [bx, bz, m] of [[-6.4, 6.2, 'white'], [-7.1, 6.6, 'white'], [-6.7, 5.4, 'green']]) barrel(k, bx, 0.10, bz, m, 0.95, 0.33);
  k.pipe('steelL', -W / 2 - 0.12, 5.2, 4.4, -W / 2 - 0.12, 0.6, 4.4, 0.1); k.pipe('steelL', W / 2 + 0.12, 5.2, 4.4, W / 2 + 0.12, 0.6, 4.4, 0.1);
  banners(k, refs, ctx.bannerMat);
  beacons(k, refs, N, H + 0.9);
  // ── 室内：实验台 / 通风柜 / 培养罐 / 试剂架 ──
  table(k, -4.9, FY, -1.2, 1.5, 4.6, 0.94, 'white');
  for (let i = 0; i < 6; i++) {
    const z = -3.0 + i * 0.8;
    k.cyl('chemical', 0.09, 0.11, 0.3, 10, -5.1, FY + 1.13, z); k.cyl('steelL', 0.05, 0.05, 0.14, 8, -5.1, FY + 1.32, z);
    if (i % 2 === 0) { k.cyl('chemical', 0.07, 0.09, 0.22, 10, -4.6, FY + 1.09, z + 0.2); k.box('steelL', 0.26, 0.2, 0.3, -4.5, FY + 1.08, z - 0.15); }
  }
  k.box('white', 1.6, 2.4, 2.6, 5.0, FY + 1.2, -2.4);                 // 通风柜
  k.box('glassD', 1.2, 1.2, 0.06, 4.18, FY + 1.55, -2.4, Math.PI / 2);
  k.box('b:9dffc8', 0.04, 0.05, 1.9, 4.15, FY + 2.2, -2.4, Math.PI / 2);
  k.box('steelL', 1.7, 0.14, 2.7, 5.0, FY + 2.46, -2.4);
  for (const [tx, tz] of [[-1.9, -3.6], [1.9, -3.6]]) {
    k.cyl('chemical', 0.5, 0.5, 1.7, 16, tx, FY + 0.85, tz); k.cyl('steelL', 0.56, 0.56, 0.16, 16, tx, FY + 1.78, tz); k.cyl('steelD', 0.6, 0.6, 0.14, 16, tx, FY + 0.07, tz);
    k.pipe('steelL', tx, FY + 1.9, tz, tx, H - FY - 0.1, tz, 0.06);
  }
  shelf(k, 5.75, FY, 1.8, 0.7, 2.2, 2.4, 4, 'white', Math.PI / 2);
  for (let i = 0; i < 8; i++) k.box(i % 3 === 0 ? 'green' : (i % 3 === 1 ? 'paper' : 'blue'), 0.14, 0.22, 0.14, 5.75, FY + 0.35 + (i % 4) * 0.53, 0.9 + (i >> 2) * 1.2 + (i % 2) * 0.25);
  table(k, 3.4, FY, 1.6, 1.3, 2.2, 0.92, 'white'); monitor(k, 3.4, FY + 1.2, 1.2, 0, 'b:9dffc8', 0.8, 0.45); chair(k, 3.4, FY, 2.1, Math.PI);
  k.box('green', 0.5, 0.02, 8.4, 1.7, FY + 0.02, -0.2);
  lamp(k, -2.6, H - 0.12, -1.6, 1.8, 0.3, 'b:e6fff0'); lamp(k, 2.6, H - 0.12, -1.6, 1.8, 0.3, 'b:e6fff0'); lamp(k, 0, H - 0.12, 2.0, 1.6, 0.3, 'b:e6fff0');
};

/* 3. 夜潮走私码头 —— 波纹钢坡顶仓库 + 屋顶吊机 / 集装箱 */
KINDS.smuggle = (k, ctx, refs, N) => {
  const H = 5.6, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'corr', doorW: 4.2, doorH: 3.5, colMat: 'metal' });
  for (const sx of [-1, 1]) for (const z of [-(D / 2), -1.6, 1.6, D / 2]) k.box('steelD', 0.22, H + 0.1, 0.22, sx * (W / 2 + 0.04), H / 2, z);
  k.box('concreteD', W + 0.14, 1.0, D + 0.14, 0, 0.6, 0);            // 防撞墙裙
  k.box('yellow', W + 0.2, 0.14, 0.08, 0, 1.12, D / 2 + 0.1);
  // 卷帘门（半卷起）+ 卷轴
  k.cyl('steel', 0.26, 0.26, 4.4, 14, 0, FY + 3.62, D / 2 + 0.36, 0, 0, Math.PI / 2);
  k.box('steel', 4.2, 0.55, 0.08, 0, FY + 3.32, D / 2 + 0.24);
  for (let i = 0; i < 5; i++) k.box('steelD', 4.2, 0.03, 0.1, 0, FY + 3.08 + i * 0.11, D / 2 + 0.24);
  // 侧窗
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), H - 1.3, -2.2, 1.8, 0.9, 'x'); win(k, sx * (W / 2 + 0.03), H - 1.3, 1.6, 1.8, 0.9, 'x'); }
  win(k, 0, H - 1.3, -(D / 2 + 0.03), 3.6, 1.0, 'z');
  // 人字坡顶 + 屋顶集装箱 + 吊机
  gableRoofX(k, 'corr', H + 0.3, 1.8, 0.55);
  k.box('blue', 2.5, 2.3, 2.5, 3.9, H + 0.3 + 1.0 + 0.6, -2.2); k.box('steelD', 2.56, 0.12, 2.56, 3.9, H + 0.3 + 2.75 + 0.3, -2.2);
  for (let i = 0; i < 4; i++) k.box('steelD', 2.54, 2.3, 0.06, 3.9, H + 0.3 + 1.0 + 0.6, -2.2 - 0.9 + i * 0.6);
  k.cyl('steelD', 0.22, 0.26, 4.2, 12, -5.4, H + 0.3 + 2.1, -3.4);
  k.box('steelD', 0.3, 0.3, 5.0, -5.4, H + 0.3 + 4.1, -0.9);          // 吊臂
  k.box(N, 0.12, 0.12, 5.0, -5.4, H + 0.3 + 4.28, -0.9);
  k.pipe('steelD', -5.4, H + 0.3 + 4.0, 1.4, -5.4, H + 0.3 + 2.0, 1.4, 0.03);
  k.box('orange', 0.5, 0.32, 0.5, -5.4, H + 0.3 + 1.85, 1.4);
  acUnit(k, -1.4, H + 0.3, 2.4, Math.PI);
  facadeSign(k, refs, refs.matF, refs.matB, H - 1.05, 6.4);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.2, -1.2);
  // 室外：集装箱 + 浮筒 + 木箱
  k.box('corrR', 2.3, 2.3, 3.8, -7.4, 0.10 + 1.15, 6.2); k.box('steelD', 2.36, 0.12, 3.86, -7.4, 0.10 + 2.36, 6.2);
  for (let i = 0; i < 4; i++) k.box('steelD', 2.34, 2.3, 0.06, -7.4, 0.10 + 1.15, 6.2 - 1.4 + i * 0.93);
  crate(k, 5.4, 0.10, 6.6, 1.2, 1.0, 1.1, 'wood', 0.15); crate(k, 5.6, 1.1, 6.6, 0.85, 0.7, 0.8, 'steelB', -0.2);
  for (const [bx, bz] of [[6.9, 6.2], [7.4, 5.4], [6.4, 5.2]]) barrel(k, bx, 0.10, bz, 'orange', 0.95, 0.34);
  k.pipe('steelL', 6.6, 0.6, 7.2, 7.6, 0.35, 7.2, 0.1);              // 系缆桩
  banners(k, refs, ctx.bannerMat, [-2.9, 2.9], 8.0, 4.4);
  beacons(k, refs, N, H + 2.3);
  // ── 室内：两只集装箱（左右）+ 货箱堆 + 吊钩 ──
  const cont = (cx, cz, L, mat) => {
    k.box(mat, 2.2, 2.5, L, cx, FY + 1.25, cz); k.box('steelD', 2.26, 0.12, L + 0.06, cx, FY + 2.52, cz);
    for (let i = 0; i < Math.floor(L / 0.62); i++) k.box('steelD', 2.24, 2.4, 0.05, cx, FY + 1.25, cz - L / 2 + 0.4 + i * 0.62);
    for (const s of [-1, 1]) k.box('steelD', 0.06, 2.5, 0.06, cx + s * 1.07, FY + 1.25, cz - L / 2 + 0.03), k.box('steelD', 0.06, 2.5, 0.06, cx + s * 1.07, FY + 1.25, cz + L / 2 - 0.03);
    solid(cx - 1.15, cz - L / 2 - 0.05, cx + 1.15, cz + L / 2 + 0.05, FY, FY + 2.6, 'metal');
  };
  cont(-4.7, -1.4, 4.8, 'blue'); cont(4.7, -1.6, 4.6, 'corrR');
  crate(k, -3.0, FY, 3.4, 1.0, 0.8, 0.9, 'wood', 0.2); crate(k, -3.1, FY + 0.8, 3.5, 0.8, 0.6, 0.7, 'steelB', -0.15);
  crate(k, 3.2, FY, 3.4, 1.1, 0.9, 1.0, 'wood', -0.2); crate(k, 3.3, FY + 0.9, 3.4, 0.8, 0.6, 0.8, 'wood', 0.25);
  crate(k, 4.4, FY, 2.6, 0.8, 0.7, 0.8, 'steelB', 0.4); crate(k, -4.4, FY, 2.5, 0.9, 0.7, 0.8, 'wood', -0.3);
  for (const bx of [2.4, 2.9]) barrel(k, bx, FY, -2.0, 'orange', 0.9, 0.3);
  lamp(k, -2.2, H - 0.12, -1.0, 1.6, 0.3, 'b:d8f6ff'); lamp(k, 2.2, H - 0.12, -1.0, 1.6, 0.3, 'b:d8f6ff'); lamp(k, 0, H - 0.12, 2.2, 1.8, 0.3);
};

/* 4. 黑金地下钱庄 —— 古典柱廊 / 山花 / 金顶穹顶银行 */
KINDS.bank = (k, ctx, refs, N) => {
  const H = 6.8, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  k.box('marble', W - T * 2, 0.03, D - T * 2, 0, FY + 0.005, 0);
  shell(k, solid, { H, wall: 'concreteL', doorW: 3.4, doorH: 3.6, colMat: 'concrete' });
  glassDoors(k, 3.4, 3.6, 0.66);
  // 基座 + 金线 + 壁柱
  k.box('marble', W + 0.2, 0.9, D + 0.2, 0, 0.55, 0);
  k.box('gold', W + 0.24, 0.1, D + 0.24, 0, 1.04, 0);
  for (const sx of [-1, 1]) for (const z of [-(D / 2), -2.4, 0, 2.4, D / 2]) k.box('marble', 0.5, H - 1.0, 0.5, sx * (W / 2 + 0.06), (1.0 + H) / 2, z);
  k.box('gold', W + 0.2, 0.12, D + 0.2, 0, H - 0.22, 0);            // 檐口金线
  k.box('concreteL', W + 0.5, 0.3, D + 0.5, 0, H + 0.1, 0);         // 檐口出挑
  // 柱廊：4 根大理石圆柱 + 柱头柱础 + 额枋 + 山花
  for (const cx of [-4.3, -1.9, 1.9, 4.3]) {
    const zc = D / 2 + 1.9;
    k.box('marble', 0.8, 0.28, 0.8, cx, 0.24, zc); k.box('gold', 0.72, 0.08, 0.72, cx, 0.42, zc);
    k.cyl('marble', 0.34, 0.38, H - 0.95, 16, cx, 0.42 + (H - 0.95) / 2, zc);
    for (let i = 0; i < 3; i++) k.cyl('gold', 0.375, 0.375, 0.05, 16, cx, 0.7 + i * 0.42, zc);
    k.box('gold', 0.86, 0.22, 0.86, cx, H - 0.42, zc); k.box('marble', 0.98, 0.16, 0.98, cx, H - 0.26, zc);
  }
  k.box('marble', W + 0.6, 0.72, 2.6, 0, H + 0.28, D / 2 + 1.0);     // 额枋
  k.box('gold', W + 0.66, 0.1, 2.66, 0, H + 0.66, D / 2 + 1.0); k.box('gold', W + 0.66, 0.09, 2.66, 0, H - 0.08, D / 2 + 1.0);
  k.prism('marble', [[-(W / 2 + 0.3), 0], [W / 2 + 0.3, 0], [0, 2.0]], 2.4, 0, H + 0.7, D / 2 + 1.0);
  k.prism('gold', [[-(W / 2 - 0.9), 0.16], [W / 2 - 0.9, 0.16], [0, 1.72]], 0.1, 0, H + 0.7, D / 2 + 2.22);
  // 宽台阶
  k.box('marble', 7.4, 0.12, 3.0, 0, 0.16, D / 2 + 1.5); k.box('marble', 8.4, 0.1, 3.6, 0, 0.11, D / 2 + 1.3);
  // 高窗（金框 + 金栅）
  for (const sx of [-1, 1]) for (const z of [-2.4, 0, 2.4]) win(k, sx * (W / 2 + 0.04), 3.4, z, 1.7, 3.2, 'x', 'gold', 'glassD');
  for (const sx of [-1, 1]) win(k, sx * 5.0, 3.6, D / 2 + 0.03, 1.7, 3.4, 'z', 'gold', 'glassD');
  // 屋顶：女儿墙 + 鼓座 + 金穹顶 + 角饰
  parapet(k, 'concreteL', H + 0.3, 0.75); k.box('gold', W + 0.46, 0.08, 0.32, 0, H + 1.08, D / 2 + 0.04);
  k.cyl('marble', 2.3, 2.4, 1.1, 20, 0, H + 0.3 + 0.55, -0.8); k.cyl('gold', 2.42, 2.42, 0.12, 20, 0, H + 0.3 + 1.14, -0.8);
  k.sph('gold', 2.25, 0, H + 0.3 + 1.2, -0.8, 1, 0.95, 1, Math.PI / 2);
  k.cyl('gold', 0.5, 0.62, 0.5, 12, 0, H + 0.3 + 3.65, -0.8); k.cone('gold', 0.3, 0.9, 10, 0, H + 0.3 + 4.35, -0.8);
  for (const [ux, uz] of [[-5.9, 4.4], [5.9, 4.4], [-5.9, -4.4], [5.9, -4.4]]) { k.cyl('gold', 0.3, 0.38, 0.16, 12, ux, H + 0.38, uz); k.sph('gold', 0.3, ux, H + 0.66, uz); }
  acUnit(k, 4.6, H + 0.3, 2.4, -Math.PI / 2);
  facadeSign(k, refs, refs.matF, refs.matB, H + 1.45, 4.4, 2.42, false);
  // 室外：金柱墩 / 花箱
  for (const bx of [-3.3, 3.3]) { k.cyl('gold', 0.14, 0.18, 0.9, 10, bx, 0.55, 9.2); k.sph('gold', 0.18, bx, 1.06, 9.2); }
  for (const bx of [-7.4, 7.4]) { k.box('marble', 1.2, 0.7, 2.2, bx, 0.45, 6.8); k.box('green', 1.0, 0.3, 2.0, bx, 0.88, 6.8); }
  banners(k, refs, ctx.bannerMat, [-6.6, 6.6], 7.2, 4.8);
  beacons(k, refs, N, H + 0.75);
  // ── 室内：大理石大厅 / 柜台 / 金栅 / 金库门 / 钱箱 ──
  table(k, -4.9, FY, -0.6, 1.2, 4.8, 1.05, 'marble');
  k.box('gold', 1.3, 0.08, 4.9, -4.9, FY + 1.1, -0.6);
  for (let i = 0; i < 7; i++) k.box('gold', 0.05, 1.5, 0.05, -4.35, FY + 1.85, -2.8 + i * 0.75);
  k.box('gold', 0.06, 0.06, 4.8, -4.35, FY + 2.62, -0.6);
  for (const z of [-2.2, -0.6, 1.0]) { k.box('woodD', 0.7, 1.9, 0.7, -5.7, FY + 0.95, z); k.box('gold', 0.1, 0.1, 0.1, -5.32, FY + 1.2, z); }
  // 金库门（右侧墙）
  k.box('steelD', 0.4, 3.4, 3.4, 5.95, FY + 1.7, -1.4);
  k.cyl('gold', 1.3, 1.3, 0.3, 24, 5.7, FY + 1.75, -1.4, 0, 0, Math.PI / 2);
  k.cyl('steelD', 1.34, 1.34, 0.1, 24, 5.86, FY + 1.75, -1.4, 0, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box('steelL', 0.08, 0.08, 1.1, 5.54, FY + 1.75 + Math.sin(a) * 0.55, -1.4 + Math.cos(a) * 0.55, 0, a, 0); }
  k.torus('steelL', 0.3, 0.05, 5.5, FY + 1.75, -1.4, 0, Math.PI / 2);
  // 钱箱 / 金条堆
  for (let i = 0; i < 4; i++) crate(k, -2.9 + (i % 2) * 0.9, FY + Math.floor(i / 2) * 0.55, -3.6, 0.8, 0.5, 0.6, 'paper', 0.1 * i);
  for (let i = 0; i < 6; i++) k.box('gold', 0.5, 0.14, 0.24, 2.4 + (i % 3) * 0.55, FY + 0.07 + Math.floor(i / 3) * 0.14, -3.4);
  for (const sx of [-1, 1]) { k.cyl('marble', 0.3, 0.34, H - 0.4, 14, sx * 2.5, (FY + H) / 2, 1.6); k.box('gold', 0.8, 0.2, 0.8, sx * 2.5, H - 0.2, 1.6); }
  k.torus('gold', 0.9, 0.07, 0, H - 0.35, 0.2); k.cyl('b:fff0d2', 0.16, 0.16, 0.3, 8, 0, H - 0.5, 0.2);
  lamp(k, -2.6, H - 0.12, -1.8, 1.6, 0.3, 'b:ffe9b8'); lamp(k, 2.6, H - 0.12, -1.8, 1.6, 0.3, 'b:ffe9b8'); lamp(k, 0, H - 0.12, 2.4, 1.8, 0.3, 'b:ffe9b8');
};

/* 5. 暗网情报网吧 —— 黑玻幕墙 + 霓虹框 + 屋顶卫星锅 / 天线阵 */
KINDS.intel = (k, ctx, refs, N) => {
  const H = 5.4, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'steelD', doorW: 2.8, doorH: 2.8, colMat: 'metal' });
  glassDoors(k, 2.8, 2.8, 0.66);
  k.box('concreteD', W + 0.16, 0.5, D + 0.16, 0, 0.35, 0);
  // 正面玻璃幕墙：门两侧各 2 列 × 2 行
  for (const sx of [-1, 1]) for (let c = 0; c < 2; c++) for (let r = 0; r < 1; r++) {
    const x = sx * (2.25 + c * 1.95), y = 1.55 + r * 1.75;
    k.box(r === 0 ? 'glass' : 'glassD', 1.8, 1.6, 0.08, x, y, D / 2 + 0.03);
    k.box('steelD', 1.98, 0.14, 0.16, x, y + 0.86, D / 2 + 0.06); k.box('steelD', 1.98, 0.14, 0.16, x, y - 0.86, D / 2 + 0.06);
    k.box('steelD', 0.14, 1.86, 0.16, x - 0.93, y, D / 2 + 0.06); k.box('steelD', 0.14, 1.86, 0.16, x + 0.93, y, D / 2 + 0.06);
  }
  k.box(N, W + 0.2, 0.1, 0.14, 0, 4.95, D / 2 + 0.1); k.box(N, W + 0.2, 0.08, 0.14, 0, H + 0.36, D / 2 + 0.1);
  for (const sx of [-1, 1]) k.box(N, 0.1, H - 0.4, 0.14, sx * (W / 2 + 0.1), (FY + H) / 2 + 0.1, D / 2 + 0.1);
  // 侧墙小窗（发光）
  for (const sx of [-1, 1]) for (const z of [-2.6, 0, 2.6]) { k.box('glassD', 0.08, 1.2, 1.7, sx * (W / 2 + 0.03), 3.0, z); k.box(N, 0.1, 0.05, 1.8, sx * (W / 2 + 0.04), 3.68, z); k.box(N, 0.1, 0.05, 1.8, sx * (W / 2 + 0.04), 2.32, z); }
  win(k, 0, 3.0, -(D / 2 + 0.03), 4.4, 1.3, 'z', 'steel', 'glassD');
  // 屋顶：女儿墙 + 霓虹大门框 + 卫星锅 + 天线 + 空调
  parapet(k, 'steelD', H + 0.3, 0.55);
  for (const sx of [-1, 1]) k.box('steelD', 0.2, 2.6, 0.2, sx * 6.0, H + 0.3 + 1.3, D / 2 - 0.3);
  k.box('steelD', 12.4, 0.22, 0.22, 0, H + 0.3 + 2.6, D / 2 - 0.3);
  k.box(N, 12.1, 0.08, 0.26, 0, H + 0.3 + 2.46, D / 2 - 0.24); k.box(N, 0.1, 2.5, 0.24, -6.0, H + 0.3 + 1.26, D / 2 - 0.2); k.box(N, 0.1, 2.5, 0.24, 6.0, H + 0.3 + 1.26, D / 2 - 0.2);
  k.cyl('steelD', 0.16, 0.2, 1.2, 10, -4.4, H + 0.9, -2.6);
  k.sph('steelL', 1.0, -4.4, H + 1.9, -2.3, 1, 0.42, 1, Math.PI / 2); k.pipe('steelL', -4.4, H + 1.9, -2.3, -4.0, H + 2.6, -2.0, 0.04);
  k.cyl('steelD', 0.08, 0.12, 6.2, 8, 4.8, H + 0.3 + 3.1, -3.6);
  for (let i = 0; i < 3; i++) k.box('steelL', 1.4 - i * 0.3, 0.05, 0.05, 4.8, H + 0.3 + 3.2 + i * 0.9, -3.6);
  k.box('b:ff4d4d', 0.14, 0.14, 0.14, 4.8, H + 0.3 + 6.3, -3.6);
  acUnit(k, 2.0, H + 0.3, -2.8); acUnit(k, 0.2, H + 0.3, -2.8);
  facadeSign(k, refs, refs.matF, refs.matB, 4.0, 5.2, 0.22);
  // 室外：霓虹立柱 + 两台自动售货机
  for (const sx of [-1, 1]) { k.box('steelD', 0.26, 2.8, 0.26, sx * 2.3, 1.5, 5.9); k.box(N, 0.1, 2.6, 0.1, sx * 2.3, 1.5, 6.05); }
  k.box('red', 0.9, 1.9, 0.8, 5.9, 1.05, 5.7); k.box('b:7be7ff', 0.6, 0.9, 0.04, 5.9, 1.4, 6.11); k.box('blue', 0.9, 1.9, 0.8, 5.0, 1.05, 5.7); k.box('b:ff7ad9', 0.6, 0.9, 0.04, 5.0, 1.4, 6.11);
  banners(k, refs, ctx.bannerMat);
  beacons(k, refs, N, H + 0.9);
  // ── 室内：两排机位 + 服务器机柜 + 霓虹灯管 ──
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = -2.9 + i * 2.0, cx = sx * 5.2;
    table(k, cx, FY, z, 1.2, 1.7, 0.78, 'steelD');
    monitor(k, cx - sx * 0.3, FY + 1.15, z - 0.4, sx > 0 ? -Math.PI / 2 : Math.PI / 2, i % 2 ? 'b:ff7ad9' : 'b:7be7ff', 0.7, 0.42);
    monitor(k, cx - sx * 0.3, FY + 1.15, z + 0.4, sx > 0 ? -Math.PI / 2 : Math.PI / 2, i % 2 ? 'b:7be7ff' : 'b:ff7ad9', 0.7, 0.42);
    k.box('steelD', 0.42, 0.05, 0.34, cx - sx * 0.75, FY + 0.83, z);   // 键盘
    chair(k, cx + sx * 0.35, FY, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 'red');
  }
  serverRack(k, -3.2, FY, -3.9, 0, N); serverRack(k, -2.2, FY, -3.9, 0, 'b:ff7ad9'); serverRack(k, 2.2, FY, -3.9, 0, N); serverRack(k, 3.2, FY, -3.9, 0, 'b:7be7ff');
  k.box(N, 4.0, 0.07, 0.12, 0, H - 0.03, 0.4); k.box(N, 4.0, 0.07, 0.12, 0, H - 0.03, -1.6);
  k.box('b:ff7ad9', 0.12, 0.07, 6.0, -3.0, H - 0.03, -0.8); k.box('b:ff7ad9', 0.12, 0.07, 6.0, 3.0, H - 0.03, -0.8);
  k.pipe('steelD', -5.9, 1.95, 3.2, -5.9, 1.95, -4.0, 0.05); k.pipe('steelD', 5.9, 1.95, 3.2, 5.9, 1.95, -4.0, 0.05);
};

/* 6. 黑市改装车行 —— 大跨卷帘门 + 液压举升机 + 车 */
KINDS.garage = (k, ctx, refs, N) => {
  const H = 5.6, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'corr', doorW: 5.8, doorH: 3.7, colMat: 'metal' });
  k.box('concreteD', W + 0.16, 1.3, D + 0.16, 0, 0.75, 0);
  k.box(N, W + 0.2, 0.08, 0.1, 0, 1.45, D / 2 + 0.1);
  // 卷帘门：卷轴 + 半截门帘 + 黄色警示框
  k.cyl('steel', 0.28, 0.28, 6.1, 14, 0, FY + 3.86, D / 2 + 0.4, 0, 0, Math.PI / 2);
  k.box('steel', 5.8, 0.42, 0.08, 0, FY + 3.62, D / 2 + 0.26);
  for (let i = 0; i < 4; i++) k.box('steelD', 5.8, 0.03, 0.1, 0, FY + 3.46 + i * 0.1, D / 2 + 0.26);
  for (const sx of [-1, 1]) { k.box('yellow', 0.18, 3.7, 0.14, sx * 2.99, FY + 1.85, D / 2 + 0.26); }
  for (let i = 0; i < 8; i++) k.box(i % 2 ? 'yellow' : 'steelD', 0.55, 0.2, 0.06, -2.8 + i * 0.8, 1.72, D / 2 + 0.1);
  // 侧墙高窗 + 背窗
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), 4.3, -2.4, 2.4, 0.9, 'x'); win(k, sx * (W / 2 + 0.03), 4.3, 1.8, 2.4, 0.9, 'x'); }
  win(k, 0, 4.3, -(D / 2 + 0.03), 3.6, 1.0, 'z');
  // 门前雨棚 + 屋顶
  k.box('steelD', 7.0, 0.12, 1.7, 0, FY + 4.25, D / 2 + 0.8, 0, 0.14); k.box(N, 7.0, 0.07, 0.12, 0, FY + 4.1, D / 2 + 1.6);
  for (const sx of [-1, 1]) k.pipe('steelD', sx * 3.3, FY + 4.2, D / 2 + 1.5, sx * 3.3, H - 0.3, D / 2 + 0.1, 0.05);
  parapet(k, 'steelD', H + 0.3, 0.6);
  // 屋顶：轮胎堆 + 排气烟管 + 空调
  for (let i = 0; i < 3; i++) tire(k, -4.6, H + 0.5 + i * 0.3, -2.4);
  for (const px of [3.2, 4.0]) { k.cyl('steelL', 0.16, 0.16, 2.6, 10, px, H + 1.6, -3.2); k.pipe('steelL', px, H + 2.9, -3.2, px, H + 3.1, -2.4, 0.16); }
  acUnit(k, 1.6, H + 0.3, -1.8, Math.PI);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.3, 7.6);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.3, -0.6);
  // 室外：轮胎堆 / 油桶 / 路锥
  tire(k, 6.4, 0.28, 6.6); tire(k, 6.4, 0.58, 6.6); tire(k, 6.4, 0.88, 6.6); tire(k, 7.1, 0.28, 6.4); tire(k, 7.1, 0.58, 6.4);
  for (const [bx, bz] of [[-6.6, 6.4], [-7.3, 6.7], [-6.9, 5.5]]) barrel(k, bx, 0.10, bz, 'red', 0.9, 0.3);
  for (const cx of [-3.4, 3.4]) { k.cone('orange', 0.2, 0.6, 10, cx, 0.4, 7.6); k.box('white', 0.3, 0.08, 0.3, cx, 0.2, 7.6); }
  banners(k, refs, ctx.bannerMat, [-4.0, 4.0], 7.2, 4.4);
  beacons(k, refs, N, H + 0.9);
  // ── 室内：举升机 + 跑车 + 工具柜 + 工作台 + 轮胎墙 ──
  for (const px of [-4.9, -2.1]) {
    k.box('yellow', 0.26, 2.5, 0.3, px, FY + 1.25, -1.2); k.box('steelD', 0.34, 0.14, 0.4, px, FY + 2.55, -1.2);
    k.box('steelD', 0.5, 0.1, 2.4, px + (px < -3 ? 0.38 : -0.38), FY + 0.62, -1.2);
  }
  const carx = -3.5, carz = -1.2, cy = FY + 0.68;
  k.box('orange', 1.78, 0.52, 3.9, carx, cy, carz); k.box('orange', 1.6, 0.12, 1.9, carx, cy + 0.44, carz - 0.2);
  k.box('glassD', 1.5, 0.44, 1.7, carx, cy + 0.68, carz - 0.2); k.box(N, 1.3, 0.05, 0.06, carx, cy + 0.14, carz + 1.96); k.box(N, 1.3, 0.05, 0.06, carx, cy + 0.14, carz - 1.96);
  for (const [wx, wz] of [[-0.86, 1.25], [0.86, 1.25], [-0.86, -1.25], [0.86, -1.25]]) k.cyl('tire', 0.34, 0.34, 0.24, 14, carx + wx, cy - 0.28, carz + wz, 0, 0, Math.PI / 2), k.cyl('steelL', 0.18, 0.18, 0.26, 10, carx + wx, cy - 0.28, carz + wz, 0, 0, Math.PI / 2);
  k.box('red', 0.7, 1.15, 2.6, 5.65, FY + 0.58, -1.4); for (let i = 0; i < 4; i++) k.box('steelL', 0.04, 0.04, 2.4, 5.28, FY + 0.25 + i * 0.26, -1.4);
  table(k, 5.0, FY, 2.0, 1.4, 2.4, 0.92, 'steelD'); k.box('steelL', 0.5, 0.3, 0.36, 5.0, FY + 1.12, 1.5); k.box('red', 0.4, 0.26, 0.3, 5.0, FY + 1.1, 2.3); monitor(k, 4.4, FY + 1.3, 2.6, -Math.PI / 2, N, 0.7, 0.42);
  for (let i = 0; i < 3; i++) tire(k, 5.9, FY + 0.17 + i * 0.3, -3.9);
  lamp(k, -2.8, H - 0.12, -1.0, 1.8, 0.3, 'b:fff0d2'); lamp(k, 2.8, H - 0.12, -1.0, 1.8, 0.3, 'b:fff0d2'); lamp(k, 0, H - 0.12, 2.4, 2.0, 0.3, 'b:fff0d2');
};

/* 7. 铁血私兵营 —— 木构营房 + 岗楼 + 沙袋 + 大旗 */
KINDS.camp = (k, ctx, refs, N) => {
  const H = 5.2, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'concreteD', doorW: 2.8, doorH: 3.0 });
  glassDoors(k, 2.8, 3.0, 0.7);
  k.box('woodD', W + 0.16, 1.2, D + 0.16, 0, 0.75, 0);
  for (const sx of [-1, 1]) for (const z of [-(D / 2), -1.7, 1.7, D / 2]) k.box('wood', 0.3, H, 0.3, sx * (W / 2 + 0.05), H / 2, z);
  k.box('wood', W + 0.3, 0.22, 0.26, 0, H - 0.2, D / 2 + 0.05); k.box('wood', W + 0.3, 0.22, 0.26, 0, H - 0.2, -(D / 2 + 0.05));
  k.box(N, W + 0.3, 0.08, 0.1, 0, H - 0.3, D / 2 + 0.16);
  // 带铁栅的小窗
  for (const sx of [-1, 1]) for (const z of [-2.4, 0, 2.4]) { win(k, sx * (W / 2 + 0.04), 3.1, z, 1.3, 1.1, 'x', 'steelD', 'glassD'); for (let i = 0; i < 4; i++) k.box('steelD', 0.08, 1.1, 0.05, sx * (W / 2 + 0.12), 3.1, z - 0.45 + i * 0.3); }
  win(k, -4.2, 3.1, D / 2 + 0.03, 1.4, 1.2, 'z', 'steelD', 'glassD'); win(k, 4.2, 3.1, D / 2 + 0.03, 1.4, 1.2, 'z', 'steelD', 'glassD');
  // 坡屋顶 + 屋脊沙袋垛
  gableRoofX(k, 'corr', H + 0.3, 1.7, 0.55);
  for (let i = 0; i < 9; i++) k.box('concreteL', 0.9, 0.26, 0.36, -4.4 + i * 1.1, H + 0.3 + 0.15, D / 2 + 0.06);
  // 岗楼（右前角）
  const tx = 7.9, tz = -2.6;
  for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) k.box('woodD', 0.18, 4.6, 0.18, tx + lx, 0.1 + 2.3, tz + lz);
  k.box('wood', 2.0, 0.14, 2.0, tx, 4.75, tz);
  for (const [lx, lz, w, d] of [[0, 0.9, 2.0, 0.12], [0, -0.9, 2.0, 0.12], [0.9, 0, 0.12, 1.8], [-0.9, 0, 0.12, 1.8]]) k.box('corr', w, 1.1, d, tx + lx, 5.4, tz + lz);
  k.cone('roof', 1.65, 0.85, 4, tx, 6.4, tz, Math.PI / 4);
  k.cyl('steelD', 0.12, 0.12, 0.4, 8, tx, 5.65, tz); k.cyl('b:fff2c0', 0.2, 0.2, 0.22, 10, tx + 0.14, 5.75, tz + 0.1, Math.PI / 2);
  for (let i = 0; i < 4; i++) k.box('woodD', 0.5, 0.08, 0.06, tx - 0.55, 0.9 + i * 0.85, tz - 0.98);
  solid(tx - 0.95, tz - 0.95, tx + 0.95, tz + 0.95, 0.1, 4.7, 'wood');
  // 旗杆 + 大旗（正前偏左）
  k.cyl('steelL', 0.08, 0.11, 9.0, 10, -5.6, 0.1 + 4.5, 7.0); k.sph('gold', 0.14, -5.6, 9.15, 7.0);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.4), ctx.bannerMat); flag.position.set(-4.8, 6.6, 7.06); flag.rotation.y = 0.2; k.raw(flag);
  // 门前沙袋掩体
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) for (let r = 0; r < (i < 2 ? 2 : 3); r++) k.box('concreteL', 0.72, 0.24, 0.4, sx * (2.6 + i * 0.5), 0.22 + r * 0.24, 6.1 + (i % 2) * 0.16, sx * 0.5 + 1.57);
  facadeSign(k, refs, refs.matF, refs.matB, H - 1.0, 6.0);
  banners(k, refs, ctx.bannerMat, [3.6, 5.0], 7.6, 4.2, 0.9, 2.3);
  beacons(k, refs, N, H + 1.8);
  // 室外：弹药箱 / 油桶
  crate(k, -6.6, 0.10, 4.6, 1.0, 0.7, 0.8, 'green', 0.15); crate(k, -6.7, 0.80, 4.6, 0.8, 0.55, 0.7, 'wood', -0.1);
  for (const [bx, bz] of [[5.2, 6.8], [5.9, 7.0], [-7.6, 6.4]]) barrel(k, bx, 0.10, bz, 'green', 0.9, 0.3);
  // ── 室内：双层铺 ×2 + 军械架 + 储物柜 + 沙盘桌 ──
  for (const bz of [-2.6, -0.2]) {
    for (const [lx, lz] of [[-0.5, -0.95], [0.5, -0.95], [-0.5, 0.95], [0.5, 0.95]]) k.box('steelD', 0.07, 1.85, 0.07, -5.3 + lx, FY + 0.93, bz + lz);
    for (const yy of [0.52, 1.28]) { k.box('steelD', 1.06, 0.08, 2.0, -5.3, FY + yy, bz); k.box('green', 0.95, 0.16, 1.9, -5.3, FY + yy + 0.12, bz); k.box('white', 0.62, 0.1, 0.34, -5.3, FY + yy + 0.25, bz + 0.6); }
  }
  for (const lz of [1.4, 2.1, 2.8]) { k.box('steelB', 0.55, 1.9, 0.62, 5.75, FY + 0.95, lz); k.box('steelD', 0.03, 0.22, 0.1, 5.45, FY + 1.2, lz); }
  weaponRack(k, 6.05, FY, -2.4, 2.8, -Math.PI / 2);
  table(k, 3.2, FY, -1.2, 1.7, 2.6, 0.9, 'wood');
  k.box('paper', 1.2, 0.02, 1.8, 3.2, FY + 0.95, -1.2); k.box('green', 0.5, 0.03, 0.7, 3.0, FY + 0.97, -1.8); k.box('red', 0.3, 0.04, 0.3, 3.5, FY + 0.98, -0.6);
  chair(k, 4.1, FY, -1.2, -Math.PI / 2, 'woodD'); chair(k, 2.3, FY, -1.2, Math.PI / 2, 'woodD');
  for (let i = 0; i < 3; i++) k.box('concreteL', 0.7, 0.24, 0.4, -2.7, FY + 0.12 + (i % 2) * 0.24, 3.9 - (i >> 1) * 0.2, 0.5);
  lamp(k, -2.4, H - 0.12, -1.4, 1.4, 0.3, 'b:ffe6c0'); lamp(k, 2.4, H - 0.12, 1.6, 1.4, 0.3, 'b:ffe6c0'); lamp(k, -2.0, H - 0.12, 2.4, 1.2, 0.3, 'b:ffe6c0');
};

/* 8. 幽灵伪造工坊 —— 红砖厂房 + 双砖烟囱 + 坡顶 + 印刷机 */
KINDS.forge = (k, ctx, refs, N) => {
  const H = 5.4, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'brick', doorW: 2.8, doorH: 3.1 });
  glassDoors(k, 2.8, 3.1, 0.66);
  k.box('brickD', W + 0.16, 1.1, D + 0.16, 0, 0.7, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) k.box('brickD', 0.44, 0.36, 0.44, sx * (W / 2 + 0.02), 1.42 + i * 0.78, sz * (D / 2 + 0.02));
  for (const sx of [-1, 1]) for (const z of [-1.8, 0, 1.8]) win(k, sx * (W / 2 + 0.03), 3.2, z, 1.6, 1.5, 'x', 'steelD');
  win(k, -4.3, 2.7, D / 2 + 0.03, 2.0, 1.6, 'z', 'steelD'); win(k, 0, 2.9, -(D / 2 + 0.03), 4.2, 1.5, 'z', 'steelD');
  // 大门雨棚
  k.box('corrR', 4.4, 0.1, 1.6, 0, FY + 3.42, D / 2 + 0.75, 0, 0.2);
  for (const sx of [-1, 1]) k.pipe('steelD', sx * 1.9, FY + 3.35, D / 2 + 1.4, sx * 1.9, FY + 3.05, D / 2 + 0.1, 0.05);
  k.box(N, 4.2, 0.06, 0.1, 0, FY + 3.26, D / 2 + 1.5);
  // 坡顶（屋脊沿 z）+ 砖山墙 + 双烟囱
  gableRoofZ(k, 'roof', H + 0.3, 1.9, 0.5);
  for (const sx of [-1, 1]) { k.box('brickD', 0.9, 3.4, 0.9, sx * 4.3, H + 2.0, -2.6); k.box('brickD', 1.06, 0.2, 1.06, sx * 4.3, H + 3.2, -2.6); k.box('steelD', 0.7, 0.3, 0.7, sx * 4.3, H + 3.5, -2.6); }
  acUnit(k, 2.6, H + 0.3, 2.8, Math.PI / 2);
  facadeSign(k, refs, refs.matF, refs.matB, H + 0.6, 3.6, 0.14, false);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.4, 2.2);
  // 室外：纸箱堆 / 墨桶 / 街灯
  crate(k, -5.8, 0.10, 6.2, 0.9, 0.6, 0.8, 'paper', 0.15); crate(k, -5.8, 0.70, 6.2, 0.8, 0.55, 0.7, 'wood', -0.1); crate(k, -6.8, 0.10, 5.6, 0.8, 0.55, 0.8, 'wood', 0.3);
  for (const [bx, bz] of [[6.2, 6.3], [6.9, 6.6], [-7.4, 7.2]]) barrel(k, bx, 0.10, bz, 'steelB', 0.9, 0.3);
  k.cyl('steelD', 0.08, 0.1, 4.2, 8, 4.8, 2.2, 7.3); k.box('b:ffe6c0', 0.36, 0.14, 0.36, 4.8, 4.34, 7.3); k.box('steelD', 0.5, 0.08, 0.5, 4.8, 4.45, 7.3);
  banners(k, refs, ctx.bannerMat);
  beacons(k, refs, N, H + 1.9);
  // ── 室内：印刷机 ×2 + 纸张架 + 长工作台 + 证件墙 ──
  for (const pz of [-2.2, 0.4]) {
    k.box('steelD', 1.2, 1.0, 1.8, -4.8, FY + 0.5, pz); k.box('steel', 1.3, 0.14, 1.9, -4.8, FY + 1.05, pz);
    for (const ry of [0.2, -0.2]) { k.cyl('steelL', 0.17, 0.17, 1.6, 12, -4.8, FY + 1.32, pz + ry, Math.PI / 2); }
    k.box('paper', 0.6, 0.03, 0.9, -4.55, FY + 1.2, pz);
    k.box(N, 0.06, 0.06, 0.4, -4.22, FY + 1.0, pz);
  }
  shelf(k, 5.8, FY, -1.8, 0.75, 2.3, 2.6, 4, 'steel', Math.PI / 2);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.box(j === 1 ? 'blue' : 'paper', 0.3, 0.26, 0.5, 5.8, FY + 0.36 + i * 0.54, -2.7 + j * 0.36);
  table(k, 2.9, FY, -0.6, 1.5, 3.6, 0.92, 'wood');
  for (let i = 0; i < 6; i++) k.box(i % 2 ? 'paper' : 'steelB', 0.42, 0.03, 0.3, 2.5 + (i % 2) * 0.7, FY + 0.97, -1.9 + (i >> 1) * 1.0, 0.3 * i);
  k.box('red', 0.24, 0.06, 0.16, 3.2, FY + 0.98, -0.4, 0.5); k.box('green', 0.24, 0.06, 0.16, 2.7, FY + 0.98, 0.2, -0.4);
  chair(k, 3.9, FY, -0.6, -Math.PI / 2, 'woodD');
  // 证件墙（左后墙）
  k.box('woodD', 2.6, 1.5, 0.08, -2.8, FY + 1.9, -(D / 2 - T - 0.06));
  for (let i = 0; i < 12; i++) k.box(['paper', 'blue', 'red', 'green'][i % 4], 0.3, 0.4, 0.04, -3.6 + (i % 5) * 0.4, FY + 2.35 - Math.floor(i / 5) * 0.52, -(D / 2 - T - 0.12));
  table(k, 4.9, FY, 2.2, 1.3, 1.6, 0.9, 'woodD'); k.box('steelD', 0.6, 0.42, 0.5, 4.9, FY + 1.14, 2.2);
  lamp(k, -2.4, H - 0.12, -1.4, 1.3, 0.3, 'b:ffe2b0'); lamp(k, 2.4, H - 0.12, 0.8, 1.3, 0.3, 'b:ffe2b0'); lamp(k, 0, H - 0.12, 2.4, 1.5, 0.3, 'b:ffe2b0');
};


/* ═══════════════ v4.66 新增 6 个行业（产业楼 8 → 14 种） ═══════════════ */

/* 9. 赤铁拆解场 —— 废钢拆解棚 + 屋顶磁力吊臂 + 压块废车堆 */
KINDS.scrap = (k, ctx, refs, N) => {
  const H = 5.0, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'corr', doorW: 4.0, doorH: 3.4, colMat: 'metal' });
  k.box('steelD', 4.2, 0.5, 0.08, 0, FY + 3.6, D / 2 + 0.2);
  for (let i = 0; i < 5; i++) k.box('steelL', 4.2, 0.04, 0.1, 0, FY + 3.38 + i * 0.1, D / 2 + 0.2);
  k.box('concreteD', W + 0.16, 0.95, D + 0.16, 0, 0.58, 0);
  k.box('orange', W + 0.2, 0.12, 0.08, 0, 1.08, D / 2 + 0.1);
  for (const sx of [-1, 1]) for (const z of [-2.6, 2.6]) win(k, sx * (W / 2 + 0.03), H - 1.3, z, 1.7, 0.85, 'x');
  win(k, 0, H - 1.2, -(D / 2 + 0.03), 3.2, 0.9, 'z');
  gableRoofX(k, 'corr', H + 0.3, 1.5, 0.5);
  // 屋顶磁力吊臂
  k.cyl('steelD', 0.28, 0.34, 3.8, 12, -4.6, H + 0.3 + 1.9, -2.9);
  k.box('yellow', 0.28, 0.28, 6.0, -4.6, H + 0.3 + 3.7, 0.2);
  k.pipe('steelD', -4.6, H + 0.3 + 3.6, 3.1, -4.6, H + 0.3 + 2.1, 3.1, 0.04);
  k.cyl('steelD', 0.95, 0.95, 0.34, 16, -4.6, H + 0.3 + 1.95, 3.1);
  k.box('corrR', 1.9, 1.3, 1.5, -4.6, H + 0.3 + 1.0, 3.1, 0.25);
  acUnit(k, 2.8, H + 0.3, 2.6, Math.PI);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.95, 6.6);
  roofBillboard(k, refs.matF, N, H + 0.3, 1.9, -1.0);
  // 室外：压块废铁堆 + 废胎 + 氧气瓶
  for (const [bx, bz, w, h, d, ry, m] of [[-7.0, 6.4, 1.8, 1.4, 1.4, 0.2, 'corrR'], [-6.9, 6.5, 1.5, 1.2, 1.2, -0.3, 'steel'], [6.8, 6.0, 1.6, 1.3, 1.6, 0.15, 'steelB'], [6.9, 6.1, 1.3, 1.1, 1.2, 0.5, 'corr'], [-7.6, 5.4, 1.2, 1.0, 1.2, 0.6, 'steelD']]) {
    k.box(m, w, h, d, bx, 0.10 + h / 2 + (bz === 6.5 || bz === 6.1 ? 0 : 0), bz, ry);
    k.box('steelD', w + 0.05, 0.08, d + 0.05, bx, 0.10 + h, bz, ry);
  }
  for (let i = 0; i < 3; i++) tire(k, 7.9, 0.16 + i * 0.28, 5.2, Math.PI / 2, 0.34);
  for (const [bx, bz] of [[5.4, 7.0], [5.9, 7.3]]) barrel(k, bx, 0.10, bz, 'blue', 1.0, 0.26);
  banners(k, refs, ctx.bannerMat, [-2.6, 2.6], 8.0, 4.2);
  beacons(k, refs, N, H + 1.8);
  // 室内：切割台 + 型钢堆 + 打包机
  table(k, -4.7, FY, -0.6, 1.6, 3.4, 0.92, 'steel');
  k.box('b:ffb347', 0.08, 0.1, 0.9, -4.4, FY + 1.0, -0.8, 0.35);
  for (let i = 0; i < 4; i++) k.box(i % 2 ? 'steelB' : 'corrR', 0.32, 0.32, 3.2, -5.4 + (i % 2) * 0.42, FY + 0.3 + Math.floor(i / 2) * 0.34, -1.6, 0.02 * i);
  k.box('steelD', 1.8, 1.9, 2.2, 5.2, FY + 0.95, -2.2); k.box('yellow', 1.84, 0.2, 2.24, 5.2, FY + 1.7, -2.2);
  k.box('glassD', 0.06, 0.7, 0.9, 4.28, FY + 1.25, -2.2, Math.PI / 2);
  k.box('steelD', 0.5, 0.5, 0.5, 4.9, FY + 1.1, -3.2, 0.4);
  shelf(k, 5.6, FY, 1.9, 0.7, 2.1, 2.4, 4, 'steel', Math.PI / 2);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? 'orange' : 'steelL', 0.3, 0.22, 0.3, 5.6, FY + 0.42 + (i >> 1) * 0.52, 1.2 + (i % 2) * 0.7);
  crate(k, -3.4, FY, 3.4, 1.0, 0.8, 0.9, 'steelB', 0.15); crate(k, 3.2, FY, 3.5, 0.9, 0.7, 0.9, 'wood', -0.2);
  lamp(k, -2.2, H - 0.12, -1.2, 1.6, 0.3, 'b:ffd9a8'); lamp(k, 2.2, H - 0.12, -1.2, 1.6, 0.3, 'b:ffd9a8'); lamp(k, 0, H - 0.12, 2.4, 1.5, 0.3, 'b:ffd9a8');
};

/* 10. 熔炉铸造厂 —— 砖砌厂房 + 高炉烟囱 + 铁水包 */
KINDS.foundry = (k, ctx, refs, N) => {
  const H = 6.2, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'brick', doorW: 3.4, doorH: 3.4, colMat: 'brick' });
  k.box('steelD', 3.6, 0.5, 0.08, 0, FY + 3.62, D / 2 + 0.2);
  k.box('concreteD', W + 0.18, 1.1, D + 0.18, 0, 0.66, 0);
  k.box('brickD', W + 0.22, 0.2, 0.1, 0, 1.26, D / 2 + 0.1);
  for (const sx of [-1, 1]) { for (const z of [-2.4, 0]) win(k, sx * (W / 2 + 0.03), 3.9, z, 1.9, 1.3, 'x', 'steelD'); win(k, sx * (W / 2 + 0.03), 5.4, -1.2, 2.2, 0.5, 'x', 'steelD', 'glassD'); }
  win(k, -3.8, 4.1, -(D / 2 + 0.03), 2.6, 1.0, 'z', 'steelD');
  // 平顶 + 女儿墙 + 高烟囱 ×2
  parapet(k, 'brickD', H + 0.3, 0.8);
  k.box('orange', W + 0.44, 0.08, 0.3, 0, H + 1.13, D / 2 + 0.04);
  for (const [cx, cz, ch, r] of [[4.6, -3.2, 6.4, 0.72], [-4.9, -3.6, 4.2, 0.55]]) {
    k.cyl('brickD', r * 0.72, r, ch, 16, cx, H + 0.3 + ch / 2, cz);
    k.cyl('steelD', r * 0.86, r * 0.86, 0.26, 16, cx, H + 0.3 + ch * 0.72, cz);
    k.cyl('steelD', r * 0.8, r * 0.8, 0.3, 16, cx, H + 0.3 + ch + 0.12, cz);
    k.cyl('b:ff8a3c', r * 0.52, r * 0.52, 0.06, 16, cx, H + 0.3 + ch + 0.28, cz);
  }
  acUnit(k, 0.6, H + 0.3, 1.6, 0);
  facadeSign(k, refs, refs.matF, refs.matB, H - 1.0, 6.8);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.0, 2.0);
  // 室外：矿渣堆 + 铁锭托盘 + 氧气瓶
  k.box('concreteD', 3.4, 0.7, 2.4, -6.4, 0.45, 6.6, 0.1);
  k.box('steelD', 2.6, 0.5, 1.8, -6.4, 0.95, 6.6, 0.1);
  for (let i = 0; i < 5; i++) k.box('steelL', 0.9, 0.24, 0.42, 6.2 + (i % 2) * 0.9, 0.24 + (i >> 1) * 0.26, 6.3, 0.05 * i);
  for (const [bx, bz] of [[5.0, 7.2], [5.5, 7.5], [6.0, 7.1]]) barrel(k, bx, 0.10, bz, 'steelB', 1.1, 0.24);
  banners(k, refs, ctx.bannerMat, [-2.8, 2.8], 8.0, 4.4);
  beacons(k, refs, N, H + 1.1);
  // 室内：高炉（左后）+ 出铁口辉光 + 铁水包 + 砂模线 + 钢锭
  k.box('brickD', 2.6, 4.6, 2.4, -4.7, FY + 2.3, -2.6);
  k.box('b:ff7a2a', 0.1, 1.1, 1.0, -3.36, FY + 1.5, -2.2);
  k.box('b:ffb347', 0.08, 0.5, 0.6, -3.34, FY + 1.2, -2.2);
  k.box('steelD', 2.8, 0.4, 2.6, -4.7, FY + 4.55, -2.6);
  k.pipe('steelD', -3.3, FY + 1.4, -2.2, -2.0, FY + 1.1, -1.6, 0.16);
  k.cyl('steelD', 0.72, 0.58, 1.5, 14, -1.5, FY + 0.95, -1.4); k.cyl('b:ff8a3c', 0.6, 0.6, 0.1, 14, -1.5, FY + 1.72, -1.4);
  k.pipe('steelD', -5.6, FY + 4.6, -2.6, -5.6, H - FY - 0.2, -2.6, 0.24);
  for (let i = 0; i < 3; i++) { k.box('concreteD', 1.5, 0.42, 1.2, 2.8 + (i % 2) * 1.7, FY + 0.21, -2.8 + (i >> 1) * 1.5); k.box(i % 2 ? 'orange' : 'b:ff9a3c', 1.1, 0.16, 0.9, 2.8 + (i % 2) * 1.7, FY + 0.48, -2.8 + (i >> 1) * 1.5); }
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) k.box('steelL', 0.6, 0.22, 0.34, 4.6 + c * 0.64, FY + 0.25 + r * 0.24, 2.2);
  table(k, 2.6, FY, 1.6, 1.4, 2.4, 0.9, 'steel'); k.box('b:ffd27a', 0.5, 0.1, 0.4, 2.6, FY + 0.96, 1.6);
  lamp(k, -2.4, H - 0.12, -0.8, 1.6, 0.3, 'b:ffd0a0'); lamp(k, 2.4, H - 0.12, -0.8, 1.6, 0.3, 'b:ffd0a0'); lamp(k, 0, H - 0.12, 2.4, 1.6, 0.3, 'b:ffd0a0');
};

/* 11. 金龙地下赌场 —— 霓虹门廊 + 金柱 + 轮盘 / 牌桌 / 老虎机 */
KINDS.casino = (k, ctx, refs, N) => {
  const H = 5.8, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  k.box('marble', W - T * 2, 0.03, D - T * 2, 0, FY + 0.005, 0);
  shell(k, solid, { H, wall: 'concreteD', doorW: 3.2, doorH: 3.2, colMat: 'concrete' });
  glassDoors(k, 3.2, 3.2, 0.66);
  // 金色门廊（4 根金柱 + 雨棚 + 灯泡带）
  for (const sx of [-2.2, -1.1, 1.1, 2.2]) k.cyl('gold', 0.2, 0.22, 3.9, 12, sx, 0.1 + 1.95, D / 2 + 1.1);
  k.box('gold', 6.2, 0.28, 2.2, 0, 4.15, D / 2 + 0.9);
  k.box(N, 6.0, 0.1, 0.12, 0, 4.36, D / 2 + 2.02);
  for (let i = 0; i < 9; i++) k.box('b:ffd166', 0.16, 0.16, 0.16, -2.6 + i * 0.65, 4.02, D / 2 + 2.02);
  k.box('gold', W + 0.2, 0.24, D + 0.2, 0, 1.08, 0);
  k.box('concreteL', W + 0.16, 0.9, D + 0.16, 0, 0.58, 0);
  // 正面霓虹灯带 + 侧窗（深色玻璃）
  for (const sx of [-1, 1]) { k.box(N, 0.14, 3.4, 0.12, sx * (W / 2 + 0.05), 2.8, D / 2 + 0.05); win(k, sx * (W / 2 + 0.03), 2.6, -1.8, 2.0, 1.4, 'x', 'gold', 'glassD'); win(k, sx * (W / 2 + 0.03), 2.6, 1.8, 2.0, 1.4, 'x', 'gold', 'glassD'); }
  k.box(N, W + 0.1, 0.12, 0.12, 0, H - 0.3, D / 2 + 0.08);
  parapet(k, 'concreteD', H + 0.3, 0.85, 0.3);
  k.box('gold', W + 0.3, 0.1, 0.32, 0, H + 1.15, D / 2 + 0.04);
  k.box('gold', W + 0.3, 0.1, 0.32, 0, H + 1.15, -(D / 2 + 0.04));
  // 屋顶金龙招牌（金色龙脊 + 发光眼）
  k.cyl('gold', 0.5, 0.5, 3.0, 14, -3.6, H + 1.9, -1.6); k.box('gold', 2.2, 0.5, 0.7, -2.6, H + 3.1, -1.6); k.box('b:ff3d5a', 0.16, 0.16, 0.2, -3.9, H + 3.15, -1.25);
  acUnit(k, 3.2, H + 0.3, 2.4, Math.PI);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.75, 7.2);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.1, -1.4);
  // 室外：红地毯 + 灯柱 + 筹码堆
  k.box('red', 2.6, 0.04, 3.0, 0, 0.14, 7.0);
  for (const sx of [-3.3, 3.3]) { k.cyl('gold', 0.12, 0.15, 3.2, 10, sx, 0.1 + 1.6, 7.4); k.sph('b:ffd166', 0.24, sx, 3.5, 7.4); }
  for (const [bx, bz] of [[-7.2, 6.4], [-7.6, 5.8]]) barrel(k, bx, 0.10, bz, 'red', 0.85, 0.3);
  banners(k, refs, ctx.bannerMat, [-2.9, 2.9], 8.2, 4.6);
  beacons(k, refs, N, H + 1.0);
  // 室内：轮盘桌（中左）+ 3 张牌桌 + 两侧老虎机 + 吧台
  const tbl = (x, z, len, c, top) => { k.box(c, 1.2, 0.9, len, x, FY + 0.45, z); k.box(top, 1.4, 0.08, len + 0.2, x, FY + 0.94, z); };
  tbl(-4.6, -0.4, 2.6, 'gold', 'green');
  k.cyl('gold', 0.55, 0.55, 0.1, 18, -4.6, FY + 1.03, -0.4); k.cyl('red', 0.4, 0.4, 0.04, 16, -4.6, FY + 1.1, -0.4);
  tbl(3.6, -1.6, 2.2, 'gold', 'green'); tbl(3.9, 1.2, 2.2, 'gold', 'red'); tbl(-1.9, 1.8, 2.0, 'woodD', 'green');
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    k.box('steelD', 0.62, 0.62, 0.5, s * 5.9, FY + 0.75, -3.2 + i * 1.35);
    k.box(i % 2 ? 'b:ffd166' : 'b:ff5ad8', 0.44, 0.24, 0.04, s * 5.6, FY + 0.9, -3.2 + i * 1.35, s * -Math.PI / 2);
  }
  k.box('woodD', 6.0, 1.05, 0.85, 0, FY + 0.52, -3.9); k.box('marble', 6.1, 0.08, 0.95, 0, FY + 1.06, -3.9);
  for (let i = 0; i < 6; i++) k.cyl(['green', 'gold', 'red', 'blue'][i % 4], 0.07, 0.07, 0.26, 8, -2.4 + i * 0.95, FY + 1.23, -3.86);
  for (let i = 0; i < 4; i++) chair(k, -1.6 + (i % 2) * 0.7, FY, 0.9 + Math.floor(i / 2) * 0.9, i < 2 ? 0 : Math.PI, 'red');
  lamp(k, -2.6, H - 0.12, -1.2, 1.6, 0.32, 'b:ffe2a0'); lamp(k, 2.6, H - 0.12, -1.2, 1.6, 0.32, 'b:ffe2a0'); lamp(k, 0, H - 0.12, 2.0, 1.8, 0.32, 'b:ff9ad8');
};

/* 12. 无影黑诊所 —— 白瓷砖门廊 + 十字灯牌 + 手术室 / 病房 */
KINDS.clinic = (k, ctx, refs, N) => {
  const H = 5.2, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  k.box('marble', W - T * 2, 0.03, D - T * 2, 0, FY + 0.005, 0);
  shell(k, solid, { H, wall: 'white', doorW: 2.8, doorH: 3.0, colMat: 'concrete' });
  glassDoors(k, 2.8, 3.0, 0.66);
  k.box('green', W + 0.16, 0.85, D + 0.16, 0, 0.55, 0);
  k.box(N, W + 0.2, 0.12, 0.1, 0, 1.0, D / 2 + 0.12);
  // 门头十字灯牌 + 雨棚
  k.box('white', 2.2, 0.12, 1.5, 0, FY + 3.35, D / 2 + 0.8, 0, 0.18);
  k.box(N, 0.42, 0.42, 0.1, 2.6, FY + 3.72, D / 2 + 0.2); k.box(N, 0.42, 0.42, 0.1, 2.6, FY + 4.12, D / 2 + 0.2); k.box(N, 0.42, 0.42, 0.1, 2.2, FY + 3.92, D / 2 + 0.2); k.box(N, 0.42, 0.42, 0.1, 3.0, FY + 3.92, D / 2 + 0.2);
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), 2.6, -2.2, 2.0, 1.5, 'x', 'steelL'); win(k, sx * (W / 2 + 0.03), 2.6, 1.4, 2.0, 1.5, 'x', 'steelL'); }
  win(k, 0, 2.9, -(D / 2 + 0.03), 3.8, 1.4, 'z', 'steelL');
  parapet(k, 'white', H + 0.3, 0.8);
  k.box(N, W + 0.44, 0.09, 0.3, 0, H + 1.14, D / 2 + 0.04);
  k.cyl('white', 1.0, 1.0, 1.7, 16, -4.2, H + 0.3 + 0.85, -2.4); k.cyl('steelL', 1.04, 1.04, 0.14, 16, -4.2, H + 0.3 + 1.75, -2.4);
  acUnit(k, 3.6, H + 0.3, -2.4, 0); k.box('glass', 2.6, 0.18, 1.6, 1.2, H + 0.4, 1.4); k.box('steelL', 2.8, 0.12, 1.8, 1.2, H + 0.42, 1.4);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.85, 6.4);
  roofBillboard(k, refs.matF, N, H + 0.3, 2.0, -1.6);
  // 室外：医疗废物桶 + 消毒水 + 病床推车
  for (const [bx, bz, m] of [[-6.6, 6.3, 'yellow'], [-7.1, 6.0, 'yellow'], [-6.2, 5.8, 'red']]) barrel(k, bx, 0.10, bz, m, 0.92, 0.3);
  crate(k, 6.4, 0.10, 6.6, 0.9, 0.75, 0.8, 'white', 0.12); crate(k, 6.5, 0.86, 6.6, 0.7, 0.5, 0.7, 'white', -0.2);
  k.box('steelL', 0.8, 0.08, 1.9, 7.0, 0.72, 5.4); for (const sx of [-0.3, 0.3]) for (const sz of [-0.8, 0.8]) k.cyl('steelD', 0.05, 0.05, 0.62, 8, 7.0 + sx, 0.4, 5.4 + sz);
  banners(k, refs, ctx.bannerMat, [-2.8, 2.8], 8.0, 4.2);
  beacons(k, refs, N, H + 1.1);
  // 室内：手术台 + 无影灯 + 病床 ×2 + 药柜 + X 光屏 + 办公桌
  const clean = (x, y, z, w, d, h, c) => k.box(c, w, h, d, x, y + h / 2, z);
  clean(-4.8, FY, -1.0, 1.0, 2.4, 0.1, 'steelL'); for (const sz of [-1.0, 1.0]) k.cyl('steel', 0.08, 0.08, 0.88, 10, -4.8, FY + 0.44, -1.0 + sz);
  k.cyl('steelL', 0.55, 0.55, 0.06, 16, -4.8, FY + 2.45, -1.0); k.cyl('b:e6fff8', 0.42, 0.42, 0.05, 14, -4.8, FY + 2.41, -1.0);
  k.pipe('steelL', -4.8, FY + 2.48, -1.0, -4.8, H - FY - 0.15, -1.0, 0.07);
  k.box('steelL', 0.9, 0.12, 2.0, -4.8, FY + 2.5, -1.0, 0, 0);
  k.box('white', 1.0, 2.4, 1.8, 5.2, FY + 1.2, -2.6); k.box('glassD', 0.06, 0.9, 1.2, 4.68, FY + 1.6, -2.6, Math.PI / 2); k.box('b:9df2ff', 0.04, 0.04, 1.4, 4.64, FY + 2.15, -2.6, Math.PI / 2);
  shelf(k, 5.7, FY, 1.9, 0.75, 2.2, 2.6, 4, 'white', Math.PI / 2);
  for (let i = 0; i < 8; i++) k.box(['green', 'red', 'blue', 'paper'][i % 4], 0.28, 0.24, 0.3, 5.7, FY + 0.4 + (i % 4) * 0.52, 1.1 + (i >> 2) * 1.1);
  for (const [bx, bz] of [[2.4, -3.4], [3.4, 1.6]]) { k.box('white', 1.0, 0.22, 2.0, bx, FY + 0.5, bz); k.box('steelL', 0.94, 0.56, 1.92, bx, FY + 0.28, bz); k.box('paper', 0.7, 0.12, 0.35, bx, FY + 0.68, bz - 0.68); }
  // 帘布隔断
  for (const [fx, fz] of [[1.7, -1.0], [4.0, -1.0]]) k.cyl('steelL', 0.04, 0.04, 2.7, 8, fx, FY + 1.35, fz);
  k.box('b:bfe6ff', 0.06, 2.1, 2.0, 2.85, FY + 1.5, -1.0);
  table(k, 2.2, FY, 2.8, 1.4, 0.8, 0.9, 'white'); monitor(k, 2.2, FY + 1.2, 2.6, 0, 'b:8ff0ff', 0.7, 0.42); chair(k, 2.2, FY, 3.4, Math.PI, 'steelD');
  lamp(k, -2.4, H - 0.12, -1.4, 1.6, 0.3, 'b:e6fff8'); lamp(k, 2.4, H - 0.12, -1.4, 1.6, 0.3, 'b:e6fff8'); lamp(k, 0, H - 0.12, 2.4, 1.8, 0.3, 'b:e6fff8');
};

/* 13. 黑讯中继站 —— 无窗机房 + 格构通信塔 + 卫星锅 */
KINDS.relay = (k, ctx, refs, N) => {
  const H = 4.6, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'concreteD', doorW: 2.8, doorH: 3.0, colMat: 'concrete' });
  k.box('steelD', 3.0, 0.4, 0.08, 0, FY + 3.22, D / 2 + 0.2);
  k.box('concreteL', W + 0.14, 0.8, D + 0.14, 0, 0.52, 0);
  k.box(N, W + 0.2, 0.12, 0.1, 0, 0.95, D / 2 + 0.1);
  // 高窗（窄条防爆窗）
  for (const sx of [-1, 1]) { win(k, sx * (W / 2 + 0.03), 3.4, -1.6, 1.8, 0.4, 'x', 'steelD', 'glassD'); win(k, sx * (W / 2 + 0.03), 3.4, 1.8, 1.8, 0.4, 'x', 'steelD', 'glassD'); }
  win(k, 0, 3.3, -(D / 2 + 0.03), 3.4, 0.45, 'z', 'steelD', 'glassD');
  parapet(k, 'concreteD', H + 0.3, 0.75);
  k.box(N, W + 0.44, 0.08, 0.3, 0, H + 1.08, D / 2 + 0.04);
  // 屋顶：格构通信塔（4 立柱 + 横撑 + 红灯）+ 卫星锅 ×2 + 空调
  const ty0 = H + 0.3;
  for (const [px, pz] of [[-4.4, -3.0], [-3.4, -3.0], [-4.4, -1.8], [-3.4, -1.8]]) k.cyl('steelD', 0.07, 0.09, 9.0, 8, px, ty0 + 4.5, pz);
  for (let i = 0; i < 7; i++) {
    const yy = ty0 + 0.7 + i * 1.25, w2 = 1.1 - i * 0.06;
    k.box('steelL', w2, 0.06, 0.06, -3.9, yy, -3.0); k.box('steelL', w2, 0.06, 0.06, -3.9, yy, -1.8);
    k.box('steelL', 0.06, 0.06, 1.2, -4.4, yy + 0.1, -2.4); k.box('steelL', 0.06, 0.06, 1.2, -3.4, yy + 0.1, -2.4);
  }
  k.box(N, 0.5, 0.18, 0.18, -3.9, ty0 + 6.4, -2.4); k.box(N, 0.5, 0.18, 0.18, -3.9, ty0 + 5.0, -2.4);
  k.sph('b:ff3d5a', 0.24, -3.9, ty0 + 9.2, -2.4);
  for (const [dx, dz, ry] of [[3.6, -2.6, 0.6], [3.2, 0.4, -0.5]]) {
    k.cyl('steelD', 0.12, 0.16, 1.6, 8, dx, ty0 + 0.8, dz);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.0, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), k.m('white'));
    dish.material.side = THREE.DoubleSide; dish.position.set(dx, ty0 + 2.0, dz); dish.rotation.set(0.9, ry, 0); k.raw(dish);
  }
  acUnit(k, 0.4, ty0, 2.2, Math.PI);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.8, 5.8);
  roofBillboard(k, refs.matF, N, ty0, 1.8, 2.0);
  // 室外：柴油发电机 + 电缆 + 卫星小锅 + 油桶
  k.box('steelB', 1.8, 1.2, 1.0, -6.2, 0.7, 6.4); k.box('steelD', 1.86, 0.14, 1.06, -6.2, 1.36, 6.4); k.box('steelD', 0.2, 0.9, 0.08, -6.2, 0.7, 6.92);
  k.box('yellow', 1.9, 0.1, 0.1, -6.2, 0.2, 6.96);
  k.pipe('steelD', -5.6, 0.5, 6.4, -5.6, 0.5, 4.9, 0.08);
  for (const [bx, bz] of [[6.4, 6.6], [6.9, 6.2], [7.3, 6.8]]) barrel(k, bx, 0.10, bz, 'steelB', 0.95, 0.3);
  for (const [fx, fz] of [[-8.0, 4.6], [-8.0, 0.0], [-8.0, -4.6]]) { k.cyl('steelD', 0.07, 0.09, 2.6, 8, fx, 0.1 + 1.3, fz); k.box(N, 0.16, 0.12, 0.16, fx, 2.78, fz); }
  banners(k, refs, ctx.bannerMat, [-2.8, 2.8], 8.0, 4.2);
  beacons(k, refs, N, ty0 + 0.8);
  // 室内：服务器机柜 ×4 + 监控墙 + UPS 电池柜 + 线槽
  for (const sx of [-1, 1]) for (const z of [-2.6, -0.9, 0.8, 2.4]) serverRack(k, sx * 5.3, FY, z, sx < 0 ? Math.PI / 2 : -Math.PI / 2, sx < 0 ? 'b:9a7bff' : 'b:7be7ff');
  k.box('steelD', 4.4, 1.6, 0.14, 0, FY + 1.35, -(D / 2 - T - 0.1));
  for (let i = 0; i < 5; i++) monitor(k, -1.7 + i * 0.85, FY + 1.45, -(D / 2 - T - 0.2), 0, i % 2 ? 'b:9a7bff' : 'b:7be7ff', 0.7, 0.42);
  table(k, 0, FY, -2.6, 2.6, 0.8, 0.88, 'steelD'); k.box('b:7be7ff', 0.6, 0.05, 0.3, -0.6, FY + 0.93, -2.6); k.box('steelD', 0.5, 0.1, 0.34, 0.6, FY + 0.95, -2.6);
  k.box('steelB', 1.2, 2.0, 0.8, 4.9, FY + 1.0, 3.9); k.box('b:ff5a3c', 0.12, 0.12, 0.06, 4.3, FY + 1.8, 3.9);
  k.box('steelD', W - 1.2, 0.12, 0.3, 0, H - 0.5, -1.4); k.box('steelD', W - 1.2, 0.12, 0.3, 0, H - 0.5, 1.4);
  k.box(N, 0.06, 0.06, D - 2.4, -2.6, H - 0.7, 0); k.box(N, 0.06, 0.06, D - 2.4, 2.6, H - 0.7, 0);
  lamp(k, -2.2, H - 0.12, 0, 1.2, 0.3, 'b:c8c0ff'); lamp(k, 2.2, H - 0.12, 0, 1.2, 0.3, 'b:c8c0ff'); lamp(k, 0, H - 0.12, 2.4, 1.4, 0.3, 'b:c8c0ff');
};

/* 14. 青藤温室种植场 —— 玻璃温室棚 + 培养架 + 补光灯 */
KINDS.grow = (k, ctx, refs, N) => {
  const H = 4.2, solid = ctx.solid;
  baseGround(k, solid, 'ring', N);
  shell(k, solid, { H, wall: 'white', doorW: 2.8, doorH: 2.9, colMat: 'metal' });
  glassDoors(k, 2.8, 2.9, 0.7);
  k.box('concreteL', W + 0.14, 0.7, D + 0.14, 0, 0.5, 0);
  k.box(N, W + 0.18, 0.1, 0.1, 0, 0.9, D / 2 + 0.1);
  // 白色钢架玻璃墙（上半透明玻璃带 + 竖框）
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) k.box('steelL', 0.14, H, 0.14, sx * (W / 2 - 0.05), H / 2, -3.3 + i * 2.2);
    k.box('glass', 0.06, 1.5, 8.6, sx * (W / 2 + 0.02), 3.1, 0);
  }
  for (const z of [-(D / 2 + 0.03)]) k.box('glass', 8.6, 1.3, 0.06, 0, 3.1, z);
  for (let i = 0; i < 5; i++) k.box('steelL', 0.14, H, 0.14, -5.2 + i * 2.6, H / 2, -(D / 2 - 0.05));
  // 双坡玻璃屋顶 + 白色屋脊 + 通风天窗
  gableRoofZ(k, 'glass', H + 0.3, 1.7, 0.4);
  k.box('steelL', 0.22, 0.2, D + 0.8, 0, H + 2.04, 0);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) k.box('white', 0.16, 0.16, 1.9, sx * 3.4, H + 1.25, -3.4 + i * 2.2, 0, 0, sx * -0.79);
  k.box('glassD', 1.6, 0.4, 1.2, 3.2, H + 0.65, 2.6, 0, 0.62);
  k.box('glassD', 1.6, 0.4, 1.2, -3.2, H + 0.65, -2.6, 0, -0.62);
  facadeSign(k, refs, refs.matF, refs.matB, H - 0.7, 6.0, 0.24);
  roofBillboard(k, refs.matF, N, H + 0.3, 1.7, -2.2);
  // 室外：雨水收集桶 + 丙烷罐 + 育苗箱
  for (const [bx, bz, m] of [[-6.4, 6.2, 'blue'], [-6.9, 6.5, 'blue'], [6.3, 6.4, 'green']]) barrel(k, bx, 0.10, bz, m, 0.95, 0.32);
  k.cyl('white', 0.34, 0.34, 1.4, 14, 7.2, 0.85, 5.6); k.sph('white', 0.34, 7.2, 1.56, 5.6, 1, 0.6, 1);
  crate(k, 5.6, 0.10, 6.7, 1.2, 0.5, 0.8, 'wood', 0.2); k.box('green', 1.0, 0.16, 0.6, 5.6, 0.68, 6.7, 0.2);
  banners(k, refs, ctx.bannerMat, [-2.7, 2.7], 8.0, 4.0);
  beacons(k, refs, N, H + 1.9);
  // 室内：三列培养架（绿植 + 补光条）+ 中央走道 + 育苗台 + 水肥箱
  for (const sx of [-1, 1]) for (const z of [-2.6, 0.0, 2.6]) {
    k.box('steelL', 1.5, 0.1, 2.2, sx * 4.7, FY + 0.06, z);
    for (const lv of [0, 1, 2]) {
      const yy = FY + 0.42 + lv * 0.78;
      k.box('steelL', 1.5, 0.06, 2.2, sx * 4.7, yy, z);
      for (let i = 0; i < 3; i++) {
        const px = sx * 4.7, pz = z - 0.68 + i * 0.68;
        k.box('soil', 0.9, 0.12, 0.5, px, yy + 0.1, pz);
        k.box('green', 0.72, 0.26, 0.36, px, yy + 0.28, pz, (i + lv) * 0.3);
        k.box('b:d6ff9e', 1.0, 0.05, 0.08, px, yy + 0.66, pz);
      }
      k.box('steelL', 0.08, 0.78, 0.08, sx * 4.7 - 0.68, yy + 0.39, z - 1.0); k.box('steelL', 0.08, 0.78, 0.08, sx * 4.7 + 0.68, yy + 0.39, z - 1.0);
      k.box('steelL', 0.08, 0.78, 0.08, sx * 4.7 - 0.68, yy + 0.39, z + 1.0); k.box('steelL', 0.08, 0.78, 0.08, sx * 4.7 + 0.68, yy + 0.39, z + 1.0);
    }
    solid(sx * 4.7 - 0.8, -3.7, sx * 4.7 + 0.8, 3.7, FY, FY + 2.3, 'metal');
  }
  table(k, 0, FY, 3.6, 2.6, 1.0, 0.86, 'white');
  for (let i = 0; i < 4; i++) { k.box('soil', 0.5, 0.16, 0.5, -0.9 + i * 0.6, FY + 0.96, 3.6); k.box('green', 0.34, 0.24, 0.34, -0.9 + i * 0.6, FY + 1.14, 3.6, i * 0.4); }
  k.cyl('blue', 0.5, 0.5, 1.1, 14, -2.6, FY + 0.55, -3.5); k.pipe('steelL', -2.6, FY + 1.1, -3.5, -4.2, FY + 2.5, -3.4, 0.06);
  k.box('steelD', 1.2, 1.3, 0.7, 2.8, FY + 0.65, -3.6); k.box('b:9dffc8', 0.5, 0.14, 0.04, 2.8, FY + 1.1, -3.24);
  monitor(k, 2.8, FY + 1.45, -3.24, 0, 'b:9dffc8', 0.6, 0.36);
  lamp(k, 0, H - 0.1, -1.2, 1.8, 0.3, 'b:e8ffd8'); lamp(k, 0, H - 0.1, 1.6, 1.8, 0.3, 'b:e8ffd8');
};

/* ═══════════════════════ 核心终端（室内后墙正中 · CT 突袭目标） ═══════════════════════ */
function buildCore(k, g, ctx, refs, N) {
  const coreM = ctx.mat(0x14161b, 0x000000, { metalness: 0.6, roughness: 0.4 });
  const coreLed = new THREE.MeshBasicMaterial({ color: ctx.col.getHex(), toneMapped: false });
  refs.coreMats.push(coreM, coreLed);
  const [cx, cz] = IND_CORE_L;
  const core = new THREE.Group(); core.position.set(cx, FY + 0.02, cz);
  const mk = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); core.add(m); return m; };
  mk(new THREE.BoxGeometry(2.8, 0.14, 1.5), k.mats.get('steelD'), 0, 0.07, 0);
  mk(new THREE.BoxGeometry(1.3, 1.2, 0.72), coreM, 0, 0.74, 0);
  mk(new THREE.BoxGeometry(1.0, 0.5, 0.5), coreM, 0, 1.58, -0.06);
  mk(new THREE.BoxGeometry(0.06, 0.5, 0.06), coreM, 0, 1.33, 0.1);
  mk(new THREE.BoxGeometry(1.06, 0.09, 0.04), coreLed, 0, 1.08, 0.37);
  mk(new THREE.BoxGeometry(0.08, 0.78, 0.04), coreLed, -0.44, 0.68, 0.37);
  mk(new THREE.BoxGeometry(0.5, 0.3, 0.03), coreLed, 0.18, 0.8, 0.37);
  mk(new THREE.BoxGeometry(0.5, 0.3, 0.04), new THREE.MeshBasicMaterial({ color: 0x1c0d04, toneMapped: false }), 0.18, 0.8, 0.375);
  // 终端后方：霓虹门框 + T 徽记
  mk(new THREE.BoxGeometry(0.1, 3.6, 0.1), coreLed, -1.2, 1.8, -0.5);
  mk(new THREE.BoxGeometry(0.1, 3.6, 0.1), coreLed, 1.2, 1.8, -0.5);
  mk(new THREE.BoxGeometry(2.5, 0.1, 0.1), coreLed, 0, 3.6, -0.5);
  g.add(core);
  refs.core = core; refs.coreL = IND_CORE_L;
}

/* ═══════════════════════ 入口 ═══════════════════════ */
export function buildIndustryBuilding(ctx) {
  const ind = ctx.ind, col = ctx.col;
  const g = new THREE.Group(); g.position.set(ind.x, ind.y, ind.z); g.rotation.y = ind.yaw; g.name = 'ind_' + ind.kind;
  const hex = ind.color.replace('#', '');
  const N = 'b:' + hex;
  const refs = { signMats: [], beacons: [], rings: [], coreMats: [], darkMats: [], col, colHex: hex, core: null, coreL: IND_CORE_L };
  const k = new Kit();
  const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false });
  k.mats.set('ring', ringMat); refs.rings.push(ringMat);
  const matF = new THREE.MeshBasicMaterial({ map: ctx.signTex, toneMapped: false });
  const matB = new THREE.MeshBasicMaterial({ map: ctx.signTex, toneMapped: false });
  refs.matF = matF; refs.matB = matB; refs.hex = hex;
  refs.signMats.push(matF, matB, ctx.bannerMat);
  (KINDS[ind.kind] || KINDS.arms)(k, ctx, refs, N);
  buildCore(k, g, ctx, refs, N);
  k.flush(g);
  delete refs.matF; delete refs.matB; delete refs.hex;
  return { group: g, refs };
}
