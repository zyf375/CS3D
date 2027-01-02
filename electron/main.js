'use strict';
/*
 * CS3D · 自研桌面终端（Electron）主进程 —— v4.74 作者名片「关于作者 zyf」（authorcard.js：全屏作者名片 + 设置页「👤 作者」页签 + 关于页作者条 + 主菜单「👤 作者」入口）；v4.73 操作界面 2.0 + 游戏逻辑 2.0（uihub.js / logicpro.js）；v4.71 新地图可进入建筑（zonebld.js：三张战区地图建筑室内化 + F 键交互终端 ZoneBldSystem）；v4.70 地形 2.0 + 联机地图管理（terrainpro.js：三张战区地图加装真实可走地形——混凝土装卸高台 / 红岩台地 / 双层草丘（圆柱碰撞 + 斜坡）/ 沙丘土脊 / 沼泽水塘 / 架空木栈道 / 乱石滩 / 地表贴花；联机：房主切换房间地图、全员自动切图重连、地图不一致自动切图重连、大厅房间列出地图 + 开房地图选择 + 暂停面板房主换图）+ v4.69 多地图 + 地图管理器（mapmgr.js：霓虹城 · 全域 / 星港 / 星河 / 雾隐岛；战区边界 / 出生点 / 环境天气 / 指挥部 / 补给 / 掩体 / 载具 + 存档绑定地图）+ v4.68 公共服务建筑群 1.0（滨海实验学校：可进入 6 教室 + 校园升旗台/篮球场/门卫室，讲台随堂测验 / 实验台 / 计算机上机 / 广播台；星城市民图书馆：借阅台 / 自助借还 / 8 组书架 / 阅览桌 / 馆藏检索；城市公用电话亭 ×10：真实拨号盘，可拨 110/120/114/报时/学校总机/图书馆/外卖 5566）+ v4.66 行业楼群 2.0 · 城市布局 7.0 · 机场 2.0+ v4.65 阵地战 2.0 夺旗战场 + v4.64 玩家搭建系统 3.0（活跃载具调度 / 自适应物理负载 / 车灯 2.0 与聚光前照灯 / 悬挂弹簧 / 街角口袋花园与林荫树阵 / 路口黄网格）+ v4.61 远古遗迹封印门 · 三把远古古钥 + v4.60 NPC 车流驾驶 2.0 / 路名条 / 信号读秒 / 鸣笛（158 间房 727 件家具 + 156 可搜刮容器 + 市民便装层与新手部姿态）
 * v4.44 贴花残留清理（玻璃碎清裂纹 · 墙体/道具/塌楼清贴花）
 * v4.43「故事逻辑线延长 9 章（黑箱核心 → 冷却危机 → 联合指挥大楼 → 终章 · 净化协议）+ hold 坚守 / hack 破译新目标」· v4.42「地铁连通 + 故事模式去传送（候梯厅直通 B1→B2 楼梯 / B1 洞口护栏 / 东竖井 B1⇄B3 泵房 / 章节衔接不传送 / 原地复活）」· v4.41「载具物理 2.0 + 油门/氮气（功率受限牵引 / 自动变速箱 / 氮气 N₂O / 加速姿态与排放特效 / 肌肉车『蛮牛』）」（v4.40 城市布局 4.0 + 载具速率 · v4.39 高楼 2.0 · v4.38 断肢影响动作 2.0 · v4.37 设置中心 + 主菜单精简 · v4.36 渲染加速 2.0 · v4.35 换弹动作与人物动作大升级 · v4.34 起 Windows / Linux 双适配加强）
 * ---------------------------------------------------------------------------
 * 不再依赖 Chrome / Edge 等外部浏览器：
 *   - 自带渲染内核（Electron / Chromium），双击即开独立的 CS3D 桌面窗口（没有地址栏、标签页、书签栏）；
 *   - 启动时自动拉起本机节点（server.js + 局域网 UDP 45654 广播），端口默认 8090（--port= 或 PORT 可改）；
 *   - 关闭窗口即停止本机节点，端口释放；
 *   - 单实例：重复双击会聚焦已有窗口；
 *   - F11 全屏切换 · F12 开发者工具（排障用）· 屏蔽 Ctrl+R / F5 误刷新；
 *   - 游戏内可读 window.cs3dDesktop 判断自己运行在自研终端里。
 *
 * v4.34 双平台加强：
 *   Windows：AppUserModelId（任务栏分组/固定图标）· 端口占用弹窗可一键改用相邻端口重启 · 渲染进程崩溃恢复弹窗 ·
 *            allow-firewall.bat 一键放行 TCP 8090 / UDP 45654 · 启动日志与自检带防火墙提示；
 *   Linux：自动检测 unprivileged userns / AppArmor 限制 → 必要时自动追加 --no-sandbox · 原生图标 setIcon ·
 *          allow-firewall.sh 放行 ufw / firewalld · GNOME/KDE 桌面快捷方式安装脚本；
 *   双平台共用：--doctor 环境自检（写出 cs3d-doctor.txt 并弹窗摘要）· --version · 未捕获异常落盘 ·
 *          平台 / 架构 / 会话类型写入日志 · 子进程退出码识别 EADDRINUSE。
 *
 * 启动参数（与旧启动器兼容）：
 *   --port=8091        换端口（也可以设环境变量 PORT）
 *   --name=客厅台式机   本机节点在「局域网联机平台」里显示的名字（也可设环境变量 CS3D_NODE_NAME）
 *   --no-open          只启动节点与窗口管理，不自动显示窗口（自动化测试用）
 *   --no-sandbox       跳过 Chromium 沙箱（Linux 受限环境自动启用）
 *   --doctor           环境自检：输出系统 / 显示 / 权限 / 网络 / GPU / 端口 诊断报告后退出
 *   --version          打印客户端版本后退出
 */
