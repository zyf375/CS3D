// CS3D v4.71 · zonebld.js —— 新地图可进入建筑 2.0（雾隐岛实心方块 → 真正可进入的民居/修道院/档案馆/检查站；星港新建港务货运站·冷链仓库 + 港务调度中心/加油站室内升级；航天基地总装厂房/指挥中心/科普馆/安检岗室内升级）+ ZoneBldSystem（可交互终端：调度终端 / 冷链温控台 / 总装检测终端 / 任务终端 / 科普导览屏 / 酒馆吧台 / 修道院烛台 / 档案馆检索台）
// ─────────────────────────────────────────────────────────────────────────────
//  · 出口：ZONEBLD_VERSION / buildZoneBld(map)（map.js 构造末尾、roomdress 之前调用 → 星港 + 航天基地）
//         buildFogholdGate / buildFogholdTown / buildFogholdAbbey / buildFogholdArchive(map, g, M)（bridge.js 里替换原来的实心方块）
//         ZoneBldSystem（main.js 实例化为 G.zonebld：update / tryUse / promptText / handleKey / close）
//  · 所有碰撞走 map.addBox（physics.init 时统一注册 Rapier 静态碰撞体）；所有尺寸单位 m，y 向上，地面 y=0。
//  · 统计写入 map.zbData = { buildings:[...], points:[...], stats:{...} }（MapManager.info(G).zb / 无头测试读取）
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const ZONEBLD_VERSION = '4.71';

/* ═══════════════════════════ 通用工具 ═══════════════════════════ */
function zbData(map) {
  if (!map.zbData) map.zbData = { buildings: [], points: [], stats: { buildings: 0, fogplay: 0, harbor: 0, space: 0, rooms: 0, colliders: 0, meshes: 0, tris: 0, lights: 0, loot: 0, npc: 0, signs: 0, glow: 0, points: 0 } };
  return map.zbData;
}
const r2 = (v) => Math.round(v * 100) / 100;

/** 画布贴图缓存（招牌 / 大屏 / 导览屏 / 档案屏 / 渔网） */
function texCache(map) { if (!map._zbTex) map._zbTex = new Map(); return map._zbTex; }
function signTex(map, text, sub, color, w = 512, h = 120) {
  const key = 's|' + text + '|' + sub + '|' + color + '|' + w + 'x' + h;
  const c = texCache(map); if (c.has(key)) return c.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  x.fillStyle = 'rgba(8,12,18,0.94)'; x.fillRect(0, 0, w, h);
  x.strokeStyle = color; x.lineWidth = Math.max(3, h * 0.045); x.strokeRect(x.lineWidth, x.lineWidth, w - x.lineWidth * 2, h - x.lineWidth * 2);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#f2f7ff'; x.font = `900 ${Math.floor(h * (sub ? 0.44 : 0.56))}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
  x.shadowColor = color; x.shadowBlur = h * 0.18; x.fillText(text, w / 2, h * (sub ? 0.40 : 0.52)); x.shadowBlur = 0;
  if (sub) { x.fillStyle = color; x.font = `700 ${Math.floor(h * 0.24)}px "Consolas","Microsoft YaHei",monospace`; x.fillText(sub, w / 2, h * 0.76); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  c.set(key, t); return t;
}

/** 遥测大屏 / 导览屏 / 档案屏（程序化 canvas） */
function screenTex(map, kind) {
  const key = 'p|' + kind; const c = texCache(map); if (c.has(key)) return c.get(key);
  const W = 512, H = 256; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const mono = '"Consolas","Courier New",monospace';
  if (kind === 'port') {           // 港务泊位调度大屏
    x.fillStyle = '#04121c'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(62,230,255,0.25)'; x.lineWidth = 1; for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, H); x.stroke(); } for (let j = 0; j < 8; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(W, j * 32); x.stroke(); }
    x.fillStyle = '#3ee6ff'; x.font = `700 20px ${mono}`; x.fillText('星港港区 · 泊位调度 BERTH 1-6', 14, 28);
    x.fillStyle = '#9fe8ff'; x.font = `500 14px ${mono}`;
    x.fillText('潮汐  高潮 23:40  低潮 05:10  ·  浪高 0.6m', 14, 54);
    const rows = [['B1', '中远之星', '靠泊 · 装卸 82%', '#7dffb0'], ['B2', '海丰 68', '待泊 · ETA 00:20', '#ffd34a'], ['B3', '星港拖 07', '作业中 · 拖带', '#7dffb0'], ['B4', '—', '空泊位', '#8fa9bd'], ['B5', '远东仓储轮', '待泊 · ETA 01:05', '#ffd34a'], ['B6', '海关缉私 3', '靠泊 · 检查', '#ff8a8a']];
    rows.forEach((r, i) => { const y = 84 + i * 26; x.fillStyle = '#0c2636'; x.fillRect(14, y - 17, 484, 23); x.fillStyle = r[3]; x.fillText(r[0], 22, y); x.fillStyle = '#e8f4ff'; x.fillText(r[1], 62, y); x.fillText(r[2], 250, y); });
    const grd = x.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, 'rgba(0,0,0,0.5)'); grd.addColorStop(0.5, 'rgba(120,220,255,0.06)'); grd.addColorStop(1, 'rgba(0,0,0,0.5)'); x.fillStyle = grd; x.fillRect(0, 0, W, H);
  } else if (kind === 'cold') {     // 冷链温控
    x.fillStyle = '#04101c'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#7fe8ff'; x.font = `700 22px ${mono}`; x.fillText('COLD CHAIN · 冷藏库 A', 16, 34);
    x.fillStyle = '#dff6ff'; x.font = `800 92px ${mono}`; x.fillStyle = '#6fe6ff'; x.fillText('-18.4°C', 16, 140);
    x.font = `600 18px ${mono}`; x.fillStyle = '#9fe8ff'; x.fillText('设定 -18.0°C · 湿度 86% · 门磁 关闭', 16, 180);
    x.fillStyle = '#7dffb0'; x.fillText('压缩机 1# 运行中   2# 备用   化霜 正常', 16, 212);
    x.fillStyle = '#ffd34a'; x.fillText('⚠ 请勿长时间开门 · 月台作业请先登记', 16, 240);
  } else if (kind === 'vab') {      // 总装检测
    x.fillStyle = '#06131c'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffd27a'; x.font = `700 20px ${mono}`; x.fillText('VAB · 总装检测终端  芯级 YZ-9 / 01', 14, 30);
    x.fillStyle = '#e8f4ff'; x.font = `500 15px ${mono}`;
    ['发动机舱气密  合格 0.02 MPa', '芯级焊缝探伤  合格 99.7%', '推进剂管路  吹除完成', '姿控陀螺  对零完成  Δ0.001°', '整流罩分离  待测 T-06:20', '总装平台  4 层 / 作业人员 2'].forEach((s, i) => x.fillText(s, 18, 68 + i * 28));
    x.strokeStyle = 'rgba(255,210,122,0.35)'; x.strokeRect(328, 44, 168, 190); for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(328, 44 + i * 24); x.lineTo(496, 44 + i * 24); x.stroke(); }
    x.fillStyle = '#7dffb0'; x.font = `700 18px ${mono}`; x.fillText('状态：待发射', 338, 214);
  } else if (kind === 'mcc') {      // 任务控制
    x.fillStyle = '#05140f'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#7dffb0'; x.font = `700 22px ${mono}`; x.fillText('MISSION CONTROL · 神舟计划 / 长征九号', 14, 30);
    x.fillStyle = '#d8ffe9'; x.font = `800 46px ${mono}`; x.fillText('T-00:42:17', 16, 88);
    x.font = `500 14px ${mono}`;
    ['遥测  跟踪正常     雷达  DSN-3 锁定', '靶场  气象 合格  风速 5.2 m/s', '液氧  加注 98%   煤油  98%', '电控  A/B 总线 正常  冗余 在线', '逃逸塔  解除保险   待命', '发射窗口  23:58 — 00:06'].forEach((s, i) => x.fillText(s, 16, 120 + i * 22));
    x.strokeStyle = 'rgba(125,255,176,0.7)'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 40; i++) { const px = 300 + i * 5, py = 190 - Math.sin(i * 0.35) * 26 * Math.exp(-i / 60) - i * 0.7; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); } x.stroke();
  } else if (kind === 'museum') {   // 科普导览
    x.fillStyle = '#0a0a1e'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#c9a8ff'; x.font = `700 22px "Microsoft YaHei",system-ui`; x.fillText('航天科普馆 · 今日导览', 16, 36);
    x.fillStyle = '#e8e4ff'; x.font = `600 16px "Microsoft YaHei",system-ui`;
    ['① 返回舱实物展区 —— 一层中厅', '② 长征系列运载火箭模型 —— 一层北侧', '③ 航天员训练中心 —— 东侧（可参观）', '④ 太空服与舱外作业装备 —— 西侧', '⑤ 深空测控雷达阵 —— 馆外东北 60m'].forEach((s, i) => x.fillText(s, 20, 78 + i * 32));
    x.fillStyle = '#7dffb0'; x.font = `600 14px ${mono}`; x.fillText('OPEN 09:00 - 21:00 · 免费参观', 20, 244);
  } else if (kind === 'archive') {  // 档案馆检索
    x.fillStyle = '#0a1420'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#9fe8ff'; x.font = `700 20px ${mono}`; x.fillText('FOGHOLD ARCHIVE · 馆藏检索 OPAC', 14, 30);
    x.fillStyle = '#dcefff'; x.font = `500 14px ${mono}`;
    ['> 检索：忘川镇', '  [A-014] 忘川渔镇 建镇碑记（清 · 光绪）', '  [A-021] 潮汐修道院 钟楼年表', '  [B-007] 沉没档案馆 水文记录 1912-1998', '  [B-012] 断桥试炼 · 细胞回廊 观测手稿', '  [C-003] 观星台 三环星图 拓片', '  [D-001] 深渊之门 · 五片黑箱 档案'].forEach((s, i) => x.fillText(s, 16, 66 + i * 25));
    x.fillStyle = '#7dffb0'; x.fillText('_', 16, 246);
  } else {                           // 通用星空/科技屏
    x.fillStyle = '#060a18'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#9fe8ff'; x.font = `700 20px ${mono}`; x.fillText('CS3D · ZONE NET', 14, 30);
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(160,220,255,${0.2 + Math.random() * 0.6})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  c.set(key, t); return t;
}

function netTex(map) {
  const key = 'net'; const c = texCache(map); if (c.has(key)) return c.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.strokeStyle = 'rgba(210,220,200,0.85)'; x.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 128); x.stroke(); x.beginPath(); x.moveTo(0, i * 16); x.lineTo(128, i * 16); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  c.set(key, t); return t;
}

/* ═══════════════════════════ 建房子工具箱 ═══════════════════════════ */
function KIT(map, group) {
  const K = { map, g: group, mats: new Map(), meshes: 0, tris: 0, cols: 0, signs: 0, lights: 0 };
  K.mat = (color, o = {}) => {
    const key = color + '|' + (o.rough ?? 0.88) + '|' + (o.metal ?? 0.04) + '|' + (o.emissive ?? 0) + '|' + (o.ei ?? 1);
    if (K.mats.has(key)) return K.mats.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.88, metalness: o.metal ?? 0.04, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1 });
    if (o.side) m.side = o.side; K.mats.set(key, m); return m;
  };
  K.basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1, map: o.map || null });
  /** 盒体（视觉 + 可选碰撞）。坐标全部为 min/max。 */
  K.box = (x0, x1, y0, y1, z0, z1, mat, collide = true, cmat = 'concrete') => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0; if (w <= 0 || h <= 0 || d <= 0) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = true; m.receiveShadow = true; K.g.add(m); K.meshes++; K.tris += 12;
    if (collide) { map.addBox(x0, y0, z0, x1, y1, z1, cmat); K.cols++; }
    return m;
  };
  K.cyl = (x, z, r0, r1, y0, y1, mat, seg = 14, collide = false) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, y1 - y0, seg), mat); m.position.set(x, (y0 + y1) / 2, z); m.castShadow = true; m.receiveShadow = true; K.g.add(m);
    K.meshes++; K.tris += seg * 4;
    if (collide) { map.addBox(x - r0 * 0.9, y0, z - r0 * 0.9, x + r0 * 0.9, y1, z + r0 * 0.9, 'concrete'); K.cols++; }
    return m;
  };
  K.sphere = (x, y, z, r, mat, seg = 12) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), mat); m.position.set(x, y, z); m.castShadow = true; K.g.add(m); K.meshes++; K.tris += seg * seg * 2; return m; };
  K.plane = (x, y, z, w, h, rotY, rotX, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = rotY || 0; m.rotation.x = rotX || 0; K.g.add(m); K.meshes++; K.tris += 2; return m;
  };
  K.sign = (text, sub, color, x, y, z, rotY, w, h) => {
    const t = signTex(map, text, sub, color); const m = K.plane(x, y, z, w, h, rotY, 0, new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
    K.signs++; return m;
  };
  K.glow = (x, y, z, w, h, rotY, color, tex) => {
    const mat = tex ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const m = K.plane(x, y, z, w, h, rotY, 0, mat); return m;
  };
  K.light = (x, y, z, color = 0xffd9a0, int = 12, dist = 16) => {
    const pl = new THREE.PointLight(color, int, dist, 1.7); pl.position.set(x, y, z); K.g.add(pl); K.lights++; return pl;
  };
  /** 墙段：axis='x' 沿 x 方向（z 固定）/ axis='z' 沿 z 方向（x 固定）；gaps 为沿墙方向的洞口 [a,b]（全高） */
  K.wall = (axis, fixed, t, a0, a1, y0, y1, mat, gaps = [], lintelMat = null, gapH = 0) => {
    const segs = []; let cur = a0;
    for (const g of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g[0] > cur + 0.02) segs.push([cur, g[0]]); cur = Math.max(cur, g[1]); if (gapH > 0 && gapH < y1) { /* lintel above door */ if (axis === 'x') K.box(g[0], g[1], gapH, y1, fixed - t / 2, fixed + t / 2, lintelMat || mat, false); else K.box(fixed - t / 2, fixed + t / 2, gapH, y1, g[0], g[1], lintelMat || mat, false); } }
    if (cur < a1 - 0.02) segs.push([cur, a1]);
    for (const s of segs) {
      if (axis === 'x') K.box(s[0], s[1], y0, y1, fixed - t / 2, fixed + t / 2, mat, true);
      else K.box(fixed - t / 2, fixed + t / 2, y0, y1, s[0], s[1], mat, true);
    }
    return segs;
  };
  K.ceilingTubes = (x0, x1, z0, z1, y, nx = 4, nz = 2, color = 0xfff0cc) => P.ceilingTubes(K, x0, x1, z0, z1, y, nx, nz, color);
  return K;
}

