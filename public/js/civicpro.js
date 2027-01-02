// ═══════════════════════════════════════════════════════════════════════════
// v4.68 公共服务建筑群 1.0 —— 「真的能用」的学校、图书馆与公用电话亭（civicpro.js）
//   ① 滨海实验学校（x 27..85, z 372..388 教学楼 58×16m + 南侧 58×20m 校园；门朝南临外环东路）
//        · 可进入两层外观教学楼：门厅走廊 + 6 间功能教室（初一(1)班 数学 / 初一(2)班 英语 / 初二(1)班 物理 /
//          科学实验室 / 计算机教室 / 教师办公室兼广播室）+ 走廊图书角 / 直饮水机
//        · 校园：电动校门 + 门卫室 + 校名石 + 围墙栏杆 + 升旗台（国旗）+ 篮球半场（篮架）+ 乒乓球台×2 + 绿化 + 宣传栏 + 路灯
//        · 真交互（F）：讲台「上一堂课」随机抽题（对错都有解析，答对 +学识 +课堂笔记）、科学实验（4 个轮换实验，+学识 +实验报告）、
//          计算机「上机」（校园终端：公告 / 课程表 / 领电子题单）、走廊图书角 / 图书馆借阅（读完打卡 +学识）、
//          广播台「校园广播」、升旗台「升旗仪式」、直饮水机喝水 +5HP、篮球架投篮小游戏、校门导览牌（平面图）
//   ② 星城市民图书馆（x -116..-84, z 117..139，32×22m，门朝北临学府路）
//        · 入口大厅 + 借阅台（自助借还）+ 书架区 8 组（文学 / 科学 / 历史 / 少儿 / 报刊…）+ 阅览长桌×2 + 电子检索终端 + 报刊架
//        · 真交互（F）：借阅台 / 自助借还机 —— 10 本书目（借阅·阅读·读完打卡，首次读完 +学识 +项目标书 ×1）；
//          检索终端 —— 馆藏查询 / 下载电子资料（CD 60s）；阅览桌「静心阅读」+8HP；报刊架看今日头条
//   ③ 城市公用电话亭 ×10（人行道旁，全部可用）
//        · 按 F 拿起听筒 → 拨号盘界面（LCD 屏 / 3×4 按键 / 拨号音 / 呼叫 / 挂断 / 退格 + 号码簿一键拨号）
//        · 真实可拨号码：110 报警（自首消除通缉）/ 119 火警 / 120 急救（+25HP）/ 122 交通事故 / 114 查号台 /
//          12117 报时台 / 62008888 实验学校总机（校园广播）/ 62001140 市图书馆 / 5566 星城快餐外卖（$15，10 秒后送达 +30HP）/
//          12345 市民热线；其余号码提示空号；每次接通扣电话费 $0.5
//   · 全部几何按材质合批（Builder），碰撞用 m.addBox（室内隔墙 / 家具 / 围墙 / 电话亭三面），登记 npcSpots / lootSpots / radarRects
//   · 由 map.js 在 buildInfraPro 之后调用：this.civic = buildCivicPro(this)；运行时 main.js：G.civic = new CivicSystem(G)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const CIVIC_INFO = { name: '滨海实验学校 · 星城市民图书馆 · 公用电话亭', en: 'PUBLIC SERVICE BUILDINGS', version: '4.68' };

/* 选址（v4.68 实测净空：不与任何碰撞体 / 道路 / 载具点 / NPC / 空地 / 地下入口冲突） */
export const CIVIC_SITES = {
  school:  { x: 56,  z: 390, rot: 0,        w: 58, d: 16, yard: 20 },   // 校园中心；教学楼在北半，操场在南半，门朝南 (+z)
  library: { x: -100, z: 128, rot: Math.PI,  w: 32, d: 22 },             // 门朝北 (-z) 临路
  booths: [
    { x: -51,  z: -68,  dx: 0,  dz: 1 },   // 路在南侧 → 门朝 +z
    { x: -68,  z: 15,   dx: 1,  dz: 0 },   // 路在东侧 → 门朝 +x
    { x: -68,  z: 73,   dx: 1,  dz: 0 },
    { x: 38,   z: -73,  dx: -1, dz: 0 },   // 路在西侧 → 门朝 -x
    { x: 45,   z: 68,   dx: 0,  dz: -1 },  // 路在北侧 → 门朝 -z
    { x: 96,   z: -73,  dx: 1,  dz: 0 },
    { x: -112, z: -82,  dx: 1,  dz: 0 },
    { x: -21,  z: 96,   dx: 0,  dz: 1 },
    { x: 384,  z: -8,   dx: 0,  dz: 1 },
    { x: 8,    z: 336,  dx: -1, dz: 0 },
  ],
};

/* ───────────────────────── 调色板（按 key 合批） ───────────────────────── */
const PAL = {
  wall:      { c: 0xf1ece0, r: 0.9,  m: 0.02 },   // 室内乳白墙
  wallBlue:  { c: 0xdfe9f2, r: 0.88, m: 0.02 },
  wallBase:  { c: 0x3f6f96, r: 0.78, m: 0.05 },   // 墙裙校园蓝
  wallBaseG: { c: 0x2f7f6a, r: 0.78, m: 0.05 },
  trim:      { c: 0xcfc6b4, r: 0.8,  m: 0.03 },
  concrete:  { c: 0xb9b4a8, r: 0.95, m: 0.02 },
  concreteL: { c: 0xd6d2c6, r: 0.92, m: 0.02 },
  brick:     { c: 0x9c5a44, r: 0.92, m: 0.02 },
  brickD:    { c: 0x7c4334, r: 0.92, m: 0.02 },
  steel:     { c: 0xb8c2cc, r: 0.34, m: 0.82 },
  dsteel:    { c: 0x3b444e, r: 0.5,  m: 0.68 },
  iron:      { c: 0x23272c, r: 0.52, m: 0.65 },
  wood:      { c: 0xb0895a, r: 0.72, m: 0.04 },   // 课桌木
  dwood:     { c: 0x7a5a3a, r: 0.78, m: 0.04 },
  deskTop:   { c: 0xd8c7a4, r: 0.62, m: 0.05 },
  white:     { c: 0xf4f7f9, r: 0.55, m: 0.04 },
  cream:     { c: 0xe9e3d2, r: 0.82, m: 0.02 },
  paper:     { c: 0xf1efe6, r: 0.92, m: 0.0 },
  black:     { c: 0x14171a, r: 0.55, m: 0.3 },
  rubber:    { c: 0x23272c, r: 0.9,  m: 0.05 },
  red:       { c: 0xc4373c, r: 0.5,  m: 0.12 },
  redD:      { c: 0x8f2226, r: 0.6,  m: 0.1 },
  yellow:    { c: 0xe2b73e, r: 0.5,  m: 0.12 },
  orange:    { c: 0xe07a2e, r: 0.55, m: 0.14 },
  green:     { c: 0x3f8f5a, r: 0.6,  m: 0.05 },
  greenD:    { c: 0x1f4d3a, r: 0.8,  m: 0.04 },   // 黑板绿
  blue:      { c: 0x2c6cb0, r: 0.55, m: 0.18 },
  blueD:     { c: 0x1c4f8f, r: 0.5,  m: 0.25 },
  teal:      { c: 0x2f8f8a, r: 0.5,  m: 0.14 },
  fabBlue:   { c: 0x2f6fa8, r: 0.92, m: 0.0 },
  fabRed:    { c: 0xb4554d, r: 0.92, m: 0.0 },
  fabGreen:  { c: 0x3c9384, r: 0.92, m: 0.0 },
  fabYellow: { c: 0xd9b04a, r: 0.92, m: 0.0 },
  fabGrey:   { c: 0x8b96a1, r: 0.92, m: 0.0 },
  leaf:      { c: 0x2f7a46, r: 0.9,  m: 0.0 },
  leaf2:     { c: 0x3f9552, r: 0.9,  m: 0.0 },
  bush:      { c: 0x3a8a52, r: 0.9,  m: 0.0 },
  trunk:     { c: 0x5a4230, r: 0.95, m: 0.0 },
  soil:      { c: 0x4a382a, r: 1.0,  m: 0.0 },
  stone:     { c: 0x7c7f86, r: 0.85, m: 0.04 },
  stoneD:    { c: 0x4f545c, r: 0.82, m: 0.06 },
  glass:     { c: 0xbfe6ff, r: 0.06, m: 0.2, o: 0.24, tr: true },
  glassD:    { c: 0x7fb6c9, r: 0.08, m: 0.25, o: 0.42, tr: true },
  court:     { c: 0x2f5f8f, r: 0.85, m: 0.02 },
  courtR:    { c: 0xa44a3a, r: 0.85, m: 0.02 },
  track:     { c: 0xa8503c, r: 0.9,  m: 0.02 },
  grass:     { c: 0x3f8a52, r: 0.95, m: 0.0 },
  bookA:     { c: 0xb04a4a, r: 0.8,  m: 0.0 },
  bookB:     { c: 0x3f6fa8, r: 0.8,  m: 0.0 },
  bookC:     { c: 0x3f8f6a, r: 0.8,  m: 0.0 },
  bookD:     { c: 0xc89a3a, r: 0.8,  m: 0.0 },
  bookE:     { c: 0x7a5fa8, r: 0.8,  m: 0.0 },
  bookF:     { c: 0xd8d2c0, r: 0.85, m: 0.0 },
  scrB:      { b: 0x7fd8ff },                      // 屏幕青
  scrG:      { b: 0x6bff9a },                      // 终端绿
  scrA:      { b: 0xffb347 },
  lampOn:    { b: 0xfffdf4 },
  lampWarm:  { b: 0xfff1c9 },
  redLight:  { b: 0xff3242 },
  greenExit: { b: 0x3dff88 },
  phoneTeal: { c: 0x1f7f86, r: 0.42, m: 0.35 },
  phoneBlue: { c: 0x2a5fa8, r: 0.42, m: 0.3 },
};

const _mats = new Map();
function matOf(key) {
  if (_mats.has(key)) return _mats.get(key);
  const p = PAL[key] || PAL.white;
  let mat;
  if (p.b != null) mat = new THREE.MeshBasicMaterial({ color: p.b });
  else {
    const opt = { color: p.c, roughness: p.r == null ? 0.8 : p.r, metalness: p.m || 0 };
    if (p.tr) { opt.transparent = true; opt.opacity = p.o == null ? 0.5 : p.o; opt.depthWrite = false; }
    mat = new THREE.MeshStandardMaterial(opt);
  }
  mat.name = 'civic_' + key;
  _mats.set(key, mat);
  return mat;
}

/* ───────────────────────── 合批构建器 ───────────────────────── */
class Builder {
  constructor() { this.b = new Map(); this.n = 0; }
  add(key, g) { let a = this.b.get(key); if (!a) { a = []; this.b.set(key, a); } a.push(g); this.n++; }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.add(key, g);
  }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, rz = 0, ry = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 10);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z); this.add(key, g);
  }
  sphere(key, r, x, y, z, ws = 8, hs = 6, sy = 1) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    if (sy !== 1) g.scale(1, sy, 1);
    g.translate(x, y, z); this.add(key, g);
  }
  flush(parent) {
    let meshes = 0, tris = 0;
    for (const [key, list] of this.b) {
      if (!list.length) continue;
      let geo = null;
      try { geo = BufferGeometryUtils.mergeGeometries(list, false); } catch (e) { geo = null; }
      if (!geo) {
        for (const g of list) { const me = new THREE.Mesh(g, matOf(key)); me.castShadow = true; me.receiveShadow = true; parent.add(me); meshes++; }
        continue;
      }
      for (const g of list) g.dispose();
      const tr = (PAL[key] || {}).tr;
      const mesh = new THREE.Mesh(geo, matOf(key));
      mesh.castShadow = !tr; mesh.receiveShadow = !tr; mesh.name = 'civic_' + key;
      parent.add(mesh); meshes++;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3 | 0;
    }
    return { meshes, tris };
  }
}

/* ───────────────────────── 小工具 ───────────────────────── */
function makeFrame(cx, cz, rot) {
  const c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot));
  const P = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  const B = (lx0, lz0, lx1, lz1) => { const [ax, az] = P(lx0, lz0), [bx, bz] = P(lx1, lz1); return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]; };
  return { cx, cz, rot, c, s, P, B };
}
function addSignPlane(parent, m, F, lines, o) {
  // lines: [{ t:'文字', s:相对高度字号, c:'#fff', f:'900 权重', y:0..1 位置 }]；o: { w, h, lx, ly, lz, ry=0, W=512, H, bg='#0b1622', border='#3ee6ff', frame=true }
  const W = o.W || 512, H = o.H || Math.max(64, Math.round(W * o.h / o.w));
  const tex = m._canvasTex(W, H, (ctx) => {
    const bg = o.bg || '#0b1622', bd = o.border || '#3ee6ff';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (o.frame !== false) { ctx.strokeStyle = bd; ctx.lineWidth = Math.max(3, H * 0.035); ctx.strokeRect(ctx.lineWidth / 2 + 2, ctx.lineWidth / 2 + 2, W - ctx.lineWidth - 4, H - ctx.lineWidth - 4); }
    if (o.draw) { try { o.draw(ctx, W, H); } catch (e) {} }
    for (const ln of (lines || [])) {
      ctx.fillStyle = ln.c || '#ffffff';
      ctx.textAlign = ln.align || 'center'; ctx.textBaseline = 'middle';
      const fs = Math.max(8, Math.round(H * (ln.s || 0.4)));
      ctx.font = `${ln.f || 900} ${fs}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif`;
      const x = ln.align === 'left' ? W * 0.06 : W / 2;
      ctx.fillText(ln.t, x, H * (ln.y == null ? 0.5 : ln.y));
    }
  });
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.transparent, toneMapped: false });
  mat.name = 'civic_sign';
  const me = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), mat);
  const [wx, wz] = F.P(o.lx, o.lz);
  me.position.set(wx, o.ly, wz); me.rotation.y = F.rot + (o.ry || 0);
  parent.add(me);
  return me;
}

/* ═══════════════════════════════════════════════════════════════════════════
   buildCivicPro(m) —— 学校 / 图书馆 / 电话亭 静态构建 + 交互点登记
   ═══════════════════════════════════════════════════════════════════════════ */
