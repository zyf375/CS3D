// ═══════════════════════════════════════════════════════════
// v4.22 极速世界（fastworld.js）—— 把城市从「3 万次 draw call / 十万级三角」压到「几百次 draw call / 几十万三角」
//   ① 角色 LOD（CharLod）：远程玩家 / NPC 近处用完整模型（~53 件网格 / 4.7 万三角），
//      中距离换成 1 件 ~300 三角的「合批替身」（共享几何 + 顶点色，1 次 draw call，带摆腿），
//      远距离直接不画；
//   ② 静态合批（StaticBatch）：map / cyberpunk / coastpro / bridge_far 里的静态网格
//      按「空间格 + 材质」合并成大网格：同格同色的平涂材质把颜色烘进顶点色合成一个 Lambert，
//      带贴图的按材质实例合并（原材质照常可被动画）。每个大网格登记进剔除系统（视锥 + 视距）；
//   ③ 可破坏墙件 / 窗台 / 檐口 与 小物件组：只画司视距・视锥内的（可破坏件仍是独立网格，玩法不受影响）。
//   接口：main.js → G.fast = new FastWorld(G); 每帧 G.fast.frame(dt)；换档 G.fast.refresh()；调参 G.fast.tune({...})；诊断 G.fast.diag()
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';

const _v3 = new THREE.Vector3(), _n3 = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s3 = new THREE.Vector3();

const CFG = {
  cpu:    { cell: 40, cellDist: 42, smallDist: 10, protDist: 22, charNear: 5,  charFar: 16 },   // v4.36：视距收紧（8~58m → 5~42m）
  low:    { cell: 96, cellDist: 300, smallDist: 120, protDist: 190, charNear: 22, charFar: 100 },
  medium: { cell: 96, cellDist: 360, smallDist: 150, protDist: 240, charNear: 30, charFar: 130 },
  high:   { cell: 96, cellDist: 420, smallDist: 180, protDist: 300, charNear: 36, charFar: 160 },
  ultra:  { cell: 96, cellDist: 480, smallDist: 200, protDist: 340, charNear: 40, charFar: 180 },
};
const MERGE_ROOTS = { map: 1, cyberpunk: 1, coastpro: 1, bridge_far: 1 };

function hashN(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function colArr(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }

/* 把一个桶里的几何按矩阵烘成世界坐标的大网格（带顶点色；可按需带 uv） */
function mergeBucket(items, needUv) {
  let vc = 0, ic = 0;
  for (const it of items) {
    const g = it.geo, n = g.attributes.position.count;
    vc += n; ic += g.index ? g.index.count : n;
  }
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3);
  const uv = needUv ? new Float32Array(vc * 2) : null;
  const idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
  let vo = 0, io = 0;
  for (const it of items) {
    const g = it.geo, pa = g.attributes.position, na = g.attributes.normal, ca = g.attributes.color, ua = g.attributes.uv;
    const n = pa.count, m = it.m, c = it.col;
    _nm.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      _v3.fromBufferAttribute(pa, i).applyMatrix4(m);
      const o3 = (vo + i) * 3;
      pos[o3] = _v3.x; pos[o3 + 1] = _v3.y; pos[o3 + 2] = _v3.z;
      if (na) _n3.fromBufferAttribute(na, i).applyMatrix3(_nm).normalize(); else _n3.set(0, 1, 0);
      nor[o3] = _n3.x; nor[o3 + 1] = _n3.y; nor[o3 + 2] = _n3.z;
      if (c) {
        let r = c[0], gg = c[1], b = c[2];
        if (ca) { r *= ca.getX(i); gg *= ca.getY(i); b *= ca.getZ(i); }
        col[o3] = r; col[o3 + 1] = gg; col[o3 + 2] = b;
      } else { col[o3] = 1; col[o3 + 1] = 1; col[o3 + 2] = 1; }
      if (uv && ua) { uv[(vo + i) * 2] = ua.getX(i); uv[(vo + i) * 2 + 1] = ua.getY(i); }
    }
    if (g.index) { const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx[io + i] = ia[i] + vo; io += ia.length; }
    else { for (let i = 0; i < n; i++) idx[io + i] = vo + i; io += n; }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

/* 超大城市级合批网格（如屋顶总批）：按三角重心落格拆成多块，才能被距离剔除 */
function splitGeoByCell(g, m, cell, needUv) {
  const pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
  const idx = g.index ? g.index.array : null;
  const triN = Math.floor((idx ? idx.length : pa.count) / 3);
  _nm.getNormalMatrix(m);
  const buckets = new Map();
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), N = new THREE.Vector3();
  for (let t = 0; t < triN; t++) {
    const ia = idx ? idx[t * 3] : t * 3, ib = idx ? idx[t * 3 + 1] : t * 3 + 1, ic = idx ? idx[t * 3 + 2] : t * 3 + 2;
    P0.fromBufferAttribute(pa, ia).applyMatrix4(m); P1.fromBufferAttribute(pa, ib).applyMatrix4(m); P2.fromBufferAttribute(pa, ic).applyMatrix4(m);
    const mx = (P0.x + P1.x + P2.x) / 3, mz = (P0.z + P1.z + P2.z) / 3;
    const k = Math.floor(mx / cell) + '|' + Math.floor(mz / cell);
    let bk = buckets.get(k);
    if (!bk) { bk = { pos: [], nor: [], uv: [] }; buckets.set(k, bk); }
    const vs = [ia, ib, ic], ps = [P0, P1, P2];
    for (let j = 0; j < 3; j++) {
      bk.pos.push(ps[j].x, ps[j].y, ps[j].z);
      if (na) { N.fromBufferAttribute(na, vs[j]).applyMatrix3(_nm).normalize(); } else N.set(0, 1, 0);
      bk.nor.push(N.x, N.y, N.z);
      if (needUv && ua) bk.uv.push(ua.getX(vs[j]), ua.getY(vs[j]));
    }
  }
  const out = [];
  for (const [k, bk] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bk.pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bk.nor), 3));
    if (needUv && ua) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bk.uv), 2));
    out.push({ key: k, geo });
  }
  return out;
}
const IDENT4 = new THREE.Matrix4();