/* ═══════════════════════════ 家具 / 陈设（带碰撞） ═══════════════════════════ */
const P = {
  bed(K, x, z, rot = 0, color = 0x8a6a4a) {
    // 2.0m（长，沿 rot 方向）× 1.0m 宽
    const rot90 = Math.abs(Math.sin(rot)) > 0.7; const hw = rot90 ? 0.55 : 1.05, hd = rot90 ? 1.05 : 0.55;
    K.map.addBox(x - hw, 0.05, z - hd, x + hw, 0.42, z + hd, 'wood'); K.cols++;
    K.box(x - (rot90 ? 0.5 : 1.0), x + (rot90 ? 0.5 : 1.0), 0.10, 0.36, z - (rot90 ? 1.0 : 0.5), z + (rot90 ? 1.0 : 0.5), K.mat(0x5a4330), false);
    K.box(x - (rot90 ? 0.47 : 0.96), x + (rot90 ? 0.47 : 0.96), 0.36, 0.52, z - (rot90 ? 0.96 : 0.47), z + (rot90 ? 0.96 : 0.47), K.mat(0xc9c0a8), false);
    K.box(x - (rot90 ? 0.46 : 0.62), x + (rot90 ? 0.46 : 0.62), 0.52, 0.60, z - (rot90 ? 0.62 : 0.46), z + (rot90 ? 0.62 : 0.46), K.mat(color), false);
    K.box(x - (rot90 ? 0.38 : 0.22), x + (rot90 ? 0.38 : 0.22), 0.52, 0.60, z - (rot90 ? 0.22 : 0.38), z + (rot90 ? 0.22 : 0.38), K.mat(0xeae4d4), false).position.set(x + (rot90 ? 0 : -0.78), 0.5, z + (rot90 ? -0.78 : 0));
  },
  table(K, x, z, w = 1.5, d = 0.85, h = 0.78, mat = null) {
    const m = mat || K.mat(0x6a4f36);
    K.map.addBox(x - w / 2, 0.62, z - d / 2, x + w / 2, h, z + d / 2, 'wood'); K.cols++;
    K.box(x - w / 2, x + w / 2, h - 0.06, h, z - d / 2, z + d / 2, m, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box(x + sx * (w / 2 - 0.08) - 0.05, x + sx * (w / 2 - 0.08) + 0.05, 0, h - 0.06, z + sz * (d / 2 - 0.08) - 0.05, z + sz * (d / 2 - 0.08) + 0.05, m, false);
  },
  stool(K, x, z, color = 0x5a4330) { K.cyl(x, z, 0.21, 0.23, 0, 0.46, K.mat(color), 10, false); },
  barrel(K, x, z, r = 0.4, h = 1.0, color = 0x5a4330) {
    K.deco = 1; K.cyl(x, z, r, r * 1.06, 0, h, K.mat(color), 12, false);
    K.cyl(x, z, r * 1.05, r * 1.05, h * 0.22, h * 0.3, K.mat(0x2c2c30, { metal: 0.5 }), 12, false);
    K.cyl(x, z, r * 1.05, r * 1.05, h * 0.7, h * 0.78, K.mat(0x2c2c30, { metal: 0.5 }), 12, false);
    K.map.addBox(x - r * 0.8, 0, z - r * 0.8, x + r * 0.8, h, z + r * 0.8, 'wood'); K.cols++;
  },
  crate(K, x, z, s = 0.9, h = 0.8, color = 0x8a6a42) {
    K.box(x - s / 2, x + s / 2, 0, h, z - s / 2, z + s / 2, K.mat(color), true, 'wood');
    K.box(x - s / 2 - 0.03, x + s / 2 + 0.03, h, h + 0.05, z - s / 2 - 0.03, z + s / 2 + 0.03, K.mat(0x5c452c), false);
  },
  shelf(K, x, z, w, d, h, rot = 0, color = 0x4a3b2c, items = true) {
    const rot90 = Math.abs(Math.sin(rot)) > 0.7; const hw = rot90 ? d / 2 : w / 2, hd = rot90 ? w / 2 : d / 2;
    K.map.addBox(x - hw, 0, z - hd, x + hw, h, z + hd, 'wood'); K.cols++;
    const m = K.mat(color);
    if (rot90) { K.box(x - d / 2, x - d / 2 + 0.05, 0, h, z - w / 2, z + w / 2, m, false); K.box(x + d / 2 - 0.05, x + d / 2, 0, h, z - w / 2, z + w / 2, m, false); }
    else { K.box(x - w / 2, x + w / 2, 0, h, z - d / 2, z - d / 2 + 0.05, m, false); K.box(x - w / 2, x + w / 2, 0, h, z + d / 2 - 0.05, z + d / 2, m, false); }
    const n = Math.max(2, Math.floor(h / 0.55));
    for (let i = 1; i <= n; i++) { const y = i * (h / (n + 0.6)); if (rot90) K.box(x - d / 2, x + d / 2, y, y + 0.04, z - w / 2, z + w / 2, m, false); else K.box(x - w / 2, x + w / 2, y, y + 0.04, z - d / 2, z + d / 2, m, false);
      if (items && i < n) { const cnt = Math.max(2, Math.floor((rot90 ? w : w) / 0.55)); for (let q = 0; q < cnt; q++) { if (((i * 7 + q * 3) % 5) === 0) continue; const a = -((rot90 ? w : w) / 2) + (q + 0.5) * ((rot90 ? w : w) / cnt), c = [0x9a6b4a, 0x3f6a8a, 0x8a8a4a, 0xa04a3a, 0xcfc8b0][(i + q) % 5]; const yy = y + 0.04;
        if (rot90) K.box(x - d / 2 + 0.08, x + d / 2 - 0.08, yy, yy + 0.32, z + a - 0.16, z + a + 0.16, K.mat(c, { rough: 0.7 }), false);
        else K.box(x + a - 0.16, x + a + 0.16, yy, yy + 0.32, z - d / 2 + 0.08, z + d / 2 - 0.08, K.mat(c, { rough: 0.7 }), false); } }
    }
  },
  counter(K, x0, x1, z0, z1, h = 1.02, body = 0x4a3a2a, top = 0x8a6a44) {
    K.box(x0, x1, 0, h - 0.06, z0, z1, K.mat(body), true, 'wood');
    K.box(x0 - 0.06, x1 + 0.06, h - 0.06, h, z0 - 0.06, z1 + 0.06, K.mat(top, { rough: 0.55 }), false);
  },
  bench(K, x, z, w = 4.2, rot = 0, color = 0x4a3626) {
    const rot90 = Math.abs(Math.sin(rot)) > 0.7; const hw = rot90 ? 0.30 : w / 2, hd = rot90 ? w / 2 : 0.30;
    K.map.addBox(x - hw, 0.2, z - hd, x + hw, 0.95, z + hd, 'wood'); K.cols++;
    const m = K.mat(color);
    if (!rot90) { K.box(x - w / 2, x + w / 2, 0.42, 0.50, z - 0.26, z + 0.26, m, false); K.box(x - w / 2, x + w / 2, 0.50, 0.98, z - 0.28, z - 0.20, m, false); for (const sx of [-1, 1]) K.box(x + sx * (w / 2 - 0.06) - 0.06, x + sx * (w / 2 - 0.06) + 0.06, 0, 0.42, z - 0.24, z + 0.24, m, false); }
    else { K.box(x - 0.26, x + 0.26, 0.42, 0.50, z - w / 2, z + w / 2, m, false); K.box(x - 0.28, x - 0.20, 0.50, 0.98, z - w / 2, z + w / 2, m, false); for (const sz of [-1, 1]) K.box(x - 0.24, x + 0.24, 0, 0.42, z + sz * (w / 2 - 0.06) - 0.06, z + sz * (w / 2 - 0.06) + 0.06, m, false); }
  },
  deskPC(K, x, z, rot = 0, monColor = 0x6fd8ff) {
    // 办公桌 + 显示器 + 主机（朝 rot 方向的桌面前方）
    const rot90 = Math.abs(Math.sin(rot)) > 0.7; const w = rot90 ? 0.85 : 1.6, d = rot90 ? 1.6 : 0.85;
    P.table(K, x, z, w, d, 0.76, K.mat(0x3a3f48, { rough: 0.6 }));
    const mx = x + Math.sin(rot) * 0.22, mz = z + Math.cos(rot) * 0.22;
    K.box(mx - 0.34, mx + 0.34, 1.02, 1.44, mz - 0.05, mz + 0.05, K.mat(0x1a1e24), false).rotation.y = rot;
    const px = x + Math.sin(rot) * 0.30, pz = z + Math.cos(rot) * 0.30;
    K.plane(px, 1.23, pz, 0.58, 0.36, rot + Math.PI, 0, K.basic(monColor));
    const tx = rot90 ? x + 0.52 : x - 0.62, tz = rot90 ? z : z - 0.30;
    K.box(tx - 0.14, tx + 0.14, 0.05, 0.52, tz - 0.18, tz + 0.18, K.mat(0x23272e), false);
  },
  lamp(K, x, y, z, color = 0xffd9a0, lit = true, int = 12, dist = 16) {
    K.cyl(x, z, 0.03, 0.03, y, y + 0.5, K.mat(0x2a2a2e, { metal: 0.6 }), 6, false);
    K.sphere(x, y, z, 0.16, K.basic(color), 10);
    if (lit) K.light(x, y - 0.25, z, color, int, dist);
  },
  ceilingTubes(K, x0, x1, z0, z1, y, nx = 4, nz = 2, color = 0xfff0cc) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + (i + 0.5) * (x1 - x0) / nx, z = z0 + (j + 0.5) * (z1 - z0) / nz;
      K.box(x - 0.9, x + 0.9, y - 0.06, y, z - 0.10, z + 0.10, K.mat(0x2b2f34), false);
      K.box(x - 0.86, x + 0.86, y - 0.10, y - 0.06, z - 0.075, z + 0.075, K.basic(color), false);
    }
  },
  netRack(K, x, z, rot = 0, w = 3.0) {   // 渔网晾晒架
    const dx = Math.cos(rot) * w / 2, dz = Math.sin(rot) * w / 2;
    K.cyl(x - dx, z - dz, 0.05, 0.06, 0, 2.1, K.mat(0x4a3826), 6, false);
    K.cyl(x + dx, z + dz, 0.05, 0.06, 0, 2.1, K.mat(0x4a3826), 6, false);
    K.box(x - Math.abs(dx) - 0.06, x + Math.abs(dx) + 0.06, 2.02, 2.08, z - Math.abs(dz) - 0.06, z + Math.abs(dz) + 0.06, K.mat(0x4a3826), false);
    const t = netTex(K.map).clone(); t.needsUpdate = true; t.repeat.set(w / 0.9, 1.6);
    K.plane(x, 1.3, z, w, 1.4, rot, 0, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  },
  suit(K, x, z) {   // 航天服展架
    K.map.addBox(x - 0.4, 0, z - 0.4, x + 0.4, 1.9, z + 0.4, 'metal'); K.cols++;
    K.cyl(x, z, 0.3, 0.34, 0, 0.14, K.mat(0x33383f, { metal: 0.5 }), 10, false);
    K.box(x - 0.28, x + 0.28, 0.5, 1.25, z - 0.2, z + 0.2, K.mat(0xe8e6de, { rough: 0.7 }), false);
    K.box(x - 0.2, x + 0.2, 0.14, 0.52, z - 0.16, z + 0.16, K.mat(0xd6d2c6), false);
    for (const s of [-1, 1]) K.box(x + s * 0.36 - 0.08, x + s * 0.36 + 0.08, 0.62, 1.2, z - 0.1, z + 0.1, K.mat(0xe8e6de), false);
    K.sphere(x, 1.48, z, 0.2, K.mat(0xf2f0ea, { rough: 0.4 }), 12);
    K.plane(x, 1.48, z + 0.21, 0.24, 0.14, 0, 0, K.basic(0x2a3a4a));
    K.box(x - 0.24, x + 0.24, 0.8, 1.3, z - 0.38, z - 0.2, K.mat(0xc8c4b8), false);
  },
};

