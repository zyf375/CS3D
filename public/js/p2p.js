// ══════════════════════════════════════════════════════════════════════════════
// v3.2 · P2P 直连网络层（WebRTC DataChannel 网状连接 · 房间当信令聊天室）
// v4.24 · P2P 3.0「更稳 · 更人性化」：
//   - 目标集合 want：只要对方还在房间里且开着 P2P，就会一直被重试（指数退避 1.5s→12s），不再「试 3 次就永久放弃」
//   - 两条恢复路线：连接假死 / disconnected → 先 pc.restartIce() 复用同一条连接快速恢复；failed 才整条重建
//   - 双向兜底发起：id 较小的一方先发 offer；id 较大的一方 3 秒内没等到 offer 也会主动发起（防单向信令丢失死锁）
//   - offer 撞车（glare）消解：id 较大的一方让路（接受对方 offer），id 较小的一方 4 秒内坚持自己的 offer
//   - 状态通道背压：对等端接收缓冲堆积（bufferedAmount > 48KB）时丢弃这一帧状态，避免队列越积越卡
//   - 状态消息带序号：统计每个对等端的丢包率（丢帧估算）
//   - ICE 候选类型统计（host / srflx / relay）+ 最后一次错误原因，供「🩺 网络诊断」显示
//   - 房间信令 gone：目标已离开房间 → 立刻清理该对等端，不再干等 12 秒超时
//   - 对外接口：forceRebuild(id?) / rebuildAll() / setStun(on) / diagnose() / report()
//
//   信令：offer / answer / ICE candidate 用 { t:'rtc', to, kind, sid, data } 发给服务器，
//         服务器按房间定向转发给目标玩家 —— 也就是「用房间（聊天室）做信令通道」。
//   拓扑：房间里所有开启 P2P 的玩家两两直连（mesh）；玩家 id 较小的一方优先主动发 offer。
//   通道：'state'    → ordered:false + maxRetransmits:0（不可靠 · 无序，20Hz 位置 / 状态直发，丢包不排队）
//         'reliable' → 可靠有序（对等端 ping/pong 测 RTT、事件消息）
//   回退：P2P 连不上 / 超时时，服务器 10Hz 快照照常工作；remote.js 只在 P2P 数据新鲜时优先用 P2P。
//   局域网 / 同一 Wi-Fi：纯 host candidate 即可直连，不需要 STUN / TURN，不需要外网；
//         跨网段 / 跨路由时可在菜单勾选「跨网段增强（STUN）」。
// ══════════════════════════════════════════════════════════════════════════════
const STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun.qq.com:3478',
  'stun:stun.miwifi.com:3478',
];
const RETRY_DELAYS = [1500, 2000, 3000, 5000, 8000, 12000];   // 退避序列（ms），到顶后固定 12 秒一次，永不放弃

export class P2PManager {
  constructor(opts = {}) {
    this.net = null;
    this.myId = '';
    this.enabled = false;
    this.onState = opts.onState || null;     // (fromId, msg) => {} —— 收到对等端直发的状态
    this.onStatus = opts.onStatus || null;   // (peerId, state, info) => {}  state: connecting/open/lost/retry/closed
    this.stunOn = !!opts.stun;               // v4.24：跨网段增强（STUN）开关
    this.iceServers = opts.iceServers || []; // 手工指定的 ICE 服务器（局域网直连不需要）
    this.want = new Map();                   // v4.24：期望直连的对等端 id -> { id, name, since }
    this.peers = new Map();                  // peerId -> { id, name, pc, state, stateCh, relCh, sid, ... }
    this.pendingIce = new Map();             // 还没 setRemoteDescription 时先缓存 ICE
    this.stats = {
      sent: 0, recv: 0, txBytes: 0, rxBytes: 0, pings: 0, pongs: 0, opens: 0, fails: 0,
      rebuilt: 0, iceRestarts: 0, glare: 0, backpressured: 0, lostStates: 0, goneSignals: 0,
    };
    this._lastPing = 0;
    this._lastPrune = 0;
    this._lastSlow = 0;
    this.available = (typeof RTCPeerConnection !== 'undefined');
    this.version = 2;                        // 能力宣告：v4.24 起 P2P 协议 v2
  }

  setNet(net) { this.net = net; return this; }

  setEnabled(on) {
    on = !!on && this.available;
    if (this.enabled === on) return on;
    this.enabled = on;
    if (!on) { this.want.clear(); this.closeAll(); }
    return this.enabled;
  }