export function buildCivicPro(m) {
  if (!m || m.civic) return m && m.civic;
  const root = m.group || m.scene;
  const grp = new THREE.Group(); grp.name = 'civicpro'; root.add(grp);
  const BX = new Builder();
  const stats = { schoolRooms: 0, schoolParts: 0, libraryShelves: 0, libraryParts: 0, booths: 0, signs: 0, npcs: 0, loot: 0, colliders: 0, meshes: 0, tris: 0 };
  const col0 = m.colliders.length, npc0 = (m.npcSpots || []).length, loot0 = (m.lootSpots || []).length;
  const pts = [];
  m.civicPoints = pts;
  const civic = {
    points: pts, stats, sites: CIVIC_SITES,
    info() { return { version: CIVIC_INFO.version, name: CIVIC_INFO.name, en: CIVIC_INFO.en, points: pts.length, school: this.schoolInfo || null, library: this.libraryInfo || null, booths: (this.booths || []).length, rooms: stats.schoolRooms, npcs: stats.npcs, loot: stats.loot, signs: stats.signs, meshes: stats.meshes, tris: stats.tris, colliders: stats.colliders }; },
  };
  m.civic = civic;
  const addPt = (id, kind, name, lx, lz, o = {}) => {
    const F = o.F || null; let wx, wz;
    if (F) [wx, wz] = F.P(lx, lz); else { wx = lx; wz = lz; }
    const pt = { id, kind, name, x: wx, z: wz, y: o.y == null ? 0.15 : o.y, r: o.r || 2.4, ...(o.extra || {}) };
    pts.push(pt); return pt;
  };
  // 局部坐标 → 世界 的便捷构造（F 为当前建筑/亭子的 frame）
  let F = makeFrame(0, 0, 0);
  const B = {
    box(key, w, h, d, lx, ly, lz, lry = 0) { const [wx, wz] = F.P(lx, lz); BX.box(key, w, h, d, wx, ly, wz, F.rot + lry); },
    cyl(key, rt, rb, h, seg, lx, ly, lz, rx = 0, rz = 0) { const [wx, wz] = F.P(lx, lz); BX.cyl(key, rt, rb, h, seg, wx, ly, wz, rx, rz, F.rot); },
    sph(key, r, lx, ly, lz, ws = 8, hs = 6, sy = 1) { const [wx, wz] = F.P(lx, lz); BX.sphere(key, r, wx, ly, wz, ws, hs, sy); },
    col(lx0, lz0, lx1, lz1, y0, y1, mat = 'concrete', local) {
      const [x0, z0, x1, z1] = local ? [lx0, lz0, lx1, lz1] : F.B(lx0, lz0, lx1, lz1);
      m.addBox(x0, y0, z0, x1, y1, z1, mat);
    },
  };

  /* ═══════════════════════════════════════════════════════════════════════
     ① 滨海实验学校
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const S = CIVIC_SITES.school;
    F = makeFrame(S.x, S.z, S.rot);
    const W = S.w, D = S.d, YD = S.yard, CD = D + YD;       // 校园 58 × 36
    const zB0 = -CD / 2, zB1 = zB0 + D;                       // 教学楼局部 z：-18 .. -2
    const [bx0, bz0, bx1, bz1] = F.B(-W / 2, zB0, W / 2, zB1);
    const doorLocalZ = zB1, [dxw, dzw] = F.P(0, doorLocalZ);
    const doorSide = S.rot === 0 ? 'south' : S.rot === Math.PI ? 'north' : S.rot === Math.PI / 2 ? 'east' : 'west';
    const doorPos = (doorSide === 'south' || doorSide === 'north') ? dxw : dzw;
    const HH = 10.4, H1 = 3.65, FY = 0.15, YC = H1 - 0.02;
    m._enterableBuilding({
      x0: bx0, z0: bz0, x1: bx1, z1: bz1, h: HH, name: '滨海实验学校', sub: 'BINHAI EXPERIMENTAL SCHOOL · 厚德 博学 笃行',
      accent: '#3d8bff', facade: 0xf0e6d2, doorSide, doorPos, light: true,
      shopStyle: { floor: 'linoleum', ceil: 'acoustic', lamp: 'panel', light: 0xeaf3ff }, props: [],
    });
    const T = 0.3;                                       // 外墙厚（与 _enterableBuilding 一致）
    const xL = -W / 2 + T, xR = W / 2 - T;               // 室内 x：-28.7 .. 28.7
    const zN = zB0 + T, zS = zB1 - T;                    // 室内 z：-17.7 .. -2.3
    const zC = zS - 2.8 - 0.1;                           // 走廊北墙中心：-5.1（走廊深 2.7）
    const zh = 0.22;                                     // 内隔墙厚
    const span = xR - xL, RW = span / 6;
    const rcx = (i) => xL + RW * (i + 0.5);
    const ROOMS = [
      { key: 'c0', name: '初一(1)班', subj: '数学', en: 'CLASS 1-1 · MATH' },
      { key: 'c1', name: '初一(2)班', subj: '英语', en: 'CLASS 1-2 · ENGLISH' },
      { key: 'c2', name: '初二(1)班', subj: '物理', en: 'CLASS 2-1 · PHYSICS' },
      { key: 'lab', name: '科学实验室', subj: '实验', en: 'SCIENCE LAB' },
      { key: 'pc', name: '计算机教室', subj: '信息', en: 'COMPUTER ROOM' },
      { key: 'office', name: '教师办公室', subj: '办公', en: 'FACULTY OFFICE' },
    ];
    const roomRange = (i) => [xL + RW * i + (i > 0 ? zh / 2 : 0), xL + RW * (i + 1) - (i < 5 ? zh / 2 : 0)];

    /* —— 内隔墙：走廊北墙（带 6 个门洞）+ 5 道房间隔墙 —— */
    const wallPiece = (lx0, lz0, lx1, lz1, y0, y1, key) => {
      B.box(key, lx1 - lx0, y1 - y0, lz1 - lz0, (lx0 + lx1) / 2, (y0 + y1) / 2, (lz0 + lz1) / 2);
      B.col(lx0, lz0, lx1, lz1, y0, y1, 'concrete');
    };
    {
      const doors = ROOMS.map((_, i) => [rcx(i) - 0.78, rcx(i) + 0.78]);
      let cur = xL;
      for (const [a, b] of doors) {
        if (a > cur + 0.02) {
          B.box('wallBase', a - cur, 1.0, zh, (cur + a) / 2, FY + 0.5, zC); B.box('wall', a - cur, YC - FY - 1.0, zh, (cur + a) / 2, (FY + 1.0 + YC) / 2, zC);
          B.col(cur, zC - zh / 2, a, zC + zh / 2, FY, YC, 'concrete');
        }
        // 门洞过梁
        B.box('wall', b - a, YC - (FY + 2.3), zh, (a + b) / 2, (FY + 2.3 + YC) / 2, zC);
        B.col(a, zC - zh / 2, b, zC + zh / 2, FY + 2.3, YC, 'concrete');
        // 门框（装饰）：两侧立柱 + 门牌
        for (const sx of [a - 0.05, b + 0.05]) B.box('trim', 0.12, 2.3, zh + 0.06, sx, FY + 1.15, zC);
        B.box('dwood', b - a + 0.2, 0.1, zh + 0.08, (a + b) / 2, FY + 2.34, zC);
        cur = b;
      }
      if (xR > cur + 0.02) {
        B.box('wallBase', xR - cur, 1.0, zh, (cur + xR) / 2, FY + 0.5, zC); B.box('wall', xR - cur, YC - FY - 1.0, zh, (cur + xR) / 2, (FY + 1.0 + YC) / 2, zC);
        B.col(cur, zC - zh / 2, xR, zC + zh / 2, FY, YC, 'concrete');
      }
      for (let i = 1; i < 6; i++) {
        const px = xL + RW * i;
        wallPiece(px - zh / 2, zN, px + zh / 2, zC - zh / 2, FY, YC, 'wall');
        B.box('wallBase', 0.26, 1.0, zC - zh / 2 - zN, px, FY + 0.5, (zN + zC - zh / 2) / 2);
      }
    }
    /* —— 走廊灯具 / 踢脚线 / 天花板灯带（视觉） —— */
    for (let lx = xL + 3; lx < xR - 1; lx += 5.2) B.box('lampOn', 1.3, 0.05, 0.3, lx, YC - 0.1, -3.65);
    B.box('trim', span, 0.18, 0.04, 0, FY + 0.09, zS - 0.02);   // 走廊踢脚线
    B.box('trim', span, 0.18, 0.04, 0, FY + 0.09, zN + 0.02);

    /* —— 各房间黑板 + 门牌 —— */
    const boardFor = (i, title, sub, lines) => {
      const [ra, rb] = roomRange(i), cx = (ra + rb) / 2;
      B.box('dwood', 4.5, 1.42, 0.1, cx, FY + 2.05, zN + 0.07);            // 框
      B.box('greenD', 4.3, 1.24, 0.06, cx, FY + 2.05, zN + 0.12);          // 板面（立体）
      B.box('steel', 4.3, 0.06, 0.16, cx, FY + 1.36, zN + 0.16);           // 粉笔槽
      addSignPlane(grp, m, F, lines, { w: 4.24, h: 1.18, lx: cx, ly: FY + 2.05, lz: zN + 0.152, ry: 0, W: 768, H: 214, bg: '#1f4d3a', border: '#d9e8dc', frame: true });
      // 门牌（走廊侧，挂门洞旁）
      addSignPlane(grp, m, F, [{ t: title, s: 0.5, y: 0.36, c: '#fff' }, { t: sub, s: 0.26, y: 0.76, c: '#8fd0ff', f: 600 }], { w: 1.5, h: 0.5, lx: rcx(i) + 1.72, ly: FY + 2.42, lz: zC + zh / 2 + 0.03, ry: 0, W: 384, bg: '#143a5c', border: '#5db8ff' });
      stats.signs++;
    };

    /* —— 教室（0/1/2）：讲台 / 黑板 / 课桌椅 / 卫生角 —— */
    const classRooms = [0, 1, 2];
    const deskRow = [-13.55, -12.05, -10.55, -9.05, -7.55];
    for (const i of classRooms) {
      const R = ROOMS[i], [ra, rb] = roomRange(i), cx = (ra + rb) / 2;
      boardFor(i, R.name, R.en, [
        { t: R.subj === '数学' ? '勾股定理 a² + b² = c²' : R.subj === '英语' ? "Unit 5  Practice makes perfect" : '牛顿第一定律 · 欧姆定律', s: 0.34, y: 0.32, c: '#f4f7ee' },
        { t: R.subj === '数学' ? '例：直角边 3、4 → 斜边 5   练习：6、8 → ?' : R.subj === '英语' ? '预习：Unit 6 Reading · 单词表 P48' : 'I = U / R   U = IR   串联 U = U₁ + U₂', s: 0.22, y: 0.68, c: '#cfe8d6', f: 600 },
      ]);
      // 讲台（地台 + 讲桌）
      B.box('dwood', 3.4, 0.16, 1.55, cx, FY + 0.08, zN + 1.45);
      B.col(cx - 1.7, zN + 0.68, cx + 1.7, zN + 2.22, FY, FY + 0.16, 'wood');
      B.box('wood', 1.35, 0.92, 0.62, cx, FY + 0.16 + 0.46, zN + 1.35);
      B.box('deskTop', 1.45, 0.06, 0.7, cx, FY + 0.16 + 0.95, zN + 1.35);
      B.col(cx - 0.72, zN + 1.02, cx + 0.72, zN + 1.68, FY, FY + 1.17, 'wood');
      B.box('paper', 0.34, 0.03, 0.26, cx - 0.28, FY + 1.2, zN + 1.36, 0.2);   // 教案
      B.box('red', 0.28, 0.04, 0.2, cx + 0.3, FY + 1.2, zN + 1.38, -0.15);   // 课本
      B.box('black', 0.05, 0.22, 0.05, cx + 0.52, FY + 1.31, zN + 1.25);     // 麦克风杆
      B.box('dsteel', 0.09, 0.07, 0.09, cx + 0.52, FY + 1.43, zN + 1.25);
      // 黑板旁挂钟 + 表扬栏
      B.cyl('white', 0.2, 0.2, 0.05, 14, cx + 2.65, FY + 2.55, zN + 0.09, Math.PI / 2);
      B.cyl('black', 0.21, 0.21, 0.02, 14, cx + 2.65, FY + 2.55, zN + 0.06, Math.PI / 2);
      // 学生课桌椅 4 × 5
      for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) {
        const dx = cx + (c - 1.5) * 1.78, dz = deskRow[r];
        B.box('wood', 1.18, 0.05, 0.48, dx, FY + 0.74, dz);
        B.box('deskTop', 1.2, 0.04, 0.5, dx, FY + 0.78, dz);
        B.box('dsteel', 0.05, 0.72, 0.44, dx - 0.52, FY + 0.37, dz);
        B.box('dsteel', 0.05, 0.72, 0.44, dx + 0.52, FY + 0.37, dz);
        B.box('dsteel', 0.9, 0.04, 0.06, dx, FY + 0.2, dz, 0, 0, 0);
        B.col(dx - 0.6, dz - 0.25, dx + 0.6, dz + 0.25, FY, FY + 0.8, 'wood');
        if (r === 0 || r === 2) { B.box('paper', 0.24, 0.02, 0.18, dx - 0.25, FY + 0.81, dz, 0.12); B.box('blue', 0.22, 0.03, 0.16, dx + 0.27, FY + 0.82, dz, -0.1); }
        // 椅子
        B.box('wood', 0.44, 0.045, 0.42, dx, FY + 0.44, dz + 0.62);
        B.box('wood', 0.44, 0.42, 0.045, dx, FY + 0.68, dz + 0.83);
        for (const sx of [-0.19, 0.19]) for (const sz of [0.45, 0.8]) B.box('dsteel', 0.035, 0.44, 0.035, dx + sx, FY + 0.22, dz + sz);
        B.box('fabBlue', 0.4, 0.025, 0.05, dx, FY + 0.47, dz + 0.6);
      }
      // 后墙（南墙内侧沿走廊墙？用走廊侧内墙空白）：拖把桶 / 垃圾桶 / 班级文化栏
      addSignPlane(grp, m, F, [{ t: `${R.name} · 班级文化栏`, s: 0.36, y: 0.34 }, { t: '学习园地 · 光荣榜 · 课程表', s: 0.24, y: 0.72, c: '#ffe08a', f: 600 }], { w: 2.3, h: 1.1, lx: ra + 1.45, ly: FY + 1.75, lz: zN + 0.03, ry: 0, W: 512, bg: '#f3ead6', border: '#b08a4a' });
      stats.signs++;
      // 教室角落：书架 + 绿植
      B.box('dwood', 1.5, 0.9, 0.36, rb - 0.95, FY + 0.45, zN + 0.2);
      B.box('bookA', 0.9, 0.18, 0.24, rb - 0.95, FY + 0.99, zN + 0.2);
      B.cyl('brick', 0.2, 0.16, 0.36, 10, rb - 0.45, FY + 0.18, zC - 0.42);
      B.sph('leaf', 0.34, rb - 0.45, FY + 0.62, zC - 0.42, 7, 5);
      // 讲台交互点
      addPt('school_class_' + i, 'class', `${R.name} 讲台`, cx, zN + 2.75, { r: 2.3, extra: { room: R.name, subject: R.subj, roomKey: R.key } });
      // 任课老师 NPC（讲台后）+ 学生 NPC（课桌过道）
      m.npcSpots.push({ x: F.P(cx, zN + 0.75)[0], z: F.P(cx, zN + 0.75)[1], y: FY, yaw: S.rot + Math.PI, kind: 'stand', roleName: `${R.subj}老师`, region: 'town' });
      for (let s = 0; s < 3; s++) {
        const sx = cx + (s === 0 ? -2.9 : s === 1 ? 2.9 : -2.9), sz = s === 2 ? -9.2 : -10.6;
        m.npcSpots.push({ x: F.P(sx, sz)[0], z: F.P(sx, sz)[1], y: FY, yaw: S.rot + (s === 1 ? Math.PI : 0), kind: 'stand', roleName: '学生', region: 'town' });
      }
      stats.schoolParts++;
    }

    /* —— 科学实验室（room 3） —— */
    {
      const i = 3, [ra, rb] = roomRange(i), cx = (ra + rb) / 2, R = ROOMS[i];
      boardFor(i, R.name, R.en, [{ t: '科学实验室 · 安全守则', s: 0.34, y: 0.3, c: '#f4f7ee' }, { t: '① 规范操作 ② 戴护目镜 ③ 不尝不闻 ④ 废液回收', s: 0.2, y: 0.66, c: '#cfe8d6', f: 600 }]);
      // 教师演示台（北侧）
      B.box('stoneD', 2.8, 0.06, 1.0, cx, FY + 0.9, zN + 1.55);
      B.box('white', 2.6, 0.86, 0.86, cx, FY + 0.43, zN + 1.55);
      B.col(cx - 1.4, zN + 1.05, cx + 1.4, zN + 2.05, FY, FY + 0.95, 'metal');
      for (const sx of [-0.7, 0.7]) { B.cyl('glass', 0.09, 0.07, 0.24, 10, cx + sx, FY + 1.05, zN + 1.5); B.cyl('scrB', 0.06, 0.06, 0.16, 10, cx + sx, FY + 0.98, zN + 1.5); }
      B.box('scrG', 0.22, 0.14, 0.04, cx, FY + 1.12, zN + 1.3);   // 示波器屏
      // 学生实验台 2 × 3（带水槽与试剂架）
      for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) {
        const px = cx + (c - 0.5) * 3.7, pz = -14.3 + r * 2.75;
        B.box('white', 2.6, 0.82, 0.95, px, FY + 0.41, pz);
        B.box('stoneD', 2.72, 0.07, 1.06, px, FY + 0.86, pz);
        B.col(px - 1.35, pz - 0.52, px + 1.35, pz + 0.52, FY, FY + 0.9, 'metal');
        B.box('steel', 0.5, 0.06, 0.36, px - 0.85, FY + 0.9, pz);           // 水槽
        B.box('steel', 0.04, 0.26, 0.04, px - 1.05, FY + 1.04, pz - 0.15); // 水龙头
        B.box('wood', 1.1, 0.3, 0.16, px + 0.65, FY + 1.04, pz + 0.34);    // 试剂架
        for (let k = 0; k < 4; k++) B.cyl(k % 2 ? 'glassD' : 'glass', 0.045, 0.045, 0.16, 8, px + 0.25 + k * 0.24, FY + 1.27, pz + 0.34);
        B.cyl('glass', 0.08, 0.06, 0.2, 10, px + 0.25, FY + 0.99, pz - 0.2);
        B.cyl('yellow', 0.055, 0.055, 0.16, 10, px + 0.55, FY + 0.97, pz - 0.28);
      }
      // 仪器柜（西墙）+ 灭火器
      B.box('cream', 0.55, 2.0, 3.0, ra + 0.55, FY + 1.0, zN + 2.4);
      for (let k = 0; k < 3; k++) B.box('glassD', 0.03, 0.52, 2.7, ra + 0.84, FY + 0.6 + k * 0.6, zN + 2.4);
      B.col(ra + 0.25, zN + 0.9, ra + 0.85, zN + 3.9, FY, FY + 2.0, 'metal');
      B.cyl('red', 0.1, 0.1, 0.5, 10, rb - 0.5, FY + 0.25, zC - 0.4); B.cyl('black', 0.04, 0.05, 0.14, 8, rb - 0.5, FY + 0.55, zC - 0.4);
      addPt('school_lab', 'lab', '科学实验室 实验台', cx, zN + 3.2, { r: 2.5 });
      m.npcSpots.push({ x: F.P(ra + 1.9, zN + 2.4)[0], z: F.P(ra + 1.9, zN + 2.4)[1], y: FY, yaw: S.rot + 0, kind: 'stand', roleName: '实验员', region: 'town' });
      for (const [nx, nz] of [[cx - 1.85, -12.9], [cx + 1.85, -10.2]]) m.npcSpots.push({ x: F.P(nx, nz)[0], z: F.P(nx, nz)[1], y: FY, yaw: S.rot + 0, kind: 'stand', roleName: '学生', region: 'town' });
      stats.schoolParts++;
    }

    /* —— 计算机教室（room 4） —— */
    {
      const i = 4, [ra, rb] = roomRange(i), cx = (ra + rb) / 2, R = ROOMS[i];
      boardFor(i, R.name, R.en, [{ t: '信息技术 · 上机课', s: 0.34, y: 0.3, c: '#f4f7ee' }, { t: '今日任务：完成电子题单 · 注意坐姿与用眼卫生', s: 0.2, y: 0.66, c: '#cfe8d6', f: 600 }]);
      // 教师机
      B.box('wood', 1.5, 0.76, 0.7, cx, FY + 0.38, zN + 1.4); B.col(cx - 0.78, zN + 1.03, cx + 0.78, zN + 1.77, FY, FY + 0.8, 'wood');
      B.box('black', 0.62, 0.4, 0.04, cx, FY + 1.08, zN + 1.28); B.box('scrB', 0.56, 0.34, 0.02, cx, FY + 1.08, zN + 1.26);
      B.box('black', 0.05, 0.2, 0.05, cx, FY + 0.86, zN + 1.28);
      // 学生机 4 列 × 3 排
      const pcPos = [];
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
        const px = cx + (c - 1.5) * 1.82, pz = -13.8 + r * 2.35;
        B.box('deskTop', 1.35, 0.05, 0.68, px, FY + 0.74, pz);
        B.box('wood', 1.28, 0.68, 0.62, px, FY + 0.38, pz);
        B.col(px - 0.68, pz - 0.34, px + 0.68, pz + 0.34, FY, FY + 0.78, 'wood');
        // 显示器（CRT 厚背）
        B.box('cream', 0.56, 0.44, 0.1, px, FY + 1.02, pz - 0.18);
        B.box('cream', 0.3, 0.3, 0.22, px, FY + 1.0, pz - 0.05);
        B.box('scrB', 0.48, 0.36, 0.02, px, FY + 1.02, pz - 0.235);
        B.box('dsteel', 0.14, 0.06, 0.14, px, FY + 0.78, pz - 0.16);
        // 键盘 + 鼠标 + 机箱
        B.box('cream', 0.48, 0.035, 0.17, px, FY + 0.79, pz + 0.1);
        B.box('cream', 0.07, 0.03, 0.1, px + 0.42, FY + 0.79, pz + 0.12);
        B.box('cream', 0.2, 0.42, 0.44, px - 0.52, FY + 0.21, pz + 0.02);
        if (c === 0 && r === 1) pcPos.push([px, pz]);
        // 椅子
        B.box('wood', 0.42, 0.045, 0.4, px, FY + 0.44, pz + 0.62); B.box('wood', 0.42, 0.4, 0.045, px, FY + 0.66, pz + 0.82);
        for (const sx of [-0.18, 0.18]) for (const sz of [0.46, 0.78]) B.box('dsteel', 0.035, 0.44, 0.035, px + sx, FY + 0.22, pz + sz);
      }
      // 机柜 + 交换机（北墙角）
      B.box('dsteel', 0.7, 1.8, 0.7, rb - 0.75, FY + 0.9, zN + 0.55);
      for (let k = 0; k < 5; k++) B.box('scrG', 0.5, 0.02, 0.02, rb - 0.75, FY + 0.5 + k * 0.3, zN + 0.91);
      B.col(rb - 1.1, zN + 0.2, rb - 0.4, zN + 0.9, FY, FY + 1.8, 'metal');
      addPt('school_pc', 'pc', '计算机教室 教师机', cx, zN + 2.5, { r: 2.5 });
      m.npcSpots.push({ x: F.P(cx, zN + 0.85)[0], z: F.P(cx, zN + 0.85)[1], y: FY, yaw: S.rot + Math.PI, kind: 'stand', roleName: '信息老师', region: 'town' });
      for (const [nx, nz] of [[cx - 2.6, -13.1], [cx + 1.8, -13.1]]) m.npcSpots.push({ x: F.P(nx, nz)[0], z: F.P(nx, nz)[1], y: FY, yaw: S.rot + 0, kind: 'stand', roleName: '学生', region: 'town' });
      stats.schoolParts++;
    }

    /* —— 教师办公室 / 广播室（room 5） —— */
    {
      const i = 5, [ra, rb] = roomRange(i), cx = (ra + rb) / 2, R = ROOMS[i];
      boardFor(i, R.name, R.en, [{ t: '教师办公室 · 校园广播站', s: 0.32, y: 0.32, c: '#f4f7ee' }, { t: '值班：今日广播员 李老师 · 广播时间 12:00 / 16:30', s: 0.2, y: 0.68, c: '#cfe8d6', f: 600 }]);
      // 广播设备台（北墙）：控制台 + 调音台 + 话筒 + 功放 + 喇叭
      B.box('dsteel', 3.0, 0.78, 0.8, cx - 0.4, FY + 0.39, zN + 0.75);
      B.col(cx - 1.9, zN + 0.35, cx + 1.1, zN + 1.15, FY, FY + 0.82, 'metal');
      B.box('black', 1.4, 0.08, 0.55, cx - 0.7, FY + 0.84, zN + 0.72);
      for (let k = 0; k < 7; k++) { B.box('steel', 0.06, 0.07, 0.06, cx - 1.28 + k * 0.19, FY + 0.9, zN + 0.62); }
      B.box('scrG', 0.34, 0.16, 0.03, cx - 0.02, FY + 0.92, zN + 0.85);
      B.cyl('red', 0.05, 0.05, 0.05, 10, cx - 1.25, FY + 0.9, zN + 0.85);
      // 话筒（悬臂）
      B.box('dsteel', 0.03, 0.5, 0.03, cx + 0.55, FY + 1.08, zN + 0.7);
      B.box('dsteel', 0.28, 0.03, 0.03, cx + 0.44, FY + 1.32, zN + 0.7, 0, 0, 0.3);
      B.box('black', 0.06, 0.16, 0.06, cx + 0.3, FY + 1.32, zN + 0.65, 0, 0.5, 0);
      B.cyl('black', 0.05, 0.05, 0.06, 10, cx + 0.24, FY + 1.34, zN + 0.6, Math.PI / 2);
      // 功放 + 机柜
      B.box('black', 0.7, 0.5, 0.36, cx + 1.55, FY + 0.5, zN + 0.42);
      B.box('scrB', 0.5, 0.1, 0.02, cx + 1.55, FY + 0.65, zN + 0.61);
      B.cyl('greenExit', 0.05, 0.05, 0.03, 10, cx + 1.55, FY + 0.38, zN + 0.61, Math.PI / 2);
      // 墙角壁挂喇叭 ×2
      for (const sx of [cx - 1.9, cx + 2.6]) { B.box('cream', 0.28, 0.28, 0.24, sx, FY + 2.6, zN + 0.16); B.cyl('dsteel', 0.11, 0.11, 0.03, 10, sx, FY + 2.6, zN + 0.2, Math.PI / 2); }
      // 教师办公桌 ×2（南侧靠走廊墙，面向北）
      for (const ox of [ra + 1.9, ra + 4.6]) {
        B.box('wood', 1.6, 0.76, 0.7, ox, FY + 0.38, zC - 1.15);
        B.box('deskTop', 1.68, 0.05, 0.76, ox, FY + 0.78, zC - 1.15);
        B.col(ox - 0.82, zC - 1.52, ox + 0.82, zC - 0.78, FY, FY + 0.8, 'wood');
        B.box('paper', 0.3, 0.04, 0.22, ox - 0.35, FY + 0.82, zC - 1.2, 0.18);
        B.box('paper', 0.28, 0.04, 0.22, ox - 0.28, FY + 0.82, zC - 1.16, -0.12);
        B.box('blue', 0.26, 0.05, 0.2, ox + 0.36, FY + 0.83, zC - 1.12, 0.1);
        B.box('cream', 0.3, 0.2, 0.22, ox + 0.05, FY + 0.92, zC - 1.2);      // 笔筒杯
        B.box('wood', 0.44, 0.045, 0.42, ox + 0.05, FY + 0.44, zC - 0.5);
        B.box('wood', 0.44, 0.42, 0.045, ox + 0.05, FY + 0.68, zC - 0.3);
        B.box('fabGrey', 0.4, 0.03, 0.05, ox + 0.05, FY + 0.47, zC - 0.52);
      }
      // 文件柜（loot）+ 荣誉墙
      const cabX = rb - 0.75, cabZ = zC - 0.6;
      B.box('dsteel', 0.62, 1.38, 0.46, cabX, FY + 0.69, cabZ);
      for (let k = 0; k < 3; k++) B.box('steel', 0.56, 0.34, 0.04, cabX, FY + 0.3 + k * 0.42, cabZ - 0.24);
      m.lootSpots.push({ id: 'school_filecab', kind: 'filecab', x: F.P(cabX, cabZ)[0], z: F.P(cabX, cabZ)[1], y: FY, yaw: S.rot, region: 'town' });
      B.col(cabX - 0.32, cabZ - 0.24, cabX + 0.32, cabZ + 0.24, FY, FY + 1.38, 'metal');
      addPt('school_broadcast', 'broadcast', '校园广播台', cx - 0.4, zN + 1.75, { r: 2.2 });
      m.npcSpots.push({ x: F.P(ra + 3.2, zC - 0.45)[0], z: F.P(ra + 3.2, zC - 0.45)[1], y: FY, yaw: S.rot + Math.PI, kind: 'stand', roleName: '班主任', region: 'town' });
      m.npcSpots.push({ x: F.P(cx - 0.4, zN + 1.35)[0], z: F.P(cx - 0.4, zN + 1.35)[1], y: FY, yaw: S.rot + 0, kind: 'stand', roleName: '广播员', region: 'town' });
      stats.schoolParts++;
    }

    /* —— 走廊：公告栏 / 图书角 / 直饮水机 / 展示柜 / 长椅 —— */
    {
      const czc = (zC + 0.11 + zS - 0.05) / 2;    // 走廊中线 -3.7
      // 公告栏（北墙，挂走廊侧）
      addSignPlane(grp, m, F, [{ t: '校园公告栏', s: 0.3, y: 0.2 }, { t: '· 周三下午 秋季运动会', s: 0.2, y: 0.46, c: '#fff', f: 700, align: 'left' }, { t: '· 周五 信息技术上机考试', s: 0.2, y: 0.68, c: '#fff', f: 700, align: 'left' }, { t: '· 图书馆新到科普图书 200 册', s: 0.2, y: 0.88, c: '#ffe08a', f: 700, align: 'left' }], { w: 2.8, h: 1.25, lx: xL + 3.4, ly: FY + 1.75, lz: zC + zh / 2 + 0.04, ry: 0, W: 640, bg: '#f3ead6', border: '#c79a4a' });
      stats.signs++;
      // 走廊图书角（西端北墙）：书架 ×2 + 阅读凳
      for (const sx of [xL + 8.6, xL + 11.1]) {
        B.box('dwood', 2.2, 1.9, 0.38, sx, FY + 0.95, zC + 0.34);
        for (let k = 0; k < 4; k++) { B.box('wood', 2.06, 0.04, 0.32, sx, FY + 0.42 + k * 0.42, zC + 0.36);
          for (let b = 0; b < 9; b++) B.box(['bookA', 'bookB', 'bookC', 'bookD', 'bookE', 'bookF'][(b + k) % 6], 0.12 + (b % 3) * 0.03, 0.28, 0.22, sx - 0.9 + b * 0.22, FY + 0.58 + k * 0.42, zC + 0.38); }
        B.col(sx - 1.12, zC + 0.13, sx + 1.12, zC + 0.55, FY, FY + 1.9, 'wood');
      }
      // 阅读长凳
      B.box('wood', 1.9, 0.08, 0.42, xL + 9.85, FY + 0.44, czc + 0.25); for (const sx of [-0.75, 0.75]) B.box('dsteel', 0.08, 0.42, 0.36, xL + 9.85 + sx, FY + 0.21, czc + 0.25);
      addPt('school_read', 'read', '走廊图书角', xL + 9.85, czc + 0.1, { r: 2.4, extra: { scope: 'school' } });
      // 直饮水机（北墙）
      B.box('steel', 0.55, 1.25, 0.42, xL + 15.2, FY + 0.63, zC + 0.34);
      B.box('dsteel', 0.56, 0.1, 0.44, xL + 15.2, FY + 1.3, zC + 0.34);
      B.box('scrB', 0.26, 0.1, 0.02, xL + 15.2, FY + 1.12, zC + 0.56);
      B.box('steel', 0.12, 0.1, 0.06, xL + 15.2, FY + 0.98, zC + 0.57);
      B.box('glassD', 0.36, 0.22, 0.05, xL + 15.2, FY + 0.72, zC + 0.55);
      B.col(xL + 14.9, zC + 0.13, xL + 15.5, zC + 0.57, FY, FY + 1.35, 'metal');
      addPt('school_water', 'water', '直饮水机', xL + 15.2, czc - 0.1, { r: 2.0 });
      // 走廊东段：荣誉展示柜 + 校园剪影画
      B.box('dwood', 2.4, 2.1, 0.42, xR - 4.4, FY + 1.05, zC + 0.36);
      B.box('glass', 2.2, 1.5, 0.06, xR - 4.4, FY + 1.2, zC + 0.58);
      for (let k = 0; k < 3; k++) B.cyl('yellow', 0.14, 0.1, 0.3, 10, xR - 5.3 + k * 0.9, FY + 1.9, zC + 0.4);
      B.col(xR - 5.6, zC + 0.13, xR - 3.2, zC + 0.57, FY, FY + 2.1, 'wood');
      addSignPlane(grp, m, F, [{ t: '热烈祝贺我校学子在市级信息学竞赛中荣获一等奖', s: 0.3, y: 0.42, c: '#fff' }, { t: 'BINHAI EXPERIMENTAL SCHOOL · HONOR WALL', s: 0.2, y: 0.78, c: '#8fd0ff', f: 600 }], { w: 4.2, h: 0.8, lx: xR - 8.2, ly: FY + 2.3, lz: zC + zh / 2 + 0.04, ry: 0, W: 768, bg: '#143a5c', border: '#ffd34a' });
      stats.signs++;
    }

    /* —— 屋顶校名大字 + 天台旗杆 + 女儿墙 —— */
    {
      const ry = zB1 - 0.2;
      addSignPlane(grp, m, F, [{ t: '滨海实验学校', s: 0.56, y: 0.44, c: '#ffffff' }, { t: 'BINHAI EXPERIMENTAL SCHOOL · 1985', s: 0.2, y: 0.82, c: '#8fd0ff', f: 700 }], { w: 16.5, h: 2.5, lx: 0, ly: HH + 1.65, lz: ry, ry: 0, W: 1024, bg: '#143a5c', border: '#ffd34a' });
      stats.signs++;
      for (const sx of [-7.2, 0, 7.2]) { B.box('dsteel', 0.16, 2.2, 0.16, sx, HH + 1.0, ry - 0.2); }
      // 天台旗杆
      B.cyl('white', 0.07, 0.09, 4.6, 10, -12, HH + 2.3, ry - 1.6); B.sph('yellow', 0.12, -12, HH + 4.65, ry - 1.6);
      // 女儿墙一圈
      for (const [a, b, c2, d2] of [[-W / 2, zB0, W / 2, zB0 + 0.3], [-W / 2, zB1 - 0.3, W / 2, zB1], [-W / 2, zB0, -W / 2 + 0.3, zB1], [W / 2 - 0.3, zB0, W / 2, zB1]]) B.box('concreteL', c2 - a, 0.9, d2 - b, (a + c2) / 2, HH + 0.45, (b + d2) / 2);
      // 空调外机（南立面）
      for (let k = 0; k < 4; k++) { B.box('white', 0.9, 0.62, 0.36, -21 + k * 14, H1 + 0.7, zB1 + 0.2); B.cyl('dsteel', 0.24, 0.24, 0.04, 12, -21 + k * 14, H1 + 0.7, zB1 + 0.39, Math.PI / 2); }
    }

    /* —— 校园地面（局部 z -2 .. +18）：铺装 / 球场地胶 / 绿化 —— */
    const yardPlane = (key, w, d, lx, lz, y = 0.03, rgba) => {
      const mat = rgba ? new THREE.MeshBasicMaterial({ color: rgba, toneMapped: false }) : matOf(key);
      const [wx, wz] = F.P(lx, lz);
      const me = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); me.rotation.x = -Math.PI / 2; me.rotation.z = -F.rot; me.position.set(wx, y, wz); me.receiveShadow = false; grp.add(me); return me;
    };
    yardPlane('concreteL', W, YD, 0, zB1 + YD / 2, 0.03);                 // 校园硬化铺装
    yardPlane('court', 14.5, 10.5, 14.2, zB1 + 6.4, 0.045);                // 篮球半场
    yardPlane('track', 3.4, 15.0, -13.5, zB1 + 9.2, 0.042);                // 塑胶活动带
    yardPlane('grass', 7.0, 15.0, -24.6, zB1 + 9.2, 0.04);                  // 花坛绿地
    yardPlane('grass', 5.4, 4.2, 24.6, zB1 + 14.6, 0.04);
    // 跑道白线
    for (const lx of [-15.2, -13.5, -11.8]) yardPlane(null, 0.08, 15.0, lx, zB1 + 9.2, 0.052, 0xf2f4f6);
    // 篮球场线（白）
    const courtX = 14.2, courtZ = zB1 + 6.4;
    yardPlane(null, 14.5, 0.1, courtX, courtZ - 5.2, 0.06, 0xf2f4f6); yardPlane(null, 14.5, 0.1, courtX, courtZ + 5.2, 0.06, 0xf2f4f6);
    yardPlane(null, 0.1, 10.5, courtX - 7.2, courtZ, 0.06, 0xf2f4f6); yardPlane(null, 0.1, 10.5, courtX + 7.2, courtZ, 0.06, 0xf2f4f6);
    yardPlane(null, 0.1, 10.5, courtX, courtZ, 0.06, 0xf2f4f6);
    // 半圆弧（用 12 段短条近似）
    for (let k = 0; k < 12; k++) { const a = Math.PI * k / 11; const ra = 2.9; yardPlane(null, 0.07, 0.5, courtX + Math.cos(a) * ra, courtZ - 5.2 + Math.sin(a) * ra * 0.9, 0.06, 0xf2f4f6); }
    // 中央步道（校门 → 教学楼门）
    yardPlane('concrete', 3.2, YD, 0, zB1 + YD / 2, 0.055);
    yardPlane(null, 0.12, YD, -1.62, zB1 + YD / 2, 0.065, 0xc9a85a); yardPlane(null, 0.12, YD, 1.62, zB1 + YD / 2, 0.065, 0xc9a85a);
    // 校门外人行道连接（到外环东路，纯视觉）
    yardPlane('concreteL', 4.4, 9.0, 0, zB1 + YD + 4.5, 0.03);

    /* —— 校门：门柱 / 校名石 / 电动伸缩门 / 门卫室 —— */
    {
      const gz = zB1 + YD;               // 18
      for (const sx of [-3.6, 3.6]) {
        B.box('brick', 0.95, 3.0, 0.95, sx, 1.5, gz); B.box('concreteL', 1.2, 0.22, 1.2, sx, 3.1, gz); B.box('concreteL', 1.15, 0.24, 1.15, sx, 0.12, gz);
        B.col(sx - 0.5, gz - 0.5, sx + 0.5, gz + 0.5, 0, 3.2, 'brick');
      }
      // 伸缩门（收拢在西侧门柱旁：一排交叉菱形）
      for (let k = 0; k < 9; k++) { const sx = -3.15 + k * 0.22; B.box('steel', 0.05, 1.5, 0.05, sx, 0.85, gz + 0.05); B.box('steel', 0.05, 1.5, 0.05, sx + 0.05, 0.85, gz + 0.12, 0, 0, 0); B.box('dsteel', 0.06, 0.1, 0.06, sx, 0.1, gz + 0.08); }
      B.box('steel', 1.95, 0.08, 0.08, -2.2, 1.6, gz + 0.08); B.box('steel', 1.95, 0.08, 0.08, -2.2, 0.12, gz + 0.08);
      // 校名石（门西侧）
      B.box('stone', 4.9, 0.5, 1.3, -7.4, 0.25, gz + 0.6); B.box('stoneD', 5.0, 0.12, 1.4, -7.4, 0.06, gz + 0.6);
      B.box('stone', 4.4, 1.45, 0.72, -7.4, 0.95 + 0.25, gz + 0.55);
      addSignPlane(grp, m, F, [{ t: '滨海实验学校', s: 0.54, y: 0.42, c: '#ffd34a' }, { t: 'BINHAI EXPERIMENTAL SCHOOL', s: 0.2, y: 0.82, c: '#e8eef5', f: 700 }], { w: 4.2, h: 1.3, lx: -7.4, ly: 1.25, lz: gz + 0.93, ry: 0, W: 768, bg: '#2a2e35', border: '#8a6a2a' });
      stats.signs++;
      B.col(-9.9, gz - 0.1, -4.9, gz + 1.3, 0, 1.75, 'brick');
      // 门卫室（东侧）
      const gx = 7.4, gzb = gz - 1.7;
      B.box('cream', 3.0, 2.75, 2.9, gx, 1.38, gzb);
      B.box('concreteL', 3.4, 0.2, 3.3, gx, 2.86, gzb);
      B.box('glassD', 1.7, 1.05, 0.06, gx, 1.65, gzb + 1.47);      // 观察窗（朝南）
      B.box('glassD', 0.06, 1.05, 1.5, gx - 1.53, 1.65, gzb);      // 西窗（朝校门）
      B.box('dwood', 2.0, 2.15, 0.08, gx, 1.08, gzb - 1.46);
      B.col(gx - 1.5, gzb - 1.45, gx + 1.5, gzb + 1.45, 0, 2.9, 'brick');
      addSignPlane(grp, m, F, [{ t: '门卫室 · 来访登记', s: 0.34, y: 0.4, c: '#fff' }, { t: 'SECURITY', s: 0.24, y: 0.78, c: '#8fd0ff', f: 700 }], { w: 2.0, h: 0.6, lx: gx, ly: 2.38, lz: gzb + 1.47, ry: 0, W: 384, bg: '#143a5c', border: '#5db8ff' });
      stats.signs++;
      m.npcSpots.push({ x: F.P(gx - 2.3, gzb + 0.5)[0], z: F.P(gx - 2.3, gzb + 0.5)[1], y: 0.02, yaw: S.rot + Math.PI / 2, kind: 'stand', roleName: '校园保安', region: 'town' });
      // 校门导览牌（门东侧，面向校外）
      addSignPlane(grp, m, F, [{ t: '滨海实验学校 · 校园平面图', s: 0.26, y: 0.14, c: '#fff' }, { t: '① 教学楼（6 间教室）② 升旗台 ③ 篮球场', s: 0.18, y: 0.38, c: '#cfe8d6', f: 700, align: 'left' }, { t: '④ 科学实验室 / 计算机教室 ⑤ 门卫室', s: 0.18, y: 0.58, c: '#cfe8d6', f: 700, align: 'left' }, { t: '开放时间：周一至周五 07:30–18:00 · 按 F 查看导览', s: 0.16, y: 0.82, c: '#ffd34a', f: 700, align: 'left', s2: 0 }], { w: 3.0, h: 1.8, lx: 10.2, ly: 1.2, lz: gz + 0.6, ry: 0, W: 640, bg: '#143a5c', border: '#5db8ff' });
      stats.signs++;
      for (const sx of [8.85, 11.55]) { B.box('dsteel', 0.1, 2.2, 0.1, sx, 1.1, gz + 0.55); B.col(sx - 0.08, gz + 0.47, sx + 0.08, gz + 0.63, 0, 2.2, 'metal'); }
      addPt('school_guide', 'guide', '校园导览牌', 10.2, gz + 1.6, { r: 2.4, y: 0.02 });
    }

    /* —— 围墙（左右及正面非门段）：砖柱 + 混凝土裙 + 铁艺栏杆 + 碰撞 —— */
    {
      const y0 = zB0, y1 = zB1 + YD;
      const wallRun = (lx0, lz0, lx1, lz1) => {
        const lenX = lx1 - lx0, lenZ = lz1 - lz0, horizontal = lenX >= lenZ;
        const len = horizontal ? lenX : lenZ, midx = (lx0 + lx1) / 2, midz = (lz0 + lz1) / 2;
        B.box('concreteL', horizontal ? len : 0.3, 0.72, horizontal ? 0.3 : len, midx, 0.36, midz);
        B.box('brickD', horizontal ? len : 0.34, 0.1, horizontal ? 0.34 : len, midx, 0.77, midz);
        const n = Math.max(1, Math.round(len / 3.6));
        for (let k = 0; k <= n; k++) {
          const t = k / n, px = horizontal ? lx0 + lenX * t : lx0, pz = horizontal ? lz0 : lz0 + lenZ * t;
          B.box('brick', 0.42, 2.2, 0.42, px, 1.1, pz); B.box('concreteL', 0.52, 0.1, 0.52, px, 2.24, pz);
        }
        // 铁艺栏杆
        const nb = Math.round(len / 0.28);
        for (let k = 0; k <= nb; k++) {
          const t = k / nb, px = horizontal ? lx0 + lenX * t : lx0, pz = horizontal ? lz0 : lz0 + lenZ * t;
          B.box('iron', 0.035, 1.25, 0.035, px, 1.42, pz);
        }
        B.box('iron', horizontal ? len : 0.06, 0.06, horizontal ? 0.06 : len, midx, 1.98, midz);
        B.box('iron', horizontal ? len : 0.06, 0.05, horizontal ? 0.05 : len, midx, 1.15, midz);
        B.col(lx0, lz0, lx1, lz1, 0, 2.3, 'brick');
      };
      wallRun(-W / 2, y0, -W / 2 + 0.35, y1);          // 西墙
      wallRun(W / 2 - 0.35, y0, W / 2, y1);            // 东墙
      const gz = zB1 + YD;
      wallRun(-W / 2, gz - 0.17, -3.6, gz + 0.17);     // 正面西段
      wallRun(3.6, gz - 0.17, W / 2, gz + 0.17);       // 正面东段（大门 x -3.6..3.6 敞开）
      wallRun(-W / 2, y0 - 0.17, W / 2, y0 + 0.17);    // 背面围墙（贴教学楼后墙外侧）
    }

    /* —— 升旗台（操场西侧） —— */
    {
      const fx = -8.2, fz = zB1 + 7.2;
      B.box('stone', 3.6, 0.26, 3.6, fx, 0.13, fz); B.box('stoneD', 2.6, 0.26, 2.6, fx, 0.39, fz); B.box('stoneD', 1.8, 0.26, 1.8, fx, 0.65, fz);
      B.col(fx - 1.85, fz - 1.85, fx + 1.85, fz + 1.85, 0, 0.28, 'concrete');
      B.col(fx - 1.32, fz - 1.32, fx + 1.32, fz + 1.32, 0.26, 0.54, 'concrete');
      B.cyl('steel', 0.075, 0.11, 11.2, 12, fx, 0.78 + 5.6, fz);
      B.sph('yellow', 0.16, fx, 12.05, fz);
      // 国旗（红底 + 五颗黄星，面向南侧校门方向）
      const flagTex = m._canvasTex(360, 240, (ctx) => {
        ctx.fillStyle = '#de2910'; ctx.fillRect(0, 0, 360, 240);
        const star = (cx, cy, r, rot = 0) => { ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + rot + k * Math.PI / 5, rr = k % 2 ? r * 0.382 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = '#ffde00'; ctx.fill(); };
        star(60, 60, 36); star(120, 24, 12, 0.4); star(150, 54, 12, 0.2); star(150, 96, 12, 0.1); star(120, 126, 12, 0.05);
      });
      const fm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false }));
      fm.position.set(F.P(fx + 1.25, fz)[0], 10.1, F.P(fx + 1.25, fz)[1]); fm.rotation.y = F.rot; grp.add(fm);
      addPt('school_flag', 'flag', '升旗台', fx, fz + 1.75, { r: 2.4, y: 0.02 });
      // 国旗杆碰撞
      B.col(fx - 0.12, fz - 0.12, fx + 0.12, fz + 0.12, 0, 12, 'metal');
    }

    /* —— 篮球半场：篮架 + 底线（东侧） —— */
    {
      const cx = 14.2, zEdge = zB1 + 1.25;        // 篮板位于场地北端
      B.cyl('dsteel', 0.09, 0.12, 3.4, 10, cx, 1.7, zEdge - 0.5);
      B.box('dsteel', 0.1, 0.1, 0.9, cx, 3.25, zEdge - 0.15);
      B.box('white', 1.8, 1.05, 0.06, cx, 3.35, zEdge + 0.2);
      B.box('red', 0.6, 0.45, 0.02, cx, 3.22, zEdge + 0.24);
      B.cyl('orange', 0.24, 0.24, 0.035, 16, cx, 3.05, zEdge + 0.44, Math.PI / 2);
      // 简易篮网（细圆柱环）
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; B.cyl('white', 0.018, 0.018, 0.42, 5, cx + Math.cos(a) * 0.2, 2.84, zEdge + 0.44 + Math.sin(a) * 0.2, 0.12 * Math.sin(a), 0.12 * Math.cos(a)); }
      B.col(cx - 0.14, zEdge - 0.62, cx + 0.14, zEdge - 0.38, 0, 3.5, 'metal');
      addPt('school_hoop', 'hoop', '篮球架', cx, zEdge + 2.2, { r: 2.8, y: 0.02 });
    }
    /* —— 乒乓球台 ×2（操场西侧塑胶带） —— */
    for (const [tx, tz] of [[-13.5, zB1 + 5.4], [-13.5, zB1 + 12.4]]) {
      B.box('blueD', 2.74, 0.06, 1.52, tx, 0.76, tz); B.box('white', 2.74, 0.02, 0.03, tx, 0.8, tz - 0.76); B.box('white', 2.74, 0.02, 0.03, tx, 0.8, tz + 0.76);
      B.box('white', 0.03, 0.02, 1.52, tx - 1.37, 0.8, tz); B.box('white', 0.03, 0.02, 1.52, tx + 1.37, 0.8, tz);
      B.box('dsteel', 0.04, 0.16, 1.6, tx, 0.95, tz); B.box('glass', 0.02, 0.15, 1.5, tx, 0.95, tz);
      for (const sx of [-1.1, 1.1]) for (const sz of [-0.6, 0.6]) B.box('dsteel', 0.05, 0.72, 0.05, tx + sx, 0.38, tz + sz);
      B.col(tx - 1.4, tz - 0.78, tx + 1.4, tz + 0.78, 0, 0.82, 'metal');
    }

    /* —— 行道树 / 花坛 / 长椅 / 路灯 / 宣传栏 —— */
    const tree = (lx, lz, r = 1.0, h = 3.6) => {
      B.cyl('trunk', 0.14, 0.2, h * 0.55, 8, lx, h * 0.275, lz);
      B.sph('leaf', r, lx, h * 0.72, lz, 8, 6, 0.9); B.sph('leaf2', r * 0.72, lx + r * 0.45, h * 0.62, lz + 0.2, 7, 5, 0.9); B.sph('leaf', r * 0.66, lx - r * 0.4, h * 0.66, lz - 0.2, 7, 5, 0.9);
      B.col(lx - 0.2, lz - 0.2, lx + 0.2, lz + 0.2, 0, h * 0.55, 'wood');
    };
    for (const [tx, tz] of [[-24.6, zB1 + 3.0], [-24.6, zB1 + 8.0], [-24.6, zB1 + 13.5], [-24.6, zB1 + 16.6], [24.6, zB1 + 16.6], [24.6, zB1 + 12.4], [-18.5, zB1 + 16.2], [19.5, zB1 + 16.0]]) tree(tx, tz, 0.95 + ((tx * 7 + tz) % 3) * 0.08);
    const bench = (lx, lz, ry = 0) => { B.box('wood', 1.8, 0.07, 0.42, lx, 0.46, lz, ry); B.box('wood', 1.8, 0.42, 0.06, lx + 0.2 * Math.sin(ry), 0.72, lz - 0.2 * Math.cos(ry), ry); for (const s of [-0.72, 0.72]) B.box('dsteel', 0.07, 0.46, 0.38, lx + s * Math.cos(ry), 0.23, lz - s * Math.sin(ry), ry); B.col(lx - 0.95, lz - 0.3, lx + 0.95, lz + 0.3, 0, 0.8, 'wood'); };
    bench(-4.6, zB1 + 12.0, Math.PI / 2); bench(4.6, zB1 + 12.0, -Math.PI / 2);
    for (const [lx, lz] of [[-2.6, zB1 + 4.2], [2.6, zB1 + 4.2], [-2.6, zB1 + 12.0], [2.6, zB1 + 12.0], [-19.6, zB1 + 10.0], [22.8, zB1 + 8.6]]) {
      B.cyl('dsteel', 0.07, 0.1, 5.2, 8, lx, 2.6, lz); B.box('dsteel', 0.08, 0.08, 0.9, lx, 5.2, lz, 0); B.box('lampWarm', 0.34, 0.1, 0.5, lx, 5.12, lz + 0.38);
      B.col(lx - 0.1, lz - 0.1, lx + 0.1, lz + 0.1, 0, 5.2, 'metal');
    }
    // 宣传栏（操场东侧，面向西）
    B.box('dsteel', 0.1, 2.2, 0.1, 22.6, 1.1, zB1 + 4.0); B.box('dsteel', 0.1, 2.2, 0.1, 22.6, 1.1, zB1 + 7.2);
    B.box('blueD', 0.14, 1.3, 3.4, 22.6, 1.72, zB1 + 5.6);
    addSignPlane(grp, m, F, [{ t: '校园宣传栏', s: 0.28, y: 0.22 }, { t: '· 校园安全月：防火防溺水', s: 0.22, y: 0.5, c: '#fff', f: 700, align: 'left' }, { t: '· 读书节：推荐书目 100 本', s: 0.22, y: 0.76, c: '#ffd34a', f: 700, align: 'left' }], { w: 3.2, h: 1.2, lx: 22.52, ly: 1.74, lz: zB1 + 5.6, ry: -Math.PI / 2, W: 640, bg: '#143a5c', border: '#5db8ff' });
    stats.signs++;

    /* —— 校园 NPC（操场）：体育老师 + 3 名学生 —— */
    m.npcSpots.push({ x: F.P(11.2, zB1 + 9.8)[0], z: F.P(11.2, zB1 + 9.8)[1], y: 0.02, yaw: S.rot, kind: 'stand', roleName: '体育老师', region: 'town' });
    for (const [nx, nz] of [[16.8, zB1 + 10.6], [-9.8, zB1 + 11.6], [11.6, zB1 + 14.6]]) m.npcSpots.push({ x: F.P(nx, nz)[0], z: F.P(nx, nz)[1], y: 0.02, yaw: S.rot + Math.PI, kind: 'stand', roleName: '学生', region: 'town' });

    // 雷达（教学楼 + 校园）
    try { m.radarRects.push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1, type: 'school', name: '滨海实验学校' }); } catch (e) {}
    try { const [cx0, cz0, cx1, cz1] = F.B(-W / 2, zB0, W / 2, zB1 + YD); m.radarRects.push({ x0: cx0, z0: cz0, x1: cx1, z1: cz1, type: 'campus', name: '实验学校操场' }); } catch (e) {}
    m.civic.schoolInfo = { x: S.x, z: S.z, rot: S.rot, w: W, d: D, yard: YD, bld: { x0: bx0, z0: bz0, x1: bx1, z1: bz1 }, door: [dxw, dzw], rooms: ROOMS.map(r => r.name), gate: F.P(0, zB1 + YD) };
    stats.schoolRooms = 6; stats.schoolParts += 1;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ② 星城市民图书馆
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const L = CIVIC_SITES.library;
    F = makeFrame(L.x, L.z, L.rot);
    const W = L.w, D = L.d, HH = 10.2, H1 = 3.65, FY = 0.15, YC = H1 - 0.02, T = 0.3;
    const [bx0, bz0, bx1, bz1] = F.B(-W / 2, -D / 2, W / 2, D / 2);
    const [dxw, dzw] = F.P(0, D / 2);
    const doorSide = L.rot === 0 ? 'south' : L.rot === Math.PI ? 'north' : L.rot === Math.PI / 2 ? 'east' : 'west';
    const doorPos = (doorSide === 'south' || doorSide === 'north') ? dxw : dzw;
    m._enterableBuilding({
      x0: bx0, z0: bz0, x1: bx1, z1: bz1, h: HH, name: '星城市民图书馆', sub: 'STAR CITY LIBRARY · 安静 · 求知 · 共享',
      accent: '#e0a83c', facade: 0xe8d9be, doorSide, doorPos, light: true,
      shopStyle: { floor: 'wood', ceil: 'acoustic', lamp: 'pendant', light: 0xffe9c4 }, props: [],
    });
    const xL = -W / 2 + T, xR = W / 2 - T, zN = -D / 2 + T, zS = D / 2 - T;   // 室内：x -15.7..15.7, z -10.7..10.7
    // 入口门厅与书架区分隔：矮隔断（z = 3.6，门口留 4m 通道）
    const zG = 3.6;
    for (const [a, b] of [[xL, -2.4], [2.4, xR]]) {
      B.box('wallBaseG', b - a, 1.15, 0.2, (a + b) / 2, FY + 0.575, zG);
      B.box('trim', b - a, 0.08, 0.3, (a + b) / 2, FY + 1.2, zG);
      B.col(a, zG - 0.1, b, zG + 0.1, FY, FY + 1.25, 'concrete');
    }
    // 借阅台（门厅西侧）：L 形柜台 + 自助借还机 + 电脑 + 还书箱
    const counterX = -8.2, counterZ = 6.9;
    B.box('dwood', 4.6, 1.02, 1.0, counterX, FY + 0.51, counterZ);
    B.box('deskTop', 4.8, 0.07, 1.14, counterX, FY + 1.06, counterZ);
    B.box('dwood', 0.9, 1.02, 1.6, counterX - 2.7, FY + 0.51, counterZ - 1.2);
    B.col(counterX - 2.4, counterZ - 0.52, counterX + 2.4, counterZ + 0.52, FY, FY + 1.1, 'wood');
    B.col(counterX - 3.16, counterZ - 2.0, counterX - 2.24, counterZ - 0.4, FY, FY + 1.1, 'wood');
    // 台面：显示器（面向馆员内侧）+ 还书箱 + 提示牌
    B.box('black', 0.62, 0.4, 0.05, counterX + 1.4, FY + 1.32, counterZ - 0.25); B.box('scrB', 0.56, 0.34, 0.02, counterX + 1.4, FY + 1.32, counterZ - 0.28);
    B.box('black', 0.06, 0.2, 0.06, counterX + 1.4, FY + 1.17, counterZ - 0.25);
    B.box('wood', 0.75, 0.55, 0.5, counterX - 1.5, FY + 1.34, counterZ - 0.05); B.box('paper', 0.5, 0.06, 0.34, counterX - 1.5, FY + 1.62, counterZ - 0.05);
    // 自助借还机（门厅东侧靠南墙）
    const selfX = 6.0, selfZ = zS - 0.45;
    B.box('dsteel', 0.7, 1.75, 0.42, selfX, FY + 0.875, selfZ);
    B.box('scrB', 0.5, 0.36, 0.03, selfX, FY + 1.42, selfZ - 0.22);
    B.box('greenExit', 0.3, 0.05, 0.02, selfX, FY + 1.14, selfZ - 0.22);
    B.box('black', 0.4, 0.07, 0.02, selfX, FY + 0.88, selfZ - 0.22);
    B.box('glassD', 0.4, 0.2, 0.06, selfX, FY + 0.62, selfZ - 0.22);
    B.col(selfX - 0.36, selfZ - 0.22, selfX + 0.36, selfZ + 0.22, FY, FY + 1.76, 'metal');
    addSignPlane(grp, m, F, [{ t: '自助借还机', s: 0.42, y: 0.36 }, { t: 'SELF BORROW & RETURN', s: 0.24, y: 0.76, c: '#ffd34a', f: 700 }], { w: 1.3, h: 0.5, lx: selfX, ly: FY + 2.05, lz: selfZ - 0.1, ry: 0, W: 384, bg: '#143a5c', border: '#ffd34a' });
    stats.signs++;
    addPt('lib_self', 'borrow', '自助借还机', selfX, selfZ - 1.2, { r: 2.4 });
    addPt('lib_desk', 'borrow', '借阅台', counterX, counterZ + 1.5, { r: 2.5 });
    // 借阅台后的馆员 NPC
    m.npcSpots.push({ x: F.P(counterX, counterZ - 0.75)[0], z: F.P(counterX, counterZ - 0.75)[1], y: FY, yaw: L.rot + 0, kind: 'stand', roleName: '图书管理员', region: 'town' });
    m.npcSpots.push({ x: F.P(selfX - 1.4, selfZ - 1.3)[0], z: F.P(selfX - 1.4, selfZ - 1.3)[1], y: FY, yaw: L.rot + Math.PI / 2, kind: 'stand', roleName: '读者', region: 'town' });

    /* —— 书架区（西半区，门厅以北 z -10.7..3.6） —— */
    const shelves = [
      { lx: -11.4, lz: -8.2, ry: 0, cat: '文学', sub: 'LITERATURE', key: 'bookA' },
      { lx: -11.4, lz: -5.2, ry: 0, cat: '科普', sub: 'POPULAR SCIENCE', key: 'bookB' },
      { lx: -11.4, lz: -2.2, ry: 0, cat: '历史', sub: 'HISTORY', key: 'bookD' },
      { lx: -11.4, lz: 0.9, ry: 0, cat: '少儿', sub: 'CHILDREN', key: 'bookC' },
      { lx: -6.4, lz: -8.2, ry: 0, cat: '地理', sub: 'GEOGRAPHY', key: 'bookE' },
      { lx: -6.4, lz: -5.2, ry: 0, cat: '外语', sub: 'LANGUAGES', key: 'bookF' },
      { lx: -6.4, lz: -2.2, ry: 0, cat: '艺术', sub: 'ART & DESIGN', key: 'bookA' },
      { lx: -6.4, lz: 0.9, ry: 0, cat: '报刊', sub: 'NEWSPAPERS', key: 'bookF' },
    ];
    const bookKeys = ['bookA', 'bookB', 'bookC', 'bookD', 'bookE', 'bookF'];
    for (const sh of shelves) {
      for (let side = 0; side < 2; side++) {
        const oz = side ? 0.22 : -0.22;
        B.box('dwood', 4.4, 2.05, 0.44, sh.lx, FY + 1.025, sh.lz + oz);
        for (let k = 0; k < 5; k++) {
          B.box('wood', 4.26, 0.045, 0.4, sh.lx, FY + 0.36 + k * 0.42, sh.lz + oz + (side ? 0.01 : -0.01));
          for (let b = 0; b < 15; b++) {
            if ((b + k + side) % 7 === 3) continue;   // 留缺口（书被借走）
            const bh = 0.24 + ((b * 5 + k * 3 + side) % 4) * 0.025;
            B.box(bookKeys[(b * 2 + k + side + shelves.indexOf(sh)) % 6], 0.1 + ((b + k) % 3) * 0.02, bh, 0.24, sh.lx - 1.95 + b * 0.275, FY + 0.385 + k * 0.42 + bh / 2, sh.lz + oz + (side ? 0.05 : -0.05));
          }
        }
        B.box('dsteel', 4.44, 0.06, 0.06, sh.lx, FY + 2.07, sh.lz + oz);
      }
      B.col(sh.lx - 2.22, sh.lz - 0.46, sh.lx + 2.22, sh.lz + 0.46, FY, FY + 2.1, 'wood');
      // 端头分类牌（东西两侧）
      addSignPlane(grp, m, F, [{ t: sh.cat, s: 0.5, y: 0.36 }, { t: sh.sub, s: 0.22, y: 0.78, c: '#ffd34a', f: 700 }], { w: 0.84, h: 0.44, lx: sh.lx + 2.23, ly: FY + 1.75, lz: sh.lz, ry: Math.PI / 2, W: 256, bg: '#143a5c', border: '#ffd34a' });
      stats.signs++;
    }
    stats.libraryShelves = shelves.length;
    // 西墙（东向墙面）大标语
    addSignPlane(grp, m, F, [{ t: '读万卷书 · 行万里路', s: 0.46, y: 0.42 }, { t: 'READ · LEARN · GROW', s: 0.2, y: 0.8, c: '#ffd34a', f: 700 }], { w: 6.4, h: 1.1, lx: xL + 0.04, ly: FY + 2.65, lz: -4.5, ry: Math.PI / 2, W: 768, bg: '#2a2018', border: '#c79a4a' });
    stats.signs++;

    /* —— 阅览区（东半区）：长桌 ×2 + 椅子 + 台灯 + 地毯 —— */
    {
      for (const [tx, tz] of [[7.8, -5.8], [7.8, -0.2]]) {
        B.box('wood', 2.9, 0.07, 1.15, tx, FY + 0.76, tz); B.box('dwood', 2.7, 0.68, 0.95, tx, FY + 0.38, tz);
        B.col(tx - 1.46, tz - 0.6, tx + 1.46, tz + 0.6, FY, FY + 0.8, 'wood');
        for (const sx of [-0.75, 0, 0.75]) {
          B.cyl('dsteel', 0.035, 0.05, 0.42, 8, tx + sx, FY + 1.0, tz); B.box('lampWarm', 0.3, 0.08, 0.18, tx + sx, FY + 1.24, tz);
        }
        for (const zz of [-0.92, 0.92]) for (const sx of [-1.0, 0, 1.0]) {
          const cz2 = tz + zz;
          B.box('wood', 0.44, 0.045, 0.42, tx + sx, FY + 0.44, cz2); B.box('wood', 0.44, 0.42, 0.045, tx + sx, FY + 0.68, cz2 + Math.sign(zz) * 0.2);
          for (const ax of [-0.18, 0.18]) for (const az of [-0.16, 0.16]) B.box('dsteel', 0.035, 0.44, 0.035, tx + sx + ax, FY + 0.22, cz2 + az);
          B.box('fabGreen', 0.4, 0.03, 0.05, tx + sx, FY + 0.47, cz2 + Math.sign(zz) * 0.17);
        }
        if (tz < -3) { B.box('paper', 0.34, 0.03, 0.26, tx - 0.6, FY + 0.81, tz + 0.1, 0.2); B.box('bookB', 0.3, 0.05, 0.22, tx + 0.55, FY + 0.82, tz - 0.1, -0.15); }
      }
      // 地毯（视觉）
      const rg = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 11.5), new THREE.MeshStandardMaterial({ color: 0x5a3a3a, roughness: 0.98 }));
      rg.rotation.x = -Math.PI / 2; rg.rotation.z = -L.rot; const [rx, rz] = F.P(7.8, -3.0); rg.position.set(rx, FY + 0.012, rz); grp.add(rg);
      addPt('lib_study', 'study', '阅览长桌', 7.8, -3.0, { r: 3.2 });
      m.npcSpots.push({ x: F.P(6.8, -4.9)[0], z: F.P(6.8, -4.9)[1], y: FY, yaw: L.rot + 0, kind: 'stand', roleName: '读者', region: 'town' });
      m.npcSpots.push({ x: F.P(8.9, 0.7)[0], z: F.P(8.9, 0.7)[1], y: FY, yaw: L.rot + Math.PI, kind: 'stand', roleName: '读者', region: 'town' });
    }

    /* —— 电子检索终端 ×1（东墙旁）+ 报刊架 —— */
    {
      const ox = 13.6, oz = 1.4;
      B.box('dsteel', 0.75, 1.1, 0.5, ox, FY + 0.55, oz); B.box('deskTop', 0.85, 0.06, 0.6, ox, FY + 1.12, oz);
      B.box('black', 0.55, 0.38, 0.05, ox, FY + 1.42, oz - 0.12); B.box('scrG', 0.49, 0.32, 0.02, ox, FY + 1.42, oz - 0.15);
      B.box('black', 0.05, 0.2, 0.05, ox, FY + 1.25, oz - 0.12); B.box('cream', 0.46, 0.035, 0.16, ox, FY + 1.17, oz + 0.12);
      B.col(ox - 0.42, oz - 0.3, ox + 0.42, oz + 0.3, FY, FY + 1.62, 'metal');
      addSignPlane(grp, m, F, [{ t: '馆藏检索', s: 0.42, y: 0.36 }, { t: 'OPAC · 电子资料下载', s: 0.24, y: 0.76, c: '#6bff9a', f: 700 }], { w: 1.3, h: 0.5, lx: ox, ly: FY + 1.95, lz: oz - 0.1, ry: 0, W: 384, bg: '#0b2018', border: '#6bff9a' });
      stats.signs++;
      addPt('lib_opac', 'opac', '馆藏检索终端', ox, oz - 1.2, { r: 2.3 });
      // 报刊架（门厅东侧靠隔断）
      const nx = 5.6, nz = zG - 1.1;
      B.box('dwood', 2.2, 1.5, 0.36, nx, FY + 0.75, nz);
      for (let k = 0; k < 3; k++) for (let b = 0; b < 6; b++) B.box(k % 2 ? 'paper' : 'white', 0.28, 0.36, 0.03, nx - 0.86 + b * 0.34, FY + 0.42 + k * 0.42, nz + 0.2);
      B.col(nx - 1.14, nz - 0.2, nx + 1.14, nz + 0.2, FY, FY + 1.5, 'wood');
      addPt('lib_news', 'news', '报刊架', nx, nz + 1.0, { r: 2.2 });
    }
    /* —— 还书箱 / 盆栽 / 吊灯 / 桌面盆栽 —— */
    B.box('wood', 0.8, 0.7, 0.55, 1.4, FY + 0.35, zG - 0.9); B.box('black', 0.5, 0.05, 0.06, 1.4, FY + 0.62, zG - 1.18);
    B.col(1.0, zG - 1.2, 1.8, zG - 0.6, FY, FY + 0.72, 'wood');
    for (const [px, pz] of [[-14.6, zS - 0.6], [14.6, zS - 0.6], [-14.6, -9.8], [14.6, -9.8]]) { B.cyl('brick', 0.26, 0.2, 0.5, 10, px, FY + 0.25, pz); B.sph('leaf', 0.44, px, FY + 0.82, pz, 7, 5, 1.1); B.sph('leaf2', 0.3, px + 0.2, FY + 1.05, pz - 0.1, 6, 5); }
    m.lootSpots.push({ id: 'lib_desk', kind: 'drawer', x: F.P(counterX + 0.4, counterZ - 0.2)[0], z: F.P(counterX + 0.4, counterZ - 0.2)[1], y: FY, yaw: L.rot, region: 'town' });
    m.lootSpots.push({ id: 'lib_filecab', kind: 'filecab', x: F.P(xL + 0.75, zN + 0.6)[0], z: F.P(xL + 0.75, zN + 0.6)[1], y: FY, yaw: L.rot + Math.PI / 2, region: 'town' });
    B.box('dsteel', 0.45, 1.38, 0.64, xL + 0.75, FY + 0.69, zN + 0.6);
    B.col(xL + 0.5, zN + 0.26, xL + 1.0, zN + 0.94, FY, FY + 1.38, 'metal');

    // 屋顶招牌大字
    addSignPlane(grp, m, F, [{ t: '星城市民图书馆', s: 0.56, y: 0.44, c: '#ffffff' }, { t: 'STAR CITY LIBRARY · 1988', s: 0.2, y: 0.82, c: '#ffd34a', f: 700 }], { w: 11.5, h: 2.2, lx: 0, ly: HH + 1.4, lz: D / 2 - 0.2, ry: L.rot === Math.PI ? Math.PI : 0, W: 1024, bg: '#2a2018', border: '#c79a4a' });
    stats.signs++;
    for (const sx of [-5, 0, 5]) B.box('dsteel', 0.14, 1.9, 0.14, sx, HH + 0.85, D / 2 - 0.4);
    for (const [a, b, c2, d2] of [[-W / 2, -D / 2, W / 2, -D / 2 + 0.3], [-W / 2, D / 2 - 0.3, W / 2, D / 2], [-W / 2, -D / 2, -W / 2 + 0.3, D / 2], [W / 2 - 0.3, -D / 2, W / 2, D / 2]]) B.box('concreteL', c2 - a, 0.85, d2 - b, (a + c2) / 2, HH + 0.42, (b + d2) / 2);

    // 馆外：台阶 / 花坛 / 路灯 / 指示牌（门前 = 局部 +z 方向外侧）
    {
      const zf = D / 2;   // 11
      for (let k = 0; k < 3; k++) { const ww = 6.4 - k * 0.7; B.box('concrete', ww, 0.1, 0.5, 0, 0.05 + k * 0.1, zf + 0.3 + k * 0.5); }
      for (let k = 0; k < 3; k++) B.col(-3.2 + k * 0.35, zf + 0.05 + k * 0.5, 3.2 - k * 0.35, zf + 0.55 + k * 0.5, 0, 0.1 + k * 0.1, 'concrete');
      for (const sx of [-6.4, 6.4]) {
        B.box('brick', 2.6, 0.5, 2.6, sx, 0.25, zf + 3.2); B.box('soil', 2.3, 0.08, 2.3, sx, 0.52, zf + 3.2);
        B.sph('bush', 0.42, sx - 0.6, 0.82, zf + 3.2, 7, 5, 0.85); B.sph('leaf', 0.45, sx, 0.86, zf + 3.2, 7, 5, 0.85); B.sph('bush', 0.4, sx + 0.6, 0.8, zf + 3.2, 7, 5, 0.85);
        B.col(sx - 1.3, zf + 1.9, sx + 1.3, zf + 4.5, 0, 0.55, 'brick');
      }
      // 导视立牌（馆名 + 开放时间）
      const ix = -10.2, iz = zf + 4.3;
      B.box('dsteel', 1.9, 0.08, 0.08, ix, 0.1, iz); B.box('dsteel', 0.09, 2.3, 0.09, ix - 0.8, 1.15, iz); B.box('dsteel', 0.09, 2.3, 0.09, ix + 0.8, 1.15, iz);
      B.box('blueD', 2.0, 1.1, 0.1, ix, 1.85, iz);
      addSignPlane(grp, m, F, [{ t: '星城市民图书馆', s: 0.38, y: 0.32 }, { t: '开放 08:00–22:00 · 免费入馆', s: 0.24, y: 0.7, c: '#ffd34a', f: 700 }], { w: 1.9, h: 1.0, lx: ix, ly: 1.85, lz: iz + 0.07, ry: 0, W: 512, bg: '#143a5c', border: '#ffd34a' });
      stats.signs++;
      B.col(ix - 1.0, iz - 0.1, ix + 1.0, iz + 0.1, 0, 2.45, 'metal');
      for (const [lx, lz] of [[-14.5, zf + 2.2], [14.5, zf + 2.2]]) { B.cyl('dsteel', 0.07, 0.1, 5.0, 8, lx, 2.5, lz); B.box('lampWarm', 0.34, 0.1, 0.5, lx, 4.92, lz + 0.36); B.col(lx - 0.1, lz - 0.1, lx + 0.1, lz + 0.1, 0, 5.0, 'metal'); }
    }
    try { m.radarRects.push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1, type: 'library', name: '星城市民图书馆' }); } catch (e) {}
    m.civic.libraryInfo = { x: L.x, z: L.z, rot: L.rot, w: W, d: D, bld: { x0: bx0, z0: bz0, x1: bx1, z1: bz1 }, door: [dxw, dzw], shelves: shelves.length };
    stats.libraryParts = 1;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ③ 城市公用电话亭 ×10（真能拨号打电话）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const boothInfo = [];
    for (const bo of CIVIC_SITES.booths) {
      const rot = Math.atan2(bo.dx, bo.dz);          // 局部 +z（正面开口）→ 朝路
      F = makeFrame(bo.x, bo.z, rot);
      const FYb = 0.02;
      // 底座
      B.box('concrete', 1.62, 0.1, 1.62, 0, 0.05, 0);
      // 框架四柱
      for (const sx of [-0.68, 0.68]) for (const sz of [-0.68, 0.68]) B.box('phoneTeal', 0.09, 2.42, 0.09, sx, 0.1 + 1.21, sz);
      // 背板 + 玻璃（三面）
      B.box('phoneTeal', 1.36, 0.5, 0.07, 0, 0.35, -0.68);
      B.box('glassD', 1.24, 1.7, 0.035, 0, 1.45, -0.68);
      for (const sx of [-0.68, 0.68]) { B.box('phoneTeal', 0.07, 0.35, 1.36, sx, 1.0, 0); B.box('glassD', 0.035, 1.9, 1.2, sx, 1.38, 0); B.box('phoneTeal', 0.07, 0.1, 1.36, sx, 2.38, 0); }
      // 背板横梁
      B.box('phoneTeal', 1.36, 0.1, 0.08, 0, 2.36, -0.68);
      // 顶棚 + 灯箱
      B.box('phoneTeal', 1.7, 0.16, 1.7, 0, 2.58, 0);
      B.box('dsteel', 1.4, 0.44, 0.2, 0, 2.92, 0);
      addSignPlane(grp, m, F, [{ t: '☎ 公用电话', s: 0.54, y: 0.48, c: '#eaffff' }, { t: 'PUBLIC PHONE · IC CARD', s: 0.2, y: 0.84, c: '#7ff3ff', f: 700 }], { w: 1.32, h: 0.4, lx: 0, ly: 2.92, lz: 0.105, ry: 0, W: 512, bg: '#0b3b45', border: '#5fe8f0' });
      addSignPlane(grp, m, F, [{ t: '☎ 公用电话', s: 0.54, y: 0.48, c: '#eaffff' }, { t: 'PUBLIC PHONE · IC CARD', s: 0.2, y: 0.84, c: '#7ff3ff', f: 700 }], { w: 1.32, h: 0.4, lx: 0, ly: 2.92, lz: -0.105, ry: Math.PI, W: 512, bg: '#0b3b45', border: '#5fe8f0' });
      B.box('phoneTeal', 1.46, 0.06, 1.46, 0, 3.17, 0);
      // 电话机（背板上）：机身 + 按键 3×4 + 小屏 + 投币口 + 听筒 + 键盘线
      B.box('dsteel', 0.36, 0.56, 0.12, 0, 1.42, -0.58);
      B.box('black', 0.3, 0.46, 0.05, 0, 1.42, -0.5);
      B.box('scrG', 0.22, 0.08, 0.02, 0, 1.6, -0.47);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) B.box('steel', 0.055, 0.05, 0.03, -0.085 + c * 0.085, 1.47 - r * 0.075, -0.47);
      B.box('yellow', 0.07, 0.025, 0.03, 0.12, 1.17, -0.47);
      // 听筒（挂在机身左侧）
      B.box('black', 0.085, 0.3, 0.09, -0.25, 1.45, -0.48, 0, 0, 0.08);
      B.box('black', 0.14, 0.1, 0.1, -0.27, 1.61, -0.48); B.box('black', 0.14, 0.1, 0.1, -0.235, 1.29, -0.48);
      // 小搁板 + 电话簿 + 使用说明
      B.box('steel', 0.5, 0.04, 0.28, 0.25, 1.12, -0.52);
      B.box('yellow', 0.26, 0.05, 0.2, 0.28, 1.17, -0.52, 0.1);
      addSignPlane(grp, m, F, [{ t: '使用说明', s: 0.34, y: 0.2, c: '#ffffff' }, { t: '拿起听筒 → 投币/插卡 → 拨号', s: 0.2, y: 0.48, c: '#cfe8d6', f: 700 }, { t: '市话 $0.5 / 次 · 紧急电话直拨', s: 0.2, y: 0.72, c: '#ffd34a', f: 700 }, { t: '110 报警 · 120 急救 · 114 查号', s: 0.2, y: 0.9, c: '#8fd0ff', f: 700 }], { w: 0.62, h: 0.62, lx: -0.44, ly: 1.48, lz: -0.63, ry: 0, W: 384, bg: '#143a5c', border: '#5db8ff' });
      stats.signs++;
      // 侧招（一块小立牌，朝向道路）
      B.box('dsteel', 0.52, 0.06, 0.06, 0.86, 2.2, 0.6);
      addSignPlane(grp, m, F, [{ t: '☎ 电话', s: 0.6, y: 0.5, c: '#fff' }], { w: 0.5, h: 0.34, lx: 0.86, ly: 1.95, lz: 0.65, ry: 0, W: 192, H: 128, bg: '#0b3b45', border: '#5fe8f0', frame: false });
      // 碰撞：背板 + 左右侧板 + 顶
      B.col(-0.72, -0.74, 0.72, -0.62, 0, 2.55, 'metal');
      B.col(-0.74, -0.74, -0.62, 0.74, 0, 2.55, 'metal');
      B.col(0.62, -0.74, 0.74, 0.74, 0, 2.55, 'metal');
      B.col(-0.78, -0.78, 0.78, 0.78, 2.45, 3.2, 'metal');
      const id = 'booth_' + boothInfo.length;
      addPt(id, 'phone', '公用电话亭', 0, 0.15, { F, r: 2.6, y: 0.02, extra: { booth: boothInfo.length } });
      boothInfo.push({ x: bo.x, z: bo.z, yaw: rot, front: [bo.x + bo.dx * 1.4, bo.z + bo.dz * 1.4] });
      stats.booths++;
    }
    m.civic.booths = boothInfo;
  }

  /* ── 合批输出 ── */
  const fl = BX.flush(grp);
  stats.meshes = fl.meshes; stats.tris = fl.tris;
  stats.colliders = m.colliders.length - col0;
  stats.npcs = (m.npcSpots || []).length - npc0;
  stats.loot = (m.lootSpots || []).length - loot0;
  stats.points = pts.length;
  m.civic.stats = stats;
  return m.civic;
}

