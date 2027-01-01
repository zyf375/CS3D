// v4.16 载具耐久 · 破碎 · 车窗可碎 · 车内乘员可击杀（VehicleDamageSystem）
// ─ 给每辆车 / 船建立独立耐久：完好 → 受损（冒烟）→ 起火（自燃 + 乘员被熏烧）→ 爆炸报废（焦黑残骸 / 快艇沉没）
// ─ 车窗拆成 6 块独立玻璃（左前 / 右前 / 左后 / 右后 / 前挡 / 后窗）：子弹先打裂（裂纹贴片），再打碎（飞溅玻璃碴 + 洞开）
// ─ 玻璃碎了以后子弹能打进座舱 → 按射线判定座位上乘员（胸部 / 头部），打中会掉血、流血、可能直接击毙并从车窗甩出布娃娃
// ─ 伤害来源：子弹（车体 / 玻璃 / 乘员）、爆炸（手雷 / 破片 / C4）、火区（燃烧瓶）、高速撞击、起火自燃
import * as THREE from 'three';

const VEHP = { sports: 115, suv: 195, pickup: 185, van: 170, taxi: 140, bus: 340, truck: 280, police: 170, heli: 210, speedboat: 120, cruiser: 210 };
const GLASS_HP = 52;        // 单块车窗玻璃耐久（步枪 2~3 发 / 狙击 1 发 / 霰弹 4~6 粒 / 手枪 3 发）
const HURT_AT = 0.66, CRIT_AT = 0.34;
const BURN_DPS = 2.4;       // 起火后自燃掉血速度
const PIXEL_CRACK = 160;

let _crackTex = null;
function crackTexture() {
  if (_crackTex) return _crackTex;
  const c = document.createElement('canvas'); c.width = c.height = PIXEL_CRACK;
  const x = c.getContext('2d');
  x.clearRect(0, 0, PIXEL_CRACK, PIXEL_CRACK);
  const cx = PIXEL_CRACK * 0.5, cy = PIXEL_CRACK * 0.5;
  x.strokeStyle = 'rgba(228,244,255,0.92)'; x.lineCap = 'round';
  const rays = [], n = 11;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.35, len = 34 + Math.random() * 46; rays.push([Math.cos(a), Math.sin(a), len]); }
  const ringD = (r) => { x.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.3; const rr = r * (0.85 + Math.random() * 0.3); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.stroke(); };
  x.lineWidth = 1.6; ringD(13); ringD(24);
  for (const [ux, uy, len] of rays) {
    x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx + ux * 8, cy + uy * 8);
    let px = cx + ux * 8, py = cy + uy * 8;
    const seg = 3;
    for (let s = 0; s < seg; s++) { const jx = (Math.random() - 0.5) * 7, jy = (Math.random() - 0.5) * 7; px += ux * (len / seg) + jx; py += uy * (len / seg) + jy; x.lineTo(px, py); }
    x.stroke();
    // 分叉小裂纹
    if (Math.random() < 0.7) { x.lineWidth = 0.9; x.beginPath(); const bx = cx + ux * len * 0.55, by = cy + uy * len * 0.55; x.moveTo(bx, by); x.lineTo(bx + (uy + (Math.random() - 0.5)) * 16, by - (ux + (Math.random() - 0.5)) * 16); x.stroke(); }
  }
  // 中心撞击白斑
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, 12); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(210,238,255,0.55)'); g.addColorStop(1, 'rgba(200,230,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 12, 0, Math.PI * 2); x.fill();
  // 弹孔
  x.fillStyle = 'rgba(12,18,26,0.92)'; x.beginPath(); x.arc(cx, cy, 3.4, 0, Math.PI * 2); x.fill();
  _crackTex = new THREE.CanvasTexture(c); _crackTex.colorSpace = THREE.SRGBColorSpace;
  return _crackTex;
}

const v3tmp = new THREE.Vector3();
const qInv = new THREE.Quaternion();

export class VehicleDamageSystem {
  constructor({ scene, map, physics, player, remote, vehicles, npcs, police, hud, sfx, effects }) {
    this.scene = scene; this.map = map; this.physics = physics; this.player = player; this.remote = remote;
    this.vehicles = vehicles; this.npcs = npcs; this.police = police; this.hud = hud; this.sfx = sfx; this.effects = effects;
    this._inBlast = false;
    this.stats = { shots: 0, glassBroken: 0, carsDestroyed: 0, occupantsKilled: 0, crashes: 0 };
    this._hudEl = null; this._hudCache = '';
    this.init();
  }

  init() {
    for (const v of this.vehicles.vehicles) this._ensure(v);
  }

