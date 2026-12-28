// 真实物理引擎层（Rapier3D · WASM，离线内置在 public/vendor/rapier/）
// 负责：静态世界碰撞、胶囊角色控制器（自动上台阶/贴地/滑动/推箱子）、动态刚体（木箱/高箱/油桶）、
//       投掷物刚体（会弹跳/滚动）、弹壳与爆炸碎屑、关节人体布娃娃（11 刚体 + 10 关节）、爆炸冲击波
import * as THREE from 'three';
import RAPIER from 'rapier';

export const GRAVITY = 16.0;                                   // 世界重力 m/s²（约 1.6g，接近 CS 的跳跃节奏；改 9.81 即纯地球重力）
export const CHAR_R = 0.34, CHAR_HALF = 0.55, CHAR_OFFSET = 0.02;   // 角色胶囊：半径 0.34m，总高 1.78m
const CHAR_CO = CHAR_HALF + CHAR_R;                           // 胶囊中心离地高度

const _v = { x: 0, y: 0, z: 0 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* 布娃娃骨架：站姿模型局部坐标（脚底 y=0，面朝 -Z），11 个刚体 */
const RAG_PARTS = [
  { n: 'pelvis', t: 'box', hx: 0.16, hy: 0.09, hz: 0.11, m: 11, p: [0, 0.95, 0], c: 'pants' },
  { n: 'chest', t: 'box', hx: 0.185, hy: 0.20, hz: 0.115, m: 20, p: [0, 1.30, 0], c: 'body' },
  { n: 'head', t: 'ball', r: 0.145, m: 5, p: [0, 1.63, 0], c: 'head' },
  { n: 'uarmL', t: 'cap', hh: 0.095, r: 0.052, m: 3.0, p: [-0.27, 1.295, 0], c: 'body' },
  { n: 'uarmR', t: 'cap', hh: 0.095, r: 0.052, m: 3.0, p: [0.27, 1.295, 0], c: 'body' },
  { n: 'larmL', t: 'cap', hh: 0.09, r: 0.046, m: 2.2, p: [-0.28, 1.015, 0], c: 'body' },
  { n: 'larmR', t: 'cap', hh: 0.09, r: 0.046, m: 2.2, p: [0.28, 1.015, 0], c: 'body' },
  { n: 'ulegL', t: 'cap', hh: 0.12, r: 0.082, m: 8.0, p: [-0.115, 0.68, 0], c: 'pants' },
  { n: 'ulegR', t: 'cap', hh: 0.12, r: 0.082, m: 8.0, p: [0.115, 0.68, 0], c: 'pants' },
  { n: 'llegL', t: 'cap', hh: 0.125, r: 0.068, m: 5.0, p: [-0.115, 0.27, 0], c: 'pants' },
  { n: 'llegR', t: 'cap', hh: 0.125, r: 0.068, m: 5.0, p: [0.115, 0.27, 0], c: 'pants' },
];
/* 关节：世界（模型局部）锚点 + 类型。spherical 球铰（肩/髋/颈/腰/肘），revolute 铰链（膝，绕 X 轴） */
const RAG_JOINTS = [
  ['pelvis', 'chest', [0, 1.095, 0], 'spherical'],
  ['chest', 'head', [0, 1.50, 0], 'spherical'],
  ['chest', 'uarmL', [-0.235, 1.45, 0], 'spherical'],
  ['chest', 'uarmR', [0.235, 1.45, 0], 'spherical'],
  ['uarmL', 'larmL', [-0.285, 1.15, 0], 'spherical'],
  ['uarmR', 'larmR', [0.285, 1.15, 0], 'spherical'],
  ['pelvis', 'ulegL', [-0.115, 0.875, 0], 'spherical'],
  ['pelvis', 'ulegR', [0.115, 0.875, 0], 'spherical'],
  ['ulegL', 'llegL', [-0.115, 0.465, 0], 'revolute'],
  ['ulegR', 'llegR', [0.115, 0.465, 0], 'revolute'],
];
const RAG_COLORS = {
  T:  { body: 0xb3854f, pants: 0x5d4c38, vest: 0x6b5233, head: 0x2a2622, helm: 0x8f2f24, accent: 0xffa040 },
  CT: { body: 0x35526f, pants: 0x232f3d, vest: 0x1c2835, head: 0xe2b48c, helm: 0x2a3644, accent: 0x4fc3ff },
};

export class Physics {
  constructor() {
    this.ready = false;
    this.props = [];        // 动态道具（木箱 / 高箱 / 油桶）
    this.grenades = [];     // 飞行中的投掷物刚体
    this.debris = [];       // 爆炸碎屑
    this.casings = [];      // 弹壳
    this.ragdolls = [];     // 布娃娃
    this.vehicles = [];     // 载具（{ rb, mass, ref }）
    this.onPreStep = null;  // 每个物理子步前回调（载具驱动）
    this.onPostStep = null; // 物理步进后回调（载具视觉同步 / 撞击检测）
    this.bodyOwner = new Map();   // collider.handle → { kind, ref }
    this.acc = 0;
    this._step = 1 / 60;
  }

  /* ================================ 初始化 ================================ */
  async init(scene, map) {
    if (typeof RAPIER.init === 'function') await RAPIER.init();
    this.R = RAPIER;
    this.scene = scene; this.map = map;
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = this._step;
    this.world = world;
    this.eventQueue = new RAPIER.EventQueue(true);

    // 地面（顶面 y=0 · v2.1：按世界半径 cityHalf 扩到覆盖 720m 大地图 · v2.5：在 6 个地下入口楼梯井处铺砖挖洞）
    const __gh = (map.cityHalf || 82) + 20;
    const __ghHoles = (map.underground && map.underground.holes) || [];
    if (!__ghHoles.length) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(__gh, 0.5, __gh).setTranslation(0, -0.5, 0).setFriction(1.0).setRestitution(0.02));
    } else {
      const xs = new Set([-__gh, __gh]), zs = new Set([-__gh, __gh]);
      for (const h of __ghHoles) { xs.add(Math.max(-__gh, Math.min(__gh, h.x0))); xs.add(Math.max(-__gh, Math.min(__gh, h.x1))); zs.add(Math.max(-__gh, Math.min(__gh, h.z0))); zs.add(Math.max(-__gh, Math.min(__gh, h.z1))); }
      const XA = [...xs].sort((a, b) => a - b), ZA = [...zs].sort((a, b) => a - b);
      for (let i = 0; i < XA.length - 1; i++) for (let j = 0; j < ZA.length - 1; j++) {
        const x0 = XA[i], x1 = XA[i + 1], z0 = ZA[j], z1 = ZA[j + 1];
        if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4) continue;
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        if (__ghHoles.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) continue;   // 洞口不铺
        world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 0.5, (z1 - z0) / 2).setTranslation(cx, -0.5, cz).setFriction(1.0).setRestitution(0.02));
      }
      this._groundTiles = (XA.length - 1) * (ZA.length - 1);
    }

    // 静态世界：墙体 / 立柱 / 集装箱 / 路障（地图里 dyn=true 的交给动态刚体）
    for (const b of map.colliders) {
      if (b.dyn || b.noRapier) continue;   // v2.8：高架楼梯踏步改由 rampCols 隐形斜坡承担物理碰撞
      const hx = (b.maxX - b.minX) / 2, hy = (b.maxY - b.minY) / 2, hz = (b.maxZ - b.minZ) / 2;
      const cd = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2)
        .setFriction(0.8).setRestitution(0.05);
      const col = world.createCollider(cd);
      this.bodyOwner.set(col.handle, { kind: 'static', ref: b });
      b._rcol = col;      // v2.0：记住静态碰撞的 Rapier 句柄（可破坏墙体 / 掩体被摧毁时要移除）
    }

    // v2.8：旋转碰撞板（高架人行楼梯的隐形斜坡 · 胶囊角色控制器平滑上下 29.2° 斜面）
    for (const rp of (map.rampCols || [])) {
      const cd = RAPIER.ColliderDesc.cuboid(rp.hx, rp.hy, rp.hz).setTranslation(rp.x, rp.y, rp.z)
        .setRotation({ x: rp.qx, y: rp.qy, z: rp.qz, w: rp.qw }).setFriction(0.92).setRestitution(0.0);
      const col = world.createCollider(cd);
      this.bodyOwner.set(col.handle, { kind: 'static' });
    }

    // 动态道具：木箱 / 高箱（木，可被推动、打飞）、油桶（钢，能滚）
    for (const pr of (map.dynamicProps || [])) {
      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pr.x, pr.y, pr.z)
        .setLinearDamping(0.12).setAngularDamping(pr.shape === 'cyl' ? 0.25 : 0.6)
        .setCcdEnabled(false);
      const rb = world.createRigidBody(rbDesc);
      let cd;
      if (pr.shape === 'box') cd = RAPIER.ColliderDesc.cuboid(pr.hx, pr.hy, pr.hz);
      else if (pr.shape === 'cyl') cd = RAPIER.ColliderDesc.cylinder(pr.hy, pr.hx);
      else cd = RAPIER.ColliderDesc.ball(pr.r);
      cd.setMass(pr.mass).setFriction(pr.friction ?? 0.72).setRestitution(pr.restitution ?? 0.08)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      const col = world.createCollider(cd, rb);
      const prop = { kind: pr.kind, mat: pr.mat || 'wood', mesh: pr.mesh, rb, col, mass: pr.mass, home: { x: pr.x, y: pr.y, z: pr.z }, prevSpeed: 0 };
      this.bodyOwner.set(col.handle, { kind: 'prop', ref: prop });
      this.props.push(prop);
    }
    this.ready = true;
  }

  /* ============================== 角色控制器 ============================== */
  createCharacter(x, y, z) {
    const R = this.R, world = this.world;
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + CHAR_CO, z));
    const col = world.createCollider(R.ColliderDesc.capsule(CHAR_HALF, CHAR_R).setFriction(0.0), body);
    const ctrl = world.createCharacterController(CHAR_OFFSET);
    ctrl.enableAutostep(0.42, 0.18, true);      // 自动跨上 ≤0.42m 的台阶（路障边缘、瓦砾）
    ctrl.enableSnapToGround(0.45);              // 下坡/下台阶贴地，不飘
    ctrl.setMaxSlopeClimbAngle(52 * Math.PI / 180);
    ctrl.setMinSlopeSlideAngle(36 * Math.PI / 180);
    ctrl.setSlideEnabled(true);                 // 斜向撞墙沿墙滑动
    ctrl.setApplyImpulsesToDynamicBodies(true); // 走路能推开木箱/油桶
    ctrl.setCharacterMass(82);
    this.bodyOwner.set(col.handle, { kind: 'character' });
    return { body, col, ctrl };
  }
  teleportCharacter(ch, x, y, z) {
    ch.body.setTranslation({ x, y: y + CHAR_CO, z }, true);
    ch.body.setNextKinematicTranslation({ x, y: y + CHAR_CO, z });
  }
  // 期望位移 (dx,dy,dz) → 求解碰撞后的实际位移。返回 {x,y,z,grounded,ceil}
  moveCharacter(ch, dx, dy, dz) {
    // 向上运动（跳跃 / 被爆炸掀飞）时关闭贴地吸附，否则会被立刻拉回地面、气浪击退失效
    ch.ctrl.enableSnapToGround(dy > 0.0005 ? 0.02 : 0.45);
    ch.ctrl.computeColliderMovement(ch.col, { x: dx, y: dy, z: dz });
    const m = ch.ctrl.computedMovement();
    const t = ch.body.translation();
    let nx = t.x + m.x, ny = t.y + m.y, nz = t.z + m.z;
    // v2.7 静止防抖：Rapier 角色控制器在个别 0.15m 薄楼板（如东岸国际银行 / 奥体媒体中心 / 野战医院）上静止时，
    // 贴地吸附偶尔会把「地面」误判成楼板下方 15cm 的地面 → 脚底 0.17↔0.02 以 20Hz 来回抖。
    // 判定：上一帧贴地 + 没有纵向意图 + 横向几乎没动，却被往下压了 >6cm → 当作误判，保持原高度。
    if (dy <= 0.0005 && ch._grounded && (t.y - ny) > 0.06 && Math.hypot(m.x, m.z) < 0.02) ny = t.y;
    //  kinematic 刚体在 world.step 时会被 nextKinematicTranslation 覆盖，两个都要写
    ch.body.setTranslation({ x: nx, y: ny, z: nz }, true);
    ch.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    const grounded = dy <= 0.0005 && ch.ctrl.computedGrounded();
    ch._grounded = grounded;
    return {
      x: nx, y: ny - CHAR_CO, z: nz,
      // Rapier 在向上运动的第一步仍可能报告 grounded=true（起跳/被掀飞瞬间），这里按位移方向兜底
      grounded,
      ceil: dy > 0 && m.y < dy - 1e-4,
    };
  }
  // 射线（只打动态物体：木箱/油桶/投掷物/布娃娃），返回 {t, mat, owner, normal} 或 null
  raycastDynamic(ox, oy, oz, dx, dy, dz, maxToi, excludeCollider = null) {
    if (!this.ready) return null;
    const ray = new this.R.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz });
    const hit = this.world.castRayAndGetNormal(ray, maxToi, true, undefined, undefined, excludeCollider || undefined);
    if (!hit) return null;
    const owner = this.bodyOwner.get(hit.collider.handle) || { kind: 'unknown' };
    // 远程玩家的碰撞胶囊交给 remote.raycast（按头/身/腿分段判定）；布娃娃不挡子弹；静态/自身跳过
    if (owner.kind === 'static' || owner.kind === 'character' || owner.kind === 'remote' || owner.kind === 'ragdoll') return null;
    const n = hit.normal || { x: 0, y: 1, z: 0 };
    return { t: hit.timeOfImpact, normal: [n.x, n.y, n.z], owner, mat: owner.kind === 'prop' ? owner.ref.mat : owner.kind === 'ragdoll' ? 'flesh' : 'metal' };
  }

  /* ============================ 远程玩家碰撞胶囊 ============================ */
  createRemoteBody() {
    const R = this.R, world = this.world;
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -80, 0));
    const col = world.createCollider(R.ColliderDesc.capsule(0.5, 0.3).setFriction(0.2), body);
    this.bodyOwner.set(col.handle, { kind: 'remote' });
    return { body, col };
  }
  syncRemoteBody(rb, x, y, z, alive) {
    if (!rb) return;
    const ty = alive ? y + 0.82 : -80;
    rb.body.setTranslation({ x, y: ty, z }, true);
    rb.body.setNextKinematicTranslation({ x, y: ty, z });
  }
  removeRemoteBody(rb) {
    if (!rb) return;
    this.bodyOwner.delete(rb.col.handle);
    this.world.removeRigidBody(rb.body);
  }

  /* ============================== 投掷物刚体 ============================== */
  /* ══════════════ v2.0：运行时静态碰撞（搭建的掩体 / 任何后加 AABB 碰撞）══════════════ */
  addStaticCollider(box) {
    if (!this.ready || !this.world) return null;
    const R = this.R;
    const hx = (box.maxX - box.minX) / 2, hy = (box.maxY - box.minY) / 2, hz = (box.maxZ - box.minZ) / 2;
    if (hx <= 0 || hy <= 0 || hz <= 0) return null;
    const cd = R.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2)
      .setFriction(0.85).setRestitution(0.04);
    const col = this.world.createCollider(cd);
    this.bodyOwner.set(col.handle, { kind: 'static', ref: box });
    box._rcol = col;
    return col;
  }

  removeStaticCollider(col) {
    if (!this.ready || !this.world || !col) return;
    try { this.bodyOwner.delete(col.handle); this.world.removeCollider(col, true); } catch (e) {}
  }

  createGrenade(mesh, pos, vel, kind = 'he') {
    const R = this.R, world = this.world;
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinvel(vel.x, vel.y, vel.z)
      .setLinearDamping(0.12).setAngularDamping(0.55)
      .setCcdEnabled(true)                       // 高速防穿墙（连续碰撞检测）
      .setCanSleep(true));
    const cd = R.ColliderDesc.ball(0.06).setMass(kind === 'molotov' ? 0.55 : 0.38)
      .setRestitution(kind === 'he' ? 0.36 : kind === 'flash' ? 0.3 : 0.12)
      .setFriction(kind === 'he' ? 0.55 : 0.75)
      .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    const col = world.createCollider(cd, rb);
    rb.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 14 }, true);
    const ent = { kind, mesh, rb, col, pos: new THREE.Vector3().copy(pos), prevSpeed: 0, bounce: 0, active: true };
    this.bodyOwner.set(col.handle, { kind: 'grenade', ref: ent });
    this.grenades.push(ent);
    return ent;
  }
  removeGrenade(ent) {
    if (!ent || !ent.active) return;
    ent.active = false;
    this.bodyOwner.delete(ent.col.handle);
    this.world.removeRigidBody(ent.rb);
    const i = this.grenades.indexOf(ent); if (i >= 0) this.grenades.splice(i, 1);
  }

  /* ============================== 弹壳 / 碎屑 ============================== */
  ejectCasing(pos, right, fwd, big = false, inheritVel = null) {
    if (!this.ready || !this._brass) {
      this._brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.32 });
    }
    const R = this.R, world = this.world;
    const len = big ? 0.05 : 0.028, rad = big ? 0.013 : 0.0105;
    const mesh = new THREE.Mesh(this._casingGeo || (this._casingGeo = new THREE.CylinderGeometry(1, 1, 1, 8)), this._brass);
    mesh.scale.set(rad, len, rad); mesh.rotation.order = 'YXZ';
    mesh.position.copy(pos); this.scene.add(mesh);
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinvel(right.x * (1.7 + Math.random() * 0.7) + fwd.x * -0.3 + (inheritVel ? inheritVel.x * 0.5 : 0),
        (big ? 2.1 : 1.5) + Math.random() * 0.5,
        right.z * (1.7 + Math.random() * 0.7) + fwd.z * -0.3 + (inheritVel ? inheritVel.z * 0.5 : 0))
      .setAngvel({ x: Math.random() * 26 - 13, y: Math.random() * 20 - 10, z: Math.random() * 26 - 13 })
      .setLinearDamping(0.15).setAngularDamping(0.6)
      .setCcdEnabled(true));
    const col = world.createCollider(R.ColliderDesc.cuboid(rad, len / 2, rad).setMass(big ? 0.02 : 0.012).setRestitution(0.42).setFriction(0.55), rb);
    this.bodyOwner.set(col.handle, { kind: 'casing' });
    const c = { mesh, rb, col, life: 7 };
    this.casings.push(c);
    while (this.casings.length > 40) this._dropThing(this.casings.shift(), 'casing');
  }
  spawnDebris(x, y, z, count = 10, color = 0x8a6e4a, power = 4.2, mat = 'wood') {
    if (!this.ready) return;
    const R = this.R, world = this.world;
    const key = 'deb_' + mat;
    if (!this._debMats) this._debMats = {};
    const m = this._debMats[key] || (this._debMats[key] = new THREE.MeshStandardMaterial({ color, roughness: mat === 'metal' ? 0.45 : 0.85, metalness: mat === 'metal' ? 0.7 : 0.02 }));
    for (let i = 0; i < count; i++) {
      const sx = 0.04 + Math.random() * 0.09, sy = 0.015 + Math.random() * 0.03, sz = 0.05 + Math.random() * 0.12;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      const px = x + (Math.random() - 0.5) * 0.6, py = Math.max(0.08, y + Math.random() * 0.4), pz = z + (Math.random() - 0.5) * 0.6;
      mesh.position.set(px, py, pz); mesh.castShadow = true; this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2, sp = power * (0.35 + Math.random() * 0.85);
      const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
        .setTranslation(px, py, pz)
        .setLinvel(Math.cos(a) * sp, power * (0.45 + Math.random() * 0.8), Math.sin(a) * sp)
        .setAngvel({ x: Math.random() * 16 - 8, y: Math.random() * 16 - 8, z: Math.random() * 16 - 8 })
        .setLinearDamping(0.1).setAngularDamping(0.3));
      const col = world.createCollider(R.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setMass(0.12).setRestitution(0.28).setFriction(0.8), rb);
      this.bodyOwner.set(col.handle, { kind: 'debris' });
      this.debris.push({ mesh, rb, col, life: 5.5 });
    }
    while (this.debris.length > 56) this._dropThing(this.debris.shift(), 'debris');
  }
  _dropThing(t, kind) {
    if (!t) return;
    if (t.mesh) { this.scene.remove(t.mesh); if (kind === 'debris') t.mesh.geometry.dispose(); }
    if (t.rb) {
      if (t.col) this.bodyOwner.delete(t.col.handle);
      try { this.world.removeRigidBody(t.rb); } catch (e) {}
    }
  }

  /* ================================ 布娃娃 ================================ */
  // 传入：位置/朝向/阵营/初速度/子弹冲量（方向与强度）/命中部位
  spawnRagdoll(o = {}) {
    if (!this.ready) return null;
    const R = this.R, world = this.world;
    const { x = 0, y = 0, z = 0, yaw = 0, team = 'T' } = o;
    const imp = o.impulse || null;           // {x,y,z} 冲量向量（N·s）
    const part = o.part || 'body';
    const vx = o.vx || 0, vz = o.vz || 0;
    const C = RAG_COLORS[team] || RAG_COLORS.T;
    // v3.4：布娃娃的头部按人物变体来 —— 不戴头盔的 T（短乱发 / 棒球帽 / 冷帽）掉下来的就是露头发的头，不是头盔/头巾
    const variant = String(o.variant || '');
    const bareT = team === 'T' && /^t_(hair|cap|beanie)$/.test(variant);
    const bareCT = team === 'CT' && !o.cop && /^ct_(cap|beanie)$/.test(variant);
    const bareHead = bareT || bareCT || !!o.npc;
    const helmCol = o.cop ? 0x1b3457
      : team === 'T' ? (variant === 't_hair' ? 0x1a1410 : variant === 't_cap' ? 0x24262b : variant === 't_beanie' ? 0x2f3338 : variant === 't_shemagh' ? 0x9e2f27 : C.helm)
      : (variant === 'ct_cap' ? 0x1e2c40 : variant === 'ct_beanie' ? 0x1c242f : C.helm);
    const skinCol = (team === 'T' && (bareT || !!o.npc)) ? 0xc08a62 : (variant === 'ct_balaclava' ? 0x15161a : C.head);
    const hairCol = bareT ? (variant === 't_cap' ? 0x24262b : variant === 't_beanie' ? 0x2f3338 : 0x1a1410) : (variant === 'ct_cap' ? 0x1e2c40 : variant === 'ct_beanie' ? 0x1c242f : 0x1b1512);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const qYaw = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    const toWorld = (p) => ({ x: x + p[0] * cy + p[2] * sy, y: y + p[1], z: z - p[0] * sy + p[2] * cy });

    const parts = {}; const bodies = [];
    const matCache = {
      body: new THREE.MeshStandardMaterial({ color: C.body, roughness: 0.88 }),
      pants: new THREE.MeshStandardMaterial({ color: C.pants, roughness: 0.9 }),
      head: new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.8 }),
      hair: new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.9 }),
      vest: new THREE.MeshStandardMaterial({ color: C.vest, roughness: 0.78, metalness: 0.12 }),
      helm: new THREE.MeshStandardMaterial({ color: helmCol, roughness: bareHead ? 0.88 : 0.55, metalness: bareHead ? 0.0 : 0.25 }),
      accent: new THREE.MeshStandardMaterial({ color: C.accent, emissive: C.accent, emissiveIntensity: 0.45, roughness: 0.6 }),
      boot: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.85 }),
    };
    for (const P of RAG_PARTS) {
      const wp = toWorld(P.p);
      const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
        .setTranslation(wp.x, wp.y, wp.z).setRotation(qYaw)
        .setLinvel(vx, 0, vz).setLinearDamping(0.18).setAngularDamping(0.85).setCcdEnabled(false));
      let cd;
      if (P.t === 'box') cd = R.ColliderDesc.cuboid(P.hx, P.hy, P.hz);
      else if (P.t === 'ball') cd = R.ColliderDesc.ball(P.r);
      else cd = R.ColliderDesc.capsule(P.hh, P.r);
      cd.setMass(P.m).setFriction(0.85).setRestitution(0.05).setCollisionGroups(0x00020001);
      const col = world.createCollider(cd, rb);
      this.bodyOwner.set(col.handle, { kind: 'ragdoll' });

      // 视觉部件
      const g = new THREE.Group();
      let geo;
      if (P.t === 'box') geo = new THREE.BoxGeometry(P.hx * 2, P.hy * 2, P.hz * 2);
      else if (P.t === 'ball') geo = new THREE.SphereGeometry(P.r, 14, 10);
      else geo = new THREE.CapsuleGeometry(P.r, P.hh * 2, 4, 10);
      const mesh = new THREE.Mesh(geo, P.n === 'chest' ? matCache.vest : matCache[P.c]);
      mesh.castShadow = true; g.add(mesh);
      if (P.n === 'chest') {          // 胸甲 + 队伍识别条
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.33, 0.05), matCache.vest); plate.position.set(0, 0.02, -0.12); g.add(plate);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.045, 0.26), matCache.accent); stripe.position.y = 0.17; g.add(stripe);
        const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.06), matCache.pants); pouchL.position.set(-0.11, -0.09, -0.135); g.add(pouchL);
        const pouchR = pouchL.clone(); pouchR.position.x = 0.11; g.add(pouchR);
      }
      if (P.n === 'pelvis') {
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.25), matCache.boot); belt.position.y = 0.05; g.add(belt);
      }
      if (P.n === 'head') {           // 头盔 / 头巾 / 头发（v3.4：按变体）
        if (bareHead) {
          const hair = new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), matCache.hair);
          hair.position.set(0, 0.02, 0.012); hair.scale.set(0.95, 1.05, 1.03); g.add(hair);
          const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), matCache.hair); hairBack.position.set(0, -0.02, 0.055); hairBack.scale.set(0.98, 1.0, 0.8); g.add(hairBack);
          const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), matCache.head); nose.position.set(0, -0.005, -0.148); nose.scale.set(0.9, 1.1, 1.0); g.add(nose);
        } else {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), matCache.helm);
          cap.position.y = 0.015; g.add(cap);
          if (team === 'CT' && variant !== 'ct_balaclava' && !o.cop) { const gog = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.055, 0.06), matCache.boot); gog.position.set(0, 0.02, -0.135); g.add(gog); }
          if (o.cop) { const brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.12), matCache.boot); brim.position.set(0, 0.045, -0.135); g.add(brim); }
        }
      }
      if (P.n === 'llegL' || P.n === 'llegR') {   // 靴子
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.28), matCache.boot); boot.position.set(0, -P.hh - 0.02, -0.04); g.add(boot);
      }
      if (P.n === 'larmL' || P.n === 'larmR') {   // 手套
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), matCache.boot); hand.position.y = -P.hh - 0.01; g.add(hand);
      }
      if (P.n === 'uarmL' || P.n === 'uarmR') {   // 肩甲
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), matCache.vest); pad.position.y = P.hh + 0.01; pad.scale.set(1.15, 0.8, 1.1); g.add(pad);
      }
      this.scene.add(g);
      parts[P.n] = { rb, col, g, p: P };
      bodies.push({ rb, col, g, P });
    }
    // 关节
    const joints = [];
    for (const [a, b, anchor, type] of RAG_JOINTS) {
      const A = parts[a], B = parts[b];
      const p1 = { x: anchor[0] - A.p.p[0], y: anchor[1] - A.p.p[1], z: anchor[2] - A.p.p[2] };
      const p2 = { x: anchor[0] - B.p.p[0], y: anchor[1] - B.p.p[1], z: anchor[2] - B.p.p[2] };
      const jd = type === 'revolute' ? R.JointData.revolute(p1, p2, { x: 1, y: 0, z: 0 }) : R.JointData.spherical(p1, p2);
      try { joints.push(world.createImpulseJoint(jd, A.rb, B.rb, true)); } catch (e) {}
    }

    // 子弹 / 爆炸冲量：主要作用在胸腔与头部，身体其他部分按比例继承
    if (imp) {
      const scale = (part === 'head' ? 1.25 : 1.0);
      for (const { rb, P } of bodies) {
        const k = (P.m / 67) * (P.n === 'chest' ? 2.4 : P.n === 'head' ? 2.0 : 1.0);
        rb.applyImpulse({ x: imp.x * k * scale, y: imp.y * k * scale, z: imp.z * k * scale }, true);
        rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * 2.2, y: (Math.random() - 0.5) * 1.6, z: (Math.random() - 0.5) * 2.2 }, true);
      }
    } else {
      // 无冲量也给一点倒地旋转，避免笔直倒下
      for (const { rb } of bodies) rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * 1.2, y: 0, z: (Math.random() - 0.5) * 1.2 }, true);
    }

    const rd = { parts: bodies, joints, life: 8.5, fade: 0, maxFade: 1.2 };
    this.ragdolls.push(rd);
    while (this.ragdolls.length > 5) this._removeRagdoll(this.ragdolls.shift());
    this._syncRagdoll(rd);
    return rd;
  }
  _removeRagdoll(rd) {
    if (!rd || rd.dead) return;
    rd.dead = true;
    for (const b of rd.parts) {
      this.scene.remove(b.g);
      b.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      this.bodyOwner.delete(b.col.handle);
      try { this.world.removeRigidBody(b.rb); } catch (e) {}
    }
    for (const j of rd.joints) { try { this.world.removeImpulseJoint(j, true); } catch (e) {} }
  }
  _syncRagdoll(rd) {
    for (const b of rd.parts) {
      const t = b.rb.translation(), q = b.rb.rotation();
      b.g.position.set(t.x, t.y, t.z);
      b.g.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  /* =============================== 爆炸冲击波 =============================== */
  // 对范围内所有动态物体 / 布娃娃 / 投掷物施加按距离衰减的冲量；返回是否有人被推
  applyExplosion(x, y, z, radius, power = 7.0, debris = false) {
    if (!this.ready) return;
    const R2 = radius * radius;
    const fall = (px, py, pz) => {
      const dx = px - x, dy = py - y, dz = pz - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R2) return null;
      const d = Math.sqrt(d2) || 0.001;
      const f = Math.pow(Math.max(0, 1 - d / radius), 1.35);
      return { dx: dx / d, dy: dy / d, dz: dz / d, f, d };
    };
    // 动态道具
    for (const p of this.props) {
      const t = p.rb.translation();
      const w = fall(t.x, t.y, t.z); if (!w) continue;
      const s = power * w.f * p.mass;
      p.rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.6 + 0.55) * s, z: w.dz * s }, true);
      p.rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * s * 0.35, y: (Math.random() - 0.5) * s * 0.25, z: (Math.random() - 0.5) * s * 0.35 }, true);
      p.rb.wakeUp();
    }
    // 碎屑 / 弹壳 / 飞行中的投掷物
    const pushOne = (rb, mass) => {
      const t = rb.translation(); const w = fall(t.x, t.y, t.z); if (!w) return;
      const s = power * w.f * mass * 1.2;
      rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.6 + 0.6) * s, z: w.dz * s }, true); rb.wakeUp();
    };
    for (const d of this.debris) pushOne(d.rb, 0.12);
    for (const g of this.grenades) pushOne(g.rb, 0.38);
    // 载具（质量大，按 0.7 倍冲量掀翻/推动）
    for (const v of this.vehicles) {
      if (v.rb.bodyType && v.rb.bodyType() !== 0) continue;   // v1.8：别人正在开的车是运动学刚体（本机回放），不吃爆炸冲量
      const t = v.rb.translation(); const w = fall(t.x, t.y, t.z); if (!w) continue;
      const s = power * w.f * v.mass * 0.7;
      v.rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.6 + 0.45) * s, z: w.dz * s }, true);
      v.rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * s * 0.25, y: (Math.random() - 0.5) * s * 0.18, z: (Math.random() - 0.5) * s * 0.25 }, true);
      v.rb.wakeUp();
    }
    // 布娃娃
    for (const rd of this.ragdolls) {
      for (const b of rd.parts) {
        const t = b.rb.translation(); const w = fall(t.x, t.y, t.z); if (!w) continue;
        const s = power * w.f * b.P.m * 0.95;
        b.rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.5 + 0.5) * s, z: w.dz * s }, true);
        b.rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 2, z: (Math.random() - 0.5) * 3 }, true);
        b.rb.wakeUp();
      }
    }
  }
  /* ================================ 每帧步进 ================================ */
  update(dt) {
    if (!this.ready) return;
    const world = this.world;
    // 固定步长 1/60 累积（高帧率下稳定，低帧率最多补 3 步）
    this.acc = Math.min(this.acc + dt, this._step * 3);
    let steps = 0;
    while (this.acc >= this._step) {
      this.acc -= this._step;
      // 记录步前速度（用于碰撞音效）
      for (const g of this.grenades) g.prevSpeed = Math.hypot(g.rb.linvel().x, g.rb.linvel().y, g.rb.linvel().z);
      for (const p of this.props) p.prevSpeed = Math.hypot(p.rb.linvel().x, p.rb.linvel().y, p.rb.linvel().z);
      if (this.onPreStep) this.onPreStep(this._step);
      world.step(this.eventQueue);
      this.eventQueue.drainCollisionEvents((h1, h2, started) => {
        if (!started) return;
        const o1 = this.bodyOwner.get(h1), o2 = this.bodyOwner.get(h2);
        for (const [o, other] of [[o1, o2], [o2, o1]]) {
          if (!o) continue;
          if (o.kind === 'grenade' && other && other.kind !== 'grenade') {
            const g = o.ref;
            g.bounce++;
            if (g.prevSpeed > 1.1) {
              this.onBounce && this.onBounce(g, g.prevSpeed);
            }
          } else if (o.kind === 'prop' && other && other.kind !== 'prop' && o.ref.prevSpeed > 1.6) {
            this.onPropImpact && this.onPropImpact(o.ref, o.ref.prevSpeed);
          }
        }
      });
      steps++;
      if (steps >= 3) break;
    }

    // 同步视觉
    for (const p of this.props) {
      const t = p.rb.translation(), q = p.rb.rotation();
      p.mesh.position.set(t.x, t.y, t.z); p.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    for (const g of this.grenades) {
      const t = g.rb.translation(), q = g.rb.rotation();
      g.pos.set(t.x, t.y, t.z);
      g.mesh.position.set(t.x, t.y, t.z); g.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      const t = d.rb.translation(), q = d.rb.rotation();
      d.mesh.position.set(t.x, t.y, t.z); d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      d.life -= dt;
      if (d.life < 0.8) d.mesh.scale.setScalar(Math.max(0.01, d.life / 0.8));
      if (d.life <= 0) { this._dropThing(d, 'debris'); this.debris.splice(i, 1); }
    }
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      const t = c.rb.translation(), q = c.rb.rotation();
      c.mesh.position.set(t.x, t.y, t.z); c.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      c.life -= dt;
      if (c.life <= 0) { this._dropThing(c, 'casing'); this.casings.splice(i, 1); }
    }
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const rd = this.ragdolls[i];
      this._syncRagdoll(rd);
      rd.life -= dt;
      if (rd.life < rd.maxFade) rd.fade = 1 - rd.life / rd.maxFade;
      if (rd.life <= 0) { this._removeRagdoll(rd); this.ragdolls.splice(i, 1); }
    }
    if (this.onPostStep) this.onPostStep(dt);
  }
}