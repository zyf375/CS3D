/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 / v3.0 · trench.js —— 阵地战客户端（TrenchSystem）
 *  · 绘制双方阵地光圈（T 橙色 / CT 青色，半径 27m）
 *  · 指挥所 / 10 种工事（铁丝网 / HESCO / 钢铁路障 / 龙牙 / 碉堡 / 哨卡 / 哨塔 / 雷达站 / 弹药补给箱 / 急救站）/ 野战商店 / 前线复活点：
 *    全部由服务端 tb 记录驱动，本端负责建模、碰撞、HP 显示与动效（探照灯旋转 / 雷达旋转 / 信标闪烁 / 光柱 / 旗帜）
 *  · 阵地工事受击 → 伤害批量上送服务端（tbHit），服务端权威 HP 广播 tb hit / tb destroy / 判负
 *  · v3.0 工事玩法：弹药补给箱 3.5m 内自动补满备弹（8s 冷却）· 野战急救站 4.5m 内每 1s 回 4 HP · 战场雷达站 60m 内敌方在雷达上显形（hud.js）
 *  · 建造：BuildSystem 在阵地模式提供 16 项蓝图（4 材料掩体 + 10 金币工事 + 商店 + 复活点），可修筑 / 可拆除 / 可被打碎
 *  · v4.65 夺旗战场 2.0：双方阵地中心各有阵地旗（home 旗杆 / taken 携带 / dropped 掉落 / exposed 旗杆暴露）
 *    —— 敌方阵地旗 3.4m 内按 F 读条夺旗（指挥所存活 4.0s · 指挥所被毁或落旗 1.5s）；携旗移速 ×0.88；携旗阵亡 → 掉旗 15s 自动归位；
 *       携旗回到己方指挥所 8m 内自动交付 +1 分（+$150）；先到 3 分（或打光对方命数）获胜；拆敌方指挥所不再直接判负，改为移除旗杆护盾
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { TRENCH, TRENCH_FLAG } from './modes.js';

const TEAM_COLOR = { T: 0xff8a4c, CT: 0x3ee6ff };
const KIND_CN = {
  hq: '指挥所', shop: '野战商店', spawn: '前线复活点',
  wire: '铁丝网拒马', hesco: 'HESCO 防爆墙', barrier: '钢铁路障', dragon: '龙牙反坦克锥', bunker: '混凝土碉堡',
  sentry: '前沿哨卡', tower: '瞭望哨塔', radar: '战场雷达站', ammo: '弹药补给箱', med: '野战急救站',
};

export class TrenchSystem {
  constructor({ scene, destruct, physics, hud, sfx, player }) {
    this.scene = scene; this.destruct = destruct; this.physics = physics; this.hud = hud; this.sfx = sfx; this.player = player;
    this.active = false;
    this.myTeam = 'T';
    this.myId = '';
    this.netSend = null;
    // v4.65：夺旗状态
    this.flags = {};
    for (const t of ['T', 'CT']) { const b = TRENCH_FLAG.home[t]; this.flags[t] = { team: t, state: 'home', by: '', byName: '', x: b.x, z: b.z, droppedAt: 0, exposed: false }; }
    this.flagScore = { T: 0, CT: 0 };
    this.flagNeed = TRENCH_FLAG.need;
    this.work = null;              // 夺旗 / 归位读条 { type:'take'|'return', team, t, dur, x, z }
    this._fv = null; this._flagLoose = {};
    this.tb = new Map();          // id → rec { id, kind, team, x, z, yaw, hp, max, alive }
    this.zones = [];              // 两座阵地的光圈
    this.anims = [];              // 旋转雷达 / 闪烁信标 / 光柱脉动
    this.pending = new Map();     // 待上送的阵地建筑伤害累计 id → dmg
    this._flushT = 0; this._hudT = 0; this._t = 0;
    this._built = false;
    this.hudEl = null;
    if (this.destruct) {
      this.destruct.onTbDamage = (piece, dmg) => this._queueHit(piece, dmg);
      this.destruct.onTbDestroyed = (piece, opts) => this._onDestroyed(piece, opts);
    }
  }

  init() { this._buildZones(); this._buildFlags(); this.hudEl = document.getElementById('trench-hud'); }

