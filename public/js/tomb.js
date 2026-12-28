/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 · tomb.js —— 寻墓模式客户端（TombSystem）
 *  · 地下 B4「远古遗迹」里的 7 件圣物：模型 / 光圈 / 光柱 / 雷达标记
 *  · 按 F 拾取（1.5 秒 · 可见双手动作），抱着圣物移速略降；阵亡后圣物掉在原地（服务端裁决）
 *  · 把圣物送回 B4 祭坛（按 F · 1.1 秒）→ 己方 +1 件；先交 5 件的一方获胜
 *  · 状态全部由服务端广播 relic 消息驱动（reset / update）
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { TOMB } from './modes.js';

export class TombSystem {
  constructor({ scene, hud, sfx, player }) {
    this.scene = scene; this.hud = hud; this.sfx = sfx; this.player = player;
    this.active = false;
    this.netSend = null;
    this.myId = '';
    this.relics = new Map();      // id → { def, mesh, state, by, byName, team, x, y, z }
    this.score = { T: 0, CT: 0 };
    this.need = TOMB.need;
    this.carryingId = '';         // 我正抱着的圣物
    this.work = null;             // 拾取 / 交付进度：{ type:'pick'|'deposit', id, t, dur }
    this.depositMesh = null;
    this._t = 0; this._hudT = 0;
    this.hudEl = null;
    this._q = new Map();          // 临时存 待处理（未用）
  }

  init() {
    this.hudEl = document.getElementById('tomb-hud');
    this._buildDeposit();
  }

