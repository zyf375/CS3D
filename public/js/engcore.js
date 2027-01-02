// ══════════════════════════════════════════════════════════════════════════════
// CS3D v4.72 · engcore.js —— 统一物理 / 渲染引擎管理层（Engine Core）
//   ① 统一静态碰撞登记：开局审计 map.colliders —— 被更大静态盒完全包含的冗余盒不再注册 Rapier（标记 _ecSkip），
//      统一按材质给出摩擦 / 弹性（EC_STATIC_MAT → physics._ecMat），统计注册量 / 跳过量
//   ② 统一物理步进：main.js 的 physics.update 改为 ecore.stepPhysics(dt) —— 计时 + 自适应求解预算
//      （步进 EMA 偏高 → 求解迭代 4→3→2、CCD 子步 2→1；回落后逐级恢复），碎屑 / 弹壳上限随画质档位统一设置
//   ③ 统一灯光预算：登记场景里的静态点光 / 聚光（强度 > 0 且初始可见），每 0.3s 只点亮离镜头最近的 K 盏
//      （cpu 档交给 cpufast / low 4 / medium 7 / high 11 / ultra 15），带滞回防抖，其余 visible=false —— GPU 下 70 盏点光 →
//      11 盏，PBR 每个片元少遍历 60 盏灯；动态灯光（枪口焰 / 燃烧 / 车灯 / 室内灯池，初始强度 0）不纳入管理
//   ④ 统一渲染帧：main.js 的 engine.render() 改为 ecore.render() —— 汇总 draw call / 三角面 / 程序数 / 纹理数与灯光统计
//   ⑤ 统一贴图 / 材质缓存：ecTex(key, w, h, draw, opts) / ecMat(key, make) —— RoadPro 等新模块复用，避免重复上传显存
//   ⑥ 画质切换统一入口：ecore.setQuality(k)（由 applyRender 调用）→ 物理预算 / 灯光预算 / 求解预算一起切换
//   F10 渲染面板新增一行 ecore.text()；G.ecore.info() 供无头测试 / 诊断读取
// ══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

export const EC_INFO = { name: '统一物理渲染引擎', en: 'UNIFIED PHYSICS & RENDER CORE', version: '4.72' };

/* 静态碰撞材质物理表（friction / restitution）—— physics.addStaticBox 统一读取 */
export const EC_STATIC_MAT = {
  concrete: { f: 0.84, r: 0.03 }, brick: { f: 0.86, r: 0.03 }, metal: { f: 0.58, r: 0.10 }, container: { f: 0.62, r: 0.08 },
  wood: { f: 0.74, r: 0.05 }, sand: { f: 0.95, r: 0.01 }, rock: { f: 0.92, r: 0.06 }, stone: { f: 0.88, r: 0.05 },
  glass: { f: 0.38, r: 0.12 }, ground: { f: 1.00, r: 0.00 }, dirt: { f: 0.93, r: 0.02 }, asphalt: { f: 0.90, r: 0.02 },
  default: { f: 0.80, r: 0.05 },
};
/* 各画质档的预算 */
export const EC_LIGHT_BUDGET = { cpu: 0, low: 4, medium: 7, high: 11, ultra: 15 };
export const EC_PHYS_BUDGET = {
  cpu: { debris: 70, casing: 20 }, low: { debris: 90, casing: 28 }, medium: { debris: 130, casing: 38 },
  high: { debris: 170, casing: 48 }, ultra: { debris: 210, casing: 60 },
};
export const EC_SOLVER = { min: 2, def: 4, ccdDef: 2, ccdMin: 1 };

/* ───────────── 统一贴图 / 材质缓存（独立于 EngineCore 实例，RoadPro 等开局阶段即可使用） ───────────── */
const _texCache = new Map();
const _matCache = new Map();
export const ecCacheStats = { tex: 0, mat: 0, texBytes: 0 };
export function ecTex(key, w, h, draw, opts = {}) {
  if (_texCache.has(key)) return _texCache.get(key);
  let cv = null;
  try { cv = document.createElement('canvas'); } catch (e) { return null; }
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (draw) { try { draw(ctx, w, h); } catch (e) { console.warn('[ecore] tex draw', key, e && e.message); } }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.rep) t.repeat.set(opts.rep[0], opts.rep[1]);
  t.anisotropy = opts.aniso || 4;
  t.name = 'ec:' + key;
  if (opts.nearest) { t.magFilter = THREE.NearestFilter; }
  _texCache.set(key, t); ecCacheStats.tex++; ecCacheStats.texBytes += w * h * 4;
  return t;
}
export function ecMat(key, make) {
  if (_matCache.has(key)) return _matCache.get(key);
  const m = make();
  m.name = 'ec:' + key; if (m.userData) m.userData.ecKey = key;
  _matCache.set(key, m); ecCacheStats.mat++;
  return m;
}
/** 释放本模块缓存的贴图 / 材质（切换地图重载时才调用；当前流程为整页重载，一般无需调用） */
export function ecDisposeCache() {
  for (const t of _texCache.values()) { try { t.dispose(); } catch (e) {} }
  for (const m of _matCache.values()) { try { m.dispose(); } catch (e) {} }
  _texCache.clear(); _matCache.clear(); ecCacheStats.tex = 0; ecCacheStats.mat = 0; ecCacheStats.texBytes = 0;
}

