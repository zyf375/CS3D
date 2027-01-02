// 入口：加载 → 菜单 → 联机 / 单机训练场 → 主循环
import { Engine } from './engine.js';
import { buildTextures } from './textures.js';
import { GameMap } from './map.js';
import { Effects } from './effects.js';
import { Sfx } from './audio.js';
import { RemoteManager } from './remote.js';
import { Player } from './player.js';
import { Hud } from './hud.js';
import { Net } from './net.js';
import { P2PManager } from './p2p.js';   // v3.2：P2P 直连网络层（WebRTC DataChannel · 房间信令）
import { Physics } from './physics.js';
import { EngineCore } from './engcore.js';   // v4.72：统一物理 / 渲染引擎管理层（静态碰撞去重 · 材质摩擦表 · 自适应求解 · 灯光预算 · 渲染统计）
import { WEAPONS, WEAPON_IDS } from './weapons.js';
import { ItemSystem } from './items.js';
import { ROLES, ROLE_ORDER, DEFAULT_ROLE } from './roles.js';
import { VehicleManager } from './vehicles.js';
import { PoliceSystem } from './police.js';
import { NpcSystem } from './npc.js';
import { TradeSystem } from './trade.js';   // v4.13：NPC 交易（随身摊 / 买卖 / 好感 / 邀请上车）
import { NpcInteractSystem } from './npcinteract.js';   // v4.48：NPC 职业交互（28 类职业专属动作 + 城市动态情报）
import { TerrorIndustry } from './terror.js';   // v4.14：T 组织产业网络（8 处据点）+ 支援呼叫（援军 / 补给 / 空投 / 火力覆盖）
import { CopBuddySystem } from './copbuddy.js';   // v4.15：警察局 · 警员跟班派遣（山脊新城警察局东门外派遣亭 · F 申请 · 持枪跟班）
import { SpeedoSystem, speedMulLabel } from './speedo.js';
import { VehPhysSystem } from './vehphys.js';   // v4.41：载具物理 2.0（功率/变速箱/电子油门/氮气）
import { VehFxSystem } from './vehfx.js';      // v4.41：载具加速动画（抬头侧倾/氮气火焰/轮胎烟/镜头）   // v4.40：载具速率（驾驶速度表 HUD + 速率倍率设置）
import { VehicleDamageSystem } from './vehdmg.js';   // v4.16：载具耐久 / 破碎 / 车窗可碎 / 车内乘员可击杀（+ 水上载具快艇 / 游艇）
import { RailsSystem } from './rails.js';
import { CpuFast } from './cpufast.js';   // v4.22：CPU 极速渲染优化器（PBR→Lambert 材质降级 + 点光源限流）
import { UiHub } from './uihub.js';   // v4.73：操作界面 2.0（按键指南 F1 / 准星 2.0 / HUD 自适应 / 快捷按键条 / 界面设置）
import { LogicPro } from './logicpro.js';   // v4.73：游戏逻辑 2.0（伤害数字 / 连杀多杀 / 自动换弹 / 自动切副武器 / 低血提示）
import { AuthorCard } from './authorcard.js';   // v4.74：作者名片（关于作者 zyf · GitHub @zyf375）
import { SaveSystem } from './save.js';   // v4.25：单机 / 故事模式存档（自动 · 快速 F5/F8 · 3 手动槽位）
import { CullSystem, setActiveCull } from './culling.js';   // v4.20：渲染剔除（InstancedMesh 空间分块 + 视锥/距离剔除 + 自适应分辨率）   // v4.17：列车乘坐（地铁 1/2 号线 + 有轨电车 T1 + 复古蒸汽观光火车 S1）
import { FastWorld } from './fastworld.js';   // v4.22：极速世界（角色 LOD + 静态合批 + 可破坏件/小物件视距剔除）
import { probeGPU, recommendQuality, gpuStatusText, GPU_QUALITIES, QUALITY_LABEL } from './gpu.js';   // v4.28：GPU 渲染探测 / 画质推荐 / 首页渲染条
import { DestructSystem } from './destruct.js';   // v2.0：可破坏场景
import { ProjectileEngine } from './projectiles.js';   // v4.30：弹射物引擎 2.0（子弹弹道 / 火箭弹 / 榴弹）
import { BuildSystem } from './build.js';        // v2.0：搭建掩体
import { StorySystem, CHAPTERS as STORY_CHAPTERS } from './story.js';         // v2.6：故事模式《黑箱档案》 · v4.43 章列表由 CHAPTERS 派生
import { QuestSystem, TIDE_CHAPTERS } from './quest.js';   // v4.18：《潮汐之钥》剧情战役（跨海大桥 / 雾隐岛 / 能力门控 / 细胞回廊 / 隐藏剧情）
import { TombSystem } from './tomb.js';           // v2.6：寻墓模式
import { TrenchSystem } from './trench.js';       // v2.6：阵地战
import { MODE_INFO, MP_MODES } from './modes.js'; // v2.6：玩法模式说明
import { ServiceSystem } from './services.js';    // v2.8：功能性建筑办事交互
import { ZoneBldSystem } from './zonebld.js';   // v4.71：新地图可进入建筑交互终端（港务调度/冷链温控/总装检测/航天任务/科普导览/酒馆吧台/修道院烛台/档案馆检索）
import { CivicSystem } from './civicpro.js';    // v4.68：公共服务建筑群 1.0 —— 学校 / 图书馆 / 公用电话亭（真能用）
import { MapManager, mapShortName, mapName, MAP_IDS, mapDef, MAPS } from './mapmgr.js';   // v4.69：多地图系统 + 地图管理器（战区边界 / 出生点 / 环境天气 / 联机地图同步）    // v4.68：公共服务建筑群 1.0 —— 学校 / 图书馆 / 公用电话亭（真能用）
import { CityLife } from './citylife.js';
import { StreetFolk } from './streetfolk.js';     // v4.32：街头职业（摊贩 / 乞丐 / 艺人 / 擦鞋匠 / 卖报人 / 算命 / 画师 / 协管 / 摄影 / 外卖 / 遛狗人）+ 摊位模型
import { StreetProps } from './streetprops.js';   // v4.32：城市街头杂物扩容（InstancedMesh 批量摆放 ~640 件：纸箱 / 筐 / 托盘 / 垃圾袋 / 购物车 / 水马 / A 字招牌 / 轮胎 …）
import { buildCityUpgrade } from './cityupgrade.js';   // v4.62：城市布局 6.0 —— 街角口袋花园 / 人行道林荫树阵 / 路口黄色网格禁停区
import { buildCityLayout7 } from './citylayout7.js';   // v4.66：城市布局 7.0 —— 社区运动场 / 健身角 / 便民服务亭与快递柜
import { bindElevators, elevatorPrompt, elevatorTryUse, updateElevators } from './elevators.js';   // v4.47：电梯系统运行时
import { createStationLife } from './stationlife.js';   // v4.47：地铁站内全交互（售票机/售货机/长椅/问询处/闸机/寄存柜…）
import { createNpcSocial } from './npcchat.js';   // v4.52：活城 3.0 —— NPC 之间交谈（3D 气泡 / 串门搭话 / 接电话 / 招呼玩家 / 城市动态话题）
import { createUndergroundLife } from './uglife.js';   // v4.51：地下城 3.0 —— B1–B4 全域 50 个可交互物件 + 氛围装饰（祭坛解谜）
import { createRelicGate } from './relicgate.js';   // v4.61：远古遗迹封印门 —— 三把远古古钥 + 泵房楼梯石门 / 升降机封印
import { RoofPro } from './roofpro.js';
import { TowerPro } from './towerpro.js';   // v4.39：高楼电梯 / 自动扶梯交互   // v4.8：屋顶交互（观光电梯上/下楼 + 屋顶防空炮操控）          // v4.6：城市生活 —— 更多街道家具 / 可交互物件（消防栓 · 长椅 · 躺椅 · 售货机 …）/ 水效果 / 姿态
import { InteriorLights } from './interiors.js';   // v2.9：室内灯光池（2 盏点光源跟随玩家所在楼栋）
import { Spectator } from './spectator.js';       // v3.3：观战系统（自由飞行 / 跟随视角 / 观战面板）
import { CHARM_MAP, MAX_CHARMS } from './charms.js';   // v3.5：徽章系统（技能即徽章）
import { C4System } from './c4.js';                // v3.7：C4 爆破系统（埋设 / 拆除 / 倒计时 / 爆炸）
import { HazardSystem } from './hazard.js';        // v4.31：燃烧 / 爆炸 / 打碎 统一危险系统（火格蔓延 · 预设爆炸 · 破片 · 连锁 · 裂痕）
import { buildCoastPro } from './coastpro.js';   // v4.11：周边地标 2.0（岬角 / 离岛 / 远海岛屿群 / 海上设施）
import { buildCyberpunk } from './cyberpunk.js';   // v4.9：赛博朋克城市层（霓虹灯带 / 错落楼冠 / 全息招牌 / 天轨车流 / 霓虹雨 / 双语路牌 / 导视光柱）
import { PerfGovernor, PERF_INFO, PERF_PRESETS, PERF_PRESET_LIST } from './perf.js';   // v4.58：渲染加速 3.0 · 性能总管
import { initTunables, TUNE_INFO, TUNE_GROUPS, TUNE_PRESETS } from './tunables.js';     // v4.58：全能参数台

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const LS = {
  get(k, d) { try { const v = localStorage.getItem('cs3d_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('cs3d_' + k, JSON.stringify(v)); } catch (e) {} },
};
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

const G = {
  active: false, solo: false, phase: 'waiting', myId: '', team: 'T',
  engine: null, map: null, effects: null, sfx: null, physics: null, remote: null, player: null, hud: null, net: null,
  stateAcc: 0, last: 0, frames: 0, fpsAcc: 0,
  items: null, vehicles: null,
  mode: 'classic', tomb: null, trench: null, story: null,   // v2.6：玩法模式（classic/tomb/trench/solo/story）
  p2p: null, p2pWanted: true, netPanelOpen: false, netHudT: 0,   // v3.2：P2P 直连 / 网络面板
  spec: false, spectator: null,                                   // v3.3：观战模式（spec 席位 + 观战相机）
  perf: null, tune: null, netHz: 20, _cullHudWanted: false,       // v4.58：性能总管 / 全能参数台 / 状态上报频率
};

/* ══════════════════════ v4.28：GPU 渲染 / 首页画质调整（顶部渲染条 + 实测帧率自动选档） ══════════════════════ */
let _bench = { on: false, queue: [], idx: 0, settleUntil: 0, measStart: 0, frames: 0, results: [] };

// 统一切换画质：GPU 档（low / medium / high / ultra）或 CPU 极速档（cpu）→ 引擎 / 剔除 / CPU 降级 / 极速世界 / 首页 UI 全部同步
function applyRender(key, opts = {}) {
  if (!G.engine || !key) return;
  const k = (key === 'cpu' || GPU_QUALITIES.includes(key)) ? key : G.quality;
  if (k !== 'cpu') G._gpuQ = k;
  LS.set('quality', k);
  G.engine.setQuality(k);
  G.quality = G.engine.qualityKey;
  if (G.cull) { G.cull.setQuality(k); G.cull._resScale = 1; G.cull._applyRes(); }   // v4.20：剔除视距 + 自适应分辨率随画质档位
  document.body.classList.toggle('cpu-mode', k === 'cpu');
  if (G.cpu) G.cpu.setEnabled(k === 'cpu');   // v4.22：材质降级 / 点光限流随画质档位开关
  if (G.fast) G.fast.refresh();               // v4.22：极速世界参数随画质档位切换
  // v4.36：渲染加速 2.0 —— 角色 / 行人距离 LOD 档位（与 fastworld 的 charFar 对齐：超出后模型已停放/替身化，不再逐帧做动画）
  const _lodFar = { cpu: 18, low: 102, medium: 132, high: 162, ultra: 182 }[k] || 160;
  if (G.remote) G.remote.lodNear2 = _lodFar * _lodFar;
  if (G.npcs) { G.npcs.far2 = (k === 'cpu' ? 30 : 60) ** 2; G.npcs.farEvery = k === 'cpu' ? 5 : 3; }
  if (G.social) G.social.setQuality(k);   // v4.52：NPC 交谈距离 / 并行场次随画质档
  // v4.36：CPU 档关闭全屏雨丝 / 浮尘粒子（每帧 2 个全屏透明叠加层在软件渲染里很贵）
  if (G.cyber && G.cyber.setLite) G.cyber.setLite(k === 'cpu');
  if (G.effects && G.effects.setLite) G.effects.setLite(k === 'cpu');
  if (G.perf) G.perf.rebase();   // v4.58：渲染加速 3.0 —— 换画质档后重算覆盖层（分辨率 / 阴影间隔 / 视距 / LOD 倍率 / 自动降档）
  if (G.ecore) G.ecore.setQuality(k);   // v4.72：统一物理 / 渲染引擎 —— 物理预算 + 静态灯光预算 + 求解预算随画质档统一切换
  syncGpuBar();
  if (G._tuneRefresh) G._tuneRefresh();
  if (!opts.silent && G.active && G.hud) G.hud.notify(k === 'cpu' ? '⚡ 已切到 CPU 极速档（软件渲染 · 5~10+ FPS）' : `🖥 已切到 GPU 渲染 · 画质：${QUALITY_LABEL[k]}`, 'info');
}

// 刷新首页渲染条（模式按钮 / 画质按钮 / GPU 状态 / 下拉框同步）
function syncGpuBar() {
  const bar = $('gpu-bar'); if (!bar) return;
  const q = G.quality, cpu = q === 'cpu';
  bar.dataset.mode = cpu ? 'cpu' : 'gpu';
  bar.querySelectorAll('#render-mode-btns button').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'cpu') === cpu));
  bar.querySelectorAll('#gpu-quality-btns button').forEach((b) => { b.classList.toggle('on', !cpu && b.dataset.q === q); b.classList.toggle('dim', cpu); });
  const sel = $('quality-select'); if (sel && [...sel.options].some((o) => o.value === q)) sel.value = q;
  const p = G.gpu || {};
  const st = gpuStatusText(p, q);
  const dot = $('gpu-dot'), nm = $('gpu-name');
  if (dot) dot.className = 'gpu-dot ' + st.cls;
  if (nm) nm.textContent = st.text;
  const rb = $('gpu-reco'); if (rb) { const rq = recommendQuality(p); rb.textContent = '推荐：' + (rq === 'cpu' ? 'CPU 极速' : 'GPU · ' + QUALITY_LABEL[rq]); }
}

function setupGpuBar() {
  if (!G.gpu) G.gpu = (G.engine && G.engine.gpu) || probeGPU();
  document.querySelectorAll('#render-mode-btns button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.mode === 'cpu') { applyRender('cpu'); return; }
    let want = G._gpuQ;
    if (!want) { const r = recommendQuality(G.gpu); want = (r === 'cpu' || !GPU_QUALITIES.includes(r)) ? 'high' : r; }
    applyRender(want);
  }));
  document.querySelectorAll('#gpu-quality-btns button').forEach((b) => b.addEventListener('click', () => applyRender(b.dataset.q)));
  const bb = $('btn-bench'); if (bb) bb.addEventListener('click', runAutoBench);
  syncGpuBar();
}

// 首页「实测帧率 · 自动选画质」：逐个档位试跑 1 秒，按实测 FPS 选「≥45 FPS 里画质最高的档」，都不达标就选 FPS 最高的（GPU 档 <10 FPS 自动退 CPU 极速）
function runAutoBench() {
  if (_bench.on || !G.engine) return;
  const p = G.gpu || {};
  const cur = G.quality;
  const base = (p.tier === 'soft') ? ['cpu', 'low'] : ['high', 'medium', 'low', 'ultra'];
  const order = base.includes(cur) ? base : [cur, ...base];
  _bench = { on: true, queue: order, idx: 0, settleUntil: 0, measStart: 0, frames: 0, results: [] };
  const bb = $('btn-bench'); if (bb) { bb.disabled = true; bb.classList.add('busy'); }
  _benchNext();
}
function _benchNext() {
  const tip = $('bench-tip');
  if (_bench.idx >= _bench.queue.length) { _benchDone(); return; }
  const key = _bench.queue[_bench.idx];
  applyRender(key, { silent: true });
  _bench.settleUntil = performance.now() + 500; _bench.measStart = 0; _bench.frames = 0;
  if (tip) tip.textContent = `⏱ 实测中 ${_bench.idx + 1}/${_bench.queue.length}：${key === 'cpu' ? 'CPU 极速' : 'GPU · ' + QUALITY_LABEL[key]}…`;
}
function _benchTick(now) {
  if (!_bench.on || now < _bench.settleUntil) return;
  if (!_bench.measStart) { _bench.measStart = now; _bench.frames = 0; return; }
  _bench.frames++;
  const el = now - _bench.measStart;
  if (el >= 1000) {
    _bench.results.push({ key: _bench.queue[_bench.idx], fps: Math.round(_bench.frames * 1000 / el * 10) / 10 });
    _bench.idx++; _benchNext();
  }
}
function _benchDone() {
  _bench.on = false;
  const bb = $('btn-bench'); if (bb) { bb.disabled = false; bb.classList.remove('busy'); }
  const R = _bench.results, tip = $('bench-tip');
  if (!R.length) { if (tip) tip.textContent = '测速失败，请重试'; return; }
  let pick = R[0].key;
  const good = R.filter((r) => r.fps >= 45);
  if (good.length) { good.sort((a, b) => (GPU_QUALITIES.indexOf(b.key) - GPU_QUALITIES.indexOf(a.key)) || (b.fps - a.fps)); pick = good[0].key; }
  else pick = R.slice().sort((a, b) => b.fps - a.fps)[0].key;
  const pr = R.find((r) => r.key === pick), cr = R.find((r) => r.key === 'cpu');
  if (pick !== 'cpu' && pr && pr.fps < 10 && cr && cr.fps > pr.fps) pick = 'cpu';
  applyRender(pick, { silent: true });
  if (tip) tip.textContent = '📊 ' + R.map((r) => `${r.key === 'cpu' ? 'CPU' : QUALITY_LABEL[r.key]} ${r.fps}fps`).join(' · ') + ' → 已选 ' + (pick === 'cpu' ? 'CPU 极速' : 'GPU · ' + QUALITY_LABEL[pick]);
  G.lastBench = { results: R.slice(), pick, at: Date.now() };
}

/* ══════════════════════ v4.37：设置页 / 精简主菜单视图 / 帧率角标 ══════════════════════ */
let _fpsFrames = 0, _fpsT = 0;

// 主菜单视图切换：首页（开始游戏 / 玩法 / 剧情） ↔ 联机大厅子页
function setMenuView(v) {
  const home = $('home-view'), lan = $('lan-view');
  if (home) home.classList.toggle('hidden', v !== 'home');
  if (lan) lan.classList.toggle('hidden', v !== 'lan');
}
// 设置页：分页切换 / 打开 / 关闭
function switchSettingsTab(tab) {
  document.querySelectorAll('#st-nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('#settings-page .st-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== tab));
}
function openSettings(tab) {
  const page = $('settings-page'); if (!page) return;
  page.classList.remove('hidden');
  switchSettingsTab(tab || 'render');
  syncGpuBar();
  if (G._tuneRefresh) G._tuneRefresh();
}
function closeSettings() { const page = $('settings-page'); if (page) page.classList.add('hidden'); }
const settingsOpen = () => { const p = $('settings-page'); return !!(p && !p.classList.contains('hidden')); };

// 视野 FOV（65~105，默认 75；开镜缩放不受影响）
function applyFov(v) {
  v = Math.max(65, Math.min(105, Math.round(parseFloat(v) || 75)));
  LS.set('fov', v);
  if (G.player) {
    G.player.baseFov = v;
    const tf = v / (G.player.scopeLevel ? G.player.scopeZoom : 1);
    G.player.fov = tf; G.player.camera.fov = tf; G.player.camera.updateProjectionMatrix();
  }
  const el = $('fov-val'); if (el) el.textContent = v + '°';
  const inp = $('fov-input'); if (inp && Math.abs(+inp.value - v) > 0.01) inp.value = v;
}
// 帧率角标（HUD 右上角，每秒刷新 2 次）
function applyShowFps(on) {
  G.showFps = !!on;
  LS.set('showfps', G.showFps);
  const c = $('fps-chip');
  if (c) { c.classList.toggle('hidden', !G.showFps); if (!G.showFps) c.textContent = ''; }
  _fpsFrames = 0; _fpsT = 0;
}
function tickFpsChip(now) {
  if (!G.showFps) return;
  _fpsFrames++;
  if (!_fpsT) { _fpsT = now; return; }
  const el = now - _fpsT;
  if (el >= 500) {
    if (el > 3000) { _fpsFrames = 0; _fpsT = now; return; }   // 标签页切后台 / 长时间没出帧：丢弃这段，避免显示 "0 FPS"
    const f = Math.round(_fpsFrames * 1000 / el);
    const ms = (el / Math.max(1, _fpsFrames)).toFixed(0);
    const c = $('fps-chip');
    if (c) { c.textContent = `${f} FPS · ${ms} ms`; c.classList.remove('hidden'); c.classList.toggle('low', f < 25 && f >= 10); c.classList.toggle('bad', f < 10); }
    _fpsFrames = 0; _fpsT = now;
  }
}
// 恢复默认设置（保留昵称 / 房间 / 阵营 / 职业 / 存档）
function resetSettings() {
  const defQ = (G.gpu && G.gpu.tier === 'soft') ? 'cpu' : 'high';
  applyRender(defQ);
  if (G.player) { G.player.sensitivity = 1; LS.set('sens', 1); $('sens-input').value = 1; $('sens-val').textContent = '1.00'; }
  applyFov(75);
  G.sfx.setVolume(0.7); LS.set('vol', 0.7); $('vol-input').value = 0.7; $('vol-val').textContent = '70%';
  applyShowFps(false); const fc = $('showfps-check'); if (fc) fc.checked = false;
  if (G.speedo) G.speedo.setMul(1); LS.set('vehspeed', 1); { const vi = $('vehspeed-input'); if (vi) vi.value = 1; const vl = $('vehspeed-val'); if (vl) vl.textContent = '1.00× · 标准'; }
  G.p2pWanted = true; LS.set('p2p', true); const pc = $('p2p-check'); if (pc) pc.checked = true;
  G.stunWanted = false; LS.set('stun', false); const sc = $('stun-check'); if (sc) sc.checked = false;
  if (G.p2p) G.p2p.setStun(false);
  const sp = $('spec-check'); if (sp) sp.checked = false;
  if (G.tune) G.tune.reset();   // v4.58：全能参数台也一起回默认
  if (G.uihub) G.uihub.reset();   // v4.73：操作界面 2.0 回默认
  if (G._tuneRefresh) G._tuneRefresh();
  const tip = $('bench-tip'); if (tip) tip.textContent = '已恢复默认设置（昵称 / 房间 / 存档已保留）';
}
function setupSettings() {
  const page = $('settings-page');
  if (!page) return;
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('btn-open-settings', () => openSettings('render'));
  on('btn-pause-settings', (e) => { e.stopPropagation(); openSettings('render'); });
  on('btn-open-help', () => { if (G.uihub) G.uihub.openHelp(); });   // v4.73：主菜单 → 全屏按键指南
  on('btn-pause-help', (e) => { e.stopPropagation(); if (G.uihub) G.uihub.openHelp(); });   // v4.73：暂停面板 → 全屏按键指南
  on('btn-open-author', () => { if (G.author) G.author.open(); });   // v4.74：主菜单 → 作者名片
  on('btn-settings-close', () => closeSettings());
  on('btn-open-lan', () => setMenuView('lan'));
  on('btn-lan-more', () => setMenuView('lan'));
  on('btn-settings-lan', () => { closeSettings(); if (!G.active) setMenuView('lan'); else G.hud && G.hud.notify('联机大厅在主菜单里打开（返回主菜单后可见）', 'info'); });
  on('btn-lan-back', () => setMenuView('home'));
  on('btn-settings-reset', resetSettings);
  document.querySelectorAll('#st-nav button').forEach((b) => b.addEventListener('click', () => switchSettingsTab(b.dataset.tab)));
  const fovInp = $('fov-input'); if (fovInp) fovInp.addEventListener('input', (e) => applyFov(e.target.value));
  const fpsCk = $('showfps-check'); if (fpsCk) fpsCk.addEventListener('change', () => applyShowFps(fpsCk.checked));
  buildTunePane();   // v4.58：全能参数台（性能 / 画面 / 界面 / 声音 / 联机 全量参数）
  if (G.uihub) { const cp = document.querySelector('#settings-page .st-pane[data-pane="control"]'); if (cp) G.uihub.mountSettings(cp); }   // v4.73：操作界面 2.0 设置块（准星 / HUD 缩放 / 快捷键条 / 自动换弹 / 自动切副武器 / 伤害数字）
  // Esc：优先关闭设置页（捕获阶段拦截，避免同时触发游戏内 Esc 释放鼠标等逻辑）
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsOpen()) { e.stopImmediatePropagation(); e.preventDefault(); closeSettings(); }
  }, true);
  setMenuView('home');
}

