// ═══════════════════════════════════════════════════════════════════════════
// v4.58 渲染加速 3.0 —— PerfGovernor（性能总管 · 自适应帧率调节器）
//   · 以真实帧间隔 EMA 判断负载：帧率低于目标 → 逐级降档；连续富余 → 逐级回升
//   · 8 级自动降档阶梯（每级都可被手动参数覆盖）：
//       0 原始 → 1 分辨率×0.90 → 2 分辨率×0.82 +阴影隔帧+1 → 3 ×0.76 阴影+2 关 AO
//       → 4 ×0.70 阴影+3 关 SMAA → 5 ×0.66 阴影+4 视距×0.88 → 6 ×0.62 关 Bloom
//       → 7 分辨率到下限 视距×0.78 关整个后期链
//   · 手动覆盖：resScale（内部渲染分辨率 0.4–1.5）、shadowEvery（阴影刷新间隔 1–6）、
//       distMul（视距倍率）、lodMul（角色 / 行人 LOD 距离倍率）、fpsLimit（帧率上限，跳帧渲染不跳逻辑）
//   · 覆盖层汇总：把「全能参数台的底覆盖(this.baseOv)」+「自动降档」一起交给 engine.setOverrides()
//       + cull.setRes/setDistMul + fast.tune + remote/npcs LOD + cpu.lightCap + effects/cyber lite
//   · 持久化 localStorage('cs3d_perf')；对外接口：frame(now) / shouldRender(now) / apply() / setCfg(patch)
//       / setBaseOv(o) / setPreset(key) / diag() / onChange 回调
// ═══════════════════════════════════════════════════════════════════════════
export const PERF_INFO = { name: '渲染加速 3.0 · 性能总管', version: '4.58' };

const LS_KEY = 'cs3d_perf';

export const PERF_DEFAULTS = {
  auto: true,            // 自动性能调节（帧率不足 → 自动降档；自动档时手动 resScale/shadowEvery 仍优先）
  targetFps: 55,         // 目标帧率
  minScale: 0.6,         // 自动降分辨率下限
  autoPost: true,        // 自动降档允许关闭 AO / SMAA / Bloom / 后期
  maxShadowEvery: 4,     // 自动阴影刷新间隔上限
  resScale: 0,           // 手动内部渲染分辨率倍率：0 = 自动
  shadowEvery: 0,        // 手动阴影刷新间隔：0 = 跟随画质 / 自动
  distMul: 1,            // 视距倍率 0.4–1.5
  lodMul: 1,             // 角色 / 行人 LOD 距离倍率 0.4–1.5
  fpsLimit: 0,           // 帧率上限：0 不限；30 / 45 / 60 / 75 / 90 / 120 / 144
};

// 自动降档阶梯（8 级，0 = 不降档）
const LADDER = [
  { res: 1.00, sh: 0, dist: 1.00, stage: 0 },
  { res: 0.90, sh: 0, dist: 1.00, stage: 0 },
  { res: 0.82, sh: 1, dist: 1.00, stage: 0 },
  { res: 0.76, sh: 2, dist: 1.00, stage: 1 },   // 关 AO
  { res: 0.70, sh: 3, dist: 1.00, stage: 2 },   // 关 SMAA
  { res: 0.66, sh: 4, dist: 0.88, stage: 2 },
  { res: 0.62, sh: 4, dist: 0.88, stage: 3 },   // 关 Bloom
  { res: 0.56, sh: 6, dist: 0.78, stage: 4 },   // 关整个后期链
];
export const PERF_LADDER = LADDER;

