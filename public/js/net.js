// v3.2 WebSocket 客户端：自动重连（断线重连后自动重新 join → 服务端按 IP 席位续接原命数）
//   + RTT 平滑 / 抖动 / 丢包率 / 上行下行消息速率 / 流量字节 统计
// v3.3 更稳更快：
//   - pong 看门狗：3.5 秒没收到任何 pong → 判定僵死连接，主动丢弃并立刻重连（不等 TCP 超时）
//   - 重连退避更快：250ms 起步、每次 +250ms、上限 3 秒；连接失败也会继续重试（不会停在一半）
//   - 监听 window『online』：断网恢复 / 切 Wi-Fi 后立刻重连
//   - ping 1 秒一次不变；pong 同时刷新 lastPongAt 供看门狗判断
export class Net {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.rtt = 30;           // 平滑 RTT（ms）
    this.rttLast = 30;
    this.jitter = 0;         // 抖动（ms，RTT 差值的指数平均）
    this.loss = 0;           // 丢包率 0..1（按 ping 序号缺号估算）
    this.handlers = {};
    this.url = '';
    this.closedByUser = false;
    this.pingTimer = null;
    this.retry = 0;
    this.joinPayload = null; // 最近一次 join 报文（重连后自动重发）
    this.everJoined = false;
    this.connectedAt = 0;
    this.lastPongAt = 0;     // v3.3：最近一次收到 pong 的时刻（看门狗用）
    this._retryTimer = null; // v3.3：重连定时器（可被 online 事件提前触发）
    this.PONG_TIMEOUT = 3500; // v3.3：pong 看门狗阈值（毫秒）
    // 统计
    this.st = {
      tx: 0, rx: 0, txBytes: 0, rxBytes: 0,
      pingSeq: 0, pongRecv: 0, lost: 0,
      inRate: 0, outRate: 0, kbpsIn: 0, kbpsOut: 0,
      _wRx: 0, _wTx: 0, _wBrx: 0, _wBtx: 0, _wT: 0,
      reconnects: 0, joins: 0, drops: 0,
    };
    // v3.3：断网恢复 / 切换网络后立即重连（不再等退避计时）
    if (typeof window !== 'undefined' && !Net._onlineBound) {
      Net._onlineBound = true;
      window.addEventListener('online', () => {
        for (const inst of (Net._instances || [])) inst.reconnectNow('网络已恢复');
      });
    }
    (Net._instances = Net._instances || []).push(this);
  }

  on(type, fn) { this.handlers[type] = fn; return this; }

  // v3.2：记住 join 报文 —— 连接意外断开并自动重连后，onopen 会自动重发它（服务端按 IP 席位续接命数 / 金钱）
  rejoin(payload) {
    this.joinPayload = payload ? { ...payload } : null;
    this.everJoined = !!payload;
  }

  connect() {
    this.closedByUser = false;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.url = `${proto}://${location.host}/ws`;
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.url); } catch (e) { reject(e); return; }
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true;
        this.connectedAt = performance.now();
        this.lastPongAt = performance.now();
        this.retry = 0;
        if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
        this._startPing();
        // v3.2：自动重新入场（第一次 connect 时 everJoined=false，不重发；由 enterGame 发首次 join）
        const rejoin = !!(this.joinPayload && this.everJoined);
        if (rejoin) {
          try { ws.send(JSON.stringify(this.joinPayload)); this.st.joins++; } catch (e) {}
        }
        resolve();
      };
      ws.onmessage = (ev) => {
        try { this.st.rx++; this.st.rxBytes += (typeof ev.data === 'string' ? ev.data.length : 0); } catch (e) {}
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.t === 'pong') { this._onPong(msg); return; }
        const h = this.handlers[msg.t];
        if (h) h(msg);
        const any = this.handlers['*'];
        if (any) any(msg);
      };
      ws.onclose = () => {
        if (this.ws !== ws && this.ws !== null) return;   // v3.3：已被看门狗丢弃的旧连接，忽略它的关闭事件
        const was = this.connected;
        this.connected = false;
        this._stopPing();
        if (was && this.handlers.close) this.handlers.close();
        if (!this.closedByUser) {
          this.retry++;
          this.st.reconnects++;
          this._scheduleReconnect(Math.min(3000, 250 + 250 * this.retry));   // v3.3：退避更快（250ms 起步 · 上限 3 秒）
        }
      };
      ws.onerror = () => { if (!this.connected) reject(new Error('无法连接服务器')); };
    });
  }

  _scheduleReconnect(wait) {
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      if (this.closedByUser) return;
      if (this.ws && this.ws.readyState === 1) return;
      this.connect().catch(() => {
        if (this.closedByUser) return;
        this.retry++; this.st.reconnects++;
        this._scheduleReconnect(Math.min(3000, 250 + 250 * this.retry));
      });
    }, Math.max(0, wait));
  }

  // v3.3：立刻重连（online 事件 / 看门狗丢弃僵死连接后调用）
  reconnectNow(why) {
    if (this.closedByUser) return;
    if (!this.everJoined && !this.url) return;
    if (this.ws && this.ws.readyState === 1) return;
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
    const ws = this.ws;
    if (ws) { try { ws.onclose = null; ws.onmessage = null; ws.onerror = null; ws.close(); } catch (e) {} }
    this.ws = null;
    const was = this.connected;
    this.connected = false;
    this._stopPing();
    if (was && this.handlers.close) this.handlers.close();
    this.retry++; this.st.reconnects++; this.st.drops++;
    this._scheduleReconnect(0);
  }

  _onPong(msg) {
    const now = performance.now();
    this.lastPongAt = now;
    const rtt = Math.max(0, Math.round(now - msg.c));
    this.rttLast = rtt;
    this.rtt = Math.round(this.rtt * 0.8 + rtt * 0.2);
    this.jitter = Math.round(this.jitter * 0.8 + Math.min(200, Math.abs(rtt - (this._prevRtt === undefined ? rtt : this._prevRtt))) * 0.2);
    this._prevRtt = rtt;
    // 丢包估算：ping 序号不连续 → 中间缺的算丢
    if (typeof msg.q === 'number') {
      const gap = msg.q - (this.st._lastQ === undefined ? msg.q - 1 : this.st._lastQ) - 1;
      if (gap > 0) this.st.lost += gap;
      this.st._lastQ = msg.q;
    }
    this.st.pongRecv++;
    const total = this.st.pongRecv + this.st.lost;
    this.loss = total > 0 ? Math.min(1, this.st.lost / total) : 0;
    this.serverTime = msg.s; this.serverTick = msg.tick;
  }

  _startPing() {
    this._stopPing();
    this.st._wT = performance.now(); this.st._wRx = this.st.rx; this.st._wTx = this.st.tx; this.st._wBrx = this.st.rxBytes; this.st._wBtx = this.st.txBytes;
    this._pingOnce();
    this.pingTimer = setInterval(() => { this._pingOnce(); this._rates(); }, 1000);
  }
  _pingOnce() {
    // v3.3：pong 看门狗 —— 连接还在但 3.5 秒没有收到 pong → 判定僵死连接，主动丢弃并立即重连
    if (this.connected && this.lastPongAt && performance.now() - this.lastPongAt > this.PONG_TIMEOUT) {
      if (this.handlers.watchdog) this.handlers.watchdog();
      this.reconnectNow('pong 看门狗超时');
      return;
    }
    this.st.pingSeq++; this.send({ t: 'ping', c: performance.now(), q: this.st.pingSeq });
  }
  _rates() {
    const now = performance.now();
    const dt = Math.max(0.2, (now - this.st._wT) / 1000);
    this.st.inRate = Math.round((this.st.rx - this.st._wRx) / dt);
    this.st.outRate = Math.round((this.st.tx - this.st._wTx) / dt);
    this.st.kbpsIn = Math.round((this.st.rxBytes - this.st._wBrx) / dt / 1024 * 10) / 10;
    this.st.kbpsOut = Math.round((this.st.txBytes - this.st._wBtx) / dt / 1024 * 10) / 10;
    this.st._wT = now; this.st._wRx = this.st.rx; this.st._wTx = this.st.tx; this.st._wBrx = this.st.rxBytes; this.st._wBtx = this.st.txBytes;
  }
  _stopPing() { if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; } }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      try {
        const s = JSON.stringify(obj);
        this.ws.send(s);
        this.st.tx++; this.st.txBytes += s.length;
      } catch (e) {}
    }
  }

  close() {
    this.closedByUser = true;
    this.everJoined = false; this.joinPayload = null;
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
    this._stopPing();
    if (this.ws) { try { this.ws.close(); } catch (e) {} }
    this.connected = false;
  }
}