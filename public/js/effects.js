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
      // v4.31：裂纹贴花（材质开裂阶段 / 玻璃首击裂纹）
      crack: (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
        g.translate(64, 64); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round'; g.lineJoin = 'round';
        for (let i = 0; i < 11; i++) {
          let a = i / 11 * 6.283 + (Math.random() - 0.5) * 0.5, x = 0, y = 0;
          g.lineWidth = 1.5 + Math.random() * 1.3; g.beginPath(); g.moveTo(0, 0);
          const segs = 3 + ((Math.random() * 3) | 0);
          for (let k = 0; k < segs; k++) {
            const len = 9 + Math.random() * 15; a += (Math.random() - 0.5) * 0.9;
            x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y);
            if (Math.random() < 0.45) { const b = a + (Math.random() - 0.5) * 1.6; g.lineTo(x + Math.cos(b) * len * 0.55, y + Math.sin(b) * len * 0.55); g.moveTo(x, y); }
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1;
        for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, 10 + i * 13 + Math.random() * 4, Math.random() * 6.28, Math.random() * 3 + 1.2); g.stroke(); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      })(),
      flash: radialTex(128, [[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,214,120,0.95)'], [0.55, 'rgba(255,150,40,0.55)'], [1, 'rgba(255,90,0,0)']]),
      glow: radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,220,160,0.6)'], [1, 'rgba(255,160,60,0)']]),
      smoke: radialTex(128, [[0, 'rgba(225,222,215,0.95)'], [0.45, 'rgba(190,188,182,0.7)'], [0.8, 'rgba(150,148,145,0.25)'], [1, 'rgba(140,140,140,0)']], true),
      blood: radialTex(64, [[0, 'rgba(150,10,10,0.95)'], [0.5, 'rgba(110,8,8,0.6)'], [1, 'rgba(80,5,5,0)']]),
      ring: radialTex(128, [[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]),
      // v3.9：粒子 / 血迹 / 血泊贴图
      soft: radialTex(32, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']]),
      bloodSplat: (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
        const cx = 64, cy = 64;
        const grd = g.createRadialGradient(cx, cy, 2, cx, cy, 52);
        grd.addColorStop(0, 'rgba(96,4,4,0.98)'); grd.addColorStop(0.55, 'rgba(120,8,8,0.85)'); grd.addColorStop(1, 'rgba(90,4,4,0)');
        g.fillStyle = grd; g.beginPath();
        for (let i = 0; i <= 26; i++) { const a = i / 26 * 6.283, r = 26 + Math.random() * 20 + (i % 3 === 0 ? 12 : 0); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fill();
        for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, d = 26 + Math.random() * 34; g.fillStyle = `rgba(${90 + Math.random() * 40 | 0},${4 + Math.random() * 10 | 0},4,${0.55 + Math.random() * 0.4})`; g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + Math.random() * 6, 1 + Math.random() * 3.5, a, 0, 6.3); g.fill(); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      })(),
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

    /* ---------- 烟尘 / 血雾 喷团池（v3.9：扩到 44 个，容纳枪口硝烟 / 爆炸烟柱 / 血雾） ---------- */
    this.puffs = [];
    for (let i = 0; i < 44; i++) {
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
    this.gases = [];    // v4.0：毒气云 {group, sprites, pos, radius, life, max}（与 smokes 同构，供玩家区域状态检测）
    this.dynamicLights = 0;
    this.fxExtra = [];       // v3.5：徽章技能临时特效（冲击波 / 光束 / 护盾罩 / 血怒光环 / 残影）

    /* ══════════ v3.9：全场景粒子系统 ══════════ */
    // 血滴 / 肉屑 / 骨渣 / 灰尘颗粒（普通混合 Points，物理：重力 + 落地血迹）
    this.bitMax = 460;
    this.bitList = [];
    this.bitPos = new Float32Array(this.bitMax * 3);
    this.bitCol = new Float32Array(this.bitMax * 3);
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(this.bitPos, 3));
    bg.setAttribute('color', new THREE.BufferAttribute(this.bitCol, 3));
    bg.setDrawRange(0, 0);
    const bm = new THREE.PointsMaterial({ size: 0.105, map: this.tex.soft, vertexColors: true, transparent: true, opacity: 0.96, depthWrite: false, sizeAttenuation: true });
    this.bitPoints = new THREE.Points(bg, bm); this.bitPoints.frustumCulled = false; this.bitPoints.renderOrder = 3; scene.add(this.bitPoints);

    // 地面血泊 / 墙上血溅 贴花池（36 片）
    this.bloodDecalMax = 36;
    this.bloodDecals = []; this.bloodDecalIdx = 0;
    const bdGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < this.bloodDecalMax; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.tex.bloodSplat, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      const m = new THREE.Mesh(bdGeo, mat); m.visible = false; m.renderOrder = 3; m.rotation.x = -Math.PI / 2; scene.add(m);
      this.bloodDecals.push(m);
    }

    // 空气中的浮尘（跟随镜头的一团微粒，增强光感 / 空气感）
    this.moteCount = 140;
    this.motePos = new Float32Array(this.moteCount * 3);
    this.moteSeed = new Float32Array(this.moteCount * 3);
    this.moteBox = 18;
    for (let i = 0; i < this.moteCount; i++) {
      this.motePos[i * 3] = (Math.random() - 0.5) * this.moteBox; this.motePos[i * 3 + 1] = Math.random() * 7; this.motePos[i * 3 + 2] = (Math.random() - 0.5) * this.moteBox;
      this.moteSeed[i * 3] = Math.random() * 6.28; this.moteSeed[i * 3 + 1] = 0.15 + Math.random() * 0.45; this.moteSeed[i * 3 + 2] = 0.4 + Math.random() * 1.4;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    const mm = new THREE.PointsMaterial({ size: 0.045, map: this.tex.soft, color: 0xfff1d6, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.motePoints = new THREE.Points(mg, mm); this.motePoints.frustumCulled = false; scene.add(this.motePoints);
    this._lite = false;   // v4.36：CPU 档轻量模式（关浮尘，见 setLite）
    this._moteInit = false;
  }
  _addFx(fn, life, onEnd) { const o = { t: 0, life, fn, onEnd }; this.fxExtra.push(o); return o; }

  /* ------------------------------ 贴花 ------------------------------ */
  // v4.44：贴花归属（owner）—— 贴在可破坏件 / 载具 / 道具上的贴花随宿主销毁一起清除，不留浮空残留
  decal(point, normal, type = 'hole', scale = 0.13, owner = null) {
    const m = this.decals[this.decalIdx++ % this.decalMax];
    m.userData.decalType = type;
    m.userData.decalOwner = owner || null;
    // v4.31：贴花类型扩展 —— hole 弹孔 / scorch 焦痕 / crack 裂纹（金属砖石开裂 · 玻璃首击）
    m.material.map = type === 'scorch' ? this.tex.scorch : type === 'crack' ? this.tex.crack : this.tex.hole;
    // 裂纹为白色叠加（贴花材质为 normal blending），玻璃裂纹带冷蓝；焦痕保持默认深色
    if (m.material.color) m.material.color.setHex(type === 'crack' ? 0xdfeaf5 : 0xffffff);
    m.material.opacity = type === 'crack' ? 0.92 : 1;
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
    return m;
  }

  /* v4.44：按归属清除贴花（玻璃 / 墙体 / 道具被摧毁 → 对应裂纹与弹孔一并消失） */
  clearDecalsByOwner(owner) {
    if (!owner) return 0;
    let n = 0;
    for (const m of this.decals) {
      if (m.visible && m.userData && m.userData.decalOwner === owner) {
        m.visible = false; m.userData.decalOwner = null; n++;
      }
    }
    return n;
  }
  /* v4.44：按空间范围清除贴花（塌楼时清掉上层残留的裂纹 / 弹孔；types 为空表示不限类型，但默认不误伤地面焦痕） */
  clearDecalsInBox(b, pad = 0.1, types = null) {
    if (!b) return 0;
    const x0 = b.minX - pad, x1 = b.maxX + pad, y0 = b.minY - pad, y1 = b.maxY + pad, z0 = b.minZ - pad, z1 = b.maxZ + pad;
    let n = 0;
    for (const m of this.decals) {
      if (!m.visible) continue;
      const t = m.userData && m.userData.decalType;
      if (types && !types.includes(t)) continue;
      if (!types && t === 'scorch') continue;
      const p = m.position;
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && p.z >= z0 && p.z <= z1) {
        m.visible = false; if (m.userData) m.userData.decalOwner = null; n++;
      }
    }
    return n;
  }

  /* ------------------------------ 命中反馈 ------------------------------ */
  impact(point, normal, mat, kind = 'bullet') {
    // v3.9：打到肉（布娃娃 / 断肢）→ 血雾血滴
    if (mat === 'flesh') { this.bloodSpray(point, normal, {}); return null; }
    // v3.8：玻璃 —— 不贴弹孔，爆出冷白色玻璃星屑
    if (mat === 'glass') {
      this._sparks(point, normal, 14, 0xcdf2ff, 4.8);
      this._puff(point, normal, 0xcfeeff, 1, 0.32, 0.35);
      return null;
    }
    const dc = this.decal(point, normal, 'hole', 0.12);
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
    return dc;
  }

  /* ------------------------------ v3.8：玻璃整扇碎裂的闪光 + 冷白星屑 ------------------------------ */
  glassBurst(pos, piece) {
    this._sparks(pos, [0, 1, 0], 30, 0xd6f3ff, 6.5);
    this._puff(pos, [0, 0.4, 0], 0xcfeaff, 3, 0.5, 0.4);
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1], pos[2]); fl.l.color.setHex(0xbfe8ff);
    fl.l.intensity = 14; fl.l.visible = true; fl.life = 0.12;
  }

  blood(point, dir, armor = false) {
    const d = [dir[0] || 0, dir[1] || 0, dir[2] || 0];
    this._puff(point, [-d[0] * 0.5, 0.3, -d[2] * 0.5], armor ? 0xffd070 : 0x9a1010, 3, 0.45);
  }

  /* ══════════════════════════ v3.9：完整粒子特效 ══════════════════════════ */
  _vecDir(dir) {
    if (!dir) return [0, 0, 0];
    if (Array.isArray(dir)) return [dir[0] || 0, dir[1] || 0, dir[2] || 0];
    return [dir.x || 0, dir.y || 0, dir.z || 0];
  }
  _bit(x, y, z, vx, vy, vz, r, g, b, life, kind = 'dust', grav = 13) {
    if (this.bitList.length >= this.bitMax) this.bitList.shift();
    this.bitList.push({ x, y, z, vx, vy, vz, r, g, b, life, max: life, kind, grav, pooled: false });
  }
  // 地面 / 墙面血泊血溅贴花（y 为平面高度，平面默认朝上）
  bloodPoolDecal(x, y, z, size = 0.5, normalY = true) {
    const m = this.bloodDecals[this.bloodDecalIdx++ % this.bloodDecalMax];
    m.position.set(x, y + 0.012, z);
    if (normalY) { m.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2); } else { m.rotation.set(0, Math.random() * Math.PI * 2, 0); }
    const s = size * (0.8 + Math.random() * 0.5);
    m.scale.set(s, s, s);
    m.rotation.z = Math.random() * Math.PI * 2;
    m.material.color.setHex(0xffffff);
    m.material.opacity = 0.78 + Math.random() * 0.2;
    m.visible = true;
  }
  // 血液喷溅：沿命中方向的暗红血滴（Points 物理粒子）+ 血雾 + 落地血泊
  bloodSpray(point, dir, opts = {}) {
    const d = this._vecDir(dir); const L = Math.hypot(d[0], d[1], d[2]) || 1;
    const dx = d[0] / L, dy = d[1] / L, dz = d[2] / L;
    const heavy = !!opts.heavy, hs = opts.hs || opts.part === 'head';
    const n = heavy ? 26 : hs ? 18 : 12;
    for (let i = 0; i < n; i++) {
      const sp = (heavy ? 2.2 : 1.4) + Math.random() * (heavy ? 5.5 : 3.6);
      const rx = (Math.random() - 0.5) * 2.2, ry = (Math.random() - 0.5) * 1.8 + 0.35, rz = (Math.random() - 0.5) * 2.2;
      const cr = 0.30 + Math.random() * 0.14, cg = 0.015 + Math.random() * 0.02, cb = 0.015 + Math.random() * 0.02;
      this._bit(point[0] + (Math.random() - 0.5) * 0.08, point[1] + (Math.random() - 0.5) * 0.08, point[2] + (Math.random() - 0.5) * 0.08,
        dx * sp * 0.9 + rx, dy * sp * 0.6 + ry + 0.4, dz * sp * 0.9 + rz, cr, cg, cb, 0.45 + Math.random() * 0.5, 'blood', 14);
    }
    // 细血雾（喷溅方向）+ 背后飞溅
    this._puff(point, [dx * 0.4, 0.25, dz * 0.4], 0x8f0d0d, hs ? 3 : 2, heavy ? 0.62 : 0.42, 0.72);
    if (heavy) {
      for (let k = 0; k < 4; k++) this._puff([point[0] + (Math.random() - 0.5) * 0.3, point[1] + (Math.random() - 0.5) * 0.35, point[2] + (Math.random() - 0.5) * 0.3], [dx * 0.5 + (Math.random() - 0.5), 0.4, dz * 0.5 + (Math.random() - 0.5)], 0x7a0808, 1, 0.7, 0.8);
    }
    // 近地命中直接留一片血泊；否则靠粒子落地时生成
    const gp = opts.ground;
    if (gp) this.bloodPoolDecal(gp[0] + (Math.random() - 0.5) * 0.5, gp[1], gp[2] + (Math.random() - 0.5) * 0.5, heavy ? 0.75 + Math.random() * 0.5 : 0.3 + Math.random() * 0.35);
    else if (point[1] < 0.5) this.bloodPoolDecal(point[0] + (Math.random() - 0.5) * 0.4, 0.012, point[2] + (Math.random() - 0.5) * 0.4, heavy ? 0.7 : 0.28 + Math.random() * 0.3);
  }
  // 断肢喷血：大血雾 + 血柱 + 肉屑骨渣 + 地面大片血泊
  goreBurst(point, dir, ground) {
    const d = this._vecDir(dir); const L = Math.hypot(d[0], d[1], d[2]) || 1;
    const dx = d[0] / L, dy = d[1] / L, dz = d[2] / L;
    for (let i = 0; i < 44; i++) {
      const sp = 2.0 + Math.random() * 6.5;
      const rx = (Math.random() - 0.5) * 3.2, ry = Math.random() * 2.4 + 0.5, rz = (Math.random() - 0.5) * 3.2;
      const flesh = Math.random() < 0.16;
      const cr = flesh ? 0.55 + Math.random() * 0.18 : 0.30 + Math.random() * 0.15, cg = flesh ? 0.09 + Math.random() * 0.07 : 0.01 + Math.random() * 0.02, cb = flesh ? 0.09 : 0.01 + Math.random() * 0.02;
      this._bit(point[0] + (Math.random() - 0.5) * 0.16, point[1] + (Math.random() - 0.5) * 0.16, point[2] + (Math.random() - 0.5) * 0.16,
        dx * sp * 0.6 + rx, dy * sp * 0.5 + ry, dz * sp * 0.6 + rz, cr, cg, cb, 0.6 + Math.random() * 0.7, flesh ? 'flesh' : 'blood', 14);
    }
    for (let k = 0; k < 8; k++) this._puff([point[0] + (Math.random() - 0.5) * 0.35, point[1] + (Math.random() - 0.5) * 0.4 + 0.1 * k, point[2] + (Math.random() - 0.5) * 0.35], [dx * 0.4 + (Math.random() - 0.5) * 0.8, 0.6, dz * 0.4 + (Math.random() - 0.5) * 0.8], k % 3 === 0 ? 0xa81414 : 0x7a0808, 1, 0.7 + Math.random() * 0.5, 0.85);
    const g = ground || [point[0], 0.012, point[2]];
    this.bloodPoolDecal(g[0], g[1], g[2], 0.95 + Math.random() * 0.6);
    for (let k = 0; k < 5; k++) this.bloodPoolDecal(g[0] + (Math.random() - 0.5) * 1.4, g[1], g[2] + (Math.random() - 0.5) * 1.4, 0.25 + Math.random() * 0.45);
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(point[0], point[1], point[2]); fl.l.color.setHex(0x8a1010); fl.l.intensity = 6; fl.l.visible = true; fl.life = 0.18;
  }
  // 断肢持续滴血（每帧少量）
  bloodDrip(x, y, z, power = 1) {
    for (let i = 0; i < (power > 1 ? 2 : 1); i++) this._bit(x + (Math.random() - 0.5) * 0.08, y, z + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.5 * power, -1.2 - Math.random() * 1.4, (Math.random() - 0.5) * 0.5 * power, 0.32, 0.02, 0.02, 0.8, 'blood', 12);
  }
  // 枪口硝烟
  muzzleSmoke(pos, dir) {
    const d = this._vecDir(dir); const p = this.puffs[this.puffIdx++ % this.puffs.length];
    p.s.position.set(pos[0] + d[0] * 0.14, pos[1] + d[1] * 0.14, pos[2] + d[2] * 0.14);
    p.s.material.color.setHex(0xc7c4bc); p.s.material.map = this.tex.smoke; p.s.material.opacity = 0.22; p.s.visible = true;
    p.vx = d[0] * 1.5 + (Math.random() - 0.5) * 0.35; p.vy = 0.5 + Math.random() * 0.35; p.vz = d[2] * 1.5 + (Math.random() - 0.5) * 0.35;
    p.s0 = 0.08; p.s1 = 0.44 + Math.random() * 0.18; p.s.scale.setScalar(p.s0); p.op = 0.24; p.max = 0.5 + Math.random() * 0.3; p.life = p.max;
    p.s.material.rotation = Math.random() * 6.28;
  }
  // 脚步扬尘（室外沥青 / 室内地板）
  footDust(x, y, z, outdoor = true) {
    if (this.puffIdx % 2 === 0) this._puff([x + (Math.random() - 0.5) * 0.2, y + 0.04, z + (Math.random() - 0.5) * 0.2], [0, 0.22, 0], outdoor ? 0xb9b3a8 : 0x9a958c, 1, outdoor ? 0.3 : 0.22, outdoor ? 0.2 : 0.16);
    else this.puffIdx++;
  }
  // 爆炸余烬 / 火星（向上飘的发光粒子）
  embers(point, count = 30, color = 0xffa040, power = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      if (this.sparkList.length >= this.sparkMax) this.sparkList.shift();
      const a = Math.random() * 6.28, r = Math.random() * 2.4 * power;
      this.sparkList.push({
        x: point[0] + (Math.random() - 0.5) * 0.6, y: point[1] + Math.random() * 0.5, z: point[2] + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * r, vy: 1.6 + Math.random() * 3.8 * power, vz: Math.sin(a) * r,
        life: 0.6 + Math.random() * 0.9, max: 1.5, r: c.r * 1.1, g: c.g * 1.05, b: c.b, grav: -1.2,
      });
    }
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
  // opts: { kind } —— v4.31：不同爆炸源有不同火球体积 / 亮度 / 余烬量（黑烟油火 / 高爆闪焰 / C4 巨球）
  explosion(pos, radius = 8.5, opts = {}) {
    const kind = (opts && opts.kind) || 'he';
    const big = (kind === 'rocket' || kind === 'c4' || kind === 'vehicle' || kind === 'barrel') ? (kind === 'c4' ? 1.5 : kind === 'rocket' ? 1.32 : kind === 'barrel' ? 1.18 : 1.28) : kind === 'gl' ? 0.82 : kind === 'frag' ? 1.0 : 1.0;
    const fireHex = kind === 'barrel' || kind === 'vehicle' ? 0xff7a22 : kind === 'c4' ? 0xffd070 : 0xffa040;
    const b = this.booms[this.boomIdx++ % this.booms.length];
    b.m.position.set(pos[0], pos[1], pos[2]);
    b.m.material.color.setHex(0xffc070);
    b.m.scale.setScalar(0.6); b.m.material.opacity = 1; b.m.visible = true;
    b.life = 0.38 + (big > 1.2 ? 0.06 : 0); b.max = 0.38; b.r = radius * 0.42 * big;
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length];
    fl.l.position.set(pos[0], pos[1] + 0.5, pos[2]); fl.l.color.setHex(fireHex);
    fl.l.intensity = 120 * (0.75 + 0.35 * big); fl.l.visible = true; fl.life = 0.35 + (big > 1.2 ? 0.1 : 0); fl.l.distance = radius * (7 + big * 3);
    this._sparks(pos, [0, 1, 0], Math.round(46 * (0.7 + 0.4 * big)), 0xffb050, 12 * (0.8 + 0.3 * big), false);
    this.embers([pos[0], pos[1] + 0.3, pos[2]], Math.round(34 * (0.7 + 0.5 * big)), kind === 'barrel' || kind === 'vehicle' ? 0xff7a28 : 0xff9a3c, 1.2 * (0.8 + 0.3 * big));          // v3.9：爆炸余烬
    // v4.31：大当量二次火球（延迟 0.05s 的翻滚火团）
    if (big > 1.15 && this._addFx) {
      const bb = this.booms[this.boomIdx++ % this.booms.length];
      bb.m.visible = false;
      this._addFx((k) => {
        if (k < 0.08) { bb.m.visible = false; return; }
        const t = (k - 0.08) / 0.92;
        if (!bb.m.visible) { bb.m.visible = true; bb.m.position.set(pos[0] + (Math.random() - 0.5) * 0.8, pos[1] + 0.4 + Math.random() * 0.5, pos[2] + (Math.random() - 0.5) * 0.8); bb.m.material.color.setHex(0xff9a40); bb.life = 0.36; bb.max = 0.36; bb.r = radius * 0.3 * big; }
      }, 0.4, () => { bb.m.visible = false; });
    }
    this.shockwave([pos[0], Math.max(0.03, pos[1] - 0.3), pos[2]], Math.min(radius * 0.9, 7.5), 0xffb060);   // 冲击波尘环
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28, r = Math.random() * radius * 0.45;
      this._puff([pos[0] + Math.cos(a) * r, pos[1] + 0.4 + Math.random(), pos[2] + Math.sin(a) * r], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0x55504a, 1, 2.4, 0.55);
    }
    // v3.9：外圈尘浪（贴地向外扩散）+ 大团黑烟柱 + 飞溅碎石粒
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * 6.28 + Math.random() * 0.3, rr = radius * (0.28 + Math.random() * 0.32);
      this._puff([pos[0] + Math.cos(a) * rr, pos[1] + 0.2 + Math.random() * 0.25, pos[2] + Math.sin(a) * rr], [Math.cos(a) * 1.4, 0.35, Math.sin(a) * 1.4], 0xa79c8c, 1, 1.5 + Math.random() * 1.1, 0.42);
    }
    for (let i = 0; i < (big > 1.15 ? 14 : 10); i++) this._puff([pos[0] + (Math.random() - 0.5) * radius * 0.25, pos[1] + 0.6 + i * 0.35, pos[2] + (Math.random() - 0.5) * radius * 0.25], [(Math.random() - 0.5) * 0.5, 1.5, (Math.random() - 0.5) * 0.5], i < 4 ? 0x2e2b28 : 0x4a4641, 1, 2.2 + Math.random() * 1.2, 0.5);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28, sp = 3 + Math.random() * 8;
      this._bit(pos[0], pos[1] + 0.15, pos[2], Math.cos(a) * sp, 2 + Math.random() * 5, Math.sin(a) * sp, 0.22, 0.19, 0.15, 0.7 + Math.random() * 0.6, 'dust', 15);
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

  // v4.0 毒气云：黄绿色毒雾，持续 12 秒；进入者中毒（player._tickStatuses 读 this.gases）
  gasCloud(pos, radius = 4.6, duration = 12) {
    const group = new THREE.Group();
    const sprites = [];
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.smoke, transparent: true, depthWrite: false, opacity: 0, color: 0x9fdc3c });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * 6.28, rr = Math.pow(Math.random(), 0.6) * radius * 0.78;
      s.position.set(Math.cos(a) * rr, 0.45 + Math.random() * 1.7, Math.sin(a) * rr);
      s.scale.setScalar(radius * (0.85 + Math.random() * 0.65));
      s.material.rotation = Math.random() * 6.28;
      group.add(s); sprites.push({ s, base: s.scale.x, phase: Math.random() * 6.28, ys: s.position.y });
    }
    group.position.set(pos[0], 0, pos[2]);
    this.scene.add(group);
    this.gases.push({ group, sprites, pos: [pos[0], 0, pos[2]], radius, life: duration, max: duration, rise: Math.random() * 6 });
    // 初始毒气爆散 + 地面绿雾环
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; this._puff([pos[0] + Math.cos(a) * radius * 0.5, 0.5, pos[2] + Math.sin(a) * radius * 0.5], [Math.cos(a) * 2, 0.3, Math.sin(a) * 2], 0xa8e050, 1, 1.6, 0.3); }
  }

  // v4.0 冰霜爆裂：蓝白冰晶环 + 冰雾，范围结霜冲击
  frostBurst(pos, radius = 6.5) {
    const [x, y, z] = pos;
    // 冰环（扩散的扁球冲击）
    const ringGeo = new THREE.RingGeometry(0.4, 0.9, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, Math.max(0.06, y * 0.2), z); this.scene.add(ring);
    this.fxExtra.push({ t: 0, life: 0.55, fn: (k) => { ring.scale.setScalar(0.5 + k * radius * 1.1); ringMat.opacity = 0.85 * (1 - k); }, onEnd: () => { this.scene.remove(ring); ringGeo.dispose(); ringMat.dispose(); } });
    // 中心冰雾球
    const coreGeo = new THREE.SphereGeometry(0.5, 12, 10);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
    const core = new THREE.Mesh(coreGeo, coreMat); core.position.set(x, Math.max(0.3, y), z); this.scene.add(core);
    this.fxExtra.push({ t: 0, life: 0.4, fn: (k) => { core.scale.setScalar(0.4 + k * 2.2); coreMat.opacity = 0.7 * (1 - k); }, onEnd: () => { this.scene.remove(core); coreGeo.dispose(); coreMat.dispose(); } });
    // 冰晶碎片 / 冷雾
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.28, rr = Math.random() * radius * 0.8;
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      this._puff([px, 0.3 + Math.random() * 1.2, pz], [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5], i % 3 === 0 ? 0xffffff : 0x9fdcff, 1, 1.1, 0.4);
      this._sparks([px, 0.4 + Math.random() * 1.2, pz], [0, 1, 0], 2, 0xcdefff, 3.2);
    }
    const fl = this.flashLights[this.flashLightIdx++ % this.flashLights.length]; fl.l.color.setHex(0xaee4ff); fl.l.position.set(x, y + 1.2, z); fl.l.intensity = 30; fl.l.distance = radius * 2.6; fl.l.visible = true; fl.life = 0.3;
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
      const isBlood = color === 0x9a1010 || color === 0xffd070 || (((color >> 16) & 255) > 0x60 && ((color >> 8) & 255) < 0x40 && (color & 255) < 0x40);
      p.s.material.map = isBlood ? this.tex.blood : this.tex.smoke;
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

  // v4.36：CPU 档轻量模式 —— 关闭浮尘 Points（全屏叠加的透明粒子在软件渲染里很贵）
  setLite(on) { this._lite = !!on; if (this.motePoints) { this.motePoints.visible = !this._lite; } }
  update(dt, time, camPos) {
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

    // v3.9：血滴 / 肉屑 / 灰尘粒子（重力 + 落地留血泊）
    const bl = this.bitList;
    let bn = 0;
    for (let i = bl.length - 1; i >= 0; i--) {
      const p = bl[i];
      p.life -= dt;
      if (p.life <= 0) { bl.splice(i, 1); continue; }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y <= 0.025 && p.vy < 0) {
        if (p.kind === 'blood' || p.kind === 'flesh') {
          if (!p.pooled) { p.pooled = true; if (Math.random() < 0.7) this.bloodPoolDecal(p.x, 0.012, p.z, p.kind === 'flesh' ? 0.26 + Math.random() * 0.25 : 0.16 + Math.random() * 0.26); }
          bl.splice(i, 1); continue;
        }
        p.y = 0.025; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6;
      }
    }
    for (let i = 0; i < bl.length && bn < this.bitMax; i++) {
      const p = bl[i], a = Math.min(1, p.life * 3.2);
      this.bitPos[bn * 3] = p.x; this.bitPos[bn * 3 + 1] = p.y; this.bitPos[bn * 3 + 2] = p.z;
      this.bitCol[bn * 3] = p.r * a; this.bitCol[bn * 3 + 1] = p.g * a; this.bitCol[bn * 3 + 2] = p.b * a;
      bn++;
    }
    this.bitPoints.geometry.setDrawRange(0, bn);
    this.bitPoints.geometry.attributes.position.needsUpdate = true;
    this.bitPoints.geometry.attributes.color.needsUpdate = true;

    // v3.9：空气中的浮尘（围绕镜头循环漂浮）
    if (camPos && !this._lite) {   // v4.36：CPU 档关闭浮尘（全屏叠加 Points）
      const B = this.moteBox, mp = this.motePos, ms = this.moteSeed;
      if (!this._moteInit) { this._moteInit = true; for (let i = 0; i < this.moteCount; i++) { mp[i * 3] += camPos.x; mp[i * 3 + 1] += camPos.y - 1.2; mp[i * 3 + 2] += camPos.z; } }
      for (let i = 0; i < this.moteCount; i++) {
        const ix = i * 3;
        mp[ix] += Math.sin(time * ms[ix] + i) * dt * 0.12 + dt * 0.05;
        mp[ix + 1] += Math.sin(time * 0.6 + ms[ix + 1]) * dt * 0.06;
        mp[ix + 2] += Math.cos(time * ms[ix] + i * 0.7) * dt * 0.12;
        let dx = mp[ix] - camPos.x, dz = mp[ix + 2] - camPos.z, dy = mp[ix + 1] - (camPos.y - 1.2);
        if (Math.abs(dx) > B || Math.abs(dz) > B || Math.abs(dy) > 12) {   // 镜头瞬移（重生 / 观战切换）→ 重新铺到镜头周围
          mp[ix] = camPos.x + (Math.random() - 0.5) * B; mp[ix + 1] = camPos.y - 1.2 + Math.random() * 7; mp[ix + 2] = camPos.z + (Math.random() - 0.5) * B;
        } else {
          if (dx > B / 2) mp[ix] -= B; else if (dx < -B / 2) mp[ix] += B;
          if (dz > B / 2) mp[ix + 2] -= B; else if (dz < -B / 2) mp[ix + 2] += B;
          if (dy > 7) mp[ix + 1] -= 7; else if (dy < -1.5) mp[ix + 1] += 7;
        }
      }
      this.motePoints.geometry.attributes.position.needsUpdate = true;
    }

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
    // v4.0：毒气云（黄绿色，呼吸 + 缓慢上升毒泡）
    for (let i = this.gases.length - 1; i >= 0; i--) {
      const c = this.gases[i];
      c.life -= dt;
      const fadeIn = Math.min(1, (c.max - c.life) / 0.5);
      const fadeOut = Math.min(1, c.life / 2.0);
      const a = Math.max(0, Math.min(fadeIn, fadeOut));
      for (const sp of c.sprites) {
        sp.phase += dt * 0.8;
        const breathe = 1 + Math.sin(sp.phase + c.rise) * 0.1;
        sp.s.scale.setScalar(sp.base * breathe);
        sp.s.material.opacity = 0.78 * a * (0.75 + 0.25 * Math.sin(time * 2.3 + sp.phase));
        sp.s.position.y = sp.ys + Math.max(0, Math.sin(time * 0.6 + sp.phase)) * 0.35;
      }
      if (a > 0.25) {
        c.bubT = (c.bubT || 0) - dt;
        if (c.bubT <= 0) { c.bubT = 0.12; const ga = Math.random() * 6.28, gr = Math.random() * c.radius * 0.85; this._puff([c.pos[0] + Math.cos(ga) * gr, 0.15, c.pos[2] + Math.sin(ga) * gr], [0, 0.9, 0], Math.random() < 0.3 ? 0xd8ff70 : 0x7fc42a, 1, 0.6, 0.34); }
      }
      if (c.life <= 0) {
        this.scene.remove(c.group);
        c.sprites.forEach(sp => sp.s.material.dispose());
        this.gases.splice(i, 1);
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
      // v3.9：火焰上方不断飘起余烬火星
      f.emberT = (f.emberT || 0) - dt;
      if (f.emberT <= 0 && a > 0.3) {
        f.emberT = 0.07;
        const ea = Math.random() * 6.28, er = Math.random() * f.radius * 0.8;
        this.embers([f.pos[0] + Math.cos(ea) * er, 0.4, f.pos[2] + Math.sin(ea) * er], 2, Math.random() < 0.5 ? 0xff8a30 : 0xffc060, 0.8);
        if (Math.random() < 0.35) this._puff([f.pos[0] + Math.cos(ea) * er, 1.1, f.pos[2] + Math.sin(ea) * er], [0, 0.9, 0], 0x3a3632, 1, 0.7, 0.28);
      }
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
    for (const d of this.decals) { d.visible = false; if (d.userData) d.userData.decalOwner = null; }
    this.bitList.length = 0; this.bitPoints.geometry.setDrawRange(0, 0);
    for (const b of this.bloodDecals) b.visible = false;
    this._moteInit = false;
    for (const c of this.smokes) { this.scene.remove(c.group); c.sprites.forEach(sp => sp.s.material.dispose()); }
    this.smokes = [];
    for (const f of this.fires) { this.scene.remove(f.group); this.scene.remove(f.light); f.sprites.forEach(sp => sp.s.material.dispose()); }
    this.fires = [];
    for (const g of this.gases) { this.scene.remove(g.group); g.sprites.forEach(sp => sp.s.material.dispose()); }
    this.gases = [];   // v4.0
  }
}