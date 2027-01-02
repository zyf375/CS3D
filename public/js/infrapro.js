// ═══════════════════════════════════════════════════════════════════════════
// CS3D v4.67 · infrapro.js —— 「市政基础设施写实化 1.0」
//   · 星港跨海大桥：实体斜拉索（双索面钢管索 + 桥面索导管 + 塔端锚箱）、混凝土索塔包覆（模板带 / 塔冠 /
//     避雷针 / 检修平台栏杆 / 竖向轮廓灯）、桥面：中央分隔带（混凝土护栏 + 防眩板）、双侧波形梁护栏
//     （立柱 + 双波形梁 + 轮廓标）、伸缩缝、反光道钉、钢箱梁竖向加劲肋 / 桥底纵肋 / 两侧检修走道栏杆、
//     塔基承台 + 防撞护舷、引桥挡土墙 / 引桥墩 / 桥台、入桥与出桥门架式方向标志牌
//   · 滨海高架快速路：桥底 T 梁（分段纵梁）+ 盖梁端头、伸缩缝、排水管（纵向集水管 + 墩柱落水管）、
//     桥头四向出入口方向标志牌、盖梁桥铭牌
//   · 9 座人行天桥：双面桥名铭牌（中/英文，按各桥主色）、桥底限高牌（限高 4.x m，双面）
//   · 6 座地铁 / 地下街入口：屋顶双面灯箱冠（M 标 + 站名）、顶棚检修爬梯
//   · 雾隐岛桥头检查站：大跨钢桁雨棚（下弦桁架 + 照明灯阵）、双侧收费亭、收费岛、栏杆机、
//     车道红/绿灯、减速带、「停车检查」门架
// 静态装饰：全部按材质合批为少量网格（不写碰撞体，不改变既有通行 / 玩法坐标）。
// 由 map.js 在 buildCityscape 之后调用：this.infrapro = buildInfraPro(this)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { BRIDGE } from './bridge.js';
import { SKYBRIDGE_DEFS } from './skybridge.js';
import { UG_KIOSKS } from './underground.js';

export const INFRAPRO_INFO = { name: '市政基础设施写实化', en: 'CIVIL INFRASTRUCTURE REALISM', version: '4.67' };

const UBOX = new THREE.BoxGeometry(1, 1, 1);
const UCYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const USPH = new THREE.SphereGeometry(0.5, 8, 6);
const _Y = new THREE.Vector3(0, 1, 0);

class Batch {
  constructor() { this.b = new Map(); }
  _push(mat, geo, m4) { const g = geo.clone(); g.applyMatrix4(m4); let a = this.b.get(mat); if (!a) { a = []; this.b.set(mat, a); } a.push(g); }
  box(mat, cx, cy, cz, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this._push(mat, UBOX, new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(sx, sy, sz)));
  }
  aabb(mat, x0, x1, y0, y1, z0, z1) { this.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); }
  tube(mat, ax, ay, az, bx, by, bz, r) {
    const A = new THREE.Vector3(ax, ay, az), B = new THREE.Vector3(bx, by, bz), d = B.clone().sub(A), len = d.length();
    if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(_Y, d.multiplyScalar(1 / len));
    const mid = A.clone().add(B).multiplyScalar(0.5);
    this._push(mat, UCYL, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(r * 2, len, r * 2)));
  }
  sphere(mat, cx, cy, cz, r) { this._push(mat, USPH, new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(r * 2, r * 2, r * 2))); }
  flush(group) {
    for (const [mat, geos] of this.b) {
      if (!geos.length) continue;
      const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
      if (geos.length > 1) geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    }
    this.b.clear();
  }
}

function makeMats() {
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.86, metalness: o.m ?? 0.05, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}) });
  const neon = (c, k = 1.0) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  return {
    conc: std(0x9a9ea2, { r: 0.92 }), concD: std(0x6d7278, { r: 0.9 }), concWet: std(0x4f5a66, { r: 0.7, m: 0.08 }),
    steel: std(0xb4bfca, { r: 0.42, m: 0.78 }), steelD: std(0x2d3640, { r: 0.5, m: 0.65 }), cable: std(0xd6dde5, { r: 0.3, m: 0.85 }),
    asphalt: std(0x1c2026, { r: 0.95 }), dark: std(0x15191e, { r: 0.6, m: 0.4 }), orange: std(0xf07a22, { r: 0.6 }),
    yellow: std(0xe8bd32, { r: 0.6 }), stone: std(0x6f7680, { r: 0.92 }), grate: std(0x2a3038, { r: 0.7, m: 0.5 }),
    neonC: neon(0x4be6ff), neonWarm: neon(0xffe2a8), neonRed: neon(0xff3b30), neonGreen: neon(0x3dff8a), neonAmber: neon(0xffb545), neonWhite: neon(0xf2f7ff),
    paintW: std(0xdfe6ee, { r: 0.7 }), paintY: std(0xe8bd32, { r: 0.7 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe2a0, emissiveIntensity: 2.6, roughness: 0.4 }),
    redLamp: new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff2a18, emissiveIntensity: 2.4, roughness: 0.5 }),
  };
}

