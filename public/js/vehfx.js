// ═══════════════════════════════════════════════════════════════════════════
// v4.41：载具加速动画与特效（vehfx.js）
//   · 车身姿态：加速抬头（车尾下沉）/ 刹车点头 / 过弯侧倾 / 换挡顿挫 —— 叠加在物理四元数之上，不改物理
//   · 氮气：车尾排气管喷出蓝色加力火焰（加色混合、抖动），松开即熄灭
//   · 轮胎烟：起步打滑 / 手刹甩尾 / 大油门翘头时后轮扬烟（Sprite 池，跟随车辆）
//   · 换挡回火：升挡瞬间排气管短促橙色回火 + 镜头轻震
//   · 镜头：氮气与急加速时 FOV 拉伸（推背感）+ 镜头抖动系数（由 vehicles.cameraUpdate 读取）
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

function _smokeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.45, 'rgba(230,235,240,0.42)'); g.addColorStop(1, 'rgba(210,215,225,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class VehFxSystem {
  constructor(G) {
    this.G = G;
    this.scene = G.engine.scene;
    this.fovAdd = 0; this.camShake = 0; this.nos = false;
    this._flames = new WeakMap();
    this._smoke = [];
    this._smokeTex = _smokeTex();
    this._smokeGeoTimer = 0;
    this._buildPool();
    this._shadowOff = false;
  }

  _buildPool() {
    const N = 30;
    for (let i = 0; i < N; i++) {
      const mat = new THREE.SpriteMaterial({ map: this._smokeTex, color: 0xdfe4ec, transparent: true, opacity: 0, depthWrite: false });
      const sp = new THREE.Sprite(mat); sp.visible = false; this.scene.add(sp);
      this._smoke.push({ sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 0.4, s1: 1.6, a0: 0.55 });
    }
  }
  _spawnSmoke(x, y, z, vx, vz, s0 = 0.45, s1 = 1.9, life = 1.0, a0 = 0.6, col = 0xdfe4ec) {
    let best = null;
    for (const p of this._smoke) { if (p.life <= 0) { best = p; break; } if (!best || p.life < best.life) best = p; }
    if (!best) return;
    best.sp.visible = true; best.sp.position.set(x, y, z);
    best.sp.material.color.setHex(col); best.sp.material.opacity = a0;
    best.sp.scale.set(s0, s0, 1);
    best.life = life; best.max = life; best.vx = vx; best.vy = 1.1 + Math.random() * 0.9; best.vz = vz;
    best.s0 = s0; best.s1 = s1; best.a0 = a0;
  }

  /* 排气管氮气火焰（第一次开到该车时创建：2 根蓝色外焰 + 白色内焰） */
  _getFlames(v) {
    let f = this._flames.get(v);
    if (f) return f;
    const grp = new THREE.Group(); grp.visible = false;
    const geo = new THREE.ConeGeometry(0.085, 1.0, 8, 1, true); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -0.5);
    const geo2 = new THREE.ConeGeometry(0.045, 0.62, 7, 1, true); geo2.rotateX(-Math.PI / 2); geo2.translate(0, 0, -0.31);
    const mOut = new THREE.MeshBasicMaterial({ color: 0x54b8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mIn = new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mFire = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const B = -v.spec.hy, sx = v.spec.hx * 0.36, yy = B + 0.09, zz = -v.spec.hz - 0.06;
    f = { grp, out: [], fire: mFire, mOut };
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(geo, mOut); a.position.set(s * sx, yy, zz); grp.add(a);
      const b = new THREE.Mesh(geo2, mIn); b.position.set(s * sx, yy, zz); grp.add(b);
      f.out.push(a, b);
    }
    v.group.add(grp);
    this._flames.set(v, f);
    return f;
  }

  /* 每帧调用（主循环里、physics.update 之后） */
  update(dt, t) {
    const G = this.G, V = G.vehicles;
    // 烟池推进（与是否有车无关）
    for (const p of this._smoke) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sp.visible = false; p.sp.material.opacity = 0; continue; }
      const k = 1 - p.life / p.max;
      p.sp.position.x += p.vx * dt; p.sp.position.z += p.vz * dt; p.sp.position.y += p.vy * dt;
      const s = p.s0 + (p.s1 - p.s0) * k;
      p.sp.scale.set(s, s, 1);
      p.sp.material.opacity = p.a0 * Math.pow(1 - k, 1.3);
    }
    const v = V && V.active;
    if (!v || !G.player || !G.player.alive) { this.fovAdd = 0; this.camShake = 0; this.nos = false; return; }
    const st = G.vehphys ? G.vehphys.peek(v) : null;
    if (!st) { this.fovAdd = 0; this.camShake = 0; return; }

    // —— 车身姿态：加速抬头 / 刹车点头 / 换挡顿挫 / 过弯侧倾 ——
    const speed = v.speed || 0;
    let av = null; try { av = v.rb.angvel(); } catch (e) {}
    const yawRate = av ? av.y : 0;
    const latAcc = yawRate * speed;
    const rollT = clamp(latAcc * 0.0085, -0.075, 0.075);
    const shiftDip = st.shiftT > 0 ? -0.014 : 0;
    const pitchT = clamp(-st.accel * 0.0052, -0.052, 0.058) + shiftDip;
    // v4.62：悬挂姿态 3.0 —— 二阶弹簧-阻尼（ω≈10.5 rad/s，ζ≈0.55 轻微回弹），碰撞骤减速注入冲击角速度
    if (v._jolt) { st.pitchVel = (st.pitchVel || 0) + v._jolt * 0.24; v._jolt = 0; }
    const KSP = 110, CSP = 11.6, dts = Math.min(dt, 0.05);
    st.pitchVel = (st.pitchVel || 0) + (-KSP * (st.pitch - pitchT) - CSP * (st.pitchVel || 0)) * dts;
    st.pitch = clamp(st.pitch + st.pitchVel * dts, -0.12, 0.12);
    st.rollVel = (st.rollVel || 0) + (-KSP * (st.roll - rollT) - CSP * (st.rollVel || 0)) * dts;
    st.roll = clamp(st.roll + st.rollVel * dts, -0.14, 0.14);
    if (v.heli || v.boat) { st.pitch *= 0.3; st.pitchVel *= 0.3; }
    // 以物理四元数为基准重新叠加（幂等，不受调用频率影响）
    const q = v.rb.rotation();
    v.group.quaternion.set(q.x, q.y, q.z, q.w);
    if (Math.abs(st.pitch) > 1e-4 || Math.abs(st.roll) > 1e-4) {
      _q1.setFromAxisAngle(_axisX, st.pitch); _q2.setFromAxisAngle(_axisZ, st.roll);
      v.group.quaternion.multiply(_q1).multiply(_q2);
    }
    // 打滑时车轮视觉空转（后轮更快）
    if (st.wheelSpin > 0.02 && v.wheels && v.wheels.length >= 4) {
      st._spinExtra = (st._spinExtra || 0) + dt * 34 * st.wheelSpin;
      for (let i = 2; i < 4; i++) {
        const w = v.wheels[i]; const base = v.ctrl.wheelRotation(i) || 0;
        w.spin.rotation.x = base + st._spinExtra;
      }
    }

    // —— 氮气火焰 / 回火 ——
    const flames = (st.nosOn || st.backfire > 0 || st.shiftEvent) ? this._getFlames(v) : null;
    if (flames) {
      if (st.shiftEvent) st.backfire = 0.14;
      if (st.backfire > 0) st.backfire = Math.max(0, st.backfire - dt);
      const onNos = st.nosOn && !v.heli && !v.boat;
      flames.grp.visible = true;
      const fireOnly = !onNos && st.backfire > 0;
      flames.mOut.color.setHex(fireOnly ? 0xff7a1a : 0x54b8ff);
      for (let i = 0; i < flames.out.length; i++) {
        const m = flames.out[i];
        const fl = 0.78 + 0.35 * Math.sin(t * 46 + i * 2.1) + 0.12 * Math.random();
        const len = fireOnly ? 0.55 : 1.0;
        m.scale.set(fireOnly ? 0.9 : fl, fireOnly ? 0.9 : fl, fl * len);
      }
    } else if (this._flames.has(v)) {
      this._flames.get(v).grp.visible = false;
    }
    // 非激活车辆的火焰隐藏
    // （只在有对应火焰对象时检查少数载具，开销可忽略）

    // —— 轮胎烟 ——
    const K = G.player.keys || { has: () => false };
    const HB = K.has('Space');
    this._smokeGeoTimer -= dt;
    const rearWorld = (sx) => {
      _v3.set(sx * v.spec.track, -v.spec.hy + 0.12, -v.spec.wbR);
      v.group.localToWorld(_v3);
      return _v3;
    };
    if (!v.heli && !v.boat && this._smokeGeoTimer <= 0) {
      const fast = Math.abs(speed) > 2;
      const launch = st.wheelSpin > 0.45 && fast && Math.abs(speed) < 16;
      const drift = HB && fast && Math.abs(speed) > 4;
      if (launch || drift) {
        this._smokeGeoTimer = launch ? 0.04 : 0.06;
        for (const s of [-1, 1]) {
          const w = rearWorld(s);
          // v4.41：每轮两团（低位贴近胎面 + 高位上飘），起步白烟更成团
          this._spawnSmoke(w.x + (Math.random() - 0.5) * 0.2, w.y + 0.08, w.z + (Math.random() - 0.5) * 0.2, -v.speed * 0.12, 0, 0.5, drift ? 2.6 : 2.3, drift ? 1.35 : 1.2, 0.68, drift ? 0xe8e8ee : 0xd8dde6);
          this._spawnSmoke(w.x + (Math.random() - 0.5) * 0.3, w.y + 0.36, w.z + (Math.random() - 0.5) * 0.3, -v.speed * 0.10, 0, 0.42, drift ? 2.5 : 2.1, drift ? 1.25 : 1.1, 0.6, drift ? 0xe8e8ee : 0xd8dde6);
        }
      } else if (st.shiftEvent) {
        this._smokeGeoTimer = 0.03;
        const w = rearWorld(0.34);
        this._spawnSmoke(w.x, w.y + 0.1, w.z - 0.25, 0, 0, 0.18, 0.75, 0.32, 0.5, 0x9a9fa8);
      }
    }

    // —— 镜头参数（由 vehicles.cameraUpdate 读取） ——
    const fovT = (st.nosOn ? 7.5 : 0) + clamp(st.accel * 0.85, -2.5, 4.5) * (Math.abs(speed) > 6 ? 1 : 0.3);
    this.fovAdd += (fovT - this.fovAdd) * Math.min(1, dt * 4.5);
    const shakeT = st.nosOn ? 0.12 : (st.wheelSpin > 0.5 ? 0.08 : 0);
    this.camShake += (shakeT - this.camShake) * Math.min(1, dt * 8);
    this.nos = !!st.nosOn;
  }
}
