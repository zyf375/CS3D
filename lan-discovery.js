'use strict';
/*
 * CS3D · v3.3 局域网节点发现（每台电脑装同一个客户端，互相发现房间）
 *  - UDP 45654 广播 + 组播 239.255.61.33，每 2 秒广播一次本机节点信息：
 *      { m:'cs3d-beacon', v:1, nodeId, name, port, ver, ips:[...], rooms:[{id,players,specs,phase,round,mode}] }
 *  - 收到其他电脑的广播 → 记入 nodes 表（按 nodeId 去重），并用 HTTP GET /api/info 探测一次拿到实时房间列表与 ping 毫秒
 *  - 对外暴露： start() / announceSoon() / list() / self() / stop()
 *  - 可用环境变量：CS3D_LAN_PORT（UDP 端口，默认 45654）、CS3D_LAN=0 关闭发现、CS3D_NODE_NAME 节点显示名（默认主机名）
 */
const dgram = require('dgram');
const http = require('http');
const os = require('os');

const GROUP = '239.255.61.33';
const UDP_PORT = +(process.env.CS3D_LAN_PORT || 45654);
const BEACON_MS = 2000;          // 每 2 秒广播一次
const STALE_MS = 8000;           // 8 秒没再收到广播 → 认为该电脑下线
const PROBE_EVERY = 4000;        // 每 4 秒 HTTP 探测一遍（拿实时房间 + ping）
const PROBE_TIMEOUT = 1000;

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

function probeInfo(ip, port, cb) {
  const t0 = Date.now();
  const req = http.get({ host: ip, port, path: '/api/info', timeout: PROBE_TIMEOUT }, (res) => {
    let buf = '';
    res.setEncoding('utf8');
    res.on('data', (c) => { if (buf.length < 16384) buf += c; });
    res.on('end', () => {
      let data = null;
      try { data = JSON.parse(buf); } catch (e) {}
      cb(data ? { ok: true, ping: Math.max(1, Date.now() - t0), data } : { ok: false });
    });
  });
  req.on('timeout', () => { req.destroy(); cb({ ok: false }); });
  req.on('error', () => cb({ ok: false }));
}

class LanDiscovery {
  constructor(opts = {}) {
    this.nodeId = opts.nodeId || Math.random().toString(16).slice(2, 10);
    this.name = opts.name || process.env.CS3D_NODE_NAME || os.hostname() || 'CS3D 电脑';
    this.httpPort = opts.httpPort || 8090;
    this.version = opts.version || '3.3';
    this.getRooms = opts.getRooms || (() => []);
    this.onLog = opts.onLog || (() => {});
    this.udpPort = opts.udpPort || UDP_PORT;
    this.enabled = process.env.CS3D_LAN !== '0' && opts.enabled !== false;
    this.nodes = new Map();         // nodeId -> { nodeId, name, ip, ips, port, ver, rooms, seen, pingMs, lastProbe, probing }
    this.sock = null;
    this.timer = null;
    this.probeTimer = null;
    this._annT = null;
    this._closed = false;
  }

  self() {
    return {
      nodeId: this.nodeId, name: this.name, port: this.httpPort, version: this.version,
      ips: lanIPs(), udpPort: this.udpPort, discovery: !!this.sock, rooms: this.getRooms(),
    };
  }

  packet() {
    return JSON.stringify({
      m: 'cs3d-beacon', v: 1, nodeId: this.nodeId, name: this.name, port: this.httpPort,
      ver: this.version, ips: lanIPs(), rooms: this.getRooms(),
    });
  }

  _send(buf, addr) {
    if (!this.sock) return;
    try { this.sock.send(buf, 0, buf.length, this.udpPort, addr, () => {}); } catch (e) {}
  }

  // 立即广播（房间变化时调用；150ms 去抖）
  announceSoon() {
    if (!this.sock || this._annT) return;
    this._annT = setTimeout(() => { this._annT = null; this.announce(); }, 150);
    if (this._annT.unref) this._annT.unref();
  }

  announce() {
    if (!this.sock || this._closed) return;
    const buf = Buffer.from(this.packet(), 'utf8');
    this._send(buf, GROUP);            // 组播（同网段多播组）
    this._send(buf, '255.255.255.255'); // 全网广播
    this._send(buf, '127.0.0.1');       // 本机回环（同一台电脑跑多个节点 / 自动化测试）
  }

