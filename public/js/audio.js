// WebAudio 程序化音效：所有枪声 / 换弹 / 脚步 / 爆炸 / 提示音都用振荡器 + 噪声实时合成，不依赖任何音频文件
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.noiseBuf = null;
    this.listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
    this._fireLoopNode = null;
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
    // 噪声缓冲（2 秒白噪声）
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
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
    src.connect(f); f.connect(g); out.connect(this.master);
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
    o.connect(g); out.connect(this.master);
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
      case 'flash': this._noise(t, 0.3, { type: 'highpass', freq: 2200, gain: 0.9 * v, pan }); this._tone(t, { freq: 3600, freqEnd: 2800, dur: 0.25, gain: 0.25 * v, pan }); break;
      case 'smoke': this._noise(t, 1.6, { type: 'highpass', freq: 1200, gain: 0.5 * v, attack: 0.15, pan }); this._tone(t, { freq: 220, freqEnd: 120, dur: 0.2, gain: 0.3 * v, pan }); break;
      case 'fire': this._noise(t, 0.45, { freq: 520, gain: 0.5 * v, pan }); this._noise(t + 0.1, 0.4, { type: 'highpass', freq: 900, gain: 0.22 * v, pan }); break;
      case 'glass': this._tone(t, { freq: 3200, freqEnd: 2400, dur: 0.08, type: 'triangle', gain: 0.3 * v, pan }); this._noise(t + 0.03, 0.12, { type: 'highpass', freq: 4000, gain: 0.3 * v, pan }); break;
      case 'bounce': this._noise(t, 0.04, { type: 'bandpass', freq: 1400, q: 4, gain: 0.25 * v, pan }); break;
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
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(); lfo.start();
    this._amb = { src, g };
  }
  setAmbient(v) { if (this._amb) this._amb.g.gain.value = v; }
}