  /* ───────────── 阵地光圈 ───────────── */
  _buildZones() {
    if (this._built) return; this._built = true;
    for (const team of ['T', 'CT']) {
      const b = TRENCH.base[team], col = TEAM_COLOR[team];
      const g = new THREE.Group(); g.position.set(b.x, 0, b.z);
      // 地面圆环（加色发光）
      const ring = new THREE.Mesh(new THREE.RingGeometry(TRENCH.r - 0.9, TRENCH.r, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(TRENCH.r - 4.2, TRENCH.r - 3.9, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.065; g.add(ring2);
      // 淡色地盘
      const disc = new THREE.Mesh(new THREE.CircleGeometry(TRENCH.r - 1.0, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; g.add(disc);
      // 一圈灯柱（8 根）
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + Math.PI / 8;
        const px = Math.cos(a) * (TRENCH.r - 0.6), pz = Math.sin(a) * (TRENCH.r - 0.6);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.6, metalness: 0.5 }));
        pole.position.set(px, 1.3, pz); g.add(pole);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: col }));
        lamp.position.set(px, 2.7, pz); g.add(lamp);
      }
      // 阵地上空的团队标识（大写字母牌，站在圈里抬头能看到）
      g.visible = false; this.scene.add(g);
      this.zones.push({ team, group: g, ring });
    }
  }

  setActive(on, team) {
    this.active = !!on;
    if (team) this.myTeam = team;
    for (const z of this.zones) z.group.visible = this.active;
    if (this._fv) for (const t of ['T', 'CT']) { this._fv[t].root.visible = this.active; if (!this.active) this._flagLoose[t].g.visible = false; }
    if (this.hudEl) this.hudEl.classList.toggle('on', this.active);
    if (!this.active) { this.clearAll(); }
  }

  clearAll() {
    for (const id of [...this.tb.keys()]) if (this.destruct) this.destruct.removeStructure(id);
    this.tb.clear(); this.anims.length = 0; this.pending.clear();
    for (const t of ['T', 'CT']) { const b = TRENCH_FLAG.home[t]; this.flags[t] = { team: t, state: 'home', by: '', byName: '', x: b.x, z: b.z, droppedAt: 0, exposed: false }; }
    this.flagScore = { T: 0, CT: 0 }; this.flagNeed = TRENCH_FLAG.need; this.work = null;
    if (this.player && this.player.stopLootAnim) { try { this.player.stopLootAnim(); } catch (e) {} }
    this._renderHud();
  }

  playerTeam() { return (this.player && this.player.team) || this.myTeam; }

  /* ───────────── welcome / 联机消息 ───────────── */
  applyWelcome(tw) {
    this.clearAll();
    for (const rec of (tw && tw.list) || []) this._addRec(rec, true);
    if (tw && Array.isArray(tw.flags)) this._syncFlags(tw.flags);
    if (tw && tw.flagScore) this.flagScore = { T: tw.flagScore.T | 0, CT: tw.flagScore.CT | 0 };
    if (tw && tw.flagNeed) this.flagNeed = tw.flagNeed | 0;
    this._renderHud();
  }

  /* ───────────── v4.65：夺旗辅助 & 网络事件 ───────────── */
  enemyTeam() { return this.playerTeam() === 'T' ? 'CT' : 'T'; }
  _syncFlags(list) {
    for (const f of list) {
      if (!f || !this.flags[f.team]) continue;
      const cur = this.flags[f.team];
      const prev = cur.state;
      cur.state = f.state; cur.by = f.by || ''; cur.byName = f.byName || '';
      cur.x = +f.x; cur.z = +f.z; cur.exposed = !!f.exposed;
      if (f.state === 'dropped') cur.droppedAt = f.dropLeft ? Date.now() - (TRENCH_FLAG.dropMs - f.dropLeft * 1000) : (prev === 'dropped' ? cur.droppedAt : Date.now());
      else cur.droppedAt = 0;
    }
  }
  onFlag(msg) {
    if (!msg || !msg.act) return;
    const me = this.playerTeam();
    const cn = (t) => (t === 'T' ? 'T 队' : 'CT 队');
    const hud = this.hud;
    if (msg.act === 'reset') {
      for (const t of ['T', 'CT']) { const b = TRENCH_FLAG.home[t]; this.flags[t] = { team: t, state: 'home', by: '', byName: '', x: b.x, z: b.z, droppedAt: 0, exposed: false }; }
      this.flagScore = msg.flagScore ? { T: msg.flagScore.T | 0, CT: msg.flagScore.CT | 0 } : { T: 0, CT: 0 };
      this.flagNeed = msg.flagNeed || TRENCH_FLAG.need;
      if (Array.isArray(msg.flags)) this._syncFlags(msg.flags);
      this.work = null; if (this.player && this.player.stopLootAnim) { try { this.player.stopLootAnim(); } catch (e) {} }
      this._renderHud(); return;
    }
    if (msg.act === 'take') {
      const f = this.flags[msg.team]; if (!f) return;
      f.state = 'taken'; f.by = msg.by || ''; f.byName = msg.byName || ''; f.x = +msg.x; f.z = +msg.z; f.droppedAt = 0; if (msg.exposed) f.exposed = true;
      if (msg.by === this.myId || msg.by === (this.player && this.player.id)) {
        if (this.player && this.player.stopLootAnim) { try { this.player.stopLootAnim(); } catch (e) {} }
        hud && hud.notify(`🚩 你夺走了${cn(msg.team)}旗帜！冲回己方指挥所 8m 内自动交付（携旗移速 ×0.88）`, 'kill');
        this.sfx && this.sfx.play && this.sfx.play('pickup', { vol: 0.8 });
      } else {
        hud && hud.notify(`🚩 ${msg.byName || '敌方'} 夺走了${cn(msg.team)}旗帜！`, msg.team === me ? 'warn' : 'info');
      }
      this._renderHud(); return;
    }
    if (msg.act === 'drop') {
      const f = this.flags[msg.team]; if (!f) return;
      f.state = 'dropped'; f.by = ''; f.byName = ''; f.x = +msg.x; f.z = +msg.z; f.droppedAt = Date.now();
      if (msg.dropMs) this._flagDropMs = msg.dropMs;
      hud && hud.notify(`🏳 ${msg.byName || '携旗者'} 倒下，${cn(msg.team)}旗帜掉落在地 (${Math.round(f.x)}, ${Math.round(f.z)}) —— 15 秒内无人拾取自动归位`, msg.team === me ? 'warn' : 'info');
      this._renderHud(); return;
    }
    if (msg.act === 'return') {
      const f = this.flags[msg.team]; if (!f) return;
      const b = TRENCH_FLAG.home[msg.team];
      f.state = 'home'; f.by = ''; f.byName = ''; f.x = b.x; f.z = b.z; f.droppedAt = 0;
      if (msg.timeout) hud && hud.notify(`🏳 ${cn(msg.team)}掉落的旗帜无人拾取，已自动归位`, 'info');
      else if (msg.byName) hud && hud.notify(`🏳 ${msg.byName} 把${cn(msg.team)}旗帜重新插回了旗杆`, 'info');
      this._renderHud(); return;
    }
    if (msg.act === 'exposed') {
      const f = this.flags[msg.team]; if (!f) return;
      f.exposed = true;
      hud && hud.notify(`🏛 ${cn(msg.team)}指挥所被摧毁！旗杆失去护盾 —— 夺旗读条 4.0s → ${TRENCH_FLAG.exposedT.toFixed(1)}s`, msg.team === me ? 'warn' : 'kill');
      this._renderHud(); return;
    }
    if (msg.act === 'score') {
      const f = this.flags[msg.team]; if (!f) return;
      const b = TRENCH_FLAG.home[msg.team];
      f.state = 'home'; f.by = ''; f.byName = ''; f.x = b.x; f.z = b.z; f.droppedAt = 0;
      if (msg.score) this.flagScore = { T: msg.score.T | 0, CT: msg.score.CT | 0 };
      if (msg.need) this.flagNeed = msg.need | 0;
      const mine = msg.scorer === me;
      hud && hud.notify(`🏁 ${msg.byName || '玩家'} 夺得${cn(msg.team)}旗帜交付！${cn(msg.scorer)}夺旗 ${this.flagScore[msg.scorer]}/${this.flagNeed}${mine ? ` · 奖励 +$${msg.bonus || 0}` : ''}`, mine ? 'kill' : 'warn');
      this.sfx && this.sfx.play && this.sfx.play(mine ? 'go' : 'beep', { vol: 0.8 });
      this._renderHud(); return;
    }
  }

  _addRec(rec, silent) {
    if (!rec || !rec.id || this.tb.has(rec.id)) return;
    if (rec.alive === false) { this.tb.set(rec.id, { ...rec, alive: false }); return; }
    const r = { id: rec.id, kind: rec.kind, team: rec.team, x: +rec.x, z: +rec.z, yaw: +rec.yaw || 0, hp: rec.hp, max: rec.max, alive: true };
    this.tb.set(r.id, r);
    const piece = this.destruct ? this.destruct.addStructure(r, { remote: true }) : null;
    if (piece && piece.mesh) {
      piece.mesh.traverse(o => {
        if (o.name === 'radar') this.anims.push({ o, type: 'radar' });
        else if (o.name === 'beacon') this.anims.push({ o, type: 'beacon', ph: Math.random() * 6 });
        else if (o.name === 'beam') this.anims.push({ o, type: 'beam', ph: Math.random() * 6 });
        else if (o.name === 'flag') this.anims.push({ o, type: 'flag', ph: Math.random() * 6, ry: o.rotation.y });
        else if (o.name === 'spot') this.anims.push({ o, type: 'spot', ph: Math.random() * 6, ry: o.rotation.y });   // v3.0：哨塔探照灯
      });
    }
    if (!silent) {
      if (r.kind === 'shop') { this.hud && this.hud.notify(`🏪 ${r.team === this.playerTeam() ? '己方' : '敌方'}「野战商店」已建成`, 'info'); }
      if (r.kind === 'spawn') { this.hud && this.hud.notify(`🚩 ${r.team === this.playerTeam() ? '己方' : '敌方'}「前线复活点」已建成`, 'info'); }
      if (r.kind === 'hq') { this.hud && this.hud.notify(`🏛 ${r.team === 'T' ? 'T' : 'CT'} 阵营「指挥所」已部署`, 'info'); }
      else if (r.kind !== 'shop' && r.kind !== 'spawn') { this.hud && this.hud.notify(`🧱 ${r.team === this.playerTeam() ? '己方' : '敌方'}「${KIND_CN[r.kind] || r.kind}」已修筑`, 'info'); }
    }
    this._renderHud();
  }

  onNet(msg) {
    if (!msg || !msg.act) return;
    if (msg.act === 'reset') { this.clearAll(); for (const rec of msg.list || []) this._addRec(rec, true); this._renderHud(); return; }
    if (msg.act === 'add') { this._addRec(msg, false); return; }
    if (msg.act === 'hit') {
      const r = this.tb.get(msg.id); if (!r) return;
      r.hp = msg.hp;
      const piece = this.destruct && this.destruct.pieces.get(msg.id);
      if (piece && !piece.destroyed) { piece.hp = msg.hp; if (this.destruct.applyDamageVisual) this.destruct.applyDamageVisual(piece); }   // v4.63：受损外观（倾斜/压暗/裂纹/烟尘）
      this._renderHud();
      return;
    }
    if (msg.act === 'remove') {      // v4.63：己方主动拆除（返还 50% 资金）
      const r = this.tb.get(msg.id); if (!r) return;
      r.alive = false; r.hp = 0;
      const piece = this.destruct && this.destruct.pieces.get(msg.id);
      if (piece && !piece.destroyed) this.destruct.destroy(piece, { remote: true, silentNet: true, dismantle: true });
      if (this.hud && r.team === this.playerTeam()) this.hud.notify(`🔧 己方拆除了「${KIND_CN[r.kind] || r.kind}」，返还 $${msg.refund || 0}`, 'info');
      if (this.sfx && this.sfx.spatial) this.sfx.spatial('click', r.x, 1, r.z, { vol: 0.7, maxDist: 60 });
      this._renderHud();
      return;
    }
    if (msg.act === 'destroy') {
      const r = this.tb.get(msg.id); if (!r) return;
      r.alive = false; r.hp = 0;
      const piece = this.destruct && this.destruct.pieces.get(msg.id);
      if (piece && !piece.destroyed) this.destruct.destroy(piece, { remote: true });
      this.anims = this.anims.filter(a => !a._dead && (!a.o.parent || a.o.parent.parent !== null));
      const mine = r.team === this.playerTeam();
      const cn = KIND_CN[r.kind] || r.kind;
      if (r.id === this._ammoR) this._ammoR = '';
      if (r.id === this._medNear) this._medNear = '';
      this.hud && this.hud.notify(mine ? `💥 己方「${cn}」被 ${msg.byName || '敌人'} 摧毁了！` : `💥 敌方「${cn}」已被摧毁`, mine ? 'warn' : 'kill');
      if (this.sfx && this.sfx.spatial) this.sfx.spatial('land', r.x, 2, r.z, { vol: 0.9, maxDist: 120 });
      this._renderHud();
      return;
    }
    if (msg.act === 'deny') { this.hud && this.hud.notify('⛔ ' + (msg.why || '无法搭建'), 'warn'); if (this.sfx) this.sfx.play('deny', { vol: 0.6 }); return; }
  }

  /* ───────────── 受击上送（批量节流）───────────── */
  _queueHit(piece, dmg) {
    if (!this.active || !this.netSend) return;
    this.pending.set(piece.id, (this.pending.get(piece.id) || 0) + dmg);
  }
  _flushHits() {
    if (!this.pending.size || !this.netSend) return;
    for (const [id, dmg] of this.pending) {
      if (dmg >= 0.5) this.netSend({ t: 'tbHit', id, dmg: Math.round(dmg * 10) / 10 });
    }
    this.pending.clear();
  }
  _onDestroyed(piece, opts) {
    if (!piece.tb) return;
    const r = this.tb.get(piece.id);
    if (r && !opts.remote) r.hp = 0;      // 本地提前毁掉（正常应由服务端广播）
    this._renderHud();
  }

  /* ───────────── 供 BuildSystem 调用的查询 ───────────── */
  aliveCount(team, kind) {
    let n = 0; for (const r of this.tb.values()) if (r.alive && r.team === team && r.kind === kind) n++;
    return n;
  }
  canAdd(team, kind) {
    const lim = (TRENCH[kind] && TRENCH[kind].limit) || 2;
    return this.aliveCount(team, kind) < lim;
  }
  tooClose(x, z, d) {
    for (const r of this.tb.values()) if (r.alive && Math.hypot(r.x - x, r.z - z) < d) return true;
    return false;
  }
  inZone(team, x, z, pad = 0) {
    const b = TRENCH.base[team]; return !!b && Math.hypot(x - b.x, z - b.z) <= TRENCH.r + pad;
  }
  nearShop(team, x, z) {
    const R = TRENCH.shop.buyR;
    for (const r of this.tb.values()) if (r.alive && r.kind === 'shop' && r.team === team && Math.hypot(r.x - x, r.z - z) <= R) return r;
    return null;
  }

  /* ───────────── 每帧 ───────────── */
  update(dt) {
    if (!this.active) { return; }
    this._t += dt;
    // 旋转雷达 / 闪烁信标 / 光柱脉动 / 旗帜轻摆
    for (const a of this.anims) {
      if (!a.o || !a.o.parent) continue;
      if (a.type === 'radar') a.o.rotation.y += dt * 1.4;
      else if (a.type === 'beacon') { const k = 0.5 + 0.5 * Math.sin(this._t * 5 + a.ph); a.o.material.emissiveIntensity = 0.5 + k * 2.6; }
      else if (a.type === 'beam') { a.o.material.opacity = 0.10 + 0.09 * (0.5 + 0.5 * Math.sin(this._t * 2.6 + a.ph)); }
      else if (a.type === 'flag') { a.o.rotation.y = a.ry + Math.sin(this._t * 2.2 + a.ph) * 0.16; }
      else if (a.type === 'spot') { a.o.rotation.y = a.ry + this._t * 0.75 + a.ph; }   // v3.0：哨塔探照灯持续旋转
    }
    this._tickWork(dt);                       // v4.65：夺旗 / 归位读条
    this._updateFlags(dt);                    // v4.65：阵地旗 / 落旗 / 携旗视觉
    if (this.player && this.player.alive && this.netSend) this._tickSupply(dt);   // v3.0：弹药补给箱 / 野战急救站
    this._flushT -= dt;
    if (this._flushT <= 0) { this._flushT = 0.07; this._flushHits(); }
    this._hudT -= dt;
    if (this._hudT <= 0) { this._hudT = 0.25; this._renderHud(); }
  }

  /* ───────────── v3.0：工事范围效果 —— 弹药补给箱 / 野战急救站 ───────────── */
  _tickSupply(dt) {
    const p = this.player, team = this.playerTeam();
    this._supT = (this._supT || 0) + dt;
    if (this._supT < 0.5) return;
    this._supT = 0;
    const px = p.pos.x, py = p.pos.y || 0, pz = p.pos.z;
    if (Math.abs(py) > 3) { this._ammoR = ''; this._medNear = ''; return; }     // 地下 / 楼顶不算
    const RA = TRENCH.ammoR || 3.5, RM = TRENCH.medR || 4.5;
    let ammoCrate = null, medTent = null;
    for (const r of this.tb.values()) {
      if (!r.alive || r.team !== team) continue;
      if (r.kind !== 'ammo' && r.kind !== 'med') continue;
      const d = Math.hypot(r.x - px, r.z - pz);
      if (r.kind === 'ammo' && d <= RA) ammoCrate = r;
      else if (r.kind === 'med' && d <= RM) medTent = r;
    }
    // ① 弹药补给箱：备弹 / 弹匣 / 手雷未满 → 自动补满（补完进入 8 秒冷却，离开再回来立即重置）
    this._ammoR = ammoCrate ? ammoCrate.id : '';
    if (ammoCrate && p.resupply) {
      this._ammoCd = Math.max(0, (this._ammoCd || 0) - 0.5);
      if (this._ammoCd <= 0 && p.resupply()) {
        this._ammoCd = 8;
        if (this.hud) this.hud.notify('📦 弹药补给箱：备弹 / 手雷已补满', 'info');
        if (this.sfx) this.sfx.play('reload_mag', { vol: 0.65 });
      }
    } else { this._ammoCd = 0; }
    // ② 野战急救站：每 1 秒 +4 HP（由服务端 heal 协议权威加血）
    this._medNear = medTent ? medTent.id : '';
    if (medTent && (p.hp || 0) < 100) {
      this._medT = (this._medT || 0) + 0.5;
      if (this._medT >= 1) { this._medT = 0; this.netSend({ t: 'heal', hp: 4 }); }
    } else { this._medT = 0; }
  }

  /* ───────────── v4.65：阵地旗模型（旗杆 / 旗面 / 地面光圈 / 光柱 / 携旗落旗通用旗）───────────── */
  _buildFlags() {
    if (this._fv) return;
    this._fv = {};
    for (const team of ['T', 'CT']) {
      const b = TRENCH_FLAG.home[team], col = TEAM_COLOR[team];
      const root = new THREE.Group(); root.position.set(b.x, 0, b.z); root.visible = false; this.scene.add(root);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.86, 0.42, 14), new THREE.MeshStandardMaterial({ color: 0x333a40, roughness: 0.7, metalness: 0.45 }));
      base.position.y = 0.21; root.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 5.2, 10), new THREE.MeshStandardMaterial({ color: 0xd9dee3, roughness: 0.32, metalness: 0.6, emissive: 0x5a646c, emissiveIntensity: 0.55 }));
      pole.position.y = 2.6; root.add(pole);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.0, roughness: 0.3, metalness: 0.5 }));
      knob.position.y = 5.32; root.add(knob);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.05, 6, 1), mat); cloth.position.set(0.92, 4.62, 0); root.add(cloth);
      const ring = new THREE.Mesh(new THREE.RingGeometry(TRENCH_FLAG.pickupR - 0.16, TRENCH_FLAG.pickupR, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.09; root.add(ring);
      const dep = new THREE.Mesh(new THREE.RingGeometry(TRENCH_FLAG.depositR - 0.18, TRENCH_FLAG.depositR, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      dep.rotation.x = -Math.PI / 2; dep.position.y = 0.075; root.add(dep);
      this._fv[team] = { root, pole, knob, mat, cloth, ring, dep };
      // 落旗 / 携旗通用小旗（带地面光圈 + 光柱便于远距离发现）
      const g = new THREE.Group(); g.visible = false; this.scene.add(g);
      const ps = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.95, 8), new THREE.MeshStandardMaterial({ color: 0xd0d7dd, metalness: 0.8, roughness: 0.4 }));
      ps.position.y = 0.97; g.add(ps);
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.74), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
      cs.position.set(0.62, 1.55, 0); g.add(cs);
      const ringS = new THREE.Mesh(new THREE.RingGeometry(TRENCH_FLAG.pickupR - 0.2, TRENCH_FLAG.pickupR, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ringS.rotation.x = -Math.PI / 2; ringS.position.y = 0.1; g.add(ringS);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.56, 16, 14, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 8; g.add(beam);
      this._flagLoose[team] = { g, cloth: cs, ring: ringS, beam };
    }
  }

  carryingFlag() {
    const p = this.player; if (!this.active || !p) return '';
    const myId = this.myId || p.id || '';
    for (const t of ['T', 'CT']) {
      const f = this.flags[t];
      if (f && f.state === 'taken' && ((myId && f.by === myId) || (f.by && p.id && f.by === p.id))) return t;
    }
    return '';
  }
  _hqAlive(team) { const r = this.tb.get('hq_' + team); return !!(r && r.alive); }
  _flagNear(f, R) {
    const p = this.player; if (!p || !p.alive || !f) return false;
    if (Math.abs(p.pos.y || 0) > 3.5) return false;
    return Math.hypot(p.pos.x - f.x, p.pos.z - f.z) <= R;
  }
  _nearEnemyFlag() {
    const et = this.enemyTeam(), f = this.flags[et];
    if (!f || (f.state !== 'home' && f.state !== 'dropped')) return null;
    return this._flagNear(f, TRENCH_FLAG.pickupR) ? f : null;
  }
  _nearOwnDropped() {
    const f = this.flags[this.playerTeam()];
    if (!f || f.state !== 'dropped') return null;
    return this._flagNear(f, TRENCH_FLAG.pickupR) ? f : null;
  }
  _takeTime(f) {
    if (f.state === 'dropped') return TRENCH_FLAG.exposedT;     // 落旗直接捡起 1.5s
    const exposed = !!f.exposed || !this._hqAlive(f.team);
    return exposed ? TRENCH_FLAG.exposedT : TRENCH_FLAG.takeT;  // 指挥所存活有护盾 4.0s；被毁后 1.5s
  }
  prompt() {
    if (!this.active || !this.player || !this.player.alive) return '';
    const me = this.playerTeam(), cn = (t) => (t === 'T' ? 'T 队' : 'CT 队');
    if (this.work) {
      const w = this.work;
      const label = w.type === 'take' ? `夺取${cn(w.team)}旗帜` : `归位${cn(w.team)}旗帜`;
      return `⏳ ${label}中… ${Math.max(0.1, w.dur - w.t).toFixed(1)}s（移动超过 4.2m 会中断）`;
    }
    const ct = this.carryingFlag();
    if (ct) return `🚩 你扛着${cn(ct)}旗帜 —— 冲回己方指挥所 8m 内自动交付！（携旗移速 ×0.88 · 雷达标记你的位置）`;
    const nf = this._nearEnemyFlag();
    if (nf) {
      const t = this._takeTime(nf);
      return nf.state === 'dropped' ? `按 F 捡起掉落的${cn(nf.team)}旗帜（${t.toFixed(1)} 秒 · 冲回己方指挥所交付）`
        : `按 F 夺取${cn(nf.team)}阵地旗帜（${t.toFixed(1)} 秒 · ${nf.exposed || !this._hqAlive(nf.team) ? '旗杆已暴露' : '指挥所护盾中'}）`;
    }
    const od = this._nearOwnDropped();
    if (od) return `按 F 把己方掉落的旗帜重新插回旗杆（${TRENCH_FLAG.returnT.toFixed(1)} 秒）`;
    return '';
  }
  interact() {
    if (!this.active || !this.player || !this.player.alive || this.work) return false;
    if (this.carryingFlag()) return false;     // 携旗交付是进圈自动的，不占 F
    const nf = this._nearEnemyFlag();
    if (nf) {
      const dur = this._takeTime(nf), col = nf.team === 'T' ? 0xff8a4c : 0x3ee6ff;
      this.work = { type: 'take', team: nf.team, t: 0, dur, x: this.player.pos.x, z: this.player.pos.z };
      if (this.player.startLootAnim) this.player.startLootAnim('grab', dur + 0.15, col);
      if (this.sfx && this.sfx.play) this.sfx.play('click', { vol: 0.7 });
      return true;
    }
    const od = this._nearOwnDropped();
    if (od) {
      const col = od.team === 'T' ? 0xff8a4c : 0x3ee6ff;
      this.work = { type: 'return', team: od.team, t: 0, dur: TRENCH_FLAG.returnT, x: this.player.pos.x, z: this.player.pos.z };
      if (this.player.startLootAnim) this.player.startLootAnim('grab', TRENCH_FLAG.returnT + 0.15, col);
      if (this.sfx && this.sfx.play) this.sfx.play('click', { vol: 0.7 });
      return true;
    }
    return false;
  }
  _cancelWork() {
    if (!this.work) return;
    this.work = null;
    if (this.player && this.player.stopLootAnim) { try { this.player.stopLootAnim(); } catch (e) {} }
  }
  _tickWork(dt) {
    if (!this.work) return;
    const w = this.work, p = this.player;
    let cancel = !p || !p.alive;
    if (!cancel && Math.hypot(p.pos.x - w.x, p.pos.z - w.z) > 4.2) cancel = true;     // 离开读条点 >4.2m 中断
    const f = this.flags[w.team];
    if (!cancel) {
      if (w.type === 'take') { if (!f || (f.state !== 'home' && f.state !== 'dropped') || Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > TRENCH_FLAG.pickupR + 1.4) cancel = true; }
      else if (w.type === 'return') { if (!f || f.state !== 'dropped') cancel = true; }
    }
    if (cancel) { this._cancelWork(); return; }
    w.t += dt;
    if (w.t >= w.dur) {
      const ww = w; this.work = null;
      if (this.player && this.player.stopLootAnim) { try { this.player.stopLootAnim(); } catch (e) {} }
      if (this.netSend) this.netSend({ t: 'flag', act: ww.type, team: ww.team });
      else {   // 单机（无服务器）：本地直接生效，便于玩法演示
        if (ww.type === 'take') { f.state = 'taken'; f.by = this.myId || 'local'; f.byName = (this.player && this.player.name) || '你'; }
        else { const b = TRENCH_FLAG.home[ww.team]; f.state = 'home'; f.x = b.x; f.z = b.z; }
        this._renderHud();
      }
    }
  }
  _updateFlags(dt) {
    if (!this._fv) return;
    const p = this.player, myId = this.myId || (p && p.id) || '';
    for (const team of ['T', 'CT']) {
      const f = this.flags[team], v = this._fv[team], lf = this._flagLoose[team], col = team === 'T' ? '#ff8a4c' : '#3ee6ff';
      v.root.visible = this.active;
      v.cloth.visible = f.state === 'home';
      v.mat.opacity = f.state === 'home' ? (f.exposed ? 0.55 : 0.95) : 0.25;
      const pulse = 0.5 + 0.5 * Math.sin(this._t * 4);
      v.ring.visible = f.state === 'home' || f.state === 'dropped';
      v.ring.material.opacity = f.state === 'home' ? (f.exposed ? 0.25 + 0.3 * pulse : 0.4 + 0.2 * pulse) : 0.55;
      v.knob.material.emissiveIntensity = 0.7 + 0.8 * pulse;
      v.cloth.rotation.y = Math.sin(this._t * 2.4 + (team === 'T' ? 0 : 1.7)) * 0.17;
      // 落旗 / 携旗
      if (!this.active || f.state === 'home') { lf.g.visible = false; continue; }
      let fx = f.x, fz = f.z, lx = f.x, lz = f.z, fy = 0;
      if (f.state === 'taken') {
        let rx = f.x, rz = f.z;
        if (f.by === myId) { rx = p.pos.x; rz = p.pos.z; }
        else {
          const rp = this.player && this.player.remote && this.player.remote.players && this.player.remote.players.get(f.by);
          if (rp && rp.alive) { rx = rp.x; rz = rp.z; }
        }
        f.x = +rx.toFixed(2); f.z = +rz.toFixed(2);
        if (f.by === myId) {   // 本地玩家扛旗：小旗举在身前右侧（第一人称可见）
          const yaw = p.yaw || 0, fwx = -Math.sin(yaw), fwz = -Math.cos(yaw), rgx = Math.cos(yaw), rgz = -Math.sin(yaw);
          lx = rx + fwx * 1.55 + rgx * 0.62; lz = rz + fwz * 1.55 + rgz * 0.62; fy = Math.max(0.05, (p.pos.y || 0) + 0.05); lf.g.scale.setScalar(0.8);
        } else { lx = rx; lz = rz; fy = 0.25; lf.g.scale.setScalar(1); }
      }
      lf.g.visible = true;
      lf.g.position.set(lx, fy, lz);
      lf.cloth.visible = f.state === 'taken';
      lf.ring.visible = f.state === 'dropped';
      lf.beam.visible = true;
      lf.beam.material.opacity = (f.state === 'dropped' ? 0.16 : 0.07) + 0.07 * pulse;
      lf.cloth.rotation.y = Math.sin(this._t * 3.0 + (team === 'T' ? 0 : 1.1)) * 0.2;
    }
  }

  _bar(hp, max, col) {
    const p = Math.max(0, Math.min(1, hp / Math.max(1, max)));
    return `<span class="tb-bar"><i style="width:${(p * 100).toFixed(1)}%;background:${col}"></i></span>`;
  }
  _renderHud() {
    if (!this.hudEl || !this.active) return;
    const me = this.playerTeam();
    let html = '';
    for (const team of ['T', 'CT']) {
      const hq = this.tb.get('hq_' + team);
      const hp = hq ? Math.max(0, hq.hp | 0) : 0, max = hq ? hq.max : TRENCH.hq.hp;
      const col = team === 'T' ? '#ff8a4c' : '#3ee6ff';
      let shops = 0, spawns = 0, forts = 0;
      for (const r of this.tb.values()) { if (!r.alive || r.team !== team) continue; if (r.kind === 'shop') shops++; else if (r.kind === 'spawn') spawns++; else if (r.kind !== 'hq') forts++; }
      html += `<div class="tb-row ${team === me ? 'me' : ''}">
        <span class="tb-team" style="color:${col}">${team === 'T' ? 'T · 恐怖分子' : 'CT · 反恐精英'}${team === me ? '（我方）' : ''}</span>
        <span class="tb-hq">🏛 指挥所 ${this._bar(hp, max, col)} <b>${hp}</b>/${max}</span>
        <span class="tb-ic">🏪 ${shops}/${TRENCH.shop.limit} · 🚩 ${spawns}/${TRENCH.spawn.limit} · 🧱 工事 ${forts}</span>
      </div>`;
    }
    // v4.65：夺旗比分 + 双方旗帜状态
    const fs = this.flagScore || { T: 0, CT: 0 }, need = this.flagNeed || TRENCH_FLAG.need;
    let fl = '';
    for (const team of ['T', 'CT']) {
      const f = this.flags[team], col = team === 'T' ? '#ff8a4c' : '#3ee6ff', cn = team === 'T' ? 'T 队' : 'CT 队';
      let st = '';
      if (f.state === 'home') st = (f.exposed || !this._hqAlive(team)) ? '旗杆暴露（夺旗 1.5s）' : '旗杆 · 指挥所护盾（夺旗 4.0s）';
      else if (f.state === 'taken') st = `🚩 ${f.byName || '?'} 携带中`;
      else if (f.state === 'dropped') { const left = Math.max(0, Math.ceil((f.droppedAt + (this._flagDropMs || TRENCH_FLAG.dropMs) - Date.now()) / 1000)); st = `掉落在地 (${left}s 后自动归位)`; }
      fl += `<div class="tb-flag ${team === me ? 'my' : 'en'}"><b style="color:${col}">${cn}旗</b><span class="tb-flag-st ${f.state}">${st}</span></div>`;
    }
    html += `<div class="tb-flags"><div class="tb-fscore">🏁 夺旗 <b style="color:${me === 'T' ? '#ff8a4c' : '#3ee6ff'}">${me === 'T' ? 'T' : 'CT'} ${fs[me]}/${need}</b> : <b>${me === 'T' ? 'CT' : 'T'} ${fs[me === 'T' ? 'CT' : 'T']}/${need}</b>（先夺 ${need} 分获胜）${this.work ? ` · 读条中 ${Math.max(0, this.work.dur - this.work.t).toFixed(1)}s` : ''}</div>${fl}</div>`;
    html += `<div class="tb-tip">夺旗：深入敌方阵地按 <b>F</b> 夺旗（护盾 4s / 指挥所被毁 1.5s）→ 带回己方指挥所 8m 自动交付 +1 分 · 携旗阵亡掉旗 15s 归位 · 拆敌方指挥所移除旗杆护盾 · V 修筑（[ ] 换 · 可拆可碎）· B 购物</div>`;
    this.hudEl.innerHTML = html;
  }
}