// 警力系统（v1.4）：通缉星级 · 徒步巡警 · 路网巡逻警车 · 追捕 · 增援 · 警匪枪战
// v1.6：单机训练场 + 联机模式都启用（联机时各客户端本地模拟警车/巡警；通缉等级经服务器广播给全房间，
// 所有客户端都会去追捕被通缉的玩家；警察对玩家造成的伤害由「被追捕者自己的客户端」通过 police_hit 上报服务器权威结算）。
//
// 设计：
//   · 城市路网是 5×5 路口（ROADS = [-60,-30,0,30,60]），警车/警员用 BFS 在路网上寻路，沿靠右车道（LANE=2.1m）行驶；
//   · 2 辆警车沿环路巡逻（各配 2 名警员），4 名徒步巡警在人行道巡逻；
//   · 犯罪（枪声 / 击杀 / 撞人 / 爆炸 / 袭警）累积「热度 points」→ 通缉星级 0~5：
//       枪声需被 42m 内的警察或警车听到才 +0.3（否则 +0.08）；击杀 +1.2；撞人 +0.7；爆炸 +1.0；袭警 +0.8；杀警 +2.5；
//   · 通缉 ≥1 星：最近的警车 / 巡警沿路网追捕 → 警车开到 14m 内停下放下警员 → 警员扑近到 30m 内有视线就开火（格洛克，6~11 伤害）；
//   · 通缉每升 1 星（≥2 星起）增派 1 辆增援警车；警员阵亡 9~13 秒后在远处路口重新部署；
//   · 9 秒无犯罪且没有警察看到你 → 热度开始缓降；被击倒（或通缉清零）后警车回巡逻、增援撤离、警员归队；
//   · 玩家死亡 → 通缉清零。HUD 左下角显示通缉星级（★），雷达上警车为蓝/红闪烁方块、警员为蓝/红闪烁圆点。
import * as THREE from 'three';
import { buildModel, VEHICLE_SPECS } from './vehicles.js';
import { WEAPON_IDS } from './weapons.js';

