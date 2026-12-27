// WebSocket 客户端：自动重连、消息分发、RTT 统计
export class Net {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.rtt = 30;
    this.handlers = {};
    this.url = '';
    this.closedByUser = false;
    this.pingTimer = null;
    this.retry = 0;
  }

  on(type, fn) { this.handlers[type] = fn; return this; }

  connect() {
    this.closedByUser = false;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.url = `${proto}://${location.host}/ws`;
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.url); } catch (e) { reject(e); return; }
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true; this.retry = 0;
        this._startPing();
        resolve();
      };
      ws.onmessage = (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.t === 'pong') { this.rtt = Math.round(performance.now() - msg.c); return; }
        const h = this.handlers[msg.t];
        if (h) h(msg);
        const any = this.handlers['*'];
        if (any) any(msg);
      };
      ws.onclose = () => {
        this.connected = false;
        this._stopPing();
        if (this.handlers.close) this.handlers.close();
        if (!this.closedByUser && this.retry < 8) {
          this.retry++;
          setTimeout(() => { if (!this.closedByUser) this.connect().catch(() => {}); }, 800 * this.retry);
        }
      };
      ws.onerror = () => { if (!this.connected) reject(new Error('无法连接服务器')); };
    });
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => { this.send({ t: 'ping', c: performance.now() }); }, 2000);
  }
  _stopPing() { if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; } }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(obj)); } catch (e) {}
    }
  }

  close() {
    this.closedByUser = true;
    this._stopPing();
    if (this.ws) { try { this.ws.close(); } catch (e) {} }
    this.connected = false;
  }
}