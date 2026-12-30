// v4.1 店铺专用家具 / 陈设构建库（程序化建模 · 材质缓存 · 自带碰撞）
//   map.js _furniture 未命中旧类型时调用 buildShopProp(m, p)，命中返回 true。
//   每个 prop：{ type, x, z, rot, y?(基准地面，默认 0.15), w/d/h, color, ... }
//   局部坐标：x = 沿墙横向，z = 进深（与 counter/desk 一致），前脸朝 local +z。
import * as THREE from 'three';

/* ───────── 共享材质缓存 ───────── */
const _mc = new Map();
function mat(color, o = {}) {
  const key = color + '|' + (o.emissive || 0) + '|' + (o.ei || 0) + '|' + (o.rough ?? 0.7) + '|' + (o.metal ?? 0.1) + '|' + (o.opacity ?? 1);
  if (_mc.has(key)) return _mc.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0.1,
    emissive: o.emissive || 0x000000, emissiveIntensity: o.ei || 0,
    transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
  });
  _mc.set(key, m); return m;
}
const _tc = new Map();
function tex(key, w, h, draw) {
  if (_tc.has(key)) return _tc.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _tc.set(key, t); return t;
}
const FONT = '"Microsoft YaHei","PingFang SC",system-ui,sans-serif';

