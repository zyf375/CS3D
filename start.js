#!/usr/bin/env node
'use strict';
/*
 * CS3D · 跨平台一键启动器（Windows / macOS / Linux 通用）
 *   node start.js              → 自动识别系统 → 启动服务器 → 用默认浏览器打开游戏
 *   node start.js --no-open    → 只启动服务器，不打开浏览器
 *   node start.js --port=8091  → 换端口（也可以设环境变量 PORT）
 *
 * Windows：双击 start.bat 就会调用本文件（不需要手动开浏览器）
 * macOS / Linux：./start.sh 或 node start.js
 */
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const path = require('path');

const args = process.argv.slice(2);
const NO_OPEN = args.includes('--no-open') || process.env.CS3D_NO_OPEN === '1';
let port = parseInt(process.env.PORT || '8090', 10);
for (const a of args) { const m = /^--port=(\d+)$/.exec(a); if (m) port = +m[1]; }

const PLAT = process.platform;   // 'win32' | 'darwin' | 'linux' | …
const OS_NAME = PLAT === 'win32' ? 'Windows' : PLAT === 'darwin' ? 'macOS' : PLAT === 'linux' ? 'Linux' : PLAT;
const ROOT = __dirname;
const URL_LOCAL = `http://localhost:${port}/`;

// ① Node 版本检查（需要 18+）
const major = +process.versions.node.split('.')[0];
if (major < 18) {
  console.log(`[CS3D] 需要 Node.js 18 或更新版本（当前 ${process.version}），请到 https://nodejs.org/ 下载 LTS 版`);
  process.exit(1);
}

// ② 依赖检查：只需要 ws（three / rapier 物理引擎已随包放在 public/vendor 里，无需联网、无需 npm install）
try { require.resolve('ws', { paths: [ROOT] }); }
catch (e) {
  console.log('[CS3D] 缺少 node_modules/ws，正在尝试 npm install ws …');
  const npm = PLAT === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['install', 'ws', '--no-audit', '--no-fund'], { cwd: ROOT, stdio: 'inherit', shell: PLAT === 'win32' });
  if (r.error || r.status !== 0) {
    console.log('[CS3D] 安装依赖失败：请确认 Node.js 已正确安装并能联网，或把完整的 node_modules/ws 放回项目目录。');
    process.exit(1);
  }
}

console.log(`[CS3D] 检测到系统：${OS_NAME}（${PLAT} · Node ${process.version}）`);
console.log(`[CS3D] 正在启动服务器…… 端口 ${port}（按 Ctrl+C 停止）`);

// ③ 子进程启动 server.js
let stopping = false;
const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
  cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'inherit',
});
child.on('exit', (code) => { if (!stopping) process.exit(code == null ? 0 : code); });

function stop() { stopping = true; try { child.kill(); } catch (e) {} setTimeout(() => process.exit(0), 150); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

// ④ 等端口通了 → 自动识别系统、用默认浏览器打开
function ping(cb) {
  const req = http.get({ host: '127.0.0.1', port, path: '/api/info', timeout: 800 }, (res) => { res.resume(); cb(res.statusCode === 200); });
  req.on('error', () => cb(false));
  req.on('timeout', () => { req.destroy(); cb(false); });
}

function openBrowser(u) {
  if (NO_OPEN) { console.log(`[CS3D] 已跳过自动打开浏览器，请手动访问：${u}`); return; }
  console.log(`[CS3D] 正在用默认浏览器打开 ${u}`);
  const fail = () => console.log(`[CS3D] 没能自动打开浏览器，请手动访问：${u}`);
  try {
    if (PLAT === 'win32') {
      // Windows：cmd /c start "" <url>（第一个空引号是窗口标题，不能省）
      const p = spawn('cmd', ['/c', 'start', '', u], { windowsHide: true, detached: true, stdio: 'ignore' });
      p.on('error', () => { try { spawn('explorer.exe', [u], { detached: true, stdio: 'ignore' }).unref(); } catch (e) { fail(); } });
      p.unref();
    } else if (PLAT === 'darwin') {
      const p = spawn('open', [u], { detached: true, stdio: 'ignore' });
      p.on('error', fail); p.unref();
    } else {
      // Linux：xdg-open → gio open → sensible-browser → $BROWSER 依次尝试
      const cmds = [['xdg-open', [u]], ['gio', ['open', u]], ['sensible-browser', [u]]];
      if (process.env.BROWSER) cmds.push([process.env.BROWSER, [u]]);
      let i = 0;
      const next = () => {
        if (i >= cmds.length) { fail(); return; }
        const [cmd, argv] = cmds[i++];
        const p = spawn(cmd, argv, { detached: true, stdio: 'ignore' });
        p.on('error', next);
        p.on('exit', (code) => { if (code !== 0) next(); });
        p.unref();
      };
      next();
    }
  } catch (e) { fail(); }
}

let tries = 0;
const timer = setInterval(() => {
  ping((ok) => {
    if (ok) {
      clearInterval(timer);
      setTimeout(() => openBrowser(URL_LOCAL), 250);
    } else if (++tries > 60) {      // 最多等 18 秒
      clearInterval(timer);
      console.log(`[CS3D] 等待服务器超时，请手动访问：${URL_LOCAL}`);
    }
  });
}, 300);