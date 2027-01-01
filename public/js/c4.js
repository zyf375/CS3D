// ═══════════════════════════════════════════════════════════════════════════
//  CS3D v3.7 · c4.js —— C4 爆破系统（单机 + 联机）
//   · 恐怖分子 T 在商店买 C4（经典团战 $800，按 5 切换），按住左键 3.2 秒安放
//   · 安放后 35 秒引爆（红灯加速闪烁 + 急促蜂鸣）；爆炸半径 19m，直接炸死范围内玩家
//   · 反恐精英 CT 靠近 2.6m 内按住 F 拆弹 5 秒（联机拆弹进度由服务器权威计时并广播）
//   · 联机：服务器裁定 埋设 / 拆弹 / 爆炸 / 回合胜负（T 炸响则 T 胜，被拆则 CT 胜）
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { createC4WorldModel } from './weapons.js';

export const C4_DEF = { fuse: 35, defuse: 5, radius: 19, near: 2.8, plantT: 3.2, boomDmg: 220 };

export class C4System {
  constructor(G) {
    this.G = G;
    this.state = 'idle';                 // idle | planted | defused | boom
    this.x = 0; this.y = 0; this.z = 0;
    this.team = 'T'; this.byId = ''; this.byName = '';
    this.explodeAt = 0; this.fuseMs = C4_DEF.fuse * 1000;
    this.mesh = null; this.light = null;
    this.beepT = 0; this.ledFlash = 0; this.hudT = 0; this.hintT = 0;
    this.defusing = false; this.defBy = ''; this.defUseT = 0; this.defTotal = C4_DEF.defuse; this.defSent = false;
    this.solo = false; this.net = null; this._lastState = 'idle';
    this.clearT = 0;
  }

  /* ------------------------------ 生命周期 ------------------------------ */

  bindNet(net) {
    this.net = net;
    if (net && net.on) net.on('c4', (m) => this.onNet(m));
  }

  setSolo() {
    this.solo = true; this.net = null;
    this.reset();
  }

  // 新的一局 / 退出 / 切模式
  reset() {
    this._removeMesh();
    this.state = 'idle'; this.team = null; this.byId = ''; this.byName = '';
    this.defusing = false; this.defBy = ''; this.defUseT = 0; this.defSent = false; this.clearT = 0;
    if (this.G.hud) { this.G.hud.setC4(null); this.G.hud.c4Pos = null; }
  }

  _removeMesh() {
    if (this.mesh) { try { this.G.engine.scene.remove(this.mesh); } catch (e) {} this.mesh = null; }
    if (this.light) { try { this.G.engine.scene.remove(this.light); } catch (e) {} this.light = null; }
  }

  /* ------------------------------ 埋设 ------------------------------ */

  // 由 player.onPlantC4 调用：单机直接安放；联机上报服务器，等服务器广播 planted
  requestPlant(pos) {
    const p = this.G.player;
    if (!p) return;
    if (this.state === 'planted') { this.G.hud.notify('场上已经有一颗 C4 了', 'warn'); return; }
    const x = +pos.x.toFixed(2), z = +pos.z.toFixed(2);
    const y = +(p.pos.y > -0.5 ? 0.02 : p.pos.y + 0.02).toFixed(2);
    if (this.solo || !this.net || !this.net.connected) {
      this._show(x, y, z, p.team || 'T', p.name || '你', p.id || '', Date.now() + C4_DEF.fuse * 1000);
      this.G.hud.notify('💣 C4 已安放 —— 35 秒后引爆！', 'kill');
      this.G.hud.banner('C4 已安放', '35 秒后引爆 · 引爆前远离爆炸范围', 't', 3);
      return;
    }
    this.net.send({ t: 'c4', act: 'plant', x, y, z });
  }

  _show(x, y, z, team, byName, byId, explodeAt, left) {
    this._removeMesh();
    this.state = 'planted';
    this.x = x; this.y = y; this.z = z; this.team = team || 'T'; this.byName = byName || ''; this.byId = byId || '';
    this.explodeAt = explodeAt || (Date.now() + (left || C4_DEF.fuse * 1000));
    this.defusing = false; this.defBy = ''; this.defUseT = 0; this.defSent = false; this.beepT = 0; this.hudT = 0;
    try {
      const mesh = createC4WorldModel();
      mesh.position.set(x, y + 0.012, z);
      mesh.rotation.y = 0.5;
      this.G.engine.scene.add(mesh);
      this.mesh = mesh;
      const lt = new THREE.PointLight(0xff3524, 0, 9, 2);
      lt.position.set(x, y + 0.28, z);
      this.G.engine.scene.add(lt);
      this.light = lt;
    } catch (e) {}
    this.G.hud.c4Pos = { x, z, team: this.team };
    this.G.hud.setHint(`💣 C4 已安放（${byName || '玩家'}）—— ${team === 'T' ? '恐怖分子 T' : '反恐精英 CT'} 埋设 · 35 秒后引爆`, 5);
  }

