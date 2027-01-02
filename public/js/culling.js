// v4.20 渲染剔除系统（culling.js）—— 「每一帧只渲染一定看得见的」
// ① 大型 InstancedMesh 空间分块：把覆盖全岛的一整块实例网格（窗框 / 玻璃 / 霓虹灯带 / 海岸地标 / 障碍灯 / 地下设施…）
//    按 96m 空间格拆成数十个小块，每块自带包围球 → Three.js 逐块视锥剔除 + 本系统逐块距离剔除；
// ② 动态条目剔除：注册的物体（NPC / 载具 / 道具 / 大块静态网格）每帧做「视锥 + 距离」测试，只保留可能可见的；
// ③ 画质联动视距：低/中/高/极致 → 视距系数 0.55 / 0.75 / 1.0 / 1.25，配合相机远裁剪与雾；
// ④ 自适应分辨率：帧时间过长时自动按比例下调内部渲染分辨率（升档需连续稳定帧），保帧率不卡；
// ⑤ 统计：chunks / hidden / drawCalls / fps，HUD 调试面板（F10）与自动化测试可读。
import * as THREE from 'three';

let _active = null;
export function setActiveCull(sys) { _active = sys; }
export function getActiveCull() { return _active; }

// 供 map.js 等「按实例下标隐藏/改写实例矩阵」的旧接口使用：自动重定向到分块后的真实实例网格
export function cullHideInstance(orig, idx, matrix) {
  const sys = _active;
  if (!sys) return false;
  return sys.hideInstance(orig, idx, matrix);
}

export class CullSystem {
  constructor(G) {
    this.G = G;
    this.engine = G.engine;
    this.scene = this.engine.scene;
    this.entries = [];            // { obj, r, dist, get?, static:true }
    this.maps = new Map();        // 原始 InstancedMesh → [{chunk, li, orig}]
    this.frustum = new THREE.Frustum();
    this._mvp = new THREE.Matrix4();
    this._sph = new THREE.Sphere();
    this._v = new THREE.Vector3();
    this.enabled = true;
    this.distScale = 1;           // 由画质设定：low 0.55 / medium 0.75 / high 1.0 / ultra 1.25
    this.baseDistScale = 1;       // v4.58：画质原始视距系数
    this.distMul = 1;             // v4.58：PerfGovernor / 参数台叠加的视距倍率
    this.resMul = 1;              // v4.58：PerfGovernor / 参数台叠加的内部渲染分辨率倍率
    this.autoRes = true;          // v4.58：自带自适应分辨率开关（PerfGovernor 接管时关闭）
    this.baseDist = 560;          // 分块实例的距离上限（× distScale）
    this.dynDist = 320;           // 动态条目缺省距离上限（× distScale）
    this._frameN = 0;
    this._resT = 0; this._ftAvg = 16; this._resScale = 1; this._slow = 0; this._fast = 0;
    this.stats = {
      chunks: 0, splitMeshes: 0, splitInstances: 0, entries: 0, hidden: 0, visible: 0,
      drawCalls: 0, tris: 0, fps: 0, resScale: 1, cullFrames: 0,
    };
    this._fpsT = 0; this._fpsN = 0;
  }

  /* ═══════════════ ① 大型 InstancedMesh 空间分块 ═══════════════ */
  chunkAll(cell = 96) {
    const list = [];
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => {
      if (!o.isInstancedMesh) return;
      if (o.count < 24) return;
      // 跳过挂在相机下的（第一人称武器）、被明确标记 noChunk 的（有外部引用且每帧改矩阵的）
      let p = o.parent, inCam = false;
      while (p) { if (p.isCamera) { inCam = true; break; } p = p.parent; }
      if (inCam || o.userData.noChunk) return;
      list.push(o);
    });

