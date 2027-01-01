// ═══════════════════════════════════════════════════════════
// v4.22 CPU 极速渲染优化器（cpufast.js）—— 「CPU / 软件渲染也要跑出 5~10+ FPS」
//   ① PBR 材质降级：场景内全部 MeshStandard / MeshPhysical / MeshPhong → MeshLambert（廉价光照，无 GGX/IBL/法线贴图开销）
//      原材质仍被各系统持有并逐帧改写（透明度 / 自发光强度 / 颜色），本模块每帧同步这些属性，行为不变、只是算得更少
//   ② 点光源限流：CPU 模式下只保留离相机最近的 N 盏点光（Lambert 每个片元都要遍历灯光），其余临时隐藏
//   ③ 新生成物体自动降级：每 45 帧重扫一次（新刷出的 NPC / 载具 / 掉落物也能吃到降级）
//   ④ 退出 CPU 模式时一键还原原始 PBR 材质与灯光
//   接口：main.js → G.cpu = new CpuFast(G); setEnabled(on); frame(); setLightCap(n)
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';

export class CpuFast {
  constructor(G) {
    this.G = G; this.engine = G.engine; this.scene = G.engine.scene;
    this.on = false;
    this.pairs = [];                 // { s 原材质, d 降级材质, k 变化缓存 }
    this.map = new WeakMap();        // src → dst
    this.rev = new WeakMap();        // dst → src
    this.lightCap = 1;               // CPU 模式下保留的点光数量（v4.36：3 → 1，软件渲染里每盏点光都要逐片元计算）
    this._lights = [];               // { l, was }
    this._glassMats = [];            // v4.36：CPU 档隐藏的玻璃窗材质（大片半透明窗格在软件渲染里纯浪费填充率）
    this._scanN = 0; this._frameN = 0;
    this.stats = { on: false, mats: 0, lights: 0, lightsOff: 0, tris: 0, calls: 0 };
    this._v = new THREE.Vector3();
  }

  setEnabled(on) {
    on = !!on;
    if (on === this.on) return;
    this.on = on; this.stats.on = on;
    if (on) { this._scanN = 0; this.scan(); this.limitLights(); }
    else this.restore();
  }

