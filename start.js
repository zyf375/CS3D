#!/usr/bin/env node
'use strict';
/*
 * CS3D · 浏览器回退启动器（v4.33 起默认入口为 Electron 自研桌面终端 electron/main.js；本文件仅在没有 Electron 运行时 / --browser 时作为回退）—— v4.43「故事逻辑线延长 9 章 + hold/hack 新目标 · v4.42 地铁连通 + 故事模式去传送（1/4 号口候梯厅直通 B1→B2 楼梯 · B1 洞口护栏 · 东竖井 B1⇄B3 泵房 12m 双跑楼梯 · 章节衔接不传送跑图 · 阵亡原地重新部署）」· v4.41「载具物理 2.0 + 油门/氮气（功率受限牵引 + 电子油门 + 自动变速箱 + 风阻 v² · 按住 Shift 氮气 N₂O · 加速抬头/点头/侧倾/换挡顿挫 + 氮气蓝焰/回火/轮胎烟 + FOV 推背 · 肌肉车『蛮牛』· 速度表油门开度条 + 氮气瓶条）」· 上一版 v4.40「城市布局 4.0 + 载具速率（空地再开发 12 处 + 速度表 + 速率倍率 0.60×~1.60×）」· v4.39「高楼 2.0（逐层真墙 + 可打碎玻璃 + 楼梯/电梯/自动扶梯 + 15 种功能房间）」· 上一版 v4.38「断肢影响动作 2.0（断臂不能开镜 · 换弹/切枪变慢 · 后坐扩散更大 · 单手歪枪；断腿禁跳禁冲刺禁二段跳 · 移速 42% · 瘸行；双腿全断强制匍匐；HUD 断肢角标）」· v4.37「设置中心 + 主菜单精简」· 上一版 v4.36「渲染加速 2.0（角色/行人距离 LOD · 雷达底图离屏烘焙 · 物理/警力/HUD/材质同步按 CPU 档降频 · CPU 档 0.4× 分辨率 / 单点光 / 收紧视距 / 关雨丝·浮尘·窗玻璃）」· 上一版 v4.35「换弹动作与人物动作大升级（第一人称双臂分阶段换弹 + 第三人称动作 2.0）」· 上一版 v4.34「Windows / Linux 双适配加强」· 更早 v4.32「街头百业 + 城市物品扩容（17 种街头职业：7 类小吃 / 杂货摊位 + 乞丐 / 街头艺人 / 擦鞋匠 / 卖报人 / 算命 / 画师 / 协管员 / 摄影师 / 外卖骑手 / 遛狗人 · 摊位招牌 + 热气炭烟 + 22 张可坐塑料凳 · InstancedMesh 628 件街头杂物 · 21 种街头物品 + 16 种街头货摊 + 打赏施舍 · 街道设施 409 → 542 件）」· 上一版 v4.31「燃烧 / 爆炸 / 打碎 逻辑 2.0（火格蔓延 + 风向 + 油桶殉爆 + 冰霜灭火 · 统一爆炸预设 + 遮挡 + 破片 + 连锁 · 分阶段裂纹 + 玻璃两段碎）」· 更早 v4.30「弹射物引擎 2.0（RPG-7 火箭弹 / M79 榴弹真实弹道 · 子弹下坠 + 跳弹 + 穿透 · 10 种投掷物独立物理）」· 更早 v4.29「城市建模优化 · 屋顶不再贴窗户贴图（14 种真实屋面材质 + 女儿墙 / 设备间 / 水箱 / 光伏 / 屋顶花园 / 避雷针）」· 更早 v4.26「城市布局 3.0（中环新城 6 组团：口袋广场 + 新式楼宇）+ 明珠塔三条腿重做」· v4.25「单机 / 故事模式存档 · 自动存档 + 快速存档 F5/F8 + 3 手动槽位 + 继续游戏」· v4.24「网络层 3.0 · P2P 更稳 / 断线重连状态机 / F9 网络诊断面板 / 房间码一键加入 / STUN 开关」· v4.19「任务交互 2.0」· v4.16「载具耐久 · 车窗可碎 · 水上载具」· v4.15「警察局 · 警员跟班派遣（山脊新城警察局东门外派遣亭 / 值班警长 / F 申请 1~2 名持枪巡警跟班 · 跟随 · 自动与 T 组织据点守卫交火 · 通缉拒绝 · 召回）」· v4.14「T 组织产业网络 + 支援系统（8 处产业据点 / 产业资金与支援点经济 / K 面板呼叫援军·空投·火力覆盖 / CT 可突袭核心）」· v4.13「NPC 交易 + NPC 上车 · 随身摊 9 类货摊 / 交情折扣 / 自动补货 · 9 种车型座椅表 / 停车招呼路人搭车 / 乘员坐姿与求生态」· v4.12「建模精修 2.0 · 程序化 PBR 表面贴图 / 武器·载具·道具·地标 · 刹车卡钳 · 公交广告灯箱」· v4.11「周边地标 2.0」· v4.10「人物建模 6.0 · 解剖级手部与 IK 持枪手臂」· v4.9「赛博朋克城市 · 霓虹灯带 / 错落楼冠 / 全息招牌与 LED 巨幕 / 天轨车流 / 霓虹雨 / 路牌与导视光柱」· v4.8「屋顶 3.0」· v4.7「徽章装卸制 · 2 个徽章槽 / 驱动键只留 G 与 T（槽1=G · 槽2=T）/ 装到哪个槽就用哪个键」· v4.6「城市生活 · 393 件街道道具 / 消防栓可拧开喷水 / 长椅躺椅就座 / C 键站蹲趴仰躺姿态 / 售货机邮筒电话亭交互 / 21 枚徽章」· v3.3 每台电脑装同一个客户端
 *   node start.js                     → 自动识别系统 → 启动本机节点（服务器 + 局域网 UDP 广播）→ 用桌面窗口（App 模式）打开 CS3D
 *   node start.js --no-open           → 只启动节点，不打开窗口（当纯主机 / 自动测试用）
 *   node start.js --port=8091         → 换端口（也可以设环境变量 PORT）
 *   node start.js --name=客厅台式机     → 本机节点在「局域网联机平台」里显示的名字（也可设环境变量 CS3D_NODE_NAME）
 *   node start.js --browser           → 不用 App 窗口，改用系统默认浏览器打开
 *
 * 说明：每台电脑都解压运行同一份 CS3D 客户端。
 *   - 每台都会启动一个「本机节点」（server.js）：本机可开房当主机，同时在局域网 UDP 45654 广播自己的房间；
 *   - 打开主菜单后「局域网联机平台」会自动列出同一 Wi-Fi 下其他电脑的房间与延迟（ping），点「加入」直接连到对方主机开玩；
 *   - 也支持在「手动连接」里填对方 IP:端口 直连；房间内玩家之间继续用 WebRTC P2P 直连同步状态。
 *
 * Windows：双击 start.bat 就会调用本文件；macOS：双击 start.command；Linux：./start.sh
 */
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');