const { app, BrowserWindow, Menu, dialog, shell, ipcMain, session } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const dgram = require('dgram');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CLIENT_NAME = 'CS3D 自研桌面终端';
const CLIENT_VER = '4.74';
const PLAT = process.platform;

// 打包版 argv 是 [exe, ...args]，源码版是 [electron, appPath, ...args]
const args = process.argv.slice(app.isPackaged ? 1 : 2);
const NO_OPEN = args.includes('--no-open') || process.env.CS3D_NO_OPEN === '1';
const DOCTOR = args.includes('--doctor') || args.includes('--check');
const SHOW_VERSION = args.includes('--version') || args.includes('-v');
let port = parseInt(process.env.PORT || '8090', 10);
let nodeName = process.env.CS3D_NODE_NAME || '';
for (const a of args) {
  const m = /^--port=(\d+)$/.exec(a); if (m) port = +m[1];
  const n = /^--name=(.+)$/.exec(a); if (n) nodeName = n[1];
}

let win = null;
let serverChild = null;
let serverLog = '';
let serverExited = false;
let serverExitCode = null;
let quitting = false;
let logFile = null;

/* ---------- 平台早期处理（必须在 app ready 之前） ---------- */
const PLAT_TAG = PLAT === 'win32' ? 'Windows' : PLAT === 'darwin' ? 'macOS' : PLAT === 'linux' ? 'Linux' : PLAT;
if (PLAT === 'win32') {
  // 让 Windows 任务栏把窗口归到 CS3D 名下（固定到任务栏 / 通知分组）
  try { app.setAppUserModelId('com.zyf375.cs3d'); } catch (e) {}
}
// v4.74：系统「关于」面板 / 帮助菜单显示作者信息（作者 zyf · GitHub @zyf375）
try {
  app.setAboutPanelOptions({
    applicationName: 'CS3D · 局域网 3D 反恐精英',
    applicationVersion: CLIENT_VER,
    version: CLIENT_VER,
    copyright: '© 2027 zyf · GitHub @zyf375',
    credits: '作者：zyf（GitHub @zyf375）\nCS3D 作者 · 独立开发者\n项目仓库：github.com/zyf375/CS3D',
  });
} catch (e) {}
function linuxUsernsRestricted() {
  if (PLAT !== 'linux') return false;
  const read = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
  const u = read('/proc/sys/kernel/unprivileged_userns_clone');
  if (u === '0') return { why: 'kernel.unprivileged_userns_clone=0' };
  const a = read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns');
  if (a === '1') return { why: 'AppArmor restrict_unprivileged_userns=1（Ubuntu 24.04+）' };
  return false;
}
const NEED_NO_SANDBOX = (() => {
  if (args.includes('--no-sandbox') || process.env.CS3D_NO_SANDBOX === '1') return 'args/env';
  if (PLAT === 'linux') { const r = linuxUsernsRestricted(); if (r) return r.why; }
  return '';
})();
if (NEED_NO_SANDBOX && NEED_NO_SANDBOX !== 'args/env') {
  try { app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('disable-setuid-sandbox'); } catch (e) {}
}