  // v4.24：跨网段增强（STUN）开关 —— 已建好的连接不受影响，新握手会带上 STUN 候选
  setStun(on) { this.stunOn = !!on; }
  _servers() {
    const s = [...this.iceServers];
    if (this.stunOn) s.push({ urls: STUN_URLS.slice() });
    return s.length ? s : undefined;
  }

  // 入场 / 续接席位后由 main.js 调用；id 没变（断线重连复用同一玩家 id）时保留已有 P2P 连接
  setMyId(id) {
    id = id || '';
    if (id === this.myId) return;
    this.myId = id;
    this.want.clear();
    this.closeAll();
  }

  // 玩家列表变化（roster 广播）→ 更新期望集合，建立 / 关闭 mesh 连接
  updateRoster(players) {
    if (!this.enabled || !this.myId) return;
    const now = performance.now();
    const seen = new Set();
    for (const p of players || []) {
      if (!p || p.id === this.myId || !p.p2p) continue;
      seen.add(p.id);
      const w = this.want.get(p.id);
      if (w) { w.name = p.name || w.name; continue; }
      this.want.set(p.id, { id: p.id, name: p.name || '', since: now });
    }
    // 对方走了 / 关掉了 P2P（或改观战）→ 立刻收掉
    for (const id of [...this.want.keys()]) if (!seen.has(id)) { this.want.delete(id); this._closePeer(id, true); }
    // 新看到的目标：id 较小的一方立刻发 offer；id 较大的一方交给 tick 兜底（3 秒没等到 offer 也发起）
    for (const [id, w] of this.want) {
      if (this.peers.has(id)) continue;
      if (String(this.myId) < String(id)) this._createPeer(id, { name: w.name }, true);
    }
  }

  _signal(to, kind, data, sid) {
    if (!this.net) return false;
    return this.net.send({ t: 'rtc', to, kind, sid: sid || '', data });
  }

