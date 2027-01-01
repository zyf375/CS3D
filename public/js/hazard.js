// ═══════════════════════════════════════════════════════════════════════════
//  CS3D v4.31 · hazard.js —— 燃烧 / 爆炸 / 打碎 逻辑 2.0（HazardSystem）
//  · 燃烧 FireSystem：火格蔓延（每 0.32s 向 8 邻格传播 · 材质/风向下风偏置）· 每格燃料倒计时
//      风向缓慢旋转 · 木箱/高箱/油桶/载具/木制掩体/可燃道具都是燃料 · 油桶受热殉爆
//      冰霜弹 / 灭火可压制火格 · 火区同步到 effects.fires（HUD / 状态 / 小地图仍用同一份数据）
//  · 爆炸 ExplosionSystem：BLAST_PRESETS 统一预设（he / frag / rocket / gl / c4 / barrel / vehicle）
//      视线遮挡（隔墙只吃 25%~30%）· 距离衰减曲线 · 室内封闭空间半径 ×0.82 / 伤害 ×1.22
//      破片刻束（射线 + 物理 + 远程命中）· 爆炸连锁队列（油桶 / 载具 / 地面手雷 / 弹射物）
//      玩家自伤 · 状态（脑震荡 / 倒地 / 燃烧）· 震屏按距离衰减 · 音效 / 碎屑 / 拆墙 / 车辆
//  · 打碎：由 destruct.js / physics.js 提供的分阶段裂痕 / 碎块体积化 / 玻璃两段碎接入本系统统计
// ═══════════════════════════════════════════════════════════════════════════
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ───────────── 爆炸预设（未在 spec 中显式给出的参数由此兜底） ───────────── */
export const BLAST_PRESETS = {
  he:      { radius: 8.5,  damage: 115, power: 7.2,  impMul: 1.45, destrDmg: 340,  destrMul: 1.15, vehMul: 1.05, vehDmgMul: 1.35, shake: 0.70, falloff: 0.95, coverMul: 0.28, frags: 0,  fragDmg: 0,  fire: 'small', fireChance: 0.35, debris: [12, 5],  debrisPow: 4.8, sfxVol: 1.00, sfxDist: 110, push: 1.25, ap: 0.85, netKind: 'he' },
  frag:    { radius: 10.5, damage: 140, power: 8.2,  impMul: 1.55, destrDmg: 460,  destrMul: 1.20, vehMul: 1.10, vehDmgMul: 1.35, shake: 0.82, falloff: 1.00, coverMul: 0.25, frags: 30, fragDmg: 24, fire: 'none',  fireChance: 0,    debris: [18, 10], debrisPow: 6.2, sfxVol: 1.12, sfxDist: 118, push: 1.30, ap: 0.85, netKind: 'frag' },
  rocket:  { radius: 9.5,  damage: 320, power: 11.0, impMul: 1.75, destrDmg: 1500, destrMul: 1.30, vehMul: 1.15, vehDmgMul: 1.15, shake: 0.98, falloff: 0.90, coverMul: 0.30, frags: 22, fragDmg: 26, fire: 'zone',  fireChance: 1,    fireRadius: 3.2, fireDur: 5.5, fireDps: 24, debris: [22, 14], debrisPow: 7.4, sfxVol: 1.25, sfxDist: 170, push: 1.45, ap: 0.90, netKind: 'rocket' },
  gl:      { radius: 5.6,  damage: 140, power: 7.4,  impMul: 1.30, destrDmg: 420,  destrMul: 1.05, vehMul: 1.00, vehDmgMul: 1.20, shake: 0.50, falloff: 1.00, coverMul: 0.25, frags: 10, fragDmg: 18, fire: 'none',  fireChance: 0,    debris: [8, 5],   debrisPow: 5.2, sfxVol: 1.05, sfxDist: 105, push: 1.10, ap: 0.90, netKind: 'gl' },
  c4:      { radius: 15.0, damage: 380, power: 12.5, impMul: 1.50, destrDmg: 3200, destrMul: 1.15, vehMul: 1.25, vehDmgMul: 1.40, shake: 1.25, falloff: 0.85, coverMul: 0.30, frags: 28, fragDmg: 28, fire: 'small', fireChance: 0.65, debris: [26, 18], debrisPow: 7.6, sfxVol: 1.40, sfxDist: 180, push: 1.50, ap: 0.95, netKind: 'c4' },
  barrel:  { radius: 7.2,  damage: 170, power: 8.6,  impMul: 1.50, destrDmg: 560,  destrMul: 1.15, vehMul: 1.10, vehDmgMul: 1.45, shake: 0.82, falloff: 0.95, coverMul: 0.25, frags: 16, fragDmg: 20, fire: 'zone',  fireChance: 1,    fireRadius: 2.4, fireDur: 6.0, fireDps: 22, debris: [16, 6],  debrisPow: 6.6, sfxVol: 1.15, sfxDist: 135, push: 1.35, ap: 0.88, netKind: 'barrel' },
  vehicle: { radius: 9.0,  damage: 190, power: 8.6,  impMul: 1.30, destrDmg: 900,  destrMul: 1.10, vehMul: 1.25, vehDmgMul: 1.35, shake: 1.02, falloff: 0.90, coverMul: 0.28, frags: 18, fragDmg: 22, fire: 'zone',  fireChance: 1,    fireRadius: 2.8, fireDur: 7.0, fireDps: 22, debris: [16, 8],  debrisPow: 7.0, sfxVol: 1.15, sfxDist: 130, push: 1.35, ap: 0.88, netKind: 'vehicle' },
};

