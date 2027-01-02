// 本地玩家：第一人称控制、物理、全部武器 / 弹药逻辑（弹匣-备弹-换弹-后坐力-扩散-穿墙-开镜-霰弹-近战-投掷物-购买）
import * as THREE from 'three';
import { WEAPONS, DEFAULT_PISTOL, NADE_ORDER, createViewModel } from './weapons.js';
import { STATUS, DOT_IDS, DEBUFF_IDS, DRUGS, DRUG_HIGH_IDS, statusName, statusIcon } from './status.js';   // v4.0：状态系统（运动 / 画面 / 持续伤害）

// v3.7：投掷物背包（8 种手雷）+ C4
const NEW_NADES = () => ({ he: 0, frag: 0, flash: 0, stun: 0, smoke: 0, molotov: 0, incendiary: 0, decoy: 0, gas: 0, cryo: 0 });
import { ROLES, DEFAULT_ROLE } from './roles.js';
import { CHARM_MAP, CHARM_SLOT_KEYS, CHARM_SLOT_LABELS, charmAtSlot, computePassives, MAX_CHARMS } from './charms.js';   // v3.5：徽章系统（技能即徽章）· v4.7：2 槽 2 键装卸
import { castBullet, bulletSpeed, MUZZLE_VEL, bulletDrop } from './projectiles.js';   // v4.30：子弹弹道 + 弹射物引擎
import { applyReload, resetRig, reloadKind, sstep } from './reloadanim.js';   // v4.35：第一人称换弹动作编排 + 持枪手臂

const R = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// 水平后坐力（左右摆动）模板：让每个弹匣的扫射轨迹可背
const H_PATTERN = [0, 0.2, -0.3, 0.7, -0.5, 0.9, -1.2, 0.6, 1.3, -0.9, 1.0, -1.4, 0.8, 1.2, -0.7, 1.5, -1.1, 0.9];

const _rideOut = { x: 0, y: 0, z: 0, roll: 0 };

export class Player {
  constructor(engine, map, effects, sfx, remote, hud, opts = {}) {
    this.engine = engine; this.camera = engine.camera;
    this.map = map; this.effects = effects; this.sfx = sfx; this.remote = remote; this.hud = hud;
    this.physics = opts.physics || null;       // Rapier 物理世界（角色控制器 / 动态刚体）
    this.solo = !!opts.solo;
    this.team = opts.team || 'T';
    this.sensitivity = 1.0;
    this.enabled = false;
    this.blocked = () => false;
    this.netSend = null;          // 由 main 注入：发送网络消息
    this.hazard = null;           // v4.31：由 main 注入 —— 燃烧 / 爆炸 / 打碎 统一危险系统
    this.frozen = false;

    this.pos = new THREE.Vector3(0, 0, 28.7);
    this.vel = new THREE.Vector3();
    this.airTime = 0; this.lastImpactV = 0;
    this.char = this.physics ? this.physics.createCharacter(this.pos.x, this.pos.y, this.pos.z) : null;
    this.yaw = 0; this.pitch = 0;
    this.onGround = true; this.crouch = false; this.crouchT = 0; this.eyeH = 1.66;
    this.pose = 'stand'; this.sit = null;   // v4.6：姿态（stand / crouch / prone 趴 / supine 仰躺）与就座状态
    this.ride = null;                       // v4.17：列车乘坐状态（由 RailsSystem 驱动位置与镜头）
    this.elevator = null;                   // v4.47：电梯乘坐状态（由 ElevatorSystem 驱动位置与镜头）
    this.aaman = false;   // v4.8：正在操控屋顶防空炮（roofpro.js 接管，锁定移动与常规开火）
    this.bobPhase = 0; this.bobAmp = 0; this.speedH = 0; this.stepDist = 0;
    this.jumpHeld = false;

    this.hp = 100; this.armor = 0; this.helmet = false; this.money = 800;
    this.wounds = {}; this.severedLocal = {}; this.painFx = 0; this.painRoll = 0; this.heartT = 0;   // v3.9：疼痛 / 断肢状态
    this.st = {}; this.regenT = 0; this.knockSide = 1; this.kdK = 0; this._stCoughT = 0; this._stNpcZoneT = 0;   // v4.0：状态系统（负面状态表 st: id → {t,max,pow,acc}）+ 再生 + 倒地镜头插值
    this.alive = false;
    this.inVehicle = null; this.vehicles = null;   // 载具（由 main 注入 VehicleManager）
    this.vehdmg = null;                            // v4.16：载具耐久 / 破碎系统（由 main 注入 VehicleDamageSystem）
    this.destruct = null; this.build = null; this.buildActive = false;   // v2.0：可破坏场景 / 搭建掩体（由 main 注入）
    this.painT = 0; this.adrenT = 0;              // 止痛药（减伤 30%）/ 肾上腺素（移速 +25%）剩余秒数
    this.coffeeT = 0;                             // v1.7：罐装咖啡（移速 +12%）剩余秒数
    // v4.23：毒瘾系统 —— drugKind/drugT = 当前毒品与「上头」窗口剩余秒数（到期不续吸 → 戒断 withdraw + nausea）；drugW = 戒断剩余秒数
    this.drugKind = ''; this.drugT = 0; this.drugDur = 0; this.drugW = 0; this.drugWmax = 0; this._wdT = 0; this._drugRegenAcc = 0;
    // v3.1：功能道具状态 —— 指南针 / 御空锁 / 滑翔翼 / 抓钩 / 光学迷彩 / 脉冲雷达 / 开锁器 / 弹簧靴 / 护盾
    this.compassT = 0; this.compassMax = 30; this.compassTarget = null;
    this.hoverT = 0; this.gliderT = 0; this.cloakT = 0; this.scanT = 0; this.scanR = 50;
    this.lootBoostT = 0; this.bootsT = 0; this.guardT = 0;
    this.grappleT = 0; this.grapple = null;
    // v3.5：徽章系统 —— 已佩戴徽章（v4.7：最多 2 枚，2 个槽位）/ 被动属性聚合 / 主动技能蓄力与冷却
    this.charms = [];
    this.chPass = computePassives([]);
    this.charmCd = {};            // id -> 剩余冷却秒
    this.charmUse = null;         // 正在蓄力的主动徽章 { id, t, max, tick, snd, healed }
    this.dash = null;             // 疾影冲刺 { t, max, dx, dz, speed, dmg, hit:Set }
    // v4.18：类银河恶魔城能力（剧情解锁 · 跨章节持久）：鸦羽二段跳 / 影步冲刺（E）
    this.abil = { dbl: false, dash: false };
    this.abJumps = 0; this.abDashCd = 0; this.abDashHeld = false;
    this.wardT = 0; this.furyT = 0; this.invulnT = 0;
    this.hands = null; this.lootAnim = null;      // v1.7：第一人称搜刮双手（搜索 / 拿取时显示）
    this.role = DEFAULT_ROLE;                     // v1.9：职业（兵种）
    this.skillT = 0; this.skillCd = 0; this.skillMax = 0;   // v1.9：职业技能生效剩余秒数 / 冷却

    this.loadout = { primary: null, secondary: null, grenades: NEW_NADES(), c4: 0 };
    this.current = 'knife'; this.lastWeapon = 'secondary';
    this.vms = new Map(); this.vm = null;
    this.wstate = { id: 'knife', key: 'knife', ammo: null, reloading: 0, reloadingTotal: 1, drawing: 0, drawTotal: 0.45, nextShot: 0, cycleUntil: 0, spray: 0, lastShot: -10, spreadGrow: 0, snd1: false, snd2: false, snd3: false, boltSnd: false };

    this.baseFov = 75;   // v4.37：设置页可调视野（65~105）
    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = this.baseFov;
    this.recoverPitch = 0; this.recoverYaw = 0;
    this.swayX = 0; this.swayY = 0; this.kick = 0; this.recoilDir = 1; this.meleeAnim = 0;
    this.landDip = 0; this._sprintK = 0; this._leanK = 0; this._airK = 0;   // v4.35：落地缓冲 / 冲刺倾枪 / 横移侧倾 / 腾空姿态
    this.fireLatch = false;
    this.grenades = [];         // 飞行中的投掷物
    this.projectiles = null;    // v4.30：弹射物引擎（火箭弹 / 榴弹，由 main.js 注入）
    this.decoys = [];           // v3.7：诱饵弹（定时播假枪声）
    this.c4Plant = 0;           // v3.7：C4 埋设进度 0..1
    this._c4Tick = -1; this.stunT = 0;   // v3.7：震撼弹减速剩余秒数
    this.fireZones = [];        // 燃烧区域（用于结算伤害）
    this.mouse = { dx: 0, dy: 0, left: false, right: false };
    this.keys = new Set();
    this._fwd = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
    this._tmpV = new THREE.Vector3();

    this._bindInput();
  }

  /* -------------------------------- 输入 -------------------------------- */

