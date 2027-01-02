// ═══════════════════════════════════════════════════════════════════════════
// v4.41：载具物理 2.0（vehphys.js · 纯数值模型，不依赖 three，可独立在 node 里做台架仿真）
//   · 每类载具一套动力总成：峰值功率 power(kW) / 挡位速度比 gears[] / 红线转速 redline / 换挡时间
//     / 峰值扭矩转速比 peak / 牵引抓地 grip / 制动减速度 brake / 氮气 nosMul·nosCap·nosRegen
//   · 加速度按“功率受限”计算：F = P / max(v, vLow) × 油门 × 扭矩曲线；起步再受牵引极限限制（会打滑）
//   · 阻力 ∝ v²（由 P 与 vmax 反推 dragK = P / vmax³），所以最高速度是“自然收敛”到 vmax 的，
//     而不是到点硬截断；开氮气（功率 × nosMul）时极速自然上浮 nosMul^(1/3)
//   · 油门：电子油门渐进（0→100% 约 0.4s），松开回落；W = 油门，S = 刹车/倒车，空格 = 手刹
//   · 氮气：按住 Shift（+ 油门）消耗氮气瓶（满瓶 nosCap 秒），松开 nosRegen 秒回充
//   · 变速箱：自动升/降挡（按 gears[] 与 vmax 判定），换挡期间扭矩中断 shiftTime 秒并产生顿挫事件
// ═══════════════════════════════════════════════════════════════════════════

// 原厂调校表（与 VEHICLE_SPECS.maxSpeed 配套：gears[] 是“达到红线时车速 = 该比例 × 极速”）
export const VEH_TUNE = {
  sports:   { label: '跑车',   power: 205, gears: [0.14, 0.27, 0.43, 0.61, 0.80, 1.00], redline: 7600, idle: 950, shiftUp: 0.90, shiftDown: 0.56, shiftTime: 0.15, peak: 0.66, grip: 1.18, brake: 19, coast: 0.5, nosMul: 1.42, nosCap: 2.4, nosRegen: 7.0, vLow: 2.2, thrRate: 3.0 },
  muscle:   { label: '肌肉车', power: 225, gears: [0.17, 0.32, 0.49, 0.67, 0.85, 1.00], redline: 6200, idle: 780, shiftUp: 0.92, shiftDown: 0.52, shiftTime: 0.20, peak: 0.52, grip: 1.10, brake: 17, coast: 0.5, nosMul: 1.48, nosCap: 2.2, nosRegen: 7.5, vLow: 2.4, thrRate: 2.8 },
  police:   { label: '警车',   power: 205, gears: [0.16, 0.31, 0.47, 0.65, 0.83, 1.00], redline: 6600, idle: 860, shiftUp: 0.91, shiftDown: 0.54, shiftTime: 0.17, peak: 0.62, grip: 1.12, brake: 19, coast: 0.5, nosMul: 1.45, nosCap: 2.2, nosRegen: 7.5, vLow: 2.4, thrRate: 3.0 },
  suv:      { label: 'SUV',    power: 208, gears: [0.19, 0.36, 0.55, 0.76, 1.00], redline: 5800, idle: 780, shiftUp: 0.88, shiftDown: 0.54, shiftTime: 0.24, peak: 0.58, grip: 1.16, brake: 16, coast: 0.55, nosMul: 1.38, nosCap: 2.0, nosRegen: 8.0, vLow: 2.6, thrRate: 2.6 },
  pickup:   { label: '皮卡',   power: 184, gears: [0.19, 0.36, 0.55, 0.76, 1.00], redline: 5400, idle: 760, shiftUp: 0.88, shiftDown: 0.54, shiftTime: 0.26, peak: 0.55, grip: 1.12, brake: 15, coast: 0.6, nosMul: 1.36, nosCap: 2.0, nosRegen: 8.5, vLow: 2.6, thrRate: 2.5 },
  taxi:     { label: '出租车', power: 168,  gears: [0.18, 0.34, 0.52, 0.74, 1.00], redline: 6200, idle: 820, shiftUp: 0.88, shiftDown: 0.54, shiftTime: 0.22, peak: 0.62, grip: 1.06, brake: 16, coast: 0.5, nosMul: 1.38, nosCap: 2.0, nosRegen: 8.0, vLow: 2.5, thrRate: 2.8 },
  van:      { label: '面包车', power: 232,  gears: [0.20, 0.38, 0.58, 0.79, 1.00], redline: 4400, idle: 740, shiftUp: 0.86, shiftDown: 0.54, shiftTime: 0.30, peak: 0.50, grip: 1.02, brake: 14, coast: 0.6, nosMul: 1.28, nosCap: 1.6, nosRegen: 10.0, vLow: 2.8, thrRate: 2.2 },
  bus:      { label: '公交',   power: 278, gears: [0.20, 0.37, 0.56, 0.77, 1.00], redline: 2400, idle: 600, shiftUp: 0.84, shiftDown: 0.55, shiftTime: 0.52, peak: 0.48, grip: 0.96, brake: 11, coast: 0.7, nosMul: 1.14, nosCap: 1.0, nosRegen: 14.0, vLow: 3.0, thrRate: 1.6 },
  truck:    { label: '货车',   power: 168, gears: [0.20, 0.37, 0.56, 0.77, 1.00], redline: 2600, idle: 620, shiftUp: 0.84, shiftDown: 0.55, shiftTime: 0.48, peak: 0.48, grip: 0.95, brake: 11, coast: 0.7, nosMul: 1.15, nosCap: 1.1, nosRegen: 13.0, vLow: 3.0, thrRate: 1.7 },
  heli:     { label: '直升机', heli: true, nosMul: 1.24, nosCap: 3.0, nosRegen: 9.0 },
  speedboat:{ label: '快艇',   boat: true, power: 360, gears: [0.30, 0.55, 0.80, 1.00], redline: 6500, idle: 900, shiftUp: 0.95, shiftDown: 0.55, shiftTime: 0.1, peak: 0.7, grip: 3.0, brake: 8, coast: 0.9, nosMul: 1.0, nosCap: 1, nosRegen: 99, vLow: 3.0, thrRate: 2.4 },
  cruiser:  { label: '游艇',   boat: true, power: 170, gears: [0.35, 0.62, 0.85, 1.00], redline: 4200, idle: 700, shiftUp: 0.95, shiftDown: 0.55, shiftTime: 0.1, peak: 0.6, grip: 3.0, brake: 6, coast: 1.2, nosMul: 1.0, nosCap: 1, nosRegen: 99, vLow: 3.2, thrRate: 1.8 },
};

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const TUNE_DEFAULT = VEH_TUNE.taxi;

