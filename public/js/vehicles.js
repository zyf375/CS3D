// 载具系统（GTA 风格城市座驾 · Rapier3D 射线悬挂车辆控制器）
// 5 种可驾驶载具：跑车 / SUV / 皮卡 / 面包车 / 出租车；静态停放车只做碰撞体。
// 操作：F 上车/下车；W/S 油门·倒车 / 刹车；A/D 转向；空格 手刹。带追尾相机、车速、撞人击退。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dressMaterial } from './surfmaps.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const { sin, cos } = Math;

// 车辆规格（模型前向 = +Z）
export const VEHICLE_SPECS = {
  sports: { name: '跑车「赤焰」', hx: 0.92, hy: 0.30, hz: 2.05, wheelR: 0.35, track: 0.82, wbF: 1.30, wbR: 1.28, mass: 1150, engine: 9000, maxSpeed: 43.0, maxSteer: 0.52, color: 0xd21f2a, topSpeedRev: 10 },
  // v4.41 新车型：肌肉车「蛮牛」（V8 长车头 + 双条纹 + 进气凸包 + 鸭尾扰流 + 四出排气）
  muscle: { name: '肌肉车「蛮牛」', hx: 0.95, hy: 0.36, hz: 2.25, wheelR: 0.37, track: 0.86, wbF: 1.42, wbR: 1.40, mass: 1580, engine: 11000, maxSpeed: 39.5, maxSteer: 0.50, color: 0xf25c05, topSpeedRev: 9 },
  suv:    { name: 'SUV「夜枭」', hx: 0.96, hy: 0.42, hz: 2.20, wheelR: 0.40, track: 0.86, wbF: 1.38, wbR: 1.38, mass: 1750, engine: 10500, maxSpeed: 34.5, maxSteer: 0.48, color: 0x1b2531, topSpeedRev: 9 },
  pickup: { name: '皮卡「拓荒者」', hx: 0.96, hy: 0.42, hz: 2.35, wheelR: 0.40, track: 0.86, wbF: 1.48, wbR: 1.45, mass: 1650, engine: 9800, maxSpeed: 32.5, maxSteer: 0.48, color: 0x1d5ea8, topSpeedRev: 9 },
  van:    { name: '面包车「白鲸」', hx: 1.00, hy: 0.42, hz: 2.40, wheelR: 0.40, track: 0.88, wbF: 1.50, wbR: 1.50, mass: 1950, engine: 9200, maxSpeed: 29.0, maxSteer: 0.46, color: 0xe4e8ee, topSpeedRev: 8 },
  taxi:   { name: '出租车「小黄」', hx: 0.90, hy: 0.34, hz: 2.10, wheelR: 0.36, track: 0.82, wbF: 1.34, wbR: 1.30, mass: 1300, engine: 8200, maxSpeed: 35.0, maxSteer: 0.50, color: 0xf2c01c, topSpeedRev: 9 },
  // v2.2 空中载具：直升机「海鹰」（悬停 / 升降 / 转向；重力 0 + 速度控制；联机照样走 veh 同步）
  heli:   { name: '直升机「海鹰」', hx: 1.6, hy: 1.25, hz: 2.6, mass: 1600, wheelR: 0.3, track: 1.0, wbF: 1.0, wbR: 1.0, engine: 0, maxSpeed: 30.0, maxSteer: 0, color: 0x3f4a38, topSpeedRev: 0, heli: true },
  // v2.9 新增 2 种可驾驶车型：城市公交「12 路」/ 厢式货车「疾风」
  bus:    { name: '城市公交「12 路」', hx: 1.25, hy: 1.05, hz: 5.20, wheelR: 0.46, track: 1.16, wbF: 3.20, wbR: 3.20, mass: 9500, engine: 7000, maxSpeed: 22.5, maxSteer: 0.40, color: 0x2f7fc8, topSpeedRev: 7 },
  truck:  { name: '厢式货车「疾风」', hx: 1.12, hy: 1.00, hz: 3.30, wheelR: 0.44, track: 1.04, wbF: 2.15, wbR: 2.05, mass: 4800, engine: 8200, maxSpeed: 24.0, maxSteer: 0.44, color: 0xf0f2f5, topSpeedRev: 8 },
  // v1.4 警车（只给警力系统做 AI 巡逻车用，不进 vehicleSpawns，玩家不能开）
  police: { name: '警车「巡逻者」', hx: 0.92, hy: 0.36, hz: 2.15, wheelR: 0.36, track: 0.84, wbF: 1.36, wbR: 1.32, mass: 1450, engine: 8600, maxSpeed: 40.5, maxSteer: 0.50, color: 0xf2f5fa, topSpeedRev: 9 },
  // v4.16 水上载具：快艇「浪尖」（速度型） / 游艇「海风」（巡航型）—— 只在海面航行，靠岸后可上下船
  speedboat: { name: '快艇「浪尖」', hx: 0.92, hy: 0.42, hz: 2.55, mass: 900, maxSpeed: 31.0, topSpeedRev: 7, maxSteer: 1.45, color: 0xe9eef4, float: 0.30, boat: true, boatKind: 'speedboat' },
  cruiser:   { name: '游艇「海风」', hx: 1.15, hy: 0.60, hz: 3.60, mass: 2600, maxSpeed: 18.3, topSpeedRev: 5, maxSteer: 1.15, color: 0x1f63b0, float: 0.40, boat: true, boatKind: 'cruiser' },
};

/* ───────────── 车轮模型 v1.5（胎纹轮胎 + 胎肩 + 铝合金 10 辐轮毂 + 刹车盘 + 中心盖/螺钉） ───────────── */
let _tireMat, _rimMat, _rimDark, _discMat, _caliperMat, _spokeGeo, _hubGeo, _lugGeo;
/* v4.56 轮毂外观 2.0：轮辐 / 中心盖材质 & 卡钳配色按车种区分（跑车亮银红钳、肌肉车枪灰橙钳、警车黑圈红钳、货车铸铁灰圈…） */
const RIM_STYLE = {
  sports: { rim: 0xd8dfe8, rough: 0.16, cal: 0xd1241c }, muscle: { rim: 0x3a3f47, rough: 0.28, cal: 0xe5451f },
  suv: { rim: 0x9ca5af, rough: 0.30, cal: 0x9aa0a8 }, pickup: { rim: 0x6f777f, rough: 0.38, cal: 0xc26a1f },
  van: { rim: 0xb0b8c2, rough: 0.34, cal: 0x60676f }, taxi: { rim: 0xc4cad2, rough: 0.26, cal: 0x23272d },
  police: { rim: 0x262b31, rough: 0.32, cal: 0xc6261c }, bus: { rim: 0xd2d8e0, rough: 0.30, cal: 0x2c3238 },
  truck: { rim: 0x828a93, rough: 0.36, cal: 0x8a4418 },
};
const _rimStyleCache = new Map(), _calStyleCache = new Map();
function rimMatFor(kind) {
  const st = RIM_STYLE[kind]; if (!st) return _rimMat;
  let m = _rimStyleCache.get(kind);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: st.rim, roughness: st.rough, metalness: 0.95 }); _rimStyleCache.set(kind, m); }
  return m;
}
function calMatFor(kind) {
  const st = RIM_STYLE[kind]; if (!st) return _caliperMat;
  let m = _calStyleCache.get(kind);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: st.cal, roughness: 0.38, metalness: 0.45 }); dressMaterial(m, 'polymer', { normalScale: 0.2, map: false }); _calStyleCache.set(kind, m); }
  return m;
}
function _wheelMats() {
  if (_tireMat) return;
  // 胎纹贴图：贴在轮胎圆柱侧面上（u 绕圆周），横向块状花纹 + 两条纵向排水槽
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#1b1d21'; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#24272c' : '#16181b'; x.fillRect(i * 8, 0, 4, 64); }
  x.fillStyle = '#2b2f35'; for (let i = 0; i < 4; i++) { x.fillRect(i * 16 + 2, 3, 8, 12); x.fillRect(i * 16 + 10, 49, 8, 12); x.fillRect(i * 16 + 2, 26, 8, 12); }
  x.fillStyle = '#08090b'; x.fillRect(0, 16, 64, 5); x.fillRect(0, 43, 64, 5);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(20, 1); tex.colorSpace = THREE.SRGBColorSpace;
  _tireMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.95, metalness: 0.02 });
  _rimMat = new THREE.MeshStandardMaterial({ color: 0xc2cad4, roughness: 0.22, metalness: 0.95 });
  _rimDark = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.55, metalness: 0.6 });
  _discMat = new THREE.MeshStandardMaterial({ color: 0x878d95, roughness: 0.32, metalness: 0.95 });
  _caliperMat = new THREE.MeshStandardMaterial({ color: 0xc6261c, roughness: 0.38, metalness: 0.45 });
  dressMaterial(_caliperMat, 'polymer', { normalScale: 0.2, map: false });
  _spokeGeo = new THREE.BoxGeometry(1, 1, 1);
  _hubGeo = new THREE.CylinderGeometry(1, 1, 1, 14); _hubGeo.rotateZ(Math.PI / 2);
  _lugGeo = new THREE.CylinderGeometry(1, 1, 1, 6); _lugGeo.rotateZ(Math.PI / 2);
}
const _wheelGeoCache = new Map();
function wheelParts(r, w, kind = '') {
  _wheelMats();
  const key = r.toFixed(3) + '|' + w.toFixed(2) + '|' + kind;
  let geos = _wheelGeoCache.get(key);
  if (!geos) {
    // ① 轮胎本体（带胎纹的圆柱侧面 + 两个胎肩圆环）→ 合并成一个几何
    const tireParts = [];
    const tg = new THREE.CylinderGeometry(r, r, w, 26, 1, true); tg.rotateZ(Math.PI / 2); tireParts.push(tg);
    for (const s of [-1, 1]) { const t = new THREE.TorusGeometry(r * 0.86, r * 0.135, 8, 24); t.rotateY(Math.PI / 2); t.translate(s * (w * 0.5 - r * 0.09), 0, 0); tireParts.push(t); }
    // ② 轮辋亮面（轮辋筒 + 10 根 V 型轮辐 + 中心盖）
    const rimParts = [];
    const barrel = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, 22); barrel.rotateZ(Math.PI / 2); rimParts.push(barrel);
    // ③ 轮辋暗面（轮辐底板 + 5 颗螺钉 ×2）
    const darkParts = [];
    for (const s of [-1, 1]) {
      const d = new THREE.CylinderGeometry(r * 0.575, r * 0.575, 0.03, 22); d.rotateZ(Math.PI / 2); d.translate(s * (w * 0.5 - 0.045), 0, 0); darkParts.push(d);
      const fx = s * (w * 0.5 + 0.006);
      for (let i = 0; i < 5; i++) {
        const ang = i * Math.PI * 2 / 5;
        for (const off of [-0.16, 0.16]) {
          const sp = new THREE.BoxGeometry(0.026, r * 0.74, 0.034);
          sp.rotateX(ang + off);
          sp.translate(fx, Math.cos(ang + off) * r * 0.37, Math.sin(ang + off) * r * 0.37);
          rimParts.push(sp);
        }
        const lug = new THREE.CylinderGeometry(r * 0.034, r * 0.034, 0.02, 8); lug.rotateZ(Math.PI / 2);
        lug.translate(s * (w * 0.5 + 0.045), Math.cos(ang) * r * 0.125, Math.sin(ang) * r * 0.125);
        darkParts.push(lug);
      }
      const cap = new THREE.CylinderGeometry(r * 0.165, r * 0.165, 0.05, 16); cap.rotateZ(Math.PI / 2); cap.translate(s * (w * 0.5 + 0.04), 0, 0); rimParts.push(cap);
    }
    // ④ 刹车盘 + 红色刹车卡钳（v4.12：卡钳固定在转向节上不随轮辐旋转，透过轮辐可见）
    const disc = new THREE.CylinderGeometry(r * 0.50, r * 0.50, 0.04, 20); disc.rotateZ(Math.PI / 2);
    const calA = 2.25, calParts = [];
    const cb0 = new THREE.BoxGeometry(0.028, r * 0.30, r * 0.20); cb0.translate(0, r * 0.52, 0); cb0.rotateX(calA);
    for (const s of [-1, 1]) { const c2 = cb0.clone(); c2.translate(s * (w * 0.5 + 0.008), 0, 0); calParts.push(c2); }
    const caliper = mergeGeometries(calParts, false);
    geos = { tire: mergeGeometries(tireParts, false), rim: mergeGeometries(rimParts, false), dark: mergeGeometries(darkParts, false), disc, caliper };
    _wheelGeoCache.set(key, geos);
  }
  const pivot = new THREE.Group();
  const spin = new THREE.Group(); pivot.add(spin);
  const tire = new THREE.Mesh(geos.tire, _tireMat); tire.castShadow = true; spin.add(tire);
  spin.add(new THREE.Mesh(geos.rim, rimMatFor(kind)));
  spin.add(new THREE.Mesh(geos.dark, _rimDark));
  spin.add(new THREE.Mesh(geos.disc, _discMat));
  pivot.add(new THREE.Mesh(geos.caliper, calMatFor(kind)));
  return { pivot, spin };
}
// 按材质合并车身静态网格（大幅减少 draw call；只合并 buildModel 的直属子网格，轮子之后再加）
function _mergeByMat(g) {
  const buckets = new Map();
  for (const ch of [...g.children]) {
    if (!ch.isMesh) continue;
    ch.updateMatrix();
    const geo = (ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone());
    geo.applyMatrix4(ch.matrix);
    if (!geo.attributes.uv) { const n = geo.attributes.position.count; geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); }
    const b = buckets.get(ch.material) || { geos: [], cast: false, recv: false };
    b.geos.push(geo); b.cast = b.cast || ch.castShadow; b.recv = b.recv || ch.receiveShadow;
    buckets.set(ch.material, b);
    g.remove(ch);
  }
  for (const [mat, b] of buckets) {
    const mg = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!mg) { for (const gg of b.geos) { const m = new THREE.Mesh(gg, mat); m.castShadow = b.cast; m.receiveShadow = b.recv; g.add(m); } continue; }
    const m = new THREE.Mesh(mg, mat); m.castShadow = b.cast; m.receiveShadow = b.recv; g.add(m);
  }
}

/* ───────────── 车牌 / 贴字贴图 ───────────── */
const _plateCache = new Map();
function _plateMat(txt, bg, fg) {
  const k = txt + bg + fg;
  if (_plateCache.has(k)) return _plateCache.get(k);
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 256, 64);
  x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(5, 5, 246, 54);
  x.fillStyle = fg; x.font = 'bold 42px "Microsoft YaHei", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(txt, 128, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.15 });
  _plateCache.set(k, m); return m;
}

