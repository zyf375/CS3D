// v4.25 单机 / 故事模式存档系统 —— 自动存档 · 快速存档（F5/F8）· 3 个手动槽位 · 随时保存 / 读取 / 删除 / 导出导入文本
// 适用：单机训练场（solo）/ 故事模式《黑箱档案》（story）/ 潮汐之钥（quest）
import { ITEMS } from './items.js';
import { STATUS } from './status.js';
import { WEAPONS } from './weapons.js';
import { ROLES } from './roles.js';
import { validateCharmList } from './charms.js';
import { CHAPTERS } from './story.js';
import { TIDE_CHAPTERS } from './quest.js';

const PREFIX = 'cs3d_save_v1_';
const PENDING_KEY = 'cs3d_pending_load';   // sessionStorage：游戏内点「读取」→ 记录槽位 → 刷新页面 → 进菜单后自动读档
export const SAVE_VERSION = 1;
export const SAVE_SLOTS = [
  { id: 'auto', name: '自动存档', icon: '🔄', tag: '自动', desc: '进入章节 / 完成目标 / 暂停 / 每 60 秒自动写入' },
  { id: 'quick', name: '快速存档', icon: '⚡', tag: 'F5 / F8', desc: '游戏中按 F5 一键保存 · 按 F8 一键读取' },
  { id: '1', name: '手动存档 1', icon: '💾' },
  { id: '2', name: '手动存档 2', icon: '💾' },
  { id: '3', name: '手动存档 3', icon: '💾' },
];
const MODE_NAME = { solo: '单机训练场', story: '故事模式《黑箱档案》', quest: '潮汐之钥' };
const MODE_ICON = { solo: '🎯', story: '📖', quest: '🌊' };
const MODE_COLOR = { solo: '#7cf0a0', story: '#ffc23d', quest: '#63f0ff' };

const clampN = (v, a, b) => { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; };
const pad2 = (n) => String(n).padStart(2, '0');

/* ══════════════════════════════════════════════════════════════ */
export class SaveSystem {
  constructor(G) {
    this.G = G;
    this.api = null;           // { load(slotId): 进菜单直接读档; reload(slotId): 游戏内刷新页面再读档 }
    this.lastSlot = '1';       // 上次保存 / 读取的槽位（暂停菜单「保存存档」默认覆盖它）
    this.modalOpen = false;
    this.inGameOpen = false;
    this._autoAcc = 0;
    this._autoSig = '';
    this._sigT = 0;
    this._pauseSaveT = 0;
    this._bound = false;
    this._loading = false;       // 正在读档（这期间的 showPause 不触发自动存档，避免把新开局覆盖到自动档）
    this.el = null;
    this._toastT = 0;
  }

  /* ───────────── 存储读写 ───────────── */
  _key(id) { return PREFIX + id; }
  read(id) {
    try {
      const raw = localStorage.getItem(this._key(id));
      if (!raw) return null;
      const rec = JSON.parse(raw);
      if (!rec || rec.v !== SAVE_VERSION || !rec.p || !MODE_NAME[rec.mode]) return null;
      rec.slot = id;
      return rec;
    } catch (e) { return null; }
  }
  write(id, rec) {
    try { localStorage.setItem(this._key(id), JSON.stringify(rec)); return true; } catch (e) { return false; }
  }
  remove(id) { try { localStorage.removeItem(this._key(id)); } catch (e) {} }
  list() { return SAVE_SLOTS.map(s => ({ slot: s.id, name: s.name, icon: s.icon, tag: s.tag, desc: s.desc, rec: this.read(s.id) })); }
  latest() {
    let best = null;
    for (const s of SAVE_SLOTS) { const r = this.read(s.id); if (r && (!best || r.ts > best.ts)) best = r; }
    return best;
  }
  isEmpty() { return !this.latest(); }

  /* ───────────── 可存档条件 ───────────── */
  modeNow() {
    const G = this.G;
    if (!G || !G.active || !G.solo || G.spec) return '';
    if (G.story && G.story.active) return 'story';
    if (G.quest && G.quest.active) return 'quest';
    if (G.mode === 'solo') return 'solo';
    return '';
  }
  canSave() { return !!this.modeNow() && this.G.player && this.G.player.alive; }