  /* ══════════════ 初始化：耐久数据 + 分块车窗 ══════════════ */
  _ensure(v) {
    if (!v || !v.rb || v.dmg) return v && v.dmg;
    const kind = v.kind || 'taxi';
    const hpMax = VEHP[kind] || 140;
    const d = { kind, hp: hpMax, hpMax, state: 'ok', panes: [], dead: false, burning: false, wreckT: 0, smokeT: 0, crashCd: 0, prevSp: undefined };
    v.dmg = d;
    // 隐藏原车玻璃（整块合并网格），换成分块可控玻璃
    if (v.glass) { for (const ch of v.group.children) if (ch.isMesh && ch.material === v.glass) ch.visible = false; }
    const baseOp = v.glassBase || (v.boat ? 0.55 : 0.78);
    const tex = crackTexture();
    for (const pd of this._paneDefs(v)) {
      const mat = new THREE.MeshPhysicalMaterial({ color: 0x0a1420, roughness: 0.06, metalness: 0.2, transparent: true, opacity: baseOp, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pd.w, pd.h), mat);
      mesh.position.set(pd.x, pd.y, pd.z);
      if (pd.axis === 'x') mesh.rotation.set(0, Math.PI / 2, 0); else mesh.rotation.set(pd.rx || 0, 0, 0);
      mesh.userData.vehPane = 1; mesh.renderOrder = 2;
      v.group.add(mesh);
      const cmat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(pd.w * 0.92, pd.h * 0.92), cmat);
      crack.position.copy(mesh.position); crack.rotation.copy(mesh.rotation); crack.translateZ(0.022);
      crack.visible = false; crack.userData.isCrack = 1; crack.renderOrder = 3;
      v.group.add(crack);
      d.panes.push({ key: pd.key, label: pd.label, axis: pd.axis, sign: pd.sign, x: pd.x, y: pd.y, z: pd.z, w: pd.w, h: pd.h, hp: GLASS_HP, max: GLASS_HP, broken: false, cracked: false, mesh, mat, crackMesh: crack });
    }
    return d;
  }

  // 各车型分块车窗（车身局部坐标；axis x = 侧面窗 / axis z = 前后挡风；sign = 法线朝向）
  _paneDefs(v) {
    const k = v.kind || 'taxi', hx = v.hx, hz = v.hz, hy = v.hy, B = -hy, W = hx * 2, out = [];
    const side = (key, label, sign, x, y, z, w, h) => out.push({ key, label, axis: 'x', sign, x: sign * x, y, z, w, h });
    const face = (key, label, sign, y, z, w, h, rx) => out.push({ key, label, axis: 'z', sign, x: 0, y, z, w, h, rx });
    if (k === 'taxi' || k === 'police') {
      const y = B + 0.80, X = hx * 0.87;
      side('FL', '左前', -1, X, y, 0.30, 0.78, 0.30); side('FR', '右前', 1, X, y, 0.30, 0.78, 0.30);
      side('RL', '左后', -1, X, y, -0.60, 0.86, 0.30); side('RR', '右后', 1, X, y, -0.60, 0.86, 0.30);
      face('W', '前挡', 1, B + 0.79, 0.72, W * 0.80, 0.50, -0.46);
      face('RW', '后窗', -1, B + 0.78, -1.08, W * 0.80, 0.42, 0.42);
    } else if (k === 'suv') {
      const y = B + 1.0, X = hx * 0.90;
      side('FL', '左前', -1, X, y, 0.42, 0.84, 0.34); side('FR', '右前', 1, X, y, 0.42, 0.84, 0.34);
      side('RL', '左后', -1, X, y, -0.55, 1.0, 0.34); side('RR', '右后', 1, X, y, -0.55, 1.0, 0.34);
      face('W', '前挡', 1, B + 1.0, hz * 0.72 - 0.27, W * 0.84, 0.50, -0.40);
      face('RW', '后窗', -1, B + 1.0, -hz * 0.86, W * 0.84, 0.42, 0.12);
    } else if (k === 'pickup') {
      const y = B + 1.02, X = hx * 0.90;
      side('FL', '左前', -1, X, y, 0.74, 1.02, 0.34); side('FR', '右前', 1, X, y, 0.74, 1.02, 0.34);
      side('RL', '左后', -1, X, y, -0.02, 0.42, 0.34); side('RR', '右后', 1, X, y, -0.02, 0.42, 0.34);
      face('W', '前挡', 1, B + 1.02, 1.36, W * 0.84, 0.52, -0.36);
      face('RW', '后窗', -1, B + 1.02, -0.40, W * 0.84, 0.42, 0.10);
    } else if (k === 'van') {
      const X = hx * 0.95;
      side('FL', '左前', -1, X, B + 0.90, 1.38, 0.86, 0.36); side('FR', '右前', 1, X, B + 0.90, 1.38, 0.86, 0.36);
      side('RL', '左后', -1, X, B + 0.92, -0.95, 0.92, 0.30); side('RR', '右后', 1, X, B + 0.92, -0.95, 0.92, 0.30);
      face('W', '前挡', 1, B + 0.86, hz * 0.925, W * 0.84, 0.56, -0.30);
      face('RW', '后窗', -1, B + 0.90, -hz * 0.945, W * 0.88, 0.36, 0.02);
    } else if (k === 'bus') {
      const X = hx * 0.96;
      side('FL', '左前', -1, X, B + 1.24, 2.4, 4.3, 0.60); side('FR', '右前', 1, X, B + 1.24, 2.4, 4.3, 0.60);
      side('RL', '左后', -1, X, B + 1.24, -2.3, 4.5, 0.60); side('RR', '右后', 1, X, B + 1.24, -2.3, 4.5, 0.60);
      face('W', '前挡', 1, B + 1.22, hz * 0.965, W * 0.90, 0.84, -0.08);
      face('RW', '后窗', -1, B + 1.26, -hz * 0.99, W * 0.88, 0.38, 0.06);
    } else if (k === 'truck') {
      const X = hx * 0.955;
      side('FL', '左前', -1, X, B + 1.02, 2.18, 0.62, 0.50); side('FR', '右前', 1, X, B + 1.02, 2.18, 0.62, 0.50);
      face('W', '前挡', 1, B + 1.02, hz * 0.965, W * 0.86, 0.55, -0.16);
    } else if (k === 'sports') {
      const y = B + 0.585, X = hx * 0.78;
      side('FL', '左侧', -1, X, y, -0.14, 1.0, 0.26); side('FR', '右侧', 1, X, y, -0.14, 1.0, 0.26);
      face('W', '前挡', 1, B + 0.60, hz * 0.33, W * 0.74, 0.68, -0.60);
      face('RW', '后窗', -1, B + 0.60, -hz * 0.42, W * 0.74, 0.70, 0.50);
    } else if (k === 'heli') {
      side('FL', '左窗', -1, 1.14, 0.36, 0.95, 0.92, 0.60); side('FR', '右窗', 1, 1.14, 0.36, 0.95, 0.92, 0.60);
      face('W', '前挡', 1, 0.42, 2.25, 1.30, 0.70, -0.35);
    } else if (k === 'speedboat') {
      face('W', '挡风', 1, B + 0.80, hz * 0.30, W * 0.66, 0.34, -0.46);
    } else if (k === 'cruiser') {
      const X = hx * 0.705, y = B + 1.08, zc = hz * 0.12, len = hz * 0.58;
      side('FL', '左舷窗', -1, X, y, zc, len * 0.48, 0.26); side('FR', '右舷窗', 1, X, y, zc, len * 0.48, 0.26);
      side('RL', '左舷后', -1, X, y, zc - len * 0.52, len * 0.48, 0.26); side('RR', '右舷后', 1, X, y, zc - len * 0.52, len * 0.48, 0.26);
      face('W', '前风挡', 1, y, hz * 0.455, W * 0.62, 0.34, -0.32);
    }
    return out;
  }

  /* ══════════════ 几何辅助 ══════════════ */
  _paneWorld(v, p) { return this.vehicles.localToWorld(v, p.x, p.y, p.z); }
  _local(v, lx, ly, lz) { return this.vehicles.localToWorld(v, lx, ly, lz); }
  // 射线（车身局部）与窗平面求交
  _rayPane(p, o, ld) {
    let t;
    if (p.axis === 'x') {
      if (Math.abs(ld.x) < 1e-4) return null;
      t = (p.x - o.x) / ld.x;
      if (t < -0.05) return null;
      const py = o.y + ld.y * t, pz = o.z + ld.z * t;
      if (Math.abs(py - p.y) > p.h * 0.5 + 0.03 || Math.abs(pz - p.z) > p.w * 0.5 + 0.03) return null;
    } else {
      if (Math.abs(ld.z) < 1e-4) return null;
      t = (p.z - o.z) / ld.z;
      if (t < -0.05) return null;
      const py = o.y + ld.y * t, px = o.x + ld.x * t;
      if (Math.abs(py - p.y) > p.h * 0.5 + 0.07 || Math.abs(px - p.x) > p.w * 0.5 + 0.03) return null;
    }
    return { t };
  }

  _bodyDmg(def) {
    const t = def.type || 'rifle', d = def.damage || 10;
    let m = 0.40;
    if (t === 'sniper') m = 0.72; else if (t === 'shotgun') m = 0.20; else if (t === 'pistol') m = 0.32; else if (t === 'smg') m = 0.34;
    else if ((def.pen || 0) >= 34) m = 0.56;
    return Math.max(2, d * m);
  }
  _glassDmg(def) {
    const t = def.type || 'rifle', d = def.damage || 10;
    if (t === 'shotgun') return Math.max(4, d * 0.36);
    if (t === 'sniper') return d * 1.25;
    if (t === 'pistol') return d * 0.88;
    if (t === 'smg') return d * 0.8;
    return d * 0.95;
  }

  /* ══════════════ 子弹命中（player.js fire() 调用）══════════════ */
  // point: [x,y,z] 命中车体表面点；dir: 子弹飞行方向（THREE.Vector3）；def: 武器定义
  bulletHit(v, point, dir, def, dist = 0) {
    if (!v || !v.rb) return null;
    const d = v.dmg || this._ensure(v); if (!d) return null;
    const px = Array.isArray(point) ? point[0] : point.x, py = Array.isArray(point) ? point[1] : point.y, pz = Array.isArray(point) ? point[2] : point.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    if (d.dead) {        // 打残骸：只冒火花
      this.effects._sparks([px, py, pz], [-dx, -dy, -dz], 6, 0xffd080, 4.6);
      this.sfx.spatial('armor_hit', px, py, pz, { vol: 0.35, maxDist: 30 });
      return { dead: true };
    }
    this.stats.shots++;
    // 世界 → 车身局部（射线起点 = 命中点，方向 = 子弹方向）
    const t = v.rb.translation(), q = v.rb.rotation();
    qInv.set(q.x, q.y, q.z, q.w).invert();
    const o = v3tmp.set(px - t.x, py - t.y, pz - t.z);
    const ld = new THREE.Vector3(dx, dy, dz).applyQuaternion(qInv).normalize();
    // 1) 这条射线穿过的第一块车窗
    let first = null;
    for (const pn of d.panes) { const r = this._rayPane(pn, o, ld); if (r && (!first || r.t < first.t)) first = { p: pn, t: r.t }; }
    if (first && first.t < 1.4) {
      const pn = first.p;
      if (!pn.broken) {
        const gd = this._glassDmg(def);
        pn.hp -= gd;
        const wp = this._paneWorld(v, pn);
        if (pn.hp > 0) {        // 打裂：裂纹贴片 + 玻璃星屑，子弹被挡住
          pn.cracked = true; if (pn.crackMesh) pn.crackMesh.visible = true;
          this.sfx.spatial('glass_hit', wp.x, wp.y, wp.z, { vol: 0.75, maxDist: 45 });
          this.effects._sparks([wp.x, wp.y, wp.z], [dx, dy, dz], 8, 0xcdf2ff, 3.8);
          this.effects._puff([wp.x, wp.y, wp.z], [-dx * 0.4, 0.2, -dz * 0.4], 0xcfeeff, 1, 0.3, 0.34);
          return { glass: pn.key, broken: false, hp: Math.max(0, Math.round(pn.hp)) };
        }
        this._breakPane(v, pn, dir, wp);          // 这一发打碎玻璃 → 子弹继续钻进车里
      }
      // 2) 玻璃已碎 / 刚碎：查座舱里的乘员
      const insideT = Math.max(0, first.t);
      const oc = this._occupantInRay(v, [px, py, pz], dir, 2.9 - insideT * 0.0);
      if (oc) return this._hitOccupant(v, oc, def, dir, pn, 0.85);
      // 3) 穿出对面车窗：把另一侧的窗也打裂 / 打碎
      let nxt = null;
      for (const q2 of d.panes) {
        if (q2 === pn) continue;
        const r = this._rayPane(q2, o, ld);
        if (r && r.t > first.t + 0.04 && r.t < 4.2 && (!nxt || r.t < nxt.t)) nxt = { p: q2, t: r.t };
      }
      if (nxt && !nxt.p.broken) {
        const g2 = nxt.p, wp2 = this._paneWorld(v, g2);
        g2.hp -= this._glassDmg(def) * 0.85;
        if (g2.hp <= 0) this._breakPane(v, g2, dir, wp2);
        else {
          g2.cracked = true; if (g2.crackMesh) g2.crackMesh.visible = true;
          this.sfx.spatial('glass_hit', wp2.x, wp2.y, wp2.z, { vol: 0.55, maxDist: 40 });
          this.effects._sparks([wp2.x, wp2.y, wp2.z], [-dx, -dy, -dz], 5, 0xcdf2ff, 3.0);
        }
      }
      return { glass: pn.key, broken: pn.broken, through: true, occupant: oc ? oc.id : null };
    }
    // 4) 打在车身铁皮上：掉耐久 + 金属火花 + 冲量
    const bd = this._bodyDmg(def);
    this.effects._sparks([px, py, pz], [-dx, -dy, -dz], 8, 0xffd080, 5.0);
    this.effects._puff([px, py, pz], [-dx * 0.3, 0.25, -dz * 0.3], 0x9aa0a6, 1, 0.26, 0.32);
    this.sfx.spatial('armor_hit', px, py, pz, { vol: 0.48, maxDist: 38 });
    if (v.rb && v.rb.applyImpulse) v.rb.applyImpulse({ x: dx * bd * 0.045, y: 0, z: dz * bd * 0.045 }, true);
    const res = this._hurt(v, bd, { type: 'bullet', point: [px, py, pz], dir });
    return { body: true, dmg: bd, ...(res || {}) };
  }

  _breakPane(v, pn, dir, wp, silent = false) {
    if (pn.broken) return;
    pn.broken = true; pn.cracked = true; pn.hp = 0;
    if (pn.mesh) pn.mesh.visible = false;
    if (pn.crackMesh) pn.crackMesh.visible = false;
    if (!wp) wp = this._paneWorld(v, pn);
    this.stats.glassBroken++;
    if (silent) return;
    this.sfx.spatial('glass_break', wp.x, wp.y, wp.z, { vol: 0.9, maxDist: 60 });
    this.effects.glassBurst([wp.x, wp.y, wp.z]);
    const n = pn.axis === 'x' ? [pn.sign, 0.1, 0] : [0, 0.1, pn.sign];
    this.effects._sparks([wp.x, wp.y, wp.z], n, 10, 0xd6f3ff, 4.4);
    this.effects._sparks([wp.x, wp.y, wp.z], [-n[0], -0.35, -n[2]], 8, 0xbfe4ff, 3.2);
  }

  /* ══════════════ 车内乘员 ══════════════ */
  _occupants(v) {
    const out = [];
    const seats = this.vehicles._seats ? this.vehicles._seats(v) : [];
    for (const pa of (v.passengers || [])) {
      const n = pa.n, r = n && n.r;
      if (!r || !r.alive) continue;
      const s = seats[pa.seat] || seats[0]; if (!s) continue;
      out.push({ n, r, id: r.id, seat: s });
    }
    return out;
  }
  _occupantInRay(v, point, dir, maxT) {
    // 乘员（坐着）在座位处占一段竖直圆柱：躯干 y+0.68~1.44（半径 0.42）、头 y+1.44~1.76（半径 0.24）
    const dx = dir.x, dy = dir.y, dz = dir.z;
    let best = null;
    for (const oc of this._occupants(v)) {
      for (let k = 0; k <= 22; k++) {
        const lh = 0.68 + (k / 22) * 1.08;
        const head = lh > 1.44;
        const lim = head ? 0.24 : 0.42;
        const p = this.vehicles.localToWorld(v, oc.seat.x, oc.seat.y + lh, oc.seat.z);
        const vx = p.x - point[0], vy = p.y - point[1], vz = p.z - point[2];
        const tt = vx * dx + vy * dy + vz * dz;
        if (tt < -0.15 || tt > maxT) continue;
        const perp = Math.hypot(vx - dx * tt, vy - dy * tt, vz - dz * tt);
        if (perp > lim) continue;
        if (!best || perp < best.perp - 0.015 || (Math.abs(perp - best.perp) <= 0.015 && tt < best.t)) best = { ...oc, t: tt, perp, hit: [p.x, p.y, p.z], part: head ? 'head' : 'body' };
      }
    }
    return best;
  }
  _hitOccupant(v, oc, def, dir, pane, mul = 0.85) {
    const r = oc.r;
    const base = Math.max(1, Math.round((def.damage || 10) * mul));
    const head = oc.part === 'head';
    const dmg = Math.max(1, Math.round(base * (head ? 2.35 : 1)));
    const part = oc.part;
    const wp = oc.hit || [r.x, r.y + 1.2, r.z];
    // 预先把布娃娃落点挪到车窗/车外（击毙时从破窗甩出去，而不是卡在座椅里）
    const out = pane && pane.axis === 'x'
      ? this.vehicles.localToWorld(v, pane.sign * (v.hx + 0.9), -v.hy + 0.55, oc.seat.z)
      : this.vehicles.localToWorld(v, oc.seat.x + (Math.random() - 0.5) * 0.5, -v.hy + 0.6, pane ? pane.sign * (v.hz + 0.8) : v.hz + 0.8);
    const old = { x: r.x, y: r.y, z: r.z, yaw: r.yaw };
    r.x = out.x; r.y = Math.max(0.2, out.y); r.z = out.z;
    this.effects.bloodSpray(wp, dir, { part, hs: head, heavy: dmg >= 55 });
    const res = this.remote.soloDamage(r.id, dmg, { dir, part, hs: head, dmg, weapon: def, point: wp });
    r.x = old.x; r.y = old.y; r.z = old.z; r.yaw = old.yaw;
    if (!res) return { id: r.id, killed: false };
    this.sfx.play('hit', { vol: 0.85 });
    if (this.hud.hitMarker) this.hud.hitMarker(head, res.killed);
    if (this.hud.damageNumber) this.hud.damageNumber(wp, dmg, head);
    if (res.killed) {
      this.stats.occupantsKilled++;
      this.sfx.play('kill', { vol: 0.9 });
      const rw = def.killReward || 300;
      if (this.player.solo && this.hud.notify) this.hud.notify(`击杀 +$${rw} · 车内乘员被击毙`, 'kill');
      if (this.hud.killfeed) this.hud.killfeed('你', (r.info && r.info.name) || '乘员', (def.cn || '子弹') + ' · 车内', head, true);
    }
    return { id: r.id, killed: res.killed, severed: res.severed, hp: res.hp, dmg, occupiedSeat: oc.n && oc.n.ride ? oc.n.ride.seat : -1 };
  }
  _killOccupants(v, info) {
    const t = v.rb.translation();
    for (const oc of this._occupants(v)) {
      const r = oc.r; if (!r.alive) continue;
      const seatW = this.vehicles.localToWorld(v, oc.seat.x, oc.seat.y, oc.seat.z);
      const dx = seatW.x - t.x, dz = seatW.z - t.z;
      const len = Math.hypot(dx, dz) || 1;
      const dir = new THREE.Vector3(dx / len, 0.35, dz / len);
      const old = { x: r.x, y: r.y, z: r.z };
      r.x = t.x + (dx / len) * (v.hx + 1.2); r.y = Math.max(0.3, t.y + 0.2); r.z = t.z + (dz / len) * (v.hz + 1.2);
      const res = this.remote.soloDamage(r.id, 9999, { dir, part: 'body', dmg: 9999 });
      r.x = old.x; r.y = old.y; r.z = old.z;
      if (res && res.killed) this.stats.occupantsKilled++;
    }
  }

  /* ══════════════ 伤害 / 状态机 ══════════════ */
  _hurt(v, amt, info = {}) {
    const d = v.dmg; if (!d || d.dead || !(amt > 0)) return null;
    if (this.vehicles._isRemote && this.vehicles._isRemote(v)) return null;
    d.hp = Math.max(0, d.hp - amt);
    if (d.hp <= 0) { this._destroy(v, info); return { destroyed: true, hp: 0, state: 'wreck' }; }
    const frac = d.hp / d.hpMax;
    let ev = null;
    if (d.state === 'ok' && frac <= HURT_AT) { d.state = 'hurt'; ev = 'hurt'; }
    if ((d.state === 'hurt' || d.state === 'ok') && frac <= CRIT_AT) { d.state = 'crit'; ev = 'crit'; this._ignite(v); }
    return { hp: Math.round(d.hp), state: d.state, ev };
  }
  _ignite(v) {
    const d = v.dmg; if (d.burning) return;
    d.burning = true; d.state = 'crit';
    const t = v.rb.translation();
    this.sfx.spatial('break_metal', t.x, t.y, t.z, { vol: 0.85, maxDist: 55 });
    if (this.hud.notify) this.hud.notify(`🔥 ${v.name} 起火了！耐久告急 —— 快离开载具！`, 'warn');
    if (this.player.inVehicle === v) { this.sfx.play('deny', { vol: 0.6 }); this.effects.shake = Math.max(this.effects.shake, 0.28); }
  }

  _destroy(v, info) {
    const d = v.dmg; if (!d || d.dead) return;
    d.dead = true; d.state = 'wreck'; d.hp = 0; d.burning = true; d.wreckT = 0;
    this.stats.carsDestroyed++;
    const t = v.rb.translation(), px = t.x, py = t.y + 0.25, pz = t.z;
    // 全车玻璃震碎
    for (const pn of d.panes) if (!pn.broken) this._breakPane(v, pn, null, null, true);
    // 陆车被炸得掀起来（船就地爆炸后由 vehicles.js 负责沉没）
    if (v.rb && !v.boat && v.rb.applyImpulse) {
      const rnd = () => (Math.random() - 0.5) * 2;
      v.rb.applyImpulse({ x: rnd() * v.mass * 1.2, y: v.mass * 2.0, z: rnd() * v.mass * 1.2 }, true);
      if (v.rb.applyTorqueImpulse) v.rb.applyTorqueImpulse({ x: rnd() * v.mass * 0.45, y: rnd() * v.mass * 0.3, z: rnd() * v.mass * 0.45 }, true);
    }
    // 焦黑残骸
    this._char(v);
    // 车内乘员全灭（炸飞）
    this._killOccupants(v, info);
    // 爆炸表现 + 范围伤害：v4.31 交给 HazardSystem（油火火场 / 破片 / 遮挡 / 连锁引爆邻近车辆 / 玩家自伤与击退）
    const p = this.player;
    const hz = p && p.hazard;
    if (p && p.inVehicle === v && this.vehicles.exit) this.vehicles.exit(true, true);
    if (hz && hz.explode) {
      hz.explode({ kind: 'vehicle', x: px, y: Math.max(0.25, py), z: pz, net: false, def: { id: 'vehicle_blast', cn: v.name || '载具爆炸', killReward: 300 } });
    } else if (p && p.alive) {
      this.effects.explosion([px, py, pz], 8.2);
      this.effects.decal([px, 0.02, pz], [0, 1, 0], 'scorch', 3.2);
      this.sfx.spatial('explosion', px, py, pz, { vol: 1.15, maxDist: 125 });
      if (this.physics) {
        this.physics.applyExplosion(px, py + 0.2, pz, 8.6, v.boat ? 6.5 : 8.2);
        this.physics.spawnDebris(px, Math.max(0.35, py), pz, 16, 0x8a8f96, 7.0, 'metal');
        this.physics.spawnDebris(px, Math.max(0.35, py), pz, 8, 0x15181d, 5.6, 'metal');
      }
      const dx = p.pos.x - px, dy = (p.pos.y + 0.9) - py, dz = p.pos.z - pz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 9.5) {
        if (p.applyBlast) p.applyBlast(px, py, pz, 9.5, 8.2);
        const f = Math.pow(Math.max(0, 1 - dist / 9.5), 0.9);
        const dmg = Math.round(16 + 58 * f);
        if (dmg > 0 && p.onHurt) {
          p.onHurt({ dmg, hp: Math.max(0, p.hp - dmg), armor: p.armor, helmet: p.helmet, x: px, z: pz, part: 'body', fromName: v.name, weapon: '', hs: false });
        }
      }
    }
    if (this.hud.notify) this.hud.notify(`💥 ${v.name} 被摧毁！`, 'warn');
  }

  // 车辆焦黑（克隆各网格材质后压暗，不影响其它车）
  _char(v) {
    v.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (o.userData && (o.userData.vehPane || o.userData.isCrack)) { o.visible = false; return; }
      if (v.glass && o.material === v.glass) { o.visible = false; return; }
      const old = o.material;
      if (old.userData && old.userData._charClone) return;
      const m = old.clone();
      if (m.color) m.color.multiplyScalar(0.13);
      if ('roughness' in m) m.roughness = Math.min(1, (m.roughness || 0.5) + 0.3);
      if ('metalness' in m) m.metalness *= 0.4;
      if (m.emissiveIntensity !== undefined) m.emissiveIntensity *= 0.05;
      m.userData = { ...(m.userData || {}), _charClone: true };
      o.material = m;
    });
  }

  /* ══════════════ 爆炸 / 火区 范围伤害（player._explodeDamage 调用）══════════════ */
  areaDamage(x, y, z, radius, maxDmg, isFire = false) {
    if (this._inBlast || !this.vehicles) return;
    this._inBlast = true;
    try {
      for (const v of this.vehicles.vehicles) {
        const d = v.dmg; if (!d || d.dead) continue;
        if (this.vehicles._isRemote && this.vehicles._isRemote(v)) continue;
        const t = v.rb.translation();
        const dist = Math.hypot(t.x - x, t.y - y, t.z - z);
        const R = radius + v.hz * 0.6;
        if (dist > R) continue;
        const f = Math.pow(Math.max(0, 1 - dist / R), 0.85);
        const dmg = Math.max(1, maxDmg * f * (isFire ? 0.5 : 1));
        this.effects._sparks([t.x, t.y + 0.25, t.z], [0, 1, 0], 7, 0xffd080, 4.8);
        this._hurt(v, dmg, { type: isFire ? 'fire' : 'blast', x, y, z });
        // 爆炸震碎靠近爆心的玻璃
        if (!isFire) for (const pn of d.panes) {
          if (pn.broken) continue;
          const wp = this._paneWorld(v, pn);
          const pd = Math.hypot(wp.x - x, wp.y - y, wp.z - z);
          if (pd < radius * 0.62) this._breakPane(v, pn, null, wp);
          else if (pd < radius * 0.95 && !pn.cracked) { pn.cracked = true; if (pn.crackMesh) pn.crackMesh.visible = true; }
        }
      }
    } finally { this._inBlast = false; }
  }

  /* ══════════════ 每帧更新 ══════════════ */
  update(dt, t) {
    const p = this.player;
    for (const v of this.vehicles.vehicles) {
      const d = v.dmg || this._ensure(v); if (!d) continue;
      // 玻璃透明度跟随（v4.13 载客 → v.glass.opacity 降到 0.26，我们同步到各分块玻璃）
      const op = v.glass ? Math.min(v.glass.opacity, v.glassBase || 0.78) : (v.boat ? 0.55 : 0.78);
      for (const pn of d.panes) if (!pn.broken && pn.mat.opacity !== op) pn.mat.opacity = op;
      const t3 = v.rb.translation();
      const remote = this.vehicles._isRemote && this.vehicles._isRemote(v);
      if (remote) { d.prevSp = undefined; continue; }
      if (v.boat && d.dead) { this._sinkFx(v, d, dt, t3); continue; }
      if (d.dead) {
        d.wreckT += dt;
        this._wreckFx(v, d, dt, t3);
        continue;
      }
      if (d.state === 'crit') {
        this._fireFx(v, d, dt, t3);
        d.occT = (d.occT || 0) + dt;
        if (d.occT > 0.7) {         // 起火时车内乘员被熏烧
          d.occT = 0;
          for (const oc of this._occupants(v)) if (oc.r.alive) this.remote.soloDamage(oc.r.id, 6, { quietPain: true });
        }
        d.burnAcc = (d.burnAcc || 0) + dt;
        if (d.burnAcc >= 0.5) { const dd = d.burnAcc; d.burnAcc = 0; this._hurt(v, BURN_DPS * dd, { type: 'fire' }); if (d.dead) continue; }
      } else if (d.state === 'hurt') {
        d.smokeT = (d.smokeT || 0) - dt;
        if (d.smokeT <= 0) {
          d.smokeT = 0.22 + Math.random() * 0.12;
          const fp = this._local(v, 0, -v.hy + 0.72, v.hz * 0.62);
          this.effects._puff([fp.x, fp.y, fp.z], [0, 1.0, 0], d.hp / d.hpMax < 0.5 ? 0x4a4d52 : 0x9aa0a6, 1, 0.42, 0.42);
        }
      }
      // 燃烧区（燃烧瓶火海）烧车
      let inFire = false;
      if (p && p.fireZones) for (const fz of p.fireZones) { if (Math.hypot(t3.x - fz.x, t3.z - fz.z) <= fz.r + 0.6 && Math.abs(t3.y) < 3.0) { inFire = true; break; } }
      if (inFire) {
        d.zoneT = (d.zoneT || 0) + dt;
        if (d.zoneT >= 0.42) { d.zoneT = 0; this._hurt(v, 9, { type: 'fire' }); if (d.dead) continue; }
        if (Math.random() < 0.35) { const fp = this._local(v, (Math.random() - 0.5) * v.hx * 1.2, -v.hy + 0.4, (Math.random() - 0.5) * v.hz); this.effects.embers([fp.x, fp.y, fp.z], 2, 0xff9a30, 0.7); }
      } else d.zoneT = 0;
      // 高速撞击损坏（速度骤降）
      const lv = v.rb.linvel(); const sp = Math.hypot(lv.x, lv.z);
      if (d.crashCd > 0) d.crashCd -= dt;
      if (!v.boat && d.prevSp !== undefined) {
        const dv = d.prevSp - sp;
        if (d.prevSp > 8.5 && dv > 6.5 && d.crashCd <= 0) {
          d.crashCd = 0.8;
          const cdmg = Math.min(72, (dv - 5.5) * 3.4);
          this.stats.crashes++;
          this.sfx.spatial('break_metal', t3.x, t3.y, t3.z, { vol: Math.min(0.9, 0.3 + cdmg / 70), maxDist: 55 });
          this.effects._sparks([t3.x, t3.y + 0.1, t3.z], [0, 1, 0], 12, 0xffd080, 5.6);
          this.effects._puff([t3.x, t3.y + 0.2, t3.z], [0, 0.6, 0], 0xb9b3a8, 2, 0.6, 0.45);
          const intact = d.panes.filter((q) => !q.broken);
          if (cdmg > 15 && intact.length) {
            const q = intact[(Math.random() * intact.length) | 0];
            q.hp -= cdmg * 1.15;
            const wp = this._paneWorld(v, q);
            if (q.hp <= 0) this._breakPane(v, q, null, wp); else { q.cracked = true; if (q.crackMesh) q.crackMesh.visible = true; }
          }
          this._hurt(v, cdmg, { type: 'crash' });
          if (v === this.vehicles.active) {
            if (this.hud.notify) this.hud.notify(`💥 撞车！${v.name} 耐久 -${Math.round(cdmg)}`, 'warn');
            this.effects.shake = Math.max(this.effects.shake, 0.35);
            this.sfx.play('land', { vol: 0.8 });
          }
          if (d.dead) continue;
        }
      }
      d.prevSp = sp;
      // 快艇 / 游艇尾迹浪花
      if (v.boat) this._wakeFx(v, d, dt, t3);
    }
    this._hudUpdate();
  }

  _fireFx(v, d, dt, t3) {
    d.fireT2 = (d.fireT2 || 0) - dt;
    if (d.fireT2 > 0) return;
    d.fireT2 = 0.065;
    const fp = this._local(v, (Math.random() - 0.5) * v.hx * 0.8, -v.hy + 0.72 + Math.random() * 0.2, v.hz * (0.28 + Math.random() * 0.42));
    this.effects.embers([fp.x, fp.y, fp.z], 3, Math.random() < 0.5 ? 0xff8a30 : 0xffc24a, 0.85);
    this.effects._puff([fp.x, fp.y, fp.z], [0, 1, 0], Math.random() < 0.6 ? 0xff6a20 : 0x1c1c1e, 1, 0.64, 0.52);
    if (Math.random() < 0.55) {
      const sp2 = this._local(v, (Math.random() - 0.5) * 0.4, -v.hy + 1.3, v.hz * 0.22);
      this.effects._puff([sp2.x, sp2.y, sp2.z], [0.25, 1.5, 0.1], 0x202124, 1, 1.0, 0.58);
    }
    if (Math.random() < 0.1) this.sfx.spatial('fire', fp.x, fp.y, fp.z, { vol: 0.5, maxDist: 42 });
  }
  _wreckFx(v, d, dt, t3) {
    // 前 14 秒猛烧（火舌 + 黑烟），之后只剩余烟
    if (d.wreckT < 14) { this._fireFx(v, d, dt, t3); return; }
    if (d.wreckT > 40) return;
    d.wreckT2 = (d.wreckT2 || 0) - dt;
    if (d.wreckT2 > 0) return;
    d.wreckT2 = 0.32 + Math.random() * 0.2;
    const sp = this._local(v, (Math.random() - 0.5) * v.hx, -v.hy + 0.9, v.hz * (Math.random() - 0.5));
    this.effects._puff([sp.x, sp.y, sp.z], [0.15, 1.2, 0.05], 0x3a3c40, 1, 0.7, 0.4);
  }
  _sinkFx(v, d, dt, t3) {
    d.sinkFxT = (d.sinkFxT || 0) - dt;
    if (d.sinkFxT > 0) return;
    d.sinkFxT = 0.09;
    const a = Math.random() * 6.28, r = v.hx + 0.5 + Math.random() * 0.5;
    const x = t3.x + Math.cos(a) * r, z = t3.z + Math.sin(a) * r;
    const wy = (this.vehicles._waterY ? this.vehicles._waterY() : -0.75) + 0.05;
    this.effects._puff([x, wy, z], [0, 0.8, 0], 0xdfeef8, 1, 0.55, 0.5);
    if (Math.random() < 0.35) this.effects._sparks([x, wy + 0.1, z], [0, 1, 0], 3, 0xcfeaff, 2.6);
  }
  _wakeFx(v, d, dt, t3) {
    const sp = Math.abs(v.speed || 0);
    if (sp < 2.6) return;
    d.wakeT = (d.wakeT || 0) - dt;
    if (d.wakeT > 0) return;
    d.wakeT = 0.055;
    const st = this._local(v, (Math.random() - 0.5) * v.hx * 1.2, -v.hy - 0.15, -v.hz * (0.98 + Math.random() * 0.12));
    const wy = (this.vehicles._waterY ? this.vehicles._waterY() : -0.75) + 0.05;
    this.effects._puff([st.x, wy, st.z], [0, 0.5, 0], 0xe6f2fa, 1, 0.48 + Math.min(0.5, sp * 0.025), 0.5);
    if (sp > 9 && Math.random() < 0.5) {
      const sd = this._local(v, Math.sign(Math.random() - 0.5) * (v.hx + 0.25), 0, v.hz * 0.45);
      this.effects._sparks([sd.x, wy + 0.08, sd.z], [0, 1, 0], 3, 0xd8f0ff, 2.4);
    }
  }

  /* ══════════════ HUD（驾驶时显示：载具耐久条 + 各车窗状态）══════════════ */
  _buildHud() {
    if (this._hudEl) return;
    const el = document.createElement('div'); el.id = 'veh-hud'; el.className = 'hidden';
    el.innerHTML = `<div class="vh-head"><span class="vh-ico">🚗</span><span class="vh-name"></span><span class="vh-state"></span></div>`
      + `<div class="vh-bar"><i></i></div>`
      + `<div class="vh-foot"><span class="vh-hp"></span><span class="vh-win"></span></div>`;
    document.body.appendChild(el);
    this._hudEl = el;
    this._hudParts = { ico: el.querySelector('.vh-ico'), name: el.querySelector('.vh-name'), state: el.querySelector('.vh-state'), bar: el.querySelector('.vh-bar i'), hp: el.querySelector('.vh-hp'), win: el.querySelector('.vh-win') };
  }
  _hudUpdate() {
    this._buildHud();
    const v = this.vehicles.active;
    const el = this._hudEl;
    if (!v || !v.dmg || !this.player.alive) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
    const d = v.dmg, fr = Math.max(0, d.hp / d.hpMax);
    const stTxt = d.state === 'wreck' ? '💀 报废' : d.state === 'crit' ? '🔥 起火' : d.state === 'hurt' ? '受损' : '完好';
    let win = '';
    for (const pn of d.panes) win += `<i class="vw ${pn.broken ? 'brk' : pn.cracked ? 'crk' : 'ok'}">${pn.label}</i>`;
    const key = `${v.id}|${Math.round(d.hp)}|${d.state}|${win}`;
    if (key === this._hudCache) return;
    this._hudCache = key;
    const P = this._hudParts;
    P.ico.textContent = v.boat ? '🚤' : v.heli ? '🚁' : d.state === 'crit' ? '🔥' : '🚗';
    P.name.textContent = v.name;
    P.state.textContent = stTxt; P.state.className = 'vh-state ' + d.state;
    P.bar.style.width = Math.round(fr * 100) + '%';
    P.bar.parentElement.className = 'vh-bar ' + (d.state === 'ok' ? 'ok' : d.state === 'hurt' ? 'hurt' : 'crit');
    P.hp.textContent = `耐久 ${Math.round(d.hp)} / ${d.hpMax}`;
    P.win.innerHTML = win;
    el.classList.remove('hidden');
  }
}