export class FastWorld {
  constructor(G) {
    this.G = G; this.engine = G.engine; this.scene = G.engine.scene;
    this._park = new THREE.Group(); this._park.name = 'charpark'; // 远处角色原模型停放处（不在场景图里）
    this.applied = false;
    this.batchRoot = new THREE.Group(); this.batchRoot.name = 'fastbatch'; this.batchRoot.matrixAutoUpdate = false;
    this.scene.add(this.batchRoot);
    this.cellEntries = [];       // cull entries（大网格）
    this.protEntries = [];       // 可破坏墙件等独立网格（自管剔除）
    this.small = [];             // 小物件组（自管剔除）
    this.chars = new Map();      // id → r（有替身的角色）
    this._proxyLib = new Map();  // lookKey → { body, leg }
    this._matL = new THREE.MeshLambertMaterial({ vertexColors: true });
    this._matB = new THREE.MeshBasicMaterial({ vertexColors: true });
    this._proxyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.frustum = new THREE.Frustum(); this._mvp = new THREE.Matrix4(); this._sph = new THREE.Sphere();
    this._frameN = 0;
    this.stats = { applied: false, removed: 0, buckets: 0, cells: 0, prot: 0, small: 0, charFull: 0, charLod: 0, charOff: 0, ms: 0, rebuilds: 0 };
    const q = this.engine.qualityKey;
    this.cfg = Object.assign({}, CFG[q] || CFG.high);
  }

  tune(o = {}) {
    Object.assign(this.cfg, o);
    const ds = (this.G.cull && this.G.cull.distScale) || 1;
    for (const e of this.cellEntries) e.dist = this.cfg.cellDist / ds;
    return this.cfg;
  }

  refresh() {   // 换画质档后重设默认参数
    const q = this.engine.qualityKey;
    this.cfg = Object.assign({}, CFG[q] || CFG.high);
    const ds = (this.G.cull && this.G.cull.distScale) || 1;
    for (const e of this.cellEntries) e.dist = this.cfg.cellDist / ds;
    if (this._batchRoot) this.batchRoot.visible = true;
  }

  /* ═══════════ 保护清单：被玩法引用的对象不参与静态合批 ═══════════ */
  _collectProtected() {
    const P = new Set(), seen = new Set(), m = this.G.map, sc = this.scene;
    const addTree = (o) => {
      if (!o || !o.isObject3D) return;
      if (o === sc || o.parent === sc) return;        // 顶层分组不整枝保护（避免把整座城都锁死）
      o.traverse((x) => { P.add(x); });
    };
    const scan = (v, d) => {
      if (!v || typeof v !== 'object' || d > 4 || seen.has(v)) return;
      seen.add(v);
      if (v.isObject3D) { addTree(v); return; }
      if (Array.isArray(v)) { const n = Math.min(v.length, 30000); for (let i = 0; i < n; i++) scan(v[i], d + 1); return; }
      if (v.isBufferGeometry || v.isMaterial) return;
      const ks = Object.keys(v);
      for (let i = 0; i < ks.length && i < 40; i++) {
        const k = ks[i];
        if (k === 'box' || k === 'colliders' || k === 'geometry' || k === 'material' || k === 'walls' || k === 'scene') continue;
        let c; try { c = v[k]; } catch (e) { continue; }
        if (c && typeof c === 'object' && (c.isObject3D || Array.isArray(c))) scan(c, d + 1);
      }
    };
    try {
      // 只保护「真的会动/会被玩法移除」的网格：动态道具、防空炮转动部分（炮架 pivot 子树）、可塌楼的上层整块
      for (const p of (m.dynamicProps || [])) if (p && p.mesh) addTree(p.mesh);
      for (const g of (m.aaGuns || [])) if (g && g.pivot) addTree(g.pivot);
      for (const p of (m.windowOpenings || [])) if (p && p.mesh) addTree(p.mesh);
      // v4.56：AI 车流（v4.55 起每帧移动）不参与静态合批，否则车模会被烘进静态块、只能停在初始位置
      try { if (m.traffic && m.traffic.cars) for (const c of m.traffic.cars) if (c && c.grp) addTree(c.grp); } catch (e) {}
      const bs = [].concat(m._blds || [], m.buildings || []);
      for (const b of bs) if (b && b.upperMesh) addTree(b.upperMesh);
    } catch (e) { /* 保护失败时宁可少合并 */ }
    return P;
  }

