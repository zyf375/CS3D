// ══════════════════════════════════════════════════════════════════════════════
// CS3D v4.73 · logicpro.js —— 游戏逻辑 2.0（LOGICPRO_VERSION = '4.73'）
//   ① 命中伤害数字 hud.damageNumber(point, dmg, head) —— 补齐 player.js / vehdmg.js 早已预留但一直空挂的调用：
//      世界坐标投影到屏幕 · 对象池（≤28 个）· 上浮 + 缩放 + 淡出 · 爆头放大标黄
//   ② 连杀 / 多杀系统：4 秒窗口内连续击杀 → 双杀 / 三杀 / 四杀 / 五杀 / 屠戮（RAMPAGE）；不死连杀每 3 杀播报一次；
//      阵亡清零（统计 kills / headshots / multi / maxMulti / streak / bestStreak）
//   ③ 空仓自动换弹（默认开，可在 设置→操作与声音 关闭）：弹匣打空 0.32 秒后自动调用 player.reload()
//   ④ 弹药耗尽自动切副武器（默认开）：主武器弹匣 + 备弹全空 0.55 秒后自动切手枪并提示
//   ⑤ 低血量提示：生命 ≤35 且有治疗物品时每 20 秒提醒一次（与 UiHub 快捷条的 H 脉动互补）
//   ⑥ 选项统一读 UiHub 的 cs3d_ui（opt('autoReload') / opt('autoSwitch') / opt('dmgNumbers')）
//   ⑦ 接口：G.logicpro.info() / text() / damageNumber() / chainStep() / multiLabel()
// ══════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { WEAPONS } from './weapons.js';

export const LOGICPRO_VERSION = '4.73';
export const LOGIC_INFO = { name: '游戏逻辑 2.0', en: 'GAMEPLAY LOGIC 2.0', version: '4.73' };

export const MULTI_WINDOW_MS = 4000;
export const MULTI_LABELS = [
  { n: 2, cn: '双杀', en: 'DOUBLE KILL', cls: 'm2' },
  { n: 3, cn: '三杀', en: 'TRIPLE KILL', cls: 'm3' },
  { n: 4, cn: '四杀', en: 'QUADRA KILL', cls: 'm4' },
  { n: 5, cn: '五杀', en: 'RAMPAGE', cls: 'm5' },
  { n: 6, cn: '屠戮', en: 'DOMINATING', cls: 'm6' },
];
export function multiLabel(n) {
  if (!(n >= 2)) return null;
  if (n >= 6) return Object.assign({}, MULTI_LABELS[5], { cn: '屠戮 ×' + n });
  return MULTI_LABELS.find(m => m.n === n) || null;
}
/* 连杀链推进：距上一杀 ≤ windowMs 则 +1，否则重置为 1 */
export function chainStep(prevCount, sinceLastMs, windowMs = MULTI_WINDOW_MS) {
  if (!(prevCount >= 1)) return 1;
  return sinceLastMs <= windowMs ? prevCount + 1 : 1;
}

const $ = (id) => document.getElementById(id);
const HEAL_IDS = ['medkit', 'bandage', 'antidote', 'sandwich', 'painkiller', 'coffee', 'energy_drink', 'adrenaline'];
const NO_RELOAD_TYPES = new Set(['knife', 'grenade', 'c4']);

export class LogicPro {
  constructor(G) {
    this.G = G;
    this.stats = {
      dmgShown: 0, dmgTotal: 0, kills: 0, headshots: 0, multi: 0, maxMulti: 0, streaks: 0,
      streak: 0, bestStreak: 0, autoReloads: 0, autoSwitches: 0, lowHpTips: 0,
    };
    this._chain = 0; this._lastKillT = -1e9; this._lastHsT = -1e9;
    this._arT = 0; this._asT = 0; this._lowHpT = -1e9; this._streakHideAt = 0;
    this._pool = []; this._active = []; this._v = new THREE.Vector3();
    this._installed = false;
  }