const ROADS = [-60, -30, 0, 30, 60];
const GN = ROADS.length;              // 5×5 路口 = 25 个节点
const LANE = 2.1;                     // 靠右车道偏移
const nodeId = (i, j) => i * GN + j;
const nodeXZ = (k) => [ROADS[Math.floor(k / GN)], ROADS[k % GN]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const angTo = (dx, dz) => Math.atan2(dx, dz);                    // 车头朝 +Z 的模型
function angDiff(a, b) { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

// 徒步巡警的巡逻路段：[节点A, 节点B]（都沿马路靠右车道来回走）
const BEAT_DEFS = [
  { name: '巡警 07', a: nodeId(2, 3), b: nodeId(2, 4) },   // 中央南街（玩家出生点北侧）x=0, z 30→60
  { name: '巡警 12', a: nodeId(0, 2), b: nodeId(1, 2) },   // 西街 −60→−30, z=0
  { name: '巡警 23', a: nodeId(3, 1), b: nodeId(4, 1) },   // 东北街 x 30→60, z=−30
  { name: '巡警 31', a: nodeId(2, 1), b: nodeId(2, 0) },   // 中央北街 x=0, z −30→−60
];
// 警车巡逻环路（节点序列，首尾相接）
const CAR_LOOPS = [
  { id: 'p07', name: '警车 07', loop: [nodeId(1, 1), nodeId(2, 1), nodeId(3, 1), nodeId(3, 2), nodeId(3, 3), nodeId(2, 3), nodeId(1, 3), nodeId(1, 2)] },   // 中环（±30）
  { id: 'p12', name: '警车 12', loop: [nodeId(0, 0), nodeId(1, 0), nodeId(2, 0), nodeId(3, 0), nodeId(4, 0), nodeId(4, 1), nodeId(4, 2), nodeId(4, 3), nodeId(4, 4), nodeId(3, 4), nodeId(2, 4), nodeId(1, 4), nodeId(0, 4), nodeId(0, 3), nodeId(0, 2), nodeId(0, 1)] },  // 外环（±60）
];


// v2.1：外城巡逻（720m 大地图 · 环城路 ±104 + 十字高速 + 外环 ±300，坐标 → 路网节点）
const OUTER_CARS = [
  { id: 'p21', name: '警车 21 · 北/东高速', coords: [[0, -104], [0, -300], [300, -300], [300, 0], [104, 0], [104, -104]] },
  { id: 'p32', name: '警车 32 · 南/西高速', coords: [[0, 104], [0, 300], [-300, 300], [-300, 0], [-104, 0], [-104, 104]] },
  // v2.7：三环高速 + 东岸金融大道巡逻车
  { id: 'p43', name: '警车 43 · 三环 / 东岸金融新城', coords: [[0, -420], [362, -420], [420, -420], [420, 0], [420, 420], [362, 420], [0, 420], [-420, 420], [-420, 0], [-420, -420]] },
];
const OUTER_BEATS = [
  { name: '巡警 41', a: [-104, -30], b: [-104, 0] },     // 环城西路（山脊新城门口）
  { name: '巡警 52', a: [30, 104], b: [60, 104] },       // 环城南路（港区入口）
  // v2.7：新城区步行巡警（三环 / 金融大道节点）
  { name: '巡警 63', a: [362, -200], b: [362, 0] },      // 东岸金融大道
  { name: '巡警 71', a: [0, -300], b: [0, -420] },       // 北放射高速延长段（临空经济区入口）
  { name: '巡警 84', a: [420, 0], b: [420, 420] },       // 三环东路（东岸 → 渔人码头）
];

export class PoliceSystem {
  constructor(scene, map, physics, player, remote, hud, sfx, effects) {
    this.scene = scene; this.map = map; this.physics = physics; this.player = player;
    this.remote = remote; this.hud = hud; this.sfx = sfx; this.effects = effects;
    this.enabled = false;
    this.cops = []; this.cars = [];
    this.copByR = new Map();
    this.wanted = 0; this.points = 0; this.lastCrime = -999; this._lastGunAdd = -9; this._lastCopHurt = -9;
    this.time = 0;
    // v2.1：路网来自 map.roadNet（内城 5×5 为前 25 个节点 + 环城路 + 高速 + 外环，共 61 节点）；无 roadNet 时退回内城 5×5
    this.nodes = []; this._adj = []; this.N = 0; this._ni = new Map();
    const net = this.map && this.map.roadNet;
    if (net && net.nodes && net.nodes.length) {
      this.nodes = net.nodes; this._adj = net.adj.map(a => a.slice()); this.N = this.nodes.length;
    } else {
      for (let i = 0; i < GN; i++) for (let j = 0; j < GN; j++) this.nodes.push({ x: ROADS[i], z: ROADS[j] });
      this.N = this.nodes.length;
      for (let i = 0; i < GN; i++) for (let j = 0; j < GN; j++) {
        const k = nodeId(i, j), nb = [];
        if (i > 0) nb.push(nodeId(i - 1, j)); if (i < GN - 1) nb.push(nodeId(i + 1, j));
        if (j > 0) nb.push(nodeId(i, j - 1)); if (j < GN - 1) nb.push(nodeId(i, j + 1));
        this._adj[k] = nb;
      }
    }
    for (let k = 0; k < this.N; k++) this._ni.set(this._nkey(this.nodes[k].x, this.nodes[k].z), k);
    this._glockIdx = Math.max(0, WEAPON_IDS.indexOf('glock'));
    this._reinSeq = 0;
    // v1.6 联机状态
    this.mp = false; this.myId = ''; this.wantedMap = new Map(); this.roundLive = true;
    this.onWanted = null; this._lastEmit = -1;
  }

  init() {
    this.elWanted = document.getElementById('wanted');
    this.elWantedTxt = document.getElementById('wanted-txt');
    this.elWantedStars = document.getElementById('wanted-stars');
  }

  /* ═══════════════════════ 启停 ═══════════════════════ */
  enable() {
    this._clearAll();
    this.enabled = true;
    this.wanted = 0; this.points = 0; this.lastCrime = -999; this._lastEmit = -1;
    this._renderWanted();
    // 2 辆巡逻警车（各带 2 名警员）
    for (const def of CAR_LOOPS) this._spawnCar(def.id, def.name, def.loop, false);
    // 4 名徒步巡警
    for (const b of BEAT_DEFS) this._spawnBeatCop(b);
    // v2.1：外城 2 辆巡逻警车 + 2 名徒步巡警（环城路 / 高速 / 外环）
    if (this.N > GN * GN) {
      for (const def of OUTER_CARS) this._spawnCar(def.id, def.name, def.coords.map(([x, z]) => this._nodeAt(x, z)), false);
      for (const b of OUTER_BEATS) this._spawnBeatCop({ name: b.name, a: this._nodeAt(b.a[0], b.a[1]), b: this._nodeAt(b.b[0], b.b[1]) });
    }
    this._emitWanted();
  }

  /* ═══════════════════════ v1.6 联机支持 ═══════════════════════ */
  setSoloMode() { this.mp = false; this.myId = ''; this.wantedMap.clear(); this.roundLive = true; this._lastEmit = -1; }
  setNetMode(myId) { this.mp = true; this.myId = myId; this.wantedMap.clear(); this.roundLive = false; this._lastEmit = -1; }
  setRoundLive(b) { this.roundLive = !!b; }
  setRemoteWanted(id, w) { if (!id) return; const v = Math.max(0, Math.min(5, w | 0)); if (v > 0 || this.wantedMap.has(id)) this.wantedMap.set(id, v); }
  _emitWanted() { if (!this.mp || !this.onWanted) return; if (this._lastEmit === this.wanted) return; this._lastEmit = this.wanted; this.onWanted(this.wanted); }
  resetWanted() { this.points = 0; this.wanted = 0; this.lastCrime = -999; this._renderWanted(); this._emitWanted(); }
  // 当前追捕目标：优先本地被通缉的玩家；联机时其次找全房间被通缉（wantedMap）且本地模拟中存活的玩家
  _suspect() {
    const p = this.player;
    if (this.mp && !this.roundLive) return null;          // 联机：回合冻结 / 结束 / 等待期间警察只巡逻，不追捕不开火
    if (this.wanted > 0 && p.alive) return { x: p.pos.x, y: p.pos.y, z: p.pos.z, local: true, id: null, vel: p.vel, crouch: p.crouch, inVehicle: !!p.inVehicle };
    if (this.mp) {
      let best = null, bd = 1e9;
      for (const [id, w] of this.wantedMap) {
        if (w <= 0 || id === this.myId) continue;
        const r = this.remote.players.get(id); if (!r || !r.alive) continue;
        const d = Math.hypot(r.x - p.pos.x, r.z - p.pos.z);
        if (d < bd) { bd = d; best = { x: r.x, y: r.y, z: r.z, local: false, id, name: r.info && r.info.name, vel: { x: 0, z: 0 }, crouch: false, inVehicle: false }; }
      }
      return best;
    }
    return null;
  }

  disable() {
    this._clearAll();
    this.enabled = false; this.wanted = 0; this.points = 0;
    this._renderWanted();
  }

  _clearAll() {
    for (const car of this.cars) { this.scene.remove(car.group); }
    for (const c of this.cops) { this.remote.remove(c.id); }
    this.cars = []; this.cops = []; this.copByR.clear();
  }

  /* ═══════════════════════ 路网寻路 ═══════════════════════ */
  _nkey(x, z) { return Math.round(x) + ',' + Math.round(z); }
  _nodeXZ(k) { const n = this.nodes[k]; return [n.x, n.z]; }
  _nodeAt(x, z) { const k = this._ni.get(this._nkey(x, z)); return k === undefined ? this._nearestNode(x, z) : k; }
  _nearestNode(x, z) {
    let best = 0, bd = 1e9;
    for (let k = 0; k < this.N; k++) { const n = this.nodes[k]; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  }
  _bfs(from, to) {
    if (from === to) return [from];
    const prev = new Array(this.N).fill(-1); prev[from] = from;
    const q = [from];
    while (q.length) {
      const cur = q.shift();
      for (const nb of this._adj[cur]) {
        if (prev[nb] !== -1) continue;
        prev[nb] = cur;
        if (nb === to) { const path = [to]; let p = cur; while (p !== from) { path.push(p); p = prev[p]; } path.push(from); return path.reverse(); }
        q.push(nb);
      }
    }
    return [from];
  }
  // 节点序列 → 靠右车道的折线点
  _lanePoints(nodes, lane = LANE) {
    const pts = [];
    for (let s = 0; s < nodes.length - 1; s++) {
      const [ax, az] = this._nodeXZ(nodes[s]), [bx, bz] = this._nodeXZ(nodes[s + 1]);
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      const rx = dz / l, rz = -dx / l;                        // 行进方向右侧
      if (s === 0) pts.push({ x: ax + rx * lane, z: az + rz * lane });
      pts.push({ x: bx + rx * lane, z: bz + rz * lane });
    }
    return pts;
  }
  _loopPoints(loop) {
    const nodes = loop.concat([loop[0]]);
    return this._lanePoints(nodes);
  }
  // 折线上最近点 → 返回「下一个应该去" ahead "的路径点下标」（避免每次重算路径都回头往身后的点跑）
  _projIdx(pts, x, z) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      let t = 0;
      if (b) { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1; t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1); }
      const px = b ? a.x + (b.x - a.x) * t : a.x, pz = b ? a.z + (b.z - a.z) * t : a.z;
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; bi = b ? (t > 0.02 ? i + 1 : i) : i; }
    }
    return Math.min(pts.length - 1, bi);
  }
  _nearestPtIdx(pts, x, z) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < pts.length; i++) { const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    return bi;
  }

  /* ═══════════════════════ 生成：警车 / 警员 ═══════════════════════ */
  _spawnCar(id, name, loop, reinforce) {
    const spec = VEHICLE_SPECS.police;
    const model = buildModel(spec, 'police');
    const g = model.group;
    const pts = this._loopPoints(loop);
    const start = pts[0];
    const yaw = angTo(pts[1].x - start.x, pts[1].z - start.z);
    const cy = spec.hy + 0.10;
    g.position.set(start.x, cy, start.z); g.rotation.y = yaw;
    for (const w of model.wheels) w.pivot.position.set(w.wx, spec.wheelR - cy, w.wz);
    this.scene.add(g);
    const car = {
      id, name, reinforce, group: g, wheels: model.wheels, lb: g.userData.lightbar || null, spec,
      x: start.x, z: start.z, yaw, speed: 0, state: reinforce ? 'chase' : 'patrol',
      loop, loopPts: pts, pts, pi: 1, loopMode: true,
      crew: [], deployed: false, repathT: 0, sirenT: 0, sirenAlt: 1, hitT: -9, leaveT: 0,
    };
    this.cars.push(car);
    // 每车 2 名警员（初始在车上）
    for (let k = 0; k < 2; k++) {
      const r = this.remote.addCop(`${id}_c${k}`, `${name.replace('警车', '警员')}-${k + 1}`, start.x, start.z, 0);
      r.alive = false; r.group.visible = false;
      const cop = { id: `${id}_c${k}`, name: r.info.name, r, car, state: 'inCar', path: null, pi: 0, repathT: 0,
        fireT: 0, strafe: 1, strafeT: 0, stuck: 0, avoid: 0, avoidT: 0, homeEntry: false, respawnAt: 0, hpSeen: 100, stepT: 0 };
      this.cops.push(cop); this.copByR.set(r.id, cop); car.crew.push(cop);
    }
    return car;
  }

  _spawnBeatCop(def) {
    const [ax, az] = this._nodeXZ(def.a), [bx, bz] = this._nodeXZ(def.b);
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const rx = dz / l, rz = -dx / l;
    const p0 = { x: ax + rx * 3.3, z: az + rz * 3.3 }, p1 = { x: bx + rx * 3.3, z: bz + rz * 3.3 };
    const yaw = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
    const r = this.remote.addCop(def.name.replace('巡警', 'beat_'), def.name, p0.x, p0.z, yaw);
    const cop = { id: r.id, name: def.name, r, car: null, state: 'beat', homePts: [p0, p1], hdir: 1,
      path: null, pi: 0, repathT: 0, fireT: 0, strafe: 1, strafeT: 0, stuck: 0, avoid: 0, avoidT: 0, respawnAt: 0, hpSeen: 100, stepT: 0 };
    this.cops.push(cop); this.copByR.set(r.id, cop);
    return cop;
  }

  // 在离玩家 42~95m 的路口放一辆增援警车
  _reinforce(reason = '') {
    const p = this.player;
    const cands = [];
    for (let k = 0; k < this.N; k++) { const n = this.nodes[k]; const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); if (d > 42 && d < 95) cands.push(k); }
    if (!cands.length) return null;
    const k = cands[Math.floor(Math.random() * cands.length)];
    // 选择一个能 1 跳就到相邻路口的方向作为起始环路
    const nb = this._adj[k];
    const k2 = nb[Math.floor(Math.random() * nb.length)];
    const loop = [k, k2, k, k2];
    const car = this._spawnCar('r' + (++this._reinSeq), `增援警车 ${this._reinSeq}`, loop, true);
    // 起点放在路口 k 的靠右车道点（_spawnCar 已放好），直接追击
    car.pi = 1; car.repathT = 0;
    this.hud.notify(`增援警车已出动${reason ? '（' + reason + '）' : ''}`, 'warn');
    return car;
  }

  /* ═══════════════════════ 犯罪 / 通缉 ═══════════════════════ */
  _anyCopNear(x, z, r) {
    for (const c of this.cops) { if (c.r.alive && Math.hypot(c.r.x - x, c.r.z - z) <= r) return true; }
    for (const car of this.cars) { if (Math.hypot(car.x - x, car.z - z) <= r) return true; }
    return false;
  }
  _anyCopSeesPlayer() {
    const p = this.player;
    for (const c of this.cops) {
      if (!c.r.alive) continue;
      const d = Math.hypot(c.r.x - p.pos.x, c.r.z - p.pos.z);
      if (d < 55 && this.map.hasLOS(c.r.x, c.r.y + 1.5, c.r.z, p.pos.x, p.pos.y + 1.2, p.pos.z)) return true;
    }
    return false;
  }

  // e.g. 'gunshot' | 'explosion' | 'kill' | 'runover' | 'cop_attack' | 'cop_kill'
  reportCrime(type, pos) {
    if (!this.enabled || !this.player.alive) return;
    if (this.mp && !this.roundLive) return;            // v1.6：联机只在回合进行中（live）累积通缉
    const now = this.time;
    const px = pos ? (pos.x !== undefined ? pos.x : this.player.pos.x) : this.player.pos.x;
    const pz = pos ? (pos.z !== undefined ? pos.z : this.player.pos.z) : this.player.pos.z;
    let add = 0;
    if (type === 'gunshot') {
      if (now - this._lastGunAdd < 0.4) return;            // 全自动连发节流
      this._lastGunAdd = now;
      add = this._anyCopNear(px, pz, 42) ? 0.30 : 0.03;
    } else if (type === 'explosion') add = 1.0;                 // 爆炸：全城可闻
    else if (type === 'kill') add = this._anyCopNear(px, pz, 50) ? 1.6 : 1.2;      // v2.2：杀市民 = 命案，全城自动报警（★2，警车立刻追捕 + 出动 1 辆增援）
    else if (type === 'runover') add = this._anyCopNear(px, pz, 45) ? 0.7 : 0.25;
    else if (type === 'decoy') { if (now - (this._lastDecoyAdd || -9) < 2.2) return; this._lastDecoyAdd = now; add = 0.8; }   // v3.7：诱饵手雷假枪声
    else if (type === 'cop_attack') {
      if (now - this._lastCopHurt < 0.55) return;
      this._lastCopHurt = now; add = 0.8;
    } else if (type === 'cop_kill') add = 2.5;
    if (!add) return;
    this.points = Math.min(6.5, this.points + add);
    this.lastCrime = now;
    this._syncWanted();
  }

  _syncWanted() {
    const w = this.points < 0.6 ? 0 : Math.min(5, Math.ceil(this.points));
    if (w === this.wanted) { this._renderWanted(); return; }
    const prev = this.wanted; this.wanted = w;
    if (w > prev) {
      if (prev === 0) {
        this.hud.notify(`★ 你被警方通缉（★${w}）`, 'warn');
        this.hud.setHint('通缉中：警车与巡警正在赶来 · 甩掉视线 9 秒后通缉开始下降 · 被击倒则通缉解除', 3.4);
      } else this.hud.notify(`通缉等级提升 ★${w}`, 'warn');
      if (w >= 2) { for (let i = prev < 2 ? 1 : 0; i < w - Math.max(1, prev); i++) this._reinforce(`通缉 ★${w}`); }
    } else {
      if (w === 0) this.hud.notify('通缉解除 · 警方停止追捕', '');
      else if (w > 0) this.hud.notify(`通缉等级下降 ★${w}`, '');
    }
    this._renderWanted();
    this._emitWanted();
  }

  _renderWanted() {
    const el = this.elWanted; if (!el) return;
    if (!this.enabled || this.wanted <= 0) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.classList.toggle('pulse', this.wanted >= 3);
    let html = '';
    for (let i = 1; i <= 5; i++) html += `<i class="${i <= this.wanted ? 'on' : ''}">★</i>`;
    this.elWantedStars.innerHTML = html;
    this.elWantedTxt.textContent = this.wanted >= 4 ? '全城通缉' : this.wanted >= 2 ? '警车追捕' : '警察搜寻';
  }

  // remote.onCopHurt / onCopKilled 回调
  onCopHurt(r) { this.reportCrime('cop_attack', r); }
  onCopKilled(r, opts) {
    const c = this.copByR.get(r.id); if (!c) return;
    c.respawnAt = this.time + 9 + Math.random() * 4;
    c.path = null;
    if (!(opts && opts.ally)) this.reportCrime('cop_kill', r);   // v4.14：被 T 援军 / 守卫 / 炮火击毙 → 不涨玩家通缉
  }

  /* ═══════════════════════ 对玩家造成伤害 ═══════════════════════ */
  hurtPlayer(dmg, fromName, fx, fz) {
    const p = this.player; if (!p.alive) return;
    if (this.mp) {
      // v1.6 联机：伤害交给服务器权威结算（服务器会校验阶段 / 通缉状态 / 节流，再回发 hurt 或 kill）
      if (p.netSend) p.netSend({ t: 'police_hit', dmg: Math.round(dmg), name: fromName, x: Math.round(fx * 10) / 10, z: Math.round(fz * 10) / 10 });
      return;
    }
    let d = dmg, armor = p.armor;
    if (armor > 0) { const ab = Math.min(armor, Math.ceil(d * 0.5)); armor -= ab; d -= ab; }
    const hp = Math.max(0, p.hp - d);
    p.onHurt({ hp, armor, helmet: p.helmet, dmg: d, x: fx, z: fz, part: 'body', fromName, weapon: 'glock', hs: false });
  }

  /* ═══════════════════════ 每帧更新 ═══════════════════════ */
  update(dt, t) {
    if (!this.enabled) return;
    this.time = t;
    const p = this.player;

    // 玩家阵亡 → 通缉清零
    if (!p.alive) {
      if (this.points > 0 || this.wanted > 0) {
        this.points = 0; this.lastCrime = -999;
        if (this.wanted > 0) this.hud.notify('你被击倒 · 通缉解除', '');
        this.wanted = 0; this._renderWanted(); this._emitWanted();
      }
    } else if (this.points > 0 && this.time - this.lastCrime > 9 && !this._anyCopSeesPlayer()) {
      // 9 秒无犯罪且无人看见 → 热度缓降（约 9 秒掉 1 星）
      this.points = Math.max(0, this.points - dt * 0.11);
      this._syncWanted();
    }

    for (const car of this.cars) this._updateCar(car, dt, t);
    for (const c of this.cops) this._updateCop(c, dt, t);

    // 清理已离场的增援车
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i]; if (!car.gone) continue;
      for (const c of car.crew) {
        this.remote.remove(c.id); this.copByR.delete(c.r.id);
        const j = this.cops.indexOf(c); if (j >= 0) this.cops.splice(j, 1);
      }
      this.scene.remove(car.group); this.cars.splice(i, 1);
    }
  }

  /* ─────────────── 警车 ─────────────── */
  _updateCar(car, dt, t) {
    const p = this.player;
    const s = this._suspect();
    const dP = s ? Math.hypot(s.x - car.x, s.z - car.z) : 1e9;
    const wantChase = !!s;

    if (wantChase) {
      if (!car.crew.some(c => c.r.alive && c.state !== 'inCar')) car.exitedCrew = false;   // 警员都上车了 → 下次可再下车
      if (car.state === 'patrol' || car.state === 'return' || car.state === 'leave') {
        car.state = 'chase'; car.loopMode = false; car.repathT = 0;
      }
    } else {
      if (car.state === 'chase' || car.state === 'stop') { car.state = 'return'; car.loopMode = false; car.repathT = 0; car.leaveT = 0; }
      if (car.state === 'return') {
        // 手下警员先归队（还在车外的会往车边走）
        const outCrew = car.crew.filter(c => c.r.alive);
        if (!outCrew.length) {
          if (car.reinforce) {
            // 增援车：回巡逻 → 直接撤离
            car.state = 'leave'; car.leaveT = 0;
            const k = this._nearestNode(car.x, car.z);
            car.loopMode = false;
          } else {
            // 巡逻车：回环路
            const k = this._nearestNode(car.x, car.z);
            const to = car.loop[0];
            const path = this._bfs(k, to);
            const pts = this._lanePoints(path.length > 1 ? path : [k, car.loop[1]]);
            car.pts = pts; car.pi = 0; car.loopMode = false; car.arrived = false; car.repathT = 0;
            car.exitedCrew = false;
            car.state = 'return-go';
          }
        }
      }
    }

    if (car.state === 'chase') {
      car.repathT -= dt;
      const losP = !!s && dP < 50 && this.map.hasLOS(car.x, 1.4, car.z, s.x, s.y + 1.15, s.z);
      if (car.repathT <= 0 || !car.pts || !car.pts.length) {
        car.repathT = 0.8;
        if (losP && dP < 46) {
          // 看得见玩家 → 直接冲过去（越野追击）
          car.pts = [{ x: s.x, z: s.z }]; car.pi = 0; car.loopMode = false; car.repathT = 0.3;
        } else if (s) {
          const from = this._nearestNode(car.x, car.z), to = this._nearestNode(s.x, s.z);
          const path = this._bfs(from, to);
          let pts = path.length > 1 ? this._lanePoints(path) : [];
          if (!pts.length) pts = [{ x: s.x + (car.x - s.x) * 0.02, z: s.z + (car.z - s.z) * 0.02 }];
          car.pts = pts; car.pi = Math.min(pts.length - 1, this._projIdx(pts, car.x, car.z));
          car.loopMode = false;
        }
      }
      // 已经围着玩家转了 6 秒还没停下来（玩家在屋里 / 隔墙）→ 就地停车放人徒步搜捕
      if (dP < 32) car.nearT = (car.nearT || 0) + dt; else car.nearT = 0;
      if (dP < 14 || (losP && dP < 24) || car.nearT > 6) {
        car.state = 'stop'; car.speed = 0; car.nearT = 0;
        this._deployCrew(car);
      } else {
        this._driveCar(car, dt, 15.5, 9);
      }
    } else if (car.state === 'stop') {
      car.speed *= Math.max(0, 1 - dt * 4);
      // 玩家又跑远了 → 继续追
      if (s && dP > 34 && (!car.exitedCrew || car.crew.every(c => !c.r.alive || Math.hypot(c.r.x - s.x, c.r.z - s.z) > 22))) {
        car.state = 'chase'; car.repathT = 0;
      }
    } else if (car.state === 'return-go') {
      this._driveCar(car, dt, 10, 6);
      if (car.arrived || !car.pts || !car.pts.length) {
        car.pts = car.loopPts; car.pi = 0; car.loopMode = true; car.arrived = false; car.state = 'patrol';
      }
    } else if (car.state === 'leave') {
      // 增援车撤离：开向最近的路口，4 秒后消失
      car.leaveT += dt;
      this._driveCar(car, dt, 11, 6);
      if (car.leaveT > 5 || dP > 100) car.gone = true;
    } else {
      // patrol
      this._driveCar(car, dt, 7.2, 5);
    }

    // 车身贴地 + 模型应用 + 车轮滚动
    car.y = 0;
    const cy = car.spec.hy + 0.10;
    car.group.position.set(car.x, cy, car.z);
    car.group.rotation.y = car.yaw;
    for (const w of car.wheels) w.spin.rotation.x += (car.speed / car.spec.wheelR) * dt;

    // 警灯 + 警笛
    const alert = car.state === 'chase' || car.state === 'stop';
    const lb = car.lb;
    if (lb) {
      if (alert) {
        const ph = (t * 6.5) % 2;
        lb.lm.emissiveIntensity = ph < 1 ? 3.4 : 0.12;
        lb.rm.emissiveIntensity = ph < 1 ? 0.12 : 3.4;
      } else { lb.lm.emissiveIntensity = 0.2; lb.rm.emissiveIntensity = 0.2; }
    }
    if (alert) {
      car.sirenT -= dt;
      if (car.sirenT <= 0) {
        car.sirenT = 0.66; car.sirenAlt = -car.sirenAlt;
        this.sfx.spatial('siren', car.x, 1.5, car.z, { vol: 0.5, maxDist: 115, rate: car.sirenAlt > 0 ? 1 : 0.8 });
      }
    }

    // 撞到玩家（步行状态）
    if (car.speed > 4 && p.alive && !p.inVehicle && t - car.hitT > 1.6) {
      const d = Math.hypot(p.pos.x - car.x, p.pos.z - car.z);
      if (d < 2.5) {
        car.hitT = t;
        const dx = (p.pos.x - car.x) / (d || 1), dz = (p.pos.z - car.z) / (d || 1);
        p.vel.set(dx * 6 + Math.sin(car.yaw) * car.speed * 0.4, 3.6, dz * 6 + Math.cos(car.yaw) * car.speed * 0.4);
        p.onGround = false;
        this.sfx.play('land', { vol: 0.9 });
        p.effects.shake = Math.max(p.effects.shake, 0.4);
        this.hurtPlayer(14, car.name, car.x, car.z);
      }
    }
  }

  // 沿 car.pts 折线行驶（车头 +Z 模型）
  _driveCar(car, dt, maxSpeed, accel) {
    const pts = car.pts; if (!pts || !pts.length) { car.speed = Math.max(0, car.speed - dt * 8); return; }
    if (car.pi >= pts.length) { car.pi = 0; }
    let tgt = pts[car.pi];
    let dx = tgt.x - car.x, dz = tgt.z - car.z, d = Math.hypot(dx, dz);
    const reach = car.loopMode ? 2.6 : 3.0;
    if (d < reach) {
      car.pi++;
      if (car.pi >= pts.length) {
        if (car.loopMode) car.pi = 0;
        else { car.speed = Math.max(0, car.speed - dt * 10); car.arrived = true; return; }
      }
      tgt = pts[car.pi]; dx = tgt.x - car.x; dz = tgt.z - car.z; d = Math.hypot(dx, dz);
    }
    car.arrived = false;
    if (d < 0.4) { car.speed = Math.max(0, car.speed - dt * 8); return; }
    const want = angTo(dx, dz);
    const diff = angDiff(want, car.yaw);
    const turnRate = 1.9 + 2.6 * Math.min(1, car.speed / 16);
    car.yaw += clamp(diff, -1, 1) * Math.min(Math.abs(diff), turnRate * dt);
    const slow = clamp(1 - Math.abs(diff) / 1.35, 0, 1);        // 大角度转弯减速
    const targetSpeed = maxSpeed * (0.28 + 0.72 * slow);
    car.speed += clamp(targetSpeed - car.speed, -accel * 2.2 * dt, accel * dt);
    car.x += Math.sin(car.yaw) * car.speed * dt;
    car.z += Math.cos(car.yaw) * car.speed * dt;
    // 防穿墙（被挡住则减速）
    const pos = { x: car.x, y: 0, z: car.z };
    this.map.collideXZ(pos, 1.05, 1.5, 0.25);
    if (Math.abs(pos.x - car.x) + Math.abs(pos.z - car.z) > 0.06) car.speed *= 0.4;
    car.x = pos.x; car.z = pos.z;
  }

  _deployCrew(car) {
    if (car.exitedCrew) return;
    car.exitedCrew = true;
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    const lx = fz, lz = -fx;      // 车身左侧
    car.crew.forEach((c, i) => {
      const side = i === 0 ? 1 : -1;
      const x = car.x + lx * side * 1.7 - fx * 0.6, z = car.z + lz * side * 1.7 - fz * 0.6;
      const r = c.r;
      r.x = x; r.z = z; r.y = 0; r.hp = 100; r.alive = true; r.group.visible = true;
      r.yaw = Math.atan2(-(this.player.pos.x - x), -(this.player.pos.z - z));
      c.state = 'chase'; c.path = null; c.pi = 0; c.repathT = 0; c.hpSeen = 100; c.stuck = 0; c.avoidT = 0;
    });
    this.hud.notify(`${car.name} 警员下车追捕！`, 'warn');
  }

  /* ─────────────── 警员 ─────────────── */
  _updateCop(c, dt, t) {
    const r = c.r, p = this.player;
    if (!r.alive) {
      // 阵亡：到点后在远处路口重新部署
      if (c.respawnAt && t >= c.respawnAt) this._respawnCop(c);
      return;
    }
    // 被玩家打中（未死）→ 袭警
    if (r.hp < c.hpSeen - 0.5) { c.hpSeen = r.hp; if (!(r._allyHitT && performance.now() - r._allyHitT < 800)) this.reportCrime('cop_attack', r); }   // v4.14：友军（T 援军 / 守卫 / 炮火）打的掉血不涨玩家通缉
    else if (r.hp > c.hpSeen) c.hpSeen = r.hp;

    if (c.state === 'inCar') {
      const car = c.car; if (car) { r.x = car.x; r.z = car.z; r.y = 0; r.yaw = car.yaw; }
      return;
    }

    const s = this._suspect();
    const d = s ? Math.hypot(s.x - r.x, s.z - r.z) : 1e9;
    const eyeX = r.x, eyeY = r.y + 1.45, eyeZ = r.z;
    const los = !!s && d < 42 && this.map.hasLOS(eyeX, eyeY, eyeZ, s.x, s.y + 1.15, s.z);
    let moving = false;

    // 状态机（v1.6：追捕目标 s 可以是本地玩家，也可以是联机时房间里被通缉的其他玩家）
    if (s) {
      if (c.state === 'beat' || c.state === 'return' || c.state === 'inCar') { c.state = 'chase'; c.path = null; c.repathT = 0; }
    } else if (c.state === 'chase' || c.state === 'engage') {
      c.state = 'return'; c.path = null; c.repathT = 0;
    }

    if (c.state === 'engage') {
      if (!s || d > 34 || !los) { c.state = 'chase'; c.repathT = 0; }
    } else if (c.state === 'chase') {
      if (s && los && d < 30) { c.state = 'engage'; c.fireT = 0.35 + Math.random() * 0.35; }
      else if (!s) { c.state = 'return'; c.path = null; }
    }

    if (c.state === 'beat') {
      // 巡逻路段来回
      const tgt = c.homePts[c.hdir > 0 ? 1 : 0];
      const dd = Math.hypot(tgt.x - r.x, tgt.z - r.z);
      this._walk(c, tgt.x, tgt.z, 1.45, dt);
      if (dd < 0.9) c.hdir = -c.hdir;
      moving = true;
    } else if (c.state === 'chase') {
      if (d < 11) {
        // 已经很近：直接压上去（碰撞体挡住就侧移）
        moving = s ? this._walk(c, s.x, s.z, 4.5, dt) > 0.3 : false;
      } else if (s) {
        c.repathT -= dt;
        if (c.repathT <= 0 || !c.path || !c.path.length) {
          c.repathT = 0.85;
          const from = this._nearestNode(r.x, r.z), to = this._nearestNode(s.x, s.z);
          const nodes = this._bfs(from, to);
          let pts = nodes.length > 1 ? this._lanePoints(nodes, 3.2) : [];
          if (!pts.length) pts = [{ x: s.x, z: s.z }];
          c.path = pts; c.pi = Math.min(pts.length - 1, this._projIdx(pts, r.x, r.z));
        }
        const tgt = c.path[Math.min(c.pi, c.path.length - 1)];
        const dd = Math.hypot(tgt.x - r.x, tgt.z - r.z);
        if (dd < 1.6) {
          c.pi++;
          if (c.pi >= c.path.length) { c.pi = c.path.length - 1; }
        }
        moving = this._walk(c, tgt.x, tgt.z, 4.5, dt) > 0.3;
      }
    } else if (c.state === 'engage' && s) {
      // 面向目标 + 横向小步移动
      const fx = (s.x - r.x) / (d || 1), fz = (s.z - r.z) / (d || 1);
      r.yaw = Math.atan2(-fx, -fz);
      c.strafeT -= dt;
      if (c.strafeT <= 0) { c.strafeT = 1.2 + Math.random() * 1.6; c.strafe = Math.random() < 0.5 ? 1 : -1; }
      if (d > 6) moving = this._walk(c, r.x - fz * c.strafe * 3, r.z + fx * c.strafe * 3, 1.5, dt, true) > 0.2;
      c.fireT -= dt;
      if (c.fireT <= 0) { c.fireT = 0.62 + Math.random() * 0.5; this._fireAt(c); }
    } else if (c.state === 'return') {
      // 有车 → 回车上；徒步巡警 → 回巡逻路段起点
      if (c.car && !c.car.gone) {
        const car = c.car;
        const dc = Math.hypot(car.x - r.x, car.z - r.z);
        if (dc < 4.2) { c.state = 'inCar'; r.alive = false; r.group.visible = false; r.x = car.x; r.z = car.z; return; }
        c.repathT -= dt;
        if (c.repathT <= 0 || !c.path || !c.path.length) {
          c.repathT = 0.9;
          const nodes = this._bfs(this._nearestNode(r.x, r.z), this._nearestNode(car.x, car.z));
          let pts = nodes.length > 1 ? this._lanePoints(nodes, 3.2) : [];
          if (!pts.length) pts = [{ x: car.x, z: car.z }];
          c.path = pts; c.pi = Math.min(pts.length - 1, this._projIdx(pts, r.x, r.z));
        }
        const tgt = c.path[c.pi];
        if (Math.hypot(tgt.x - r.x, tgt.z - r.z) < 1.6 && c.pi < c.path.length - 1) c.pi++;
        moving = this._walk(c, tgt.x, tgt.z, 4.2, dt) > 0.3;
        if (dc < 9) moving = this._walk(c, car.x, car.z, 4.2, dt) > 0.3;
      } else if (c.homePts) {
        const hx = c.homePts[0].x, hz = c.homePts[0].z;
        const dh = Math.hypot(hx - r.x, hz - r.z);
        if (dh < 1.5) { c.state = 'beat'; c.hdir = 1; c.path = null; }
        else {
          c.repathT -= dt;
          if (c.repathT <= 0 || !c.path || !c.path.length) {
            c.repathT = 1.0;
            const nodes = this._bfs(this._nearestNode(r.x, r.z), this._nearestNode(hx, hz));
            let pts = nodes.length > 1 ? this._lanePoints(nodes, 3.3) : [];
            if (!pts.length) pts = [{ x: hx, z: hz }];
            c.path = pts; c.pi = Math.min(pts.length - 1, this._projIdx(pts, r.x, r.z));
          }
          const tgt = c.path[c.pi];
          if (Math.hypot(tgt.x - r.x, tgt.z - r.z) < 1.6 && c.pi < c.path.length - 1) c.pi++;
          moving = this._walk(c, tgt.x, tgt.z, 4.0, dt) > 0.3;
          if (dh < 8) moving = this._walk(c, hx, hz, 4.0, dt) > 0.3;
        }
      }
    }

    r.flags = moving ? 8 : 0;
    r.y = this.map.floorHeight ? (this.map.floorHeight(r.x, r.z, 0.3, r.y + 0.45) || 0) : 0;
    r.weapon = this._glockIdx;
  }

  // 朝 (tx,tz) 走一步（带地图碰撞；卡住时自动侧偏绕行）。返回「实际位移 / 期望步长」比例 0~1
  _walk(c, tx, tz, speed, dt, forceDir = false) {
    const r = c.r;
    let dx = tx - r.x, dz = tz - r.z; const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    dx /= d; dz /= d;
    if (c.avoidT > 0) {
      // 绕行：把移动方向侧偏 ~60°（沿墙滑过去）
      c.avoidT -= dt;
      const a = (c.avoid || 1) * 1.05, ca = Math.cos(a), sa = Math.sin(a);
      const nx = dx * ca - dz * sa, nz = dx * sa + dz * ca;
      dx = nx; dz = nz;
    } else c.avoid = 0;
    if (!forceDir) r.yaw = Math.atan2(-dx, -dz);
    const step = Math.min(speed * dt, Math.max(0, d - 0.05));
    const pos = { x: r.x + dx * step, y: r.y, z: r.z + dz * step };
    this.map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - r.x, pos.z - r.z);
    r.x = pos.x; r.z = pos.z;
    const frac = step > 1e-6 ? moved / step : 0;
    if (frac < 0.4) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * 2.5);
    if (c.stuck > 0.45 && !c.avoid) { c.avoid = Math.random() < 0.5 ? 1 : -1; c.avoidT = 0.85; c.stuck = 0; c.repathT = 0; }
    return frac;
  }

  _fireAt(c) {
    const p = this.player;
    const s = this._suspect(); if (!s) return;
    const r = c.r;
    const ex = r.x, ey = r.y + 1.42, ez = r.z;
    const tx = s.x, ty = s.y + 1.15, tz = s.z;
    const dx = tx - ex, dz = tz - ez, d = Math.hypot(dx, dz) || 1;
    const fx = dx / d, fz = dz / d;
    const mx = ex + fx * 0.55, my = ey - 0.04, mz = ez + fz * 0.55;
    this.effects.muzzleFlash([mx, my, mz], { x: fx, y: 0.02, z: fz }, { size: 0.26, light: 10 });
    this.sfx.spatial('pistol', mx, my, mz, { vol: 0.95, maxDist: 90 });
    // v4.49：开火瞬间校验视线 —— 目标躲到掩体后子弹打在墙上（不再隔墙命中玩家）
    if (this.map && this.map.raycast) {
      const ddx = tx - mx, ddy = ty - my, ddz = tz - mz; const flen = Math.hypot(ddx, ddy, ddz) || 1;
      const wh = this.map.raycast({ x: mx, y: my, z: mz }, { x: ddx / flen, y: ddy / flen, z: ddz / flen }, flen - 0.3);
      if (wh) {
        this.effects.tracer([mx, my, mz], wh.point, 0xffd27a);
        if (this.effects.impact) { try { this.effects.impact(wh.point, wh.normal, wh.mat, 'bullet'); } catch (err) {} }
        return;
      }
    }
    const pspeed = s.vel ? Math.hypot(s.vel.x, s.vel.z) : 0;
    let chance = 0.64 - d * 0.011 - Math.min(0.24, pspeed * 0.035);
    if (s.inVehicle) chance *= 0.55;
    if (s.crouch) chance *= 0.85;
    if (this.wanted >= 3) chance *= 1.15;
    chance = clamp(chance, 0.08, 0.55);
    const hit = Math.random() < chance;
    let hx, hy, hz;
    if (hit) { hx = tx; hy = ty; hz = tz; }
    else { const a = Math.random() * TAU, rr = 0.7 + Math.random() * 1.3; hx = tx + Math.cos(a) * rr; hy = ty + (Math.random() - 0.5) * 0.9; hz = tz + Math.sin(a) * rr; }
    this.effects.tracer([mx, my, mz], [hx, hy, hz], 0xffd27a);
    if (hit) {
      const dmg = 5 + Math.floor(Math.random() * 6);       // 5~10
      // 联机：只有「被追捕者自己的客户端」申报伤害（police_hit → 服务器结算），别的客户端只是看到警员开火
      if (s.local) this.hurtPlayer(dmg, c.name, r.x, r.z);
    }
  }

  _respawnCop(c) {
    const p = this.player;
    const cands = [];
    for (let k = 0; k < this.N; k++) { const n = this.nodes[k]; const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); if (d > 35 && d < 90) cands.push(k); }
    const k = cands.length ? cands[Math.floor(Math.random() * cands.length)] : this._nearestNode(0, 0);
    const [nx, nz] = this._nodeXZ(k);
    const r = c.r;
    r.x = nx + (Math.random() - 0.5) * 3; r.z = nz + (Math.random() - 0.5) * 3; r.y = 0;
    r.hp = 100; r.alive = true; r.group.visible = true;
    if (this.remote && this.remote.resetBody) this.remote.resetBody(r);   // v3.9：复活恢复被打断的手脚
    c.respawnAt = 0; c.path = null; c.repathT = 0; c.hpSeen = 100; c.stuck = 0;
    c.state = this.wanted > 0 ? 'chase' : (c.car ? 'return' : 'beat');
  }
}
