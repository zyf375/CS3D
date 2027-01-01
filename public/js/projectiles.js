// v4.30 弹射物引擎 2.0 —— 子弹弹道 / 火箭弹 / 榴弹 统一模拟
//   · 子弹（castBullet）：初速 → 弹道重力下坠（按已飞行距离逐段俯仰）· 200m+ 分段推进 · 穿墙能量衰减 + 花瓣形偏折 · 掠射跳弹（硬质表面反射，最多 1 次）
//   · 火箭弹（RPG-7）：固体火箭发动机推进（初速 42 → 最高 118 m/s）· 轻微重力 · 浓烟 + 火焰尾迹 · 命中即爆（大范围破片/拆墙/气浪）
//   · 榴弹（M79 40mm）：抛物线弹道（重力 9.0）· 命中地面/墙面跳弹 1 次后引信 1 秒起爆 · 直击人物/载具立即起爆
//   · ProjectileEngine：统一管理全部「有体积的弹射物」，每帧做射线步进碰撞（地图静态 / Rapier 动态 / 远程玩家）
import * as THREE from 'three';

/* ----------------------------- 子弹弹道参数 ----------------------------- */
// 各枪型枪口初速（m/s）—— 用于弹道下坠与曳光表现；武器定义里可用 def.muzzleVel 覆盖
export const MUZZLE_VEL = { pistol: 380, smg: 395, shotgun: 420, rifle: 890, sniper: 900, mg: 850, launcher: 0 };
export function bulletSpeed(def) { return def && def.muzzleVel ? def.muzzleVel : (MUZZLE_VEL[def && def.type] || 800); }
// 子弹在水平距离 dist 上的重力下坠（米）：0.5 · g · (d / v0)²
export function bulletDrop(v0, dist, g = 9.81) { const t = dist / Math.max(1, v0); return 0.5 * g * t * t; }
// 硬质表面（可跳弹）：金属 / 集装箱 / 混凝土 / 砖石 / 玻璃
const HARD_MATS = new Set(['metal', 'container', 'concrete', 'brick', 'stone', 'glass', 'steel', 'iron', 'asphalt']);

