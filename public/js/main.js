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
import { Physics } from './physics.js';
import { WEAPONS, WEAPON_IDS } from './weapons.js';
import { ItemSystem } from './items.js';
import { ROLES, ROLE_ORDER, DEFAULT_ROLE } from './roles.js';
import { VehicleManager } from './vehicles.js';
import { PoliceSystem } from './police.js';
import { NpcSystem } from './npc.js';
import { DestructSystem } from './destruct.js';   // v2.0：可破坏场景
import { BuildSystem } from './build.js';        // v2.0：搭建掩体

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
};

/* ══════════════════════════ 启动 ══════════════════════════ */

async function boot() {
  const fill = $('load-fill'), text = $('load-text');
  const step = async (p, msg) => { fill.style.width = p + '%'; text.textContent = msg; await nextFrame(); await nextFrame(); };

  await step(8, '生成程序化 PBR 贴图（沙地 / 砖墙 / 木板 / 金属 / 集装箱 / 石砖）…');
  const textures = buildTextures();

  const quality = LS.get('quality', 'high');
  await step(36, '初始化 WebGL2 渲染器 · 物理天空 · IBL 环境光 · 后期管线（GTAO / Bloom / SMAA）…');
  const engine = new Engine(canvas, quality);
  G.engine = engine;

  await step(58, '搭建霓虹城 Neon City（3×3 路网 · 4 栋可进入建筑 · 高楼上屋顶 · 招牌 / 路灯 / 掩体 / 载具点）…');
  G.map = new GameMap(engine.scene, textures);

  await step(68, '初始化特效与 WebAudio 合成音效…');
  G.effects = new Effects(engine.scene, G.map);
  G.sfx = new Sfx();

  await step(78, '初始化 Rapier3D 真实物理引擎（刚体世界 · 胶囊角色控制器 · 关节布娃娃）…');
  G.physics = new Physics();
  await G.physics.init(engine.scene, G.map);
  G.physics.onBounce = (g, speed) => G.sfx.spatial('bounce', g.pos.x, g.pos.y, g.pos.z, { vol: Math.min(1, 0.25 + speed / 9), maxDist: 45 });
  G.physics.onPropImpact = (pr, speed) => {
    const t = pr.rb.translation();
    G.sfx.spatial('land', t.x, t.y, t.z, { vol: Math.min(0.8, 0.12 + speed / 11), maxDist: 38, rate: pr.kind === 'barrel' ? 0.78 : 1.05 });
  };
  G.remote = new RemoteManager(engine.scene, G.map, G.effects, G.sfx, G.physics);

  await step(90, '装配全部武器（24 种）· 城市载具（9 辆可驾驶）· 物品 / 背包 / 搜刮 / 商店 · 警力系统…');
  G.player = new Player(engine, G.map, G.effects, G.sfx, G.remote, null, { team: 'T', physics: G.physics });
  G.hud = new Hud(G.player, G.remote, G.map, G.effects, G.sfx);
  G.player.hud = G.hud;

  // —— v1.2：载具 + 物品系统 ——
  G.vehicles = new VehicleManager(engine.scene, G.map, G.physics, G.player, G.hud, G.sfx);
  G.vehicles.init();
  G.player.vehicles = G.vehicles;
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
  G.destruct.build = G.build;
  G.player.destruct = G.destruct; G.player.build = G.build;
  G.remote.onCopHurt = (r, dmg) => G.police.onCopHurt(r, dmg);
  G.remote.onCopKilled = (r, opts) => G.police.onCopKilled(r, opts);
  G.remote.onKilled = (r, opts) => {   // 击杀假人 / NPC → 通缉
    if (r.npc) {
      G.police.reportCrime('kill', r);            // v2.2：杀 NPC = 命案 → 自动 ★2 通缉 + 警车 / 增援立刻追捕
      G.npcs.onKilled(r);                         // v2.2：留下可搜刮的尸体（按身份 + 区域掉落）
      G.hud.notify(`击杀 ${r.info.name} · 市民报警，警察正赶来 · 尸体可搜刮（F）`, 'warn');
      if (G.solo) G.player.earnMoney(180 + Math.floor(Math.random() * 120));
    } else if (r.dummyHome) G.police.reportCrime('kill', r);
  };
  // —— v1.7：NPC 系统（办公室职员 / 前台 / 访客 + 街头行人；复用 remote 的市民便装模型）——
  G.npcs = new NpcSystem(G.remote, G.player, G.police, G.hud, G.sfx, G.map);
  G.npcs.items = G.items;   // v2.2：击杀 NPC → 生成可搜刮尸体
  G.vehicles.police = G.police;      // 撞人 → reportCrime('runover')
  // v1.6：联机时本地通缉等级变化 → 上报服务器（服务器再广播给全房间，所有客户端的警察都会追捕被通缉的玩家）
  G.police.onWanted = (w) => { if (!G.solo && G.net && G.net.connected) G.net.send({ t: 'wanted', w }); };

  // 设置项
  G.player.sensitivity = LS.get('sens', 1.0);
  G.sfx.volume = LS.get('vol', 0.7);
  const qSel = $('quality-select');
  if ([...qSel.options].some(o => o.value === quality)) qSel.value = quality;
  $('sens-input').value = G.player.sensitivity; $('sens-val').textContent = Number(G.player.sensitivity).toFixed(2);
  $('vol-input').value = G.sfx.volume; $('vol-val').textContent = Math.round(G.sfx.volume * 100) + '%';

  const urlRoom = new URLSearchParams(location.search).get('room');
  $('name-input').value = LS.get('name', '玩家' + Math.floor(Math.random() * 90 + 10));
  $('room-input').value = urlRoom || LS.get('room', 'main');
  const savedTeam = LS.get('team', 'auto');
  document.querySelectorAll('#team-btns button').forEach(b => b.classList.toggle('on', b.dataset.team === savedTeam));
  // v1.9：恢复上次选择的职业 + 刷新职业说明
  const savedRole = LS.get('role', DEFAULT_ROLE);
  document.querySelectorAll('#role-btns button').forEach(b => b.classList.toggle('on', b.dataset.role === savedRole));
  updateRoleDesc();

  bindMenu();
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
  G.player.blocked = () => G.hud.buyOpen || G.hud.chatOpen || G.items.anyOpen();

  loadLanInfo();

  await step(100, '准备就绪');
  await nextFrame();
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('menu-error').textContent = '';

  G.last = performance.now();
  requestAnimationFrame(frame);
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
  $('quality-select').addEventListener('change', (e) => {
    LS.set('quality', e.target.value);
    G.engine.setQuality(e.target.value);
  });
  $('sens-input').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    G.player.sensitivity = v; LS.set('sens', v); $('sens-val').textContent = v.toFixed(2);
  });
  $('vol-input').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    G.sfx.setVolume(v); LS.set('vol', v); $('vol-val').textContent = Math.round(v * 100) + '%';
  });
  $('btn-join').addEventListener('click', () => enterGame(false));
  $('btn-solo').addEventListener('click', () => enterGame(true));
  $('btn-leave').addEventListener('click', (e) => { e.stopPropagation(); location.reload(); });
}