/* ══════════════════════ v4.58：全能参数台 UI（设置页「🎛 参数」页签） ══════════════════════ */
let _tuneRows = {};        // id → { row, ctl, valEl }
function _tuneFmt(t, v) {
  if (t.fmt) return t.fmt(v);
  if (t.type === 'check') return v ? '开' : '关';
  if (t.type === 'select') { const o = (t.opts || []).find((x) => String(x[0]) === String(v)); return o ? o[1] : String(v); }
  if (t.type === 'range') return (typeof v === 'number' ? (Math.abs(v) < 1 && t.step < 0.01 ? (+v).toFixed(4) : (t.step < 0.01 ? (+v).toFixed(3) : (+v).toFixed(2))) : v) + (t.unit ? ' ' + t.unit : '');
  return String(v);
}
function _buildTuneRow(t) {
  const row = document.createElement('div'); row.className = 'tune-row'; row.dataset.id = t.id;
  row.dataset.search = (t.label + ' ' + (t.hint || '') + ' ' + t.id).toLowerCase();
  const lbl = document.createElement('div'); lbl.className = 'tune-lbl';
  lbl.innerHTML = `<b>${t.label}</b>${t.hint ? `<em>${t.hint}</em>` : ''}`;
  const ctlBox = document.createElement('div'); ctlBox.className = 'tune-ctl';
  const valEl = document.createElement('span'); valEl.className = 'tune-val';
  let ctl;
  const cur = G.tune.get(t.id);
  if (t.type === 'range') {
    ctl = document.createElement('input'); ctl.type = 'range'; ctl.min = t.min; ctl.max = t.max; ctl.step = t.step; ctl.value = cur;
    ctl.addEventListener('input', () => {
      const v = +ctl.value; valEl.textContent = _tuneFmt(t, v); row.classList.add('changed');
      clearTimeout(row._t); row._t = setTimeout(() => G.tune.set(t.id, v), 45);
    });
  } else if (t.type === 'check') {
    ctl = document.createElement('input'); ctl.type = 'checkbox'; ctl.checked = !!cur;
    ctl.addEventListener('change', () => { G.tune.set(t.id, ctl.checked); valEl.textContent = _tuneFmt(t, ctl.checked); row.classList.add('changed'); });
  } else {
    ctl = document.createElement('select');
    for (const [v, txt] of (t.opts || [])) { const o = document.createElement('option'); o.value = v; o.textContent = txt; ctl.appendChild(o); }
    ctl.value = cur;
    ctl.addEventListener('change', () => {
      const v = (t.type === 'select' && (t.opts || []).length && typeof (t.opts[0][0]) === 'number') ? +ctl.value : ctl.value;
      G.tune.set(t.id, v); valEl.textContent = _tuneFmt(t, v); row.classList.add('changed');
    });
  }
  valEl.textContent = _tuneFmt(t, cur);
  ctlBox.appendChild(ctl); ctlBox.appendChild(valEl);
  row.appendChild(lbl); row.appendChild(ctlBox);
  _tuneRows[t.id] = { row, ctl, valEl, t };
  return row;
}
function _tuneRefresh() {
  if (!G.tune) return;
  for (const id of Object.keys(_tuneRows)) {
    const r = _tuneRows[id]; if (!r) continue;
    const v = G.tune.get(id);
    if (r.t.type === 'check') r.ctl.checked = !!v; else r.ctl.value = v;
    r.valEl.textContent = _tuneFmt(r.t, v);
  }
  const ts = $('tune-status'); if (ts && G.perf) ts.textContent = G.perf.text();
  const cnt = $('tune-count'); if (cnt) cnt.textContent = `共 ${G.tune.list.length} 项参数 · 已自定义 ${G.tune.changedCount()} 项`;
  document.querySelectorAll('.tune-preset').forEach((b) => b.classList.toggle('on', false));
}
function buildTunePane() {
  const host = $('tune-body'); if (!host || !G.tune) return;
  host.innerHTML = ''; _tuneRows = {};
  // 预设按钮行
  const pre = document.createElement('div'); pre.className = 'tune-presets';
  for (const p of TUNE_PRESETS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tune-preset'; b.textContent = p.label;
    b.addEventListener('click', () => {
      G.tune.applyPreset(p.key); _tuneRefresh();
      document.querySelectorAll('.tune-preset').forEach((x) => x.classList.toggle('on', x === b));
      if (G.hud) G.hud.notify(`已应用参数预设：${p.label}`, 'info');
    });
    pre.appendChild(b);
  }
  const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tune-preset danger'; rb.textContent = '↺ 恢复全部默认';
  rb.addEventListener('click', () => { G.tune.reset(); _tuneRefresh(); if (G.hud) G.hud.notify('全能参数台已恢复全部默认', 'info'); });
  pre.appendChild(rb);
  host.appendChild(pre);
  // 搜索框
  const srch = document.createElement('input'); srch.id = 'tune-search'; srch.type = 'search'; srch.placeholder = '🔍 搜索参数（如：阴影 / 分辨率 / 雷达 / 视距 / 帧率 / 联机）…';
  srch.addEventListener('input', () => {
    const q = srch.value.trim().toLowerCase();
    for (const id of Object.keys(_tuneRows)) {
      const r = _tuneRows[id]; r.row.classList.toggle('hidden', !!q && !r.row.dataset.search.includes(q));
    }
    host.querySelectorAll('.tune-group').forEach((g) => {
      const any = [...g.querySelectorAll('.tune-row')].some((r) => !r.classList.contains('hidden'));
      g.classList.toggle('hidden', !!q && !any);
    });
  });
  host.appendChild(srch);
  // 分组
  for (const g of TUNE_GROUPS) {
    const items = G.tune.list.filter((t) => t.group === g.id);
    const sec = document.createElement('section'); sec.className = 'tune-group';
    const h = document.createElement('h5'); h.textContent = `${g.name} · ${items.length} 项`; sec.appendChild(h);
    for (const t of items) sec.appendChild(_buildTuneRow(t));
    host.appendChild(sec);
  }
  const foot = document.createElement('div'); foot.className = 'tune-foot';
  foot.innerHTML = '💡 所有参数改动立即生效并自动保存在本机；鼠标灵敏度 / 视野 / 载具速率 / 主音量 / P2P 在「操作与声音」页签。';
  host.appendChild(foot);
  G._tuneRefresh = _tuneRefresh;
  _tuneRefresh();
}

/* ══════════════════════ v4.58：联机暂停面板（改名 / 换队 / 转职 / 成员 / 请求平衡） ══════════════════════ */
function mpSend(obj) {
  if (G.net && G.net.connected) { try { G.net.send(obj); return true; } catch (e) {} }
  if (G.hud) G.hud.notify('未连接服务器，操作未发送', 'warn');
  return false;
}
/* v4.70：房间地图被房主切换时的顶部提示条（倒计时自动切换 + 立即切换 / 留在此图） */
function hideMapSwitch() { const b = $('map-switch'); if (b) b.classList.add('hidden'); clearTimeout(showMapSwitch._t); }
function showMapSwitch(m, delay, doSwitch) {
  const bar = $('map-switch'); if (!bar) return;
  bar.classList.remove('hidden');
  const sec = Math.round(delay / 100) / 10;
  const txt = $('ms-text');
  if (txt) txt.textContent = `🗺 房主 ${m.by || '—'} 把房间地图切换为「${m.mapName || mapName(m.map)}」${m.forcedMode ? ' · 模式已切回经典团战' : ''} · ${sec} 秒后自动切图并重新加入（当前局作废）`;
  const go = $('ms-go'); if (go) go.onclick = () => { hideMapSwitch(); if (G._mapSwitchTimer) { clearTimeout(G._mapSwitchTimer); G._mapSwitchTimer = null; } doSwitch(); };
  const later = $('ms-later'); if (later) later.onclick = () => {
    hideMapSwitch(); if (G._mapSwitchTimer) { clearTimeout(G._mapSwitchTimer); G._mapSwitchTimer = null; }
    if (G.hud) G.hud.notify('已取消自动切图：你仍停留在当前地图，下次加入房间时会自动匹配房间地图', 'warn');
  };
  clearTimeout(showMapSwitch._t);
  showMapSwitch._t = setTimeout(() => { hideMapSwitch(); }, delay + 300);
}
function refreshPauseMp() {
  const box = $('pause-mp'); if (!box) return;
  const on = !!(G.active && !G.solo && !G.spec && G.net);
  box.classList.toggle('hidden', !on);
  if (!on) return;
  const roster = G._roster || [];
  const me = roster.find((p) => p.id === G.myId);
  if (me) { if (me.team && me.team !== 'SPEC') G.team = me.team; if (me.name) G.myName = me.name; }
  const team = (me && me.team) || G.team;
  const pend = (me && me.pendingTeam) || '';
  const inp = $('pm-name'); if (inp) { inp.value = ''; inp.placeholder = `当前：${G.myName || ''}（新昵称 ≤12 字）`; }
  document.querySelectorAll('#pm-teams button').forEach((b) => {
    const t = b.dataset.team;
    b.classList.toggle('on', t === team && !pend);
    b.classList.toggle('pend', t === pend);
    b.classList.toggle('dim', t !== team && t !== pend);
  });
  const tip = $('pm-team-tip');
  const alive = !!(G.player && G.player.alive);
  if (tip) {
    if (pend) tip.textContent = `⏳ 已预约 → ${pend === 'T' ? '恐怖分子 T' : '反恐精英 CT'}（阵亡重生 / 下一局生效）· 再点一次本方阵营可取消`;
    else if (G.phase === 'live' && alive) tip.textContent = '回合进行中：换队从阵亡重生 / 下一局起生效（立即改扣命，不瞬移）';
    else tip.textContent = '现在换队立即生效（手动选边后不再被自动平衡搬走）';
  }
  const rolesBox = $('pm-roles');
  if (rolesBox) {
    const roleOk = (G.phase === 'waiting' || G.phase === 'end' || !alive);
    const cur = (me && me.role) || (G.player && G.player.role) || DEFAULT_ROLE;
    rolesBox.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.role === cur);
      b.disabled = !roleOk;
      b.title = roleOk ? '点击转职' : '只能在等待期 / 结算期 / 阵亡等待重生时转职';
    });
    const rt = $('pm-role-tip');
    if (rt) rt.textContent = roleOk ? '点击即转职（立即生效）' : '存活对局中不能转职 · 阵亡重生后或下一局可转';
  }
  const pc = $('pm-count');
  if (pc) { const tN = roster.filter((q) => q.team === 'T').length, cN = roster.filter((q) => q.team === 'CT').length; pc.textContent = `T ${tN} : ${cN} CT`; }
  const info = $('pm-room-info');
  if (info) {
    const mi = (typeof MODE_INFO !== 'undefined' && MODE_INFO[G.mode]) ? MODE_INFO[G.mode] : null;
    const rtt = (G.net && G.net.rtt) ? Math.round(G.net.rtt) + 'ms' : '—';
    info.textContent = `房间 ${G.hud.roomId || '?'} · ${mi ? mi.icon + ' ' + mi.name : G.mode} · ${G.phase === 'live' ? '对战中' : G.phase === 'end' ? '结算中' : '等待中'} · RTT ${rtt} · ${roster.length} 人`;
  }
  // v4.70：房间地图管理（房主可在等待期 / 结算期换图；换图后全员自动切图重连）
  const mapCur = $('pm-map-cur'), mapSel = $('pm-map-sel'), mapTip = $('pm-map-tip');
  if (mapSel) {
    if (!mapSel.options.length) mapSel.innerHTML = MAP_IDS.map((id) => { const d = mapDef(id); return `<option value="${id}">${d ? d.icon + ' ' + d.name : id}</option>`; }).join('');
    const cur = G.roomMap || (G.mapDef && G.mapDef.id) || MapManager.currentId || 'neon';
    mapSel.value = cur;
    mapSel.disabled = !G.isHost || G.phase === 'live';
    const cd = mapDef(cur) || {};
    if (mapCur) mapCur.textContent = `${cd.icon || '🗺'} ${escHtml(mapName(cur))}`;
    if (mapTip) mapTip.textContent = !G.isHost
      ? `👑 只有房主可以换图（当前房主：${G.hostName || '—'}）；房主换图后你会自动切图并重连`
      : G.phase === 'live' ? '回合进行中不能换图 —— 等本局结束进入等待期 / 结算期再切'
      : '👑 你是房主：换图后房间内所有玩家自动切图并重新加入（当前局作废）；战区地图只支持经典团战';
  }
  const list = $('pm-members');
  if (list) {
    const arr = roster.slice().sort((a, b) => (a.team === b.team ? (b.score - a.score) : (a.team === 'T' ? -1 : 1)));
    list.innerHTML = arr.map((p) => {
      const rd = ROLES[p.role] || ROLES[DEFAULT_ROLE] || {};
      const cls = p.team === 'T' ? 'tm-t' : 'tm-ct';
      const self = p.id === G.myId ? ' self' : '';
      const tags = (p.bot ? ' 🤖' : '') + (p.auto && p.id !== G.myId ? ' <i class="pm-tag auto">自动分配</i>' : '') + (p.pendingTeam ? ` <i class="pm-tag pend">→${p.pendingTeam}</i>` : '') + (!p.alive && p.id !== G.myId ? ` <i class="pm-tag dead">阵亡${p.respawnIn ? ' ' + p.respawnIn + 's' : ''}</i>` : '');
      return `<div class="pm-member${self}"><span class="pm-tm ${cls}">${p.team}</span><span class="pm-mn">${escHtml ? escHtml(p.name) : p.name}</span><span class="pm-mr">${rd.icon || ''} ${rd.name || p.role || ''}</span><span class="pm-mk">${p.kills || 0}/${p.deaths || 0}</span>${tags}</div>`;
    }).join('');
  }
}
function setupPauseMp() {
  const box = $('pause-mp'); if (!box) return;
  // 职业按钮
  const rolesBox = $('pm-roles');
  if (rolesBox && !rolesBox.children.length) {
    for (const id of ROLE_ORDER) {
      const rd = ROLES[id]; if (!rd) continue;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.role = id; b.className = 'pm-role';
      b.innerHTML = `${rd.icon} ${rd.name}`;
      b.addEventListener('click', () => { if (b.disabled) return; mpSend({ t: 'role', role: id }); });
      rolesBox.appendChild(b);
    }
  }
  // 阵营按钮
  document.querySelectorAll('#pm-teams button').forEach((b) => {
    b.addEventListener('click', () => {
      const t = b.dataset.team;
      const me = (G._roster || []).find((p) => p.id === G.myId);
      if (me && me.team === t && me.pendingTeam) { mpSend({ t: 'team', team: t }); return; }   // 点本方 = 取消预约
      mpSend({ t: 'team', team: t });
    });
  });
  const ap = $('pm-name-apply');
  if (ap) ap.addEventListener('click', () => {
    const inp = $('pm-name'); const nm = (inp && inp.value || '').trim().replace(/[<>\r\n]/g, '').slice(0, 12);
    if (!nm) { if (G.hud) G.hud.notify('请输入新昵称（1–12 字）', 'warn'); if (inp) inp.focus(); return; }
    if (nm === G.myName) { if (G.hud) G.hud.notify('新昵称与当前相同', 'info'); return; }
    if (mpSend({ t: 'rename', name: nm }) && inp) inp.value = '';
  });
  const ni = $('pm-name'); if (ni) ni.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (ap) ap.click(); } });
  const bal = $('pm-balance');
  if (bal) bal.addEventListener('click', () => { if (mpSend({ t: 'balance' })) { if (G.hud) G.hud.notify('已请求服务器按智能方案重新平衡人数', 'info'); } });
  // v4.70：房主切换房间地图（先发 setmap，等服务器 roommap 广播回包；下拉先还原成当前房间地图）
  const mapSel = $('pm-map-sel');
  if (mapSel) mapSel.addEventListener('change', () => {
    const v = mapSel.value;
    mapSel.value = G.roomMap || (G.mapDef && G.mapDef.id) || 'neon';
    if (!G.isHost) { if (G.hud) G.hud.notify('只有房主可以切换房间地图', 'warn'); return; }
    if (v === G.roomMap) return;
    if (mpSend({ t: 'setmap', map: v })) { if (G.hud) G.hud.notify(`已请求把房间地图切换为「${mapName(v)}」，等待房主权限校验与全员广播…`, 'info'); }
  });
}

/* ══════════════════════════ 启动 ══════════════════════════ */