  /* ───────────── 快照 ───────────── */
  snapshot() {
    const G = this.G, p = G.player;
    const mode = this.modeNow();
    let ch = -1, objIdx = 0, title = '', sub = '';
    if (mode === 'story') {
      ch = G.story.ch; objIdx = G.story.objIdx || 0;
      const def = G.story.def || CHAPTERS[ch] || {};
      title = def.title || `第 ${ch + 1} 章`;
      const o = G.story.curObj();
      sub = o ? `目标（${Math.min(objIdx + 1, (def.objectives || []).length)}/${(def.objectives || []).length}）：${o.text}` : '章节目标全部完成';
    } else if (mode === 'quest') {
      ch = G.quest.ch; objIdx = G.quest.objIdx || 0;
      const def = G.quest.def || TIDE_CHAPTERS[ch] || {};
      title = def.title || `第 ${ch + 1} 章`;
      const o = G.quest.curObj();
      sub = o ? `目标（${Math.min(objIdx + 1, (def.objectives || []).length)}/${(def.objectives || []).length}）：${o.text}` : '章节目标全部完成';
    } else {
      const role = (ROLES[p.role] && ROLES[p.role].name) || p.role;
      title = `${MODE_NAME.solo} · ${role} · ${G.team === 'CT' ? '反恐精英 CT' : '恐怖分子 T'}`;
      sub = '自由训练 · 装备 / 背包 / 产业网络 / 通缉状态全部保留';
    }
    const inv = p.invSnapshot ? p.invSnapshot() : null;
    const rec = {
      v: SAVE_VERSION, ts: Date.now(), mode, ch, objIdx, title, sub,
      name: G.myName || (mode === 'solo' ? (G.hud && G.hud.myName) || '玩家' : '夜枭'),
      team: G.team, role: p.role,
      playSec: Math.round(G.playT || 0),
      p: {
        hp: Math.round(p.hp), armor: Math.round(p.armor || 0), helmet: !!p.helmet, money: Math.round(p.money || 0),
        lives: p.lives | 0, pos: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], yaw: +(p.yaw || 0).toFixed(3), pitch: +(p.pitch || 0).toFixed(3),
        loadout: JSON.parse(JSON.stringify(p.loadout || {})), current: p.current || 'knife',
        inv: JSON.parse(JSON.stringify(G.items.inv.saveData ? G.items.inv.saveData() : this._invOf(G.items.inv))),
        charms: (p.charms || []).slice(), abil: { dbl: !!(p.abil && p.abil.dbl), dash: !!(p.abil && p.abil.dash) },
        st: JSON.parse(JSON.stringify(p.st || {})),
        timers: { painT: p.painT || 0, adrenT: p.adrenT || 0, coffeeT: p.coffeeT || 0, regenT: p.regenT || 0, drugKind: p.drugKind || '', drugT: p.drugT || 0, drugDur: p.drugDur || 0, drugW: p.drugW || 0, drugWmax: p.drugWmax || 0, charmCd: JSON.parse(JSON.stringify(p.charmCd || {})) },
      },
      invCount: { used: G.items.inv.countAll(), cap: G.items.inv.capacity() },
    };
    if (mode === 'story') rec.story = { ch, objIdx };
    if (mode === 'quest') rec.quest = { ch, objIdx };
    if (G.terror && G.terror.enabled && mode === 'solo') {
      rec.terror = {
        funds: +((G.terror.funds || 0).toFixed(1)), support: +((G.terror.support || 0).toFixed(1)), lifetime: +((G.terror.lifetime || 0).toFixed(1)), tier: G.terror.tier | 0,
        cd: JSON.parse(JSON.stringify(G.terror.cd || {})), stats: JSON.parse(JSON.stringify(G.terror.stats || {})),
        industries: (G.terror.industries || []).map(i => ({ kind: i.kind, hp: Math.round(i.hp), down: !!i.down, raids: i.raids | 0, guardAlive: i.guardAlive | 0 })),
      };
    }
    if (G.police && G.police.enabled && mode === 'solo') rec.police = { wanted: G.police.wanted | 0, points: +((G.police.points || 0).toFixed(1)) };
    rec.map = (G.mapDef && G.mapDef.id) || 'neon';   // v4.69：存档绑定地图（读档时若地图不同自动切图刷新）
    if (G.relicgate && G.relicgate.saveState) rec.relic = G.relicgate.saveState();   // v4.61：远古古钥拾取 + 封印石门状态
    if (G.build && G.build.exportBuilds) { try { rec.builds = G.build.exportBuilds(); } catch (e) {} }   // v4.64：玩家自建掩体（阵型多件）存档
    return rec;
  }
  _invOf(inv) { return { pockets: inv.pockets, rig: inv.rig, backpack: inv.backpack, secure: inv.secure, upgrades: inv.upgrades }; }

  /* ───────────── 恢复（调用前：目标模式已经按「新开局」进入完毕） ───────────── */
  applyRecord(rec) {
    const G = this.G, p = G.player; if (!rec || !rec.p) return false;
    const r = rec.p;
    // 阵营 / 职业
    if (rec.team === 'T' || rec.team === 'CT') {
      G.team = rec.team; p.team = rec.team;
      if (G.remote && G.remote.setLocalTeam) G.remote.setLocalTeam(rec.team);
      if (G.hud) G.hud.myTeam = rec.team;
    }
    if (rec.role && ROLES[rec.role]) p.setRole(rec.role);
    // 背包（先恢复物品，后面的任务目标回放不会再发物品）
    const inv = G.items.inv;
    const sd = this._sanitizeInv(r.inv);
    inv.pockets = sd.pockets; inv.rig = sd.rig; inv.backpack = sd.backpack; inv.secure = sd.secure; inv.upgrades = sd.upgrades;
    if (inv.emit) inv.emit();
    // 徽章 / 能力
    p.charms = validateCharmList ? (validateCharmList(r.charms || []) || []).slice() : (r.charms || []).slice();
    if (p.recomputeCharms) p.recomputeCharms();
    if (r.abil) p.abil = { dbl: !!r.abil.dbl, dash: !!r.abil.dash };
    // 装备 / 弹药
    p.loadout = this._sanitizeLoadout(r.loadout);
    if (!p.loadout.primary && !p.loadout.secondary) p.resetLoadout();
    // 位置 / 视角（reset=false：不动血量 / 背包）
    const pos = Array.isArray(r.pos) ? r.pos : [0, 0, 23.5];
    p.spawnAt(clampN(pos[0], -9999, 9999), clampN(pos[1], -200, 600), clampN(pos[2], -9999, 9999), Number(r.yaw) || 0, false);
    p.pitch = clampN(r.pitch, -1.5, 1.5);
    // 状态 / 计时器
    p.st = {};
    for (const id of Object.keys(r.st || {})) {
      const s = r.st[id]; if (!s || !STATUS[id] || !(s.t > 0)) continue;
      p.st[id] = { t: +s.t, max: +s.max || +s.t, pow: +s.pow || 0, acc: +s.acc || 0 };
    }
    const tm = r.timers || {};
    p.painT = +tm.painT || 0; p.adrenT = +tm.adrenT || 0; p.coffeeT = +tm.coffeeT || 0; p.regenT = +tm.regenT || 0;
    p.drugKind = tm.drugKind || ''; p.drugT = +tm.drugT || 0; p.drugDur = +tm.drugDur || 0; p.drugW = +tm.drugW || 0; p.drugWmax = +tm.drugWmax || 0; p._wdT = 3.5;
    p.charmCd = {}; for (const k of Object.keys(tm.charmCd || {})) p.charmCd[k] = +tm.charmCd[k] || 0;
    // 血量 / 护甲 / 金钱 / 命数
    p.alive = true;
    if (p.hud && p.hud.hideDeath) p.hud.hideDeath();
    p.setVital(clampN(r.hp, 1, 100), clampN(r.armor, 0, 100), !!r.helmet, true);
    p.setMoney(Math.max(0, Math.round(r.money || 0)));
    if (typeof r.lives === 'number' && r.lives >= 0) p.lives = r.lives;
    // 切武器并同步 HUD
    const curKey = (() => { const k = r.current || ''; if (k === 'primary' && p.loadout.primary) return k; if (k === 'secondary' && p.loadout.secondary) return k; if (k && k.indexOf('nade:') === 0 && p.loadout.grenades[k.slice(5)]) return k; if (k === 'c4' && p.loadout.c4) return k; return p.loadout.primary ? 'primary' : 'secondary'; })();
    p.current = '__none__';
    try { p.switchTo(curKey, true); } catch (e) {}
    if (p.syncHudAmmo) p.syncHudAmmo();
    if (p.hud && p.hud.setGrenades) p.hud.setGrenades(p.loadout.grenades, p.current);
    // 剧情任务进度：把「已经完成的目标」的副作用静默重放一遍（开门 / 刷敌人 / 剧情道具），再把 objIdx 指回存档时的目标
    if (rec.mode === 'story' && G.story && G.story.active) this._restoreObjectives(G.story, rec.objIdx | 0);
    else if (rec.mode === 'quest' && G.quest && G.quest.active) this._restoreObjectives(G.quest, rec.objIdx | 0);
    // 单机：T 产业网络 / 通缉
    if (rec.mode === 'solo' && rec.terror && G.terror && G.terror.enabled) {
      try {
        const T = G.terror, t = rec.terror;
        T.funds = +t.funds || 0; T.support = +t.support || 0; T.lifetime = +t.lifetime || 0; T.tier = -1; T.cd = Object.assign({}, t.cd || {}); T.stats = Object.assign({ copKills: 0, npcKills: 0, allyKills: 0, raids: 0, calls: 0, stops: 0 }, t.stats || {});
        const byKind = {}; for (const ind of T.industries || []) byKind[ind.kind] = ind;
        for (const si of (t.industries || [])) {
          const ind = byKind[si.kind]; if (!ind) continue;
          ind.hp = clampN(si.hp, 0, ind.hpMax); ind.down = !!si.down; ind.raids = si.raids | 0; ind.downT = 0;
          if (T._setIndustryLook) T._setIndustryLook(ind, !ind.down);
        }
        if (T._updateTier) T._updateTier(true);
        if (T._renderHud) T._renderHud();
      } catch (e) {}
    }
    if (rec.mode === 'solo' && rec.police && G.police && G.police.enabled) {
      try { G.police.wanted = clampN(rec.police.wanted, 0, 5) | 0; G.police.points = +rec.police.points || 0; if (G.police._renderWanted) G.police._renderWanted(); } catch (e) {}
    }
    if (G.relicgate && rec.relic && G.relicgate.restoreState) { try { G.relicgate.restoreState(rec.relic); } catch (e) {} }   // v4.61：恢复古钥与封印门
    if (G.build && G.build.restoreBuilds && Array.isArray(rec.builds) && rec.mode !== 'trench') { try { G.build.restoreBuilds(rec.builds); } catch (e) {} }   // v4.64：恢复玩家自建掩体
    if (typeof rec.playSec === 'number') G.playT = rec.playSec;
    this._autoSig = this._sig();
    return true;
  }

  _restoreObjectives(sys, targetIdx) {
    const G = this.G;
    const def = sys.def || {};
    const objs = def.objectives || [];
    const k = clampN(targetIdx, 0, objs.length);
    // 初始 start() 已把开局敌人 / 开场对话播了一遍 → 清对话、清工作进度、清任务交互道具
    if (sys.dialogue) { sys.dialogue = null; if (sys.elDlg) sys.elDlg.classList.remove('on'); }
    sys.work = null; sys.sleepT = 0; sys._wantNext = false; sys._pending && (sys._pending.length = 0);
    if (sys._clearProps) sys._clearProps();
    // 静默重放已完成目标的副作用：不动背包（背包来自快照）、不播对话、不重复写剧情持久档
    const realSay = sys.say, realGive = sys.give;
    const realPatch = sys.patch, realSave = sys.save;
    sys.say = () => {}; sys.give = () => {};
    sys.patch = () => {}; sys.save = () => {};
    try {
      for (let i = 0; i < k && i < objs.length; i++) {
        const o = objs[i];
        if (o && o.onDone) { try { o.onDone(sys); } catch (e) {} }
      }
    } finally { sys.say = realSay; sys.give = realGive; sys.patch = realPatch; sys.save = realSave; }
    sys.objIdx = k;
    // 当前目标若是「击杀某批敌人」而对应敌人已被前面的 spawnOn 刷出 / 未刷出 —— 交给 update 自然判定
    if (sys._renderHud) sys._renderHud(true);
    if (sys._ensureProps && sys.curObj && sys.curObj()) { try { sys._ensureProps(sys.curObj()); } catch (e) {} }
  }

  _sanitizeLoadout(lo) {
    const out = { primary: null, secondary: null, grenades: {}, c4: 0 };
    for (const k of ['primary', 'secondary']) {
      const w = lo && lo[k]; const d = w && WEAPONS[w.id];
      if (d && d.type !== 'grenade' && d.type !== 'melee' && d.type !== 'c4') out[k] = { id: w.id, mag: clampN(w.mag, 0, d.mag || 30) | 0, reserve: clampN(w.reserve, 0, 9999) | 0 };
      else if (d) out[k] = { id: w.id, mag: clampN(w.mag, 0, d.mag || 30) | 0, reserve: clampN(w.reserve, 0, 9999) | 0 };
    }
    const g = (lo && lo.grenades) || {};
    for (const k of Object.keys(g)) if (WEAPONS[k] && g[k] > 0) out.grenades[k] = Math.min(9, g[k] | 0);
    out.c4 = Math.max(0, Math.min(9, (lo && lo.c4) | 0));
    return out;
  }
  _sanitizeInv(inv) {
    const mk = (arr, base) => {
      const len = Array.isArray(arr) ? clampN(arr.length, base, 40) : base;
      const a = Array(len).fill(null);
      if (Array.isArray(arr)) for (let i = 0; i < len && i < arr.length; i++) {
        const s = arr[i]; if (s && ITEMS[s.id] && s.n > 0) a[i] = { id: s.id, n: Math.min(s.n | 0, ITEMS[s.id].stack || 99) };
      }
      return a;
    };
    return { pockets: mk(inv && inv.pockets, 4), rig: mk(inv && inv.rig, 6), backpack: mk(inv && inv.backpack, 8), secure: mk(inv && inv.secure, 2), upgrades: { bag: (inv && inv.upgrades && inv.upgrades.bag) | 0, rig: (inv && inv.upgrades && inv.upgrades.rig) | 0 } };
  }

  /* ───────────── 保存入口 ───────────── */
  saveTo(slotId, opts = {}) {
    if (!this.canSave()) return { ok: false, why: '当前不在单机训练场 / 故事模式（或已阵亡）' };
    const rec = this.snapshot();
    rec.slot = slotId;
    if (!this.write(slotId, rec)) return { ok: false, why: '浏览器本地存储已满或被禁用 —— 可删除旧存档或导出文本备份' };
    this.lastSlot = slotId;
    this.refreshMenu();
    if (!opts.silent) {
      const nm = (SAVE_SLOTS.find(s => s.id === slotId) || {}).name || slotId;
      this.toast(`💾 已保存到「${nm}」· ${rec.title}`);
      if (this.G.hud && this.G.hud.notify && this.G.active) this.G.hud.notify(`💾 已保存到「${nm}」：${rec.title}`, 'kill');
      this.G.sfx && this.G.sfx.play && this.G.sfx.play('beep', { vol: 0.5 });
    }
    if (this.modalOpen) this.renderModal();
    return { ok: true, rec };
  }
  requestLoad(slotId, opts = {}) {
    const rec = this.read(slotId); if (!rec) return false;
    if (this.G.active) {
      // 游戏内直接读档：先把当前进度自动存进「自动存档」，再刷新页面（世界状态最干净），进菜单后自动读档
      if (!opts.skipBackup && this.canSave() && slotId !== 'auto') this.saveTo('auto', { silent: true });
      try { sessionStorage.setItem(PENDING_KEY, slotId); } catch (e) {}
      this.closeModal();
      location.reload();
      return true;
    }
    if (this.api && this.api.load) { this.closeModal(); return this.api.load(slotId); }
    return false;
  }
  takePending() {
    try { const s = sessionStorage.getItem(PENDING_KEY); if (s) { sessionStorage.removeItem(PENDING_KEY); return s; } } catch (e) {}
    return '';
  }
  quickSave() { return this.saveTo(this.lastSlot || '1'); }
  quickLoad() {
    const rec = this.read('quick');
    if (!rec) { this.toast('⚡ 还没有快速存档 —— 按 F5 先存一个'); return false; }
    return this.requestLoad('quick');
  }
  autoSave(silent = true, force = false) {
    if (this._loading || !this.canSave()) return false;
    if (!force && this._autoSig === this._sig()) return false;
    const r = this.saveTo('auto', { silent });
    if (r.ok) this._autoSig = this._sig();
    return r.ok;
  }
  _sig() {
    const G = this.G, m = this.modeNow();
    if (m === 'story' && G.story) return `story|${G.story.ch}|${G.story.objIdx}`;
    if (m === 'quest' && G.quest) return `quest|${G.quest.ch}|${G.quest.objIdx}`;
    return `solo|${G.team}`;
  }

  /* ───────────── 每帧驱动（main.js frame 调用） ───────────── */
  tick(dt) {
    const G = this.G;
    if (!G.active || !G.solo || G.spec || !G.player || !G.player.alive) return;
    if (G.playT === undefined) G.playT = 0;
    G.playT += dt;
    const m = this.modeNow(); if (!m) return;
    // 目标 / 章节变化 → 1.2 秒后自动存档（等章节切换动画稳定）
    const sig = this._sig();
    if (sig !== this._autoSig) {
      this._sigT += dt;
      if (this._sigT > 1.2) { this._sigT = 0; if (this.autoSave(true)) this._autoSig = sig; }
    } else this._sigT = 0;
    // 每 60 秒自动存档一次
    this._autoAcc += dt;
    if (this._autoAcc >= 60) {
      this._autoAcc = 0;
      this.saveTo('auto', { silent: false, quietToast: true });
      if (G.hud && G.hud.notify) G.hud.notify('🔄 已自动存档', 'info');
    }
  }

  /* ───────────── 小提示条 ───────────── */
  toast(msg) {
    const G = this.G;
    if (!this.el) return;
    const t = this.el.querySelector('.sv-toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { t.classList.remove('on'); }, 2600);
  }

  /* ───────────── 文案 ───────────── */
  fmtAgo(ts) {
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 45) return '刚刚';
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' 分钟前';
    if (s < 86400) return Math.round(s / 3600) + ' 小时前';
    const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return `${m} 分 ${pad2(s)} 秒`;
    return `${Math.floor(m / 60)} 小时 ${pad2(m % 60)} 分`;
  }
  fmtClock(ts) { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; }

  /* ───────────── 界面：主菜单「继续游戏」块 ───────────── */
  refreshMenu() {
    const G = this.G;
    const btnC = document.getElementById('btn-continue'), btnS = document.getElementById('btn-saves'), tip = document.getElementById('save-tip');
    if (!btnC || !btnS) return;
    if (G.active) return;
    const rec = this.latest();
    if (rec) {
      const mi = MODE_ICON[rec.mode] || '💾';
      btnC.disabled = false;
      btnC.innerHTML = `${mi} 继续游戏 · ${this._esc(rec.title)}<span class="sv-cont-sub">${this._esc((rec.sub || '').slice(0, 46))} · ${this.fmtAgo(rec.ts)} · 生命 ${rec.p.hp} · $${rec.p.money}</span>`;
      if (tip) tip.innerHTML = `最新存档：<b>${this._esc(MODE_NAME[rec.mode] || rec.mode)}</b> · ${this._esc(rec.title)} · 时长 ${this.fmtDur(rec.playSec)} · ${this.fmtClock(rec.ts)}（本机）`;
    } else {
      btnC.disabled = true;
      btnC.innerHTML = '▶ 继续游戏（还没有存档）';
      if (tip) tip.innerHTML = '暂停后点 <b>存档 / 读档</b> 可存 3 个手动槽位 · 游戏中按 <kbd>F5</kbd> 快存 · <kbd>F8</kbd> 快读；单机模式也会自动存档';
    }
    const n = SAVE_SLOTS.filter(s => s.id !== 'auto' && s.id !== 'quick' && this.read(s.id)).length;
    btnS.textContent = `🗂 存档管理 ${n + (this.read('auto') ? 1 : 0) + (this.read('quick') ? 1 : 0)}/5`;
  }

  /* ───────────── 界面：存档弹窗 ───────────── */
  ensureDom() {
    if (this.el) return this.el;
    const root = document.createElement('div');
    root.id = 'save-modal'; root.className = 'hidden';
    root.innerHTML = `
      <div class="sv-box">
        <div class="sv-head"><span class="sv-title">🗂 存档 / 读档</span><button class="sv-x" data-sv="close">✕</button></div>
        <div class="sv-mode" id="sv-mode"></div>
        <div class="sv-list" id="sv-list"></div>
        <div class="sv-foot">
          <span>💡 存档保存在本机浏览器（localStorage）中：<kbd>F5</kbd> 快速保存 · <kbd>F8</kbd> 快速读取；游戏内点「读取」会先自动存一份当前进度再读档。</span>
          <span class="sv-foot-btns"><button class="btn-mini" data-sv="export">📤 导出文本</button><button class="btn-mini" data-sv="import">📥 导入文本</button></span>
        </div>
        <div class="sv-toast"></div>
      </div>`;
    document.body.appendChild(root);
    this.el = root;
    root.addEventListener('click', (e) => {
      if (e.target === root) { this.closeModal(); return; }
      const b = e.target.closest && e.target.closest('[data-sv]'); if (!b) return;
      const act = b.getAttribute('data-sv'); const slot = b.getAttribute('data-slot') || '';
      e.stopPropagation();
      if (act === 'close') this.closeModal();
      else if (act === 'save') { this.saveTo(slot); }
      else if (act === 'load') {
        const rec = this.read(slot); if (!rec) return;
        this.requestLoad(slot);
      }
      else if (act === 'del') {
        if (!confirm(`确定删除「${(SAVE_SLOTS.find(s => s.id === slot) || {}).name || slot}」的存档吗？此操作不可恢复。`)) return;
        this.remove(slot); this.renderModal(); this.refreshMenu(); this.toast('🗑 已删除该存档');
      }
      else if (act === 'export') this.exportText();
      else if (act === 'import') this.importText();
    });
    root.addEventListener('keydown', (e) => e.stopPropagation());
    root.addEventListener('mousedown', (e) => e.stopPropagation());
    return root;
  }
  openModal() {
    const G = this.G;
    this.inGameOpen = !!G.active;
    this.ensureDom();
    this.modalOpen = true;
    this.el.classList.remove('hidden');
    if (G.active && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
    this.renderModal();
  }
  closeModal() { if (this.el) this.el.classList.add('hidden'); this.modalOpen = false; if (this.G.active && this.G.player && this.G.uiPaused) { /* 回到暂停层 */ } }
  renderModal() {
    const G = this.G, inGame = !!G.active && this.canSave();
    const mEl = this.el.querySelector('#sv-mode');
    if (mEl) {
      mEl.innerHTML = inGame
        ? `当前正在游戏：<b style="color:${MODE_COLOR[this.modeNow()] || '#fff'}">${MODE_ICON[this.modeNow()] || ''} ${this._esc(this._curTitle())}</b> · 游戏时长 ${this.fmtDur(G.playT)} · 点槽位右侧「💾 保存到此」即可写入`
        : `当前在主菜单：点任意有存档的槽位右侧「📂 读取」即可继续 · 共 5 个槽位（自动 / 快速 / 3 个手动）`;
    }
    const list = this.el.querySelector('#sv-list');
    let html = '';
    for (const s of SAVE_SLOTS) {
      const rec = this.read(s.id);
      const col = rec ? (MODE_COLOR[rec.mode] || '#3ee6ff') : '#456';
      if (rec) {
        html += `<div class="sv-card ${rec.mode}" data-slot="${s.id}">
          <div class="sv-ico" style="border-color:${col};color:${col}">${s.icon}</div>
          <div class="sv-main">
            <div class="sv-name">${this._esc(s.name)}${s.tag ? ` <span class="sv-badge">${this._esc(s.tag)}</span>` : ''} <span class="sv-mode-tag" style="color:${col};border-color:${col}">${MODE_ICON[rec.mode] || ''} ${this._esc(MODE_NAME[rec.mode] || rec.mode)}</span></div>
            <div class="sv-desc">${this._esc(rec.title)}</div>
            <div class="sv-obj">${this._esc(rec.sub || '')}</div>
            <div class="sv-meta">❤ 生命 ${rec.p.hp}${rec.p.armor ? ` · 🛡 护甲 ${rec.p.armor}${rec.p.helmet ? '+头盔' : ''}` : (rec.p.helmet ? ' · 🪖 头盔' : '')} · 💰 $${rec.p.money} · 🎒 ${(rec.invCount && rec.invCount.used) || 0}/${(rec.invCount && rec.invCount.cap) || 20} · ⏱ ${this.fmtDur(rec.playSec)} · 🕒 ${this.fmtClock(rec.ts)}（${this.fmtAgo(rec.ts)}）</div>
          </div>
          <div class="sv-acts">
            ${inGame ? `<button class="sv-btn save" data-sv="save" data-slot="${s.id}">💾 保存到此</button>` : ''}
            <button class="sv-btn load" data-sv="load" data-slot="${s.id}">📂 读取</button>
            <button class="sv-btn del" data-sv="del" data-slot="${s.id}">🗑 删除</button>
          </div>
        </div>`;
      } else {
        html += `<div class="sv-card empty" data-slot="${s.id}">
          <div class="sv-ico">${s.icon}</div>
          <div class="sv-main">
            <div class="sv-name">${this._esc(s.name)}${s.tag ? ` <span class="sv-badge">${this._esc(s.tag)}</span>` : ''}</div>
            <div class="sv-obj">（空）${s.desc ? '· ' + this._esc(s.desc) : ''}</div>
          </div>
          <div class="sv-acts">${inGame ? `<button class="sv-btn save" data-sv="save" data-slot="${s.id}">💾 保存到此</button>` : ''}</div>
        </div>`;
      }
    }
    list.innerHTML = html;
  }
  _curTitle() {
    const G = this.G, m = this.modeNow();
    if (m === 'story' && G.story.def) return G.story.def.title;
    if (m === 'quest' && G.quest.def) return G.quest.def.title;
    return '单机训练场';
  }
  _esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  exportText() {
    // 导出最近一份存档为可粘贴文本
    let best = null, bestId = '';
    for (const s of SAVE_SLOTS) { const r = this.read(s.id); if (r && (!best || r.ts >= best.ts)) { best = r; bestId = s.id; } }
    if (!best) { this.toast('没有可导出的存档'); return; }
    const txt = JSON.stringify(best);
    const box = this.el.querySelector('.sv-foot');
    let ta = this.el.querySelector('#sv-io'); if (!ta) { ta = document.createElement('textarea'); ta.id = 'sv-io'; ta.className = 'sv-io'; this.el.querySelector('.sv-box').insertBefore(ta, box); }
    ta.value = txt; ta.classList.add('on'); ta.focus(); ta.select();
    this.toast(`📤 已导出最新存档（${bestId}）—— 全选复制保存到记事本，需要时粘贴到下方导入`);
  }
  importText() {
    let ta = this.el.querySelector('#sv-io');
    if (!ta || !ta.classList.contains('on') || !ta.value.trim()) {
      if (!ta) { ta = document.createElement('textarea'); ta.id = 'sv-io'; ta.className = 'sv-io'; this.el.querySelector('.sv-box').insertBefore(ta, this.el.querySelector('.sv-foot')); }
      ta.classList.add('on'); ta.value = ''; ta.placeholder = '把之前导出的存档文本粘贴到这里，再点一次「📥 导入文本」'; ta.focus();
      this.toast('把导出的存档文本粘贴进来，再点一次「📥 导入文本」'); return;
    }
    let rec = null;
    try { rec = JSON.parse(ta.value.trim()); } catch (e) { this.toast('❌ 不是有效的存档文本'); return; }
    if (!rec || rec.v !== SAVE_VERSION || !rec.p || !MODE_NAME[rec.mode]) { this.toast('❌ 存档文本格式不对或版本不匹配'); return; }
    // 写进第一个空的手动槽位，否则覆盖 3 号
    let target = ['1', '2', '3'].find(id => !this.read(id)) || '3';
    rec.ts = rec.ts || Date.now();
    if (!this.write(target, rec)) { this.toast('❌ 写入失败（存储已满）'); return; }
    ta.value = ''; ta.classList.remove('on');
    this.renderModal(); this.refreshMenu();
    this.toast(`📥 已导入到「手动存档 ${target}」`);
  }

  /* ───────────── 接线（main.js 在 boot 里调用一次） ───────────── */
  bind(api) {
    this.api = api || this.api;
    if (this._bound) return;
    this._bound = true;
    this.ensureDom();
    const G = this.G;
    // 主菜单按钮
    const bc = document.getElementById('btn-continue'), bs = document.getElementById('btn-saves');
    if (bc) bc.addEventListener('click', () => { const r = this.latest(); if (r) this.requestLoad(r.slot); });
    if (bs) bs.addEventListener('click', () => this.openModal());
    // 暂停层按钮
    const psv = document.getElementById('btn-save-now'), pld = document.getElementById('btn-load-game');
    if (psv) psv.addEventListener('click', (e) => { e.stopPropagation(); this.openModal(); });
    if (pld) pld.addEventListener('click', (e) => { e.stopPropagation(); this.openModal(); });
    // 键盘：F5 快速保存 · F8 快速读取（单机 / 故事 / 潮汐之钥）
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F5' && G.active && G.solo && !G.spec) {
        e.preventDefault(); e.stopPropagation();
        if (this.canSave()) this.saveTo('quick'); else this.toast('当前不在可存档状态（联机 / 阵亡中不能存档）');
      } else if (e.code === 'F8' && G.active && G.solo && !G.spec) {
        e.preventDefault(); e.stopPropagation(); this.quickLoad();
      } else if (e.code === 'Escape' && this.modalOpen) { e.preventDefault(); this.closeModal(); }
    }, true);
    this.refreshMenu();
  }
}