/* ───────────── 可燃材质表（spread=蔓延倍率 · fuel=单格燃料（秒级）· dmg=对可破坏木件每秒伤害） ───────────── */
export const FIRE_MATS = {
  wood:    { spread: 1.35, fuel: 5.6, cell: 0x9a7444 },   // 木围挡 / 木掩体：耐烧、顺着木头蔓延快
  crate:   { spread: 1.45, fuel: 6.2, cell: 0x9a7444 },   // 木箱 / 高箱
  barrel:  { spread: 1.55, fuel: 6.6, cell: 0x8a6a3a },   // 油桶：最旺，受热 2.3s 殉爆
  vehicle: { spread: 1.05, fuel: 5.0, cell: 0x55585c },   // 车漆 / 轮胎 / 油箱
  grass:   { spread: 1.15, fuel: 4.2, cell: 0x4f6b3a },
  default: { spread: 0.55, fuel: 4.4, cell: 0x2a2622 },   // 普通街面（沥青 / 地砖）：烧一阵就灭
  indoor:  { spread: 0.38, fuel: 3.8, cell: 0x24211e },   // 室内地板：蔓延慢、燃得短
};

const CELL_SIZE = 1.0;
const MAX_ZONES = 18;
const MAX_CELLS = 260;

const _KIND_CN = { he: '高爆手雷', frag: '破片手雷', rocket: 'RPG-7 火箭弹', gl: 'M79 榴弹', c4: 'C4 炸弹', barrel: '油桶爆炸', vehicle: '载具爆炸', molotov: '燃烧瓶', incendiary: '燃烧弹', fire: '火焰' };

export class HazardSystem {
  constructor(opts = {}) {
    this.scene = opts.scene || (opts.engine && opts.engine.scene) || null;
    this.map = opts.map || null;
    this.physics = opts.physics || null;
    this.effects = opts.effects || null;
    this.sfx = opts.sfx || null;
    this.remote = opts.remote || null;
    this.player = opts.player || null;
    this.destruct = opts.destruct || null;
    this.vehdmg = opts.vehdmg || null;
    this.police = opts.police || null;
    this.vehicles = opts.vehicles || null;
    this.projectiles = opts.projectiles || null;
    this.onFireStarted = null;
    this.onBlast = null;

    this.fire = new FireSystem(this);
    this._q = [];
    this._processing = false;
    this._time = 0;
    this.wind = { x: 0.55, z: 0.35, angle: 0.57, speed: 0.05 };
    this.stats = { blasts: 0, byKind: {}, chain: 0, fragRays: 0, fragHits: 0, occluded: 0, indoor: 0, selfDmg: 0, fireStarted: 0, errors: 0 };
  }

