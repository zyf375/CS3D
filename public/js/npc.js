// v1.7：NPC 系统 —— 办公室职员（坐姿打字 / 站立前台、访客）+ 街头行人（绕街区人行道步行）
// v4.32：街头职业 NPC（streetfolk.js：摊主 / 乞丐 / 艺人 / 擦鞋匠 / 算命 / 画师 / 协管 / 摄影 / 外卖 / 遛狗人…）
//        新姿态 kind：stall 守摊 / ground 坐地乞讨 / stool 矮凳坐姿 / perform 弹唱 / warden 指挥 / photo 举相机
// 复用 remote.js 的 buildCharacter('civilianN') 便装风格；位置 / 姿态由本系统驱动，remote.update 负责落位与摆腿
import * as THREE from 'three';
import { roleUniform, npcStyleFor, roleCat } from './shop_theme.js';   // v4.1：按身份给制服色（商场导购/收银/保安/厨师…）
const _v3 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _qFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);   // v4.13：人物面向车头（车体局部 +Z）
const ROAD_C = [-60, -30, 0, 30, 60];
const ROAD_HW = 4;
const BLOCK_INSET = 2.2;           // 人行道距离街区边缘的内缩（避开楼体）
const WALKER_NAMES = ['路人', '行人', '上班族', '快递小哥', '游客', '居民', '学生', '外卖骑手'];
const OUTER_NAMES = ['工人', '工程师', '士兵', '水手', '货车司机', '渔民', '捡破烂的', '游客'];
// v2.2：不同区域的 NPC 身份（尸体搜刮时按身份给不同掉落）
const REGION_ROLE = { space: '航天工程师', mil: '基地士兵', port: '港口工人', town: '城镇居民', farm: '农场主', power: '变电值守员', ruin: '拾荒者', inner: '',
  // v2.5 地下：mall 地下商业街 / subway 地铁 / sewer 下水道 / lab 黑箱研究所 / relic 远古遗迹
  mall: '路人', subway: '地铁职员', sewer: '下水道工人', lab: '研究员', relic: '守墓人',
  // v2.7 外环新城区
  airport: '机场地勤', cbd: '金融白领', bay: '游客', sport: '运动员',
  wind: '风电场运维', marina: '渔民', wetland: '护林员', quarry: '采石工' };

export class NpcSystem {
  constructor(remote, player, police, hud, sfx, map) {
    this.remote = remote; this.player = player; this.police = police; this.hud = hud; this.sfx = sfx; this.map = map;
    this.npcs = []; this.seq = 0; this.t = 0;
    this.enabled = true;
    this.items = null;   // v2.2：击杀 NPC → items.addCorpse(r) 生成可搜刮尸体（main.js 注入）
    // v4.13：交易 + 上车
    this.vehicles = null;    // main.js 注入 VehicleManager
    this.trade = null;       // main.js 注入 TradeSystem
    this.nearNpc = null; this.nearDist = 99;
    this._hailT = 0;
    this.folk = null;      // v4.32：streetfolk.js（main.js 注入）
    this.far2 = 72 * 72; this.farEvery = 3;   // v4.36：远处行人 LOD 半径平方 / 步进分频（main.applyRender 按画质覆盖）
    this.navStats = { detours: 0, skips: 0, relocs: 0, yields: 0, sep: 0, pathFixed: 0 };   // v4.49 · v4.50 加 sep(互避)/pathFixed(坏路点修正)：NPC 绕障 / 脱困 / 让路 统计（测试与调试）
  }

  /* v4.50：行走路线净化 —— 路点在碰撞盒里（墙 / 摊位 / 花坛）时挪到 2m 内最近的空闲点；全堵则剔除；去重相邻点 */
  _cleanPath(path, y = 0) {
    if (!path || !path.length) return path;
    const out = [];
    for (const pt of path) {
      let x = pt[0], z = pt[1];
      if (out.length && Math.hypot(x - out[out.length - 1][0], z - out[out.length - 1][1]) < 0.5) continue;
      if (this.map && this.map.collideXZ) {
        const q = { x, y, z }; this.map.collideXZ(q, 0.45, 1.75, 0.42);
        if (Math.hypot(q.x - x, q.z - z) > 0.05) {
          let best = null, bd = 9;
          for (let a = 0; a < 16; a++) {
            const ang = a / 16 * Math.PI * 2, cx = Math.cos(ang), cz = Math.sin(ang);
            for (const rr of [0.6, 1.0, 1.5, 2.0, 2.6]) {
              if (rr >= bd) continue;
              const t = { x: x + cx * rr, y, z: z + cz * rr }, tx = t.x, tz = t.z;
              this.map.collideXZ(t, 0.45, 1.75, 0.42);
              if (Math.hypot(t.x - tx, t.z - tz) < 0.03) { bd = rr; best = [t.x, t.z]; }
            }
          }
          if (best) { x = best[0]; z = best[1]; if (this.navStats) this.navStats.pathFixed++; } else { if (this.navStats) this.navStats.pathFixed++; continue; }
        }
      }
      out.push([x, z]);
    }
    return out.length >= 2 ? out : path;
  }

