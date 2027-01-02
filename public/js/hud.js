// HUD：血量护甲金钱 / 弹药与投掷物 / 动扩散准星 / 命中标记 / 受击方向 / 闪光 / 狙击镜 / 雷达 / 计分板 / 购买菜单 / 聊天 / 击杀播报
import { WEAPONS, BUY_CATEGORIES, ARMOR_ITEMS, NADE_ORDER } from './weapons.js';
import { ROLES, DEFAULT_ROLE } from './roles.js';
import { CHARM_MAP, CHARM_SLOT_LABELS, MAX_CHARMS } from './charms.js';   // v3.5：徽章系统（技能即徽章）· v4.7：2 槽 2 键
import { STATUS, DEBUFF_IDS } from './status.js';   // v4.0：状态系统（运动 / 画面 / 持续伤害）

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const NADE_LABEL = { he: 'HE', frag: '破片', flash: '闪光', stun: '震撼', smoke: '烟雾', molotov: '燃烧瓶', incendiary: '燃烧弹', decoy: '诱饵', gas: '毒气', cryo: '冰霜' };

export class Hud {
  constructor(player, remote, map, effects, sfx) {
    this.police = null;   // v1.4：main.js 注入（雷达显示警车 / 警员）
    this.player = player; this.remote = remote; this.map = map; this.effects = effects; this.sfx = sfx;
    this.root = $('hud');
    this.el = {
      hp: $('hp'), armor: $('armor'), helmet: $('helmet'), money: $('money'),
      weaponName: $('weapon-name'), ammo: $('ammo'), ammoMag: $('ammo-mag'), ammoReserve: $('ammo-reserve'), grenadeRow: $('grenade-row'),
      crosshair: $('crosshair'), hitmarker: $('hitmarker'), dmgInd: $('dmg-ind'),
      scope: $('scope-overlay'), scopeInfo: $('scope-info'),
      vignetteHurt: $('vignette-hurt'), vignetteDead: $('vignette-dead'), flash: $('flash-overlay'), blood: $('blood-screen'),
      // v4.0：状态画面层 + 状态栏
      statusBar: $('status-bar'),
      fx_bleed: $('fx-bleed'), fx_burn: $('fx-burn'), fx_frost: $('fx-frost'), fx_poison: $('fx-poison'), fx_choke: $('fx-choke'),
      fx_concuss: $('fx-concuss'), fx_stun: $('fx-stun'), fx_knockdown: $('fx-knockdown'), fx_adrenaline: $('fx-adrenaline'), fx_regen: $('fx-regen'), fx_aegis: $('fx-aegis'),
      fx_withdraw: $('fx-withdraw'), fx_nausea: $('fx-nausea'), fx_high: $('fx-high'),   // v4.23：戒断 / 恶心 / 毒品上头
      killfeed: $('killfeed'), notify: $('notify-list'), chatLog: $('chat-log'), chatWrap: $('chat-input-wrap'), chatInput: $('chat-input'),
      hint: $('hint-bar'), banner: $('banner'), bannerMain: $('banner-main'), bannerSub: $('banner-sub'),
      death: $('death-screen'), deathInfo: $('death-info'), deathRespawn: $('death-respawn'),
      scoreboard: $('scoreboard'), sbT: $('sb-t'), sbCt: $('sb-ct'), sbRoom: $('sb-room'),
      buy: $('buy-menu'), buyBody: $('buy-body'), buyMoney: $('buy-money'),
      phase: $('round-phase'), timer: $('timer'), roundNo: $('round-no'), scoreT: $('score-t-v'), scoreCt: $('score-ct-v'),
      radar: $('radar'),
      locBar: $('loc-bar'),   // v4.60：雷达下方位置路名条
      // v1.9：职业技能面板
      skillBox: $('skill-hud'), skillRole: $('skill-role'), skillName: $('skill-name'), skillState: $('skill-state'), skillBar: $('skill-bar'),
      // v3.1：功能道具 —— 猎犬指南针罗盘条
      compass: $('compass-bar'), compassArrow: $('cb-arrow'), compassName: $('cb-name'), compassDist: $('cb-dist'), compassTime: $('cb-time'), compassFill: $('cb-fill'),
      funcStatus: $('func-status'),
      // v3.5：徽章系统 —— HUD 徽章栏（v4.7：2 槽 · 槽1=G / 槽2=T）+ 蓄力条
      charmHud: $('charm-hud'), chSlots: $('ch-slots'), chCount: $('ch-count'), chStatus: $('ch-status'),
      chargeBox: $('charge-box'), cgName: $('cg-name'), cgPct: $('cg-pct'), cgFill: $('cg-fill'),
      // v3.7：操作进度条（安放 / 拆除 C4）+ C4 状态条
      actionBox: $('action-bar'), actionLabel: $('action-label'), actionFill: $('action-fill'),
      c4Hud: $('c4-hud'), c4Title: $('c4-title'), c4Time: $('c4-time'), c4Sub: $('c4-sub'), c4Fill: $('c4-fill'),
    };
    this.c4Pos = null; this.c4Blink = 0;
    this._chSig = ''; this._chT = 0;
    this.radarCtx = this.el.radar.getContext('2d');
    this.cw = this.el.radar.width; this.ch = this.el.radar.height;

    this.myId = ''; this.myTeam = 'T'; this.roomId = '';
    this.roster = [];
    this.buyOpen = false; this.sbOpen = false; this.chatOpen = false;
    this.flashT = 0; this.flashMax = 1;
    this.hurtT = 0; this.hurtOp = 0;
    this.hitTimer = 0; this.bannerTimer = 0; this.hintTimer = 0;
    this.radarT = 0; this.buyRefreshT = 0;
    this.lastPhase = ''; this.lastRound = -1;
    this.visibleEnemies = new Set(); this.losT = 0;
    this.currentDef = WEAPONS.glock;
    this.notices = [];
    this.onChatSend = null; this.onBuy = null; this.onBuyToggle = null; this.canBuyNow = () => true;
    // v1.2：商店新增「物品道具 / 回收出售」标签页（回调由 main 注入 ItemSystem）
    this.buyTab = 'weapons';
    this.onBuyItem = null; this.onSell = null; this.canBuyItem = null; this.renderShopItems = null; this.renderShopSell = null;

    this._buildBuyMenu();
    this._bind();
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  /* ------------------------------ 基础显示 ------------------------------ */

  setWeapon(def, mag, reserve) {
    this.currentDef = def;
    this.el.weaponName.textContent = def.cn + (def.team ? ` · 仅${def.team}` : '');
    const hasAmmo = def.mag > 0;
    this.el.ammoMag.textContent = hasAmmo ? mag : '—';
    this.el.ammoReserve.textContent = hasAmmo ? reserve : '';
    this.el.ammo.classList.toggle('low', hasAmmo && mag > 0 && mag <= Math.ceil(def.mag * 0.25));
    this.el.ammo.classList.toggle('empty', hasAmmo && mag === 0);
  }

  setVital(hp, armor, helmet) {
    this.el.hp.textContent = Math.max(0, Math.round(hp));
    this.el.hp.parentElement.classList.toggle('low', hp <= 25);
    this.el.armor.textContent = Math.max(0, Math.round(armor));
    this.el.helmet.classList.toggle('hidden', !helmet);
  }

  setMoney(v) {
    this.el.money.textContent = '$' + v;
    this.el.buyMoney.textContent = '$' + v;
    this.refreshBuyMenu();
  }

  setGrenades(g, current) {
    const row = this.el.grenadeRow;
    row.innerHTML = '';
    for (const k of NADE_ORDER) {
      if (!g[k]) continue;
      const d = document.createElement('span');
      d.className = 'gd' + (current === 'nade:' + k ? ' on' : '');
      d.textContent = `${NADE_LABEL[k]}×${g[k]}`;
      row.appendChild(d);
    }
  }

  // v3.7：屏幕下方操作进度条（C4 安放 / 拆除）；label 传 null 隐藏
  setAction(label, pct = 0, color = '#3ee6ff') {
    const box = this.el.actionBox; if (!box) return;
    if (!label) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    this.el.actionLabel.textContent = label;
    this.el.actionFill.style.width = Math.max(0, Math.min(1, pct || 0)) * 100 + '%';
    this.el.actionFill.style.background = color;
    this.el.actionFill.style.boxShadow = `0 0 12px ${color}`;
  }

  // v3.7：C4 状态条（顶部）—— info 传 null 隐藏
  setC4(info) {
    const box = this.el.c4Hud; if (!box) return;
    if (!info) { box.classList.add('hidden'); if (this.c4Pos) this.c4Pos = null; return; }
    box.classList.remove('hidden');
    box.className = 'c4-state ' + (info.state || '');
    this.el.c4Title.textContent = info.title || '';
    this.el.c4Time.textContent = info.time || '';
    this.el.c4Sub.textContent = info.sub || '';
    this.el.c4Fill.style.width = Math.round(Math.max(0, Math.min(1, info.pct || 0)) * 100) + '%';
  }

  setScope(level, def) {
    this.el.scope.classList.toggle('hidden', !level);
    this.el.crosshair.classList.toggle('off', !!level);
    if (level && def && def.scope) this.el.scopeInfo.textContent = `${def.name} · ${def.scope[level - 1]}×`;
  }

  setCrosshair(spreadDeg, scoped, def) {
    if (!scoped) this.el.crosshair.style.setProperty('--gap', clamp(4 + spreadDeg * 11, 4, 90).toFixed(1) + 'px');
  }

  hitMarker(hs, kill) {
    const hm = this.el.hitmarker;
    hm.classList.remove('hs', 'kill');
    if (hs) hm.classList.add('hs');
    hm.classList.add('on');
    if (kill) { hm.style.transform = 'scale(1.35)'; setTimeout(() => { hm.style.transform = ''; }, 120); }
    this.hitTimer = 0.16;
  }

  notify(text, cls = '') {
    const d = document.createElement('div');
    d.className = 'notice ' + cls; d.textContent = text;
    this.el.notify.appendChild(d);
    this.notices.push({ el: d, t: 2.8 });
    if (this.el.notify.children.length > 5) this.el.notify.firstChild.remove();
  }

  setHint(text, dur = 3) {
    this.el.hint.textContent = text; this.el.hint.classList.add('on'); this.hintTimer = dur;
  }

  banner(main, sub, cls = '', dur = 2.2) {
    this.el.bannerMain.textContent = main;
    this.el.bannerSub.textContent = sub || '';
    this.el.banner.className = cls;
    this.el.banner.classList.remove('hidden');
    this.bannerTimer = dur;
  }

  /* ------------------------------ 受击 / 闪光 / 阵亡 ------------------------------ */

  hurt(dmg, fromX, fromZ, isHead) {
    this.hurtT = 1; this.hurtOp = clamp(0.35 + dmg / 55, 0.35, 0.95);
    if (fromX !== undefined && fromX !== null) {
      const dx = fromX - this.player.pos.x, dz = fromZ - this.player.pos.z;
      let deg = (this.player.yaw + Math.PI - Math.atan2(dx, dz)) * 180 / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      this.el.dmgInd.style.transform = `rotate(${deg.toFixed(0)}deg)`;
      this.el.dmgInd.style.opacity = '1';
    }
    this.el.vignetteHurt.style.opacity = this.hurtOp;
  }

  /* v3.9：人物疼痛 —— 屏幕血迹喷溅 / 濒死心跳血脉冲 / 重生清血 */
  bloodHit(k = 0.6) {
    this.bloodT = Math.max(this.bloodT || 0, 1.2); this.bloodHold = 0.55; this.bloodOp = Math.max(this.bloodOp || 0, clamp(k, 0, 1));
    if (this.el.blood) {
      this.el.blood.style.opacity = String(clamp(0.25 + this.bloodOp * 0.75, 0, 1));
      this.el.blood.style.transform = `scale(${(1 + Math.random() * 0.05).toFixed(3)}) rotate(${((Math.random() - 0.5) * 4).toFixed(1)}deg)`;
    }
  }
  bloodPulse() {
    this.bloodT = Math.max(this.bloodT || 0, 0.65); this.bloodHold = Math.max(this.bloodHold || 0, 0.12); this.bloodOp = Math.max(this.bloodOp || 0, 0.42);
  }
  clearBlood() { this.bloodT = 0; this.bloodHold = 0; this.bloodOp = 0; if (this.el.blood) { this.el.blood.style.opacity = '0'; this.el.blood.style.transform = 'none'; } }

  flash(dur) {
    this.flashT = Math.max(this.flashT, dur); this.flashMax = Math.max(this.flashMax, dur);
  }

  /* ══════════════ v4.0：状态画面 —— 屏幕遮罩 + canvas 滤镜 + 顶部状态栏 ══════════════ */
  statusPulse(kind) { this.stPulse = 1; }
  _updateStatusFx(dt, time) {
    const p = this.player; if (!p) return;
    if (this.stPulse > 0) this.stPulse = Math.max(0, this.stPulse - dt * 3);
    this.stFxT = (this.stFxT || 0) - dt;
    if (this.stFxT > 0) return;
    this.stFxT = 0.055;                                  // ~18Hz 刷新，足够顺滑又省性能
    const list = p.getActiveStatuses ? p.getActiveStatuses() : [];
    const has = {}; for (const s of list) has[s.id] = s;
    // v4.38：断肢 / 重伤状态（常驻显示，直到重生）—— 与功能效果一一对应
    const _wnd = p.wounds || {}, _sev = p.severedLocal || {};
    const _limbDefs = [
      ['armL', '左臂', '💪', '托枪手：换弹 ×1.55 · 后坐力 +35% · 扩散 +30% · 无法开镜', '托枪手断了：换弹 ×1.55 · 后坐力 +35% · 扩散 +30% · 无法开镜'],
      ['armR', '右臂', '💪', '持枪手：换弹 ×1.85 · 后坐力 +55% · 扩散 +45% · 无法开镜 · 长枪射速 -15%', '持枪手断了：换弹 ×1.85 · 后坐力 +55% · 扩散 +45% · 无法开镜 · 长枪射速 -15%'],
      ['legL', '左腿', '🦵', '不能跳 / 冲刺 / 二段跳 · 移速 42% · 走路瘸行', '左腿断了：不能跳 / 冲刺 / 二段跳 · 移速 42% · 跛行'],
      ['legR', '右腿', '🦵', '不能跳 / 冲刺 / 二段跳 · 移速 42% · 走路瘸行', '右腿断了：不能跳 / 冲刺 / 二段跳 · 移速 42% · 跛行'],
    ];
    const _limbChips = [];
    let _limbSig = '';
    const _bothLegs = !!(_sev.legL && _sev.legR);
    for (const [k, nm, ico, hurtTip, sevTip] of _limbDefs) {
      if (!_wnd[k]) continue;
      const sv = !!_sev[k];
      _limbSig += k + (sv ? 'S' : 'W') + '|';
      const label = (sv ? '断' : '伤') + nm + (k === 'legL' && _bothLegs ? '·爬行' : '');
      const tip = sv ? sevTip : nm + '受伤：' + (k[0] === 'a' ? '后坐力 +30% · 扩散 +22%' : '移速 -20% · 跛行');
      _limbChips.push(`<div class="st-chip limb ${sv ? 'sev' : 'hurt'}" title="${tip}"><span class="st-ico">${ico}</span><span class="st-name">${label}</span><span class="st-t">${sv ? '断' : '伤'}</span></div>`);
    }
    if (_limbChips.length) _limbSig = '+' + _limbSig;
    const a = (id) => { const s = has[id]; return s ? Math.min(1, s.t / Math.max(0.5, s.max || 1)) : 0; };
    const t = performance.now() / 1000;
    const set = (id, k) => { const e = this.el['fx_' + id]; if (e) { const v = Math.max(0, Math.min(1, k)); e.style.opacity = v.toFixed(3); } };
    set('bleed', a('bleed') * 0.55 + Math.min(0.6, (this.bloodOp || 0) * 0.5));
    set('burn', a('burn') * (0.52 + 0.22 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23)));
    set('frost', a('frost') * 0.9);
    set('poison', a('poison') * (0.68 + 0.12 * Math.sin(t * 1.8)));
    set('choke', a('choked') * (0.62 + 0.14 * Math.sin(t * 6.5)));
    set('concuss', a('concuss') * 0.85);
    set('stun', a('stun') * (0.42 + 0.22 * Math.sin(t * 9.3)));
    set('knockdown', (p.kdK || 0) * 0.88);
    set('adrenaline', a('adrenaline') * (0.48 + 0.14 * Math.sin(t * 3.2)));
    set('regen', a('regen') * (0.42 + 0.14 * Math.sin(t * 2.6)));
    set('aegis', p.guardT > 0 ? 0.55 + 0.2 * Math.sin(t * 4.2) : 0);
    // v4.23：毒品 —— 戒断（紫边翻涌）/ 恶心（黄绿边）/ 上头（青粉速度边）
    set('withdraw', a('withdraw') * (0.66 + 0.16 * Math.sin(t * 2.7) + 0.08 * Math.sin(t * 6.1)));
    set('nausea', Math.max(a('nausea'), a('withdraw') * 0.8) * (0.50 + 0.18 * Math.sin(t * 4.3)));
    set('high', Math.max(a('high_coke'), a('high_meth'), a('high_heroin')) * (0.42 + 0.14 * Math.sin(t * 5.5)));
    // canvas 滤镜（模糊 / 去饱和 / 增艳）
    const cv = document.getElementById('game');
    if (cv) {
      const f = [];
      const blur = Math.max(a('concuss') * 2.2, a('knockdown') * 2.4, a('poison') * 0.9, a('stun') * 0.7, a('choked') * 1.0, a('withdraw') * 2.6, a('nausea') * 0.8, (this.bloodOp || 0) > 0.55 ? 0.6 : 0);
      if (blur > 0.06) f.push(`blur(${blur.toFixed(2)}px)`);
      if (a('concuss') > 0.02) f.push(`grayscale(${(a('concuss') * 0.42).toFixed(2)})`);
      if (a('frost') > 0.02) f.push(`brightness(${(1 + a('frost') * 0.12).toFixed(2)}) contrast(${(1 + a('frost') * 0.10).toFixed(2)})`);
      if (a('adrenaline') > 0.02) f.push(`saturate(${(1 + a('adrenaline') * 0.45).toFixed(2)}) contrast(${(1 + a('adrenaline') * 0.08).toFixed(2)})`);
      if (a('burn') > 0.02) f.push(`saturate(${(1 + a('burn') * 0.35).toFixed(2)})`);
      if (a('knockdown') > 0.02) f.push(`sepia(${(a('knockdown') * 0.22).toFixed(2)})`);
      if (a('poison') > 0.02) f.push(`hue-rotate(${(a('poison') * -12).toFixed(1)}deg)`);
      if (a('withdraw') > 0.02) f.push(`hue-rotate(${(a('withdraw') * 28).toFixed(1)}deg) saturate(${(1 - a('withdraw') * 0.3).toFixed(2)})`);
      if (a('nausea') > 0.02) f.push(`hue-rotate(${(a('nausea') * -18).toFixed(1)}deg) contrast(${(1 + a('nausea') * 0.08).toFixed(2)})`);
      if (Math.max(a('high_coke'), a('high_meth'), a('high_heroin')) > 0.02) f.push(`saturate(${(1 + Math.max(a('high_coke'), a('high_meth'), a('high_heroin')) * 0.35).toFixed(2)})`);
      if ((this.bloodOp || 0) > 0.25 && !has.bleed) f.push(`saturate(${(1 - Math.min(0.3, this.bloodOp * 0.28)).toFixed(2)})`);
      const fs = f.join(' ');
      if (fs !== (this._stFilter || '')) { cv.style.filter = fs; this._stFilter = fs; }
    }
    // 顶部状态栏 chips（签名变化才重建 DOM）
    const bar = this.el.statusBar;
    if (bar) {
      const sig = list.map(s => s.id + ':' + Math.ceil(s.t)).join('|') + _limbSig;
      if (sig !== (this._stSig || '')) {
        this._stSig = sig;
        bar.innerHTML = _limbChips.join('') + list.map(s => {
          const d = s.def || STATUS[s.id] || { name: s.id, ico: '●', desc: '', buff: false };
          const left = Math.max(0, s.t);
          const pct = Math.max(0, Math.min(100, left / Math.max(0.1, s.max || 1) * 100)).toFixed(0);
          return `<div class="st-chip ${d.buff ? 'buff' : 'debuff'}" title="${d.name}：${d.desc || ''}"><span class="st-ico">${d.ico || '●'}</span><span class="st-name">${d.name}</span><span class="st-t">${left < 10 ? left.toFixed(1) : Math.ceil(left)}s</span><i class="st-prog" style="width:${pct}%"></i></div>`;
        }).join('');
      }
    }
  }