  /* ------------------------------ 联机消息 ------------------------------ */

  onNet(m) {
    if (!m || !m.act) return;
    const hud = this.G.hud;
    if (m.act === 'planted') {
      this._show(m.x, m.y, m.z, m.team, m.byName, m.by, m.explodeAt || (Date.now() + (m.left || C4_DEF.fuse * 1000)), m.left);
      const mine = m.by && m.by === this.G.myId;
      hud.notify(`💣 ${m.byName || '玩家'} 安放了 C4 —— 35 秒后引爆！`, 'kill');
      hud.banner('C4 已安放', mine ? '守住炸弹直到引爆！' : '反恐精英：靠近按住 F 拆除！', m.team === 'T' ? 't' : 'ct', 3);
      this.G.sfx.spatial('beep', this.x, this.y + 0.4, this.z, { vol: 1.0, maxDist: 80 });
    } else if (m.act === 'defusing') {
      this.defusing = true; this.defBy = m.byName || ''; this.defTotal = m.total || C4_DEF.defuse; this.defUseT = m.prog || m.t || 0;
    } else if (m.act === 'defuseCancel') {
      this.defusing = false; this.defBy = ''; this.defUseT = 0;
    } else if (m.act === 'defused') {
      this.defusing = false; this.state = 'defused'; this.clearT = 4.5;
      hud.setC4({ state: 'defused', title: `C4 已拆除（${m.byName || '反恐精英'}）`, time: '✓', sub: '反恐精英 CT 获胜', pct: 1 });
      hud.c4Pos = null;
      this.G.sfx.play('win', { vol: 0.6 });
      if (this.mesh && this.mesh.userData) { /* keep model */ }
    } else if (m.act === 'boom') {
      this._boomVisual(m.x !== undefined ? m.x : this.x, m.y !== undefined ? m.y : this.y, m.z !== undefined ? m.z : this.z, false);
      this.state = 'boom'; this.clearT = 2.5;
      hud.setC4({ state: '', title: '💥 C4 引爆！', time: '', sub: this.team === 'T' ? '恐怖分子 T 获胜' : '反恐精英 CT 获胜', pct: 1 });
    } else if (m.act === 'deny') {
      // 服务器拒绝（非 T 阵营 / 场上已有 C4 / 非经典模式）→ 退回 C4 道具
      if (this.G.player && this.G.player.loadout.c4 < 1) { this.G.player.loadout.c4 = 1; try { this.G.player.recomputeCarryWeight && this.G.player.recomputeCarryWeight(); } catch (e) {} }
      hud.notify(m.msg || '无法在此安放 C4', 'warn');
    } else if (m.act === 'reset') {
      this.reset();
    } else if (m.act === 'state') {
      if (m.state === 'planted') this._show(m.x, m.y, m.z, m.team, m.byName, m.by, Date.now() + (m.left || C4_DEF.fuse * 1000), m.left);
      else this.reset();
    }
  }

  // welcome 时恢复房间当前 C4 状态
  applyWelcome(info) {
    if (info && info.state === 'planted') {
      this._show(info.x, info.y, info.z, info.team, info.byName, info.by, Date.now() + (info.left || C4_DEF.fuse * 1000), info.left);
    } else this.reset();
  }

  // 4Hz round 广播带来的 C4 快照（校准倒计时 / 拆弹进度）
  onRound(info) {
    if (this.solo) return;
    if (!info) { if (this.state === 'planted') this.reset(); return; }
    if (info.state === 'planted') {
      if (this.state !== 'planted') { this._show(info.x, info.y, info.z, info.team, info.byName, info.by, Date.now() + info.left, info.left); }
      else {
        this.x = info.x; this.y = info.y; this.z = info.z; this.team = info.team; this.byName = info.byName || this.byName; this.byId = info.by || this.byId;
        this.explodeAt = Date.now() + info.left;
        if (info.defusing) { this.defusing = true; this.defBy = info.defusing.byName || ''; this.defUseT = info.defusing.t || 0; this.defTotal = info.defusing.total || C4_DEF.defuse; }
        else if (this.defusing && this.defBy) { this.defusing = false; this.defBy = ''; this.defUseT = 0; }
      }
    }
  }

