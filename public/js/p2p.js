// ══════════════════════════════════════════════════════════════════════════════
// v3.2 · P2P 直连网络层（WebRTC DataChannel 网状连接 · 房间当信令聊天室）
//
//   信令：offer / answer / ICE candidate 用 { t:'rtc', to, kind, sid, data } 发给服务器，
//         服务器按房间定向转发给目标玩家 —— 也就是「用房间（聊天室）做信令通道」。
//   拓扑：房间里所有开启 P2P 的玩家两两直连（mesh）；玩家 id 较小的一方主动发 offer，避免双方撞车。
//   通道：'state'    → ordered:false + maxRetransmits:0（不可靠 · 无序，20Hz 位置 / 状态直发，丢包不排队）
//         'reliable' → 可靠有序（对等端 ping/pong 测 RTT、事件消息）
//   回退：P2P 连不上 / 超时时，服务器 15Hz 快照照常工作；remote.js 只在 P2P 数据新鲜时优先用 P2P。
//   局域网 / 同一 Wi-Fi：纯 host candidate 即可直连，不需要 STUN / TURN，不需要外网。
// ══════════════════════════════════════════════════════════════════════════════
export class P2PManager {
  constructor(opts = {}) {
    this.net = null;
    this.myId = '';
    this.enabled = false;
    this.onState = opts.onState || null;     // (fromId, msg) => {} —— 收到对等端直发的状态
    this.onStatus = opts.onStatus || null;   // (peerId, state) => {}
    this.iceServers = opts.iceServers || []; // 局域网直连不需要 STUN；要跨网段可传 [{urls:'stun:...'}]
    this.peers = new Map();                  // peerId -> { id, name, pc, state, stateCh, relCh, sid, ... }
    this.pendingIce = new Map();             // 还没 setRemoteDescription 时先缓存 ICE
    this.stats = { sent: 0, recv: 0, txBytes: 0, rxBytes: 0, pings: 0, pongs: 0, opens: 0, fails: 0 };
    this._lastPing = 0;
    this._lastPrune = 0;
    this.available = (typeof RTCPeerConnection !== 'undefined');
  }

  setNet(net) { this.net = net; return this; }

  setEnabled(on) {
    on = !!on && this.available;
    if (this.enabled === on) return on;
    this.enabled = on;
    if (!on) this.closeAll();
    return this.enabled;
  }

  // 入场 / 续接席位后由 main.js 调用；id 没变（断线重连复用同一玩家 id）时保留已有 P2P 连接
  setMyId(id) {
    id = id || '';
    if (id === this.myId) return;
    this.myId = id;
    this.closeAll();
  }

  // 玩家列表变化（roster 广播）→ 建立 / 关闭 mesh 连接
  updateRoster(players) {
    if (!this.enabled || !this.myId) return;
    const want = new Map();
    for (const p of players || []) {
      if (!p || p.id === this.myId) continue;
      if (p.p2p) want.set(p.id, p);          // 对方也开启了 P2P
    }
    for (const id of [...this.peers.keys()]) if (!want.has(id)) this._closePeer(id, true);
    for (const [id, p] of want) {
      const pr = this.peers.get(id);
      if (pr) {
        pr.name = p.name || pr.name;
        // 对端掉线后换名重连？不处理；失败 / 丢失的对等端由 tick 定时重试
        continue;
      }
      if (String(this.myId) < String(id)) this._createPeer(id, p, true);   // 只有 id 较小的一方发 offer
    }
  }

  _signal(to, kind, data, sid) {
    if (!this.net) return;
    this.net.send({ t: 'rtc', to, kind, sid: sid || '', data });
  }

