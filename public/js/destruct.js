/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.0 · destruct.js —— 可破坏场景系统（DestructSystem）
 *  · 登记地图上的可破坏件：建筑外墙分块 / 混凝土路障 / 工地木围挡 / 残墙
 *  · 子弹命中 → 按武器穿透力(pen)与材质抗性扣血；爆炸 → 范围伤害
 *  · 血量归零 → 炸成碎块（physics.spawnDebris）、移除 mesh 与碰撞（含 Rapier 静态 collider）
 *  · 一栋楼的外墙被打掉 ≥ 55% → 上层楼体坍塌（塌楼）：上层整块消失 + 烟尘 + 大量碎屑
 *  · 联机：本端破坏后广播 {t:'destr', id}，远端 onNet 复现；welcome 里补发已破坏清单
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { BLUEPRINTS, TRENCH_BUILDS, makeCoverMesh, makeStructureMesh } from './build.js';
import { TRENCH } from './modes.js';

// 材质：抗性（越大越难打穿）、碎屑颜色、音效
export const DMAT = {
  brick:    { resist: 1.0,  color: 0xb0a595, debris: 'concrete' },
  concrete: { resist: 1.15, color: 0xa8a49a, debris: 'concrete' },
  wood:     { resist: 0.55, color: 0x9a7444, debris: 'wood' },
  metal:    { resist: 1.6,  color: 0x8d97a1, debris: 'metal' },
  sand:     { resist: 1.3,  color: 0xb8a878, debris: 'sand' },
  wire:     { resist: 0.45, color: 0xaab4bc, debris: 'metal' },   // v3.0：铁丝网（子弹/爆炸都能快速撕开）
  glass:    { resist: 0.32, color: 0xbfe8ff, debris: 'glass' },   // v3.8：窗玻璃（一枪 / 一刀 / 一炸整扇碎，碎后窗洞可翻越）
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class DestructSystem {
  constructor(scene, map, physics, effects, sfx) {
    this.scene = scene; this.map = map; this.physics = physics; this.effects = effects; this.sfx = sfx;
    this.pieces = new Map();        // id → piece（含已摧毁，destroyed=true）
    this.buildings = new Map();     // id → bld
    this.netSend = null;            // (msg) => void —— 联机时由 main.js 注入
    this.onCollapse = null;         // 塌楼回调（hud 通知）
    this.onTbDamage = null;         // v2.6：阵地建筑受击 → 转发服务端权威结算（TrenchSystem 注入）
    this.onTbDestroyed = null;      // v2.6：阵地建筑被毁回调
    this._fxT = 0;
    // v4.31：分阶段裂痕 + 玻璃两段碎 + 按体积碎块统计
    this.stats = { cracked: 0, glassCracked: 0, broken: 0, occluded: 0, chips: 0 };
    for (const p of map.destructibles || []) this._add(p);
    for (const b of map.buildings || []) this.buildings.set(b.id, b);
  }

  _add(p) {
    p.maxHp = p.hp; p.destroyed = false;
    this.pieces.set(p.id, p);
    return p;
  }

  /* ───────────── 子弹命中（v4.31：传入命中点 / 法线，供裂纹贴花与玻璃裂点定位） ───────────── */
  bulletHit(piece, def, point, normal) {
    if (!piece || piece.destroyed) return false;
    if (piece.tb) {                 // v2.6：阵地建筑（指挥所 / 野战商店 / 前线复活点）—— 伤害走服务端权威 HP
      const m = DMAT[piece.mat] || DMAT.brick;
      const pen = def.pen != null ? def.pen : 0.6;
      const k = clamp(pen / m.resist, 0.28, 2.4);
      this.damage(piece, Math.max(3, (def.damage || 20) * 0.8 * k), { src: 'bullet' });
      return false;
    }
    const m = DMAT[piece.mat] || DMAT.brick;
    const pen = def.pen != null ? def.pen : 0.6;
    // v4.31：玻璃两段碎 —— 手枪/冲锋枪/步枪/霰弹第一枪只打裂（裂纹贴花 + 少量掉落玻璃碴），第二枪或重武器一枪整扇碎
    if (piece.kind === 'glass' || piece.mat === 'glass') {
      const heavy = def.type === 'sniper' || def.type === 'shotgun' || def.type === 'rocket' || def.type === 'gl' || pen >= 0.85 || (def.damage || 0) >= 55;
      if (!piece.cracked && !heavy) {
        this._crackGlass(piece, point, normal, def);
        return false;
      }
      return this.damage(piece, 999, { src: 'bullet', point, normal });
    }
    const k = clamp(pen / m.resist, 0.28, 2.4);
    const dmg = Math.max(3, (def.damage || 20) * 0.8 * k);
    return this.damage(piece, dmg, { src: 'bullet', point, normal });
  }

  /* v4.31：玻璃首击打裂（不整扇碎） */
  _crackGlass(piece, point, normal, def) {
    piece.cracked = true; piece.crackHits = (piece.crackHits || 0) + 1;
    this.stats.glassCracked++;
    const b = piece.box;
    const gx = (b.minX + b.maxX) / 2, gy = (b.minY + b.maxY) / 2, gz = (b.minZ + b.maxZ) / 2;
    let pt = point, nr = normal;
    if (!pt || !nr) { const f = this._faceOf(b, gx, gy, gz); pt = f.point; nr = f.normal; }
    // v4.44：裂纹贴花归属该玻璃件 -> 整扇碎时随件清除，不再残留在窗框上
    if (this.effects && this.effects.decal) { try { this.effects.decal(pt, nr, 'crack', 0.42 + Math.random() * 0.22, piece); } catch (e) {} }
    // 首击：少量玻璃星屑（不整扇爆光）
    if (this.effects && this.effects._sparks) { try { this.effects._sparks(pt, nr, 8, 0xd6f3ff, 3.6, true); } catch (e) {} }
    if (this.effects && this.effects._puff) { try { this.effects._puff(pt, [nr[0] * 0.3, 0.3, nr[2] * 0.3], 0xcfeaff, 2, 0.45, 0.35); } catch (e) {} }
    if (this.physics && this.physics.spawnGlassShatter) { try { this.physics.spawnGlassShatter(b, piece, { small: true, chips: true }); } catch (e) {} }
    if (this.sfx && this.sfx.spatial) { try { this.sfx.spatial('glass_hit', pt[0], pt[1], pt[2], { vol: 0.9, maxDist: 30, rate: 0.82 }); } catch (e) {} }
    this.stats.chips++;
  }

  /* v4.31：取 AABB 某一外表面（取最薄轴作为法线轴，随机正反） */
  _faceOf(b, x, y, z) {
    const dx = b.maxX - b.minX, dy = b.maxY - b.minY, dz = b.maxZ - b.minZ;
    const s = Math.random() < 0.5 ? 1 : -1;
    // 优先水平法线（墙体外墙面）：厚度最小的水平轴；若高度最小（薄板）则用顶面
    if (dy <= dx && dy <= dz) return { point: [x, s > 0 ? b.maxY : b.minY, z], normal: [0, s, 0] };
    if (dx <= dz) return { point: [s > 0 ? b.maxX : b.minX, y, z], normal: [s, 0, 0] };
    return { point: [x, y, s > 0 ? b.maxZ : b.minZ], normal: [0, 0, s] };
  }

  /* ───────────── 单体伤害（v4.31：分阶段裂纹 / 受击掉屑 / 玻璃先裂） ───────────── */
  damage(piece, dmg, opts = {}) {
    if (!piece || piece.destroyed) return false;
    if (piece.tb) {                 // v2.6：阵地建筑 —— 本地只做受击特效/预览扣血，真正 HP 由服务端 tb hit 广播同步；摧毁由服务端判定
      if (opts.hp != null) { piece.hp = opts.hp; if (piece.maxHp == null) piece.maxHp = piece.hp; this.applyDamageVisual(piece); return false; }
      if (!opts.remote) {
        piece.hp = Math.max(0, piece.hp - dmg);
        const b = piece.box;
        if (opts.src !== 'none' && this.physics && this.physics.spawnDebris && Math.random() < 0.5) {
          const m = DMAT[piece.mat] || DMAT.brick;
          this.physics.spawnDebris((b.minX + b.maxX) / 2 + (Math.random() - 0.5), (b.minY + b.maxY) / 2 + (Math.random() - 0.5), (b.minZ + b.maxZ) / 2 + (Math.random() - 0.5), 2, m.color, 2.2, m.debris);
        }
        if (this.onTbDamage) this.onTbDamage(piece, dmg);
      }
      return false;
    }
    if (piece.maxHp == null) piece.maxHp = piece.hp;
    // 玻璃：非致命伤害 → 先打裂（裂纹 + 玻璃碴），致命 → 直接碎
    if ((piece.kind === 'glass' || piece.mat === 'glass') && piece.hp - dmg > 0) {
      if (!piece.cracked && !opts.remote) this._crackGlass(piece, opts.point, opts.normal, null);
      piece.hp = Math.max(1, piece.hp - dmg * 0.25);
      return false;
    }
    piece.hp -= dmg;
    const b = piece.box;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
    const m = DMAT[piece.mat] || DMAT.brick;
    // 受击特效：碎屑 + 烟尘（限频）；玻璃碎屑
    if (!opts.remote && opts.src !== 'collapse') {
      if (piece.mat === 'glass') {
        if (this.physics && this.physics.spawnGlassShatter && piece.hp > 0) this.physics.spawnGlassShatter(b, piece, { small: true });
        if (this.sfx && this.sfx.spatial && piece.hp > 0) this.sfx.spatial('glass_hit', cx, cy, cz, { vol: 0.6, maxDist: 28 });
      } else if (this.physics && this.physics.spawnDebris && Math.random() < 0.55) {
        // v4.31：命中点优先掉落碎屑（有 point 时从命中点崩落，而不是从块中心）
        const px = opts.point ? opts.point[0] : cx + (Math.random() - 0.5);
        const py = opts.point ? opts.point[1] : cy + (Math.random() - 0.5);
        const pz = opts.point ? opts.point[2] : cz + (Math.random() - 0.5);
        this.physics.spawnDebris(px, py, pz, piece.stage >= 2 ? 3 : 2, m.color, 2.2, m.debris);
        this.stats.chips++;
      }
    }
    if (piece.hp <= 0) { this.destroy(piece, opts); return true; }
    // v4.63：掩体 / 工事受损外观 —— 跌破 67% / 34% 时倾斜 + 压暗 + 裂纹 + 掉屑（applyDamageVisual 内部置 piece.stage，旧的贴花块自动跳过）
    this.applyDamageVisual(piece);
    // v4.31：分阶段裂痕 —— 血量跌破 67% / 34% 时在受击面烙裂纹贴花 + 额外掉屑 + 音效，视觉上逐级破损
    const ratio = piece.hp / Math.max(1, piece.maxHp);
    const stage = ratio <= 0.34 ? 2 : ratio <= 0.67 ? 1 : 0;
    if (!opts.remote && stage > (piece.stage || 0) && opts.src !== 'collapse' && opts.src !== 'fire') {
      piece.stage = stage;
      this.stats.cracked++;
      const sizeK = clamp(Math.cbrt(Math.max(0.04, (b.maxX - b.minX) * (b.maxY - b.minY) * (b.maxZ - b.minZ))) / 1.3, 0.55, 2.2);
      const f = (opts.point && opts.normal) ? { point: opts.point, normal: opts.normal } : this._faceOf(b, cx, cy, cz);
      if (this.effects && this.effects.decal) {
        try {
          this.effects.decal(f.point, f.normal, 'crack', (0.5 + stage * 0.34) * sizeK, piece);
          // 二阶段再叠一条交叉裂纹
          if (stage >= 2) {
            this.effects._tmpO.rotation.z = Math.random() * 3.14;
            this.effects.decal(f.point, f.normal, 'crack', (0.46 + Math.random() * 0.3) * sizeK, piece);
          }
        } catch (e) {}
      }
      if (this.physics && this.physics.spawnDebris) {
        try { this.physics.spawnDebris(f.point[0], f.point[1], f.point[2], 3 + stage * 2, m.color, 2.8 + stage * 0.8, m.debris); } catch (e) {}
      }
      if (this.effects && this.effects._puff) {
        try { this.effects._puff([f.point[0], f.point[1], f.point[2]], [f.normal[0], f.normal[1] + 0.4, f.normal[2]], 0x9a958c, 3 + stage, 1.0 + stage * 0.35, 0.42); } catch (e) {}
      }
      if (this.sfx && this.sfx.spatial) {
        try { this.sfx.spatial(m.debris === 'metal' ? 'break_metal' : m.debris === 'wood' ? 'break_wood' : 'land', f.point[0], f.point[1], f.point[2], { vol: 0.45 + stage * 0.15, maxDist: 36, rate: 1.25 - stage * 0.12 }); } catch (e) {}
      }
    }
    return false;
  }

  /* ───────────── v4.63：受损外观（掩体 / 阵地工事共用）—— 血量 ≤67% 轻微倾斜压暗，≤34% 明显倾斜 + 裂纹 + 烟尘 ───────────── */
  applyDamageVisual(piece) {
    if (!piece || piece.destroyed) return;
    const maxHp = piece.maxHp != null ? piece.maxHp : (piece.maxHp = (piece.hp || 1));
    const ratio = Math.max(0, Math.min(1, piece.hp / Math.max(1, maxHp)));
    const stage = ratio <= 0.34 ? 2 : ratio <= 0.67 ? 1 : 0;
    if (stage <= (piece.visStage || 0)) return;
    piece.visStage = stage;
    if (!piece.stage || stage > piece.stage) piece.stage = stage;
    const g = piece.mesh;
    const cx0 = (piece.box.minX + piece.box.maxX) / 2, cz0 = (piece.box.minZ + piece.box.maxZ) / 2, cy0 = (piece.box.minY + piece.box.maxY) / 2;
    if (g) {
      if (piece._baseY == null) piece._baseY = g.position.y;
      const sgn = (Math.abs((piece.yaw || 0) % 2) < 1) ? 1 : -1;
      const lean = stage === 2 ? 0.085 : 0.04;
      g.rotation.z = sgn * lean * 0.7;
      g.rotation.x = lean * 0.45;
      g.position.y = piece._baseY - (stage === 2 ? 0.06 : 0.015);
      const shade = stage === 2 ? 0.58 : 0.79;
      g.traverse(o => {
        if (o.isMesh && o.material && o.material.color && !Array.isArray(o.material)) {
          if (!o.userData._c0) o.userData._c0 = o.material.color.clone();
          o.material.color.copy(o.userData._c0).multiplyScalar(shade);
        }
      });
      // 受损烟尘
      if (this.effects && this.effects.smokeCloud) { try { this.effects.smokeCloud([cx0, cy0 + 0.3, cz0], 1.1 + stage * 0.5, 3 + stage * 2); } catch (e) {} }
    }
    const m = DMAT[piece.mat] || DMAT.brick;
    const f = this._faceOf(piece.box, cx0, cy0, cz0);
    if (this.effects && this.effects.decal) {
      try {
        this.effects.decal(f.point, f.normal, 'crack', 0.62 + stage * 0.42, piece);
        if (stage >= 2) { this.effects._tmpO.rotation.z = Math.random() * 3.14; this.effects.decal(f.point, f.normal, 'crack', 0.7, piece); }
      } catch (e) {}
    }
    if (this.physics && this.physics.spawnDebris) {
      try { this.physics.spawnDebris(f.point[0], f.point[1], f.point[2], 3 + stage * 3, m.color, 2.8, m.debris); } catch (e) {}
    }
  }

  /* ───────────── 摧毁一件（移除视觉 + 碰撞 + 碎屑） ───────────── */
  destroy(piece, opts = {}) {
    if (!piece || piece.destroyed) return;
    piece.destroyed = true; piece.hp = 0;
    const b = piece.box;
    // 0) v4.44：清掉附着在该件上的裂纹 / 弹孔贴花 —— 玻璃碎后裂纹不残留窗框，墙体 / 路障 / 掩体 / 阵地建筑炸毁后裂痕与弹孔一并消失
    if (this.effects) {
      if (this.effects.clearDecalsByOwner) this.effects.clearDecalsByOwner(piece);
      if (this.effects.clearDecalsInBox) this.effects.clearDecalsInBox(b, 0.08);
    }
    // 1) 地图 AABB 碰撞移除
    const ci = this.map.colliders.indexOf(b);
    if (ci >= 0) this.map.colliders.splice(ci, 1);
    // 2) Rapier 静态 collider 移除（否则人会撞空气墙）
    if (b._rcol && this.physics && this.physics.removeStaticCollider) this.physics.removeStaticCollider(b._rcol);
    b._rcol = null;
    // 2.5) v3.8：玻璃整扇碎 —— 隐藏实例 + 玻璃碎片（物理刚体）+ 碎裂声 + 闪光；不参与塌楼统计
    if (piece.kind === 'glass' || piece.mat === 'glass') {
      if (piece.instIdx !== undefined && this.map.hideGlassInstance) this.map.hideGlassInstance(piece.instIdx);
      const gx = (b.minX + b.maxX) / 2, gy = (b.minY + b.maxY) / 2, gz = (b.minZ + b.maxZ) / 2;
      if (!opts.remote) {
        // v4.31：已打裂的玻璃碎裂时碎片更多（裂纹扩展 → 整扇崩落）
        if (this.physics && this.physics.spawnGlassShatter) this.physics.spawnGlassShatter(b, piece, { cracked: !!piece.cracked });
        if (this.effects && this.effects.glassBurst) this.effects.glassBurst([gx, gy, gz], piece);
        if (this.effects && this.effects._sparks && piece.cracked) { try { this.effects._sparks([gx, gy, gz], [0, 1, 0], 10, 0xcfeaff, 4.5, true); } catch (e) {} }
        if (this.sfx && this.sfx.spatial) this.sfx.spatial('glass_break', gx, gy, gz, { vol: piece.cracked ? 1.0 : 0.9, maxDist: 48, rate: piece.cracked ? 0.9 : 1 });
        this.stats.broken++;
      }
      if (!opts.remote && !opts.silentNet && this.netSend && !piece.tb) this.netSend({ t: 'destr', id: piece.id, kind: 'glass' });
      return;
    }
    // 3) 视觉移除
    if (piece.mesh) {
      if (piece.mesh.parent) piece.mesh.parent.remove(piece.mesh);
      piece.mesh.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      piece.mesh = null;
    }
    // 4) 碎屑 + 音效 + 烟尘
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
    const m = DMAT[piece.mat] || DMAT.brick;
    const big = piece.kind === 'wall' || piece.kind === 'cover' || piece.kind === 'remnant' || (piece.tb && piece.tbKind !== 'spawn' && piece.tbKind !== 'wire');
    if (!opts.remote) {
      // v4.31：碎块数量按体积（立方根缩放）+ 已开裂阶段加成 —— 大墙块碎得更多、小件更少，避免统一 12/8 片
      const vol = Math.max(0.05, (b.maxX - b.minX) * (b.maxY - b.minY) * (b.maxZ - b.minZ));
      const sizeK = clamp(Math.cbrt(vol) / 1.35, 0.55, 2.25);
      const stageK = 1 + 0.42 * (piece.stage || 0);
      const nChunks = clamp(Math.round((big ? 12 : 8) * sizeK * stageK), 6, 34);
      const pw = (big ? 3.6 : 2.6) * (0.82 + 0.22 * sizeK);
      if (this.physics && this.physics.spawnDebris) this.physics.spawnDebris(cx, cy, cz, nChunks, m.color, pw, m.debris);
      // 已开裂的块在倒塌时额外扬起碎屑 + 两道尘烟
      if (piece.stage >= 1 && this.physics && this.physics.spawnDebris) { try { this.physics.spawnDebris(cx + (Math.random() - 0.5), cy + (Math.random() - 0.5), cz + (Math.random() - 0.5), 4 + piece.stage * 3, m.color, pw * 0.7, m.debris); } catch (e) {} }
      if (this.effects && this.effects.smokeCloud && Math.random() < 0.7) this.effects.smokeCloud([cx, cy, cz], (big ? 2.6 : 1.8) * (0.8 + 0.25 * sizeK), 5 + (piece.stage || 0));
      if (this.sfx && this.sfx.spatial) this.sfx.spatial(m.debris === 'wood' ? 'break_wood' : m.debris === 'metal' ? 'break_metal' : 'land', cx, cy, cz, { vol: big ? 0.8 : 0.55, maxDist: 55 });
      this.stats.broken++;
    }
    // 5) 联机广播（阵地建筑由服务端 tb destroy 广播，不走 destr）
    if (!opts.remote && !opts.silentNet && !opts.dismantle && this.netSend && !piece.tb) this.netSend({ t: 'destr', id: piece.id, kind: piece.kind });
    if (piece.tb && this.onTbDestroyed) { try { this.onTbDestroyed(piece, opts); } catch (e) {} }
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
      if (ch.isInstancedMesh) continue;   // v3.8：窗框 / 玻璃实例合批不参与塌楼清理
      if (!inside(ch.position.x, ch.position.z)) continue;
      if (ch.position.y < yMin) continue;
      g.remove(ch);
      if (ch.geometry && ch.geometry.dispose) ch.geometry.dispose();
    }
    // v4.44：塌掉的上层楼体范围内，墙上 / 窗上的裂纹与弹孔贴花一并清除（不残留浮空）
    if (this.effects && this.effects.clearDecalsInBox) {
      try { this.effects.clearDecalsInBox({ minX: bld.x0 - ex, maxX: bld.x1 + ex, minY: H1 - 0.45, maxY: 1e6, minZ: bld.z0 - ex, maxZ: bld.z1 + ex }, 0.25); } catch (e) {}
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

  /* ───────────── 范围伤害（爆炸 · v4.31：遮挡判定 + 距离衰减 + 命中点）───────────── */
  damageArea(x, y, z, radius, dmg, opts = {}) {
    let hit = 0;
    const occlude = opts.occlude !== false;
    const canLOS = occlude && this.map && this.map.hasLOS;
    for (const p of this.pieces.values()) {
      if (p.destroyed) continue;
      const b = p.box;
      const cx = clamp(x, b.minX, b.maxX), cy = clamp(y, b.minY, b.maxY), cz = clamp(z, b.minZ, b.maxZ);
      const d = Math.hypot(cx - x, cy - y, cz - z);
      if (d > radius) continue;
      let fall = 0.35 + 0.65 * clamp(1 - d / radius, 0, 1);
      // 遮挡：爆点与受击面之间被别的墙体挡住 → 只剩 30%（破片被挡，只剩冲击波）
      if (canLOS && d > 1.15 && !this.map.hasLOS(x, y + 0.2, z, cx, cy, cz)) { fall *= 0.3; this.stats.occluded++; }
      // 爆炸对木/沙/砖更有效（爆炸冲量），对钢板略弱
      const m = DMAT[p.mat] || DMAT.brick;
      const mk = m.resist <= 0.6 ? 1.5 : p.mat === 'sand' ? 0.8 : m.resist >= 1.5 ? 0.75 : 1.0;   // 木 ×1.5 · 沙袋 ×0.8（耐爆）· 钢板 ×0.75
      const nx = (cx - x) / (d || 1), ny = (cy - y) / (d || 1), nz = (cz - z) / (d || 1);
      this.damage(p, dmg * fall * mk, { src: 'explosion', point: [cx, cy, cz], normal: [-nx, -ny, -nz] });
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
    const piece = this._add({ id, kind: 'cover', mat: bp.mat, hp: bp.hp, box, mesh, cover: true, bp: bp.id, x: cfg.x, z: cfg.z, yaw, by: cfg.by || opts.by || '' });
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

  /* ───────────── v2.6 / v3.0：阵地战工事 & 建筑（指挥所 / 10 种工事 / 野战商店 / 前线复活点）───────────── */
  addStructure(rec, opts = {}) {
    if (!rec || !rec.id) return null;
    const id = String(rec.id);
    if (this.pieces.has(id)) return this.pieces.get(id);
    const kind = rec.kind;
    let w, d, h, mat, mlen;
    if (kind === 'hq') { w = 6.6; d = 6.6; h = 3.85; mat = 'concrete'; mlen = 6; }
    else {
      const def = TRENCH_BUILDS[kind]; if (!def) return null;
      // v3.0：统一读 TRENCH_BUILDS 的碰撞盒尺寸（cw/cd/ch 可单独覆盖；复活点信标仍是小碰撞柱，周围可走）
      w = def.cw != null ? def.cw : def.w; d = def.cd != null ? def.cd : def.d; h = def.ch != null ? def.ch : def.h;
      mat = def.mat || 'metal'; mlen = def.cw != null ? 5 : 8;
    }
    const yaw = rec.yaw || 0, c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
    let mesh = null;
    try { mesh = makeStructureMesh(kind, rec.team); mesh.position.set(rec.x, 0, rec.z); mesh.rotation.y = yaw; this.scene.add(mesh); } catch (e) { mesh = null; }
    // 碰撞盒用轴对齐近似（旋转时取外接），够稳
    const box = this.map.addBox(rec.x - hx, 0, rec.z - hz, rec.x + hx, h, rec.z + hz, mat);
    const piece = this._add({ id, kind: kind === 'hq' ? 'hq' : kind, mat, hp: rec.hp != null ? rec.hp : (rec.max || 1000), maxHp: rec.max || (rec.hp || 1000), box, mesh, tb: true, team: rec.team, tbKind: kind, x: rec.x, z: rec.z, yaw, bump: mlen, name: rec.kind });
    piece.bump = mlen;
    box.destr = piece;
    if (this.physics && this.physics.addStaticCollider) this.physics.addStaticCollider(box);
    if (!opts.remote) {
      if (this.effects && this.effects.smokeCloud) this.effects.smokeCloud([rec.x, 0.6, rec.z], 2.0, 5);
    }
    return piece;
  }

  // 从场景彻底移除一件阵地建筑（一局重置时清场用；已 destroyed 的也能安全调用）
  removeStructure(id) {
    const p = this.pieces.get(String(id)); if (!p) return;
    if (!p.destroyed) this.destroy(p, { remote: true, silentNet: true });
    this.pieces.delete(String(id));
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