const args = process.argv.slice(2);
const NO_OPEN = args.includes('--no-open') || process.env.CS3D_NO_OPEN === '1';
const FORCE_BROWSER = args.includes('--browser') || process.env.CS3D_APP_WINDOW === '0';
let port = parseInt(process.env.PORT || '8090', 10);
let nodeName = process.env.CS3D_NODE_NAME || '';
for (const a of args) {
  const m = /^--port=(\d+)$/.exec(a); if (m) port = +m[1];
  const n = /^--name=(.+)$/.exec(a); if (n) nodeName = n[1];
}

const PLAT = process.platform;   // 'win32' | 'darwin' | 'linux' | …
const OS_NAME = PLAT === 'win32' ? 'Windows' : PLAT === 'darwin' ? 'macOS' : PLAT === 'linux' ? 'Linux' : PLAT;
const ROOT = __dirname;
const URL_LOCAL = `http://localhost:${port}/?desktop=1`;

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

console.log(`[CS3D 客户端] 检测到系统：${OS_NAME}（${PLAT} · Node ${process.version}）`);
console.log(`[CS3D 客户端] 正在启动本机节点…… 端口 ${port}（关闭本窗口即停止本机节点）`);

// ③ 子进程启动本机节点 server.js（含局域网发现 UDP 45654）
let stopping = false;
const childEnv = { ...process.env, PORT: String(port) };
if (nodeName) childEnv.CS3D_NODE_NAME = nodeName;
const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
  cwd: ROOT, env: childEnv, stdio: 'inherit',
});
child.on('exit', (code) => { if (!stopping) process.exit(code == null ? 0 : code); });

function stop() { stopping = true; try { child.kill(); } catch (e) {} setTimeout(() => process.exit(0), 150); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

/* ④ 节点就绪检测 + 取本机节点信息（名字 / ID / 局域网地址 / 房间） */
function httpGetJson(pathname, cb) {
  const req = http.get({ host: '127.0.0.1', port, path: pathname, timeout: 800 }, (res) => {
    let b = '';
    res.setEncoding('utf8');
    res.on('data', (c) => { if (b.length < 32768) b += c; });
    res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} cb(res.statusCode === 200 ? j : null); });
  });
  req.on('error', () => cb(null));
  req.on('timeout', () => { req.destroy(); cb(null); });
}