  /* ══════════════════════════ 每帧更新 ══════════════════════════ */
  update(dt, time) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    this._time += dt;
    // 风向缓慢旋转（分/秒级变化，不突变）
    this.wind.angle += dt * this.wind.speed;
    this.wind.x = Math.cos(this.wind.angle); this.wind.z = Math.sin(this.wind.angle);
    // 爆炸队列（连锁爆炸延迟处理：油桶 / 载具 / 连锁手雷）
    let processed = 0;
    for (let i = 0; i < this._q.length && processed < 8; i++) {
      const s = this._q[i];
      s.delay -= dt;
      if (s.delay <= 0) { this._q.splice(i, 1); i--; processed++; this._run(s); }
    }
    this.fire.update(dt, this._time);
  }

  /* ══════════════════════════ 爆炸接口 ══════════════════════════ */
  // spec: { kind, x, y, z, radius?, damage?, def?, owner?, team?, direct?{id,part,extra}, net?, remote?, delay?, boost? }
  explode(spec) {
    if (!spec) return null;
    const kind = spec.kind || 'he';
    const P = BLAST_PRESETS[kind] || BLAST_PRESETS.he;
    const s = {
      kind, P, delay: spec.delay || 0, net: spec.net !== false, remote: !!spec.remote,
      x: +spec.x || 0, y: +spec.y || 0, z: +spec.z || 0,
      radius: spec.radius != null ? +spec.radius : P.radius,
      damage: spec.damage != null ? +spec.damage : P.damage,
      def: spec.def || null, owner: spec.owner || null, team: spec.team || null,
      direct: spec.direct || null,
    };
    if ((s.delay > 0 || this._processing) && !this._forceSync) {
      if (this._processing) this.stats.chain++;
      this._q.push(s);
      return s;
    }
    this._run(s);
    return s;
  }

  // 联机远端广播的爆炸（服务器转发 t:'boom' → 这里；不再二次联网 / 不结算远程玩家伤害（由服务器裁决））
  explodeRemote(kind, x, y, z) {
    const P = BLAST_PRESETS[kind] || BLAST_PRESETS.he;
    return this.explode({ kind, x, y, z, net: false, remote: true, def: { id: kind, cn: _KIND_CN[kind] || kind } });
  }

  _run(s) {
    this._processing = true;
    try { this._detonate(s); }
    catch (e) { this.stats.errors++; try { console.warn('[hazard] blast error', e); } catch (e2) {} }
    finally { this._processing = false; }
  }

  _detonate(s) {
    const P = s.P, kind = s.kind, fx = this.effects, p = this.player;
    const px = s.x, pz = s.z, py = Math.max(0.25, s.y);
    let R = clamp(s.radius, 1.5, 30), DMG = Math.max(1, s.damage);

    // ① 环境判定：封闭室内（爆点上方 5.5m 内有顶）→ 冲击波被墙反射：半径 ×0.82、伤害 ×1.22
    let indoor = false;
    if (this.map && this.map.raycast) {
      const up = this.map.raycast({ x: px, y: py + 0.35, z: pz }, { x: 0, y: 1, z: 0 }, 5.5);
      if (up && up.t < 5.0) { indoor = true; R *= 0.82; DMG *= 1.22; this.stats.indoor++; }
    }
    // 贴地爆炸：地面反射使横向杀伤略增（+6%），离地高爆（空爆/楼顶）则略减
    if (py < 1.1) R *= 1.05;
    R = clamp(R, 1.5, 32);

    this.stats.blasts++;
    this.stats.byKind[kind] = (this.stats.byKind[kind] || 0) + 1;

    // ② 视听表现
    try {
      fx.explosion([px, py, pz], R, { kind });
      fx.decal([px, 0.012, pz], [0, 1, 0], 'scorch', R * (kind === 'c4' ? 0.62 : 0.5));
    } catch (e) {}
    try { this.sfx.spatial('explosion', px, py, pz, { vol: P.sfxVol, maxDist: P.sfxDist, rate: kind === 'barrel' ? 0.86 : kind === 'c4' ? 0.8 : 1 }); } catch (e) {}

    // ③ 震屏（按到玩家的距离 + 遮挡衰减）
    if (p && p.alive) {
      const d0 = Math.hypot(p.pos.x - px, p.pos.y + 1.0 - py, p.pos.z - pz);
      const reach = R * 3.4 + 8;
      if (d0 < reach) {
        let f = Math.pow(1 - d0 / reach, 1.5);
        if (d0 > 1.5 && this.map && !this.map.hasLOS(px, py + 0.3, pz, p.pos.x, p.pos.y + 1.0, p.pos.z)) f *= 0.45;
        fx.shake = Math.max(fx.shake, P.shake * (0.25 + 0.75 * f));
      }
    }

    // ④ 物理冲击 + 碎屑（先把能炸飞的箱子/油桶/布娃娃推飞，油桶会在 applyExplosion 里被引爆 → 进入连锁队列）
    try {
      if (this.physics) {
        this.physics.applyExplosion(px, py, pz, R * P.impMul, P.power);
        const dm = Math.round(P.debris[0] * (indoor ? 1.15 : 1)), dw = Math.round(P.debris[1] * (indoor ? 1.15 : 1));
        if (dm > 0) this.physics.spawnDebris(px, Math.max(0.3, py), pz, dm, 0x51565c, P.debrisPow, 'metal');
        if (dw > 0) this.physics.spawnDebris(px, Math.max(0.3, py), pz, dw, 0x8a6e4a, P.debrisPow * 0.88, 'wood');
        if (kind === 'c4' || kind === 'rocket' || kind === 'vehicle') this.physics.spawnDebris(px, Math.max(0.3, py), pz, 10, 0xa8a49a, P.debrisPow * 0.8, 'concrete');
      }
    } catch (e) {}

    // ⑤ 可破坏场景（墙体/掩体/玻璃）：隔墙减伤由 destruct.damageArea 的遮挡判定处理
    try { if (this.destruct) this.destruct.damageArea(px, py, pz, R * P.destrMul, P.destrDmg, { src: 'explosion', occlude: true }); } catch (e) {}

    // ⑥ 载具范围伤害（自己的车辆爆炸由 vehdmg._destroy 调用时是已死状态，不会自伤；其余车可能被连锁引爆）
    if (!s.remote) {
      try { if (this.vehdmg && this.vehdmg.areaDamage) this.vehdmg.areaDamage(px, py, pz, R * P.vehMul, DMG * P.vehDmgMul, false); } catch (e) {}
    }

    // ⑦ 直击补伤（火箭弹 / 榴弹直接命中人物：无视遮挡，额外伤害）
    if (s.direct && s.direct.id && !s.remote) {
      const r = this.remote && this.remote.players && this.remote.players.get(s.direct.id);
      if (r && r.alive && s.direct.extra > 0) {
        this._hitRemote(r, s.direct.extra, s.direct.part || 'body', s, { ap: 1.0, noKillFeed: false, dir: null });
      }
    }

    // ⑧ 对远程玩家 / NPC / 警员：遮挡判定 + 衰减 + 状态
    if (!s.remote) {
      try { this._damageTargets(s, P, px, py, pz, R, DMG, indoor); } catch (e) {}
      try { this._fragments(s, P, px, py, pz, R, indoor); } catch (e) {}
    }

    // ⑨ 玩家自身：气浪 + 自伤（单机）+ 状态；远端爆炸（联机）只吃气浪击退，伤害由服务器裁决
    if (!s.remote) {
      try { this._damageSelf(s, P, px, py, pz, R, DMG, indoor); } catch (e) {}
    } else if (p && p.alive) {
      try { p.applyBlast(px, py, pz, R * P.push, P.power * 0.92); } catch (e) {}
    }

    // ⑩ 引燃：连锁引爆附近地面手雷
    if (!s.remote && p && p.grenades) {
      const R2 = R * 0.72;
      for (const gr of p.grenades) {
        if (!gr || !gr.pos) continue;
        if (Math.hypot(gr.pos.x - px, gr.pos.z - pz) <= R2 && gr.fuse > 0.16) { gr.fuse = Math.min(gr.fuse, 0.16); this.stats.chain++; }
      }
    }
    // ⑪ 起火（火区 / 小火）
    const fo = { source: kind, owner: s.owner, team: s.team, def: s.def, net: !s.remote };
    if (P.fire === 'zone') {
      try { this.fire.start(px, pz, { radius: P.fireRadius || Math.min(4.2, R * 0.42), duration: P.fireDur || 5.5, dps: P.fireDps || 22, spreadMul: kind === 'rocket' ? 1.12 : 1, ...fo }); } catch (e) {}
    } else if (P.fire === 'small' && Math.random() < (P.fireChance || 0.3)) {
      if (this._flammableNear(px, pz, R * 0.75)) {
        try { this.fire.start(px, pz, { radius: 2.1, duration: 4.2, dps: 15, ...fo }); } catch (e) {}
      }
    }

    // ⑫ 通缉 + 联网广播
    if (!s.remote) {
      try { if (this.police && p && p.alive) this.police.reportCrime('explosion', { x: px, z: pz }); } catch (e) {}
    }
    if (s.net && !s.remote && p && p.netSend) {
      try { p.netSend({ t: 'boom', kind: P.netKind || kind, x: px, y: py, z: pz }); } catch (e) {}
    }
    if (this.onBlast) { try { this.onBlast(kind, px, py, pz, R); } catch (e) {} }
  }

  _falloff(d, R, pow) {
    if (d >= R) return 0;
    const near = d <= R * 0.25 ? 1 : 0;   // 近场：满伤害
    if (near) return 1;
    return Math.pow(1 - d / R, pow) * 1.0;
  }

  _hitRemote(r, dmg, part, spec, opts = {}) {
    const p = this.player; if (!p || !r) return null;
    const dmgI = Math.max(1, Math.round(dmg));
    if (p.solo) {
      const res = this.remote.soloDamage(r.id, dmgI, { dir: opts.dir || null, part: part || 'body', hs: part === 'head' });
      if (res && res.killed && !opts.noKillFeed) {
        const def = spec.def || {};
        try {
          p.sfx.play('kill', { vol: 0.9 });
          p.hud.notify(`击杀 +$${def.killReward || 300}`, 'kill');
          p.hud.killfeed('你', r.info.name, def.cn || _KIND_CN[spec.kind] || '爆炸', part === 'head', true);
        } catch (e) {}
      }
      return res;
    } else if (r.cop) {
      const res = this.remote.soloDamage(r.id, dmgI, { dir: opts.dir || null, part: part || 'body' });
      if (res && res.killed) { try { p.sfx.play('kill', { vol: 0.9 }); } catch (e) {} }
      return res;
    } else if (p.netSend) {
      try { p.netSend({ t: 'hit', target: r.id, dmg: dmgI, part: part || 'body', ap: opts.ap != null ? opts.ap : 0.85, weapon: (spec.def && spec.def.id) || spec.kind }); } catch (e) {}
    }
    return null;
  }

  _damageTargets(spec, P, px, py, pz, R, DMG, indoor) {
    const targets = [];
    this.remote.forEach((r) => {
      if (!r.alive) return;
      if (r.inVehicle) { r.veh_hit = true; return; }   // 车内乘员：由载具“车内乘员被炸死”逻辑处理
      const cy = r.y + 0.9;
      const d = Math.hypot(r.x - px, cy - py, r.z - pz);
      if (d > R) return;
      const los = d < 0.9 || this.map.hasLOS(px, py + 0.25, pz, r.x, cy, r.z);
      let f = this._falloff(d, R, P.falloff);
      if (!los) f *= P.coverMul;
      targets.push({ r, d, f, los });
    });
    for (const t of targets) {
      const { r, d, f, los } = t;
      const dmg = Math.max(1, Math.round(DMG * f));
      this._hitRemote(r, dmg, 'body', spec, { ap: P.ap });
      if (!los) { this.stats.occluded++; continue; }
      if (d < R * 0.62) this.remote.applyStatus(r.id, 'concuss', 2.4 + 3.6 * (1 - d / (R * 0.62)));
      if (d < R * 0.36) this.remote.applyStatus(r.id, 'knockdown', 1.4 + 1.2 * (1 - d / (R * 0.36)));
      if (d < R * 0.45 && py > 0.3) this.remote.applyStatus(r.id, 'burn', 3.2 + 1.3 * (1 - d / (R * 0.45)));
    }
  }

  _damageSelf(spec, P, px, py, pz, R, DMG, indoor) {
    const p = this.player; if (!p || !p.alive) return;
    const cx = p.pos.x, cy = p.pos.y + 0.9, cz = p.pos.z;
    const d = Math.hypot(cx - px, cy - py, cz - pz);
    if (d > R * 1.3) return;
    // 气浪击退（applyBlast 自带遮挡 ×0.3）
    try { p.applyBlast(px, py, pz, R * P.push, P.power * 0.92); } catch (e) {}
    if (d > R) return;
    const los = d < 0.9 || this.map.hasLOS(px, py + 0.25, pz, cx, cy, cz);
    let f = this._falloff(d, R, P.falloff); if (!los) f *= P.coverMul;
    const dmg = Math.round(DMG * f * 0.85);
    if (dmg > 0 && (p.solo || !p.netSend)) {
      this.stats.selfDmg += dmg;
      try {
        p.onHurt({ dmg, hp: Math.max(0, p.hp - dmg), armor: p.armor, helmet: p.helmet, x: px, z: pz, part: 'body', fromName: _KIND_CN[spec.kind] || '爆炸', weapon: (spec.def && spec.def.id) || spec.kind, hs: false });
      } catch (e) {}
    }
    if (!los || !p.alive) return;
    if (d < R * 0.62) p.addStatus('concuss', 2.6 + 4.2 * (1 - d / (R * 0.62)));
    if (d < R * 0.36) { p.addStatus('knockdown', 1.4 + 1.3 * (1 - d / (R * 0.36))); try { if (p.hud && p.hud.flashPulse) p.hud.flashPulse(0.35); } catch (e) {} }
    if (d < R * 0.45 && py > 0.3) p.addStatus('burn', 3.2);
  }

  /* ───────────── 破片刻束：真实射线飞散，可越过掩体边缘打中目标 / 引燃 / 打碎 ───────────── */
  _fragments(spec, P, px, py, pz, R, indoor) {
    const n = P.frags | 0; if (!n) return;
    const maxD = R * (indoor ? 1.35 : 1.7);
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = rr * Math.cos(a), dy = Math.abs(u) * 0.75 + 0.10, dz = rr * Math.sin(a);
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const ox = px + dx * 0.3, oy = py + dy * 0.3, oz = pz + dz * 0.3;
      this.stats.fragRays++;
      const mh = this.map.raycast({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, maxD);
      const maxT = mh ? mh.t : maxD;
      const dh = this.physics ? this.physics.raycastDynamic(ox, oy, oz, dx, dy, dz, maxT, null) : null;
      const dynFirst = dh && (!mh || dh.t < mh.t);
      const rmax = dynFirst ? dh.t : (mh ? mh.t : maxD);
      const ph = this.remote ? this.remote.raycast(ox, oy, oz, dx, dy, dz, rmax) : null;
      if (ph) {
        const r = ph.remote; if (!r || !r.alive) continue;
        const fall = Math.max(0.35, 1 - ph.t / (maxD * 1.3));
        const dmg = Math.max(1, Math.round(P.fragDmg * fall));
        this._hitRemote(r, dmg, ph.part, spec, { frag: true, dir: { x: dx, y: dy, z: dz }, ap: 0.75 });
        hits++;
        try { this.effects.bloodSpray(ph.point, { x: dx, y: dy, z: dz }, { part: ph.part, hs: ph.part === 'head', heavy: false }); } catch (e) {}
        continue;
      }
      if (dynFirst) {
        const hp = [ox + dx * dh.t, oy + dy * dh.t, oz + dz * dh.t];
        const nrm = dh.normal || [0, 1, 0];
        const owner = dh.owner || {};
        if (owner.kind === 'prop' && owner.ref && !owner.ref.broken) {
          this.physics.damageProp(owner.ref, P.fragDmg, { x: dx, z: dz });
          try { this.effects._sparks(hp, nrm, 3, 0xffd080, 3.2); } catch (e) {}
        } else if (owner.kind === 'vehicle' && owner.ref && this.vehdmg && !spec.remote) {
          try { this.vehdmg.bulletHit(owner.ref, hp, { x: dx, y: dy, z: dz }, { damage: P.fragDmg, pen: 0.6, type: 'frag' }, dh.t); } catch (e) {}
        }
        continue;
      }
      if (mh) {
        const hp = mh.point, nrm = mh.normal || [0, 1, 0];
        if (mh.box && mh.box.destr && this.destruct && !mh.box.destr.destroyed) {
          try { this.destruct.damage(mh.box.destr, P.fragDmg * 1.4, { src: 'frag', point: hp, normal: nrm, silentNet: spec.remote }); } catch (e) {}
        }
        if (i < 12) {
          try {
            const fDecal = this.effects.impact(hp, nrm, mh.mat);
            if (fDecal && mh.box && mh.box.destr) {
              if (mh.box.destr.destroyed) fDecal.visible = false;   // v4.44：破片已经把墙打碎就不再留弹孔
              else fDecal.userData.decalOwner = mh.box.destr;
            }
          } catch (e) {}
        }
      }
    }
    this.stats.fragHits += hits;
  }

  _flammableNear(x, z, r) {
    const r2 = r * r;
    if (this.physics && this.physics.props) {
      for (const pr of this.physics.props) {
        if (pr.broken) continue;
        if (pr.mat !== 'wood' && pr.kind !== 'barrel') continue;
        const t = pr.rb.translation();
        if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < (r + 1.0) * (r + 1.0)) return true;
      }
    }
    if (this.vehicles && this.vehicles.vehicles) {
      for (const v of this.vehicles.vehicles) {
        if (v.boat) continue;
        const t = v.rb.translation();
        if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < (r + 2.2) * (r + 2.2)) return true;
      }
    }
    if (this.destruct) {
      for (const p of this.destruct.pieces.values()) {
        if (p.destroyed || p.mat !== 'wood') continue;
        const b = p.box, cx = clamp(x, b.minX, b.maxX), cz = clamp(z, b.minZ, b.maxZ);
        if ((cx - x) * (cx - x) + (cz - z) * (cz - z) < (r + 0.8) * (r + 0.8)) return true;
      }
    }
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 *  FireSystem —— 动态火场（火格 / 燃料 / 风 / 蔓延 / 燃料实体 / 灭火）
 * ═══════════════════════════════════════════════════════════════════════════ */