/* ═══════════════════════════════════════════════════════════════════════════
   运行时系统 CivicSystem —— F 键使用学校 / 图书馆 / 公用电话亭（main.js：G.civic = new CivicSystem(G)）
   ═══════════════════════════════════════════════════════════════════════════ */
export const CIVIC_BOOKS = [
  { id: 'b1',  title: '几何原本（少儿版）', cat: '数学',   text: '勾股定理：直角三角形两条直角边的平方和等于斜边的平方，即 a² + b² = c²。中国古代把较短的直角边叫"勾"、较长的叫"股"、斜边叫"弦"，所以有"勾三股四弦五"的说法。' },
  { id: 'b2',  title: '从一到无穷大',       cat: '科学',   text: '光在真空中每秒约传播 30 万千米（3×10⁸ m/s），绕地球赤道一圈只需约 0.13 秒。我们看到的星光，其实是它几万年甚至几百万年前发出的。' },
  { id: 'b3',  title: '算法图解',           cat: '信息学', text: '冒泡排序每次比较相邻的两个元素，把较大的"冒"到末尾。n 个数最多需要 n(n−1)/2 次比较，时间复杂度为 O(n²)——数据量大时要换用快速排序或归并排序。' },
  { id: 'b4',  title: '电与磁的故事',       cat: '物理',   text: '欧姆定律：导体中的电流 I 与两端的电压 U 成正比、与电阻 R 成反比，即 I = U / R。串联电路电流处处相等，总电压等于各部分电压之和。' },
  { id: 'b5',  title: '化学元素漫游',       cat: '化学',   text: '电解水：2H₂O →(通电) 2H₂↑ + O₂↑。与电源负极相连的试管里产生氢气，正极产生氧气，氢气与氧气的体积比约为 2:1。' },
  { id: 'b6',  title: '星城地理志',         cat: '地理',   text: '潮汐主要由月球和太阳的引力共同引起。农历初一、十五前后，日、地、月大致在一条直线上，引潮力叠加，形成大潮。' },
  { id: 'b7',  title: '英语晨读 300 句',    cat: '英语',   text: '"Practice makes perfect." 意思是熟能生巧。每天大声朗读十分钟，语感会在不知不觉中变好；遇到生词先按音节拼读，再查词典。' },
  { id: 'b8',  title: '中国近代史话',       cat: '历史',   text: '1919 年爆发的五四运动是一场伟大的爱国革命运动，青年学生走上街头，高呼"外争主权，内除国贼"，标志着中国新民主主义革命的开端。' },
  { id: 'b9',  title: '数学之美',           cat: '数学',   text: '圆周率 π 是无理数，约等于 3.14159265；斐波那契数列 1, 1, 2, 3, 5, 8, 13… 相邻两项之比越来越接近黄金分割比 0.618。' },
  { id: 'b10', title: '网络安全入门',       cat: '信息学', text: '强密码应当足够长，并混合大小写字母、数字与符号；不要在多个网站重复使用同一个密码，更不要把验证码告诉陌生人。' },
];
const SCHOOL_BOOK_IDS = ['b1', 'b3', 'b4', 'b7'];

