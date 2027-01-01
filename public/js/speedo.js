// ═══════════════════════════════════════════════════════════════════════════
// v4.40 / v4.41：载具速率系统（speedo.js）
//   v4.41：极速只随倍率 ±12%（top = 1 + (倍率-1)×0.2），倍率主要改变动力输出（× 倍率^0.9），
//   不再出现 1.60× 把跑车推到 200+ km/h 的失真速度；新增「油门开度条」「N₂O 氮气瓶条」+ 氮气 / 换挡标签
//   · 驾驶载具时屏幕下方出现速度表：km/h 大数字 + 半圆速度弧（到红线区变色）+ 挡位（N / R / D1~D6）
//     + 转速条 + 状态标签（⛽油门 / 🛑刹车 / ⚡手刹）+ 车辆极速刻度 + 当前速率倍率
//   · 速率倍率（设置 → 操作与声音 → 载具速率）：0.60× ~ 1.60×，同时作用于
//     最高速度（maxSpeed × 倍率）、加速（engine × 倍率^0.7）、倒车限速（topSpeedRev × min(1.15, 倍率)）
//     覆盖全部可驾驶载具：跑车 / SUV / 皮卡 / 面包车 / 出租 / 公交 / 货车 / 直升机 / 快艇 / 游艇
//   · 自动记住到本机（localStorage · cs3d_vehspeed）；新增 / 重生的载具也会套用当前倍率（_syncNew）
// ═══════════════════════════════════════════════════════════════════════════
const LSKEY = 'cs3d_vehspeed';
const ARC_LEN = Math.PI * 88;                 // 半圆弧长（r=88）
const GEARS = [0, 0.16, 0.34, 0.52, 0.70, 0.86, 1.01];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const r2 = (v) => Math.round(v * 100) / 100;

export function speedMulLabel(m) {
  return m < 0.9 ? '悠闲' : m <= 1.1 ? '标准' : m <= 1.35 ? '运动' : '狂暴';
}

export class SpeedoSystem {
  constructor(G) {
    this.G = G;
    this.mul = 1;
    try { const v = JSON.parse(localStorage.getItem(LSKEY)); if (typeof v === 'number' && v >= 0.6 && v <= 1.6) this.mul = r2(v); } catch (e) {}
    this._el = null; this._p = null; this._cache = ''; this._lastT = -1; this._shown = false;
    this.apply();
  }

  /* 把当前倍率套用到所有可驾驶载具（spec 保存原厂数值，可随时还原） */
  apply() {
    const V = this.G.vehicles; if (!V || !V.vehicles) return 0;
    const m = this.mul, accM = Math.pow(m, 0.9), topM = 1 + (m - 1) * 0.2, revM = 1 + (m - 1) * 0.1;
    let n = 0;
    for (const v of V.vehicles) {
      const s = v.spec || v;
      if (typeof s.maxSpeed !== 'number') continue;
      v.maxSpeed = s.maxSpeed * topM;                     // v4.41：极速只做 ±12% 微调（合理控制车速上限）
      if (typeof s.engine === 'number') v.engine = s.engine * accM;
      if (typeof s.topSpeedRev === 'number') v.topSpeedRev = s.topSpeedRev * revM;
      n++;
    }
    this._applied = n; this._vehCount = V.vehicles.length;
    return n;
  }

  setMul(v) {
    v = clamp(r2(v), 0.6, 1.6);
    this.mul = v;
    try { localStorage.setItem(LSKEY, JSON.stringify(v)); } catch (e) {}
    this.apply();
    return v;
  }

  _build() {
    if (this._el) return;
    const el = document.createElement('div'); el.id = 'speedo'; el.className = 'hidden';
    el.innerHTML =
      `<div class="sp-head"><span class="sp-ico">🚗</span><span class="sp-name"></span><span class="sp-badge"></span></div>`
      + `<div class="sp-body">`
      + `<svg class="sp-svg" viewBox="0 0 220 126" aria-hidden="true">`
      + `<path class="sp-bg" d="M 22 112 A 88 88 0 0 1 198 112"/>`
      + `<path class="sp-red" d="M 184.3 64.8 A 88 88 0 0 1 198 112"/>`
      + `<path class="sp-mark" d="M 110 112 L 110 100"/><path class="sp-mark" d="M 46 112 L 55 104"/><path class="sp-mark" d="M 174 112 L 165 104"/>`
      + `<path class="sp-fg" d="M 22 112 A 88 88 0 0 1 198 112"/>`
      + `</svg>`
      + `<div class="sp-num"><b>0</b><i>km/h</i></div>`
      + `<div class="sp-gear">N</div>`
      + `</div>`
      + `<div class="sp-rpm"><i></i></div>`
      + `<div class="sp-bars">`
      + `<div class="sp-bar sp-thr"><em>油门</em><i><b></b></i><span>0%</span></div>`
      + `<div class="sp-bar sp-nos"><em>N₂O</em><i><b></b></i><span>100%</span></div>`
      + `</div>`
      + `<div class="sp-foot"><span class="sp-tags"></span><span class="sp-max"></span></div>`;
    document.body.appendChild(el);
    this._el = el;
    this._p = {
      ico: el.querySelector('.sp-ico'), name: el.querySelector('.sp-name'), badge: el.querySelector('.sp-badge'),
      fg: el.querySelector('.sp-fg'), num: el.querySelector('.sp-num b'), gear: el.querySelector('.sp-gear'),
      rpm: el.querySelector('.sp-rpm i'), tags: el.querySelector('.sp-tags'), max: el.querySelector('.sp-max'),
      thr: el.querySelector('.sp-thr b'), thrTxt: el.querySelector('.sp-thr span'),
      nos: el.querySelector('.sp-nos b'), nosTxt: el.querySelector('.sp-nos span'),
    };
    this._p.fg.style.strokeDasharray = `0 ${ARC_LEN.toFixed(1)}`;
  }

