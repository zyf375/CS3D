'use strict';
/*
 * CS3D · 自研桌面终端（Electron）主进程 —— v4.33
 * ---------------------------------------------------------------------------
 * 不再依赖 Chrome / Edge 等外部浏览器：
 *   - 自带渲染内核（Electron / Chromium），双击即开独立的 CS3D 桌面窗口（没有地址栏、标签页、书签栏）；
 *   - 启动时自动拉起本机节点（server.js + 局域网 UDP 45654 广播），端口默认 8090（--port= 或 PORT 可改）；
 *   - 关闭窗口即停止本机节点，端口释放；
 *   - 单实例：重复双击会聚焦已有窗口；
 *   - F11 全屏切换 · F12 开发者工具（排障用）· 屏蔽 Ctrl+R 误刷新；
 *   - 游戏内可读 window.cs3dDesktop 判断自己运行在自研终端里。
 *
 * 启动参数（与旧启动器兼容）：
 *   --port=8091        换端口（也可以设环境变量 PORT）
 *   --name=客厅台式机   本机节点在「局域网联机平台」里显示的名字（也可设环境变量 CS3D_NODE_NAME）
 *   --no-open          只启动节点与窗口管理，不自动打开窗口（自动化测试用）
 */
const { app, BrowserWindow, Menu, dialog, shell, ipcMain, session } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CLIENT_NAME = 'CS3D 自研桌面终端';
const CLIENT_VER = '4.33';

const args = process.argv.slice(2);
const NO_OPEN = args.includes('--no-open') || process.env.CS3D_NO_OPEN === '1';
let port = parseInt(process.env.PORT || '8090', 10);
let nodeName = process.env.CS3D_NODE_NAME || '';
for (const a of args) {
  const m = /^--port=(\d+)$/.exec(a); if (m) port = +m[1];
  const n = /^--name=(.+)$/.exec(a); if (n) nodeName = n[1];
}
const URL_LOCAL = `http://127.0.0.1:${port}/?desktop=1&client=electron`;

let win = null;
let serverChild = null;
let serverLog = '';
let serverExited = false;
let serverExitCode = null;
let quitting = false;

/* ---------- 日志（同时写到 userData/cs3d-client.log） ---------- */
let logFile = null;
function logLine(s) {
  const line = `[${new Date().toISOString()}] ${s}`;
  console.log(line);
  try {
    if (!logFile) {
      const dir = path.join(app.getPath('userData'), 'logs');
      fs.mkdirSync(dir, { recursive: true });
      logFile = path.join(dir, 'cs3d-client.log');
    }
    fs.appendFileSync(logFile, line + '\n');
  } catch (e) {}
}

/* ---------- 探测本机节点 ---------- */
function probeInfo(timeoutMs = 900) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/info', timeout: timeoutMs }, (res) => {
      let b = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (b.length < 65536) b += c; });
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try { const j = JSON.parse(b); resolve(j && j.version !== undefined ? j : null); } catch (e) { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/* ---------- 拉起本机节点 server.js（用 Electron 自带 Node 运行时，无需另装 Node.js） ---------- */
function startServer() {
  const serverPath = path.join(ROOT, 'server.js');
  const env = { ...process.env, PORT: String(port), ELECTRON_RUN_AS_NODE: '1' };
  if (nodeName) env.CS3D_NODE_NAME = nodeName;
  logLine(`启动本机节点：${serverPath}（端口 ${port}）`);
  serverChild = spawn(process.execPath, [serverPath], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const onData = (buf) => {
    const s = buf.toString('utf8');
    process.stdout.write(s);
    serverLog = (serverLog + s).slice(-8000);
  };
  serverChild.stdout.on('data', onData);
  serverChild.stderr.on('data', onData);
  serverChild.on('exit', (code, sig) => {
    serverExited = true; serverExitCode = code;
    logLine(`本机节点退出：code=${code} sig=${sig}`);
    if (!quitting && win && !win.isDestroyed()) {
      // 节点异常退出：若是端口冲突给出提示
      const inUse = /EADDRINUSE/.test(serverLog);
      dialog.showMessageBox(win, {
        type: 'error',
        title: 'CS3D 本机节点已停止',
        message: inUse ? `端口 ${port} 已被占用` : '本机节点意外退出',
        detail: inUse
          ? `另一个程序占用了 ${port} 端口。请关闭占用程序，或用 --port=8091 换一个端口启动 CS3D。`
          : (serverLog.trim().slice(-1200) || `退出码 ${code}`),
        buttons: ['退出'],
      }).then(() => { quitting = true; app.quit(); });
    }
  });
}

function stopServer() {
  if (!serverChild || serverExited) return;
  try {
    if (process.platform === 'win32' && serverChild.pid) {
      spawn('taskkill', ['/pid', String(serverChild.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    } else {
      serverChild.kill('SIGTERM');
    }
  } catch (e) {}
}

/* ---------- 主窗口 ---------- */
function createWindow() {
  const iconPath = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: true,
    autoHideMenuBar: true,
    backgroundColor: '#05070d',
    title: 'CS3D · 局域网 3D 反恐精英',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
      // 游戏需要指针锁定（鼠标视角）、全屏、WebAudio、WebRTC（联机 P2P）
      webSecurity: true,
    },
  });
  win.setMenuBarVisibility(false);
  // 把页面里的报错记到客户端日志（排障用）
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 3) logLine('[renderer error] ' + String(message).slice(0, 400));
  });
  if (process.platform !== 'darwin') win.setMenu(null);

  // 加载中显示的过渡页（避免白屏）
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
    `<!doctype html><meta charset="utf-8"><style>html,body{height:100%;margin:0;background:#05070d;color:#9fe9ff;font-family:"Microsoft YaHei",system-ui,sans-serif;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:16px}` +
    `.l{font-size:44px;font-weight:900;letter-spacing:4px}.l b{color:#ff2e63}.bar{width:280px;height:4px;background:#0d2338;border-radius:2px;overflow:hidden}` +
    `.bar i{display:block;width:40%;height:100%;background:linear-gradient(90deg,#00e5ff,#ff2e63);animation:s 1.1s ease-in-out infinite alternate}` +
    `@keyframes s{from{transform:translateX(-60%)}to{transform:translateX(180%)}}.t{font-size:13px;opacity:.75}</style>` +
    `<div class="l">CS<b>3D</b></div><div class="bar"><i></i></div><div class="t">正在启动自研桌面终端 · 等待本机节点就绪…</div>`
  ));

  win.once('ready-to-show', () => {
    if (NO_OPEN) { logLine('--no-open：窗口已创建但不显示'); } else { win.show(); win.focus(); }
  });

  // 快捷键：F11 全屏 · F12 调试工具 · 屏蔽 Ctrl+R / F5 刷新（F5 在游戏里是快速存档）
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const k = String(input.key || '').toLowerCase();
    if (k === 'f11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); return; }
    if (k === 'f12') { win.webContents.toggleDevTools(); e.preventDefault(); return; }
    if ((input.control && k === 'r') || (input.control && input.shift && k === 'r') || k === 'f5' && !input.control) {
      // 仅当不在游戏内（菜单/加载）时允许 Ctrl+R 刷新；F5 完全交给游戏（快速存档）
      if (k !== 'f5') e.preventDefault();
    }
    if (k === 'f5' && !input.control) e.preventDefault();
  });

  // 全屏状态同步给页面
  const sendFs = () => { try { if (!win.isDestroyed()) win.webContents.send('cs3d:fullscreen', win.isFullScreen()); } catch (e) {} };
  win.on('enter-full-screen', sendFs);
  win.on('leave-full-screen', sendFs);

  // 外部链接用系统浏览器打开，不在游戏窗口里跳转
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}/`) && !url.startsWith(`http://localhost:${port}/`) && !url.startsWith('data:')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  win.on('closed', () => { win = null; });
}

