// ════════════════════════════════════════════════════════════════════════════════
// CS3D v4.39 · 高楼 2.0 交互驱动 —— 多楼层电梯（F 键循环停靠）+ 自动扶梯传送带
//   数据来自 map.towerLifts（每栋 6 栋现代塔楼 1 部，含 1F 大堂 + 2F..顶层停靠点）
//   与 map.escalators（星际电玩城 / 天际中心 1F→2F 上行扶梯：脚在扶梯区段时沿坡向推进）
//   由 main.js：构造 G.towerpro、F 键 tryUse()、HUD promptText()、主循环 update(dt,t)
// ════════════════════════════════════════════════════════════════════════════════
export class TowerPro {
  constructor(G) {
    this.G = G; this.map = G.map; this.player = G.player; this.physics = G.physics || G.engine.physics;
    this.lifts = (G.map && G.map.towerLifts) || [];
    this.escs = (G.map && G.map.escalators) || [];
    this.near = null; this.t = 0; this.rideCd = 0;
  }
  promptText() {
    if (!this.near) return '';
    const n = this.near, L = n.lift, next = (n.stop + 1) % L.stops.length;
    return `🛗 按 F 乘${L.name}（${L.tower}）→ ${L.stops[next].label}`;
  }
  _tp(x, y, z) {
    const p = this.player, ph = this.physics;
    p.pos.set(x, y, z); p.vel.set(0, 0, 0); p._px = x; p._pz = z; p.onGround = true;
    if (ph && ph.teleportCharacter && p.char) { try { ph.teleportCharacter(p.char, x, y, z); } catch (e) { /* ignore */ } }
  }
  tryUse() {
    if (!this.near || this.t < (this.rideCd || 0)) return false;
    const n = this.near, L = n.lift, p = this.player;
    const next = (n.stop + 1) % L.stops.length, S = L.stops[next];
    this._tp(S.x, S.y + 0.05, S.z);
    if (p && typeof p.yaw === 'number') p.yaw = S.yaw;
    L.targetY = S.y + 0.02; L.targetStop = next;
    if (p && p.hud && p.hud.notify) p.hud.notify(`${L.name} 到达 ${S.label}`, '');
    try { if (this.G.sfx && this.G.sfx.play) this.G.sfx.play('ui', { vol: 0.5 }); } catch (e) { /* ignore */ }
    this.rideCd = this.t + 1.0;
    this.near = null;
    return true;
  }
  update(dt, t) {
    const p = this.player; if (!p || !p.pos) return;
    this.t = t;
    // ① 轿厢升降动画（视觉）：沿井道向目标层平滑移动
    for (const L of this.lifts) {
      if (!L.cab) continue;
      const dy = L.targetY - L.cab.position.y;
      if (Math.abs(dy) > 0.01) {
        const step = Math.min(Math.abs(dy), (L.speed || 2.6) * dt) * Math.sign(dy);
        L.cab.position.y += step;
      }
    }
    // ② 自动扶梯：玩家脚踩在梯级区段内 → 沿上行方向推进（带墙体碰撞滑移）
    if (p.alive !== false) {
      const pos = p.pos;
      for (const e of this.escs) {
        if (pos.x < e.x0 || pos.x > e.x1 || pos.z < e.z0 || pos.z > e.z1) continue;
        if (pos.y < e.y0 - 0.35 || pos.y > e.y1 + 0.5) continue;
        const sp = e.speed * dt;
        pos.x += e.dirX * sp; pos.z += e.dirZ * sp;
        if (this.map.collideXZ) this.map.collideXZ(pos, 0.34, 1.75, 0.42);
        if (p._px !== undefined) { p._px = pos.x; p._pz = pos.z; }
      }
    }
    // ③ 呼叫点检测：站在电梯门前地贴附近 → 提示
    this.near = null;
    if (this.t < (this.rideCd || 0)) return;
    let bestD = 2.2;
    for (const L of this.lifts) {
      const st = L.stops;
      for (let i = 0; i < st.length; i++) {
        const s = st[i];
        if (Math.abs(p.pos.y - s.y) > 1.3) continue;
        const dx = p.pos.x - s.x, dz = p.pos.z - s.z, d = Math.hypot(dx, dz);
        if (d < bestD) { bestD = d; this.near = { lift: L, stop: i }; }
      }
    }
  }
}