  _createPeer(id, info, initiator) {
    this._closePeer(id, false);
    let pc;
    try { pc = new RTCPeerConnection({ iceServers: this.iceServers }); } catch (e) { return null; }
    const pr = {
      id, name: (info && info.name) || '', pc, initiator, state: 'connecting',
      stateCh: null, relCh: null,
      sid: (initiator ? 'o' : 'a') + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
      lastRecv: 0, lastPing: 0, rtt: 0, sent: 0, recv: 0, retries: 0, lostAt: 0, createdAt: performance.now(),
    };
    this.peers.set(id, pr);
    this.pendingIce.delete(id);

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      let c; try { c = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate; } catch (err) { return; }
      this._signal(id, 'ice', c, pr.sid);
    };
    pc.onconnectionstatechange = () => {
      if (!this.peers.has(id) || this.peers.get(id) !== pr) return;
      const st = pc.connectionState;
      if (st === 'failed' || st === 'disconnected' || st === 'closed') {
        if (pr.state === 'open') {
          pr.state = (st === 'failed' ? 'failed' : 'lost');
          pr.lostAt = performance.now();
          if (st === 'failed') this.stats.fails++;
          if (this.onStatus) this.onStatus(id, pr.state);
        }
      }
    };

    if (initiator) {
      try {
        const dcS = pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
        this._attachChannel(pr, dcS);
        const dcR = pc.createDataChannel('reliable', { ordered: true });
        this._attachChannel(pr, dcR);
      } catch (e) {}
      pc.createOffer()
        .then((off) => pc.setLocalDescription(off))
        .then(() => { if (pc.localDescription) this._signal(id, 'offer', { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, pr.sid); })
        .catch(() => {});
    } else {
      pc.ondatachannel = (e) => this._attachChannel(pr, e.channel);
    }
    return pr;
  }

  _attachChannel(pr, dc) {
    if (!dc) return;
    if (dc.label === 'reliable') pr.relCh = dc; else pr.stateCh = dc;
    dc.onopen = () => {
      if (!this.peers.has(pr.id) || this.peers.get(pr.id) !== pr) return;
      if (pr.state !== 'open') {
        pr.state = 'open';
        pr.lastRecv = performance.now();
        pr.retries = 0;
        this.stats.opens++;
        if (this.onStatus) this.onStatus(pr.id, 'open');
      }
    };
    dc.onclose = () => {
      if (!this.peers.has(pr.id) || this.peers.get(pr.id) !== pr) return;
      if (pr.state === 'open') { pr.state = 'lost'; pr.lostAt = performance.now(); if (this.onStatus) this.onStatus(pr.id, 'lost'); }
    };
    dc.onmessage = (e) => this._onChannelMsg(pr, dc, e.data);
  }

  _onChannelMsg(pr, dc, data) {
    const now = performance.now();
    pr.lastRecv = now;
    let m; try { m = typeof data === 'string' ? JSON.parse(data) : JSON.parse(new TextDecoder().decode(data)); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 's') {
      pr.recv++;
      this.stats.recv++;
      this.stats.rxBytes += (typeof data === 'string' ? data.length : 0);
      if (this.onState) this.onState(pr.id, m);
    } else if (m.t === 'ping') {
      try { dc.send(JSON.stringify({ t: 'pong', c: m.c })); } catch (e) {}
      this.stats.pongs++;
    } else if (m.t === 'pong') {
      pr.rtt = Math.max(0, Math.round(now - m.c));
      this.stats.pings++;
    }
  }