async function boot() {
  const fill = $('load-fill'), text = $('load-text');
  const step = async (p, msg) => { fill.style.width = p + '%'; text.textContent = msg; await nextFrame(); await nextFrame(); };

  await step(8, '生成程序化 PBR 贴图（沙地 / 砖墙 / 木板 / 金属 / 集装箱 / 石砖）…');
  const textures = buildTextures();

  const quality0 = LS.get('quality', 'high');
  await step(36, '初始化 WebGL2 渲染器 · 物理天空 · IBL 环境光 · 后期管线（GTAO / Bloom / SMAA）…');
  const engine = new Engine(canvas, quality0);
  const quality = engine.qualityKey;   // v4.22：软件渲染时自动切到 CPU 极速档；v4.28：GPU 可用时走 GPU 渲染档
  G.engine = engine; G.quality = quality; G.gpu = engine.gpu || probeGPU();
  G._gpuQ = (quality0 && quality0 !== 'cpu' && GPU_QUALITIES.includes(quality0)) ? quality0 : null;   // v4.28：记住上次用的 GPU 档，GPU / CPU 一键切换

  await step(58, '搭建霓虹城 Neon City（3×3 路网 · 4 栋可进入建筑 · 高楼上屋顶 · 招牌 / 路灯 / 掩体 / 载具点）…');
  G.map = new GameMap(engine.scene, textures);
  MapManager.setup(G);   // v4.69：多地图 —— 战区地图加装边界 / 指挥部 / 补给箱 / 掩体 / 载具 / 工地（物理与物品初始化之前）

  await step(68, '初始化特效与 WebAudio 合成音效…');
  G.effects = new Effects(engine.scene, G.map);
  G.sfx = new Sfx();

  await step(78, '初始化 Rapier3D 真实物理引擎（刚体世界 · 胶囊角色控制器 · 关节布娃娃）…');
  G.ecore = new EngineCore(G);   // v4.72：统一物理 / 渲染引擎管理层（auditColliders 去重 → physics.init → 材质摩擦表 / 预算）
  G.physics = new Physics();
  await G.ecore.initPhysics(G.physics);
  G.map._physics = G.physics;   // v4.50：此后所有 map.addBox 自动注册进 Rapier 物理世界（玩家 ↔ NPC 碰撞数据统一）
  G.physics.onBounce = (g, speed) => G.sfx.spatial('bounce', g.pos.x, g.pos.y, g.pos.z, { vol: Math.min(1, 0.25 + speed / 9), maxDist: 45 });
  G.physics.onPropImpact = (pr, speed) => {
    const t = pr.rb.translation();
    G.sfx.spatial('land', t.x, t.y, t.z, { vol: Math.min(0.8, 0.12 + speed / 11), maxDist: 38, rate: pr.kind === 'barrel' ? 0.78 : 1.05 });
  };
  // v3.8：木箱 / 高箱 / 油桶被子弹或爆炸打碎 → 材质破裂声 + 烟尘（碎片由 physics 生成）
  G.physics.onPropBreak = (pr, t, dir) => {
    // v4.44：木箱 / 油桶被打碎 -> 清除贴在其上的弹孔贴花，不留浮空
    if (G.effects) {
      try {
        if (G.effects.clearDecalsByOwner) G.effects.clearDecalsByOwner(pr);
        if (G.effects.clearDecalsInBox) G.effects.clearDecalsInBox({ minX: t.x - (pr.hx || 0.5), maxX: t.x + (pr.hx || 0.5), minY: 0, maxY: t.y + (pr.hy || 0.5), minZ: t.z - (pr.hz || 0.5), maxZ: t.z + (pr.hz || 0.5) }, 0.12);
      } catch (e) {}
    }
    const wood = pr.mat !== 'metal';
    G.sfx.spatial(wood ? 'break_wood' : 'break_metal', t.x, Math.max(0.3, t.y), t.z, { vol: 0.9, maxDist: 55 });
    if (G.effects && G.effects.smokeCloud) G.effects.smokeCloud([t.x, Math.max(0.4, t.y), t.z], wood ? 1.7 : 1.2, 5);
    // v4.31：油桶被击碎 / 被火烤爆 → 殉爆（延迟 0.22s 进入 HazardSystem 连锁队列，可连锁引爆周围油桶与载具）
    if (pr.kind === 'barrel' && !pr._exploded && G.hazard) {
      pr._exploded = true;
      G.hazard.explode({ kind: 'barrel', x: t.x, y: Math.max(0.35, t.y + 0.15), z: t.z, delay: 0.22, net: G.hazard && G.player && !G.player.solo, def: { id: 'barrel', cn: '油桶殉爆', killReward: 300 } });
    }
    // v4.31：正在燃烧的木箱碎成一地火星（地面留下短暂小火）
    if (pr._burning && G.hazard && G.hazard.fire && pr.kind !== 'barrel') {
      try { G.hazard.fire.start(t.x, t.z, { radius: 1.4, duration: 2.6, dps: 14, source: 'debris', spreadMul: 0.6 }); } catch (e) {}
    }
  };
  // v4.31：道具受击阶段反馈（木箱开裂 / 油桶铁皮凹陷掉灰）
  G.physics.onPropHurt = (pr, stage, t) => {
    try {
      G.effects._puff([t.x, Math.max(0.3, t.y), t.z], [0, 0.5, 0], pr.mat === 'metal' ? 0x8a8f96 : 0x9a7a50, 2 + stage, 0.7 + stage * 0.25, 0.4);
      G.sfx.spatial(pr.mat === 'metal' ? 'break_metal' : 'break_wood', t.x, Math.max(0.3, t.y), t.z, { vol: 0.35 + stage * 0.12, maxDist: 32, rate: 1.22 - stage * 0.1 });
    } catch (e) {}
  };
  // v3.9：断肢刚体落地 → 血肉落地声
  G.physics.onSeveredLand = (sv, speed) => { try { const t = sv.rb.translation(); G.sfx.spatial('gore_splat', t.x, Math.max(0.15, t.y), t.z, { vol: Math.min(0.95, 0.35 + speed / 9), maxDist: 42, rate: 0.88 + Math.random() * 0.25 }); } catch (e) {} };
  G.remote = new RemoteManager(engine.scene, G.map, G.effects, G.sfx, G.physics);
  // v3.9：本地打断别人手脚（单人 / 警员 / NPC）→ 不联网；联机由服务器权威广播 limb 给所有人

  await step(90, '装配全部武器（36 种）· 城市载具（58 辆可驾驶）· 物品 / 背包 / 搜刮 / 商店 · 警力系统…');
  G.player = new Player(engine, G.map, G.effects, G.sfx, G.remote, null, { team: 'T', physics: G.physics });
  G.hud = new Hud(G.player, G.remote, G.map, G.effects, G.sfx);
  G.player.hud = G.hud;
  MapManager.attach(G);   // v4.69：多地图 —— 出生点重定向 / 雷达战区边界环 / 位置条 / 环境光照雾 / 天气粒子

  // —— v1.2：载具 + 物品系统 ——
  G.vehicles = new VehicleManager(engine.scene, G.map, G.physics, G.player, G.hud, G.sfx);
  G.vehicles.init();
  G.player.vehicles = G.vehicles;
  G.speedo = new SpeedoSystem(G);   // v4.40：载具速率 —— 速度表 + 速率倍率（必须在 vehicles.init 之后，载具列表已就绪）
  G.vehphys = new VehPhysSystem(G);  // v4.41：载具物理 2.0（必须在 speedo 之后读取速率倍率）
  G.vehfx = new VehFxSystem(G);      // v4.41：加速动画与特效
  G.vehicles.phys = G.vehphys; G.vehicles.fx = G.vehfx;
  G.physics.onPreStep = (h) => G.vehicles.preStep(h);
  G.physics.onPostStep = (dt) => G.vehicles.postStep(dt);
  G.items = new ItemSystem(engine.scene, G.map, G.player, G.hud, G.sfx);
  G.items.init();
  G.hud.vehicles = G.vehicles; G.hud.items = G.items;
  G.player.items = G.items;
  // —— v1.4：警力系统（通缉星级 · 巡警 · 警车巡逻 / 追捕 · 增援 · 枪战；单机训练场启用，v1.6 起联机模式同样启用）——
  G.police = new PoliceSystem(engine.scene, G.map, G.physics, G.player, G.remote, G.hud, G.sfx, G.effects);
  G.police.init();
  G.player.police = G.police; G.hud.police = G.police;
  // —— v2.0：可破坏场景（墙体分块 / 路障 / 围挡 / 塌楼）+ 搭建掩体系统（空地 = 废弃工地）——
  G.destruct = new DestructSystem(engine.scene, G.map, G.physics, G.effects, G.sfx);
  G.destruct.onCollapse = (bld) => G.hud.notify(`💥 ${bld.name} 外墙被拆穿，上层坍塌了！`, 'warn');
  G.build = new BuildSystem(engine.scene, G.map, G.physics, G.destruct, G.player, G.items, G.hud, G.sfx);
  G.destruct.build = G.build; G.build.effects = G.effects;   // v4.64：拆除/完成烟尘接入特效系统
  G.player.destruct = G.destruct; G.player.build = G.build;
  // —— v2.6：玩法系统 —— 寻墓模式 / 阵地战 / 故事模式《黑箱档案》——
  G.tomb = new TombSystem({ scene: engine.scene, hud: G.hud, sfx: G.sfx, player: G.player }); G.tomb.init();
  G.trench = new TrenchSystem({ scene: engine.scene, destruct: G.destruct, physics: G.physics, hud: G.hud, sfx: G.sfx, player: G.player }); G.trench.init();
  G.player.trench = G.trench;   // v4.65：携旗减速（player.js maxSpeed 链接入）
  G.story = new StorySystem(); G.story.bind(G);
  G.quest = new QuestSystem(); G.quest.bind(G);   // v4.18：《潮汐之钥》
  // —— v2.8：功能性建筑办事交互（诊所急救 / 派出所消星 / 银行取现 / 彩票 / 领补给 / 建材 / 修车 …）——
  G.services = new ServiceSystem(G);
  G.zonebld = new ZoneBldSystem(G);   // v4.71：新地图可进入建筑的 F 键交互终端（地图数据来自 map.zbData.points）
  G.civic = new CivicSystem(G);   // v4.68：公共服务建筑群（学校讲台/实验室/计算机/广播/图书馆借阅检索/公用电话拨号）
  G.citylife = new CityLife(engine.scene, G.map, G.physics, G.player, G.hud, G.sfx, G.effects);   // v4.6：城市生活系统（沿路摆放 + 交互 + 水粒子）
  // —— v4.32：街头职业（17 种摊位 / 地摊模型 + 点位 + 塑料凳交互 + 热气粒子）与街头杂物扩容（InstancedMesh，cull.chunkAll 之前创建）——
  G.streetfolk = new StreetFolk({ scene: engine.scene, map: G.map, physics: G.physics, hud: G.hud, sfx: G.sfx, effects: G.effects, citylife: G.citylife, player: G.player });
  G.streetprops = new StreetProps({ scene: engine.scene, map: G.map, citylife: G.citylife, folk: G.streetfolk });
  G.cityupgrade = buildCityUpgrade(G.map);   // v4.62：布局 6.0（须在 streetprops 之后：净空校验避开已摆物件）
  G.citylayout7 = buildCityLayout7(G.map);   // v4.66：布局 7.0（社区运动场 / 健身角 / 便民服务亭 · 复用净空校验）
  { const _s = G.physics.syncStaticColliders(); if (_s) console.log('[physics] v4.50 补齐静态碰撞盒', _s); }   // v4.50：晚创建道具（摊位/长椅/售货机/路牌…）登记进 Rapier
  // v4.47：垂直交通 2.0 —— 绑定电梯系统（F 呼梯 / 乘梯 / 楼层显示器 / 提示音）
  G.elevators = G.map && G.map.elevators ? G.map.elevators : null;
  if (G.elevators && G.elevators.isElevators) bindElevators(G.elevators, { player: G.player, hud: G.hud, sfx: G.sfx });
  if (G.elevators) { G.elevators._update = updateElevators; G.elevators._tryUse = () => elevatorTryUse(G.elevators); G.elevators._prompt = () => elevatorPrompt(G.elevators); }   // 调试/自动化测试钩子
  G.stationlife = G.map && G.map.underground ? createStationLife({ map: G.map, player: G.player, hud: G.hud, sfx: G.sfx }) : null;   // v4.47：地铁站内交互
  G.uglife = G.map && G.map.underground ? createUndergroundLife({ map: G.map, scene: G.engine.scene, player: G.player, hud: G.hud, sfx: G.sfx, effects: G.effects }) : null;   // v4.51：地下城 3.0 交互物件
  G.relicgate = G.map && G.map.underground && G.elevators ? createRelicGate({ map: G.map, scene: G.engine.scene, player: G.player, hud: G.hud, sfx: G.sfx, effects: G.effects, G }) : null;   // v4.61：远古遗迹封印门 + 三把古钥
  if (G.relicgate) { G.elevators.gateBlock = (e, li, dest) => G.relicgate.elevatorBlock(e, li, dest); G.hud.relicgate = G.relicgate; }
  G.roofpro = new RoofPro(engine.scene, G.map, G.physics, G.player, G.hud, G.sfx, G.effects);   // v4.8：屋顶可达 + 防空炮
  G.towerpro = new TowerPro(G);   // v4.39：高楼电梯（F）/ 自动扶梯传送带
  G.interiorLights = new InteriorLights(G);   // v2.9：室内电灯（动态点光源池）
  G.cyber = buildCyberpunk(G.map, engine.scene, engine);
  MapManager.applyEnv(G, G.mapDef);   // v4.69：赛博朋克氛围已在 buildCyberpunk 里写入环境 —— 战区地图在其之后再套用本图环境（夜空穹顶 / 引擎 Sky / 太阳 / 雾 / 曝光）
  G.coast = buildCoastPro(G.map, engine.scene, engine);   // v4.11：周边地标 2.0（纯视觉 + 动画）   // v4.9：赛博朋克城市层（纯视觉 + 导视，不改任何碰撞/选址）
  G.build.trench = G.trench;
  G.hud.tomb = G.tomb; G.hud.trench = G.trench; G.hud.story = G.story;
  G.hud.build = G.build;
  window.G = G;   // v3.5：调试 / 自动化测试句柄（控制台可直接查看 G.player / G.items 等）
  // v2.6：门禁门的统一开关（故事模式第二章由剧情刷开金库门）
  G.openDoor = (id) => {
    const d = (G.map.lockedDoors || []).find(x => x.id === id);
    if (d && !d.open) { openLockedDoor(d); d.k = 1; d.panel.position.x = d.x + d.slide; }
  };
  G.remote.onCopHurt = (r, dmg) => G.police.onCopHurt(r, dmg);
  G.remote.onCopKilled = (r, opts) => { if (!(opts && opts.ally) && G.player && G.player._charmKillHeal) G.player._charmKillHeal(); G.police.onCopKilled(r, opts); if (G.terror && !(opts && opts.ally)) G.terror.addRep('cop'); };   // v4.14：玩家亲手击毙警察 → T 组织记功
  G.remote.onKilled = (r, opts) => {   // 击杀假人 / NPC → 通缉
    if (r.quest && G.quest && G.quest.onKilled(r)) { if (G.player && G.player._charmKillHeal) G.player._charmKillHeal(); return; }   // v4.18：潮汐之钥章节敌人 / 细胞回廊敌人
    if (r.story && G.story && G.story.onKilled(r)) { if (G.player && G.player._charmKillHeal) G.player._charmKillHeal(); return; }     // v2.6：故事模式章节敌人 → 计入剧情击杀（不触发通缉 / 不复活）
    if (G.player && G.player._charmKillHeal) G.player._charmKillHeal();   // v3.5：血玉徽章 —— 击杀回 25 血
    if (r.npc) {
      G.police.reportCrime('kill', r);            // v2.2：杀 NPC = 命案 → 自动 ★2 通缉 + 警车 / 增援立刻追捕
      G.npcs.onKilled(r);                         // v2.2：留下可搜刮的尸体（按身份 + 区域掉落）
      G.hud.notify(`击杀 ${r.info.name} · 市民报警，警察正赶来 · 尸体可搜刮（F）`, 'warn');
      if (G.solo) G.player.earnKillMoney(180 + Math.floor(Math.random() * 120));   // v3.5：贪婪徽章 +15% 生效
      if (G.terror) G.terror.addRep('npc');   // v4.14：T 组织记功（制造混乱 → 支援点 + 产业资金）
    } else if (r.dummyHome) G.police.reportCrime('kill', r);
  };
  // —— v1.7：NPC 系统（办公室职员 / 前台 / 访客 + 街头行人；复用 remote 的市民便装模型）——
  G.npcs = new NpcSystem(G.remote, G.player, G.police, G.hud, G.sfx, G.map);
  G.npcs.items = G.items;   // v2.2：击杀 NPC → 生成可搜刮尸体
  G.npcs.folk = G.streetfolk;   // v4.32：街头职业点位（init 时生成对应 NPC）
  G.player.npcs = G.npcs;   // v4.49：玩家移动时向 NPC 系统查软阻力（不硬挡，挤过只减速）
  // —— v4.13：NPC 交易系统 + NPC 上车（乘员）——
  G.trade = new TradeSystem(G.player, G.hud, G.items, G.sfx);
  G.npcs.vehicles = G.vehicles; G.npcs.trade = G.trade;
  G.vehicles.onPlayerExit = (v) => { if (G.npcs) G.npcs.ejectAll(v); };     // 玩家下车 → 乘客跟着下车
  // —— v4.60：NPC 车流驾驶 2.0 —— 礼让行人提供器（NPC 路人 + 远程玩家 + 玩家正在驾驶的载具）+ 鸣笛提示 ——
  if (G.map && G.map.traffic && G.map.traffic.setPedProvider) {
    G.map.traffic.setPedProvider(() => {
      const out = [];
      if (G.npcs && G.npcs.npcs) for (const n of G.npcs.npcs) { if (!n.ride && n.r && n.r.alive) out.push({ x: n.r.x, z: n.r.z, r: 1.15 }); }
      if (G.remote && G.remote.players) for (const r of G.remote.players.values()) { if (r && r.alive) out.push({ x: r.x, z: r.z, r: 1.2 }); }
      if (G.vehicles && G.vehicles.active && G.vehicles.active.rb) { const vp = G.vehicles.active.rb.translation(); out.push({ x: vp.x, z: vp.z, r: 2.0 }); }
      return out;
    });
    G.map.traffic.onHonk((e) => {
      const p0 = G.player && G.player.pos; if (!p0) return;
      const dx = e.x - p0.x, dz = e.z - p0.z, d = Math.hypot(dx, dz); if (d > 55) return;
      const yaw = (G.player && G.player.yaw) || 0, rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const pan = Math.max(-0.8, Math.min(0.8, (dx * rx + dz * rz) / Math.max(1, d)));
      if (G.sfx) G.sfx.play('horn', { vol: Math.max(0.12, 0.85 * (1 - d / 55)), pan });
      const nowMs = performance.now(); if (G.hud && nowMs - (G._hornTipAt || 0) > 3000) { G._hornTipAt = nowMs; G.hud.setHint('🚗 司机鸣笛了：你挡在车道上了，让一让', 2.2); }
    });
  }
  G.trade.onInvite = (n) => { const r = G.npcs.inviteToVehicle(n); if (!r.ok) { G.hud.notify(r.why, 'warn'); G.sfx.play('deny', { vol: 0.5 }); } };
  G.trade.onDismount = (n) => { G.npcs.dismount(n); };
  G.trade.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };   // 关闭交易面板 → 重新锁定鼠标
  // —— v4.48：NPC 职业交互系统（不同职业不同交互方式：点餐/施舍/算卦/修车/治疗/治安/问路/情报…）——
  G.npcinteract = new NpcInteractSystem({ player: G.player, hud: G.hud, sfx: G.sfx, items: G.items, map: G.map, npcs: G.npcs, trade: G.trade, police: G.police, vehicles: G.vehicles });
  G.npcinteract.remote = G.remote; G.npcinteract.citylife = G.citylife;
  G.npcs.interact = G.npcinteract;   // npc.js promptOf 委托：按职业显示专属提示
  G.npcinteract.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };
  G.zonebld.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };   // v4.71：关闭新地图终端面板 → 重新锁定鼠标
  G.civic.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };   // v4.68：关闭学校/图书馆/电话面板 → 重新锁定鼠标
  // —— v4.52：NPC 社交系统（NPC 自己会聊天：行人碰头搭话 / 串门找摊主乞丐 / 接电话 / 招呼玩家）——
  G.social = createNpcSocial({ npcs: G.npcs, map: G.map, player: G.player, hud: G.hud, sfx: G.sfx, engine,
    getCtx: () => {
      const tr = G.map && G.map.subway && G.map.subway.trains && G.map.subway.trains[0];
      const ind = G.terror && G.terror.industries && G.terror.industries.find((i) => i.down);
      return { hour: new Date().getHours(), wanted: (G.police && G.police.wanted) || 0, down: ind ? ind.name : null, trainMoving: !!(tr && tr.moving) };
    } });
  G.npcs.social = G.social;   // npc.js init() 时清空旧对话
  // —— v4.14：T 组织产业网络 + 支援（K 面板；随单机 / 联机进入时 init）——
  G.terror = new TerrorIndustry({ scene: engine.scene, map: G.map, physics: G.physics, player: G.player, remote: G.remote, police: G.police, hud: G.hud, sfx: G.sfx, effects: G.effects, items: G.items, vehicles: G.vehicles,
    isBusy: () => !!(G.trade && G.trade.isOpen) || !!(G.npcinteract && G.npcinteract.isOpen) || !!(G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || !!(G.items && G.items.anyOpen()) || !!(G.story && G.story.active && G.story.dialogue) || !!(G.quest && G.quest.active && G.quest.dialogue) });
  G.terror.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };
  // —— v4.15：警察局 · 警员跟班派遣（山脊新城警察局东门外派遣亭；随单机 / 联机进入时 init）——
  G.copbuddy = new CopBuddySystem({ scene: engine.scene, map: G.map, physics: G.physics, player: G.player, remote: G.remote, police: G.police, terror: G.terror, hud: G.hud, sfx: G.sfx, effects: G.effects,
    isBusy: () => !!(G.trade && G.trade.isOpen) || !!(G.npcinteract && G.npcinteract.isOpen) || !!(G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || !!(G.items && G.items.anyOpen()) || !!(G.terror && G.terror.isOpen) });
  G.copbuddy.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };
  G.terror.extraHostiles = () => (G.copbuddy ? G.copbuddy.aliveRs() : []);   // v4.15：CT 阵营时 T 据点守卫会把警员跟班当成目标
  // —— v4.16：载具耐久 / 破碎 / 车窗分块 / 车内乘员可击杀（随 main 启动即套在全部载具与水上载具上）——
  G.vehdmg = new VehicleDamageSystem({ scene: engine.scene, map: G.map, physics: G.physics, player: G.player, remote: G.remote, vehicles: G.vehicles, npcs: G.npcs, police: G.police, hud: G.hud, sfx: G.sfx, effects: G.effects });
  G.player.vehdmg = G.vehdmg; G.vehicles.vehdmg = G.vehdmg;
  if (G.npcinteract) { G.npcinteract.terror = G.terror; G.npcinteract.copbuddy = G.copbuddy; G.npcinteract.vehdmg = G.vehdmg; G.npcinteract.remote = G.remote; }   // v4.48：职业交互读取 T 产业 / 空投 / 支援 / 载具状态
  // —— v4.30：弹射物引擎 —— 火箭弹（RPG-7）/ 40mm 榴弹（M79）实时物理弹道 + 命中爆炸结算（爆炸伤害交给玩家结算，保持单机 / 联机一致）——
  G.projectiles = new ProjectileEngine({ engine, map: G.map, physics: G.physics, remote: G.remote, effects: G.effects, sfx: G.sfx, player: G.player,
    onExplode: (kind, x, y, z, def, p, info) => { if (G.player && G.player.explodeProjectile) G.player.explodeProjectile(kind, x, y, z, def, p, info); } });
  G.player.projectiles = G.projectiles;

  // —— v4.17：列车乘坐系统（全部列车可乘坐：地铁 1 / 2 号线 · 有轨电车 T1「霓虹环线」· 复古蒸汽观光火车 S1「星港号」）——
  G.rails = new RailsSystem({ scene: engine.scene, map: G.map, player: G.player, hud: G.hud, sfx: G.sfx, physics: G.physics, effects: G.effects });
  G.rails.init();
  // —— v4.31：危险系统 HazardSystem —— 燃烧（火格蔓延/燃料/风向/油桶殉爆/冰霜灭火）+ 爆炸（预设表/遮挡/破片/连锁/室内增益/自伤）+ 打碎统计 ——
  G.hazard = new HazardSystem({
    scene: engine.scene, map: G.map, physics: G.physics, effects: G.effects, sfx: G.sfx, remote: G.remote, player: G.player,
    destruct: G.destruct, vehdmg: G.vehdmg, police: G.police, vehicles: G.vehicles, projectiles: G.projectiles,
  });
  G.player.hazard = G.hazard;
  if (G.destruct) G.destruct.hazard = G.hazard;
  if (G.projectiles) G.projectiles.hazard = G.hazard;
  // —— v3.7：C4 爆破系统（按住左键埋设 3.2s → 35s 倒计时 → 爆炸；CT 按住 F 拆弹 5s）——
  G.c4 = new C4System(G);
  G.player.onPlantC4 = (pos) => { if (G.c4) G.c4.requestPlant(pos); };
  // —— v4.20：渲染剔除系统（每帧只渲染视锥内 + 视距内的物体；大 InstancedMesh 按 96m 格分块后逐块剔除）——
  G.cull = new CullSystem(G); setActiveCull(G.cull); G.cull.setQuality(quality);
  G.cull.chunkAll(quality === 'cpu' ? 64 : 96);   // v4.22：CPU 档用更细的 64m 分块，近处看得更少
  if (G.streetfolk && G.streetfolk.attachCull) G.streetfolk.attachCull(G.cull);   // v4.32：摊位组登记进动态剔除（视锥 + 视距）
  if (quality === 'cpu') document.body.classList.add('cpu-mode');
  G.cpu = new CpuFast(G); G.cpu.setEnabled(quality === 'cpu');   // v4.22：CPU 极速档自动降级材质 / 限流点光
  G.fast = new FastWorld(G);   // v4.22：极速世界（首帧 applyStatic：静态合批 / 角色 LOD / 视距剔除）
  applyRender(G.quality, { silent: true });   // v4.36：把角色/行人距离 LOD、雨丝/浮尘精简开关按当前画质档同步到 remote / npcs / cyber / effects
  /* —— v4.58：渲染加速 3.0 · 性能总管（自适应帧率降档）+ 全能参数台（34 项实时参数） —— */
  G.perf = new PerfGovernor(G, { onChange: () => { if (G._tuneRefresh) G._tuneRefresh(); } });
  G.perf.rebase();
  G.ecore.attachSystems();   // v4.72：静态灯光登记 + 首次灯光预算（cpu 档交回 cpufast）
  G.tune = initTunables(G);
  G.tune.applyAll();
  /* —— v4.73：操作界面 2.0 + 游戏逻辑 2.0 —— */
  G.uihub = new UiHub(G);
  G.logicpro = new LogicPro(G);
  G.logicpro.install();   // 补齐 hud.damageNumber + 击杀 / 阵亡监听（包装原函数，不改原逻辑）
  G.uihub.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };   // 关闭按键指南 → 重新锁定鼠标
  G.author = new AuthorCard(G);   // v4.74：作者名片（关于作者 zyf · GitHub @zyf375 · 设置页「👤 作者」页签 + 关于页作者条）
  G.author.onClose = () => { if (G.active && !overlayOpen()) { hidePause(); tryLock(); } };   // 关闭作者名片 → 重新锁定鼠标
  G.toggleCullHud = toggleCullHud;
  if (G._cullHudWanted && typeof _cullHudOn !== 'undefined' && !_cullHudOn) toggleCullHud();
  G.hud.c4 = G.c4;
  G.vehicles.police = G.police;      // 撞人 → reportCrime('runover')
  // v1.6：联机时本地通缉等级变化 → 上报服务器（服务器再广播给全房间，所有客户端的警察都会追捕被通缉的玩家）
  G.police.onWanted = (w) => { if (!G.solo && G.net && G.net.connected) G.net.send({ t: 'wanted', w }); };

  // 设置项
  G.player.sensitivity = LS.get('sens', 1.0);
  G.sfx.volume = LS.get('vol', 0.7);
  const qSel = $('quality-select');
  if ([...qSel.options].some(o => o.value === quality)) qSel.value = quality;
  setupGpuBar();   // v4.28：首页顶部「GPU 渲染 / CPU 极速 / 画质 / 实测帧率自动选档」渲染条
  $('sens-input').value = G.player.sensitivity; $('sens-val').textContent = Number(G.player.sensitivity).toFixed(2);
  $('vol-input').value = G.sfx.volume; $('vol-val').textContent = Math.round(G.sfx.volume * 100) + '%';
  // v4.40：载具速率倍率恢复
  { const vm = Number((G.speedo && G.speedo.mul) || LS.get('vehspeed', 1)) || 1; const vi = $('vehspeed-input'); if (vi) vi.value = vm; const vl = $('vehspeed-val'); if (vl) vl.textContent = vm.toFixed(2) + '× · ' + speedMulLabel(vm); }
  // v4.37：设置页新增项（视野 FOV / 帧率角标）恢复
  { const fv = LS.get('fov', 75); const fi = $('fov-input'); if (fi) fi.value = fv; applyFov(fv);
    const sf = LS.get('showfps', false) === true; const sc = $('showfps-check'); if (sc) sc.checked = sf; applyShowFps(sf); }

  const urlParams = new URLSearchParams(location.search);
  const urlRoom = urlParams.get('room');
  $('name-input').value = LS.get('name', '玩家' + Math.floor(Math.random() * 90 + 10));
  $('room-input').value = urlRoom || LS.get('room', 'main');
  G.spectator = new Spectator(G);   // v3.3：观战相机
  if (urlParams.get('spec') === '1') { const sc = $('spec-check'); if (sc) sc.checked = true; }
  const savedTeam = LS.get('team', 'auto');
  document.querySelectorAll('#team-btns button').forEach(b => b.classList.toggle('on', b.dataset.team === savedTeam));
  // v1.9：恢复上次选择的职业 + 刷新职业说明
  const savedRole = LS.get('role', DEFAULT_ROLE);
  document.querySelectorAll('#role-btns button').forEach(b => b.classList.toggle('on', b.dataset.role === savedRole));
  updateRoleDesc();
  // v3.2：P2P 直连开关（默认开启；跨网段 / 浏览器禁用 WebRTC 时可关掉改走服务器中继）
  G.p2pWanted = LS.get('p2p', true) !== false;
  const p2pCk = $('p2p-check'); if (p2pCk) { p2pCk.checked = G.p2pWanted; p2pCk.addEventListener('change', () => { G.p2pWanted = p2pCk.checked; LS.set('p2p', G.p2pWanted); }); }
  // v4.24：跨网段增强（STUN）开关 —— 同一 Wi-Fi 不需要；跨路由器 / 手机热点互连时勾上
  G.stunWanted = LS.get('stun', false) === true;
  const stunCk = $('stun-check'); if (stunCk) { stunCk.checked = G.stunWanted; stunCk.addEventListener('change', () => { G.stunWanted = stunCk.checked; LS.set('stun', G.stunWanted); if (G.p2p) G.p2p.setStun(G.stunWanted); }); }

  bindMenu();
  try { MapManager.mountMenu(); } catch (e) { console.warn('[mapmgr] mountMenu', e); }   // v4.69：主菜单地图选择条 + 地图管理器面板
  setupSettings();   // v4.37：设置页 + 主菜单视图切换
  setupPauseMp();    // v4.58：联机暂停面板（改名 / 换队 / 转职 / 成员列表 / 请求平衡）
  bindPointer();
  G.hud.onBuyToggle = (open) => {
    if (open) { if (document.pointerLockElement) document.exitPointerLock(); }
    else if (G.active) { hidePause(); tryLock(); }
  };
  G.hud.onBuy = (item) => G.player.buy(item);
  // v1.2 商店：物品道具 / 回收出售
  G.hud.onBuyItem = (id) => G.items.buyItem(id, G.player);
  G.hud.canBuyItem = (id) => G.items.canBuyItem(id, G.player);
  G.hud.onSell = (ck, idx) => G.items.sellAt(ck, idx);
  G.hud.renderShopItems = (el) => G.items.renderShopItems(el);
  G.hud.renderShopSell = (el) => G.items.renderShopSell(el);
  bindWorldInput();
  G.hud.onChatSend = (text) => {
    if (G.solo) G.hud.addChat('你', text, 'mine');
    else if (G.net) G.net.send({ t: 'chat', text });
  };
  // v2.3：不再有「准备阶段」—— 联机局内随时能买（含阵亡等待重生 / 结算展示的 5 秒）
  G.hud.canBuyNow = () => G.solo || G.phase !== 'waiting';
  // v2.3：玩家阵亡 → 背包物品掉成「死亡掉落盒」（摸完才消失，没摸完一直留在原地）
  G.player.onDeath = () => {
    const p = G.player;
    const items = G.items.inv.listItems();
    if (items.length) {
      // v2.5：死亡盒落在死者所在楼层（地下 B1 -4 / B2 -10 / B3 -16 / B4 -22 保留负 y）
      const by = p.pos.y > -0.5 ? 0.02 : +(p.pos.y + 0.02).toFixed(2);
      if (G.solo) G.items.addLocalDeathBox(p.pos.x, by, p.pos.z, items, '你');
      else if (G.net && G.net.connected) G.net.send({ t: 'boxDrop', x: +p.pos.x.toFixed(2), y: by, z: +p.pos.z.toFixed(2), items });
    }
    if (items.length) { G.items.inv.clearAll(); if (G.items.invOpen) G.items.renderInv(); }
    if (items.length) G.hud.notify(`背包里的 ${items.length} 种物品掉进了死亡盒 —— 没摸完会一直留在原地，重生后可回去拿`, 'warn');
  };
  G.player.lives = 5;
  G.doors = { near: (pos) => nearLockedDoor(pos || G.player.pos), open: openLockedDoor, use: tryUseLockedDoor };   // v2.3：调试 / 测试入口
  window.__CS3D = G;   // 调试入口
  G.tickFpsChip = tickFpsChip;
  G.player.blocked = () => G.hud.buyOpen || G.hud.chatOpen || G.items.anyOpen() || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen) || (G.uihub && G.uihub.isOpen) || (G.author && G.author.isOpen);   // v4.73：含按键指南面板 / v4.74：含作者名片

  loadLanInfo();
  bindLanPanel();                    // v3.3：局域网联机平台面板（本机房间 / 发现的其他电脑 / 一键加入 / 手动地址）
  bindNetUi();                       // v4.24：网络徽标可点击 + F9 面板按钮（诊断 / 重建 P2P / 重连服务器 / 复制报告 / P2P 开关）
  // v4.25：单机 / 故事模式存档系统（主菜单「继续游戏 / 存档管理」· 暂停层「保存 / 读取」· F5 快存 F8 快读 · 自动存档）
  G.save = new SaveSystem(G);
  G.playT = 0;
  G.save.bind({ load: (slotId) => loadFromMenu(slotId) });
  refreshLanPanel();
  _lanTimer = setInterval(() => { const m = $('menu'); if (m && !m.classList.contains('hidden') && !G.active) refreshLanPanel(); }, 2500);

  await step(100, '准备就绪');
  await nextFrame();
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('menu-error').textContent = '';
  // v4.70：切图 / 换房重载后的提示信息（由 mapmgr 暂存在 window.__cs3dMenuMsg，避免被上面的清空覆盖）
  if (window.__cs3dMenuMsg) { $('menu-error').textContent = window.__cs3dMenuMsg; window.__cs3dMenuMsg = ''; }

  G.last = performance.now();
  requestAnimationFrame(frame);
  // v4.70：自动重连队列 —— ① 切图 / 换房自动重进（sessionStorage cs3d_autojoin，60 秒内有效，一次性消费）
  //                       ② 刷新前停在联机大厅 → 刷新后回到联机大厅
  //                       ③ 原有：读取存档 / ?autojoin=1 直连
  let hadAuto = false;
  try { if (sessionStorage.getItem('cs3d_menu_view') === 'lan') { sessionStorage.removeItem('cs3d_menu_view'); setMenuView('lan'); } } catch (e) {}
  const aj = takeAutoJoin();
  if (aj) {
    hadAuto = true; restoreAutoJoin(aj);
    setTimeout(() => { if (!G.active) enterGame(false); }, 450);
  }
  const pendLoad = G.save.takePending();
  if (!hadAuto && pendLoad) setTimeout(() => { if (!G.active) loadFromMenu(pendLoad); }, 400);
  else if (!hadAuto && urlParams.get('autojoin') === '1') setTimeout(() => { if (!G.active) enterGame(false); }, 400);
}

