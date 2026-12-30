// v1.7：NPC 系统 —— 办公室职员（坐姿打字 / 站立前台、访客）+ 街头行人（绕街区人行道步行）
// 复用 remote.js 的 buildCharacter('civilianN') 便装风格；位置 / 姿态由本系统驱动，remote.update 负责落位与摆腿
import { roleUniform, npcStyleFor, roleCat } from './shop_theme.js';   // v4.1：按身份给制服色（商场导购/收银/保安/厨师…）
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
  }

  /* 清掉旧 NPC，按地图点位（map.npcSpots）+ 街头路线重新生成 */
  init() {
    for (const n of this.npcs) this.remote.remove(n.id);
    this.npcs = []; this.seq = 0;
    const spots = this.map.npcSpots || [];
    for (const sp of spots) {
      const id = 'npc' + (++this.seq);
      // v2.5：地下 / 新增点位可直接指定身份（roleName：研究员 / 守墓人 / 地铁职员 / 地下拳手 / 下水道工人 …）
      const role = sp.roleName || (sp.role === 'reception' ? '前台接待' : (sp.kind === 'sit' ? '办公职员' : (sp.role === 'staff' ? '安保人员' : (REGION_ROLE[sp.region] || '访客'))));
      const styleIdx = (this.seq * 3 + 1) % 16;
      const y0 = (sp.y !== undefined) ? sp.y : (this.map.floorHeight ? (this.map.floorHeight(sp.x, sp.z, 0.25, 0.3) || 0) : 0);   // 室内地面 0.15 / 室外 0
      let styleStr = sp.style || null;
      if (!styleStr) { const uni = roleUniform(role); if (uni) { let h2 = 2166136261; for (let i = 0; i < (role + id).length; i++) { h2 ^= (role + id).charCodeAt(i); h2 = Math.imul(h2, 16777619); } styleStr = npcStyleFor((h2 >>> 0) % 16, uni, role); } }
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
      const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      const start = Math.floor(Math.random() * 4);
      const path = pts.slice(start).concat(pts.slice(0, start));
      const id = 'npc' + (++this.seq);
      const wx = path[0][0], wz = path[0][1];
      const r = this._add(id, WALKER_NAMES[this.seq % WALKER_NAMES.length], wx, 0, wz, Math.PI, (this.seq + 5) % 8);
      const n = { id, r, kind: 'walk', path, pi: 1, x: wx, z: wz, home: [wx, wz, 0], speed: 1.22 + Math.random() * 0.42, pause: Math.random() < 0.4 ? 1 + Math.random() * 2 : 0, stuck: 0, phase: Math.random() * 6.28, respawnT: 0, region: 'inner', role: '路人' };
      r.npcData = n;
      this.npcs.push(n);
    }
    // v2.2：外城街头行人（districts.js 给出的 walkPaths：厂区 / 港区 / 军区 / 西城 / 高速人行道 …）
    // v2.5：walkPaths 可带 y（地下：B1 商业街 -4 / B2 地铁 -10 / B3 下水道·研究所 -16 / B4 遗迹 -22）与 roleName
    const WALK_NAMES = { subway: ['乘客', '地铁职员', '拾荒者'], mall: ['路人', '逛街的', '地下商贩'], sewer: ['下水道工人', '拾荒者'], lab: ['研究员', '保安'], relic: ['守墓人', '盗墓贼'],
      // v2.7 外环新城区行人
      airport: ['旅客', '机场地勤', '空管员', '飞行员'], cbd: ['金融白领', '银行职员', '办公职员', '路人'], bay: ['游客', '救生员', '冲浪教练', '渔民'],
      sport: ['运动员', '体育教练', '路人', '球迷'], wind: ['风电场运维', '巡检员'], marina: ['渔民', '船工', '游客'], wetland: ['护林员', '游客', '摄影师'], quarry: ['采石工', '卡车司机'] };
    for (const wp of (this.map.walkPaths || [])) {
      const pts = wp.pts; if (!pts || pts.length < 2) continue;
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
  }

  _add(id, name, x, y, z, yaw, styleIdx, styleStr) {
    // v4.2：补上职业分类后缀（-r chef/clerk/guard/worker…），决定服装层 / 道具 / 姿态 / 帽饰
    let ss = styleStr || npcStyleFor(styleIdx % 16, null, name);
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
    const lodEvery = (this._lodTick % 3) === 0;
    for (const n of this.npcs) {
      const r = n.r;
      const far = ((n.x - px) * (n.x - px) + ((n.y || 0) - py) * ((n.y || 0) - py) + (n.z - pz) * (n.z - pz)) > 72 * 72;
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
        if (n.kind === 'walk') this._walkNpc(n, dt * 3, t);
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
      if (n.kind === 'walk') this._walkNpc(n, dt, t);
      this._pose(n, dt, t);
    }
  }

  _walkNpc(n, dt, t) {
    const r = n.r;
    if (n.pause > 0) { n.pause -= dt; r.flags = 0; r.yaw += Math.sin(t * 0.7 + n.phase) * 0.006; r.group.rotation.y = r.yaw; return; }
    const [tx, tz] = n.path[n.pi];
    let dx = tx - n.x, dz = tz - n.z; const d = Math.hypot(dx, dz);
    if (d < 0.4) {
      n.pi = (n.pi + 1) % n.path.length;
      if (Math.random() < 0.2) n.pause = 1.2 + Math.random() * 2.8;
      return;
    }
    dx /= d; dz /= d;
    const step = Math.min(n.speed * dt, d);
    const pos = { x: n.x + dx * step, y: r.y, z: n.z + dz * step };
    this.map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - n.x, pos.z - n.z);
    n.x = pos.x; n.z = pos.z; r.x = pos.x; r.z = pos.z;
    const wantYaw = Math.atan2(-dx, -dz);
    let dy = wantYaw - r.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    r.yaw += dy * Math.min(1, dt * 6);
    if (this.map.floorHeight) {
      // v2.5：不能用 `|| 0` —— 地下楼层是负值（B1 -4 / B2 -10 / B3 -16 / B4 -22）；找不到楼板（-1e4）时保持原高度
      const fy = this.map.floorHeight(n.x, n.z, 0.3, r.y + 0.45);
      if (fy > -1000) { r.y = fy; n.y = fy; }
    }
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    const frac = step > 1e-6 ? moved / step : 0;
    r.flags = frac > 0.25 ? 8 : 0;
    if (frac < 0.3) { n.stuck += dt; if (n.stuck > 0.7) { n.pi = (n.pi + 1) % n.path.length; n.stuck = 0; n.pause = 0.5; } } else n.stuck = 0;
  }

  // 姿态修正（在 remote.update 之后调用，覆盖其写入的腿 / 手臂角度）
  _pose(n, dt, t) {
    const r = n.r;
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
    if (r.painT > 0 && this.remote && this.remote.applyPainPose) this.remote.applyPainPose(r);   // v3.9：受击疼痛姿态
  }
}