export function newDriveState() {
  return {
    throttle: 0, brake: 0, gear: 1, rpm: 0.08, shiftT: 0, shiftFlash: 0, shiftEvent: 0,
    nos: 1, nosOn: false, wheelSpin: 0, accel: 0, prevSpeed: 0, lastSpeed: 0,
    coast: 0, force: 0, pitch: 0, roll: 0, pitchVel: 0, rollVel: 0, backfire: 0, drifting: false,   // v4.62：二阶悬挂弹簧（姿态 + 角速度）
  };
}

/* ───────────── 纯函数：一步驱动计算 ─────────────
   ctx = { kind, dt, speed(带符号 m/s), mass, power(W), vmax(m/s), topRev(m/s), W, S, HB, NOS }
   返回 { force(N, +前进/-倒车), brakeDecel(m/s²), coast(m/s²), gear, rpm, nosOn, shiftEvent, wheelSpin }      */
export function stepDrive(st, ctx) {
  const tune = VEH_TUNE[ctx.kind] || TUNE_DEFAULT;
  const dt = ctx.dt, speed = ctx.speed, vmax = ctx.vmax;
  const out = { force: 0, brakeDecel: 0, coast: 0, shiftEvent: 0 };
  st.shiftEvent = 0;
  if (st.shiftFlash > 0) st.shiftFlash = Math.max(0, st.shiftFlash - dt);

  // —— 电子油门：渐进开、快收 ——
  const tgtThr = ctx.W ? 1 : 0;
  if (tgtThr > st.throttle) st.throttle = Math.min(1, st.throttle + dt * (tune.thrRate || 2.6));
  else if (tgtThr < st.throttle) st.throttle = Math.max(0, st.throttle - dt * 5.0);

  // —— 氮气 ——
  const wantNos = !!ctx.NOS && ctx.W && st.nos > 0.01 && !ctx.HB;
  if (wantNos) { st.nosOn = true; st.nos = Math.max(0, st.nos - dt / (tune.nosCap || 2)); }
  else { st.nosOn = false; if (!ctx.NOS || !ctx.W) st.nos = Math.min(1, st.nos + dt / (tune.nosRegen || 8)); }

  // —— 挡位（自动变速） ——
  const n = tune.gears.length;
  const upV = (g) => tune.gears[g - 1] * vmax;
  if (st.gear < 1) st.gear = 1;
  if (st.shiftT > 0) { st.shiftT = Math.max(0, st.shiftT - dt); }
  else if (speed > 0.2) {
    while (st.gear < n && speed > upV(st.gear) * (tune.shiftUp || 0.9) + 0.15) { st.gear++; st.shiftT = tune.shiftTime || 0.2; st.shiftFlash = 1; st.shiftEvent = 1; }
    while (st.gear > 1 && speed < upV(st.gear - 1) * (tune.shiftDown || 0.54)) { st.gear--; st.shiftT = (tune.shiftTime || 0.2) * 0.55; st.shiftFlash = 1; }
  }

  // —— 转速 + 扭矩曲线 ——
  const lo = st.gear > 1 ? upV(st.gear - 1) : 0, hi = upV(st.gear);
  const x = clamp((Math.max(0, speed) - lo) / Math.max(0.5, hi - lo), 0, 1.06);
  st.rpm = clamp((tune.idle + (tune.redline - tune.idle) * x) / tune.redline, 0.08, 1.0);
  const pk = tune.peak || 0.62;
  const torque = 1.0 - 0.92 * (x - pk) * (x - pk);
  const shiftCut = st.shiftT > 0 ? 0.10 : 1.0;

  let F = 0, brakeDecel = 0, coast = 0;
  const power = ctx.power * (st.nosOn ? (tune.nosMul || 1) : 1);
  const vEff = Math.max(Math.abs(speed), tune.vLow || 2.5);
  if (ctx.W && st.throttle > 0.02 && speed > -0.6) {
    st.gear = Math.max(1, st.gear);
    F = (power * st.throttle * torque * shiftCut) / vEff;
    // 牵引极限：起步 / 低速大扭矩会突破抓地 → 打滑（轮上力受限）
    const Ftrac = (tune.grip || 1) * ctx.mass * 9.81 * 0.55;
    if (F > Ftrac) {
      F = Ftrac;
      st.wheelSpin = Math.min(1, st.wheelSpin + dt * 3.5);
    } else st.wheelSpin = Math.max(0, st.wheelSpin - dt * 2.5);
    // 红线断油：到达极速后不再加速（防止氮气把车推到离谱速度，最多 nosMul^(1/3)）
    if (speed > vmax * 1.16) F *= 0.15;
  } else if (ctx.S && speed <= 0.5) {
    // 倒车（R 挡）：限速 topRev
    st.gear = -1; st.shiftT = 0; st.rpm = clamp(Math.abs(speed) / Math.max(1, ctx.topRev), 0.1, 1);
    if (speed > -ctx.topRev * 0.98) {
      const revPow = ctx.power * 0.55 * st.throttle;
      F = -revPow / Math.max(Math.abs(speed), 2.4);
      const Ftrac = (tune.grip || 1) * ctx.mass * 9.81 * 0.45;
      if (F < -Ftrac) F = -Ftrac;
    }
  } else if (speed <= 0.5 && !ctx.W) {
    st.gear = 1; st.shiftT = 0; st.rpm = Math.max(0.08, st.rpm - dt * 2.2);
  }

  // —— 制动 / 手刹 / 滑行 ——
  if (ctx.HB) brakeDecel = (tune.brake || 16) * 1.45;
  else if (ctx.S && speed > 0.5) brakeDecel = tune.brake || 16;
  else if (!ctx.W && !ctx.S && Math.abs(speed) > 0.25) coast = (tune.coast || 0.5) + 0.35 * st.rpm * (tune.heli ? 0 : 1);
  st.brake = brakeDecel;

  // —— 加速度平滑（用于车身俯仰 / 抬头 / 点头动画） ——
  const acc = (speed - st.prevSpeed) / Math.max(1e-4, dt);
  st.accel += (clamp(acc, -30, 30) - st.accel) * Math.min(1, dt * 5.0);
  st.prevSpeed = speed; st.lastSpeed = speed;

  out.force = F; out.brakeDecel = brakeDecel; out.coast = coast;
  out.gear = st.gear; out.rpm = st.rpm; out.nosOn = st.nosOn; out.shiftEvent = st.shiftEvent; out.wheelSpin = st.wheelSpin;
  return out;
}

