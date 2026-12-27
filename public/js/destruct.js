/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.0 · destruct.js —— 可破坏场景系统（DestructSystem）
 *  · 登记地图上的可破坏件：建筑外墙分块 / 混凝土路障 / 工地木围挡 / 残墙
 *  · 子弹命中 → 按武器穿透力(pen)与材质抗性扣血；爆炸 → 范围伤害
 *  · 血量归零 → 炸成碎块（physics.spawnDebris）、移除 mesh 与碰撞（含 Rapier 静态 collider）
 *  · 一栋楼的外墙被打掉 ≥ 55% → 上层楼体坍塌（塌楼）：上层整块消失 + 烟尘 + 大量碎屑
 *  · 联机：本端破坏后广播 {t:'destr', id}，远端 onNet 复现；welcome 里补发已破坏清单
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { BLUEPRINTS, makeCoverMesh } from './build.js';

// 材质：抗性（越大越难打穿）、碎屑颜色、音效
export const DMAT = {
  brick:    { resist: 1.0,  color: 0xb0a595, debris: 'concrete' },
  concrete: { resist: 1.15, color: 0xa8a49a, debris: 'concrete' },
  wood:     { resist: 0.55, color: 0x9a7444, debris: 'wood' },
  metal:    { resist: 1.6,  color: 0x8d97a1, debris: 'metal' },
  sand:     { resist: 1.3,  color: 0xb8a878, debris: 'sand' },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class DestructSystem {
  constructor(scene, map, physics, effects, sfx) {
    this.scene = scene; this.map = map; this.physics = physics; this.effects = effects; this.sfx = sfx;
    this.pieces = new Map();        // id → piece（含已摧毁，destroyed=true）
    this.buildings = new Map();     // id → bld
    this.netSend = null;            // (msg) => void —— 联机时由 main.js 注入
    this.onCollapse = null;         // 塌楼回调（hud 通知）
    this._fxT = 0;
    for (const p of map.destructibles || []) this._add(p);
    for (const b of map.buildings || []) this.buildings.set(b.id, b);
  }

  _add(p) {
    p.maxHp = p.hp; p.destroyed = false;
    this.pieces.set(p.id, p);
    return p;
  }

  /* ───────────── 子弹命中 ───────────── */
  bulletHit(piece, def) {
    if (!piece || piece.destroyed) return false;
    const m = DMAT[piece.mat] || DMAT.brick;
    const pen = def.pen != null ? def.pen : 0.6;
    const k = clamp(pen / m.resist, 0.28, 2.4);
    const dmg = Math.max(3, (def.damage || 20) * 0.8 * k);
    return this.damage(piece, dmg, { src: 'bullet' });
  }

  /* ───────────── 单体伤害 ───────────── */
  damage(piece, dmg, opts = {}) {
    if (!piece || piece.destroyed) return false;
    piece.hp -= dmg;
    // 受击特效：碎屑 + 烟尘（限频，避免扫射刷屏）
    if (!opts.remote && opts.src !== 'collapse') {
      const b = piece.box;
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
      const m = DMAT[piece.mat] || DMAT.brick;
      if (this.physics && this.physics.spawnDebris && Math.random() < 0.55) {
        this.physics.spawnDebris(cx + (Math.random() - 0.5), cy + (Math.random() - 0.5), cz + (Math.random() - 0.5), 2, m.color, 2.2, m.debris);
      }
    }
    if (piece.hp <= 0) { this.destroy(piece, opts); return true; }
    return false;
  }

  /* ───────────── 摧毁一件（移除视觉 + 碰撞 + 碎屑） ───────────── */
  destroy(piece, opts = {}) {
    if (!piece || piece.destroyed) return;
    piece.destroyed = true; piece.hp = 0;
    const b = piece.box;
    // 1) 地图 AABB 碰撞移除
    const ci = this.map.colliders.indexOf(b);
    if (ci >= 0) this.map.colliders.splice(ci, 1);
    // 2) Rapier 静态 collider 移除（否则人会撞空气墙）
    if (b._rcol && this.physics && this.physics.removeStaticCollider) this.physics.removeStaticCollider(b._rcol);
    b._rcol = null;
    // 3) 视觉移除
    if (piece.mesh) {
      if (piece.mesh.parent) piece.mesh.parent.remove(piece.mesh);
      piece.mesh.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      piece.mesh = null;
    }
    // 4) 碎屑 + 音效 + 烟尘
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
    const m = DMAT[piece.mat] || DMAT.brick;
    const big = piece.kind === 'wall' || piece.kind === 'cover' || piece.kind === 'remnant';
    if (!opts.remote) {
      if (this.physics && this.physics.spawnDebris) this.physics.spawnDebris(cx, cy, cz, big ? 12 : 8, m.color, big ? 3.6 : 2.6, m.debris);
      if (this.effects && this.effects.smokeCloud && Math.random() < 0.7) this.effects.smokeCloud([cx, cy, cz], big ? 2.6 : 1.8, 5);
      if (this.sfx && this.sfx.spatial) this.sfx.spatial('land', cx, cy, cz, { vol: big ? 0.8 : 0.55, maxDist: 55 });
    }
    // 5) 联机广播
    if (!opts.remote && !opts.silentNet && this.netSend) this.netSend({ t: 'destr', id: piece.id, kind: piece.kind });
    // 6) 塌楼判定
    if (piece.bld && !piece.bld.collapsed) this._checkCollapse(piece.bld, opts);
  }

  _checkCollapse(bld, opts = {}) {
    if (!bld || bld.collapsed) return;
    const total = bld.walls.length; if (!total) return;
    let gone = 0; for (const w of bld.walls) if (w.destroyed) gone++;
    if (gone / total >= 0.55) this.collapse(bld, opts);
  }

  /* ───────────── 塌楼：上层整块坍塌 ───────────── */
  collapse(bld, opts = {}) {
    if (!bld || bld.collapsed) return;
    bld.collapsed = true;
    const H1 = bld.H1;
    const cx = (bld.x0 + bld.x1) / 2, cz = (bld.z0 + bld.z1) / 2;
    // 1) 上层楼体 mesh + 碰撞
    if (bld.upperMesh) {
      if (bld.upperMesh.parent) bld.upperMesh.parent.remove(bld.upperMesh);
      if (bld.upperMesh.geometry && bld.upperMesh.geometry.dispose) bld.upperMesh.geometry.dispose();
      bld.upperMesh = null;
    }
    const rmCollider = (box) => {
      const i = this.map.colliders.indexOf(box); if (i >= 0) this.map.colliders.splice(i, 1);
      if (box._rcol && this.physics && this.physics.removeStaticCollider) this.physics.removeStaticCollider(box._rcol);
      box._rcol = null;
    };
    if (bld.upperBox) { rmCollider(bld.upperBox); bld.upperBox = null; }
    // 2) 清理上层范围的屋顶装饰 / 招牌 / 檐口 / 天花 / 吊灯（group 子物体 + 对应碰撞盒）
    const ex = 1.2, yMin = H1 - 0.45;
    const inside = (x, z) => x >= bld.x0 - ex && x <= bld.x1 + ex && z >= bld.z0 - ex && z <= bld.z1 + ex;
    const g = this.map.group;
    for (let i = g.children.length - 1; i >= 0; i--) {
      const ch = g.children[i];
      if (!ch.isMesh) continue;
      if (!inside(ch.position.x, ch.position.z)) continue;
      if (ch.position.y < yMin) continue;
      g.remove(ch);
      if (ch.geometry && ch.geometry.dispose) ch.geometry.dispose();
    }
    for (let i = this.map.colliders.length - 1; i >= 0; i--) {
      const c = this.map.colliders[i];
      if (c.destr) continue;
      const ccx = (c.minX + c.maxX) / 2, ccz = (c.minZ + c.maxZ) / 2;
      if (inside(ccx, ccz) && c.minY >= H1 - 0.5 && c.maxY > H1) rmCollider(c);
    }
    // 3) 大量碎屑 + 烟尘 + 巨响
    if (!opts.remote) {
      if (this.physics && this.physics.spawnDebris) {
        for (let k = 0; k < 6; k++) {
          const px = bld.x0 + Math.random() * (bld.x1 - bld.x0), pz = bld.z0 + Math.random() * (bld.z1 - bld.z0);
          this.physics.spawnDebris(px, H1 * (0.5 + Math.random() * 0.5), pz, 14, k % 2 ? 0x9c968c : 0xb0a595, 6.5, 'concrete');
        }
      }
      if (this.physics && this.physics.applyExplosion) this.physics.applyExplosion(cx, H1 * 0.7, cz, 15, 8.5, false);
      if (this.effects && this.effects.smokeCloud) {
        for (const [ox, oz] of [[0, 0], [-3, -2], [3, 2], [-2, 3], [2, -3]]) this.effects.smokeCloud([cx + ox, H1 * 0.55, cz + oz], 8.5, 22);
      }
      if (this.sfx && this.sfx.spatial) this.sfx.spatial('explosion', cx, 2, cz, { vol: 1.0, maxDist: 160 });
      if (this.onCollapse) this.onCollapse(bld);
      if (this.netSend && !opts.silentNet) this.netSend({ t: 'destr', id: bld.id, kind: 'collapse' });
    }
  }

  /* ───────────── 范围伤害（爆炸）───────────── */
  damageArea(x, y, z, radius, dmg) {
    let hit = 0;
    for (const p of this.pieces.values()) {
      if (p.destroyed) continue;
      const b = p.box;
      const cx = clamp(x, b.minX, b.maxX), cy = clamp(y, b.minY, b.maxY), cz = clamp(z, b.minZ, b.maxZ);
      const d = Math.hypot(cx - x, cy - y, cz - z);
      if (d > radius) continue;
      const fall = 0.35 + 0.65 * clamp(1 - d / radius, 0, 1);
      // 爆炸对木/沙/砖更有效（爆炸冲量），对钢板略弱
      const m = DMAT[p.mat] || DMAT.brick;
      const mk = m.resist <= 0.6 ? 1.5 : p.mat === 'sand' ? 0.8 : m.resist >= 1.5 ? 0.75 : 1.0;   // 木 ×1.5 · 沙袋 ×0.8（耐爆）· 钢板 ×0.75
      this.damage(p, dmg * fall * mk, { src: 'explosion' });
      hit++;
    }
    return hit;
  }

  /* ───────────── v2.0 搭建掩体：注册一个可破坏的掩体件 ───────────── */
  addCover(cfg, opts = {}) {
    const bp = BLUEPRINTS[cfg.bp]; if (!bp) return null;
    const id = cfg.id;
    if (this.pieces.has(id)) return this.pieces.get(id);
    const yaw = cfg.yaw || 0;
    let mesh = null;
    try { mesh = makeCoverMesh(cfg.bp); mesh.position.set(cfg.x, 0, cfg.z); mesh.rotation.y = yaw; this.scene.add(mesh); } catch (e) { mesh = null; }
    // 旋转后的 AABB（掩体件用外接 AABB 碰撞，够用且稳）
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = c * bp.w / 2 + s * bp.d / 2, hz = s * bp.w / 2 + c * bp.d / 2;
    const box = this.map.addBox(cfg.x - hx, 0, cfg.z - hz, cfg.x + hx, bp.h, cfg.z + hz, bp.mapMat);
    const piece = this._add({ id, kind: 'cover', mat: bp.mat, hp: bp.hp, box, mesh, cover: true, bp: bp.id });
    box.destr = piece;
    if (this.physics && this.physics.addStaticCollider) this.physics.addStaticCollider(box);
    // 该掩体在本端出现之前就已被毁（迟加入）→ 立即补销毁
    if (this._pendingDead && this._pendingDead.has(id)) { this._pendingDead.delete(id); this.destroy(piece, { remote: true }); return piece; }
    // 落地烟尘
    if (!opts.remote) {
      if (this.effects && this.effects.smokeCloud) this.effects.smokeCloud([cfg.x, 0.5, cfg.z], 1.6, 4);
    }
    return piece;
  }

  /* ───────────── 联机 ───────────── */
  onNet(msg) {
    if (!msg || !msg.id) return;
    const id = String(msg.id);
    // 塌楼
    if (/^B\d+$/.test(id)) {
      const bld = this.buildings.get(id);
      if (bld && !bld.collapsed) this.collapse(bld, { remote: true });
      return;
    }
    const p = this.pieces.get(id);
    if (p && !p.destroyed) this.destroy(p, { remote: true });
    else if (!p) { (this._pendingDead || (this._pendingDead = new Set())).add(id); }   // 掩体还没建（welcome 顺序不同）→ 先记着
  }

  applyWelcome(msg) {
    if (!msg) return;
    for (const id of msg.destroyed || []) { this.onNet({ id, kind: 'welcome' }); }
  }

  update(dt) { /* 预留：受损裂纹 / 冒烟动画 */ }
}