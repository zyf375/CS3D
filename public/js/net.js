// v3.2 WebSocket 客户端：自动重连（断线重连后自动重新 join → 服务端按 IP 席位续接原命数）
//   + RTT 平滑 / 抖动 / 丢包率 / 上行下行消息速率 / 流量字节 统计
// v3.3 更稳更快：
//   - pong 看门狗：3.5 秒没收到任何 pong → 判定僵死连接，主动丢弃并立刻重连（不等 TCP 超时）
//   - 重连退避更快：250ms 起步、每次 +250ms、上限 3 秒；连接失败也会继续重试（不会停在一半）
//   - 监听 window『online』：断网恢复 / 切 Wi-Fi 后立刻重连
//   - ping 1 秒一次不变；pong 同时刷新 lastPongAt 供看门狗判断
// v4.24 网络层 3.0（更稳 · 更人性化）：
//   - 连接状态机：state = idle / connecting / open / reconnecting / closed；nextRetryAt 供界面显示「x 秒后重试」
//   - 看门狗自适应：阈值 = max(3500, 平滑 RTT×4 + 1500)，高延迟链路不再被误判僵死；后台标签页（document.hidden）不触发看门狗
//   - 重连退避加随机抖动（避免多台电脑同一时刻一起重连打爆主机）；连续失败时上限放宽到 5 秒，成功后立刻清零
//   - 监听 window『offline』：断网时立刻标记（界面显示「网络已断开」而不是干等超时）
//   - quality()：good / fair / poor / offline —— 网络徽标按质量变色
//   - 每次连接的 ping 序号从 1 重新计数（不再因为上一段连接的序号导致丢包率虚高）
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
    this.PONG_TIMEOUT = 3500; // v3.3：pong 看门狗阈值（毫秒，v4.24 起为下限，实际按 RTT 自适应）
    // v4.24：状态机
    this.state = 'idle';         // idle / connecting / open / reconnecting / closed
    this.nextRetryAt = 0;        // 下次重连时刻（performance.now 时间基准）
    this.lastCloseAt = 0;
    this.failStreak = 0;         // 连续连接失败次数（成功后清零）
    this.online = (typeof navigator === 'undefined') ? true : navigator.onLine !== false;
    // 统计
    this.st = {
      tx: 0, rx: 0, txBytes: 0, rxBytes: 0,
      pingSeq: 0, pongRecv: 0, lost: 0,
      inRate: 0, outRate: 0, kbpsIn: 0, kbpsOut: 0,
      _wRx: 0, _wTx: 0, _wBrx: 0, _wBtx: 0, _wT: 0,
      reconnects: 0, joins: 0, drops: 0, watchdog: 0, rttSpikes: 0,
    };
    // v3.3：断网恢复 / 切换网络后立即重连（不再等退避计时）
    if (typeof window !== 'undefined' && !Net._onlineBound) {
      Net._onlineBound = true;
      window.addEventListener('online', () => {
        for (const inst of (Net._instances || [])) { inst.online = true; inst.reconnectNow('网络已恢复'); }
      });
      window.addEventListener('offline', () => {
        for (const inst of (Net._instances || [])) { inst.online = false; inst._emit('status', { state: inst.connected ? 'open' : 'reconnecting', offline: true }); }
      });
    }
    (Net._instances = Net._instances || []).push(this);
  }

  on(type, fn) { this.handlers[type] = fn; return this; }
  _emit(type, info) { if (this.handlers[type]) { try { this.handlers[type](info !== undefined ? info : { state: this.state }); } catch (e) {} } }
  _setState(s, info) { if (this.state !== s) { this.state = s; this._emit('status', Object.assign({ state: s }, info || {})); } }

  // v3.2：记住 join 报文 —— 连接意外断开并自动重连后，onopen 会自动重发它（服务端按 IP 席位续接命数 / 金钱）
  rejoin(payload) {
    this.joinPayload = payload ? { ...payload } : null;
    this.everJoined = !!payload;
  }

  connect() {
    this.closedByUser = false;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.url = `${proto}://${location.host}/ws`;
    this._setState('connecting');
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.url); } catch (e) { this._setState('closed'); reject(e); return; }
      this.ws = ws;
      let settled = false;
      ws.onopen = () => {
        settled = true;
        this.connected = true;
        this._wasOpen = true;
        this.connectedAt = performance.now();
        this.lastPongAt = performance.now();
        this.retry = 0; this.failStreak = 0; this.nextRetryAt = 0;
        // v4.24：新连接重新计数，避免上一段连接的 ping 序号缺号把丢包率拉高
        this.st.pingSeq = 0; this.st._lastQ = undefined; this.st.lost = 0; this.st.pongRecv = 0; this.loss = 0;
        if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
        this._startPing();
        this._setState('open');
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
        this.lastCloseAt = performance.now();
        this._stopPing();
        if (was && this.handlers.close) this.handlers.close();
        if (!settled) { settled = true; reject(new Error('无法连接服务器')); }
        // v4.24：只有真正进过房间（或被要求保持加入）才自动重连；首次连接就失败直接交回菜单，不再后台空转重连
        if (!this.closedByUser && (this.everJoined || this._wasOpen)) {
          this.retry++;
          this.st.reconnects++;
          this._setState('reconnecting');
          this._scheduleReconnect(this._backoffMs());
        } else if (!settled || this.state !== 'closed') { this._setState('closed'); }
      };
      ws.onerror = () => { if (!this.connected) { if (!settled) { settled = true; reject(new Error('无法连接服务器')); } } };
    });
  }

  // v4.24：退避（250ms 起步，连续失败时上限 5 秒，带 ±20% 随机抖动）
  _backoffMs() {
    const base = Math.min(5000, 250 + 250 * this.retry);
    const j = base * 0.2 * (Math.random() * 2 - 1);
    return Math.max(120, Math.round(base + j));
  }

  _scheduleReconnect(wait) {
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this.nextRetryAt = performance.now() + Math.max(0, wait);
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null; this.nextRetryAt = 0;
      if (this.closedByUser) return;
      if (this.ws && this.ws.readyState === 1) return;
      this.connect().catch(() => {
        if (this.closedByUser) return;
        this.retry++; this.st.reconnects++;
        this._setState('reconnecting');
        this._scheduleReconnect(this._backoffMs());
      });
    }, Math.max(0, wait));
  }

  // v3.3：立刻重连（online 事件 / 看门狗丢弃僵死连接后调用）
  reconnectNow(why, force) {
    if (this.closedByUser) return;
    if (!this.everJoined && !this.url) return;
    if (this.ws && this.ws.readyState === 1 && !force) return;   // v4.24：force=true 时即使当前连着也强制断开重连（面板「🔌 重连服务器」）
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
    const ws = this.ws;
    if (ws) { try { ws.onclose = null; ws.onmessage = null; ws.onerror = null; ws.close(); } catch (e) {} }
    this.ws = null;
    const was = this.connected;
    this.connected = false;
    this._stopPing();
    if (was && this.handlers.close) this.handlers.close();
    this.retry++; this.st.reconnects++; if (was) this.st.drops++; else this.failStreak++;
    if (was && this.handlers.close) { /* 已在上方调用 */ }
    this._setState('reconnecting', { why });
    this._scheduleReconnect(0);
  }

  _onPong(msg) {
    const now = performance.now();
    this.lastPongAt = now;
    const rtt = Math.max(0, Math.round(now - msg.c));
    this.rttLast = rtt;
    // v4.24：抖动尖峰计数（RTT 突然跳到 200ms 以上）
    if (rtt > 200 && this._prevRtt !== undefined && this._prevRtt < 120) this.st.rttSpikes++;
    this.rtt = Math.round(this.rtt * 0.8 + rtt * 0.2);
    this.jitter = Math.round(this.jitter * 0.8 + Math.min(200, Math.abs(rtt - (this._prevRtt === undefined ? rtt : this._prevRtt))) * 0.2);
    this._prevRtt = rtt;
    // 丢包估算：ping 序号不连续 → 中间缺的算丢
    if (typeof msg.q === 'number') {
      const gap = msg.q - (this.st._lastQ === undefined ? msg.q - 1 : this.st._lastQ) - 1;
      if (gap > 0) this.st.lost += gap;
      this.st._lastQ = msg.q;
    }
    this._silent = 0;
    this.st.pongRecv++;
    const total = this.st.pongRecv + this.st.lost;
    this.loss = total > 0 ? Math.min(1, this.st.lost / total) : 0;
    this.serverTime = msg.s; this.serverTick = msg.tick;
  }

  // v4.24：网络质量评级（给徽标 / 诊断用）
  quality() {
    if (!this.connected) return 'offline';
    const bad = this.rtt > 150 || this.jitter > 60 || this.loss > 0.1;
    if (bad) return 'poor';
    if (this.rtt > 70 || this.jitter > 25 || this.loss > 0.02) return 'fair';
    return 'good';
  }

  _startPing() {
    this._stopPing();
    this.st._wT = performance.now(); this.st._wRx = this.st.rx; this.st._wTx = this.st.tx; this.st._wBrx = this.st.rxBytes; this.st._wBtx = this.st.txBytes;
    this._pingOnce();
    this.pingTimer = setInterval(() => { this._pingOnce(); this._rates(); }, 1000);
  }
  _pingOnce() {
    // v4.24：pong 看门狗（自适应阈值 + 连续静默计数；后台标签页不判僵死 —— 浏览器会节流定时器）
    //   主线程卡顿（加载大地图 / 切后台 / CPU 极速档掉帧）会让定时器合并触发：只静默 1 个周期不判死，
    //   连续 >=2 个周期完全收不到 pong 且静默时长超过阈值，才认定连接真的僵死。
    const now = performance.now();
    const hidden = (typeof document !== 'undefined' && document.hidden);
    const limit = Math.max(this.PONG_TIMEOUT, this.rtt * 4 + 1500);
    if (this.connected && this.lastPongAt && !hidden) {
      if (now - this.lastPongAt > 1000) this._silent = (this._silent || 0) + 1; else this._silent = 0;
      if (this._silent >= 2 && now - this.lastPongAt > limit) {
        this.st.watchdog++; this._silent = 0;
        if (this.handlers.watchdog) this.handlers.watchdog();
        this.reconnectNow('pong 看门狗超时');
        return;
      }
    } else if (hidden && this.connected) { this.lastPongAt = now; this._silent = 0; }   // 后台时重置基准，回到前台重新计时
    this.st.pingSeq++; this.send({ t: 'ping', c: now, q: this.st.pingSeq });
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
        // v4.24：发送缓冲堆积保护（慢网络下不无限排队）
        if (this.ws.bufferedAmount > 262144) return false;
        const s = JSON.stringify(obj);
        this.ws.send(s);
        this.st.tx++; this.st.txBytes += s.length;
        return true;
      } catch (e) { return false; }
    }
    return false;
  }

  close() {
    this.closedByUser = true;
    this.everJoined = false; this.joinPayload = null;
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
    this._stopPing();
    this.state = 'closed';
    if (this.ws) { try { this.ws.close(); } catch (e) {} }
    this.connected = false;
  }
}