  showDeath(killerName, weaponName, hs, respawnIn) {
    this.el.death.classList.remove('hidden');
    this.el.deathInfo.textContent = killerName ? `被 ${killerName} 用 ${weaponName} 击杀${hs ? '（爆头）' : ''}` : '你已阵亡';
    this.el.vignetteDead.style.opacity = '1';
    this.setRespawn(respawnIn);
    if (respawnIn === undefined) this.closeBuy();       // v2.3：联机阵亡 30 秒后重生，死亡期间可以按 B 购物 → 不关商店
  }
  // v2.3：阵亡界面上的重生倒计时
  setRespawn(sec, lives) {
    if (!this.el.deathRespawn) return;
    if (sec === undefined || sec === null) { this.el.deathRespawn.textContent = ''; return; }
    if (sec > 0) this.el.deathRespawn.textContent = `⏱ ${sec} 秒后在出生点重生` + (lives !== undefined ? ` · 剩余 ${lives} 条命` : '');
    else this.el.deathRespawn.textContent = lives === 0 ? '本局命数已耗尽 · 等待队友打完这一局' : '';
  }
  hideDeath() {
    this.el.death.classList.add('hidden');
    this.el.vignetteDead.style.opacity = '0';
  }

  killfeed(killerName, victimName, weaponName, hs, mine) {
    const row = document.createElement('div');
    row.className = 'kf' + (mine ? ' mine' : '');
    row.innerHTML = `<span class="k">${esc(killerName)}</span><span class="w">${esc(weaponName)}</span>${hs ? '<span class="hs">爆头</span>' : ''}<span class="v">${esc(victimName)}</span>`;
    this.el.killfeed.appendChild(row);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.firstChild.remove();
    setTimeout(() => { row.style.transition = 'opacity .4s'; row.style.opacity = '0'; setTimeout(() => row.remove(), 420); }, 4600);
  }

