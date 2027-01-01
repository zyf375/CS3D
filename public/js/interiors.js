// interiors.js — v2.9 室内装修系统（全程序化 · 贴图缓存 · 几何合批）
//   为每一栋可进入建筑 (_enterableBuilding → dressInterior) 生成：
//   ① 地板花纹（14 种：抛光砖 / 棋盘砖 / 橡木 / 旧木 / 人字拼 / 红毯 / 蓝毯 / 大理石 / 水磨石 / 水泥 / 花纹钢板 / 赛博六角砖 / 油渍水泥 / 亚麻地板）
//   ② 天花板（8 种：矿棉吸音板 / 藻井 / 铝条扣板 / 工业裸顶 / 压花锡板 / 深色石板 / 赛博灯格 / 石膏暗纹）
//   ③ 电灯（6 种灯具：LED 平板灯 / 双管荧光灯 / 工业吊灯 / 水晶吊灯 / 环形吸顶灯 / 裸灯泡；+ 壁灯；+ 动态「室内灯光池」随玩家所在楼栋照亮室内）
//   ④ 装饰：踢脚线 / 顶角线 / 墙裙 / 挂画（16 格程序化画作图集）/ 挂钟 / 安全出口灯牌 / 灭火器 / 通风口 / 裸顶管线 / 绿植
//   所有装饰按材质合批（每栋楼只增加 ~8 个 draw call），贴在室内墙面、全部无碰撞。
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/* ───────────── 哈希 & 伪随机 ───────────── */
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function rngOf(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/* ───────────── Canvas 贴图缓存 ───────────── */
const _texCache = new Map();
function tex(key, size, draw) {
  if (_texCache.has(key)) return _texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); draw(x, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texCache.set(key, t); return t;
}
function speckle(x, S, n, a, seed) {
  const r = rngOf(seed);
  for (let i = 0; i < n; i++) { const v = 70 + (r() * 150 | 0); x.fillStyle = `rgba(${v},${v},${v},${a})`; x.fillRect(r() * S, r() * S, 1 + r() * 2.4, 1 + r() * 2.4); }
}
function grout(x, S, n, col, lw) {
  x.strokeStyle = col; x.lineWidth = lw;
  for (let i = 0; i <= n; i++) { const p = i * S / n; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, S); x.stroke(); x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); }
}

/* ═════════════════════════════════════════════════════════════════════════
   地板花纹（每块画布 = tw × th 米的世界平铺单元）
   ═════════════════════════════════════════════════════════════════════════ */
