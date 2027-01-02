// ══════════════════════════════════════════════════════════════════════════════
// CS3D v4.73 · uihub.js —— 操作界面 2.0（UIHUB_VERSION = '4.73'）
//   ① 按键指南面板：F1 / 暂停面板「⌨ 操作指南」/ 设置页按钮打开 · 全屏分组快捷键表 · 实时搜索过滤
//   ② HUD 自适应缩放 + 紧凑布局：按窗口尺寸自动缩放四角 HUD 集群（--uh-zoom），小屏自动进入紧凑布局
//   ③ 准星 2.0：4 种样式（十字 / 圆点 / 圆环 / T 形）+ 5 种颜色 + 描边开关（仍沿用 v4.58 准星大小 / 不透明度参数）
//   ④ 底部快捷按键条（Tab / B / I / H / F / V / F1）：低血量且有治疗物品时 H 芯片脉动提示、可交互时 F 高亮
//   ⑤ 统一界面设置（cs3d_ui）：准星 / HUD 缩放 / 紧凑 / 快捷键条 / 自动换弹 / 自动切副武器 / 伤害数字
//      —— 挂在「设置 → 🎯 操作与声音」页签底部，LogicPro 读取同一份选项
//   ⑥ 接口：G.uihub.info() / text() / openHelp() / closeHelp() / toggleHelp() / opt(key) / setOpt(key, v)
// ══════════════════════════════════════════════════════════════════════════════
export const UIHUB_VERSION = '4.73';
export const UIHUB_INFO = { name: '操作界面 2.0', en: 'UI HUB 2.0', version: '4.73' };

const STORE_KEY = 'cs3d_ui';
const $ = (id) => document.getElementById(id);

export const UI_DEFAULTS = {
  crossStyle: 'cross', crossColor: 'green', crossOutline: true,
  hudScale: 'auto', compact: 'auto', ribbon: true,
  autoReload: true, autoSwitch: true, dmgNumbers: true,
};

export const CH_STYLES = [
  { id: 'cross', name: '十字' }, { id: 'dot', name: '圆点' }, { id: 'ring', name: '圆环' }, { id: 'tstyle', name: 'T 形' },
];
export const CH_COLORS = [
  { id: 'green', name: '荧光绿', hex: '#45ff9c' }, { id: 'cyan', name: '冰青', hex: '#3ee6ff' },
  { id: 'yellow', name: '警戒黄', hex: '#ffe14d' }, { id: 'magenta', name: '品红', hex: '#ff5cf0' }, { id: 'white', name: '纯白', hex: '#ffffff' },
];
export const HUD_SCALES = [['auto', '自动'], ['s', '小 0.88×'], ['m', '标准 1.0×'], ['l', '大 1.14×']];
export const COMPACT_MODES = [['auto', '自动'], ['on', '紧凑'], ['off', '标准']];

/* 按键指南数据（分组 · 每项 [按键, 说明]） */
export const KEY_GROUPS = [
  { id: 'move', name: '🏃 移动与姿态', keys: [
    ['W A S D', '移动'], ['鼠标', '瞄准 / 视角'], ['空格', '跳跃（潮汐之钥：二段跳）'], ['Ctrl / C', '下蹲 / 切换姿态（站 · 蹲 · 趴 · 仰躺）'],
    ['Shift', '静步（消音慢走）'], ['X', '职业技能（冲刺 / 狙击 / 医疗 / 爆破 / 侦察）'], ['G / T', '徽章槽 1 / 槽 2（按住蓄力 · 松开释放）'],
  ] },
  { id: 'combat', name: '⚔ 战斗', keys: [
    ['鼠标左键', '开火 / 投掷 / 挥刀 / 埋设 C4'], ['鼠标右键', '开镜（狙击）/ 重击（刀）'], ['R', '换弹'], ['1 2 3 4 5', '主武器 / 副武器 / 匕首 / 投掷物 / C4'],
    ['Q', '切回上一把武器'], ['滚轮', '循环切换武器'], ['B', '装备商店（阵亡等待时也能买）'],
  ] },
  { id: 'world', name: '🌆 城市交互', keys: [
    ['F', '交互：搜刮 / 上下车 / 终端 / 对话 / 拾取 / 刷门禁卡'], ['I', '战术背包（点物品使用）'], ['H', '快捷治疗（自动对症下药 / 满血修甲）'],
    ['Z', '快捷使用功能道具'], ['V', '搭建掩体 / 阵地工事（空地）'], ['T', '搭建模式：切换阵型预设（单件 / 一字 / L 形 / 弧形）'], ['J', 'CT 呼叫警员跟班'],
  ] },
  { id: 'ui', name: '🖥 界面与系统', keys: [
    ['Tab', '计分板'], ['Enter', '聊天'], ['F1', '按键指南（本面板 · 可搜索）'], ['F9', '网络诊断面板'], ['F10', '渲染 / 统一引擎诊断面板'],
    ['F5 / F8', '快速存档 / 快速读取'], ['Esc', '释放鼠标 / 关闭面板 / 暂停'],
  ] },
  { id: 'veh', name: '🚗 载具', keys: [
    ['W / S', '电子油门 / 刹车与倒车'], ['A / D', '转向'], ['空格', '手刹'], ['Shift', '氮气加速（直升机：涡增加力）'], ['C', '直升机下降'], ['F', '上车 / 下车'],
  ] },
];