  _collectDynamic() {
    const dyn = new Set(), sc = this.scene, G = this.G;
    const add = (o) => { if (o && o.isObject3D && o.parent === sc) dyn.add(o); };
    const R = G.remote;
    if (R && R.players) for (const r of R.players.values()) add(r.group);
    for (const k of Object.keys(G)) {
      const s = G[k];
      if (!s || typeof s !== 'object' || s === G || s === this || s.isObject3D || s === this.batchRoot) continue;
      let keys; try { keys = Object.keys(s); } catch (e) { continue; }
      for (let i = 0; i < keys.length && i < 70; i++) {
        let v; try { v = s[keys[i]]; } catch (e) { continue; }
        if (!v || typeof v !== 'object') continue;
        if (v.isObject3D) { add(v); continue; }
        if (Array.isArray(v)) {
          if (v.length === 0 || v.length > 5000) continue;
          const e = v[0];
          if (e && typeof e === 'object') { add(e); add(e.group); add(e.mesh); add(e.obj); add(e.model); add(e.grp); add(e.root); add(e.g); add(e.vis); }
        } else if (!v.isMaterial && !v.isBufferGeometry && !v.isTexture) {
          add(v.group); add(v.mesh); add(v.obj); add(v.root); add(v.model); add(v.vis);
        }
      }
    }
    return dyn;
  }

