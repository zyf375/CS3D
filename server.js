'use strict';
/*
 * CS3D · 局域网对战 —— 游戏服务器
 *  - 静态文件服务（public/）
 *  - WebSocket 多人联机（房间 / 20Hz 状态同步 / 回合制 / 伤害与击杀裁决 / 购买 / 聊天 / 投掷物广播）
 * 运行： node server.js   （默认端口 8090，可用环境变量 PORT 覆盖；Windows 直接双击 start.bat / macOS·Linux 用 start.sh，会自动识别系统并打开浏览器）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = parseInt(process.env.PORT || '8090', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');
const TICK_MS = 50;               // 20Hz 逻辑帧
const END_TIME = 5;               // v2.3：一局结束（一方团灭）后的结算展示时间（秒）
// v2.3：默认「阵亡 30 秒重生 · 每人 5 条命 · 共享容器局内搜空不恢复（新一局开始才重置）」；可用环境变量覆盖（自动化测试用）
const RESPAWN_TIME = +(process.env.CS3D_RESPAWN || 30);          // 阵亡 30 秒后在出生点重生（死亡期间可以按 B 购物）
const LIVES_PER_PLAYER = +(process.env.CS3D_LIVES || 5);         // 每人 5 条命；一方所有人的命都死光才算输
const BOX_LIMIT = 40;             // v2.3：房间内死亡掉落盒上限
// v2.4：同一个 IP 在同一局里只能进入一次（防同一台机器开多号 / 多标签页；新一局开始时重置；CS3D_ONE_IP=0 可关）
const ONE_IP_PER_ROUND = process.env.CS3D_ONE_IP !== '0';
const WIN_REWARD = 3250;
const LOSS_REWARD = 1400;
const START_MONEY = 300;   // v1.9：初始金币 800 → 300（经济更拮据，要靠击杀与回合奖励赚钱）
const MAX_HP = 100;

// 服务端只校验「购买价格」，武器数据表在客户端 public/js/weapons.js
const PRICES = {
  kevlar: 650, helmet: 1000, he: 300, flash: 200, smoke: 300, molotov: 400,
  glock: 200, usp: 200, p250: 300, deagle: 700, tec9: 500,
  mp9: 1250, mp5: 1500, mac10: 1050, p90: 2350,
  nova: 1050, mag7: 1300, xm1014: 2000,
  galil: 1800, famas: 2050, ak47: 2700, m4a4: 3100,
  ssg08: 1700, awp: 4750, m249: 5200, negev: 1700,
};
const KILL_REWARD = {
  knife: 1500, mp9: 600, mp5: 600, mac10: 600, p90: 300, nova: 900, mag7: 900, xm1014: 900,
  awp: 100, ssg08: 300, he: 300, molotov: 300, default: 300,
};
const TEAM_ONLY = {
  ak47: 'T', galil: 'T', mac10: 'T', tec9: 'T', glock: 'T',
  m4a4: 'CT', famas: 'CT', mp9: 'CT', usp: 'CT',
};

// v1.9：职业（兵种）—— 与客户端 public/js/roles.js 的 weapons 白名单保持一致
const ROLE_NAMES = { assault: '突击兵', sniper: '狙击手', medic: '医疗兵', breacher: '爆破兵', scout: '侦察兵' };
const ROLE_WEAPONS = {
  assault: ['ak47', 'm4a4', 'galil', 'famas', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'he', 'flash', 'smoke', 'molotov'],
  sniper: ['ssg08', 'awp', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'he', 'flash', 'smoke'],
  medic: ['mp9', 'mac10', 'mp5', 'p90', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'flash', 'smoke'],
  breacher: ['nova', 'mag7', 'xm1014', 'm249', 'negev', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'he', 'flash', 'smoke', 'molotov'],
  scout: ['mp5', 'mp9', 'mac10', 'p90', 'ssg08', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'flash', 'smoke'],
};
const DEFAULT_ROLE = 'assault';
function roleAllows(role, item) {
  if (item === 'kevlar' || item === 'helmet') return true;       // 护甲对所有职业开放
  const list = ROLE_WEAPONS[role] || ROLE_WEAPONS[DEFAULT_ROLE];
  return list.indexOf(item) >= 0;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

function lanIPs() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const k of Object.keys(ifs)) {
    for (const a of ifs[k] || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

/* ---------------------------------- 房间 ---------------------------------- */

const rooms = new Map();

function newId() { return crypto.randomBytes(6).toString('hex'); }

class Room {
  constructor(id) {
    this.id = id;
    this.players = new Map();   // id -> player
    this.phase = 'waiting';     // waiting | live | end（v2.3 起不再有 freeze 冻结期）
    this.round = 0;
    this.score = { T: 0, CT: 0 };
    this.timer = 0;
    this.liveT = 0;             // 本轮已进行秒数（用于状态包）
    this.lastWin = null;        // 'T' | 'CT' | 'draw'
    this.lossStreak = { T: 0, CT: 0 };
    this.winnerName = '';
    this.createdAt = Date.now();
    this.orgTimer = 0;
    this.lastRoundSync = 0;
    this.lastSnapshot = 0;
    this.tick = 0;
    this.vehicles = new Map();   // v1.8 载具位置联机同步：id -> { id, x, y, z, q:[4], owner, ownerName, at }
    // v2.0：可破坏场景 / 搭建掩体（全房间共享的状态，新玩家 welcome 时下发）
    this.builds = new Map();     // id -> { id, bp, x, z, yaw, by }
    this.destroyed = new Set();  // 已被摧毁的墙板 / 路障 / 围挡 / 掩体 id，以及塌楼 'B0'
    // v2.3：共享搜刮容器（cid -> { items:[{id,n}], ep, t }）、死亡掉落盒（id -> {...}）、已刷开的门禁门、局内编号
    // 共享容器物资「全服统一 + 拿一件少一件 + 局内搜空不恢复」；只有新的一局开始（startRound）才清空重来（lootRound = this.round 进客户端掉落 seed）
    this.loot = new Map();
    this.boxes = new Map();
    this.doors = new Set();
    this.nextBox = 1;
    // v2.4：本局已经入场过的 IP（ip -> 局号）。同 IP 一局只许成功 join 一次；startRound 时按在场玩家重建（离场 IP 释放）
    this.ipSeats = new Map();
    this.ipRejects = 0;
  }