/* ---------- 日志（同时写到 userData/logs/cs3d-client.log） ---------- */
function logLine(s) {
  const line = `[${new Date().toISOString()}] ${s}`;
  try { process.stdout.write(line + '\n'); } catch (e) {}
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
function tcpPortFree(p) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen(p, '0.0.0.0');
  });
}
function udpPortFree(p) {
  return new Promise((resolve) => {
    let sock, done = false;
    const fin = (v) => { if (done) return; done = true; try { sock.close(); } catch (e) {} resolve(v); };
    try { sock = dgram.createSocket({ type: 'udp4', reuseAddr: false }); } catch (e) { return resolve(false); }
    sock.once('error', () => fin(false));
    sock.once('listening', () => fin(true));
    try { sock.bind(p, '0.0.0.0'); } catch (e) { fin(false); }
  });
}
async function nextFreePort(start) {
  for (let p = start + 1; p <= start + 20; p++) {
    if (await tcpPortFree(p)) return p;
  }
  return start + 1;
}

/* ---------- 拉起本机节点 server.js（用 Electron 自带 Node 运行时，无需另装 Node.js） ---------- */
function startServer() {
  const serverPath = path.join(ROOT, 'server.js');
  const env = { ...process.env, PORT: String(port), ELECTRON_RUN_AS_NODE: '1' };
  if (nodeName) env.CS3D_NODE_NAME = nodeName;
  logLine(`启动本机节点：${serverPath}（端口 ${port}）`);
  serverChild = spawn(process.execPath, [serverPath], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const onData = (buf) => {
    const s = buf.toString('utf8');
    try { process.stdout.write(s); } catch (e) {}
    serverLog = (serverLog + s).slice(-8000);
  };
  serverChild.stdout.on('data', onData);
  serverChild.stderr.on('data', onData);
  serverChild.on('error', (err) => { logLine('本机节点启动失败：' + err.message); serverExited = true; });
  serverChild.on('exit', (code, sig) => {
    serverExited = true; serverExitCode = code;
    logLine(`本机节点退出：code=${code} sig=${sig}`);
    if (!quitting && win && !win.isDestroyed()) onServerGone(code);
  });
}

function onServerGone(code) {
  const inUse = /EADDRINUSE/.test(serverLog);
  if (inUse) {
    const next = port + 1;
    dialog.showMessageBox(win, {
      type: 'warning',
      title: 'CS3D 端口被占用',
      message: `端口 ${port} 已被其他程序占用`,
      detail: `本机节点无法在 ${port} 启动（另一份 CS3D 或别的程序占用了它）。\n可以改用相邻端口 ${next} 重新启动 CS3D；也可以先关闭占用 ${port} 的程序再试。`,
      buttons: [`改用 ${next} 重新启动`, '退出'],
      defaultId: 0, cancelId: 1,
    }).then((r) => {
      if (r.response === 0) relaunchWithPort(next);
      else { quitting = true; app.quit(); }
    });
  } else {
    dialog.showMessageBox(win, {
      type: 'error', title: 'CS3D 本机节点已停止', message: '本机节点意外退出',
      detail: (serverLog.trim().slice(-1500) || `退出码 ${code}；日志：${logFile || 'userData/logs/cs3d-client.log'}`),
      buttons: ['退出'],
    }).then(() => { quitting = true; app.quit(); });
  }
}

function relaunchWithPort(np) {
  quitting = true;
  const clean = process.argv.slice(1).filter((a) => !/^--port=/.test(a) && !a.startsWith('--no-sandbox'));
  clean.push(`--port=${np}`);
  try { app.relaunch({ args: clean }); } catch (e) { logLine('relaunch 失败：' + e.message); }
  app.exit(0);
}

function stopServer() {
  if (!serverChild || serverExited) return;
  try {
    if (PLAT === 'win32' && serverChild.pid) {
      spawn('taskkill', ['/pid', String(serverChild.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    } else {
      serverChild.kill('SIGTERM');
    }
  } catch (e) {}
}

/* ---------- 主窗口 ---------- */
function iconForWindow() {
  if (PLAT === 'win32') { const p = path.join(__dirname, 'assets', 'icon.ico'); return fs.existsSync(p) ? p : undefined; }
  const p = path.join(__dirname, 'assets', 'icon.png');
  return fs.existsSync(p) ? p : undefined;
}

const URL_LOCAL = `http://127.0.0.1:${port}/?desktop=1&client=electron&os=${PLAT}`;

function createWindow() {
  const icon = iconForWindow();
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1024, minHeight: 640,
    show: false, frame: true, autoHideMenuBar: true,
    backgroundColor: '#05070d',
    title: 'CS3D · 局域网 3D 反恐精英',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      backgroundThrottling: false, spellcheck: false, webSecurity: true,
    },
  });
  try { if (PLAT !== 'darwin' && icon) win.setIcon(icon); } catch (e) {}
  win.setMenuBarVisibility(false);
  if (PLAT !== 'darwin') win.setMenu(null);
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 3) logLine('[renderer error] ' + String(message).slice(0, 400));
  });

  // 加载中显示的过渡页（避免白屏）
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
    `<!doctype html><meta charset="utf-8"><style>html,body{height:100%;margin:0;background:#05070d;color:#9fe9ff;font-family:"Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:16px}` +
    `.l{font-size:44px;font-weight:900;letter-spacing:4px}.l b{color:#ff2e63}.bar{width:280px;height:4px;background:#0d2338;border-radius:2px;overflow:hidden}` +
    `.bar i{display:block;width:40%;height:100%;background:linear-gradient(90deg,#00e5ff,#ff2e63);animation:s 1.1s ease-in-out infinite alternate}` +
    `@keyframes s{from{transform:translateX(-60%)}to{transform:translateX(180%)}}.t{font-size:13px;opacity:.75;text-align:center;line-height:1.7}</style>` +
    `<div class="l">CS<b>3D</b></div><div class="bar"><i></i></div>` +
    `<div class="t">${CLIENT_NAME} v${CLIENT_VER} · ${PLAT_TAG}<br>正在启动自研桌面终端 · 等待本机节点就绪…</div>`
  ));

  win.once('ready-to-show', () => {
    if (NO_OPEN) logLine('--no-open：窗口已创建但不显示');
    else if (!DOCTOR && !SHOW_VERSION) { win.show(); win.focus(); }
  });

  // 快捷键：F11 全屏 · F12 调试工具 · 屏蔽 Ctrl+R / F5 误刷新（F5 在游戏里是快速存档）
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const k = String(input.key || '').toLowerCase();
    if (k === 'f11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); return; }
    if (k === 'f12') { win.webContents.toggleDevTools(); e.preventDefault(); return; }
    if ((input.control && (k === 'r' || (input.shift && k === 'r'))) || k === 'f5') e.preventDefault();
  });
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

  // v4.34：渲染进程崩溃 / 页面无响应 → 弹窗让玩家选择重新加载或退出（Windows / Linux 同样生效）
  win.webContents.on('render-process-gone', (_e, details) => {
    logLine('渲染进程退出：' + JSON.stringify(details));
    if (quitting || !win || win.isDestroyed()) return;
    dialog.showMessageBox(win, {
      type: 'error', title: 'CS3D 渲染进程异常', message: '游戏界面意外退出',
      detail: `原因：${details.reason || 'unknown'}。可以重新加载界面继续（联机中会回到主菜单）。`,
      buttons: ['重新加载', '退出'], defaultId: 0, cancelId: 1,
    }).then((r) => {
      if (r.response === 0) { try { win.loadURL(URL_LOCAL); } catch (e) {} }
      else { quitting = true; app.quit(); }
    });
  });
  win.on('unresponsive', () => logLine('窗口无响应（unresponsive）'));
  win.on('closed', () => { win = null; });
}