/* ----------------------------- 子弹弹道模拟 ----------------------------- */
// ctx: { map, physics, remote, meCol } —— 与 player._raycastBullet 相同的依赖
// 返回：{ kind:'world'|'player'|'none', hit?, dyn?, id?, part?, remote?, point?, dist, penFactor, walls[], ricochets[], drop, speed }
// 兼容旧版结构（kind/hit/dyn/walls/dist/penFactor/id/part/point），新增 ricochets（跳弹点）与 drop（下坠米数）。
export function castBullet(ctx, origin, dir, def) {
  const v0 = bulletSpeed(def);
  const g = 9.81;
  const walls = [], ricochets = [];
  const wallsHard = [];
  let o = origin.clone();
  const cur = dir.clone().normalize();
  let penFactor = 1, travel = 0, penPasses = 0, ricocheted = 0;
  const SEG = 58;              // 每段最多推进 58m（分段夹角很小，兼顾精度与性能）
  const MAXR = 250;
  const MAX_PEN = 3;
  const pen = def.pen || 0;
  let seg = 0;

  while (seg++ < 6 && travel < MAXR) {
    // 重力下坠：按已飞行距离给方向叠加俯仰角（d²y/dx² = -g / v0² → slope = -g·s / v0²）
    const slope = -g * travel / (v0 * v0);
    const d = cur.clone(); d.y += slope; d.normalize();
    const step = Math.min(SEG, MAXR - travel);
    const mh = ctx.map.raycast(o, d, step);
    const maxT = mh ? mh.t : step;
    const dh = ctx.physics ? ctx.physics.raycastDynamic(o.x, o.y, o.z, d.x, d.y, d.z, maxT, ctx.meCol || null) : null;
    const dynFirst = dh && (!mh || dh.t < mh.t);
    const rmax = dynFirst ? dh.t : (mh ? mh.t : step);
    const ph = ctx.remote.raycast(o.x, o.y, o.z, d.x, d.y, d.z, rmax);
    if (ph) {
      const td = travel + ph.t;
      return { kind: 'player', id: ph.id, part: ph.part, remote: ph.remote, point: ph.point, dist: td, penFactor, walls, wallsHard, ricochets, drop: bulletDrop(v0, td), speed: v0 };
    }
    if (dynFirst) {
      const pt = [o.x + d.x * dh.t, o.y + d.y * dh.t, o.z + d.z * dh.t];
      const td = travel + dh.t;
      const hitObj = { t: dh.t, point: pt, normal: dh.normal, mat: dh.mat, thickness: 0.12, resist: 0.8, box: null };
      // 载具外壳 / 金属道具：掠射也会跳弹（金属反射）
      const cosI = Math.abs(d.x * dh.normal[0] + d.y * dh.normal[1] + d.z * dh.normal[2]);
      if (ricocheted < 1 && penFactor > 0.3 && cosI < 0.36 && (dh.mat === 'metal' || dh.mat === 'container')) {
        ricochets.push({ point: pt.slice(), normal: dh.normal.slice(), mat: dh.mat });
        reflectDir(d, dh.normal, cur);
        o.set(pt[0] + cur.x * 0.06, pt[1] + cur.y * 0.06, pt[2] + cur.z * 0.06);
        travel = td; penFactor *= 0.5; ricocheted++;
        continue;
      }
      return { kind: 'world', hit: hitObj, dist: td, penFactor, walls, wallsHard, ricochets, drop: bulletDrop(v0, td), speed: v0, dyn: dh.owner };
    }
    if (!mh) {
      // 这一段空飞 → 推进
      o.addScaledVector(d, step);
      travel += step;
      continue;
    }
    const totalDist = travel + mh.t;
    const n = mh.normal || [0, 1, 0];
    const cosI = Math.abs(d.x * n[0] + d.y * n[1] + d.z * n[2]);
    // ── 跳弹：掠射角小（|cos| < 0.40 ≈ 与法线夹角 > 66°）+ 穿透力足够 + 硬质表面 + 最多 1 次 ──
    if (ricocheted < 1 && penFactor > 0.34 && cosI < 0.40 && HARD_MATS.has(mh.mat) && mh.thickness >= 0.05) {
      ricochets.push({ point: mh.point.slice(), normal: n.slice(), mat: mh.mat, dist: totalDist });
      reflectDir(d, n, cur);
      // 跳弹后方向略向上飘（真实跳弹沿表面切线飞出）
      cur.y += 0.035; cur.normalize();
      o.set(mh.point[0] + cur.x * 0.07, mh.point[1] + cur.y * 0.07, mh.point[2] + cur.z * 0.07);
      travel = totalDist; penFactor *= 0.52; ricocheted++;
      // 反射后重新计算下坠基准（用当前高度继续）
      continue;
    }
    const eff = mh.thickness * mh.resist;
    const nextPen = penFactor * Math.max(0, 1 - eff / Math.max(0.01, pen)) * 0.8;
    if (pen <= 0 || nextPen < 0.08) {
      return { kind: 'world', hit: mh, dist: totalDist, penFactor, walls, wallsHard, ricochets, drop: bulletDrop(v0, totalDist), speed: v0 };
    }
    // 穿过这堵墙：记录 + 轻微偏折（花瓣形弹道）
    walls.push(mh);
    wallsHard.push(HARD_MATS.has(mh.mat) && mh.mat !== 'glass');
    penFactor = nextPen;
    cur.x += (Math.random() - 0.5) * 0.055; cur.y += (Math.random() - 0.5) * 0.03; cur.z += (Math.random() - 0.5) * 0.055; cur.normalize();
    o.set(mh.point[0] + d.x * (mh.thickness + 0.06), mh.point[1] + d.y * (mh.thickness + 0.06), mh.point[2] + d.z * (mh.thickness + 0.06));
    travel = totalDist + mh.thickness + 0.06;
    if (++penPasses >= MAX_PEN) break;
  }
  return { kind: 'none', walls, wallsHard, ricochets, dist: travel, penFactor, drop: bulletDrop(v0, travel), speed: v0 };
}

function reflectDir(d, n, out) {
  const dot = d.x * n[0] + d.y * n[1] + d.z * n[2];
  out.set(d.x - 2 * dot * n[0], d.y - 2 * dot * n[1], d.z - 2 * dot * n[2]);
  if (out.lengthSq() < 1e-6) out.set(d.x, d.y, d.z);
  out.normalize();
  return out;
}

/* ----------------------------- 弹射物（火箭 / 榴弹） ----------------------------- */
export const PROJECTILE_CFG = {
  rocket: { speed0: 42, maxSpeed: 118, accel: 150, gravity: 1.5, maxLife: 5.5, meshR: 0.1, trail: 0.022, smokeColor: 0xd6d3cc, directMul: 1.0 },
  gl: { speed0: 58, gravity: 9.0, maxLife: 5.0, fuse: 1.05, restitution: 0.34, bounceMin: 4.5, meshR: 0.06, trail: 0.05, smokeColor: 0xcfccc6, directMul: 1.35 },
};

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

