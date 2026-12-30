// ════════════════════════════════════════════════════════════════════════════════
// CS3D v4.8 · 屋顶交互（roofpro.js）
//   · 观光电梯：站在首层门口按 F → 直达屋顶连廊出口；站在屋顶出口按 F → 下楼回到门口
//   · 屋顶防空炮：走到炮位按 F 接管（锁定视角 = 炮塔朝向，鼠标瞄准，左键开火，F 离开）
//       · 双联 37mm 高射炮：0.26s 射速、后坐力、炮口烟、射线弹道 + 楼体/地面命中、范围爆炸伤害 + 对建筑可破坏件伤害
//       · 每发：effect.explosion + shake + spatial explosion 音效 + DamageNumber
// ════════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class RoofPro {
  constructor(scene, map, physics, player, hud, sfx, effects) {
    this.scene = scene; this.map = map; this.physics = physics;
    this.player = player; this.hud = hud; this.sfx = sfx; this.effects = effects || null;
    this.lifts = map.roofLifts || [];
    this.guns = map.aaGuns || [];
    this.near = null;         // { type:'lift', lift, dir:'up'|'down' } | { type:'aa', gun }
    this.aaMan = null;        // 当前操控的防空炮 def
    this.seat = null;
    this.t = 0;
    this.shots = 0;
    this.cooldown = 0;
  }

  promptText() {
    if (this.aaMan) return '按 F 离开防空炮 · 左键开火';
    const n = this.near;
    if (!n) return '';
    if (n.type === 'lift') return n.dir === 'up' ? `按 F 乘电梯直达屋顶 · ${n.lift.name || '观光电梯'}` : '按 F 乘电梯下楼';
    if (n.type === 'aa') return `按 F 操控防空炮 · ${n.gun.name || '屋顶防空炮'}`;
    return '';
  }

  tryUse() {
    const p = this.player;
    if (!p || !p.alive) return false;
    if (this.aaMan) { this.leaveAA(); return true; }
    const n = this.near;
    if (!n) return false;
    if (n.type === 'lift') {
      const L = n.lift;
      if (n.dir === 'up') {
        this._tp(L.roof.x, L.roof.y + 0.06, L.roof.z);
        p.yaw = Math.atan2(L.base.x - L.roof.x, L.base.z - L.roof.z);   // 朝连廊方向
        this.hud && this.hud.notify && this.hud.notify(`电梯直达屋顶 · ${L.name || ''}（${L.h.toFixed(0)}m）`, '');
        if (this.sfx) this.sfx.play('ui', { vol: 0.6 });
      } else {
        this._tp(L.base.x, 0.04, L.base.z);
        p.yaw = Math.atan2(L.roof.x - L.base.x, L.roof.z - L.base.z);
        this.hud && this.hud.notify && this.hud.notify('已下到地面', '');
        if (this.sfx) this.sfx.play('ui', { vol: 0.6 });
      }
      this.near = null;
      return true;
    }
    if (n.type === 'aa') {
      this.manAA(n.gun);
      return true;
    }
    return false;
  }

  _tp(x, y, z) {
    const p = this.player;
    p.pos.set(x, y, z); p.vel.set(0, 0, 0);
    p._px = x; p._pz = z; p.onGround = true;
    if (p.char && this.physics && this.physics.teleportCharacter) this.physics.teleportCharacter(p.char, x, y, z);
  }

  /* ── 接管防空炮 ── */
  manAA(gun) {
    const p = this.player;
    this.aaMan = gun; p.aaman = true;
    gun.yaw = p.yaw; gun.elev = 0.35;
    gun.pivot.rotation.y = gun.yaw; gun.tilt.rotation.x = gun.elev;
    // 座位：炮塔后方 1.0m（世界坐标）
    const sx = gun.x + Math.sin(gun.yaw) * 0.95, sz = gun.z + Math.cos(gun.yaw) * 0.95;
    this.seat = { x: sx, y: gun.y + 0.32, z: sz };
    this.tpToSeat();
    p.yaw = gun.yaw; p.pitch = 0.22;
    this.hud && this.hud.notify && this.hud.notify('已接管屋顶防空炮 · 鼠标瞄准 · 左键开火 · F 离开', '');
  }

  tpToSeat() {
    const p = this.player, s = this.seat;
    if (!s) return;
    p.pos.set(s.x, s.y, s.z); p.vel.set(0, 0, 0); p._px = s.x; p._pz = s.z;
    if (p.char && this.physics && this.physics.teleportCharacter) this.physics.teleportCharacter(p.char, s.x, s.y, s.z);
  }

  leaveAA(skipTp = false) {
    const p = this.player, gun = this.aaMan;
    if (!gun) return;
    this.aaMan = null; p.aaman = false;
    if (!skipTp && this.physics && p.char) {
      const x = gun.x + Math.sin(gun.yaw) * 1.8, z = gun.z + Math.cos(gun.yaw) * 1.8;
      p.pos.set(x, gun.y + 0.06, z); p.vel.set(0, 0, 0); p._px = x; p._pz = z;
      this.physics.teleportCharacter(p.char, x, p.pos.y, z);
    }
    this.seat = null;
    this.hud && this.hud.notify && this.hud.notify('已离开防空炮', '');
  }

  /* ── 每帧 ── */
  update(dt, t) {
    this.t = t;
    const p = this.player;
    if (!p) return;
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.aaMan) {
      const gun = this.aaMan;
      if (!p.alive || p.sit) { this.leaveAA(!p.alive); }
      else {
        // 锁定炮位 & 同步朝向
        this.tpToSeat();
        p.vel.set(0, 0, 0);
        gun.yaw = p.yaw;
        const targetElev = Math.max(-0.12, Math.min(1.30, p.pitch + 0.02));
        gun.elev += (targetElev - gun.elev) * Math.min(1, dt * 12);
        gun.pivot.rotation.y = gun.yaw;
        gun.recoil = Math.max(0, (gun.recoil || 0) - dt * 4.5);
        const rc = gun.recoil;
        gun.tilt.rotation.x = gun.elev - rc * 0.05;
        gun.tilt.position.z = rc * 0.26;
        gun.pivot.rotation.z = (p.painRoll || 0) * 0.0;
        // 开火
        if (p.mouse && p.mouse.left && this.cooldown <= 0) this.fire(gun);
      }
    }

    // 扫描附近可交互目标
    if (!this.aaMan && p.alive && !p.sit) {
      let near = null;
      const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
      for (const L of this.lifts) {
        if (py < L.h * 0.55 && Math.hypot(px - L.x, pz - L.z) < 3.0) { near = { type: 'lift', lift: L, dir: 'up' }; break; }
        if (Math.abs(py - L.h) < 2.6 && Math.hypot(px - L.roof.x, pz - L.roof.z) < 3.2) { near = { type: 'lift', lift: L, dir: 'down' }; break; }
      }
      if (!near) {
        for (const g of this.guns) {
          if (Math.abs(py - g.h) < 2.2 && Math.hypot(px - g.x, pz - g.z) < 2.9) { near = { type: 'aa', gun: g }; break; }
        }
      }
      this.near = near;
    } else if (this.aaMan) {
      this.near = { type: 'aa', gun: this.aaMan };
    } else {
      this.near = null;
    }
  }

  /* ── 防空炮开火 ── */
  fire(gun) {
    const p = this.player;
    this.cooldown = 0.26;
    gun.recoil = 1; this.shots++;
    p.camera.updateMatrixWorld();
    const cam = p.camera;
    const dir = cam.getWorldDirection(_v1).clone();
    const origin = cam.position.clone();
    // 炮口世界位置（炮塔局部 (0, 0.02, -3.3)）
    const muzzle = new THREE.Vector3(0, 0.05, -3.25);
    gun.tilt.localToWorld(muzzle);
    const dist = this._rayHit(origin, dir, 130);
    const hit = origin.clone().addScaledVector(dir, dist);
    const fx = this.effects, sfx = this.sfx, hud = this.hud;
    // 炮口烟 + 尾焰 + 后坐震屏
    if (fx) {
      if (fx.explosion) fx.explosion([hit.x, hit.y + 0.15, hit.z], 2.6);
      if (fx.muzzleSmoke) fx.muzzleSmoke([muzzle.x, muzzle.y, muzzle.z], dir);
      if (fx.muzzleFlash) fx.muzzleFlash([muzzle.x, muzzle.y, muzzle.z], dir);
      fx.shake = Math.max(fx.shake || 0, 0.6);
    }
    if (sfx) {
      sfx.play('explosion', { vol: 0.75 });
      sfx.spatial('explosion', hit.x, hit.y, hit.z, { vol: 1.0, maxDist: 140 });
    }
    // 范围伤害（NPC / 警察 / 敌方玩家）
    if (p._enemiesInRadius && p._skillDamage) {
      const list = [];
      for (const e of p._enemiesInRadius(hit.x, hit.y, hit.z, 4.8, 4.5)) {
        const dmg = Math.max(22, Math.round(135 * (1 - e.d / 5.4)));
        if (dmg > 0) list.push({ r: e.r, dmg });
      }
      if (list.length) p._skillDamage(list, { weapon: 'aa_gun', ap: 1.1 });
    }
    if (p._destructArea) { try { p._destructArea(hit.x, hit.y, hit.z, 3.4, 70); } catch (e) {} }
  }

  /* 沿射线步进检测命中（楼体 AABB / 地面） */
  _rayHit(origin, dir, maxD) {
    const cols = this.map.colliders || [];
    const step = 1.6;
    for (let d = 2.0; d < maxD; d += step) {
      const x = origin.x + dir.x * d, y = origin.y + dir.y * d, z = origin.z + dir.z * d;
      if (y <= 0.04) return d;
      for (const c of cols) {
        if (c.dyn || c.noRapier) continue;
        if (x < c.minX || x > c.maxX || y < c.minY || y > c.maxY || z < c.minZ || z > c.maxZ) continue;
        return d;
      }
    }
    return maxD;
  }
}