/* ---------- --doctor 环境自检（Windows / Linux 通用） ---------- */
async function runDoctor() {
  const L = [];
  const add = (k, v) => L.push(`${k}：${v}`);
  add('CS3D 自研桌面终端', `v${CLIENT_VER}（Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}）`);
  add('作者', 'zyf · GitHub @zyf375 · github.com/zyf375/CS3D');
  add('操作系统', `${PLAT_TAG} ${os.release()} · ${process.arch} · ${os.type()}`);
  add('CPU / 内存', `${(os.cpus()[0] && os.cpus()[0].model || '未知')} × ${os.cpus().length} 核 · 总内存 ${(os.totalmem() / 1073741824).toFixed(1)} GB · 可用 ${(os.freemem() / 1073741824).toFixed(1)} GB`);
  add('用户数据目录', app.getPath('userData'));
  add('程序目录', ROOT);
  add('安装位置', app.isPackaged ? '预打包客户端（CS3D.exe / CS3D）' : '源码目录（electron .）');
  add('启动参数', `端口 ${port} · 节点名 ${nodeName || '(默认主机名 ' + os.hostname() + ')'}${NO_OPEN ? ' · --no-open' : ''}`);
  if (PLAT === 'linux') {
    add('桌面会话', `DISPLAY=${process.env.DISPLAY || '(空)'} · WAYLAND_DISPLAY=${process.env.WAYLAND_DISPLAY || '(空)'} · XDG_SESSION_TYPE=${process.env.XDG_SESSION_TYPE || '(空)'}`);
    const r = linuxUsernsRestricted();
    add('Chromium 沙箱', NEED_NO_SANDBOX ? `已自动/手动启用 --no-sandbox（${NEED_NO_SANDBOX}）` : '正常（未检测到 user namespace / AppArmor 限制）');
    if (r) add('沙箱限制原因', r.why);
    const sb = path.join(path.dirname(process.execPath), 'chrome-sandbox');
    try { if (fs.existsSync(sb)) { const st = fs.statSync(sb); add('chrome-sandbox', `mode ${(st.mode & 0o7777).toString(8)} · uid ${st.uid}${(st.mode & 0o4000) && st.uid === 0 ? '（setuid root，正常）' : '（未 setuid root）'}`); } } catch (e) {}
  } else if (PLAT === 'win32') {
    add('AppUserModelId', 'com.zyf375.cs3d');
    add('防火墙', '首次启动请在 Windows 安全警报勾选「专用网络」；漏点可运行 allow-firewall.bat（管理员）放行 TCP ' + port + ' / UDP 45654');
  }
  // 网络
  try {
    const ifs = os.networkInterfaces() || {};
    const lines = [];
    for (const name of Object.keys(ifs)) for (const a of ifs[name] || []) {
      if (a.family === 'IPv4' && !a.internal) lines.push(`${a.address} (${name})`);
    }
    add('局域网 IPv4', lines.length ? lines.join(' · ') : '（未发现局域网地址，请检查 Wi-Fi / 网线）');
  } catch (e) { add('局域网 IPv4', '读取失败：' + e.message); }
  add('TCP 端口 ' + port, (await tcpPortFree(port)) ? '空闲' : '已被占用（若是另一份 CS3D 会直接复用；否则请用 --port=8091）');
  add('UDP 端口 45654', (await udpPortFree(45654)) ? '空闲' : '已被占用（可能已有 CS3D 在广播）');
  const info = await probeInfo(600);
  add('本机节点探测', info ? `已在运行 · v${info.version || '?'} · ${(info.lan && info.lan.name) || ''}` : '未运行（启动客户端时会自动拉起）');
  // GPU
  try {
    const g = await Promise.race([app.getGPUInfo('basic').catch(() => null), sleep(2500).then(() => null)]);
    const devs = ((g && g.gpuDevice) || []).map((d) => d.deviceString || d.deviceId || '').filter(Boolean);
    add('GPU', devs.length ? devs.join(' / ') : (g ? '未识别（虚拟机 / 远程桌面时可能是软件渲染）' : '查询超时（无 GPU 或驱动异常，客户端将自动回退软件渲染）'));
  } catch (e) { add('GPU', '查询失败：' + e.message); }
  add('日志文件', logFile || path.join(app.getPath('userData'), 'logs', 'cs3d-client.log'));
  const text = L.join('\n') + '\n';
  try { process.stdout.write(text); } catch (e) {}
  let outFile = '';
  try {
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    outFile = path.join(dir, 'cs3d-doctor.txt');
    fs.writeFileSync(outFile, `CS3D 环境自检报告（${new Date().toLocaleString()}）\n` + '='.repeat(56) + '\n' + text, 'utf8');
  } catch (e) {}
  if (!process.env.CS3D_DOCTOR_QUIET) {
    try {
      await dialog.showMessageBox({
        type: 'info', title: 'CS3D 环境自检',
        message: 'CS3D 环境自检完成',
        detail: text.slice(0, 1800) + (outFile ? `\n\n报告已保存：${outFile}` : ''),
        buttons: ['确定'],
      });
    } catch (e) {}
  }
  quitting = true;
  app.exit(0);
}