class FireSystem {
  constructor(hz) {
    this.hz = hz;
    this.zones = [];
    this._id = 0;
    this.stats = { started: 0, cellsIgnited: 0, spread: 0, extinguished: 0, propsBurned: 0, barrelsHeated: 0, vehiclesIgnited: 0, piecesBurned: 0 };
    this.smokeT = 0;
  }

  count() { return this.zones.length; }
  cells() { let n = 0; for (const z of this.zones) n += z.cells.size; return n; }
  debug() { return this.zones.map((z) => ({ id: z.id, x: +z.x.toFixed(1), z: +z.z.toFixed(1), r: +z.r.toFixed(2), cells: z.cells.size, remain: +Math.max(0, z.remain).toFixed(1), source: z.source, dps: z.dps })); }

  /* 起火的局部材质：决定该格蔓延倍率与燃料量 */
  _matAt(x, z) {
    const hz = this.hz;
    // 木箱 / 油桶
    if (hz.physics && hz.physics.props) {
      for (const pr of hz.physics.props) {
        if (pr.broken) continue;
        let t; try { t = pr.rb.translation(); } catch (e) { continue; }
        const dx = t.x - x, dz = t.z - z;
        if (Math.abs(dx) < 1.05 && Math.abs(dz) < 1.05) {
          if (pr.kind === 'barrel') return 'barrel';
          if (pr.mat === 'wood' || pr.kind === 'crate' || pr.kind === 'tall') return 'crate';
        }
      }
    }
    // 载具（油箱）
    if (hz.vehicles && hz.vehicles.vehicles) {
      for (const v of hz.vehicles.vehicles) {
        if (v.boat) continue;
        let t; try { t = v.rb.translation(); } catch (e) { continue; }
        if (Math.abs(t.x - x) < 1.35 && Math.abs(t.z - z) < 1.35) return 'vehicle';
      }
    }
    // 木质可破坏件（木围挡 / 木掩体）
    if (hz.destruct) {
      for (const p of hz.destruct.pieces.values()) {
        if (p.destroyed || p.mat !== 'wood') continue;
        const b = p.box;
        if (x >= b.minX - 0.6 && x <= b.maxX + 0.6 && z >= b.minZ - 0.6 && z <= b.maxZ + 0.6) return 'wood';
      }
    }
    // 室内（头顶有天花）蔓延慢、燃料少
    if (hz.map && hz.map.raycast) {
      const up = hz.map.raycast({ x, y: 0.5, z }, { x: 0, y: 1, z: 0 }, 4.5);
      if (up && up.t < 4.2) return 'indoor';
    }
    return 'default';
  }

