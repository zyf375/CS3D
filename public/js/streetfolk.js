// ═══════════════════════════════════════════════════════════════════════════
// v4.32 街头职业系统（streetfolk.js）—— 街边小摊贩 / 乞丐 / 街头艺人 / 擦鞋匠 / 卖报人 /
//        算命先生 / 人像画师 / 交通协管员 / 街头摄影师 / 外卖骑手 / 遛狗人 …… 共 17 种街头职业
//   · 沿全岛道路两侧人行道程序化选址（确定性种子 20270101，全图一致）：先排 2 条「集市小街」（连续 5 个摊位），
//     再全城散布其余职业；每个职业自带专属摊位 / 地摊 / 道具模型（顶点色合并 → 1~2 次 draw call）
//   · 摊位配「小塑料凳」：可直接按 F 坐下（注册给 citylife 的交互表）
//   · 食物摊有热气 / 炭烟粒子（Points 着色器，1 次 draw call）；遛狗人的小狗实时跟随 + 牵引绳
//   · 职业信息（role / 造型 cat / 交易模板 tpl / 姿态 kind / 站位）通过 spots 交给 npc.js 生成 NPC
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { Kit, makeSignTex, KIT_MAT, KIT_GLOW, buildGeo, lcg, bake } from './streetkit.js';

const PI = Math.PI;

/* 职业表：role 身份名 / cat 造型分类（remote.js 服装与手持道具）/ tpl 交易模板（trade.js）/ kind NPC 姿态（npc.js）
   stall 模型构建器 / npc 站位（摊位局部坐标，+Z 是摊位后方）/ uni 制服色 */
export const STREET_JOBS = {
  jianbing: { role: '煎饼摊主', cat: 'vendor', tpl: 'streetfood', kind: 'stall', uni: '#b3402a', noRide: true, stall: 'mkJianbing', npc: [0, 1.02], names: ['煎饼摊主', '煎饼摊主', '煎饼摊主'] },
  bbq: { role: '烤串摊主', cat: 'vendor', tpl: 'bbq', kind: 'stall', uni: '#3a2f2a', noRide: true, stall: 'mkBbq', npc: [0, 1.02], names: ['烤串摊主'] },
  tea: { role: '奶茶摊主', cat: 'vendor', tpl: 'drinks', kind: 'stall', uni: '#1f8a86', noRide: true, stall: 'mkDrinks', npc: [0, 1.02], names: ['奶茶摊主'] },
  fruit: { role: '水果摊主', cat: 'vendor', tpl: 'fruit', kind: 'stall', uni: '#3f7a3a', noRide: true, stall: 'mkFruit', npc: [0, 1.05], names: ['水果摊主'] },
  flower: { role: '卖花姑娘', cat: 'vendor', tpl: 'flower', kind: 'stall', uni: '#b04a7a', noRide: true, stall: 'mkFlower', npc: [0, 0.98], names: ['卖花姑娘', '卖花姑娘', '卖花女'] },
  books: { role: '旧书摊主', cat: 'vendor', tpl: 'books', kind: 'stall', uni: '#6a5a3a', noRide: true, stall: 'mkBooks', npc: [0, 1.0], names: ['旧书摊主', '旧书摊主', '老书虫'] },
  souvenir: { role: '纪念品摊主', cat: 'vendor', tpl: 'souvenir', kind: 'stall', uni: '#2f5f9e', noRide: true, stall: 'mkSouvenir', npc: [0, 1.02], names: ['纪念品摊主'] },
  beggar: { role: '乞丐', cat: 'beggar', tpl: 'beggar', kind: 'ground', uni: '#4b4138', noRide: true, onGround: true, stall: 'mkBeggarMat', npc: [0, 0.1], names: ['乞丐', '老乞丐', '流浪汉', '拾荒老人', '要饭的'],
    lines: ['行行好……给口饭吃吧。', '谢谢好心人，好人一生平安。', '这城市灯火通明，却没一盏是为我亮的。'] },
  busker: { role: '街头艺人', cat: 'artist', tpl: 'busker', kind: 'perform', uni: '#5a3f7a', noRide: true, stall: 'mkBusker', npc: [0, 0.18], names: ['街头艺人', '卖唱小哥', '卖唱姑娘', '吉他手'] },
  shoeshine: { role: '擦鞋匠', cat: 'craft', tpl: 'shoeshine', kind: 'stool', uni: '#6a4a2a', noRide: true, stall: 'mkShoeshine', npc: [0, 0.2], seatY: 0.42, names: ['擦鞋匠', '擦鞋匠', '擦鞋老师傅'] },
  news: { role: '卖报人', cat: 'craft', tpl: 'news', kind: 'stand', uni: '#2f5f8a', noRide: true, stall: 'mkNews', npc: [0, 0.95], names: ['卖报人', '报童', '卖报大爷'] },
  fortune: { role: '算命先生', cat: 'craft', tpl: 'fortune', kind: 'stool', uni: '#2a2a3a', noRide: true, stall: 'mkFortune', npc: [0, 0.62], seatY: 0.42, names: ['算命先生', '算命先生', '半仙'] },
  painter: { role: '人像画师', cat: 'craft', tpl: 'painter', kind: 'stool', uni: '#7a5f3a', noRide: true, stall: 'mkPainter', npc: [0, 0.5], seatY: 0.42, names: ['人像画师', '街头画师'] },
  warden: { role: '交通协管员', cat: 'warden', tpl: 'warden', kind: 'warden', uni: '#e8752a', noRide: true, stall: 'mkWarden', npc: [0, 0.62], names: ['交通协管员', '协管员', '交通劝导员'] },
  photo: { role: '街头摄影师', cat: 'photo', tpl: 'photo', kind: 'photo', uni: '#3a4a5a', noRide: true, stall: 'mkPhoto', npc: [0, 0.62], names: ['街头摄影师', '摄影小哥', '拍立得师傅'] },
  courier: { role: '外卖骑手', cat: 'worker', tpl: 'courier', kind: 'stand', uni: '#e06a1a', noRide: false, stall: 'mkCourier', npc: [0, -0.15], names: ['外卖骑手', '外卖小哥', '跑腿骑手'] },
  dogwalker: { role: '遛狗人', cat: 'shopper', tpl: 'shopper', kind: 'walk', uni: '#5a6470', walkJob: true, names: ['遛狗人', '遛狗大姐', '铲屎官'] },
};

/* 城市里各职业的投放数量（集市小街里已放的从计划里扣掉） */
const TOWN_PLAN = [
  ['jianbing', 4], ['bbq', 4], ['tea', 3], ['fruit', 3], ['flower', 3],
  ['books', 2], ['souvenir', 2], ['beggar', 12], ['busker', 6], ['shoeshine', 4], ['news', 4],
  ['fortune', 3], ['painter', 3], ['warden', 6], ['photo', 4], ['courier', 4], ['dogwalker', 4],
];
const ROW_A = ['jianbing', 'bbq', 'tea', 'fruit', 'flower'];
const ROW_B = ['bbq', 'books', 'souvenir', 'fruit', 'tea'];