const overlayOpen = () => !!(G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || !!(G.items && G.items.anyOpen());
// v2.2：玩家当前站在哪块空地（内城废弃工地 / 外城各区空地）
const lotAt = (x, z) => { const ls = (G.map && G.map.lots) || []; for (const L of ls) if (x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1) return L; return null; };

function bindPointer() {
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (G.player) G.player.enabled = locked && G.active;
    if (locked) hidePause();
    else if (G.active && !overlayOpen()) showPause('已暂停', '点击屏幕继续游戏');
  });
  document.addEventListener('pointerlockerror', () => {
    if (G.active) showPause('点击屏幕锁定鼠标', '浏览器需要一次点击才能锁定鼠标');
  });
  $('pause-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'btn-leave') return;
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
    const inInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (inInput) return;
    if (G.hud.chatOpen) return;
    if (e.code === 'KeyI') {
      if (G.hud.buyOpen) return;
      e.preventDefault();
      G.items.toggleInv();
      if (!G.items.anyOpen() && !document.pointerLockElement) relock();
      return;
    }
    if (e.code === 'KeyH') {
      if (G.hud.buyOpen || G.items.anyOpen()) return;
      e.preventDefault();
      G.items.quickHeal();
      return;
    }
    if (e.code === 'KeyF') {
      if (G.hud.buyOpen) return;
      if (G.items.search) { G.items.cancelSearch('已取消搜索'); return; }      // v1.7：搜索中再按 F = 打断
      if (G.items.lootOpen) { G.items.closeLoot(false); if (!G.items.anyOpen() && !document.pointerLockElement) relock(); return; }
      if (G.items.invOpen) return;
      if (G.vehicles.active) { G.vehicles.exit(); return; }
      const v = G.vehicles.findNear(G.player);
      if (v) { G.vehicles.enter(v); return; }
      const c = G.items.nearContainer;
      if (c) { G.items.startSearch(c); return; }                                // v1.7：搜索需要时间（进度条 + 双手翻找）
      const dr = nearLockedDoor(G.player.pos);                                  // v2.3：门禁卡刷开锁着的门
      if (dr) { tryUseLockedDoor(dr); return; }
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
  const p = G.player; let txt = '';
  if (G.hud.buyOpen || G.hud.chatOpen || G.items.anyOpen()) txt = '';
  else if (G.vehicles.active) txt = G.vehicles.promptText ? G.vehicles.promptText() : `${G.vehicles.active.name} · 下车`;
  else if (!p.alive) txt = '';
  else if (G.items.search) txt = '';
  else if (G.items.nearContainer) { const mc = G.items.nearContainer; txt = `搜索 ${mc.meta.name}（约 ${(mc.meta.searchT || 1.4).toFixed(1)} 秒）`; }
  else if (G.build && G.build.active) txt = '';
  else {
    const dr = nearLockedDoor(p.pos);
    const v = G.vehicles.findNear(p);
    if (dr) txt = G.items.inv.count('keycard') ? `刷门禁卡打开「${dr.name}」（F · 消耗 1 张门禁卡）` : `${dr.name} · 已上锁 —— 需要「门禁卡」（保险柜 / 军需箱 / 尸体里能找到）`;
    else if (v) txt = `驾驶 ${v.name}`;
    else { const lot = lotAt(p.pos.x, p.pos.z); if (lot) txt = `空地 · ${lot.name || '废弃工地'}：按 V 打开搭建菜单（建筑材料 ×2 可搭掩体）`; }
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
  const el = $('pause-overlay');
  el.querySelector('.pause-title').textContent = title;
  el.querySelector('.pause-sub').textContent = sub;
  el.classList.remove('hidden');
}
function hidePause() { $('pause-overlay').classList.add('hidden'); }

// v2.4：没能进入房间（如「同一个 IP 一局只能进一次」）→ 收回 HUD、回主菜单并显示原因
function backToMenu(msg) {
  G.active = false; G.net = null; G.solo = false; G.myId = '';
  try { G.hud.hide(); } catch (e) {}
  $('hud').classList.add('hidden'); $('pause-overlay').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('menu-error').textContent = msg || '';
}

/* ══════════════════════════ 进入游戏 ══════════════════════════ */

async function enterGame(solo) {
  if (G.active) return;
  const name = (($('name-input').value || '').trim() || '玩家').slice(0, 12);
  const room = (($('room-input').value || '').trim() || 'main').slice(0, 16);
  const teamSel = (document.querySelector('#team-btns button.on') || {}).dataset ? document.querySelector('#team-btns button.on').dataset.team : 'auto';
  const roleSel = selectedRole();   // v1.9：职业（兵种）
  LS.set('name', name); LS.set('room', room); LS.set('team', teamSel); LS.set('role', roleSel);

  G.sfx.resume(); G.sfx.startAmbient();
  $('menu').classList.add('hidden');
  $('menu-error').textContent = '';
  $('hud').classList.remove('hidden');
  G.active = true; G.solo = solo; G.phase = 'waiting'; G.myId = '';
  G.items.enabled = true; G.items.closeAll();
  G.hud.myId = ''; G.hud.visibleEnemies = new Set();

  if (solo) {
    const team = teamSel === 'CT' ? 'CT' : 'T';
    G.team = team; G.phase = 'live';
    G.hud.myTeam = team; G.hud.myId = 'me'; G.hud.roomId = '';
    G.remote.setSolo(true); G.remote.setLocalTeam(team); G.remote.clear();
    G.vehicles.setNet(null, ''); G.vehicles.netReset();   // v1.8：单机 → 关掉载具联机同步，全部载具本机模拟
    G.items.setNet(null, '');                              // v2.3：单机 → 关闭共享容器同步（本地随机掉落）
    G.npcs.init();              // v1.7：办公室职员 + 街头行人
    G.player.solo = true; G.player.team = team; G.player.armor = 0; G.player.helmet = false; G.player.money = 1000;   // v1.9：单机初始金币 16000 → 1000
    G.player.netSend = null;
    G.destruct.netSend = null; G.build.netSend = null;   // v2.0：单机不广播
    G.player.setRole(roleSel);
    G.player.resetLoadout();
    let i = 0;
    for (const [x, z, yaw] of G.map.dummySpawns) G.remote.addDummy('d' + (++i), x, z, yaw);
    G.police.setSoloMode();
    G.police.enable();          // 部署 2 辆巡逻警车（各 2 名警员）+ 4 名徒步巡警（通缉清零）
    G.player.spawnAt(0, 0, 23.5, 0, true);
    G.player.setMoney(1000);
    G.player.setVital(100, 0, false);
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
  net.send({ t: 'join', name, room, team: teamSel, role: roleSel });   // v1.9：带上职业
}

/* ══════════════════════════ 联机事件 ══════════════════════════ */

function wireNet(net) {
  net.on('welcome', (m) => {
    G.myId = m.id; G.team = m.team; G.phase = (m.round && m.round.phase) || 'waiting';
    G.hud.myId = m.id; G.hud.myTeam = m.team; G.hud.roomId = m.room;
    G.player.team = m.team; G.player.armor = 0; G.player.helmet = false;
    G.player.setRole(m.role || selectedRole());   // v1.9：服务器确认的职业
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
    // v1.6：联机模式同样启用警力（各客户端本地模拟警车 / 巡警；通缉等级经服务器广播；警察伤害走 police_hit 服务器结算）
    G.police.setNetMode(m.id);
    G.police.enable();
    G._policeHintShown = false;
    for (const p of m.players) if (p.id !== m.id) G.police.setRemoteWanted(p.id, p.wanted || 0);
    for (const p of m.players) if (p.id !== m.id) G.remote.upsert(p.id, p);
    G.hud.setRoster(m.players);
    G.hud.handleRound(m.round);
    G.player.setFrozen(G.phase === 'freeze' || G.phase === 'waiting');
    G.sfx.resume(); G.sfx.startAmbient();
    showPause('已加入房间：' + m.room, `你的阵营：${m.team === 'T' ? '恐怖分子 · T' : '反恐精英 · CT'} · 职业：${G.player.roleDef().icon} ${G.player.roleDef().name}（X 技能：${G.player.roleDef().skill.name}）· 点击屏幕锁定鼠标开始`);
  });
  net.on('roster', (m) => {
    G.hud.setRoster(m.players);
    const ids = new Set(m.players.map(p => p.id));
    for (const p of m.players) if (p.id !== G.myId) G.remote.upsert(p.id, p);
    for (const id of [...G.remote.players.keys()]) {
      const r = G.remote.players.get(id);
      if (!ids.has(id) && !r.fixed) G.remote.remove(id);
    }
    for (const p of m.players) if (p.id !== G.myId) G.police.setRemoteWanted(p.id, p.wanted || 0);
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
    G.effects.muzzleFlash(mp, null, { size: def.type === 'sniper' ? 0.55 : def.type === 'pistol' ? 0.25 : 0.42, light: 10 });
    G.sfx.spatial(def.type === 'knife' ? 'knife' : (def.sound || 'rifle'), mp[0], mp[1], mp[2], { vol: 0.95, maxDist: 85 });
  });
  net.on('boom', (m) => {
    const { kind, x, y, z } = m;
    const dist = Math.hypot(x - G.player.pos.x, z - G.player.pos.z);
    if (kind === 'he') {
      G.effects.explosion([x, y, z], 8.5);
      G.sfx.spatial('explosion', x, y, z, { vol: 1.0, maxDist: 110 });
      if (dist < 26) G.effects.shake = Math.max(G.effects.shake, 0.7 * (1 - dist / 26));
      G.physics && G.physics.applyExplosion(x, y, z, 9.6, 7.0);      // 其他玩家扔的手雷也会掀翻箱子/油桶/布娃娃
      if (G.destruct) G.destruct.damageArea(x, y, z, 9.5, 270);          // v2.0：其他玩家的爆炸同样拆墙 / 炸掩体
      G.player.applyBlast(x, y, z, 10.5, 6.6);
    } else if (kind === 'flash') {
      G.effects.flashBurst([x, y, z]);
      G.sfx.spatial('flash', x, y, z, { vol: 0.9, maxDist: 60 });
      G.player.applyFlash(x, y, z, 14, 4.2);
    } else if (kind === 'smoke') {
      G.effects.smokeCloud([x, 0, z], 4.8, 16);
      G.sfx.spatial('smoke', x, y, z, { vol: 0.9, maxDist: 55 });
    } else if (kind === 'molotov') {
      G.sfx.spatial('glass', x, y, z, { vol: 0.9, maxDist: 45 });
      G.effects.fireArea([x, 0, z], 3.4, 7);
      G.sfx.spatial('fire', x, y, z, { vol: 0.9, maxDist: 45 });
    }
  });
  net.on('chat', (m) => G.hud.addChat(m.name, m.text, m.from === G.myId ? 'mine' : ''));
  net.on('sys', (m) => G.hud.addChat(null, m.text, 'sys'));
  net.on('round', (m) => {
    if (m.phase === 'waiting' && G.phase !== 'waiting') G.hud.setHint('等待其他玩家加入（需 T / CT 双方都有玩家）…', 4);
    G.phase = m.phase;
    G.hud.handleRound(m);
    G.player.setFrozen(m.phase === 'freeze' || m.phase === 'waiting');
    G.police.setRoundLive(m.phase === 'live');          // v1.6：联机警力只在回合进行中（live）追捕 / 开火 / 被通缉
    if (m.phase === 'freeze') G.police.resetWanted();
    if (m.phase === 'live' && !G.player.alive && m.resp && m.resp[G.myId] !== undefined) {
      G._deadRespawnIn = m.resp[G.myId];
      G.hud.setRespawn(m.resp[G.myId], G._deadLives !== undefined ? G._deadLives : G.player.lives);
    }
    if (m.phase === 'live' && !G._policeHintShown) {
      G._policeHintShown = true;
      G.hud.setHint('警力已上线：当街开火 / 撞人 / 击杀会累积通缉（★）—— 警车与巡警会追捕，队友也能看到通缉 · 甩掉视线 9 秒通缉才下降 · 被击倒则通缉清零', 6);
    }
  });
  net.on('roundReward', (m) => G.hud.roundReward(m.win, m.reward, m.streak));
  net.on('close', () => { if (G.active && !G.solo) G.hud.setHint('与服务器的连接已断开，正在重连…', 8); });
  // v2.4：服务器拒绝入场（同一个 IP 在本局已经进过一次）→ 断开、回主菜单，把原因显示在菜单里
  net.on('err', (m) => {
    try { net.close(); } catch (e) {}
    backToMenu(m.msg || '无法加入房间');
  });
}

/* ══════════════════════════ 主循环 ══════════════════════════ */

let stateSent = 0;

function sendState() {
  if (!G.net || !G.net.connected) return;
  const p = G.player;
  const f = (p.crouch ? 1 : 0) | (p.keys.has('ShiftLeft') ? 2 : 0) | (p.onGround ? 4 : 0) | (p.speedH > 1.2 ? 8 : 0) | (p.inVehicle ? 16 : 0);   // v1.8：bit4=在车内（其他人隐藏你的步行模型，车由载具同步驱动）
  G.net.send({
    t: 'state',
    x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2),
    yaw: +p.yaw.toFixed(2), pitch: +p.pitch.toFixed(2), f,
    w: Math.max(0, WEAPON_IDS.indexOf(p.wstate.id)),
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - G.last) / 1000));
  G.last = now;
  const t = now / 1000;

  if (G.active) {
    G.player.update(dt, t);
    if (G.solo) {
      // 单机训练场：阵亡 2.2 秒后自动在南侧出生点重新部署（不清空背包 / 金钱）
      if (!G.player.alive) { G.soloDeadT = (G.soloDeadT || 0) + dt; if (G.soloDeadT > 2.2) { G.soloDeadT = 0; G.player.spawnAt(0, 0, 23.5, 0, false, true); } }
      else G.soloDeadT = 0;
    }
    if (!G.solo) {
      stateSent += dt;
      if (stateSent >= 0.05) { stateSent = 0; sendState(); }
    }
    if (G.police) G.police.update(dt, t);   // 警力：寻路 / 巡逻 / 追捕 / 枪战 / 通缉衰减（先于 remote.update 应用坐标）
    G.remote.update(dt, now, G.player.pos, G.player.yaw, t);
    if (G.npcs) G.npcs.update(dt, t, G.player.pos);   // v1.7：NPC（职员坐姿打字 / 行人绕街区步行 / 被击杀后布娃娃 + 重生）；v2.5 传入玩家坐标做距离 LOD
    G.physics.update(dt);          // Rapier 固定步长 1/60 求解：动态道具 / 投掷物 / 弹壳 / 碎屑 / 布娃娃 / 载具
    G.items.update(dt, t);         // 搜刮容器标记旋转 + 最近容器检测 + 单人容器刷新
    if (G.map.lockedDoors) for (const d of G.map.lockedDoors) {          // v2.3：门禁门滑开动画
      if (d.open && d.k < 1) { d.k = Math.min(1, d.k + dt * 1.7); const e = d.k * d.k * (3 - 2 * d.k); d.panel.position.x = d.x + d.slide * e; }
    }
    if (G.destruct) G.destruct.update(dt);
    if (G.build) G.build.update(dt);   // v2.0：建造模式预览 / 施工进度
    updatePrompt();
    G.effects.update(dt, t);
    G.hud.update(dt, t);
    G.sfx.setListener(G.player.pos.x, G.player.pos.y + G.player.eyeH, G.player.pos.z, G.player.yaw);
    G.engine.setShadowFocus(G.player.pos.x, G.player.pos.z);   // v2.1：阴影相机跟随玩家（720m 大地图处处有影子）
  }
  G.engine.render();
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('load-text');
  if (el) el.textContent = '启动失败：' + (e && e.message ? e.message : e) + '（请使用支持 WebGL2 的新版 Chrome / Edge 浏览器）';
});