  _makeCell(zone, ix, iz, matKey) {
    const key = ix + ',' + iz;
    if (zone.cells.has(key)) return null;
    const M = FIRE_MATS[matKey] || FIRE_MATS.default;
    const cell = {
      ix, iz, x: ix * CELL_SIZE + CELL_SIZE * 0.5, z: iz * CELL_SIZE + CELL_SIZE * 0.5,
      mat: matKey, fuel: M.fuel * (0.82 + Math.random() * 0.36), maxFuel: M.fuel, heat: 0.6 + Math.random() * 0.25, age: 0, cd: 0,
    };
    zone.cells.set(key, cell);
    return cell;
  }

  /* 起火：x,z 落点；opts { radius, duration, dps, source, spreadMul, owner, team, def } */
  start(x, z, opts = {}) {
    const hz = this.hz;
    x = +x || 0; z = +z || 0;
    const radius = clamp(opts.radius != null ? +opts.radius : 3.4, 1.2, 8.5);
    const duration = clamp(opts.duration != null ? +opts.duration : 7.0, 2.0, 18.0);
    const dps = Math.max(4, +(opts.dps != null ? opts.dps : 22));
    const r0 = clamp(radius * 0.5, 1.0, 2.0);
    const maxR = clamp(radius * 1.18, r0 + 0.6, radius * 1.3 + 0.5);

    // 火场上限：太旧的小火场先掐掉
    if (this.zones.length >= MAX_ZONES) {
      let old = null;
      for (const zn of this.zones) if (!old || zn.remain < old.remain) old = zn;
      if (old) this.endZone(old, true);
    }

    let fxEntry = null, fx = hz.effects;
    if (fx && fx.fireArea) {
      try {
        fx.fireArea([x, 0, z], r0, duration);
        fxEntry = fx.fires && fx.fires.length ? fx.fires[fx.fires.length - 1] : null;
      } catch (e) { fxEntry = null; }
    }
    const zone = {
      id: ++this._id, x, z, r0, r: r0, maxR, remain: duration, maxDur: duration, duration, dps,
      source: opts.source || 'molotov', owner: opts.owner || null, team: opts.team || null, def: opts.def || null,
      spreadMul: opts.spreadMul != null ? opts.spreadMul : 1,
      net: opts.net !== false,
      cells: new Map(), fx: fxEntry, spreadT: 0.12, tickT: 0.1, dead: false, age: 0, smokeT: Math.random() * 0.2,
    };
    // 初始火核：以落点为中心的圆形火格
    const ci = Math.floor(x / CELL_SIZE), cj = Math.floor(z / CELL_SIZE);
    const span = Math.ceil(r0 / CELL_SIZE) + 1;
    for (let ix = ci - span; ix <= ci + span; ix++) for (let iz = cj - span; iz <= cj + span; iz++) {
      const cx = ix * CELL_SIZE + CELL_SIZE * 0.5, cz = iz * CELL_SIZE + CELL_SIZE * 0.5;
      if (Math.hypot(cx - x, cz - z) > r0) continue;
      const mk = this._matAt(cx, cz);
      this._makeCell(zone, ix, iz, mk);
      this.stats.cellsIgnited++;
    }
    if (!zone.cells.size) this._makeCell(zone, ci, cj, 'default');
    if (fxEntry) { fxEntry.radius = r0; fxEntry.life = duration; fxEntry.max = duration; fxEntry._hazard = true; }
    this.zones.push(zone);
    this.stats.started++;
    hz.stats.fireStarted++;
    if (hz.onFireStarted) { try { hz.onFireStarted(zone); } catch (e) {} }
    return zone;
  }