const FLOORS = [
  { id: 'tileIvory', label: '米白抛光砖', tw: 2.4, th: 2.4, kind: 'both', rough: 0.26, metal: 0.1, draw: (x, S) => {
      x.fillStyle = '#b7b1a3'; x.fillRect(0, 0, S, S);
      const n = 4, c = S / n, r = rngOf(11);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = 214 + ((i * 7 + j * 13) % 4) * 5;
        x.fillStyle = `rgb(${v},${v - 5},${v - 16})`; x.fillRect(i * c + 2.5, j * c + 2.5, c - 5, c - 5);
        const g = x.createLinearGradient(i * c, j * c, i * c + c, j * c + c);
        g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.08)');
        x.fillStyle = g; x.fillRect(i * c + 2.5, j * c + 2.5, c - 5, c - 5);
        // 大理石细纹
        x.strokeStyle = 'rgba(150,140,125,0.22)'; x.lineWidth = 1.2;
        for (let k = 0; k < 2; k++) { x.beginPath(); const sx = i * c + r() * c, sy = j * c; x.moveTo(sx, sy); x.bezierCurveTo(sx + r() * 20 - 10, sy + c * 0.4, sx + r() * 24 - 12, sy + c * 0.7, sx + r() * 16 - 8, sy + c); x.stroke(); }
      }
      grout(x, S, n, 'rgba(96,90,80,0.6)', 3);
    } },
  { id: 'tileCheck', label: '黑白棋盘砖', tw: 1.6, th: 1.6, kind: 'both', rough: 0.3, metal: 0.06, draw: (x, S) => {
      const n = 4, c = S / n, r = rngOf(23);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const dark = (i + j) % 2 === 0;
        x.fillStyle = dark ? '#1d2026' : '#e3ded2'; x.fillRect(i * c, j * c, c, c);
        const g = x.createLinearGradient(i * c, j * c, i * c + c, j * c + c);
        g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
        x.fillStyle = g; x.fillRect(i * c, j * c, c, c);
      }
      speckle(x, S, 220, 0.08, 5);
      grout(x, S, n, 'rgba(70,68,64,0.75)', 2.4);
    } },
  { id: 'plankOak', label: '橡木地板', tw: 1.8, th: 1.8, kind: 'both', rough: 0.5, metal: 0.03, draw: (x, S) => {
      const rows = 6, rh = S / rows, r = rngOf(31);
      for (let j = 0; j < rows; j++) {
        const off = (j % 2) * 0.5 + (j % 3) * 0.17; const cols = 3, cw = S / cols;
        for (let i = -1; i < cols; i++) {
          const tone = 0.86 + r() * 0.22;
          const R = 158 * tone, G = 112 * tone, B = 66 * tone;
          x.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
          x.fillRect((i + off) * cw, j * rh, cw, rh);
          // 木纹
          x.strokeStyle = `rgba(70,44,22,${0.16 + r() * 0.16})`; x.lineWidth = 1.1;
          for (let k = 0; k < 4; k++) { const yy = j * rh + r() * rh; x.beginPath(); x.moveTo((i + off) * cw, yy); x.bezierCurveTo((i + off + 0.33) * cw, yy + r() * 7 - 3.5, (i + off + 0.66) * cw, yy + r() * 7 - 3.5, (i + off + 1) * cw, yy + r() * 4 - 2); x.stroke(); }
          x.fillStyle = 'rgba(40,26,12,0.55)'; x.fillRect((i + off + 1) * cw - 1.2, j * rh, 1.6, rh);
        }
        x.fillStyle = 'rgba(40,26,12,0.5)'; x.fillRect(0, j * rh, S, 1.4);
      }
    } },
  { id: 'plankWorn', label: '旧木地板', tw: 1.8, th: 1.8, kind: 'rough', rough: 0.78, metal: 0.02, draw: (x, S) => {
      const rows = 5, rh = S / rows, r = rngOf(47);
      for (let j = 0; j < rows; j++) {
        const off = (j % 2) * 0.4;
        for (let i = -1; i < 3; i++) {
          const tone = 0.6 + r() * 0.3;
          x.fillStyle = `rgb(${(112 * tone) | 0},${(82 * tone) | 0},${(52 * tone) | 0})`;
          x.fillRect((i + off) * S / 2.4, j * rh, S / 2.4, rh);
          x.fillStyle = 'rgba(20,14,8,0.6)'; x.fillRect((i + off + 1) * S / 2.4 - 2, j * rh, 2.4, rh);
          for (let k = 0; k < 5; k++) { x.fillStyle = `rgba(30,20,10,${0.15 + r() * 0.3})`; x.fillRect((i + off) * S / 2.4 + r() * 70, j * rh + r() * rh, 6 + r() * 30, 1.5); }
          // 缺口
          if (r() < 0.35) { x.fillStyle = 'rgba(22,18,14,0.7)'; x.fillRect((i + off) * S / 2.4 + r() * 50, j * rh + rh - 8, 10 + r() * 22, 6); }
        }
        x.fillStyle = 'rgba(14,10,6,0.7)'; x.fillRect(0, j * rh, S, 2);
      }
      speckle(x, S, 260, 0.1, 3);
    } },
  { id: 'herring', label: '人字拼木地板', tw: 1.6, th: 1.6, kind: 'smooth', rough: 0.48, metal: 0.03, draw: (x, S) => {
      x.fillStyle = '#8a6236'; x.fillRect(0, 0, S, S);
      const n = 4, bw = S / n, r = rngOf(59);
      for (let gy = -1; gy <= n; gy++) for (let gx = -1; gx <= n; gx++) {
        const dir = (gx + gy) & 1;
        const px = gx * bw, py = gy * bw * 0.5;
        for (let k = 0; k < 2; k++) {
          const mx = px + (dir ? k * bw * 0.5 : bw - k * bw * 0.5), my = py + k * bw * 0.25;
          const t = 0.82 + r() * 0.26;
          x.save(); x.translate(mx + bw * 0.25, my + bw * 0.125); x.rotate(dir ? Math.PI / 4 : -Math.PI / 4);
          x.fillStyle = `rgb(${(166 * t) | 0},${(118 * t) | 0},${(68 * t) | 0})`;
          x.fillRect(-bw * 0.36, -bw * 0.125, bw * 0.72, bw * 0.25);
          x.strokeStyle = 'rgba(46,28,12,0.7)'; x.lineWidth = 1.6; x.strokeRect(-bw * 0.36, -bw * 0.125, bw * 0.72, bw * 0.25);
          x.strokeStyle = 'rgba(60,38,18,0.28)'; x.lineWidth = 1.1;
          x.beginPath(); x.moveTo(-bw * 0.3, -bw * 0.03); x.lineTo(bw * 0.3, -bw * 0.02); x.stroke();
          x.restore();
        }
      }
    } },
  { id: 'carpetRed', label: '宴会红毯', tw: 1.4, th: 1.4, kind: 'smooth', rough: 0.97, metal: 0.0, draw: (x, S) => {
      x.fillStyle = '#6d1620'; x.fillRect(0, 0, S, S);
      speckle(x, S, 2600, 0.16, 71);
      x.strokeStyle = 'rgba(214,176,96,0.72)'; x.lineWidth = 5; x.strokeRect(S * 0.12, S * 0.12, S * 0.76, S * 0.76);
      x.strokeStyle = 'rgba(214,176,96,0.35)'; x.lineWidth = 2; x.strokeRect(S * 0.2, S * 0.2, S * 0.6, S * 0.6);
      // 中心菱形纹
      x.save(); x.translate(S / 2, S / 2); x.rotate(Math.PI / 4);
      x.strokeStyle = 'rgba(232,198,120,0.4)'; x.lineWidth = 3; x.strokeRect(-S * 0.11, -S * 0.11, S * 0.22, S * 0.22); x.restore();
    } },
  { id: 'carpetBlue', label: '方块地毯', tw: 1.6, th: 1.6, kind: 'smooth', rough: 0.97, metal: 0.0, draw: (x, S) => {
      const n = 4, c = S / n, r = rngOf(83);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const alt = (i + j) & 1;
        x.fillStyle = alt ? '#22364f' : '#1d2e44'; x.fillRect(i * c, j * c, c, c);
        x.fillStyle = alt ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        for (let k = 0; k < 26; k++) x.fillRect(i * c + r() * c, j * c + r() * c, 2, 5);
        x.strokeStyle = 'rgba(8,12,18,0.8)'; x.lineWidth = 2; x.strokeRect(i * c + 1, j * c + 1, c - 2, c - 2);
      }
    } },
  { id: 'marble', label: '白大理石', tw: 2.4, th: 2.4, kind: 'smooth', rough: 0.16, metal: 0.12, draw: (x, S) => {
      x.fillStyle = '#e6e3dc'; x.fillRect(0, 0, S, S);
      const r = rngOf(97);
      for (let i = 0; i < 26; i++) {
        x.strokeStyle = `rgba(${104 + r() * 40 | 0},${100 + r() * 40 | 0},${96 + r() * 40 | 0},${0.12 + r() * 0.22})`;
        x.lineWidth = 0.8 + r() * 2.2; x.beginPath();
        let px = r() * S, py = r() * S; x.moveTo(px, py);
        for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 110; py += (r() - 0.4) * 80; x.lineTo(px, py); }
        x.stroke();
      }
      for (let i = 0; i < 7; i++) { // 金色脉纹
        x.strokeStyle = `rgba(186,150,84,${0.2 + r() * 0.2})`; x.lineWidth = 1 + r() * 1.4; x.beginPath();
        let px = r() * S, py = r() * S; x.moveTo(px, py);
        for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 90; py += (r() - 0.5) * 90; x.lineTo(px, py); }
        x.stroke();
      }
      grout(x, S, 2, 'rgba(120,116,108,0.5)', 2.4);
    } },
  { id: 'terrazzo', label: '水磨石', tw: 2.0, th: 2.0, kind: 'both', rough: 0.42, metal: 0.05, draw: (x, S) => {
      x.fillStyle = '#c9c5ba'; x.fillRect(0, 0, S, S);
      const r = rngOf(101), cols = ['#8f8a80', '#6f6a62', '#a8552e', '#3e6e7a', '#dcd7ca', '#4c4a46'];
      for (let i = 0; i < 520; i++) { x.fillStyle = cols[(r() * cols.length) | 0]; x.globalAlpha = 0.55 + r() * 0.4; x.beginPath(); x.moveTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.fill(); }
      x.globalAlpha = 1; speckle(x, S, 400, 0.08, 9);
      grout(x, S, 2, 'rgba(90,86,78,0.8)', 4);
      x.strokeStyle = '#b9a36a'; x.lineWidth = 4; x.strokeRect(S * 0.06, S * 0.06, S * 0.88, S * 0.88);
    } },
  { id: 'slab', label: '水泥地', tw: 2.4, th: 2.4, kind: 'rough', rough: 0.94, metal: 0.03, draw: (x, S) => {
      x.fillStyle = '#77746d'; x.fillRect(0, 0, S, S);
      speckle(x, S, 900, 0.1, 113);
      const r = rngOf(127);
      for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(40,36,30,${0.07 + r() * 0.12})`; x.beginPath(); x.ellipse(r() * S, r() * S, 14 + r() * 44, 10 + r() * 26, r() * 3, 0, 7); x.fill(); }
      grout(x, S, 2, 'rgba(42,40,36,0.75)', 4);
      x.fillStyle = 'rgba(30,28,25,0.6)'; x.fillRect(0, S / 2 - 2, S, 4); x.fillRect(S / 2 - 2, 0, 4, S);
    } },
  { id: 'concreteStain', label: '油渍水泥', tw: 2.4, th: 2.4, kind: 'rough', rough: 0.86, metal: 0.05, draw: (x, S) => {
      x.fillStyle = '#5c5a56'; x.fillRect(0, 0, S, S);
      speckle(x, S, 700, 0.12, 131);
      const r = rngOf(139);
      for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(12,12,14,${0.18 + r() * 0.25})`; x.beginPath(); x.ellipse(r() * S, r() * S, 18 + r() * 52, 14 + r() * 34, r() * 3, 0, 7); x.fill(); }
      // 裂缝
      x.strokeStyle = 'rgba(20,18,16,0.7)'; x.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) { let px = r() * S, py = r() * S; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
      // 警示黄线
      x.fillStyle = 'rgba(214,170,38,0.55)'; x.fillRect(0, S * 0.47, S, S * 0.06);
      x.fillStyle = 'rgba(20,20,20,0.65)'; for (let i = 0; i < 8; i++) x.fillRect(i * S / 8 + 3, S * 0.47, S / 16, S * 0.06);
    } },
  { id: 'diamond', label: '花纹钢板', tw: 1.2, th: 1.2, kind: 'rough', rough: 0.38, metal: 0.78, draw: (x, S) => {
      x.fillStyle = '#59616b'; x.fillRect(0, 0, S, S);
      const n = 8, c = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const even = (i + j) & 1, cx2 = (i + 0.5) * c, cy2 = (j + 0.5) * c;
        x.save(); x.translate(cx2, cy2); x.rotate(even ? Math.PI / 4 : -Math.PI / 4);
        x.fillStyle = 'rgba(190,200,212,0.55)'; x.beginPath(); x.ellipse(-c * 0.07, -c * 0.07, c * 0.24, c * 0.07, 0, 0, 7); x.fill();
        x.fillStyle = 'rgba(20,24,28,0.55)'; x.beginPath(); x.ellipse(c * 0.07, c * 0.07, c * 0.24, c * 0.07, 0, 0, 7); x.fill();
        x.restore();
      }
      grout(x, S, 2, 'rgba(24,28,32,0.55)', 3);
    } },
  { id: 'hexTech', label: '赛博六角砖', tw: 1.8, th: 1.8, kind: 'smooth', rough: 0.3, metal: 0.35, draw: (x, S) => {
      x.fillStyle = '#0c1218'; x.fillRect(0, 0, S, S);
      const R = S / 4.6, hx = R * Math.sqrt(3);
      x.lineWidth = 2.4;
      for (let row = -1; row < 8; row++) for (let col = -1; col < 6; col++) {
        const cx2 = col * hx + (row & 1 ? hx / 2 : 0), cy2 = row * R * 1.5;
        x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = cx2 + Math.cos(a) * (R - 3), py = cy2 + Math.sin(a) * (R - 3); k ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath();
        x.fillStyle = (row * 3 + col) % 5 === 0 ? 'rgba(40,90,110,0.55)' : 'rgba(20,30,40,0.6)'; x.fill();
        x.strokeStyle = (row + col) % 3 === 0 ? 'rgba(62,230,255,0.85)' : 'rgba(60,120,150,0.5)'; x.stroke();
      }
    } },
  { id: 'linoleum', label: '浅绿亚麻地板', tw: 1.6, th: 1.6, kind: 'both', rough: 0.55, metal: 0.04, draw: (x, S) => {
      x.fillStyle = '#9fb4a2'; x.fillRect(0, 0, S, S);
      const r = rngOf(149);
      for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(70,96,80,0.3)' : 'rgba(226,236,220,0.28)'; x.fillRect(r() * S, r() * S, 3 + r() * 4, 3 + r() * 4); }
      grout(x, S, 2, 'rgba(52,72,58,0.6)', 3);
    } },
];