/* ───────────── 运行时系统：挂在 G.vehphys，被 vehicles._drive / _fly / speedo / vehfx 调用 ───────────── */
export class VehPhysSystem {
  constructor(G) {
    this.G = G;
    this._st = new WeakMap();
    this._drag = new WeakMap();
    this._power = new WeakMap();
  }

  accMul() { const m = (this.G.speedo && this.G.speedo.mul) || 1; return Math.pow(m, 0.9); }
  tune(v) { return VEH_TUNE[v && v.kind] || TUNE_DEFAULT; }

  state(v) {
    let s = this._st.get(v);
    if (!s) { s = newDriveState(); this._st.set(v, s); }
    return s;
  }
  peek(v) { return this._st.get(v) || null; }

  onEnter(v) {
    const s = this.state(v);
    s.throttle = 0; s.gear = 1; s.shiftT = 0; s.shiftFlash = 0; s.shiftEvent = 0; s.accel = 0; s.prevSpeed = 0; s.backfire = 0; s.wheelSpin = 0;
  }
  onExit(v) {
    const s = this.peek(v);
    if (s) { s.throttle = 0; s.nosOn = false; s.accel = 0; s.wheelSpin = 0; }
  }

  // 功率（W）：原厂 power(kW) × 速率倍率^0.9；阻力系数由 P / vmax³ 反推（最高速自然收敛）
  power(v) {
    const tune = this.tune(v);
    const P = (tune.power || 90) * 1000 * this.accMul();
    this._power.set(v, P);
    return P;
  }
  dragK(v) {
    const vmax = Math.max(4, v.maxSpeed || 20);
    const tune = this.tune(v);
    const pk = tune.peak || 0.62;
    const tfTop = 1.0 - 0.92 * (1 - pk) * (1 - pk);          // 红线处扭矩系数：让 WOT 时极速正好收敛到 vmax
    const k = (this.power(v) * tfTop) / (vmax * vmax * vmax);
    this._drag.set(v, k);
    return k;
  }