const _boxTmp = new THREE.Box3();

export class EngineCore {
  constructor(G) {
    this.G = G;
    this.engine = G.engine; this.scene = this.engine.scene; this.camera = this.engine.camera; this.renderer = this.engine.renderer;
    this.quality = G.quality || 'high';
    this.phys = { audited: 0, skipped: 0, byMat: {}, eligible: 0, registered: 0, ramps: 0, cyls: 0, props: 0, ready: false };
    this.lights = { all: [], active: new Set(), budget: EC_LIGHT_BUDGET.high, managed: false, on: 0, lastScan: 0, lastPick: 0 };
    this.stats = { frames: 0, calls: 0, tris: 0, points: 0, programs: 0, geometries: 0, textures: 0, renderMs: 0, physicsSteps: 0, solver: EC_SOLVER.def, ccd: EC_SOLVER.ccdDef, solverChanges: 0, shadowFrames: 0 };
    this._pickT = 0; this._scanT = 0; this._emaT = 0; this._v = new THREE.Vector3();
  }

  /* ══════════════ ① 统一静态碰撞登记 + 物理初始化 ══════════════ */
  async initPhysics(physics) {
    const map = this.G.map;
    this.auditColliders(map);
    physics._ecMat = EC_STATIC_MAT;      // physics.addStaticBox 统一按材质取摩擦 / 弹性
    await physics.init(this.scene, map);
    const st = physics.stats ? physics.stats() : null;
    this.phys.registered = st ? st.colliders : 0; this.phys.ramps = (map.rampCols || []).length; this.phys.cyls = (map.cylCols || []).length; this.phys.props = (map.dynamicProps || []).length;
    this.phys.ready = true;
    this.applyPhysBudget(this.quality);
    return physics;
  }