  /* ------------------------------ 爆炸表现 ------------------------------ */

  _boomVisual(x, y, z, damage) {
    const G = this.G, p = G.player;
    this._removeMesh();
    G.hud.c4Pos = null;
    const hz = G.hazard;
    // v4.31：C4 爆炸交给 HazardSystem —— 15m 预设 / 室内加成 / 破片 / 破墙 / 载具连锁 / 火场；联机时服务器负责玩家伤亡（remote 模式）
    if (hz && hz.explode) {
      hz.explode({
        kind: 'c4', x, y: y + 0.3, z,
        radius: C4_DEF.radius, damage: damage ? C4_DEF.boomDmg + 80 : 140,
        def: { id: 'c4', cn: 'C4 炸弹', killReward: 300 },
        owner: p, team: (p && p.team) || null, net: false, remote: !damage,
      });
      if (!damage && G.effects) { const d = Math.hypot(p.pos.x - x, p.pos.z - z); G.effects.shake = Math.max(G.effects.shake, Math.max(0, 1.2 * (1 - d / 70))); }
      return;
    }
    try {
      G.effects.explosion([x, y + 0.3, z], C4_DEF.radius, { kind: 'c4' });
      G.effects.decal([x, 0.01, z], [0, 1, 0], 'scorch', C4_DEF.radius * 0.75);
    } catch (e) {}
    G.sfx.spatial('explosion', x, y + 0.3, z, { vol: 1.4, maxDist: 180, rate: 0.82 });
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    G.effects.shake = Math.max(G.effects.shake, Math.max(0, 1.2 * (1 - d / 70)));
    try {
      G.physics.applyExplosion(x, y + 0.3, z, C4_DEF.radius * 1.5, 12.5);
      G.physics.spawnDebris(x, y + 0.3, z, 26, 0x5a5f66, 7.5, 'metal');
      G.physics.spawnDebris(x, y + 0.3, z, 18, 0x8a6e4a, 6.2, 'wood');
    } catch (e) {}
    try { if (G.destruct) G.destruct.damageArea(x, y + 0.3, z, C4_DEF.radius * 1.15, 3200); } catch (e) {}
    try { p.applyBlast(x, y + 0.3, z, C4_DEF.radius * 1.35, 10.5); } catch (e) {}
    if (damage) {
      try {
        const def = { id: 'c4', cn: 'C4 炸弹', killReward: 300 };
        p._explodeDamage(x, y + 0.3, z, C4_DEF.radius, C4_DEF.boomDmg, def, false);
      } catch (e) {}
      try { if (G.police) G.police.reportCrime('explosion', { x, z }); } catch (e) {}
    }
  }

  /* ------------------------------ 每帧更新 ------------------------------ */