    const m = new THREE.Matrix4(), pos = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of list) {
      const parent = im.parent;
      if (!parent) continue;
      // 分组（按局部坐标 → 同一 parent 下坐标一致，无需乘世界矩阵）
      const groups = new Map();
      let hiddenCount = 0;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        const e = m.elements;
        if (e[0] === 0 && e[5] === 0 && e[10] === 0) { hiddenCount++; continue; }   // 已隐藏（缩放 0）
        pos.set(e[12], e[13], e[14]);
        const key = Math.floor(pos.x / cell) + ',' + Math.floor(pos.y / (cell * 0.75)) + ',' + Math.floor(pos.z / cell);
        let g = groups.get(key);
        if (!g) { g = []; groups.set(key, g); }
        g.push(i);
      }
      if (groups.size <= 1) {
        // 单块：直接打开视锥剔除 + 计算包围球（原先 frustumCulled=false 的整块也能剔除）
        im.frustumCulled = true;
        if (im.computeBoundingSphere) im.computeBoundingSphere();
        if (!this._hasEntry(im)) {
          const bs = im.boundingSphere || (im.computeBoundingSphere(), im.boundingSphere);
          this._addStatic(im, bs ? bs.center.clone() : new THREE.Vector3(), bs ? bs.radius : 60, this.baseDist);
        }
        continue;
      }
      // 拆成多块
      const origCount = im.count;
      const colorAttr = im.instanceColor;
      const mapArr = new Array(im.count).fill(null);
      let ci = 0;
      for (const [key, idxs] of groups) {
        const chunk = new THREE.InstancedMesh(im.geometry, im.material, idxs.length);
        chunk.name = (im.name || 'inst') + '#' + key;
        chunk.castShadow = im.castShadow; chunk.receiveShadow = im.receiveShadow;
        chunk.renderOrder = im.renderOrder; chunk.layers.mask = im.layers.mask;
        if (colorAttr) {
          const arr = new Float32Array(idxs.length * 3);
          for (let k = 0; k < idxs.length; k++) {
            arr[k * 3] = colorAttr.getX(idxs[k]); arr[k * 3 + 1] = colorAttr.getY(idxs[k]); arr[k * 3 + 2] = colorAttr.getZ(idxs[k]);
          }
          chunk.instanceColor = new THREE.InstancedBufferAttribute(arr, 3);
        }
        for (let k = 0; k < idxs.length; k++) {
          im.getMatrixAt(idxs[k], m);
          chunk.setMatrixAt(k, m);
          mapArr[idxs[k]] = { chunk, li: k };
        }
        chunk.instanceMatrix.needsUpdate = true;
        chunk.matrixAutoUpdate = false; chunk.matrix.copy(im.matrix);
        chunk.frustumCulled = true;
        chunk.computeBoundingSphere();
        chunk.userData.cullOwner = im;
        parent.add(chunk);
        const bs = chunk.boundingSphere;
        this._addStatic(chunk, bs.center.clone(), Math.max(bs.radius, 6), this.baseDist);
        ci++;
      }
      // 挪走原网格（保留其对象与 map 供旧代码按原下标隐藏实例）
      im.count = 0;
      im.visible = false;
      im.frustumCulled = false;
      im.userData.chunked = true;
      this.maps.set(im, mapArr);
      this.stats.splitMeshes++;
      this.stats.splitInstances += origCount;
      this.stats.chunks += ci;
    }
    // 二次扫描：所有仍把 frustumCulled 关掉的小 InstancedMesh / 普通 Mesh，凡是没在相机下的，一律打开视锥剔除
    let reEnabled = 0;
    this.scene.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh)) return;   // 只接管 Mesh / InstancedMesh（Points / Line 多为动态粒子与光柱，保持原样）
      if (o.frustumCulled) return;
      let p = o.parent, inCam = false, forceKeep = false;
      while (p) { if (p.isCamera) { inCam = true; break; } if (p.userData && p.userData.alwaysVisible) { forceKeep = true; break; } p = p.parent; }
      if (inCam || forceKeep) return;
      if (o.geometry) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const bs = o.geometry.boundingSphere;
        // 仅当几何包围球有效时才打开（点云/雨水等超大范围保持原状）
        if (bs && isFinite(bs.radius) && bs.radius > 0) { o.frustumCulled = true; reEnabled++; }
      }
    });
    this.stats.frustumReenabled = reEnabled;
    this.stats.entries = this.entries.length;
    return this.stats;
  }

  _hasEntry(obj) { return this.entries.some((e) => e.obj === obj); }
  _addStatic(obj, center, r, dist) {
    const e = { obj, cx: center.x, cy: center.y, cz: center.z, r: Math.max(r, 0.5), dist: dist || this.dynDist, get: null };
    this.entries.push(e); return e;
  }

  /* ═══════════════ ② 动态条目注册 ═══════════════ */
  // obj: Object3D；opts: { r 半径, dist 距离上限, get() 返回位置 Vector3（默认 obj.position）, always 是否剔除失效 }
  add(obj, opts = {}) {
    if (!obj) return null;
    const e = { obj, cx: 0, cy: 0, cz: 0, r: opts.r || 2, dist: opts.dist || this.dynDist, get: opts.get || null };
    if (!e.get) { obj.getWorldPosition(this._v); e.cx = this._v.x; e.cy = this._v.y; e.cz = this._v.z; }
    this.entries.push(e);
    this.stats.entries = this.entries.length;
    return e;
  }
  remove(obj) { const i = this.entries.findIndex((e) => e.obj === obj); if (i >= 0) this.entries.splice(i, 1); }

  // 把某复员 InstancedMesh 的原下标实例藏掉（矩阵清零）→ 自动转到分块版本
  hideInstance(orig, idx, matrix) {
    const map = this.maps.get(orig);
    const z = matrix || new THREE.Matrix4().makeScale(0, 0, 0);
    if (!map) return false;
    const it = map[idx];
    if (!it) return false;
    it.chunk.setMatrixAt(it.li, z); it.chunk.instanceMatrix.needsUpdate = true;
    return true;
  }

  /* ═══════════════ ③ 画质档位 ═══════════════ */
  setQuality(key) {
    const q = this.engine.constructor && this.engine.qualityKey;
    const s = { cpu: 0.22, low: 0.55, medium: 0.75, high: 1.0, ultra: 1.25 }[q] || 1.0;   // v4.22：CPU 档视距；v4.36：0.30 → 0.22（配合更浓的雾，远景不再画）
    this.baseDistScale = s;
    this.distScale = s * (this.distMul || 1);
    this.stats.distScale = this.distScale;
  }

  /* ═══════════════ v4.58：外部视距 / 分辨率倍率（PerfGovernor · 全能参数台） ═══════════════ */
  setDistMul(m) {
    this.distMul = Math.max(0.1, Math.min(2.5, +m || 1));
    this.distScale = (this.baseDistScale || 1) * this.distMul;
    this.stats.distScale = this.distScale;
  }
  setRes(mul) {
    this.resMul = Math.max(0.25, Math.min(2, +mul || 1));
    this._applyRes();
  }

  /* ═══════════════ ④ 每帧剔除 ═══════════════ */
  frame(cam, dt = 0.016) {
    if (!this.enabled) return;
    this._frameN++;
    { const ri = this.engine.renderer && this.engine.renderer.info; if (ri) { ri.autoReset = false; ri.reset(); } }   // 累计整帧所有 pass 的 draw / 三角数
    // FPS 统计
    if (dt > 0) { this._fpsT += dt; this._fpsN++; if (this._fpsT >= 0.5) { this.stats.fps = Math.round(this._fpsN / this._fpsT); this._fpsT = 0; this._fpsN = 0; } }

    // 视角/投影矩阵变化才重建视锥（每帧一次，很便宜）
    cam.updateMatrixWorld();
    this._mvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this._mvp);
    const cp = cam.position;
    const ds = this.distScale;
    let hidden = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      let x, y, z;
      if (e.get) { const p = e.get(e.obj); if (!p) continue; x = p.x; y = p.y; z = p.z; }
      else if (e.obj.parent !== null) { x = e.cx; y = e.cy; z = e.cz; }   // 静态块（入树前位置已定）
      else continue;
      const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z;
      const lim = e.dist * ds + e.r;
      let vis = dx * dx + dy * dy + dz * dz < lim * lim;
      if (vis) {
        this._sph.center.set(x, y, z); this._sph.radius = e.r;
        vis = this.frustum.intersectsSphere(this._sph);
      }
      if (e.obj.visible !== vis) e.obj.visible = vis;
      if (!vis) hidden++;
    }
    this.stats.hidden = hidden; this.stats.visible = this.entries.length - hidden; this.stats.cullFrames++;

    // 自适应分辨率（只降不轻易升；2 秒评估一次）—— CPU 极速档固定 dpr 0.5，不自适应（避免反复 setSize 重建帧缓冲的尖峰）
    if (this.autoRes && this.engine.qualityKey !== 'cpu' && dt > 0 && dt < 0.5) {
      this._resT += dt; this._ftAvg = this._ftAvg * 0.92 + dt * 0.08;
      if (this._resT > 1.6) {
        this._resT = 0;
        const dpr0 = this.engine.renderer.getPixelRatio();
        let s = this._resScale;
        const floorS = this.engine.qualityKey === 'cpu' ? 0.55 : 0.62;
        if (this._ftAvg > 0.027) { this._slow++; this._fast = 0; if (this._slow >= 1) s = Math.max(floorS, s - 0.1); }
        else if (this._ftAvg < 0.0145) { this._fast++; this._slow = 0; if (this._fast >= 4) s = Math.min(1, s + 0.05); }
        else { this._slow = 0; this._fast = 0; }
        if (Math.abs(s - this._resScale) > 0.001) { this._resScale = s; this._applyRes(); }
      }
    }
  }
  _applyRes() {
    const eng = this.engine, q = eng.constructor;
    const targetDpr = Math.min(window.devicePixelRatio || 1, { cpu: 0.4, low: 1, medium: 1, high: 1.5, ultra: 2 }[eng.qualityKey] || 1);
    const dpr = Math.max(0.22, targetDpr * this._resScale * (this.resMul || 1));   // v4.58：下限 0.22（PerfGovernor 自动降档可低至 480×270 级别）
    eng.renderer.setPixelRatio(dpr);
    if (eng.composer) { eng.composer.setPixelRatio(dpr); eng.composer.setSize(eng.width, eng.height); }
    this.stats.resScale = Math.round(this._resScale * (this.resMul || 1) * 100) / 100;
    this.stats.dpr = Math.round(dpr * 100) / 100;
  }
  // 渲染后采集 renderer.info（draw call / 三角面数）
  afterRender() {
    const info = this.engine.renderer.info;
    this.stats.drawCalls = info.render.calls; this.stats.tris = info.render.triangles;
  }
  // 调试面板（F10）
  text() {
    const s = this.stats;
    return `剔除：块 ${s.chunks} · 条目 ${s.entries}（隐藏 ${s.hidden}）· draw ${s.drawCalls} · 三角 ${(s.tris / 1000).toFixed(0)}k · FPS ${s.fps} · 分辨率 ${s.resScale || 1}×`;
  }
}
