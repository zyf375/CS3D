// ═══════════════════════════════════════════════════════════════════════════
// v4.32 城市街头杂物扩容（streetprops.js）—— 用 InstancedMesh 批量摆放 ~640 件街道杂物
//   纸箱 110 / 塑料筐 90 / 木托盘 40 / 垃圾袋 70 / 购物车 16 / 水马 28 / A 字招牌 24 /
//   叠放塑料凳 20 / 轮胎 22 / 旧报捆 24 / 外卖电动车 14 / 行李箱+蛇皮袋 26 / 塑料桶 36 / 散落纸屑 120
//   · 每类只有 1 个合并顶点色几何 → 1 次 draw call；在 main.js 的 cull.chunkAll() 之前创建 → 自动按 96m 分块剔除
//   · 沿全岛道路两侧人行道确定性散布（种子 20270102），避开建筑碰撞盒 / citylife 道具 / 新职业摊位
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { Kit, KIT_MAT, KIT_GLOW, makeSignTex, lcg } from './streetkit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

export class StreetProps {
  constructor(opts) {
    this.scene = opts.scene; this.map = opts.map; this.citylife = opts.citylife;
    this.folk = opts.folk || null;
    this.rnd = lcg(20270102);
    this.stats = {}; this._occ = [];
    this._alive = this._aliveCands();
    this.stats.cands = this._alive.length;
    this._buildAll();
    let tot = 0; for (const k of Object.keys(this.stats)) if (typeof this.stats[k] === 'number' && k.startsWith('#')) tot += this.stats[k];
    this.stats.total = tot;
  }

  /* ───── 候选点：沿道路两侧人行道 ───── */
  _aliveCands() {
    const rnd = this.rnd, cl = this.citylife, out = [];
    const roads = (this.map.radarRects || []).filter(r => r.type === 'road');
    for (const r of roads) {
      const w = r.x1 - r.x0, d = r.z1 - r.z0, horiz = w >= d;
      const len = horiz ? w : d, wid = horiz ? d : w;
      if (len < 8) continue;
      const off = wid / 2 + 1.85, step = 2.9;
      for (const side of [-1, 1]) for (let s = 3.5; s <= len - 3.5; s += step) {
        const x = horiz ? r.x0 + s : (side < 0 ? r.x0 - off : r.x1 + off);
        const z = horiz ? (side < 0 ? r.z0 - off : r.z1 + off) : r.z0 + s;
        const yawRoad = horiz ? (side < 0 ? Math.PI : 0) : (side < 0 ? -Math.PI / 2 : Math.PI / 2);
        out.push({ x, z, yawRoad });
      }
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out.filter(c => Math.abs(c.x) < 290 && Math.abs(c.z) < 290 && this.map.islandSDF(c.x, c.z) < -13.5
      && !(cl && cl._blocked(c.x, c.z, 0.55)) && !(cl && cl._occ(c.x, c.z, 0.9)));
  }
  _free(x, z, r) {
    for (const o of this._occ) { const dx = x - o.x, dz = z - o.z, rr = r + o.r; if (dx * dx + dz * dz < rr * rr) return false; }
    if (this.folk) {
      for (const s of this.folk.spots) { const dx = x - s.x, dz = z - s.z, rr = r + s.r + 0.45; if (dx * dx + dz * dz < rr * rr) return false; }
      for (const s of (this.folk.stalls || [])) { const dx = x - s.x, dz = z - s.z, rr = r + s.r + 0.35; if (dx * dx + dz * dz < rr * rr) return false; }
    }
    return true;
  }
  /* 挑 n 个位置（不登记占位，由调用者决定登记半径） */
  _pick(n, rad, nearFrac = 1) {
    const res = [], N = this._alive.length; if (!N) return res;
    const cl = this.citylife;
    this._ptr = ((this._ptr || 0) + 977) % N;
    for (let t = 0; t < N && res.length < n; t++) {
      const c = this._alive[(this._ptr + t) % N];
      if (!this._free(c.x, c.z, rad)) continue;
      if (cl && cl._blocked(c.x, c.z, 0.45)) continue;
      if (cl && cl._occ(c.x, c.z, rad * 0.6 + 0.55)) continue;
      let ok = true; for (const p of res) if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < (rad * 2 + 0.35) ** 2) { ok = false; break; }
      if (!ok) continue;
      res.push({ x: c.x, z: c.z, yawRoad: c.yawRoad });
    }
    for (const p of res) this._occ.push({ x: p.x, z: p.z, r: rad });
    return res;
  }