  /* 审计静态碰撞盒：被更大静态盒完全包含的冗余盒标记 _ecSkip（Rapier 不再注册；碰撞几何完全等价） */
  auditColliders(map) {
    const cols = (map && map.colliders) || [];
    const CELL = 8, n = cols.length;
    const grid = new Map();
    const keyOf = (ix, iz) => ix * 100003 + iz;
    const skippable = (c) => c && !c.dyn && !c.invalid && !(c.hp > 0) && !c.destructible && !c.noRapier && !c._rcol && !c._ecSkip && !c.keepPhysics;
    const push = (c, i) => {
      if (!skippable(c)) return;
      const ix0 = Math.floor(c.minX / CELL), ix1 = Math.floor(c.maxX / CELL), iz0 = Math.floor(c.minZ / CELL), iz1 = Math.floor(c.maxZ / CELL);
      if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > 64) return;      // 超大地面板不参与索引（不会被包含，也不做容器）
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const k = keyOf(ix, iz); let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(i);
      }
    };
    let audited = 0;
    for (let i = 0; i < n; i++) { const c = cols[i]; if (skippable(c)) { audited++; push(c, i); } }
    const vol = (c) => Math.max(0, c.maxX - c.minX) * Math.max(0, c.maxY - c.minY) * Math.max(0, c.maxZ - c.minZ);
    let skipped = 0; const byMat = {};
    const E = 1e-4;
    for (let i = 0; i < n; i++) {
      const c = cols[i]; if (!skippable(c)) continue;
      const v = vol(c); if (!(v > 0)) continue;
      const ix0 = Math.floor(c.minX / CELL), ix1 = Math.floor(c.maxX / CELL), iz0 = Math.floor(c.minZ / CELL), iz1 = Math.floor(c.maxZ / CELL);
      const tried = new Set();
      outer: for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const list = grid.get(keyOf(ix, iz)); if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const oi = list[j]; if (tried.has(oi)) continue; tried.add(oi);
          const o = cols[oi]; if (o === c || !skippable(o)) continue;
          if (o.maxX - o.minX < c.maxX - c.minX - E || o.maxZ - o.minZ < c.maxZ - c.minZ - E) continue;
          if (c.minX >= o.minX - E && c.maxX <= o.maxX + E && c.minZ >= o.minZ - E && c.maxZ <= o.maxZ + E && c.minY >= o.minY - E && c.maxY <= o.maxY + E && vol(o) > v + 1e-6) {
            c._ecSkip = 1; skipped++; const m = c.mat || 'default'; byMat[m] = (byMat[m] || 0) + 1; break outer;
          }
        }
      }
    }
    this.phys.audited = audited; this.phys.skipped = skipped; this.phys.byMat = byMat; this.phys.eligible = audited - skipped;
    return this.phys;
  }

  applyPhysBudget(k) {
    const b = EC_PHYS_BUDGET[k] || EC_PHYS_BUDGET.high;
    const ph = this.G.physics;
    if (ph) {
      if (!ph._ecBaseCap) ph._ecBaseCap = { debris: ph._debrisCap || 140, casing: ph._casingCap || 40 };
      ph._debrisCap = b.debris; ph._casingCap = b.casing;
    }
  }

  /* ══════════════ ② 统一物理步进（计时 + 自适应求解预算） ══════════════ */
  stepPhysics(dt) {
    const ph = this.G.physics; if (!ph || !ph.ready) return;
    const t0 = performance.now();
    ph.update(dt);
    const ms = performance.now() - t0;
    this.stats.physicsSteps++;
    this._emaT += dt;
    if (this._emaT > 1.2) {
      this._emaT = 0;
      const ema = ph._emaMs || 0, w = ph.world;
      let s = this.stats.solver, ccd = this.stats.ccd;
      if (ema > 6.5 && s > EC_SOLVER.min) { s--; }
      else if (ema < 3.2 && s < EC_SOLVER.def) { s++; }
      ccd = s <= 2 ? EC_SOLVER.ccdMin : EC_SOLVER.ccdDef;
      if (s !== this.stats.solver || ccd !== this.stats.ccd) {
        this.stats.solver = s; this.stats.ccd = ccd; this.stats.solverChanges++;
        try { if (w) { w.numSolverIterations = s; w.maxCcdSubsteps = ccd; } } catch (e) {}
        try { ph.solverIters = s; ph._maxCcd = ccd; } catch (e) {}
      }
    }
  }

  /* ══════════════ ③ 统一灯光预算 ══════════════ */
  attachSystems() {
    this.setQuality(this.G.quality || this.quality);
    this._scanLights(true);
    if (this.lights.managed) this._pickLights(true);
  }
  /* 登记静态灯光：遍历整棵场景树（不因 cpufast / 预算临时隐藏而漏登记；动态灯以 ecDyn 标记排除） */
  _scanLights(force) {
    const now = performance.now();
    if (!force && now - this.lights.lastScan < 8000) return;
    this.lights.lastScan = now;
    const ls = this.lights;
    if (!ls.known) ls.known = new Set();
    const walk = (o) => {
      if ((o.isPointLight || o.isSpotLight) && o.intensity > 0 && !(o.userData && o.userData.ecDyn)) {
        if (o.userData.ecBaseInt === undefined) o.userData.ecBaseInt = o.intensity;
        ls.known.add(o);
      }
      const ch = o.children; for (let i = 0; i < ch.length; i++) walk(ch[i]);
    };
    const sc = this.scene.children; for (let i = 0; i < sc.length; i++) walk(sc[i]);
    ls.all = Array.from(ls.known);
  }
  _pickLights(force) {
    const ls = this.lights; if (!ls.managed) return;
    const now = performance.now();
    if (!force && now - ls.lastPick < 300) return;
    ls.lastPick = now;
    const all = ls.all, n = all.length, K = Math.max(0, ls.budget | 0);
    if (!n) { ls.on = 0; ls.active.clear(); return; }
    const cp = this.camera.position; const arr = [];
    for (let i = 0; i < n; i++) { const l = all[i]; l.getWorldPosition(this._v); arr.push({ l, d: this._v.distanceToSquared(cp) }); }
    arr.sort((a, b) => a.d - b.d);
    const sel = new Set();
    const kk = Math.min(K, n);
    for (let i = 0; i < kk; i++) sel.add(arr[i].l);
    if (!force && ls.active.size) {
      // 滞回：原点亮中排在第 kk..kk+5 的灯若距镜头不超过最远入选灯的 1.3 倍，则保留它、换掉最新入选的那盏
      const farD = kk > 0 ? arr[kk - 1].d : 0;
      let added = null;
      for (let i = kk - 1; i >= 0; i--) { if (!ls.active.has(arr[i].l)) { added = arr[i]; break; } }
      if (added) {
        for (let i = kk; i < Math.min(n, kk + 6); i++) {
          if (ls.active.has(arr[i].l) && arr[i].d <= farD * 1.3) { sel.delete(added.l); sel.add(arr[i].l); break; }
        }
      }
    }
    ls.active = sel; ls.on = sel.size;
    for (let i = 0; i < n; i++) { const l = all[i]; const want = sel.has(l); if (l.visible !== want) l.visible = want; }
  }
  _restoreLights() {
    const all = this.lights.all; for (let i = 0; i < all.length; i++) { const l = all[i]; try { l.visible = true; } catch (e) {} }
    this.lights.active.clear(); this.lights.on = 0;
  }

  /* ══════════════ ④ 统一渲染帧 ══════════════ */
  render() {
    const t0 = performance.now();
    this.engine.render();
    this.stats.frames++;
    const inf = this.renderer.info;
    if (inf) {
      this.stats.calls = inf.render.calls; this.stats.tris = inf.render.triangles; this.stats.points = inf.render.points;
      this.stats.programs = inf.programs ? inf.programs.length : 0;
      this.stats.geometries = inf.memory ? inf.memory.geometries : 0; this.stats.textures = inf.memory ? inf.memory.textures : 0;
    }
    this.stats.renderMs = this.stats.renderMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  /* ══════════════ 每帧维护（由 main.frame 调用；轻量） ══════════════ */
  frame(now, dt) {
    if (this.lights.managed) {
      if (now - this.lights.lastPick > 300) { this._scanLights(false); this._pickLights(false); }
    }
  }

  /* ══════════════ ⑥ 画质切换统一入口 ══════════════ */
  setQuality(k) {
    k = k || this.quality; this.quality = k;
    this.applyPhysBudget(k);
    const lim = (k === 'cpu') ? EC_LIGHT_BUDGET.cpu : (EC_LIGHT_BUDGET[k] || EC_LIGHT_BUDGET.high);
    const ls = this.lights;
    if (k === 'cpu') {
      if (ls.managed) { ls.managed = false; this._restoreLights(); }   // CPU 档：交回 cpufast.limitLights 统一限流（自己保留登记表）
      try { const c = this.G.cpu; if (c && c.on && c.limitLights) { c.scan(); c._scanN = c._frameN || 0; c.limitLights(); } } catch (e) {}   // 恢复后立刻让 cpufast 重新限流到 1 盏
    } else {
      const was = ls.managed; ls.budget = lim; ls.managed = true;
      if (was) { this._scanLights(true); this._pickLights(true); } else ls.lastScan = 0;
    }
    // 恢复默认求解预算（换档后重新自适应）
    this.stats.solver = EC_SOLVER.def; this.stats.ccd = EC_SOLVER.ccdDef;
    const w = this.G.physics && this.G.physics.world;
    try { if (w) { w.numSolverIterations = EC_SOLVER.def; w.maxCcdSubsteps = EC_SOLVER.ccdDef; } } catch (e) {}
    try { if (this.G.physics) { this.G.physics.solverIters = EC_SOLVER.def; this.G.physics._maxCcd = EC_SOLVER.ccdDef; } } catch (e) {}
  }

  info() {
    const st = this.G.physics && this.G.physics.stats ? this.G.physics.stats() : null;
    return {
      version: EC_INFO.version, quality: this.quality,
      phys: Object.assign({}, this.phys, st ? { colliders: st.colliders, bodies: st.bodies, emaMs: st.emaMs, stepMs: st.stepMs, debrisCap: st.debrisCap, casingCap: st.casingCap, solverIters: st.solverIters } : {}),
      lights: { total: this.lights.all.length, on: this.lights.on, budget: this.lights.budget, managed: this.lights.managed },
      render: Object.assign({}, this.stats),
      cache: { tex: ecCacheStats.tex, mat: ecCacheStats.mat, texMB: +(ecCacheStats.texBytes / 1048576).toFixed(1) },
    };
  }
  text() {
    const ls = this.lights, p = this.phys, s = this.stats;
    return '统一引擎 ' + EC_INFO.version + '：静态碰撞 ' + (p.registered || '—') + '（去重 -' + p.skipped + ' · 求解 ' + s.solver + ' 迭代 / CCD ' + s.ccd + '）'
      + ' · 灯光 ' + (ls.managed ? ls.on + '/' + ls.all.length + ' 盏' : 'CPU 限流') + ' · draw ' + s.calls + ' · 面 ' + Math.round(s.tris / 1000) + 'k · 贴图缓存 ' + ecCacheStats.tex;
  }
}

export default EngineCore;