/* ---------- 等待节点就绪并加载游戏 ---------- */
async function waitForServerAndLoad() {
  // 端口上已有 CS3D 节点（比如之前手动启动的 server.js）→ 直接复用，不再重复拉起
  const pre = await probeInfo(700);
  if (pre) {
    logLine(`端口 ${port} 上已有 CS3D 节点（v${pre.version || '?'}），直接连接`);
  } else {
    startServer();
  }
  const t0 = Date.now();
  let info = null;
  while (Date.now() - t0 < 30000) {
    if (win && win.isDestroyed()) return;
    info = await probeInfo(800);
    if (info) break;
    await sleep(250);
  }
  if (!info) {
    logLine('等待本机节点超时');
    if (win && !win.isDestroyed()) {
      await dialog.showMessageBox(win, {
        type: 'error', title: 'CS3D 启动失败',
        message: `本机节点在 30 秒内没有就绪（端口 ${port}）`,
        detail: (serverLog.trim().slice(-1500) || '未收到节点日志。可查看日志文件：' + (logFile || 'userData/logs/cs3d-client.log')),
        buttons: ['退出'],
      });
    }
    quitting = true; app.quit();
    return;
  }
  logLine(`本机节点就绪：${info.name || ''} v${info.version || '?'}，加载 ${URL_LOCAL}`);
  if (win && !win.isDestroyed()) {
    await win.loadURL(URL_LOCAL);
    try {
      const bridge = await win.webContents.executeJavaScript('!!(window.cs3dDesktop && window.cs3dDesktop.isDesktop)');
      logLine('游戏页面加载完成（桌面桥接 window.cs3dDesktop = ' + bridge + '）');
    } catch (e) { logLine('游戏页面加载完成'); }
    if (!NO_OPEN) { win.show(); win.focus(); }
  }
}

/* ---------- 单实例 ---------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });

  app.whenReady().then(async () => {
    logLine(`${CLIENT_NAME} v${CLIENT_VER} 启动（${process.platform} · Electron ${process.versions.electron} · 端口 ${port}）`);
    Menu.setApplicationMenu(null);
    // 权限：游戏需要全屏 / 指针锁定 / 音频 / 摄像头麦克风（语音）等，仅对本机节点放行
    try {
      session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
        try {
          const u = new URL(details.requestingUrl || (wc && wc.getURL()) || '');
          const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
          cb(local);
        } catch (e) { cb(false); }
      });
    } catch (e) {}
    ipcMain.on('cs3d:toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
    ipcMain.on('cs3d:quit', () => { quitting = true; app.quit(); });
    ipcMain.handle('cs3d:info', () => ({ name: CLIENT_NAME, version: CLIENT_VER, electron: process.versions.electron, chrome: process.versions.chrome, platform: process.platform, port }));

    createWindow();
    waitForServerAndLoad();
  });

  app.on('window-all-closed', () => { quitting = true; app.quit(); });
  app.on('before-quit', () => { quitting = true; stopServer(); });
  app.on('will-quit', () => { stopServer(); });
  app.on('activate', () => { if (!win && app.isReady()) { createWindow(); waitForServerAndLoad(); } });
}