  _createPeer(id, info, initiator) {
    if (!this.available) return null;
    this._closePeer(id, false, true);
    let pc;
    try { pc = new RTCPeerConnection({ iceServers: this._servers() }); } catch (e) { this._lastErr = 'RTCPeerConnection 创建失败：' + (e && e.message); return null; }
    const pr = {
      id, name: (info && info.name) || '', pc, initiator, state: 'connecting',
      stateCh: null, relCh: null,
      sid: (initiator ? 'o' : 'a') + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
      lastRecv: 0, lastPing: 0, rtt: 0, sent: 0, recv: 0, attempts: (this._attempts && this._attempts.get(id)) || 0, lostAt: 0, createdAt: performance.now(),
      retryAt: 0, iceRestartedAt: 0, cands: { host: 0, srflx: 0, relay: 0 }, remoteCands: 0, candErr: 0, lastErr: '',
      seqOut: 0, seqIn: -1, lostIn: 0, recvIn: 0, backpressure: 0, lastState: 'connecting',
    };
    this.peers.set(id, pr);
    this.pendingIce.delete(id);

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      let c; try { c = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate; } catch (err) { return; }
      const t = (c && c.type) || (c && c.candidate && String(c.candidate).split(' ')[7]) || '';
      let ty = 'host';
      if (typeof t === 'string' && t) ty = /srflx/.test(t) ? 'srflx' : /relay/.test(t) ? 'relay' : /prflx/.test(t) ? 'srflx' : 'host';
      if (pr.cands[ty] !== undefined) pr.cands[ty]++;
      this._signal(id, 'ice', c, pr.sid);
    };
    pc.onicecandidateerror = () => { pr.candErr++; };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(id) !== pr) return;
      const st = pc.connectionState;
      if (st === 'connected') {
        // 数据通道可能稍后才 open；把 lost 的标记恢复成 connecting，等 dc.onopen 再报 open
        if (pr.state === 'lost') { pr.state = 'connecting'; if (this.onStatus) this.onStatus(id, 'connecting', { recovered: true, pr }); }
      } else if (st === 'disconnected') {
        // v4.24：先不拆 —— 600ms 后还在 disconnected 就 restartIce 快速恢复（同一条连接，不丢通道）
        if (pr.state === 'open') {
          pr.state = 'lost'; pr.lostAt = performance.now();
          if (this.onStatus) this.onStatus(id, 'lost', { reason: 'disconnected', pr });
        }
      } else if (st === 'failed' || st === 'closed') {
        if (pr.state === 'open' || pr.state === 'connecting') {
          pr.state = 'failed'; pr.lostAt = performance.now(); pr.lastErr = 'ICE ' + st;
          if (st === 'failed') this.stats.fails++;
          if (this.onStatus) this.onStatus(id, 'failed', { reason: 'ICE ' + st, pr });
        }
      }
    };

    if (initiator) {
      try {
        const dcS = pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
        this._attachChannel(pr, dcS);
        const dcR = pc.createDataChannel('reliable', { ordered: true });
        this._attachChannel(pr, dcR);
      } catch (e) { pr.lastErr = 'createDataChannel: ' + (e && e.message); }
      pc.createOffer()
        .then((off) => pc.setLocalDescription(off))
        .then(() => { if (pc.localDescription) this._signal(id, 'offer', { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, pr.sid); })
        .catch((e) => { pr.lastErr = 'createOffer: ' + (e && e.message); });
    } else {
      pc.ondatachannel = (e) => this._attachChannel(pr, e.channel);
    }
    return pr;
  }

  _attachChannel(pr, dc) {
    if (!dc) return;
    if (dc.label === 'reliable') pr.relCh = dc; else pr.stateCh = dc;
    dc.onopen = () => {
      if (this.peers.get(pr.id) !== pr) return;
      if (pr.state !== 'open') {
        pr.state = 'open';
        pr.lastRecv = performance.now();
        pr.attempts = 0; pr.iceRestartedAt = 0;
        if (this._attempts) this._attempts.delete(pr.id);
        this.stats.opens++;
        if (this.onStatus) this.onStatus(pr.id, 'open', { pr });
      }
    };
    dc.onclose = () => {
      if (this.peers.get(pr.id) !== pr) return;
      if (pr.state === 'open') { pr.state = 'lost'; pr.lostAt = performance.now(); pr.lastErr = 'datachannel closed'; if (this.onStatus) this.onStatus(pr.id, 'lost', { reason: 'datachannel closed', pr }); }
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
      // v4.24：状态序号 → 丢帧估计
      if (typeof m.q === 'number') {
        if (pr.seqIn >= 0 && m.q > pr.seqIn + 1) { const g = m.q - pr.seqIn - 1; pr.lostIn += g; this.stats.lostStates += g; }
        if (m.q > pr.seqIn) pr.seqIn = m.q;
        pr.recvIn++;
      }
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
      // v4.24：offer 撞车消解 —— id 较小的一方（impolite）在 4 秒内坚持自己的 offer；其余情况让路接受对方的
      if (pr && pr.initiator && pr.state !== 'open' && pr.sid !== m.sid) {
        const impolite = String(this.myId) < String(from);
        const youngOwn = performance.now() - pr.createdAt < 4000;
        if (impolite && youngOwn) { this.stats.glare++; return; }
        this.stats.glare++;
      }
      // 对端发起新连接（或新 sid）→ 按对方 offer 重建应答端
      pr = this._createPeer(from, { name: m.fromName }, false);
      if (!pr) return;
      if (m.sid) pr.sid = m.sid;   // v4.24：应答端沿用发起方的 sid —— answer / ICE / bye 都用同一个 sid，发起方才能把 answer 认作本次握手的（否则整套 answer 会被当成旧包丢弃）
      const pc = pr.pc;
      pc.setRemoteDescription(m.data)
        .then(() => pc.createAnswer())
        .then((ans) => pc.setLocalDescription(ans))
        .then(() => { if (pc.localDescription) this._signal(from, 'answer', { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, pr.sid); })
        .catch((e) => { pr.lastErr = 'answer: ' + (e && e.message); });
      this._flushIce(pr);
    } else if (m.kind === 'answer') {
      if (!pr || !pr.pc) return;
      if (pr.sid && m.sid && pr.sid !== m.sid) return;   // 旧 offer 的 answer，忽略
      pr.pc.setRemoteDescription(m.data).then(() => this._flushIce(pr)).catch((e) => { pr.lastErr = 'setRemote(answer): ' + (e && e.message); });
    } else if (m.kind === 'ice') {
      if (!pr || !pr.pc) return;
      pr.remoteCands++;
      this._addIce(pr, m.data);
    } else if (m.kind === 'bye') {
      if (pr && (!m.sid || m.sid === pr.sid)) this._closePeer(from, false, true);
    } else if (m.kind === 'gone') {
      // v4.24：目标已不在房间 → 立刻清理，不再干等超时
      this.stats.goneSignals++;
      if (pr) this._closePeer(from, false, true);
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

  _backoff(attempts) { return RETRY_DELAYS[Math.min(RETRY_DELAYS.length - 1, Math.max(0, attempts - 1))]; }

  // 手动重建：forceRebuild() / rebuildAll()（面板上的「🔄 重建 P2P」按钮）
  forceRebuild(id) {
    if (!this.enabled || !this.myId) return 0;
    if (id) {
      if (!this.want.has(id)) return 0;
      this._resetAttempts(id);
      this._createPeer(id, { name: (this.want.get(id) || {}).name }, String(this.myId) < String(id));
      this.stats.rebuilt++;
      return 1;
    }
    return this.rebuildAll();
  }
  rebuildAll() {
    if (!this.enabled || !this.myId) return 0;
    let n = 0;
    for (const [id, w] of this.want) {
      this._resetAttempts(id);
      this._createPeer(id, { name: w.name }, String(this.myId) < String(id));
      n++;
    }
    this.stats.rebuilt++;
    return n;
  }
  _resetAttempts(id) { if (!this._attempts) this._attempts = new Map(); this._attempts.set(id, 0); }

  // 每帧调用（内部限频）：保活 + RTT ping + 失败重试 + 过期清理
  tick(now) {
    if (!this.enabled || !this.myId) return;
    // ── 1 秒档：保活 ping + 8 秒无消息判失联 ──
    if (now - this._lastPing > 1000) {
      this._lastPing = now;
      for (const pr of this.peers.values()) {
        if (pr.state === 'open') {
          const c = pr.relCh && pr.relCh.readyState === 'open' ? pr.relCh : (pr.stateCh && pr.stateCh.readyState === 'open' ? pr.stateCh : null);
          if (c) { try { c.send(JSON.stringify({ t: 'ping', c: now })); } catch (e) {} }
          if (pr.lastRecv && now - pr.lastRecv > 8000) {
            pr.state = 'lost'; pr.lostAt = now; pr.lastErr = '对等端 8 秒无响应';
            if (this.onStatus) this.onStatus(pr.id, 'lost', { reason: 'timeout', pr });
          }
        }
      }
    }
    // ── 600ms 档：恢复 / 重试引擎 ──
    if (now - this._lastPrune > 600) {
      this._lastPrune = now;
      if (!this._attempts) this._attempts = new Map();
      // 1) 期望直连但还没有 peer 记录 → 发起（id 较小者立刻，id 较大者等 3 秒兜底）
      for (const [id, w] of this.want) {
        if (this.peers.has(id)) continue;
        const mineFirst = String(this.myId) < String(id);
        if (mineFirst || now - w.since > 3000) {
          const att = this._attempts.get(id) || 0;
          const wait = att ? this._backoff(att) : 0;
          if (now - w.since >= wait) { this._attempts.set(id, att + 1); this._createPeer(id, { name: w.name }, true); if (att) this.stats.rebuilt++; }
        }
      }
      // 2) 已有 peer 的连接恢复
      for (const [id, pr] of [...this.peers]) {
        if (!this.want.has(id)) { this._closePeer(id, true); continue; }
        const st = pr.state;
        if (st === 'connecting' && now - pr.createdAt > 8000) {
          // 握手 8 秒没成功 → 退避后整条重建
          const att = (this._attempts.get(id) || 0);
          const wait = this._backoff(att);
          if (!pr.retryAt) {
            pr.retryAt = now + wait;
            if (this.onStatus) this.onStatus(id, 'retry', { attempt: att + 1, wait, pr });
          } else if (now >= pr.retryAt) {
            this._attempts.set(id, att + 1);
            this.stats.rebuilt++;
            const w = this.want.get(id) || { name: pr.name };
            this._createPeer(id, { name: w.name }, true);
          }
        } else if (st === 'lost') {
          const lostFor = now - (pr.lostAt || pr.createdAt);
          const restored = (pr.iceRestartedAt && now - pr.iceRestartedAt < 3000);
          if (!pr.iceRestartedAt && lostFor > 500 && pr.pc && pr.pc.restartIce) {
            // v4.24：先 ICE restart（同一条连接快速恢复）
            try { pr.pc.restartIce(); pr.iceRestartedAt = now; this.stats.iceRestarts++; } catch (e) { pr.iceRestartedAt = 0; }
          } else if (lostFor > 500 && restored) {
            // 重启后 3 秒仍没恢复 → 交给下面的超时重建
            if (lostFor > 3500 && !pr.retryAt) {
              const att = (this._attempts.get(id) || 0);
              pr.retryAt = now + this._backoff(att);
              if (this.onStatus) this.onStatus(id, 'retry', { attempt: att + 1, wait: this._backoff(att), pr });
            }
            if (pr.retryAt && now >= pr.retryAt) {
              const att = (this._attempts.get(id) || 0);
              this._attempts.set(id, att + 1); this.stats.rebuilt++;
              const w = this.want.get(id) || { name: pr.name };
              this._createPeer(id, { name: w.name }, true);
            }
          }
        } else if (st === 'failed') {
          if (!pr.retryAt) {
            const att = (this._attempts.get(id) || 0);
            const wait = this._backoff(att);
            pr.retryAt = now + wait;
            if (this.onStatus) this.onStatus(id, 'retry', { attempt: att + 1, wait, pr });
          } else if (now >= pr.retryAt) {
            const att = (this._attempts.get(id) || 0);
            this._attempts.set(id, att + 1); this.stats.rebuilt++;
            const w = this.want.get(id) || { name: pr.name };
            this._createPeer(id, { name: w.name }, true);
          }
        }
      }
    }
  }

  // 发送本机状态给所有已连通的 P2P 对等端（走不可靠无序的 state 通道）
  sendState(obj) {
    if (!this.enabled || !this.myId) return 0;
    let n = 0;
    for (const pr of this.peers.values()) {
      if (pr.state !== 'open') continue;
      const dc = pr.stateCh;
      if (!dc || dc.readyState !== 'open') continue;
      // v4.24：背压保护 —— 缓冲堆积时丢掉这一帧（状态每 50ms 就有新的，丢一帧不影响）
      if (dc.bufferedAmount > 49152) { pr.backpressure++; this.stats.backpressured++; continue; }
      pr.seqOut++;
      const s = JSON.stringify({ t: 's', id: this.myId, q: pr.seqOut, ...obj });
      try { dc.send(s); pr.sent++; this.stats.sent++; this.stats.txBytes += s.length; n++; } catch (e) {}
    }
    return n;
  }

  _closePeer(id, sayBye, silent) {
    const pr = this.peers.get(id);
    if (!pr) return;
    this.peers.delete(id);
    this.pendingIce.delete(id);
    if (sayBye) { try { this._signal(id, 'bye', null, pr.sid); } catch (e) {} }
    try { if (pr.stateCh) pr.stateCh.close(); } catch (e) {}
    try { if (pr.relCh) pr.relCh.close(); } catch (e) {}
    try { if (pr.pc) pr.pc.close(); } catch (e) {}
    if (!silent && this.onStatus) this.onStatus(id, 'closed', { pr });
  }

  closeAll() {
    for (const id of [...this.peers.keys()]) this._closePeer(id, true, true);
    this.peers.clear();
    this.pendingIce.clear();
  }

  openCount() { let n = 0; for (const pr of this.peers.values()) if (pr.state === 'open') n++; return n; }

  // 对等端丢包率（0..1，按状态序号缺号估算）
  peerLoss(pr) { const tot = pr.recvIn + pr.lostIn; return tot > 0 ? Math.min(1, pr.lostIn / tot) : 0; }

  statsSummary() {
    const peers = [];
    for (const pr of this.peers.values()) peers.push({
      id: pr.id, name: pr.name, state: pr.state, rtt: pr.rtt, sent: pr.sent, recv: pr.recv,
      loss: this.peerLoss(pr), attempts: (this._attempts && this._attempts.get(pr.id)) || 0,
      cands: { ...pr.cands }, remoteCands: pr.remoteCands, lastErr: pr.lastErr, backpressure: pr.backpressure,
      iceRestartedAt: pr.iceRestartedAt, initiator: pr.initiator,
    });
    return { enabled: this.enabled, available: this.available, myId: this.myId, stun: this.stunOn, version: this.version, peers, open: this.openCount(), total: this.peers.size, want: this.want.size, stats: { ...this.stats } };
  }

  // ══════════ v4.24：🩺 网络诊断（返回可读的检查项列表，给 F9 面板显示） ══════════
  diagnose(net) {
    const out = [];
    const add = (level, title, detail) => out.push({ level, title, detail: detail || '' });
    if (!this.available) add('bad', '浏览器 WebRTC 不可用', '当前浏览器 / 环境不支持 RTCPeerConnection，P2P 已自动关闭，全部走服务器中继（不影响正常对战）');
    else add('ok', '浏览器 WebRTC 可用', `P2P 协议 v${this.version} · ${this.stunOn ? '已开启跨网段增强（STUN）' : '局域网直连模式（未开 STUN）'}`);
    if (net) {
      if (net.connected) add('ok', '服务器链路已连接', `RTT ${net.rtt} ms · 抖动 ${net.jitter} ms · 丢包 ${(net.loss * 100).toFixed(1)}%`);
      else add('bad', '服务器链路断开', `正在自动重连${net.nextRetryAt ? '（约 ' + Math.max(0, Math.ceil((net.nextRetryAt - performance.now()) / 1000)) + ' 秒后重试）' : ''} —— 期间 P2P 直连仍会继续工作`);
    }
    if (!this.enabled) add('warn', 'P2P 直连未开启', this.available ? '当前走服务器中继；可在下方点「开启 P2P」或到主菜单勾选 P2P 直连' : '浏览器不支持，无法开启');
    else {
      const ps = this.statsSummary();
      if (ps.want === 0 && ps.total === 0) add('warn', '房间里没有其他开启 P2P 的玩家', '单人对局 / 对方关闭了 P2P —— 有新玩家进来会自动尝试直连');
      else {
        if (ps.total === 0) add('warn', '还没和任何对等端建立连接', '正在等待房间信令；若长时间停在「连接中」，点「重建 P2P」或让对方也勾选 P2P 直连');
        let okN = 0, bad = 0;
        for (const pr of ps.peers) {
          if (pr.state === 'open') {
            okN++;
            const c = pr.cands; const cTxt = `host ${c.host} / srflx ${c.srflx} / relay ${c.relay}`;
            add('ok', `已直连：${pr.name || pr.id.slice(0, 6)}`, `RTT ${pr.rtt || '—'} ms · 丢帧 ${(pr.loss * 100).toFixed(1)}% · 候选[${cTxt}]${pr.iceRestartedAt ? ' · 已做过 ICE 快速恢复' : ''}`);
          } else {
            bad++;
            const why = pr.lastErr || (pr.state === 'connecting' ? '握手中' : pr.state);
            add(pr.state === 'connecting' ? 'warn' : 'bad', `未直连：${pr.name || pr.id.slice(0, 6)}（${pr.state}）`, `${why}${pr.attempts ? ' · 已重试 ' + pr.attempts + ' 次（自动退避重试中，服务器中继兜底）' : ''}`);
          }
        }
        if (okN && bad) add('warn', '部分对等端直连成功', '已直连的玩家走 P2P，未直连的自动回退服务器中继，不影响游戏');
      }
      if (this.stats.fails > 0) add('warn', '累计 ICE 失败次数', `${this.stats.fails} 次（已自动重建 ${this.stats.rebuilt} 次 · ICE 快速恢复 ${this.stats.iceRestarts} 次 · offer 撞车消解 ${this.stats.glare} 次）`);
    }
    return out;
  }

  // 可复制的纯文本网络报告
  report(net) {
    const ps = this.statsSummary();
    const L = [];
    L.push(`CS3D 网络报告 · ${new Date().toLocaleString('zh-CN', { hour12: false })}`);
    L.push(`服务器: ${location.host} · WS ${net && net.connected ? '已连接' : '断开'} · RTT ${net ? net.rtt : '-'}ms · 抖动 ${net ? net.jitter : '-'}ms · 丢包 ${net ? (net.loss * 100).toFixed(1) : '-'}% · 重连 ${net ? net.st.reconnects : 0} 次`);
    L.push(`P2P: ${ps.enabled ? '开' : '关'} · 可用=${ps.available} · STUN=${ps.stun} · 期望=${ps.want} · 就绪=${ps.open}/${ps.total} · 发 ${ps.stats.sent} 收 ${ps.stats.recv} · 重建 ${ps.stats.rebuilt} · ICE重启 ${ps.stats.iceRestarts}`);
    for (const pr of ps.peers) L.push(` - 对等端 ${pr.name || pr.id.slice(0, 8)}: ${pr.state} · rtt ${pr.rtt}ms · loss ${(pr.loss * 100).toFixed(1)}% · sent ${pr.sent} recv ${pr.recv} · cands h${pr.cands.host}/s${pr.cands.srflx}/r${pr.cands.relay} · remote ${pr.remoteCands} · attempts ${pr.attempts}${pr.lastErr ? ' · err: ' + pr.lastErr : ''}`);
    const dg = this.diagnose(net);
    L.push('诊断:');
    for (const d of dg) L.push(` [${d.level}] ${d.title}${d.detail ? ' — ' + d.detail : ''}`);
    return L.join('\n');
  }
}
