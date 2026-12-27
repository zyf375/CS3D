/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.0 · build.js —— 搭建掩体系统（BuildSystem）
 *  · 空地 = 地图东侧「废弃工地」(map.lot)，只能在空地内搭掩体
 *  · 4 种蓝图：沙袋 / 木板 / 混凝土路障 / 钢板，消耗背包里的建筑材料
 *  · 操作：V 开关建造模式 · 1-4 选蓝图 · R 旋转 45° · G 搭建（有施工耗时+升起动画）· V/Esc 退出
 *  · 预览幽灵：绿色=可放，红色=不可放（越界 / 重叠 / 材料不足）
 *  · 搭好后注册进 destruct.addCover（可被子弹/爆炸破坏），并联机广播 {t:'build'}
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';

/* ───────────── 蓝图（HP 与 destruct.js DMAT 抗性配套） ───────────── */
export const BLUEPRINTS = {
  sandbag:  { id: 'sandbag',  name: '沙袋掩体',   mat: 'sand',     mapMat: 'sand',     hp: 300, w: 2.4, d: 0.78, h: 1.15, cost: [['sandbag', 2]],        buildT: 0.9, desc: '快 · 耐爆' },
  wood:     { id: 'wood',     name: '木板掩体',   mat: 'wood',     mapMat: 'wood',     hp: 200, w: 2.4, d: 0.26, h: 1.9,  cost: [['wood_plank', 2]],     buildT: 0.8, desc: '轻便 · 视野遮挡' },
  concrete: { id: 'concrete', name: '混凝土路障', mat: 'concrete', mapMat: 'concrete', hp: 520, w: 2.0, d: 0.62, h: 1.0,  cost: [['concrete_block', 2]], buildT: 1.1, desc: '矮 · 非常结实' },
  steel:    { id: 'steel',    name: '钢板掩体',   mat: 'metal',    mapMat: 'metal',    hp: 750, w: 2.2, d: 0.2,  h: 1.8,  cost: [['steel_plate', 2]],    buildT: 1.25, desc: '最硬 · 防穿透' },
};
export const BUILD_ORDER = ['sandbag', 'wood', 'concrete', 'steel'];

const MAT_NAMES = { wood_plank: '木板', sandbag: '沙袋', concrete_block: '混凝土块', steel_plate: '钢板' };