/* ───────────── 车身模型 v1.5（前向 +Z，原点 = 底盘质心；圆角车身 + 灯组 / 格栅 / 门缝 / 把手 / 轮眉 / 牌照 / 排气） ───────────── */
function addBox(g, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
}
function textSign(txt, bg = '#111', fg = '#fff', w = 256, h = 96, bold = 900) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.font = `${bold} ${Math.floor(h * 0.62)}px "Microsoft YaHei", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(txt, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildModel(spec, kind) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: spec.color, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 });
  paint.envMapIntensity = 1.05; dressMaterial(paint, 'flake', { normalScale: 0.10, map: false });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.6, metalness: 0.5 });
  dressMaterial(dark, 'polymer', { normalScale: 0.24, map: true });
  const trim = new THREE.MeshStandardMaterial({ color: 0x24282f, roughness: 0.45, metalness: 0.75 });
  dressMaterial(trim, 'brushed', { normalScale: 0.26, map: true });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1420, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.78, clearcoat: 1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd6e0, roughness: 0.15, metalness: 1.0 });
  dressMaterial(chrome, 'brushed', { normalScale: 0.16, map: false });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.88, metalness: 0.08 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, emissive: 0xd4efff, emissiveIntensity: 1.5, roughness: 0.18 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8f0d12, emissive: 0xff1a1a, emissiveIntensity: 1.3, roughness: 0.3 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xd88a12, emissive: 0xff9a1a, emissiveIntensity: 0.9, roughness: 0.35 });
  const B = -spec.hy;   // 视觉车底基准（= 车轮中心线高度）
  const hx = spec.hx, hz = spec.hz, r = spec.wheelR;
  const W = hx * 2;
  // 圆角车身块
  const rb = (w, h, d, rad, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 3) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(rad, w * 0.48, h * 0.48, d * 0.48)), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const cy = (rt, rbm, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rbm, h, seg), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
  };
  const plateTxt = { sports: '浙B·A3D1', suv: '浙B·N7K2', pickup: '浙B·P5X8', van: '浙B·W2M6', taxi: '浙B·T2X1', police: '警A·0712', bus: '浙B·B1212', truck: '浙B·H7086', muscle: '浙B·M8V6' }[kind] || '浙B·0000';
  const plateMat = kind === 'police' ? _plateMat(plateTxt, '#12336b', '#ffffff') : _plateMat(plateTxt, '#eef2f6', '#1a1f27');
  const plate = (zz, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.105), plateMat); m.position.set(0, y, zz); if (zz < 0) m.rotation.y = Math.PI; g.add(m); return m; };
  // 轮眉（4 轮）
  const arches = (y0, wLen = 2.34) => { for (const zz of [spec.wbF, -spec.wbR]) for (const s of [-1, 1]) rb(0.05, 0.085, r * wLen, 0.028, rubber, s * hx * 0.968, y0, zz); };
  // 侧门缝 / 把手
  const doorLine = (x, y0, y1, zz) => addBox(g, 0.014, y1 - y0, 0.018, rubber, x, (y0 + y1) / 2, zz);
  const handle = (x, y, zz) => rb(0.026, 0.03, 0.15, 0.012, chrome, x, y, zz);
  if (kind === 'heli') return buildHeliModel(g, spec);
  if (kind === 'speedboat' || kind === 'cruiser') return buildBoatModel(g, spec, kind);

  if (kind === 'sports') {
    rb(W * 0.97, 0.40, hz * 1.95, 0.11, paint, 0, B + 0.23, 0);                        // 主车身
    rb(W * 0.86, 0.085, 1.28, 0.03, paint, 0, B + 0.455, hz * 0.52, -0.075);           // 引擎盖
    rb(W * 0.86, 0.075, 0.74, 0.03, paint, 0, B + 0.43, -hz * 0.62, 0.16);             // 后舱盖
    addBox(g, W * 0.94, 0.032, 0.36, dark, 0, B + 0.028, hz * 0.96);                   // 前唇分流器
    for (const s of [-1, 1]) { addBox(g, 0.045, 0.26, 0.09, dark, s * hx * 0.46, B + 0.03, hz * 0.955); rb(0.075, 0.12, hz * 1.14, 0.02, dark, s * hx * 0.965, B + 0.07, 0); }
    rb(W * 0.80, 0.30, 1.20, 0.1, glass, 0, B + 0.585, -0.14);                          // 座舱玻璃罩
    rb(W * 0.68, 0.055, 0.80, 0.025, paint, 0, B + 0.765, -0.20);                      // 车顶
    rb(W * 0.78, 0.028, 0.72, 0.012, glass, 0, B + 0.60, hz * 0.33, -0.60);            // 前挡风
    rb(W * 0.78, 0.028, 0.76, 0.012, glass, 0, B + 0.60, -hz * 0.42, 0.50);            // 后挡风
    for (const s of [-1, 1]) {
      addBox(g, 0.04, 0.035, 0.76, paint, s * hx * 0.765, B + 0.622, hz * 0.31, -0.60);   // A 柱
      addBox(g, 0.04, 0.03, 0.5, paint, s * hx * 0.765, B + 0.62, -hz * 0.40, 0.50);      // C 柱
      addBox(g, 0.045, 0.28, 0.05, trim, s * hx * 0.79, B + 0.59, -0.02);                 // B 柱
    }
    rb(W * 0.95, 0.05, 0.30, 0.018, trim, 0, B + 0.74, -hz * 0.90);                    // 尾翼
    for (const s of [-1, 1]) { addBox(g, 0.02, 0.13, 0.34, trim, s * hx * 0.93, B + 0.735, -hz * 0.90); addBox(g, 0.05, 0.17, 0.06, trim, s * 0.42, B + 0.63, -hz * 0.9); }
    for (const s of [-1, 1]) { rb(0.19, 0.012, 1.24, 0.004, chrome, s * 0.2, B + 0.492, hz * 0.52, -0.075); rb(0.17, 0.012, 0.78, 0.004, chrome, s * 0.2, B + 0.792, -0.20); }
    for (const s of [-1, 1]) rb(0.24, 0.02, 0.28, 0.008, dark, s * hx * 0.40, B + 0.474, hz * 0.40, -0.075);  // 引擎盖散热口
    for (const s of [-1, 1]) {
      rb(0.44, 0.075, 0.07, 0.02, headMat, s * hx * 0.62, B + 0.385, hz * 0.955);
      addBox(g, 0.07, 0.05, 0.045, amberMat, s * hx * 0.885, B + 0.385, hz * 0.94);
      cy(0.048, 0.048, 0.035, headMat, s * hx * 0.62, B + 0.15, hz * 0.955, Math.PI / 2, 0, 0);
      rb(0.44, 0.06, 0.06, 0.015, tailMat, s * hx * 0.60, B + 0.42, -hz * 0.97);
      rb(0.15, 0.065, 0.09, 0.022, paint, s * (hx + 0.085), B + 0.56, 0.42);              // 后视镜
      addBox(g, 0.08, 0.02, 0.045, trim, s * (hx + 0.02), B + 0.53, 0.42);
      handle(s * hx * 0.995, B + 0.36, -0.16);
      for (let i = 0; i < 3; i++) addBox(g, 0.02, 0.028, 0.13, dark, s * hx * 0.992, B + 0.30, 0.60 - i * 0.06, 0, 0, 0.0);  // 侧进气百叶
      doorLine(s * hx * 0.972, B + 0.10, B + 0.44, -0.40);
      doorLine(s * hx * 0.972, B + 0.10, B + 0.44, 0.52);
      cy(0.048, 0.048, 0.2, chrome, s * 0.36, B + 0.07, -hz * 1.0, Math.PI / 2, 0, 0);  // 排气尾喉
      cy(0.036, 0.036, 0.02, dark, s * 0.36, B + 0.07, -hz * 1.0 - 0.1, Math.PI / 2, 0, 0);
    }
    addBox(g, W * 0.52, 0.035, 0.04, tailMat, 0, B + 0.42, -hz * 0.965);               // 贯穿尾灯
    addBox(g, W * 0.86, 0.11, 0.22, dark, 0, B + 0.06, -hz * 0.985);                   // 后扩散器
    for (let i = -2; i <= 2; i++) addBox(g, 0.022, 0.13, 0.26, dark, i * 0.2, B + 0.06, -hz * 0.99);
    arches(B + r + 0.03);
    rb(0.05, 0.06, 0.16, 0.025, paint, 0, B + 0.82, -0.60);                            // 鲨鱼鳍天线
    plate(hz * 0.985, B + 0.16); plate(-hz * 0.985, B + 0.24);
  } else if (kind === 'muscle') {
    // v4.41 肌肉车「蛮牛」：修长车头 + 中央进气凸包 + 双黑赛车条纹 + 斜背座舱 + 鸭尾扰流 + 三竖条尾灯 + 四出排气
    const stripe = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.45, metalness: 0.35 });
    rb(W * 0.985, 0.44, hz * 1.96, 0.10, paint, 0, B + 0.36, 0);                        // 主车身
    rb(W * 0.88, 0.11, 1.62, 0.04, paint, 0, B + 0.60, hz * 0.34, -0.030);              // 长引擎盖
    rb(0.52, 0.10, 0.66, 0.045, paint, 0, B + 0.685, hz * 0.36, -0.030);               // 引擎盖进气凸包（shaker）
    addBox(g, 0.42, 0.055, 0.14, dark, 0, B + 0.70, hz * 0.36 + 0.36, -0.030);         // 凸包进气口
    addBox(g, 0.07, 0.012, 0.5, chrome, 0, B + 0.745, hz * 0.36, -0.030);              // 凸包镀铬饰条
    for (const s of [-1, 1]) {                                                         // 双黑赛车条纹（引擎盖 → 车顶 → 尾箱）
      addBox(g, 0.15, 0.012, 1.60, stripe, s * 0.21, B + 0.660, hz * 0.34, -0.030);
      addBox(g, 0.15, 0.012, 0.82, stripe, s * 0.21, B + 0.893, -0.34);
      addBox(g, 0.15, 0.012, 0.70, stripe, s * 0.21, B + 0.760, -hz * 0.70, 0.30);
    }
    rb(W * 0.80, 0.30, 1.14, 0.10, glass, 0, B + 0.68, -0.26);                         // 座舱玻璃罩
    rb(W * 0.70, 0.06, 0.84, 0.03, paint, 0, B + 0.855, -0.30);                        // 车顶
    rb(W * 0.78, 0.03, 0.74, 0.012, glass, 0, B + 0.70, hz * 0.14, -0.60);             // 前挡风
    rb(W * 0.80, 0.045, 1.34, 0.02, paint, 0, B + 0.715, -hz * 0.72, 0.34);            // 斜背（fastback）
    rb(W * 0.74, 0.028, 0.60, 0.012, glass, 0, B + 0.695, -hz * 0.50, 0.96);           // 斜背后窗
    for (const s of [-1, 1]) {
      addBox(g, 0.04, 0.035, 0.78, paint, s * hx * 0.76, B + 0.72, hz * 0.13, -0.60);   // A 柱
      addBox(g, 0.045, 0.30, 0.05, trim, s * hx * 0.79, B + 0.70, -0.08);               // B 柱
      addBox(g, 0.04, 0.04, 0.66, paint, s * hx * 0.77, B + 0.745, -hz * 0.62, 0.42);   // C 柱
      addBox(g, 0.075, 0.11, hz * 1.30, dark, s * hx * 0.972, B + 0.07, 0);             // 侧裙
      addBox(g, 0.05, 0.05, hz * 1.05, trim, s * hx * 0.985, B + 0.16, 0);              // 侧腰镀铬饰条
      rb(0.16, 0.07, 0.10, 0.025, paint, s * (hx + 0.08), B + 0.62, 0.52);              // 后视镜
      addBox(g, 0.07, 0.022, 0.045, trim, s * (hx + 0.015), B + 0.59, 0.52);
      handle(s * hx * 0.995, B + 0.46, -0.02);
      addBox(g, 0.022, 0.09, 0.24, chrome, s * hx * 0.99, B + 0.40, 0.78);              // 前翼子板 V8 铭牌
      doorLine(s * hx * 0.972, B + 0.12, B + 0.56, -0.18);
      doorLine(s * hx * 0.972, B + 0.12, B + 0.56, 0.60);
      // 三竖条尾灯（每侧 3 条）
      for (let i = -1; i <= 1; i++) addBox(g, 0.075, 0.19, 0.035, tailMat, s * (hx * 0.62) + i * 0.115, B + 0.57, -hz * 0.988);
      rb(0.26, 0.07, 0.06, 0.02, amberMat, s * hx * 0.70, B + 0.46, -hz * 0.985);        // 倒车/转向灯
      // 四出排气
      for (const k of [-1, 1]) {
        cy(0.048, 0.048, 0.22, chrome, s * 0.33 + k * 0.13, B + 0.085, -hz * 1.0, Math.PI / 2, 0, 0);
        cy(0.036, 0.036, 0.02, dark, s * 0.33 + k * 0.13, B + 0.085, -hz * 1.0 - 0.115, Math.PI / 2, 0, 0);
      }
      // 双圆大灯 + 镀铬灯圈 + 转向灯
      cy(0.105, 0.105, 0.05, headMat, s * hx * 0.62, B + 0.50, hz * 0.985, Math.PI / 2, 0, 0);
      cy(0.125, 0.125, 0.03, chrome, s * hx * 0.62, B + 0.50, hz * 0.972, Math.PI / 2, 0, 0);
      addBox(g, 0.13, 0.05, 0.045, amberMat, s * hx * 0.90, B + 0.50, hz * 0.965);
      rb(0.30, 0.085, 0.06, 0.025, paint, s * hx * 0.70, B + 0.30, hz * 0.965);          // 雾灯座
    }
    // 前脸：大尺寸格栅 + 镀铬边框 + 前唇
    rb(W * 0.62, 0.20, 0.06, 0.02, dark, 0, B + 0.44, hz * 0.985);
    addBox(g, W * 0.64, 0.022, 0.02, chrome, 0, B + 0.54, hz * 0.995);
    addBox(g, W * 0.64, 0.022, 0.02, chrome, 0, B + 0.34, hz * 0.995);
    for (let i = -4; i <= 4; i++) addBox(g, 0.018, 0.19, 0.03, trim, i * 0.10, B + 0.44, hz * 0.992);   // 竖栅
    addBox(g, W * 0.95, 0.11, 0.16, trim, 0, B + 0.20, hz * 0.985);                     // 前保险杠
    addBox(g, W * 0.70, 0.045, 0.12, dark, 0, B + 0.08, hz * 0.985);                    // 前唇
    // 尾部：后保险杠 + 扩散器 + 鸭尾扰流
    addBox(g, W * 0.95, 0.12, 0.15, trim, 0, B + 0.22, -hz * 0.985);
    rb(W * 0.86, 0.10, 0.20, 0.03, dark, 0, B + 0.09, -hz * 0.98);
    rb(W * 0.92, 0.045, 0.26, 0.02, paint, 0, B + 0.715, -hz * 0.905, 0.30);           // 鸭尾扰流（上翘）
    for (const s of [-1, 1]) addBox(g, 0.035, 0.07, 0.22, paint, s * hx * 0.90, B + 0.735, -hz * 0.905, 0.30);
    addBox(g, 0.30, 0.03, 0.28, dark, 0, B + 0.72, 0.82);                              // 引擎盖散热百叶
    for (let i = 0; i < 3; i++) addBox(g, 0.26, 0.02, 0.035, trim, 0, B + 0.735, 0.72 + i * 0.10, -0.030);
    rb(0.05, 0.07, 0.17, 0.025, paint, 0, B + 0.90, -0.62);                            // 鲨鱼鳍天线
    arches(B + r + 0.03, 2.5);
    plate(hz * 0.995, B + 0.30); plate(-hz * 0.992, B + 0.30);
  } else if (kind === 'suv') {
    rb(W * 0.97, 0.58, hz * 1.95, 0.13, paint, 0, B + 0.36, 0);                        // 车身
    rb(W * 0.90, 0.10, 1.3, 0.04, paint, 0, B + 0.69, hz * 0.60, -0.03);                // 引擎盖
    rb(W * 0.87, 0.20, 2.92, 0.06, paint, 0, B + 0.75, -0.42);                          // 座舱下半
    rb(W * 0.85, 0.10, 2.90, 0.04, paint, 0, B + 1.225, -0.42);                         // 座舱上沿（窗框）
    rb(W * 0.90, 0.34, 2.56, 0.06, glass, 0, B + 1.0, -0.42);                           // 侧窗带（镂空，可看窗内乘客）
    for (const s of [-1, 1]) { addBox(g, 0.06, 0.34, 0.10, paint, s * hx * 0.87, B + 1.0, 1.0); addBox(g, 0.06, 0.34, 0.10, paint, s * hx * 0.87, B + 1.0, -1.84); }
    rb(W * 0.80, 0.04, 2.80, 0.02, dark, 0, B + 0.865, -0.42);                          // 座舱内地板
    for (const s of [-1, 1]) { addBox(g, 0.03, 0.36, 0.09, paint, s * hx * 0.888, B + 1.0, 0.28); addBox(g, 0.03, 0.36, 0.08, paint, s * hx * 0.888, B + 1.0, -0.92); addBox(g, 0.03, 0.36, 0.09, paint, s * hx * 0.888, B + 1.0, -1.72); }
    rb(W * 0.86, 0.055, 0.50, 0.015, glass, 0, B + 1.0, hz * 0.72 - 0.27, -0.40);        // 前挡风
    rb(W * 0.88, 0.42, 0.06, 0.015, glass, 0, B + 1.0, -hz * 0.86, 0.12);               // 后窗
    rb(W * 0.84, 0.08, 2.86, 0.04, paint, 0, B + 1.31, -0.42);                          // 车顶
    for (const s of [-1, 1]) rb(0.06, 0.06, 2.6, 0.02, trim, s * hx * 0.74, B + 1.385, -0.42);   // 行李架纵轨
    for (const zz of [-1.3, 0.4]) addBox(g, W * 0.80, 0.035, 0.06, trim, 0, B + 1.395, zz);
    for (const s of [-1, 1]) addBox(g, 0.02, 0.02, 0.56, rubber, s * 0.32, B + 1.0, hz * 0.72 - 0.26, -0.40, 0, 0.5);   // 雨刷
    rb(W * 0.96, 0.2, 0.16, 0.05, trim, 0, B + 0.19, hz * 0.985);                       // 前保险杠
    rb(0.66, 0.07, 0.08, 0.02, chrome, 0, B + 0.085, hz * 1.0);                         // 前护板
    for (const s of [-1, 1]) { rb(0.09, 0.34, 0.08, 0.025, trim, s * hx * 0.62, B + 0.36, hz * 0.99); rb(0.12, 0.17, 0.7, 0.035, dark, s * hx * 0.985, B + 0.10, -0.42); }  // 防撞立柱 / 侧踏板
    rb(W * 0.56, 0.26, 0.06, 0.015, dark, 0, B + 0.53, hz * 0.975);                     // 进气格栅
    for (let i = -1; i <= 1; i++) addBox(g, W * 0.52, 0.022, 0.03, chrome, 0, B + 0.53 + i * 0.07, hz * 0.995);
    cy(0.055, 0.055, 0.02, chrome, 0, B + 0.53, hz * 0.99, Math.PI / 2, 0, 0);          // 车标
    rb(W * 0.96, 0.2, 0.2, 0.05, trim, 0, B + 0.17, -hz * 0.985);                       // 后保险杠
    for (const s of [-1, 1]) {
      rb(0.42, 0.13, 0.08, 0.03, headMat, s * hx * 0.64, B + 0.52, hz * 0.965);
      addBox(g, 0.08, 0.06, 0.05, amberMat, s * hx * 0.88, B + 0.52, hz * 0.955);
      cy(0.05, 0.05, 0.04, headMat, s * hx * 0.66, B + 0.26, hz * 0.985, Math.PI / 2, 0, 0);
      rb(0.3, 0.16, 0.06, 0.03, tailMat, s * hx * 0.66, B + 0.6, -hz * 0.965);
      rb(0.16, 0.09, 0.1, 0.028, dark, s * (hx + 0.075), B + 0.88, 0.72);                // 后视镜
      addBox(g, 0.07, 0.025, 0.05, trim, s * (hx + 0.01), B + 0.85, 0.72);
      handle(s * hx * 0.985, B + 0.63, 0.18); handle(s * hx * 0.985, B + 0.63, -0.68);
      doorLine(s * hx * 0.972, B + 0.12, B + 0.68, 0.50); doorLine(s * hx * 0.972, B + 0.12, B + 0.68, -0.34); doorLine(s * hx * 0.972, B + 0.12, B + 0.68, -1.04);
      cy(0.042, 0.042, 0.18, chrome, s * 0.5, B + 0.07, -hz * 1.0, Math.PI / 2, 0, 0);
    }
    arches(B + r + 0.03);
    rb(0.05, 0.07, 0.17, 0.028, dark, 0, B + 1.39, -1.5);
    plate(hz * 0.99, B + 0.22); plate(-hz * 0.99, B + 0.24);
  } else if (kind === 'pickup') {
    rb(W * 0.97, 0.56, hz * 1.97, 0.12, paint, 0, B + 0.33, 0);                        // 底盘车身
    rb(W * 0.90, 0.11, 1.32, 0.04, paint, 0, B + 0.655, hz * 0.66, -0.03);              // 引擎盖
    rb(W * 0.87, 0.24, 1.85, 0.06, paint, 0, B + 0.74, 0.52);                           // 驾驶室下半
    rb(W * 0.85, 0.10, 1.83, 0.04, paint, 0, B + 1.24, 0.52);                           // 驾驶室上沿（窗框）
    rb(W * 0.90, 0.34, 1.50, 0.06, glass, 0, B + 1.02, 0.52);                           // 侧窗带（镂空）
    for (const s of [-1, 1]) { addBox(g, 0.06, 0.34, 0.10, paint, s * hx * 0.87, B + 1.02, 1.36); addBox(g, 0.06, 0.34, 0.10, paint, s * hx * 0.87, B + 1.02, -0.34); }
    rb(W * 0.80, 0.04, 1.76, 0.02, dark, 0, B + 0.865, 0.52);                           // 驾驶室内地板
    for (const s of [-1, 1]) { addBox(g, 0.03, 0.36, 0.09, paint, s * hx * 0.888, B + 1.02, 0.62); addBox(g, 0.03, 0.36, 0.08, paint, s * hx * 0.888, B + 1.02, -0.20); }
    rb(W * 0.86, 0.055, 0.52, 0.015, glass, 0, B + 1.02, 1.36, -0.36);                  // 前挡风
    rb(W * 0.86, 0.42, 0.06, 0.015, glass, 0, B + 1.02, -0.40, 0.10);                   // 后窗
    rb(W * 0.84, 0.08, 1.82, 0.04, paint, 0, B + 1.31, 0.52);                           // 车顶
    for (const s of [-1, 1]) addBox(g, 0.018, 0.02, 0.56, rubber, s * 0.3, B + 1.02, 1.36, -0.36, 0, 0.5);
    // 货斗（左右斗壁 + 尾门 + 斗底 + 尾灯 + 绑钩）
    for (const s of [-1, 1]) {
      rb(0.085, 0.42, 2.34, 0.03, paint, s * (hx - 0.06), B + 0.80, -1.38);
      addBox(g, 0.02, 0.08, 2.2, trim, s * (hx - 0.015), B + 1.01, -1.38);              // 斗壁上沿护条
      for (const zz of [-0.6, -1.4, -2.2]) addBox(g, 0.03, 0.035, 0.09, dark, s * (hx - 0.015), B + 0.72, zz);  // 绑钩
      rb(0.16, 0.09, 0.1, 0.028, dark, s * (hx + 0.07), B + 0.94, 1.02);                // 后视镜（大）
      addBox(g, 0.07, 0.025, 0.05, trim, s * (hx + 0.01), B + 0.91, 1.02);
      handle(s * hx * 0.985, B + 0.63, 0.28); handle(s * hx * 0.985, B + 0.63, -0.12);
      doorLine(s * hx * 0.972, B + 0.12, B + 0.66, 0.0); doorLine(s * hx * 0.972, B + 0.12, B + 0.66, 1.02);
      cy(0.042, 0.042, 0.18, chrome, s * 0.5, B + 0.07, -hz * 1.0, Math.PI / 2, 0, 0);
    }
    rb(W * 0.98, 0.42, 0.09, 0.03, paint, 0, B + 0.80, -2.44);                          // 尾门
    addBox(g, 0.26, 0.035, 0.05, chrome, 0, B + 0.9, -2.49);                            // 尾门把手
    rboxCargo(g, B, rb);
    rb(W * 0.96, 0.19, 0.2, 0.05, trim, 0, B + 0.15, -hz * 0.99);                       // 后杠
    addBox(g, 0.42, 0.11, 0.03, dark, 0, B + 0.2, -hz * 1.04);                          // 踏板
    rb(W * 0.96, 0.18, 0.16, 0.05, trim, 0, B + 0.19, hz * 0.985);                      // 前杠
    rb(W * 0.6, 0.25, 0.06, 0.015, dark, 0, B + 0.5, hz * 0.975);
    for (let i = -1; i <= 1; i++) addBox(g, W * 0.56, 0.02, 0.03, chrome, 0, B + 0.5 + i * 0.065, hz * 0.995);
    cy(0.06, 0.06, 0.022, chrome, 0, B + 0.5, hz * 0.99, Math.PI / 2, 0, 0);
    for (const s of [-1, 1]) {
      rb(0.42, 0.13, 0.08, 0.03, headMat, s * hx * 0.64, B + 0.52, hz * 0.965);
      addBox(g, 0.08, 0.06, 0.05, amberMat, s * hx * 0.88, B + 0.52, hz * 0.955);
      rb(0.14, 0.3, 0.06, 0.02, tailMat, s * hx * 0.82, B + 0.7, -hz * 0.985);
      cy(0.05, 0.05, 0.04, headMat, s * hx * 0.66, B + 0.26, hz * 0.985, Math.PI / 2, 0, 0);
    }
    arches(B + r + 0.03);
    rb(0.05, 0.07, 0.17, 0.028, dark, 0, B + 1.39, -0.1);
    plate(hz * 0.99, B + 0.2); plate(-hz * 1.02, B + 0.34);
  } else if (kind === 'van') {
    rb(W * 0.97, 0.65, hz * 1.94, 0.10, paint, 0, B + 0.395, 0);                       // 大厢体下半（窗以下）
    rb(W * 0.97, 0.34, 1.41, 0.05, paint, 0, B + 0.89, 0.215);                         // 中段侧围（前门窗/后侧窗之间实心墙）
    rb(W * 0.96, 0.34, 0.95, 0.05, paint, 0, B + 0.89, -1.88);                         // 后段侧围（后侧窗之后）
    rb(W * 0.94, 0.05, hz * 1.9, 0.02, paint, 0, B + 1.06, -0.02);                     // 窗框上沿（贴车顶）
    rb(W * 0.80, 0.04, hz * 1.6, 0.02, dark, 0, B + 0.71, -0.2);                       // 车厢内地板
    rb(W * 0.93, 0.3, 0.44, 0.08, paint, 0, B + 0.21, hz * 0.985);                     // 短车头
    rb(W * 0.88, 0.56, 0.055, 0.015, glass, 0, B + 0.86, hz * 0.925, -0.30);            // 大挡风
    rb(W * 0.975, 0.36, 0.95, 0.03, glass, 0, B + 0.90, hz * 0.58);                    // 前门窗
    rb(W * 0.91, 0.36, 0.055, 0.015, glass, 0, B + 0.9, -hz * 0.945);                   // 后窗
    for (const s of [-1, 1]) { addBox(g, 0.03, 0.38, 0.09, paint, s * hx * 0.93, B + 0.9, 0.86); addBox(g, 0.022, 0.36, 0.07, paint, s * hx * 0.972, B + 0.9, 0.06); }
    rb(W * 0.94, 0.08, hz * 1.86, 0.035, paint, 0, B + 1.075, -0.02);                  // 车顶
    for (const s of [-1, 1]) { rb(0.02, 0.18, hz * 1.6, 0.008, trim, s * hx * 0.978, B + 0.70, -0.1); rb(0.025, 0.30, 0.92, 0.012, glass, s * hx * 0.975, B + 0.92, -0.95); addBox(g, 0.02, 0.02, 0.56, rubber, s * 0.3, B + 0.86, hz * 0.915, -0.30, 0, 0.5); }
    rb(W * 0.99, 0.14, 2.2, 0.02, new THREE.MeshPhysicalMaterial({ color: 0x1e7bd6, roughness: 0.3, metalness: 0.5, clearcoat: 1 }), 0, B + 0.42, -0.4);   // 蓝色腰线
    rb(W * 0.96, 0.15, 0.16, 0.05, trim, 0, B + 0.12, hz * 1.0);                       // 前杠
    rb(W * 0.96, 0.15, 0.16, 0.05, trim, 0, B + 0.12, -hz * 0.99);                     // 后杠
    rb(W * 0.6, 0.2, 0.05, 0.015, dark, 0, B + 0.42, hz * 0.955);
    for (const s of [-1, 1]) {
      rb(0.36, 0.15, 0.07, 0.03, headMat, s * hx * 0.66, B + 0.4, hz * 0.955);
      addBox(g, 0.07, 0.05, 0.05, amberMat, s * hx * 0.9, B + 0.4, hz * 0.95);
      rb(0.13, 0.34, 0.05, 0.02, tailMat, s * hx * 0.86, B + 0.52, -hz * 0.98);
      rb(0.14, 0.16, 0.09, 0.03, dark, s * (hx + 0.07), B + 0.86, hz * 0.82);           // 大后视镜
      addBox(g, 0.07, 0.025, 0.05, trim, s * (hx + 0.01), B + 0.83, hz * 0.82);
      handle(s * hx * 0.985, B + 0.62, 0.86); handle(s * hx * 0.985, B + 0.62, -0.3);
      doorLine(s * hx * 0.972, B + 0.14, B + 0.6, 0.34); doorLine(s * hx * 0.972, B + 0.14, B + 0.6, -0.42);
    }
    arches(B + r + 0.03);
    rb(0.3, 0.07, 0.34, 0.03, trim, 0, B + 1.15, 0.9);                                 // 车顶通风口
    plate(hz * 0.995, B + 0.26); plate(-hz * 1.0, B + 0.26);
  } else if (kind === 'bus') {
    // 城市公交「12 路」：低地板长车厢 + 侧窗带 + 腰线色带 + 线路牌 + 顶置空调 + 外伸大后视镜
    rb(W * 0.98, 0.5, hz * 1.97, 0.12, paint, 0, B + 0.32, 0);                         // 底盘裙边
    rb(W * 0.985, 0.40, hz * 1.985, 0.07, paint, 0, B + 0.75, 0);                      // 车厢主体下半（窗以下）
    rb(W * 0.95, 0.06, hz * 1.94, 0.02, paint, 0, B + 1.57, 0);                        // 窗框上沿（贴车顶）
    rb(W * 0.96, 0.18, 0.08, 0.02, paint, 0, B + 1.0, -hz * 0.982);                    // 后围下横梁（后窗下方）
    rb(W * 0.80, 0.04, hz * 1.8, 0.02, dark, 0, B + 0.955, 0);                         // 车厢内地板
    rb(W * 0.99, 0.60, hz * 1.90, 0.04, glass, 0, B + 1.24, 0.05);                     // 侧窗带
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) addBox(g, 0.035, 0.64, 0.11, paint, s * hx * 0.992, B + 1.24, -hz * 0.80 + i * hz * 0.27);  // 窗柱
    rb(W * 0.93, 0.84, 0.06, 0.02, glass, 0, B + 1.22, hz * 0.965, -0.08);            // 前挡风
    rb(W * 0.90, 0.38, 0.05, 0.015, glass, 0, B + 1.26, -hz * 0.99, 0.06);            // 后窗
    rb(W * 0.95, 0.12, hz * 1.94, 0.05, paint, 0, B + 1.63, 0);                        // 车顶
    rb(W * 0.62, 0.16, 2.3, 0.07, trim, 0, B + 1.76, -0.6);                           // 顶置空调
    rb(W * 0.5, 0.10, 0.9, 0.04, trim, 0, B + 1.73, 2.4);
    const band = new THREE.MeshPhysicalMaterial({ color: 0xf2c01c, metalness: 0.4, roughness: 0.3, clearcoat: 1 });
    for (const s of [-1, 1]) addBox(g, 0.022, 0.17, hz * 1.9, band, s * hx * 0.995, B + 0.68, 0);          // 亮黄腰线
    for (const zz of [hz * 0.70, -0.6]) for (const s of [-1, 1]) {                                        // 前门 / 中门
      doorLine(s * hx * 0.996, B + 0.42, B + 1.56, zz - 0.48); doorLine(s * hx * 0.996, B + 0.42, B + 1.56, zz + 0.48);
      addBox(g, 0.022, 0.55, 0.82, glass, s * hx * 0.997, B + 1.26, zz);                                    // 车门玻璃
    }
    rb(W * 0.98, 0.20, 0.18, 0.05, trim, 0, B + 0.26, hz * 0.985);                     // 前杠
    rb(W * 0.98, 0.20, 0.18, 0.05, trim, 0, B + 0.26, -hz * 0.99);                     // 后杠
    for (const s of [-1, 1]) {
      rb(0.40, 0.16, 0.08, 0.03, headMat, s * hx * 0.70, B + 0.52, hz * 0.985);
      addBox(g, 0.10, 0.07, 0.05, amberMat, s * hx * 0.90, B + 0.52, hz * 0.97);
      rb(0.22, 0.30, 0.06, 0.02, tailMat, s * hx * 0.82, B + 0.72, -hz * 0.985);
      rb(0.10, 0.30, 0.10, 0.03, dark, s * (hx + 0.16), B + 1.42, hz * 0.93);          // 外伸大后视镜
      addBox(g, 0.18, 0.03, 0.03, trim, s * (hx + 0.07), B + 1.58, hz * 0.93);
      addBox(g, 0.04, 0.34, 0.04, trim, s * (hx + 0.14), B + 1.25, hz * 0.93);
    }
    const texR = textSign('12 路 · 市政中心 - 东岸', '#0e1216', '#ffb648', 512, 64);
    for (const [zz, ry] of [[hz * 0.996, 0], [-hz * 1.0, Math.PI]]) {
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.24), new THREE.MeshBasicMaterial({ map: texR }));
      sm.position.set(0, B + 1.72, zz); sm.rotation.y = ry; g.add(sm);
    }
    arches(B + r + 0.04, 2.6);
    plate(hz * 0.995, B + 0.22); plate(-hz * 1.0, B + 0.26);
  } else if (kind === 'truck') {
    // 厢式货车「疾风」：独立驾驶室 + 大货厢 + 品牌字样 + 油箱 + 大轮弧
    rb(W * 0.96, 0.36, hz * 1.96, 0.06, dark, 0, B + 0.22, 0);                         // 大梁
    rb(W * 0.96, 0.42, hz * 0.34, 0.07, paint, 0, B + 0.545, hz * 0.80);               // 驾驶室下半
    rb(W * 0.94, 0.14, hz * 0.33, 0.05, paint, 0, B + 1.315, hz * 0.80);               // 驾驶室上沿（窗框）
    for (const s of [-1, 1]) { addBox(g, 0.06, 0.50, 0.10, paint, s * hx * 0.955, B + 1.02, 3.02); addBox(g, 0.06, 0.50, 0.10, paint, s * hx * 0.955, B + 1.02, 1.80); }
    rb(W * 0.80, 0.04, hz * 0.3, 0.02, dark, 0, B + 0.76, hz * 0.80);                  // 驾驶室内地板
    rb(W * 0.90, 0.55, 0.06, 0.02, glass, 0, B + 1.02, hz * 0.965, -0.16);             // 前挡风
    for (const s of [-1, 1]) rb(W * 0.02, 0.50, 0.62, 0.02, glass, s * hx * 0.955, B + 1.02, hz * 0.66);
    rb(W * 0.86, 0.10, hz * 0.33, 0.04, paint, 0, B + 1.42, hz * 0.80);                // 驾驶室顶
    rb(W * 0.98, 1.72, hz * 1.56, 0.07, paint, 0, B + 1.12, -hz * 0.28);               // 大货厢
    const red = new THREE.MeshPhysicalMaterial({ color: 0xc8232b, metalness: 0.4, roughness: 0.3, clearcoat: 1 });
    for (const s of [-1, 1]) { addBox(g, 0.022, 0.18, hz * 1.52, red, s * hx * 0.995, B + 0.36, -hz * 0.28); handle(s * hx * 1.0, B + 0.62, hz * 0.14); }
    addBox(g, W * 0.90, 0.03, 0.03, trim, 0, B + 1.98, -hz * 0.28);                     // 货厢顶边
    addBox(g, W * 0.9, 1.62, 0.035, trim, 0, B + 1.12, -hz * 1.065);                   // 尾门
    addBox(g, 0.05, 1.5, 0.05, chrome, 0, B + 1.1, -hz * 1.08);                         // 尾门锁杆
    addBox(g, W * 0.86, 0.06, 0.05, chrome, 0, B + 0.42, -hz * 1.08);                  // 尾门踏板
    const texT = textSign('疾风快运', '#f3f5f8', '#c8232b', 256, 64);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.5), new THREE.MeshBasicMaterial({ map: texT }));
      p.position.set(s * (hx * 1.006), B + 1.30, -hz * 0.28); p.rotation.y = s * Math.PI / 2; g.add(p);
    }
    rb(W * 0.98, 0.22, 0.16, 0.05, trim, 0, B + 0.28, hz * 0.99);                       // 前杠
    rb(W * 0.98, 0.20, 0.16, 0.05, trim, 0, B + 0.26, -hz * 0.99);                      // 后杠
    rb(W * 0.75, 0.24, 0.05, 0.015, dark, 0, B + 0.60, hz * 0.985);                     // 进气格栅
    for (let i = -1; i <= 1; i++) addBox(g, W * 0.70, 0.025, 0.03, chrome, 0, B + 0.60 + i * 0.07, hz * 0.995);
    for (const s of [-1, 1]) {
      rb(0.34, 0.16, 0.07, 0.03, headMat, s * hx * 0.72, B + 0.44, hz * 0.985);
      addBox(g, 0.09, 0.06, 0.05, amberMat, s * hx * 0.92, B + 0.44, hz * 0.97);
      rb(0.20, 0.26, 0.06, 0.02, tailMat, s * hx * 0.84, B + 0.44, -hz * 1.07);
      rb(0.14, 0.30, 0.10, 0.03, dark, s * (hx + 0.14), B + 1.18, hz * 0.90);           // 大后视镜
      addBox(g, 0.16, 0.03, 0.03, trim, s * (hx + 0.06), B + 1.36, hz * 0.90);
      addBox(g, 0.04, 0.30, 0.04, trim, s * (hx + 0.12), B + 1.04, hz * 0.90);
      cy(0.16, 0.16, 0.9, chrome, s * 0.64, B + 0.30, hz * 0.14, 0, 0, Math.PI / 2);    // 两侧油箱
    }
    for (const zz of [spec.wbF, -spec.wbR]) for (const s of [-1, 1]) rb(0.06, 0.10, r * 2.7, 0.03, rubber, s * hx * 0.98, B + r + 0.06, zz);   // 大轮弧
    rb(0.6, 0.09, 0.16, 0.03, amberMat, 0, B + 1.52, hz * 0.78);                        // 车顶警示灯
    plate(hz * 0.995, B + 0.3); plate(-hz * 1.0, B + 0.34);
  } else if (kind === 'police') {
    // 警车：白色车身 + 蓝色腰线 + 车门 POLICE + 车顶红蓝警灯（lightbar 材质挂在 userData 上供闪烁）
    const blue = new THREE.MeshPhysicalMaterial({ color: 0x143a7a, metalness: 0.5, roughness: 0.3, clearcoat: 1 });
    rb(W * 0.97, 0.5, hz * 1.95, 0.12, paint, 0, B + 0.27, 0);
    rb(W * 0.90, 0.10, 0.98, 0.04, paint, 0, B + 0.555, hz * 0.60, -0.03);
    rb(W * 0.86, 0.20, 2.02, 0.06, paint, 0, B + 0.58, -0.18);      // 座舱下半（车窗以下）
    rb(W * 0.84, 0.06, 1.98, 0.03, paint, 0, B + 0.98, -0.18);      // 窗框上沿（车顶下方）
    rb(W * 0.90, 0.30, 1.76, 0.05, glass, 0, B + 0.80, -0.18);      // 车窗玻璃（中间镂空 → 可看见乘客头肩）
    for (const s of [-1, 1]) { addBox(g, 0.06, 0.32, 0.10, paint, s * hx * 0.86, B + 0.805, 0.72); addBox(g, 0.06, 0.32, 0.10, paint, s * hx * 0.86, B + 0.805, -1.08); }
    rb(W * 0.80, 0.04, 1.72, 0.02, dark, 0, B + 0.665, -0.18);      // 座舱内地板（深色）
    for (const s of [-1, 1]) { addBox(g, 0.03, 0.32, 0.08, paint, s * hx * 0.888, B + 0.80, 0.32); addBox(g, 0.03, 0.32, 0.07, paint, s * hx * 0.888, B + 0.80, -0.62); }
    rb(W * 0.82, 0.05, 0.5, 0.015, glass, 0, B + 0.79, 0.72, -0.46);
    rb(W * 0.82, 0.42, 0.06, 0.015, glass, 0, B + 0.78, -1.08, 0.42);
    rb(W * 0.84, 0.07, 1.38, 0.035, paint, 0, B + 1.0, -0.20);                         // 车顶
    for (const s of [-1, 1]) {
      rb(0.02, 0.15, hz * 1.8, 0.008, blue, s * hx * 0.985, B + 0.42, 0);               // 蓝色腰线
      handle(s * hx * 0.985, B + 0.52, 0.12); handle(s * hx * 0.985, B + 0.52, -0.45);
      doorLine(s * hx * 0.972, B + 0.06, B + 0.5, 0.5); doorLine(s * hx * 0.972, B + 0.06, B + 0.5, -0.1);
      rb(0.15, 0.075, 0.09, 0.025, dark, s * (hx + 0.07), B + 0.86, 0.58);
      addBox(g, 0.07, 0.02, 0.045, trim, s * (hx + 0.01), B + 0.83, 0.58);
      cy(0.058, 0.058, 0.03, chrome, s * hx * 0.66, B + 0.4, hz * 0.985, Math.PI / 2, 0, 0);     // 雾灯
      addBox(g, 0.08, 0.06, 0.05, amberMat, s * hx * 0.88, B + 0.4, hz * 0.955);
    }
    const texP = textSign('POLICE', '#143a7a', '#ffffff', 256, 64);
    for (const s of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: texP }));
      pl.position.set(s * (hx * 1.006), B + 0.58, 0.28); pl.rotation.y = s * Math.PI / 2; g.add(pl);
    }
    const lm = new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xff1a1a, emissiveIntensity: 0.25, roughness: 0.3 });
    const rm = new THREE.MeshStandardMaterial({ color: 0x3388ff, emissive: 0x1e6bff, emissiveIntensity: 0.25, roughness: 0.3 });
    rb(0.34, 0.09, 0.2, 0.03, lm, -0.22, B + 1.085, -0.2);
    rb(0.34, 0.09, 0.2, 0.03, rm, 0.22, B + 1.085, -0.2);
    addBox(g, 0.86, 0.03, 0.08, trim, 0, B + 1.03, -0.2);                               // 警灯架
    addBox(g, 0.16, 0.05, 0.03, chrome, 0, B + 1.085, -0.2);
    rb(W * 0.96, 0.15, 0.15, 0.045, trim, 0, B + 0.17, hz * 0.985);                    // 前杠
    for (const s of [-1, 1]) { rb(0.06, 0.3, 0.09, 0.02, trim, s * hx * 0.45, B + 0.36, hz * 1.03); addBox(g, 0.16, 0.035, 0.06, chrome, s * 0.26, B + 0.34, hz * 1.065); }  // 推撞杠
    rb(W * 0.6, 0.26, 0.06, 0.015, dark, 0, B + 0.4, hz * 0.975);
    for (let i = -1; i <= 1; i++) addBox(g, W * 0.56, 0.02, 0.03, chrome, 0, B + 0.4 + i * 0.06, hz * 0.995);
    rb(W * 0.96, 0.15, 0.2, 0.045, trim, 0, B + 0.14, -hz * 0.985);                    // 后杠
    for (const s of [-1, 1]) rb(0.42, 0.085, 0.06, 0.025, tailMat, s * hx * 0.62, B + 0.46, -hz * 0.985);
    arches(B + r + 0.03);
    cy(0.03, 0.03, 0.02, headMat, 0.28, B + 1.02, 0.02, 0, 0, 0);                       // 探照灯
    cy(0.012, 0.012, 0.22, dark, 0.28, B + 0.92, 0.02, 0, 0, 0);
    rb(0.045, 0.06, 0.16, 0.025, paint, 0, B + 1.06, -0.82);
    plate(hz * 0.99, B + 0.2); plate(-hz * 1.0, B + 0.25);
    g.userData.lightbar = { lm, rm };
  } else {
    // taxi：三厢轿车
    rb(W * 0.97, 0.5, hz * 1.95, 0.12, paint, 0, B + 0.27, 0);
    rb(W * 0.90, 0.10, 0.98, 0.04, paint, 0, B + 0.555, hz * 0.60, -0.03);
    rb(W * 0.86, 0.20, 2.02, 0.06, paint, 0, B + 0.58, -0.18);      // 座舱下半（车窗以下）
    rb(W * 0.84, 0.06, 1.98, 0.03, paint, 0, B + 0.98, -0.18);      // 窗框上沿（车顶下方）
    rb(W * 0.90, 0.30, 1.76, 0.05, glass, 0, B + 0.80, -0.18);      // 车窗玻璃（中间镂空 → 可看见乘客头肩）
    for (const s of [-1, 1]) { addBox(g, 0.06, 0.32, 0.10, paint, s * hx * 0.86, B + 0.805, 0.72); addBox(g, 0.06, 0.32, 0.10, paint, s * hx * 0.86, B + 0.805, -1.08); }
    rb(W * 0.80, 0.04, 1.72, 0.02, dark, 0, B + 0.665, -0.18);      // 座舱内地板（深色）
    for (const s of [-1, 1]) { addBox(g, 0.03, 0.32, 0.08, paint, s * hx * 0.888, B + 0.80, 0.32); addBox(g, 0.03, 0.32, 0.07, paint, s * hx * 0.888, B + 0.80, -0.62); }
    rb(W * 0.82, 0.05, 0.5, 0.015, glass, 0, B + 0.79, 0.72, -0.46);
    rb(W * 0.82, 0.42, 0.06, 0.015, glass, 0, B + 0.78, -1.08, 0.42);
    rb(W * 0.84, 0.07, 1.38, 0.035, paint, 0, B + 1.0, -0.20);
    // TAXI 顶灯
    rb(0.62, 0.17, 0.24, 0.04, new THREE.MeshStandardMaterial({ color: 0xfff2a8, emissive: 0xffe14a, emissiveIntensity: 0.9 }), 0, B + 1.12, -0.15);
    const signM = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.15), new THREE.MeshBasicMaterial({ map: textSign('TAXI', '#f7c81e', '#111', 192, 56), side: THREE.DoubleSide }));
    signM.position.set(0, B + 1.12, -0.272); g.add(signM);
    addBox(g, 0.56, 0.03, 0.2, trim, 0, B + 1.045, -0.15);
    // 黑白格子条纹
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) addBox(g, 0.02, 0.09, 0.19, (i % 2 ? trim : white), s * hx * 0.985, B + 0.42, 1.25 - i * 0.28);
    for (const s of [-1, 1]) {
      handle(s * hx * 0.985, B + 0.52, 0.12); handle(s * hx * 0.985, B + 0.52, -0.45);
      doorLine(s * hx * 0.972, B + 0.06, B + 0.5, 0.5); doorLine(s * hx * 0.972, B + 0.06, B + 0.5, -0.1);
      rb(0.15, 0.075, 0.09, 0.025, paint, s * (hx + 0.07), B + 0.86, 0.58);
      addBox(g, 0.07, 0.02, 0.045, trim, s * (hx + 0.01), B + 0.83, 0.58);
      cy(0.055, 0.055, 0.03, chrome, s * hx * 0.66, B + 0.4, hz * 0.985, Math.PI / 2, 0, 0);
      addBox(g, 0.08, 0.06, 0.05, amberMat, s * hx * 0.88, B + 0.4, hz * 0.955);
      rb(0.42, 0.085, 0.06, 0.025, tailMat, s * hx * 0.62, B + 0.46, -hz * 0.985);
    }
    // 车顶黄色号码牌（可选）+ 装饰
    rb(W * 0.6, 0.26, 0.06, 0.015, dark, 0, B + 0.4, hz * 0.975);
    for (let i = -1; i <= 1; i++) addBox(g, W * 0.56, 0.02, 0.03, chrome, 0, B + 0.4 + i * 0.06, hz * 0.995);
    rb(W * 0.96, 0.15, 0.18, 0.045, trim, 0, B + 0.15, hz * 0.985);
    rb(W * 0.96, 0.15, 0.2, 0.045, trim, 0, B + 0.14, -hz * 0.985);
    arches(B + r + 0.03);
    cy(0.04, 0.04, 0.18, chrome, -0.45, B + 0.07, -hz * 1.0, Math.PI / 2, 0, 0);
    rb(0.045, 0.06, 0.16, 0.025, paint, 0, B + 1.06, -0.82);
    plate(hz * 0.99, B + 0.2); plate(-hz * 1.0, B + 0.25);
  }
  // ───────────── v4.20 载具内饰 / 细节套件（按车身实际包围盒自动贴合）─────────────
  {
    const bb = new THREE.Box3().setFromObject(g);
    const botY = bb.min.y, topY = bb.max.y, H = topY - botY, Wd = Math.min(bb.max.x, -bb.min.x);
    const beltY = botY + H * 0.50;                       // 腰线（座椅坐垫高度）
    const seatM = new THREE.MeshStandardMaterial({ color: kind === 'bus' ? 0x24406b : (kind === 'police' ? 0x1a2740 : 0x241c18), roughness: 0.78, metalness: 0.06 });
    dressMaterial(seatM, 'weave', { normalScale: 0.2, map: false });
    const seatM2 = new THREE.MeshStandardMaterial({ color: kind === 'bus' ? 0x2b4c80 : 0x2f2620, roughness: 0.75, metalness: 0.06 });
    const dashM = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.62, metalness: 0.2 });
    const wheelM = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.6, metalness: 0.25 });
    const metalM = new THREE.MeshStandardMaterial({ color: 0xb9c1cc, roughness: 0.22, metalness: 0.95 });
    const seatW = kind === 'bus' ? 0.42 : 0.46;
    const rows = [];                                     // 座椅排（司机排 + 后排，按车长自动排）
    const zStart = hz * (kind === 'sports' ? 0.12 : 0.30);
    const zEnd = -hz * 0.80;
    const step = kind === 'bus' ? 0.86 : 0.9;
    let zz = zStart; let nRows = 0;
    while (zz > zEnd && nRows < (kind === 'bus' ? 8 : 4)) { rows.push(zz); zz -= step; nRows++; }
    if (kind === 'sports') rows.length = 1;
    // ① 座椅（坐垫 + 靠背 + 头枕）左右各一（公交 / 面包车中间留过道）
    for (let ri = 0; ri < rows.length; ri++) {
      const rz = rows[ri];
      const xs = kind === 'bus' ? [Wd * 0.58, -Wd * 0.58] : [Wd * 0.42, -Wd * 0.42];
      for (const sx of xs) {
        rb(seatW, 0.10, 0.46, 0.04, seatM, sx, beltY - 0.02, rz);                       // 坐垫
        rb(seatW, 0.50, 0.11, 0.05, seatM2, sx, beltY + 0.24, rz - 0.2, -0.16);        // 靠背（后仰）
        rb(0.2, 0.15, 0.1, 0.04, seatM, sx, beltY + 0.54, rz - 0.24, -0.16);            // 头枕
        rb(0.03, 0.2, 0.03, 0.01, metalM, sx, beltY + 0.4, rz - 0.215, -0.16);          // 头枕支杆
        if (kind === 'bus' || kind === 'suv' || kind === 'van') rb(0.06, 0.03, 0.42, 0.02, seatM2, sx, beltY + 0.34, rz + 0.03, 1.35);  // 扶手
      }
    }
    // ② 仪表台 + 方向盘 + 中控屏 + 内后视镜 + 遮阳板
    {
      const dz = hz * 0.48, dy = beltY + 0.16;
      rb(Wd * 1.62, 0.16, 0.24, 0.05, dashM, 0, dy, dz - 0.04);
      rb(Wd * 0.42, 0.14, 0.03, 0.015, new THREE.MeshStandardMaterial({ color: 0x0a1626, emissive: 0x2b6fb8, emissiveIntensity: 0.9, roughness: 0.2 }), 0, dy + 0.05, dz - 0.16);
      const swZ = hz * 0.26, swY = beltY + 0.16;
      rb(0.06, 0.06, 0.14, 0.02, wheelM, Wd * 0.42, swY - 0.04, swZ + 0.08, 0.5);       // 转向柱
      { const tw = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 22), wheelM); tw.position.set(Wd * 0.42, swY, swZ); tw.rotation.x = Math.PI / 2 - 0.42; tw.castShadow = true; g.add(tw); }   // 方向盘圈
      rb(0.26, 0.035, 0.03, 0.012, metalM, Wd * 0.42, swY - 0.005, swZ - 0.01, -0.42);  // 辐条
      rb(0.06, 0.06, 0.04, 0.02, seatM2, Wd * 0.42, swY - 0.005, swZ - 0.012, -0.42);
    }
    // ③ 雨刮（挡风玻璃下沿）+ 雾灯（前保险杠）+ 挡泥板（四轮后）+ 排气管 + 车顶天线 / 行李架
    for (const sx of [-1, 1]) {
      addBox(g, 0.44, 0.014, 0.014, wheelM, sx * Wd * 0.36, beltY + 0.14, hz * 0.58, 0, 0, sx * 0.35);
      rb(0.16, 0.08, 0.04, 0.02, headMat, sx * Wd * 0.68, botY + 0.24, hz * 0.955);
      addBox(g, 0.025, 0.24, 0.02, rubber, sx * (hx + 0.005), botY + 0.2, spec.wbF - r * 1.14 - 0.06);
      addBox(g, 0.025, 0.22, 0.02, rubber, sx * (hx + 0.005), botY + 0.2, -spec.wbR + r * 1.14 + 0.06);
      if (kind === 'suv' || kind === 'van' || kind === 'police') { rb(0.035, 0.04, hz * 1.1, 0.015, metalM, sx * hx * 0.56, topY + 0.05, -0.25); }
    }
    if (kind === 'suv' || kind === 'van' || kind === 'pickup') {
      for (let i = 0; i < 3; i++) addBox(g, Wd * 1.12, 0.03, 0.045, metalM, 0, topY + 0.085, hz * 0.06 - i * (hz * 0.34));
    }
    if (kind === 'van' || kind === 'pickup' || kind === 'bus' || kind === 'truck') {
      cy(0.05, 0.05, 0.22, chrome, Wd * 0.4, botY + 0.1, -hz * 0.98, Math.PI / 2, 0, 0);
      cy(0.036, 0.036, 0.012, dark, Wd * 0.4, botY + 0.1, -hz * 0.98 - 0.11, Math.PI / 2, 0, 0);
    }
    rb(0.012, 0.014, 0.5, 0.005, wheelM, -Wd * 0.7, topY + 0.2, -hz * 0.55);            // 后窗除雾天线
  }
  _mergeByMat(g);
  // 车轮
  const wheels = [];
  const halfTrack = spec.track, wbF = spec.wbF, wbR = spec.wbR, ww = 0.26;
  for (const [wx, wz] of [[-halfTrack, wbF], [halfTrack, wbF], [-halfTrack, -wbR], [halfTrack, -wbR]]) {
    const wh = wheelParts(r, ww, kind); g.add(wh.pivot);
    wheels.push({ ...wh, wx, wz });
  }
  return { group: g, wheels, glass, lights: { head: headMat, tail: tailMat, amber: amberMat } };
}
// v2.2 直升机「海鹰」模型（机头朝 +Z；机身中心 = 原点；起落橇底在 y = -1.75）
function buildHeliModel(g, spec) {
  const bodyM = new THREE.MeshStandardMaterial({ color: spec.color || 0x3f4a38, roughness: 0.5, metalness: 0.38 });
  const bodyD = new THREE.MeshStandardMaterial({ color: 0x2c352a, roughness: 0.55, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.55, metalness: 0.55 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x0b1a24, roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.72, clearcoat: 1 });
  const ylw = new THREE.MeshStandardMaterial({ color: 0xd9b53a, roughness: 0.6, metalness: 0.2 });
  const redL = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 2.2 });
  const grnL = new THREE.MeshStandardMaterial({ color: 0x2aff5a, emissive: 0x1adf44, emissiveIntensity: 2.2 });
  const whtL = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d0, emissiveIntensity: 1.6 });
  const add = (mesh, shadow = true) => { if (shadow) mesh.castShadow = true; g.add(mesh); return mesh; };
  // 座舱主体（蛋形）
  const b1 = add(new THREE.Mesh(new THREE.SphereGeometry(1.28, 22, 16), bodyM)); b1.scale.set(0.95, 0.92, 1.85); b1.position.set(0, 0.1, 0.55);
  // 机腹 + 机背整流罩
  const b2 = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 3.4), bodyD)); b2.position.set(0, -0.62, 0.1);
  const b3 = add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 1.7), bodyD)); b3.position.set(0, 1.02, -0.5);
  // 驾驶舱玻璃（前风挡 + 两侧 + 底窗）
  const ck = add(new THREE.Mesh(new THREE.SphereGeometry(1.02, 18, 12), glassM), false); ck.scale.set(0.94, 0.82, 0.9); ck.position.set(0, 0.3, 1.5);
  for (const sx of [-1, 1]) { const sw = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.95), glassM), false); sw.position.set(sx * 1.14, 0.36, 0.95); }
  // 尾梁 + 垂尾 + 平尾 + 尾桨
  const tb = add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.15, 5.4, 12), bodyM)); tb.rotation.x = Math.PI / 2; tb.position.set(0, 0.42, -4.0);
  const fin = add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.75, 1.05), bodyM)); fin.position.set(0, 1.05, -6.65);
  const stab = add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.6), bodyD)); stab.position.set(0, 0.42, -6.1);
  for (const sx of [-1, 1]) { const cap = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.58), ylw), false); cap.position.set(sx * 0.95, 0.42, -6.1); }
  const tailRotor = new THREE.Group(); tailRotor.position.set(0.26, 1.05, -6.72); g.add(tailRotor);
  for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.2), dark); bl.rotation.x = i * Math.PI / 2; tailRotor.add(bl); }
  // 主旋翼：主轴 + 桨毂 + 4 片桨叶（rotor 组绕 Y 旋转）
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 10), dark)).position.set(0, 1.62, 0);
  const rotor = new THREE.Group(); rotor.position.set(0, 2.06, 0); g.add(rotor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 12), dark); rotor.add(hub);
  for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.07, 0.44), dark); bl.rotation.y = i * Math.PI / 2 + 0.42; bl.position.y = 0.04; rotor.add(bl); }
  // 起落橇（两根滑橇 + 4 根支腿）
  for (const sx of [-1.18, 1.18]) {
    const sk = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 4.4, 8), dark)); sk.rotation.x = Math.PI / 2; sk.position.set(sx, -1.70, 0.1);
    for (const sz of [-1.0, 1.25]) { const st = add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 6), dark)); st.rotation.z = sx > 0 ? 0.28 : -0.28; st.position.set(sx * 0.86, -1.18, sz); }
  }
  // 航行灯：左红右绿 + 尾白 + 机腹探照灯
  const nl = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), redL), false); nl.position.set(-1.28, 0.42, 0.35);
  const nr = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), grnL), false); nr.position.set(1.28, 0.42, 0.35);
  const nw = add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), whtL), false); nw.position.set(0, 1.3, -7.05);
  const sp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.26, 10), whtL), false); sp.rotation.x = Math.PI / 2; sp.position.set(0, -0.95, 1.7);
  // 舱门把手 / 侧面涂装条
  for (const sx of [-1, 1]) { const st = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 2.4), ylw), false); st.position.set(sx * 1.2, -0.05, 0.2); }
  _mergeByMat(g);
  return { group: g, wheels: [], rotor, tailRotor, glass: glassM };
}
// 皮卡货斗里的货物（木箱 + 油桶 + 绑绳）
function rboxCargo(g, B, rb) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6c44, roughness: 0.86 });
  const woodD = new THREE.MeshStandardMaterial({ color: 0x6b5233, roughness: 0.88 });
  const green = new THREE.MeshStandardMaterial({ color: 0x3d6a45, roughness: 0.8 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xc8a35c, roughness: 0.9 });
  // 木箱（带木条框）
  rb(0.82, 0.5, 0.82, 0.02, wood, -0.3, B + 0.87, -1.45, 0, 0.2, 0);
  for (const xx of [-0.72, 0.12]) addBox(g, 0.06, 0.52, 0.84, woodD, xx - 0.3 + (xx < 0 ? 0.0 : 0.0), B + 0.87, -1.45, 0, 0.2, 0);
  addBox(g, 0.84, 0.06, 0.07, woodD, -0.27, B + 1.13, -1.45, 0, 0.2, 0);
  // 军绿箱
  rb(0.5, 0.36, 0.5, 0.03, green, 0.42, B + 0.80, -2.0, 0, -0.15, 0);
  addBox(g, 0.52, 0.03, 0.1, rope, 0.42, B + 0.9, -2.0, 0, -0.15, 0, 0);
  // 油桶
  const bc = new THREE.MeshStandardMaterial({ color: 0xb43a2a, roughness: 0.5, metalness: 0.6 });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.56, 16), bc); b.position.set(0.5, B + 1.04, -1.28); b.castShadow = true; g.add(b);
  const b2 = new THREE.Mesh(new THREE.TorusGeometry(0.202, 0.02, 6, 18), bc); b2.rotation.x = Math.PI / 2; b2.position.set(0.5, B + 1.04, -1.28); g.add(b2);
  void woodD;
}

/* ══════════════════════════════════ 载具管理 ══════════════════════════════════ */
// v4.16 水上载具模型：快艇「浪尖」/ 游艇「海风」（船头朝 +Z；原点 = 船体中心；水线 ≈ 原点 - spec.float）
function buildBoatModel(g, spec, kind) {
  const B = -spec.hy, hx = spec.hx, hz = spec.hz, W = hx * 2;
  const paint = new THREE.MeshPhysicalMaterial({ color: spec.color, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f5f8, metalness: 0.15, roughness: 0.3, clearcoat: 0.8 });
  const navy = new THREE.MeshPhysicalMaterial({ color: 0x12294a, metalness: 0.3, roughness: 0.35, clearcoat: 0.7 });
  const accent = new THREE.MeshStandardMaterial({ color: kind === 'cruiser' ? 0xffb347 : 0x2fd3ff, roughness: 0.4, metalness: 0.4 });
  const wood = new THREE.MeshStandardMaterial({ color: 0xb1804a, roughness: 0.78, metalness: 0.05 });
  const woodD = new THREE.MeshStandardMaterial({ color: 0x7a5730, roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.62, metalness: 0.45 });
  const leather = new THREE.MeshStandardMaterial({ color: 0xe8e3d6, roughness: 0.62, metalness: 0.05 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.4, metalness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd5dce5, roughness: 0.14, metalness: 1.0 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x0a1622, roughness: 0.05, metalness: 0.25, transparent: true, opacity: 0.55, clearcoat: 1 });
  const redL = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 2.0 });
  const grnL = new THREE.MeshStandardMaterial({ color: 0x2aff5a, emissive: 0x1adf44, emissiveIntensity: 2.0 });
  const whtL = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1.4 });
  const rbox = (w, h, d, rad, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w * 0.47, h * 0.47, d * 0.47)), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const cyl = (rt, rbm, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rbm, h, seg), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
  };
  if (kind === 'speedboat') {
    rbox(W * 0.84, 0.40, hz * 1.72, 0.16, paint, 0, B + 0.20, -hz * 0.08);            // 主船体
    rbox(W * 0.66, 0.36, hz * 0.46, 0.12, paint, 0, B + 0.24, hz * 0.70);             // 船艏（中段）
    rbox(W * 0.40, 0.30, hz * 0.24, 0.10, paint, 0, B + 0.27, hz * 0.96);             // 船艏（尖段）
    for (const s of [-1, 1]) {                                                         // 舷侧饰条 / 防撞条
      addBox(g, 0.045, 0.10, hz * 1.8, accent, s * hx * 0.945, B + 0.36, -hz * 0.06);
      addBox(g, 0.055, 0.06, hz * 1.86, trim, s * hx * 0.955, B + 0.45, -hz * 0.06);
    }
    rbox(W * 0.80, 0.05, hz * 1.42, 0.02, wood, 0, B + 0.445, -hz * 0.17);            // 柚木甲板
    rbox(W * 0.56, 0.05, hz * 0.42, 0.02, wood, 0, B + 0.44, hz * 0.66);              // 艏甲板
    rbox(W * 0.62, 0.10, hz * 0.86, 0.03, dark, 0, B + 0.475, -hz * 0.22);            // 座舱内舱
    for (const s of [-1, 1]) {                                                         // 双前座 + 靠背
      rbox(0.44, 0.12, 0.42, 0.05, leather, s * 0.36, B + 0.55, -hz * 0.12);
      rbox(0.44, 0.34, 0.10, 0.04, leather, s * 0.36, B + 0.72, -hz * 0.12 - 0.24, -0.12);
    }
    rbox(W * 0.62, 0.12, 0.40, 0.05, leather, 0, B + 0.55, -hz * 0.62);               // 后排长椅
    rbox(W * 0.62, 0.34, 0.10, 0.04, leather, 0, B + 0.72, -hz * 0.62 - 0.24, -0.10);
    rbox(W * 0.60, 0.22, 0.22, 0.06, dark, 0, B + 0.60, hz * 0.20);                   // 仪表台
    cyl(0.025, 0.025, 0.22, trim, -0.36, B + 0.70, hz * 0.12, 0.9, 0, 0);              // 转向柱
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 18), dark); sw.position.set(-0.36, B + 0.78, hz * 0.07); sw.rotation.x = 0.5; g.add(sw);
    addBox(g, W * 0.66, 0.36, 0.022, glassM, 0, B + 0.80, hz * 0.30, -0.46);           // 弧形挡风玻璃
    for (const s of [-1, 1]) addBox(g, 0.035, 0.38, 0.035, chrome, s * hx * 0.64, B + 0.80, hz * 0.30, -0.46);
    addBox(g, W * 0.70, 0.03, 0.03, chrome, 0, B + 0.965, hz * 0.38);                 // 挡风上沿
    for (const s of [-1, 1]) {                                                         // 船艏不锈钢护栏
      cyl(0.022, 0.022, 0.42, chrome, s * hx * 0.60, B + 0.64, hz * 0.56, 0, 0, 0.16);
      cyl(0.022, 0.022, 0.40, chrome, s * hx * 0.36, B + 0.64, hz * 0.94, 0, 0, 0.28);
      cyl(0.022, 0.022, 0.34, chrome, s * hx * 0.14, B + 0.62, hz * 1.03, 0, 0, 0.55);
      cyl(0.03, 0.03, 0.14, chrome, s * hx * 0.62, B + 0.54, -hz * 0.42);              // 系缆桩
    }
    addBox(g, W * 0.78, 0.028, 0.28, paint, 0, B + 0.50, hz * 0.82, 0.10);             // 艏甲板饰板
    rbox(0.08, 0.16, 0.26, 0.03, trim, hx * 0.55, B + 0.52, hz * 0.92);                // 锚
    rbox(0.44, 0.44, 0.34, 0.08, dark, 0, B + 0.50, -hz * 1.04);                       // 舷外机
    rbox(0.30, 0.26, 0.22, 0.06, paint, 0, B + 0.74, -hz * 1.02);
    cyl(0.06, 0.06, 0.60, trim, 0, B + 0.22, -hz * 1.08);
    rbox(0.05, 0.16, 0.20, 0.02, trim, 0, B + 0.12, -hz * 1.08);
    const rl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), redL); rl.position.set(-hx * 0.42, B + 0.52, hz * 0.90); g.add(rl);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), grnL); gl.position.set(hx * 0.42, B + 0.52, hz * 0.90); g.add(gl);
    const wl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), whtL); wl.position.set(0, B + 0.98, -hz * 1.10); g.add(wl);
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.22), new THREE.MeshBasicMaterial({ map: textSign('浪尖 · LOTUS 07', '#0f2946', '#7fe7ff', 320, 64), side: THREE.DoubleSide }));
    nm.position.set(-hx * 0.947, B + 0.30, -0.5); nm.rotation.y = -Math.PI / 2; g.add(nm);
    const nm2 = nm.clone(); nm2.position.x = hx * 0.947; nm2.rotation.y = Math.PI / 2; g.add(nm2);
  } else {
    rbox(W * 0.90, 0.62, hz * 1.78, 0.24, paint, 0, B + 0.34, -hz * 0.06);            // 深蓝主船体
    rbox(W * 0.70, 0.52, hz * 0.42, 0.16, paint, 0, B + 0.42, hz * 0.72);             // 船艏
    rbox(W * 0.42, 0.44, hz * 0.22, 0.12, paint, 0, B + 0.48, hz * 0.96);             // 艏尖
    rbox(W * 0.86, 0.10, hz * 1.74, 0.04, white, 0, B + 0.68, -hz * 0.06);            // 白色舷墙
    for (const s of [-1, 1]) addBox(g, 0.05, 0.08, hz * 1.84, navy, s * hx * 0.955, B + 0.56, -hz * 0.06);
    rbox(W * 0.78, 0.05, hz * 1.5, 0.02, wood, 0, B + 0.74, -hz * 0.12);              // 柚木甲板
    rbox(W * 0.70, 0.56, hz * 0.70, 0.10, white, 0, B + 1.02, hz * 0.10);             // 驾驶舱上层建筑
    for (const s of [-1, 1]) addBox(g, 0.03, 0.26, hz * 0.58, glassM, s * hx * 0.705, B + 1.08, hz * 0.12);   // 舱窗玻璃带
    addBox(g, W * 0.64, 0.34, 0.03, glassM, 0, B + 1.08, hz * 0.455, -0.32);          // 前风挡
    rbox(W * 0.74, 0.07, hz * 0.76, 0.03, white, 0, B + 1.335, hz * 0.06);            // 顶棚
    for (const s of [-1, 1]) addBox(g, 0.07, 0.52, 0.10, white, s * hx * 0.45, B + 1.60, -hz * 0.12, -0.25);   // 雷达拱
    rbox(W * 0.40, 0.09, 0.34, 0.03, white, 0, B + 1.88, -hz * 0.18);
    cyl(0.16, 0.18, 0.10, white, 0, B + 1.99, -hz * 0.18);                            // 雷达球
    rbox(W * 0.62, 0.12, 0.42, 0.05, leather, 0, B + 0.83, -hz * 0.52);               // 后甲板沙发
    rbox(W * 0.62, 0.34, 0.10, 0.04, leather, 0, B + 1.0, -hz * 0.52 - 0.24, -0.1);
    rbox(W * 0.52, 0.10, hz * 0.36, 0.05, leather, 0, B + 0.80, hz * 0.78);           // 艏甲板日光垫
    rbox(0.24, 0.14, 0.24, 0.04, trim, 0, B + 0.80, hz * 1.0);                        // 锚机
    for (const s of [-1, 1]) {                                                         // 不锈钢护栏
      cyl(0.022, 0.022, 0.46, chrome, s * hx * 0.66, B + 0.92, hz * 0.55, 0, 0, 0.12);
      cyl(0.022, 0.022, 0.46, chrome, s * hx * 0.5, B + 0.94, hz * 0.84, 0, 0, 0.2);
      cyl(0.022, 0.022, 0.42, chrome, s * hx * 0.28, B + 0.94, hz * 1.04, 0, 0, 0.45);
      addBox(g, 0.025, 0.025, hz * 0.62, chrome, s * hx * 0.68, B + 1.14, hz * 0.70, 0.22);
      for (const zz of [-hz * 0.2, -hz * 0.45, -hz * 0.7]) cyl(0.022, 0.022, 0.42, chrome, s * hx * 0.955, B + 0.90, zz);
    }
    rbox(W * 0.80, 0.08, hz * 0.30, 0.04, woodD, 0, B + 0.30, -hz * 0.98);            // 船尾泳台
    for (const s of [-1, 1]) addBox(g, 0.03, 0.5, 0.03, chrome, s * hx * 0.42, B + 0.42, -hz * 0.93);
    cyl(0.018, 0.018, 0.95, chrome, 0, B + 1.55, -hz * 0.72);                         // 旗杆
    addBox(g, 0.015, 0.42, 0.62, new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.7, side: THREE.DoubleSide }), 0, B + 1.80, -hz * 0.72 - 0.32);
    const rl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), redL); rl.position.set(-hx * 0.5, B + 0.86, hz * 0.86); g.add(rl);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), grnL); gl.position.set(hx * 0.5, B + 0.86, hz * 0.86); g.add(gl);
    const wl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), whtL); wl.position.set(0, B + 2.05, -hz * 0.2); g.add(wl);
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), new THREE.MeshBasicMaterial({ map: textSign('海风 · SEA BREEZE 08', '#0f2547', '#ffffff', 384, 72), side: THREE.DoubleSide }));
    nm.position.set(-hx * 0.955, B + 0.42, 0.3); nm.rotation.y = -Math.PI / 2; g.add(nm);
    const nm2 = nm.clone(); nm2.position.x = hx * 0.955; nm2.rotation.y = Math.PI / 2; g.add(nm2);
  }
  _mergeByMat(g);
  return { group: g, wheels: [], glass: glassM };
}
export class VehicleManager {
  constructor(scene, map, physics, player, hud, sfx) {
    this.scene = scene; this.map = map; this.physics = physics; this.player = player; this.hud = hud; this.sfx = sfx;
    this.vehicles = [];       // 可驾驶
    this.statics = [];        // v4.59：旧静态停放车已全部改为动态载具（保留空数组兼容旧引用）
    this.parkedCount = 0;     // v4.59：由静态转动态的停放车辆数
    this._visT = 0;
    this.active = null;
    this.near = null;
    this.speed = 0;           // 当前车速 m/s
    this.camYaw = 0;
    this.camPos = new THREE.Vector3();
    this._hitCool = new Map();
    this.hornT = 0;
    // —— v4.62：活跃载具调度 + 车灯 2.0 ——
    this._awake = new Set();     // 本步需要跑车辆控制器的载具（其余休眠车直接跳过）
    this._wakeT = 0;             // 唤醒/休眠刷新计时（每 0.25s 一次）
    this.preMs = 0; this._preCalls = 0; this._preAwakeLast = 0; this._wakeRefreshes = 0;
    this._spots = null; this._spotOn = false; this._v3a = new THREE.Vector3(); this._v3b = new THREE.Vector3();
    // —— v1.8 联机同步 ——
    this.netSend = null;      // (msg) => void，联机时由 main.js 注入
    this.myId = '';           // 本机玩家 id
    this._netAcc = 0;         // 上报节流
    this._netAccNum = 0;
    // —— v4.13：NPC 乘员 ——
    this.onPlayerExit = null; // 玩家下车时回调（main.js 注入 → 车上乘客一并下车）
    this._passFreeT = 0;
    this.vehdmg = null;       // v4.16：载具耐久 / 破碎系统（main.js 注入）
  }

  /* v4.62：唤醒一辆载具（加入活跃集合，下一物理子步起跑控制器） */
  _wake(v) { if (!v) return; v._slp = false; this._awake.add(v); }
  /* v4.62：刷新活跃载具集合（玩家 50m 内 / 被撞动 / 玩家驾驶 / 残骸 / 船与直升机 / 联机远端） */
  _refreshAwake() {
    const ppos = this.player && this.player.pos;
    const keep = new Set();
    for (const v of this.vehicles) {
      const remote = this._isRemote(v);
      let awake;
      if (remote || v === this.active || v.occupied || v.boat || v.heli || (v.dmg && v.dmg.dead)) awake = true;
      else {
        const t = v.rb.translation();
        let d2 = 0; if (ppos) { const dx = t.x - ppos.x, dz = t.z - ppos.z; d2 = dx * dx + dz * dz; }
        const lv0 = v.rb.linvel(); const fast = Math.hypot(lv0.x, lv0.z) > 0.3;
        if (v._slp) awake = fast || d2 < 50 * 50;                 // 休眠中：靠近 50m 或被撞动 → 唤醒
        else awake = d2 < 55 * 55 || fast;                        // 清醒中：远离 55m 且静止 → 休眠
        if (!awake) {
          for (let i = 0; i < 4; i++) { v.ctrl.setWheelEngineForce(i, 0); v.ctrl.setWheelSteering(i, 0); v.ctrl.setWheelBrake(i, 0); }
          v._slp = true; v.speed = 0;
        } else v._slp = false;
      }
      if (awake) keep.add(v);
    }
    this._awake = keep; this._wakeRefreshes++;
  }
  awakeCount() { return this._awake.size; }
  /* v4.62：车灯控制（head/tail/amber 材质强度 + 玩家车 2 盏聚光前照灯） */
  _setLights(v, head, tail, amber) {
    const L = v && v.lights; if (!L) return;
    if (L.head) L.head.emissiveIntensity = head;
    if (L.tail) L.tail.emissiveIntensity = tail;
    if (L.amber) L.amber.emissiveIntensity = amber;
  }
  _ensureSpots() {
    if (this._spots) return;
    const out = [];
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.SpotLight(0xfff0cc, 0, 38, 0.52, 0.6, 1.1);
      sp.visible = false; sp.castShadow = false;
      this.scene.add(sp); this.scene.add(sp.target);
      out.push(sp);
    }
    this._spots = out;
  }
  _updateSpots(v) {
    this._ensureSpots();
    if (!v || !v.lights || v.heli || v.boat) { for (const sp of this._spots) sp.visible = false; this._spotOn = false; return; }
    v.group.updateMatrixWorld();
    const hx = v.spec.hx, hz = v.spec.hz, B = -v.spec.hy;
    for (let i = 0; i < 2; i++) {
      const sp = this._spots[i], sx = i === 0 ? -1 : 1;
      const a = this._v3a.set(sx * hx * 0.62, B + 0.36, hz * 0.96); v.group.localToWorld(a);
      const b = this._v3b.set(sx * hx * 0.42, B + 0.02, hz + 18); v.group.localToWorld(b);
      sp.position.copy(a); sp.target.position.copy(b); sp.intensity = 3.2; sp.visible = true;
    }
    this._spotOn = true;
  }

  /* ══════════════ v1.8：载具位置联机同步 ══════════════ */
  setNet(send, myId) { this.netSend = send || null; this.myId = myId || ''; this._netAcc = 0; }

  // 该载具是否正被「别人」驾驶（本机只做运动学回放，不跑车辆物理）
  _isRemote(v) { return !!(v.net && v.net.owner && v.net.owner !== this.myId); }

  // 当前水平速度（本机动态刚体取 linvel；远端载具取回放速度）
  _lv(v) {
    if (this._isRemote(v)) return { x: v.net.vx, z: v.net.vz };
    const lv = v.rb.linvel(); return { x: lv.x, z: lv.z };
  }

  _pose(v) {
    const t = v.rb.translation(), q = v.rb.rotation();
    return { x: +t.x.toFixed(2), y: +t.y.toFixed(2), z: +t.z.toFixed(2), q: [+q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)] };
  }

  _q4(arr) {
    if (arr && arr.length === 4) return { x: +arr[0], y: +arr[1], z: +arr[2], w: +arr[3] };
    return { x: 0, y: 0, z: 0, w: 1 };
  }

  // 服务端确认本机是车主 → 恢复动态物理，本机权威模拟
  _netMine(v) {
    if (v.net.mode === 'mine' && v.net.owner === this.myId) return;
    v.net.owner = this.myId; v.net.ownerName = ''; v.net.mode = 'mine'; v.net.cur = null; v.net.tgt = null; v.net.spd = 0; v.net.vx = 0; v.net.vz = 0;
    const R = this.physics.R;
    if (v.rb.bodyType && v.rb.bodyType() !== 0) {
      v.rb.setBodyType(R.RigidBodyType.Dynamic, true);
      v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      v.rb.wakeUp();
    }
    this._netAcc = 0;
  }

  // 别人开始开这辆车 → 切运动学，按 15Hz 收到的位姿平滑跟随
  _netTakeRemote(v, ownerId, ownerName, x, y, z, qArr, spd = 0) {
    this._wake(v);
    const q = this._q4(qArr);
    v.net.owner = ownerId; v.net.ownerName = ownerName || '玩家'; v.net.mode = 'remote'; v.net.spd = spd || 0; v.net.vx = 0; v.net.vz = 0;
    v.net.cur = { x, y, z, q: { ...q } }; v.net.tgt = { x, y, z, q: { ...q } };
    if (v === this.active) this.exit(false);                 // 极端竞态：本机也在开 → 让给服务器认定的车主
    v.occupied = true;
    const R = this.physics.R;
    v.rb.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
    v.rb.setTranslation({ x, y, z }, true); v.rb.setRotation(q, true);
    v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.steer = 0;
  }

  // 对方松手 → 恢复动态物理，带上最后的速度让车按物理滑行 / 驻车
  _netRelease(v, x, y, z, qArr, vx = 0, vy = 0, vz = 0) {
    v.net.owner = ''; v.net.ownerName = ''; v.net.mode = ''; v.net.cur = null; v.net.tgt = null; v.net.spd = 0; v.net.vx = 0; v.net.vz = 0;
    v.occupied = false;
    const R = this.physics.R;
    v.rb.setBodyType(R.RigidBodyType.Dynamic, true);
    if (qArr && qArr.length === 4) { v.rb.setTranslation({ x, y, z }, true); v.rb.setRotation(this._q4(qArr), true); }
    else { v.rb.setTranslation({ x, y, z }, true); }
    v.rb.setLinvel({ x: vx || 0, y: vy || 0, z: vz || 0 }, true);
    v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.steer = 0; v.speed = 0;
    v.rb.wakeUp();
  }

  // 没人在开的载具：对齐到服务器记录的停放位置
  _netPark(v, x, y, z, qArr) {
    if (v === this.active) return;
    if (v.net.mode === 'remote') { this._netRelease(v, x, y, z, qArr, 0, 0, 0); return; }
    if (!qArr || qArr.length !== 4) return;
    const R = this.physics.R;
    v.rb.setBodyType(R.RigidBodyType.Dynamic, true);
    v.rb.setTranslation({ x, y, z }, true); v.rb.setRotation(this._q4(qArr), true);
    v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v._slp = false;
  }

  // 加入房间：服务器下发的全部载具状态
  applyWelcome(list) {
    if (!Array.isArray(list)) return;
    for (const rec of list) {
      const v = this.vehicles.find(x => x.id === rec.id); if (!v || !rec || !rec.q) continue;
      if (rec.owner && rec.owner !== this.myId) this._netTakeRemote(v, rec.owner, rec.ownerName, +rec.x, +rec.y, +rec.z, rec.q, 0);
      else if (!rec.owner) this._netPark(v, +rec.x, +rec.y, +rec.z, rec.q);
    }
  }

  // 断开 / 回单机：所有远端载具恢复为本机动态模拟
  netReset() {
    for (const v of this.vehicles) {
      if (v.net.mode === 'remote') {
        const c = v.net.cur || { x: 0, y: 0, z: 0, q: { x: 0, y: 0, z: 0, w: 1 } };
        this._netRelease(v, c.x, c.y, c.z, [c.q.x, c.q.y, c.q.z, c.q.w], 0, 0, 0);
      }
      v.net.owner = ''; v.net.ownerName = ''; v.net.mode = ''; v.net.cur = null; v.net.tgt = null; v.net.spd = 0; v.net.vx = 0; v.net.vz = 0;
    }
    this._netAcc = 0;
  }

  // 收到服务器转发的 'veh' 消息
  onNetVeh(m) {
    if (!m || !m.id) return;
    const v = this.vehicles.find(x => x.id === m.id); if (!v) return;
    const q = m.q && m.q.length === 4 ? m.q : null;
    if (m.owner && m.owner === this.myId) {
      if (v === this.active) this._netMine(v);          // 服务端确认：这辆车归本机驾驶（动态物理）
      return;
    }
    if (m.owner && m.owner !== this.myId) {
      if (v.net.mode !== 'remote' || v.net.owner !== m.owner) {
        this._netTakeRemote(v, m.owner, m.ownerName, +m.x, +m.y, +m.z, q, m.spd || 0);
      } else {
        v.net.tgt = { x: +m.x, y: +m.y, z: +m.z, q: this._q4(q || [v.net.tgt.q.x, v.net.tgt.q.y, v.net.tgt.q.z, v.net.tgt.q.w]) };
        v.net.spd = m.spd || 0;
      }
    } else if (!m.owner) {
      if (v.net.mode === 'remote') this._netRelease(v, +m.x, +m.y, +m.z, q, m.vx || 0, m.vy || 0, m.vz || 0);
      else if (v.net.owner !== this.myId && v !== this.active) this._netPark(v, +m.x, +m.y, +m.z, q);
    }
  }

  // 远端载具：每个物理子步把平滑后的位姿写给运动学刚体
  _remoteStep(v, h) {
    const n = v.net, c = n.cur, t = n.tgt;
    if (!c || !t) return;
    const k = Math.min(1, h * 16);
    const px = c.x, pz = c.z;
    c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
    let qx = t.q.x, qy = t.q.y, qz = t.q.z, qw = t.q.w;
    const dot = c.q.x * qx + c.q.y * qy + c.q.z * qz + c.q.w * qw;
    if (dot < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
    c.q.x += (qx - c.q.x) * k; c.q.y += (qy - c.q.y) * k; c.q.z += (qz - c.q.z) * k; c.q.w += (qw - c.q.w) * k;
    const l = Math.hypot(c.q.x, c.q.y, c.q.z, c.q.w) || 1;
    c.q.x /= l; c.q.y /= l; c.q.z /= l; c.q.w /= l;
    v.rb.setNextKinematicTranslation({ x: c.x, y: c.y, z: c.z });
    v.rb.setNextKinematicRotation({ x: c.q.x, y: c.q.y, z: c.q.z, w: c.q.w });
    n.vx += ((c.x - px) / h - n.vx) * 0.5;
    n.vz += ((c.z - pz) / h - n.vz) * 0.5;
  }

  init() {
    if (!this.physics || !this.physics.ready) return;
    const spawns = this.map.vehicleSpawns || [];
    for (const sp of spawns) {
      const spec = VEHICLE_SPECS[sp.kind] || VEHICLE_SPECS.taxi;
      this._spawnVehicle({ ...spec, kind: sp.kind, x: sp.x, z: sp.z, yaw: sp.yaw || 0, baseY: (typeof sp.y === 'number' ? sp.y : 0), id: sp.id || ('car' + this.vehicles.length) });   // v2.8：sp.y = 高架桥面起落高度
    }
    // v4.59：全城静态停放车 → 动态载具 —— 与开局可驾驶车同一套动态刚体 + 四轮控制器，可上车驾驶 / 被撞 / 被炸 / 联机同步
    const staticCars = this.map.staticCars || [];
    for (let i = 0; i < staticCars.length; i++) {
      const sp = staticCars[i];
      const base = VEHICLE_SPECS[sp.kind] || VEHICLE_SPECS.taxi;
      const spec = { ...base, kind: sp.kind, color: sp.color || base.color };
      this._spawnVehicle({ ...spec, x: sp.x, z: sp.z, yaw: sp.yaw || 0, id: sp.id || ('park' + i), parked: true });
    }
    this.parkedCount = staticCars.length;
    this._refreshAwake();    // v4.62：初始化活跃载具集合
    // v4.16：水上载具 —— 沿海岸线自动选址停泊（2 艘快艇 + 1 艘游艇）
    if (this.map.islandRadius && this.map.islandSDF) {
      const boats = [['speedboat', 'boat0'], ['speedboat', 'boat1'], ['cruiser', 'boat2']];
      let ang = 0.35;
      for (const [kind, id] of boats) {
        const sp = this._boatSpot(ang); if (!sp) continue;
        ang = sp.a + 1.9;
        const spec = VEHICLE_SPECS[kind];
        this._spawnBoat({ ...spec, kind, x: sp.x, z: sp.z, yaw: sp.yaw, id });
      }
    }
  }

  /* ══════════════ v4.16：水上载具（快艇 / 游艇） ══════════════ */
  _waterY() { const d = this.map.islandDef; return d && typeof d.water === 'number' ? d.water : -0.75; }
  _boatFloatY(v) { return this._waterY() + (v.float || 0.32); }
  // 沿海岸线找一处停泊点：离岸 ~4.4m（浅水/沙滩边），且不与岸上碰撞体重叠
  _boatSpot(a0) {
    const m = this.map, cols = m.colliders || [];
    for (let k = 0; k < 40; k++) {
      const a = a0 + k * 0.157;                                  // 40 个候选角度（约每 9° 一个，绕岛一整圈）
      const R = m.islandRadius(a);
      if (!(R > 100 && R < 900)) continue;
      const ca = Math.cos(a), sa = Math.sin(a);
      const x = ca * (R + 4.6), z = sa * (R + 4.6);
      if (Math.hypot(x, z) > 1040) continue;                     // 太远（超出航行圈）
      if (m.islandSDF && m.islandSDF(x, z) < 3.0) continue;      // 必须在海里（离岸 ≥3m）
      // 该处海面上不能压着碰撞盒（岬角礁石 / 栈桥 / 海蚀柱等）
      let hit = false;
      for (let i = 0; i < cols.length; i++) {
        const b = cols[i];
        if (b.maxY <= 0.3 || b.minY >= 1.8) continue;
        if (x > b.minX - 3.0 && x < b.maxX + 3.0 && z > b.minZ - 3.0 && z < b.maxZ + 3.0) { hit = true; break; }
      }
      if (hit) continue;
      return { a, x, z, yaw: Math.atan2(ca, sa) };              // 船头朝外海
    }
    return null;
  }
  _spawnBoat(v) {
    const R = this.physics.R, world = this.physics.world;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.yaw || 0, 0));
    const fy = this._boatFloatY(v);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(v.x, fy, v.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.5).setAngularDamping(2.6).setGravityScale(0).setCcdEnabled(true).setCanSleep(false));
    const col = world.createCollider(R.ColliderDesc.cuboid(v.hx, v.hy, v.hz).setMass(v.mass).setFriction(0.12).setRestitution(0.05), body);
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: null });
    const model = buildModel(v, v.kind);
    model.group.position.set(v.x, fy, v.z); model.group.quaternion.copy(q);
    this.scene.add(model.group);
    const veh = {
      ...v, spec: v, rb: body, col, ctrl: null, group: model.group, wheels: [], defs: [],
      steer: 0, speed: 0, restY: fy, occupied: false, boat: true,
      bob: Math.random() * 6.28, sinkK: 0,
      net: { owner: '', ownerName: '', mode: '', cur: null, tgt: null, spd: 0, vx: 0, vz: 0 },
      passengers: [], glass: model.glass || null, glassBase: model.glass ? model.glass.opacity : 0.55,
    };
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: veh });
    this.physics.vehicles.push({ rb: body, mass: v.mass, ref: veh });
    this.vehicles.push(veh);
    this._awake.add(veh);
    return veh;
  }
  _idleBoat(v, h) {
    const t = v.rb.translation(), fy = this._boatFloatY(v);
    const alive = !(v.dmg && v.dmg.dead);
    if (alive) {
      v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      v.rb.setTranslation({ x: t.x, y: fy + Math.sin((performance.now() / 1000) * 1.1 + v.bob) * 0.035, z: t.z }, true);
    } else this._boatSinkStep(v, h);
    v.speed = 0;
  }
  _boatSinkStep(v, h) {
    const t = v.rb.translation(), fy = this._boatFloatY(v);
    const K = Math.min(1, v.sinkK + h * 0.10); v.sinkK = K;
    const y = Math.max(fy - 1.75, t.y - 0.14 * h);
    const q = v.rb.rotation(); const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10 + 0.10 * K, yaw, 0.62 * K));
    v.rb.setTranslation({ x: t.x, y, z: t.z }, true); v.rb.setRotation({ x: qq.x, y: qq.y, z: qq.z, w: qq.w }, true);
    v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.speed = 0;
  }
  _driveBoat(v, h) {
    if (v.dmg && v.dmg.dead) { this._boatSinkStep(v, h); return; }
    const p = this.player, K = p.keys;
    const W = K.has('KeyW') || K.has('ArrowUp'), S = K.has('KeyS') || K.has('ArrowDown');
    const A = K.has('KeyA') || K.has('ArrowLeft'), D = K.has('KeyD') || K.has('ArrowRight');
    const HB = K.has('Space');
    const q = v.rb.rotation();
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const t = v.rb.translation();
    const fwdSp = v.speed || 0;                          // 当前前进速度（有阻尼加速）
    let tgt = 0;
    if (W) tgt = v.maxSpeed; else if (S) tgt = -v.topSpeedRev;
    if (HB) tgt = 0;
    const acc = HB ? 2.2 : (W || S ? 0.55 : 0.9);        // 手刹急停快 / 松手滑行减速慢
    let nF = fwdSp + (tgt - fwdSp) * Math.min(1, h * acc);
    // 转向：有速度才好转弯（低速转向较弱，高速更灵活）
    const sp01 = Math.min(1, Math.abs(nF) / 5);
    const target = ((A ? 1 : 0) - (D ? 1 : 0)) * v.maxSteer * (0.25 + 0.75 * sp01) * (nF < -0.5 ? -1 : 1);
    v.steer += (target - v.steer) * Math.min(1, h * 2.6);
    const nYaw = yaw + v.steer * h * 1.15 + (v._yawExtra || 0);
    v._yawExtra = 0;
    // 侧向漂移收敛
    const nfx = Math.sin(nYaw), nfz = Math.cos(nYaw);
    let nx = t.x + nfx * nF * h, nz = t.z + nfz * nF * h;
    // 不能开上岸：沿角度推回岸线外 1.1m（岛屿对中心星形）
    const ang = Math.atan2(nz, nx), r = Math.hypot(nx, nz);
    const minR = this.map.islandRadius ? this.map.islandRadius(ang) + 1.1 : 0;
    if (r < minR) { nx = Math.cos(ang) * minR; nz = Math.sin(ang) * minR; nF *= 0.35; }
    // 航行边界：以岛心为圆心 1080m 的航行圈（外海 3400m 见方，足够绕岛一圈 + 去远海）
    const rr = Math.hypot(nx, nz);
    if (rr > 1080) { nx *= 1080 / rr; nz *= 1080 / rr; nF *= 0.5; }
    const fy = this._boatFloatY(v);
    const bobY = fy + Math.sin(performance.now() / 1000 * 1.5 + v.bob) * 0.035 + Math.min(0.08, Math.abs(nF) * 0.004);
    const roll = clamp(-v.steer * sp01 * 0.16, -0.16, 0.16) + Math.sin(performance.now() / 1000 * 0.9 + v.bob) * 0.018;
    const pitch = Math.sin(performance.now() / 1000 * 1.3 + v.bob * 2) * 0.02 + clamp(-nF * 0.003, -0.05, 0.05);
    const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, nYaw, roll));
    v.rb.setTranslation({ x: nx, y: bobY, z: nz }, true);
    v.rb.setRotation({ x: qq.x, y: qq.y, z: qq.z, w: qq.w }, true);
    v.rb.setLinvel({ x: nfx * nF, y: 0, z: nfz * nF }, true);
    v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.speed = nF;
  }

  // v2.2：直升机（无轮、重力 0、速度控制；联机复用同一套 veh claim / pose / release）
  _spawnHeli(v) {
    const R = this.physics.R, world = this.physics.world;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.yaw || 0, 0));
    const restY = this._restY(v);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(v.x, restY, v.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(1.2).setAngularDamping(2.6).setGravityScale(0).setCcdEnabled(true).setCanSleep(false));
    const col = world.createCollider(R.ColliderDesc.cuboid(v.hx, v.hy, v.hz).setMass(v.mass).setFriction(0.4).setRestitution(0.04), body);
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: null });
    const model = buildModel(v, 'heli');
    model.group.position.set(v.x, restY, v.z); model.group.quaternion.copy(q);
    this.scene.add(model.group);
    const veh = {
      ...v, spec: v, rb: body, col, ctrl: null, group: model.group, wheels: [], defs: [], rotor: model.rotor, tailRotor: model.tailRotor,
      steer: 0, speed: 0, restY, occupied: false,
      net: { owner: '', ownerName: '', mode: '', cur: null, tgt: null, spd: 0, vx: 0, vz: 0 },
      passengers: [], glass: model.glass || null, glassBase: model.glass ? model.glass.opacity : 0.78,   // v4.13：NPC 乘员
      lights: model.lights || null, _pSpd: 0, _jolt: 0,   // v4.62：车灯材质 / 碰撞冲击
    };
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: veh });
    this.physics.vehicles.push({ rb: body, mass: v.mass, ref: veh });
    this.vehicles.push(veh);
    return veh;
  }

  _spawnVehicle(v) {
    if (v.heli) return this._spawnHeli(v);
    const R = this.physics.R, world = this.physics.world;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.yaw || 0, 0));
    const yOff = v.baseY || 0;   // v2.8：桥面 / 平台停放（0 = 地面）
    const restY = this._restY(v) + yOff;
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(v.x, restY + 0.12, v.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.04).setAngularDamping(0.6)
      .setCcdEnabled(true).setCanSleep(false));
    const col = world.createCollider(R.ColliderDesc.cuboid(v.hx, v.hy, v.hz).setMass(v.mass).setFriction(0.55).setRestitution(0.05), body);
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: null });
    const ctrl = world.createVehicleController(body);
    const r = v.wheelR, suspRest = 0.30;
    // 轮子：0/1 前轮（+Z）、2/3 后轮
    const defs = [[-v.track, v.connY, v.wbF], [v.track, v.connY, v.wbF], [-v.track, v.connY, -v.wbR], [v.track, v.connY, -v.wbR]];
    for (const [x, y, z] of defs) {
      ctrl.addWheel({ x, y, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, suspRest, r);
      const i = ctrl.numWheels() - 1;
      ctrl.setWheelSuspensionStiffness(i, 46);
      ctrl.setWheelSuspensionCompression(i, 0.42);
      ctrl.setWheelSuspensionRelaxation(i, 0.62);
      ctrl.setWheelMaxSuspensionForce(i, 120000);
      ctrl.setWheelFrictionSlip(i, 2.5);
      ctrl.setWheelSuspensionRestLength(i, suspRest);
      ctrl.setWheelMaxSuspensionTravel(i, 0.26);
      ctrl.setWheelEngineForce(i, 0);
      ctrl.setWheelBrake(i, 0);
      ctrl.setWheelSteering(i, 0);
    }
    const model = buildModel(v, v.kind);
    model.group.position.set(v.x, restY + 0.12, v.z); model.group.quaternion.copy(q);
    this.scene.add(model.group);
    const veh = {
      ...v, spec: v, rb: body, col, ctrl, group: model.group, wheels: model.wheels, defs,
      steer: 0, speed: 0, restY, suspRest, occupied: false, parked: !!v.parked, _slp: false,
      net: { owner: '', ownerName: '', mode: '', cur: null, tgt: null, spd: 0, vx: 0, vz: 0 },
      passengers: [], glass: model.glass || null, glassBase: model.glass ? model.glass.opacity : 0.78,   // v4.13：NPC 乘员
      lights: model.lights || null, _pSpd: 0, _jolt: 0,   // v4.62：车灯材质（头/尾/琥珀）/ 碰撞冲击
    };
    this.physics.bodyOwner.set(col.handle, { kind: 'vehicle', ref: veh });
    this.physics.vehicles.push({ rb: body, mass: v.mass, ref: veh });
    this.vehicles.push(veh);
    this._awake.add(veh);
    return veh;
  }

  // 车辆静止时的底盘中心离地高度（悬挂压缩 ≈ g/(4*k)）
  _restY(v) {
    if (v.heli) { v.connY = 0; return 1.75; }     // 起落橇底 y = restY - 1.75 = 0 → 正好落地
    const comp = 16 / (4 * 46);     // ≈0.087
    v.connY = 0.18 + v.hy - (0.30 - comp) - v.wheelR;   // 使车底离地约 0.18m
    return v.connY + (0.30 - comp) + v.wheelR;
  }

  /* ───────────── 查询 / 上下车 ───────────── */
  findNear(p) {
    if (!p || !p.alive || p.inVehicle) return null;
    let best = null, bd = 8.0 * 8.0;   // v4.16：统一的搜索上限取船的距离 8m（陆车仍按 3.6m 判定）
    for (const v of this.vehicles) {
      if (this._isRemote(v)) continue;                 // v1.8：别人正开着的车不能上
      if (v.dmg && v.dmg.dead) continue;               // v4.16：报废残骸不能再上
      const t = v.rb.translation(); const dx = t.x - p.pos.x, dz = t.z - p.pos.z; const dy = Math.abs(t.y - p.pos.y - 0.8);
      if (dy > 2.6) continue;
      const lim = v.boat ? 8.0 : 3.6;                  // v4.16：船停在岸边浅水，从岸上隔 4~6m 也能招呼上船
      const d2 = dx * dx + dz * dz; if (d2 < lim * lim && d2 < bd) { bd = d2; best = v; }
    }
    return best;
  }

  /* ══════════════ v4.13：NPC 乘员（座位表 / 上下车 / 玻璃） ══════════════ */
  // 座椅表：车身局部坐标（车身中心为原点）。y = 人物 origin（头顶对齐侧窗上沿 → 只露头肩，身体被车门遮挡），side = 下车侧
  seatLayout(v) {
    const hx = v.hx, hz = v.hz, B = -v.hy, k = v.kind, TOP = 1.86, out = [];
    const yWin = (top) => top - TOP;
    if (k === 'heli') return out;                       // 直升机座舱球壳特殊，不载客
    if (k === 'speedboat') {                            // v4.16 快艇：开放式座舱 —— 前双座 + 后排长椅
      const y = B - 0.42;
      out.push({ x: 0.36, y, z: -hz * 0.12, side: 1 }, { x: -0.36, y, z: -hz * 0.12, side: -1 });
      out.push({ x: 0.38, y, z: -hz * 0.62, side: 1 }, { x: -0.38, y, z: -hz * 0.62, side: -1 });
      return out;
    }
    if (k === 'cruiser') {                              // v4.16 游艇：后甲板沙发 + 驾驶舱 + 艏甲板
      const y = B - 0.30;
      out.push({ x: 0.45, y, z: -hz * 0.52, side: 1 }, { x: -0.45, y, z: -hz * 0.52, side: -1 });
      out.push({ x: 0.40, y, z: -hz * 0.10, side: 1 }, { x: -0.40, y, z: -hz * 0.10, side: -1 });
      out.push({ x: 0.34, y: y + 0.14, z: hz * 0.62, side: 1 }, { x: -0.34, y: y + 0.14, z: hz * 0.62, side: -1 });
      return out;
    }
    if (k === 'bus') {
      const y = yWin(B + 1.50);
      for (const z of [3.4, 2.2, 1.0, -0.2, -1.4, -2.6]) for (const s of [-1, 1]) out.push({ x: s * 0.72, y, z, side: s });
      return out;
    }
    if (k === 'van') {
      const y = yWin(B + 1.02);
      out.push({ x: hx - 0.46, y, z: 1.30, side: 1 }, { x: -(hx - 0.46), y, z: 1.30, side: -1 });
      out.push({ x: hx - 0.58, y, z: -0.95, side: 1 }, { x: -(hx - 0.58), y, z: -0.95, side: -1 });
      return out;
    }
    if (k === 'suv') {
      const y = yWin(B + 1.15);
      for (const z of [0.22, -0.82]) for (const s of [-1, 1]) out.push({ x: s * (hx - 0.48), y, z, side: s });
      return out;
    }
    if (k === 'pickup') {
      const y = yWin(B + 1.17);
      for (const z of [0.45, -0.12]) for (const s of [-1, 1]) out.push({ x: s * (hx - 0.50), y, z, side: s });
      return out;
    }
    if (k === 'truck') {
      const y = yWin(B + 1.25);
      out.push({ x: hx - 0.46, y, z: 2.2, side: 1 }, { x: -(hx - 0.46), y, z: 2.2, side: -1 });
      return out;
    }
    if (k === 'sports') { out.push({ x: 0.34, y: yWin(B + 0.73), z: -0.05, side: 1 }); return out; }
    if (k === 'muscle') { out.push({ x: 0.36, y: yWin(B + 0.80), z: -0.06, side: 1 }); out.push({ x: -0.36, y: yWin(B + 0.80), z: -1.05, side: -1 }); return out; }
    // 出租车 / 警车 / 轿车：副驾 + 后排两座
    const y = yWin(B + 0.94);
    out.push({ x: hx - 0.44, y, z: 0.20, side: 1 }, { x: hx - 0.44, y, z: -0.72, side: 1 }, { x: -(hx - 0.44), y, z: -0.72, side: -1 });
    return out;
  }
  _seats(v) { return v._seats || (v._seats = this.seatLayout(v)); }
  seatCount(v) { return this._seats(v).length; }
  freeSeats(v) { const ps = (v && v.passengers) || []; const out = []; const L = this._seats(v); for (let i = 0; i < L.length; i++) if (!ps.some((p) => p.seat === i)) out.push(i); return out; }
  freeSeat(v) { const f = this.freeSeats(v); return f.length ? f[0] : -1; }
  // 世界坐标：把车体局部点转到世界
  localToWorld(v, lx, ly, lz, out) {
    const t = v.rb.translation(), q = v.rb.rotation();
    const p = (out || new THREE.Vector3()).set(lx, ly, lz).applyQuaternion(q);
    p.x += t.x; p.y += t.y; p.z += t.z;
    return p;
  }
  addPassenger(v, n, idx) {
    if (!v || !v.passengers) return -1;
    const L = this._seats(v); if (!L.length) return -1;
    if (idx === undefined || idx < 0) idx = this.freeSeat(v);
    if (idx < 0 || idx >= L.length || v.passengers.some((p) => p.seat === idx)) return -1;
    v.passengers.push({ n, seat: idx });
    if (v.glass) v.glass.opacity = Math.min(v.glassBase || 0.78, 0.26);   // 载客 → 车窗更透，能看清窗内乘客
    return idx;
  }
  removePassenger(v, n) {
    if (!v || !v.passengers) return;
    const i = v.passengers.findIndex((p) => p.n === n); if (i >= 0) v.passengers.splice(i, 1);
    if (v.glass && !v.passengers.length) v.glass.opacity = v.glassBase || 0.78;
  }
  passengerCount(v) { return (v && v.passengers) ? v.passengers.length : 0; }
  // 车门落点（车外地面点 x/z）
  doorPoint(v, seatIdx) {
    const L = this._seats(v); const s = L[seatIdx] || L[0]; if (!s) return null;
    const side = s.side || (s.x >= 0 ? 1 : -1);
    const lx = side * (v.hx + 0.95);
    const w = this.localToWorld(v, lx, 0, s.z);
    return { x: w.x, z: w.z };
  }

  enter(v) {
    const p = this.player; if (!v || this.active || !p.alive) return false;
    if (v.dmg && v.dmg.dead) { this.hud.notify(`「${v.name}」已经报废了，开不动`, 'warn'); this.sfx.play('deny', { vol: 0.5 }); return false; }   // v4.16：残骸不可驾驶
    this.active = v; v.occupied = true; this._wake(v); v.rb.wakeUp();   // v4.59/4.62：休眠中的停放车 → 唤醒接管
    if (this.phys) this.phys.onEnter(v);            // v4.41：载具物理 2.0 状态复位
    p.inVehicle = v;
    p.vel.set(0, 0, 0);
    if (p.vm) p.vm.visible = false;
    if (p.hud && p.hud.setScope) p.hud.setScope(0, null);
    if (p.hud && p.hud.el && p.hud.el.crosshair) p.hud.el.crosshair.classList.add('off');
    p.scopeLevel = 0; p.scopeZoom = 1;
    // 把角色胶囊临时挪到高空，避免挡住/干扰车身物理
    if (p.char) this.physics.teleportCharacter(p.char, p.pos.x, 120, p.pos.z);
    const fwd = this._fwd(v);
    this.camYaw = Math.atan2(-fwd.x, -fwd.z);
    const t = v.rb.translation();
    this.camPos.set(t.x + fwd.x * 7, t.y + 3, t.z + fwd.z * 7);
    this._setLights(v, 2.8, 1.0, 1.0);   // v4.62：上车即开近光灯
    this.sfx.play('pickup', { vol: 0.6 });
    this.hud.notify(v.heli ? '驾驶 直升机「海鹰」 · W/S 前进后退 · A/D 转向 · 空格 上升 · C 下降 · Shift 涡增加力 · 降落后 F 下机'
      : v.boat ? `驾驶 ${v.name} · W/S 油门倒车 · A/D 转向 · 空格 刹停 · 靠岸后 F 下船`
      : `驾驶 ${v.name} · W 电子油门（渐进全油门）· S 刹车/倒车 · 空格 手刹 · 按住 Shift 氮气加速 · F 下车`, '');
    // v1.8：联机 → 向服务器申请占用这辆车（被占用会收到 vehDeny 并自动下车）
    if (this.netSend) {
      const ps = this._pose(v);
      this.netSend({ t: 'veh', act: 'claim', id: v.id, ...ps });
      if (v.net.mode !== 'remote') { v.net.owner = this.myId; v.net.ownerName = ''; v.net.mode = 'mine'; }
      this._netAcc = 0;
    }
    return true;
  }

  exit(force = false, silent = false) {
    const v = this.active, p = this.player; if (!v) return;
    if (v.heli && !force) {            // v2.2：直升机必须降落后才能下机
      const t0 = v.rb.translation();
      if (t0.y - v.restY > 2.0) { this.hud.notify('直升机还在空中 —— 先按 C 降落后再下机', 'warn'); this.sfx.play('deny', { vol: 0.5 }); return; }
    }
    if (v.boat && !force) {            // v4.16：船必须靠岸（离岸 ≤14m）才能下船 → 直接上岸
      const t0 = v.rb.translation(); const ang = Math.atan2(t0.z, t0.x);
      const R = this.map.islandRadius ? this.map.islandRadius(ang) : 100;
      if (Math.hypot(t0.x, t0.z) - R > 14) { this.hud.notify('离岸太远 —— 先把船开回岸边再按 F 下船', 'warn'); this.sfx.play('deny', { vol: 0.5 }); return; }
    }
    if (this.phys) this.phys.onExit(v);           // v4.41：清油门/氮气/姿态
    if (this.fx && this.fx._flames) { const fl = this.fx._flames.get(v); if (fl) fl.grp.visible = false; }
    this.active = null; v.occupied = false; p.inVehicle = null;
    this._setLights(v, 1.5, 1.15, 0.9);   // v4.62：熄火 → 恢复待机灯色
    if (this._spots) for (const sp of this._spots) sp.visible = false; this._spotOn = false;
    if (this.onPlayerExit) this.onPlayerExit(v, force);   // v4.13：玩家下车 → 乘客跟着下车
    // v1.8：联机 → 上报最终位姿 + 速度（别人那边恢复动态物理，车按惯性滑行后驻停）
    if (this.netSend && v.net.mode === 'mine') {
      const ps = this._pose(v);
      const lv = v.rb.linvel(), av = v.rb.angvel();
      this.netSend({ t: 'veh', act: 'release', id: v.id, ...ps, vx: +lv.x.toFixed(2), vy: +lv.y.toFixed(2), vz: +lv.z.toFixed(2) });
      v.net.owner = ''; v.net.ownerName = ''; v.net.mode = '';
      void av;
    }
    if (v.ctrl) { v.ctrl.setWheelEngineForce(0, 0); v.ctrl.setWheelEngineForce(1, 0); v.ctrl.setWheelEngineForce(2, 0); v.ctrl.setWheelEngineForce(3, 0); }
    if (v.heli) { const t0 = v.rb.translation(); v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); v.rb.setTranslation({ x: t0.x, y: v.restY, z: t0.z }, true); }
    if (v.boat) {                      // v4.16：下船 → 直接上岸（放到最近的海岸线内侧）
      const t0 = v.rb.translation(); v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      if (!force && p.alive) {
        const ang = Math.atan2(t0.z, t0.x);
        const R = (this.map.islandRadius ? this.map.islandRadius(ang) : 100) - 2.4;
        const ok = { x: Math.cos(ang) * R, z: Math.sin(ang) * R, y: 0 };
        if (this.map.collideXZ) this.map.collideXZ(ok, 0.4, 1.7, 0.35);
        if (this.map.constrainIsland) this.map.constrainIsland(ok, 1.2);
        let gy = 0; if (this.map.floorHeight) { const f = this.map.floorHeight(ok.x, ok.z, 0.35, 4.0); if (f > -900) gy = f; }
        p.pos.set(ok.x, gy + 0.06, ok.z); p.vel.set(0, 0, 0); p.onGround = true;
        if (p.char) this.physics.teleportCharacter(p.char, p.pos.x, p.pos.y, p.pos.z);
        p._px = p.pos.x; p._pz = p.pos.z;
        p.yaw = Math.atan2(-(t0.x - ok.x), -(t0.z - ok.z)); p.pitch = -0.05;
        if (p.vm) p.vm.visible = true;
        if (p.hud && p.hud.el && p.hud.el.crosshair) p.hud.el.crosshair.classList.remove('off');
        p.fov = 75; p.camera.fov = 75; p.camera.updateProjectionMatrix();
      }
      if (!silent) { this.sfx.play('click', { vol: 0.5 }); this.hud.notify('已靠岸下船', ''); }
      return;
    }
    if (!force && p.alive) {
      const t = v.rb.translation();
      const fwd = this._fwd(v);
      const left = new THREE.Vector3(fwd.z, 0, -fwd.x);   // 面向 +Z 时的左手方向
      let ok = null;
      for (const side of [2.25, -2.25]) {
        const pos = new THREE.Vector3(t.x + left.x * side, 0, t.z + left.z * side);
        const before = pos.clone();
        if (this.map.collideXZ) this.map.collideXZ(pos, 0.38, 1.7, 0.3);
        // 被墙挡住（位置被推回车体附近）就试另一侧
        const moved = Math.hypot(pos.x - before.x, pos.z - before.z);
        if (moved < 0.8) { ok = pos; break; }
      }
      if (!ok) ok = new THREE.Vector3(t.x + left.x * 2.3, 0, t.z + left.z * 2.3);
      const gy = this.map.floorHeight ? this.map.floorHeight(ok.x, ok.z, 0.35, t.y + 1.2) : 0;
      ok.y = Math.max(0, gy || 0);
      p.pos.set(ok.x, ok.y + 0.05, ok.z);
      p.vel.set(0, 0, 0);
      p.onGround = true;
      if (p.char) this.physics.teleportCharacter(p.char, p.pos.x, p.pos.y, p.pos.z);
      p._px = p.pos.x; p._pz = p.pos.z;
      p.yaw = Math.atan2(-fwd.x, -fwd.z); p.pitch = -0.05;   // 面向车头方向
      if (p.vm) p.vm.visible = true;
      if (p.hud && p.hud.el && p.hud.el.crosshair) p.hud.el.crosshair.classList.remove('off');
      p.fov = 75; p.camera.fov = 75; p.camera.updateProjectionMatrix();
    }
    if (!silent) { this.sfx.play('click', { vol: 0.5 }); this.hud.notify('已下车', ''); }
  }

  _fwd(v) {
    const q = v.rb.rotation();
    const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const l = Math.hypot(fx, fz) || 1;
    return { x: fx / l, z: fz / l };
  }

  /* ───────────── 物理子步（驱动） ───────────── */
  preStep(h) {
    const t0 = performance.now();
    // v4.62：只在活跃集合上跑车辆控制器（休眠车不进循环）；每 0.25s 刷新一次休眠/唤醒判定
    this._wakeT -= h;
    if (this._wakeT <= 0) { this._wakeT = 0.25; this._refreshAwake(); }
    let n = 0;
    for (const v of this._awake) {
      if (v._slp) continue;
      n++;
      if (this._isRemote(v)) { this._remoteStep(v, h); continue; }     // v1.8：别人开的车走运动学回放，不跑车辆控制
      if (v.boat) {                                                    // v4.16：水上载具（快艇 / 游艇）
        if (v === this.active && this.player.enabled && this.player.alive) this._driveBoat(v, h); else this._idleBoat(v, h);
        continue;
      }
      if (v.heli) {                                                    // v2.2：直升机
        if (v.dmg && v.dmg.dead) { this._wreckFall(v, h); continue; }  // v4.16：被击毁 → 失控坠落
        if (v === this.active && this.player.enabled && this.player.alive) this._fly(v, h); else this._idleHeli(v, h);
        continue;
      }
      if (v.dmg && v.dmg.dead) { this._wreckCycle(v, h); continue; }   // v4.16：报废残骸 —— 抱死手刹驻停
      if (v === this.active && this.player.enabled && this.player.alive) { v._slp = false; this._drive(v, h); v.ctrl.updateVehicle(h); continue; }
      this._idle(v, h);
      v.ctrl.updateVehicle(h);
    }
    this._preAwakeLast = n;
    const ms = performance.now() - t0;
    this.preMs = this._preCalls < 8 ? ((this.preMs || 0) * this._preCalls + ms) / (this._preCalls + 1) : this.preMs * 0.97 + ms * 0.03;
    this._preCalls++;
  }
  // v4.59：当前休眠（远距暂停控制器）的载具数，供 F10 / 无头测试读取
  sleepCount() { let n = 0; for (const v of this.vehicles) if (v._slp) n++; return n; }
  // v4.16：残骸驻停（抱死四轮 + 强阻尼，不再响应油门）
  _wreckCycle(v, h) {
    for (let i = 0; i < 4; i++) { v.ctrl.setWheelEngineForce(i, 0); v.ctrl.setWheelSteering(i, 0); v.ctrl.setWheelBrake(i, 3); }
    const lv = v.rb.linvel(), k = Math.min(1, h * 2.6) * v.mass * 0.4;
    v.rb.applyImpulse({ x: -lv.x * k, y: 0, z: -lv.z * k }, true);
    v.ctrl.updateVehicle(h);
    v.speed = 0;
  }
  // v4.16：直升机被击毁 → 螺旋桨停转、失控旋转坠落
  _wreckFall(v, h) {
    const lv = v.rb.linvel();
    v.rb.setLinvel({ x: lv.x * 0.97, y: Math.max(-16, lv.y - 15 * h), z: lv.z * 0.97 }, true);
    v.rb.setAngvel({ x: 0.35, y: 0, z: 0.55 }, true);
    v.speed = 0;
  }

  /* ══════════ v2.2：直升机飞行 / 悬停 ══════════ */
  _idleHeli(v, h) {
    const t = v.rb.translation();
    if (t.y > v.restY + 0.08) {
      const lv = v.rb.linvel();
      v.rb.setLinvel({ x: lv.x * 0.9, y: Math.max(-9, lv.y - 16 * h), z: lv.z * 0.9 }, true);
      v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      v.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); v.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      if (Math.abs(t.y - v.restY) > 0.01) v.rb.setTranslation({ x: t.x, y: v.restY, z: t.z }, true);
    }
    v.speed = 0;
  }

  _fly(v, h) {
    const p = this.player, K = p.keys;
    const W = K.has('KeyW') || K.has('ArrowUp'), S = K.has('KeyS') || K.has('ArrowDown');
    const A = K.has('KeyA') || K.has('ArrowLeft'), D = K.has('KeyD') || K.has('ArrowRight');
    const UP = K.has('Space'), DN = K.has('KeyC');                     // v4.41：下降只保留 C（Shift 让给涡增加力）
    const NOS = K.has('ShiftLeft') || K.has('ShiftRight');
    const q = v.rb.rotation();
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const t = v.rb.translation(), lv = v.rb.linvel();
    const airborne = t.y > v.restY + 0.25;
    // 水平：W 前进 v.maxSpeed m/s（原厂 24m/s），S 后退 0.54×，松手惯性滑行 —— v4.40：接入载具速率倍率（maxSpeed 由 SpeedoSystem 统一缩放）
    const fIn = (W ? 1 : 0) - (S ? 1 : 0);
    const turbo = this.phys ? this.phys.heliNos(v, h, NOS && fIn > 0) : null;   // v4.41：Shift 涡增加力（同一氮气瓶）
    const hMax = (v.maxSpeed || 24) * (turbo ? turbo.mul : 1);
    const tgtF = fIn > 0 ? hMax : fIn < 0 ? -hMax * 0.54 : 0;
    const fwdSp = lv.x * fx + lv.z * fz;
    const latX = lv.x - fx * fwdSp, latZ = lv.z - fz * fwdSp;
    const nF = fwdSp + (tgtF - fwdSp) * Math.min(1, h * (fIn ? 1.1 : 1.8));
    const kLat = Math.max(0, 1 - h * 3.4);
    // 垂直：空格上升 / Shift·C 下降（地面时不能往下钻）
    let vy = 0;
    if (UP) vy = 9.5; else if (DN) vy = airborne ? -9.0 : 0; else vy = airborne ? -0.8 : 0;
    if (!airborne && vy <= 0) vy = 0;
    v.rb.setLinvel({ x: fx * nF + latX * kLat, y: vy, z: fz * nF + latZ * kLat }, true);
    v.rb.setAngvel({ x: 0, y: ((A ? 1 : 0) - (D ? 1 : 0)) * 1.3, z: 0 }, true);
    // 限高 120m；撞楼 / 出岛 → collideXZ 推回（只拦比机身矮的碰撞体之上的）
    let nx = t.x, nz = t.z, ny = Math.max(v.restY, Math.min(120, t.y + vy * h));
    const pos = { x: nx, y: ny - 1.0, z: nz };
    if (this.map.collideXZ) this.map.collideXZ(pos, 2.5, 2.0, 0.35);
    const hitWall = Math.hypot(pos.x - nx, pos.z - nz) > 0.02;
    nx = pos.x; nz = pos.z;
    if (hitWall) { v.rb.setLinvel({ x: fx * nF * 0.1 + latX * kLat * 0.1, y: vy, z: fz * nF * 0.1 + latZ * kLat * 0.1 }, true); }
    v.rb.setTranslation({ x: nx, y: ny, z: nz }, true);
    v.speed = Math.abs(nF);
  }

  _idle(v, h) {
    // v4.59：低速 / 静止时四轮轻刹驻车（防止全城停放车在坡上溜车），行驶中保持自由滑行
    const lv = v.rb.linvel(); const sp = Math.hypot(lv.x, lv.z);
    const hold = sp < 0.8 ? 2.5 : 0;
    for (let i = 0; i < 4; i++) { v.ctrl.setWheelEngineForce(i, 0); v.ctrl.setWheelSteering(i, 0); v.ctrl.setWheelBrake(i, hold); }
    if (sp > 0.05 && sp < 14) {
      const k = Math.min(1, h * 3.0);
      v.rb.applyImpulse({ x: -lv.x * v.mass * k * 0.5, y: 0, z: -lv.z * v.mass * k * 0.5 }, true);
    }
  }

  _drive(v, h) {
    const p = this.player, K = p.keys;
    const W = K.has('KeyW') || K.has('ArrowUp'), S = K.has('KeyS') || K.has('ArrowDown');
    const A = K.has('KeyA') || K.has('ArrowLeft'), D = K.has('KeyD') || K.has('ArrowRight');
    const HB = K.has('Space');
    const NOS = K.has('ShiftLeft') || K.has('ShiftRight');           // v4.41：氮气加速（按住）
    const f = this._fwd(v);
    const lv = v.rb.linvel();
    const speed = lv.x * f.x + lv.z * f.z;             // 沿车头方向速度（+ 前进）
    const kmh = Math.abs(speed) * 3.6;
    const vTop = Math.max(6, v.maxSpeed || 20);
    const maxSteer = v.maxSteer * (1 - 0.55 * Math.min(1, Math.abs(speed) / vTop));
    const target = (A ? 1 : 0) - (D ? 1 : 0);
    v.steer += ((target * maxSteer) - v.steer) * Math.min(1, h * 7);

    let eng = 0, decel = 0;
    if (this.phys) {
      // v4.41 载具物理 2.0：功率受限 × 自动变速箱 × 扭矩曲线 × 牵引极限 + 风阻 v² + 电子油门 + 氮气
      const r = this.phys.drive(v, h, { W, S, HB, NOS, speed });
      eng = r.force; decel = r.brakeDecel;
      const Fd = r.dragK * speed * Math.abs(speed);                 // 空气阻力 ∝ v²（由 P / vmax³ 反推）
      if (Math.abs(Fd) > 0.01) v.rb.applyImpulse({ x: -f.x * Fd * h, y: 0, z: -f.z * Fd * h }, true);
      if (r.coast > 0 && Math.abs(speed) > 0.25) {                  // 滑行阻力（滚阻 + 发动机制动）
        const dv = Math.min(Math.abs(speed), r.coast * h) * -Math.sign(speed);
        v.rb.applyImpulse({ x: f.x * dv * v.mass, y: 0, z: f.z * dv * v.mass }, true);
      }
    } else {
      // 回退：旧版线性引擎力
      if (W && speed < vTop) eng = v.engine * Math.max(0.12, 1 - Math.max(0, speed) / vTop);
      if (S) { if (speed > 1.2) decel = 16; else if (speed > -v.topSpeedRev) eng = -v.engine * 0.62; }
      if (HB) decel = 22; else if (!W && !S) decel = 1.6;
    }
    for (let i = 0; i < 4; i++) {
      v.ctrl.setWheelSteering(i, i < 2 ? v.steer : 0);
      v.ctrl.setWheelEngineForce(i, eng * 0.25);
      v.ctrl.setWheelBrake(i, 0);
    }
    // 刹车 / 手刹：用冲量按质量减速，稳定可控
    if (decel > 0) {
      const dv = Math.min(Math.abs(speed), decel * h) * -Math.sign(speed);
      v.rb.applyImpulse({ x: f.x * dv * v.mass, y: 0, z: f.z * dv * v.mass }, true);
      // 手刹时车尾更容易甩出（减小横向抓地）
      if (HB) { const lx = lv.x - f.x * speed, lz = lv.z - f.z * speed; v.rb.applyImpulse({ x: -lx * v.mass * 0.06, y: 0, z: -lz * v.mass * 0.06 }, true); }
    }
    // 高速下压力：防止高速发飘 / 翻滚
    if (kmh > 30 && v.ctrl.wheelIsInContact(0)) {
      const down = Math.min(1.0, kmh / 120) * v.mass * 3.0 * h;
      v.rb.applyImpulse({ x: 0, y: -down, z: 0 }, true);
    }
    v.speed = speed;
  }

  /* ───────────── 物理步进后：同步视觉 + 撞人 ───────────── */
  postStep(dt) {
    const p = this.player;
    const ppos = p && p.pos, vis2 = 210 * 210;   // v4.59：133 辆载具按 210m 距离裁掉不可见车模
    for (const v of this.vehicles) {
      const t = v.rb.translation(), q = v.rb.rotation();
      v.group.position.set(t.x, t.y, t.z); v.group.quaternion.set(q.x, q.y, q.z, q.w);
      const remote = this._isRemote(v);
      if (ppos) {
        const vx = t.x - ppos.x, vz = t.z - ppos.z;
        v.group.visible = (v === this.active) || (vx * vx + vz * vz) < vis2;
      }
      if (v._slp && !remote) {                        // v4.62：休眠车被撞 / 被爆炸推动 → 当帧唤醒
        const lv1 = v.rb.linvel();
        if (Math.hypot(lv1.x, lv1.z) > 0.25) this._wake(v);
      }
      if (v.heli) {                                   // v2.2：旋翼转动（有人开飞快转，停着慢转）
        const sp = v === this.active ? 34 : 2.4;
        if (v.rotor) v.rotor.rotation.y += dt * sp;
        if (v.tailRotor) v.tailRotor.rotation.x += dt * sp * 1.3;
      }
      // v2.2：岛边界 —— 车 / 直升机不许开出海岸线（远端载具由对方约束）
      if (!remote && !v.boat && this.map.island && !this.map.inIsland(t.x, t.z, 1.2)) {   // v4.16：水上载具不受岛内约束
        const p2 = { x: t.x, y: t.y, z: t.z }; this.map.constrainIsland(p2, 1.6);
        v.rb.setTranslation({ x: p2.x, y: t.y, z: p2.z }, true);
        const lv0 = v.rb.linvel(); v.rb.setLinvel({ x: lv0.x * 0.15, y: lv0.y, z: lv0.z * 0.15 }, true);
        v.group.position.set(p2.x, t.y, p2.z);
      }
      for (let i = 0; i < v.wheels.length; i++) {
        const w = v.wheels[i];
        if (remote) {                                   // v1.8：远端载具车轮按速度自转
          w.pivot.position.set(w.wx, v.connY - (v.suspRest - 0.085), w.wz);
          w.pivot.rotation.y = 0;
          w.spin.rotation.x += (v.net.spd || 0) * dt / v.wheelR;
          continue;
        }
        let sl = v.ctrl.wheelSuspensionLength(i); if (sl === undefined || sl === null) sl = v.suspRest - 0.085;
        const st = v.ctrl.wheelSteering(i) || 0;
        w.pivot.position.set(w.wx, v.connY - sl, w.wz);
        w.pivot.rotation.y = i < 2 ? st : 0;
        const rot = v.ctrl.wheelRotation(i) || 0;
        w.spin.rotation.x = rot;
      }
    }
    const av = this.active;
    if (av) { const lv = av.rb.linvel(); this.speed = Math.hypot(lv.x, lv.z); } else this.speed = 0;
    // v4.62：车灯 2.0 —— 驾驶中近光常亮 + 刹车/手刹高亮尾灯 + 玩家车 2 盏聚光前照灯；碰撞骤减速 → 车身冲击量
    if (av && av.lights) {
      const K = this.player && this.player.keys;
      const braking = !!(K && (K.has('KeyS') || K.has('Space')));
      this._setLights(av, 2.8, braking ? 4.2 : 1.0, 1.0);
      this._updateSpots(av);
      const sp2 = this.speed; const d = (av._pSpd || sp2) - sp2;
      if (d > 2.2) av._jolt = Math.min(2.8, (av._jolt || 0) + d * 0.38);
      av._pSpd = sp2;
    } else if (this._spotOn) { for (const sp of this._spots) sp.visible = false; this._spotOn = false; }
    // v1.8：本机驾驶中 → 15Hz 上报载具位姿（服务器转发给同房间其他人）
    if (this.netSend && av) {
      this._netAcc += dt;
      if (this._netAcc >= 0.062) {
        this._netAcc = 0;
        const lv2 = av.rb.linvel();
        const ps = this._pose(av);
        this.netSend({ t: 'veh', act: 'pose', id: av.id, ...ps, spd: +Math.hypot(lv2.x, lv2.z).toFixed(1) });
      }
    }

    // 撞人：非乘员玩家贴近车身且车速 > 3 m/s → 击退（单人模式附带伤害）
    if (p && p.alive && !p.inVehicle) {
      const now = performance.now();
      for (const v of this.vehicles) {
        const lv = this._lv(v); const sp = Math.hypot(lv.x, lv.z);   // v1.8：远端载具用回放速度判定
        if (sp < 3.2) continue;
        const t = v.rb.translation();
        const dx = p.pos.x - t.x, dz = p.pos.z - t.z;
        if (dx * dx + dz * dz > (v.hz + 1.0) * (v.hz + 1.0)) continue;
        if (Math.abs(p.pos.y + 0.9 - t.y) > v.hy + 1.2) continue;
        // 车体局部坐标判断
        const q = v.rb.rotation();
        const inv = new THREE.Quaternion(q.x, q.y, q.z, q.w).invert();
        const local = new THREE.Vector3(dx, 0, dz).applyQuaternion(inv);
        if (Math.abs(local.x) > v.hx + 0.55 || Math.abs(local.z) > v.hz + 0.55) continue;
        if (now - (this._hitCool.get(v.id) || 0) < 900) continue;
        this._hitCool.set(v.id, now);
        const dir = Math.hypot(dx, dz) || 1;
        p.vel.set((dx / dir) * (sp * 0.5 + 3.5) + lv.x * 0.35, 4.6 + Math.min(3, sp * 0.15), (dz / dir) * (sp * 0.5 + 3.5) + lv.z * 0.35);
        p.onGround = false;
        this.sfx.play('land', { vol: 0.9 });
        p.effects.shake = Math.max(p.effects.shake, 0.45);
        const dmg = Math.min(65, Math.round(sp * 2.2));
        if (p.solo) {
          p.hp = Math.max(0, p.hp - dmg);
          p.hud.setVital(p.hp, p.armor, p.helmet);
          p.hud.hurt(dmg, t.x, t.z, false);
          if (p.hp <= 0) p.die(v.name, '', false);
        }
        this.hud.notify(`被 ${v.name} 撞飞${p.solo ? ` -${dmg} HP` : ''}！`, 'warn');
        if (p.police) p.police.reportCrime('runover', p.pos);   // v1.4：撞人 → 警方通缉（v1.6：联机同样计入）
      }
    }
  }

  /* ───────────── 追尾相机（玩家在车内时由 player.update 调用） ───────────── */
  cameraUpdate(dt) {
    const v = this.active, p = this.player; if (!v) return;
    const t = v.rb.translation();
    if (v.heli) {                       // v2.2：直升机追尾镜头（更远更高，不做墙体推挤）
      const f = this._fwd(v);
      const camYaw = Math.atan2(-f.x, -f.z);
      let d0 = camYaw - this.camYaw;
      while (d0 > Math.PI) d0 -= Math.PI * 2; while (d0 < -Math.PI) d0 += Math.PI * 2;
      this.camYaw += d0 * Math.min(1, dt * 4.2);
      const lx = -Math.sin(this.camYaw), lz = -Math.cos(this.camYaw);
      const desired = new THREE.Vector3(t.x - lx * 12.5, Math.max(2.2, t.y + 4.2), t.z - lz * 12.5);
      this.camPos.lerp(desired, Math.min(1, dt * 5));
      const cam = p.camera;
      cam.position.copy(this.camPos); cam.rotation.set(-0.24, this.camYaw, 0, 'YXZ');
      p.yaw = this.camYaw; p.pitch = -0.24;
      const addH = (this.fx ? this.fx.fovAdd : 0);
      const tf = 80 + addH; if (Math.abs(cam.fov - tf) > 0.05) { cam.fov += (tf - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
      if (this.fx && this.fx.camShake > 0.001) { const sh = this.fx.camShake; cam.position.x += (Math.random() - 0.5) * sh * 0.5; cam.position.y += (Math.random() - 0.5) * sh * 0.4; }
      return;
    }
    const f = this._fwd(v);
    const sp = this.speed;
    const camYaw = Math.atan2(-f.x, -f.z);
    let d = camYaw - this.camYaw;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.camYaw += d * Math.min(1, dt * 5.5);
    const back = 6.2 + Math.min(3.2, sp * 0.16) + (this.fx && this.fx.nos ? 0.9 : 0), height = 2.6 + Math.min(0.8, sp * 0.03);
    const lx = -Math.sin(this.camYaw), lz = -Math.cos(this.camYaw);  // 相机看向的方向
    const desired = new THREE.Vector3(t.x - lx * back, Math.max(1.2, t.y + height), t.z - lz * back);
    // 防止相机钻进墙里：高于地面即可（地图 collideXZ 推一下）
    if (this.map.collideXZ) { const c = desired.clone(); this.map.collideXZ(c, 0.35, 1.0, 0); desired.x = c.x; desired.z = c.z; }
    this.camPos.lerp(desired, Math.min(1, dt * 10));
    const cam = p.camera;
    cam.position.copy(this.camPos);
    cam.rotation.set(-0.15, this.camYaw, 0, 'YXZ');
    p.yaw = this.camYaw; p.pitch = -0.15;
    const fx = this.fx;
    const tf = 76 + Math.min(12, sp * 0.55) + (fx ? fx.fovAdd : 0);
    if (Math.abs(cam.fov - tf) > 0.05) { cam.fov += (tf - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    if (fx && fx.camShake > 0.001) { const sh = fx.camShake; cam.position.x += (Math.random() - 0.5) * sh * 0.32; cam.position.y += (Math.random() - 0.5) * sh * 0.28; }   // v4.41：氮气 / 打滑镜头抖动
  }

  // 提示条文案（车速）
  promptText() {
    if (!this.active) return '';
    const pc = this.active.passengers ? this.active.passengers.length : 0;
    const pax = pc ? ` · 👥 乘客 ×${pc}` : '';
    if (this.active.heli) { const y = this.active.rb.translation().y - this.active.restY; return `${this.active.name}${pax} · 高度 ${Math.max(0, Math.round(y))}m · ${Math.round(Math.abs(this.speed) * 3.6)} km/h = 降落后下机 (F)`; }
    if (this.active.boat) return `${this.active.name}${pax} · ${Math.round(Math.abs(this.speed) * 3.6)} km/h = 靠岸后下船 (F)`;   // v4.16 水上载具
    /* v4.60：驾驶时显示前方最近路口信号灯状态与读秒（🟢 绿灯 / 🟡 黄灯 / 🔴 红灯） */
    let sig = '';
    const tr = this.map && this.map.traffic;
    const SIGS = tr && (tr.SIGS || tr.signals);
    if (tr && tr.signalInfoAt && SIGS && SIGS.length && this.active.rb) {
      try {
        const t0 = performance.now() / 1000, f = this._fwd(this.active), tp = this.active.rb.translation();
        let best = null, bd = 46;
        for (const sg of SIGS) {
          const ex = sg.x - tp.x, ez = sg.z - tp.z, ahead = ex * f.x + ez * f.z;
          if (ahead < 4 || ahead > bd) continue;
          if (Math.abs(ex * f.z - ez * f.x) > 9) continue;     // 不在行驶方向的走廊内
          bd = ahead; best = sg;
        }
        if (best) {
          const info = tr.signalInfoAt(best.x, best.z, t0);
          const axis = Math.abs(f.x) > Math.abs(f.z) ? 'ew' : 'ns';
          if (info) {
            const st = info[axis], rem = Math.max(1, Math.ceil(axis === 'ew' ? info.ewRem : info.nsRem));
            sig = ` · 前方路口 ${st === 'G' ? '🟢' : st === 'Y' ? '🟡' : '🔴'} ${st === 'G' ? '绿灯' : st === 'Y' ? '黄灯' : '红灯'} ${rem}s`;
          }
        }
      } catch (e) { sig = ''; }
    }
    return `${this.active.name}${pax} · ${Math.round(Math.abs(this.speed) * 3.6)} km/h${sig} = 下车 (F)`;
  }
}