// 交通标志牌贴图：绿底 / 黄底 / 蓝底均可
function signMat(m, lines, o = {}) {
  const W = o.W || 768, H = o.H || 192, bg = o.bg || '#0b3d24', fg = o.fg || '#ffffff', accent = o.accent || '#9fe8b8', border = o.border !== false;
  const tex = m._canvasTex(W, H, (ctx) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (border) { ctx.strokeStyle = fg; ctx.lineWidth = Math.max(5, H * 0.045); ctx.strokeRect(7, 7, W - 14, H - 14); }
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      if (typeof ln === 'object') {
        ctx.fillStyle = ln.c || fg; ctx.font = `900 ${Math.floor(H * ln.s)}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
        ctx.fillText(ln.t, W / 2, H * ln.y);
      } else {
        const big = i === 0;
        ctx.fillStyle = big ? fg : accent;
        ctx.font = `${big ? 900 : 700} ${Math.floor(H * (big ? (o.ts || 0.46) : (o.ss || 0.2)))}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
        ctx.fillText(ln, W / 2, H * (big ? (n > 1 ? 0.4 : 0.52) : (n === 2 ? 0.76 : 0.74 + (i - 1) * 0.16)));
      }
    });
  });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
}
const _pmats = new Map();
function addPlane(mat, w, h, x, y, z, ry = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
  let a = _pmats.get(mat); if (!a) { a = []; _pmats.set(mat, a); } a.push(geo);
}
function flushPlanes(g) {
  let n = 0;
  for (const [mat, geos] of _pmats) {
    const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((x) => x.dispose());
    const mesh = new THREE.Mesh(merged, mat); mesh.renderOrder = 2; g.add(mesh); n++;
  }
  _pmats.clear(); return n;
}
function addSign(g, m, lines, x, y, z, ry, w, h, o) {
  const mat = signMat(m, lines, o);
  addPlane(mat, w, h, x, y, z, ry);
  return mat;
}