  start() {
    if (!this.enabled) { this.onLog('局域网发现已关闭（CS3D_LAN=0）'); return; }
    let sock;
    try { sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (e) { this.onLog('UDP 套接字创建失败：' + e.message); return; }
    this.sock = sock;
    sock.on('error', (e) => {
      this.onLog('UDP 发现套接字错误（已忽略，游戏不受影响）：' + e.message);
      try { sock.close(); } catch (e2) {}
      if (this.sock === sock) this.sock = null;
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      if (this.probeTimer) { clearInterval(this.probeTimer); this.probeTimer = null; }
    });
    sock.on('message', (buf, rinfo) => this._onMessage(buf, rinfo));
    sock.bind(this.udpPort, '0.0.0.0', () => {
      try { sock.setBroadcast(true); } catch (e) {}
      try { sock.setMulticastTTL(2); } catch (e) {}
      try { sock.setMulticastLoopback(true); } catch (e) {}
      for (const ip of lanIPs()) { try { sock.addMembership(GROUP, ip); } catch (e) {} }
      try { sock.addMembership(GROUP); } catch (e) {}
      this.announce();
      this.timer = setInterval(() => this.announce(), BEACON_MS);
      this.probeTimer = setInterval(() => this.probeAll(), PROBE_EVERY);
      this.probeAll();
      this.onLog(`局域网发现已启动：UDP ${this.udpPort}（广播 255.255.255.255 + 组播 ${GROUP}），节点「${this.name}」ID ${this.nodeId}`);
    });
  }

  _onMessage(buf, rinfo) {
    let msg;
    try { msg = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
    if (!msg || msg.m !== 'cs3d-beacon' || !msg.nodeId || msg.nodeId === this.nodeId) return;
    const port = +msg.port || 0;
    if (!port) return;
    // 优先用对方自报的局域网 IP（同机多节点时 rinfo.address 是 127.0.0.1，对方 ips[0] 才是可访问地址）
    const ip = (Array.isArray(msg.ips) && msg.ips[0]) || rinfo.address;
    const now = Date.now();
    let n = this.nodes.get(msg.nodeId);
    if (!n) {
      n = { nodeId: msg.nodeId, name: String(msg.name || 'CS3D 电脑').slice(0, 28), ip, ips: Array.isArray(msg.ips) ? msg.ips.slice(0, 6) : [], port,
        ver: msg.ver || '', rooms: [], seen: now, pingMs: null, lastProbe: 0, probing: false };
      this.nodes.set(msg.nodeId, n);
      this.onLog(`发现局域网电脑：${n.name} @ ${n.ip}:${n.port}`);
    }
    n.name = String(msg.name || n.name).slice(0, 28);
    n.port = port;
    n.ips = Array.isArray(msg.ips) ? msg.ips.slice(0, 6) : n.ips;
    if (!(Array.isArray(msg.ips) && msg.ips[0]) && rinfo.address && rinfo.address !== '127.0.0.1') n.ip = rinfo.address;
    n.ver = msg.ver || n.ver;
    n.seen = now;
    if (Array.isArray(msg.rooms)) n.rooms = msg.rooms.slice(0, 24).map((r) => ({
      id: String(r.id || 'main').slice(0, 16), players: r.players | 0, specs: r.specs | 0, phase: String(r.phase || 'waiting'),
      round: r.round | 0, mode: String(r.mode || 'classic'),
    }));
    // 第一次见到 / 每次收到广播时，顺便测一次 HTTP 延迟 + 拿权威房间列表
    if (!n.probing && now - n.lastProbe > PROBE_EVERY - 500) this._probe(n);
  }

  _probe(n) {
    if (n.probing) return;
    n.probing = true; n.lastProbe = Date.now();
    probeInfo(n.ip, n.port, (r) => {
      n.probing = false;
      if (this._closed) return;
      if (r.ok && r.data) {
        n.pingMs = r.ping;
        n.seen = Date.now();
        n.ver = r.data.version || n.ver;
        n.name = (r.data.lan && r.data.lan.name) || n.name;
        if (Array.isArray(r.data.rooms)) n.rooms = r.data.rooms.slice(0, 24).map((x) => ({
          id: String(x.id || 'main').slice(0, 16), players: x.players | 0, specs: x.specs | 0, phase: String(x.phase || 'waiting'),
          round: x.round | 0, mode: String(x.mode || 'classic'),
        }));
      }
    });
  }

  probeAll() {
    for (const n of this.nodes.values()) this._probe(n);
  }

  // 当前发现到的其他电脑节点（顺手清理下线超时的）
  list() {
    const now = Date.now();
    const out = [];
    for (const [id, n] of [...this.nodes]) {
      if (now - n.seen > STALE_MS) { this.nodes.delete(id); continue; }
      out.push({
        nodeId: n.nodeId, name: n.name, ip: n.ip, port: n.port, ver: n.ver, ping: n.pingMs,
        age: Math.max(0, now - n.seen), rooms: n.rooms.map((r) => ({ ...r })),
      });
    }
    out.sort((a, b) => (b.rooms.length - a.rooms.length) || ((a.ping || 999) - (b.ping || 999)));
    return out;
  }

  stop() {
    this._closed = true;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.probeTimer) { clearInterval(this.probeTimer); this.probeTimer = null; }
    if (this._annT) { clearTimeout(this._annT); this._annT = null; }
    if (this.sock) { try { this.sock.close(); } catch (e) {} this.sock = null; }
  }
}

module.exports = { LanDiscovery, UDP_PORT, GROUP, lanIPs };