/* ═════════════════════ 粒子贴图（热气 / 炭烟） ═════════════════════ */
function softTex(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 1, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(' + rgb + ',0.8)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ═══════════════════════════════════════════════════════════════════════════ */
export class StreetFolk {
  constructor(opts) {
    this.scene = opts.scene; this.map = opts.map; this.physics = opts.physics; this.hud = opts.hud; this.sfx = opts.sfx;
    this.effects = opts.effects; this.citylife = opts.citylife; this.player = opts.player;
    this.spots = [];              // 交给 npc.js 生成的街头职业 NPC
    this.stalls = [];             // 摊位 { g, x, z, yaw, job, steam }
    this.dogs = [];               // 遛狗人的狗
    this.steams = [];             // 冒热气的摊位 { x, y, z, kind, ph }
    this.rnd = lcg(20270101);
    this.stats = {};
    this._occ = [];               // 占位 { x, z, r }
    this._buildSteam();
    this._placeAll();
  }

  /* ═════════════════ 热气 / 炭烟粒子（Points 着色器，1 个 draw call） ═════════════════ */
  _buildSteam() {
    const N = 260; this.sN = N;
    this.sPos = new Float32Array(N * 3); this.sVel = new Float32Array(N * 3);
    this.sLife = new Float32Array(N); this.sMax = new Float32Array(N); this.sA = new Float32Array(N); this.sS = new Float32Array(N);
    this.sTint = new Float32Array(N * 3);   // 每颗粒子颜色（热气白 / 炭烟灰）
    for (let i = 0; i < N; i++) { this.sPos[i * 3 + 1] = -999; this.sA[i] = 0; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.sA, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sS, 1));
    geo.setAttribute('aTint', new THREE.BufferAttribute(this.sTint, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: softTex('235,235,235') } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aAlpha; attribute float aSize; attribute vec3 aTint; varying float vA; varying vec3 vT;
        void main(){ vA = aAlpha; vT = aTint; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * (360.0 / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying float vA; varying vec3 vT;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(t.rgb * vT, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
    });
    this.sPoints = new THREE.Points(geo, mat);
    this.sPoints.frustumCulled = false; this.sPoints.renderOrder = 5;
    this.scene.add(this.sPoints);
    this._sIdx = 0;
  }
  _emit(x, y, z, vx, vy, vz, life, size, tint) {
    const i = this._sIdx; this._sIdx = (this._sIdx + 1) % this.sN;
    this.sPos[i * 3] = x; this.sPos[i * 3 + 1] = y; this.sPos[i * 3 + 2] = z;
    this.sVel[i * 3] = vx; this.sVel[i * 3 + 1] = vy; this.sVel[i * 3 + 2] = vz;
    this.sLife[i] = life; this.sMax[i] = life; this.sS[i] = size;
    this.sTint[i * 3] = tint[0]; this.sTint[i * 3 + 1] = tint[1]; this.sTint[i * 3 + 2] = tint[2];
  }

  /* ═════════════════ 选址 ═════════════════ */
  _genCands() {
    const out = []; const roads = (this.map.radarRects || []).filter(r => r.type === 'road');
    for (const r of roads) {
      const w = r.x1 - r.x0, d = r.z1 - r.z0, horiz = w >= d;
      const len = horiz ? w : d, wid = horiz ? d : w;
      if (len < 9) continue;
      const off = wid / 2 + 2.35, step = 3.4;
      for (const side of [-1, 1]) {
        const tag = (horiz ? 'h' + Math.round(r.z0) + '_' + Math.round(r.z1) : 'v' + Math.round(r.x0) + '_' + Math.round(r.x1)) + (side < 0 ? 'a' : 'b');
        for (let s = 4; s <= len - 4; s += step) {
          const x = horiz ? r.x0 + s : (side < 0 ? r.x0 - off : r.x1 + off);
          const z = horiz ? (side < 0 ? r.z0 - off : r.z1 + off) : r.z0 + s;
          const yaw = horiz ? (side < 0 ? PI : 0) : (side < 0 ? -PI / 2 : PI / 2);   // 正面(-Z)朝向马路
          out.push({ x, z, yaw, tag, s, horiz });
        }
      }
    }
    return out;
  }
  _free(x, z, r) {
    for (const o of this._occ) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz < (r + o.r) * (r + o.r)) return false; }
    return true;
  }
  _placeAll() {
    const cl = this.citylife, rnd = this.rnd;
    const cands = this._genCands();
    const alive = cands.filter(c => Math.abs(c.x) < 300 && Math.abs(c.z) < 300 && this.map.islandSDF(c.x, c.z) < -13
      && !(cl && cl._blocked(c.x, c.z, 1.1)) && !(cl && cl._occ(c.x, c.z, 1.35)));
    // 打乱（确定性）
    const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const inner = shuffle(alive.filter(c => Math.hypot(c.x, c.z) < 118));
    const outer = shuffle(alive.filter(c => Math.hypot(c.x, c.z) >= 118));   // 外圈
    this.stats.cands = alive.length; this.stats.innerCands = inner.length;

    const used = new Set();
    const plan = {}; for (const [j, n] of TOWN_PLAN) plan[j] = n;
    const usedC = (c) => used.has(c.tag + '@' + Math.round(c.s * 10));
    const markC = (c) => { used.add(c.tag + '@' + Math.round(c.s * 10)); };

    /* ① 集市小街：找同一侧人行道上连续 5 个候选点 */
    let rows = 0, anchorPrev = null;
    for (const anchor of inner) {
      if (rows >= 2) break;
      if (anchorPrev && rows === 1 && Math.hypot(anchor.x - anchorPrev.x, anchor.z - anchorPrev.z) < 55) continue;
      const near = alive.filter(c => c.tag === anchor.tag && Math.abs(c.s - anchor.s) <= 7.2 && !usedC(c) && Math.abs(c.s - anchor.s) > 0.1 || c === anchor)
        .sort((a, b) => a.s - b.s);
      if (near.length < 5) continue;
      // 取以 anchor 为中心连续 5 个
      let i0 = near.indexOf(anchor) - 2; i0 = Math.max(0, Math.min(near.length - 5, i0));
      const row = near.slice(i0, i0 + 5);
      const jobs = rows === 0 ? ROW_A : ROW_B;
      let okAll = true;
      for (let k = 0; k < 5; k++) { const c = row[k]; if (!c || usedC(c) || !this._free(c.x, c.z, 1.75)) { okAll = false; break; } if (cl && cl._occ(c.x, c.z, 1.7)) { okAll = false; break; } }
      if (!okAll) continue;
      for (let k = 0; k < 5; k++) {
        this._spawn(jobs[k], row[k], 1.75, true);
        plan[jobs[k]] = Math.max(0, (plan[jobs[k]] || 0) - 1);
        markC(row[k]);
        // 相邻候选点（±1.7m 内）也标记占用，避免别的职业插到摊位之间
        for (const c2 of alive) if (c2.tag === row[k].tag && Math.abs(c2.s - row[k].s) < 3.0) markC(c2);
      }
      rows++; anchorPrev = anchor; this.stats['row' + rows] = [row[0].x, row[0].z];
    }
    this.stats.rows = rows;

    /* ② 全城散布其余职业：内圈优先，再外圈 */
    const order = [...inner, ...outer];
    let placed = 0;
    for (const [job, n] of Object.entries(plan)) {
      const def = STREET_JOBS[job]; if (!def) continue;
      const jobR = def.kind === 'ground' || def.kind === 'warden' || def.kind === 'perform' ? 1.0 : (def.kind === 'stool' ? 1.0 : (def.stall === 'mkFruit' || def.stall === 'mkBeggarMat' ? 1.15 : 1.55));
      const minGap = def.kind === 'ground' ? 6.5 : 8.5;
      let done = 0, tries = 0; const start = Math.floor(rnd() * Math.max(1, order.length));
      for (let t = 0; t < order.length && done < n && tries < order.length * 2; t++, tries++) {
        const c = order[(start + t) % order.length];
        if (usedC(c)) continue;
        if (cl && cl._blocked(c.x, c.z, 1.0)) continue;
        if (cl && cl._occ(c.x, c.z, 1.25)) continue;
        if (!this._free(c.x, c.z, Math.max(jobR, 1.0) + 1.2)) continue;
        // 与其它职业保持间距
        let near = false; for (const o of this._occ) { if (Math.hypot(c.x - o.x, c.z - o.z) < minGap) { near = true; break; } }
        if (near) continue;
        this._spawn(job, c, jobR, false);
        for (const c2 of alive) if (c2.tag === c.tag && Math.abs(c2.s - c.s) < 2.4) markC(c2);
        markC(c); done++; placed++;
      }
      this.stats['n_' + job] = done;
    }
    this.stats.placed = this.spots.length;
    this.stats.stalls = this.stalls.length;
  }

  /* 生成一个职业点位（+摊位模型 / 交互凳 / 占位登记） */
  _spawn(job, c, r, inRow) {
    const def = STREET_JOBS[job]; if (!def) return;
    const x = c.x, z = c.z, yaw = c.yaw;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const W = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    const idx = this.spots.length;
    const name = def.names[(idx + Math.floor(this.rnd() * def.names.length)) % def.names.length];

    // 摊位 / 地摊模型
    let stall = null;
    if (def.stall) {
      const b = this[def.stall]();
      const g = b.kit.build();
      g.position.set(x, 0.02, z); g.rotation.y = yaw;
      this.scene.add(g);
      stall = { g, x, z, yaw, job, r };
      this.stalls.push(stall);
      if (b.col) {   // 碰撞盒（局部 hx/hz/h → 旋转后 AABB，和 citylife._colBox 同法）
        const ex = Math.abs(cs) * b.col.hx + Math.abs(sn) * b.col.hz, ez = Math.abs(sn) * b.col.hx + Math.abs(cs) * b.col.hz;
        const y0 = b.col.y0 || 0;
        this.map.addBox(x - ex, y0, z - ez, x + ex, b.col.h, z + ez, b.col.mat || 'metal');
      }
      if (b.steam) { const [sx, sz] = W(b.steam.lx, b.steam.lz); this.steams.push({ x: sx, y: b.steam.ly, z: sz, kind: b.steam.kind, ph: this.rnd() * 6.28 }); }
      // 小塑料凳（可坐）
      if (b.seats && this.citylife) for (const s of b.seats) {
        const [sx, sz] = W(s.lx, s.lz);
        const yawS = yaw + (s.faceBack === false ? 0 : PI);
        this.citylife.inter.push({ type: 'stool', radius: 1.65, seatY: 0.37, eyeH: 0.95, kind: 'sit', lead: 0.08, yaw: yawS, p: { x: sx, z: sz, yaw: yawS, g: null } });
        this.stats.stools = (this.stats.stools || 0) + 1;
      }
    }

    // NPC 站位
    const off = def.npc || [0, 0.8];
    let [nx, nz] = W(off[0], off[1]);
    let kind = def.kind;
    const sp = {
      job, role: name, cat: def.cat, tpl: def.tpl, kind, uni: def.uni, noRide: def.noRide !== false,
      x: nx, z: nz, y: 0, yaw, styleIdx: (idx * 5 + 3) % 24, r, inRow: !!inRow, stall,
      reach: def.noRide && def.kind === 'stall' ? 1.25 : (def.noRide ? 0.9 : 0.5),
    };
    if (def.lines) sp.lines = def.lines;
    // 遛狗人：沿人行道方向来回溜达，狗跟着
    if (job === 'dogwalker') {
      const d = 8.5;   // 沿人行道切向 (cos yaw, -sin yaw) 来回溜达
      sp.kind = 'walk'; sp.speed = 1.25;
      sp.path = [[x - cs * d, z + sn * d], [x + cs * d, z - sn * d]];
      sp.x = sp.path[0][0]; sp.z = sp.path[0][1];
      sp.pet = (this.spots.length) % 4;   // 狗的颜色 / 体型变体
      this.stats.dogwalkers = (this.stats.dogwalkers || 0) + 1;
    }
    this._occ.push({ x: sp.x, z: sp.z, r });
    if (stall) stall.spot = sp;
    this.spots.push(sp);
    this.stats['job_' + job] = (this.stats['job_' + job] || 0) + 1;
  }

  /* npc.js 新建 NPC 后回调：遛狗人 → 生成小狗并绑定 */
  onNpc(n) {
    if (!n || n.job !== 'dogwalker') return;
    const d = this._mkDog(n.prop != null ? n.prop : 0);
    this.scene.add(d.g);
    d.npc = n; d.x = n.x; d.z = n.z; d.yaw = n.r.yaw; d.legPh = Math.random() * 6.28;
    d.g.position.set(n.x, n.y || 0, n.z); d.g.rotation.y = n.r.yaw;
    this.dogs.push(d);
    n.dog = d;
  }
  /* 小狗模型：躯干合并网格 + 4 条可摆动腿 + 牵引绳 */
  _mkDog(variant) {
    const fur = [0x8a5a32, 0x2e2e33, 0xe2dccd, 0xb5824a][variant % 4];
    const furD = [0x6a4424, 0x1e1e22, 0xc9c2b2, 0x8a6236][variant % 4];
    const k = new Kit();
    k.sph(0.16, fur, 0, 0.44, 0, 1.0, 0.92, 1.85, 10);           // 躯干
    k.box(0.2, 0.2, 0.24, fur, 0, 0.45, -0.3, 0.1);               // 颈 / 胸
    k.sph(0.125, fur, 0, 0.57, -0.42, 1.0, 0.98, 1.05, 10);       // 头
    k.box(0.11, 0.09, 0.17, furD, 0, 0.535, -0.55);               // 吻部
    k.sph(0.028, 0x16161a, 0, 0.55, -0.645, 1, 1, 1, 6);          // 鼻头
    for (const sx of [-1, 1]) {
      k.cone(0.05, 0.14, furD, sx * 0.085, 0.66, -0.38, 0, 0, sx * -0.28, 6);   // 耳朵
      k.sph(0.022, 0x101014, sx * 0.05, 0.6, -0.51, 1, 1, 1, 6);                // 眼
    }
    k.torus(0.105, 0.022, 0xc8302a, 0, 0.5, -0.36, 0.45, 0, 0, 10);            // 项圈
    k.cyl(0.025, 0.035, 0.26, fur, 0, 0.55, 0.33, -0.85, 0, 0, 6);             // 尾巴
    k.sph(0.032, furD, 0, 0.63, 0.42, 1, 1, 1.4, 6);
    const g = k.build();
    const legs = [];
    for (const [lx, lz, ph] of [[-0.085, -0.22, 0], [0.085, -0.22, PI], [-0.085, 0.22, PI], [0.085, 0.22, 0]]) {
      const kl = new Kit(); kl.cyl(0.034, 0.028, 0.34, furD, 0, -0.17, 0, 0, 0, 0, 6); kl.sph(0.04, furD, 0, -0.34, -0.02, 1, 0.6, 1.25, 6);
      const lg = kl.build(); lg.position.set(lx, 0.38, lz); g.add(lg); legs.push({ g: lg, ph });
    }
    // 牵引绳（细杆，沿 +Z 0..1，每帧拉直）
    const lb = bake(new THREE.BoxGeometry(0.022, 0.022, 1), 0xb02a2a, 0, 0, 0.5);
    const leash = new THREE.Mesh(lb, KIT_MAT); leash.frustumCulled = false; this.scene.add(leash);
    return { g, legs, leash, x: 0, z: 0, y: 0, yaw: 0, legPh: 0 };
  }

  /* 把摊位注册进剔除系统（main.js 创建 cull 之后调用） */
  attachCull(cull) {
    if (!cull) return;
    for (const s of this.stalls) { try { cull.add(s.g, { r: 2.8, dist: 170 }); } catch (e) {} }
  }

  /* ═════════════════ 摊位模型构建器（正面 = 局部 -Z） ═════════════════ */
  _parasol(k, x, z, topY, r, poleC = 0x6a6a6e) {
    k.cyl(0.028, 0.034, topY + r * 0.3, poleC, x, (topY + r * 0.3) / 2, z, 0, 0, 0, 8);
    k.cone(r, r * 0.52, 0xece4d0, x, topY + r * 0.3 + r * 0.26, z, 0, 0, 0.06, 12);
    k.cone(r * 0.56, r * 0.3, 0xc8452f, x, topY + r * 0.3 + r * 0.46, z, 0, 0, 0.06, 12);
    k.cyl(0.04, 0.05, 0.07, 0x33363a, x, topY + r * 0.3 + r * 0.56, z, 0, 0, 0, 8);
  }
  _table(k, w, d, h, topC, legC, x = 0, z = 0) {
    k.box(w, 0.045, d, topC, x, h, z);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.045, h, 0.045, legC, x + sx * (w / 2 - 0.07), h / 2, z + sz * (d / 2 - 0.07));
  }
  _stool(k, x, z, color = 0xd6382e, h = 0.36) {
    k.cyl(0.155, 0.175, 0.04, color, x, h, z, 0, 0, 0, 10);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.03, h - 0.04, 0.03, color, x + sx * 0.11, (h - 0.04) / 2, z + sz * 0.11);
  }
  _crate(k, x, y, z, w = 0.5, h = 0.3, d = 0.36, color = 0x2b6fb0) {
    k.box(w, h, d, color, x, y + h / 2, z);
    k.box(w * 0.9, 0.02, d * 0.9, 0x15171a, x, y + h - 0.005, z);
    k.box(w + 0.02, 0.035, d + 0.02, color, x, y + 0.02, z);
  }
  _bottle(k, x, y, z, c = 0x2f6f3a) { k.cyl(0.032, 0.036, 0.2, c, x, y + 0.1, z, 0, 0, 0, 8); k.cyl(0.014, 0.017, 0.08, c, x, y + 0.24, z, 0, 0, 0, 6); }
  _cup(k, x, y, z, c = 0xf2efe6) { k.cyl(0.045, 0.035, 0.1, c, x, y + 0.05, z, 0, 0, 0, 8); }
  _signBoard(k, text, w, h, x, y, z, opts = {}, rx = 0) {
    // 招牌底板 + 贴图面（面朝 -Z 正面，文字不镜像）
    k.box(w + 0.07, h + 0.07, 0.05, opts.frame || 0x2a2c30, x, y, z + 0.028, rx, 0, 0);
    if (opts.post) { const top = y + h / 2; k.cyl(0.022, 0.022, top, 0x7a5a32, x, top / 2, z + 0.05, 0, 0, 0, 5); }
    k.sign(makeSignTex(text, opts), w, h, x, y, z - 0.004, Math.PI, rx, { glow: !!opts.glow });
  }

  /* 1) 煎饼果子摊 */
  mkJianbing() {
    const k = new Kit();
    // 餐车主体
    k.box(1.7, 0.86, 0.86, 0xc9ccd0, 0, 0.62, 0);
    k.box(1.72, 0.06, 0.92, 0xdde1e5, 0, 1.07, 0);
    k.box(1.62, 0.46, 0.02, 0x9b1c1c, 0, 0.62, -0.445);        // 前挡板红漆
    k.box(0.9, 0.3, 0.016, 0xf2e6c8, 0, 0.62, -0.46);          // 前招牌布
    for (const sx of [-1, 1]) { k.cyl(0.26, 0.26, 0.09, 0x1b1c1f, sx * 0.56, 0.27, -0.3, 0, 0, PI / 2, 14); k.cyl(0.12, 0.12, 0.1, 0x9aa1a8, sx * 0.56, 0.27, -0.3, 0, 0, PI / 2, 10); k.cyl(0.26, 0.26, 0.09, 0x1b1c1f, sx * 0.56, 0.27, 0.3, 0, 0, PI / 2, 14); }
    k.cyl(0.03, 0.03, 0.5, 0x9aa1a8, -0.95, 0.98, 0.15, 0, 0, PI / 2, 8);   // 推把
    // 鏊子 + 煎饼
    k.cyl(0.37, 0.37, 0.05, 0x2c2e33, 0.3, 1.13, -0.14, 0, 0, 0, 18);
    k.cyl(0.31, 0.31, 0.014, 0xd9a441, 0.3, 1.165, -0.14, 0, 0, 0, 16);
    k.sph(0.05, 0xf2d03a, 0.24, 1.18, -0.12, 1.4, 0.35, 1.4, 6);         // 鸡蛋
    k.box(0.2, 0.012, 0.05, 0x4fa64a, 0.36, 1.18, -0.2, 0, 0.4);          // 葱花
    // 调料瓶 / 面糊桶 / 纸袋
    for (let i = 0; i < 3; i++) k.cyl(0.045, 0.05, 0.2, [0xb3261e, 0x8a5a2a, 0xe0b93a][i], -0.62 + i * 0.12, 1.21, -0.2, 0, 0, 0, 8);
    k.cyl(0.2, 0.17, 0.28, 0xe6e8ea, -0.62, 1.24, 0.15, 0, 0, 0, 12);
    k.box(0.28, 0.2, 0.24, 0xd9b98a, 0.0, 1.21, 0.22);
    k.box(0.4, 0.3, 0.32, 0x8a6a3a, -0.5, 0.2, 0.2);
    // 遮阳棚 + 招牌 + 灯泡
    for (const [sx, sz] of [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]]) k.cyl(0.025, 0.025, 1.35, 0x8a9096, sx, 1.72, sz, 0, 0, 0, 6);
    k.box(2.0, 0.06, 1.15, 0xb3261e, 0, 2.42, 0, 0.06);
    for (let i = 0; i < 5; i++) k.box(0.2, 0.064, 1.16, 0xf2e6c8, -0.8 + i * 0.4, 2.42, 0, 0.06);
    this._signBoard(k, '煎饼果子', 1.0, 0.34, 0, 1.86, -0.5, { emoji: '🥞', bg: '#8f1d14', accent: '#ffd34a', paper: 'sign' }, 0.0);
    k.gsph(0.05, 0xffe2a0, 0, 2.3, -0.3, 1, 1, 1, 6); k.gsph(0.05, 0xffe2a0, -0.5, 2.3, -0.3, 1, 1, 1, 6); k.gsph(0.05, 0xffe2a0, 0.5, 2.3, -0.3, 1, 1, 1, 6);
    this._stool(k, -0.62, -0.82, 0xd6382e); this._stool(k, 0.62, -0.86, 0xd6382e);
    return { kit: k, col: { hx: 1.02, hz: 0.56, h: 1.15 }, steam: { lx: 0.3, ly: 1.2, lz: -0.14, kind: 'food' }, seats: [{ lx: -0.62, lz: -0.82, faceBack: false }, { lx: 0.62, lz: -0.86, faceBack: false }] };
  }

  /* 2) 炭火烤串摊 */
  mkBbq() {
    const k = new Kit();
    // 炭炉
    k.box(1.5, 0.26, 0.42, 0x2a2c30, -0.15, 0.82, -0.05);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, 0.72, 0.05, 0x45494f, -0.15 + sx * 0.68, 0.36, -0.05 + sz * 0.16);
    k.gbox(1.36, 0.05, 0.3, 0xff5a1a, -0.15, 0.94, -0.05);              // 炭火
    k.gbox(1.1, 0.02, 0.2, 0xffb347, -0.15, 0.955, -0.05);
    // 烤串（一排）
    for (let i = 0; i < 11; i++) {
      const x = -0.8 + i * 0.13;
      k.box(0.016, 0.016, 0.52, 0xbfc4c9, x, 1.0, -0.05, 0, 0, 0);
      for (let j = 0; j < 3; j++) k.box(0.05, 0.045, 0.055, (i + j) % 3 === 0 ? 0x7a2e1a : 0x9a4224, x, 1.03, -0.17 + j * 0.12);
    }
    // 折叠桌 + 啤酒 + 盘子
    this._table(k, 0.95, 0.62, 0.72, 0xd9dde2, 0x6a6e75, 1.25, 0.12);
    for (let i = 0; i < 4; i++) this._bottle(k, 1.05 + (i % 2) * 0.16, 0.745, 0.0 + Math.floor(i / 2) * 0.16, 0x2f6f3a);
    k.cyl(0.16, 0.13, 0.02, 0xf2f2ee, 1.48, 0.75, 0.1, 0, 0, 0, 12);
    // 冰柜 / 塑料筐
    k.box(0.56, 0.42, 0.4, 0x2b6fb0, -1.08, 0.22, 0.12); k.box(0.58, 0.05, 0.42, 0xe8ecf0, -1.08, 0.44, 0.12);
    this._crate(k, -1.05, 0.0, -0.32, 0.5, 0.3, 0.36, 0x8a1c1c);
    // 招牌 + 红灯笼 + 烟
    k.cyl(0.02, 0.02, 1.9, 0x5a5e64, -0.92, 0.95, 0.36, 0, 0, 0, 6); k.cyl(0.02, 0.02, 1.9, 0x5a5e64, 0.92, 0.95, 0.36, 0, 0, 0, 6);
    k.box(2.0, 0.05, 0.06, 0x5a5e64, 0, 1.92, 0.36);
    this._signBoard(k, '炭火烤串', 1.05, 0.32, 0, 1.72, 0.3, { emoji: '🍢', bg: '#1d1410', accent: '#ff7a3d' });
    for (const sx of [-0.55, 0.55]) { k.gsph(0.1, 0xff3d2a, sx, 1.78, 0.16, 1, 1.2, 1, 8); k.cyl(0.012, 0.012, 0.14, 0xffd34a, sx, 1.94, 0.16, 0, 0, 0, 5); }
    this._stool(k, -0.5, -0.72, 0xe8b820); this._stool(k, 0.35, -0.78, 0xe8b820);
    return { kit: k, col: { hx: 1.32, hz: 0.55, h: 1.0 }, steam: { lx: -0.15, ly: 1.05, lz: -0.05, kind: 'smoke' }, seats: [{ lx: 0.9, lz: -0.85, faceBack: false }, { lx: -0.5, lz: -0.72, faceBack: false }] };
  }

  /* 3) 手打柠檬茶 / 奶茶摊 */
  mkDrinks() {
    const k = new Kit();
    k.box(1.5, 0.84, 0.82, 0x1f8a86, 0, 0.56, 0);
    k.box(1.54, 0.06, 0.88, 0xf2f4f2, 0, 0.98, 0);
    k.box(1.46, 0.4, 0.02, 0xf2f4f2, 0, 0.56, -0.42);
    k.box(0.72, 0.24, 0.016, 0x0f3f3c, 0, 0.56, -0.435);
    k.cyl(0.25, 0.25, 0.08, 0x1b1c1f, -0.52, 0.25, -0.25, 0, 0, PI / 2, 12); k.cyl(0.25, 0.25, 0.08, 0x1b1c1f, 0.52, 0.25, -0.25, 0, 0, PI / 2, 12);
    // 三桶饮料机（发光液体）
    const cols = [0xff9a2e, 0xe0403a, 0xf2c14e];
    for (let i = 0; i < 3; i++) {
      const x = -0.42 + i * 0.42;
      k.cyl(0.13, 0.13, 0.44, 0xdfe6ea, x, 1.4, 0.1, 0, 0, 0, 12);
      k.gcyl(0.105, 0.105, 0.3, cols[i], x, 1.36, 0.1, 0, 0, 0, 10);
      k.cyl(0.14, 0.14, 0.04, 0xd0d6da, x, 1.63, 0.1, 0, 0, 0, 12);
      k.box(0.05, 0.06, 0.05, 0xd0d6da, x, 1.07, 0.02);
    }
    // 杯子 / 柠檬 / 糖浆瓶
    for (let i = 0; i < 3; i++) { this._cup(k, 0.6, 1.0 + i * 0.085, -0.12); this._cup(k, 0.7, 1.0 + i * 0.085, -0.12); }
    for (let i = 0; i < 7; i++) k.sph(0.045, 0xf2d63a, 0.28 + (i % 4) * 0.085, 1.045, -0.24 + Math.floor(i / 4) * 0.085, 1, 0.9, 1, 6);
    for (let i = 0; i < 4; i++) k.cyl(0.035, 0.04, 0.22, [0x8a4a1a, 0x3a2a1a, 0xd04a72, 0x4a8a5a][i], -0.62, 1.12, -0.22 + i * 0.11, 0, 0, 0, 7);
    // 遮阳棚 + 灯箱招牌
    for (const [sx, sz] of [[-0.86, 0.42], [0.86, 0.42]]) k.cyl(0.025, 0.025, 1.5, 0x8a9096, sx, 1.72, sz, 0, 0, 0, 6);
    k.box(1.9, 0.07, 0.9, 0x0f5f5c, 0, 2.42, 0.25, 0.14);
    k.box(0.66, 0.5, 0.02, 0xf2f4f2, 0.0, 1.82, 0.42);
    this._signBoard(k, '手打柠檬茶', 1.15, 0.36, 0, 1.86, 0.4, { emoji: '🍋', bg: '#0d4f4c', accent: '#ffe066', glow: true });
    k.gbox(0.9, 0.09, 0.03, 0xffe066, 0, 1.6, -0.42);
    this._stool(k, -0.6, -0.78, 0x2fa4a0); this._stool(k, 0.58, -0.8, 0x2fa4a0);
    return { kit: k, col: { hx: 0.92, hz: 0.55, h: 1.1 }, steam: null, seats: [{ lx: -0.6, lz: -0.78, faceBack: false }, { lx: 0.58, lz: -0.8, faceBack: false }] };
  }

  /* 4) 水果摊（遮阳伞 + 果筐） */
  mkFruit() {
    const k = new Kit();
    this._table(k, 1.9, 1.0, 0.48, 0x9a744a, 0x5a4024, 0, 0);
    // 两排果筐（下层放地面，上层叠在桌上）
    const fruits = [
      [0xff8c1a, 0xe0701a], [0xd9352b, 0xb82520], [0x8ab83c, 0x6a9a2a], [0xf2d03a, 0xe0b82a], [0x7a3fa0, 0x5f2f80], [0xf2a03a, 0xd9802a],
    ];
    const addCrate = (x, y, z, ci) => {
      this._crate(k, x, y, z, 0.52, 0.26, 0.38, 0x8a6236);
      for (let i = 0; i < 8; i++) {
        const fx = x - 0.18 + (i % 4) * 0.12 + (i > 3 ? 0.03 : 0), fz = z - 0.09 + (i > 3 ? 0.16 : 0);
        k.sph(0.062, fruits[ci % fruits.length][i % 2], fx, y + 0.3, fz, 1, 0.92, 1, 7);
      }
    };
    for (let i = 0; i < 4; i++) addCrate(-0.72 + i * 0.48, 0.5, 0.22, i);
    for (let i = 0; i < 3; i++) addCrate(-0.55 + i * 0.5, 0.5, -0.2, i + 3);
    for (let i = 0; i < 3; i++) this._crate(k, -0.8 + i * 0.55, 0.0, 0.1, 0.52, 0.3, 0.4, i % 2 ? 0x2b6fb0 : 0xb3261e);
    // 电子秤 / 纸袋 / 遮阳伞
    k.box(0.3, 0.1, 0.26, 0xd9dde2, 0.78, 0.56, -0.32); k.cyl(0.14, 0.14, 0.02, 0xc0c6cc, 0.78, 0.63, -0.32, 0, 0, 0, 12);
    k.box(0.34, 0.26, 0.2, 0xd9b98a, -0.86, 0.64, -0.34);
    this._parasol(k, 0.15, 0.35, 1.55, 1.45);
    this._signBoard(k, '新鲜水果', 0.95, 0.3, 0, 1.28, -0.45, { emoji: '🍉', bg: '#1d5a2a', accent: '#ffd34a' }, 0.0);
    this._signBoard(k, '特价 10 元 3 斤', 0.5, 0.3, -0.62, 0.62, -0.5, { paper: 'paper', fg: '#b3261e' }, -0.15);
    return { kit: k, col: { hx: 1.05, hz: 0.58, h: 1.0 }, steam: null };
  }

  /* 5) 鲜花摊（铁皮桶花束） */
  mkFlower() {
    const k = new Kit();
    this._table(k, 1.6, 0.55, 0.75, 0xf2ece0, 0x8a8e94, 0, 0.25);
    const fcols = [0xf06a9a, 0xd42a3a, 0xf5d13a, 0x9b5fd0, 0xf2f2ee, 0xff8c42];
    // 桶 + 花束（前排 + 桌上）
    const addBunch = (x, y, z, ci, n = 9, rad = 0.16, hgt = 0.46) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + ci, rr = rad * (0.35 + 0.65 * ((i * 37) % 10) / 10), hh = hgt * (0.75 + 0.5 * ((i * 53) % 10) / 10);
        k.cyl(0.008, 0.01, hh, 0x3f7a3a, x + Math.cos(a) * rr * 0.5, y + hh / 2, z + Math.sin(a) * rr * 0.5, Math.cos(a) * 0.16, 0, -Math.sin(a) * 0.16, 5);
        k.sph(0.05, fcols[(ci + i) % fcols.length], x + Math.cos(a) * rr, y + hh, z + Math.sin(a) * rr, 1.1, 0.85, 1.1, 6);
      }
      k.sph(0.09, 0x3f8a42, x, y + hgt * 0.42, z, 1.4, 0.6, 1.4, 6);
    };
    for (let i = 0; i < 4; i++) {
      const x = -0.78 + i * 0.36, z = -0.34;
      k.cyl(0.15, 0.125, 0.34, 0x9aa3ad, x, 0.17, z, 0, 0, 0, 12);
      k.torus(0.15, 0.012, 0xb0b8c0, x, 0.34, z, PI / 2, 0, 0, 12);
      addBunch(x, 0.26, z, i);
      this._crate(k, x, 0.0, z + 0.02, 0.3, 0.3, 0.4, 0x6a4a2a);   // 垫高桶的木板箱（被桶遮住大半）
    }
    for (let i = 0; i < 4; i++) addBunch(-0.6 + i * 0.4, 0.77, 0.22, i + 2, 8, 0.14, 0.38);
    // 盆栽 + 包装纸卷 + 小招牌
    for (let i = 0; i < 3; i++) { k.cyl(0.09, 0.07, 0.16, 0xb05a3a, 0.92, 0.08, -0.15 + i * 0.2, 0, 0, 0, 8); k.sph(0.13, 0x2f8a4a, 0.92, 0.28, -0.15 + i * 0.2, 1, 1.1, 1, 7); }
    for (let i = 0; i < 4; i++) k.cyl(0.045, 0.045, 0.36, [0xf2c8d8, 0xf2e6c8, 0xd8e6f2, 0xf2d8c8][i], -0.92 + i * 0.09, 0.19, 0.22, 0.2, 0, 0.15, 7);
    k.box(0.06, 1.25, 0.06, 0x6a5a3a, 0.78, 0.62, -0.42);
    this._signBoard(k, '鲜花 · 一束也送', 0.74, 0.32, 0.78, 1.36, -0.44, { paper: 'paper', fg: '#a0304a', wrap: false });
    this._signBoard(k, '💐 鲜花', 0.8, 0.28, 0, 1.18, 0.32, { emoji: '💐', bg: '#5a2040', accent: '#ffb2d0' });
    k.gsph(0.045, 0xffd0e0, -0.6, 1.62, 0.2, 1, 1, 1, 6); k.gsph(0.045, 0xffd0e0, 0.6, 1.62, 0.2, 1, 1, 1, 6);
    return { kit: k, col: { hx: 0.98, hz: 0.52, h: 0.9 }, steam: null };
  }

  /* 6) 旧书摊 */
  mkBooks() {
    const k = new Kit();
    this._table(k, 1.5, 0.62, 0.7, 0x6a4a2a, 0x4a341e, 0, -0.2);
    const bcols = [0x8a1c1c, 0x1f4a7a, 0x2f6a3a, 0xb0822a, 0x4a2f6a, 0xd9d2c0, 0x2a2c30, 0xa04a2a];
    const addStack = (x, z, n) => {
      let y = 0.725;
      for (let i = 0; i < n; i++) { const w = 0.24 + (i % 2) * 0.03, d = 0.17 + ((i * 7) % 3) * 0.015; k.box(w, 0.034, d, bcols[(x * 13 + z * 7 + i * 3 | 0) & 7], x + ((i % 2) - 0.5) * 0.02, y + 0.017, z, 0, (i % 3 - 1) * 0.12); y += 0.036; }
    };
    for (let i = 0; i < 5; i++) addStack(-0.55 + i * 0.26, -0.32 + (i % 2) * 0.12, 3 + (i % 3));
    for (let i = 0; i < 4; i++) addStack(-0.42 + i * 0.28, -0.02, 2 + (i % 2));
    // 展示立书一排 + 地上纸箱书堆
    for (let i = 0; i < 6; i++) { k.box(0.17, 0.24, 0.03, bcols[i], -0.55 + i * 0.22, 1.0, 0.08, -0.35); }
    this._crate(k, -0.88, 0.0, -0.32, 0.52, 0.34, 0.4, 0x8a6236);
    addStack(-0.88, -0.32, 3);
    // 折椅（摊主坐）
    k.box(0.42, 0.035, 0.4, 0x3a5f8a, 0, 0.44, 0.52); k.box(0.42, 0.4, 0.035, 0x3a5f8a, 0, 0.66, 0.72, -0.12);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.018, 0.018, 0.45, 0x8a9096, sx * 0.18, 0.22, 0.52 + sz * 0.18, 0, 0, 0, 5);
    // 纸板招牌「旧书 5 元起」
    k.cyl(0.025, 0.025, 1.15, 0x7a5a32, -0.82, 0.58, -0.48, 0, 0, 0, 6);
    this._signBoard(k, '旧书 5 元起', 0.62, 0.44, -0.82, 1.2, -0.52, { paper: 'cardboard', wrap: 3 }, -0.06);
    this._signBoard(k, '旧书摊', 0.8, 0.28, 0, 1.28, -0.42, { paper: 'cardboard' });
    return { kit: k, col: { hx: 0.85, hz: 0.58, h: 0.78 }, steam: null };
  }

  /* 7) 城市纪念品摊 */
  mkSouvenir() {
    const k = new Kit();
    this._table(k, 1.5, 0.66, 0.72, 0x1f5fa8, 0x8a9096, 0, 0.05);
    k.box(1.54, 0.16, 0.7, 0x174a82, 0, 0.63, 0.05);                 // 桌布垂边
    // 明信片旋转架
    k.cyl(0.03, 0.035, 1.35, 0x3a3d42, -0.55, 0.7, 0.3, 0, 0, 0, 8);
    for (let i = 0; i < 3; i++) { const yy = 0.95 + i * 0.22; k.cyl(0.16, 0.16, 0.015, 0x3a3d42, -0.55, yy - 0.11, 0.3, 0, 0, 0, 10); k.box(0.3, 0.005, 0.016, 0x9aa3ad, -0.55, yy - 0.11, 0.3, 0, i * 1.05); for (let j = 0; j < 4; j++) { const a = i * 1.05 + j * 1.5708; k.box(0.13, 0.17, 0.012, [0xf2e6c8, 0xd94a3a, 0x3a8ac8, 0x4f9a5a][j], -0.55 + Math.cos(a) * 0.19, yy, 0.3 + Math.sin(a) * 0.19, 0, -a + PI / 2); } }
    // 桌面小商品：明信片摞 / 钥匙扣架 / 冰箱贴 / 小雕像 / 雪球
    for (let i = 0; i < 4; i++) k.box(0.21, 0.015 + i * 0.004, 0.15, [0xf2e6c8, 0xbfe0f2, 0xf2d0c0, 0xe0f2c8][i], 0.02 + (i % 2) * 0.25, 0.755 + i * 0.014, -0.15 + Math.floor(i / 2) * 0.18, 0, i * 0.2);
    k.box(0.6, 0.42, 0.03, 0x3a2a1a, 0.42, 1.14, 0.28, -0.1);
    for (let i = 0; i < 12; i++) k.gsph(0.022, [0xffd34a, 0x4fd0ff, 0xff6a8a, 0x8aff9a][i % 4], 0.18 + (i % 6) * 0.09, 1.02 + Math.floor(i / 6) * 0.12, 0.25, 1, 1, 1, 5);
    for (let i = 0; i < 5; i++) k.cyl(0.05, 0.05, 0.02, [0xe04a3a, 0x3a8ac8, 0xf2c14e, 0x4f9a5a, 0x9b5fd0][i], -0.3 + i * 0.12, 0.76, -0.25, 0.3, 0, 0, 8);
    k.sph(0.07, 0xf2f2ee, -0.25, 0.84, -0.18, 1, 1, 1, 8); k.cyl(0.04, 0.055, 0.06, 0x3a2a1a, -0.25, 0.76, -0.18, 0, 0, 0, 8);
    // 招牌 + 灯带
    k.cyl(0.02, 0.02, 1.7, 0x5a5e64, -0.82, 0.85, 0.36, 0, 0, 0, 6); k.cyl(0.02, 0.02, 1.7, 0x5a5e64, 0.82, 0.85, 0.36, 0, 0, 0, 6);
    this._signBoard(k, '城市纪念品', 1.05, 0.32, 0, 1.72, 0.34, { emoji: '🎁', bg: '#142a4a', accent: '#4fd0ff', glow: true });
    for (let i = 0; i < 5; i++) k.gsph(0.035, 0xffd88a, -0.64 + i * 0.32, 1.52, -0.34, 1, 1, 1, 5);
    for (const sx of [-0.72, 0.72]) k.cyl(0.018, 0.018, 1.58, 0x5a5e64, sx, 0.8, -0.4, 0, 0, 0, 6);
    k.box(1.5, 0.03, 0.03, 0x5a5e64, 0, 1.56, -0.4);
    return { kit: k, col: { hx: 0.9, hz: 0.52, h: 1.05 }, steam: null };
  }

  /* 8) 乞丐的地摊（纸板 / 破布 / 讨饭碗 / 求助纸牌） */
  mkBeggarMat() {
    const k = new Kit();
    // 纸板 + 报纸垫子
    k.box(1.25, 0.02, 0.85, 0xb58a56, 0, 0.02, 0.05, 0, 0.08);
    k.box(0.98, 0.016, 0.62, 0xded8c8, 0.03, 0.035, 0.02, 0, -0.12);
    k.box(0.5, 0.016, 0.7, 0xcfc7b4, -0.35, 0.034, 0.2, 0, 0.3);
    // 讨饭碗 + 几枚硬币（发光）
    k.cyl(0.12, 0.075, 0.08, 0x9a6a2a, 0.38, 0.07, -0.32, 0, 0, 0, 12);
    k.cyl(0.105, 0.105, 0.006, 0x4a3214, 0.38, 0.062, -0.32, 0, 0, 0, 12);
    k.gsph(0.022, 0xffd34a, 0.34, 0.07, -0.3, 1.3, 0.4, 1.3, 6); k.gsph(0.02, 0xf2c14e, 0.41, 0.07, -0.35, 1.3, 0.4, 1.3, 6); k.gsph(0.018, 0xd9b23a, 0.38, 0.085, -0.27, 1.2, 0.5, 1.2, 6);
    // 求助纸牌（靠在卷起的铺盖上）
    k.cyl(0.11, 0.11, 0.62, 0x5a4a3a, -0.42, 0.13, 0.36, 0, 0, PI / 2, 10);
    k.cyl(0.115, 0.115, 0.05, 0x3f3428, -0.42, 0.13, 0.15, 0, 0, PI / 2, 10);
    this._signBoard(k, '求助 · 谢谢好心人', 0.56, 0.4, -0.25, 0.3, -0.42, { paper: 'cardboard', wrap: 4, fs: 0.42 }, -0.32);
    // 塑料袋 / 空瓶 / 破杯子 / 旧伞
    k.sph(0.13, 0xe8eaec, 0.56, 0.1, 0.28, 1, 0.7, 1, 7); k.cyl(0.03, 0.03, 0.08, 0xe8eaec, 0.56, 0.21, 0.28, 0, 0, 0, 6);
    this._bottle(k, -0.48, 0.03, -0.28, 0x3a6a4a);
    this._cup(k, 0.02, 0.04, -0.42, 0xd9d2c0);
    // 破旧遮阳伞（伞杆竖直、伞面朝上，暗红色旧伞面 + 伞骨环）
    k.cyl(0.024, 0.03, 1.62, 0x3a3d42, 0.78, 0.81, 0.16, 0.05, 0, 0.05, 6);
    k.cone(0.66, 0.3, 0x7a2f28, 0.82, 1.66, 0.2, 0.05, 0, 0.05, 12);
    k.torus(0.63, 0.018, 0x5a221e, 0.82, 1.52, 0.2, PI / 2 + 0.05, 0, 0.05, 16);
    k.sph(0.035, 0x2a2c33, 0.82, 1.83, 0.2, 1, 1.2, 1, 6);
    return { kit: k, col: null, steam: null };
  }

  /* 9) 街头艺人（音箱 / 话筒架 / 打开的吉他盒 / 点歌牌） */
  mkBusker() {
    const k = new Kit();
    // 吉他盒
    k.box(0.98, 0.12, 0.4, 0x2a1c12, 0, 0.08, -0.72, 0, 0.06);
    k.box(0.88, 0.03, 0.32, 0x4a2a3a, 0, 0.145, -0.72, 0, 0.06);
    k.box(0.95, 0.1, 0.38, 0x2a1c12, 0, 0.24, -0.58, -1.05, 0.06);       // 掀开的盒盖
    for (let i = 0; i < 5; i++) k.gsph(0.018, 0xffd34a, -0.22 + i * 0.11, 0.17, -0.72 + (i % 2) * 0.04, 1.3, 0.5, 1.3, 5);
    // 话筒架
    k.cyl(0.16, 0.2, 0.03, 0x2a2c30, 0.62, 0.02, -0.45, 0, 0, 0, 10);
    k.cyl(0.018, 0.018, 1.45, 0x3a3d42, 0.62, 0.74, -0.45, 0, 0, 0, 6);
    k.cyl(0.016, 0.016, 0.32, 0x3a3d42, 0.62, 1.48, -0.57, 1.1, 0, 0, 6);
    k.sph(0.045, 0x1b1c1f, 0.62, 1.6, -0.7, 1, 1.3, 1, 7); k.torus(0.045, 0.008, 0x8a9096, 0.62, 1.6, -0.7, 0, 0, 0, 8);
    // 音箱 + 线
    k.box(0.42, 0.4, 0.3, 0x1a1c20, 0.92, 0.22, 0.12, 0, -0.3);
    k.cyl(0.13, 0.13, 0.03, 0x3a3d42, 0.92, 0.24, 0.26, PI / 2, -0.3, 0, 12); k.cyl(0.05, 0.05, 0.03, 0x55595f, 0.92, 0.08, 0.24, PI / 2, -0.3, 0, 8);
    k.box(0.18, 0.05, 0.02, 0xd9dde2, 0.92, 0.42, 0.24, -0.25, -0.3);
    k.torus(0.35, 0.012, 0x1a1c20, 0.52, 0.02, -0.2, PI / 2, 0.2, 0, 16);   // 地上一圈线
    // 点歌 / 打赏纸牌
    k.cyl(0.02, 0.02, 0.72, 0x7a5a32, -0.72, 0.36, -0.42, 0, 0, 0, 5);
    this._signBoard(k, '点歌 · 打赏随意', 0.46, 0.5, -0.72, 0.82, -0.44, { paper: 'paper', wrap: 4, fs: 0.34 }, -0.05);
    k.gsph(0.04, 0x9fe8ff, 0.62, 1.64, -0.7, 1, 1, 1, 5);
    return { kit: k, col: null, steam: null };
  }

  /* 10) 擦鞋摊（木凳 + 擦鞋箱 + 顾客踏脚凳 + 纸牌） */
  mkShoeshine() {
    const k = new Kit();
    // 摊主木凳（NPC 坐这）
    k.box(0.4, 0.05, 0.3, 0x8a5a32, 0, 0.42, 0.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.045, 0.42, 0.045, 0x6a4224, sx * 0.16, 0.21, 0.2 + sz * 0.11);
    k.box(0.34, 0.03, 0.03, 0x6a4224, 0, 0.14, 0.2 + 0.11);
    // 擦鞋箱
    k.box(0.56, 0.22, 0.3, 0x7a4a22, 0, 0.15, -0.5); k.box(0.58, 0.04, 0.32, 0x9a6a3a, 0, 0.27, -0.5);
    k.cyl(0.045, 0.045, 0.05, 0x1a1c20, -0.18, 0.32, -0.5, 0, 0, 0, 8); k.cyl(0.04, 0.04, 0.05, 0xb08a2a, -0.04, 0.32, -0.52, 0, 0, 0, 8); k.cyl(0.04, 0.04, 0.05, 0xd9dde2, 0.1, 0.32, -0.48, 0, 0, 0, 8);
    k.box(0.14, 0.06, 0.08, 0xc89a5a, 0.2, 0.33, -0.52, 0, 0.4); k.box(0.12, 0.04, 0.06, 0x3a2a1a, 0.02, 0.34, -0.46, 0, -0.3);
    k.box(0.16, 0.02, 0.2, 0xf2f2ee, -0.24, 0.02, -0.18, 0, 0.3);        // 擦鞋布
    // 顾客矮凳 / 踏脚
    k.box(0.3, 0.04, 0.26, 0x2a5f8a, 0.72, 0.26, -0.42); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.035, 0.26, 0.035, 0x3a3d42, 0.72 + sx * 0.11, 0.13, -0.42 + sz * 0.09);
    // 纸牌「擦鞋 5 元」
    this._signBoard(k, '擦鞋 5 元', 0.42, 0.32, -0.62, 0.5, -0.38, { paper: 'cardboard', wrap: 4, fs: 0.42 }, -0.2);
    k.cyl(0.02, 0.02, 0.36, 0x7a5a32, -0.62, 0.18, -0.34, 0, 0, 0, 5);
    return { kit: k, col: { hx: 0.42, hz: 0.36, h: 0.5, mat: 'wood' }, steam: null };
  }

  /* 11) 卖报人（报架 + 报捆 + 杂志架） */
  mkNews() {
    const k = new Kit();
    // 报架（三层横杆）
    for (const sx of [-0.7, 0.7]) { k.box(0.05, 1.45, 0.05, 0x3a5f8a, sx, 0.72, 0.22); }
    for (let i = 0; i < 3; i++) {
      const yy = 0.55 + i * 0.4;
      k.box(1.46, 0.04, 0.28, 0x4a72a2, 0, yy, 0.22);
      for (let j = 0; j < 7; j++) k.box(0.17, 0.24, 0.02, j % 2 ? 0xf2efe2 : 0xe6e0cc, -0.56 + j * 0.19, yy + 0.15, 0.12, -0.28, 0, (j % 3 - 1) * 0.06);
    }
    k.box(1.5, 0.06, 0.06, 0xc8302a, 0, 1.46, 0.22);
    // 地上报捆
    for (let i = 0; i < 5; i++) k.box(0.42, 0.07, 0.3, i % 2 ? 0xf2efe2 : 0xe0dac6, -0.72 + (i % 2) * 0.45, 0.05 + Math.floor(i / 2) * 0.075, -0.3, 0, (i % 3 - 1) * 0.2);
    k.box(0.05, 0.09, 0.31, 0x8a5a2a, -0.72, 0.06, -0.3); k.box(0.05, 0.09, 0.31, 0x8a5a2a, -0.27, 0.06, -0.3);
    // 遮阳伞 + 招牌
    this._parasol(k, 0.6, 0.3, 1.85, 1.05);
    this._signBoard(k, '报纸 · 杂志 · 地图', 1.0, 0.28, 0, 1.62, -0.05, { emoji: '📰', bg: '#14345a', accent: '#70c8ff' });
    return { kit: k, col: { hx: 0.85, hz: 0.4, h: 1.0 }, steam: null };
  }

  /* 12) 算命摊（黄布桌 + 签筒 + 八卦 + 小凳） */
  mkFortune() {
    const k = new Kit();
    this._table(k, 0.95, 0.62, 0.7, 0x6a4a2a, 0x4a341e, 0, -0.38);
    k.box(1.0, 0.05, 0.68, 0x2a2a35, 0, 0.735, -0.38);
    k.box(0.9, 0.36, 0.02, 0xc9a12e, 0, 0.55, -0.7);                // 桌围黄布
    k.box(0.9, 0.02, 0.5, 0xc9a12e, 0, 0.74, -0.38);
    k.cyl(0.17, 0.17, 0.012, 0x1a1c20, 0, 0.75, -0.38, 0, 0, 0, 16);
    k.cyl(0.1, 0.1, 0.013, 0xf2f2ee, 0, 0.752, -0.38, 0, 0, 0, 16);   // 太极（简化为白圆 + 黑点）
    k.gsph(0.025, 0x1a1c20, 0.045, 0.76, -0.38, 1, 0.3, 1, 5); k.gsph(0.025, 0x1a1c20, -0.045, 0.76, -0.38, 1, 0.3, 1, 5);
    // 签筒 + 竹签 / 铜钱 / 书 / 蜡烛
    k.cyl(0.055, 0.06, 0.2, 0x7a2a1a, 0.34, 0.84, -0.2, 0, 0, 0, 10);
    for (let i = 0; i < 6; i++) k.cyl(0.008, 0.008, 0.26, 0xd9b26a, 0.34 + (i - 2.5) * 0.012, 1.03, -0.2 + ((i * 7) % 3 - 1) * 0.01, (i - 2.5) * 0.05, 0, (i - 2.5) * 0.04, 5);
    for (let i = 0; i < 6; i++) k.gsph(0.022, 0xe0b040, -0.34 + (i % 3) * 0.06, 0.76, -0.5 + Math.floor(i / 3) * 0.07, 1.3, 0.35, 1.3, 6);
    k.box(0.24, 0.035, 0.17, 0x2a2a35, -0.24, 0.76, -0.22, 0, 0.25); k.box(0.22, 0.03, 0.16, 0x8a1c1c, -0.24, 0.79, -0.22, 0, 0.1);
    k.cyl(0.025, 0.03, 0.12, 0xb3261e, 0.02, 0.81, -0.62, 0, 0, 0, 8); k.gsph(0.016, 0xffd070, 0.02, 0.89, -0.62, 1, 1.4, 1, 5);
    // 摊主小凳（NPC 坐） + 顾客凳
    this._stool(k, 0, 0.62, 0x5a3a1a, 0.42);
    this._stool(k, 0, -0.92, 0x5a3a1a, 0.36);
    // 竖幡「铁口直断」
    k.cyl(0.022, 0.022, 1.75, 0x6a4a2a, -0.72, 0.88, 0.05, 0, 0, 0, 6);
    k.box(0.05, 0.05, 0.5, 0x6a4a2a, -0.72, 1.7, -0.18);
    k.sign(makeSignTex('铁口直断', { vertical: true, bg: '#7a1414', fg: '#ffe9a8', accent: '#ffd34a' }), 0.42, 1.2, -0.72, 1.12, 0.02, PI, 0, {});
    this._signBoard(k, '算命 · 看相', 0.72, 0.28, 0, 1.58, 0.08, { paper: 'cardboard' });
    return { kit: k, col: { hx: 0.52, hz: 0.5, h: 0.8 }, steam: null };
  }

  /* 13) 人像画师（画架 + 画布 + 调色凳） */
  mkPainter() {
    const k = new Kit();
    // 画架三脚架
    for (const [dx, dz, rzz] of [[0, 0.28, 0.22], [-0.28, -0.2, -0.2], [0.28, -0.2, 0.2]]) k.box(0.045, 1.85, 0.045, 0x8a6236, 0.22 + dx, 0.92, -0.5 + dz, 0, 0, rzz);
    k.box(0.62, 0.06, 0.05, 0x8a6236, 0.22, 1.15, -0.5);
    // 画布（朝向马路一侧 -Z 正面）
    k.box(0.62, 0.82, 0.035, 0xf2eee2, 0.22, 1.3, -0.57, -0.14);
    k.box(0.5, 0.66, 0.012, 0xffffff, 0.22, 1.3, -0.595, -0.14);
    k.sph(0.1, 0xe2b08c, 0.22, 1.44, -0.6, 0.9, 1.05, 0.2, 8);       // 画上的头像
    k.sph(0.105, 0x2a2018, 0.22, 1.5, -0.605, 0.95, 0.6, 0.2, 8);
    k.box(0.2, 0.26, 0.02, 0x3a5f8a, 0.22, 1.16, -0.6);
    // 颜料箱 + 画凳 + 画筒
    k.box(0.46, 0.12, 0.3, 0x7a5a32, -0.5, 0.09, -0.22, 0, 0.3);
    for (let i = 0; i < 6; i++) k.cyl(0.028, 0.028, 0.1, [0xd9352b, 0xf2c14e, 0x3a8ac8, 0x4f9a5a, 0xf2f2ee, 0x2a2c30][i], -0.64 + (i % 3) * 0.12, 0.19, -0.3 + Math.floor(i / 3) * 0.1, 0, 0, 0, 7);
    k.cyl(0.05, 0.05, 0.6, 0xb58a56, 0.72, 0.32, -0.12, 0, 0, 0.25, 8);
    for (let i = 0; i < 4; i++) k.cyl(0.012, 0.012, 0.45, 0xc89a5a, 0.72 + (i - 1.5) * 0.022, 0.52, -0.12 + (i - 1.5) * 0.016, 0, 0, 0.2 + (i - 1.5) * 0.03, 5);
    this._stool(k, 0.0, 0.5, 0x5a3a1a, 0.42);                        // 画师坐
    this._signBoard(k, '人像速写 · 10 分钟', 0.5, 0.42, 0.95, 0.52, -0.42, { paper: 'cardboard', wrap: 4, fs: 0.4 }, -0.1);
    k.cyl(0.02, 0.02, 0.55, 0x7a5a32, 0.95, 0.28, -0.38, 0, 0, 0, 5);
    return { kit: k, col: { hx: 0.55, hz: 0.38, h: 0.9, mat: 'wood' }, steam: null };
  }

  /* 14) 交通协管员（反光锥 + 折叠警示牌 + 小水桶） */
  mkWarden() {
    const k = new Kit();
    // 折叠警示牌（A 字架）
    k.box(0.6, 0.78, 0.03, 0xe8b820, 0, 0.42, -0.5, 0.3, 0, 0);
    k.box(0.6, 0.78, 0.03, 0xe8b820, 0, 0.42, -0.2, -0.3, 0, 0);
    k.box(0.5, 0.14, 0.035, 0x1a1c20, 0, 0.56, -0.53, 0.3, 0, 0);
    k.box(0.5, 0.05, 0.035, 0x1a1c20, 0, 0.38, -0.5, 0.3, 0, 0);
    k.sign(makeSignTex('文明出行', { bg: '#e8b820', fg: '#1a1c20', accent: '#1a1c20' }), 0.54, 0.22, 0, 0.72, -0.62, PI, 0.3, {});
    // 两个反光锥
    for (const [cx, cz] of [[-0.75, -0.3], [0.78, -0.3]]) { k.cyl(0.18, 0.2, 0.04, 0xd9352b, cx, 0.02, cz, 0, 0, 0, 10); k.cone(0.15, 0.55, 0xd9352b, cx, 0.3, cz, 0, 0, 0, 10); k.cyl(0.09, 0.115, 0.1, 0xf2f2ee, cx, 0.36, cz, 0, 0, 0, 10); }
    // 小水桶 + 手套
    k.cyl(0.14, 0.11, 0.24, 0x2b6fb0, 0.55, 0.13, 0.25, 0, 0, 0, 10); k.torus(0.13, 0.012, 0x8a9096, 0.55, 0.26, 0.25, PI / 2, 0, 0, 10);
    k.box(0.12, 0.03, 0.2, 0xf2f2ee, -0.5, 0.03, 0.2, 0, 0.4);
    return { kit: k, col: { hx: 0.3, hz: 0.25, h: 0.62, mat: 'metal' }, steam: null };
  }

  /* 15) 街头摄影师（样片展示板 + 打印机 + 相纸箱） */
  mkPhoto() {
    const k = new Kit();
    // 展示板（A 字木架 + 样片）
    for (const sx of [-0.48, 0.48]) { k.box(0.05, 1.6, 0.05, 0x8a6236, sx, 0.8, -0.2, 0.14, 0, 0); k.box(0.05, 1.6, 0.05, 0x8a6236, sx, 0.8, 0.5, -0.14, 0, 0); }
    k.box(1.12, 0.95, 0.04, 0xd9d2c0, 0, 1.1, -0.33, 0.14);
    for (let i = 0; i < 6; i++) {
      const px = -0.36 + (i % 3) * 0.36, py = 1.3 - Math.floor(i / 3) * 0.4;
      k.box(0.3, 0.34, 0.016, 0xf2efe6, px, py, -0.375 - (py - 1.1) * 0.14 + 0.0, 0.14);
      k.box(0.25, 0.24, 0.014, [0x4a86b8, 0xd98a4a, 0x5a9a6a, 0x9a6ab8, 0xc9a15a, 0x4a6a9a][i], px, py + 0.025, -0.386 - (py - 1.1) * 0.14, 0.14);
      k.sph(0.055, [0xf2c8a0, 0xe2b08c, 0xd09a74, 0xf2d0b0, 0xc08a62, 0xe8b890][i], px, py + 0.05, -0.41 - (py - 1.1) * 0.14, 0.9, 1.1, 0.3, 7);
    }
    // 打印机 / 相纸箱 / 小牌
    k.box(0.36, 0.2, 0.3, 0x2a2c30, 0.9, 0.1, 0.05, 0, -0.3); k.box(0.3, 0.02, 0.06, 0x9fe8ff, 0.9, 0.21, 0.05, 0, -0.3);
    k.box(0.36, 0.28, 0.3, 0xb58a56, -0.86, 0.14, 0.1, 0, 0.2); k.box(0.3, 0.02, 0.24, 0xf2efe6, -0.86, 0.29, 0.1, 0, 0.2);
    this._signBoard(k, '街头快照 · 立等可取', 0.52, 0.34, 0.86, 0.66, -0.34, { paper: 'cardboard', wrap: 4, fs: 0.36 }, -0.05);
    k.cyl(0.02, 0.02, 0.46, 0x7a5a32, 0.86, 0.24, -0.32, 0, 0, 0, 5);
    return { kit: k, col: { hx: 0.5, hz: 0.32, h: 0.85, mat: 'wood' }, steam: null };
  }

  /* 16) 外卖骑手（电动车 + 保温箱） */
  mkCourier() {
    const k = new Kit();
    const ox = 0.95, oz = 0.1;   // 车停在侧面
    // 用车体局部坐标直接写（旋转近似：直接摆世界局部位置，车头朝 -Z）
    const cx = ox, cz = oz;
    for (const zz of [-0.55, 0.55]) { k.cyl(0.24, 0.24, 0.1, 0x15171a, cx, 0.24, cz + zz, 0, 0, PI / 2, 14); k.cyl(0.11, 0.11, 0.11, 0x9aa3ad, cx, 0.24, cz + zz, 0, 0, PI / 2, 10); }
    k.box(0.24, 0.12, 0.86, 0x2a2c33, cx, 0.34, cz);
    k.box(0.26, 0.2, 0.42, 0x1f8a86, cx, 0.52, cz + 0.12);            // 车身
    k.box(0.26, 0.46, 0.16, 0x2a2c33, cx, 0.64, cz - 0.42, 0.28);     // 前立管
    k.cyl(0.022, 0.022, 0.52, 0x9aa3ad, cx, 0.93, cz - 0.36, 0, 0, PI / 2, 8);   // 车把
    k.box(0.18, 0.08, 0.3, 0x15171a, cx, 0.7, cz + 0.22);             // 座
    k.box(0.46, 0.46, 0.44, 0xf2c21a, cx, 0.98, cz + 0.5);           // 外卖箱
    k.box(0.48, 0.12, 0.46, 0x1a1c20, cx, 0.86, cz + 0.5); k.box(0.4, 0.14, 0.02, 0x1a1c20, cx, 1.02, cz + 0.73);
    k.box(0.3, 0.24, 0.02, 0xf2c21a, cx, 1.0, cz + 0.27);            // 箱前标
    k.box(0.2, 0.12, 0.03, 0x15171a, cx, 0.9, cz - 0.49);            // 车灯
    k.gbox(0.12, 0.05, 0.02, 0xfff2c0, cx, 0.9, cz - 0.51);
    // 手机支架 / 头盔
    k.box(0.12, 0.02, 0.16, 0x15171a, cx, 0.98, cz - 0.36); k.sph(0.13, 0xe8b820, cx - 0.02, 1.3, cz + 0.34, 1, 0.85, 1.1, 9);
    return { kit: k, col: null, steam: null };
  }

  /* ═════════════════ 每帧更新：热气 / 狗 ═════════════════ */
  update(dt, t, playerPos) {
    dt = Math.max(0, Math.min(0.05, dt));
    const pp = playerPos || (this.player && this.player.pos) || { x: 0, y: 0, z: 0 };
    // —— 食物摊热气 / 炭烟 ——
    for (const s of this.steams) {
      const d2 = (pp.x - s.x) ** 2 + (pp.z - s.z) ** 2;
      if (d2 > 85 * 85) continue;
      const smoke = s.kind === 'smoke';
      const rate = smoke ? 7 : 5;
      s.acc = (s.acc || 0) + dt * rate;
      while (s.acc >= 1) {
        s.acc -= 1;
        const tint = smoke ? [0.32, 0.32, 0.34] : [0.95, 0.95, 0.94];
        const rad = smoke ? 0.12 : 0.07;
        this._emit(s.x + (Math.random() - 0.5) * rad, s.y + Math.random() * 0.1, s.z + (Math.random() - 0.5) * rad,
          (Math.random() - 0.5) * 0.16 + (smoke ? 0.18 : 0.05), (smoke ? 0.55 : 0.85) + Math.random() * 0.35, (Math.random() - 0.5) * 0.16 + 0.1,
          smoke ? 2.4 + Math.random() * 1.0 : 1.6 + Math.random() * 0.6, smoke ? 0.34 + Math.random() * 0.22 : 0.2 + Math.random() * 0.14, tint);
      }
    }
    // 粒子推进
    const N = this.sN, P = this.sPos, V = this.sVel, Lf = this.sLife, A = this.sA;
    for (let i = 0; i < N; i++) {
      if (Lf[i] <= 0) continue;
      Lf[i] -= dt;
      if (Lf[i] <= 0) { A[i] = 0; P[i * 3 + 1] = -999; continue; }
      V[i * 3] += Math.sin((t + i) * 1.7) * 0.05 * dt; V[i * 3 + 2] += Math.cos((t + i * 1.3) * 1.4) * 0.05 * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      A[i] = Math.min(0.5, (Lf[i] / this.sMax[i]) * (Lf[i] / this.sMax[i]) * 0.62 + 0.05);
    }
    const geo = this.sPoints.geometry;
    geo.attributes.position.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aTint.needsUpdate = true;

    // —— 遛狗人：小狗跟随 + 摆腿 + 牵引绳 ——
    for (const d of this.dogs) {
      const n = d.npc; if (!n) continue;
      const r = n.r;
      const d2 = (pp.x - r.x) ** 2 + (pp.z - r.z) ** 2;
      if (d2 > 120 * 120 || !r.alive) { d.g.visible = false; d.leash.visible = false; continue; }
      d.g.visible = true; d.leash.visible = true;
      // 目标：主人右前方 0.75m 处
      const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
      const tx = r.x + fx * 0.65 - fz * 0.55, tz = r.z + fz * 0.65 + fx * 0.55;
      const k = Math.min(1, dt * 6);
      d.x += (tx - d.x) * k; d.z += (tz - d.z) * k;
      const moving = Math.hypot(tx - d.x, tz - d.z) > 0.05 || (r.flags & 8);
      const wantYaw = Math.atan2(-(tx - d.x || fx), -(tz - d.z || fz));
      let dy = (moving ? Math.atan2(-fx, -fz) : wantYaw) - d.yaw; while (dy > PI) dy -= PI * 2; while (dy < -PI) dy += PI * 2;
      d.yaw += dy * Math.min(1, dt * 6);
      d.legPh += dt * (moving ? 9.5 : 0.8);
      d.g.position.set(d.x, r.y + Math.abs(Math.sin(d.legPh * 0.5)) * 0.025, d.z);
      d.g.rotation.y = d.yaw;
      for (let i = 0; i < d.legs.length; i++) { const lg = d.legs[i]; lg.g.rotation.x = Math.sin(d.legPh + lg.ph) * 0.55; }
      // 牵引绳：从主人右手（约 y+0.85）到狗项圈
      const ax = r.x + fx * 0.2 - fz * 0.22, ay = (r.y || 0) + 0.9, az = r.z + fz * 0.2 + fx * 0.22;
      const bx = d.x - 0.36 * Math.sin(d.yaw), bz = d.z - 0.36 * Math.cos(d.yaw);   // 狗项圈（局部 0,0.5,-0.36）
      const dx = bx - ax, dy2 = (r.y || 0) + 0.45 - ay, dz = bz - az; const len = Math.max(0.05, Math.hypot(dx, dy2, dz));
      d.leash.position.set(ax, ay, az);
      d.leash.scale.set(1, 1, len);
      d.leash.lookAt(bx, ay + dy2, bz);
    }
  }
}
