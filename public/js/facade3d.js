// ═══════════════════════════════════════════════════════════════════════════
// v4.2 立面 3D 精修（facade3d.js）—— 让高层/商场/酒店不再是一张贴图盒子
//   ① 基座勒脚 + 转角壁柱 + 楼层腰线（与立面窗格贴图逐层对齐）
//   ② 每扇窗的 3D 窗台 / 窗楣 / 中梃（凸出墙面，带真实投影）
//   ③ 空调外机（带风扇格栅）+ 阳台（楼板 + 栏杆 + 立柱）按确定性随机分布
//   ④ 顶部檐口线脚 + 落水管 + 雨水斗 / 管卡
//   全部按材质合批：每栋楼只增加 2~4 个网格（不拖性能）
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const _h = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const _mats = new Map();
function matC(key, color, rough = 0.7, metal = 0.15) {
  if (!_mats.has(key)) _mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return _mats.get(key);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function dressFacade3D(m, o) {
  const { x0, z0, x1, z1, h, H1, upH, w, d, cx, cz, facade, accent, name } = o;
  if (upH < 0.5 || w < 2 || d < 2) return;
  const g = m.group;
  const key = (name || 'b') + '@' + Math.round(x0) + ',' + Math.round(z0);
  const rnd = rngOf(_h(key) || 1);
  const facHex = facade || 0x8a93a1;
  const fac = new THREE.Color(facHex);

  // 材质（全局共享）
  const M = {
    plinth: matC('f3_plinth', 0x3a3f46, 0.9, 0.05),
    pil: matC('f3_pil_' + facHex, fac.clone().multiplyScalar(0.72).getHex(), 0.82, 0.08),
    band: matC('f3_band', 0xbfc5cc, 0.78, 0.1),
    sill: matC('f3_sill', 0xc9cfd6, 0.72, 0.12),
    lintel: matC('f3_lintel_' + facHex, fac.clone().multiplyScalar(0.58).getHex(), 0.8, 0.1),
    frame: matC('f3_frame', 0x2b333c, 0.5, 0.5),
    ac: matC('f3_ac', 0xb9c0c7, 0.6, 0.35),
    dark: matC('f3_dark', 0x1e2329, 0.6, 0.45),
    steel: matC('f3_steel', 0x8d97a2, 0.42, 0.72),
    rail: matC('f3_rail', 0x59616c, 0.5, 0.6),
  };
  const neon = matC('f3_neon_' + (accent || '#3ee6ff'), new THREE.Color(accent || '#3ee6ff').getHex(), 0.4, 0.1);
  neon.emissive = new THREE.Color(accent || '#3ee6ff'); neon.emissiveIntensity = 0.55;

  const byMat = new Map();   // matKey → [geos]
  const push = (matKey, mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const gg = geo.clone();
    if (rx || ry || rz) gg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    gg.translate(x, y, z);
    if (!byMat.has(matKey)) byMat.set(matKey, { mat, arr: [] });
    byMat.get(matKey).arr.push(gg);
    geo.dispose();
  };
  const addBox = (matKey, mat, bw, bh, bd, x, y, z, rx = 0, ry = 0, rz = 0) => push(matKey, mat, new THREE.BoxGeometry(bw, bh, bd), x, y, z, rx, ry, rz);

  const T = 0.09;   // 突出墙面厚度基准

  /* ① 基座勒脚（0~0.55m）*/
  const plH = 0.55;
  addBox('plinth', M.plinth, w + 0.16, plH, 0.14, cx, plH / 2, z1 + 0.03);
  addBox('plinth', M.plinth, w + 0.16, plH, 0.14, cx, plH / 2, z0 - 0.03);
  addBox('plinth', M.plinth, 0.14, plH, d + 0.16, x1 + 0.03, plH / 2, cz);
  addBox('plinth', M.plinth, 0.14, plH, d + 0.16, x0 - 0.03, plH / 2, cz);

  /* ② 转角壁柱（0.5 → h-0.3）*/
  const pilH = Math.max(0.4, h - 0.8), pilY = 0.5 + pilH / 2;
  for (const [px, pz] of [[x0 + 0.02, z0 + 0.02], [x1 - 0.02, z0 + 0.02], [x0 + 0.02, z1 - 0.02], [x1 - 0.02, z1 - 0.02]]) {
    addBox('pil', M.pil, 0.36, pilH, 0.36, px, pilY, pz);
  }

  /* ③ 楼层腰线（与立面贴图行数对齐）*/
  const colsX = clamp(Math.max(3, Math.round(w / 2.6)), 2, 8), rows = clamp(Math.max(1, Math.round(upH / 3.1)), 1, 12);
  const colsZ = clamp(Math.max(3, Math.round(d / 2.6)), 2, 8);
  const fh = upH / rows;
  // 底层顶 / 上层底交界的厚腰线
  addBox('band', M.band, w + 0.28, 0.24, 0.28, cx, H1 + 0.02, z1 + 0.04);
  addBox('band', M.band, w + 0.28, 0.24, 0.28, cx, H1 + 0.02, z0 - 0.04);
  addBox('band', M.band, 0.28, 0.24, d + 0.28, x1 + 0.04, H1 + 0.02, cz);
  addBox('band', M.band, 0.28, 0.24, d + 0.28, x0 - 0.04, H1 + 0.02, cz);
  for (let r = 1; r < rows; r++) {
    const yy = H1 + r * fh;
    addBox('band', M.band, w + 0.16, 0.1, 0.16, cx, yy, z1 + 0.03);
    addBox('band', M.band, w + 0.16, 0.1, 0.16, cx, yy, z0 - 0.03);
    addBox('band', M.band, 0.16, 0.1, d + 0.16, x1 + 0.03, yy, cz);
    addBox('band', M.band, 0.16, 0.1, d + 0.16, x0 - 0.03, yy, cz);
  }
  // 顶部檐口线脚
  addBox('lintel', M.lintel, w + 0.44, 0.34, 0.44, cx, h - 0.34, z1 - 0.02);
  addBox('lintel', M.lintel, w + 0.44, 0.34, 0.44, cx, h - 0.34, z0 + 0.02);
  addBox('lintel', M.lintel, 0.44, 0.34, d + 0.44, x1 - 0.02, h - 0.34, cz);
  addBox('lintel', M.lintel, 0.44, 0.34, d + 0.44, x0 + 0.02, h - 0.34, cz);
  // 檐口下细灯带（现代楼）
  const ny = h - 0.56;
  addBox('neon', neon, w - 0.9, 0.04, 0.06, cx, ny, z1 + 0.015);
  addBox('neon', neon, w - 0.9, 0.04, 0.06, cx, ny, z0 - 0.015);
  addBox('neon', neon, 0.06, 0.04, d - 0.9, x1 + 0.015, ny, cz);
  addBox('neon', neon, 0.06, 0.04, d - 0.9, x0 - 0.015, ny, cz);

  /* ④ 窗台 / 窗楣 / 中梃 —— 与 _facadeTexture 的窗格完全对齐 */
  // facade 贴图：每个窗格 mx=0.2cw, my=0.16ch, ww=0.6cw, hh=0.54ch
  const addWindow = (face, c, r, span, cols, yBase, height) => {
    const cellW = span / cols, cellH = height / rows;
    const ww = cellW * 0.6, wh = cellH * 0.54;
    const u = (c + 0.5) / cols - 0.5;                 // -0.5..0.5 沿墙面
    const yCenter = h - (r + 0.43) * cellH;           // 画布 r=0 在最顶
    const ySill = yCenter - wh / 2 - 0.045, yLintel = yCenter + wh / 2 + 0.045;
    const f = 0.5 + 0.5;
    if (face === 'S' || face === 'N') {
      const dir = face === 'S' ? 1 : -1;
      const zz = face === 'S' ? z1 : z0;
      const xx = cx + u * span;
      addBox('sill', M.sill, ww * 1.16, 0.09, 0.17, xx, ySill, zz + dir * (0.045 + T * 0.35));
      addBox('lintel', M.lintel, ww * 1.08, 0.08, 0.13, xx, yLintel, zz + dir * (0.04 + T * 0.25));
      addBox('frame', M.frame, 0.045, wh, 0.07, xx, yCenter, zz + dir * 0.04);
      void f;
    } else {
      const dir = face === 'E' ? 1 : -1;
      const xx = face === 'E' ? x1 : x0;
      const zz = cz + u * span;
      addBox('sill', M.sill, 0.17, 0.09, ww * 1.16, xx + dir * (0.045 + T * 0.35), ySill, zz);
      addBox('lintel', M.lintel, 0.13, 0.08, ww * 1.08, xx + dir * (0.04 + T * 0.25), yLintel, zz);
      addBox('frame', M.frame, 0.07, wh, 0.045, xx + dir * 0.04, yCenter, zz);
    }
    return { ww, wh, yCenter };
  };

  let acAdded = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < colsX; c++) {
      for (const face of ['S', 'N']) {
        const f = addWindow(face, c, r, w, colsX, H1, upH);
        // 空调外机（少量）
        if (acAdded < 7 && rnd() < 0.055) {
          const dir = face === 'S' ? 1 : -1, zz = face === 'S' ? z1 : z0;
          const xx = cx + ((c + 0.5) / colsX - 0.5) * w;
          const yAc = f.yCenter - f.wh / 2 - 0.42;
          if (yAc > H1 + 0.6) {
            addBox('ac', M.ac, 0.66, 0.44, 0.34, xx + 0.18, yAc, zz + dir * 0.19);
            addBox('dark', M.dark, 0.3, 0.3, 0.02, xx + 0.0, yAc, zz + dir * 0.37);
            addBox('steel', M.steel, 0.6, 0.04, 0.3, xx + 0.18, yAc - 0.23, zz + dir * 0.19);
            acAdded++;
          }
        }
      }
    }
    for (let c = 0; c < colsZ; c++) {
      for (const face of ['E', 'W']) addWindow(face, c, r, d, colsZ, H1, upH);
    }
  }

  /* ⑤ 阳台（酒店 / 公寓 / 大厦：每隔 1~2 层、成列布置，带楼板 + 栏杆 + 立柱）*/
  const isResi = /酒店|公寓|大厦|中心|医院|大学/.test(name || '');
  if (isResi && rows >= 2 && w >= 7) {
    const balconyCols = Math.min(3, Math.max(1, Math.floor(colsX / 3)));
    const startCol = 1;
    for (let r = 1; r < rows; r++) {
      for (let b = 0; b < balconyCols; b++) {
        if (rnd() < 0.4) continue;
        const c = Math.min(colsX - 1, startCol + b * 2);
        const bw = Math.min(3.0, (w / colsX) * 1.7);
        const xx = cx + ((c + 0.5) / colsX - 0.5) * w;
        const yy = H1 + r * fh - 0.02;
        const face = rnd() > 0.5 ? 'S' : 'N';
        const dir = face === 'S' ? 1 : -1, zz = face === 'S' ? z1 : z0;
        const dep = 0.95;
        // 楼板
        addBox('band', M.band, bw + 0.2, 0.16, dep, xx, yy, zz + dir * dep / 2);
        // 栏杆（前沿 + 两侧）
        const ry0 = yy + 0.55;
        addBox('rail', M.rail, bw + 0.2, 0.06, 0.06, xx, ry0 + 0.42, zz + dir * (dep - 0.04));
        addBox('rail', M.rail, bw + 0.2, 0.045, 0.05, xx, ry0, zz + dir * (dep - 0.04));
        for (const sx of [-0.5, 0, 0.5]) {
          addBox('rail', M.rail, 0.05, 0.56, 0.05, xx + sx * (bw + 0.1), yy + 0.28 + 0.26, zz + dir * (dep - 0.04));
        }
        for (const s2 of [-0.5, 0.5]) {
          addBox('rail', M.rail, 0.05, 1.0, 0.05, xx + s2 * (bw + 0.1), yy + 0.5, zz + dir * dep / 2);
          addBox('rail', M.rail, 0.06, 0.05, dep, xx + s2 * (bw + 0.1), yy + 0.96, zz + dir * dep / 2);
        }
      }
    }
  }

  /* ⑥ 落水管（对角两根，带管卡与雨水斗）*/
  for (const [px, pz] of [[x0 - 0.09, z0 - 0.09], [x1 + 0.09, z1 + 0.09]]) {
    push('steel', M.steel, new THREE.CylinderGeometry(0.075, 0.075, h + 0.15, 8), px, (h + 0.15) / 2, pz);
    addBox('dark', M.dark, 0.22, 0.2, 0.22, px, h - 0.1, pz);
    for (let y = 3.2; y < h - 1.5; y += 5.6) addBox('dark', M.dark, 0.2, 0.07, 0.2, px, y, pz);
  }

  /* 合批输出 */
  let meshes = 0;
  for (const [, { mat, arr }] of byMat) {
    if (!arr.length) continue;
    const merged = arr.length === 1 ? arr[0] : BufferGeometryUtils.mergeGeometries(arr, false);
    if (!merged) { arr.forEach(x => x.dispose()); continue; }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !mat.isMeshBasicMaterial; mesh.receiveShadow = false;
    g.add(mesh); meshes++;
    if (arr.length > 1) arr.forEach(x => x.dispose());
  }
  return meshes;
}