/* ═══════════════════════════ 雾隐岛：真正可进入的建筑 ═══════════════════════════ */
// 统一入口：桥头检查站岗亭（替换 bridge.js 原来的实心石屋）
export function buildFogholdGate(map, g, M) {
  const K = KIT(map, g); const d = zbData(map); const st = d.stats;
  const ZC = -266, x0 = 992.5, x1 = 997.5, z0 = ZC + 11.2, z1 = ZC + 16, h = 3.4, t = 0.28;   // x 992.5..997.5 · z -254.8..-250.2
  const dz = -252.6, dw = 1.3;
  K.wall('z', x0, t, z0, z1, 0, h, M.stone, [[dz - dw / 2, dz + dw / 2]], M.stoneDark, 2.3);              // 西墙 + 门洞
  K.wall('z', x1, t, z0, z1, 0, h, M.stone);
  K.wall('x', z0, t, x0, x1, 0, h, M.stone);
  K.wall('x', z1, t, x0, x1, 0, h, M.stone, [[994.5, 995.8]], M.stoneDark, 1.25);                          // 南墙小窗洞（窗台 1.25m）
  K.box(994.3, 996.0, 0.30, 1.25, z1 - 0.16, z1 + 0.04, K.mat(0x151b22), true);                              // 窗台挡板（防钻）
  K.box(994.3, 996.0, 0.0, 0.30, z1 - 0.16, z1 + 0.02, M.stone, false);
  K.box(x0 - 0.25, x1 + 0.25, h, h + 0.24, z0 - 0.25, z1 + 0.25, M.stoneDark, true);                          // 顶板（可踩）
  K.box(x0 - 0.18, x1 + 0.18, h + 0.24, h + 0.42, z0 - 0.18, z0 - 0.02, M.stone, false);                      // 前檐
  K.plane((x0 + x1) / 2, 0.02, (z0 + z1) / 2, x1 - x0 - 0.3, z1 - z0 - 0.3, 0, -Math.PI / 2, K.mat(0x3a3f45, { rough: 0.9 }));
  // 室内：登记台 + 电台桌 + 储物柜 + 吊灯
  P.counter(K, 995.4, 997.1, z0 + 0.6, z0 + 3.2, 1.04, 0x3a424c, 0x8592a0);
  K.box(996.35, 997.1, 1.10, 1.55, z0 + 1.3, z0 + 2.3, K.mat(0x1e242b), false);                             // 登记终端
  K.plane(996.34, 1.34, z0 + 1.8, 0.42, 0.34, -Math.PI / 2, 0, K.basic(0xffe28a));
  P.table(K, 993.6, z0 + 0.9, 1.0, 0.6, 0.8, K.mat(0x3f3a33));
  K.box(993.2, 993.8, 0.8, 1.1, z0 + 0.66, z0 + 0.96, K.mat(0x2a2f36), false);                              // 电台
  K.cyl(993.5, z0 + 0.52, 0.02, 0.02, 0.8, 1.9, K.mat(0x9aa2ab, { metal: 0.7 }), 6, false);                  // 电台天线
  K.box(x0 + 0.3, x0 + 0.66, 0, 1.9, z1 - 1.9, z1 - 0.7, K.mat(0x46505a, { metal: 0.4 }), true);            // 储物柜
  for (let i = 0; i < 3; i++) K.box(x0 + 0.655, x0 + 0.67, 0.25 + i * 0.55, 0.6 + i * 0.55, z1 - 1.84, z1 - 0.76, K.mat(0x2d353d), false);
  K.plane((x0 + x1) / 2, 0.05, z0 + 1.6, 2.2, 1.4, 0, -Math.PI / 2, K.mat(0x4a3a2c, { rough: 0.95 }));
  K.box((x0 + x1) / 2 - 0.7, (x0 + x1) / 2 + 0.7, h - 0.16, h - 0.08, z0 + 1.7, z0 + 1.86, K.basic(0xfff0c8), false);
  K.light((x0 + x1) / 2, h - 0.45, z0 + 1.85, 0xffd9a0, 9, 10);
  K.sign('雾隐岛检查站', 'FOGHOLD CHECKPOINT · 通关登记', '#ffd84d', x0 - 0.16, 2.55, (z0 + z1) / 2 - 0.2, -Math.PI / 2, 2.6, 0.62);
  for (const f of [[995.5, 1.9, z1 + 0.02], [995.5, 1.9, z0 - 0.02]]) { K.glow(f[0], f[1], f[2], 1.0, 1.3, f[2] > 0 ? 0 : Math.PI, 0xffc77a); st.glow++; }
  // 战利品 / NPC / 登记
  map.lootSpots.push({ id: 'zb_fg_drawer3', kind: 'drawer', x: 994.2, z: z0 + 1.0, y: 0.0, yaw: Math.PI, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_tool3', kind: 'toolbox', x: 994.1, z: z1 - 0.9, y: 0.0, yaw: 0, region: 'port' });
  map.npcSpots.push({ x: 995.3, z: z0 + 3.8, y: 0.0, yaw: Math.PI, kind: 'stand', roleName: '雾隐岛边检员' });
  st.loot += 2; st.npc += 1;
  d.buildings.push({ id: 'fg_gate', name: '雾隐岛检查站岗亭', zone: 'foghold', kind: 'booth', x0, z0, x1, z1, h: h + 0.42, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, door: { x: x0, z: dz, side: 'west' }, inside: { x: x0 + 1.3, z: dz }, rooms: 1 });
  st.buildings++; st.fogplay++; st.rooms++; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  return d.buildings[d.buildings.length - 1];
}

// 民居外壳：空心四墙 + 门洞 + 四坡屋顶 + 暖光窗 + 招牌（返回壳信息）
function hollowHouse(K, M, o) {
  const { cx, cz, w, d, h, door } = o; const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, t = 0.32, dw = 1.9, dwH = 2.35;
  const gaps = { north: [], south: [], east: [], west: [] };
  let doorW;
  if (door.side === 'east') { gaps.east.push([door.at - dw / 2, door.at + dw / 2]); doorW = { x: x1, z: door.at, nx: 1, nz: 0 }; }
  else if (door.side === 'west') { gaps.west.push([door.at - dw / 2, door.at + dw / 2]); doorW = { x: x0, z: door.at, nx: -1, nz: 0 }; }
  else if (door.side === 'south') { gaps.south.push([door.at - dw / 2, door.at + dw / 2]); doorW = { x: door.at, z: z1, nx: 0, nz: 1 }; }
  else { gaps.north.push([door.at - dw / 2, door.at + dw / 2]); doorW = { x: door.at, z: z0, nx: 0, nz: -1 }; }
  K.wall('x', z0, t, x0, x1, 0, h, o.wall, gaps.north, M.stoneDark, dwH);
  K.wall('x', z1, t, x0, x1, 0, h, o.wall, gaps.south, M.stoneDark, dwH);
  K.wall('z', x0, t, z0, z1, 0, h, o.wall, gaps.west, M.stoneDark, dwH);
  K.wall('z', x1, t, z0, z1, 0, h, o.wall, gaps.east, M.stoneDark, dwH);
  // 门框（装饰）
  if (door.side === 'east' || door.side === 'west') { for (const s of [-1, 1]) K.box(doorW.x - 0.09, doorW.x + 0.09, 0, dwH, door.at + s * (dw / 2 + 0.07) - 0.07, door.at + s * (dw / 2 + 0.07) + 0.07, M.wood, false); K.box(doorW.x - 0.14, doorW.x + 0.14, dwH, dwH + 0.14, door.at - dw / 2 - 0.2, door.at + dw / 2 + 0.2, M.wood, false); }
  else { for (const s of [-1, 1]) K.box(door.at + s * (dw / 2 + 0.07) - 0.07, door.at + s * (dw / 2 + 0.07) + 0.07, 0, dwH, doorW.z - 0.09, doorW.z + 0.09, M.wood, false); K.box(door.at - dw / 2 - 0.2, door.at + dw / 2 + 0.2, dwH, dwH + 0.14, doorW.z - 0.14, doorW.z + 0.14, M.wood, false); }
  // 地面 / 天花板
  K.plane(cx, 0.025, cz, w - t * 2, d - t * 2, 0, -Math.PI / 2, K.mat(o.floor || 0x3b332a, { rough: 0.95 }));
  K.plane(cx, h - 0.06, cz, w - t * 2, d - t * 2, 0, Math.PI / 2, K.mat(0x241f1a, { rough: 0.95 }));
  for (let i = 0; i < 3; i++) K.box(cx - w / 2 + 0.6, cx + w / 2 - 0.6, h - 0.2, h - 0.08, cz - 0.9 + i * 0.9 - 0.07, cz - 0.9 + i * 0.9 + 0.07, M.wood, false);   // 房梁
  // 屋顶
  if (o.flat) {
    K.box(x0 - 0.3, x1 + 0.3, h, h + 0.32, z0 - 0.3, z1 + 0.3, M.stoneDark, true);
    for (const [a, b] of [[x0 - 0.3, x1 + 0.3]]) { K.box(a, b, h + 0.32, h + 0.52, z0 - 0.3, z0 - 0.12, M.stone, false); K.box(a, b, h + 0.32, h + 0.52, z1 + 0.12, z1 + 0.3, M.stone, false); }
  } else {
    const c = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * 1.06, o.roofH || 3.0, 4), o.roof || M.roof); c.position.set(cx, h + (o.roofH || 3.0) / 2, cz); c.rotation.y = Math.PI / 4; c.castShadow = true; K.g.add(c); K.meshes++; K.tris += 8;
    map_addBoxRoof(K, x0 - 0.35, x1 + 0.35, h, h + 0.22, z0 - 0.35, z1 + 0.35);
  }
  // 发光窗（三面，暖光 / 冷光交替）—— 与改造前的石楼夜景一致
  const sides = [['north', z0, x0, x1, 0], ['south', z1, x0, x1, 1], ['east', x1, z0, z1, 2], ['west', x0, z0, z1, 3]];
  for (const [sd, pos, a0, a1, si] of sides) {
    const span = a1 - a0; const n = Math.max(1, Math.floor(span / 3.3));
    for (let k = 0; k < n; k++) {
      const c = a0 + (k + 0.5) * span / n; if (gaps[sd].some(g2 => c > g2[0] - 0.9 && c < g2[1] + 0.9)) continue;
      const yy = Math.min(2.2, h - 1.6); if (yy < 1.2) continue;
      const warm = (k + si) % 3 === 0;
      const off = (sd === 'north' || sd === 'west') ? -0.04 : 0.04;
      if (sd === 'north' || sd === 'south') { K.glow(c, yy, pos + off, 0.9, 1.25, off > 0 ? 0 : Math.PI, warm ? 0xffc77a : 0x8fe3ff); K.box(c - 0.52, c + 0.52, yy - 0.72, yy - 0.62, pos - 0.07, pos + 0.07, M.stoneDark, false); }
      else { K.glow(pos + off, yy, c, 0.9, 1.25, off > 0 ? Math.PI / 2 : -Math.PI / 2, warm ? 0xffc77a : 0x8fe3ff); K.box(pos - 0.07, pos + 0.07, yy - 0.72, yy - 0.62, c - 0.52, c + 0.52, M.stoneDark, false); }
    }
  }
  // 招牌（门上方外侧）
  const sw = Math.min(w * 0.56, 4.4);
  if (doorW.nx) K.sign(o.name, o.sub, o.color || '#ffd84d', doorW.x + doorW.nx * 0.16, Math.min(h - 0.55, 3.05), doorW.z, doorW.nx > 0 ? Math.PI / 2 : -Math.PI / 2, sw, sw * 0.26);
  else K.sign(o.name, o.sub, o.color || '#ffd84d', doorW.x, Math.min(h - 0.55, 3.05), doorW.z + doorW.nz * 0.16, doorW.nz > 0 ? 0 : Math.PI, sw, sw * 0.26);
  // 门口踏板
  if (doorW.nx) K.box(doorW.x + doorW.nx * 0.05 - 0.28, doorW.x + doorW.nx * 0.05 + 0.28, 0, 0.05, doorW.z - dw / 2, doorW.z + dw / 2, M.stoneDark, false);
  else K.box(doorW.x - dw / 2, doorW.x + dw / 2, 0, 0.05, doorW.z + doorW.nz * 0.05 - 0.28, doorW.z + doorW.nz * 0.05 + 0.28, M.stoneDark, false);
  return { x0, x1, z0, z1, t, doorW, dw, inside: { x: doorW.x - doorW.nx * 1.6, z: doorW.z - doorW.nz * 1.6 } };
}
function map_addBoxRoof(K, x0, x1, y0, y1, z0, z1) { K.map.addBox(x0, y0, z0, x1, y1, z1, 'concrete'); K.cols++; }