  /* 清掉旧 NPC，按地图点位（map.npcSpots）+ 街头路线重新生成 */
  init() {
    if (this.social) this.social.reset();   // v4.52：重开/切图时结束所有旧对话并回收气泡
    for (const n of this.npcs) this.remote.remove(n.id);
    this.npcs = []; this.seq = 0;
    const spots = this.map.npcSpots || [];
    for (const sp of spots) {
      const id = 'npc' + (++this.seq);
      // v2.5：地下 / 新增点位可直接指定身份（roleName：研究员 / 守墓人 / 地铁职员 / 地下拳手 / 下水道工人 …）
      const role = sp.roleName || (sp.role === 'reception' ? '前台接待' : (sp.kind === 'sit' ? '办公职员' : (sp.role === 'staff' ? '安保人员' : (REGION_ROLE[sp.region] || '访客'))));
      const styleIdx = (this.seq * 3 + 1) % 24;
      const y0 = (sp.y !== undefined) ? sp.y : (this.map.floorHeight ? (this.map.floorHeight(sp.x, sp.z, 0.25, 0.3) || 0) : 0);   // 室内地面 0.15 / 室外 0
      let styleStr = sp.style || null;
      if (!styleStr) { const uni = roleUniform(role); if (uni) { let h2 = 2166136261; for (let i = 0; i < (role + id).length; i++) { h2 ^= (role + id).charCodeAt(i); h2 = Math.imul(h2, 16777619); } styleStr = npcStyleFor((h2 >>> 0) % 24, uni, role); } }
      const r = this._add(id, role, sp.x, y0, sp.z, sp.yaw || 0, styleIdx, styleStr);   // v4.1：每店专属造型/制服色
      const n = { id, r, kind: sp.kind === 'sit' ? 'sit' : 'stand', x: sp.x, z: sp.z, y: y0, yaw: sp.yaw || 0, home: [sp.x, sp.z, sp.yaw || 0], phase: Math.random() * 6.28, desk: sp.desk || null, respawnT: 0, region: sp.region || 'inner', role };
      r.npcData = n;
      this.npcs.push(n);
    }
    // 街头行人：绕 12 个街区的内圈（人行道）顺时针步行，偶尔停步张望
    const blocks = [[1, 1], [2, 1], [1, 2], [2, 2], [0, 2], [2, 0], [3, 1], [1, 3], [3, 3], [0, 1], [2, 3], [3, 2]];
    for (const [c, row] of blocks) {
      const x0 = ROAD_C[c] + ROAD_HW + BLOCK_INSET, x1 = ROAD_C[c + 1] - ROAD_HW - BLOCK_INSET;
      const z0 = ROAD_C[row] + ROAD_HW + BLOCK_INSET, z1 = ROAD_C[row + 1] - ROAD_HW - BLOCK_INSET;
      const pts = this._cleanPath([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0);
      // v4.52：每个街区 2 名内圈行人（原先 1 名）→ 内城行人密度 ×2，街头碰头搭话 / 串门更常见
      for (let wk = 0; wk < 2; wk++) {
        const start = Math.floor(((wk * 0.5) + Math.random() * 0.5) * pts.length) % pts.length;
        const path = pts.slice(start).concat(pts.slice(0, start));
        const id = 'npc' + (++this.seq);
        const wx = path[0][0], wz = path[0][1];
        const r = this._add(id, WALKER_NAMES[this.seq % WALKER_NAMES.length], wx, 0, wz, Math.PI, (this.seq + 5) % 8);
        const n = { id, r, kind: 'walk', path, pi: 1, x: wx, z: wz, home: [wx, wz, 0], speed: 1.22 + Math.random() * 0.42, pause: Math.random() < 0.4 ? 1 + Math.random() * 2 : 0, stuck: 0, phase: Math.random() * 6.28, respawnT: 0, region: 'inner', role: '路人' };
        r.npcData = n;
        this.npcs.push(n);
      }
    }
    // v2.2：外城街头行人（districts.js 给出的 walkPaths：厂区 / 港区 / 军区 / 西城 / 高速人行道 …）
    // v2.5：walkPaths 可带 y（地下：B1 商业街 -4 / B2 地铁 -10 / B3 下水道·研究所 -16 / B4 遗迹 -22）与 roleName
    const WALK_NAMES = { subway: ['乘客', '地铁职员', '拾荒者'], mall: ['路人', '逛街的', '地下商贩'], sewer: ['下水道工人', '拾荒者'], lab: ['研究员', '保安'], relic: ['守墓人', '盗墓贼'],
      // v2.7 外环新城区行人
      airport: ['旅客', '机场地勤', '空管员', '飞行员'], cbd: ['金融白领', '银行职员', '办公职员', '路人'], bay: ['游客', '救生员', '冲浪教练', '渔民'],
      sport: ['运动员', '体育教练', '路人', '球迷'], wind: ['风电场运维', '巡检员'], marina: ['渔民', '船工', '游客'], wetland: ['护林员', '游客', '摄影师'], quarry: ['采石工', '卡车司机'] };
    for (const wp of (this.map.walkPaths || [])) {
      const pts = this._cleanPath(wp.pts, wp.y || 0); if (!pts || pts.length < 2) continue;
      const start = Math.floor(Math.random() * pts.length);
      const path = pts.slice(start).concat(pts.slice(0, start));
      const wx = path[0][0], wz = path[0][1], wy = wp.y || 0;
      const id = 'npc' + (++this.seq);
      const nm = wp.roleName || (WALK_NAMES[wp.region] ? WALK_NAMES[wp.region][this.seq % WALK_NAMES[wp.region].length] : OUTER_NAMES[this.seq % OUTER_NAMES.length]);
      const r = this._add(id, nm, wx, wy, wz, Math.PI, (this.seq + 2) % 8);
      const n = { id, r, kind: 'walk', path, pi: 1, x: wx, z: wz, y: wy, home: [wx, wz, 0], speed: 1.2 + Math.random() * 0.5, pause: Math.random() < 0.35 ? 1 + Math.random() * 2.5 : 0, stuck: 0, phase: Math.random() * 6.28, respawnT: 0, region: wp.region || 'outer', role: wp.roleName || (REGION_ROLE[wp.region] || nm) };
      r.npcData = n;
      this.npcs.push(n);
    }
    // v4.32：街头职业 NPC（摊主 / 乞丐 / 街头艺人 / 擦鞋匠 / 卖报人 / 算命先生 / 画师 / 协管员 / 摄影师 / 外卖骑手 / 遛狗人）
    if (this.folk && this.folk.spots) {
      for (const sp of this.folk.spots) {
        const id = 'npc' + (++this.seq);
        const styleIdx = sp.styleIdx != null ? sp.styleIdx : (this.seq * 5 + 3) % 24;
        const styleStr = npcStyleFor(styleIdx, sp.uni || null, sp.cat || sp.role);
        const y0 = sp.y || 0;
        const r = this._add(id, sp.role, sp.x, y0, sp.z, sp.yaw || 0, styleIdx, styleStr);
        const n = { id, r, kind: sp.kind || 'stand', x: sp.x, z: sp.z, y: y0, yaw: sp.yaw || 0, home: [sp.x, sp.z, sp.yaw || 0], phase: Math.random() * 6.28,
          desk: null, respawnT: 0, region: 'inner', role: sp.role, job: sp.job, tpl: sp.tpl || null, noRide: !!sp.noRide, reach: sp.reach || 0.8,
          lines: sp.lines || null, seatY: sp.seatY || 0.42, prop: sp.pet != null ? sp.pet : null };
        if (sp.path) { n.path = this._cleanPath(sp.path, y0); n.pi = 1; n.speed = sp.speed || 1.25; n.pause = 0; n.stuck = 0; }
        r.npcData = n;
        this.npcs.push(n);
        if (this.folk.onNpc) this.folk.onNpc(n);
      }
    }
    for (const n of this.npcs) { n.ride = null; n.board = null; n.rideCd = 0; n._nearVeh = null; n.talk = null; n.approach = null; n.solo = null; n.chatCd = 0; }   // v4.13：乘员 / 上车状态；v4.52：交谈 / 走近 / 独白状态
    this.nearNpc = null; this.nearDist = 99; this._hailT = 0;
    this.navStats = { detours: 0, skips: 0, relocs: 0, yields: 0, sep: 0, pathFixed: 0 };   // v4.49 · v4.50 含互避/坏路点统计
  }

  _add(id, name, x, y, z, yaw, styleIdx, styleStr) {
    // v4.2：补上职业分类后缀（-r chef/clerk/guard/worker…），决定服装层 / 道具 / 姿态 / 帽饰
    let ss = styleStr || npcStyleFor(styleIdx % 24, null, name);
    if (ss.indexOf('-r') < 0) { const rc = roleCat(name); if (rc) ss += '-r' + rc; }
    const r = this.remote.upsert(id, { name, team: 'CT', npc: true, npcStyle: ss });
    r.fixed = true; r.npc = true; r.cop = false; r.dummyHome = null;
    r.x = x; r.y = y; r.z = z; r.yaw = yaw; r.alive = true; r.hp = 100; r.armor = 0; r.helmet = 0; r.respawnAt = 0; r.flags = 0; r.weapon = 0;
    r.group.position.set(x, y, z); r.group.rotation.y = yaw;
    if (r.tag) r.tag.visible = false;
    if (r.gun) r.gun.visible = false;
    return r;
  }

  // 被玩家击杀（soloDamage → remote.onKilled → 这里）：摆布娃娃在 remote 里已经处理，这里安排 40 秒后原位重生
  onKilled(r) {
    const n = r.npcData; if (!n) return;
    if (n.ride) this._leaveRide(n, false);        // v4.13：车上被打死 → 脱离座位（布娃娃落在车旁）
    if (n.board) { n.board = null; n.rideCd = this.t + 10; }
    n.respawnT = this.t + 40;
    // v2.2：尸体可以搜刮（按 NPC 身份 + 所在区域生成掉落；90 秒后消失）
    if (this.items && this.items.addCorpse) this.items.addCorpse(r, n.role, n.region);
  }

  update(dt, t, playerPos) {
    if (!this.enabled) return;
    this.t = t;
    // v2.5：NPC 多了（373 个，含地下 171 个）→ 距离 LOD：远处 NPC 只做低频走路、不摆姿势（省下大量骨骼/四肢矩阵计算）
    this._lodTick = (this._lodTick || 0) + 1;
    const px = playerPos ? playerPos.x : 0, py = playerPos ? playerPos.y : 0, pz = playerPos ? playerPos.z : 0;
    const farR2 = this.far2 || 72 * 72, fe = this.farEvery || 3;   // v4.36：远处行人半径 / 步进分频随画质（CPU 档 30m · 1/5 频）
    const lodEvery = (this._lodTick % fe) === 0;
    this._softPush(dt, t, px, py, pz);   // v4.49：玩家挤到行走 NPC 身上 → NPC 让路（软碰撞，不硬挡玩家）
    for (const n of this.npcs) {
      const r = n.r;
      if (n.ride) { if (r.alive) this._rideFrame(n, dt, t); else this._leaveRide(n, false); continue; }   // v4.13：乘员跟随载具（不受距离 LOD）
      const far = ((n.x - px) * (n.x - px) + ((n.y || 0) - py) * ((n.y || 0) - py) + (n.z - pz) * (n.z - pz)) > farR2;
      if (far) {
        if (!r.alive) {
          if (n.respawnT && t >= n.respawnT) {        // 远处的尸体也要按时重生，不能等玩家走近
            n.respawnT = 0; r.alive = true; r.hp = 100; r.flags = 0;
            if (this.remote.resetBody) this.remote.resetBody(r);   // v3.9：重生恢复断肢 / 清除疼痛
            n.x = n.home[0]; n.z = n.home[1]; r.yaw = n.home[2] || 0;
            if (n.kind === 'walk') n.pi = 1;
            r.x = n.x; r.z = n.z; r.y = n.y || 0;
            r.group.visible = true; r.group.position.set(n.x, r.y, n.z);
          }
          continue;
        }
        if (!lodEvery) continue;
        if (n.kind === 'walk') this._walkNpc(n, dt * fe, t);
        continue;
      }
      if (!r.alive) {
        if (n.respawnT && t >= n.respawnT) {        // 重生：回到原位
          n.respawnT = 0; r.alive = true; r.hp = 100; r.flags = 0;
          if (this.remote.resetBody) this.remote.resetBody(r);   // v3.9：重生恢复断肢 / 清除疼痛
          n.x = n.home[0]; n.z = n.home[1]; r.yaw = n.home[2] || 0;
          if (n.kind === 'walk') n.pi = 1;
          r.x = n.x; r.z = n.z; r.y = n.y || 0;
          r.group.visible = true; r.group.position.set(n.x, r.y, n.z);
        }
        continue;
      }
      if (n.board) { this._boardMove(n, dt, t); if (n.board) this._pose(n, dt, t); continue; }   // v4.13：走向车门 → 入座
      if (n.kind === 'walk') this._walkNpc(n, dt, t);
      this._pose(n, dt, t);
    }
    this._sepNpc(dt, px, py, pz);   // v4.50：行走 NPC 互相礼让（不叠在一起）
    this._hailTick(dt, t);
    this._updateNear(playerPos);
  }

  /* ══════════════ v4.13：NPC 交易 / 上车 交互 ══════════════ */
  // 最近可交易的 NPC：街头行人（walk）或坐在停稳车里的乘客
  nearest(pos, maxD = 2.5) {
    if (!pos) return null;
    let best = null, bd = 1e9;
    for (const n of this.npcs) {
      const r = n.r; if (!r.alive || n.board) continue;
      if (n.kind !== 'walk' && !n.ride && !n.job) continue;   // v4.32：街头职业 NPC 也能交易
      const lim = maxD + (n.job ? (n.reach || 0.8) : 0);
      if (Math.abs((r.y || 0) - (pos.y || 0)) > 2.4) continue;
      if (n.ride) {
        const v = n.ride.veh; if (!v || !v.rb) continue;
        const lv = v.rb.linvel(); if (Math.hypot(lv.x, lv.z) > 1.3) continue;   // 行驶中不能隔着车窗交易
      }
      const dx = r.x - pos.x, dz = r.z - pos.z; const d2 = dx * dx + dz * dz;
      if (d2 <= lim * lim && d2 < bd) { bd = d2; best = n; }
    }
    this.nearDist = best ? Math.sqrt(bd) : 99;
    return best;
  }

  _updateNear(playerPos) {
    const p = this.player;
    if (!playerPos || !p || !p.alive || p.inVehicle) { this.nearNpc = null; this.nearDist = 99; return; }
    const nn = this.nearest(playerPos, 2.5);
    this.nearNpc = nn;
    if (nn && this.vehicles) {   // 他身边（玩家 6m 内）最近的、还有空位的载具 → 交易面板「请他上车」
      let v = null, vd = 36;
      for (const vv of this.vehicles.vehicles) {
        if (this.vehicles._isRemote(vv) || vv.heli) continue;
        if (!this.vehicles.freeSeats(vv).length) continue;
        const t = vv.rb.translation(); const d2 = (t.x - p.pos.x) ** 2 + (t.z - p.pos.z) ** 2;
        if (d2 < vd) { vd = d2; v = vv; }
      }
      nn._nearVeh = v;
    }
  }

  // 停车招呼：玩家把车停稳（<1.6 m/s）在路人 8.5m 内 → 路人主动走过来搭车
  _hailTick(dt, t) {
    const p = this.player, vs = this.vehicles;
    if (!p || !vs) return;
    const v = p.inVehicle;
    if (!v || v.heli || !v.rb) return;
    this._hailT = (this._hailT || 0) - dt; if (this._hailT > 0) return;
    this._hailT = 0.4;
    const lv = v.rb.linvel(); if (Math.hypot(lv.x, lv.z) > 1.6) return;
    if (!vs.freeSeats(v).length) return;
    const tr = v.rb.translation();
    let best = null, bd = 8.5 * 8.5;
    for (const n of this.npcs) {
      if (n.kind !== 'walk' || n.ride || n.board || n.talk || n.approach || !n.r.alive) continue;
      if (Math.abs((n.r.y || 0) - tr.y) > 2.4) continue;
      if (t < (n.rideCd || 0)) continue;
      const d2 = (n.x - tr.x) ** 2 + (n.z - tr.z) ** 2;
      if (d2 < bd) { bd = d2; best = n; }
    }
    if (best) {
      this._hailT = 1.6;
      if (this._startBoard(best, v)) {
        this.hud.notify(`👋 ${best.role || '路人'}：「捎我一段？」正朝你的车走来…`, 'info');
        this.sfx.play('pickup', { vol: 0.35 });
      }
    }
  }

  // 交易面板「请他上车」按钮
  inviteToVehicle(n) {
    const vs = this.vehicles, p = this.player;
    if (!vs || !p) return { ok: false, why: '载具系统未就绪' };
    if (!n || !n.r.alive) return { ok: false, why: '对方现在没法上车' };
    if (n.ride) return { ok: false, why: '已经在车上了' };
    if (n.noRide) return { ok: false, why: `${n.role || '他'}走不开，不能上车` };   // v4.32：摊主 / 乞丐 / 艺人等看摊走不开
    if (n.board) return { ok: false, why: '他正在往车那边走' };
    let v = p.inVehicle || null;
    if (!v) {
      let bd = 6 * 6;
      for (const vv of vs.vehicles) {
        if (vs._isRemote(vv) || vv.heli) continue;
        if (!vs.freeSeats(vv).length) continue;
        const t = vv.rb.translation(); const d2 = (t.x - p.pos.x) ** 2 + (t.z - p.pos.z) ** 2;
        if (d2 < bd) { bd = d2; v = vv; }
      }
    }
    if (!v) return { ok: false, why: '附近 6m 内没有能坐的载具（先站到车旁）' };
    if (v.heli) return { ok: false, why: '直升机座舱坐不下路人' };
    if (!vs.freeSeats(v).length) return { ok: false, why: '车已经坐满了' };
    if (!this._startBoard(n, v)) return { ok: false, why: '没找到空座位' };
    this.sfx.play('click', { vol: 0.5 });
    this.hud.notify(`👋 招呼 ${n.role || '路人'} 上车 —— 他正走向「${v.name}」`, 'kill');
    return { ok: true };
  }

  _startBoard(n, v) {
    const vs = this.vehicles; if (!vs || !v || !v.rb || n.ride || n.board) return false;
    const seat = vs.freeSeat(v); if (seat < 0) return false;
    const dp = vs.doorPoint(v, seat); if (!dp) return false;
    n.board = { veh: v, seat, tx: dp.x, tz: dp.z, t: 0 };
    n.pause = 0; n.r.flags = 8;
    return true;
  }

  // 走向车门 → 到达后入座
  _boardMove(n, dt, t) {
    const r = n.r, b = n.board, v = b.veh, vs = this.vehicles;
    if (!v || !v.rb || !r.alive) { n.board = null; if (!n.kind) n.kind = 'walk'; return; }
    const dp = vs.doorPoint(v, b.seat) || { x: b.tx, z: b.tz };
    const lv = v.rb.linvel(); const vspd = Math.hypot(lv.x, lv.z);
    let dx = dp.x - n.x, dz = dp.z - n.z; const d = Math.hypot(dx, dz);
    b.t += dt;
    if (vspd > 2.5 || b.t > 11) { n.board = null; n.rideCd = t + 6; r.flags = 0; return; }   // 车又开走了 / 太久走不到 → 放弃
    if (d < 0.8) { this._seatNow(n, v, b.seat, t, dp); return; }
    const step = Math.min(3.2 * dt, d);
    const pos = { x: n.x + dx / d * step, y: r.y, z: n.z + dz / d * step };
    if (this.map.collideXZ) this.map.collideXZ(pos, 0.34, 1.75, 0.35);
    n.x = pos.x; n.z = pos.z; r.x = pos.x; r.z = pos.z;
    const want = Math.atan2(-dx, -dz);
    let dy = want - r.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    r.yaw += dy * Math.min(1, dt * 8);
    if (this.map.floorHeight) { const fy = this.map.floorHeight(n.x, n.z, 0.3, r.y + 0.45); if (fy > -1000) { r.y = fy; n.y = fy; } }
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    r.flags = 8;
    // 卡住检测：被墙 / 路沿挡住走不动 → 已到车边就跨一步上车，否则放弃
    const moved = Math.hypot(pos.x - (b.lx === undefined ? pos.x : b.lx), pos.z - (b.lz === undefined ? pos.z : b.lz));
    b.lx = pos.x; b.lz = pos.z;
    if (moved < step * 0.35) b.stuck = (b.stuck || 0) + 1; else b.stuck = 0;
    if (b.stuck >= 6) {
      if (d < 2.8) this._seatNow(n, v, b.seat, t, dp);
      else { n.board = null; n.rideCd = t + 6; r.flags = 0; }
    }
  }

  // 入座（到达车门 / 被挡在车旁）
  _seatNow(n, v, seatIdx, t, dp) {
    const vs = this.vehicles, r = n.r;
    const seat = vs.addPassenger(v, n, seatIdx);
    if (seat < 0) { n.board = null; n.rideCd = t + 6; r.flags = 0; return; }
    n.board = null;
    n.ride = { veh: v, seat, t0: t };
    n.x = dp.x; n.z = dp.z; r.flags = 0;
    this.hud.notify(`🚗 ${n.role || '路人'} 上了「${v.name}」（${vs.passengerCount(v)}/${vs.seatCount(v)}）`, 'kill');
    this.sfx.play('pickup', { vol: 0.6 });
  }

  // 乘员每帧：贴到座位（跟随车体位姿 / 朝向车头 / 隐藏腿避免穿模）→ 坐姿
  _rideFrame(n, dt, t) {
    const r = n.r, rd = n.ride, v = rd.veh, vs = this.vehicles;
    if (!v || !v.rb || !vs) { this._leaveRide(n, false); return; }
    const L = vs._seats(v); const s = L[rd.seat] || L[0]; if (!s) { this._leaveRide(n, false); return; }
    const t0 = v.rb.translation(), q0 = v.rb.rotation();
    _v3.set(s.x, s.y, s.z).applyQuaternion(_q0.set(q0.x, q0.y, q0.z, q0.w));
    const wx = t0.x + _v3.x, wy = t0.y + _v3.y, wz = t0.z + _v3.z;
    r.x = wx; r.y = wy; r.z = wz; n.x = wx; n.y = wy; n.z = wz;
    r.group.position.set(wx, wy, wz);
    const fx = 2 * (q0.x * q0.z + q0.w * q0.y), fz = 1 - 2 * (q0.x * q0.x + q0.y * q0.y);
    r.yaw = Math.atan2(-fx, -fz);
    r.group.quaternion.set(q0.x, q0.y, q0.z, q0.w).multiply(_qFlip);
    r.legL.visible = false; r.legR.visible = false;    // 腿部在车门以下 → 隐藏（否则从车底穿出来）
    r.flags = 0;
    this._pose(n, dt, t);
  }

  _ridePose(n, dt, t) {
    const r = n.r, v = n.ride.veh;
    const lv = v.rb ? v.rb.linvel() : null; const spd = lv ? Math.hypot(lv.x, lv.z) : 0;
    const scared = spd > 13;
    r.legL.rotation.x = 1.42; r.legR.rotation.x = 1.42; r.legL.rotation.z = -0.05; r.legR.rotation.z = 0.05;
    r.arms.rotation.x = 0;
    const wob = Math.sin(t * 2.1 + n.phase) * 0.04 + (spd > 2 ? Math.sin(t * 11) * 0.02 * Math.min(1, spd / 9) : 0);
    if (scared) {   // 车速太快：双手举起抓扶手 / 撑顶棚
      r.armL.rotation.x = 2.45 + wob; r.armR.rotation.x = 2.45 - wob; r.armL.rotation.z = 0.3; r.armR.rotation.z = -0.3;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.5;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.5;
    } else {        // 正常：双手搭在腿上
      r.armL.rotation.x = 0.62 + wob; r.armR.rotation.x = 0.62 - wob; r.armL.rotation.z = 0.2; r.armR.rotation.z = -0.2;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.78;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.78;
    }
    r.torso.rotation.z = Math.sin(t * 1.3 + n.phase) * 0.03;
    r.headG.rotation.y = Math.sin(t * 0.9 + n.phase) * 0.3;   // 看窗外风景
    r.headG.rotation.x = scared ? -0.12 : (r.headG.userData.tilt || 0);
  }

  // 离开座位（dropToGround=true 时放到车门旁地面并恢复步行路线）
  _leaveRide(n, dropToGround) {
    const rd = n.ride; if (!rd) return;
    const v = rd.veh, vs = this.vehicles, r = n.r;
    if (vs && v) vs.removePassenger(v, n);
    n.ride = null; n.rideCd = (this.t || 0) + 8;
    r.legL.visible = true; r.legR.visible = true;
    if (dropToGround && v && v.rb && vs) {
      const sp = vs.doorPoint(v, rd.seat) || { x: r.x, z: r.z };
      let x = sp.x, z = sp.z;
      if (this.map.collideXZ) { const pos = { x, y: 0, z }; this.map.collideXZ(pos, 0.36, 1.75, 0.3); x = pos.x; z = pos.z; }
      let y = 0;
      if (this.map.floorHeight) { const t1 = v.rb.translation(); const fy = this.map.floorHeight(x, z, 0.35, t1.y + 1.2); if (fy > -1000) y = fy; }
      n.x = x; n.z = z; n.y = y;
      r.x = x; r.y = y; r.z = z; r.flags = 0;
      if (n.path && n.path.length) {   // 回到步行路线：找最近的路点继续走
        let bi = 0, bd = 1e9;
        for (let i = 0; i < n.path.length; i++) { const q = n.path[i]; const d2 = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d2 < bd) { bd = d2; bi = i; } }
        n.pi = bi;
      }
      r.group.position.set(x, y, z);
    }
  }
  dismount(n) {
    if (!n || !n.ride) return false;
    this._leaveRide(n, true);
    this.sfx.play('click', { vol: 0.4 });
    this.hud.notify(`${n.role || '路人'} 下了车`, '');
    return true;
  }
  // 玩家下车时把所有乘客请下车
  ejectAll(v) {
    if (!v || !v.passengers || !v.passengers.length) return;
    for (const p of v.passengers.slice()) if (p.n) this._leaveRide(p.n, true);
  }