  opt(k) { const u = this.G.uihub; return u ? u.opt(k) : ({ autoReload: true, autoSwitch: true, dmgNumbers: true }[k]); }

  /* 在 G.hud / G.player 就绪后调用一次：补齐伤害数字入口 + 挂击杀 / 阵亡监听（全部用包装，不改原逻辑） */
  install() {
    if (this._installed) return;
    this._installed = true;
    const G = this.G, hud = G.hud, p = G.player;
    this._ensureDom();
    // ① 伤害数字：player.js / vehdmg.js 原本就有 `hud.damageNumber && hud.damageNumber(...)`，此前一直是空挂
    hud.damageNumber = (point, dmg, head) => this.damageNumber(point, dmg, !!head);
    // ② 命中标记包装：记录爆头命中时间（用于爆头击杀判定），原函数照常执行
    const origHit = hud.hitMarker.bind(hud);
    hud.hitMarker = (hs, kill) => {
      if (hs) this._lastHsT = performance.now();
      origHit(hs, kill);
    };
    // ③ 击杀捕获：全游戏所有击杀路径（单机 _reportHit / 联机 onKillConfirmed / 爆炸 hazard / 持续伤害 / 载具乘员）
    //    都会调用 hud.notify('击杀 +$N', 'kill') —— 在这里统一识别，一处不漏、不重复
    const origNotify = hud.notify.bind(hud);
    hud.notify = (text, cls = '') => {
      try { if (typeof text === 'string' && text.indexOf('击杀 +$') === 0) this.onKill(performance.now()); } catch (e) {}
      return origNotify(text, cls);
    };
    // ④ 阵亡清零连杀
    const origDeath = hud.showDeath.bind(hud);
    hud.showDeath = (...args) => { this.onPlayerDeath(); return origDeath(...args); };
    if (p && p.die) {
      const origDie = p.die.bind(p);
      p.die = (...args) => { this.onPlayerDeath(); return origDie(...args); };
    }
  }

  _ensureDom() {
    const hud = $('hud') || document.body;
    if (!$('uh-dmg')) {
      const c = document.createElement('div'); c.id = 'uh-dmg'; hud.appendChild(c);
    }
    if (!$('uh-streak')) {
      const s = document.createElement('div'); s.id = 'uh-streak'; s.className = 'hidden';
      s.innerHTML = '<b></b><em></em>'; hud.appendChild(s);
    }
  }

