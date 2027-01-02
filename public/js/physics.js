// 真实物理引擎层（Rapier3D · WASM，离线内置在 public/vendor/rapier/）
// 负责：静态世界碰撞、胶囊角色控制器（自动上台阶/贴地/滑动/推箱子）、动态刚体（木箱/高箱/油桶）、
//       投掷物刚体（会弹跳/滚动）、弹壳与爆炸碎屑、关节人体布娃娃（11 刚体 + 10 关节）、爆炸冲击波
import * as THREE from 'three';
import RAPIER from 'rapier';

export const GRAVITY = 16.0;                                   // 世界重力 m/s²（约 1.6g，接近 CS 的跳跃节奏；改 9.81 即纯地球重力）
export const CHAR_R = 0.34, CHAR_HALF = 0.55, CHAR_OFFSET = 0.05;   // 角色胶囊：半径 0.34m，总高 1.78m；v4.50：控制器偏移 0.02→0.05（贴墙不再微抖/蹭进薄墙）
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
    this.debris = [];       // 爆炸碎屑（v3.8：含玻璃碎片 · glass 标记）
    this.casings = [];      // 弹壳
    this.onPropBreak = null;   // v3.8：木箱 / 油桶被击碎回调（音效 / 烟尘由 main.js 注入）
    this.onPropHurt = null;    // v4.31：道具受击阶段回调（掉屑 / 木箱裂纹 / 油桶漏油）
    this.ragdolls = [];     // 布娃娃
    this.severed = [];      // v3.9：被打断飞出去的手脚刚体
    this.onSeveredLand = null;   // v3.9：断肢落地回调（血肉落地音效）
    this.vehicles = [];     // 载具（{ rb, mass, ref }）
    this.onPreStep = null;  // 每个物理子步前回调（载具驱动）
    this.onPostStep = null; // 物理步进后回调（载具视觉同步 / 撞击检测）
    this.bodyOwner = new Map();   // collider.handle → { kind, ref }
    this.acc = 0;
    this._step = 1 / 60;
    // v4.62 物理引擎 3.0：步进耗时统计 + 自适应负载 + 刚体预算
    this._emaMs = 0; this._stepMs = 0; this._stepsLast = 0; this._loadScale = 1;
    this._debrisCap = 140; this._casingCap = 40; this._budgetDrops = 0; this._frames = 0;
  }

  /* ================================ 初始化 ================================ */
  async init(scene, map) {
    if (typeof RAPIER.init === 'function') await RAPIER.init();
    this.R = RAPIER;
    this.scene = scene; this.map = map;
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = this._step;
    // v4.62：CCD 子步上限 2（高速载具/投掷物防穿墙，同时限制极端帧的 CCD 求解开销）；求解迭代保持默认 4
    try { world.maxCcdSubsteps = 2; this.solverIters = world.numSolverIterations || 4; } catch (e) { this.solverIters = 4; }
    this._maxCcd = 2;   // v4.72：EngineCore 自适应求解预算读取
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
    // v4.50：统一走 addStaticBox()（init 之后由 addBox 晚创建的碰撞盒也走同一个函数）
    for (const b of map.colliders) this.addStaticBox(b);

    // v2.8：旋转碰撞板（高架人行楼梯的隐形斜坡 · 胶囊角色控制器平滑上下 29.2° 斜面）
    for (const rp of (map.rampCols || [])) {
      const cd = RAPIER.ColliderDesc.cuboid(rp.hx, rp.hy, rp.hz).setTranslation(rp.x, rp.y, rp.z)
        .setRotation({ x: rp.qx, y: rp.qy, z: rp.qz, w: rp.qw }).setFriction(0.92).setRestitution(0.0);
      const col = world.createCollider(cd);
      this.bodyOwner.set(col.handle, { kind: 'static' });
    }
    // v4.70：圆柱静态碰撞（地形台地 / 草丘 — Rapier cylinder，顶面可站，侧面挡人）
    for (const c of (map.cylCols || [])) {
      try {
        const cd = RAPIER.ColliderDesc.cylinder(Math.max(0.05, (c.y1 - c.y0) / 2), c.r)
          .setTranslation(c.x, (c.y0 + c.y1) / 2, c.z).setFriction(0.92).setRestitution(0.0);
        const col = world.createCollider(cd);
        this.bodyOwner.set(col.handle, { kind: 'static' });
        c._rcol = col;
      } catch (e) { console.warn('[physics] cylCol', c && c.x, e && e.message); }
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
      const hp = pr.kind === 'tall' ? 160 : pr.kind === 'barrel' ? 150 : 115;
      const prop = { kind: pr.kind, mat: pr.mat || 'wood', mesh: pr.mesh, rb, col, mass: pr.mass, home: { x: pr.x, y: pr.y, z: pr.z }, prevSpeed: 0, hp, maxHp: hp, broken: false, shape: pr.shape, hx: pr.hx || pr.r || 0.4, hy: pr.hy || pr.r || 0.4, hz: pr.hz || pr.r || 0.4 };
      this.bodyOwner.set(col.handle, { kind: 'prop', ref: prop });
      this.props.push(prop);
    }
    this.ready = true;
  }

  /* ============================ v4.50：静态碰撞盒统一注册 ============================ */
  // 单个静态碰撞盒 → Rapier 世界（幂等：已有 _rcol / dyn / noRapier 直接跳过；退化尺寸标 noRapier 防报错）
  addStaticBox(b) {
    if (!this.world || !this.R || !b) return null;
    // v4.72：统一物理引擎（engcore）审计出的「被更大静态盒完全包含」的冗余盒不再注册 Rapier
    if (b._rcol || b.dyn || b.noRapier || b._ecSkip) return b._rcol || null;
    const hx = (b.maxX - b.minX) / 2, hy = (b.maxY - b.minY) / 2, hz = (b.maxZ - b.minZ) / 2;
    if (!(hx > 0.004 && hy > 0.004 && hz > 0.004) || !isFinite(hx + hy + hz)) { b.noRapier = true; return null; }
    const R = this.R;
    // v4.72：统一静态材质物理表（engcore.EC_STATIC_MAT）—— 缺省 0.80 / 0.05
    const em = this._ecMat && (this._ecMat[b.mat] || null);
    const cd = R.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2)
      .setFriction(em ? em.f : 0.8).setRestitution(em ? em.r : 0.05);
    const col = this.world.createCollider(cd);
    this.bodyOwner.set(col.handle, { kind: 'static', ref: b });
    b._rcol = col;      // v2.0：记住静态碰撞的 Rapier 句柄（可破坏墙体 / 掩体被摧毁时要移除）
    return col;
  }
  // 把 map.colliders 里所有「还没有 Rapier 碰撞」的静态盒补注册（v4.50：晚创建的摊位 / 长椅 / 售货机 / 路牌等 278 个）
  syncStaticColliders() {
    if (!this.world || !this.map) return 0;
    let n = 0;
    for (const b of this.map.colliders) { if (!b._rcol && !b.dyn && !b.noRapier && !b._ecSkip) { if (this.addStaticBox(b)) n++; } }
    return n;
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
    if (owner.kind === 'static' || owner.kind === 'character' || owner.kind === 'remote' || owner.kind === 'ragdoll' || owner.kind === 'limb') return null;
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
    // v4.30：投掷物物理参数表 —— 不同弹体质量 / 弹性 / 摩擦 / 阻尼各不相同（金属弹体弹跳远、烟雾罐闷、燃烧瓶易碎）
    const GP = {
      he:        { mass: 0.40, rest: 0.38, fric: 0.55, ld: 0.10, ad: 0.55 },
      frag:      { mass: 0.42, rest: 0.42, fric: 0.52, ld: 0.10, ad: 0.55 },
      flash:     { mass: 0.34, rest: 0.30, fric: 0.68, ld: 0.14, ad: 0.60 },
      stun:      { mass: 0.36, rest: 0.32, fric: 0.64, ld: 0.13, ad: 0.60 },
      smoke:     { mass: 0.46, rest: 0.14, fric: 0.78, ld: 0.18, ad: 0.70 },
      gas:       { mass: 0.46, rest: 0.14, fric: 0.78, ld: 0.18, ad: 0.70 },
      cryo:      { mass: 0.44, rest: 0.18, fric: 0.74, ld: 0.16, ad: 0.66 },
      decoy:     { mass: 0.30, rest: 0.26, fric: 0.70, ld: 0.15, ad: 0.62 },
      molotov:   { mass: 0.58, rest: 0.04, fric: 0.88, ld: 0.20, ad: 0.80 },   // 玻璃瓶：几乎不弹，落地即碎
      incendiary:{ mass: 0.62, rest: 0.08, fric: 0.86, ld: 0.20, ad: 0.78 },
    };
    const g = GP[kind] || GP.he;
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinvel(vel.x, vel.y, vel.z)
      .setLinearDamping(g.ld).setAngularDamping(g.ad)
      .setCcdEnabled(true)                       // 高速防穿墙（连续碰撞检测）
      .setCanSleep(true));
    const cd = R.ColliderDesc.ball(0.06).setMass(g.mass)
      .setRestitution(g.rest)
      .setFriction(g.fric)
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
    if (!this.ready) return;
    if (this._loadScale < 0.75 && this.casings.length >= 14) return;   // v4.62：高负载时停抛弹壳
    if (!this._brass) {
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
    const ccap = Math.max(12, Math.round(this._casingCap * this._loadScale));
    while (this.casings.length > ccap) { this._dropThing(this.casings.shift(), 'casing'); this._budgetDrops++; }
  }
  /* ══════════ v3.8：通用碎片刚体（按材质：混凝土块 / 木板条 / 金属片 / 沙粒 / 玻璃片）══════════ */
  _spawnDebrisPiece(px, py, pz, sx, sy, sz, mat, color, vx, vy, vz, life = 5.5, glass = false) {
    const R = this.R, world = this.world;
    if (!this._debMats) this._debMats = {};
    const key = 'deb_' + mat;
    let m = this._debMats[key];
    if (!m) {
      if (glass) {
        m = this._debMats[key] = new THREE.MeshPhysicalMaterial({ color, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.55, emissive: 0x2a6d8f, emissiveIntensity: 0.55, depthWrite: false, side: THREE.DoubleSide });
      } else {
        m = this._debMats[key] = new THREE.MeshStandardMaterial({ color, roughness: mat === 'metal' ? 0.42 : 0.86, metalness: mat === 'metal' ? 0.72 : 0.02 });
      }
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    mesh.position.set(px, py, pz); mesh.castShadow = !glass; this.scene.add(mesh);
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(px, py, pz)
      .setLinvel(vx, vy, vz)
      .setAngvel({ x: Math.random() * 18 - 9, y: Math.random() * 18 - 9, z: Math.random() * 18 - 9 })
      .setLinearDamping(glass ? 0.28 : 0.1).setAngularDamping(glass ? 0.6 : 0.3));
    const rest = mat === 'metal' ? 0.36 : mat === 'glass' ? 0.16 : mat === 'wood' ? 0.26 : 0.16;
    const col = world.createCollider(R.ColliderDesc.cuboid(sx / 2, Math.max(0.008, sy / 2), sz / 2)
      .setMass(glass ? 0.035 : 0.12).setRestitution(rest).setFriction(mat === 'glass' ? 0.32 : 0.8), rb);
    this.bodyOwner.set(col.handle, { kind: 'debris' });
    const d = { mesh, rb, col, life, glass };
    this.debris.push(d);
    return d;
  }
  spawnDebris(x, y, z, count = 10, color = 0x8a6e4a, power = 4.2, mat = 'wood') {
    if (!this.ready) return;
    count = Math.max(1, Math.round(count * this._loadScale));   // v4.62：自适应负载（高耗时帧自动减量）
    for (let i = 0; i < count; i++) {
      // 按材质给不同形状的碎块（混凝土块 / 木板条 / 金属片 / 沙粒）
      let sx, sy, sz;
      if (mat === 'wood') { sx = 0.07 + Math.random() * 0.13; sy = 0.025 + Math.random() * 0.035; sz = 0.16 + Math.random() * 0.36; if (Math.random() < 0.5) { const t = sx; sx = sz; sz = t; } }
      else if (mat === 'metal') { sx = 0.1 + Math.random() * 0.22; sy = 0.012 + Math.random() * 0.012; sz = 0.1 + Math.random() * 0.22; }
      else if (mat === 'sand') { sx = 0.05 + Math.random() * 0.07; sy = 0.05 + Math.random() * 0.07; sz = 0.05 + Math.random() * 0.07; }
      else { sx = 0.08 + Math.random() * 0.2; sy = 0.05 + Math.random() * 0.13; sz = 0.08 + Math.random() * 0.2; }
      const px = x + (Math.random() - 0.5) * 0.7, py = Math.max(0.08, y + Math.random() * 0.5), pz = z + (Math.random() - 0.5) * 0.7;
      const a = Math.random() * Math.PI * 2, sp = power * (0.35 + Math.random() * 0.9);
      this._spawnDebrisPiece(px, py, pz, sx, sy, sz, mat, color, Math.cos(a) * sp, power * (0.45 + Math.random() * 0.85), Math.sin(a) * sp, 6.5, false);
    }
    const cap = Math.max(36, Math.round(this._debrisCap * this._loadScale));
    while (this.debris.length > cap) { this._dropThing(this.debris.shift(), 'debris'); this._budgetDrops++; }
  }

  /* ══════════ v3.8：玻璃整扇碎裂（透明玻璃碎片刚体 · 沿冲击方向双侧散射）══════════ */
  spawnGlassShatter(b, piece, opts = {}) {
    if (!this.ready || !b) return;
    const alongX = (b.maxX - b.minX) >= (b.maxZ - b.minZ);
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
    const w = alongX ? (b.maxX - b.minX) : (b.maxZ - b.minZ), h = b.maxY - b.minY;
    const color = 0xbfe8ff;
    // v4.31：玻璃两段碎 —— 首击打裂只掉 4 片小碴；已裂的整扇碎裂碎片 +25% 且更细碎
    let n = opts.small ? 4 : Math.min(40, Math.max(18, Math.round(w * h * 3.4)));
    if (opts.cracked) n = Math.min(46, Math.round(n * 1.25));
    const pk = opts.cracked ? 0.8 : 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const normOff = alongX ? 0.24 : 0.24;   // 出生在墙外表面之外，避免与砖墙穿插
    for (let i = 0; i < n; i++) {
      const u = Math.random(), v = Math.random();
      const py = b.minY + 0.04 + (h - 0.08) * v;
      const px = alongX ? b.minX + (b.maxX - b.minX) * u : cx + side * normOff;
      const pz = alongX ? cz + side * normOff : b.minZ + (b.maxZ - b.minZ) * u;
      const tri = Math.random() < 0.5;
      const sx = (tri ? 0.14 + Math.random() * 0.3 : 0.035 + Math.random() * 0.05) * pk;
      const sz = (tri ? 0.1 + Math.random() * 0.24 : 0.12 + Math.random() * 0.3) * pk;
      const vn = side * (1.0 + Math.random() * 3.0), vt = (Math.random() - 0.5) * 2.5;
      const vy = opts.small ? 0.6 + Math.random() * 1.6 : -0.5 + Math.random() * 2.4;
      this._spawnDebrisPiece(px, py, pz, sx, 0.01 + Math.random() * 0.012, sz, 'glass', color,
        (alongX ? 0 : vn) + (alongX ? vt : 0), vy, (alongX ? vn : 0) + (alongX ? 0 : vt), 4.6, true);
    }
    // 玻璃碎片池：最多保留 48 片，超过的从最旧开始清
    let gc = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      if (!this.debris[i].glass) continue;
      gc++; if (gc > 72) this._dropThing(this.debris.splice(i, 1)[0], 'debris');
    }
    while (this.debris.length > 128) this._dropThing(this.debris.shift(), 'debris');
  }

  /* ══════════ v3.8：动态道具损坏（木箱劈裂 / 高箱散架 / 油桶压扁炸开）══════════ */
  damageProp(prop, dmg, dir = null) {
    if (!prop || prop.broken || !this.ready) return false;
    prop.hp -= dmg;
    if (prop.hp > 0) {
      // v4.31：道具分阶段受击 —— 血量每跌破 67% / 34% 掉一波木屑 / 金属屑 + 铁皮凹陷烟雾，看得见“快坏了”
      if (prop.maxHp == null) prop.maxHp = prop.hp + dmg;
      const ratio = prop.hp / Math.max(1, prop.maxHp);
      const stage = ratio <= 0.34 ? 2 : ratio <= 0.67 ? 1 : 0;
      if (stage > (prop.stage || 0) && dmg >= 4) {
        prop.stage = stage;
        let t = prop.home; try { t = prop.rb.translation(); } catch (e) {}
        const mat = prop.mat === 'metal' ? 'metal' : 'wood';
        const col = mat === 'metal' ? 0x87919c : 0x9a7444;
        const n = 2 + stage * 2;
        for (let k = 0; k < n; k++) {
          const a = Math.random() * 6.28, sp = 1.2 + Math.random() * 2.2;
          this._spawnDebrisPiece(t.x + (Math.random() - 0.5) * prop.hx, Math.max(0.12, t.y + (Math.random() - 0.3) * prop.hy), t.z + (Math.random() - 0.5) * prop.hz,
            mat === 'wood' ? 0.05 + Math.random() * 0.05 : 0.09 + Math.random() * 0.1, 0.015 + Math.random() * 0.015, mat === 'wood' ? 0.2 + Math.random() * 0.25 : 0.1 + Math.random() * 0.12,
            mat, col, Math.cos(a) * sp + (dir ? dir.x * 1.6 : 0), 1.4 + Math.random() * 1.8, Math.sin(a) * sp + (dir ? dir.z * 1.6 : 0), 5.5, false);
        }
        if (this.onPropHurt) { try { this.onPropHurt(prop, stage, t); } catch (e) {} }
      }
      return false;
    }
    this._breakProp(prop, dir);
    return true;
  }
  _breakProp(prop, dir) {
    if (prop.broken) return;
    prop.broken = true;
    let t = { x: prop.home.x, y: prop.home.y, z: prop.home.z };
    try { t = prop.rb.translation(); } catch (e) {}
    const mat = prop.mat === 'metal' ? 'metal' : 'wood';
    const col = mat === 'metal' ? 0x87919c : 0x9a7444;
    this.bodyOwner.delete(prop.col.handle);
    try { this.world.removeRigidBody(prop.rb); } catch (e) {}
    const i = this.props.indexOf(prop); if (i >= 0) this.props.splice(i, 1);
    if (prop.mesh && prop.mesh.parent) prop.mesh.parent.remove(prop.mesh);
    const hx = prop.hx, hy = prop.hy, hz = prop.hz;
    // v4.31：碎块数量按道具体积（木箱 18 / 高箱 26 / 油桶 14 片金属撕片）+ 已受损阶段加成
    const volK = clamp(Math.cbrt(Math.max(0.05, (prop.hx * 2) * (prop.hy * 2) * (prop.hz * 2))) / 0.95, 0.7, 1.8);
    const n = Math.round((mat === 'wood' ? (prop.kind === 'tall' ? 26 : 18) : 14) * volK) + (prop.stage || 0) * 4;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 3.4;
      const sx = mat === 'wood' ? 0.05 + Math.random() * 0.06 : 0.1 + Math.random() * 0.14;
      const sy = mat === 'wood' ? 0.02 + Math.random() * 0.02 : 0.012 + Math.random() * 0.014;
      const sz = mat === 'wood' ? (prop.kind === 'tall' ? 0.5 + Math.random() * 0.5 : 0.26 + Math.random() * 0.3) : 0.14 + Math.random() * 0.16;
      const px = t.x + (Math.random() - 0.5) * hx * 1.5, py = Math.max(0.1, t.y + (Math.random() - 0.5) * hy * 1.6), pz = t.z + (Math.random() - 0.5) * hz * 1.5;
      this._spawnDebrisPiece(px, py, pz, sx, sy, sz, mat, col,
        Math.cos(a) * sp + (dir ? dir.x * 2.2 : 0), 1.4 + Math.random() * 2.8, Math.sin(a) * sp + (dir ? dir.z * 2.2 : 0), 5.5, false);
    }
    if (this.onPropBreak) { try { this.onPropBreak(prop, t, dir); } catch (e) {} }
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
    // v3.9：已经断掉的手 / 脚不再生成布娃娃对应刚体（留给飞出去的断肢）
    const miss = o.missing || {};
    const missingPart = (n) => (miss.armL && (n === 'uarmL' || n === 'larmL')) || (miss.armR && (n === 'uarmR' || n === 'larmR')) ||
      (miss.legL && (n === 'ulegL' || n === 'llegL')) || (miss.legR && (n === 'ulegR' || n === 'llegR')) || !!miss[n];
    for (const P of RAG_PARTS) {
      if (missingPart(P.n)) continue;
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
      if (!A || !B) continue;   // v3.9：断肢关节不再连接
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

  /* ═══════════════ v3.9：断肢刚体（被打断飞出去的手 / 脚，Rapier3D 真实翻滚落地） ═══════════════ */
  spawnSeveredLimb(o = {}) {
    if (!this.ready) return null;
    const R = this.R, world = this.world;
    const part = o.part || 'armR', isArm = part === 'armL' || part === 'armR';
    const team = o.team || 'T', C = RAG_COLORS[team] || RAG_COLORS.T;
    if (!this._sevGeo) {
      this._sevGeo = {
        arm: new THREE.CapsuleGeometry(0.062, 0.28, 5, 10),
        leg: new THREE.CapsuleGeometry(0.086, 0.44, 5, 12),
        hand: new THREE.SphereGeometry(0.062, 8, 6),
        boot: new THREE.BoxGeometry(0.17, 0.12, 0.28),
        stump: new THREE.SphereGeometry(0.072, 10, 8),
        bone: new THREE.CylinderGeometry(0.02, 0.016, 0.12, 6),
      };
    }
    const skinCol = o.npc ? 0xc08a62 : (team === 'CT' ? 0xe2b48c : 0xc08a62);
    const skinM = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.72 });
    const clothM = new THREE.MeshStandardMaterial({ color: team === 'CT' || o.cop ? 0x2b3a52 : 0x6b5233, roughness: 0.86 });
    const pantsM = new THREE.MeshStandardMaterial({ color: team === 'CT' || o.cop ? 0x1c2634 : 0x5d4c38, roughness: 0.9 });
    const bootM = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.8 });
    const goreM = new THREE.MeshStandardMaterial({ color: 0x6e0c0c, roughness: 0.42 });
    const boneM = new THREE.MeshStandardMaterial({ color: 0xe0d6c2, roughness: 0.6 });
    const g = new THREE.Group();
    const hh = isArm ? 0.14 : 0.22, rr = isArm ? 0.062 : 0.086;
    const bodyM = new THREE.Mesh(this._sevGeo[isArm ? 'arm' : 'leg'], isArm ? (team === 'T' && !o.cop ? skinM : clothM) : pantsM);
    bodyM.castShadow = true; g.add(bodyM);
    if (isArm) {   // 手套 / 手
      const hand = new THREE.Mesh(this._sevGeo.hand, team === 'T' ? skinM : bootM); hand.position.y = -hh - 0.02; hand.scale.set(0.95, 1.15, 0.8); g.add(hand);
    } else {       // 靴子
      const boot = new THREE.Mesh(this._sevGeo.boot, bootM); boot.position.set(0, -hh - 0.02, -0.04); g.add(boot);
    }
    // 断面：暗红血肉 + 露出的白骨
    const stump = new THREE.Mesh(this._sevGeo.stump, goreM); stump.position.y = hh + 0.005; stump.scale.set(1.0, 0.65, 1.0); g.add(stump);
    const bone = new THREE.Mesh(this._sevGeo.bone, boneM); bone.position.y = hh + 0.03; g.add(bone);
    const yaw = o.yaw || 0;
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(o.x || 0, o.y || 1, o.z || 0)
      .setRotation({ x: Math.random() * 0.8 - 0.4, y: Math.sin(yaw / 2), z: Math.random() * 0.8 - 0.4, w: Math.cos(yaw / 2) })
      .setLinvel((o.dir ? o.dir.x * 4.2 : (Math.random() - 0.5) * 2), 2.6 + Math.random() * 1.6, (o.dir ? o.dir.z * 4.2 : (Math.random() - 0.5) * 2))
      .setAngvel({ x: (Math.random() - 1) * 9, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 9 })
      .setLinearDamping(0.18).setAngularDamping(0.55).setCcdEnabled(false));
    const cd = R.ColliderDesc.capsule(isArm ? 0.13 : 0.21, isArm ? 0.065 : 0.088).setMass(isArm ? 2.2 : 4.2)
      .setFriction(0.85).setRestitution(0.06).setCollisionGroups(0x00020001).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    const col = world.createCollider(cd, rb);
    this.bodyOwner.set(col.handle, { kind: 'limb' });
    this.scene.add(g);
    const s = { g, rb, col, life: 24, maxLife: 24, prevSpeed: 0, part, isArm };
    this.severed.push(s);
    while (this.severed.length > 16) this._removeSevered(this.severed.shift());
    const t = rb.translation(), q = rb.rotation(); g.position.set(t.x, t.y, t.z); g.quaternion.set(q.x, q.y, q.z, q.w);
    return s;
  }
  _removeSevered(s) {
    if (!s || s.dead) return;
    s.dead = true;
    this.scene.remove(s.g);
    try { s.g.traverse(o => { if (o.isMesh && o.material && o.material.dispose && !o.material.__shared) o.material.dispose(); }); } catch (e) {}
    this.bodyOwner.delete(s.col.handle);
    try { this.world.removeRigidBody(s.rb); } catch (e) {}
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
    // 动态道具（v3.8：先造成冲击伤害 —— 木箱 / 油桶在爆炸中会直接碎裂）
    for (const p of [...this.props]) {
      const t = p.rb.translation();
      const w = fall(t.x, t.y, t.z); if (!w) continue;
      const s = power * w.f * p.mass;
      p.rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.6 + 0.55) * s, z: w.dz * s }, true);
      p.rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * s * 0.35, y: (Math.random() - 0.5) * s * 0.25, z: (Math.random() - 0.5) * s * 0.35 }, true);
      p.rb.wakeUp();
      if (p.hp !== undefined && w.f > 0.22) this.damageProp(p, 240 * w.f, { x: w.dx, z: w.dz });
    }
    // 碎屑 / 弹壳 / 飞行中的投掷物
    const pushOne = (rb, mass) => {
      const t = rb.translation(); const w = fall(t.x, t.y, t.z); if (!w) return;
      const s = power * w.f * mass * 1.2;
      rb.applyImpulse({ x: w.dx * s, y: (w.dy * 0.6 + 0.6) * s, z: w.dz * s }, true); rb.wakeUp();
    };
    for (const d of this.debris) pushOne(d.rb, 0.12);
    for (const s of this.severed) pushOne(s.rb, s.isArm ? 2.2 : 4.2);   // v3.9：断肢也被爆炸掀飞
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
  /* v4.62：物理引擎运行时统计（供参数台 / 无头测试 / 诊断读取） */
  stats() {
    const w = this.world; let bodies = 0, colliders = 0;
    try { bodies = w.bodies.len(); colliders = w.colliders.len(); } catch (e) {}
    let sleeping = 0;
    try { for (const p of this.props) if (p.rb.isSleeping && p.rb.isSleeping()) sleeping++; } catch (e) {}
    return {
      bodies, colliders, statics: this.map ? this.map.colliders.length : 0,
      props: this.props.length, grenades: this.grenades.length, debris: this.debris.length, casings: this.casings.length,
      ragdolls: this.ragdolls.length, severed: this.severed.length, propSleeping: sleeping,
      stepMs: +this._stepMs.toFixed(3), emaMs: +this._emaMs.toFixed(3), stepsLast: this._stepsLast, frames: this._frames,
      loadScale: +this._loadScale.toFixed(2), debrisCap: Math.max(36, Math.round(this._debrisCap * this._loadScale)), casingCap: Math.max(12, Math.round(this._casingCap * this._loadScale)),
      budgetDrops: this._budgetDrops, solverIters: this.solverIters || 4, maxCcdSubsteps: this._maxCcd || 2,
    };
  }
  update(dt) {
    if (!this.ready) return;
    this._now = (this._now || 0) + dt;
    const world = this.world;
    // 固定步长 1/60 累积（高帧率下稳定，低帧率最多补 3 步）
    this.acc = Math.min(this.acc + dt, this._step * 3);
    let steps = 0;
    const _t0 = performance.now();
    while (this.acc >= this._step) {
      this.acc -= this._step;
      // 记录步前速度（用于碰撞音效）
      for (const g of this.grenades) g.prevSpeed = Math.hypot(g.rb.linvel().x, g.rb.linvel().y, g.rb.linvel().z);
      for (const p of this.props) p.prevSpeed = Math.hypot(p.rb.linvel().x, p.rb.linvel().y, p.rb.linvel().z);
      for (const s of this.severed) s.prevSpeed = Math.hypot(s.rb.linvel().x, s.rb.linvel().y, s.rb.linvel().z);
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
          } else if (o.kind === 'limb' && other && other.kind !== 'limb' && o.ref.prevSpeed > 1.8) {
            if (!o.ref._landCd || this._now - o.ref._landCd > 0.25) { o.ref._landCd = this._now || 0; this.onSeveredLand && this.onSeveredLand(o.ref, o.ref.prevSpeed); }
          }
        }
      });
      steps++;
      if (steps >= 3) break;
    }
    // v4.62：步进耗时 EMA + 自适应负载（EMA > 5ms 降到 0.5，回落到 < 3.2ms 恢复 1.0；带滞回防抖）
    const _ms = performance.now() - _t0;
    this._frames++;
    if (steps > 0) {
      this._stepMs = _ms / steps; this._stepsLast = steps;
      this._emaMs = this._emaMs > 0 ? this._emaMs * 0.88 + _ms * 0.12 : _ms;
      if (this._emaMs > 8.0 && this._loadScale > 0.5) this._loadScale = Math.max(0.5, this._loadScale - 0.25);
      else if (this._emaMs < 4.5 && this._loadScale < 1) this._loadScale = Math.min(1, this._loadScale + 0.25);
    } else { this._stepsLast = 0; }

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
    // v3.9：断肢刚体同步 / 淡出
    for (let i = this.severed.length - 1; i >= 0; i--) {
      const sv = this.severed[i];
      const t = sv.rb.translation(), q = sv.rb.rotation();
      sv.g.position.set(t.x, t.y, t.z); sv.g.quaternion.set(q.x, q.y, q.z, q.w);
      sv.life -= dt;
      if (sv.life < 2.0) sv.g.scale.setScalar(Math.max(0.02, sv.life / 2.0));
      if (sv.life <= 0) { this._removeSevered(sv); this.severed.splice(i, 1); }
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