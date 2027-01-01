// ═══════════════════════════════════════════════════════════
// v4.15：警察局 · 警员跟班派遣系统（Police Dispatch — 警察局派出警察作为跟班帮助你）
//   · 山脊新城警察局东门外新增「警察局派遣亭」：蓝白警务亭 + 发光招牌「警察局 · 警员派遣」+ 派遣终端 + 蓝色光柱 + 地面光环，
//     亭旁常驻「值班警长 周建国」（真实警员模型，玩家靠近会转头看向你）
//   · 走到派遣亭 3.9m 内按 F 打开「警察局 · 警员派遣」面板：
//       - 派遣 1 名巡警跟班 / 派遣 2 名巡警跟班（搭档，上限 2 名，免费）
//       - 召回全部跟班（返回警局，可重新申请）
//     规则：只对守法者开放 —— 通缉 ≥ ★1 时警局拒绝派遣；已在身边的跟班会说一句后停止跟随并离开。
//   · 跟班 = 持枪巡警（真实警员模型 + 蓝色名牌）：跟随玩家（左右侧后方落位 · 掉队 42m 自动跟上）、
//     自动向 34m 内敌对的 T 组织据点守卫开火（玩家 CT 阵营突袭据点时最有用；枪口焰 + 枪声 + 曳光弹 + 真实伤害），
//     也会被 T 守卫当成目标射击（守卫会优先打最近的威胁）；阵亡后 4.5s 殉职回收，回派遣亭可再申请。
//   · 右上角 HUD 小卡（#copbuddy-hud）：跟班 n/2 · 姓名 · 击毙 / 殉职 / 已派遣
// 接口：main.js → G.copbuddy = new CopBuddySystem({...});  init() / stop() / update(dt,t) / tryUse() / promptText() / dispatch(n) / recallAll()
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';
import { WEAPON_IDS } from './weapons.js';

const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif';
const TAU = Math.PI * 2;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export const MAX_BUDDIES = 2;
const USE_RADIUS = 3.9;          // 派遣亭交互半径
const FOLLOW_NEAR = 4.6;         // 跟班贴近到 4.6m 内即停步
const FOLLOW_CATCH = 42;         // 掉队超过 42m 直接补位
const FIGHT_RANGE = 34;          // 跟班自动交战半径
const SGT_NAME = '值班警长 周建国';
const NAMES = ['巡警 07', '巡警 12', '巡警 23', '巡警 31', '警员 05', '警员 18', '巡警 44', '警员 26', '巡警 53', '警员 09'];