  /* ── v4.6：姿态系统（点按 C 循环：站 → 蹲 → 趴 → 仰躺）与就座 ── */
  cyclePose() {
    if (this.sit) { this.standUp(); return; }
    // v4.38：双腿全断 → 站不起来，只能趴着爬
    if (this._legSevered && this._legSevered().both) {
      if (this.pose !== 'prone') this.setPose('prone');
      if (this.hud && this.hud.notify) this.hud.notify('🦵 双腿已断：站不起来，只能匍匐爬行', 'warn');
      return;
    }
    const seq = ['stand', 'crouch', 'prone', 'supine'];
    const cur = seq.indexOf(this.pose || 'stand');
    this.setPose(seq[(cur + 1) % seq.length]);
  }
  setPose(p) {
    if (!this.alive) return;
    // v4.38：双腿全断时任何「站 / 蹲」请求都强制变回匍匐（断一条腿仍可蹲，但站不起来时不再弹提示）
    let forced = false;
    if (this._legSevered && this._legSevered().both && p !== 'prone' && p !== 'supine') { if (this.pose !== 'prone') forced = true; p = 'prone'; }
    if (p !== 'stand' && p !== 'crouch' && this.sit) this.standUp();
    this.pose = p;
    const label = forced ? '🫃 双腿已断 —— 只能匍匐爬行' : p === 'crouch' ? '🧎 蹲下（再按 C 趴下）' : p === 'prone' ? '🫃 趴下（匍匐前进 · 再按 C 仰躺）' : p === 'supine' ? '😴 仰躺在地（几乎不能移动 · 再按 C 起身）' : '🧍 站立';
    if (this.hud && this.hud.notify) this.hud.notify(label, '');
    if (this.sfx && this.sfx.play && p !== 'stand') this.sfx.play('step', { vol: 0.25 });
  }
  standUp() {
    if (!this.sit) return false;
    const ex = this.sit.exit || { x: this.sit.x, z: this.sit.z, yaw: this.yaw };
    this.pos.x = ex.x; this.pos.z = ex.z; this.pos.y = ex.y !== undefined ? ex.y : (this.sit.sy !== undefined ? this.sit.sy : 0.02);   // v4.47：地下座椅起身保持所在楼层高度
    if (ex.yaw !== undefined) this.yaw = ex.yaw;
    this.sit = null; this.crouchT = 0; this.eyeH = Math.max(this.eyeH, 0.9);
    this.vel.set(0, 0, 0); this._px = ex.x; this._pz = ex.z; this._px = this.pos.x; this._pz = this.pos.z;   // v4.6：同步物理上一位置，避免起身瞬间被「位移反推速度」弹飞
    if (this.hud && this.hud.notify) this.hud.notify('🚶 起身', '');
    if (this.sfx && this.sfx.play) this.sfx.play('step', { vol: 0.3 });
    if (this.physics && this.char) this.physics.teleportCharacter && this.physics.teleportCharacter(this.char, this.pos.x, this.pos.y, this.pos.z);
    return true;
  }
  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      this.keys.add(e.code);
      if (!this.enabled || this.blocked()) return;
      if (this.buildActive) return;      // v2.0：建造模式里 R / 1-4 / Q / X 归搭建系统用（切蓝图 / 旋转）
      if (e.code === 'KeyR') { this.reload(); e.preventDefault(); }
      else if (e.code === 'Digit1') this.switchTo('primary');
      else if (e.code === 'Digit2') this.switchTo('secondary');
      else if (e.code === 'Digit3') this.switchTo('knife');
      else if (e.code === 'Digit4') this.cycleNade();
      else if (e.code === 'Digit5') this.switchTo('c4');
      else if (e.code === 'KeyQ') { const l = this.lastWeapon; if (l) this.switchTo(l); }
      else if (e.code === 'KeyX') { this.useSkill(); e.preventDefault(); }   // v1.9：职业技能
      else if (e.code === 'KeyC' && !e.repeat) { this.cyclePose(); }          // v4.6：点按 C 切换姿态 站 → 蹲 → 趴 → 仰躺；按住 Ctrl 仍是蹲
      else if (CHARM_SLOT_KEYS.includes(e.code)) {                                 // v4.7：徽章只有 2 个驱动键（槽1=G / 槽2=T），按槽位里的主动徽章蓄力
        const c = charmAtSlot(this.charms, CHARM_SLOT_KEYS.indexOf(e.code));
        if (c && this.startCharm(c.id)) e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (CHARM_SLOT_KEYS.includes(e.code)) this.releaseCharmByCode(e.code);      // v4.7：松开槽位键 = 释放该槽正在蓄力的徽章
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = false; this.mouse.right = false; this.cancelCharm(); });

    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || this.blocked()) return;
      if (document.pointerLockElement !== this.engine.canvas) return;
      this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0;
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.blocked()) return;
      if (document.pointerLockElement !== this.engine.canvas) return;
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) { this.mouse.right = true; this.onRightDown(); }
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouse.left = false; this.fireLatch = false; }
      if (e.button === 2) this.mouse.right = false;
    });
    document.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('wheel', (e) => {
      if (!this.enabled || this.blocked()) return;
      if (document.pointerLockElement !== this.engine.canvas) return;
      this.switchNext(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
  }

  onRightDown() {
    if (!this.alive || this.frozen) return;
    const def = WEAPONS[this.wstate.id];
    if (def.scope) {
      const st = this.wstate;
      if (st.reloading > 0 || st.drawing > 0) return;
      // v4.38：断臂无法举枪贴腮瞄准
      if (this._limbBlocksScope()) {
        if (this.hud && this.hud.notify && performance.now() > (this._limbTipT || 0)) { this._limbTipT = performance.now() + 1800; this.hud.notify('💪 手臂已断，无法举枪瞄准（右键开镜失效）', 'warn'); this.sfx.play('click', { vol: 0.5 }); }
        return;
      }
      this.scopeLevel = (this.scopeLevel + 1) % (def.scope.length + 1);
      this.scopeZoom = this.scopeLevel ? def.scope[this.scopeLevel - 1] : 1;
      this.sfx.play('scope', { vol: 0.8 });
      this.hud.setScope(this.scopeLevel, def);
    }
  }

  /* ------------------------------ 装备 / 弹药 ------------------------------ */

  resetLoadout() {
    const rd = this.roleDef();
    const st = (rd.start && (rd.start[this.team] || rd.start.T)) || {};
    const p = DEFAULT_PISTOL[this.team] || 'glock';
    const d = WEAPONS[p];
    this.loadout = { primary: null, secondary: { id: p, mag: d.mag, reserve: this.maxReserve(d) }, grenades: NEW_NADES(), c4: 0 };
    // v1.9：职业专属初始主武器 + 初始投掷物
    const pd = WEAPONS[st.primary];
    if (pd) this.loadout.primary = { id: st.primary, mag: pd.mag, reserve: this.maxReserve(pd) };
    if (st.nades) for (const k of NADE_ORDER) if (st.nades[k]) this.loadout.grenades[k] = st.nades[k];
    this.fireZones = []; this.decoys = [];
    this.c4Plant = 0; this.stunT = 0;
    this.skillT = 0; this.skillCd = 0;
  }

  /* ------------------------------ v3.0：阵地「弹药补给箱」补给 ------------------------------ */
  // 主 / 副武器备弹补满 + 弹匣装满；已有的投掷物补到携带上限（不凭空发新的手雷类型）
  resupply() {
    let changed = false;
    for (const k of ['primary', 'secondary']) {
      const w = this.loadout && this.loadout[k]; const d = w && WEAPONS[w.id];
      if (!w || !d) continue;
      const mx = this.maxReserve(d);
      if (w.reserve < mx) { w.reserve = mx; changed = true; }
      if (w.mag < d.mag) { w.mag = d.mag; changed = true; }
    }
    const g = this.loadout && this.loadout.grenades;
    if (g) {
      for (const k of NADE_ORDER) {
        if (!(g[k] > 0)) continue;
        const def = WEAPONS[k]; const max = (def && def.maxCarry) || 2;
        if (g[k] < max) { g[k] = max; changed = true; }
      }
    }
    if (changed) {
      if (this.wstate && this.wstate.ammo) { const d = WEAPONS[this.wstate.id]; if (d && this.hud) this.hud.setWeapon(d, this.wstate.ammo.mag, this.wstate.ammo.reserve); }
      if (g && this.hud) this.hud.setGrenades(g, this.current);
    }
    return changed;
  }

  /* ------------------------------ v3.1：功能道具 ------------------------------ */
  // 锁定「特定敌方人员」：优先准星前方 45° 内最近的敌人，否则全场最近；excludeId = 换目标时不重复
  pickCompassTarget(excludeId = null) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let best = null, bs = Infinity;
    for (const r of this.remote.players.values()) {
      if (!r.alive || r.inVehicle || r.cop) continue;
      if (r.info.team === this.team) continue;
      if (excludeId && r.id === excludeId) continue;
      const dx = r.x - this.pos.x, dz = r.z - this.pos.z; const d = Math.hypot(dx, dz);
      if (d > 240) continue;
      const dot = (dx * fx + dz * fz) / Math.max(0.001, d);
      const score = d * (dot > 0.7 ? 0.6 : dot > 0 ? 0.85 : 1.25);
      if (score < bs) { bs = score; best = r; }
    }
    return best ? { id: best.id, name: best.info.name || '敌方人员' } : null;
  }

  breakCloak() {
    if (this.cloakT <= 0) return;
    this.cloakT = 0;
    if (this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 });
    this.hud.notify('◌ 光学迷彩解除：开火现形', 'warn');
  }

  useFuncItem(id) {
    if (!this.alive || this.frozen) return { ok: false, why: '现在无法使用道具' };
    const inVehMatters = { sky_lock: 1, glider: 1, grapple: 1 };
    if (this.inVehicle && inVehMatters[id]) return { ok: false, why: '载具里不能使用这个道具' };
    const ok = (msg, sfx = 'pickup') => { this.hud.notify(msg, 'kill'); this.sfx.play(sfx, { vol: 0.8 }); return { ok: true }; };

    if (id === 'compass') {
      if (this.compassT > 0 && this.compassTarget) { const cur = this.remote.players.get(this.compassTarget); if (cur && cur.alive) { /* 再次使用 = 换下一个目标 */ } }
      const t = this.pickCompassTarget(this.compassT > 0 ? this.compassTarget : null);
      if (!t) return { ok: false, why: '没有可锁定的敌方人员（附近 240m 内没有敌人）' };
      this.compassTarget = t.id; this.compassT = 30; this.compassMax = 30;
      return ok(`◎ 猎犬指南针锁定「${t.name}」：屏幕罗盘指路 + 雷达金色菱形（30 秒）`, 'buy');
    }
    if (id === 'sky_lock') {
      if (this.hoverT > 0) return { ok: false, why: '御空锁正在生效中' };
      if (this.onGround) { this.vel.y = 6.0; this.onGround = false; }     // 地面使用：先轻跃再悬停
      else if (this.vel.y < 0) this.vel.y = 0;
      this.hoverT = 1.0; this.jumpHeld = true; this.gliderT = 0;
      return ok('⇪ 御空锁：空中悬浮 1 秒（重力失效）', 'jump');
    }
    if (id === 'glider') {
      this.gliderT = 12;
      return ok('⌃ 滑翔翼展开：12 秒内缓降（下落速度封顶 1.6m/s）', 'draw');
    }
    if (id === 'grapple') {
      if (this.grappleT > 0) return { ok: false, why: '抓钩还在拉拽中' };
      const o = this.getEyePos(new THREE.Vector3()); const d = this.getForward(new THREE.Vector3());
      const hit = this.map.raycast(o, d, 28);
      if (!hit || hit.t < 2.2) return { ok: false, why: '抓钩没钩到 28m 内的表面（把准星对准墙 / 屋顶 / 高架桥）' };
      const n = hit.normal || [0, 1, 0], pt = hit.point;
      this.grapple = { x: pt[0] + n[0] * 0.8, y: pt[1] + 1.3, z: pt[2] + n[2] * 0.8 };
      this.grappleT = 0.7; this.hoverT = 0; this.gliderT = 0; this.onGround = false;
      return ok(`↗ 磁力抓钩命中 ${hit.t.toFixed(1)}m：拉拽中`, 'draw');
    }
    if (id === 'cloak') {
      this.cloakT = 10;
      if (this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 10 });
      return ok('◌ 光学迷彩启动：隐身 10 秒（开火会立刻现形）', 'buy');
    }
    if (id === 'pulse_radar') {
      this.scanT = 10; this.scanR = 50;
      return ok('◉ 脉冲雷达启动：10 秒内 50m 内所有敌人雷达显形', 'buy');
    }
    if (id === 'lockpick') {
      this.lootBoostT = 60;
      return ok('⚿ 电子开锁器接入：60 秒内搜刮读条时间减半', 'unlock');
    }
    if (id === 'stim') {
      this.applyHeal(35, 0); this.adrenT = Math.max(this.adrenT || 0, 8); this.addRegen(8);   // v4.0：同时持续再生
      const n = this.cureDebuffs();   // v4.0：强心针解除全部负面状态
      return ok(`↯ 强心针：+35 生命，8 秒移速 +25% · 持续再生${n ? ` · 清除 ${n} 项负面状态` : ''}`, 'pickup');
    }
    if (id === 'spring_boots') {
      this.bootsT = 15;
      return ok('⤒ 弹簧战靴：15 秒内跳跃高度 +45%', 'jump');
    }
    if (id === 'aegis') {
      this.guardT = 6; this.applyHeal(0, 70);
      return ok('⬡ 应急护盾展开：+70 护甲，6 秒内受伤 -35%', 'buy');
    }
    return { ok: false, why: '未知的功能道具' };
  }

  /* ══════════════════════════ v3.5：徽章系统（技能即徽章） ══════════════════════════ */
  maxReserve(def) { return Math.round((def.reserve || 0) * ((this.chPass && this.chPass.reserveMul) || 1) * (this.team === 'CT' ? 1.4 : 1)); }   // v4.23：CT 制式备弹 +40%   // 弹药徽章：备弹上限 +40%

  syncCharms() { if (this.netSend) this.netSend({ t: 'charms', list: this.charms.slice(0, MAX_CHARMS) }); }

  recomputeCharms() {
    const prev = this.chPass || computePassives([]);
    this.chPass = computePassives(this.charms);
    if (this.loadout && prev.reserveMul !== this.chPass.reserveMul) {
      for (const k of ['primary', 'secondary']) {
        const w = this.loadout[k]; const d = w && WEAPONS[w.id]; if (!w || !d) continue;
        const mx = this.maxReserve(d);
        w.reserve = this.chPass.reserveMul > prev.reserveMul ? mx : Math.min(w.reserve, mx);
      }
      this.syncHudAmmo();
    }
  }

  equipCharm(id) {
    const c = CHARM_MAP[id];
    if (!c) return { ok: false, why: '未知徽章' };
    if (this.charms.includes(id)) return { ok: false, why: '已经佩戴了这枚徽章' };
    if (this.charms.length >= MAX_CHARMS) return { ok: false, why: `最多佩戴 ${MAX_CHARMS} 枚徽章（先在背包徽章栏里点一枚卸下）` };
    this.charms.push(id);
    this.recomputeCharms(); this.syncCharms();
    const tip = c.kind === 'active' ? `装在徽章槽 ${this.charms.length}（按住 ${CHARM_SLOT_LABELS[this.charms.length - 1]} 蓄力，松开释放）` : c.short;
    return { ok: true, msg: `已装上「${c.name}」：${tip}` };
  }

  unequipCharm(id) {
    const i = this.charms.indexOf(id);
    if (i < 0) return { ok: false, why: '没有佩戴这枚徽章' };
    this.charms.splice(i, 1);
    if (this.charmUse && (this.charmUse.id === id || this.charms[this.charmUse.slot] !== this.charmUse.id)) this.cancelCharm();   // v4.7：卸下或槽位前移导致按键变化 → 取消蓄力
    this.recomputeCharms(); this.syncCharms();
    return { ok: true, msg: `已卸下「${CHARM_MAP[id].name}」（放回背包）` };
  }

  // 击杀回复（血玉徽章）：本地结算的击杀（单机 / NPC / 警员）用；联机击杀玩家由服务器结算
  _charmKillHeal() {
    const kh = (this.chPass && this.chPass.killHeal) || 0;
    if (kh <= 0 || !this.alive || this.hp >= 100 || this.hp <= 0) return;
    const before = this.hp;
    this.applyHeal(kh, 0);
    if (this.solo || !this.netSend) { if (this.hp > before) this.hud.notify(`❤ 血玉徽章：击杀回复 +${this.hp - before} 生命`, 'kill'); }
    else this.hud.notify(`❤ 血玉徽章：击杀回复 +${kh} 生命`, 'kill');
  }

  /* ---------- 主动技能：按住蓄力 → 松开释放 ---------- */
  startCharm(id) {
    if (!this.alive || this.frozen || this.inVehicle || this.dash) return false;
    if (this.hasStatus('stun') || this.hasStatus('knockdown') || this.hasStatus('concuss')) { this.hud.notify('当前状态无法蓄力（眩晕 / 倒地 / 脑震荡）', 'warn'); return false; }
    const c = CHARM_MAP[id];
    if (!c || c.kind !== 'active' || !this.charms.includes(id)) return false;
    if (this.charmUse) return false;
    const cd = this.charmCd[id] || 0;
    if (cd > 0) { this.hud.notify(`${c.name} 冷却中（${Math.ceil(cd)} 秒）`, 'warn'); this.sfx.play('deny', { vol: 0.5 }); return false; }
    this.charmUse = { id, slot: this.charms.indexOf(id), t: 0, max: c.charge, tick: 0, snd: 0, healed: 0, fullSnd: false };   // v4.7：记住槽位
    this.sfx.play('charge', { vol: 0.6 });
    return true;
  }

  cancelCharm() {
    if (!this.charmUse) return;
    this.charmUse = null;
    if (this.hud && this.hud.setCharge) this.hud.setCharge(0, null);
  }

  releaseCharmByCode(code) {
    const slot = CHARM_SLOT_KEYS.indexOf(code); if (slot < 0) return;
    const c = charmAtSlot(this.charms, slot);
    if (!c || !this.charmUse || this.charmUse.id !== c.id) return;
    this.releaseCharm();
  }

  releaseCharm() {
    const u = this.charmUse; if (!u) return;
    this.charmUse = null;
    if (this.hud && this.hud.setCharge) this.hud.setCharge(0, null);
    const c = CHARM_MAP[u.id]; if (!c) return;
    const frac = Math.max(0, Math.min(1, u.t / u.max));
    if (u.id === 'ch_mend') {                        // 回春：引导型，至少引导一小会儿才进冷却
      if (u.healed <= 0 && u.t < 0.15) return;
      this.charmCd[u.id] = c.cd * (this.chPass.cdMul || 1);
      if (u.healed > 0) this.hud.notify(`💚 回春徽章：共回复 ${u.healed} 生命`, 'kill');
      return;
    }
    if (frac < (c.minFrac || 0.12)) { this.sfx.play('deny', { vol: 0.4 }); return; }    // 蓄力太短：取消，不进冷却
    this.charmCd[u.id] = c.cd * (this.chPass.cdMul || 1);
    if (u.id === 'ch_quake') this._castQuake(frac);
    else if (u.id === 'ch_blitz') this._castBlitz(frac);
    else if (u.id === 'ch_ward') this._castWard(frac);
    else if (u.id === 'ch_rail') this._castRail(frac);
    else if (u.id === 'ch_fury') this._castFury(frac);
  }

  _updateCharms(dt, time) {
    for (const k in this.charmCd) if (this.charmCd[k] > 0) this.charmCd[k] = Math.max(0, this.charmCd[k] - dt);
    if (this.wardT > 0) this.wardT = Math.max(0, this.wardT - dt);
    if (this.furyT > 0) this.furyT = Math.max(0, this.furyT - dt);
    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);
    // 冲刺中：残影 + 碰到的敌人吃伤害
    if (this.dash) {
      const d = this.dash; d.t -= dt;
      d.trail = (d.trail || 0) - dt;
      if (d.trail <= 0) { d.trail = 0.035; this.effects.dashGhost && this.effects.dashGhost(this.pos, this.yaw, 0x5fd7ff); }
      const list = [];
      if (d.dmg > 0) for (const t of this._enemiesInRadius(this.pos.x, this.pos.y + 0.6, this.pos.z, 1.7, 2.4)) {
        if (d.hit.has(t.r.id)) continue;
        d.hit.add(t.r.id); list.push({ r: t.r, dmg: d.dmg });
      }
      if (list.length) { this._skillDamage(list, { weapon: 'ch_blitz', ap: 0.9 }); this.sfx.play('knife_hit', { vol: 0.8 }); }
      if (d.t <= 0) this.dash = null;
    }
    const u = this.charmUse;
    if (u) {
      const c = CHARM_MAP[u.id];
      if (!this.alive || this.frozen || this.charms[u.slot] !== u.id) { this.cancelCharm(); }   // v4.7：卸下/换槽立即中断蓄力
      else {
        u.t = Math.min(u.max, u.t + dt);
        const k = u.t / u.max;
        if (this.hud && this.hud.setCharge) this.hud.setCharge(k, c);      // 屏幕中下方蓄力条
        u.snd -= dt;
        if (u.snd <= 0) {
          u.snd = 0.15;
          this.effects.charmCharge && this.effects.charmCharge(this.pos, k, c.color || 0xffb347, u.id);
          if (k < 0.98) this.sfx.play('charge_tick', { vol: 0.3 + 0.35 * k, rate: 0.75 + k * 0.7 });
          else if (!u.fullSnd) { u.fullSnd = true; this.sfx.play('charge_full', { vol: 0.8 }); }
        }
        if (c.channel) {                             // 回春：按住期间每 0.5 秒回 12 生命（满 2 秒共 48）
          u.tick += dt;
          if (u.tick >= 0.5) {
            u.tick -= 0.5;
            if (this.hp < 100 && this.hp > 0) { const before = this.hp; this.applyHeal(12, 0); u.healed += (this.solo || !this.netSend) ? Math.min(12, this.hp - before) : 12; this.effects.healPuff && this.effects.healPuff(this.pos); }
            this.sfx.play('pickup', { vol: 0.45 });
          }
          if (u.t >= u.max) this.releaseCharm();
        }
      }
    }
    if (this.hud && this.hud.updateCharms) this.hud.updateCharms(this, dt);
  }

  // 范围内的敌方目标（真人玩家 / NPC / 警员）
  _enemiesInRadius(cx, cy, cz, radius, maxDy = 3.0) {
    const out = [];
    this.remote.forEach((r) => {
      if (!r.alive || r.inVehicle) return;
      if (!(r.cop || r.npc || r.info.team !== this.team)) return;
      if (Math.abs((r.y + 0.9) - cy) > maxDy) return;
      const d = Math.hypot(r.x - cx, r.z - cz);
      if (d > radius) return;
      out.push({ r, d });
    });
    return out;
  }

  _skillDamage(list, opts = {}) {
    if (!list || !list.length) return;
    const local = [], net = [];
    for (const t of list) (this.solo || t.r.cop || t.r.npc ? local : net).push(t);
    for (const t of local) {
      const dmg = Math.max(1, Math.round(t.dmg));
      const res = this.remote.soloDamage(t.r.id, dmg, { part: 'body', dmg });
      if (res) {
        this.hud.damageNumber && this.hud.damageNumber([t.r.x, t.r.y + 1.3, t.r.z], dmg, false);
        if (res.killed) { this.sfx.play('kill', { vol: 0.8 }); this._charmKillHeal(); }
      }
    }
    if (net.length && this.netSend) {
      this.netSend({ t: 'skillHit', weapon: opts.weapon || 'charm', ap: opts.ap || 0.9, targets: net.map(t => ({ id: t.r.id, dmg: Math.max(1, Math.round(t.dmg)), part: 'body' })) });
    }
  }

  _destructArea(cx, cy, cz, radius, dmg) {
    const ds = this.destruct; if (!ds || !ds.pieces) return;
    for (const p of ds.pieces.values()) {
      if (!p || p.destroyed || !p.box) continue;
      const b = p.box;
      const px = (b.minX + b.maxX) / 2, py = (b.minY + b.maxY) / 2, pz = (b.minZ + b.maxZ) / 2;
      if (Math.hypot(px - cx, py - cy, pz - cz) > radius) continue;
      try { ds.damage(p, dmg, { src: 'collapse' }); } catch (e) {}
    }
  }

  _castQuake(frac) {
    const radius = 3.2 + 4.6 * frac, dmg = 20 + 70 * frac;
    const cx = this.pos.x, cy = this.pos.y + 0.4, cz = this.pos.z;
    this.effects.shockwave && this.effects.shockwave([cx, this.pos.y + 0.1, cz], radius, 0xffb347);
    this.sfx.play('charm_quake', { vol: 1.0 });
    this.effects.shake = Math.max(this.effects.shake, 0.5 + frac * 0.4);
    if (this.netSend) this.netSend({ t: 'fx', kind: 'charm_quake', x: cx, y: this.pos.y, z: cz, r: radius });
    const list = [];
    for (const t of this._enemiesInRadius(cx, cy, cz, radius, 3.2)) {
      const f = Math.pow(Math.max(0, 1 - t.d / radius), 0.7);
      list.push({ r: t.r, dmg: dmg * (0.45 + 0.55 * f) });
      if (t.r.npc || t.r.cop) {
        const dx = t.r.x - cx, dz = t.r.z - cz, hl = Math.hypot(dx, dz) || 1;
        const kpdf = (4 + 7 * frac) * f;
        if (t.r.knock) { t.r.knock.x += dx / hl * kpdf; t.r.knock.z += dz / hl * kpdf; t.r.knock.t = 0.3; }
      }
    }
    this._skillDamage(list, { weapon: 'ch_quake', ap: 0.9 });
    this._destructArea(cx, cy, cz, radius, 55 + 75 * frac);
    if (this.onGround) { this.vel.y = Math.max(this.vel.y, 2.0 + frac); this.onGround = false; }
  }

  _castBlitz(frac) {
    if (this._stBlocksDash()) return;
    const dist = 4.5 + 11 * frac;
    const dur = 0.16 + 0.1 * frac;
    const dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw);
    this.dash = { t: dur, max: dur, dx, dz, speed: dist / dur, dmg: 25 + 20 * frac, hit: new Set(), trail: 0 };
    this.invulnT = Math.max(this.invulnT, dur + 0.15);
    this.vel.y = 0; this.onGround = false; this.hoverT = 0;
    this.effects.dashBurst && this.effects.dashBurst(this.pos, 0x5fd7ff);
    this.sfx.play('charm_blitz', { vol: 0.95 });
    if (this.netSend) this.netSend({ t: 'fx', kind: 'charm_blitz', x: this.pos.x, y: this.pos.y, z: this.pos.z, dx, dz, d: dist });
  }

  _castWard(frac) {
    const armor = Math.round(20 + 45 * frac), dur = 5 + 2 * frac;
    this.wardT = dur; this.applyHeal(0, armor);
    this.effects.wardBurst && this.effects.wardBurst(this.pos, 0xffd86b, dur);
    this.sfx.play('charm_ward', { vol: 0.95 });
    if (this.netSend) this.netSend({ t: 'fx', kind: 'charm_ward', x: this.pos.x, y: this.pos.y, z: this.pos.z, dur });
    this.hud.notify(`🛡 圣盾徽章：+${armor} 护甲 · ${dur.toFixed(1)} 秒内受伤 -25%`, 'kill');
  }

  _castRail(frac) {
    const eye = this.getEyePos(new THREE.Vector3());
    const dir = this.getForward(new THREE.Vector3());
    const MAXD = 70;
    const wall = this.map.raycast(eye, dir, MAXD);
    const wallT = wall ? wall.t : MAXD;
    const end = [eye.x + dir.x * wallT, eye.y + dir.y * wallT, eye.z + dir.z * wallT];
    const dmg = 30 + 90 * frac;
    this.effects.beam && this.effects.beam([eye.x + dir.x * 0.6, eye.y - 0.14 + dir.y * 0.6, eye.z + dir.z * 0.6], end, 0xff7a59, 0.28 + frac * 0.12);
    if (wall) { this.effects.explosion([end[0], end[1] + 0.15, end[2]], 1.8 + frac * 1.6); this._destructArea(end[0], end[1], end[2], 2.2, 60 + 60 * frac); }
    this.sfx.play('charm_rail', { vol: 1.0 });
    this.effects.shake = Math.max(this.effects.shake, 0.45 + frac * 0.2);
    if (this.netSend) this.netSend({ t: 'fx', kind: 'charm_rail', fx: eye.x, fy: eye.y - 0.14, fz: eye.z, tx: end[0], ty: end[1], tz: end[2] });
    const list = [];
    this.remote.forEach((r) => {
      if (!r.alive || r.inVehicle) return;
      if (!(r.cop || r.npc || r.info.team !== this.team)) return;
      const rx = r.x - eye.x, ry = r.y + 1.0 - eye.y, rz = r.z - eye.z;
      const t = rx * dir.x + ry * dir.y + rz * dir.z;
      if (t < 0.4 || t > wallT + 1.2) return;
      const px = rx - dir.x * t, py = ry - dir.y * t, pz = rz - dir.z * t;
      if (Math.hypot(px, py, pz) > 1.15) return;
      list.push({ r, dmg });
    });
    this._skillDamage(list, { weapon: 'ch_rail', ap: 1.0 });
  }

  _castFury(frac) {
    const dur = Math.round((6 + 3 * frac) * 10) / 10;
    this.furyT = dur;
    this.effects.furyAura && this.effects.furyAura(this.pos, 0xff4d4d, dur);
    this.sfx.play('charm_fury', { vol: 0.95 });
    if (this.netSend) this.netSend({ t: 'fx', kind: 'charm_fury', x: this.pos.x, y: this.pos.y, z: this.pos.z, dur });
    this.hud.notify(`🔥 血怒：${dur.toFixed(0)} 秒内移速 +22% · 射速 +30% · 换弹 +30%`, 'kill');
  }

  /* ------------------------------ v1.9：职业 / 技能 ------------------------------ */
  roleDef() { return ROLES[this.role] || ROLES[DEFAULT_ROLE]; }
  setRole(id) { if (ROLES[id]) { this.role = id; this.skillT = 0; this.skillCd = 0; if (this.hud && this.hud._updateSkillHud) this.hud._updateSkillHud(); } }
  canRoleUse(id) { if (id === 'c4' || id === 'rpg7' || id === 'm79') return true; const rd = this.roleDef(); return !rd.weapons || rd.weapons.indexOf(id) >= 0; }   // v3.7：C4 不限职业（仅 T 可携带）

  useSkill() {
    if (!this.alive || this.frozen || this.inVehicle) return { ok: false, why: '现在不能使用技能' };
    const rd = this.roleDef(), sk = rd.skill;
    if (this.skillCd > 0) { this.hud.notify(`${sk.name} 冷却中（${Math.ceil(this.skillCd)} 秒）`, 'warn'); return { ok: false, why: '冷却中' }; }
    if (rd.id === 'medic') {
      if (this.hp >= 100) { this.hud.notify('生命值已满，不需要急救', ''); return { ok: false, why: '生命已满' }; }
      const heal = Math.min(50, 100 - this.hp);
      this.skillCd = sk.cd * (this.chPass.skillCdMul || 1); this.skillMax = this.skillCd;
      this.applyHeal(heal, 0);
      this.hud.notify(`战地急救 +${heal} HP`, 'kill');
      this.sfx.play('pickup', { vol: 0.8 });
      return { ok: true };
    }
    if (rd.id === 'breacher') {
      if (!this.loadout.grenades.he) { this.hud.notify('需要至少 1 颗高爆手雷（商店买 HE，按 4 切换）', 'warn'); return { ok: false, why: '没有 HE' }; }
      this.skillT = sk.dur; this.skillCd = sk.cd * (this.chPass.skillCdMul || 1); this.skillMax = this.skillCd;
      this.hud.notify(`高爆改装就绪：${sk.dur} 秒内投出的下一颗 HE 伤害 +60% · 范围 +30%`, 'kill');
      this.sfx.play('buy', { vol: 0.8 });
      return { ok: true };
    }
    this.skillT = sk.dur; this.skillCd = sk.cd * (this.chPass.skillCdMul || 1); this.skillMax = this.skillCd;
    if (rd.id === 'assault' && this._stBlocksDash()) { this.skillT = 0; this.skillCd = 0; this.hud.notify('当前状态无法冲刺（眩晕 / 倒地 / 脑震荡 / 冻伤 / 燃烧中）', 'warn'); return { ok: false, why: '状态限制' }; }
    if (rd.id === 'assault') this.hud.notify(`${sk.name}：移速 +35% · 换弹 +35%（${sk.dur} 秒）`, 'kill');
    else if (rd.id === 'sniper') this.hud.notify(`${sk.name}：扩散 / 后坐力 -70%（${sk.dur} 秒）`, 'kill');
    else if (rd.id === 'scout') this.hud.notify(`${sk.name}：35m 内敌人 / 警员已显形（${sk.dur} 秒）`, 'kill');
    this.sfx.play('pickup', { vol: 0.8 });
    return { ok: true };
  }

  ammoOf(key) {
    if (key === 'primary') return this.loadout.primary;
    if (key === 'secondary') return this.loadout.secondary;
    return null;
  }

  switchTo(key, force = false) {
    if (!force && key === this.current) return;
    if (!this.alive && !force) return;
    const def0 = WEAPONS[this.wstate.id];
    if (def0 && this.wstate.ammo) { /* 弹药已经实时写在 loadout 对象里 */ }
    let id, ammo = null;
    if (key === 'knife') id = 'knife';
    else if (key === 'primary' || key === 'secondary') {
      const w = this.loadout[key]; if (!w) return;
      id = w.id; ammo = w;
    } else if (key.startsWith('nade:')) {
      const g = key.slice(5); if (!this.loadout.grenades[g]) return; id = g;
    } else if (key === 'c4') {
      if (!this.loadout.c4) return; id = 'c4';
    } else return;

    const def = WEAPONS[id];
    this.lastWeapon = this.current;
    this.current = key;
    this.wstate = {
      id, key, ammo, reloading: 0, reloadingTotal: Math.max(0.3, def.reload || 1) * this._limbReloadMul(), drawing: (def.draw || 0.5) * ((this.role === 'assault' && this.skillT > 0) ? 0.65 : 1) * (this.chPass.draw || 1) * this._limbDrawMul(), drawTotal: (def.draw || 0.5) * ((this.role === 'assault' && this.skillT > 0) ? 0.65 : 1) * (this.chPass.draw || 1) * this._limbDrawMul(),
      nextShot: 0, cycleUntil: 0, spray: 0, lastShot: -10, spreadGrow: 0, snd1: false, snd2: false, snd3: false, boltSnd: false,
    };
    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = this.baseFov || 75; this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    this.hud.setScope(0, def);

    if (this.vm) this.camera.remove(this.vm);
    let vm = this.vms.get(id);
    if (!vm) { vm = createViewModel(id); this.vms.set(id, vm); }
    this.vm = vm; this.camera.add(vm);
    this.vm.visible = !!this.alive;          // v2.3：阵亡期间在商店换枪不显示第一人称枪模
    this.sfx.play('draw', { vol: 0.65 });
    this.hud.setWeapon(def, ammo ? ammo.mag : 0, ammo ? ammo.reserve : 0);
    this.hud.setGrenades(this.loadout.grenades, this.current);
  }

  cycleNade() {
    const g = this.loadout.grenades;
    for (const k of NADE_ORDER) {
      if (g[k] > 0 && this.current !== 'nade:' + k) { this.switchTo('nade:' + k); return; }
    }
  }

  switchNext(dir) {
    const list = [];
    if (this.loadout.primary) list.push('primary');
    if (this.loadout.secondary) list.push('secondary');
    list.push('knife');
    for (const k of NADE_ORDER) if (this.loadout.grenades[k] > 0) list.push('nade:' + k);
    if (this.loadout.c4) list.push('c4');
    let i = list.indexOf(this.current);
    if (i < 0) i = 0;
    const n = (i + dir + list.length) % list.length;
    this.switchTo(list[n]);
  }

  reload() {
    const st = this.wstate, def = WEAPONS[st.id];
    if (!this.alive || this.frozen) return;
    if (def.type === 'knife' || def.type === 'grenade' || def.type === 'c4') return;
    if (st.reloading > 0 || st.drawing > 0 || !st.ammo) return;
    if (st.ammo.mag >= def.mag || st.ammo.reserve <= 0) return;
    let rlMul = (this.role === 'assault' && this.skillT > 0) ? 0.65 : 1;    // v1.9 疾风冲刺：换弹 +35%
    rlMul *= (this.chPass.reload || 1) * (this.furyT > 0 ? 0.7 : 1);        // v3.5 猎手徽章 / 血怒
    rlMul *= this._limbReloadMul();   // v4.38：断臂 / 双臂全断 → 换弹明显变慢（单手压弹匣 / 单手装弹）
    st.reloading = def.reload * rlMul; st.reloadingTotal = st.reloading;
    st.snd1 = st.snd2 = st.snd3 = false;
    // v4.35：记下本次要装的弹数（霰弹逐发循环 / 动作编排用），换弹中途不因 ammo 变化而抖动
    st.reloadNeed = Math.max(1, Math.min(def.mag - st.ammo.mag, st.ammo.reserve));
    st.shellSnd = 0; st.reloadKind = reloadKind(def);
    this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, def);
  }

  /* ------------------------------- 购买 ------------------------------- */

  canBuy(item) {
    if (item === 'c4') {   // v3.7：C4 炸弹（T 专属 · 经典团战 / 单机）
      if (!this.solo && this.team !== 'T') return { ok: false, why: '只有恐怖分子 T 能携带 C4（CT 负责拆弹）' };
      if (!this.solo && this.G && this.G.mode && this.G.mode !== 'classic') return { ok: false, why: 'C4 仅在经典团战 / 训练场 / 故事模式可用' };
      if (this.loadout.c4) return { ok: false, why: '已经带着 C4 了' };
      return this.money >= 800 ? { ok: true } : { ok: false, why: '金钱不足' };
    }
    const def = WEAPONS[item];
    if (def) {
      if (!this.solo && def.team && def.team !== this.team) return { ok: false, why: '该阵营不可购买' };
      if (!this.canRoleUse(item)) return { ok: false, why: `「${this.roleDef().name}」不能使用该武器` };   // v1.9：职业武器限制
      if (this.money < def.price) return { ok: false, why: '金钱不足' };
      if (def.slot === 'grenade') {
        let total = 0; for (const k of NADE_ORDER) total += this.loadout.grenades[k];
        if (total >= 5) return { ok: false, why: '投掷物已满（最多 5 个）' };
        if (this.loadout.grenades[item] >= def.maxCarry) return { ok: false, why: '该投掷物已达上限' };
      }
      return { ok: true };
    }
    if (item === 'c4') {
      if (!this.solo && this.team !== 'T') return { ok: false, why: '只有恐怖分子 T 能携带 C4（CT 负责拆弹）' };
      if (this.loadout.c4) return { ok: false, why: '已经带着 C4 了' };
      return this.money >= 800 ? { ok: true } : { ok: false, why: '金钱不足' };
    }
    if (item === 'kevlar') return this.armor >= 100 ? { ok: false, why: '已有护甲' } : this.money >= 650 ? { ok: true } : { ok: false, why: '金钱不足' };
    if (item === 'helmet') return this.helmet ? { ok: false, why: '已有头盔' } : this.money >= 1000 ? { ok: true } : { ok: false, why: '金钱不足' };
    return { ok: false, why: '无此商品' };
  }

  buy(item) {
    // v2.3：阵亡等待重生（30 秒）期间也可以购买 —— 武器进背包 / 护甲头盔在重生时带入
    const c = this.canBuy(item);
    if (!c.ok) return c;
    const def = WEAPONS[item];
    if (def) {
      if (def.slot === 'primary' || def.slot === 'secondary') {
        this.loadout[def.slot] = { id: item, mag: def.mag, reserve: def.reserve };
        this.switchTo(def.slot);
      } else if (def.slot === 'grenade') {
        this.loadout.grenades[item]++;
        this.hud.setGrenades(this.loadout.grenades, this.current);
      } else if (def.slot === 'c4') {
        this.loadout.c4 = 1;
        this.switchTo('c4');
      }
      this.money -= def.price;
      if (this.solo) this.hud.setMoney(this.money);
      else if (this.netSend) this.netSend({ t: 'buy', item });
      this.sfx.play('buy', { vol: 0.8 });
      return { ok: true };
    }
    if (item === 'kevlar' || item === 'helmet') {
      const price = item === 'kevlar' ? 650 : 1000;
      this.money -= price;
      if (this.solo) { this.armor = 100; if (item === 'helmet') this.helmet = true; this.hud.setVital(this.hp, this.armor, this.helmet); this.hud.setMoney(this.money); }
      else if (this.netSend) this.netSend({ t: 'buy', item });
      this.sfx.play('buy', { vol: 0.8 });
      return { ok: true };
    }
    return { ok: false, why: '无此商品' };
  }

  /* ------------------------------ 朝向 / 工具 ------------------------------ */

  getForward(out = this._fwd) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    return out.set(-sy * cp, sp, -cy * cp);
  }
  getRight(out = this._right) { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  getUp(out = this._up) { return this.getForward(out.crossVectors(this.getRight(new THREE.Vector3()), this.getForward(new THREE.Vector3())).normalize().negate()); }
  getEyePos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z); }

  /* ------------------------------- 回合状态 ------------------------------- */

  spawnAt(x, y, z, yaw, reset = true, respawn = false) {
    if (this.inVehicle && this.vehicles) this.vehicles.exit(true, true);
    if (respawn) {                       // v2.3：阵亡 30 秒后重生 —— 保留武器（补满弹药），护甲/头盔由 setVital 带入
      for (const k of ['primary', 'secondary']) {
        const w = this.loadout[k]; const d = w && WEAPONS[w.id];
        if (w && d) { w.mag = d.mag; w.reserve = this.maxReserve(d); }
      }
      this.grenades = [];
    }
    this.pos.set(x, y, z); this.vel.set(0, 0, 0);
    this.skillT = 0; this.skillCd = 0;                                   // v1.9：重生清空技能计时
    this.compassT = 0; this.compassTarget = null; this.hoverT = 0; this.gliderT = 0; this.cloakT = 0; this.scanT = 0;
    this.lootBoostT = 0; this.bootsT = 0; this.guardT = 0; this.grappleT = 0; this.grapple = null;   // v3.1：重生清空功能道具状态
    this.cancelCharm(); this.dash = null; this.wardT = 0; this.furyT = 0; this.invulnT = 0;          // v3.5：清空徽章技能进行中状态（已佩戴徽章保留）
    this.abJumps = 0; this.abDashCd = 0; this.abDashHeld = false;   // v4.18：重生清空二段跳 / 冲刺冷却（能力本身保留）
    if (this.char) this.physics.teleportCharacter(this.char, x, y, z);
    this._px = x; this._pz = z;
    this.yaw = yaw || 0; this.pitch = 0; this.onGround = true; this.crouch = false; this.crouchT = 0; this.eyeH = 1.66;
    this.pose = 'stand'; this.sit = null; this.ride = null; this.elevator = null;   // v4.6：重生恢复站姿 / 清除就座；v4.17：清列车乘坐；v4.47：清电梯乘坐 this.aaman = false;
    this.recoverPitch = 0; this.recoverYaw = 0; this.alive = true; this.hp = 100;
    this.wounds = {}; this.severedLocal = {}; this.painFx = 0; this.painRoll = 0; this.heartT = 0;   // v3.9：重生清除疼痛 / 断肢
    this.st = {}; this.regenT = 0; this.kdK = 0; this._stCoughT = 0;                                   // v4.0：重生清除全部状态 / 持续伤害
    if (this.hud && this.hud.clearBlood) this.hud.clearBlood();
    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = this.baseFov || 75;
    this.grenades = []; this.fireZones = []; this.decoys = [];
    this.c4Plant = 0; this.stunT = 0; this._c4Tick = -1;
    if (reset) { this.resetLoadout(); }
    const first = this.loadout.primary ? 'primary' : 'secondary';
    if (!this.loadout.secondary && !this.loadout.primary) { this.resetLoadout(); }
    this.current = '__none__';
    this.switchTo(this.loadout.primary ? 'primary' : 'secondary', true);
    this.hud.hideDeath();
    this.hud.setVital(this.hp, this.armor, this.helmet);
    this.hud.setMoney(this.money);
    this.hud.setGrenades(this.loadout.grenades, this.current);
  }

  setVital(hp, armor, helmet, alive) {
    this.hp = hp; this.armor = armor; this.helmet = !!helmet;
    this.hud.setVital(hp, armor, this.helmet);
    if (alive === false && this.alive) this.die('', '', false);
    else if (alive) { if (!this.alive) { this.alive = true; this.hud.hideDeath(); } }
  }
  setMoney(v) { this.money = v; this.hud.setMoney(v); }

  // —— v1.2 物品 / 商店系统用到的接口 ——
  applyHeal(hp = 0, armor = 0) {
    if (this.solo || !this.netSend) {
      if (hp) this.hp = Math.min(100, this.hp + hp);
      if (armor) this.armor = Math.min(100, this.armor + armor);
      this.hud.setVital(this.hp, this.armor, this.helmet);
    } else {
      this.netSend({ t: 'heal', hp, armor });
    }
  }
  payMoney(amt) {
    amt = Math.max(0, Math.round(amt));
    if (this.solo || !this.netSend) { this.money = Math.max(0, this.money - amt); this.hud.setMoney(this.money); }
    else this.netSend({ t: 'spend', amt });
  }
  // v3.5：击杀赏金（贪婪徽章 killMul +15%，单机 / NPC / 警员击杀赏金走这里）
  earnKillMoney(amt) {
    const mul = (this.chPass && this.chPass.killMul) || 1;
    this.earnMoney(Math.round((Number(amt) || 0) * mul));
  }
  earnMoney(amt) {
    amt = Math.max(0, Math.round(amt));
    if (this.solo || !this.netSend) { this.money += amt; this.hud.setMoney(this.money); }
    else this.netSend({ t: 'earn', amt });
  }
  syncHudAmmo() {
    const st = this.wstate, def = WEAPONS[st.id];
    if (st.ammo) this.hud.setWeapon(def, st.ammo.mag, st.ammo.reserve);
  }

  setFrozen(b) {
    this.frozen = b;
    if (b && this.scopeLevel) { this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, WEAPONS[this.wstate.id]); }
  }

  /* ------------------------------- 受伤 / 阵亡 ------------------------------- */

  onHurt(m) {
    // 止痛药：10 秒内受到的伤害 -30%（把损失的生命值补回 30%）
    const dmgIn = m.dmg || 0;
    if (this.painT > 0 && dmgIn > 0 && m.hp > 0) {
      m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn * 0.3)) };
      this.hud.notify('止痛药生效：本次伤害 -30%', '');
    }
    // v4.23 毒品上头：冰毒减伤 15% / 海洛因减伤 35%
    if (this.drugT > 0 && dmgIn > 0 && m.hp > 0) {
      const DD = DRUGS[this.drugKind];
      if (DD && DD.dmgTaken < 1) { m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn * (1 - DD.dmgTaken))) }; }
    }
    // v3.1 应急护盾发生器：6 秒内受到的伤害 -35%
    if (this.guardT > 0 && dmgIn > 0 && m.hp > 0) {
      m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn * 0.35)) };
      this.hud.notify('⬡ 应急护盾生效：本次伤害 -35%', '');
    }
    // v3.5 圣盾徽章：护盾罩期间受到伤害 -25%
    if (this.wardT > 0 && dmgIn > 0 && m.hp > 0) {
      m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn * 0.25)) };
    }
    // v3.5 疾影徽章：冲刺无敌帧（无视本次伤害）
    if (this.invulnT > 0 && dmgIn > 0 && m.hp > 0) {
      m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn)) };
      this.hud.notify('⚡ 疾影无敌：闪避了本次伤害', '');
    }
    // v3.5 铁壁徽章：单机由本地结算减伤（联机由服务器按 charms 白名单结算）
    if ((this.solo || !this.netSend) && (this.chPass.dmgTaken || 1) < 1 && dmgIn > 0 && m.hp > 0) {
      m = { ...m, hp: Math.min(100, m.hp + Math.round(dmgIn * (1 - this.chPass.dmgTaken))) };
    }
    this.hp = m.hp; this.armor = m.armor; this.helmet = !!m.helmet;
    this.hud.setVital(this.hp, this.armor, this.helmet);
    if (m.dmg > 0) {
      this.hud.hurt(m.dmg, m.x, m.z, m.part === 'head');
      this.sfx.play('hurt', { vol: 0.85 });
      this.effects.shake = Math.max(this.effects.shake, Math.min(0.55, 0.15 + m.dmg / 90));
      // v3.9：人物疼痛效果 —— 闷哼 + 镜头歪斜刺痛 + 屏幕血迹 + 肢体受伤记录（手臂 → 后坐/扩散变大；腿 → 移速下降）
      this.painFx = Math.max(this.painFx || 0, 0.45 + Math.min(0.35, m.dmg / 110));
      this.painRoll = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.min(0.055, m.dmg * 0.0011));
      this.sfx.play('pain_self', { vol: Math.min(0.95, 0.55 + m.dmg / 90) });
      if (this.hud.bloodHit) this.hud.bloodHit(Math.min(1, 0.3 + m.dmg / 65));
      // v4.0：重伤（单次 ≥ 24 或被爆头）有概率撕裂伤口 → 持续流血
      if ((this.solo || !this.netSend) && this.hp > 0 && m.dmg >= 24 && !this.hasStatus('bleed') && Math.random() < (m.part === 'head' ? 0.45 : 0.28)) this.addStatus('bleed', 7 + Math.random() * 4, { pow: 0.55 });   // 联机流血由服务器权威判定
      if (m.part && /^(arm|leg)[LR]$/.test(m.part) && !this.wounds[m.part]) {
        this.wounds[m.part] = true;
        const nm = m.part === 'armL' ? '左臂' : m.part === 'armR' ? '右臂' : m.part === 'legL' ? '左腿' : '右腿';
        this.hud.notify(`🩸 ${nm}中弹受伤` + (/^arm/.test(m.part) ? '（后坐力 / 扩散增大）' : '（移动变慢）'), '');
      }
    }
    if (this.hp <= 0 && this.alive) this.die(m.fromName || '敌人', m.weapon || '', m.hs);
  }

  // v3.9：联机自己被别人打断了手脚（服务器广播 limb）—— 屏幕大出血 + 镜头剧痛歪斜 + 肢体残障
  onLimbSevered(part) {
    if (!this.alive || this.severedLocal[part]) return;
    this.severedLocal[part] = true; this.wounds[part] = true;
    this.addStatus('bleed', 20, { pow: /^leg/.test(part) ? 1.6 : 1.2, silent: true });   // v4.0：断肢大出血 —— 持续掉血，直到用绷带 / 急救包止血或重生
    const nm = part === 'armL' ? '左臂' : part === 'armR' ? '右臂' : part === 'legL' ? '左腿' : '右腿';
    // v4.38：断肢真正改变动作 —— 断臂退镜 / 换弹变慢 / 扩散后坐力更大；断腿不能跳、冲刺与二段跳，双腿全断只能爬
    let fxTxt;
    if (/^arm/.test(part)) {
      if (this.scopeLevel) { this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, WEAPONS[this.wstate.id]); }
      const a = this._armSevered();
      fxTxt = a.both ? ' 双臂全断：无法开镜，换弹 ×3.3、后坐力 / 扩散暴涨，长枪射速下降' : (part === 'armR' ? ' 持枪手断了：无法开镜，换弹 ×1.85、后坐力 +55%、长枪射速 -15%' : ' 托枪手断了：无法稳定开镜，换弹 ×1.55、后坐力 +35%');
      { const dT = Math.max(0.35, (this.wstate.drawTotal || 0.5)); this.wstate.drawTotal = dT * this._limbDrawMul(); this.wstate.drawing = Math.max(this.wstate.drawing || 0, this.wstate.drawTotal * 0.9); }   // 断臂瞬间枪身下沉，需要重新端稳
    } else {
      const l = this._legSevered();
      fxTxt = l.both ? ' 双腿全断：站不起来，只能匍匐爬行（不能跳 / 冲刺）' : ' 断腿：不能起跳 / 冲刺 / 二段跳，移速只剩 42%，走路一瘸一拐';
      if (l.both) this.setPose('prone');
    }
    this.hud.notify(`💀 你的${nm}被打断了！` + fxTxt, 'warn');
    this.sfx.play('limb_tear', { vol: 0.5 }); this.sfx.play('pain_self', { vol: 0.95, rate: 0.85 });
    this.painFx = 1.0; this.painRoll = (Math.random() < 0.5 ? -1 : 1) * 0.13;
    this.effects.shake = Math.max(this.effects.shake, 0.75);
    if (this.hud.bloodHit) this.hud.bloodHit(1);
  }

  /* ══════════════ v4.0：状态系统（运动状态 / 画面状态 / 持续伤害） ══════════════ */
  addStatus(id, dur, opts = {}) {
    const d = STATUS[id]; if (!d || !isFinite(dur) || dur <= 0 || !this.alive) return;
    if (id === 'flash' && !opts.silent && !this.hasStatus('flash')) { /* 白屏由 hud.flash 驱动，状态栏同步显示 */ }
    const prev = this.st[id];
    const isNew = !prev || prev.t <= 0;
    const t = Math.max(prev ? prev.t : 0, dur);
    const pow = Math.max(prev ? (prev.pow || 1) : 0, opts.pow || 1);
    this.st[id] = { t, max: Math.max(t, prev && prev.max || 0, d.max || t), pow, acc: prev ? (prev.acc || 0) : 0 };
    if (id === 'knockdown') { this.knockSide = opts.side || (Math.random() < 0.5 ? -1 : 1); if (this.scopeLevel) { this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, WEAPONS[this.wstate.id]); } }
    if (id === 'stun') this.stunT = Math.max(this.stunT, t);
    if (isNew && !opts.silent) {
      this.hud.notify(`${d.ico} ${d.name}：${d.desc}`, d.debuff ? 'warn' : 'kill');
      if (d.debuff) { this.sfx.play('status_bad', { vol: 0.55 }); if (this.hud.statusPulse) this.hud.statusPulse(id); }
      else this.sfx.play('pickup', { vol: 0.5 });
    }
  }
  hasStatus(id) { const s = this.st[id]; return !!(s && s.t > 0); }
  statusT(id) { const s = this.st[id]; return s && s.t > 0 ? s.t : 0; }
  cureStatus(id, silent = false) {
    const s = this.st[id]; if (!s) return false;
    delete this.st[id];
    if (id === 'withdraw') { this.drugW = 0; this._wdT = 0; }   // v4.23：解戒断 = 毒瘾计时清空
    if (this.netSend) this.netSend({ t: 'cure', id });   // v4.0 联机：通知服务器同步解除
    if (!silent) { const d = STATUS[id]; this.hud.notify(`✔ ${d ? d.name : id} 已解除`, 'kill'); if (this.hud.statusPulse) this.hud.statusPulse('cure'); }
    return true;
  }
  cureDebuffs(list) {
    let n = 0; const ids = list || DEBUFF_IDS;
    for (const id of ids) { if (this.st[id]) { delete this.st[id]; if (id === 'withdraw') { this.drugW = 0; this._wdT = 0; } n++; } }
    if (n && this.netSend) this.netSend({ t: 'cure', all: 1 });   // v4.0 联机：通知服务器清空全部负面状态
    if (n) { this.hud.notify(`✔ 清除了 ${n} 项负面状态`, 'kill'); this.sfx.play('pickup', { vol: 0.6 }); if (this.hud.statusPulse) this.hud.statusPulse('cure'); }
    return n;
  }
  /* ══════════════ v4.23：毒品 / 戒断 ══════════════ */
  // 吸食毒品：进入「上头」窗口并重置戒断；戒断期内再吸一支 → 立刻缓解并重新计时
  useDrug(kind) {
    const D = DRUGS[kind]; if (!D || !this.alive) return { ok: false, why: '无法使用' };
    const wasW = this.drugW > 0 || this.hasStatus('withdraw') || this.hasStatus('nausea');
    const same = this.drugKind === kind && this.drugT > 0;
    // 换药 / 首吸：清掉其它毒品的上头状态
    for (const id of DRUG_HIGH_IDS) if (id !== D.high && this.st[id]) { delete this.st[id]; }
    if (this.st.withdraw) delete this.st.withdraw;
    if (this.st.nausea) delete this.st.nausea;
    this.drugW = 0; this._wdT = 0;
    if (D.high) {
      this.drugKind = kind; this.drugT = D.dur; this.drugDur = D.dur;
      this.addStatus(D.high, D.dur, { silent: !!same });
      if (same) this.hud.notify(`${STATUS[D.high].ico} ${D.name}：续上了 —— 上头窗口重置为 ${D.dur} 秒`, 'kill');
    } else {
      this.drugKind = ''; this.drugT = 0;   // 掺毒假药：没有上头，只有毒
    }
    return { ok: true, wasW, same };
  }
  // 「上头」窗口倒计时 + 海洛因缓回 + 戒断期内周期性眩晕 / 干呕
  _tickDrug(dt) {
    if (!this.alive) return;
    if (this.drugT > 0) {
      this.drugT = Math.max(0, this.drugT - dt);
      const D = DRUGS[this.drugKind];
      if (D && D.regen > 0 && this.hp > 0 && this.hp < 100) {
        this._drugRegenAcc += D.regen * dt;
        if (this._drugRegenAcc >= 1) { const h = Math.floor(this._drugRegenAcc); this._drugRegenAcc -= h; if (this.solo || !this.netSend) { this.hp = Math.min(100, this.hp + h); this.hud.setVital(this.hp, this.armor, this.helmet); } else this.netSend({ t: 'heal', hp: h, armor: 0 }); }
      }
      if (this.drugT <= 0 && this.alive) this._drugWithdraw();
    } else if (this.drugW > 0) {
      this.drugW = Math.max(0, this.drugW - dt);
      this._wdT -= dt;
      if (this._wdT <= 0) {
        this._wdT = 6.5 + Math.random() * 3.5;
        if (this.hasStatus('withdraw')) { this.addStatus('stun', 2.0 + Math.random() * 1.2, { silent: true }); this.sfx.play('pain_breath', { vol: 0.45, rate: 0.75 }); this.hud.notify('🥀 戒断发作：一阵天旋地转（眩晕）', 'warn'); }
      }
    }
  }
  // 上头窗口到期 —— 进入戒断（恶心 + 戒断 + 海洛因附带中毒掉血）
  _drugWithdraw() {
    const kind = this.drugKind; const D = DRUGS[kind] || DRUGS.coke;
    this.drugKind = ''; this.drugT = 0;
    for (const id of DRUG_HIGH_IDS) if (this.st[id]) delete this.st[id];
    const w = D.wdur || 30;
    this.drugW = w; this.drugWmax = w; this._wdT = 3.5;
    this.addStatus('withdraw', w, { silent: true });
    this.addStatus('nausea', w, { silent: true });
    if (D.purge) this.addStatus('poison', D.purge, { silent: true });
    this.hud.notify(`🥀 ${D.name} 药效过了 → 毒瘾戒断发作（${w} 秒）：恶心 · 眩晕 · 移速 -40% · 掉血${D.purge ? ' · 中毒' : ''}！快再吸一支，或打「纳洛酮」`, 'warn');
    this.sfx.play('status_bad', { vol: 0.7 });
    if (this.hud.statusPulse) this.hud.statusPulse('withdraw');
  }
  // 纳洛酮：清掉毒瘾计时 + 上头 / 戒断 / 恶心
  purgeDrug() {
    for (const id of [...DRUG_HIGH_IDS, 'withdraw', 'nausea', 'stun']) if (this.st[id]) delete this.st[id];
    this.drugKind = ''; this.drugT = 0; this.drugW = 0; this._wdT = 0;
  }
  // 射速倍率：血怒 +30%；毒品上头（可卡因 +15% / 冰毒 +20%）；戒断 -15%
  _stFireMul() { let m = 1; for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.fireMul) m *= d.fireMul; } return m; }
  _stRecoilMul() { let m = 1; for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.recoilMul) m *= d.recoilMul; } return m; }
  // CT 制式强化：伤害 +15% / 射速 +10% / 备弹 +40%
  _teamFireMul() { return this.team === 'CT' ? 1.10 : 1; }
  addRegen(dur) { this.regenT = Math.max(this.regenT || 0, dur); const d = STATUS.regen; this.hud.notify(`${d.ico} 再生：${dur} 秒内每秒回复 2 点生命`, 'kill'); }
  _stMoveMul() { let m = 1; for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.move) m *= d.move; } return m; }
  _stSpreadMul() { let m = 1; for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.spread) m *= d.spread; } return m; }
  _stBlocksDash() { for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.blocksDash) return true; } return false; }
  _stBlocksShoot() { for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.blocksShoot) return true; } return false; }
  _stBlocksJump() { for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.blocksJump) return true; } return false; }

  /* ══════════════ v4.38：断肢 / 重伤动作影响（断手断脚不再只是数值，而是真正改变动作与操作） ══════════════ */
  _armSevered() { const s = this.severedLocal || {}; return { l: !!s.armL, r: !!s.armR, any: !!(s.armL || s.armR), both: !!(s.armL && s.armR) }; }
  _legSevered() { const s = this.severedLocal || {}; return { l: !!s.legL, r: !!s.legR, any: !!(s.legL || s.legR), both: !!(s.legL && s.legR) }; }
  // 换弹：断左臂（托枪手）慢 1.55×，断右臂（持枪手）慢 1.85×，双臂全断再 ×1.15（≈3.3×）
  _limbReloadMul() { const a = this._armSevered(); let m = 1; if (a.l) m *= 1.55; if (a.r) m *= 1.85; if (a.both) m *= 1.15; return m; }
  // 扩散：伤臂 1.22×；断左臂 1.30×；断右臂 1.45×；双臂全断再 ×1.15
  _limbSpreadMul() { const a = this._armSevered(), w = this.wounds || {}; let m = 1; if (a.l) m *= 1.30; else if (w.armL) m *= 1.22; if (a.r) m *= 1.45; else if (w.armR) m *= 1.22; if (a.both) m *= 1.15; return m; }
  // 后坐力：伤臂 1.30×；断左臂 1.35×；断右臂 1.55×；双臂全断再 ×1.15
  _limbRecoilMul() { const a = this._armSevered(), w = this.wounds || {}; let m = 1; if (a.l) m *= 1.35; else if (w.armL) m *= 1.30; if (a.r) m *= 1.55; else if (w.armR) m *= 1.30; if (a.both) m *= 1.15; return m; }
  // 切枪 / 举枪：断臂后动作明显变慢
  _limbDrawMul() { const a = this._armSevered(); return a.both ? 1.65 : a.r ? 1.40 : a.l ? 1.28 : 1; }
  // 断任何一条手臂 → 无法把枪托稳在肩上 → 不能开镜（右键瞄准直接提示失败）
  _limbBlocksScope() { return this._armSevered().any; }
  // 断腿 → 不能起跳（单腿断也不行；双腿断另见匍匐限制）
  _limbBlocksJump() { return this._legSevered().any; }
  // 断腿 → 不能二段跳 / 影步冲刺
  _limbBlocksDash() { return this._legSevered().any; }
  // 移速：单腿伤 0.8×；断一条腿 0.42×；双腿全断只能爬（0.70× 再乘匍匐 0.38 ≈ 1.3m/s）
  _limbMoveMul() { const l = this._legSevered(), w = this.wounds || {}; if (l.both) return 0.70; if (l.any) return 0.42; if (w.legL || w.legR) return 0.80; return 1; }
  _stJumpMul() { let m = 1; for (const id in this.st) { const s = this.st[id], d = STATUS[id]; if (s && s.t > 0 && d && d.jump) m *= d.jump; } return m; }
  _stSwayAmp(time) {
    let a = 0, k;
    if (this.st.stun) { k = clamp(this.st.stun.t / Math.max(0.2, this.st.stun.max || 1), 0, 1); a += Math.sin(time * 3.7) * 0.55 * k; }
    if (this.st.concuss) { k = clamp(this.st.concuss.t / Math.max(0.2, this.st.concuss.max || 1), 0, 1); a += Math.sin(time * 1.9) * 0.16 * k; }
    if (this.st.poison) { k = clamp(this.st.poison.t / Math.max(0.2, this.st.poison.max || 1), 0, 1); a += Math.sin(time * 2.3) * 0.14 * k; }
    if (this.st.withdraw) { k = clamp(this.st.withdraw.t / Math.max(0.2, this.st.withdraw.max || 1), 0, 1); a += Math.sin(time * 2.9) * 0.34 * k + Math.sin(time * 7.1) * 0.08 * k; }
    if (this.st.nausea) { k = clamp(this.st.nausea.t / Math.max(0.2, this.st.nausea.max || 1), 0, 1); a += Math.sin(time * 3.3) * 0.16 * k; }
    return a;
  }
  // HUD 状态栏数据：新负面状态 st + 旧 buff 计时字段统一成列表
  getActiveStatuses() {
    const out = [];
    const add = (id, t, extra) => { const d = STATUS[id]; if (!d || !(t > 0)) return; out.push({ id, t, max: (extra && extra.max) || Math.max(t, d.max || t), pow: (extra && extra.pow) || 1, def: d }); };
    add('adrenaline', this.adrenT); add('painkiller', this.painT); add('coffee', this.coffeeT);
    add('aegis', this.guardT); add('cloak', this.cloakT); add('regen', this.regenT); add('fury', this.furyT); add('ward', this.wardT);
    // v4.23：毒瘾戒断倒计时（无 withdraw 状态时也显示在状态栏）
    if (this.drugW > 0 && !this.st.withdraw) add('withdraw', this.drugW, { max: this.drugWmax || this.drugW });
    for (const id in this.st) { const s = this.st[id]; if (s && s.t > 0 && STATUS[id]) add(id, s.t, { max: s.max, pow: s.pow }); }
    // 服务端把 choke 等写成 % 计时
    return out;
  }
  // 联机：服务器权威状态列表 [[id, t, pow], ...]
  setServerStatuses(list) {
    const seen = {}; let changed = false;
    for (const it of (list || [])) {
      if (!Array.isArray(it)) continue;
      const id = it[0], t = +it[1], pow = +it[2] || 1, d = STATUS[id];
      if (!d || !(t > 0)) continue;
      seen[id] = 1; const prev = this.st[id]; const isNew = !prev || prev.t <= 0;
      this.st[id] = { t, max: Math.max((prev && prev.max) || 0, t, d.max || t), pow, acc: prev ? (prev.acc || 0) : 0 };
      if (id === 'knockdown' && isNew) this.knockSide = Math.random() < 0.5 ? -1 : 1;
      if (id === 'stun' && isNew) this.stunT = Math.max(this.stunT, t);
      if (isNew) { changed = true; this.hud.notify(`${d.ico} ${d.name}：${d.desc}`, d.debuff ? 'warn' : 'kill'); if (d.debuff) { this.sfx.play('status_bad', { vol: 0.5 }); if (this.hud.statusPulse) this.hud.statusPulse(id); } }
    }
    if (!list) return;   // 空数组也算有效清空
    for (const id in this.st) {
      if (seen[id]) continue;
      const d = STATUS[id]; if (!d) continue;
      if (id === 'flash') continue;                                   // 致盲只由本地视觉判定
      if (DOT_IDS.includes(id) || !d.buff) { delete this.st[id]; changed = true; }
    }
    if (changed && this.hud.statusPulse) this.hud.statusPulse('sync');
  }
  _tickStatuses(dt, time) {
    if (!this.alive) return;
    // 再生（急救包 / 强心针）
    if (this.regenT > 0) {
      this.regenT = Math.max(0, this.regenT - dt);
      this._regenAcc = (this._regenAcc || 0) + dt * (STATUS.regen.hps || 2);
      if (this._regenAcc >= 1) {
        const h = Math.floor(this._regenAcc); this._regenAcc -= h;
        if (this.hp > 0 && this.hp < 100) {
          if (this.solo || !this.netSend) { this.hp = Math.min(100, this.hp + h); this.hud.setVital(this.hp, this.armor, this.helmet); }
          else this.netSend({ t: 'heal', hp: h, armor: 0 });   // 联机：持续再生由服务器权威回血（400ms 节流足够 1 秒 1 跳）
        }
      }
    }
    // 区域状态：火区 → 燃烧；毒气 → 中毒；烟雾 → 呛烟（用场景里真实的火 / 毒气 / 烟雾云判断，自己或别人扔的都生效）
    const px = this.pos.x, pz = this.pos.z, fx = this.effects;
    if (fx) {
      if (fx.fires) for (const f of fx.fires) { if (f.life > 0 && Math.hypot(px - f.pos[0], pz - f.pos[2]) <= f.radius && this.pos.y < 1.5) { this.addStatus('burn', 2.4, { silent: this.hasStatus('burn') || !this._fireNote }); this._fireNote = time; break; } }
      if (fx.gases) for (const g of fx.gases) { if (g.life > 0 && Math.hypot(px - g.pos[0], pz - g.pos[2]) <= g.radius && this.pos.y < 2.4) { if (!this.hasStatus('poison')) this.hud.notify('☠ 毒气：屏住呼吸尽快离开！', 'warn'); this.addStatus('poison', 1.4, { silent: true }); break; } }
      if (fx.smokes) for (const sm of fx.smokes) { if (sm.life > 0 && Math.hypot(px - sm.pos[0], pz - sm.pos[2]) <= sm.radius * 0.95 && this.pos.y < 2.6) { this.addStatus('choked', 0.85, { silent: true }); break; } }
    }
    if (this.hasStatus('choked')) { this._stCoughT -= dt; if (this._stCoughT <= 0) { this._stCoughT = 1.1 + Math.random() * 0.7; this.sfx.play('cough', { vol: 0.42 }); } }
    else this._stCoughT = 0.35;
    const authority = this.solo || !this.netSend;   // 单机本地结算持续伤害；联机由服务器 dot 消息权威扣血
    for (const id of Object.keys(this.st)) {
      const s = this.st[id], d = STATUS[id]; if (!d || !s) { delete this.st[id]; continue; }
      s.t -= dt;
      if (s.t <= 0) { delete this.st[id]; if (id !== 'choked' && id !== 'flash') { this.hud.notify(`✔ ${d.name} 已结束`, ''); if (this.hud.statusPulse) this.hud.statusPulse('cure'); } continue; }
      if (authority && d.dps > 0) {
        const dps = d.dps * (id === 'bleed' ? (s.pow || 1) : 1);
        s.acc = (s.acc || 0) + dps * dt;
        if (s.acc >= 0.5) { const amt = Math.max(1, Math.round(s.acc)); s.acc = 0; this.applyDotDamage(id, amt); if (!this.alive) return; }
      }
    }
  }
  applyDotDamage(kind, amt) {
    if (!this.alive || amt <= 0) return;
    if (!(this.solo || !this.netSend)) return;   // 联机由服务器结算
    this.hp = Math.max(0, this.hp - amt);
    this.hud.setVital(this.hp, this.armor, this.helmet);
    const nm = { bleed: '流血', burn: '燃烧', poison: '中毒', frost: '冻伤', withdraw: '戒断' }[kind] || '持续伤害';
    const nowT = performance.now() / 1000;
    if (!this._dotSndT || nowT - this._dotSndT > 0.35) {
      this._dotSndT = nowT;
      if (kind === 'bleed') { this.sfx.play('flesh_hit', { vol: 0.32, rate: 1.3 }); if (this.hud.bloodHit) this.hud.bloodHit(0.22); if (this.effects.bloodPoolDecal) this.effects.bloodPoolDecal(this.pos.x + (Math.random() - 0.5) * 0.5, 0.012, this.pos.z + (Math.random() - 0.5) * 0.5, 0.16 + Math.random() * 0.1); }
      else if (kind === 'burn') { this.sfx.play('burn', { vol: 0.38 }); this.sfx.play('pain_self', { vol: 0.3, rate: 1.1 }); }
      else if (kind === 'poison') this.sfx.play('pain_breath', { vol: 0.28, rate: 0.8 });
      else if (kind === 'frost') this.sfx.play('frost', { vol: 0.32 });
    }
    if (this.hp <= 0) this.die(nm, kind, false);
  }
  // 联机：服务器权威持续伤害 { hp, dmg, kind }
  onDot(m) {
    if (!m || !this.alive) return;
    const hp = Math.max(0, +m.hp || 0);
    this.hp = hp; this.hud.setVital(this.hp, this.armor, this.helmet);
    const kind = m.kind || 'bleed', nm = { bleed: '流血', burn: '燃烧', poison: '中毒', frost: '冻伤' }[kind] || '持续伤害';
    const nowT = performance.now() / 1000;
    if (!this._dotSndT || nowT - this._dotSndT > 0.35) {
      this._dotSndT = nowT;
      if (kind === 'bleed') { this.sfx.play('flesh_hit', { vol: 0.3, rate: 1.3 }); if (this.hud.bloodHit) this.hud.bloodHit(0.22); }
      else if (kind === 'burn') { this.sfx.play('burn', { vol: 0.38 }); this.sfx.play('pain_self', { vol: 0.3, rate: 1.1 }); }
      else if (kind === 'poison') this.sfx.play('pain_breath', { vol: 0.26, rate: 0.8 });
      else if (kind === 'frost') this.sfx.play('frost', { vol: 0.32 });
    }
    if (hp <= 0) this.die(nm, kind, false);
  }

  die(killerName, weaponId, hs, respawnIn) {
    if (!this.alive) return;
    if (this.inVehicle && this.vehicles) this.vehicles.exit(true, true);
    this.alive = false; this.hp = 0; this.crouch = false;
    if (this.cloakT > 0 && this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 });   // v3.1：阵亡时解除隐身
    this.compassT = 0; this.compassTarget = null; this.hoverT = 0; this.gliderT = 0; this.cloakT = 0; this.scanT = 0;
    this.lootBoostT = 0; this.bootsT = 0; this.guardT = 0; this.grappleT = 0; this.grapple = null;
    this.cancelCharm(); this.dash = null; this.wardT = 0; this.furyT = 0; this.invulnT = 0;          // v3.5：阵亡终止徽章技能
    this.c4Plant = 0; this.stunT = 0; this.decoys = []; this.st = {}; this.regenT = 0; this.kdK = 0;   // v3.7：阵亡取消埋设 / 减速；v4.0 清空状态
    this.skillT = 0;                                                     // v1.9：阵亡时职业技能结束
    if (this.char) this.physics.teleportCharacter(this.char, this.pos.x, -60, this.pos.z);
    this.scopeLevel = 0; this.scopeZoom = 1; this.scopeZoom = 1;
    this.hud.setScope(0, WEAPONS[this.wstate.id]);
    if (this.vm) this.vm.visible = false;
    this.mouse.left = false; this.fireLatch = false;
    this.sfx.play('death', { vol: 0.9 });
    const w = WEAPONS[weaponId];
    this.hud.showDeath(killerName, w ? w.cn : (weaponId || '环境'), hs, respawnIn);
    if (this.onDeath) { try { this.onDeath(); } catch (e) {} }     // v2.3：死亡掉落盒 / 联机上报
  }

  onKillConfirmed(reward, weaponId, hs) {
    this.sfx.play('kill', { vol: 0.9 });
    this.hud.hitMarker(hs, true);
    this.hud.notify(`击杀 +$${reward}`, 'kill');
  }

  /* ------------------------------- 开火 ------------------------------- */

  tryShoot(time) {
    const st = this.wstate, def = WEAPONS[st.id];
    if (!this.alive || this.frozen) return;
    if (this._stBlocksShoot()) return;   // v4.0：倒地状态无法开枪 / 投掷 / 近战
    if (this.buildActive) return;        // v2.0：建造模式中不开枪
    if (st.drawing > 0 || st.reloading > 0 || time < st.nextShot || time < st.cycleUntil) return;

    if (def.type === 'grenade') { this.throwGrenade(def, time); return; }
    if (def.type === 'launcher') { this.fireLauncher(def, time); return; }   // v4.30：火箭筒 / 榴弹发射器（真实弹道弹射物）
    if (def.type === 'c4') return;          // v3.7：C4 由 _updateC4Plant 按住左键埋设
    if (def.type === 'knife') { this.melee(def, time); return; }

    if (st.ammo.mag <= 0) {
      st.nextShot = time + 0.25;
      this.sfx.play('click', { vol: 0.8 });
      this.hud.notify('弹匣已空 — 按 R 换弹', 'warn');
      return;
    }
    this.fireLatch = true;
    if (this.cloakT > 0) this.breakCloak();     // v3.1：开火立刻现形
    const scoped = this.scopeLevel > 0;
    st.ammo.mag -= 1;
    if (time - st.lastShot > 0.45) { st.spray = 0; this.recoilDir = Math.random() < 0.5 ? 1 : -1; }
    st.spray += 1; st.lastShot = time;
    // v4.38：断右臂持长枪单手射击 → 射速略降（手枪不受影响）
    const _armS = this._armSevered();
    const _armFireMul = (_armS.r && def.type !== 'pistol') ? (_armS.both ? 0.72 : 0.85) : 1;
    st.nextShot = time + 60 / (def.rpm * (this.furyT > 0 ? 1.3 : 1) * this._stFireMul() * this._teamFireMul() * _armFireMul);       // v3.5 血怒 +30%；v4.23 毒品上头 / 戒断；CT 制式射速 +10%

    const camPos = this.camera.position;
    const origin = new THREE.Vector3(camPos.x, camPos.y, camPos.z);
    const fwd = this.getForward(new THREE.Vector3());
    const right = this.getRight(new THREE.Vector3());
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

    // 扩散角
    let spread = (scoped && def.scopedSpread !== undefined) ? def.scopedSpread : def.spread;
    const speedRatio = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 5.1);
    if (!scoped) {
      spread += speedRatio * def.moveSpread * (this.crouch ? 0.65 : 1) + (this.onGround ? 0 : def.airSpread);
    }
    spread += st.spreadGrow;
    if (this.crouch) spread *= 0.8;
    if (this.role === 'sniper' && this.skillT > 0) spread *= 0.3;    // v1.9 屏息凝神：扩散 -70%
    spread *= (this.chPass.spread || 1);                              // v3.5 鹰眼徽章：扩散 -25%
    spread *= this._limbSpreadMul();   // v4.38：手臂受伤 / 断左臂 / 断右臂 / 双臂全断 → 扩散逐级变大
    spread *= this._stSpreadMul();   // v4.23：状态扩散倍率（含毒品 / 戒断）与准星一致
    st.spreadGrow = Math.min(4.2, st.spreadGrow + (def.shotSpread || 0));

    const pellets = def.pellets || 1;
    const hitsAgg = new Map();
    const muzzleWorld = new THREE.Vector3();
    if (this.vm) this.vm.userData.muzzle.getWorldPosition(muzzleWorld); else muzzleWorld.copy(origin);

    for (let p = 0; p < pellets; p++) {
      const dir = this._applySpread(fwd, right, up, spread * R);
      const res = this._raycastBullet(origin, dir, def);
      // v4.30：跳弹 —— 硬质表面反射火花 + 跳弹音效
      if (res.ricochets && res.ricochets.length) {
        for (const rc of res.ricochets) {
          this.effects.impact(rc.point, rc.normal, rc.mat);
          this.sfx.spatial && this.sfx.spatial('ricochet', rc.point[0], rc.point[1], rc.point[2], { vol: 0.5, maxDist: 42, rate: 0.85 + Math.random() * 0.3 });
        }
      }
      // 穿墙入口贴花（v3.8：穿透的玻璃同样整扇碎 → 打穿玻璃后窗洞可翻越）
      for (const w of res.walls) {
        const wDecal = this.effects.impact(w.point, w.normal, w.mat);
        if (wDecal && w.box && w.box.destr) wDecal.userData.decalOwner = w.box.destr;   // v4.44：墙体弹孔归属该破坏件
        if (this.destruct && w.box && w.box.destr && !w.box.destr.destroyed) {
          // v4.31：穿透路径上的窗玻璃 / 木板也按 玻璃两段碎 / 分阶段裂痕 处理（传命中点与法线）
          this.destruct.bulletHit(w.box.destr, def, w.point, w.normal);
        }
      }
      if (res.kind === 'world') {
        const hitDecal = this.effects.impact(res.hit.point, res.hit.normal, res.hit.mat);
        // v4.44：弹孔贴花归属被击中的破坏件 / 木箱油桶道具 -> 宿主被打碎时贴花一并清除，不留浮空弹孔
        if (hitDecal) {
          if (res.hit && res.hit.box && res.hit.box.destr) hitDecal.userData.decalOwner = res.hit.box.destr;
          else if (res.dyn && res.dyn.kind === 'prop' && res.dyn.ref) hitDecal.userData.decalOwner = res.dyn.ref;
        }
        // 子弹动量推动动态刚体（木箱/油桶会被打得抖动/缓慢滑动）+ v3.8 受弹伤害（打够直接劈裂 / 压扁）
        if (res.dyn && res.dyn.kind === 'prop') {
          const s = (def.damage || 10) * (pellets > 1 ? 0.5 : 0.5);
          res.dyn.ref.rb.applyImpulse({ x: dir.x * s, y: dir.y * s * 0.4 + s * 0.04, z: dir.z * s }, true);
          res.dyn.ref.rb.wakeUp();
          if (this.physics && this.physics.damageProp) {
            const pm = res.dyn.ref.mat === 'metal' ? 0.5 : 1.0;
            this.physics.damageProp(res.dyn.ref, Math.max(4, (def.damage || 10) * (pellets > 1 ? 0.55 : 0.9) * pm), { x: dir.x, z: dir.z });
          }
        }
        // v2.0：子弹打在可破坏墙体 / 路障 / 掩体上 → 按穿透力扣血，打光后炸成碎块
        if (res.hit && res.hit.box && res.hit.box.destr && this.destruct) this.destruct.bulletHit(res.hit.box.destr, def, res.hit.point, res.hit.normal);
        // v4.16：子弹打在载具上 → 车窗玻璃（可打裂 / 打碎）/ 车内乘员 / 车身耐久
        else if (res.dyn && res.dyn.kind === 'vehicle' && this.vehdmg) this.vehdmg.bulletHit(res.dyn.ref, res.hit.point, dir, def, res.dist);
      } else if (res.kind === 'player') {
        const falloff = Math.pow(def.rangeMod, res.dist / 12);
        const base = def.damage * falloff * res.penFactor * (this.team === 'CT' ? 1.15 : 1);   // v4.23：CT 制式火力 +15%
        let agg = hitsAgg.get(res.id);
        if (!agg) { agg = { dmg: 0, part: res.part, id: res.id, point: res.point, remote: res.remote, hs: false }; hitsAgg.set(res.id, agg); }
        if (pellets > 1) {
          const mult = res.part === 'head' ? (def.headMult || 4) : /^leg/.test(res.part) ? 0.75 : /^arm/.test(res.part) ? 0.9 : 1;
          agg.dmg += base * mult;
          agg.point = res.point;
          if (agg.part === 'body' && res.part !== 'body') agg.part = res.part;    // v3.9：霰弹也能打中四肢
        } else {
          agg.dmg = base; agg.part = res.part;
        }
        if (res.part === 'head') agg.hs = true;
        // v3.9：命中人体 —— 防弹衣挡住出金属火花，否则喷血（血滴物理粒子 + 血雾 + 落地血泊）
        const hitArmor = res.part === 'body' && res.remote && res.remote.armor > 0;
        if (hitArmor) { this.effects.impact(res.point, [-dir.x, -dir.y, -dir.z], 'metal'); this.sfx.spatial && this.sfx.play('armor_hit', { vol: 0.35 }); }
        else this.effects.bloodSpray(res.point, dir, { part: res.part, hs: res.part === 'head', heavy: def.damage >= 80, ground: res.remote ? [res.remote.x, res.remote.y + 0.012, res.remote.z] : null });
      }
      // 曳光弹（霰弹只画两条）· v4.30：跳弹弹道沿折线分段画曳光
      if ((res.kind !== 'none' || (res.ricochets && res.ricochets.length)) && (pellets === 1 || p === 0 || p === pellets - 1)) {
        const lastRc = res.ricochets && res.ricochets.length ? res.ricochets[res.ricochets.length - 1].point : null;
        const endP = res.kind === 'player' ? res.point : (res.hit ? res.hit.point : lastRc);
        if (endP) {
          if (res.ricochets && res.ricochets.length) {
            let prev = [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z];
            for (const rc of res.ricochets) { this.effects.tracer(prev, rc.point, 0xffd27a); prev = rc.point; }
            if (res.kind !== 'none') this.effects.tracer(prev, endP, 0xffd27a);
          } else this.effects.tracer([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], endP);
        }
      }
    }

    // 命中结算
    for (const agg of hitsAgg.values()) {
      if (pellets > 1) {
        this._reportHit(agg.id, agg.dmg, agg.part, def, agg.point, agg.remote, def.damage, agg.part === 'head');
      } else {
        this._reportHit(agg.id, agg.dmg, agg.part, def, agg.point, agg.remote, 1, agg.part === 'head');
      }
    }

    // 枪口焰 + 后坐力
    this.effects.muzzleFlash([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd, { size: def.type === 'pistol' ? 0.24 : def.type === 'sniper' ? 0.55 : 0.42, light: scoped ? 6 : 16 });
    // v3.9：枪口硝烟（消音武器烟小）
    if (this.effects.muzzleSmoke) { this.effects.muzzleSmoke([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd); if (def.type === 'sniper' || def.type === 'shotgun') this.effects.muzzleSmoke([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd); }
    this.sfx.play(def.sound || 'rifle', { vol: def.type === 'pistol' ? 0.8 : 0.95 });
    if (pellets === 1 || Math.random() < 0.5) this.sfx.play('shell', { vol: 0.6 });
    if (this.physics && def.type !== 'shotgun') {
      const ep = new THREE.Vector3(camPos.x + fwd.x * 0.45, camPos.y - 0.14, camPos.z + fwd.z * 0.45);
      this.physics.ejectCasing(ep, right, fwd, false, { x: this.vel.x, z: this.vel.z });
    }

    let kickMul = (this.crouch ? 0.82 : 1) * (this.role === 'sniper' && this.skillT > 0 ? 0.3 : 1) * this._stRecoilMul();   // v4.23：毒品后坐力倍率   // v1.9 屏息凝神：后坐力 -70%
    kickMul *= this._limbRecoilMul();   // v4.38：手臂受伤 / 断臂 → 后坐力逐级变大
    const kickV = def.recoilV * (0.82 + Math.random() * 0.36) * kickMul;
    const hp = H_PATTERN[Math.min(st.spray, H_PATTERN.length - 1)] * this.recoilDir;
    const kickH = def.recoilH * (hp + (Math.random() - 0.5) * 0.6) * kickMul;
    this.pitch = clamp(this.pitch + kickV * R, -1.52, 1.52);
    this.yaw += kickH * R;
    this.recoverPitch += kickV * R * 0.92;
    this.recoverYaw += kickH * R * 0.92;
    this.kick = 1;
    this.effects.shake = Math.max(this.effects.shake, def.type === 'sniper' ? 0.22 : 0.06);

    // 狙击：拉栓退镜，之后进入上膛时间
    if (def.type === 'sniper') {
      this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, def);
      st.cycleUntil = time + (def.cycle || 1.2);
      st.boltSnd = false;
    }

    if (this.netSend) this.netSend({ t: 'shoot', w: def.id });
    if (this.police) this.police.reportCrime('gunshot', this.pos);   // v1.4：枪声 → 警方通缉
    this.hud.setWeapon(def, st.ammo.mag, st.ammo.reserve);
  }

  /* v3.8：按所处位置 / 地板材质选脚步声 */
  _stepSound() {
    const m = this.map; if (!m) return 'step';
    const x = this.pos.x, y = this.pos.y, z = this.pos.z;
    if (y < -1.2) return 'step_tile';          // 地下：地铁瓷砖 / 水泥地
    for (const s of (m.stairZones || [])) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && y > -0.2 && y < s.y1) return 'step_stair';
    if (y > 6.0) return 'step_metal';           // 高架桥面 / 天桥 / 屋顶钢板
    for (const b of (m.buildings || [])) {
      if (b.collapsed) continue;
      if (x > b.x0 + 0.2 && x < b.x1 - 0.2 && z > b.z0 + 0.2 && z < b.z1 - 0.2 && y < b.H1 - 0.2) {
        const f = (b.interior && b.interior.floor) || '';
        if (/carpet/.test(f)) return 'step_carpet';
        if (/plank|herring/.test(f)) return 'step_wood';
        if (/tile|marble/.test(f)) return 'step_tile';
        return 'step_concrete';
      }
    }
    return 'step';                              // 室外沥青 / 人行道
  }

  /* v3.8：撑窗翻越 —— 玻璃已碎的窗洞，朝它跑过去自动小跳穿窗 */
  _tryWindowVault(time) {
    const p = this.pos, v = this.vel;
    if (Math.hypot(v.x, v.z) < 1.5) return;
    for (const o of this.map.windowOpenings) {
      if (!o.piece || !o.piece.destroyed) continue;          // 只有碎了玻璃的窗洞能翻
      if (p.y < -0.3 || p.y > o.y0 + 0.3) continue;          // 站在地面 / 窗台高度才触发
      const cx = o.alongX ? o.c : o.p, cz = o.alongX ? o.p : o.c;
      let dPlane, alongDist, vTo;
      if (o.alongX) { dPlane = o.p - p.z; alongDist = Math.abs(p.x - cx); vTo = v.z * Math.sign(dPlane); }
      else { dPlane = o.p - p.x; alongDist = Math.abs(p.z - cz); vTo = v.x * Math.sign(dPlane); }
      const halfW = (o.b - o.a) * 0.5 + 0.3;
      if (alongDist > halfW || Math.abs(dPlane) > 1.0 || Math.abs(dPlane) < 0.15) continue;
      if (vTo < 0.8) continue;                               // 必须朝窗户方向移动
      this.vel.y = Math.max(this.vel.y, 4.95); this.onGround = false; this.airTime = 0;
      this._vaultCd = time + 0.8;
      this.sfx.play('vault', { vol: 0.55 });
      return;
    }
  }

  _applySpread(fwd, right, up, ang) {
    if (ang <= 0) return fwd.clone();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * ang;
    return fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
  }

  _raycastBullet(origin, dir, def) {
    // v4.30：改用弹射物引擎的弹道模拟（初速 / 重力下坠 / 分段推进 / 穿墙衰减 + 偏折 / 掠射跳弹）
    const meCol = this.char ? this.char.col : null;
    return castBullet({ map: this.map, physics: this.physics, remote: this.remote, meCol }, origin, dir, def);
  }

  /* ═══════════════════ v4.30：重武器（火箭筒 / 榴弹发射器）与弹射物爆炸结算 ═══════════════════ */
  fireLauncher(def, time) {
    const st = this.wstate;
    if (st.drawing > 0 || st.reloading > 0) return;
    if (st.ammo.mag <= 0) {
      st.nextShot = time + 0.3;
      this.sfx.play('click', { vol: 0.8 });
      this.hud.notify('弹药已空 — 按 R 换弹', 'warn');
      return;
    }
    this.fireLatch = true;
    if (this.cloakT > 0) this.breakCloak();
    const scoped = this.scopeLevel > 0;
    st.ammo.mag -= 1;
    st.spray = 0; st.lastShot = time;
    st.nextShot = time + 60 / (def.rpm * this._stFireMul());
    const camPos = this.camera.position;
    const origin = new THREE.Vector3(camPos.x, camPos.y, camPos.z);
    const fwd = this.getForward(new THREE.Vector3());
    const right = this.getRight(new THREE.Vector3());
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    // 扩散（移动 / 腾空时散布更大）
    let spread = def.spread;
    const speedRatio = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 5.1);
    spread += speedRatio * def.moveSpread * (this.crouch ? 0.65 : 1) + (this.onGround ? 0 : def.airSpread);
    spread *= (this.chPass.spread || 1) * this._stSpreadMul();
    st.spreadGrow = 0;
    const dir = this._applySpread(fwd, right, up, spread * R).normalize();
    const muzzleWorld = new THREE.Vector3();
    if (this.vm) this.vm.userData.muzzle.getWorldPosition(muzzleWorld); else muzzleWorld.copy(origin).addScaledVector(fwd, 0.6);
    // 出膛点：摄像机正前方 0.65m（避免弹体一出生就撞到自己 / 脚下）
    const spawn = new THREE.Vector3(origin.x + dir.x * 0.65, origin.y + dir.y * 0.65 - 0.06, origin.z + dir.z * 0.65);
    if (this.projectiles) {
      this.projectiles.spawn(def, spawn, dir, { owner: this, team: this.team });
    } else {
      // 兜底：没有弹射物引擎时退化为一发起爆
      this.explodeProjectile(def.ptype || 'gl', spawn.x + dir.x * 2, Math.max(0.3, spawn.y + dir.y * 2), spawn.z + dir.z * 2, def, null, {});
    }
    // 枪口焰 + 尾焰烟（发射筒前后都有烟）
    this.effects.muzzleFlash([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd, { size: 0.7, light: 30, color: 0xffc070 });
    if (this.effects.muzzleSmoke) {
      for (let i = 0; i < 3; i++) this.effects.muzzleSmoke([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd);
      // 后喷尾焰（无后坐力炮 / 火箭筒标志性的身后喷烟）
      const back = { x: -fwd.x, y: 0.25, z: -fwd.z };
      const bp = [origin.x - fwd.x * 0.7, origin.y - 0.25, origin.z - fwd.z * 0.7];
      this.effects._puff && this.effects._puff(bp, [back.x, back.y, back.z], 0xd8d5ce, 4, 1.0, 0.45);
      this.effects._sparks && this.effects._sparks(bp, [-fwd.x, 0.1, -fwd.z], 12, 0xffb050, 4.5);
    }
    this.sfx.play(def.sound || 'rpg', { vol: 1.0 });
    if (this.effects.shake !== undefined) this.effects.shake = Math.max(this.effects.shake, def.ptype === 'rocket' ? 0.42 : 0.22);
    // 后坐力
    const kickMul = (this.crouch ? 0.82 : 1) * this._stRecoilMul();
    const kickV = def.recoilV * (0.85 + Math.random() * 0.3) * kickMul;
    const kickH = def.recoilH * (Math.random() - 0.5) * 2 * kickMul;
    this.pitch = clamp(this.pitch + kickV * R, -1.52, 1.52);
    this.yaw += kickH * R;
    this.recoverPitch += kickV * R * 0.85;
    this.recoverYaw += kickH * R * 0.85;
    this.kick = 1.4;
    if (this.physics && def.ptype === 'gl') {
      // 榴弹发射器抛壳（大号黄铜弹壳）
      const ep = new THREE.Vector3(camPos.x + right.x * 0.22 + fwd.x * 0.1, camPos.y - 0.12, camPos.z + right.z * 0.22 + fwd.z * 0.1);
      this.physics.ejectCasing(ep, right, fwd, true, { x: this.vel.x, z: this.vel.z });
    }
    if (this.netSend) this.netSend({ t: 'shoot', w: def.id });
    if (this.police) this.police.reportCrime('gunshot', this.pos);
    this.hud.setWeapon(def, st.ammo.mag, st.ammo.reserve);
  }

  // 弹射物爆炸结算（kind: 'rocket' 火箭弹 / 'gl' 40mm 榴弹）—— 由 ProjectileEngine 命中时回调
  explodeProjectile(kind, x, y, z, def, p, info = {}) {
    const time = (this.G && this.G.time) || 0;
    const px = x, py = Math.max(0.2, y), pz = z;
    // v4.31：RPG / 榴弹 爆炸交给 HazardSystem 统一结算（预设表 / 遮挡 / 破片 / 破墙 / 载具 / 玩家自伤 / 起火 / 联网）
    if (this.hazard) {
      const isR = kind === 'rocket';
      this.hazard.explode({
        kind: isR ? 'rocket' : 'gl',
        x: px, y: py, z: pz,
        radius: (def && def.radius) || (isR ? 9.5 : 5.6),
        damage: (def && def.damage) || (isR ? 320 : 140),
        def: def || null, owner: this, team: this.team, net: true,
        direct: (info && info.directId) ? { id: info.directId, part: info.directPart || 'body', extra: isR ? 80 : 45 } : null,
      });
      return;
    }
    if (kind === 'rocket') {
      const rEff = (def && def.radius) || 9.5, dmgEff = (def && def.damage) || 320;
      this.effects.explosion([px, py, pz], rEff);
      this.effects.decal([px, 0.01, pz], [0, 1, 0], 'scorch', rEff * 0.6);
      this.sfx.spatial('explosion', px, py, pz, { vol: 1.25, maxDist: 170 });
      this.effects.shake = Math.max(this.effects.shake, 0.95);
      if (this.physics) {
        this.physics.applyExplosion(px, py, pz, rEff * 1.75, 11.0);
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 22, 0x51565c, 7.6, 'metal');
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 14, 0x8a6e4a, 5.8, 'wood');
        this.applyBlast(px, py, pz, rEff * 1.45, 12.5);
      }
      if (this.destruct) this.destruct.damageArea(px, py, pz, rEff * 1.3, 1500);
      this._explodeDamage(px, py, pz, rEff, dmgEff, def, false);
      this._explosionStatuses(px, py, pz, rEff * 1.2);
      // 直击人物额外伤害（直接命中火箭弹）
      if (info.directId && this.remote) {
        const r = this.remote.players && this.remote.players.get(info.directId);
        if (r && r.alive) {
          const extra = 80;
          if (this.solo) { const res = this.remote.soloDamage(info.directId, extra); if (res && res.killed) this.hud.killfeed && this.hud.killfeed('你', r.info.name, def ? def.cn : 'RPG-7', false, true); }
          else if (!r.cop && this.netSend) this.netSend({ t: 'hit', target: info.directId, dmg: extra, part: info.directPart || 'body', ap: 1.0, weapon: def ? def.id : 'rpg7' });
        }
      }
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });
    } else {
      const rEff = (def && def.radius) || 5.6, dmgEff = (def && def.damage) || 140;
      this.effects.explosion([px, py, pz], rEff);
      this.effects.decal([px, 0.01, pz], [0, 1, 0], 'scorch', rEff * 0.5);
      this.sfx.spatial('explosion', px, py, pz, { vol: 1.05, maxDist: 105 });
      if (this.physics) {
        this.physics.applyExplosion(px, py, pz, rEff * 1.3, 7.4);
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 8, 0x51565c, 5.6, 'metal');
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 5, 0x8a6e4a, 4.6, 'wood');
        this.applyBlast(px, py, pz, rEff * 1.1, 7.2);
      }
      if (this.destruct) this.destruct.damageArea(px, py, pz, rEff * 1.05, 420);
      this._explodeDamage(px, py, pz, rEff, dmgEff, def, false);
      this._explosionStatuses(px, py, pz, rEff * 0.95);
      if (info.directId && this.remote) {
        const r = this.remote.players && this.remote.players.get(info.directId);
        if (r && r.alive && !r.cop && this.netSend && !this.solo) this.netSend({ t: 'hit', target: info.directId, dmg: 45, part: info.directPart || 'body', ap: 0.9, weapon: def ? def.id : 'm79' });
        else if (r && r.alive && this.solo) this.remote.soloDamage(info.directId, 45);
      }
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });
    }
    if (this.netSend) this.netSend({ t: 'boom', kind: kind === 'rocket' ? 'rocket' : 'gl', x: px, y: py, z: pz });
  }

  _reportHit(targetId, dmg, part, def, point, remote, rawForSolo, hs) {
    const limbName = (p) => p === 'armL' ? '左臂' : p === 'armR' ? '右臂' : p === 'legL' ? '左腿' : p === 'legR' ? '右腿' : '';
    if (this.solo) {
      const reported = Math.max(1, Math.round(dmg));
      const dirV = this.getForward(new THREE.Vector3());
      const res = this.remote.soloDamage(targetId, reported, { dir: dirV, part, hs, dmg: reported, weapon: def, point });
      if (res) {
        this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.9 });
        this.hud.hitMarker(hs, res.killed || !!res.severed);
        if (res.severed) this.hud.notify(`💀 打断${limbName(res.severed)}！`, 'kill');
        if (res.killed) { this.sfx.play('kill', { vol: 0.9 }); this.hud.notify(`击杀 +$${def.killReward || 300}`, 'kill'); }
        this.hud.damageNumber && this.hud.damageNumber(point, reported, hs);
      }
      return;
    }
    // v1.6 联机：警员是各客户端本地模拟的（服务器不认识警员）→ 打中 / 击杀警员在本地结算（会触发袭警 / 杀警通缉）
    if (remote && remote.cop) {
      const reported = Math.max(1, Math.round(dmg));
      const dirV = this.getForward(new THREE.Vector3());
      const res = this.remote.soloDamage(targetId, reported, { dir: dirV, part, hs, dmg: reported, weapon: def, point });
      if (res) {
        this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.9 });
        this.hud.hitMarker(hs, res.killed || !!res.severed);
        if (res.severed) this.hud.notify(`💀 打断${limbName(res.severed)}！`, 'kill');
        if (res.killed) this.sfx.play('kill', { vol: 0.9 });     // 联机击杀警员不给赏金（金钱由服务器权威）
        this.hud.damageNumber && this.hud.damageNumber(point, reported, hs);
      }
      return;
    }
    this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.85 });
    this.hud.hitMarker(hs, false);
    const roundDmg = Math.round(dmg * 10) / 10;
    const dirV = this.getForward(new THREE.Vector3());
    // v3.9：联机开枪者本地先表现疼痛硬直 + 弹孔血迹 + 肢体耐久（断肢后服务器权威广播给所有人）
    const rr = this.remote.players && this.remote.players.get(targetId);
    if (rr && !rr.fixed) {
      // 疼痛硬直 / 闷哼 / 弹孔血迹立刻本地表现；断肢由服务器权威判定并广播 limb（含断肢刚体 + 屏幕血迹）
      this.remote._applyPain(rr, roundDmg, part, { dir: dirV, point, quietPain: false });
    }
    this.netSend && this.netSend({ t: 'hit', target: targetId, dmg: roundDmg, part, ap: def.armorPen, weapon: def.id });
  }

  melee(def, time) {
    // v4.38：断臂 → 挥刀变慢、伤害下降；断右臂无法重击；双臂全断只剩 45% 伤害
    const _aSevM = this._armSevered();
    const heavy = this.mouse.right && !_aSevM.r;
    const _meleeMul = _aSevM.both ? 0.45 : _aSevM.any ? 0.72 : 1;
    this.fireLatch = true;
    this.wstate.nextShot = time + (_aSevM.any ? 0.62 : 0.42);
    this.meleeAnim = 1; this.kick = 1;
    this.sfx.play('knife', { vol: 0.9 });
    const origin = this.getEyePos(new THREE.Vector3());
    const dir = this.getForward(new THREE.Vector3());
    const reach = def.reach || 1.9;
    const mh = this.map.raycast(origin, dir, reach);
    const maxT = mh ? mh.t : reach;
    const ph = this.remote.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxT);
    if (ph) {
      const dmg = (heavy ? def.heavyDamage : def.damage) * _meleeMul;
      this.effects.bloodSpray(ph.point, dir, { part: ph.part, hs: ph.part === 'head', heavy, ground: ph.remote ? [ph.remote.x, ph.remote.y + 0.012, ph.remote.z] : null });
      this.sfx.play('knife_hit', { vol: 0.9 });
      this._reportHit(ph.id, dmg, ph.part, def, ph.point, ph.remote, dmg, ph.part === 'head');
    } else if (mh) {
      const mDecal = this.effects.impact(mh.point, mh.normal, mh.mat);
      if (mDecal && mh.box && mh.box.destr) mDecal.userData.decalOwner = mh.box.destr;   // v4.44：近战弹痕归属破坏件
      // v3.8：军刀可以一刀劈碎窗玻璃 / 砍坏掩体
      if (this.destruct && mh.box && mh.box.destr) this.destruct.bulletHit(mh.box.destr, { damage: heavy ? 34 : 18, pen: heavy ? 1.1 : 0.7, type: 'melee' }, mh.point, mh.normal);
    }
    if (this.netSend) this.netSend({ t: 'shoot', w: 'knife' });
  }

  /* ------------------------------ 投掷物 ------------------------------ */

  throwGrenade(def, time) {
    const g = def.gtype;
    if (this.loadout.grenades[g] <= 0) return;
    this.fireLatch = true;
    this.loadout.grenades[g] -= 1;
    const boost = (g === 'he' && this.role === 'breacher' && this.skillT > 0) ? 1 : 0;   // v1.9 高爆改装：下一颗 HE 强化
    if (boost) { this.skillT = 0; this.hud.notify('高爆手雷已投出：伤害 +60% · 范围 +30%', 'kill'); }
    this.wstate.nextShot = time + 0.85;
    this.kick = 0.8;
    const origin = this.getEyePos(new THREE.Vector3());
    const fwd = this.getForward(new THREE.Vector3());
    const p = new THREE.Vector3(origin.x + fwd.x * 0.35, origin.y - 0.08 + fwd.y * 0.35, origin.z + fwd.z * 0.35);
    const v = new THREE.Vector3(fwd.x * def.throwSpeed, fwd.y * def.throwSpeed + 2.2, fwd.z * def.throwSpeed).add(new THREE.Vector3(this.vel.x * 0.5, 0, this.vel.z * 0.5));
    const mesh = createViewModel(def.id);
    mesh.position.copy(p); this.engine.scene.add(mesh);
    if (this.physics) {
      const ent = this.physics.createGrenade(mesh, p, v, g);       // Rapier 刚体：重力、弹跳、滚动、CCD 防穿墙
      this.grenades.push({ kind: g, def, phys: ent, pos: ent.pos, vel: v, fuse: def.fuse, mesh, bounces: 0, landed: false, boost });
    } else {
      this.grenades.push({ kind: g, def, pos: p, vel: v, fuse: def.fuse, mesh, spin: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 12), bounces: 0, landed: false, boost });
    }
    this.sfx.play('draw', { vol: 0.5 });
    this.hud.setGrenades(this.loadout.grenades, this.current);
    if (this.loadout.grenades[g] <= 0) {
      // 还有别的投掷物就切下一个，否则回到上一把枪
      let next = null;
      for (const k of NADE_ORDER) if (this.loadout.grenades[k] > 0) { next = 'nade:' + k; break; }
      if (next && this.current === 'nade:' + g) this.switchTo(next);
      else if (this.current === 'nade:' + g) this.switchTo(this.lastWeapon && this.lastWeapon !== this.current ? this.lastWeapon : 'knife');
    }
  }

  _updateGrenades(dt, time) {
    const list = this.grenades;
    for (let i = list.length - 1; i >= 0; i--) {
      const gr = list[i];
      gr.fuse -= dt;
      let exploded = false;
      if (gr.phys) {
        // —— Rapier 刚体：位置/姿态由物理世界求解（反弹、滚动、碰撞、CCD），这里只读状态 ——
        const p = gr.pos;
        if ((gr.kind === 'molotov' || gr.kind === 'incendiary') && gr.phys.bounce >= 1) {
          const lv = gr.phys.rb.linvel();
          if (Math.hypot(lv.x, lv.y, lv.z) < 2.2) exploded = true;      // 砸到东西碎掉
        }
        if (gr.phys.bounce > 0 && gr.phys.bounce !== gr._lastB) {
          gr._lastB = gr.phys.bounce;
          gr.bounces = gr.phys.bounce;
          if (p.y < 1.0) gr.landed = true;
        }
        if (p.y < -3) exploded = true;
        // v4.30：投掷物飞行拖尾（读轨迹更清楚）+ 落水起爆
        gr._trailT = (gr._trailT || 0) - dt;
        if (gr._trailT <= 0) {
          const lv = gr.phys.rb.linvel(); const spd = Math.hypot(lv.x, lv.y, lv.z);
          if (spd > 7) { gr._trailT = 0.035; this.effects._puff && this.effects._puff([p.x, p.y, p.z], [0, 0.25, 0], gr.kind === 'molotov' || gr.kind === 'incendiary' ? 0x8a8680 : 0xd6d4ce, 1, 0.24, 0.2); }
        }
      } else {
        // 降级：旧版射线反弹
        gr.fuse -= 0; void dt;
      }
      if (gr.fuse <= 0) exploded = true;
      if (exploded) {
        this._explodeGrenade(gr, time);
        this.engine.scene.remove(gr.mesh);
        if (gr.phys) this.physics.removeGrenade(gr.phys);
        list.splice(i, 1);
      }
    }
  }

  _explodeGrenade(gr, time) {
    const def = gr.def, p = gr.pos, kind = gr.kind;
    const px = p.x, py = Math.max(0.2, p.y), pz = p.z;
    // v4.31：高爆 / 破片手雷 → HazardSystem（预设表 / 遮挡 / 破片射线 / 连锁引爆 / 自伤 / 联网广播）
    if (this.hazard && (kind === 'he' || kind === 'frag')) {
      const bm = gr.boost ? 1.6 : 1, br = gr.boost ? 1.3 : 1;
      this.hazard.explode({ kind, x: px, y: py, z: pz, radius: def.radius * br, damage: def.damage * bm, def, owner: this, team: this.team, net: true });
      return;
    }
    // v4.31：燃烧瓶 / 燃烧弹 → FireSystem（火格蔓延 / 燃料 / 风向 / 持久火场 / 油桶殉爆 / 联网广播）
    if (this.hazard && (kind === 'molotov' || kind === 'incendiary')) {
      this.sfx.spatial('glass', px, py, pz, { vol: 0.9 });
      this.sfx.spatial('fire', px, py, pz, { vol: 0.9 });
      this.effects.shake = Math.max(this.effects.shake, 0.1);
      this.hazard.fire.start(px, pz, { radius: def.radius, duration: def.duration, dps: def.dps, source: kind, owner: this, team: this.team, def });
      if (this.netSend) this.netSend({ t: 'boom', kind, x: px, y: py, z: pz });
      return;
    }
    if (kind === 'he') {
      const bm = gr.boost ? 1.6 : 1, br = gr.boost ? 1.3 : 1;                      // v1.9 爆破兵高爆改装：伤害 +60% 范围 +30%
      const rEff = def.radius * br, dmgEff = def.damage * bm;
      this.effects.explosion([px, py, pz], rEff);
      this.effects.decal([px, 0.01, pz], [0, 1, 0], 'scorch', rEff * 0.5);
      this.sfx.spatial('explosion', px, py, pz, { vol: gr.boost ? 1.1 : 1.0, maxDist: gr.boost ? 110 : 90 });
      if (this.physics) {
        this.physics.applyExplosion(px, py, pz, rEff * 1.45, gr.boost ? 8.6 : 7.2);   // 木箱/油桶/布娃娃被掀飞
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, gr.boost ? 16 : 12, 0x8a6e4a, 4.6, 'wood');
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 5, 0x6f6f6f, 5.2, 'metal');
        this.applyBlast(px, py, pz, rEff * 1.25, gr.boost ? 8.0 : 6.6);                // 玩家自己也会被气浪推开
      }
      if (this.destruct) this.destruct.damageArea(px, py, pz, rEff * 1.15, 340 * bm);   // v2.0：爆炸拆墙 / 炸掩体（1 颗 HE 直接命中可拆掉 1 块砖墙 / 混凝土路障）
      this._explodeDamage(px, py, pz, rEff, dmgEff, def, false);
      this._explosionStatuses(px, py, pz, rEff);   // v4.0：爆炸状态 —— 脑震荡 / 倒地 / 燃烧
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });   // v1.4：爆炸 → 警方通缉
    } else if (kind === 'flash') {
      this.effects.flashBurst([px, py, pz]);
      this.sfx.spatial('flash', px, py, pz, { vol: 0.9, maxDist: 50 });
      this.applyFlash(px, py, pz, def.radius, def.maxBlind);
    } else if (kind === 'smoke') {
      this.effects.smokeCloud([px, py, pz], def.radius, def.duration);
      this.sfx.spatial('smoke', px, py, pz, { vol: 0.9, maxDist: 45 });
    } else if (kind === 'frag') {
      // v3.7 破片手雷：更大范围 + 18 片预制破片飞溅 + 强拆墙
      const rEff = def.radius, dmgEff = def.damage;
      this.effects.explosion([px, py, pz], rEff);
      this.effects.decal([px, 0.01, pz], [0, 1, 0], 'scorch', rEff * 0.55);
      this.sfx.spatial('explosion', px, py, pz, { vol: 1.15, maxDist: 115 });
      if (this.physics) {
        this.physics.applyExplosion(px, py, pz, rEff * 1.55, 8.2);
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 18, 0x51565c, 6.4, 'metal');
        this.physics.spawnDebris(px, Math.max(0.3, py), pz, 10, 0x8a6e4a, 5.0, 'wood');
        this.applyBlast(px, py, pz, rEff * 1.3, 7.4);
      }
      if (this.destruct) this.destruct.damageArea(px, py, pz, rEff * 1.2, 460);
      this._explodeDamage(px, py, pz, rEff, dmgEff, def, false);
      this._explosionStatuses(px, py, pz, rEff);   // v4.0：爆炸状态 —— 脑震荡 / 倒地 / 燃烧
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });
    } else if (kind === 'stun') {
      // v3.7 震撼弹：强闪光 + 2.8 秒减速 50% / 转向发飘
      this.effects.flashBurst([px, py, pz]);
      this.sfx.spatial('flash', px, py, pz, { vol: 1.0, maxDist: 55 });
      this.applyFlash(px, py, pz, def.radius, def.maxBlind);
      this.applyStun(px, py, pz, def.radius, def.stun);
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });
    } else if (kind === 'molotov' || kind === 'incendiary') {
      this.sfx.spatial('glass', px, py, pz, { vol: 0.9 });
      this.effects.fireArea([px, py, pz], def.radius, def.duration);
      this.sfx.spatial('fire', px, py, pz, { vol: 0.9 });
      this.effects.shake = Math.max(this.effects.shake, 0.1);
      this.fireZones.push({ x: px, z: pz, r: def.radius, until: time + def.duration, nextTick: time + 0.15, dps: def.dps, def });
    } else if (kind === 'gas') {
      // v4.0 毒气弹：绿色毒雾云（毒气区持续 12 秒）—— 进入者持续中毒（画面变绿 + 持续掉血），毒雾里的 NPC 也会中毒
      this.effects.gasCloud([px, py, pz], def.radius, def.duration);
      this.sfx.spatial('gas', px, py, pz, { vol: 0.95, maxDist: 55 });
      this.sfx.spatial('smoke', px, py, pz, { vol: 0.5, maxDist: 40 });
      this.remote.forEach((rp) => { if (!rp.alive || rp.cop) return; const d = Math.hypot(rp.x - px, rp.z - pz); if (d <= def.radius + 0.5) this.remote.applyStatus(rp.id, 'poison', 6); });
    } else if (kind === 'cryo') {
      // v4.0 冰霜弹：范围冰冻冲击 —— 蓝白冰爆 + 冰晶粒子，范围内敌人冻伤（移速 -35% / 持续掉血 / 画面结霜 / 镜头发抖）
      const rC = def.radius;
      this.effects.frostBurst([px, py, pz], rC);
      this.sfx.spatial('frost', px, py, pz, { vol: 1.0, maxDist: 60 });
      this.applyBlast(px, py, pz, rC * 0.7, 2.2);
      // v4.31：冰霜冲击波把范围内火场压灭（降温/结霜 → 火格清零）
      if (this.hazard && this.hazard.fire) this.hazard.fire.extinguish(px, pz, rC * 1.15);
      const dSelf = Math.hypot(this.pos.x - px, this.pos.y + 1 - py, this.pos.z - pz);
      if (dSelf <= rC) this.addStatus('frost', 5 + 2 * (1 - dSelf / rC));
      this.remote.forEach((rp) => { if (!rp.alive || rp.cop) return; const d = Math.hypot(rp.x - px, rp.z - pz); if (d <= rC) this.remote.applyStatus(rp.id, 'frost', 8); });
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });
    } else if (kind === 'decoy') {
      // v3.7 诱饵手雷：9 秒内间歇模拟步枪 / 冲锋枪连发，把敌人与警察吸引过来
      this.decoys.push({ x: px, y: py, z: pz, until: time + (def.duration || 9), next: time + 0.2, def });
      this.sfx.spatial('beep', px, py, pz, { vol: 0.5, maxDist: 30 });
    }
    if (this.netSend) this.netSend({ t: 'boom', kind, x: px, y: py, z: pz });
  }

  // v4.0：爆炸状态 —— 自己 / 附近敌人按距离获得 脑震荡 / 倒地 / 燃烧（单机；联机由服务器权威下发 status）
  _explosionStatuses(px, py, pz, radius) {
    const dSelf = Math.hypot(this.pos.x - px, (this.pos.y + 1.0) - py, this.pos.z - pz);
    if (this.alive && dSelf < radius * 0.62) {
      const f = 1 - dSelf / (radius * 0.62);
      this.addStatus('concuss', 2.6 + 4.2 * f);
      if (dSelf < radius * 0.36) { this.addStatus('knockdown', 1.4 + 1.3 * (1 - dSelf / (radius * 0.36))); if (this.hud.flash && this.hud.flashPulse) this.hud.flashPulse(0.35); }
      if (dSelf < radius * 0.45) this.addStatus('burn', 3.2);
    }
    this.remote.forEach((rp) => {
      if (!rp.alive) return;
      const d = Math.hypot(rp.x - px, (rp.y + 1.0) - py, rp.z - pz);
      if (d >= radius * 0.62) return;
      const f = 1 - d / (radius * 0.62);
      this.remote.applyStatus(rp.id, 'concuss', 2.4 + 3.6 * f);
      if (d < radius * 0.36) this.remote.applyStatus(rp.id, 'knockdown', 1.4 + 1.2 * (1 - d / (radius * 0.36)));
      if (d < radius * 0.45) this.remote.applyStatus(rp.id, 'burn', 4.5);
    });
  }

  // v3.7 震撼弹：范围内玩家被震得减速（0.5 倍速）并视角晃动
  applyStun(x, y, z, radius, dur) {
    if (!this.alive) return;
    const cx = this.pos.x, cy = this.pos.y + 1.0, cz = this.pos.z;
    const d = Math.hypot(cx - x, cy - y, cz - z);
    if (d > radius) return;
    const dy = Math.abs(cy - y);
    const open = dy > 6 ? true : this.map.hasLOS(cx, cy, cz, x, y + 0.2, z);
    if (!open) return;
    const f = 1 - d / radius;
    const sd = dur * (0.45 + 0.55 * f);
    this.stunT = Math.max(this.stunT, sd);
    this.hud.flash(Math.min(1.5, 0.9 + f * 0.6));
    this.addStatus('stun', sd);              // v4.0：眩晕统一走状态系统（移速 -50% / 禁跳 / 禁冲 / 扩散 +55% / 视野剧烈晃动）
    this.sfx.play('flash', { vol: 0.5 });
  }

  // v3.7 C4 埋设：手持 C4 时按住左键 3.2 秒（必须站在地面、基本不动）
  _updateC4Plant(dt, time) {
    const def = WEAPONS[this.wstate.id];
    const holding = def && def.type === 'c4' && this.loadout.c4 > 0;
    if (!holding || !this.alive || this.frozen || this.buildActive || this.inVehicle) {
      this.c4Plant = Math.max(0, this.c4Plant - dt * 3);
      this._c4Tick = -1;
      if (this.hud && this.hud.setAction) this.hud.setAction(null);
      return;
    }
    const pressing = this.mouse.left && this.onGround && this.speedH < 1.6;
    if (pressing) {
      this.c4Plant += dt / 3.2;
      const tk = Math.floor(this.c4Plant * 14);
      if (tk !== this._c4Tick) { this._c4Tick = tk; this.sfx.play('click', { vol: 0.4 }); }
      if (this.c4Plant >= 1) {
        this.c4Plant = 0; this._c4Tick = -1;
        this.loadout.c4 = 0;
        if (this.hud && this.hud.setAction) this.hud.setAction(null);
        if (this.onPlantC4) this.onPlantC4({ x: this.pos.x, y: this.pos.y, z: this.pos.z });
        // 埋完自动切回主武器
        const back = this.loadout.primary ? 'primary' : this.loadout.secondary ? 'secondary' : 'knife';
        this.switchTo(back, true);
        return;
      }
      if (this.hud && this.hud.setAction) this.hud.setAction('正在安放 C4 炸药…（别松手）', this.c4Plant, '#ff5a3c');
    } else {
      this.c4Plant = Math.max(0, this.c4Plant - dt * 2.2);
      this._c4Tick = -1;
      if (this.hud && this.hud.setAction) this.hud.setAction(this.c4Plant > 0.01 ? '已松开 — 按住左键继续安放 C4' : '按住左键安放 C4 炸药（3.2 秒）', this.c4Plant, '#ff5a3c');
    }
  }

  // 爆炸气浪击退（本地玩家）：距离越近越猛，带向上分量；会被墙挡住一部分
  applyBlast(x, y, z, radius, power = 6.0) {
    if (!this.alive) return;
    const cx = this.pos.x, cy = this.pos.y + 0.9, cz = this.pos.z;
    const dx = cx - x, dy = cy - y, dz = cz - z;
    const d = Math.hypot(dx, dy, dz);
    if (d > radius) return;
    let f = Math.pow(1 - d / radius, 1.25);
    if (d > 1.2 && !this.map.hasLOS(x, y + 0.3, z, cx, cy, cz)) f *= 0.3;
    const k = power * f;
    const h = Math.hypot(dx, dz) || 0.001;
    this.vel.x += (dx / h) * k; this.vel.z += (dz / h) * k;
    this.vel.y = Math.max(this.vel.y, 0) + k * 0.45;
    if (k > 1.2) { this.onGround = false; this.airTime = 0; }
    this.effects.shake = Math.max(this.effects.shake, Math.min(0.6, 0.1 + f * 0.55));
  }

  // 对范围内远程玩家结算爆炸伤害（抛射者本地计算 → 逐人上报命中）
  _explodeDamage(x, y, z, radius, maxDmg, def, isFire) {
    // v4.16：爆炸 / 火区 → 范围内的车辆与船上载具（耐久 -、玻璃震碎、可能连环殉爆）
    if (this.vehdmg) { try { this.vehdmg.areaDamage(x, y, z, radius, maxDmg * 1.35, isFire); } catch (e) {} }
    const targets = [];
    this.remote.forEach((r) => {
      if (!r.alive) return;
      const cy = r.y + 0.9;
      const d = Math.hypot(r.x - x, cy - y, r.z - z);
      if (d > radius) return;
      let f = Math.pow(Math.max(0, 1 - d / radius), 0.85);
      if (y > 0.5 && !this.map.hasLOS(x, y, z, r.x, cy, r.z)) f *= 0.45;   // 隔墙减伤
      targets.push({ r, dmg: maxDmg * f });
    });
    for (const t of targets) {
      const dmg = Math.max(1, Math.round(t.dmg));
      if (this.solo) {
        const res = this.remote.soloDamage(t.r.id, dmg);
        if (res && res.killed) { this.sfx.play('kill', { vol: 0.9 }); this.hud.notify(`击杀 +$${def.killReward || 300}`, 'kill'); this.hud.killfeed('你', t.r.info.name, def.cn, false, true); }
      } else if (t.r.cop) {
        // v1.6 联机：爆炸波及警员 → 本地结算（不走服务器）
        const res = this.remote.soloDamage(t.r.id, dmg);
        if (res && res.killed) this.sfx.play('kill', { vol: 0.9 });
      } else if (this.netSend) {
        this.netSend({ t: 'hit', target: t.r.id, dmg, part: 'body', ap: 0.85, weapon: def.id });
      }
    }
  }

  // 闪光弹致盲（本地视角计算：距离 + 朝向 + 视线遮挡）
  applyFlash(x, y, z, radius, maxBlind) {
    if (!this.alive) return;
    const eye = this.getEyePos(new THREE.Vector3());
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius) return;
    if (!this.map.hasLOS(eye.x, eye.y, eye.z, x, y + 0.2, z)) return;
    const fwd = this.getForward(new THREE.Vector3());
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (dist || 1);
    const facing = clamp((dot + 0.45) / 1.45, 0, 1);
    const dfac = Math.max(0, 1 - dist / radius);
    const t = maxBlind * Math.pow(facing, 1.5) * (0.3 + 0.7 * dfac);
    if (t > 0.3) { const d = Math.min(5, t); this.hud.flash(d); this.addStatus('flash', d, { silent: true }); this.sfx.play('flash', { vol: 0.5 }); }
  }

  /* ------------------------------- 物理 / 更新 ------------------------------- */

  update(dt, time) {
    const def = WEAPONS[this.wstate.id] || WEAPONS.knife;
    if (this.skillT > 0) this.skillT = Math.max(0, this.skillT - dt);     // v1.9：职业技能持续时间 / 冷却
    if (this.skillCd > 0) this.skillCd = Math.max(0, this.skillCd - dt);
    const inputActive = this.enabled && this.alive && !this.blocked();

    // 视角
    if (inputActive) {
      const zoom = this.scopeLevel ? this.scopeZoom : 1;
      const s = this.sensitivity * 0.0021 / zoom;
      this.yaw -= this.mouse.dx * s;
      this.pitch = clamp(this.pitch - this.mouse.dy * s, -1.52, 1.52);
      this.swayX += (-this.mouse.dx * 0.0007 - this.swayX) * Math.min(1, dt * 9);
      this.swayY += (this.mouse.dy * 0.0006 - this.swayY) * Math.min(1, dt * 9);
      this.swayX = clamp(this.swayX, -0.05, 0.05); this.swayY = clamp(this.swayY, -0.05, 0.05);
    }
    this.mouse.dx = 0; this.mouse.dy = 0;

    if (!this.alive) {
      // 阵亡视角：镜头缓缓倒下
      this.eyeH += (0.35 - this.eyeH) * Math.min(1, dt * 4);
      this.camera.position.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0.35 * (1 - this.eyeH / 1.0));
      this.effects.update && 0;
      return;
    }

    /* ---------- v4.17：列车乘坐（位置 / 镜头交给 RailsSystem.rideWorld） ---------- */
    if (this.ride) {
      this.mouse.left = false; this.mouse.right = false;
      if (this.painT > 0) this.painT = Math.max(0, this.painT - dt);
      if (this.adrenT > 0) this.adrenT = Math.max(0, this.adrenT - dt);
      if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
      if (this.cloakT > 0) { this.cloakT = Math.max(0, this.cloakT - dt); if (!this.cloakT && this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 }); }
      this._tickDrug(dt); this._tickStatuses(dt, time);
      this.crouch = false;
      if (this.vm) this.vm.visible = false;
      for (let i = this.fireZones.length - 1; i >= 0; i--) { if (time > this.fireZones[i].until) this.fireZones.splice(i, 1); }
      const r = this.ride, w = r.sys.rideWorld(r, _rideOut);
      const sp = r.sys.rideSpeed ? r.sys.rideSpeed(r) : 0;
      this.pos.set(w.x, w.y, w.z); this.vel.set(0, 0, 0); this.onGround = true; this.speedH = sp;
      this.eyeH += (1.62 - this.eyeH) * Math.min(1, dt * 9);
      const bob = Math.sin(time * (6.5 + sp * 0.55)) * 0.011 * (0.3 + Math.min(1, sp / 4));
      this.camera.position.set(w.x, w.y + this.eyeH + bob, w.z);
      this.camera.rotation.set(this.pitch, this.yaw, w.roll || 0);
      if (this.char && this.physics && this.physics.teleportCharacter) this.physics.teleportCharacter(this.char, w.x, w.y, w.z);
      return;
    }

    /* ---------- v4.47：电梯乘坐（位置 / 镜头由 ElevatorSystem 驱动；全程锁定在轿厢内） ---------- */
    if (this.elevator) {
      this.mouse.left = false; this.mouse.right = false;
      if (this.painT > 0) this.painT = Math.max(0, this.painT - dt);
      if (this.adrenT > 0) this.adrenT = Math.max(0, this.adrenT - dt);
      if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
      if (this.cloakT > 0) { this.cloakT = Math.max(0, this.cloakT - dt); if (!this.cloakT && this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 }); }
      this._tickDrug(dt); this._tickStatuses(dt, time);
      this.crouch = false;
      if (this.vm) this.vm.visible = false;
      for (let i = this.fireZones.length - 1; i >= 0; i--) { if (time > this.fireZones[i].until) this.fireZones.splice(i, 1); }
      const ew = this.elevator.w;
      this.yaw = this.elevator.yaw;
      this.pos.set(ew.x, ew.y, ew.z); this.vel.set(0, 0, 0); this.onGround = true; this.speedH = 0;
      this.eyeH += (1.62 - this.eyeH) * Math.min(1, dt * 9);
      this.camera.position.set(ew.x, ew.y + this.eyeH, ew.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      if (this.char && this.physics && this.physics.teleportCharacter) this.physics.teleportCharacter(this.char, ew.x, ew.y, ew.z);
      return;
    }

    /* ---------- 载具驾驶（相机与移动交给 VehicleManager） ---------- */
    if (this.inVehicle) {
      this.mouse.left = false; this.mouse.right = false;
      if (this.painT > 0) this.painT = Math.max(0, this.painT - dt);
      if (this.adrenT > 0) this.adrenT = Math.max(0, this.adrenT - dt);
      if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
      if (this.scanT > 0) this.scanT = Math.max(0, this.scanT - dt);
      if (this.bootsT > 0) this.bootsT = Math.max(0, this.bootsT - dt);
      if (this.lootBoostT > 0) this.lootBoostT = Math.max(0, this.lootBoostT - dt);
      if (this.cloakT > 0) { this.cloakT = Math.max(0, this.cloakT - dt); if (!this.cloakT && this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 }); }
      this._tickDrug(dt); this._tickStatuses(dt, time);   // v4.0：载具中同样结算状态 / 持续伤害
      const stV = this.wstate;
      if (stV.drawing > 0) stV.drawing = Math.max(0, stV.drawing - dt);
      if (stV.reloading > 0) {
        stV.reloading = Math.max(0, stV.reloading - dt);
        if (stV.reloading === 0 && stV.ammo) {
          const dv = WEAPONS[stV.id]; const need = dv.mag - stV.ammo.mag; const take = Math.min(need, stV.ammo.reserve);
          stV.ammo.mag += take; stV.ammo.reserve -= take; this.hud.setWeapon(dv, stV.ammo.mag, stV.ammo.reserve);
        }
      }
      this.crouch = false;
      if (this.vm) this.vm.visible = false;
      for (let i = this.fireZones.length - 1; i >= 0; i--) { if (time > this.fireZones[i].until) this.fireZones.splice(i, 1); }
      if (this.vehicles) this.vehicles.cameraUpdate(dt);
      return;
    }

    /* ---------- 移动 ---------- */
    if (this.painT > 0) this.painT = Math.max(0, this.painT - dt);
    if (this.adrenT > 0) this.adrenT = Math.max(0, this.adrenT - dt);
    if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
    this._tickDrug(dt);   // v4.23：毒瘾窗口 / 戒断
    // v3.1：功能道具计时
    if (this.compassT > 0) {
      this.compassT = Math.max(0, this.compassT - dt);
      const ctr = this.compassTarget ? this.remote.players.get(this.compassTarget) : null;
      if (!ctr || !ctr.alive || ctr.inVehicle || ctr.info.team === this.team) {
        const nx = this.pickCompassTarget(this.compassTarget);
        if (nx) { this.compassTarget = nx.id; this.hud.notify(`◎ 指南针目标阵亡，自动切换为「${nx.name}」`, ''); }
        else { this.compassT = 0; this.compassTarget = null; this.hud.notify('◎ 指南针失去目标', ''); }
      }
      if (this.compassT <= 0) this.compassTarget = null;
    }
    if (this.gliderT > 0) this.gliderT = Math.max(0, this.gliderT - dt);
    if (this.lootBoostT > 0) this.lootBoostT = Math.max(0, this.lootBoostT - dt);
    if (this.bootsT > 0) this.bootsT = Math.max(0, this.bootsT - dt);
    if (this.guardT > 0) this.guardT = Math.max(0, this.guardT - dt);
    if (this.scanT > 0) this.scanT = Math.max(0, this.scanT - dt);
    if (this.cloakT > 0) { this.cloakT = Math.max(0, this.cloakT - dt); if (!this.cloakT && this.netSend) this.netSend({ t: 'fx', kind: 'cloak', dur: 0 }); }
    if (this.stunT > 0) this.stunT = Math.max(0, this.stunT - dt);       // v3.7：震撼弹减速倒计时
    this._tickStatuses(dt, time);        // v4.0：状态计时 / 持续伤害 / 区域状态（火 / 毒 / 烟）
    this._updateCharms(dt, time);        // v3.5：徽章技能（蓄力 / 冷却 / 冲刺 / 护盾 / 血怒）
    if (this.charmUse && (this.blocked() || !this.enabled)) this.cancelCharm();
    const canMove = inputActive && !this.frozen;
    const K = this.keys;
    if (this.sit) {   // v4.6：坐在椅上 —— 移动 / 跳 / 开火以外的动作键回应为起身
      if (canMove && (K.has('KeyW') || K.has('KeyA') || K.has('KeyS') || K.has('KeyD') || K.has('Space'))) this.standUp();
    }
    if (this.pose !== 'stand' && this.pose !== 'crouch' && !this.onGround && this.vel.y < -2 && this.pose !== 'stand') this.setPose('stand');   // 被炸飞 / 高处下落自动起身
    const holdCrouch = canMove && K.has('ControlLeft');
    const lowPose = this.pose === 'prone' || this.pose === 'supine';
    const wantCrouch = holdCrouch || this.pose === 'crouch' || lowPose;
    this.crouch = wantCrouch;
    this.crouchT += ((this.crouch ? 1 : 0) - this.crouchT) * Math.min(1, dt * 12);
    const eyeTarget = this.sit ? this.sit.eyeH
      : this.pose === 'prone' ? 0.46 : this.pose === 'supine' ? 0.27
      : (this.hasStatus('knockdown') ? 0.58 : 1.66) - 0.54 * this.crouchT;   // v4.0：倒地时镜头贴地；v4.6：趴 / 仰躺贴地
    this.eyeH += (eyeTarget - this.eyeH) * Math.min(1, dt * (this.sit ? 9 : 14));

    let maxSpeed = 5.1 * (def.speed || 1);
    if (this.adrenT > 0) maxSpeed *= 1.25;   // 肾上腺素：移速 +25%
    if (this.coffeeT > 0) maxSpeed *= 1.12;  // v1.7 罐装咖啡：移速 +12%
    if (this.role === 'assault' && this.skillT > 0) maxSpeed *= 1.35;   // v1.9 疾风冲刺
    if (this.role === 'sniper' && this.skillT > 0) maxSpeed *= 0.6;     // v1.9 屏息凝神：站稳瞄准
    const walking = canMove && K.has('ShiftLeft');
    if (this.crouch) maxSpeed *= 0.46; else if (walking) maxSpeed *= 0.52;
    if (this.scopeLevel) maxSpeed *= 0.45;
    maxSpeed *= (this.chPass.move || 1);                                                // v3.5 疾风徽章：移速 +8%
    if (this.furyT > 0) maxSpeed *= 1.22;                                               // v3.5 血怒：移速 +22%
    maxSpeed *= this._stMoveMul();                                                      // v4.0：状态移速倍率（眩晕 0.5 / 倒地 0.28 / 冻伤 0.65 / 燃烧 0.9 / 中毒 0.85 / 呛烟 0.88 / 致盲 0.8）
    maxSpeed *= this._limbMoveMul();   // v4.38：腿伤 0.8× / 断一条腿 0.42× / 双腿全断只能爬
    if (this.pose === 'prone') maxSpeed *= 0.38; else if (this.pose === 'supine') maxSpeed *= 0.14;   // v4.6：匍匐 / 仰躺蠕行
    if (this.trench && this.trench.active && this.trench.carryingFlag && this.trench.carryingFlag()) maxSpeed *= 0.88;   // v4.65：阵地战携带敌方旗帜 → 移速 ×0.88
    if (this.sit) maxSpeed = 0;
    if (this.charmUse && CHARM_MAP[this.charmUse.id]) maxSpeed *= (CHARM_MAP[this.charmUse.id].chargeSlow || 0.75);   // 蓄力时减速
    if (this.dash) maxSpeed = 0;                                                        // 冲刺期间由冲刺速度接管
    // v4.49：NPC 不再硬挡 —— 挤过 NPC 时只施加软阻力（越贴近越慢，最低约 0.42×），行走 NPC 会让路
    if (this.npcs && this.npcs.resistMul) maxSpeed *= this.npcs.resistMul(this);

    let f = 0, r = 0;
    if (canMove) {
      if (K.has('KeyW') || K.has('ArrowUp')) f += 1;
      if (K.has('KeyS') || K.has('ArrowDown')) f -= 1;
      if (K.has('KeyD') || K.has('ArrowRight')) r += 1;
      if (K.has('KeyA') || K.has('ArrowLeft')) r -= 1;
      if (this.sit) { f = 0; r = 0; }
    }
    const fwdH = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rightH = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3().addScaledVector(fwdH, f).addScaledVector(rightH, r);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(maxSpeed);
    const swayA = this._stSwayAmp(time);   // v4.0：眩晕 / 中毒 / 脑震荡 → 走路方向发飘
    if (swayA > 0 && wish.lengthSq() > 0) { const cs = Math.cos(swayA), sn = Math.sin(swayA); const wx = wish.x * cs - wish.z * sn; wish.z = wish.x * sn + wish.z * cs; wish.x = wx; }

    if (this.onGround) {
      const k = Math.min(1, dt * 11);
      this.vel.x += (wish.x - this.vel.x) * k;
      this.vel.z += (wish.z - this.vel.z) * k;
      if (canMove && K.has('Space') && !this.jumpHeld && !this._stBlocksJump() && !this._limbBlocksJump() && this.pose === 'stand' && !this.sit) {   // v4.0：眩晕 / 倒地禁止起跳；v4.6 蹲/趴/仰躺/就座不许跳；v4.38：断腿禁止起跳
        this.vel.y = 5.75 * (this.bootsT > 0 ? 1.45 : 1) * this._stJumpMul(); this.onGround = false; this.jumpHeld = true;   // v3.1 弹簧战靴 +45%；v4.0 冻伤跳跃变矮
        this.sfx.play('jump', { vol: 0.6 });
      }
    }
    if (!K.has('Space')) this.jumpHeld = false;
    // v4.18 「鸦羽」二段跳：空中再按一次空格（需剧情解锁 abil.dbl）
    if (this.onGround) this.abJumps = 0;
    if (!this.onGround && this.abil.dbl && this.abJumps < 1 && canMove && K.has('Space') && !this.jumpHeld && !this.dash && this.pose === 'stand' && !this.sit && !this._stBlocksJump() && !this._limbBlocksJump() && this.vel.y < 5.4) {
      this.abJumps++; this.jumpHeld = true;
      this.vel.y = 5.65 * (this.bootsT > 0 ? 1.25 : 1) * this._stJumpMul();
      this.sfx.play('jump', { vol: 0.7 });
      const ef = this.effects; if (ef && ef.dashBurst) ef.dashBurst({ x: this.pos.x, y: this.pos.y + 0.1, z: this.pos.z }, 0xbfe9ff);
      if (ef && ef.ringBurst) try { ef.ringBurst(this.pos, 0xbfe9ff, 1.4); } catch (e) {}
    }
    // v4.18 「影步」冲刺（E 键 · 0.9s 冷却 · 0.26s 无敌位移 4.4m，可越过断桥缺口）
    if (canMove && this.abil.dash && !this.dash && K.has('KeyE') && !this.abDashHeld && time > this.abDashCd && !this._stBlocksDash() && !this._limbBlocksDash() && this.pose === 'stand' && !this.sit && !this.scopeLevel) {
      this.abDashHeld = true; this.abDashCd = time + 0.9;
      let dx, dz;
      if (f || r) { const v = new THREE.Vector3().addScaledVector(fwdH, f).addScaledVector(rightH, r).normalize(); dx = v.x; dz = v.z; }
      else { dx = -Math.sin(this.yaw); dz = -Math.cos(this.yaw); }
      this.dash = { t: 0.26, max: 0.26, dx, dz, speed: 17, dmg: 0, hit: new Set(), trail: 0, ab: true };
      this.vel.y = 0; this.onGround = false; this.hoverT = 0.001;
      this.invulnT = Math.max(this.invulnT, 0.3);
      this.effects.dashBurst && this.effects.dashBurst(this.pos, 0x9be7ff);
      this.sfx.play('charm_blitz', { vol: 0.8 });
    }
    if (!K.has('KeyE')) this.abDashHeld = false;
    // v3.1 御空锁：悬停 1 秒（期间不施加重力，垂直速度快速归零 → 定在空中）
    if (this.hoverT > 0) {
      this.hoverT = Math.max(0, this.hoverT - dt);
      this.vel.y += (0 - this.vel.y) * Math.min(1, dt * 12);
      this.onGround = false;
      if (this.hoverT === 0) this.vel.y = 0;
    } else if (!this.onGround) { this.vel.y -= 16 * dt; if (this.vel.y < -34) this.vel.y = -34; }
    // v3.1 滑翔翼：下落速度封顶 1.6m/s
    if (this.gliderT > 0 && !this.onGround && this.hoverT <= 0 && this.vel.y < -1.6) this.vel.y = -1.6;
    // v3.1 磁力抓钩：朝命中点快速拉拽，抵达后给一点向前上的惯性
    if (this.grappleT > 0) {
      this.grappleT -= dt;
      const g = this.grapple;
      if (!g) this.grappleT = 0;
      else {
        const dx = g.x - this.pos.x, dy = g.y - (this.pos.y + 0.95), dz = g.z - this.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.2 || this.grappleT <= 0) {
          this.grappleT = 0; this.grapple = null;
          const hl = Math.hypot(this.vel.x, this.vel.z) || 1;
          this.vel.x = this.vel.x / hl * 3.2; this.vel.z = this.vel.z / hl * 3.2; this.vel.y = Math.max(this.vel.y, 3.0);
          this.onGround = false;
        } else {
          const sp = Math.min(34, Math.max(12, dist * 3.6)); const inv = sp / dist;
          this.vel.set(dx * inv, dy * inv, dz * inv);
          this.onGround = false;
        }
      }
    }

    // v3.5 疾影徽章：冲刺期间强制水平速度、贴地直线突进
    if (this.dash) { this.vel.x = this.dash.dx * this.dash.speed; this.vel.z = this.dash.dz * this.dash.speed; this.vel.y = 0; this.onGround = false; }

    // —— 物理引擎求解真实碰撞（胶囊体 vs 全部静态/动态刚体：自动上台阶、贴地、沿墙滑动、能推开箱子）——
    let movedX = this.vel.x * dt, movedZ = this.vel.z * dt, grounded = false, hitCeil = false;
    if (this.char) {
      const r = this.physics.moveCharacter(this.char, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt);
      this.pos.x = r.x; this.pos.y = r.y; this.pos.z = r.z;
      movedX = r.x - (this._px !== undefined ? this._px : r.x); movedZ = r.z - (this._pz !== undefined ? this._pz : r.z);
      // v4.50：贴墙滑行 —— 斜向顶墙 / 贴墙走时把速度对齐到实际滑行切向并保住原速率（原实现撞墙每帧掉速，沿墙走会"挫"一下）
      //   自由行走（位移损失 <6%）仍走原混合公式，不改变正常手感
      const wantH = Math.hypot(this.vel.x, this.vel.z) * dt, gotH = Math.hypot(movedX, movedZ);
      if (dt > 1e-4) {
        if (wantH > 1e-4 && gotH > wantH * 0.30 && gotH < wantH * 0.94) {
          const tx = movedX / gotH, tz = movedZ / gotH, sp = wantH / dt;
          this.vel.x = tx * sp; this.vel.z = tz * sp;
        } else {
          this.vel.x = movedX / dt * (this.onGround ? 0.6 : 0.25) + this.vel.x * (this.onGround ? 0.4 : 0.75); this.vel.z = movedZ / dt * (this.onGround ? 0.6 : 0.25) + this.vel.z * (this.onGround ? 0.4 : 0.75);
        }
      }
      grounded = r.grounded; hitCeil = r.ceil;
      this._px = r.x; this._pz = r.z;
      if (hitCeil && this.vel.y > 0) this.vel.y = 0;
      if (grounded) {
        if (!this.onGround) {
          const impactV = -this.vel.y;
          this.lastImpactV = impactV;
          if (impactV > 3.6) { this.sfx.play('land', { vol: Math.min(0.9, impactV / 12) }); this.effects.shake = Math.max(this.effects.shake, Math.min(0.2, impactV / 55)); }
          // 落地缓冲：高速落地时镜头下沉
          this.bobPhase += 0.6;
          this.landDip = Math.max(this.landDip || 0, clamp(impactV / 9, 0.15, 1));   // v4.35：落地下蹲 + 枪身下坠缓冲
        }
        this.airTime = 0;
        this.vel.y = 0; this.onGround = true;
      } else {
        this.onGround = false; this.airTime += dt;
      }
      // v2.2：岛屿边界（SDF 推回岛内），不再是方形 ±cityHalf clamp
      if (this.map && this.map.constrainIsland) this.map.constrainIsland(this.pos, 0.9);
      else { const __lim = (this.map && this.map.cityHalf ? this.map.cityHalf : 45) - 1; this.pos.x = clamp(this.pos.x, -__lim, __lim); this.pos.z = clamp(this.pos.z, -__lim, __lim); }
    } else {
      // 无物理引擎时的降级路径（旧版 AABB）
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vel.y * dt;
      const height = 1.8 - 0.55 * this.crouchT;
      this.map.collideXZ(this.pos, 0.36, height, 0.42);
      const floor = this.map.floorHeight(this.pos.x, this.pos.z, 0.3, this.pos.y + 0.02);
      const _airV = this.vel.y, _wasG = this.onGround;
      if (this.onGround) { if (floor <= this.pos.y + 0.46 && floor >= this.pos.y - 0.5) this.pos.y = floor; else if (floor < this.pos.y - 0.5) this.onGround = false; }
      else if (this.pos.y <= floor) { this.pos.y = floor; this.vel.y = 0; this.onGround = true; }
      if (!_wasG && this.onGround) this.landDip = Math.max(this.landDip || 0, clamp(-_airV / 9, 0.15, 1));
    }
    if (this.sit) { this.pos.x = this.sit.x; this.pos.z = this.sit.z; this.pos.y = this.sit.sy !== undefined ? this.sit.sy : 0.02; this.vel.x = 0; this.vel.z = 0; }   // v4.6：就座锁定座位（v4.47：支持地下多层座椅高度）
    this.speedH = this.char && dt > 1e-4 ? Math.hypot(movedX, movedZ) / dt : Math.hypot(this.vel.x, this.vel.z);

    // v3.8：玻璃已碎的窗洞 → 朝窗户跑过去时自动撑窗翻越（向上小跳 ≈0.75m，轻松跨过 0.42m 窗台）
    if (this.onGround && this.alive && this.destruct && this.map.windowOpenings && time > (this._vaultCd || 0)) this._tryWindowVault(time);

    // 脚步声 + 视角起伏（v3.8：按地面材质区分脚步 —— 室外沥青 / 室内木地板 / 瓷砖 / 地毯 / 混凝土 / 楼梯 / 高架钢板）
    if (this.onGround && this.speedH > 1.2) {
      this.bobPhase += dt * (this.speedH * 1.7 + 2.0);
      this.bobAmp += (Math.min(1, this.speedH / 5) * (this.crouch ? 0.4 : 1) - this.bobAmp) * Math.min(1, dt * 8);
      this.stepDist += this.speedH * dt * (walking ? 0.7 : 1);
      if (this.stepDist > 2.3) {
        this.stepDist = 0;
        const snd = this._stepSound();
        this.sfx.play(snd, { vol: this.crouch ? 0.25 : walking ? 0.4 : 0.75 });
        if (this.effects.footDust && !this.crouch) this.effects.footDust(this.pos.x, this.pos.y, this.pos.z, snd === 'step' || snd === 'step_metal');   // v3.9：脚步扬尘
      }
    } else {
      this.bobAmp += (0 - this.bobAmp) * Math.min(1, dt * 8);
    }

    /* ---------- 武器计时 ---------- */
    const st = this.wstate;
    if (st.drawing > 0) st.drawing = Math.max(0, st.drawing - dt);
    if (st.reloading > 0) {
      st.reloading -= dt;
      const el = st.reloadingTotal - Math.max(0, st.reloading);
      const rkK = clamp(el / Math.max(0.05, st.reloadingTotal), 0, 1);
      const rk = st.reloadKind || (st.reloadKind = reloadKind(def));
      if (st.reloadNeed === undefined) st.reloadNeed = Math.max(1, Math.min(def.mag - (st.ammo ? st.ammo.mag : 0), st.ammo ? st.ammo.reserve : 0));
      // v4.35：音效和动作关键帧对齐（k = 0.10 抽匣 / 0.59 上匣 / 0.86 拉栓；霰弹逐发「咔哒」+ 最后泵动）
      if (rk === 'shotgun') {
        const n = Math.max(1, st.reloadNeed), per = 0.65 / n, t0 = 0.07;
        if (rkK >= t0 && rkK < t0 + 0.65) {
          const idx = Math.floor((rkK - t0) / per);
          while ((st.shellSnd || 0) <= idx) { st.shellSnd = (st.shellSnd || 0) + 1; this.sfx.play('shell', { vol: 0.75 }); }
        }
        if (!st.snd2 && rkK >= 0.66) { st.snd2 = true; this.sfx.play('reload_in', { vol: 0.8 }); }
        if (!st.snd3 && rkK >= 0.85) { st.snd3 = true; this.sfx.play('reload_bolt', { vol: 0.9 }); }
      } else if (rk === 'rocket') {
        if (!st.snd1 && rkK >= 0.28) { st.snd1 = true; this.sfx.play('reload_mag', { vol: 0.8 }); }
        if (!st.snd2 && rkK >= 0.64) { st.snd2 = true; this.sfx.play('reload_in', { vol: 0.85 }); }
        if (!st.snd3 && rkK >= 0.86) { st.snd3 = true; this.sfx.play('reload_bolt', { vol: 0.7 }); }
      } else if (rk === 'break') {
        if (!st.snd1 && rkK >= 0.10) { st.snd1 = true; this.sfx.play('reload_mag', { vol: 0.8 }); }
        if (!st.snd2 && rkK >= 0.58) { st.snd2 = true; this.sfx.play('reload_in', { vol: 0.85 }); }
        if (!st.snd3 && rkK >= 0.80) { st.snd3 = true; this.sfx.play('reload_bolt', { vol: 0.85 }); }
      } else {
        if (!st.snd1 && rkK >= 0.10) { st.snd1 = true; this.sfx.play('reload_mag', { vol: 0.85 }); }
        if (!st.snd2 && rkK >= 0.59) { st.snd2 = true; this.sfx.play('reload_in', { vol: 0.85 }); }
        if (!st.snd3 && rkK >= 0.86) { st.snd3 = true; this.sfx.play('reload_bolt', { vol: 0.85 }); }
      }
      if (st.reloading <= 0) {
        st.reloading = 0;
        if (st.ammo) {
          const need = def.mag - st.ammo.mag;
          const take = Math.min(need, st.ammo.reserve);
          st.ammo.mag += take; st.ammo.reserve -= take;
          this.hud.setWeapon(def, st.ammo.mag, st.ammo.reserve);
        }
      }
    }
    if (def.type === 'sniper' && st.cycleUntil > 0 && time >= st.cycleUntil - (def.cycle || 1.2) + 0.45 && !st.boltSnd) {
      st.boltSnd = true; this.sfx.play('reload_bolt', { vol: 0.8 });
    }
    if (time - st.lastShot > 0.16) {
      st.spreadGrow = Math.max(0, st.spreadGrow - (def.spreadRecover || 6) * dt);
      if (this.recoverPitch !== 0 || this.recoverYaw !== 0) {
        const k = Math.min(1, (def.recovery || 6) * dt);
        this.pitch = clamp(this.pitch - this.recoverPitch * k, -1.52, 1.52);
        this.yaw -= this.recoverYaw * k;
        this.recoverPitch *= (1 - k); this.recoverYaw *= (1 - k);
        if (Math.abs(this.recoverPitch) < 1e-4) this.recoverPitch = 0;
        if (Math.abs(this.recoverYaw) < 1e-4) this.recoverYaw = 0;
      }
    }
    this.kick = Math.max(0, this.kick - dt * 8.5);
    this.meleeAnim = Math.max(0, this.meleeAnim - dt * 4.5);

    /* ---------- 相机 ---------- */
    // v3.9：疼痛镜头歪斜衰减 + 濒死心跳 / 屏幕泵血
    if (this.painFx > 0) { this.painFx = Math.max(0, this.painFx - dt * 2.1); if (this.painFx <= 0) this.painRoll = 0; }
    const legSev = !!(this.severedLocal && (this.severedLocal.legL || this.severedLocal.legR));
    const legHurt = (this.wounds.legL || this.wounds.legR) && this.onGround && this.speedH > 0.8;
    const limpRoll = legHurt ? Math.sin(this.bobPhase) * (legSev ? 0.085 : 0.035) : 0;   // v4.38：断腿走路身体大幅左右摇晃
    // v4.0：状态镜头（眩晕剧烈晃动 / 脑震荡慢摆 / 中毒摇晃 / 冻伤发抖 / 燃烧抖动 / 倒地贴地倾斜）
    const stK = (id) => { const s = this.st[id]; return s ? clamp(s.t / Math.max(0.2, s.max || 1), 0, 1) : 0; };
    this.kdK = (this.kdK || 0) + (((this.st.knockdown && this.st.knockdown.t > 0) ? 1 : 0) - (this.kdK || 0)) * Math.min(1, dt * 9);
    let stRoll = 0, stPitch = 0, stYaw = 0;
    { const k = stK('stun'); if (k > 0) { stRoll += (Math.sin(time * 9.3) * 0.16 + Math.sin(time * 4.1) * 0.07) * k; stPitch += Math.sin(time * 7.1) * 0.045 * k; stYaw += Math.sin(time * 2.6) * 0.07 * k; } }
    { const k = stK('concuss'); if (k > 0) { stRoll += Math.sin(time * 1.6) * 0.055 * k; stPitch += Math.sin(time * 1.1) * 0.028 * k; stYaw += Math.sin(time * 0.85) * 0.032 * k; } }
    { const k = stK('poison'); if (k > 0) { stRoll += Math.sin(time * 1.35) * 0.05 * k; stPitch += Math.sin(time * 1.9) * 0.02 * k; stYaw += Math.sin(time * 0.7) * 0.03 * k; } }
    { const k = stK('frost'); if (k > 0) { stRoll += (Math.random() - 0.5) * 0.03 * k; stPitch += (Math.random() - 0.5) * 0.016 * k; } }
    { const k = stK('burn'); if (k > 0) { stRoll += (Math.random() - 0.5) * 0.05 * k; stPitch += (Math.random() - 0.5) * 0.03 * k; } }
    const kdRoll = this.knockSide * 0.56 * (this.kdK || 0);
    const kdPitch = 0.10 * (this.kdK || 0);
    if (this.alive && this.hp > 0 && this.hp <= 30) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.58 + this.hp * 0.015;
        this.sfx.play('heartbeat', { vol: 0.4 + (30 - this.hp) / 80 });
        if (this.hud.bloodPulse) this.hud.bloodPulse();
        if (this.sfx && Math.random() < 0.35) this.sfx.play('pain_breath', { vol: 0.3 });
      }
    } else this.heartT = 0.2;
    const shake = this.effects.shake;
    const bobY = Math.sin(this.bobPhase * 2) * 0.028 * this.bobAmp - (legHurt ? Math.abs(Math.sin(this.bobPhase)) * 0.03 : 0);
    // v4.49：贴墙防穿墙看 —— 镜头（眼睛）对静态碰撞盒做 0.42m 半径推出（盖住外墙空调机 / 窗台 / 腰线等无碰撞装饰件），配合近裁剪 0.03
    let camX = this.pos.x, camY = this.pos.y + this.eyeH + bobY, camZ = this.pos.z;
    if (this.map && this.map.cameraPushOut && this.alive && !this.sit && !this.inVehicle && !this.elevator && !this.ride && !this.aaman && this.pose !== 'prone' && this.pose !== 'supine') {
      const cp = this.map.cameraPushOut(camX, camY, camZ, 0.42);
      // v4.50：镜头推出量做时间平滑 —— 向墙外推出立刻生效（不穿模），回弹按阻尼收回；走过壁柱 / 门框 / 窗台时不再"啪"地跳镜头
      const cs = this._camS || (this._camS = { ox: 0, oy: 0, oz: 0 });
      const tx = cp.x - camX, ty = cp.y - camY, tz = cp.z - camZ;
      const magT = Math.abs(tx) + Math.abs(ty) + Math.abs(tz), magS = Math.abs(cs.ox) + Math.abs(cs.oy) + Math.abs(cs.oz);
      const k = 1 - Math.exp(-dt * (magT > magS + 1e-4 ? 28 : 12));
      cs.ox += (tx - cs.ox) * k; cs.oy += (ty - cs.oy) * k; cs.oz += (tz - cs.oz) * k;
      if (magS < 0.002 && magT < 0.002) { cs.ox = cs.oy = cs.oz = 0; } else { camX += cs.ox; camY += cs.oy; camZ += cs.oz; }
      const cp2 = this.map.cameraPushOut(camX, camY, camZ, 0.42);   // 保底：平滑滞后时也不允许镜头进几何
      camX = cp2.x; camY = cp2.y; camZ = cp2.z;
    } else if (this._camS) { this._camS.ox = this._camS.oy = this._camS.oz = 0; }
    this.camera.position.set(
      camX + (Math.random() - 0.5) * shake * 0.05,
      camY + (Math.random() - 0.5) * shake * 0.05,
      camZ + (Math.random() - 0.5) * shake * 0.05
    );
    const poseRoll = this.pose === 'prone' ? 0.10 : this.pose === 'supine' ? -0.16 : this.sit ? (this.sit.type === 'lounge' ? -0.08 : -0.025) : 0;   // v4.6：趴/仰躺/坐躺的镜头倾角
    this.camera.rotation.set(this.pitch + (Math.random() - 0.5) * shake * 0.02 + stPitch + kdPitch + (this.sit && this.sit.type === 'lounge' ? -0.10 : 0), this.yaw + (Math.random() - 0.5) * shake * 0.02 + stYaw, Math.sin(this.bobPhase) * 0.004 * this.bobAmp + (Math.random() - 0.5) * shake * 0.03 + (this.painRoll || 0) * this.painFx + limpRoll + stRoll + kdRoll + poseRoll);

    // FOV（开镜）
    const targetFov = ((this.baseFov || 75) + (this.adrenT > 0 ? 6 : 0)) / (this.scopeLevel ? this.scopeZoom : 1);   // v4.37：基础视野走设置项 baseFov   // v4.0：兴奋状态 FOV +6（视野变宽）
    if (Math.abs(this.fov - targetFov) > 0.02) {
      this.fov += (targetFov - this.fov) * Math.min(1, dt * 16);
      this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    }

    /* ---------- 开火 / 动作 ---------- */
    if (canMove && !this.sit && !this.aaman) {
      if (!this.mouse.left) this.fireLatch = false;
      const autoLike = def.auto || def.slot === 'knife' || def.type === 'grenade';
      const wantFire = autoLike ? this.mouse.left : (this.mouse.left && !this.fireLatch);
      if (wantFire) this.tryShoot(time);

      // 自动切枪：主武器弹匣打空且还有备弹？不自动换，保持 CS 手感
      // 准星扩散显示
      const spreadDeg = this._currentSpreadDeg(def);
      this.hud.setCrosshair(spreadDeg, this.scopeLevel > 0, def);
    }

    // v3.7：C4 埋设（按住左键读条）—— 不受开火判断影响，任何时候都会刷新 / 收起进度条
    this._updateC4Plant(dt, time);

    /* ---------- 投掷物 & 燃烧区 ---------- */
    this._updateGrenades(dt, time);
    // v3.7：诱饵弹 — 定时在落点播假枪声（步枪 / 冲锋枪 / 霰弹随机）
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const dc = this.decoys[i];
      if (time > dc.until) { this.decoys.splice(i, 1); continue; }
      if (time >= dc.next) {
        dc.next = time + 0.15 + Math.random() * 0.4;
        const snd = ['rifle', 'smg', 'pistol', 'shotgun'][Math.floor(Math.random() * 4)];
        this.sfx.spatial(snd, dc.x, 0.4, dc.z, { vol: 0.8, maxDist: 70 });
      }
    }
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const z = this.fireZones[i];
      if (time > z.until) { this.fireZones.splice(i, 1); continue; }
      if (time >= z.nextTick) {
        z.nextTick = time + 0.42;
        const dmg = Math.max(1, Math.round(z.dps * 0.42));
        this.remote.forEach((rp) => {
          if (!rp.alive) return;
          const d = Math.hypot(rp.x - z.x, rp.z - z.z);
          if (d <= z.r && rp.y < 1.2) {
            this.remote.applyStatus(rp.id, 'burn', 2.4);   // v4.0：火区里的 NPC 也会着火
            if (this.solo) { const res = this.remote.soloDamage(rp.id, dmg, { dot: true }); if (res && res.killed) { this.sfx.play('kill', { vol: 0.9 }); this.hud.notify(`击杀 +$${z.def.killReward || 300}`, 'kill'); this.hud.killfeed('你', rp.info.name, z.def.cn, false, true); } }
            else if (rp.cop) { this.remote.soloDamage(rp.id, dmg); }
            else if (this.netSend) this.netSend({ t: 'hit', target: rp.id, dmg, part: 'body', ap: 1.0, weapon: z.def.id });
          }
        });
      }
    }

    /* ---------- 第一人称武器动画 + v1.7 搜刮双手动画 ---------- */
    this._animateViewModel(dt, time, def);
    this._animateHands(dt, time);
  }

  _currentSpreadDeg(def) {
    const st = this.wstate;
    const scoped = this.scopeLevel > 0;
    let spread = (scoped && def.scopedSpread !== undefined) ? def.scopedSpread : (def.spread || 0);
    const speedRatio = Math.min(1, this.speedH / 5.1);
    if (!scoped && def.slot !== 'knife' && def.type !== 'grenade' && def.type !== 'c4') {
      spread += speedRatio * (def.moveSpread || 0) * (this.crouch ? 0.65 : 1) + (this.onGround ? 0 : (def.airSpread || 0));
    }
    spread += st.spreadGrow;
    if (this.crouch) spread *= 0.8;
    if (this.role === 'sniper' && this.skillT > 0) spread *= 0.3;    // v1.9 屏息凝神
    spread *= (this.chPass.spread || 1);                              // v3.5 鹰眼徽章
    spread *= this._limbSpreadMul();   // v4.38：与开火扩散保持一致
    spread *= this._stSpreadMul();   // v4.0：眩晕 / 脑震荡 / 冻伤 / 中毒 / 呛烟 → 扩散变大
    return spread;
  }