/* 画布牌（菜单 / 走势图 / 海报 / 霓虹字 / 监控屏） */
function boardTex(key, lines, o = {}) {
  const w = o.tw || 512, h = o.th || 256;
  return tex('bp:' + key, w, h, (g) => {
    const bg = o.bg || '#10151d', fg = o.fg || '#fff', acc = o.accent || '#ffb648';
    if (o.grad) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.grad[0]); gr.addColorStop(1, o.grad[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    else { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (o.grid) { g.strokeStyle = o.grid; g.lineWidth = 1; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
    g.strokeStyle = acc; g.lineWidth = Math.max(4, h * 0.03); g.strokeRect(6, 6, w - 12, h - 12);
    if (o.title) { g.fillStyle = acc; g.font = `900 ${Math.floor(h * (o.ts || 0.2))}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.title, w / 2, h * 0.18); }
    const n = lines.length, fs = Math.floor(h * (o.fs || 0.13));
    g.font = `${o.bold ? 900 : 600} ${fs}px ${FONT}`; g.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      const y = h * ((o.title ? 0.38 : 0.2) + i * Math.min(0.16, 0.62 / Math.max(1, n)));
      g.fillStyle = (i % 2 === 0) ? fg : (o.alt || acc);
      g.textAlign = o.left ? 'left' : 'center';
      g.fillText(ln, o.left ? w * 0.08 : w / 2, y);
    });
    if (o.foot) { g.fillStyle = acc; g.font = `700 ${Math.floor(h * 0.11)}px ${FONT}`; g.textAlign = 'center'; g.fillText(o.foot, w / 2, h * 0.88); }
    if (o.emoji) { g.font = `${Math.floor(h * 0.3)}px ${FONT}`; g.textAlign = 'right'; g.fillText(o.emoji, w - 22, h - 28); }
  });
}

const SHOP_PROP_TYPES = new Set([
  'menuBoard', 'stove', 'steamer', 'diningTable', 'booth', 'fridge', 'freezer', 'atm', 'tellerGlass', 'pcStation',
  'serverRack', 'bookShelf', 'pharmShelf', 'hardwareShelf', 'toolWall', 'workBench', 'tireStack', 'carLift', 'oilBarrel',
  'gasPump', 'lotteryBoard', 'lotteryCounter', 'parcelRack', 'parcelPile', 'mailPost', 'poster', 'neonSign', 'crossSign',
  'monitorWall', 'equipLocker', 'benchRow', 'waterCooler', 'coffeeBar', 'displayCase', 'surfRack', 'wetsuitRack',
  'fishTub', 'crabCrate', 'mannequin', 'gymRack', 'cashReg', 'showcaseLamp', 'banner',
]);
export function isShopProp(t) { return SHOP_PROP_TYPES.has(t); }

/* ═══════════════════ 主入口 ═══════════════════ */
export function buildShopProp(m, p) {
  const type = p.type;
  if (!SHOP_PROP_TYPES.has(type)) return false;
  const g = m.group, rnd = () => m.rnd();
  const y0 = p.y !== undefined ? p.y : 0.15;
  const rot = p.rot || 0, swapped = Math.abs(Math.sin(rot)) > 0.7;
  const grp = new THREE.Group(); grp.position.set(p.x, y0, p.z); grp.rotation.y = rot; g.add(grp);
  const B = (w, h, d, material, px = 0, py = 0, pz = 0, ry = 0) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(px, py, pz); mesh.rotation.y = ry; mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  const C = (ra, rb, h, material, px = 0, py = 0, pz = 0, seg = 14) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(ra, rb, h, seg), material); mesh.position.set(px, py, pz); mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  const S = (r, material, px = 0, py = 0, pz = 0) => { const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), material); mesh.position.set(px, py, pz); mesh.castShadow = true; grp.add(mesh); return mesh; };
  const PL = (w, h, material, px, py, pz, ry = 0) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); mesh.position.set(px, py, pz); mesh.rotation.y = ry; grp.add(mesh); return mesh; };
  const col = (hw, hd, h, kind = 'wood', cy0 = 0) => {
    if (p.solid === false) return;
    const sw = swapped ? hd : hw, sd = swapped ? hw : hd;
    const by = Math.min(0, y0 - 0.15), ty = y0 + h;
    m.addBox(p.x - sw, by + cy0, p.z - sd, p.x + sw, ty, p.z + sd, kind);
  };
  const Y = (v) => v;   // 本地高度基准：地面 y=0（相对 grp）

  switch (type) {
    /* —— 餐饮 —— */
    case 'stove': {
      const w = p.w || 2.2, d = p.d || 0.9, h = 0.9;
      B(w, h, d, mat(0xb9c0c8, { metal: 0.75, rough: 0.35 }), 0, h / 2, 0);
      B(w, 0.07, d, mat(0x2a2e34, { metal: 0.6, rough: 0.4 }), 0, h + 0.035, 0);
      for (const sx of [-w * 0.26, w * 0.26]) {
        C(0.24, 0.24, 0.05, mat(0x15181c, { metal: 0.6, rough: 0.3 }), sx, h + 0.09, 0.02);
        C(0.2, 0.22, 0.22, mat(0x9aa4ae, { metal: 0.85, rough: 0.25 }), sx, h + 0.24, 0.02);
        const steam = mat(0xe8f2ff, { emissive: 0xdff2ff, ei: 0.35, opacity: 0.35, rough: 1 });
        S(0.12, steam, sx + 0.05, h + 0.55, 0); S(0.16, steam, sx - 0.04, h + 0.78, 0.04);
      }
      B(w + 0.1, 0.6, d * 0.5, mat(0x8d969f, { metal: 0.7, rough: 0.4 }), 0, h + 1.15, -d * 0.36);
      B(w * 0.9, 0.08, d * 0.6, mat(0x767f88, { metal: 0.7, rough: 0.4 }), 0, h + 1.46, -d * 0.18);
      B(w, 0.08, 0.08, mat(0x4a5058, { metal: 0.7, rough: 0.4 }), 0, 0.08, d / 2 - 0.02);
      col(w / 2, d / 2, h + 0.1, 'metal'); break;
    }
    case 'steamer': {
      C(0.42, 0.42, 0.7, mat(0x8f969d, { metal: 0.7, rough: 0.4 }), 0, 0.35, 0);
      for (let i = 0; i < 3; i++) {
        C(0.4, 0.4, 0.2, mat(0xc49a62, { rough: 0.85 }), 0, 0.8 + i * 0.21, 0);
        C(0.41, 0.41, 0.03, mat(0x8a6a40, { rough: 0.85 }), 0, 0.71 + i * 0.21, 0);
      }
      const st = mat(0xffffff, { emissive: 0xeaf4ff, ei: 0.4, opacity: 0.3, rough: 1 });
      S(0.18, st, 0.06, 1.6, 0); S(0.24, st, -0.08, 1.92, 0.05); S(0.14, st, 0.12, 2.2, -0.04);
      col(0.44, 0.44, 1.4, 'metal'); break;
    }
    case 'diningTable': {
      const s = p.w || 1.1, colr = p.color || 0x7a5a3a;
      C(s * 0.5, s * 0.5, 0.06, mat(colr, { rough: 0.5 }), 0, 0.76, 0, 20);
      C(0.07, 0.12, 0.74, mat(0x2a2d32, { metal: 0.6, rough: 0.4 }), 0, 0.37, 0, 10);
      C(0.32, 0.36, 0.04, mat(0x2a2d32, { metal: 0.6, rough: 0.4 }), 0, 0.03, 0, 14);
      for (const [sx, sz] of [[0, s * 0.62], [0, -s * 0.62], [s * 0.62, 0], [-s * 0.62, 0]]) {
        C(0.18, 0.16, 0.06, mat(p.stool || 0x9a3a2e, { rough: 0.6 }), sx, 0.46, sz, 12);
        C(0.04, 0.05, 0.44, mat(0x22262b, { metal: 0.6 }), sx, 0.22, sz, 8);
      }
      col(s * 0.52, s * 0.52, 0.78, 'wood'); break;
    }
    case 'booth': {
      const w = p.w || 2.4, d = p.d || 1.3, c1 = mat(p.color || 0x8a2a2a, { rough: 0.85 });
      B(w, 0.42, 0.45, c1, 0, 0.21, -d * 0.32); B(w, 0.62, 0.14, c1, 0, 0.72, -d * 0.48);
      B(w, 0.42, 0.45, c1, 0, 0.21, d * 0.32); B(w, 0.62, 0.14, c1, 0, 0.72, d * 0.48);
      B(w * 0.82, 0.06, d * 0.36, mat(0xd6c2a2, { rough: 0.4 }), 0, 0.76, 0);
      B(0.1, 0.72, 0.1, mat(0x2a2d32, { metal: 0.6 }), 0, 0.37, 0);
      col(w / 2, d / 2, 0.9, 'wood'); break;
    }
    case 'fridge': {
      const w = p.w || 1.3, d = p.d || 0.72, h = p.h || 2.05;
      B(w, h, d, mat(0x2c343c, { metal: 0.5, rough: 0.45 }), 0, h / 2, -0.02);
      B(w - 0.14, h - 0.36, 0.04, mat(0xbfe8ff, { emissive: 0x6fc4ff, ei: 0.55, opaque: true, rough: 0.2 }), 0, h / 2 - 0.02, d / 2 - 0.09);
      for (let r = 0; r < 4; r++) {
        const yy = 0.35 + r * 0.42;
        B(w - 0.2, 0.03, d * 0.55, mat(0xdfe6ee, { metal: 0.3, rough: 0.4 }), 0, yy, -0.04);
        for (let k = 0; k < Math.floor(w / 0.26); k++) {
          const cols = [0xe23a3a, 0xffd34a, 0x3ab06a, 0x3a7bd0, 0xff8fb0, 0xf08a2a];
          const bx = -w / 2 + 0.24 + k * 0.26;
          if (rnd() > 0.45) C(0.045, 0.055, 0.2, mat(cols[Math.floor(rnd() * cols.length)], { rough: 0.4 }), bx, yy + 0.12, d * 0.1, 8);
          else B(0.14, 0.16, 0.1, mat(cols[Math.floor(rnd() * cols.length)], { rough: 0.5 }), bx, yy + 0.1, d * 0.1);
        }
      }
      for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) B(0.05, h, 0.07, mat(0xaab4be, { metal: 0.7 }), sx, h / 2, d / 2 - 0.06);
      B(0.04, 0.5, 0.06, mat(0xd9dde2, { metal: 0.8 }), w / 2 - 0.16, h * 0.55, d / 2 - 0.02);
      B(w, 0.22, d, mat(0x1f262d, { rough: 0.5 }), 0, h + 0.11, -0.02);
      col(w / 2, d / 2, h + 0.05, 'metal'); break;
    }
    case 'freezer': {
      const w = p.w || 1.7, d = p.d || 0.85, h = 0.82;
      B(w, h, d, mat(0xe8ecf0, { rough: 0.45 }), 0, h / 2, 0);
      B(w - 0.16, 0.03, d - 0.2, mat(0x9fd8ff, { emissive: 0x5fb4e8, ei: 0.5 }), 0, h + 0.015, 0);
      for (let k = 0; k < 5; k++) B(0.22, 0.08, 0.3, mat([0xff8a4a, 0x6ac86a, 0xffd27a, 0xe26a6a, 0x8fb4ff][k], { rough: 0.6 }), -w / 2 + 0.28 + k * 0.34, h + 0.05, 0.08);
      B(w, 0.06, 0.08, mat(0x8a949e, { metal: 0.7 }), 0, h + 0.05, d / 2 - 0.04);
      col(w / 2, d / 2, h + 0.06, 'metal'); break;
    }
    /* —— 银行 / 政务 —— */
    case 'atm': {
      const w = 0.86, d = 0.72, h = 1.92, body = mat(p.color || 0x214a7a, { metal: 0.35, rough: 0.45 });
      B(w, h, d, body, 0, h / 2, 0);
      B(w * 0.78, 0.5, 0.05, mat(0x101820, { rough: 0.4 }), 0, 1.38, d / 2 + 0.02);
      PL(w * 0.66, 0.38, new THREE.MeshStandardMaterial({ map: boardTex('atm' + (p.tag || ''), ['欢迎使用', '请插卡 / 取款', '24H 自助银行'], { title: 'ATM', accent: p.accent || '#ffd34a', bg: '#0b2848', grid: 'rgba(80,160,255,0.12)', fs: 0.13 }), emissive: 0xffffff, emissiveMap: boardTex('atm' + (p.tag || ''), ['欢迎使用', '请插卡 / 取款', '24H 自助银行'], { title: 'ATM', accent: p.accent || '#ffd34a', bg: '#0b2848', grid: 'rgba(80,160,255,0.12)', fs: 0.13 }), emissiveIntensity: 0.75 }), 0, 1.38, d / 2 + 0.05);
      B(0.4, 0.05, 0.14, mat(0x2c343c, { metal: 0.4 }), -0.12, 1.03, d / 2 + 0.06);
      B(0.62, 0.07, 0.08, mat(0x111418, { metal: 0.5 }), 0, 0.82, d / 2 + 0.04);
      B(w + 0.06, 0.16, 0.06, mat(0x1b2f4a, { emissive: 0x2f6fd0, ei: 0.8 }), 0, h + 0.12, 0);
      col(w / 2, d / 2, h + 0.2, 'metal'); break;
    }
    case 'tellerGlass': {
      const w = p.w || 4.0, h = p.h || 1.5;
      B(w + 0.2, 1.05, 0.5, mat(p.color || 0x5a4632, { rough: 0.5 }), 0, 0.525, 0);
      B(w + 0.3, 0.07, 0.66, mat(0xd9dde4, { metal: 0.3, rough: 0.3 }), 0, 1.08, 0);
      B(w, h, 0.035, mat(0xbfe8ff, { emissive: 0x5fa8d8, ei: 0.25, opacity: 0.32, rough: 0.1 }), 0, 1.1 + h / 2, 0);
      for (const sx of [-w / 2, 0, w / 2]) B(0.06, 1.05 + h, 0.08, mat(0x9aa4ae, { metal: 0.8 }), sx, (1.05 + h) / 2, 0);
      for (let i = 0; i < 2; i++) B(w * 0.3, 0.16, 0.04, mat(0x1a3b6a, { emissive: 0x3a8fff, ei: 0.6 }), -w * 0.25 + i * w * 0.5, 1.1 + h + 0.12, 0.05);
      col(w / 2, 0.3, 1.1 + h * 0.4, 'wood'); break;
    }
    /* —— 网咖 —— */
    case 'pcStation': {
      const w = p.w || 1.5, d = p.d || 0.72, c1 = p.color || 0x1d2530;
      B(w, 0.06, d, mat(0x2a2f38, { rough: 0.45 }), 0, 0.76, 0);
      for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) B(0.06, 0.74, d - 0.06, mat(0x15181d, { metal: 0.5 }), sx, 0.37, 0);
      for (const mx of [-w * 0.24, w * 0.24]) {
        B(0.05, 0.24, 0.05, mat(0x101317, { metal: 0.4 }), mx, 0.9, -0.08);
        B(0.62, 0.38, 0.04, mat(0x0e1116, { rough: 0.4 }), mx, 1.12, -0.08);
        const sc = [0x3ee6ff, 0xff4fa8, 0x7dffb0, 0xffb648][Math.floor(rnd() * 4)];
        B(0.56, 0.32, 0.02, mat(sc, { emissive: sc, ei: 1.1, rough: 0.3 }), mx, 1.12, -0.05);
      }
      B(0.44, 0.025, 0.15, mat(0x1a1e24, { rough: 0.5 }), 0, 0.8, 0.12);
      // 主机（RGB 侧透）
      B(0.22, 0.48, 0.46, mat(0x12161c, { rough: 0.45, metal: 0.3 }), w / 2 - 0.16, 0.26, 0.02);
      B(0.02, 0.36, 0.3, mat(0xff4fa8, { emissive: 0xff4fa8, ei: 1.0 }), w / 2 - 0.04, 0.27, 0.02);
      B(0.02, 0.36, 0.06, mat(0x3ee6ff, { emissive: 0x3ee6ff, ei: 1.0 }), w / 2 - 0.05, 0.27, -0.14);
      // 电竞椅
      B(0.5, 0.1, 0.48, mat(c1, { rough: 0.8 }), 0, 0.5, -0.72); B(0.48, 0.66, 0.1, mat(c1, { rough: 0.8 }), 0, 0.86, -0.96);
      B(0.06, 0.46, 0.06, mat(0x15181d, { metal: 0.5 }), 0, 0.26, -0.72);
      B(0.08, 0.14, 0.08, mat(0xff3a6a, { emissive: 0xff3a6a, ei: 0.5 }), 0, 1.06, -0.9);
      col(w / 2, d / 2, 0.85, 'metal'); break;
    }
    case 'serverRack': {
      const w = 0.72, d = 0.86, h = 1.95;
      B(w, h, d, mat(0x161b22, { metal: 0.45, rough: 0.45 }), 0, h / 2, 0);
      for (let r = 0; r < 9; r++) {
        B(w - 0.14, 0.16, 0.03, mat(0x232a33, { metal: 0.4, rough: 0.4 }), 0, 0.25 + r * 0.19, d / 2 + 0.01);
        for (let k = 0; k < 4; k++) B(0.035, 0.035, 0.02, mat([0x3aff8a, 0x3ee6ff, 0xffb648, 0xff4fa8][(r + k) % 4], { emissive: [0x3aff8a, 0x3ee6ff, 0xffb648, 0xff4fa8][(r + k) % 4], ei: 1.2 }), -w / 2 + 0.14 + k * 0.09, 0.25 + r * 0.19, d / 2 + 0.035);
      }
      B(w + 0.04, 0.08, d + 0.04, mat(0x2a323c, { metal: 0.4 }), 0, h + 0.04, 0);
      col(w / 2, d / 2, h + 0.05, 'metal'); break;
    }
    /* —— 书店 / 药房 / 五金 —— */
    case 'bookShelf': {
      const w = p.w || 2.4, d = p.d || 0.45, h = p.h || 2.15, wood = mat(p.color || 0x4a3524, { rough: 0.7 });
      B(w, h, 0.05, wood, 0, h / 2, -d / 2); B(0.06, h, d, wood, -w / 2, h / 2, 0); B(0.06, h, d, wood, w / 2, h / 2, 0);
      const BC = [0xd94a3a, 0x3a6fd0, 0x3aa66a, 0xe0a030, 0x8a56c8, 0xe8e2d2, 0x2a2f3a, 0xd06a9a, 0x40a8a0];
      for (let r = 0; r < 4; r++) {
        const yy = 0.28 + r * 0.48;
        B(w, 0.05, d, wood, 0, yy, 0);
        let x = -w / 2 + 0.1;
        while (x < w / 2 - 0.12) {
          const bw = 0.045 + rnd() * 0.06, bh = 0.24 + rnd() * 0.1;
          if (rnd() > 0.12) B(bw, bh, d - 0.14, mat(BC[Math.floor(rnd() * BC.length)], { rough: 0.75 }), x + bw / 2, yy + 0.03 + bh / 2, 0.02);
          x += bw + 0.012;
        }
      }
      B(w, 0.06, d, wood, 0, h - 0.03, 0);
      col(w / 2, d / 2, h, 'wood'); break;
    }
    case 'pharmShelf': {
      const w = p.w || 2.0, d = p.d || 0.5, h = p.h || 2.0, fr = mat(0xeef2f4, { rough: 0.45 });
      B(w, h, d, fr, 0, h / 2, 0);
      B(w + 0.04, 0.18, 0.08, mat(0x16a34a, { emissive: 0x16a34a, ei: 0.9 }), 0, h + 0.11, d / 2);
      for (let r = 0; r < 4; r++) {
        const yy = 0.28 + r * 0.44;
        B(w - 0.12, 0.04, 0.06, mat(0xcbd5dd, { metal: 0.3, rough: 0.4 }), 0, yy, d / 2 + 0.02);
        for (let k = 0; k < Math.floor(w / 0.26); k++) {
          const bx = -w / 2 + 0.2 + k * 0.26;
          if (rnd() > 0.35) B(0.15, 0.17 + rnd() * 0.08, 0.1, mat(rnd() > 0.5 ? 0xffffff : [0x3ab06a, 0x3a7bd0, 0xffd34a, 0xe26a6a][Math.floor(rnd() * 4)], { rough: 0.5 }), bx, yy + 0.11, d / 2 + 0.01);
          else C(0.04, 0.04, 0.16, mat(0x8fd4b0, { rough: 0.4 }), bx, yy + 0.1, d / 2 + 0.02, 8);
        }
      }
      col(w / 2, d / 2, h, 'wood'); break;
    }
    case 'hardwareShelf': {
      const w = p.w || 2.2, d = p.d || 0.55, h = p.h || 2.1, fr = mat(0x5a6470, { metal: 0.5, rough: 0.5 });
      B(w, 0.05, d, fr, 0, 0.06, 0); B(w, 0.05, d, fr, 0, h, 0);
      for (const sx of [-w / 2, w / 2]) B(0.06, h, d, fr, sx, h / 2, 0);
      B(w, h, 0.04, mat(0x3a4048, { metal: 0.4 }), 0, h / 2, -d / 2);
      const PC = [0xd23a2e, 0x2f6fd0, 0xffd34a, 0x3a8a5a, 0xe8e8e8, 0xf08a2a];
      for (let r = 0; r < 4; r++) {
        const yy = 0.3 + r * 0.46; B(w, 0.05, d, fr, 0, yy, 0);
        for (let k = 0; k < Math.floor(w / 0.34); k++) {
          const bx = -w / 2 + 0.22 + k * 0.34, c = PC[Math.floor(rnd() * PC.length)];
          if (rnd() > 0.5) C(0.13, 0.13, 0.24, mat(c, { rough: 0.5 }), bx, yy + 0.15, 0.02, 10);
          else B(0.24, 0.2 + rnd() * 0.12, 0.3, mat(rnd() > 0.5 ? 0xc94a2e : 0x2a5fa8, { rough: 0.55 }), bx, yy + 0.14, 0.02);
        }
      }
      col(w / 2, d / 2, h, 'metal'); break;
    }
    case 'toolWall': {
      const w = p.w || 2.6, h = p.h || 1.5;
      B(w, h, 0.05, mat(0x6a5a44, { rough: 0.9 }), 0, 1.15 + h / 2, 0);
      B(w + 0.08, 0.06, 0.09, mat(0x3a4048, { metal: 0.6 }), 0, 1.13, 0.01); B(w + 0.08, 0.06, 0.09, mat(0x3a4048, { metal: 0.6 }), 0, 1.15 + h, 0.01);
      const TC = [0xc9402e, 0x2a5fa8, 0xe0a030, 0x9aa4ae, 0x3a8a5a];
      let x = -w / 2 + 0.2;
      while (x < w / 2 - 0.2) {
        const kind = Math.floor(rnd() * 3), c = mat(TC[Math.floor(rnd() * TC.length)], { metal: 0.5, rough: 0.45 });
        if (kind === 0) { B(0.05, 0.5 + rnd() * 0.3, 0.04, c, x, 1.5, 0.06); B(0.14, 0.12, 0.05, c, x, 1.78 + rnd() * 0.1, 0.06); x += 0.3; }
        else if (kind === 1) { B(0.26, 0.06, 0.05, mat(0x8a6a40, { rough: 0.7 }), x, 1.6, 0.06); B(0.09, 0.2, 0.08, mat(0x9aa4ae, { metal: 0.7 }), x + 0.08, 1.68, 0.06); x += 0.42; }
        else { C(0.11, 0.11, 0.06, mat(0x3a4048, { metal: 0.5 }), x, 1.78, 0.07, 12); x += 0.32; }
      }
      break;
    }
    case 'workBench': {
      const w = p.w || 2.2, d = p.d || 0.85, h = 0.9;
      B(w, 0.1, d, mat(0x4a525c, { metal: 0.6, rough: 0.5 }), 0, h, 0);
      B(w, 0.04, d, mat(0x8a6a40, { rough: 0.7 }), 0, h + 0.07, 0);
      for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) for (const sz of [-d / 2 + 0.08, d / 2 - 0.08]) B(0.08, h, 0.08, mat(0x2f353d, { metal: 0.5 }), sx, h / 2, sz);
      B(w - 0.3, 0.05, d - 0.2, mat(0x3a4048, { metal: 0.5 }), 0, 0.25, 0);
      B(0.3, 0.16, 0.2, mat(0x4a525c, { metal: 0.7 }), -w * 0.26, h + 0.17, 0); B(0.08, 0.2, 0.08, mat(0x2f353d, { metal: 0.7 }), -w * 0.26 + 0.2, h + 0.2, 0);
      B(0.5, 0.24, 0.28, mat(0xc9302e, { rough: 0.5, metal: 0.2 }), w * 0.24, h + 0.2, 0.02);
      col(w / 2, d / 2, h + 0.05, 'metal'); break;
    }
    /* —— 汽修 / 加油 —— */
    case 'tireStack': {
      const r = p.r || 0.42, n = p.n || 4;
      for (let i = 0; i < n; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.36, 8, 16), mat(0x1a1c20, { rough: 0.9 }));
        t.rotation.x = Math.PI / 2; t.position.set((i % 2) * 0.06, r * 0.4 + i * r * 0.72, 0); t.castShadow = true; grp.add(t);
      }
      col(r + 0.05, r + 0.05, n * r * 0.72, 'concrete'); break;
    }
    case 'carLift': {
      const w = p.w || 2.8, h = 2.6;
      for (const sx of [-w / 2, w / 2]) { B(0.22, h, 0.3, mat(0xe0a030, { metal: 0.4, rough: 0.5 }), sx, h / 2, 0); B(0.5, 0.08, 1.6, mat(0x3a4048, { metal: 0.6 }), sx, 0.1, 0); }
      B(w, 0.12, 0.12, mat(0xe0a030, { metal: 0.4 }), 0, h - 0.1, 0);
      for (const sx of [-w / 2, w / 2]) B(0.9, 0.08, 0.18, mat(0x3a4048, { metal: 0.6 }), sx + (sx < 0 ? 0.42 : -0.42), 1.35, 0.5);
      col(w / 2, 0.35, h, 'metal'); break;
    }
    case 'oilBarrel': {
      const cols = [0xc23a2e, 0x2a5fa8, 0xe0a030, 0x2f7a4a];
      for (let i = 0; i < (p.n || 3); i++) {
        const bx = (i - ((p.n || 3) - 1) / 2) * 0.72, c = cols[(i + (p.seed || 0)) % cols.length];
        C(0.3, 0.3, 0.92, mat(c, { metal: 0.4, rough: 0.55 }), bx, 0.46, 0, 14);
        C(0.31, 0.31, 0.05, mat(0x1a1c20, { metal: 0.5 }), bx, 0.3, 0, 14); C(0.31, 0.31, 0.05, mat(0x1a1c20, { metal: 0.5 }), bx, 0.68, 0, 14);
      }
      col((p.n || 3) * 0.36, 0.34, 0.95, 'metal'); break;
    }
    case 'gasPump': {
      const w = 0.9, d = 0.6, h = 1.75, c = p.color || 0xc9302e;
      B(w, h, d, mat(c, { rough: 0.45, metal: 0.25 }), 0, h / 2, 0);
      B(w + 0.1, 0.18, d + 0.1, mat(0xf0f2f4, { rough: 0.4 }), 0, h + 0.09, 0);
      B(w * 0.72, 0.42, 0.04, mat(0x0e1620, { rough: 0.4 }), 0, 1.28, d / 2 + 0.02);
      B(w * 0.6, 0.32, 0.02, mat(0x7dffb0, { emissive: 0x4fd08a, ei: 0.9 }), 0, 1.28, d / 2 + 0.045);
      for (let i = 0; i < 3; i++) B(0.12, 0.08, 0.03, mat([0x3ee6ff, 0xffd34a, 0xff5a3c][i], { emissive: [0x3ee6ff, 0xffd34a, 0xff5a3c][i], ei: 0.6 }), -0.22 + i * 0.22, 0.98, d / 2 + 0.035);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 14, Math.PI * 1.2), mat(0x15181c, { rough: 0.7 }));
      hose.position.set(w / 2 + 0.1, 0.95, 0.05); hose.rotation.y = Math.PI / 2; grp.add(hose);
      B(0.08, 0.24, 0.08, mat(0x2a2e34, { rough: 0.5 }), w / 2 + 0.28, 1.2, 0.05);
      col(w / 2, d / 2, h + 0.15, 'metal'); break;
    }
    /* —— 彩票 —— */
    case 'lotteryBoard': {
      const w = p.w || 2.6, h = p.h || 1.5;
      B(w + 0.12, h + 0.12, 0.08, mat(0x14181e, { rough: 0.5 }), 0, 2.2, 0);
      const rows = ['03 07 12 18 25 31', '红球 03 12 18 25 31 33', '蓝球 07 12 14 21 26 09', '上期中奖：一等奖 2 注', '本期奖池：$ 8,860,000', '刮刮乐 · 即开即兑'];
      const t = boardTex('lotb' + w + h, rows, { title: '◆ 今 日 开 奖 走 势 ◆', bg: '#1a0d0d', fg: '#ffe9a8', accent: '#ef4444', grid: 'rgba(255,70,70,0.12)', fs: 0.105, alt: '#ffb648', tw: 640, th: 384 });
      const sm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.45 });
      PL(w, h, sm, 0, 2.2, 0.05); break;
    }
    case 'lotteryCounter': {
      const w = p.w || 2.6, d = 0.9;
      B(w, 1.02, d, mat(0x7a2a2a, { rough: 0.55 }), 0, 0.51, 0);
      B(w + 0.1, 0.07, d + 0.1, mat(0xffd34a, { metal: 0.3, rough: 0.35 }), 0, 1.05, 0);
      for (let i = 0; i < 10; i++) {
        const c = [0xef4444, 0x3ee6ff, 0xffd34a, 0x7dffb0, 0xff8fb0][i % 5];
        B(0.2, 0.015, 0.28, mat(c, { emissive: c, ei: 0.35 }), -w / 2 + 0.3 + i * 0.23, 1.1, 0.12);
      }
      B(0.26, 0.12, 0.22, mat(0xdfe6ee, { rough: 0.4 }), w / 2 - 0.3, 1.14, -0.1);
      B(0.22, 0.16, 0.02, mat(0x7dffb0, { emissive: 0x4fd08a, ei: 0.8 }), w / 2 - 0.3, 1.28, -0.1);
      col(w / 2, d / 2, 1.1, 'wood'); break;
    }
    /* —— 快递 / 邮局 —— */
    case 'parcelRack': {
      const w = p.w || 2.6, d = p.d || 0.55, h = p.h || 2.0;
      for (const sx of [-w / 2, w / 2]) B(0.07, h, d, mat(0x2a5fa8, { metal: 0.4 }), sx, h / 2, 0);
      for (let r = 0; r < 4; r++) {
        const yy = 0.16 + r * 0.47; B(w, 0.05, d, mat(0x5a6470, { metal: 0.5 }), 0, yy, 0);
        for (let k = 0; k < Math.floor(w / 0.52); k++) {
          if (rnd() > 0.85) continue;
          const bw = 0.32 + rnd() * 0.14, bh = 0.22 + rnd() * 0.16;
          B(bw, bh, d * 0.8, mat(rnd() > 0.2 ? 0xc9a06a : 0x9a7a50, { rough: 0.85 }), -w / 2 + 0.3 + k * 0.52, yy + 0.03 + bh / 2, 0);
          B(bw + 0.01, 0.04, 0.04, mat(0x2a2a2a, { rough: 0.6 }), -w / 2 + 0.3 + k * 0.52, yy + bh * 0.6, d * 0.4 + 0.01);
        }
      }
      col(w / 2, d / 2, h, 'metal'); break;
    }
    case 'parcelPile': {
      const n = p.n || 5;
      for (let i = 0; i < n; i++) {
        const sx = (i % 3 - 1) * 0.62 + (rnd() - 0.5) * 0.12, sz = (Math.floor(i / 3) - 0.5) * 0.6, s = 0.42 + rnd() * 0.2;
        B(s, 0.36 + rnd() * 0.2, s * 0.8, mat(rnd() > 0.3 ? 0xc9a06a : 0xa8845a, { rough: 0.88 }), sx, 0.3 + (i > 2 ? 0.42 : 0), sz);
      }
      col(1.0, 0.7, 0.8, 'wood'); break;
    }
    case 'mailPost': {
      const c = mat(0x167a4a, { rough: 0.5, metal: 0.2 });
      B(0.62, 1.0, 0.55, c, 0, 0.75, 0); B(0.66, 0.12, 0.6, mat(0x0f5a36, { rough: 0.5 }), 0, 1.3, 0);
      B(0.46, 0.07, 0.04, mat(0x0a0f0c, { rough: 0.6 }), 0, 1.12, 0.28);
      B(0.42, 0.1, 0.02, mat(0xffd34a, { emissive: 0xffd34a, ei: 0.4 }), 0, 0.86, 0.28);
      for (const sx of [-0.2, 0.2]) B(0.08, 0.3, 0.08, mat(0x1a2a20, { metal: 0.4 }), sx, 0.15, 0);
      B(0.9, 1.9, 0.4, mat(0x2a6a4a, { rough: 0.6 }), 1.05, 0.95, 0);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) B(0.36, 0.3, 0.04, mat(0x3a8a62, { rough: 0.5 }), 0.82 + k * 0.44, 0.42 + r * 0.44, 0.22);
      col(0.34, 0.3, 1.3, 'metal'); break;
    }
    /* —— 装饰 / 墙面 —— */
    case 'poster': {
      const w = p.w || 1.4, h = p.h || 1.9, lines = p.text || ['欢迎光临'];
      const t = boardTex('ps:' + p.key + ':' + (p.tag || ''), lines, { title: p.title || '', bg: p.bg || '#1a2230', fg: p.fg || '#fff', accent: p.accent || '#ffb648', grid: p.grid, fs: p.fs || 0.13, tw: 384, th: Math.round(384 * h / w), emoji: p.emoji, foot: p.foot });
      const sm = p.lit ? new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.5 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
      B(w + 0.08, h + 0.08, 0.04, mat(0x14181e, { rough: 0.6 }), 0, 0, -0.02);
      PL(w, h, sm, 0, 0, 0.012); break;
    }
    case 'neonSign': {
      const w = p.w || 2.2, h = p.h || 0.5, txt = p.text || '';
      const t = boardTex('ns:' + txt + (p.color || ''), [], { title: txt, bg: '#00000000', fg: p.color || '#3ee6ff', accent: p.color || '#3ee6ff', ts: 0.6, tw: 512, th: Math.round(512 * h / w) });
      const mm = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      PL(w, h, mm, 0, 0, 0.03); break;
    }
    case 'crossSign': {
      const c = new THREE.MeshBasicMaterial({ color: 0x22ff6a });
      B(0.34, 0.95, 0.08, c, 0, 0, 0); B(0.95, 0.34, 0.08, c, 0, 0, 0);
      B(1.02, 1.02, 0.04, mat(0x0c3a22, { rough: 0.5 }), 0, 0, -0.05);
      break;
    }
    case 'banner': {
      const w = p.w || 3.0, h = p.h || 0.9;
      const t = boardTex('bn:' + (p.key || '') + (p.text || ''), p.text2 || [], { title: p.text || '', bg: p.bg || '#7a1a1a', fg: p.fg || '#ffe9a8', accent: p.accent || '#ffd34a', ts: 0.42, tw: 512, th: Math.round(512 * h / w), tw2: 0 });
      PL(w, h, new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide }), 0, 0, 0.04);
      break;
    }
    case 'showcaseLamp': {
      // 柜台 LED 灯带
      const w = p.w || 2.4;
      B(w, 0.05, 0.08, mat(p.color || 0xfff0c0, { emissive: p.color || 0xffe6a8, ei: 1.2 }), 0, 0, 0);
      break;
    }
    case 'monitorWall': {
      const w = p.w || 3.0, h = p.h || 1.7;
      B(w + 0.14, h + 0.14, 0.08, mat(0x14181e, { rough: 0.5 }), 0, 2.0, 0);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
        const c = [0x2a6a9a, 0x3a8a6a, 0x2f4a7a, 0x3a5a8a, 0x2a7a8a, 0x3a4a6a][r * 3 + k];
        B(w / 3 - 0.12, h / 2 - 0.12, 0.02, mat(c, { emissive: c, ei: 0.8 }), -w / 3 + k * w / 3, 2.0 + (r ? 0.36 : -0.36), 0.05);
      }
      break;
    }
    case 'equipLocker': {
      const w = p.w || 1.4, d = p.d || 0.5, h = p.h || 2.0;
      B(w, h, d, mat(0x3a4654, { metal: 0.45, rough: 0.5 }), 0, h / 2, 0);
      for (let i = 0; i < 2; i++) {
        B(w / 2 - 0.06, h - 0.12, 0.04, mat(0x2f3a46, { metal: 0.4 }), -w / 4 + i * w / 2, h / 2, d / 2 + 0.02);
        B(0.06, 0.28, 0.05, mat(0xcfd6de, { metal: 0.8 }), -w / 4 + i * w / 2 + 0.2, h * 0.55, d / 2 + 0.04);
        B(0.3, 0.38, 0.06, mat(0x1a2634, { rough: 0.7 }), -w / 4 + i * w / 2, h * 0.68, d / 2 + 0.03);
      }
      B(w, 0.14, d + 0.04, mat(0x1c2632, { rough: 0.5 }), 0, h + 0.07, 0);
      col(w / 2, d / 2, h, 'metal'); break;
    }
    case 'benchRow': {
      const n = p.n || 3, w = n * 0.56, d = 0.56, fr = mat(0x8a949e, { metal: 0.7, rough: 0.35 });
      B(w, 0.06, d, fr, 0, 0.44, 0); B(w, 0.5, 0.05, fr, 0, 0.72, -d / 2 + 0.03);
      for (let i = 0; i < n; i++) B(0.48, 0.05, 0.46, mat(p.color || 0x2f6fb0, { rough: 0.5 }), -w / 2 + 0.28 + i * 0.56, 0.5, 0.02);
      for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) { B(0.06, 0.44, 0.06, fr, sx, 0.22, 0.18); B(0.06, 0.44, 0.06, fr, sx, 0.22, -0.18); B(0.05, 0.42, 0.05, fr, sx, 0.7, -d / 2 + 0.05); }
      col(w / 2, d / 2, 0.86, 'metal'); break;
    }
    case 'waterCooler': {
      B(0.36, 1.0, 0.36, mat(0xe8ecf0, { rough: 0.45 }), 0, 0.5, 0);
      C(0.15, 0.15, 0.42, mat(0x8fd8ff, { emissive: 0x5fb0e0, ei: 0.35, opacity: 0.75, rough: 0.2 }), 0, 1.34, 0, 12);
      for (const sx of [-0.08, 0.08]) B(0.05, 0.09, 0.06, mat(sx < 0 ? 0x3a8fff : 0xe23a3a, { rough: 0.4 }), sx, 0.88, 0.19);
      col(0.2, 0.2, 1.5, 'metal'); break;
    }
    case 'coffeeBar': {
      const w = p.w || 2.2, d = p.d || 0.7;
      B(w, 0.9, d, mat(0x3a2a20, { rough: 0.6 }), 0, 0.45, 0); B(w + 0.06, 0.06, d + 0.06, mat(0xd9c2a0, { rough: 0.4 }), 0, 0.93, 0);
      const mx = -w / 2 + 0.42;
      B(0.46, 0.56, 0.4, mat(0xc0c6cc, { metal: 0.75, rough: 0.3 }), mx, 1.24, 0);
      B(0.34, 0.1, 0.04, mat(0x1a1e24, { rough: 0.4 }), mx, 1.42, 0.21);
      for (let i = 0; i < 4; i++) C(0.045, 0.035, 0.1, mat(0xffffff, { rough: 0.5 }), mx + 0.34 + (i % 2) * 0.12, 1.02 + Math.floor(i / 2) * 0.11, 0.1, 8);
      B(0.42, 0.44, 0.42, mat(0x9fd8ff, { emissive: 0x5fb0e0, ei: 0.4, opacity: 0.55, rough: 0.15 }), w / 2 - 0.4, 1.2, 0);
      for (let i = 0; i < 3; i++) B(0.13, 0.2, 0.13, mat([0x8a5a3a, 0x3a7bd0, 0xe0a030][i], { rough: 0.5 }), w / 2 - 0.56 + i * 0.16, 1.1, 0.02);
      col(w / 2, d / 2, 0.95, 'wood'); break;
    }
    case 'displayCase': {
      const w = p.w || 1.8, d = p.d || 0.6, h = 1.0;
      B(w, 0.42, d, mat(p.color || 0x3a2f4a, { rough: 0.5 }), 0, 0.21, 0);
      B(w, 0.05, d, mat(0xd9dde4, { metal: 0.3, rough: 0.35 }), 0, 0.44, 0);
      const gl = mat(0xcfeeff, { emissive: 0x7fc8ff, ei: 0.3, opacity: 0.3, rough: 0.08 });
      B(w, h - 0.44, 0.03, gl, 0, 0.44 + (h - 0.44) / 2, d / 2 - 0.02); B(w, h - 0.44, 0.03, gl, 0, 0.44 + (h - 0.44) / 2, -d / 2 + 0.02);
      for (const sx of [-w / 2, w / 2]) B(0.04, h - 0.44, d, gl, sx, 0.44 + (h - 0.44) / 2, 0);
      B(w + 0.04, 0.05, d + 0.04, mat(0x1a1e24, { metal: 0.5 }), 0, h, 0);
      for (let i = 0; i < 5; i++) {
        const c = [0xffd34a, 0xff5a8a, 0x5fe6ff, 0x9aff9a, 0xffa64a][(i + (p.seed || 0)) % 5];
        B(0.16, 0.14 + (i % 2) * 0.08, 0.16, mat(c, { emissive: c, ei: 0.35, metal: 0.4 }), -w / 2 + 0.24 + i * (w - 0.4) / 4, 0.56 + (i % 2) * 0.03, 0);
      }
      col(w / 2, d / 2, h, 'wood'); break;
    }
    /* —— 南湾 / 运动 —— */
    case 'surfRack': {
      const w = p.w || 2.8, h = p.h || 2.3, BC = [0x3ee6ff, 0xff7a4a, 0xffd34a, 0x7dffb0, 0xff5ad5];
      B(w, 0.1, 0.5, mat(0x3a4048, { metal: 0.5 }), 0, 0.55, 0); B(w, 0.1, 0.5, mat(0x3a4048, { metal: 0.5 }), 0, h - 0.2, 0);
      for (let i = 0; i < Math.floor(w / 0.55); i++) {
        const c = BC[i % BC.length];
        const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 1.5, 4, 10), mat(c, { rough: 0.45 }));
        b.scale.set(1, 1, 0.24); b.position.set(-w / 2 + 0.32 + i * 0.55, 1.3, 0.02 + (i % 2) * 0.06); b.rotation.z = (i % 2 ? 1 : -1) * 0.04; b.castShadow = true; grp.add(b);
        B(0.5, 0.05, 0.02, mat(0xffffff, { rough: 0.6 }), -w / 2 + 0.32 + i * 0.55, 1.3, 0.12);
      }
      col(w / 2, 0.3, h, 'metal'); break;
    }
    case 'wetsuitRack': {
      const w = p.w || 2.2, h = 2.0;
      B(w, 0.08, 0.35, mat(0x2a3038, { metal: 0.5 }), 0, 1.9, 0);
      for (let i = 0; i < 3; i++) {
        const bx = -w / 2 + 0.4 + i * (w - 0.8) / 2;
        B(0.05, 0.06, 0.3, mat(0x9aa4ae, { metal: 0.6 }), bx, 1.84, 0.1);
        B(0.42, 0.78, 0.14, mat([0x15181c, 0x1a2a4a, 0x2a2a2a][i], { rough: 0.6 }), bx, 1.32, 0.1);
        B(0.36, 0.75, 0.12, mat([0x15181c, 0x1a2a4a, 0x2a2a2a][i], { rough: 0.6 }), bx - 0.28, 1.28, 0.1, 0); B(0.36, 0.75, 0.12, mat(0x15181c, { rough: 0.6 }), bx + 0.28, 1.28, 0.1);
      }
      break;
    }
    case 'fishTub': {
      const w = p.w || 2.0, d = 0.9, h = 0.85, c = mat(p.color || 0x2a4a5a, { metal: 0.3, rough: 0.45 });
      B(w, h, d, c, 0, h / 2, 0);
      const wm = mat(0x2f8fb8, { emissive: 0x1a5f8a, ei: 0.45, opacity: 0.62, rough: 0.12 });
      B(w - 0.12, 0.05, d - 0.12, wm, 0, h + 0.01, 0);
      for (let i = 0; i < 9; i++) {
        const fx = -w / 2 + 0.25 + rnd() * (w - 0.5), fz = -d / 2 + 0.2 + rnd() * (d - 0.4);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), mat([0xff7a4a, 0xe8e8e8, 0xffd34a, 0xd94a4a][i % 4], { rough: 0.4 }));
        f.scale.set(1.9, 0.55, 0.8); f.position.set(fx, h - 0.1, fz); grp.add(f);
      }
      B(w + 0.06, 0.1, 0.06, mat(0x8a949e, { metal: 0.7 }), 0, h + 0.05, d / 2);
      col(w / 2, d / 2, h + 0.05, 'metal'); break;
    }
    case 'crabCrate': {
      const cols = [0xf0f2f4, 0xe8e2d2, 0xdfe8f0];
      for (let i = 0; i < 4; i++) {
        const cx = (i % 2 - 0.5) * 0.66, cz = (Math.floor(i / 2) - 0.5) * 0.5, stack = i === 3 ? 0.42 : 0;
        B(0.58, 0.34, 0.42, mat(cols[i % 3], { rough: 0.8 }), cx, 0.17, cz);
        const ice = mat(0xcfeaff, { emissive: 0x8fc8e8, ei: 0.25, rough: 0.3 });
        B(0.5, 0.04, 0.34, ice, cx, 0.36, cz);
        for (let k = 0; k < 3; k++) S(0.07, mat(0xd9462e, { rough: 0.5 }), cx - 0.15 + k * 0.15, 0.38, cz + (k % 2 ? 0.05 : -0.05));
        if (stack) { B(0.56, 0.3, 0.4, mat(0xdfe8ee, { rough: 0.8 }), cx, 0.6, cz); }
      }
      col(0.66, 0.56, 0.8, 'concrete'); break;
    }
    case 'mannequin': {
      const c = p.color || 0x3a5a8a, base = mat(0x2a2e34, { metal: 0.6, rough: 0.4 }), skin = mat(0xe8e2d8, { rough: 0.6 });
      C(0.24, 0.28, 0.05, base, 0, 0.025, 0); C(0.04, 0.04, 0.75, base, 0, 0.4, 0);
      B(0.42, 0.56, 0.22, mat(c, { rough: 0.75 }), 0, 1.12, 0);      // 上衣
      B(0.16, 0.5, 0.16, mat(p.pants || 0x2a3038, { rough: 0.8 }), -0.1, 0.62, 0); B(0.16, 0.5, 0.16, mat(p.pants || 0x2a3038, { rough: 0.8 }), 0.1, 0.62, 0);
      S(0.11, skin, 0, 1.58, 0); C(0.05, 0.05, 0.14, skin, 0, 1.45, 0, 8);
      col(0.24, 0.16, 1.65, 'wood'); break;
    }
    case 'gymRack': {
      const w = p.w || 2.2;
      for (const sx of [-w / 2, w / 2]) { B(0.08, 1.0, 0.5, mat(0x2a3038, { metal: 0.6 }), sx, 0.5, 0); }
      for (let r = 0; r < 2; r++) {
        const yy = 0.42 + r * 0.38; B(w, 0.06, 0.4, mat(0x3a4048, { metal: 0.6 }), 0, yy, 0);
        for (let k = 0; k < 4; k++) {
          const bx = -w / 2 + 0.35 + k * (w - 0.7) / 3;
          C(0.1, 0.1, 0.08, mat(0x1a1c20, { rough: 0.6, metal: 0.4 }), bx - 0.1, yy + 0.1, 0, 10); C(0.1, 0.1, 0.08, mat(0x1a1c20, { rough: 0.6, metal: 0.4 }), bx + 0.1, yy + 0.1, 0, 10);
          C(0.025, 0.025, 0.28, mat(0xb8c0c9, { metal: 0.85, rough: 0.3 }), bx, yy + 0.1, 0, 8);
        }
      }
      col(w / 2, 0.26, 1.0, 'metal'); break;
    }
    case 'cashReg': {
      // 放在柜台台面上的收银机（p.y = 柜台顶面高度）
      B(0.34, 0.12, 0.28, mat(0x2a3038, { metal: 0.3, rough: 0.5 }), 0, 0.06, 0);
      B(0.08, 0.2, 0.06, mat(0x2a3038, { metal: 0.3 }), 0, 0.2, -0.06);
      B(0.34, 0.24, 0.04, mat(0x101418, { rough: 0.4 }), 0, 0.32, -0.06);
      B(0.28, 0.18, 0.02, mat(0x7dffb0, { emissive: 0x4fd08a, ei: 0.85 }), 0, 0.32, -0.03);
      B(0.24, 0.05, 0.16, mat(0xd9dde2, { metal: 0.4, rough: 0.4 }), 0, 0.13, 0.06);
      break;
    }
    default: return false;
  }
  return true;
}