  addChat(name, text, cls = '') {
    const d = document.createElement('div');
    d.className = 'chat-line ' + cls;
    d.innerHTML = name ? `<b>${esc(name)}</b>${esc(text)}` : esc(text);
    this.el.chatLog.appendChild(d);
    while (this.el.chatLog.children.length > 7) this.el.chatLog.firstChild.remove();
    setTimeout(() => { d.style.transition = 'opacity .8s'; d.style.opacity = '0'; setTimeout(() => d.remove(), 820); }, 12000);
  }

  /* ------------------------------ 回合状态 ------------------------------ */

  handleRound(r) {
    this.el.scoreT.textContent = r.score ? r.score.T : 0;
    this.el.scoreCt.textContent = r.score ? r.score.CT : 0;
    if (r.round !== undefined) { this.lastRoundShown = r.round; this.el.roundNo.textContent = `第 ${r.round} 回合`; }
    const t = Math.max(0, Math.ceil(r.timer || 0));
    if (r.phase === 'live' && r.lives) {                // v2.3：局内显示双方剩余总命数（每人 5 条命，全队死光判负）
      this.el.timer.textContent = `T ${r.lives.T} 命 · ${r.lives.CT} 命 CT`;
      this.el.timer.classList.remove('low');
    } else {
      this.el.timer.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      this.el.timer.classList.toggle('low', r.phase === 'live' && t <= 10);
    }
    // v2.6：按玩法模式显示阶段名 / 计时区（寻墓：双方圣物数；阵地战：双方指挥所耐久）
    const md = r.mode || 'classic';
    const mdName = md === 'tomb' ? '寻墓' : md === 'trench' ? '阵地战' : '团战';
    const label = r.phase === 'freeze' ? '准备阶段' : r.phase === 'live' ? `${mdName} · 战斗中` : r.phase === 'end' ? `${mdName} · 结算` : '等待中';
    this.el.phase.textContent = label;
    if (md === 'tomb' && r.tomb && r.phase !== 'end') {
      this.el.timer.textContent = `T 🏺${r.tomb.score.T}/${r.tomb.need} · 🏺${r.tomb.score.CT}/${r.tomb.need} CT`;
    } else if (md === 'trench' && r.trench && r.phase !== 'end') {
      const fs = r.trench.flagScore || { T: 0, CT: 0 }, fn = r.trench.flagNeed || 3;
      this.el.timer.textContent = `T 🏁${fs.T}/${fn} 🏛${Math.round((r.trench.hq.T / (r.trench.hqMax || 4000)) * 100)}% · 🏁${fs.CT}/${fn} 🏛${Math.round((r.trench.hq.CT / (r.trench.hqMax || 4000)) * 100)}% CT`;   // v4.65：夺旗比分 + 指挥所耐久
      this.el.timer.classList.add('trench-timer');
    }
    if (md !== 'trench') this.el.timer.classList.remove('trench-timer');
    if (r.lives) this.lives = r.lives;

    if (r.phase !== this.lastPhase || r.round !== this.lastRound) {
      const prev = this.lastPhase;
      this.lastPhase = r.phase; this.lastRound = r.round;
      const liveSub = md === 'tomb' ? '⚰ 寻墓模式 · 下到地下 B4 远古遗迹抢圣物 → 送回中央祭坛 · 先交 5 件（或打光对方命数）获胜'
        : md === 'trench' ? '🛡 阵地战 · 夺旗战场：深入敌方阵地按 F 夺旗 → 带回己方指挥所 8m 交付 · 先夺 3 分获胜 · 拆敌方指挥所移除旗杆护盾'
        : '每人 5 条命 · 阵亡 30 秒后在出生点重生 · 全队命数耗尽才算输';
      const winSub = md === 'tomb' ? '圣物交付达标 / 对方命数耗尽 · 5 秒后开下一局'
        : md === 'trench' ? '夺旗 3 分达成 / 对方命数耗尽 · 5 秒后开下一局'
        : '对方全队命数耗尽 · 5 秒后开下一局';
      if (r.phase === 'freeze') {
        this.banner(`第 ${r.round} 局 · ${mdName}`, '准备阶段 · 按 B 购买装备', '', 2.4);
        this.sfx.play('beep', { vol: 0.6 });
      } else if (r.phase === 'live') {
        this.banner(`第 ${r.round} 局 · ${md === 'classic' ? '战斗开始！' : mdName + '开始！'}`, liveSub, '', 2.6);
        this.sfx.play('go', { vol: 0.7 });
      } else if (r.phase === 'end') {
        if (r.lastWin === 'T') this.banner('恐怖分子胜利', winSub, 't', 3.6);
        else if (r.lastWin === 'CT') this.banner('反恐精英胜利', winSub, 'ct', 3.6);
        else this.banner('平局', '双方同时团灭', '', 3.2);
        if (r.lastWin === 'T' || r.lastWin === 'CT') this.sfx.play(r.lastWin === this.myTeam ? 'win' : 'lose', { vol: 0.7 });
        this.closeBuy();
      }
      void prev;
    }
  }