/* ══════════════ v1.7：第一人称搜刮双手（搜索翻找 / 伸手拿取，可见动作） ══════════════ */
  _buildHands() {
    const g = new THREE.Group(); g.visible = false;
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.86, metalness: 0.05 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.72, metalness: 0.12 });
    const pad = new THREE.MeshStandardMaterial({ color: 0x333a45, roughness: 0.55, metalness: 0.2 });
    const mk = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; return m; };
    const hand = (side) => {
      const h = new THREE.Group();                  // 根 = 手腕处；-z 指向手指/前方
      h.add(mk(0.064, 0.07, 0.34, sleeve, 0, -0.02, 0.19));          // 小臂袖子（向镜头下方延伸）
      h.add(mk(0.074, 0.022, 0.12, pad, 0, 0.03, 0.07));             // 护臂板
      h.add(mk(0.07, 0.03, 0.026, pad, 0, 0.022, 0.0));              // 腕带
      h.add(mk(0.076, 0.044, 0.1, glove, 0, 0.0, -0.052));           // 手掌
      h.add(mk(0.062, 0.016, 0.065, pad, 0, 0.028, -0.052));         // 手背护垫
      const fingers = [];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Group(); f.position.set((i - 1.5) * 0.0185, 0.004, -0.1); h.add(f);
        f.add(mk(0.016, 0.018, 0.045, glove, 0, 0, -0.022));
        const tip = new THREE.Group(); tip.position.set(0, 0, -0.044); f.add(tip);
        tip.add(mk(0.015, 0.017, 0.04, glove, 0, 0, -0.02));
        fingers.push({ f, tip });
      }
      const th = new THREE.Group(); th.position.set(side * 0.042, 0.0, -0.042); th.rotation.y = side * 0.75; h.add(th);
      th.add(mk(0.02, 0.02, 0.055, glove, 0, 0, -0.028));
      const thTip = new THREE.Group(); thTip.position.set(0, 0, -0.055); th.add(thTip);
      thTip.add(mk(0.019, 0.019, 0.04, glove, 0, 0, -0.02));
      const item = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.042, 0.09), new THREE.MeshStandardMaterial({ color: 0x9aa7b4, roughness: 0.55, metalness: 0.25, emissive: 0x000000 }));
      item.position.set(0, -0.04, -0.135); item.visible = false; item.frustumCulled = false; h.add(item);
      h.userData = { side, fingers, th, thTip, item };
      return h;
    };
    this.hands = { group: g, left: hand(-1), right: hand(1), t: 0, dur: 0, type: '' };
    g.add(this.hands.left); g.add(this.hands.right);
    this.camera.add(g);
  }
  // 由 items.js 调用：type = 'search'（双手翻找）| 'grab'（右手伸手抓取，color 为物品稀有度颜色）
  startLootAnim(type, dur, color) {
    if (!this.hands) this._buildHands();
    const h = this.hands; h.type = type; h.dur = Math.max(0.12, dur || 0.4); h.t = 0;
    if (color) { h.right.userData.item.material.color.set(color); h.right.userData.item.material.emissive.set(color); h.right.userData.item.material.emissiveIntensity = 0.25; }
    h.right.userData.item.visible = false; h.left.userData.item.visible = false;
  }
  stopLootAnim() { if (!this.hands) return; this.hands.type = ''; this.hands.group.visible = false; }
  _animateHands(dt, time) {
    const h = this.hands; if (!h) return;
    const on = !!h.type && this.alive && !this.scopeLevel;
    if (h.group.visible !== on) h.group.visible = on;
    if (!on) { if (h.type && !this.alive) h.type = ''; return; }
    h.t += dt;
    if (h.t >= h.dur) { h.type = ''; h.group.visible = false; return; }   // 动作结束：收手 / 隐藏
    const k = h.t / h.dur;
    const L = h.left, R = h.right, bL = [-0.165, -0.4, -0.58], bR = [0.165, -0.4, -0.58];
    const setFingers = (hd, c) => { hd.userData.fingers.forEach((fg, i) => { const v = c * (0.82 + i * 0.07); fg.f.rotation.x = -v; fg.tip.rotation.x = -v * 1.15; }); };
    if (h.type === 'search') {
      // 双手前伸进箱子 / 柜子里翻找：左右手交替小幅前后 + 左右晃动，手指不断张开合拢
      const w = Math.sin(time * 9.2) * 0.6 + Math.sin(time * 15.1) * 0.4;
      const dip = Math.sin(Math.min(1, k) * Math.PI) * 0.05;
      const reach = Math.min(1, k * 6 + 0.35);
      L.position.set(bL[0] + 0.02 + w * 0.018, bL[1] + dip + Math.sin(time * 8.1) * 0.02, bL[2] - 0.05 * reach - Math.sin(time * 7.3) * 0.045);
      R.position.set(bR[0] - 0.02 + w * 0.018, bR[1] + dip + Math.sin(time * 8.1 + 1.9) * 0.02, bR[2] - 0.05 * reach - Math.sin(time * 7.3 + 2.6) * 0.045);
      L.rotation.set(-0.98 + Math.sin(time * 8.2) * 0.12, 0.28, 0.14 + w * 0.07);
      R.rotation.set(-0.98 + Math.sin(time * 8.2 + 1.4) * 0.12, -0.28, -0.14 + w * 0.07);
      const fc = 0.3 + 0.35 * Math.abs(Math.sin(time * 6.4));
      setFingers(L, fc); setFingers(R, fc + 0.08);
      L.userData.th.rotation.x = 0.45; L.userData.thTip.rotation.x = 0.3;
      R.userData.th.rotation.x = 0.45; R.userData.thTip.rotation.x = 0.3;
      L.userData.item.visible = false; R.userData.item.visible = false;
    } else { // grab
      // 右手伸出（0→0.4）→ 合指抓取（0.4~0.62，手上出现物品）→ 收回（0.62→1）
      const reach = k < 0.4 ? k / 0.4 : k < 0.64 ? 1 : Math.max(0, 1 - (k - 0.64) / 0.36);
      const e = reach * reach * (3 - 2 * reach);
      R.position.set(bR[0] - 0.05 * e, bR[1] + 0.07 * e, bR[2] - 0.15 * e);
      R.rotation.set(-0.2 - 0.6 * e, -0.12, -0.08 - 0.05 * e);
      const closeK = k < 0.36 ? 0 : k < 0.62 ? (k - 0.36) / 0.26 : 1;
      setFingers(R, 0.12 + closeK * 1.15);
      R.userData.th.rotation.x = 0.25 - closeK * 0.75; R.userData.thTip.rotation.x = 0.15 - closeK * 0.6;
      R.userData.item.visible = closeK > 0.8;
      L.position.set(bL[0] + 0.03 * e, bL[1] + 0.04 * e, bL[2] - 0.03 * e);
      L.rotation.set(-0.3, 0.22, 0.1);
      setFingers(L, 0.45 + 0.2 * e);
      L.userData.th.rotation.x = 0.3; L.userData.thTip.rotation.x = 0.2;
      L.userData.item.visible = false;
    }
  }
  _animateViewModel(dt, time, def) {
    const vm = this.vm;
    if (!vm) return;
    const st = this.wstate;
    if (!this.alive || this.scopeLevel || (this.hands && this.hands.type)) { vm.visible = false; return; }
    vm.visible = true;
    const base = vm.userData.basePos, brot = vm.userData.baseRot;
    const bobK = this.bobAmp;
    const bx = Math.sin(this.bobPhase) * 0.009 * bobK + this.swayX;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.007 * bobK + this.swayY + Math.sin(time * 1.6) * 0.0022;
    let rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0;

    /* ---------- v4.35 持枪手感状态：冲刺 / 横移 / 落地 / 腾空 / 蹲姿 ---------- */
    const sprinting = this.onGround && this.keys.has('ShiftLeft') && this.speedH > 3.4 && !this.crouch && st.reloading <= 0;
    this._sprintK = (this._sprintK || 0) + ((sprinting ? 1 : 0) - (this._sprintK || 0)) * Math.min(1, dt * 7);
    const sk = this._sprintK;
    if (sk > 0.01) {
      // 冲刺：枪口下压偏左、枪身倾斜，随步频左右轻晃
      px -= 0.055 * sk; py -= 0.028 * sk; pz += 0.02 * sk;
      rz += (0.26 + Math.sin(this.bobPhase) * 0.05) * sk; rx += 0.14 * sk; ry += 0.2 * sk;
    }
    const strafe = this.onGround ? clamp((this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw)) / 5.2, -1, 1) : 0;
    this._leanK = (this._leanK || 0) + (strafe - (this._leanK || 0)) * Math.min(1, dt * 9);
    const lk = this._leanK;
    rz -= lk * 0.075; px += lk * 0.014; ry -= lk * 0.03;
    // 蹲姿：枪身微微内收、放低
    const cr = this.crouchT || 0;
    if (cr > 0.01) { py -= 0.012 * cr; rz -= 0.05 * cr; px -= 0.012 * cr; }
    // 落地缓冲：枪随身体下沉再回弹
    if (this.landDip > 0) {
      this.landDip = Math.max(0, this.landDip - dt * 4.4);
      const d = Math.sin(Math.min(1, this.landDip) * Math.PI) * 0.9 + this.landDip * 0.35;
      py -= 0.05 * d; rx -= 0.06 * d; px += 0.01 * d;
    }
    // 腾空：上升时枪略上抬，下落时略下沉
    const airT = (!this.onGround && !this.inVehicle && !this.sit) ? 1 : 0;
    this._airK = (this._airK || 0) + (airT - (this._airK || 0)) * Math.min(1, dt * 6);
    if (this._airK > 0.01) { const vy = clamp(this.vel.y / 6, -1, 1); py += (0.012 - 0.022 * vy) * this._airK; rx += (-0.05 * vy) * this._airK; }

    /* ---------- 切枪：从斜下方抬起（带一点旋转，不再是直上直下） ---------- */
    if (st.drawing > 0) {
      const k = st.drawing / st.drawTotal;
      const e = k * k;
      py -= 0.26 * e; px -= 0.04 * e; rx += 0.72 * e; rz += 0.3 * e; ry += 0.38 * e;
    }
    /* ---------- 换弹：分阶段动作编排（reloadanim.js）+ 持枪手臂 ---------- */
    if (st.reloading > 0) {
      const k = 1 - st.reloading / st.reloadingTotal;
      let off = null;
      try { off = applyReload(vm, def, k, { need: st.reloadNeed || 1, total: st.reloadingTotal }); } catch (e) { off = null; }
      if (off) { px += off.px; py += off.py; pz += off.pz; rx += off.rx; ry += off.ry; rz += off.rz; }
    } else {
      resetRig(vm);
    }
    /* ---------- v4.38：断臂持枪 —— 单手操枪：枪身歪斜、随呼吸晃动加剧；断左臂 = 没有托枪手 ---------- */
    const _aSev = this._armSevered();
    if (_aSev.any) {
      const breathW = Math.sin(time * 2.1) * 0.028 + Math.sin(time * 0.9) * 0.016;
      if (_aSev.r) { rx += 0.26 + breathW; rz -= 0.34 + Math.sin(this.bobPhase) * 0.04; px += 0.055; py -= 0.035; ry += 0.36; }
      else { rz += 0.19 + breathW * 0.8; ry -= 0.26; px -= 0.03; py -= 0.018; }
      if (_aSev.both) { rx += 0.16; py -= 0.035; rz += _aSev.r ? 0.12 : -0.10; }
    }
    // 后坐
    const kick = this.kick;
    px -= kick * 0.008; pz += kick * (def.type === 'pistol' ? 0.035 : 0.055); rx += kick * (def.type === 'sniper' ? 0.16 : 0.075); ry += kick * 0.012;
    // 近战挥砍
    if (this.meleeAnim > 0) {
      const k = this.meleeAnim;
      rz -= Math.sin(k * Math.PI) * 1.1; ry -= Math.sin(k * Math.PI) * 0.55; px -= Math.sin(k * Math.PI) * 0.08; pz -= Math.sin(k * Math.PI) * 0.1;
    }
    // 上膛：枪身小抖动
    if (st.cycleUntil > 0 && time < st.cycleUntil) {
      const k = Math.max(0, Math.sin((time - (st.cycleUntil - (def.cycle || 1.2))) * 9)) * 0.3;
      py -= 0.02 * Math.sin(k * 3); rz += 0.05;
    }
    vm.position.set(base.x + bx + px, base.y + by + py, base.z + pz);
    vm.rotation.set(brot.x + rx, brot.y + ry, brot.z + rz);
  }
}