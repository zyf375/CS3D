/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 / v3.0 · trench.js —— 阵地战客户端（TrenchSystem）
 *  · 绘制双方阵地光圈（T 橙色 / CT 青色，半径 27m）
 *  · 指挥所 / 10 种工事（铁丝网 / HESCO / 钢铁路障 / 龙牙 / 碉堡 / 哨卡 / 哨塔 / 雷达站 / 弹药补给箱 / 急救站）/ 野战商店 / 前线复活点：
 *    全部由服务端 tb 记录驱动，本端负责建模、碰撞、HP 显示与动效（探照灯旋转 / 雷达旋转 / 信标闪烁 / 光柱 / 旗帜）
 *  · 阵地工事受击 → 伤害批量上送服务端（tbHit），服务端权威 HP 广播 tb hit / tb destroy / 判负
 *  · v3.0 工事玩法：弹药补给箱 3.5m 内自动补满备弹（8s 冷却）· 野战急救站 4.5m 内每 1s 回 4 HP · 战场雷达站 60m 内敌方在雷达上显形（hud.js）
 *  · 建造：BuildSystem 在阵地模式提供 16 项蓝图（4 材料掩体 + 10 金币工事 + 商店 + 复活点）
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { TRENCH } from './modes.js';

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
    this.netSend = null;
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

  init() { this._buildZones(); this.hudEl = document.getElementById('trench-hud'); }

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
    if (this.hudEl) this.hudEl.classList.toggle('on', this.active);
    if (!this.active) { this.clearAll(); }
  }

  clearAll() {
    for (const id of [...this.tb.keys()]) if (this.destruct) this.destruct.removeStructure(id);
    this.tb.clear(); this.anims.length = 0; this.pending.clear();
    this._renderHud();
  }

  playerTeam() { return (this.player && this.player.team) || this.myTeam; }

  /* ───────────── welcome / 联机消息 ───────────── */
  applyWelcome(tw) {
    this.clearAll();
    for (const rec of (tw && tw.list) || []) this._addRec(rec, true);
    this._renderHud();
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
    html += `<div class="tb-tip">V 修筑工事（己方光圈内 · 16 种蓝图 · [ ] 换工事 · 自动对齐网格） · V 建造模式里对准己方工事按 <b>F</b> 拆除（返还 50% 资金）· B 购物 · 拆掉敌方指挥所获胜</div>`;
    this.hudEl.innerHTML = html;
  }
}