  roundReward(win, reward, streak) {
    this.notify(`${win ? '回合胜利' : '回合失败'} 奖励 +$${reward}${streak > 1 ? `（连败补偿 ×${streak}）` : ''}`, win ? 'kill' : 'warn');
  }

  /* ------------------------------ 计分板 ------------------------------ */

  setRoster(list) {
    this.roster = list || [];
    if (this.sbOpen) this.renderScoreboard();
  }

  toggleScoreboard(show) {
    this.sbOpen = show;
    this.el.scoreboard.classList.toggle('hidden', !show);
    if (show) this.renderScoreboard();
  }

  renderScoreboard() {
    const build = (team, table) => {
      const rows = this.roster.filter(p => p.team === team).sort((a, b) => b.score - a.score || b.kills - a.kills);
      const rn = (p) => { const r = ROLES[p.role] || ROLES[DEFAULT_ROLE]; return `<span style="color:${r.color}">${r.icon} ${r.name}</span>`; };
      table.innerHTML = '<tr><th>玩家</th><th>职业</th><th class="num">击杀</th><th class="num">阵亡</th><th class="num">命</th><th class="num">得分</th><th class="num">金钱</th></tr>' +
        rows.map(p => `<tr class="${p.id === this.myId ? 'me' : ''} ${p.alive ? '' : 'dead'}"><td>${esc(p.name)}</td><td>${rn(p)}</td><td class="num">${p.kills}</td><td class="num">${p.deaths}</td><td class="num">${p.lives !== undefined ? p.lives : '-'}</td><td class="num">${p.score}</td><td class="num">$${p.money}</td></tr>`).join('') ||
        '<tr><td colspan="6" style="color:#55708a">暂无玩家</td></tr>';
    };
    build('T', this.el.sbT); build('CT', this.el.sbCt);
    this.el.sbRoom.textContent = this.roomId ? `房间：${this.roomId}` : '';
  }

  /* ------------------------------ 购买菜单 ------------------------------ */

  _buildBuyMenu() {
    if (!document.getElementById('buy-tabs')) {
      const tabs = document.createElement('div'); tabs.id = 'buy-tabs'; tabs.className = 'buy-tabs';
      tabs.innerHTML = '<button type="button" class="buy-tab on" data-tab="weapons">武器 / 护具</button><button type="button" class="buy-tab" data-tab="items">物品道具</button><button type="button" class="buy-tab" data-tab="sell">回收出售</button><span class="buy-tab-hint" id="buy-tab-hint"></span>';
      this.el.buyBody.parentElement.insertBefore(tabs, this.el.buyBody);
      tabs.addEventListener('click', (e) => { const t = e.target.closest('.buy-tab'); if (t) this.setBuyTab(t.dataset.tab); });
    }
    this.el.buyTabs = document.getElementById('buy-tabs');
    this._renderBuyTab(true);
  }

  setBuyTab(tab) {
    if (!tab) return;
    this.buyTab = tab;
    this._renderBuyTab();
    this.sfx.play('click', { vol: 0.5 });
  }

  _renderBuyTab(silent) {
    const body = this.el.buyBody, hint = document.getElementById('buy-tab-hint');
    document.querySelectorAll('#buy-tabs .buy-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === this.buyTab));
    body.innerHTML = '';
    if (this.buyTab === 'items') {
      if (this.renderShopItems) this.renderShopItems(body); else body.innerHTML = '<div class="loot-empty">物品系统未就绪</div>';
      if (hint) hint.textContent = '物品购买后进入背包（I 查看，点击使用）';
    } else if (this.buyTab === 'sell') {
      if (this.renderShopSell) this.renderShopSell(body); else body.innerHTML = '<div class="loot-empty">物品系统未就绪</div>';
      if (hint) hint.textContent = '点「出售」把背包里的物品 / 搜刮到的贵重品换成现金';
    } else {
      this._renderWeaponTab(body);
      if (hint) hint.textContent = '';
    }
    if (!silent) this.refreshBuyMenu();
  }

  _renderWeaponTab(body) {
    const mk = (item, name, sub, price, tag, armor) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'buy-item' + (armor ? ' armor' : ''); b.dataset.item = item;
      b.innerHTML = `<span class="bi-name">${esc(name)}${tag ? ` <span class="bi-tag">${tag}</span>` : ''}</span><span class="bi-sub"><span>${esc(sub)}</span><span class="bi-price">$${price}</span></span>`;
      return b;
    };
    for (const cat of BUY_CATEGORIES) {
      const sec = document.createElement('div'); sec.className = 'buy-cat';
      sec.innerHTML = `<h5>${esc(cat.name)}</h5>`;
      const items = document.createElement('div'); items.className = 'buy-items';
      for (const id of cat.items) {
        const d = WEAPONS[id];
        if (!d) continue;
        let sub;
        if (d.type === 'launcher') sub = `${d.name} · 伤害 ${d.damage} · 爆炸半径 ${d.radius}m · ${d.mag}/${d.reserve}`;
        else if (d.type === 'grenade') sub = d.cn + (d.radius ? ` · 半径 ${d.radius}m` : '');
        else if (d.type === 'c4') sub = '爆破装备 · 仅 T 可携带 · 35 秒引爆';
        else if (d.type === 'pistol') sub = `伤害 ${d.damage} · ${d.mag}/${d.reserve}`;
        else sub = `伤害 ${d.damage}${d.pellets ? '×' + d.pellets : ''} · ${d.mag}/${d.reserve}`;
        const roleOk = this.player.canRoleUse ? this.player.canRoleUse(id) : true;   // v1.9：职业锁定标注
        const tag = [d.team ? `仅${d.team}` : '', roleOk ? '' : '职业不可用'].filter(Boolean).join(' · ');
        items.appendChild(mk(id, d.cn, sub, d.price, tag));
      }
      sec.appendChild(items); body.appendChild(sec);
    }
    const sec = document.createElement('div'); sec.className = 'buy-cat';
    sec.innerHTML = '<h5>护甲与装备</h5>';
    const items = document.createElement('div'); items.className = 'buy-items';
    for (const a of ARMOR_ITEMS) items.appendChild(mk(a.item, a.name, a.desc, a.price, '', true));
    sec.appendChild(items); body.appendChild(sec);
  }

  refreshSellTab() { if (this.buyOpen && this.buyTab === 'sell' && this.renderShopSell) this.renderShopSell(this.el.buyBody); }

  refreshBuyMenu() {
    if (!this.buyOpen) return;
    const btns = this.el.buyBody.querySelectorAll('.buy-item');
    if (this.buyTab === 'items') {
      for (const b of btns) {
        const r = this.canBuyItem ? this.canBuyItem(b.dataset.item) : { ok: true };
        b.classList.toggle('no', !r.ok);
      }
      return;
    }
    if (this.buyTab === 'sell') return;
    for (const b of btns) {
      const r = this.player.canBuy(b.dataset.item);
      b.classList.toggle('no', !r.ok);
    }
  }

  toggleBuy(force) {
    const open = force === undefined ? !this.buyOpen : force;
    if (open === this.buyOpen) return;
    if (open) {
      if (!this.canBuyNow()) { this.notify('现在无法购买装备', 'warn'); this.sfx.play('deny', { vol: 0.7 }); return; }
      this.buyOpen = true; this.el.buy.classList.remove('hidden'); this.refreshBuyMenu();
    } else {
      this.buyOpen = false; this.el.buy.classList.add('hidden');
    }
    if (this.onBuyToggle) this.onBuyToggle(open);
  }
  closeBuy() { if (this.buyOpen) this.toggleBuy(false); }

  /* ------------------------------ 聊天 ------------------------------ */

  openChat() {
    if (this.chatOpen) return;
    this.chatOpen = true; this.el.chatWrap.classList.remove('hidden');
    this.el.chatInput.value = ''; setTimeout(() => this.el.chatInput.focus(), 10);
  }
  closeChat() {
    if (!this.chatOpen) return;
    this.chatOpen = false; this.el.chatWrap.classList.add('hidden'); this.el.chatInput.blur();
  }

