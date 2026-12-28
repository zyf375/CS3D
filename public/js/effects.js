// 战斗特效：弹孔贴花 / 火花 / 灰尘 / 血迹 / 曳光弹 / 枪口焰 / 爆炸 / 烟雾 / 燃烧区域 / 屏幕震动
import * as THREE from 'three';

function radialTex(size, stops, irregular = false) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) grd.addColorStop(p, col);
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  if (irregular) {
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28, r = size * (0.34 + Math.random() * 0.16);
      g.beginPath(); g.arc(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, size * (0.03 + Math.random() * 0.08), 0, 6.3); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Effects {
  constructor(scene, map) {
    this.scene = scene; this.map = map;
    this.shake = 0;
    this._tmpV = new THREE.Vector3(); this._tmpV2 = new THREE.Vector3(); this._tmpO = new THREE.Object3D();

    this.tex = {
      hole: radialTex(64, [[0, 'rgba(8,8,8,1)'], [0.45, 'rgba(18,16,14,0.95)'], [0.72, 'rgba(40,36,30,0.55)'], [1, 'rgba(60,55,45,0)']], true),
      scorch: radialTex(128, [[0, 'rgba(6,5,4,0.92)'], [0.5, 'rgba(14,12,10,0.6)'], [1, 'rgba(20,18,15,0)']], true),
      flash: radialTex(128, [[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,214,120,0.95)'], [0.55, 'rgba(255,150,40,0.55)'], [1, 'rgba(255,90,0,0)']]),
      glow: radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,220,160,0.6)'], [1, 'rgba(255,160,60,0)']]),
      smoke: radialTex(128, [[0, 'rgba(225,222,215,0.95)'], [0.45, 'rgba(190,188,182,0.7)'], [0.8, 'rgba(150,148,145,0.25)'], [1, 'rgba(140,140,140,0)']], true),
      blood: radialTex(64, [[0, 'rgba(150,10,10,0.95)'], [0.5, 'rgba(110,8,8,0.6)'], [1, 'rgba(80,5,5,0)']]),
      ring: radialTex(128, [[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]),
    };

    /* ---------- 弹孔 / 焦痕 贴花池 ---------- */
    this.decalMax = 140;
    this.decals = [];
    const dGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < this.decalMax; i++) {
      const m = new THREE.Mesh(dGeo, new THREE.MeshBasicMaterial({
        map: this.tex.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      m.visible = false; m.renderOrder = 2; scene.add(m); this.decals.push(m);
    }
    this.decalIdx = 0;

    /* ---------- 曳光弹池 ---------- */
    this.tracers = [];
    for (let i = 0; i < 28; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(geo, mat); line.frustumCulled = false; line.visible = false; scene.add(line);
      this.tracers.push({ line, life: 0, max: 0.07 });
    }
    this.tracerIdx = 0;

    /* ---------- 枪口焰 sprite + 闪光灯池 ---------- */
    this.muzzles = [];
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.flash, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(mat); s.visible = false; scene.add(s);
      this.muzzles.push({ s, life: 0 });
    }
    this.muzzleIdx = 0;
    this.flashLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 14, 2); l.visible = false; scene.add(l);
      this.flashLights.push({ l, life: 0 });
    }
    this.flashLightIdx = 0;

    /* ---------- 火花粒子（Points，叠加混合） ---------- */
    this.sparkMax = 260;
    this.sparkList = [];
    this.sparkPos = new Float32Array(this.sparkMax * 3);
    this.sparkCol = new Float32Array(this.sparkMax * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    sg.setDrawRange(0, 0);
    const sm = new THREE.PointsMaterial({ size: 0.075, map: this.tex.glow, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    this.sparkPoints = new THREE.Points(sg, sm); this.sparkPoints.frustumCulled = false; scene.add(this.sparkPoints);

    /* ---------- 烟尘 / 血雾 喷团池 ---------- */
    this.puffs = [];
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.smoke, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(mat); s.visible = false; scene.add(s);
      this.puffs.push({ s, life: 0, max: 0.5, vx: 0, vy: 0, vz: 0, s0: 0.3, s1: 0.9, op: 0.7 });
    }
    this.puffIdx = 0;

    /* ---------- 爆炸火球池 ---------- */
    this.booms = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.tex.flash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, color: 0xffc070 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.visible = false; scene.add(m);
      this.booms.push({ m, life: 0, max: 0.38, r: 4 });
    }
    this.boomIdx = 0;

    /* ---------- 烟雾云（会遮挡视线） ---------- */
    this.smokes = [];   // {group, sprites:[{s,base,phase}], pos, radius, life, max, active}
    /* ---------- 燃烧区域 ---------- */
    this.fires = [];    // {group, sprites, light, pos, radius, life, max}
    this.dynamicLights = 0;
    this.fxExtra = [];       // v3.5：徽章技能临时特效（冲击波 / 光束 / 护盾罩 / 血怒光环 / 残影）
  }
  _addFx(fn, life, onEnd) { const o = { t: 0, life, fn, onEnd }; this.fxExtra.push(o); return o; }

  /* ------------------------------ 贴花 ------------------------------ */
  decal(point, normal, type = 'hole', scale = 0.13) {
    const m = this.decals[this.decalIdx++ % this.decalMax];
    m.material.map = type === 'scorch' ? this.tex.scorch : this.tex.hole;
    m.material.needsUpdate = true;
    this._tmpV.set(point[0] + normal[0] * 0.015, point[1] + normal[1] * 0.015, point[2] + normal[2] * 0.015);
    m.position.copy(this._tmpV);
    this._tmpO.position.copy(this._tmpV);
    this._tmpO.lookAt(this._tmpV.x + normal[0], this._tmpV.y + normal[1], this._tmpV.z + normal[2]);
    m.quaternion.copy(this._tmpO.quaternion);
    m.rotateZ(Math.random() * Math.PI * 2);
    const s = scale * (0.8 + Math.random() * 0.45);
    m.scale.set(s, s, s);
    m.visible = true;
  }

  /* ------------------------------ 命中反馈 ------------------------------ */
  impact(point, normal, mat, kind = 'bullet') {
    this.decal(point, normal, 'hole', 0.12);
    const n = normal;
    if (mat === 'metal' || mat === 'container') {
      this._sparks(point, n, 10, 0xffd080, 5.5);
    } else if (mat === 'wood') {
      this._puff(point, n, 0x9a7a4e, 2, 0.35);
      this._sparks(point, n, 3, 0xe0b070, 2.5);
    } else {
      this._puff(point, n, 0xcbb690, 2, 0.5);
      this._sparks(point, n, 2, 0xffe0a0, 2.0);
    }
  }

  blood(point, dir, armor = false) {
    const d = [dir[0] || 0, dir[1] || 0, dir[2] || 0];
    this._puff(point, [-d[0] * 0.5, 0.3, -d[2] * 0.5], armor ? 0xffd070 : 0x9a1010, 3, 0.45);
  }

  /* ------------------------------ 抛射物 / 枪口 ------------------------------ */
  tracer(from, to, color = 0xffe2a0) {
    const t = this.tracers[this.tracerIdx++ % this.tracers.length];
    const pos = t.line.geometry.attributes.position;
    pos.setXYZ(0, from[0], from[1], from[2]); pos.setXYZ(1, to[0], to[1], to[2]);
    pos.needsUpdate = true;
    t.line.material.color.setHex(color);
    t.line.material.opacity = 0.85;
    t.life = 0.07; t.max = 0.07; t.line.visible = true;
  }

  muzzleFlash(pos, dir, opts = {}) {
    const size = opts.size || 0.5;
    const mk = this.muzzles[this.muzzleIdx++ % this.muzzles.length];
    mk.s.position.set(pos[0], pos[1], pos[2]);
    mk.s.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    mk.s.material.rotation = Math.random() * 6.28;
    mk.s.material.opacity = 1; mk.s.visible = true; mk.life = 0.06;
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1], pos[2]);
    fl.l.color.setHex(opts.color || 0xffb060);
    fl.l.intensity = opts.light || 18; fl.l.visible = true; fl.life = 0.06;
  }

  /* ------------------------------ 爆炸 / 烟雾 / 燃烧 ------------------------------ */
  explosion(pos, radius = 8.5) {
    const b = this.booms[this.boomIdx++ % this.booms.length];
    b.m.position.set(pos[0], pos[1], pos[2]);
    b.m.scale.setScalar(0.6); b.m.material.opacity = 1; b.m.visible = true;
    b.life = 0.38; b.max = 0.38; b.r = radius * 0.42;
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1] + 0.5, pos[2]); fl.l.color.setHex(0xffa040);
    fl.l.intensity = 120; fl.l.visible = true; fl.life = 0.35;
    this._sparks(pos, [0, 1, 0], 46, 0xffb050, 12, false);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28, r = Math.random() * radius * 0.45;
      this._puff([pos[0] + Math.cos(a) * r, pos[1] + 0.4 + Math.random(), pos[2] + Math.sin(a) * r], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0x55504a, 1, 2.4, 0.55);
    }
    this.decal([pos[0], 0.01, pos[2]], [0, 1, 0], 'scorch', radius * 0.55);
    this.shake = Math.max(this.shake, 0.6);
  }

  flashBurst(pos) {
    const b = this.booms[this.boomIdx++ % this.booms.length];
    b.m.position.set(pos[0], pos[1], pos[2]);
    b.m.material.color.setHex(0xffffff);
    b.m.scale.setScalar(0.5); b.m.material.opacity = 1; b.m.visible = true; b.life = 0.2; b.max = 0.2; b.r = 3.5;
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1], pos[2]); fl.l.color.setHex(0xffffff); fl.l.intensity = 200; fl.l.visible = true; fl.life = 0.2;
    setTimeout(() => { b.m.material.color.setHex(0xffc070); }, 240);
  }

  smokeCloud(pos, radius = 4.8, duration = 16) {
    const group = new THREE.Group();
    const sprites = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.smoke, transparent: true, depthWrite: false, opacity: 0, color: 0xd8d8d4 });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * 6.28, rr = Math.pow(Math.random(), 0.6) * radius * 0.72;
      s.position.set(Math.cos(a) * rr, 0.7 + Math.random() * 1.6, Math.sin(a) * rr);
      s.scale.setScalar(radius * (0.9 + Math.random() * 0.7));
      s.material.rotation = Math.random() * 6.28;
      group.add(s); sprites.push({ s, base: s.scale.x, phase: Math.random() * 6.28, ys: s.position.y });
    }
    group.position.set(pos[0], 0, pos[2]);
    this.scene.add(group);
    this.smokes.push({ group, sprites, pos: [pos[0], 0, pos[2]], radius, life: duration, max: duration, rise: Math.random() * 6 });
  }

  fireArea(pos, radius = 3.4, duration = 7) {
    const group = new THREE.Group();
    const sprites = [];
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.flash, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, color: 0xff8a30 });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * 6.28, rr = Math.pow(Math.random(), 0.7) * radius;
      s.position.set(Math.cos(a) * rr, 0.25 + Math.random() * 0.4, Math.sin(a) * rr);
      s.scale.setScalar(0.8 + Math.random() * 1.1);
      group.add(s);
      sprites.push({ s, base: s.scale.x, phase: Math.random() * 6.28, x: s.position.x, y: s.position.y, z: s.position.z, speed: 1.2 + Math.random() * 1.4 });
    }
    group.position.set(pos[0], 0, pos[2]);
    const light = new THREE.PointLight(0xff7a20, 22, radius * 3.5, 2);
    light.position.set(pos[0], 1.0, pos[2]);
    this.scene.add(group); this.scene.add(light);
    this.fires.push({ group, sprites, light, pos: [pos[0], 0, pos[2]], radius, life: duration, max: duration });
  }

  /* ------------------------------ 内部：粒子 ------------------------------ */
  _sparks(point, normal, count, color, speed = 5, gravity = true) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      if (this.sparkList.length >= this.sparkMax) this.sparkList.shift();
      const rx = (Math.random() - 0.5), ry = (Math.random() - 0.5), rz = (Math.random() - 0.5);
      const s = speed * (0.35 + Math.random() * 0.9);
      this.sparkList.push({
        x: point[0], y: point[1], z: point[2],
        vx: (normal[0] * 0.8 + rx) * s, vy: (normal[1] * 0.8 + ry * 0.9 + 0.25) * s, vz: (normal[2] * 0.8 + rz) * s,
        life: 0.25 + Math.random() * 0.35, max: 0.6, r: c.r, g: c.g, b: c.b, grav: gravity ? 12 : 4,
      });
    }
  }

  _puff(point, dir, color, count = 1, scale = 0.5, opacity = 0.65) {
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.puffIdx++ % this.puffs.length];
      p.s.position.set(point[0] + (Math.random() - 0.5) * 0.1, point[1], point[2] + (Math.random() - 0.5) * 0.1);
      p.s.material.color.setHex(color);
      p.s.material.map = color === 0x9a1010 || color === 0xffd070 ? this.tex.blood : this.tex.smoke;
      p.s.material.opacity = opacity; p.s.visible = true;
      p.vx = (dir[0] || 0) * 0.9 + (Math.random() - 0.5) * 0.6;
      p.vy = (dir[1] === undefined ? 0.3 : dir[1]) * 0.7 + 0.2 + Math.random() * 0.3;
      p.vz = (dir[2] || 0) * 0.9 + (Math.random() - 0.5) * 0.6;
      p.s0 = scale * 0.35; p.s1 = scale * (1.0 + Math.random() * 0.5); p.s.scale.setScalar(p.s0);
      p.op = opacity; p.max = 0.45 + Math.random() * 0.25; p.life = p.max;
      p.s.material.rotation = Math.random() * 6.28;
    }
  }

  /* ------------------------------ 每帧更新 ------------------------------ */

  /* ══════════════════════════ v3.5：徽章技能特效 ══════════════════════════ */
  // 震地冲击波：两圈扩散光环 + 尘环 + 火花 + 闪光
  shockwave(pos, radius, color = 0xffb347) {
    const yaw = pos[1] + 0.08;
    const g1 = new THREE.RingGeometry(0.74, 1, 60), g2 = new THREE.RingGeometry(0.88, 1, 60);
    const m1 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m2 = new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(g1, m1), ring2 = new THREE.Mesh(g2, m2);
    for (const r of [ring, ring2]) { r.rotation.x = -Math.PI / 2; r.position.set(pos[0], yaw, pos[2]); r.renderOrder = 3; this.scene.add(r); }
    this._addFx((k) => {
      const s = 0.35 + (radius - 0.35) * Math.pow(k, 0.55);
      ring.scale.setScalar(s); m1.opacity = Math.max(0, 1 - k) * 0.95;
      ring2.scale.setScalar(Math.max(0.1, s * 0.7)); m2.opacity = Math.max(0, 1 - k) * 0.6;
    }, 0.55, () => { this.scene.remove(ring); this.scene.remove(ring2); g1.dispose(); g2.dispose(); m1.dispose(); m2.dispose(); });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; this._puff([pos[0] + Math.cos(a) * radius * 0.55, pos[1] + 0.25, pos[2] + Math.sin(a) * radius * 0.55], [Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9], 0xa89880, 1, 1.7, 0.5); }
    this._sparks([pos[0], pos[1] + 0.3, pos[2]], [0, 1, 0], 34, color, 9, false);
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1] + 1.0, pos[2]); fl.l.color.setHex(color); fl.l.intensity = 70; fl.l.visible = true; fl.life = 0.35;
  }

  // 贯日光束：三层叠加圆柱（白芯 + 橙光 + 外晕），从起点到终点
  beam(from, to, color = 0xff7a59, dur = 0.3) {
    const a = new THREE.Vector3(from[0], from[1], from[2]), b = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(b, a); const len = Math.max(0.05, dir.length());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mk = (r, op, col) => {
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(geo, mat); m.position.copy(mid); m.quaternion.copy(q); m.scale.set(r, len, r); m.renderOrder = 4; this.scene.add(m); return { m, mat, r, op };
    };
    const core = mk(0.085, 1, 0xffffff), glow = mk(0.24, 0.5, color), halo = mk(0.46, 0.18, color);
    this._addFx((k) => {
      const w = Math.max(0.04, 1 - k * 0.85);
      for (const o of [core, glow, halo]) { o.m.scale.set(o.r * w, len, o.r * w); o.mat.opacity = o.op * (1 - k); }
    }, dur, () => {
      for (const o of [core, glow, halo]) { this.scene.remove(o.m); o.mat.dispose(); }
      geo.dispose();
    });
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(from[0], from[1], from[2]); fl.l.color.setHex(color); fl.l.intensity = 60; fl.l.visible = true; fl.life = 0.26;
    this._sparks([to[0], to[1], to[2]], [0, 1, 0], 26, color, 8, false);
  }

  // 圣盾护盾罩：跟着玩家走的金色能量球壳
  wardBurst(pos, color = 0xffd86b, dur = 6) {
    const geo = new THREE.SphereGeometry(1.1, 22, 14);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.position.set(pos.x, pos.y + 0.95, pos.z); m.renderOrder = 3; this.scene.add(m);
    const geo2 = new THREE.IcosahedronGeometry(1.13, 1);
    const mat2 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const m2 = new THREE.Mesh(geo2, mat2); m2.position.copy(m.position); this.scene.add(m2);
    this._addFx((k) => {
      const t = k * dur;
      m.position.set(pos.x, pos.y + 0.95, pos.z); m2.position.copy(m.position);
      m2.rotation.y = t * 1.4; m2.rotation.x = t * 0.7;
      const pulse = 0.9 + Math.sin(t * 7) * 0.06;
      m.scale.setScalar(pulse); m2.scale.setScalar(pulse);
      const fade = Math.min(1, (1 - k) * 8);
      mat.opacity = (0.16 + 0.1 * Math.sin(t * 7)) * fade; mat2.opacity = 0.32 * fade;
      if (k > 0.97) { this._sparks([pos.x, pos.y + 0.9, pos.z], [0, 1, 0], 14, color, 4, false); }
    }, Math.max(0.4, dur), () => { this.scene.remove(m); this.scene.remove(m2); geo.dispose(); geo2.dispose(); mat.dispose(); mat2.dispose(); });
    this._sparks([pos.x, pos.y + 0.9, pos.z], [0, 1, 0], 20, color, 5, false);
  }

  // 血怒光环：脚下旋转的红环 + 全身红光
  furyAura(pos, color = 0xff4d4d, dur = 8) {
    const g1 = new THREE.RingGeometry(0.55, 0.75, 40), m1 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(g1, m1); ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, pos.y + 0.06, pos.z); this.scene.add(ring);
    const g2 = new THREE.SphereGeometry(0.85, 16, 10), m2 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
    const aura = new THREE.Mesh(g2, m2); aura.position.set(pos.x, pos.y + 1.0, pos.z); this.scene.add(aura);
    let acc = 0;
    this._addFx((k, dt) => {
      const t = k * dur;
      ring.position.set(pos.x, pos.y + 0.06, pos.z); ring.rotation.z = t * 2.2; ring.scale.setScalar(1 + Math.sin(t * 9) * 0.08);
      aura.position.set(pos.x, pos.y + 1.0, pos.z);
      const fade = Math.min(1, (1 - k) * 10);
      m1.opacity = 0.75 * fade; m2.opacity = (0.1 + 0.05 * Math.sin(t * 11)) * fade;
      acc += dt || 0.016;
      if (acc > 0.09) { acc = 0; this._sparks([pos.x + (Math.random() - 0.5) * 0.5, pos.y + 0.4 + Math.random() * 1.2, pos.z + (Math.random() - 0.5) * 0.5], [0, 1, 0], 2, color, 2.2, false); }
    }, Math.max(0.3, dur), () => { this.scene.remove(ring); this.scene.remove(aura); g1.dispose(); g2.dispose(); m1.dispose(); m2.dispose(); });
  }

  // 疾影冲刺：起跳炸环 + 残影
  dashBurst(pos, color = 0x5fd7ff) {
    const g = new THREE.RingGeometry(0.5, 0.72, 36), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(g, m); ring.position.set(pos.x, pos.y + 0.7, pos.z); ring.lookAt(pos.x, pos.y + 0.7 + 0.1, pos.z + 1); this.scene.add(ring);
    this._addFx((k) => { ring.scale.setScalar(0.5 + k * 2.6); m.opacity = (1 - k) * 0.85; }, 0.26, () => { this.scene.remove(ring); g.dispose(); m.dispose(); });
    this._sparks([pos.x, pos.y + 0.9, pos.z], [0, 1, 0], 16, color, 6, false);
  }
  dashGhost(pos, yaw, color = 0x5fd7ff) {
    const mat = new THREE.SpriteMaterial({ map: this.tex.glow, color, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(mat); s.position.set(pos.x, pos.y + 0.95, pos.z); s.scale.set(0.9, 1.75, 1); this.scene.add(s);
    this._addFx((k) => { mat.opacity = 0.6 * (1 - k); s.scale.set(0.9 + k * 0.4, 1.75, 1); }, 0.22, () => { this.scene.remove(s); mat.dispose(); });
  }

  // 蓄力：向身体汇聚的光点 + 脚下小光环（每 0.15s 调一次）
  charmCharge(pos, k, color = 0xffb347, id = '') {
    const a = Math.random() * 6.28, r = 0.9 + Math.random() * 0.6;
    const c = new THREE.Color(color);
    this._sparks([pos.x + Math.cos(a) * r, pos.y + 0.3 + Math.random() * 1.4, pos.z + Math.sin(a) * r], [-Math.cos(a), 0.4, -Math.sin(a)], 3, color, 3.2 + k * 2, false);
    const g = new THREE.RingGeometry(0.5, 0.58, 28), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 + k * 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(g, m); ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, pos.y + 0.05, pos.z); ring.scale.setScalar(0.6 + k * 0.9); this.scene.add(ring);
    this._addFx((kk) => { m.opacity = (0.55 + k * 0.4) * (1 - kk); ring.scale.setScalar(0.6 + k * 0.9 + kk * 0.5); }, 0.28, () => { this.scene.remove(ring); g.dispose(); m.dispose(); });
    if (id === 'ch_quake') this._puff([pos.x, pos.y + 0.08, pos.z], [0, 0.3, 0], 0x8d7f6a, 1, 0.9, 0.35);
    void c;
  }

  healPuff(pos) {
    this._sparks([pos.x, pos.y + 0.5, pos.z], [0, 1, 0], 10, 0x6cf59a, 2.2, false);
    this._puff([pos.x, pos.y + 1.1, pos.z], [0, 1, 0], 0x6cf59a, 2, 0.8, 0.4);
  }

  update(dt, time) {
    // 曳光
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        t.line.material.opacity = Math.max(0, 0.85 * (t.life / t.max));
        if (t.life <= 0) t.line.visible = false;
      }
    }
    // 枪口焰
    for (const m of this.muzzles) {
      if (m.life > 0) { m.life -= dt; if (m.life <= 0) { m.s.visible = false; } else { m.s.material.opacity = Math.max(0, m.life / 0.06); } }
    }
    for (const f of this.flashLights) {
      if (f.life > 0) { f.life -= dt; f.l.intensity *= Math.max(0, 1 - dt * 26); if (f.life <= 0) { f.l.visible = false; f.l.intensity = 0; } }
    }
    // 火花
    const sl = this.sparkList;
    let n = 0;
    for (let i = sl.length - 1; i >= 0; i--) {
      const p = sl[i];
      p.life -= dt;
      if (p.life <= 0) { sl.splice(i, 1); continue; }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
    }
    for (let i = 0; i < sl.length && n < this.sparkMax; i++) {
      const p = sl[i], a = Math.min(1, p.life * 3);
      this.sparkPos[n * 3] = p.x; this.sparkPos[n * 3 + 1] = p.y; this.sparkPos[n * 3 + 2] = p.z;
      this.sparkCol[n * 3] = p.r * a; this.sparkCol[n * 3 + 1] = p.g * a; this.sparkCol[n * 3 + 2] = p.b * a;
      n++;
    }
    this.sparkPoints.geometry.setDrawRange(0, n);
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    this.sparkPoints.geometry.attributes.color.needsUpdate = true;

    // 烟尘
    for (const p of this.puffs) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) { p.s.visible = false; continue; }
        const k = 1 - p.life / p.max;
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
        p.vy *= (1 - dt * 1.5);
        p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * k);
        p.s.material.opacity = p.op * (1 - k) * Math.min(1, k * 8);
      }
    }
    // 爆炸火球
    for (const b of this.booms) {
      if (b.life > 0) {
        b.life -= dt;
        const k = 1 - Math.max(0, b.life) / b.max;
        b.m.scale.setScalar(0.6 + b.r * Math.sqrt(k));
        b.m.material.opacity = Math.max(0, 1 - k) * 0.95;
        if (b.life <= 0) { b.m.visible = false; b.m.material.opacity = 0; }
      }
    }
    // 烟雾云
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const c = this.smokes[i];
      c.life -= dt;
      const fadeIn = Math.min(1, (c.max - c.life) / 0.35);
      const fadeOut = Math.min(1, c.life / 2.2);
      const a = Math.max(0, Math.min(fadeIn, fadeOut));
      for (const sp of c.sprites) {
        sp.phase += dt * 0.6;
        const breathe = 1 + Math.sin(sp.phase + c.rise) * 0.08;
        sp.s.scale.setScalar(sp.base * breathe);
        sp.s.material.opacity = 0.94 * a;
        sp.s.position.y = sp.ys + Math.sin(time * 0.3 + sp.phase) * 0.15;
      }
      if (c.life <= 0) {
        this.scene.remove(c.group);
        c.sprites.forEach(sp => sp.s.material.dispose());
        this.smokes.splice(i, 1);
      }
    }
    // 燃烧区域
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.life -= dt;
      const a = Math.max(0, Math.min(1, (f.max - f.life) / 0.25, f.life / 0.6));
      for (const sp of f.sprites) {
        const ph = time * sp.speed * 3 + sp.phase;
        const k = (Math.sin(ph) * 0.5 + 0.5);
        sp.s.position.y = sp.y + k * 0.9;
        sp.s.scale.setScalar(sp.base * (0.65 + k * 0.75));
        sp.s.material.opacity = (0.5 + k * 0.5) * a;
        sp.s.material.color.setHSL(0.06 + k * 0.05, 1.0, 0.5 + k * 0.1);
      }
      f.light.intensity = (18 + Math.sin(time * 19) * 7) * a;
      if (f.life <= 0) {
        this.scene.remove(f.group); this.scene.remove(f.light);
        f.sprites.forEach(sp => sp.s.material.dispose());
        this.fires.splice(i, 1);
      }
    }
    // v3.5：徽章技能特效（临时对象：每条自带生命周期）
    for (let i = this.fxExtra.length - 1; i >= 0; i--) {
      const o = this.fxExtra[i]; o.t += dt;
      const k = Math.min(1, o.t / o.life);
      try { o.fn(k, dt, o); } catch (e) {}
      if (o.t >= o.life) { if (o.onEnd) { try { o.onEnd(o); } catch (e) {} } this.fxExtra.splice(i, 1); }
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }

  // 某点是否处于烟雾中（用于遮挡视线：烟雾弹遮挡 AI/标记，同时闪烁遮挡）
  inSmoke(x, y, z) {
    for (const c of this.smokes) {
      const dx = x - c.pos[0], dz = z - c.pos[2];
      if (dx * dx + dz * dz < c.radius * c.radius * 0.8 && y < 4.2) return true;
    }
    return false;
  }

  clear() {
    for (const o of this.fxExtra) { if (o.onEnd) { try { o.onEnd(o); } catch (e) {} } }
    this.fxExtra = [];
    for (const d of this.decals) d.visible = false;
    for (const c of this.smokes) { this.scene.remove(c.group); c.sprites.forEach(sp => sp.s.material.dispose()); }
    this.smokes = [];
    for (const f of this.fires) { this.scene.remove(f.group); this.scene.remove(f.light); f.sprites.forEach(sp => sp.s.material.dispose()); }
    this.fires = [];
  }
}