export class ProjectileEngine {
  constructor(opts = {}) {
    this.engine = opts.engine || null;
    this.scene = opts.scene || (this.engine && this.engine.scene);
    this.map = opts.map || null;
    this.physics = opts.physics || null;
    this.remote = opts.remote || null;
    this.effects = opts.effects || null;
    this.sfx = opts.sfx || null;
    this.player = opts.player || null;
    this.onExplode = opts.onExplode || null;   // (kind, x, y, z, def, p, info) => void
    this.list = [];
    this._mats = {};
    this.stats = { spawned: 0, exploded: 0, bounces: 0, byKind: {} };
  }

  _mat(k, color, rough = 0.6, metal = 0.5, emissive = null) {
    if (!this._mats[k]) {
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 2.2; }
      this._mats[k] = m;
    }
    return this._mats[k];
  }

  /* 火箭弹（RPG-7）世界模型：超口径空心装药战斗部 + 火箭增程发动机尾部喷焰 */
  _buildRocketMesh() {
    const g = new THREE.Group();
    const body = this._mat('r_body', 0x4b5a3c, 0.55, 0.35);
    const metal = this._mat('r_metal', 0x8f949a, 0.35, 0.85);
    const dark = this._mat('r_dark', 0x25272b, 0.5, 0.6);
    const cone = this._mat('r_cone', 0x5b6b48, 0.5, 0.3);
    const glow = this._mat('r_glow', 0xffb040, 0.3, 0.1, 0xff7a1a);
    // 战斗部（前端锥体 + 引信尖）
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.085, 0.22, 16), cone); w.rotation.x = Math.PI / 2; w.position.z = -0.17; g.add(w);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.03, 0.09, 12), dark); tip.rotation.x = Math.PI / 2; tip.position.z = -0.325; g.add(tip);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 12), metal); neck.rotation.x = Math.PI / 2; neck.position.z = -0.04; g.add(neck);
    // 火箭发动机管体
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 14), body); tube.rotation.x = Math.PI / 2; tube.position.z = 0.15; g.add(tube);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.004, 6, 14), metal); r.position.z = 0.02 + i * 0.12; g.add(r); }
    // 尾翼 ×4
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.075, 0.11), dark);
      const a = i * Math.PI / 2 + Math.PI / 4;
      f.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.28); f.rotation.z = a + Math.PI / 2; g.add(f);
    }
    // 尾部喷口 + 喷焰
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, 0.06, 14), dark); noz.rotation.x = Math.PI / 2; noz.position.z = 0.35; g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 10, 1, true), glow); fl.rotation.x = -Math.PI / 2; fl.position.z = 0.52; g.add(fl);
    fl.material.side = THREE.DoubleSide; fl.material.transparent = true; fl.material.opacity = 0.85;
    g.userData.flame = fl;
    g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    return g;
  }

  /* 40mm 榴弹：黄铜弹壳 + 橄榄绿弹体 + 银色弹带 */
  _buildGLMesh() {
    const g = new THREE.Group();
    const brass = this._mat('gl_brass', 0xc79a3a, 0.35, 0.9);
    const olive = this._mat('gl_olive', 0x55663f, 0.55, 0.25);
    const silver = this._mat('gl_silver', 0xc2c7cd, 0.25, 0.95);
    const dark = this._mat('gl_dark', 0x22252a, 0.5, 0.6);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.09, 12), brass); shell.rotation.x = Math.PI / 2; shell.position.z = 0.045; g.add(shell);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.012, 12), silver); band.rotation.x = Math.PI / 2; band.position.z = -0.005; g.add(band);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.021, 0.12, 12), olive); head.rotation.x = -Math.PI / 2; head.position.z = -0.06; g.add(head);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.022, 8), dark); fuse.rotation.x = Math.PI / 2; fuse.position.z = -0.125; g.add(fuse);
    g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    return g;
  }

  // 发射：def.ptype = 'rocket' | 'gl'；origin/dir 为世界坐标
  spawn(def, origin, dir, opts = {}) {
    const kind = def.ptype || 'gl';
    const P = PROJECTILE_CFG[kind] || PROJECTILE_CFG.gl;
    const mesh = kind === 'rocket' ? this._buildRocketMesh() : this._buildGLMesh();
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), _v1.copy(dir).normalize());
    this.scene.add(mesh);
    const v0 = P.speed0;
    const vel = dir.clone().normalize().multiplyScalar(v0);
    // 继承玩家水平速度（跑动中发射更真实）
    if (this.player && this.player.vel && opts.inheritVel !== false) { vel.x += this.player.vel.x * 0.25; vel.z += this.player.vel.z * 0.25; }
    const p = {
      kind, def, cfg: P, mesh,
      pos: origin.clone(), vel, dir: dir.clone().normalize(),
      speed: v0, age: 0, bounces: 0,
      fuse: kind === 'gl' ? (def.fuse || 3.0) : Infinity,
      radius: def.radius || (kind === 'rocket' ? 9.5 : 5.6),
      damage: def.damage || (kind === 'rocket' ? 320 : 140),
      owner: opts.owner || null,
      alive: true, _trailT: 0, _whistleT: 0, _spawnPos: origin.clone(),
    };
    this.list.push(p);
    this.stats.spawned++;
    this.stats.byKind[kind] = (this.stats.byKind[kind] || 0) + 1;
    return p;
  }

  update(dt, time) {
    if (!this.list.length) return;
    const step = Math.min(dt, 0.05);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (!p.alive) { this.list.splice(i, 1); continue; }
      this._step(p, step, time);
    }
  }

  _step(p, dt, time) {
    const P = p.cfg;
    p.age += dt;
    // 引信（榴弹首次跳弹后 / 超时）
    if (p.fuse !== Infinity) {
      p.fuse -= dt;
      if (p.fuse <= 0) { this._detonate(p, p.pos.x, p.pos.y, p.pos.z, [0, 1, 0], { timedOut: true }); return; }
    }
    if (p.age > P.maxLife) { this._detonate(p, p.pos.x, p.pos.y, p.pos.z, [0, 1, 0], { timedOut: true }); return; }

    // 推进 / 重力
    if (p.kind === 'rocket') {
      // 固体火箭发动机：沿弹轴加速到最大速度；轻微下坠
      if (p.speed < P.maxSpeed) {
        p.speed = Math.min(P.maxSpeed, p.speed + P.accel * dt);
        // 弹轴按当前速度方向微调
        p.dir.copy(p.vel).normalize();
        p.vel.copy(p.dir).multiplyScalar(p.speed);
      }
      p.vel.y -= P.gravity * dt;
      // 发动机尾焰闪烁
      if (p.mesh.userData.flame) { const f = p.mesh.userData.flame; f.scale.setScalar(0.75 + Math.random() * 0.55); f.material.opacity = 0.6 + Math.random() * 0.35; }
    } else {
      p.vel.y -= P.gravity * dt;
    }

    // 位移 & 碰撞（射线步进）
    _v1.copy(p.vel).multiplyScalar(dt);
    const dist = _v1.length();
    if (dist > 1e-5) {
      _v2.copy(_v1).multiplyScalar(1 / dist);
      const ox = p.pos.x, oy = p.pos.y, oz = p.pos.z;
      const mh = this.map ? this.map.raycast({ x: ox, y: oy, z: oz }, _v2, dist) : null;
      const maxT = mh ? mh.t : dist;
      const dh = this.physics ? this.physics.raycastDynamic(ox, oy, oz, _v2.x, _v2.y, _v2.z, maxT, null) : null;
      const dynFirst = dh && (!mh || dh.t < mh.t);
      const rmax = dynFirst ? dh.t : (mh ? mh.t : dist);
      const ph = this.remote ? this.remote.raycast(ox, oy, oz, _v2.x, _v2.y, _v2.z, rmax) : null;
      if (ph) {
        // 直击人物：立即起爆（火箭直击 / 榴弹直击）
        const hp = [ox + _v2.x * ph.t, oy + _v2.y * ph.t, oz + _v2.z * ph.t];
        this._detonate(p, hp[0], hp[1], hp[2], [-_v2.x, -_v2.y, -_v2.z], { directId: ph.id, directPart: ph.part, directPoint: hp });
        return;
      }
      if (dynFirst) {
        const hp = [ox + _v2.x * dh.t, oy + _v2.y * dh.t, oz + _v2.z * dh.t];
        const n = dh.normal || [0, 1, 0];
        const owner = dh.owner || {};
        const isVeh = owner.kind === 'vehicle';
        if (p.kind === 'rocket' || isVeh) {
          this._detonate(p, hp[0], hp[1], hp[2], n, { hitKind: owner.kind });
          return;
        }
        // 榴弹打到道具/载具：跳弹
        p.pos.set(hp[0] + n[0] * 0.08, hp[1] + n[1] * 0.08, hp[2] + n[2] * 0.08);
        this._bounce(p, n, dh.mat);
        return;
      }
      if (mh) {
        const n = mh.normal || [0, 1, 0];
        const hp = [mh.point[0], mh.point[1], mh.point[2]];
        if (p.kind === 'rocket') {
          this._detonate(p, hp[0], hp[1], hp[2], n, { mat: mh.mat, hitBox: mh.box });
          return;
        }
        // 榴弹：第一次触地/墙 → 跳弹（并缩短引信）；第二次直接起爆
        p.pos.set(hp[0] + n[0] * 0.08, hp[1] + n[1] * 0.08, hp[2] + n[2] * 0.08);
        this._bounce(p, n, mh.mat);
        return;
      }
    }

    // 无碰撞：移动
    p.pos.addScaledVector(p.vel, dt);
    // 落水 / 掉出世界
    if (p.pos.y < 0.12 && p.kind === 'rocket') { this._detonate(p, p.pos.x, 0.2, p.pos.z, [0, 1, 0], { water: true }); return; }
    if (p.pos.y < -2) { this._detonate(p, p.pos.x, Math.max(0.2, p.pos.y), p.pos.z, [0, 1, 0], { water: true }); return; }

    // 同步模型位置与朝向
    p.mesh.position.copy(p.pos);
    if (p.speed > 0.1) {
      const vn = _v1.copy(p.vel).normalize();
      p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), vn);
    }
    p.dir.copy(_v1.copy(p.vel).normalize());

    // 尾迹
    p._trailT -= dt;
    if (p._trailT <= 0 && this.effects) {
      p._trailT = P.trail;
      if (p.kind === 'rocket') {
        this.effects._puff([p.pos.x - p.dir.x * 0.32, p.pos.y - p.dir.y * 0.32, p.pos.z - p.dir.z * 0.32], [0, 0.35, 0], P.smokeColor, 1, 0.55, 0.4);
        if (Math.random() < 0.55) this.effects._puff([p.pos.x - p.dir.x * 0.42, p.pos.y - p.dir.y * 0.42, p.pos.z - p.dir.z * 0.42], [0, 0.2, 0], 0xffa850, 1, 0.34, 0.55);
      } else {
        this.effects._puff([p.pos.x, p.pos.y, p.pos.z], [0, 0.25, 0], P.smokeColor, 1, 0.18, 0.16);
      }
    }
  }

  _bounce(p, n, mat) {
    const P = p.cfg;
    const vn = p.vel.x * n[0] + p.vel.y * n[1] + p.vel.z * n[2];
    if (vn < 0) {
      p.vel.x -= (1 + P.restitution) * vn * n[0];
      p.vel.y -= (1 + P.restitution) * vn * n[1];
      p.vel.z -= (1 + P.restitution) * vn * n[2];
    }
    p.vel.multiplyScalar(0.92);
    p.bounces++;
    this.stats.bounces++;
    const sp = p.vel.length();
    if (this.effects) {
      this.effects.impact([p.pos.x, p.pos.y, p.pos.z], n, mat || 'concrete');
    }
    if (this.sfx) this.sfx.spatial('bounce', p.pos.x, p.pos.y, p.pos.z, { vol: 0.8, maxDist: 45, rate: 0.8 });
    if (p.bounces >= 2 || sp < P.bounceMin) { this._detonate(p, p.pos.x, p.pos.y, p.pos.z, n, { bounces: p.bounces }); return; }
    // 首次跳弹：开始引信倒计时（1.05 秒后起爆）
    p.fuse = Math.min(p.fuse, P.fuse);
    p.speed = sp;
  }

  _detonate(p, x, y, z, normal, info = {}) {
    p.alive = false;
    const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1);
    if (p.mesh) { this.scene.remove(p.mesh); }
    this.stats.exploded++;
    if (this.onExplode) {
      this.onExplode(p.kind, x, y, z, p.def, p, Object.assign({ normal, radius: p.radius, damage: p.damage, directMul: p.cfg.directMul || 1 }, info));
    }
  }

  clear() {
    for (const p of this.list) { if (p.mesh) this.scene.remove(p.mesh); p.alive = false; }
    this.list.length = 0;
  }

  count() { return this.list.length; }
  debugList() { return this.list.map((p) => ({ kind: p.kind, x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(1), z: +p.pos.z.toFixed(1), speed: +p.speed.toFixed(1), age: +p.age.toFixed(2), fuse: p.fuse === Infinity ? -1 : +p.fuse.toFixed(2), bounces: p.bounces })); }
}