/* ⑤ 找一台 Chromium 内核浏览器，用「桌面应用窗口」（--app=，没有地址栏 / 标签页，像装了一个客户端）打开 */
function findChromium() {
  if (process.env.CS3D_BROWSER_BIN && fs.existsSync(process.env.CS3D_BROWSER_BIN)) return process.env.CS3D_BROWSER_BIN;
  const cands = [];
  if (PLAT === 'win32') {
    const la = process.env.LOCALAPPDATA || '', pf = process.env.ProgramFiles || 'C:\\Program Files', pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    cands.push(
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(la, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    );
  } else if (PLAT === 'darwin') {
    cands.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    );
  } else {
    for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) {
      try { const r = spawnSync('which', [name], { encoding: 'utf8' }); const p = r && r.stdout && r.stdout.trim(); if (p && fs.existsSync(p)) cands.push(p); } catch (e) {}
    }
  }
  for (const c of cands) { try { if (c && fs.existsSync(c)) return c; } catch (e) {} }
  return null;
}

function openAppWindow(u) {
  const bin = findChromium();
  if (!bin) return false;
  try {
    const p = spawn(bin, [`--app=${u}`, '--window-size=1440,920', '--class=CS3D'], { detached: true, stdio: 'ignore' });
    p.on('error', () => {});
    p.unref();
    return true;
  } catch (e) { return false; }
}

function openBrowser(u) {
  if (NO_OPEN) {
    console.log(`[CS3D 客户端] 已跳过自动打开窗口（--no-open），请手动访问：http://localhost:${port}/`);
    return;
  }
  if (!FORCE_BROWSER && openAppWindow(u)) {
    console.log(`[CS3D 客户端] 已用桌面窗口（Chromium App 模式，无地址栏）打开 CS3D —— 本机就是一台联机节点`);
    return;
  }
  console.log(`[CS3D 客户端] 正在用系统默认浏览器打开 ${u}`);
  const fail = () => console.log(`[CS3D 客户端] 没能自动打开浏览器，请手动访问：http://localhost:${port}/`);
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
  httpGetJson('/api/info', (info) => {
    if (info) {
      clearInterval(timer);
      httpGetJson('/api/lan', (lan) => {
        const self = (lan && lan.self) || {};
        const ips = (self.ips && self.ips.length ? self.ips : (info.ips || []));
        const name = (info.lan && info.lan.name) || nodeName || os.hostname() || 'CS3D 电脑';
        console.log('');
        console.log('  ╔══════════════════════════════════════════════════════════════════╗');
        console.log('  ║       CS3D · 联机客户端已就绪（每台电脑装同一个客户端）            ║');
        console.log('  ╚══════════════════════════════════════════════════════════════════╝');
        console.log(`  本机节点：${name}（ID ${(info.lan && info.lan.nodeId) || '-'} · v${info.version || '4.57'}）`);
        console.log(`  本机地址：http://localhost:${port}/     （换端口：--port=8091；换节点名：--name=客厅台式机）`);
        for (const ip of ips) console.log(`  局域网地址：http://${ip}:${port}/   ← 同一 Wi-Fi 下的其他电脑在「局域网联机平台」里会自动看到这台电脑`);
        console.log(`  局域网发现：UDP ${(lan && lan.udpPort) || 45654} 广播中 ${lan && self.discovery ? '（正常）' : '（未广播，可用手动 IP:端口 连接）'}`);
        console.log('  怎么联机：① 在本机「局域网联机平台」点「＋ 在本机开房并进入」当主机；');
        console.log('            ② 同一 Wi-Fi 下的其他电脑也运行 CS3D → 主菜单会自动列出你的房间 → 点「加入」直接连到你的电脑开玩；');
        console.log('            ③ 也可以在「手动连接」里填对方 IP:端口；房间内玩家之间自动用 WebRTC P2P 直连同步。');
        console.log('            ④ 进房间后点「👁 以观战身份进入」可以只看不打（自由飞行 / 跟随玩家），不占队、不扣命。');
        console.log('');
        setTimeout(() => openBrowser(URL_LOCAL), 250);
      });
    } else if (++tries > 60) {      // 最多等 18 秒
      clearInterval(timer);
      console.log(`[CS3D 客户端] 等待本机节点超时，请手动访问：http://localhost:${port}/`);
    }
  });
}, 300);