  /* 陆上载具驱动：返回 { force, brakeDecel, coast, dragK, throttle, nosOn, gear, rpm, shiftEvent, wheelSpin } */
  drive(v, h, inp) {
    const tune = this.tune(v);
    const st = this.state(v);
    const am = this.accMul();
    // 载具类型 / 速率倍率 / v.maxSpeed 变化后 → 重算功率与风阻系数
    if (v._tuneKind !== v.kind || v._dragV !== v.maxSpeed || v._dragM !== am) {
      v._tuneKind = v.kind; v._dragV = v.maxSpeed; v._dragM = am;
      this.power(v); this.dragK(v);
    }
    const k = this.dragK(v);
    const r = stepDrive(st, {
      kind: v.kind, dt: h, speed: inp.speed, mass: v.mass || 1400,
      power: this.power(v), vmax: v.maxSpeed || 30, topRev: v.topSpeedRev || 8,
      W: inp.W, S: inp.S, HB: inp.HB, NOS: inp.NOS,
    });
    r.dragK = k; r.throttle = st.throttle; r.nitro = st.nos; r.tune = tune;
    return r;
  }

  /* 直升机涡轮（Shift + 上升/前进）：消耗同一氮气瓶，返回 { mul, nosOn, nos } */
  heliNos(v, h, on) {
    const tune = this.tune(v) || VEH_TUNE.heli;
    const st = this.state(v);
    const onOk = !!on && st.nos > 0.01;
    if (onOk) { st.nosOn = true; st.nos = Math.max(0, st.nos - h / (tune.nosCap || 3)); }
    else { st.nosOn = false; st.nos = Math.min(1, st.nos + h / (tune.nosRegen || 9)); }
    return { mul: onOk ? (tune.nosMul || 1.2) : 1, nosOn: onOk, nos: st.nos, nosCap: tune.nosCap || 3 };
  }

  /* 给 HUD / 速度表读取的快照 */
  info(v) {
    const st = this.peek(v);
    if (!st) return { throttle: 0, nos: 1, nosOn: false, gear: 0, rpm: 0.08, shiftFlash: 0, wheelSpin: 0, accel: 0, backfire: 0 };
    return st;
  }
}
