// ═══════════════════════════════════════════════════════════════════════════
// v4.58 全能参数台（tunables.js）—— 「游戏里的每一个参数都可以设置」
//   · TUNABLES：统一参数定义表（分组 / 标签 / 提示 / 类型 / 范围 / 取值 / 写值函数）
//   · 分组：⚡ 性能与自动调节 · 🖥 画面渲染 · 🧭 界面与 HUD · 🔊 声音 · 🌐 联机与网络
//   · 每项实时生效（改完立刻写入 G.perf / G.engine / G.cull / CSS 变量 …）+ 存本机 localStorage('cs3d_tune')
//   · 操作类参数（鼠标灵敏度 / 视野 / 载具速率 / 主音量 / P2P 等）在「操作与声音」页签，本页签是渲染 / 性能 / 界面 / 网络全量参数
//   · 接口：export initTunables(G) → { values, groups, list, set(id,v), get(id), reset(), applyAll(), describe(id) }
// ═══════════════════════════════════════════════════════════════════════════
export const TUNE_INFO = { name: '全能参数台', version: '4.58' };

const KEY = 'cs3d_tune';
function loadStore() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function saveStore(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

export const TUNE_GROUPS = [
  { id: 'perf', name: '⚡ 性能与自动调节', icon: '⚡' },
  { id: 'render', name: '🖥 画面渲染', icon: '🖥' },
  { id: 'hud', name: '🧭 界面与 HUD', icon: '🧭' },
  { id: 'audio', name: '🔊 声音', icon: '🔊' },
  { id: 'net', name: '🌐 联机与网络', icon: '🌐' },
];

const TRI = [['auto', '自动（跟随画质 / 性能档）'], ['on', '强制开启'], ['off', '强制关闭']];
const ONOFF_FMT = { auto: '自动', on: '开', off: '关' };

// 小工具：设置 CSS 变量
function setVar(k, v) { try { document.documentElement.style.setProperty(k, v); } catch (e) {} }
const $ = (id) => document.getElementById(id);

function tri(key) {
  return {
    get: (G) => { const v = G.perf && G.perf.baseOv ? G.perf.baseOv[key] : null; return v == null ? 'auto' : (v ? 'on' : 'off'); },
    set: (G, v) => { if (G.perf) G.perf.setBaseOv({ [key]: v === 'auto' ? null : v === 'on' }); },
  };
}

/* ═══════════════════ 参数定义表 ═══════════════════ */
export const TUNABLES = [
  /* ───────── 性能与自动调节 ───────── */
  { id: 'perf.auto', group: 'perf', label: '自动性能调节', hint: '帧率低于目标时自动降档（分辨率 → 阴影间隔 → 视距 → 关 AO/SMAA/Bloom/后期），帧率富余时逐级回升', type: 'check', def: true,
    get: (G) => !!G.perf.cfg.auto, set: (G, v) => G.perf.setCfg({ auto: !!v }) },
  { id: 'perf.targetFps', group: 'perf', label: '目标帧率', hint: '自动调节以它为基准：实测帧间隔高于 1/目标帧率 ×1.16 就降档', type: 'range', min: 20, max: 120, step: 1, unit: 'FPS', def: 55,
    get: (G) => G.perf.cfg.targetFps, set: (G, v) => G.perf.setCfg({ targetFps: v }) },
  { id: 'perf.minScale', group: 'perf', label: '自动降分辨率下限', hint: '自动降档时内部渲染分辨率最低能降到画质原始值的多少（越高越清晰、越低越流畅）', type: 'range', min: 0.35, max: 1, step: 0.01, unit: '×', def: 0.6,
    get: (G) => G.perf.cfg.minScale, set: (G, v) => G.perf.setCfg({ minScale: v }) },
  { id: 'perf.autoPost', group: 'perf', label: '自动档可关后期', hint: '允许自动降档关闭 AO / SMAA / Bloom / 整个后期链（关掉后画质降但 GPU 负载大降）', type: 'check', def: true,
    get: (G) => !!G.perf.cfg.autoPost, set: (G, v) => G.perf.setCfg({ autoPost: !!v }) },
  { id: 'perf.maxShadowEvery', group: 'perf', label: '自动阴影间隔上限', hint: '自动降档时阴影贴图最多每隔几帧刷新一次（1=每帧，4=每 4 帧）', type: 'range', min: 1, max: 8, step: 1, unit: '帧', def: 4,
    get: (G) => G.perf.cfg.maxShadowEvery, set: (G, v) => G.perf.setCfg({ maxShadowEvery: v }) },
  { id: 'perf.resScale', group: 'perf', label: '内部渲染分辨率', hint: '手动固定内部渲染分辨率倍率（0 = 自动）；调低对帧率提升最大，文字 / HUD 不受影响', type: 'range', min: 0, max: 1.5, step: 0.05, unit: '×', def: 0,
    get: (G) => G.perf.cfg.resScale, set: (G, v) => G.perf.setCfg({ resScale: v }), fmt: (v) => (+v === 0 ? '自动' : (+v).toFixed(2) + '×') },
  { id: 'perf.shadowEvery', group: 'perf', label: '阴影刷新间隔', hint: '0 = 跟随画质 / 自动；手动 1–6 强制指定阴影贴图每 N 帧刷新一次', type: 'range', min: 0, max: 6, step: 1, unit: '帧', def: 0,
    get: (G) => G.perf.cfg.shadowEvery, set: (G, v) => G.perf.setCfg({ shadowEvery: v }), fmt: (v) => (+v === 0 ? '自动' : '每 ' + v + ' 帧') },
  { id: 'perf.distMul', group: 'perf', label: '视距倍率', hint: '统一缩放剔除距离 / 极速世界格子距离（0.4 = 只看近处，1.5 = 看得更远）', type: 'range', min: 0.4, max: 1.5, step: 0.05, unit: '×', def: 1,
    get: (G) => G.perf.cfg.distMul, set: (G, v) => G.perf.setCfg({ distMul: v }) },
  { id: 'perf.lodMul', group: 'perf', label: '角色 / 行人 LOD 倍率', hint: '缩放远程玩家 / NPC 的完整模型距离（超出后切替身 / 停止逐帧动画）', type: 'range', min: 0.4, max: 1.5, step: 0.05, unit: '×', def: 1,
    get: (G) => G.perf.cfg.lodMul, set: (G, v) => G.perf.setCfg({ lodMul: v }) },
  { id: 'perf.fpsLimit', group: 'perf', label: '帧率上限', hint: '限制渲染帧率（跳帧渲染，逻辑照常推进）—— 省电 / 降温 / 笔记本用', type: 'select', opts: [[0, '不限'], [30, '30 FPS'], [45, '45 FPS'], [60, '60 FPS'], [75, '75 FPS'], [90, '90 FPS'], [120, '120 FPS'], [144, '144 FPS']], def: 0,
    get: (G) => G.perf.cfg.fpsLimit, set: (G, v) => G.perf.setCfg({ fpsLimit: +v }), fmt: (v) => (+v === 0 ? '不限' : v + ' FPS') },
  { id: 'perf.cpuLights', group: 'perf', label: 'CPU 档点光上限', hint: 'CPU 极速档保留的点光源数量（软件渲染里每盏点光逐片元计算，少更流畅）', type: 'range', min: 0, max: 4, step: 1, unit: '盏', def: 1,
    get: (G) => (G.perf.cpuLights >= 0 ? G.perf.cpuLights : 1), set: (G, v) => { G.perf.cpuLights = +v; G.perf.apply(); } },
  { id: 'perf.liteFx', group: 'perf', label: '强制轻量特效', hint: '关闭全屏雨丝 / 浮尘粒子叠加层（任何画质档都生效）', type: 'check', def: false,
    get: (G) => !!G.perf.liteFx, set: (G, v) => { G.perf.liteFx = !!v; G.perf.apply(); } },

  /* ───────── 画面渲染（引擎覆盖层） ───────── */
  { id: 'render.shadows', group: 'render', label: '实时阴影', hint: '太阳方向光阴影贴图（关闭后省掉整个阴影 pass）', type: 'select', opts: TRI, fmt: (v) => ONOFF_FMT[v], def: 'auto', ...tri('shadows') },
  { id: 'render.shadowSize', group: 'render', label: '阴影贴图分辨率', hint: '自动 = 跟随画质档（中/高 2048 · 极致 4096 · 低/CPU 1024）', type: 'select', opts: [[0, '自动'], [1024, '1024（快）'], [2048, '2048（标准）'], [4096, '4096（清晰）']], def: 0,
    get: (G) => +(G.perf.baseOv.shadowSize || 0), set: (G, v) => G.perf.setBaseOv({ shadowSize: +v }), fmt: (v) => (+v === 0 ? '自动' : v) },
  { id: 'render.post', group: 'render', label: '后期处理总闸', hint: '关掉后直接走 renderer.render（跳过整条 EffectComposer 后期链）', type: 'select', opts: TRI, fmt: (v) => ONOFF_FMT[v], def: 'auto', ...tri('post') },
  { id: 'render.ao', group: 'render', label: '环境光遮蔽 GTAO', hint: '让墙角 / 家具缝隙出现接触阴影（GPU 上最贵的后期 pass，关掉帧率明显提升）', type: 'select', opts: TRI, fmt: (v) => ONOFF_FMT[v], def: 'auto', ...tri('ao') },
  { id: 'render.aoIntensity', group: 'render', label: 'AO 强度', hint: '0 = 自动（0.9）；越高角落越暗', type: 'range', min: 0, max: 1.5, step: 0.05, unit: '', def: 0,
    get: (G) => +(G.perf.baseOv.aoIntensity || 0), set: (G, v) => G.perf.setBaseOv({ aoIntensity: Math.max(0, +v) }), fmt: (v) => (+v === 0 ? '自动' : (+v).toFixed(2)) },
  { id: 'render.bloom', group: 'render', label: '泛光 Bloom', hint: '霓虹 / 枪口火光 / 太阳的辉光', type: 'select', opts: TRI, fmt: (v) => ONOFF_FMT[v], def: 'auto', ...tri('bloom') },
  { id: 'render.bloomStrength', group: 'render', label: '泛光强度', hint: '0 = 自动（跟随画质档 0.16–0.26）', type: 'range', min: 0, max: 0.8, step: 0.02, unit: '', def: 0,
    get: (G) => { const v = +G.perf.baseOv.bloomStrength; return v > 0 ? v : 0; }, set: (G, v) => G.perf.setBaseOv({ bloomStrength: +v > 0 ? +v : -1 }), fmt: (v) => (+v === 0 ? '自动' : (+v).toFixed(2)) },
  { id: 'render.smaa', group: 'render', label: '抗锯齿 SMAA', hint: '关闭后锯齿更明显，但省一遍全屏边缘检测', type: 'select', opts: TRI, fmt: (v) => ONOFF_FMT[v], def: 'auto', ...tri('smaa') },
  { id: 'render.fog', group: 'render', label: '雾密度', hint: '0 = 自动（跟随画质档）；指数雾 FogExp2，越大远处越早淡出', type: 'range', min: 0, max: 0.006, step: 0.0001, unit: '', def: 0,
    get: (G) => +(G.perf.baseOv.fog || 0), set: (G, v) => G.perf.setBaseOv({ fog: Math.max(0, +v) }), fmt: (v) => (+v === 0 ? '自动' : (+v).toFixed(4)) },
  { id: 'render.far', group: 'render', label: '远裁剪距离', hint: '0 = 自动（跟随画质档 200–1500m）；越小越省（超出直接不提交渲染）', type: 'range', min: 0, max: 1500, step: 10, unit: 'm', def: 0,
    get: (G) => +(G.perf.baseOv.far || 0), set: (G, v) => G.perf.setBaseOv({ far: Math.max(0, +v) }), fmt: (v) => (+v === 0 ? '自动' : v + 'm') },
  { id: 'render.exposure', group: 'render', label: '曝光（色调映射）', hint: '0 = 自动（0.95）；画面整体亮度', type: 'range', min: 0, max: 1.6, step: 0.02, unit: '', def: 0,
    get: (G) => { const v = +G.perf.baseOv.exposure; return v > 0 ? v : 0; }, set: (G, v) => G.perf.setBaseOv({ exposure: +v > 0 ? +v : -1 }), fmt: (v) => (+v === 0 ? '自动' : (+v).toFixed(2)) },
  { id: 'render.cull', group: 'render', label: '视锥 + 距离剔除', hint: '关闭后所有块每帧都提交渲染（只建议排查问题时用）', type: 'check', def: true,
    get: (G) => !!(G.cull && G.cull.enabled), set: (G, v) => { if (G.cull) G.cull.enabled = !!v; } },
  { id: 'render.npcFar', group: 'render', label: '行人 LOD 距离', hint: '0 = 自动（跟随画质档 30–60m）；超出后行人停止逐帧动画', type: 'range', min: 0, max: 160, step: 5, unit: 'm', def: 0,
    get: (G) => +(G.perf.npcFarOv || 0), set: (G, v) => { G.perf.npcFarOv = Math.max(0, +v); G.perf.apply(); }, fmt: (v) => (+v === 0 ? '自动' : v + 'm') },

  /* ───────── 界面与 HUD ───────── */
  { id: 'hud.radarScale', group: 'hud', label: '雷达大小', hint: '左上角小地图缩放', type: 'range', min: 0.7, max: 1.5, step: 0.05, unit: '×', def: 1,
    get: () => 1, set: (G, v) => setVar('--radar-scale', +v), _css: '--radar-scale' },
  { id: 'hud.radarOpacity', group: 'hud', label: '雷达不透明度', hint: '小地图透明度', type: 'range', min: 0.2, max: 1, step: 0.05, unit: '', def: 1,
    get: () => 1, set: (G, v) => setVar('--radar-op', +v), _css: '--radar-op' },
  { id: 'hud.crosshairScale', group: 'hud', label: '准星大小', hint: '准星四线 + 中心点整体缩放', type: 'range', min: 0.6, max: 1.8, step: 0.05, unit: '×', def: 1,
    get: () => 1, set: (G, v) => setVar('--crosshair-scale', +v), _css: '--crosshair-scale' },
  { id: 'hud.crosshairOpacity', group: 'hud', label: '准星不透明度', hint: '准星透明度', type: 'range', min: 0.2, max: 1, step: 0.05, unit: '', def: 1,
    get: () => 1, set: (G, v) => setVar('--crosshair-op', +v), _css: '--crosshair-op' },
  { id: 'hud.hudOpacity', group: 'hud', label: 'HUD 整体不透明度', hint: '顶部回合条 / 雷达 / 技能 / 徽章 / 击杀播报 / 聊天 的透明度', type: 'range', min: 0.4, max: 1, step: 0.05, unit: '', def: 1,
    get: () => 1, set: (G, v) => setVar('--hud-op', +v), _css: '--hud-op' },
  { id: 'hud.chatScale', group: 'hud', label: '聊天字号', hint: '左下角聊天记录字体缩放', type: 'range', min: 0.8, max: 1.5, step: 0.05, unit: '×', def: 1,
    get: () => 1, set: (G, v) => setVar('--chat-scale', +v), _css: '--chat-scale' },
  { id: 'hud.cullHud', group: 'hud', label: '性能调试面板（F10）常显', hint: '左侧常显：剔除统计 / draw call / 三角面 / FPS / 性能总管档位（F10 也能切换）', type: 'check', def: false,
    get: (G) => !!G._cullHudWanted, set: (G, v) => { G._cullHudWanted = !!v; if (G.toggleCullHud && !!G._cullHudOn !== !!v) G.toggleCullHud(); } },

  /* ───────── 声音 ───────── */
  { id: 'audio.ambient', group: 'audio', label: '环境风声增益', hint: '低频风声循环的音量（0 关闭）；主音量在「操作与声音」页签', type: 'range', min: 0, max: 0.2, step: 0.005, unit: '', def: 0.05,
    get: (G) => +(G.sfx && G.sfx._ambGain !== undefined ? G.sfx._ambGain : 0.05), set: (G, v) => { if (G.sfx) { G.sfx._ambGain = +v; try { if (G.sfx.ctx) { G.sfx.startAmbient(); G.sfx.setAmbient(+v); } } catch (e) {} } } },

  /* ───────── 联机与网络 ───────── */
  { id: 'net.stateHz', group: 'net', label: '状态上报频率', hint: '每秒向服务器上报自己位置 / 朝向 / 动作的次数（越高别人看你越顺滑，耗流量略增）', type: 'range', min: 5, max: 30, step: 1, unit: 'Hz', def: 20,
    get: (G) => +(G.netHz || 20), set: (G, v) => { G.netHz = Math.max(5, Math.min(30, +v || 20)); } },
];

// 参数台预设（把一组参数批量写进去）
export const TUNE_PRESETS = [
  { key: 'fps', label: '🚀 流畅优先', perf: 'fps', render: { 'render.shadows': 'auto', 'render.shadowSize': 1024, 'render.post': 'off', 'render.ao': 'auto', 'render.bloom': 'auto', 'render.smaa': 'auto', 'render.fog': 0, 'render.far': 0, 'render.exposure': 0, 'perf.resScale': 0, 'perf.fpsLimit': 0, 'perf.liteFx': true, 'perf.distMul': 0.8, 'perf.lodMul': 0.85, 'perf.targetFps': 45, 'perf.minScale': 0.5 } },
  { key: 'balanced', label: '⚖ 均衡（推荐）', perf: 'balanced', render: { 'render.shadows': 'auto', 'render.shadowSize': 0, 'render.post': 'auto', 'render.ao': 'auto', 'render.aoIntensity': 0, 'render.bloom': 'auto', 'render.bloomStrength': 0, 'render.smaa': 'auto', 'render.fog': 0, 'render.far': 0, 'render.exposure': 0, 'perf.resScale': 0, 'perf.shadowEvery': 0, 'perf.fpsLimit': 0, 'perf.liteFx': false, 'perf.distMul': 1, 'perf.lodMul': 1, 'perf.targetFps': 55, 'perf.minScale': 0.6 } },
  { key: 'quality', label: '🎨 画质优先', perf: 'quality', render: { 'render.shadows': 'on', 'render.shadowSize': 2048, 'render.post': 'on', 'render.ao': 'on', 'render.aoIntensity': 0, 'render.bloom': 'on', 'render.bloomStrength': 0, 'render.smaa': 'on', 'render.fog': 0, 'render.far': 0, 'render.exposure': 0, 'perf.resScale': 1.1, 'perf.shadowEvery': 1, 'perf.fpsLimit': 0, 'perf.liteFx': false, 'perf.distMul': 1.2, 'perf.lodMul': 1.25, 'perf.targetFps': 60, 'perf.minScale': 0.75 } },
  { key: 'turbo', label: '⚡ 极限省电', perf: 'turbo', render: { 'render.shadows': 'off', 'render.post': 'off', 'render.ao': 'auto', 'render.bloom': 'auto', 'render.smaa': 'auto', 'render.fog': 0, 'render.far': 0, 'render.exposure': 0, 'perf.resScale': 0, 'perf.shadowEvery': 0, 'perf.fpsLimit': 30, 'perf.liteFx': true, 'perf.targetFps': 30, 'perf.minScale': 0.42, 'perf.distMul': 0.6, 'perf.lodMul': 0.7 } },
];

export function initTunables(G) {
  const store = loadStore();
  const list = TUNABLES;
  const byId = new Map(list.map((t) => [t.id, t]));
  const cssVals = {};

  function get(id) {
    const t = byId.get(id); if (!t) return undefined;
    if (t._css) return cssVals[id] !== undefined ? cssVals[id] : t.def;
    try { return t.get(G); } catch (e) { return t.def; }
  }
  function set(id, v, opts = {}) {
    const t = byId.get(id); if (!t) return;
    if (t.type === 'check') v = !!v;
    else if (t.type === 'range') v = +v;
    else if (t.type === 'select') { const o = t.opts || []; if (o.length && typeof o[0][0] === 'number') v = +v; }   // v4.58：只有数值选项才转数字（on/off/auto 保留字符串）
    else if (t.type === 'text') v = String(v);
    if (t._css) { cssVals[id] = v; t.set(G, v); }
    else { try { t.set(G, v); } catch (e) { console.warn('[tune] set failed', id, e); } }
    if (!opts.noSave) { store[id] = v; saveStore(store); }
  }
  function applyAll() {
    for (const t of list) {
      if (store[t.id] !== undefined) { try { set(t.id, store[t.id], { noSave: true }); } catch (e) {} }
      else if (t._css) set(t.id, t.def, { noSave: true });
    }
  }
  function reset() {
    for (const k of Object.keys(store)) delete store[k];
    saveStore(store);
    // 1) 性能总管回均衡
    if (G.perf) G.perf.setPreset('balanced');
    // 2) 渲染覆盖层回默认
    if (G.engine) { G.engine.clearOverrides(); }
    if (G.perf) { G.perf.baseOv = { shadows: null, shadowSize: 0, ao: null, aoIntensity: 0, bloom: null, bloomStrength: -1, smaa: null, fog: 0, far: 0, exposure: -1 }; G.perf.liteFx = false; G.perf.cpuLights = -1; G.perf.npcFarOv = 0; G.perf.apply(); }
    // 3) 其它子系统回默认
    if (G.cull) { G.cull.enabled = true; G.cull.autoRes = false; }
    if (G.sfx) { try { G.sfx._ambGain = 0.05; if (G.sfx.ctx) { G.sfx.startAmbient(); G.sfx.setAmbient(0.05); } } catch (e) {} }
    G.netHz = 20;
    G._cullHudWanted = false; if (G._cullHudOn && G.toggleCullHud) G.toggleCullHud();
    for (const t of list) if (t._css) { cssVals[t.id] = t.def; t.set(G, t.def); }
  }
  function applyPreset(key) {
    const p = TUNE_PRESETS.find((x) => x.key === key); if (!p) return;
    if (p.perf && G.perf) G.perf.setPreset(p.perf);
    if (p.render) for (const [id, v] of Object.entries(p.render)) set(id, v);
    // 同步 perf.cfg 到 store
    if (G.perf) for (const [k, v] of Object.entries(G.perf.cfg)) { store['perf.' + k] = v; }
    saveStore(store);
  }
  function changedCount() { return Object.keys(store).length; }
  function describe(id) { const t = byId.get(id); return t ? `${t.label}${t.hint ? ' — ' + t.hint : ''}` : ''; }
  return { list, byId, groups: TUNE_GROUPS, values: store, get, set, applyAll, reset, applyPreset, changedCount, describe };
}
