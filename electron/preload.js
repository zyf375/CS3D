'use strict';
/*
 * CS3D · 自研桌面终端（Electron）预加载脚本
 * 只向页面暴露最小、只读的桌面信息与两个安全动作（全屏切换 / 退出游戏），
 * 不向页面开放任何 Node.js 能力（contextIsolation + 无 nodeIntegration）。
 */
const { contextBridge, ipcRenderer } = require('electron');

const api = {
  isDesktop: true,
  client: 'electron',
  version: '4.56',
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.send('cs3d:toggle-fullscreen'),
  quit: () => ipcRenderer.send('cs3d:quit'),
  info: () => ipcRenderer.invoke('cs3d:info'),
  onFullscreen: (cb) => {
    const fn = (_e, v) => { try { cb(!!v); } catch (e) {} };
    ipcRenderer.on('cs3d:fullscreen', fn);
    return () => ipcRenderer.removeListener('cs3d:fullscreen', fn);
  },
};
try {
  contextBridge.exposeInMainWorld('cs3dDesktop', api);
} catch (e) {
  window.cs3dDesktop = api;
}