  _buildDeposit() {
    const d = TOMB.deposit;
    const g = new THREE.Group(); g.position.set(d.x, d.y, d.z);
    const gold = 0xffc23d;
    const ring = new THREE.Mesh(new THREE.RingGeometry(d.r - 0.5, d.r, 48), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.86; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(d.r - 0.55, 40), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.85; g.add(disc);
    // 四角光柱
    for (const [ox, oz] of [[-3.2, -3.2], [3.2, -3.2], [-3.2, 3.2], [3.2, 3.2]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 2.6, 8), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      b.position.set(ox, 2.1, oz); g.add(b);
    }
    g.visible = false; this.scene.add(g); this.depositMesh = g;
  }

  /* ───────────── 圣物模型 ───────────── */
  _makeRelicMesh(def) {
    const g = new THREE.Group();
    const item = new THREE.Group(); item.position.y = 0.95; g.add(item);
    const col = def.color != null ? def.color : 0xffc23d;
    const gold = new THREE.MeshStandardMaterial({ color: col, roughness: 0.26, metalness: 0.96, emissive: col, emissiveIntensity: 0.38 });
    const gold2 = new THREE.MeshStandardMaterial({ color: 0xffe39a, roughness: 0.22, metalness: 0.98, emissive: 0xffd27a, emissiveIntensity: 0.22 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c150e, roughness: 0.65, metalness: 0.35 });
    const glow = new THREE.MeshBasicMaterial({ color: col });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; item.add(m); return m; };
    switch (def.id) {
      case 'mask': {        // 黄金面具
        const f = add(new THREE.SphereGeometry(0.3, 20, 16), gold); f.scale.set(0.86, 1.12, 0.42);
        for (const sx of [-0.115, 0.115]) { const e = add(new THREE.BoxGeometry(0.1, 0.045, 0.04), dark, sx, 0.05, 0.115); e.rotation.z = sx > 0 ? -0.18 : 0.18; }
        add(new THREE.BoxGeometry(0.05, 0.14, 0.05), gold2, 0, -0.03, 0.13);
        add(new THREE.BoxGeometry(0.26, 0.035, 0.04), dark, 0, -0.15, 0.1);
        add(new THREE.TorusGeometry(0.285, 0.03, 8, 22), gold2, 0, 0.2, 0, Math.PI / 2);
        add(new THREE.ConeGeometry(0.06, 0.22, 6), gold2, 0, 0.36, 0);
        break;
      }
      case 'scepter': {     // 法老权杖
        add(new THREE.CylinderGeometry(0.035, 0.05, 1.35, 10), gold, 0, -0.1, 0);
        for (const y of [-0.68, -0.3, 0.1]) add(new THREE.TorusGeometry(0.055, 0.02, 8, 14), gold2, 0, y, 0, Math.PI / 2);
        add(new THREE.SphereGeometry(0.16, 16, 12), gold2, 0, 0.63, 0);
        add(new THREE.TorusGeometry(0.24, 0.035, 8, 24), gold, 0, 0.63, 0, Math.PI / 2.2);
        add(new THREE.ConeGeometry(0.09, 0.22, 8), gold, 0, 0.88, 0);
        break;
      }
      case 'chalice': {     // 亡灵圣杯
        add(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 20, 1, true), gold2, 0, 0.24, 0);
        add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20), dark, 0, 0.07, 0);
        add(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 12), gold, 0, -0.16, 0);
        add(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 20), gold, 0, -0.36, 0);
        add(new THREE.TorusGeometry(0.22, 0.025, 8, 24), gold, 0, 0.42, 0, Math.PI / 2);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(new THREE.SphereGeometry(0.035, 8, 8), glow, Math.cos(a) * 0.21, 0.24, Math.sin(a) * 0.21); }
        break;
      }
      case 'sunwheel': {    // 太阳金轮
        add(new THREE.TorusGeometry(0.42, 0.075, 12, 32), gold);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(new THREE.BoxGeometry(0.72, 0.045, 0.045), gold2, 0, 0, 0, 0, 0, a).position.set(0, 0, 0); const m = item.children[item.children.length - 1]; m.rotation.z = a; }
        add(new THREE.SphereGeometry(0.14, 16, 12), glow);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(new THREE.ConeGeometry(0.06, 0.2, 6), gold, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0, 0, 0, a - Math.PI / 2); }
        break;
      }
      case 'scarab': {      // 黑曜石圣甲虫
        const body = add(new THREE.SphereGeometry(0.24, 16, 12), dark); body.scale.set(1, 0.72, 1.35);
        add(new THREE.SphereGeometry(0.13, 12, 10), gold, 0, 0.06, -0.3);
        for (const sx of [-0.12, 0.12]) { add(new THREE.ConeGeometry(0.03, 0.2, 5), gold, sx, 0.12, -0.4, -0.5, 0, sx > 0 ? -0.4 : 0.4); }
        for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.26, 0.025, 0.03), gold, sx * 0.32, -0.08, -0.18 + i * 0.18, 0, 0, sx * 0.45);
        add(new THREE.BoxGeometry(0.02, 0.08, 0.56), glow, 0, 0.16, 0.02);
        break;
      }
      case 'crown': {       // 诅咒王冠
        add(new THREE.TorusGeometry(0.3, 0.055, 10, 30), gold, 0, -0.1, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(new THREE.ConeGeometry(0.075, 0.3, 6), gold2, Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3); add(new THREE.SphereGeometry(0.04, 8, 8), glow, Math.cos(a + 0.52) * 0.31, -0.02, Math.sin(a + 0.52) * 0.31); }
        break;
      }
      default: {            // 深渊之眼
        add(new THREE.SphereGeometry(0.27, 20, 16), new THREE.MeshStandardMaterial({ color: 0x2a1f4a, roughness: 0.2, metalness: 0.4, emissive: col, emissiveIntensity: 0.55 }));
        add(new THREE.SphereGeometry(0.11, 14, 12), dark, 0, 0, 0.2);
        add(new THREE.SphereGeometry(0.05, 10, 8), glow, 0, 0, 0.285);
        add(new THREE.TorusGeometry(0.3, 0.035, 8, 26), gold, 0, 0, 0);
        add(new THREE.TorusGeometry(0.38, 0.02, 8, 26), gold2, 0, 0, 0, 0.5, 0.3);
      }
    }
    // 地面光圈 + 光柱
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 3.2, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 1.65; g.add(beam);
    g.userData.item = item; g.userData.ring = ring; g.userData.beam = beam; g.userData.ph = Math.random() * 6;
    return g;
  }

  /* ───────────── 启停 / welcome / 联机 ───────────── */
  setActive(on) {
    this.active = !!on;
    if (this.depositMesh) this.depositMesh.visible = this.active;
    if (this.hudEl) this.hudEl.classList.toggle('on', this.active);
    if (!this.active) this.clearAll();
  }
  clearAll() {
    for (const r of this.relics.values()) if (r.mesh) { this.scene.remove(r.mesh); }
    this.relics.clear(); this.score = { T: 0, CT: 0 }; this.carryingId = ''; this.work = null;
    if (this.player && this.player.stopLootAnim) this.player.stopLootAnim();
    this._renderHud();
  }

  applyWelcome(tw) {
    this.clearAll();
    if (!tw) return;
    this.need = tw.need || TOMB.need;
    this.score = { T: (tw.score && tw.score.T) || 0, CT: (tw.score && tw.score.CT) || 0 };
    for (const r of tw.relics || []) this._spawnRelic(r);
    this._renderHud();
  }

  _def(id) { return TOMB.relics.find(r => r.id === id) || { id, name: id, color: 0xffc23d }; }

  _spawnRelic(r) {
    const def = this._def(r.id);
    const mesh = this._makeRelicMesh(def);
    mesh.position.set(r.x, r.y, r.z);
    this.scene.add(mesh);
    const rec = { id: r.id, def, mesh, state: r.state || 'idle', by: r.by || '', byName: r.byName || '', team: r.team || '', x: r.x, y: r.y, z: r.z };
    mesh.visible = rec.state === 'idle';
    this.relics.set(r.id, rec);
    if (rec.state === 'carried' && r.by === this.myId) this.carryingId = r.id;
  }

  onNet(msg) {
    if (!msg || !msg.act) return;
    if (msg.act === 'reset') {
      for (const r of this.relics.values()) if (r.mesh) this.scene.remove(r.mesh);
      this.relics.clear(); this.carryingId = ''; this.work = null;
      this.score = { T: (msg.score && msg.score.T) || 0, CT: (msg.score && msg.score.CT) || 0 };
      this.need = msg.need || TOMB.need;
      for (const r of msg.list || []) this._spawnRelic(r);
      this._renderHud(); return;
    }
    if (msg.act !== 'update') return;
    const rec = this.relics.get(msg.id); if (!rec) return;
    const mine = this.player && this.player.team;
    if (msg.state === 'idle') {
      rec.state = 'idle'; rec.by = ''; rec.byName = ''; rec.team = '';
      if (msg.x != null) { rec.x = msg.x; rec.y = msg.y; rec.z = msg.z; }
      if (rec.mesh) { rec.mesh.position.set(rec.x, rec.y, rec.z); rec.mesh.visible = true; }
      if (this.carryingId === rec.id) {
        this.carryingId = ''; this.work = null;
        if (this.player && this.player.stopLootAnim) this.player.stopLootAnim();
        this.hud && this.hud.notify(`圣物「${rec.def.name}」掉落在了原地！`, 'warn');
      }
      if (msg.dropped && msg.byName !== (this.player && this.player.name)) this.hud && this.hud.notify(`圣物「${rec.def.name}」从 ${msg.byName || '对手'} 身上掉落了`, 'info');
      this.sfx && this.sfx.spatial && this.sfx.spatial('land', rec.x, rec.y + 1, rec.z, { vol: 0.5, maxDist: 40 });
    } else if (msg.state === 'carried') {
      rec.state = 'carried'; rec.by = msg.by || ''; rec.byName = msg.byName || ''; rec.team = msg.team || '';
      if (rec.mesh) rec.mesh.visible = false;
      if (msg.by === this.myId) {
        this.carryingId = rec.id;
        this.hud && this.hud.notify(`你抱起了圣物「${rec.def.name}」—— 送回祭坛交付！`, 'kill');
        this.sfx && this.sfx.play && this.sfx.play('pickup', { vol: 0.8 });
      } else {
        if (this.work && this.work.id === rec.id) { this.work = null; if (this.player && this.player.stopLootAnim) this.player.stopLootAnim(); }
        this.hud && this.hud.notify(`${rec.byName || '对手'} 拿走了圣物「${rec.def.name}」`, 'info');
      }
    } else if (msg.state === 'done') {
      rec.state = 'done'; rec.by = ''; rec.byName = ''; rec.team = msg.team || '';
      if (rec.mesh) { this.scene.remove(rec.mesh); rec.mesh = null; }
      if (msg.score) this.score = { T: msg.score.T | 0, CT: msg.score.CT | 0 };
      if (msg.need) this.need = msg.need;
      if (this.carryingId === rec.id) {
        this.carryingId = ''; this.work = null;
        if (this.player && this.player.stopLootAnim) this.player.stopLootAnim();
      }
      if (msg.by === this.myId) {
        this.hud && this.hud.notify(`🏺 你交付了圣物「${rec.def.name}」！${msg.team === mine ? '我方' : '对方'} ${this.score[msg.team]}/${this.need}`, 'kill');
        this.sfx && this.sfx.play && this.sfx.play('buy', { vol: 0.9 });
        // 交付奖励金币（客户端本地加钱？金钱由服务端权威：不在这里加，只提示）
      } else {
        this.hud && this.hud.notify(`${rec.byName || '对手'} 把圣物「${rec.def.name}」供奉上了祭坛`, 'info');
      }
    }
    this._renderHud();
  }

  /* ───────────── 交互 ───────────── */
  _nearRelic() {
    const p = this.player; if (!p || !p.alive) return null;
    let best = null, bd = TOMB.pickupR;
    for (const r of this.relics.values()) {
      if (r.state !== 'idle') continue;
      const d = Math.hypot(p.pos.x - r.x, p.pos.z - r.z);
      if (d < bd && Math.abs(p.pos.y - r.y) < 3) { bd = d; best = r; }
    }
    return best;
  }
  _nearDeposit() {
    const p = this.player; if (!p || !p.alive) return false;
    const d = TOMB.deposit;
    return Math.hypot(p.pos.x - d.x, p.pos.z - d.z) <= d.r && Math.abs(p.pos.y - d.y) < 3.5;
  }

  prompt() {
    if (!this.active || !this.player || !this.player.alive) return '';
    if (this.work) return '';
    if (this.carryingId) {
      const r = this.relics.get(this.carryingId);
      if (this._nearDeposit()) return `按 F 把圣物「${r ? r.def.name : ''}」供奉上祭坛（${TOMB.depositT.toFixed(1)} 秒）`;
      return `抱着圣物「${r ? r.def.name : ''}」—— 送回 B4 远古遗迹中央的祭坛（雷达金色 ◎）`;
    }
    const nr = this._nearRelic();
    if (nr) return `按 F 拾取圣物「${nr.def.name}」（${TOMB.pickT.toFixed(1)} 秒 · 途中可能被抢）`;
    return '';
  }

  // F 键：返回 true 表示已处理（阻止后续交互）
  interact() {
    if (!this.active || !this.player || !this.player.alive) return false;
    if (this.work) return true;                       // 进行中 → 忽略（不打断）
    if (this.carryingId) {
      if (!this._nearDeposit()) return false;
      const r = this.relics.get(this.carryingId);
      this.work = { type: 'deposit', id: this.carryingId, t: 0, dur: TOMB.depositT };
      if (this.player.startLootAnim) this.player.startLootAnim('grab', TOMB.depositT + 0.1, (r && r.def.color) || 0xffc23d);
      this.sfx && this.sfx.play && this.sfx.play('click', { vol: 0.7 });
      return true;
    }
    const nr = this._nearRelic();
    if (!nr) return false;
    // 进度走完（update）再真正向服务端发起拾取，期间走远 / 死亡都会中断
    this.work = { type: 'pick', id: nr.id, t: 0, dur: TOMB.pickT };
    if (this.player.startLootAnim) this.player.startLootAnim('grab', TOMB.pickT + 0.1, nr.def.color);
    this.sfx && this.sfx.play && this.sfx.play('click', { vol: 0.7 });
    return true;
  }

  update(dt) {
    if (!this.active) return;
    this._t += dt;
    // 圣物动画：旋转 + 上下浮动 + 光柱/光圈脉动；被携带时跟随持有者
    for (const r of this.relics.values()) {
      if (!r.mesh) continue;
      const ph = r.mesh.userData.ph || 0;
      if (r.state === 'idle') {
        r.mesh.userData.item.rotation.y += dt * 0.9;
        r.mesh.userData.item.position.y = 0.95 + Math.sin(this._t * 1.8 + ph) * 0.08;
        r.mesh.userData.ring.material.opacity = 0.55 + 0.3 * Math.sin(this._t * 3.2 + ph);
        r.mesh.userData.beam.material.opacity = 0.10 + 0.08 * (0.5 + 0.5 * Math.sin(this._t * 2.4 + ph));
      }
    }
    // 交互进度
    if (this.work) {
      const w = this.work; w.t += dt;
      const p = this.player;
      // 走远 / 死亡 → 中断
      if (!p.alive || (w.type === 'pick' && (() => { const r = this.relics.get(w.id); return !r || r.state !== 'idle' || Math.hypot(p.pos.x - r.x, p.pos.z - r.z) > TOMB.pickupR + 1.2; })())) {
        this.work = null; if (p.stopLootAnim) p.stopLootAnim(); return;
      }
      if (w.type === 'deposit' && (!this.carryingId || !this._nearDeposit())) { this.work = null; if (p.stopLootAnim) p.stopLootAnim(); return; }
      if (w.t >= w.dur) {
        const ww = w; this.work = null;
        if (this.netSend) this.netSend({ t: 'relic', act: ww.type === 'deposit' ? 'deposit' : 'pick', id: ww.id });
      }
    }
    this._hudT -= dt;
    if (this._hudT <= 0) { this._hudT = 0.25; this._renderHud(); }
  }

  _renderHud() {
    if (!this.hudEl || !this.active) return;
    const me = (this.player && this.player.team) || 'T';
    const lim = (team) => `${this.score[team] | 0}/${this.need}`;
    let carry = '';
    if (this.carryingId) {
      const r = this.relics.get(this.carryingId);
      carry = `<div class="tmb-carry">🏺 携带中：<b>${r ? r.def.name : ''}</b> —— 送到 B4 祭坛交付（你被击倒会掉落）</div>`;
    } else {
      let idle = 0, carried = 0;
      for (const r of this.relics.values()) { if (r.state === 'idle') idle++; else if (r.state === 'carried') carried++; }
      carry = `<div class="tmb-sub">遗迹中剩余圣物 ${idle} 件${carried ? ` · 被持有 ${carried} 件` : ''} · 先交 ${this.need} 件的一方获胜</div>`;
    }
    this.hudEl.innerHTML = `<div class="tmb-title">⚰ 寻墓模式 · 远古遗迹</div>
      <div class="tmb-score">
        <span class="${me === 'T' ? 'me' : ''}" style="color:#ff8a4c">T 队 圣物 <b>${lim('T')}</b></span>
        <span class="${me === 'CT' ? 'me' : ''}" style="color:#3ee6ff">CT 队 圣物 <b>${lim('CT')}</b></span>
      </div>${carry}`;
  }
}