// 预设（把一组参数写进 perf.cfg / baseOv）
export const PERF_PRESETS = {
  balanced: { label: '⚖ 自动均衡（推荐）', perf: { auto: true, targetFps: 55, minScale: 0.6, autoPost: true, maxShadowEvery: 4, resScale: 0, shadowEvery: 0, distMul: 1, lodMul: 1, fpsLimit: 0 } },
  fps:      { label: '🚀 帧率优先（低配 / 核显）', perf: { auto: true, targetFps: 45, minScale: 0.5, autoPost: true, maxShadowEvery: 4, resScale: 0, shadowEvery: 0, distMul: 0.8, lodMul: 0.85, fpsLimit: 0 } },
  quality:  { label: '🎨 画质优先（独显）', perf: { auto: true, targetFps: 60, minScale: 0.75, autoPost: false, maxShadowEvery: 2, resScale: 1.1, shadowEvery: 1, distMul: 1.2, lodMul: 1.25, fpsLimit: 0 } },
  turbo:    { label: '⚡ 极限省电（老机器 / 软件渲染）', perf: { auto: true, targetFps: 30, minScale: 0.42, autoPost: true, maxShadowEvery: 6, resScale: 0, shadowEvery: 0, distMul: 0.6, lodMul: 0.7, fpsLimit: 0 } },
};
export const PERF_PRESET_LIST = Object.keys(PERF_PRESETS);

function loadCfg() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
  const c = Object.assign({}, PERF_DEFAULTS, raw && typeof raw === 'object' ? raw : {});
  // 合法性收敛
  c.targetFps = Math.max(20, Math.min(120, +c.targetFps || 55));
  c.minScale = Math.max(0.35, Math.min(1, +c.minScale || 0.6));
  c.maxShadowEvery = Math.max(1, Math.min(8, +c.maxShadowEvery || 4));
  c.resScale = Math.max(0, Math.min(1.5, +c.resScale || 0));
  c.shadowEvery = Math.max(0, Math.min(6, Math.round(+c.shadowEvery || 0)));
  c.distMul = Math.max(0.4, Math.min(1.5, +c.distMul || 1));
  c.lodMul = Math.max(0.4, Math.min(1.5, +c.lodMul || 1));
  c.fpsLimit = [0, 30, 45, 60, 75, 90, 120, 144].includes(+c.fpsLimit) ? +c.fpsLimit : 0;
  return c;
}

export class PerfGovernor {
  constructor(G, opts = {}) {
    this.G = G;
    this.cfg = loadCfg();
    this.lvl = 0;                 // 当前自动降档等级 0..7
    this._autoRes = 1; this._autoShadow = 0; this._autoDist = 1; this._autoStage = 0;
    this.baseOv = { shadows: null, shadowSize: 0, ao: null, aoIntensity: 0, bloom: null, bloomStrength: -1, smaa: null, fog: 0, far: 0, exposure: -1 };   // 参数台底覆盖
    this.liteFx = false;          // 强制轻量（雨丝 / 浮尘）
    this.cpuLights = -1;          // CPU 模式点光上限（-1 跟随画质）
    this.npcFarOv = 0;            // 参数台：行人 LOD 距离覆盖（0 = 自动）
    this._ema = 16.7; this._lastNow = 0; this._winT = 0; this._winN = 0; this._cool = 0; this._good = 0;
    this._fpsT = 0; this._fpsN = 0; this._fps = 0;
    this._lastRender = 0; this._skipped = 0; this._changes = 0; this._lastChange = 0;
    this.onChange = opts.onChange || null;
    this.stats = { lvl: 0, ema: 16.7, fps: 0, res: 1, shadowEvery: 0, distMul: 1, skipped: 0, changes: 0 };
  }