  /* ------------------------------ 事件绑定 ------------------------------ */

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (this.root.classList.contains('hidden')) return;
      const inInput = e.target && e.target.tagName === 'INPUT';
      if (e.code === 'Tab') { e.preventDefault(); if (!this.sbOpen) this.toggleScoreboard(true); return; }
      if (inInput) return;
      if (e.code === 'KeyB') { e.preventDefault(); this.toggleBuy(); }
      else if (e.code === 'Enter' || e.code === 'KeyY') { e.preventDefault(); this.openChat(); }
      else if (e.code === 'Escape') { if (this.chatOpen) this.closeChat(); else if (this.buyOpen) this.closeBuy(); }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Tab') this.toggleScoreboard(false); });
    window.addEventListener('blur', () => { this.toggleScoreboard(false); });
    this.el.buyBody.addEventListener('click', (e) => {
      const sellBtn = e.target.closest('.btn-sell');
      if (sellBtn) {
        if (this.onSell) {
          const res = this.onSell(sellBtn.dataset.c, +sellBtn.dataset.i);
          if (res && res.ok === false) { this.notify(res.why || '无法出售', 'warn'); this.sfx.play('deny', { vol: 0.7 }); }
        }
        this.refreshBuyMenu();
        return;
      }
      const b = e.target.closest('.buy-item');
      if (!b || b.classList.contains('no')) { this.sfx.play('deny', { vol: 0.6 }); return; }
      if (this.buyTab === 'items') {
        if (this.onBuyItem) {
          const res = this.onBuyItem(b.dataset.item);
          if (res && res.ok === false) { this.notify(res.why || '无法购买', 'warn'); this.sfx.play('deny', { vol: 0.7 }); }
        }
      } else if (this.onBuy) {
        const res = this.onBuy(b.dataset.item);
        if (res && res.ok === false) { this.notify(res.why || '无法购买', 'warn'); this.sfx.play('deny', { vol: 0.7 }); }
      }
      this.refreshBuyMenu();
    });
    this.el.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') {
        const text = this.el.chatInput.value.trim();
        if (text && this.onChatSend) this.onChatSend(text);
        this.closeChat();
      } else if (e.code === 'Escape') { this.closeChat(); }
    });
  }

  /* ------------------------------ 雷达 ------------------------------ */

  // v4.36：雷达静态城区底图（道路 + 建筑 + accent 色）离屏烘焙，仅首次调用时生成
  _radarBase() {
    if (this._rbase) return this._rbase;
    const rects = this.map.radarRects; if (!rects || !rects.length) return null;
    const half = this.map.cityHalf || 82;
    const span = half * 2 + 60;          // 米：覆盖整座城 + 外圈
    const S = 768, ppm = S / span;        // 0.77 px/m（雷达本体约 1px/m，够用且放大不糊）
    const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
    const c = cv.getContext('2d');
    const X = (x) => (x + span / 2) * ppm, Z = (z) => (z + span / 2) * ppm;
    for (const r of rects) { if (r.type !== 'road') continue; c.fillStyle = 'rgba(28,44,62,0.9)'; c.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * ppm, (r.z1 - r.z0) * ppm); }
    for (const r of rects) { if (r.type === 'road') continue; c.fillStyle = r.accent || 'rgba(86,150,196,0.46)'; c.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * ppm, (r.z1 - r.z0) * ppm); }
    this._rbase = { cv, span, ppm };
    return this._rbase;
  }

  /* v4.60：城市位置路名条（雷达下方）—— 当前所在道路 / 交叉口 / 区域 */
  _locText(pos) {
    const cs = this.map.cityscape, RN = cs && cs.roadName;
    const x = pos.x, z = pos.z, ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az);
    const RC = [-104, -60, -30, 0, 30, 60, 104];
    const nearC = (v) => { let b = null, bd = 9; for (const r of RC) { const d = Math.abs(v - r); if (d < bd) { bd = d; b = r; } } return b; };
    if (m <= 112) {
      const ew = nearC(z), ns = nearC(x);
      const en = ew != null && RN ? RN('ew', ew)[0] : null, nn = ns != null && RN ? RN('ns', ns)[0] : null;
      let s;
      if (en && nn) s = `${en} × ${nn}`; else if (en || nn) s = en || nn; else s = '街区内部';
      return `📍 ${s} · ${m <= 104 ? '内城' : '环城'}`;
    }
    if (ax < 14 || az < 14) return `📍 ${az < 14 ? '滨海大道' : '明珠大道'} · 放射高速 · ${m > 300 ? '远郊' : '近郊'}`;
    if (Math.abs(m - 300) < 14 || Math.abs(m - 420) < 14) return `📍 环城高速 · ${m > 380 ? '远郊' : '近郊'}`;
    if (Math.abs(m - 200) < 12) return `📍 联络高速 · 近郊`;
    return `📍 滨海市 · ${m > 300 ? '远郊' : '近郊'}`;
  }
  _updateLocBar() {
    const el = this.el.locBar; if (!el) return;
    const p = this.player && this.player.pos; if (!p) return;
    const t = this._locText(p);
    if (t !== this._locT) { this._locT = t; el.textContent = t; }
  }

  _drawRadar(time) {
    const ctx = this.radarCtx, W = this.cw, H = this.ch;
    this._updateLocBar();
    const half = this.map.cityHalf || 82;
    // v2.1：720m 大地图 → 雷达改为「以玩家为中心、固定半径」的局部战术雷达（步行 72m / 驾车 110m），裁剪到雷达框内
    const p0 = this.player ? this.player.pos : { x: 0, z: 0 };
    const R = (this.player && this.player.inVehicle) ? 110 : 72;
    const scale = (W / 2 - 6) / R;
    const tx = (x) => W / 2 + (x - p0.x) * scale, tz = (z) => H / 2 + (z - p0.z) * scale;
    ctx.clearRect(0, 0, W, H);
    // 底
    ctx.fillStyle = 'rgba(6,16,26,0.86)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(5, 5, W - 10, H - 10); ctx.clip();
    const rects = this.map.radarRects;
    if (rects) {
      // v4.36：渲染加速 2.0 —— 静态城区底图一次性烘焙到离屏画布（原先每次刷新都遍历上千条道路/建筑 rect 填色，
      //        雷达单次 15ms；现在只需 1 次按玩家位置的 drawImage 裁切）
      const rb = this._radarBase();
      if (rb) {
        const R2 = R * 2, sw = R2 * rb.ppm;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(rb.cv, (p0.x - R + rb.span / 2) * rb.ppm, (p0.z - R + rb.span / 2) * rb.ppm, sw, sw,
          W / 2 - R * scale, H / 2 - R * scale, R2 * scale, R2 * scale);
      }
      // v2.2：岛屿海岸线（圆角矩形）；岛外即海
      const isl = this.map.island;
      if (isl) {
        const hx = isl.half, x0 = tx(-hx), z0 = tz(-hx), ww = hx * 2 * scale, rr = Math.min(ww / 2, isl.r * scale);
        ctx.strokeStyle = 'rgba(110,220,255,0.6)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, z0, ww, ww, rr); else ctx.rect(x0, z0, ww, ww); ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(62,230,255,0.35)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(tx(-half), tz(-half), half * 2 * scale, half * 2 * scale);
      }
    } else if (this.map.grid) {
      const g = this.map.grid, cell = this.map.cell;
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < g[r].length; c++) {
          const ch = g[r][c];
          const x = (c - 14) * cell, z = (r - 14) * cell;
          if (ch === '#') { ctx.fillStyle = 'rgba(86,150,196,0.42)'; ctx.fillRect(tx(x - cell / 2), tz(z - cell / 2), cell * scale + 0.6, cell * scale + 0.6); }
        }
      }
    }
    // 载具（小方块）
    if (this.vehicles) {
      for (const v of this.vehicles.vehicles) {
        const t = v.rb.translation();
        // v4.59：全城停放车也是动态车 —— 雷达上 133 辆全部显示，停放车用小一号的淡黄点区分
        const park = v.parked && v !== this.vehicles.active;
        ctx.fillStyle = park ? 'rgba(255,230,120,0.30)' : (v === this.vehicles.active ? '#ffe066' : 'rgba(255,230,120,0.55)');
        const sz = park ? 3.4 : 5;
        ctx.fillRect(tx(t.x) - sz / 2, tz(t.z) - sz / 2, sz, sz);
      }
    }
    // 搜刮容器（小光点）
    if (this.items) {
      for (const c of this.items.containers) {
        if (c.opened && !c.preset) continue;
        ctx.fillStyle = 'rgba(120,255,190,0.55)';
        ctx.fillRect(tx(c.x) - 1.2, tz(c.z) - 1.2, 2.4, 2.4);
      }
    }
    // v4.61：远古古钥（彩色菱形脉动）/ 封印石门（橙色环 · 开启后转绿）
    if (this.relicgate && this.relicgate.radarMarks) {
      try {
        for (const m of this.relicgate.radarMarks()) {
          const mx = tx(m.x), mz = tz(m.z), phn = performance.now();
          if (!isFinite(mx) || !isFinite(mz)) continue;
          if (m.kind === 'key') {
            const bl = 0.55 + 0.45 * Math.abs(Math.sin(phn / 320 + m.x));
            ctx.save(); ctx.translate(mx, mz); ctx.rotate(Math.PI / 4); ctx.globalAlpha = bl;
            ctx.fillStyle = '#' + (m.color >>> 0).toString(16).padStart(6, '0');
            ctx.fillRect(-2.8, -2.8, 5.6, 5.6); ctx.strokeStyle = '#1b1300'; ctx.lineWidth = 1; ctx.strokeRect(-2.8, -2.8, 5.6, 5.6);
            ctx.restore(); ctx.globalAlpha = 1;
          } else if (m.kind === 'gate') {
            const lk = !this.relicgate.unlocked;
            ctx.strokeStyle = lk ? '#ff6a1a' : '#5dff8a'; ctx.lineWidth = 1.6;
            ctx.globalAlpha = lk ? 0.5 + 0.4 * Math.abs(Math.sin(phn / 400)) : 0.75;
            ctx.beginPath(); ctx.arc(mx, mz, 4.6, 0, 6.3); ctx.stroke();
            ctx.beginPath(); ctx.arc(mx, mz, 1.7, 0, 6.3); ctx.fillStyle = lk ? '#ff6a1a' : '#5dff8a'; ctx.fill(); ctx.globalAlpha = 1;
          }
        }
      } catch (e) {}
    }
    // v3.7：C4 已安放 —— 雷达上闪烁的红色标记 + 拆除圈
    if (this.c4Pos) {
      const cx = tx(this.c4Pos.x), cz = tz(this.c4Pos.z);
      const bl = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 140));
      ctx.globalAlpha = bl;
      ctx.save(); ctx.translate(cx, cz); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ff3b2f'; ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.strokeRect(-4, -4, 8, 8); ctx.restore();
      ctx.globalAlpha = 0.5; ctx.strokeStyle = '#ff8a4c'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cz, 2.6 * scale, 0, 6.3); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // v2.6：寻墓模式 —— 圣物（金色菱形）/ 祭坛（◎）；阵地战 —— 双方阵地光圈 + 建筑；故事模式 —— 路径点
    if (this.tomb && this.tomb.active) {
      for (const r of this.tomb.relics.values()) {
        if (r.state !== 'idle') continue;
        const x = tx(r.x), z = tz(r.z);
        ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffd34a'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 1;
        ctx.fillRect(-3, -3, 6, 6); ctx.strokeRect(-3, -3, 6, 6); ctx.restore();
      }
      const bx = tx(90), bz = tz(17);   // 祭坛（与 modes.js TOMB.deposit 一致）
      ctx.strokeStyle = '#ffc23d'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(bx, bz, 4.2, 0, 6.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, bz, 1.4, 0, 6.3); ctx.fillStyle = '#ffc23d'; ctx.fill(); ctx.globalAlpha = 1;
    }
    if (this.trench && this.trench.active) {
      for (const zz of (this.trench.zones || [])) {
        const b = zz.team === 'T' ? { x: -27, z: 256 } : { x: 191, z: 247 };
        ctx.strokeStyle = zz.team === 'T' ? 'rgba(255,138,76,0.9)' : 'rgba(62,230,255,0.9)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(tx(b.x), tz(b.z), 27 * scale, 0, 6.3); ctx.stroke();
      }
      // v4.65：夺旗标记 —— 双方阵地旗（旗杆 → 旗面三角；被携带时脉动光环；掉落时闪烁；旗杆暴露变暗）
      if (this.trench.flags) {
        for (const team of ['T', 'CT']) {
          const f = this.trench.flags[team]; if (!f) continue;
          const px = tx(f.x), pz = tz(f.z), col = team === 'T' ? '#ff8a4c' : '#3ee6ff';
          if (f.state === 'taken') {
            const rp = Math.sin(time * 6) * 1.5;
            ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85;
            ctx.beginPath(); ctx.arc(px, pz, 5.5 + rp, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
          } else if (f.state === 'dropped') {
            ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.6 + 0.35 * Math.abs(Math.sin(time * 5));
            ctx.beginPath(); ctx.arc(px, pz, 4.5, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
          }
          ctx.globalAlpha = f.exposed ? 0.6 : 1;
          ctx.strokeStyle = col; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(px, pz); ctx.lineTo(px, pz - 9); ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(px, pz - 9); ctx.lineTo(px + 9, pz - 6); ctx.lineTo(px, pz - 3); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      // v3.0：阵地工事点位 —— 每种工事一个小标记（己方亮 / 敌方暗）
      const FORT_COL = { wire: '#c9d4dc', hesco: '#d6c48a', barrier: '#f2c01e', dragon: '#b8b2a2', bunker: '#9aa0a4', sentry: '#8b8e86', tower: '#ffe066', radar: '#7dffb0', ammo: '#a8e05a', med: '#ff6b6b' };
      const radars = [];
      for (const r of this.trench.tb.values()) {
        if (!r.alive) continue;
        const x = tx(r.x), z = tz(r.z);
        if (r.kind === 'hq') { ctx.fillStyle = r.team === 'T' ? '#ff8a4c' : '#3ee6ff'; ctx.fillRect(x - 4, z - 4, 8, 8); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(x - 4, z - 4, 8, 8); }
        else if (r.kind === 'shop') { ctx.fillStyle = '#7dffb0'; ctx.fillRect(x - 3, z - 3, 6, 6); }
        else if (r.kind === 'spawn') { ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(x, z - 4); ctx.lineTo(x + 3.5, z + 3); ctx.lineTo(x - 3.5, z + 3); ctx.closePath(); ctx.fill(); }
        else {
          if (r.kind === 'radar' && r.team === this.myTeam) radars.push(r);
          ctx.globalAlpha = r.team === this.myTeam ? 0.95 : 0.6;
          ctx.fillStyle = FORT_COL[r.kind] || '#c9d4dc'; ctx.fillRect(x - 2.2, z - 2.2, 4.4, 4.4);
          ctx.globalAlpha = 1;
        }
      }
      // v3.0：己方「战场雷达站」60m 内的敌方玩家在雷达上显形（红色菱形，即使不在视野里）
      if (radars.length) {
        const RR = 60;   // 与 modes.js TRENCH.radarR 一致
        for (const rp of this.remote.players.values()) {
          if (!rp.alive || rp.inVehicle || rp.cop || rp.info.team === this.myTeam) continue;
          let seen = false;
          for (const rd of radars) { if (Math.hypot(rp.x - rd.x, rp.z - rd.z) <= RR) { seen = true; break; } }
          if (!seen) continue;
          const px = tx(rp.x), pz = tz(rp.z);
          if (px < 6 || px > W - 6 || pz < 6 || pz > H - 6) continue;
          ctx.save(); ctx.translate(px, pz); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = 'rgba(255,82,82,0.85)'; ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(-3.2, -3.2, 6.4, 6.4); ctx.restore();
        }
        // 雷达站侦测圈（淡绿色虚圈）
        ctx.save(); ctx.setLineDash([3, 4]);
        for (const rd of radars) { ctx.strokeStyle = 'rgba(125,255,176,0.30)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(tx(rd.x), tz(rd.z), RR * scale, 0, 6.3); ctx.stroke(); }
        ctx.restore();
      }
    }
    // v3.1：功能道具 —— 脉冲雷达（50m 内敌人隔墙显形）+ 猎犬指南针（金色菱形锁定特定目标）
    const pRad = this.player;
    if (pRad && pRad.alive && this.remote) {
      if (pRad.scanT > 0) {
        const SR = pRad.scanR || 50;
        ctx.save(); ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(62,230,255,0.60)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(tx(pRad.pos.x), tz(pRad.pos.z), SR * scale, 0, 6.3); ctx.stroke();
        ctx.restore();
        const pulse = 0.62 + 0.32 * Math.sin(time * 6);
        for (const rp of this.remote.players.values()) {
          if (!rp.alive || rp.cop || rp.info.team === this.myTeam) continue;
          if (this.remote.isCloaked && this.remote.isCloaked(rp)) continue;
          if (Math.hypot(rp.x - pRad.pos.x, rp.z - pRad.pos.z) > SR) continue;
          const px = tx(rp.x), pz = tz(rp.z);
          ctx.globalAlpha = pulse; ctx.fillStyle = '#ff5252';
          ctx.beginPath(); ctx.moveTo(px, pz - 4.8); ctx.lineTo(px + 4.2, pz + 3.4); ctx.lineTo(px - 4.2, pz + 3.4); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
      if (pRad.compassT > 0 && pRad.compassTarget) {
        const tg = this.remote.players.get(pRad.compassTarget);
        if (tg && tg.alive) {
          let cx = tx(tg.x), cz = tz(tg.z);
          const mg = 10;
          if (cx < mg || cx > W - mg || cz < mg || cz > H - mg) {       // 超出雷达范围 → 贴在边缘指向目标
            let ddx = cx - W / 2, ddz = cz - H / 2; const dl = Math.hypot(ddx, ddz) || 1;
            const k = (Math.min(W, H) / 2 - 10) / dl; cx = W / 2 + ddx * k; cz = H / 2 + ddz * k;
          }
          const pulse = 1 + 0.28 * Math.sin(time * 7);
          ctx.save(); ctx.translate(cx, cz); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ffd34a'; const hw = 4.6 * pulse; ctx.fillRect(-hw, -hw, hw * 2, hw * 2);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.strokeRect(-hw, -hw, hw * 2, hw * 2);
          ctx.restore();
          ctx.strokeStyle = 'rgba(255,211,74,0.55)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(cx, cz, 9 + 3 * Math.sin(time * 5), 0, 6.3); ctx.stroke();
        }
      }
    }
    if (this.story && this.story.active) {
      const wp = this.story.waypoint && this.story.waypoint();
      if (wp) {
        const x = tx(wp.x), z = tz(wp.z);
        ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffd34a'; ctx.fillRect(-3.5, -3.5, 7, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(-3.5, -3.5, 7, 7); ctx.restore();
      }
    }
    // 包点
    for (const [site, color] of [[this.map.siteA, '#ffcf3d'], [this.map.siteB, '#ff7a45']]) {
      ctx.strokeStyle = color; ctx.globalAlpha = 0.65; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(tx(site.x), tz(site.z), site.r * scale, 0, 6.3); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = color; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(site === this.map.siteA ? 'A' : 'B', tx(site.x), tz(site.z));
    }
    // 烟雾
    for (const s of this.effects.smokes) {
      ctx.fillStyle = 'rgba(200,200,200,0.35)';
      ctx.beginPath(); ctx.arc(tx(s.pos[0]), tz(s.pos[2]), s.radius * scale, 0, 6.3); ctx.fill();
    }
    // 火焰
    for (const f of this.effects.fires) {
      ctx.fillStyle = 'rgba(255,120,40,0.35)';
      ctx.beginPath(); ctx.arc(tx(f.pos[0]), tz(f.pos[2]), f.radius * scale, 0, 6.3); ctx.fill();
    }
    // 警车（v1.4：巡逻=蓝色小方块，追捕中=红蓝交替闪烁 + 外框）
    if (this.police) {
      const blink = Math.floor(time * 6) % 2 === 0;
      for (const car of this.police.cars) {
        if (car.gone) continue;
        const alert = car.state === 'chase' || car.state === 'stop';
        const cx = tx(car.x), cz = tz(car.z);
        ctx.fillStyle = alert ? (blink ? '#ff4646' : '#4d9bff') : 'rgba(110,170,255,0.8)';
        ctx.fillRect(cx - 3.6, cz - 3.6, 7.2, 7.2);
        if (alert) {
          ctx.strokeStyle = blink ? 'rgba(77,155,255,0.85)' : 'rgba(255,70,70,0.85)';
          ctx.lineWidth = 1.2; ctx.strokeRect(cx - 6.2, cz - 6.2, 12.4, 12.4);
        }
      }
    }
    // 远程玩家（警员始终显示：蓝/红交替圆点 + 外圈）
    const copBlink = Math.floor(time * 5) % 2 === 0;
    for (const r of this.remote.players.values()) {
      if (!r.alive || r.inVehicle) continue;   // v1.8：坐在车里的人不显示旧位置的步行点（车在雷达上是黄点）
      if (r.cop) {
        const cx = tx(r.x), cz = tz(r.z);
        if (cx < 6 || cx > W - 6 || cz < 6 || cz > H - 6) continue;   // v4.36：雷达框外的警员不画（原先 900+ 警员逐个 arc+fill+stroke → 雷达刷新 14ms）
        ctx.fillStyle = copBlink ? '#4d9bff' : '#ff5252';
        ctx.beginPath(); ctx.arc(cx, cz, 3.6, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(120,180,255,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cz, 6, 0, 6.3); ctx.stroke();
        continue;
      }
      const same = r.info.team === this.myTeam;
      if (!same && this.remote.isCloaked && this.remote.isCloaked(r)) continue;   // v3.1：光学迷彩 → 敌方雷达看不到
      // v1.6：联机被通缉的玩家（服务器广播的 wantedMap）在雷达上始终显示为闪烁红色「★」环
      const wWanted = (this.police && this.police.wantedMap && (this.police.wantedMap.get(r.id) || 0)) || 0;
      if (!same && !this.visibleEnemies.has(r.id) && wWanted <= 0) continue;
      const px = tx(r.x), pz = tz(r.z);
      ctx.fillStyle = wWanted > 0 ? (copBlink ? '#ff4646' : '#ffb02e') : (same ? '#4fe0ff' : '#ff5252');
      ctx.beginPath(); ctx.arc(px, pz, same ? 3.4 : 3.8, 0, 6.3); ctx.fill();
      if (wWanted > 0) {
        ctx.strokeStyle = 'rgba(255,70,70,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(px, pz, 7, 0, 6.3); ctx.stroke();
        ctx.fillStyle = '#ffd34a'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', px, pz - 10);
      } else if (!same) { ctx.strokeStyle = 'rgba(255,82,82,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, pz, 6, 0, 6.3); ctx.stroke(); }
    }
    // 自己：视野扇形 + 箭头
    const p = this.player;
    const sx = tx(p.pos.x), sz = tz(p.pos.z);
    ctx.save(); ctx.translate(sx, sz); ctx.rotate(-p.yaw);
    const grad = ctx.createLinearGradient(0, 0, 0, -30 * scale * 0.9);
    grad.addColorStop(0, 'rgba(124,240,160,0.34)'); grad.addColorStop(1, 'rgba(124,240,160,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -26); ctx.lineTo(16, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7cf0a0'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 4.5); ctx.lineTo(0, 2.2); ctx.lineTo(-4.5, 4.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    // 外框刻度 + 范围标注（v2.1）
    ctx.strokeStyle = 'rgba(62,230,255,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, W - 9, H - 9);
    ctx.fillStyle = 'rgba(124,240,160,0.55)'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`R ${R}m · ${half * 2}m WORLD`, 8, 7);
  }

  _updateVisibility(time) {
    this.losT -= 1 / 60;
    if (this.losT > 0) return;
    this.losT = 0.22;
    const p = this.player;
    const ex = p.pos.x, ey = p.pos.y + p.eyeH, ez = p.pos.z;
    const vis = new Set();
    for (const r of this.remote.players.values()) {
      if (!r.alive || r.inVehicle) continue;   // v1.8：坐在车里的人不显示旧位置的步行点（车在雷达上是黄点）
      if (r.info.team === this.myTeam) continue;
      if (this.remote.isCloaked && this.remote.isCloaked(r)) continue;   // v3.1：光学迷彩 → 雷达看不到
      const cx = r.x, cy = r.y + 1.3, cz = r.z;
      const dx = cx - ex, dz = cz - ez;
      if (dx * dx + dz * dz > 60 * 60) continue;
      if (this.effects.inSmoke(cx, cy, cz) && this.effects.inSmoke(ex, ey, ez)) continue;
      // v1.9 侦察兵「红外扫描」：生效期间 35m 内的敌人无视墙体 / 烟雾直接显形
      if (p.role === 'scout' && p.skillT > 0 && dx * dx + dz * dz <= 35 * 35) { vis.add(r.id); continue; }
      // v3.1 脉冲雷达：生效期间 50m 内敌人无视墙体 / 烟雾显形
      if (p.scanT > 0 && dx * dx + dz * dz <= (p.scanR || 50) * (p.scanR || 50)) { vis.add(r.id); continue; }
      if (this.map.hasLOS(ex, ey, ez, cx, cy, cz)) vis.add(r.id);
    }
    this.visibleEnemies = vis;
  }

  /* ------------------------------ 每帧更新 ------------------------------ */

  update(dt, time) {
    // 命中标记
    if (this.hitTimer > 0) { this.hitTimer -= dt; if (this.hitTimer <= 0) this.el.hitmarker.classList.remove('on'); }
    // 受击暗角 & 方向指示
    if (this.hurtT > 0) {
      this.hurtT -= dt * 0.9;
      if (this.hurtT <= 0) { this.el.vignetteHurt.style.opacity = '0'; }
      this.el.dmgInd.style.opacity = String(clamp(this.hurtT * 2.2, 0, 1));
    }
    // v3.9：屏幕血迹衰减 / 低血量脉冲
    if ((this.bloodT || 0) > 0) {
      this.bloodT -= dt;
      if (this.bloodHold > 0) this.bloodHold -= dt; else this.bloodOp = Math.max(0, (this.bloodOp || 0) - dt * 0.34);
      if (this.el.blood) this.el.blood.style.opacity = String(clamp(this.bloodOp || 0, 0, 1));
      if (this.bloodT <= 0 && (this.bloodOp || 0) <= 0.01) { this.bloodOp = 0; if (this.el.blood) this.el.blood.style.opacity = '0'; }
    }
    // v4.0：状态画面层 / 滤镜 / 状态栏
    this._updateStatusFx(dt, this._now || (performance.now() / 1000));
    // 闪光
    if (this.flashT > 0) {
      this.flashT -= dt;
      const th = Math.max(0.55, this.flashMax * 0.5);
      const op = this.flashT <= 0 ? 0 : clamp(this.flashT / th, 0, 1);
      this.el.flash.style.opacity = String(op);
      if (this.flashT <= 0) { this.flashT = 0; this.flashMax = 1; this.el.flash.style.opacity = '0'; }
    }
    // 横幅
    if (this.bannerTimer > 0) { this.bannerTimer -= dt; if (this.bannerTimer <= 0) this.el.banner.classList.add('hidden'); }
    // 提示条
    if (this.hintTimer > 0) { this.hintTimer -= dt; if (this.hintTimer <= 0) this.el.hint.classList.remove('on'); }
    // 通知过期
    for (let i = this.notices.length - 1; i >= 0; i--) {
      const n = this.notices[i]; n.t -= dt;
      if (n.t <= 0) { if (n.el.parentElement) n.el.remove(); this.notices.splice(i, 1); }
    }
    // 购买菜单刷新
    if (this.buyOpen) { this.buyRefreshT -= dt; if (this.buyRefreshT <= 0) { this.buyRefreshT = 0.25; this.refreshBuyMenu(); } }
    // v1.9：职业技能面板（角色 / 技能名 / 就绪 · 生效 · 冷却）
    this._updateSkillHud();
    // v3.1：猎犬指南针罗盘条（指针方向 / 目标名 / 距离 / 剩余时间）+ 功能道具生效条
    this._updateCompass();
    this._updateFuncStatus();
    // 雷达
    this.radarT -= dt;
    if (this.radarT <= 0) { this.radarT = 0.066; this._updateVisibility(time); this._drawRadar(time); }
  }

  _updateCompass() {
    const e = this.el; if (!e.compass) return;
    const p = this.player;
    let show = false;
    if (p && p.alive && p.compassT > 0 && p.compassTarget && this.remote) {
      const t = this.remote.players.get(p.compassTarget);
      if (t && t.alive) {
        const dx = t.x - p.pos.x, dz = t.z - p.pos.z;
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);   // 0 = 正前方 · 正 = 右 · ±π = 背后
        e.compassArrow.style.transform = `rotate(${(ang * 180 / Math.PI).toFixed(1)}deg)`;
        e.compassName.textContent = t.info.name || '敌方人员';
        e.compassDist.textContent = Math.round(Math.hypot(dx, dz)) + 'm';
        e.compassTime.textContent = Math.ceil(p.compassT) + 's';
        e.compassFill.style.width = Math.max(0, Math.min(100, p.compassT / (p.compassMax || 30) * 100)).toFixed(1) + '%';
        show = true;
      }
    }
    e.compass.classList.toggle('hidden', !show);
  }

  _updateFuncStatus() {
    const el = this.el.funcStatus; if (!el) return;
    const p = this.player; const rows = [];
    if (p && p.alive) {
      const add = (ico, name, t, max, col) => { if (t > 0) rows.push({ ico, name, t, max: max || Math.max(t, 0.01), col }); };
      if (p.compassT > 0) {
        const tg = p.compassTarget && this.remote ? this.remote.players.get(p.compassTarget) : null;
        add('◎', '猎犬指南针' + (tg ? ' → ' + (tg.info.name || '敌方') : ''), p.compassT, p.compassMax || 30, '#ffd34a');
      }
      add('⇪', '御空锁 · 空中悬停', p.hoverT, 1.0, '#7fd8ff');
      add('↗', '磁力抓钩 · 拉拽中', p.grappleT, 0.7, '#ffb648');
      add('⌃', '滑翔翼 · 缓降', p.gliderT, 12, '#8ce8b8');
      add('◌', '光学迷彩 · 隐身', p.cloakT, 10, '#c9b6ff');
      add('◉', '脉冲雷达 · 50m 显形', p.scanT, 10, '#3ee6ff');
      add('⚿', '电子开锁器 · 搜索×2', p.lootBoostT, 60, '#ffd27a');
      add('⤒', '弹簧战靴 · 跳跃+45%', p.bootsT, 15, '#9dff7a');
      add('⬡', '应急护盾 · 减伤35%', p.guardT, 6, '#7fd8ff');
      add('⚡', '强心针 / 肾上腺素 · 移速+25%', p.adrenT, 8, '#ffe066');
    }
    const sig = rows.map(r => r.ico + '|' + Math.ceil(r.t * 2)).join(',');
    if (sig === this._funcSig) return;
    this._funcSig = sig;
    el.innerHTML = rows.map(r => {
      const pct = Math.max(0, Math.min(100, r.t / r.max * 100)).toFixed(1);
      return `<div class="fs-chip" style="--fc:${r.col}"><span class="fs-ico">${r.ico}</span><span class="fs-name">${esc(r.name)}</span><span class="fs-t">${r.t.toFixed(1)}s</span><i style="width:${pct}%"></i></div>`;
    }).join('');
  }

  /* ══════════════════════════ v3.5：徽章栏 HUD + 蓄力条 ══════════════════════════ */
  _ensureCharmHud(p) {
    const eq = p.charms || [];
    const sig = eq.join(',');
    if (this._chSig === sig) return;
    this._chSig = sig;
    const e = this.el; if (!e.chSlots) return;
    e.chCount.textContent = `${eq.length}/${MAX_CHARMS}`;
    let html = '';
    for (let i = 0; i < MAX_CHARMS; i++) {
      const id = eq[i]; const c = id && CHARM_MAP[id]; const lbl = CHARM_SLOT_LABELS[i];
      if (!c) { html += `<div class="ch-slot empty"><span class="chs-ico">${lbl}</span><span class="chs-body"><b>空槽位 ${i + 1}</b><em><kbd>${lbl}</kbd> 空 · 背包里点徽章装上</em></span></div>`; continue; }
      html += `<div class="ch-slot ${c.kind}" data-id="${id}" data-slot="${i}" style="--cc:${c.color}">
        <span class="chs-ico">${c.ico}</span>
        <span class="chs-body"><b>${esc(c.name)}</b><em>${c.kind === 'active' ? `<kbd>${lbl}</kbd> 按住蓄力 · 松开释放` : '被动 · ' + esc(c.short)}</em><i class="chs-bar"><u></u></i></span>
      </div>`;
    }
    e.chSlots.innerHTML = html;
    e.charmHud.classList.toggle('on', eq.length > 0);
  }

  updateCharms(p, dt) {
    if (!p) return;
    this._ensureCharmHud(p);
    const e = this.el; if (!e.chSlots) return;
    this._chT = (this._chT || 0) - dt;
    if (this._chT > 0) return; this._chT = 0.06;
    for (const slot of e.chSlots.querySelectorAll('.ch-slot[data-id]')) {
      const id = slot.dataset.id, c = CHARM_MAP[id]; if (!c) continue;
      const bar = slot.querySelector('.chs-bar u'), em = slot.querySelector('em'); if (!bar || !em) continue;
      const lbl = CHARM_SLOT_LABELS[+slot.dataset.slot] || '?';   // v4.7：按键按槽位显示（槽1=G / 槽2=T）
      if (c.kind === 'active') {
        const cd = (p.charmCd && p.charmCd[id]) || 0;
        const charging = p.charmUse && p.charmUse.id === id;
        slot.classList.toggle('ready', cd <= 0 && !charging && !!p.alive);
        slot.classList.toggle('cd', cd > 0);
        slot.classList.toggle('charging', !!charging);
        if (charging) {
          const k = Math.min(1, p.charmUse.t / p.charmUse.max);
          bar.style.width = (k * 100).toFixed(0) + '%';
          em.innerHTML = `<kbd>${lbl}</kbd> 蓄力中 ${Math.round(k * 100)}%`;
        } else if (cd > 0) {
          const mx = Math.max(1, c.cd * ((p.chPass && p.chPass.cdMul) || 1));
          bar.style.width = (Math.max(0, 1 - cd / mx) * 100).toFixed(0) + '%';
          em.innerHTML = `<kbd>${lbl}</kbd> 冷却 ${Math.ceil(cd)}s`;
        } else {
          bar.style.width = '100%';
          em.innerHTML = `<kbd>${lbl}</kbd> ${p.alive ? '按住蓄力 · 松开释放' : '等待复活'}`;
        }
      } else { bar.style.width = '100%'; }
    }
    let st = '';
    if (p.wardT > 0) st += `🛡 圣盾 ${p.wardT.toFixed(1)}s `;
    if (p.furyT > 0) st += `🔥 血怒 ${p.furyT.toFixed(1)}s`;
    if (e.chStatus) e.chStatus.textContent = st;
  }

  setCharge(k, charm) {
    const e = this.el; if (!e.chargeBox) return;
    if (!charm || !(k > 0)) { e.chargeBox.classList.add('hidden'); return; }
    e.chargeBox.classList.remove('hidden');
    e.cgName.textContent = `${charm.ico || ''} ${charm.name}`;
    e.cgName.style.color = charm.color || '#ffd27a';
    const pc = Math.round(Math.min(1, k) * 100);
    e.cgPct.textContent = pc + '%';
    e.cgFill.style.width = pc + '%';
    e.cgFill.style.background = charm.color || '#ffd27a';
    e.chargeBox.classList.toggle('full', k >= 0.99);
  }

  _updateSkillHud() {
    const e = this.el; if (!e.skillBox) return;
    const p = this.player, rd = p.roleDef ? p.roleDef() : ROLES[DEFAULT_ROLE];
    if (!rd || !rd.skill) return;
    const sk = rd.skill;
    if (this._skillRoleShown !== rd.id) {
      this._skillRoleShown = rd.id;
      e.skillRole.textContent = `${rd.icon} ${rd.name}`;
      e.skillName.textContent = sk.name;
      e.skillBox.style.setProperty('--rc', rd.color);
    }
    const cd = p.skillCd || 0, t = p.skillT || 0;
    let state, pct, cls;
    if (t > 0 && sk.dur > 0) { state = `生效中 ${t.toFixed(1)}s`; pct = Math.max(0, Math.min(1, t / sk.dur)); cls = 'active'; }
    else if (cd > 0) { state = `冷却中 ${Math.ceil(cd)}s`; pct = Math.max(0, Math.min(1, 1 - cd / Math.max(1, p.skillMax || sk.cd))); cls = 'cd'; }
    else { state = p.alive ? `就绪 · 按 X 释放` : '阵亡 · 等待复活'; pct = 1; cls = p.alive ? 'ready' : 'cd'; }
    e.skillState.textContent = state;
    e.skillBar.style.width = (pct * 100).toFixed(1) + '%';
    e.skillBox.classList.toggle('active', cls === 'active');
    e.skillBox.classList.toggle('ready', cls === 'ready');
    e.skillBox.classList.toggle('cd', cls === 'cd');
  }
}

function esc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}