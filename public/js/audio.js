// WebAudio 程序化音效：所有枪声 / 换弹 / 脚步 / 爆炸 / 提示音都用振荡器 + 噪声实时合成，不依赖任何音频文件
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.noiseBuf = null;
    this.listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
    this._fireLoopNode = null;
    // v3.8：空间声学总线（干声低通 / 卷积混响 / 地下延迟回声）
    this.input = null; this.lp = null; this.dry = null; this.wet = null; this.echo = null; this.space = 'outdoor';
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 9; comp.attack.value = 0.003; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // v3.8：声学总线 —— 所有音效先过 input → 低通 lp（室内 / 地下被闷住）→ dry → master；干声再分两路送到混响 / 回声
    this.input = this.ctx.createGain(); this.input.gain.value = 1;
    this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.4;
    this.dry = this.ctx.createGain(); this.dry.gain.value = 1;
    this.input.connect(this.lp); this.lp.connect(this.dry); this.dry.connect(this.master);
    // 卷积混响（程序生成衰减噪声 IR）：室内 / 地下才有湿润声场
    this.wet = this.ctx.createGain(); this.wet.gain.value = 0.06;
    const conv = this.ctx.createConvolver(); conv.buffer = this._makeIR(2.3, 2.6);
    this.input.connect(conv); conv.connect(this.wet); this.wet.connect(this.master);
    // 地下延迟回声（0.26s 反馈滤波延迟）
    this.echo = this.ctx.createGain(); this.echo.gain.value = 0.0;
    const dly = this.ctx.createDelay(1.0); dly.delayTime.value = 0.26;
    const fb = this.ctx.createGain(); fb.gain.value = 0.36;
    const ef = this.ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 1400;
    this.input.connect(dly); dly.connect(ef); ef.connect(fb); fb.connect(dly);
    ef.connect(this.echo); this.echo.connect(this.master);
    // 噪声缓冲（2 秒白噪声）
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  // v3.8：程序生成混响脉冲响应（立体声衰减噪声）
  _makeIR(dur = 2.2, decay = 2.8) {
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * dur);
    const buf = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (0.6 + 0.4 * Math.sin(t * 60 + ch));
      }
    }
    return buf;
  }

  // v3.8：切换听者所处空间（室外 / 室内 / 地下 / 楼梯 / 高架桥面）→ 平滑调整闷响低通 + 混响 + 回声
  setSpace(space) {
    if (!this.ctx || space === this.space) return;
    this.space = space;
    const c = this.ctx, t = c.currentTime;
    const P = {
      outdoor:     { lp: 20000, wet: 0.05, echo: 0.00 },
      indoor:      { lp: 6200,  wet: 0.30, echo: 0.10 },
      underground: { lp: 3000,  wet: 0.45, echo: 0.22 },
      stairs:      { lp: 12000, wet: 0.20, echo: 0.06 },
      elevated:    { lp: 16000, wet: 0.10, echo: 0.02 },
    }[space] || { lp: 20000, wet: 0.05, echo: 0 };
    this.lp.frequency.setTargetAtTime(P.lp, t, 0.12);
    this.wet.gain.setTargetAtTime(P.wet, t, 0.18);
    this.echo.gain.setTargetAtTime(P.echo, t, 0.18);
  }

  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  setListener(x, y, z, yaw) { this.listener.x = x; this.listener.y = y; this.listener.z = z; this.listener.yaw = yaw; }

  _noise(t0, dur, { type = 'lowpass', freq = 1000, q = 0.8, gain = 0.5, freqEnd = null, attack = 0.002, pan = 0 }) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + attack + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    let out = g;
    if (pan !== 0 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    src.connect(f); f.connect(g); out.connect(this.input || this.master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + attack + dur + 0.05);
  }

  _tone(t0, { freq = 200, freqEnd = null, dur = 0.1, type = 'sine', gain = 0.4, attack = 0.002, pan = 0 }) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + attack + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    let out = g;
    if (pan !== 0 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(this.input || this.master);
    o.start(t0); o.stop(t0 + attack + dur + 0.05);
  }

  // 主入口：name 为音效名，opts {vol, pan, rate}
  play(name, opts = {}) {
    if (!this.ctx) { if (!opts.lazy) this.init(); if (!this.ctx) return; }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime + 0.001;
    const v = (opts.vol === undefined ? 1 : opts.vol);
    const pan = opts.pan || 0;
    const rate = opts.rate || 1;
    switch (name) {
      case 'rifle': this._noise(t, 0.16, { freq: 1500, freqEnd: 300, gain: 0.85 * v, q: 0.9, pan }); this._noise(t, 0.35, { freq: 500, gain: 0.35 * v, pan }); this._tone(t, { freq: 190 * rate, freqEnd: 52, dur: 0.13, gain: 0.75 * v, pan }); break;
      case 'rifle_sd': this._noise(t, 0.09, { type: 'bandpass', freq: 1600, q: 1.4, gain: 0.5 * v, pan }); this._tone(t, { freq: 200 * rate, freqEnd: 70, dur: 0.08, gain: 0.35 * v, pan }); break;
      case 'mg': this._noise(t, 0.14, { freq: 1100, freqEnd: 240, gain: 0.85 * v, q: 0.8, pan }); this._noise(t, 0.3, { freq: 380, gain: 0.35 * v, pan }); this._tone(t, { freq: 150 * rate, freqEnd: 45, dur: 0.12, gain: 0.7 * v, pan }); break;
      case 'smg': this._noise(t, 0.11, { freq: 2000, freqEnd: 500, gain: 0.7 * v, q: 0.9, pan }); this._tone(t, { freq: 230 * rate, freqEnd: 80, dur: 0.07, gain: 0.5 * v, pan }); break;
      case 'pistol': this._noise(t, 0.10, { freq: 2400, freqEnd: 700, gain: 0.7 * v, q: 0.8, pan }); this._noise(t, 0.22, { freq: 700, gain: 0.22 * v, pan }); this._tone(t, { freq: 260 * rate, freqEnd: 90, dur: 0.07, gain: 0.55 * v, pan }); break;
      case 'pistol_sd': this._noise(t, 0.07, { type: 'bandpass', freq: 1700, q: 1.6, gain: 0.5 * v, pan }); this._tone(t, { freq: 180, freqEnd: 90, dur: 0.05, gain: 0.25 * v, pan }); break;
      case 'deagle': this._noise(t, 0.18, { freq: 1800, freqEnd: 350, gain: 0.95 * v, q: 0.8, pan }); this._noise(t, 0.45, { freq: 420, gain: 0.4 * v, pan }); this._tone(t, { freq: 170 * rate, freqEnd: 42, dur: 0.16, gain: 0.85 * v, pan }); break;
      case 'shotgun': this._noise(t, 0.32, { freq: 1400, freqEnd: 180, gain: 1.0 * v, q: 0.7, pan }); this._noise(t, 0.5, { freq: 300, gain: 0.45 * v, pan }); this._tone(t, { freq: 130 * rate, freqEnd: 38, dur: 0.22, gain: 0.95 * v, pan }); break;
      case 'sniper': this._noise(t, 0.5, { freq: 1800, freqEnd: 160, gain: 1.0 * v, q: 0.6, pan }); this._noise(t, 0.9, { freq: 260, gain: 0.5 * v, pan }); this._noise(t, 0.05, { type: 'highpass', freq: 3500, gain: 0.6 * v, pan }); this._tone(t, { freq: 140 * rate, freqEnd: 32, dur: 0.35, gain: 1.0 * v, pan }); break;
      case 'knife': this._noise(t, 0.12, { type: 'bandpass', freq: 900, freqEnd: 2600, q: 2.0, gain: 0.45 * v, pan }); break;
      case 'knife_hit': this._noise(t, 0.09, { freq: 900, gain: 0.7 * v, pan }); this._tone(t, { freq: 320, freqEnd: 120, dur: 0.08, gain: 0.5 * v, pan }); break;
      case 'draw': this._noise(t, 0.05, { type: 'bandpass', freq: 2600, q: 2, gain: 0.3 * v, pan }); this._noise(t + 0.06, 0.04, { type: 'bandpass', freq: 1500, q: 2, gain: 0.3 * v, pan }); break;
      case 'reload_mag': this._noise(t, 0.05, { type: 'bandpass', freq: 1200, q: 2, gain: 0.4 * v, pan }); this._noise(t + 0.05, 0.08, { freq: 420, gain: 0.35 * v, pan }); break;
      case 'reload_in': this._noise(t, 0.06, { freq: 700, gain: 0.45 * v, pan }); this._noise(t + 0.07, 0.05, { type: 'bandpass', freq: 2100, q: 2.5, gain: 0.4 * v, pan }); break;
      case 'reload_bolt': this._noise(t, 0.07, { type: 'bandpass', freq: 1700, q: 3, gain: 0.5 * v, pan }); this._noise(t + 0.11, 0.07, { type: 'bandpass', freq: 1200, q: 3, gain: 0.5 * v, pan }); break;
      case 'shell': this._tone(t, { freq: 2400 + Math.random() * 800, freqEnd: 1600, dur: 0.06, type: 'triangle', gain: 0.12 * v, pan }); break;
      case 'step': this._noise(t, 0.06, { freq: 380 + Math.random() * 120, gain: 0.22 * v, pan }); this._tone(t, { freq: 90, freqEnd: 50, dur: 0.04, gain: 0.12 * v, pan }); break;
      case 'land': this._noise(t, 0.1, { freq: 260, gain: 0.35 * v, pan }); this._tone(t, { freq: 80, freqEnd: 40, dur: 0.08, gain: 0.3 * v, pan }); break;
      case 'jump': this._noise(t, 0.06, { type: 'bandpass', freq: 600, q: 1.2, gain: 0.14 * v, pan }); break;
      case 'hit': this._tone(t, { freq: 1500, freqEnd: 1100, dur: 0.035, type: 'square', gain: 0.14 * v }); this._noise(t, 0.03, { freq: 2500, gain: 0.22 * v }); break;
      case 'hit_armor': this._tone(t, { freq: 900, freqEnd: 700, dur: 0.05, type: 'triangle', gain: 0.2 * v }); break;
      case 'headshot': this._tone(t, { freq: 2300, freqEnd: 1700, dur: 0.09, type: 'triangle', gain: 0.32 * v }); this._noise(t, 0.04, { type: 'highpass', freq: 3000, gain: 0.3 * v }); break;
      case 'kill': this._tone(t, { freq: 880, dur: 0.07, type: 'triangle', gain: 0.26 * v }); this._tone(t + 0.07, { freq: 1320, dur: 0.12, type: 'triangle', gain: 0.26 * v }); break;
      case 'hitmarker_armor': this._tone(t, { freq: 600, dur: 0.03, type: 'square', gain: 0.1 * v }); break;
      case 'hurt': this._tone(t, { freq: 190, freqEnd: 90, dur: 0.15, type: 'sawtooth', gain: 0.3 * v }); this._noise(t, 0.12, { freq: 500, gain: 0.35 * v }); break;
      case 'death': this._tone(t, { freq: 300, freqEnd: 60, dur: 0.6, type: 'sawtooth', gain: 0.3 * v }); break;
      case 'explosion': this._noise(t, 1.1, { freq: 1600, freqEnd: 90, gain: 1.0 * v, q: 0.6, pan }); this._noise(t, 0.45, { type: 'highpass', freq: 1800, gain: 0.5 * v, pan }); this._tone(t, { freq: 95, freqEnd: 26, dur: 0.7, gain: 1.0 * v, pan }); break;
      // v4.30：弹射物武器音效（RPG 火箭发射 / 榴弹发射器 / 子弹跳弹）
      case 'rpg': this._noise(t, 0.75, { freq: 950, freqEnd: 110, gain: 1.0 * v, q: 0.7, pan }); this._tone(t, { freq: 95, freqEnd: 45, dur: 0.55, type: 'sawtooth', gain: 0.55 * v, pan }); this._noise(t + 0.08, 0.9, { freq: 600, freqEnd: 140, gain: 0.55 * v, q: 0.6, pan }); break;
      case 'gl': this._tone(t, { freq: 170, freqEnd: 62, dur: 0.26, type: 'triangle', gain: 0.85 * v, pan }); this._noise(t, 0.3, { freq: 850, freqEnd: 170, gain: 0.65 * v, pan }); break;
      case 'ricochet': this._tone(t, { freq: 2800 + Math.random() * 900, freqEnd: 1150, dur: 0.18, type: 'triangle', gain: 0.3 * v, pan }); this._noise(t, 0.08, { type: 'highpass', freq: 2400, gain: 0.22 * v, pan }); break;
      case 'flash': this._noise(t, 0.3, { type: 'highpass', freq: 2200, gain: 0.9 * v, pan }); this._tone(t, { freq: 3600, freqEnd: 2800, dur: 0.25, gain: 0.25 * v, pan }); break;
      case 'smoke': this._noise(t, 1.6, { type: 'highpass', freq: 1200, gain: 0.5 * v, attack: 0.15, pan }); this._tone(t, { freq: 220, freqEnd: 120, dur: 0.2, gain: 0.3 * v, pan }); break;
      case 'fire': this._noise(t, 0.45, { freq: 520, gain: 0.5 * v, pan }); this._noise(t + 0.1, 0.4, { type: 'highpass', freq: 900, gain: 0.22 * v, pan }); break;
      case 'glass': this._tone(t, { freq: 3200, freqEnd: 2400, dur: 0.08, type: 'triangle', gain: 0.3 * v, pan }); this._noise(t + 0.03, 0.12, { type: 'highpass', freq: 4000, gain: 0.3 * v, pan }); break;
      // ── v3.8：玻璃窗碎裂 / 玻璃受击 / 材质脚步 / 道具破碎 / 翻窗 ──
      case 'glass_hit': {
        const f0 = 2600 + Math.random() * 1800;
        this._tone(t, { freq: f0, freqEnd: f0 * 0.72, dur: 0.06, type: 'triangle', gain: 0.22 * v, pan });
        this._noise(t, 0.05, { type: 'highpass', freq: 4200, gain: 0.26 * v, pan });
        break;
      }
      case 'glass_break': {
        // 主破片 + 一串高频玻璃雨（随机音高 / 随机时间，像整扇窗哗啦碎落）
        this._noise(t, 0.16, { type: 'highpass', freq: 2800, gain: 0.75 * v, pan });
        this._noise(t, 0.22, { freq: 650, freqEnd: 180, gain: 0.45 * v, pan });
        const n = 11 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) {
          const tt = t + 0.015 + Math.random() * 0.55, f = 2300 + Math.random() * 3600;
          this._tone(tt, { freq: f, freqEnd: f * 0.86, dur: 0.03 + Math.random() * 0.07, type: 'triangle', gain: (0.12 + Math.random() * 0.16) * v * (1 - i * 0.035), pan: Math.max(-0.9, Math.min(0.9, pan + (Math.random() - 0.5) * 0.4)) });
        }
        this._noise(t + 0.05, 0.5, { type: 'highpass', freq: 5200, gain: 0.2 * v, attack: 0.02, pan });   // 碎片落地沙沙声
        break;
      }
      case 'break_wood': this._noise(t, 0.17, { freq: 900, freqEnd: 220, gain: 0.8 * v, q: 0.7, pan }); this._noise(t + 0.03, 0.22, { type: 'bandpass', freq: 450, q: 1.4, gain: 0.5 * v, pan }); this._tone(t, { freq: 150, freqEnd: 60, dur: 0.12, type: 'triangle', gain: 0.5 * v, pan }); for (let i = 0; i < 3; i++) this._tone(t + 0.04 + Math.random() * 0.16, { freq: 700 + Math.random() * 700, freqEnd: 420, dur: 0.035, type: 'square', gain: 0.1 * v, pan }); break;
      case 'break_metal': this._noise(t, 0.22, { type: 'bandpass', freq: 1500, freqEnd: 500, q: 2.4, gain: 0.6 * v, pan }); this._tone(t, { freq: 320, freqEnd: 120, dur: 0.35, type: 'sawtooth', gain: 0.25 * v, pan }); this._tone(t + 0.02, { freq: 1720, freqEnd: 1580, dur: 0.25, type: 'triangle', gain: 0.18 * v, pan }); this._noise(t + 0.05, 0.35, { freq: 380, gain: 0.4 * v, pan }); break;
      case 'step_wood': this._noise(t, 0.055, { type: 'bandpass', freq: 430 + Math.random() * 90, q: 1.3, gain: 0.26 * v, pan }); this._tone(t, { freq: 155 + Math.random() * 25, freqEnd: 96, dur: 0.05, type: 'triangle', gain: 0.16 * v, pan }); break;
      case 'step_tile': this._noise(t, 0.035, { type: 'bandpass', freq: 2200 + Math.random() * 500, q: 2.2, gain: 0.2 * v, pan }); this._tone(t, { freq: 1700 + Math.random() * 300, freqEnd: 1100, dur: 0.028, type: 'triangle', gain: 0.1 * v, pan }); this._noise(t, 0.05, { freq: 350, gain: 0.14 * v, pan }); break;
      case 'step_concrete': this._noise(t, 0.055, { type: 'bandpass', freq: 720 + Math.random() * 200, q: 1.2, gain: 0.25 * v, pan }); this._noise(t, 0.04, { freq: 300, gain: 0.16 * v, pan }); break;
      case 'step_carpet': this._noise(t, 0.07, { type: 'lowpass', freq: 230 + Math.random() * 60, gain: 0.3 * v, pan }); this._tone(t, { freq: 70, freqEnd: 46, dur: 0.05, gain: 0.12 * v, pan }); break;
      case 'step_metal': this._noise(t, 0.04, { type: 'bandpass', freq: 1300 + Math.random() * 300, q: 3, gain: 0.24 * v, pan }); this._tone(t, { freq: 235 + Math.random() * 40, freqEnd: 170, dur: 0.1, type: 'triangle', gain: 0.1 * v, pan }); this._noise(t, 0.05, { freq: 260, gain: 0.16 * v, pan }); break;
      case 'step_stair': this._noise(t, 0.05, { type: 'bandpass', freq: 640 + Math.random() * 180, q: 1.6, gain: 0.26 * v, pan }); this._tone(t, { freq: 128 + Math.random() * 20, freqEnd: 82, dur: 0.055, type: 'triangle', gain: 0.15 * v, pan }); break;
      case 'vault': this._noise(t, 0.09, { type: 'bandpass', freq: 520, freqEnd: 900, q: 1.1, gain: 0.26 * v, pan }); this._tone(t, { freq: 140, freqEnd: 190, dur: 0.08, type: 'triangle', gain: 0.12 * v, pan }); this._noise(t + 0.07, 0.06, { freq: 300, gain: 0.18 * v, pan }); break;
      case 'bounce': this._noise(t, 0.04, { type: 'bandpass', freq: 1400, q: 4, gain: 0.25 * v, pan }); break;
      // ── v3.9：人物疼痛（惨叫 / 闷哼 / 肉声中弹 / 骨折 / 断肢撕裂 / 血溅 / 心跳）──
      case 'pain': {
        // 受击闷哼：低频喉音（锯齿波快速下滑）+ 胸腔噪声，rate 随机改变音高形成多人差异
        const f = (150 + Math.random() * 40) * rate;
        this._tone(t, { freq: f, freqEnd: f * 0.55, dur: 0.16 + Math.random() * 0.08, type: 'sawtooth', gain: 0.24 * v, attack: 0.015, pan });
        this._tone(t, { freq: f * 2.1, freqEnd: f * 1.1, dur: 0.12, type: 'triangle', gain: 0.1 * v, attack: 0.02, pan });
        this._noise(t, 0.14, { type: 'bandpass', freq: 620 + Math.random() * 200, q: 2.2, gain: 0.26 * v, attack: 0.02, pan });
        break;
      }
      case 'pain_self': {
        // 自己受伤：更近更沉的闷哼 + 呼吸抽气
        this._tone(t, { freq: 120 * rate, freqEnd: 70 * rate, dur: 0.22, type: 'sawtooth', gain: 0.3 * v, attack: 0.01, pan });
        this._noise(t, 0.2, { type: 'bandpass', freq: 520, freqEnd: 340, q: 2.4, gain: 0.32 * v, attack: 0.015, pan });
        this._noise(t + 0.06, 0.14, { type: 'highpass', freq: 1600, gain: 0.12 * v, attack: 0.03, pan });   // 倒抽凉气
        break;
      }
      case 'flesh_hit': {
        // 子弹打进肉里：低频湿闷 "噗" + 软组织撕裂
        this._noise(t, 0.09, { type: 'lowpass', freq: 520, freqEnd: 180, q: 1.6, gain: 0.55 * v, pan });
        this._tone(t, { freq: 120 * rate, freqEnd: 48, dur: 0.08, type: 'triangle', gain: 0.32 * v, pan });
        this._noise(t + 0.015, 0.08, { type: 'bandpass', freq: 1300, freqEnd: 500, q: 1.8, gain: 0.18 * v, pan });
        break;
      }
      case 'armor_hit': {
        // 防弹衣 / 头盔挡住子弹：金属闷响 + 叮
        this._tone(t, { freq: 760 + Math.random() * 200, freqEnd: 420, dur: 0.07, type: 'triangle', gain: 0.28 * v, pan });
        this._tone(t, { freq: 2300 + Math.random() * 500, dur: 0.1, type: 'sine', gain: 0.1 * v, pan });
        this._noise(t, 0.05, { type: 'highpass', freq: 2600, gain: 0.26 * v, pan });
        this._tone(t, { freq: 130, freqEnd: 62, dur: 0.09, type: 'sine', gain: 0.3 * v, pan });
        break;
      }
      case 'bone_snap': {
        // 骨折：干脆的 "咔嚓" 两声 + 高频碎响
        this._noise(t, 0.035, { type: 'bandpass', freq: 2100, q: 3.5, gain: 0.6 * v, pan });
        this._tone(t, { freq: 900, freqEnd: 320, dur: 0.03, type: 'square', gain: 0.22 * v, pan });
        this._noise(t + 0.055, 0.045, { type: 'bandpass', freq: 1500, q: 3.2, gain: 0.5 * v, pan });
        this._tone(t + 0.055, { freq: 640, freqEnd: 260, dur: 0.04, type: 'square', gain: 0.16 * v, pan });
        break;
      }
      case 'limb_tear': {
        // 手脚被打断：骨头碎裂 + 肌肉撕裂湿响 + 血喷
        this._noise(t, 0.035, { type: 'bandpass', freq: 2000, q: 3.4, gain: 0.6 * v, pan });
        this._noise(t + 0.04, 0.22, { type: 'bandpass', freq: 520, freqEnd: 1900, q: 1.3, gain: 0.62 * v, pan });
        this._tone(t + 0.04, { freq: 210 * rate, freqEnd: 70, dur: 0.2, type: 'sawtooth', gain: 0.34 * v, pan });
        this._noise(t + 0.16, 0.26, { type: 'lowpass', freq: 480, freqEnd: 150, gain: 0.55 * v, pan });
        this._tone(t + 0.2, { freq: 78, freqEnd: 34, dur: 0.2, type: 'sine', gain: 0.5 * v, pan });
        break;
      }
      case 'gore_splat': {
        // 血肉 / 断肢落地：湿重的一摊
        this._noise(t, 0.16, { type: 'lowpass', freq: 620, freqEnd: 160, q: 1.4, gain: 0.6 * v, pan });
        this._noise(t + 0.02, 0.12, { type: 'bandpass', freq: 1100, freqEnd: 380, q: 1.6, gain: 0.3 * v, pan });
        this._tone(t, { freq: 95, freqEnd: 40, dur: 0.14, type: 'sine', gain: 0.45 * v, pan });
        break;
      }
      case 'heartbeat': {
        // 濒死心跳：咚—咚 两下低频
        this._tone(t, { freq: 66, freqEnd: 40, dur: 0.13, type: 'sine', gain: 0.55 * v });
        this._tone(t + 0.19, { freq: 58, freqEnd: 34, dur: 0.16, type: 'sine', gain: 0.42 * v });
        break;
      }
      case 'pain_breath': {
        // 疼痛喘息：带通噪声两段一吸一呼
        this._noise(t, 0.24, { type: 'bandpass', freq: 700, freqEnd: 1100, q: 1.8, gain: 0.22 * v, attack: 0.06, pan });
        this._noise(t + 0.34, 0.3, { type: 'bandpass', freq: 560, freqEnd: 380, q: 1.8, gain: 0.18 * v, attack: 0.03, pan });
        break;
      }
      // v4.0：状态音效
      case 'status_bad': {
        // 中了负面状态：两声下行方波提示
        this._tone(t, { freq: 420, freqEnd: 300, dur: 0.11, type: 'square', gain: 0.14 * v });
        this._tone(t + 0.12, { freq: 300, freqEnd: 190, dur: 0.16, type: 'square', gain: 0.13 * v });
        break;
      }
      case 'cough': {
        // 呛烟咳嗽：短促带通噪声 两声
        this._noise(t, 0.1, { type: 'bandpass', freq: 900, freqEnd: 500, q: 2.2, gain: 0.3 * v, attack: 0.015, pan });
        this._noise(t + 0.16, 0.13, { type: 'bandpass', freq: 760, freqEnd: 420, q: 2.4, gain: 0.24 * v, attack: 0.015, pan });
        break;
      }
      case 'gas': {
        // 毒气弹：嘶嘶泄气声
        this._noise(t, 0.5, { type: 'highpass', freq: 2400, freqEnd: 5200, q: 0.9, gain: 0.35 * v, attack: 0.04 });
        this._noise(t + 0.12, 0.6, { type: 'bandpass', freq: 3000, q: 1.2, gain: 0.22 * v, attack: 0.1 });
        break;
      }
      case 'burn': {
        // 火焰灼烧：低频噪声 + 噼啪
        this._noise(t, 0.3, { type: 'lowpass', freq: 520, freqEnd: 360, q: 0.7, gain: 0.22 * v, attack: 0.03 });
        this._noise(t + 0.05, 0.04, { type: 'highpass', freq: 2600, gain: 0.12 * v });
        this._noise(t + 0.18, 0.03, { type: 'highpass', freq: 3200, gain: 0.09 * v });
        break;
      }
      case 'frost': {
        // 冰霜：高频晶莹下行
        this._tone(t, { freq: 2100, freqEnd: 900, dur: 0.24, type: 'sine', gain: 0.16 * v });
        this._tone(t + 0.05, { freq: 3100, freqEnd: 1500, dur: 0.18, type: 'triangle', gain: 0.08 * v });
        break;
      }
      case 'buy': this._tone(t, { freq: 1400, dur: 0.05, type: 'triangle', gain: 0.22 * v }); this._tone(t + 0.06, { freq: 1900, dur: 0.09, type: 'triangle', gain: 0.22 * v }); this._noise(t, 0.06, { freq: 900, gain: 0.2 * v }); break;
      case 'click': this._tone(t, { freq: 1100, dur: 0.025, type: 'square', gain: 0.12 * v }); break;
      case 'deny': this._tone(t, { freq: 220, dur: 0.12, type: 'square', gain: 0.18 * v }); break;
      case 'beep': this._tone(t, { freq: 880, dur: 0.12, type: 'sine', gain: 0.3 * v }); break;
      case 'go': this._tone(t, { freq: 660, dur: 0.1, type: 'square', gain: 0.25 * v }); this._tone(t + 0.12, { freq: 990, dur: 0.22, type: 'square', gain: 0.25 * v }); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * 0.11, { freq: f, dur: 0.2, type: 'triangle', gain: 0.24 * v })); break;
      case 'lose': [523, 466, 392, 311].forEach((f, i) => this._tone(t + i * 0.13, { freq: f, dur: 0.24, type: 'sine', gain: 0.24 * v })); break;
      case 'scope': this._noise(t, 0.04, { type: 'bandpass', freq: 2800, q: 3, gain: 0.2 * v }); break;
      case 'siren': this._tone(t, { freq: 520 * rate, freqEnd: 1060 * rate, dur: 0.52, type: 'sawtooth', gain: 0.15 * v, attack: 0.05, pan }); this._tone(t, { freq: 262 * rate, freqEnd: 530 * rate, dur: 0.52, type: 'square', gain: 0.045 * v, attack: 0.05, pan }); break;   // v1.4 警笛
      // ── v1.7：搜刮 / 开锁 / 开柜 音效 ──
      case 'pickup': this._tone(t, { freq: 620 + Math.random() * 80, freqEnd: 900, dur: 0.07, type: 'triangle', gain: 0.24 * v, pan }); this._noise(t, 0.05, { type: 'bandpass', freq: 2400, q: 2.5, gain: 0.2 * v, pan }); break;
      case 'search': this._noise(t, 0.16 + Math.random() * 0.08, { type: 'bandpass', freq: 1700 + Math.random() * 900, freqEnd: 1200, q: 1.4, gain: 0.3 * v, pan }); this._tone(t + 0.05, { freq: 300 + Math.random() * 140, dur: 0.05, type: 'triangle', gain: 0.08 * v, pan }); break;
      case 'unlock': this._tone(t, { freq: 1900, dur: 0.02, type: 'square', gain: 0.14 * v, pan }); this._tone(t + 0.07, { freq: 2300, dur: 0.02, type: 'square', gain: 0.14 * v, pan }); this._tone(t + 0.14, { freq: 1500, dur: 0.03, type: 'square', gain: 0.18 * v, pan }); this._tone(t + 0.2, { freq: 420, freqEnd: 240, dur: 0.16, type: 'triangle', gain: 0.26 * v, pan }); break;
      case 'door': this._noise(t, 0.42, { type: 'bandpass', freq: 520 + Math.random() * 160, freqEnd: 260, q: 3.2, gain: 0.3 * v, attack: 0.05, pan }); this._tone(t + 0.05, { freq: 150, freqEnd: 82, dur: 0.3, type: 'sawtooth', gain: 0.1 * v, pan }); this._tone(t + 0.4, { freq: 210, dur: 0.05, type: 'triangle', gain: 0.2 * v, pan }); break;
      // ── v3.5：徽章技能（蓄力 / 震地 / 疾影 / 圣盾 / 贯日炮 / 血怒）──
      case 'charge': this._tone(t, { freq: 220 * rate, freqEnd: 440 * rate, dur: 0.22, type: 'triangle', gain: 0.22 * v, attack: 0.04 }); break;
      case 'charge_tick': this._tone(t, { freq: 520 * rate, dur: 0.04, type: 'triangle', gain: 0.16 * v }); this._tone(t, { freq: 780 * rate, dur: 0.03, type: 'sine', gain: 0.08 * v }); break;
      case 'charge_full': this._tone(t, { freq: 880, dur: 0.07, type: 'triangle', gain: 0.26 * v }); this._tone(t + 0.07, { freq: 1320, dur: 0.12, type: 'triangle', gain: 0.26 * v }); break;
      case 'charm_quake': this._noise(t, 0.7, { freq: 480, freqEnd: 60, gain: 1.0 * v, q: 0.5, pan }); this._tone(t, { freq: 110 * rate, freqEnd: 28, dur: 0.55, type: 'sine', gain: 0.95 * v, pan }); this._noise(t + 0.02, 0.3, { freq: 1800, freqEnd: 300, gain: 0.4 * v, pan }); break;
      case 'charm_blitz': this._noise(t, 0.22, { type: 'bandpass', freq: 900, freqEnd: 3200, q: 1.6, gain: 0.55 * v, pan }); this._tone(t, { freq: 300 * rate, freqEnd: 900 * rate, dur: 0.16, type: 'sawtooth', gain: 0.22 * v, pan }); break;
      case 'charm_ward': [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * 0.05, { freq: f, dur: 0.22, type: 'sine', gain: 0.2 * v, pan })); this._noise(t, 0.3, { type: 'highpass', freq: 2400, gain: 0.24 * v, pan }); break;
      case 'charm_rail': this._tone(t, { freq: 1800 * rate, freqEnd: 120, dur: 0.42, type: 'sawtooth', gain: 0.42 * v, pan }); this._noise(t, 0.5, { freq: 2200, freqEnd: 160, gain: 0.8 * v, q: 0.7, pan }); this._tone(t + 0.05, { freq: 70, freqEnd: 30, dur: 0.4, type: 'sine', gain: 0.7 * v, pan }); break;
      case 'charm_fury': this._tone(t, { freq: 130 * rate, freqEnd: 260 * rate, dur: 0.45, type: 'sawtooth', gain: 0.32 * v, attack: 0.06, pan }); this._noise(t, 0.35, { freq: 380, gain: 0.4 * v, pan }); this._tone(t + 0.18, { freq: 390 * rate, dur: 0.16, type: 'square', gain: 0.14 * v, pan }); break;
      case 'charm_pick': [660, 880, 1320].forEach((f, i) => this._tone(t + i * 0.06, { freq: f, dur: 0.18, type: 'triangle', gain: 0.22 * v })); break;
      default: this._tone(t, { freq: 700, dur: 0.04, gain: 0.15 * v });
    }
  }

  // 3D 空间音效：根据听者位置与朝向计算音量与左右声道
  spatial(name, x, y, z, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const L = this.listener;
    const dx = x - L.x, dy = y - L.y, dz = z - L.z;
    const dist = Math.hypot(dx, dy, dz);
    const base = opts.vol === undefined ? 1 : opts.vol;
    const maxD = opts.maxDist || 70;
    if (dist > maxD) return;
    const vol = base * Math.max(0.04, 1 / (1 + dist * 0.085));
    const ang = Math.atan2(-dx, -dz) - L.yaw;   // 相对朝向
    const pan = Math.max(-0.85, Math.min(0.85, Math.sin(ang)));
    this.play(name, { vol, pan, rate: opts.rate });
  }

  // 环境风声（低频噪声，循环）
  startAmbient() {
    this.init();
    if (!this.ctx || this._amb) return;
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.3;
    const g = c.createGain(); g.gain.value = 0.05;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.11;
    const lfoG = c.createGain(); lfoG.gain.value = 0.025;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(this.input || this.master);
    src.start(); lfo.start();
    this._amb = { src, g };
  }
  setAmbient(v) { if (this._amb) this._amb.g.gain.value = v; }
}