  dbg() {
    try {
      const P = this._collectProtected();
      // 动态刚体道具（木箱 / 油桶 / 高柜…）原模型是多网格组（每个 ~25 个网格）→ 烘成 1 个顶点色网格（仍整组随物理移动）
      try { this._fuseGroups(((G.map && G.map.dynamicProps) || []).map((p) => p && p.mesh).filter(Boolean)); } catch (e) {}
      const roots = []; for (const c of this.scene.children) if (MERGE_ROOTS[c.name] === 1) roots.push(c.name + ':' + c.children.length);
      let vis = 0, meshes = 0, inst = 0, arr = 0, prot = 0, fm = 0, novisible = 0;
      const visit = (o) => { if (!o.visible) { vis++; return; } if (P.has(o)) { prot++; return; } if (o.isMesh) meshes++; if (o.isInstancedMesh) inst++; if (Array.isArray(o.material)) arr++; if (o.userData.__fm) fm++; const ch = o.children; for (let i = 0; i < ch.length; i++) visit(ch[i]); };
      for (const c of this.scene.children) if (MERGE_ROOTS[c.name] === 1) visit(c);
      const pr = []; for (const x of P) { if (!x.parent || !P.has(x.parent)) { let c = 0; try { x.traverse((y) => { if (y.isMesh) c++; }); } catch (e) {} pr.push((x.name || x.type || '?') + '*' + c); } } pr.sort((a, b) => +b.split('*')[1] - +a.split('*')[1]);
      return { protTop: pr.slice(0, 10), protN: pr.length, nP: P.size, roots, vis, meshes, inst, arr, prot, fm, mapVis: this.G.map.group.visible, mapPar: this.G.map.group.parent && this.G.map.group.parent.name, kids: this.scene.children.length, stats: { b: this.stats.buckets, r: this.stats.removed, s: this.stats.small } };
    } catch (e) { return String(e); }
  }
  /* 清掉上一轮合批结果，重新扫描（enterGame 阶段新建的静态物体也要并入合批） */
  rebuild() {
    let ok = false;
    try {
      const cull = this.G.cull;
      if (cull) for (const e of this.cellEntries) { try { cull.remove(e.obj); } catch (x) {} }
      for (const e of this.protEntries) { if (e.obj && e.obj.userData) { e.obj.userData.__fp = 0; e.obj.visible = true; } }
      for (const b of this._buckets) { if (b.mesh) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); if (b.mesh.geometry && b.mesh.geometry.dispose) b.mesh.geometry.dispose(); } }
      this.cellEntries.length = 0; this.protEntries.length = 0; this.small.length = 0; this._buckets.length = 0; this._pieceItems.length = 0;
      for (const c of this.scene.children) if (c === this.batchRoot) c.visible = true;
      this.applied = false;
      this.applyStatic();
      this.refresh();
      ok = true;
    } catch (e) { this.stats.rerr = String((e && e.stack) || e).slice(0, 300); }
    return ok;
  }

  /* 运行期新增的小物件组（如进入对局后才生成的产业楼）→ 登记到视距 + 视锥剔除 */
  addSmallGroup(g, big) {
    try {
      if (!g || !g.isObject3D || g.userData.__sm) return;
      g.userData.__sm = 1;
      const box = new THREE.Box3().setFromObject(g); if (box.isEmpty()) return;
      const c3 = box.getCenter(new THREE.Vector3()); const r = box.getSize(_v3).length() * 0.5 + 1;
      this.small.push({ g, cx: c3.x, cy: c3.y, cz: c3.z, r: Math.max(r, 1.5), want: 1, big: !!big });
    } catch (e) {}
  }

  /* 把一棵多网格对象的网格烘成 1 个顶点色网格（挂在根对象下，随根对象移动） */
  _fuseGroups(list) {
    for (const root of list) {
      if (!root || root.userData.__fused) continue;
      const meshes = []; root.traverse((x) => { if (x.isMesh && !x.isInstancedMesh && !x.isSkinnedMesh && x.geometry && x.geometry.attributes && x.geometry.attributes.position && x.geometry.attributes.normal) meshes.push(x); });
      if (meshes.length < 2) continue;
      root.updateWorldMatrix(true, true);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const items = [], tmp = new THREE.Matrix4();
      for (const m of meshes) {
        const mt = m.material; let col = [1, 1, 1];
        if (mt && mt.color && !Array.isArray(mt)) {
          const e = mt.emissive, ei = mt.emissiveIntensity === undefined ? 1 : mt.emissiveIntensity;
          col = [Math.min(1, mt.color.r + (e ? e.r * ei : 0)), Math.min(1, mt.color.g + (e ? e.g * ei : 0)), Math.min(1, mt.color.b + (e ? e.b * ei : 0))];
        }
        tmp.multiplyMatrices(inv, m.matrixWorld);
        items.push({ geo: m.geometry, m: tmp.clone(), col });
      }
      let geo; try { geo = mergeBucket(items, false); } catch (e) { continue; }
      for (const m of meshes) { if (m.parent) m.parent.remove(m); }
      const mm = new THREE.Mesh(geo, this._matL); mm.frustumCulled = true; root.add(mm); root.userData.__fused = 1;
    }
  }

  /* ═══════════ ① 静态合批 ═══════════ */
  applyStatic() {
    if (this.applied) return false;
    this.applied = true;
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    try {
      const scene = this.scene, G = this.G, cull = G.cull;
      scene.updateMatrixWorld(true);
      const cell = this.cfg.cell;
      const P = this._collectProtected();
      const roots = [];
      for (const c of scene.children) if (MERGE_ROOTS[c.name] === 1) roots.push(c);

      // 收集候选：叶子 Mesh、单个不透明材质、未被保护、未合并过
      const cands = [];
      const visit = (o) => {
        if (!o.visible) return;              // 整枝隐藏的（模式道具等）不动
        if (P.has(o)) return;
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && o.material && !Array.isArray(o.material) && o.children.length === 0) {
          if (!o.userData.__fm) cands.push(o);
          return;
        }
        const ch = o.children;
        for (let i = 0; i < ch.length; i++) visit(ch[i]);
      };
      for (const r of roots) visit(r);

      const freq = new Map();
      for (const o of cands) freq.set(o.material, (freq.get(o.material) || 0) + 1);

      const buckets = new Map();
      const removeList = [];
      // 可破坏件：mesh → 记录（碎掉后重烘所在格子）
      const pieceOf = new Map();
      try { for (const p of (G.map.destructibles || [])) if (p && p.mesh) pieceOf.set(p.mesh, p); } catch (e) {}
      this._pieceItems = []; this._buckets = [];
      const pushItem = (geo, mt, m, col, gx, gz, pc, isBasic, keep, needUv, flat) => {
        let key;
        if (flat) { key = keep ? (gx + '|' + gz + '|M' + mt.uuid) : (gx + '|' + gz + (isBasic ? '|B' : '|L')); }
        else { key = gx + '|' + gz + '|M' + mt.uuid; }
        let b = buckets.get(key);
        if (!b) { b = { key, keep: flat ? keep : mt, needUv, items: [] }; buckets.set(key, b); }
        const it = { geo, m, col, piece: pc, dead: false };
        b.items.push(it);
        if (pc) this._pieceItems.push({ it, b });
      };
      for (const o of cands) {
        const mt = o.material, g = o.geometry;
        if (!g.attributes || !g.attributes.position) continue;
        if (!(mt.isMeshBasicMaterial || mt.isMeshLambertMaterial || mt.isMeshStandardMaterial || mt.isMeshPhongMaterial)) continue;
        const isBasic = mt.isMeshBasicMaterial === true;
        const flat = !mt.map && !mt.alphaMap && !mt.emissiveMap && !mt.transparent && mt.alphaTest === 0 && mt.side === THREE.FrontSide && mt.depthWrite !== false && mt.opacity >= 0.999 && !mt.wireframe && mt.color;
        let gb = g.boundingBox; if (!gb) { g.computeBoundingBox(); gb = g.boundingBox; }
        const sx = (gb.max.x - gb.min.x) * Math.abs(o.matrixWorld.elements[0]) + (gb.max.z - gb.min.z) * Math.abs(o.matrixWorld.elements[8]);
        const sz = (gb.max.x - gb.min.x) * Math.abs(o.matrixWorld.elements[2]) + (gb.max.z - gb.min.z) * Math.abs(o.matrixWorld.elements[10]);
        const triN = (g.index ? g.index.count : g.attributes.position.count) / 3;
        _v3.set((gb.min.x + gb.max.x) * 0.5, (gb.min.y + gb.max.y) * 0.5, (gb.min.z + gb.max.z) * 0.5).applyMatrix4(o.matrixWorld);
        const pc = pieceOf.get(o) || null;
        const keep = flat && isBasic && (freq.get(mt) || 0) >= 20 ? mt : null;
        let needUv = false, col = null;
        if (!flat) {
          if (mt.map && !g.attributes.uv) continue;
          needUv = !!mt.map;
        } else if (!keep) {
          const e = mt.emissive, ei = mt.emissiveIntensity === undefined ? 1 : mt.emissiveIntensity;
          col = [Math.min(1, mt.color.r + (e ? e.r * ei : 0)), Math.min(1, mt.color.g + (e ? e.g * ei : 0)), Math.min(1, mt.color.b + (e ? e.b * ei : 0))];
        }
        const big = (sx > cell * 1.6 || sz > cell * 1.6) && triN > 1200;
        if (big) {
          // 跨格的超大地图级合批网格 → 按三角重心拆块落格（pc 不参与拆分）
          try {
            const parts = splitGeoByCell(g, o.matrixWorld, cell, needUv);
            for (const pt of parts) {
              const kk = pt.key.split('|');
              pushItem(pt.geo, mt, IDENT4, col, +kk[0], +kk[1], null, isBasic, keep, needUv, flat);
            }
          } catch (e) { continue; }
        } else {
          const gx = Math.floor(_v3.x / cell), gz = Math.floor(_v3.z / cell);
          pushItem(g, mt, o.matrixWorld.clone(), col, gx, gz, pc, isBasic, keep, needUv, flat);
        }
        removeList.push(o);
      }

      try {
        const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
        this.stats.topB = [...buckets.values()].map((b) => { let t = 0; const gt = {}; for (const it of b.items) { t += tri(it.geo); gt[it.geo.type] = (gt[it.geo.type] || 0) + 1; } return [b.key, Math.round(t), b.items.length, gt]; }).sort((a, b) => b[1] - a[1]).slice(0, 6);
      } catch (e) {}
      // 合并 → 生成大网格
      let nb = 0, nc = 0;
      this._buckets = [];
      for (const [key, b] of buckets) {
        if (!b.items.length) continue;
        let geo;
        try { geo = mergeBucket(b.items, b.needUv); } catch (e) { continue; }
        const mat = b.keep || (key.endsWith('|B') ? this._matB : this._matL);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'fb:' + key;
        const c = geo.boundingSphere.center;
        const cx = c.x, cy = c.y, cz = c.z;
        geo.translate(-cx, -cy, -cz);
        geo.boundingSphere.center.set(0, 0, 0);
        mesh.position.set(cx, cy, cz);
        mesh.updateMatrix();
        mesh.matrixAutoUpdate = false;
        mesh.userData.__fb = 1;
        this.batchRoot.add(mesh);
        const r = geo.boundingSphere.radius + 2;
        if (cull) { const e = cull.add(mesh, { r, dist: this.cfg.cellDist / (cull.distScale || 1) }); e.want = this.cfg.cellDist; this.cellEntries.push(e); b.mesh = mesh; b.entry = e; b.key = key; this._buckets.push(b); }
        nb++; nc++;
      }
      // 移除原网格（从场景图摘掉，遍历/矩阵更新的开销一并消失）
      let removed = 0;
      for (const o of removeList) { o.userData.__fm = 1; if (o.parent) { o.removeFromParent(); removed++; } }
      this.stats.removed = removed; this.stats.buckets = nb; this.stats.cells = nc;

      this.stats.prot = 0;

      // 可破坏墙件 / 玻璃框等独立网格 → 视距剔除（不合并，碎了照常消失）
      let np = 0;
      const protSet = new Set();
      const addProt = (o) => {
        if (!o || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
        if (protSet.has(o) || o.userData.__fp) return;
        const g = o.geometry; if (!g || !g.attributes || !g.attributes.position) return;
        const p = _v3.setFromMatrixPosition(o.matrixWorld);
        let r = 1;
        if (!g.boundingSphere) g.computeBoundingSphere();
        if (g.boundingSphere) r = g.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) + 0.5;
        protSet.add(o); o.userData.__fp = 1;
        this.protEntries.push({ obj: o, cx: p.x, cy: p.y, cz: p.z, r, want: this.cfg.protDist });
        np++;
      };
      const addProtTree = (o) => { if (!o) return; if (o.isMesh) addProt(o); else o.traverse((x) => { if (x.isMesh && !x.isInstancedMesh) addProt(x); }); };
      if (G.map && G.map._blds) for (const b of G.map._blds) { if (b && b.upperMesh) addProtTree(b.upperMesh); }
      for (const b of (G.map && G.map.buildings) || []) if (b && b.upperMesh) addProtTree(b.upperMesh);
      this.stats.prot = np;

      // 小物件组（街头道具 / 容器 / 小摊…）：自管视距 + 视锥剔除
      const dyn = this._collectDynamic();
      const box = new THREE.Box3(), c3 = new THREE.Vector3();
      let ns = 0;
      const NAMED_OK = { terrorIndustry: 1, 'glb-models': 1, policeDispatch: 1 };
      for (const c of scene.children) {
        if (c === this.batchRoot || MERGE_ROOTS[c.name] || (dyn.has(c) && c.name !== 'terrorIndustry')) continue;
        if (c.name && !NAMED_OK[c.name]) continue;
        if (!c.visible) continue;
        // 产业据点：8 栋楼散布全城 → 按单栋楼分别登记剔除（整组一个包围球会让全城 8 栋都常驻可见）
        if (c.name === 'terrorIndustry') {
          for (const ch of c.children) {
            if (!ch.visible) continue;
            let nn = 0; ch.traverse((o) => { if (o.isMesh) nn++; }); if (!nn) continue;
            box.setFromObject(ch); if (box.isEmpty()) continue;
            box.getCenter(c3); const rr = box.getSize(_v3).length() * 0.5 + 1;
            this.small.push({ g: ch, cx: c3.x, cy: c3.y, cz: c3.z, r: Math.max(rr, 1.5), want: 1, big: true });
            ns++;
          }
          continue;
        }
        let n = 0; c.traverse((o) => { if (o.isMesh) n++; });
        if (n === 0 || (!c.name && n > 150) || n > 600) continue;
        box.setFromObject(c); if (box.isEmpty()) continue;
        box.getCenter(c3); const r = box.getSize(_v3).length() * 0.5 + 1;
        this.small.push({ g: c, cx: c3.x, cy: c3.y, cz: c3.z, r: Math.max(r, 1.5), want: c.name === 'terrorIndustry' ? 1 : this.cfg.smallDist, big: c.name === 'terrorIndustry' });
        ns++;
      }
      this.stats.small = ns;
      this.stats.tris = 0;
    } catch (e) {
      this.stats.err = String((e && e.stack) || e).slice(0, 400);
      try { console.warn('[fastworld] 静态合批失败（已跳过）', e); } catch (e2) {}
    }
    this.stats.applied = true;
    this.stats.ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    return true;
  }
  _inMap(o) { let p = o.parent; while (p) { if (p.name === 'map') return true; p = p.parent; } return false; }

  /* 可破坏件碎掉 → 重烘所在格子（其余墙件保持原样） */
  _rebuildBucket(b) {
    const alive = b.items.filter((it) => !it.dead);
    if (!alive.length) { if (b.mesh) b.mesh.visible = false; return; }
    let geo;
    try { geo = mergeBucket(alive, b.needUv); } catch (e) { return; }
    const c = geo.boundingSphere.center; const cx = c.x, cy = c.y, cz = c.z;
    geo.translate(-cx, -cy, -cz); geo.boundingSphere.center.set(0, 0, 0);
    if (b.mesh.geometry && b.mesh.geometry.dispose) b.mesh.geometry.dispose();
    b.mesh.geometry = geo;
    b.mesh.position.set(cx, cy, cz); b.mesh.updateMatrix();
    if (b.entry) { b.entry.cx = cx; b.entry.cy = cy; b.entry.cz = cz; b.entry.r = geo.boundingSphere.radius + 2; }
  }
  _checkPieces() {
    const pis = this._pieceItems; if (!pis || !pis.length) return;
    let dirty = null;
    for (let i = 0; i < pis.length; i++) {
      const pi = pis[i], it = pi.it;
      if (it.dead) continue;
      const p = it.piece;
      if (p && (p.destroyed === true || p.mesh === null)) { it.dead = true; (dirty || (dirty = new Set())).add(pi.b); }
    }
    if (!dirty) return;
    for (const b of dirty) this._rebuildBucket(b);
    this._pieceItems = pis.filter((pi) => !pi.it.dead);
    this.stats.rebuilds = (this.stats.rebuilds || 0) + dirty.size;
  }

  /* ═══════════ ② 角色 LOD 替身 ═══════════ */
  _makeProxy(styleKey, r) {
    const h = hashN(styleKey);
    const npc = !!r.npc, cop = !!r.cop, team = (r.info && r.info.team) || 'T';
    const SKIN = [0xe2b08c, 0xd09a74, 0xc08a62, 0xa97450, 0x8e6044];
    const HAIR = [0x1a1512, 0x241a12, 0x3a2a1c, 0x121212, 0x55504a];
    const SHIRT = [0x3d5a86, 0x8a3c3c, 0x4f7a52, 0xa8843c, 0x6a4a7c, 0x2f6f70, 0x9a5a2a, 0x585e6a, 0x7a6a5a, 0x35617a];
    const PANT = [0x23262e, 0x2c3440, 0x3a3228, 0x1e2226, 0x2e2a35];
    let shirt, pant, skin, hair, hat = 0;
    if (cop) { shirt = 0x27324a; pant = 0x1b2030; skin = SKIN[h % SKIN.length]; hair = 0x1c2028; hat = 1; }
    else if (team === 'CT' && !npc) { shirt = 0x2b3850; pant = 0x1d2330; skin = SKIN[h % SKIN.length]; hair = 0x20242c; hat = 1; }
    else if (team === 'T' && !npc) { shirt = 0x6a5a3e; pant = 0x37352a; skin = SKIN[h % SKIN.length]; hair = HAIR[h % HAIR.length]; hat = h % 3 === 0 ? 0 : 1; }
    else { shirt = SHIRT[h % SHIRT.length]; pant = PANT[(h >> 3) % PANT.length]; skin = SKIN[(h >> 5) % SKIN.length]; hair = HAIR[(h >> 7) % HAIR.length]; hat = 0; }
    const cShirt = colArr(shirt), cPant = colArr(pant), cSkin = colArr(skin), cHair = colArr(hair), cDark = colArr(0x15161a), cShoe = colArr(0x1a1a1e), cVest = colArr(0x3c3324);
    const body = [], leg = [];
    const put = (arr, geo, x, y, z, col, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      _e.set(rx, ry, rz); _q.setFromEuler(_e); _s3.set(sx, sy, sz);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, _s3);
      arr.push({ geo, m, col });
    };
    const B = (w, h2, d) => new THREE.BoxGeometry(w, h2, d);
    // 躯干 / 肩 / 颈
    put(body, B(0.30, 0.21, 0.20), 0, 0.93, 0, cPant);
    put(body, B(0.35, 0.50, 0.21), 0, 1.23, 0, cShirt);
    put(body, B(0.43, 0.13, 0.20), 0, 1.42, 0, cShirt);
    put(body, B(0.10, 0.09, 0.10), 0, 1.505, 0, cSkin);
    // 头 + 发型 / 头盔
    put(body, new THREE.SphereGeometry(0.108, 8, 6), 0, 1.625, 0, cSkin, 0, 0, 0, 0.94, 1.12, 0.98);
    if (hat) put(body, new THREE.SphereGeometry(0.115, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 1.635, 0.008, cHair, 0, 0, 0, 1, 1.02, 1.04);
    else put(body, new THREE.SphereGeometry(0.113, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 1.648, 0.012, cHair, 0, 0, 0, 0.98, 0.95, 1.02);
    // 胸挂（T）/ 反光背心（CT）
    if (team === 'T' && !npc) put(body, B(0.33, 0.30, 0.235), 0, 1.27, 0, cVest);
    else if (team === 'CT' && !npc) put(body, B(0.36, 0.32, 0.225), 0, 1.27, 0, cDark);
    // 手臂 + 手
    for (const s of [-1, 1]) {
      put(body, B(0.095, 0.56, 0.115), s * 0.243, 1.185, 0, cShirt, 0, 0, s * -0.06);
      put(body, B(0.075, 0.095, 0.085), s * 0.262, 0.895, 0, cSkin);
    }
    // 腿（几何以髋关节为原点，向下为负）—— 两条腿独立网格 → 保留摆腿
    put(leg, B(0.135, 0.78, 0.16), 0, -0.39, 0, cPant);
    put(leg, B(0.14, 0.095, 0.255), 0, -0.795, -0.045, cShoe);
    const gb = mergeBucket(body, false), gl = mergeBucket(leg, false);
    // 远处替身：躯干 + 双腿烘成 1 个网格（1 次 draw call；双腿带一点跨步姿态）
    let gf = gb;
    try {
      const ml = new THREE.Matrix4().makeRotationZ(0.14); ml.setPosition(-0.092, 0.86, 0.025);
      const mr = new THREE.Matrix4().makeRotationZ(-0.14); mr.setPosition(0.092, 0.86, -0.025);
      gf = mergeBucket([{ geo: gb, m: IDENT4, col: [1, 1, 1] }, { geo: gl, m: ml, col: [1, 1, 1] }, { geo: gl, m: mr, col: [1, 1, 1] }], false);
    } catch (e) {}
    const lib = { body: gb, leg: gl, full: gf };
    return lib;
  }
  _proxy(r) {
    const styleKey = (r.variant || r.npcStyle || (r.info && r.info.team) || 'T') + '|' + (r.cop ? 'cop' : '') + (r.npc ? 'n' : '');
    let lib = this._proxyLib.get(styleKey);
    if (!lib) { lib = this._makeProxy(styleKey, r); this._proxyLib.set(styleKey, lib); }
    const g = new THREE.Group(); g.name = 'lodchar';
    const body = new THREE.Mesh(lib.full || lib.body, this._proxyMat); g.add(body);
    let legL = null, legR = null;
    if (!lib.full) { legL = new THREE.Mesh(lib.leg, this._proxyMat); legL.position.set(-0.092, 0.86, 0); g.add(legL); legR = new THREE.Mesh(lib.leg, this._proxyMat); legR.position.set(0.092, 0.86, 0); g.add(legR); legL.frustumCulled = false; legR.frustumCulled = false; }
    // 替身共享几何 → 不参与剔除系统的整体显隐，由本类管理
    body.frustumCulled = false;
    g.visible = false;
    this.scene.add(g);
    return { g, legL, legR };
  }

  /* ═══════════ 每帧 ═══════════ */
  frame(dt) { try { this._frame(dt); } catch (e) { if (!this._err) { this._err = 1; try { console.warn('[fastworld] frame error', e); } catch (e2) {} } } }
  _frame(dt) {
    if (!this.applied) this.applyStatic();
    const G = this.G, cam = this.engine.camera; if (!cam) return;
    const cp = cam.position;
    this._frameN++;
    // —— 角色 LOD ——
    const R = G.remote;
    if (R && R.players) {
      const ne = this.cfg.charNear * this.cfg.charNear, fa = this.cfg.charFar * this.cfg.charFar;
      let nf = 0, nl = 0, no = 0;
      for (const r of R.players.values()) {
        const rg = r.group; if (!rg) continue;
        let l = r._fastLod;
        if (!l) { l = this._proxy(r); r._fastLod = l; this.chars.set(r.id, r); }
        const base = rg.visible && !r.inVehicle && r.alive !== false;
        const dx = r.x - cp.x, dz = r.z - cp.z, d2 = dx * dx + dz * dz;
        // 远处角色：原模型整棵子树移出场景（scene.updateMatrixWorld 不再遍历几百个子网格），只留 3 网格替身
        const park = () => { if (rg.parent !== this._park) { if (!r._fastHome) r._fastHome = rg.parent; if (rg.parent) rg.parent.remove(rg); this._park.add(rg); rg.visible = false; } };
        const unpark = () => { if (rg.parent === this._park) { (r._fastHome || R.root || this.scene).add(rg); } };
        if (base && d2 <= ne) { unpark(); l.g.visible = false; nf++; }
        else if (base && d2 <= fa) {
          park(); l.g.visible = true; nl++;
          l.g.position.set(r.x, r.y, r.z); l.g.rotation.y = r.yaw;
          const bs = r.bodyScale || 1, hs = r.heightScale || 1, cr = (r.flags & 1) ? 0.86 : 1;
          l.g.scale.set(bs, bs * hs * cr, bs);
          if (l.legL && r.legL) { l.legL.rotation.x = r.legL.rotation.x; l.legR.rotation.x = r.legR.rotation.x; }
        } else {
          if (base) { park(); no++; }
          l.g.visible = false;
        }
      }
      this.stats.charFull = nf; this.stats.charLod = nl; this.stats.charOff = no;
      if (this._frameN % 180 === 0) {
        for (const [id, r] of this.chars) {
          if (R.players.get(id) !== r) { if (r._fastLod) { this.scene.remove(r._fastLod.g); delete r._fastLod; } if (r.group && r.group.parent === this._park) this._park.remove(r.group); this.chars.delete(id); }
        }
      }
    }
    if (this._frameN % 24 === 0) this._checkPieces();
    // 动态道具延迟出现（对局中途刷新木箱/油桶）→ 每 45 帧补一次烘合（幂等）
    if (this._frameN % 45 === 0 && G.map && G.map.dynamicProps) {
      try { let need = false; for (const p of G.map.dynamicProps) if (p && p.mesh && !p.mesh.userData.__fused) { need = true; break; } if (need) this._fuseGroups(G.map.dynamicProps.map((p) => p && p.mesh).filter(Boolean)); } catch (e) {}
    }
    // —— 视锥（自己算一份，给可破坏件 / 小物件组用）——
    cam.updateMatrixWorld();
    this._mvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this._mvp);
    const fr = this.frustum, sph = this._sph;
    // —— 可破坏墙件等独立网格 ——
    const pe = this.protEntries;
    if (pe.length) {
      const lim0 = this.cfg.protDist;
      for (let i = 0; i < pe.length; i++) {
        const e = pe[i];
        if (e.dead) continue;
        if (e.obj.parent === null) { e.obj.visible = false; continue; }
        const dx = e.cx - cp.x, dy = e.cy - cp.y, dz = e.cz - cp.z, lim = lim0 + (e.r > 10 ? 10 : e.r);
        let vis = dx * dx + dy * dy + dz * dz < lim * lim;
        if (vis) { sph.center.set(e.cx, e.cy, e.cz); sph.radius = e.r; vis = fr.intersectsSphere(sph); }
        if (e.obj.visible !== vis) e.obj.visible = vis;
      }
    }
    // —— 小物件组 ——
    const sm = this.small;
    if (sm.length) {
      const lim0 = this.cfg.smallDist, limBig = Math.max(this.cfg.smallDist * 2.2, 46);   // v4.66：大件（T 产业楼含 50m 信标光柱，包围球中心高）CPU 档保底 46m 视距，避免贴脸时整栋被剔除
      for (let i = 0; i < sm.length; i++) {
        const e = sm[i];
        if (e.g.parent === null) { e.dead = true; continue; }
        const dx = e.cx - cp.x, dy = e.cy - cp.y, dz = e.cz - cp.z, lim = (e.big ? limBig : lim0) + (e.r > 8 ? 8 : e.r);
        let vis = dx * dx + dy * dy + dz * dz < lim * lim;
        if (vis) { sph.center.set(e.cx, e.cy, e.cz); sph.radius = e.r; vis = fr.intersectsSphere(sph); }
        if (e.g.visible !== vis) e.g.visible = vis;
      }
    }
  }

  /* ═══════════ 诊断：还剩谁在画（按顶级分组）═══════════ */
  diag() {
    const out = [];
    for (const c of this.scene.children) {
      if (!c.visible) continue;
      let n = 0;
      c.traverseVisible((o) => { if (o.isMesh) n++; });
      if (n > 0) out.push([c.name || (c.userData && c.userData.tint) || '(none)', n]);
    }
    out.sort((a, b) => b[1] - a[1]);
    return { top: out.slice(0, 12), stats: this.stats, cfg: this.cfg };
  }
}