/* ───────────── 掩体程序化模型（同时给幽灵预览、施工动画、真实掩体用） ───────────── */
const _mc = (c, r = 0.8, m = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export function makeCoverMesh(bpId) {
  const bp = BLUEPRINTS[bpId]; if (!bp) return new THREE.Group();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

  if (bpId === 'sandbag') {
    // 4 列 × 5 层 交错堆叠的沙袋（压扁的圆角袋）
    const bagGeo = new THREE.SphereGeometry(1, 14, 10);
    const bagA = _mc(0xbfae7c, 0.98, 0.0), bagB = _mc(0xa89668, 0.98, 0.0), seam = _mc(0x6e6248, 0.95, 0.0);
    for (let l = 0; l < 5; l++) {
      const y = 0.115 + l * 0.228;
      const off = (l % 2) ? 0.3 : 0;
      for (let i = 0; i < 4; i++) {
        const x = -0.9 + i * 0.6 + off - (off ? 0 : 0.0);
        if (off && i === 3) continue;      // 交错层少一袋（贴边）
        const s = add(bagGeo, (l + i) % 2 ? bagA : bagB, x - (off ? 0 : 0), y, 0);
        s.scale.set(0.315, 0.13, 0.36);
        const t = add(new THREE.BoxGeometry(0.5, 0.03, 0.06), seam, x - (off ? 0 : 0), y + 0.05, 0.22); t.castShadow = false;
      }
    }
    // 两端木桩
    const post = _mc(0x7a5c38, 0.9, 0.0);
    for (const sx of [-1.12, 1.12]) add(new THREE.BoxGeometry(0.09, 1.1, 0.09), post, sx, 0.55, -0.2);
  } else if (bpId === 'wood') {
    const woodM = _mc(0xb08a55, 0.85, 0.0), woodD = _mc(0x7c5d36, 0.88, 0.0), nailM = _mc(0x54585e, 0.5, 0.7);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.44, 1.88, 0.075), woodM, -0.96 + i * 0.48, 0.95, (i % 2 ? 0.02 : -0.02), 0, 0, (i % 2 ? 0.012 : -0.01));
    for (const y of [0.42, 1.48]) add(new THREE.BoxGeometry(2.4, 0.14, 0.07), woodD, 0, y, 0.07);
    for (const sx of [-1.1, 1.1]) { add(new THREE.BoxGeometry(0.12, 1.92, 0.12), woodD, sx, 0.96, -0.08); for (const y of [0.42, 1.48]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), nailM, sx, y, 0.115, Math.PI / 2, 0, 0); }
  } else if (bpId === 'concrete') {
    const cM = _mc(0xa9a59a, 0.95, 0.02), cD = _mc(0x87837a, 0.95, 0.02), stripe = _mc(0xe8b422, 0.6, 0.1), refl = _mc(0xff5a3c, 0.4, 0.0);
    add(new THREE.BoxGeometry(2.0, 0.5, 0.62), cD, 0, 0.25, 0);                              // 底座
    add(new THREE.BoxGeometry(2.0, 0.46, 0.34), cM, 0, 0.73, 0);                              // 上段
    add(new THREE.BoxGeometry(2.02, 0.12, 0.635), stripe, 0, 0.62, 0);                        // 黄黑警示带
    for (const sx of [-0.66, 0, 0.66]) add(new THREE.BoxGeometry(0.3, 0.1, 0.03), refl, sx, 0.9, 0.18);
    add(new THREE.BoxGeometry(2.06, 0.08, 0.68), cD, 0, 0.04, 0);
  } else if (bpId === 'steel') {
    const stM = _mc(0x8d97a1, 0.42, 0.8), stD = _mc(0x5c656e, 0.5, 0.75), weld = _mc(0x3b4148, 0.6, 0.6), rivet = _mc(0xb9c2cb, 0.3, 0.9);
    add(new THREE.BoxGeometry(2.2, 1.72, 0.09), stM, 0, 0.92, 0.04);                          // 主钢板
    add(new THREE.BoxGeometry(2.24, 0.12, 0.12), stD, 0, 1.78, 0.04);                          // 上框
    add(new THREE.BoxGeometry(2.24, 0.12, 0.12), stD, 0, 0.08, 0.04);                          // 下框
    for (const sx of [-1.08, 1.08]) add(new THREE.BoxGeometry(0.12, 1.8, 0.14), stD, sx, 0.9, 0.04);
    for (const y of [0.45, 1.35]) add(new THREE.BoxGeometry(2.0, 0.09, 0.05), stD, 0, y, 0.1); // 加强筋
    for (const sx of [-1.0, -0.5, 0, 0.5, 1.0]) for (const y of [0.16, 0.9, 1.66]) add(new THREE.SphereGeometry(0.035, 8, 6), rivet, sx, y, 0.1);
    for (const sx of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.1, 0.1, 0.5), weld, sx, 0.05, -0.18);   // 支撑脚
    add(new THREE.BoxGeometry(0.16, 0.16, 0.05), weld, 0, 1.05, 0.1);                            // 提手
  }
  return g;
}