// 忘川镇 6 间民居（原来 6 个实心方块 → 现在全部可进入，每间不同功能）
export function buildFogholdTown(map, g, M) {
  const K = KIT(map, g); const d = zbData(map); const st = d.stats;
  const T = { x: 1040, z: -222 };
  const houses = [
    { id: 'fg_house_fisher', name: '潮汐渔夫的家', sub: 'FISHER\'S COTTAGE', color: '#7be0ff', cx: T.x - 18, cz: T.z - 4, w: 10, d: 8, h: 5.4, roof: M.roofRed, roofH: 2.8, door: { side: 'east', at: T.z - 4 - 0.4 }, wall: M.stone },
    { id: 'fg_house_inn', name: '忘川酒馆', sub: 'WANG CHUAN TAVERN · 热汤 / 烈酒', color: '#ffd34a', cx: T.x - 4, cz: T.z + 14, w: 9, d: 9, h: 6.2, roof: M.roof, roofH: 3.2, door: { side: 'north', at: T.x - 4 }, wall: M.stone },
    { id: 'fg_house_tackle', name: '忘川渔具铺', sub: 'TACKLE & NETS', color: '#7be0ff', cx: T.x + 16, cz: T.z + 6, w: 11, d: 8, h: 5.0, roof: M.roofRed, roofH: 3.0, door: { side: 'north', at: T.x + 16 }, wall: M.stoneWet },
    { id: 'fg_house_warden', name: '守夜人的小屋', sub: 'NIGHT WATCH', color: '#ffd84d', cx: T.x + 20, cz: T.z - 14, w: 8, d: 8, h: 6.8, roof: M.roof, roofH: 3.4, door: { side: 'west', at: T.z - 14 }, wall: M.stone },
    { id: 'fg_house_store', name: '忘川杂货铺', sub: 'GROCERY', color: '#ffd34a', cx: T.x - 20, cz: T.z + 16, w: 8, d: 7, h: 4.6, roof: M.roof, roofH: 2.6, door: { side: 'east', at: T.z + 16 }, wall: M.stoneWet },
    { id: 'fg_house_market', name: '忘川渔市仓', sub: 'FISH MARKET DEPOT', color: '#ffd84d', cx: T.x + 2, cz: T.z - 18, w: 12, d: 7, h: 6.0, roof: M.roofRed, flat: true, door: { side: 'south', at: T.x + 2 }, wall: M.stone },
  ];
  for (const o of houses) {
    const shell = hollowHouse(K, M, o); const { x0, x1, z0, z1 } = shell; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const reg = { id: o.id, name: o.name, zone: 'foghold', kind: 'house', x0: r2(x0), z0: r2(z0), x1: r2(x1), z1: r2(z1), h: o.h, cx, cz, door: { x: shell.doorW.x, z: shell.doorW.z, side: o.door.side }, inside: { x: r2(shell.inside.x), z: r2(shell.inside.z) }, rooms: 1 };
    d.buildings.push(reg);
    // ── 每间屋的室内陈设 ──
    if (o.id === 'fg_house_fisher') {
      K.box(x0 + 0.4, x1 - 0.4, 0.02, 0.06, z0 + 0.4, z1 - 0.4, K.mat(0x4a3a2c), false);
      P.bed(K, x0 + 1.6, z0 + 1.5, 0, 0x3f5a6a);
      P.table(K, cx + 0.4, z0 + 1.5, 1.4, 0.8); P.stool(K, cx + 0.4, z0 + 2.35);
      P.barrel(K, x0 + 0.8, z1 - 1.2, 0.42, 1.0, 0x5a4636); P.barrel(K, x0 + 1.65, z1 - 0.9, 0.36, 0.85, 0x4a3a2c);
      P.crate(K, cx - 1.2, z1 - 1.0, 0.85, 0.7, 0x8a6a42);
      P.netRack(K, cx - 0.2, z1 - 1.6, 0, 2.6);
      K.box(x1 - 2.6, x1 - 1.4, 0.1, 0.9, z1 - 1.0, z1 - 0.42, K.mat(0x3b332a), true);                 // 鱼篓箱
      K.box(x1 - 2.55, x1 - 1.45, 0.9, 0.96, z1 - 0.98, z1 - 0.44, K.mat(0x7a8a99), false);
      P.lamp(K, cx, 2.5, cz, 0xffd9a0, true, 11, 15);
      map.lootSpots.push({ id: 'zb_fg_drawer1', kind: 'drawer', x: cx + 0.4, z: z0 + 2.0, y: 0.02, yaw: 0, region: 'port' });
      map.npcSpots.push({ x: 1020.9, z: -226.8, y: 0.0, yaw: 1.4, kind: 'stand', roleName: '忘川渔夫·阿潮' });
      st.loot++; st.npc++;
      reg.loot = ['zb_fg_drawer1']; reg.npc = ['忘川渔夫·阿潮'];
    } else if (o.id === 'fg_house_inn') {
      // 吧台（东侧靠墙）+ 酒瓶架 + 2 张桌 + 长凳 + 酒桶
      P.counter(K, x1 - 2.9, x1 - 1.5, cz - 2.4, cz + 3.2, 1.06, 0x3f2f22, 0x8a6a44);
      P.shelf(K, x1 - 0.55, cz + 0.4, 4.6, 0.45, 2.5, Math.PI / 2, 0x3a2a1e);
      P.table(K, cx - 1.6, cz - 2.2, 1.5, 0.9); P.bench(K, cx - 1.6, cz - 3.05, 1.6, 0); P.stool(K, cx - 1.6, cz - 1.3);
      P.table(K, cx - 1.4, cz + 1.8, 1.4, 0.85); P.stool(K, cx - 2.1, cz + 1.8); P.stool(K, cx - 0.7, cz + 1.8);
      P.barrel(K, x0 + 0.9, z1 - 1.2, 0.44, 1.1, 0x5a3a2a); P.barrel(K, x0 + 0.95, z1 - 2.1, 0.38, 0.9, 0x4a3020);
      K.box(x0 + 0.5, x0 + 1.5, 0.55, 0.62, z0 + 1.2, z0 + 2.2, K.mat(0x5a4636), false);               // 角落小桌
      P.lamp(K, cx - 0.2, 2.7, cz - 1.2, 0xffc77a, false, 0); P.lamp(K, cx + 0.6, 2.7, cz + 1.6, 0xffc77a, true, 14, 17);
      K.box(cx + 0.02, cx + 0.16, 2.1, 2.7, cz + 0.2, cz + 0.34, K.basic(0xffb85a), false);
      map.lootSpots.push({ id: 'zb_fg_drawer2', kind: 'drawer', x: x1 - 2.3, z: cz - 2.98, y: 0.02, yaw: 0, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_safe3', kind: 'safe', x: 1032.4, z: z0 + 0.8, y: 0.02, yaw: 0, region: 'port' });
      map.npcSpots.push({ x: 1036.3, z: -207.8, y: 0.0, yaw: -Math.PI / 2, kind: 'stand', roleName: '酒馆老板·老陈' });
      d.points.push({ id: 'zb_fg_inn', name: '忘川酒馆吧台', icon: '🍲', x: r2(1036.3), y: 0, z: -206.4, r: 2.1, zone: 'foghold', title: '忘川酒馆 · 吧台', lines: ['「雾夜行船，先喝碗热汤再走。」', '今日供应：忘川鱼汤 $3 · 自酿米酒 $2 · 烤鱼干 $2', '灶上一直温着汤，汤勺就搭在锅沿上。'], action: { label: '🍲 喝一碗忘川鱼汤（$3 · +18 HP）', cost: 3, heal: 18, cd: 45 }, done: '🍲 热汤下肚，浑身暖了 +18 HP' });
      st.loot += 2; st.npc++;
      reg.loot = ['zb_fg_drawer2', 'zb_fg_safe3']; reg.npc = ['酒馆老板·老陈']; reg.rooms = 1;
    } else if (o.id === 'fg_house_tackle') {
      P.counter(K, x0 + 0.9, x0 + 4.2, z0 + 0.65, z0 + 1.45, 1.04, 0x3f3125, 0x8a6a44);
      P.shelf(K, x0 + 0.62, cz + 1.2, 4.4, 0.5, 2.4, Math.PI / 2, 0x3a2c20);
      P.shelf(K, x1 - 0.62, cz - 0.6, 5.0, 0.5, 2.4, Math.PI / 2, 0x3a2c20);
      P.netRack(K, cx + 1.2, z1 - 1.1, 0, 3.2);
      for (let i = 0; i < 3; i++) K.cyl(cx - 1.6 + i * 0.75, z1 - 1.3, 0.26, 0.26, 0.02, 0.18, K.mat([0xc9b27a, 0x9aa38a, 0xb08a5a][i]), 12, false);    // 缆绳卷
      P.crate(K, cx - 2.6, z1 - 2.0, 0.9, 0.8); P.crate(K, cx + 2.9, z0 + 2.2, 0.8, 0.7, 0x7a5a3a);
      for (let i = 0; i < 3; i++) K.cyl(cx + 1.0 + i * 0.5, z0 + 1.0, 0.03, 0.03, 0.1, 2.9, K.mat(0x5a4636), 6, false);  // 竖着的鱼竿
      P.lamp(K, cx, 2.4, cz, 0xffd9a0, true, 12, 16);
      map.lootSpots.push({ id: 'zb_fg_tool1', kind: 'toolbox', x: x0 + 1.2, z: z0 + 2.3, y: 0.02, yaw: Math.PI / 2, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_tool2', kind: 'toolbox', x: x1 - 1.2, z: z0 + 1.3, y: 0.02, yaw: 0, region: 'port' });
      map.npcSpots.push({ x: x0 + 3.6, z: z0 + 2.4, y: 0.0, yaw: 0.4, kind: 'stand', roleName: '渔具铺老板·阿海' });
      st.loot += 2; st.npc++;
      reg.loot = ['zb_fg_tool1', 'zb_fg_tool2']; reg.npc = ['渔具铺老板·阿海'];
    } else if (o.id === 'fg_house_warden') {
      P.bed(K, x0 + 1.6, z0 + 1.4, 0, 0x4a4a5a);
      P.deskPC(K, cx + 0.9, z0 + 1.2, 0, 0xffc77a);
      P.shelf(K, x1 - 0.62, cz + 1.4, 3.4, 0.45, 2.5, Math.PI / 2, 0x3a2c20);
      P.table(K, cx - 0.2, z1 - 1.6, 1.4, 0.8); P.stool(K, cx - 0.2, z1 - 2.5);
      K.box(x0 + 0.5, x0 + 1.5, 0, 2.0, z1 - 1.3, z1 - 0.5, K.mat(0x3a434e, { metal: 0.4 }), true);     // 装备柜
      P.barrel(K, x1 - 0.9, z0 + 1.0, 0.34, 0.85, 0x4a3a2c);
      P.lamp(K, cx, 2.9, cz + 0.2, 0xffd9a0, true, 13, 16);
      map.lootSpots.push({ id: 'zb_fg_file1', kind: 'filecab', x: x0 + 1.0, z: z1 - 1.9, y: 0.02, yaw: 0, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_safe1', kind: 'safe', x: x1 - 1.1, z: z1 - 0.95, y: 0.02, yaw: 0, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_mil4', kind: 'military', x: x1 - 0.95, z: z0 + 1.9, y: 0.02, yaw: -Math.PI / 2, region: 'port' });
      map.npcSpots.push({ x: cx - 1.0, z: cz + 0.4, y: 0.0, yaw: 0.9, kind: 'stand', roleName: '守夜人·老钟' });
      st.loot += 3; st.npc++;
      reg.loot = ['zb_fg_file1', 'zb_fg_safe1', 'zb_fg_mil4']; reg.npc = ['守夜人·老钟'];
    } else if (o.id === 'fg_house_store') {
      P.shelf(K, x0 + 0.62, cz - 0.2, 4.0, 0.5, 2.2, Math.PI / 2, 0x3a2c20);
      P.shelf(K, cx + 1.2, z0 + 0.58, 3.2, 0.5, 2.2, 0, 0x3a2c20);
      P.counter(K, x1 - 2.0, x1 - 0.55, z1 - 2.6, z1 - 0.7, 1.0, 0x41352a, 0x8a6a44);
      P.crate(K, cx - 0.6, cz + 1.0, 0.85, 0.75, 0x8a6a42); P.crate(K, cx - 0.5, z0 + 2.4, 0.75, 0.95, 0x9a7a4a);
      P.lamp(K, cx, 2.3, cz, 0xffd9a0, true, 11, 15);
      map.lootSpots.push({ id: 'zb_fg_med1', kind: 'medcab', x: x1 - 0.75, z: z0 + 1.3, y: 0.02, yaw: -Math.PI / 2, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_drawer4', kind: 'drawer', x: 1021.4, z: z1 - 0.75, y: 0.02, yaw: Math.PI, region: 'port' });
      map.npcSpots.push({ x: x1 - 2.4, z: z1 - 1.6, y: 0.0, yaw: Math.PI, kind: 'stand', roleName: '杂货铺掌柜·三婶' });
      st.loot += 2; st.npc++;
      reg.loot = ['zb_fg_med1', 'zb_fg_drawer4']; reg.npc = ['杂货铺掌柜·三婶'];
    } else {   // 渔市仓
      for (let i = 0; i < 4; i++) K.box(x0 + 1.0 + i * 2.5, x0 + 2.6 + i * 2.5, 0, 0.72, z0 + 0.8, z0 + 1.7, K.mat(0x3f5566), true, 'wood');   // 鱼槽（冰台）
      for (let i = 0; i < 4; i++) K.box(x0 + 1.05 + i * 2.5, x0 + 2.55 + i * 2.5, 0.72, 0.78, z0 + 0.85, z0 + 1.65, K.mat(0xbfe6f2, { rough: 0.3 }), false);
      for (let i = 0; i < 3; i++) K.box(x1 - 3.2 + i * 1.05, x1 - 2.4 + i * 1.05, 0, 0.62, z1 - 2.1, z1 - 1.1, K.mat(0x6a5a44), true);  // 鱼箱
      K.box(x0 + 0.7, x0 + 1.75, 0, 1.05, z1 - 1.5, z1 - 0.75, K.mat(0x5a4636), true);                   // 工作台
      P.barrel(K, cx + 1.6, z1 - 1.1, 0.4, 1.0, 0x4a3a2c); P.barrel(K, cx + 2.5, z1 - 1.15, 0.36, 0.9, 0x4a3a2c);
      P.lamp(K, cx - 2.2, 2.9, cz, 0xbfe6ff, false, 0); P.lamp(K, cx + 1.8, 2.9, cz, 0xbfe6ff, true, 13, 18);
      for (let i = 0; i < 4; i++) K.cyl(cx - 3.0 + i * 1.5, cz - 0.3, 0.02, 0.02, 2.95, 3.4, K.mat(0x9aa2aa, { metal: 0.6 }), 5, false);
      map.lootSpots.push({ id: 'zb_fg_mat1', kind: 'matpile', x: x1 - 1.1, z: z0 + 0.9, y: 0.02, yaw: 0, region: 'port' });
      map.lootSpots.push({ id: 'zb_fg_mil5', kind: 'military', x: 1040.2, z: z1 - 0.75, y: 0.02, yaw: Math.PI, region: 'port' });
      map.npcSpots.push({ x: cx - 1.4, z: cz + 0.9, y: 0.0, yaw: 0.2, kind: 'stand', roleName: '渔市鱼贩·阿浪' });
      st.loot += 2; st.npc++;
      reg.loot = ['zb_fg_mat1', 'zb_fg_mil5']; reg.npc = ['渔市鱼贩·阿浪'];
    }
    st.buildings++; st.fogplay++; st.rooms++; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }
  return d.buildings.filter(b => b.zone === 'foghold');
}

// 潮汐修道院 · 主堂（13×18m，空心拱顶大厅：侧门×2、列柱、长椅、祭坛、彩窗、吊灯；屋顶平台保持 y=3.4 可走）
export function buildFogholdAbbey(map, g, M) {
  const K = KIT(map, g); const d = zbData(map); const st = d.stats;
  const A = { x: 1118, z: -392 }; const x0 = A.x - 13, x1 = A.x + 13, z0 = A.z - 9, z1 = A.z + 9, h = 3.4, t = 0.6; const wallH = 3.16;
  const dW = -392, dE = -388;   // 西门（正对镇来路）/ 东门
  K.wall('z', x0 + t / 2, t, z0, z1, 0, wallH, M.stone, [[dW - 1.15, dW + 1.15]], M.stoneDark, 2.5);
  K.wall('z', x1 - t / 2, t, z0, z1, 0, wallH, M.stone, [[dE - 1.05, dE + 1.05]], M.stoneDark, 2.5);
  K.wall('x', z0 + t / 2, t, x0, x1, 0, wallH, M.stone);
  // 南墙：中段装饰大门（不开洞）+ 两侧彩窗，实体墙（前石阶 1.7m 是剧情「二段跳上屋顶」的台阶，保持不动）
  K.wall('x', z1 - t / 2, t, x0, x1, 0, wallH, M.stone);
  K.box(A.x - 1.8, A.x + 1.8, 0, 2.6, z1 - 0.10, z1 + 0.04, M.wood, false);
  K.box(A.x - 1.9, A.x + 1.9, 2.6, 2.78, z1 - 0.12, z1 + 0.06, M.gold, false);
  K.box(A.x - 0.05, A.x + 0.05, 0, 2.6, z1 + 0.02, z1 + 0.08, K.mat(0x2a1f14), false);
  // 屋顶平台（保持 y=3.4 顶面：任务碎片 f1 在屋顶 y=3.4+0.9）
  K.box(x0 - 0.5, x1 + 0.5, 3.04, h, z0 - 0.5, z1 + 0.5, M.stoneDark, true);
  K.box(x0 - 0.5, x1 + 0.5, h, h + 0.02, z0 - 0.5, z1 + 0.5, K.mat(0x39424e), false);
  // 室内地面：石板 + 中殿红毯
  K.plane(A.x, 0.03, A.z, x1 - x0 - t * 2, z1 - z0 - t * 2, 0, -Math.PI / 2, K.mat(0x3a4048, { rough: 0.9 }));
  K.plane(A.x, 0.045, A.z - 0.5, 3.0, 14.0, 0, -Math.PI / 2, K.mat(0x5a2328, { rough: 0.95 }));
  // 列柱 ×4（带碰撞）
  for (const [px, pz] of [[1113.6, -397.6], [1122.4, -397.6], [1113.6, -389.0], [1122.4, -389.0]]) {
    K.cyl(px, pz, 0.42, 0.46, 0, 2.9, M.stone, 12, false); K.map.addBox(px - 0.4, 0, pz - 0.4, px + 0.4, 3.0, pz + 0.4, 'concrete'); K.cols++;
    K.box(px - 0.55, px + 0.55, 0, 0.28, pz - 0.55, pz + 0.55, M.stoneDark, false); K.box(px - 0.55, px + 0.55, 2.86, 3.1, pz - 0.55, pz + 0.55, M.stoneDark, false);
  }
  // 长椅（左右各 4 排，面朝祭坛/北）
  for (let i = 0; i < 4; i++) { const bz = -386.2 - i * 2.25; P.bench(K, 1110.2, bz, 5.2, 0, 0x3e2f24); P.bench(K, 1125.6, bz, 5.2, 0, 0x3e2f24); }
  // 祭坛（北端，踏步台 0.16m）
  K.box(A.x - 4.2, A.x + 4.2, 0, 0.16, -400.4, -397.4, M.stoneDark, true); K.cols += 0;
  P.table(K, A.x, -398.7, 3.2, 1.0, 1.08, M.stone);
  K.box(A.x - 1.7, A.x + 1.7, 1.08, 1.14, -399.25, -398.15, K.mat(0x7a1f24, { rough: 0.9 }), false);
  for (const sx of [-1.25, -0.8, 0.8, 1.25]) { K.cyl(A.x + sx, -398.7, 0.04, 0.05, 1.14, 1.5, M.gold, 8, false); K.sphere(A.x + sx, 1.56, -398.7, 0.07, K.basic(0xffd27a), 8); }
  K.sphere(A.x, 1.42, -398.7, 0.22, M.gold, 14); K.cyl(A.x, -398.7, 0.12, 0.16, 1.14, 1.24, M.gold, 10, false);
  // 彩窗（西墙 3 扇 + 南墙 4 扇，发光几何纹样）
  const gcol = [0x4fc3ff, 0xff6b8a, 0xffd34a, 0x9a7bff, 0x6bffb0];
  for (let i = 0; i < 3; i++) { const wz = -397.8 + i * 5.0; K.glow(x0 + t - 0.02, 1.75, wz, 1.2, 2.3, Math.PI / 2, gcol[i]); K.glow(x0 + t - 0.015, 2.35, wz, 0.7, 0.9, Math.PI / 2, 0xffe2a0); K.box(x0 + t - 0.10, x0 + t, 0.52, 0.6, wz - 0.75, wz + 0.75, M.stoneDark, false); }
  for (const wx of [1109.4, 1113.4, 1122.4, 1126.2]) { K.glow(wx, 1.85, z1 - t + 0.02, 1.2, 2.2, Math.PI, gcol[(wx | 0) % 5]); }
  // 外立面暖光窗（夜景识别度）
  for (const wx of [1109.4, 1113.4, 1122.4, 1126.2]) { K.glow(wx, 1.9, z1 + 0.03, 1.1, 1.9, 0, 0xffc77a); K.glow(wx, 1.9, z0 - 0.03, 1.1, 1.8, Math.PI, 0xffc77a); }
  for (const wz of [-398.0, -387.4]) K.glow(x0 - 0.03, 1.85, wz, 1.0, 1.9, -Math.PI / 2, 0xffc77a);
  for (const wz of [-398.0, -384.6]) K.glow(x1 + 0.03, 1.85, wz, 1.0, 1.9, Math.PI / 2, 0xffc77a);
  K.glow(A.x, 2.6, z1 - t + 0.02, 1.5, 1.0, Math.PI, 0xffe2a0);
  // 吊灯 ×2（铁链 + 灯环 + 烛焰，1 盏点光）
  for (const [lx, lz, lit] of [[A.x, -393.2, true], [A.x, -398.2, false]]) {
    K.cyl(lx, lz, 0.02, 0.02, 2.2, 3.06, K.mat(0x22262c, { metal: 0.6 }), 5, false);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 18), M.gold); ring.position.set(lx, 2.2, lz); ring.rotation.x = Math.PI / 2; K.g.add(ring); K.meshes++;
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; K.sphere(lx + Math.cos(a) * 0.55, 2.34, lz + Math.sin(a) * 0.55, 0.07, K.basic(0xffd27a), 8); }
    if (lit) K.light(lx, 2.05, lz, 0xffca80, 26, 32);
  }
  // 侧门门框
  for (const [dx, dw] of [[x0 + t / 2, dW], [x1 - t / 2, dE]]) { for (const s of [-1, 1]) K.box(dx - 0.36, dx + 0.36, 0, 2.55, dw + s * 1.2 - 0.1, dw + s * 1.2 + 0.1, M.stoneDark, false); K.box(dx - 0.38, dx + 0.38, 2.55, 2.8, dw - 1.35, dw + 1.35, M.stoneDark, false); }
  K.sign('潮汐修道院', 'TIDE ABBEY · 侧门', '#7be0ff', x0 - 0.14, 2.95, dW, -Math.PI / 2, 3.0, 0.72);
  K.light(x0 - 1.8, 2.8, dW, 0xffd9a0, 12, 16); K.light(x1 + 1.8, 2.8, dE, 0xffd9a0, 10, 14);
  K.sign('潮汐修道院 · 东侧门', 'TIDE ABBEY', '#7be0ff', x1 + 0.14, 2.95, dE, Math.PI / 2, 3.0, 0.72);
  // 战利品 / NPC / 交互（烛台祈祷）
  map.lootSpots.push({ id: 'zb_fg_safe2', kind: 'safe', x: 1114.1, z: -398.9, y: 0.16, yaw: 0, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_drawer5', kind: 'drawer', x: 1107.1, z: -398.9, y: 0.0, yaw: Math.PI / 2, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_med2', kind: 'medcab', x: 1129.2, z: -384.6, y: 0.0, yaw: -Math.PI / 2, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_tool4', kind: 'toolbox', x: 1106.6, z: -384.6, y: 0.0, yaw: Math.PI / 2, region: 'port' });
  map.npcSpots.push({ x: A.x - 0.9, z: -394.4, y: 0.0, yaw: Math.PI, kind: 'stand', roleName: '修道院执事·莫里斯' });
  K.cyl(A.x - 1.8, -397.5, 0.34, 0.4, 1.14, 1.25, M.gold, 10, false);
  K.cyl(A.x - 1.8, -397.5, 0.07, 0.08, 1.25, 1.95, K.mat(0x3a2a1a), 8, false); K.sphere(A.x - 1.8, 2.02, -397.5, 0.08, K.basic(0xffd27a), 8);
  d.points.push({ id: 'zb_fg_abbey', name: '修道院烛台', icon: '🕯', x: A.x - 1.9, y: 0.16, z: -396.3, r: 2.1, zone: 'foghold', title: '潮汐修道院 · 祭坛烛台', lines: ['彩窗把潮声滤成细碎的光，落在祭坛前的石阶上。', '「愿潮水记得每一个出海的人。」', '你在烛台前点亮一截白烛，静立片刻。'], action: { label: '🕯 点烛祈祷（+10 HP）', heal: 10, cd: 60 }, done: '🕯 烛火轻摇，心神安定 +10 HP' });
  st.loot += 4; st.npc += 1;
  d.buildings.push({ id: 'fg_abbey', name: '潮汐修道院主堂', zone: 'foghold', kind: 'hall', x0: r2(x0), z0: r2(z0), x1: r2(x1), z1: r2(z1), h: h + 0.02, cx: A.x, cz: A.z, door: { x: r2(x0), z: dW, side: 'west' }, doors: [{ x: r2(x0), z: dW, side: 'west' }, { x: r2(x1), z: dE, side: 'east' }], inside: { x: A.x, z: A.z }, rooms: 1, loot: ['zb_fg_safe2', 'zb_fg_drawer5', 'zb_fg_med2', 'zb_fg_tool4'], npc: ['修道院执事·莫里斯'] });
  st.buildings++; st.fogplay++; st.rooms++; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  return d.buildings[d.buildings.length - 1];
}

// 沉没档案馆（22×16m、高 9.5m 空心高厅：高书架两列 + 阅览桌 + 档案柜 + 半沉水面 + 馆藏检索台；屋顶平台保持 y=9.5）
export function buildFogholdArchive(map, g, M) {
  const K = KIT(map, g); const d = zbData(map); const st = d.stats;
  const R = { x: 1258, z: -232 }; const x0 = R.x - 11, x1 = R.x + 11, z0 = R.z - 8, z1 = R.z + 8, h = 9.5, t = 0.7, wallH = 9.2;
  const dS = R.x, dW = -236.2;
  K.wall('x', z1 - t / 2, t, x0, x1, 0, wallH, M.stoneWet, [[dS - 1.6, dS + 1.6]], M.stoneDark, 3.0);   // 南墙：正门 3.2m（对着列柱门廊）
  K.wall('x', z0 + t / 2, t, x0, x1, 0, wallH, M.stoneWet);
  K.wall('z', x0 + t / 2, t, z0, z1, 0, wallH, M.stoneWet, [[dW - 1.0, dW + 1.0]], M.stoneDark, 2.5);      // 西墙：侧门 2.0m
  K.wall('z', x1 - t / 2, t, z0, z1, 0, wallH, M.stoneWet);
  K.box(x0 - 0.4, x1 + 0.4, wallH, h, z0 - 0.4, z1 + 0.4, M.stoneDark, true);                              // 屋面板（顶面 y=9.5）
  K.box(x0 - 0.4, x1 + 0.4, h, h + 0.02, z0 - 0.4, z1 + 0.4, K.mat(0x39424e), false);
  // 门窗装饰框
  for (const [px, pz, rot, w2] of [[dS, z1 - t / 2, 0, 3.6], [x0 + t / 2, dW, Math.PI / 2, 2.4]]) {
    if (rot === 0) { for (const s of [-1, 1]) K.box(dS + s * 1.72 - 0.1, dS + s * 1.72 + 0.1, 0, 3.0, pz - 0.4, pz + 0.4, M.stoneDark, false); K.box(dS - 1.95, dS + 1.95, 3.0, 3.3, pz - 0.42, pz + 0.42, M.stoneDark, false); }
    else { for (const s of [-1, 1]) K.box(px - 0.36, px + 0.36, 0, 2.5, dW + s * 1.1 - 0.1, dW + s * 1.1 + 0.1, M.stoneDark, false); K.box(px - 0.38, px + 0.38, 2.5, 2.75, dW - 1.25, dW + 1.25, M.stoneDark, false); }
  }
  // 地面：石砖 + 半沉积水（视觉水膜 + 微光）
  const ix0 = x0 + t, ix1 = x1 - t, iz0 = z0 + t, iz1 = z1 - t;
  K.plane(R.x, 0.03, R.z, ix1 - ix0, iz1 - iz0, 0, -Math.PI / 2, K.mat(0x2c3a44, { rough: 0.85 }));
  K.plane(1252.6, 0.055, -234.2, 8.5, 7.0, 0, -Math.PI / 2, new THREE.MeshStandardMaterial({ color: 0x1b4a5a, transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.35, emissive: 0x0a2a38, emissiveIntensity: 0.5 }));
  K.plane(R.x, 0.045, R.z, 2.4, iz1 - iz0, 0, -Math.PI / 2, K.mat(0x3a4a52, { rough: 0.9 }));                // 中央通道（略高石带）
  // 高书架（东西两侧 + 中排两列；每格 2.2m 宽、0.8m 深、5.4m 高）
  const shelfUnit = (bx, bz, rot) => {
    const rot90 = Math.abs(Math.sin(rot)) > 0.7; const w = 2.2, dp = 0.8, hh = 5.4;
    const hw = rot90 ? dp / 2 : w / 2, hd = rot90 ? w / 2 : dp / 2;
    K.map.addBox(bx - hw, 0, bz - hd, bx + hw, hh, bz + hd, 'wood'); K.cols++;
    const m = K.mat(0x3a2a1e, { rough: 0.85 });
    if (rot90) { K.box(bx - dp / 2, bx - dp / 2 + 0.06, 0, hh, bz - w / 2, bz + w / 2, m, false); K.box(bx + dp / 2 - 0.06, bx + dp / 2, 0, hh, bz - w / 2, bz + w / 2, m, false); }
    else { K.box(bx - w / 2, bx + w / 2, 0, hh, bz - dp / 2, bz - dp / 2 + 0.06, m, false); K.box(bx - w / 2, bx + w / 2, 0, hh, bz + dp / 2 - 0.06, bz + dp / 2, m, false); }
    for (let i = 0; i <= 8; i++) { const y = 0.3 + i * 0.62; if (i === 8) { if (rot90) K.box(bx - dp / 2, bx + dp / 2, y, y + 0.06, bz - w / 2, bz + w / 2, m, false); else K.box(bx - w / 2, bx + w / 2, y, y + 0.06, bz - dp / 2, bz + dp / 2, m, false); continue; }
      // 书脊（彩色小格）
      for (let q = 0; q < 7; q++) { if ((i * 3 + q * 5 + (bx * 7 | 0)) % 9 === 0) continue; const a = -w / 2 + (q + 0.5) * w / 7; const c = [0x7a3a2a, 0x3a5a7a, 0x7a6a3a, 0x4a3a6a, 0x2f5a4a, 0x8a8a7a, 0x5a2a3a][(i + q + (bz | 0)) % 7];
        if (rot90) K.box(bx - dp / 2 + 0.08, bx + dp / 2 - 0.08, y + 0.06, y + 0.5, bz + a - 0.13, bz + a + 0.13, K.mat(c, { rough: 0.8 }), false);
        else K.box(bx + a - 0.13, bx + a + 0.13, y + 0.06, y + 0.5, bz - dp / 2 + 0.08, bz + dp / 2 - 0.08, K.mat(c, { rough: 0.8 }), false); }
      if (rot90) K.box(bx - dp / 2, bx + dp / 2, y, y + 0.06, bz - w / 2, bz + w / 2, m, false); else K.box(bx - w / 2, bx + w / 2, y, y + 0.06, bz - dp / 2, bz + dp / 2, m, false);
    }
  };
  // 西侧靠墙一排（沿 z 向，rot=π/2）：z = -237.6, -235.3, -233.0, -230.7（4 组）
  for (const bz of [-238.2, -232.6, -230.3]) shelfUnit(ix0 + 0.5, bz, Math.PI / 2);
  // 东侧靠墙一排：z = -237.6 … -230.0（4 组）
  for (const bz of [-238.2, -235.9, -233.6, -231.3]) shelfUnit(ix1 - 0.5, bz, Math.PI / 2);
  // 中排两列（沿 x 向）：x 中心 1253.0 与 1263.0，z = -236.6、-234.3（各 2 组 × 2 列）
  for (const bx of [1252.6, 1262.6]) for (const bz of [-236.9, -234.6]) shelfUnit(bx, bz, 0);
  // 阅览桌 ×2（绿色台灯 + 凳）+ 档案柜 ×2
  for (const tx of [1253.4, 1263.4]) {
    P.table(K, tx, -228.9, 3.0, 1.1, 0.8, M.wood);
    for (const sx of [-1, 0, 1]) { K.cyl(tx + sx * 1.0, -228.9, 0.07, 0.09, 0.8, 1.02, M.gold, 8, false); K.box(tx + sx * 1.0 - 0.2, tx + sx * 1.0 + 0.2, 1.02, 1.2, -229.05, -228.75, K.basic(0x6bffb0), false); }
    P.stool(K, tx - 0.8, -228.1); P.stool(K, tx + 0.8, -228.1); P.stool(K, tx - 0.8, -229.7); P.stool(K, tx + 0.8, -229.7);
  }
  K.box(ix0 + 0.6, ix0 + 1.4, 0, 1.9, -229.4, -227.6, K.mat(0x3f4a52, { metal: 0.35 }), true); P_archiveDrawers(K, ix0 + 1.0, -228.5);
  // 石柱 ×2（中殿两侧，支撑高厅）
  for (const [px, pz] of [[1256.2, -231.4], [1260.4, -231.4]]) { K.cyl(px, pz, 0.45, 0.5, 0, wallH, M.stoneWet, 12, false); K.map.addBox(px - 0.44, 0, pz - 0.44, px + 0.44, wallH, pz + 0.44, 'concrete'); K.cols++; }
  // 高窗（南墙 + 东西墙 发光彩窗）+ 吊灯 ×6（2 盏点光）
  for (const wx of [1250.2, 1254.6, 1261.4, 1265.8]) K.glow(wx, 6.6, z1 - t + 0.03, 1.6, 3.0, Math.PI, 0xffe2a0);
  for (const wz of [-237.8, -233.2, -228.6]) { K.glow(x0 + t + 0.02, 6.4, wz, 1.4, 2.8, Math.PI / 2, 0x7fd8ff); K.glow(x1 - t - 0.02, 6.4, wz, 1.4, 2.8, -Math.PI / 2, 0x7fd8ff); }
  for (let i = 0; i < 3; i++) for (const lx of [1254.4, 1261.6]) {
    const lz = -237.0 + i * 3.4; const lit = (i === 1);
    K.cyl(lx, lz, 0.02, 0.02, 7.6, wallH, K.mat(0x22262c, { metal: 0.6 }), 5, false);
    K.cyl(lx, lz, 0.42, 0.55, 7.45, 7.72, K.mat(0x22303a, { metal: 0.4 }), 10, false);
    K.cyl(lx, lz, 0.36, 0.36, 7.42, 7.46, K.basic(0xfff0c0), 10, false);
    if (lit) K.light(lx, 7.1, lz, 0xd8ecff, i === 1 && lx > 1258 ? 14 : 15, 26);
  }
  // 招牌 + 馆藏检索台 + 战利品 / NPC
  K.sign('沉没档案馆', 'SUNKEN ARCHIVE · 馆藏检索', '#ffd84d', x0 - 0.16, 3.1, dW, -Math.PI / 2, 3.4, 0.84);
  K.light(R.x, 3.2, z1 + 2.4, 0xffe2b0, 14, 22);
  K.sign('馆藏检索台', 'OPAC · 在馆借阅', '#7be0ff', 1260.2, 2.75, -227.6, 0, 2.2, 0.52);
  P.counter(K, 1259.2, 1261.2, -227.8, -227.0, 1.02, 0x2c3a44, 0x5a8a9a);
  K.box(1259.5, 1260.9, 1.02, 1.46, -227.55, -227.25, K.mat(0x1a222a), false); K.glow(1260.2, 1.24, -227.24, 1.1, 0.42, 0, 0, screenTex(map, 'archive'));
  K.glow(1260.2, 2.15, -230.2, 2.6, 1.3, 0, 0, screenTex(map, 'archive'));
  map.lootSpots.push({ id: 'zb_fg_file2', kind: 'filecab', x: 1250.0, z: -238.7, y: 0.0, yaw: 0, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_file3', kind: 'filecab', x: 1265.6, z: -238.6, y: 0.0, yaw: 0, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_safe4', kind: 'safe', x: 1267.3, z: -227.2, y: 0.0, yaw: Math.PI, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_med3', kind: 'medcab', x: 1249.0, z: -226.6, y: 0.0, yaw: -Math.PI / 2, region: 'port' });
  map.lootSpots.push({ id: 'zb_fg_trash4', kind: 'trash', x: 1256.4, z: -225.6, y: 0.0, yaw: 0.4, region: 'port' });
  map.npcSpots.push({ x: 1259.9, z: -228.9, y: 0.0, yaw: 0, kind: 'stand', roleName: '档案馆员·柏舟' });
  map.npcSpots.push({ x: 1264.0, z: -227.6, y: 0.0, yaw: 0.8, kind: 'stand', roleName: '抄写员·阿澄' });
  d.points.push({ id: 'zb_fg_archive', name: '档案馆检索台', icon: '🗂', x: 1260.2, y: 0, z: -226.2, r: 2.2, zone: 'foghold', title: '沉没档案馆 · 馆藏检索台', lines: ['屏幕幽幽亮起，馆藏目录在潮湿的空气里刷新。', '「潮水涨了三次，这些名字还在。」'], pick: ['【A-014】忘川渔镇建镇碑记：先民以潮为历，以礁为界，立碑于渡口。', '【A-021】潮汐修道院钟楼年表：钟声每夜敲十二下，为雾中归船指路。', '【B-007】沉没档案馆水文记录：1912 年大潮，一层浸水三尺，此后石砖再未干透。', '【B-012】断桥试炼观测手稿：缺口宽八米半，唯「影步」者可渡。', '【C-003】观星台三环星图拓片：天枢、天璇、天玑，按 Ⅰ→Ⅱ→Ⅲ 校准。', '【D-001】深渊之门档案（残）：五片黑箱，缺二。'], action: { label: '🗂 检索馆藏并下载抄本', doc: '沉没档案馆抄本', once: true } });
  st.loot += 5; st.npc += 2;
  d.buildings.push({ id: 'fg_archive', name: '沉没档案馆', zone: 'foghold', kind: 'hall', x0: r2(x0), z0: r2(z0), x1: r2(x1), z1: r2(z1), h, cx: R.x, cz: R.z, door: { x: dS, z: z1, side: 'south' }, doors: [{ x: dS, z: z1, side: 'south' }, { x: x0, z: dW, side: 'west' }], inside: { x: R.x, z: -231.2 }, rooms: 1, loot: ['zb_fg_file2', 'zb_fg_file3', 'zb_fg_safe4', 'zb_fg_med3'], npc: ['档案馆员·柏舟', '抄写员·阿澄'] });
  st.buildings++; st.fogplay++; st.rooms++; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  return d.buildings[d.buildings.length - 1];
}
function P_archiveDrawers(K, x, z) { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) K.box(x + 0.41, x + 0.44, 0.2 + j * 0.85, 0.6 + j * 0.85, z - 0.7 + i * 0.36, z - 0.42 + i * 0.36, K.mat(0x2a353e), false); }

/* ═══════════════════════════ 星港 + 航天基地（世界坐标，map.js 调用） ═══════════════════════════ */
export function buildZoneBld(map) {
  const K = KIT(map, map.group); const d = zbData(map); const st = d.stats;
  const g = map.group;
  /* ───── 星港 · 港务货运站（冷链仓库）—— 战区圆内新建的可进入建筑（24×16m · 屋高 7.4m，两间：货检大厅 + 冷藏库） ───── */
  {
    const x0 = -44, x1 = -20, z0 = 221, z1 = 237, h = 7.4, t = 0.42, wallH = 6.9, partZ = 228.6;
    const wallC = K.mat(0x7d8791, { rough: 0.92 }), wallD = K.mat(0x4c565f, { rough: 0.7, metal: 0.3 }), red = K.mat(0xb33a2c, { rough: 0.55 });
    const doorZ = 232.4, doorW = 3.2;     // 东墙主入口（大厅）
    const partGap = [-34.9, -32.3];       // 冷藏库移门（隔墙上的洞，2.6m）
    // 外墙
    K.wall('x', z0 + t / 2, t, x0, x1, 0, wallH, wallC);                                                     // 北墙（冷库侧）
    K.wall('x', z1 - t / 2, t, x0, x1, 0, wallH, wallC);                                                     // 南墙
    K.wall('z', x0 + t / 2, t, z0, z1, 0, wallH, wallC);                                                     // 西墙
    K.wall('z', x1 - t / 2, t, z0, z1, 0, wallH, wallC, [[doorZ - doorW / 2, doorZ + doorW / 2]], wallD, 3.3); // 东墙 + 卷帘门洞
    // 门框 / 卷帘罩 / 门侧防撞柱 / 雨棚
    for (const s of [-1, 1]) K.box(x1 - 0.5, x1 + 0.14, 0, 3.6, doorZ + s * (doorW / 2 + 0.14) - 0.12, doorZ + s * (doorW / 2 + 0.14) + 0.12, red, false);
    K.box(x1 - 0.6, x1 + 0.26, 3.3, 4.06, doorZ - doorW / 2 - 0.3, doorZ + doorW / 2 + 0.3, wallD, false);
    K.box(x1 - 0.02, x1 + 3.4, 4.4, 4.56, doorZ - 2.6, doorZ + 2.6, K.mat(0x39424c, { metal: 0.5 }), false);
    K.box(x1 + 3.3, x1 + 3.46, 0, 4.4, doorZ - 2.6, doorZ - 2.44, K.mat(0x39424c, { metal: 0.5 }), false);
    K.box(x1 + 3.3, x1 + 3.46, 0, 4.4, doorZ + 2.44, doorZ + 2.6, K.mat(0x39424c, { metal: 0.5 }), false);
    K.sign('星港港务货运站', 'HARBOR CFS · 冷链仓库 COLD CHAIN', '#3ee6ff', x1 + 0.1, 5.75, doorZ - 0.6, Math.PI / 2, 6.4, 1.42);
    // 屋顶（平屋面 + 女儿墙 + 空调外机）
    K.box(x0 - 0.3, x1 + 0.3, wallH, h, z0 - 0.3, z1 + 0.3, wallD, true);
    for (const [a, b, c, dd] of [[x0 - 0.3, x1 + 0.3, z0 - 0.3, z0 - 0.1], [x0 - 0.3, x1 + 0.3, z1 + 0.1, z1 + 0.3]]) K.box(a, b, h, h + 0.42, c, dd, wallC, false);
    for (const [a, b] of [[x0 - 0.3, x0 - 0.1], [x1 + 0.1, x1 + 0.3]]) K.box(a, b, h, h + 0.42, z0 - 0.3, z1 + 0.3, wallC, false);
    for (const [ax, az] of [[-38.5, 226.5], [-26.5, 226.5], [-38.5, 233.5], [-26.5, 233.5]]) { K.box(ax - 1.1, ax + 1.1, h, h + 0.95, az - 0.8, az + 0.8, K.mat(0x9aa4ad, { metal: 0.45 }), false); K.cyl(ax, az, 0.36, 0.36, h + 0.2, h + 0.9, K.mat(0x2b3036), 10, false); }
    // 隔墙（绝缘板：z = partZ，从西到东，留 2.6m 移门洞）
    K.wall('x', partZ, 0.3, x0 + t, x1 - t, 0, wallH, K.mat(0xb9cbd6, { rough: 0.6, metal: 0.15 }), [partGap], wallD, 2.9);
    for (const s of [partGap[0], partGap[1]]) K.box(s - 0.09, s + 0.09, 0, 2.9, partZ - 0.24, partZ + 0.24, wallD, false);
    K.box(partGap[0] - 0.1, partGap[1] + 0.1, 2.9, 3.1, partZ - 0.24, partZ + 0.24, wallD, false);
    K.sign('冷藏库', 'COLD ROOM · -18°C', '#7fe8ff', (partGap[0] + partGap[1]) / 2, 3.4, partZ + 0.2, 0, 1.9, 0.48);
    // 地面：大厅环氧地坪（灰绿）+ 冷库（浅蓝白）
    K.plane((x0 + x1) / 2, 0.03, (partZ + z1) / 2 + 0.1, x1 - x0 - t * 2, z1 - partZ - t - 0.2, 0, -Math.PI / 2, K.mat(0x56636a, { rough: 0.7 }));
    K.plane((x0 + x1) / 2, 0.03, (z0 + partZ) / 2, x1 - x0 - t * 2, partZ - z0 - t - 0.15, 0, -Math.PI / 2, K.mat(0x9fc0cf, { rough: 0.55 }));
    // 大厅：X 光机拱门 + 传送带
    {
      const xx = -29.6, zz = 232.4;
      for (const s of [-1, 1]) K.box(xx + s * 1.35 - 0.14, xx + s * 1.35 + 0.14, 0, 2.42, zz - 0.72, zz + 0.72, wallD, true);
      K.box(xx - 1.5, xx + 1.5, 2.42, 2.78, zz - 0.74, zz + 0.74, K.mat(0x2f3a44, { metal: 0.5 }), false);
      K.box(xx - 1.3, xx + 1.3, 2.30, 2.42, zz - 0.5, zz + 0.5, K.mat(0x14181c), false);
      K.box(xx - 2.6, xx - 1.35, 0.62, 0.80, zz - 0.62, zz + 0.62, K.mat(0x3b444c), true);          // 传送带（进）
      K.box(xx + 1.35, xx + 2.2, 0.62, 0.80, zz - 0.62, zz + 0.62, K.mat(0x3b444c), true);          // 传送带（出）
      for (const s of [-1, 1]) K.box(xx + s * 1.9 - 0.08, xx + s * 1.9 + 0.08, 0, 0.62, zz - 0.55, zz + 0.55, K.mat(0x2b3238), false);
      K.box(xx - 0.3, xx + 0.3, 0.80, 1.02, zz - 0.32, zz + 0.32, K.mat(0x9a7a4a), false);          // 待检包裹
      K.glow(xx, 2.98, zz - 0.78, 1.7, 0.32, Math.PI, 0x7fe8ff);
    }
    // 大厅：托盘 + 纸箱堆 ×3、货架 ×2（南墙）、办公桌 + PC（东南角）
    for (const [px, pz, n] of [[-41.2, 234.9, 3], [-37.8, 235.0, 2], [-24.0, 235.2, 2]]) {
      K.box(px - 0.8, px + 0.8, 0.02, 0.16, pz - 0.65, pz + 0.65, K.mat(0x8a6a42), false);
      for (let i = 0; i < n; i++) { const s = 0.72 - (i % 2) * 0.1; K.box(px - s / 2 + (i % 2 ? 0.28 : -0.2), px + s / 2 + (i % 2 ? 0.28 : -0.2), 0.16 + i * 0.62, 0.16 + i * 0.62 + 0.58, pz - s / 2, pz + s / 2, K.mat(i % 2 ? 0xa8895a : 0xbfa06a), false); }
      K.map.addBox(px - 0.85, 0, pz - 0.7, px + 0.85, 1.2, pz + 0.7, 'wood'); K.cols++;
    }
    P.shelf(K, -41.6, 230.5, 3.2, 0.7, 2.5, Math.PI / 2, 0x3a444c);
    P.deskPC(K, -21.6, 230.0, 0, 0x6fd8ff); P.stool(K, -21.6, 230.9);
    K.box(-22.5, -20.7, 2.2, 2.9, z1 - t - 0.02, z1 - t + 0.04, K.mat(0x1a222a), false);           // 南墙电子看板
    K.glow(-21.6, 2.55, z1 - t - 0.03, 1.6, 0.62, Math.PI, 0, screenTex(map, 'port'));
    // 大厅吊灯（长条灯 ×4）+ 点光
    for (const lx of [-39.0, -34.0, -28.0, -23.6]) { K.box(lx - 0.9, lx + 0.9, wallH - 0.16, wallH - 0.08, 232.4 - 0.12, 232.4 + 0.12, K.mat(0x2b3036), false); K.box(lx - 0.86, lx + 0.86, wallH - 0.20, wallH - 0.16, 232.4 - 0.09, 232.4 + 0.09, K.basic(0xfff2d6), false); }
    K.light(-31.6, 5.2, 232.4, 0xfff0d0, 46, 34);
    // 东立面两盏雨棚投光灯（外观识别）
    for (const lz of [229.8, 235.0]) { K.box(x1 + 3.22, x1 + 3.42, 4.44, 4.56, lz - 0.12, lz + 0.12, K.basic(0xdff2ff), false); }
    K.light(x1 + 3.0, 4.3, 232.4, 0xcfe8ff, 12, 14);
    // 冷库：两排重型货架（沿 x），冻品箱 + 蓝白灯 + 温控台 + 终端大屏
    const rack = (rx0, rx1, rz) => {
      K.box(rx0, rx1, 0, 2.7, rz - 0.42, rz - 0.34, K.mat(0x2e4a5a, { metal: 0.5 }), false);
      for (let x = rx0; x <= rx1 + 0.01; x += 1.6) { K.box(x - 0.05, x + 0.05, 0, 2.72, rz - 0.44, rz - 0.34, K.mat(0x2e4a5a, { metal: 0.5 }), false); K.box(x - 0.05, x + 0.05, 0, 2.72, rz + 0.34, rz + 0.44, K.mat(0x2e4a5a, { metal: 0.5 }), false); }
      K.map.addBox(rx0, 0, rz - 0.44, rx1, 2.72, rz + 0.44, 'metal'); K.cols++;
      for (let lv = 1; lv <= 3; lv++) {
        const y = lv * 0.85; K.box(rx0, rx1, y, y + 0.06, rz - 0.42, rz + 0.42, K.mat(0x9fb2be, { metal: 0.4 }), false);
        for (let x = rx0 + 0.45; x < rx1 - 0.3; x += 0.78) { if (((x * 13) | 0) % 5 === 0) continue; K.box(x - 0.28, x + 0.28, y + 0.06, y + 0.56, rz - 0.3, rz + 0.3, K.mat(((x * 7) | 0) % 3 ? 0xcfe2ea : 0x6fa8c8, { rough: 0.5 }), false); K.box(x - 0.2, x + 0.2, y + 0.56, y + 0.60, rz - 0.18, rz + 0.18, K.mat(0x2a5a8a), false); }
      }
    };
    rack(-42.4, -23.0, 222.9); rack(-42.4, -23.0, 225.3);
    K.box(-42.3, -41.9, 0, 2.0, 226.6, 228.1, K.mat(0x2f3f4a, { metal: 0.45 }), true);               // 温控台
    K.box(-42.28, -42.2, 2.0, 2.9, 226.55, 228.05, K.mat(0x141c22), false);
    K.glow(-42.19, 2.45, 227.3, 1.2, 0.66, Math.PI / 2, 0, screenTex(map, 'cold'));
    // 冷库顶灯 ×4（蓝白）+ 点光
    for (const lx of [-39.5, -35.5, -30.0, -25.0]) { K.box(lx - 0.7, lx + 0.7, wallH - 0.18, wallH - 0.1, 224.2 - 0.1, 224.2 + 0.1, K.mat(0x2b3036), false); K.box(lx - 0.66, lx + 0.66, wallH - 0.22, wallH - 0.18, 224.2 - 0.08, 224.2 + 0.08, K.basic(0xbfeaff), false); }
    K.light(-33.6, 5.2, 225.2, 0x9fd8ff, 22, 20);
    // 冷库门边警示（黄黑条）
    for (const s of [partGap[0] - 0.3, partGap[1] + 0.3]) for (let i = 0; i < 5; i++) K.box(s - 0.07, s + 0.07, 0.3 + i * 0.5, 0.55 + i * 0.5, partZ - 0.2, partZ + 0.2, K.mat(i % 2 ? 0x1c1f22 : 0xe0b23a), false);
    // 战利品 / NPC / 交互点
    map.lootSpots.push({ id: 'zb_hb_safe1', kind: 'safe', x: -20.85, z: 231.7, y: 0.02, yaw: 0, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_drawer1', kind: 'drawer', x: -23.0, z: 230.0, y: 0.02, yaw: 0, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_tool1', kind: 'toolbox', x: -43.0, z: 234.9, y: 0.02, yaw: Math.PI / 2, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_med1', kind: 'medcab', x: -20.9, z: 235.6, y: 0.02, yaw: -Math.PI / 2, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_file1', kind: 'filecab', x: -35.2, z: 235.9, y: 0.02, yaw: 0, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_mil3', kind: 'military', x: -43.0, z: 224.1, y: 0.02, yaw: 0, region: 'port' });
    map.npcSpots.push({ x: -27.4, z: 234.2, y: 0.0, yaw: Math.PI, kind: 'stand', roleName: '港区货检员' });
    map.npcSpots.push({ x: -30.6, z: 226.3, y: 0.0, yaw: 0.6, kind: 'stand', roleName: '冷库管理员' });
    d.points.push({ id: 'zb_hb_cold', name: '冷链温控台', icon: '❄', x: -41.0, y: 0, z: 227.3, r: 2.0, zone: 'harbor', title: '冷藏库 A · 冷链温控台', lines: ['显示屏：库温 -18.4°C · 设定 -18.0°C · 湿度 86%', '压缩机 1# 运行中，2# 备用；门磁：关闭', '旁边保温壶里还有半壶热姜茶。'], screen: 'cold', action: { label: '☕ 倒一杯热姜茶（+12 HP）', heal: 12, cd: 60 }, done: '☕ 一口热姜茶下肚，寒气全消 +12 HP' });
    st.loot += 6; st.npc += 2;
    d.buildings.push({ id: 'hb_cfs', name: '星港港务货运站 · 冷链仓库', zone: 'harbor', kind: 'hall', x0, z0, x1, z1, h, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, door: { x: x1, z: doorZ, side: 'east' }, inside: { x: x1 - 2.6, z: doorZ }, rooms: 2, cold: { x0: x0 + t, z0: z0 + t, x1: x1 - t, z1: partZ - 0.15 }, coldInside: { x: -33.6, z: 227.0 }, partGap: { x: (partGap[0] + partGap[1]) / 2, z: partZ }, loot: ['zb_hb_safe1', 'zb_hb_drawer1', 'zb_hb_tool1', 'zb_hb_med1', 'zb_hb_file1', 'zb_hb_mil3'], npc: ['港区货检员', '冷库管理员'] });
    st.buildings++; st.harbor++; st.rooms += 2;
  }

  /* ───── 星港 · 港务调度中心：室内升级（调度大屏墙 + 港区沙盘 + 顶灯 + 调度终端） ───── */
  {
    const x0 = 28, x1 = 78, z0 = 125, z1 = 155, H = 3.65;
    // 南墙 大屏墙（三联屏，面向室内/北）
    for (let i = 0; i < 3; i++) { const sx = 57.0 + i * 4.3; K.box(sx - 2.08, sx + 2.08, 1.08, 2.98, z1 - 0.46, z1 - 0.30, K.mat(0x141a20, { metal: 0.4 }), false); K.glow(sx, 2.04, z1 - 0.48, 3.96, 1.74, Math.PI, 0, screenTex(map, 'port')); }
    K.box(51.8, 70.4, 3.02, 3.16, z1 - 0.50, z1 - 0.28, K.mat(0x222a32, { metal: 0.5 }), false);
    // 港区立体沙盘（调度台）：台体 4.2×2.4 + 微缩集装箱 / 塔吊 / 码头
    K.box(60.9, 65.1, 0, 0.82, 138.3, 140.7, K.mat(0x2c343c, { rough: 0.6, metal: 0.2 }), true);
    K.box(60.8, 65.2, 0.82, 0.90, 138.2, 140.8, K.mat(0x3e5a66, { rough: 0.5 }), false);
    for (let i = 0; i < 6; i++) K.box(61.2 + i * 0.62, 61.6 + i * 0.62, 0.90, 1.06, 138.7 + (i % 2) * 0.18, 139.2 + (i % 2) * 0.18, K.mat([0x2f6f9e, 0x9e4633, 0x3f8f5a, 0xc79a2a][i % 4], { rough: 0.6 }), false);
    for (const [tx, tz] of [[62.3, 140.2], [64.0, 140.2]]) { K.box(tx - 0.03, tx + 0.03, 0.9, 1.5, tz - 0.03, tz + 0.03, K.mat(0xe0b23a), false); K.box(tx - 0.35, tx + 0.35, 1.5, 1.54, tz - 0.03, tz + 0.03, K.mat(0xe0b23a), false); }
    // 调度终端（交互控制台）：桌 + 键盘 + 竖屏
    P.table(K, 58.5, 139.5, 1.6, 0.8, 0.86, K.mat(0x2e3a44, { rough: 0.5, metal: 0.3 }));
    K.box(57.85, 59.15, 0.86, 1.04, 139.15, 139.4, K.mat(0x1c242c), false);
    K.box(57.9, 59.1, 1.04, 1.62, 139.78, 139.86, K.mat(0x141a20), false); K.glow(58.5, 1.33, 139.8, 1.1, 0.5, Math.PI, 0, screenTex(map, 'port'));
    // 北墙 / 西墙壁挂看板
    K.glow(38, 2.3, z0 + 0.42, 3.4, 1.2, 0, 0, screenTex(map, 'port'));
    // 顶灯带 ×6 + 点光
    K.ceilingTubes(34, 74, 130, 152, H - 0.12, 6, 3, 0xfff1d8);
    K.light(62.5, 3.0, 137.5, 0xfff0d8, 18, 28);
    map.lootSpots.push({ id: 'zb_hb_file2', kind: 'filecab', x: 29.1, z: 133.6, y: 0.15, yaw: 0, region: 'port' });
    map.lootSpots.push({ id: 'zb_hb_drawer2', kind: 'drawer', x: 60.8, z: 141.4, y: 0.15, yaw: Math.PI, region: 'port' });
    d.points.push({ id: 'zb_hb_dispatch', name: '港务调度终端', icon: '🗺', x: 58.5, y: 0.15, z: 138.5, r: 2.1, zone: 'harbor', title: '港务调度终端 · 星港港区', lines: ['泊位：B1 中远之星 靠泊 / B2 海丰 68 待泊 / B3 星港拖 07 作业中', '潮汐：高潮 23:40 · 低潮 05:10 · 浪高 0.6m', '港区堆场：A1-A7 重箱 82% · 冷箱 14 组（供电正常）'], screen: 'port', action: { label: '🗺 下载港区调度图', doc: '港区调度图', once: true } });
    st.loot += 2;
    // 记入统计（调度中心为既有 EB 建筑，这里只记录“已升级”的房间数）
    st.harbor += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  /* ───── 星港 · 港区加油站便利店：顶灯光带 + 门楣价目灯箱 ───── */
  {
    K.ceilingTubes(108.6, 117.4, 126.6, 131.4, 3.22, 2, 1, 0xfff6e0);
    K.light(113, 2.9, 129, 0xfff1d8, 9, 11);
    K.box(110.2, 115.8, 3.62, 4.34, 125.86, 125.96, K.mat(0x1c1c22), false);
    K.sign('港区加油站 · 24H', '92# 7.32  95# 7.85  柴油 6.98', '#ffd27a', 113, 3.98, 125.8, Math.PI, 5.2, 0.68);
    st.harbor += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  /* ───── 航天基地 · 总装测试厂房：芯级等比模型 + 顶灯排 + 检测屏 + 总装检测终端 ───── */
  {
    const x0 = -140, x1 = -66, z0 = -286, z1 = -238, H = 3.65;
    // 芯级模型（CZ-9 芯级 1:10 · 高 3.1m）：底座 + 芯级 + 4 助推 + 发射台环
    const mx = -108, mz = -263.2;
    K.box(mx - 1.6, mx + 1.6, 0, 0.34, mz - 1.6, mz + 1.6, K.mat(0x3a444e, { rough: 0.6, metal: 0.3 }), true);
    K.cyl(mx, mz, 1.1, 1.25, 0.34, 0.5, K.mat(0x2b333b, { metal: 0.5 }), 16, false);
    K.cyl(mx, mz, 0.5, 0.5, 0.5, 3.0, K.mat(0xe8ecf0, { rough: 0.4 }), 16, false);
    K.cyl(mx, mz, 0.5, 0.34, 3.0, 3.42, K.mat(0xdfe4e8, { rough: 0.4 }), 16, false);
    for (let i = 0; i < 3; i++) K.cyl(mx, mz, 0.505, 0.505, 0.9 + i * 0.72, 1.0 + i * 0.72, K.mat(0xd23a2e, { rough: 0.5 }), 16, false);
    K.box(mx - 0.28, mx + 0.28, 1.9, 2.5, mz - 0.56, mz + 0.56, K.mat(0xd23a2e, { rough: 0.5 }), false);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; const bx = mx + Math.cos(a) * 0.86, bz = mz + Math.sin(a) * 0.86; K.cyl(bx, bz, 0.22, 0.22, 0.5, 2.55, K.mat(0xdfe4e8, { rough: 0.4 }), 10, false); K.cyl(bx, bz, 0.22, 0.1, 2.55, 2.92, K.mat(0xe8ecf0), 10, false); K.cyl(bx, bz, 0.24, 0.24, 0.62, 0.72, K.mat(0xd23a2e), 10, false); }
    // 顶灯排 ×8（冷白）+ 点光
    K.ceilingTubes(-134, -70, -281, -242, H - 0.14, 8, 2, 0xf2f8ff);
    K.light(-104, 3.05, -262, 0xdcecff, 20, 34);
    // 南 / 西 墙 检测大屏
    K.glow(-96, 2.35, z0 + 0.36, 5.4, 1.6, 0, 0, screenTex(map, 'vab'));
    K.glow(-82, 2.35, z0 + 0.36, 5.4, 1.6, 0, 0, screenTex(map, 'vab'));
    K.glow(x0 + 0.38, 2.3, -262, 3.2, 1.5, Math.PI / 2, 0, screenTex(map, 'vab'));
    // 总装检测终端
    P.table(K, -100.8, -263.2, 1.6, 0.8, 0.86, K.mat(0x2e3a44, { rough: 0.5, metal: 0.3 }));
    K.box(-101.45, -100.15, 0.86, 1.04, -263.55, -263.35, K.mat(0x1c242c), false);
    K.box(-101.4, -100.2, 1.04, 1.62, -263.66, -263.58, K.mat(0x141a20), false); K.glow(-100.8, 1.33, -263.68, 1.1, 0.5, Math.PI, 0, screenTex(map, 'vab'));
    map.lootSpots.push({ id: 'zb_sp_file1', kind: 'filecab', x: -134.8, z: -242.6, y: 0.15, yaw: 0, region: 'space' });
    map.lootSpots.push({ id: 'zb_sp_mil3', kind: 'military', x: -120.3, z: -241.2, y: 0.15, yaw: 0, region: 'space' });
    d.points.push({ id: 'zb_sp_vab', name: '总装检测终端', icon: '🛠', x: -100.8, y: 0.15, z: -264.3, r: 2.1, zone: 'space', title: '总装测试厂房 · 总装检测终端', lines: ['芯级 YZ-9 / 01：气密合格 · 焊缝探伤 99.7% · 姿控对零完成', '整流罩分离 待测 T-06:20 · 总装平台 4 层', '打印机吐出一份还带着余温的检测单。'], screen: 'vab', action: { label: '🛠 打印总装检测报告', doc: '总装检测报告', once: true } });
    st.loot += 2; st.space += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  /* ───── 航天基地 · 航天指挥控制中心：主控大屏墙 + 指挥席 + 顶灯 + 任务终端 ───── */
  {
    const z0 = -272, z1 = -232, H = 3.65;
    // 南墙主控大屏（11m 宽）+ 边框 + 两侧小屏
    K.box(79.0, 92.0, 1.06, 3.06, z0 + 0.28, z0 + 0.40, K.mat(0x12181e, { metal: 0.4 }), false);
    K.glow(85.5, 2.06, z0 + 0.42, 12.6, 1.9, 0, 0, screenTex(map, 'mcc'));
    for (const sx of [76.4, 94.6]) { K.box(sx - 0.09, sx + 0.09, 1.3, 2.7, z0 + 0.28, z0 + 0.40, K.mat(0x12181e), false); K.glow(sx, 2.0, z0 + 0.42, 1.1, 1.3, 0, 0, screenTex(map, 'mcc')); }
    // 指挥席 ×2（带三联显示器）
    for (const cx of [82.0, 88.6]) {
      P.table(K, cx, -251.6, 3.2, 1.0, 0.82, K.mat(0x232b33, { rough: 0.5, metal: 0.3 }));
      for (const sx of [-1, 0, 1]) { K.box(cx + sx * 1.0 - 0.42, cx + sx * 1.0 + 0.42, 0.86, 1.36, -252.1, -251.9, K.mat(0x10161c), false); K.glow(cx + sx * 1.0, 1.11, -251.89, 0.72, 0.42, 0, 0, screenTex(map, sx === 0 ? 'mcc' : 'vab')); }
      P.stool(K, cx - 0.9, -250.8); P.stool(K, cx); P.stool(K, cx + 0.9, -250.8);
    }
    // 顶灯带 ×6 + 点光
    K.ceilingTubes(36, 90, -266, -238, H - 0.12, 6, 2, 0xe8fff2);
    K.light(84, 3.0, -254, 0xd8ffe9, 18, 30);
    // 航天任务终端
    P.table(K, 79.6, -262.6, 1.6, 0.8, 0.86, K.mat(0x2e3a44, { rough: 0.5, metal: 0.3 }));
    K.box(78.95, 80.25, 0.86, 1.04, -262.65, -262.4, K.mat(0x1c242c), false);
    K.box(79.0, 80.2, 1.04, 1.62, -263.06, -262.98, K.mat(0x141a20), false); K.glow(79.6, 1.33, -262.96, 1.1, 0.5, 0, 0, screenTex(map, 'mcc'));
    map.lootSpots.push({ id: 'zb_sp_drawer1', kind: 'drawer', x: 88.6, z: -253.2, y: 0.15, yaw: 0, region: 'space' });
    map.lootSpots.push({ id: 'zb_sp_file2', kind: 'filecab', x: 93.4, z: -244.6, y: 0.15, yaw: 0, region: 'space' });
    map.lootSpots.push({ id: 'zb_sp_med2', kind: 'medcab', x: 31.0, z: -246.4, y: 0.15, yaw: 0, region: 'space' });
    d.points.push({ id: 'zb_sp_mcc', name: '航天任务终端', icon: '🚀', x: 79.6, y: 0.15, z: -261.4, r: 2.1, zone: 'space', title: '航天指挥控制中心 · 任务终端', lines: ['长征九号 / 神舟计划：T-00:42:17', '遥测跟踪正常 · DSN-3 锁定 · 液氧 98% · 煤油 98%', '发射窗口 23:58 — 00:06，靶场气象合格。'], screen: 'mcc', action: { label: '🚀 下载发射任务简报', doc: '发射任务简报', once: true } });
    st.loot += 3; st.space += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  /* ───── 航天基地 · 航天科普馆：返回舱展品 + 火箭模型 + 航天服展架 ×2 + 导览屏 ───── */
  {
    const x0 = 30, x1 = 88, z0 = -208, z1 = -170, H = 3.65;
    // 返回舱展品（中厅）
    const cx = 56.0, cz = -185.0;
    K.box(cx - 1.3, cx + 1.3, 0, 0.42, cz - 1.3, cz + 1.3, K.mat(0x2c343c, { rough: 0.6 }), true);
    K.sphere(cx, 1.42, cz, 1.06, K.mat(0x5a4a3a, { rough: 0.75, metal: 0.35 }), 18);
    K.cyl(cx, cz, 0.72, 1.02, 0.45, 1.1, K.mat(0x3a3430, { rough: 0.8 }), 18, false);
    K.glow(cx, 1.62, cz + 1.03, 0.5, 0.36, 0, 0x1a2630); K.glow(cx, 1.62, cz - 1.03, 0.5, 0.36, Math.PI, 0x1a2630);
    K.box(cx - 0.9, cx + 0.9, 1.9, 2.12, cz - 0.06, cz + 0.06, K.mat(0xd23a2e), false);
    K.sign('返回舱实物 · 神舟任务', 'RE-ENTRY CAPSULE', '#ffd27a', cx, 2.95, cz - 0.3, Math.PI, 2.8, 0.56);
    // 火箭模型展台
    K.box(57.4, 59.8, 0, 0.9, -193.6, -192.2, K.mat(0x2c343c, { rough: 0.6 }), true);
    K.cyl(58.6, -192.9, 0.24, 0.24, 0.9, 2.75, K.mat(0xf0f2f4, { rough: 0.4 }), 12, false); K.cyl(58.6, -192.9, 0.24, 0.12, 2.75, 3.15, K.mat(0xf0f2f4), 12, false);
    for (const s of [-1, 1]) K.cyl(58.6 + s * 0.36, -192.9, 0.11, 0.11, 0.9, 2.3, K.mat(0xe4e8ec), 8, false);
    // 航天服展架 ×2
    P.suit(K, 44.6, -189.0); P.suit(K, 44.6, -191.4);
    // 导览屏（东南侧）+ 顶灯 ×6 + 点光
    K.cyl(68.6, -184.4, 0.08, 0.1, 0, 1.35, K.mat(0x2b333b, { metal: 0.5 }), 8, false);
    K.box(68.6 - 0.72, 68.6 + 0.72, 1.32, 2.14, -184.52, -184.40, K.mat(0x141a20), false);
    K.glow(68.6, 1.73, -184.38, 1.32, 0.72, 0, 0, screenTex(map, 'museum'));
    const wx = x1 - 0.42; K.glow(wx, 2.3, -195, 3.4, 1.5, -Math.PI / 2, 0, screenTex(map, 'museum')); K.glow(wx, 2.3, -181, 3.4, 1.5, -Math.PI / 2, 0, screenTex(map, 'mcc'));
    K.ceilingTubes(34, 84, -203, -174, H - 0.12, 6, 2, 0xf2ecff);
    K.light(58, 3.0, -188, 0xefe8ff, 18, 32);
    map.lootSpots.push({ id: 'zb_sp_drawer2', kind: 'drawer', x: 68.6, z: -183.0, y: 0.15, yaw: Math.PI, region: 'space' });
    map.lootSpots.push({ id: 'zb_sp_file3', kind: 'filecab', x: 31.2, z: -186.6, y: 0.15, yaw: 0, region: 'space' });
    d.points.push({ id: 'zb_sp_museum', name: '科普导览屏', icon: '🪐', x: 68.6, y: 0.15, z: -185.6, r: 2.0, zone: 'space', title: '航天科普馆 · 导览屏', lines: ['① 返回舱实物展区（一层中厅）　② 长征系列运载火箭模型（北侧）', '③ 航天员训练中心（东侧）　④ 太空服与舱外作业装备（西侧）', '⑤ 深空测控雷达阵（馆外东北 60m）'], screen: 'museum', action: { label: '🪐 听一段讲解（学识 +1）', study: true, cd: 30 }, done: '🪐 你听完了「返回舱再入大气层如何隔热」的讲解，学识 +1' });
    st.loot += 2; st.space += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  /* ───── 航天基地 · 安检岗：顶灯 + X 光机传带 + 墙上监控屏 ───── */
  {
    const H = 3.4;
    K.box(-22.4, -18.6, H - 0.14, H - 0.08, -119.4, -118.2, K.basic(0xe8f4ff), false);
    K.light(-19.8, 2.9, -119.6, 0xe8f4ff, 8, 10);
    K.glow(-19.9, 1.95, -123.66, 1.4, 0.6, 0, 0, screenTex(map, 'vab'));
    K.sign('航天基地 安检岗', 'SECURITY CHECK · 请出示证件', '#7dffb0', -14.16, 2.85, -120, Math.PI / 2, 3.0, 0.66);
    st.space += 1; st.rooms += 1; st.meshes += K.meshes; st.tris += K.tris; st.colliders += K.cols; st.lights += K.lights; st.signs += K.signs;
  }

  st.points = d.points.length;
  return d;
}

/* ═══════════════════════════ ZoneBldSystem：可交互终端 / 设施（F 键） ═══════════════════════════ */
export class ZoneBldSystem {
  constructor(G) {
    this.G = G; this.map = G.map; this.player = G.player; this.hud = G.hud; this.sfx = G.sfx; this.items = G.items;
    this.points = (G.map && G.map.zbData && G.map.zbData.points) || [];
    this.near = null; this.t = 0; this.cd = new Map(); this.used = new Set(); this.stats = { used: 0, docs: 0, heals: 0, study: 0 };
    this.modal = null; this.cur = null; this.msg = '';
    this.root = null; this.card = null; this.onClose = null;
  }
  get isOpen() { return !!this.modal; }
  reset() { this.cd.clear(); this.near = null; if (this.modal) this.close(); }

  _initAudio() { try { if (this.sfx && this.sfx.init && !this.sfx.ctx) this.sfx.init(); } catch (e) {} }
  _tone(freq, dur = 0.1, type = 'triangle', gain = 0.08, delay = 0) {
    try { const ctx = this.sfx && this.sfx.ctx; if (!ctx) return; const t = ctx.currentTime + delay; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.sfx.master || ctx.destination); o.start(t); o.stop(t + dur + 0.03); } catch (e) {}
  }
  _ok(msg) { if (this.hud) this.hud.notify(msg, 'kill'); this._initAudio(); this._tone(784, 0.1); this._tone(1175, 0.14, 'triangle', 0.08, 0.1); return true; }
  _warn(msg) { if (this.hud) this.hud.notify(msg, 'warn'); this._initAudio(); this._tone(300, 0.16, 'square', 0.06); return true; }
  _cdLeft(id) { return Math.max(0, (this.cd.get(id) || 0) - this.t); }
  _heal(n) {
    const p = this.player; if (!p) return 0; const before = p.hp;
    if (p.applyHeal) p.applyHeal(n, 0); else p.hp = Math.min(100, p.hp + n);
    if (this.hud && this.hud.setVital) this.hud.setVital(p.hp, p.armor || 0, p.helmet || false);
    return Math.max(0, Math.round(p.hp - before));
  }

  update(dt) {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let rdt = this._lastNow != null ? (now - this._lastNow) / 1000 : dt; this._lastNow = now;
    if (!isFinite(rdt) || rdt < 0) rdt = dt; rdt = Math.max(0, Math.min(0.5, rdt)); this.t += rdt;
    this.near = null;
    const p = this.player; if (!p || !p.alive || !p.pos || this.modal) return;
    let best = null, bd = 1e9;
    for (const pt of this.points) {
      const dx = p.pos.x - pt.x, dz = p.pos.z - pt.z, d2 = dx * dx + dz * dz;
      if (d2 < pt.r * pt.r && d2 < bd && Math.abs((p.pos.y || 0) - pt.y) < 2.4) { bd = d2; best = pt; }
    }
    this.near = best;
  }
  promptText() {
    if (this.modal) return '';
    const pt = this.near; if (!pt) return '';
    const cd = this._cdLeft(pt.id);
    if (cd > 0 && pt.action && pt.action.cd) return `${pt.icon || '🖥'} ${pt.name} · ${Math.ceil(cd)} 秒后可再次使用`;
    return `按 F 使用 ${pt.icon || '🖥'} ${pt.name}`;
  }

  tryUse() {
    if (this.modal) return false;
    const pt = this.near; if (!pt || !this.player || !this.player.alive) return false;
    this._initAudio(); this.modal = 'term'; this.cur = pt; this.msg = '';
    this.stats.used++; this.render(); this._show(); this._tone(620, 0.07);
    return true;
  }

  /* ── 面板 ── */
  _ensureDom() {
    if (this.root) return;
    const st = document.createElement('style'); st.id = 'zb-style';
    st.textContent = `
      #zb-ov { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; z-index: 9600; background: rgba(2,6,14,0.6); font-family: "Microsoft YaHei","PingFang SC",system-ui,sans-serif; }
      #zb-ov.show { display: flex; }
      .zb-card { width: 600px; max-width: 94vw; max-height: 88vh; overflow: auto; background: linear-gradient(160deg,#0b1826,#091220 62%,#0f1a2a); border: 1px solid #2fb8d8; border-radius: 14px; box-shadow: 0 18px 60px rgba(0,0,0,.6), inset 0 0 40px rgba(47,184,216,.08); padding: 16px 18px; color: #e8f4ff; }
      .zb-h { display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 17px; color: #9fe8ff; padding-bottom: 8px; border-bottom: 1px solid rgba(120,200,230,.25); }
      .zb-x { cursor: pointer; color: #9fb3c8; font-size: 16px; padding: 2px 8px; border-radius: 6px; } .zb-x:hover { background: rgba(255,255,255,.1); color: #fff; }
      .zb-scr { margin: 10px 0 6px; background: #04120c; border: 1px solid #1c6a48; border-radius: 8px; padding: 6px; }
      .zb-scr img { display: block; width: 100%; border-radius: 4px; image-rendering: auto; }
      .zb-lines { margin: 8px 0 4px; padding: 0; list-style: none; font-size: 13.5px; line-height: 1.7; color: #cfe4f2; }
      .zb-lines li { padding: 3px 0 3px 14px; border-left: 2px solid rgba(95,232,240,.55); margin-bottom: 4px; background: rgba(10,28,44,.45); }
      .zb-msg { margin: 8px 0 2px; font-size: 13.5px; color: #7dffb0; min-height: 20px; font-weight: 700; }
      .zb-actions { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
      .zb-btn { padding: 8px 16px; border-radius: 8px; border: 1px solid rgba(120,200,230,.4); background: #14263b; color: #dcefff; font: 700 13px "Microsoft YaHei",system-ui; cursor: pointer; }
      .zb-btn:hover { background: #1c3856; } .zb-btn:disabled { opacity: .45; cursor: default; }
      .zb-btn.pri { background: linear-gradient(180deg,#1f7fa8,#155e82); border-color: #5fe8f0; color: #fff; }
    `;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'zb-ov'; root.innerHTML = `<div class="zb-card" id="zb-card"></div>`;
    document.body.appendChild(root);
    root.addEventListener('mousedown', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); const el = e.target.closest('[data-act]'); if (!el) return; const act = el.getAttribute('data-act'); if (act === 'close') { this.close(); return; } if (act === 'do') { this._doAction(); return; } });
    this.root = root; this.card = root.querySelector('#zb-card');
  }
  _show() { this._ensureDom(); this.root.classList.add('show'); try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
  close() { if (!this.modal) return; this.modal = null; this.cur = null; if (this.root) this.root.classList.remove('show'); if (this.onClose) { try { this.onClose(); } catch (e) {} } }
  handleKey(e) {
    if (!this.modal) return false;
    if (e.repeat) return true;
    if (e.key === 'Escape' || e.code === 'Escape') { e.preventDefault(); this.close(); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyF') { e.preventDefault(); this._doAction(); return true; }
    return true;
  }

  render() {
    this._ensureDom();
    const pt = this.cur; if (!pt) return;
    const act = pt.action || {}; const cd = this._cdLeft(pt.id);
    let lines = (pt.lines || []).slice();
    if (pt.pick && pt.lastPick !== undefined) lines = [`${pt.pick[pt.lastPick]}`].concat(lines);
    const scr = pt.screen ? screenTex(this.map, pt.screen).image : null;
    const dis = (cd > 0 && act.cd) || (act.once && this.used.has(pt.id) && !pt.pick);
    const label = (act.once && this.used.has(pt.id) && !pt.pick) ? '✅ 已领取' : (cd > 0 && act.cd ? `${act.label.split('（')[0]}（${Math.ceil(cd)} 秒后）` : act.label);
    this.card.innerHTML = `<div class="zb-h"><span>${pt.icon || '🖥'} ${this._esc(pt.title || pt.name)}</span><span class="zb-x" data-act="close">✕ Esc</span></div>
      ${scr ? `<div class="zb-scr"><img src="${scr.src || ''}" alt="screen"></div>` : ''}
      <ul class="zb-lines">${lines.map(s => `<li>${this._esc(s)}</li>`).join('')}</ul>
      <div class="zb-msg">${this._esc(this.msg || '')}</div>
      <div class="zb-actions">${act.label ? `<button class="zb-btn pri" data-act="do" ${dis ? 'disabled' : ''}>${this._esc(label)}</button>` : ''}<button class="zb-btn" data-act="close">关闭</button></div>`;
  }
  _esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  _doAction() {
    const pt = this.cur; if (!pt) return; const a = pt.action; if (!a) return;
    const p = this.player; const cd = this._cdLeft(pt.id);
    if (a.cd && cd > 0) { this.msg = `⏳ 请 ${Math.ceil(cd)} 秒后再来`; this._warn(this.msg); this.render(); return; }
    if (a.once && this.used.has(pt.id) && !pt.pick && !a.cd) { this.msg = '✅ 已经领取过了'; this.render(); return; }
    if (a.cost && a.heal && p && p.hp >= 99.5 && !a.doc && !a.study) { this.msg = `❤ 生命值已满 · 省下 $${a.cost}`; if (a.cd) this.cd.set(pt.id, this.t + Math.min(a.cd, 12)); this.render(); return; }
    if (a.cost) { const money = (p && p.money) || 0; if (money < a.cost) { this.msg = `💸 现金不足（需要 $${a.cost}）`; this._warn(this.msg); this.render(); return; } p.money -= a.cost; }
    if (pt.pick) { pt.lk = (pt.lk == null ? 0 : (pt.lk + 1) % pt.pick.length); pt.lastPick = pt.lk; }
    if (a.heal) {
      const h = this._heal(a.heal); this.stats.heals++;
      this.msg = (a.done || `+${a.heal} HP`) + (h > 0 ? '' : '（生命已满）');
      if (h > 0 && this.hud) this.hud.notify((a.done || `+${a.heal} HP`).replace(/\s*[（(][^）)]*[）)]\s*/g, ''), 'kill');
    }
    if (a.doc) {
      if (!this.used.has(pt.id)) {
        let added = 0; try { if (this.items && this.items.inv) added = this.items.inv.add('doc_folder', 1).added || 0; } catch (e) {}
        this.used.add(pt.id); this.stats.docs++;
        this.msg = added ? `📘 已下载「${a.doc}」（已放入背包）` : `📘 「${a.doc}」已记入资料（背包已满，未发放实物）`;
        this._initAudio(); this._tone(988, 0.08); this._tone(1319, 0.12, 'triangle', 0.07, 0.08);
      } else this.msg = `📂 「${a.doc}」已在手${pt.pick ? ' · 换一条馆藏给你看' : ''}`;
      if (this.hud) this.hud.notify(this.msg, 'kill');
    }
    if (a.study) { this.stats.study++; this.msg = a.done || '学识 +1'; if (this.hud) this.hud.notify(this.msg, 'kill'); }
    if (a.cd) this.cd.set(pt.id, this.t + a.cd);
    this.render();
  }
}