export const CIVIC_QUIZ = {
  '数学': [
    { q: '直角三角形的两条直角边分别为 3 和 4，斜边长是多少？', o: ['5', '6', '7', '12'], a: 0, ex: '勾股定理：斜边 = √(3² + 4²) = √25 = 5。' },
    { q: '一次函数 y = 2x + 1 在 x = 3 时的函数值是？', o: ['7', '5', '6', '9'], a: 0, ex: '代入得 y = 2×3 + 1 = 7。' },
    { q: '一元二次方程 x² − 5x + 6 = 0 的两个根是？', o: ['2 和 3', '1 和 6', '−2 和 −3', '1 和 5'], a: 0, ex: '因式分解：(x−2)(x−3)=0，所以 x₁=2，x₂=3。' },
  ],
  '英语': [
    { q: '"Practice makes perfect." 最恰当的中文意思是？', o: ['熟能生巧', '欲速则不达', '三思而后行', '学而时习之'], a: 0, ex: '这是一句常用谚语：多练习就会熟练，熟练就能做好。' },
    { q: '选出正确的被动语态：The book ___ by him last year.', o: ['was written', 'wrote', 'writes', 'is writing'], a: 0, ex: '一般过去时的被动语态：was/were + 过去分词，write 的过去分词是 written。' },
    { q: '单词 "environment" 的中文意思是？', o: ['环境', '娱乐', '设备', '政府'], a: 0, ex: 'environment 意为"环境"，protect the environment 即保护环境。' },
  ],
  '物理': [
    { q: '光在真空中的传播速度约为？', o: ['3×10⁸ m/s', '3×10⁵ m/s', '340 m/s', '1.5×10⁸ m/s'], a: 0, ex: '光在真空中的速度约 3×10⁸ m/s；340 m/s 是声音在空气中的速度。' },
    { q: '一个 10Ω 的电阻两端电压为 5V，通过它的电流是？', o: ['0.5 A', '2 A', '50 A', '0.2 A'], a: 0, ex: '由欧姆定律 I = U / R = 5 ÷ 10 = 0.5 A。' },
    { q: '声音在 15℃ 空气中的传播速度约为？', o: ['340 m/s', '3×10⁸ m/s', '1500 m/s', '34 m/s'], a: 0, ex: '15℃ 时声速约 340 m/s；1500 m/s 是声音在水中的速度。' },
  ],
};
const CIVIC_LABS = [
  { name: '酸碱中和', text: '向滴有酚酞的 NaOH 溶液中逐滴加入稀盐酸，溶液由红色恰好变为无色 —— 说明酸和碱发生了中和反应。' },
  { name: '凸透镜成像', text: '把蜡烛放在凸透镜 2 倍焦距以外，光屏上得到倒立、缩小的实像 —— 照相机就是这个原理。' },
  { name: '串联电路', text: '两盏小灯串联，电流处处相等，总电压等于各部分电压之和：U = U₁ + U₂。' },
  { name: '显微镜观察', text: '用碘液染色的洋葱表皮细胞排列紧密，呈长方形，细胞核被染成深黄色。' },
];
const CIVIC_BROADCASTS = [
  '「眼保健操，现在开始……」—— 校园广播响彻操场，同学们纷纷停下脚步',
  '「通知：周三下午举行秋季运动会，请各班到操场集合。」',
  '「寻物启事：一只蓝色保温杯，请失主到门卫室认领。」',
  '「放学铃响，请同学们有序离校，注意交通安全。」',
];
const CIVIC_NEWS = [
  '📰 星城日报：滨海实验学校学子在市级信息学竞赛中荣获一等奖',
  '📰 星城晚报：市民图书馆新到科普图书 200 册，周末免费开放',
  '📰 城市快讯：外环东路本月启动路灯节能改造，夜间出行更亮堂',
  '📰 体育版：滨海高中篮球联赛开赛，实验学校首战告捷',
];