/* ══════════════════════ v4.70：联机地图管理 —— 自动切图 / 自动重连 ══════════════════════ */
// 把「需要的地图 + 上次进房参数」写入 sessionStorage → 切到该地图（顺带改 URL 深链）→ 刷新页面重建世界 → boot 时自动加入
function saveAutoJoin(mapId, opts = {}) {
  const o = opts || {};
  try {
    sessionStorage.setItem('cs3d_autojoin', JSON.stringify({
      map: mapId, room: o.room || '', name: o.name || '', team: o.team || '', role: o.role || '', mode: o.mode || '', spec: !!o.spec, ts: Date.now(),
    }));
    sessionStorage.setItem('cs3d_menu_view', 'lan');
    sessionStorage.setItem('cs3d_menu_msg', `🗺 正在切换到地图「${mapName(mapId)}」并自动重新加入房间「${o.room || 'main'}」…`);
  } catch (e) {}
  MapManager.select(mapId, { silentUrl: false });
  try { location.reload(); } catch (e) {}
}
function takeAutoJoin() {
  try {
    const raw = sessionStorage.getItem('cs3d_autojoin'); if (!raw) return null;
    sessionStorage.removeItem('cs3d_autojoin');
    const aj = JSON.parse(raw);
    if (!aj || !aj.map || !mapDef(aj.map) || Date.now() - (aj.ts || 0) > 60000) return null;
    return aj;
  } catch (e) { return null; }
}
function restoreAutoJoin(aj) {
  try {
    setMenuView('lan');
    if (aj.room) { const ri = $('room-input'); if (ri) ri.value = aj.room; }
    if (aj.name) { const ni = $('name-input'); if (ni) ni.value = aj.name; }
    if (aj.team) document.querySelectorAll('#team-btns button').forEach((b) => b.classList.toggle('on', b.dataset.team === aj.team));
    if (aj.role && ROLES && ROLES[aj.role]) document.querySelectorAll('#role-btns button').forEach((b) => b.classList.toggle('on', b.dataset.role === aj.role));
    if (aj.mode && MP_MODES.includes(aj.mode)) document.querySelectorAll('#mode-btns button').forEach((b) => b.classList.toggle('on', b.dataset.mode === aj.mode));
    const sc = $('spec-check'); if (sc) sc.checked = !!aj.spec;
  } catch (e) {}
}

async function loadLanInfo() {
  const box = $('lan-info');
  try {
    const j = await (await fetch('/api/info')).json();
    if (j.ips && j.ips.length) {
      box.innerHTML = '同一 Wi-Fi 下用手机 / 其他电脑打开：' + j.ips.map(ip => `<a href="http://${ip}:${j.port}/" target="_blank" rel="noopener">http://${ip}:${j.port}/</a>`).join(' &nbsp;·&nbsp; ') + `<br>当前页面地址：${location.host}`;
    } else {
      box.textContent = '当前页面地址：' + location.origin + '（未检测到局域网 IP，请确认主机已联网）';
    }
  } catch (e) {
    box.textContent = '当前页面地址：' + location.origin;
  }
}

/* ══════════════════════════ 菜单绑定 ══════════════════════════ */

function selectedRole() {
  const b = document.querySelector('#role-btns button.on');
  const id = b && b.dataset.role;
  return ROLES[id] ? id : DEFAULT_ROLE;
}

function updateRoleDesc() {
  const el = $('role-desc'); if (!el) return;
  const rd = ROLES[selectedRole()]; if (!rd) return;
  const st = rd.start;
  el.innerHTML = `<b>${rd.icon} ${rd.name}</b> · ${rd.desc}<br>` +
    `初始武器：T → <b>${WEAPONS[st.T.primary].cn}</b>${st.T.nades.he ? ' + 高爆手雷' : st.T.nades.flash ? ' + 闪光弹' : st.T.nades.smoke ? ' + 烟雾弹' : ''} · CT → <b>${WEAPONS[st.CT.primary].cn}</b>${st.CT.nades.he ? ' + 高爆手雷' : st.CT.nades.flash ? ' + 闪光弹' : st.CT.nades.smoke ? ' + 烟雾弹' : ''}<br>` +
    `<em>X · ${rd.skill.name}</em>（冷却 ${rd.skill.cd}s）：${rd.skill.desc}`;
}

function bindMenu() {
  // v1.9：职业（兵种）选择
  document.querySelectorAll('#role-btns button').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#role-btns button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      LS.set('role', b.dataset.role);
      updateRoleDesc();
    });
  });
  document.querySelectorAll('#team-btns button').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#team-btns button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
    });
  });
  $('quality-select').addEventListener('change', (e) => { applyRender(e.target.value); });   // v4.28：统一走 applyRender（与首页渲染条同步）
  $('sens-input').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    G.player.sensitivity = v; LS.set('sens', v); $('sens-val').textContent = v.toFixed(2);
  });
  $('vol-input').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    G.sfx.setVolume(v); LS.set('vol', v); $('vol-val').textContent = Math.round(v * 100) + '%';
  });
  // v4.40：载具速率倍率（0.60× ~ 1.60×，同时作用于最高速度与加速，自动记住）
  const vehSp = $('vehspeed-input');
  if (vehSp) vehSp.addEventListener('input', (e) => {
    const v = G.speedo.setMul(parseFloat(e.target.value));
    LS.set('vehspeed', v); const vl = $('vehspeed-val'); if (vl) vl.textContent = v.toFixed(2) + '× · ' + speedMulLabel(v);
  });
  // v2.6：联机玩法模式按钮（经典团战 / 寻墓模式 / 阵地战）
  const savedMode = LS.get('mode', 'classic');
  const modeBtns = document.querySelectorAll('#mode-btns button');
  const setModeUI = (id) => {
    modeBtns.forEach(x => x.classList.toggle('on', x.dataset.mode === id));
    const mi = MODE_INFO[id] || MODE_INFO.classic;
    const el = $('mode-desc'); if (el) el.innerHTML = `<b style="color:${mi.color}">${mi.icon} ${mi.name}</b> · ${mi.desc}`;
  };
  modeBtns.forEach(b => { b.addEventListener('click', () => { LS.set('mode', b.dataset.mode); setModeUI(b.dataset.mode); }); });
  setModeUI(MP_MODES.includes(savedMode) ? savedMode : 'classic');
  // v2.6：故事模式入口 —— 可选已解锁章节
  refreshStorySelect(0);
  $('btn-story').addEventListener('click', () => { const sel = $('story-select'); enterStory(sel ? (parseInt(sel.value, 10) || 0) : 0); });
  refreshQuestSelect(0);
  $('btn-quest').addEventListener('click', () => { const sel = $('quest-select'); enterQuest(sel ? (parseInt(sel.value, 10) || 0) : 0); });
  $('btn-join').addEventListener('click', () => enterGame(false));
  $('btn-spectate').addEventListener('click', () => { const sc = $('spec-check'); if (sc) sc.checked = true; enterGame(false); });   // v3.3：直接以观战身份进入
  $('btn-solo').addEventListener('click', () => enterGame(true));
  $('btn-leave').addEventListener('click', (e) => { e.stopPropagation(); if (G.save && G.solo) G.save.autoSave(true, true); location.reload(); });
}

const overlayOpen = () => !!(G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || !!(G.items && G.items.anyOpen()) || !!(G.trade && G.trade.isOpen) || !!(G.npcinteract && G.npcinteract.isOpen) || !!(G.terror && G.terror.isOpen) || !!(G.copbuddy && G.copbuddy.isOpen) || !!(G.civic && G.civic.isOpen) || !!(G.zonebld && G.zonebld.isOpen) || !!(G.uihub && G.uihub.isOpen) || !!(G.author && G.author.isOpen);   // v4.68：含公共设施面板 / v4.71：含新地图终端面板 / v4.73：含按键指南 / v4.74：含作者名片
// v2.2：玩家当前站在哪块空地（内城废弃工地 / 外城各区空地）
const lotAt = (x, z) => { const ls = (G.map && G.map.lots) || []; for (const L of ls) if (x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1) return L; return null; };

function bindPointer() {
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (G.player) G.player.enabled = locked && G.active && !G.spec;          // v3.3：观战时玩家不接管鼠标
    if (G.spectator) G.spectator.enabled = locked && G.active && G.spec;
    if (locked) hidePause();
    else if (G.active && !overlayOpen()) showPause('已暂停', '点击屏幕继续游戏');
  });
  document.addEventListener('pointerlockerror', () => {
    if (G.active) showPause('点击屏幕锁定鼠标', '浏览器需要一次点击才能锁定鼠标');
  });
  // v4.45：暂停面板 3.0 —— 点「继续游戏」按钮或卡片外的空白遮罩返回战斗；点卡片内容不误触
  const resumePause = (e) => { if (e) e.stopPropagation(); hidePause(); tryLock(); };
  const rbtn = $('btn-pause-resume'); if (rbtn) rbtn.addEventListener('click', resumePause);
  $('pause-overlay').addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.pause-box')) return;
    hidePause();
    tryLock();
  });
  canvas.addEventListener('click', () => {
    if (G.active && !document.pointerLockElement && !overlayOpen()) tryLock();
  });
  window.addEventListener('beforeunload', () => { if (G.net) G.net.close(); });
}

// —— v1.2 世界交互键：F 交互（上下车 / 搜刮）、I 背包、H 快捷治疗、R 搜刮时全部拿取、ESC 关闭 ——
function bindWorldInput() {
  const relock = () => { setTimeout(() => { tryLock(); }, 40); };
  window.addEventListener('keydown', (e) => {
    if (!G.active || !G.player) return;
    if (e.code === 'F9') { e.preventDefault(); G.netPanelOpen = !G.netPanelOpen; netForceRender(); if (G.netPanelOpen && document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) {} } return; }   // v3.2：F9 开关网络状态面板（v4.24：打开时自动解锁鼠标，方便直接点按钮）
    if (e.code === 'F10') { e.preventDefault(); toggleCullHud(); return; }   // v4.20：F10 开关渲染剔除/帧率面板
    const inInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (inInput) return;
    if (G.hud.chatOpen) return;
    if (G.trade && G.trade.isOpen) return;   // v4.13：交易面板打开时交给面板自己的按键处理（ESC / F 关闭）
    if (G.npcinteract && G.npcinteract.isOpen) return;   // v4.48：职业交互面板打开时交给面板自己处理
    if (G.zonebld && G.zonebld.handleKey(e)) return;   // v4.71：新地图终端面板按键（Esc 关闭 / Enter·F 触发主操作）
    if (G.civic && G.civic.handleKey(e)) return;   // v4.68：学校测验 / 图书 / 校园终端 / 公用电话拨号盘按键处理
    if (e.code === 'KeyI') {
      if (G.hud.buyOpen) return;
      e.preventDefault();
      G.items.toggleInv();
      if (!G.items.anyOpen() && !document.pointerLockElement) relock();
      return;
    }
    if (e.code === 'Space' && G.quest && G.quest.active && G.quest.dialogue) { e.preventDefault(); G.quest.interact(); return; }
    if (e.code === 'Space' && G.story && G.story.active && G.story.dialogue) { e.preventDefault(); G.story.interact(); return; }
    if (e.code === 'KeyH') {
      if (G.hud.buyOpen || G.items.anyOpen() || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen)) return;
      e.preventDefault();
      G.items.quickHeal();
      return;
    }
    // v3.1：Z = 快捷使用功能道具（指南针 / 御空锁 / 抓钩 / 隐身 …；想用指定道具就在背包 I 里点它）
    if (e.code === 'KeyZ') {
      if (G.hud.buyOpen || G.items.anyOpen() || G.hud.chatOpen || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen)) return;
      e.preventDefault();
      G.items.quickFunc();
      return;
    }
    if (e.code === 'KeyF') {
      if (G.hud.buyOpen) return;
      if (G.build && G.build.active) return;     // v4.63：建造模式里 F 由 BuildSystem 接管（拆除准星对准的掩体 / 己方工事）
      // v2.6：故事模式对话 / 任务交互；寻墓模式圣物拾取 / 祭坛交付
      if (G.quest && G.quest.active && G.quest.interact()) return;               // v4.18：《潮汐之钥》对话 / 任务交互
      if (G.quest && !G.quest.active && G.quest.tryFreeUse()) return;            // v4.18：细胞回廊入口 / 无名守桥人 / 深渊之门
      if (G.story && G.story.active && G.story.interact()) return;
      if (G.tomb && G.tomb.active && G.tomb.interact()) return;
      if (G.trench && G.trench.active && G.trench.interact()) return;          // v4.65：阵地战夺旗 / 归位（F 读条）
      if (G.roofpro && G.roofpro.tryUse()) return;                               // v4.8：观光电梯上/下楼 · 接管/离开屋顶防空炮
      if (G.towerpro && G.towerpro.tryUse()) return;                              // v4.39：塔楼多楼层电梯（循环停靠）
      if (G.relicgate && G.relicgate.tryUse()) return;                            // v4.61：远古古钥拾取 / 封印石门嵌钥开门
      if (G.elevators && G.elevators.isElevators && elevatorTryUse(G.elevators)) return;   // v4.47：地铁/地下建筑电梯（呼梯 → 进轿厢 → 升降 → 出梯）
      if (G.stationlife && G.stationlife.tryUse()) return;   // v4.47：地铁站内交互（售票机/售货机/长椅/闸机/问询处/寄存柜…）
      if (G.uglife && G.uglife.tryUse()) return;   // v4.51：地下城 3.0 交互物件（抓娃娃机/街机/祭坛/反应堆控制台…）
      if (G.zonebld && G.zonebld.tryUse()) return;   // v4.71：新地图终端（调度/温控/检测/任务/导览/吧台/烛台/检索台）
      if (G.civic && G.civic.tryUse()) return;   // v4.68：学校讲台/实验台/计算机/广播/图书角/图书馆/检索终端/电话亭/升旗台/篮球架/直饮水机
      // v4.32：站在摊位前先与摊主 / 乞丐 / 艺人等街头职业 NPC 交互（距离不比塑料凳远时）；v4.48：打开职业交互面板
      {
        const jn = G.npcs && G.npcs.nearNpc;
        if (jn && jn.job && G.npcinteract && !jn.ride) {
          const cl = G.citylife && G.citylife.near;
          const dC = cl ? Math.hypot(cl.p.x - G.player.pos.x, cl.p.z - G.player.pos.z) : 99;
          if (G.npcs.nearDist <= dC + 0.4) { G.npcinteract.open(jn); return; }
        }
      }
      if (G.citylife && G.citylife.tryUse()) return;                            // v4.6：城市生活交互（消防栓 / 长椅 / 躺椅 / 售货机 / 邮筒 / 电话亭 / 起身）
      if (G.terror && G.terror.tryUse()) return;                                // v4.14：拾取军火空投 / CT 突袭产业核心
      if (G.copbuddy && G.copbuddy.tryUse()) return;                            // v4.15：警察局派遣亭 —— 申请警员跟班 / 召回
      if (G.rails && G.rails.tryUse()) return;                                  // v4.17：列车 —— 候车时 F 上车 / 乘车时 F 到站下车
      if (G.items.search) { G.items.cancelSearch('已取消搜索'); return; }      // v1.7：搜索中再按 F = 打断
      if (G.items.lootOpen) { G.items.closeLoot(false); if (!G.items.anyOpen() && !document.pointerLockElement) relock(); return; }
      if (G.items.invOpen) return;
      if (G.vehicles.active) { G.vehicles.exit(); return; }
      const c = G.items.nearContainer;
      if (c) { G.items.startSearch(c); return; }                                // v1.7：搜索需要时间（进度条 + 双手翻找）
      const v = G.vehicles.findNear(G.player);
      const nearNpc = G.npcs && G.npcs.nearNpc;
      const vd = v ? Math.hypot(v.rb.translation().x - G.player.pos.x, v.rb.translation().z - G.player.pos.z) : 99;
      if (nearNpc && G.npcinteract && G.npcs.nearDist <= vd) {   // v4.48：与 NPC 按职业交互（车内乘客仍走敲车窗交易）
        if (nearNpc.ride && G.trade) { G.trade.open(nearNpc); return; }
        G.npcinteract.open(nearNpc); return;
      }
      if (nearNpc && G.trade && G.npcs.nearDist <= vd) { G.trade.open(nearNpc); return; }
      if (v) { G.vehicles.enter(v); return; }
      const dr = nearLockedDoor(G.player.pos);                                  // v2.3：门禁卡刷开锁着的门
      if (G.services && G.services.tryUse()) return;                            // v2.8：在功能建筑柜台前办事（F）
      if (dr) { tryUseLockedDoor(dr); return; }
      return;
    }
    // v4.23：J = CT 城内警力支援（呼叫巡警跟班赶来支援 T 突袭 / 突发交火；非 CT 提示按 K）
    if (e.code === 'KeyJ' && !e.repeat) {
      if (G.hud.buyOpen || G.items.anyOpen() || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen) || (G.terror && G.terror.isOpen) || (G.copbuddy && G.copbuddy.isOpen)) return;
      e.preventDefault();
      if (G.copbuddy && G.copbuddy.ctBackup) G.copbuddy.ctBackup();
      return;
    }
    if (e.code === 'KeyR' && G.items.lootOpen) { e.preventDefault(); G.items.takeAll(); return; }
    if (e.code === 'Escape') {
      if (G.items.search) { G.items.cancelSearch('已取消搜索'); return; }
      if (G.items.anyOpen()) { G.items.closeAll(); if (!document.pointerLockElement) relock(); }
    }
  });
}

/* ══════════════════ v2.3：门禁卡锁门（F 刷卡 → 门滑开 + 碰撞移除；联机 door 消息同步） ══════════════════ */
function nearLockedDoor(pos) {
  const arr = G.map.lockedDoors || []; let best = null, bd = 3.1 * 3.1;
  for (const d of arr) { if (d.open) continue; const dx = pos.x - d.x, dz = pos.z - d.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = d; } }
  return best;
}
function openLockedDoor(d) {
  if (!d || d.open) return;
  d.open = true;
  if (d.ledMat) { d.ledMat.color.setHex(0x33ff88); d.ledMat.emissive.setHex(0x22cc66); d.ledMat.emissiveIntensity = 2.0; }   // 读卡器红灯 → 绿灯
  const b = d.box, m = G.map, ph = G.physics;                          // 移除门扇碰撞（地图 AABB + Rapier 静态碰撞）
  if (b) {
    const i = m.colliders.indexOf(b); if (i >= 0) m.colliders.splice(i, 1);
    if (b._rcol && ph && ph.removeStaticCollider) ph.removeStaticCollider(b._rcol);
    b._rcol = null;
  }
}
function tryUseLockedDoor(d) {
  if (!d || d.open) return;
  const p = G.player;
  if (!G.items.inv.count('keycard')) {
    G.hud.notify(`「${d.name}」已上锁 —— 需要「门禁卡」（保险柜 / 军需工具箱 / 敌人尸体里能找到）`, 'warn');
    G.sfx.play('deny', { vol: 0.7 });
    return;
  }
  G.items.inv.remove('keycard', 1);
  openLockedDoor(d);
  G.sfx.play('unlock', { vol: 0.85 });
  G.hud.notify(`门禁卡已刷开「${d.name}」（消耗 1 张门禁卡）`, 'kill');
  if (!G.solo && G.net && G.net.connected) G.net.send({ t: 'door', id: d.id });
}

// 屏幕下方交互提示条（F）
let _lastPrompt = '';
function updatePrompt() {
  const el = G.items && G.items.elPrompt; if (!el) return;
  if (G.spec) { if (_lastPrompt !== '') { _lastPrompt = ''; el.classList.add('hidden'); } return; }   // v3.3：观战不显示交互提示
  const p = G.player; let txt = '';
  if (G.hud.buyOpen || G.hud.chatOpen || G.items.anyOpen() || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen) || (G.terror && G.terror.isOpen) || (G.copbuddy && G.copbuddy.isOpen) || (G.civic && G.civic.isOpen) || (G.zonebld && G.zonebld.isOpen) || (G.uihub && G.uihub.isOpen) || (G.author && G.author.isOpen)) txt = '';
  else if (G.vehicles.active) txt = G.vehicles.promptText ? G.vehicles.promptText() : `${G.vehicles.active.name} · 下车`;
  else if (!p.alive) txt = '';
  else if (p.sit) txt = G.citylife && G.citylife.promptText ? G.citylife.promptText() : '按 F 起身';
  else if (G.rails && G.rails.promptText && G.rails.promptText()) txt = G.rails.promptText();   // v4.17：列车上下车提示 / 到站提示
  else if (G.items.search) txt = '';
  else if (G.quest && G.quest.active && G.quest.promptText()) txt = G.quest.promptText();   // v4.18：《潮汐之钥》交互提示
  else if (G.story && G.story.active && G.story.promptText()) txt = G.story.promptText();
  else if (G.tomb && G.tomb.active && G.tomb.prompt()) txt = G.tomb.prompt();
  else if (G.trench && G.trench.active && (G.trench.work || G.trench.prompt())) txt = G.trench.prompt();   // v4.65：阵地战夺旗 / 携旗 / 归位提示
  else if (G.roofpro && G.roofpro.promptText && G.roofpro.promptText()) txt = G.roofpro.promptText();   // v4.8：电梯 / 防空炮提示
  else if (G.towerpro && G.towerpro.promptText && G.towerpro.promptText()) txt = G.towerpro.promptText();   // v4.39：塔楼电梯提示
  else if (G.relicgate && G.relicgate.promptText && G.relicgate.promptText()) txt = G.relicgate.promptText();   // v4.61：古钥拾取 / 封印石门提示
  else if (p.elevator) txt = '';   // v4.47：乘梯中不显示交互提示
  else if (G.elevators && G.elevators.isElevators && elevatorPrompt(G.elevators)) txt = elevatorPrompt(G.elevators);   // v4.47：入口/地下楼层电梯提示
  else if (G.stationlife && G.stationlife.promptText && G.stationlife.promptText()) txt = G.stationlife.promptText();   // v4.47：地铁站内设备提示
  else if (G.uglife && G.uglife.promptText && G.uglife.promptText()) txt = G.uglife.promptText();   // v4.51：地下城 3.0 物件提示
  else if (G.zonebld && G.zonebld.promptText && G.zonebld.promptText()) txt = G.zonebld.promptText();   // v4.71：新地图终端提示（按 F 使用 …）
  else if (G.civic && G.civic.promptText && G.civic.promptText()) txt = G.civic.promptText();   // v4.68：学校 / 图书馆 / 公用电话亭交互提示
  // v4.32：街头职业 NPC 提示优先于城市交互物（站在摊位前先显示「与摊主交易 / 施舍 / 打赏点歌 …」）
  else if (G.npcs && G.npcs.nearNpc && G.npcs.nearNpc.job && !G.npcs.nearNpc.ride && G.npcs.nearDist <= ((G.citylife && G.citylife.near) ? Math.hypot(G.citylife.near.p.x - p.pos.x, G.citylife.near.p.z - p.pos.z) : 99) + 0.4) txt = G.npcs.promptOf(G.npcs.nearNpc);
  else if (G.citylife && G.citylife.promptText && G.citylife.promptText()) txt = G.citylife.promptText();   // v4.6：城市可交互物提示（v4.20：优先于搜刮容器提示，避免「踢翻垃圾桶」被同位置容器盖住）
  else if (G.items.nearContainer) { const mc = G.items.nearContainer; txt = `搜索 ${mc.meta.name}（约 ${(mc.meta.searchT || 1.4).toFixed(1)} 秒）`; }
  else if (G.terror && G.terror.promptText && G.terror.promptText()) txt = G.terror.promptText();   // v4.14：军火空投 / 产业核心突袭提示
  else if (G.copbuddy && G.copbuddy.promptText && G.copbuddy.promptText()) txt = G.copbuddy.promptText();   // v4.15：警察局派遣亭 —— 申请警员跟班
  else if (G.quest && G.quest.freePrompt && G.quest.freePrompt()) txt = G.quest.freePrompt();   // v4.18：回廊入口 / 守桥人 / 深渊之门
  else if (G.build && G.build.active) txt = '';
  else {
    const dr = nearLockedDoor(p.pos);
    const v = G.vehicles.findNear(p);
    const nearNpc = G.npcs && G.npcs.nearNpc;
    const vdP = v ? Math.hypot(v.rb.translation().x - p.pos.x, v.rb.translation().z - p.pos.z) : 99;
    if (nearNpc && G.npcs.nearDist <= vdP) txt = nearNpc.ride ? `💬 敲车窗与 ${nearNpc.role || '路人'} 交易（F）` : (G.npcs.promptOf ? G.npcs.promptOf(nearNpc) : `💬 与 ${nearNpc.role || '路人'} 交易 / 招呼上车（F）`);   // v4.13 / v4.32
    else if (G.services && G.services.near) txt = G.services.promptText();       // v2.8：功能建筑柜台提示
    else if (dr) txt = G.items.inv.count('keycard') ? `刷门禁卡打开「${dr.name}」（F · 消耗 1 张门禁卡）` : `${dr.name} · 已上锁 —— 需要「门禁卡」（保险柜 / 军需箱 / 尸体里能找到）`;
    else if (v) txt = `驾驶 ${v.name}`;
    else if (G.mode === 'trench' && G.trench && G.trench.active) {
      if (G.trench.inZone(p.team, p.pos.x, p.pos.z)) txt = (G.trench._ammoR ? '📦 弹药补给箱补给中… · ' : G.trench._medNear ? '✚ 野战急救站回血中… · ' : '') + '己方阵地：按 V 修筑工事（16 种蓝图 · 1-9 / [ ] 选）· 按 B 购物';
      else if (G.trench.nearShop(p.team, p.pos.x, p.pos.z)) txt = '己方「野战商店」9m 内：按 B 购买装备 / 道具';
      else { const lot = lotAt(p.pos.x, p.pos.z); if (lot) txt = `空地 · ${lot.name || '废弃工地'}：按 V 打开搭建菜单（建筑材料 ×2 可搭掩体）`; }
    } else { const lot = lotAt(p.pos.x, p.pos.z); if (lot) txt = `空地 · ${lot.name || '废弃工地'}：按 V 打开搭建菜单（建筑材料 ×2 可搭掩体）`; }
  }
  // v3.1：有功能道具且当前无其他交互提示 → 提示 Z 键快捷使用
  if (!txt && p.alive && !G.hud.buyOpen && !G.hud.chatOpen && !G.items.anyOpen() && !(G.trade && G.trade.isOpen) && !(G.npcinteract && G.npcinteract.isOpen) && !(G.terror && G.terror.isOpen) && !(G.copbuddy && G.copbuddy.isOpen) && !G.items.search && G.items.quickFuncName) {
    const fn = G.items.quickFuncName(); if (fn) txt = `按 Z 使用功能道具：${fn}（背包 I 可选用其他道具）`;
  }
  if (txt === _lastPrompt) return;
  _lastPrompt = txt;
  if (txt) { el.classList.remove('hidden'); const t = document.getElementById('interact-text'); if (t) t.textContent = txt; }
  else el.classList.add('hidden');
}