  /* ───── 把一组实例写入 InstancedMesh ───── */
  _inst(name, geo, items, opts = {}) {
    if (!geo || !items.length) return null;
    const mat = opts.mat || (opts.glow ? KIT_GLOW : KIT_MAT);
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    let hasColor = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], sc = it.s || 1;
      _p.set(it.x, (it.y != null ? it.y : 0.02), it.z);
      _e.set(it.rx || 0, it.yaw || 0, it.rz || 0); _q.setFromEuler(_e);
      _s.set(it.sx || sc, it.sy || sc, it.sz || sc);
      _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
      if (it.tint != null) { _c.set(it.tint); if (it.tintK != null) { _c.r *= it.tintK; _c.g *= it.tintK; _c.b *= it.tintK; } im.setColorAt(i, _c); hasColor = true; }
    }
    im.instanceMatrix.needsUpdate = true;
    if (hasColor && im.instanceColor) im.instanceColor.needsUpdate = true;
    im.name = 'sp_' + name; im.frustumCulled = true; im.castShadow = false; im.receiveShadow = false;
    im.computeBoundingSphere();
    this.scene.add(im);
    this.stats['#' + name] = items.length;
    return im;
  }
  _geo(fn) { const k = new Kit(); fn(k); const g = k.build(); const body = g.children.find(c => c.isMesh && c.material === KIT_MAT); const glow = g.children.find(c => c.isMesh && c.material === KIT_GLOW); return { body: body ? body.geometry : null, glow: glow ? glow.geometry : null }; }

  /* ═════════════════════ 全部杂物 ═════════════════════ */
  _buildAll() {
    const rnd = this.rnd;
    const jit = (a = 0.12) => 1 - a + rnd() * a * 2;

    /* 1) 纸箱（单箱 + 胶带 + 箱盖缝） */
    {
      const g = this._geo(k => {
        k.box(0.55, 0.42, 0.42, 0xc59a62, 0, 0.21, 0);
        k.box(0.56, 0.02, 0.1, 0x9a744a, 0, 0.425, 0); k.box(0.02, 0.422, 0.425, 0x9a744a, 0, 0.21, 0.16, 0, 0, 0);
        k.box(0.2, 0.012, 0.14, 0xe8e2d2, 0.12, 0.432, -0.08);
      });
      const pts = this._pick(110, 0.42);
      const items = pts.map(p => { const sc = 0.72 + rnd() * 0.55; return { x: p.x, z: p.z, yaw: rnd() * 6.28, s: sc, sy: sc * (0.78 + rnd() * 0.36), tint: [0xffffff, 0xe8dcc8, 0xf2e6d2, 0xd8c8b0][Math.floor(rnd() * 4)] }; });
      this._inst('box', g.body, items);
    }

    /* 2) 塑料筐（白底 → instanceColor 上色） */
    {
      const g = this._geo(k => {
        k.box(0.5, 0.05, 0.36, 0xe6e6e6, 0, 0.025, 0);
        for (const [w, h, d, x, y, z] of [[0.5, 0.28, 0.03, 0, 0.16, -0.165], [0.5, 0.28, 0.03, 0, 0.16, 0.165], [0.03, 0.28, 0.36, -0.235, 0.16, 0], [0.03, 0.28, 0.36, 0.235, 0.16, 0]]) k.box(w, h, d, 0xffffff, x, y, z);
        k.box(0.54, 0.04, 0.4, 0xd0d0d0, 0, 0.31, 0);
        for (let i = 0; i < 3; i++) k.box(0.42, 0.03, 0.015, 0x505050, 0, 0.1 + i * 0.08, -0.183);
      });
      const pts = this._pick(90, 0.42);
      const cols = [0xd9352b, 0x2b6fb0, 0x2f8a4a, 0xe0b020, 0x8a9096, 0x2fa4a0];
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + (rnd() - 0.5) * 0.8, s: 0.88 + rnd() * 0.24, tint: cols[Math.floor(rnd() * cols.length)] }));
      this._inst('crate', g.body, items);
    }

    /* 3) 木托盘 */
    {
      const g = this._geo(k => {
        for (let i = 0; i < 3; i++) k.box(1.15, 0.09, 0.1, 0x8a6236, 0, 0.045, -0.4 + i * 0.4);
        for (let i = 0; i < 5; i++) k.box(1.15, 0.03, 0.14, 0xa87c48, 0, 0.135, -0.46 + i * 0.23);
        k.box(1.15, 0.03, 0.2, 0x6a4a26, 0, 0.115, 0);
      });
      const pts = this._pick(40, 0.62);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.2, s: 0.85 + rnd() * 0.3 }));
      this._inst('pallet', g.body, items);
    }

    /* 4) 黑色垃圾袋（两三个一簇） */
    {
      const g = this._geo(k => {
        k.sph(0.34, 0x1d1f23, 0, 0.27, 0, 1.05, 0.82, 1.0, 9);
        k.cone(0.08, 0.14, 0x1d1f23, 0.02, 0.58, 0, 0, 0, 0.2, 6);
        k.sph(0.24, 0x23262b, 0.36, 0.19, 0.18, 1.0, 0.85, 1.0, 8);
        k.cone(0.06, 0.1, 0x23262b, 0.36, 0.41, 0.18, 0, 0, -0.2, 6);
        k.sph(0.2, 0x1a1c20, -0.26, 0.17, 0.24, 1.0, 0.85, 1.0, 8);
      });
      const pts = this._pick(70, 0.5);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 0.8 + rnd() * 0.4 }));
      this._inst('bag', g.body, items);
    }

    /* 5) 购物车 */
    {
      const g = this._geo(k => {
        const fr = 0xc2c8ce, dk = 0x3a3d42;
        // 车篮：底 + 四侧斜栏杆
        k.box(0.5, 0.03, 0.78, fr, 0, 0.62, 0);
        for (const sx of [-1, 1]) { k.box(0.03, 0.03, 0.8, fr, sx * 0.27, 0.95, 0, 0, 0, sx * 0.22); k.box(0.03, 0.26, 0.03, fr, sx * 0.31, 0.78, -0.38, 0, 0, sx * -0.28); k.box(0.03, 0.26, 0.03, fr, sx * 0.31, 0.78, 0.38, 0, 0, sx * -0.28); }
        k.box(0.62, 0.03, 0.04, fr, 0, 0.96, -0.42, 0, 0, 0); k.box(0.62, 0.03, 0.04, fr, 0, 0.96, 0.42);
        k.box(0.04, 0.03, 0.82, fr, 0.0, 0.72, 0, 0, 0, 0);
        for (let i = 0; i < 4; i++) { k.box(0.64, 0.018, 0.018, fr, 0, 0.68 + i * 0.075, -0.42 + i * 0.01); }
        for (let i = 0; i < 3; i++) { k.box(0.018, 0.02, 0.8, fr, -0.24 + i * 0.24, 0.76, 0); }
        // 底架 + 轮子 + 推手
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.box(0.03, 0.36, 0.03, fr, sx * 0.24, 0.42, sz * 0.36); k.cyl(0.06, 0.06, 0.045, dk, sx * 0.25, 0.07, sz * 0.36, 0, 0, Math.PI / 2, 8); }
        k.box(0.5, 0.02, 0.76, fr, 0, 0.25, 0);
        k.box(0.5, 0.04, 0.04, fr, 0, 1.0, 0.42); k.cyl(0.022, 0.022, 0.56, 0x3a8ac8, 0, 1.08, 0.44, 0, 0, Math.PI / 2, 8);
        k.box(0.5, 0.02, 0.02, 0x3a8ac8, 0, 1.02, 0.43);
        k.box(0.14, 0.08, 0.02, 0xe0b020, 0.0, 0.9, -0.44);
      });
      const pts = this._pick(16, 0.75);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + (rnd() < 0.3 ? Math.PI : 0) + (rnd() - 0.5) * 0.5, s: 1.0 }));
      this._inst('cart', g.body, items);
    }

    /* 6) 水马（红白警示） */
    {
      const g = this._geo(k => {
        k.box(1.35, 0.62, 0.42, 0xd9352b, 0, 0.38, 0);
        k.box(1.4, 0.14, 0.56, 0x2a2c30, 0, 0.07, 0);
        k.box(1.2, 0.1, 0.4, 0xd9352b, 0, 0.74, 0);
        for (const x of [-0.36, 0, 0.36]) k.box(0.24, 0.6, 0.43, 0xf2f2ee, x, 0.38, 0, 0, 0, -0.38);
        k.box(0.5, 0.08, 0.16, 0x2a2c30, 0, 0.83, 0);
        k.box(0.08, 0.16, 0.03, 0xffe066, 0, 0.6, -0.22); k.box(0.08, 0.16, 0.03, 0xffe066, 0, 0.6, 0.22);
      });
      const pts = this._pick(28, 0.85);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + (rnd() - 0.5) * 0.25, s: 1.0 }));
      this._inst('barrier', g.body, items);
    }

    /* 7) A 字招牌（木框 + 两块贴图面板，2 种文案） */
    {
      const g = this._geo(k => {
        k.box(0.62, 0.9, 0.045, 0x8a6236, 0, 0.45, 0.14, 0.26, 0, 0);
        k.box(0.62, 0.9, 0.045, 0x8a6236, 0, 0.45, -0.14, -0.26, 0, 0);
        k.box(0.64, 0.06, 0.08, 0x6a4a26, 0, 0.87, 0, 0, 0, 0);
      });
      // 两种文案各建一组（框架 InstancedMesh + 贴图面板 InstancedMesh）
      const texts = [['营业中', { bg: '#101820', fg: '#5fe8ff', accent: '#5fe8ff', sub: 'OPEN' }], ['今日特价', { bg: '#8a1a14', fg: '#ffe066', accent: '#ffd34a', sub: 'SALE' }]];
      for (const [i, [txt, o]] of texts.entries()) {
        const pts = this._pick(12, 0.4);
        const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + (rnd() - 0.5) * 0.4, s: 1.0 }));
        // 框架
        this._inst('aframe', g.body, items);
        // 正面板（朝 -Z，随框架倾斜）
        const pg = new THREE.PlaneGeometry(0.54, 0.78); pg.rotateX(0.26); pg.translate(0, 0.45, -0.188);
        const im = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ map: makeSignTex(txt, o), roughness: 0.62, side: THREE.DoubleSide }), items.length);
        for (let j = 0; j < items.length; j++) {
          _p.set(items[j].x, 0.02, items[j].z); _q.setFromEuler(_e.set(0, items[j].yaw, 0)); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
          im.setMatrixAt(j, _m);
        }
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.name = 'sp_aframe_face' + i; this.scene.add(im);
      }
    }

    /* 8) 叠放塑料凳（4 张一摞） */
    {
      const g = this._geo(k => {
        for (let i = 0; i < 4; i++) {
          const y = 0.03 + i * 0.085;
          k.box(0.42, 0.035, 0.42, 0xe6e6e6, 0, y + 0.34, 0);
          k.box(0.38, 0.34, 0.38, 0xd2d2d2, 0, y + 0.16, 0, 0, 0, 0, 0);
        }
      });
      const pts = this._pick(20, 0.42);
      const cols = [0xd9352b, 0x2b6fb0, 0xe0b020, 0x2f8a4a, 0x8a9096];
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 1.0, tint: cols[Math.floor(rnd() * cols.length)] }));
      this._inst('stoolstack', g.body, items);
    }

    /* 9) 轮胎（有的两只叠放 → 用缩放/旋转变化） */
    {
      const g = this._geo(k => {
        k.torus(0.3, 0.115, 0x1a1c20, 0, 0.115, 0, Math.PI / 2, 0, 0, 16);
        k.cyl(0.19, 0.19, 0.12, 0x9aa3ad, 0, 0.115, 0, 0, 0, 0, 12);
        k.cyl(0.06, 0.06, 0.13, 0x2a2c30, 0, 0.115, 0, 0, 0, 0, 8);
        k.box(0.56, 0.03, 0.1, 0x8a9096, 0, 0.115, 0, 0, 0, 0);
        k.box(0.1, 0.03, 0.56, 0x8a9096, 0, 0.115, 0, 0, 0, 0);
      });
      const pts = this._pick(22, 0.5);
      const items = pts.map(p => {
        const r = rnd(), sc = 0.9 + rnd() * 0.25;
        if (r < 0.35) return { x: p.x, z: p.z, yaw: rnd() * 6.28, s: sc, sy: sc * 2.0, y: 0.02 };             // 两只叠放
        if (r < 0.7) return { x: p.x, z: p.z, yaw: rnd() * 6.28, s: sc, y: 0.02 };                            // 平躺
        return { x: p.x, z: p.z, yaw: rnd() * 6.28, s: sc, rx: Math.PI / 2, y: 0.42 * sc };                   // 斜靠墙根
      });
      this._inst('tire', g.body, items);
    }

    /* 10) 旧报捆（三摞 + 捆绳） */
    {
      const g = this._geo(k => {
        k.box(0.44, 0.09, 0.3, 0xe8e2d0, 0, 0.045, 0); k.box(0.43, 0.08, 0.29, 0xd9d2bc, 0.015, 0.13, 0.01, 0, 0.12, 0); k.box(0.44, 0.085, 0.3, 0xe2dcc8, -0.01, 0.215, -0.01, 0, -0.1, 0);
        k.box(0.03, 0.26, 0.31, 0x9a744a, -0.12, 0.13, 0); k.box(0.03, 0.26, 0.31, 0x9a744a, 0.12, 0.13, 0);
        k.box(0.45, 0.02, 0.028, 0x9a744a, 0, 0.17, 0);
        k.box(0.2, 0.02, 0.16, 0xb3261e, 0.05, 0.267, 0.03, 0, 0.4, 0);
      });
      const pts = this._pick(24, 0.38);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 0.9 + rnd() * 0.25 }));
      this._inst('newsbundle', g.body, items);
    }

    /* 11) 外卖电动车（停在路边的骑手车） */
    {
      const g = this._geo(k => {
        const fr = 0x23262b, box = 0xf2c21a;
        for (const zz of [-0.52, 0.52]) { k.cyl(0.23, 0.23, 0.09, 0x15171a, 0, 0.23, zz, 0, 0, Math.PI / 2, 12); k.cyl(0.1, 0.1, 0.1, 0x9aa3ad, 0, 0.23, zz, 0, 0, Math.PI / 2, 8); }
        k.box(0.22, 0.1, 0.84, fr, 0, 0.33, 0); k.box(0.24, 0.18, 0.4, 0x1f8a86, 0, 0.5, 0.1);
        k.box(0.24, 0.44, 0.14, fr, 0, 0.62, -0.4, 0.28); k.cyl(0.02, 0.02, 0.5, 0x9aa3ad, 0, 0.9, -0.34, 0, 0, Math.PI / 2, 8);
        k.box(0.17, 0.07, 0.28, 0x15171a, 0, 0.68, 0.2);
        k.box(0.42, 0.42, 0.4, box, 0, 0.9, 0.45); k.box(0.44, 0.1, 0.42, 0x1a1c20, 0, 0.78, 0.45);
        k.box(0.26, 0.2, 0.02, box, 0, 0.92, 0.245); k.box(0.16, 0.1, 0.03, 0x15171a, 0, 0.86, -0.45);
        k.gbox(0.1, 0.045, 0.02, 0xfff2c0, 0, 0.86, -0.47);
        k.box(0.1, 0.02, 0.14, 0x15171a, 0, 0.94, -0.33);
      });
      const pts = this._pick(14, 0.75);
      const items = pts.map(p => ({ x: p.x, z: p.z, yaw: p.yawRoad + Math.PI / 2 + (rnd() - 0.5) * 0.5 + (rnd() < 0.3 ? Math.PI : 0), s: 1.0, tint: [0xf2c21a, 0xf2c21a, 0x2fa4a0, 0xe06a1a][Math.floor(rnd() * 4)] }));
      this._inst('ebike', g.body, items);
    }

    /* 12) 行李箱（A 组） + 蛇皮袋（B 组） */
    {
      const gl = this._geo(k => {
        k.box(0.44, 0.62, 0.24, 0xf2f2f2, 0, 0.33, 0);
        for (let i = 0; i < 3; i++) k.box(0.4, 0.025, 0.25, 0xb0b0b0, 0, 0.14 + i * 0.19, 0);
        k.cyl(0.012, 0.012, 0.3, 0x505050, -0.1, 0.78, 0, 0, 0, 0, 5); k.cyl(0.012, 0.012, 0.3, 0x505050, 0.1, 0.78, 0, 0, 0, 0, 5); k.box(0.24, 0.03, 0.04, 0x2a2c30, 0, 0.93, 0);
        for (const sx of [-1, 1]) k.cyl(0.04, 0.04, 0.04, 0x1a1c20, sx * 0.17, 0.04, 0.09, 0, 0, Math.PI / 2, 7);
      });
      const pts1 = this._pick(12, 0.42);
      const cols = [0x2b6fb0, 0x8a9096, 0xc8302a, 0x2f6f5a, 0x1a1c20, 0xe0b020];
      this._inst('suitcase', gl.body, pts1.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 0.85 + rnd() * 0.3, tint: cols[Math.floor(rnd() * cols.length)] })));
      const gb = this._geo(k => {
        k.sph(0.32, 0xc9c2ae, 0, 0.26, 0, 1.0, 0.82, 1.1, 9);
        k.cone(0.1, 0.16, 0xc9c2ae, 0, 0.52, 0, 0, 0, 0, 6);
        for (let i = 0; i < 3; i++) k.box(0.5, 0.03, 0.52, 0x3a8ac8, 0, 0.12 + i * 0.12, 0, 0, 0.3 * (i - 1), 0);
        k.box(0.03, 0.04, 0.56, 0x2a2c30, 0.12, 0.45, 0);
      });
      const pts2 = this._pick(14, 0.42);
      this._inst('bursebag', gb.body, pts2.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 0.8 + rnd() * 0.45 })));
    }

    /* 13) 塑料桶 */
    {
      const g = this._geo(k => {
        k.cyl(0.18, 0.14, 0.34, 0xffffff, 0, 0.17, 0, 0, 0, 0, 12);
        k.cyl(0.19, 0.19, 0.035, 0xd0d0d0, 0, 0.345, 0, 0, 0, 0, 12);
        k.cyl(0.16, 0.16, 0.012, 0x3a3d42, 0, 0.365, 0, 0, 0, 0, 10);
        k.torus(0.19, 0.012, 0x505050, 0, 0.42, 0, 0, 0, 0.35, 12);
      });
      const pts = this._pick(36, 0.3);
      const cols = [0xd9352b, 0x2b6fb0, 0x2f8a4a, 0xe0b020, 0xf2f2f2, 0x5a6470, 0xe8752a];
      this._inst('bucket', g.body, pts.map(p => ({ x: p.x, z: p.z, yaw: rnd() * 6.28, s: 0.8 + rnd() * 0.45, tint: cols[Math.floor(rnd() * cols.length)] })));
    }

    /* 14) 散落纸屑 / 传单（贴地小纸片，实例多但每个只有 12 个三角面） */
    {
      const g = this._geo(k => {
        k.box(0.2, 0.008, 0.28, 0xf2efe6, 0, 0.005, 0);
        k.box(0.15, 0.009, 0.03, 0x9a9a9a, 0, 0.008, -0.06);
        k.box(0.12, 0.009, 0.025, 0x9a9a9a, 0, 0.008, 0.0);
      });
      const pts = this._pick(120, 0.16);
      const cols = [0xf2efe6, 0xe8e2d0, 0xf2e6d8, 0xd8e2ee, 0xf0d8d2, 0xffffff];
      this._inst('paper', g.body, pts.map(p => ({ x: p.x + (rnd() - 0.5) * 1.2, z: p.z + (rnd() - 0.5) * 1.2, y: 0.021, yaw: rnd() * 6.28, s: 0.8 + rnd() * 0.7, rx: (rnd() - 0.5) * 0.12, tint: cols[Math.floor(rnd() * cols.length)] })));
    }
  }
}