  /* ══════════════ v4.49：玩家 ↔ NPC 软碰撞（只给阻力，不硬挡；行走 NPC 主动让路） ══════════════ */
  // 玩家侧：与 NPC 重叠越多移速越低（1 → 0.42×），永不阻挡（player.update 每帧乘到 maxSpeed 上）
  resistMul(p) {
    if (!p || !p.alive || p.inVehicle || !this.npcs || !this.npcs.length) return 1;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    let mul = 1;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i], r = n.r;
      if (!r.alive || n.ride || n.board) continue;
      if (Math.abs((r.y || 0) - py) > 1.8) continue;
      const dx = n.x - px, dz = n.z - pz; const d2 = dx * dx + dz * dz;
      if (d2 > 1.1 * 1.1) continue;
      const d = Math.sqrt(d2);
      let k = 1 - Math.min(1, Math.max(0, (d - 0.40) / 0.70));   // 0.40m 内满阻力，1.10m 外无阻力
      k = k * k * (3 - 2 * k);
      const m = 1 - 0.58 * k;                                    // 最低 0.42×
      if (m < mul) mul = m;
    }
    return mul;
  }
  // NPC 侧：玩家贴上来时，行走 NPC 被轻轻挤开 / 沿墙侧滑让路；静止职业 NPC 原地不动（玩家只受阻力，可擦身而过）
  _softPush(dt, t, px, py, pz) {
    const p = this.player; if (!p || !p.alive || p.inVehicle) return;
    const psp = p.vel ? Math.hypot(p.vel.x, p.vel.z) : 0;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.kind !== 'walk' || n.ride || n.board || n.talk || n.approach) continue;
      const r = n.r; if (!r.alive) continue;
      if (Math.abs((r.y || 0) - py) > 1.8) continue;
      let dx = n.x - px, dz = n.z - pz; const d = Math.hypot(dx, dz);
      if (d > 0.95) continue;
      if (!(n.yieldT > 0)) { n.yieldT = 0.65; this.navStats.yields++; }
      n.yieldT = Math.max(n.yieldT, 0.5);
      if (d < 1e-4) { dx = Math.cos(n.phase || 0); dz = Math.sin(n.phase || 0); } else { dx /= d; dz /= d; }
      const sp = 0.6 + Math.min(1.5, psp * 0.18);   // 玩家越快，NPC 让得越快
      const step = sp * dt;
      const pos = { x: n.x + dx * step, y: r.y, z: n.z + dz * step };
      if (this.map.collideXZ) this.map.collideXZ(pos, 0.34, 1.75, 0.42);
      let mx = pos.x - n.x, mz = pos.z - n.z;
      if (mx * mx + mz * mz < (step * 0.35) * (step * 0.35)) {   // 背后是墙 → 沿墙侧滑让开
        const sx = -dz, sz = dx;
        let bx = 0, bz = 0, bd = 0;
        for (const s of [1, -1]) {
          const q = { x: n.x + sx * s * step * 1.6, y: r.y, z: n.z + sz * s * step * 1.6 };
          if (this.map.collideXZ) this.map.collideXZ(q, 0.34, 1.75, 0.42);
          const mv = Math.hypot(q.x - n.x, q.z - n.z);
          if (mv > bd) { bd = mv; bx = q.x - n.x; bz = q.z - n.z; }
        }
        if (bd > 0.001) { mx = bx; mz = bz; }
      }
      if (mx === 0 && mz === 0) continue;
      n.x += mx; n.z += mz; r.x = n.x; r.z = n.z;
      r.group.position.x = n.x; r.group.position.z = n.z;
    }
  }

  /* v4.50：行走 NPC 之间的软分离 —— 两人挤到 0.95m 内互相侧让（玩家 45m 内才参与，空间哈希 2m 格） */
  _sepNpc(dt, px, py, pz) {
    const R2 = 45 * 45, list = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i], r = n.r;
      if (n.kind !== 'walk' || n.ride || n.board || !r.alive || n.pause > 0 || n.talk || n.approach) continue;   // v4.52：交谈 / 走近中的不参与互挤
      const dx = n.x - px, dz = n.z - pz; if (dx * dx + dz * dz > R2) continue;
      if (Math.abs((r.y || 0) - py) > 1.8) continue;
      list.push(n);
    }
    if (list.length < 2) return;
    const cells = new Map(), C = 2.0;
    for (const n of list) { const k = Math.floor(n.x / C) * 4096 + Math.floor(n.z / C); let a = cells.get(k); if (!a) { a = []; cells.set(k, a); } a.push(n); }
    const D = 0.95, D2 = D * D, map = this.map;
    for (const a of list) {
      const cx = Math.floor(a.x / C), cz = Math.floor(a.z / C);
      for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
        const arr = cells.get((cx + ix) * 4096 + (cz + iz)); if (!arr) continue;
        for (const b of arr) {
          if (b === a || (b.id < a.id)) continue;              // 每对只处理一次
          let dx = b.x - a.x, dz = b.z - a.z; const d2 = dx * dx + dz * dz;
          if (d2 >= D2) continue;
          let d = Math.sqrt(d2); if (d < 1e-3) { dx = 1; dz = 0; d = 1; } else { dx /= d; dz /= d; }
          const push = (D - d) * 0.5 * Math.min(1, dt * 14);
          for (const [m, sgn] of [[a, -1], [b, 1]]) {
            const q = { x: m.x + dx * push * sgn, y: m.r.y, z: m.z + dz * push * sgn };
            if (map.collideXZ) map.collideXZ(q, 0.34, 1.75, 0.42);
            const mx = q.x - m.x, mz = q.z - m.z;
            if (Math.abs(mx) + Math.abs(mz) > 1e-5) { m.x = q.x; m.z = q.z; m.r.x = q.x; m.r.z = q.z; m.r.group.position.x = q.x; m.r.group.position.z = q.z; }
          }
          this.navStats.sep++;
        }
      }
    }
  }

  _walkNpc(n, dt, t) {
    const r = n.r, map = this.map;
    if (n.talk) { n.vcur = 0; r.flags = 0; return; }          // v4.52：正在交谈 → 原地停下（姿态交给 _talkPose）
    if (n.approach) { this._approachMove(n, dt, t); return; }   // v4.52：正走向摊主 / 目标点搭话
    if (n.yieldT > 0) n.yieldT = Math.max(0, n.yieldT - dt);
    if (n.pause > 0) { n.pause -= dt; n.vcur = 0; r.flags = 0; r.yaw += Math.sin(t * 0.7 + n.phase) * 0.006; r.group.rotation.y = r.yaw; return; }
    const [tx, tz] = n.path[n.pi];
    let dx = tx - n.x, dz = tz - n.z; const d = Math.hypot(dx, dz);
    if (d < 0.4) {
      n.pi = (n.pi + 1) % n.path.length; n.stuck = 0; n.detour = null; n.navT = 0;
      if (Math.random() < 0.2) n.pause = 1.2 + Math.random() * 2.8;
      return;
    }
    dx /= d; dz /= d;

    /* v4.49：NPC 运动逻辑 2.0 —— ① 主动避让玩家 ② 撞墙后侧向探测绕障 ③ 长时间卡死跳过路点 / 就近脱困 */
    // ① 玩家在前方 1.7m 内：向远离玩家的一侧绕行；几乎贴上时停半步让玩家先过
    const p = this.player;
    if (p && p.alive && !p.inVehicle && Math.abs((p.pos.y || 0) - (r.y || 0)) < 1.8) {
      const pdx = p.pos.x - n.x, pdz = p.pos.z - n.z, pd = Math.hypot(pdx, pdz);
      if (pd < 1.7) {
        const ahead = pdx * dx + pdz * dz;
        if (ahead > -0.1) {
          const cross = dx * pdz - dz * pdx;          // >0 玩家在左 → 往右让
          const side = cross >= 0 ? -1 : 1;
          const k = 1 - pd / 1.7;                     // 越近让得越多
          const sx = -dz * side, sz = dx * side;
          dx = dx * (1 - 0.5 * k) + sx * (0.95 * k); dz = dz * (1 - 0.5 * k) + sz * (0.95 * k);
          const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
          if (pd < 0.6) n.pause = Math.max(n.pause, 0.12);
        }
      }
    }
    // ② 已查出的绕障方向：沿侧向滑一小段再回路线
    if (n.detour && n.detour.t > 0) {
      n.detour.t -= dt;
      dx = dx * 0.3 + n.detour.dx * 0.7; dz = dz * 0.3 + n.detour.dz * 0.7;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    }
    // v4.50：朝向平滑（拐角走弧线而不是原地急转）+ 速度平滑（起停有加速/减速，不瞬移般起步）
    const kDir = Math.min(1, dt * 6.5);
    if (n.smx === undefined) { n.smx = dx; n.smz = dz; }
    n.smx += (dx - n.smx) * kDir; n.smz += (dz - n.smz) * kDir;
    const sl = Math.hypot(n.smx, n.smz);
    if (sl > 1e-3) { dx = n.smx / sl; dz = n.smz / sl; }
    n.vcur = Math.min(n.speed, (n.vcur || 0) + (n.speed * 2.4 + 2.2) * dt);
    const step = Math.min(n.vcur * dt, d);
    const pos = { x: n.x + dx * step, y: r.y, z: n.z + dz * step };
    map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - n.x, pos.z - n.z);
    const frac = step > 1e-6 ? moved / step : 0;
    n.x = pos.x; n.z = pos.z; r.x = pos.x; r.z = pos.z;
    const wantYaw = Math.atan2(-dx, -dz);
    let dyaw = wantYaw - r.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    r.yaw += dyaw * Math.min(1, dt * 7);
    if (map.floorHeight) {
      // v2.5：不能用 `|| 0` —— 地下楼层是负值（B1 -4 / B2 -10 / B3 -16 / B4 -22）；找不到楼板（-1e4）时保持原高度
      const fy = map.floorHeight(n.x, n.z, 0.3, r.y + 0.45);
      if (fy > -1000) { r.y = fy; n.y = fy; }
    }
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    // ③ 卡住 → 左右探测绕障 / 后退；持续卡死 → 跳过路点 / 环上找可行走点脱困
    if (frac < 0.35) {
      n.stuck = (n.stuck || 0) + dt;
      if (!(n.detour && n.detour.t > 0)) {
        n.navT = (n.navT || 0) + dt;
        if (n.navT > 0.16) {
          n.navT = 0;
          const probe = (ux, uz, dist) => { const q = { x: n.x + ux * dist, y: r.y, z: n.z + uz * dist }; map.collideXZ(q, 0.36, 1.75, 0.42); return Math.hypot(q.x - n.x, q.z - n.z); };
          const lx = -dz, lz = dx;                    // 前进方向左侧
          const L = probe(lx, lz, 1.3), Rr = probe(-lx, -lz, 1.3), B = probe(-dx, -dz, 1.1);
          if (Math.max(L, Rr) > 0.5) {
            const s = L >= Rr ? 1 : -1;
            n.detour = { dx: lx * s, dz: lz * s, t: 0.85 };
            this.navStats.detours++;
          } else if (B > 0.35) {
            n.detour = { dx: -dx, dz: -dz, t: 0.5 };
            this.navStats.detours++;
          }
        }
      }
      if (n.stuck > 1.8 && !(n.detour && n.detour.t > 0)) {
        n.pi = (n.pi + 1) % n.path.length; n.stuck = 0; n.pause = 0.35; n.detour = null;
        this.navStats.skips++;
      } else if (n.stuck > 4.2) {
        // 顽固卡死（死角 / 路点被挡在墙里）：在 0.8~2.2m 环上找一个完全可行的落点挪出来
        let best = null, bd = 0;
        for (let a = 0; a < 12; a++) {
          const ang = a / 12 * Math.PI * 2, ux = Math.cos(ang), uz = Math.sin(ang);
          for (const rr of [0.8, 1.4, 2.2]) {
            if (rr <= bd) continue;
            const q = { x: n.x + ux * rr, y: r.y, z: n.z + uz * rr };
            const ox = q.x, oz = q.z;
            map.collideXZ(q, 0.36, 1.75, 0.42);
            if (Math.hypot(q.x - ox, q.z - oz) < 0.06) { bd = rr; best = { x: q.x, z: q.z }; }
          }
        }
        if (best) { n.x = best.x; n.z = best.z; }
        n.stuck = 0; n.pause = 0.3; n.detour = null; n.navT = 0;
        this.navStats.relocs++;
      }
    } else { n.stuck = Math.max(0, n.stuck - dt * 2); n.navT = 0; }
    r.flags = frac > 0.25 ? 8 : 0;
  }

  /* v4.52：走近目标点（去找摊主 / 乞丐 / 艺人搭话）—— 朝目标点平滑转向行走，被挡住时侧向绕一下 */
  _approachMove(n, dt, t) {
    const r = n.r, map = this.map, ap = n.approach;
    ap.t = (ap.t || 0) + dt;
    if (n.yieldT > 0) n.yieldT = Math.max(0, n.yieldT - dt);
    let dx = ap.x - n.x, dz = ap.z - n.z; const d = Math.hypot(dx, dz);
    if (d < 0.22) { n.vcur = 0; r.flags = 0; r.group.position.set(r.x, r.y, r.z); return; }
    dx /= d; dz /= d;
    if (n.apSide && n.apSide.t > 0) {   // 侧向绕行
      n.apSide.t -= dt;
      dx = dx * 0.45 + n.apSide.dx * 0.9; dz = dz * 0.45 + n.apSide.dz * 0.9;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    }
    const kDir = Math.min(1, dt * 6.5);
    if (n.smx === undefined) { n.smx = dx; n.smz = dz; }
    n.smx += (dx - n.smx) * kDir; n.smz += (dz - n.smz) * kDir;
    const sl = Math.hypot(n.smx, n.smz) || 1; dx = n.smx / sl; dz = n.smz / sl;
    const spd = (n.speed || 1.25) * 1.18;
    n.vcur = Math.min(spd, (n.vcur || 0) + (spd * 2.4 + 2.2) * dt);
    const step = Math.min(n.vcur * dt, d);
    const pos = { x: n.x + dx * step, y: r.y, z: n.z + dz * step };
    if (map.collideXZ) map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - n.x, pos.z - n.z);
    n.x = pos.x; n.z = pos.z; r.x = pos.x; r.z = pos.z;
    const wantYaw = Math.atan2(-dx, -dz);
    let dyaw = wantYaw - r.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    r.yaw += dyaw * Math.min(1, dt * 7);
    if (map.floorHeight) { const fy = map.floorHeight(n.x, n.z, 0.3, r.y + 0.45); if (fy > -1000) { r.y = fy; n.y = fy; } }
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    const frac = step > 1e-6 ? moved / step : 0;
    if (frac < 0.4) {
      n.apBlock = (n.apBlock || 0) + dt;
      if (n.apBlock > 0.45 && !(n.apSide && n.apSide.t > 0)) {
        n.apBlock = 0;
        const lx = -dz, lz = dx;
        const probe = (ux, uz) => { const q = { x: n.x + ux * 1.2, y: r.y, z: n.z + uz * 1.2 }; map.collideXZ(q, 0.36, 1.75, 0.42); return Math.hypot(q.x - n.x, q.z - n.z); };
        const sg = probe(lx, lz) >= probe(-lx, -lz) ? 1 : -1;
        n.apSide = { dx: lx * sg, dz: lz * sg, t: 0.6 };
      }
    } else n.apBlock = Math.max(0, (n.apBlock || 0) - dt);
    r.flags = frac > 0.25 ? 8 : 0;
  }

  // 姿态修正（在 remote.update 之后调用，覆盖其写入的腿 / 手臂角度）
  _pose(n, dt, t) {
    const r = n.r;
    r.torso.rotation.y = 0;   // v4.52：交谈时会转头转身，其余姿态复位
    if (n.talk && n.talk.partner && n.talk.partner.r && n.talk.partner.r.alive) {   // v4.52：NPC 与 NPC 面对面交谈（说话手势 / 倾听点头）
      this._talkPose(n, dt, t);
      if (r.painT > 0 && this.remote && this.remote.applyPainPose) this.remote.applyPainPose(r);
      return;
    }
    if (n.ride) {                       // v4.13：乘车坐姿（位置 / 朝向已由 _rideFrame 写好）
      this._ridePose(n, dt, t);
      if (r.painT > 0 && this.remote && this.remote.applyPainPose) this.remote.applyPainPose(r);
      return;
    }
    if (n.kind === 'sit') {
      // 坐姿：身体下沉 0.385m（臀部落在椅面），大腿前伸，双臂搭在桌面交替敲键盘，头偶尔左右看
      r.group.position.set(r.x, r.y - 0.385, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 1.4; r.legR.rotation.x = 1.4;
      r.legL.rotation.z = -0.05; r.legR.rotation.z = 0.05;
      // v4.2：NPC 自然臂 —— 坐姿改为双臂前伸搭桌敲键盘（基于垂臂骨架）
      r.arms.rotation.x = 0;
      const bL = r.armL.userData.baseRX || 0, bR = r.armR.userData.baseRX || 0;
      r.armL.rotation.x = 0.74 + Math.sin(t * 10 + n.phase) * 0.055;
      r.armR.rotation.x = 0.74 + Math.sin(t * 10 + n.phase + 1.7) * 0.055;
      r.armL.rotation.z = 0.26; r.armR.rotation.z = -0.26;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.72;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.72;
      void bL; void bR;
      r.headG.rotation.y = Math.sin(t * 0.62 + n.phase) * 0.2;
      r.headG.rotation.x = 0.12 + Math.sin(t * 1.35 + n.phase * 2) * 0.04;
      r.torso.rotation.z = Math.sin(t * 5 + n.phase) * 0.012;
    } else if (n.kind === 'stall') {
      // v4.32：守摊 —— 双手搭在台面上，偶尔抬手招呼路过的客人
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0; r.legR.rotation.z = 0;
      r.arms.rotation.x = 0;
      const waving = Math.sin(t * 0.42 + n.phase) > 0.8;
      const tap = Math.sin(t * 1.7 + n.phase) * 0.03;
      r.armL.rotation.x = 0.86 + tap; r.armL.rotation.z = 0.24;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.55;
      if (waving) {
        r.armR.rotation.x = 2.35 + Math.sin(t * 7.5 + n.phase) * 0.28; r.armR.rotation.z = -0.42;
        if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.35;
      } else {
        r.armR.rotation.x = 0.82 - tap; r.armR.rotation.z = -0.22;
        if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.62;
      }
      r.headG.rotation.y = Math.sin(t * 0.55 + n.phase) * 0.42;
      r.headG.rotation.x = 0.16 + Math.sin(t * 1.1 + n.phase) * 0.05;
      r.torso.rotation.z = Math.sin(t * 0.9 + n.phase) * 0.015;
    } else if (n.kind === 'ground') {
      // v4.32：乞丐 —— 盘腿坐地，身体前倾、低头，一只手偶尔作揖 / 举碗
      r.group.position.set(r.x, r.y - 0.7, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 1.38; r.legR.rotation.x = 1.38; r.legL.rotation.z = -0.72; r.legR.rotation.z = 0.72;
      r.arms.rotation.x = 0;
      const beg = Math.max(0, Math.sin(t * 0.5 + n.phase));
      r.armL.rotation.x = 0.62 + beg * 0.2; r.armL.rotation.z = 0.3;
      r.armR.rotation.x = 0.78 + beg * 0.5; r.armR.rotation.z = -0.25;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.95;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.85 - beg * 0.3;
      r.torso.rotation.x = 0.14 + beg * 0.05; r.torso.rotation.z = Math.sin(t * 0.7 + n.phase) * 0.04;
      r.headG.rotation.x = 0.22 + beg * 0.08; r.headG.rotation.y = Math.sin(t * 0.4 + n.phase) * 0.35;
    } else if (n.kind === 'stool') {
      // v4.32：矮凳手艺人（擦鞋匠 / 算命先生 / 人像画师）—— 坐矮凳，双手在身前干活
      const sy = (n.seatY || 0.42) - 0.03;
      r.group.position.set(r.x, r.y - sy + 0.126, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 1.36; r.legR.rotation.x = 1.36; r.legL.rotation.z = -0.07; r.legR.rotation.z = 0.07;
      r.arms.rotation.x = 0;
      const w = Math.sin(t * 6.2 + n.phase);
      r.armL.rotation.x = 0.95 + w * 0.16; r.armR.rotation.x = 0.92 - w * 0.16; r.armL.rotation.z = 0.26; r.armR.rotation.z = -0.26;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.7 + w * 0.12;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.72 - w * 0.12;
      r.headG.rotation.x = 0.26 + Math.sin(t * 1.6 + n.phase) * 0.05; r.headG.rotation.y = Math.sin(t * 0.5 + n.phase) * 0.25;
      r.torso.rotation.x = 0.1; r.torso.rotation.z = Math.sin(t * 4 + n.phase) * 0.015;
    } else if (n.kind === 'perform') {
      // v4.32：街头艺人 —— 左手按弦，右手扫弦，随节拍摇摆
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0.06; r.legR.rotation.z = -0.06;
      r.arms.rotation.x = 0;
      const beat = Math.sin(t * 8.2 + n.phase);
      r.armL.rotation.x = 0.95 + Math.sin(t * 3.1 + n.phase) * 0.1; r.armL.rotation.z = 0.42;
      r.armR.rotation.x = 0.82 + beat * 0.22; r.armR.rotation.z = -0.3;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 1.15;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.95 + beat * 0.15;
      r.torso.rotation.z = Math.sin(t * 1.6 + n.phase) * 0.07; r.torso.rotation.x = 0.06 + Math.sin(t * 3.2) * 0.03;
      r.headG.rotation.x = 0.06 + Math.sin(t * 3.2 + n.phase) * 0.07; r.headG.rotation.y = Math.sin(t * 0.8 + n.phase) * 0.2;
    } else if (n.kind === 'warden') {
      // v4.32：交通协管员 —— 一手举指挥棒左右挥动，身体跟着转向
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw + Math.sin(t * 0.5 + n.phase) * 0.3;
      r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0.04; r.legR.rotation.z = -0.04;
      r.arms.rotation.x = 0;
      const sw = Math.sin(t * 1.9 + n.phase);
      r.armR.rotation.x = 1.75 + sw * 0.34; r.armR.rotation.z = -0.3 - sw * 0.18;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 0.2;
      r.armL.rotation.x = 0.12; r.armL.rotation.z = 0.08;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 0.25;
      r.headG.rotation.y = Math.sin(t * 0.75 + n.phase) * 0.55; r.headG.rotation.x = 0;
      r.torso.rotation.z = sw * 0.03;
    } else if (n.kind === 'photo') {
      // v4.32：街头摄影师 —— 双手举着相机贴脸取景，头左右找客人，偶尔蹲下按快门
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0.03; r.legR.rotation.z = -0.03;
      r.arms.rotation.x = 0;
      const aim = Math.sin(t * 0.45 + n.phase) * 0.35, sh = Math.max(0, Math.sin(t * 1.3 + n.phase) - 0.9) * 0.3;
      r.armL.rotation.x = 2.02 + aim; r.armL.rotation.z = 0.32;
      r.armR.rotation.x = 2.02 + aim; r.armR.rotation.z = -0.32;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = 1.5;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = 1.5;
      r.headG.rotation.y = Math.sin(t * 0.62 + n.phase) * 0.5; r.headG.rotation.x = 0.04 + sh * 0.3;
      r.torso.rotation.z = Math.sin(t * 0.8 + n.phase) * 0.02;
    } else if (n.kind === 'stand') {
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
      r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0; r.legR.rotation.z = 0;
      r.arms.rotation.x = 0;
      const bL = r.armL.userData.baseRX || 0.06, bR = r.armR.userData.baseRX || 0.06;
      r.armL.rotation.x = bL + Math.sin(t * 0.8 + n.phase) * 0.03;
      r.armR.rotation.x = bR + Math.sin(t * 0.9 + n.phase + 1) * 0.03;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = r.armL.userData.baseFRX ?? 0.055;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = r.armR.userData.baseFRX ?? 0.055;
      r.headG.rotation.y = Math.sin(t * 0.5 + n.phase) * 0.34;
      r.headG.rotation.x = (r.headG.userData.tilt || 0) + Math.sin(t * 0.9 + n.phase) * 0.05;
      r.torso.rotation.z = Math.sin(t * 0.8 + n.phase) * 0.012;
    } else {
      // 步行：垂臂自然前后摆（手持道具的手摆幅减小）+ 躯干轻微左右晃
      const p = r.walkPhase;
      r.arms.rotation.x = 0;
      const bL = r.armL.userData.baseRX || 0.06, bR = r.armR.userData.baseRX || 0.06;
      const kL = r.armL.userData.holding ? 0.15 : 1, kR = r.armR.userData.holding ? 0.15 : 1;
      r.armL.rotation.x = bL + Math.sin(p) * 0.5 * kL;
      r.armR.rotation.x = bR - Math.sin(p) * 0.5 * kR;
      if (r.armL.userData.fore) r.armL.userData.fore.rotation.x = r.armL.userData.baseFRX ?? 0.055;
      if (r.armR.userData.fore) r.armR.userData.fore.rotation.x = r.armR.userData.baseFRX ?? 0.055;
      r.torso.rotation.z = Math.sin(p) * 0.03;
      r.headG.rotation.y = Math.sin(t * 0.7 + n.phase) * 0.22;
      r.headG.rotation.x = r.headG.userData.tilt || 0;
    }
    if (n.solo) this._soloOverlay(n, dt, t);   // v4.52：接电话抬手贴耳 / 遇人挥手问好 / 摊主吆喝
    if (r.painT > 0 && this.remote && this.remote.applyPainPose) this.remote.applyPainPose(r);   // v3.9：受击疼痛姿态
  }

  /* v4.52：NPC ↔ NPC 面对面交谈姿态 —— 说话者抬手比划 + 点头，倾听者看着对方点头；摊主靠柜台、乞丐盘腿、手艺人坐凳 */
  _talkPose(n, dt, t) {
    const r = n.r, tk = n.talk, o = tk.partner, k = n.kind;
    if (k === 'ground') r.group.position.set(r.x, r.y - 0.7, r.z);
    else if (k === 'stool') { const sy = (n.seatY || 0.42) - 0.03; r.group.position.set(r.x, r.y - sy + 0.126, r.z); }
    else r.group.position.set(r.x, r.y, r.z);
    const dx = o.x - n.x, dz = o.z - n.z;
    const want = Math.atan2(-dx, -dz);
    if (k === 'walk' || k === 'ground') {          // 行人 / 丐者：身体转向对方
      let dy = want - r.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      r.yaw += dy * Math.min(1, dt * 5.5);
    }
    r.group.rotation.y = r.yaw;
    let delta = want - r.yaw; while (delta > Math.PI) delta -= Math.PI * 2; while (delta < -Math.PI) delta += Math.PI * 2;
    delta = Math.max(-1.1, Math.min(1.1, delta));  // 固定岗位的：转头 + 转上半身看对方
    // 腿
    if (k === 'ground') { r.legL.rotation.x = 1.38; r.legR.rotation.x = 1.38; r.legL.rotation.z = -0.72; r.legR.rotation.z = 0.72; }
    else if (k === 'stool') { r.legL.rotation.x = 1.36; r.legR.rotation.x = 1.36; r.legL.rotation.z = -0.07; r.legR.rotation.z = 0.07; }
    else if (k === 'perform') { r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0.06; r.legR.rotation.z = -0.06; }
    else { r.legL.rotation.x = 0; r.legR.rotation.x = 0; r.legL.rotation.z = 0.03; r.legR.rotation.z = -0.03; }
    r.arms.rotation.x = 0;
    const speaking = !!(tk.conv && tk.conv.speaking === tk.side && t < (tk.conv.lineEndAbs || 0));   // lineEndAbs：绝对时间（与主循环 t 同基准）
    const ph = n.phase || 0;
    const fL = r.armL.userData.fore, fR = r.armR.userData.fore;
    const bL = r.armL.userData.baseRX ?? 0.06, bR = r.armR.userData.baseRX ?? 0.06;
    const iL = r.armL.userData.baseFRX ?? 0.055, iR = r.armR.userData.baseFRX ?? 0.055;
    if (k === 'ground') {
      const g = speaking ? 0.5 + Math.sin(t * 3.8 + ph) * 0.35 : 0.18;
      r.armL.rotation.x = 0.62 + g * 0.2; r.armL.rotation.z = 0.3;
      r.armR.rotation.x = 0.78 + g * 0.7; r.armR.rotation.z = -0.25;
      if (fL) fL.rotation.x = 0.95; if (fR) fR.rotation.x = 0.85 - g * 0.35;
      r.torso.rotation.x = 0.14; r.torso.rotation.z = Math.sin(t * 0.7 + ph) * 0.03;
    } else if (k === 'stool') {
      const w = Math.sin(t * (speaking ? 4.6 : 1.8) + ph);
      r.armL.rotation.x = 0.95 + w * (speaking ? 0.3 : 0.08); r.armL.rotation.z = 0.26;
      r.armR.rotation.x = speaking ? 1.08 - w * 0.36 : 0.92 - w * 0.1; r.armR.rotation.z = -0.26;
      if (fL) fL.rotation.x = 0.7 + w * 0.15; if (fR) fR.rotation.x = speaking ? 0.86 + w * 0.2 : 0.72;
      r.torso.rotation.x = 0.1; r.torso.rotation.z = Math.sin(t * 2.4 + ph) * 0.015;
    } else if (k === 'stall') {
      const tap = Math.sin(t * 1.7 + ph) * 0.03;
      r.armL.rotation.x = 0.86 + tap; r.armL.rotation.z = 0.24; if (fL) fL.rotation.x = 0.55;
      if (speaking) { r.armR.rotation.x = 1.42 + Math.sin(t * 4.8 + ph) * 0.3; r.armR.rotation.z = -0.3; if (fR) fR.rotation.x = 0.9 + Math.sin(t * 4.8 + ph + 1) * 0.22; }
      else { r.armR.rotation.x = 0.82 - tap; r.armR.rotation.z = -0.22; if (fR) fR.rotation.x = 0.62; }
      r.torso.rotation.x = 0.06; r.torso.rotation.z = Math.sin(t * 0.9 + ph) * 0.015;
    } else {
      // 站立 / 行人 / 艺人 / 协管 / 摄影：面对面，说话者右手抬起比划
      const sw = Math.sin(t * 3.4 + ph), g2 = Math.sin(t * 4.6 + ph);
      if (speaking) {
        r.armR.rotation.x = 0.98 + g2 * 0.32; r.armR.rotation.z = -0.16 - Math.max(0, g2) * 0.26;
        if (fR) fR.rotation.x = 0.95 + Math.sin(t * 4.6 + ph + 0.8) * 0.3;
        r.armL.rotation.x = bL + 0.1 + sw * 0.06; r.armL.rotation.z = 0.12;
        if (fL) fL.rotation.x = 0.25;
      } else {
        r.armL.rotation.x = bL + sw * 0.03; r.armR.rotation.x = bR - sw * 0.03; r.armL.rotation.z = 0.05; r.armR.rotation.z = -0.05;
        if (fL) fL.rotation.x = iL + 0.15; if (fR) fR.rotation.x = iR + 0.15;
      }
      r.torso.rotation.x = speaking ? 0.04 + Math.sin(t * 2.2 + ph) * 0.02 : 0;
      r.torso.rotation.z = Math.sin(t * 1.4 + ph) * 0.025;
    }
    r.torso.rotation.y = delta * 0.3;
    r.headG.rotation.y = Math.max(-1.0, Math.min(1.0, delta * 0.75)) + Math.sin(t * 0.8 + ph) * 0.08;
    r.headG.rotation.x = (r.headG.userData.tilt || 0) + (speaking ? 0.03 + Math.sin(t * 5.2 + ph) * 0.06 : 0.05 + Math.max(0, Math.sin(t * 2.6 + ph)) * 0.07);
  }

  /* v4.52：单人叠加动作 —— phone（右手贴耳打电话，头微偏）/ greet、hawk（抬手挥一挥问好吆喝） */
  _soloOverlay(n, dt, t) {
    const r = n.r, s = n.solo; if (!s) return;
    const speaking = s.lineEndAbs && t < s.lineEndAbs;
    const ph = n.phase || 0;
    const fR = r.armR.userData.fore;
    if (s.kind === 'phone') {
      r.armR.rotation.x = 1.62 + Math.sin(t * 1.9 + ph) * 0.04 + (speaking ? Math.sin(t * 5.5 + ph) * 0.05 : 0);
      r.armR.rotation.z = -0.46;
      if (fR) fR.rotation.x = 2.12;
      r.headG.rotation.x = (r.headG.userData.tilt || 0) + 0.08 + Math.sin(t * 1.3 + ph) * 0.04;
      r.headG.rotation.y = 0.16 + Math.sin(t * 0.7 + ph) * 0.12;
      r.headG.rotation.z = 0.12;
    } else if (speaking) {
      const w = Math.sin(t * 8.5 + ph) * 0.28;
      r.armR.rotation.x = 2.32 + w; r.armR.rotation.z = -0.42;
      if (fR) fR.rotation.x = 0.38 + Math.abs(w) * 0.4;
      r.headG.rotation.x = (r.headG.userData.tilt || 0) + Math.sin(t * 3.1 + ph) * 0.04;
    }
  }

  /* v4.32：交互提示文案（main.js updatePrompt 调用） */
  promptOf(n) {
    if (!n) return '';
    if (this.interact && this.interact.promptOf) { const s = this.interact.promptOf(n); if (s) return s; }   // v4.48：按职业给出专属交互提示
    const role = n.role || '路人', j = n.job;
    if (!j) return `💬 与 ${role} 交易 / 招呼上车（F）`;
    if (j === 'beggar') return `🙏 施舍 / 与${role}交易（F）`;
    if (j === 'busker') return `🎸 打赏点歌 / 与${role}交易（F）`;
    if (j === 'shoeshine') return `👞 让${role}擦鞋（F）`;
    if (j === 'fortune') return `🔮 找${role}算一卦（F）`;
    if (j === 'painter') return `🖼 请${role}画一张人像（F）`;
    if (j === 'photo') return `📷 请${role}拍一张（F）`;
    if (j === 'warden') return `🚦 与${role}打个招呼（F）`;
    if (j === 'news') return `📰 买份报纸 / 与${role}交易（F）`;
    if (!n.noRide) return `🛒 与${role}交易 / 招呼上车（F）`;
    if (n.kind === 'stall') return `🛒 与${role}交易（F）`;
    return `💬 与${role}交谈（F）`;
  }
}