/* ═════════════════════════════════════════════════════════════════════════
   天花板（8 种）
   ═════════════════════════════════════════════════════════════════════════ */
const CEILS = [
  { id: 'acoustic', label: '矿棉吸音板', tw: 2.4, th: 2.4, kind: 'both', rough: 0.95, metal: 0.01, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#d9d6cc'; x.fillRect(0, 0, S, S);
      speckle(x, S, 1800, 0.1, 211);
      const n = 4, c = S / n, r = rngOf(17);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        x.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},0.04)`; x.fillRect(i * c, j * c, c, c);
        x.fillStyle = 'rgba(70,70,66,0.6)'; for (let k = 0; k < 40; k++) { const px = i * c + r() * c, py = j * c + r() * c; x.fillRect(px, py, 1.6, 1.6); }
      }
      x.strokeStyle = '#7e7c74'; x.lineWidth = 5; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * c, 0); x.lineTo(i * c, S); x.stroke(); x.beginPath(); x.moveTo(0, i * c); x.lineTo(S, i * c); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,0.4)'; x.lineWidth = 1.2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * c + 3.4, 0); x.lineTo(i * c + 3.4, S); x.stroke(); x.beginPath(); x.moveTo(0, i * c + 3.4); x.lineTo(S, i * c + 3.4); x.stroke(); }
    } },
  { id: 'coffer', label: '藻井方格', tw: 2.4, th: 2.4, kind: 'smooth', rough: 0.8, metal: 0.06, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#cfc7b4'; x.fillRect(0, S, S, S); x.fillRect(0, 0, S, S);
      const n = 2, c = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const g = x.createLinearGradient(i * c, j * c, i * c + c, j * c + c);
        g.addColorStop(0, '#8f8a7c'); g.addColorStop(0.3, '#b8b09c'); g.addColorStop(0.7, '#d6cdb7'); g.addColorStop(1, '#ece4d0');
        x.fillStyle = g; x.fillRect(i * c + 12, j * c + 12, c - 24, c - 24);
        x.strokeStyle = '#9a7f44'; x.lineWidth = 6; x.strokeRect(i * c + 18, j * c + 18, c - 36, c - 36);
        x.strokeStyle = 'rgba(80,60,24,0.55)'; x.lineWidth = 2; x.strokeRect(i * c + 30, j * c + 30, c - 60, c - 60);
        // 中心花饰
        x.save(); x.translate(i * c + c / 2, j * c + c / 2); x.fillStyle = 'rgba(154,127,68,0.7)';
        for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.beginPath(); x.ellipse(0, -c * 0.14, c * 0.035, c * 0.1, 0, 0, 7); x.fill(); }
        x.restore();
      }
      x.strokeStyle = '#7a6a4a'; x.lineWidth = 10; x.strokeRect(0, 0, S, S); x.beginPath(); x.moveTo(c, 0); x.lineTo(c, S); x.moveTo(0, c); x.lineTo(S, c); x.stroke();
    } },
  { id: 'panelBar', label: '铝条扣板', tw: 1.2, th: 1.2, kind: 'smooth', rough: 0.4, metal: 0.55, emissive: 0, draw: (x, S) => {
      const n = 6, c = S / n;
      for (let i = 0; i < n; i++) {
        const g = x.createLinearGradient(i * c, 0, (i + 1) * c, 0);
        g.addColorStop(0, '#aeb4bc'); g.addColorStop(0.5, '#e2e6ea'); g.addColorStop(1, '#9aa0a8');
        x.fillStyle = g; x.fillRect(i * c, 0, c, S);
        x.fillStyle = 'rgba(30,34,40,0.75)'; x.fillRect(i * c, 0, 3, S);
      }
      speckle(x, S, 160, 0.07, 29);
    } },
  { id: 'exposed', label: '工业裸顶', tw: 2.4, th: 2.4, kind: 'rough', rough: 0.96, metal: 0.05, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#4b4d50'; x.fillRect(0, 0, S, S);
      speckle(x, S, 1200, 0.12, 37);
      const r = rngOf(41);
      for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(28,26,24,${0.1 + r() * 0.2})`; x.fillRect(r() * S, r() * S, 30 + r() * 70, 20 + r() * 50); }
      // 混凝土梁
      x.fillStyle = '#5b5c5c'; x.fillRect(0, S * 0.42, S, S * 0.16);
      const g = x.createLinearGradient(0, S * 0.42, 0, S * 0.58); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
      x.fillStyle = g; x.fillRect(0, S * 0.42, S, S * 0.16);
      // 桥架 / 管线
      x.strokeStyle = '#2b2e33'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, S * 0.2); x.lineTo(S, S * 0.2); x.stroke();
      x.strokeStyle = '#7a3d24'; x.lineWidth = 4; x.beginPath(); x.moveTo(S * 0.3, 0); x.lineTo(S * 0.3, S); x.stroke();
      x.strokeStyle = '#9aa0a8'; x.lineWidth = 3; x.beginPath(); x.moveTo(S * 0.78, 0); x.lineTo(S * 0.78, S); x.stroke();
    } },
  { id: 'tin', label: '压花锡板', tw: 1.2, th: 1.2, kind: 'smooth', rough: 0.42, metal: 0.5, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#b9b4a8'; x.fillRect(0, S, S, S);
      x.fillStyle = '#8f8a80'; x.fillRect(S / 2 - 3, 0, 6, S); x.fillRect(0, S / 2 - 3, S, 6);
      for (const [cx2, cy2] of [[S * 0.25, S * 0.25], [S * 0.75, S * 0.25], [S * 0.25, S * 0.75], [S * 0.75, S * 0.75]]) {
        x.save(); x.translate(cx2, cy2);
        x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(0, 0, S * 0.11, 0, 7); x.fill();
        x.fillStyle = 'rgba(90,86,78,0.5)'; x.beginPath(); x.arc(0, 0, S * 0.075, 0, 7); x.fill();
        for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.fillStyle = 'rgba(60,58,52,0.55)'; x.beginPath(); x.ellipse(0, -S * 0.16, S * 0.02, S * 0.06, 0, 0, 7); x.fill(); }
        x.restore();
      }
      x.strokeStyle = 'rgba(52,50,46,0.75)'; x.lineWidth = 4; x.strokeRect(0, 0, S, S);
    } },
  { id: 'slate', label: '深色石板顶', tw: 2.4, th: 2.4, kind: 'rough', rough: 0.9, metal: 0.05, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#2d3138'; x.fillRect(0, 0, S, S);
      const r = rngOf(53);
      for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(${40 + r() * 30 | 0},${44 + r() * 30 | 0},${52 + r() * 30 | 0},0.7)`; x.beginPath(); x.moveTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.fill(); }
      grout(x, S, 2, 'rgba(12,14,18,0.9)', 5);
      speckle(x, S, 500, 0.08, 59);
    } },
  { id: 'neonGrid', label: '赛博灯格', tw: 2.0, th: 2.0, kind: 'smooth', rough: 0.4, metal: 0.4, emissive: 0.5, draw: (x, S) => {
      x.fillStyle = '#0b1118'; x.fillRect(0, 0, S, S);
      const n = 4, c = S / n;
      x.strokeStyle = '#2a8ea8'; x.lineWidth = 4;
      for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * c, 0); x.lineTo(i * c, S); x.stroke(); x.beginPath(); x.moveTo(0, i * c); x.lineTo(S, i * c); x.stroke(); }
      x.fillStyle = 'rgba(62,230,255,0.55)';
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) x.fillRect(i * c + c * 0.42, j * c + c * 0.42, c * 0.16, c * 0.16);
    } },
  { id: 'plaster', label: '石膏暗纹顶', tw: 1.6, th: 1.6, kind: 'both', rough: 0.9, metal: 0.02, emissive: 0, draw: (x, S) => {
      x.fillStyle = '#e4dfd2'; x.fillRect(0, 0, S, S);
      speckle(x, S, 500, 0.05, 61);
      x.strokeStyle = 'rgba(170,162,146,0.55)'; x.lineWidth = 3; x.strokeRect(S * 0.08, S * 0.08, S * 0.84, S * 0.84);
      x.strokeStyle = 'rgba(184,176,158,0.5)'; x.lineWidth = 2;
      x.beginPath(); x.arc(S / 2, S / 2, S * 0.26, 0, 7); x.stroke();
      x.beginPath(); x.arc(S / 2, S / 2, S * 0.15, 0, 7); x.stroke();
    } },
];

/* ═════════════════════════════════════════════════════════════════════════
   挂画图集（4×4 = 16 幅程序化画作，1024² 图集 → 每幅 256²）
   ═════════════════════════════════════════════════════════════════════════ */
let _artAtlas = null, _artMat = null;
function artAtlas() {
  if (_artAtlas) return _artAtlas;
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  const CELL = 256, cols = 4;
  const cell = (i, fn) => { const px = (i % cols) * CELL, py = ((i / cols) | 0) * CELL; x.save(); x.translate(px, py); x.beginPath(); x.rect(0, 0, CELL, CELL); x.clip(); fn(x, CELL, rngOf(9000 + i * 137)); x.restore(); };
  // 0 霓虹城市夜景
  cell(0, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#0a1030'); g.addColorStop(0.6, '#3a1d5e'); g.addColorStop(1, '#ff5a8a'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) { const bw = 16 + r() * 26, bh = 60 + r() * 130, bx = i * 18 + r() * 6; x.fillStyle = `rgb(${12 + r() * 16 | 0},${16 + r() * 20 | 0},${34 + r() * 30 | 0})`; x.fillRect(bx, S - bh, bw, bh);
      for (let k = 0; k < 14; k++) { x.fillStyle = r() < 0.5 ? 'rgba(62,230,255,0.9)' : 'rgba(255,196,64,0.9)'; x.fillRect(bx + 3 + r() * (bw - 8), S - bh + 6 + r() * (bh - 12), 3, 3); } }
    x.fillStyle = '#ffe36a'; x.fillRect(40, 200, 80, 4); x.fillStyle = '#3ee6ff'; x.fillRect(126, 214, 62, 4); });
  // 1 抽象几何
  cell(1, (x, S, r) => { x.fillStyle = '#efe9dc'; x.fillRect(0, 0, S, S);
    const cs = ['#e63946', '#1d3557', '#f4a261', '#2a9d8f', '#111111', '#e9c46a'];
    for (let i = 0; i < 9; i++) { x.fillStyle = cs[i % cs.length]; x.globalAlpha = 0.88; if (r() < 0.5) x.fillRect(r() * S * 0.7, r() * S * 0.7, 30 + r() * 80, 30 + r() * 80); else { x.beginPath(); x.arc(r() * S, r() * S, 16 + r() * 46, 0, 7); x.fill(); } } x.globalAlpha = 1; });
  // 2 山湖日落
  cell(2, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#ff9a5a'); g.addColorStop(0.5, '#ffd28a'); g.addColorStop(0.56, '#3a6ea5'); g.addColorStop(1, '#1d3557'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#ffefc2'; x.beginPath(); x.arc(S * 0.62, S * 0.42, 26, 0, 7); x.fill();
    x.fillStyle = '#2b3a55'; x.beginPath(); x.moveTo(0, S * 0.56); x.lineTo(52, S * 0.32); x.lineTo(108, S * 0.56); x.closePath(); x.fill();
    x.fillStyle = '#1b2a40'; x.beginPath(); x.moveTo(70, S * 0.56); x.lineTo(158, S * 0.24); x.lineTo(S, S * 0.56); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,220,160,0.5)'; for (let i = 0; i < 9; i++) x.fillRect(S * 0.45 + r() * 50 - 25, S * 0.62 + i * 10, 44 - i * 3, 3); });
  // 3 蓝图 · 航天器
  cell(3, (x, S, r) => { x.fillStyle = '#0f2f52'; x.fillRect(0, 0, S, S); x.strokeStyle = 'rgba(160,210,255,0.25)'; x.lineWidth = 1;
    for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * S / 16, 0); x.lineTo(i * S / 16, S); x.stroke(); x.beginPath(); x.moveTo(0, i * S / 16); x.lineTo(S, i * S / 16); x.stroke(); }
    x.strokeStyle = '#cfe8ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 40); x.lineTo(150, 110); x.lineTo(150, 190); x.lineTo(128, 172); x.lineTo(106, 190); x.lineTo(106, 110); x.closePath(); x.stroke();
    x.beginPath(); x.moveTo(106, 150); x.lineTo(72, 196); x.lineTo(106, 190); x.moveTo(150, 150); x.lineTo(184, 196); x.lineTo(150, 190); x.stroke();
    x.beginPath(); x.arc(128, 110, 12, 0, 7); x.stroke(); x.fillStyle = '#cfe8ff'; x.font = 'bold 18px monospace'; x.fillText('CZ-9 · 蓝图', 56, 238); });
  // 4 静谧水墨山水
  cell(4, (x, S, r) => { x.fillStyle = '#efece4'; x.fillRect(0, 0, S, S);
    for (let k = 0; k < 3; k++) { x.fillStyle = `rgba(${60 + k * 20},${70 + k * 18},${80 + k * 18},${0.3 + k * 0.25})`; x.beginPath(); x.moveTo(0, S * (0.72 - k * 0.14)); x.quadraticCurveTo(S * 0.28, S * (0.44 - k * 0.12), S * 0.5, S * (0.68 - k * 0.14)); x.quadraticCurveTo(S * 0.74, S * (0.36 - k * 0.1), S, S * (0.66 - k * 0.14)); x.lineTo(S, S); x.lineTo(0, S); x.closePath(); x.fill(); }
    x.fillStyle = '#b33a2a'; x.beginPath(); x.arc(S * 0.78, S * 0.2, 18, 0, 7); x.fill(); });
  // 5 复古海报 · 山海
  cell(5, (x, S, r) => { x.fillStyle = '#e8d5b5'; x.fillRect(0, 0, S, S); x.fillStyle = '#c8553d'; x.fillRect(16, 16, S - 32, S - 32); x.fillStyle = '#f4e3c1'; x.fillRect(26, 26, S - 52, S - 52);
    x.fillStyle = '#2a5d7c'; x.beginPath(); x.arc(128, 104, 48, 0, 7); x.fill(); x.fillStyle = '#f4e3c1'; x.beginPath(); x.arc(146, 94, 44, 0, 7); x.fill();
    x.fillStyle = '#1f3d2e'; x.fillRect(26, 180, S - 52, 10); x.fillStyle = '#3a2a1a'; x.font = 'bold 26px serif'; x.textAlign = 'center'; x.fillText('山海', 128, 224); });
  // 6 抽象色域（罗斯科风）
  cell(6, (x, S, r) => { x.fillStyle = '#3a1f14'; x.fillRect(0, 0, S, S); x.fillStyle = '#c94a26'; x.fillRect(22, 22, S - 44, 88); x.fillStyle = '#e9a23b'; x.fillRect(22, 122, S - 44, 56); x.fillStyle = '#1f3a4c'; x.fillRect(22, 190, S - 44, 44); });
  // 7 森林小径
  cell(7, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#a8d5a2'); g.addColorStop(1, '#2d5a34'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) { const bx = i * 17 + r() * 5, bw = 9 + r() * 6; x.fillStyle = `rgb(${20 + r() * 20 | 0},${54 + r() * 30 | 0},${30 + r() * 20 | 0})`; x.fillRect(bx, 0, bw, S); }
    x.fillStyle = '#c9b079'; x.beginPath(); x.moveTo(104, S); x.lineTo(128, 150); x.lineTo(150, S); x.fill(); });
  // 8 科幻星球
  cell(8, (x, S, r) => { x.fillStyle = '#05060f'; x.fillRect(0, 0, S, S); for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; x.fillRect(r() * S, r() * S, 2, 2); }
    const g = x.createRadialGradient(100, 110, 10, 128, 128, 100); g.addColorStop(0, '#ffb86b'); g.addColorStop(0.6, '#c8553d'); g.addColorStop(1, '#4a1f4f'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 74, 0, 7); x.fill();
    x.strokeStyle = 'rgba(160,220,255,0.8)'; x.lineWidth = 5; x.beginPath(); x.ellipse(128, 128, 112, 26, -0.4, 0, 7); x.stroke(); });
  // 9 咖啡海报
  cell(9, (x, S, r) => { x.fillStyle = '#2b1a12'; x.fillRect(0, 0, S, S); x.fillStyle = '#e8d5b5'; x.beginPath(); x.arc(128, 118, 64, 0, 7); x.fill(); x.fillStyle = '#4a2a18'; x.beginPath(); x.arc(128, 118, 46, 0, 7); x.fill();
    x.fillStyle = '#e8d5b5'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('COFFEE', 128, 218); });
  // 10 帆船
  cell(10, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#7fc8e8'); g.addColorStop(1, '#f7e2a8'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#1d5a86'; x.fillRect(0, 176, S, 80); x.fillStyle = '#f4f1e8'; x.beginPath(); x.moveTo(128, 36); x.lineTo(128, 160); x.lineTo(60, 160); x.closePath(); x.fill(); x.beginPath(); x.moveTo(136, 60); x.lineTo(136, 160); x.lineTo(192, 160); x.closePath(); x.fill();
    x.fillStyle = '#3a2a1a'; x.fillRect(52, 160, 150, 12); x.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 5; i++) x.fillRect(r() * S, 190 + r() * 40, 30, 3); });
  // 11 极简线条
  cell(11, (x, S, r) => { x.fillStyle = '#f2ede2'; x.fillRect(0, 0, S, S); x.strokeStyle = '#1d1d1d'; x.lineWidth = 5;
    for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(128, 128, 14 + i * 15, i * 0.7, i * 0.7 + 2.4); x.stroke(); } x.fillStyle = '#d1495b'; x.beginPath(); x.arc(128, 128, 16, 0, 7); x.fill(); });
  // 12 沙漠仙人掌
  cell(12, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#f7b267'); g.addColorStop(0.6, '#e86a33'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = '#8a3d1f'; x.beginPath(); x.moveTo(0, 190); x.quadraticCurveTo(100, 156, S, 194); x.lineTo(S, S); x.lineTo(0, S); x.fill();
    x.fillStyle = '#1f4a32'; x.fillRect(120, 80, 18, 120); x.fillRect(92, 120, 14, 46); x.fillRect(96, 120, 38, 12); x.fillRect(140, 100, 14, 44); x.fillRect(130, 134, 24, 12);
    x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(190, 62, 26, 0, 7); x.fill(); });
  // 13 抽象泼墨
  cell(13, (x, S, r) => { x.fillStyle = '#f5f2ea'; x.fillRect(0, 0, S, S); for (let i = 0; i < 40; i++) { x.fillStyle = ['#111', '#e63946', '#1d3557', '#ffd166'][(r() * 4) | 0]; x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(r() * S, r() * S, 3 + r() * 24, 0, 7); x.fill(); } x.globalAlpha = 1; });
  // 14 夜晚公路
  cell(14, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#141a3a'); g.addColorStop(1, '#3d2b56'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#20242e'; x.beginPath(); x.moveTo(0, S); x.lineTo(110, 96); x.lineTo(146, 96); x.lineTo(S, S); x.fill();
    x.strokeStyle = '#ffd166'; x.lineWidth = 5; x.setLineDash([12, 14]); x.beginPath(); x.moveTo(128, 100); x.lineTo(128, S); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#ff4d6d'; x.fillRect(110, 76, 10, 4); x.fillStyle = '#4cc9f0'; x.fillRect(136, 76, 10, 4); });
  // 15 金色麦田
  cell(15, (x, S, r) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#6fb3d9'); g.addColorStop(0.45, '#f7e6a1'); g.addColorStop(0.5, '#d9a441'); g.addColorStop(1, '#8a5a1a'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { x.globalAlpha = 0.6; x.beginPath(); x.ellipse(r() * S, 30 + r() * 50, 30, 12, 0, 0, 7); x.fill(); } x.globalAlpha = 1;
    x.strokeStyle = 'rgba(120,70,10,0.5)'; x.lineWidth = 2; for (let i = 0; i < 40; i++) { const px = r() * S, py = 140 + r() * 110; x.beginPath(); x.moveTo(px, S); x.lineTo(px + r() * 12 - 6, py); x.stroke(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _artAtlas = t; return t;
}
const ART_COUNT = 16;

/* 时钟表盘 / 安全出口贴图 */
function clockTex() {
  return tex('clock', 256, (x, S) => {
    x.fillStyle = '#f4f1e8'; x.beginPath(); x.arc(S / 2, S / 2, S * 0.46, 0, 7); x.fill();
    x.strokeStyle = '#22262c'; x.lineWidth = 8; x.beginPath(); x.arc(S / 2, S / 2, S * 0.46, 0, 7); x.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.strokeStyle = '#22262c'; x.lineWidth = i % 3 === 0 ? 7 : 3; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * S * 0.36, S / 2 + Math.sin(a) * S * 0.36); x.lineTo(S / 2 + Math.cos(a) * S * 0.43, S / 2 + Math.sin(a) * S * 0.43); x.stroke(); }
  });
}
function exitTex() {
  return tex('exitSign', 256, (x, S) => {
    x.fillStyle = '#0a7a3c'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#eafff0'; x.font = '900 86px "Microsoft YaHei","PingFang SC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('安全出口', S / 2, S * 0.42);
    x.font = '700 40px sans-serif'; x.fillText('EXIT  ⇢', S / 2, S * 0.8);
  });
}

const _mats = new Map();
function mat(key, make) { if (!_mats.has(key)) _mats.set(key, make()); return _mats.get(key); }
function matBatch() {
  return {
    moldingLight: mat('moldingLight', () => new THREE.MeshStandardMaterial({ color: 0xe9e3d5, roughness: 0.72, metalness: 0.02 })),
    moldingDark: mat('moldingDark', () => new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.58, metalness: 0.22 })),
    wainscotWood: mat('wainscotWood', () => new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.64, metalness: 0.04 })),
    wainscotPanel: mat('wainscotPanel', () => new THREE.MeshStandardMaterial({ color: 0x3d4958, roughness: 0.5, metalness: 0.25 })),
    wainscotStone: mat('wainscotStone', () => new THREE.MeshStandardMaterial({ color: 0xbcb6a8, roughness: 0.34, metalness: 0.08 })),
    wood: mat('wood', () => new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.62, metalness: 0.05 })),
    gold: mat('gold', () => new THREE.MeshStandardMaterial({ color: 0xb08d4a, roughness: 0.35, metalness: 0.8 })),
    metal: mat('metal', () => new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.45, metalness: 0.75 })),
    pipe: mat('pipe', () => new THREE.MeshStandardMaterial({ color: 0x8d939c, roughness: 0.42, metalness: 0.72 })),
    pipeRust: mat('pipeRust', () => new THREE.MeshStandardMaterial({ color: 0x7b4a2c, roughness: 0.86, metalness: 0.3 })),
    vent: mat('vent', () => new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.6, metalness: 0.42 })),
    red: mat('red', () => new THREE.MeshStandardMaterial({ color: 0xb3231f, roughness: 0.42, metalness: 0.35 })),
    plant: mat('plant', () => new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.9, metalness: 0.02 })),
    pot: mat('pot', () => new THREE.MeshStandardMaterial({ color: 0x7a5540, roughness: 0.82, metalness: 0.05 })),
    art: mat('art', () => new THREE.MeshStandardMaterial({ map: artAtlas(), roughness: 0.86, metalness: 0.02 })),
    clock: mat('clock', () => new THREE.MeshStandardMaterial({ map: clockTex(), roughness: 0.6, metalness: 0.05 })),
    exitGreen: mat('exitGreen', () => new THREE.MeshStandardMaterial({ color: 0x0d6b3a, emissive: 0x1fd468, emissiveIntensity: 1.1, roughness: 0.5 })),
    exitText: mat('exitText', () => new THREE.MeshBasicMaterial({ map: exitTex() })),
    crystal: mat('crystal', () => new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff0cc, emissiveIntensity: 2.6, roughness: 0.2, metalness: 0.1 })),
  };
}
function lampMat(hex) {
  return mat('lamp_' + hex, () => new THREE.MeshStandardMaterial({ color: 0xfff8ea, emissive: hex, emissiveIntensity: 2.7, roughness: 0.35, metalness: 0.05 }));
}
function tubeMat() {
  return mat('tubeLamp', () => new THREE.MeshStandardMaterial({ color: 0xf4faff, emissive: 0xdcefff, emissiveIntensity: 3.1, roughness: 0.3 }));
}

/* ═════════════════════════════════════════════════════════════════════════
   几何合批器
   ═════════════════════════════════════════════════════════════════════════ */
class Batch {
  constructor() { this.b = new Map(); }
  push(key, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    if (rx || ry || rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    geo.translate(x, y, z);
    let a = this.b.get(key); if (!a) this.b.set(key, a = []);
    a.push(geo);
  }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { this.push(key, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz); }
  cyl(key, rt, rb, h, seg, x, y, z, ry = 0, rx = 0, rz = 0) { this.push(key, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, ry, rx, rz); }
  flush(group, extraMats) {
    let n = 0;
    for (const [key, geos] of this.b) {
      const m = extraMats[key] || matBatch()[key];
      if (!m) continue;
      const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, m);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = true;
      mesh.receiveShadow = true; mesh.castShadow = false;
      group.add(mesh); n++;
      if (geos.length > 1) for (const gg of geos) gg.dispose && gg.dispose();
    }
    return n;
  }
}

/* 图集里的某格 UV 平面（法线 +z，中心在原点） */
function atlasPlane(w, h, cellIdx) {
  const g = new THREE.PlaneGeometry(w, h);
  const u = g.attributes.uv, cols = 4, cw = 1 / cols, ch = 1 / cols;
  const cu = (cellIdx % cols) * cw, cv = 1 - (Math.floor(cellIdx / cols) + 1) * ch;
  for (let i = 0; i < u.count; i++) u.setXY(i, cu + (0.04 + u.getX(i) * 0.92) * cw, cv + (0.04 + u.getY(i) * 0.92) * ch);
  return g;
}

/* 墙面定位：t = 沿墙坐标（N/S 墙是 x，W/E 墙是 z），off = 离墙面内侧的偏移；返回 [x, z, ry] */
function wallPos(side, t, off, x0, x1, z0, z1, FT) {
  if (side === 'n') return [t, z0 + FT + off, 0];
  if (side === 's') return [t, z1 - FT - off, Math.PI];
  if (side === 'w') return [x0 + FT + off, t, Math.PI / 2];
  return [x1 - FT - off, t, -Math.PI / 2];
}

/* ═════════════════════════════════════════════════════════════════════════
   主入口：dressInterior
   o = { x0,z0,x1,z1,h,H1,FT,FY,cx,cz,w,d,doorSide,doorPos(dj),doorWorld,accent,ROUGH,bld,name }
   返回 { floorMat, ceilMat, floorStyle, ceilStyle, lampStyle, lightColor, meshes }
   ═════════════════════════════════════════════════════════════════════════ */
const LIGHT_COLOR_IDS = ['panel', 'tube', 'pendant', 'chandelier', 'halo', 'bulb'];
export function dressInterior(m, o) {
  const { x0, z0, x1, z1, H1, FT, FY, cx, cz, w, d, doorSide, ROUGH } = o;
  const g = m.group;
  const ix0 = x0 + FT, ix1 = x1 - FT, iz0 = z0 + FT, iz1 = z1 - FT, iw = ix1 - ix0, id = iz1 - iz0;
  const seed = hashStr((o.name || '') + '|' + w.toFixed(1) + '|' + d.toFixed(1) + '|' + (o.accent || '') + '|' + (o.doorPos ?? 0) + '|' + (o.bld ? o.bld.id : '0'));
  const hsh = (k) => { let v = Math.imul(seed ^ (k * 2654435761), 2246822519) >>> 0; v ^= v >>> 13; v = Math.imul(v, 3266489917) >>> 0; return (v ^ (v >>> 15)) >>> 0; };

  /* ① 选风格（v4.1：店铺可指定专属地板 / 天花 / 灯具 / 灯光色） */
  const pool = (kinds, k, n) => { const a = kinds.filter(f => f.kind === 'both' || (ROUGH ? f.kind === 'rough' : f.kind === 'smooth' || f.kind === 'both')); return a[hsh(k) % a.length]; };
  const SS = o.shopStyle || {};
  const pickId = (arr, id) => (id ? (arr.find(f => f.id === id) || null) : null);
  const floor = pickId(FLOORS, SS.floor) || pool(FLOORS, 1, FLOORS.length);
  const ceil = pickId(CEILS, SS.ceil) || pool(CEILS, 2, CEILS.length);
  const lampPool = ROUGH ? ['tube', 'bulb', 'pendant', 'halo'] : ['panel', 'panel', 'tube', 'pendant', 'chandelier', 'halo', 'panel'];
  const lampStyle = (SS.lamp && LIGHT_COLOR_IDS.includes(SS.lamp)) ? SS.lamp : lampPool[hsh(3) % lampPool.length];
  const LIGHT_COLOR = { panel: 0xfff1dc, tube: 0xe4f1ff, pendant: 0xffd2a0, chandelier: 0xffe2b0, halo: 0xd9ecff, bulb: 0xffc98a, ...(SS.light ? { [lampStyle]: SS.light } : {}) }[lampStyle];
  const lightColorHex = '#' + LIGHT_COLOR.toString(16).padStart(6, '0');

  /* ② 地板 / 天花板材质 */
  const fMatKey = 'floor_' + floor.id;
  const floorMat = mat(fMatKey, () => new THREE.MeshStandardMaterial({ map: tex('fl_' + floor.id, 256, floor.draw), roughness: floor.rough, metalness: floor.metal }));
  const cMatKey = 'ceil_' + ceil.id;
  const ceilMat = mat(cMatKey, () => {
    const t = tex('cl_' + ceil.id, 256, ceil.draw);
    return new THREE.MeshStandardMaterial({ map: t, roughness: ceil.rough, metalness: ceil.metal, emissive: ceil.emissive ? 0x7fd8ff : 0x000000, emissiveMap: ceil.emissive ? t : null, emissiveIntensity: ceil.emissive || 0 });
  });
  // 纹理平铺靠几何 UV 缩放（共享贴图，不 clone）
  const scaleUV = (geo, sx, sy) => { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sx, u.getY(i) * sy); return geo; };

  /* ③ 批量装饰 */
  const bt = new Batch();
  const cloth = ROUGH ? 'moldingDark' : 'moldingLight';
  const small = iw < 5.2 || id < 5.2;                       // 小岗亭 / 小隔间：只做基础线条 + 1 盏灯
  const yCeil = H1 - 0.02;
  const doorT = o.doorPos;
  const WALLS = ['n', 's', 'w', 'e'];
  const spanOf = (side) => (side === 'n' || side === 's') ? [ix0, ix1] : [iz0, iz1];
  const doorGap = (side) => (side === doorSide ? [doorT - 1.35, doorT + 1.35] : null);
  // 沿墙分段（避开门洞）
  const segsOf = (side) => {
    const [a, b] = spanOf(side), gap = doorGap(side), out = [];
    if (!gap) return [[a, b]];
    if (gap[0] > a + 0.05) out.push([a, gap[0]]);
    if (gap[1] < b - 0.05) out.push([gap[1], b]);
    return out;
  };
  // v3.8：窗户避让 —— 取这一面墙上的窗洞区间（来自 map.js 记录在 bld.winSpans），墙裙 / 挂画 / 壁灯 / 挂钟都避开窗户
  const winSpansOf = (side) => {
    const spans = (o.bld && o.bld.winSpans) || [];
    if (!spans.length) return [];
    const axisX = side === 'n' || side === 's';
    const plane = side === 'n' ? z0 + FT / 2 : side === 's' ? z1 - FT / 2 : side === 'w' ? x0 + FT / 2 : x1 - FT / 2;
    return spans.filter(s => s.alongX === axisX && Math.abs(s.p - plane) < 0.3).map(s => [s.a - 0.1, s.b + 0.1]);
  };
  const subtractSpans = (segs, cuts) => {
    if (!cuts || !cuts.length) return segs;
    let out = segs.slice();
    for (const [ca, cb] of cuts) {
      const nxt = [];
      for (const [a, b] of out) {
        if (cb <= a || ca >= b) { nxt.push([a, b]); continue; }
        if (ca > a + 0.05) nxt.push([a, ca]);
        if (cb < b - 0.05) nxt.push([cb, b]);
      }
      out = nxt;
    }
    return out;
  };
  const hitsWindow = (side, t, half) => winSpansOf(side).some(([a, b]) => t + half > a && t - half < b);
  // 在墙上放一个盒子（lw = 沿墙长度，lh = 高，lt = 离墙厚度）
  const wallBox = (key, side, t, off, y, lw, lh, lt) => {
    const [px, pz] = wallPos(side, t, off, x0, x1, z0, z1, FT);
    if (side === 'n' || side === 's') bt.box(key, lw, lh, lt, px, y, pz);
    else bt.box(key, lt, lh, lw, px, y, pz);
  };
  // 在墙上贴一个平面（朝室内）
  const wallPlane = (key, side, t, off, y, pw, ph, geoOverride) => {
    const [px, pz, ry] = wallPos(side, t, off, x0, x1, z0, z1, FT);
    bt.push(key, geoOverride || new THREE.PlaneGeometry(pw, ph), px, y, pz, ry);
  };

  /* —— 踢脚线 / 墙裙 / 顶角线 —— */
  const wainscotKey = (!ROUGH && (floor.id === 'plankOak' || floor.id === 'herring' || floor.id === 'carpetRed' || floor.id === 'carpetBlue' || floor.id === 'tileCheck')) ? 'wainscotWood'
    : (!ROUGH && (floor.id === 'tileIvory' || floor.id === 'marble')) ? 'wainscotStone'
    : (ROUGH && (floor.id === 'plankWorn' || hsh(5) % 3 === 0)) ? 'wainscotPanel' : null;
  const wh = small ? 0.9 : 1.02;
  for (const side of WALLS) {
    for (const [a, b] of subtractSpans(segsOf(side), winSpansOf(side))) {
      const len = b - a, mid = (a + b) / 2;
      if (wainscotKey) {
        wallBox(wainscotKey, side, mid, 0.022, FY + wh / 2, len, wh, 0.04);
        wallBox('wood', side, mid, 0.038, FY + wh + 0.02, len, 0.05, 0.055);   // 压顶线
        wallBox('wood', side, mid, 0.04, FY + 0.06, len, 0.12, 0.06);          // 踢脚线
      } else {
        wallBox(cloth, side, mid, 0.03, FY + 0.07, len, 0.14, 0.055);
      }
      // 顶角线
      wallBox(cloth, side, mid, 0.035, H1 - 0.075, len, 0.1, 0.07);
    }
  }

  /* —— 电灯：灯具 —— */
  const lamps = [];   // 灯位（供室内灯光池取位）
  const yL = H1 - 0.05;
  const lampPositions = [];
  {
    const nx = Math.max(1, Math.min(3, Math.round(iw / 5.2))), nz = Math.max(1, Math.min(3, Math.round(id / 5.2)));
    if (lampStyle === 'chandelier' && iw >= 8 && id >= 8) {
      lampPositions.push([cx, cz]);
      for (const [sx, sz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) lampPositions.push([cx + sx * iw * 0.3, cz + sz * id * 0.3]);
    } else {
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const px = cx + ((i + 0.5) / nx - 0.5) * Math.max(0, iw - 2.6);
        const pz = cz + ((j + 0.5) / nz - 0.5) * Math.max(0, id - 2.6);
        lampPositions.push([px, pz]);
      }
    }
  }
  const lk = 'lamp_' + lightColorHex;
  const extraMats = { [lk]: lampMat(LIGHT_COLOR) };
  for (const [lx, lz] of lampPositions) {
    lamps.push([lx, H1 - 0.5, lz]);
    if (lampStyle === 'panel' || (lampStyle === 'chandelier' && (lx !== cx || lz !== cz))) {
      bt.box('metal', 1.3, 0.055, 0.56, lx, yL, lz);
      bt.box(lk, 1.22, 0.03, 0.48, lx, yL - 0.035, lz);
    } else if (lampStyle === 'tube') {
      bt.box('metal', 1.34, 0.055, 0.34, lx, yL, lz);
      bt.box('tubeLamp', 1.24, 0.045, 0.075, lx, yL - 0.045, lz - 0.085);
      bt.box('tubeLamp', 1.24, 0.045, 0.075, lx, yL - 0.045, lz + 0.085);
      if (!extraMats.tubeLamp) extraMats.tubeLamp = tubeMat();
    } else if (lampStyle === 'pendant' || lampStyle === 'bulb') {
      const drop = lampStyle === 'pendant' ? Math.min(0.62, H1 - 2.15) : Math.min(0.5, H1 - 2.3);
      const d2 = Math.max(0.2, drop);
      bt.cyl('metal', 0.012, 0.012, d2, 6, lx, yL - d2 / 2, lz);
      if (lampStyle === 'pendant') {
        bt.cyl('metal', 0.075, 0.34, 0.24, 12, lx, yL - d2 - 0.1, lz);
        bt.push(lk, new THREE.SphereGeometry(0.085, 10, 8), lx, yL - d2 - 0.24, lz);
      } else bt.push(lk, new THREE.SphereGeometry(0.07, 10, 8), lx, yL - d2 - 0.05, lz);
    } else if (lampStyle === 'halo') {
      bt.cyl('metal', 0.16, 0.16, 0.04, 12, lx, yL, lz);
      bt.push(lk, new THREE.TorusGeometry(0.42, 0.048, 8, 24), lx, yL - 0.045, lz, 0, Math.PI / 2, 0);
    } else { // chandelier 中心主灯
      bt.cyl('gold', 0.03, 0.03, 0.55, 8, lx, yL - 0.275, lz);
      bt.cyl('gold', 0.2, 0.26, 0.06, 12, lx, yL, lz);
      bt.push('gold', new THREE.TorusGeometry(0.78, 0.035, 8, 28), lx, yL - 0.42, lz, 0, Math.PI / 2, 0);
      bt.push('gold', new THREE.TorusGeometry(0.46, 0.03, 8, 22), lx, yL - 0.72, lz, 0, Math.PI / 2, 0);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; bt.push(lk, new THREE.SphereGeometry(0.1, 10, 8), lx + Math.cos(a) * 0.78, yL - 0.52, lz + Math.sin(a) * 0.78); bt.cyl('gold', 0.012, 0.012, 0.14, 5, lx + Math.cos(a) * 0.78, yL - 0.45, lz + Math.sin(a) * 0.78); }
      for (let k = 0; k < 5; k++) { const a = k * 1.2566 + 0.4; bt.push(lk, new THREE.SphereGeometry(0.08, 8, 6), lx + Math.cos(a) * 0.46, yL - 0.8, lz + Math.sin(a) * 0.46); }
      bt.push(lk, new THREE.SphereGeometry(0.13, 10, 8), lx, yL - 0.9, lz);
    }
  }
  // 壁灯（2 盏，门两侧墙面，装饰发光）
  if (!small) {
    const scSides = WALLS.filter(s => s !== doorSide);
    for (const side of scSides.slice(0, 2)) {
      const [a, b] = spanOf(side), t = a + (b - a) * (0.5 + (hsh(side === 'n' ? 11 : side === 's' ? 12 : side === 'w' ? 13 : 14) % 5 - 2) * 0.06);
      if (hitsWindow(side, t, 0.22)) continue;     // v3.8：别装在窗户上
      const yS = Math.min(H1 - 0.55, 2.25);
      wallBox('metal', side, t, 0.06, yS - 0.1, 0.1, 0.24, 0.06);
      const [px, pz] = wallPos(side, t, 0.12, x0, x1, z0, z1, FT);
      bt.box(lk, 0.16, 0.13, 0.16, px, yS + 0.08, pz);
    }
  }

  /* —— 壁挂装饰：挂画 / 挂钟 / 安全出口 / 灭火器 —— */
  if (!small) {
    // 挂画：非门墙随机放 2~4 幅（不同图集格）
    let frameCount = 0; const usedArt = new Set(); const targetArt = 2 + (hsh(7) % 3);
    for (const side of WALLS) {
      if (side === doorSide) continue;
      const [a, b] = spanOf(side), L = b - a; if (L < 3.2) continue;
      const want = Math.max(1, Math.round(targetArt / 3));
      for (let k = 0; k < want && frameCount < targetArt; k++) {
        const t = a + L * (0.22 + 0.56 * ((k + 0.5) / want)) + (hsh(20 + frameCount) % 7 - 3) * 0.15;
        const pw = 0.9 + (hsh(50 + frameCount) % 4) * 0.18, ph = pw * (0.72 + (hsh(60 + frameCount) % 3) * 0.1);
        if (hitsWindow(side, t, pw / 2 + 0.12)) continue;   // v3.8：挂画不挡窗
        let cellIdx = hsh(40 + frameCount * 3 + side.charCodeAt(0)) % ART_COUNT; while (usedArt.has(cellIdx)) cellIdx = (cellIdx + 1) % ART_COUNT; usedArt.add(cellIdx);
        const yF = 1.95 + (hsh(70 + frameCount) % 3) * 0.1;
        wallPlane('art', side, t, 0.045, yF, pw, ph, atlasPlane(pw, ph, cellIdx));
        // 画框（金/木）
        const fk = (hsh(80 + frameCount) % 2) ? 'gold' : 'wood';
        wallBox(fk, side, t, 0.04, yF + ph / 2 + 0.03, pw + 0.1, 0.06, 0.045);
        wallBox(fk, side, t, 0.04, yF - ph / 2 - 0.03, pw + 0.1, 0.06, 0.045);
        wallBox(fk, side, t - pw / 2 - 0.03, 0.04, yF, 0.06, ph + 0.06, 0.045);
        wallBox(fk, side, t + pw / 2 + 0.03, 0.04, yF, 0.06, ph + 0.06, 0.045);
        frameCount++;
      }
    }
    // 挂钟：一面非门墙（优先选最宽的墙）
    {
      const side = WALLS.filter(s => s !== doorSide).sort((p, q) => (spanOf(q)[1] - spanOf(q)[0]) - (spanOf(p)[1] - spanOf(p)[0]))[0];
      const [a, b] = spanOf(side); let t = (a + b) / 2 + ((hsh(90) % 3) - 1) * 0.9;
      // v3.8：挂钟避开窗户（被挡就换候选位置）
      if (hitsWindow(side, t, 0.42)) {
        for (const c of [(a + b) * 0.22, (a + b) * 0.78, (a + b) / 2, a + 0.8, b - 0.8]) { if (!hitsWindow(side, c, 0.42)) { t = c; break; } }
      }
      const yC = Math.min(H1 - 0.42, 2.78);
      wallPlane('clock', side, t, 0.05, yC, 0.5, 0.5, new THREE.CircleGeometry(0.25, 24));
      const [hx, hz] = wallPos(side, t, 0.06, x0, x1, z0, z1, FT);
      const hAng = (hsh(91) % 12) * Math.PI / 6 + 0.4, mAng = (hsh(92) % 60) * Math.PI / 30;
      const hand = (ang, len, th) => {
        if (side === 'n' || side === 's') bt.box('metal', th, len, 0.012, hx + Math.sin(ang) * len * 0.45, yC + Math.cos(ang) * len * 0.45, hz, 0, 0, -ang);
        else bt.box('metal', 0.012, len, th, hx, yC + Math.cos(ang) * len * 0.45, hz + Math.sin(ang) * len * 0.45, 0, ang, 0);
      };
      hand(hAng, 0.15, 0.022); hand(mAng, 0.21, 0.016);
    }
    // 灭火器（门内侧角落）
    {
      const side = doorSide === 'n' ? 'w' : doorSide === 's' ? 'e' : doorSide === 'w' ? 's' : 'n';
      const [a, b] = spanOf(side), t = a + (b - a) * 0.14;
      const [px, pz] = wallPos(side, t, 0.22, x0, x1, z0, z1, FT);
      const nx = side === 'w' ? 1 : side === 'e' ? -1 : 0, nz = side === 'n' ? 1 : side === 's' ? -1 : 0;
      bt.cyl('red', 0.1, 0.1, 0.56, 10, px, FY + 0.3, pz);
      bt.cyl('metal', 0.035, 0.045, 0.1, 8, px, FY + 0.62, pz);
      bt.box('metal', 0.05, 0.05, 0.16, px - nx * 0.06, FY + 0.58, pz - nz * 0.06);
    }
  }
  // 安全出口灯牌（门内侧上方）
  {
    const yE = Math.min(2.62, H1 - 0.24);
    const [ex, ez] = wallPos(doorSide, o.doorPos, 0.06, x0, x1, z0, z1, FT);
    bt.box('exitGreen', (doorSide === 'n' || doorSide === 's') ? 0.7 : 0.06, 0.24, (doorSide === 'n' || doorSide === 's') ? 0.06 : 0.7, ex, yE, ez);
    wallPlane('exitText', doorSide, o.doorPos, 0.095, yE, 0.64, 0.22);
  }

  /* —— 天花板附件：通风口 / 管线 —— */
  {
    const ventSide = hsh(101) % 2 === 0 ? 'n' : 's';
    const vt = cx + (hsh(102) % 2 ? 1 : -1) * iw * 0.24;
    const vpz = (ventSide === 'n' ? iz0 : iz1) + (ventSide === 'n' ? 1 : -1) * 0.85;
    bt.box('vent', 0.95, 0.04, 0.42, vt, H1 - 0.05, vpz);
    for (let k = 0; k < 4; k++) bt.box('metal', 0.82, 0.02, 0.045, vt, H1 - 0.075, vpz - 0.13 + k * 0.085);
    if (ROUGH || ceil.id === 'exposed') {
      // 两条沿墙管线
      const py = H1 - 0.24;
      bt.push('pipeRust', new THREE.CylinderGeometry(0.065, 0.065, iw - 0.7, 8), cx, py, iz0 + 0.45, 0, 0, Math.PI / 2);
      bt.push('pipe', new THREE.CylinderGeometry(0.05, 0.05, id - 0.7, 8), ix1 - 0.45, py - 0.03, cz, 0, Math.PI / 2, 0);
      for (let k = 0; k < 3; k++) bt.box('metal', 0.08, 0.1, 0.06, ix0 + 0.45 + k * (iw - 0.9) / 2, py, iz0 + 0.45);
    }
  }

  /* —— 绿植（门对面的角落，纯装饰无碰撞） —— */
  if (!small && hsh(111) % 3 !== 0) {
    const corner = [[ix0 + 0.55, iz0 + 0.55], [ix1 - 0.55, iz0 + 0.55], [ix0 + 0.55, iz1 - 0.55], [ix1 - 0.55, iz1 - 0.55]];
    // 避开门口 2.5m 内的角
    const ok = corner.filter(([px, pz]) => Math.hypot(px - o.doorWorld.x, pz - o.doorWorld.z) > 3.0);
    for (let k = 0; k < Math.min(2, ok.length); k++) {
      const [px, pz] = ok[(hsh(112 + k) + k) % ok.length];
      bt.cyl('pot', 0.2, 0.14, 0.42, 10, px, FY + 0.21, pz);
      bt.cyl('plant', 0.05, 0.05, 0.5, 6, px, FY + 0.6, pz);
      for (let q = 0; q < 5; q++) { const a = q * 1.2566 + k; bt.push('plant', new THREE.SphereGeometry(0.24, 8, 6), px + Math.cos(a) * 0.2, FY + 0.86 + (q % 2) * 0.12, pz + Math.sin(a) * 0.2); }
      bt.push('plant', new THREE.SphereGeometry(0.26, 8, 6), px, FY + 1.12, pz);
    }
  }

  const meshCount = bt.flush(g, extraMats);

  return { floorMat, ceilMat, floorStyle: floor.id, ceilStyle: ceil.id, lampStyle, lightColor: LIGHT_COLOR, floorLabel: floor.label, ceilLabel: ceil.label, lamps, meshes: meshCount, floorTW: floor.tw, floorTH: floor.th, ceilTW: ceil.tw, ceilTH: ceil.th };
}

/* ═════════════════════════════════════════════════════════════════════════
   v2.9 室内灯光池：全场只加 2 盏 PointLight，随玩家进入的楼栋移动（避免 150+ 盏灯拖垮着色器）
   ═════════════════════════════════════════════════════════════════════════ */
export class InteriorLights {
  constructor(G) {
    this.G = G;
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffe9c4, 0, 14, 1.7); l.visible = false; G.engine.scene.add(l); return l; });
    this.bld = null; this.base = 0; this.t = 0; this.flicker = 0;
  }
  update(dt, t) {
    const P = this.G.player, p = P && P.pos; if (!p) return;
    this.t += dt;
    let found = null;
    // v4.39：高层塔楼逐层室内灯（towers.js 登记的每层灯板，支持 y 到楼顶）
    const tls = this.G.map.towerLights;
    if (tls && tls.length) {
      for (const f of tls) {
        if (p.x > f.x0 + 0.1 && p.x < f.x1 - 0.1 && p.z > f.z0 + 0.1 && p.z < f.z1 - 0.1 && p.y > f.fy - 0.9 && p.y < f.H1 + 0.6) { found = f; break; }
      }
    }
    if (!found && p.y > -0.6 && p.y < 9.5) {
      for (const b of this.G.map.buildings) {
        if (b.collapsed || p.y > b.H1 - 0.6) continue;
        if (p.x > b.x0 + 0.15 && p.x < b.x1 - 0.15 && p.z > b.z0 + 0.15 && p.z < b.z1 - 0.15) { found = b; break; }
      }
    }
    if (found !== this.bld) {
      this.bld = found;
      if (found) {
        const L = found.interior || {};
        const col = typeof L.lightColor === 'number' ? L.lightColor : 0xffe9c4;
        const pts = (L.lamps && L.lamps.length) ? L.lamps : [[(found.x0 + found.x1) / 2, found.H1 - 0.5, (found.z0 + found.z1) / 2]];
        const per = 2;
        for (let i = 0; i < 2; i++) {
          const lp = pts[Math.min(pts.length - 1, i * per)];
          const li = this.lights[i];
          li.color.setHex(col); li.position.set(lp[0], lp[1], lp[2]);
          li.distance = Math.max(11, Math.max(found.x1 - found.x0, found.z1 - found.z0) * 1.25);
          li.visible = true;
        }
        // 霓虹 / 白炽色强度微调；粗粝老楼灯会闪
        this.base = L.lampStyle === 'tube' ? 17 : L.lampStyle === 'bulb' ? 13 : 16;
        this.lights[0].intensity = this.base; this.lights[1].intensity = this.base * 0.85;
        this.flicker = (L.lampStyle === 'bulb' || L.lampStyle === 'pendant') ? 0.16 : 0.05;
      } else {
        for (const li of this.lights) li.visible = false;
      }
    }
    if (this.bld && this.lights[0].visible) {
      const f = 1 - this.flicker * (0.5 + 0.5 * Math.sin(this.t * 31.0) * Math.sin(this.t * 7.3 + 1.7));
      const g = 0.5 + 0.5 * Math.sin(this.t * 2.1);
      this.lights[0].intensity = this.base * f;
      this.lights[1].intensity = this.base * 0.85 * (0.96 + 0.04 * g);
    }
  }
}