  save() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.cfg)); } catch (e) {} }

  /* 修改 perf.cfg 并立即生效 */
  setCfg(patch = {}) {
    Object.assign(this.cfg, patch);
    const c = this.cfg;
    c.auto = !!c.auto; c.autoPost = !!c.autoPost;
    c.targetFps = Math.max(20, Math.min(120, +c.targetFps || 55));
    c.minScale = Math.max(0.35, Math.min(1, +c.minScale || 0.6));
    c.maxShadowEvery = Math.max(1, Math.min(8, +c.maxShadowEvery || 4));
    c.resScale = Math.max(0, Math.min(1.5, +c.resScale || 0));
    c.shadowEvery = Math.max(0, Math.min(6, Math.round(+c.shadowEvery || 0)));
    c.distMul = Math.max(0.4, Math.min(1.5, +c.distMul || 1));
    c.lodMul = Math.max(0.4, Math.min(1.5, +c.lodMul || 1));
    if (patch.auto) { this.lvl = Math.max(0, Math.min(LADDER.length - 1, this.lvl)); this._good = 0; }   // 重新开启自动 → 从当前档继续评估
    this.save();
    this.apply();
    this._emit('cfg');
    return this.cfg;
  }

  setPreset(key) {
    const p = PERF_PRESETS[key]; if (!p) return;
    this.lvl = 0; this._good = 0; this._cool = 1;
    this.cfg = Object.assign({}, PERF_DEFAULTS, p.perf);
    this.save(); this.apply(); this._emit('preset:' + key);
  }

  /* 参数台底覆盖（影 / 后期 / 雾 / 视距等），与自动降档叠加 */
  setBaseOv(o = {}) {
    Object.assign(this.baseOv, o);
    this.apply();
  }

  /* 把当前档位 / 参数算成一组有效值，并写进各子系统 */
  apply() {
    const G = this.G, eng = G && G.engine, c = this.cfg;
    if (!eng) return;
    const L = LADDER[this.lvl] || LADDER[0];
    const auto = !!c.auto;
    const cpuQ = eng.qualityKey === 'cpu';
    // 有效分辨率倍率：手动 > 自动阶梯 > 1
    let res;
    if (c.resScale > 0) res = c.resScale;
    else if (auto) res = Math.max(c.minScale, L.res);
    else res = 1;
    // 有效阴影间隔：手动 > 画质基值 + 自动阶梯增量（_baseShadowEvery 由 rebase() 记录）
    const autoSh = auto ? Math.min(c.maxShadowEvery, L.sh) : 0;
    const baseSh = this._baseShadowEvery || 1;
    const shOv = c.shadowEvery > 0 ? c.shadowEvery : (autoSh > 0 ? baseSh + autoSh : 0);
    const autoDist = auto ? L.dist : 1;
    const distMul = c.distMul * autoDist;
    const stage = (auto && c.autoPost) ? L.stage : 0;

    // ① 引擎覆盖：底覆盖（参数台）+ 自动降档（自动只「关」不「开」）
    const ov = Object.assign({}, this.baseOv, { shadowEvery: shOv });
    if (stage >= 1) ov.ao = false;
    if (stage >= 2) ov.smaa = false;
    if (stage >= 3) ov.bloom = false;
    if (stage >= 4) { ov.post = false; ov.ao = false; ov.smaa = false; ov.bloom = false; }
    eng.setOverrides(ov);

    // ② 剔除 / 分辨率 / 视距
    if (G.cull) {
      G.cull.autoRes = false;
      G.cull.setRes(res);
      G.cull.setDistMul(distMul);
    }
    // ③ 角色 / 行人 LOD 距离
    const lodFar = (G._lodFar || 160) * c.lodMul * (auto ? Math.min(1, L.dist + 0.1) : 1);
    if (G.remote) G.remote.lodNear2 = lodFar * lodFar;
    if (G.npcs) {
      const nfBase = this.npcFarOv > 0 ? this.npcFarOv : (G._npcLodFar || 60);
      const nf = nfBase * c.lodMul * (auto ? Math.min(1, L.dist + 0.1) : 1);
      G.npcs.far2 = nf * nf;
      if (G._npcFarEvery) G.npcs.farEvery = G._npcFarEvery;
    }
    // ④ 极速世界（fastworld）距离参数随视距倍率缩放
    if (G.fast && G.fast.cfg && G._fastBase) {
      const f = G._fastBase, k = c.distMul * autoDist, kl = c.lodMul * (auto ? Math.min(1, L.dist + 0.1) : 1);
      G.fast.tune({
        cellDist: f.cellDist * k, smallDist: f.smallDist * k, protDist: f.protDist * k,
        charNear: f.charNear * kl, charFar: f.charFar * kl,
      });
    }
    // ⑤ CPU 档点光上限 / 轻量雨丝浮尘
    if (G.cpu) {
      const cap = this.cpuLights >= 0 ? this.cpuLights : 1;
      if (G.cpu.lightCap !== cap) { G.cpu.lightCap = cap; if (G.cpu.limitLights) G.cpu.limitLights(); }
    }
    if (G.cyber && G.cyber.setLite) G.cyber.setLite(this.liteFx || cpuQ);
    if (G.effects && G.effects.setLite) G.effects.setLite(this.liteFx || cpuQ);

    this._autoRes = res; this._autoShadow = autoSh; this._autoDist = autoDist; this._autoStage = stage;
    this.stats.lvl = this.lvl; this.stats.res = Math.round(res * 100) / 100;
    this.stats.shadowEvery = (eng._eff && eng._eff.shadowEvery) || 1; this.stats.distMul = Math.round(distMul * 100) / 100;
    this.stats.ema = Math.round(this._ema * 10) / 10; this.stats.fps = this._fps; this.stats.skipped = this._skipped; this.stats.changes = this._changes;
  }

  /* 画质档切换后被调用：记录该档位的原始基线（fastworld / shadowEvery / LOD）再 apply */
  rebase() {
    const G = this.G, eng = G && G.engine; if (!eng) return;
    const q = { cpu: { sh: 0, lod: 18, npc: 30, npcEvery: 5 }, low: { sh: 0, lod: 102, npc: 60, npcEvery: 3 }, medium: { sh: 2, lod: 132, npc: 60, npcEvery: 3 }, high: { sh: 2, lod: 162, npc: 60, npcEvery: 3 }, ultra: { sh: 1, lod: 182, npc: 60, npcEvery: 3 } }[eng.qualityKey] || { sh: 2, lod: 160, npc: 60, npcEvery: 3 };
    this._baseShadowEvery = q.sh;
    G._lodFar = q.lod; G._npcLodFar = q.npc; G._npcFarEvery = q.npcEvery;
    const FC = { cpu: { cell: 40, cellDist: 42, smallDist: 10, protDist: 22, charNear: 5, charFar: 16 }, low: { cell: 96, cellDist: 300, smallDist: 120, protDist: 190, charNear: 22, charFar: 100 }, medium: { cell: 96, cellDist: 360, smallDist: 150, protDist: 240, charNear: 30, charFar: 130 }, high: { cell: 96, cellDist: 420, smallDist: 180, protDist: 300, charNear: 36, charFar: 160 }, ultra: { cell: 96, cellDist: 480, smallDist: 200, protDist: 340, charNear: 40, charFar: 180 } };
    G._fastBase = Object.assign({}, FC[eng.qualityKey] || FC.high);
    this.apply();
  }

  /* 帧率上限：返回 false 表示本帧跳过渲染（逻辑仍然继续） */
  shouldRender(now) {
    const lim = this.cfg.fpsLimit | 0;
    if (!lim) { this._lastRender = now; return true; }
    const minGap = 1000 / lim - 2.0;
    if (now - this._lastRender < minGap) { this._skipped++; return false; }
    this._lastRender = now; return true;
  }

  /* 每渲染帧调用（在 rAF 里）：真实帧间隔 EMA → 自动升降档 */
  frame(now) {
    const d = this._lastNow ? now - this._lastNow : 16.7;
    this._lastNow = now;
    if (!(d > 0 && d < 2000)) return;
    // 真实帧间隔（未夹取）：EMA
    this._ema = this._ema * 0.9 + d * 0.1;
    this._fpsT += d; this._fpsN++;
    if (this._fpsT >= 500) { this._fps = Math.round(1000 * this._fpsN / this._fpsT); this._fpsT = 0; this._fpsN = 0; }
    if (!this.cfg.auto) return;
    this._winT += d; this._winN++;
    if (this._winT < 900 || this._winN < 6) return;      // 约 1 秒评估一次
    this._winT = 0; this._winN = 0;
    const G = this.G;
    const cpuQ = G.engine && G.engine.qualityKey === 'cpu';
    const target = Math.min(this.cfg.targetFps, cpuQ ? 14 : 999);   // CPU 极速档的目标是 14fps（软件渲染物理极限）
    const targetMs = 1000 / target;
    const ema = this._ema;
    const was = this.lvl;
    if (this._cool > 0) { this._cool--; }
    if (ema > targetMs * 1.16) {
      this._good = 0;
      if (this._cool <= 0) {
        const jump = ema > targetMs * 2.0 ? 2 : 1;
        this._setLvl(this.lvl + jump, 'down');
        this._cool = 1;
      }
    } else if (ema < targetMs * 0.70) {
      this._good++;
      if (this._good >= 2 && this.lvl > 0 && this._cool <= 0) {
        this._setLvl(this.lvl - 1, 'up'); this._good = 0; this._cool = 1;   // 每回升一级至少等 2 个评估窗，避免在临界点来回抖动
      }
    } else this._good = 0;
    if (this.lvl !== was) this._lastChange = performance.now();
    this.stats.fps = this._fps; this.stats.ema = Math.round(this._ema * 10) / 10;
  }

  _setLvl(n, why) {
    n = Math.max(0, Math.min(LADDER.length - 1, n));
    if (n === this.lvl) return;
    this.lvl = n; this._changes++;
    this.apply();
    this._emit(why || 'auto');
  }

  _emit(why) {
    if (this.onChange) { try { this.onChange(why, this); } catch (e) {} }
  }

  /* F10 面板文本 */
  text() {
    const c = this.cfg, s = this.stats, G = this.G;
    const q = G.engine && G.engine.qualityKey;
    return `性能总管 ${PERF_INFO.version}：${c.auto ? '自动' : '手动'} · 降档 ${this.lvl}/7${c.auto ? '' : '（已关）'} · FPS ${s.fps}（EMA ${s.ema}ms）`
      + `\n内部分辨率 ×${s.res}${c.resScale > 0 ? '（手动）' : ''} · 阴影每 ${s.shadowEvery} 帧 · 视距 ×${s.distMul} · LOD ×${c.lodMul}${c.fpsLimit ? ' · 限帧 ' + c.fpsLimit : ''}${this._skipped ? ' · 跳帧 ' + this._skipped : ''}`
      + `\n画质档 ${q} · 阴影 ${(G.engine._eff || {}).shadows ? '开' : '关'} · 后期 ${(G.engine._eff || {}).post ? '开' : '关'}${(G.engine._eff || {}).post ? '（AO ' + ((G.engine._eff || {}).ao ? '开' : '关') + ' · SMAA ' + ((G.engine._eff || {}).smaa ? '开' : '关') + ' · Bloom ' + ((G.engine._eff || {}).bloom ? '开' : '关') + '）' : ''}`;
  }

  diag() {
    const G = this.G, e = (G.engine && G.engine._eff) || {};
    return {
      version: PERF_INFO.version, cfg: Object.assign({}, this.cfg), lvl: this.lvl, auto: this.cfg.auto,
      ema: Math.round(this._ema * 10) / 10, fps: this._fps, resMul: this._autoRes, stage: this._autoStage,
      shadowEvery: e.shadowEvery, shadows: !!e.shadows, post: !!e.post, ao: !!e.ao, smaa: !!e.smaa, bloom: !!e.bloom,
      distMul: this.stats.distMul, skipped: this._skipped, changes: this._changes,
      cullRes: G.cull ? G.cull.stats.dpr : 0, cullDist: G.cull ? G.cull.stats.distScale : 0,
    };
  }
}
