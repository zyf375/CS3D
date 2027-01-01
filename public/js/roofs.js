// ═══════════════════════════════════════════════════════════════════════════
// v4.2 屋顶系统 2.0（roofs.js）—— 全量重做屋顶，彻底告别「纯色块 / 立面贴图当屋顶」
//   ① 7 套程序化 Canvas 屋面贴图（漫反射 + 凹凸）：沥青卷材 / 地砖 / 彩钢瓦 / 锈蚀瓦楞铁 /
//      屋面瓦（坡屋顶专用）/ 屋顶绿化 / 科技防滑甲板
//   ② 低层老式建筑 / 外城民居 → 真实坡屋顶（四坡瓦顶 + 出檐 + 檐沟 + 落水管 + 屋脊 + 烟囱）
//   ③ 平屋顶：女儿墙 + 压顶 + 霓虹灯带 + 排水口 + 落水管 + 空调机组（格栅/风扇/护网/铜管）+
//      冷却塔 + 水箱（圆罐/方箱）+ 风管 / 排风帽 / 涡轮通风器 + 楼梯间设备房 + 天窗采光顶 +
//      太阳能阵列 + 屋顶广告牌（用楼名）+ 直升机坪 / 卫星天线 / 天线桅杆 + 屋顶绿化花池
//   ④ 全量几何合批：所有屋顶部件按材质合并成少量网格（几十个 draw call），比 v3.6 的逐件网格更省
// 由 skyline.js buildSkyline36 调用：buildQualityRoofs(m)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { buildRoofAccess } from './roofaccess.js';   // v4.8：楼梯 / 电梯直达屋顶 + 屋顶防空炮

const _h = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const _r = (s, i) => ((_h(s + '#' + i) % 10000) / 10000);