/* ══════════════════════════════════════════ 主构建 ══════════════════════════════════════════ */
export function buildInfraPro(m) {
  const g = new THREE.Group(); g.name = 'infrapro'; m.scene.add(g);
  const M = makeMats();
  const b = new Batch();
  const st = { bridgeCables: 0, bridgeParts: 0, viaductBeams: 0, viaductJoints: 0, skyNames: 0, skyClear: 0, kioskBoxes: 0, tollParts: 0, signs: 0, meshes: 0 };

  /* ─────────────────────────── 一、星港跨海大桥 ─────────────────────────── */
  {
    const ZC = BRIDGE.z, HW = BRIDGE.halfW, YT = BRIDGE.yTop, X0 = BRIDGE.x0, X1 = BRIDGE.x1;
    const DX0 = BRIDGE.deckX0, DX1 = BRIDGE.deckX1, TX = BRIDGE.towers, PH = BRIDGE.pylonH;
    const LEGZ = HW + 1.4;                       // 塔柱中心 z 偏移（9.65）

    // ① 索塔：混凝土包覆 + 模板带 + 塔冠 + 避雷针 + 轮廓灯 + 检修平台栏杆
    for (const tx of TX) {
      for (const sz of [-1, 1]) {
        const zc = ZC + sz * LEGZ;
        // 混凝土塔柱外壳（包住原钢柱）
        b.aabb(M.conc, tx - 1.62, tx + 1.62, YT - 1.2, PH + 0.2, zc - 1.62, zc + 1.62);
        // 水平模板带（每 11m 一道，略深）
        for (let y = YT + 6; y < PH - 3; y += 11) b.aabb(M.concD, tx - 1.68, tx + 1.68, y, y + 0.45, zc - 1.68, zc + 1.68);
        // 塔冠（外扩帽）
        b.aabb(M.concD, tx - 1.95, tx + 1.95, PH + 0.2, PH + 1.5, zc - 1.95, zc + 1.95);
        b.box(M.steelD, tx, PH + 1.62, zc, 2.6, 0.24, 2.6);
        // 避雷针 + 航空障碍灯
        b.tube(M.steelD, tx, PH + 1.7, zc, tx, PH + 5.2, zc, 0.09);
        b.sphere(M.redLamp, tx, PH + 5.45, zc, 0.34); 
        // 竖向轮廓灯（桥内侧两面）
        for (const face of [-1, 1]) {
          const zf = zc + face * 1.66;
          b.aabb(M.neonC, tx - 0.11, tx + 0.11, YT + 3.0, PH - 2.0, zf - 0.04, zf + 0.04);
        }
      }
      // 上下横梁检修平台栏杆
      for (const by of [PH - 4 + 2.2, PH * 0.62 + 2.2, YT + 14 + 2.2]) {
        const zA = ZC - LEGZ, zB = ZC + LEGZ;
        for (const yy of [by + 1.1]) { b.aabb(M.steel, tx - 1.2, tx - 1.08, yy - 0.05, yy + 0.05, zA + 1.5, zB - 1.5); b.aabb(M.steel, tx + 1.08, tx + 1.2, yy - 0.05, yy + 0.05, zA + 1.5, zB - 1.5); }
        for (let pz = zA + 1.6; pz <= zB - 1.5; pz += 1.9) for (const ox of [-1.14, 1.14]) b.aabb(M.steel, tx + ox - 0.04, tx + ox + 0.04, by, by + 1.1, pz - 0.04, pz + 0.04);
      }
      // ② 斜拉索：双索面实体钢管索（每侧 2 排 × 12 根）+ 桥面索导管 + 塔端锚箱
      const OFFS = [-96, -80, -64, -48, -32, -16, 16, 32, 48, 64, 80, 96];
      for (const sz of [-1, 1]) {
        const zt = ZC + sz * LEGZ;
        OFFS.forEach((off, k) => {
          const ax = Math.max(DX0 + 1.2, Math.min(DX1 - 1.2, tx + off));
          const dir = off < 0 ? -1 : 1;
          for (const pl of [-0.34, 0.34]) {
            const topY = PH - 1.2 - (Math.abs(off) / 96) * 4.6;       // 扇形：离塔越远锚点越低
            b.tube(M.cable, tx, topY, zt + pl, ax, YT + 1.15, ZC + sz * (HW - 0.55) + pl * 0.5, 0.065);
            st.bridgeCables++;
          }
          // 塔端锚箱 / 桥面索导管
          b.aabb(M.steelD, tx - 0.42, tx + 0.42, PH - 5.9 - (Math.abs(off) / 96) * 4.0, PH - 1.0 - (Math.abs(off) / 96) * 4.6, zt - 0.55, zt + 0.55);
          b.aabb(M.steelD, ax - 0.42, ax + 0.42, YT - 0.02, YT + 0.4, ZC + sz * (HW - 0.95), ZC + sz * (HW - 0.35));
          void dir;
        });
      }
      // ③ 塔基承台 + 防撞护舷
      b.aabb(M.conc, tx - 4.6, tx + 4.6, -1.4, 1.5, ZC - LEGZ - 4.2, ZC + LEGZ + 4.2);
      b.aabb(M.concWet, tx - 4.8, tx + 4.8, -1.5, 0.35, ZC - LEGZ - 4.4, ZC + LEGZ + 4.4);
      for (const sz of [-1, 1]) for (const ox of [-4.9, 4.9]) {
        b.tube(M.dark, tx + ox, -1.5, ZC + sz * LEGZ, tx + ox, 1.6, ZC + sz * LEGZ, 1.05);
        b.tube(M.orange, tx + ox, 1.1, ZC + sz * LEGZ, tx + ox, 1.45, ZC + sz * LEGZ, 1.09);
      }
      b.aabb(M.concD, tx - 2.9, tx + 2.9, YT - 1.95, YT - 1.1, ZC - HW - 0.4, ZC + HW + 0.4);   // 塔下盖梁
    }

    // ④ 桥面中央分隔带（混凝土护栏 + 防眩板 + 轮廓标，写碰撞）
    {
      const z0 = ZC - 0.26, z1 = ZC + 0.26;
      b.aabb(M.conc, DX0, DX1, YT, YT + 0.62, z0, z1);
      b.aabb(M.concD, DX0, DX1, YT + 0.62, YT + 0.78, ZC - 0.17, ZC + 0.17);
      m.addBox(DX0, YT, z0, DX1, YT + 0.8, z1, 'concrete');
      for (let x = DX0 + 3; x < DX1 - 2; x += 4.5) {
        b.aabb(M.steelD, x - 0.03, x + 0.03, YT + 0.78, YT + 0.84, ZC - 0.04, ZC + 0.04);
        b.aabb(M.yellow, x - 0.035, x + 0.035, YT + 0.84, YT + 1.22, ZC - 0.04, ZC + 0.04);
      }
    }

    // ⑤ 桥面两侧波形梁护栏（立柱 + 双波形梁 + 轮廓标）
    for (const sz of [-1, 1]) {
      const zp = ZC + sz * (HW + 0.52);
      for (let x = DX0 + 1.5; x <= DX1 - 1; x += 4) b.aabb(M.steelD, x - 0.06, x + 0.06, YT - 0.05, YT + 1.0, zp - 0.06, zp + 0.06);
      b.aabb(M.steel, DX0, DX1, YT + 0.56, YT + 0.9, zp - 0.035, zp + 0.035);
      b.aabb(M.steel, DX0, DX1, YT + 0.3, YT + 0.44, zp - 0.03, zp + 0.03);
      for (let x = DX0 + 3; x < DX1 - 2; x += 9) b.aabb(M.neonAmber, x - 0.12, x + 0.12, YT + 0.95, YT + 1.07, zp - 0.025, zp + 0.025);
    }

    // ⑥ 伸缩缝（每 54m 一道 + 两端伸缩端头）
    for (const jx of [DX0 + 1, 760, 814, 868, DX1 - 1]) {
      b.aabb(M.steelD, jx - 0.28, jx + 0.28, YT + 0.011, YT + 0.035, ZC - 6.6, ZC + 6.6);
      b.aabb(M.steel, jx - 0.05, jx + 0.05, YT + 0.032, YT + 0.045, ZC - 6.6, ZC + 6.6);
      st.bridgeParts++;
    }

    // ⑦ 反光道钉（白/琥珀双色）+ 排水口格栅
    for (let x = DX0 + 5; x < DX1 - 3; x += 8) {
      for (const sz of [-1, 1]) {
        b.aabb(M.neonWhite, x - 0.08, x + 0.08, YT + 0.02, YT + 0.055, ZC + sz * 6.3 - 0.05, ZC + sz * 6.3 + 0.05);
        b.aabb(M.neonAmber, x - 0.08, x + 0.08, YT + 0.02, YT + 0.055, ZC + sz * 1.35 - 0.05, ZC + sz * 1.35 + 0.05);
      }
      if (((x - DX0) / 8) % 2 === 0) for (const sz of [-1, 1]) b.aabb(M.grate, x - 0.35, x + 0.35, YT + 0.012, YT + 0.04, ZC + sz * 6.85 - 0.22, ZC + sz * 6.85 + 0.22);
    }

    // ⑧ 钢箱梁外立面：竖向加劲肋 + 桥底纵肋 + 两侧检修走道
    for (let x = DX0 + 4; x < DX1 - 2; x += 9) for (const sz of [-1, 1]) {
      const zf = ZC + sz * (HW + 0.1);
      b.aabb(M.steelD, x - 0.16, x + 0.16, YT - 1.06, YT - 0.14, zf - 0.07, zf + 0.07);
    }
    for (const zz of [-5.4, -2.7, 2.7, 5.4]) b.aabb(M.steelD, DX0, DX1, YT - 1.36, YT - 1.1, ZC + zz - 0.2, ZC + zz + 0.2);
    for (const sz of [-1, 1]) {
      const zIn = ZC + sz * (HW - 0.1), zOut = ZC + sz * (HW + 0.78);
      b.aabb(M.grate, DX0 + 3, DX1 - 3, YT - 1.46, YT - 1.36, Math.min(zIn, zOut), Math.max(zIn, zOut));
      b.aabb(M.steel, DX0 + 3, DX1 - 3, YT - 0.92, YT - 0.84, zOut - 0.03, zOut + 0.03);
      for (let x = DX0 + 4; x < DX1 - 3; x += 6) b.aabb(M.steel, x - 0.035, x + 0.035, YT - 1.36, YT - 0.86, zOut - 0.035, zOut + 0.035);
    }

    // ⑨ 引桥：挡土墙（主岛侧）+ 引桥墩 + 桥台
    for (const sz of [-1, 1]) {
      const zw = ZC + sz * 11.7;
      b.aabb(M.stone, 520, 648, 0, 1.9, zw - 0.45, zw + 0.45);
      for (let x = 524; x <= 644; x += 12) b.aabb(M.concD, x - 0.5, x + 0.5, 0, 2.15, zw - 0.55, zw + 0.55);
      b.aabb(M.concD, 520, 648, 1.9, 2.1, zw - 0.6, zw + 0.6);
    }
    // 引桥墩（上坡 678/692，下坡 938/952）+ 桥台
    for (const [px, up] of [[678, true], [692, true], [938, false], [952, false]]) {
      const rY = up ? YT * (px - X0) / 56 : YT * (X1 - px) / 56;
      const topY = rY - 1.1;
      for (const sz of [-1, 1]) b.aabb(M.conc, px - 0.75, px + 0.75, -4, topY, ZC + sz * 6.4 - 0.75, ZC + sz * 6.4 + 0.75);
      b.aabb(M.concD, px - 0.95, px + 0.95, topY, topY + 0.42, ZC - 7.4, ZC + 7.4);
      b.aabb(M.concWet, px - 1.0, px + 1.0, -4, -0.2, ZC - 7.4, ZC + 7.4);
      st.bridgeParts++;
    }
    for (const [ax, isStart] of [[X0, true], [X1, false]]) {
      const yTop = isStart ? 0.45 : 0.45;
      b.aabb(M.conc, ax - 3 + (isStart ? -2 : 2), ax + 3 + (isStart ? -2 : 2), -4, yTop, ZC - 9.5, ZC + 9.5);
    }

    // ⑩ 入桥 / 出桥门架式标志牌
    const gantry = (gx, ry, lines, o) => {
      const rY = gx < X0 ? 0 : (gx <= DX0 ? YT * (gx - X0) / 56 : (gx >= DX1 ? YT * (X1 - gx) / 56 : YT));
      const zL = ZC - 11.0, zR = ZC + 11.0, topY = rY + 6.7;
      for (const zc of [zL, zR]) { b.aabb(M.steelD, gx - 0.2, gx + 0.2, 0, topY + 0.5, zc - 0.2, zc + 0.2); b.aabb(M.conc, gx - 0.5, gx + 0.5, 0, 0.5, zc - 0.5, zc + 0.5); }
      b.aabb(M.steelD, gx - 0.22, gx + 0.22, topY, topY + 0.36, zL - 0.3, zR + 0.3);
      b.aabb(M.steel, gx - 0.14, gx + 0.14, topY - 0.8, topY, zL, zL + 0.12); b.aabb(M.steel, gx - 0.14, gx + 0.14, topY - 0.8, topY, zR - 0.12, zR);
      addSign(g, m, lines, gx + (ry === 0 ? -0.3 : 0.3), topY - 0.75, ZC, ry === 0 ? -Math.PI / 2 : Math.PI / 2, 8.6, 2.15, o);
      st.signs++;
    };
    gantry(664, 0, ['星港跨海大桥', 'STAR HARBOR BRIDGE · 全长 330m · 双塔斜拉 · 限速 60'], { W: 768, H: 192, bg: '#0b3d24' });
    gantry(964, Math.PI, ['雾隐岛 · 忘川镇', 'FOGHOLD ISLAND · 潮汐修道院 / 沉没档案馆 / 观星台'], { W: 768, H: 192, bg: '#0b3d24' });
    // 桥面中央出口预告：挂在塔横梁下方（面向来车）
    addSign(g, m, ['前方 雾隐岛  ↑', 'FOGHOLD · 桥头检查站 CHECKPOINT'], 760 - 0.3, YT + 20.6, ZC, -Math.PI / 2, 7.0, 1.65, { bg: '#0b3d24' });
    st.signs++;
  }

  /* ─────────────────────────── 二、滨海高架快速路 ─────────────────────────── */
  {
    const DY = 8.6, TH = 0.5, HW = 4.6, END = 306;
    const pierPos = []; for (let p = -290; p <= 290; p += 30) if (Math.abs(p) > 16 && Math.abs(p) < 284) pierPos.push(p);
    const gaps = []; { let cur = -END + 0.5; for (const p of pierPos) { gaps.push([cur, p - 0.46]); cur = p + 0.46; } gaps.push([cur, END - 0.5]); }
    const LAT = [-3.5, -1.75, 0, 1.75, 3.5];
    // 分段 T 梁（NS 臂沿 z / EW 臂沿 x）：梁顶贴板底，梁底 y = DY-TH-1.0（净高 7.1m）
    for (const [a, c] of gaps) {
      if (c - a < 0.6) continue;
      for (const off of LAT) {
        b.aabb(M.conc, off - 0.21, off + 0.21, DY - TH - 1.0, DY - TH - 0.02, a, c);        // NS 臂
        b.aabb(M.conc, a, c, DY - TH - 1.0, DY - TH - 0.02, off - 0.21, off + 0.21);        // EW 臂
        st.viaductBeams += 2;
      }
    }
    // 伸缩缝（每座桥墩一道）
    for (const p of pierPos) {
      b.aabb(M.steelD, -HW + 0.32, HW - 0.32, DY + 0.021, DY + 0.04, p - 0.17, p + 0.17);
      b.aabb(M.steelD, p - 0.17, p + 0.17, DY + 0.021, DY + 0.04, -HW + 0.32, HW - 0.32);
      st.viaductJoints += 2;
    }
    // 排水管：桥侧纵向集水管 + 墩柱落水管（每墩 2 根，落在柱外侧）
    for (const s of [-1, 1]) {
      b.tube(M.dark, s * (HW + 0.14), DY - TH - 0.28, -END + 1, s * (HW + 0.14), DY - TH - 0.28, END - 1, 0.085);
      b.tube(M.dark, -END + 1, DY - TH - 0.28, s * (HW + 0.14), END - 1, DY - TH - 0.28, s * (HW + 0.14), 0.085);
    }
    for (const p of pierPos) {
      for (const s of [-1, 1]) {
        b.tube(M.dark, s * 4.02, 0.15, p, s * 4.02, DY - TH - 0.28, p, 0.09);
        b.tube(M.orange, s * 4.02, 1.05, p, s * 4.02, 1.45, p, 0.095);
        b.tube(M.dark, p, 0.15, s * 4.02, p, DY - TH - 0.28, s * 4.02, 0.09);
        b.tube(M.orange, p, 1.05, s * 4.02, p, 1.45, s * 4.02, 0.095);
      }
    }
    // 盖梁桥铭牌（沿臂每隔 2 座墩挂一块，双面）
    const plate = signMat(m, ['滨海高架', 'BINHAI VIADUCT · v2'], { W: 512, H: 128, bg: '#15202c', accent: '#7fe6ff', ss: 0.26, ts: 0.5, border: true });
    const selected = new Set(pierPos.filter((_, i) => i % 3 === 1));
    for (const p of selected) {
      for (const ry of [0, Math.PI]) {
        for (const ox of [-2.2, 2.2]) {
          addPlane(plate, 2.6, 0.66, ox, DY - TH - 0.225, p + (ry === 0 ? 0.44 : -0.44), ry);
          addPlane(plate, 2.6, 0.66, p + (ry === 0 ? 0.44 : -0.44), DY - TH - 0.225, ox, ry === 0 ? Math.PI / 2 : -Math.PI / 2);
          st.signs += 2;
        }
      }
    }
    // 四端出入口方向牌（立在端头前 4m，横跨桥面外侧）
    const endGantry = (x, z, alongZ, dirOut) => {
      const half = HW + 1.1;
      if (alongZ) {
        for (const s of [-1, 1]) { b.aabb(M.steelD, s * half - 0.16, s * half + 0.16, 0, DY + 6.6, z - 0.16, z + 0.16); b.aabb(M.conc, s * half - 0.45, s * half + 0.45, 0, 0.5, z - 0.45, z + 0.45); }
        b.aabb(M.steelD, -half - 0.2, half + 0.2, DY + 6.2, DY + 6.56, z - 0.18, z + 0.18);
      } else {
        for (const s of [-1, 1]) { b.aabb(M.steelD, x - 0.16, x + 0.16, 0, DY + 6.6, s * half - 0.16, s * half + 0.16); b.aabb(M.conc, x - 0.45, x + 0.45, 0, 0.5, s * half - 0.45, s * half + 0.45); }
        b.aabb(M.steelD, x - 0.18, x + 0.18, DY + 6.2, DY + 6.56, -half - 0.2, half + 0.2);
      }
      void dirOut;
    };
    for (const [x, z] of [[0, -302], [0, 302]]) endGantry(x, z, true);
    for (const [x, z] of [[-302, 0], [302, 0]]) endGantry(x, z, false);
    addSign(g, m, ['滨海高架', '↑ 临空经济区 / 机场 · 北行 · 限速 60'], 0, DY + 5.75, -302.3, Math.PI, 7.2, 1.8, { bg: '#0b3d24' });
    addSign(g, m, ['滨海高架', '↑ 南湾滨海 / 港口 · 南行 · 限速 60'], 0, DY + 5.75, 302.3, 0, 7.2, 1.8, { bg: '#0b3d24' });
    addSign(g, m, ['滨海高架', '→ 东岸金融新城 · 东行 · 限速 60'], 302.3, DY + 5.75, 0, -Math.PI / 2, 7.2, 1.8, { bg: '#0b3d24' });
    addSign(g, m, ['滨海高架', '→ 奥体新城 / 西湾 · 西行 · 限速 60'], -302.3, DY + 5.75, 0, Math.PI / 2, 7.2, 1.8, { bg: '#0b3d24' });
    st.signs += 4;
  }

  /* ─────────────────────────── 三、9 座人行天桥：桥名铭牌 + 限高牌 ─────────────────────────── */
  for (const def of SKYBRIDGE_DEFS) {
    const ux = def.axis === 'x', c = def.road, r = def.c, DY = def.DY, S = 8.6, hw = 1.7;
    const W = (u, v) => (ux ? [u, v] : [v, u]);
    // 双面桥名铭牌：挂在桥跨中部两侧外沿（牌面法线朝桥外）
    const matN = signMat(m, [def.name, def.en], { W: 640, H: 128, bg: '#0a1420', accent: def.accent, ts: 0.46, ss: 0.2, border: true });
    for (const sd of [-1, 1]) {
      const [px, pz] = W(c, r + sd * (hw + 0.08));
      addPlane(matN, 4.2, 0.84, px, DY + 0.62, pz, ux ? (sd < 0 ? Math.PI : 0) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2));
      // 铭牌角码
      const bx = ux ? 4.3 : 0.06, bz = ux ? 0.06 : 4.3;
      b.aabb(M.steelD, px - bx / 2, px + bx / 2, DY + 0.16, DY + 0.24, pz - bz / 2, pz + bz / 2);
      st.skyNames++;
    }
    // 限高牌：桥底正对车道中点（双面）
    const clr = +(DY - 0.42).toFixed(1);      // 桥面板底到路面的实际净高
    const matC = signMat(m, [`限高 ${clr.toFixed(1)}m`, 'VEHICLE CLEARANCE · 禁止超高车辆通行'], { W: 512, H: 160, bg: '#f2c531', fg: '#141414', accent: '#141414', ts: 0.48, ss: 0.17, border: true });
    const [hx, hz] = W(c, r);
    b.aabb(M.steelD, hx - (ux ? 0.05 : 1.1), hx + (ux ? 0.05 : 1.1), DY - 0.42 - 0.62, DY - 0.42 - 0.04, hz - (ux ? 1.1 : 0.05), hz + (ux ? 1.1 : 0.05));
    for (const [lx, lz, ry] of ux ? [[hx - 0.06, hz, -Math.PI / 2], [hx + 0.06, hz, Math.PI / 2]] : [[hx, hz - 0.06, Math.PI], [hx, hz + 0.06, 0]]) {
      addPlane(matC, 1.9, 0.58, lx, DY - 0.42 - 0.35, lz, ry);
    }
    st.skyClear++;
  }

  /* ─────────────────────────── 四、6 座地铁 / 地下街入口：屋顶灯箱冠 ─────────────────────────── */
  for (const k of UG_KIOSKS) {
    const H = 2.9;
    const isZ = k.dir === '-z' || k.dir === '+z';
    // 屋顶灯箱（中心立在亭顶上：两根短柱 + 双面发光灯箱）
    const by = H + 1.2, bw = 4.9, bh = 0.92, bd = 0.18;
    for (const off of [-1.75, 1.75]) {
      if (isZ) b.aabb(M.steelD, k.cx + off - 0.06, k.cx + off + 0.06, H, by + bh / 2, k.cz - 0.06, k.cz + 0.06);
      else b.aabb(M.steelD, k.cx - 0.06, k.cx + 0.06, H, by + bh / 2, k.cz + off - 0.06, k.cz + off + 0.06);
    }
    if (isZ) b.aabb(M.steelD, k.cx - bw / 2, k.cx + bw / 2, by - bh / 2, by + bh / 2, k.cz - bd / 2, k.cz + bd / 2);
    else b.aabb(M.steelD, k.cx - bd / 2, k.cx + bd / 2, by - bh / 2, by + bh / 2, k.cz - bw / 2, k.cz + bw / 2);
    const lines = [k.name, k.sub];
    const mm = signMat(m, lines, { W: 768, H: 144, bg: '#0a1420', accent: k.accent, ts: 0.47, ss: 0.19, border: true });
    for (const sd of [-1, 1]) {
      if (isZ) addPlane(mm, bw - 0.12, bh - 0.1, k.cx, by, k.cz + sd * (bd / 2 + 0.012), sd > 0 ? 0 : Math.PI);
      else addPlane(mm, bw - 0.12, bh - 0.1, k.cx + sd * (bd / 2 + 0.012), by, k.cz, sd > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    // 顶棚检修爬梯（亭顶后侧）
    const lx = isZ ? k.cx - 1.35 : k.cx, lz = isZ ? k.cz : k.cz - 1.35;
    for (const off of [-0.22, 0.22]) {
      if (isZ) b.aabb(M.steel, lx + off - 0.03, lx + off + 0.03, 0.2, H + 0.35, lz - 0.035, lz + 0.035);
      else b.aabb(M.steel, lx - 0.035, lx + 0.035, 0.2, H + 0.35, lz + off - 0.03, lz + off + 0.03);
    }
    for (let y = 0.6; y < H; y += 0.42) {
      if (isZ) b.aabb(M.steel, lx - 0.22, lx + 0.22, y - 0.025, y + 0.025, lz - 0.03, lz + 0.03);
      else b.aabb(M.steel, lx - 0.03, lx + 0.03, y - 0.025, y + 0.025, lz - 0.22, lz + 0.22);
    }
    st.kioskBoxes++;
  }

  /* ─────────────────────────── 五、雾隐岛桥头检查站（收费站式改造） ─────────────────────────── */
  {
    const X = 990, ZC = BRIDGE.z;
    // 大跨钢桁雨棚：横跨 4 条车道（z ZC-13..ZC+13，x 984..996）
    const cx0 = X - 6, cx1 = X + 6, zc0 = ZC - 13, zc1 = ZC + 13, roofY = 9.35;
    b.aabb(M.steelD, cx0, cx1, roofY, roofY + 0.22, zc0 - 0.4, zc1 + 0.4);                 // 下弦
    b.aabb(M.steel, cx0 - 0.05, cx1 + 0.05, roofY + 0.22, roofY + 0.34, zc0 - 0.5, zc1 + 0.5);
    b.aabb(M.neonC, cx0 - 0.08, cx1 + 0.08, roofY + 0.02, roofY + 0.14, zc1 + 0.38, zc1 + 0.5);   // 雨棚檐口灯带
    b.aabb(M.neonC, cx0 - 0.08, cx1 + 0.08, roofY + 0.02, roofY + 0.14, zc0 - 0.5, zc0 - 0.38);
    // 斜腹杆 + 上弦（桁架：沿 z 方向每 3.25m 一榀）
    for (let z = zc0; z <= zc1 + 0.01; z += 3.25) {
      b.aabb(M.steelD, cx0, cx0 + 0.18, roofY, roofY + 1.35, z - 0.07, z + 0.07);
      b.aabb(M.steelD, cx1 - 0.18, cx1, roofY, roofY + 1.35, z - 0.07, z + 0.07);
      b.aabb(M.steelD, cx0, cx1, roofY + 1.28, roofY + 1.42, z - 0.08, z + 0.08);
      if (z < zc1 - 0.1) {
        b.tube(M.steel, cx1 - 0.1, roofY + 0.05, z, cx0 + 0.1, roofY + 1.28, z + 3.25, 0.06);
        b.tube(M.steel, cx0 + 0.1, roofY + 0.05, z, cx1 - 0.1, roofY + 1.28, z + 3.25, 0.06);
      }
    }
    // 屋面檩条 + 屋面板
    for (let z = zc0; z <= zc1 + 0.01; z += 6.5) b.aabb(M.steel, cx0 - 0.2, cx1 + 0.2, roofY + 1.42, roofY + 1.54, z - 0.07, z + 0.07);
    b.aabb(M.concD, cx0 - 0.35, cx1 + 0.35, roofY + 1.54, roofY + 1.66, zc0 - 0.55, zc1 + 0.55);
    // 立柱（4 根，落在 z=±13 外侧车道边）
    for (const zc of [zc0, zc1]) for (const xc of [cx0 + 0.35, cx1 - 0.35]) {
      b.tube(M.steelD, xc, 0, zc, xc, roofY, zc, 0.22); b.aabb(M.conc, xc - 0.5, xc + 0.5, 0, 0.45, zc - 0.5, zc + 0.5);
      b.tube(M.orange, xc, 0.9, zc, xc, 1.35, zc, 0.235);
    }
    // 雨棚下照灯（2×3 排）+ 车道信号灯
    for (const xc of [X - 3.2, X, X + 3.2]) for (const zc of [ZC - 7, ZC, ZC + 7]) {
      b.aabb(M.steelD, xc - 0.28, xc + 0.28, roofY - 0.2, roofY, zc - 0.14, zc + 0.14);
      b.aabb(M.lamp, xc - 0.24, xc + 0.24, roofY - 0.24, roofY - 0.2, zc - 0.11, zc + 0.11);
    }
    // 收费岛 ×2（南北各一，带黄黑防撞头）+ 栏杆机 + 车道红/绿灯
    for (const zIsl of [ZC - 4.4, ZC + 4.4]) {
      b.aabb(M.conc, X + 1.2, X + 8.4, 0, 0.22, zIsl - 0.55, zIsl + 0.55);
      b.aabb(M.yellow, X + 1.2, X + 1.55, 0, 0.5, zIsl - 0.55, zIsl + 0.55);
      b.aabb(M.dark, X + 1.2, X + 1.55, 0.5, 0.72, zIsl - 0.55, zIsl + 0.55);
      // 栏杆机箱 + 抬起的栏杆（开闸状态）
      b.aabb(M.concD, X + 2.2, X + 2.75, 0.22, 1.15, zIsl - 0.28, zIsl + 0.28);
      b.aabb(M.redLamp, X + 2.32, X + 2.62, 1.15, 1.32, zIsl - 0.16, zIsl + 0.16);
      const armBase = [X + 2.48, 1.0, zIsl];
      b.tube(M.paintW, armBase[0], armBase[1], armBase[2] - 0.1, armBase[0], armBase[1] + 4.6, armBase[2] - 0.1, 0.06);
      for (let k = 0; k < 5; k++) b.tube(k % 2 ? M.paintW : M.redLamp, armBase[0], armBase[1] + 0.5 + k * 0.9, armBase[2] - 0.1, armBase[0], armBase[1] + 0.9 + k * 0.9, armBase[2] - 0.1, 0.07);
      // 车道灯（红叉/绿箭）：立在岛头栏杆机上
      b.aabb(M.dark, X + 2.05, X + 2.95, 4.3, 4.95, zIsl - 0.3, zIsl - 0.12);
      b.aabb(M.neonGreen, X + 2.15, X + 2.85, 4.42, 4.58, zIsl - 0.33, zIsl - 0.12);
      b.aabb(M.neonGreen, X + 2.3, X + 2.7, 4.6, 4.84, zIsl - 0.33, zIsl - 0.12);
      b.tube(M.steelD, X + 2.5, 0.22, zIsl, X + 2.5, 4.3, zIsl, 0.05);
    }
    // 减速带（进出各一道）
    for (const sx of [X + 9.5, X - 9.5]) b.aabb(M.paintY, sx - 0.22, sx + 0.22, 0.002, 0.06, ZC - 8.6, ZC + 8.6);
    // 南侧第二座收费亭（与原北侧岗亭对称）
    b.aabb(M.stone, X + 2.5, X + 7.5, 0, 3.4, ZC - 16, ZC - 11.2);
    b.aabb(M.concD, X + 2.3, X + 7.7, 3.4, 3.62, ZC - 16.2, ZC - 11.0);
    b.aabb(M.neonWarm, X + 4.2, X + 6.8, 1.1, 2.2, ZC - 11.3, ZC - 11.12);
    m.addBox(X + 2.5, 0, ZC - 16, X + 7.5, 3.4, ZC - 11.2, 'concrete');
    // 门架「停车检查」牌（挂在雨棚南/北檐口）
    addSign(g, m, ['停车检查', 'CHECKPOINT · 星港跨海大桥 雾隐岛桥头'], X - 6.35, roofY - 0.95, ZC, -Math.PI / 2, 9.0, 1.5, { bg: '#1b1206', accent: '#ffd84d', ts: 0.46, ss: 0.18, border: true });
    addSign(g, m, ['雾隐岛 · 欢迎您', 'FOGHOLD ISLAND · 桥头检查站'], X + 6.35, roofY - 0.95, ZC, Math.PI / 2, 9.0, 1.5, { bg: '#0b3d24', accent: '#9fe8b8', ts: 0.46, ss: 0.18, border: true });
    st.tollParts++;
    st.signs += 2;
  }

  b.flush(g);
  st.signMaterials = flushPlanes(g);
  st.meshes = g.children.length;

  const api = {
    info() { return { version: INFRAPRO_INFO.version, ...st }; },
    stats: st,
  };
  return api;
}