  update(dt, time) {
    const G = this.G, p = G.player, hud = G.hud;
    if (!G.active || !p || !hud) return;

    // 已拆除 / 刚爆炸的收尾（显示一会儿后清掉 HUD）
    if (this.clearT > 0) {
      this.clearT -= dt;
      if (this.clearT <= 0) { this.reset(); }
      return;
    }
    if (this.state !== 'planted') { this._lastState = this.state; return; }
    this._lastState = 'planted';

    // 单机倒计时到点 → 本地爆炸
    if (this.solo && Date.now() >= this.explodeAt) {
      this._boomVisual(this.x, this.y, this.z, true);
      this.state = 'boom'; this.clearT = 2.5;
      hud.setC4({ state: '', title: '💥 C4 引爆！', time: '', sub: 'C4 炸弹爆炸', pct: 1 });
      hud.banner('💥 C4 引爆！', '半径 19m 内一切化为灰烬', 't', 3);
      return;
    }

    const total = this.fuseMs / 1000;
    const left = Math.max(0, (this.explodeAt - Date.now()) / 1000);
    const pct = Math.max(0, Math.min(1, left / total));
    // 闪烁 / 蜂鸣：越接近爆炸越急促
    const interval = Math.max(0.12, Math.min(1.0, 0.15 + 0.95 * Math.pow(pct, 1.8)));
    this.beepT += dt;
    if (this.beepT >= interval) {
      this.beepT = 0; this.ledFlash = 1;
      G.sfx.spatial('beep', this.x, this.y + 0.3, this.z, { vol: 0.85, maxDist: 75, rate: 1.0 + (1 - pct) * 0.85 });
      // 让附近玩家听得更清楚：自己靠近时再补一声自己的声道
      if (Math.hypot(p.pos.x - this.x, p.pos.z - this.z) < 6) G.sfx.play('beep', { vol: 0.5, rate: 1.0 + (1 - pct) * 0.85 });
    }
    this.ledFlash = Math.max(0, this.ledFlash - dt * 5.5);
    if (this.mesh) {
      const ud = this.mesh.userData;
      if (ud.ledMat) ud.ledMat.emissiveIntensity = 0.35 + this.ledFlash * 4.2;
    }
    if (this.light) this.light.intensity = this.ledFlash * 7 + (pct < 0.25 ? 2.2 : 0);

    // 拆弹判定（本地玩家）
    const enemy = this.team !== undefined && this.team !== null && p.team !== this.team;
    const d = Math.hypot(p.pos.x - this.x, p.pos.z - this.z);
    const near = p.alive && enemy && d <= C4_DEF.near && Math.abs((p.pos.y || 0) - this.y) < 2.6 && !p.inVehicle;
    if (enemy && p.alive && !this.defusing) {
      this.hintT -= dt;
      if (near && this.hintT <= 0) { hud.setHint('按住 F 拆除 C4 炸弹（5 秒）', 0.4); this.hintT = 0.15; }
    }
    if (near && p.keys.has('KeyF')) {
      if (!this.defSent) {
        this.defSent = true; this.defUseT = 0;
        if (!this.solo && this.net && this.net.connected) this.net.send({ t: 'c4d', on: true });
      }
      if (this.solo) {
        this.defUseT += dt; this.defusing = true; this.defBy = p.name || '你'; this.defTotal = C4_DEF.defuse;
        if (this.defUseT >= this.defTotal) {
          this.state = 'defused'; this.clearT = 4.5; this.defusing = false; this.defSent = false;
          this._removeMesh(); hud.c4Pos = null;
          hud.setAction(null);
          hud.setC4({ state: 'defused', title: 'C4 已拆除', time: '✓', sub: '炸弹已解除 · 干得漂亮', pct: 1 });
          hud.banner('C4 已拆除', '炸弹解除成功', 'ct', 2.6);
          G.sfx.play('win', { vol: 0.6 });
          return;
        }
      }
      // 进度条（联机时以服务器 4Hz 快照为准，本地立即给操作反馈）
      const pctD = this.solo ? this.defUseT / this.defTotal : Math.min(0.98, this.defUseT / this.defTotal);
      hud.setAction('正在拆除 C4…（按住 F 别松手）', pctD, '#3ee6ff');
      if (!this.solo && this.defUseT <= 0.01) this.defUseT += dt;
    } else {
      if (this.defSent) {
        this.defSent = false; this.defUseT = 0;
        if (!this.solo && this.net && this.net.connected) this.net.send({ t: 'c4d', on: false });
      }
      if (this.solo && this.defusing) { this.defusing = false; this.defUseT = 0; hud.setAction(null); }
      else if (!this.solo && !this.defusing) hud.setAction(null);
    }

    // 顶部 C4 状态条（8Hz 刷新）
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.12;
      const mine = this.team === p.team;
      let sub = mine ? '守住 C4 直到引爆 —— 阻止对方拆弹' : '靠近炸弹按住 F 拆除（5 秒）';
      if (this.defusing) sub = `${this.defBy || '对手'} 正在拆弹！${this.defUseT.toFixed(1)} / ${this.defTotal.toFixed(1)} 秒`;
      hud.setC4({
        state: mine ? '' : 'ct',
        title: mine ? '💣 我方 C4 已安放' : '💣 敌方 C4 已安放 —— 快去拆弹',
        time: left.toFixed(1) + 's', sub, pct,
      });
      if (this.defusing && !near) {
        // 别人在拆弹：所有人都能在进度条上看到
        hud.setAction(`${this.defBy || '反恐精英'} 正在拆除 C4…`, Math.min(1, this.defUseT / this.defTotal), '#3ee6ff');
      } else if (this.defusing && near && !p.keys.has('KeyF')) {
        hud.setAction(`${this.defBy || '反恐精英'} 正在拆除 C4…`, Math.min(1, this.defUseT / this.defTotal), '#3ee6ff');
      } else if (!this.defusing && !near) {
        hud.setAction(null);
      }
    }
  }
}