/* 公用电话号码簿 */
export const CIVIC_DIRECTORY = [
  { num: '110',     name: '报警服务台',     hint: '自首可消除通缉' },
  { num: '120',     name: '急救中心',       hint: '电话指导急救 +25 HP' },
  { num: '119',     name: '火警',           hint: '消防指挥中心' },
  { num: '122',     name: '交通事故报警',   hint: '交警接警' },
  { num: '114',     name: '查号台',         hint: '查询常用号码' },
  { num: '12117',   name: '报时台',         hint: '播报当前时间' },
  { num: '62008888', name: '实验学校总机',  hint: '校园公告 / 上课铃' },
  { num: '62001140', name: '市图书馆',      hint: '开放时间 / 续借' },
  { num: '5566',    name: '星城快餐外卖',   hint: '$15 订餐，10 秒送到电话亭（+30 HP）' },
  { num: '12345',   name: '市民服务热线',   hint: '市政建议 / 投诉' },
];
const CIVIC_CALL_FEE = 0.5;

export class CivicSystem {
  constructor(G) {
    this.G = G; this.map = G.map; this.player = G.player; this.hud = G.hud; this.sfx = G.sfx; this.items = G.items; this.police = G.police;
    this.points = (G.map && G.map.civicPoints) || [];
    this.near = null; this.t = 0;
    this.cd = new Map(); this.knowledge = 0; this.read = new Set();
    this.stats = { calls: 0, connected: 0, classes: 0, correct: 0, lab: 0, books: 0, pc: 0, broadcast: 0, deliveries: 0, hoops: 0, made: 0, flag: 0, water: 0, news: 0, study: 0 };
    this.modal = null;             // null | 'phone' | 'quiz' | 'books' | 'terminal'
    this.quiz = null; this.books = null; this.term = null; this.phone = null; this.bookText = null;
    this._pending = [];            // { t, fn }
    this.order = null;             // 外卖 { t, x, z }
    this._lastQ = {}; this._labI = 0; this._bcastI = 0; this._newsI = 0;
    this.root = null; this.card = null; this.onClose = null;
  }
  get isOpen() { return !!this.modal; }
  reset() { this.cd.clear(); this.near = null; }