const HEAL_IDS = ['medkit', 'bandage', 'antidote', 'sandwich', 'painkiller', 'coffee', 'energy_drink', 'adrenaline'];
export const RIBBON_KEYS = [
  { id: 'Tab', k: 'Tab', t: '计分板' }, { id: 'B', k: 'B', t: '商店' }, { id: 'I', k: 'I', t: '背包' },
  { id: 'H', k: 'H', t: '治疗' }, { id: 'F', k: 'F', t: '交互' }, { id: 'V', k: 'V', t: '搭建' }, { id: 'F1', k: 'F1', t: '指南' },
];

function loadStore() {
  let o = {}; try { o = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { o = {}; }
  return Object.assign({}, UI_DEFAULTS, o);
}

export class UiHub {
  constructor(G) {
    this.G = G;
    this.store = loadStore();
    this.isOpen = false;
    this.onClose = null;
    this.stats = { opens: 0, searches: 0, keyCount: KEY_GROUPS.reduce((n, g) => n + g.keys.length, 0), zoom: 1, opens: 0 };
    this._t = 0; this._resizeT = 0;
    this._bindGlobalKeys();
    window.addEventListener('resize', () => this.applyLayout());
    this.applyAll();
  }

  opt(k) { return this.store[k] !== undefined ? this.store[k] : UI_DEFAULTS[k]; }
  setOpt(k, v) {
    this.store[k] = v;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.store)); } catch (e) {}
    this.applyAll();
  }
  reset() {
    this.store = Object.assign({}, UI_DEFAULTS);
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    this.applyAll(); this._syncSettings();
  }

  applyAll() {
    this.applyCrosshair();
    this.applyLayout();
    this._ensureRibbon();
    this._syncSettings();
  }

  /* ───────────── ③ 准星 2.0 ───────────── */
  applyCrosshair() {
    const ch = $('crosshair'); if (!ch) return;
    const st = this.opt('crossStyle'), col = CH_COLORS.find(c => c.id === this.opt('crossColor')) || CH_COLORS[0];
    ch.dataset.style = st;
    ch.classList.toggle('no-outline', !this.opt('crossOutline'));
    ch.style.setProperty('--ch-color', col.hex);
    const pv = $('uh-ch-preview'); if (pv) {
      pv.dataset.style = st; pv.style.setProperty('--ch-color', col.hex);
      pv.classList.toggle('no-outline', !this.opt('crossOutline'));
    }
  }

  /* ───────────── ② HUD 自适应缩放 + 紧凑布局 ───────────── */
  _calcZoom() {
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    const auto = Math.max(1, Math.min(1.15, Math.min(vw / 1440, vh / 810)));
    const mode = this.opt('hudScale');
    const mul = { auto: 1, s: 0.88, m: 1.0, l: 1.14 }[mode] || 1;
    return +Math.max(0.7, Math.min(1.34, (mode === 'auto' ? auto : 1) * mul)).toFixed(3);
  }
  applyLayout() {
    const hud = $('hud'); if (!hud) return;
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    const zoom = this._calcZoom();
    hud.style.setProperty('--uh-zoom', String(zoom));
    const compactAuto = vw < 1150 || vh < 660;
    const mode = this.opt('compact');
    const compact = mode === 'on' || (mode === 'auto' && compactAuto);
    hud.dataset.uhCompact = compact ? '1' : '0';
    this.stats.zoom = zoom; this.stats.compact = compact; this.stats.compactAuto = compactAuto;
  }

  /* ───────────── ① 按键指南面板 ───────────── */
  _ensureHelp() {
    if ($('uh-help')) return;
    const el = document.createElement('div');
    el.id = 'uh-help'; el.className = 'hidden'; el.setAttribute('role', 'dialog');
    el.innerHTML = `
      <div class="uhh-box">
        <div class="uhh-head">
          <div class="uhh-ttl"><span class="uhh-ico">⌨</span><div><b>按键指南 · 操作说明</b><em id="uhh-sub">v${UIHUB_VERSION} · 共 ${this.stats.keyCount} 项快捷键</em></div></div>
          <button type="button" class="uhh-x" id="uhh-close" title="关闭（Esc / F1）">✕</button>
        </div>
        <div class="uhh-search"><span class="uhh-si">🔍</span><input id="uh-search" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="搜索按键或功能（如：换弹 / 治疗 / F1 / 载具）…" /><span id="uh-count" class="uhh-cnt"></span></div>
        <div class="uhh-grid" id="uhh-grid"></div>
        <div class="uhh-foot"><span>提示：游戏内按 <kbd>F1</kbd> 随时开关本面板 · <kbd>Esc</kbd> 关闭 · 设置 → 操作与声音 可改准星样式 / HUD 缩放 / 快捷键条</span><span class="uhh-esc"><kbd>Esc</kbd> / <kbd>F1</kbd> 关闭</span></div>
      </div>`;
    (document.body).appendChild(el);
    const grid = el.querySelector('#uhh-grid');
    let html = '';
    for (const g of KEY_GROUPS) {
      html += `<section class="uhh-grp" data-grp="${g.id}"><h5>${g.name}</h5>`;
      for (const [k, d] of g.keys) {
        const txt = (k + ' ' + d).toLowerCase();
        html += `<div class="uhh-item" data-txt="${txt.replace(/"/g, '&quot;')}"><kbd>${k}</kbd><span>${d}</span></div>`;
      }
      html += '</section>';
    }
    grid.innerHTML = html;
    el.querySelector('#uhh-close').addEventListener('click', () => this.closeHelp());
    el.addEventListener('click', (e) => { if (e.target === el) this.closeHelp(); });
    const s = el.querySelector('#uh-search');
    s.addEventListener('input', () => this._filterHelp(s.value));
    this._filterHelp('');
  }
  _filterHelp(q) {
    const el = $('uh-help'); if (!el) return;
    const ql = String(q || '').trim().toLowerCase();
    let shown = 0;
    el.querySelectorAll('.uhh-grp').forEach(grp => {
      let vis = 0;
      grp.querySelectorAll('.uhh-item').forEach(it => {
        const hit = !ql || (it.dataset.txt || '').includes(ql);
        it.style.display = hit ? '' : 'none'; if (hit) vis++;
      });
      grp.style.display = vis ? '' : 'none';
      const n = grp.querySelector('.uhh-gc'); if (n) n.textContent = vis;
      shown += vis;
    });
    const cnt = $('uh-count'); if (cnt) cnt.textContent = ql ? `匹配 ${shown} / ${this.stats.keyCount} 项` : `共 ${this.stats.keyCount} 项`;
    this.stats.shown = shown;
  }
  openHelp() {
    if (this.isOpen) return;
    this._ensureHelp();
    const el = $('uh-help'); el.classList.remove('hidden');
    this.isOpen = true; this.stats.opens++;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    try { const s = $('uh-search'); if (s) { s.value = ''; this._filterHelp(''); } } catch (e) {}
    if (this.G.active && this.G.hud) { try { this.G.hud.chatOpen = false; } catch (e) {} }
  }
  closeHelp() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const el = $('uh-help'); if (el) el.classList.add('hidden');
    if (this.onClose) { try { this.onClose(); } catch (e) {} }
  }
  toggleHelp() { this.isOpen ? this.closeHelp() : this.openHelp(); }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F1') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (this.G && this.G.rumble) {}   // noop
        this.toggleHelp(); return;
      }
      if (!this.isOpen) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.closeHelp(); return; }
      // 面板打开时屏蔽游戏按键（搜索框里的输入照常）
      const tg = e.target;
      if (!(tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA'))) { e.stopImmediatePropagation(); }
    }, true);
  }

  /* ───────────── ④ 底部快捷按键条 ───────────── */
  _ensureRibbon() {
    if ($('uh-ribbon')) return;
    const hud = $('hud') || document.body;
    const el = document.createElement('div'); el.id = 'uh-ribbon'; el.className = 'hidden';
    el.innerHTML = RIBBON_KEYS.map(k => `<span class="uh-chip" data-k="${k.id}"><kbd>${k.k}</kbd>${k.t}<i class="uh-n"></i></span>`).join('');
    hud.appendChild(el);
  }
  _updateRibbon() {
    const G = this.G, el = $('uh-ribbon'); if (!el) return;
    const inGame = !!(G.active && G.hud && !G.spec && !G.menuOpen);
    const blocked = !G.active || this.isOpen || (G.hud && (G.hud.buyOpen || G.hud.chatOpen)) || (G.items && G.items.anyOpen())
      || (G.trade && G.trade.isOpen) || (G.npcinteract && G.npcinteract.isOpen) || (G.civic && G.civic.isOpen) || (G.zonebld && G.zonebld.isOpen)
      || (G.terror && G.terror.isOpen) || (G.copbuddy && G.copbuddy.isOpen) || (G.vehicles && G.vehicles.active);
    const p = G.player;
    const dead = p && !p.alive;
    const show = !!this.opt('ribbon') && inGame && !blocked && !dead;
    el.classList.toggle('hidden', !show);
    if (!show) return;
    // H 芯片：低血量 + 有治疗物品 → 脉动提示，并显示可用数量
    let healN = 0;
    try { if (G.items && G.items.inv) for (const id of HEAL_IDS) healN += G.items.inv.count(id) || 0; } catch (e) {}
    const hChip = el.querySelector('[data-k="H"]');
    if (hChip) {
      hChip.classList.toggle('alert', !!(p && p.alive && p.hp <= 35 && healN > 0));
      hChip.classList.toggle('dim', healN <= 0);
      const n = hChip.querySelector('.uh-n'); if (n) n.textContent = healN > 0 ? '×' + healN : '';
    }
    // F 芯片：屏幕下方有交互提示时高亮
    const ip = $('interact-prompt'); const fOn = !!(ip && !ip.classList.contains('hidden'));
    const fChip = el.querySelector('[data-k="F"]'); if (fChip) fChip.classList.toggle('alert', fOn);
    // V 芯片：搭建模式中高亮
    const vChip = el.querySelector('[data-k="V"]'); if (vChip) vChip.classList.toggle('on', !!(G.build && G.build.active));
    // B 芯片：商店可买（准备阶段或阵亡）高亮
    const bChip = el.querySelector('[data-k="B"]'); if (bChip) bChip.classList.toggle('on', !!(G.hud && G.hud.canBuyNow && G.hud.canBuyNow()));
  }

  _syncSettings() {
    const el = $('uh-settings'); if (!el) return;
    el.querySelectorAll('[data-chs]').forEach(b => b.classList.toggle('on', b.dataset.chs === this.opt('crossStyle')));
    el.querySelectorAll('[data-chc]').forEach(b => b.classList.toggle('on', b.dataset.chc === this.opt('crossColor')));
    el.querySelectorAll('[data-uhs]').forEach(b => b.classList.toggle('on', b.dataset.uhs === this.opt('hudScale')));
    el.querySelectorAll('[data-uhc]').forEach(b => b.classList.toggle('on', b.dataset.uhc === this.opt('compact')));
    const map = { 'uh-outline': 'crossOutline', 'uh-ribbon-on': 'ribbon', 'uh-autoreload': 'autoReload', 'uh-autoswitch': 'autoSwitch', 'uh-dmgnums': 'dmgNumbers' };
    for (const id in map) { const c = $(id); if (c) c.checked = !!this.opt(map[id]); }
    this.applyCrosshair();
  }

  /* 挂到 设置 → 操作与声音 页签底部 */
  mountSettings(pane) {
    if (!pane || $('uh-settings')) return;
    const box = document.createElement('div'); box.id = 'uh-settings'; box.className = 'uh-set';
    box.innerHTML = `
      <h4>🧭 操作界面 2.0</h4>
      <div class="uh-row"><span class="uh-lbl">准星样式</span><div class="uh-opts">${CH_STYLES.map(s => `<button type="button" data-chs="${s.id}">${s.name}</button>`).join('')}</div>
        <div class="uh-ch-pv" id="uh-ch-preview" data-style="cross"><i class="ch ch-t"></i><i class="ch ch-b"></i><i class="ch ch-l"></i><i class="ch ch-r"></i><i class="ch-dot"></i></div></div>
      <div class="uh-row"><span class="uh-lbl">准星颜色</span><div class="uh-opts uh-colors">${CH_COLORS.map(c => `<button type="button" data-chc="${c.id}" title="${c.name}" style="--sw:${c.hex}"><i></i>${c.name}</button>`).join('')}</div></div>
      <label class="st-check"><input type="checkbox" id="uh-outline" /> <span><b>准星描边</b>（黑色投影描边，亮背景也看得清）</span></label>
      <div class="uh-row"><span class="uh-lbl">HUD 缩放</span><div class="uh-opts">${HUD_SCALES.map(s => `<button type="button" data-uhs="${s[0]}">${s[1]}</button>`).join('')}</div></div>
      <div class="uh-row"><span class="uh-lbl">布局档位</span><div class="uh-opts">${COMPACT_MODES.map(s => `<button type="button" data-uhc="${s[0]}">${s[1]}</button>`).join('')}</div></div>
      <label class="st-check"><input type="checkbox" id="uh-ribbon-on" /> <span><b>底部快捷按键条</b>（Tab 计分板 · B 商店 · I 背包 · H 治疗 · F 交互 · V 搭建 · F1 指南；低血量 / 可交互时自动高亮）</span></label>
      <label class="st-check"><input type="checkbox" id="uh-autoreload" /> <span><b>空仓自动换弹</b>（弹匣打空后自动装填，不用再按 R；换弹中 / 切枪中不触发）</span></label>
      <label class="st-check"><input type="checkbox" id="uh-autoswitch" /> <span><b>弹药耗尽自动切副武器</b>（主武器弹匣与备弹都打光时自动切手枪）</span></label>
      <label class="st-check"><input type="checkbox" id="uh-dmgnums" /> <span><b>命中伤害数字</b>（打中敌人时在命中点飘出伤害数字，爆头放大标黄）</span></label>
      <div class="uh-btns"><button type="button" id="uh-open-help" class="btn small ghost">⌨ 打开全屏按键指南（F1）</button><button type="button" id="uh-reset" class="btn small ghost">↺ 界面设置恢复默认</button></div>`;
    pane.appendChild(box);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.chs) this.setOpt('crossStyle', b.dataset.chs);
      else if (b.dataset.chc) this.setOpt('crossColor', b.dataset.chc);
      else if (b.dataset.uhs) this.setOpt('hudScale', b.dataset.uhs);
      else if (b.dataset.uhc) this.setOpt('compact', b.dataset.uhc);
      else if (b.id === 'uh-open-help') { this.openHelp(); }
      else if (b.id === 'uh-reset') this.reset();
    });
    box.addEventListener('change', (e) => {
      const id = e.target && e.target.id; if (!id) return;
      const map = { 'uh-outline': 'crossOutline', 'uh-ribbon-on': 'ribbon', 'uh-autoreload': 'autoReload', 'uh-autoswitch': 'autoSwitch', 'uh-dmgnums': 'dmgNumbers' };
      if (map[id]) this.setOpt(map[id], !!e.target.checked);
    });
    this._syncSettings();
    this.applyAll();
  }

  update(dt, t) {
    this._t += dt || 0.016;
    if (this._t < 0.18) return;
    this._t = 0;
    try { this._updateRibbon(); } catch (e) {}
  }

  info() {
    return {
      version: UIHUB_VERSION, open: this.isOpen, keyCount: this.stats.keyCount, shown: this.stats.shown,
      opens: this.stats.opens, zoom: this.stats.zoom, compact: !!this.stats.compact,
      cross: { style: this.opt('crossStyle'), color: this.opt('crossColor'), outline: !!this.opt('crossOutline') },
      hudScale: this.opt('hudScale'), compactMode: this.opt('compact'), ribbon: !!this.opt('ribbon'),
      autoReload: !!this.opt('autoReload'), autoSwitch: !!this.opt('autoSwitch'), dmgNumbers: !!this.opt('dmgNumbers'),
    };
  }
  text() { return '界面 ' + UIHUB_VERSION + '：准星 ' + this.opt('crossStyle') + ' · HUD 缩放 ' + this.stats.zoom + '×' + (this.stats.compact ? ' · 紧凑' : '') + (this.isOpen ? ' · 按键指南开' : ''); }
}

export default UiHub;