  /* ───────────── 材质降级 ───────────── */
  _convert(mat) {
    if (!mat || mat.isMaterial !== true || Array.isArray(mat)) return mat;
    if (mat.isMeshLambertMaterial || mat.isMeshBasicMaterial) return mat;
    if (!(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || mat.isMeshPhongMaterial)) return mat;
    // 自定义 onBeforeCompile 的着色器材质不动（换成 Lambert 会丢效果）
    if (mat.onBeforeCompile && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return mat;
    let d = this.map.get(mat);
    if (d) return d;
    d = new THREE.MeshLambertMaterial({
      color: mat.color ? mat.color.getHex() : 0xffffff,
      side: mat.side, transparent: mat.transparent, opacity: mat.opacity,
      depthWrite: mat.depthWrite, depthTest: mat.depthTest, alphaTest: mat.alphaTest,
      vertexColors: mat.vertexColors === true, flatShading: mat.flatShading === true,
      fog: mat.fog !== false, toneMapped: mat.toneMapped !== false,
      wireframe: mat.wireframe === true,
    });
    d.name = mat.name; d.userData = mat.userData;
    if (mat.map) d.map = mat.map;
    if (mat.alphaMap) d.alphaMap = mat.alphaMap;
    if (mat.emissive) { d.emissive.copy(mat.emissive); d.emissiveIntensity = mat.emissiveIntensity; if (mat.emissiveMap) d.emissiveMap = mat.emissiveMap; }
    d.blending = mat.blending; d.premultipliedAlpha = mat.premultipliedAlpha;
    d.polygonOffset = mat.polygonOffset; d.polygonOffsetFactor = mat.polygonOffsetFactor; d.polygonOffsetUnits = mat.polygonOffsetUnits;
    d.visible = mat.visible;
    d.needsUpdate = true;
    this.map.set(mat, d); this.rev.set(d, mat);
    this.pairs.push({ s: mat, d, k: {} });
    return d;
  }
  _swap(obj) {
    const m = obj.material; if (!m) return;
    if (Array.isArray(m)) {
      let changed = false; const out = m.map((x) => { const n = this._convert(x); if (n !== x) changed = true; return n; });
      if (changed) obj.material = out;
    } else { const n = this._convert(m); if (n !== m) obj.material = n; }
  }
  scan() {
    if (!this.on) return;
    let n = 0;
    // v4.22：跳过整枝不可见的子树（远处 NPC / 小物件 / 被剔除的块）—— 数十万物体时每 45 帧的全量 traverse 太贵
    const walk = (o) => {
      if (!o.visible) return;
      // v4.36：窗玻璃（windowGlass* 分块）在 CPU 档直接不画（材质级隐藏，不影响剔除系统的 visible 开关）
      if (o.name && o.name.indexOf('windowGlass') === 0) {
        const gm = o.material;
        if (gm && !Array.isArray(gm) && gm.visible) { gm.visible = false; this._glassMats.push(gm); }
        return;
      }
      if (o.material) { this._swap(o); n++; }
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    };
    const sc = this.scene.children;
    this._hideGlass();
    for (let i = 0; i < sc.length; i++) walk(sc[i]);
    // 相机下的第一人称武器（viewmodel）
    if (this.engine.camera) this.engine.camera.traverse((o) => { if (o.material) this._swap(o); });
    this.stats.mats = this.pairs.length; this.stats.scanObjs = n;
  }
  // v4.36：窗玻璃整树隐藏（按对象名 windowGlass*；含剔除系统分块后晚生成的 windowGlass#x,y,z 分块）
  _hideGlass() {
    const sc = this.scene.children;
    for (let i = 0; i < sc.length; i++) {
      const c = sc[i]; if (!c) continue;
      try {
        c.traverse((o) => {
          if (o.name && o.name.indexOf('windowGlass') === 0) {
            const gm = o.material;
            if (gm && !Array.isArray(gm) && gm.visible) { gm.visible = false; this._glassMats.push(gm); }
          }
        });
      } catch (e) {}
    }
  }
  restore() {
    this.scene.traverse((o) => {
      const m = o.material; if (!m) return;
      if (Array.isArray(m)) { let ch = false; const out = m.map((x) => { const s = this.rev.get(x); if (s) { ch = true; return s; } return x; }); if (ch) o.material = out; }
      else { const s = this.rev.get(m); if (s) o.material = s; }
    });
    for (const it of this._lights) { if (it.was) it.l.visible = true; }
    this._lights = [];
    for (const m of this._glassMats) m.visible = true;
    this._glassMats.length = 0;
    this.stats.lightsOff = 0; this.stats.lights = 0;
  }

  /* ───────────── 逐帧同步（原材质被外部改写 → 传给降级材质） ───────────── */
  sync() {
    const ps = this.pairs;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], s = p.s, d = p.d, k = p.k;
      if (s.visible !== d.visible) d.visible = s.visible;
      if (s.opacity !== k.o) { k.o = s.opacity; d.opacity = s.opacity; }
      if (s.transparent !== k.t) { k.t = s.transparent; d.transparent = s.transparent; }
      if (s.depthWrite !== k.dw) { k.dw = s.depthWrite; d.depthWrite = s.depthWrite; }
      if (s.side !== k.sd) { k.sd = s.side; d.side = s.side; }
      if (s.map !== k.mp) { k.mp = s.map; d.map = s.map || null; d.needsUpdate = true; }
      const c = s.color;
      if (c && (c.r !== k.cr || c.g !== k.cg || c.b !== k.cb)) { k.cr = c.r; k.cg = c.g; k.cb = c.b; d.color.r = c.r; d.color.g = c.g; d.color.b = c.b; }
      const e = s.emissive;
      if (e && (e.r !== k.er || e.g !== k.eg || e.b !== k.eb)) { k.er = e.r; k.eg = e.g; k.eb = e.b; d.emissive.r = e.r; d.emissive.g = e.g; d.emissive.b = e.b; }
      const ei = s.emissiveIntensity === undefined ? 1 : s.emissiveIntensity;
      if (ei !== k.ei) { k.ei = ei; d.emissiveIntensity = ei; }
    }
  }

  /* ───────────── 点光源限流：只留最近的 N 盏 ───────────── */
  limitLights() {
    if (!this.on) return;
    for (const it of this._lights) { if (it.was) it.l.visible = true; }
    this._lights = [];
    for (const m of this._glassMats) m.visible = true;
    this._glassMats.length = 0;
    const cam = this.engine.camera; const cp = cam.position;
    const cands = [];
    const wl = (o) => {
      if (!o.visible) return;
      if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) { o.getWorldPosition(this._v); const d = this._v.distanceToSquared(cp); cands.push({ l: o, d }); }
      const ch = o.children; for (let i = 0; i < ch.length; i++) wl(ch[i]);
    };
    const sc0 = this.scene.children; for (let i = 0; i < sc0.length; i++) wl(sc0[i]);
    cands.sort((a, b) => a.d - b.d);
    const keep = Math.max(0, this.lightCap | 0);
    let off = 0;
    for (let i = keep; i < cands.length; i++) { const l = cands[i].l; l.visible = false; this._lights.push({ l, was: true }); off++; }
    this.stats.lights = cands.length; this.stats.lightsOff = off;
  }

  frame() {
    if (!this.on) return;
    this._frameN++;
    // v4.36：材质同步分频（1 万+ 材质对，每 3 帧同步一次；透明度淡入淡出在 6FPS 下延迟 1 帧内，肉眼无感）
    if ((this._frameN % 3) === 1) this.sync();
    if ((this._frameN % 30) === 2) this._hideGlass();   // 分块是开局后才生成的 → 每 30 帧补一遍玻璃隐藏
    if (this._frameN - this._scanN >= 240) {
      this._scanN = this._frameN; this.scan(); this.limitLights();
      // 浓雾遮远景（cyberpunk.js 会重设雾密度 → CPU 档定期拉回，避免 230m 外物体「跳出来」）
      const f = this.scene.fog; if (f && f.isFogExp2 && f.density < 0.004) f.density = 0.0052;
    }
  }
}
