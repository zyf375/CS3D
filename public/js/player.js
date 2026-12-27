// 本地玩家：第一人称控制、物理、全部武器 / 弹药逻辑（弹匣-备弹-换弹-后坐力-扩散-穿墙-开镜-霰弹-近战-投掷物-购买）
import * as THREE from 'three';
import { WEAPONS, DEFAULT_PISTOL, NADE_ORDER, createViewModel } from './weapons.js';
import { ROLES, DEFAULT_ROLE } from './roles.js';

const R = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// 水平后坐力（左右摆动）模板：让每个弹匣的扫射轨迹可背
const H_PATTERN = [0, 0.2, -0.3, 0.7, -0.5, 0.9, -1.2, 0.6, 1.3, -0.9, 1.0, -1.4, 0.8, 1.2, -0.7, 1.5, -1.1, 0.9];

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
    this.frozen = false;

    this.pos = new THREE.Vector3(0, 0, 28.7);
    this.vel = new THREE.Vector3();
    this.airTime = 0; this.lastImpactV = 0;
    this.char = this.physics ? this.physics.createCharacter(this.pos.x, this.pos.y, this.pos.z) : null;
    this.yaw = 0; this.pitch = 0;
    this.onGround = true; this.crouch = false; this.crouchT = 0; this.eyeH = 1.66;
    this.bobPhase = 0; this.bobAmp = 0; this.speedH = 0; this.stepDist = 0;
    this.jumpHeld = false;

    this.hp = 100; this.armor = 0; this.helmet = false; this.money = 800;
    this.alive = false;
    this.inVehicle = null; this.vehicles = null;   // 载具（由 main 注入 VehicleManager）
    this.destruct = null; this.build = null; this.buildActive = false;   // v2.0：可破坏场景 / 搭建掩体（由 main 注入）
    this.painT = 0; this.adrenT = 0;              // 止痛药（减伤 30%）/ 肾上腺素（移速 +25%）剩余秒数
    this.coffeeT = 0;                             // v1.7：罐装咖啡（移速 +12%）剩余秒数
    this.hands = null; this.lootAnim = null;      // v1.7：第一人称搜刮双手（搜索 / 拿取时显示）
    this.role = DEFAULT_ROLE;                     // v1.9：职业（兵种）
    this.skillT = 0; this.skillCd = 0; this.skillMax = 0;   // v1.9：职业技能生效剩余秒数 / 冷却

    this.loadout = { primary: null, secondary: null, grenades: { he: 0, flash: 0, smoke: 0, molotov: 0 } };
    this.current = 'knife'; this.lastWeapon = 'secondary';
    this.vms = new Map(); this.vm = null;
    this.wstate = { id: 'knife', key: 'knife', ammo: null, reloading: 0, reloadingTotal: 1, drawing: 0, drawTotal: 0.45, nextShot: 0, cycleUntil: 0, spray: 0, lastShot: -10, spreadGrow: 0, snd1: false, snd2: false, snd3: false, boltSnd: false };

    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = 75;
    this.recoverPitch = 0; this.recoverYaw = 0;
    this.swayX = 0; this.swayY = 0; this.kick = 0; this.recoilDir = 1; this.meleeAnim = 0;
    this.fireLatch = false;
    this.grenades = [];         // 飞行中的投掷物
    this.fireZones = [];        // 燃烧区域（用于结算伤害）
    this.mouse = { dx: 0, dy: 0, left: false, right: false };
    this.keys = new Set();
    this._fwd = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
    this._tmpV = new THREE.Vector3();

    this._bindInput();
  }

  /* -------------------------------- 输入 -------------------------------- */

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
      else if (e.code === 'KeyQ') { const l = this.lastWeapon; if (l) this.switchTo(l); }
      else if (e.code === 'KeyX') { this.useSkill(); e.preventDefault(); }   // v1.9：职业技能
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = false; this.mouse.right = false; });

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
    this.loadout = { primary: null, secondary: { id: p, mag: d.mag, reserve: d.reserve }, grenades: { he: 0, flash: 0, smoke: 0, molotov: 0 } };
    // v1.9：职业专属初始主武器 + 初始投掷物
    const pd = WEAPONS[st.primary];
    if (pd) this.loadout.primary = { id: st.primary, mag: pd.mag, reserve: pd.reserve };
    if (st.nades) for (const k of NADE_ORDER) if (st.nades[k]) this.loadout.grenades[k] = st.nades[k];
    this.fireZones = [];
    this.skillT = 0; this.skillCd = 0;
  }

  /* ------------------------------ v1.9：职业 / 技能 ------------------------------ */
  roleDef() { return ROLES[this.role] || ROLES[DEFAULT_ROLE]; }
  setRole(id) { if (ROLES[id]) { this.role = id; this.skillT = 0; this.skillCd = 0; if (this.hud && this.hud._updateSkillHud) this.hud._updateSkillHud(); } }
  canRoleUse(id) { const rd = this.roleDef(); return !rd.weapons || rd.weapons.indexOf(id) >= 0; }

  useSkill() {
    if (!this.alive || this.frozen || this.inVehicle) return { ok: false, why: '现在不能使用技能' };
    const rd = this.roleDef(), sk = rd.skill;
    if (this.skillCd > 0) { this.hud.notify(`${sk.name} 冷却中（${Math.ceil(this.skillCd)} 秒）`, 'warn'); return { ok: false, why: '冷却中' }; }
    if (rd.id === 'medic') {
      if (this.hp >= 100) { this.hud.notify('生命值已满，不需要急救', ''); return { ok: false, why: '生命已满' }; }
      const heal = Math.min(50, 100 - this.hp);
      this.skillCd = sk.cd; this.skillMax = sk.cd;
      this.applyHeal(heal, 0);
      this.hud.notify(`战地急救 +${heal} HP`, 'kill');
      this.sfx.play('pickup', { vol: 0.8 });
      return { ok: true };
    }
    if (rd.id === 'breacher') {
      if (!this.loadout.grenades.he) { this.hud.notify('需要至少 1 颗高爆手雷（商店买 HE，按 4 切换）', 'warn'); return { ok: false, why: '没有 HE' }; }
      this.skillT = sk.dur; this.skillCd = sk.cd; this.skillMax = sk.cd;
      this.hud.notify(`高爆改装就绪：${sk.dur} 秒内投出的下一颗 HE 伤害 +60% · 范围 +30%`, 'kill');
      this.sfx.play('buy', { vol: 0.8 });
      return { ok: true };
    }
    this.skillT = sk.dur; this.skillCd = sk.cd; this.skillMax = sk.cd;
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
    } else return;

    const def = WEAPONS[id];
    this.lastWeapon = this.current;
    this.current = key;
    this.wstate = {
      id, key, ammo, reloading: 0, reloadingTotal: Math.max(0.3, def.reload || 1), drawing: (def.draw || 0.5) * ((this.role === 'assault' && this.skillT > 0) ? 0.65 : 1), drawTotal: (def.draw || 0.5) * ((this.role === 'assault' && this.skillT > 0) ? 0.65 : 1),
      nextShot: 0, cycleUntil: 0, spray: 0, lastShot: -10, spreadGrow: 0, snd1: false, snd2: false, snd3: false, boltSnd: false,
    };
    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = 75; this.camera.fov = 75; this.camera.updateProjectionMatrix();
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
    let i = list.indexOf(this.current);
    if (i < 0) i = 0;
    const n = (i + dir + list.length) % list.length;
    this.switchTo(list[n]);
  }

  reload() {
    const st = this.wstate, def = WEAPONS[st.id];
    if (!this.alive || this.frozen) return;
    if (def.type === 'knife' || def.type === 'grenade') return;
    if (st.reloading > 0 || st.drawing > 0 || !st.ammo) return;
    if (st.ammo.mag >= def.mag || st.ammo.reserve <= 0) return;
    const rlMul = (this.role === 'assault' && this.skillT > 0) ? 0.65 : 1;    // v1.9 疾风冲刺：换弹 +35%
    st.reloading = def.reload * rlMul; st.reloadingTotal = st.reloading;
    st.snd1 = st.snd2 = st.snd3 = false;
    this.scopeLevel = 0; this.scopeZoom = 1; this.hud.setScope(0, def);
  }

  /* ------------------------------- 购买 ------------------------------- */

  canBuy(item) {
    const def = WEAPONS[item];
    if (def) {
      if (!this.solo && def.team && def.team !== this.team) return { ok: false, why: '该阵营不可购买' };
      if (!this.canRoleUse(item)) return { ok: false, why: `「${this.roleDef().name}」不能使用该武器` };   // v1.9：职业武器限制
      if (this.money < def.price) return { ok: false, why: '金钱不足' };
      if (def.slot === 'grenade') {
        let total = 0; for (const k of NADE_ORDER) total += this.loadout.grenades[k];
        if (total >= 4) return { ok: false, why: '投掷物已满（最多 4 个）' };
        if (this.loadout.grenades[item] >= def.maxCarry) return { ok: false, why: '该投掷物已达上限' };
      }
      return { ok: true };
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
        if (w && d) { w.mag = d.mag; w.reserve = d.reserve; }
      }
      this.grenades = [];
    }
    this.pos.set(x, y, z); this.vel.set(0, 0, 0);
    this.skillT = 0; this.skillCd = 0;                                   // v1.9：重生清空技能计时
    if (this.char) this.physics.teleportCharacter(this.char, x, y, z);
    this._px = x; this._pz = z;
    this.yaw = yaw || 0; this.pitch = 0; this.onGround = true; this.crouch = false; this.crouchT = 0; this.eyeH = 1.66;
    this.recoverPitch = 0; this.recoverYaw = 0; this.alive = true; this.hp = 100;
    this.scopeLevel = 0; this.scopeZoom = 1; this.fov = 75;
    this.grenades = []; this.fireZones = [];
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
    this.hp = m.hp; this.armor = m.armor; this.helmet = !!m.helmet;
    this.hud.setVital(this.hp, this.armor, this.helmet);
    if (m.dmg > 0) {
      this.hud.hurt(m.dmg, m.x, m.z, m.part === 'head');
      this.sfx.play('hurt', { vol: 0.85 });
      this.effects.shake = Math.max(this.effects.shake, Math.min(0.55, 0.15 + m.dmg / 90));
    }
    if (this.hp <= 0 && this.alive) this.die(m.fromName || '敌人', m.weapon || '', m.hs);
  }

  die(killerName, weaponId, hs, respawnIn) {
    if (!this.alive) return;
    if (this.inVehicle && this.vehicles) this.vehicles.exit(true, true);
    this.alive = false; this.hp = 0; this.crouch = false;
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
    if (this.buildActive) return;        // v2.0：建造模式中不开枪
    if (st.drawing > 0 || st.reloading > 0 || time < st.nextShot || time < st.cycleUntil) return;

    if (def.type === 'grenade') { this.throwGrenade(def, time); return; }
    if (def.type === 'knife') { this.melee(def, time); return; }

    if (st.ammo.mag <= 0) {
      st.nextShot = time + 0.25;
      this.sfx.play('click', { vol: 0.8 });
      this.hud.notify('弹匣已空 — 按 R 换弹', 'warn');
      return;
    }
    this.fireLatch = true;
    const scoped = this.scopeLevel > 0;
    st.ammo.mag -= 1;
    if (time - st.lastShot > 0.45) { st.spray = 0; this.recoilDir = Math.random() < 0.5 ? 1 : -1; }
    st.spray += 1; st.lastShot = time;
    st.nextShot = time + 60 / def.rpm;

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
    st.spreadGrow = Math.min(4.2, st.spreadGrow + (def.shotSpread || 0));

    const pellets = def.pellets || 1;
    const hitsAgg = new Map();
    const muzzleWorld = new THREE.Vector3();
    if (this.vm) this.vm.userData.muzzle.getWorldPosition(muzzleWorld); else muzzleWorld.copy(origin);

    for (let p = 0; p < pellets; p++) {
      const dir = this._applySpread(fwd, right, up, spread * R);
      const res = this._raycastBullet(origin, dir, def);
      // 穿墙入口贴花
      for (const w of res.walls) this.effects.impact(w.point, w.normal, w.mat);
      if (res.kind === 'world') {
        this.effects.impact(res.hit.point, res.hit.normal, res.hit.mat);
        // 子弹动量推动动态刚体（木箱/油桶会被打得抖动/缓慢滑动）
        if (res.dyn && res.dyn.kind === 'prop') {
          const s = (def.damage || 10) * (pellets > 1 ? 0.5 : 0.5);
          res.dyn.ref.rb.applyImpulse({ x: dir.x * s, y: dir.y * s * 0.4 + s * 0.04, z: dir.z * s }, true);
          res.dyn.ref.rb.wakeUp();
        }
        // v2.0：子弹打在可破坏墙体 / 路障 / 掩体上 → 按穿透力扣血，打光后炸成碎块
        if (res.hit && res.hit.box && res.hit.box.destr && this.destruct) this.destruct.bulletHit(res.hit.box.destr, def);
      } else if (res.kind === 'player') {
        const falloff = Math.pow(def.rangeMod, res.dist / 12);
        const base = def.damage * falloff * res.penFactor;
        let agg = hitsAgg.get(res.id);
        if (!agg) { agg = { dmg: 0, part: res.part, id: res.id, point: res.point, remote: res.remote, hs: false }; hitsAgg.set(res.id, agg); }
        if (pellets > 1) {
          const mult = res.part === 'head' ? (def.headMult || 4) : res.part === 'legs' ? 0.75 : 1;
          agg.dmg += base * mult;
          agg.point = res.point;
        } else {
          agg.dmg = base; agg.part = res.part;
        }
        if (res.part === 'head') agg.hs = true;
        this.effects.blood(res.point, dir, res.part !== 'head');
      }
      // 曳光弹（霰弹只画两条）
      if (res.kind !== 'none' && (pellets === 1 || p === 0 || p === pellets - 1)) {
        const endP = res.kind === 'player' ? res.point : res.hit.point;
        this.effects.tracer([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], endP);
      }
    }

    // 命中结算
    for (const agg of hitsAgg.values()) {
      if (pellets > 1) {
        this._reportHit(agg.id, agg.dmg, 'body', def, agg.point, agg.remote, def.damage, false);
      } else {
        this._reportHit(agg.id, agg.dmg, agg.part, def, agg.point, agg.remote, 1, agg.part === 'head');
      }
    }

    // 枪口焰 + 后坐力
    this.effects.muzzleFlash([muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fwd, { size: def.type === 'pistol' ? 0.24 : def.type === 'sniper' ? 0.55 : 0.42, light: scoped ? 6 : 16 });
    this.sfx.play(def.sound || 'rifle', { vol: def.type === 'pistol' ? 0.8 : 0.95 });
    if (pellets === 1 || Math.random() < 0.5) this.sfx.play('shell', { vol: 0.6 });
    if (this.physics && def.type !== 'shotgun') {
      const ep = new THREE.Vector3(camPos.x + fwd.x * 0.45, camPos.y - 0.14, camPos.z + fwd.z * 0.45);
      this.physics.ejectCasing(ep, right, fwd, false, { x: this.vel.x, z: this.vel.z });
    }

    const kickMul = (this.crouch ? 0.82 : 1) * (this.role === 'sniper' && this.skillT > 0 ? 0.3 : 1);   // v1.9 屏息凝神：后坐力 -70%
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

  _applySpread(fwd, right, up, ang) {
    if (ang <= 0) return fwd.clone();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * ang;
    return fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
  }

  _raycastBullet(origin, dir, def) {
    const walls = [];
    let o = origin.clone(), penFactor = 1, travel = 0;
    const meCol = this.char ? this.char.col : null;
    for (let pass = 0; pass < 3; pass++) {
      const mh = this.map.raycast(o, dir, 250);
      const dh = this.physics ? this.physics.raycastDynamic(o.x, o.y, o.z, dir.x, dir.y, dir.z, mh ? mh.t : 250, meCol) : null;
      const dynFirst = dh && (!mh || dh.t < mh.t);
      const maxT = dynFirst ? dh.t : (mh ? mh.t : 250);
      const ph = this.remote.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, maxT);
      if (ph) {
        return { kind: 'player', id: ph.id, part: ph.part, remote: ph.remote, point: ph.point, dist: travel + ph.t, penFactor, walls };
      }
      if (dynFirst) {
        // 命中动态刚体（木箱 / 油桶 / 布娃娃 / 飞行中的投掷物）：受阻停下，不穿透
        const pt = [o.x + dir.x * dh.t, o.y + dir.y * dh.t, o.z + dir.z * dh.t];
        return { kind: 'world', hit: { t: dh.t, point: pt, normal: dh.normal, mat: dh.mat, thickness: 0.12, resist: 0.8, box: null }, dist: travel + dh.t, penFactor, walls, dyn: dh.owner };
      }
      if (!mh) return { kind: 'none', walls };
      const totalDist = travel + mh.t;
      const eff = mh.thickness * mh.resist;
      const pen = def.pen || 0;
      const nextPen = penFactor * Math.max(0, 1 - eff / Math.max(0.01, pen)) * 0.8;
      if (pen <= 0 || nextPen < 0.08) {
        return { kind: 'world', hit: mh, dist: totalDist, penFactor, walls };
      }
      // 穿过这堵墙
      walls.push(mh);
      penFactor = nextPen;
      o = new THREE.Vector3(mh.point[0] + dir.x * (mh.thickness + 0.06), mh.point[1] + dir.y * (mh.thickness + 0.06), mh.point[2] + dir.z * (mh.thickness + 0.06));
      travel = totalDist + mh.thickness + 0.06;
    }
    return { kind: 'none', walls };
  }

  _reportHit(targetId, dmg, part, def, point, remote, rawForSolo, hs) {
    if (this.solo) {
      const reported = Math.max(1, Math.round(dmg));
      const dirV = this.getForward(new THREE.Vector3());
      const res = this.remote.soloDamage(targetId, reported, { dir: dirV, part, hs, dmg: reported, weapon: def });
      if (res) {
        this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.9 });
        this.hud.hitMarker(hs, res.killed);
        if (res.killed) { this.sfx.play('kill', { vol: 0.9 }); this.hud.notify(`击杀 +$${def.killReward || 300}`, 'kill'); }
        this.hud.damageNumber && this.hud.damageNumber(point, reported, hs);
      }
      return;
    }
    // v1.6 联机：警员是各客户端本地模拟的（服务器不认识警员）→ 打中 / 击杀警员在本地结算（会触发袭警 / 杀警通缉）
    if (remote && remote.cop) {
      const reported = Math.max(1, Math.round(dmg));
      const dirV = this.getForward(new THREE.Vector3());
      const res = this.remote.soloDamage(targetId, reported, { dir: dirV, part, hs, dmg: reported, weapon: def });
      if (res) {
        this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.9 });
        this.hud.hitMarker(hs, res.killed);
        if (res.killed) this.sfx.play('kill', { vol: 0.9 });     // 联机击杀警员不给赏金（金钱由服务器权威）
        this.hud.damageNumber && this.hud.damageNumber(point, reported, hs);
      }
      return;
    }
    this.sfx.play(hs ? 'headshot' : 'hit', { vol: 0.85 });
    this.hud.hitMarker(hs, false);
    this.netSend && this.netSend({ t: 'hit', target: targetId, dmg: Math.round(dmg * 10) / 10, part, ap: def.armorPen, weapon: def.id });
  }

  melee(def, time) {
    const heavy = this.mouse.right;
    this.fireLatch = true;
    this.wstate.nextShot = time + 0.42;
    this.meleeAnim = 1; this.kick = 1;
    this.sfx.play('knife', { vol: 0.9 });
    const origin = this.getEyePos(new THREE.Vector3());
    const dir = this.getForward(new THREE.Vector3());
    const reach = def.reach || 1.9;
    const mh = this.map.raycast(origin, dir, reach);
    const maxT = mh ? mh.t : reach;
    const ph = this.remote.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxT);
    if (ph) {
      const dmg = heavy ? def.heavyDamage : def.damage;
      this.effects.blood(ph.point, dir, false);
      this.sfx.play('knife_hit', { vol: 0.9 });
      this._reportHit(ph.id, dmg, ph.part === 'head' ? 'head' : 'body', def, ph.point, ph.remote, dmg, ph.part === 'head');
    } else if (mh) {
      this.effects.impact(mh.point, mh.normal, mh.mat);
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
        if (gr.kind === 'molotov' && gr.phys.bounce >= 1) {
          const lv = gr.phys.rb.linvel();
          if (Math.hypot(lv.x, lv.y, lv.z) < 2.2) exploded = true;      // 砸到东西碎掉
        }
        if (gr.phys.bounce > 0 && gr.phys.bounce !== gr._lastB) {
          gr._lastB = gr.phys.bounce;
          gr.bounces = gr.phys.bounce;
          if (p.y < 1.0) gr.landed = true;
        }
        if (p.y < -3) exploded = true;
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
      if (this.police) this.police.reportCrime('explosion', { x: px, z: pz });   // v1.4：爆炸 → 警方通缉
    } else if (kind === 'flash') {
      this.effects.flashBurst([px, py, pz]);
      this.sfx.spatial('flash', px, py, pz, { vol: 0.9, maxDist: 50 });
      this.applyFlash(px, py, pz, def.radius, def.maxBlind);
    } else if (kind === 'smoke') {
      this.effects.smokeCloud([px, py, pz], def.radius, def.duration);
      this.sfx.spatial('smoke', px, py, pz, { vol: 0.9, maxDist: 45 });
    } else if (kind === 'molotov') {
      this.sfx.spatial('glass', px, py, pz, { vol: 0.9 });
      this.effects.fireArea([px, py, pz], def.radius, def.duration);
      this.sfx.spatial('fire', px, py, pz, { vol: 0.9 });
      this.effects.shake = Math.max(this.effects.shake, 0.1);
      this.fireZones.push({ x: px, z: pz, r: def.radius, until: time + def.duration, nextTick: time + 0.15, dps: def.dps, def });
    }
    if (this.netSend) this.netSend({ t: 'boom', kind, x: px, y: py, z: pz });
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
    if (t > 0.3) { this.hud.flash(Math.min(5, t)); this.sfx.play('flash', { vol: 0.5 }); }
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

    /* ---------- 载具驾驶（相机与移动交给 VehicleManager） ---------- */
    if (this.inVehicle) {
      this.mouse.left = false; this.mouse.right = false;
      if (this.painT > 0) this.painT = Math.max(0, this.painT - dt);
      if (this.adrenT > 0) this.adrenT = Math.max(0, this.adrenT - dt);
      if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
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
    const canMove = inputActive && !this.frozen;
    const K = this.keys;
    const wantCrouch = canMove && (K.has('ControlLeft') || K.has('KeyC'));
    this.crouch = wantCrouch;
    this.crouchT += ((this.crouch ? 1 : 0) - this.crouchT) * Math.min(1, dt * 12);
    const eyeTarget = 1.66 - 0.54 * this.crouchT;
    this.eyeH += (eyeTarget - this.eyeH) * Math.min(1, dt * 14);

    let maxSpeed = 5.1 * (def.speed || 1);
    if (this.adrenT > 0) maxSpeed *= 1.25;   // 肾上腺素：移速 +25%
    if (this.coffeeT > 0) maxSpeed *= 1.12;  // v1.7 罐装咖啡：移速 +12%
    if (this.role === 'assault' && this.skillT > 0) maxSpeed *= 1.35;   // v1.9 疾风冲刺
    if (this.role === 'sniper' && this.skillT > 0) maxSpeed *= 0.6;     // v1.9 屏息凝神：站稳瞄准
    const walking = canMove && K.has('ShiftLeft');
    if (this.crouch) maxSpeed *= 0.46; else if (walking) maxSpeed *= 0.52;
    if (this.scopeLevel) maxSpeed *= 0.45;

    let f = 0, r = 0;
    if (canMove) {
      if (K.has('KeyW') || K.has('ArrowUp')) f += 1;
      if (K.has('KeyS') || K.has('ArrowDown')) f -= 1;
      if (K.has('KeyD') || K.has('ArrowRight')) r += 1;
      if (K.has('KeyA') || K.has('ArrowLeft')) r -= 1;
    }
    const fwdH = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rightH = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3().addScaledVector(fwdH, f).addScaledVector(rightH, r);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(maxSpeed);

    if (this.onGround) {
      const k = Math.min(1, dt * 11);
      this.vel.x += (wish.x - this.vel.x) * k;
      this.vel.z += (wish.z - this.vel.z) * k;
      if (canMove && K.has('Space') && !this.jumpHeld) {
        this.vel.y = 5.75; this.onGround = false; this.jumpHeld = true;
        this.sfx.play('jump', { vol: 0.6 });
      }
    }
    if (!K.has('Space')) this.jumpHeld = false;
    if (!this.onGround) { this.vel.y -= 16 * dt; if (this.vel.y < -34) this.vel.y = -34; }

    // —— 物理引擎求解真实碰撞（胶囊体 vs 全部静态/动态刚体：自动上台阶、贴地、沿墙滑动、能推开箱子）——
    let movedX = this.vel.x * dt, movedZ = this.vel.z * dt, grounded = false, hitCeil = false;
    if (this.char) {
      const r = this.physics.moveCharacter(this.char, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt);
      this.pos.x = r.x; this.pos.y = r.y; this.pos.z = r.z;
      movedX = r.x - (this._px !== undefined ? this._px : r.x); movedZ = r.z - (this._pz !== undefined ? this._pz : r.z);
      // 以实际位移反推水平速度（撞墙时不会假装还在跑）
      if (dt > 1e-4) { this.vel.x = movedX / dt * (this.onGround ? 0.6 : 0.25) + this.vel.x * (this.onGround ? 0.4 : 0.75); this.vel.z = movedZ / dt * (this.onGround ? 0.6 : 0.25) + this.vel.z * (this.onGround ? 0.4 : 0.75); }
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
      if (this.onGround) { if (floor <= this.pos.y + 0.46 && floor >= this.pos.y - 0.5) this.pos.y = floor; else if (floor < this.pos.y - 0.5) this.onGround = false; }
      else if (this.pos.y <= floor) { this.pos.y = floor; this.vel.y = 0; this.onGround = true; }
    }
    this.speedH = this.char && dt > 1e-4 ? Math.hypot(movedX, movedZ) / dt : Math.hypot(this.vel.x, this.vel.z);

    // 脚步声 + 视角起伏
    if (this.onGround && this.speedH > 1.2) {
      this.bobPhase += dt * (this.speedH * 1.7 + 2.0);
      this.bobAmp += (Math.min(1, this.speedH / 5) * (this.crouch ? 0.4 : 1) - this.bobAmp) * Math.min(1, dt * 8);
      this.stepDist += this.speedH * dt * (walking ? 0.7 : 1);
      if (this.stepDist > 2.3) {
        this.stepDist = 0;
        this.sfx.play('step', { vol: this.crouch ? 0.25 : walking ? 0.4 : 0.75 });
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
      if (!st.snd1 && el >= 0.1) { st.snd1 = true; this.sfx.play('reload_mag', { vol: 0.85 }); }
      if (!st.snd2 && el >= st.reloadingTotal * 0.52) { st.snd2 = true; this.sfx.play('reload_in', { vol: 0.85 }); }
      if (!st.snd3 && el >= st.reloadingTotal * 0.84) { st.snd3 = true; this.sfx.play(def.type === 'shotgun' ? 'reload_bolt' : 'reload_bolt', { vol: 0.85 }); }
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
    const shake = this.effects.shake;
    const bobY = Math.sin(this.bobPhase * 2) * 0.028 * this.bobAmp;
    this.camera.position.set(
      this.pos.x + (Math.random() - 0.5) * shake * 0.05,
      this.pos.y + this.eyeH + bobY + (Math.random() - 0.5) * shake * 0.05,
      this.pos.z + (Math.random() - 0.5) * shake * 0.05
    );
    this.camera.rotation.set(this.pitch + (Math.random() - 0.5) * shake * 0.02, this.yaw + (Math.random() - 0.5) * shake * 0.02, Math.sin(this.bobPhase) * 0.004 * this.bobAmp + (Math.random() - 0.5) * shake * 0.03);

    // FOV（开镜）
    const targetFov = 75 / (this.scopeLevel ? this.scopeZoom : 1);
    if (Math.abs(this.fov - targetFov) > 0.02) {
      this.fov += (targetFov - this.fov) * Math.min(1, dt * 16);
      this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    }

    /* ---------- 开火 / 动作 ---------- */
    if (canMove) {
      if (!this.mouse.left) this.fireLatch = false;
      const autoLike = def.auto || def.slot === 'knife' || def.type === 'grenade';
      const wantFire = autoLike ? this.mouse.left : (this.mouse.left && !this.fireLatch);
      if (wantFire) this.tryShoot(time);

      // 自动切枪：主武器弹匣打空且还有备弹？不自动换，保持 CS 手感
      // 准星扩散显示
      const spreadDeg = this._currentSpreadDeg(def);
      this.hud.setCrosshair(spreadDeg, this.scopeLevel > 0, def);
    }

    /* ---------- 投掷物 & 燃烧区 ---------- */
    this._updateGrenades(dt, time);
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
            if (this.solo) { const res = this.remote.soloDamage(rp.id, dmg); if (res && res.killed) { this.sfx.play('kill', { vol: 0.9 }); this.hud.notify(`击杀 +$${z.def.killReward || 300}`, 'kill'); this.hud.killfeed('你', rp.info.name, z.def.cn, false, true); } }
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
    if (!scoped && def.slot !== 'knife' && def.type !== 'grenade') {
      spread += speedRatio * (def.moveSpread || 0) * (this.crouch ? 0.65 : 1) + (this.onGround ? 0 : (def.airSpread || 0));
    }
    spread += st.spreadGrow;
    if (this.crouch) spread *= 0.8;
    if (this.role === 'sniper' && this.skillT > 0) spread *= 0.3;    // v1.9 屏息凝神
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
    vm.visible = this.alive && !this.scopeLevel && !(this.hands && this.hands.type);
    if (!vm.visible) return;
    const base = vm.userData.basePos, brot = vm.userData.baseRot;
    const bobK = this.bobAmp;
    const bx = Math.sin(this.bobPhase) * 0.009 * bobK + this.swayX;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.007 * bobK + this.swayY + Math.sin(time * 1.6) * 0.0022;
    let rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0;
    // 切枪
    if (st.drawing > 0) {
      const k = st.drawing / st.drawTotal;
      py -= 0.24 * k; rx += 0.65 * k; rz += 0.25 * k;
    }
    // 换弹
    if (st.reloading > 0) {
      const k = 1 - st.reloading / st.reloadingTotal;
      const dip = Math.sin(Math.min(1, k * 1.06) * Math.PI);
      py -= 0.13 * dip; px -= 0.025 * dip; rx += 0.42 * dip; rz += 0.42 * dip; ry += 0.12 * dip;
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