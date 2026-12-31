// v4.12 建模精修 · 程序化 PBR 表面细节贴图库（surfmaps.js）
// 给武器 / 载具 / 城市道具 / 地标建筑 的纯色材质补上「拉丝金属 / 聚合物颗粒 / 木纹 / 橡胶 / 车漆金属闪粉 / 混凝土」等微观表面细节：
//   · 颜色贴图（浅灰 215~255，只做轻微明暗调制，不改变材质主色）
//   · 由高度场实时求导生成的法线贴图（凹凸感随光照变化）
//   · 全部按 kind 缓存共享，不增加额外 draw call，也不依赖任何外部图片
// 用法：import { surfaceSet } from './surfmaps.js';
//       const s = surfaceSet('brushed');  // { map, normalMap }
import * as THREE from 'three';

let _seed = 0x5eed1234;
const rnd = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };

function makeCanvas(sz, draw) {
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const x = c.getContext('2d'); draw(x, sz); return c;
}
function toTex(c, srgb, repeat, size) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  t.userData.texSize = size;
  return t;
}

// 高度场（灰度 canvas）→ 切线空间法线贴图
function heightToNormal(hc, strength = 2.0) {
  const sz = hc.width, hx = hc.getContext('2d'), src = hx.getImageData(0, 0, sz, sz).data;
  const hgt = (i, j) => src[(((j + sz) % sz) * sz + ((i + sz) % sz)) * 4] / 255;
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const x = c.getContext('2d'), out = x.createImageData(sz, sz);
  for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) {
    const dx = (hgt(i + 1, j) - hgt(i - 1, j)) * strength;
    const dy = (hgt(i, j + 1) - hgt(i, j - 1)) * strength;
    let nx = -dx, ny = -dy, nz = 1; const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const k = (j * sz + i) * 4;
    out.data[k] = (nx * 0.5 + 0.5) * 255; out.data[k + 1] = (ny * 0.5 + 0.5) * 255; out.data[k + 2] = (nz * 0.5 + 0.5) * 255; out.data[k + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  return c;
}

/* ───────────── 各类表面的绘制器：返回 { colorCanvas, heightCanvas, repeat, strength } ───────────── */
const PAINTERS = {
  // 拉丝金属：细密横向纹路 + 少量划痕
  brushed: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 420; i++) { const y = rnd() * S, a = 0.05 + rnd() * 0.10; x.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(110,110,110,${a})`; x.fillRect(0, y, S, 1); }
      for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(255,255,255,${0.10 + rnd() * 0.16})`; const y = rnd() * S, w = 12 + rnd() * 46; x.fillRect(rnd() * S, y, w, 0.8); }
      for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(70,70,70,0.16)'; x.lineWidth = 0.8; x.beginPath(); const y = rnd() * S; x.moveTo(rnd() * S, y); x.lineTo(rnd() * S, y + (rnd() - 0.5) * 10); x.stroke(); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 420; i++) { const y = Math.floor(rnd() * S); x.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.10 + rnd() * 0.2})` : `rgba(0,0,0,${0.10 + rnd() * 0.2})`; x.fillRect(0, y, S, 1); }
      for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(rnd() * S, rnd() * S, 10 + rnd() * 30, 1); }
    });
    return { col, h, repeat: 1, strength: 1.6 };
  },
  // 工程塑料 / 聚合物：细颗粒磨砂 + 轻微划痕
  polymer: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, S, S);
      const d = x.getImageData(0, 0, S, S), a = d.data;
      for (let i = 0; i < a.length; i += 4) { const n = 228 + (rnd() * 27 | 0); a[i] = n; a[i + 1] = n; a[i + 2] = n; }
      x.putImageData(d, 0, 0);
      for (let i = 0; i < 10; i++) { x.strokeStyle = `rgba(255,255,255,${0.10 + rnd() * 0.12})`; x.lineWidth = 0.7; x.beginPath(); const y = rnd() * S; x.moveTo(rnd() * S, y); x.lineTo(rnd() * S, y + (rnd() - 0.5) * 6); x.stroke(); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)'; const s = 1 + (rnd() * 2 | 0); x.fillRect(rnd() * S, rnd() * S, s, s); }
    });
    return { col, h, repeat: 1, strength: 1.5 };
  },
  // 木材：顺纹年轮 + 木结
  wood: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#efefef'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 46; i++) {
        const y0 = rnd() * S, amp = 1.5 + rnd() * 4, freq = 0.04 + rnd() * 0.05, ph = rnd() * 6.28;
        x.strokeStyle = rnd() > 0.4 ? `rgba(120,90,60,${0.10 + rnd() * 0.20})` : `rgba(255,255,255,${0.08 + rnd() * 0.14})`;
        x.lineWidth = 0.6 + rnd() * 1.4; x.beginPath();
        for (let px = 0; px <= S; px += 4) { const py = y0 + Math.sin(px * freq + ph) * amp; px === 0 ? x.moveTo(px, py) : x.lineTo(px, py); }
        x.stroke();
      }
      for (let i = 0; i < 3; i++) { const cx = rnd() * S, cy = rnd() * S; for (let r = 6; r > 0; r -= 2) { x.strokeStyle = `rgba(90,60,35,${0.12 + r * 0.03})`; x.beginPath(); x.ellipse(cx, cy, r * 1.6, r, 0.3, 0, 6.28); x.stroke(); } }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) { x.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'; x.lineWidth = 1 + rnd() * 2; x.beginPath(); const y0 = rnd() * S, amp = 1 + rnd() * 4; for (let px = 0; px <= S; px += 6) { const py = y0 + Math.sin(px * 0.05 + y0) * amp; px === 0 ? x.moveTo(px, py) : x.lineTo(px, py); } x.stroke(); }
    });
    return { col, h, repeat: 1, strength: 2.0 };
  },
  // 橡胶：细密麻点 + 灰尘
  rubber: () => {
    const S = 64;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#ececec'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(60,60,60,0.18)'; x.fillRect(rnd() * S, rnd() * S, 1, 1); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 1400; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'; x.fillRect(rnd() * S, rnd() * S, 1, 1); }
    });
    return { col, h, repeat: 1, strength: 1.4 };
  },
  // 喷漆 / 车漆：极细金属闪粉（只做法线）+ 少量雨痕
  flake: () => {
    const S = 96;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 260; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(150,150,150,0.14)'; x.fillRect(rnd() * S, rnd() * S, 1, 1 + (rnd() * 3 | 0)); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 2400; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)'; const s = 1 + (rnd() * 2 | 0); x.fillRect(rnd() * S, rnd() * S, s, s); }
    });
    return { col, h, repeat: 2, strength: 2.2, colRepeat: 1 };
  },
  // 混凝土 / 石材：斑驳水渍 + 细裂纹 + 气孔
  concrete: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#efefef'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(rnd() * S, rnd() * S, 1, rnd() * S, rnd() * S, 10 + rnd() * 28); const a = 0.05 + rnd() * 0.09; g.addColorStop(0, rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(90,90,90,${a})`); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
      for (let i = 0; i < 6; i++) { x.strokeStyle = 'rgba(70,70,70,0.18)'; x.lineWidth = 0.7; x.beginPath(); let px = rnd() * S, py = rnd() * S; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rnd() - 0.5) * 22; py += (rnd() - 0.3) * 18; x.lineTo(px, py); } x.stroke(); }
      for (let i = 0; i < 500; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(50,50,50,0.11)'; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)'; const s = 1 + (rnd() * 3 | 0); x.fillRect(rnd() * S, rnd() * S, s, s); }
      for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1; x.beginPath(); let px = rnd() * S, py = rnd() * S; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (rnd() - 0.5) * 20; py += (rnd() - 0.3) * 16; x.lineTo(px, py); } x.stroke(); }
    });
    return { col, h, repeat: 1, strength: 2.4 };
  },
  // 岩石 / 红瓦 / 沙地：粗颗粒
  rock: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#ededed'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 260; i++) { const r = 2 + rnd() * 9; x.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.06 + rnd() * 0.10})` : `rgba(60,60,60,${0.06 + rnd() * 0.12})`; x.beginPath(); x.ellipse(rnd() * S, rnd() * S, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, 6.28); x.fill(); }
      for (let i = 0; i < 8; i++) { x.strokeStyle = 'rgba(40,40,40,0.22)'; x.lineWidth = 0.8; x.beginPath(); let px = rnd() * S, py = rnd() * S; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rnd() - 0.4) * 26; py += (rnd() - 0.4) * 22; x.lineTo(px, py); } x.stroke(); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 160; i++) { const r = 3 + rnd() * 10; x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.28)'; x.beginPath(); x.ellipse(rnd() * S, rnd() * S, r, r * 0.7, rnd() * 3, 0, 6.28); x.fill(); }
    });
    return { col, h, repeat: 1, strength: 2.6 };
  },
  // 白灰墙（灯塔 / 岬角建筑）：轻微雨渍
  stucco: () => {
    const S = 128;
    const col = makeCanvas(S, (x) => {
      x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) { const px = rnd() * S; const g = x.createLinearGradient(0, 0, 0, S); const a = 0.05 + rnd() * 0.07; g.addColorStop(0, `rgba(120,120,110,${a})`); g.addColorStop(1, 'rgba(120,120,110,0)'); x.fillStyle = g; x.fillRect(px, 0, 2 + rnd() * 6, S * (0.4 + rnd() * 0.6)); }
      for (let i = 0; i < 600; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(90,90,80,0.10)'; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
    });
    const h = makeCanvas(S, (x) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 1200; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)'; const s = 1 + (rnd() * 2 | 0); x.fillRect(rnd() * S, rnd() * S, s, s); }
    });
    return { col, h, repeat: 1, strength: 1.4 };
  },
};

const _cache = new Map();
function build(kind) {
  const p = (PAINTERS[kind] || PAINTERS.polymer)();
  const map = toTex(p.col, true, p.colRepeat ?? p.repeat, 1);
  const normalMap = toTex(heightToNormal(p.h, p.strength), false, p.repeat, 1);
  return { map, normalMap };
}

/** 取某一类表面的共享贴图组 { map, normalMap } */
export function surfaceSet(kind) {
  if (!_cache.has(kind)) _cache.set(kind, build(kind));
  return _cache.get(kind);
}

/** 给已有 MeshStandardMaterial / MeshPhysicalMaterial 套上表面细节（原位修改并返回） */
export function dressMaterial(material, kind, { normalScale = 0.4, map = true, repeat = 0 } = {}) {
  const s = surfaceSet(kind);
  if (map && s.map) material.map = s.map;
  if (s.normalMap) {
    material.normalMap = s.normalMap;
    if (material.normalScale) material.normalScale.set(normalScale, normalScale);
    else material.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  material.needsUpdate = true;
  return material;
}