  // 服务器转发的房间信令（net.on('rtc')）
  handleSignal(m) {
    if (!this.enabled || !m || !m.from || m.from === this.myId) return;
    const from = m.from;
    let pr = this.peers.get(from);
    if (m.kind === 'offer') {
      // 对端（id 较小的一方）发起新连接：按对方 offer 重建应答端
      pr = this._createPeer(from, { name: m.fromName }, false);
      if (!pr) return;
      const pc = pr.pc;
      pc.setRemoteDescription(m.data)
        .then(() => pc.createAnswer())
        .then((ans) => pc.setLocalDescription(ans))
        .then(() => { if (pc.localDescription) this._signal(from, 'answer', { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, pr.sid); })
        .catch(() => {});
      this._flushIce(pr);
    } else if (m.kind === 'answer') {
      if (!pr || !pr.pc) return;
      pr.pc.setRemoteDescription(m.data).then(() => this._flushIce(pr)).catch(() => {});
    } else if (m.kind === 'ice') {
      if (!pr || !pr.pc) { return; }
      this._addIce(pr, m.data);
    } else if (m.kind === 'bye') {
      this._closePeer(from, false);
    }
  }

  _addIce(pr, cand) {
    if (!pr || !pr.pc || !cand) return;
    if (!pr.pc.remoteDescription) {
      if (!this.pendingIce.has(pr.id)) this.pendingIce.set(pr.id, []);
      this.pendingIce.get(pr.id).push(cand);
      return;
    }
    try { pr.pc.addIceCandidate(cand).catch(() => {}); } catch (e) {}
  }
  _flushIce(pr) {
    const list = this.pendingIce.get(pr.id);
    if (!list || !pr || !pr.pc || !pr.pc.remoteDescription) return;
    this.pendingIce.delete(pr.id);
    for (const c of list) { try { pr.pc.addIceCandidate(c).catch(() => {}); } catch (e) {} }
  }

  // 每帧调用（内部限频 1 秒）：对等端保活 + RTT ping + 失败重试 + 过期清理
  tick(now) {
    if (!this.enabled || !this.myId) return;
    if (now - this._lastPing > 1000) {
      this._lastPing = now;
      for (const pr of this.peers.values()) {
        if (pr.state === 'open') {
          const c = pr.relCh && pr.relCh.readyState === 'open' ? pr.relCh : (pr.stateCh && pr.stateCh.readyState === 'open' ? pr.stateCh : null);
          if (c) { try { c.send(JSON.stringify({ t: 'ping', c: now })); } catch (e) {} }
          if (pr.lastRecv && now - pr.lastRecv > 8000) {
            pr.state = 'lost'; pr.lostAt = now;
            if (this.onStatus) this.onStatus(pr.id, 'lost');
          }
        }
      }
    }
    if (now - this._lastPrune > 2500) {
      this._lastPrune = now;
      for (const [id, pr] of [...this.peers]) {
        const age = now - (pr.lostAt || pr.createdAt);
        if (pr.state === 'connecting' && now - pr.createdAt > 12000) {
          // 连接超时：如果是发起方 → 重试（最多 3 次），否则丢弃等对方重发 offer
          if (pr.initiator && pr.retries < 3) { pr.retries++; this._createPeer(id, { name: pr.name }, true); }
          else if (!pr.initiator) this._closePeer(id, false);
        } else if ((pr.state === 'lost' || pr.state === 'failed') && age > 4000) {
          if (pr.initiator && pr.retries < 3) { pr.retries++; this._createPeer(id, { name: pr.name }, true); }
          else this._closePeer(id, false);
        }
      }
    }
  }

  // 发送本机状态给所有已连通的 P2P 对等端（走不可靠无序的 state 通道）
  sendState(obj) {
    if (!this.enabled || !this.myId) return 0;
    let n = 0;
    const s = JSON.stringify({ t: 's', id: this.myId, ...obj });
    for (const pr of this.peers.values()) {
      if (pr.state !== 'open') continue;
      const dc = pr.stateCh;
      if (!dc || dc.readyState !== 'open') continue;
      try { dc.send(s); pr.sent++; this.stats.sent++; this.stats.txBytes += s.length; n++; } catch (e) {}
    }
    return n;
  }

  _closePeer(id, sayBye) {
    const pr = this.peers.get(id);
    if (!pr) return;
    this.peers.delete(id);
    this.pendingIce.delete(id);
    if (sayBye) { try { this._signal(id, 'bye', null, pr.sid); } catch (e) {} }
    try { if (pr.stateCh) pr.stateCh.close(); } catch (e) {}
    try { if (pr.relCh) pr.relCh.close(); } catch (e) {}
    try { if (pr.pc) pr.pc.close(); } catch (e) {}
    if (this.onStatus) this.onStatus(id, 'closed');
  }

  closeAll() {
    for (const id of [...this.peers.keys()]) this._closePeer(id, true);
    this.peers.clear();
    this.pendingIce.clear();
  }

  openCount() { let n = 0; for (const pr of this.peers.values()) if (pr.state === 'open') n++; return n; }

  statsSummary() {
    const peers = [];
    for (const pr of this.peers.values()) peers.push({ id: pr.id, name: pr.name, state: pr.state, rtt: pr.rtt, sent: pr.sent, recv: pr.recv });
    return { enabled: this.enabled, available: this.available, myId: this.myId, peers, open: this.openCount(), total: this.peers.size, stats: { ...this.stats } };
  }
}