  update(dt, t) {
    const G = this.G, V = G.vehicles;
    const v = V && V.active;
    const on = !!(v && G.player && G.player.alive && !G.spec);
    if (!on) {
      if (this._shown) { this._shown = false; if (this._el) this._el.classList.add('hidden'); }
      this._cache = '';
      return;
    }
    this._build();
    if (!this._shown) { this._shown = true; this._el.classList.remove('hidden'); }
    if (this._lastT >= 0 && t - this._lastT < 0.045) return;   // 20Hz 刷新足够顺滑，省 DOM 写入
    this._lastT = t;

    // 若载具列表新增了车（重生 / 联机欢迎），补套倍率
    if ((V.vehicles.length !== this._vehCount) && (V.vehicles.length - this._vehCount > 0)) this.apply();

    const isHeli = !!v.heli, isBoat = !!v.boat;
    const signed = +(v.speed || 0);                    // m/s，沿车头方向（负 = 倒车）
    const kmh = Math.round(Math.abs(signed) * 3.6);
    const vmaxMs = v.maxSpeed || 1;
    const vmaxKmh = Math.round(vmaxMs * 3.6);
    const ratio = clamp(Math.abs(signed) / vmaxMs, 0, 1);

    // 挡位 + 转速
    let gear = 'N', rpm = 0.08;
    if (isHeli) { gear = '✈'; rpm = clamp(ratio, 0.08, 1); }
    else if (signed < -0.35) { gear = 'R'; rpm = clamp(Math.abs(signed) / Math.max(1, v.topSpeedRev || 8), 0.08, 1); }
    else if (Math.abs(signed) < 0.25) { gear = 'N'; rpm = 0.08; }
    else {
      let gi = 1;
      for (let i = 1; i < GEARS.length; i++) { if (ratio >= GEARS[i]) gi = i + 1; else break; }
      gi = Math.min(6, gi);
      gear = isBoat ? `B${gi}` : `D${gi}`;
      const lo = GEARS[gi - 1], hi = Math.min(1, GEARS[gi]);
      rpm = clamp((ratio - lo) / Math.max(0.05, hi - lo), 0.1, 1);
    }

    // 输入状态标签 + v4.41 油门开度 / 氮气 / 换挡
    const K = (G.player && G.player.keys) || { has: () => false };
    const W = K.has('KeyW') || K.has('ArrowUp'), S = K.has('KeyS') || K.has('ArrowDown'), HB = K.has('Space');
    const st = (G.vehphys && G.vehphys.peek) ? G.vehphys.peek(v) : null;
    const thr = st ? (st.throttle || 0) : (W ? 1 : 0);
    const nosF = st ? (st.nos === undefined ? 1 : st.nos) : 1;
    const nosOn = !!(st && st.nosOn);
    const shifting = !!(st && st.shiftT > 0);
    let tags = '';
    if (HB) tags += '<i class="tg hand">手刹</i>';
    else if (S && signed > 1.2) tags += '<i class="tg brake">刹车</i>';
    if (nosOn) tags += '<i class="tg nos">氮气</i>';
    else if (W) tags += '<i class="tg gas">油门</i>';
    if (shifting) tags += '<i class="tg shift">换挡</i>';
    if (!tags) tags = '<i class="tg idle">滑行</i>';

    const badge = isHeli ? '空中' : isBoat ? '水上' : '陆上';
    const ico = isHeli ? '🚁' : isBoat ? '🚤' : (v.kind === 'bus' ? '🚌' : v.kind === 'truck' ? '🚚' : v.kind === 'taxi' ? '🚕' : (v.kind === 'sports' || v.kind === 'muscle') ? '🏎️' : '🚗');
    const mulTxt = this.mul === 1 ? '' : ` · ×${this.mul.toFixed(2)} ${speedMulLabel(this.mul)}`;
    const key = `${ico}|${v.name}|${badge}|${kmh}|${gear}|${tags}|${vmaxKmh}|${mulTxt}|${Math.round(thr * 20)}|${Math.round(nosF * 50)}`;
    const P = this._p;
    if (key !== this._cache) {
      this._cache = key;
      P.ico.textContent = ico; P.name.textContent = v.name; P.badge.textContent = badge;
      P.num.textContent = kmh; P.gear.textContent = gear;
      P.gear.classList.toggle('rev', gear === 'R');
      P.tags.innerHTML = tags;
      P.max.textContent = `极速 ${vmaxKmh} km/h${mulTxt}`;
      P.thr.style.width = Math.round(thr * 100) + '%';
      P.thrTxt.textContent = Math.round(thr * 100) + '%';
      P.nos.style.width = Math.round(nosF * 100) + '%';
      P.nosTxt.textContent = Math.round(nosF * 100) + '%';
      P.nos.parentElement.classList.toggle('on', nosOn);
      P.nos.parentElement.classList.toggle('low', nosF < 0.2);
    }
    // 连续变化：速度弧 + 转速条 + 超速配色
    P.fg.style.strokeDasharray = `${(ratio * ARC_LEN).toFixed(1)} ${ARC_LEN.toFixed(1)}`;
    P.rpm.style.width = Math.round(rpm * 100) + '%';
    this._el.classList.toggle('hot', ratio >= 0.8 && ratio < 0.94);
    this._el.classList.toggle('max', ratio >= 0.94);
    this._el.classList.toggle('nos', nosOn);
  }
}