  // v1.8：房间内所有已同步载具的状态（新玩家加入时随 welcome 下发）
  vehList() {
    const out = [];
    for (const v of this.vehicles.values()) {
      out.push({ id: v.id, x: v.x, y: v.y, z: v.z, q: v.q, owner: v.owner || '', ownerName: v.ownerName || '' });
    }
    return out;
  }

  // v1.8：玩家掉线 → 释放他占用的全部载具（停在最后上报的位置，回到可驾驶状态）
  releaseVehicles(pid) {
    for (const v of this.vehicles.values()) {
      if (v.owner === pid) {
        v.owner = ''; v.ownerName = ''; v.at = Date.now();
        this.broadcast({ t: 'veh', id: v.id, x: v.x, y: v.y, z: v.z, q: v.q, owner: '', end: 1, vx: 0, vy: 0, vz: 0 });
      }
    }
  }

  broadcast(msg, exceptId) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      if (p.ws.readyState === 1) p.ws.send(s);
    }
  }

  send(player, msg) {
    if (player.ws.readyState === 1) player.ws.send(JSON.stringify(msg));
  }

  roster() {
    const arr = [];
    for (const p of this.players.values()) {
      arr.push({
        id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths,
        score: p.score, money: p.money, alive: p.alive, bot: !!p.bot, wanted: p.wanted || 0,
        role: p.role || DEFAULT_ROLE,
        lives: p.lives === undefined ? LIVES_PER_PLAYER : p.lives,                                   // v2.3：剩余命数
        respawnIn: (!p.alive && p.respawnAt) ? Math.max(0, Math.ceil((p.respawnAt - Date.now()) / 1000)) : 0,
      });
    }
    return arr;
  }

  spawnPoints(team) {
    // T：南侧 T 家；CT：北侧 CT 家（与客户端地图坐标一致）
    const T = [
      [-6.2, 28.7, 0], [-2.0, 28.7, 0], [2.2, 28.7, 0], [6.4, 28.7, 0],
      [-4.0, 24.8, 0], [4.0, 24.8, 0], [-9.0, 25.0, 0], [9.0, 25.0, 0],
    ];
    const CT = [
      [-7.5, -26.2, Math.PI], [0, -26.2, Math.PI], [7.5, -26.2, Math.PI],
      [-3.0, -22.5, Math.PI], [3.0, -22.5, Math.PI], [0, -22.5, Math.PI],
    ];
    return team === 'T' ? T : CT;
  }

  assignSpawns() {
    const idx = { T: 0, CT: 0 };
    for (const p of this.players.values()) {
      const pts = this.spawnPoints(p.team);
      const pt = pts[idx[p.team]++ % pts.length];
      p.spawn = { x: pt[0], y: 0, z: pt[1], yaw: pt[2] };
      p.pos = { x: pt[0], y: 0, z: pt[1] };
      p.yaw = pt[2];
      p.pitch = 0;
    }
  }

  // v2.3：开始一局（不再有「冻结期 / 回合倒计时」——进场即开打，死了 30 秒重生，每人 5 条命，团灭判负）
  startRound(first) {
    this.round += 1;
    this.phase = 'live';
    this.timer = 0;
    this.liveT = 0;
    this.lastWin = null;
    this.winnerName = '';
    this.assignSpawns();
    for (const p of this.players.values()) {
      p.alive = true;
      p.hp = MAX_HP;
      p.armor = 0; p.helmet = false;
      p.lives = LIVES_PER_PLAYER;
      p.respawnAt = 0;
      p.keep = false;
      p.wanted = 0; p.lastPoliceHitAt = 0;
      if (first) { p.money = START_MONEY; p.kills = 0; p.deaths = 0; p.score = 0; }
      this.send(p, {
        t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw,
        reset: true, round: this.round, phase: 'live', armor: 0, helmet: false, lives: p.lives,
      });
      this.send(p, { t: 'money', v: p.money });
      this.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: true });
    }
    this.broadcast({ t: 'box', act: 'clear' });                      // v2.3：新一局清空上一局留下的死亡掉落盒
    this.loot.clear();                                               // v2.3：新一局 → 共享容器物资全部恢复（局内搜空不恢复，只有一局完整结束才刷新）
    this.broadcast({ t: 'lootReset', round: this.round });           // 客户端清空本地容器缓存 + 用新局号重新生成（掉落 seed = 房间|容器|局号|ep）
    // v2.4：新一局 → 只保留「此刻还在房间里的人」的 IP 座位（上局中途退出 / 被拒的 IP 新一局可以再进一次）
    this.ipSeats = new Map();
    for (const pl of this.players.values()) if (pl.ip) this.ipSeats.set(pl.ip, this.round);
    this.broadcast({ t: 'round', phase: 'live', timer: 0, round: this.round, score: this.score, lastWin: null, winner: '', lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp: {} });
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] 第 ${this.round} 局开始（${this.players.size} 人 · 每人 ${LIVES_PER_PLAYER} 条命）`);
  }

  endRound(winner) {
    if (this.phase !== 'live') return;
    this.phase = 'end';
    this.timer = END_TIME;
    this.lastWin = winner;
    if (winner === 'T' || winner === 'CT') {
      this.score[winner] += 1;
      const loser = winner === 'T' ? 'CT' : 'T';
      this.lossStreak[winner] = 0;
      this.lossStreak[loser] = Math.min(4, this.lossStreak[loser] + 1);
      for (const p of this.players.values()) {
        const won = p.team === winner;
        const reward = won ? WIN_REWARD : LOSS_REWARD + 500 * (this.lossStreak[p.team] - 1);
        p.money = Math.min(16000, p.money + reward);
        this.send(p, { t: 'money', v: p.money });
        this.send(p, { t: 'roundReward', win: won, reward, streak: this.lossStreak[p.team] });
      }
    }
    this.broadcast({ t: 'round', phase: 'end', timer: END_TIME, round: this.round, score: this.score, lastWin: winner, winner: this.winnerName, lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp: {} });
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] 第 ${this.round} 局结束（团灭），胜者：${winner}  比分 T ${this.score.T} : ${this.score.CT} CT`);
  }

  // v2.3：全队剩余命数之和
  teamLives(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team) n += Math.max(0, p.lives | 0);
    return n;
  }

  // v2.3：玩家阵亡（hit / police_hit 共用）—— 扣 1 条命、安排 30 秒后重生、通知本人 + 全房间
  onPlayerDead(target) {
    target.alive = false;
    target.deaths += 1;
    target.lives = Math.max(0, (target.lives === undefined ? LIVES_PER_PLAYER : target.lives) - 1);
    target.respawnAt = target.lives > 0 ? Date.now() + RESPAWN_TIME * 1000 : 0;
    target.lastPoliceHitAt = 0;
    if (target.wanted) { target.wanted = 0; this.broadcast({ t: 'wanted', id: target.id, name: target.name, w: 0 }); }
    this.send(target, { t: 'vital', hp: 0, armor: target.armor, helmet: target.helmet, alive: false });
    this.send(target, { t: 'dead', respawnIn: target.lives > 0 ? RESPAWN_TIME : 0, lives: target.lives });
    this.broadcast({ t: 'roster', players: this.roster() });
  }

  // v2.3：到点重生 —— 回出生点，满血；保留死前/死亡期间买到的护甲与头盔（武器弹药在客户端补满）
  respawn(p) {
    if (p.alive) return;
    p.respawnAt = 0;
    p.alive = true;
    p.hp = MAX_HP;
    p.pos = { x: p.spawn.x, y: p.spawn.y, z: p.spawn.z };
    p.yaw = p.spawn.yaw; p.pitch = 0;
    this.send(p, {
      t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw,
      reset: false, respawn: true, round: this.round, phase: this.phase,
      armor: p.armor, helmet: p.helmet, lives: p.lives,
    });
    this.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: true });
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] ${p.name} 重生（剩余 ${p.lives} 条命）`);
  }

  aliveCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && p.alive) n++;
    return n;
  }
  teamCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team) n++;
    return n;
  }

  tickRoom(dt) {
    this.tick++;
    const now = Date.now();

    if (this.phase === 'waiting') {
      if (this.players.size >= 2 && this.teamCount('T') > 0 && this.teamCount('CT') > 0) {
        this.phase = 'live';
        this.round = 0;
        this.score = { T: 0, CT: 0 };
        this.lossStreak = { T: 0, CT: 0 };
        this.startRound(true);
      }
      return;
    }

    if (this.phase === 'live') {
      this.liveT += dt;
      // v2.3：到点重生（30 秒）
      for (const p of this.players.values()) {
        if (!p.alive && p.respawnAt && now >= p.respawnAt) {
          if (p.lives > 0) this.respawn(p); else p.respawnAt = 0;
        }
      }
      // v2.3：团灭判定 —— 一方所有人的命全部耗尽 → 对方赢下这一局
      if (this.players.size > 0) {
        const tTotal = this.teamCount('T'), ctTotal = this.teamCount('CT');
        if (tTotal > 0 && ctTotal > 0) {
          const tL = this.teamLives('T'), cL = this.teamLives('CT');
          if (tL <= 0 && cL <= 0) this.endRound('draw');
          else if (tL <= 0) this.endRound('CT');
          else if (cL <= 0) this.endRound('T');
        }
      }
    } else if (this.phase === 'end') {
      this.timer -= dt;
      if (this.timer <= 0) this.startRound(false);
    }

    // 4Hz 状态广播（v2.3：带上双方剩余总命数 + 每个阵亡玩家的重生倒计时）
    if (now - this.lastRoundSync > 250) {
      this.lastRoundSync = now;
      const resp = {};
      if (this.phase === 'live') for (const p of this.players.values()) if (!p.alive && p.respawnAt) resp[p.id] = Math.max(0, Math.ceil((p.respawnAt - now) / 1000));
      this.broadcast({
        t: 'round', phase: this.phase, timer: Math.max(0, Math.ceil(this.timer)), round: this.round,
        score: this.score, lastWin: this.lastWin, winner: this.winnerName, liveT: this.liveT,
        lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp,
      });
    }

    // 15Hz 快照
    if (this.tick % 3 === 0) {
      const arr = [];
      for (const p of this.players.values()) {
        arr.push([p.id, +p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2),
          +p.yaw.toFixed(2), +p.pitch.toFixed(2), p.hp, p.armor, p.helmet ? 1 : 0,
          p.alive ? 1 : 0, p.flags || 0, p.weapon || 0, p.team === 'T' ? 1 : 0]);
      }
      const snap = { t: 'snap', ts: now, p: arr };
      this.broadcast(snap);
    }
  }
}

/* ---------------------------------- 消息处理 ---------------------------------- */

function sanitizeName(s) {
  s = String(s || '').replace(/[\r\n<>]/g, '').trim().slice(0, 14);
  return s || ('玩家' + Math.floor(Math.random() * 900 + 100));
}

// v2.3：物品清单清洗（死亡掉落盒 / 共享容器物资）—— 只接受 [a-z0-9_] 的合法物品 id，最多 12 种、总数量 ≤ 300
function sanitizeItems(list) {
  if (!Array.isArray(list)) return [];
  const out = []; let total = 0;
  for (const it of list) {
    if (!it || typeof it.id !== 'string') continue;
    const id = it.id.slice(0, 24);
    if (!/^[a-z0-9_]{2,24}$/.test(id)) continue;
    const n = Math.max(1, Math.min(99, Math.round(Number(it.n) || 0)));
    const ex = out.find(o => o.id === id);
    if (ex) { ex.n = Math.min(99, ex.n + n); continue; }
    if (out.length >= 12 || total + n > 300) break;
    out.push({ id, n }); total += n;
  }
  return out;
}
function num(v, a, b) { return Math.max(a, Math.min(b, Number(v) || 0)); }

function getRoom(id) {
  id = String(id || 'main').replace(/[^A-Za-z0-9_\-\u4e00-\u9fa5]/g, '').slice(0, 16) || 'main';
  if (!rooms.has(id)) rooms.set(id, new Room(id));
  return rooms.get(id);
}

function clampPos(p) {
  // v2.3：坐标范围放宽到整座岛（720m 大地图 ±344）+ 直升机高度上限 140
  p.pos.x = Math.max(-344, Math.min(344, +p.pos.x || 0));
  p.pos.y = Math.max(-40, Math.min(140, +p.pos.y || 0));     // v2.5：地下最深 B4 在 y=-22，下限放到 -40
  p.pos.z = Math.max(-344, Math.min(344, +p.pos.z || 0));
}

// v2.4：把 IPv4-mapped IPv6（::ffff:1.2.3.4）和 IPv6 回环（::1）归一成普通 IPv4，方便按 IP 判重
function normIp(addr) {
  let a = String(addr || '');
  if (a.startsWith('::ffff:')) a = a.slice(7);
  if (a === '::1') a = '127.0.0.1';
  return a;
}

function handleJoin(ws, msg) {
  const room = getRoom(msg.room);
  const ip = ws.ip || normIp(ws._socket && ws._socket.remoteAddress);
  // v2.4：同一个 IP 在一局里只能进入一次 —— 本局已经有人从这个 IP 进来过 → 直接拒绝并断开
  if (ONE_IP_PER_ROUND && ip && room.ipSeats.get(ip) === room.round) {
    room.ipRejects++;
    const where = room.round >= 1 ? `第 ${room.round} 局` : '本局';
    const text = `同一个 IP 在${where}只能进入一次游戏 —— ${where}已经有人从这个 IP 进来了，等这一局完整结束、新一局开始后再进`;
    try { ws.send(JSON.stringify({ t: 'err', code: 'ip_taken', msg: text, round: room.round, ip })); } catch (e) {}
    console.log(`[room ${room.id}] 拒绝同 IP 二次入场 ${ip}（${where} · 本局已入场 ${room.ipSeats.size} 个 IP）`);
    setTimeout(() => { try { ws.close(); } catch (e) {} }, 80);
    return;
  }
  let team = msg.team === 'T' || msg.team === 'CT' ? msg.team : null;
  if (!team) team = room.teamCount('T') <= room.teamCount('CT') ? 'T' : 'CT';
  const p = {
    id: newId(), ws, name: sanitizeName(msg.name), team, room, role: ROLE_WEAPONS[msg.role] ? msg.role : DEFAULT_ROLE,
    hp: MAX_HP, armor: 0, helmet: false, alive: true, money: START_MONEY,
    kills: 0, deaths: 0, score: 0, keep: false,
    pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, flags: 0, weapon: 0,
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    lastSeen: Date.now(), lastHitAt: 0, lastShotAt: 0,
    wanted: 0, lastPoliceHitAt: 0,
    lives: LIVES_PER_PLAYER, respawnAt: 0,                 // v2.3：每人 5 条命
    ip,                                                    // v2.4：入场 IP（同 IP 一局一次）
  };
  ws.playerId = p.id;
  ws.roomId = room.id;
  room.players.set(p.id, p);
  if (ONE_IP_PER_ROUND && ip) room.ipSeats.set(ip, room.round);   // v2.4：占座（本局这个 IP 用掉了）

  const alreadyRunning = room.phase !== 'waiting';
  room.send(p, {
    t: 'welcome', id: p.id, room: room.id, team, name: p.name, role: p.role,
    players: room.roster(),
    round: { phase: room.phase, timer: Math.max(0, Math.ceil(room.timer)), round: room.round, score: room.score, lastWin: room.lastWin, winner: room.winnerName, lives: { T: room.teamLives('T'), CT: room.teamLives('CT') }, resp: {} },
    prices: PRICES,
    vehicles: room.vehList(),      // v1.8：房间当前载具位置 / 占用者
    builds: [...room.builds.values()],          // v2.0：已搭建的掩体
    destroyed: [...room.destroyed],             // v2.0：已破坏的墙板 / 建筑
    loot: Object.fromEntries(room.loot),        // v2.3：共享容器当前物资（全服统一）
    lootRound: room.round,                      // v2.3：本局局号（进掉落 seed；新一局物资会换一批）
    boxes: [...room.boxes.values()],            // v2.3：地上的死亡掉落盒
    doors: [...room.doors],                     // v2.3：已被门禁卡刷开的门
  });
  room.send(p, { t: 'money', v: p.money });
  room.broadcast({ t: 'roster', players: room.roster() });
  room.broadcast({ t: 'sys', text: `${p.name} 加入了房间（${team === 'T' ? '恐怖分子' : '反恐精英'} · ${ROLE_NAMES[p.role]}）` });

  // 已有对局进行中：直接给新玩家分配出生点
  if (alreadyRunning) {
    const pts = room.spawnPoints(team);
    const idx = room.teamCount(team) - 1;
    const pt = pts[idx % pts.length];
    p.pos = { x: pt[0], y: 0, z: pt[1] };
    p.yaw = pt[2];
    p.keep = false; p.alive = true; p.hp = MAX_HP; p.armor = 0; p.helmet = false;
    p.lives = LIVES_PER_PLAYER; p.respawnAt = 0;                    // v2.3：中途加入也是 5 条命
    room.send(p, { t: 'spawn', x: pt[0], y: 0, z: pt[1], yaw: pt[2], reset: true, round: room.round, phase: room.phase, armor: 0, helmet: false, lives: p.lives });
    room.send(p, { t: 'vital', hp: p.hp, armor: 0, helmet: false, alive: true });
  }
  if (!alreadyRunning) {
    if (room.players.size < 2) room.send(p, { t: 'sys', text: '等待其他玩家加入…（至少需要 2 人，且 T / CT 双方都有玩家；聊天框输入 /t 或 /ct 可换阵营）' });
    else if (room.teamCount('T') === 0 || room.teamCount('CT') === 0) room.broadcast({ t: 'sys', text: '需要 T 和 CT 双方各至少 1 人才能开始回合（聊天框输入 /t 或 /ct 切换阵营）' });
  }
  console.log(`[room ${room.id}] + ${p.name} (${team}) 共 ${room.players.size} 人 · ip ${ip}`);
}

function onMessage(ws, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (e) { return; }
  if (!msg || typeof msg.t !== 'string') return;

  if (msg.t === 'join') { if (!ws.playerId) handleJoin(ws, msg); return; }

  const room = ws.roomId ? rooms.get(ws.roomId) : null;
  const p = room && ws.playerId ? room.players.get(ws.playerId) : null;
  if (!room || !p) return;
  p.lastSeen = Date.now();

  switch (msg.t) {
    case 'state': {
      if (typeof msg.x === 'number') { p.pos.x = msg.x; p.pos.y = msg.y; p.pos.z = msg.z; clampPos(p); }
      if (typeof msg.yaw === 'number') p.yaw = msg.yaw;
      if (typeof msg.pitch === 'number') p.pitch = Math.max(-1.6, Math.min(1.6, msg.pitch));
      p.flags = (msg.f | 0) & 0x3f;
      if (typeof msg.w === 'number') p.weapon = msg.w & 0xff;
      break;
    }
    case 'hit': {
      const target = room.players.get(msg.target);
      if (!target || target.id === p.id) return;
      if (!p.alive || !target.alive) return;
      if (target.team === p.team) return;            // 无友伤
      if (room.phase !== 'live') return;
      const now = Date.now();
      if (now - p.lastHitAt < 25) return;        // 20ms 内只接受一次命中（霰弹枪在客户端合并为一次）
      p.lastHitAt = now;
      // 距离校验（防乱报）
      const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z;
      if (dx * dx + dz * dz > 160 * 160) return;

      const raw = Math.max(1, Math.min(200, +msg.dmg || 0));
      const part = msg.part === 'head' ? 'head' : msg.part === 'legs' ? 'legs' : 'body';
      const ap = Math.max(0.3, Math.min(1, +msg.ap || 0.5));
      let mult = part === 'head' ? 4 : part === 'legs' ? 0.75 : 1;
      let dmg = raw * mult;
      let armorLoss = 0;
      const armored = target.armor > 0 && !(part === 'head' && !target.helmet);
      if (armored) {
        const afterArmor = dmg * ap;
        armorLoss = Math.round((dmg - afterArmor) * 0.5);
        dmg = afterArmor;
      }
      dmg = Math.max(1, Math.round(dmg));
      target.hp = Math.max(0, target.hp - dmg);
      if (armorLoss > 0) target.armor = Math.max(0, target.armor - armorLoss);

      const weapon = String(msg.weapon || '').slice(0, 16);
      room.send(target, {
        t: 'hurt', hp: target.hp, armor: target.armor, helmet: target.helmet,
        from: p.id, fromName: p.name, dmg, weapon, hs: part === 'head', part,
        x: p.pos.x, y: p.pos.y, z: p.pos.z,
      });

      if (target.hp <= 0 && target.alive) {
        p.kills += 1;
        p.score += 2;
        target.score = Math.max(0, target.score - 1);
        const reward = KILL_REWARD[weapon] !== undefined ? KILL_REWARD[weapon] : KILL_REWARD.default;
        p.money = Math.min(16000, p.money + reward);
        room.send(p, { t: 'money', v: p.money });
        room.broadcast({ t: 'kill', killer: p.id, killerName: p.name, victim: target.id, victimName: target.name, weapon, hs: part === 'head', reward });
        room.onPlayerDead(target);                       // v2.3：扣命 + 30 秒重生 + 通知
      }
      break;
    }
    // ══════════ v2.0：可破坏场景 / 搭建掩体（房间共享 + 广播给其他玩家）══════════
    case 'destr': {
      const id = String(msg.id || '');
      if (!id || id.length > 24 || !/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) return;
      const kind = String(msg.kind || '').slice(0, 12);
      room.destroyed.add(id);
      room.broadcast({ t: 'destr', id, kind }, p.id);
      break;
    }
    case 'build': {
      const id = String(msg.id || '');
      const bp = String(msg.bp || '');
      if (!/^c[a-z0-9]{4,16}$/.test(id)) return;
      if (!['sandbag', 'wood', 'concrete', 'steel'].includes(bp)) return;
      if (typeof msg.x !== 'number' || typeof msg.z !== 'number' || typeof msg.yaw !== 'number') return;
      const x = msg.x, z = msg.z, yaw = msg.yaw;
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 336 || Math.abs(z) > 336) return;   // v2.3：整座岛的空地都可搭建
      if (!Number.isFinite(yaw)) return;
      if (room.builds.has(id)) return;
      room.builds.set(id, { id, bp, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), by: p.id, name: p.name });
      room.broadcast({ t: 'build', id, bp, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), by: p.id, name: p.name }, p.id);
      break;
    }
    // ══════════ v1.8：载具位置联机同步（谁开谁上报，服务器记录占用者并转发给其他人）══════════
    case 'veh': {
      const id = String(msg.id || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
      if (!id || typeof msg.x !== 'number' || typeof msg.z !== 'number') return;
      const num = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
      const x = +num(msg.x, -346, 346).toFixed(2), y = +num(msg.y, -5, 140).toFixed(2), z = +num(msg.z, -346, 346).toFixed(2);
      let q = Array.isArray(msg.q) && msg.q.length === 4 ? msg.q.map(v => +num(v, -1.01, 1.01).toFixed(3)) : null;
      const act = msg.act === 'claim' ? 'claim' : msg.act === 'release' ? 'release' : 'pose';
      let cur = room.vehicles.get(id);
      if (!cur) { cur = { id, x, y, z, q: q || [0, 0, 0, 1], owner: '', ownerName: '', at: 0 }; room.vehicles.set(id, cur); }
      if (act === 'claim') {
        if (cur.owner && cur.owner !== p.id) {                       // 已被别人占着 → 拒绝
          room.send(p, { t: 'vehDeny', id, by: cur.ownerName || '其他玩家' });
          return;
        }
        cur.owner = p.id; cur.ownerName = p.name; cur.x = x; cur.y = y; cur.z = z; cur.q = q || cur.q; cur.at = Date.now();
        room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: p.id, ownerName: p.name, end: 0 });   // 含车主本人（作为「占用成功」确认）
        break;
      }
      if (cur.owner !== p.id) return;                              // 不是占用者不能改这辆车的位置
      if (act === 'release') {
        cur.x = x; cur.y = y; cur.z = z; cur.q = q || cur.q;
        const vx = +num(msg.vx, -60, 60).toFixed(2), vy = +num(msg.vy, -30, 30).toFixed(2), vz = +num(msg.vz, -60, 60).toFixed(2);
        cur.owner = ''; cur.ownerName = ''; cur.at = Date.now();
        room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: '', end: 1, vx, vy, vz }, p.id);
        break;
      }
      const now = Date.now();
      if (now - cur.at < 35) return;                               // 位置包限流（最快 ~28Hz）
      cur.x = x; cur.y = y; cur.z = z; if (q) cur.q = q; cur.at = now;
      room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: p.id, ownerName: p.name, spd: +num(msg.spd, 0, 60).toFixed(1), end: 0 }, p.id);
      break;
    }
    // ══════════ v1.6：联机警力（通缉等级广播 + 警察伤害服务器权威结算）══════════
    case 'wanted': {
      // 客户端本地警力系统算出的通缉等级（0~5）→ 服务器记下来并广播给全房间（所有人的警察都会去追捕）
      if (!p.alive) { if (p.wanted) { p.wanted = 0; room.broadcast({ t: 'wanted', id: p.id, name: p.name, w: 0 }); } return; }
      const w = Math.max(0, Math.min(5, Math.floor(Number(msg.w) || 0)));
      if (w === p.wanted) return;
      if (room.phase !== 'live') { p.wanted = 0; return; }      // 只有回合进行中才接受通缉
      p.wanted = w;
      room.broadcast({ t: 'wanted', id: p.id, name: p.name, w });
      if (w > 0) console.log(`[room ${room.id}] ★ ${p.name} 被通缉 ★${w}`);
      break;
    }
    case 'police_hit': {
      // 玩家被本地警员开枪命中 → 服务器校验（回合进行中 / 本人确有通缉 / 节流）后代为扣血并回发 hurt
      if (!p.alive) return;
      if (room.phase !== 'live') return;
      if (!(p.wanted > 0)) return;                               // 没被通缉的玩家不可能被警察打（防乱报）
      const nowP = Date.now();
      if (nowP - (p.lastPoliceHitAt || 0) < 220) return;         // 220ms 节流（警员开火间隔 0.62~1.12s）
      p.lastPoliceHitAt = nowP;
      let dmg = Math.max(1, Math.min(15, Math.round(Number(msg.dmg) || 0)));
      let armorLoss = 0;
      if (p.armor > 0) { armorLoss = Math.min(p.armor, Math.ceil(dmg * 0.5)); p.armor -= armorLoss; dmg -= armorLoss; }
      dmg = Math.max(0, dmg);
      p.hp = Math.max(0, p.hp - dmg);
      const cname = sanitizeName(msg.name || '警员');
      const fx = Number.isFinite(+msg.x) ? +msg.x : p.pos.x, fz = Number.isFinite(+msg.z) ? +msg.z : p.pos.z;
      room.send(p, {
        t: 'hurt', hp: p.hp, armor: p.armor, helmet: p.helmet,
        from: '', fromName: cname, dmg: Math.max(1, dmg), weapon: 'glock', hs: false, part: 'body', x: fx, z: fz,
      });
      if (p.hp <= 0 && p.alive) {
        p.score = Math.max(0, p.score - 1);
        room.broadcast({ t: 'kill', killer: '', killerName: cname, victim: p.id, victimName: p.name, weapon: 'glock', hs: false, reward: 0 });
        room.onPlayerDead(p);                            // v2.3：被警察打死同样扣命 + 30 秒重生
        console.log(`[room ${room.id}] 警员击倒了 ${p.name}（剩余 ${p.lives} 条命）`);
      }
      break;
    }
    case 'shoot': {
      // 仅用于给其他人播放枪声/枪口焰
      if (!p.alive) return;
      p.lastShotAt = Date.now();
      room.broadcast({ t: 'shot', id: p.id, weapon: String(msg.w || '').slice(0, 16) }, p.id);
      break;
    }
    case 'boom': {
      // 投掷物爆炸：只做视觉 / 致盲广播，伤害由投掷者客户端结算
      if (msg.x === undefined) return;
      room.broadcast({
        t: 'boom', kind: String(msg.kind || 'he').slice(0, 10), id: p.id,
        x: +msg.x, y: +msg.y, z: +msg.z,
      }, p.id);
      break;
    }
    case 'chat': {
      const text = String(msg.text || '').replace(/[\r\n]/g, ' ').trim().slice(0, 80);
      if (!text) return;
      const cmd = text.toLowerCase();
      if ((cmd === '/t' || cmd === '/ct') && (room.phase === 'waiting' || room.phase === 'end' || !p.alive)) {
        const nt = cmd === '/t' ? 'T' : 'CT';
        if (p.team !== nt) {
          p.team = nt;
          room.assignSpawns();
          room.broadcast({ t: 'roster', players: room.roster() });
          room.broadcast({ t: 'sys', text: `${p.name} 切换到了${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}` });
          if (p.alive) room.send(p, { t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw, reset: true, round: room.round, phase: room.phase });
        }
        return;
      }
      // v1.9：/role <id> 转职（等待期或阵亡时），/role 查看可选职业
      if (cmd === '/role' || cmd.startsWith('/role ')) {
        if (room.phase !== 'waiting' && room.phase !== 'end' && p.alive) { room.send(p, { t: 'sys', text: '只能在等待期或阵亡等待重生时转职' }); return; }
        const rid = text.slice(5).trim().toLowerCase();
        if (ROLE_WEAPONS[rid]) {
          p.role = rid;
          room.broadcast({ t: 'roster', players: room.roster() });
          room.broadcast({ t: 'sys', text: `${p.name} 转职为 ${ROLE_NAMES[rid]}` });
          room.send(p, { t: 'reroll', role: rid });
        } else {
          room.send(p, { t: 'sys', text: `可选职业：${Object.keys(ROLE_WEAPONS).map((k) => `${k} ${ROLE_NAMES[k]}`).join(' / ')}（例：/role sniper）` });
        }
        return;
      }
      room.broadcast({ t: 'chat', from: p.id, name: p.name, team: p.team, text });
      break;
    }
    case 'buy': {
      const item = String(msg.item || '');
      const price = PRICES[item];
      if (price === undefined) return;
      if (room.phase === 'waiting') return;           // v2.3：局内（含阵亡等待重生、结算展示）随时可买
      const need = TEAM_ONLY[item];
      if (need && need !== p.team) return;
      if (!roleAllows(p.role, item)) { room.send(p, { t: 'money', v: p.money, denied: `「${ROLE_NAMES[p.role] || '该职业'}」不能使用该武器` }); return; }   // v1.9：职业武器限制
      if (item === 'kevlar' && p.armor >= 100) return;
      if (item === 'helmet' && p.helmet) return;
      if (p.money < price) { room.send(p, { t: 'money', v: p.money, denied: '余额不足' }); return; }
      p.money -= price;
      if (item === 'kevlar') { p.armor = 100; }
      if (item === 'helmet') { p.armor = 100; p.helmet = true; }
      room.send(p, { t: 'money', v: p.money });
      room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive });
      room.send(p, { t: 'bought', item });
      break;
    }
    case 'spend': {
      // v1.2 物品商店：客户端购买道具时扣款（道具由客户端背包管理）
      const amt = Math.max(0, Math.min(20000, Math.round(Number(msg.amt) || 0)));
      if (!amt) return;
      if (p.money < amt) { room.send(p, { t: 'money', v: p.money, denied: '余额不足' }); return; }
      p.money -= amt;
      room.send(p, { t: 'money', v: p.money });
      break;
    }
    case 'earn': {
      // v1.2 物品回收 / 出售：客户端出售物品后加钱（单次上限 20000）
      const amt = Math.max(0, Math.min(20000, Math.round(Number(msg.amt) || 0)));
      if (!amt) return;
      p.money += amt;
      room.send(p, { t: 'money', v: p.money });
      break;
    }
    case 'heal': {
      // v1.2 医疗物品 / 防弹插板：限幅回复生命与护甲（400ms 节流）
      if (!p.alive) return;
      const nowH = Date.now();
      if (p.lastHealAt && nowH - p.lastHealAt < 400) return;
      p.lastHealAt = nowH;
      const hpAdd = Math.max(0, Math.min(100, Math.round(Number(msg.hp) || 0)));
      const arAdd = Math.max(0, Math.min(100, Math.round(Number(msg.armor) || 0)));
      p.hp = Math.min(100, p.hp + hpAdd);
      p.armor = Math.min(100, p.armor + arAdd);
      room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive });
      break;
    }
    case 'team': {
      // v2.3：仅允许在等待期 / 阵亡等待重生时换队（活着时换队会瞬移，禁止）
      if ((room.phase === 'waiting' || !p.alive) && (msg.team === 'T' || msg.team === 'CT') && msg.team !== p.team) {
        p.team = msg.team;
        room.assignSpawns();
        room.broadcast({ t: 'roster', players: room.roster() });
      }
      break;
    }
    // ══════════ v2.3：门禁门（客户端刷卡成功后上报，服务器校验位置并广播给全房间）══════════
    case 'door': {
      const id = String(msg.id || '');
      if (!/^[a-z0-9_]{3,20}$/.test(id)) return;
      if (room.doors.has(id)) return;
      const DOORS = { door_armory: { x: 260, z: 42 } };       // 已知门禁门坐标（军械库 · 金库）
      const d = DOORS[id]; if (!d) return;
      if (Math.hypot(p.pos.x - d.x, p.pos.z - d.z) > 6) return;
      if (!p.alive) return;
      room.doors.add(id);
      room.broadcast({ t: 'door', id, by: p.name });
      console.log(`[room ${room.id}] ${p.name} 刷开了 ${id}`);
      break;
    }
    // ══════════ v2.3：死亡掉落盒（死者客户端上报背包 → 服务器生成盒子并广播；摸完才消失）══════════
    case 'boxDrop': {
      if (p.alive || room.phase === 'waiting') return;
      if (room.boxes.size >= BOX_LIMIT) return;
      const items = sanitizeItems(msg.items);
      if (!items.length) return;
      const x = num(msg.x, -346, 346), y = num(msg.y, -40, 140), z = num(msg.z, -346, 346);
      if (Math.hypot(x - p.pos.x, z - p.pos.z) > 8) return;      // 盒子必须掉在尸体附近
      if (Math.abs(y - (p.pos.y || 0)) > 6) return;              // v2.5：且必须在同一层（地下掉盒不能掉到地上）
      const id = 'db' + (room.nextBox++).toString(36) + newId().slice(0, 3);
      const box = { id, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), yaw: +num(msg.yaw, -7, 7).toFixed(2), items, owner: p.name, at: Date.now() };
      room.boxes.set(id, box);
      room.broadcast({ t: 'box', act: 'add', ...box });
      break;
    }
    case 'boxTake': {
      const id = String(msg.id || '');
      const box = room.boxes.get(id); if (!box) return;
      if (Math.hypot(p.pos.x - box.x, p.pos.z - box.z) > 4) return;     // 得站在盒子旁边才能摸
      if (Math.abs((p.pos.y || 0) - (box.y || 0)) > 3.5) return;         // v2.5：同一层（地上 / 地下不同层不能隔空摸盒）
      const item = String(msg.item || '').slice(0, 24);
      const n = Math.max(1, Math.min(99, Math.round(Number(msg.n) || 0)));
      const it = box.items.find(x => x.id === item);
      if (it) {
        it.n -= Math.min(n, it.n);
        if (it.n <= 0) box.items.splice(box.items.indexOf(it), 1);
      }
      const gone = box.items.length === 0;
      if (gone) room.boxes.delete(id);
      room.broadcast({ t: 'box', act: 'take', id, by: p.id, byName: p.name, taken: item, n, items: box.items.slice(), gone });
      break;
    }
    // ══════════ v2.3：共享容器物资（全服统一 —— 同一容器全房间看到同一份清单，拿一件少一件）══════════
    case 'lootState': {
      const cid = String(msg.cid || '');
      if (!/^[A-Za-z0-9_\-]{2,28}$/.test(cid)) return;
      const ep = Math.max(0, Math.min(9999, msg.ep | 0));
      const items = sanitizeItems(msg.items);
      const cur = room.loot.get(cid);
      const nowL = Date.now();
      if (cur) {
        const resync = () => room.send(p, { t: 'lootState', cid, items: cur.items, ep: cur.ep, ts: cur.t });   // v2.3：拒绝时把权威状态回发给请求者（客户端 onNetLoot 自动纠正）
        if (ep < cur.ep) { resync(); return; }
        if (ep === cur.ep) {
          if (cur.items.length === 0 && items.length > 0) { resync(); return; }   // 同一轮：已空不能凭空再出现
          const oldN = cur.items.reduce((a, b) => a + b.n, 0), newN = items.reduce((a, b) => a + b.n, 0);
          if (newN > oldN) { resync(); return; }                                  // 同一轮：只能越拿越少
          if (items.some(it => { const o = cur.items.find(x => x.id === it.id); return !o || it.n > o.n; })) { resync(); return; }
        } else { resync(); return; }      // v2.3：同一局内 ep 只能不变（拿一件少一件）；物资只在新一局开始（服务器清空 room.loot）后从 ep 0 重新开始
      } else if (ep !== 0) return;
      if (!cur && room.loot.size >= 600) room.loot.delete(room.loot.keys().next().value);
      const rec = { items, ep, t: nowL };
      room.loot.set(cid, rec);
      room.broadcast({ t: 'lootState', cid, items, ep, ts: rec.t }, p.id);      // 注意：时间戳字段叫 ts（t 是消息类型）
      break;
    }
    case 'ping': {
      room.send(p, { t: 'pong', c: msg.c });
      break;
    }
    case 'leave': {
      ws.close();
      break;
    }
  }
}

function onClose(ws) {
  if (!ws.playerId || !ws.roomId) return;
  const room = rooms.get(ws.roomId);
  if (!room) return;
  const p = room.players.get(ws.playerId);
  if (p) {
    room.players.delete(p.id);
    room.releaseVehicles(p.id);                        // v1.8：释放他正开着的载具
    room.broadcast({ t: 'sys', text: `${p.name} 离开了房间` });
    room.broadcast({ t: 'roster', players: room.roster() });
    console.log(`[room ${room.id}] - ${p.name} 剩余 ${room.players.size} 人`);
    if (room.players.size === 0) {
      rooms.delete(room.id);
      console.log(`[room ${room.id}] 房间已关闭`);
    } else if (room.phase === 'live') {
      room.tickRoom(0);   // 立即重新判定回合胜负
    }
  }
}

/* ---------------------------------- 启动 ---------------------------------- */

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400); return res.end(); }

  if (u.pathname === '/api/info') {
    const body = JSON.stringify({ ips: lanIPs(), port: PORT, rooms: [...rooms.values()].map(r => ({ id: r.id, players: r.players.size, phase: r.phase })), time: Date.now() });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(body);
  }

  let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  // 静态文件路径：v2.6 改成 path.relative 判定（Windows 下盘符大小写 / 反斜杠不会误判，也挡住 public2 这类同前缀目录越权）
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  const rel = path.relative(PUBLIC_DIR, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); return res.end('Forbidden'); }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': st.size,
    });
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.ip = normIp(req && req.socket ? req.socket.remoteAddress : '');   // v2.4：记录来源 IP（同 IP 一局只能进一次）
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (data) => onMessage(ws, data.toString()));
  ws.on('close', () => onClose(ws));
  ws.on('error', () => {});
});

// 每 50ms 驱动所有房间
setInterval(() => {
  const dt = TICK_MS / 1000;
  for (const room of rooms.values()) room.tickRoom(dt);
}, TICK_MS);

// 心跳检测（清理僵尸连接）
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { try { ws.terminate(); } catch (e) {} continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 15000);

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIPs();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════════════╗');
  console.log('  ║     CS3D · 局域网对战  服务器已启动 (v2.5)         ║');
  console.log('  ╚══════════════════════════════════════════════════════╝');
  console.log(`  本机访问:   http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  局域网访问: http://${ip}:${PORT}   (同一 Wi-Fi 下的设备用这个)`);
  if (ips.length === 0) console.log('  （未检测到局域网 IP，请确认电脑已连接 Wi-Fi/网线）');
  console.log(`  房间：所有玩家进入同一个房间地址即可（默认 main，可自定义房间名）`);
  console.log('');
});