  /* ───────────── ① 伤害数字 ───────────── */
  damageNumber(point, dmg, head) {
    const G = this.G;
    if (!this.opt('dmgNumbers') || !point) return false;
    if (!G.active || G.spec || !G.engine || !G.engine.camera) return false;
    const n = Math.max(1, Math.round(+dmg || 0)); if (!n) return false;
    const x = (point.x !== undefined ? point.x : point[0]), y = (point.y !== undefined ? point.y : point[1]), z = (point.z !== undefined ? point.z : point[2]);
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
    const v = this._v.set(x, y, z).project(G.engine.camera);
    if (v.z > 1 || v.z < -1) return false;
    const W = window.innerWidth, H = window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) return false;
    let d = this._pool.pop();
    if (!d) {
      const el = document.createElement('div'); el.className = 'uh-dm'; el.style.display = 'none';
      ($('uh-dmg') || document.body).appendChild(el);
      d = { el };
    }
    d.el.className = 'uh-dm' + (head ? ' hs' : '') + (n >= 80 ? ' big' : '');
    d.el.textContent = String(n);
    d.el.style.display = 'block';
    d.x = sx; d.y = sy; d.t = 0; d.life = head ? 0.9 : 0.72; d.dx = (Math.random() - 0.5) * 34; d.pop = 1.35;
    d.el.style.opacity = '1';
    d.el.style.transform = `translate(${(sx - 10).toFixed(1)}px,${(sy - 12).toFixed(1)}px) scale(1.35)`;
    this._active.push(d);
    if (this._active.length > 28) { const old = this._active.shift(); old.el.style.display = 'none'; this._pool.push(old); }
    this.stats.dmgShown++; this.stats.dmgTotal += n;
    return true;
  }

  /* ───────────── ② 连杀 / 多杀 ───────────── */
  onKill(now) {
    const t = now === undefined ? performance.now() : now;
    const s = this.stats;
    s.kills++;
    const isHs = (t - this._lastHsT) <= 450; if (isHs) s.headshots++;
    s.streak++; if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    const since = t - this._lastKillT;
    this._chain = chainStep(this._chain, since);
    this._lastKillT = t;
    if (this._chain >= 2) {
      const lb = multiLabel(this._chain);
      s.multi++; if (this._chain > s.maxMulti) s.maxMulti = this._chain;
      this._showStreak(lb.cn, lb.en + ' · 连斩 ×' + this._chain, lb.cls);
      try { this.G.sfx && this.G.sfx.play('kill', { vol: 1.0 }); } catch (e) {}
      try { this.G.hud && this.G.hud.notify(`${isHs ? '🎯 ' : '⚔ '}${lb.cn}！${this._chain} 连斩`, 'kill'); } catch (e) {}
    } else if (s.streak >= 3 && s.streak % 3 === 0) {
      this._showStreak(s.streak + ' 连杀', 'KILL STREAK', 'streak');
      try { this.G.hud && this.G.hud.notify(`🔥 当前 ${s.streak} 连杀（未阵亡）`, 'kill'); } catch (e) {}
      s.streaks++;
    }
    return s.streak;
  }
  onPlayerDeath() { this._chain = 0; this.stats.streak = 0; this._lastKillT = -1e9; }

  _showStreak(cn, en, cls) {
    this._ensureDom();
    const el = $('uh-streak'); if (!el) return;
    el.querySelector('b').textContent = cn;
    el.querySelector('em').textContent = en;
    el.className = '';
    void el.offsetWidth;      // 重触发入场动画
    el.className = 'show ' + (cls || '');
    this._streakHideAt = performance.now() + 1750;
  }

  /* ───────────── ③④⑤ 每帧逻辑 ───────────── */
  _overlayBlocked() {
    const G = this.G;
    return !!(this.G.uihub && this.G.uihub.isOpen) || !!(G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || !!(G.items && (G.items.anyOpen() || G.items.search))
      || !!(G.trade && G.trade.isOpen) || !!(G.npcinteract && G.npcinteract.isOpen) || !!(G.zonebld && G.zonebld.isOpen)
      || !!(G.civic && G.civic.isOpen) || !!(G.terror && G.terror.isOpen) || !!(G.copbuddy && G.copbuddy.isOpen)
      || !!(G.vehicles && G.vehicles.active) || !!(G.uihub && G.uihub.isOpen);
  }
  _autoReloadLogic(dt) {
    const G = this.G, p = G.player; if (!p) return;
    const st = p.wstate, def = st ? WEAPONS[st.id] : null;
    if (!this.opt('autoReload') || !G.active || G.spec || !p.alive || !p.enabled || p.buildActive || !st || !st.ammo || !def || NO_RELOAD_TYPES.has(def.type)) { this._arT = 0; return; }
    if (st.reloading > 0 || st.drawing > 0 || st.ammo.mag > 0 || st.ammo.reserve <= 0) { this._arT = 0; return; }
    if (this._overlayBlocked()) { this._arT = 0; return; }
    this._arT += dt;
    if (this._arT >= 0.32) {
      this._arT = 0;
      const before = st.reloading;
      try { p.reload(); } catch (e) {}
      if (st.reloading > before) this.stats.autoReloads++;
    }
  }
  _autoSwitchLogic(dt) {
    const G = this.G, p = G.player; if (!p) return;
    const st = p.wstate, def = st ? WEAPONS[st.id] : null;
    if (!this.opt('autoSwitch') || !G.active || G.spec || !p.alive || !p.enabled || p.buildActive || !st || !st.ammo || !def || NO_RELOAD_TYPES.has(def.type)) { this._asT = 0; return; }
    if (st.reloading > 0 || st.drawing > 0 || st.ammo.mag > 0 || st.ammo.reserve > 0) { this._asT = 0; return; }
    const sec = p.loadout && p.loadout.secondary;
    if (!sec || sec.id === st.id) { this._asT = 0; return; }     // 已经拿着副武器（也打空）→ 不再递归切
    if (this._overlayBlocked()) { this._asT = 0; return; }
    this._asT += dt;
    if (this._asT >= 0.55) {
      this._asT = 0;
      const dryName = def.cn || def.id;
      try { p.switchTo('secondary'); } catch (e) {}
      if (p.wstate && p.wstate.id === sec.id) {
        this.stats.autoSwitches++;
        try { G.hud.notify(`🔁 ${dryName} 弹药耗尽 — 自动切到副武器`, 'warn'); } catch (e) {}
        try { G.sfx && G.sfx.play('click', { vol: 0.6 }); } catch (e) {}
      }
    }
  }
  _lowHpLogic(now) {
    const G = this.G, p = G.player; if (!p || !p.alive || !G.active || G.spec) return;
    if (p.hp > 35) return;
    if (now - this._lowHpT < 20000) return;
    let healN = 0; try { if (G.items && G.items.inv) for (const id of HEAL_IDS) healN += G.items.inv.count(id) || 0; } catch (e) {}
    if (!healN) return;
    this._lowHpT = now;
    this.stats.lowHpTips++;
    try { G.hud.notify(`🩸 生命值偏低（${Math.max(0, Math.round(p.hp))}）— 按 H 快捷治疗（可用 ${healN} 件）`, 'warn'); } catch (e) {}
  }

  update(dt, t) {
    // 伤害数字动画
    if (this._active.length) {
      for (let i = this._active.length - 1; i >= 0; i--) {
        const d = this._active[i]; d.t += dt;
        const k = d.t / d.life;
        if (k >= 1) { d.el.style.display = 'none'; this._active.splice(i, 1); this._pool.push(d); continue; }
        const ease = 1 - (1 - k) * (1 - k);
        const sc = 1 + (d.pop - 1) * Math.max(0, 1 - k * 4.5);
        d.el.style.opacity = String(k > 0.62 ? Math.max(0, (1 - k) / 0.38) : 1);
        d.el.style.transform = `translate(${(d.x + d.dx * ease - 10).toFixed(1)}px,${(d.y - 40 * ease - 12).toFixed(1)}px) scale(${sc.toFixed(3)})`;
      }
    }
    if (this._streakHideAt && performance.now() > this._streakHideAt) {
      this._streakHideAt = 0; const el = $('uh-streak'); if (el) { el.className = 'hidden'; }
    }
    if (!this.G.active || this.G.spec) return;
    this._autoReloadLogic(dt);
    this._autoSwitchLogic(dt);
    if (t !== undefined) { this._lowT = (this._lowT || 0) + dt; if (this._lowT >= 1) { this._lowT = 0; this._lowHpLogic(performance.now()); } }
  }

  info() {
    return { version: LOGICPRO_VERSION, installed: this._installed, stats: Object.assign({}, this.stats), activeNums: this._active.length, opts: { autoReload: !!this.opt('autoReload'), autoSwitch: !!this.opt('autoSwitch'), dmgNumbers: !!this.opt('dmgNumbers') } };
  }
  text() { const s = this.stats; return '逻辑 ' + LOGICPRO_VERSION + '：击杀 ' + s.kills + ' · 最高连杀 ' + s.bestStreak + ' · 多杀 ' + s.multi + ' · 自动换弹 ' + s.autoReloads + ' · 伤害数字 ' + s.dmgShown; }
}

export default LogicPro;