/* ═══════════════════════ ① Canvas 屋面贴图（漫反射 + 凹凸） ═══════════════════════ */
const _texCache = new Map();
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function speckle(x, S, n, a, seed, lo = 40, hi = 200) {
  const r = rngOf(seed);
  for (let i = 0; i < n; i++) {
    const v = lo + (r() * (hi - lo) | 0);
    x.fillStyle = `rgba(${v},${v},${v},${a})`;
    x.fillRect(r() * S, r() * S, 0.6 + r() * 2.2, 0.6 + r() * 2.2);
  }
}
function getRoofTex(kind) {
  if (_texCache.has(kind)) return _texCache.get(kind);
  const S = 512;
  const mk = (draw, bumpDraw) => {
    const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S);
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    let bump = null;
    if (bumpDraw) {
      const cb = document.createElement('canvas'); cb.width = cb.height = S; bumpDraw(cb.getContext('2d'), S);
      bump = new THREE.CanvasTexture(cb); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.anisotropy = 4;
    }
    return { map, bump };
  };
  let out;
  if (kind === 'asphalt') {
    out = mk((x, S) => {
      x.fillStyle = '#474c53'; x.fillRect(0, 0, S, S);
      // 卷材条带（4 条）+ 接缝
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) {
        const v = 70 + (i % 2) * 8;
        const g = x.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
        g.addColorStop(0, `rgb(${v},${v + 4},${v + 9})`); g.addColorStop(0.5, `rgb(${v + 8},${v + 12},${v + 17})`); g.addColorStop(1, `rgb(${v - 4},${v},${v + 5})`);
        x.fillStyle = g; x.fillRect(i * cw, 0, cw, S);
        x.fillStyle = 'rgba(18,20,24,0.75)'; x.fillRect(i * cw - 2.5, 0, 5, S);             // 搭接缝
        x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(i * cw + 3, 0, 2.4, S);
      }
      // 横向分格接缝
      x.fillStyle = 'rgba(20,22,26,0.5)'; x.fillRect(0, S * 0.5 - 2, S, 4);
      // 修补补丁
      const r = rngOf(7);
      for (let k = 0; k < 5; k++) {
        const px = r() * (S - 90), py = r() * (S - 70), pw = 40 + r() * 70, ph = 32 + r() * 50;
        x.fillStyle = `rgba(${55 + (r() * 25 | 0)},${58 + (r() * 25 | 0)},${64 + (r() * 25 | 0)},0.78)`;
        x.fillRect(px, py, pw, ph);
        x.strokeStyle = 'rgba(15,17,20,0.65)'; x.lineWidth = 2.4; x.strokeRect(px, py, pw, ph);
        x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(px + 2, py + 2, pw - 4, 3);
      }
      // 积水 / 油渍晕
      for (let k = 0; k < 4; k++) {
        const px = r() * S, py = r() * S, pr = 35 + r() * 55;
        const g = x.createRadialGradient(px, py, 4, px, py, pr);
        g.addColorStop(0, 'rgba(20,26,32,0.55)'); g.addColorStop(0.7, 'rgba(24,30,36,0.25)'); g.addColorStop(1, 'rgba(24,30,36,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
        x.strokeStyle = 'rgba(160,185,205,0.13)'; x.lineWidth = 1.5; x.beginPath(); x.arc(px - 5, py - 4, pr * 0.62, 3.5, 5.4); x.stroke();
      }
      // 裂缝
      x.strokeStyle = 'rgba(14,16,19,0.55)'; x.lineWidth = 1.2;
      for (let k = 0; k < 7; k++) {
        let px = r() * S, py = r() * S; x.beginPath(); x.moveTo(px, py);
        for (let j = 0; j < 5; j++) { px += (r() - 0.5) * 34; py += 12 + r() * 20; x.lineTo(px, py); }
        x.stroke();
      }
      // 青苔 / 落叶
      for (let k = 0; k < 7; k++) {
        const px = r() * S, py = r() * S;
        x.fillStyle = `rgba(${52 + (r() * 22 | 0)},${84 + (r() * 26 | 0)},${46 + (r() * 16 | 0)},0.35)`;
        x.beginPath(); x.ellipse(px, py, 10 + r() * 26, 7 + r() * 16, r() * 3, 0, 7); x.fill();
      }
      speckle(x, S, 4200, 0.2, 13, 40, 190);
      speckle(x, S, 700, 0.22, 29, 150, 240);
    }, (x, S) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) { x.fillStyle = 'rgba(30,30,30,0.9)'; x.fillRect(i * cw - 3, 0, 6, S); x.fillStyle = 'rgba(200,200,200,0.25)'; x.fillRect(i * cw + 4, 0, 3, S); }
      const r = rngOf(77);
      for (let k = 0; k < 6; k++) { const px = r() * (S - 80), py = r() * (S - 70), pw = 40 + r() * 70, ph = 32 + r() * 45; x.fillStyle = 'rgba(170,170,170,0.5)'; x.fillRect(px, py, pw, ph); x.strokeStyle = 'rgba(40,40,40,0.8)'; x.lineWidth = 2.5; x.strokeRect(px, py, pw, ph); }
      speckle(x, S, 3000, 0.3, 91, 60, 200);
    });
  } else if (kind === 'paver') {
    out = mk((x, S) => {
      x.fillStyle = '#6b6660'; x.fillRect(0, 0, S, S);
      const n = 4, c = S / n, r = rngOf(31);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const base = 128 + ((i * 5 + j * 11) % 5) * 7 + (r() * 10 | 0);
        x.fillStyle = `rgb(${base},${base - 6},${base - 14})`;
        x.fillRect(i * c + 3, j * c + 3, c - 6, c - 6);
        const g = x.createLinearGradient(i * c, j * c, (i + 1) * c, (j + 1) * c);
        g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.16)');
        x.fillStyle = g; x.fillRect(i * c + 3, j * c + 3, c - 6, c - 6);
        // 缺角
        if (r() > 0.72) { x.fillStyle = 'rgba(78,74,68,0.85)'; x.beginPath(); const cx0 = i * c + (r() > 0.5 ? 3 : c - 3), cy0 = j * c + (r() > 0.5 ? 3 : c - 3); x.arc(cx0, cy0, 9 + r() * 8, 0, 7); x.fill(); }
        // 裂纹
        if (r() > 0.8) { x.strokeStyle = 'rgba(50,48,44,0.5)'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(i * c + 12, j * c + r() * c); x.lineTo(i * c + c * 0.6, j * c + r() * c); x.lineTo(i * c + c - 10, j * c + r() * c); x.stroke(); }
      }
      // 砖缝（深色 + 湿边）
      for (let i = 0; i <= n; i++) { const p = i * c; x.fillStyle = '#3e3b36'; x.fillRect(p - 2.5, 0, 5, S); x.fillRect(0, p - 2.5, S, 5); }
      // 污渍 / 水痕 / 青苔
      for (let k = 0; k < 6; k++) {
        const px = r() * S, py = r() * S, pr = 40 + r() * 70;
        const g = x.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, 'rgba(42,40,34,0.4)'); g.addColorStop(1, 'rgba(42,40,34,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
      }
      for (let k = 0; k < 5; k++) { x.fillStyle = 'rgba(64,92,50,0.38)'; x.beginPath(); x.ellipse(r() * S, r() * S, 12 + r() * 26, 7 + r() * 14, r() * 3, 0, 7); x.fill(); }
      speckle(x, S, 2800, 0.18, 41, 50, 190);
    }, (x, S) => {
      x.fillStyle = '#b0b0b0'; x.fillRect(0, 0, S, S);
      const n = 4, c = S / n;
      for (let i = 0; i <= n; i++) { x.fillStyle = '#353535'; x.fillRect(i * c - 3, 0, 6, S); x.fillRect(0, i * c - 3, S, 6); }
      speckle(x, S, 2400, 0.24, 53, 120, 220);
    });
  } else if (kind === 'metal') {
    out = mk((x, S) => {
      x.fillStyle = '#69747f'; x.fillRect(0, 0, S, S);
      const n = 4, cw = S / n, r = rngOf(19);
      for (let i = 0; i < n; i++) {
        const v = 100 + (i % 2) * 10 + (r() * 8 | 0);
        x.fillStyle = `rgb(${v - 6},${v},${v + 8})`; x.fillRect(i * cw, 0, cw, S);
        const g = x.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(0.35, 'rgba(255,255,255,0.02)'); g.addColorStop(0.65, 'rgba(0,0,0,0.02)'); g.addColorStop(1, 'rgba(0,0,0,0.24)');
        x.fillStyle = g; x.fillRect(i * cw, 0, cw, S);
        // 立边咬合缝（高光 + 阴影）
        x.fillStyle = '#3a424b'; x.fillRect(i * cw - 4, 0, 7, S);
        x.fillStyle = 'rgba(230,240,250,0.55)'; x.fillRect(i * cw + 3, 0, 2.4, S);
        // 铆钉
        for (let j = 0; j < 8; j++) { const yy = j * S / 8 + 16; x.fillStyle = 'rgba(30,35,40,0.8)'; x.beginPath(); x.arc(i * cw + 14, yy, 3.2, 0, 7); x.fill(); x.fillStyle = 'rgba(220,228,236,0.5)'; x.beginPath(); x.arc(i * cw + 13, yy - 1, 1.3, 0, 7); x.fill(); }
        // 锈水流痕（沿缝向下）
        if (r() > 0.35) {
          const rx = i * cw + (r() > 0.5 ? 12 : cw - 16), rl = 80 + r() * 220, ry = r() * (S - rl);
          const gg = x.createLinearGradient(0, ry, 0, ry + rl);
          gg.addColorStop(0, 'rgba(150,86,44,0.5)'); gg.addColorStop(0.6, 'rgba(140,80,40,0.22)'); gg.addColorStop(1, 'rgba(140,80,40,0)');
          x.fillStyle = gg; x.fillRect(rx, ry, 7 + r() * 8, rl);
        }
      }
      // 划痕 + 污迹
      x.strokeStyle = 'rgba(220,228,234,0.22)'; x.lineWidth = 1;
      for (let k = 0; k < 16; k++) { const px = r() * S, py = r() * S; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 90, py + (r() - 0.5) * 26); x.stroke(); }
      for (let k = 0; k < 4; k++) { const px = r() * S, py = r() * S, pr = 30 + r() * 60; const g = x.createRadialGradient(px, py, 2, px, py, pr); g.addColorStop(0, 'rgba(70,76,82,0.4)'); g.addColorStop(1, 'rgba(70,76,82,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill(); }
      speckle(x, S, 1400, 0.14, 61, 60, 200);
    }, (x, S) => {
      x.fillStyle = '#909090'; x.fillRect(0, 0, S, S);
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) { x.fillStyle = '#f0f0f0'; x.fillRect(i * cw - 5, 0, 11, S); x.fillStyle = '#303030'; x.fillRect(i * cw + 5, 0, 5, S); }
      speckle(x, S, 1000, 0.2, 67, 100, 200);
    });
  } else if (kind === 'rust') {
    out = mk((x, S) => {
      x.fillStyle = '#7a604c'; x.fillRect(0, 0, S, S);
      // 波纹瓦楞（竖向波浪明暗）
      for (let px = 0; px < S; px += 4) {
        const t = Math.sin((px / S) * Math.PI * 2 * 20);
        x.fillStyle = `rgba(${t > 0 ? 255 : 0},${t > 0 ? 240 : 0},${t > 0 ? 220 : 0},${Math.abs(t) * 0.1})`; x.fillRect(px, 0, 4, S);
      }
      const r = rngOf(53);
      // 锈斑 & 漆皮剥落
      for (let k = 0; k < 26; k++) {
        const px = r() * S, py = r() * S, pr = 16 + r() * 70;
        const g = x.createRadialGradient(px, py, 2, px, py, pr);
        const hue = r();
        g.addColorStop(0, hue > 0.5 ? 'rgba(146,74,34,0.62)' : 'rgba(92,80,66,0.55)');
        g.addColorStop(0.6, 'rgba(128,72,38,0.32)'); g.addColorStop(1, 'rgba(128,72,38,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
      }
      // 板缝
      for (let i = 1; i < 4; i++) { x.fillStyle = 'rgba(28,22,18,0.7)'; x.fillRect(i * S / 4 - 2, 0, 4, S); }
      for (let j = 1; j < 3; j++) { x.fillStyle = 'rgba(28,22,18,0.45)'; x.fillRect(0, j * S / 3 - 1.5, S, 3); }
      // 螺栓
      for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const px = i * S / 4 + 10, py = j * S / 6 + 14; x.fillStyle = 'rgba(30,24,20,0.9)'; x.beginPath(); x.arc(px, py, 3.6, 0, 7); x.fill(); x.fillStyle = 'rgba(200,160,120,0.45)'; x.beginPath(); x.arc(px - 1, py - 1, 1.4, 0, 7); x.fill(); }
      speckle(x, S, 3000, 0.2, 71, 40, 190);
    }, (x, S) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let px = 0; px < S; px += 4) { const t = Math.sin((px / S) * Math.PI * 2 * 20); x.fillStyle = `rgba(${t > 0 ? 255 : 20},${t > 0 ? 255 : 20},${t > 0 ? 255 : 20},0.5)`; x.fillRect(px, 0, 4, S); }
      for (let i = 1; i < 4; i++) { x.fillStyle = '#2a2a2a'; x.fillRect(i * S / 4 - 2, 0, 4, S); }
      speckle(x, S, 2200, 0.25, 73, 60, 200);
    });
  } else if (kind === 'tile') {
    out = mk((x, S) => {
      x.fillStyle = '#4b3a30'; x.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows, cols = 8, cw = S / cols, r = rngOf(23);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const ox = (j % 2) * cw * 0.5;
          const px = i * cw + ox, py = j * rh;
          const v = r();
          const R = 118 + v * 46, G = 66 + v * 32, B = 46 + v * 22;
          const g = x.createLinearGradient(px, py, px + cw, py + rh);
          g.addColorStop(0, `rgb(${R | 0},${G | 0},${B | 0})`);
          g.addColorStop(0.55, `rgb(${(R * 0.82) | 0},${(G * 0.8) | 0},${(B * 0.8) | 0})`);
          g.addColorStop(1, `rgb(${(R * 0.55) | 0},${(G * 0.55) | 0},${(B * 0.55) | 0})`);
          x.fillStyle = g;
          x.beginPath();
          x.moveTo(px + 2, py + 2); x.lineTo(px + cw - 2, py + 2);
          x.lineTo(px + cw - 2, py + rh - 6);
          x.quadraticCurveTo(px + cw * 0.5, py + rh + 7, px + 2, py + rh - 6);
          x.closePath(); x.fill();
          x.strokeStyle = 'rgba(28,18,14,0.75)'; x.lineWidth = 2.6; x.stroke();
          // 高光
          x.strokeStyle = 'rgba(255,220,190,0.2)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(px + 6, py + 5); x.lineTo(px + cw - 6, py + 5); x.stroke();
          // 缺瓦 / 青苔
          if (r() > 0.88) { x.fillStyle = 'rgba(22,20,18,0.85)'; x.beginPath(); x.ellipse(px + cw * 0.5, py + rh * 0.55, cw * 0.3, rh * 0.3, 0, 0, 7); x.fill(); }
          if (r() > 0.82) { x.fillStyle = 'rgba(84,110,62,0.32)'; x.beginPath(); x.ellipse(px + r() * cw, py + rh * 0.7, cw * 0.3, rh * 0.22, r() * 3, 0, 7); x.fill(); }
        }
        // 每行瓦头投影
        x.fillStyle = 'rgba(20,12,8,0.55)'; x.fillRect(0, (j + 1) * rh - 6, S, 6);
      }
      speckle(x, S, 1600, 0.16, 83, 40, 150);
    }, (x, S) => {
      x.fillStyle = '#606060'; x.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows, cols = 8, cw = S / cols;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const ox = (j % 2) * cw * 0.5, px = i * cw + ox, py = j * rh;
          const g = x.createLinearGradient(px, py, px, py + rh);
          g.addColorStop(0, '#c8c8c8'); g.addColorStop(0.7, '#808080'); g.addColorStop(1, '#303030');
          x.fillStyle = g; x.fillRect(px + 2, py + 2, cw - 4, rh - 4);
        }
        x.fillStyle = '#1e1e1e'; x.fillRect(0, (j + 1) * rh - 6, S, 6);
      }
    });
  } else if (kind === 'green') {
    out = mk((x, S) => {
      x.fillStyle = '#4c6a3c'; x.fillRect(0, 0, S, S);
      const r = rngOf(37);
      // 种植模块网格（3×3）
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const px = i * S / 3, py = j * S / 3;
        x.fillStyle = `rgba(${52 + (r() * 20 | 0)},${88 + (r() * 28 | 0)},${46 + (r() * 18 | 0)},0.55)`;
        x.fillRect(px + 3, py + 3, S / 3 - 6, S / 3 - 6);
        x.strokeStyle = 'rgba(28,36,22,0.6)'; x.lineWidth = 4; x.strokeRect(px + 2, py + 2, S / 3 - 4, S / 3 - 4);
      }
      // 植被斑块
      for (let k = 0; k < 90; k++) {
        const px = r() * S, py = r() * S, pr = 6 + r() * 22;
        const hue = r();
        const g = x.createRadialGradient(px, py, 1, px, py, pr);
        g.addColorStop(0, hue > 0.6 ? 'rgba(140,168,92,0.55)' : hue > 0.3 ? 'rgba(70,116,58,0.6)' : 'rgba(96,128,76,0.5)');
        g.addColorStop(1, 'rgba(70,116,58,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
      }
      // 小花
      for (let k = 0; k < 46; k++) {
        x.fillStyle = ['rgba(245,235,140,0.85)', 'rgba(245,190,220,0.8)', 'rgba(250,250,250,0.75)'][k % 3];
        x.beginPath(); x.arc(r() * S, r() * S, 2 + r() * 2.4, 0, 7); x.fill();
      }
      // 碎石边缘
      speckle(x, S, 1600, 0.22, 97, 120, 210);
    }, (x, S) => {
      x.fillStyle = '#707070'; x.fillRect(0, 0, S, S);
      const r = rngOf(39);
      for (let k = 0; k < 160; k++) { const px = r() * S, py = r() * S, pr = 5 + r() * 16; x.fillStyle = `rgba(${120 + (r() * 120 | 0)},${120 + (r() * 120 | 0)},${120 + (r() * 120 | 0)},0.4)`; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill(); }
    });
  } else if (kind === 'gravel') {               // v4.8 沥青砾石（压铺碎石保护层）
    out = mk((x, S) => {
      x.fillStyle = '#554e44'; x.fillRect(0, 0, S, S);
      const r = rngOf(211);
      // 分层压实的深浅条带
      for (let i = 0; i < 6; i++) { const g = x.createLinearGradient(0, i * S / 6, 0, (i + 1) * S / 6); g.addColorStop(0, 'rgba(90,82,70,0.35)'); g.addColorStop(1, 'rgba(60,54,46,0.35)'); x.fillStyle = g; x.fillRect(0, i * S / 6, S, S / 6); }
      // 成千上万颗砾石
      for (let k = 0; k < 5200; k++) {
        const px = r() * S, py = r() * S, pr = 1.2 + r() * 4.6;
        const t = r();
        const c = t > 0.72 ? [168 + (r() * 40 | 0), 160 + (r() * 30 | 0), 148 + (r() * 26 | 0)]
          : t > 0.4 ? [118 + (r() * 30 | 0), 108 + (r() * 24 | 0), 96 + (r() * 20 | 0)]
            : [64 + (r() * 24 | 0), 58 + (r() * 20 | 0), 52 + (r() * 16 | 0)];
        x.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.55 + r() * 0.4})`;
        x.beginPath(); x.ellipse(px, py, pr, pr * (0.6 + r() * 0.5), r() * 3, 0, 7); x.fill();
        x.fillStyle = 'rgba(20,18,14,0.25)'; x.beginPath(); x.arc(px + pr * 0.35, py + pr * 0.4, pr * 0.55, 0, 7); x.fill();
      }
      // 检修走道压痕 + 排水口网格
      x.strokeStyle = 'rgba(230,225,210,0.22)'; x.lineWidth = 5; x.setLineDash([22, 16]); x.strokeRect(S * 0.14, S * 0.14, S * 0.72, S * 0.72); x.setLineDash([]);
    }, (x, S) => {
      x.fillStyle = '#5a5a5a'; x.fillRect(0, 0, S, S);
      const r = rngOf(213);
      for (let k = 0; k < 3000; k++) { const px = r() * S, py = r() * S, pr = 1.5 + r() * 4; const v = 90 + (r() * 150 | 0); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill(); }
    });
  } else if (kind === 'membrane') {             // v4.8 白色 PVC / TPO 防水卷材屋面
    out = mk((x, S) => {
      x.fillStyle = '#c6cbd0'; x.fillRect(0, 0, S, S);
      // 1.5m 宽卷材幅：4 幅 + 热风焊接缝（双道）
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) {
        const v = 196 + (i % 2) * 6;
        x.fillStyle = `rgb(${v},${v + 3},${v + 5})`; x.fillRect(i * cw, 0, cw, S);
        x.fillStyle = 'rgba(120,126,132,0.85)'; x.fillRect(i * cw - 3, 0, 6, S);
        x.fillStyle = 'rgba(110,116,122,0.55)'; x.fillRect(i * cw + 9, 0, 3, S);
        x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(i * cw + 4, 0, 2, S);
      }
      // 雨水流痕 + 积灰
      const r = rngOf(311);
      for (let k = 0; k < 16; k++) {
        const px = r() * S, py = r() * S, pr = 20 + r() * 70;
        const g = x.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, r() > 0.5 ? 'rgba(96,110,104,0.28)' : 'rgba(150,142,128,0.30)'); g.addColorStop(1, 'rgba(120,120,120,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
      }
      for (let k = 0; k < 14; k++) { const px = r() * S, py = r() * S; const g = x.createLinearGradient(px, py, px + 18, py + 180); g.addColorStop(0, 'rgba(88,96,100,0.22)'); g.addColorStop(1, 'rgba(88,96,100,0)'); x.fillStyle = g; x.fillRect(px, py, 20 + r() * 26, 180 + r() * 120); }
      // 修补补丁 + 行走磨痕
      for (let k = 0; k < 3; k++) { const px = r() * (S - 140), py = r() * (S - 110); x.fillStyle = 'rgba(214,216,214,0.8)'; x.fillRect(px, py, 90 + r() * 50, 70 + r() * 30); x.strokeStyle = 'rgba(100,104,108,0.8)'; x.lineWidth = 3; x.strokeRect(px, py, 90 + r() * 50, 70 + r() * 30); }
      speckle(x, S, 700, 0.10, 113, 120, 220);
    }, (x, S) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      const n = 4, cw = S / n;
      for (let i = 0; i <= n; i++) { x.fillStyle = '#3a3a3a'; x.fillRect(i * cw - 4, 0, 8, S); x.fillStyle = '#c8c8c8'; x.fillRect(i * cw + 4, 0, 4, S); }
    });
  } else if (kind === 'slate') {                // v4.8 青石板瓦（错缝叠铺）
    out = mk((x, S) => {
      x.fillStyle = '#2d333a'; x.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows, cw = S / 4, r = rngOf(407);
      for (let j = 0; j < rows; j++) {
        const off = (j % 2) * cw / 2;
        for (let i = -1; i < 5; i++) {
          const px = i * cw + off, py = j * rh;
          const base = 52 + (r() * 34 | 0);
          x.fillStyle = `rgb(${base - 6},${base},${base + 10})`;
          x.fillRect(px + 2, py + 2, cw - 4, rh - 4);
          // 石板高光边 + 阴影底
          x.fillStyle = 'rgba(190,205,220,0.16)'; x.fillRect(px + 4, py + 3, cw - 8, 3);
          x.fillStyle = 'rgba(6,8,10,0.55)'; x.fillRect(px + 2, py + rh - 7, cw - 4, 5);
          if (r() > 0.72) { x.strokeStyle = 'rgba(16,18,20,0.5)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + 12 + r() * 40, py + 6); x.lineTo(px + 20 + r() * 60, py + rh - 10); x.stroke(); }
        }
      }
      // 青苔
      for (let k = 0; k < 20; k++) { const px = r() * S, py = r() * S, pr = 8 + r() * 22; const g = x.createRadialGradient(px, py, 1, px, py, pr); g.addColorStop(0, 'rgba(84,110,64,0.34)'); g.addColorStop(1, 'rgba(84,110,64,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill(); }
    }, (x, S) => {
      const rows = 8, rh = S / rows, cw = S / 4;
      x.fillStyle = '#404040'; x.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const off = (j % 2) * cw / 2;
        for (let i = -1; i < 5; i++) { const px = i * cw + off, py = j * rh; x.fillStyle = '#a8a8a8'; x.fillRect(px + 3, py + 3, cw - 6, rh - 8); x.fillStyle = '#202020'; x.fillRect(px + 2, py + rh - 6, cw - 4, 6); }
      }
    });
  } else if (kind === 'terracotta') {           // v4.8 红陶筒瓦（西班牙筒瓦 · 竖向瓦垄）
    out = mk((x, S) => {
      x.fillStyle = '#8c3b22'; x.fillRect(0, 0, S, S);
      const cols = 10, cw = S / cols, rows = 6, rh = S / rows, r = rngOf(509);
      for (let i = 0; i < cols; i++) {
        const px = i * cw;
        // 凸瓦（筒瓦）横向渐变：中间受光、两侧暗
        const g = x.createLinearGradient(px, 0, px + cw, 0);
        g.addColorStop(0, '#5a2114'); g.addColorStop(0.28, '#c25a30'); g.addColorStop(0.5, '#e37c4a'); g.addColorStop(0.72, '#b54d28'); g.addColorStop(1, '#4e1c10');
        x.fillStyle = g; x.fillRect(px, 0, cw, S);
        for (let j = 0; j < rows; j++) {
          const py = j * rh;
          // 瓦片搭接缝
          x.fillStyle = 'rgba(30,10,6,0.55)'; x.fillRect(px, py + rh - 5, cw, 5);
          x.fillStyle = 'rgba(255,205,170,0.18)'; x.fillRect(px, py + rh - 9, cw, 3);
          if (r() > 0.62) { x.fillStyle = `rgba(${r() > 0.5 ? '70,50,30' : '190,130,90'},${0.14 + r() * 0.14})`; x.fillRect(px + 2, py + 2, cw - 4, rh - 8); }
          if (r() > 0.9) { x.fillStyle = 'rgba(70,96,54,0.35)'; x.beginPath(); x.arc(px + cw * 0.3, py + rh * 0.6, 5, 0, 7); x.fill(); }
        }
      }
    }, (x, S) => {
      const cols = 10, cw = S / cols, rows = 6, rh = S / rows;
      x.fillStyle = '#3c3c3c'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < cols; i++) { const g = x.createLinearGradient(i * cw, 0, (i + 1) * cw, 0); g.addColorStop(0, '#181818'); g.addColorStop(0.5, '#dedede'); g.addColorStop(1, '#181818'); x.fillStyle = g; x.fillRect(i * cw, 0, cw, S); }
      for (let j = 0; j < rows; j++) { x.fillStyle = '#111'; x.fillRect(0, (j + 1) * rh - 7, S, 7); }
    });
  } else if (kind === 'copper') {               // v4.8 铜绿立边金属屋面
    out = mk((x, S) => {
      x.fillStyle = '#4f8f7c'; x.fillRect(0, 0, S, S);
      const r = rngOf(613);
      // 铜绿斑驳
      for (let k = 0; k < 60; k++) {
        const px = r() * S, py = r() * S, pr = 14 + r() * 52;
        const g = x.createRadialGradient(px, py, 2, px, py, pr);
        const t = r();
        g.addColorStop(0, t > 0.66 ? 'rgba(122,178,156,0.5)' : t > 0.33 ? 'rgba(58,104,88,0.5)' : 'rgba(166,116,74,0.36)');
        g.addColorStop(1, 'rgba(79,143,124,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
      }
      // 立边咬合缝（每 1m 一道 + 高光/阴影）
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) {
        const px = i * cw;
        x.fillStyle = 'rgba(22,52,44,0.85)'; x.fillRect(px - 4, 0, 8, S);
        x.fillStyle = 'rgba(196,236,220,0.55)'; x.fillRect(px + 4, 0, 3, S);
        // 铆钉/锁扣
        for (let j = 0; j < 10; j++) { x.fillStyle = 'rgba(18,44,38,0.8)'; x.beginPath(); x.arc(px + 1, 18 + j * S / 10, 3.2, 0, 7); x.fill(); }
      }
      // 雨水浅流
      for (let k = 0; k < 10; k++) { const px = r() * S; const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(200,240,230,0.12)'); g.addColorStop(1, 'rgba(200,240,230,0)'); x.fillStyle = g; x.fillRect(px, 0, 8 + r() * 14, S); }
      speckle(x, S, 800, 0.12, 619, 60, 180);
    }, (x, S) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      const n = 4, cw = S / n;
      for (let i = 0; i < n; i++) { x.fillStyle = '#e0e0e0'; x.fillRect(i * cw - 5, 0, 10, S); x.fillStyle = '#303030'; x.fillRect(i * cw + 5, 0, 4, S); }
    });
  } else if (kind === 'deck') {                 // v4.8 屋顶木平台（防腐木条板）
    out = mk((x, S) => {
      const r = rngOf(719);
      x.fillStyle = '#6b4a2c'; x.fillRect(0, 0, S, S);
      const n = 8, cw = S / n;
      for (let i = 0; i < n; i++) {
        const v = r();
        const base = [120 + (v * 44 | 0), 84 + (v * 32 | 0), 48 + (v * 22 | 0)];
        x.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
        x.fillRect(i * cw + 2, 0, cw - 4, S);
        // 木纹
        for (let k = 0; k < 26; k++) {
          x.strokeStyle = `rgba(${r() > 0.5 ? '48,30,16' : '176,132,88'},${0.12 + r() * 0.22})`; x.lineWidth = 1 + r() * 1.6;
          const px = i * cw + 4 + r() * (cw - 8); x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (r() - 0.5) * 10, S * 0.33, px + (r() - 0.5) * 10, S * 0.66, px + (r() - 0.5) * 8, S); x.stroke();
        }
        // 节疤
        if (r() > 0.5) { const kx = i * cw + cw * (0.3 + r() * 0.4), ky = r() * S; x.strokeStyle = 'rgba(44,26,12,0.55)'; x.lineWidth = 2; for (let q = 0; q < 3; q++) { x.beginPath(); x.ellipse(kx, ky, 4 + q * 3.2, 6 + q * 4, 0.3, 0, 7); x.stroke(); } }
        // 板缝 + 钉头
        x.fillStyle = 'rgba(22,12,6,0.92)'; x.fillRect(i * cw - 2, 0, 4, S);
        for (let j = 0; j < 4; j++) { x.fillStyle = 'rgba(30,30,32,0.9)'; x.beginPath(); x.arc(i * cw + 10, 40 + j * S / 4, 2.6, 0, 7); x.fill(); x.beginPath(); x.arc(i * cw + cw - 10, 40 + j * S / 4, 2.6, 0, 7); x.fill(); }
      }
    }, (x, S) => {
      x.fillStyle = '#909090'; x.fillRect(0, 0, S, S);
      const n = 8, cw = S / n;
      for (let i = 0; i <= n; i++) { x.fillStyle = '#181818'; x.fillRect(i * cw - 2, 0, 4, S); }
      const r = rngOf(721); for (let k = 0; k < 80; k++) { x.fillStyle = 'rgba(60,60,60,0.5)'; x.fillRect(r() * S, r() * S, 2, 40 + r() * 80); }
    });
  } else if (kind === 'checker') {              // v4.8 棋盘格防滑地砖（深灰 / 米白）
    out = mk((x, S) => {
      const n = 6, c = S / n, r = rngOf(811);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const dark = (i + j) % 2 === 0;
        const px = i * c, py = j * c;
        const v = (dark ? 54 : 196) + (r() * 14 - 7 | 0);
        x.fillStyle = dark ? `rgb(${v},${v + 4},${v + 8})` : `rgb(${v},${v - 2},${v - 10})`;
        x.fillRect(px + 2, py + 2, c - 4, c - 4);
        // 每块砖内斜面高光 / 阴影
        x.fillStyle = dark ? 'rgba(180,196,210,0.14)' : 'rgba(255,255,255,0.32)'; x.fillRect(px + 4, py + 4, c - 8, 3); x.fillRect(px + 4, py + 4, 3, c - 8);
        x.fillStyle = 'rgba(10,12,14,0.28)'; x.fillRect(px + 4, py + c - 7, c - 8, 3); x.fillRect(px + c - 7, py + 4, 3, c - 8);
        // 防滑点
        if (dark) { for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = 'rgba(140,150,160,0.25)'; x.fillRect(px + 14 + a * (c - 28) / 3, py + 14 + b * (c - 28) / 3, 3, 3); } }
        if (r() > 0.85) { x.strokeStyle = 'rgba(30,30,30,0.4)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(px + r() * c, py + 4); x.lineTo(px + r() * c, py + c - 4); x.stroke(); }
      }
      x.fillStyle = 'rgba(30,32,36,0.88)';
      for (let i = 0; i <= n; i++) { x.fillRect(i * c - 2, 0, 4, S); x.fillRect(0, i * c - 2, S, 4); }
    }, (x, S) => {
      const n = 6, c = S / n; x.fillStyle = '#404040'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#b8b8b8' : '#707070'; x.fillRect(i * c + 3, j * c + 3, c - 6, c - 6); }
    });
  } else { // tech 科技防滑甲板
    out = mk((x, S) => {
      x.fillStyle = '#39424c'; x.fillRect(0, 0, S, S);
      const n = 2, c = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = 56 + ((i + j) % 2) * 6;
        x.fillStyle = `rgb(${v},${v + 8},${v + 16})`; x.fillRect(i * c + 4, j * c + 4, c - 8, c - 8);
        // 防滑菱形花纹
        x.fillStyle = 'rgba(150,170,188,0.32)';
        for (let a = 0; a < 14; a++) for (let b = 0; b < 14; b++) {
          const px = i * c + 16 + a * 15 + (b % 2) * 7, py = j * c + 16 + b * 15;
          if (px > (i + 1) * c - 12 || py > (j + 1) * c - 12) continue;
          x.save(); x.translate(px, py); x.rotate((a + b) % 2 ? 0.7 : -0.7); x.fillRect(-3.5, -1, 7, 2); x.restore();
        }
        // 检修标线
        if ((i + j) % 2 === 0) { x.strokeStyle = 'rgba(230,180,60,0.55)'; x.lineWidth = 4; x.strokeRect(i * c + 16, j * c + 16, c - 32, c - 32); }
      }
      // 板缝 + 螺栓
      for (let i = 0; i <= n; i++) { const p = i * c; x.fillStyle = 'rgba(14,18,22,0.9)'; x.fillRect(p - 4, 0, 8, S); x.fillRect(0, p - 4, S, 8); x.fillStyle = 'rgba(160,180,198,0.2)'; x.fillRect(p + 4, 0, 2.5, S); }
      const r = rngOf(11);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
        if (i % 3 !== 0 || j % 3 !== 0) continue;
        const px = i * S / 11, py = j * S / 11;
        x.fillStyle = 'rgba(20,24,28,0.9)'; x.beginPath(); x.arc(px, py, 3.6, 0, 7); x.fill();
        x.fillStyle = 'rgba(200,214,226,0.5)'; x.beginPath(); x.arc(px - 1, py - 1, 1.5, 0, 7); x.fill();
      }
      // 油渍 / 磨损
      for (let k = 0; k < 5; k++) { const px = r() * S, py = r() * S, pr = 35 + r() * 60; const g = x.createRadialGradient(px, py, 2, px, py, pr); g.addColorStop(0, 'rgba(20,22,26,0.42)'); g.addColorStop(1, 'rgba(20,22,26,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill(); }
      speckle(x, S, 1500, 0.14, 101, 60, 200);
    }, (x, S) => {
      x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, S, S);
      const n = 2, c = S / n;
      for (let i = 0; i <= n; i++) { x.fillStyle = '#222'; x.fillRect(i * c - 4, 0, 8, S); x.fillRect(0, i * c - 4, S, 8); }
      const r = rngOf(113);
      for (let k = 0; k < 900; k++) { x.fillStyle = 'rgba(200,200,200,0.5)'; x.fillRect(r() * S, r() * S, 4, 2); }
    });
  }
  _texCache.set(kind, out);
  return out;
}

/* 屋面贴图规格（tw/th = 每块画布平铺的世界尺寸，米） */
const KINDS = {
  asphalt: { tw: 5, th: 5, rough: 0.95, metal: 0.04 },
  paver: { tw: 4, th: 4, rough: 0.86, metal: 0.05 },
  metal: { tw: 4, th: 4, rough: 0.5, metal: 0.55 },
  rust: { tw: 4, th: 4, rough: 0.82, metal: 0.32 },
  green: { tw: 3, th: 3, rough: 0.98, metal: 0.0 },
  tech: { tw: 4, th: 4, rough: 0.55, metal: 0.45 },
  tile: { tw: 2.4, th: 2.4, rough: 0.88, metal: 0.04 },
  // v4.8 新增 7 套屋面：砾石 / 白色卷材 / 青石板 / 红陶筒瓦 / 铜绿 / 木平台 / 棋盘格地砖（共 14 套）
  gravel: { tw: 4.5, th: 4.5, rough: 0.97, metal: 0.02 },
  membrane: { tw: 5, th: 5, rough: 0.72, metal: 0.06 },
  slate: { tw: 3, th: 3, rough: 0.84, metal: 0.06 },
  terracotta: { tw: 2.6, th: 2.6, rough: 0.86, metal: 0.03 },
  copper: { tw: 4, th: 4, rough: 0.58, metal: 0.5 },
  deck: { tw: 3.2, th: 3.2, rough: 0.9, metal: 0.02 },
  checker: { tw: 3, th: 3, rough: 0.8, metal: 0.08 },
};

/* ═══════════════════════ ② 材质缓存（全局共享） ═══════════════════════ */
const _matCache = new Map();
function stdMat(key, make) { if (!_matCache.has(key)) _matCache.set(key, make()); return _matCache.get(key); }
function roofMat(kind) {
  return stdMat('roof:' + kind, () => {
    const t = getRoofTex(kind), k = KINDS[kind];
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.035, roughness: k.rough, metalness: k.metal });
  });
}
function colMat(key, color, rough = 0.7, metal = 0.2) { return stdMat(key, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })); }
function basicMat(key, color) { return stdMat(key, () => new THREE.MeshBasicMaterial({ color })); }
function neonMat(hex) { const k = 'neon:' + hex; return stdMat(k, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) })); }

/* ═══════════════════════ ③ 几何合批器 ═══════════════════════ */
class Batch {
  constructor() { this.byKey = new Map(); this.mats = new Map(); }
  _push(key, mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geo.clone();
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    if (!this.byKey.has(key)) { this.byKey.set(key, []); this.mats.set(key, mat); }
    this.byKey.get(key).push(g);
    geo.dispose();
  }
  box(key, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { this._push(key, mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  cyl(key, mat, rt, rb, h, seg, x, y, z, rx = 0, ry = 0, rz = 0) { this._push(key, mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz); }
  cone(key, mat, r, h, seg, x, y, z, rx = 0, ry = 0, rz = 0) { this._push(key, mat, new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz); }
  sph(key, mat, r, x, y, z, ws = 12, hs = 8, sy = 1) { const g = new THREE.SphereGeometry(r, ws, hs); if (sy !== 1) g.scale(1, sy, 1); this._push(key, mat, g, x, y, z); }
  tor(key, mat, r, tube, rs, ts, x, y, z, rx = 0, ry = 0, rz = 0) { this._push(key, mat, new THREE.TorusGeometry(r, tube, rs, ts), x, y, z, rx, ry, rz); }
  geo(key, mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { this._push(key, mat, geo, x, y, z, rx, ry, rz); }
  flush(group) {
    let meshes = 0;
    for (const [key, arr] of this.byKey) {
      if (!arr.length) continue;
      let merged;
      if (arr.length === 1) merged = arr[0];
      else {
        // 索引 / 非索引几何混批（自定义坡屋面为 inline BufferGeometry）→ 先统一转非索引再合并，避免 mergeGeometries 报错
        const hasIdx = arr.some(q => q.index), hasNon = arr.some(q => !q.index);
        if (hasIdx && hasNon) {
          const flat = arr.map(q => (q.index ? q.toNonIndexed() : q.clone()));
          merged = BufferGeometryUtils.mergeGeometries(flat, false);
          flat.forEach(q => q.dispose());
        } else merged = BufferGeometryUtils.mergeGeometries(arr, false);
      }
      if (!merged) { console.warn('[roofs] merge failed:', key); continue; }
      const mat = this.mats.get(key);
      const mesh = new THREE.Mesh(merged, mat);
      const basic = mat.isMeshBasicMaterial;
      mesh.castShadow = !basic; mesh.receiveShadow = true;
      group.add(mesh); meshes++;
      if (arr.length > 1) arr.forEach(g => g.dispose());
    }
    this.byKey.clear();
    return meshes;
  }
}

/* ═══════════════════════ ④ 几何辅助：世界 UV 的屋面 / 坡屋顶 ═══════════════════════ */
function deckGeo(w, d, tw, th) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tw, pos.getZ(i) / th);
  return g;
}

/* v4.29：供 cityplan.js 等外部楼体复用同一套屋面材质与屋面几何（立面窗户贴图不再铺到屋顶） */
export function roofSurfaceMat(kind) { return roofMat(KINDS[kind] ? kind : 'asphalt'); }
export function roofDeckGeo(w, d, kind) { const k = KINDS[kind] || KINDS.asphalt; return deckGeo(w, d, k.tw, k.th); }

/* 四坡屋顶（脊沿长边），UV 按世界米数 / tile 尺寸；eave 在 y=0，脊在 y=rise */
function hipRoofGeo(w, d, rise, tw, th) {
  const pos = [], uvs = [];
  const hw = w / 2, hd = d / 2;
  const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd];
  const slope = (a, b) => Math.hypot(Math.hypot(b[0] - a[0], b[2] - a[2]), b[1] - a[1]);
  const pushTri = (p0, p1, p2, u0, u1, u2) => { pos.push(...p0, ...p1, ...p2); uvs.push(...u0, ...u1, ...u2); };
  if (w >= d) {
    const rl = Math.max(0.6, w - d * 0.92); const rx = rl / 2;
    const R1 = [-rx, rise, 0], R2 = [rx, rise, 0];
    const sF = slope(A, R2), sB = slope(C, R1), sS = slope(D, R1);
    // 南坡（z+）：D C R2 R1
    pushTri(D, C, R2, [-hw / tw, 0], [hw / tw, 0], [rx / tw, sF / th]);
    pushTri(D, R2, R1, [-hw / tw, 0], [rx / tw, sF / th], [-rx / tw, sF / th]);
    // 北坡（z-）：B A R1 R2
    pushTri(B, A, R1, [hw / tw, 0], [-hw / tw, 0], [-rx / tw, sB / th]);
    pushTri(B, R1, R2, [hw / tw, 0], [-rx / tw, sB / th], [rx / tw, sB / th]);
    // 西坡（x-）：A D R1
    pushTri(A, D, R1, [-hd / tw, 0], [hd / tw, 0], [0, sS / th]);
    // 东坡（x+）：C B R2
    pushTri(C, B, R2, [hd / tw, 0], [-hd / tw, 0], [0, sS / th]);
  } else {
    const rl = Math.max(0.6, d - w * 0.92); const rz = rl / 2;
    const R1 = [0, rise, -rz], R2 = [0, rise, rz];
    const sE = slope(B, R2), sW = slope(D, R1), sF = slope(D, R2);
    // 东坡（x+）：C B R1 R2
    pushTri(C, B, R1, [hd / tw, 0], [-hd / tw, 0], [-rz / tw, sE / th]);
    pushTri(C, R1, R2, [hd / tw, 0], [-rz / tw, sE / th], [rz / tw, sE / th]);
    // 西坡（x-）：A D R2 R1
    pushTri(A, D, R2, [-hd / tw, 0], [hd / tw, 0], [rz / tw, sW / th]);
    pushTri(A, R2, R1, [-hd / tw, 0], [rz / tw, sW / th], [-rz / tw, sW / th]);
    // 南坡（z+）：D C R2
    pushTri(D, C, R2, [-hw / tw, 0], [hw / tw, 0], [0, sF / th]);
    // 北坡（z-）：B A R1
    pushTri(B, A, R1, [hw / tw, 0], [-hw / tw, 0], [0, sF / th]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/* ═══════════════════════ ⑤ 建筑分类 ═══════════════════════ */
const RE_TECH = /航天|发射|机场|航站|机库|空军|军区|军事|兵营|军械|雷达|卫星|控制|塔台|科技|数据中心|电厂|变电站|实验|码头|船舶|指挥/;
const RE_IND = /仓库|仓储|物流|厂房|车间|工厂|港|货运|集装箱|修船|钢|石化|油|车库|加工|冶炼|堆场|货场/;
const RE_OLD = /老|旧|民|弄|巷|村|院|铺|面馆|拉面|饭馆|餐馆|菜馆|茶|药|理发|修理|汽修|杂货|五金|花店|水果|粮油|裁缝|铁匠|酒馆|烧烤|小吃|粉|饺|包子|早餐|烧饼|豆腐|米线|串|麻辣|卤|干货|农资|建材|木材|磨坊|烧窑|土地庙|仓房/;
const RE_MODERN = /大厦|酒店|银行|医院|公寓|中心|影城|商场|超市|电玩|网咖|健身|商城|市场|广场|学校|图书馆|车站|地铁|游戏|办公|公司|局|所|馆/;

function classify(b) {
  const n = b.name || '';
  const key = n + '@' + Math.round(b.x0) + ',' + Math.round(b.z0);
  // v4.8：屋顶贴图多样化 —— 14 套屋面按「楼栋类型 + 楼名/坐标哈希」确定性分配，同一街区也不会千篇一律
  const pick = (arr, salt) => arr[Math.floor(_r(key, salt) * arr.length) % arr.length];
  if (RE_TECH.test(n)) return { kind: pick(['tech', 'tech', 'copper', 'deck', 'membrane'], 3), cat: 'tech', key };
  if (RE_IND.test(n)) return { kind: pick(['rust', 'copper', 'metal', 'gravel', 'slate'], 1), cat: 'ind', key };
  // 外城（远离市中心）多按粗粝工业/民居风处理
  const far = Math.abs((b.x0 + b.x1) / 2) > 165 || Math.abs((b.z0 + b.z1) / 2) > 165;
  if (far) {
    if (b.rough && (b.h <= 11.5) && RE_OLD.test(n)) return { kind: pick(['tile', 'slate', 'terracotta'], 6), cat: 'old', key, far };
    return { kind: pick(['metal', 'copper', 'paver', 'rust', 'asphalt', 'gravel', 'slate', 'terracotta', 'deck', 'checker', 'membrane'], 2), cat: 'ind', key, far };
  }
  if (RE_OLD.test(n) && !RE_MODERN.test(n)) return { kind: pick(['tile', 'slate', 'terracotta', 'tile', 'deck'], 7), cat: 'old', key };
  if (b.rough && b.h <= 9.5 && RE_OLD.test(n)) return { kind: pick(['tile', 'slate', 'terracotta'], 8), cat: 'old', key };
  if (RE_MODERN.test(n) && b.h >= 13) {
    const k = pick(['green', 'membrane', 'paver', 'checker', 'deck', 'green'], 3);
    return { kind: k, cat: 'modern', key };
  }
  if (b.h <= 9 && b.rough) return { kind: pick(['tile', 'paver', 'slate', 'terracotta', 'deck'], 4), cat: 'old', key };
  const k = pick(['asphalt', 'paver', 'green', 'metal', 'tech', 'gravel', 'membrane', 'slate', 'checker', 'copper', 'terracotta', 'deck', 'asphalt', 'gravel', 'membrane'], 5);
  const cat = k === 'green' || k === 'membrane' || k === 'deck' || k === 'checker' || k === 'paver' ? 'modern' : k === 'metal' || k === 'copper' || k === 'gravel' ? 'ind' : k === 'tech' ? 'tech' : 'std';
  return { kind: k, cat, key };
}

/* v4.8：坡屋顶选瓦种（红陶筒瓦 / 青石板 / 传统瓦） */
function hipKindOf(key) { return ['tile', 'terracotta', 'slate', 'terracotta', 'tile', 'slate'][_h(key + 'hipk') % 6]; }

/* 是否适合做坡屋顶：低层、无既有屋顶设备、平面接近方形/小矩形（老式民居/店铺/外城矮楼） */
function wantHipRoof(b, cls) {
  if (b.hasRoofDress) return false;
  if (b.h > 11.6 || b.h < 3.2) return false;
  const w = b.x1 - b.x0, d = b.z1 - b.z0;
  if (Math.min(w, d) < 4.6 || Math.min(w, d) > 14 || Math.max(w, d) > 21) return false;
  const aspect = Math.max(w, d) / Math.min(w, d);
  if (aspect > 2.25) return false;
  if (cls.cat === 'old') return _r(cls.key, 'hip') < 0.92;
  if (cls.far && cls.cat !== 'tech' && cls.cat !== 'ind' && b.h <= 9.5) return _r(cls.key, 'hip') < 0.7;
  // 低层普通楼也有几率做坡顶（更像真实房屋）
  if (b.h <= 8.5 && (cls.kind === 'paver' || cls.kind === 'asphalt') && _r(cls.key, 'hip') < 0.35) return true;
  return false;
}

/* ═══════════════════════ ⑥ 主函数 ═══════════════════════ */
export function buildQualityRoofs(m) {
  const g = m.group;
  const batch = new Batch();
  // 通用材质
  const M = {
    cap: colMat('r_cap', 0xbcc2ca, 0.7, 0.14),
    wall: colMat('r_wall', 0x9aa1aa, 0.9, 0.03),
    trim: colMat('r_trim', 0x8b95a0, 0.42, 0.72),
    dark: colMat('r_dark', 0x262b32, 0.58, 0.5),
    steel: colMat('r_steel', 0x8d97a3, 0.42, 0.72),
    ac: colMat('r_ac', 0xc4c9cf, 0.55, 0.35),
    rust: colMat('r_rust', 0x8a5c3c, 0.86, 0.28),
    copper: colMat('r_copper', 0xb87333, 0.4, 0.75),
    wood: colMat('r_wood', 0x6f5136, 0.88, 0.04),
    ridge: colMat('r_ridge', 0x5c4033, 0.86, 0.05),
    brick: colMat('r_brick', 0x86564a, 0.92, 0.03),
    green: colMat('r_green', 0x3f6b3a, 0.95, 0.0),
    soil: colMat('r_soil', 0x4c3a2a, 0.98, 0.0),
    heli: colMat('r_heli', 0x24382c, 0.86, 0.08),
    yellow: colMat('r_yellow', 0xe0b040, 0.65, 0.1),
    glass: stdMat('r_glass', () => new THREE.MeshStandardMaterial({ color: 0x86dcff, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.42, emissive: 0x1b4a63, emissiveIntensity: 0.55 })),
    solar: stdMat('r_solar', () => new THREE.MeshStandardMaterial({ color: 0x112544, roughness: 0.2, metalness: 0.6, emissive: 0x0d2a55, emissiveIntensity: 0.4 })),
    white: basicMat('r_white', 0xf2f6ff),
    red: basicMat('r_red', 0xff3d5a),
    lamp: basicMat('r_lamp', 0xffe9b0),
    ceramic: colMat('r_ceramic', 0xe8e2d4, 0.5, 0.04),
    beacon: basicMat('r_beacon', 0xff2a3d),
  };
  const NEON_COLORS = ['#3ee6ff', '#ff5ad5', '#ffb648', '#7dffb0', '#b86bff'];

  let bCount = 0, propCount = 0, hipCount = 0, rodCount = 0;
  const kindStats = {};
  const occ0 = (m._roofOcc || []).slice();

  function pickColor(config) { return neonMat(config.color || NEON_COLORS[0]); }

  for (const b of m.buildings) {
    const { x0, z0, x1, z1, h } = b;
    const w = x1 - x0, d = z1 - z0;
    if (w < 4.2 || d < 4.2 || b.collapsed) continue;
    const cx = x0 + w / 2, cz = z0 + d / 2;
    const cls = classify(b);
    const key = cls.key;
    kindStats[cls.kind] = (kindStats[cls.kind] || 0) + 1;
    bCount++;
    const rnd = rngOf(_h(key) || 1);
    const accent = b.accent || NEON_COLORS[_h(key) % NEON_COLORS.length];
    const neon = neonMat(accent);

    /* ───── 坡屋顶路线（老式 / 外城矮楼）───── */
    if (wantHipRoof(b, cls)) {
      addHipRoof(batch, M, neon, b, { x0, z0, x1, z1, w, d, cx, cz, h, key, rnd, cls, hipKind: hipKindOf(key) });
      hipCount++; propCount += 3;
      continue;
    }

    /* ───── 平屋顶路线 ───── */
    (m._flatRoofs = m._flatRoofs || []).push({ x0, z0, x1, z1, h, name: b.name || '', key, kind: cls.kind });   // v4.8：供屋顶可达系统（楼梯 / 电梯 / 防空炮）选址
    const top = h + 0.03;
    // ① 高质量屋面（世界米 UV，按材质合批）
    {
      const k = KINDS[cls.kind];
      const geo = deckGeo(w, d, k.tw, k.th);   // v4.29：铺满整块楼顶（旧版缩 0.22 会在屋面四周露出一圈立面窗户贴图）
      batch.geo('roof:' + cls.kind, roofMat(cls.kind), geo, cx, top, cz);
    }
    // ② 周边收边：金属压条 + 内天沟
    batch.box('r_trim', M.trim, w - 0.1, 0.06, 0.1, cx, h + 0.09, z1 - 0.2);
    batch.box('r_trim', M.trim, w - 0.1, 0.06, 0.1, cx, h + 0.09, z0 + 0.2);
    batch.box('r_trim', M.trim, 0.1, 0.06, d - 0.1, x0 + 0.2, h + 0.09, cz);
    batch.box('r_trim', M.trim, 0.1, 0.06, d - 0.1, x1 - 0.2, h + 0.09, cz);

    // ③ 女儿墙 / 压顶 / 霓虹
    if (b.hasRoofDress) {
      // 已有女儿墙（_roofDressing）：加宽压顶石 + 金属滴水边 + （高楼的）霓虹灯带
      const cop = (sx, sz, px, pz) => {
        batch.box('r_cap', M.cap, sx, 0.1, sz, px, h + 1.0, pz);
        batch.box('r_trim', M.trim, sx + 0.06, 0.035, sz + 0.06, px, h + 0.935, pz);
      };
      cop(w + 0.24, 0.46, cx, z1 - 0.14); cop(w + 0.24, 0.46, cx, z0 + 0.14);
      cop(0.46, d + 0.24, x0 + 0.14, cz); cop(0.46, d + 0.24, x1 - 0.14, cz);
      if (h >= 9 || b.cornice) {
        const yy = h + 0.84;
        batch.box('n:' + accent, neon, w - 0.4, 0.045, 0.05, cx, yy, z1 + 0.035);
        batch.box('n:' + accent, neon, w - 0.4, 0.045, 0.05, cx, yy, z0 - 0.035);
        batch.box('n:' + accent, neon, 0.05, 0.045, d - 0.4, x0 - 0.035, yy, cz);
        batch.box('n:' + accent, neon, 0.05, 0.045, d - 0.4, x1 + 0.035, yy, cz);
      }
    } else {
      // 新建女儿墙（0.9m 高 · 0.26 厚）+ 碰撞 + 压顶 + 霓虹
      const PH = 0.9, PT = 0.26, yy = h + PH / 2;
      const seg = (ax0, az0, ax1, az1) => {
        batch.box('r_wall', M.wall, ax1 - ax0, PH, az1 - az0, (ax0 + ax1) / 2, yy, (az0 + az1) / 2);
        batch.box('r_cap', M.cap, (ax1 - ax0) + (ax1 - ax0 < 1 ? 0.2 : 0), 0.1, (az1 - az0) + (az1 - az0 < 1 ? 0.2 : 0), (ax0 + ax1) / 2, h + PH + 0.05, (az0 + az1) / 2);
        m.addBox(ax0, h, az0, ax1, h + PH, az1, 'concrete');
      };
      seg(x0, z1 - PT, x1, z1); seg(x0, z0, x1, z0 + PT);
      seg(x0, z0 + PT, x0 + PT, z1 - PT); seg(x1 - PT, z0 + PT, x1, z1 - PT);
      const gy = h + PH + 0.05;
      batch.box('r_trim', M.trim, w + 0.1, 0.035, 0.1, cx, gy + 0.045, z1 - 0.13);
      batch.box('r_trim', M.trim, w + 0.1, 0.035, 0.1, cx, gy + 0.045, z0 + 0.13);
      batch.box('r_trim', M.trim, 0.1, 0.035, d + 0.1, x0 + 0.13, gy + 0.045, cz);
      batch.box('r_trim', M.trim, 0.1, 0.035, d + 0.1, x1 - 0.13, gy + 0.045, cz);
      if (h >= 8.5) {
        const ny = h + PH - 0.14;
        batch.box('n:' + accent, neon, w - 0.5, 0.045, 0.05, cx, ny, z1 + 0.035);
        batch.box('n:' + accent, neon, w - 0.5, 0.045, 0.05, cx, ny, z0 - 0.035);
        batch.box('n:' + accent, neon, 0.05, 0.045, d - 0.5, x0 - 0.035, ny, cz);
        batch.box('n:' + accent, neon, 0.05, 0.045, d - 0.5, x1 + 0.035, ny, cz);
      }
    }
    // 女儿墙内侧排水天沟 + 雨水斗
    batch.box('r_dark', M.dark, w - 0.55, 0.07, 0.1, cx, h + 0.1, z1 - 0.36);
    batch.box('r_dark', M.dark, w - 0.55, 0.07, 0.1, cx, h + 0.1, z0 + 0.36);
    batch.box('r_dark', M.dark, 0.1, 0.07, d - 0.55, x0 + 0.36, h + 0.1, cz);
    batch.box('r_dark', M.dark, 0.1, 0.07, d - 0.55, x1 - 0.36, h + 0.1, cz);

    // ④ 落水管（沿外墙垂到地面）+ 顶部雨水斗
    {
      const nSp = w >= 13 && d >= 13 ? 4 : 2;
      const cornerList = nSp === 4 ? [[x0 - 0.11, z0 - 0.11], [x1 + 0.11, z0 - 0.11], [x0 - 0.11, z1 + 0.11], [x1 + 0.11, z1 + 0.11]]
        : (_r(key, 'sp') > 0.5 ? [[x0 - 0.11, z0 - 0.11], [x1 + 0.11, z1 + 0.11]] : [[x1 + 0.11, z0 - 0.11], [x0 - 0.11, z1 + 0.11]]);
      for (const [px, pz] of cornerList) {
        batch.cyl('r_steel', M.steel, 0.075, 0.075, h + 0.55, 8, px, (h + 0.55) / 2 + 0.05, pz);
        batch.box('r_dark', M.dark, 0.2, 0.22, 0.2, px, h + 0.68, pz);
        // 管卡
        for (let yy = 2.2; yy < h - 1; yy += 5.2) batch.box('r_dark', M.dark, 0.24, 0.07, 0.24, px, yy, pz);
      }
    }

    // 设备占位（继承既有 + 新放置）
    const occ = occ0.slice();
    const margin = 0.75;
    const place = (rad, tries = 26, bounds) => {
      const bx0 = bounds ? bounds[0] : x0 + margin + rad, bz0 = bounds ? bounds[1] : z0 + margin + rad;
      const bx1 = bounds ? bounds[2] : x1 - margin - rad, bz1 = bounds ? bounds[3] : z1 - margin - rad;
      if (bx1 < bx0 || bz1 < bz0) return null;
      for (let t = 0; t < tries; t++) {
        let px, pz;
        if (t < 8) {
          // 先试角落 / 边角，更接近真实布置
          const sx = (t & 1) ? bx1 : bx0, sz = (t & 2) ? bz1 : bz0;
          px = sx + ((t & 4) ? 0.55 : 0); pz = sz + ((t & 8) ? 0.55 : 0);
          px = Math.min(bx1, Math.max(bx0, px)); pz = Math.min(bz1, Math.max(bz0, pz));
        } else {
          px = bx0 + rnd() * (bx1 - bx0); pz = bz0 + rnd() * (bz1 - bz0);
        }
        let ok = true;
        for (const o of occ) { const dx = px - o.x, dz = pz - o.z; const rr = rad + o.r + 0.22; if (dx * dx + dz * dz < rr * rr) { ok = false; break; } }
        if (ok) { occ.push({ x: px, z: pz, r: rad }); return [px, pz]; }
      }
      return null;
    };

    const area = w * d;
    const isModern = cls.cat === 'modern' || cls.cat === 'std';
    const isInd = cls.cat === 'ind';
    const isTech = cls.cat === 'tech';
    const isHigh = h >= 15;

    // ⑤ 空调机组（HVAC）—— 1~3 台
    {
      let nAc = area >= 130 ? 3 : area >= 60 ? 2 : 1;
      if (w < 5.5 || d < 5.5) nAc = 0;
      for (let i = 0; i < nAc; i++) {
        const p = place(1.15);
        if (!p) break;
        addHVAC(batch, M, p[0], h, p[1], (i % 2) * Math.PI / 2);
        m.addBox(p[0] - 0.82, h, p[1] - 0.62, p[0] + 0.82, h + 1.08, p[1] + 0.62, 'metal');
        propCount++;
      }
    }

    // ⑥ 屋顶楼梯间 / 设备房
    if (isModern || isInd || isTech) {
      if (w >= 8.2 && d >= 7.4 && rnd() > 0.22) {
        const p = place(1.85);
        if (p) {
          addStairBulkhead(batch, M, neon, p[0], h, p[1], rnd);
          m.addBox(p[0] - 1.22, h, p[1] - 1.12, p[0] + 1.22, h + 2.45, p[1] + 1.12, 'concrete');
          propCount++;
        }
      }
    }

    // ⑦ 水箱 / 冷却塔
    if (area >= 48) {
      if (isInd && area >= 95 && rnd() > 0.32) {
        const p = place(1.35);
        if (p) { addCoolingTower(batch, M, p[0], h, p[1]); m.addBox(p[0] - 1.0, h, p[1] - 1.0, p[0] + 1.0, h + 2.05, p[1] + 1.0, 'metal'); propCount++; }
      } else if (rnd() > 0.42) {
        const p = place(1.3);
        if (p) {
          if (isInd || rnd() > 0.55) { addWaterTankCyl(batch, M, p[0], h, p[1]); }
          else { addWaterTankBox(batch, M, p[0], h, p[1]); }
          m.addBox(p[0] - 1.0, h, p[1] - 1.0, p[0] + 1.0, h + 2.35, p[1] + 1.0, 'metal');
          propCount++;
        }
      }
    }

    // ⑧ 风管 / 排风帽 / 涡轮通风器
    if (w >= 8 && rnd() > 0.3) {
      const p = place(1.5);
      if (p) { addDuctRun(batch, M, p[0], h, p[1], Math.min(w - 3.4, 3.4), rnd() > 0.5 ? 0 : Math.PI / 2); propCount++; }
    }
    const ventN = area >= 110 ? 3 : area >= 55 ? 2 : 1;
    for (let i = 0; i < ventN; i++) {
      const p = place(0.38);
      if (!p) break;
      if (rnd() > 0.45) addVentStack(batch, M, p[0], h, p[1]);
      else addTurbineVent(batch, M, p[0], h, p[1]);
      propCount++;
    }

    // ⑨ 采光天窗 / 太阳能板
    if (area >= 70 && rnd() > 0.5) {
      const p = place(1.6);
      if (p) { addSkylight(batch, M, p[0], h, p[1], 2.0 + rnd() * 1.4, 1.6 + rnd() * 1.0, rnd() > 0.5); m.addBox(p[0] - 1.2, h, p[1] - 1.0, p[0] + 1.2, h + 0.5, p[1] + 1.0, 'metal'); propCount++; }
    }
    if (area >= 95 && rnd() > 0.42) {
      const p = place(2.2);
      if (p) { addSolarRow(batch, M, p[0], h, p[1], 2 + (rnd() > 0.5 ? 1 : 0), rnd() > 0.5); propCount++; }
    }

    // ⑩ 屋顶绿化花池（green 屋面 / 部分现代楼）
    if ((cls.kind === 'green' || (isModern && area >= 100)) && rnd() > 0.35) {
      const p = place(1.7);
      if (p) { addGreenBed(batch, M, p[0], h, p[1], 2.4 + rnd() * 1.2, 1.4 + rnd() * 0.8, rnd); propCount++; }
    }

    // ⑪ 广告牌（用楼名，朝外）
    if (h >= 12 && w >= 10 && !isInd && area >= 90 && rnd() > 0.56) {
      const side = rnd() > 0.5 ? 1 : -1;
      const bz = side > 0 ? z1 - 0.95 : z0 + 0.95;
      if (place(1.2, 10, [x0 + 2.6, bz - 0.5, x1 - 2.6, bz + 0.5])) {
        addBillboard(m, batch, M, b, cx, bz, h, Math.min(w * 0.62, 7.6), side, accent);
        propCount++;
      }
    }

    // ⑫ 直升机坪 / 卫星天线 / 天线桅杆
    if (h >= 26 && w >= 13 && d >= 13) {
      addHelipad(batch, M, cx, h, cz, 3.2);
      propCount++;
    } else {
      if (h >= 16 && rnd() > 0.4) {
        const p = place(0.9);
        if (p) { addSatDish(batch, M, p[0], h, p[1], 0.7 + rnd() * 0.3); propCount++; }
      }
      if (h >= 13 && !b.hasRoofDress && rnd() > 0.45) {
        const p = place(0.5);
        if (p) { addAntennaMast(batch, M, p[0], h, p[1], 3.2 + rnd() * 2.2); propCount++; }
      }
    }

    // ⑭ v4.8：避雷针 —— 中高层楼顶必装（≥15m），11~15m 约一半概率装；记录到 m.lightningRods 供屋顶系统使用
    if (h >= 11 && (h >= 15 || rnd() > 0.5)) {
      const p = place(0.8);
      if (p && p[0] > x0 + 1.2 && p[0] < x1 - 1.2 && p[1] > z0 + 1.2 && p[1] < z1 - 1.2) {
        const hh = 4.2 + Math.min(3.6, h * 0.16);
        addLightningRod(batch, M, p[0], h, p[1], hh, rnd() * 6.28);
        m.addBox(p[0] - 0.34, h, p[1] - 0.34, p[0] + 0.34, h + 0.42, p[1] + 0.34, 'metal');
        (m.lightningRods = m.lightningRods || []).push({ x: p[0], y: h, z: p[1], h: hh, name: b.name || '' });
        propCount++; rodCount++;
      }
    }

    // ⑬ 科技楼顶警示条 / 工业楼顶管道小件
    if (isTech) {
      // 警示黄黑边条沿西侧
      for (let i = 0; i < Math.floor((d - 2) / 1.4); i++) {
        batch.box('r_yellow', M.yellow, 0.22, 0.02, 0.62, x0 + 0.78, top + 0.012, z0 + 1.5 + i * 1.35);
      }
    }
  }

  /* ───── 机库 / 装饰体块楼（districts.js block()）—— 彩钢瓦屋面 + 立体屋脊 + 采光带 ───── */
  let blockCount = 0;
  for (const rb of (m._blockRoofs || [])) {
    const { x0, z0, x1, z1, h } = rb;
    const w = x1 - x0, d = z1 - z0;
    if (w < 3 || d < 3) continue;
    blockCount++;
    const bx = x0 + w / 2, bz = z0 + d / 2;
    const k = KINDS.metal;
    batch.geo('roof:metal', roofMat('metal'), deckGeo(w, d, k.tw, k.th), bx, h + 0.03, bz);
    // 咬合缝立棱（沿长边）
    const alongX = w >= d;
    const seams = Math.max(2, Math.round((alongX ? w : d) / 2.6));
    for (let i = 1; i < seams; i++) {
      if (alongX) batch.box('r_steel', M.steel, 0.12, 0.09, d - 0.5, x0 + (w * i) / seams, h + 0.1, bz);
      else batch.box('r_steel', M.steel, w - 0.5, 0.09, 0.12, bx, h + 0.1, z0 + (d * i) / seams);
    }
    // 屋脊通风带
    if (alongX) batch.box('r_steel', M.steel, w - 1.0, 0.26, 0.5, bx, h + 0.2, bz);
    else batch.box('r_steel', M.steel, 0.5, 0.26, d - 1.0, bx, h + 0.2, bz);
    // 周边压顶 + 天沟 + 檐口
    batch.box('r_cap', M.cap, w + 0.12, 0.12, 0.34, bx, h + 0.08, z1 - 0.12);
    batch.box('r_cap', M.cap, w + 0.12, 0.12, 0.34, bx, h + 0.08, z0 + 0.12);
    batch.box('r_cap', M.cap, 0.34, 0.12, d + 0.12, x0 + 0.12, h + 0.08, bz);
    batch.box('r_cap', M.cap, 0.34, 0.12, d + 0.12, x1 - 0.12, h + 0.08, bz);
    batch.box('r_dark', M.dark, w - 0.7, 0.06, 0.1, bx, h + 0.09, z1 - 0.36);
    batch.box('r_dark', M.dark, w - 0.7, 0.06, 0.1, bx, h + 0.09, z0 + 0.36);
    // 采光带（两列）
    const nSk = Math.max(1, Math.round((alongX ? w : d) / 9));
    for (let i = 0; i < nSk; i++) {
      const t = (i + 0.5) / nSk;
      if (alongX) {
        batch.box('r_glass', M.glass, 1.0, 0.08, Math.min(4.4, d * 0.36), x0 + w * t, h + 0.12, bz + d * 0.22);
        batch.box('r_glass', M.glass, 1.0, 0.08, Math.min(4.4, d * 0.36), x0 + w * t, h + 0.12, bz - d * 0.22);
      } else {
        batch.box('r_glass', M.glass, Math.min(4.4, w * 0.36), 0.08, 1.0, bx + w * 0.22, h + 0.12, z0 + d * t);
        batch.box('r_glass', M.glass, Math.min(4.4, w * 0.36), 0.08, 1.0, bx - w * 0.22, h + 0.12, z0 + d * t);
      }
    }
    // 涡轮通风器 + 排风帽
    const nv = Math.max(2, Math.round((alongX ? w : d) / 11));
    for (let i = 0; i < nv; i++) {
      const t = (i + 0.5) / nv;
      const px = alongX ? x0 + w * t : bx + w * 0.3, pz = alongX ? bz - d * 0.3 : z0 + d * t;
      addTurbineVent(batch, M, px, h, pz);
      const px2 = alongX ? x0 + w * t : bx - w * 0.3, pz2 = alongX ? bz + d * 0.3 : z0 + d * t;
      addVentStack(batch, M, px2, h, pz2);
    }
    propCount += 2 + nv * 2;
  }

  const meshCount = batch.flush(g);
  const accStats = buildRoofAccess(m);   // v4.8：屋顶可达（外挂楼梯 / 观光电梯）+ 屋顶防空炮
  const ret = { buildings: bCount + blockCount, props: propCount, hipRoofs: hipCount, blockRoofs: blockCount, meshes: meshCount, kinds: kindStats, lightningRods: rodCount, roofAccess: accStats };
  m._roofStats = ret;   // v4.8：供调试 / 测试读取
  return ret;
}

/* 供 districts.js block() 调用：登记机库 / 装饰体块楼，由 buildQualityRoofs 统一出屋顶 */
export function dressBlockRoof(m, o) {
  if (!m._blockRoofs) m._blockRoofs = [];
  m._blockRoofs.push({ x0: o.x0, z0: o.z0, x1: o.x1, z1: o.z1, h: o.h, name: o.name || '', accent: o.accent || null });
}

/* ═══════════════════════ ⑦ 屋顶部件构建（世界坐标 · 合批） ═══════════════════════ */
function addHVAC(B, M, x, y, z, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  // 旋转版：宽度 1.45 沿 x（rot=0）或沿 z（rot=PI/2）
  const place = rot === 0
    ? (w, hh, dd, mat, ox, oy, oz, key, rx = 0, ry = 0, rz = 0) => B.box(key, mat, w, hh, dd, x + ox, y + oy, z + oz, rx, ry, rz)
    : (w, hh, dd, mat, ox, oy, oz, key, rx = 0, ry = 0, rz = 0) => B.box(key, mat, dd, hh, w, x + oz, y + oy, z + ox, rx, ry, rz);
  // 基座
  place(1.72, 0.13, 1.32, M.cap, 0, 0.065, 0, 'r_cap');
  // 机箱
  place(1.45, 0.84, 1.05, M.ac, 0, 0.55, 0, 'r_ac');
  // 机箱顶部边框 + 风扇
  place(1.5, 0.08, 1.1, M.dark, 0, 0.98, 0, 'r_dark');
  B.cyl('r_dark', M.dark, 0.45, 0.45, 0.05, 18, x, y + 1.0, z);
  B.cyl('r_steel', M.steel, 0.47, 0.47, 0.03, 18, x, y + 1.035, z);
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3 + 0.35;
    B.box('r_steel', M.steel, 0.8, 0.025, 0.15, x + Math.cos(a) * 0.02, y + 1.045, z + Math.sin(a) * 0.02, 0, a, 0);
  }
  B.cyl('r_steel', M.steel, 0.08, 0.08, 0.06, 10, x, y + 1.05, z);
  B.tor('r_steel', M.steel, 0.47, 0.022, 5, 18, x, y + 1.055, z, Math.PI / 2, 0, 0);
  // 侧面百叶格栅（沿机箱四侧画横条）
  for (let k = 0; k < 5; k++) {
    B.box('r_dark', M.dark, 0.86, 0.045, 0.03, x, y + 0.26 + k * 0.105, z + 0.535, 0, 0, 0);
    B.box('r_dark', M.dark, 0.86, 0.045, 0.03, x, y + 0.26 + k * 0.105, z - 0.535, 0, 0, 0);
  }
  if (rot === 0) {
    for (let k = 0; k < 4; k++) B.box('r_dark', M.dark, 0.03, 0.05, 0.6, x - 0.73, y + 0.32 + k * 0.11, z, 0, 0, 0);
  } else {
    for (let k = 0; k < 4; k++) B.box('r_dark', M.dark, 0.6, 0.05, 0.03, x, y + 0.32 + k * 0.11, z - 0.73, 0, 0, 0);
  }
  // 底座减震弹簧
  for (const sx of [-0.58, 0.58]) for (const sz of [-0.4, 0.4]) {
    if (rot === 0) B.box('r_dark', M.dark, 0.12, 0.14, 0.12, x + sx, y + 0.13, z + sz);
    else B.box('r_dark', M.dark, 0.12, 0.14, 0.12, x + sz, y + 0.13, z + sx);
  }
  // 控制盒 + 铜管 + 阀门
  B.box('r_dark', M.dark, 0.16, 0.32, 0.08, x + (rot === 0 ? 0.82 : 0), y + 0.55, z + (rot === 0 ? 0.2 : 0.82));
  B.cyl('r_copper', M.copper, 0.035, 0.035, 0.85, 6, x + (rot === 0 ? 0.88 : 0.32), y + 0.4, z + (rot === 0 ? -0.25 : 0.88));
  B.cyl('r_copper', M.copper, 0.035, 0.035, 0.85, 6, x + (rot === 0 ? -0.88 : -0.32), y + 0.4, z + (rot === 0 ? 0.25 : -0.88));
  B.cyl('r_copper', M.copper, 0.06, 0.06, 0.14, 8, x + (rot === 0 ? 0.88 : 0.32), y + 0.62, z + (rot === 0 ? -0.25 : 0.88));
}

function addStairBulkhead(B, M, neon, x, y, z, rnd) {
  const wallC = colMat('r_bh', 0xa9a59b, 0.92, 0.03);
  B.box('r_bh', wallC, 2.3, 2.2, 2.1, x, y + 1.1, z);
  // 屋顶板 + 压顶
  B.box('r_dark', M.dark, 2.56, 0.14, 2.36, x, y + 2.28, z);
  B.box('r_trim', M.trim, 2.62, 0.06, 2.42, x, y + 2.38, z);
  // 门（朝南）
  B.box('r_dark', M.dark, 0.95, 1.88, 0.1, x, y + 0.96, z + 1.05);
  B.box('r_steel', M.steel, 0.82, 1.74, 0.06, x, y + 0.94, z + 1.1);
  B.box('r_dark', M.dark, 0.08, 0.08, 0.08, x + 0.3, y + 0.95, z + 1.15);
  // 门楣灯
  B.box('r_lamp', M.lamp, 0.3, 0.1, 0.14, x, y + 2.06, z + 1.08);
  // 侧百叶
  for (let k = 0; k < 6; k++) B.box('r_dark', M.dark, 0.03, 0.06, 0.8, x - 1.16, y + 1.0 + k * 0.13, z - 0.25);
  // 外墙落水管 & 通风帽
  B.cyl('r_steel', M.steel, 0.06, 0.06, 2.1, 8, x + 1.18, y + 1.05, z - 0.95);
  B.cyl('r_dark', M.dark, 0.12, 0.12, 0.22, 10, x - 0.7, y + 2.46, z - 0.6);
  B.cone('r_dark', M.dark, 0.2, 0.14, 10, x - 0.7, y + 2.63, z - 0.6);
  // 小台阶
  B.box('r_cap', M.cap, 1.2, 0.16, 0.4, x, y + 0.08, z + 1.3);
}

function addWaterTankCyl(B, M, x, y, z) {
  // 4 腿支架 + 圆罐 + 锥顶 + 箍带 + 爬梯 + 出水管
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.55, 0.55]) {
    B.box('r_dark', M.dark, 0.12, 0.55, 0.12, x + sx, y + 0.275, z + sz);
    B.box('r_steel', M.steel, 0.22, 0.06, 0.22, x + sx * 1.15, y + 0.03, z + sz * 1.15);
  }
  B.box('r_dark', M.dark, 1.24, 0.08, 0.14, x, y + 0.45, z);
  B.box('r_dark', M.dark, 0.14, 0.08, 1.24, x, y + 0.45, z);
  B.cyl('r_steel', M.steel, 0.82, 0.82, 1.45, 20, x, y + 1.3, z);
  for (const yy of [0.9, 1.45, 1.8]) B.tor('r_dark', M.dark, 0.84, 0.045, 5, 20, x, y + yy, z, Math.PI / 2, 0, 0);
  B.cone('r_dark', M.dark, 0.92, 0.42, 20, x, y + 2.235, z);
  B.sph('r_steel', M.steel, 0.1, x, y + 2.45, z, 8, 6);
  // 爬梯
  for (const sz of [-0.14, 0.14]) B.cyl('r_steel', M.steel, 0.025, 0.025, 1.8, 6, x + 0.86, y + 1.4, z + sz);
  for (let k = 0; k < 6; k++) B.box('r_steel', M.steel, 0.04, 0.035, 0.3, x + 0.86, y + 0.75 + k * 0.25, z);
  // 出水管
  B.cyl('r_steel', M.steel, 0.05, 0.05, 0.55, 8, x - 0.5, y + 0.25, z - 0.5, 0, 0, 0);
  B.box('r_dark', M.dark, 0.16, 0.1, 0.16, x - 0.5, y + 0.05, z - 0.5);
}

function addWaterTankBox(B, M, x, y, z) {
  B.box('r_dark', M.dark, 1.9, 0.16, 1.66, x, y + 0.08, z);
  B.box('r_steel', M.steel, 1.76, 1.5, 1.52, x, y + 0.91, z);
  // 板块拼缝压条
  for (const sx of [-0.44, 0.44]) {
    B.box('r_dark', M.dark, 0.05, 1.52, 0.03, x + sx, y + 0.91, z + 0.77);
    B.box('r_dark', M.dark, 0.05, 1.52, 0.03, x + sx, y + 0.91, z - 0.77);
    B.box('r_dark', M.dark, 0.03, 1.52, 0.05, x + 0.89, y + 0.91, z + sx);
    B.box('r_dark', M.dark, 0.03, 1.52, 0.05, x - 0.89, y + 0.91, z + sx);
  }
  B.box('r_dark', M.dark, 1.9, 0.08, 1.66, x, y + 1.7, z);
  B.box('r_dark', M.dark, 0.55, 0.14, 0.55, x + 0.3, y + 1.8, z - 0.3);
  // 护栏
  for (const sx of [-1, 1]) { B.box('r_steel', M.steel, 0.04, 0.5, 0.04, x + sx * 0.78, y + 2.0, z + 0.6); B.box('r_steel', M.steel, 0.04, 0.5, 0.04, x + sx * 0.78, y + 2.0, z - 0.6); }
  B.box('r_steel', M.steel, 1.6, 0.04, 0.04, x, y + 2.24, z + 0.6);
  B.box('r_steel', M.steel, 1.6, 0.04, 0.04, x, y + 2.24, z - 0.6);
  // 爬梯
  for (const sx of [-0.12, 0.12]) B.cyl('r_steel', M.steel, 0.022, 0.022, 1.6, 6, x + sx, y + 0.9, z + 0.8);
  for (let k = 0; k < 5; k++) B.box('r_steel', M.steel, 0.26, 0.03, 0.035, x, y + 0.35 + k * 0.28, z + 0.8);
}

function addCoolingTower(B, M, x, y, z) {
  // 基座 + 环梁 + 塔体（下宽上窄）+ 进风百叶 + 顶部风机 + 检修梯
  B.box('r_cap', M.cap, 1.9, 0.18, 1.9, x, y + 0.09, z);
  B.cyl('r_steel', M.steel, 0.82, 0.98, 1.35, 20, x, y + 0.85, z);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    B.box('r_dark', M.dark, 0.1, 1.0, 0.04, x + Math.cos(a) * 0.9, y + 0.78, z + Math.sin(a) * 0.9, 0, -a, 0);
  }
  B.cyl('r_dark', M.dark, 0.74, 0.82, 0.12, 18, x, y + 1.58, z);
  B.cyl('r_dark', M.dark, 0.62, 0.62, 0.1, 18, x, y + 1.68, z);
  B.cyl('r_steel', M.steel, 0.56, 0.56, 0.04, 18, x, y + 1.76, z);
  // 叶片
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.3;
    B.box('r_steel', M.steel, 0.52, 0.03, 0.16, x + Math.cos(a) * 0.28, y + 1.79, z + Math.sin(a) * 0.28, 0, a, 0);
  }
  B.cyl('r_dark', M.dark, 0.1, 0.1, 0.1, 8, x, y + 1.79, z);
  // 爬梯
  for (const sz of [-0.12, 0.12]) B.cyl('r_steel', M.steel, 0.022, 0.022, 1.55, 6, x + 1.0, y + 0.95, z + sz);
  for (let k = 0; k < 5; k++) B.box('r_steel', M.steel, 0.04, 0.03, 0.26, x + 1.0, y + 0.35 + k * 0.28, z);
  // 连接管
  B.cyl('r_steel', M.steel, 0.09, 0.09, 0.75, 8, x - 0.95, y + 0.32, z, 0, 0, Math.PI / 2);
}

function addDuctRun(B, M, x, y, z, len, rot = 0) {
  const along = rot === 0;
  const LW = along ? len : 0.38, LD = along ? 0.38 : len;
  B.box('r_cap', M.cap, (along ? len : 0.5), 0.14, (along ? 0.5 : len), x, y + 0.07, z);
  B.box('r_ac', M.ac, LW, 0.34, LD, x, y + 0.42, z);
  const n = Math.max(1, Math.round(len / 0.85));
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + (len * i) / n;
    if (along) B.box('r_dark', M.dark, 0.07, 0.4, 0.44, x + t, y + 0.42, z);
    else B.box('r_dark', M.dark, 0.44, 0.4, 0.07, x, y + 0.42, z + t);
  }
  // 两端下弯 + 出风口
  const ends = along ? [[x - len / 2, z], [x + len / 2, z]] : [[x, z - len / 2], [x, z + len / 2]];
  for (const [ex, ez] of ends) {
    B.box('r_ac', M.ac, 0.38, 0.5, 0.38, ex, y + 0.25, ez);
    B.box('r_dark', M.dark, 0.42, 0.07, 0.42, ex, y + 0.06, ez);
  }
  // 中间出风口
  B.box('r_dark', M.dark, along ? 0.5 : 0.3, 0.06, along ? 0.3 : 0.5, x, y + 0.6, z);
}

function addVentStack(B, M, x, y, z) {
  B.cyl('r_steel', M.steel, 0.14, 0.17, 0.8, 12, x, y + 0.4, z);
  B.cyl('r_dark', M.dark, 0.24, 0.24, 0.08, 12, x, y + 0.84, z);
  B.cone('r_dark', M.dark, 0.25, 0.16, 12, x, y + 0.96, z);
  B.cyl('r_dark', M.dark, 0.21, 0.21, 0.08, 12, x, y + 0.06, z);
}

function addTurbineVent(B, M, x, y, z) {
  B.cyl('r_steel', M.steel, 0.16, 0.18, 0.45, 10, x, y + 0.225, z);
  B.sph('r_steel', M.steel, 0.28, x, y + 0.62, z, 12, 8, 0.85);
  B.tor('r_dark', M.dark, 0.28, 0.03, 5, 12, x, y + 0.62, z, Math.PI / 2, 0, 0);
  B.cyl('r_dark', M.dark, 0.2, 0.2, 0.06, 10, x, y + 0.03, z);
}

function addSkylight(B, M, x, y, z, w, d, pyramid) {
  B.box('r_cap', M.cap, w + 0.3, 0.32, d + 0.3, x, y + 0.16, z);
  if (pyramid) {
    const g = new THREE.ConeGeometry(Math.min(w, d) * 0.72, 0.9, 4);
    B.geo('r_glass', M.glass, g, x, y + 0.78, z, 0, Math.PI / 4, 0);
    B.box('r_dark', M.dark, w, 0.06, 0.08, x, y + 0.34, z);
    B.box('r_dark', M.dark, 0.08, 0.06, d, x, y + 0.34, z);
  } else {
    // 双坡玻璃天窗
    const rise = 0.55, half = d / 2;
    const slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
    B.box('r_glass', M.glass, w, 0.08, slope, x, y + 0.32 + rise / 2, z + half / 2 - 0.05, ang, 0, 0);
    B.box('r_glass', M.glass, w, 0.08, slope, x, y + 0.32 + rise / 2, z - half / 2 + 0.05, -ang, 0, 0);
    for (const sx of [-0.5, 0, 0.5]) B.box('r_trim', M.trim, 0.07, 0.09, d + 0.05, x + sx * w, y + 0.62, z);
    B.box('r_dark', M.dark, w, 0.07, 0.12, x, y + 0.36 + rise, z);
  }
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) B.box('r_trim', M.trim, 0.1, 0.4, 0.1, x + sx * w, y + 0.2, z + sz * d);
}

function addSolarRow(B, M, x, y, z, n, alongX) {
  const step = 2.05, pw = 1.85, pd = 1.1;
  for (let i = 0; i < n; i++) {
    const ox = alongX ? (i - (n - 1) / 2) * step : 0;
    const oz = alongX ? 0 : (i - (n - 1) / 2) * step;
    // 支架
    B.box('r_steel', M.steel, alongX ? 0.08 : 0.08, 0.7, 0.08, x + ox + (alongX ? -0.65 : -0.35), y + 0.35, z + oz + (alongX ? -0.35 : -0.65));
    B.box('r_steel', M.steel, 0.08, 0.7, 0.08, x + ox + (alongX ? 0.65 : 0.35), y + 0.35, z + oz + (alongX ? 0.35 : 0.65));
    B.box('r_steel', M.steel, 0.08, 0.35, 0.08, x + ox - 0.3, y + 0.18, z + oz - 0.3);
    // 面板（倾角 0.42）
    const g = new THREE.BoxGeometry(alongX ? pw : pd, 0.06, alongX ? pd : pw);
    B.geo('r_solar', M.solar, g, x + ox, y + 0.74, z + oz, alongX ? 0.42 : 0, 0, alongX ? 0 : -0.42);
    // 边框
    B.box('r_trim', M.trim, alongX ? pw : pd, 0.04, 0.05, x + ox, y + 0.72, z + oz + 0.35);
  }
  // 汇流箱 + 线管
  B.box('r_ac', M.ac, 0.36, 0.5, 0.2, x + (alongX ? (n - 1) / 2 * step + 1.0 : 0.95), y + 0.25, z + (alongX ? 0 : (n - 1) / 2 * step + 1.0));
  B.cyl('r_copper', M.copper, 0.028, 0.028, 1.2, 6, x + (alongX ? (n - 1) / 2 * step + 1.0 : 0.95), y + 0.06, z + (alongX ? -0.5 : (n - 1) / 2 * step + 1.0), alongX ? Math.PI / 2 : 0, 0, 0);
}

function addGreenBed(B, M, x, y, z, w, d, rnd) {
  // 种植池：围边 + 土 + 灌木
  B.box('r_wood', M.wood, w, 0.38, 0.12, x, y + 0.19, z + d / 2);
  B.box('r_wood', M.wood, w, 0.38, 0.12, x, y + 0.19, z - d / 2);
  B.box('r_wood', M.wood, 0.12, 0.38, d, x + w / 2, y + 0.19, z);
  B.box('r_wood', M.wood, 0.12, 0.38, d, x - w / 2, y + 0.19, z);
  B.box('r_soil', M.soil, w - 0.16, 0.3, d - 0.16, x, y + 0.17, z);
  const nS = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < nS; i++) {
    const px = x + (rnd() - 0.5) * (w - 0.6), pz = z + (rnd() - 0.5) * (d - 0.5), r = 0.16 + rnd() * 0.16;
    const gm = colMat('r_fol' + (i % 3), [0x3f7a3c, 0x4c8a44, 0x356b38][i % 3], 0.96, 0);
    B.sph('r_fol' + (i % 3), gm, r, px, y + 0.45 + r * 0.3, pz, 8, 6, 1.15);
  }
  // 小树
  B.cyl('r_wood', M.wood, 0.045, 0.06, 0.9, 6, x, y + 0.75, z);
  B.sph('r_fol0', colMat('r_fol0', 0x3f7a3c, 0.96, 0), 0.42, x, y + 1.35, z, 10, 8, 1.15);
}

function addBillboard(m, B, M, b, x, z, y, bw, side, accent) {
  const bh = 2.1;
  // 支架
  for (const s of [-0.34, 0.34]) {
    B.box('r_steel', M.steel, 0.14, 1.3, 0.14, x + bw * s, y + 0.65, z - side * 0.32);
    B.box('r_dark', M.dark, 0.4, 0.14, 0.4, x + bw * s, y + 0.07, z - side * 0.32);
  }
  B.box('r_dark', M.dark, bw, bh + 0.24, 0.16, x, y + 1.35 + bh / 2 - 0.3, z);
  B.box('r_trim', M.trim, bw + 0.16, 0.12, 0.22, x, y + 1.35 + bh - 0.28, z);
  // 检修走道
  B.box('r_steel', M.steel, bw * 0.92, 0.07, 0.42, x, y + 1.32, z - side * 0.24);
  // 射灯
  for (const s of [-0.36, 0, 0.36]) {
    B.cyl('r_dark', M.dark, 0.08, 0.1, 0.26, 8, x + bw * s, y + 1.28, z + side * 0.42, side > 0 ? -0.7 : 0.7, 0, 0);
  }
  // 广告牌面（用楼名 / 副标题）
  const text = (b.name || 'NEON CITY').slice(0, 14);
  const tex = m._signPlane(text, accent, bw - 0.34, bh - 0.24, '', false);
  tex.position.set(x, y + 1.35 + bh / 2 - 0.3, z + side * 0.1);
  tex.rotation.y = side > 0 ? 0 : Math.PI;
  m.group.add(tex);
  m.addBox(x - bw / 2, y, z - 0.28, x + bw / 2, y + 3.6, z + 0.28, 'metal');
}

function addHelipad(B, M, x, y, z, r) {
  B.cyl('r_heli', M.heli, r, r, 0.14, 32, x, y + 0.08, z);
  B.tor('r_white', M.white, r * 0.88, 0.06, 4, 40, x, y + 0.16, z, Math.PI / 2, 0, 0);
  B.tor('r_yellow', M.yellow, r * 0.62, 0.045, 4, 36, x, y + 0.16, z, Math.PI / 2, 0, 0);
  B.box('r_white', M.white, 0.28, 0.035, r * 0.78, x - r * 0.2, y + 0.16, z);
  B.box('r_white', M.white, 0.28, 0.035, r * 0.78, x + r * 0.2, y + 0.16, z);
  B.box('r_white', M.white, r * 0.42, 0.035, 0.28, x, y + 0.16, z);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    B.sph('r_lamp', M.lamp, 0.1, x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r, 8, 6);
    B.cyl('r_dark', M.dark, 0.06, 0.08, 0.16, 6, x + Math.cos(a) * r, y + 0.08, z + Math.sin(a) * r);
  }
  // 风向袋
  B.cyl('r_steel', M.steel, 0.04, 0.05, 2.4, 6, x - r - 0.7, y + 1.2, z);
  B.cone('r_yellow', M.yellow, 0.22, 0.8, 8, x - r - 0.4, y + 2.1, z, 0, 0, Math.PI / 2);
}

function addSatDish(B, M, x, y, z, s = 0.8) {
  B.box('r_dark', M.dark, 0.5, 0.1, 0.5, x, y + 0.05, z);
  B.cyl('r_steel', M.steel, 0.055, 0.075, 1.25, 8, x, y + 0.66, z);
  const dsh = new THREE.SphereGeometry(s, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.5);
  B.geo('r_cap', M.cap, dsh, x, y + 1.38, z, 2.15, 0.45, 0);
  B.cyl('r_dark', M.dark, 0.035, 0.05, 0.8, 6, x, y + 1.2, z, 0.35, 0, 0);
  B.sph('r_dark', M.dark, 0.07, x, y + 1.2 + s * 0.75, z - s * 0.3, 6, 5);
}

function addAntennaMast(B, M, x, y, z, hh = 3.5) {
  B.box('r_dark', M.dark, 0.34, 0.14, 0.34, x, y + 0.07, z);
  B.cyl('r_steel', M.steel, 0.045, 0.07, hh, 8, x, y + hh / 2 + 0.1, z);
  for (let i = 0; i < 3; i++) {
    const ww = 1.0 - i * 0.24;
    B.box('r_steel', M.steel, ww, 0.045, 0.045, x, y + hh * 0.6 + i * 0.46, z);
    B.box('r_steel', M.steel, 0.04, 0.04, ww, x, y + hh * 0.55 + i * 0.5, z);
  }
  B.sph('r_red', M.red, 0.11, x, y + hh + 0.14, z, 8, 6);
}

function addLightningRod(B, M, x, y, z, hh = 5.2, yaw = 0) {
  // v4.8 避雷针：混凝土基座 + 三节陶瓷绝缘子 + 三脚支架 + 渐变钢针 + 均压环 + 铜引下线 + 红色航空障碍灯
  B.box('r_dark', M.dark, 0.62, 0.3, 0.62, x, y + 0.15, z, 0, yaw, 0);
  B.box('r_trim', M.trim, 0.46, 0.1, 0.46, x, y + 0.35, z, 0, yaw, 0);
  for (let i = 0; i < 3; i++) {
    const r0 = 0.13 - i * 0.018;
    B.cyl('r_ceramic', M.ceramic, r0 * 0.72, r0, 0.17, 10, x, y + 0.49 + i * 0.2, z);
    B.tor('r_ceramic', M.ceramic, r0 * 0.82, 0.022, 5, 12, x, y + 0.57 + i * 0.2, z, Math.PI / 2, 0, 0);
  }
  for (let k = 0; k < 3; k++) { const a = yaw + k * Math.PI * 2 / 3; B.box('r_steel', M.steel, 0.05, 0.86, 0.05, x + Math.cos(a) * 0.21, y + 0.66, z + Math.sin(a) * 0.21, 0, a, 0.34); }
  B.cyl('r_steel', M.steel, 0.03, 0.058, hh, 8, x, y + 0.56 + hh / 2, z);
  B.cone('r_steel', M.steel, 0.045, 0.36, 8, x, y + 0.56 + hh + 0.18, z);
  B.tor('r_steel', M.steel, 0.2, 0.026, 5, 12, x, y + 0.56 + hh * 0.58, z, Math.PI / 2, 0, 0);
  // 铜引下线（沿屋面走 2.6m）+ 接地卡
  B.box('r_copper', M.copper, 0.05, 0.04, 2.6, x, y + 0.05, z + 1.5, 0, yaw, 0);
  B.box('r_steel', M.steel, 0.12, 0.08, 0.12, x, y + 0.08, z + 0.5, 0, yaw, 0);
  // 航空障碍灯（红色闪灯灯泡 + 灯罩托）
  const by = y + 0.56 + hh * 0.86;
  B.cyl('r_dark', M.dark, 0.09, 0.11, 0.1, 8, x, by - 0.07, z);
  B.sph('r_beacon', M.beacon, 0.095, x, by + 0.06, z, 10, 8);
}

/* ═══════════════════════ ⑧ 坡屋顶（四坡瓦顶） ═══════════════════════ */
function addHipRoof(B, M, neon, b, o) {
  const { x0, z0, x1, z1, w, d, cx, cz, h, key, rnd } = o;
  const hk = o.hipKind && KINDS[o.hipKind] ? o.hipKind : 'tile';   // v4.8：坡屋顶也有多种瓦面
  const tw = KINDS[hk].tw, th = KINDS[hk].th;
  const over = 0.46;                                  // 出檐
  const rw = w + over * 2, rd = d + over * 2;
  const rise = Math.min(2.6, Math.max(1.05, Math.min(rw, rd) * 0.24));
  const baseY = h + 0.16;
  // 檐口封檐板 + 檐底（遮住原平顶边缘）
  B.box('r_wood', M.wood, rw + 0.1, 0.13, rd + 0.1, cx, h + 0.05, cz);
  B.box('r_cap', M.cap, rw + 0.2, 0.1, 0.22, cx, h + 0.14, cz + rd / 2);
  B.box('r_cap', M.cap, rw + 0.2, 0.1, 0.22, cx, h + 0.14, cz - rd / 2);
  B.box('r_cap', M.cap, 0.22, 0.1, rd + 0.2, cx + rw / 2, h + 0.14, cz);
  B.box('r_cap', M.cap, 0.22, 0.1, rd + 0.2, cx - rw / 2, h + 0.14, cz);
  // 檐沟（四周金属半管）
  B.box('r_steel', M.steel, rw + 0.16, 0.12, 0.14, cx, h + 0.04, cz + rd / 2 + 0.1);
  B.box('r_steel', M.steel, rw + 0.16, 0.12, 0.14, cx, h + 0.04, cz - rd / 2 - 0.1);
  B.box('r_steel', M.steel, 0.14, 0.12, rd + 0.16, cx + rw / 2 + 0.1, h + 0.04, cz);
  B.box('r_steel', M.steel, 0.14, 0.12, rd + 0.16, cx - rw / 2 - 0.1, h + 0.04, cz);
  // 瓦面
  const geo = hipRoofGeo(rw, rd, rise, tw, th);
  B.geo('roof:' + hk, roofMat(hk), geo, cx, baseY, cz);
  // 屋脊压瓦
  const longX = rw >= rd;
  const rl = Math.max(0.7, longX ? rw - rd * 0.92 : rd - rw * 0.92);
  if (longX) {
    B.cyl('r_ridge', M.ridge, 0.15, 0.15, rl + 0.2, 10, cx, baseY + rise + 0.04, cz, 0, 0, Math.PI / 2);
    B.sph('r_ridge', M.ridge, 0.17, cx - rl / 2 - 0.08, baseY + rise + 0.1, cz, 8, 6);
    B.sph('r_ridge', M.ridge, 0.17, cx + rl / 2 + 0.08, baseY + rise + 0.1, cz, 8, 6);
    // 四条斜脊
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const ax = sx > 0 ? x1 + over : x0 - over, az = sz > 0 ? z1 + over : z0 - over;
      const bx = cx + sx * rl / 2;
      const len = Math.hypot(ax - bx, rise, az - cz);
      const angY = Math.atan2(ax - bx, az - cz);
      const angX = Math.atan2(rise, Math.hypot(ax - bx, az - cz));
      B.box('r_ridge', M.ridge, 0.2, 0.12, len, (ax + bx) / 2, baseY + rise / 2 + 0.06, (az + cz) / 2, angX, angY, 0);
    }
  } else {
    B.cyl('r_ridge', M.ridge, 0.15, 0.15, rl + 0.2, 10, cx, baseY + rise + 0.04, cz, Math.PI / 2, 0, 0);
    B.sph('r_ridge', M.ridge, 0.17, cx, baseY + rise + 0.1, cz - rl / 2 - 0.08, 8, 6);
    B.sph('r_ridge', M.ridge, 0.17, cx, baseY + rise + 0.1, cz + rl / 2 + 0.08, 8, 6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const ax = sx > 0 ? x1 + over : x0 - over, az = sz > 0 ? z1 + over : z0 - over;
      const bz = cz + sz * rl / 2;
      const len = Math.hypot(ax - cx, rise, az - bz);
      const angY = Math.atan2(ax - cx, az - bz);
      const angX = Math.atan2(rise, Math.hypot(ax - cx, az - bz));
      B.box('r_ridge', M.ridge, 0.2, 0.12, len, (ax + cx) / 2, baseY + rise / 2 + 0.06, (az + bz) / 2, angX, angY, 0);
    }
  }
  // 落水管（对角两根）
  for (const [sx, sz] of [[-1, -1], [1, 1]]) {
    const px = cx + sx * (rw / 2 + 0.08), pz = cz + sz * (rd / 2 + 0.08);
    B.cyl('r_steel', M.steel, 0.07, 0.07, h + 0.2, 8, px, (h + 0.2) / 2, pz);
    B.box('r_dark', M.dark, 0.16, 0.14, 0.16, px, h + 0.16, pz);
  }
  // 烟囱 + 排气管
  if (Math.min(w, d) >= 5.4) {
    const chx = cx + (rnd() > 0.5 ? 1 : -1) * (rw * 0.24), chz = cz + (rnd() > 0.5 ? -1 : 1) * (rd * 0.18);
    const chH = rise + 0.9;
    B.box('r_brick', M.brick, 0.62, chH, 0.62, chx, baseY + chH / 2 - 0.1, chz);
    B.box('r_cap', M.cap, 0.76, 0.1, 0.76, chx, baseY + chH - 0.06, chz);
    B.box('r_dark', M.dark, 0.5, 0.14, 0.5, chx, baseY + chH + 0.05, chz);
    B.cyl('r_dark', M.dark, 0.12, 0.12, 0.2, 8, chx + 0.1, baseY + chH + 0.2, chz);
  }
  // 屋顶小通风帽 + 电视天线
  const vx = cx - rw * 0.2, vz = cz + rd * 0.16;
  B.cyl('r_steel', M.steel, 0.08, 0.1, 0.6, 8, vx, baseY + rise * 0.5 + 0.2, vz);
  B.cone('r_dark', M.dark, 0.22, 0.16, 10, vx, baseY + rise * 0.5 + 0.58, vz);
  if (rnd() > 0.4) {
    const ax = cx + rw * 0.28, az = cz - rd * 0.2;
    // 斜面上的天线杆
    B.cyl('r_steel', M.steel, 0.022, 0.03, Math.max(1.0, rise * 0.9), 6, ax, baseY + rise * 0.72, az);
    for (let i = 0; i < 3; i++) B.box('r_steel', M.steel, 0.8 - i * 0.16, 0.025, 0.025, ax, baseY + rise * 0.72 + 0.22 + i * 0.16, az);
  }
  // 阁楼老虎窗（较大坡屋顶）
  if (Math.max(w, d) >= 8.5 && Math.min(w, d) >= 6.5 && rnd() > 0.35) {
    const south = rnd() > 0.5 ? 1 : -1;
    const dx = cx + (longX ? (rnd() - 0.5) * rw * 0.3 : 0);
    const dz = cz + (longX ? 0 : (rnd() - 0.5) * rd * 0.3) + (longX ? south * rd * 0.26 : 0);
    const dw = 1.25, dh = 1.05, dd = 1.1;
    const dy = baseY + rise * (longX ? 0.4 : 0.35);
    B.box('r_wall', colMat('r_dormer', 0xd8d2c4, 0.9, 0.02), dw, dh, dd, dx, dy, dz);
    B.box('r_glass', M.glass, dw * 0.62, dh * 0.62, 0.06, dx, dy + 0.06, dz + (longX ? south * (dd / 2 + 0.01) : 0), 0, 0, 0);
    B.cone('r_ridge', M.ridge, dw * 0.78, 0.6, 4, dx, dy + dh / 2 + 0.3, dz, 0, Math.PI / 4, 0);
  }
}