  /* ───────── 音效（WebAudio 轻量合成，无外部素材） ───────── */
  _tone(freq, dur = 0.12, type = 'sine', gain = 0.1, delay = 0) {
    try {
      const ctx = this.sfx && this.sfx.ctx; if (!ctx) return;
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.sfx.master || ctx.destination); o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  _initAudio() { try { if (this.sfx && this.sfx.init && !this.sfx.ctx) this.sfx.init(); } catch (e) {} }
  _bell() { this._initAudio(); this._tone(880, 0.28, 'triangle', 0.13, 0); this._tone(1320, 0.32, 'triangle', 0.1, 0.24); this._tone(880, 0.34, 'triangle', 0.12, 0.56); }
  _dtmf(k) {
    const map = { '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], '*': [941, 1209], '0': [941, 1336], '#': [941, 1477] };
    const f = map[k]; if (!f) return; this._initAudio();
    this._tone(f[0], 0.1, 'sine', 0.07, 0); this._tone(f[1], 0.1, 'sine', 0.06, 0);
  }
  _beepBad() { this._initAudio(); this._tone(320, 0.16, 'square', 0.06, 0); this._tone(240, 0.2, 'square', 0.06, 0.18); }
  _beepOk() { this._initAudio(); this._tone(784, 0.1, 'triangle', 0.09, 0); this._tone(1175, 0.16, 'triangle', 0.09, 0.1); }

  _ok(msg, cls = 'kill') { if (this.hud) this.hud.notify(msg, cls); if (this.sfx && this.sfx.play) this.sfx.play('pickup', { vol: 0.55 }); return true; }
  _deny(msg) { if (this.hud) this.hud.notify(msg, 'warn'); this._beepBad(); return true; }
  _cdLeft(id) { return Math.max(0, (this.cd.get(id) || 0) - this.t); }
  _heal(n) {
    const p = this.player; if (!p) return 0;
    const before = p.hp; if (p.applyHeal) p.applyHeal(n, 0); else p.hp = Math.min(100, p.hp + n);
    if (this.hud && this.hud.setVital) this.hud.setVital(p.hp, p.armor || 0, p.helmet || false);
    return Math.max(0, Math.round(p.hp - before));
  }
  _giveDoc(tag) {
    let added = 0;
    try { if (this.items && this.items.inv) added = this.items.inv.add('doc_folder', 1).added || 0; } catch (e) {}
    this._ok(added ? `📘 获得「${tag}」（项目标书 ×1 已放入背包）` : `📘 「${tag}」已记入学识（背包已满，未发放实物）`);
    return added;
  }

  /* ───────── 每帧 ───────── */
  update(dt) {
    // v4.68：计时改用真实墙钟（低帧率 / CPU 画质档分频更新时，拨号等待与外卖计时都按真实秒数走）
    const _now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let rdt = this._lastNow != null ? (_now - this._lastNow) / 1000 : dt;
    this._lastNow = _now;
    if (!isFinite(rdt) || rdt < 0) rdt = dt;
    rdt = Math.max(0, Math.min(0.5, rdt));
    dt = rdt; this.t += dt;
    const p = this.player;
    // 待执行的定时器（拨号等待接通等）
    if (this._pending.length) {
      for (const q of this._pending) q.t -= dt;
      const due = this._pending.filter(q => q.t <= 0);
      this._pending = this._pending.filter(q => q.t > 0);
      for (const q of due) { try { q.fn(); } catch (e) {} }
    }
    // 外卖配送
    if (this.order) {
      this.order.t -= dt;
      if (this.order.t <= 0) {
        const o = this.order; this.order = null;
        const h = this._heal(30);
        this.stats.deliveries++;
        if (this.hud) this.hud.notify(`🍱 外卖送到电话亭！星城快餐：${h ? `一碗热汤面下肚 +${h} HP` : '热汤面 +30 HP（生命已满，先存着）'}`, 'kill');
        if (this.sfx && this.sfx.play) this.sfx.play('pickup', { vol: 0.7 });
      }
    }
    // 最近交互点
    this.near = null;
    if (p && p.alive && p.pos && !this.modal) {
      let best = null, bd = 1e9;
      for (const pt of this.points) {
        const dx = p.pos.x - pt.x, dz = p.pos.z - pt.z, d2 = dx * dx + dz * dz;
        if (d2 < pt.r * pt.r && d2 < bd && Math.abs((p.pos.y || 0) - pt.y) < 2.6) { bd = d2; best = pt; }
      }
      this.near = best;
    }
  }

  promptText() {
    if (this.modal) return '';
    const pt = this.near; if (!pt) return '';
    const cd = this._cdLeft(pt.id);
    if (cd > 0 && ['class', 'lab', 'study', 'water', 'flag', 'pc', 'opac', 'broadcast'].includes(pt.kind)) return `${pt.name} · ${Math.ceil(cd)} 秒后可再次使用`;
    switch (pt.kind) {
      case 'class': return `按 F 在 ${pt.room} 上一堂${pt.subject}课 📖`;
      case 'lab': return '按 F 在科学实验室做一个实验 🧪';
      case 'pc': return '按 F 上机（校园网终端）💻';
      case 'broadcast': return '按 F 播送校园广播 📢';
      case 'read': return '按 F 在走廊图书角借阅图书 📚';
      case 'borrow': return `按 F 在${pt.name}借阅 / 阅读图书 📚`;
      case 'opac': return '按 F 使用馆藏检索终端（查询 / 下载资料）🔎';
      case 'study': return '按 F 在阅览长桌静心阅读（+8 HP）📖';
      case 'news': return '按 F 看今日报刊头条 📰';
      case 'water': return '按 F 接一杯直饮水（+5 HP）💧';
      case 'flag': return '按 F 在升旗台举行升旗仪式 🇨🇳';
      case 'hoop': return '按 F 投篮 🏀';
      case 'guide': return '按 F 查看校园平面图 🗺';
      case 'phone': return '按 F 拿起听筒拨号 ☎（公用电话）';
      default: return '';
    }
  }

  tryUse() {
    if (this.modal) return false;
    const pt = this.near; if (!pt || !this.player || !this.player.alive) return false;
    this._initAudio();
    const cd = this._cdLeft(pt.id);
    const needCd = ['class', 'lab', 'study', 'water', 'flag', 'pc', 'opac', 'broadcast'];
    if (cd > 0 && needCd.includes(pt.kind)) return this._deny(`${pt.name}：请 ${Math.ceil(cd)} 秒后再来`);
    switch (pt.kind) {
      case 'class': return this._openQuiz(pt);
      case 'lab': return this._doLab(pt);
      case 'pc': return this._openTerminal('pc', pt);
      case 'broadcast': return this._doBroadcast(pt);
      case 'read': return this._openBooks('school', pt);
      case 'borrow': return this._openBooks('library', pt);
      case 'opac': return this._openTerminal('opac', pt);
      case 'study': { const h = this._heal(8); this.cd.set(pt.id, this.t + 15); this.stats.study++; return this._ok(h ? `📖 静心阅读十分钟：心静了下来 +${h} HP` : '📖 读了几页书，精神不错（生命已满）'); }
      case 'news': { const t = CIVIC_NEWS[this._newsI++ % CIVIC_NEWS.length]; this.stats.news++; return this._ok(t); }
      case 'water': { const h = this._heal(5); this.cd.set(pt.id, this.t + 10); this.stats.water++; return this._ok(h ? `💧 咕咚咕咚 —— 接了一杯直饮水 +${h} HP` : '💧 喝了一口水，生命已满'); }
      case 'flag': {
        this._bell(); this.knowledge++; this.stats.flag++; this.cd.set(pt.id, this.t + 60);
        return this._ok('🇨🇳 升旗仪式：国旗在旗杆顶迎风展开 —— 全体肃立，行注目礼（学识 +1）');
      }
      case 'hoop': {
        this.cd.set(pt.id, this.t + 1.2); this.stats.hoops++;
        const make = Math.random() < 0.55;
        if (make) { this.stats.made++; this._tone(520, 0.08, 'sine', 0.08, 0); this._tone(880, 0.16, 'triangle', 0.09, 0.08); return this._ok(`🏀 出手 —— 唰！空心入网（命中 ${this.stats.made}/${this.stats.hoops}）`); }
        this._tone(180, 0.12, 'square', 0.07, 0.3);
        return this._ok(`🏀 出手 —— 哐当，弹框而出（命中 ${this.stats.made}/${this.stats.hoops}）`);
      }
      case 'guide': return this._openTerminal('guide', pt);
      case 'phone': return this._openPhone(pt);
    }
    return false;
  }

  /* ───────── 课堂测验 ───────── */
  _openQuiz(pt) {
    const bank = CIVIC_QUIZ[pt.subject] || CIVIC_QUIZ['数学'];
    let q = bank[Math.floor(Math.random() * bank.length)];
    if (bank.length > 1 && q === this._lastQ[pt.id]) q = bank[(bank.indexOf(q) + 1) % bank.length];
    this._lastQ[pt.id] = q;
    this.quiz = { pt, q, answered: false, picked: -1 };
    this.modal = 'quiz'; this._show();
    this._bell();
    this.renderQuiz();
    return true;
  }
  renderQuiz() {
    const z = this.quiz; if (!z) return; const { pt, q } = z;
    const opts = q.o.map((t, i) => `<button class="civic-opt${z.answered && i === q.a ? ' ok' : z.answered && i === z.picked ? ' bad' : ''}" data-act="opt" data-i="${i}" ${z.answered ? 'disabled' : ''}><b>${'ABCD'[i]}</b> ${t}</button>`).join('');
    this.card.innerHTML = `
      <div class="civic-h"><span>🏫 ${pt.room} · ${pt.subject}随堂测验</span><span class="civic-x" data-act="close">✕</span></div>
      <div class="civic-q">${q.q}</div>
      <div class="civic-opts">${opts}</div>
      <div class="civic-ex" id="civic-ex">${z.answered ? `📝 ${q.ex}` : '选择你认为正确的答案（答对可得「课堂笔记」并 +1 学识）'}</div>
      <div class="civic-actions"><button class="civic-btn" data-act="close">离开教室</button></div>`;
  }
  _answerQuiz(i) {
    const z = this.quiz; if (!z || z.answered) return;
    z.answered = true; z.picked = i; this.stats.classes++;
    const ok = i === z.q.a;
    if (ok) {
      this.stats.correct++; this.knowledge++; this.cd.set(z.pt.id, this.t + 10);
      this._beepOk(); this._giveDoc('课堂笔记');
    } else {
      this.cd.set(z.pt.id, this.t + 5);
      this._beepBad(); if (this.hud) this.hud.notify(`❌ 答错了 —— 老师讲解：${z.q.ex}（再看一遍，下次一定对）`, 'warn');
    }
    this.renderQuiz();
    if (!ok) { const ex = this.card.querySelector('#civic-ex'); if (ex) ex.innerHTML = `❌ 正确答案是 <b>${'ABCD'[z.q.a]}</b>。📝 ${z.q.ex}`; }
  }

  /* ───────── 科学实验 ───────── */
  _doLab(pt) {
    const L = CIVIC_LABS[this._labI++ % CIVIC_LABS.length];
    this.knowledge++; this.stats.lab++; this.cd.set(pt.id, this.t + 25);
    this._initAudio(); this._tone(660, 0.1, 'sine', 0.07, 0); this._tone(990, 0.12, 'sine', 0.07, 0.12); this._tone(1320, 0.22, 'triangle', 0.08, 0.26);
    this._ok(`🧪 实验「${L.name}」完成：${L.text}（学识 +1）`);
    this._giveDoc('实验报告');
    return true;
  }

  /* ───────── 校园广播 ───────── */
  _doBroadcast(pt) {
    const t = CIVIC_BROADCASTS[this._bcastI++ % CIVIC_BROADCASTS.length];
    this.stats.broadcast++; this.cd.set(pt.id, this.t + 12);
    this._bell();
    return this._ok(`📢 校园广播：${t}`);
  }

  /* ───────── 图书借阅 / 阅读 ───────── */
  _openBooks(scope, pt) {
    const ids = scope === 'school' ? SCHOOL_BOOK_IDS : CIVIC_BOOKS.map(b => b.id);
    this.books = { scope, pt, ids };
    this.modal = 'books'; this._show(); this.renderBooks();
    return true;
  }
  renderBooks() {
    const z = this.books; if (!z) return;
    const list = z.ids.map(id => { const b = CIVIC_BOOKS.find(x => x.id === id); const rd = this.read.has(id); return `<div class="civic-book${this.bookText && this.bookText.id === id ? ' sel' : ''}"><div class="civic-book-t"><b>${b.title}</b><span>${b.cat}${rd ? ' · 已读 ✓' : ''}</span></div><button class="civic-btn sm" data-act="book" data-id="${id}">${rd ? '重温' : '借阅阅读'}</button></div>`; }).join('');
    const cur = this.bookText ? CIVIC_BOOKS.find(x => x.id === this.bookText.id) : null;
    const rd = cur && this.read.has(cur.id);
    this.card.innerHTML = `
      <div class="civic-h"><span>📚 ${z.scope === 'school' ? '走廊图书角' : '星城市民图书馆'} · 借阅</span><span class="civic-x" data-act="close">✕</span></div>
      <div class="civic-books">${list}</div>
      <div class="civic-ex" id="civic-bk">${cur ? `<b>《${cur.title}》</b>（${cur.cat}）<br>${cur.text}` : '选择一本书，点击「借阅阅读」。每读完一本新书，学识 +1 并获得一份「读书笔记」（项目标书 ×1），可在背包中出售。'}</div>
      <div class="civic-actions">${cur ? (rd ? `<button class="civic-btn" disabled>已读完打卡 ✓</button>` : `<button class="civic-btn pri" data-act="done" data-id="${cur.id}">读完打卡（+1 学识）</button>`) : ''}<button class="civic-btn" data-act="close">合上书本</button></div>`;
  }
  _readBook(id) { this.bookText = { id }; this.renderBooks(); this._tone(700, 0.07, 'sine', 0.06, 0); }
  _doneBook(id) {
    const b = CIVIC_BOOKS.find(x => x.id === id); if (!b || this.read.has(id)) return;
    this.read.add(id); this.knowledge++; this.stats.books++;
    this._ok(`📚 《${b.title}》读完打卡成功（学识 +1 · 已读 ${this.read.size}/${CIVIC_BOOKS.length}）`);
    this._giveDoc('读书笔记');
    this.renderBooks();
  }

  /* ───────── 终端 / 导览 ───────── */
  _openTerminal(kind, pt) {
    this.term = { kind, pt };
    this.modal = 'terminal'; this._show(); this.renderTerminal();
    return true;
  }
  renderTerminal() {
    const z = this.term; if (!z) return;
    const cd = this._cdLeft(z.pt.id);
    let body = '';
    if (z.kind === 'pc') {
      body = `<div class="civic-term"><pre>╔══ 滨海实验学校 · 校园网终端 v1.4 ══╗
  [公告] 周三下午 秋季运动会，操场集合
  [公告] 周五 信息技术上机考试（计算机教室）
  [课程] 第一节 数学 · 第二节 英语 · 第三节 物理
         第四节 信息学 · 下午 实验课 / 体育
╚══════════════════════════════╝</pre></div>
      <div class="civic-ex">在终端上可以领取本周「信息学电子题单」—— 领取后以「项目标书 ×1」放进背包。</div>`;
    } else if (z.kind === 'opac') {
      const rows = CIVIC_BOOKS.map((b, i) => `${String(i + 1).padStart(2, ' ')}. 《${b.title}》 [${b.cat}]  ${i % 4 === 2 ? '借出' : '在架'}`).join('\n');
      body = `<div class="civic-term"><pre>╔══ 星城市民图书馆 · 馆藏检索 OPAC ══╗
${rows}
╚═════════════════════════════════╝</pre></div>
      <div class="civic-ex">开放时间 08:00–22:00 · 可下载电子资料（以「项目标书 ×1」形式存盘，出售给回收点换钱）。</div>`;
    } else {
      body = `<div class="civic-term"><pre>╔══ 滨海实验学校 · 校园平面图 ══╗
        ┌── 教学楼（北）──┐
        │ 数 英 物 实 机 办 │  ← 6 间教室
        └───────┬───────┘
             中央步道
    升旗台 ★     篮球半场（东）  乒乓（西）
        └──── 校门（南）────┘
  开放：周一至周五 07:30–18:00（门卫室登记）
╚══════════════════════════════╝</pre></div>
      <div class="civic-ex">教学楼里每一间教室都可以进去：讲台可以「上一堂课」，实验室做实验，计算机教室上机，教师办公室还有校园广播台；走廊里的图书角和直饮水机也都能用。</div>`;
    }
    const btn = z.kind === 'pc' ? `<button class="civic-btn pri" data-act="pcdl" ${cd > 0 ? 'disabled' : ''}>${cd > 0 ? `题单已领取（${Math.ceil(cd)}s）` : '领取信息学电子题单'}</button>`
      : z.kind === 'opac' ? `<button class="civic-btn pri" data-act="opacdl" ${cd > 0 ? 'disabled' : ''}>${cd > 0 ? `已下载（${Math.ceil(cd)}s）` : '下载电子资料'}</button>` : '';
    this.card.innerHTML = `<div class="civic-h"><span>${z.kind === 'pc' ? '💻 计算机教室 · 校园网终端' : z.kind === 'opac' ? '🔎 馆藏检索终端' : '🗺 校园导览牌'}</span><span class="civic-x" data-act="close">✕</span></div>${body}<div class="civic-actions">${btn}<button class="civic-btn" data-act="close">关闭</button></div>`;
  }

  /* ───────── 公用电话 ───────── */
  _openPhone(pt) {
    this.phone = { pt, dial: '', state: 'idle', msg: '请拨号（市话 $0.5 / 次 · 点击右侧号码簿可直接拨号）', lastCall: '' };
    this.modal = 'phone'; this._show(); this.renderPhone();
    this._tone(880, 0.12, 'sine', 0.07, 0);   // 摘机音
    return true;
  }
  renderPhone() {
    const z = this.phone; if (!z) return;
    const money = Math.round((this.player && this.player.money || 0) * 100) / 100;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    const pad = keys.map(k => `<button class="civic-key" data-k="${k}" data-act="key">${k}</button>`).join('');
    const dir = CIVIC_DIRECTORY.map(d => `<button class="civic-dir-i" data-act="dir" data-num="${d.num}"><b>${d.num}</b> ${d.name}<span>${d.hint}</span></button>`).join('');
    const busy = z.state !== 'idle';
    this.card.innerHTML = `
      <div class="civic-h"><span>☎ 星城公用电话</span><span class="civic-money">现金 $${money.toFixed(2)}</span></div>
      <div class="civic-phone-body">
        <div class="civic-phone-l">
          <div class="civic-lcd" id="civic-lcd">${z.dial || '— — — —'}</div>
          <div class="civic-status" id="civic-status">${z.msg}</div>
          <div class="civic-keypad">${pad}</div>
          <div class="civic-actions">
            <button class="civic-btn pri" data-act="call" ${busy ? 'disabled' : ''}>📞 呼叫</button>
            <button class="civic-btn" data-act="back" ${busy ? 'disabled' : ''}>⌫ 退格</button>
            <button class="civic-btn danger" data-act="hangup">挂断</button>
          </div>
        </div>
        <div class="civic-phone-r">
          <div class="civic-dir-t">📖 号码簿（点击直接拨打）</div>
          <div class="civic-dir">${dir}</div>
        </div>
      </div>`;
  }
  _phoneKey(k) {
    const z = this.phone; if (!z || z.state !== 'idle') return;
    if (z.dial.length >= 12) return;
    z.dial += k; this._dtmf(k);
    const lcd = this.card && this.card.querySelector('#civic-lcd'); if (lcd) lcd.textContent = z.dial || '— — — —';
  }
  _phoneBack() {
    const z = this.phone; if (!z || z.state !== 'idle') return;
    z.dial = z.dial.slice(0, -1); this._tone(420, 0.05, 'square', 0.05, 0);
    const lcd = this.card && this.card.querySelector('#civic-lcd'); if (lcd) lcd.textContent = z.dial || '— — — —';
  }
  _phoneSet(msg, state) {
    const z = this.phone; if (!z) return; z.msg = msg; if (state) z.state = state;
    const st = this.card && this.card.querySelector('#civic-status'); if (st) st.textContent = msg;
    if (this.card) { const b = this.card.querySelector('[data-act="call"]'); if (b) b.disabled = z.state !== 'idle';
      const bk = this.card.querySelector('[data-act="back"]'); if (bk) bk.disabled = z.state !== 'idle'; }
  }
  _phoneDial(num) {
    const z = this.phone; if (!z) return;
    if (z.state !== 'idle') return;
    z.dial = String(num); this.renderPhone();
    this._phoneCall();
  }
  _phoneCall() {
    const z = this.phone; if (!z || z.state !== 'idle') return;
    if (!z.dial) { this._phoneSet('请先按数字键输入号码'); this._beepBad(); return; }
    if (z.dial.length < 3) { this._phoneSet('号码位数不足，请继续拨号'); this._beepBad(); return; }
    this._phoneSet(`正在拨号 ${z.dial} …  嘟 —— 嘟 ——`, 'ring');
    this._tone(450, 0.4, 'sine', 0.07, 0); this._tone(450, 0.4, 'sine', 0.07, 0.55);
    const dialed = z.dial;
    this._pending.push({ t: 1.0, fn: () => this._phoneConnect(dialed) });
  }
  _phoneConnect(num) {
    const z = this.phone; if (!z || z.state === 'idle') return;
    const entry = CIVIC_DIRECTORY.find(d => d.num === num);
    const p = this.player;
    if (!entry) {
      z.state = 'idle';
      this._phoneSet(`您拨打的号码「${num}」是空号，请查证后再拨（未扣费）`);
      this._beepBad(); this._tone(450, 0.25, 'sine', 0.06, 0.3);
      const b = this.card && this.card.querySelector('[data-act="call"]'); if (b) b.disabled = false;
      return;
    }
    // 余额校验（外卖 5566 需同时支付 $15 餐费）
    const extra = num === '5566' ? 15 : 0;
    const need = CIVIC_CALL_FEE + extra;
    const have = p && typeof p.money === 'number' ? p.money : 0;
    if (have < need) {
      z.state = 'idle';
      this._phoneSet(`余额不足：${num === '5566' ? '订餐 $15 + 电话费 $0.5' : '市话费 $0.5'} —— 你的现金只有 $${have.toFixed(2)}`);
      this._beepBad();
      return;
    }
    p.money -= need;
    if (this.hud && this.hud.setMoney) this.hud.setMoney(p.money);
    this.stats.calls++; this.stats.connected++; z.lastCall = num;
    let say = '', toast = '', cls = 'kill';
    switch (num) {
      case '110': {
        if (this.police && this.police.wanted > 0) { if (this.police.resetWanted) this.police.resetWanted(); say = '110 接警中心已登记你的自首，通缉解除。'; toast = '🚓 110：已记录自首 —— 通缉已消除，请留在原地配合调查'; }
        else { say = '110 接警中心：已登记，请注意安全，勿占用报警线路。'; toast = '🚓 110 接警中心：已记录来电（当前无通缉，民警提醒你注意安全）'; }
        break;
      }
      case '120': {
        const h = this._heal(25);
        say = h ? `急救中心已在线指导急救，你恢复了 ${h} 点生命。` : '急救中心：你的生命体征平稳。';
        toast = h ? `🚑 120 急救中心：电话指导止血包扎 +${h} HP` : '🚑 120：你目前没有受伤，注意休息'; cls = '';
        break;
      }
      case '119': say = '消防指挥中心：如遇火情请远离火源、低姿撤离。'; toast = '🚒 119 消防指挥中心：已记录火警来电 —— 发现火情请先远离火源、拨打 119'; break;
      case '122': say = '交通事故报警：请开启危险报警闪光灯。'; toast = '🚦 122：交警提示 —— 轻微事故先拍照挪车，人员受伤请拨打 120'; break;
      case '114': say = '查号台：实验学校总机 62008888，市图书馆 62001140，外卖 5566。'; toast = '📞 114 查号台：实验学校 62008888 · 市图书馆 62001140 · 星城快餐 5566 · 报时 12117'; break;
      case '12117': {
        let ts = ''; try { ts = new Date().toLocaleTimeString('zh-CN', { hour12: false }); } catch (e) { ts = ''; }
        say = `现在时间 ${ts}，祝您生活愉快。`; toast = `⏰ 12117 报时台：现在是 ${ts}（星城标准时间）`; break;
      }
      case '62008888': say = '实验学校总机：教务处通知，今天下午第三节物理公开课。'; toast = '🏫 实验学校总机：教务处通知 —— 下午第三节物理公开课，欢迎到初二(1)班旁听（附上课铃）'; this._bell(); break;
      case '62001140': say = '市图书馆：开放 08:00–22:00，凭读者证一次可借 3 册。'; toast = '📚 市图书馆：开放时间 08:00–22:00，凭读者证可借阅 3 册 —— 图书馆就在内城学府路'; break;
      case '5566': {
        const st = p.pos || { x: z.pt.x, z: z.pt.z };
        this.order = { t: 10, x: z.pt.x, z: z.pt.z };
        say = '星城快餐已接单，10 秒后送到电话亭。'; toast = '🍱 星城快餐：订单已受理（餐费 $15 + 电话费 $0.5）—— 10 秒后送到电话亭，热汤面 +30 HP'; break;
      }
      case '12345': say = '市民热线：感谢您的来电，我们会把建议转交市政部门。'; toast = '🏛 12345 市民热线：已记录你的建议 —— 感谢参与城市建设'; cls = ''; break;
      default: say = '已接通。';
    }
    z.state = 'idle';
    this._phoneSet(`已接通 · ${say}`, 'idle');
    z.msg = `已接通 · ${say}`; z.state = 'talking';
    const st = this.card && this.card.querySelector('#civic-status'); if (st) st.textContent = z.msg;
    const mg = this.card && this.card.querySelector('.civic-money'); if (mg) mg.textContent = `现金 $${(p.money || 0).toFixed(2)}`;
    // talking 状态下仍可按挂断 / 重拨：允许退格与键输入（置回 idle 为下次拨号）
    z.state = 'idle';
    const b = this.card && this.card.querySelector('[data-act="call"]'); if (b) b.disabled = false;
    const bk = this.card && this.card.querySelector('[data-act="back"]'); if (bk) bk.disabled = false;
    // 接通后清空拨号串，LCD 回到待机显示（状态栏保留本次通话结果）
    z.dial = '';
    const lcdEl = this.card && this.card.querySelector('#civic-lcd'); if (lcdEl) lcdEl.textContent = '— — — —';
    this._beepOk();
    if (this.hud) this.hud.notify(toast, cls);
  }

  /* ───────── DOM ───────── */
  _ensureDom() {
    if (this.root) return;
    const st = document.createElement('style'); st.id = 'civic-style';
    st.textContent = `
      #civic-ov { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; z-index: 9600; background: rgba(2,6,14,0.58); font-family: "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif; }
      #civic-ov.show { display: flex; }
      .civic-card { width: 620px; max-width: 94vw; max-height: 90vh; overflow: auto; background: linear-gradient(160deg,#0c1a2b,#0a1220 62%,#101a2c); border: 1px solid #2fb8d8; border-radius: 14px; box-shadow: 0 0 0 1px rgba(255,255,255,.05), 0 18px 60px rgba(0,0,0,.6), 0 0 34px rgba(47,184,216,.25); color: #e8f4ff; padding: 14px 16px 16px; }
      .civic-h { display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 17px; letter-spacing: .5px; color: #9fe8ff; padding-bottom: 8px; border-bottom: 1px solid rgba(95,232,240,.22); margin-bottom: 10px; }
      .civic-x { cursor: pointer; color: #9fb3c8; font-size: 16px; padding: 2px 6px; border-radius: 6px; } .civic-x:hover { background: rgba(255,255,255,.1); color: #fff; }
      .civic-money { font-size: 13px; color: #ffd34a; font-weight: 700; }
      .civic-phone-body { display: flex; gap: 14px; }
      .civic-phone-l { width: 248px; flex: none; }
      .civic-phone-r { flex: 1; min-width: 0; }
      .civic-lcd { background: #0d2a1e; border: 2px solid #1c5a3c; border-radius: 8px; padding: 8px 10px; font: 700 22px/1.2 "Consolas","Courier New",monospace; color: #7dffb0; letter-spacing: 2px; text-shadow: 0 0 8px rgba(125,255,176,.55); min-height: 30px; word-break: break-all; }
      .civic-status { font-size: 12.5px; color: #b9d4e6; margin: 7px 0 8px; min-height: 34px; line-height: 1.4; }
      .civic-keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .civic-key { height: 36px; border-radius: 8px; border: 1px solid rgba(120,200,230,.35); background: linear-gradient(180deg,#1a2f48,#122236); color: #e8f4ff; font: 700 16px system-ui; cursor: pointer; }
      .civic-key:hover { background: linear-gradient(180deg,#24486b,#18324c); }
      .civic-key:active { transform: translateY(1px); background: #2a6f8f; }
      .civic-actions { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
      .civic-btn { padding: 7px 14px; border-radius: 8px; border: 1px solid rgba(120,200,230,.4); background: #14263b; color: #dcefff; font: 700 13px "Microsoft YaHei",system-ui; cursor: pointer; }
      .civic-btn:hover { background: #1c3856; } .civic-btn:disabled { opacity: .45; cursor: default; }
      .civic-btn.pri { background: linear-gradient(180deg,#1f7fa8,#155e82); border-color: #5fe8f0; color: #fff; }
      .civic-btn.danger { background: linear-gradient(180deg,#a8323a,#7a1f27); border-color: #ff8a8a; color: #fff; }
      .civic-btn.sm { padding: 4px 10px; font-size: 12px; }
      .civic-dir-t { font-size: 12px; color: #9fb3c8; margin-bottom: 6px; }
      .civic-dir { display: flex; flex-direction: column; gap: 4px; max-height: 250px; overflow: auto; padding-right: 2px; }
      .civic-dir-i { text-align: left; border: 1px solid rgba(120,200,230,.22); background: rgba(20,38,59,.7); color: #dcefff; border-radius: 7px; padding: 5px 8px; font: 600 12px "Microsoft YaHei",system-ui; cursor: pointer; display: flex; align-items: center; gap: 6px; }
      .civic-dir-i b { color: #ffd34a; font-family: Consolas,monospace; font-size: 12.5px; min-width: 62px; }
      .civic-dir-i span { margin-left: auto; color: #8fa9bd; font-weight: 400; font-size: 11px; }
      .civic-dir-i:hover { background: #21456a; border-color: #5fe8f0; }
      .civic-q { font-size: 16px; font-weight: 700; line-height: 1.55; margin: 8px 2px 12px; }
      .civic-opts { display: flex; flex-direction: column; gap: 7px; }
      .civic-opt { text-align: left; padding: 9px 12px; border-radius: 9px; border: 1px solid rgba(120,200,230,.3); background: #13263c; color: #e8f4ff; font: 600 14px "Microsoft YaHei",system-ui; cursor: pointer; }
      .civic-opt b { display: inline-block; width: 22px; color: #ffd34a; } .civic-opt:hover:not(:disabled) { background: #1c3c5c; border-color: #5fe8f0; }
      .civic-opt.ok { background: #14503a; border-color: #6bff9a; } .civic-opt.bad { background: #5a1f24; border-color: #ff8a8a; } .civic-opt:disabled { cursor: default; }
      .civic-ex { margin-top: 12px; font-size: 13px; line-height: 1.65; color: #cfe4f2; background: rgba(10,28,44,.7); border-left: 3px solid #5fe8f0; padding: 8px 10px; border-radius: 0 8px 8px 0; }
      .civic-books { display: flex; flex-direction: column; gap: 5px; max-height: 230px; overflow: auto; }
      .civic-book { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 5px 8px; border: 1px solid rgba(120,200,230,.2); border-radius: 8px; background: rgba(20,38,59,.6); }
      .civic-book.sel { border-color: #ffd34a; background: rgba(60,50,20,.5); }
      .civic-book-t { display: flex; flex-direction: column; font-size: 13px; } .civic-book-t span { font-size: 11px; color: #9fb3c8; }
      .civic-term { background: #061a12; border: 1px solid #1c6a48; border-radius: 8px; padding: 8px 10px; overflow: auto; }
      .civic-term pre { margin: 0; font: 500 12.5px/1.55 "Consolas","Courier New",monospace; color: #7dffb0; text-shadow: 0 0 6px rgba(125,255,176,.35); }
      @media (max-width: 560px) { .civic-phone-body { flex-direction: column; } .civic-phone-l { width: 100%; } }
    `;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'civic-ov';
    root.innerHTML = `<div class="civic-card" id="civic-card"></div>`;
    document.body.appendChild(root);
    root.addEventListener('mousedown', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); this._onClick(e); });
    this.root = root; this.card = root.querySelector('#civic-card');
  }
  _show() { this._ensureDom(); this.root.classList.add('show'); try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
  close() {
    if (!this.modal) return;
    this.modal = null; this.quiz = null; this.books = null; this.term = null; this.phone = null; this.bookText = null;
    if (this.root) this.root.classList.remove('show');
    if (this.onClose) { try { this.onClose(); } catch (e) {} }
  }
  _onClick(e) {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close' || act === 'hangup') { this.close(); return; }
    if (act === 'key') { this._phoneKey(el.getAttribute('data-k')); return; }
    if (act === 'back') { this._phoneBack(); return; }
    if (act === 'call') { this._phoneCall(); return; }
    if (act === 'dir') { this._phoneDial(el.getAttribute('data-num')); return; }
    if (act === 'opt') { this._answerQuiz(parseInt(el.getAttribute('data-i'), 10)); return; }
    if (act === 'book') { this._readBook(el.getAttribute('data-id')); return; }
    if (act === 'done') { this._doneBook(el.getAttribute('data-id')); return; }
    if (act === 'pcdl' || act === 'opacdl') {
      const z = this.term; if (!z) return;
      const cd = this._cdLeft(z.pt.id); if (cd > 0) return;
      this.cd.set(z.pt.id, this.t + 60); this.stats.pc++;
      if (act === 'pcdl') { this._ok('💻 校园网终端：信息学电子题单已发送到你的背包'); this._giveDoc('信息学电子题单'); }
      else { this._ok('🔎 馆藏检索终端：电子资料下载完成'); this._giveDoc('图书馆电子资料'); }
      this.renderTerminal();
      return;
    }
  }
  handleKey(e) {
    if (!this.modal) return false;
    if (e.repeat) { return true; }
    const code = e.code || '', key = e.key || '';
    if (key === 'Escape' || code === 'Escape') { e.preventDefault(); this.close(); return true; }
    if (this.modal === 'phone') {
      let k = null;
      if (/^Digit[0-9]$/.test(code)) k = code.slice(5);
      else if (/^Numpad[0-9]$/.test(code)) k = code.slice(6);
      else if (key === '0' || key === '1' || key === '2' || key === '3' || key === '4' || key === '5' || key === '6' || key === '7' || key === '8' || key === '9') k = key;
      else if (key === '*' || key === '#') k = key;
      if (k) { e.preventDefault(); this._phoneKey(k); return true; }
      if (code === 'Backspace') { e.preventDefault(); this._phoneBack(); return true; }
      if (code === 'Enter' || code === 'NumpadEnter') { e.preventDefault(); this._phoneCall(); return true; }
      return true;
    }
    if (this.modal === 'quiz' && this.quiz && !this.quiz.answered) {
      let i = -1;
      if (/^Digit[1-4]$/.test(code)) i = parseInt(code.slice(5), 10) - 1;
      else if (key === 'a' || key === 'b' || key === 'c' || key === 'd') i = key.charCodeAt(0) - 97;
      else if (/^[1-4]$/.test(key)) i = parseInt(key, 10) - 1;
      if (i >= 0 && i < 4) { e.preventDefault(); this._answerQuiz(i); return true; }
      return true;
    }
    return true;   // 打开面板时吞掉其余按键，避免误触发 F / I / 移动
  }
}