function tryLock() {
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
function showPause(title, sub) {
  // v4.25：暂停（Esc / 失焦 / 章节进入）→ 自动存档（5 秒节流；读档过程中的暂停不写）
  if (G.active && G.save && !G.save._loading && G.solo && !G.spec) {
    const now = performance.now();
    if (now - (G.save._pauseSaveT || 0) > 5000) { G.save._pauseSaveT = now; G.save.autoSave(true, true); }
  }
  const el = $('pause-overlay');
  el.querySelector('.pause-title').textContent = title;
  el.querySelector('.pause-sub').textContent = sub;
  // v4.45：暂停面板右上角显示存档状态（单机已自动存档 / 联机不存档 / 观战）
  const st = $('pause-save-state');
  if (st) {
    if (G.active && G.solo && !G.spec) { st.textContent = '✓ 已自动存档'; st.className = 'pause-state'; }
    else if (G.spec) { st.textContent = '👁 观战模式'; st.className = 'pause-state off'; }
    else { st.textContent = '联机对战 · 不存档'; st.className = 'pause-state off'; }
  }
  refreshPauseMp();   // v4.58：联机暂停面板（改名 / 换队 / 转职 / 成员列表）
  el.classList.remove('hidden');
}
function hidePause() { $('pause-overlay').classList.add('hidden'); }

// v2.4：没能进入房间（如「同一个 IP 一局只能进一次」）→ 收回 HUD、回主菜单并显示原因
function backToMenu(msg) {
  G.active = false; G.net = null; G.solo = false; G.myId = '';
  G.spec = false; document.body.classList.remove('spec-mode');
  if (G.spectator) { try { G.spectator.stop(); } catch (e) {} }
  try { if (G.npcinteract) G.npcinteract.close(true); } catch (e) {}
  try { if (G.trade) G.trade.close(); } catch (e) {}
  if (G.p2p) { try { G.p2p.closeAll(); G.p2p.setEnabled(false); } catch (e) {} G.p2p = null; }
  try { G.hud.hide(); } catch (e) {}
  $('hud').classList.add('hidden'); $('pause-overlay').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('menu-error').textContent = msg || '';
  if (G.save) G.save.refreshMenu();
}

/* ══════════════════════════ 进入游戏 ══════════════════════════ */

async function enterGame(solo) {
  if (G.active) return;
  const name = (($('name-input').value || '').trim() || '玩家').slice(0, 12);
  const room = (($('room-input').value || '').trim() || 'main').slice(0, 16);
  const teamSel = (document.querySelector('#team-btns button.on') || {}).dataset ? document.querySelector('#team-btns button.on').dataset.team : 'auto';
  const roleSel = selectedRole();   // v1.9：职业（兵种）
  LS.set('name', name); LS.set('room', room); LS.set('team', teamSel); LS.set('role', roleSel);

  const modeSelEl = document.querySelector('#mode-btns button.on');
  const modeSel = modeSelEl && MP_MODES.includes(modeSelEl.dataset.mode) ? modeSelEl.dataset.mode : 'classic';
  if (G.mapDef && G.mapDef.kind === 'zone' && (modeSel === 'tomb' || modeSel === 'trench')) {   // v4.69：寻墓 / 阵地战只在完整世界地图
    $('menu-error').textContent = `⚰ 寻墓 / 🛡 阵地战需要完整地图：当前是战区地图「${G.mapDef.name}」。请把「地图」切回「🏙 霓虹城 · 全域」并刷新，或改用经典团战 / 单机训练。`;
    return;
  }
  // v4.70：进入前确保「实际世界地图」= 当前所选地图（主菜单选图 / 联机换图后自动重建世界，再自动回到这里继续进房）
  const specPre = !solo && !!($('spec-check') && $('spec-check').checked);
  if (G.mapDef && MapManager.currentId && G.mapDef.id !== MapManager.currentId) {
    saveAutoJoin(MapManager.currentId, { room, name, team: teamSel, role: roleSel, mode: modeSel, spec: specPre });
    return;
  }
  G._lastJoin = { room, name, team: teamSel, role: roleSel, mode: modeSel, spec: specPre, map: (G.mapDef && G.mapDef.id) || MapManager.currentId };   // v4.70：记住进房参数（切图重连 / 房间换图后自动重连用）
  G.roomId = room;
  G.sfx.resume(); G.sfx.startAmbient();
  closeSettings(); setMenuView('home');
  $('menu').classList.add('hidden');
  $('menu-error').textContent = '';
  $('hud').classList.remove('hidden');
  G.active = true; G.solo = solo; G.phase = 'waiting'; G.myId = '';
  const specWanted = !solo && !!($('spec-check') && $('spec-check').checked);   // v3.3：观战进入（只看不打）
  G.spec = false; document.body.classList.remove('spec-mode');
  if (G.spectator) G.spectator.stop();
  // v2.6：清掉上一轮的模式状态
  if (G.story) G.story.stop();
  if (G.quest) G.quest.stop();
  if (G.tomb) G.tomb.setActive(false);
  if (G.trench) G.trench.setActive(false);
  if (G.build) { G.build.trench = null; G.build.setMode('classic'); }
  G.mode = solo ? 'solo' : modeSel; G.storyMode = false;
  G.playT = 0;   // v4.25：游戏时长（存档里显示）
  G.items.enabled = true; G.items.closeAll();
  G.hud.myId = ''; G.hud.visibleEnemies = new Set();

  if (solo) {
    const team = teamSel === 'CT' ? 'CT' : 'T';
    G.team = team; G.phase = 'live';
    G.hud.myTeam = team; G.hud.myId = 'me'; G.hud.roomId = '';
    G.remote.setSolo(true); G.remote.setLocalTeam(team); G.remote.clear();
    G.vehicles.setNet(null, ''); G.vehicles.netReset();   // v1.8：单机 → 关掉载具联机同步，全部载具本机模拟
    G.items.setNet(null, '');                              // v2.3：单机 → 关闭共享容器同步（本地随机掉落）
    if (G.p2p) { G.p2p.closeAll(); G.p2p.setEnabled(false); G.p2p = null; }   // v3.2：单机不用 P2P
    G.npcs.init();              // v1.7：办公室职员 + 街头行人
    if (G.terror) G.terror.init();   // v4.14：T 组织产业据点 + 守卫（按所选阵营：T 己方 / CT 可突袭）
    if (G.copbuddy) G.copbuddy.init();   // v4.15：警察局派遣亭 + 值班警长 + 警员跟班
    G.player.solo = true; G.player.team = team; G.player.armor = 0; G.player.helmet = false; G.player.money = 1000;   // v1.9：单机初始金币 16000 → 1000
    G.player.netSend = null;
    G.destruct.netSend = null; G.build.netSend = null;   // v2.0：单机不广播
    G.player.setRole(roleSel);
    G.player.resetLoadout();
    let i = 0;
    for (const [x, z, yaw] of G.map.dummySpawns) G.remote.addDummy('d' + (++i), x, z, yaw);
    G.police.setSoloMode();
    G.police.enable();          // 部署 2 辆巡逻警车（各 2 名警员）+ 4 名徒步巡警（通缉清零）
    if (G.c4) G.c4.setSolo();   // v3.7：单机 → C4 本地爆炸判定
    G.player.spawnAt(0, 0, 23.5, 0, true);
    G.player.setMoney(1000);
    G.player.setVital(100, 0, false);
    // v4.23：CT 警用配发 —— 防弹衣 50 + 头盔；制式火力（伤害 +15% / 射速 +10% / 备弹 +40% 在 player.js 内结算）+ 按 J 呼叫城内警力支援
    if (team === 'CT') {
      G.player.armor = 50; G.player.helmet = true; G.player.setVital(G.player.hp, 50, true);
      G.hud.notify('🚔 CT 警用配发：防弹衣 50 + 头盔 · 制式火力（伤害 +15% · 射速 +10% · 备弹 +40%）· 按 J 呼叫城内警力支援（巡警跟班最多 4 名）', 'info');
    }
    G.hud.handleRound({ phase: 'live', timer: 0, round: 0, score: { T: 0, CT: 0 }, lastWin: null });
    $('round-no').textContent = `训练场 · ${ROLES[roleSel].name} · 初始 $1000`;
    $('round-phase').textContent = '自由训练';
    $('timer').textContent = '∞';
    G.hud.setHint(`训练场 · ${ROLES[roleSel].name}：左键开火 · B 商店 · X 职业技能（${ROLES[roleSel].skill.name}）· F 交互 / 搜刮 / 上下车 · V 空地搭建掩体 · I 背包 · H 快捷治疗 · 当街开火 / 撞人 / 杀警会被通缉（★）`, 10);
    // 新手物资：2 卷绷带 + 1 个急救包
    G.items.inv.add('bandage', 2); G.items.inv.add('medkit', 1);
    showPause('点击屏幕锁定鼠标', `训练场已就绪 · 职业：${ROLES[roleSel].name}（X 键技能：${ROLES[roleSel].skill.name}）· 初始金币 $1000 · 12 个训练假人 · 9 辆可驾驶载具 · 警力已部署`);
    return;
  }

  // 联机
  G.player.solo = false;
  if (G.c4) { G.c4.solo = false; G.c4.reset(); }
  const net = new Net(); G.net = net; wireNet(net);
  G.hud.setHint('正在连接服务器…', 5);
  try {
    await net.connect();
  } catch (e) {
    G.active = false; G.net = null; G.hud.hide(); $('hud').classList.add('hidden');
    $('menu').classList.remove('hidden');
    $('menu-error').textContent = '连接服务器失败：' + (e && e.message ? e.message : '请确认已运行 node server.js');
    return;
  }
  G.player.netSend = (m) => net.send(m);
  G.player.setRole(roleSel);
  // v3.2：P2P 直连管理器 —— 收到对等端状态 → remote.applyP2PState；建连 / 断开状态变化 → 写系统消息
  G.p2p = new P2PManager({
    stun: !!G.stunWanted,
    onState: (from, msg) => { if (G.remote) G.remote.applyP2PState((msg && msg.id) || from, msg, performance.now()); },
    onStatus: (id, state, info) => {
      const r = G.remote && G.remote.players.get(id);
      const nm = r ? r.info.name : ((info && info.pr && info.pr.name) || id.slice(0, 6));
      // v4.24：状态消息人性化 —— 建连 / 快速恢复 / 断线回退 / 重试进度 / 放弃
      if (state === 'open') G.hud.addChat(null, info && info.pr && info.pr.iceRestartedAt ? `⇄ P2P 已恢复直连：${nm}（ICE 快速恢复成功）` : `⇄ P2P 直连已建立：${nm}（延迟更低，状态走点对点）`, 'sys');
      else if (state === 'connecting' && info && info.recovered) G.hud.addChat(null, `⇄ P2P 正在恢复：${nm}…`, 'sys');
      else if (state === 'lost' && G.net && G.net.connected) G.hud.addChat(null, `⇄ P2P 闪断：${nm} —— 已自动回退服务器中继，同时后台尝试 ICE 快速恢复…`, 'sys');
      else if (state === 'retry') G.hud.addChat(null, `⇄ P2P 重连 ${nm}：第 ${info && info.attempt || 1} 次（约 ${((info && info.wait || 1500) / 1000).toFixed(1)} 秒后，期间走服务器中继）`, 'sys');
    },
  });
  if (specWanted) { try { G.p2p.closeAll(); G.p2p.setEnabled(false); } catch (e) {} G.p2p = null; G.hud.setHint('正在以观战身份进入房间…', 5); }   // v3.3：观战不需要 P2P 状态通道
  else { G.p2p.setNet(net); G.p2p.setEnabled(G.p2pWanted); }
  const joinMsg = { t: 'join', name, room, team: teamSel, role: roleSel, mode: modeSel, spec: specWanted || undefined, map: (G.mapDef && G.mapDef.id) || MapManager.currentId };   // v4.69：携带地图 id，服务器校验同房地图一致   // v1.9：职业 · v2.6：玩法模式 · v3.3：观战席位
  net.rejoin(joinMsg);   // v3.2：记住 join —— 断线自动重连后自动重发，服务端按 IP 席位续接原命数
  net.send(joinMsg);
}

/* ══════════════════════════ v2.6：故事模式入口 ══════════════════════════ */

function refreshStorySelect(selIdx) {
  const sel = $('story-select'); if (!sel || !G.story) return;
  const un = Math.max(1, G.story.unlocked());            // 至少解锁第一章
  let html = '';
  for (let i = 0; i < STORY_TITLES.length; i++) html += `<option value="${i}" ${i >= un ? 'disabled' : ''}>${STORY_TITLES[i]}${i >= un ? '（未解锁）' : ''}</option>`;
  sel.innerHTML = html;
  sel.value = String(Math.min(Math.max(0, selIdx), un - 1));
  const btn = $('btn-story');
  if (btn) btn.textContent = G.story.unlocked() >= STORY_TITLES.length ? '📖 重温故事（已通关）' : '📖 开始故事';   // v4.45：按钮短文案，章节由左侧下拉选择
}
const STORY_TITLES = STORY_CHAPTERS.map((c) => c.title);   // v4.43：9 章由 story.js 的 CHAPTERS 派生，新增章节无需再手改这里

async function enterStory(chapterIdx) {
  if (G.active) return;
  if (G.mapDef && G.mapDef.kind === 'zone') {   // v4.69：剧情 / 任务只在霓虹城 · 全域
    try { sessionStorage.setItem('cs3d_menu_msg', `📖 剧情战役只在「🏙 霓虹城 · 全域」开放：已将地图切回全域并刷新，请再次点击「开始剧情」。`); } catch (e) {}
    MapManager.select('neon', { silentUrl: false });
    location.reload(); return;
  }
  const name = (($('name-input').value || '').trim() || '夜枭').slice(0, 12);
  G.sfx.resume(); G.sfx.startAmbient();
  closeSettings(); setMenuView('home');
    $('menu').classList.add('hidden'); $('menu-error').textContent = ''; $('hud').classList.remove('hidden');
  G.active = true; G.solo = true; G.storyMode = true; G.phase = 'live'; G.myId = '';
  G.mode = 'story'; G.team = 'T';
  G.playT = 0;   // v4.25
  G.items.enabled = true; G.items.closeAll();
  G.hud.myId = 'me'; G.hud.myTeam = 'T'; G.hud.roomId = ''; G.hud.visibleEnemies = new Set();
  G.tomb.setActive(false); G.trench.setActive(false);
  G.build.trench = null; G.build.setMode('classic');
  G.remote.setSolo(true); G.remote.setLocalTeam('T'); G.remote.clear();
  G.police.disable();
  if (G.terror) G.terror.stop();   // v4.14：故事模式关闭产业网络（避免和剧情敌人冲突）
  if (G.copbuddy) G.copbuddy.stop();   // v4.15：故事模式关闭警员派遣
  if (G.c4) G.c4.setSolo();   // v3.7：故事模式同样支持 C4
  G.vehicles.setNet(null, ''); G.vehicles.netReset();
  G.items.setNet(null, '');
  G.npcs.init();
  G.player.solo = true; G.player.team = 'T'; G.player.armor = 0; G.player.helmet = false; G.player.money = 600;
  G.player.netSend = null;
  G.destruct.netSend = null; G.build.netSend = null;
  G.player.lives = 5;
  G.hud.handleRound({ phase: 'live', timer: 0, round: 0, score: { T: 0, CT: 0 }, lastWin: null });
  // 故事模式：回合栏改成剧情标签（放在 handleRound 之后，避免被它覆盖成「团战 · 战斗中」）
  $('round-no').textContent = `故事模式 · ${STORY_TITLES[clampInt(chapterIdx, 0, STORY_TITLES.length - 1)]}`;
  $('round-phase').textContent = '剧情战役'; $('timer').textContent = '📖';
  if (G.quest) G.quest.stop();
  G.hud.story = G.story;
  G.story.start(chapterIdx);
  showPause('故事模式 · 点击屏幕锁定鼠标', `《黑箱档案》${STORY_TITLES[G.story.ch]} · 跟随右侧任务目标与金色光柱 · 按 F 交互 / 推进对话 · 不传送：章节衔接保留当前位置跑图，阵亡后原地重新部署`);
}
function clampInt(v, a, b) { v = parseInt(v, 10) || 0; return v < a ? a : v > b ? b : v; }

/* ══════════════════════════ v4.18：《潮汐之钥》入口 ══════════════════════════ */
function questTitleOf(i) {
  const c = TIDE_CHAPTERS[i];
  if (c.hidden) return G.quest && G.quest.hiddenUnlocked() ? '？？？ · 无面者（隐藏章节）' : '？？？ · ？？？（隐藏章节 · 未解锁）';
  return c.title;
}
function refreshQuestSelect(selIdx) {
  const sel = $('quest-select'); if (!sel || !G.quest) return;
  const un = Math.max(1, G.quest.unlocked());            // 至少解锁第十二章
  let html = '';
  for (let i = 0; i < TIDE_CHAPTERS.length; i++) {
    const c = TIDE_CHAPTERS[i];
    const ok = c.hidden ? G.quest.hiddenUnlocked() : i < un;
    html += `<option value="${i}" ${ok ? '' : 'disabled'}>${questTitleOf(i)}${ok ? '' : '（未解锁）'}</option>`;
  }
  sel.innerHTML = html;
  const cur = clampInt(selIdx, 0, TIDE_CHAPTERS.length - 1);
  const opts = [...sel.options].filter(o => !o.disabled);
  const pick = opts.reverse().find(o => parseInt(o.value, 10) <= cur) || opts[0];
  sel.value = pick ? pick.value : '0';
  const btn = $('btn-quest');
  if (btn) btn.textContent = (G.quest.load().trueEnd) ? '🌊 重温潮汐（真结局）' : '🌊 开始潮汐之钥';   // v4.45：短文案，章节由左侧下拉选择
}
async function enterQuest(chapterIdx) {
  if (G.active) return;
  if (G.mapDef && G.mapDef.kind === 'zone') {   // v4.69：潮汐任务只在霓虹城 · 全域
    try { sessionStorage.setItem('cs3d_menu_msg', `🌊 潮汐任务只在「🏙 霓虹城 · 全域」开放：已将地图切回全域并刷新，请再次点击「继续任务」。`); } catch (e) {}
    MapManager.select('neon', { silentUrl: false });
    location.reload(); return;
  }
  const name = (($('name-input').value || '').trim() || '夜枭').slice(0, 12);
  G.sfx.resume(); G.sfx.startAmbient();
  closeSettings(); setMenuView('home');
    $('menu').classList.add('hidden'); $('menu-error').textContent = ''; $('hud').classList.remove('hidden');
  G.active = true; G.solo = true; G.storyMode = true; G.phase = 'live'; G.myId = '';
  G.mode = 'story'; G.team = 'T';
  G.playT = 0;   // v4.25
  G.items.enabled = true; G.items.closeAll();
  G.hud.myId = 'me'; G.hud.myTeam = 'T'; G.hud.roomId = ''; G.hud.visibleEnemies = new Set();
  if (G.story) G.story.stop();
  G.tomb.setActive(false); G.trench.setActive(false);
  G.build.trench = null; G.build.setMode('classic');
  G.remote.setSolo(true); G.remote.setLocalTeam('T'); G.remote.clear();
  G.police.disable();
  if (G.terror) G.terror.stop();
  if (G.copbuddy) G.copbuddy.stop();
  if (G.c4) G.c4.setSolo();
  G.vehicles.setNet(null, ''); G.vehicles.netReset();
  G.items.setNet(null, '');
  G.npcs.init();
  G.player.solo = true; G.player.team = 'T'; G.player.armor = 0; G.player.helmet = false; G.player.money = 600;
  G.player.netSend = null;
  G.destruct.netSend = null; G.build.netSend = null;
  G.player.lives = 5;
  G.hud.handleRound({ phase: 'live', timer: 0, round: 0, score: { T: 0, CT: 0 }, lastWin: null });
  G.hud.story = G.quest;
  const idx = clampInt(chapterIdx, 0, TIDE_CHAPTERS.length - 1);
  $('round-no').textContent = `潮汐之钥 · ${TIDE_CHAPTERS[idx].title}`;
  $('round-phase').textContent = '剧情战役'; $('timer').textContent = '🌊';
  G.quest.start(idx);
  showPause('潮汐之钥 · 点击屏幕锁定鼠标', `《潮汐之钥》${TIDE_CHAPTERS[idx].title} · 跟随右侧任务目标与青色光柱 · 按 F 交互 / 推进对话 · 空格×2 = 二段跳 · E = 影步冲刺`);
}

/* ══════════════════════════ v4.25：读档（主菜单 / 游戏内刷新后） ══════════════════════════ */
async function loadFromMenu(slotId) {
  if (!G.save || G.active) return false;
  const rec = G.save.read(slotId); if (!rec) return false;
  G.save._loading = true;
  try {
    if (rec.mode === 'solo' && rec.map && rec.map !== ((G.mapDef && G.mapDef.id) || 'neon') && mapDefOk(rec.map)) {   // v4.69：单机存档绑定地图 → 自动切图刷新
      try { sessionStorage.setItem('cs3d_menu_msg', `💾 存档来自地图「${mapName(rec.map)}」：已切换地图并刷新，请再次点击「继续游戏」。`); } catch (e) {}
      MapManager.select(rec.map, { silentUrl: false }); G.save._loading = false; location.reload(); return false;
    }
    if (rec.mode === 'solo') {
      const tm = rec.team === 'CT' ? 'CT' : 'T';
      document.querySelectorAll('#team-btns button').forEach(b => b.classList.toggle('on', b.dataset.team === tm));
      document.querySelectorAll('#role-btns button').forEach(b => b.classList.toggle('on', b.dataset.role === (ROLES[rec.role] ? rec.role : DEFAULT_ROLE)));
      const ni = $('name-input'); if (ni && rec.name) ni.value = rec.name;
      updateRoleDesc();
      await enterGame(true);
    } else if (rec.mode === 'story') {
      await enterStory(clampInt(rec.ch, 0, STORY_TITLES.length - 1));
    } else if (rec.mode === 'quest') {
      await enterQuest(clampInt(rec.ch, 0, TIDE_CHAPTERS.length - 1));
    } else { G.save._loading = false; return false; }
    if (!G.active) { G.save._loading = false; return false; }
    G.save.applyRecord(rec);
    G.save.lastSlot = slotId;
    G.save._loading = false;
    showPause(`📂 已读取存档 · ${rec.title}`, `${rec.sub || ''} · 点击屏幕继续游戏（Esc 暂停 · F5 快速保存 · F8 快速读取）`);
    if (G.hud && G.hud.notify) G.hud.notify(`📂 已读取存档：${rec.title}`, 'kill');
    refreshStorySelect(rec.mode === 'story' ? rec.ch : 0);
    refreshQuestSelect(rec.mode === 'quest' ? rec.ch : 0);
    return true;
  } catch (e) {
    G.save._loading = false; console.error('[save] load failed', e);
    return false;
  }
}

/* ══════════════════════════ 联机事件 ══════════════════════════ */

function wireNet(net) {
  if (G.c4) G.c4.bindNet(net);   // v3.7：C4 网络消息（c4）
  net.on('welcome', (m) => {
    // v3.3：观战席位 welcome（spec:true）—— 只接收房间现状 + 播放画面，不接管玩家、不进战绩、不开警力 / P2P
    if (m.spec) {
      G.spec = true; G.solo = false;
      G.myId = m.id; G.myName = m.name; G.team = 'SPEC'; G.phase = (m.round && m.round.phase) || 'waiting';
      G.hud.roomId = m.room; G.hud.myId = m.id; G.hud.myTeam = 'SPEC';
      if (G.p2p) { try { G.p2p.closeAll(); G.p2p.setEnabled(false); } catch (e) {} G.p2p = null; }
      G.player.solo = false; G.player.team = 'SPEC'; G.player.netSend = null;
      G.player.setRole(m.role || DEFAULT_ROLE); G.player.resetLoadout();
      G.remote.setSolo(false); G.remote.setLocalTeam('SPEC'); G.remote.clear();
      G.vehicles.setNet((msg) => { if (G.net && G.net.connected) G.net.send(msg); }, m.id);
      G.vehicles.applyWelcome(m.vehicles || []);
      G.destruct.netSend = null; G.build.netSend = null;
      G.build.applyWelcome(m.builds || []);
      G.destruct.applyWelcome(m);
      G.items.setNet((msg) => { if (G.net && G.net.connected) G.net.send(msg); }, m.room, m.lootRound || 0);
      G.items.applyLootWelcome(m.loot || {});
      for (const dm of (m.doors || [])) { const dd = (G.map.lockedDoors || []).find(x => x.id === dm); if (dd) { openLockedDoor(dd); dd.k = 1; dd.panel.position.x = dd.x + dd.slide; } }
      for (const bm of (m.boxes || [])) G.items.addNetBox(bm);
      G.npcs.init();
      if (G.terror) G.terror.stop();
      if (G.copbuddy) G.copbuddy.stop();
      const mode = MP_MODES.includes(m.mode) ? m.mode : 'classic';
      G.mode = mode; G.storyMode = false; G.build.team = 'SPEC';
      G.tomb.setActive(false); G.trench.setActive(false);
      G.build.trench = null; G.build.setMode('classic');
      G.police.disable();
      if (G.c4) { G.c4.solo = false; G.c4.applyWelcome(m.c4); }
      for (const p of m.players) if (p.id !== m.id) G.remote.upsert(p.id, p);
      G.hud.setRoster(m.players);
      G.hud.handleRound(m.round);
      G.spectator.start();
      G.sfx.resume(); G.sfx.startAmbient();
      const mInfo = MODE_INFO[mode] || MODE_INFO.classic;
      G.hud.addChat(null, `👁 已以观战身份进入房间「${m.room}」（${mInfo.name} · 场上 ${m.players.length} 人 · 观战 ${(m.specs || []).length} 人）—— 自由飞行看全图，左键 / [ ] 切换跟随玩家，F 自由 ↔ 跟随`, 'sys');
      showPause('👁 观战模式 · 已进入房间 ' + m.room, `当前玩法：${mInfo.icon} ${mInfo.name} · 不占队 / 不消耗命数 / 不进战绩表 · 自由视角 WASD 飞行 + 空格/CTRL 升降 + 鼠标看 · 左键 / [ ] 切换跟随目标 · F 切自由视角 · 点击屏幕锁定鼠标`);
      return;
    }
    G.spec = false; document.body.classList.remove('spec-mode'); if (G.spectator) G.spectator.stop();
    G.myId = m.id; G.team = m.team; G.phase = (m.round && m.round.phase) || 'waiting';
    // v4.70：联机地图管理 —— 房主标记 + 房间地图；加入成功清掉「切图重连」一次性标记
    G.isHost = !!m.host; G.hostName = m.hostName || ''; G.roomMap = m.map || (G.mapDef && G.mapDef.id) || 'neon'; G.roomId = m.room || G.roomId || '';
    if (m.mode) G.roomMode = m.mode;
    try { for (const k of Object.keys(sessionStorage)) if (k.indexOf('cs3d_mapsw_') === 0) sessionStorage.removeItem(k); } catch (e) {}
    try { if (G.roomMap !== ((G.mapDef && G.mapDef.id) || 'neon')) G.hud.notify(`⚠ 房间地图为「${mapName(G.roomMap)}」，与当前世界不一致—— 请让房主重新换图或退回重进`, 'warn'); } catch (e) {}
    setTimeout(() => { try { refreshPauseMp(); } catch (e) {} }, 0);
    G.hud.roomId = m.room; G.myName = m.name;
    // v3.2：P2P 直连 —— 用房间当信令聊天室；向服务器宣告自己支持 P2P，按 roster 建立 mesh
    G._roster = m.players || [];
    if (G.p2p) {
      G.p2p.setNet(net); G.p2p.setMyId(m.id); G.p2p.setStun(!!G.stunWanted);
      const p2pOn = G.p2p.setEnabled(G.p2pWanted);
      G.p2p.updateRoster(m.players || []);
      if (p2pOn) net.send({ t: 'p2p', on: true });
    }
    // v3.2：续接席位提示（同 IP 重进 / 刷新 / 断线重连 → 按原命数、金钱、击杀继续）
    if (m.resumed && m.seat) {
      G.hud.addChat(null, `↻ 服务器按 IP 记住了你的席位：第 ${m.seat.round} 局 · 剩余 ${m.seat.lives} 条命 · $${m.seat.money} · 击杀 ${m.seat.kills} · 阵亡 ${m.seat.deaths} —— 按原来的命数继续`, 'sys');
      G.hud.notify(`已续接原席位：剩余 ${m.seat.lives} 条命 · $${m.seat.money}`, 'kill');
    }
    G.hud.myId = m.id; G.hud.myTeam = m.team; G.hud.roomId = m.room;
    G.player.team = m.team; G.player.armor = 0; G.player.helmet = false;
    G.player.setRole(m.role || selectedRole());   // v1.9：服务器确认的职业
    // v3.5：恢复服务器记住的徽章（重进 / 续接按原佩戴继续）
    G.player.charms = Array.isArray(m.charms) ? m.charms.filter((id) => CHARM_MAP[id]).slice(0, MAX_CHARMS) : [];
    G.player.recomputeCharms();
    G.player.resetLoadout();
    G.remote.setSolo(false); G.remote.setLocalTeam(m.team); G.remote.clear();
    G.vehicles.setNet((msg) => { if (G.net && G.net.connected) G.net.send(msg); }, m.id);   // v1.8：载具位置联机同步
    G.vehicles.applyWelcome(m.vehicles || []);
    // v2.0：可破坏场景 / 搭建掩体的联机同步（应用房间现状 + 注入广播）
    G.destruct.netSend = (msg) => { if (G.net && G.net.connected) G.net.send(msg); };
    G.build.netSend = (msg) => { if (G.net && G.net.connected && G.player.alive) G.net.send(msg); };
    G.build.applyWelcome(m.builds || []);
    G.destruct.applyWelcome(m);      // 顺序：先复原掩体，再补上「已被摧毁」的清单（含被destroyed的掩体）
    // v2.3：共享容器物资（全服统一）+ 已刷开的门禁门 + 地上的死亡掉落盒
    G.items.setNet((msg) => { if (G.net && G.net.connected) G.net.send(msg); }, m.room, m.lootRound || 0);
    G.items.applyLootWelcome(m.loot || {});
    for (const dm of (m.doors || [])) { const dd = (G.map.lockedDoors || []).find(x => x.id === dm); if (dd) { openLockedDoor(dd); dd.k = 1; dd.panel.position.x = dd.x + dd.slide; } }
    for (const bm of (m.boxes || [])) G.items.addNetBox(bm);
    G.npcs.init();              // v1.7：每台客户端本地生成同样的 NPC（点位固定，行人路线随机）
    if (G.terror) G.terror.init();   // v4.14：T 组织产业据点（与单机一致，全客户端同图）
    if (G.copbuddy) G.copbuddy.init();   // v4.15：警察局派遣亭（与单机一致）
    // v2.6：玩法模式（房间模式由第一个进房的人决定）—— 寻墓 / 阵地战：不启用警力，按模式装配系统
    const mode = MP_MODES.includes(m.mode) ? m.mode : 'classic';
    G.mode = mode; G.storyMode = false;
    G.build.team = m.team;
    G.player.netSend = (msg) => { if (G.net && G.net.connected) G.net.send(msg); };
    if (mode === 'tomb') {
      G.build.setMode('classic');
      G.trench.setActive(false);
      G.tomb.myId = m.id; G.tomb.netSend = G.player.netSend;
      G.tomb.setActive(true); G.tomb.applyWelcome(m.tomb);
    } else if (mode === 'trench') {
      G.tomb.setActive(false);
      G.trench.myTeam = m.team; G.trench.myId = m.id; G.trench.netSend = G.player.netSend;
      G.trench.setActive(true, m.team); G.trench.applyWelcome(m.trench);
      G.build.trench = G.trench; G.build.team = m.team; G.build.setMode('trench', m.team);
      for (const mid of ['sandbag', 'wood_plank', 'concrete_block', 'steel_plate']) G.items.inv.add(mid, 4);   // 阵地战初始建材（每种 4 件 = 可搭 2 个同型掩体）
    } else {
      G.tomb.setActive(false); G.trench.setActive(false);
      G.build.trench = null; G.build.setMode('classic');
    }
    if (mode === 'classic') {
      // v1.6：联机模式同样启用警力（各客户端本地模拟警车 / 巡警；通缉等级经服务器广播；警察伤害走 police_hit 服务器结算）
      G.police.setNetMode(m.id);
      G.police.enable();
      G._policeHintShown = false;
    } else {
      G.police.disable(); G._policeHintShown = true;
      G.hud.notify(`${MODE_INFO[mode].icon} 本房间玩法：${MODE_INFO[mode].name}`, 'info');
      if (mode === 'tomb') G.hud.setHint('寻墓模式：下到地下 B4「远古遗迹」，按 F 拾取圣物并送回中央祭坛 —— 先交 5 件（或打光对方命数）获胜 · 按 F 下楼梯 / 进地下口', 9);
      if (mode === 'trench') G.hud.setHint('阵地战 · 夺旗战场：深入敌方阵地近距离按 F 夺旗（指挥所存活 4 秒护盾 / 被毁后 1.5 秒）→ 扛回己方指挥所 8m 内自动交付 +1 分，先夺 3 分获胜 · 携旗移速 ×0.88、阵亡掉旗 15 秒归位 · 拆敌方指挥所移除旗杆护盾（不再直接判负）· 己方光圈内按 V 修筑 16 种蓝图（可拆可碎）· B 购物', 10);
    }
    for (const p of m.players) if (p.id !== m.id) G.police.setRemoteWanted(p.id, p.wanted || 0);
    for (const p of m.players) if (p.id !== m.id) G.remote.upsert(p.id, p);
    G.hud.setRoster(m.players);
    G.hud.handleRound(m.round);
    if (G.c4) G.c4.applyWelcome(m.c4);   // v3.7：恢复房间当前 C4 状态
    G.player.setFrozen(G.phase === 'freeze' || G.phase === 'waiting');
    G.sfx.resume(); G.sfx.startAmbient();
    showPause('已加入房间：' + m.room, `你的阵营：${m.team === 'T' ? '恐怖分子 · T' : '反恐精英 · CT'} · 职业：${G.player.roleDef().icon} ${G.player.roleDef().name}（X 技能：${G.player.roleDef().skill.name}）· 点击屏幕锁定鼠标开始`);
  });
  net.on('roster', (m) => {
    G.hud.setRoster(m.players);
    G._roster = m.players || [];   // v4.24：缓存名单（运行中开关 P2P 时用它重建）
    // v4.58：同步自己的阵营 / 昵称（暂停面板换队、改名、被服务器智能平衡搬队后立即反映到本地）
    if (G.myId) {
      const me = G._roster.find((q) => q.id === G.myId);
      if (me) {
        if (me.team && me.team !== 'SPEC' && me.team !== G.team) {
          G.team = me.team; G.hud.myTeam = me.team;
          if (G.player) G.player.team = me.team;
          try { G.remote.setLocalTeam(me.team); } catch (e) {}
        }
        if (me.name && me.name !== G.myName) { G.myName = me.name; const ni = $('name-input'); if (ni) ni.value = me.name; }
      }
    }
    // v4.70：房主标记（服务端 roster 里每项带 host）
    G.isHost = !!(me && me.host);
    const hp = G._roster.find((q) => q.host); if (hp) G.hostName = hp.name || '';
    refreshPauseMp();
    if (G.p2p) G.p2p.updateRoster(m.players);   // v3.2：玩家进出 → 建立 / 关闭 P2P 直连
    const ids = new Set(m.players.map(p => p.id));
    for (const p of m.players) if (p.id !== G.myId) G.remote.upsert(p.id, p);
    for (const id of [...G.remote.players.keys()]) {
      const r = G.remote.players.get(id);
      if (!ids.has(id) && !r.fixed) G.remote.remove(id);
    }
    for (const p of m.players) if (p.id !== G.myId) G.police.setRemoteWanted(p.id, p.wanted || 0);
  });
  // v4.58：暂停面板 —— 改名成功 / 服务器智能平衡通知
  net.on('renamed', (m) => {
    G.myName = m.name; const ni = $('name-input'); if (ni) ni.value = m.name; LS.set('name', m.name);
    if (G.hud) G.hud.notify(`✏ 已改名为「${m.name}」`, 'info');
    refreshPauseMp();
  });
  net.on('balance', () => { refreshPauseMp(); });
  // v4.70：房主切换了房间地图 —— 全员自动切图并重连（房主自己 0.4 秒后切，其他玩家 1.6 秒后切，附可点击提示条）
  net.on('roommap', (m) => {
    if (!m || !m.map) return;
    G.roomMap = m.map; G.roomMode = m.mode || G.mode; G.roomMapName = m.mapName || mapName(m.map);
    if (m.forcedMode) G.mode = 'classic';
    refreshPauseMp();
    const lj = Object.assign({ room: G.roomId || (G._lastJoin && G._lastJoin.room) || 'main', name: G.myName || (G._lastJoin && G._lastJoin.name) || '', team: G._lastJoin && G._lastJoin.team, role: G._lastJoin && G._lastJoin.role, mode: (G._lastJoin && G._lastJoin.mode) || G.mode, spec: !!G.spec }, G._lastJoin || {});
    lj.room = G.roomId || lj.room || 'main'; lj.map = m.map;
    const isMine = (m.byId && m.byId === G.myId) || G.isHost;
    const delay = isMine ? 400 : 1600;
    const doSwitch = () => { if (G._mapSwitchTimer) { clearTimeout(G._mapSwitchTimer); G._mapSwitchTimer = null; } saveAutoJoin(m.map, lj); };
    try { if (G.hud) G.hud.notify(`🗺 房主 ${m.by || G.hostName || ''} 把房间地图切换为「${G.roomMapName}」—— ${Math.round(delay / 100) / 10} 秒后自动切图并重新加入…`, 'info'); } catch (e) {}
    showMapSwitch(m, delay, doSwitch);
    if (G._mapSwitchTimer) clearTimeout(G._mapSwitchTimer);
    G._mapSwitchTimer = setTimeout(doSwitch, delay);
  });
  // v1.6：服务器广播的通缉等级（全房间可见 → 每个人的本地警力都会去追捕被通缉的玩家）
  net.on('wanted', (m) => {
    if (m.id === G.myId) return;
    G.police.setRemoteWanted(m.id, m.w);
    if (m.w > 0) G.hud.addChat(null, `★ ${m.name || '玩家'} 被警方通缉（★${m.w}）`, 'sys');
  });
  // v2.0：可破坏场景 / 搭建掩体同步
  net.on('destr', (m) => { G.destruct.onNet(m); });
  net.on('build', (m) => { G.build.onNet(m); G.hud.notify(`${m.name || '玩家'} 搭建了掩体`, ''); });
  net.on('unbuild', (m) => { G.build.onNetRemove(m); });     // v4.63：拆除掩体同步
  // v2.6：寻墓模式圣物 / 阵地战建筑 广播
  net.on('relic', (m) => { if (G.tomb) G.tomb.onNet(m); });
  net.on('tb', (m) => { if (G.trench) G.trench.onNet(m); });
  net.on('flag', (m) => { if (G.trench) G.trench.onFlag(m); });   // v4.65：阵地战夺旗广播（take/drop/return/exposed/score/reset）
  net.on('fx', (m) => { G.remote.onFx(m); });   // v3.1：功能道具状态同步（光学迷彩等）
  net.on('rtc', (m) => { if (G.p2p) G.p2p.handleSignal(m); });   // v3.2：房间信令（offer / answer / ICE）
  // v3.2：服务器改房间 —— 收到 roomchange 后清掉旧房间的房间级状态，随后新房间的 welcome 会重建一切
  net.on('roomchange', (m) => {
    G.hud.notify(`服务器把你移到了房间「${m.room}」（${m.by || '服务器'}）`, 'warn');
    G.hud.addChat(null, `➜ 正在切换到房间「${m.room}」（${m.by || '服务器'}）…`, 'sys');
    LS.set('room', m.room); const ri = $('room-input'); if (ri) ri.value = m.room;
    try { G.remote.clear(); } catch (e) {}
    try { G.vehicles.netReset(); } catch (e) {}
    try { G.items.onNetBox({ act: 'clear' }); } catch (e) {}
    try { G.trench.setActive(false); G.tomb.setActive(false); } catch (e) {}
    G.phase = 'waiting';
    if (G.p2p) G.p2p.closeAll();
    try { net.rejoin({ t: 'join', name: G.myName || (($('name-input') || {}).value || '玩家'), room: m.room, team: 'auto', role: G.player.role, mode: G.mode, spec: G.spec || undefined, map: (G.mapDef && G.mapDef.id) || 'neon' }); } catch (e) {}
  });
  net.on('snap', (m) => G.remote.applySnapshot(m.p, performance.now()));
  // v1.8：载具位置联机同步
  net.on('veh', (m) => G.vehicles.onNetVeh(m));
  net.on('vehDeny', (m) => {
    G.hud.notify(`这辆载具正由 ${m.by || '其他玩家'} 驾驶`, 'warn');
    if (G.vehicles.active && G.vehicles.active.id === m.id) G.vehicles.exit(false);
  });
  net.on('spawn', (m) => {
    G.player.setFrozen(m.phase === 'freeze' || m.phase === 'waiting');
    G.player.spawnAt(m.x, m.y, m.z, m.yaw, !!m.reset, !!m.respawn);       // v2.3：respawn=true → 保留武器并补满弹药
    G.player.setVital(100, m.armor || 0, !!m.helmet);                      // 重生带入死亡期间买到的护甲 / 头盔
    if (m.lives !== undefined) { G.player.lives = m.lives; G.hud.setRespawn(null); }
    G.police.resetWanted();              // v1.6：新回合 / 重新部署 → 通缉清零
    if (m.respawn) G.hud.notify('已在出生点重生', 'kill');
    if (m.resumed) G.hud.notify(`已回到战场（续接席位 · 剩余 ${m.lives} 条命 · 护甲 ${m.armor || 0}）`, 'kill');
    if (m.phase === 'freeze') G.hud.setHint('按 B 打开购买菜单 · 1/2/3/4 切换武器 · 右键开镜', 4.5);
  });
  // v2.3：阵亡通知（30 秒重生倒计时 + 剩余命数）
  net.on('dead', (m) => {
    G.player.lives = m.lives;
    G._deadLives = m.lives; G._deadRespawnIn = m.respawnIn || 0;
    G.hud.setRespawn(m.respawnIn || 0, m.lives);
  });
  // v2.3：共享容器物资（全服统一）/ 死亡掉落盒 / 别人刷开的门禁门
  net.on('lootState', (m) => G.items.onNetLoot(m));
  net.on('lootReset', (m) => { G.items.onLootReset(m); G.hud.notify('新的一局开始：全图搜刮容器物资已恢复', ''); });   // v2.3：只有一局完整结束（新一局开始）才刷新物资
  net.on('box', (m) => G.items.onNetBox(m));
  net.on('door', (m) => {
    const d = (G.map.lockedDoors || []).find(x => x.id === m.id);
    if (d && !d.open) { openLockedDoor(d); G.hud.notify(`${m.by || '玩家'} 刷开了「${d.name}」`, ''); }
  });
  net.on('money', (m) => { G.player.setMoney(m.v); if (m.denied) G.hud.notify(m.denied, 'warn'); });
  // v1.9：/role 转职（冻结 / 等待期）→ 重置为该职业的初始武器
  net.on('reroll', (m) => {
    if (!ROLES[m.role]) return;
    G.player.setRole(m.role);
    G.player.resetLoadout();
    G.player.switchTo(G.player.loadout.primary ? 'primary' : 'secondary', true);
    const rd = G.player.roleDef();
    G.hud.notify(`转职为 ${rd.icon} ${rd.name}：初始武器已更换，X 技能「${rd.skill.name}」就绪`, 'kill');
  });
  net.on('vital', (m) => G.player.setVital(m.hp, m.armor, m.helmet, m.alive));
  net.on('hurt', (m) => G.player.onHurt(m));
  // v4.0：服务器权威状态列表（负面状态计时 / 解除）与持续伤害结算
  net.on('status', (m) => {
    if (!m || !Array.isArray(m.list)) return;
    if (m.id === G.myId) { if (G.player.setServerStatuses) G.player.setServerStatuses(m.list); }
    else if (G.remote.setStatus) G.remote.setStatus(m.id, m.list);
  });
  net.on('dot', (m) => { if (m && G.player.onDot) G.player.onDot(m); });
  // v3.9：服务器权威断肢广播 —— 被打的人屏幕大出血 + 肢体残障；其他人看到断臂断腿 + 断肢飞出
  net.on('limb', (m) => {
    if (!m || !m.part) return;
    if (m.id === G.myId) { G.player.onLimbSevered(m.part); return; }
    const r = G.remote.players.get(m.id);
    if (r && r.alive) G.remote.severRemote(m.id, m.part, null);
  });
  net.on('kill', (m) => {
    const w = WEAPONS[m.weapon];
    G.hud.killfeed(m.killerName, m.victimName, w ? w.cn : (m.weapon || '击杀'), m.hs, m.killer === G.myId || m.victim === G.myId);
    if (m.killer === G.myId) G.player.onKillConfirmed(m.reward || 300, m.weapon, m.hs);
    if (m.killer === G.myId) G.police.reportCrime('kill', G.player.pos);     // v1.6 联机：击杀敌人 → 通缉 +1.2（附近有警察时）
    if (m.victim === G.myId && G.player.alive) G.player.die(m.killerName, m.weapon, m.hs);
    else if (m.victim !== G.myId) {
      // 其他玩家阵亡：按击杀者→受害者的方向施加冲量，生成关节布娃娃
      const v = G.remote.players.get(m.victim); const k = G.remote.players.get(m.killer);
      let dir = null;
      if (v && k) { const dx = v.x - k.x, dz = v.z - k.z, l = Math.hypot(dx, dz) || 1; dir = { x: dx / l, y: 0.12, z: dz / l }; }
      G.remote.killRemote(m.victim, dir, m.hs);
    }
  });
  net.on('shot', (m) => {
    const r = G.remote.players.get(m.id); if (!r) return;
    const def = WEAPONS[m.weapon]; if (!def) return;
    const mp = G.remote.getMuzzlePos(r);
    if (G.remote.onShot) G.remote.onShot(r, def);   // v4.35：远处玩家开枪 → 枪身后坐 / 身体抖动
    G.effects.muzzleFlash(mp, null, { size: def.type === 'sniper' ? 0.55 : def.type === 'pistol' ? 0.25 : 0.42, light: 10 });
    if (G.effects.muzzleSmoke && def.type !== 'knife') G.effects.muzzleSmoke(mp, { x: -Math.sin(r.yaw), y: 0.05, z: -Math.cos(r.yaw) });   // v3.9：远处玩家开枪的枪口硝烟
    G.sfx.spatial(def.type === 'knife' ? 'knife' : (def.sound || 'rifle'), mp[0], mp[1], mp[2], { vol: 0.95, maxDist: 85 });
  });
  net.on('boom', (m) => {
    const { kind, x, y, z } = m;
    const dist = Math.hypot(x - G.player.pos.x, z - G.player.pos.z);
    // v4.31：远端爆炸统一进入 HazardSystem.explodeRemote（预设表 / 室内加成 / 碎屑 / 破墙遮挡 / 载具连锁 / 起火；玩家伤害由服务器裁决）
    if (G.hazard && (kind === 'he' || kind === 'frag' || kind === 'rocket' || kind === 'gl' || kind === 'c4' || kind === 'barrel' || kind === 'vehicle')) {
      G.hazard.explodeRemote(kind, x, y, z);
      return;
    }
    if (G.hazard && (kind === 'molotov' || kind === 'incendiary')) {
      G.sfx.spatial('glass', x, y, z, { vol: 0.9, maxDist: 45 });
      G.sfx.spatial('fire', x, y, z, { vol: 0.9, maxDist: 45 });
      G.hazard.fire.start(x, z, { radius: kind === 'incendiary' ? 3.8 : 3.4, duration: kind === 'incendiary' ? 8 : 7, dps: kind === 'incendiary' ? 26 : 22, source: kind, net: false });
      return;
    }
    if (kind === 'he') {
      G.effects.explosion([x, y, z], 8.5);
      G.sfx.spatial('explosion', x, y, z, { vol: 1.0, maxDist: 110 });
      if (dist < 26) G.effects.shake = Math.max(G.effects.shake, 0.7 * (1 - dist / 26));
      G.physics && G.physics.applyExplosion(x, y, z, 9.6, 7.0);      // 其他玩家扔的手雷也会掀翻箱子/油桶/布娃娃
      if (G.destruct) G.destruct.damageArea(x, y, z, 9.5, 270);          // v2.0：其他玩家的爆炸同样拆墙 / 炸掩体
      G.player.applyBlast(x, y, z, 10.5, 6.6);
    } else if (kind === 'rocket') {
      // v4.30：其他玩家发射的 RPG 火箭弹爆炸
      G.effects.explosion([x, y, z], 9.5);
      G.sfx.spatial('explosion', x, y, z, { vol: 1.25, maxDist: 170 });
      if (dist < 34) G.effects.shake = Math.max(G.effects.shake, 0.95 * (1 - dist / 34));
      G.physics && G.physics.applyExplosion(x, y, z, 13.0, 9.8);
      if (G.destruct) G.destruct.damageArea(x, y, z, 12.0, 1200);
      G.player.applyBlast(x, y, z, 13.5, 11.0);
      try { G.physics.spawnDebris(x, y + 0.2, z, 16, 0x5a5f66, 7.0, 'metal'); } catch (e) {}
    } else if (kind === 'gl') {
      // v4.30：其他玩家发射的 M79 榴弹爆炸
      G.effects.explosion([x, y, z], 5.6);
      G.sfx.spatial('explosion', x, y, z, { vol: 1.05, maxDist: 105 });
      if (dist < 20) G.effects.shake = Math.max(G.effects.shake, 0.5 * (1 - dist / 20));
      G.physics && G.physics.applyExplosion(x, y, z, 7.2, 7.0);
      if (G.destruct) G.destruct.damageArea(x, y, z, 5.9, 420);
      G.player.applyBlast(x, y, z, 6.4, 6.8);
    } else if (kind === 'flash') {
      G.effects.flashBurst([x, y, z]);
      G.sfx.spatial('flash', x, y, z, { vol: 0.9, maxDist: 60 });
      G.player.applyFlash(x, y, z, 14, 4.2);
    } else if (kind === 'smoke') {
      G.effects.smokeCloud([x, 0, z], 4.8, 16);
      G.sfx.spatial('smoke', x, y, z, { vol: 0.9, maxDist: 55 });
    } else if (kind === 'molotov' || kind === 'incendiary') {
      G.sfx.spatial('glass', x, y, z, { vol: 0.9, maxDist: 45 });
      G.effects.fireArea([x, 0, z], kind === 'incendiary' ? 3.8 : 3.4, kind === 'incendiary' ? 8 : 7);
      G.sfx.spatial('fire', x, y, z, { vol: 0.9, maxDist: 45 });
    } else if (kind === 'frag') {
      // v3.7：破片手雷 —— 大范围高伤爆炸
      G.effects.explosion([x, y, z], 10.5);
      G.sfx.spatial('explosion', x, y, z, { vol: 1.1, maxDist: 120 });
      if (dist < 32) G.effects.shake = Math.max(G.effects.shake, 0.85 * (1 - dist / 32));
      G.physics && G.physics.applyExplosion(x, y, z, 12.5, 8.2);
      if (G.destruct) G.destruct.damageArea(x, y, z, 11.5, 680);
      G.player.applyBlast(x, y, z, 20.5, 8.2);
      try { G.physics.spawnDebris(x, y + 0.2, z, 14, 0x5a5f66, 6.5, 'metal'); } catch (e) {}
    } else if (kind === 'stun') {
      // v3.7：震撼弹 —— 范围减速 50% + 耳鸣
      G.effects.flashBurst([x, y, z]);
      G.sfx.spatial('flash', x, y, z, { vol: 1.0, maxDist: 70, rate: 0.6 });
      G.player.applyFlash(x, y, z, 9, 3.4);
      G.player.applyStun(x, y, z, 9, 2.8);
      if (dist < 22) { G.effects.shake = Math.max(G.effects.shake, 0.5 * (1 - dist / 22)); }
    } else if (kind === 'gas') {
      // v4.0：毒气弹 —— 绿色毒气云持续 12 秒（area 状态由服务器 status + 本地 gases 检测双重生效）
      G.effects.gasCloud([x, 0, z], 4.6, 12);
      G.sfx.spatial('gas', x, y, z, { vol: 0.95, maxDist: 55 });
    } else if (kind === 'cryo') {
      // v4.0：冰霜弹 —— 冰爆范围冻伤；v4.31：同时压灭范围内火场
      G.effects.frostBurst([x, y, z], 6.5);
      G.sfx.spatial('frost', x, y, z, { vol: 1.0, maxDist: 60 });
      if (G.hazard && G.hazard.fire) G.hazard.fire.extinguish(x, z, 7.5);
      if (dist < 6.5) G.effects.shake = Math.max(G.effects.shake, 0.25);
    } else if (kind === 'decoy') {
      // v3.7：诱饵手雷 —— 模拟枪声把警察 / 对手吸引过去
      G.sfx.spatial('pistol', x, y, z, { vol: 1.0, maxDist: 95 });
      try { if (G.police && dist < 60) G.police.reportCrime('decoy', { x, z }); } catch (e) {}
    }
  });
  net.on('chat', (m) => G.hud.addChat(m.name, m.text, m.from === G.myId ? 'mine' : ''));
  net.on('sys', (m) => G.hud.addChat(null, m.text, 'sys'));
  net.on('round', (m) => {
    if (m.phase === 'waiting' && G.phase !== 'waiting') G.hud.setHint('等待其他玩家加入（需 T / CT 双方都有玩家）…', 4);
    G.phase = m.phase;
    if (m.mode && MP_MODES.includes(m.mode)) G.mode = m.mode;
    G.hud.handleRound(m);
    if (G.c4) { if (m.phase === 'waiting' || m.phase === 'freeze') G.c4.onRound(null); else G.c4.onRound(m.c4); }
    G.player.setFrozen(m.phase === 'freeze' || m.phase === 'waiting');
    G.police.setRoundLive(m.phase === 'live' && G.mode === 'classic');   // v1.6：联机警力只在经典团战的回合进行中追捕 / 开火 / 被通缉
    if (m.phase === 'freeze') G.police.resetWanted();
    if (m.phase === 'live' && !G.player.alive && m.resp && m.resp[G.myId] !== undefined) {
      G._deadRespawnIn = m.resp[G.myId];
      G.hud.setRespawn(m.resp[G.myId], G._deadLives !== undefined ? G._deadLives : G.player.lives);
    }
    if (m.phase === 'live' && !G._policeHintShown && G.mode === 'classic') {
      G._policeHintShown = true;
      G.hud.setHint('警力已上线：当街开火 / 撞人 / 击杀会累积通缉（★）—— 警车与巡警会追捕，队友也能看到通缉 · 甩掉视线 9 秒通缉才下降 · 被击倒则通缉清零', 6);
    }
  });
  net.on('roundReward', (m) => G.hud.roundReward(m.win, m.reward, m.streak));
  net.on('status', (info) => {
    // v4.24：连接状态机 —— 断线 / 重连成功都给玩家明确反馈（徽标同步变色）
    if (!G.active || G.solo || !info) return;
    if (info.state === 'open' && G._netWasDown) {
      G._netWasDown = false;
      G.hud.addChat(null, `✅ 服务器重新连接成功（RTT ${net.rtt} ms）—— 席位与命数已自动续接`, 'sys');
      G.hud.notify('✅ 已重新连接服务器', 'kill');
    } else if (info.state === 'reconnecting') G._netWasDown = true;
  });
  net.on('close', () => {
    G._netWasDown = true;
    if (G.active && !G.solo) G.hud.setHint('与服务器的连接已断开，正在自动重连（重连后按 IP 席位续接命数）…', 8);
    // v3.2：P2P 直连不跟着断 —— WebSocket 重连期间对等端仍能互相收到位置；重连后如果席位复用同一个玩家 id，P2P 连接原样续用
  });
  // v2.4：服务器拒绝入场（同一个 IP 在本局已经进过一次）→ 断开、回主菜单，把原因显示在菜单里
  // v4.70：地图不一致（code=map）→ 自动切到房间地图并重连一次；再失败才回主菜单提示
  net.on('err', (m) => {
    try { net.close(); } catch (e) {}
    if (m && m.code === 'map' && mapDef(m.roomMap) && G.mapDef && G.mapDef.id !== m.roomMap && (G._lastJoin || G.solo === false)) {
      const key = 'cs3d_mapsw_' + ((G._lastJoin && G._lastJoin.room) || 'room');
      let tried = 0; try { tried = parseInt(sessionStorage.getItem(key) || '0', 10) || 0; } catch (e) {}
      if (tried < 1 && !G.solo) {
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
        try { if (G.hud) G.hud.notify(`🗺 房间地图是「${mapName(m.roomMap)}」，正在自动切图并重新加入…`, 'info'); } catch (e) {}
        saveAutoJoin(m.roomMap, Object.assign({}, G._lastJoin || {}));
        return;
      }
      try { sessionStorage.removeItem(key); } catch (e) {}
      backToMenu(`🗺 房间地图已切换为「${mapName(m.roomMap)}」，自动切图重连未成功（可能房间刚被重建或房主又换了图），请回到联机大厅重新加入。`);
      return;
    }
    backToMenu(m.msg || '无法加入房间');
  });
}

/* ══════════════════════════ v3.3：局域网联机平台面板 ══════════════════════════ */
const LAN_MODE_INFO = { classic: ['⚔', '经典团战'], tomb: ['⚰', '寻墓模式'], trench: ['🛡', '阵地战'] };
let _lanTimer = null, _lanBusy = false, _lanData = null;
function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function lanHostOf(n) { return (n.ip || (n.ips && n.ips[0]) || '127.0.0.1') + ':' + n.port; }
function mapDefOk(id) { return MAP_IDS.indexOf(id) >= 0; }
function lanRoomRow(r, btnAttr) {
  const mi = LAN_MODE_INFO[r.mode] || LAN_MODE_INFO.classic; const live = r.phase === 'live';
  const stTxt = live ? '战斗中' : r.phase === 'end' ? '结算中' : '等待中';
  const rm = r.map || 'neon', rd = mapDef(rm) || {};
  return `<div class="lan-room"><span class="lr-name">${escHtml(r.id)}</span><span class="lr-mode ${live ? 'live' : ''}">${mi[0]} ${mi[1]} · ${stTxt}</span><span class="lr-map" title="房间地图：${escHtml(mapName(rm))}">🗺 ${rd.icon || ''} ${escHtml(mapShortName(rm))}</span><span class="lr-meta">${r.players} 人${r.specs ? ' · 👁' + r.specs : ''}${r.round ? ' · 第 ' + r.round + ' 局' : ''}</span>${btnAttr}</div>`;
}
async function refreshLanPanel() {
  if (_lanBusy) return;
  _lanBusy = true;
  try {
    const j = await (await fetch('/api/lan', { cache: 'no-store' })).json();
    _lanData = j; renderLanPanel(j);
  } catch (e) {
    const el = $('lan-self'); if (el) el.innerHTML = `<span class="ls-warn">本机节点接口不可用（当前页面不是由 CS3D 客户端启动的？）</span>`;
  } finally { _lanBusy = false; }
}
function renderLanPanel(j) {
  const self = j.self || {}, nodes = j.nodes || [];
  const roomNow = (($('room-input') && $('room-input').value || '').trim() || 'main').slice(0, 16);
  const addr = `${(self.ips && self.ips[0]) || location.hostname || '127.0.0.1'}:${self.port || location.port || 8090}`;
  const addrCode = `${addr}#${roomNow}`;   // v4.24：房间码 = ip:port#房间名（发给对方，粘贴到「手动连接」就能直达该房间）
  const codeEl = $('lan-code'); if (codeEl) codeEl.textContent = addrCode;
  const selfEl = $('lan-self');
  if (selfEl) {
    const disc = self.discovery ? `<b>● 正在广播</b>（UDP ${self.udpPort || 45654} · 每 2 秒一次）` : `<span class="ls-warn">○ 未广播</span>（局域网发现套接字未启动，可用手动 IP:端口 连接）`;
    selfEl.innerHTML = `🖥 本机节点：<b>${escHtml(self.name || 'CS3D 电脑')}</b> · <span class="ls-id">节点 ID ${escHtml(self.nodeId || '-')}</span> · ${disc} · 版本 v${escHtml(j.version || '3.3')}<br>联机地址：<span class="ls-id">http://${escHtml(addr)}/</span> · 同一 Wi-Fi 下的其他电脑打开 CS3D 后会在右侧自动看到这台电脑和它的房间；也可以把上面的<span class="ls-id">房间码 ${escHtml(addrCode)}</span> 发给对方，粘贴到右下「手动连接」就能直达这个房间`;
  }
  const lr = $('lan-local-rooms');
  if (lr) {
    const rooms = self.rooms || [];
    lr.innerHTML = rooms.length ? rooms.map((r) => lanRoomRow(r, `<button type="button" class="btn tiny primary" data-lan-local="${escHtml(r.id)}">加入本机</button>`)).join('')
      : `<div class="lan-empty">本机还没有房间 —— 输入房间名点下面「＋ 在本机开房并进入」当主机；或者直接让同一 Wi-Fi 的伙伴加入你这台电脑（他们加入时会在你这台电脑上自动建房）</div>`;
  }
  const nd = $('lan-nodes');
  if (nd) {
    if (!nodes.length) nd.innerHTML = `<div class="lan-empty">还没有发现其他电脑 —— 确认其他电脑也运行了同一个 CS3D 客户端（Windows 双击 start.bat），并在同一个 Wi-Fi / 网段下；或者把本机房间码发给对方，在下面「手动连接」里直连。</div>`;
    else nd.innerHTML = nodes.map((n) => {
      const host = lanHostOf(n); const ping = n.ping || 0;
      const pc = ping < 12 ? 'good' : ping < 45 ? 'mid' : 'bad';
      const rooms = (n.rooms || []).map((r) => lanRoomRow(r, `<button type="button" class="btn tiny primary" data-lan-join="${escHtml(host)}|${escHtml(r.id)}|${escHtml(r.map || 'neon')}">加入</button>`)).join('')
        || '<div class="ln-none">这台电脑在线，当前没有房间 —— 点右上角「直接连这台主机」在它上面开一个</div>';
      return `<div class="lan-node">
        <div class="ln-head"><span class="ln-name">🖥 ${escHtml(n.name || 'CS3D 电脑')}</span><span class="ln-addr">${escHtml(host)}</span><span class="ln-ping ${pc}">${n.ping ? n.ping + ' ms' : '探测中…'}</span>${n.ver ? `<span class="ln-addr">v${escHtml(n.ver)}</span>` : ''}<button type="button" class="btn tiny" data-lan-join="${escHtml(host)}|main" style="margin-left:auto">直接连这台主机</button></div>
        <div class="ln-rooms">${rooms}</div></div>`;
    }).join('');
  }
  const tip = $('lan-scan-tip'); if (tip) tip.textContent = `已发现 ${nodes.length} 台 · ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`;
}
function bindLanPanel() {
  const panel = $('lan-panel'); if (!panel) return;
  // v4.70：大厅「开房地图」下拉（在本机开房用哪张地图；切换即重建世界并留在联机大厅）
  const lms = $('lan-map-sel');
  if (lms) {
    lms.innerHTML = MAP_IDS.map((id) => { const d = mapDef(id); return `<option value="${id}">${d ? d.icon + ' ' + d.name : id}</option>`; }).join('');
    lms.value = MapManager.currentId || 'neon';
    lms.addEventListener('change', () => {
      const v = lms.value; if (v === MapManager.currentId) return;
      try { sessionStorage.setItem('cs3d_menu_view', 'lan'); sessionStorage.setItem('cs3d_menu_msg', `🗺 开房地图已切换为「${mapName(v)}」，世界已按该地图重建，可直接开房或加入同图房间。`); } catch (e) {}
      MapManager.select(v, { silentUrl: false });
      try { location.reload(); } catch (e) {}
    });
  }
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'btn-lan-refresh') { refreshLanPanel(); return; }
    if (t.id === 'btn-lan-copy') {
      const txt = ($('lan-code') && $('lan-code').textContent) || (location.host + '#' + ((($('room-input') || {}).value || 'main').trim() || 'main'));
      try { navigator.clipboard.writeText(txt); } catch (err) {}
      t.textContent = '✅ 已复制房间码'; setTimeout(() => { t.textContent = '复制'; }, 1400);
      return;
    }
    if (t.dataset.lanLocal) {
      // v4.70：加入本机房间 —— 房间地图与世界地图不同 → 自动切图并重连进房；相同则直接进
      const rid = t.dataset.lanLocal;
      const ri = $('room-input'); if (ri) ri.value = rid; const sc = $('spec-check'); if (sc) sc.checked = false;
      const info = ((_lanData && _lanData.self && _lanData.self.rooms) || []).find((r) => String(r.id) === String(rid));
      const rm = (info && info.map) || 'neon';
      const world = (G.mapDef && G.mapDef.id) || MapManager.currentId;
      if (rm !== world) {
        const msel = (document.querySelector('#mode-btns button.on') || {}).dataset;
        saveAutoJoin(rm, { room: rid, name: (($('name-input').value || '').trim() || '玩家').slice(0, 12), team: (document.querySelector('#team-btns button.on') || {}).dataset ? document.querySelector('#team-btns button.on').dataset.team : 'auto', role: selectedRole(), mode: (msel && msel.mode) || 'classic', spec: false });
        return;
      }
      enterGame(false); return;
    }
    if (t.dataset.lanJoin) {
      const [host, room, rmap] = t.dataset.lanJoin.split('|');
      const wantSpec = ($('spec-check') && $('spec-check').checked) ? '&spec=1' : '';
      const mp = rmap && mapDef(rmap) && rmap !== 'neon' ? `&map=${encodeURIComponent(rmap)}` : '';   // v4.70：远程链接带上房间地图，目标主机打开即按该地图重建世界
      location.href = `http://${host}/?room=${encodeURIComponent(room || 'main')}${mp}&autojoin=1${wantSpec}`;   // v3.3：直连对方主机（对方电脑就是主机）
    }
  });
  const hostBtn = $('btn-lan-host');
  if (hostBtn) hostBtn.addEventListener('click', () => {
    const nm = (($('lan-new-room').value || '').trim() || 'lan1').slice(0, 16);
    const ri = $('room-input'); if (ri) ri.value = nm; const sc = $('spec-check'); if (sc) sc.checked = false;
    enterGame(false);
  });
  const manBtn = $('btn-lan-manual');
  if (manBtn) manBtn.addEventListener('click', () => {
    // v4.24：支持整段房间码 / 网址直接粘贴 —— 192.168.1.23:8090#sq1 · http://192.168.1.23:8090/?room=sq1 · 192.168.1.23:8090/sq1
    let raw = (($('lan-manual-addr').value || '').trim());
    if (!raw) { G.hud.notify('请输入对方的房间码（例：192.168.1.23:8090#lan1）或 IP:端口', 'warn'); return; }
    let room = '', a = raw;
    const mHash = a.match(/^(.*?)#(.+)$/); if (mHash) { a = mHash[1]; room = mHash[2]; }
    a = a.replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    const mQ = raw.match(/[?&]room=([^&#]+)/i); if (mQ) room = decodeURIComponent(mQ[1]);
    const mSlash = a.match(/^([^/]+)\/(.+)$/); if (mSlash && !/^\d+$/.test(mSlash[2])) { a = mSlash[1]; room = room || mSlash[2]; }
    if (!/:\d+$/.test(a)) a += ':8090';
    room = (room || 'main').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16) || 'main';
    const wantSpec = ($('spec-check') && $('spec-check').checked) ? '&spec=1' : '';
    location.href = `http://${a}/?room=${encodeURIComponent(room)}&autojoin=1${wantSpec}`;
  });
}

/* ══════════════════════════ 主循环 ══════════════════════════ */

let stateSent = 0;

function sendState() {
  if (G.spec) return;   // v3.3：观战者不上报战斗状态
  const p = G.player;
  // v4.35：bit5=换弹中（远处玩家播放换弹动作）bit6=开镜/举枪瞄准（第三人称 ADS 姿态）
  const f = (p.crouch ? 1 : 0) | (p.keys.has('ShiftLeft') ? 2 : 0) | (p.onGround ? 4 : 0) | (p.speedH > 1.2 ? 8 : 0) | (p.inVehicle ? 16 : 0) | ((p.wstate && p.wstate.reloading > 0) ? 32 : 0) | ((p.scopeLevel > 0 || p.mouse.right) ? 64 : 0);   // v1.8：bit4=在车内（其他人隐藏你的步行模型，车由载具同步驱动）
  const w = Math.max(0, WEAPON_IDS.indexOf(p.wstate.id));
  const x = +p.pos.x.toFixed(2), y = +p.pos.y.toFixed(2), z = +p.pos.z.toFixed(2), yaw = +p.yaw.toFixed(2), pitch = +p.pitch.toFixed(2);
  if (G.net && G.net.connected) G.net.send({ t: 'state', x, y, z, yaw, pitch, f, w });   // 服务器：命中校验 / 快照兜底 / 新玩家欢迎
  // v3.2：P2P 直连 —— 同一份状态走 WebRTC 不可靠无序通道直接发给每个对等端（延迟更低）
  if (G.p2p && G.p2p.enabled) G.p2p.sendState({ x, y, z, yaw, pitch, f, w, hp: Math.round(p.hp), armor: Math.round(p.armor || 0), helmet: p.helmet ? 1 : 0, alive: p.alive ? 1 : 0, team: G.team });
}

/* ══════════════════════════ v4.24 网络状态 HUD 3.0 ══════════════════════════
 *   #net-chip 常驻徽标：可点击（开/关面板）· 按网络质量变色 · 断线显示「重连中 x 秒」倒计时
 *   #net-panel 详细面板（F9 / 点徽标）：链路质量条 + 统计 + 对等端表 + 一排操作按钮
 *     🩺 网络诊断 · 🔄 重建 P2P · 🔌 重连服务器 · 📋 复制报告 · P2P 开/关（运行中热切换）
 */
function netQualityInfo(net) {
  const q = (net && net.connected && typeof net.quality === 'function') ? net.quality() : 'offline';
  const map = { good: ['优秀', '#6dff9c'], fair: ['一般', '#ffc23d'], poor: ['差', '#ff5d5d'], offline: ['离线', '#ff5d5d'] };
  return { q, label: map[q][0], color: map[q][1] };
}
function netPanelHtml(net) {
  const ps = G.p2p ? G.p2p.statsSummary() : null;
  const qi = netQualityInfo(net);
  const st = net.st;
  const open = ps && ps.enabled ? ps.open : 0, total = ps && ps.enabled ? ps.total : 0;
  // 质量分（0~100）：以 RTT / 抖动 / 丢包合成
  let score = 100;
  if (net.connected) score = Math.max(5, Math.round(100 - Math.min(60, net.rtt * 0.45) - Math.min(20, net.jitter * 0.4) - net.loss * 40));
  else score = 0;
  let peerRows = '';
  if (ps) {
    for (const pr of ps.peers) {
      const r = G.remote && G.remote.players.get(pr.id);
      const nm = escHtml((r && r.info.name) || pr.name || pr.id.slice(0, 6));
      const stTxt = pr.state === 'open' ? '<i class="np-ok">直连</i>' : pr.state === 'connecting' ? '<i class="np-mid">连接中…</i>' : pr.state === 'lost' ? '<i class="np-mid">闪断·恢复中</i>' : '<i class="np-bad">' + escHtml(pr.state) + '</i>';
      const cands = pr.cands ? `h${pr.cands.host}${pr.cands.srflx ? ' s' + pr.cands.srflx : ''}${pr.cands.relay ? ' r' + pr.cands.relay : ''}` : '—';
      peerRows += `<tr><td>${nm}${pr.attempts ? ` <span class="np-tag">重试 ${pr.attempts}</span>` : ''}</td><td>${stTxt}</td><td>${pr.rtt ? pr.rtt + ' ms' : '—'}</td><td>${(pr.loss * 100).toFixed(1)}%</td><td>${pr.sent}/${pr.recv}</td><td>${cands}</td><td>${r && G.remote.isP2P(pr.id, performance.now()) ? '<i class="np-ok">状态直连</i>' : '<i class="np-mid">走中继</i>'}</td></tr>`;
    }
  }
  if (!peerRows) peerRows = '<tr><td colspan="7" style="opacity:.6">没有对等端（单人或对方未开启 P2P）</td></tr>';
  const linkTxt = !net.connected ? `<span style="color:#ff8f6b">重连中…${net.nextRetryAt ? ' 约 ' + Math.max(0, Math.ceil((net.nextRetryAt - performance.now()) / 1000)) + ' 秒后重试' : ''}（第 ${net.retry} 次）</span>` : `已连接${net.st.reconnects ? `（已自动重连 ${net.st.reconnects} 次）` : ''}`;
  const modeTxt = ps && ps.enabled ? `P2P 直连 · 就绪 ${open}/${total}` : (ps && !ps.available ? '服务器中继（浏览器无 WebRTC）' : '服务器中继（P2P 已关）');
  let diagHtml = '';
  const dg = G._netDiag;
  if (dg) {
    diagHtml = `<div class="np-diag">${dg.map(d => `<div class="dg-row ${d.level}"><b>${d.level === 'ok' ? '✔' : d.level === 'warn' ? '⚠' : '✖'}</b><span><b>${escHtml(d.title)}</b>${d.detail ? ' — ' + escHtml(d.detail) : ''}</span></div>`).join('') || '<div class="dg-row"><span>没有可显示的检查项</span></div>'}</div>`;
  }
  return `
    <div class="np-head">📡 网络状态 <span>F9 / 点徽标 关闭</span></div>
    <div class="np-qbar"><b style="color:${qi.color}">${qi.label}</b><div class="qb"><i style="width:${score}%;background:${qi.color}"></i></div><span>健康度 ${score}</span></div>
    <div class="np-grid">
      <div><b>服务器链路</b><span>${linkTxt} · ${net.online ? '在线' : '<b style="color:#ff8f6b">系统离线</b>'}${net.st.watchdog ? ' · 看门狗救回 ' + net.st.watchdog + ' 次' : ''}</span></div>
      <div><b>P2P 直连</b><span>${modeTxt}${ps && ps.stun ? ' · 跨网段 STUN 已开' : ''}${ps ? ` · 发 ${ps.stats.sent} 收 ${ps.stats.recv} · 丢帧 ${ps.stats.lostStates} · 重建 ${ps.stats.rebuilt} · ICE恢复 ${ps.stats.iceRestarts} · 背压丢帧 ${ps.stats.backpressured}` : ''}</span></div>
      <div><b>房间</b><span>${escHtml((G.hud.roomId || '-') + (G.mode && !G.solo ? ' · ' + G.mode : ''))}</span></div>
      <div><b>延迟 RTT</b><span>${net.rtt} ms（上次 ${net.rttLast} · 抖动 ${net.jitter} ms · 丢包 ${(net.loss * 100).toFixed(1)}%${st.rttSpikes ? ' · 尖峰 ' + st.rttSpikes + ' 次' : ''}）</span></div>
      <div><b>速率</b><span>↓ ${st.inRate} msg/s · ${st.kbpsIn} KB/s ｜ ↑ ${st.outRate} msg/s · ${st.kbpsOut} KB/s</span></div>
      <div><b>累计</b><span>↓ ${st.rx} 条 / ${(st.rxBytes / 1024).toFixed(1)} KB ｜ ↑ ${st.tx} 条 / ${(st.txBytes / 1024).toFixed(1)} KB</span></div>
    </div>
    <table class="np-tbl"><thead><tr><th>对等端</th><th>直连</th><th>RTT</th><th>丢帧</th><th>发/收</th><th>候选</th><th>来源</th></tr></thead><tbody>${peerRows}</tbody></table>
    <div class="np-btns">
      <button type="button" class="btn tiny primary" data-np="diag">🩺 网络诊断</button>
      <button type="button" class="btn tiny" data-np="rebuild">🔄 重建 P2P</button>
      <button type="button" class="btn tiny" data-np="reconnect">🔌 重连服务器</button>
      <button type="button" class="btn tiny" data-np="copy">📋 复制报告</button>
      <button type="button" class="btn tiny ${G.p2pWanted ? 'on' : ''}" data-np="p2ptoggle">P2P 直连：${G.p2pWanted ? '开' : '关'}</button>
    </div>
    ${diagHtml}`;
}

function updateNetHud(now) {
  const chip = $('net-chip'), panel = $('net-panel');
  if (!chip) return;
  const net = G.net;
  if (G.solo || !net || !G.active) {
    chip.classList.add('hidden'); if (panel) panel.classList.add('hidden');
    return;
  }
  const ps = G.p2p ? G.p2p.statsSummary() : null;
  chip.classList.remove('hidden');
  const qi = netQualityInfo(net);
  chip.className = 'q-' + qi.q + (net.connected ? '' : ' q-offline');
  const open = ps && ps.enabled ? ps.open : 0, total = ps && ps.enabled ? ps.total : 0, want = ps && ps.enabled ? ps.want : 0;
  const mode = net.connected ? (ps && ps.enabled ? (open > 0 ? 'P2P' : 'P2P…') : '中继') : '重连中';
  let chipHtml;
  if (!net.connected) {
    const cd = net.nextRetryAt ? Math.max(0, Math.ceil((net.nextRetryAt - performance.now()) / 1000)) : 0;
    chipHtml = `<b class="nc-dot bad"></b><span class="nc-state">重连中${cd ? ' ' + cd + 's' : '…'}</span>`;
  } else {
    const dot = qi.q === 'good' ? 'ok' : qi.q === 'fair' ? 'mid' : 'bad';
    chipHtml = `<b class="nc-dot ${dot}"></b><span class="nc-mode">${mode}</span>${ps && ps.enabled ? `<span class="nc-peers">${open}/${Math.max(total, want)}</span>` : ''}<span class="nc-rtt" style="color:${qi.color}">${net.rtt}ms</span>`;
  }
  if (chip._h !== chipHtml) { chip.innerHTML = chipHtml; chip._h = chipHtml; }
  chip.title = '点击或按 F9 打开网络面板（🩺 诊断 / 🔄 重建 P2P / 🔌 重连服务器）';
  if (!panel) return;
  if (!G.netPanelOpen) { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  // 面板 1 秒重绘一次，且内容有变化才替换 innerHTML（不打断按钮点击）；玩家点了按钮 / 打开面板时走 netForceRender 立刻重绘
  if (!G._netForce && now - (G._npT || 0) < 900) return;
  G._netForce = false;
  G._npT = now;
  const html = netPanelHtml(net);
  if (panel._h !== html) { panel.innerHTML = html; panel._h = html; }
}

// v4.24：不依赖帧循环的即时刷新（CPU 档掉帧 / 暂停时点按钮也能立刻看到反馈）
function netForceRender() { G._netForce = true; G.netHudT = 0; try { updateNetHud(performance.now()); } catch (e) {} }

function netDiagNow(openPanel) {
  G._netDiag = G.p2p ? G.p2p.diagnose(G.net) : [{ level: 'warn', title: 'P2P 管理器不可用', detail: '当前状态无法执行诊断' }];
  G._npT = 0;
  if (openPanel) { G.netPanelOpen = true; G.netHudT = 0; }
  netForceRender();
  return G._netDiag;
}

function netCopyReport(btn) {
  let txt = '';
  try { txt = G.p2p ? G.p2p.report(G.net) : `CS3D 网络报告 · 无 P2P · WS ${G.net && G.net.connected ? '已连接' : '断开'}`; } catch (e) { txt = '生成报告失败：' + (e && e.message); }
  G._lastNetReport = txt;
  const done = () => { if (btn) { const o = btn.textContent; btn.textContent = '✅ 已复制'; setTimeout(() => { btn.textContent = o; }, 1500); } };
  try { navigator.clipboard.writeText(txt).then(done, () => { try { window.prompt('复制下面的网络报告：', txt); } catch (e) {} }); } catch (e) { try { window.prompt('复制下面的网络报告：', txt); } catch (e2) {} }
  return txt;
}

function bindNetUi() {
  const chip = $('net-chip');
  if (chip && !chip._bound) { chip._bound = true; chip.addEventListener('click', (e) => { e.stopPropagation(); G.netPanelOpen = !G.netPanelOpen; netForceRender(); }); }
  const panel = $('net-panel');
  if (panel && !panel._bound) {
    panel._bound = true;
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !b.dataset.np) return;
      e.stopPropagation();
      const act = b.dataset.np;
      if (act === 'diag') { netDiagNow(true); G.hud.notify('🩺 网络诊断已刷新，见右侧面板', 'info'); }
      else if (act === 'rebuild') {
        const n = G.p2p && G.p2p.enabled ? G.p2p.rebuildAll() : 0;
        netDiagNow(true);
        G.hud.notify(n ? `🔄 已重建 ${n} 条 P2P 直连（重新握手 / 重新收集候选）` : '现在没有可重建的 P2P 对等端（对方未开 P2P 或 P2P 已关闭）', n ? 'kill' : 'warn');
      } else if (act === 'reconnect') {
        if (G.net) { G.net.reconnectNow('手动重连', true); G.hud.notify('🔌 已手动触发服务器重连…', 'info'); }
      } else if (act === 'copy') { netCopyReport(b); }
      else if (act === 'p2ptoggle') {
        G.p2pWanted = !G.p2pWanted; LS.set('p2p', G.p2pWanted);
        const pc = $('p2p-check'); if (pc) pc.checked = G.p2pWanted;
        if (G.p2p) {
          const on = G.p2p.setEnabled(G.p2pWanted);
          if (G.net && G.net.connected) G.net.send({ t: 'p2p', on });
          if (on) G.p2p.updateRoster(G._roster || []);
        }
        netDiagNow(false);
        G.hud.notify(G.p2pWanted ? '⇄ P2P 直连已开启（自动与房间内其他玩家握手）' : '⇄ P2P 已关闭，全部走服务器中继', 'info');
      }
      netForceRender();
    });
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (G.perf) G.perf.frame(now);                         // v4.58：性能总管 —— 真实帧间隔 EMA → 自动升降档（仅改渲染参数，不跳逻辑）
  const cpuQ = G.quality === 'cpu';                      // v4.22：CPU 极速档（分频更新重逻辑）
  const dt = Math.min(cpuQ ? 0.2 : 0.05, Math.max(0.0001, (now - G.last) / 1000));
  G.last = now;
  const t = now / 1000;
  if (G.active) tickFpsChip(now);   // v4.37：HUD 帧率角标（设置→操作与声音 里开关）
  G._fc = (G._fc | 0) + 1; const _fc = G._fc;
  const cad2 = !cpuQ || (_fc % 2 === 0), cad3 = !cpuQ || (_fc % 3 === 0);
  let dt2 = dt, dt3 = dt;
  if (cpuQ) {
    G._acc2 = (G._acc2 || 0) + dt; G._acc3 = (G._acc3 || 0) + dt;
    if (cad2) { dt2 = Math.min(0.3, G._acc2); G._acc2 = 0; }
    if (cad3) { dt3 = Math.min(0.45, G._acc3); G._acc3 = 0; }
  }

  if (G.active) {
    if (G.save) G.save.tick(dt);   // v4.25：游戏时长 + 目标变化 / 每 60 秒自动存档
    if (G.rails && cad2) G.rails.update(dt2, t);   // v4.17：有轨电车 / 蒸汽观光火车推进 + 蒸汽烟（先于 player.update：乘车镜头用本帧列车位置）
    if (G.elevators && G.elevators.isElevators && cad2) updateElevators(G.elevators, dt2);   // v4.47：电梯运行（先于 player.update：乘梯位置/镜头用本帧轿厢位置）
    if (!G.spec) G.player.update(dt, t);   // v3.3：观战时不跑玩家逻辑（镜头交给 spectator.update），避免玩家倒地镜头每帧重置相机
    if (G.uihub && cad2) G.uihub.update(dt2, t);       // v4.73：操作界面 2.0（快捷按键条高亮 / 低血 H 提示）
    if (G.logicpro && cad2) G.logicpro.update(dt2, t);   // v4.73：游戏逻辑 2.0（伤害数字动画 / 空仓自动换弹 / 弹药耗尽自动切副武器 / 低血提示）
    if (G.quest && cad2) G.quest.update(dt2);   // v4.18：《潮汐之钥》章节 / 对话 / 敌人 AI / 细胞回廊 / 黑箱碎片漂浮
    if (G.story && G.story.active) {
      // v4.42：故事模式 —— 章节逻辑 / 对话 / 目标 / 敌人 AI / 不传送（章节衔接保留位置 + 阵亡原地重新部署）
      if (cad2) G.story.update(dt2);
    } else if (G.solo) {
      // 单机训练场：阵亡 2.2 秒后自动在南侧出生点重新部署（不清空背包 / 金钱）
      if (!G.player.alive) { G.soloDeadT = (G.soloDeadT || 0) + dt; if (G.soloDeadT > 2.2) { G.soloDeadT = 0; G.player.spawnAt(0, 0, 23.5, 0, false, true); } }
      else G.soloDeadT = 0;
    }
    if (!G.solo) {
      stateSent += dt;
      if (stateSent >= 1 / (G.netHz || 20)) { stateSent = 0; sendState(); }   // v4.58：上报频率可调（默认 20Hz，参数台 5–30Hz）
    }
    if (G.police && (cpuQ ? cad3 : cad2)) G.police.update(cpuQ ? dt3 : dt2, t);   // 警力：寻路 / 巡逻 / 追捕 / 枪战 / 通缉衰减（先于 remote.update 应用坐标）；v4.36 CPU 档 1/3 频
    G.remote.update(dt, now, G.player.pos, G.player.yaw, t);
    if (G.npcs && cad2) G.npcs.update(dt2, t, G.player.pos);   // v1.7：NPC（职员坐姿打字 / 行人绕街区步行 / 被击杀后布娃娃 + 重生）；v2.5 传入玩家坐标做距离 LOD
    if (G.terror && cad2) G.terror.update(dt2, t);   // v4.14：T 组织产业经济 / 守卫 / 援军 / 空投 / 炮火覆盖
    if (G.copbuddy && cad2) G.copbuddy.update(dt2, t);   // v4.15：警察局派遣亭动画 / 值班警长 / 警员跟班跟随与交火
    if (G.vehdmg && cad2) G.vehdmg.update(dt2, t);       // v4.16：载具耐久 / 起火 / 残骸 / 尾迹浪花 / 载具 HUD
    if (G.speedo && cad2) G.speedo.update(dt2, t);       // v4.40：载具速率表（km/h / 速度弧 / 挡位 / 转速 / 油门刹车手刹 / 氮气瓶）
    if (cad2 && G.projectiles) G.projectiles.update(dt2, t);   // v4.30：弹射物引擎（火箭弹 / 榴弹 推进 · 重力 · 跳弹 · 引信 · 命中起爆）
    if (cad2 && G.hazard) G.hazard.update(dt2, t);   // v4.31：燃烧（火格蔓延 / 燃料 / 可燃物 / 油桶殉爆）+ 爆炸连锁队列
    if (cpuQ ? cad3 : cad2) G.ecore.stepPhysics(cpuQ ? dt3 : dt2);   // v4.72：统一物理步进（Rapier 固定步长 1/60 + 自适应求解预算）
    if (G.vehfx && cad2) G.vehfx.update(dt2, t);   // v4.41：载具加速动画（俯仰/侧倾/氮气火焰/轮胎烟/镜头 FOV），必须在 physics.update 之后（物理四元数已刷新）
    if (cad2) G.items.update(dt2, t);         // 搜刮容器标记旋转 + 最近容器检测 + 单人容器刷新
    if (G.trade && cad3) G.trade.update(dt3);   // v4.13：NPC 货摊补货 + 交易面板按钮状态刷新
    if (G.npcinteract && cad3) G.npcinteract.update(dt3, t);   // v4.48：职业交互面板冷却刷新 + 环境职业行为（路口提醒 / 警察警告 / 摊贩吆喝）
    if (G.social && cad2) G.social.update(dt2, t);   // v4.52：NPC 社交（对话推进 / 气泡淡入淡出 / 碰头搭话 / 串门 / 接电话 / 招呼）
    if (G.services && cad3) G.services.update(dt3);   // v2.8：功能区最近柜台检测
    if (G.zonebld && cad2) G.zonebld.update(dt2);   // v4.71：新地图终端就近判定 / 冷却计时
    if (G.civic && cad2) G.civic.update(dt2);   // v4.68：公共设施就近判定 + 拨号等待 + 外卖配送
    if (G.maprt && cad2) G.maprt.update(dt2, t);   // v4.69：战区天气粒子跟随镜头 + 边界提醒
    if (G.stationlife && cad2) G.stationlife.update(dt2, t);   // v4.47：地铁站内交互就近判定
    if (G.uglife && cad2) G.uglife.update(dt2, t);   // v4.51：地下城 3.0 物件就近判定 / 动态发光件 / 粒子
    if (G.relicgate && cad2) G.relicgate.update(dt2, t);   // v4.61：古钥浮动 / 石门下沉动画 / 模式兼容自动解锁
    if (G.citylife && cad2) G.citylife.update(dt2, t);
    if (G.map && G.map.traffic && cad2) G.map.traffic.update(dt2, t, G.player && G.player.pos);   // v4.55：天桥灯光未用 / 45 路口信号灯相位 + 14 辆 AI 车流（红灯停 / 跟车 / 礼让玩家）
    if (G.streetfolk && G.streetfolk.update) G.streetfolk.update(dt2, t, G.player.pos);   // v4.32：摊位热气 / 炭烟粒子 + 遛狗人的小狗跟随 + 牵引绳
    if (G.roofpro && cad2) G.roofpro.update(dt2, t);   // v4.8：屋顶电梯 / 防空炮操控
    if (G.towerpro) G.towerpro.update(cad2 ? dt2 : dt, t);   // v4.39：塔楼电梯轿厢动画 / 扶梯传送带 / 呼叫点检测   // v4.6：城市道具交互 / 消防栓水柱 / 洒水器 / 水洼 / 信号灯 / 水声
    if (G.map.shapes && cad3) G.map.shapes.update(dt3, t);   // v4.17：异形建筑航标灯闪烁
    if (G.cyber && cad2) G.cyber.update(dt2, t, G.engine.camera);
    if (G.coast && cad3) G.coast.update(dt3, t, G.engine.camera);   // v4.11：周边地标 2.0 动画（光束 / 旗帜 / 风机 / 浮标 / 货轮）   // v4.9：赛博朋克层（天轨车流 / 霓虹雨 / LED 巨幕 / 障碍灯 / 光柱）
    if (cad3) G.interiorLights.update(dt3, t);           // v2.9：室内灯光池随玩家进入的楼栋切换
    if (G.map.subway && cad2) G.map.subway.update(dt2);   // v2.9：地铁列车运行（1 号线 / 2 号线 往返停靠）
    if (G.map.lockedDoors) for (const d of G.map.lockedDoors) {          // v2.3：门禁门滑开动画
      if (d.open && d.k < 1) { d.k = Math.min(1, d.k + dt * 1.7); const e = d.k * d.k * (3 - 2 * d.k); d.panel.position.x = d.x + d.slide * e; }
    }
    if (G.destruct && cad3) G.destruct.update(dt3);
    if (G.build && cad3) G.build.update(dt3);   // v2.0：建造模式预览 / 施工进度
    if (G.tomb && cad3) G.tomb.update(dt3);     // v2.6：寻墓模式圣物动画 / 拾取交付进度
    if (G.trench && cad3) G.trench.update(dt3); // v2.6：阵地战建筑动画 / 受击上送 / HP 面板
    if (G.c4 && cad2) G.c4.update(dt2, t);       // v3.7：C4 倒计时 / 蜂鸣 / 拆弹进度 / 爆炸
    if (!G.spec && cad3) updatePrompt();
    if (cad2) G.effects.update(dt2, t, G.engine.camera.position);   // v3.9：浮尘粒子跟随镜头
    if (cpuQ ? cad3 : cad2) G.hud.update(cpuQ ? dt3 : dt2, t);   // v4.36：CPU 档 HUD / 雷达 1/3 频刷新
    if (G.p2p) G.p2p.tick(now);   // v3.2：P2P 保活 / 对等端 RTT / 失败重试
    if (now - G.netHudT > 250) { G.netHudT = now; updateNetHud(now); }   // v3.2：网络 HUD 4Hz 刷新
    if (G.spec && G.spectator) {
      // v3.3：观战相机（覆盖 player.update 写入的玩家镜头）
      G.spectator.update(dt, t);
      const cp = G.engine.camera.position;
      G.sfx.setListener(cp.x, cp.y, cp.z, G.spectator.mode === 'free' ? G.spectator.yaw : G.player.yaw);
      G.engine.setShadowFocus(cp.x, cp.z);
    } else {
      G.sfx.setListener(G.player.pos.x, G.player.pos.y + G.player.eyeH, G.player.pos.z, G.player.yaw);
      G.engine.setShadowFocus(G.player.pos.x, G.player.pos.z);   // v2.1：阴影相机跟随玩家（720m 大地图处处有影子）
    }
    // v3.8：空间声学 —— 室外 / 室内 / 地下 / 楼梯 / 高架桥面 自动切换（干声低通 + 混响 + 地下回声）
    if (G.map.spaceAt) {
      const lp = G.spec && G.engine.camera ? G.engine.camera.position : G.player.pos;
      const ly = (G.spec && G.engine.camera) ? lp.y : G.player.pos.y + G.player.eyeH;
      G._spaceT = (G._spaceT || 0) + dt;
      if (G._spaceT > 0.12) { G._spaceT = 0; G.sfx.setSpace(G.map.spaceAt(lp.x, ly, lp.z)); }
    }
  }
  if (G.cpu) G.cpu.frame();                        // v4.22：CPU 档材质同步 / 点光限流 / 新物体自动降级
  if (G.ecore) G.ecore.frame(now, dt);             // v4.72：统一引擎每帧维护（静态灯光预算轮转）
  if (G.fast) G.fast.frame(dt);                    // v4.22：角色 LOD / 可破坏件与小物件视距剔除
  if (G.cull) G.cull.frame(G.engine.camera, dt);   // v4.20：视锥 + 距离剔除（只渲染可能可见的）
  // v4.28：首页（未进入对局）背景画面隔帧渲染，省一半 GPU / CPU；对局中或画质测速时每帧渲染
  const benchOn = _bench.on;
  let _doRender = G.active || benchOn || (_fc & 1) === 0;
  if (_doRender && G.perf && !benchOn && !G.perf.shouldRender(now)) _doRender = false;   // v4.58：帧率上限（跳帧渲染，逻辑不跳）
  if (_doRender) G.ecore.render();   // v4.72：统一渲染帧（engine.render + draw call / 面数 / 程序数统计）
  if (G.cull) { G.cull.afterRender(); updateCullHud(now); }
  if (G.perf && settingsOpen() && now - (G._tuneStatT || 0) > 400) {   // 设置页参数台顶部的实时状态行
    G._tuneStatT = now; const ts = $('tune-status'); if (ts && !$('tune-pane')?.classList.contains('hidden')) ts.textContent = G.perf.text();
  }
  if (benchOn) _benchTick(now);                    // v4.28：首页「实测帧率 · 自动选画质」采样
}
// v4.20：F10 渲染面板（剔除块数 / 隐藏条目 / draw call / 三角面 / FPS / 自适应分辨率）
let _cullHudEl = null, _cullHudT = 0, _cullHudOn = false;
function toggleCullHud() {
  _cullHudOn = !_cullHudOn;
  if (!_cullHudEl) {
    _cullHudEl = document.createElement('div'); _cullHudEl.id = 'cull-hud';
    _cullHudEl.style.cssText = 'position:fixed;left:10px;top:64px;z-index:60;padding:6px 10px;border-radius:8px;background:rgba(8,14,24,.78);color:#9fe8ff;font:12px/1.5 ui-monospace,Consolas,monospace;border:1px solid rgba(99,240,255,.35);pointer-events:none;white-space:pre';
    document.body.appendChild(_cullHudEl);
  }
  _cullHudEl.style.display = _cullHudOn ? 'block' : 'none';
}
function updateCullHud(now) {
  if (!_cullHudOn || !_cullHudEl || !G.cull || now - _cullHudT < 250) return;
  _cullHudT = now;
  _cullHudEl.textContent = G.cull.text() + '\nGPU 剔除：' + (G.cull.enabled ? '开' : '关')
    + '\n渲染：' + (G.quality === 'cpu' ? 'CPU 极速（软件渲染）' : 'GPU 渲染 · 画质 ' + (QUALITY_LABEL[G.quality] || G.quality))
    + ' · 阴影 ' + (G.engine && G.engine.sun && G.engine.sun.castShadow ? '开/每 ' + (G.engine._shadowEvery || 1) + ' 帧' : '关')
    + ' · 后期 ' + (G.engine.usePost ? '开' : '关') + ' · 比 ' + (G.engine.renderInfo ? G.engine.renderInfo().dpr : '?') + '×'
    + '\n显卡：' + (((G.gpu && G.gpu.name) || '') ? String(G.gpu.name).slice(0, 68) : '未知') + ' · ' + ((G.gpu && G.gpu.tier) || 'soft')
    + (G.ecore ? '\n' + G.ecore.text() : '')
    + (G.uihub ? '\n' + G.uihub.text() : '') + (G.logicpro ? '\n' + G.logicpro.text() : '')
    + (G.author ? '\n' + G.author.text() : '')
    + (G.perf ? '\n' + G.perf.text() : '');
}
// 调试/自动化测试钩子：手动推进一帧（无头浏览器里 rAF 可能不触发）
G._tick = () => { try { frame(performance.now()); } catch (e) { console.error(e); } };
// v4.58：界面钩子（无头测试 / 截图用：暂停面板、参数台、设置页）
G._ui = {
  showPause: (a, b) => showPause(a || '已暂停', b || ''), hidePause: () => hidePause(), refreshPauseMp: () => refreshPauseMp(),
  refreshTune: () => { if (G._tuneRefresh) G._tuneRefresh(); }, buildTunePane: () => buildTunePane(),
  openSettings: (t) => openSettings(t || 'render'), closeSettings: () => closeSettings(), switchSettingsTab: (t) => switchSettingsTab(t),
  toggleCullHud: () => toggleCullHud(), perfPreset: (k) => { if (G.perf) G.perf.setPreset(k); if (G._tuneRefresh) G._tuneRefresh(); },
  uihub: () => G.uihub && G.uihub.info(), logicpro: () => G.logicpro && G.logicpro.info(),   // v4.73：操作界面 2.0 / 游戏逻辑 2.0 状态
  author: () => G.author && G.author.info(), openAuthor: () => G.author && G.author.open(), openAuthorSettings: () => G.author && G.author.openSettings(),   // v4.74：作者名片状态 / 打开
};

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('load-text');
  if (el) el.textContent = '启动失败：' + (e && e.message ? e.message : e) + '（请使用支持 WebGL2 的新版 Chrome / Edge 浏览器）';
});