/* ═══════════════════════════════════════ BuildSystem ═══════════════════════════════════════ */
export class BuildSystem {
  constructor(scene, map, physics, destruct, player, items, hud, sfx) {
    this.scene = scene; this.map = map; this.physics = physics; this.destruct = destruct;
    this.player = player; this.items = items; this.hud = hud; this.sfx = sfx;
    this.active = false; this.sel = 0; this.rot = 0;
    this.ghost = null; this.ghostBp = null;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x5dff8a, transparent: true, opacity: 0.5, depthWrite: false });
    this.ghostMatBad = new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.45, depthWrite: false });
    this.ghostMatWork = new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.8, depthWrite: false });
    this.netSend = null;
    this.valid = false; this.why = '';
    this.target = { x: 0, z: 0, yaw: 0 };
    this.building = null;     // 施工中：{ t, dur, bp, x, z, yaw, px, pz }
    this.cooldown = 0; this._domT = 0; this._lastSel = -1;
    this.dom = document.getElementById('build-hud');
    this.listEl = document.getElementById('build-list');
    this.msgEl = document.getElementById('build-msg');
    this._tmp = new THREE.Vector3(); this._dir = new THREE.Vector3();
    this._bind();
  }

  /* ───────────── DOM / 键位 ───────────── */
  _bind() {
    window.addEventListener('keydown', (e) => {
      const tg = e.target;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
      if (this.player.blocked && this.player.blocked() && !this.active) return;
      if (e.code === 'KeyV') {
        if (this.building) return;
        if (this.active) { this.toggle(false); e.preventDefault(); return; }
        if (this._canOpen()) { this.toggle(true); e.preventDefault(); }
        return;
      }
      if (!this.active) return;
      if (e.code === 'Escape') { if (!this.building) this.toggle(false); e.preventDefault(); return; }
      if (e.code === 'KeyG') { this.tryPlace(); e.preventDefault(); return; }
      if (e.code === 'KeyR') { if (!this.building) this.rot = (this.rot + Math.PI / 4) % (Math.PI * 2); e.preventDefault(); return; }
      const m = /^Digit([1-4])$/.exec(e.code);
      if (m && !this.building) { this.sel = +m[1] - 1; this._refreshList(); this.sfx.play('click', { vol: 0.5 }); e.preventDefault(); }
    });
  }

  _canOpen() {
    const p = this.player;
    if (!p.alive || p.inVehicle || p.frozen) return false;
    if (this.hud && (this.hud.buyOpen || this.hud.chatOpen)) return false;
    if (this.items && this.items.anyOpen()) return false;
    return true;
  }

  toggle(force) {
    const on = force != null ? force : !this.active;
    if (on === this.active) return;
    if (on && !this._canOpen()) return;
    this.active = on;
    this.player.buildActive = on;
    if (this.dom) this.dom.classList.toggle('on', on);
    if (on) {
      this._makeGhost();
      this._refreshList();
      this.why = '';
      this._msg('移动准星选位置 · R 旋转 · G 搭建', '');
      this.sfx.play('click', { vol: 0.6 });
    } else {
      this._hideGhost();
      this.building = null;
      if (this.msgEl) this.msgEl.textContent = '';
    }
  }

  _makeGhost() {
    const bp = BUILD_ORDER[this.sel];
    if (this.ghostBp === bp && this.ghost) return;
    this._removeGhostMesh();
    this.ghost = makeCoverMesh(bp);
    this.ghost.traverse(o => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; o.receiveShadow = false; } });
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.ghostBp = bp;
  }

  _removeGhostMesh() {
    if (!this.ghost) return;
    if (this.ghost.parent) this.ghost.parent.remove(this.ghost);
    this.ghost.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    this.ghost = null; this.ghostBp = null;
  }

  _hideGhost() { if (this.ghost) this.ghost.visible = false; }

  _msg(t, cls = '') { if (this.msgEl) { this.msgEl.textContent = t; this.msgEl.className = cls; } }

  _owned(id) { return this.items && this.items.inv ? this.items.inv.count(id) : 0; }

  _refreshList() {
    if (!this.listEl) return;
    this._lastSel = this.sel;
    this.listEl.innerHTML = BUILD_ORDER.map((id, i) => {
      const bp = BLUEPRINTS[id];
      const [mid, need] = bp.cost[0];
      const have = this._owned(mid);
      const ok = have >= need;
      return `<div class="bp-item ${i === this.sel ? 'on' : ''} ${ok ? '' : 'lack'}" data-i="${i}">
        <span class="bp-key">${i + 1}</span><b>${bp.name}</b>
        <span class="bp-cost">${MAT_NAMES[mid] || mid} ×${need} <em>持有 ${have}</em></span>
        <span class="bp-hp">HP ${bp.hp} · ${bp.desc}</span></div>`;
    }).join('');
  }

  /* ───────────── 目标点 & 合法性 ───────────── */
  _aimTarget() {
    const cam = this.player.camera;
    cam.getWorldDirection(this._dir);
    const o = cam.position;
    let x = this.player.pos.x + this._dir.x * 4, z = this.player.pos.z + this._dir.z * 4, yHit = true;
    if (this._dir.y < -0.03) {
      const t = -o.y / this._dir.y;
      if (t > 0.5 && t < 14) { x = o.x + this._dir.x * t; z = o.z + this._dir.z * t; yHit = true; }
    }
    // 距离玩家太远 → 拉到 9m 内
    const dx = x - this.player.pos.x, dz = z - this.player.pos.z, dist = Math.hypot(dx, dz);
    if (dist > 9) { const k = 9 / dist; x = this.player.pos.x + dx * k; z = this.player.pos.z + dz * k; }
    return { x, z, onGround: yHit };
  }

  _aabbOf(bp, x, z, yaw) {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = c * bp.w / 2 + s * bp.d / 2, hz = s * bp.w / 2 + c * bp.d / 2;
    return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
  }

  // v2.2：多块空地（map.lots：内城废弃工地 + 外城各区空地，错落分布）—— 落在任意一块内即可搭建
  _inLot(box) {
    const lots = this.map.lots || (this.map.lot ? [this.map.lot] : []);
    for (const L of lots) {
      if (box.minX >= L.x0 + 0.15 && box.maxX <= L.x1 - 0.15 && box.minZ >= L.z0 + 0.15 && box.maxZ <= L.z1 - 0.15) return true;
    }
    return false;
  }

  _overlaps(box, h) {
    // ① 地图静态碰撞体（跳过地面薄台 maxY<=0.32）
    for (const c of this.map.colliders) {
      if (c.dyn) continue;
      if (c.maxY <= 0.32) continue;
      if (c.minY >= h) continue;
      if (box.minX < c.maxX - 0.02 && box.maxX > c.minX + 0.02 && box.minZ < c.maxZ - 0.02 && box.maxZ > c.minZ + 0.02) return true;
    }
    // ② 玩家自己 / 其他玩家 / 载具（别把掩体扣在人身上）
    const p = this.player.pos;
    if (p.x > box.minX - 0.5 && p.x < box.maxX + 0.5 && p.z > box.minZ - 0.5 && p.z < box.maxZ + 0.5) return true;
    const rm = this.player.remote;
    if (rm && rm.players) for (const rp of rm.players.values()) { const r = rp.pos || rp.root && rp.root.position; if (r && r.x > box.minX - 0.4 && r.x < box.maxX + 0.4 && r.z > box.minZ - 0.4 && r.z < box.maxZ + 0.4) return true; }
    return false;
  }

  _eval(bp, x, z, yaw) {
    const box = this._aabbOf(bp, x, z, yaw);
    if (!this._inLot(box)) return { ok: false, why: '只能在空地（内城废弃工地或外城空地）里搭建掩体', box };
    if (this._overlaps(box, bp.h)) return { ok: false, why: '这里被挡住了，换个位置', box };
    const [mid, need] = bp.cost[0];
    if (this._owned(mid) < need) return { ok: false, why: `材料不足：${MAT_NAMES[mid] || mid} ×${need}（持有 ${this._owned(mid)}）`, box };
    return { ok: true, why: '按 G 搭建', box };
  }

  /* ───────────── 主循环 ───────────── */
  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    // 死亡 / 上车 / 开菜单 → 自动退出建造模式
    if (this.active && (!this.player.alive || this.player.inVehicle || this.player.frozen)) { if (!this.building) this.toggle(false); }
    if (!this.active) return;

    // DOM 刷新（0.2s 一次）
    this._domT -= dt;
    if (this._domT <= 0) { this._domT = 0.2; this._refreshList(); }

    const bp = BLUEPRINTS[BUILD_ORDER[this.sel]];
    if (this.ghostBp !== bp.id) this._makeGhost();

    // —— 施工中 ——
    if (this.building) {
      const b = this.building;
      const pd = Math.hypot(this.player.pos.x - b.px, this.player.pos.z - b.pz);
      if (!this.player.alive || pd > 0.9) {
        this.building = null; this._hideGhost(); this._msg('施工中断：移动太远了', 'bad'); return;
      }
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      if (this.ghost) {
        this.ghost.visible = true;
        this.ghost.position.set(b.x, 0, b.z); this.ghost.rotation.set(0, b.yaw, 0);
        this.ghost.scale.set(1, Math.max(0.12, k), 1);
        this.ghost.traverse(o => { if (o.isMesh) o.material = this.ghostMatWork; });
      }
      if (b.t >= b.dur) this._finish();
      return;
    }

    // —— 预览 ——
    const t = this._aimTarget();
    const ev = this._eval(bp, t.x, t.z, this.rot);
    this.valid = ev.ok; this.why = ev.why;
    this.target.x = t.x; this.target.z = t.z; this.target.yaw = this.rot;
    if (this.ghost) {
      this.ghost.visible = true;
      this.ghost.scale.set(1, 1, 1);
      this.ghost.position.set(t.x, 0.02, t.z); this.ghost.rotation.set(0, this.rot, 0);
      const mat = ev.ok ? this.ghostMat : this.ghostMatBad;
      this.ghost.traverse(o => { if (o.isMesh) o.material = mat; });
    }
    this._msg(ev.ok ? `G 搭建「${bp.name}」 · R 旋转 45° · V 退出` : ev.why, ev.ok ? 'ok' : 'bad');
  }

  /* ───────────── 按 G 开始搭建（消耗材料在完成时结算） ───────────── */
  tryPlace() {
    if (!this.active || this.building || this.cooldown > 0) return;
    const bp = BLUEPRINTS[BUILD_ORDER[this.sel]];
    const t = this._aimTarget();
    // 施工期间玩家不能移动太多，锁定以当前点为准
    this.building = { t: 0, dur: bp.buildT, bp, x: t.x, z: t.z, yaw: this.rot, px: this.player.pos.x, pz: this.player.pos.z };
    this.sfx.play('draw', { vol: 0.7 });
    this._msg(`正在搭建「${bp.name}」…（别走开）`, 'work');
  }

  _finish() {
    const b = this.building; this.building = null; this.cooldown = 0.25;
    const bp = b.bp;
    for (const [mid, need] of bp.cost) this.items.inv.remove(mid, need);
    const id = 'c' + Math.random().toString(36).slice(2, 10);
    if (this.destruct) this.destruct.addCover({ id, bp: bp.id, x: b.x, z: b.z, yaw: b.yaw });
    if (this.netSend) this.netSend({ t: 'build', id, bp: bp.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(3) });
    if (this.ghost) this.ghost.visible = false;
    this.sfx.play('buy', { vol: 0.8 });
    this._msg(`「${bp.name}」搭建完成！耐久 ${bp.hp}`, 'ok');
    this._refreshList();
  }

  /* ───────────── 联机 ───────────── */
  onNet(msg) {
    if (!msg || !msg.id || !BLUEPRINTS[msg.bp]) return;
    if (this.destruct) this.destruct.addCover({ id: String(msg.id), bp: msg.bp, x: +msg.x, z: +msg.z, yaw: +msg.yaw || 0 }, { remote: true });
  }

  applyWelcome(builds) {
    for (const b of builds || []) this.onNet(b);
  }
}