  /* 灭火：压制 (x,z) 半径内的火格（冰霜弹 / 消防） */
  extinguish(x, z, radius) {
    let n = 0;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i];
      if (Math.hypot(zn.x - x, zn.z - z) > radius + zn.maxR) continue;
      for (const [k, c] of zn.cells) {
        if (Math.hypot(c.x - x, c.z - z) <= radius) { zn.cells.delete(k); n++; }
      }
      if (!zn.cells.size) { this.endZone(zn, false); this.stats.extinguished++; }
      else this._recomputeR(zn);
    }
    return n;
  }

  endZone(zone, instant) {
    if (!zone || zone.dead) return;
    zone.dead = true;
    zone.cells.clear();
    if (zone.fx) { zone.fx.life = 0.02; zone.fx._hazard = false; }
    const i = this.zones.indexOf(zone);
    if (i >= 0) this.zones.splice(i, 1);
  }

  _recomputeR(zone) {
    let r = 0.8;
    for (const c of zone.cells.values()) { const d = Math.hypot(c.x - zone.x, c.z - zone.z) + 0.55; if (d > r) r = d; }
    zone.r = clamp(r, 0.8, zone.maxR);
  }

  _spread(zone) {
    const hz = this.hz;
    const list = [...zone.cells.values()];
    const wdx = hz.wind.x, wdz = hz.wind.z;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const c of list) {
      if (c.fuel < 0.22 || c.heat < 0.4) continue;
      if (c.cd > 0) { c.cd -= 0.32; continue; }
      c.cd = 0.06 + Math.random() * 0.12;
      // 每次挑 2 个邻格尝试引燃
      for (let k = 0; k < 2; k++) {
        if (this.cells() >= MAX_CELLS) return;
        const d = dirs[(Math.random() * 8) | 0];
        const nx = c.ix + d[0], nz = c.iz + d[1];
        const key = nx + ',' + nz;
        if (zone.cells.has(key)) continue;
        const wx = nx * CELL_SIZE + CELL_SIZE * 0.5, wz = nz * CELL_SIZE + CELL_SIZE * 0.5;
        if (Math.hypot(wx - zone.x, wz - zone.z) > zone.maxR) continue;
        const mk = this._matAt(wx, wz);
        const M = FIRE_MATS[mk] || FIRE_MATS.default;
        // 风向：下风方向更易蔓延（1.55×），逆风 0.55×
        const dl = Math.hypot(d[0], d[1]) || 1;
        const wd = (d[0] / dl) * wdx + (d[1] / dl) * wdz;
        const windMul = 1 + wd * 0.55;
        const p = clamp(0.34 * M.spread * windMul * zone.spreadMul, 0.03, 0.92);
        if (Math.random() < p) {
          this._makeCell(zone, nx, nz, mk);
          this.stats.spread++; this.stats.cellsIgnited++;
        }
      }
    }
  }

  _burnTick(zone, dt, time) {
    const hz = this.hz, p = hz.player;
    const px = zone.x, pz = zone.z;
    const rr = zone.r + 0.25;
    // ① 远程玩家 / NPC / 警员：着火 + 持续伤害
    if (hz.remote) {
      const victims = [];
      hz.remote.forEach((r) => {
        if (!r.alive || r.inVehicle) return;
        const d = Math.hypot(r.x - px, r.z - pz);
        if (d <= rr && r.y < 2.0) victims.push({ r, d });
      });
      for (const { r, d } of victims) {
        hz.remote.applyStatus(r.id, 'burn', 2.4);
        const fall = clamp(1 - 0.35 * (d / rr), 0.5, 1);
        const dmg = Math.max(1, Math.round(zone.dps * dt * fall));
        if (p.solo) {
          const res = hz.remote.soloDamage(r.id, dmg, { dot: true, quietPain: true });
          if (res && res.killed) {
            try {
              p.sfx.play('kill', { vol: 0.9 });
              p.hud.notify(`击杀 +$${(zone.def && zone.def.killReward) || 300}`, 'kill');
              p.hud.killfeed('你', r.info.name, (zone.def && zone.def.cn) || '火焰', false, true);
            } catch (e) {}
          }
        } else if (r.cop) {
          hz.remote.soloDamage(r.id, dmg, { dot: true, quietPain: true });
        } else if (p.netSend) {
          try { p.netSend({ t: 'hit', target: r.id, dmg, part: 'body', ap: 1.0, weapon: (zone.def && zone.def.id) || 'molotov' }); } catch (e) {}
        }
      }
    }
    // ② 可燃道具：木箱烧毁 / 油桶受热殉爆
    if (hz.physics && hz.physics.props) {
      for (const pr of [...hz.physics.props]) {
        if (pr.broken) continue;
        let t; try { t = pr.rb.translation(); } catch (e) { continue; }
        if (Math.hypot(t.x - px, t.z - pz) > zone.r + 0.7) continue;
        if (pr.kind === 'barrel') {
          pr.heat = (pr.heat || 0) + dt;
          this.stats.barrelsHeated = Math.max(this.stats.barrelsHeated, 0) + 0;
          const heatMax = 2.3;
          if (pr.heat >= heatMax && !pr._exploding) {
            pr._exploding = true; pr._exploded = true;
            const bx = t.x, by = Math.max(0.35, t.y + 0.2), bz = t.z;
            try { hz.physics.damageProp(pr, 9999, null); } catch (e) {}
            hz.explode({ kind: 'barrel', x: bx, y: by, z: bz, delay: 0.05, owner: zone.owner || null, team: zone.team || null, net: zone.net !== false });
          } else if (Math.random() < 0.25) {
            try { hz.effects.embers([t.x, t.y + 0.5, t.z], 2, 0xffa040, 0.7); } catch (e) {}
          }
        } else if (pr.mat === 'wood') {
          pr._burning = true;
          try { hz.physics.damageProp(pr, 46 * dt, null); } catch (e) {}
          if (Math.random() < 0.3) { try { hz.effects.embers([t.x, t.y + 0.6, t.z], 2, 0xff8a30, 0.75); } catch (e) {} }
        }
      }
    }
    // ③ 载具：车漆/轮胎燃烧 → 耐久而损 → 起火 → 爆炸连锁
    if (hz.vehicles && hz.vehicles.vehicles && hz.vehdmg) {
      for (const v of hz.vehicles.vehicles) {
        const d = v.dmg; if (!d || d.dead) continue;
        if (hz.vehdmg.vehicles && hz.vehdmg.vehicles._isRemote && hz.vehdmg.vehicles._isRemote(v)) continue;
        let t; try { t = v.rb.translation(); } catch (e) { continue; }
        if (Math.hypot(t.x - px, t.z - pz) > zone.r + v.hz * 0.6 + 0.3) continue;
        try { hz.vehdmg._hurt(v, zone.dps * 0.9 * dt, { type: 'fire' }); } catch (e) {}
        if (!d.burning && Math.random() < 0.2) { try { hz.effects.embers([t.x, t.y + 0.5, t.z], 2, 0xffa040, 0.7); } catch (e) {} }
      }
    }
    // ④ 木质可破坏件（木围挡 / 木掩体）：持续烧血
    if (hz.destruct) {
      for (const pc of hz.destruct.pieces.values()) {
        if (pc.destroyed || pc.tb) continue;
        if (pc.mat !== 'wood') continue;
        const b = pc.box;
        const cx = clamp(px, b.minX, b.maxX), cz = clamp(pz, b.minZ, b.maxZ);
        if (Math.hypot(cx - px, cz - pz) > zone.r) continue;
        try { hz.destruct.damage(pc, 52 * dt, { src: 'fire', silentNet: zone.source && zone.net === false }); } catch (e) {}
        if (Math.random() < 0.35) { try { hz.effects.embers([cx, (b.minY + b.maxY) * 0.5, cz], 2, 0xff8a30, 0.65); } catch (e) {} }
      }
    }
  }

  update(dt, time) {
    const hz = this.hz;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zone = this.zones[i];
      if (zone.dead) { this.zones.splice(i, 1); continue; }
      zone.age += dt;
      zone.remain -= dt;
      // 火格燃料消耗
      for (const [k, c] of zone.cells) {
        c.age += dt;
        c.heat = Math.min(1, c.heat + dt * 1.4);
        c.fuel -= dt * (0.30 + 0.26 * c.heat);   // 每格燃料 ~4~11 秒：普通街面约 7.5s，木箱/油桶约 10s+
        if (c.fuel <= 0) zone.cells.delete(k);
      }
      // 火尽 / 到时间
      if (!zone.cells.size || zone.remain <= 0) {
        // 自然熄灭：留下地面焦痕
        if (zone.cells.size === 0 && zone.age > 0.6 && hz.effects) { try { hz.effects.decal([zone.x, 0.014, zone.z], [0, 1, 0], 'scorch', zone.r * 0.85); } catch (e) {} }
        this.endZone(zone, false);
        continue;
      }
      // 蔓延
      zone.spreadT -= dt;
      while (zone.spreadT <= 0) { zone.spreadT += 0.32; this._spread(zone); }
      this._recomputeR(zone);
      // 燃料实体结算
      zone.tickT -= dt;
      while (zone.tickT <= 0) { zone.tickT += 0.3; this._burnTick(zone, 0.3, time); }
      // 烟柱（世界烟团，小概率）
      zone.smokeT -= dt;
      if (zone.smokeT <= 0 && zone.age < zone.maxDur - 0.4) {
        zone.smokeT = 0.22 + Math.random() * 0.2;
        try {
          const a = Math.random() * 6.28, r = Math.random() * zone.r * 0.6;
          hz.effects._puff([zone.x + Math.cos(a) * r, 1.1 + Math.random() * 0.5, zone.z + Math.sin(a) * r], [hz.wind.x * 0.35, 0.9, hz.wind.z * 0.35], 0x35322e, 1, 0.75 + Math.random() * 0.4, 0.3);
          if (Math.random() < 0.5) hz.effects.embers([zone.x + Math.cos(a) * r, 0.5, zone.z + Math.sin(a) * r], 2, Math.random() < 0.5 ? 0xff8a30 : 0xffc060, 0.85);
        } catch (e) {}
      }
      // 同步到 effects.fires 记录（小地图 / 状态判定共用；effects.update 负责动画与销毁）
      const f = zone.fx;
      if (f) {
        f.pos[0] = zone.x; f.pos[2] = zone.z;
        f.radius = zone.r;
        f.life = Math.max(0.03, Math.min(zone.remain, zone.maxDur));
        f.max = zone.maxDur;
        const k = clamp(zone.r / zone.r0, 0.4, 2.4);
        if (f.group) f.group.scale.set(k, 1, k);
        if (f.light) f.light.distance = zone.r * 4.2;
      }
    }
  }

  clear() { for (const z of [...this.zones]) this.endZone(z, true); }
}