/* ---------- 等待节点就绪并加载游戏 ---------- */
async function waitForServerAndLoad() {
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
      const inUse = /EADDRINUSE/.test(serverLog) || !(await tcpPortFree(port));
      if (inUse) {
        const next = await nextFreePort(port);
        const r = await dialog.showMessageBox(win, {
          type: 'warning', title: 'CS3D 启动失败：端口被占用',
          message: `端口 ${port} 已被占用，本机节点没能启动`,
          detail: `可以改用空闲端口 ${next} 重新启动 CS3D。`,
          buttons: [`改用 ${next} 重新启动`, '退出'], defaultId: 0, cancelId: 1,
        });
        if (r.response === 0) return relaunchWithPort(next);
      } else {
        await dialog.showMessageBox(win, {
          type: 'error', title: 'CS3D 启动失败', message: `本机节点在 30 秒内没有就绪（端口 ${port}）`,
          detail: (serverLog.trim().slice(-1500) || '未收到节点日志。可查看日志：' + (logFile || 'userData/logs/cs3d-client.log')),
          buttons: ['退出'],
        });
      }
    }
    quitting = true; app.quit();
    return;
  }
  logLine(`本机节点就绪：${(info.lan && info.lan.name) || ''} v${info.version || '?'}，加载 ${URL_LOCAL}`);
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
// --doctor / --version 是纯命令行诊断，不应被正在运行的游戏窗口挡住
const gotLock = (DOCTOR || SHOW_VERSION) ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });

  app.whenReady().then(async () => {
    const sess = PLAT === 'linux' ? ` · 会话 ${process.env.XDG_SESSION_TYPE || (process.env.WAYLAND_DISPLAY ? 'wayland' : process.env.DISPLAY ? 'x11' : '无显示')}` : '';
    logLine(`${CLIENT_NAME} v${CLIENT_VER} 启动（${PLAT_TAG}/${process.arch} ${os.release()} · Electron ${process.versions.electron} · 端口 ${port}${sess}${NEED_NO_SANDBOX ? ' · 沙箱: ' + NEED_NO_SANDBOX : ''}）`);
    if (SHOW_VERSION) {
      try { process.stdout.write(`${CLIENT_NAME} v${CLIENT_VER} (Electron ${process.versions.electron}, ${PLAT_TAG} ${process.arch})\n`); } catch (e) {}
      quitting = true; app.exit(0); return;
    }
    if (DOCTOR) { await runDoctor(); return; }
    Menu.setApplicationMenu(null);
    try {
      session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
        try {
          const u = new URL(details.requestingUrl || (wc && wc.getURL()) || '');
          cb(u.hostname === '127.0.0.1' || u.hostname === 'localhost');
        } catch (e) { cb(false); }
      });
    } catch (e) {}
    ipcMain.on('cs3d:toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
    ipcMain.on('cs3d:quit', () => { quitting = true; app.quit(); });
    ipcMain.handle('cs3d:info', () => ({ name: CLIENT_NAME, version: CLIENT_VER, electron: process.versions.electron, chrome: process.versions.chrome, platform: PLAT, arch: process.arch, port }));

    createWindow();
    waitForServerAndLoad();
  });

  process.on('SIGINT', () => { quitting = true; stopServer(); setTimeout(() => process.exit(0), 300); });
  process.on('SIGTERM', () => { quitting = true; stopServer(); setTimeout(() => process.exit(0), 300); });
  // 未捕获异常：落盘 + 日志（不静默闪退）
  process.on('uncaughtException', (err) => {
    logLine('uncaughtException: ' + (err && err.stack || err));
    try {
      if (win && !win.isDestroyed()) dialog.showErrorBox('CS3D 客户端内部错误', String(err && err.message || err));
    } catch (e) {}
  });
  process.on('unhandledRejection', (err) => { logLine('unhandledRejection: ' + (err && err.stack || err)); });
  app.on('window-all-closed', () => { quitting = true; app.quit(); });
  app.on('before-quit', () => { quitting = true; stopServer(); });
  app.on('will-quit', () => { stopServer(); });
  app.on('activate', () => { if (!win && app.isReady()) { createWindow(); waitForServerAndLoad(); } });
}