export class CopBuddySystem {
  constructor(opts) {
    this.scene = opts.scene; this.map = opts.map; this.physics = opts.physics || null;
    this.player = opts.player; this.remote = opts.remote; this.police = opts.police || null;
    this.terror = opts.terror || null; this.hud = opts.hud; this.sfx = opts.sfx; this.effects = opts.effects || null;
    this.isBusy = opts.isBusy || (() => false);
    this.onClose = null;
    this.enabled = false; this.isOpen = false; this.t = 0;
    this.group = new THREE.Group(); this.group.name = 'policeDispatch'; this.scene.add(this.group);
    // 派遣亭默认在山脊新城警察局（x -190..-138, z -66..-20，东门 x=-138, z=-43）东门外
    this.station = { x: -132.8, z: -43, y: 0, yaw: Math.PI / 2, door: { x: -138, z: -43 } };
    this.followers = []; this.sgt = null; this._refs = null;
    this.stats = { dispatched: 0, kills: 0, deaths: 0, shots: 0, recalls: 0 };
    this._seq = 0; this._nameSeq = 0; this._hudAcc = 0;
    this._buildDom();
    // 捕获阶段：面板打开时 ESC / F / E 关闭；屏蔽其他游戏按键
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !this.isOpen) return;
      if (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
      if (['KeyB', 'KeyI', 'KeyH', 'KeyZ', 'KeyX', 'KeyG', 'KeyT', 'KeyC', 'KeyR', 'KeyK', 'KeyV'].includes(e.code)) e.stopPropagation();
    }, true);
  }

  /* ═══════════════════════ 生命周期 ═══════════════════════ */
  init() {
    this._clearEntities();
    this.enabled = true; this.isOpen = false;
    this.stats = { dispatched: 0, kills: 0, deaths: 0, shots: 0, recalls: 0 };
    this._seq = 0; this._nameSeq = 0; this._hudAcc = 0;
    this._findStation();
    this._buildBooth();
    this._spawnSergeant();
    if (this.el.root) this.el.root.classList.add('hidden');
    this._renderHud();
    if (this.hud && this.hud.notify) this.hud.notify('👮 山脊新城警察局开通「警员跟班」派遣：到警察局东门外派遣亭按 F 申请（守法 · 0 通缉）', 'info');
  }

  stop() {
    this.enabled = false; this.close();
    this._clearEntities();
    if (this.elHud) this.elHud.classList.add('hidden');
  }

  _clearEntities() {
    for (const f of this.followers) { try { this.remote.remove(f.id); } catch (e) {} }
    this.followers = [];
    if (this.sgt && this.sgt.r) { try { this.remote.remove(this.sgt.r.id); } catch (e) {} }
    this.sgt = null;
    while (this.group.children.length) {
      const c = this.group.children.pop();
      try { this.group.remove(c); } catch (e) {}
      if (c.traverse) c.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    this._refs = null;
  }

  /* ═══════════════════════ 选址（警察局东门外空地） ═══════════════════════ */
  _findStation() {
    const d = { x: -138, z: -43 };
    const cands = [];
    for (const dx of [5.2, 4.4, 6.0, 6.8, 3.8, 7.6, 8.4, 9.2]) for (const dz of [0, -2.5, 2.5, -5, 5, -7.5, 7.5]) cands.push([dx, dz]);
    let best = null;
    for (const [dx, dz] of cands) {
      const x = d.x + dx, z = d.z + dz;
      if (this.map.inIsland && !this.map.inIsland(x, z, 6)) continue;
      const pos = { x, y: 0, z };
      if (this.map.collideXZ) this.map.collideXZ(pos, 0.6, 1.9, 0.35);
      if (Math.hypot(pos.x - x, pos.z - z) > 0.08) continue;          // 有障碍
      let fy = 0; if (this.map.floorHeight) { const f = this.map.floorHeight(x, z, 0.5, 0.6); if (f > -999) fy = f; }
      if (Math.abs(fy) > 0.7) continue;                                 // 必须在室外地面
      // 额外：亭子四角 / 正前 2m 也要空
      let ok = true;
      for (const [ox, oz] of [[-2.0, -1.6], [2.0, -1.6], [-2.0, 1.6], [2.0, 1.6], [2.6, 0], [0, 2.6]]) {
        const q = { x: x + ox, y: 0, z: z + oz };
        if (this.map.collideXZ) this.map.collideXZ(q, 0.3, 1.8, 0.3);
        if (Math.hypot(q.x - (x + ox), q.z - (z + oz)) > 0.6) { ok = false; break; }
      }
      if (!ok) continue;
      best = { x, z, y: fy, yaw: Math.PI / 2, door: d }; break;
    }
    this.station = best || { x: -132.8, z: -43, y: 0, yaw: Math.PI / 2, door: d };
    this.group.position.set(this.station.x, this.station.y, this.station.z);
    this.group.rotation.y = this.station.yaw;
  }

  _loc(cx, cz, yaw, lx, lz) { const c = Math.cos(yaw), s = Math.sin(yaw); return [cx + lx * c + lz * s, cz - lx * s + lz * c]; }

  /* ═══════════════════════ 派遣亭建模（蓝白警务亭 + 发光招牌 + 终端 + 光柱） ═══════════════════════ */
  _signTex() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#0d3f86'); grd.addColorStop(0.55, '#0f55ac'); grd.addColorStop(1, '#082a5c');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 256);
    // 白色外框 + 内细线
    g.strokeStyle = '#eaf4ff'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 236);
    g.strokeStyle = 'rgba(160,215,255,.55)'; g.lineWidth = 3; g.strokeRect(26, 26, 972, 204);
    // 左：警徽（盾牌 + 五角星）
    g.save(); g.translate(112, 128);
    g.fillStyle = '#ffd45e'; g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill();
    g.fillStyle = '#0f55ac'; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fill();
    g.fillStyle = '#ffd45e'; g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 17 : 40, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill(); g.restore();
    // 文字
    g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
    g.font = '900 88px ' + FONT; g.fillText('警察局 · 警员派遣', 196, 100);
    g.fillStyle = '#a9d2ff'; g.font = '700 36px ' + FONT; g.fillText('POLICE DISPATCH · DIAL 110 · 24H', 204, 190);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  _screenTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#061a2e'; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = '#3ee6ff'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 152);
    g.fillStyle = '#3ee6ff'; g.font = '900 30px ' + FONT; g.textBaseline = 'middle'; g.fillText('警员派遣', 20, 40);
    g.fillStyle = '#c8f3ff'; g.font = '700 20px ' + FONT; g.fillText('DISPATCH TERMINAL', 20, 76);
    g.fillStyle = '#7dffb0'; g.font = '700 24px ' + FONT; g.fillText('● 系统在线 · 24H', 20, 120);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  _floorTex() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160;
    const g = c.getContext('2d'); g.clearRect(0, 0, 512, 160);
    g.fillStyle = 'rgba(234,244,255,.92)'; g.font = '900 84px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('POLICE 110', 256, 84);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  _buildBooth() {
    const g = new THREE.Group(); g.name = 'dispatchBooth';
    const M = (col, em = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 0.85, roughness: 0.62, metalness: 0.3, ...extra });
    const mBody = M(0x223a5c), mWhite = M(0xe8f0fa, 0, { roughness: 0.5 }), mTrim = M(0x2f9bff, 0x1a6fd6), mDark = M(0x1a2a40), mSteel = M(0x9fb4c8, 0, { metalness: 0.65, roughness: 0.35 });
    const add = (geo, mat, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    // 台基 + 台阶
    add(new THREE.BoxGeometry(4.6, 0.16, 3.1), mDark, 0, 0.08, 0);
    add(new THREE.BoxGeometry(5.0, 0.08, 3.5), M(0x31465e), 0, 0.04, 0);
    add(new THREE.BoxGeometry(2.6, 0.08, 0.5), mSteel, 0, 0.04, 1.95);
    // 背板 / 墙裙
    add(new THREE.BoxGeometry(3.7, 2.55, 0.24), mBody, 0, 1.43, -0.62);
    add(new THREE.BoxGeometry(3.72, 0.2, 0.28), mWhite, 0, 2.36, -0.62);
    add(new THREE.BoxGeometry(3.72, 0.14, 0.28), mTrim, 0, 1.02, -0.62);
    // 玻璃窗（背板中部）
    add(new THREE.BoxGeometry(2.5, 0.78, 0.06), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.4, roughness: 0.15, metalness: 0.4, emissive: 0x2a6f9c, emissiveIntensity: 0.45 }), 0.2, 1.78, -0.48);
    // 侧柱（蓝白）
    for (const sx of [-1.78, 1.78]) {
      add(new THREE.BoxGeometry(0.28, 2.7, 0.28), mWhite, sx, 1.45, -0.5);
      add(new THREE.BoxGeometry(0.3, 0.5, 0.3), mTrim, sx, 2.5, -0.5);
      add(new THREE.BoxGeometry(0.3, 0.24, 0.3), mTrim, sx, 0.22, -0.5);
    }
    // 顶棚
    add(new THREE.BoxGeometry(4.1, 0.22, 2.2), mDark, 0, 2.95, -0.25);
    add(new THREE.BoxGeometry(4.16, 0.09, 2.26), mTrim, 0, 2.82, -0.25);
    add(new THREE.BoxGeometry(3.4, 0.06, 1.5), M(0xbfe3ff, 0x6fc3ff, { emissiveIntensity: 0.9 }), 0, 2.81, -0.25);
    // 招牌：顶棚上方（正面 +Z 朝东 → 面向从东边走过来的人）
    const signTex = this._signTex();
    const mSide = M(0x0b2a55), mSign = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.95, roughness: 0.4, metalness: 0.1 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.98, 0.16), [mSide, mSide, mSide, mSide, mSign, mSide]);
    sign.position.set(0, 3.55, -0.15); g.add(sign);
    // 招牌两侧小灯柱
    for (const sx of [-1.86, 1.86]) add(new THREE.BoxGeometry(0.12, 1.02, 0.2), mTrim, sx, 3.55, -0.15);
    // 顶灯（蓝 / 暖白闪烁）
    const beacons = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: i === 1 ? 0xffe2a8 : 0x49a8ff, emissive: i === 1 ? 0xffb347 : 0x2f9bff, emissiveIntensity: 1.6, roughness: 0.3 });
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mat); b.position.set(-0.9 + i * 0.9, 4.16, -0.15); g.add(b); beacons.push(b);
      add(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10), mSteel, -0.9 + i * 0.9, 4.06, -0.15);
    }
    // 蓝色光柱信标
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x3ea2ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.15, 17, 16, 1, true), beamMat); beam.position.set(0, 12.2, -0.15); g.add(beam);
    // 地面光环
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.42, 48), new THREE.MeshBasicMaterial({ color: 0x4db4ff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; g.add(ring);
    // 柜台 + 终端屏（亭内）
    add(new THREE.BoxGeometry(2.3, 0.98, 0.62), mBody, 0.42, 0.62, 0.28);
    add(new THREE.BoxGeometry(2.4, 0.08, 0.72), mWhite, 0.42, 1.14, 0.28);
    add(new THREE.BoxGeometry(2.3, 0.1, 0.04), mTrim, 0.42, 0.5, 0.6);
    const screenTex = this._screenTex();
    const scrM = new THREE.MeshStandardMaterial({ map: screenTex, emissiveMap: screenTex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3 });
    const scr = add(new THREE.BoxGeometry(1.0, 0.6, 0.07), [mDark, mDark, mDark, mDark, scrM, mDark], 0.72, 1.5, 0.02, 0, 0); scr.rotation.x = -0.32;
    // 柜台上的呼叫器（红按钮）与文件叠
    add(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 14), M(0xff5a5a, 0xd03030), -0.28, 1.22, 0.3);
    add(new THREE.BoxGeometry(0.34, 0.07, 0.26), mWhite, -0.72, 1.21, 0.3, 0.25);
    add(new THREE.BoxGeometry(0.36, 0.05, 0.28), M(0xd7e3f0), -0.72, 1.27, 0.3, -0.12);
    // 前护栏柱（2 根）+ 蓝白反光条
    for (const sx of [-1.95, 1.95]) {
      add(new THREE.CylinderGeometry(0.09, 0.11, 0.95, 12), mWhite, sx, 0.56, 1.0);
      add(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 12), mTrim, sx, 0.86, 1.0);
      add(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 12), mTrim, sx, 0.42, 1.0);
    }
    // 地面「POLICE 110」字样（台基上）
    const floorMat = new THREE.MeshBasicMaterial({ map: this._floorTex(), transparent: true, depthWrite: false, opacity: 0.92 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.72), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.175, 1.1); g.add(fl);
    this.group.add(g);
    this._refs = { booth: g, ring, beam, beacons, screenMat: scrM, signMat: mSign };
  }

  _spawnSergeant() {
    const s = this.station;
    const [sx, sz] = this._loc(s.x, s.z, s.yaw, 2.95, 0.55);
    const r = this.remote.upsert('pd113_sgt', { name: SGT_NAME, team: 'CT', cop: true, npc: false });
    r.fixed = true; r.cop = true; r.npc = false; r.dummyHome = null; r.npcData = null;
    r.x = sx; r.z = sz; r.y = s.y; r.yaw = s.yaw + Math.PI; r.alive = true; r.hp = 100; r.armor = 60; r.helmet = true; r.flags = 0;
    r.weapon = Math.max(0, WEAPON_IDS.indexOf('glock'));
    if (r.gun) r.gun.visible = true;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw; r.group.visible = true;
    if (r.tag) r.tag.visible = true;
    this.sgt = { r, baseYaw: r.yaw };
    return this.sgt;
  }

  /* ═══════════════════════ 派遣 / 召回 ═══════════════════════ */
  wantedLevel() { return this.police && this.police.enabled ? (this.police.wanted | 0) : 0; }

  aliveRs() { return this.followers.filter((f) => f.r && f.r.alive).map((f) => f.r); }

  _freeNear(cx, cz, r0, r1, idx = 0) {
    const base = (idx % 2 ? 1 : -1) * 0.9;
    for (let k = 0; k < 24; k++) {
      const a = Math.atan2(-0, -1) + base + Math.random() * 1.4 - 0.7;
      const d = r0 + Math.random() * Math.max(0.1, r1 - r0);
      const x = cx + Math.sin(a) * d * (k < 12 ? 1 : -1), z = cz + Math.cos(a) * d;
      if (this.map.inIsland && !this.map.inIsland(x, z, 3)) continue;
      const pos = { x, y: 0, z };
      if (this.map.collideXZ) this.map.collideXZ(pos, 0.36, 1.75, 0.4);
      if (Math.hypot(pos.x - x, pos.z - z) < 0.5) return [pos.x, pos.z];
    }
    return [cx + 1.6 + idx * 0.9, cz + 1.2];
  }

  _spawnFollower(idx = this.followers.length) {
    const p = this.player;
    const [fx, fz] = this._freeNear(p.pos.x, p.pos.z, 2.2, 4.0, idx);
    const id = 'pd113_buddy_' + (++this._seq);
    const name = NAMES[this._nameSeq++ % NAMES.length];
    const r = this.remote.upsert(id, { name, team: 'CT', cop: true, npc: false });
    r.fixed = true; r.cop = true; r.npc = false; r.dummyHome = null; r.npcData = null;
    r.x = fx; r.z = fz; r.y = p.pos.y; r.yaw = p.yaw || 0; r.alive = true; r.hp = 100; r.armor = 50; r.helmet = true; r.flags = 0;
    r.weapon = Math.max(0, WEAPON_IDS.indexOf('glock'));
    if (r.gun) r.gun.visible = true;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw; r.group.visible = true;
    if (r.tag) r.tag.visible = true;
    const f = { id, r, name, state: 'follow', fireT: 0.5 + Math.random() * 0.5, strafe: 1, strafeT: 0, stuck: 0, avoid: 0, avoidT: 0, target: null, deadT: 0, leaveT: 0, phase: Math.random() * TAU };
    this.followers.push(f);
    this.stats.dispatched++;
    return f;
  }

  // 派遣 n 名（1 / 2）：补到 n 名，最多 MAX_BUDDIES 名
  dispatch(n = 1) {
    if (!this.enabled) return { ok: false, why: '警察局派遣系统未启用' };
    const p = this.player;
    if (!p || !p.alive) return { ok: false, why: '你已阵亡，无法申请派遣' };
    const wanted = this.wantedLevel();
    if (wanted > 0) return { ok: false, why: `你正被通缉（★${wanted}），警局拒绝派遣 —— 先甩掉通缉再来` };
    const want = Math.max(1, Math.min(MAX_BUDDIES, n | 0 || 1));
    if (this.followers.length >= want) {
      if (want >= MAX_BUDDIES) return { ok: false, why: `跟班已满（${MAX_BUDDIES} 名）—— 先在面板「召回全部跟班」` };
      return { ok: false, why: '已有 1 名警员跟班 —— 可再申请 1 名组成搭档' };
    }
    let made = 0;
    while (this.followers.length < want) { this._spawnFollower(this.followers.length); made++; }
    if (this.hud && this.hud.notify) this.hud.notify(`👮 警察局派出 ${made} 名警员跟班（共 ${this.followers.length}/${MAX_BUDDIES} 名）· 跟随你行动`, 'info');
    if (this.sfx) this.sfx.play('pickup', { vol: 0.6 });
    this._renderHud(); if (this.isOpen) this.render();
    return { ok: true, spawned: made, total: this.followers.length };
  }

  // v4.23：CT 城内警力支援（任意地点按 J 呼叫）—— 45 秒冷却，一次把跟班补满到 4 名（2 名常规 + 2 名支援）
  ctBackup() {
    if (!this.enabled) return { ok: false, why: '警务系统未启用' };
    const p = this.player; if (!p || !p.alive) return { ok: false, why: '你已阵亡，无法呼叫警力支援' };
    if ((p.team || 'T') !== 'CT') { this.hud.notify('🚔 仅 CT 阵营可呼叫城内警力支援（T 按 K 是组织支援）', 'warn'); return { ok: false, why: '仅 CT 阵营' }; }
    if ((this._ctCd || 0) > 0) { this.hud.notify(`🚔 警力支援冷却中（${Math.ceil(this._ctCd)} 秒）`, 'warn'); return { ok: false, why: '冷却中' }; }
    const max = 4;   // CT 支援上限：4 名（2 常规 + 2 支援）
    let made = 0;
    while (this.followers.length < max && made < 2) { this._spawnFollower(this.followers.length); made++; }   // 每次 2 名，最多累计 4 名
    this._ctCd = 45; this._ctCdMax = 45;
    if (made === 0) { this.hud.notify(`🚔 警员跟班已满（${this.followers.length}/${max} 名）`, 'info'); return { ok: true, spawned: 0, total: this.followers.length, cd: this._ctCd }; }
    this.hud.notify(`🚔 城内警力支援：警察局已派出 ${made} 名巡警赶来支援（共 ${this.followers.length}/${max} 名 · 自动向 T 据点守卫 / 暴徒开火 · 45 秒后再可呼叫）`, 'info');
    if (this.sfx) this.sfx.play('pickup', { vol: 0.65 });
    this._renderHud(); if (this.isOpen) this.render();
    return { ok: true, spawned: made, total: this.followers.length, cd: this._ctCd };
  }

  recallAll(silent = false) {
    const n = this.followers.length;
    if (!n) return 0;
    for (const f of this.followers) { try { this.remote.remove(f.id); } catch (e) {} }
    this.followers = []; this.stats.recalls += n;
    if (!silent) {
      if (this.hud && this.hud.notify) this.hud.notify(`👮 已召回 ${n} 名警员跟班返回警察局`, 'info');
      if (this.sfx) this.sfx.play('click', { vol: 0.6 });
    }
    this._renderHud(); if (this.isOpen) this.render();
    return n;
  }

  /* ═══════════════════════ 交互 ═══════════════════════ */
  _nearStation() {
    const p = this.player; if (!p) return 99;
    return Math.hypot(p.pos.x - this.station.x, p.pos.z - this.station.z);
  }

  promptText() {
    if (!this.enabled) return '';
    const p = this.player; if (!p || !p.alive) return '';
    if (this._nearStation() > USE_RADIUS) return '';
    const wanted = this.wantedLevel();
    if (wanted > 0) return `👮 警察局 · 你正被通缉（★${wanted}）→ 无法申请警员跟班（甩掉通缉后再来）`;
    const n = this.followers.length;
    if (n >= MAX_BUDDIES) return `👮 警察局派遣亭 · 已有 ${n}/${MAX_BUDDIES} 名警员跟班（F 查看 / 召回）`;
    if (n === 0) return '👮 警察局 · 申请警员跟班（F）';
    return `👮 警察局派遣亭 · 已有 ${n} 名跟班（F 再派 1 名 / 召回）`;
  }

  tryUse() {
    if (!this.enabled || this.isOpen) return false;
    if (!this.promptText()) return false;
    this.open(); return true;
  }

  open() {
    if (this.isOpen || !this.enabled) return false;
    this.isOpen = true;
    if (this.hud && this.hud.closeBuy) this.hud.closeBuy();
    this.el.root.classList.remove('hidden');
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    if (this.sfx) this.sfx.play('click', { vol: 0.6 });
    this.render();
    return true;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.root.classList.add('hidden');
    if (this.sfx) this.sfx.play('click', { vol: 0.45 });
    if (this.onClose) this.onClose();
  }

  /* ═══════════════════════ DOM：HUD + 派遣面板 ═══════════════════════ */
  _buildDom() {
    const host = document.getElementById('hud') || document.body;
    const hud = document.createElement('div'); hud.id = 'copbuddy-hud'; hud.className = 'hidden';
    hud.innerHTML = `
      <div class="cbh-head"><span class="cbh-ico">👮</span><span class="cbh-title">警员跟班</span><em id="cbh-cnt">0 / 2</em></div>
      <div class="cbh-row"><i class="cbh-dot"></i><b id="cbh-names">—</b></div>
      <div class="cbh-row cbh-sub"><span>🎯 击毙 <b id="cbh-kills">0</b></span><span>🛡 殉职 <b id="cbh-deaths">0</b></span><span>📡 已派 <b id="cbh-disp">0</b></span></div>`;
    host.appendChild(hud);
    this.elHud = hud;
    this.hudRefs = { cnt: hud.querySelector('#cbh-cnt'), names: hud.querySelector('#cbh-names'), kills: hud.querySelector('#cbh-kills'), deaths: hud.querySelector('#cbh-deaths'), disp: hud.querySelector('#cbh-disp') };

    const el = document.createElement('div'); el.id = 'copbuddy-panel'; el.className = 'hidden';
    el.innerHTML = `
      <div class="cb-head">
        <div class="cb-who"><span class="cb-ico">👮</span><div><b>警察局 · 警员派遣</b><em>RIDGEPOINT POLICE DEPT · DIAL 110</em></div></div>
        <div class="cb-chips">
          <span class="cb-chip" id="cb-wanted">★ 0 通缉 · 守法市民</span>
          <span class="cb-chip" id="cb-cnt">跟班 0 / 2</span>
          <span class="cb-chip" id="cb-cred">🎯 击毙 0</span>
        </div>
        <button type="button" id="cb-close" title="关闭（ESC / F）">✕ ESC</button>
      </div>
      <div class="cb-note" id="cb-note"></div>
      <div class="cb-opts" id="cb-opts">
        <button type="button" class="cb-opt" data-n="1"><span class="cb-opt-ico">👮</span><div class="cb-opt-main"><b>派遣 1 名巡警跟班</b><em>1 名持枪警员贴身跟随你 · 自动向敌对 T 组织武装开火</em></div><span class="cb-opt-tag">免费</span></button>
        <button type="button" class="cb-opt" data-n="2"><span class="cb-opt-ico">👮👮</span><div class="cb-opt-main"><b>派遣 2 名巡警跟班（搭档）</b><em>补满 2 名跟班左右护卫 · 同时最多 2 名</em></div><span class="cb-opt-tag">免费</span></button>
        <button type="button" class="cb-opt cb-opt-dark" data-act="recall"><span class="cb-opt-ico">↩</span><div class="cb-opt-main"><b>召回全部跟班</b><em>让跟班返回警察局 · 之后可以重新申请</em></div><span class="cb-opt-tag">撤回</span></button>
      </div>
      <div class="cb-rules">
        <div class="cb-rules-t">📜 派遣规则</div>
        <ul>
          <li>只对<b>守法者</b>开放：通缉 ≥ ★1 时警局拒绝派遣；已在身边的跟班会停止跟随并离开。</li>
          <li>跟班是持枪巡警：跟随你移动，自动与 34m 内的 <b>T 组织据点守卫</b>交火（你选 CT 阵营突袭据点时最有用），也会被守卫当作目标射击。</li>
          <li>跟班阵亡会殉职，回到派遣亭按 F 可重新申请；最多同时带 <b>2 名</b>。</li>
          <li>朝跟班开枪 = 袭警，会涨通缉。</li>
        </ul>
      </div>
      <div class="cb-stats" id="cb-stats"></div>`;
    document.body.appendChild(el);
    this.el = {
      root: el, wanted: el.querySelector('#cb-wanted'), cnt: el.querySelector('#cb-cnt'), cred: el.querySelector('#cb-cred'),
      note: el.querySelector('#cb-note'), stats: el.querySelector('#cb-stats'),
      b1: el.querySelector('.cb-opt[data-n="1"]'), b2: el.querySelector('.cb-opt[data-n="2"]'), bRec: el.querySelector('.cb-opt[data-act="recall"]'),
    };
    el.addEventListener('click', (ev) => {
      const t = ev.target;
      if (t.closest('#cb-close')) { this.close(); return; }
      const btn = t.closest('.cb-opt'); if (!btn || btn.disabled) return;
      if (btn.dataset.act === 'recall') { this.recallAll(); return; }
      const n = parseInt(btn.dataset.n, 10) || 1;
      const res = this.dispatch(n);
      if (res && !res.ok) {
        if (this.hud && this.hud.notify) this.hud.notify('👮 ' + res.why, 'warn');
        if (this.sfx) this.sfx.play('deny', { vol: 0.5 });
      }
      this._renderHud(); this.render();
    });
  }

  _renderHud() {
    const h = this.elHud; if (!h) return;
    if (!this.enabled || this.followers.length === 0) { h.classList.add('hidden'); return; }
    h.classList.remove('hidden');
    const n = this.followers.length, alive = this.followers.filter((f) => f.r.alive).length;
    this.hudRefs.cnt.textContent = `${alive} / ${MAX_BUDDIES}`;
    this.hudRefs.names.textContent = this.followers.map((f) => f.name + (f.r.alive ? '' : '（殉职）')).join(' · ');
    this.hudRefs.kills.textContent = this.stats.kills;
    this.hudRefs.deaths.textContent = this.stats.deaths;
    this.hudRefs.disp.textContent = this.stats.dispatched;
    void n;
  }

  render() {
    if (!this.isOpen) return;
    const E = this.el, p = this.player, n = this.followers.length, wanted = this.wantedLevel();
    const alive = !!(p && p.alive);
    E.wanted.textContent = wanted > 0 ? `★ ${wanted} 通缉 · 被通缉中` : '★ 0 通缉 · 守法市民';
    E.wanted.classList.toggle('warn', wanted > 0);
    E.cnt.textContent = `跟班 ${n} / ${MAX_BUDDIES}`;
    E.cred.textContent = `🎯 击毙 ${this.stats.kills} · 🛡 殉职 ${this.stats.deaths}`;
    let note, cls = '';
    if (!alive) { note = '☠ 你已阵亡 —— 复活后再来申请派遣。'; cls = 'warn'; }
    else if (wanted > 0) { note = `⚠ 你正被通缉（★${wanted}）：警局不会给通缉犯派人。先甩掉通缉（等星级清零）再来申请；已在身边的跟班会立刻停止跟随并离开。`; cls = 'warn'; }
    else if (n >= MAX_BUDDIES) { note = '✅ 2 名警员跟班已到位 —— 他们会在 34m 内自动与敌对的 T 组织据点守卫交火。'; }
    else if (n === 1) { note = `✅ 1 名警员跟班已到位（${esc(this.followers[0].name)}）—— 可再派 1 名组成搭档。`; }
    else { note = '👮 值班警长在岗：守法市民可免费申请警员跟班（最多 2 名），他们会跟着你、替你打敌对的 T 组织武装。'; }
    E.note.textContent = note; E.note.className = 'cb-note' + (cls ? ' ' + cls : '');
    const lock = wanted > 0 || !alive;
    E.b1.disabled = lock || n >= 1; E.b1.classList.toggle('no', E.b1.disabled);
    E.b2.disabled = lock || n >= MAX_BUDDIES; E.b2.classList.toggle('no', E.b2.disabled);
    E.bRec.disabled = n === 0; E.bRec.classList.toggle('no', E.bRec.disabled);
    E.stats.textContent = `📊 本局战绩：已派遣 ${this.stats.dispatched} 名 · 击毙 T 武装 ${this.stats.kills} · 殉职 ${this.stats.deaths} · 开火 ${this.stats.shots} 次 · 召回 ${this.stats.recalls} 名`;
  }

  /* ═══════════════════════ 每帧更新 ═══════════════════════ */
  update(dt, t) {
    if (!this.enabled) return;
    this.t = t;
    if (this._ctCd > 0) this._ctCd = Math.max(0, this._ctCd - dt);   // v4.23：CT 警力支援冷却
    // 派遣亭动画（光环呼吸 / 顶灯闪烁 / 光柱 / 终端屏）
    const rf = this._refs;
    if (rf) {
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      if (rf.ring) rf.ring.material.opacity = 0.28 + 0.26 * k;
      if (rf.beam) rf.beam.material.opacity = 0.09 + 0.05 * Math.sin(t * 1.7);
      for (let i = 0; i < rf.beacons.length; i++) rf.beacons[i].material.emissiveIntensity = i === 1 ? 1.0 + 1.0 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 1.1 + 1.5 * (0.5 + 0.5 * Math.sin(t * 4.2 + i * 2.1));
      if (rf.screenMat) rf.screenMat.emissiveIntensity = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(t * 5.5));
    }
    this._updateSergeant(dt, t);
    for (let i = this.followers.length - 1; i >= 0; i--) this._updateFollower(this.followers[i], i, dt, t);
    this._hudAcc += dt;
    if (this._hudAcc >= 0.25) {
      this._hudAcc = 0;
      if (this.isOpen) this.render();
      this._renderHud();
    }
  }

  _updateSergeant(dt, t) {
    const s = this.sgt; if (!s) return;
    const r = s.r, p = this.player;
    const dx = p.pos.x - r.x, dz = p.pos.z - r.z, d = Math.hypot(dx, dz);
    const wantYaw = d < 10 ? Math.atan2(-dx, -dz) : s.baseYaw + Math.sin(t * 0.45) * 0.3;
    let dy = ((wantYaw - r.yaw + Math.PI * 3) % TAU) - Math.PI;
    r.yaw += dy * Math.min(1, dt * 3.2);
    r.y = this.station.y; r.fixed = true;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    if (r.tag) r.tag.visible = d < 30;
  }

  _walk(f, tx, tz, speed, dt, keepYaw = false) {
    const r = f.r;
    let dx = tx - r.x, dz = tz - r.z; const d = Math.hypot(dx, dz);
    if (d < 0.12) return false;
    dx /= d; dz /= d;
    if (f.avoidT > 0) {
      f.avoidT -= dt;
      const a = (f.avoid || 1) * 1.0, ca = Math.cos(a), sa = Math.sin(a);
      const nx = dx * ca - dz * sa, nz = dx * sa + dz * ca; dx = nx; dz = nz;
    } else f.avoid = 0;
    if (!keepYaw || f.avoidT <= 0) r.yaw = Math.atan2(-dx, -dz);
    const step = Math.min(speed * dt, d);
    const pos = { x: r.x + dx * step, y: r.y, z: r.z + dz * step };
    if (this.map.collideXZ) this.map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - r.x, pos.z - r.z);
    r.x = pos.x; r.z = pos.z;
    const frac = step > 1e-6 ? moved / step : 0;
    if (frac < 0.4) f.stuck += dt; else f.stuck = Math.max(0, f.stuck - dt * 2.5);
    if (f.stuck > 0.45 && !f.avoidT) { f.avoid = Math.random() < 0.5 ? 1 : -1; f.avoidT = 0.85; f.stuck = 0; }
    return frac > 0.3;
  }

  _shoot(f, tgt) {
    const r = f.r;
    const ex = r.x, ey = r.y + 1.40, ez = r.z;
    const tx = tgt.x, ty = tgt.y + 1.18, tz = tgt.z;
    const dx = tx - ex, dz = tz - ez, d = Math.hypot(dx, dz) || 1;
    const fx = dx / d, fz = dz / d;
    const mx = ex + fx * 0.55, my = ey, mz = ez + fz * 0.55;
    if (this.effects && this.effects.muzzleFlash) this.effects.muzzleFlash([mx, my, mz], { x: fx, y: 0.02, z: fz }, { size: 0.26, light: 9 });
    if (this.sfx && this.sfx.spatial) this.sfx.spatial('pistol', mx, my, mz, { vol: 0.9, maxDist: 90 });
    this.stats.shots++;
    // v4.49：隔墙不打人 —— 开火瞬间验一次视线，被墙挡住就只留弹着点
    if (this.map && this.map.raycast) {
      const ddx = tx - mx, ddy = ty - my, ddz = tz - mz; const flen = Math.hypot(ddx, ddy, ddz) || 1;
      const wh = this.map.raycast({ x: mx, y: my, z: mz }, { x: ddx / flen, y: ddy / flen, z: ddz / flen }, flen - 0.3);
      if (wh) {
        if (this.effects && this.effects.tracer) this.effects.tracer([mx, my, mz], wh.point, 0x8fd0ff);
        if (this.effects && this.effects.impact) { try { this.effects.impact(wh.point, wh.normal, wh.mat, 'bullet'); } catch (err) {} }
        return;
      }
    }
    const chance = clamp(0.46 - d * 0.008, 0.14, 0.46);
    const hit = Math.random() < chance;
    let hx, hy, hz;
    if (hit) { hx = tx; hy = ty; hz = tz; }
    else { const a = Math.random() * TAU, rr = 0.7 + Math.random() * 1.3; hx = tx + Math.cos(a) * rr; hy = ty + (Math.random() - 0.5) * 0.9; hz = tz + Math.sin(a) * rr; }
    if (this.effects && this.effects.tracer) this.effects.tracer([mx, my, mz], [hx, hy, hz], 0x8fd0ff);
    if (!hit) return;
    const dmg = 8 + Math.floor(Math.random() * 7);          // 8 ~ 14
    const res = this.remote.soloDamage(tgt.id, dmg, { ally: true, part: 'body', dir: { x: fx, y: 0.03, z: fz } });
    if (res && res.killed) {
      this.stats.kills++;
      if (this.hud && this.hud.notify) this.hud.notify(`🎯 警员跟班 ${f.name} 击毙 T 组织守卫（${tgt.info ? tgt.info.name : 'T 武装'}）`, 'kill');
      this._renderHud(); if (this.isOpen) this.render();
    }
  }

  _dropFollower(f) {
    try { this.remote.remove(f.id); } catch (e) {}
    const k = this.followers.indexOf(f);
    if (k >= 0) this.followers.splice(k, 1);
    this._renderHud(); if (this.isOpen) this.render();
  }

  _updateFollower(f, idx, dt, t) {
    const r = f.r, p = this.player;
    if (!r.alive) {
      if (!f.deadT) {
        f.deadT = 1; f.deadDur = 0; this.stats.deaths++;      // 殉职（按 dt 计时，4.5 秒后回收）
        if (this.hud && this.hud.notify) this.hud.notify(`💀 警员跟班 ${f.name} 殉职 —— 可回警察局派遣亭重新申请`, 'warn');
        if (this.sfx) this.sfx.play('deny', { vol: 0.4 });
        this._renderHud(); if (this.isOpen) this.render();
      }
      f.deadDur = (f.deadDur || 0) + dt;
      if (f.deadDur > 4.5) this._dropFollower(f);
      return;
    }
    // 玩家被通缉 → 跟班拒绝继续跟随，2.2 秒后离开
    const wanted = this.wantedLevel();
    if (wanted > 0) {
      if (!f.leaveT) {
        f.leaveT = 1; f.leaveDur = 0;
        if (this.hud && this.hud.notify) this.hud.notify(`👮 警员跟班 ${f.name}：你正在被通缉（★${wanted}），我不能继续跟着你了！`, 'warn');
      }
      r.flags = 0;
      f.leaveDur = (f.leaveDur || 0) + dt;
      if (f.leaveDur > 2.2) this._dropFollower(f);
      return;
    }
    f.leaveT = 0; f.leaveDur = 0;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    const dP = Math.hypot(px - r.x, pz - r.z);

    // 目标：敌对的 T 组织据点守卫（玩家 CT 阵营时）
    let tgt = null, tD = 1e9;
    if (this.terror && this.terror.enabled && this.terror._isAlly && !this.terror._isAlly() && dP < 60) {
      for (const g of this.terror.guards) {
        const gr = g.r; if (!gr || !gr.alive || (g.ind && g.ind.down)) continue;
        const dg = Math.hypot(gr.x - r.x, gr.z - r.z);
        if (dg > FIGHT_RANGE || dg >= tD) continue;
        if (Math.abs(gr.y - r.y) > 5) continue;
        if (!this.map.hasLOS(r.x, r.y + 1.42, r.z, gr.x, gr.y + 1.2, gr.z)) continue;
        tD = dg; tgt = gr;
      }
    }
    f.target = tgt ? tgt.id : null;

    if (tgt) {                             // 交火：面向目标 + 小步横移 + 点射
      f.state = 'fight';
      const dx = tgt.x - r.x, dz = tgt.z - r.z, d = Math.hypot(dx, dz) || 1;
      const fx = dx / d, fz = dz / d;
      r.yaw = Math.atan2(-fx, -fz);
      f.strafeT -= dt; if (f.strafeT <= 0) { f.strafeT = 1.0 + Math.random() * 1.2; f.strafe = Math.random() < 0.5 ? 1 : -1; }
      let moving = false;
      if (d > 17) moving = this._walk(f, r.x + fx * 2 - fz * f.strafe * 1.8, r.z + fz * 2 + fx * f.strafe * 1.8, 2.6, dt, true);
      else if (d < 7) moving = this._walk(f, r.x - fx * 2 + fz * f.strafe * 1.4, r.z - fz * 2 - fx * f.strafe * 1.4, 2.2, dt, true);
      else if (d > 12) moving = this._walk(f, r.x - fz * f.strafe * 2.0, r.z + fx * f.strafe * 2.0, 1.8, dt, true);
      r.flags = moving ? 8 : 0;
      f.fireT -= dt;
      if (f.fireT <= 0) { f.fireT = 0.55 + Math.random() * 0.45; this._shoot(f, tgt); }
    } else {                               // 跟随：玩家侧后方落位
      f.state = 'follow';
      if (dP > FOLLOW_CATCH) {             // 掉队太远：直接补位到玩家身旁
        const sp = this._freeNear(px, pz, 2.2, 3.6, idx);
        r.x = sp[0]; r.z = sp[1]; r.y = py; r.flags = 0;
      } else if (dP > FOLLOW_NEAR) {
        const yaw = p.yaw || 0, side = idx === 0 ? -1.35 : 1.35;
        const tx = px + Math.sin(yaw) * 2.6 - Math.cos(yaw) * side;
        const tz = pz + Math.cos(yaw) * 2.6 + Math.sin(yaw) * side;
        const mv = this._walk(f, tx, tz, dP > 11 ? 5.2 : 4.1, dt, false);
        r.flags = mv ? 8 : 0;
      } else {
        r.flags = 0;
        const wy = p.yaw || 0; let dy = ((wy - r.yaw + Math.PI * 3) % TAU) - Math.PI;
        r.yaw += dy * Math.min(1, dt * 4) + Math.sin(t * 1.3 + f.phase) * dt * 0.25;   // 站定时向玩家面向方向 + 轻微张望
      }
    }
    // 地面高度 + 写入位姿（remote.update 在前，这里最后落位）
    const fy = this.map.floorHeight ? this.map.floorHeight(r.x, r.z, 0.3, r.y + 0.45) : r.y;
    if (fy > -1000 && Math.abs(fy - r.y) < 3) r.y = fy;
    r.fixed = true;
    if (r.gun) r.gun.visible = true;
    if (r.tag) r.tag.visible = dP < 65;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    void py;
  }
}
